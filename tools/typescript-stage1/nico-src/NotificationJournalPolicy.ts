declare const RequestDiagnostics: typeof import('./RequestDiagnostics').RequestDiagnostics;
export type JournalLevel = 'info' | 'success' | 'warning' | 'error';
export type JournalCategory = 'general' | 'comment' | 'like' | 'network' | 'player' | 'system';
export type JournalDetails = Record<string, string | number | boolean>;
/** Local personal history. Never include this object in diagnostic reports. */
export interface JournalActivity {
  /** Task1038: like（いいね）・nicoru（ニコる）も自分の活動として残す。 */
  kind:'comment-post'|'like'|'nicoru';
  text:string;
  videoTitle?:string;
  positionMs?:number;
}
export interface JournalInput {
  activity?:unknown;
  level?: JournalLevel;
  category?: JournalCategory;
  message?: unknown;
  videoId?: unknown;
  source?: unknown;
  details?: unknown;
  version?: unknown;
  build?: unknown;
  firstOccurredAt?: unknown;
  lastOccurredAt?: unknown;
  recoveredAt?: unknown;
}
export interface JournalEntry {
  activity?:JournalActivity;
  id: string;
  timestamp: number;
  level: JournalLevel;
  category: JournalCategory;
  message: string;
  videoId: string;
  source: string;
  details: JournalDetails;
  version?: string;
  build?: string;
  firstOccurredAt?: number;
  lastOccurredAt?: number;
  recoveredAt?: number;
}

const NotificationJournalPolicy = (() => {
  const MAX_TEXT = 1024;
  const levels = new Set(['info', 'success', 'warning', 'error']);
  const categories = new Set(['general', 'comment', 'like', 'network', 'player', 'system']);
  const safeKeys = new Set([
    'phase', 'event', 'reason', 'outcome', 'errorCode', 'statusCode', 'apiStatus',
    'httpStatus', 'threadId', 'attempt', 'retryScheduled', 'retryAfterMs',
    'operation', 'kind', 'errorName', 'requestId', 'postedNo', 'count', 'elapsedMs',
    // Task1036: 修正箇所の目安・読めなかった項目・発生箇所・仕様変更の疑いの件数。
    'module', 'missing', 'where', 'distinctTargets', 'lastStage', 'nextStage'
  ]);
  const privatePath = (path: string): string => path
    .replace(/\/[^/]+/g, segment =>
      /%[0-9a-f]{2}|^\/[a-z0-9._~+=-]{24,}$/i.test(segment) ? '/[REDACTED]' : segment)
    .replace(/(\/(?:token|secret|authorization|password|csrf|session)\/)[^/]+/gi, '$1[REDACTED]');
  const text = (value: unknown): string => {
    if (typeof value !== 'string') { return ''; }
    return value
      .replace(/(["'](?:token|(?:access|refresh)[_-]?token|secret|authorization|cookie|password|csrf|session)["']\s*:\s*)("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^,}\s]+)/gi,
        '$1"[REDACTED]"')
      .replace(/(?:https?|wss?):\/\/[^\s<>"']+/gi, match => {
        try {
          const url = new URL(match);
          return url.origin + privatePath(url.pathname);
        } catch (_) { return '[URL]'; }
      })
      .replace(/(?:\/[A-Za-z0-9_~%.+=-]+)+(?:[?#][^\s<>"']*)?/g,
        match => privatePath(match.split(/[?#]/)[0]!))
      .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+/gi, 'Bearer [REDACTED]')
      .replace(/\b(token|(?:access|refresh)[_-]?token|secret|authorization|cookie|password|csrf|session)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
      .slice(0, MAX_TEXT);
  };
  // Task1036: 項目名（a.b.c）・ファイル（nico-src/X.ts）・発生箇所（fn@123）も通す。値・URLは通さない。
  const code = (value: unknown): string | undefined => typeof value === 'string' && /^[a-z0-9_.$@<>[\]\/:-]{1,120}$/i.test(value) &&
    !/\/\//.test(value) ? value : undefined;
  const videoId = (value: unknown): string => typeof value === 'string' && /^(?:sm|nm|so|ss)?\d{1,16}$/i.test(value) ? value : '';
  const details = (data: unknown): JournalDetails => {
    const result: JournalDetails = {};
    if (!data || typeof data !== 'object' || Array.isArray(data)) { return result; }
    const fields = data as Record<string, unknown>;
    if (typeof RequestDiagnostics !== 'undefined') Object.assign(result, RequestDiagnostics.projectEvidence(fields));
    if (fields.operation === 'x-draft' && typeof fields.fileBytes === 'number' &&
        Number.isSafeInteger(fields.fileBytes) && fields.fileBytes > 0) result.fileBytes = fields.fileBytes;
    if (fields.operation === 'x-draft' && typeof fields.uploadPercent === 'number' &&
        Number.isInteger(fields.uploadPercent) && fields.uploadPercent >= 0 && fields.uploadPercent <= 100) result.uploadPercent = fields.uploadPercent;
    if (typeof fields.column === 'number' && Number.isInteger(fields.column) && fields.column > 0 && fields.column <= 10000000)
      result.column = fields.column;
    if (typeof fields.scriptCause === 'string' && ['non-function','null-property','undefined-property','undefined-name','not-iterable'].includes(fields.scriptCause))
      result.scriptCause = fields.scriptCause;
    for (const key of safeKeys) {
      const value = fields[key];
      if (key === 'apiStatus' || key === 'statusCode') {
        if (typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599) { result[key] = value; }
        continue;
      }
      if (typeof value === 'boolean') { result[key] = value; }
      else if (typeof value === 'number' && Number.isFinite(value) &&
          Number.isSafeInteger(value) && Math.abs(value) <= 1e12) { result[key] = value; }
      else if (typeof value === 'string') {
        const normalized = code(value);
        if (normalized !== undefined) { result[key] = normalized; }
      }
    }
    return result;
  };
  const activity = (entry:JournalInput):JournalActivity|undefined => {
    if(entry.level!=='success'||!entry.activity||typeof entry.activity!=='object')return;
    const value=entry.activity as Record<string,unknown>;
    const kind=value.kind;
    // Task1038: いいね（動画タイトル）とニコる（コメント本文・位置・動画タイトル）も記録する。
    if(kind==='like'){
      if(entry.category!=='like')return;
    }else if(kind==='nicoru'||kind==='comment-post'){
      if(entry.category!=='comment'||details(entry.details).outcome!=='accepted')return;
      if(typeof value.text!=='string'||!value.text)return;
    }else return;
    return {kind,text:typeof value.text==='string'?value.text.slice(0,4096):'',
      ...(typeof value.videoTitle==='string'?{videoTitle:value.videoTitle.slice(0,512)}:{}),
      ...(typeof value.positionMs==='number'&&Number.isSafeInteger(value.positionMs)&&value.positionMs>=0&&value.positionMs<=1e12?
        {positionMs:value.positionMs}:{})};
  };
  const normalize = (entry: JournalInput | null | undefined, identity: {id: string; timestamp: number}): JournalEntry | null => {
    if (!entry || typeof entry !== 'object') { return null; }
    const localActivity=activity(entry);
    return {
      id: identity.id,
      timestamp: identity.timestamp,
      level: levels.has(String(entry.level)) ? entry.level as JournalLevel : 'info',
      category: categories.has(String(entry.category)) ? entry.category as JournalCategory : 'general',
      message: text(entry.message),
      videoId: videoId(entry.videoId),
      source: code(entry.source) || '',
      details: details(entry.details),
      ...(localActivity?{activity:localActivity}:{}),
      ...(typeof entry.version === 'string' && /^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i.test(entry.version) && entry.version.length <= 64 ? {version: entry.version} : {}),
      ...(typeof entry.build === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}Z [a-f0-9]{7,40}$/i.test(entry.build) ? {build: entry.build} : {}),
      ...Object.fromEntries(['firstOccurredAt','lastOccurredAt','recoveredAt'].flatMap(key => {
        const value = entry[key as keyof JournalInput];
        return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000 ? [[key,value]] : [];
      }))
    };
  };
  // Re-normalize an allowlisted diagnostic projection rather than serializing
  // arbitrary persisted fields. This also protects reports from future fields.
  const toDiagnosticEntry=(entry:JournalEntry):JournalEntry=>normalize(
    {...entry,activity:undefined},{id:entry.id,timestamp:entry.timestamp})!;
  // Classify by structured operation/category, never by translated message text.
  /** Task1038: いいね・ニコるの記録は、上限や期間による自動削除を最後に回す（後で活用するため）。 */
  const isProtectedActivity = (entry: Partial<JournalEntry> | null | undefined): boolean =>
    !!entry && entry.level === 'success' && (entry.activity?.kind === 'like' || entry.activity?.kind === 'nicoru');
  const recordingGroup = (entry: JournalEntry): string => {
    // Task1036: 新しい種類は個別にON/OFFできる。
    if (entry.details.reason === 'spec-change') { return 'specChange'; }
    const operation = String(entry.details.operation || entry.source);
    const groups: Record<string, string> = {
      advertising: 'advertising', 'ad-decoration': 'advertising', supporters: 'advertising', gifts: 'advertising',
      // Task1040: 動画の最後のニコニ広告一覧は、広告・ギフト・提供情報とは別にON/OFFする（初期値ON）
      'nicoad-end': 'nicoadEnd',
      'search-count':'search', 'legacy-query':'related', 'watch-tracking':'player','ranking-page':'related','channel-rss':'related',
      'watch-owner':'related', 'watch-lazy':'player', 'thumb-info':'player', 'linked-channel':'related', 'commons-parents':'related', 'commons-children':'related', 'ranking-rss':'related', 'pocket-metadata':'related',
      'video-info': 'player', videoInfo: 'player', 'video-session': 'player', 'session-state': 'player',
      'comment-read': 'comment', 'comment-history-read': 'comment', 'comment-key': 'comment',
      'comment-post': 'commentAction', nicoru: 'commentAction', 'comment-delete': 'commentAction', 'script-error': 'scriptError',
      like: 'like', mylist: 'mylist', playlist: 'playlist', search: 'search', storyboard: 'storyboard',
      'playback-position': 'player', 'mylist-add': 'mylist', 'mylist-remove': 'mylist',
      'watch-later-add': 'mylist', 'watch-later-remove': 'mylist',
      'tag-add': 'tags', 'tag-remove': 'tags', 'tag-edit': 'tagEdit', tags: 'tags', 'tag-suggest': 'tags', 'tag-key': 'tags',
      recommend: 'related', 'owner-videos': 'related', owner: 'related', dictionary: 'related'
    };
    return groups[operation] || entry.category;
  };
  return {normalize,toDiagnosticEntry,recordingGroup,isProtectedActivity};
})();
export { NotificationJournalPolicy };
