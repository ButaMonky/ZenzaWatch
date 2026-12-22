// GENERATED FROM tools/typescript-stage1/nico-src/SharedNgList.ts (Task1191). Edit the .ts and run npm run nico:sync.
//===BEGIN===
const SharedNgList = (() => {
    const KEY = 'nrnShare.ng.v1';
    const EVENT = 'nrn-share-ng-updated';
    const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
    /** 決めた上限は2万件。壊れた・大きすぎるデータで重くならないように、余裕を見て止める。 */
    const MAX_IDS = 50000;
    const MAX_CHARS = 4000000;
    const parse = (raw) => {
        if (typeof raw !== 'string' || !raw || raw.length > MAX_CHARS) {
            return null;
        }
        let data;
        try {
            data = JSON.parse(raw);
        }
        catch (_) {
            return null;
        }
        if (!data || typeof data !== 'object' || data.v !== 1 || typeof data.updatedAt !== 'number' || !Number.isFinite(data.updatedAt)) {
            return null;
        }
        const ids = Array.isArray(data.videoIds) ? data.videoIds.slice(0, MAX_IDS) : [];
        return {
            updatedAt: data.updatedAt,
            videos: new Set(ids.filter((id) => typeof id === 'string' && /^(?:[a-z]{2})?\d{1,20}$/.test(id)))
        };
    };
    class Reader {
        constructor(options) {
            this._options = options;
            this._raw = null;
            this._data = null;
            this._listeners = new Set();
            const target = options.target || window;
            target.addEventListener(EVENT, () => this.reload());
            target.addEventListener('storage', (e) => {
                const key = e.key;
                // localStorage.clear() の時は key が null
                if (key === KEY || key === null) {
                    this.reload();
                }
            });
            this.reload();
        }
        reload() {
            let raw = null;
            try {
                raw = (this._options.storage || window.localStorage).getItem(KEY);
            }
            catch (_) {
                raw = null;
            }
            if (raw === this._raw) {
                return;
            }
            this._raw = raw;
            this._data = parse(raw);
            this.notify();
        }
        /** 一覧か設定が変わった時に、使っている側へ知らせる。 */
        notify() {
            for (const listener of [...this._listeners]) {
                try {
                    listener();
                }
                catch (e) {
                    window.console.warn('shared NG update failed', e);
                }
            }
        }
        onChange(listener) {
            this._listeners.add(listener);
            return () => { this._listeners.delete(listener); };
        }
        get isActive() {
            const data = this._data;
            return !!data && data.videos.size > 0 &&
                (this._options.now || Date.now)() - data.updatedAt < MAX_AGE && this._options.isEnabled();
        }
        /** 動画IDで判定する。同じ動画に別の表記があれば、どれかが当てはまればよい。 */
        isNg(...videoIds) {
            return this.isActive && videoIds.some(id => !!id && this._data.videos.has(String(id)));
        }
    }
    return { KEY, EVENT, MAX_AGE, parse, create: (options) => new Reader(options) };
})();
//===END===
export {SharedNgList};
