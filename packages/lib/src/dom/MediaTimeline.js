import {objUtil} from '../infra/objUtil';
import {sleep} from '../infra/sleep';
// GENERATED FROM tools/typescript-stage1/nico-src/MediaTimeline.ts (Task786). Edit the .ts and run npm run nico:sync.
//===BEGIN===
class MediaTimeline {
    constructor(options = {}) {
        this.buffer = new (MediaTimeline.isSharable ? self.SharedArrayBuffer : ArrayBuffer)(Float32Array.BYTES_PER_ELEMENT * 100);
        this.fview = new Float32Array(this.buffer);
        this.iview = new Int32Array(this.buffer);
        const span = document.createElement('span');
        this.anime = (span.animate ?
            span.animate([], { duration: 3 * 24 * 60 * 60 * 1000 }) :
            { currentTime: 0, playbackRate: 1, paused: true });
        this.isWAAvailable = !!span.animate;
        this.interval = options.interval || 200;
        this.onTimer = this.onTimer.bind(this);
        this.onRaf = this.onRaf.bind(this);
        this.eventMap = this.initEventMap();
        this._isBusy = false;
        if (options.media) {
            this.attach(options.media);
        }
    }
    /**
     * Task 090（監査v2 ZW-022）: 動画の時刻へ、共有の時刻と補間の時計（Web Animations）の両方を必ず合わせる。
     * currentTime の setter は「差が1秒を超える時」しか時計を合わせないため、シーク等ではこちらを使う
     * （以前は 0.5秒のシークの後の onRaf で、時刻が古い時計の値へ戻っていた）。
     */
    syncClock(v) {
        v = isNaN(v) ? 0 : v;
        this.currentTime = v;
        this.anime.currentTime = v * 1000;
    }
    initEventMap() {
        const map = {
            'pause': e => {
                // console.nicoru('paused', this.paused, this.media.paused, this.currentTime, this.media.currentTime);
                this.paused = true;
                this.syncClock(this.media.currentTime);
            },
            'play': e => {
                // console.nicoru('play');
                this.syncClock(this.media.currentTime);
                this.paused = false;
            },
            'seeking': e => {
                this.syncClock(this.media.currentTime);
            },
            'seeked': e => {
                // console.nicoru('seeked');
                this.syncClock(this.media.currentTime);
            },
            'ratechange': e => {
                // console.nicoru('ratechange');
                this.playbackRate = this.media.playbackRate;
                this.syncClock(this.media.currentTime);
            },
            'durationchange': e => {
                this.duration = this.media.duration;
            },
            // 本体の VideoPlayer（Emitter）は durationChange の名前で知らせる
            'durationChange': e => {
                this.duration = this.media.duration;
            }
        };
        return objUtil.toMap(map);
    }
    attach(media) {
        if (this.media) {
            this.detach();
        }
        this.media = media;
        this.syncClock(media.currentTime);
        this.playbackRate = media.playbackRate;
        this.duration = media.duration;
        this.paused = media.paused;
        this.timer = setInterval(this.onTimer, this.interval);
        for (const [eventName, handler] of this.eventMap) {
            media.addEventListener(eventName, handler, { passive: true });
        }
    }
    detach() {
        const media = this.media;
        if (media) {
            for (const [eventName, handler] of this.eventMap) {
                media.removeEventListener(eventName, handler);
            }
        }
        this.media = null;
        clearInterval(this.timer);
        // Task 090（ZW-022）: 予約中の rAF も取り消す（外した後に onRaf が動画を読みにいかないように）
        this.raf && cancelAnimationFrame(this.raf);
        this.raf = null;
        this._isBusy = false;
    }
    onTimer() {
        const media = this.media;
        const ac = this.anime.currentTime / 1000;
        const mc = media.currentTime;
        const diffMs = Math.abs(mc - ac) * 1000;
        if (!this.isWAAvailable || diffMs >= this.interval * 3 || media.paused !== this.paused) {
            // console.warn('fix diff', diff);
            this.syncClock(mc);
            this.playbackRate = media.playbackRate;
            this.paused = media.paused;
        }
    }
    onRaf() {
        if (!this.media) {
            this.raf = null;
            return;
        }
        if (this._isBusy) {
            this.raf = null;
            return;
        }
        this._isBusy = true;
        this.currentTime = Math.min(this.anime.currentTime / 1000, this.media.duration);
        this.timestamp = Math.round(performance.now() * 1000);
        if (!this.media.paused) {
            this.callRaf();
            // sleep.resolve.then(this.callRaf);
        }
        else {
            this.raf = null;
            this._isBusy = false;
        }
    }
    async callRaf() {
        await sleep.resolve;
        if (!this.media) {
            this._isBusy = false;
            return;
        }
        this.raf = requestAnimationFrame(this.onRaf);
        this._isBusy = false;
    }
    get timestamp() {
        // if (MediaTimeline.isSharable) {
        //   return Atomics.load(this.iview, MediaTimeline.MAP.timestamp);
        // }
        return this.iview[MediaTimeline.MAP.timestamp];
    }
    set timestamp(v) {
        if (this.iview[MediaTimeline.MAP.timestamp] === v) {
            return;
        }
        if (MediaTimeline.isSharable) {
            Atomics.store(this.iview, MediaTimeline.MAP.timestamp, v);
            Atomics.notify(this.iview, MediaTimeline.MAP.timestamp);
        }
        else {
            this.iview[MediaTimeline.MAP.timestamp] = v;
        }
    }
    get currentTime() {
        return this.fview[MediaTimeline.MAP.currentTime];
    }
    set currentTime(v) {
        v = isNaN(v) ? 0 : v;
        if (this.fview[MediaTimeline.MAP.currentTime] !== v) {
            this.fview[MediaTimeline.MAP.currentTime] = v;
        }
        const ac = this.anime.currentTime / 1000;
        const diffMs = Math.abs(ac - v) * 1000;
        if (v === 0 || diffMs > 1000) {
            this.anime.currentTime = v * 1000;
        }
    }
    get duration() {
        return this.fview[MediaTimeline.MAP.duration];
    }
    set duration(v) {
        this.fview[MediaTimeline.MAP.duration] = v;
    }
    get playbackRate() {
        return this.fview[MediaTimeline.MAP.playbackRate];
    }
    set playbackRate(v) {
        this.fview[MediaTimeline.MAP.playbackRate] = v;
        (this.anime.playbackRate !== v) && (this.anime.playbackRate = v);
    }
    get paused() {
        return this.iview[MediaTimeline.MAP.paused] !== 0;
    }
    set paused(v) {
        this.iview[MediaTimeline.MAP.paused] = v ? 1 : 0;
        if (!this.isWAAvailable) {
            return;
        }
        if (v) {
            this.anime.pause();
            this.raf = cancelAnimationFrame(this.raf);
            this.timestamp = 0;
        }
        else {
            this.anime.play();
            // Task1170: 毎フレームの時刻の書き込みは、別スレッド（ストーリーボードの描画）と共有メモリで読む時だけ要る。
            // SharedArrayBuffer が使えない普段のページでは誰も読まないのに毎フレーム動いて、
            // コメントのアニメーションまでメインスレッドで毎フレーム計算させていたので、その時は回さない。
            if (!this.raf && MediaTimeline.isSharable) {
                this.raf = requestAnimationFrame(this.onRaf);
            }
        }
    }
}
MediaTimeline.MAP = {
    currentTime: 0,
    duration: 1,
    playbackRate: 2,
    paused: 3,
    timestamp: 10
};
MediaTimeline.isSharable = ('SharedArrayBuffer' in self) && ('animate' in document.documentElement);
MediaTimeline.register = function (name = 'main', media = null) {
    if (!this.map.has(name)) {
        const mt = new MediaTimeline({ media });
        this.map.set(name, mt);
        return mt;
    }
    const mt = this.map.get(name);
    media && mt.attach(media);
    return mt;
}.bind({ map: new Map() });
MediaTimeline.get = name => MediaTimeline.register(name);
//===END===
export {
  MediaTimeline
};
