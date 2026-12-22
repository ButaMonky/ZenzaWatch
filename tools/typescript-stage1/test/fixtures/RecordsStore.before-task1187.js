// GENERATED FROM tools/typescript-stage1/nico-src/RecordsStore.ts (Task1187). Edit the .ts and run npm run nico:sync.
//===BEGIN===
const RecordsStore = (() => {
    const DB_NAME = 'zenzawatch-records';
    const VIDEOS = 'videos';
    const ENTRIES = 'entries';
    const META = 'meta';
    /** 操作してから公式の一覧に出るまで約10秒かかる（2026-12-22 実測）。余裕を見て、この間の一覧では状態を変えない。 */
    const SETTLE = 60 * 1000;
    const scheduleKey = (kind) => 'schedule:' + kind;
    const syncKey = (userId, kind) => 'sync:' + userId + ':' + kind;
    const same = (a, b) => {
        if (!a) {
            return false;
        }
        const left = a, right = b;
        return [...new Set([...Object.keys(left), ...Object.keys(right)])].every(key => left[key] === right[key]);
    };
    const mergeVideo = (old, item) => {
        if (!old) {
            return item;
        }
        if (item.detailsKnown) {
            return { ...item, title: item.title || old.title, thumbnailUrl: item.thumbnailUrl || old.thumbnailUrl,
                duration: item.duration || old.duration, registeredAt: item.registeredAt ?? old.registeredAt,
                // 公開中の動画でも投稿者は隠れることがある。分かっている名前を空にしない。
                ownerId: item.ownerId || old.ownerId,
                ownerName: item.ownerName || (item.ownerId && item.ownerId !== old.ownerId ? '' : old.ownerName) };
        }
        if (old.detailsKnown) {
            return { ...old, status: item.status || old.status };
        }
        return { ...old, title: item.title || old.title, thumbnailUrl: item.thumbnailUrl || old.thumbnailUrl,
            status: item.status || old.status };
    };
    const mergeEntry = (old, item, userId, kind, startedAt) => {
        const next = old ? { ...old } : { userId, kind, id: item.id, videoId: item.video.videoId,
            at: item.at, firstAt: item.at, removedAt: null, missingSince: null, localAt: 0 };
        next.firstAt = Math.min(next.firstAt, item.at);
        if (item.message) {
            next.message = item.message;
        }
        if (kind === 'history') {
            next.at = Math.max(next.at, item.at);
            // 同じ動画を見た回数だけ行がある。前に数えた範囲の行は二重に数えない。
            if (next.countedTo === undefined || item.at > next.countedTo || item.at < (next.countedFrom ?? 0)) {
                next.views = (next.views || 0) + 1;
                next.countedFrom = Math.min(next.countedFrom ?? item.at, item.at);
                next.countedTo = Math.max(next.countedTo ?? item.at, item.at);
            }
            return next;
        }
        if (kind === 'nicoru') {
            if (!old || item.at >= old.at) {
                next.at = item.at;
                next.count = item.count;
            }
            next.body = item.body || next.body;
            next.vpos = item.vpos;
            next.commentedAt = item.commentedAt;
            return next;
        }
        // 取得を始める直前か後に ZenzaWatch で操作したものは、古い一覧で状態を戻さない。
        if (next.localAt + SETTLE < startedAt) {
            next.at = item.at;
            next.removedAt = null;
            next.missingSince = null;
            if (kind === 'watchLater') {
                next.itemId = item.itemId;
                next.memo = item.memo;
            }
        }
        return next;
    };
    const create = (factory) => {
        let opening = null;
        const open = () => {
            if (opening) {
                return opening;
            }
            const attempt = new Promise((resolve, reject) => {
                const request = factory.open(DB_NAME, 1);
                request.onupgradeneeded = () => {
                    const db = request.result;
                    db.createObjectStore(VIDEOS, { keyPath: 'videoId' });
                    db.createObjectStore(ENTRIES, { keyPath: ['userId', 'kind', 'id'] }).createIndex('videoId', 'videoId');
                    db.createObjectStore(META, { keyPath: 'key' });
                };
                request.onerror = () => reject(request.error || new Error('Records open failed'));
                request.onblocked = () => reject(new Error('Records upgrade blocked'));
                request.onsuccess = () => {
                    const db = request.result;
                    const forget = () => { if (opening === attempt) {
                        opening = null;
                    } };
                    db.onversionchange = () => { forget(); db.close(); };
                    db.onclose = forget;
                    resolve(db);
                };
            });
            opening = attempt;
            attempt.catch(() => { if (opening === attempt) {
                opening = null;
            } });
            return attempt;
        };
        /** 1つのトランザクションで読み書きを終え、書き込みの確定を待ってから結果を返す。 */
        const run = async (mode, work) => {
            const db = await open();
            return new Promise((resolve, reject) => {
                const tx = db.transaction([VIDEOS, ENTRIES, META], mode);
                let result = null;
                tx.oncomplete = () => result ? resolve(result.value) : reject(new Error('Records transaction had no result'));
                tx.onabort = () => reject(tx.error || new Error('Records transaction aborted'));
                work({ videos: tx.objectStore(VIDEOS), entries: tx.objectStore(ENTRIES), meta: tx.objectStore(META) }, value => { result = { value }; });
            });
        };
        const kindRange = (userId, kind) => IDBKeyRange.bound([userId, kind], [userId, kind, []]);
        const unknownVideo = (videoId) => ({ videoId, title: '', thumbnailUrl: '', duration: 0,
            ownerId: '', ownerName: '', registeredAt: null, status: '', detailsKnown: false });
        /** 1種類分を新しい順に返す。 */
        const list = (userId, kind) => run('readonly', ({ videos, entries }, done) => {
            const request = entries.getAll(kindRange(userId, kind));
            request.onsuccess = () => {
                const rows = request.result.sort((a, b) => b.at - a.at);
                const known = new Map();
                const finish = () => done(rows.map(entry => ({ entry, video: known.get(entry.videoId) || unknownVideo(entry.videoId) })));
                const ids = [...new Set(rows.map(entry => entry.videoId))];
                if (!ids.length) {
                    finish();
                    return;
                }
                let left = ids.length;
                for (const id of ids) {
                    const get = videos.get(id);
                    get.onsuccess = () => {
                        if (get.result) {
                            known.set(id, get.result);
                        }
                        if (--left === 0) {
                            finish();
                        }
                    };
                }
            };
        });
        const counts = (userId, kinds) => run('readonly', ({ entries }, done) => {
            const result = {};
            for (const kind of kinds) {
                const request = entries.count(kindRange(userId, kind));
                request.onsuccess = () => { result[kind] = request.result; };
            }
            done(result);
        });
        /** 題名だけが要る、ほかの画面（しおりの保存一覧）向け。 */
        const getVideos = (videoIds) => run('readonly', ({ videos }, done) => {
            const found = [];
            for (const id of new Set(videoIds)) {
                const request = videos.get(id);
                request.onsuccess = () => { if (request.result) {
                    found.push(request.result);
                } };
            }
            done(found);
        });
        /** ほかの保存先で覚えていた題名などで、まだ分からない動画だけを埋める。状態（削除など）は変えない。 */
        const fillVideo = (video) => run('readwrite', ({ videos }, done) => {
            const request = videos.get(video.videoId);
            request.onsuccess = () => {
                const old = request.result;
                if (old && !old.detailsKnown) {
                    videos.put({ ...mergeVideo(old, { ...video, detailsKnown: true }), status: old.status });
                }
                done(undefined);
            };
        });
        const getMeta = (key) => run('readonly', ({ meta }, done) => {
            const request = meta.get(key);
            request.onsuccess = () => done(request.result || { key });
        });
        const patchMeta = (key, patch) => run('readwrite', ({ meta }, done) => {
            const request = meta.get(key);
            request.onsuccess = () => {
                meta.put({ ...request.result, ...patch, key });
                done(undefined);
            };
        });
        /** 複数のタブが同時に取りに行かないよう、間隔が空いている時だけ順番を取る。 */
        const claim = (kind, now, interval) => run('readwrite', ({ meta }, done) => {
            const request = meta.get(scheduleKey(kind));
            request.onsuccess = () => {
                const row = request.result || { key: scheduleKey(kind) };
                const last = row.lastAttemptAt || 0;
                // 端末の時計が戻った時（last が未来）は取り直す
                const ok = last > now || now - last >= interval;
                if (ok) {
                    meta.put({ ...row, lastAttemptAt: now });
                }
                done(ok);
            };
        });
        /** 取得した結果を重ねる。新しく覚えた件数を返す。 */
        const merge = (userId, kind, items, options) => run('readwrite', ({ videos, entries }, done) => {
            const request = entries.getAll(kindRange(userId, kind));
            request.onsuccess = () => {
                const rows = new Map(request.result.map(entry => [entry.id, entry]));
                const changed = new Map();
                const seenVideos = new Map();
                let added = 0;
                for (const item of items) {
                    const old = changed.get(item.id) || rows.get(item.id);
                    if (!old) {
                        added++;
                    }
                    changed.set(item.id, mergeEntry(old, item, userId, kind, options.startedAt));
                    seenVideos.set(item.video.videoId, mergeVideo(seenVideos.get(item.video.videoId), item.video));
                }
                for (const entry of changed.values()) {
                    if (!same(rows.get(entry.id), entry)) {
                        entries.put(entry);
                    }
                }
                for (const video of seenVideos.values()) {
                    const get = videos.get(video.videoId);
                    get.onsuccess = () => {
                        const next = mergeVideo(get.result, video);
                        if (!same(get.result, next)) {
                            videos.put(next);
                        }
                    };
                }
                for (const id of options.missing === 'all' ? rows.keys() : options.missing || []) {
                    const old = rows.get(id);
                    if (old && !changed.has(id) && old.removedAt === null && old.missingSince === null &&
                        old.localAt + SETTLE < options.startedAt) {
                        entries.put({ ...old, missingSince: options.now });
                    }
                }
                done(added);
            };
        });
        /** ZenzaWatch からの登録・いいね・視聴をすぐ残す。 */
        const recordLocal = (userId, kind, item, now) => run('readwrite', ({ videos, entries }, done) => {
            const request = entries.get([userId, kind, item.id]);
            request.onsuccess = () => {
                const old = request.result;
                const next = { ...(old || { userId, kind, id: item.id, videoId: item.video.videoId,
                        firstAt: item.at, removedAt: null, missingSince: null }), at: item.at, localAt: now };
                if (kind !== 'history') {
                    next.removedAt = null;
                    next.missingSince = null;
                }
                if (item.message) {
                    next.message = item.message;
                }
                if (item.memo !== undefined) {
                    next.memo = item.memo;
                }
                entries.put(next);
                const get = videos.get(item.video.videoId);
                get.onsuccess = () => {
                    videos.put(mergeVideo(get.result, item.video));
                    done(undefined);
                };
            };
        });
        /** 解除・削除しても、行・日時・メッセージは残す。覚えていない動画なら何もしない（false）。 */
        const recordRemoved = (userId, kind, id, now) => run('readwrite', ({ entries }, done) => {
            const request = entries.get([userId, kind, id]);
            request.onsuccess = () => {
                const old = request.result;
                if (old) {
                    entries.put({ ...old, removedAt: now, missingSince: null, localAt: now });
                }
                done(!!old);
            };
        });
        const dropEntries = ({ videos, entries }, rows) => {
            for (const row of rows) {
                entries.delete([row.userId, row.kind, row.id]);
            }
            // どの記録からも指されなくなった動画の情報だけ片付ける
            for (const videoId of new Set(rows.map(row => row.videoId))) {
                const request = entries.index('videoId').count(videoId);
                request.onsuccess = () => { if (request.result === 0) {
                    videos.delete(videoId);
                } };
            }
        };
        /** 本人が選んだ記録だけを消す。 */
        const forget = (userId, kind, id) => run('readwrite', (stores, done) => {
            const request = stores.entries.get([userId, kind, id]);
            request.onsuccess = () => {
                if (request.result) {
                    dropEntries(stores, [request.result]);
                }
                done(undefined);
            };
        });
        /** 上限を選んでいる時だけ、古いものから消す。 */
        const trim = (userId, kind, max) => run('readwrite', (stores, done) => {
            const request = stores.entries.getAll(kindRange(userId, kind));
            request.onsuccess = () => {
                const extra = request.result.sort((a, b) => b.at - a.at).slice(Math.max(1, max));
                dropEntries(stores, extra);
                done(extra.length);
            };
        });
        const close = () => {
            const current = opening;
            opening = null;
            void current?.then(db => db.close(), () => { });
        };
        return { list, counts, getVideos, fillVideo, getMeta, patchMeta, claim, merge, recordLocal, recordRemoved,
            forget, trim, close };
    };
    return { create, mergeEntry, mergeVideo, scheduleKey, syncKey, DB_NAME };
})();
//===END===
export {RecordsStore};
