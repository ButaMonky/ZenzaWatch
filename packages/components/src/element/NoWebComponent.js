
// GENERATED FROM tools/typescript-stage1/nico-src/NoWebComponent.ts (Task1180). Edit the .ts and run npm run nico:sync.
//===BEGIN===
// legacy-to-ts: names provided by other bundled modules
// <noscript> <noframes> のようなもの. 未対応ブラウザでだけ中が見える
if (window.customElements && !customElements.get('no-web-component')) {
    window.customElements.define('no-web-component', class extends HTMLElement {
        constructor() {
            super();
            this.hidden = true;
            this.attachShadow({ mode: 'open' });
        }
    });
}
//===END===
