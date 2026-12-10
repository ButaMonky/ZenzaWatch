// GENERATED FROM tools/typescript-stage1/nico-src/lodashLite.ts (Task1182). Edit the .ts and run npm run nico:sync.
//===BEGIN===
/**
 * Task1182: 外部の lodash 4（@require、約73KB）を外し、ZenzaWatch が実際に使う関数だけを
 * 同梱する。動きは lodash 4.17 と同じになるように作ってある（debounce/throttle は
 * lodash の仕組みをそのまま移植）。ページ側の window._ には触らない。
 */
const ZenzaLodash = (() => {
    const now = () => Date.now();
    const debounce = (func, wait = 0, options = {}) => {
        let lastArgs, lastThis, result, timerId, lastCallTime;
        let lastInvokeTime = 0;
        wait = +wait || 0;
        const leading = !!options.leading;
        const maxing = 'maxWait' in options && options.maxWait !== undefined;
        const maxWait = maxing ? Math.max(+(options.maxWait ?? 0) || 0, wait) : 0;
        const trailing = 'trailing' in options ? !!options.trailing : true;
        const invokeFunc = (time) => {
            const args = lastArgs, thisArg = lastThis;
            lastArgs = lastThis = undefined;
            lastInvokeTime = time;
            result = func.apply(thisArg, args);
            return result;
        };
        const remainingWait = (time) => {
            const sinceCall = time - (lastCallTime ?? 0), sinceInvoke = time - lastInvokeTime;
            const waiting = wait - sinceCall;
            return maxing ? Math.min(waiting, maxWait - sinceInvoke) : waiting;
        };
        const shouldInvoke = (time) => {
            const sinceCall = time - (lastCallTime ?? 0), sinceInvoke = time - lastInvokeTime;
            return lastCallTime === undefined || sinceCall >= wait || sinceCall < 0 || (maxing && sinceInvoke >= maxWait);
        };
        const trailingEdge = (time) => {
            timerId = undefined;
            if (trailing && lastArgs) {
                return invokeFunc(time);
            }
            lastArgs = lastThis = undefined;
            return result;
        };
        const timerExpired = () => {
            const time = now();
            if (shouldInvoke(time)) {
                return trailingEdge(time);
            }
            timerId = setTimeout(timerExpired, remainingWait(time));
            return undefined;
        };
        const leadingEdge = (time) => {
            lastInvokeTime = time;
            timerId = setTimeout(timerExpired, wait);
            return leading ? invokeFunc(time) : result;
        };
        const debounced = function (...args) {
            const time = now(), isInvoking = shouldInvoke(time);
            lastArgs = args;
            lastThis = this;
            lastCallTime = time;
            if (isInvoking) {
                if (timerId === undefined) {
                    return leadingEdge(lastCallTime);
                }
                if (maxing) {
                    clearTimeout(timerId);
                    timerId = setTimeout(timerExpired, wait);
                    return invokeFunc(lastCallTime);
                }
            }
            if (timerId === undefined) {
                timerId = setTimeout(timerExpired, wait);
            }
            return result;
        };
        debounced.cancel = () => {
            if (timerId !== undefined) {
                clearTimeout(timerId);
            }
            lastInvokeTime = 0;
            lastArgs = lastCallTime = lastThis = timerId = undefined;
        };
        debounced.flush = () => timerId === undefined ? result : trailingEdge(now());
        return debounced;
    };
    const throttle = (func, wait = 0, options = {}) => debounce(func, wait, {
        leading: 'leading' in options ? !!options.leading : true,
        maxWait: wait,
        trailing: 'trailing' in options ? !!options.trailing : true
    });
    const hasOwn = (object, key) => object != null && Object.prototype.hasOwnProperty.call(object, key);
    const isObject = (value) => value != null && (typeof value === 'object' || typeof value === 'function');
    const tag = (value) => Object.prototype.toString.call(value);
    const isNumber = (value) => typeof value === 'number' || (typeof value === 'object' && value !== null && tag(value) === '[object Number]');
    const isBoolean = (value) => value === true || value === false || (typeof value === 'object' && value !== null && tag(value) === '[object Boolean]');
    const isFunction = (value) => typeof value === 'function';
    const toArray = (collection) => collection == null ? [] : Array.isArray(collection) ? collection : Object.values(collection);
    // lodash 4 の compareAscending をそのまま移植（undefined・null・NaN・シンボルの並び順も同じ）
    const compareAscending = (value, other) => {
        if (value !== other) {
            const valIsDefined = value !== undefined, valIsNull = value === null, valIsReflexive = value === value, valIsSymbol = typeof value === 'symbol';
            const othIsDefined = other !== undefined, othIsNull = other === null, othIsReflexive = other === other, othIsSymbol = typeof other === 'symbol';
            const v = value, o = other;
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
    const toIteratee = (iteratee) => typeof iteratee === 'function' ? iteratee : iteratee == null ? ((v) => v) : ((v) => v == null ? undefined : v[iteratee]);
    const sortBy = (collection, ...iteratees) => {
        const list = iteratees.flat().map(it => toIteratee(it));
        if (!list.length) {
            list.push((v) => v);
        }
        return toArray(collection)
            .map((value, index) => ({ value, index, keys: list.map(fn => fn(value)) }))
            .sort((a, b) => {
            for (let i = 0; i < a.keys.length; i++) {
                const c = compareAscending(a.keys[i], b.keys[i]);
                if (c) {
                    return c;
                }
            }
            return a.index - b.index;
        })
            .map(entry => entry.value);
    };
    const shuffle = (collection) => {
        const result = [...toArray(collection)];
        for (let i = result.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [result[i], result[j]] = [result[j], result[i]];
        }
        return result;
    };
    const defaults = (target, ...sources) => {
        const object = Object(target);
        for (const source of sources) {
            if (source == null) {
                continue;
            }
            for (const key in source) {
                const value = object[key];
                if (value === undefined || (value === Object.prototype[key] && !hasOwn(object, key))) {
                    object[key] = source[key];
                }
            }
        }
        return object;
    };
    // lodash 4 の sortedLastIndex（数の配列で使う。null とシンボルは「より大きい」扱い）
    const sortedLastIndex = (array, value) => {
        let low = 0, high = array == null ? 0 : array.length;
        while (low < high) {
            const mid = (low + high) >>> 1;
            const computed = array[mid];
            if (computed !== null && typeof computed !== 'symbol' && computed <= value) {
                low = mid + 1;
            }
            else {
                high = mid;
            }
        }
        return high;
    };
    const pull = (array, ...values) => {
        if (!array || !array.length || !values.length) {
            return array;
        }
        let w = 0;
        for (let r = 0; r < array.length; r++) {
            if (!values.some(v => v === array[r] || (v !== v && array[r] !== array[r]))) {
                array[w++] = array[r];
            }
        }
        array.length = w;
        return array;
    };
    const size = (collection) => {
        if (collection == null) {
            return 0;
        }
        if (typeof collection === 'string' || Array.isArray(collection)) {
            return collection.length;
        }
        if (tag(collection) === '[object Map]' || tag(collection) === '[object Set]') {
            return collection.size;
        }
        return Object.keys(collection).length;
    };
    const indexOf = (array, value, fromIndex = 0) => {
        const length = array == null ? 0 : array.length;
        if (!length) {
            return -1;
        }
        let index = Math.trunc(+fromIndex || 0);
        if (index < 0) {
            index = Math.max(length + index, 0);
        }
        for (; index < length; index++) {
            if (array[index] === value || (value !== value && array[index] !== array[index])) {
                return index;
            }
        }
        return -1;
    };
    return Object.freeze({
        VERSION: 'zenza-lite-1',
        debounce, throttle,
        noop: () => undefined,
        isNumber, isBoolean, isFunction, isObject,
        isArray: Array.isArray,
        compact: (array) => array == null ? [] : array.filter(Boolean),
        uniq: (array) => array == null ? [] : [...new Set(array)],
        sortBy, shuffle, defaults, sortedLastIndex, pull, size, indexOf,
        has: (object, path) => {
            const keys = Array.isArray(path) ? path : String(path).split('.');
            let current = object;
            for (const key of keys) {
                if (!hasOwn(current, key)) {
                    return false;
                }
                current = current[key];
            }
            return true;
        },
        each: (collection, iteratee) => {
            if (Array.isArray(collection)) {
                for (let i = 0; i < collection.length; i++) {
                    if (iteratee(collection[i], i, collection) === false) {
                        break;
                    }
                }
            }
            else if (collection != null) {
                const record = collection;
                for (const key of Object.keys(record)) {
                    if (iteratee(record[key], key, record) === false) {
                        break;
                    }
                }
            }
            return collection;
        }
    });
})();
//===END===
export {
  ZenzaLodash
};
