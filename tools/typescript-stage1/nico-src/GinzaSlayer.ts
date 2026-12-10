/**
 * Canonical TypeScript source for src/GinzaSlayer.js (Task1179).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules
declare const nicoUtil: typeof import('./nicoUtil').nicoUtil;
declare const uq: typeof import('./uQuery').uq;

const initializeGinzaSlayer = (dialog?: Loose, query?: Loose) => {
  uq('.notify_update_flash_playerm, #external_nicoplayer').remove();
  const watchId = nicoUtil.getWatchId();
  const options = {};
  if (!isNaN(query.from)) {
    (options as Loose).currentTime = (parseFloat as Loose)(query.from, 10);
  }

  const v = document.querySelector('#MainVideoPlayer video');
  v && (v as Loose).pause();
  dialog.open(watchId, options);
};

export {initializeGinzaSlayer};
