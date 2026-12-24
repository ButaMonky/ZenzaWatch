import {RecordsStore} from './RecordsStore';
import {LikesOlderPanel} from './LikesOlderPanel';
import {NVApi} from '../../../lib/src/nico/NVApi';
import {LikeApi} from '../../../lib/src/nico/LikeApi.js';
import {MylistApiLoader} from '../../../lib/src/nico/MylistApiLoader';
import {WatchInfoCacheDb} from '../../../lib/src/nico/WatchInfoCacheDb';
import {NicoSearchApiV2Loader} from '../../../lib/src/nico/VideoSearch';
// GENERATED FROM tools/typescript-stage1/nico-src/RecordsSync.ts (Task1187). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require RecordsStore
//@require LikesOlderPanel
//@require NVApi
//@require LikeApi
const RecordsSync = (() => {
    const API = 'https://nvapi.nicovideo.jp';
    const PAGE_SIZE = 100;
    const MAX_PAGES = 1000;
    const MINUTE = 60 * 1000;
    const TICK = 5 * MINUTE;
    const RETRY = 10 * MINUTE;
    const USER_TTL = MINUTE;
    const STATS_TTL = 24 * 60 * MINUTE;
    const STATS_CHUNK = 100;
    const KINDS = ['like', 'nicoru', 'watchLater', 'history'];
    /** ニコられたは件数が多く、増えるのを待つ理由も無いので、画面を開いた時だけ取得する。 */
    const PERIODIC = ['like', 'watchLater', 'history'];
    /** 見たとみなす記録。「あとで見る」は、まだ見ていない動画の一覧なので入れない。 */
    const WATCHED = ['history', 'like', 'nicoru'];
    const WATCHED_DELAY = 300;
    const bag = (value) => value && typeof value === 'object' ? value : {};
    const text = (value) => typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
    const num = (value) => typeof value === 'number' && Number.isFinite(value) ? value : 0;
    const time = (value) => {
        const parsed = typeof value === 'string' ? Date.parse(value) : NaN;
        return Number.isFinite(parsed) ? parsed : null;
    };
    const isVideoId = (value) => /^[a-z]{2}\d{1,16}$/i.test(value);
    const fail = (kind, message) => Object.assign(new Error(message), { kind });
    const kindOf = (error) => error?.kind;
    const readVideo = (raw, status) => {
        const video = bag(raw), owner = bag(video.owner), thumbnail = bag(video.thumbnail);
        const videoId = text(video.id), duration = num(video.duration);
        if (!isVideoId(videoId)) {
            return null;
        }
        // 状態が無い一覧では、長さが 0 に差し替えられたものを見られない動画とみなす
        const state = text(status) || (duration > 0 ? 'public' : 'unavailable'), known = state === 'public';
        // 一覧に数が付いていれば、別に取りに行かなくて済む
        const count = bag(video.count), hasCount = known && typeof count.view === 'number';
        return { videoId, title: text(video.title),
            thumbnailUrl: text(thumbnail.listingUrl) || text(thumbnail.url), duration,
            ownerId: text(owner.id), ownerName: text(owner.name), registeredAt: time(video.registeredAt),
            status: state, detailsKnown: known,
            ...(hasCount ? { viewCount: num(count.view), commentCount: num(count.comment), mylistCount: num(count.mylist),
                likeCount: num(count.like), statsAt: Date.now() } : {}) };
    };
    /** 形の合わない1件は null（一覧全体は止めない）。 */
    const readItem = (kind, raw) => {
        const item = bag(raw), video = readVideo(item.video, item.status);
        const at = time(kind === 'like' ? item.likedAt : kind === 'nicoru' ? item.createdAt :
            kind === 'watchLater' ? item.addedAt : item.viewedAt);
        if (!video || at === null) {
            return null;
        }
        const id = video.videoId;
        if (kind === 'like') {
            return { id, at, video, message: text(item.thanksMessage) };
        }
        if (kind === 'watchLater') {
            return { id, at, video, itemId: text(item.itemId), memo: text(item.memo) };
        }
        if (kind === 'history') {
            return { id, at, video };
        }
        const commentedAt = time(item.commentCreatedAt), vpos = num(item.commentVpos);
        if (commentedAt === null) {
            return null;
        }
        // コメントの番号は一覧に無い。同じ動画・日時・位置の自分のコメントを1つとして数える。
        return { id: id + '|' + commentedAt + '|' + vpos, at, video, body: text(item.commentBody), vpos, commentedAt,
            count: num(item.totalCount) || num(item.count) || 1 };
    };
    const create = ({ repository, call, likeApi, mylistApi, getValue, lookupVideo, lookupStats, likesInFlux = async () => false, now = Date.now, wait = ms => new Promise(resolve => { setTimeout(resolve, ms); }) }) => {
        const listeners = new Set();
        const running = new Map();
        const errors = new Map();
        let queue = Promise.resolve();
        let user = null;
        let userRequest = null;
        /** 今、数を調べている動画。 */
        const asking = new Set();
        const changed = (kind, updated = true, added) => {
            for (const listener of [...listeners]) {
                try {
                    listener(kind, updated, added);
                }
                catch { /* 表示の失敗で記録を止めない */ }
            }
        };
        const subscribe = (listener) => {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        };
        const enabled = (kind) => getValue('records.' + kind + '.enabled') !== false;
        const intervalOf = (kind) => Math.max(0, num(getValue('records.' + kind + '.interval'))) * MINUTE;
        const read = async (path) => {
            const response = await call(API + path);
            if (!response) {
                throw fail('NETWORK', 'ニコニコに接続できませんでした。');
            }
            if (response.status === 401) {
                throw fail('LOGIN', 'ニコニコにログインすると使えます。');
            }
            let json;
            try {
                json = bag(await response.json());
            }
            catch {
                json = {};
            }
            if (!response.ok) {
                throw fail('API', `一覧を取得できませんでした（${response.status}）。`);
            }
            return bag(json.data);
        };
        /** アカウントごとに記録を分けるため、本人の ID を確かめてから読み書きする。 */
        const getUserId = () => {
            if (user && Math.abs(now() - user.at) < USER_TTL) {
                return Promise.resolve(user.id);
            }
            if (userRequest) {
                return userRequest;
            }
            const request = (async () => {
                try {
                    const id = text(bag((await read('/v1/users/me')).user).id);
                    if (!id) {
                        throw fail('SCHEMA', 'アカウントを確認できませんでした。');
                    }
                    if (user?.id !== id) {
                        await repository.patchMeta('account', { userId: id });
                    }
                    user = { id, at: now() };
                    loggedOut = false;
                    return id;
                }
                finally {
                    userRequest = null;
                }
            })();
            return userRequest = request;
        };
        /** 記録を消す・足す時。必ず本人を確かめ、通信できない時だけ、最後に確かめた本人とみなす。 */
        const getOwnerId = async () => {
            try {
                return await getUserId();
            }
            catch (error) {
                const known = kindOf(error) === 'LOGIN' ? '' : user?.id || (await repository.getMeta('account')).userId;
                if (!known) {
                    throw error;
                }
                return known;
            }
        };
        /** 見るだけの時は、最後に確かめた本人の記録をすぐ出す。本人の確認は裏で行い、違っていたら知らせて読み直させる。 */
        let loggedOut = false;
        const getReaderId = async () => {
            if (loggedOut) {
                return getUserId();
            }
            const known = user?.id || (await repository.getMeta('account')).userId;
            if (!known) {
                return getUserId();
            }
            getUserId().then(id => { if (id !== known) {
                for (const kind of KINDS) {
                    changed(kind);
                }
            } }, error => {
                if (kindOf(error) !== 'LOGIN' || loggedOut) {
                    return;
                }
                loggedOut = true;
                for (const kind of KINDS) {
                    changed(kind);
                }
            });
            return known;
        };
        const readItems = (kind, raw) => {
            const items = Array.isArray(raw) ? raw.map(value => readItem(kind, value)).filter((x) => !!x) : [];
            if (!Array.isArray(raw) || (raw.length && !items.length)) {
                throw fail('SCHEMA', 'ニコニコ側の形式が変わったため、一覧を読み取れませんでした。');
            }
            return { items, complete: items.length === raw.length };
        };
        const fetchLikesPage = async (page) => {
            const data = await read(`/v1/users/me/likes?page=${page}&pageSize=${PAGE_SIZE}`);
            const summary = bag(data.summary);
            return { ...readItems('like', data.items), hasNext: summary.hasNext !== false,
                canGetNextPage: summary.canGetNextPage === true && summary.hasNext === true };
        };
        const save = async (userId, kind, items, startedAt, missing, includeCleared = false) => {
            const added = await repository.merge(userId, kind, items, { startedAt, now: now(), missing, includeCleared });
            // 取得の途中でも、増えた分はすぐ画面に出す
            if (added) {
                changed(kind);
            }
            if (lookupVideo) {
                const ids = items.filter(item => !item.video.detailsKnown).map(item => item.video.videoId);
                for (const video of ids.length ? await repository.getVideos(ids) : []) {
                    if (video.detailsKnown) {
                        continue;
                    }
                    const found = await lookupVideo(video.videoId).catch(() => null);
                    if (found?.title) {
                        await repository.fillVideo({ ...video, ...found });
                    }
                }
            }
            return added;
        };
        /**
         * 前の一覧にあったのに、続けて載っているはずの範囲から抜けたもの。一覧は50件で切れるので、
         * 今の一番下にある、前からの動画の位置より上だけを調べる（それより下は、新しいいいねで押し出された）。
         */
        const droppedLikes = (before, after) => {
            const bottom = [...after].reverse().find(id => before.includes(id));
            return bottom === undefined ? [] : before.slice(0, before.indexOf(bottom)).filter(id => !after.includes(id));
        };
        const collectLikes = async (userId, meta) => {
            let added = 0;
            for (let page = 1; page <= MAX_PAGES; page++) {
                const startedAt = now();
                const unsettled = page === 1 && await likesInFlux(userId);
                const result = await fetchLikesPage(page);
                const order = result.items.map(item => item.id);
                const judge = page === 1 && result.complete && !unsettled && !await likesInFlux(userId);
                const saved = await save(userId, 'like', result.items, startedAt, !judge ? null : result.hasNext ? droppedLikes(meta.order || [], order) : 'all');
                if (page === 1) {
                    await repository.patchMeta(meta.key, { order: judge ? order : [] });
                }
                added += saved;
                // 一度最後まで取り終えていれば、新しい動画が無いページまでで十分
                if (!result.canGetNextPage || (meta.completedAt && saved === 0)) {
                    break;
                }
                await wait(1000);
            }
            return added;
        };
        const collectWatchLater = async (userId) => {
            const startedAt = now(), items = [];
            let complete = true;
            for (let page = 1; page <= MAX_PAGES; page++) {
                const list = bag((await read('/v1/users/me/watch-later?sortKey=addedAt&sortOrder=desc' +
                    `&pageSize=${PAGE_SIZE}&page=${page}`)).watchLater);
                const result = readItems('watchLater', list.items);
                items.push(...result.items);
                complete = complete && result.complete;
                if (list.hasNext !== true) {
                    break;
                }
                await wait(500);
            }
            return save(userId, 'watchLater', items, startedAt, complete ? 'all' : null);
        };
        const collectHistory = async (userId, meta) => {
            const startedAt = now(), known = meta.newestAt || 0, items = [];
            let failure = null, cursor = '';
            for (let page = 1; page <= MAX_PAGES; page++) {
                try {
                    const data = await read(`/v2/users/me/watch/history?limit=${PAGE_SIZE}` +
                        (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
                    const result = readItems('history', data.items);
                    items.push(...result.items);
                    const next = text(data.nextCursor);
                    if (!next || next === cursor || !result.items.length || result.items.some(item => item.at <= known)) {
                        break;
                    }
                    cursor = next;
                }
                catch (error) {
                    failure = error;
                    break;
                }
                await wait(500);
            }
            // 途中で失敗しても取れた分は残す。newestAt を進めないので、次回は最後まで取り直す。
            const added = items.length || !failure ? await save(userId, 'history', items, startedAt, null) : 0;
            if (failure) {
                throw failure;
            }
            await repository.patchMeta(meta.key, { newestAt: Math.max(known, ...items.map(item => item.at)) });
            const limit = num(getValue('records.history.limit'));
            if (limit > 0) {
                await repository.trim(userId, 'history', limit);
            }
            return added;
        };
        const collectNicoru = async (userId, meta, older) => {
            const pages = Math.max(1, Math.min(200, num(getValue('records.nicoru.pages')) || 10));
            const known = older ? '' : meta.newestId || '';
            let cursor = older ? meta.olderCursor || '' : '', newest = '', added = 0, reached = false;
            if (older && !cursor) {
                return 0;
            }
            for (let page = 1; page <= pages; page++) {
                const startedAt = now();
                const data = await read(`/v1/users/me/nicoru/receive?limit=${PAGE_SIZE}&byVideoOwner=false` +
                    (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
                const raw = data.items;
                const ids = (Array.isArray(raw) ? raw : []).map(value => text(bag(value).id));
                newest = newest || ids[0] || '';
                // 番号は新しい順に並ぶ。覚えている番号まで来たら、その先は取得済み。
                const fresh = Array.isArray(raw) && known ? raw.filter((_, index) => ids[index] > known) : raw;
                added += await save(userId, 'nicoru', readItems('nicoru', fresh).items, startedAt, null);
                const next = text(data.next);
                reached = Array.isArray(fresh) && fresh.length < ids.length;
                const last = !next || next === cursor || !ids.length;
                cursor = last ? '' : next;
                if (older) {
                    await repository.patchMeta(meta.key, { olderCursor: cursor });
                }
                if (reached || last) {
                    break;
                }
                if (page < pages) {
                    await wait(300);
                }
            }
            // 上限で止まった時は、そこから先を「もっと古い分」として続けられるようにする
            if (!older) {
                await repository.patchMeta(meta.key, { ...(newest ? { newestId: newest } : {}), ...(reached ? {} : { olderCursor: cursor }) });
            }
            return added;
        };
        const collect = async (kind, older) => {
            const userId = await getUserId(), key = RecordsStore.syncKey(userId, kind);
            const meta = { ...await repository.getMeta(key), key };
            const added = kind === 'like' ? await collectLikes(userId, meta) :
                kind === 'watchLater' ? await collectWatchLater(userId) :
                    kind === 'history' ? await collectHistory(userId, meta) : await collectNicoru(userId, meta, older);
            const finished = now();
            await repository.patchMeta(key, { lastSuccessAt: finished, completedAt: finished });
            return added;
        };
        const run = (kind, older = false) => {
            const current = running.get(kind);
            if (current) {
                return current;
            }
            const attempt = queue.then(async () => {
                try {
                    const added = await collect(kind, older);
                    errors.delete(kind);
                    return added;
                }
                catch (error) {
                    errors.set(kind, kindOf(error) ? error.message : '記録を保存できませんでした。');
                    throw error;
                }
                finally {
                    running.delete(kind);
                    changed(kind);
                }
            });
            // 種類をまたいで1つずつ取得し、同時に何本も通信しない
            queue = attempt.catch(() => { });
            running.set(kind, attempt);
            changed(kind, false);
            return attempt;
        };
        /** 今すぐ取得する。新しく覚えた件数を返す。同じ種類の重なった呼び出しは1回にまとめる。 */
        const sync = (kind) => run(kind);
        /** ニコられた: 取得済みの分より古いものを続きから取得する。 */
        const syncOlderNicoru = () => run('nicoru', true);
        /** 前回から interval 以上たっていて、ほかのタブが取得していない時だけ取得する。 */
        const syncIfDue = async (kind, interval) => {
            if (!enabled(kind) || running.has(kind) || !await repository.claim(kind, now(), interval)) {
                return false;
            }
            try {
                await sync(kind);
                return true;
            }
            catch (error) {
                const reason = kindOf(error);
                if ((reason === 'NETWORK' || reason === 'API') && interval > RETRY) {
                    await repository.patchMeta(RecordsStore.scheduleKey(kind), { lastAttemptAt: now() - interval + RETRY });
                }
                throw error;
            }
        };
        /** 開いている間、定期的に取得する。戻り値で止める。 */
        const start = (isVisible = () => true) => {
            let checking = false;
            const check = async () => {
                if (checking || (getValue('records.visibleOnly') === true && !isVisible())) {
                    return;
                }
                checking = true;
                try {
                    for (const kind of PERIODIC) {
                        const interval = intervalOf(kind);
                        if (interval > 0) {
                            await syncIfDue(kind, interval);
                        }
                    }
                }
                catch (error) {
                    if (kindOf(error) !== 'LOGIN') {
                        console.warn('Records sync failed');
                    }
                }
                finally {
                    checking = false;
                }
            };
            const first = setTimeout(() => { void check(); }, Math.max(5, num(getValue('records.startDelay')) || 15) * 1000);
            const timer = setInterval(() => { void check(); }, TICK);
            return () => { clearTimeout(first); clearInterval(timer); };
        };
        const list = async (kind) => {
            const userId = await getReaderId();
            const [rows, meta] = await Promise.all([repository.list(userId, kind),
                repository.getMeta(RecordsStore.syncKey(userId, kind))]);
            return { rows, meta };
        };
        /**
         * 再生数などを、まだ取っていない・古い動画の分だけ、100本ずつまとめて取る。取れた分から保存して知らせる。
         * 元の索引が1日1回ほどの更新なので、STATS_TTL の間は聞き直さない。
         */
        const fetchStats = async (videos, saved, onSaved) => {
            if (!lookupStats) {
                return;
            }
            const limit = now() - STATS_TTL;
            const ids = [...new Set(videos.filter(video => (video.statsAt || 0) < limit && !asking.has(video.videoId)).map(video => video.videoId))];
            for (const id of ids) {
                asking.add(id);
            }
            try {
                const left = [...ids];
                const work = async () => {
                    while (left.length) {
                        const chunk = left.splice(0, STATS_CHUNK);
                        try {
                            if (await repository.saveStats(chunk, await lookupStats(chunk), now(), saved)) {
                                await onSaved();
                            }
                        }
                        catch (error) {
                            // 1つ失敗したら、残りは頼まない
                            left.length = 0;
                            throw error;
                        }
                    }
                };
                await Promise.all([work(), work(), work()]);
            }
            finally {
                for (const id of ids) {
                    asking.delete(id);
                }
            }
        };
        const refreshStats = (kind, rows) => fetchStats(rows.map(row => row.video), undefined, () => changed(kind));
        /** しおりの保存一覧にある動画の再生数など。videoIds は一覧の全部。届くたびに、覚えている情報の全部を渡す。 */
        const refreshSaved = async (videoIds, onUpdate) => {
            await repository.saveStats([], [], now(), videoIds);
            const known = new Map((await repository.getVideos(videoIds)).map(video => [video.videoId, video.statsAt]));
            await fetchStats(videoIds.map(videoId => ({ videoId, statsAt: known.get(videoId) })), videoIds, async () => onUpdate(await repository.getVideos(videoIds)));
        };
        const likedIds = async () => repository.likedIds(await getReaderId());
        /**
         * Task1200: 見た動画のIDを1つの Set で持つ。1本の判定は Set を1回引くだけで、保存先は読まない。
         * 再生した分は足すだけにし、まとめて変わった時だけ鍵を読み直す。最後に確かめた本人の記録を使い、通信はしない。
         */
        const watched = (() => {
            const watchers = new Set();
            let ids = new Set(), owner = '', isReady = false, isKnown = false, stale = false;
            let loading = null, timer;
            const tell = (diff) => {
                for (const watcher of diff.size ? [...watchers] : []) {
                    try {
                        watcher(diff);
                    }
                    catch { /* 表示の失敗で記録を止めない */ }
                }
            };
            const read = async () => {
                let next = ids;
                do {
                    stale = false;
                    owner = loggedOut ? '' : user?.id || (await repository.getMeta('account')).userId || '';
                    next = owner ? await repository.videoIdsOf(owner, WATCHED) : new Set();
                } while (stale);
                isKnown = !!owner;
                const before = ids, diff = new Set();
                ids = next;
                for (const id of next) {
                    if (!before.has(id)) {
                        diff.add(id);
                    }
                }
                for (const id of before) {
                    if (!next.has(id)) {
                        diff.add(id);
                    }
                }
                tell(diff);
            };
            const load = () => loading ||= read().catch(() => { isKnown = false; console.warn('Records read failed'); })
                .finally(() => { loading = null; isReady = true; });
            const refresh = () => {
                if (!watchers.size) {
                    return;
                }
                stale = true;
                clearTimeout(timer);
                timer = setTimeout(() => { void load(); }, WATCHED_DELAY);
            };
            subscribe((kind, updated, added) => {
                if (!updated || !WATCHED.includes(kind)) {
                    return;
                }
                if (!added || loading || !isReady || owner !== user?.id) {
                    refresh();
                    return;
                }
                if (!ids.has(added)) {
                    ids.add(added);
                    tell(new Set([added]));
                }
            });
            return {
                has: id => ids.has(id),
                get isReady() { return isReady; },
                get isKnown() { return isKnown; },
                ready: () => isReady ? Promise.resolve() : load(),
                refresh,
                subscribe: listener => {
                    watchers.add(listener);
                    if (!isReady) {
                        void load();
                    }
                    return () => { watchers.delete(listener); };
                }
            };
        })();
        const counts = async () => repository.counts(await getReaderId(), KINDS);
        const localVideo = (video) => ({
            title: '', thumbnailUrl: '', duration: 0, ownerId: '', ownerName: '', registeredAt: null,
            status: video.title ? 'public' : '', detailsKnown: !!video.title, ...video
        });
        /** ZenzaWatch での操作をすぐ残す。種類が OFF なら何もしない。 */
        const recordAdded = async (kind, video, extra = {}) => {
            if (!enabled(kind) || !isVideoId(video.videoId)) {
                return;
            }
            const at = now();
            await repository.recordLocal(await getUserId(), kind, { id: video.videoId, at, video: localVideo(video), ...extra }, at);
            changed(kind, true, video.videoId);
        };
        const recordRemoved = async (kind, videoId) => {
            if (await repository.recordRemoved(await getUserId(), kind, videoId, now())) {
                changed(kind);
            }
        };
        const like = async (video) => {
            const message = text(bag(bag(await likeApi.like(video.videoId)).data).thanksMessage);
            await recordAdded('like', video, { message });
            return message;
        };
        const unlike = async (videoId) => {
            await likeApi.unlike(videoId);
            await recordRemoved('like', videoId);
        };
        const addWatchLater = async (video, memo = '') => {
            await mylistApi.addDeflistItem(video.videoId, memo);
            await recordAdded('watchLater', video, { memo });
        };
        const removeWatchLater = async (videoId) => {
            await mylistApi.removeDeflistItem(videoId);
            await recordRemoved('watchLater', videoId);
        };
        const forget = async (kind, id) => {
            await repository.forget(await getOwnerId(), kind, id);
            changed(kind);
        };
        /** この端末の記録を種類ごと消す。ニコニコのいいね・あとで見る・視聴履歴は変えない。 */
        const clear = async (kind, keepAway) => {
            const userId = await getOwnerId();
            if (kind === 'like' && await likesInFlux(userId)) {
                throw fail('API', '一時的に解除したいいねを戻し終えていないため、いいねの記録は消せません。先に「元に戻す」を終わらせてください。');
            }
            const removed = await repository.clear(userId, kind, now(), keepAway);
            changed(kind);
            return removed;
        };
        /** ファイルの記録を、今のアカウントの記録に足す。 */
        const importRows = async (kind, rows) => {
            const added = await repository.importRows(await getOwnerId(), kind, rows);
            changed(kind);
            return added;
        };
        /** まとめて解除・いいねし直しをする機能から、解除する前に API の items をそのまま受け取って残す。 */
        const saveLikes = async (raw) => {
            const { items, complete } = readItems('like', raw);
            // 1件でも読めなければ、解除へ進ませない
            if (!complete) {
                throw fail('SCHEMA', '読み取れないいいねがあるため、中止しました。');
            }
            const userId = await getUserId();
            const added = await save(userId, 'like', items, now(), null, true);
            await repository.patchMeta(RecordsStore.syncKey(userId, 'like'), { order: [] });
            changed('like');
            return added;
        };
        return { subscribe, watched, enabled, sync, syncIfDue, syncOlderNicoru, start, list, counts, refreshStats, refreshSaved, forgetSaved: () => repository.forgetSaved(), likedIds, like, unlike,
            addWatchLater, removeWatchLater, recordAdded, recordRemoved, forget, clear, importRows, getUserId, saveLikes,
            isSyncing: (kind) => running.has(kind),
            errorOf: (kind) => errors.get(kind) || '',
            repository };
    };
    let instance = null;
    /** ZenzaWatch で見た動画なら、題名などが watch-info に残っている。 */
    const lookupWatchInfo = async (videoId) => {
        const info = bag(bag(await WatchInfoCacheDb.get(videoId)).videoInfo), owner = bag(info.owner);
        return info.title ? { title: text(info.title), thumbnailUrl: text(info.thumbnail), duration: num(info.duration),
            ownerId: text(owner.id), ownerName: text(owner.name) } : null;
    };
    /** 通信用の窓が動かない環境（一部の Firefox など）では返事が来ないので、待ち切ったら失敗にする。 */
    const lookupSnapshot = async (videoIds) => {
        const found = [];
        let timer;
        try {
            await Promise.race([
                NicoSearchApiV2Loader.lookupVideoInfo([...videoIds], rows => {
                    for (const row of rows) {
                        found.push({ videoId: row.id, title: row.title, thumbnailUrl: row.thumbnail, duration: row.duration,
                            registeredAt: time(row.postedAt), viewCount: row.viewCount, commentCount: row.commentCount,
                            mylistCount: row.mylistCount, ...(row.like === undefined ? {} : { likeCount: row.like }) });
                    }
                }),
                new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('snapshot timeout')), 30000); })
            ]);
        }
        finally {
            clearTimeout(timer);
        }
        return found;
    };
    /**
     * 起動時に1回だけ呼ぶ。記録はニコニコ動画のページの保存領域に置くので、ほかのサイトでは使わない（null）。
     */
    const connect = (getValue, emitter) => {
        if (instance || location.hostname !== 'www.nicovideo.jp' || !window.indexedDB) {
            return instance;
        }
        const service = instance = create({ repository: RecordsStore.create(window.indexedDB), call: NVApi.call,
            likeApi: LikeApi, mylistApi: MylistApiLoader, getValue, lookupVideo: lookupWatchInfo, lookupStats: lookupSnapshot,
            likesInFlux: LikesOlderPanel.inFlux });
        const quiet = () => { console.warn('Records update failed'); };
        let timer;
        emitter.on('deflistAdd', (watchId, memo) => {
            if (!service.enabled('watchLater')) {
                return;
            }
            service.recordAdded('watchLater', { videoId: watchId }, { memo: memo || '' }).catch(quiet);
            // 題名などは一覧にしか無いので、続けて登録が終わった頃に1回だけ取り直す
            clearTimeout(timer);
            timer = setTimeout(() => { service.sync('watchLater').catch(quiet); }, 5000);
        });
        emitter.on('deflistRemove', (watchId) => { service.recordRemoved('watchLater', watchId).catch(quiet); });
        service.start(() => document.visibilityState === 'visible');
        // ほかのタブで見た分も、このタブに戻った時に反映する
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') {
            service.watched.refresh();
        } });
        // 一時的に解除したいいねは、記録の設定に関係なく、必ず元に戻す
        LikesOlderPanel.watch({ service, getValue, notify: () => { } });
        return service;
    };
    /** 起動前と、記録を使えない場所では null。 */
    const shared = () => instance;
    return { create, connect, shared, readItem, KINDS, PERIODIC };
})();
//===END===
export {RecordsSync};
