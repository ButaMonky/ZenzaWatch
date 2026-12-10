/**
 * Canonical TypeScript source for packages/components/src/dll.js (Task1180).
 */
/**
 * Values that come from raw API/DOM records or from modules that are still JS; this one
 * documented loose alias covers them.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
// legacy-to-ts: names provided by other bundled modules
declare const classMap: unknown;
declare const dll: Loose;
declare const lit: unknown;
declare const repeat: unknown;

dll.lit = lit;
dll.directives.repeat = repeat;
dll.directives.classMap = classMap;

export {dll};
