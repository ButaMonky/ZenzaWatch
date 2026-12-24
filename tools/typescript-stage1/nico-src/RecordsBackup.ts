/**
 * Canonical TypeScript source for packages/zenza/src/records/RecordsBackup.js (Task1193).
 * ZenzaWatch がこのブラウザに記憶している情報（いいね・ニコられた・あとで見る・視聴履歴・しおりとABリピートの区間・
 * ここまで見た）の、ファイルへの書き出し・ファイルからの読み込み・一括削除。
 *
 * - 読み込みは足すだけ。今ある記憶は消さず、書き換えもしない。同じファイルを何度読み込んでも増えない。
 * - 一括削除はこのブラウザの中だけ。ニコニコのいいね・あとで見る・視聴履歴には何も送らない。
 * - いいねを一時的に解除した時の復元用の記録（zenza-like-recovery）には触らない。消すと、いいねを戻せなくなる。
 * - ファイルにはアカウントの番号を入れない。読み込んだ記録は、その時のアカウントのものになる。
 */
import type {ManualBookmark} from './external/ManualBookmarkPolicy';
import type {RecordEntry, RecordKind, RecordRow, RecordVideo} from './RecordsStore';
import type {RecordsService} from './RecordsSync';
import type {ImportedResumePoint} from './WatchInfoCacheDb';

declare const IndexedDbManualBookmarkBackend: typeof import('./external/ManualBookmarkStore').IndexedDbManualBookmarkBackend;
declare const ManualBookmarkRepository: typeof import('./external/ManualBookmarkStore').ManualBookmarkRepository;
declare const normalizeManualBookmarks: typeof import('./external/ManualBookmarkPolicy').normalizeManualBookmarks;
declare const WatchInfoCacheDb: import('./WatchInfoCacheDb').WatchInfoCacheDbClient;

export type BackupKind = RecordKind | 'bookmark' | 'resume';
export interface BookmarkRow {videoId: string; items: readonly ManualBookmark[]}
export interface BackupData {
  exportedAt: number;
  records: Partial<Record<RecordKind, RecordRow[]>>;
  bookmarks: BookmarkRow[];
  resume: ImportedResumePoint[];
  /** 形が合わず、読まなかった件数。 */
  skipped: number;
}
/** しおりと「ここまで見た」の保存先。 */
export interface BackupPoints {
  listBookmarks(): Promise<readonly BookmarkRow[]>;
  importBookmarks(rows: readonly BookmarkRow[]): Promise<number>;
  clearBookmarks(): Promise<number>;
  listResume(): Promise<ImportedResumePoint[]>;
  importResume(points: readonly ImportedResumePoint[]): Promise<number>;
  clearResume(): Promise<number>;
}
export type BackupCounts = Partial<Record<BackupKind, number>>;
export interface BackupFailure {kind: BackupKind; message: string}
export interface BackupResult {counts: BackupCounts; failed: BackupFailure[]}
export interface RecordsBackupService {
  counts(): Promise<BackupCounts>;
  exportText(kinds: readonly BackupKind[]): Promise<{text: string; counts: BackupCounts}>;
  importData(data: BackupData, kinds: readonly BackupKind[]): Promise<BackupResult>;
  clear(kinds: readonly BackupKind[], keepAway: boolean): Promise<BackupResult>;
}

const RecordsBackup = (() => {
  const FORMAT = 'zenzawatch-memory';
  const VERSION = 1;
  const KINDS: ReadonlyArray<{kind: BackupKind; label: string}> = [
    {kind: 'like', label: 'いいね'}, {kind: 'nicoru', label: 'ニコられた'}, {kind: 'watchLater', label: 'あとで見る'},
    {kind: 'history', label: '視聴履歴'}, {kind: 'bookmark', label: 'しおり・ABリピートの区間'}, {kind: 'resume', label: 'ここまで見た'}
  ];
  const RECORD_KINDS: readonly RecordKind[] = ['like', 'nicoru', 'watchLater', 'history'];
  const labelOf = (kind: BackupKind) => KINDS.find(item => item.kind === kind)!.label;
  const isRecordKind = (kind: BackupKind): kind is RecordKind => (RECORD_KINDS as readonly string[]).includes(kind);

  type Bag = Record<string, unknown>;
  const bag = (value: unknown): Bag => value && typeof value === 'object' && !Array.isArray(value) ? value as Bag : {};
  const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
  const text = (value: unknown, max = 1000): string => typeof value === 'string' ? value.slice(0, max) : '';
  const num = (value: unknown): number | undefined => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
  /** Date で表せる日時だけ。 */
  const time = (value: unknown): number | undefined => {
    const n = num(value);
    return n !== undefined && n > 0 && n <= 8.64e15 ? n : undefined;
  };
  const videoIdOf = (value: unknown): string => typeof value === 'string' && /^[a-z]{0,2}\d{1,16}$/i.test(value) ? value : '';
  /** ファイルに書かれた知らない場所へ、一覧を開いただけで通信しない。 */
  const thumbnailOf = (value: unknown): string => {
    try {
      const url = new URL(text(value, 2000));
      return url.protocol === 'https:' && /(?:^|\.)(?:nimg\.jp|nicovideo\.jp|smilevideo\.jp)$/.test(url.hostname) ? url.href : '';
    } catch { return ''; }
  };
  const readVideo = (raw: unknown): RecordVideo | null => {
    const video = bag(raw), videoId = videoIdOf(video.videoId);
    // 見られなくなった動画の数は取り直せないので、ファイルの分も残す
    const counts: Partial<RecordVideo> = {};
    for (const key of ['viewCount', 'commentCount', 'mylistCount', 'likeCount', 'statsAt'] as const) {
      const value = num(video[key]);
      if (value !== undefined) { counts[key] = value; }
    }
    return videoId ? {videoId, title: text(video.title), thumbnailUrl: thumbnailOf(video.thumbnailUrl), duration: num(video.duration) || 0,
      ownerId: text(video.ownerId, 64), ownerName: text(video.ownerName), registeredAt: time(video.registeredAt) ?? null,
      status: text(video.status, 32), detailsKnown: video.detailsKnown === true, ...counts} : null;
  };
  const readEntry = (kind: RecordKind, raw: unknown): RecordEntry | null => {
    const row = bag(raw), videoId = videoIdOf(row.videoId), at = time(row.at);
    if (!videoId || at === undefined) { return null; }
    const entry: RecordEntry = {userId: '', kind, id: videoId, videoId, at, firstAt: Math.min(at, time(row.firstAt) ?? at),
      removedAt: time(row.removedAt) ?? null, missingSince: time(row.missingSince) ?? null, localAt: 0};
    if (kind === 'like') {
      const message = text(row.message, 10000);
      if (message) { entry.message = message; }
    } else if (kind === 'watchLater') {
      entry.memo = text(row.memo, 10000);
    } else if (kind === 'nicoru') {
      const commentedAt = time(row.commentedAt), vpos = num(row.vpos);
      if (commentedAt === undefined || vpos === undefined) { return null; }
      // RecordsSync.readItem と同じ番号の付け方
      Object.assign(entry, {id: videoId + '|' + commentedAt + '|' + vpos, commentedAt, vpos, body: text(row.body, 10000), count: num(row.count) || 1});
    } else {
      const views = num(row.views), countedFrom = time(row.countedFrom), countedTo = time(row.countedTo);
      if (views && countedFrom && countedTo && countedFrom <= countedTo) { Object.assign(entry, {views, countedFrom, countedTo}); }
    }
    return entry;
  };
  const readResume = (raw: unknown): ImportedResumePoint | null => {
    const row = bag(raw), watchId = videoIdOf(row.videoId), at = num(row.time), duration = num(row.duration) || 0;
    if (!watchId || !at || (duration && at >= duration)) { return null; }
    return {watchId, time: at, title: text(row.title), thumbnailUrl: thumbnailOf(row.thumbnailUrl), duration, viewedAt: time(row.viewedAt)};
  };

  /** ファイルの中身を確かめて読む。使えないファイルなら、理由を付けて失敗にする。 */
  const parse = (source: string): BackupData => {
    let root: Bag;
    try { root = bag(JSON.parse(source.replace(/^\uFEFF/, ''))); } catch { throw new Error('ファイルを読み取れませんでした。壊れているか、別の種類のファイルです。'); }
    if (root.format !== FORMAT || typeof root.version !== 'number') { throw new Error('ZenzaWatch の記憶を書き出したファイルではありません。'); }
    if (root.version > VERSION) { throw new Error('新しい版の ZenzaWatch で書き出したファイルです。ZenzaWatch を更新してから読み込んでください。'); }
    const data: BackupData = {exportedAt: time(root.exportedAt) || 0, records: {}, bookmarks: [], resume: [], skipped: 0};
    const videos = new Map<string, RecordVideo>();
    for (const raw of array(root.videos)) {
      const video = readVideo(raw);
      if (video) { videos.set(video.videoId, video); }
    }
    const records = bag(root.records);
    for (const kind of RECORD_KINDS) {
      const rows: RecordRow[] = [];
      for (const raw of array(records[kind])) {
        const entry = readEntry(kind, raw);
        if (!entry) { data.skipped++; continue; }
        rows.push({entry, video: videos.get(entry.videoId) || readVideo({videoId: entry.videoId})!});
      }
      data.records[kind] = rows;
    }
    for (const raw of array(root.bookmarks)) {
      const row = bag(raw), videoId = videoIdOf(row.videoId), given = array(row.items);
      const items = videoId ? normalizeManualBookmarks(given.map(item => ({...bag(item), videoId})), videoId, Number.MAX_VALUE) : [];
      data.skipped += given.length - items.length;
      if (items.length) { data.bookmarks.push({videoId, items}); }
    }
    for (const raw of array(root.resume)) {
      const point = readResume(raw);
      if (point) { data.resume.push(point); } else { data.skipped++; }
    }
    return data;
  };
  const countBookmarks = (rows: readonly BookmarkRow[]) => rows.reduce((sum, row) => sum + row.items.length, 0);
  const countData = (data: BackupData): BackupCounts => {
    const counts: BackupCounts = {bookmark: countBookmarks(data.bookmarks), resume: data.resume.length};
    for (const kind of RECORD_KINDS) { counts[kind] = data.records[kind]?.length || 0; }
    return counts;
  };

  const create = ({service, points, now = Date.now}: {
    service: Pick<RecordsService, 'forgetSaved' | 'counts' | 'list' | 'importRows' | 'clear'>; points: BackupPoints; now?: () => number;
  }): RecordsBackupService => {
    const counts = async (): Promise<BackupCounts> => {
      // ログインしていない時など、片方が読めなくても残りは出す
      const [records, bookmarks, resume] = await Promise.all([service.counts().catch(() => ({})),
        points.listBookmarks().then(countBookmarks, () => undefined), points.listResume().then(rows => rows.length, () => undefined)]);
      return {...records, ...(bookmarks === undefined ? {} : {bookmark: bookmarks}), ...(resume === undefined ? {} : {resume})};
    };
    /** 1種類でも読めなければ失敗にする。欠けたファイルを、全部入っていると思わせない。 */
    const exportText = async (kinds: readonly BackupKind[]) => {
      const videos = new Map<string, RecordVideo>(), records: Partial<Record<RecordKind, unknown[]>> = {}, saved: BackupCounts = {};
      for (const kind of kinds.filter(isRecordKind)) {
        const {rows} = await service.list(kind);
        records[kind] = rows.map(({entry, video}) => {
          videos.set(video.videoId, video);
          const {userId: _user, kind: _kind, id: _id, localAt: _local, itemId: _item, ...rest} = entry;
          return rest;
        });
        saved[kind] = rows.length;
      }
      const bookmarks = kinds.includes('bookmark') ? (await points.listBookmarks()).filter(row => row.items.length) : [];
      if (kinds.includes('bookmark')) { saved.bookmark = countBookmarks(bookmarks); }
      const resume = kinds.includes('resume') ? (await points.listResume()).map(({watchId, ...rest}) => ({videoId: watchId, ...rest})) : [];
      if (kinds.includes('resume')) { saved.resume = resume.length; }
      return {counts: saved, text: JSON.stringify({format: FORMAT, version: VERSION, exportedAt: now(),
        videos: [...videos.values()], records, bookmarks, resume})};
    };
    /** 1種類が失敗しても、残りは続ける。 */
    const each = async (kinds: readonly BackupKind[], work: (kind: BackupKind) => Promise<number>): Promise<BackupResult> => {
      const result: BackupResult = {counts: {}, failed: []};
      for (const kind of kinds) {
        try { result.counts[kind] = await work(kind); }
        catch (error) {
          const known = error as {kind?: string; message?: string} | null;
          result.failed.push({kind, message: known?.kind && known.message || '保存先を書き換えられませんでした。'});
        }
      }
      return result;
    };
    const importData = (data: BackupData, kinds: readonly BackupKind[]) => each(kinds, async kind => {
      if (kind === 'bookmark') { return data.bookmarks.length ? points.importBookmarks(data.bookmarks) : 0; }
      if (kind === 'resume') { return data.resume.length ? points.importResume(data.resume) : 0; }
      const rows = data.records[kind] || [];
      return rows.length ? service.importRows(kind, rows) : 0;
    });
    const clear = async (kinds: readonly BackupKind[], keepAway: boolean) => {
      const result = await each(kinds, kind =>
        kind === 'bookmark' ? points.clearBookmarks() : kind === 'resume' ? points.clearResume() : service.clear(kind, keepAway));
      // どの動画を保存していたかが、再生数などの覚えに残らないようにする
      if (kinds.includes('bookmark') || kinds.includes('resume')) { await service.forgetSaved().catch(() => {}); }
      return result;
    };
    return {counts, exportText, importData, clear};
  };

  /** 本物の保存先。onResumeCleared は、再生中の動画の表示を合わせるため。 */
  const createPoints = (onResumeCleared: () => void): BackupPoints => {
    const withBookmarks = async <T>(work: (repository: InstanceType<typeof ManualBookmarkRepository>) => Promise<T>): Promise<T> => {
      const repository = new ManualBookmarkRepository(new IndexedDbManualBookmarkBackend(window.indexedDB));
      try { return await work(repository); } finally { repository.close(); }
    };
    /** 開いているしおりのパネルに読み直させる（ManualBookmarkSession と同じ合図。内容は送らない）。 */
    const announce = () => {
      try {
        const channel = new BroadcastChannel('zenza-manual-bookmarks-v1');
        channel.postMessage({kind: 'changed'});
        channel.close();
      } catch { /* 次に開いた時に読み直される */ }
    };
    const listBookmarks = () => withBookmarks(repository => repository.list());
    const listResume = async (): Promise<ImportedResumePoint[]> => (await WatchInfoCacheDb.listSavedPoints())
      .filter(point => !!point.automaticTime).map(point => ({watchId: point.watchId, time: point.automaticTime as number,
        title: point.title, thumbnailUrl: point.thumbnailUrl || '', duration: point.duration, viewedAt: point.viewedAt}));
    return {
      listBookmarks, listResume,
      importBookmarks: async rows => {
        try {
          return await withBookmarks(async repository => {
            let added = 0;
            for (const row of rows) { added += await repository.merge(row.videoId, row.items); }
            return added;
          });
        } finally { announce(); }
      },
      clearBookmarks: async () => {
        const count = await withBookmarks(async repository => {
          const found = countBookmarks(await repository.list());
          await repository.clear();
          return found;
        });
        announce();
        return count;
      },
      importResume: async items => {
        let added = 0;
        for (const item of items) { if (await WatchInfoCacheDb.importResume(item)) { added++; } }
        return added;
      },
      clearResume: async () => {
        // 動画の情報や自分のコメントと同じ行にあるので、行ごとではなく位置だけを消す
        const saved = await listResume();
        for (const point of saved) { await WatchInfoCacheDb.clearAutomaticResume(point.watchId, 'deleted'); }
        onResumeCleared();
        return saved.length;
      }
    };
  };

  const download = (host: HTMLElement, content: string, at: Date) => {
    const pad = (value: number) => String(value).padStart(2, '0');
    const url = URL.createObjectURL(new Blob([content], {type: 'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = `zenzawatch-memory-${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}.json`;
    // パネルの外を押したとみなされて閉じないよう、パネルの中に置く
    host.append(link);
    try { link.click(); } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    return link.download;
  };

  /** 画面。戻り値で片付ける。 */
  const mount = (host: HTMLElement, {backup, back, notify}: {
    backup: RecordsBackupService; back: () => void; notify: (message: string) => void;
  }): () => void => {
    let disposed = false, busy = false, known: BackupCounts = {};
    const el = <K extends keyof HTMLElementTagNameMap>(tag: K, content = '', className = ''): HTMLElementTagNameMap[K] => {
      const node = document.createElement(tag);
      node.textContent = content;
      node.className = className;
      return node;
    };
    const button = (label: string, run: () => void, className = ''): HTMLButtonElement => {
      const node = el('button', label, className);
      node.type = 'button';
      node.addEventListener('click', run);
      return node;
    };
    const buttons = (...nodes: HTMLElement[]) => {
      const row = el('div', '', 'zwr-buttons');
      row.append(...nodes);
      return row;
    };
    const section = (title: string, note: string, tone = '') => {
      const node = el('section'), body = el('div');
      node.dataset.tone = tone;
      node.append(el('h4', title), el('p', note), body);
      return {node, body};
    };

    const checks = new Map<BackupKind, {input: HTMLInputElement; count: HTMLElement}>();
    const choices = el('fieldset');
    choices.append(el('legend', '対象にする記憶'));
    for (const {kind, label} of KINDS) {
      const row = el('label'), input = el('input'), count = el('span', '', 'zwr-count');
      input.type = 'checkbox';
      input.checked = true;
      input.dataset.kind = kind;
      input.addEventListener('change', () => showIdle());
      row.append(input, el('span', label), count);
      choices.append(row);
      checks.set(kind, {input, count});
    }
    const selected = () => KINDS.map(item => item.kind).filter(kind => checks.get(kind)!.input.checked);
    const result = el('div', '', 'zwr-result');
    result.setAttribute('role', 'status');
    const say = (message: string, error = false) => {
      result.dataset.error = String(error);
      result.textContent = message;
      if (message) { result.scrollIntoView({block: 'nearest'}); }
    };
    const lines = (counts: BackupCounts, format: (count: number, kind: BackupKind) => string) =>
      KINDS.filter(({kind}) => counts[kind] !== undefined).map(({kind, label}) => `${label}: ${format(counts[kind]!, kind)}`);
    const failures = (failed: readonly BackupFailure[]) => failed.map(({kind, message}) => `${labelOf(kind)}: ${message}`);

    const saving = section('ファイルに書き出す', '選んだ記憶を1つのファイルに保存します。見た動画や自分のコメントが入るので、ほかの人には渡さないでください。');
    const loading = section('ファイルから読み込む', '今ある記憶は消さずに、ファイルにあって今は無いものだけを足します。');
    const erasing = section('まとめて消す', '選んだ記憶を、このブラウザから消します。ニコニコのいいね・あとで見る・視聴履歴は変わりません。', 'danger');
    const file = el('input');
    file.type = 'file';
    file.accept = '.json,application/json';
    file.hidden = true;

    const refresh = async () => {
      const counts = await backup.counts().catch((): BackupCounts => ({}));
      if (disposed) { return; }
      known = counts;
      for (const [kind, {count}] of checks) { count.textContent = known[kind] === undefined ? '' : `${known[kind]}件`; }
    };
    /** 終わるまで、ほかの操作を押せないようにする。 */
    const run = async (label: string, work: () => Promise<void>) => {
      if (busy) { return; }
      busy = true;
      const controls = [...host.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button,input')];
      for (const node of controls) { node.disabled = true; }
      say(label);
      try { await work(); }
      catch (error) { say(error instanceof Error && error.message ? error.message : '失敗しました。', true); }
      finally {
        busy = false;
        for (const node of controls) { node.disabled = false; }
        // 件数を数え直している間に押されたものを取り消さないよう、先に元の画面へ戻す
        if (!disposed) { showIdle(); void refresh(); }
      }
    };
    const save = () => run('書き出しています…', async () => {
      const kinds = selected(), {text: content, counts} = await backup.exportText(kinds);
      const name = download(host, content, new Date());
      say([`「${name}」に書き出しました。`, ...lines(counts, count => `${count}件`)].join('\n'));
    });
    const add = (data: BackupData) => run('読み込んでいます…', async () => {
      const total = countData(data), {counts, failed} = await backup.importData(data, selected());
      const message = lines(counts, (count, kind) => `${count}件を足しました` + (total[kind]! > count ? `（残り${total[kind]! - count}件は、もうあるなどの理由で足していません）` : ''));
      say(['読み込みが終わりました。すでにある記憶はそのままです。', ...message, ...failures(failed)].join('\n'), failed.length > 0);
      notify(failed.length ? '一部の記憶を読み込めませんでした' : '記憶を読み込みました');
    });
    const erase = (keepAway: boolean) => run('消しています…', async () => {
      const {counts, failed} = await backup.clear(selected(), keepAway);
      say([...lines(counts, count => `${count}件を消しました`), ...failures(failed)].join('\n'), failed.length > 0);
      notify(failed.length ? '一部の記憶を消せませんでした' : '選んだ記憶を消しました');
    });

    const confirmErase = () => {
      const kinds = selected(), list = el('ul');
      for (const kind of kinds) { list.append(el('li', labelOf(kind) + (known[kind] === undefined ? '' : ` ${known[kind]}件`))); }
      const cancel = button('やめる', showIdle), keep = el('input'), keepRow = el('label');
      keep.type = 'checkbox';
      keep.checked = true;
      keepRow.append(keep, el('span', 'ニコニコの一覧に残っている分も、これからの自動取得で戻さない'));
      const nodes: HTMLElement[] = [el('p', '次の記憶を消します。元に戻せません。残したい時は、先に書き出してください。'), list];
      if (kinds.some(isRecordKind)) { nodes.push(keepRow); }
      if (kinds.includes('resume')) { nodes.push(el('p', '再生中の動画の位置は、続きを見るとまた記憶されます。')); }
      erasing.body.replaceChildren(...nodes, buttons(button('先に書き出す', () => { void save(); }),
        button('消す', () => { void erase(keep.checked); }, 'zwr-danger'), cancel));
      cancel.focus();
    };
    const confirmLoad = (name: string, data: BackupData) => {
      const kinds = selected(), counts = countData(data), list = el('ul');
      for (const kind of kinds) { list.append(el('li', `${labelOf(kind)} ${counts[kind]}件`)); }
      const start = button('足す', () => { void add(data); });
      start.disabled = !kinds.some(kind => counts[kind]);
      loading.body.replaceChildren(el('p', `「${name}」` + (data.exportedAt ? `（${new Date(data.exportedAt).toLocaleString()} に書き出し）` : '') + 'から、次の記憶を足します。'), list,
        ...(data.skipped ? [el('p', `読み取れない${data.skipped}件は足しません。`)] : []), buttons(start, button('やめる', showIdle)));
      start.focus();
    };
    const showIdle = () => {
      const none = selected().length === 0;
      const actions = [button('ファイルに書き出す', () => { void save(); }), button('ファイルを選ぶ', () => file.click()),
        button('選んだ記憶を消す', () => { say(''); confirmErase(); }, 'zwr-danger')] as const;
      for (const node of actions) { node.disabled = none; }
      [saving, loading, erasing].forEach((part, index) => part.body.replaceChildren(buttons(actions[index]!)));
    };
    file.addEventListener('change', () => {
      const chosen = file.files?.[0];
      file.value = '';
      if (!chosen) { return; }
      say('ファイルを確かめています…');
      chosen.text().then(parse).then(data => {
        if (disposed) { return; }
        say('');
        confirmLoad(chosen.name, data);
      }).catch((error: unknown) => say(error instanceof Error && error.message ? error.message : 'ファイルを読み取れませんでした。', true));
    });

    const backButton = button('← 一覧に戻る', back);
    host.append(buttons(backButton, el('h3', '記憶の書き出し・読み込み・削除')), choices, result, saving.node, loading.node, erasing.node, file);
    showIdle();
    void refresh();
    backButton.focus();
    return () => { disposed = true; };
  };
  return {create, createPoints, mount, parse, KINDS};
})();
export {RecordsBackup};
