/**
 * Canonical TypeScript source for packages/components/src/element/DialogElement.js (Task966).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules
declare const BaseCommandElement: typeof import('./BaseCommandElement').BaseCommandElement;
declare const cssUtil: typeof import('./css').cssUtil;
declare const dll: typeof import('./dll').dll;




const {DialogElement, DialogProps} = (() => {

  const DialogProps = {};
  const DialogAttributes = Object.keys(DialogProps).map(prop => BaseCommandElement.toAttributeName(prop));

  class DialogElement extends BaseCommandElement {
    declare setState: Loose;
    declare _root: Loose;
    declare props: Loose;
    declare state: Loose;
    declare events: Loose;
    declare static importLit: Loose;
    declare _dialog: Loose;
    declare _backdrop: HTMLElement | null;
    declare _closeTimer: ReturnType<typeof setTimeout> | undefined;

    static get propTypes() {
      return DialogProps;
    }

    static get defaultProps() {
      return DialogProps;
    }

    static get observedAttributes() {
      return DialogAttributes;
    }

    static get defaultState() {
      return {
        isOpen: false
      };
    }

    static async getContentsTemplate(state = {}, props = {}, events = {}): Promise<Loose> {
      return null;
    }

    static async getTemplate(state = {}, props = {}, events = {}) {
      const {html} = dll.list || await this.importLit();
      const body = html`
        <style>

        * {
          box-sizing: border-box;
          overscroll-behavior: none;
        }

        *::-webkit-scrollbar {
          background: transparent;
          /*bordedr-radius: 6px;*/
          width: 16px;
        }

        *::-webkit-scrollbar-thumb {
          /*border-radius: 4px;*/
          background: var(--scrollbar-thumb-color, #999);
          box-shadow: 0 0 4px var(--zt-shadow, #333) inset;
          will-change: transform;
        }

        *::-webkit-scrollbar-button {
          display: none;
        }

        #root {
          --dialog-border-width: 12px;
          --dialog-background-color: rgba(48, 48, 48, 0.9);
          --dialog-text-color: #ccc;
          text-align: left;
        }

        button {
          cursor: pointer;
          outline: none;
        }

        .dialog {
          position: fixed;
          top: 50%;
          width: var(--dialog-width, 60vw);
          height: var(--dialog-height, 80vh);
          z-index: 1000000;
          will-change: transform;
          visibility: hidden;
          user-select: none;
          /* Task1174: 開く時は少し下からふわっと（0.18秒）、閉じる時は薄くなって消える（0.12秒）。
             以前は斜めに飛び込んで揺れ（0.5秒）、後ろが暗くなるのは1秒後だった。
             横の位置は --dialog-left（既定は真ん中。設定画面は右寄り）。 */
          left: var(--dialog-left, 50%);
          transform: translate(-50%, calc(-50% + 10px)) scale(0.97);
          opacity: 0;
          border-radius: 16px;
          transform-origin: center center;
          transition: opacity 0.12s ease-in, transform 0.12s ease-in, visibility 0s linear 0.12s;
          border: 1px solid var(--zt-border, rgba(128, 128, 128, 0.5));
        }

        .dialog.is-open {
          visibility: visible;
          opacity: 1;
          transform: translate(-50%, -50%);
          transition: opacity 0.18s cubic-bezier(.2, .8, .2, 1), transform 0.18s cubic-bezier(.2, .8, .2, 1);
        }
        /* パネルの外（画面全体）。押すと閉じる（data-command="close"）。後ろを少し暗くする。
           Task1183: 以前は .dialog の ::before だったため、動く・ずらした枠（transform・--dialog-left）に
           引きずられて中途半端な位置にずれていた。今は枠の外の別の要素で、いつも画面全体を覆う。 */
        .dialog-backdrop {
          position: fixed;
          inset: 0;
          z-index: 999999;
          background: var(--zt-overlay-dark, rgba(0, 0, 0, 0.35));
          opacity: 0;
          visibility: hidden;
          transition: opacity 0.12s ease-in, visibility 0s linear 0.12s;
        }
        .dialog-backdrop.is-open {
          opacity: 1;
          visibility: visible;
          transition: opacity 0.18s ease-out;
        }
        @media (prefers-reduced-motion: reduce) {
          .dialog, .dialog.is-open, .dialog-backdrop, .dialog-backdrop.is-open { transition: none; }
        }

        .dialog-background {
          position: absolute;
          width: 100%;
          height: 100%;
          border-radius: 16px;
          border-width: 16px;
          border-style: solid;
          --hue: calc(var(--current-hue, 0) + 120);
          --hsl: hsla(var(--hue, 0), 50%, 80%, 0.5);
          color: var(--hsl, hsla(120, 50%, 30%, 0.8));
          box-shadow:
            0 0 8px hsl(var(--hue, 0), 50%, 30%),
            0 0 4px hsl(var(--hue, 0), 50%, 50%);
          border-color: currentcolor;
        }

        .dialog.is-open .dialog-background {
          animation-name: hue-roll;
          animation-delay: 1s;
          animation-fill-mode: forwards;
          animation-iteration-count: infinite;
          animation-duration: 30s;
          animation-timing-function: linear;
        }
        @keyframes hue-roll {
            0% {--current-hue: 0;}
          100% {--current-hue: 360;}
        }

        .dialog-inner {
          position: absolute;
          background: hsla(var(--hue, 120), 10%, 15%, 0.9);
          opacity: 1;
          z-index: 100;
          top: -4px;
          left: -4px;
          bottom: -4px;
          right: -4px;
          padding-right: 16px;
          color: var(--dialog-text-color, #ccc);
          overflow: auto;
          overscroll-behavior: none;
          border-radius: 8px;
          border: 12px solid transparent;
          box-shadow: 0 0 0 1px hsla(var(--hue, 0), 50%, 10%, 0.5);
        }

        h1, h2, h3, h4, h5, h6, h7, summary {
          background: var(--zt-info-strong, rgba(3, 147, 147, 1));
          /*box-shadow: 0 0 8px rgba(0, 0, 0, 0.5) inset;*/
          text-shadow: 1px 1px var(--zt-glow-light, #999);
          border-radius: 4px;
          font-weight: bold;
          color: var(--zt-text-inverse, #333);
          padding: 4px 8px;
          margin: 0 8px 0 0;
          text-align: left;
        }

        h3, h4 {
          margin: 0 auto;
          background: var(--zt-overlay-light, rgba(192, 192, 192, 0.8));
          box-shadow: none;
        }

        h3 {
          width: calc(100% - 16px);
        }

        h4 {
          width: calc(100% - 32px);
        }

        summary {
          margin: 0 0 16px;
          cursor: pointer;
          outline: none;
          font-size: 150%;
        }
        summary::-webkit-details-marker {
          color: var(--zt-danger, #f39393);
          text-shadow: 0 0 1px red;
        }
        details: {
          margin: 0 0 16px;
        }
        p {
          padding: 8px;
          margin: 0;
        }

        button, input[type=button] {
          cursor: pointer;
        }

        textarea, input, select, option {
          background: transparent;
          color: var(--dialog-text-color, #ccc);
        }

        </style>
        <div class="dialog-background" data-command="nop">
          <div class="dialog-inner">${(this as Loose).getContentsTemplate(html, state, props, events)}</div>
        </div>
      ` ;

      return html`
        <div id="root" @click=${(events as Loose).onClick}>
          <div class="dialog-backdrop ${(state as Loose).isOpen ? 'is-open' : ''}" data-command="close"></div>
          <div class="dialog ${(state as Loose).isOpen ? 'is-open' : ''}"
            data-command="close">
            <form @change=${(events as Loose).onChange} @keydown=${(events as Loose).onKeyDown} @keyup=${(events as Loose).onKeyUp}>
            ${(state as Loose).isOpen ? body : ''}
            </form>
          </div>
        </div>
      `;
    }

    constructor() {
      super();
      const onKey = this.onKey.bind(this);
      Object.assign(this.events, {
        onChange: this.onChange.bind(this),
        onKeyDown: onKey,
        onKeyUp: onKey
      });
      Object.assign(this.state, this.props);

      cssUtil.registerProps({
        name: '--current-hue',
        syntax: '<number>',
        initialValue: 0,
        inherits: true
      });
    }

    async connectedCallback() {
      await super.connectedCallback();
      if (!this._root) { return; }
      this._dialog = this._root.querySelector('.dialog');
      this._backdrop = this._root.querySelector('.dialog-backdrop');
      // Task1174: 開く動きは transition になった（開き終わったら onOpen）
      this._dialog.addEventListener('transitionend', (e?: Loose) => {
        if (e.target !== this._dialog || e.propertyName !== 'transform') { return; }
        if (this.state.isOpen && this._dialog.classList.contains('is-open')) {
          this.onOpen();
        }
      });
    }

    get isOpen() {
      return this.state.isOpen;
    }

    set isOpen(v: Loose) {
      if (this.isOpen === v) { return; }
      !!v ? this.open() : this.close();
    }

    get dialog() {
      return this._dialog;
    }

    open() {
      this.setState({isOpen: true});
      this._dialog && this._dialog.classList.add('is-open');
      this._backdrop && this._backdrop.classList.add('is-open');
    }

    close() {
      this._dialog && this._dialog.classList.remove('is-open');
      this._backdrop && this._backdrop.classList.remove('is-open');
      // 閉じる動き（0.12秒）の間は中身を残す
      clearTimeout(this._closeTimer);
      this._closeTimer = setTimeout(() => { if (!this._dialog?.classList.contains('is-open')) { this.setState({isOpen: false}); } }, 200);
    }

    toggle() {
      this.isOpen ? this.close() : this.open();
    }

    onCommand(e?: Loose) {
      const {command, param} = e.detail;
      switch (command) {
        case 'close':
          this.close();
          break;
        default:
          return;
      }
      e.stopPropagation();
      e.preventDefault();
    }

    onChange(e?: Loose) {

    }

    onOpen() {
    }

    onKey(e?: Loose) {
      const target = (e.path && e.path[0]) ? e.path[0] : e.target;
      if (target.tagName === 'SELECT' ||
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA') {
        e.stopPropagation();
      }
    }

    attributeChangedCallback(attr?: Loose, oldValue?: Loose, newValue?: Loose) {
    }
  }
  return {DialogElement, DialogProps};
})();

export { DialogElement, DialogProps };
