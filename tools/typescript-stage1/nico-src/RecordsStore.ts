/**
 * Canonical TypeScript source for packages/zenza/src/records/RecordsStore.js (Task1187).
 * いいね・ニコられた・あとで見る・視聴履歴の記録（IndexedDB）。
 *
 * - 動画の題名・サムネイル・投稿者は videos に1回だけ置き、4種類の記録はそこを指す。
 *   再生位置（watch-info）としおりは写さず、表示する時にそれぞれの保存先から読む。
 * - 一覧から消えた・外した・動画が削除された、のどれでも行は消さず、印を付けるだけにする。
 *   一般会員のいいねは新しい50件、視聴履歴は約30日分しか取り直せないので、ここが唯一の記録になりうる。
 * - 削除・非公開の動画は API の題名などが差し替え済みの文字になる。覚えた値をそれで上書きしない。
 */
export type RecordKind = 'like' | 'nicoru' | 'watchLater' | 'history';
export interface RecordVideo {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  duration: number;
  ownerId: string;
  ownerName: string;
  registeredAt: number | null;
  /** public / deleted / hidden など。一覧に状態が無い種類では推定した値。 */
  status: string;
  /** 公開中に取れた題名か。false なら「削除された動画」などの文字か、まだ分からない。 */
  detailsKnown: boolean;
  /** 再生・コメント・マイリスト・いいねの数。取れたことが無ければ項目ごと無い。 */
  viewCount?: number;
  commentCount?: number;
  mylistCount?: number;
  likeCount?: number;
  /** 数を最後に調べた日時。調べても載っていなかった時も進め、開くたびに聞き直さない。 */
  statsAt?: number;
}
/** まとめて取った動画の情報（スナップショット検索 API）。 */
export type RecordVideoStats = Pick<RecordVideo, 'videoId'> & Partial<Pick<RecordVideo,
  'title' | 'thumbnailUrl' | 'duration' | 'registeredAt' | 'viewCount' | 'commentCount' | 'mylistCount' | 'likeCount'>>;
/** 種類ごとにしか無い項目。 */
export interface RecordExtra {
  /** like: いいねメッセージ */
  message?: string | undefined;
  /** watchLater: 公式の一覧での番号と、本人が付けたメモ */
  itemId?: string | undefined;
  memo?: string | undefined;
  /** nicoru: ニコられた回数・コメント本文・位置（1/100秒）・コメントした日時 */
  count?: number | undefined;
  body?: string | undefined;
  vpos?: number | undefined;
  commentedAt?: number | undefined;
}
export interface RecordEntry extends RecordExtra {
  userId: string;
  kind: RecordKind;
  id: string;
  videoId: string;
  /** いいねした・最後にニコられた・登録した・最後に見た日時。 */
  at: number;
  /** この端末で知っている一番古い日時。 */
  firstAt: number;
  /** ZenzaWatch から解除・削除した日時。 */
  removedAt: number | null;
  /** 公式の一覧にあるはずの範囲で見つからなくなった日時。 */
  missingSince: number | null;
  /** ZenzaWatch から操作した最後の日時。これより前に始めた取得の結果では状態を変えない。 */
  localAt: number;
  /** history: 数えた視聴回数と、数え終えた範囲 */
  views?: number;
  countedFrom?: number;
  countedTo?: number;
}
/** API の1件を検査して取り出したもの。 */
export interface RecordItem extends RecordExtra {
  id: string;
  at: number;
  video: RecordVideo;
}
export interface RecordRow {entry: RecordEntry; video: RecordVideo}
export interface RecordMeta {
  key: string;
  lastAttemptAt?: number;
  lastSuccessAt?: number;
  /** 取れる範囲の最後まで一度は取り終えた日時。 */
  completedAt?: number;
  /** like: 前回の一覧の並び。いいねし直すと日時は元のまま先頭へ動くので、日時では「消えた」を判定できない。 */
  order?: string[];
  /** nicoru: 取得済みの一番新しい番号と、もっと古い分の続き。 */
  newestId?: string;
  olderCursor?: string;
  /** history: 取得済みの一番新しい視聴日時。 */
  newestAt?: number;
  /** まとめて消した日時。これより前の分は、公式の一覧にあっても取り直さない（ファイルからの読み込みは別）。 */
  clearedAt?: number;
  /** account: 通信できない時に、最後に確かめた本人の記録を見せるため。 */
  userId?: string;
  /** saved: しおり・ここまで見ただけの動画の情報。どの記録にも無い動画を videos に入れると、片付ける時が分からなくなる。 */
  videos?: RecordVideo[];
}
export interface RecordMergeOptions {
  startedAt: number;
  now: number;
  /** 結果に無ければ「見つからない」の印を付ける行。'all' は覚えている全部、null は判定しない。 */
  missing: readonly string[] | 'all' | null;
  /** まとめて消した分も残す（本人が古い分の取得を頼んだ時）。 */
  includeCleared?: boolean;
}

const RecordsStore = (() => {
  const DB_NAME = 'zenzawatch-records';
  const VIDEOS = 'videos';
  const ENTRIES = 'entries';
  const META = 'meta';
  const SAVED = 'saved';
  /** 操作してから公式の一覧に出るまで約10秒かかる（2026-12-22 実測）。余裕を見て、この間の一覧では状態を変えない。 */
  const SETTLE = 60 * 1000;
  const scheduleKey = (kind: RecordKind) => 'schedule:' + kind;
  const syncKey = (userId: string, kind: RecordKind) => 'sync:' + userId + ':' + kind;

  const same = (a: object | undefined, b: object): boolean => {
    if (!a) { return false; }
    const left = a as Record<string, unknown>, right = b as Record<string, unknown>;
    return [...new Set([...Object.keys(left), ...Object.keys(right)])].every(key => left[key] === right[key]);
  };

  const mergeVideo = (old: RecordVideo | undefined, item: RecordVideo): RecordVideo => {
    if (!old) { return item; }
    if (item.detailsKnown) {
      return {...old, ...item, title: item.title || old.title, thumbnailUrl: item.thumbnailUrl || old.thumbnailUrl,
        duration: item.duration || old.duration, registeredAt: item.registeredAt ?? old.registeredAt,
        // 公開中の動画でも投稿者は隠れることがある。分かっている名前を空にしない。
        ownerId: item.ownerId || old.ownerId,
        ownerName: item.ownerName || (item.ownerId && item.ownerId !== old.ownerId ? '' : old.ownerName)};
    }
    if (old.detailsKnown) { return {...old, status: item.status || old.status}; }
    return {...old, title: item.title || old.title, thumbnailUrl: item.thumbnailUrl || old.thumbnailUrl,
      status: item.status || old.status};
  };

  const mergeEntry = (old: RecordEntry | undefined, item: RecordItem, userId: string, kind: RecordKind,
    startedAt: number): RecordEntry => {
    const next: RecordEntry = old ? {...old} : {userId, kind, id: item.id, videoId: item.video.videoId,
      at: item.at, firstAt: item.at, removedAt: null, missingSince: null, localAt: 0};
    next.firstAt = Math.min(next.firstAt, item.at);
    if (item.message) { next.message = item.message; }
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
      if (!old || item.at >= old.at) { next.at = item.at; next.count = item.count; }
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
      if (kind === 'watchLater') { next.itemId = item.itemId; next.memo = item.memo; }
    }
    return next;
  };

  /** ファイルから読み込んだ記録を足す。今ある記録を優先し、欠けている所だけを埋める。同じファイルを何度読み込んでも増えない。 */
  const mergeImported = (old: RecordEntry | undefined, item: RecordEntry): RecordEntry => {
    if (!old) { return item; }
    const next: RecordEntry = {...item, ...old, firstAt: Math.min(old.firstAt, item.firstAt)};
    if (old.memo === undefined && item.memo !== undefined) { next.memo = item.memo; }
    if (old.message || item.message) { next.message = old.message || item.message; }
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

  const create = (factory: IDBFactory) => {
    let opening: Promise<IDBDatabase> | null = null;
    const open = (): Promise<IDBDatabase> => {
      if (opening) { return opening; }
      const attempt = new Promise<IDBDatabase>((resolve, reject) => {
        const request = factory.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          db.createObjectStore(VIDEOS, {keyPath: 'videoId'});
          db.createObjectStore(ENTRIES, {keyPath: ['userId', 'kind', 'id']}).createIndex('videoId', 'videoId');
          db.createObjectStore(META, {keyPath: 'key'});
        };
        request.onerror = () => reject(request.error || new Error('Records open failed'));
        request.onblocked = () => reject(new Error('Records upgrade blocked'));
        request.onsuccess = () => {
          const db = request.result;
          const forget = () => { if (opening === attempt) { opening = null; } };
          db.onversionchange = () => { forget(); db.close(); };
          db.onclose = forget;
          resolve(db);
        };
      });
      opening = attempt;
      attempt.catch(() => { if (opening === attempt) { opening = null; } });
      return attempt;
    };
    interface Stores {videos: IDBObjectStore; entries: IDBObjectStore; meta: IDBObjectStore}
    /** 1つのトランザクションで読み書きを終え、書き込みの確定を待ってから結果を返す。 */
    const run = async <T>(mode: IDBTransactionMode, work: (stores: Stores, done: (value: T) => void) => void): Promise<T> => {
      const db = await open();
      return new Promise<T>((resolve, reject) => {
        const tx = db.transaction([VIDEOS, ENTRIES, META], mode);
        let result: {value: T} | null = null;
        tx.oncomplete = () => result ? resolve(result.value) : reject(new Error('Records transaction had no result'));
        tx.onabort = () => reject(tx.error || new Error('Records transaction aborted'));
        work({videos: tx.objectStore(VIDEOS), entries: tx.objectStore(ENTRIES), meta: tx.objectStore(META)},
          value => { result = {value}; });
      });
    };
    const kindRange = (userId: string, kind: RecordKind) => IDBKeyRange.bound([userId, kind], [userId, kind, []]);
    const unknownVideo = (videoId: string): RecordVideo => ({videoId, title: '', thumbnailUrl: '', duration: 0,
      ownerId: '', ownerName: '', registeredAt: null, status: '', detailsKnown: false});

    /** 1種類分を新しい順に返す。 */
    const list = (userId: string, kind: RecordKind): Promise<RecordRow[]> => run('readonly', ({videos, entries}, done) => {
      const request = entries.getAll(kindRange(userId, kind));
      request.onsuccess = () => {
        const rows = (request.result as RecordEntry[]).sort((a, b) => b.at - a.at);
        const known = new Map<string, RecordVideo>();
        const finish = () => done(rows.map(entry => ({entry, video: known.get(entry.videoId) || unknownVideo(entry.videoId)})));
        const ids = [...new Set(rows.map(entry => entry.videoId))];
        if (!ids.length) { finish(); return; }
        if (ids.length > 200) {
          // 本数が多い時は、1本ずつ頼むより全部を一度に読む方が速い
          const all = videos.getAll();
          all.onsuccess = () => {
            for (const video of all.result as RecordVideo[]) { known.set(video.videoId, video); }
            finish();
          };
          return;
        }
        let left = ids.length;
        for (const id of ids) {
          const get = videos.get(id);
          get.onsuccess = () => {
            if (get.result) { known.set(id, get.result as RecordVideo); }
            if (--left === 0) { finish(); }
          };
        }
      };
    });
    const counts = (userId: string, kinds: readonly RecordKind[]): Promise<Record<string, number>> =>
      run('readonly', ({entries}, done) => {
        const result: Record<string, number> = {};
        for (const kind of kinds) {
          const request = entries.count(kindRange(userId, kind));
          request.onsuccess = () => { result[kind] = request.result; };
        }
        done(result);
      });
    /** 題名や再生数だけが要る、ほかの画面（しおりの保存一覧）向け。 */
    const getVideos = (videoIds: readonly string[]): Promise<RecordVideo[]> => run('readonly', ({videos, meta}, done) => {
      const found: RecordVideo[] = [], ids = new Set(videoIds);
      const saved = meta.get(SAVED);
      saved.onsuccess = () => {
        const extra = new Map(((saved.result as RecordMeta | undefined)?.videos || []).map(video => [video.videoId, video]));
        for (const id of ids) {
          const request = videos.get(id);
          request.onsuccess = () => {
            const video = request.result as RecordVideo | undefined || extra.get(id);
            if (video) { found.push(video); }
          };
        }
      };
      done(found);
    });

    /** ほかの保存先で覚えていた題名などで、まだ分からない動画だけを埋める。状態（削除など）は変えない。 */
    const fillVideo = (video: RecordVideo): Promise<void> => run('readwrite', ({videos}, done) => {
      const request = videos.get(video.videoId);
      request.onsuccess = () => {
        const old = request.result as RecordVideo | undefined;
        if (old && !old.detailsKnown) {
          videos.put({...mergeVideo(old, {...video, detailsKnown: true}), status: old.status});
        }
        done(undefined);
      };
    });

    const withStats = (old: RecordVideo, row: RecordVideoStats | undefined, now: number): RecordVideo => {
      if (!row) { return {...old, statsAt: now}; }
      const {viewCount, commentCount, mylistCount, likeCount} = row;
      const next: RecordVideo = {...old, statsAt: now,
        ...(viewCount === undefined ? {} : {viewCount}), ...(commentCount === undefined ? {} : {commentCount}),
        ...(mylistCount === undefined ? {} : {mylistCount}), ...(likeCount === undefined ? {} : {likeCount}),
        duration: old.duration || row.duration || 0, registeredAt: old.registeredAt ?? row.registeredAt ?? null};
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
    const saveStats = (asked: readonly string[], found: readonly RecordVideoStats[], now: number, saved?: readonly string[]): Promise<boolean> =>
      run('readwrite', ({videos, meta}, done) => {
        const results = new Map(found.map(row => [row.videoId, row]));
        const ids = new Set(asked);
        let changed = false, left = ids.size;
        const write = (extra: Map<string, RecordVideo> | null, before = 0) => {
          const finish = () => {
            if (extra && (ids.size || extra.size !== before)) { meta.put({key: SAVED, videos: [...extra.values()]}); }
            done(changed);
          };
          if (!left) { finish(); }
          for (const id of ids) {
            const request = videos.get(id);
            request.onsuccess = () => {
              const known = request.result as RecordVideo | undefined, old = known || extra && (extra.get(id) || unknownVideo(id));
              if (old) {
                const next = withStats(old, results.get(id), now);
                if (!same({...old, statsAt: now}, next)) { changed = true; }
                if (known) { videos.put(next); extra?.delete(id); } else { extra!.set(id, next); }
              }
              if (--left === 0) { finish(); }
            };
          }
        };
        if (!saved) { write(null); return; }
        const request = meta.get(SAVED), keep = new Set(saved);
        request.onsuccess = () => {
          const all = (request.result as RecordMeta | undefined)?.videos || [];
          write(new Map(all.filter(video => keep.has(video.videoId)).map(video => [video.videoId, video])), all.length);
        };
      });
    /** 保存一覧だけの動画の情報を忘れる。 */
    const forgetSaved = (): Promise<void> => run('readwrite', ({meta}, done) => { meta.delete(SAVED); done(undefined); });
    /** 今いいねしている動画のID。解除した・公式の一覧から消えたものは入れない。 */
    const likedIds = (userId: string): Promise<Set<string>> => run('readonly', ({entries}, done) => {
      const request = entries.getAll(kindRange(userId, 'like'));
      request.onsuccess = () => done(new Set((request.result as RecordEntry[])
        .filter(entry => entry.removedAt === null && entry.missingSince === null).map(entry => entry.videoId)));
    });

    /** 記録にある動画のID。行の中身は読まず、鍵だけを読むので速い（ニコられたの鍵は「動画ID|コメント」）。 */
    const videoIdsOf = (userId: string, kinds: readonly RecordKind[]): Promise<Set<string>> => run('readonly', ({entries}, done) => {
      const ids = new Set<string>();
      for (const kind of kinds) {
        const request = entries.getAllKeys(kindRange(userId, kind));
        request.onsuccess = () => {
          for (const key of request.result as [string, RecordKind, string][]) { ids.add(key[2].split('|', 1)[0]!); }
        };
      }
      done(ids);
    });

    const getMeta = (key: string): Promise<RecordMeta> => run('readonly', ({meta}, done) => {
      const request = meta.get(key);
      request.onsuccess = () => done((request.result as RecordMeta | undefined) || {key});
    });
    const patchMeta = (key: string, patch: Partial<RecordMeta>): Promise<void> => run('readwrite', ({meta}, done) => {
      const request = meta.get(key);
      request.onsuccess = () => {
        meta.put({...(request.result as RecordMeta | undefined), ...patch, key});
        done(undefined);
      };
    });
    /** 複数のタブが同時に取りに行かないよう、間隔が空いている時だけ順番を取る。 */
    const claim = (kind: RecordKind, now: number, interval: number): Promise<boolean> => run('readwrite', ({meta}, done) => {
      const request = meta.get(scheduleKey(kind));
      request.onsuccess = () => {
        const row = (request.result as RecordMeta | undefined) || {key: scheduleKey(kind)};
        const last = row.lastAttemptAt || 0;
        // 端末の時計が戻った時（last が未来）は取り直す
        const ok = last > now || now - last >= interval;
        if (ok) { meta.put({...row, lastAttemptAt: now}); }
        done(ok);
      };
    });

    /** 取得した結果を重ねる。新しく覚えた件数を返す。 */
    const merge = (userId: string, kind: RecordKind, items: readonly RecordItem[], options: RecordMergeOptions):
      Promise<number> => run('readwrite', ({videos, entries, meta}, done) => {
      let clearedAt = 0;
      const cleared = meta.get(syncKey(userId, kind));
      cleared.onsuccess = () => { clearedAt = (cleared.result as RecordMeta | undefined)?.clearedAt || 0; };
      const request = entries.getAll(kindRange(userId, kind));
      request.onsuccess = () => {
        const rows = new Map((request.result as RecordEntry[]).map(entry => [entry.id, entry]));
        const changed = new Map<string, RecordEntry>();
        const seenVideos = new Map<string, RecordVideo>();
        let added = 0;
        for (const item of items) {
          const old = changed.get(item.id) || rows.get(item.id);
          // いいね・あとで見るは、覚えている行なら公式の状態に合わせ続ける
          if (item.at <= clearedAt && !options.includeCleared && (!old || kind === 'history' || kind === 'nicoru')) { continue; }
          if (!old) { added++; }
          changed.set(item.id, mergeEntry(old, item, userId, kind, options.startedAt));
          seenVideos.set(item.video.videoId, mergeVideo(seenVideos.get(item.video.videoId), item.video));
        }
        for (const entry of changed.values()) {
          if (!same(rows.get(entry.id), entry)) { entries.put(entry); }
        }
        for (const video of seenVideos.values()) {
          const get = videos.get(video.videoId);
          get.onsuccess = () => {
            const next = mergeVideo(get.result as RecordVideo | undefined, video);
            if (!same(get.result as RecordVideo | undefined, next)) { videos.put(next); }
          };
        }
        for (const id of options.missing === 'all' ? rows.keys() : options.missing || []) {
          const old = rows.get(id);
          if (old && !changed.has(id) && old.removedAt === null && old.missingSince === null &&
              old.localAt + SETTLE < options.startedAt) {
            entries.put({...old, missingSince: options.now});
          }
        }
        done(added);
      };
    });

    /** ZenzaWatch からの登録・いいね・視聴をすぐ残す。 */
    const recordLocal = (userId: string, kind: RecordKind, item: RecordItem, now: number): Promise<void> =>
      run('readwrite', ({videos, entries}, done) => {
        const request = entries.get([userId, kind, item.id]);
        request.onsuccess = () => {
          const old = request.result as RecordEntry | undefined;
          const next: RecordEntry = {...(old || {userId, kind, id: item.id, videoId: item.video.videoId,
            firstAt: item.at, removedAt: null, missingSince: null}), at: item.at, localAt: now};
          if (kind !== 'history') {
            next.removedAt = null;
            next.missingSince = null;
          }
          if (item.message) { next.message = item.message; }
          if (item.memo !== undefined) { next.memo = item.memo; }
          entries.put(next);
          const get = videos.get(item.video.videoId);
          get.onsuccess = () => {
            videos.put(mergeVideo(get.result as RecordVideo | undefined, item.video));
            done(undefined);
          };
        };
      });
    /** 解除・削除しても、行・日時・メッセージは残す。覚えていない動画なら何もしない（false）。 */
    const recordRemoved = (userId: string, kind: RecordKind, id: string, now: number): Promise<boolean> =>
      run('readwrite', ({entries}, done) => {
        const request = entries.get([userId, kind, id]);
        request.onsuccess = () => {
          const old = request.result as RecordEntry | undefined;
          if (old) { entries.put({...old, removedAt: now, missingSince: null, localAt: now}); }
          done(!!old);
        };
      });

    const dropEntries = ({videos, entries}: Stores, rows: readonly RecordEntry[]) => {
      for (const row of rows) { entries.delete([row.userId, row.kind, row.id]); }
      // どの記録からも指されなくなった動画の情報だけ片付ける
      for (const videoId of new Set(rows.map(row => row.videoId))) {
        const request = entries.index('videoId').count(videoId);
        request.onsuccess = () => { if (request.result === 0) { videos.delete(videoId); } };
      }
    };
    /** 本人が選んだ記録だけを消す。 */
    const forget = (userId: string, kind: RecordKind, id: string): Promise<void> => run('readwrite', (stores, done) => {
      const request = stores.entries.get([userId, kind, id]);
      request.onsuccess = () => {
        if (request.result) { dropEntries(stores, [request.result as RecordEntry]); }
        done(undefined);
      };
    });
    /** 上限を選んでいる時だけ、古いものから消す。 */
    const trim = (userId: string, kind: RecordKind, max: number): Promise<number> => run('readwrite', (stores, done) => {
      const request = stores.entries.getAll(kindRange(userId, kind));
      request.onsuccess = () => {
        const extra = (request.result as RecordEntry[]).sort((a, b) => b.at - a.at).slice(Math.max(1, max));
        dropEntries(stores, extra);
        done(extra.length);
      };
    });

    /** 本人が選んだ種類を全部消す。keepAway なら、消した時点より前の分を公式の一覧から取り直さない。 */
    const clear = (userId: string, kind: RecordKind, now: number, keepAway: boolean): Promise<number> =>
      run('readwrite', (stores, done) => {
        const request = stores.entries.getAll(kindRange(userId, kind));
        request.onsuccess = () => {
          const rows = request.result as RecordEntry[];
          dropEntries(stores, rows);
          const key = syncKey(userId, kind), get = stores.meta.get(key);
          get.onsuccess = () => {
            stores.meta.put(keepAway ? {...(get.result as RecordMeta | undefined), key, order: [], olderCursor: '', clearedAt: now} : {key});
            done(rows.length);
          };
        };
      });
    /** ファイルの記録を足す。新しく増えた件数を返す。 */
    const importRows = (userId: string, kind: RecordKind, rows: readonly RecordRow[]): Promise<number> =>
      run('readwrite', ({videos, entries}, done) => {
        const request = entries.getAll(kindRange(userId, kind));
        request.onsuccess = () => {
          const known = new Map((request.result as RecordEntry[]).map(entry => [entry.id, entry]));
          let added = 0;
          for (const {entry, video} of rows) {
            const old = known.get(entry.id);
            const next = mergeImported(old, {...entry, userId, kind, localAt: 0});
            if (!old) { added++; }
            known.set(entry.id, next);
            if (!same(old, next)) { entries.put(next); }
            const get = videos.get(video.videoId);
            get.onsuccess = () => {
              const current = get.result as RecordVideo | undefined;
              // 今ある情報の方を新しいものとして重ねる
              const merged = current ? mergeVideo(video, current) : video;
              if (!same(current, merged)) { videos.put(merged); }
            };
          }
          done(added);
        };
      });

    const close = () => {
      const current = opening;
      opening = null;
      void current?.then(db => db.close(), () => {});
    };
    return {list, counts, getVideos, fillVideo, saveStats, forgetSaved, likedIds, videoIdsOf, getMeta, patchMeta, claim, merge, recordLocal, recordRemoved,
      forget, trim, clear, importRows, close};
  };
  return {create, mergeEntry, mergeVideo, mergeImported, scheduleKey, syncKey, DB_NAME};
})();
export type RecordsRepository = ReturnType<typeof RecordsStore.create>;
export {RecordsStore};
