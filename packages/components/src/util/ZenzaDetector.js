import {Emitter} from '../../../../src/baselib.js';
import {MylistPocketDetector} from '../../../zenza/src/init/MylistPocketDetector';
// GENERATED FROM tools/typescript-stage1/nico-src/ZenzaDetector.ts (Task1179). Edit the .ts and run npm run nico:sync.
//===BEGIN===
const ZenzaDetector = (() => {
    const promise = (window.ZenzaWatch && window.ZenzaWatch.ready) ?
        Promise.resolve(window.ZenzaWatch) :
        new Promise(resolve => {
            [window, (document.body || document.documentElement)]
                .forEach(e => e.addEventListener('ZenzaWatchInitialize', () => {
                resolve(window.ZenzaWatch);
            }));
        });
    return { detect: () => promise };
})();
//===END===
export {
  ZenzaDetector,
  MylistPocketDetector
};
