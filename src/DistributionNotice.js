// Task1129: 旧名の配布物（ZenzaWatch DEV版 fix playlist / ZenzaWatch-dev.user.js）を使っている人に、
// 名前を変えた配布物（ZenzaWatch DEV版 (BM ver.) / ZenzaWatch-dev_BM.user.js）への移行を一度だけ案内する。
// 旧名は本家・kphrx版と名前も作者の識別も同じで、両方を入れると上書きになっていた。
// GENERATED FROM tools/typescript-stage1/nico-src/DistributionNotice.ts (Task1179). Edit the .ts and run npm run nico:sync.
//===BEGIN===
// legacy-to-ts: names provided by other bundled modules
const DistributionNotice = (() => {
    const INSTALL_URL = 'https://github.com/ButaMonky/ZenzaWatch#' + encodeURIComponent('かんたんインストール');
    const DISMISSED = 'ZenzaWatchNotice_distribution.dismissed';
    const read = (storage) => { try {
        return storage.getItem(DISMISSED);
    }
    catch (_) {
        return '1';
    } };
    const write = (storage, value) => { try {
        storage.setItem(DISMISSED, value);
    }
    catch (_) { /* 閉じるだけ */ } };
    const shouldShow = (distribution, win = window) => distribution === 'legacy' && win === win.top && /(^|\.)nicovideo\.jp$/.test(win.location.hostname) &&
        read(win.localStorage) !== '1' && read(win.sessionStorage) !== '1';
    const render = (doc = document) => {
        if (doc.getElementById('zenzaDistributionNotice'))
            return null;
        const host = doc.createElement('div');
        host.id = 'zenzaDistributionNotice';
        const root = host.attachShadow({ mode: 'open' });
        root.innerHTML = `
      <style>
        :host { all: initial; }
        .card { position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; box-sizing: border-box;
          width: min(380px, calc(100vw - 32px)); padding: 16px; border-radius: 12px; background: #15181d;
          border: 1px solid #2f343d; color: #e8eaed; box-shadow: 0 8px 24px rgba(0,0,0,.45);
          font: 13px/1.7 system-ui, "Hiragino Sans", "Yu Gothic UI", sans-serif; }
        h2 { margin: 0 0 6px; font-size: 14px; font-weight: 700; }
        p { margin: 0 0 12px; color: #c9cdd3; }
        .actions { display: flex; flex-wrap: wrap; gap: 8px; }
        a, button { box-sizing: border-box; min-height: 36px; padding: 0 14px; border-radius: 8px; font: inherit;
          font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; text-decoration: none; }
        a { background: #3ea6ff; color: #0b0c0f; border: 0; }
        button { background: transparent; color: #c9cdd3; border: 1px solid #3a404a; font-weight: 500; }
        a:focus-visible, button:focus-visible { outline: 2px solid #8cc8ff; outline-offset: 2px; }
      </style>
      <section class="card" role="dialog" aria-labelledby="t">
        <h2 id="t">ZenzaWatch の名前が変わりました</h2>
        <p>この版は「ZenzaWatch DEV版 (BM ver.)」に名前を変えて配布しています。新しい版は本家・kphrx版と上書きし合わずに入れられます。
          新しい版を入れたら、この版（DEV版 fix playlist）は削除してください。設定はそのまま引き継がれます。</p>
        <div class="actions">
          <a href="${INSTALL_URL}" target="_blank" rel="noopener" data-act="install">新しい版を入れる</a>
          <button type="button" data-act="later">あとで</button>
          <button type="button" data-act="never">今後表示しない</button>
        </div>
      </section>`;
        root.addEventListener('click', event => {
            const act = event.target.closest?.('[data-act]')?.dataset.act;
            if (!act)
                return;
            write(act === 'never' ? doc.defaultView.localStorage : doc.defaultView.sessionStorage, '1');
            host.remove();
        });
        (doc.body || doc.documentElement).append(host);
        return host;
    };
    // ページと本体の準備が落ち着いてから出す（読み込み中の画面に重ねない）。
    const DELAY = 3000;
    const show = (distribution, win = window, delay = DELAY) => {
        if (!shouldShow(distribution, win))
            return;
        win.setTimeout(() => {
            const doc = win.document;
            if (win.closed || !doc?.defaultView || !shouldShow(distribution, win))
                return;
            render(doc);
        }, delay);
    };
    return { show, shouldShow, render, INSTALL_URL };
})();
//===END===
export {
  DistributionNotice
};
