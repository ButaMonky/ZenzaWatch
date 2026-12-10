/**
 * Canonical TypeScript source for src/util.js (Task1179).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules
declare const BaseViewComponent: typeof import('./BaseViewComponent').BaseViewComponent;
declare const Config: import('./shared-types/ZenzaConfig').ZenzaConfig;
declare const Emitter: typeof import('./Emitter').Emitter;
declare const FrameLayer: typeof import('./FrameLayer').FrameLayer;
declare const Fullscreen: typeof import('./Fullscreen').Fullscreen;
declare const MylistPocketDetector: typeof import('./MylistPocketDetector').MylistPocketDetector;
declare const NicoQuery: typeof import('./NicoQuery').NicoQuery;
declare const PlayerSession: typeof import('./PlayerSession').PlayerSession;
declare const PopupMessage: typeof import('./PopupMessage').PopupMessage;
declare const RequestAnimationFrame: Loose;
declare const ShortcutKeyEmitter: typeof import('./ShortcutKeyEmitter').ShortcutKeyEmitter;
declare const StyleSwitcher: unknown;
declare const VideoCaptureUtil: typeof import('./VideoCaptureUtil').VideoCaptureUtil;
declare const VideoItemObserver: typeof import('./VideoItemObserver').VideoItemObserver;
declare const WatchPageHistory: typeof import('./WatchPageHistory').WatchPageHistory;
declare const ZenzaWatch: Loose;
declare const _: import('./shared-types/Lodash').LodashSubset;
declare const bounce: typeof import('./bounce').bounce;
declare const createVideoElement: typeof import('./createVideoElement').createVideoElement;
declare const css: typeof import('./css').css;
declare const dimport: typeof import('./dimport').dimport;
declare const domEvent: typeof import('./domEvent').domEvent;
declare const env: typeof import('./env').env;
declare const messageUtil: typeof import('./messageUtil').messageUtil;
declare const netUtil: typeof import('./netUtil').netUtil;
declare const nicoUtil: typeof import('./nicoUtil').nicoUtil;
declare const reg: typeof import('./reg').reg;
declare const saveMymemory: typeof import('./saveMymemory').saveMymemory;
declare const sleep: typeof import('./sleep').sleep;
declare const speech: typeof import('./speech').speech;
declare const startup: typeof import('./ZenzaContext').startup;
declare const textUtil: typeof import('./textUtil').textUtil;
declare const uQuery: typeof import('./uQuery').uQuery;
declare const watchResize: typeof import('./watchResize').watchResize;
// Task1179: util.js の //===BEGIN=== より前（JS のまま残る前置き）で宣言している名前
declare const util: import('./shared-types/ZenzaUtil').ZenzaUtil;
declare let console: Loose;

util.reg = reg;
//@require PopupMessage

const AsyncEmitter = (() => {
  // 過渡期の措置
  const emitter = function () {
  };
  emitter.prototype.on = Emitter.prototype.on;
  emitter.prototype.once = Emitter.prototype.once;
  emitter.prototype.off = Emitter.prototype.off;
  emitter.prototype.clear = Emitter.prototype.clear;
  emitter.prototype.emit = Emitter.prototype.emit;
  emitter.prototype.emitAsync = Emitter.prototype.emitAsync;
  return emitter;
})();
startup.add('util:async-emitter', () => {
(ZenzaWatch ? ZenzaWatch.lib : {}).AsyncEmitter = AsyncEmitter;
});

//@require Fullscreen
util.fullscreen = Fullscreen;


const dummyConsole = {};
window.console.timeLog || (window.console.timeLog = () => {});
for (const k of Object.keys(window.console)) {
  if (typeof (window.console as Loose)[k] !== 'function') {continue;}
  (dummyConsole as Loose)[k] = _.noop;
}
['assert', 'error', 'warn'].forEach(k =>
  (dummyConsole as Loose)[k] = (window.console as Loose)[k].bind(window.console));

// Config.props is set asynchronously (DataStorage's constructor assigns it
// inside `this.restore().then(...)`). In production, src/_template.js does
// `await Config.promise('restore')` before this module ever loads, so
// Config.props is always populated here. Node's synchronous require chain
// has no such ordering guarantee (see docs/design-pack/29_TASK_021_CONFIG_PROPS_RACE.md),
// so guard against Config.props still being undefined rather than throwing.
startup.add('util:console', () => {
console = (Config.props && Config.props.debug) ? window.console : dummyConsole;
Config.onkey('debug', (v?: Loose) => console = v ? window.console : dummyConsole);
});



//@require css
Object.assign(util, css);
//@require textUtil
Object.assign(util, textUtil);

//@require nicoUtil
Object.assign(util, nicoUtil);

//@require messageUtil
Object.assign(util, messageUtil);

//@require PlayerSession

//@require WatchPageHistory

//@require env
Object.assign(util, env);

//@require Clipboard
util.copyToClipBoard = (Clipboard as Loose).copyText;

//@require netUtil
Object.assign(util, netUtil);

//@require VideoCaptureUtil
util.videoCapture = VideoCaptureUtil.capture;
util.capTube = VideoCaptureUtil.capTube;

//@require saveMymemory
util.saveMymemory = saveMymemory;

//@require speech
util.speak = speech.speak;
//@require watchResize
util.watchResize = watchResize;

util.sortedLastIndex = (arr?: Loose, value?: Loose) => {
  let head = 0;
  let tail = arr.length;
  while (head < tail) {
    let p = Math.floor((head + tail) / 2);
    let v = arr[p];
    if (v <= value) {
      head = p + 1;
    } else {
      tail = p;
    }
  }
  return tail;
};

//@require createVideoElement
util.createVideoElement = createVideoElement;

//@require domEvent
Object.assign(util, domEvent);


util.$ = uQuery;
util.createDom = util.$.html;
util.isTL = util.$.isTL;

//@require ShortcutKeyEmitter

//@require RequestAnimationFrame
util.RequestAnimationFrame = RequestAnimationFrame;

//@require FrameLayer

//@require MylistPocketDetector
//@require BaseViewComponent
//@require StyleSwitcher
util.StyleSwitcher = StyleSwitcher;
util.dimport = dimport;
//@require VideoItemObserver
util.VideoItemObserver = VideoItemObserver;
//@require NicoQuery
util.NicoQuery = NicoQuery;
//@require sleep
util.sleep = sleep;
//@require bounce
util.bounce = bounce;

export {
  util,
  console,
  Config,
  Fullscreen,
  AsyncEmitter,
  ShortcutKeyEmitter,
  PopupMessage,
  PlayerSession,
  WatchPageHistory,
  RequestAnimationFrame,
  FrameLayer,
  MylistPocketDetector,
  VideoCaptureUtil,
  BaseViewComponent
};
