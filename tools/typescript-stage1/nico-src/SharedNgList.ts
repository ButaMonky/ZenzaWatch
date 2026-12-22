/**
 * Task1191: 別のユーザースクリプト（ニコニコランキングNG fix）が書いた「NG動画の一覧」を読む。Zenza 側は読むだけで、書かない。
 *
 * - 保存場所: www.nicovideo.jp の localStorage `nrnShare.ng.v1`
 * - 形: {"v":1,"updatedAt":ms,"videoIds":[], …}。使うのは videoIds（動画ID）だけ。v が 1 以外なら使わない。
 *   投稿者・チャンネルの一覧も書かれているが、判定を軽く単純にするため使わない（ユーザーの決定）。
 *   「必ず表示」の動画は、相手が videoIds から除いて書く。
 * - 更新の知らせ: 同じタブは window の CustomEvent('nrn-share-ng-updated')、別のタブは storage イベント。どちらも読み直すだけ。
 * - 相手のスクリプトを消しても一覧は残るので、updatedAt が30日以上古いものは使わない。
 */
interface SharedNgData {updatedAt: number; videos: Set<string>}
interface SharedNgOptions {
  storage?: Pick<Storage, 'getItem'>;
  target?: Pick<Window, 'addEventListener'>;
  now?: () => number;
  isEnabled: () => boolean;
}

const SharedNgList = (() => {
  const KEY = 'nrnShare.ng.v1';
  const EVENT = 'nrn-share-ng-updated';
  const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
  /** 決めた上限は2万件。壊れた・大きすぎるデータで重くならないように、余裕を見て止める。 */
  const MAX_IDS = 50000;
  const MAX_CHARS = 4000000;

  const parse = (raw: unknown): SharedNgData | null => {
    if (typeof raw !== 'string' || !raw || raw.length > MAX_CHARS) { return null; }
    let data: Record<string, unknown>;
    try { data = JSON.parse(raw); } catch (_) { return null; }
    if (!data || typeof data !== 'object' || data.v !== 1 || typeof data.updatedAt !== 'number' || !Number.isFinite(data.updatedAt)) {
      return null;
    }
    const ids = Array.isArray(data.videoIds) ? data.videoIds.slice(0, MAX_IDS) : [];
    return {
      updatedAt: data.updatedAt,
      videos: new Set(ids.filter((id): id is string => typeof id === 'string' && /^(?:[a-z]{2})?\d{1,20}$/.test(id)))
    };
  };

  class Reader {
    declare _options: SharedNgOptions;
    declare _raw: string | null;
    declare _data: SharedNgData | null;
    declare _listeners: Set<() => void>;
    constructor(options: SharedNgOptions) {
      this._options = options;
      this._raw = null;
      this._data = null;
      this._listeners = new Set();
      const target = options.target || window;
      target.addEventListener(EVENT, () => this.reload());
      target.addEventListener('storage', (e: Event) => {
        const key = (e as StorageEvent).key;
        // localStorage.clear() の時は key が null
        if (key === KEY || key === null) { this.reload(); }
      });
      this.reload();
    }
    reload(): void {
      let raw: string | null = null;
      try { raw = (this._options.storage || window.localStorage).getItem(KEY); } catch (_) { raw = null; }
      if (raw === this._raw) { return; }
      this._raw = raw;
      this._data = parse(raw);
      this.notify();
    }
    /** 一覧か設定が変わった時に、使っている側へ知らせる。 */
    notify(): void {
      for (const listener of [...this._listeners]) {
        try { listener(); } catch (e) { window.console.warn('shared NG update failed', e); }
      }
    }
    onChange(listener: () => void): () => void {
      this._listeners.add(listener);
      return () => { this._listeners.delete(listener); };
    }
    get isActive(): boolean {
      const data = this._data;
      return !!data && data.videos.size > 0 &&
        (this._options.now || Date.now)() - data.updatedAt < MAX_AGE && this._options.isEnabled();
    }
    /** 動画IDで判定する。同じ動画に別の表記があれば、どれかが当てはまればよい。 */
    isNg(...videoIds: unknown[]): boolean {
      return this.isActive && videoIds.some(id => !!id && (this._data as SharedNgData).videos.has(String(id)));
    }
  }
  return {KEY, EVENT, MAX_AGE, parse, create: (options: SharedNgOptions) => new Reader(options)};
})();
export type SharedNgReader = ReturnType<typeof SharedNgList.create>;
export {SharedNgList};
