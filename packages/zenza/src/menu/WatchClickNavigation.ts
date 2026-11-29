/** Official CommonHeader public event adapter; no third-party script knowledge. */
class OfficialHeaderClickBridge {
  private claimed = new WeakSet<Event>();
  private hooked = new WeakSet<object>();
  private covered = false;
  private enabled = true;
  private blocked = 0;
  private w: Window & typeof globalThis;
  constructor(w: Window & typeof globalThis) {
    this.w = w;
    this.install();
    // The official loader constructs the header in the script's target load
    // handler. Capture runs first, after the UMD export has been assigned.
    w.document.addEventListener('load', this.onLoad, true);
    w.addEventListener('pageshow', () => { this.enabled = true; w.document.addEventListener('load', this.onLoad, true); });
    w.addEventListener('pagehide', () => {
      this.enabled = false;
      w.document.removeEventListener('load', this.onLoad, true);
    });
  }
  private onLoad = (e: Event): void => {
    if (e.target instanceof this.w.HTMLScriptElement) this.install();
  };
  private install(): void {
    const exported = (this.w as unknown as {CommonHeader?: {default?: {prototype?: {on?: Function}}}}).CommonHeader;
    const proto = exported?.default?.prototype;
    if (!proto || typeof proto.on !== 'function' || this.hooked.has(proto)) return;
    // Existing registrations cannot be removed with the public API. Never
    // claim coverage when the header was already mounted before interception.
    if (this.w.document.querySelector('#CommonHeader')?.childElementCount) return;
    const original = proto.on;
    const bridge = this;
    const wrapped = function(this: unknown, name: string, listener: unknown, ...args: unknown[]) {
      if (name !== 'commonHeader:linkClick' || typeof listener !== 'function') {
        return Reflect.apply(original, this, [name, listener, ...args]);
      }
      const guarded = function(this: unknown, payload: {nativeEvent?: Event}, ...rest: unknown[]) {
        if (bridge.enabled && payload?.nativeEvent && bridge.claimed.has(payload.nativeEvent)) {
          bridge.blocked++;
          return;
        }
        return Reflect.apply(listener, this, [payload, ...rest]);
      };
      const result = Reflect.apply(original, this, [name, guarded, ...args]);
      bridge.covered = true;
      return result;
    };
    try { proto.on = wrapped; if (proto.on === wrapped) this.hooked.add(proto); } catch { /* fallback */ }
  }
  claim(event: MouseEvent): {mode: string; blocked: () => number} {
    const header = this.w.document.querySelector('#CommonHeader');
    const inside = !!header && event.composedPath().includes(header);
    if (!inside) return {mode: 'ordinary', blocked: () => 0};
    if (this.enabled && this.covered) {
      const before = this.blocked;
      this.claimed.add(event);
      return {mode: 'header-bridge', blocked: () => this.blocked - before};
    }
    event.stopImmediatePropagation();
    return {mode: 'header-safe-fallback', blocked: () => 0};
  }
}
class WatchClickNavigation {
  private static bridges = new WeakMap<Window, OfficialHeaderClickBridge>();
  static install(w: Window & typeof globalThis): void {
    if (!this.bridges.has(w)) this.bridges.set(w, new OfficialHeaderClickBridge(w));
  }
  // Task1133: ページ側の部品のうち、取り消し（preventDefault）を見ずにログを送ってから location.href で
  // 自分で移動するもの。ここだけはクリックをページへ渡さない（マイページ・ユーザーページの「新着」タブ）。
  static SELF_NAVIGATING = '[class~="TimelineItem-contentBody"]';
  static begin(w: Window & typeof globalThis, event: MouseEvent, _watchId: string, launch: () => void): void {
    this.install(w);
    event.preventDefault();
    const claim = this.bridges.get(w)!.claim(event);
    if (claim.mode === 'ordinary' && event.composedPath().some(node =>
      typeof (node as Element)?.matches === 'function' && (node as Element).matches(this.SELF_NAVIGATING))) {
      event.stopPropagation();
    }
    w.setTimeout(launch, 0);
  }
}
WatchClickNavigation.install(window);
export {WatchClickNavigation};
