/**
 * Canonical TypeScript source for packages/components/src/util/ZenzaDetector.js (Task1179).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules
declare const MylistPocketDetector: typeof import('./MylistPocketDetector').MylistPocketDetector;


const ZenzaDetector = (() => {
  const promise =
    ((window as Loose).ZenzaWatch && (window as Loose).ZenzaWatch.ready) ?
      Promise.resolve((window as Loose).ZenzaWatch) :
      new Promise(resolve => {
        [window, (document.body || document.documentElement)]
          .forEach(e => e.addEventListener('ZenzaWatchInitialize', () => {
            resolve((window as Loose).ZenzaWatch);
          }));
      });
  return {detect: () => promise};
})();

export {ZenzaDetector, MylistPocketDetector};
