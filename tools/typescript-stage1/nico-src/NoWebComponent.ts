/**
 * Canonical TypeScript source for packages/components/src/element/NoWebComponent.js (Task1180).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules

// <noscript> <noframes> のようなもの. 未対応ブラウザでだけ中が見える
if (window.customElements && !customElements.get('no-web-component')) {
  window.customElements.define('no-web-component', class extends HTMLElement {
    constructor() {
      super();
      this.hidden = true;
      this.attachShadow({mode: 'open'});
    }
  });
}

export {};
