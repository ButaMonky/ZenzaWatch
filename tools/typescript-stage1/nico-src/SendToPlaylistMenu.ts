/**
 * Canonical TypeScript source for packages/zenza/src/records/SendToPlaylistMenu.js (Task1196).
 * 「プレイリストへ」ボタンと、入れ方を選ぶメニュー。記録のパネルと、しおりの保存一覧で同じものを使う。
 */
export interface SendableVideo {
  videoId: string;
  title?: string;
  thumbnailUrl?: string;
}
/** next: 再生中の動画の次 / last: 最後 / replace: 再生中の動画だけ残して入れ替える */
export type SendMode = 'next' | 'last' | 'replace';
export type SendToPlaylist = (mode: SendMode, videos: SendableVideo[]) => Promise<void>;
export interface SendToPlaylistMenuOptions {
  /** 今出ている一覧。同じ動画が何度入っていてもよい。skipped は見られないので除いた動画の数。 */
  getVideos: () => {videos: readonly SendableVideo[]; skipped?: number};
  send: SendToPlaylist;
}
export interface SendToPlaylistMenuController {
  readonly node: HTMLElement;
  close(): void;
  dispose(): void;
}

const SendToPlaylistMenu = (() => {
  const STYLE_ID = 'zenzaSendToPlaylistStyle';
  const ITEMS: ReadonlyArray<[SendMode, string, string]> = [
    ['next', '次に再生に入れる', '再生中の動画のすぐ後ろに入れます'],
    ['last', '最後に追加', 'プレイリストの最後に入れます'],
    ['replace', 'プレイリストを入れ替える', '今のプレイリストを消して入れます。再生中の動画は残ります']
  ];
  // 置き場所のパネルの button の指定に負けないように、クラスを重ねて書く
  const css = `
    .zwSendMenu{position:relative;flex:0 0 auto;margin-left:auto;font:13px/1.5 sans-serif;color:#e8eefb;text-align:left}
    .zwSendMenu [hidden]{display:none!important}
    .zwSendMenu.zwSendMenu button{box-sizing:border-box;min-height:0;margin:0;font:inherit;color:#fff;border-radius:5px;cursor:pointer}
    .zwSendMenu.zwSendMenu button:focus-visible{outline:2px solid #8ecbff;outline-offset:1px}
    .zwSendMenu.zwSendMenu .zw-send-open{padding:2px 10px;background:#2f6fae;border:1px solid #5a9bdc}
    .zwSendMenu.zwSendMenu .zw-send-open:hover{background:#3b80c4}
    .zwSendMenu .zw-send-popup{position:absolute;z-index:10;top:calc(100% + 4px);right:0;width:max-content;min-width:230px;max-width:min(320px,80vw);padding:6px;background:#22304a;border:1px solid #5a6d8f;border-radius:7px;box-shadow:0 6px 20px #000a}
    .zwSendMenu.zwSendMenu .zw-send-head{margin:2px 8px 5px;font-size:12px;color:#b7c2d6;white-space:pre-line}
    .zwSendMenu.zwSendMenu .zw-send-popup button{display:block;width:100%;padding:6px 10px;border:0;background:none;text-align:left}
    .zwSendMenu.zwSendMenu .zw-send-popup button:hover:not(:disabled),.zwSendMenu.zwSendMenu .zw-send-popup button:focus-visible{background:#3a5079}
    .zwSendMenu.zwSendMenu .zw-send-popup button:disabled{opacity:.5;cursor:default}
    @media(pointer:coarse){.zwSendMenu.zwSendMenu button{min-height:40px}}
  `;
  /** 同じ動画は最初の1つだけ残す（ニコられたは同じ動画が何行もある）。並びは変えない。 */
  const unique = (videos: readonly SendableVideo[]): SendableVideo[] => {
    const seen = new Set<string>();
    return videos.filter(({videoId}) => {
      if (!videoId || seen.has(videoId)) { return false; }
      seen.add(videoId);
      return true;
    });
  };

  const mount = (host: HTMLElement, {getVideos, send}: SendToPlaylistMenuOptions): SendToPlaylistMenuController => {
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = css;
      document.head.append(style);
    }
    const node = document.createElement('div');
    node.className = 'zwSendMenu';
    const opener = document.createElement('button');
    opener.type = 'button';
    opener.className = 'zw-send-open';
    opener.textContent = '▶ プレイリストへ ▾';
    opener.title = '今出ている一覧の動画を、まとめてプレイリストに入れます';
    opener.setAttribute('aria-haspopup', 'menu');
    opener.setAttribute('aria-expanded', 'false');
    const popup = document.createElement('div');
    popup.className = 'zw-send-popup';
    popup.hidden = true;
    const head = document.createElement('p');
    head.className = 'zw-send-head';
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'プレイリストへの入れ方');
    popup.append(head, menu);
    node.append(opener, popup);
    host.append(node);

    let videos: SendableVideo[] = [];
    let sending = false;
    const close = () => {
      popup.hidden = true;
      opener.setAttribute('aria-expanded', 'false');
      videos = [];
    };
    const items = ITEMS.map(([mode, label, title]) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.dataset.sendMode = mode;
      item.textContent = label;
      item.title = title;
      item.setAttribute('role', 'menuitem');
      item.addEventListener('click', () => {
        if (sending || !videos.length) { return; }
        const target = videos;
        sending = true;
        close();
        opener.focus();
        void send(mode, target).catch(() => { console.warn('Send to playlist failed'); }).then(() => { sending = false; });
      });
      return item;
    });
    menu.append(...items);
    const open = () => {
      const list = getVideos();
      videos = unique(list.videos);
      head.textContent = (videos.length ? `今出ている一覧の動画 ${videos.length}本` : '送れる動画がありません') +
        (list.skipped ? `\n見られない動画${list.skipped}本は送りません` : '');
      for (const item of items) { item.disabled = !videos.length; }
      popup.hidden = false;
      opener.setAttribute('aria-expanded', 'true');
      if (videos.length) { items[0]!.focus(); }
    };
    opener.addEventListener('click', () => { if (popup.hidden) { open(); } else { close(); } });
    menu.addEventListener('keydown', event => {
      const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
      if (!step) { return; }
      event.preventDefault();
      const index = items.indexOf(event.target as HTMLButtonElement);
      items[(index + step + items.length) % items.length]!.focus();
    });
    // パネルより先に受け取り、Esc ではメニューだけを閉じる
    const onKeyDown = (event: KeyboardEvent) => {
      if (popup.hidden || event.key !== 'Escape') { return; }
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
      opener.focus();
    };
    const onOutside = (event: Event) => {
      if (!popup.hidden && !event.composedPath().includes(node)) { close(); }
    };
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onOutside, true);
    return {
      node, close,
      dispose() {
        window.removeEventListener('keydown', onKeyDown, true);
        document.removeEventListener('pointerdown', onOutside, true);
        node.remove();
      }
    };
  };
  return {mount, unique};
})();
export {SendToPlaylistMenu};
