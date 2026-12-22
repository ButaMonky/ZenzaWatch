/**
 * Canonical TypeScript source for packages/lib/src/nico/LikeHistoryRecovery.js (Task1188).
 *
 * 一般会員の「いいね！履歴」は新しい50件しか返らない。新しい方からいいねを一時的に解除して
 * 古い分を一覧に出し、全部読んだら古い順にいいねし直して元の並びへ戻す。
 *
 * 2026-12-22 に実アカウントで確かめた動き（この前提が変わったら必ず見直す）:
 *  - DELETE は一覧へすぐ反映される。POST は一覧に出るまで約10秒かかる。
 *  - いいねし直すと likedAt は元の日時のまま。並び順だけは、いいねし直した順で先頭に来る。
 *  - いいね済みの動画への POST は 200 で、日時も並びも変わらない。
 *  - 削除・非公開の動画への POST は、いいね済みでも 403。解除すると二度と戻せない。
 *
 * 並び順は、いいねし直した時刻だけで決まる。元の並びを保つために、
 *  - 必ず古い順に戻す。途中で止まっても、続きから同じ順で戻す。
 *  - 後から古い動画を戻せた時や、作業中に新しいいいねが増えた時は、それより新しい動画を1件ずつ
 *    解除・いいねし直しして上へ送る（'queued'）。
 *  - 解除できない動画（削除・非公開）は動かせず、戻した動画の下へ沈む。これは直せない（利用者も了承済み）。
 *
 * だから、解除する前に必ず POST を送り、2xx が返った動画だけを解除する。
 * 解除の予定は、DELETE を送る前に IndexedDB へ書き終える。途中で閉じても restore() で戻せる。
 */
import type {LikeApiClient} from './LikeApi';
import type {NVApiClient} from './NVApi';

declare const LikeApi: LikeApiClient;
declare const NVApi: NVApiClient;

/** 履歴 API の1件。必要な項目だけを確かめて使い、残りはそのまま onItems へ渡す。 */
export interface LikeHistoryEntry {
  likedAt?: unknown;
  thanksMessage?: unknown;
  status?: unknown;
  video?: {id?: unknown; title?: unknown; [key: string]: unknown};
  [key: string]: unknown;
}

/**
 * 'unliking' は DELETE の結果が不明な状態。戻す時は 'unliked' と同じに扱う。
 * 'queued' はいいね済みだが、並びを直すために解除・いいねし直しを待っている状態。
 */
export type LikeRecoveryItemState = 'unliking' | 'unliked' | 'queued' | 'restored' | 'failed';

export interface LikeRecoveryItem {
  userId: string;
  videoId: string;
  /** 元の並び。大きいほど古いいいね。null は前回より前の作業の分で、いいね日時から決め直す。 */
  seq: number | null;
  state: LikeRecoveryItemState;
  title: string;
  /** 元のいいね日時（API の文字列のまま） */
  likedAt: string;
  /** 作業を始めた時に一番新しかったいいね日時（ms）。これより新しいいいねは、後から増えた分 */
  baseline: number;
  errorStatus?: number;
  updatedAt: number;
}

export type LikeRecoveryStopReason =
  'complete' | 'no-more-removable' | 'limit' | 'cancelled' | 'error';

export interface LikeRecoveryProgress {
  phase: 'reading' | 'removing' | 'restoring' | 'verifying';
  collected: number;
  removed: number;
  restored: number;
  /** まだ戻していない件数 */
  pending: number;
}

export interface LikeRecoveryStatus {
  /** いいねし直しか、並びの直しを待っている件数。1件でもあれば restore() が必要 */
  pending: number;
  failed: LikeRecoveryItem[];
}

export interface LikeRecoveryResult {
  reason: LikeRecoveryStopReason | 'restored';
  collected: number;
  removed: number;
  restored: number;
  pending: number;
  failed: LikeRecoveryItem[];
  /** いいねし直せる動画どうしの並びを、公式の一覧で元のまま保てたか */
  orderKept: boolean;
  error?: unknown;
}

export interface LikeRecoveryOptions {
  /** ログイン中のアカウント番号。作業中に変わっていないかも確かめる */
  userId: string;
  /** 一度に解除しておく件数の上限 */
  maxRemove?: number;
  /** 書き込みの間隔（ms）。同じ秒に2件いいねすると並びが決まらないので、1000 未満にはしない */
  interval?: number;
  signal?: AbortSignal;
  /** false なら、ページを離れる前の確認を出さない。次に開いたページで自動で続ける時に使う */
  guardUnload?: boolean;
  onProgress?: (progress: LikeRecoveryProgress) => void;
  /** 読めた履歴を保存する。reject したら、それ以上解除せずに元へ戻す */
  onItems?: (items: LikeHistoryEntry[]) => unknown;
}

const LikeHistoryRecovery = (() => {
  const DB_NAME = 'zenza-like-recovery';
  const STORE = 'items';
  const API = 'https://nvapi.nicovideo.jp/v1/users/me';
  const LOCK_NAME = 'zenza-like-recovery';
  const BATCH = 10;
  const DEFAULT_MAX_REMOVE = 1000;
  const MIN_INTERVAL = 1000;
  const RETRY_WAITS = [5000, 15000, 30000, 60000];
  const LIST_SETTLE_WAITS = [1000, 2000, 4000, 8000, 15000];
  const VERIFY_WAIT = 15000;
  const VERIFY_COUNT = 40;
  const MAX_PASSES = 3;

  /**
   * 裏に回ったタブでは setTimeout が1分に1回まで遅らされ、解除したままの時間が延びる。Worker のタイマーは
   * 遅らされないので、両方を動かして先に来た方で進む。Worker を作れない場所では、これまでどおり動く。
   */
  let clock: Worker | null = null;
  const openClock = (): Worker | null => {
    try {
      const url = URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], {type: 'text/javascript'}));
      const worker = new Worker(url);
      URL.revokeObjectURL(url);
      return worker;
    } catch { return null; }
  };
  let ticket = 0;
  const wait = (ms: number) => new Promise<void>(resolve => {
    const worker = clock, id = ++ticket;
    const done = () => {
      clearTimeout(timer);
      worker?.removeEventListener('message', onMessage);
      resolve();
    };
    const onMessage = (event: MessageEvent) => { if (event.data === id) { done(); } };
    const timer = setTimeout(done, ms);
    worker?.addEventListener('message', onMessage);
    worker?.postMessage([id, ms]);
  });
  const failure = (kind: string, message: string) => Object.assign(new Error(message), {kind});
  const statusOf = (error: unknown): number => {
    const status = error && (error as {status?: unknown}).status;
    return typeof status === 'number' ? status : 0;
  };
  const videoIdOf = (entry: LikeHistoryEntry): string => {
    const id = entry && entry.video && entry.video.id;
    return typeof id === 'string' && /^[a-z]{2}\d+$/.test(id) ? id : '';
  };
  const text = (value: unknown): string => typeof value === 'string' ? value : '';
  const timeOf = (likedAt: unknown): number => Date.parse(text(likedAt)) || 0;
  const isPending = (item: LikeRecoveryItem) => item.state !== 'restored' && item.state !== 'failed';
  const seqOf = (item: LikeRecoveryItem): number => item.seq ?? 0;
  const olderFirst = (a: LikeRecoveryItem, b: LikeRecoveryItem) => seqOf(b) - seqOf(a);

  const openDb = () => new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, {keyPath: ['userId', 'videoId']});
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || failure('STORAGE', '作業記録を開けませんでした'));
    req.onblocked = () => reject(failure('STORAGE', '作業記録を開けませんでした'));
  });

  /** 接続は操作ごとに閉じる。書き込みは、完了を確認してから返す。 */
  const transact = async <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await openDb();
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode, {durability: 'strict'});
        const req = work(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req.result);
        tx.onabort = tx.onerror = () => reject(tx.error || failure('STORAGE', '作業記録を保存できませんでした'));
      });
    } finally {
      db.close();
    }
  };
  const readItems = async (userId: string): Promise<LikeRecoveryItem[]> => {
    const all = await transact<LikeRecoveryItem[]>('readonly', store => store.getAll());
    return all.filter(item => item.userId === userId);
  };
  const writeItem = (item: LikeRecoveryItem) => {
    item.updatedAt = Date.now();
    return transact('readwrite', store => store.put(item));
  };
  const deleteItem = (item: LikeRecoveryItem) =>
    transact('readwrite', store => store.delete([item.userId, item.videoId]));

  /** 通信エラーと混雑は待ってやり直す。401〜404 などの断られた結果は、待っても変わらないのですぐに投げる。 */
  const withRetry = async <T>(work: () => Promise<T>): Promise<T> => {
    for (let i = 0; ; i++) {
      try {
        return await work();
      } catch (error) {
        const status = statusOf(error);
        const ms = RETRY_WAITS[i];
        if ((status >= 400 && status < 500 && status !== 408 && status !== 429) || ms === undefined) { throw error; }
        await wait(ms);
      }
    }
  };
  const likeWithRetry = (videoId: string) => withRetry(() => LikeApi.like(videoId));

  const read = (path: string) => withRetry(async (): Promise<Record<string, unknown>> => {
    const res = await NVApi.call(API + path);
    if (!res) { throw failure('NETWORK', 'ニコニコに接続できませんでした'); }
    const json = await res.json().catch(() => null) as {data?: Record<string, unknown>} | null;
    if (!res.ok || !json || !json.data) {
      throw Object.assign(failure('API', `ニコニコから情報を取得できませんでした（${res.status}）`), {status: res.status});
    }
    return json.data;
  });

  /** 別のアカウントにいいねしてしまわないよう、書き込みの前に確かめる。 */
  const checkAccount = async (userId: string) => {
    const user = (await read('')).user as {id?: unknown} | undefined;
    if (!userId || String(user && user.id) !== userId) {
      throw failure('ACCOUNT', 'ログイン中のアカウントが、作業を始めた時と違います');
    }
  };

  const fetchPage = async (page = 1) => {
    const data = await read(`/likes?page=${page}&pageSize=100`);
    const summary = data.summary as {hasNext?: unknown; canGetNextPage?: unknown} | undefined;
    if (!Array.isArray(data.items) || !summary || typeof summary.hasNext !== 'boolean') {
      throw failure('SCHEMA', 'いいね！履歴の形式が変わったため、読み取れませんでした');
    }
    return {
      items: data.items as LikeHistoryEntry[],
      hasNext: summary.hasNext,
      canGetNextPage: summary.hasNext && summary.canGetNextPage === true
    };
  };

  /** 解除したはずの動画がまだ載っている一覧は古いので、消えるまで待つ。 */
  const fetchSettled = async (removed: Set<string>) => {
    for (const ms of [0, ...LIST_SETTLE_WAITS]) {
      if (ms) { await wait(ms); }
      const page = await fetchPage();
      if (!page.items.some(entry => removed.has(videoIdOf(entry)))) { return page; }
    }
    throw failure('STALE_LIST', '解除がいいね！履歴に反映されません');
  };

  interface Session {
    options: LikeRecoveryOptions;
    interval: number;
    progress: LikeRecoveryProgress;
    report: (patch: Partial<LikeRecoveryProgress>) => void;
    orderKept: boolean;
  }

  /** 同時に動かすのは全タブで1つだけ。 */
  const exclusive = async <T>(options: LikeRecoveryOptions, work: (session: Session) => Promise<T>): Promise<T> => {
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
    if (!locks) { throw failure('UNSUPPORTED', 'このブラウザでは安全に実行できません'); }
    return await locks.request(LOCK_NAME, {ifAvailable: true}, async lock => {
      if (!lock) { throw failure('BUSY', '別のタブで実行中です'); }
      const progress: LikeRecoveryProgress = {phase: 'reading', collected: 0, removed: 0, restored: 0, pending: 0};
      const session: Session = {
        options, progress, orderKept: true,
        interval: Math.max(MIN_INTERVAL, options.interval || 0),
        report: patch => {
          Object.assign(progress, patch);
          try { options.onProgress && options.onProgress({...progress}); } catch (e) { console.warn(e); }
        }
      };
      const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
      if (options.guardUnload !== false) { window.addEventListener('beforeunload', guard); }
      clock = openClock();
      try {
        await checkAccount(options.userId);
        return await work(session);
      } finally {
        window.removeEventListener('beforeunload', guard);
        clock?.terminate();
        clock = null;
      }
    }) as T;
  };

  const summarize = (items: LikeRecoveryItem[]): LikeRecoveryStatus => ({
    pending: items.filter(isPending).length,
    failed: items.filter(item => item.state === 'failed')
  });

  /** 作業を始めた後に増えたいいね。記録にあるどの動画よりも、いいね日時が新しい。 */
  const findNewLikes = (rows: LikeRecoveryItem[], entries: LikeHistoryEntry[]) => {
    const known = new Set(rows.map(item => item.videoId));
    const newest = Math.max(...rows.map(item => Math.max(item.baseline, timeOf(item.likedAt))));
    return entries.filter(entry => entry.status === 'public' && videoIdOf(entry) &&
      !known.has(videoIdOf(entry)) && timeOf(entry.likedAt) > newest);
  };

  /** 増えたいいねを、一番上へ送り直す予定に入れる。 */
  const queueNewLikes = async (userId: string, rows: LikeRecoveryItem[], added: LikeHistoryEntry[]) => {
    const first = Math.min(0, ...rows.map(seqOf)) - 1;
    const sorted = [...added].sort((a, b) => timeOf(a.likedAt) - timeOf(b.likedAt));
    for (const [index, entry] of sorted.entries()) {
      await writeItem({
        userId, videoId: videoIdOf(entry), seq: first - index, state: 'queued', updatedAt: 0,
        title: text(entry.video && entry.video.title), likedAt: text(entry.likedAt), baseline: timeOf(entry.likedAt)
      });
    }
  };

  /** 戻している間に増えたいいねは、下へ押し出されて見えなくなる前に控える。 */
  const watchNewLikes = async (session: Session) => {
    const {userId} = session.options;
    const rows = await readItems(userId);
    if (!rows.some(isPending)) { return; }
    const entries = (await fetchPage()).items;
    const added = findNewLikes(rows, entries);
    if (added.length && added.length === entries.length) {
      session.orderKept = false;
    } else {
      await queueNewLikes(userId, rows, added);
    }
  };

  /** 古い順にいいねし直す。結果の分からないもの（通信エラー）が出たら、並びを守るためそこで止める。 */
  const restoreItems = async (session: Session) => {
    const {options: {userId}, interval, progress, report} = session;
    const next = async () => (await readItems(userId)).filter(isPending).sort(olderFirst);
    let targets = await next();
    let refused: LikeRecoveryItem[] = [];
    report({phase: 'restoring', pending: targets.length});
    for (let count = 0; targets.length; count++) {
      if (count % BATCH === 0) {
        await checkAccount(userId);
        await watchNewLikes(session);
        targets = await next();
      }
      const item = targets.shift()!;
      const before = item.state;
      try {
        await likeWithRetry(item.videoId);
        if (before === 'queued') {
          item.state = 'unliking';
          await writeItem(item);
          await LikeApi.unlike(item.videoId);
          await likeWithRetry(item.videoId);
        }
        item.state = 'restored';
        delete item.errorStatus;
        await writeItem(item);
        if (before !== 'queued') { report({restored: progress.restored + 1}); }
        refused = [];
      } catch (error) {
        const status = statusOf(error);
        if (status !== 403 && status !== 404) { throw error; }
        item.errorStatus = status;
        if ((item.state as LikeRecoveryItemState) === 'queued') {
          // 並びを直すだけの動画が、解除する前に断られた。いいねは残っているので、そのままにする。
          item.state = 'restored';
          await writeItem(item);
        } else {
          refused.push(item);
          // 3件続けて断られたら、動画ではなくアカウント側の制限を疑う。失敗と決めつけずに残す。
          if (refused.length >= 3) {
            for (const r of refused) {
              // 解除済みなので 'queued' には戻さない
              r.state = 'unliked';
              await writeItem(r);
            }
            throw error;
          }
          item.state = 'failed';
          await writeItem(item);
        }
      }
      report({pending: targets.length});
      await wait(interval);
    }
  };

  /** pivot と、それより新しい動画を、古い順に上へ送り直す予定にする。 */
  const requeueFrom = async (userId: string, pivot: number) => {
    for (const item of await readItems(userId)) {
      if (item.state === 'restored' && seqOf(item) <= pivot) {
        item.state = 'queued';
        await writeItem(item);
      }
    }
  };

  /**
   * 一覧に出る範囲で、本当に戻ったかと、作業中に増えたいいねが下に埋もれていないかを確かめる。
   * 直すものがあれば予定に入れて true を返す。
   */
  const findDisorder = async (session: Session): Promise<boolean> => {
    const {options: {userId}, interval} = session;
    const rows = await readItems(userId);
    const known = new Map(rows.map(item => [item.videoId, item]));
    const entries = (await fetchPage()).items;
    const visible = new Set(entries.map(videoIdOf));

    const added = findNewLikes(rows, entries);
    // 新しいいいねが一覧を埋めていると、その下を確かめられない。並びは直さず、いいねだけ確かめる。
    const hidden = entries.length > 0 && added.length === entries.length;
    if (hidden) { session.orderKept = false; }

    for (const item of rows.filter(row => row.state === 'restored').sort(olderFirst).slice(-VERIFY_COUNT)) {
      if (visible.has(item.videoId) || item.errorStatus) { continue; }
      const result = await likeWithRetry(item.videoId) as {meta?: {status?: unknown}} | null;
      await wait(interval);
      // 201 は「いま新しくいいねした」。戻っていなかったので、これより新しい動画も送り直す。
      if (result && result.meta && result.meta.status === 201 && !hidden) {
        await requeueFrom(userId, seqOf(item));
        return true;
      }
    }

    const top = entries.findIndex(entry => known.has(videoIdOf(entry)) && !(known.get(videoIdOf(entry))!.errorStatus));
    if (hidden || top < 0 || !entries.slice(top).some(entry => added.includes(entry))) { return false; }
    await queueNewLikes(userId, rows, added);
    return true;
  };

  const verifyItems = async (session: Session) => {
    const {options: {userId}, report} = session;
    if (!(await readItems(userId)).some(item => item.state === 'restored')) { return; }
    for (let pass = 1; ; pass++) {
      report({phase: 'verifying'});
      await wait(VERIFY_WAIT);
      if (!await findDisorder(session)) { break; }
      if (pass >= MAX_PASSES) {
        session.orderKept = false;
        break;
      }
      await restoreItems(session);
    }
    // 戻せなかった動画が後で戻せた時に並びを直せるよう、それより新しい動画の順番は覚えておく。
    const rows = await readItems(userId);
    const failed = rows.filter(item => item.state === 'failed');
    const oldest = failed.some(item => item.seq === null) ? Infinity : Math.max(-Infinity, ...failed.map(seqOf));
    for (const item of rows) {
      if (item.state === 'restored' && seqOf(item) > oldest) { await deleteItem(item); }
    }
  };

  const finish = async (session: Session, reason: LikeRecoveryResult['reason'], firstError?: unknown): Promise<LikeRecoveryResult> => {
    let error = firstError;
    try {
      await restoreItems(session);
      await verifyItems(session);
    } catch (e) {
      error = e;
    }
    const {pending, failed} = summarize(await readItems(session.options.userId));
    const {collected, removed, restored} = session.progress;
    return {reason: error ? 'error' : reason, collected, removed, restored, pending, failed,
      orderKept: session.orderKept && !pending && !failed.length, ...(error ? {error} : {})};
  };

  /** 前回の残りがあるかを調べる。通信はしない。 */
  const status = async (userId: string): Promise<LikeRecoveryStatus> => summarize(await readItems(userId));

  /** どのアカウントの分でも、戻し終えていないものがあるか。通信はしない。 */
  const anyPending = async (): Promise<boolean> =>
    (await transact<LikeRecoveryItem[]>('readonly', store => store.getAll())).some(isPending);

  /** 途中で止まった分を元に戻す。断られた動画も、公開に戻っていれば戻し、元の並びの位置へ入れ直す。 */
  const restore = (options: LikeRecoveryOptions): Promise<LikeRecoveryResult> => exclusive(options, async session => {
    const {userId} = options;
    // 解除したままの動画が残っている間は、先にそれだけを戻す。
    let error: unknown;
    try {
      await restoreItems(session);
      const rows = await readItems(userId);
      const failed = rows.filter(item => item.state === 'failed').sort((a, b) => timeOf(a.likedAt) - timeOf(b.likedAt));
      for (const item of failed) {
        try {
          await likeWithRetry(item.videoId);
        } catch (e) {
          if (statusOf(e) !== 403 && statusOf(e) !== 404) { throw e; }
          await wait(session.interval);
          continue;
        }
        if (item.seq === null) {
          const newer = rows.filter(row => row.state === 'restored' && timeOf(row.likedAt) > timeOf(item.likedAt));
          item.seq = newer.length ? Math.max(...newer.map(seqOf)) + 0.5 : Math.min(0, ...rows.map(seqOf)) - 0.5;
        }
        item.state = 'restored';
        delete item.errorStatus;
        await writeItem(item);
        await requeueFrom(userId, seqOf(item));
        session.report({restored: session.progress.restored + 1});
        await wait(session.interval);
      }
    } catch (e) {
      error = e;
    }
    return finish(session, 'restored', error);
  });

  /** いいねし直せなかった動画の一覧を片付ける。いいねは変えない。 */
  const forgetFailed = async (userId: string): Promise<void> => {
    for (const item of await readItems(userId)) {
      if (!isPending(item)) { await deleteItem(item); }
    }
  };

  const collect = async (session: Session): Promise<LikeRecoveryStopReason> => {
    const {options, interval, report} = session;
    const {userId, signal, onItems} = options;
    const maxRemove = options.maxRemove || DEFAULT_MAX_REMOVE;
    const collected = new Set<string>();
    const removed = new Set<string>();
    const locked = new Set<string>();
    /** 作業を始めた時に一番新しかったいいね。これより新しいものは、作業中に増えた分。 */
    let newest = 0;
    let first = 0;
    let last = 0;
    const cancelled = () => !!(signal && signal.aborted);
    const save = async (items: LikeHistoryEntry[]) => {
      if (onItems) { await onItems(items); }
      items.map(videoIdOf).filter(Boolean).forEach(id => collected.add(id));
      report({collected: collected.size});
    };

    for (;;) {
      report({phase: 'reading'});
      await checkAccount(userId);
      let page = await fetchSettled(removed);
      await save(page.items);
      // プレミアム会員なら続きのページを読める。解除はしない。
      for (let n = 2; page.canGetNextPage; n++) {
        if (cancelled()) { return 'cancelled'; }
        await wait(interval);
        page = await fetchPage(n);
        await save(page.items);
      }
      newest = newest || Math.max(0, ...page.items.map(entry => timeOf(entry.likedAt)));
      if (!page.hasNext) { return 'complete'; }
      if (removed.size >= maxRemove) { return 'limit'; }

      report({phase: 'removing'});
      let batch = 0;
      for (const entry of page.items) {
        const videoId = videoIdOf(entry);
        if (!videoId || entry.status !== 'public' || locked.has(videoId)) {
          continue;
        }
        if (batch >= BATCH || removed.size >= maxRemove) { break; }
        if (cancelled()) { return 'cancelled'; }
        try {
          await LikeApi.like(videoId);
        } catch (error) {
          if (statusOf(error) !== 403 && statusOf(error) !== 404) { throw error; }
          locked.add(videoId);
          await wait(interval);
          continue;
        }
        const item: LikeRecoveryItem = {
          userId, videoId, seq: timeOf(entry.likedAt) > newest ? --first : last++, state: 'unliking', updatedAt: 0,
          title: text(entry.video && entry.video.title), likedAt: text(entry.likedAt), baseline: newest
        };
        await writeItem(item);
        removed.add(videoId);
        batch++;
        report({removed: removed.size, pending: removed.size});
        await LikeApi.unlike(videoId);
        item.state = 'unliked';
        await writeItem(item);
        await wait(interval);
      }
      if (!batch) { return 'no-more-removable'; }
    }
  };

  /** 50件より前を集めて、最後に元へ戻す。前回の残りがある間は始めない。 */
  const run = (options: LikeRecoveryOptions): Promise<LikeRecoveryResult> => exclusive(options, async session => {
    if (summarize(await readItems(session.options.userId)).pending) {
      throw failure('PENDING', '前回解除したいいね！が残っています。先に元へ戻してください');
    }
    // 前回までの順番は、今回の作業で変わる。戻せなかった動画だけを残し、位置は日時から決め直す。
    for (const item of await readItems(session.options.userId)) {
      if (item.state === 'failed') {
        item.seq = null;
        await writeItem(item);
      } else {
        await deleteItem(item);
      }
    }
    let reason: LikeRecoveryStopReason = 'error';
    let error: unknown;
    try {
      reason = await collect(session);
    } catch (e) {
      error = e;
    }
    return finish(session, reason, error);
  });

  return {status, run, restore, anyPending, forgetFailed};
})();

export {LikeHistoryRecovery};
