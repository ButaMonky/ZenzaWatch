import {PlaybackStartupTrace} from '../../../../src/PlaybackStartupTrace';
import {ZenzaWatch} from '../../../../src/ZenzaContext';
import {uq} from '../../../lib/src/uQuery';
import {nicoUtil} from '../../../lib/src/nico/nicoUtil';
import {cssUtil} from '../../../lib/src/css/css';
import {PagePreviewGuard} from '../init/PagePreviewGuard';
import {WatchClickNavigation} from './WatchClickNavigation';
import {VideoInfoLoader} from '../../../lib/src/nico/VideoInfoLoader';
// GENERATED FROM tools/typescript-stage1/nico-src/HoverMenu.ts (Task902). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require PlaybackStartupTrace
//@require PagePreviewGuard
//@require WatchClickNavigation
//@require VideoInfoLoader
class HoverMenu {
    constructor(param) {
        this.initialize(param);
    }
    static canStartOnSearch(config) {
        return location.host === 'www.nicovideo.jp' && /^\/search(?:\/|$)/.test(location.pathname) &&
            !!document.body && !config.props.overrideWatchLink;
    }
    initialize(param) {
        this._playerConfig = param.playerConfig;
        const $view = this._$view = uq('<zen-button class="ZenButton"><div class="ZenButtonInner scalingUI">Zen</div></zen-button>');
        // Task1048: 公式の視聴ページ（/watch/・/shorts/）でも「クリックで ZenzaWatch を開く」を使う。
        // 以前は視聴ページだけ除外して Zen ボタンの方式に戻していたため、この設定をONにしていても
        // 視聴ページでは関連動画などをクリックすると公式のページ遷移になり、Zen ボタンも出ない設定の人は
        // ZenzaWatch を呼び出せなかった。
        if (this._playerConfig.props.overrideWatchLink &&
            location && location.host.endsWith('.nicovideo.jp')) {
            this._overrideWatchLink();
        }
        else {
            this._onHoverEnd = _.debounce(this._onHoverEnd.bind(this), 500);
            $view.on(location.host.includes('google') ? 'mouseup' : 'click', this._onClick.bind(this));
            // Google opens on mouseup; also cancel its following anchor click.
            if (location.host.includes('google')) {
                $view.on('click', (e) => { e.preventDefault(); e.stopPropagation(); });
            }
            ZenzaWatch.emitter.on('hideHover', () => this._hideButton());
            // Task1185: 以前はページのどこかが少しでもスクロールする（自動で流れるタイトル・横に動く一覧など）と
            // ボタンを消し、マウスを乗せ直すまで出なかった。乗せているリンクが動くスクロールだけで消す
            document.addEventListener('scroll', (e) => this._onScroll(e), true);
            // 最後のマウスの位置（リンクが作り直された時に、その場所のリンクを探し直すため）
            document.addEventListener('mousemove', (e) => { this._pointer = { x: e.clientX, y: e.clientY }; }, { passive: true, capture: true });
            window.addEventListener('resize', () => this._hideButton());
            document.addEventListener('click', () => this._hideButton());
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    this._hideButton();
                }
            });
            uq('body')
                .on('mouseover', this._onHover.bind(this))
                .on('mouseover', this._onHoverEnd)
                .on('mouseout', this._onMouseout.bind(this))
                .append($view);
            if (HoverMenu.canStartOnSearch(this._playerConfig)) {
                // The pointer may already be inside a result when the page-world script starts.
                const hovered = document.querySelectorAll('main :hover');
                const target = hovered[hovered.length - 1];
                if (target) {
                    this._onHover({ target });
                    this._onHoverEnd({ target }, true);
                }
            }
        }
    }
    waitForPlayerIdle() {
        if (this._hoverElement || this._playerPromise || this._playerUnavailable ||
            document.hidden || !window.requestIdleCallback) {
            return Promise.resolve();
        }
        if (this._playerIdle) {
            return this._playerIdle;
        }
        return this._playerIdle = new Promise(resolve => {
            const end = performance.now() + 400;
            let callback;
            const finish = () => {
                window.cancelIdleCallback(callback);
                document.removeEventListener('visibilitychange', finish);
                this._playerIdle = this._wakePlayerSetup = undefined;
                resolve();
            };
            const idle = (deadline) => {
                const remaining = end - performance.now();
                if (deadline.didTimeout || remaining <= 0 || deadline.timeRemaining() >= 12) {
                    finish();
                }
                else {
                    callback = window.requestIdleCallback(idle, { timeout: Math.ceil(remaining) });
                }
            };
            this._wakePlayerSetup = finish;
            document.addEventListener('visibilitychange', finish);
            callback = window.requestIdleCallback(idle, { timeout: 400 });
        });
    }
    setPlayer(player) {
        if (this._player !== player) {
            this._pagePreviewGuard?.dispose();
            this._pagePreviewGuard = new PagePreviewGuard(player);
        }
        this._player = player;
        if (this._playerResolve) {
            this._playerResolve(player);
        }
    }
    setPlayerUnavailable() {
        this._playerUnavailable = true;
        this._wakePlayerSetup?.();
        this._hideButton();
        this._playerResolve?.(null);
    }
    _getPlayer() {
        this._wakePlayerSetup?.();
        if (this._playerUnavailable) {
            return Promise.resolve(null);
        }
        if (this._player) {
            return Promise.resolve(this._player);
        }
        if (!this._playerPromise) {
            this._playerPromise = new Promise(resolve => {
                this._playerResolve = resolve;
            });
        }
        return this._playerPromise;
    }
    _closest(target) {
        if (!target?.closest) {
            return null;
        }
        // The official search result uses a div[data-anchor-href] for its entire
        // card; thumbnail/title are nested anchors but caption/date are not.
        // Google can wrap video destinations in /url redirects.
        const selector = location.host.includes('google') ?
            'a[href],a[data-href]' :
            'a[href*="watch/"],a[href*="shorts/"],a[href*="nico.ms/"],a[data-href],[data-anchor-href],.UadVideoItem-link';
        return target.closest(selector);
    }
    _getWatchReference(target) {
        if (!target) {
            return null;
        }
        // An actual anchor navigates to href, not to its dataset attributes. In
        // particular, a native official-player link may carry a stale data-href
        // from a surrounding card; do not replace its explicit official route.
        const href = target.getAttribute?.('href');
        const nativeHref = typeof href === 'string' && href.trim() &&
            !href.trim().startsWith('#') ? href : null;
        const candidates = [
            nativeHref,
            nativeHref ? target.href : null,
            target.getAttribute?.('data-href'),
            target.getAttribute?.('data-anchor-href')
        ];
        for (const candidate of candidates) {
            if (typeof candidate !== 'string' || !candidate) {
                continue;
            }
            let url;
            try {
                url = new URL(candidate, location.href);
                // Resolve one Google /url?url= or ?q= hop, but never arbitrary hosts.
                if (/^(?:www\.)?google\.(?:com|co\.jp)$/.test(url.hostname) &&
                    url.pathname === '/url') {
                    const destination = url.searchParams.get('url') || url.searchParams.get('q');
                    if (!destination || !/^https?:\/\//.test(destination)) {
                        continue;
                    }
                    url = new URL(destination);
                }
            }
            catch (_) {
                continue;
            }
            if (!/^https?:$/.test(url.protocol) ||
                !['www.nicovideo.jp', 'sp.nicovideo.jp', 'nico.ms'].includes(url.hostname)) {
                continue;
            }
            const watchId = nicoUtil.getWatchId(url.href);
            if (watchId && /^[a-z0-9]+$/.test(watchId) && !watchId.startsWith('lv')) {
                return { watchId, url };
            }
        }
        return null;
    }
    /** popover を使えない古いブラウザでは :popover-open が例外になる（ボタンが一度も出なくなっていた） */
    _isPopoverOpen(view) {
        if (!view) {
            return false;
        }
        try {
            return view.matches(':popover-open');
        }
        catch (_) {
            return false;
        }
    }
    _onScroll(e) {
        const scroller = e.target;
        const hovered = this._hoverElement;
        // 乗せているリンクを含まない所（別の一覧・流れるタイトルなど）のスクロールでは消さない
        if (hovered && scroller && scroller !== document && scroller !== document.documentElement &&
            scroller !== document.body && typeof scroller.contains === 'function' && !scroller.contains(hovered)) {
            return;
        }
        this._hideButton();
    }
    /**
     * Task1185: ボタンを出している間に、ページ側がそのリンク（カード）を作り直すことがある（公式のサムネのプレビューが
     * 始まった時など）。ボタンはリンクの中に置いているので一緒に消え、マウスを動かさない限り出直さなかった。
     * 出している間だけページの変化を見て、消えたらマウスの下のリンクを探し直してすぐ出す。
     */
    _watchDetach() {
        if (this._detachObserver || typeof MutationObserver === 'undefined' || !document.body) {
            return;
        }
        this._detachObserver = new MutationObserver(() => {
            const view = this._$view[0];
            if (view?.isConnected && this._hoverElement?.isConnected) {
                return;
            }
            if (this._reacquireFrame) {
                return;
            }
            this._reacquireFrame = requestAnimationFrame(() => {
                this._reacquireFrame = undefined;
                this._reacquire();
            });
        });
        this._detachObserver.observe(document.body, { childList: true, subtree: true });
    }
    _stopWatchDetach() {
        this._detachObserver?.disconnect();
        this._detachObserver = undefined;
        if (this._reacquireFrame) {
            cancelAnimationFrame(this._reacquireFrame);
            this._reacquireFrame = undefined;
        }
    }
    _reacquire() {
        const view = this._$view[0];
        if (view?.isConnected && this._hoverElement?.isConnected) {
            return;
        }
        const point = this._pointer;
        const under = point && document.elementFromPoint(point.x, point.y);
        const target = under && !view?.contains(under) ? this._closest(under) : null;
        if (!target) {
            this._hideButton();
            return;
        }
        this._hoverElement = target;
        // 待たずに出す（間引きの付いていない本体を呼ぶ）
        HoverMenu.prototype._onHoverEnd.call(this, { target: under });
    }
    _onHover(e) {
        if (typeof e.clientX === 'number') {
            this._pointer = { x: e.clientX, y: e.clientY };
        }
        if (this._$view[0]?.contains(e.target)) {
            return;
        }
        const target = this._closest(e.target);
        if (target) {
            this._hoverElement = target;
            this._wakePlayerSetup?.();
        }
    }
    _onMouseout(e) {
        if (this._hoverElement?.contains(e.relatedTarget)) {
            return;
        }
        if (this._hoverElement === this._closest(e.target)) {
            this._hoverElement = null;
        }
    }
    _onHoverEnd(e, initial = false) {
        if (this._playerUnavailable || !this._hoverElement) {
            return;
        }
        if (initial && !e.target.matches('main :hover')) {
            return;
        }
        const target = this._closest(e.target);
        if (this._hoverElement !== target) {
            return;
        }
        if (!target || target.classList.contains('noHoverMenu')) {
            return;
        }
        const ref = this._getWatchReference(target);
        if (!ref) {
            return;
        }
        this._query = nicoUtil.parseWatchQuery(ref.url.search.slice(1));
        this._watchId = ref.watchId;
        const offset = target.getBoundingClientRect();
        const view = this._$view[0];
        if (view) {
            // Keep native mouse ancestry inside the link/dropdown. The top layer
            // avoids clipping without moving the control outside that ancestry.
            if (view.parentElement !== target) {
                if (this._isPopoverOpen(view)) {
                    view.hidePopover?.();
                }
                target.appendChild(view);
            }
            view.setAttribute('popover', 'manual');
            Object.assign(view.style, { position: 'fixed', inset: 'auto', margin: '0',
                padding: '0', border: '0', background: 'transparent', overflow: 'visible',
                transform: 'translate(-50%, -50%)', textAlign: 'center', textIndent: '0' });
            const inner = view.querySelector('.ZenButtonInner');
            if (inner) {
                Object.assign(inner.style, { textAlign: 'center', textIndent: '0' });
            }
        }
        this._$view.css({
            top: cssUtil.px(offset.top + (view ? 0 : window.pageYOffset)),
            left: cssUtil.px(offset.left + (view ? 0 : window.pageXOffset))
        }).addClass('show');
        if (view?.isConnected && !this._isPopoverOpen(view)) {
            try {
                view.showPopover?.();
            }
            catch (_) { /* popover を出せない時も、class の show で表示はする */ }
        }
        this._watchDetach();
    }
    _hideButton() {
        this._onHoverEnd.cancel?.();
        this._stopWatchDetach();
        const view = this._$view[0];
        if (this._isPopoverOpen(view)) {
            view.hidePopover?.();
        }
        this._$view.removeClass('show');
        this._hoverElement = null;
    }
    _onClick(e) {
        e.preventDefault();
        e.stopPropagation();
        const watchId = this._watchId;
        if (e.ctrlKey || e.metaKey || e.altKey || (e.button != null && e.button !== 0)) {
            return;
        }
        this._hideButton();
        if (e.shiftKey) {
            // 秘密機能。最後にZenzaWatchを開いたウィンドウで開く
            this._send(watchId);
        }
        else {
            this._open(watchId, undefined, e.isTrusted === true);
        }
    }
    open(watchId, params) {
        this._open(watchId, params);
    }
    async _open(watchId, params, fromButton = false) {
        // Keep the independent Task376 race fix: own each pending request's options.
        const option = Object.assign({
            economy: this._playerConfig.getValue('forceEconomy'),
            query: this._query,
            eventType: 'click'
        }, params);
        this._playerOption = option;
        // A real first local click selects the video. Its watch-page read can run
        // while the player is starting, using the very same options object at handoff.
        const earlyRead = fromButton && !this._player?.watchId &&
            !this._playerConfig.getValue('enableSingleton') && HoverMenu.canStartOnSearch(this._playerConfig);
        if (earlyRead && this._pendingButtonOpen?.watchId === watchId) {
            return;
        }
        if (earlyRead && typeof option.economy !== 'boolean') {
            option.economy = this._playerConfig.getValue('smileVideoQuality') === 'eco';
        }
        if (earlyRead && this._pendingButtonOpen && typeof PlaybackStartupTrace !== 'undefined') {
            PlaybackStartupTrace.abandon(this._pendingButtonOpen.option);
        }
        const trace = earlyRead && typeof PlaybackStartupTrace !== 'undefined' ? PlaybackStartupTrace.reserve(option) : undefined;
        const abandon = earlyRead ? VideoInfoLoader.beginFirstOpenPageRead(watchId, option, trace && (() => trace.mark('watch'))) : undefined;
        if (earlyRead) {
            this._pendingButtonOpen = { watchId, option };
        }
        try {
            const player = await this._getPlayer();
            if (!player && trace && this._pendingButtonOpen?.option === option)
                PlaybackStartupTrace.abandon(option, true);
            if (!player || (earlyRead && this._pendingButtonOpen?.option !== option)) {
                return;
            }
            if (this._playerConfig.getValue('enableSingleton')) {
                ZenzaWatch.external.sendOrOpen(watchId, option);
            }
            else {
                await player.open(watchId, option);
            }
        }
        finally {
            if (this._pendingButtonOpen?.option === option) {
                this._pendingButtonOpen = undefined;
            }
            if (trace)
                PlaybackStartupTrace.abandon(option);
            abandon?.();
        }
    }
    send(watchId, params) {
        this._send(watchId, params);
    }
    async _send(watchId, params) {
        const option = Object.assign({ query: this._query }, params);
        if (await this._getPlayer()) {
            ZenzaWatch.external.send(watchId, option);
        }
    }
    /**
     * A card's delegated route is not permission to claim every descendant.
     * Follow actual video-content branches; measure gaps only after the hit
     * itself is known to be a structural ancestor, never an added control.
     */
    _isCardContentClick(card, e, watchId) {
        const hit = e.composedPath().find((node) => typeof node?.matches === 'function');
        if (!hit) {
            return false;
        }
        const links = Array.from(card.querySelectorAll('a[href],a[data-href]'))
            .filter(link => this._getWatchReference(link)?.watchId === watchId);
        if (!links.length) {
            return false;
        }
        const regions = new Set(links);
        for (const date of Array.from(card.querySelectorAll('time[datetime]'))) {
            let branch = date;
            while (branch.parentElement && branch.parentElement !== card &&
                !links.some(link => branch.parentElement.contains(link))) {
                branch = branch.parentElement;
            }
            // Do not absorb an owner/action section or another whole card.
            if (!branch.querySelector('a,button,input,select,textarea,[role="button"]') &&
                !links.some(link => branch.contains(link))) {
                regions.add(branch);
            }
        }
        if (Array.from(regions).some(region => region.contains(hit))) {
            return true;
        }
        const ancestors = new Set();
        for (const region of regions) {
            for (let parent = region.parentElement; parent && card.contains(parent); parent = parent.parentElement) {
                ancestors.add(parent);
                if (parent === card) {
                    break;
                }
            }
        }
        if (!ancestors.has(hit)) {
            return false;
        }
        const rects = Array.from(regions).map(region => region.getBoundingClientRect())
            .filter(rect => rect.width > 0 && rect.height > 0);
        const inside = (left, top, right, bottom) => left <= right && top <= bottom &&
            e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom;
        if (rects.some(r => inside(r.left, r.top, r.right, r.bottom))) {
            return true;
        }
        for (const a of rects) {
            for (const b of rects) {
                // Only the corridor between content boxes, not their bounding union:
                // in a horizontal layout the latter would include the owner row.
                if (a.bottom <= b.top &&
                    inside(Math.max(a.left, b.left), a.bottom, Math.min(a.right, b.right), b.top)) {
                    return true;
                }
                if (a.right <= b.left &&
                    inside(a.right, Math.max(a.top, b.top), b.left, Math.min(a.bottom, b.bottom))) {
                    return true;
                }
            }
        }
        return false;
    }
    /** Resolve intent without canceling events, changing previews or opening a player. */
    _resolveWatchClick(e) {
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey) {
            return null;
        }
        const path = e.composedPath();
        // A nested link owns its click even when it is not a video link. Skipping it
        // would incorrectly fall through to the surrounding card's video route.
        const target = path.find((node) => typeof node?.matches === 'function' &&
            node.matches('a[href],a[data-href],[data-anchor-href],.UadVideoItem-link'));
        if (!target || target.classList.contains('noHoverMenu') ||
            path.some(node => node?.classList?.contains('zen-family')) ||
            target.hasAttribute('download')) {
            return null;
        }
        const action = path.find((node) => typeof node?.matches === 'function' &&
            node.matches('button,input,select,textarea,label,[role="button"],[contenteditable]:not([contenteditable="false"])'));
        const primaryWatchButton = action?.matches('.VideoIntroductionPlayerContainer-watchPageButton');
        if (action && !primaryWatchButton && action !== target &&
            (target.contains(action) || path.indexOf(action) < path.indexOf(target))) {
            return null;
        }
        const ref = this._getWatchReference(target);
        if (!ref || ref.url.searchParams.get('zenza_official') === '1') {
            return null;
        }
        if (!target.matches('a') && target.matches('[data-group="true"][data-anchor-href]') &&
            !this._isCardContentClick(target, e, ref.watchId)) {
            return null;
        }
        return { target, ...ref };
    }
    /** Task1048: 公式の視聴ページの動画（公式プレイヤー）を一時停止する。ZenzaWatch の動画には触れない */
    static pauseOfficialPlayer() {
        try {
            for (const video of Array.from(document.querySelectorAll('.grid-area_\\[player\\] video'))) {
                if (!video.paused) {
                    video.pause();
                }
            }
        }
        catch (_e) { /* 公式の画面構成が変わっていても ZenzaWatch を開く処理は止めない */ }
    }
    _overrideWatchLink() {
        // Task202 / issue #1: claim a real video click before page/React navigation.
        // Late mouseover-installed handlers can run after the official header handler.
        if (this._watchLinkClick) {
            return;
        }
        const onClick = this._watchLinkClick = (e) => {
            const intent = this._resolveWatchClick(e);
            if (!intent) {
                return;
            }
            const { target, watchId, url } = intent;
            // AUD-08 WONTFIX: never import thumbnail preview time into playback.
            // The existing preview guard only pauses page media; it does not seek Zenza.
            WatchClickNavigation.begin(window, e, watchId, () => {
                this._pagePreviewGuard?.claim(target);
                // Task1048: 公式の視聴ページでは、公式プレイヤーの再生を止めてから開く（二重に音が出ないように）
                if (nicoUtil.isGinzaWatchUrl()) {
                    HoverMenu.pauseOfficialPlayer();
                }
                this._query = nicoUtil.parseWatchQuery(url.search.substr(1));
                if (e.shiftKey) {
                    this._send(watchId);
                }
                else {
                    this._open(watchId);
                }
                window.setTimeout(() => ZenzaWatch.emitter.emit('hideHover'), 1500);
            });
        };
        document.addEventListener('click', onClick, true);
    }
}
//===END===
export {
  HoverMenu
};
