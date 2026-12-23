/**
 * Canonical TypeScript source for src/NicoVideoPlayerDialogComments.js (Task1060: NicoVideoPlayerDialog.ts から役割ごとに分割).
 * コメントの読み込み・投稿・削除・NG 登録と、コメント履歴。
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
declare const ThreadLoader: typeof import('./ThreadLoader').ThreadLoader;
declare const WatchInfoCacheDb: typeof import('./WatchInfoCacheDb').WatchInfoCacheDb;
declare const ZenzaCommentHistoryCore: Loose;
declare const RequestDiagnostics: typeof import('./RequestDiagnostics').RequestDiagnostics;
declare const global: import('./shared-types/ZenzaGlobal').ZenzaGlobal;
declare const util: import('./shared-types/ZenzaUtil').ZenzaUtil;
// Task1159: NGのプリセット（packages/ng-rules のモジュール）
// 正本は packages/ng-rules/src/NgPresets.ts（このステージの外なので、使う所だけの形をここに書く）
type NgPresetControllerApi = {
  apply(): unknown; reloadStore(): unknown; setActive(presetId: string): boolean; next(): boolean;
  toggleTemporaryOff(value?: boolean): void; onVideo(videoTags: unknown[]): void; menuState(hiddenCount?: number | null): Loose;
  saveStore(next: Loose): void; readonly store: Loose; readonly effectivePreset: Loose;
};
declare const NgPresetController: new (host: Record<string, unknown>) => NgPresetControllerApi;
declare const NgMenu: {html(state: unknown): string};
// Task1160: NGモードの画面（正本は packages/ng-rules/src/NgPanel.ts）
type NgPanelApi = {refresh(): void; destroy(): void; open(): void; close(): void; toggle(): void; readonly isOpen: boolean};
declare const NgPanel: new (host: Record<string, unknown>) => NgPanelApi;

/** コメントの読み込み・投稿・削除・NG 登録と、コメント履歴。 */
const NicoVideoPlayerDialogComments = {
  /**
   * Task1159: NGのプリセット・タグでの自動切り替え・一時的に全部切る（packages/ng-rules の NgPresetController）。
   * 右下の NG ボタンのメニューもここから中身を渡す。
   */
  _initNgPresets(this: Dialog) {
    if (this._ngPresets || typeof NgPresetController === 'undefined') { return; }
    const config = this._playerConfig;
    this._ngPresets = new NgPresetController({
      getConfig: (key: string) => config.props[key],
      setConfig: (key: string, value: unknown) => { config.props[key] = value; },
      applyFilter: (state: Loose) => this._applyNgPresetState(state),
      notify: (text: string) => this.execCommand('notify', text)
    });
    this._ngPresets.apply();
  },
  /**
   * Task1160: NGモード（右下の NG ボタンで開く浮いたパネル）。初めて開く時に作る。
   * コメント・設定・プリセットが変わったら作り直しを頼む（開いていない間は印だけ付けて、開いた時に計算する）。
   */
  _initNgPanel(this: Dialog) {
    if (this._ngPanel || typeof NgPanel === 'undefined' || !this._ngPresets) { return this._ngPanel || null; }
    this._ngPanel = new NgPanel({
      controller: this._ngPresets,
      context: () => this._nicoVideoPlayer?.filter?.panelContext?.() ?? null,
      v1Rules: () => this._playerConfig.props['ngComposite.rules'],
      seek: (sec: number) => this.execCommand('seek', sec),
      currentTime: () => this.currentTime,
      notify: (text: string) => this.execCommand('notify', text),
      openAdvancedSettings: () => this.execCommand('openAdvancedSettings'),
      command: (name: string, param: unknown) => this._execNgCommand(name, param)
    });
    const filter = this._nicoVideoPlayer?.filter;
    if (filter?.on) {
      const refresh = () => this._ngPanel?.refresh();
      filter.on('change', refresh);
      filter.on('poolChange', refresh);
    }
    return this._ngPanel;
  },
  /** Task1160: 動画の条件（タグなど）と長さをフィルターへ。複合NG v2 の「動画の条件」「終わりまでの秒数」に使う */
  _applyNgVideoContext(this: Dialog, videoInfo: Loose) {
    const filter = this._nicoVideoPlayer?.filter;
    if (!filter?.setVideoContext || !videoInfo) { return; }
    const raw = videoInfo.postedAt;
    const postedAt = typeof raw === 'number' ? raw : Date.parse(String(raw || '').replace(/\//g, '-').replace(' ', 'T'));
    const genre = videoInfo.genre;
    filter.setVideoContext({
      tags: (videoInfo.tagList || []).map((t: Loose) => String(t?.tag ?? t?.name ?? t)),
      title: String(videoInfo.title || ''),
      channelId: videoInfo._videoDetail?.channelId ?? null,
      genre: genre ? (genre.label || genre.key || null) : null,
      postedAt: Number.isFinite(postedAt) ? postedAt : null
    }, videoInfo.duration);
  },
  _applyNgPresetState(this: Dialog, state: Loose) {
    const filter = this._nicoVideoPlayer?.filter;
    if (filter) {
      filter.isEnable = state.enabled;
      filter.sharedNgLevel = state.sharedNgLevel;
      filter.setPresetRules?.(state.rules, state.lists);
    }
    this._refreshNgMenu();
    this._ngPanel?.refresh();
  },
  _refreshNgMenu(this: Dialog) {
    const bar = this._view?.videoControlBar;
    if (!this._ngPresets || !bar?.updateNgMenu || typeof NgMenu === 'undefined') { return; }
    const filter = this._nicoVideoPlayer?.filter;
    const state = this._ngPresets.menuState(filter?.hiddenCount ?? null);
    bar.updateNgMenu(NgMenu.html(state), state);
  },
  _onNgConfigUpdate(this: Dialog, key: string) {
    if (!this._ngPresets) { return; }
    if (key === 'ngComposite.store') { this._ngPresets.reloadStore(); }
    this._ngPresets.apply();
  },
  /** NG ボタンのメニュー・ショートカットのコマンド。処理したら true */
  _execNgCommand(this: Dialog, command: string, param: Loose): boolean {
    const ng = this._ngPresets;
    if (!command.startsWith('ng-') || !ng) { return false; }
    switch (command) {
      case 'ng-preset': ng.setActive(String(param)); break;
      case 'ng-presetNext': ng.next(); break;
      case 'ng-toggleTemporaryOff': ng.toggleTemporaryOff(); break;
      case 'ng-toggleEnable':
        this._playerConfig.props.enableFilter = !(this._playerConfig.props.enableFilter !== false);
        this.execCommand('notify', this._playerConfig.props.enableFilter ? 'NGをオンにしました' : 'NGをオフにしました');
        break;
      case 'ng-sharedNgLevel': {
        // プリセットが強さを持っている時はプリセットの値を、持っていない（通常）時はいつもの設定を変える
        const preset = ng.effectivePreset;
        if (preset.sharedNgLevel) {
          ng.saveStore({...ng.store, presets: ng.store.presets.map((p: Loose) => p.id === preset.id ? {...p, sharedNgLevel: String(param)} : p)});
          ng.apply();
        } else {
          this._playerConfig.props.sharedNgLevel = String(param);
        }
        break;
      }
      case 'ng-refreshMenu': this._refreshNgMenu(); break;
      case 'ng-openPanel': this._initNgPanel()?.open(); break;
      case 'ng-closePanel': this._ngPanel?.close(); break;
      case 'ng-togglePanel': this._initNgPanel()?.toggle(); break;
      default: return false;
    }
    return true;
  },
  _ensureCommentHistory(this: Dialog) {
    if (this._commentHistory) { return this._commentHistory; }
    if (!this._nicoVideoPlayer) { return null; }
    try {
      return this._commentHistory = ZenzaCommentHistoryCore.createHistoryFeature({
        dialog: this, config: this._playerConfig, window,
        beginRead: (videoId: string, active: () => boolean) =>
          RequestDiagnostics.begin('comment-history-read', videoId, 'response', active),
        beginKey: (videoId: string, active: () => boolean) =>
          RequestDiagnostics.begin('comment-key', videoId, 'response', active)
      });
    } catch (error) {
      console.warn('Comment history initialization failed', {code: (error as Loose)?.code || 'INIT'});
      return null;
    }
  },
  _registerCommentNg(this: Dialog, command: 'addWordFilter' | 'addUserIdFilter' | 'addCommandFilter', value: string, label: string) {
    if (typeof value !== 'string' || !value.trim()) { return; }
    const filter = this._nicoVideoPlayer.filter;
    const listKey = command === 'addWordFilter' ? 'wordFilterList' :
      command === 'addUserIdFilter' ? 'userIdFilterList' : 'commandFilterList';
    const exists = filter[listKey].includes(value);
    filter[command](value);
    const message = exists ? label + 'は登録済みです。' : label + 'に登録しました。';
    this.execCommand(filter.isEnable ? 'notify' : 'warning', filter.isEnable ? message :
      message + '\nNGフィルターがOFFのため、現在は適用されません。');
  },
  _onCommentParsed(this: Dialog) {
    const lang = this._playerConfig.getValue('commentLanguage');
    this.emit('commentParsed', lang, this._threadInfo);
    global.emitter.emit('commentParsed');
  },
  _onCommentChange(this: Dialog) {
    const lang = this._playerConfig.getValue('commentLanguage');
    this.emit('commentChange', lang, this._threadInfo);
    global.emitter.emit('commentChange');
  },
  _onCommentFilterChange(this: Dialog, filter?: Loose) {
    const config = this._playerConfig;
    // Task1160: 「一時的に全部切る」の間はフィルターを切っているだけなので、いつもの設定（NGを使う）へ書き戻さない
    // （書き戻すと、一時的に切ったつもりが「NGを使う：オフ」のまま戻らなかった。Task1159 からの不具合）
    if (!this._ngPresets?.temporaryOff) { config.props.enableFilter = filter.isEnable; }
    // Task1154: 設定の初期値と同じ改行区切りの文字列で保存する（配列のままだと書き出した設定を取り込めなかった）
    const lines = (list?: Loose) => Array.isArray(list) ? list.join('\n') : String(list ?? '');
    config.props.wordFilter = lines(filter.wordFilterList);
    config.props.userIdFilter = lines(filter.userIdFilterList);
    config.props.userIdWhitelist = lines(filter.userIdWhitelist || []);
    config.props.commandFilter = lines(filter.commandFilterList);
    this.emit('commentFilterChange', filter);
  },
  _cancelCommentLoad(this: Dialog) {
    // Task200: the history job belongs to the old normal-comment generation.
    this._commentHistory?.controller.invalidate();
    const previous = this._commentLoadController;
    this._commentLoadController = null;
    if (previous) { previous.abort(); }
  },
  loadComment(this: Dialog, msgInfo?: Loose, loadOptions: Loose = {}, started: Loose = null) {
    this._cancelCommentLoad();
    const companion = this._takePrefetchComments(msgInfo, loadOptions);
    if (companion) {
      started?.controller.abort();
      // 投稿・ニコる・削除は ThreadLoader が msgInfo.threadInfo を読む。通常の読み込みでは
      // ThreadLoader.load() が msgInfo へ書き込むが、先読みのコメントは先読み時の別の
      // msgInfo で読み込んでいるため、今の msgInfo には付いていなかった。
      // （"Cannot destructure property 'videoId' of 'msgInfo.threadInfo'" でコメント関係が
      // 全て失敗していた。先読みした動画でだけ起きる。）
      if (msgInfo && companion.threadInfo) {
        msgInfo.threadInfo = companion.threadInfo;
        // 言語の自動切り替え（INVALID_PARAMETER 時の既定言語への退避）も load() が書く値。
        if (companion.threadInfo.language) { msgInfo.language = companion.threadInfo.language; }
      }
      const heldRequestId = this._requestId;
      return Promise.resolve().then(() => {
        if (this._requestId === heldRequestId) this._onCommentLoadSuccess(heldRequestId, companion);
      });
    }
    // Task1192: started は、動画情報の補足を待つ間に始めておいた同じ取得（_startEarlyPlayback）
    const controller = this._commentLoadController = started?.controller || new AbortController();
    const requestId = this._requestId;
    const isCurrent = () => this._commentLoadController === controller &&
      this._requestId === requestId && !controller.signal.aborted;
    if (!started) {
      msgInfo.language = this._playerConfig.props.commentLanguage;
      this._playerConfig.props.commentLanguage = msgInfo.language;
    }
    // Never let caller options override the lifecycle-owned abort signal.
    return (started?.promise || this.threadLoader.load(msgInfo, {...loadOptions, signal: controller.signal})).then(
      (result?: Loose) => { if (isCurrent()) { this._onCommentLoadSuccess(requestId, result); } },
      (error?: Loose) => { if (isCurrent()) { this._onCommentLoadFail(requestId, error); } }
    ).finally(() => {
      if (this._commentLoadController === controller) { this._commentLoadController = null; }
    });
  },
  reloadComment(this: Dialog, param = {}) {
    const msgInfo = Object.assign({}, this._videoInfo.msgInfo);
    if (param && Object.prototype.hasOwnProperty.call(param, 'when')) {
      if (!Number.isSafeInteger((param as Loose).when) || (param as Loose).when < 0 || (param as Loose).when > Math.floor(Date.now() / 1000)) {
        return this.execCommand('alert', '過去ログの日時が不正です。日時を選び直してください。');
      }
      msgInfo.when = (param as Loose).when;
    }
    // Only this explicit UI action is permitted to refresh the thread key early.
    return this.loadComment(msgInfo, {manualReload: true});
  },
  _onCommentLoadSuccess(this: Dialog, requestId?: Loose, result?: Loose) {
    if (requestId !== this._requestId) {
      return;
    }
    let options = {
      replacement: this._videoInfo.replacementWords,
      duration: this._videoInfo.duration,
      // Task 081: 提供画面を出す設定なら、動画の後ろ（提供画面の間）のコメントを詰めない
      creditDuration: this._playerConfig.props['uaa.enable'] && this._playerConfig.props['supporterCredit.enable'] ? 30 : 0,
      mainThreadId: result.threadInfo.threadId,
      // Composite NG video-ID predicates need the original watch identity.
      watchId: this._watchId,
      format: result.format
    };
    this._nicoVideoPlayer.closeCommentPlayer();
    this._threadInfo = result.threadInfo;
    try {
      this._nicoVideoPlayer.setComment(result.body, options);
    } catch (_) {
      if (this._requestId !== requestId) return;
      this._state.isCommentReady = false;
      this._threadInfo = null;
      const message = 'コメントは取得済みですが、表示の準備中にエラーが発生しました。';
      this._recordDiagnostic({category:'comment',level:'error',source:'comment-display',message,
        details:{phase:'render',reason:'comment-apply',outcome:'failed'}});
      this.execCommand('alert', message);
      return;
    }

    // 選択中の言語がその動画で使えず、ThreadLoader側でサーバー既定言語に
    // フォールバックして読み込めた場合、設定を書き換えずにいると次に開く
    // 動画でも同じ言語指定で失敗→リトライを繰り返してしまう。
    // 実際に使えた言語で設定を更新し、以後は最初から成功するようにする
    // （Task B-5 追加調査）。
    if (result.threadInfo.language && result.threadInfo.language !== this._playerConfig.props.commentLanguage) {
      this._playerConfig.props.commentLanguage = result.threadInfo.language;
    }

    WatchInfoCacheDb.putBestEffort(this._watchId as string, {threadInfo: result.threadInfo});
    this._state.isCommentReady = true;
    this._state.isWaybackMode = result.threadInfo.isWaybackMode;
    this.emit('commentReady', result, this._threadInfo);
    // Task200: reuse the successful normal result; history never changes posting metadata.
    const history = this._ensureCommentHistory?.();
    if (history) {
      void history.controller.normalReady({videoInfo: this._videoInfo, result, generation: requestId});
    }
    if (result.threadInfo.totalResCount !== this._videoInfo.count.comment) {
      this._state.count = {
        ...this._state.count, comment: result.threadInfo.totalResCount
      };
      this.emit('videoCount', {comment: result.threadInfo.totalResCount});
    }
  },
  _onCommentLoadFail(this: Dialog, requestId?: Loose, e?: Loose) {
    if (requestId !== this._requestId) {
      return;
    }
    this._recordDiagnostic({
      category: 'comment', level: 'error',
      message: e && e.message || 'コメントの読み込みに失敗しました',
      videoId: this._watchId, source: 'comment',
      details: {errorCode: e && e.errorCode, reason: e && e.reason}
    });
    this.execCommand('alert', e && e.message);
  },
  _logCommentPostWarning(this: Dialog, details?: Loose) {
    // Keep rejection diagnostics readable when copied from Chrome DevTools.
    const safe = {...details};
    if (typeof safe.reason === 'string' && !/^[a-z0-9-]{1,80}$/i.test(safe.reason)) {
      safe.reason = 'other';
    }
    window.console.warn('[ZenzaWatch][CommentPost]', safe, JSON.stringify(safe));
    // Existing console diagnostics remain unchanged. Persist only approved
    // fields, and avoid duplicating the detailed final-result notification.
    if (safe.phase !== 'dialog-result') {
      this._recordDiagnostic({
        category: 'comment', level: 'warning',
        message: 'コメント投稿の事前確認で問題がありました',
        videoId: safe.videoId, source: 'comment',
        details: safe
      });
    }
  },
  async addChat(this: Dialog, text?: Loose, cmd?: Loose, vpos: Loose = null, options = {}) {
    const precheckRejectReason =
      !this._nicoVideoPlayer ? 'player-unavailable' :
      !this.threadLoader ? 'thread-loader-unavailable' :
      !this._state.isCommentReady ? 'comment-not-ready' :
      this._state.isCommentPosting ? 'post-already-in-flight' : '';
    if (precheckRejectReason) {
      this._logCommentPostWarning({
        phase: 'dialog-precheck',
        event: 'rejected',
        reason: precheckRejectReason,
        videoId: this._watchId || null,
        isCommentReady: !!this._state.isCommentReady,
        isCommentPosting: !!this._state.isCommentPosting
      });
      return Promise.reject();
    }
    if (!util.isLogin()) {
      this._logCommentPostWarning({
        phase: 'dialog-precheck',
        event: 'rejected',
        reason: 'not-logged-in',
        videoId: this._watchId || null
      });
      return Promise.reject();
    }
    // Task 090（監査v2 ZW-025）: 投稿を始めた時の動画・スレッド・世代を固定する。
    // 結果の記録（履歴・blockNo）は元の動画へ、今の画面の更新（投稿中の表示・通知）は同じ動画のままの時だけ行う
    const requestId = this._requestId;
    const watchId = this._watchId;
    const threadInfo = this._threadInfo;
    const isCurrent = () => this._requestId === requestId;
    // Task183 (F07): a video without a post target cannot be posted to; tell the user
    // and do not add a local "posting" comment.
    if (!threadInfo || threadInfo.threadId === null || threadInfo.threadId === undefined || threadInfo.canPost === false) {
      this._logCommentPostWarning({
        phase: 'dialog-precheck',
        event: 'rejected',
        reason: 'no-post-target',
        videoId: watchId || null,
        hasThreadInfo: !!threadInfo,
        hasPostTarget: !!(threadInfo && threadInfo.threadId !== null && threadInfo.threadId !== undefined && threadInfo.canPost !== false)
      });
      this.execCommand('alert', 'この動画ではコメントを投稿できません（投稿先のスレッドがありません）');
      return Promise.reject({status: 'fail', reason: 'no-post-target'});
    }
    const threadId = this._threadInfo.threadId * 1;
    // force184のスレッドに184コマンドをつけてしまうとエラー. 同じなんだから無視すりゃいいだろが
    if (!threadInfo.is184Forced) {
      cmd = cmd ? ('184 ' + cmd) : '184';
    }
    Object.assign(options, {isMine: true, isUpdating: true, thread: threadId});
    vpos = (!isNaN(vpos) && typeof vpos === 'number') ? vpos : this._nicoVideoPlayer.vpos;
    const submittedActivity = {
      kind: 'comment-post', text,
      videoTitle: this._videoInfo?.title,
      positionMs: Math.floor((vpos || 0) * 10)
    };
    const nicoChat = this._nicoVideoPlayer.addChat(text, cmd, vpos, options);

    this._state.isCommentPosting = true;

    console.time('コメント投稿');

    const onSuccess = (result?: Loose) => {
      console.timeEnd('コメント投稿');
      nicoChat.isUpdating = false;
      nicoChat.no = result.no;
      // 同じ動画のまま（コメントの読み直しでスレッドの情報が新しくなっていても）なら今のスレッドへ、切り替えた後なら元のスレッドへ
      if (typeof result.blockNo === 'number' && Number.isFinite(result.blockNo)) {
        (isCurrent() ? this._threadInfo : threadInfo).blockNo = result.blockNo;
      }
      WatchInfoCacheDb.putBestEffort(watchId as string, {comment: {text, cmd, vpos, options}});
      this._recordDiagnostic({
        category: 'comment', level: 'success', message: 'コメント投稿成功',
        videoId: watchId, source: 'comment',
        activity: submittedActivity,
        details: {threadId, postedNo: result.no, outcome: 'accepted'}
      });
      if (isCurrent()) {
        this.execCommand('notify', 'コメント投稿成功');
        this._state.isCommentPosting = false;
      }
      return Promise.resolve(result);
    };

    const onFail = (err?: Loose) => {
      err = err || {};
      this._logCommentPostWarning({
        phase: 'dialog-result',
        event: 'failure',
        videoId: watchId || null,
        reason: typeof err.reason === 'string' ? err.reason : undefined,
        statusCode: Number.isInteger(Number(err.statusCode)) ? Number(err.statusCode) : undefined,
        outcome: ['not-sent', 'rejected', 'unknown'].includes(err.outcome) ? err.outcome : undefined
      });
      this._recordDiagnostic({
        category: 'comment',
        level: err.outcome === 'unknown' ? 'warning' : 'error',
        message: err.message || 'コメント投稿に失敗しました',
        videoId: watchId, source: 'comment',
        details: {threadId, outcome: err.outcome, reason: err.reason,
          statusCode: err.statusCode}
      });
      console.timeEnd('コメント投稿');
      nicoChat.isPostFail = true;
      nicoChat.isUpdating = false;
      if (err.blockNo && typeof err.blockNo === 'number') {
        (isCurrent() ? this._threadInfo : threadInfo).blockNo = err.blockNo;
      }
      if (isCurrent()) {
        this.execCommand('alert', err.message);
        this._state.isCommentPosting = false;
      }
      return Promise.reject(err);
    };

    const msgInfo = this._videoInfo.msgInfo;
    // Task780: Turnstile verification can take minutes. Never send that delayed
    // authenticated comment to a video whose player generation was replaced.
    return this.threadLoader.postChat(msgInfo, text, cmd, vpos, isCurrent)
      .then(onSuccess).catch(onFail);
  },
  removeChat(this: Dialog, chat?: Loose) {
    if (!this._nicoVideoPlayer ||
      !this.threadLoader ||
      !this._state.isCommentReady) {
      return Promise.reject(new Error('コメント削除の準備ができていません'));
    }
    if (!util.isLogin()) {
      return Promise.reject(new Error('ログインが必要です'));
    }

    console.time('コメント削除');

    // The in-flight server operation belongs to the originally opened video.
    const videoInfo = this._videoInfo;
    const player = this._nicoVideoPlayer;
    const msgInfo = videoInfo.msgInfo;
    return this.threadLoader.deleteChat(msgInfo, chat)
      .then((result?: Loose) => {
        console.timeEnd('コメント削除');
        this._recordDiagnostic({
          category: 'comment', level: 'success', message: 'コメント削除成功',
          videoId: videoInfo && videoInfo.videoId,
          source: 'comment', details: {operation: 'delete'}
        });
        if (this._videoInfo === videoInfo && this._nicoVideoPlayer === player) {
          this.execCommand('notify', 'コメント削除成功');
          player.removeChat(chat);
        }
      })
      .catch((err?: Loose) => {
        err = err || {};
        this._recordDiagnostic({
          category: 'comment', level: 'error',
          message: err.message || 'コメント削除に失敗しました',
          videoId: videoInfo && videoInfo.videoId, source: 'comment',
          details: {operation: 'delete', statusCode: err.statusCode,
            errorCode: err.errorCode, reason: err.reason}
        });
        console.warn('コメント削除に失敗しました');
        console.timeEnd('コメント削除');
        if (this._videoInfo === videoInfo && this._nicoVideoPlayer === player) {
          this.execCommand('alert', err.message);
        }
        return Promise.reject(err);
      });
  },
};

export {NicoVideoPlayerDialogComments};
