/**
 * Canonical TypeScript source for packages/lib/src/nico/modernLazyload.js (Task1179).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules

(() => { // 古いページで使われているがパフォーマンス的にちょっとアレなのでリプレースする
  if (window !== top || location.host !== 'www.nicovideo.jp') {
    return;
  }
  const override = () => {
    const LazyImage = (window as Loose).Nico && (window as Loose).Nico.LazyImage;
    if (!LazyImage) { return; }
    const isInitialized = !!LazyImage.pageObserver;
    console.log('override Nico.LazyImage...', {isInitialized});
    if (isInitialized) {
      clearInterval(LazyImage.pageObserver);
    }
    Object.assign(LazyImage, {
      isInitialized: false,
      waitings: {
        get length() { return 0; },
        push(v?: Loose) { return v; },
        splice() { return []; }
      },
      initialize() {
        this.isInitialized = true;
        this._setPageObserver();
      },
      reset() {
        if (this.isInitialized) { return; }
        console.log('reset and initialize');
        this.initialize();
      },
      enqueue() {
        if (!(this as Loose).intersectionObserver) {
          this.initialize();
        }
        const items = document.querySelectorAll(`.${(this as Loose).className}:not(.is-lazy-loading)`);
        for (const item of items) {
          item.classList.add('is-lazy-loading');
          (this as Loose).intersectionObserver.observe(item);
        }
      },
      _loadImage(item?: Loose) {
        if (!(item instanceof HTMLElement)) {
          throw new Error('無視していいエラー'); // override前のメソッドから呼ばれたので例外を投げて強制ストップ
        }
        const src = item.getAttribute((this as Loose).attrName);
        item.classList.remove((this as Loose).className, 'is-lazy-loading');
        if (src && item.getAttribute((this as Loose).adjustAttrName)) {
          this._adjustSizeAndLoad(item, src);
        } else if (src) {
          item.setAttribute('src', src);
        }
        item.setAttribute((this as Loose).attrName, '');
        item.addEventListener('error', e => {
          console.warn('error', e.target);
          (e.target || item)
            .dispatchEvent(
              new CustomEvent((this as Loose).errorEventName,
                {detail: {src}, bubbles: true, composed: true}));
        });
      },
      _adjustSizeAndLoad(item?: Loose, src?: Loose) {
        const img = new Image();
        img.src = src;
        const load = () => {
          requestAnimationFrame(() => {
            item.style.objectFit = 'contain';
            item.setAttribute('src', src);
          });
        };
        if (typeof img.decode !== 'function') {
          load();
          return;
        }
        try {
          img.decode().then(load, load);
        } catch (e: Loose) {
          load();
        }
      },
      _setPageObserver() {
        if (!(this as Loose).intersectionObserver) {
          const intersectionObserver = (this as Loose).intersectionObserver = new IntersectionObserver(entries => {
            const inviews =
              entries.filter(entry => entry.isIntersecting).map(entry => entry.target);
              for (const item of inviews) {
                intersectionObserver.unobserve(item);
                this._loadImage(item);
              }
          }, { rootMargin: `${(this as Loose).margin}px`});
        }

        if (!(this as Loose).mutationObserver) {
          const mutationObserver = (this as Loose).mutationObserver = new MutationObserver(mutations => {
            const isAdded = mutations.find(
              mutation => mutation.addedNodes && mutation.addedNodes.length > 0);
            if (isAdded) { this.enqueue(); }
          });
          mutationObserver.observe(
            document.body,
            {childList: true, characterData: false, attributes: false, subtree: true}
          );
        }

        this.enqueue();
      },
      _getBottomLoadingThreshold() {
        return Number.MAX_SAFE_INTEGER;
      },
      _sortWaitings() {
      }
    });

    if (isInitialized) {
      LazyImage.initialize();
    }
    // window.addEventListener('scroll', () => {LazyImage.initialize();}, {passive: true, once: true});
  };


  if ((window as Loose).Nico && (window as Loose).Nico.LazyImage && IntersectionObserver && MutationObserver) {
    override();
  } else if (IntersectionObserver && MutationObserver) {
    window.addEventListener('DOMContentLoaded', override, {once: true, bubbles: true} as Loose);
  }
})();

export {};
