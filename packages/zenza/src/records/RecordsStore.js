// GENERATED FROM tools/typescript-stage1/nico-src/RecordsStore.ts (Task1187). Edit the .ts and run npm run nico:sync.
//===BEGIN===
const RecordsStore = (() => {
    const DB_NAME = 'zenzawatch-records';
    const VIDEOS = 'videos';
    const ENTRIES = 'entries';
    const META = 'meta';
    const SAVED = 'saved';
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
            return { ...old, ...item, title: item.title || old.title, thumbnailUrl: item.thumbnailUrl || old.thumbnailUrl,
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
    /** ファイルから読み込んだ記録を足す。今ある記録を優先し、欠けている所だけを埋める。同じファイルを何度読み込んでも増えない。 */
    const mergeImported = (old, item) => {
        if (!old) {
            return item;
        }
        const next = { ...item, ...old, firstAt: Math.min(old.firstAt, item.firstAt) };
        if (old.memo === undefined && item.memo !== undefined) {
            next.memo = item.memo;
        }
        if (old.message || item.message) {
            next.message = old.message || item.message;
        }
        if (item.kind === 'nicoru') {
            next.at = Math.max(old.at, item.at);
            next.count = Math.max(old.count || 1, item.count || 1);
        }
        if (item.kind === 'history') {
            next.at = Math.max(old.at, item.at);
            if (old.countedTo !== undefined && item.countedTo !== undefined) {
                const from = old.countedFrom ?? old.countedTo, itemFrom = item.countedFrom ?? item.countedTo;
                // 数えた範囲が重ならない時だけ、別々に見た回数として足す
                const apart = item.countedTo < from || itemFrom > old.countedTo;
                next.views = apart ? (old.views || 0) + (item.views || 0) : Math.max(old.views || 0, item.views || 0);
                next.countedFrom = Math.min(from, itemFrom);
                next.countedTo = Math.max(old.countedTo, item.countedTo);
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
                if (ids.length > 200) {
                    // 本数が多い時は、1本ずつ頼むより全部を一度に読む方が速い
                    const all = videos.getAll();
                    all.onsuccess = () => {
                        for (const video of all.result) {
                            known.set(video.videoId, video);
                        }
                        finish();
                    };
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
        /** 題名や再生数だけが要る、ほかの画面（しおりの保存一覧）向け。 */
        const getVideos = (videoIds) => run('readonly', ({ videos, meta }, done) => {
            const found = [], ids = new Set(videoIds);
            const saved = meta.get(SAVED);
            saved.onsuccess = () => {
                const extra = new Map((saved.result?.videos || []).map(video => [video.videoId, video]));
                for (const id of ids) {
                    const request = videos.get(id);
                    request.onsuccess = () => {
                        const video = request.result || extra.get(id);
                        if (video) {
                            found.push(video);
                        }
                    };
                }
            };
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
        const withStats = (old, row, now) => {
            if (!row) {
                return { ...old, statsAt: now };
            }
            const { viewCount, commentCount, mylistCount, likeCount } = row;
            const next = { ...old, statsAt: now,
                ...(viewCount === undefined ? {} : { viewCount }), ...(commentCount === undefined ? {} : { commentCount }),
                ...(mylistCount === undefined ? {} : { mylistCount }), ...(likeCount === undefined ? {} : { likeCount }),
                duration: old.duration || row.duration || 0, registeredAt: old.registeredAt ?? row.registeredAt ?? null };
            // 題名をまだ知らない動画と、削除されて差し替わった題名だけを埋める。状態は変えない
            if (!old.detailsKnown && row.title) {
                next.title = row.title;
                next.thumbnailUrl = row.thumbnailUrl || old.thumbnailUrl;
                next.detailsKnown = true;
            }
            return next;
        };
        /**
         * 数を書き込む。asked は調べた動画の全部で、結果に無い動画は日時だけ進める。変わった行があれば true。
         * saved は、しおりの保存一覧にある動画の全部。記録に無い動画の情報は別に覚え、保存一覧から消えた分を片付ける。
         */
        const saveStats = (asked, found, now, saved) => run('readwrite', ({ videos, meta }, done) => {
            const results = new Map(found.map(row => [row.videoId, row]));
            const ids = new Set(asked);
            let changed = false, left = ids.size;
            const write = (extra, before = 0) => {
                const finish = () => {
                    if (extra && (ids.size || extra.size !== before)) {
                        meta.put({ key: SAVED, videos: [...extra.values()] });
                    }
                    done(changed);
                };
                if (!left) {
                    finish();
                }
                for (const id of ids) {
                    const request = videos.get(id);
                    request.onsuccess = () => {
                        const known = request.result, old = known || extra && (extra.get(id) || unknownVideo(id));
                        if (old) {
                            const next = withStats(old, results.get(id), now);
                            if (!same({ ...old, statsAt: now }, next)) {
                                changed = true;
                            }
                            if (known) {
                                videos.put(next);
                                extra?.delete(id);
                            }
                            else {
                                extra.set(id, next);
                            }
                        }
                        if (--left === 0) {
                            finish();
                        }
                    };
                }
            };
            if (!saved) {
                write(null);
                return;
            }
            const request = meta.get(SAVED), keep = new Set(saved);
            request.onsuccess = () => {
                const all = request.result?.videos || [];
                write(new Map(all.filter(video => keep.has(video.videoId)).map(video => [video.videoId, video])), all.length);
            };
        });
        /** 保存一覧だけの動画の情報を忘れる。 */
        const forgetSaved = () => run('readwrite', ({ meta }, done) => { meta.delete(SAVED); done(undefined); });
        /** 今いいねしている動画のID。解除した・公式の一覧から消えたものは入れない。 */
        const likedIds = (userId) => run('readonly', ({ entries }, done) => {
            const request = entries.getAll(kindRange(userId, 'like'));
            request.onsuccess = () => done(new Set(request.result
                .filter(entry => entry.removedAt === null && entry.missingSince === null).map(entry => entry.videoId)));
        });
        /** 記録にある動画のID。行の中身は読まず、鍵だけを読むので速い（ニコられたの鍵は「動画ID|コメント」）。 */
        const videoIdsOf = (userId, kinds) => run('readonly', ({ entries }, done) => {
            const ids = new Set();
            for (const kind of kinds) {
                const request = entries.getAllKeys(kindRange(userId, kind));
                request.onsuccess = () => {
                    for (const key of request.result) {
                        ids.add(key[2].split('|', 1)[0]);
                    }
                };
            }
            done(ids);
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
        const merge = (userId, kind, items, options) => run('readwrite', ({ videos, entries, meta }, done) => {
            let clearedAt = 0;
            const cleared = meta.get(syncKey(userId, kind));
            cleared.onsuccess = () => { clearedAt = cleared.result?.clearedAt || 0; };
            const request = entries.getAll(kindRange(userId, kind));
            request.onsuccess = () => {
                const rows = new Map(request.result.map(entry => [entry.id, entry]));
                const changed = new Map();
                const seenVideos = new Map();
                let added = 0;
                for (const item of items) {
                    const old = changed.get(item.id) || rows.get(item.id);
                    // いいね・あとで見るは、覚えている行なら公式の状態に合わせ続ける
                    if (item.at <= clearedAt && !options.includeCleared && (!old || kind === 'history' || kind === 'nicoru')) {
                        continue;
                    }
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
        /** 本人が選んだ種類を全部消す。keepAway なら、消した時点より前の分を公式の一覧から取り直さない。 */
        const clear = (userId, kind, now, keepAway) => run('readwrite', (stores, done) => {
            const request = stores.entries.getAll(kindRange(userId, kind));
            request.onsuccess = () => {
                const rows = request.result;
                dropEntries(stores, rows);
                const key = syncKey(userId, kind), get = stores.meta.get(key);
                get.onsuccess = () => {
                    stores.meta.put(keepAway ? { ...get.result, key, order: [], olderCursor: '', clearedAt: now } : { key });
                    done(rows.length);
                };
            };
        });
        /** ファイルの記録を足す。新しく増えた件数を返す。 */
        const importRows = (userId, kind, rows) => run('readwrite', ({ videos, entries }, done) => {
            const request = entries.getAll(kindRange(userId, kind));
            request.onsuccess = () => {
                const known = new Map(request.result.map(entry => [entry.id, entry]));
                let added = 0;
                for (const { entry, video } of rows) {
                    const old = known.get(entry.id);
                    const next = mergeImported(old, { ...entry, userId, kind, localAt: 0 });
                    if (!old) {
                        added++;
                    }
                    known.set(entry.id, next);
                    if (!same(old, next)) {
                        entries.put(next);
                    }
                    const get = videos.get(video.videoId);
                    get.onsuccess = () => {
                        const current = get.result;
                        // 今ある情報の方を新しいものとして重ねる
                        const merged = current ? mergeVideo(video, current) : video;
                        if (!same(current, merged)) {
                            videos.put(merged);
                        }
                    };
                }
                done(added);
            };
        });
        const close = () => {
            const current = opening;
            opening = null;
            void current?.then(db => db.close(), () => { });
        };
        return { list, counts, getVideos, fillVideo, saveStats, forgetSaved, likedIds, videoIdsOf, getMeta, patchMeta, claim, merge, recordLocal, recordRemoved,
            forget, trim, clear, importRows, close };
    };
    return { create, mergeEntry, mergeVideo, mergeImported, scheduleKey, syncKey, DB_NAME };
})();
//===END===
export {RecordsStore};
