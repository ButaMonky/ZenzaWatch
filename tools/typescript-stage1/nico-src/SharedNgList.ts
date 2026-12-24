/**
 * Task1191: 別のユーザースクリプト（ニコニコランキングNG fix）が書いた「NG動画の一覧」を読む。Zenza 側は読むだけで、書かない。
 *
 * - 保存場所: www.nicovideo.jp の localStorage `nrnShare.ng.v1`
 * - 形: {"v":1,"updatedAt":ms,"videoIds":[], …}。使うのは videoIds（動画ID）だけ。v が 1 以外なら使わない。
 *   投稿者・チャンネルの一覧も書かれているが、判定を軽く単純にするため使わない（ユーザーの決定）。
 *   「必ず表示」の動画は、相手が videoIds から除いて書く。
 * - 更新の知らせ: 同じタブは window の CustomEvent('nrn-share-ng-updated')、別のタブは storage イベント。どちらも読み直すだけ。
 * - 相手のスクリプトを消しても一覧は残るので、updatedAt が30日以上古いものは使わない。
 *
 * Task1194: まだ一覧に無い動画は、検索結果を相手へ渡して、その場で判定してもらう（judge）。
 * 判定も記憶も相手が行い、Zenza 側は返ってきた動画IDを使うだけ。
 * - 通信は window の CustomEvent。detail は JSON 文字列。
 * - ping を送り、ready（enabled:true）が返ったら依頼を送る。結果は何度かに分かれて届き、最後が done:true。
 * - 3秒以内に最初の返答が無ければ、相手がいないとみなして依頼を捨てる。
 */
interface SharedNgData {updatedAt: number; videos: Set<string>}
interface SharedNgOptions {
  storage?: Pick<Storage, 'getItem'>;
  target?: Pick<Window, 'addEventListener' | 'dispatchEvent'>;
  now?: () => number;
  isEnabled: () => boolean;
}
/** 判定してもらう動画。分からない項目は入れない（0 と区別するため）。 */
export interface SharedNgJudgeItem {
  id: string;
  title?: string;
  userId?: string;
  channelId?: string;
  viewCount?: number;
  commentCount?: number;
  mylistCount?: number;
  likeCount?: number;
  duration?: number;
  registeredAt?: string;
}
interface SharedNgJudgeRequest {
  kind?: 'tag' | 'search';
  query?: string;
  items: SharedNgJudgeItem[];
}
/** more: まだ続く、done: 最後まで判定した、stopped: 相手がいない・どちらかの設定がオフなどで、これ以上頼んでも無駄。 */
export type SharedNgJudgeState = 'more' | 'done' | 'stopped';
interface SharedNgJudgeJob {
  owner: object;
  build: () => SharedNgJudgeRequest;
  onResult: (ngIds: Set<string>, state: SharedNgJudgeState) => void;
  isSent: boolean;
  timer: ReturnType<typeof setTimeout>;
}

const SharedNgList = (() => {
  const KEY = 'nrnShare.ng.v1';
  const EVENT = 'nrn-share-ng-updated';
  const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
  /** 決めた上限は2万件。壊れた・大きすぎるデータで重くならないように、余裕を見て止める。 */
  const MAX_IDS = 50000;
  const MAX_CHARS = 4000000;

  const JUDGE_PING = 'nrn-judge-ping';
  const JUDGE_READY = 'nrn-judge-ready';
  const JUDGE_REQUEST = 'nrn-judge-request';
  const JUDGE_RESULT = 'nrn-judge-result';
  const JUDGE_CANCEL = 'nrn-judge-cancel';
  const JUDGE_TIMEOUT = 3000;
  /** 1回の依頼に入れられる動画の数（相手側の決まり）。 */
  const JUDGE_MAX_ITEMS = 5000;

  const parseJudgeDetail = (e: Event): Record<string, unknown> | null => {
    const detail = (e as CustomEvent).detail;
    if (typeof detail !== 'string') { return null; }
    try {
      const data = JSON.parse(detail);
      return data && typeof data === 'object' && data.v === 1 ? data : null;
    } catch (_) { return null; }
  };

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
    declare _target: Pick<Window, 'addEventListener' | 'dispatchEvent'>;
    declare _jobs: Map<string, SharedNgJudgeJob>;
    constructor(options: SharedNgOptions) {
      this._options = options;
      this._raw = null;
      this._data = null;
      this._listeners = new Set();
      this._jobs = new Map();
      const target = this._target = options.target || window;
      target.addEventListener(EVENT, () => this.reload());
      target.addEventListener('storage', (e: Event) => {
        const key = (e as StorageEvent).key;
        // localStorage.clear() の時は key が null
        if (key === KEY || key === null) { this.reload(); }
      });
      target.addEventListener(JUDGE_READY, (e: Event) => this._onJudgeReady(parseJudgeDetail(e)));
      target.addEventListener(JUDGE_RESULT, (e: Event) => this._onJudgeResult(parseJudgeDetail(e)));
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

    /**
     * 動画を相手に判定してもらう。相手がいなければ何も起きない。
     * onResult は、返答のたびに呼ばれる（more 以外なら最後）。owner は cancelJudge で使い、やめた時は onResult を呼ばない。
     */
    judge(owner: object, build: SharedNgJudgeJob['build'], onResult: SharedNgJudgeJob['onResult']): void {
      if (!this._options.isEnabled()) { return; }
      const requestId = `zenza-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      const timer = setTimeout(() => this._stopJob(requestId), JUDGE_TIMEOUT);
      this._jobs.set(requestId, {owner, build, onResult, isSent: false, timer});
      this._send(JUDGE_PING, {v: 1});
    }
    /** owner が頼んだ判定をやめる（検索のやり直し・一覧の入れ替え）。 */
    cancelJudge(owner: object): void {
      for (const [requestId, job] of [...this._jobs]) {
        if (job.owner === owner) { this._cancelJob(requestId); }
      }
    }
    _send(type: string, data: object): void {
      this._target.dispatchEvent(new CustomEvent(type, {detail: JSON.stringify(data)}));
    }
    _finishJob(requestId: string): SharedNgJudgeJob | undefined {
      const job = this._jobs.get(requestId);
      if (job) { clearTimeout(job.timer); }
      this._jobs.delete(requestId);
      return job;
    }
    _cancelJob(requestId: string): void {
      if (this._finishJob(requestId)?.isSent) { this._send(JUDGE_CANCEL, {v: 1, requestId}); }
    }
    _stopJob(requestId: string): void {
      const job = this._jobs.get(requestId);
      this._cancelJob(requestId);
      job?.onResult(new Set(), 'stopped');
    }
    _onJudgeReady(data: Record<string, unknown> | null): void {
      if (data?.enabled !== true) { return; }
      for (const [requestId, job] of [...this._jobs]) {
        if (job.isSent) { continue; }
        job.isSent = true;
        const request = job.build();
        this._send(JUDGE_REQUEST, {v: 1, requestId, ...request, items: request.items.slice(0, JUDGE_MAX_ITEMS)});
      }
    }
    _onJudgeResult(data: Record<string, unknown> | null): void {
      const requestId = String(data?.requestId), job = this._jobs.get(requestId);
      if (!data || !job) { return; }
      clearTimeout(job.timer);
      // 判定の途中で設定がオフになった
      if (!this._options.isEnabled()) { this._stopJob(requestId); return; }
      const isDone = data.done === true;
      if (isDone) { this._finishJob(requestId); }
      const ng = Array.isArray(data.ng) ? data.ng.filter((id): id is string => typeof id === 'string') : [];
      job.onResult(new Set(ng), !isDone ? 'more' : data.error ? 'stopped' : 'done');
    }
  }
  return {KEY, EVENT, MAX_AGE, parse, create: (options: SharedNgOptions) => new Reader(options)};
})();
export type SharedNgReader = ReturnType<typeof SharedNgList.create>;
export {SharedNgList};
