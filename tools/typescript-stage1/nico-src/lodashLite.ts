/**
 * Canonical TypeScript source for packages/lib/src/infra/lodashLite.js (Task1182).
 */
type LodashSubset = import('./shared-types/Lodash').LodashSubset;
type AnyFn = (...args: never[]) => unknown;
type Dict = Record<PropertyKey, unknown>;

/**
 * Task1182: 外部の lodash 4（@require、約73KB）を外し、ZenzaWatch が実際に使う関数だけを
 * 同梱する。動きは lodash 4.17 と同じになるように作ってある（debounce/throttle は
 * lodash の仕組みをそのまま移植）。ページ側の window._ には触らない。
 */
const ZenzaLodash: LodashSubset = (() => {
  const now = () => Date.now();
  const debounce = <F extends AnyFn>(func: F, wait = 0, options: {leading?: boolean | undefined; trailing?: boolean | undefined; maxWait?: number | undefined} = {}) => {
    type R = ReturnType<F> | undefined;
    let lastArgs: Parameters<F> | undefined, lastThis: unknown, result: R, timerId: ReturnType<typeof setTimeout> | undefined, lastCallTime: number | undefined;
    let lastInvokeTime = 0;
    wait = +wait || 0;
    const leading = !!options.leading;
    const maxing = 'maxWait' in options && options.maxWait !== undefined;
    const maxWait = maxing ? Math.max(+(options.maxWait ?? 0) || 0, wait) : 0;
    const trailing = 'trailing' in options ? !!options.trailing : true;
    const invokeFunc = (time: number): R => {
      const args = lastArgs, thisArg = lastThis;
      lastArgs = lastThis = undefined;
      lastInvokeTime = time;
      result = func.apply(thisArg, args as Parameters<F>) as R;
      return result;
    };
    const remainingWait = (time: number) => {
      const sinceCall = time - (lastCallTime ?? 0), sinceInvoke = time - lastInvokeTime;
      const waiting = wait - sinceCall;
      return maxing ? Math.min(waiting, maxWait - sinceInvoke) : waiting;
    };
    const shouldInvoke = (time: number) => {
      const sinceCall = time - (lastCallTime ?? 0), sinceInvoke = time - lastInvokeTime;
      return lastCallTime === undefined || sinceCall >= wait || sinceCall < 0 || (maxing && sinceInvoke >= maxWait);
    };
    const trailingEdge = (time: number): R => {
      timerId = undefined;
      if (trailing && lastArgs) { return invokeFunc(time); }
      lastArgs = lastThis = undefined;
      return result;
    };
    const timerExpired = (): R => {
      const time = now();
      if (shouldInvoke(time)) { return trailingEdge(time); }
      timerId = setTimeout(timerExpired, remainingWait(time));
      return undefined;
    };
    const leadingEdge = (time: number): R => {
      lastInvokeTime = time;
      timerId = setTimeout(timerExpired, wait);
      return leading ? invokeFunc(time) : result;
    };
    const debounced = function (this: unknown, ...args: Parameters<F>): R {
      const time = now(), isInvoking = shouldInvoke(time);
      lastArgs = args;
      lastThis = this;
      lastCallTime = time;
      if (isInvoking) {
        if (timerId === undefined) { return leadingEdge(lastCallTime); }
        if (maxing) {
          clearTimeout(timerId);
          timerId = setTimeout(timerExpired, wait);
          return invokeFunc(lastCallTime);
        }
      }
      if (timerId === undefined) { timerId = setTimeout(timerExpired, wait); }
      return result;
    };
    debounced.cancel = () => {
      if (timerId !== undefined) { clearTimeout(timerId); }
      lastInvokeTime = 0;
      lastArgs = lastCallTime = lastThis = timerId = undefined;
    };
    debounced.flush = () => timerId === undefined ? result : trailingEdge(now());
    return debounced;
  };
  const throttle = <F extends AnyFn>(func: F, wait = 0, options: {leading?: boolean | undefined; trailing?: boolean | undefined} = {}) => debounce(func, wait, {
    leading: 'leading' in options ? !!options.leading : true,
    maxWait: wait,
    trailing: 'trailing' in options ? !!options.trailing : true
  });
  const hasOwn = (object: unknown, key: PropertyKey): boolean => object != null && Object.prototype.hasOwnProperty.call(object, key);
  const isObject = (value: unknown): value is object => value != null && (typeof value === 'object' || typeof value === 'function');
  const tag = (value: unknown) => Object.prototype.toString.call(value);
  const isNumber = (value: unknown): value is number => typeof value === 'number' || (typeof value === 'object' && value !== null && tag(value) === '[object Number]');
  const isBoolean = (value: unknown): value is boolean => value === true || value === false || (typeof value === 'object' && value !== null && tag(value) === '[object Boolean]');
  const isFunction = (value: unknown): value is (...args: unknown[]) => unknown => typeof value === 'function';
  const toArray = <T>(collection: readonly T[] | Record<string, T> | null | undefined): readonly T[] => collection == null ? [] : Array.isArray(collection) ? collection : Object.values(collection);
  // lodash 4 の compareAscending をそのまま移植（undefined・null・NaN・シンボルの並び順も同じ）
  const compareAscending = (value: unknown, other: unknown): number => {
    if (value !== other) {
      const valIsDefined = value !== undefined, valIsNull = value === null, valIsReflexive = value === value, valIsSymbol = typeof value === 'symbol';
      const othIsDefined = other !== undefined, othIsNull = other === null, othIsReflexive = other === other, othIsSymbol = typeof other === 'symbol';
      const v = value as number, o = other as number;
      if ((!othIsNull && !othIsSymbol && !valIsSymbol && v > o) ||
          (valIsSymbol && othIsDefined && othIsReflexive && !othIsNull && !othIsSymbol) ||
          (valIsNull && othIsDefined && othIsReflexive) ||
          (!valIsDefined && othIsReflexive) ||
          !valIsReflexive) {
        return 1;
      }
      if ((!valIsNull && !valIsSymbol && !othIsSymbol && v < o) ||
          (othIsSymbol && valIsDefined && valIsReflexive && !valIsNull && !valIsSymbol) ||
          (othIsNull && valIsDefined && valIsReflexive) ||
          (!othIsDefined && valIsReflexive) ||
          !othIsReflexive) {
        return -1;
      }
    }
    return 0;
  };
  const toIteratee = <T>(iteratee: ((value: T) => unknown) | string | null | undefined): ((value: T) => unknown) => typeof iteratee === 'function' ? iteratee : iteratee == null ? ((v: T) => v) : ((v: T) => v == null ? undefined : (v as Dict)[iteratee]);
  const sortBy = <T>(collection: readonly T[] | null | undefined, ...iteratees: (((value: T) => unknown) | string | (((value: T) => unknown) | string)[])[]): T[] => {
    const list = iteratees.flat().map(it => toIteratee<T>(it));
    if (!list.length) { list.push((v: T) => v); }
    return toArray(collection)
      .map((value, index) => ({value, index, keys: list.map(fn => fn(value))}))
      .sort((a, b) => {
        for (let i = 0; i < a.keys.length; i++) {
          const c = compareAscending(a.keys[i], b.keys[i]);
          if (c) { return c; }
        }
        return a.index - b.index;
      })
      .map(entry => entry.value);
  };
  const shuffle = <T>(collection: readonly T[] | null | undefined): T[] => {
    const result = [...toArray(collection)];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j] as T, result[i] as T];
    }
    return result;
  };
  const defaults = <T extends object, S extends object>(target: T, ...sources: S[]): T & S => {
    const object = Object(target) as Dict;
    for (const source of sources) {
      if (source == null) { continue; }
      for (const key in source) {
        const value = object[key];
        if (value === undefined || (value === (Object.prototype as unknown as Dict)[key] && !hasOwn(object, key))) {
          object[key] = (source as Dict)[key];
        }
      }
    }
    return object as T & S;
  };
  // lodash 4 の sortedLastIndex（数の配列で使う。null とシンボルは「より大きい」扱い）
  const sortedLastIndex = <T>(array: readonly T[] | null | undefined, value: T): number => {
    let low = 0, high = array == null ? 0 : array.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      const computed = (array as readonly T[])[mid] as unknown;
      if (computed !== null && typeof computed !== 'symbol' && (computed as number) <= (value as unknown as number)) { low = mid + 1; } else { high = mid; }
    }
    return high;
  };
  const pull = <T>(array: T[], ...values: T[]): T[] => {
    if (!array || !array.length || !values.length) { return array; }
    let w = 0;
    for (let r = 0; r < array.length; r++) {
      if (!values.some(v => v === array[r] || (v !== v && array[r] !== array[r]))) { array[w++] = array[r] as T; }
    }
    array.length = w;
    return array;
  };
  const size = (collection: unknown): number => {
    if (collection == null) { return 0; }
    if (typeof collection === 'string' || Array.isArray(collection)) { return collection.length; }
    if (tag(collection) === '[object Map]' || tag(collection) === '[object Set]') { return (collection as {size: number}).size; }
    return Object.keys(collection as object).length;
  };
  const indexOf = <T>(array: readonly T[] | null | undefined, value: T, fromIndex = 0): number => {
    const length = array == null ? 0 : array.length;
    if (!length) { return -1; }
    let index = Math.trunc(+fromIndex || 0);
    if (index < 0) { index = Math.max(length + index, 0); }
    for (; index < length; index++) {
      if ((array as readonly T[])[index] === value || (value !== value && (array as readonly T[])[index] !== (array as readonly T[])[index])) { return index; }
    }
    return -1;
  };
  return Object.freeze({
    VERSION: 'zenza-lite-1',
    debounce, throttle,
    noop: () => undefined,
    isNumber, isBoolean, isFunction, isObject,
    isArray: Array.isArray,
    compact: <T>(array: readonly (T | null | undefined | false | 0 | '')[] | null | undefined): T[] => array == null ? [] : array.filter(Boolean) as T[],
    uniq: <T>(array: readonly T[]): T[] => array == null ? [] : [...new Set(array)],
    sortBy, shuffle, defaults, sortedLastIndex, pull, size, indexOf,
    has: (object: unknown, path: string | readonly string[]): boolean => {
      const keys: readonly string[] = Array.isArray(path) ? path : String(path).split('.');
      let current: unknown = object;
      for (const key of keys) {
        if (!hasOwn(current, key)) { return false; }
        current = (current as Dict)[key];
      }
      return true;
    },
    each: <T>(collection: readonly T[], iteratee: (value: T, index: number, collection: readonly T[]) => unknown): readonly T[] => {
      if (Array.isArray(collection)) {
        for (let i = 0; i < collection.length; i++) { if (iteratee(collection[i] as T, i, collection) === false) { break; } }
      } else if (collection != null) {
        const record = collection as unknown as Dict;
        for (const key of Object.keys(record)) { if ((iteratee as unknown as (v: unknown, k: string, c: unknown) => unknown)(record[key], key, record) === false) { break; } }
      }
      return collection;
    }
  });
})();
export {ZenzaLodash};
