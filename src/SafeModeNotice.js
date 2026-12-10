// Task1130: 安全モード中であることを、画面の隅に出し続ける（設定が既定値で動いていることに気づけるように）。
// 安全モードの判定と切り替えは Config（advanced-src/Config.ts）が sessionStorage の同じキーで行う。
// GENERATED FROM tools/typescript-stage1/nico-src/SafeModeNotice.ts (Task1179). Edit the .ts and run npm run nico:sync.
//===BEGIN===
// legacy-to-ts: names provided by other bundled modules
const SafeModeNotice = (() => {
    const KEY = 'ZenzaWatchSafeMode';
    const disable = (win = window) => {
        try {
            win.sessionStorage.removeItem(KEY);
        }
        catch (_) { /* 読めない時は何もしない */ }
        const url = new URL(win.location.href);
        if (url.searchParams.has('zenzaSafeMode')) {
            url.searchParams.delete('zenzaSafeMode');
            win.location.replace(url.toString());
        }
        else {
            win.location.reload();
        }
    };
    const render = (doc = document) => {
        if (doc.getElementById('zenzaSafeModeNotice'))
            return null;
        const host = doc.createElement('div');
        host.id = 'zenzaSafeModeNotice';
        const root = host.attachShadow({ mode: 'open' });
        root.innerHTML = `
      <style>
        :host { all: initial; }
        .bar { position: fixed; left: 50%; top: 8px; transform: translateX(-50%); z-index: 2147483000;
          display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; box-sizing: border-box;
          max-width: calc(100vw - 16px); padding: 8px 10px 8px 14px; border-radius: 10px;
          background: #3a2a00; border: 1px solid #ffb02e; color: #ffe8b8;
          font: 13px/1.5 system-ui, "Hiragino Sans", "Yu Gothic UI", sans-serif; box-shadow: 0 4px 16px rgba(0,0,0,.4); }
        b { color: #fff; }
        button { min-height: 32px; padding: 0 12px; border-radius: 6px; border: 0; background: #ffb02e; color: #241a00;
          font: inherit; font-weight: 700; cursor: pointer; }
        button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
      </style>
      <div class="bar" role="status">
        <span><b>ZenzaWatch 安全モード</b>：すべての設定を初期設定で動かしています。保存した設定はそのままで、この間の変更は保存されません。</span>
        <button type="button">解除して開き直す</button>
      </div>`;
        root.querySelector('button').addEventListener('click', () => disable(doc.defaultView));
        (doc.body || doc.documentElement).append(host);
        return host;
    };
    const show = (active, win = window) => {
        if (!active || win !== win.top)
            return;
        const doc = win.document;
        if (doc.body)
            render(doc);
        else
            doc.addEventListener('DOMContentLoaded', () => { if (doc.defaultView)
                render(doc); }, { once: true });
    };
    return { show, render, disable, KEY };
})();
//===END===
export {
  SafeModeNotice
};
