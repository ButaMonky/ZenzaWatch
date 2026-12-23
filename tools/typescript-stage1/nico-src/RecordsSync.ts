/**
 * Canonical TypeScript source for packages/zenza/src/records/RecordsSync.js (Task1187).
 * いいね・ニコられた・あとで見る・視聴履歴を nvapi から取得して RecordsStore に残す。
 *
 * 2026-12-22 に本人のアカウントで確かめたこと（GET だけ）:
 * - いいね: いいねした順（し直すと日時は元のまま先頭へ動く）。一般会員は50件で止まり canGetNextPage=false・hasNext=true。次のページは 409。
 * - ニコられた: ニコられるたびに1行。続きは cursor に data.next を渡す。totalCount がそのコメントの合計。
 * - あとで見る: pageSize=100 で全件をページごとに取れる。
 * - 視聴履歴: v2。続きは cursor に data.nextCursor。約30日分で終わる。
 */
import type {NVApiClient} from './NVApi';
import type {LikeApiClient} from './LikeApi';
import type {MylistApiLoaderClient} from './MylistApiLoader';
import type {RecordItem, RecordKind, RecordMeta, RecordRow, RecordsRepository, RecordVideo} from './RecordsStore';

declare const RecordsStore: typeof import('./RecordsStore').RecordsStore;
declare const LikesOlderPanel: typeof import('./LikesOlderPanel').LikesOlderPanel;
declare const NVApi: NVApiClient;
declare const LikeApi: LikeApiClient;
declare const MylistApiLoader: MylistApiLoaderClient;
declare const WatchInfoCacheDb: import('./WatchInfoCacheDb').WatchInfoCacheDbClient;

export type RecordsErrorKind = 'LOGIN' | 'NETWORK' | 'API' | 'SCHEMA';
export interface RecordsSyncOptions {
  repository: RecordsRepository;
  call: NVApiClient['call'];
  likeApi: Pick<LikeApiClient, 'like' | 'unlike'>;
  mylistApi: Pick<MylistApiLoaderClient, 'addDeflistItem' | 'removeDeflistItem'>;
  getValue: (key: string) => unknown;
  /** ZenzaWatch で見た時に覚えた動画の情報（watch-info）。 */
  lookupVideo?: (videoId: string) => Promise<Partial<RecordVideo> | null>;
  /** まとめて解除・いいねし直しの途中か、戻し終えていない分があるか。その間の一覧では「消えた」と記録しない。 */
  likesInFlux?: (userId: string) => Promise<boolean>;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
}
interface LikesPage {items: RecordItem[]; hasNext: boolean; canGetNextPage: boolean; complete: boolean}

export interface RecordsEvents {on(name: string, listener: (watchId: string, memo?: string) => void): unknown}

const RecordsSync = (() => {
  const API = 'https://nvapi.nicovideo.jp';
  const PAGE_SIZE = 100;
  const MAX_PAGES = 1000;
  const MINUTE = 60 * 1000;
  const TICK = 5 * MINUTE;
  const RETRY = 10 * MINUTE;
  const USER_TTL = MINUTE;
  const KINDS: readonly RecordKind[] = ['like', 'nicoru', 'watchLater', 'history'];
  /** ニコられたは件数が多く、増えるのを待つ理由も無いので、画面を開いた時だけ取得する。 */
  const PERIODIC: readonly RecordKind[] = ['like', 'watchLater', 'history'];
  type Bag = Record<string, unknown>;
  const bag = (value: unknown): Bag => value && typeof value === 'object' ? value as Bag : {};
  const text = (value: unknown): string => typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
  const num = (value: unknown): number => typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const time = (value: unknown): number | null => {
    const parsed = typeof value === 'string' ? Date.parse(value) : NaN;
    return Number.isFinite(parsed) ? parsed : null;
  };
  const isVideoId = (value: string) => /^[a-z]{2}\d{1,16}$/i.test(value);
  const fail = (kind: RecordsErrorKind, message: string) => Object.assign(new Error(message), {kind});
  const kindOf = (error: unknown) => (error as {kind?: RecordsErrorKind} | null)?.kind;

  const readVideo = (raw: unknown, status: unknown): RecordVideo | null => {
    const video = bag(raw), owner = bag(video.owner), thumbnail = bag(video.thumbnail);
    const videoId = text(video.id), duration = num(video.duration);
    if (!isVideoId(videoId)) { return null; }
    // 状態が無い一覧では、長さが 0 に差し替えられたものを見られない動画とみなす
    const state = text(status) || (duration > 0 ? 'public' : 'unavailable');
    return {videoId, title: text(video.title),
      thumbnailUrl: text(thumbnail.listingUrl) || text(thumbnail.url), duration,
      ownerId: text(owner.id), ownerName: text(owner.name), registeredAt: time(video.registeredAt),
      status: state, detailsKnown: state === 'public'};
  };
  /** 形の合わない1件は null（一覧全体は止めない）。 */
  const readItem = (kind: RecordKind, raw: unknown): RecordItem | null => {
    const item = bag(raw), video = readVideo(item.video, item.status);
    const at = time(kind === 'like' ? item.likedAt : kind === 'nicoru' ? item.createdAt :
      kind === 'watchLater' ? item.addedAt : item.viewedAt);
    if (!video || at === null) { return null; }
    const id = video.videoId;
    if (kind === 'like') { return {id, at, video, message: text(item.thanksMessage)}; }
    if (kind === 'watchLater') { return {id, at, video, itemId: text(item.itemId), memo: text(item.memo)}; }
    if (kind === 'history') { return {id, at, video}; }
    const commentedAt = time(item.commentCreatedAt), vpos = num(item.commentVpos);
    if (commentedAt === null) { return null; }
    // コメントの番号は一覧に無い。同じ動画・日時・位置の自分のコメントを1つとして数える。
    return {id: id + '|' + commentedAt + '|' + vpos, at, video, body: text(item.commentBody), vpos, commentedAt,
      count: num(item.totalCount) || num(item.count) || 1};
  };

  const create = ({repository, call, likeApi, mylistApi, getValue, lookupVideo,
    likesInFlux = async () => false, now = Date.now,
    wait = ms => new Promise<void>(resolve => { setTimeout(resolve, ms); })}: RecordsSyncOptions) => {
    const listeners = new Set<(kind: RecordKind) => void>();
    const running = new Map<RecordKind, Promise<number>>();
    const errors = new Map<RecordKind, string>();
    let queue: Promise<unknown> = Promise.resolve();
    let user: {id: string; at: number} | null = null;
    let userRequest: Promise<string> | null = null;

    const changed = (kind: RecordKind) => {
      for (const listener of [...listeners]) {
        try { listener(kind); } catch { /* 表示の失敗で記録を止めない */ }
      }
    };
    const subscribe = (listener: (kind: RecordKind) => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    };
    const enabled = (kind: RecordKind) => getValue('records.' + kind + '.enabled') !== false;
    const intervalOf = (kind: RecordKind) => Math.max(0, num(getValue('records.' + kind + '.interval'))) * MINUTE;

    const read = async (path: string): Promise<Bag> => {
      const response = await call(API + path);
      if (!response) { throw fail('NETWORK', 'ニコニコに接続できませんでした。'); }
      if (response.status === 401) { throw fail('LOGIN', 'ニコニコにログインすると使えます。'); }
      let json: Bag;
      try { json = bag(await response.json()); } catch { json = {}; }
      if (!response.ok) { throw fail('API', `一覧を取得できませんでした（${response.status}）。`); }
      return bag(json.data);
    };
    /** アカウントごとに記録を分けるため、本人の ID を確かめてから読み書きする。 */
    const getUserId = (): Promise<string> => {
      if (user && Math.abs(now() - user.at) < USER_TTL) { return Promise.resolve(user.id); }
      if (userRequest) { return userRequest; }
      const request = (async () => {
        try {
          const id = text(bag((await read('/v1/users/me')).user).id);
          if (!id) { throw fail('SCHEMA', 'アカウントを確認できませんでした。'); }
          if (user?.id !== id) { await repository.patchMeta('account', {userId: id}); }
          user = {id, at: now()};
          return id;
        } finally { userRequest = null; }
      })();
      return userRequest = request;
    };
    /** 見るだけの時は、通信できなくても最後に確かめた本人の記録を出す。 */
    const getReaderId = async (): Promise<string> => {
      try { return await getUserId(); }
      catch (error) {
        const known = kindOf(error) === 'LOGIN' ? '' : user?.id || (await repository.getMeta('account')).userId;
        if (!known) { throw error; }
        return known;
      }
    };
    const readItems = (kind: RecordKind, raw: unknown): {items: RecordItem[]; complete: boolean} => {
      const items = Array.isArray(raw) ? raw.map(value => readItem(kind, value)).filter((x): x is RecordItem => !!x) : [];
      if (!Array.isArray(raw) || (raw.length && !items.length)) {
        throw fail('SCHEMA', 'ニコニコ側の形式が変わったため、一覧を読み取れませんでした。');
      }
      return {items, complete: items.length === raw.length};
    };
    const fetchLikesPage = async (page: number): Promise<LikesPage> => {
      const data = await read(`/v1/users/me/likes?page=${page}&pageSize=${PAGE_SIZE}`);
      const summary = bag(data.summary);
      return {...readItems('like', data.items), hasNext: summary.hasNext !== false,
        canGetNextPage: summary.canGetNextPage === true && summary.hasNext === true};
    };

    const save = async (userId: string, kind: RecordKind, items: readonly RecordItem[], startedAt: number,
      missing: readonly string[] | 'all' | null, includeCleared = false): Promise<number> => {
      const added = await repository.merge(userId, kind, items, {startedAt, now: now(), missing, includeCleared});
      if (lookupVideo) {
        const ids = items.filter(item => !item.video.detailsKnown).map(item => item.video.videoId);
        for (const video of ids.length ? await repository.getVideos(ids) : []) {
          if (video.detailsKnown) { continue; }
          const found = await lookupVideo(video.videoId).catch(() => null);
          if (found?.title) { await repository.fillVideo({...video, ...found}); }
        }
      }
      return added;
    };

    /**
     * 前の一覧にあったのに、続けて載っているはずの範囲から抜けたもの。一覧は50件で切れるので、
     * 今の一番下にある、前からの動画の位置より上だけを調べる（それより下は、新しいいいねで押し出された）。
     */
    const droppedLikes = (before: readonly string[], after: readonly string[]): string[] => {
      const bottom = [...after].reverse().find(id => before.includes(id));
      return bottom === undefined ? [] : before.slice(0, before.indexOf(bottom)).filter(id => !after.includes(id));
    };
    const collectLikes = async (userId: string, meta: RecordMeta): Promise<number> => {
      let added = 0;
      for (let page = 1; page <= MAX_PAGES; page++) {
        const startedAt = now();
        const unsettled = page === 1 && await likesInFlux(userId);
        const result = await fetchLikesPage(page);
        const order = result.items.map(item => item.id);
        const judge = page === 1 && result.complete && !unsettled && !await likesInFlux(userId);
        const saved = await save(userId, 'like', result.items, startedAt,
          !judge ? null : result.hasNext ? droppedLikes(meta.order || [], order) : 'all');
        if (page === 1) { await repository.patchMeta(meta.key, {order: judge ? order : []}); }
        added += saved;
        // 一度最後まで取り終えていれば、新しい動画が無いページまでで十分
        if (!result.canGetNextPage || (meta.completedAt && saved === 0)) { break; }
        await wait(1000);
      }
      return added;
    };
    const collectWatchLater = async (userId: string): Promise<number> => {
      const startedAt = now(), items: RecordItem[] = [];
      let complete = true;
      for (let page = 1; page <= MAX_PAGES; page++) {
        const list = bag((await read('/v1/users/me/watch-later?sortKey=addedAt&sortOrder=desc' +
          `&pageSize=${PAGE_SIZE}&page=${page}`)).watchLater);
        const result = readItems('watchLater', list.items);
        items.push(...result.items);
        complete = complete && result.complete;
        if (list.hasNext !== true) { break; }
        await wait(500);
      }
      return save(userId, 'watchLater', items, startedAt, complete ? 'all' : null);
    };
    const collectHistory = async (userId: string, meta: RecordMeta): Promise<number> => {
      const startedAt = now(), known = meta.newestAt || 0, items: RecordItem[] = [];
      let failure: unknown = null, cursor = '';
      for (let page = 1; page <= MAX_PAGES; page++) {
        try {
          const data = await read(`/v2/users/me/watch/history?limit=${PAGE_SIZE}` +
            (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
          const result = readItems('history', data.items);
          items.push(...result.items);
          const next = text(data.nextCursor);
          if (!next || next === cursor || !result.items.length || result.items.some(item => item.at <= known)) { break; }
          cursor = next;
        } catch (error) {
          failure = error;
          break;
        }
        await wait(500);
      }
      // 途中で失敗しても取れた分は残す。newestAt を進めないので、次回は最後まで取り直す。
      const added = items.length || !failure ? await save(userId, 'history', items, startedAt, null) : 0;
      if (failure) { throw failure; }
      await repository.patchMeta(meta.key, {newestAt: Math.max(known, ...items.map(item => item.at))});
      const limit = num(getValue('records.history.limit'));
      if (limit > 0) { await repository.trim(userId, 'history', limit); }
      return added;
    };
    const collectNicoru = async (userId: string, meta: RecordMeta, older: boolean): Promise<number> => {
      const pages = Math.max(1, Math.min(200, num(getValue('records.nicoru.pages')) || 10));
      const known = older ? '' : meta.newestId || '';
      let cursor = older ? meta.olderCursor || '' : '', newest = '', added = 0, reached = false;
      if (older && !cursor) { return 0; }
      for (let page = 1; page <= pages; page++) {
        const startedAt = now();
        const data = await read(`/v1/users/me/nicoru/receive?limit=${PAGE_SIZE}&byVideoOwner=false` +
          (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
        const raw = data.items;
        const ids = (Array.isArray(raw) ? raw : []).map(value => text(bag(value).id));
        newest = newest || ids[0] || '';
        // 番号は新しい順に並ぶ。覚えている番号まで来たら、その先は取得済み。
        const fresh = Array.isArray(raw) && known ? raw.filter((_, index) => ids[index]! > known) : raw;
        added += await save(userId, 'nicoru', readItems('nicoru', fresh).items, startedAt, null);
        const next = text(data.next);
        reached = Array.isArray(fresh) && fresh.length < ids.length;
        const last = !next || next === cursor || !ids.length;
        cursor = last ? '' : next;
        if (older) { await repository.patchMeta(meta.key, {olderCursor: cursor}); }
        if (reached || last) { break; }
        if (page < pages) { await wait(300); }
      }
      // 上限で止まった時は、そこから先を「もっと古い分」として続けられるようにする
      if (!older) {
        await repository.patchMeta(meta.key, {...(newest ? {newestId: newest} : {}), ...(reached ? {} : {olderCursor: cursor})});
      }
      return added;
    };

    const collect = async (kind: RecordKind, older: boolean): Promise<number> => {
      const userId = await getUserId(), key = RecordsStore.syncKey(userId, kind);
      const meta = {...await repository.getMeta(key), key};
      const added = kind === 'like' ? await collectLikes(userId, meta) :
        kind === 'watchLater' ? await collectWatchLater(userId) :
          kind === 'history' ? await collectHistory(userId, meta) : await collectNicoru(userId, meta, older);
      const finished = now();
      await repository.patchMeta(key, {lastSuccessAt: finished, completedAt: finished});
      return added;
    };
    const run = (kind: RecordKind, older = false): Promise<number> => {
      const current = running.get(kind);
      if (current) { return current; }
      const attempt = queue.then(async () => {
        try {
          const added = await collect(kind, older);
          errors.delete(kind);
          return added;
        } catch (error) {
          errors.set(kind, kindOf(error) ? (error as Error).message : '記録を保存できませんでした。');
          throw error;
        } finally {
          running.delete(kind);
          changed(kind);
        }
      });
      // 種類をまたいで1つずつ取得し、同時に何本も通信しない
      queue = attempt.catch(() => {});
      running.set(kind, attempt);
      changed(kind);
      return attempt;
    };
    /** 今すぐ取得する。新しく覚えた件数を返す。同じ種類の重なった呼び出しは1回にまとめる。 */
    const sync = (kind: RecordKind): Promise<number> => run(kind);
    /** ニコられた: 取得済みの分より古いものを続きから取得する。 */
    const syncOlderNicoru = (): Promise<number> => run('nicoru', true);
    /** 前回から interval 以上たっていて、ほかのタブが取得していない時だけ取得する。 */
    const syncIfDue = async (kind: RecordKind, interval: number): Promise<boolean> => {
      if (!enabled(kind) || running.has(kind) || !await repository.claim(kind, now(), interval)) { return false; }
      try {
        await sync(kind);
        return true;
      } catch (error) {
        const reason = kindOf(error);
        if ((reason === 'NETWORK' || reason === 'API') && interval > RETRY) {
          await repository.patchMeta(RecordsStore.scheduleKey(kind), {lastAttemptAt: now() - interval + RETRY});
        }
        throw error;
      }
    };
    /** 開いている間、定期的に取得する。戻り値で止める。 */
    const start = (isVisible: () => boolean = () => true): () => void => {
      let checking = false;
      const check = async () => {
        if (checking || (getValue('records.visibleOnly') === true && !isVisible())) { return; }
        checking = true;
        try {
          for (const kind of PERIODIC) {
            const interval = intervalOf(kind);
            if (interval > 0) { await syncIfDue(kind, interval); }
          }
        } catch (error) {
          if (kindOf(error) !== 'LOGIN') { console.warn('Records sync failed'); }
        } finally { checking = false; }
      };
      const first = setTimeout(() => { void check(); }, Math.max(5, num(getValue('records.startDelay')) || 15) * 1000);
      const timer = setInterval(() => { void check(); }, TICK);
      return () => { clearTimeout(first); clearInterval(timer); };
    };

    const list = async (kind: RecordKind): Promise<{rows: RecordRow[]; meta: RecordMeta}> => {
      const userId = await getReaderId();
      const [rows, meta] = await Promise.all([repository.list(userId, kind),
        repository.getMeta(RecordsStore.syncKey(userId, kind))]);
      return {rows, meta};
    };
    const counts = async () => repository.counts(await getReaderId(), KINDS);

    const localVideo = (video: Partial<RecordVideo> & {videoId: string}): RecordVideo => ({
      title: '', thumbnailUrl: '', duration: 0, ownerId: '', ownerName: '', registeredAt: null,
      status: video.title ? 'public' : '', detailsKnown: !!video.title, ...video});
    /** ZenzaWatch での操作をすぐ残す。種類が OFF なら何もしない。 */
    const recordAdded = async (kind: RecordKind, video: Partial<RecordVideo> & {videoId: string},
      extra: {message?: string; memo?: string} = {}): Promise<void> => {
      if (!enabled(kind) || !isVideoId(video.videoId)) { return; }
      const at = now();
      await repository.recordLocal(await getUserId(), kind, {id: video.videoId, at, video: localVideo(video), ...extra}, at);
      changed(kind);
    };
    const recordRemoved = async (kind: RecordKind, videoId: string): Promise<void> => {
      if (await repository.recordRemoved(await getUserId(), kind, videoId, now())) { changed(kind); }
    };
    const like = async (video: RecordVideo): Promise<string> => {
      const message = text(bag(bag(await likeApi.like(video.videoId)).data).thanksMessage);
      await recordAdded('like', video, {message});
      return message;
    };
    const unlike = async (videoId: string): Promise<void> => {
      await likeApi.unlike(videoId);
      await recordRemoved('like', videoId);
    };
    const addWatchLater = async (video: RecordVideo, memo = ''): Promise<void> => {
      await mylistApi.addDeflistItem(video.videoId, memo);
      await recordAdded('watchLater', video, {memo});
    };
    const removeWatchLater = async (videoId: string): Promise<void> => {
      await mylistApi.removeDeflistItem(videoId);
      await recordRemoved('watchLater', videoId);
    };
    const forget = async (kind: RecordKind, id: string): Promise<void> => {
      await repository.forget(await getReaderId(), kind, id);
      changed(kind);
    };

    /** この端末の記録を種類ごと消す。ニコニコのいいね・あとで見る・視聴履歴は変えない。 */
    const clear = async (kind: RecordKind, keepAway: boolean): Promise<number> => {
      const userId = await getReaderId();
      if (kind === 'like' && await likesInFlux(userId)) {
        throw fail('API', '一時的に解除したいいねを戻し終えていないため、いいねの記録は消せません。先に「元に戻す」を終わらせてください。');
      }
      const removed = await repository.clear(userId, kind, now(), keepAway);
      changed(kind);
      return removed;
    };
    /** ファイルの記録を、今のアカウントの記録に足す。 */
    const importRows = async (kind: RecordKind, rows: readonly RecordRow[]): Promise<number> => {
      const added = await repository.importRows(await getReaderId(), kind, rows);
      changed(kind);
      return added;
    };

    /** まとめて解除・いいねし直しをする機能から、解除する前に API の items をそのまま受け取って残す。 */
    const saveLikes = async (raw: readonly unknown[]): Promise<number> => {
      const {items, complete} = readItems('like', raw);
      // 1件でも読めなければ、解除へ進ませない
      if (!complete) { throw fail('SCHEMA', '読み取れないいいねがあるため、中止しました。'); }
      const userId = await getUserId();
      const added = await save(userId, 'like', items, now(), null, true);
      await repository.patchMeta(RecordsStore.syncKey(userId, 'like'), {order: []});
      changed('like');
      return added;
    };
    return {subscribe, enabled, sync, syncIfDue, syncOlderNicoru, start, list, counts, like, unlike,
      addWatchLater, removeWatchLater, recordAdded, recordRemoved, forget, clear, importRows, getUserId, saveLikes,
      isSyncing: (kind: RecordKind) => running.has(kind),
      errorOf: (kind: RecordKind) => errors.get(kind) || '',
      repository};
  };

  let instance: ReturnType<typeof create> | null = null;
  /** ZenzaWatch で見た動画なら、題名などが watch-info に残っている。 */
  const lookupWatchInfo = async (videoId: string): Promise<Partial<RecordVideo> | null> => {
    const info = bag(bag(await WatchInfoCacheDb.get(videoId)).videoInfo), owner = bag(info.owner);
    return info.title ? {title: text(info.title), thumbnailUrl: text(info.thumbnail), duration: num(info.duration),
      ownerId: text(owner.id), ownerName: text(owner.name)} : null;
  };
  /**
   * 起動時に1回だけ呼ぶ。記録はニコニコ動画のページの保存領域に置くので、ほかのサイトでは使わない（null）。
   */
  const connect = (getValue: (key: string) => unknown, emitter: RecordsEvents): ReturnType<typeof create> | null => {
    if (instance || location.hostname !== 'www.nicovideo.jp' || !window.indexedDB) { return instance; }
    const service = instance = create({repository: RecordsStore.create(window.indexedDB), call: NVApi.call,
      likeApi: LikeApi, mylistApi: MylistApiLoader, getValue, lookupVideo: lookupWatchInfo,
      likesInFlux: LikesOlderPanel.inFlux});
    const quiet = () => { console.warn('Records update failed'); };
    let timer: ReturnType<typeof setTimeout> | undefined;
    emitter.on('deflistAdd', (watchId: string, memo?: string) => {
      if (!service.enabled('watchLater')) { return; }
      service.recordAdded('watchLater', {videoId: watchId}, {memo: memo || ''}).catch(quiet);
      // 題名などは一覧にしか無いので、続けて登録が終わった頃に1回だけ取り直す
      clearTimeout(timer);
      timer = setTimeout(() => { service.sync('watchLater').catch(quiet); }, 5000);
    });
    emitter.on('deflistRemove', (watchId: string) => { service.recordRemoved('watchLater', watchId).catch(quiet); });
    service.start(() => document.visibilityState === 'visible');
    // 一時的に解除したいいねは、記録の設定に関係なく、必ず元に戻す
    LikesOlderPanel.watch({service, getValue, notify: () => {}});
    return service;
  };
  /** 起動前と、記録を使えない場所では null。 */
  const shared = () => instance;
  return {create, connect, shared, readItem, KINDS, PERIODIC};
})();
export type RecordsService = ReturnType<typeof RecordsSync.create>;
export {RecordsSync};
