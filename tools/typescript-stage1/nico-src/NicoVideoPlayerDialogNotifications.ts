/**
 * Canonical TypeScript source for src/NicoVideoPlayerDialogNotifications.js (Task1060: NicoVideoPlayerDialog.ts から役割ごとに分割).
 * 通知と通知履歴パネル。
 * NicoVideoPlayerDialog.prototype へそのまま取り付ける（クラスのメソッドと同じく列挙されない）。
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// Task1060: 本体のクラス（実行時は同じスコープにある）。
type Dialog = import('./NicoVideoPlayerDialog').NicoVideoPlayerDialog;
declare const NicoVideoPlayerDialog: typeof import('./NicoVideoPlayerDialog').NicoVideoPlayerDialog;
// legacy-to-ts: names provided by other bundled modules
declare const NotificationHistoryPanel: typeof import('./NotificationHistoryPanel').NotificationHistoryPanel;
declare const RecordsPanel: typeof import('./RecordsPanel').RecordsPanel;
declare const RecordsBackup: typeof import('./RecordsBackup').RecordsBackup;
declare const LikesOlderPanel: typeof import('./LikesOlderPanel').LikesOlderPanel;
declare const RecordsSync: typeof import('./RecordsSync').RecordsSync;
declare const WatchInfoCacheDb: typeof import('./WatchInfoCacheDb').WatchInfoCacheDb;
declare const NotificationJournal: typeof import('./NotificationJournal').NotificationJournal;
declare const global: import('./shared-types/ZenzaGlobal').ZenzaGlobal;
declare const _: import('./shared-types/Lodash').LodashSubset;

/** 通知と通知履歴パネル。 */
const NicoVideoPlayerDialogNotifications = {
  _recordDiagnostic(this: Dialog, entry?: Loose) {
    try {
      if (typeof NotificationJournal !== 'undefined') {
        NotificationJournal.record(entry);
      }
    } catch (_) { /* diagnostics must never interrupt player operations */ }
  },
  _toggleNotificationHistory(this: Dialog) {
    if (!this._state.isOpen || typeof NotificationHistoryPanel === 'undefined') { return; }
    const container = this._$playerContainer && this._$playerContainer[0];
    const button = container && container.querySelector('.notificationHistorySwitch');
    if (!button) { return; }
    if (!this._notificationHistoryDock) {
      this._notificationHistoryDock = NotificationHistoryPanel.mountDock({container, button});
    }
    this._notificationHistoryDock.toggle();
  },
  _closeNotificationHistory(this: Dialog) {
    this._notificationHistoryDock?.dispose();
    this._notificationHistoryDock = null;
    this._recordsDock?.dispose();
    this._recordsDock = null;
  },
  /** いいね・ニコられた・あとで見る・視聴履歴の記録（Task1187）。枠は通知履歴と共有する。 */
  _toggleRecords(this: Dialog) {
    if (!this._state.isOpen) { return; }
    const container = this._$playerContainer && this._$playerContainer[0];
    const button = container && container.querySelector('.recordsSwitch');
    const service = RecordsSync.shared();
    if (!button) { return; }
    if (!service) {
      this.execCommand('alert', '記録はニコニコ動画（www.nicovideo.jp）のページで使えます');
      return;
    }
    if (!this._recordsDock) {
      this._recordsDock = NotificationHistoryPanel.mountDock({container, button, view: RecordsPanel.createView({
        service,
        getValue: key => this._playerConfig.getValue(key),
        setValue: (key, value) => this._playerConfig.setValue(key, value),
        openVideo: (videoId, time) => {
          if (videoId === this._watchId) {
            if (time !== undefined) { this.execCommand('seekTo', time); }
            return;
          }
          void this.open(videoId, {openNow: true, ...(time === undefined ? {} : {currentTime: time})});
        },
        loadResume: async () => new Map((await WatchInfoCacheDb.listSavedPoints())
          .filter(point => !!point.automaticTime).map(point => [point.watchId, point.automaticTime as number])),
        mountLikesOlder: (host, buttonHost) => LikesOlderPanel.mount(host, {service, buttonHost,
          getValue: key => this._playerConfig.getValue(key),
          notify: message => this.execCommand('notify', message)}),
        backup: RecordsBackup.create({service, points: RecordsBackup.createPoints(() => {
          // 再生中の動画の「ここまで見た」も、消した状態にそろえる
          const info = this._videoInfo;
          if (!info) { return; }
          info._cacheData = {...(info._cacheData || {}), resume: [], resumeOverride: null,
            resumeClearedAt: Date.now(), resumeClearReason: 'deleted'};
          this._view?.videoControlBar?.refreshAutoResumePointers?.(info);
        })}),
        sendToPlaylist: (mode, videos) => this._sendVideosToPlaylist(mode, videos),
        close: () => this._recordsDock?.close(false),
        notify: message => this.execCommand('notify', message)
      })});
    }
    this._recordsDock.toggle();
  },
  /**
   * Task1200: プレイリストの視聴済みの印に、記憶した動画を使う。記録を使えない場所では何もしない。
   * 動画のページで起動した時は、記録の準備より先にプレイヤーが開くので、起動が終わるのを待つ。
   */
  _connectWatchedVideos(this: Dialog) {
    const playlist = this._playlist;
    const connect = () => {
      const service = RecordsSync.shared();
      if (service) { playlist.connectWatched(service.watched); }
      return !!service;
    };
    if (!connect()) { void global.emitter.promise('init').then(connect, () => {}); }
  },
  /** 記録の失敗は再生やいいねの操作に影響させない。 */
  _recordVideo(this: Dialog, kind: 'like' | 'history', videoInfo: Loose, message = '') {
    const service = RecordsSync.shared();
    if (!service || !videoInfo || (kind === 'history' && this._playerConfig.getValue('records.history.recordLocal') === false)) { return; }
    LikesOlderPanel.warnIfPending(service, text => this.execCommand('alert', text)).catch(() => {});
    const owner = videoInfo.owner || {};
    service.recordAdded(kind, {
      videoId: videoInfo.videoId, title: videoInfo.title || '', thumbnailUrl: videoInfo.thumbnail || '',
      duration: Number(videoInfo.duration) || 0, ownerId: String(owner.id || ''), ownerName: owner.name || ''
    }, {message}).catch(() => { console.warn('Records update failed'); });
  },
};

export {NicoVideoPlayerDialogNotifications};
