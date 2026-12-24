import {RecordsBackup} from '../packages/zenza/src/records/RecordsBackup';
import {LikesOlderPanel} from '../packages/zenza/src/records/LikesOlderPanel';
import {RecordsSync} from '../packages/zenza/src/records/RecordsSync';
import {RecordsPanel} from '../packages/zenza/src/records/RecordsPanel';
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
import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';

// GENERATED FROM tools/typescript-stage1/nico-src/NicoVideoPlayerDialogNotifications.ts (Task1060). Edit the .ts and run npm run nico:sync.
//===BEGIN===
/** 通知と通知履歴パネル。 */
const NicoVideoPlayerDialogNotifications = {
    _recordDiagnostic(entry) {
        try {
            if (typeof NotificationJournal !== 'undefined') {
                NotificationJournal.record(entry);
            }
        }
        catch (_) { /* diagnostics must never interrupt player operations */ }
    },
    _toggleNotificationHistory() {
        if (!this._state.isOpen || typeof NotificationHistoryPanel === 'undefined') {
            return;
        }
        const container = this._$playerContainer && this._$playerContainer[0];
        const button = container && container.querySelector('.notificationHistorySwitch');
        if (!button) {
            return;
        }
        if (!this._notificationHistoryDock) {
            this._notificationHistoryDock = NotificationHistoryPanel.mountDock({ container, button });
        }
        this._notificationHistoryDock.toggle();
    },
    _closeNotificationHistory() {
        this._notificationHistoryDock?.dispose();
        this._notificationHistoryDock = null;
        this._recordsDock?.dispose();
        this._recordsDock = null;
    },
    /** いいね・ニコられた・あとで見る・視聴履歴の記録（Task1187）。枠は通知履歴と共有する。 */
    _toggleRecords() {
        if (!this._state.isOpen) {
            return;
        }
        const container = this._$playerContainer && this._$playerContainer[0];
        const button = container && container.querySelector('.recordsSwitch');
        const service = RecordsSync.shared();
        if (!button) {
            return;
        }
        if (!service) {
            this.execCommand('alert', '記録はニコニコ動画（www.nicovideo.jp）のページで使えます');
            return;
        }
        if (!this._recordsDock) {
            this._recordsDock = NotificationHistoryPanel.mountDock({ container, button, view: RecordsPanel.createView({
                    service,
                    getValue: key => this._playerConfig.getValue(key),
                    setValue: (key, value) => this._playerConfig.setValue(key, value),
                    openVideo: (videoId, time) => {
                        if (videoId === this._watchId) {
                            if (time !== undefined) {
                                this.execCommand('seekTo', time);
                            }
                            return;
                        }
                        void this.open(videoId, { openNow: true, ...(time === undefined ? {} : { currentTime: time }) });
                    },
                    loadResume: async () => new Map((await WatchInfoCacheDb.listSavedPoints())
                        .filter(point => !!point.automaticTime).map(point => [point.watchId, point.automaticTime])),
                    mountLikesOlder: (host, buttonHost) => LikesOlderPanel.mount(host, { service, buttonHost,
                        getValue: key => this._playerConfig.getValue(key),
                        notify: message => this.execCommand('notify', message) }),
                    backup: RecordsBackup.create({ service, points: RecordsBackup.createPoints(() => {
                            // 再生中の動画の「ここまで見た」も、消した状態にそろえる
                            const info = this._videoInfo;
                            if (!info) {
                                return;
                            }
                            info._cacheData = { ...(info._cacheData || {}), resume: [], resumeOverride: null,
                                resumeClearedAt: Date.now(), resumeClearReason: 'deleted' };
                            this._view?.videoControlBar?.refreshAutoResumePointers?.(info);
                        }) }),
                    sendToPlaylist: (mode, videos) => this._sendVideosToPlaylist(mode, videos),
                    close: () => this._recordsDock?.close(false),
                    notify: message => this.execCommand('notify', message)
                }) });
        }
        this._recordsDock.toggle();
    },
    /**
     * Task1200: プレイリストの視聴済みの印に、記憶した動画を使う。記録を使えない場所では何もしない。
     * 動画のページで起動した時は、記録の準備より先にプレイヤーが開くので、起動が終わるのを待つ。
     */
    _connectWatchedVideos() {
        const playlist = this._playlist;
        const connect = () => {
            const service = RecordsSync.shared();
            if (service) {
                playlist.connectWatched(service.watched);
            }
            return !!service;
        };
        if (!connect()) {
            void global.emitter.promise('init').then(connect, () => { });
        }
    },
    /** 記録の失敗は再生やいいねの操作に影響させない。 */
    _recordVideo(kind, videoInfo, message = '') {
        const service = RecordsSync.shared();
        if (!service || !videoInfo || (kind === 'history' && this._playerConfig.getValue('records.history.recordLocal') === false)) {
            return;
        }
        LikesOlderPanel.warnIfPending(service, text => this.execCommand('alert', text)).catch(() => { });
        const owner = videoInfo.owner || {};
        service.recordAdded(kind, {
            videoId: videoInfo.videoId, title: videoInfo.title || '', thumbnailUrl: videoInfo.thumbnail || '',
            duration: Number(videoInfo.duration) || 0, ownerId: String(owner.id || ''), ownerName: owner.name || ''
        }, { message }).catch(() => { console.warn('Records update failed'); });
    },
};
//===END===
export {NicoVideoPlayerDialogNotifications};
