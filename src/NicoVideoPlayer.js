import {global} from './ZenzaContext';
import {NicoCommentPlayer} from './CommentPlayer';
import {util, Config, Fullscreen, VideoCaptureUtil, BaseViewComponent} from './util';
import {YouTubeWrapper} from '../packages/zenza/src/videoPlayer/YouTubeWrapper';
import {CONSTANT} from './constant';
import {Emitter} from './baselib';
import {NicoChatFilter} from '../packages/zenza/src/commentLayer/NicoChatFilter';
import {cssUtil} from '../packages/lib/src/css/css';
import {MediaTimeline} from '../packages/lib/src/dom/MediaTimeline';
import {bounce} from '../packages/lib/src/infra/bounce';
import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';
import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';
import {ScreenFilter} from '../packages/zenza/src/videoPlayer/ScreenFilter';
import {SupporterCredit} from '../packages/zenza/src/videoPlayer/SupporterCredit';
import {ScreenshotFileName} from './ScreenshotFileName';
import {createPlaybackRateReconciler} from '../packages/zenza/src/videoPlayer/PlaybackRateReconciler';

// GENERATED FROM tools/typescript-stage1/nico-src/NicoVideoPlayer.ts (Task963). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require createPlaybackRateReconciler
/**
 * VideoPlayer + CommentPlayer = NicoVideoPlayer
 *
 * とはいえmasterはVideoPlayerでCommentPlayerは表示位置を受け取るのみ。
 *
 */
class NicoVideoPlayer extends Emitter {
    constructor(params) {
        super();
        this.initialize(params);
    }
    initialize(params) {
        let conf = this._playerConfig = params.playerConfig;
        this._fullscreenNode = params.fullscreenNode;
        this._state = params.playerState;
        this._state.onkey('videoInfo', this.setVideoInfo.bind(this));
        const playbackRate = conf.props.playbackRate;
        const onCommand = (command, param) => this.emit('command', command, param);
        this._videoPlayer = new VideoPlayer({
            volume: conf.props.volume,
            loop: conf.props.loop,
            mute: conf.props.mute,
            autoPlay: conf.props.autoPlay,
            playbackRate,
            debug: conf.props.debug
        });
        this._videoPlayer.on('command', onCommand);
        this._commentPlayer = new NicoCommentPlayer({
            // offScreenLayer: params.offScreenLayer,
            filter: {
                enableFilter: conf.props.enableFilter,
                wordFilter: conf.props.wordFilter,
                wordRegFilter: conf.props.wordRegFilter,
                wordRegFilterFlags: conf.props.wordRegFilterFlags,
                userIdFilter: conf.props.userIdFilter,
                userIdWhitelist: conf.props.userIdWhitelist,
                commandFilter: conf.props.commandFilter,
                compositeRules: conf.props['ngComposite.rules'],
                useEngineV2: conf.props['ngComposite.engineV2'] === true,
                removeNgMatchedUser: conf.props.removeNgMatchedUser,
                fork0: conf.props['filter.fork0'],
                fork1: conf.props['filter.fork1'],
                fork2: conf.props['filter.fork2'],
                fork3: conf.props['filter.fork3'],
                defaultThread: conf.props['filter.defaultThread'],
                ownerThread: conf.props['filter.ownerThread'],
                communityThread: conf.props['filter.communityThread'],
                nicosThread: conf.props['filter.nicosThread'],
                easyThread: conf.props['filter.easyThread'],
                aiThread: conf.props['filter.aiThread'],
                extraDefaultThread: conf.props['filter.extraDefaultThread'],
                extraOwnerThread: conf.props['filter.extraOwnerThread'],
                extraCommunityThread: conf.props['filter.extraCommunityThread'],
                extraNicosThread: conf.props['filter.extraNicosThread'],
                extraEasyThread: conf.props['filter.extraEasyThread'],
                sharedNgLevel: conf.props.sharedNgLevel
            },
            showComment: conf.props.showComment,
            isMediaPlaying: () => {
                const media = this.drawableVideoElement;
                // Credits and YouTube supply separate clocks without native readiness.
                return !this.isSupporterCreditActive && !this._creditCommentHold &&
                    media?.readyState >= 3 && !media.paused && !media.seeking && !media.ended;
            },
            debug: conf.props.debug,
            playbackRate,
        });
        this._commentPlayer.on('command', onCommand);
        this._contextMenu = new ContextMenu({
            parentNode: params.node.length ? params.node[0] : params.node,
            playerState: this._state
        });
        this._contextMenu.on('command', onCommand);
        if (params.node) {
            this.appendTo(params.node);
        }
        this._initializeEvents();
        this._initializeSupporterCredit();
        this._onTimer = this._onTimer.bind(this);
        this._beginTimer();
        global.debug.nicoVideoPlayer = this;
    }
    _beginTimer() {
        this._stopTimer();
        this._videoWatchTimer =
            self.setInterval(this._onTimer, 100);
    }
    _stopTimer() {
        if (!this._videoWatchTimer) {
            return;
        }
        self.clearInterval(this._videoWatchTimer);
        this._videoWatchTimer = null;
    }
    _initializeEvents() {
        const eventBridge = function (...args) {
            this.emit(...args);
        };
        this._videoPlayer.on('volumeChange', this._onVolumeChange.bind(this));
        this._videoPlayer.on('dblclick', this._onDblClick.bind(this));
        this._videoPlayer.on('aspectRatioFix', this._onAspectRatioFix.bind(this));
        this._videoPlayer.on('play', this._onPlay.bind(this));
        this._videoPlayer.on('playing', this._onPlaying.bind(this));
        this._videoPlayer.on('seeking', this._onSeeking.bind(this));
        this._videoPlayer.on('seeked', this._onSeeked.bind(this));
        this._videoPlayer.on('stalled', eventBridge.bind(this, 'stalled'));
        this._videoPlayer.on('timeupdate', eventBridge.bind(this, 'timeupdate'));
        this._videoPlayer.on('waiting', eventBridge.bind(this, 'waiting'));
        this._videoPlayer.on('progress', eventBridge.bind(this, 'progress'));
        this._videoPlayer.on('pause', this._onPause.bind(this));
        this._videoPlayer.on('ended', this._onEnded.bind(this));
        this._videoPlayer.on('loadedMetaData', this._onLoadedMetaData.bind(this));
        this._videoPlayer.on('canPlay', this._onVideoCanPlay.bind(this));
        this._videoPlayer.on('durationChange', eventBridge.bind(this, 'durationChange'));
        this._videoPlayer.on('playerTypeChange', eventBridge.bind(this, 'videoPlayerTypeChange'));
        this._videoPlayer.on('buffercomplete', eventBridge.bind(this, 'buffercomplete'));
        // マウスホイールとトラックパッドで感度が違うのでthrottoleをかますと丁度良くなる(?)
        this._videoPlayer.on('mouseWheel', _.throttle(this._onMouseWheel.bind(this), 50));
        this._videoPlayer.on('abort', eventBridge.bind(this, 'abort'));
        this._videoPlayer.on('error', eventBridge.bind(this, 'error'));
        this._videoPlayer.on('click', this._onClick.bind(this));
        this._videoPlayer.on('contextMenu', this._onContextMenu.bind(this));
        this._commentPlayer.on('parsed', eventBridge.bind(this, 'commentParsed'));
        this._commentPlayer.on('change', eventBridge.bind(this, 'commentChange'));
        this._commentPlayer.on('filterChange', eventBridge.bind(this, 'commentFilterChange'));
        this._state.on('update', this._onPlayerStateUpdate.bind(this));
    }
    _onVolumeChange(vol, mute) {
        this._playerConfig.props.volume = vol;
        this._playerConfig.props.mute = mute;
        this._supporterCredit && this._supporterCredit.setVolume(vol, mute || !this._playerConfig.props['supporterCredit.voice']);
        this.emit('volumeChange', vol, mute);
    }
    /*
     * Task 080: 動画の最後に流れる「提供」画面（SupporterCredit.js）。
     * 動画が最後まで再生された時（ended）に、提供音声の長さだけ表示してから、
     * 本来の ended（連続再生の次の動画へ進む等）を出す。
     *   - その間もコメントは流れ続ける（コメントの時刻 = 動画の長さ + 提供画面の経過時間）
     *   - 一時停止・再開は提供画面に効く。シーク・別の動画・閉じる時は提供画面をやめる
     *   - リピート再生中（video.loop）は ended 自体が来ないので出ない。YouTube では出さない
     */
    _initializeSupporterCredit() {
        const credit = this._supporterCredit =
            new SupporterCredit.CreditView({ parentNode: this._videoPlayer._body });
        credit.onEnd = () => {
            this._creditCommentHold = {
                videoTime: this._videoPlayer.currentTime,
                commentTime: this._creditBaseTime + credit.duration
            };
            this._emitEnded();
        };
        credit.onSkip = () => {
            if (!credit.isActive) {
                return;
            }
            credit.stop();
            credit.onEnd();
        };
        this._creditData = null;
        this._creditAbort = null;
        const updateCreditEnabled = () => {
            if (!this._playerConfig.props['uaa.enable'] || !this._playerConfig.props['supporterCredit.enable']) {
                const finishEnded = this.isSupporterCreditActive || !!this._creditWaiting;
                this._cancelSupporterCredit();
                this._creditAbort?.abort();
                this._creditAbort = null;
                this._creditRequest = null;
                this._creditData = null;
                this._creditLoading = null;
                if (finishEnded) {
                    this._emitEnded();
                }
            }
            else if (this.videoInfo && !this._creditData) {
                this._loadSupporterCredit(this.videoInfo);
            }
        };
        this._playerConfig.onkey('supporterCredit.enable', updateCreditEnabled);
        this._playerConfig.onkey('uaa.enable', updateCreditEnabled);
    }
    /*
     * Task 081: 読み込みは動画を開いた時ではなく「残りが CREDIT_PRELOAD_SEC 秒になった時」に始める。
     * （開いた直後は動画・コメントの読み込みと取り合って、Zenza の表示が遅くなっていたため）
     * ここでは何を読むかを覚えておくだけ。実際の読み込みは _kickSupporterCreditLoad。
     */
    _loadSupporterCredit(videoInfo) {
        this._cancelSupporterCredit();
        this._creditAbort && this._creditAbort.abort();
        this._creditAbort = null;
        this._creditData = null;
        this._creditLoading = null;
        this._creditRequest = null;
        const props = this._playerConfig.props;
        if (!videoInfo || !props['uaa.enable'] || !props['supporterCredit.enable']) {
            return;
        }
        const videoId = videoInfo.videoId;
        if (!videoId || !/^[a-z]{2}\d+$/.test(videoId)) {
            return;
        }
        const tags = (videoInfo.tagList || [])
            .map((t) => t && (t.name || t.tag || t.text)).filter((t) => typeof t === 'string' && t);
        this._creditRequest = { videoId, tags };
    }
    /** 提供画面の情報・絵・音声を読み始める（1本の動画につき1回）。読み込み中の Promise を返す */
    _kickSupporterCreditLoad() {
        if (!this._playerConfig.props['uaa.enable'] || !this._playerConfig.props['supporterCredit.enable']) {
            return null;
        }
        if (this._creditLoading) {
            return this._creditLoading;
        }
        const req = this._creditRequest;
        if (!req) {
            return null;
        }
        this._creditRequest = null;
        const props = this._playerConfig.props;
        const abort = this._creditAbort = new AbortController();
        const credit = this._supporterCredit;
        const loading = this._creditLoading = SupporterCredit.load({ videoId: req.videoId, tags: req.tags, signal: abort.signal })
            .then(async (data) => {
            if (abort.signal.aborted || !data) {
                return;
            }
            const source = this._videoPlayer.src;
            await credit.prepare(data, {
                gift: !!props['supporterCredit.gift'], signal: abort.signal,
                captureBackground: (sec, signal) => VideoCaptureUtil.capture(source, sec, { signal, timeout: 8000 })
            });
            if (!abort.signal.aborted) {
                this._creditData = data;
            }
        }).catch((e) => window.console.warn('提供画面の情報を読めませんでした', e))
            .finally(() => {
            if (this._creditLoading === loading) {
                this._creditLoading = null;
            }
        });
        return loading;
    }
    /** 残り時間が少なくなったら読み込みを始める（_onTimer から呼ぶ） */
    _checkSupporterCreditPreload() {
        if (!this._creditRequest) {
            return;
        }
        const duration = this._videoPlayer.duration;
        if (!isFinite(duration) || duration <= 0) {
            return;
        }
        if (duration - this._videoPlayer.currentTime <= NicoVideoPlayer.CREDIT_PRELOAD_SEC) {
            this._kickSupporterCreditLoad();
        }
    }
    /** 提供画面を出せる状態なら出す。出したら true */
    _tryStartSupporterCredit() {
        const credit = this._supporterCredit;
        const props = this._playerConfig.props;
        if (!credit || credit.isActive || !this._creditData || !credit.isReady ||
            !props['uaa.enable'] || !props['supporterCredit.enable'] || this._videoPlayer._isYouTube) {
            return false;
        }
        if (props['supporterCredit.skipInPlaylist'] && this._state.isPlaylistEnable) {
            return false;
        }
        const duration = this._videoPlayer.duration;
        this._creditBaseTime = isFinite(duration) && duration > 0 ? duration : this._videoPlayer.currentTime;
        this._creditCommentHold = null;
        const video = this.drawableVideoElement;
        const ok = credit.start({
            volume: this._videoPlayer.volume,
            muted: this._videoPlayer.muted,
            voice: !!props['supporterCredit.voice'],
            videoElement: video && (video.drawableElement || video)
        });
        if (!ok) {
            return false;
        }
        this._isPlaying = true;
        this._isEnded = false;
        typeof this._state.setPlaying === 'function' && this._state.setPlaying();
        return true;
    }
    /** 提供画面を途中でやめる（ended は出さない）。表示中だったら true */
    _cancelSupporterCredit() {
        const credit = this._supporterCredit;
        this._creditCommentHold = null;
        this._creditWaiting = null;
        if (!credit || !credit.isActive) {
            return false;
        }
        credit.stop();
        return true;
    }
    /**
     * Task1140: 次の動画へ進むまでの残り秒数。提供画面を出す予定・表示中なら、提供画面の長さも含める。
     * 分からない時は NaN。
     */
    get timeUntilEnd() {
        const credit = this._supporterCredit;
        if (credit && credit.isActive) {
            return Math.max(0, credit.duration - credit.currentTime);
        }
        const duration = this._videoPlayer.duration;
        if (!Number.isFinite(duration) || duration <= 0) {
            return NaN;
        }
        const remain = Math.max(0, duration - this._videoPlayer.currentTime);
        const props = this._playerConfig.props;
        const willCredit = !!(credit && this._creditData && credit.isReady && props['uaa.enable'] &&
            props['supporterCredit.enable'] && !this._videoPlayer._isYouTube &&
            !(props['supporterCredit.skipInPlaylist'] && this._state.isPlaylistEnable));
        return remain + (willCredit ? credit.duration : 0);
    }
    get isSupporterCreditActive() {
        return !!(this._supporterCredit && this._supporterCredit.isActive);
    }
    _onPlayerStateUpdate(key, value) {
        switch (key) {
            case 'isLoop':
                this._videoPlayer.isLoop = value;
                break;
            case 'playbackRate':
                this._videoPlayer.playbackRate = value;
                this._commentPlayer.playbackRate = value;
                break;
            case 'isAutoPlay':
                this._videoPlayer.isAutoPlay = value;
                break;
            case 'isShowComment':
                if (value) {
                    this._commentPlayer.show();
                }
                else {
                    this._commentPlayer.hide();
                }
                break;
            case 'isMute':
                this._videoPlayer.muted = value;
                break;
            case 'sharedNgLevel':
                this.filter.sharedNgLevel = value;
                break;
            case 'currentSrc':
                this.setVideo(value);
                break;
        }
    }
    _onMouseWheel(e, delta) {
        if (delta > 0) { // up
            return this.volumeUp();
        }
        if (delta < 0) { // down
            return this.volumeDown();
        }
    }
    volumeUp() {
        const v = Math.max(0.01, this._videoPlayer.volume);
        const r = v < 0.05 ? 1.3 : 1.1;
        this._videoPlayer.volume = Math.max(0, v * r);
    }
    volumeDown() {
        const v = this._videoPlayer.volume;
        const r = 1 / 1.2;
        this._videoPlayer.volume = v * r;
    }
    _onTimer() {
        this._pollTerminalRepeat();
        this._checkSupporterCreditPreload();
        // Task 080: 提供画面の間も、動画の続きの時刻としてコメントを流し続ける
        const credit = this._supporterCredit;
        if (credit && credit.isActive) {
            this._commentPlayer.currentTime = this._creditBaseTime + credit.currentTime;
            // Task1140: 提供画面の間も「次の動画の案内」の残り秒数を進める（4回に1回 = 0.4秒ごと）
            this._creditTickCount = ((this._creditTickCount || 0) + 1) % 4;
            if (this._creditTickCount === 0) {
                this.emit('creditTick');
            }
            return;
        }
        const videoTime = this._videoPlayer.currentTime;
        const hold = this._creditCommentHold;
        if (hold) {
            // 提供画面が終わった直後は、動画の位置が変わるまでコメントの時刻を戻さない（巻き戻りの再描画を防ぐ）
            if (videoTime === hold.videoTime) {
                this._commentPlayer.currentTime = hold.commentTime;
                return;
            }
            this._creditCommentHold = null;
        }
        this._commentPlayer.currentTime = videoTime;
        // The YouTube IFrame API has no native HTMLVideoElement timeupdate event.
        // Reuse the existing 100ms comment clock only while that source is playing.
        // The cached isPlaying flag can remain true during IFrame BUFFERING.
        // Its active media paused getter reflects the provider state, so paused,
        // buffering/cued/ended video must not consume AB seek retry attempts.
        if (this._videoPlayer._isYouTube && this.isPlaying &&
            !this._videoPlayer.paused && Number.isFinite(videoTime)) {
            this.emit('timeupdate');
        }
    }
    _onAspectRatioFix(ratio) {
        this._commentPlayer.setAspectRatio(ratio);
        this.emit('aspectRatioFix', ratio);
    }
    _onLoadedMetaData() {
        this.emit('loadedMetaData');
    }
    _onVideoCanPlay() {
        // The native VideoPlayer owns autoplay. Never issue a second, stale play().
        this.emit('canPlay');
    }
    _onPlay() {
        this._isPlaying = true;
        this.emit('play');
    }
    _onPlaying() {
        this._isPlaying = true;
        this.emit('playing');
    }
    _onSeeking() {
        this._isSeeking = true;
        this.emit('seeking');
    }
    _onSeeked() {
        const media = this._videoPlayer?._video;
        if (this._terminalRepeat && Number.isFinite(media?.currentTime) &&
            Number.isFinite(media?.duration) && media.duration > 0 &&
            !media.seeking && !media._isSeeking && media.currentTime < media.duration - 0.05) {
            this._terminalRepeat = null;
        }
        this._isSeeking = false;
        this.emit('seeked');
    }
    _onPause() {
        // Native end may queue pause before ended; subsequent provider/user pause
        // must not be undone by the terminal-recovery clock.
        if (this._terminalRepeat && this._videoPlayer?._video?.ended !== true) {
            this._terminalRepeat = null;
        }
        this._isPlaying = false;
        this.emit('pause');
    }
    _onEnded() {
        // B=duration must return to A before credit preload/credit playback.
        // The Dialog owns the active AB range; non-AB videos retain old behavior.
        try {
            if (this.beforeSupporterCreditEnd?.() === true) {
                if (!this._terminalRepeat) {
                    const now = performance.now();
                    this._terminalRepeat = { generation: this._setVideoGeneration, started: now, next: now + 1800 };
                }
                return;
            }
        }
        catch {
            console.warn('AB repeat end handler unavailable');
        }
        this._terminalRepeat = null;
        this._finishNaturalEnd();
    }
    /** Reuse the existing clock: ignored terminal seeks may emit no more events. */
    _pollTerminalRepeat() {
        const owner = this._terminalRepeat;
        if (!owner)
            return;
        if (owner.generation !== this._setVideoGeneration) {
            this._terminalRepeat = null;
            return;
        }
        const media = this._videoPlayer?._video;
        const waiting = !!(this._isSeeking || media?.seeking || media?._isSeeking ||
            (this._videoPlayer?._isYouTube && media?.playerState === 3));
        const time = media?.currentTime, duration = media?.duration;
        if (!waiting && Number.isFinite(time) && Number.isFinite(duration) && duration > 0 && time < duration - 0.05) {
            this._terminalRepeat = null;
            return;
        }
        const now = performance.now();
        if (now - owner.started >= 30000) {
            this._terminalRepeat = null;
            this.onRepeatEndTimeout?.();
            // A stalled seek is not permission to start another video or force play.
            if (!waiting && Number.isFinite(time) && Number.isFinite(duration) && duration > 0 && time >= duration) {
                this._finishNaturalEnd();
            }
            return;
        }
        if (waiting || now < owner.next)
            return;
        owner.next = now + 1800;
        this._onEnded();
    }
    _finishNaturalEnd() {
        // Task 080: 提供画面を出す時は、終わってから ended を出す
        if (this._tryStartSupporterCredit()) {
            return;
        }
        // Task 081: 最後へ一気にシークした時などで読み込みが間に合っていなければ、少しだけ待つ
        const props = this._playerConfig.props;
        const loading = props['uaa.enable'] && props['supporterCredit.enable'] && !this._videoPlayer._isYouTube &&
            !(props['supporterCredit.skipInPlaylist'] && this._state.isPlaylistEnable) &&
            this._kickSupporterCreditLoad();
        if (loading) {
            const token = this._creditWaiting = { videoTime: this._videoPlayer.currentTime };
            Promise.race([loading, new Promise(r => setTimeout(r, NicoVideoPlayer.CREDIT_WAIT_MS))]).then(() => {
                if (this._creditWaiting !== token) {
                    return;
                } // その間にシーク・別の動画など
                this._creditWaiting = null;
                if (Math.abs(this._videoPlayer.currentTime - token.videoTime) > 0.5) {
                    return;
                } // 待っている間に最初から再生し直した
                if (!this._tryStartSupporterCredit()) {
                    this._emitEnded();
                }
            });
            return;
        }
        this._emitEnded();
    }
    _emitEnded() {
        this._isPlaying = false;
        this._isEnded = true;
        this.emit('ended');
    }
    _onClick() {
        this._contextMenu.hide();
    }
    _onDblClick() {
        if (this._playerConfig.props.enableFullScreenOnDoubleClick) {
            this.toggleFullScreen();
        }
    }
    _onContextMenu(e) {
        if (!this._contextMenu.isOpen) {
            e.stopPropagation();
            e.preventDefault();
            this._contextMenu.show(e.clientX, e.clientY);
        }
    }
    setVideo(url) {
        const onSource = this.onStartupSource;
        this._terminalRepeat = null;
        const generation = this._setVideoGeneration = (this._setVideoGeneration || 0) + 1;
        this._cancelSupporterCredit();
        const e = { src: url, url: null, promise: null };
        global.emitter.emit('beforeSetVideo', e);
        const apply = (source) => {
            if (this._setVideoGeneration !== generation) {
                return;
            }
            this._videoPlayer.setSrc(source);
            if (onSource) {
                try {
                    onSource(url, /(youtube\.com|youtu\.be)/.test(source) ? null : this.drawableVideoElement);
                }
                catch (_) { /* A diagnostic observer must never interrupt source assignment. */ }
            }
            this._isEnded = false;
            this._isSeeking = false;
        };
        if (e.promise) {
            return Promise.resolve(e.promise).then(apply);
        }
        apply(e.url || url);
        return undefined;
    }
    setThumbnail(url) {
        this._videoPlayer.thumbnail = url;
    }
    play() {
        if (this.isSupporterCreditActive) {
            this._supporterCredit.resume();
            this._isPlaying = true;
            typeof this._state.setPlaying === 'function' && this._state.setPlaying();
            return Promise.resolve();
        }
        return this._videoPlayer.play();
    }
    pause() {
        this._terminalRepeat = null;
        if (this.isSupporterCreditActive) {
            this._supporterCredit.pause();
            this._isPlaying = false;
            return Promise.resolve();
        }
        this._videoPlayer.pause();
        return Promise.resolve();
    }
    togglePlay() {
        if (this.isSupporterCreditActive) {
            return this._supporterCredit.isPlaying ? this.pause() : this.play();
        }
        return this._videoPlayer.togglePlay();
    }
    /** Task 080: 提供画面の最中にシークされたら、提供画面をやめて動画へ戻る */
    _beforeSeek() {
        const wasPlaying = this.isSupporterCreditActive && this._supporterCredit.isPlaying;
        if (this._cancelSupporterCredit()) {
            this._isEnded = false;
            wasPlaying && Promise.resolve().then(() => this._videoPlayer.play()).catch(() => { });
        }
    }
    /**
     * 古い API（メソッド形式）。Task 090（監査v2 ZW-019）: 以前はコメントのプレイヤーに無いメソッド setPlaybackRate を呼んで
     * TypeError になっていた。有限の正の値だけを受け付け（10倍まで）、通常の経路（プレイヤーの状態 playbackRate）へ渡す。
     * 状態が無い時（古い呼び方）は、状態が変わった時と同じく動画とコメントの両方へ直接入れる。
     */
    setPlaybackRate(playbackRate) {
        const rate = typeof playbackRate === 'number' ? playbackRate : parseFloat(playbackRate);
        if (!Number.isFinite(rate) || rate <= 0) {
            return;
        }
        const v = Math.min(rate, 10);
        if (this._state && 'playbackRate' in this._state) {
            this._state.playbackRate = v;
            return;
        }
        this._videoPlayer.playbackRate = v;
        this._commentPlayer.playbackRate = v;
    }
    fastSeek(t) {
        this._beforeSeek();
        this._videoPlayer.fastSeek(Math.max(0, t));
    }
    set currentTime(t) {
        this._beforeSeek();
        this._videoPlayer.currentTime = Math.max(0, t);
    }
    get currentTime() { return this._videoPlayer.currentTime; }
    get vpos() {
        // Task 081: 提供画面の間に投稿したコメントは、本家と同じく「動画の長さ＋経過時間」の位置に付ける
        const credit = this._supporterCredit;
        if (credit && credit.isActive) {
            return (this._creditBaseTime + credit.currentTime) * 100;
        }
        return this.currentTime * 100;
    }
    get duration() { return this._videoPlayer.duration; }
    get chatList() { return this._commentPlayer.chatList; }
    get nonFilteredChatList() { return this._commentPlayer.nonFilteredChatList; }
    appendTo(node) {
        node = util.$(node)[0];
        this._parentNode = node;
        this._videoPlayer.appendTo(node);
        this._commentPlayer.appendTo(node);
    }
    close() {
        this._terminalRepeat = null;
        this._setVideoGeneration = (this._setVideoGeneration || 0) + 1;
        this._cancelSupporterCredit();
        this._creditAbort && this._creditAbort.abort();
        this._videoPlayer.close();
        this._commentPlayer.close();
    }
    closeCommentPlayer() {
        this._commentPlayer.close();
    }
    toggleFullScreen() {
        if (Fullscreen.now()) {
            Fullscreen.cancel();
        }
        else {
            this.requestFullScreen();
        }
    }
    requestFullScreen() {
        Fullscreen.request(this._fullscreenNode || this._parentNode);
    }
    canPlay() {
        return this._videoPlayer.canPlay();
    }
    // Task 070: コメント付きPiP用。実際に映像を描画している<video>（HLS時も含む）
    get drawableVideoElement() {
        return this._videoPlayer && this._videoPlayer._video;
    }
    // Task 070: コメント付きPiP用。コメントの表示位置の計算結果
    get commentViewModel() {
        return this._commentPlayer && this._commentPlayer._viewModel;
    }
    get isPlaying() {
        return !!this._isPlaying;
    }
    get paused() {
        return this._videoPlayer.paused;
    }
    get isSeeking() {
        return !!this._isSeeking;
    }
    get bufferedRange() { return this._videoPlayer.bufferedRange; }
    addChat(text, cmd, vpos, options) {
        if (!this._commentPlayer) {
            return;
        }
        const nicoChat = this._commentPlayer.addChat(text, cmd, vpos, options);
        console.log('addChat:', text, cmd, vpos, options, nicoChat);
        return nicoChat;
    }
    removeChat(nicoChat) {
        if (!this._commentPlayer) {
            return;
        }
        this._commentPlayer.removeChat(nicoChat);
        console.log('removeChat:', nicoChat);
    }
    /**
     * @returns {NicoChatFilter}
     */
    get filter() { return this._commentPlayer.filter; }
    /**
     * @returns {VideoInfoModel}
     */
    get videoInfo() { return this._videoInfo; }
    set videoInfo(info) { this._videoInfo = info; }
    getMymemory() { return this._commentPlayer.getMymemory(); }
    getScreenShot() {
        console.time('screenShot');
        const fileName = this._getSaveFileName();
        const video = this._videoPlayer.videoElement;
        // Task 077: 画面フィルター（明るさ・反転など）を反映する（設定でOFFにできる）
        return VideoCaptureUtil.videoToCanvas(video).then(({ canvas }) => {
            VideoCaptureUtil.saveToFile(ScreenFilter.processCanvas(canvas, { target: 'screenshot' }), fileName);
            console.timeEnd('screenShot');
        });
    }
    getScreenShotWithComment() {
        console.time('screenShotWithComment');
        const fileName = this._getSaveFileName({ suffix: 'C' });
        const video = this._videoPlayer.videoElement;
        const html = this._commentPlayer.getCurrentScreenHtml();
        // Task 077: 動画の部分だけに画面フィルターを掛ける（コメントには掛けない）
        const processVideoCanvas = (canvas) => ScreenFilter.processCanvas(canvas, { target: 'screenshot' });
        return VideoCaptureUtil.nicoVideoToCanvas({ video, html, processVideoCanvas }).then(({ canvas }) => {
            VideoCaptureUtil.saveToFile(canvas, fileName);
            console.timeEnd('screenShotWithComment');
        });
    }
    _getSaveFileName({ suffix = '' } = {}) {
        const title = this._videoInfo.title;
        const watchId = this._videoInfo.watchId;
        const currentTime = this._videoPlayer.currentTime;
        const time = util.secToTime(currentTime).replace(':', '_');
        const prefix = Config.props['screenshot.prefix'] || '';
        return ScreenshotFileName.format({
            prefix, template: Config.props['screenshot.filenameTemplate'] || '',
            title, watchId, videoId: this._videoInfo.videoId,
            uploader: this._videoInfo.owner?.name || '',
            currentTime, suffix, formatTime: (sec) => util.secToTime(sec)
        });
    }
    get isCorsReady() { return this._videoPlayer && this._videoPlayer.isCorsReady; }
    get volume() { return this._videoPlayer.volume; }
    set volume(v) { this._videoPlayer.volume = v; }
    // Task 074: 音量に掛ける倍率（音声の自動調整など）。1 = 変化なし
    get audioGain() { return this._videoPlayer.audioGain; }
    /** Task1168: 音を上げる仕組みが動いているか（メニューの「この動画」の表示用） */
    get audioBoostState() { return this._videoPlayer?.audioBoostState || { active: false, reason: '' }; }
    set audioGain(v) { this._videoPlayer.audioGain = v; }
    getDuration() { return this._videoPlayer.duration; }
    getChatList() { return this._commentPlayer.chatList; }
    getVpos() { return Math.floor(this.vpos); }
    setComment(xmlText, options) { this._commentPlayer.setComment(xmlText, options); }
    applyHistoryThreads(data, control) { return this._commentPlayer.applyHistoryThreads(data, control); }
    clearCommentHistory(options) { this._commentPlayer?.clearCommentHistory(options); }
    getNonFilteredChatList() { return this._commentPlayer.nonFilteredChatList; }
    getBufferedRange() { return this._videoPlayer.bufferedRange; }
    setVideoInfo(v) {
        this.videoInfo = v;
        this._loadSupporterCredit(v);
    }
    getVideoInfo() { return this.videoInfo; }
}
// Task 081: 提供画面の読み込みを始める残り秒数と、最後に間に合わなかった時に待つ時間
NicoVideoPlayer.CREDIT_PRELOAD_SEC = 45;
NicoVideoPlayer.CREDIT_WAIT_MS = 5000;
class ContextMenu extends BaseViewComponent {
    constructor({ parentNode, playerState }) {
        super({
            parentNode,
            name: 'VideoContextMenu',
            template: ContextMenu.__tpl__,
            css: ContextMenu.__css__
        });
        this._playerState = playerState;
        this._state = {
            isOpen: false
        };
        this._bound.onBodyClick = this.hide.bind(this);
    }
    _initDom(...args) {
        super._initDom(...args);
        global.debug.contextMenu = this;
        const onMouseDown = this._bound.onMouseDown = this._onMouseDown.bind(this);
        this._bound.onBodyMouseUp = this._onBodyMouseUp.bind(this);
        this._bound.onRepeat = this._onRepeat.bind(this);
        this._view.classList.toggle('is-pictureInPictureEnabled', document.pictureInPictureEnabled);
        this._view.addEventListener('mousedown', onMouseDown);
        this._isFirstShow = true;
        this._view.addEventListener('contextmenu', (e) => {
            setTimeout(() => {
                this.hide();
            }, 100);
            e.preventDefault();
            e.stopPropagation();
        });
    }
    _onClick(e) {
        if (e && e.button !== 0) {
            return;
        }
        if (e.type !== 'mousedown') {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        e.stopPropagation();
        super._onClick(e);
    }
    _onMouseDown(e) {
        if (e.target && e.target.getAttribute('data-is-no-close') === 'true') {
            e.stopPropagation();
            this._onClick(e);
        }
        else if (e.target && e.target.getAttribute('data-repeat') === 'on') {
            e.stopPropagation();
            this._onClick(e);
            this._beginRepeat(e);
        }
        else {
            e.stopPropagation();
            this._onClick(e);
            setTimeout(() => {
                this.hide();
            }, 100);
        }
    }
    _onBodyMouseUp() {
        this._endRepeat();
    }
    _beginRepeat(e) {
        this._repeatEvent = e;
        document.body.addEventListener('mouseup', this._bound.onBodyMouseUp);
        this._repeatTimer = window.setInterval(this._bound.onRepeat, 200);
        this._isRepeating = true;
    }
    _endRepeat() {
        this._repeatEvent = null;
        // this._isRepeating = false;
        if (this._repeatTimer) {
            window.clearInterval(this._repeatTimer);
            this._repeatTimer = null;
        }
        document.body.removeEventListener('mouseup', this._bound.onBodyMouseUp);
    }
    _onRepeat() {
        if (!this._isRepeating) {
            this._endRepeat();
            return;
        }
        if (this._repeatEvent) {
            this._onClick(this._repeatEvent);
        }
    }
    show(x, y) {
        document.body.addEventListener('click', this._bound.onBodyClick);
        const view = this._view;
        this._onBeforeShow(x, y);
        view.style.left =
            cssUtil.px(Math.max(0, Math.min(x, global.innerWidth - view.offsetWidth)));
        view.style.top =
            cssUtil.px(Math.max(0, Math.min(y + 20, global.innerHeight - view.offsetHeight)));
        this.setState({ isOpen: true });
        global.emitter.emitAsync('showMenu');
    }
    hide() {
        document.body.removeEventListener('click', this._bound.onBodyClick);
        util.$(this._view).css({ left: '', top: '' });
        this._endRepeat();
        this.setState({ isOpen: false });
        global.emitter.emitAsync('hideMenu');
    }
    get isOpen() {
        return this._state.isOpen;
    }
    _onBeforeShow() {
        // チェックボックスなどを反映させるならココ
        const pr = parseFloat(this._playerState.playbackRate, 10);
        const view = util.$(this._view);
        view.find('.selected').removeClass('selected');
        view.find('.playbackRate').forEach((elm) => {
            const p = parseFloat(elm.dataset.param, 10);
            if (Math.abs(p - pr) < 0.01) {
                elm.classList.add('selected');
            }
        });
        view.find('[data-config]').forEach((menu) => {
            const name = menu.dataset.config;
            menu.classList.toggle('selected', !!global.config.props[name]);
        });
        view.find('.seekToResumePoint')
            .css('display', this._playerState.videoInfo.initialPlaybackTime > 0 ? '' : 'none');
        if (this._isFirstShow) {
            this._isFirstShow = false;
            const handler = (command, param) => {
                this.emit('command', command, param);
            };
            const legacyTopContainer = view.find('.empty-area-top');
            const legacyListContainer = view.find('.listInner ul');
            global.emitter.emitAsync('videoContextMenu.addonMenuReady', legacyTopContainer, handler);
            global.emitter.emitAsync('videoContextMenu.addonMenuReady.list', legacyListContainer, handler);
            global.emitter.emitResolve('videoContextMenu.addonMenuReady', { container: legacyTopContainer[0], handler });
            global.emitter.emitResolve('videoContextMenu.addonMenuReady.list', { container: legacyListContainer[0], handler });
        }
    }
}
ContextMenu.__css__ = (`
  .zenzaPlayerContextMenu {
    position: fixed;
    background: var(--zt-overlay-light, rgba(255, 255, 255, 0.8));
    overflow: visible;
    padding: 8px;
    border: 1px outset var(--zt-border-dark, #333);
    box-shadow: 2px 2px 4px var(--zt-shadow, #000);
    transition: opacity 0.3s ease;
    min-width: 200px;
    z-index: 150000;
    user-select: none;
    color: var(--zt-text-inverse, #000);
  }
  .zenzaPlayerContextMenu.is-Open {
    display: block;
    opacity: 0.5;
  }
  .zenzaPlayerContextMenu.is-Open:hover {
    opacity: 1;
  }
  .is-fullscreen .zenzaPlayerContextMenu {
    position: absolute;
  }

  .zenzaPlayerContextMenu:not(.is-Open) {
    display: none;
    /*left: -9999px;
    top: -9999px;
    opacity: 0;*/
  }

  .zenzaPlayerContextMenu ul {
    padding: 0;
    margin: 0;
  }

  .zenzaPlayerContextMenu ul li {
    position: relative;
    line-height: 120%;
    margin: 2px;
    overflow-y: visible;
    white-space: nowrap;
    cursor: pointer;
    padding: 2px 14px;
    list-style-type: none;
    float: inherit;
  }
  .is-playlistEnable .zenzaPlayerContextMenu li.togglePlaylist:before,
  .is-flipV          .zenzaPlayerContextMenu li.toggle-flipV:before,
  .is-flipH          .zenzaPlayerContextMenu li.toggle-flipH:before,
  .zenzaPlayerContextMenu ul                 li.selected:before {
    content: '✔';
    left: -10px;
    color: var(--zt-text-inverse, #000) !important;
    position: absolute;
  }
  .zenzaPlayerContextMenu ul li:hover {
    background: var(--zt-info-strong, #336);
    color: var(--zt-text-0, #fff);
  }
  .zenzaPlayerContextMenu ul li.separator {
    border: 1px outset;
    height: 2px;
    width: 90%;
  }
  .zenzaPlayerContextMenu.show {
    opacity: 0.8;
  }
  .zenzaPlayerContextMenu .listInner {
  }

  .zenzaPlayerContextMenu .controlButtonContainer {
    position: absolute;
    bottom: 100%;
    left: 50%;
    width: 110%;
    transform: translate(-50%, 0);
    white-space: nowrap;
  }
  .zenzaPlayerContextMenu .controlButtonContainerFlex {
    display: flex;
  }

  .zenzaPlayerContextMenu .controlButtonContainerFlex > .controlButton {
    flex: 1;
    height: 48px;
    font-size: 24px;
    line-height: 46px;
    border: 1px solid;
    border-radius: 4px;
    color: var(--zt-text-inverse, #333);
    background: var(--zt-overlay-light, rgba(192, 192, 192, 0.95));
    cursor: pointer;
    transition: transform 0.1s, box-shadow 0.1s;
    box-shadow: 0 0 0;
    opacity: 1;
    margin: auto;
  }

  .zenzaPlayerContextMenu .controlButtonContainerFlex > .controlButton.screenShot {
    flex: 1;
    font-size: 24px;
  }

  .zenzaPlayerContextMenu .controlButtonContainerFlex > .controlButton.playbackRate {
    flex: 2;
    font-size: 14px;
  }
  .zenzaPlayerContextMenu .controlButtonContainerFlex > .controlButton.rate010,
  .zenzaPlayerContextMenu .controlButtonContainerFlex > .controlButton.rate100,
  .zenzaPlayerContextMenu .controlButtonContainerFlex > .controlButton.rate200 {
    flex: 3;
    font-size: 24px;
  }
  .zenzaPlayerContextMenu .controlButtonContainerFlex > .controlButton.seek5s {
    flex: 2;
  }
  .zenzaPlayerContextMenu .controlButtonContainerFlex > .controlButton.seek15s {
    flex: 3;
  }
  .zenzaPlayerContextMenu .controlButtonContainerFlex > .controlButton:hover {
    transform: translate(0px, -4px);
    box-shadow: 0px 4px 2px var(--zt-shadow, #666);
  }
  .zenzaPlayerContextMenu .controlButtonContainerFlex > .controlButton:active {
    transform: none;
    box-shadow: 0 0 0;
    border: 1px inset;
  }

  [data-command="picture-in-picture"],
  [data-command="picture-in-picture-comment"] {
    display: none;
  }
  .is-pictureInPictureEnabled [data-command="picture-in-picture"],
  .is-pictureInPictureEnabled [data-command="picture-in-picture-comment"] {
    display: block;
  }

  `).trim();
ContextMenu.__tpl__ = (`
  <div class="zenzaPlayerContextMenu">
    <div class="controlButtonContainer">
      <div class="controlButtonContainerFlex">
        <div class="controlButton command screenShot" data-command="screenShot"
          data-param="0.1" data-type="number" data-is-no-close="true">
          &#128247;<div class="tooltip">スクリーンショット</div>
        </div>
        <div class="empty-area-top" style="flex:4;" data-is-no-close="true"></div>
      </div>
      <div class="controlButtonContainerFlex">
        <div class="controlButton command rate010 playbackRate" data-command="playbackRate"
          data-param="0.1" data-type="number" data-repeat="on">
          &#128034;<div class="tooltip">コマ送り(0.1倍)</div>
        </div>
        <div class="controlButton command rate050 playbackRate" data-command="playbackRate"
          data-param="0.5" data-type="number" data-repeat="on">
          <div class="tooltip">0.5倍速</div>
        </div>
        <div class="controlButton command rate075 playbackRate" data-command="playbackRate"
          data-param="0.75" data-type="number" data-repeat="on">
          <div class="tooltip">0.75倍速</div>
        </div>

        <div class="controlButton command rate100 playbackRate" data-command="playbackRate"
          data-param="1.0" data-type="number" data-repeat="on">
          &#9655;<div class="tooltip">標準速</div>
        </div>

        <div class="controlButton command rate125 playbackRate" data-command="playbackRate"
          data-param="1.25" data-type="number" data-repeat="on">
          <div class="tooltip">1.25倍速</div>
        </div>
        <div class="controlButton command rate150 playbackRate" data-command="playbackRate"
          data-param="1.5" data-type="number" data-repeat="on">
          <div class="tooltip">1.5倍速</div>
        </div>
        <div class="controlButton command rate200 playbackRate" data-command="playbackRate"
          data-param="2.0" data-type="number" data-repeat="on">
          &#128007;<div class="tooltip">2倍速</div>
        </div>
      </div>
      <div class="controlButtonContainerFlex seekToResumePoint">
        <div class="controlButton command"
        data-command="seekToResumePoint"
        >▼ここまで見た
          <div class="tooltip">レジューム位置にジャンプ</div>
        </div>
      </div>
      <div class="controlButtonContainerFlex">
        <div class="controlButton command seek5s"
          data-command="seekBy" data-param="-5" data-type="number" data-repeat="on"
          >⇦
            <div class="tooltip">5秒戻る</div>
        </div>
        <div class="controlButton command seek15s"
          data-command="seekBy" data-param="-15" data-type="number" data-repeat="on"
          >⇦
            <div class="tooltip">15秒戻る</div>
        </div>
        <div class="controlButton command seek15s"
          data-command="seekBy" data-param="15" data-type="number" data-repeat="on"
          >⇨
            <div class="tooltip">15秒進む</div>
        </div>
        <div class="controlButton command seek5s"
          data-command="seekBy" data-param="5" data-type="number" data-repeat="on"
          >⇨
            <div class="tooltip">5秒進む</div>
        </div>
      </div>
    </div>
    <div class="listInner">
      <ul>
        <li class="command" data-command="togglePlay">停止/再開</li>
        <li class="command" data-command="seekTo" data-param="0">先頭に戻る</li>
        <hr class="separator">
        <li class="command toggleLoop"        data-config="loop" data-command="toggle-loop">リピート</li>
        <li class="command togglePlaylist"    data-command="togglePlaylist">連続再生</li>
        <li class="command toggleShowComment" data-config="showComment" data-command="toggle-showComment">コメントを表示</li>
        <li class="command" data-command="picture-in-picture">P in P</li>
        <li class="command" data-command="picture-in-picture-comment">P in P(コメント付き)</li>
        <hr class="separator">

        <li class="command toggle-flipH" data-config="screenFilter.flipH" data-command="toggle-flipH">左右反転</li>
        <li class="command toggle-flipV" data-config="screenFilter.flipV" data-command="toggle-flipV">上下反転</li>

        <hr class="separator">

        <li class="command"
          data-command="reload">動画のリロード</li>
        <li class="command"
          data-command="copy-video-watch-url">動画URLをコピー</li>
        <li class="command debug" data-config="debug"
          data-command="toggle-debug">デバッグ</li>
        <li class="command mymemory"
          data-command="saveMymemory">コメントの保存</li>
      </ul>
    </div>
  </div>
`).trim();
/**
 *  Video要素をラップした物
 *
 */
class VideoPlayer extends Emitter {
    constructor(params) {
        super();
        this._initialize(params);
        global.debug.timeline = MediaTimeline.register('main', this);
    }
    _initialize(params) {
        this._id = 'video' + Math.floor(Math.random() * 100000);
        this._resetVideo(params);
        util.addStyle(VideoPlayer.__css__);
    }
    _reset() {
        this.removeClass('is-play is-pause is-abort is-error');
        this._isPlaying = false;
        this._canPlay = false;
    }
    addClass(className) {
        this.classList.add(...className.split(/\s/));
    }
    removeClass(className) {
        this.classList.remove(...className.split(/\s/));
    }
    toggleClass(className, v) {
        const classList = this.classList;
        className.split(/[ ]+/).forEach((name) => {
            classList.toggle(name, v);
        });
    }
    _resetVideo(params) {
        params = params || {};
        if (this._videoElement) {
            params.autoplay = this._videoElement.autoplay;
            params.loop = this._videoElement.loop;
            params.mute = this._videoElement.muted;
            // Task 074: 倍率を掛けた後の値ではなく、ユーザーが決めた音量を引き継ぐ
            params.volume = this.volume;
            params.playbackRate = this._videoElement.playbackRate;
            this._videoElement.remove();
        }
        const options = {
            autobuffer: true,
            preload: 'auto',
            mute: !!params.mute,
            'playsinline': true,
            'webkit-playsinline': true
        };
        const volume = params.hasOwnProperty('volume') ? parseFloat(params.volume) : 0.5;
        const playbackRate = this._playbackRate =
            params.hasOwnProperty('playbackRate') ? parseFloat(params.playbackRate) : 1.0;
        const video = util.createVideoElement();
        const body = document.createElement('div');
        util.$(body)
            .addClass(`videoPlayer nico ${this._id}`);
        util.$(video)
            .addClass('videoPlayer-video')
            .attr(options);
        body.id = 'ZenzaWatchVideoPlayerContainer';
        this._body = body;
        this.classList = ClassList(body);
        body.append(video);
        video.pause();
        this._video = video;
        this._video.className = 'zenzaWatchVideoElement';
        video.setAttribute('controlslist', 'nodownload');
        video.controls = false;
        video.autoplay = !!params.autoPlay;
        video.loop = !!params.loop;
        this._videoElement = video;
        this._isPlaying = false;
        this._canPlay = false;
        this.volume = volume;
        this.muted = params.mute;
        this._rateReconciler = this._createRateReconciler(playbackRate);
        this.playbackRate = playbackRate;
        this._touchWrapper = new TouchWrapper({
            parentElement: body
        });
        this._touchWrapper.on('command', (command, param) => {
            if (command === 'contextMenu') {
                this._emit('contextMenu', param);
                return;
            }
            this.emit('command', command, param);
        });
        this._initializeEvents();
        global.debug.video = this._video;
        Object.assign(global.external, { getVideoElement: () => this._video });
    }
    _initializeEvents() {
        this._initializeVideoEvents();
        const eventBridge = function (name, ...args) {
            console.log('%c_on-%s:', 'background: cyan;', name, ...args);
            this.emit(name, ...args);
        };
        const touch = util.$(this._touchWrapper.body);
        touch
            .on('click', eventBridge.bind(this, 'click'))
            .on('dblclick', this._onDoubleClick.bind(this))
            .on('contextmenu', eventBridge.bind(this, 'contextmenu'))
            .on('wheel', this._onMouseWheel.bind(this), { passive: true });
    }
    /**
     * Task1029: <video> に対するイベントだけを張る。
     * ウォームスワップで要素を差し替えたあとに張り直せるよう、タッチ操作（入れ物の body に
     * 張るもの）とは分けている。まとめて張り直すと、タッチ操作が二重に反応する。
     */
    _initializeVideoEvents() {
        const eventBridge = function (name, ...args) {
            console.log('%c_on-%s:', 'background: cyan;', name, ...args);
            this.emit(name, ...args);
        };
        // Media lifecycle events belong to the active source, not the inactive HTML video.
        // Keep click/contextmenu and touch-wrapper UI input independent of playback source.
        const fromNative = (handler) => (...args) => {
            if (this._currentVideo !== this._videoElement ||
                /(?:youtube\.com|youtu\.be)/.test(this._src || '')) {
                return;
            }
            handler(...args);
        };
        util.$(this._video)
            .on('canplay', fromNative(this._onCanPlay.bind(this)))
            .on('canplaythrough', fromNative(eventBridge.bind(this, 'canplaythrough')))
            .on('loadstart', fromNative(eventBridge.bind(this, 'loadstart')))
            .on('loadeddata', fromNative(eventBridge.bind(this, 'loadeddata')))
            .on('loadedmetadata', fromNative(eventBridge.bind(this, 'loadedmetadata')))
            // P12 #217: the parent Dialog's AB loop runs only on timeupdate.
            // Forward the normal HTMLVideoElement event without debug logging per tick.
            .on('timeupdate', fromNative(() => this.emit('timeupdate')))
            .on('ended', fromNative(eventBridge.bind(this, 'ended')))
            .on('emptied', fromNative(eventBridge.bind(this, 'emptied')))
            // .on('stalled', this._onStalled.bind(this))
            .on('suspend', fromNative(eventBridge.bind(this, 'suspend')))
            .on('waiting', fromNative(eventBridge.bind(this, 'waiting')))
            .on('progress', fromNative(this._onProgress.bind(this)))
            .on('durationchange', fromNative(this._onDurationChange.bind(this)))
            .on('abort', fromNative(this._onAbort.bind(this)))
            .on('error', fromNative(this._onError.bind(this)))
            .on('buffercomplete', fromNative(eventBridge.bind(this, 'buffercomplete')))
            .on('pause', fromNative(this._onPause.bind(this)))
            .on('play', fromNative(this._onPlay.bind(this)))
            .on('playing', fromNative(this._onPlaying.bind(this)))
            .on('seeking', fromNative(this._onSeeking.bind(this)))
            .on('seeked', fromNative(this._onSeeked.bind(this)))
            .on('volumechange', fromNative(this._onVolumeChange.bind(this)))
            // Task1029: 速度が変わった合図。拡張機能が直接書き換えた場合もここに来る。
            .on('ratechange', fromNative(this._onRateChange.bind(this)))
            .on('contextmenu', eventBridge.bind(this, 'contextmenu'))
            .on('click', eventBridge.bind(this, 'click'));
    }
    _onCanPlay(...args) {
        console.log('%c_onCanPlay:', 'background: cyan; color: blue;', ...args);
        // Task1029: 以前はここで保持値を無条件に書き戻していたため、拡張機能で変えた速度が
        // シークや読み込みのたびに戻っていた。実際にズレているときだけ入れ直す。
        this._reconcilePlaybackRate();
        // リピート時にも飛んでくるっぽいので初回だけにする
        if (!this._canPlay) {
            this._canPlay = true;
            this.removeClass('is-loading');
            if (Config.props.enableResume && this._video.currentTime == 0) {
                this.emit('command', 'seekToResumePoint');
            }
            this.emit('canPlay', ...args);
            if (this._video.videoHeight < 1) {
                this._isAspectRatioFixed = false;
            }
            else {
                this._isAspectRatioFixed = true;
                this.emit('aspectRatioFix', this._video.videoHeight / Math.max(1, this._video.videoWidth));
            }
        }
    }
    _onProgress() {
        //console.log('%c_onProgress:', 'background: cyan;', arguments);
        this.emit('progress', this._video.buffered, this._video.currentTime);
    }
    _onDurationChange() {
        console.log('%c_onDurationChange:', 'background: cyan;', arguments);
        this.emit('durationChange', this._video.duration);
    }
    _onAbort() {
        if (this._isYouTube) {
            return;
        } // TODO: YouTube側のエラーハンドリング
        // console.warn('%c_onAbort:', 'background: cyan; color: red;');
        this._isPlaying = false;
        this.addClass('is-abort');
        this.emit('abort');
    }
    _onError(e) {
        if (this._isYouTube) {
            return;
        }
        if (this._videoElement.src === CONSTANT.BLANK_VIDEO_URL ||
            !this._videoElement.src ||
            this._videoElement.src.match(/^https?:$/) ||
            this._videoElement.src === '//') {
            return;
        }
        // Never log signed media URLs or raw Event/target objects.
        const mediaCode = e?.target?.error?.code;
        window.console.error('Media playback failed', Number.isInteger(mediaCode) && mediaCode >= 1 && mediaCode <= 4 ? mediaCode : 0);
        this.addClass('is-error');
        this._canPlay = false;
        this.emit('error', {
            code: (e && e.target && e.target.error && e.target.error.code) || 0,
            target: e.target || this._video,
            type: 'normal'
        });
    }
    _onYouTubeError(e) {
        const code = Number.isInteger(e?.data) && e.data >= 0 && e.data <= 150 ? e.data : 0;
        // Error code only; neither raw IFrame events nor signed source URLs.
        window.console.error('YouTube playback failed', code);
        this.addClass('is-error');
        this._canPlay = false;
        let fallback = false;
        const description = (() => {
            switch (code) {
                case 2:
                    return 'YouTube Error: パラメータエラー (2 invalid parameter)';
                case 5:
                    return 'YouTube Error: HTML5 関連エラー (5 HTML5 error)';
                case 100:
                    fallback = true;
                    return 'YouTube Error: 動画が見つからないか、非公開 (100 video not found)';
                case 101:
                case 150:
                    fallback = true;
                    return `YouTube Error: 外部での再生禁止 (${code} forbidden)`;
                default:
                    return `YouTube Error: (code${code})`;
            }
        })();
        this.emit('error', {
            code,
            description,
            fallback,
            target: this._videoElement,
            type: 'youtube'
        });
    }
    _onPause() {
        console.log('%c_onPause:', 'background: cyan;', arguments);
        //this.removeClass('is-play');
        this._isPlaying = false;
        this.emit('pause');
    }
    _onPlay() {
        console.log('%c_onPlay:', 'background: cyan;', arguments);
        this.addClass('is-play');
        this._isPlaying = true;
        this.emit('play');
    }
    _onPlaying() {
        console.log('%c_onPlaying:', 'background: cyan;', arguments);
        this._isPlaying = true;
        if (!this._isAspectRatioFixed) {
            this._isAspectRatioFixed = true;
            this.emit('aspectRatioFix', this._video.videoHeight / Math.max(1, this._video.videoWidth));
        }
        this.emit('playing');
    }
    _onSeeking() {
        console.log('%c_onSeeking:', 'background: cyan;', arguments);
        this.emit('seeking', this._video.currentTime);
    }
    _onSeeked() {
        console.log('%c_onSeeked:', 'background: cyan;', arguments);
        this.emit('seeked', this._video.currentTime);
    }
    _onVolumeChange() {
        console.log('%c_onVolumeChange:', 'background: cyan;', arguments);
        // Task 074: 外（ブラウザのUI・PiPウィンドウなど）から音量が変わった場合は、
        // 倍率を割り戻してユーザーの音量として扱う
        const gain = this._isYouTube ? 1 : Math.min(this.audioGain, 1);
        // Task1168: 上げる仕組みを通している時は <video> の音量を1にしているので、外から変わった値をそのままユーザーの音量にする
        const boosted = !!this._booster?.ok;
        const expected = boosted ? 1 : Math.max(0, Math.min(1, this.volume * gain));
        if (Math.abs(this._video.volume - expected) > 0.01) {
            this._userVolume = Math.max(0, Math.min(1, boosted ? this._video.volume : this._video.volume / (gain || 1)));
            if (boosted) {
                this._applyVolume();
            }
        }
        this.emit('volumeChange', this.volume, this.muted);
    }
    _onDoubleClick(e) {
        console.log('%c_onDoubleClick:', 'background: cyan;', arguments);
        e.preventDefault();
        e.stopPropagation();
        this.emit('dblclick');
    }
    _onMouseWheel(e) {
        if (e.buttons || e.shiftKey) {
            return;
        }
        console.log('%c_onMouseWheel:', 'background: cyan;', e);
        e.stopPropagation();
        const delta = e.deltaY * -1;
        if (Number.isNaN(delta)) {
            return;
        }
        this.emit('mouseWheel', e, delta);
    }
    _onStalled(e) {
        this.emit('stalled', e);
        this._video.addEventListener('timeupdate', () => this.emit('timeupdate'), { once: true });
    }
    canPlay() {
        return !!this._canPlay;
    }
    async play() {
        if (this._currentVideo.currentTime === this.duration) {
            this.currentTime = 0;
        }
        const p = await this._video.play();
        this._isPlaying = true;
        return p;
    }
    pause() {
        this._video.pause();
        this._isPlaying = false;
        return Promise.resolve();
    }
    get isPlaying() {
        return !!this._isPlaying && !!this._canPlay;
    }
    get paused() {
        return this._video.paused;
    }
    set thumbnail(url) {
        this._thumbnail = url;
        this._video.poster = url;
        //this.emit('setThumbnail', url);
    }
    get thumbnail() {
        return this._thumbnail;
    }
    set src(url) {
        this._reset();
        // Invalidate any previous asynchronous YouTube transition on every source assignment.
        const sourceGeneration = this._sourceGeneration = (this._sourceGeneration || 0) + 1;
        this._src = url;
        this._isPlaying = false;
        this._canPlay = false;
        this._isAspectRatioFixed = false;
        this.addClass('is-loading');
        if (/(youtube\.com|youtu\.be)/.test(url)) {
            const currentTime = this._currentVideo.currentTime;
            const isCurrent = () => this._sourceGeneration === sourceGeneration && this._src === url;
            this._initYouTube().then(() => {
                if (!isCurrent()) {
                    return;
                }
                return this._videoYouTube.setSrc(url, currentTime);
            }).then(() => {
                // A superseded asynchronous completion must not switch the current player.
                if (!isCurrent()) {
                    return;
                }
                this._changePlayer('YouTube');
            }).catch(() => {
                // API/script/constructor failure belongs only to the current source.
                // Never leave the loading overlay pending or leak raw URLs/errors.
                if (!isCurrent()) {
                    return;
                }
                this.removeClass('is-loading');
                this._onYouTubeError({ data: 0 });
            });
            return;
        }
        // The iframe may still be initializing even when _currentVideo remains native.
        // Invalidate that pending owner before a late YouTube onReady can play A.
        if (this._videoYouTube && this._currentVideo !== this._videoYouTube) {
            this._videoYouTube.cancelPendingSource?.();
        }
        this._changePlayer('normal');
        if (url.indexOf('dmc.nico') >= 0 && location.host.indexOf('.nicovideo.jp') >= 0) {
            this._video.crossOrigin = 'use-credentials';
        }
        else if (this._video.crossOrigin) {
            this._video.crossOrigin = null;
        }
        this._video.src = url;
    }
    get src() { return this._src; }
    get _isYouTube() { return this._videoYouTube && this._currentVideo === this._videoYouTube; }
    _initYouTube() {
        if (this._videoYouTube) {
            return Promise.resolve(this._videoYouTube);
        }
        const yt = this._videoYouTube = new YouTubeWrapper({
            parentNode: this._body.appendChild(document.createElement('div')),
            volume: this._volume,
            autoplay: this._videoElement.autoplay
        });
        const eventBridge = function (...args) {
            this.emit(...args);
        };
        // An initializing YouTube source may signal metadata before the player switch.
        // Transport events from an inactive wrapper must not affect the current video.
        const fromYouTube = (handler, allowPending = false) => (...args) => {
            if (this._currentVideo !== yt &&
                !(allowPending && /(?:youtube\.com|youtu\.be)/.test(this._src || ''))) {
                return;
            }
            handler(...args);
        };
        yt.on('canplay', fromYouTube(this._onCanPlay.bind(this), true));
        yt.on('loadedmetadata', fromYouTube(eventBridge.bind(this, 'loadedmetadata'), true));
        yt.on('ended', fromYouTube(eventBridge.bind(this, 'ended')));
        yt.on('stalled', fromYouTube(eventBridge.bind(this, 'stalled')));
        yt.on('pause', fromYouTube(this._onPause.bind(this)));
        yt.on('play', fromYouTube(this._onPlay.bind(this)));
        yt.on('playing', fromYouTube(this._onPlaying.bind(this)));
        yt.on('seeking', fromYouTube(this._onSeeking.bind(this)));
        yt.on('seeked', fromYouTube(this._onSeeked.bind(this)));
        yt.on('volumechange', fromYouTube(this._onVolumeChange.bind(this)));
        yt.on('error', fromYouTube(this._onYouTubeError.bind(this), true));
        global.debug.youtube = yt;
        return Promise.resolve(this._videoYouTube);
    }
    _changePlayer(type) {
        switch (type.toLowerCase()) {
            case 'youtube':
                if (this._currentVideo !== this._videoYouTube) {
                    const yt = this._videoYouTube;
                    this.addClass('is-youtube');
                    yt.autoplay = this._currentVideo.autoplay;
                    yt.loop = this._currentVideo.loop;
                    yt.muted = this._currentVideo.muted;
                    yt.volume = this.volume;
                    yt.playbackRate = this._currentVideo.playbackRate;
                    this._currentVideo = yt;
                    this._videoElement.src = CONSTANT.BLANK_VIDEO_URL;
                    this.emit('playerTypeChange', 'youtube');
                }
                break;
            default:
                if (this._currentVideo === this._videoYouTube) {
                    this.removeClass('is-youtube');
                    this._videoElement.loop = this._currentVideo.loop;
                    this._videoElement.muted = this._currentVideo.muted;
                    this.volume = this._currentVideo.volume;
                    this._videoElement.playbackRate = this._currentVideo.playbackRate;
                    this._currentVideo = this._videoElement;
                    this._videoYouTube.src = '';
                    this.emit('playerTypeChange', 'normal');
                }
                break;
        }
    }
    /*
     * Task 074: 「音量」と「実際に出す音量」を分ける。
     * volume はユーザーが決めた音量（設定に保存されるのはこちら）。
     * 実際の<video>のvolumeには、音声の自動調整などの倍率(audioGain)を掛けた値を入れる。
     * こうしないと、倍率を掛けた音量がそのまま設定に保存されて、動画を変えるたびに音が小さくなっていく。
     */
    set volume(vol) {
        vol = Math.max(Math.min(1, vol), 0);
        const prev = this._userVolume;
        const prevMedia = this._video.volume;
        this._userVolume = vol;
        this._applyVolume();
        // Task1168: 音を上げる仕組みを通している間は <video> の音量が1のまま変わらず volumechange が来ない。
        // それだと設定・音量のスライダーが更新されないので、こちらから知らせる
        if (prev !== vol && Math.abs(this._video.volume - prevMedia) < 0.0001) {
            this.emit('volumeChange', this.volume, this.muted);
        }
    }
    get volume() {
        return typeof this._userVolume === 'number' ? this._userVolume : Math.max(0, this._video.volume);
    }
    set audioGain(gain) {
        // Task1168: 1 より大きい倍率（音を上げる）も受け取る。上げられない時は _applyVolume で 1 に止める
        const g = (typeof gain === 'number' && isFinite(gain) && gain > 0) ? Math.min(gain, 400) : 1;
        if (this._audioGain === g) {
            return;
        }
        this._audioGain = g;
        this._applyVolume();
    }
    get audioGain() { return typeof this._audioGain === 'number' ? this._audioGain : 1; }
    /**
     * Task1168: 音を上げるための WebAudio（<video> → 倍率 → 割れ防止 → 出力）。
     * 一度つなぐと、その <video> の音はずっとこの道を通る（外せない）ので、次の時だけつなぐ：
     *  - 上げる必要がある（倍率が 1 より大きい）
     *  - 再生しているのが MSE（blob:）。別のサーバーの mp4 などをそのままつなぐと音が出なくなる
     *  - AudioContext が動いている（ブラウザが音を出す許可をまだ出していない時は、つなぐと無音になる）
     */
    get audioBoostState() {
        const b = this._booster;
        if (b && b.ok) {
            return { active: true, reason: '' };
        }
        if (typeof AudioContext !== 'function' && typeof window.webkitAudioContext !== 'function') {
            return { active: false, reason: 'ブラウザが対応していません' };
        }
        const media = this._boostMedia();
        const src = String(media?.currentSrc || media?.src || '');
        if (src && !src.startsWith('blob:')) {
            return { active: false, reason: '旧システムなどの再生では上げられません' };
        }
        if (b && b.ctx && b.ctx.state !== 'running') {
            return { active: false, reason: '音の許可を待っています（再生すると上げます）' };
        }
        return { active: false, reason: '' };
    }
    /** 本物の <video>（HLS の時は zenza-video の中の <video>）。WebAudio にはこちらを渡す */
    _boostMedia() {
        const v = this._video;
        const inner = v && v._video;
        return inner && typeof inner.play === 'function' && inner.tagName === 'VIDEO' ? inner : v;
    }
    _ensureBooster() {
        if (this._booster?.ok) {
            return true;
        }
        const video = this._boostMedia();
        const src = String(video?.currentSrc || video?.src || '');
        if (!video || !src.startsWith('blob:')) {
            return false;
        }
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (typeof Ctx !== 'function') {
            return false;
        }
        try {
            const b = this._booster || (this._booster = { ctx: new Ctx(), ok: false, gain: null });
            if (b.ctx.state !== 'running') {
                if (!b.resumeBound) {
                    b.resumeBound = true;
                    const retry = () => { b.ctx.resume?.().then(() => this._applyVolume(), () => { }); };
                    video.addEventListener('play', retry);
                    retry();
                }
                return false;
            }
            const source = b.ctx.createMediaElementSource(video);
            const gain = b.ctx.createGain();
            const limiter = b.ctx.createDynamicsCompressor();
            limiter.threshold.value = -1;
            limiter.knee.value = 0;
            limiter.ratio.value = 20;
            limiter.attack.value = 0.003;
            limiter.release.value = 0.25;
            source.connect(gain);
            gain.connect(limiter);
            limiter.connect(b.ctx.destination);
            b.gain = gain;
            b.ok = true;
            return true;
        }
        catch (e) {
            window.console.warn('音を上げる仕組みを用意できませんでした', e);
            return false;
        }
    }
    _applyVolume() {
        // YouTube(ZenTube)側は倍率の情報が無いのでそのまま
        const gain = this._isYouTube ? 1 : this.audioGain;
        // Task1168: 上げる時（倍率が1より大きい）は WebAudio の倍率で上げる。<video> の音量は1にして、ユーザーの音量×倍率を倍率の側に入れる
        const boosting = gain > 1.0001 && this._ensureBooster();
        if (gain > 1.0001 && !boosting && !this._boostRetryBound && this._video) {
            // 再生の準備ができてから（blob: になってから）もう一度つなぐ
            this._boostRetryBound = true;
            const again = () => { if (this.audioGain > 1.0001 && !this._booster?.ok) {
                this._applyVolume();
            } };
            this._video.addEventListener('loadedmetadata', again);
            this._video.addEventListener('playing', again);
        }
        const booster = this._booster;
        let next;
        if (booster?.ok) {
            const g = boosting ? this.volume * gain : this.volume * Math.min(gain, 1);
            booster.gain.gain.value = Math.max(0, Math.min(400, g));
            next = 1;
        }
        else {
            next = Math.max(0, Math.min(1, this.volume * Math.min(gain, 1)));
        }
        if (Math.abs(this._video.volume - next) > 0.0001) {
            this._video.volume = next;
        }
    }
    set muted(v) {
        v = !!v;
        if (this._video.muted !== v) {
            this._video.muted = v;
        }
    }
    get muted() { return this._video.muted; }
    get currentTime() {
        if (!this._canPlay) {
            return 0;
        }
        return this._video.currentTime;
    }
    set currentTime(sec) {
        const cur = this._video.currentTime;
        if (cur !== sec) {
            this._video.currentTime = sec;
            this.emit('seek', this._video.currentTime);
        }
    }
    /**
     * fastSeekが使えたら使う。 現状Firefoxのみ？
     * - currentTimeによるシーク 位置は正確だが遅い
     * - fastSeekによるシーク キーフレームにしか飛べないが速い(FLashに近い)
     * なので、smile動画のループはこっちを使ったほうが再現度が高くなりそう
     */
    fastSeek(sec) {
        if (typeof this._video.fastSeek !== 'function' || this._isYouTube) {
            return this.currentTime = sec;
        }
        // dmc動画はキーフレーム間隔が1秒とか意味不明な仕様なのでcurrentTimeでいい
        if ((this._src || '').indexOf('dmc.nico') >= 0) {
            return this.currentTime = sec;
        }
        this._video.fastSeek(sec);
        this.emit('seek', this._video.currentTime);
    }
    get duration() { return this._video.duration; }
    togglePlay() {
        if (this.isPlaying) {
            return this.pause();
        }
        else {
            return this.play();
        }
    }
    get vpos() { return this._video.currentTime * 100; }
    set vpos(vpos) { this._video.currentTime = vpos / 100; }
    get isLoop() { return !!this._video.loop; }
    set isLoop(v) { this._video.loop = !!v; }
    /**
     * Task1029: 速度の設定。
     * 以前は「いったん 1 倍にして 100ms 後に目的値へ」書いていたため、その 100ms の間だけ
     * 速度が 1 倍になり、Video Speed Controller のような拡張機能と押し合いになっていた。
     * 今は目的値を 1 回だけ書き、あわせて defaultPlaybackRate も設定する
     * （次の動画を読み込んだときにブラウザがこの値へ戻すので、書き戻しが不要になる）。
     */
    set playbackRate(v) {
        const reconciler = this._rateReconciler;
        const rate = reconciler ? reconciler.requestRate(v) : Number.parseFloat(v);
        if (rate === null || !Number.isFinite(rate) || rate <= 0) {
            return;
        }
        this._playbackRate = rate;
        this._applyPlaybackRate(rate);
    }
    get playbackRate() { return this._playbackRate; }
    /** Task1029: 外部の変更を尊重するかの設定を読む調停器を作る。 */
    _createRateReconciler(initialRate) {
        if (typeof createPlaybackRateReconciler !== 'function') {
            return null;
        }
        return createPlaybackRateReconciler({
            respectExternal: () => {
                try {
                    return Config.props['playbackRate.respectExternal'] !== false;
                }
                catch (_) {
                    return true;
                }
            }
        }, initialRate);
    }
    /** Task1029: <video> へ速度を書く唯一の場所。 */
    _applyPlaybackRate(rate) {
        const video = this._video;
        if (!video) {
            return;
        }
        // 先に「自分が書いた値」として記録する。書いた直後に来る ratechange を
        // 外部の変更と誤認しないため。
        if (this._rateReconciler) {
            this._rateReconciler.noteApplied(rate);
        }
        try {
            video.defaultPlaybackRate = rate;
        }
        catch (_) {
            // 一部の環境では設定できない。playbackRate だけで続行する。
        }
        if (video.playbackRate !== rate) {
            video.playbackRate = rate;
        }
    }
    /** Task1029: 実際の速度と保持値がズレているときだけ入れ直す。 */
    _reconcilePlaybackRate() {
        const reconciler = this._rateReconciler;
        const video = this._video;
        if (!video) {
            return;
        }
        if (!reconciler) {
            this._applyPlaybackRate(this._playbackRate);
            return;
        }
        const decision = reconciler.reconcile(video.playbackRate);
        if (decision.kind === 'reapply') {
            this._applyPlaybackRate(decision.rate);
        }
    }
    /**
     * Task1029: 速度が変わった合図。
     * 拡張機能（Video Speed Controller など）が <video>.playbackRate を直接書き換えた場合も来る。
     * 取り込むときは通常の速度コマンドと同じ経路へ流すので、設定・速度表示・コメントの
     * 流れる速さの補正まで一緒に追随する。
     */
    _onRateChange() {
        const reconciler = this._rateReconciler;
        const video = this._video;
        if (video && reconciler) {
            const decision = reconciler.observe(video.playbackRate);
            if (decision.kind === 'adopt') {
                this._playbackRate = decision.rate;
                this.emit('command', 'playbackRate', decision.rate);
            }
            else if (decision.kind === 'reapply') {
                this._applyPlaybackRate(decision.rate);
            }
        }
        this.emit('ratechange');
    }
    get bufferedRange() { return this._video.buffered; }
    // Task 090（監査v2 ZW-020）: <video> のプロパティは autoplay（以前は autoPlay を読んでいて常に undefined）
    set isAutoPlay(v) { this._video.autoplay = !!v; }
    get isAutoPlay() { return !!this._video.autoplay; }
    setSrc(url) { this.src = url; }
    setVolume(v) { this.volume = v; }
    getVolume() { return this.volume; }
    setMute(v) { this.muted = v; }
    isMuted() { return this.muted; }
    getDuration() { return this.duration; }
    getVpos() { return this.vpos; }
    setVpos(v) { this.vpos = v; }
    getIsLoop() { return this.isLoop; }
    setIsLoop(v) { this.isLoop = !!v; }
    setPlaybackRate(v) { this.playbackRate = v; }
    getPlaybackRate() { return this.playbackRate; }
    getBufferedRange() { return this.bufferedRange; }
    setIsAutoPlay(v) { this.isAutoPlay = v; }
    getIsAutoPlay() { return this.isAutoPlay; }
    appendTo(node) { node.append(this._body); }
    close() {
        this._video.pause();
        this._video.removeAttribute('src');
        this._video.removeAttribute('poster');
        // removeAttribute('src')では動画がクリアされず、
        // 空文字を指定しても base hrefと連結されて
        // http://www.nicovideo.jpへのアクセスが発生する. どないしろと.
        this._videoElement.src = CONSTANT.BLANK_VIDEO_URL;
        //window.console.info('src', this._video.src, this._video.getAttribute('src'));
        if (this._videoYouTube) {
            this._videoYouTube.src = '';
        }
    }
    /**
     * 画面キャプチャを取る。
     * CORSの制限があるので保存できない。
     */
    getScreenShot() {
        if (!this.isCorsReady) {
            return null;
        }
        const video = this._video;
        const width = video.videoWidth;
        const height = video.videoHeight;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.drawImage(video.drawableElement || video, 0, 0);
        return canvas;
    }
    get isCorsReady() { return this._video.crossOrigin === 'use-credentials'; }
    get videoElement() { return this._videoElement; }
    get _video() { return this._currentVideo; }
    set _video(v) { this._currentVideo = v; }
}
VideoPlayer.__css__ = `
    .videoPlayer iframe,
    .videoPlayer .zenzaWatchVideoElement {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      z-index: 5;
    }
    .zenzaWatchVideoElement {
      display: block;
      transition: transform 0.4s ease;
    }

    .is-flipH .zenzaWatchVideoElement {
      transform: perspective(400px) rotateY(180deg);
    }
    .is-flipV .zenzaWatchVideoElement {
      transform: perspective(400px) rotateX(180deg);
    }
    .is-flipV.is-flipH .zenzaWatchVideoElement {
      transform: perspective(400px) rotateX(180deg) rotateY(180deg);
    }

    /* iOSだとvideo上でマウスイベントが発生しないのでカバーを掛ける */
    .touchWrapper {
      display: block;
      position: absolute;
      opacity: 0;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      z-index: 10;
      touch-action: none;
    }
    /* YouTubeのプレイヤーを触れる用にするための隙間 */
    .is-youtube .touchWrapper {
      width:  calc(100% - 100px);
      height: calc(100% - 150px);
    }

    .is-loading .touchWrapper,
    .is-error .touchWrapper {
      display: none !important;
    }

    .videoPlayer.is-youtube .zenzaWatchVideoElement {
      display: none;
    }

    .videoPlayer iframe {
      display: none;
    }

    .videoPlayer.is-youtube iframe {
      display: block;
    }


  `.trim();
class TouchWrapper extends Emitter {
    constructor({ parentElement }) {
        super();
        this._parentElement = parentElement;
        this._config = global.config.namespace('touch');
        this._isTouching = false;
        this._maxCount = 0;
        this._currentPointers = [];
        this._debouncedOnSwipe2Y = _.debounce(this._onSwipe2Y.bind(this), 400);
        this._debouncedOnSwipe3X = _.debounce(this._onSwipe3X.bind(this), 400);
        this.initializeDom();
    }
    initializeDom() {
        let body = this._body = document.createElement('div');
        body.className = 'touchWrapper';
        body.addEventListener('click', this._onClick.bind(this));
        body.addEventListener('touchstart', this._onTouchStart.bind(this), { passive: true });
        body.addEventListener('touchmove', this._onTouchMove.bind(this), { passive: true });
        body.addEventListener('touchend', this._onTouchEnd.bind(this), { passive: true });
        body.addEventListener('touchcancel', this._onTouchCancel.bind(this), { passive: true });
        this._onTouchMoveThrottled =
            _.throttle(this._onTouchMoveThrottled.bind(this), 200);
        if (this._parentElement) {
            this._parentElement.appendChild(body);
        }
        global.debug.touchWrapper = this;
    }
    get body() {
        return this._body;
    }
    _onClick() {
        this._lastTap = 0;
    }
    _onTouchStart(e) {
        let identifiers = this._currentPointers.map((touch) => {
            return touch.identifier;
        });
        if (e.changedTouches.length > 1) {
            e.preventDefault();
        }
        [...e.changedTouches].forEach(touch => {
            if (identifiers.includes(touch.identifier)) {
                return;
            }
            this._currentPointers.push(touch);
        });
        this._maxCount = Math.max(this._maxCount, this.touchCount);
        this._startCenter = this._getCenter(e);
        this._lastCenter = this._getCenter(e);
        this._isMoved = false;
    }
    _onTouchMove(e) {
        if (e.targetTouches.length > 1) {
            e.preventDefault();
        }
        this._onTouchMoveThrottled(e);
    }
    _onTouchMoveThrottled(e) {
        if (!e.targetTouches) {
            return;
        }
        if (e.targetTouches.length > 1) {
            e.preventDefault();
        }
        let startPoint = this._startCenter;
        let lastPoint = this._lastCenter;
        let currentPoint = this._getCenter(e);
        if (!startPoint || !currentPoint) {
            return;
        }
        let width = this._body.offsetWidth;
        let height = this._body.offsetHeight;
        let diff = {
            count: this.touchCount,
            startX: startPoint.x,
            startY: startPoint.y,
            currentX: currentPoint.x,
            currentY: currentPoint.y,
            moveX: currentPoint.x - lastPoint.x,
            moveY: currentPoint.y - lastPoint.y,
            x: currentPoint.x - startPoint.x,
            y: currentPoint.y - startPoint.y,
        };
        diff.perX = diff.x / width * 100;
        diff.perY = diff.y / height * 100;
        diff.perStartX = diff.startX / width * 100;
        diff.perStartY = diff.startY / height * 100;
        diff.movePerX = diff.moveX / width * 100;
        diff.movePerY = diff.moveY / height * 100;
        if (Math.abs(diff.perX) > 2 || Math.abs(diff.perY) > 1) {
            this._isMoved = true;
        }
        if (diff.count === 2) {
            if (Math.abs(diff.movePerX) >= 0.5) {
                this._execCommand('seekRelativePercent', diff);
            }
            if (Math.abs(diff.perY) >= 20) {
                this._debouncedOnSwipe2Y(diff);
            }
        }
        if (diff.count === 3) {
            if (Math.abs(diff.perX) >= 20) {
                this._debouncedOnSwipe3X(diff);
            }
        }
        this._lastCenter = currentPoint;
        return diff;
    }
    _onSwipe2Y(diff) {
        this._execCommand(diff.perY < 0 ? 'shiftUp' : 'shiftDown');
        this._startCenter = this._lastCenter;
    }
    _onSwipe3X(diff) {
        this._execCommand(diff.perX < 0 ? 'playNextVideo' : 'playPreviousVideo');
        this._startCenter = this._lastCenter;
    }
    _execCommand(command, param) {
        if (!this._config.props.enable) {
            return;
        }
        if (!command) {
            return;
        }
        this.emit('command', command, param);
    }
    _onTouchEnd(e) {
        if (!e.changedTouches) {
            return;
        }
        let identifiers = Array.from(e.changedTouches).map(touch => {
            return touch.identifier;
        });
        let currentTouches = [];
        currentTouches = this._currentPointers.filter((touch) => {
            return !identifiers.includes(touch.identifier);
        });
        this._currentPointers = currentTouches;
        //touchstartは複数タッチでも一回にまとまって飛んでくるが、
        //touchendは指の数だけ飛んでくるっぽい？
        //window.console.log('onTouchEnd', this._isMoved, e.changedTouches.length, this._maxCount, this.touchCount);
        if (!this._isMoved && this.touchCount === 0) {
            const config = this._config;
            this._lastTap = this._maxCount;
            console.info('touchEnd', this._maxCount, this._isMoved);
            switch (this._maxCount) {
                case 2:
                    this._execCommand(config.props.tap2command);
                    break;
                case 3:
                    this._execCommand(config.props.tap3command);
                    break;
                case 4:
                    this._execCommand(config.props.tap4command);
                    break;
                case 5:
                    this._execCommand(config.props.tap5command);
                    break;
            }
            this._maxCount = 0;
            this._isMoved = false;
        }
    }
    _onTouchCancel(e) {
        if (!e.changedTouches) {
            return;
        }
        let identifiers = Array.from(e.changedTouches).map(touch => {
            return touch.identifier;
        });
        let currentTouches = [];
        console.log('onTouchCancel', this._isMoved, e.changedTouches.length);
        currentTouches = this._currentPointers.filter((touch) => {
            return !identifiers.includes(touch.identifier);
        });
        this._currentPointers = currentTouches;
        if (this.touchCount === 0) {
            this._maxCount = 0;
            this._isMoved = false;
            this._startCenter = null;
            this._lastCenter = null;
            this._debouncedOnSwipe2Y.cancel();
            this._debouncedOnSwipe3X.cancel();
        }
    }
    get touchCount() {
        return this._currentPointers.length;
    }
    _getCenter(e) {
        let x = 0, y = 0;
        Array.from(e.touches).forEach(t => {
            x += t.pageX;
            y += t.pageY;
        });
        return { x: x / e.touches.length, y: y / e.touches.length };
    }
}
//===END===
export {
  NicoVideoPlayer,
  ContextMenu,
  VideoPlayer
};
