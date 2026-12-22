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

/** 'unliking' は DELETE の結果が不明な状態。戻す時は 'unliked' と同じに扱う。 */
export type LikeRecoveryItemState = 'unliking' | 'unliked' | 'restored' | 'failed';

export interface LikeRecoveryItem {
  userId: string;
  videoId: string;
  /** 解除した順。大きいほど古いいいね。 */
  seq: number;
  state: LikeRecoveryItemState;
  title: string;
  /** 元のいいね日時（API の文字列のまま） */
  likedAt: string;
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
  /** いいねし直しを待っている件数。1件でもあれば restore() が必要 */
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
  error?: unknown;
}

export interface LikeRecoveryOptions {
  /** ログイン中のアカウント番号。作業中に変わっていないかも確かめる */
  userId: string;
  /** 一度に解除しておく件数の上限 */
  maxRemove?: number;
  /** 書き込みの間隔（ms）。500 未満にはしない */
  interval?: number;
  signal?: AbortSignal;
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
  const DEFAULT_INTERVAL = 1000;
  const MIN_INTERVAL = 500;
  const RETRY_WAITS = [5000, 15000, 30000, 60000];
  const LIST_SETTLE_WAITS = [1000, 2000, 4000, 8000, 15000];
  const VERIFY_WAIT = 15000;
  const VERIFY_COUNT = 40;

  const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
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
  const isPending = (item: LikeRecoveryItem) => item.state === 'unliking' || item.state === 'unliked';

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
  }

  /** 同時に動かすのは全タブで1つだけ。 */
  const exclusive = async <T>(options: LikeRecoveryOptions, work: (session: Session) => Promise<T>): Promise<T> => {
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
    if (!locks) { throw failure('UNSUPPORTED', 'このブラウザでは安全に実行できません'); }
    return await locks.request(LOCK_NAME, {ifAvailable: true}, async lock => {
      if (!lock) { throw failure('BUSY', '別のタブで実行中です'); }
      const progress: LikeRecoveryProgress = {phase: 'reading', collected: 0, removed: 0, restored: 0, pending: 0};
      const session: Session = {
        options, progress,
        interval: Math.max(MIN_INTERVAL, options.interval || DEFAULT_INTERVAL),
        report: patch => {
          Object.assign(progress, patch);
          try { options.onProgress && options.onProgress({...progress}); } catch (e) { console.warn(e); }
        }
      };
      const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
      window.addEventListener('beforeunload', guard);
      try {
        await checkAccount(options.userId);
        return await work(session);
      } finally {
        window.removeEventListener('beforeunload', guard);
      }
    }) as T;
  };

  const summarize = (items: LikeRecoveryItem[]): LikeRecoveryStatus => ({
    pending: items.filter(isPending).length,
    failed: items.filter(item => item.state === 'failed')
  });

  /** 古い順にいいねし直す。結果の分からないもの（通信エラー）が出たら、並びを守るためそこで止める。 */
  const restoreItems = async ({options: {userId}, interval, report}: Session) => {
    const targets = (await readItems(userId)).filter(isPending).sort((a, b) => b.seq - a.seq);
    const restored: LikeRecoveryItem[] = [];
    let refused: LikeRecoveryItem[] = [];
    report({phase: 'restoring', restored: 0, pending: targets.length});
    for (const [index, item] of targets.entries()) {
      if (index % BATCH === 0) { await checkAccount(userId); }
      try {
        await likeWithRetry(item.videoId);
        item.state = 'restored';
        delete item.errorStatus;
        await writeItem(item);
        restored.push(item);
        refused = [];
      } catch (error) {
        const status = statusOf(error);
        if (status !== 403 && status !== 404) { throw error; }
        item.errorStatus = status;
        refused.push(item);
        // 3件続けて断られたら、動画ではなくアカウント側の制限を疑う。失敗と決めつけずに残す。
        if (refused.length >= 3) {
          for (const r of refused) {
            r.state = 'unliked';
            await writeItem(r);
          }
          throw error;
        }
        item.state = 'failed';
        await writeItem(item);
      }
      report({restored: restored.length, pending: targets.length - index - 1});
      await wait(interval);
    }
  };

  /** 一覧に出る範囲だけでも、本当に戻ったかを確かめる。載っていなければもう一度送る（重複しても害はない）。 */
  const verifyItems = async ({options: {userId}, interval, report}: Session) => {
    const restored = (await readItems(userId)).filter(item => item.state === 'restored').sort((a, b) => b.seq - a.seq);
    if (!restored.length) { return; }
    report({phase: 'verifying'});
    await wait(VERIFY_WAIT);
    const visible = new Set((await fetchPage()).items.map(videoIdOf));
    for (const item of restored.slice(-VERIFY_COUNT)) {
      if (!visible.has(item.videoId)) {
        await likeWithRetry(item.videoId);
        await wait(interval);
      }
    }
    for (const item of restored) { await deleteItem(item); }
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
    return {reason: error ? 'error' : reason, collected, removed, restored, pending, failed, ...(error ? {error} : {})};
  };

  /** 前回の残りがあるかを調べる。通信はしない。 */
  const status = async (userId: string): Promise<LikeRecoveryStatus> => summarize(await readItems(userId));

  /** 途中で止まった分を元に戻す。断られた動画も、公開に戻っていれば戻せるので含める。 */
  const restore = (options: LikeRecoveryOptions): Promise<LikeRecoveryResult> => exclusive(options, async session => {
    for (const item of await readItems(session.options.userId)) {
      if (item.state === 'failed') {
        item.state = 'unliked';
        await writeItem(item);
      }
    }
    return finish(session, 'restored');
  });

  /** いいねし直せなかった動画の一覧を片付ける。いいねは変えない。 */
  const forgetFailed = async (userId: string): Promise<void> => {
    for (const item of summarize(await readItems(userId)).failed) { await deleteItem(item); }
  };

  const collect = async ({options, interval, report}: Session): Promise<LikeRecoveryStopReason> => {
    const {userId, signal, onItems} = options;
    const maxRemove = options.maxRemove || DEFAULT_MAX_REMOVE;
    const collected = new Set<string>();
    const removed = new Set<string>();
    const locked = new Set<string>();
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
      if (!page.hasNext) { return 'complete'; }
      if (removed.size >= maxRemove) { return 'limit'; }

      report({phase: 'removing'});
      let batch = 0;
      for (const entry of page.items) {
        const videoId = videoIdOf(entry);
        if (!videoId || entry.status !== 'public' || locked.has(videoId)) { continue; }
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
          userId, videoId, seq: removed.size, state: 'unliking', updatedAt: 0,
          title: text(entry.video && entry.video.title), likedAt: text(entry.likedAt)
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
    let reason: LikeRecoveryStopReason = 'error';
    let error: unknown;
    try {
      reason = await collect(session);
    } catch (e) {
      error = e;
    }
    return finish(session, reason, error);
  });

  return {status, run, restore, forgetFailed};
})();

export {LikeHistoryRecovery};
