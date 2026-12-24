/**
 * Canonical TypeScript source for src/constant.js (Task1179).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules


const CONSTANT = {
  // ボタンから開くメニュー（.zenzaPopupMenu）が開いている条件。constant.ts の共通の CSS だけが使う
  MENU_OPEN: '.show, :is(.controlButton, .menuButton, .commentPanel-menu-toggle):focus-within > .zenzaPopupMenu, ' +
    ':is(.controlButton, .menuButton) > .zenzaPopupMenu:hover, ' +
    // 共有ボタンのメニューだけは、マウスを乗せると開く（ボタンの隣の要素）
    '.zenzaTweetButton:is(:hover, :focus-visible) + .shareQuickActions, .shareQuickActions:is(:hover, :focus-within)',

  BASE_Z_INDEX: 6000002,

  CONTROL_BAR_HEIGHT: 40,

  SIDE_PLAYER_WIDTH: 400,
  SIDE_PLAYER_HEIGHT: 225,

  BIG_PLAYER_WIDTH: 896,
  BIG_PLAYER_HEIGHT: 480,

  RIGHT_PANEL_WIDTH: 320,
  BOTTOM_PANEL_HEIGHT: 240,

  // video.src クリア用。
  // 空文字だとbase hrefと連結されて http://www.nicovideo.jp が参照されるという残念な理由で // を指定している
  BLANK_VIDEO_URL: '//',

  BLANK_PNG: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQYV2NgYGD4DwABBAEAcCBlCwAAAABJRU5ErkJggg==',

  MEDIA_ERROR: {
    MEDIA_ERR_ABORTED: 1,
    MEDIA_ERR_NETWORK: 2,
    MEDIA_ERR_DECODE: 3,
    MEDIA_ERR_SRC_NOT_SUPPORTED: 4
  }
};

(CONSTANT as Loose).BASE_CSS_VARS = (() => {
  const vars = {
    'base-bg-color': '#333',
    'base-fore-color': '#ccc',
    'light-text-color': '#fff',
    'scrollbar-bg-color': '#222',
    'scrollbar-thumb-color': '#666',
    'item-border-color': '#888',
    'hatsune-color': '#039393',
    'enabled-button-color': '#9cf'
  };
  const dt = new Date().toISOString();
  // if (/^\d{4}-(03-09|08-31)/.test(dt)) {
    vars['scrollbar-thumb-color'] = vars['hatsune-color'];
  // }

  return '#zenzaVideoPlayerDialog, .zenzaRoot {\n' +
      Object.keys(vars).map(key => `--${key}:${(vars as Loose)[key]};`).join('\n') +
  '\n}';
})();
(CONSTANT as Loose).COMMON_CSS = `
  ${(CONSTANT as Loose).BASE_CSS_VARS}

  .xDomainLoaderFrame {
    border: 0;
    position: fixed;
    top: -999px;
    left: -999px;
    width: 1px;
    height: 1px;
    border: 0;
    contain: paint;
  }

  .ZenButton {
    display: none;
    opacity: 0.8;
    position: absolute;
    z-index: ${CONSTANT.BASE_Z_INDEX + 100000};
    cursor: pointer;
    font-size: 8pt;
    width: 32px;
    height: 26px;
    padding: 0;
    line-height: 26px;
    font-weight: bold;
    text-align: center;
    transition: box-shadow 0.2s ease, opacity 0.4s ease;
    user-select: none;
    transform: translate(-50%, -50%);
    contain: layout style;
  }
  .ZenButton:hover {
    opacity: 1;
  }
    .ZenButtonInner {
      background: #eee;
      color: #000;
      border: outset 1px;
      box-shadow: 2px 2px rgba(0, 0, 0, 0.8);
    }
    .ZenButton:active .ZenButtonInner {
      border: inset 1px;
      transform: translate(2px, 2px);
      box-shadow: 0 0 rgba(0, 0, 0, 0.8);
    }

  .ZenButton.show {
    display: inline-block;
  }

  /* Task1203: ボタンから開くメニューの共通の見た目と動き。押したボタンの大きさから、そのまま広がって開く。
     --menu-w: メニューの幅、--menu-tw / --menu-th: ボタンの幅と高さ、--menu-shift: 端からはみ出さないための横のずれ、--menu-tr: ボタンの右側にはみ出す幅。
     縦に置く基準はボタンの上端（.is-up は下端）。帯の部分は押しても下へ通すので、ボタンの上を押すと閉じる。 */
  .zenzaPopupMenu {
    --menu-tw: 36px;
    --menu-th: 32px;
    --menu-shift: 0px;
    --menu-from: inset(0 var(--menu-tr, 0px) calc(100% - var(--menu-th)) calc(100% - var(--menu-tw) - var(--menu-tr, 0px)) round 6px);
    display: block;
    position: absolute;
    box-sizing: border-box;
    width: var(--menu-w, 300px);
    padding: 36px 8px 8px;
    background: var(--zt-surface-3, #3b414d);
    color: var(--zt-text-0, #fff);
    border: 0;
    border-radius: 10px;
    font-size: 13px;
    line-height: 30px;
    text-align: left;
    text-shadow: none;
    white-space: nowrap;
    z-index: 50000;
    user-select: none;
    cursor: default;
    visibility: visible;
    opacity: 1;
    pointer-events: none;
    clip-path: inset(0 0 0 0 round 10px);
    transition: clip-path 0.24s cubic-bezier(.2,.8,.2,1), opacity 0.04s linear, visibility 0s;
  }
  .zenzaPopupMenu.is-up {
    --menu-from: inset(calc(100% - var(--menu-th)) calc(100% - var(--menu-tw) + var(--menu-shift)) 0 calc(0px - var(--menu-shift)) round 6px);
    padding: 8px 8px 38px;
  }
  .zenzaPopupMenu > :not(.caption) {
    pointer-events: auto;
    transition: opacity 0.15s linear 0.07s, transform 0.22s cubic-bezier(.2,.8,.2,1) 0.04s;
  }

  /* 閉じている時。開いた印（.show、または開く条件ごとの :not）が無い間はボタンの大きさまで縮む */
  .zenzaPopupMenu:not(${CONSTANT.MENU_OPEN}) {
    visibility: hidden;
    opacity: 0;
    clip-path: var(--menu-from);
    transition: clip-path 0.15s cubic-bezier(.4,0,.7,.4), opacity 0.05s linear 0.12s, visibility 0s linear 0.17s;
  }
  .zenzaPopupMenu:not(${CONSTANT.MENU_OPEN}) > * {
    pointer-events: none;
    opacity: 0;
    transform: translateY(-10px);
    transition: opacity 0.07s linear, transform 0s linear 0.17s;
  }
  .zenzaPopupMenu.is-up:not(${CONSTANT.MENU_OPEN}) > :not(.caption) {
    transform: translateY(10px);
  }
  @media (prefers-reduced-motion: reduce) {
    .zenzaPopupMenu, .zenzaPopupMenu > *, .zenzaPopupMenu li { transition: none !important; }
  }

  .zenzaPopupMenu .caption {
    position: absolute;
    top: 0;
    left: 12px;
    margin: 0;
    padding: 0;
    line-height: 34px;
    font-weight: bold;
    pointer-events: none;
  }
  .zenzaPopupMenu.is-up .caption {
    top: auto;
    bottom: 0;
    left: calc(var(--menu-tw) + 10px - var(--menu-shift));
  }
  .zenzaPopupMenu.is-up.is-captionLeft .caption {
    left: 12px;
  }
  .zenzaPopupMenu .menuHead {
    margin: 8px 4px 3px;
    font-size: 12px;
    line-height: 18px;
    color: var(--zt-text-1, #c9d0dd);
  }
  .zenzaPopupMenu ul {
    display: grid;
    grid-template-columns: repeat(var(--menu-cols, 1), minmax(0, 1fr));
    gap: 4px;
    margin: 0;
    padding: 0;
  }
  .zenzaPopupMenu ul > li {
    position: relative;
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    margin: 0;
    padding: 0 9px;
    border: 0;
    border-radius: 6px;
    background: var(--zt-surface-1, #2a2f39);
    font-size: 13px;
    line-height: 30px;
    list-style-type: none;
    cursor: pointer;
    transition: background-color 0.09s, transform 0.09s;
  }
  .zenzaPopupMenu ul > li:hover {
    background: var(--zt-surface-mid, #566074);
  }
  .zenzaPopupMenu ul > li:active {
    transform: translateY(1px);
  }
  .zenzaPopupMenu ul > li.selected {
    background: var(--zt-surface-light, #fff);
    color: var(--zt-text-inverse, #14171d);
    font-weight: bold;
  }
  .zenzaPopupMenu ul > li.is-wide {
    grid-column: 1 / -1;
  }
  .zenzaPopupMenu ul > li.is-danger {
    color: var(--zt-danger-soft, #ffb0bb);
  }
  .zenzaPopupMenu ul.is-center > li {
    justify-content: center;
    padding: 0 2px;
  }
  .zenzaPopupMenu li[data-icon]::before {
    content: '';
    flex: none;
    width: 16px;
    height: 16px;
    background: currentColor;
    opacity: 0.75;
    -webkit-mask: var(--menu-icon) center / contain no-repeat;
    mask: var(--menu-icon) center / contain no-repeat;
  }
  .zenzaPopupMenu li[data-icon="shuffle"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h3l8 9h3M3 15h3l2-2.4M12 8.3l2-2.3h3M15 3.5L17.5 6 15 8.5M15 12.5l2.5 2.5-2.5 2.5"/></svg>'); }
  .zenzaPopupMenu li[data-icon="reverse"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4v12M3 13l3 3 3-3M14 16V4M11 7l3-3 3 3"/></svg>'); }
  .zenzaPopupMenu li[data-icon="date"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 5h13v11.5h-13zM3.5 8.5h13M7 3v3M13 3v3"/></svg>'); }
  .zenzaPopupMenu li[data-icon="play"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4l10 6-10 6z"/></svg>'); }
  .zenzaPopupMenu li[data-icon="heart"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 16.5S3 12.5 3 7.8A3.7 3.7 0 0 1 10 6a3.7 3.7 0 0 1 7 1.8c0 4.7-7 8.7-7 8.7z"/></svg>'); }
  .zenzaPopupMenu li[data-icon="comment"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h14v9.5H9L5.5 16.5v-3H3z"/></svg>'); }
  .zenzaPopupMenu li[data-icon="title"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h12M10 5v11"/></svg>'); }
  .zenzaPopupMenu li[data-icon="long"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h14M3 10h14M3 14h14"/></svg>'); }
  .zenzaPopupMenu li[data-icon="short"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h14M3 10h9M3 14h5"/></svg>'); }
  .zenzaPopupMenu li[data-icon="save"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3v9M6.5 8.5L10 12l3.5-3.5M3.5 13v3.5h13V13"/></svg>'); }
  .zenzaPopupMenu li[data-icon="load"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 12V3M6.5 6.5L10 3l3.5 3.5M3.5 13v3.5h13V13"/></svg>'); }
  .zenzaPopupMenu li[data-icon="unseen"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 10S5.5 5 10 5s7.5 5 7.5 5-3 5-7.5 5-7.5-5-7.5-5zM10 8.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM4 16.5L16 3.5"/></svg>'); }
  .zenzaPopupMenu li[data-icon="check"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5l4 4L17 5"/></svg>'); }
  .zenzaPopupMenu li[data-icon="trash"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h12M8 6V3.5h4V6M5.5 6l.8 10.5h7.4L14.5 6"/></svg>'); }
  .zenzaPopupMenu li[data-icon="clock"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 6v4.3l3 1.7"/></svg>'); }
  .zenzaPopupMenu li[data-icon="nicoru"] { --menu-icon: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM7 8v.5M13 8v.5M6.8 11.5c1.5 2.3 4.9 2.3 6.4 0"/></svg>'); }

  body.showNicoVideoPlayerDialog #external_nicoplayer {
    transform: translate(-9999px, 0);
  }

  #ZenzaWatchVideoPlayerContainer .atsumori-root {
    position: absolute;
    z-index: 10;
  }

  #zenzaVideoPlayerDialog.is-guest .forMember {
    display: none;
  }
  #zenzaVideoPlayerDialog .forGuest {
    display: none;
  }
  #zenzaVideoPlayerDialog.is-guest .forGuest {
    display: inherit;
  }

  .scalingUI {
    transform: scale(var(--zenza-ui-scale));
  }
`.trim();


(CONSTANT as Loose).SCROLLBAR_CSS = `
  .videoInfoTab::-webkit-scrollbar,
  #listContainer::-webkit-scrollbar,
  .zenzaCommentPreview::-webkit-scrollbar,
  .mylistSelectMenuInner::-webkit-scrollbar {
    background: var(--scrollbar-bg-color);
    width: 16px;
  }

  .videoInfoTab::-webkit-scrollbar-thumb,
  #listContainer::-webkit-scrollbar-thumb,
  .zenzaCommentPreview::-webkit-scrollbar-thumb,
  .mylistSelectMenuInner::-webkit-scrollbar-thumb {
    border-radius: 0;
    background: var(--scrollbar-thumb-color);
    will-change: transform;
  }

  .videoInfoTab::-webkit-scrollbar-button,
  #listContainer::-webkit-scrollbar-button,
  .zenzaCommentPreview::-webkit-scrollbar-button,
  .mylistSelectMenuInner::-webkit-scrollbar-button {
    display: none;
  }
`.trim();

export {CONSTANT};
