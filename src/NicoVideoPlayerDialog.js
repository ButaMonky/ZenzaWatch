import {RecordsSync} from '../packages/zenza/src/records/RecordsSync';
import {RecordsPanel} from '../packages/zenza/src/records/RecordsPanel';
import {PlaybackStartupTrace} from './PlaybackStartupTrace';
import * as $ from 'jquery';
import * as _ from 'lodash';
import {global} from './ZenzaContext';
import {CONSTANT} from './constant';
import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';
import {Fullscreen, ShortcutKeyEmitter, util} from './util';
import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';
import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';
import {UiVisibilityRegistry} from './UiVisibilityRegistry';
import {NotificationJournal} from './NotificationJournal';
import {NotificationHistoryPanel} from './NotificationHistoryPanel';
import {RelatedMenuOrder} from './RelatedMenuOrder';
import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';
import {NicoVideoPlayer} from './NicoVideoPlayer';
import {VideoFilter, VideoInfoModel} from './VideoInfo';
import {CommentInputPanel} from './CommentInputPanel';
import {CommentPanel} from './CommentPanel';
import {VideoControlBar} from './VideoControlBar';
import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';
import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';
import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';
import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';
import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';
import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';
import {VideoInfoPanel} from './VideoInfoPanel';
import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';
import {Emitter} from './baselib';
import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';
import {sleep} from '../packages/lib/src/infra/sleep';
import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';
import {PlayerState} from './State';
import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';
import {objUtil} from '../packages/lib/src/infra/objUtil';
import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';
import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';
import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';
import {css, cssUtil} from '../packages/lib/src/css/css';
import {textUtil} from '../packages/lib/src/text/textUtil';
import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';
import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';
import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';
import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';
import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';
import {VideoHoverMenu} from './VideoHoverMenu';
import {NicoVideoPlayerDialogView} from './NicoVideoPlayerDialogView';
import {VariablesMapper} from './VariablesMapper';
import {NicoVideoPlayerDialogPrefetch} from './NicoVideoPlayerDialogPrefetch';
import {NicoVideoPlayerDialogPlaylistSources} from './NicoVideoPlayerDialogPlaylistSources';
import {NicoVideoPlayerDialogComments} from './NicoVideoPlayerDialogComments';
import {NicoVideoPlayerDialogResume} from './NicoVideoPlayerDialogResume';
import {NicoVideoPlayerDialogUserActions} from './NicoVideoPlayerDialogUserActions';
import {NicoVideoPlayerDialogNotifications} from './NicoVideoPlayerDialogNotifications';
import {NicoVideoPlayerDialogNicoadEnd} from './NicoVideoPlayerDialogNicoadEnd';
import {NicoVideoPlayerDialogCommands} from './NicoVideoPlayerDialogCommands';

// GENERATED FROM tools/typescript-stage1/nico-src/NicoVideoPlayerDialog.ts (Task964). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require PlaybackStartupTrace
//@require ZenzaCommentHistoryCore
//@require MediaSessionApi
//@require LikeApi
//@require AudioAdjuster
//@require SHORTCUT_ACTIONS
//@require RelatedMenuActions
//@require UiVisibilityRegistry
//@require RelatedMenuOrder
//@require OfficialPlayerRoute
//@require SceneSearchPlayerBinding
//@require AutoResumeClearCoordinator
//@require ManualBookmarkRepository
//@require ManualBookmarkSession
//@require ManualBookmarkDock
//@require SavedVideoThumbnail
//@require NotificationHistoryPanel
//@require RecordsSync
//@require RecordsPanel
//@require VideoHoverMenu
//@require NicoVideoPlayerDialogView
//@require VariablesMapper
//@require NicoVideoPlayerDialogPrefetch
//@require NicoVideoPlayerDialogPlaylistSources
//@require NicoVideoPlayerDialogComments
//@require NicoVideoPlayerDialogResume
//@require NicoVideoPlayerDialogUserActions
//@require NicoVideoPlayerDialogNotifications
//@require NicoVideoPlayerDialogNicoadEnd
//@require NicoVideoPlayerDialogCommands
class PlayerConfig {
    static getInstance(config) {
        if (!PlayerConfig.instance) {
            PlayerConfig.instance = this.wrapKey(config);
        }
        return PlayerConfig.instance;
    }
    static wrapKey(config, mode = '') {
        if (!mode && util.isGinzaWatchUrl()) {
            mode = 'ginza';
        }
        else if (location && location.host.indexOf('.nicovideo.jp') < 0) {
            mode = 'others';
        }
        if (!mode) {
            return config;
        }
        config.getNativeKey = (key) => {
            switch (mode) {
                case 'ginza':
                    if (['autoPlay', 'screenMode'].includes(key)) {
                        return `${key}:${mode}`;
                    }
                    break;
                case 'others':
                    if (['autoPlay', 'screenMode', 'overrideWatchLink'].includes(key)) {
                        return `${key}:${mode}`;
                    }
                    break;
            }
            return key;
        };
        return config;
    }
}
class VideoWatchOptions {
    constructor(watchId, options, config) {
        this._watchId = watchId;
        this._options = options || {};
        this._config = config;
    }
    get rawData() {
        return this._options;
    }
    get eventType() {
        return this._options.eventType || '';
    }
    get query() {
        return this._options.query || {};
    }
    get videoLoadOptions() {
        let options = {
            economy: this.isEconomySelected
        };
        return options;
    }
    get mylistLoadOptions() {
        let options = {};
        let query = this.query;
        options.shuffle = parseInt(query.shuffle, 10) === 1;
        options.watchId = this._watchId;
        return options;
    }
    get isPlaylistStartRequest() {
        let eventType = this.eventType;
        let query = this.query;
        if (eventType !== 'click' || query.continuous !== '1') {
            return false;
        }
        if (query.playlist.type) {
            return true;
        }
        return false;
    }
    hasKey(key) {
        return _.has(this._options, key);
    }
    get isOpenNow() {
        return this._options.openNow === true;
    }
    get isEconomySelected() {
        return _.isBoolean(this._options.economy) ?
            this._options.economy : this._config.getValue('smileVideoQuality') === 'eco';
    }
    get isAutoCloseFullScreen() {
        return !!this._options.autoCloseFullScreen;
    }
    get isReload() {
        return this._options.reloadCount > 0;
    }
    get videoServerType() {
        return this._options.videoServerType ?? this._config.getValue('videoServerType');
    }
    get isAutoZenTubeDisabled() {
        return !!this._options.isAutoZenTubeDisabled;
    }
    get reloadCount() {
        return this._options.reloadCount;
    }
    get currentTime() {
        if (_.isNumber(this._options.currentTime))
            return parseFloat(this._options.currentTime, 10);
        return !isNaN(this.query.from) ?
            parseFloat(this.query.from, 10) : 0;
    }
    createForVideoChange(options) {
        options = options || {};
        delete this._options.economy;
        _.defaults(options, this._options);
        options.openNow = true;
        delete options.videoServerType;
        options.isAutoZenTubeDisabled = false;
        options.currentTime = 0;
        options.reloadCount = 0;
        options.query = {};
        return options;
    }
    createForReload(options) {
        options = options || {};
        delete this._options.economy;
        options.isAutoZenTubeDisabled = typeof options.isAutoZenTubeDisabled === 'boolean' ?
            options.isAutoZenTubeDisabled : true;
        _.defaults(options, this._options);
        options.openNow = true;
        options.reloadCount = options.reloadCount ? (options.reloadCount + 1) : 1;
        options.query = {};
        return options;
    }
    createForSession(options) {
        options = options || {};
        _.defaults(options, this._options);
        options.query = {};
        return options;
    }
}
/**
 * TODO: 分割 まにあわなくなっても知らんぞー
 */
class NicoVideoPlayerDialog extends Emitter {
    // Task 090（監査v2 ZW-017）: キャッシュ・プレイリストの初期化を待つ最長の時間（ミリ秒）
    static get OPTIONAL_LOAD_TIMEOUT() { return 3000; }
    /** Task1030: 先読みした視聴メタデータを再利用してよい最長の古さ。いいね状態等の個人データも含むため短めにする。 */
    static get PREFETCH_DATA_MAX_AGE_MS() { return 10 * 60 * 1000; }
    constructor(params) {
        super();
        this.initialize(params);
    }
    initialize(params) {
        // this._offScreenLayer = params.offScreenLayer;
        this._playerConfig = params.config;
        this._state = params.state;
        this._keyEmitter = params.keyHandler || ShortcutKeyEmitter.create(params.config, document.body, global.emitter);
        this._initializeDom();
        this._keyEmitter.on('keyDown', this._onKeyDown.bind(this));
        this._keyEmitter.on('keyUp', this._onKeyUp.bind(this));
        this._id = 'ZenzaWatchDialog_' + Date.now() + '_' + Math.random();
        this._playerConfig.on('update', this._onPlayerConfigUpdate.bind(this));
        this._escBlockExpiredAt = -1;
        this._videoFilter = new VideoFilter(this._playerConfig.props.videoOwnerFilter, this._playerConfig.props.videoTagFilter);
        this._bindPlaybackPositionSavers();
        this._onToggleLike = _.debounce(this._onToggleLike.bind(this), 1000);
        this.promise('firstVideoInitialized').then(() => console.log('firstVideoInitialized'));
    }
    async _initializeDom() {
        this._view = new NicoVideoPlayerDialogView({
            dialog: this,
            playerConfig: this._playerConfig,
            nicoVideoPlayer: this._nicoVideoPlayer,
            playerState: this._state,
            currentTimeGetter: () => this.currentTime
        });
        await this._view.promise('dom-ready');
        this._initializeCommentPanel();
        this._$playerContainer = this._view.get$Container();
        this._view.on('command', this._onCommand.bind(this));
        this._view.on('postChat', (e, chat, cmd) => {
            this.addChat(chat, cmd)
                .then(() => e.resolve())
                .catch(() => e.reject());
        });
        MediaSessionApi.onCommand(this._onCommand.bind(this));
    }
    async _initializeNicoVideoPlayer() {
        if (this._nicoVideoPlayer) {
            return this._nicoVideoPlayer;
        }
        await this._view.promise('dom-ready');
        const config = this._playerConfig;
        const nicoVideoPlayer = this._nicoVideoPlayer = new NicoVideoPlayer({
            node: this._$playerContainer,
            playerConfig: config,
            playerState: this._state,
            volume: Math.max(config.props.volume, 0),
            loop: config.props.loop,
        });
        // The active Dock owns the AB range. Intercept only native video end so
        // SupporterCredit cannot postpone a B=duration return to A.
        nicoVideoPlayer.beforeSupporterCreditEnd = () => {
            const dock = this._view?.manualBookmarkDock;
            if (!dock?.isRepeating || !this.isOpen)
                return false;
            if (!dock.repeatAtEnd())
                return false;
            this.play();
            return true;
        };
        nicoVideoPlayer.onRepeatEndTimeout = () => {
            this._view?.manualBookmarkDock?.stopUnresponsiveRepeat();
        };
        // Task 074: 音声の自動調整（倍率が変わるたびにプレイヤーへ反映する）
        AudioAdjuster.initialize(config);
        nicoVideoPlayer.audioGain = AudioAdjuster.gain;
        AudioAdjuster.onChange((gain) => {
            nicoVideoPlayer.audioGain = gain;
            this.emit('audioAdjustChange', this.audioAdjustStatus()); // Task1168: 「画」メニューの「この動画」を更新
        });
        this.threadLoader = ThreadLoader;
        nicoVideoPlayer.on('loadedMetaData', this._onLoadedMetaData.bind(this));
        nicoVideoPlayer.on('ended', this._onVideoEnded.bind(this));
        nicoVideoPlayer.on('canPlay', this._onVideoCanPlay.bind(this));
        nicoVideoPlayer.on('play', this._onVideoPlay.bind(this));
        nicoVideoPlayer.on('pause', this._onVideoPause.bind(this));
        nicoVideoPlayer.on('playing', this._onVideoPlaying.bind(this));
        nicoVideoPlayer.on('seeking', this._onVideoSeeking.bind(this));
        nicoVideoPlayer.on('seeked', this._onVideoSeeked.bind(this));
        nicoVideoPlayer.on('stalled', this._onVideoStalled.bind(this));
        nicoVideoPlayer.on('waiting', this._onVideoStalled.bind(this));
        nicoVideoPlayer.on('timeupdate', this._onVideoTimeUpdate.bind(this));
        // Task1140: 提供画面の間は動画の timeupdate が来ないので、プレイヤーの時計で案内の残り秒数を進める
        nicoVideoPlayer.on('creditTick', () => this._updateNextVideoNotice?.());
        nicoVideoPlayer.on('progress', this._onVideoProgress.bind(this));
        nicoVideoPlayer.on('aspectRatioFix', this._onVideoAspectRatioFix.bind(this));
        nicoVideoPlayer.on('commentParsed', this._onCommentParsed.bind(this));
        nicoVideoPlayer.on('commentChange', this._onCommentChange.bind(this));
        nicoVideoPlayer.on('commentFilterChange', this._onCommentFilterChange.bind(this));
        nicoVideoPlayer.on('videoPlayerTypeChange', this._onVideoPlayerTypeChange.bind(this));
        nicoVideoPlayer.on('error', this._onVideoError.bind(this));
        nicoVideoPlayer.on('abort', this._onVideoAbort.bind(this));
        nicoVideoPlayer.on('volumeChange', this._onVolumeChange.bind(this));
        nicoVideoPlayer.on('volumeChange', _.debounce(this._onVolumeChangeEnd.bind(this), 1500));
        nicoVideoPlayer.on('command', this._onCommand.bind(this));
        // Task1159: NGのプリセット
        this._initNgPresets?.();
        this.emitResolve('nicovideo-player-ready');
        return nicoVideoPlayer;
    }
    /** Task1035: 外部サイトからの再生用の枠の中で動いているか。 */
    static isExternalPlayback() {
        try {
            return window !== window.top && window.name === 'ZenzaWatchExternalTrialPlayer' &&
                location.hostname === 'www.nicovideo.jp';
        }
        catch (_) {
            return false;
        }
    }
    _onPlayerConfigUpdate(key, value) {
        // Task1159: NGに関わる設定が変わったら、ほかの処理（フィルターへの反映）のあとでプリセットの状態を当て直す
        if (['enableFilter', 'sharedNgLevel', 'ngComposite.rules', 'ngComposite.engineV2', 'ngComposite.store',
            'ngComposite.presetTags'].includes(key)) {
            queueMicrotask(() => this._onNgConfigUpdate?.(key));
        }
        // Task1189: 投稿者NG・タグNGの変更を、ページを読み込み直さなくても次に開く動画から効かせる
        if (key === 'videoOwnerFilter')
            this._videoFilter.ngOwner = value || '';
        if (key === 'videoTagFilter')
            this._videoFilter.ngTag = value || '';
        if (key === 'playlist.prefetchAhead.showMark')
            this._updatePrefetchMarks();
        // Task1055: 先読みを止める条件の切り替えは、準備済みのデータを捨てずに判断だけやり直す。
        if (key === 'loop' || key === 'playlist.prefetchAhead.skipWhenLoop' ||
            key === 'playlist.prefetchAhead.skipWhenDataSaver' || key === 'playlist.prefetchAhead.skipWhenPaused') {
            this._syncPausedPrefetchTimer();
            this._updateNextPrefetch();
        }
        if (typeof key === 'string' &&
            (key === 'playlist.prefetchAhead.enabled' ||
                key === 'videoServerType' || key === 'domandVideoQuality' ||
                key === 'autoDisableNew' || key.startsWith('video.hls.'))) {
            this._playlistPrefetch?.reset();
            this._updateNextPrefetch();
        }
        if (['resume.recordEnabled', 'abRepeat.enabled'].includes(key) || (typeof key === 'string' && key.startsWith('bookmark.'))) {
            this._view?.manualBookmarkDock?.refreshPreferences();
        }
        // Task 063: enableCommentPanel(コメントパネル表示ON/OFF)は動画プレイヤー
        // (_nicoVideoPlayer)の有無に関係なく効かせたいタブ表示の切り替えなので、
        // 下の「動画プレイヤーが無ければ何もしない」ガードより前で個別に処理する。
        // 以前はこのイベント自体は受け取っていたが、値を読んで実際に表示/非表示へ
        // 反映する処理が無く、ショートカットで切り替えても見た目が変わらなかった
        // （上級設定監査で発見したバグ）。
        if (key === 'enableCommentPanel') {
            this._applyCommentPanelVisibility(value);
            return;
        }
        if (!this._nicoVideoPlayer) {
            return;
        }
        const np = this._nicoVideoPlayer, filter = np.filter;
        switch (key) {
            case 'enableFilter':
                filter.isEnable = value;
                break;
            case 'wordFilter':
                filter.wordFilterList = value;
                break;
            case 'wordRegFilter':
            case 'wordRegFilterFlags':
                filter.setWordRegFilter(key === 'wordRegFilter' ? value : this._playerConfig.props.wordRegFilter, key === 'wordRegFilterFlags' ? value : this._playerConfig.props.wordRegFilterFlags);
                break;
            case 'userIdFilter':
                filter.userIdFilterList = value;
                break;
            case 'userIdWhitelist':
                filter.userIdWhitelist = value;
                break;
            case 'commandFilter':
                filter.commandFilterList = value;
                break;
            case 'ngComposite.rules':
                filter.compositeRules = value;
                break;
            case 'ngComposite.engineV2':
                filter.useEngineV2 = value === true;
                break;
            case 'filter.fork0':
            case 'filter.fork1':
            case 'filter.fork2':
            case 'filter.fork3':
            case 'filter.defaultThread':
            case 'filter.ownerThread':
            case 'filter.communityThread':
            case 'filter.nicosThread':
            case 'filter.easyThread':
            case 'filter.aiThread':
            case 'filter.extraDefaultThread':
            case 'filter.extraOwnerThread':
            case 'filter.extraCommunityThread':
            case 'filter.extraNicosThread':
            case 'filter.extraEasyThread':
            case 'removeNgMatchedUser':
                filter[key.replace(/^.*\./, '')] = value;
                break;
        }
    }
    // Task 063: enableCommentPanelの実体。falseの時は「コメント」タブ自体を
    // (タブボタンごと)隠す。現在アクティブなタブがまさに「コメント」だった
    // 場合は、非表示のタブが選択されたままになって何も見えなくならないよう
    // 動画情報タブへ切り替える。CSS側は下のスタイル定義
    // (.hideCommentPanelTab)を参照。
    //
    // Task 064: toggleClass()・selectTab()はどちらもNicoVideoPlayerDialogView
    // 側にのみ定義されたメソッド（このクラスNicoVideoPlayerDialog自身には無い）
    // で、実際のDOM操作はthis._view（NicoVideoPlayerDialogViewのインスタンス）
    // へ委譲する設計になっている。Task 063では誤ってthis.toggleClass()/
    // this.selectTab()のように自分自身のメソッドとして呼び出しており、
    // 「this.toggleClass is not a function」で例外が発生し、ZenzaWatch自体が
    // 起動できなくなる重大な不具合になっていた（ユーザー実機で発覚）。
    // this._view経由の呼び出しに修正。
    _applyCommentPanelVisibility(enable) {
        this._view.toggleClass('hideCommentPanelTab', !enable);
        if (!enable && this._state.currentTab === 'comment') {
            this._view.selectTab('videoInfoTab');
        }
    }
    _updateScreenMode(mode) {
        this.emit('screenModeChange', mode);
    }
    /**
     * Task199 (review R01/R03): the accumulated result of one parent/child job. A resume merges into it;
     * a different video, request or fresh scan starts a new one. Only IDs and kinds are kept (no response
     * bodies, no credentials).
     */
    static newCommonsTreeAccum(videoId, requestId) {
        return {
            jobId: `job-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            videoId, requestId, startedAt: new Date().toISOString(),
            works: { parents: new Map(), children: new Map() },
            sides: { parents: null, children: null },
            added: new Set(), existing: new Set(), overflow: new Set(), lastAddedWatchId: null
        };
    }
    static mergeCommonsTreeWorks(accum, tree) {
        for (const kind of ['parents', 'children']) {
            const side = tree[kind];
            if (!side || side.skipped) {
                continue;
            }
            for (const w of side.works || []) {
                if (!w || !w.contentId || accum.works[kind].has(w.contentId)) {
                    continue;
                }
                accum.works[kind].set(w.contentId, { globalId: w.contentId, contentKind: w.contentKind || null,
                    visibleStatus: w.visibleStatus || null, isVideo: w.isVideo === true });
            }
            accum.sides[kind] = {
                total: Number.isFinite(side.total) ? side.total : null,
                complete: side.complete === undefined ? null : side.complete === true,
                stopReason: side.stopReason || null,
                nextOffset: typeof side.nextOffset === 'number' ? side.nextOffset : null
            };
        }
    }
    static mergeCommonsTreeReport(accum, report, requestedIds) {
        for (const id of report.addedIds || []) {
            accum.added.add(id);
            accum.overflow.delete(id);
            accum.lastAddedWatchId = id;
        }
        for (const id of report.existingIds || []) {
            accum.existing.add(id);
        }
        for (const id of report.overflow || []) {
            if (!accum.added.has(id)) {
                accum.overflow.add(id);
            }
        }
        if (!report.addedIds && Array.isArray(requestedIds) && requestedIds.length) {
            // older playlist implementations without addedIds: remember the batch end for ordering only
            accum.lastAddedWatchId = requestedIds[requestedIds.length - 1];
        }
    }
    static buildCommonsTreeResult(accum) {
        const list = (kind) => [...accum.works[kind].values()];
        const all = list('parents').concat(list('children'));
        const videos = (kind) => list(kind).filter(w => w.isVideo).map(w => w.globalId);
        const strip = (w) => ({ globalId: w.globalId, contentKind: w.contentKind, visibleStatus: w.visibleStatus });
        const sides = ['parents', 'children'].map(k => accum.sides[k]).filter(Boolean);
        return {
            // formatRevision 2 (Task199) only adds fields: parents/children stay the video-candidate IDs as in revision 1
            format: 'zenza-commons-tree-1', formatRevision: 2,
            videoId: accum.videoId, jobId: accum.jobId, startedAt: accum.startedAt, fetchedAt: new Date().toISOString(),
            parents: videos('parents'), children: videos('children'),
            allWorks: { parents: list('parents').map(strip), children: list('children').map(strip) },
            nonVideo: all.filter(w => !w.isVideo).length,
            addedIds: [...accum.added], existingIds: [...accum.existing], overflow: [...accum.overflow],
            counts: {
                allWorks: all.length, parents: accum.works.parents.size, children: accum.works.children.size,
                videoCandidates: all.filter(w => w.isVideo).length, nonVideo: all.filter(w => !w.isVideo).length,
                added: accum.added.size, existing: accum.existing.size, overflow: accum.overflow.size
            },
            sides: { parents: accum.sides.parents, children: accum.sides.children },
            complete: sides.length > 0 && sides.every(sd => sd.complete === true)
        };
    }
    // Task197: abort the running parent/child job (HTTP, waits and display-info fill)
    /**
     * Task1037: 大百科記事の本文に載っている動画の ID を、載っている順に返す（重複は最初の1回だけ）。
     * 記事本文のリンクには nicopedia_from=nicopedia_article_body_pc が付く（広告は …_nicoad_…、
     * 掲示板は …_bbs_… で区別できる）。この印が見つからないときは、記事の形式が変わった可能性が
     * あるので、広告・掲示板の印が付いたものを除いた全リンクで代用し marker=false を返す。
     */
    static extractNicodicVideoIds(html) {
        const text = typeof html === 'string' ? html : '';
        const pick = (re) => {
            const seen = new Set(), ids = [];
            for (const m of text.matchAll(re)) {
                const id = m[1];
                if (id && !seen.has(id)) {
                    seen.add(id);
                    ids.push(id);
                }
            }
            return ids;
        };
        const marked = pick(/watch\/((?:sm|nm|so|ss)\d+)\?[^"'\s>]*nicopedia_from=nicopedia_article_body/g);
        if (marked.length) {
            return { ids: marked, marker: true };
        }
        const all = pick(/(?:www\.nicovideo\.jp\/watch|nico\.ms)\/((?:sm|nm|so|ss)\d+)(?![^"'\s>]*nicopedia_from=nicopedia_(?:bbs|article_nicoad))/g);
        return { ids: all, marker: false };
    }
    _onPlaylistStatusUpdate() {
        let playlist = this._playlist;
        this._playerConfig.setValue('playlistLoop', playlist.isLoop);
        this._state.isPlaylistEnable = playlist.isEnable;
        if (playlist.isEnable) {
            this._playerConfig.setValue('loop', false);
        }
        this._view.blinkTab('playlist');
        this._updateNextPrefetch();
    }
    _onCommentPanelStatusUpdate() {
        let commentPanel = this._commentPanel;
        this._playerConfig.setValue('enableCommentPanelAutoScroll', commentPanel.isAutoScroll);
    }
    _onVideoPlayerTypeChange(type = '') {
        switch (type.toLowerCase()) {
            case 'youtube':
                this._state.setState({ isYouTube: true });
                break;
            default:
                this._state.setState({ isYouTube: false });
        }
    }
    _onNicosSeek(time) {
        // Task1142: 上級者設定「@ジャンプの同じ動画の中の時間移動」がオフなら移らない
        if (this._playerConfig.props.enableNicosJumpSeek === false) {
            return;
        }
        const ct = this.currentTime;
        console.info('nicosSeek!', time);
        if (this.isPlaylistEnable) {
            // 連続再生中は後方へのシークのみ有効にする
            if (ct < time) {
                this.execCommand('fastSeek', time);
            }
        }
        else {
            this.execCommand('fastSeek', time);
        }
    }
    show() {
        this._state.isOpen = true;
    }
    hide() {
        this._closeNotificationHistory();
        this._state.isOpen = false;
    }
    async open(watchId, options) {
        if (!watchId) {
            return;
        }
        this._hideNicoadEndScreen();
        // Task1140: 前の動画の「次の動画の案内」は消す（新しい動画の再生が始まると見直す）
        this._hideNextVideoNotice?.();
        // 連打対策
        if (Date.now() - this._lastOpenAt < 1500 && this._watchId === watchId) {
            return;
        }
        this.refreshLastPlayerId();
        options = new VideoWatchOptions(watchId, options, this._playerConfig);
        // Task 090（監査v2 ZW-014）: プレイリストへ入れるだけの時は、今の再生の世代（requestId）と options を変えない
        if (!options.isPlaylistStartRequest &&
            this.isPlaying && this.isPlaylistEnable && !options.isOpenNow) {
            this._onPlaylistInsert(watchId);
            return;
        }
        // A playlist click may bypass playNextVideo(). Cache ownership belongs to
        // the actual watch request, not the next-button UI.
        const abandoned = this._prefetchPending?.prepared;
        this._prefetchPending = null;
        if (abandoned && !abandoned.adopted)
            abandoned.dispose();
        this._playlistPrefetch?.interrupt?.('waiting');
        const candidate = this._prefetchFeatureEnabled() ? this._playlistPrefetch?.take(watchId) : null;
        const prepared = candidate?.settings === this._prefetchSettingsKey() &&
            candidate?.watchId === watchId &&
            typeof candidate?.sessionInfo?.url === 'string' ? candidate : null;
        if (candidate && !prepared)
            candidate.dispose();
        this._updatePrefetchMarks();
        this._cancelCommentLoad();
        this._disposeEarlyPlayback();
        this._abortCommonsTreeJob(); // Task197: switching video stops the parent/child job
        // Keep the outgoing session's deletion barrier while the new request takes
        // ownership. Its final save below must not resurrect an acknowledged clear.
        this._outgoingAutoResumeSaveSuppress = this._isAutoResumeSaveSuppressed() ?
            this._autoResumeSaveSuppress : undefined;
        this._requestId = 'play-' + Math.random();
        this._prefetchCompanions = null;
        this._prefetchTiming = {
            started: this._prefetchNow(), videoId: watchId, requestId: this._requestId,
            used: false, cacheHits: 0, reported: false
        };
        this._prefetchPending = prepared ? { requestId: this._requestId, prepared } : null;
        this._videoWatchOptions = options;
        this._clearVideoTimers();
        console.log('Video open requested');
        // Task188: HLS.jsではmanifest解析時点の互換canplayで止まる。実再生の確認ではない（実再生はzenza-readinessで別記録）
        console.time('Video readiness notification');
        // Task 090（監査v2 ZW-012）: この open の世代。await の後で、別の open・close があったら先へ進まない
        const requestId = this._requestId;
        this._startupTrace?.cancel();
        const trace = this._startupTrace = typeof PlaybackStartupTrace !== 'undefined' ? PlaybackStartupTrace.adopt(options.rawData) : undefined;
        let nicoVideoPlayer = this._nicoVideoPlayer;
        if (!nicoVideoPlayer) {
            // 最初のプレイヤーの準備中にもう一度開かれても、プレイヤーは1つだけ作る
            this._nicoVideoPlayerInit = this._nicoVideoPlayerInit ||
                this._initializeNicoVideoPlayer().catch(err => {
                    this._nicoVideoPlayerInit = null;
                    throw err;
                });
            try {
                nicoVideoPlayer = await this._nicoVideoPlayerInit;
            }
            catch (error) {
                trace?.fail();
                throw error;
            }
            if (this._requestId !== requestId) {
                return;
            }
        }
        else {
            if (this._videoInfo) {
                this._saveFinalPlaybackPosition(this._videoInfo.contextWatchId, this.currentTime);
            }
            nicoVideoPlayer.close();
            this._view.clearPanel();
            this.emit('beforeVideoOpen');
            if (this._videoSession) {
                this._videoSession.close();
            }
        }
        trace?.mark('dialog');
        this._state.resetVideoLoadingStatus();
        this._state.isCommentReady = false;
        // Task 090（ZW-025）: 前の動画への投稿の「投稿中」は外す（前の投稿の完了は、新しい動画の表示を変えない）
        this._state.isCommentPosting = false;
        this._watchId = watchId;
        this._lastCurrentTime = 0;
        this._lastOpenAt = Date.now();
        this._state.isError = false;
        // Task 090（監査v2 ZW-017）: 再生に必須なのは動画情報だけ。手元のキャッシュ（IndexedDB）とプレイリストの初期化は
        // 失敗しても・いつまでも終わらなくても（期限 OPTIONAL_LOAD_TIMEOUT）、無しで先へ進む
        const optional = (label, func, fallback, onGiveUp = () => { }) => new Promise(resolve => {
            const timer = window.setTimeout(() => {
                window.console.warn(`${label}: timeout`);
                onGiveUp();
                resolve(fallback);
            }, NicoVideoPlayerDialog.OPTIONAL_LOAD_TIMEOUT);
            Promise.resolve().then(func).then(result => { window.clearTimeout(timer); resolve(result); }, () => { window.clearTimeout(timer); window.console.warn(`${label}: fail`); onGiveUp(); resolve(fallback); });
        });
        Promise.all([
            this._loadVideoInfoForOpen(watchId, options, prepared),
            optional('WatchInfoCacheDb.get', () => WatchInfoCacheDb.get(watchId), null),
            // プレイリストを待つ処理（再生可能になった時の playlist-ready 待ち）が止まらないよう、諦めた時も ready にする
            optional('initializePlaylist', () => this._initializePlaylist(), undefined, () => this.emitResolve('playlist-ready')) //videoinfo取得に300msくらいかかってるぽいから他のことやろうか
        ]).then(this._onVideoInfoLoaderLoad.bind(this, requestId)).catch(this._onVideoInfoLoaderFail.bind(this, requestId));
        this.show();
        if (this._playerConfig.getValue('autoFullScreen') && !util.fullscreen.now()) {
            nicoVideoPlayer.requestFullScreen();
        }
        this.emit('open', watchId, options);
        global.emitter.emitAsync('DialogPlayerOpen', watchId, options);
        global.emitter.emitResolve('firstPlayerOpen');
    }
    get isOpen() {
        return this._state.isOpen;
    }
    reload(options) {
        options = this._videoWatchOptions.createForReload(options);
        if (this._lastCurrentTime > 0) {
            options.currentTime = this._lastCurrentTime;
        }
        this.open(this._watchId, options);
    }
    get currentTime() {
        if (!this._nicoVideoPlayer) {
            return 0;
        }
        const ct = this._nicoVideoPlayer.currentTime * 1;
        if (!this._state.isError && ct > 0) {
            this._lastCurrentTime = ct;
        }
        return this._lastCurrentTime;
    }
    set currentTime(sec) {
        if (!this._nicoVideoPlayer) {
            return;
        }
        sec = Math.max(0, sec);
        this._nicoVideoPlayer.currentTime = sec;
        this._lastCurrentTime = sec;
        MediaSessionApi.updatePositionStateByMedia(this);
    }
    get id() { return this._id; }
    get isLastOpenedPlayer() {
        return this.id === this._playerConfig.props.lastPlayerId;
    }
    refreshLastPlayerId() {
        if (this.isLastOpenedPlayer) {
            return;
        }
        this._playerConfig.props.lastPlayerId = '';
        this._playerConfig.props.lastPlayerId = this.id;
    }
    /**
     * Task1030: 動画情報の取得元を決める。
     * 先読み済みで新しいメタデータがあれば watch ページを取り直さずにそれを使う
     * （実測で切り替え時間の大半がこの再取得だった）。使えない・失敗したときは通常どおり取得する。
     */
    _loadVideoInfoForOpen(watchId, options, prepared) {
        const reason = this._prefetchDataReuseBlock(watchId, options, prepared);
        const timing = this._prefetchTiming;
        const loadOptions = options.videoLoadOptions;
        const trace = this._startupTrace;
        if (trace)
            loadOptions.onWatchPage = () => trace.mark('watch');
        const requestId = this._requestId;
        loadOptions.onPlayable = (data) => this._startEarlyPlayback(requestId, data);
        if (reason) {
            if (timing) {
                timing.infoSource = 'network';
                timing.infoReuseBlocked = reason;
            }
            return VideoInfoLoader.load(watchId, loadOptions, options.rawData);
        }
        if (timing) {
            timing.infoSource = 'prefetch';
            timing.infoAgeSec = Math.round((Date.now() - prepared.dataAt) / 1000);
        }
        return VideoInfoLoader.adoptPrefetched(watchId, prepared.data, options.videoLoadOptions)
            .catch((error) => {
            if (timing) {
                timing.infoSource = 'network';
                timing.infoReuseBlocked = 'adopt-failed';
            }
            this._diag('ZENZA_INFO_REUSE', { watchId, fallback: true,
                error: String(error?.name || error?.message || error).slice(0, 80) });
            return VideoInfoLoader.load(watchId, loadOptions);
        });
    }
    /** どのサーバー・画質・方式で再生するか。 */
    _selectVideoServer(videoInfo) {
        const props = this._playerConfig.props;
        let serverType = 'domand';
        if (!videoInfo.isDomandOnly) {
            if (props.autoDisableNew && videoInfo.maybeBetterQualityServerType === 'dmc') {
                serverType = 'dmc';
            }
            else if (this._videoWatchOptions.videoServerType === 'domand' && videoInfo.isDomandAvailable) {
                serverType = 'domand';
            }
            else if (videoInfo.isDmcOnly || (this._videoWatchOptions.videoServerType === 'dmc' && videoInfo.isDmcAvailable)) {
                serverType = 'dmc';
            }
        }
        const isHLSSupported = !!global.debug.isHLSSupported ||
            document.createElement('video').canPlayType('application/vnd.apple.mpegURL') !== '' ||
            document.createElement('video').canPlayType('application/x-mpegURL') !== '';
        return {
            serverType,
            videoQuality: serverType === 'dmc' ? props.dmcVideoQuality : props.domandVideoQuality,
            useHLS: isHLSSupported && (videoInfo.isHLSRequired || !props['video.hls.enableOnlyRequired'] || serverType != 'dmc')
        };
    }
    async _onVideoInfoLoaderLoad(requestId, [videoInfoData, localCacheData]) {
        console.log('Video info load completed');
        if (this._requestId !== requestId) {
            return;
        }
        this._markTiming('videoInfo');
        const early = this._takeEarlyPlayback(requestId, videoInfoData);
        const videoInfo = this._videoInfo = new VideoInfoModel(videoInfoData, localCacheData);
        this._watchId = videoInfo.watchId;
        this._startupTrace?.mark('info');
        WatchInfoCacheDb.putBestEffort(this._watchId, { videoInfo });
        const { serverType, videoQuality, useHLS } = this._selectVideoServer(videoInfo);
        this._state.setState({
            isDomandAvailable: videoInfo.isDomandAvailable,
            isDmcAvailable: videoInfo.isDmcAvailable,
            isCommunity: videoInfo.isCommunityVideo,
            isMymemory: videoInfo.isMymemory,
            isChannel: videoInfo.isChannel,
            isLiked: videoInfo.isLiked
        });
        MediaSessionApi.updateByVideoInfo(this._videoInfo);
        // Task 074: 音声の自動調整。動画ごとの音量倍率を音量に掛ける（設定 audio.autoAdjust）
        AudioAdjuster.setContext({
            watchId: videoInfo.watchId,
            loudness: videoInfo.loudness,
            integratedLoudness: videoInfo.integratedLoudness, // Task1168: 測った音の大きさ（LUFS）
            isChannel: videoInfo.isChannel
        });
        // Task 090（監査v2 ZW-012）: セッションはこの読み込みのローカル変数で持ち、await の後ごとに、
        // 別の動画を開いた・閉じた（requestId が変わった）かを確かめる。古い読み込みの結果は画面へ入れない
        const isStale = () => this._requestId !== requestId;
        const pending = this._prefetchPending?.requestId === requestId ? this._prefetchPending.prepared : null;
        if (this._prefetchPending?.requestId === requestId)
            this._prefetchPending = null;
        const runtime = global.debug?.playlistPrefetch;
        // The scheduler checks expiry at take(); check again just before the real
        // session transfer, keeping the existing 60-second safety margin.
        if (pending && Number.isFinite(pending.expiresAt) && pending.expiresAt <= Date.now() + 60000) {
            try {
                this._getPrefetchReporter()?.staleAdoption?.(pending.watchId);
            }
            catch (_) { /* optional diagnostics must not prevent ordinary playback */ }
        }
        const canAdopt = pending && this._prefetchFeatureEnabled() &&
            serverType === 'domand' && useHLS && !this._videoFilter.isNgVideo(videoInfo) &&
            pending.watchId === videoInfo.watchId &&
            pending.settings === this._prefetchSettingsKey() &&
            typeof pending.sessionInfo?.url === 'string' &&
            typeof pending.session?.promote === 'function' &&
            (!Number.isFinite(pending.expiresAt) || pending.expiresAt > Date.now() + 60000) &&
            typeof runtime?.bytes?.activate === 'function';
        // Task1171: コメントは再生の準備（セッションの作成・接続）を待たずに読み始める。
        // 以前は準備が終わってから読み始めていたので、先読みでコメントを持っている動画でも、
        // 準備が終わるまでコメントが出なかった（利用者の報告）。NG の動画は以前通り読まない。
        // 先読みしたコメントは、セッションを引き継ぐ前に渡しておく（コメントはセッションに関係しない）
        if (canAdopt) {
            this._prefetchCompanions = pending.companions ?
                Object.assign({ watchId: pending.watchId }, pending.companions) : null;
        }
        const earlyComments = !this._videoFilter.isNgVideo(videoInfo);
        if (earlyComments) {
            this.loadComment(videoInfo.msgInfo, {}, early?.comments);
        }
        else {
            early?.comments?.controller.abort();
        }
        let session = null, cachedSessionInfo = null;
        if (canAdopt) {
            try {
                await pending.session.promote();
                if (isStale()) {
                    pending.dispose();
                    return;
                }
                runtime.bytes.activate(pending.bytes);
                pending.adopted = true;
                if (this._prefetchTiming && this._prefetchTiming.requestId === this._requestId) {
                    this._prefetchTiming.used = true;
                    this._prefetchTiming.source = pending.sessionInfo?.url;
                }
                session = pending.session;
                cachedSessionInfo = pending.sessionInfo;
            }
            catch (_) {
                pending.dispose();
            }
        }
        else if (pending) {
            pending.dispose();
        }
        if (early?.session) {
            if (!session && early.serverType === serverType && early.videoQuality === videoQuality) {
                // Task1192: 補足情報を待つ間に取った再生の許可を使う。失敗していたら、下で今まで通り取り直す
                try {
                    const opened = await early.session;
                    if (isStale()) {
                        Promise.resolve(opened.session.close()).catch(() => { });
                        return;
                    }
                    await opened.session.promote();
                    if (isStale()) {
                        Promise.resolve(opened.session.close()).catch(() => { });
                        return;
                    }
                    session = opened.session;
                    cachedSessionInfo = opened.sessionInfo;
                }
                catch (_) {
                    if (isStale()) {
                        return;
                    }
                }
            }
            else {
                early.closeSession();
            }
        }
        if (!session) {
            try {
                session = await VideoSessionWorker.create({ videoInfo, videoQuality, serverType, useHLS, diagnosticActive: () => !isStale() });
            }
            catch (error) {
                if (!isStale()) {
                    this._onVideoSessionFail(serverType, error);
                }
                return;
            }
            if (isStale()) {
                Promise.resolve(session.close()).catch(() => { });
                return;
            }
        }
        this._startupTrace?.mark('session');
        this._videoSession = session;
        if (this._videoFilter.isNgVideo(videoInfo)) {
            return this._onVideoFilterMatch();
        }
        try {
            if (session.isDmc) {
                await NVWatchCaller.call(videoInfo.dmcInfo.trackingId);
                if (isStale()) {
                    return;
                }
            }
            const sessionInfo = cachedSessionInfo || await session.connect();
            if (isStale()) {
                return;
            }
            const trace = this._startupTrace;
            trace?.mark('delivery');
            if (trace) {
                const expectedUrl = sessionInfo.url;
                this._nicoVideoPlayer.onStartupSource = (url, element) => {
                    if (this._requestId !== requestId || url !== expectedUrl)
                        return;
                    this._nicoVideoPlayer.onStartupSource = undefined;
                    if (element)
                        trace.observeMedia(element, this._playerConfig.props.autoPlay !== false);
                    else
                        trace.cancel();
                };
            }
            this._markTiming('session');
            this.setVideo(sessionInfo.url);
            this._markTiming('setVideo');
            videoInfo.setCurrentVideo(sessionInfo.url);
            this.emit('videoServerType', sessionInfo.type, sessionInfo, videoInfo);
        }
        catch (e) {
            if (isStale()) {
                return;
            }
            this._onVideoSessionFail(session.serverType, e);
        }
        this._state.videoInfo = videoInfo;
        if (!earlyComments) {
            this.loadComment(videoInfo.msgInfo);
        }
        this.emit('loadVideoInfo', videoInfo);
        // Task1159: 動画のタグで NG のプリセットを自動で切り替える
        this._ngPresets?.onVideo?.((videoInfo.tagList || []).map((t) => t?.tag ?? t?.name ?? t));
        // Task1160: 動画の条件（タグ・タイトルなど）と長さを複合NGへ
        this._applyNgVideoContext?.(videoInfo);
        this.emitResolve('firstVideoInitialized', this._watchId);
        if (Fullscreen.now() || this._playerConfig.props.screenMode === 'wide') {
            this.execCommand('notifyHtml', `<img src="${textUtil.escapeHtml(videoInfo.thumbnail)}" style="width: 96px;">` +
                util.escapeToZenkaku(videoInfo.title));
        }
    }
    setVideo(url) {
        this._state.setState({
            isYouTube: url.indexOf('youtube') >= 0,
            currentSrc: url
        });
    }
    /**
     * Task 090（監査v2 ZW-016）: 今の動画（requestId）に属するタイマー（エラー・NG の後の自動の「次へ」、再生エラーの後の再読み込み）。
     * 別の動画を開く・閉じると取り消し、動く時にも同じ動画のままかを確かめる。
     */
    _setVideoTimer(func, ms) {
        const requestId = this._requestId;
        const timers = this._videoTimers = this._videoTimers || new Set();
        const id = window.setTimeout(() => {
            timers.delete(id);
            if (this._requestId !== requestId) {
                return;
            }
            func();
        }, ms);
        timers.add(id);
        return id;
    }
    _clearVideoTimers() {
        if (!this._videoTimers) {
            return;
        }
        for (const id of this._videoTimers) {
            window.clearTimeout(id);
        }
        this._videoTimers.clear();
    }
    _onVideoInfoLoaderFail(requestId, e) {
        // Task 090（監査v2 ZW-015）: 失敗の中身は Error・DOMException・{message, info, reason}・文字列等さまざま。
        // 以前は info が無い時にも e.info.isPlayable を読んで2つ目の例外になっていた
        if (!e || typeof e !== 'object') {
            e = { message: e === undefined || e === null ? '' : String(e) };
        }
        const watchId = e.watchId;
        // Task174 (F14): e.info is the raw converted watch response; never log it whole.
        window.console.error('Video info load failed');
        if (this._requestId !== requestId) {
            return;
        }
        if (this._prefetchPending?.requestId === requestId) {
            const held = this._prefetchPending.prepared;
            this._prefetchPending = null;
            if (held && !held.adopted)
                held.dispose();
        }
        this._disposeEarlyPlayback();
        const checkpoint = this._startupTrace?.fail();
        this._recordDiagnostic({
            category: 'network', level: 'error',
            message: e.message || '動画情報の取得に失敗しました',
            videoId: watchId || this._watchId, source: 'videoInfo',
            details: { ...checkpoint, reason: e.reason ?? checkpoint?.reason, kind: e.type }
        });
        this._setErrorMessage(e.message || '通信エラー', watchId);
        // Terminal video-info failures cannot leave the player in its loading state.
        this._state.setState({ isError: true, isLoading: false });
        if (e.info) {
            this._videoInfo = new VideoInfoModel(e.info);
            this._state.videoInfo = this._videoInfo;
            this.emit('loadVideoInfoFail', this._videoInfo);
        }
        else {
            // Do not expose the last successfully opened video's model on an error.
            this._videoInfo = null;
            this._state.videoInfo = null;
            this.emit('loadVideoInfoFail');
        }
        global.emitter.emitAsync('loadVideoInfoFail', e);
        if (!this.isPlaylistEnable) {
            return;
        }
        if (e.reason === 'forbidden' || e.reason === 'not found' ||
            (e.info && e.info.isPlayable === false)) {
            this._setVideoTimer(() => this.playNextVideo(), 3000);
        }
    }
    _onVideoSessionFail(serverType, result) {
        const checkpoint = this._startupTrace?.fail();
        const server = serverType === 'dmc' ? 'dmc.nico' : serverType;
        window.console.error('Video session failed', serverType === 'dmc' ? 'dmc' : serverType === 'domand' ? 'domand' : 'other');
        this._recordDiagnostic({
            category: 'player', level: 'error', message: '動画の読み込みに失敗しました',
            videoId: this._watchId, source: 'videoSession',
            details: { ...checkpoint, reason: serverType ?? checkpoint?.reason }
        });
        this._setErrorMessage(`動画の読み込みに失敗しました(${server}) ${result && result.message || ''}`, this._watchId);
        this._state.setState({ isError: true, isLoading: false });
        if (this.isPlaylistEnable) {
            this._setVideoTimer(() => this.playNextVideo(), 3000);
        }
    }
    /**
     * Task 090（監査v2 ZW-021）: 再生開始（play() の Promise）の失敗の分け方。
     * DOMException は name（NotAllowedError・AbortError 等）で分ける。ZenzaHLS はセッション切れを
     * new DOMException('SessionClosedError')（message に入る）で返すので、message・name・独自の kind のどれでも分かるようにする。
     */
    static classifyPlayStartError(err) {
        const name = err && err.name;
        const kind = err && (err.kind || err.message);
        if (name === 'SessionClosedError' || kind === 'SessionClosedError') {
            return 'sessionClosed';
        }
        if (name === 'NotAllowedError') {
            return 'notAllowed'; // 自動再生のブロック
        }
        if (name === 'AbortError') {
            return 'aborted'; // 再生開始を待っている間に動画変更などで中断された等
        }
        return 'unknown';
    }
    _onVideoPlayStartFail(err) {
        window.console.error('Video play start failed');
        const type = NicoVideoPlayerDialog.classifyPlayStartError(err);
        const checkpoint = type === 'aborted' ? undefined : this._startupTrace?.fail(type === 'notAllowed' ? 'play-blocked' : 'startup-error', 'play');
        this._recordDiagnostic({
            category: 'player', level: type === 'aborted' || type === 'notAllowed' ? 'warning' : 'error',
            message: '動画の再生開始に失敗しました',
            videoId: this._watchId, source: 'playStart',
            details: { kind: type, errorName: err && err.name, ...checkpoint }
        });
        console.warn('Play request rejected', type);
        switch (type) {
            case 'sessionClosed':
                // TODO: DMCのセッション切れなら自動リロード
                // 以前は存在しない this._playserState を読んで、ここに来ると例外になっていた
                if (this._state.isError) {
                    break;
                }
                this._setErrorMessage('動画の再生開始に失敗しました', this._watchId);
                this._state.setVideoErrorOccurred();
                break;
            case 'aborted':
            case 'notAllowed':
            default:
                break;
        }
        // 失敗した再生開始は、種類によらず必ず知らせる（以前は DOMException 以外を黙って捨てていた）
        this.emit('loadVideoPlayStartFail', type);
        global.emitter.emitAsync('loadVideoPlayStartFail', type);
    }
    _onVideoFilterMatch() {
        this._startupTrace?.cancel();
        window.console.error('ng video', this._watchId);
        this._setErrorMessage('再生除外対象の動画または投稿者です');
        this._state.isError = true;
        this.emit('error');
        if (this.isPlaylistEnable) {
            this._setVideoTimer(() => this.playNextVideo(), 3000);
        }
    }
    _setErrorMessage(msg) {
        this._state.errorMessage = msg;
    }
    _onLoadedMetaData() {
        // Task 077c: 動画が変わったら自動レベル補正を測り直す
        ScreenFilter.resetAutoLevels();
        // YouTubeは動画指定時にパラメータで開始位置を渡すので不要
        if (this._state.isYouTube) {
            return;
        }
        // パラメータで開始秒数が指定されていたらそこにシーク
        let currentTime = this._videoWatchOptions.currentTime;
        if (currentTime > 0) {
            // Task1041: 終わりの位置（残り3秒以内）から始めると、すぐ終わって再生できないように見える。最初から再生する。
            const duration = this._nicoVideoPlayer?.duration;
            if (this._videoWatchOptions.eventType !== 'officialManual' && NicoVideoPlayerDialog.isNearPlaybackEnd(currentTime, duration) && Number(duration) > 6) {
                this.execCommand('notify', '保存されていた位置が動画の最後だったため、最初から再生します');
                return;
            }
            this.currentTime = currentTime;
        }
    }
    async _onVideoCanPlay() {
        if (!this._state.isLoading) {
            return;
        }
        this._markTiming('canPlay');
        this._diagOpenTiming();
        this._reportPrefetchTiming();
        const requestId = this._requestId;
        const watchId = this._watchId;
        const videoInfo = this._videoInfo;
        const watchOptions = this._videoWatchOptions;
        console.timeEnd('Video readiness notification');
        this._playerConfig.props.lastWatchId = this._watchId;
        WatchInfoCacheDb.putBestEffort(this._watchId, { watchCount: 1 });
        this._recordVideo('history', videoInfo);
        await this.promise('playlist-ready');
        // An older canPlay wait must not finish for a newly opened video.
        if (!this._state.isLoading || this._requestId !== requestId ||
            this._watchId !== watchId || this._videoInfo !== videoInfo ||
            this._videoWatchOptions !== watchOptions) {
            return;
        }
        // Task 090（ZW-017）: プレイリストを作れなかった時も、再生可能の処理は続ける
        if (this._playlist && this._videoWatchOptions.isPlaylistStartRequest) {
            let option = this._videoWatchOptions.mylistLoadOptions;
            let query = this._videoWatchOptions.query;
            // 通常時はプレイリストの置き換え、
            // 連続再生中はプレイリストに追加で読み込む
            option.append = this.isPlaying && this._playlist.isEnable;
            // //www.nicovideo.jp/watch/sm20353707 // プレイリスト開幕用動画
            console.log('playlist option:', option);
            option.limit = this._playerConfig.props['search.limit'];
            const owner = this._capturePlaylistLoadOwner();
            const isCurrent = () => this._isCurrentPlaylistLoadOwner(owner);
            const onFailure = () => {
                if (isCurrent()) {
                    window.console.warn('Initial playlist load failed');
                }
            };
            try {
                void owner.playlist.load(query.playlist, option, owner.videoInfo.msgInfo, isCurrent)
                    .catch(onFailure);
            }
            catch (_) {
                onFailure();
            }
            this._playlist.toggleEnable(true);
        }
        // チャンネル動画は、1本の動画がwatchId表記とvideoId表記で2本登録されてしまう。
        // そこでwatchId表記のほうを除去する
        // Task1139: 「再生した動画をプレイリストに入れる」がオフなら、プレイリストにある動画の時だけ再生中の印を付ける
        if (this._playlist && (this._playerConfig.props['playlist.addWatchedVideo'] !== false ||
            [this._videoInfo.watchId, this._videoInfo.contextWatchId].some((id) => id && this._playlist.findByWatchId(String(id))))) {
            this._playlist.insertCurrentVideo(this._videoInfo);
        }
        if (this._playlist && this._videoInfo.watchId !== this._videoInfo.videoId &&
            this._videoInfo.videoId.startsWith('so')) {
            this._playlist.removeItemByWatchId(this._videoInfo.watchId);
        }
        this._state.setVideoCanPlay();
        this.emitAsync('canPlay', this._watchId, this._videoInfo, this._videoWatchOptions);
        this.emitResolve('firstVideoCanPlay', this._watchId, this._videoInfo, this._videoWatchOptions);
        // プレイリストによって開かれた時は、自動再生設定に関係なく再生する
        if (this._videoWatchOptions.eventType === 'playlist' && this.isOpen) {
            this.play();
        }
    }
    /**
     * Task1135: 投稿者コメントの「＠ジャンプ sm…」を見つけたら、その時点でプレイリストへ入れる。
     * 以前は「再生できる状態になった瞬間」にだけ入れていたので、コメントの読み込みが映像より遅いと
     * 間に合わず、次に開いた別の動画のときに前の動画のジャンプ先が入っていた。
     * - 連続再生中: プレイリストの末尾に追加する（今の並びの途中に割り込まない）
     * - 連続再生していない時: 従来通り、今の動画の次に入れる
     * - すでにプレイリストにある動画・今の動画そのものは入れない（同じ動画をくり返し入れる無限ループ対策）
     */
    _onNicosJumpVideo(watchId) {
        const target = String(watchId || '');
        if (!target || !this._playlist || !this._playerConfig.props.enableNicosJumpVideo) {
            return;
        }
        const current = [this._watchId, this._videoInfo?.watchId, this._videoInfo?.videoId].filter(Boolean).map(String);
        if (current.includes(target) || this._playlist.findByWatchId(target)) {
            return;
        }
        if (this.isPlaylistEnable) {
            this.execCommand('notify', `@ジャンプ: ${target}`);
            this.execCommand('playlistAppend', target);
        }
        else {
            this.execCommand('notify', `@ジャンプ: ${target}`);
            this.execCommand('playlistInsert', target);
        }
    }
    _onVideoPlay() {
        this._state.setPlaying();
        MediaSessionApi.updatePositionStateByMedia(this);
        this.emit('play');
    }
    _onVideoPlaying() {
        this._state.setPlaying();
        this._syncPausedPrefetchTimer();
        this._hideNicoadEndScreen();
        this._diagFirstPlaying();
        this.emit('playing');
        this._updateNextPrefetch();
    }
    _onVideoSeeking() {
        this._playlistPrefetch?.interrupt?.('seeking');
        this._state.isSeeking = true;
        this.emit('seeking');
    }
    _onVideoSeeked() {
        this._state.isSeeking = false;
        // Short/high-rate loops may reach B again before the next timeupdate.
        // Preserve the real landing sample without trusting a bare seeked signal.
        // Dialog.currentTime retains its last positive display value at 0/NaN.
        // Read the actual media sample so 0s works and cached targets cannot fake ACK.
        this._view?.manualBookmarkDock?.acknowledgeLoopSeek?.(this._nicoVideoPlayer?.currentTime);
        MediaSessionApi.updatePositionStateByMedia(this);
        this.emit('seeked');
    }
    _onVideoPause() {
        if (this._playerConfig?.getValue('playlist.prefetchAhead.skipWhenPaused') !== false) {
            this._playlistPrefetch?.interrupt?.('not-playing');
        }
        this._syncPausedPrefetchTimer();
        this._state.setPausing();
        // Metadata may have been cleared by a failed replacement video request.
        // A late native pause must not dereference null or save an old watch ID.
        if (this._videoInfo?.contextWatchId) {
            this._savePlaybackPosition(this._videoInfo.contextWatchId, this.currentTime);
        }
        this.emit('pause');
    }
    _onVideoStalled() {
        this._playlistPrefetch?.interrupt?.('waiting');
        this._state.isStalled = true;
        this.emit('stalled');
    }
    _onVideoTimeUpdate() {
        this._state.isStalled = false;
        this._view?.manualBookmarkDock?.tick(this.currentTime, !this.isPlaying, !!this._state.isSeeking);
        this._updateNextPrefetch();
        // Task1140: 次の動画の案内と前後ボタン
        this._updateNextVideoNotice?.();
    }
    _onVideoProgress(range, currentTime) {
        this.emit('progress', range, currentTime);
    }
    async _onVideoError(e) {
        this._state.setVideoErrorOccurred();
        // Cached startup fragments may be stale/corrupt if HLS failed to decode.
        // Remove only this transient startup handoff; the ordinary retry remains intact.
        if (e?.type !== 'youtube') {
            try {
                global.debug?.playlistPrefetch?.bytes?.clear?.();
            }
            catch (_) { /* never block recovery */ }
        }
        if (e.type === 'youtube') {
            return this._onYouTubeVideoError(e);
        }
        if (!this._videoInfo) {
            this._setErrorMessage('動画の再生に失敗しました。');
            return;
        }
        const retry = (params) => {
            this._setVideoTimer(() => {
                if (!this.isOpen) {
                    return;
                }
                this.reload(params);
            }, 3000);
        };
        const requestId = this._requestId;
        const checkpoint = this._startupTrace?.failMedia(e?.target?.error);
        const sessionState = await this._videoSession.getState();
        if (this._requestId !== requestId) {
            return; // Task 090（ZW-012）: 待っている間に別の動画を開いた・閉じた
        }
        const { isDomand, isDmc, isDeleted, isAbnormallyClosed } = sessionState;
        const videoWatchOptions = this._videoWatchOptions;
        const code = (e && e.target && e.target.error && e.target.error.code) || 0;
        window.console.error('Video playback failed', Number.isInteger(code) && code >= 0 && code <= 4 ? code : 0);
        this._recordDiagnostic({
            category: 'player', level: 'error',
            message: '動画の再生に失敗しました',
            videoId: this._watchId, source: 'videoError',
            details: { ...checkpoint, errorCode: 'MEDIA_ERR_' + code,
                kind: isDmc ? 'dmc' : isDomand ? 'domand' : 'other' }
        });
        if (Date.now() - this._lastOpenAt > 3 * 60 * 1000 && isDeleted && !isAbnormallyClosed) {
            if (videoWatchOptions.reloadCount < 5) {
                retry();
            }
            else {
                this._setErrorMessage('動画のセッションが切断されました。');
            }
        }
        else if (isDomand && this._videoInfo.isDmcAvailable) {
            this._setErrorMessage('Domand動画の再生に失敗しました。DMC動画に接続します。');
            retry({ videoServerType: 'dmc' });
        }
        else if (isDmc && this._videoInfo.isDomandAvailable) {
            this._setErrorMessage('DMC動画の再生に失敗しました。Domand動画に接続します。');
            retry({ videoServerType: 'domand' });
        }
        else {
            this._setErrorMessage('動画の再生に失敗しました。');
        }
        this.emit('error', e, code);
    }
    _onYouTubeVideoError(e) {
        window.console.error('YouTube playback failed');
        this._recordDiagnostic({
            category: 'player', level: 'error',
            message: e && e.description || 'YouTube動画の再生に失敗しました',
            videoId: this._watchId, source: 'youtube',
            details: { reason: e && e.reason }
        });
        this._setErrorMessage(e.description);
        this.emit('error', e);
        if (e.fallback) {
            this._setVideoTimer(() => this.reload({ isAutoZenTubeDisabled: true }), 3000); // Task 090（ZW-016）
        }
    }
    _onVideoAbort() {
        this.emit('abort');
    }
    _onVideoAspectRatioFix(ratio) {
        this.emit('aspectRatioFix', ratio);
    }
    _onVideoEnded() {
        // No current metadata: this ended event belongs to an invalidated source.
        if (!this._videoInfo)
            return;
        if (this._view?.manualBookmarkDock?.repeatAtEnd()) {
            this.play();
            return;
        }
        // ループ再生中は飛んでこない
        this.emitAsync('ended');
        this._state.setVideoEnded();
        if (this._playerConfig?.getValue('resume.clearOnComplete') !== false) {
            this._saveFinalPlaybackPosition(this._videoInfo.contextWatchId, 0);
            this._clearCompletedAutoResume();
        }
        if (this.isPlaylistEnable && this._playlist.hasNext) {
            this.playNextVideo({ eventType: 'playlist' });
            return;
        }
        else if (this._playlist) {
            this._playlist.toggleEnable(false);
        }
        const isAutoCloseFullScreen = this._videoWatchOptions.hasKey('autoCloseFullScreen') ?
            this._videoWatchOptions.isAutoCloseFullScreen :
            this._playerConfig.getValue('autoCloseFullScreen');
        if (Fullscreen.now() && isAutoCloseFullScreen) {
            Fullscreen.cancel();
        }
        global.emitter.emitAsync('videoEnded');
        // Task1038: リピートも連続再生もせず止まったときは、公式と同じくニコニ広告された動画を並べる。
        void this._showNicoadEndScreen();
    }
    /**
     * Task1038: 動画の最後に「ニコニ広告」された動画（公式の視聴ページと同じ最大10件）を表示する。
     * API: GET api.nicoad.nicovideo.jp/v1/nicoad?frameId=12&limit=10&tags=…&excludeVideoIds=…（公式の視聴ページの通信を参照）。
     * 宣伝した人（提供）と宣伝ポイント（activePoint）も出す。クリックは公式の計測URLを通さず、ZenzaWatch で開く。
     */
    static nicoadEndItems(body, isNg = () => false) {
        const list = Array.isArray(body?.data?.nicoads) ? body.data.nicoads : [];
        return list.filter((ad) => ad && typeof ad.contentId === 'string' && /^(?:sm|nm|so|ss)\d+$/.test(ad.contentId) &&
            ad.contentType !== 'live' && !isNg(ad)).slice(0, 10).map((ad) => ({
            id: ad.contentId,
            title: typeof ad.title === 'string' ? ad.title : ad.contentId,
            thumbnail: typeof ad.thumbnailUrl === 'string' && /^https:\/\//.test(ad.thumbnailUrl) ? ad.thumbnailUrl : '',
            supporter: typeof ad.userName === 'string' && ad.userName ? ad.userName : 'ゲスト',
            point: Number.isFinite(Number(ad.activePoint)) ? Number(ad.activePoint) : Number(ad.totalPoint) || 0,
            decoration: ['gold', 'silver', 'bronze'].includes(ad.decoration) ? ad.decoration : '',
            mask: ad.mustMask === true
        }));
    }
    static ensureNicoadEndStyle() {
        if (document.getElementById('zenzaNicoadEndStyle')) {
            return;
        }
        const style = document.createElement('style');
        style.id = 'zenzaNicoadEndStyle';
        style.textContent = `
      .zenzaNicoadEnd { position:absolute; inset:0; z-index:200; display:flex; flex-direction:column; gap:1.5%;
        padding:2% 2.5%; box-sizing:border-box; background:rgba(0,0,0,.82); color:#fff; overflow:auto;
        font-family:YuGothic,"Hiragino Kaku Gothic ProN",Meiryo,sans-serif; container-type:inline-size; }
      .zenzaNicoadEnd-header { display:flex; align-items:center; justify-content:space-between; font-weight:bold;
        font-size:clamp(12px,2.2cqw,22px); }
      .zenzaNicoadEnd-close { background:none; border:0; color:#fff; font-size:1.4em; cursor:pointer; line-height:1; }
      .zenzaNicoadEnd-list { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:2cqw 1.6cqw; }
      .zenzaNicoadEnd-item { all:unset; cursor:pointer; display:flex; flex-direction:column; gap:.3em; min-width:0;
        font-size:clamp(10px,1.35cqw,15px); }
      .zenzaNicoadEnd-item:focus-visible { outline:2px solid #fcd842; outline-offset:2px; }
      .zenzaNicoadEnd-thumb { position:relative; aspect-ratio:16/9; background:#222 center/cover no-repeat; border-radius:4px; overflow:hidden; }
      .zenzaNicoadEnd-thumb.is-mask { filter:blur(10px) brightness(.7); }
      .zenzaNicoadEnd-item.is-gold .zenzaNicoadEnd-thumb { box-shadow:0 0 0 3px #e8c13a; }
      .zenzaNicoadEnd-item.is-silver .zenzaNicoadEnd-thumb { box-shadow:0 0 0 3px #c9ccd1; }
      .zenzaNicoadEnd-item.is-bronze .zenzaNicoadEnd-thumb { box-shadow:0 0 0 3px #c58a54; }
      /* Task1167: 左上の印をニコニコの広告枠と同じ折れたリボン（関連動画の Task 054 と同じSVG）にした。
         以前は 📣 の絵文字を四角に入れていた。Task1045 のとおり、装飾の色（金・銀・銅）に合わせる */
      .zenzaNicoadEnd-thumb::before { content:""; position:absolute; left:0; top:0; width:clamp(22px, 24%, 52px); aspect-ratio:1;
        background:url("data:image/svg+xml,%3csvg%20width='50'%20height='50'%20viewBox='0%200%2050%2050'%20fill='none'%20xmlns='http://www.w3.org/2000/svg'%3e%3cpath%20fill-rule='evenodd'%20clip-rule='evenodd'%20d='M48.9979%200H3.00073H1.00024C0.448108%200%200%200.448108%200%201.00024V3.00073V48.9979C0%2049.8911%201.08126%2050.3362%201.71041%2049.702L3.7109%2047.6855C3.89694%2047.4975%204.00097%2047.2444%204.00097%2046.9814V40.0097L40.0097%204.00097H46.9814C47.2454%204.00097%2047.4985%203.89694%2047.6855%203.7109L49.702%201.71041C50.3362%201.08126%2049.8911%200%2048.9979%200Z'%20fill='%23FFD700'/%3e%3cg%20clip-path='url(%23clip0_597_346)'%3e%3cpath%20fill-rule='evenodd'%20clip-rule='evenodd'%20d='M10.6963%205.59039C11.2495%205.04209%2012.4718%205.27496%2013.9554%206.08324L13.7742%207.09236C13.0017%206.72641%2012.4028%206.64263%2012.1231%206.92109C11.4725%207.57042%2012.7897%209.93858%2015.0717%2012.2119C17.3524%2014.4839%2019.7293%2015.8011%2020.3811%2015.1505C20.662%2014.8794%2020.5758%2014.2745%2020.2086%2013.5044L21.2141%2013.3245C22.0261%2014.8055%2022.2602%2016.0204%2021.7106%2016.5699C21.5862%2016.687%2021.4321%2016.7695%2021.2658%2016.8102L21.267%2016.8127L9.91263%2019.8486L9.34337%2021.9679C9.32858%2022.032%209.29654%2022.0911%209.24972%2022.1392C8.86405%2022.515%207.63435%2021.9051%206.4909%2020.7641C5.34745%2019.6219%204.7326%2018.3935%205.11211%2018.014C5.16016%2017.9684%205.21931%2017.9364%205.28461%2017.9216L7.4101%2017.3536L10.4499%206.03395C10.4917%205.86638%2010.5768%205.7136%2010.6963%205.59039ZM21.558%2010.6172C21.8389%2010.5421%2022.1272%2010.7084%2022.2024%2010.9881L22.2319%2011.099C22.3071%2011.3787%2022.1408%2011.6658%2021.8598%2011.7409L18.1757%2012.7254C17.8947%2012.8006%2017.6076%2012.6342%2017.5312%2012.3546L17.5017%2012.2437C17.4265%2011.964%2017.5928%2011.6769%2017.8738%2011.6017L21.558%2010.6172ZM19.2388%207.22949C19.4445%207.02496%2019.7772%207.02496%2019.983%207.22949L20.0643%207.31205C20.2701%207.51658%2020.2701%207.84802%2020.0643%208.05256L16.9556%2011.1526C16.7498%2011.3571%2016.4171%2011.3571%2016.2113%2011.1526L16.13%2011.0713C15.9242%2010.8655%2015.9242%2010.5341%2016.13%2010.3295L19.2388%207.22949ZM16.0671%205.00177L16.1607%205.01806L16.2728%205.04763C16.5538%205.12279%2016.7201%205.41111%2016.6449%205.6908L15.6567%209.36256C15.5828%209.64226%2015.2932%209.80859%2015.0135%209.73343L14.9014%209.70386C14.6205%209.6287%2014.4541%209.34162%2014.5293%209.06192L15.5175%205.38893C15.5927%205.10924%2015.8798%204.9429%2016.1607%205.01806L16.0671%205.00177Z'%20fill='%23DCA000'/%3e%3c/g%3e%3cdefs%3e%3cclipPath%20id='clip0_597_346'%3e%3crect%20width='18'%20height='18'%20fill='white'%20transform='translate(5%205)'/%3e%3c/clipPath%3e%3c/defs%3e%3c/svg%3e") no-repeat left top / contain; pointer-events:none; z-index:1; }
      .zenzaNicoadEnd-item.is-silver .zenzaNicoadEnd-thumb::before { background-image:url("data:image/svg+xml,%3csvg%20width='50'%20height='50'%20viewBox='0%200%2050%2050'%20fill='none'%20xmlns='http://www.w3.org/2000/svg'%3e%3cpath%20fill-rule='evenodd'%20clip-rule='evenodd'%20d='M48.9979%200H3.00073H1.00024C0.448108%200%200%200.448108%200%201.00024V3.00073V48.9979C0%2049.8911%201.08126%2050.3362%201.71041%2049.702L3.7109%2047.6855C3.89694%2047.4975%204.00097%2047.2444%204.00097%2046.9814V40.0097L40.0097%204.00097H46.9814C47.2454%204.00097%2047.4985%203.89694%2047.6855%203.7109L49.702%201.71041C50.3362%201.08126%2049.8911%200%2048.9979%200Z'%20fill='%23BEC8C8'/%3e%3cg%20clip-path='url(%23clip0_597_345)'%3e%3cpath%20fill-rule='evenodd'%20clip-rule='evenodd'%20d='M10.6963%205.59039C11.2495%205.04209%2012.4718%205.27496%2013.9554%206.08324L13.7742%207.09236C13.0017%206.72641%2012.4028%206.64263%2012.1231%206.92109C11.4725%207.57042%2012.7897%209.93858%2015.0717%2012.2119C17.3524%2014.4839%2019.7293%2015.8011%2020.3811%2015.1505C20.662%2014.8794%2020.5758%2014.2745%2020.2086%2013.5044L21.2141%2013.3245C22.0261%2014.8055%2022.2602%2016.0204%2021.7106%2016.5699C21.5862%2016.687%2021.4321%2016.7695%2021.2658%2016.8102L21.267%2016.8127L9.91263%2019.8486L9.34337%2021.9679C9.32858%2022.032%209.29654%2022.0911%209.24972%2022.1392C8.86405%2022.515%207.63435%2021.9051%206.4909%2020.7641C5.34745%2019.6219%204.7326%2018.3935%205.11211%2018.014C5.16016%2017.9684%205.21931%2017.9364%205.28461%2017.9216L7.4101%2017.3536L10.4499%206.03395C10.4917%205.86638%2010.5768%205.7136%2010.6963%205.59039ZM21.558%2010.6172C21.8389%2010.5421%2022.1272%2010.7084%2022.2024%2010.9881L22.2319%2011.099C22.3071%2011.3787%2022.1408%2011.6658%2021.8598%2011.7409L18.1757%2012.7254C17.8947%2012.8006%2017.6076%2012.6342%2017.5312%2012.3546L17.5017%2012.2437C17.4265%2011.964%2017.5928%2011.6769%2017.8738%2011.6017L21.558%2010.6172ZM19.2388%207.22949C19.4445%207.02496%2019.7772%207.02496%2019.983%207.22949L20.0643%207.31205C20.2701%207.51658%2020.2701%207.84802%2020.0643%208.05256L16.9556%2011.1526C16.7498%2011.3571%2016.4171%2011.3571%2016.2113%2011.1526L16.13%2011.0713C15.9242%2010.8655%2015.9242%2010.5341%2016.13%2010.3295L19.2388%207.22949ZM16.0671%205.00177L16.1607%205.01806L16.2728%205.04763C16.5538%205.12279%2016.7201%205.41111%2016.6449%205.6908L15.6567%209.36256C15.5828%209.64226%2015.2932%209.80859%2015.0135%209.73343L14.9014%209.70386C14.6205%209.6287%2014.4541%209.34162%2014.5293%209.06192L15.5175%205.38893C15.5927%205.10924%2015.8798%204.9429%2016.1607%205.01806L16.0671%205.00177Z'%20fill='%23889C9C'/%3e%3c/g%3e%3cdefs%3e%3cclipPath%20id='clip0_597_345'%3e%3crect%20width='18'%20height='18'%20fill='white'%20transform='translate(5%205)'/%3e%3c/clipPath%3e%3c/defs%3e%3c/svg%3e"); }
      .zenzaNicoadEnd-item.is-bronze .zenzaNicoadEnd-thumb::before { background-image:url("data:image/svg+xml,%3csvg%20width='50'%20height='50'%20viewBox='0%200%2050%2050'%20fill='none'%20xmlns='http://www.w3.org/2000/svg'%3e%3cpath%20fill-rule='evenodd'%20clip-rule='evenodd'%20d='M48.9979%200H3.00073H1.00024C0.448108%200%200%200.448108%200%201.00024V3.00073V48.9979C0%2049.8911%201.08126%2050.3362%201.71041%2049.702L3.7109%2047.6855C3.89694%2047.4975%204.00097%2047.2444%204.00097%2046.9814V40.0097L40.0097%204.00097H46.9814C47.2454%204.00097%2047.4985%203.89694%2047.6855%203.7109L49.702%201.71041C50.3362%201.08126%2049.8911%200%2048.9979%200Z'%20fill='%23D9A06A'/%3e%3cg%20clip-path='url(%23clip0_bronze)'%3e%3cpath%20fill-rule='evenodd'%20clip-rule='evenodd'%20d='M10.6963%205.59039C11.2495%205.04209%2012.4718%205.27496%2013.9554%206.08324L13.7742%207.09236C13.0017%206.72641%2012.4028%206.64263%2012.1231%206.92109C11.4725%207.57042%2012.7897%209.93858%2015.0717%2012.2119C17.3524%2014.4839%2019.7293%2015.8011%2020.3811%2015.1505C20.662%2014.8794%2020.5758%2014.2745%2020.2086%2013.5044L21.2141%2013.3245C22.0261%2014.8055%2022.2602%2016.0204%2021.7106%2016.5699C21.5862%2016.687%2021.4321%2016.7695%2021.2658%2016.8102L21.267%2016.8127L9.91263%2019.8486L9.34337%2021.9679C9.32858%2022.032%209.29654%2022.0911%209.24972%2022.1392C8.86405%2022.515%207.63435%2021.9051%206.4909%2020.7641C5.34745%2019.6219%204.7326%2018.3935%205.11211%2018.014C5.16016%2017.9684%205.21931%2017.9364%205.28461%2017.9216L7.4101%2017.3536L10.4499%206.03395C10.4917%205.86638%2010.5768%205.7136%2010.6963%205.59039ZM21.558%2010.6172C21.8389%2010.5421%2022.1272%2010.7084%2022.2024%2010.9881L22.2319%2011.099C22.3071%2011.3787%2022.1408%2011.6658%2021.8598%2011.7409L18.1757%2012.7254C17.8947%2012.8006%2017.6076%2012.6342%2017.5312%2012.3546L17.5017%2012.2437C17.4265%2011.964%2017.5928%2011.6769%2017.8738%2011.6017L21.558%2010.6172ZM19.2388%207.22949C19.4445%207.02496%2019.7772%207.02496%2019.983%207.22949L20.0643%207.31205C20.2701%207.51658%2020.2701%207.84802%2020.0643%208.05256L16.9556%2011.1526C16.7498%2011.3571%2016.4171%2011.3571%2016.2113%2011.1526L16.13%2011.0713C15.9242%2010.8655%2015.9242%2010.5341%2016.13%2010.3295L19.2388%207.22949ZM16.0671%205.00177L16.1607%205.01806L16.2728%205.04763C16.5538%205.12279%2016.7201%205.41111%2016.6449%205.6908L15.6567%209.36256C15.5828%209.64226%2015.2932%209.80859%2015.0135%209.73343L14.9014%209.70386C14.6205%209.6287%2014.4541%209.34162%2014.5293%209.06192L15.5175%205.38893C15.5927%205.10924%2015.8798%204.9429%2016.1607%205.01806L16.0671%205.00177Z'%20fill='%238A5A2E'/%3e%3c/g%3e%3cdefs%3e%3cclipPath%20id='clip0_bronze'%3e%3crect%20width='18'%20height='18'%20fill='white'%20transform='translate(5%205)'/%3e%3c/clipPath%3e%3c/defs%3e%3c/svg%3e"); }
      /* Task1167: マイリストポケットの動画情報（？）・あとで見る・プレイリストに追加（関連動画と同じボタン） */
      .zenzaNicoadEnd-thumbBox { position:relative; }
      .zenzaNicoadEnd-actions { position:absolute; left:4px; bottom:4px; z-index:2; display:flex; gap:4px; opacity:0; transition:opacity .15s; }
      .zenzaNicoadEnd-item:hover .zenzaNicoadEnd-actions, .zenzaNicoadEnd-item:focus-within .zenzaNicoadEnd-actions { opacity:1; }
      .zenzaNicoadEnd-action { display:inline-flex; align-items:center; justify-content:center; min-width:clamp(22px, 2.4em, 32px);
        height:clamp(20px, 2.1em, 28px); padding:0 4px; box-sizing:border-box; background:rgba(40,40,40,.88); color:#fff;
        border:1px solid #888; border-radius:3px; font-weight:bold; cursor:pointer; line-height:1; }
      .zenzaNicoadEnd-action:hover { border-color:#fcd842; background:rgba(70,70,70,.95); }
      .zenzaNicoadEnd-action[hidden] { display:none; }
      .zenzaNicoadEnd-item:hover .zenzaNicoadEnd-title { text-decoration:underline; }
      .zenzaNicoadEnd-title { font-weight:bold; line-height:1.3; display:-webkit-box; -webkit-box-orient:vertical;
        -webkit-line-clamp:2; overflow:hidden; overflow-wrap:anywhere; }
      .zenzaNicoadEnd-by { color:#f0b400; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .zenzaNicoadEnd-pt { color:#f0b400; }
      .zenzaNicoadEnd-pt::before { content:"📣 "; }
      /* Task1145: 動画の上・コメントより上（.commentLayerFrame は z-index:101）。位置と大きさは動画に合わせて JS で入れる */
      .zenzaVideoOverlay { position:absolute; z-index:102; pointer-events:none; overflow:hidden; container-type:size; }
      .zenzaVideoOverlay:empty { display:none; }
      .zenzaVideoOverlay > * { pointer-events:auto; }
      /* Task1140: 次の動画の案内（右下・下に減っていく帯） */
      .zenzaNextNotice { position:absolute; right:12px; bottom:12px; width:min(300px, 46cqw); box-sizing:border-box;
        background:rgba(20,20,20,.88); border:1px solid #555; border-radius:6px; color:#eee; overflow:hidden;
        font-family:YuGothic,"Hiragino Kaku Gothic ProN",Meiryo,sans-serif; font-size:12px; line-height:1.35; cursor:pointer;
        animation:zenzaNextNoticeIn .25s ease-out; }
      .zenzaNextNotice:hover { border-color:#aaa; background:rgba(30,30,30,.94); }
      .zenzaNextNotice:focus-visible { outline:2px solid #fcd842; outline-offset:2px; }
      /* 提供画面の「スキップ」（右下）と重ならない高さ */
      .zenzaNextNotice.is-credit { bottom:calc(3% + max(12px, 2.4cqh) * 2.6 + 12px); }
      body.is-fullscreen .zenzaNextNotice:not(.is-credit) { bottom:24px; }
      .zenzaNextNotice-body { display:flex; gap:8px; padding:8px 26px 10px 8px; }
      .zenzaNextNotice-thumb { flex:none; width:96px; aspect-ratio:16/9; border-radius:4px; background:#333 center/cover no-repeat; }
      .zenzaNextNotice-text { min-width:0; }
      .zenzaNextNotice-label { color:#aaa; font-size:11px; }
      .zenzaNextNotice-title { font-weight:bold; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2;
        overflow:hidden; overflow-wrap:anywhere; }
      .zenzaNextNotice-bar { height:3px; background:#444; }
      .zenzaNextNotice-barFill { height:100%; width:100%; background:#fff; transition:width .25s linear; }
      .zenzaNextNotice-close { position:absolute; top:4px; right:4px; width:20px; height:20px; padding:0; border:0;
        background:none; color:#bbb; font-size:13px; line-height:20px; cursor:pointer; border-radius:3px; }
      .zenzaNextNotice-close:hover { color:#fff; background:rgba(255,255,255,.15); }
      @keyframes zenzaNextNoticeIn { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:none; } }
      @media (prefers-reduced-motion: reduce) { .zenzaNextNotice { animation:none; } .zenzaNextNotice-barFill { transition:none; } }
    `;
        (document.head || document.documentElement).append(style);
    }
    _onVolumeChange(vol, mute) {
        this.emit('volumeChange', vol, mute);
    }
    _onVolumeChangeEnd(vol, mute) {
        this.emit('volumeChangeEnd', vol, mute);
    }
    /** Task1041: 残り3秒以内（または終わりを越えた位置）なら「最後まで見た」とみなす */
    static isNearPlaybackEnd(seconds, duration) {
        const t = Number(seconds), d = Number(duration);
        return Number.isFinite(t) && Number.isFinite(d) && d > 0 && t >= d - 3;
    }
    close() {
        this._startupTrace?.cancel();
        if (this._nicoVideoPlayer)
            this._nicoVideoPlayer.onStartupSource = undefined;
        this._hideNicoadEndScreen();
        this._view?.manualBookmarkDock?.deactivate();
        this._keyEmitter?.releaseTemporaryPlaybackRate?.();
        if (this.isPlaying) {
            // Keep the resume API's context ID while preserving legacy fallback.
            const contextWatchId = this._videoInfo?.contextWatchId || this._watchId;
            this._saveFinalPlaybackPosition(contextWatchId, this.currentTime);
        }
        // A completed video must not be recreated in local resume history by close().
        WatchInfoCacheDb.putBestEffort(this._watchId, { currentTime: (this._state.isEnded || this._isAutoResumeSaveSuppressed()) ?
                0 : this.currentTime });
        if (Fullscreen.now()) {
            Fullscreen.cancel();
        }
        this.pause();
        this.hide();
        this._cancelCommentLoad();
        this._disposeEarlyPlayback();
        this._abortCommonsTreeJob(); // Task197
        this._playlistPrefetch?.reset();
        if (this._prefetchPausedTimer) {
            window.clearInterval(this._prefetchPausedTimer);
            this._prefetchPausedTimer = 0;
        }
        this._updatePrefetchMarks();
        if (this._prefetchPending?.prepared && !this._prefetchPending.prepared.adopted) {
            this._prefetchPending.prepared.dispose();
        }
        this._prefetchPending = null;
        this._requestId = null; // Task 090（ZW-012）: 閉じた後に、読み込み中だった動画の結果を使わない
        this._clearVideoTimers(); // Task 090（ZW-016）
        this._refresh();
        this.emit('close');
        global.emitter.emitAsync('DialogPlayerClose');
    }
    _refresh() {
        if (this._nicoVideoPlayer) {
            this._nicoVideoPlayer.close();
        }
        if (this._videoSession) {
            this._videoSession.close();
        }
    }
    async _initializePlaylist() {
        if (this._playlist) {
            return;
        }
        const $container = this._view.appendTab('playlist', 'プレイリスト');
        this._playlist = new PlayList({
            loader: ThumbInfoLoader,
            container: $container[0],
            loop: this._playerConfig.props.playlistLoop,
            retentionLimit: this._playerConfig.props['playlist.maxItems'],
            enableAdDecoration: this._playerConfig.props.enableAdDecoration,
            debugCheckAdDecoration: this._playerConfig.props.debugCheckAdDecoration
        });
        if (typeof this._playerConfig.onkey === 'function') {
            this._playerConfig.onkey('playlist.maxItems', () => {
                this._playlist?.setRetentionLimit(this._playerConfig.props['playlist.maxItems']);
            });
        }
        this._playlist.on('command', this._onCommand.bind(this));
        this._playlist.on('update', _.debounce(this._onPlaylistStatusUpdate.bind(this), 100));
        // Task1140: プレイリストが変わったら前後ボタン（グレー・乗せた時の動画）を見直す
        this._playlist.on('update', _.debounce(() => this._updatePlaylistNeighbourButtons?.(), 150));
        // Task 090（ZW-017）: 保存しておいたプレイリストが壊れていても、プレイリストの準備（と動画を開くこと）は止めない
        try {
            if (PlayListSession.isExist()) {
                this._playlist.restoreFromSession();
            }
        }
        catch (err) {
            window.console.warn('playlist restore fail', err);
        }
        // Task1141: 別タブとの共有。開いた時に設定がオンなら、共有中のプレイリストで上書きする。
        // このタブで設定を変えた時はすぐに始める／やめる（ほかの開いているタブは再読み込みするまでそのまま）。
        try {
            this._playlist.setShareMode(this._playerConfig.props['playlist.shareAcrossTabs'], { adoptShared: true });
            if (typeof this._playerConfig.onkey === 'function') {
                this._playerConfig.onkey('playlist.shareAcrossTabs', (value) => this._playlist?.setShareMode(value));
            }
        }
        catch (err) {
            window.console.warn('playlist share fail', err);
        }
        this.emitResolve('playlist-ready');
    }
    _initializeCommentPanel() {
        if (this._commentPanel) {
            return;
        }
        const $container = this._view.appendTab('comment', 'コメント');
        this._commentPanel = new CommentPanel({
            player: this,
            $container: $container,
            autoScroll: this._playerConfig.props.enableCommentPanelAutoScroll,
            language: this._playerConfig.props.commentLanguage
        });
        this._commentPanel.on('command', this._onCommand.bind(this));
        this._commentPanel.on('deleteChat', (e, chat) => {
            this.removeChat(chat)
                .then(() => e.resolve(), (err) => e.reject(err));
        });
        this._commentPanel.on('update', _.debounce(this._onCommentPanelStatusUpdate.bind(this), 100));
        // Task 063: タブ生成直後、現在の設定値をすぐに反映する(_onPlayerConfigUpdate
        // は値が「変わった」時にしか呼ばれないため、初期状態はここで別途適用する)。
        this._applyCommentPanelVisibility(this._playerConfig.props.enableCommentPanel);
        this.emitResolve('commentpanel-ready');
    }
    get isPlaylistEnable() {
        return this._playlist && this._playlist.isEnable;
    }
    playNextVideo(options) {
        if (!this._playlist || !this.isOpen) {
            return;
        }
        let opt = this._videoWatchOptions.createForVideoChange(options);
        let nextId = this._playlist.selectNext();
        if (nextId) {
            this.open(nextId, opt);
        }
    }
    playPreviousVideo(options) {
        if (!this._playlist || !this.isOpen) {
            return;
        }
        let opt = this._videoWatchOptions.createForVideoChange(options);
        let prevId = this._playlist.selectPrevious();
        if (prevId) {
            this.open(prevId, opt);
        }
    }
    play() {
        if (!this._state.isError && this._nicoVideoPlayer) {
            this._nicoVideoPlayer.play().catch((e) => {
                this._onVideoPlayStartFail(e);
            });
        }
    }
    pause() {
        if (!this._state.isError && this._nicoVideoPlayer) {
            this._nicoVideoPlayer.pause();
            this._state.setPausing();
        }
    }
    get isPlaying() {
        return this._state.isPlaying;
    }
    get paused() {
        return this._nicoVideoPlayer ? this._nicoVideoPlayer.paused : true;
    }
    togglePlay() {
        if (!this._state.isError && this._nicoVideoPlayer) {
            if (this.isPlaying) {
                this.pause();
                return;
            }
            this._nicoVideoPlayer.togglePlay().catch((e) => {
                this._onVideoPlayStartFail(e);
            });
        }
    }
    /**
     * Task1168: 「画」メニューの「音の大きさ」用。測った大きさ・自動でそろえた量・手で上げた量・上げられるか。
     */
    audioAdjustStatus() {
        const d = AudioAdjuster.describe ? AudioAdjuster.describe() : { context: {}, gain: 1, parts: {} };
        const toDb = (g) => (typeof g === 'number' && g > 0 ? 20 * Math.log10(g) : 0);
        const boost = this._nicoVideoPlayer?.audioBoostState || { active: false, reason: '' };
        return {
            integratedLoudness: d.context?.integratedLoudness ?? null,
            loudness: d.context?.loudness ?? null,
            autoDb: 'loudnessNormalize' in d.parts ? toDb(d.parts.loudnessNormalize) : null,
            manual: d.parts.manualBoost ?? 1,
            gain: d.gain,
            wantsBoost: d.gain > 1.0001,
            boostActive: !!boost.active,
            boostReason: boost.reason || ''
        };
    }
    set volume(v) {
        if (this._nicoVideoPlayer) {
            this._nicoVideoPlayer.volume = v;
        }
    }
    get volume() {
        return this._playerConfig.props.volume;
    }
    get duration() {
        if (!this._videoInfo) {
            return 0;
        }
        return this._videoInfo.duration;
    }
    get bufferedRange() { return this._nicoVideoPlayer.bufferedRange; }
    get nonFilteredChatList() { return this._nicoVideoPlayer.nonFilteredChatList; }
    get chatList() { return this._nicoVideoPlayer.chatList; }
    get playingStatus() {
        if (!this._nicoVideoPlayer || !this._nicoVideoPlayer.isPlaying) {
            return {};
        }
        const session = {
            playing: true,
            watchId: this._watchId,
            url: location.href,
            currentTime: this._nicoVideoPlayer.currentTime
        };
        const options = this._videoWatchOptions.createForSession();
        Object.keys(options).forEach(key => {
            session[key] = session.hasOwnProperty(key) ? session[key] : options[key];
        });
        return session;
    }
    get watchId() {
        return this._watchId;
    }
    get currentTab() {
        return this._state.currentTab;
    }
    getId() { return this.id; }
    getDuration() { return this.duration; }
    getBufferedRange() { return this.bufferedRange; }
    getNonFilteredChatList() { return this.nonFilteredChatList; }
    getChatList() { return this.chatList; }
    getPlayingStatus() { return this.playingStatus; }
    getMymemory() {
        return this._nicoVideoPlayer.getMymemory();
    }
}
for (const role of [NicoVideoPlayerDialogPrefetch, NicoVideoPlayerDialogPlaylistSources, NicoVideoPlayerDialogComments, NicoVideoPlayerDialogResume, NicoVideoPlayerDialogUserActions, NicoVideoPlayerDialogNotifications, NicoVideoPlayerDialogNicoadEnd, NicoVideoPlayerDialogCommands]) {
    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(role))) {
        Object.defineProperty(NicoVideoPlayerDialog.prototype, key, { ...descriptor, enumerable: false });
    }
}
//===END===
export {
  PlayerConfig,
  VideoWatchOptions,
  PlayerState,
  NicoVideoPlayerDialog
};
