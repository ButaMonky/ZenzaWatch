declare const startup: import('../../../src/ZenzaContext').ZenzaStartup;
import {Emitter} from '../../../lib/src/Emitter';
import {NicoChatFilter} from './NicoChatFilter';
import {ZenzaWatch, global} from '../../../../src/ZenzaContext';
import {Config} from '../../../../src/Config';
import {bounce, throttle} from '../../../lib/src/infra/bounce';
import {NicoChat} from './NicoChat';
import {NicoComment} from './NicoComment';
import {NicoTextParser} from './NicoTextParser';
import {env} from '../../../lib/src/infra/env';
import {PopupMessage} from '../../../lib/src/ui/PopupMessage';
import {VideoCaptureUtil} from '../../../lib/src/dom/VideoCaptureUtil';
import {NicoChatCss3View} from './NicoChatCss3View';
import {NicoChatViewModel} from './NicoChatViewModel';
import {watchResize} from '../../../lib/src/dom/watchResize';
import {cssUtil} from '../../../lib/src/css/css';
import {ClassList} from '../../../lib/src/dom/ClassListWrapper';
import {CommentDisplayBudget} from './CommentDisplayBudget';
// Task600: typed interface for existing comment-layer behavior.
export interface NicoCommentCss3PlayerViewContract {
  playbackRate: number;
  displayLimit: number;
  pause(): void;
  play(): void;
}
//===BEGIN===
//@require CommentDisplayBudget
/**
 * ニコニコ動画のコメントをCSS3アニメーションだけで再現出来るよ
 * という一発ネタのつもりだったのだが意外とポテンシャルが高かった。
 *
 * DOM的に隔離されたiframeの領域内で描画する
 */
class NicoCommentCss3PlayerView extends Emitter {
  constructor(params) {
    super();

    this._viewModel = params.viewModel;
    this._isMediaPlaying = params.isMediaPlaying;

    this._viewModel.on('setData', this._onSetData.bind(this));
    this._viewModel.on('currentTime', this._onCurrentTime.bind(this));

    this._lastCurrentTime = 0;
    this._isShow = params.show !== false;

    this._aspectRatio = 9 / 16;

    // Task 206: 表示ライフサイクルの管理表（不変条件）
    //   _inViewTable   = 採否を決めたコメント = _inSlotTable ∪ _suppressedTable
    //   _inSlotTable   = 表示中（DOMあり）。キーは _domTable と常に一致
    //   _budgetTable   = 表示中のうち同時表示上限に数えるもの（owner/自分の投稿は除く）
    //   _suppressedTable = 上限のため表示前に見送ったもの。寿命が終わるまで再判定しない
    this._inViewTable = new Set();
    this._inSlotTable = new Set();
    this._domTable = new Map();
    // Task1170: 始まる前（animation-delay が正）のコメントは、始まる時まで DOM に入れずに待たせる
    this._pendingStart = [];
    this._pendingTimer = null;
    this._budgetTable = new Set();
    this._suppressedTable = new Set();
    this._historyClassifier = null;
    this._motionFps = 0;
    this._denseMotion = false;
    this._resetDisplayStats();
    this._playbackRate = params.playbackRate || 1.0;

    this._isPaused = undefined;

    this._retryGetIframeCount = 0;

    console.log('NicoCommentCss3PlayerView playbackRate', this._playbackRate);

    this._initializeView(params, 0);

    this._config = Config.namespace('commentLayer');

    this._updateDom = throttle.raf(this._updateDom.bind(this));

    // ウィンドウが非表示の時にブラウザが描画をサボっているので、
    // 表示になったタイミングで粛正する
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.refresh();
        this._adjust();
      }
    });
    global.debug.css3Player = this;
  }
  _initializeView (params, retryCount) {
    if (retryCount === 0) {
      console.time('initialize NicoCommentCss3PlayerView');
    }
    this._style = null;
    this.commentLayer = null;
    this._view = null;
    const iframe = this._getIframe();
    iframe.loading = 'eager';
    iframe.setAttribute('sandbox', 'allow-same-origin');

    iframe.className = 'commentLayerFrame';

    const html =
      NicoCommentCss3PlayerView.__TPL__
        .replace('%CSS%', '').replace('%MSG%', '')
        .replace('%LAYOUT_CSS%', NicoTextParser.__css__)
        .replace('%OPTION_CSS%', '');


    const onload = () => {
      let win, doc;
      iframe.onload = null;
      try {
        win = iframe.contentWindow;
        doc = iframe.contentWindow.document;
      } catch (e) {
        self.console.error(e);
        console.log('変な広告に乗っ取られました');
        iframe.remove();
        this._view = null;
        global.debug.commentLayer = null;
        if (retryCount < 3) {
          this._initializeView(params, retryCount + 1);
        } else {
          PopupMessage.alert('コメントレイヤーの生成に失敗');
        }
        return;
      }
      // cssUtil.registerProps(
      //   {name: '--dokaben-scale', syntax: '<number>', initialValue: 1, inherits: true, window: win},
      //   {name: '--chat-trans-x', syntax: '<length-percentage>', initialValue: 0, inherits: false, window: win},
      //   {name: '--chat-trans-y', syntax: '<length-percentage>', initialValue: 0, inherits: false, window: win},
      //   {name: '--chat-scale-x', syntax: '<number>', initialValue: 1, inherits: false, window: win},
      //   {name: '--chat-scale-y', syntax: '<number>', initialValue: 1, inherits: false, window: win},
      //   {name: '--layer-scale',  syntax: '<number>', initialValue: 1, inherits: false, window: win}
      // );

      this.window = win;
      this.document = doc;
      this.fragment = doc.createDocumentFragment();
      this.subFragment = doc.createDocumentFragment();
      this.removingElements = win.Array();
      this._optionStyle = doc.getElementById('optionCss');
      this._style = doc.getElementById('nicoChatAnimationDefinition');
      const commentLayer = this.commentLayer = doc.getElementById('commentLayer');
      const commentLayerOuter = doc.getElementById('commentLayerOuter');
      const subLayer = this.subLayer = doc.createElement('div');
      subLayer.className = 'subLayer';
      commentLayer.append(subLayer);
      // Config直接参照してるのは手抜き
      ClassList(doc.body).toggle('debug', Config.props.debug);
      Config.onkey('debug', v => ClassList(doc.body).toggle('debug', v));
      // 手抜きその2
      NicoComment.offscreenLayer.get().then(layer => { this._optionStyle.innerHTML = layer.optionCss; });
      global.emitter.on('updateOptionCss', newCss => {
        this._optionStyle.innerHTML = newCss;
      });

      global.debug.getInViewElements = () => doc.getElementsByClassName('nicoChat');

      const onResize = () => {
        const w = win.innerWidth, h = win.innerHeight;
        if (!w || !h) { return; }
        // 基本は元動画の縦幅合わせだが、16:9より横長にはならない
        const aspectRatio = Math.max(this._aspectRatio, 9 / 16);
        const targetHeight = Math.min(h, w * aspectRatio);
        const scale = targetHeight / 384;
        cssUtil.setProps([commentLayerOuter, '--layer-scale', cssUtil.number(scale)]);
      };

      const chkSizeInit = () => {
        const h = win.innerHeight;
        if (!h) {
          window.setTimeout(chkSizeInit, 500);
        } else {
          watchResize(iframe, _.throttle(onResize, 100));
          this.onResize = onResize;
          onResize();
        }
      };
      global.emitter.on('fullscreenStatusChange', _.debounce(onResize, 2000));
      window.setTimeout(chkSizeInit, 100);

      if (this._isPaused) {
        this.pause();
      }

      const updateTextShadow = type => {
        const types = ['shadow-type2', 'shadow-type3', 'shadow-stroke', 'shadow-dokaben'];
        const cl = ClassList(doc.body);
        types.forEach(t => cl.toggle(t, t === type));
      };
      updateTextShadow(this._config.props.textShadowType);
      const updateMotion = () => this._updateMotionFrameRate();
      updateMotion();
      this._config.onkey('motionFrameRate', updateMotion);
      this._config.onkey('denseFrameRate', updateMotion);
      this._config.onkey('textShadowType', _.debounce(updateTextShadow, 100));
      // Task1161: 自分のコメントの枠を付けるかどうか（大百科 2641）
      const updateMineBorder = (v?: unknown) => ClassList(doc.body).toggle('is-noMineBorder', v === false);
      updateMineBorder(this._config.props.mineBorder);
      this._config.onkey('mineBorder', updateMineBorder);
      // Task1162: ニコったコメントの枠を付けるかどうか
      const updateNicoruBorder = (v?: unknown) => ClassList(doc.body).toggle('is-noNicoruBorder', v === false);
      updateNicoruBorder(this._config.props.nicoruBorder);
      this._config.onkey('nicoruBorder', updateNicoruBorder);
      this._config.onkey('easyCommentOpacity',
        _.debounce(
          v => {
            console.log('update easyCommentOpacity', v, this._config.easyCommentOpacity, commentLayerOuter);
            cssUtil.setProps(
            [commentLayerOuter, '--easy-comment-opacity', cssUtil.number(v * 1)]);
          }
        , 100)
      );
      this._config.onkey('aiCommentOpacity',
        _.debounce(
          v => {
            console.log('update aiCommentOpacity', v, this._config.aiCommentOpacity, commentLayerOuter);
            cssUtil.setProps(
            [commentLayerOuter, '--ai-comment-opacity', cssUtil.number(v * 1)]);
          }
        , 100)
      );
      console.timeEnd('initialize NicoCommentCss3PlayerView');
    };

    this._view = iframe;
    if (this._node) {
      this._node.append(iframe);
    }

    if (iframe.srcdocType === 'string') {
      iframe.onload = onload;
      iframe.srcdoc = html;
    } else {
      // MS IE/Edge用
      if (!this._node) {
        this._msEdge = true;
        // ここに直接書いてるのは掟破り。 動かないよりはマシということで・・・
        document.querySelector('.zenzaPlayerContainer').append(iframe);
      }
      const icd = iframe.contentWindow.document;
      icd.open();
      icd.write(html);
      icd.close();
      window.setTimeout(onload, 0);
    }

    global.debug.commentLayer = iframe;
    if (!params.show) {
      this.hide();
    }
  }
  _getIframe () {
    const iframe = document.createElement('iframe');
    iframe.srcdocType = iframe.srcdocType || (typeof iframe.srcdoc);
    iframe.srcdoc = '<html></html>';
    return iframe;
  }
  _onCommand (command, param) {
    this.emit('command', command, param);
  }
  _adjust () {
    if (!this._view) {
      return;
    }
    if (typeof this.onResize === 'function') {
      return this.onResize();
    }
  }
  getView () {
    return this._view;
  }
  set playbackRate (playbackRate) {
    // let isSpeedUp = this._playbackRate < playbackRate;
    this._playbackRate = Math.min(Math.max(playbackRate, 0.01), 10);
    if (!Config.props.autoCommentSpeedRate || this._playbackRate <= 1) {
      this.refresh();
    }
  }
  get playbackRate() { return this._playbackRate; }
  setAspectRatio (ratio) {
    this._aspectRatio = ratio;
    this._adjust();
  }
  _onSetData () {
    this.clear();
    this._resetDisplayStats();
  }
  _resetDisplayStats () {
    this._displayStats = {admitted: 0, exempt: 0, expired: 0, suppressed: {limit: 0, reserve: 0}};
  }
  /**
   * 増量(過去コメント)由来かどうかの判定を外から受け取る。
   * NicoChatに永続フラグは持たせず、CommentHistoryRendererの保持情報を参照する。
   */
  setHistoryClassifier (fn) {
    this._historyClassifier = typeof fn === 'function' ? fn : null;
  }
  _isHistoryChat (nicoChat) {
    if (!this._historyClassifier) { return false; }
    try {
      return !!this._historyClassifier(nicoChat);
    } catch (e) {
      return false;
    }
  }
  get displayLimit () {
    const props = this._config && this._config.props;
    return CommentDisplayBudget.normalizeLimit(props ? props.maxDisplayComment : undefined);
  }
  _updateMotionFrameRate () {
    const {motionFrameRate, denseFrameRate} = this._config.props;
    let fps = 0;
    if (motionFrameRate === 'adaptive') {
      let active = 0;
      const time = this._currentTime;
      for (const chat of this._inSlotTable) {
        if (chat.type === NicoChat.TYPE.NAKA && chat.beginLeftTiming <= time && time < chat.endRightTiming) {
          if (++active >= 60) { break; }
        }
      }
      if (active >= 60) { this._denseMotion = true; }
      if (active <= 40) { this._denseMotion = false; }
      if (this._denseMotion) { fps = ['15','30','60'].includes(denseFrameRate) ? Number(denseFrameRate) : 30; }
    } else {
      this._denseMotion = false;
      if (['15','30','60','120'].includes(motionFrameRate)) { fps = Number(motionFrameRate); }
    }
    if (fps === this._motionFps) { return; }
    this._motionFps = fps;
    for (const [chat, element] of this._domTable) {
      if (chat.type === NicoChat.TYPE.NAKA) { this._setMotionEasing(element, fps); }
    }
  }
  _setMotionEasing (element, fps) {
    // The inline duration already includes playback speed and both widescreen margins.
    const seconds = parseFloat(element.style.animationDuration);
    element.style.animationTimingFunction = fps && Number.isFinite(seconds) && seconds > 0 ?
      `steps(${Math.max(1, Math.round(seconds * fps))}, end)` : '';
  }
  /** 診断用: 取得数ではなく「描画側」の数と、見送り・終了の理由別の累計 */
  get displayStats () {
    const s = this._displayStats;
    return {
      limit: this.displayLimit,
      live: this._budgetTable.size,
      dom: this._domTable.size,
      suppressedNow: this._suppressedTable.size,
      admitted: s.admitted,
      exempt: s.exempt,
      expired: s.expired,
      suppressed: {limit: s.suppressed.limit, reserve: s.suppressed.reserve}
    };
  }
  _onCurrentTime (sec) {
    const REFRESH_THRESHOLD = 1;
    this._lastCurrentTime = this._currentTime;
    this._currentTime = sec;
    if (!this._isShow) { return; }

    if (this._lastCurrentTime === sec) {
      // currentTime can be rounded to 100 ms of media time. Allow that interval
      // at the current speed plus one poll, only while the source can play.
      const graceMs = 100 / this._playbackRate + 100;
      if (!this._isPaused && (!this._isMediaPlaying?.() ||
          performance.now() - this._lastProgressAt >= graceMs)) {
        this._setStall(true);
      }
      return;
    }
    this._lastProgressAt = performance.now();
    if (this._currentTime < this._lastCurrentTime ||
      Math.abs(this._currentTime - this._lastCurrentTime) > REFRESH_THRESHOLD) {
      // 後方へのシーク、または 境界値以上の前方シーク時は全体を再描画
      if (this.isStalled && this._isMediaPlaying?.()) { this._setStall(false); }
      this.refresh();
    } else {
      this._setStall(false);
      this._updateInviewElements();
    }
  }
  _addClass (name) {
    if (!this.commentLayer) {
      return;
    }
    ClassList(this.commentLayer).add(name);
  }
  _removeClass (name) {
    if (!this.commentLayer) {
      return;
    }
    ClassList(this.commentLayer).remove(name);
  }
  _setStall (v) {
    const was = this.isStalled;
    this.isStalled = !!v;
    if (was && !v) { this._schedulePendingStart(); }
    if (v) {
      this._addClass('is-stalled');
    } else {
      this._removeClass('is-stalled');
    }
  }
  pause () {
    if (this.commentLayer) {
      this._addClass('paused');
    }
    this._isPaused = true;
  }
  play () {
    if (this.commentLayer) {
      this._removeClass('paused');
    }
    this._isPaused = false;
    this._schedulePendingStart();
  }
  clear () {
    if (this.commentLayer) {
      this.commentLayer.textContent = '';
      this.subLayer.textContent = '';
      this.commentLayer.append(this.subLayer);
      this.fragment.textContent = '';
      this.subFragment.textContent = '';
    }
    if (this._style) {
      this._style.textContent = '';
    }

    this._admissionCursors = {};
    this._pendingStart = [];
    if (this._pendingTimer) { clearTimeout(this._pendingTimer); this._pendingTimer = null; }
    this._inViewTable.clear();
    this._inSlotTable.clear();
    this._domTable.clear();
    this._budgetTable.clear();
    this._suppressedTable.clear();
    this._denseMotion = false;
    if (this.removingElements) {
      // textContent=''で既に外れているので、古い削除予約を次の世代へ持ち越さない
      this.removingElements.length = 0;
    }
    this.isUpdating = false;
  }
  refresh () {
    this.clear();
    this._updateInviewElements();
  }
  _updateInviewElements () {
    if (this.isUpdating || !this.commentLayer || !this._style || !this._isShow || document.hidden) {
      return;
    }

    const vm = this._viewModel;
    const dom = [], subDom = [], candidates = [];
    const inSlotTable = this._inSlotTable, inViewTable = this._inViewTable;
    const ct = this._currentTime;

    // Task 206: 新着の有無に関係なく、先に寿命の終わったものを回収する。
    // 容量判定より前に行うので、終わったDOMが有効な新着を押し出すことはない。
    this._collectExpired(ct);

    const cursors = this._admissionCursors || (this._admissionCursors = {});
    for (const type of [NicoChat.TYPE.NAKA, NicoChat.TYPE.BOTTOM, NicoChat.TYPE.TOP]) {
      const group = vm.getGroup(type);
      const start = candidates.length;
      if (group.appendNewInViewMembers) {
        group.appendNewInViewMembers(ct, cursors[type] || (cursors[type] = {next:0}), candidates);
      } else {
        for (const chat of group.inViewMembers) candidates.push(chat);
      }
      let write = start;
      for (let i = start; i < candidates.length; i++) {
        if (!inViewTable.has(candidates[i])) candidates[write++] = candidates[i];
      }
      candidates.length = write;
    }

    // 上限判定は「新しく表示を開始する直前」だけ。表示中の要素は追い出さない。
    const stats = this._displayStats;
    const {admitted, suppressed, tiers} = candidates.length ?
      CommentDisplayBudget.admit(candidates, {
        liveCount: this._budgetTable.size,
        limit: this.displayLimit,
        tierOf: nicoChat => CommentDisplayBudget.tierOf(nicoChat, this._isHistoryChat(nicoChat)),
        order: NicoChat.SORT_FUNCTION,
        groupOf: nicoChat => nicoChat.commentArtGroup
      }) : {admitted: candidates, suppressed: [], tiers: null};
    for (const {chat, reason} of suppressed) {
      inViewTable.add(chat);
      this._suppressedTable.add(chat);
      stats.suppressed[reason] = (stats.suppressed[reason] || 0) + 1;
    }

    if (admitted.length > 1) {
      admitted.sort(NicoChat.SORT_FUNCTION);
    }

    const doc = this.document, playbackRate = this._playbackRate;
    const domTable = this._domTable;
    for (let i = 0, len = admitted.length; i < len; i++) {
      const nicoChat = admitted[i];
      inViewTable.add(nicoChat);
      inSlotTable.add(nicoChat);
      if (tiers && tiers.get(nicoChat) < 0) {
        stats.exempt++;
      } else {
        this._budgetTable.add(nicoChat);
        stats.admitted++;
      }
      // Task1170: 表示は1秒前から決めているが、まだ始まらないコメントを animation-delay 付きで先に入れると、
      // Chrome は始まるまで毎フレーム画面の更新（スタイルの再計算・レイヤーの送り直し）を続けて重くなる。
      // 始まる時まで待たせて、始まった時に入れる（入れる時点の時刻で作るので位置はずれない）。
      const cssText = NicoChatCss3View.buildChatCss(nicoChat, nicoChat.type, ct, playbackRate);
      if (NicoCommentCss3PlayerView.startDelayOf(cssText) > NicoCommentCss3PlayerView.START_EARLY) {
        this._pendingStart.push(nicoChat);
        continue;
      }
      (nicoChat.isSubThread ? subDom : dom).push(this._buildChatElement(nicoChat, cssText, doc));
    }
    if (this._pendingStart.length) { this._takeDueStarts(ct, dom, subDom); }

    if (this._config.props.motionFrameRate === 'adaptive') { this._updateMotionFrameRate(); }
    this._schedulePendingStart();
    if (!dom.length && !subDom.length && !this.removingElements.length) {
      return;
    }
    this.isUpdating = true;
    dom.length    && this.fragment.append(...dom);
    subDom.length && this.subFragment.append(...subDom);
    this._updateDom();
  }
  /** Task1170: これより早く始まる予定なら今入れてしまう（秒）。タイマーの遅れを吸収する */
  static get START_EARLY () { return 0.004; }
  /** Task1170: cssText の animation-delay（秒、再生速度で割った実時間）。読めない時は 0 */
  static startDelayOf (cssText) {
    const m = /animation-delay:\s*(-?[\d.]+(?:e-?\d+)?)s/.exec(String(cssText || ''));
    const v = m ? Number(m[1]) : 0;
    return Number.isFinite(v) ? v : 0;
  }
  _buildChatElement (nicoChat, cssText, doc) {
    const element = NicoChatCss3View.buildChatDom(nicoChat, nicoChat.type, nicoChat.size, cssText, doc);
    if (this._motionFps && nicoChat.type === NicoChat.TYPE.NAKA) { this._setMotionEasing(element, this._motionFps); }
    this._domTable.set(nicoChat, element);
    return element;
  }
  /** 待たせているコメントのうち、始まる時刻になったものを作って dom / subDom へ入れる */
  _takeDueStarts (ct, dom, subDom) {
    const keep = [];
    const doc = this.document, rate = this._playbackRate;
    for (const nicoChat of this._pendingStart) {
      if (!this._inSlotTable.has(nicoChat) || this._domTable.has(nicoChat)) { continue; }
      const cssText = NicoChatCss3View.buildChatCss(nicoChat, nicoChat.type, ct, rate);
      if (NicoCommentCss3PlayerView.startDelayOf(cssText) > NicoCommentCss3PlayerView.START_EARLY) {
        keep.push(nicoChat);
        continue;
      }
      (nicoChat.isSubThread ? subDom : dom).push(this._buildChatElement(nicoChat, cssText, doc));
    }
    this._pendingStart = keep;
  }
  /** 今の動画の時刻の見込み（_currentTime は 0.1 秒ごとにしか来ないので、最後に進んだ時からの経過を足す） */
  _estimatedMediaTime () {
    if (this._isPaused || this.isStalled || !this._lastProgressAt) { return this._currentTime; }
    return this._currentTime + Math.max(0, performance.now() - this._lastProgressAt) / 1000 * this._playbackRate;
  }
  /** 一番早く始まるコメントの時刻にタイマーを1つだけ掛ける（フレームごとの処理はしない） */
  _schedulePendingStart () {
    if (this._pendingTimer) { clearTimeout(this._pendingTimer); this._pendingTimer = null; }
    if (!this._pendingStart.length || this._isPaused || this.isStalled || !this._isShow) { return; }
    const ct = this._estimatedMediaTime(), rate = this._playbackRate;
    let min = Infinity;
    for (const nicoChat of this._pendingStart) {
      const d = NicoCommentCss3PlayerView.startDelayOf(NicoChatCss3View.buildChatCss(nicoChat, nicoChat.type, ct, rate));
      if (d < min) { min = d; }
    }
    if (!Number.isFinite(min)) { return; }
    this._pendingTimer = setTimeout(() => {
      this._pendingTimer = null;
      this._flushPendingStart();
    }, Math.max(0, (min - NicoCommentCss3PlayerView.START_EARLY) * 1000));
  }
  _flushPendingStart () {
    if (!this._pendingStart.length || this._isPaused || this.isStalled || !this._isShow || !this.commentLayer || document.hidden) { return; }
    if (this.isUpdating) { this._schedulePendingStart(); return; }
    const dom = [], subDom = [];
    this._takeDueStarts(this._estimatedMediaTime(), dom, subDom);
    if (dom.length || subDom.length) {
      this.isUpdating = true;
      dom.length    && this.fragment.append(...dom);
      subDom.length && this.subFragment.append(...subDom);
      this._updateDom();
    }
    this._schedulePendingStart();
  }
  /**
   * 寿命の終わったコメントを全ての管理表から外し、DOMを削除予約する。
   * 見送ったコメントも寿命が終われば表から外す（同じ寿命の間は再判定しない）。
   */
  _collectExpired (currentTime) {
    const margin = 2 * NicoChatViewModel.SPEED_RATE;
    const domTable = this._domTable, inViewTable = this._inViewTable;
    for (const nicoChat of this._inSlotTable) {
      if (currentTime - margin < nicoChat.endRightTiming) {
        continue;
      }
      const elm = domTable.get(nicoChat);
      elm && this.removingElements.push(elm);
      this._inSlotTable.delete(nicoChat);
      this._budgetTable.delete(nicoChat);
      domTable.delete(nicoChat);
      inViewTable.delete(nicoChat);
      this._displayStats.expired++;
    }
    for (const nicoChat of this._suppressedTable) {
      if (currentTime - margin < nicoChat.endRightTiming) {
        continue;
      }
      this._suppressedTable.delete(nicoChat);
      inViewTable.delete(nicoChat);
    }
  }

  _updateDom() {
    // performance.mark('updateDom:start-add');
    // this._removeOutviewElements(outViewChats);
    if (this.fragment.firstElementChild) {
      this.commentLayer.append(this.fragment);
    }
    if (this.subFragment.firstElementChild) {
      this.subLayer.append(this.subFragment);
    }
    // Task 206: 旧_gcInviewElements（40件超過で表示中を古い順に削除）は廃止。
    // ここで消すのは寿命が終わったものだけ。
    if (this.removingElements.length) {
      for (const e of this.removingElements) { e.remove(); }
      this.removingElements.length = 0;
    }
    for (const e of this.commentLayer.querySelectorAll('.hidden')) {
      e.classList.remove('hidden');
      e.style.contentVisibility = 'visible';
    }
    this.isUpdating = false;
    // performance.mark('updateDom:end-add');
    // performance.mark('updateDom:start-remove');
    // performance.mark('updateDom:end-remove');
    // performance.measure('updateDom');
  }
  buildHtml (currentTime) {
    console.time('buildHtml');

    const vm = this._viewModel;
    currentTime = currentTime || vm.currentTime;
    const members = [
      vm.getGroup(NicoChat.TYPE.NAKA).members,
      vm.getGroup(NicoChat.TYPE.BOTTOM).members,
      vm.getGroup(NicoChat.TYPE.TOP).members
    ].flat();

    members.sort(NicoChat.SORT_FUNCTION);

    const html = [];
    html.push(this._buildGroupHtml(members, currentTime));

    const tpl = NicoCommentCss3PlayerView.__TPL__
      .replace('%LAYOUT_CSS%', NicoTextParser.__css__)
      .replace('%OPTION_CSS%', NicoComment.offscreenLayer.optionCss)
      .replace('%CSS%', '')
      .replace('%MSG%', html.join(''));

    console.timeEnd('buildHtml');
    return tpl;
  }
  _buildGroupHtml (m, currentTime = 0) {
    const result = [];

    for (let i = 0, len = m.length; i < len; i++) {
      const chat = m[i];
      const type = chat.type;
      const cssText = NicoChatCss3View.buildChatCss(chat, type, currentTime);
      const element = NicoChatCss3View.buildChatHtml(chat, type, cssText, this.document);
      result.push(element);
    }
    return result.join('\n');
  }
  _buildGroupCss (m, currentTime) {
    const result = [];

    for (let i = 0, len = m.length; i < len; i++) {
      const chat = m[i];
      const type = chat.type;
      result.push(NicoChatCss3View.buildChatCss(chat, type, currentTime));
    }
    return result.join('\n');
  }
  show () {
    if (!this._isShow) {
      this._isShow = true;
      this._lastProgressAt = performance.now();
      this._setStall(!!this._isMediaPlaying && !this._isMediaPlaying());
      this.refresh();
    }
  }
  hide () {
    this.clear();
    this._isShow = false;
  }
  appendTo (node) {
    if (this._msEdge) {
      return;
    } // MS IE/Edge...
    this._node = node;
    node.append(this._view);
  }
  /**
   * exportで、コメントを静的なCSS3アニメーションHTMLとして出力する。
   * 生成されたHTMLを開くだけで、スクリプトもなにもないのに
   * ニコニコ動画のプレイヤーのようにコメントが流れる。 ふしぎ！
   */
  export () {
    return this.buildHtml(0)
      .replace('<html', '<html class="saved"');
  }

  getCurrentScreenHtml () {
    const win = this.window;
    if (!win) {
      return null;
    }
    this.refresh();
    const body = win.document.body;
    body.classList.add('in-capture');
    let html = win.document.querySelector('html').outerHTML;
    body.classList.remove('in-capture');
    html = html
      .replace('<html ', '<html xmlns="http://www.w3.org/1999/xhtml" ')
      .replace(/<meta.*?>/g, '')
      .replace(/data-meta=".*?"/g, '')
      .replace(/<br>/g, '<br/>');
    return html;
  }

  getCurrentScreenSvg () {
    const win = this.window;
    if (!win) {
      return null;
    }

    this.refresh();
    let body = win.document.body;
    body.classList.add('in-capture');
    let style = win.document.querySelector('style').innerHTML;

    const w = 682, h = 382;
    const head =
      (`<svg
  xmlns="http://www.w3.org/2000/svg"
  version="1.1">
`);
    const defs = `
<defs>
  <style type="text/css" id="layoutCss"><![CDATA[
    ${style}

    .nicoChat {
      animation-play-state: paused !important;
    }
  ]]>
  </style>
</defs>
`.trim();

    const textList = [];
    Array.from(win.document.querySelectorAll('.nicoChat')).forEach(chat => {
      let j = JSON.parse(chat.getAttribute('data-meta'));
      chat.removeAttribute('data-meta');
      chat.setAttribute('y', j.ypos);
      let c = chat.outerHTML;
      c = c.replace(/<span/g, '<text');
      c = c.replace(/<\/span>$/g, '</text>');
      c = c.replace(/<(\/?)(span|group|han_group|zen_group|spacer)/g, '<$1tspan');
      c = c.replace(/<br>/g, '<br/>');
      textList.push(c);
    });

    const view =
      (`
<g fill="#00ff00">
  ${textList.join('\n\t')}
</g>

`);

    const foot =
      (`
<g style="background-color: #333; overflow: hidden; width: ${w}; height: ${h}; padding: 0 69px;" class="shadow-dokaben in-capture paused">
  <g id="commentLayerOuter" class="commentLayerOuter" width="682" height="384">
    <g class="commentLayer is-stalled" id="commentLayer" width="544" height="384">
    </g>
  </g>
</g>
</svg> `).trim();

    return `${head}${defs}${view}${foot}`;
  }

}

/* eslint-disable */
startup.add('NicoCommentCss3PlayerView:config', () => {
NicoCommentCss3PlayerView.__TPL__ = ((Config) => {
  let ownerShadowColor = Config.props['commentLayer.ownerCommentShadowColor'];
  ownerShadowColor = ownerShadowColor.replace(/([^a-z^0-9^#])/ig, '');
  let easyCommentOpacity = Config.props['commentLayer.easyCommentOpacity'];
  let aiCommentOpacity = Config.props['commentLayer.aiCommentOpacity'];
  let textShadowColor = '#000';
  // let textShadowColor2 = '#fff';
  let textShadowGray = '#888';
  return (`
<!DOCTYPE html>
<html lang="ja"
 style="background-color: unset !important; background: none !important;"
>
<head>
<meta charset="utf-8">
<title>CommentLayer</title>
<style type="text/css" id="layoutCss">%LAYOUT_CSS%</style>
<style type="text/css" id="optionCss">%OPTION_CSS%</style>
<style type="text/css">
body {
  pointer-events: none;
  user-select: none;
  overflow: hidden;
  margin: 0;
  padding: 0;
  border: 0;
}
body.in-capture .commentLayerOuter {
  overflow: hidden;
  width: 682px;
  height: 384px;
  padding: 0 69px;
}
body.in-capture .commentLayer {
  transform: none !important;
}
.mode-3d .commentLayer {
  perspective: 50px;
}

.saved body {
  pointer-events: auto;
}

.debug .mincho  { background: rgba(128, 0, 0, 0.3); }
.debug .gulim   { background: rgba(0, 128, 0, 0.3); }
.debug .mingLiu { background: rgba(0, 0, 128, 0.3); }

@keyframes fixed {
   0% { opacity: var(--chat-opacity, 1); visibility: visible; }
  95% { opacity: var(--chat-opacity, 1); }
 100% { opacity: 0; visibility: hidden;}
}

@keyframes show-hide {
 0% { visibility: visible; opacity: var(--chat-opacity, 1); }
 /* Chrome 73のバグ？対策 hidden が適用されない */
 95% { visibility: visible; opacity: var(--chat-opacity, 1); }
 100% { visibility: hidden; opacity: 0; }

 /*100% { visibility: hidden; }*/
}

@keyframes dokaben {
  0% {
    visibility: visible;
    transform: translate3d(-50%, 0, 0) perspective(200px) rotateX(90deg) scale(var(--dokaben-scale));
  }
  50% {
    transform: translate3d(-50%, 0, 0) perspective(200px) rotateX(0deg) scale(var(--dokaben-scale));
  }
  90% {
    transform: translate3d(-50%, 0, 0) perspective(200px) rotateX(0deg) scale(var(--dokaben-scale));
  }
  100% {
    visibility: hidden;
    transform: translate3d(-50%, 0, 0) perspective(200px) rotateX(90deg) scale(var(--dokaben-scale));
  }
}

/* Only animate transform so scrolling can continue on the compositor. */
@keyframes idou-props {
  0%   {
    transform: translateX(0);
  }
  100% {
    transform: translateX(var(--chat-trans-x));
  }
}
@keyframes idou-props-scaled {
  0%   {
    transform:
      translateX(0)
      scale(var(--chat-scale-x), var(--chat-scale-y));
  }
  100% {
    transform:
      translateX(var(--chat-trans-x))
      scale(var(--chat-scale-x), var(--chat-scale-y));
  }
}
@keyframes idou-props-scaled-middle {
  0%   {
    transform:
      translateX(0)
      scale(var(--chat-scale-x), var(--chat-scale-y))
      translateY(-50%);
  }
  100% {
    transform:
      translateX(var(--chat-trans-x))
      scale(var(--chat-scale-x), var(--chat-scale-y))
      translateY(-50%);
  }
}

.commentLayerOuter {
  position: fixed;
  top: 50vh;
  left: 50vw;
  width: 672px;
  height: 384px;
  transform: translate3d(-${672 / 2}px, -${384 / 2}px, 0);
  contain: layout style size;
}

.saved .commentLayerOuter {
  background: #333;
  position: absolute;
  top: auto; right: auto; bottom: auto;
  left: 50%;
  transform: translate(-50%, 0);
  contain: layout style size;
  overflow: visible;
}

.commentLayer {
  position: absolute;
  width: 544px;
  height: 384px;
  left: 50%;
  top: 50%;
  will-change: transform;
  transform: translate(-${544 / 2}px, -${384 / 2}px) scale(var(--layer-scale, 1));
  contain: layout style size;
}

.subLayer {
  position: absolute;
  width: 100%;
  height: 100%;
  opacity: 0.7;
  contain: layout style size;
}

.debug .commentLayer {
  outline: 1px solid green;
}

.nicoChat {
  position: absolute;
  display: inline-block;
  line-height: 1.235;
  visibility: hidden;
  text-shadow: 1px 1px 0 ${textShadowColor};
  transform-origin: 0 0;
  animation-timing-function: linear;
  /*animation-fill-mode: forwards;*/
  will-change: transform;
  contain: layout style paint;
  color: #fff;

  /*-webkit-font-smoothing: initial;
  font-smooth: auto;
  text-rendering: optimizeSpeed;
  font-kerning: none;*/
}

.shadow-type2 .nicoChat {
  text-shadow:
     1px  1px 0 rgba(0, 0, 0, 0.5),
    -1px  1px 0 rgba(0, 0, 0, 0.5),
    -1px -1px 0 rgba(0, 0, 0, 0.5),
     1px -1px 0 rgba(0, 0, 0, 0.5);
}

.shadow-type3 .nicoChat {
  text-shadow:
     1px  1px 1px rgba(  0,   0,   0, 0.8),
     0  0 2px rgba(  0,   0,   0, 0.8),
    -1px -1px 1px rgba(128, 128, 128, 0.8);
}

.shadow-stroke .nicoChat {
  text-shadow: none;
  -webkit-text-stroke: 1px rgba(0, 0, 0, 0.7);
  text-stroke:         1px rgba(0, 0, 0, 0.7);
}

/*「RGBは大体　文字200、80、0　縁150,50,0　くらい」らしい*/
.shadow-dokaben .nicoChat.ue,
.shadow-dokaben .nicoChat.shita {
  color: rgb(200, 80, 0);
  font-family: 'dokaben_ver2_1' !important;
  font-weight: bolder;
  animation-name: dokaben !important;
  text-shadow:
    1px  1px 0 rgba(150, 50, 0, 1),
   -1px  1px 0 rgba(150, 50, 0, 1),
   -1px -1px 0 rgba(150, 50, 0, 1),
    1px -1px 0 rgba(150, 50, 0, 1) !important;
  transform-origin: center bottom;
  animation-timing-function: steps(10);
  perspective-origin: center bottom;
}

.shadow-dokaben .nicoChat.ue *,
.shadow-dokaben .nicoChat.shita * {
  font-family: 'dokaben_ver2_1' !important;
}
.shadow-dokaben .nicoChat {
  text-shadow:
     1px  1px 0 rgba(0, 0, 0, 0.5),
    -1px  1px 0 rgba(0, 0, 0, 0.5),
    -1px -1px 0 rgba(0, 0, 0, 0.5),
     1px -1px 0 rgba(0, 0, 0, 0.5);
}


.nicoChat.ue, .nicoChat.shita {
  animation-name: fixed;
  visibility: hidden;
  will-change: transform, opacity;
}

.nicoChat.ue.html5, .nicoChat.shita.html5 {
  animation-name: show-hide;
  animation-timing-function: steps(20, jump-none);
}

.nicoChat.black, .nicoChat.black.fork1 {
  text-shadow:
   -1px -1px 0 ${textShadowGray},
   1px  1px 0 ${textShadowGray};
}

.nicoChat.ue,
.nicoChat.shita {
  display: inline-block;
  text-shadow: 0 0 3px #000;
}
.nicoChat.ue.black,
.nicoChat.shita.black {
  text-shadow: 0 0 3px #fff;
}

.nicoChat .type0655,
.nicoChat .zero_space {
  text-shadow: none;
  -webkit-text-stroke: unset;
  opacity: 0;
}

.nicoChat .han_space,
.nicoChat .zen_space {
  text-shadow: none;
  -webkit-text-stroke: unset;
  opacity: 0;
}

.debug .nicoChat .han_space,
.debug .nicoChat .zen_space {
  text-shadow: none;
  -webkit-text-stroke: unset;
  color: yellow;
  background: #fff;
  opacity: 0.3;
}

.debug .nicoChat .tab_space {
  text-shadow: none;
  -webkit-text-stroke: unset;
  background: #ff0;
  opacity: 0.3;
}

.nicoChat .invisible_code {
  text-shadow: none;
  -webkit-text-stroke: unset;
  opacity: 0;
}

.nicoChat .zero_space {
  text-shadow: none;
  -webkit-text-stroke: unset;
  opacity: 0;
}

.debug .nicoChat .zero_space {
  display: inline;
  position: absolute;
}
.debug .html5_zen_space {
  color: #888;
  opacity: 0.5;
}

.nicoChat .fill_space, .nicoChat .html5_fill_space {
  text-shadow: none;
  -webkit-text-stroke: unset !important;
  text-stroke: unset !important;
  background: currentColor;
}

.nicoChat .mesh_space {
  text-shadow: none;
  -webkit-text-stroke: unset;
}

.nicoChat .block_space, .nicoChat .html5_block_space {
  text-shadow: none;
}

.debug .nicoChat.ue {
  text-decoration: overline;
}

.debug .nicoChat.shita {
  text-decoration: underline;
}

.nicoChat.mine {
  border: 1px solid yellow;
}
/* Task1161・1162: 自分のコメント・ニコったコメントの枠を消す（両方に当たるコメントは、残す方の色にする） */
.is-noMineBorder .nicoChat.mine:not(.nicotta) {
  border-color: transparent;
}
.is-noNicoruBorder .nicoChat.nicotta {
  border-color: transparent;
}
.is-noNicoruBorder .nicoChat.nicotta.mine {
  border-color: yellow;
}
.is-noMineBorder.is-noNicoruBorder .nicoChat.mine {
  border-color: transparent;
}
.nicoChat.nicotta {
  border: 1px solid orange;
}

.nicoChat.updating {
  border: 1px dotted;
}

.nicoChat.fork1 {
  text-shadow:
   1px 1px 0 ${ownerShadowColor},
   -1px -1px 0 ${ownerShadowColor};
  -webkit-text-stroke: unset;
}
.nicoChat.ue.fork1,
.nicoChat.shita.fork1 {
  display: inline-block;
  text-shadow: 0 0 3px ${ownerShadowColor};
  -webkit-text-stroke: unset;
}

.nicoChat.fork2 {
  opacity: calc(var(--easy-comment-opacity, ${easyCommentOpacity}) * var(--chat-opacity, 1)) !important;
}

.nicoChat.fork3 {
  opacity: calc(var(--ai-comment-opacity, ${aiCommentOpacity}) * var(--chat-opacity, 1)) !important;
}

.nicoChat.blink {
  border: 1px solid #f00;
}

.nicoChat.subThread {
  filter: opacity(0.7);
}

@keyframes spin {
  0%   { transform: rotate(0deg); }
  100% { transform: rotate(3600deg); }
}

.nicoChat.updating::before {
  content: '❀';
  opacity: 0.8;
  color: #f99;
  display: inline-block;
  text-align: center;
  animation-name: spin;
  animation-iteration-count: infinite;
  animation-duration: 10s;
}

.nicoChat.updating::after {
  content: ' 通信中...';
  font-size: 50%;
  opacity: 0.8;
  color: #ccc;
}

.nicoChat.updating::after {
  animation-direction: alternate;
}

.nicoChat.fail {
  border: 1px dotted red;
  text-decoration: line-through;
}

.nicoChat.fail:after {
  content: ' 投稿失敗...';
  text-decoration: none;
  font-size: 80%;
  opacity: 0.8;
  color: #ccc;
}

.debug .nicoChat {
  outline: 1px outset;
}

spacer {
  visibility: hidden;
}
.debug spacer {
  visibility: visible;
  outline: 3px dotted orange;
}

.is-stalled *,
.paused *{
  animation-play-state: paused !important;
}

</style>
<style id="nicoChatAnimationDefinition">
%CSS%
</style>
</head>
<body style="background-color: unset !important; background: none !important;">
<div hidden="true" id="keyframesContainer"></div>
<div id="commentLayerOuter" class="commentLayerOuter">
<div class="commentLayer" id="commentLayer">%MSG%</div>
</div>
</body></html>
  `).trim();
})(Config);
});

//===END===

export {NicoCommentCss3PlayerView};
