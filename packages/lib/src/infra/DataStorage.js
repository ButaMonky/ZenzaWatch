import {Emitter} from '../Emitter';
import {objUtil} from './objUtil';
import {Observable} from './Observable';
import {bounce} from './bounce';
import {dimport} from './dimport';
import {global} from '../../../../src/ZenzaWatchIndex';
// GENERATED FROM tools/typescript-stage1/nico-src/DataStorage.ts (Task1178). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require Observable
//@require bounce
class DataStorage {
    static create(defaultData, options = {}) {
        return new DataStorage(defaultData, options);
        // const {StorageArea} = dimport('std:kv-storage').catch(() => null);
        // if (!StorageArea) {
        //   return new DataStorage(defaultData, options);
        // } else {
        //   options.dbStorage = new DataStorage(defaultData, {...options});
        //   options.storage = new StorageArea(options.PREFIX || global.PRODUCT);
        //   return new DataStorage(defaultData, options);
        // }
    }
    static clone(dataStorage) {
        const options = {
            prefix: dataStorage.prefix,
            storage: dataStorage.storage,
            ignoreExportKeys: dataStorage.options.ignoreExportKeys,
            readonly: dataStorage.readonly,
            normalizeImport: dataStorage.options.normalizeImport,
            validateImport: dataStorage.options.validateImport,
            preserveInvalidKeys: dataStorage.options.preserveInvalidKeys
        };
        return DataStorage.create(dataStorage.default, options);
    }
    constructor(defaultData, options = {}) {
        this.options = options;
        this.default = defaultData;
        this._data = Object.assign({}, defaultData);
        this.prefix = `${options.prefix || 'DATA'}_`;
        this.storage = options.storage || localStorage;
        this._ignoreExportKeys = options.ignoreExportKeys || [];
        this.readonly = options.readonly;
        this.silently = false;
        this._changed = new Map();
        this._onChange = bounce.time(this._onChange.bind(this));
        objUtil.bridge(this, new Emitter());
        this.restoreError = null;
        this.restore().catch(error => {
            // Storage access may be denied before any properties can be restored.
            // Keep boot readiness usable with defaults rather than hanging forever.
            this.restoreError = error;
            this._data = Object.assign({}, defaultData);
            window.console.error('DataStorage restore failed; using defaults', { name: error && error.name });
        }).then(() => {
            this.props = this._makeProps(defaultData);
            this.emitResolve('restore');
        });
        this.logger = (self || window).console;
        this.consoleSubscriber = {
            next: (v, ...args) => this.logger.log('next', v, ...args),
            error: (e, ...args) => this.logger.warn('error', e, ...args),
            complete: (c, ...args) => this.logger.log('complete', c, ...args)
        };
    }
    /**
     * Config.props の入れ子のアクセサ（props.playlist.prefetchAhead.window など）を作る。
     * Task1059: 以前は名前空間の中のキー1つごとに同じ名前空間を作り直していたため、
     * 入れ子が深いほど指数的に遅くなり、起動時に 0.1〜0.35 秒画面が固まっていた。
     * 各名前空間を1回だけ作る。結果（プロパティ名・順序・列挙可否・値）は以前と同じ。
     * 名前空間の判定も includes（途中一致）から startsWith（先頭一致）に直した。
     * Task1182: さらに、キーの並べ替えは最初の1回だけにし、子の名前空間には当てはまるキーだけを渡す
     * （以前は名前空間ごとに全キーを並べ替え直していて、起動時に約12ms かかっていた）。結果は同じ。
     */
    _makeProps(defaultData = {}, namespace = '', sortedKeys = Object.keys(defaultData).sort()) {
        const prefix = namespace ? `${namespace}.` : '';
        const self = this;
        const ignore = new Set(this._ignoreExportKeys);
        const props = {};
        const def = {};
        const children = [];
        const childKeys = new Map();
        for (const key of sortedKeys) {
            if (!key.startsWith(prefix)) {
                continue;
            }
            const k = key.slice(prefix.length);
            const dot = k.indexOf('.');
            if (dot >= 0) {
                const ns = k.slice(0, dot);
                let list = childKeys.get(ns);
                if (!list) {
                    children.push(ns);
                    childKeys.set(ns, list = []);
                }
                list.push(key);
            }
            def[k] = {
                enumerable: !ignore.has(key),
                get() { return self.getValue(key); },
                set(v) { self.setValue(key, v); }
            };
        }
        for (const ns of children) {
            props[ns] = this._makeProps(defaultData, `${prefix}${ns}`, childKeys.get(ns));
        }
        Object.defineProperties(props, def);
        return props;
    }
    _onChange() {
        const changed = this._changed;
        this.emit('change', changed);
        for (const [key, val] of changed) {
            this.emitAsync(`stored-${this.getNativeKey(key)}`, val);
            this.emitAsync('update', key, val);
            this.emitAsync(`update-${key}`, val);
        }
        this._changed.clear();
    }
    onkey(key, callback) {
        this.on(`update-${key}`, callback);
    }
    offkey(key, callback) {
        this.off(`update-${key}`, callback);
    }
    async restore(storage) {
        storage = storage || this.storage;
        Object.keys(this.default).forEach(key => {
            const storageKey = this.getStorageKey(key);
            if (storage.hasOwnProperty(storageKey) || storage[storageKey] !== undefined) {
                try {
                    this._data[key] = JSON.parse(storage[storageKey]);
                }
                catch (e) {
                    console.error('DataStorage restore parse failed for key', key);
                    if (!this.readonly && !this.options?.preserveInvalidKeys?.includes(key)) {
                        delete storage[storageKey];
                    }
                    this._data[key] = this.default[key];
                }
            }
            else {
                this._data[key] = this.default[key];
            }
        });
    }
    getNativeKey(key) {
        return key;
    }
    getStorageKey(key) {
        return `${this.prefix}${key}`;
    }
    async refresh(key, storage) {
        storage = storage || this.storage;
        key = this.getNativeKey(key);
        const storageKey = this.getStorageKey(key);
        if (storage.hasOwnProperty(storageKey) || storage[storageKey] !== undefined) {
            try {
                this._data[key] = JSON.parse(storage[storageKey]);
            }
            catch (e) {
                console.error('DataStorage refresh parse failed for key', key);
            }
        }
        return this._data[key];
    }
    getStoredValue(key) { return this._data[key]; }
    setStoredValue(key, value) { return this.setValue(key, value, true); }
    onStoredKey(key, callback) { this.on(`stored-${key}`, callback); }
    offStoredKey(key, callback) { this.off(`stored-${key}`, callback); }
    getValue(key) {
        key = this.getNativeKey(key);
        return this._data[key];
    }
    deleteValue(key) {
        key = this.getNativeKey(key);
        const storageKey = this.getStorageKey(key);
        if (!this.readonly) {
            this.storage.removeItem(storageKey);
        }
        this._data[key] = this.default[key];
    }
    setValue(key, value, stored = false) {
        const _key = key;
        key = stored ? key : this.getNativeKey(key);
        if (this._data[key] === value || value === undefined) {
            return;
        }
        const storageKey = this.getStorageKey(key);
        const storage = this.storage;
        if (!this.readonly) {
            try {
                // JSON.stringify silently turns non-finite numbers into null.
                // Reject before committing a value that cannot survive reload unchanged.
                if (typeof value === 'number' && !Number.isFinite(value)) {
                    throw new TypeError('Cannot serialize non-finite DataStorage number');
                }
                const json = JSON.stringify(value);
                if (json === undefined) {
                    throw new TypeError('Cannot serialize DataStorage value');
                }
                storage[storageKey] = json;
            }
            catch (e) {
                // Never commit an unsaved value to memory or publish an update event.
                // Otherwise the UI would claim success until the next reload.
                window.console.error(e);
                return false;
            }
        }
        this._data[key] = value;
        // console.log('%cupdate "%s" = "%s"', 'background: cyan', _key, value);
        if (!this.silently) {
            this.emitAsync(`stored-${key}`, value);
            // Publish the runtime aliases only when this value belongs to that context.
            const keys = new Set([key, _key]);
            const base = key.split(':')[0];
            if (this.getNativeKey(base) === key)
                keys.add(base);
            for (const candidate of keys) {
                if (this.getNativeKey(candidate) === key)
                    this._changed.set(candidate, value);
            }
            this._onChange();
        }
    }
    setValueSilently(key, value) {
        const isSilent = this.silently;
        this.silently = true;
        this.setValue(key, value);
        this.silently = isSilent;
    }
    export(isAll = false) {
        const result = {};
        const _default = this.default;
        Object.keys(this.props)
            .filter(key => isAll || (_default[key] !== this._data[key]))
            .forEach(key => result[key] = this.getStoredValue(key));
        return result;
    }
    exportJson() {
        return JSON.stringify(this.export(), null, 2);
    }
    /**
     * 書き出した設定（exportJson）を取り込む。
     * Task1167: options.lenient の時は、正しくない値があっても全体を止めず、その項目だけ今の値のまま残して
     * 戻り値の skipped に入れる（通常の設定・上級者設定のどちらで書き出したファイルも、同じ形で取り込める）。
     */
    import(data, options = {}) {
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            throw new TypeError('設定データはJSONオブジェクトで指定してください。');
        }
        const lenient = !!(options && options.lenient);
        const skipped = [];
        // props also contains synthetic namespace objects. Only real default keys
        // are persisted; old/unknown keys and private session values are ignored.
        const entries = Object.keys(this.default)
            .filter(key => !this._ignoreExportKeys.includes(key))
            .map(key => {
            const raw = Object.prototype.hasOwnProperty.call(data, key) ? data[key] : this.default[key];
            let value;
            try {
                value = this.options.normalizeImport ? this.options.normalizeImport(key, raw) : raw;
            }
            catch (_) {
                value = raw;
            }
            const expected = this.default[key];
            if (typeof value !== typeof expected || value === null && expected !== null ||
                Array.isArray(value) !== Array.isArray(expected) ||
                typeof value === 'number' && !Number.isFinite(value) ||
                this.options.validateImport && !this.options.validateImport(key, value)) {
                if (lenient) {
                    skipped.push(key);
                    return null;
                }
                throw new TypeError(`設定値が不正です: ${key}`);
            }
            const json = JSON.stringify(value);
            if (json === undefined) {
                if (lenient) {
                    skipped.push(key);
                    return null;
                }
                throw new TypeError(`設定値を保存できません: ${key}`);
            }
            return { key, value, json, storageKey: this.getStorageKey(key) };
        }).filter(Boolean);
        if (!this.readonly) {
            const written = [];
            try {
                for (const entry of entries) {
                    const previous = this.storage[entry.storageKey];
                    this.storage[entry.storageKey] = entry.json;
                    written.push({ key: entry.storageKey, previous });
                }
            }
            catch (error) {
                // localStorage has no multi-key transaction. Restore completed writes
                // best-effort and report any failure instead of claiming success.
                for (const { key, previous } of written.reverse()) {
                    try {
                        if (previous === undefined) {
                            delete this.storage[key];
                        }
                        else {
                            this.storage[key] = previous;
                        }
                    }
                    catch (restoreError) {
                        window.console.error('設定の復元に失敗しました', restoreError);
                    }
                }
                throw error;
            }
        }
        for (const { key, value } of entries) {
            this._data[key] = value;
        }
        return { imported: entries.length, skipped };
    }
    /** Task1167: 先頭の BOM（メモ帳などで保存し直したファイル）を外してから読む */
    importJson(json, options = {}) {
        const text = String(json ?? '').replace(/^\uFEFF/, '');
        return this.import(JSON.parse(text), options);
    }
    getKeys() {
        return Object.keys(this.props);
    }
    clearConfig() {
        this.silently = true;
        const storage = this.storage;
        Object.keys(this.default)
            .filter(key => !this._ignoreExportKeys.includes(key)).forEach(key => {
            const storageKey = this.getStorageKey(key);
            try {
                if (!this.readonly && (storage.hasOwnProperty(storageKey) || storage[storageKey] !== undefined)) {
                    console.log('delete storage', storageKey);
                    delete storage[storageKey];
                }
                this._data[key] = this.default[key];
            }
            catch (e) { }
        });
        this.silently = false;
    }
    namespace(name) {
        const namespace = name ? `${name}.` : '';
        const updateListeners = new Map();
        const result = {
            getValue: (key) => this.getValue(`${namespace}${key}`),
            setValue: (key, value) => this.setValue(`${namespace}${key}`, value),
            on: (key, func) => {
                if (key === 'update') {
                    if (updateListeners.has(func)) {
                        return result;
                    }
                    const onUpdate = (key, value) => {
                        if (key.startsWith(namespace)) {
                            func(key.slice(namespace.length), value);
                        }
                    };
                    updateListeners.set(func, onUpdate);
                    this.on('update', onUpdate);
                    return result;
                }
                return this.onkey(`${namespace}${key}`, func);
            },
            off: (key, func) => {
                if (key === 'update') {
                    if (!func) {
                        for (const listener of updateListeners.values()) {
                            this.off('update', listener);
                        }
                        updateListeners.clear();
                    }
                    else if (updateListeners.has(func)) {
                        this.off('update', updateListeners.get(func));
                        updateListeners.delete(func);
                    }
                    return result;
                }
                return this.offkey(`${namespace}${key}`, func);
            },
            onkey: (key, func) => {
                this.on(`update-${namespace}${key}`, func);
                return result;
            },
            offkey: (key, func) => {
                this.off(`update-${namespace}${key}`, func);
                return result;
            },
            props: this.props[name],
            refresh: () => this.refresh(),
            subscribe: (subscriber) => {
                return this.subscribe(subscriber)
                    .filter((changed) => changed.keys().some((k) => k.startsWith(namespace)))
                    .map((changed) => {
                    const result = new Map;
                    for (const k of changed.keys()) {
                        k.startsWith(namespace) && result.set(k, changed.get(k));
                    }
                    return result;
                });
            }
        };
        return result;
    }
    subscribe(subscriber) {
        subscriber = subscriber || this.consoleSubscriber;
        const observable = new Observable((o) => {
            const onChange = (changed) => o.next(changed);
            this.on('change', onChange);
            return () => this.off('change', onChange);
        });
        return observable.subscribe(subscriber);
    }
    // for debug
    watch() {
        // if (this.consoleSubscription) { return; }
        // return this.consoleSubscription = this.subscribe();
    }
    unwatch() {
        this.consoleSubscription && this.consoleSubscription.unsubscribe();
        this.consoleSubscription = null;
    }
}
//===END===
export {
  DataStorage
};
