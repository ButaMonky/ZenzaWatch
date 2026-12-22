// GENERATED FROM tools/typescript-stage1/nico-src/SharedNgList.ts (Task1191). Edit the .ts and run npm run nico:sync.
//===BEGIN===
const SharedNgList = (() => {
    const KEY = 'nrnShare.ng.v1';
    const EVENT = 'nrn-share-ng-updated';
    const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
    /** 決めた上限は2万件。壊れた・大きすぎるデータで重くならないように、余裕を見て止める。 */
    const MAX_IDS = 50000;
    const MAX_CHARS = 4000000;
    const ids = (value, pattern, prefix = '') => (Array.isArray(value) ? value.slice(0, MAX_IDS) : [])
        .filter((id) => typeof id === 'string' && pattern.test(id)).map(id => prefix + id);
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
        const video = /^(?:[a-z]{2})?\d{1,20}$/, digits = /^\d{1,20}$/;
        return {
            updatedAt: data.updatedAt,
            videos: new Set(ids(data.videoIds, video)),
            owners: new Set([...ids(data.userIds, digits), ...ids(data.channelIds, digits, 'ch')]),
            allow: new Set(ids(data.allowVideoIds, video))
        };
    };
    /** 一覧・視聴ページで形が違う投稿者IDを、ユーザーは数字、チャンネルは ch 付きにそろえる。 */
    const ownerKey = (owner) => {
        const id = owner?.id == null ? '' : String(owner.id);
        return owner?.type === 'channel' && /^\d+$/.test(id) ? 'ch' + id : id;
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
            return !!data && (data.videos.size > 0 || data.owners.size > 0) &&
                (this._options.now || Date.now)() - data.updatedAt < MAX_AGE && this._options.isEnabled();
        }
        isNg(videoIds, owner) {
            if (!this.isActive) {
                return false;
            }
            const { videos, owners, allow } = this._data;
            const list = videoIds.filter(Boolean).map(String);
            if (list.some(id => allow.has(id))) {
                return false;
            }
            return list.some(id => videos.has(id)) || owners.has(ownerKey(owner));
        }
        /** プレイリスト・関連動画の1件 */
        isNgItem(item) {
            return !!item && this.isNg([item.watchId, item.uniqId], item.owner);
        }
        /** 視聴ページから読んだ動画情報 */
        isNgVideo(info) {
            return !!info && this.isNg([info.videoId, info.watchId, info.contextWatchId], info.owner);
        }
    }
    return { KEY, EVENT, MAX_AGE, parse, create: (options) => new Reader(options) };
})();
//===END===
export {
  SharedNgList
};
