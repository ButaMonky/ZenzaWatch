declare const RequestDiagnostics: typeof import('./RequestDiagnostics').RequestDiagnostics;
/**
 * Canonical TypeScript source for packages/lib/src/nico/VideoSearch.js (Task643).
 * Video search: nvapi /v2/search/video (same API as the official search page),
 * the snapshot search API through a cross-domain gate as fallback, owner-only
 * search, owner-id lookup and the shared `videoSearch.sort` value parser.
 * Endpoints, methods, credentials, request counts and result shapes are unchanged.
 */
import type {NetUtilFetcher} from './NicoApiTypes';

/** packages/lib/src/infra/CrossDomainGate.js (only what this module uses). */
declare class CrossDomainGate {
  constructor(options: {baseUrl: string; origin: string; type: string; messager: unknown});
  fetch(url: string): Promise<Response>;
}
declare const WindowMessageEmitter: unknown;
declare const textUtil: {dateToString(date: Date): string};
declare const sleep: (time?: number) => Promise<unknown>;
/** Optional in some bundles: checked with `typeof` before use. */
declare const netUtil: NetUtilFetcher;
/** packages/lib/src/infra/CacheStorage.js (a bundle global; not imported by the legacy file). */
declare class CacheStorage {
  constructor(storage: Storage);
  getItem(key: string): unknown;
  setItem(key: string, data: unknown, expireTime?: number): unknown;
}

/** Search conditions as they arrive from URLs, the search form, playlists and NicoQuery. */
export interface VideoSearchParams {
  searchWord?: string;
  searchType?: string;
  sort?: string;
  order?: string;
  page?: number | string;
  f_range?: number | string;
  l_range?: number | string;
  userId?: number | string;
  channelId?: number | string;
  commentCount?: number | string;
  utimeFrom?: number | string;
  utimeTo?: number | string;
  dateFrom?: number | string;
  dateTo?: number | string;
  start?: string;
  end?: string;
  genre?: string;
  kind?: unknown;
  selectContentType?: unknown;
  channelVideoListingStatus?: unknown;
  useSnapshotSearch?: unknown;
  _now?: number;
  [key: string]: unknown;
}

export type SearchFilter =
  {type: 'equal'; field: string; value: number} |
  {type: 'range'; field: string; from?: number; to?: number};

/** Legacy card item consumed by VideoListItem / playlists. */
export interface LegacySearchItem {
  content?: NvapiSearchItem;
  id: string;
  type: number;
  length: string;
  like_counter: unknown;
  mylist_counter: unknown;
  view_counter: unknown;
  num_res: unknown;
  first_retrieve: string;
  create_time: string;
  thumbnail_url: unknown;
  title: unknown;
  description_short: string;
  description_full: string;
  length_seconds: unknown;
  is_middle_thumbnail: unknown;
}

/** One nvapi search/user-video item after schema validation. */
export interface NvapiSearchItem {
  id: string;
  title?: string | null;
  shortDescription?: string | null;
  duration?: number | null;
  registeredAt?: string | null;
  count?: {view?: unknown; comment?: unknown; mylist?: unknown; like?: unknown} | null;
  thumbnail?: {listingUrl?: string; middleUrl?: string; url?: string} | null;
  [key: string]: unknown;
}
export interface NvapiSearchPage {
  items: NvapiSearchItem[];
  totalCount: number;
  hasNext?: boolean | null;
  additionals?: {suggestedVideo?: NvapiSearchItem | null} | null;
}
export type NvapiSearchQuery = Record<string, string | number>;

export type SearchResultState = 'complete' | 'empty' | 'truncated' | 'partial';
export interface NvapiSearchResult {
  status: 'ok';
  count: number;
  list: LegacySearchItem[];
  engine: 'nvapi';
  word: string;
  params: VideoSearchParams;
  unappliedConditions: string[];
  resultState: SearchResultState;
  complete: boolean;
  partial: boolean;
  stopReason: string | null;
  failedPage: number | null;
  returnedCount: number;
}
export interface SnapshotSearchResult {
  status: 'ok';
  count: number;
  list: LegacySearchItem[];
  word?: unknown;
  params?: unknown;
  unappliedConditions?: string[];
}
/** Task1197: getthumbinfo と同じ名前の、プレイリストの表示に使う情報。 */
export interface BulkVideoInfo {
  id: string;
  title: string;
  duration: number;
  viewCount: number;
  commentCount: number;
  mylistCount: number;
  like?: number;
  thumbnail: string;
  postedAt: string;
}
export interface OwnerSearchResult {
  status: 'ok';
  count: number;
  list: LegacySearchItem[];
  engine: 'owner';
  word: string;
  params: VideoSearchParams;
  unappliedConditions?: string[];
  isPartial?: boolean;
  missingOwnerPages?: number[];
}
export interface SearchConditions {
  applied: Record<string, unknown>;
  unapplied: string[];
}
export interface NicoSearchNvapiClient {
  canHandle(params?: VideoSearchParams): boolean;
  buildQuery(word: string, params?: VideoSearchParams): NvapiSearchQuery;
  search(word: string, params?: VideoSearchParams, maxLimit?: number | string,
    isCurrent?: () => boolean): Promise<NvapiSearchResult>;
  toLegacyItem(item: NvapiSearchItem): LegacySearchItem;
  normalizeConditions(params?: VideoSearchParams): SearchConditions;
}
export interface SortValue {
  sort: string;
  order: string;
  playlistSort: boolean;
}

interface SnapshotItem {
  contentId: string;
  title?: unknown;
  description?: string;
  thumbnailUrl: string;
  thumbnail_url?: string;
  is_middle_thumbnail?: boolean;
  startTime: string;
  lengthSeconds?: number;
  likeCounter?: unknown;
  mylistCounter?: unknown;
  viewCounter?: unknown;
  commentCounter?: unknown;
  userId?: unknown;
  channelId?: unknown;
}
interface SnapshotResponse {
  meta: {status: number; totalCount: number};
  data: SnapshotItem[];
}
interface NvapiEnvelope {
  meta?: {status?: unknown; errorCode?: unknown};
  data?: unknown;
}
interface OwnerVideosPage {
  totalCount?: number;
  items?: Array<{essential?: NvapiSearchItem | null}>;
}

const {NicoSearchApiV2Query, NicoSearchApiV2Loader} =
  (function () {
    // 参考: http://site.nicovideo.jp/search-api-docs/search.html
    // http://ch.nicovideo.jp/nico-lab/blomaga/ar930955
    // https://site.nicovideo.jp/search-api-docs/snapshot
    // 2024-03-01頃、公式ドキュメント(https://site.nicovideo.jp/search-api-docs/snapshot)で
    // 「FQDNの変更」が告知され、api.search.nicovideo.jp から snapshot.search.nicovideo.jp に
    // ドメインが移動した(エンドポイント/パラメータ形式自体に変更はない)。Task 023で追随。
    const BASE_URL = 'https://snapshot.search.nicovideo.jp/api/v2/snapshot';
    const API_BASE_URL = `${BASE_URL}/video/contents/search`;
    const VERSION_URL = `${BASE_URL}/version`
    const MESSAGE_ORIGIN = 'https://snapshot.search.nicovideo.jp/';
    const SORT: Record<string, string> = {
      f: 'startTime',
      v: 'viewCounter',
      r: 'commentCounter',
      m: 'mylistCounter',
      l: 'lengthSeconds',
      n: 'lastCommentTime',
      likeCount: 'likeCounter',
      // Keep the historical public sort map for parity; _initialize always
      // maps this legacy '_hot' marker to '-_hotMylistCounter' before sending.
      h: '_hot',
    };

    // 公式検索の日時指定パラメータ -1h -24h -1w -1m
    const F_RANGE = {
      U_1H: 4,
      U_24H: 1,
      U_1W: 2,
      U_30D: 3
    };

    // 公式検索の動画長指定パラメータ -5min 20min-
    const L_RANGE = {
      U_5MIN: 1,
      O_20MIN: 2
    };


    let gate: CrossDomainGate;

    // なぜかv2はCORSがついてないのでCrossDomainGateの力を借りる
    let initializeCrossDomainGate = function () {
      initializeCrossDomainGate = function () {
      };
      gate = new CrossDomainGate({
        baseUrl: BASE_URL,
        origin: MESSAGE_ORIGIN,
        type: 'searchApi',
        messager: WindowMessageEmitter
      });
    };

    /**
     * 公式検索ページのqueryパラメータをv2用に変換するやつ＋α
     */
    class NicoSearchApiV2Query {
      declare static SORT: Record<string, string>;
      declare static F_RANGE: typeof F_RANGE;
      declare static L_RANGE: typeof L_RANGE;
      declare _q: string;
      declare _targets: string[];
      declare _sort: string;
      declare _order: string;
      declare _limit: number;
      declare _offset: number;
      declare _fields: string[];
      declare _context: string;
      declare _filters: Array<SearchFilter | null | undefined>;
      declare _now: number | undefined;

      constructor(word: string | VideoSearchParams, params: VideoSearchParams = {}) {
        if ((word as VideoSearchParams).searchWord) {
          this._initialize((word as VideoSearchParams).searchWord as string, word as VideoSearchParams);
        } else {
          this._initialize(word as string, params);
        }
      }

      get q() {
        return this._q;
      }

      get targets() {
        return this._targets;
      }

      get sort() {
        return this._sort;
      }

      get order() {
        return this._order;
      }

      get limit() {
        return this._limit;
      }

      get offset() {
        return this._offset;
      }

      get fields() {
        return this._fields;
      }

      get context() {
        return this._context;
      }

      _initialize(word: string, params: VideoSearchParams): void {
        if (params._now) {
          this.now = params._now;
        }
        const sortTable = SORT;
        this._filters = [];
        this._q = word || params.searchWord || 'ZenzaWatch';
        this._targets =
          params.searchType === 'tag' ?
            ['tagsExact'] : ['tagsExact', 'title', 'description'];
        this._sort =
          (params.order === 'd' ? '-' : '+') +
          (params.sort && sortTable[params.sort] ?
            sortTable[params.sort] : 'lastCommentTime');
        this._order = params.order === 'd' ? 'desc' : 'asc';
        this._limit = 100;
        this._offset = Math.min(
          params.page ? Math.max(parseInt(params.page as string, 10) - 1, 0) * 25 : 0,
          1600
        );
        this._fields = [
          'contentId', 'title', 'description', 'tags', 'categoryTags',
          'viewCounter', 'commentCounter', 'mylistCounter', 'likeCounter',
          'lengthSeconds', 'startTime', 'thumbnailUrl'
        ];
        this._context = 'ZenzaWatch';

        const now = this.now;
        // The old code computed 24h hotField/hotFrom/hotTo but never sent
        // them: the sort had already been changed from '-_hot' to this key.
        // Keep the exact current fallback request (including ascending 'h')
        // until the live API's period-specific contract can be verified.
        if (params.sort === 'h') {
          this._sort = '-_hotMylistCounter';
        }

        if (params.f_range &&
          [F_RANGE.U_1H, F_RANGE.U_24H, F_RANGE.U_1W, F_RANGE.U_30D]
            .includes((params.f_range as number) * 1)) {
          this._filters.push(this._buildFRangeFilter((params.f_range as number) * 1));
        }
        if (params.l_range &&
          [L_RANGE.U_5MIN, L_RANGE.O_20MIN].includes((params.l_range as number) * 1)) {
          this._filters.push(this._buildLRangeFilter((params.l_range as number) * 1));
        }
        if (params.userId && (params.userId + '').match(/^\d+$/)) {
          this._filters.push({type: 'equal', field: 'userId', value: (params.userId as number) * 1});
        }
        if (params.channelId && (params.channelId + '').match(/^\d+$/)) {
          this._filters.push({type: 'equal', field: 'channelId', value: (params.channelId as number) * 1});
        }
        if (params.commentCount && (params.commentCount + '').match(/^[0-9]+$/)) {
          this._filters.push({
            type: 'range',
            field: 'commentCounter',
            from: (params.commentCount as number) * 1
          });
        }
        if (params.utimeFrom || params.utimeTo) {
          this._filters.push(this._buildStartTimeRangeFilter({
            from: params.utimeFrom ? (params.utimeFrom as number) * 1 : 0,
            to: params.utimeTo ? (params.utimeTo as number) * 1 : now
          }));
        }
        if (params.dateFrom || params.dateTo) {
          this._filters.push(this._buildStartTimeRangeFilter({
            from: params.dateFrom ? (new Date(params.dateFrom)).getTime() : 0,
            to: params.dateTo ? (new Date(params.dateTo)).getTime() : now
          }));
        }
        // 公式検索ページの日付指定
        const dateReg = /^\d{4}-\d{2}-\d{2}$/;
        if (dateReg.test(params.start as string) && dateReg.test(params.end as string)) {
          this._filters.push(this._buildStartTimeRangeFilter({
            from: (new Date(params.start as string)).getTime(),
            to: (new Date(params.end as string)).getTime()
          }));
        }
      }

      get stringfiedFilters() {
        if (this._filters.length < 1) {
          return '';
        }
        const result: string[] = [];
        const TIMEFIELDS = ['startTime'];
        this._filters.forEach((filter) => {
          let isTimeField = TIMEFIELDS.includes((filter as SearchFilter).field);
          if (!filter) {
            return;
          }

          if (filter.type === 'equal') {
            result.push(`filters[${filter.field}][0]=${filter.value}`);
          } else if (filter.type === 'range') {
            let from = isTimeField ? this._formatDate(filter.from as number) : filter.from;
            if (filter.from) {
              result.push(`filters[${filter.field}][gte]=${from}`);
            }
            if (filter.to) {
              let to = isTimeField ? this._formatDate(filter.to) : filter.to;
              result.push(`filters[${filter.field}][lte]=${to}`);
            }
          }
        });
        return result.join('&');
      }

      get filters() {
        return this._filters;
      }

      _formatDate(time: number): string {
        const dt = new Date(time);
        return dt.toISOString().replace(/\.\d*Z/, '') + '%2b00:00'; // '%2b00:00'
      }

      _buildStartTimeRangeFilter({from = 0, to}: {from?: number; to?: number}): SearchFilter {
        const range: SearchFilter = {field: 'startTime', type: 'range'};
        if (from !== undefined && to !== undefined) {
          // from < to になるように。Task644 (VS-RANGE-SORT-001): 既定の sort() は文字列比較で、
          // 桁数が違う値（例: 2001年9月より前の日時と現在）を逆転させていたため数値で比べる。
          [from, to] = [from, to].sort((a, b) => a - b) as [number, number];
        }
        if (from !== undefined) {
          range.from = from;
        }
        if (to !== undefined) {
          range.to = to;
        }
        return range;
      }

      _buildLengthSecondsRangeFilter({from, to}: {from?: number; to?: number}): SearchFilter {
        const range: SearchFilter = {field: 'lengthSeconds', type: 'range'};
        if (from !== undefined && to !== undefined) {
          // from < to になるように。Task644 (VS-RANGE-SORT-001): 既定の sort() は文字列比較で、
          // 桁数が違う値（例: 2001年9月より前の日時と現在）を逆転させていたため数値で比べる。
          [from, to] = [from, to].sort((a, b) => a - b) as [number, number];
        }
        if (from !== undefined) {
          range.from = from;
        }
        if (to !== undefined) {
          range.to = to;
        }
        return range;
      }

      _buildFRangeFilter(range: number): SearchFilter | null {
        const now = this.now;
        switch (range * 1) {
          case F_RANGE.U_1H:
            return this._buildStartTimeRangeFilter({
              from: now - 1000 * 60 * 60,
              to: now
            });
          case F_RANGE.U_24H:
            return this._buildStartTimeRangeFilter({
              from: now - 1000 * 60 * 60 * 24,
              to: now
            });
          case F_RANGE.U_1W:
            return this._buildStartTimeRangeFilter({
              from: now - 1000 * 60 * 60 * 24 * 7,
              to: now
            });
          case F_RANGE.U_30D:
            return this._buildStartTimeRangeFilter({
              from: now - 1000 * 60 * 60 * 24 * 30,
              to: now
            });
          default:
            return null;
        }
      }

      _buildLRangeFilter(range: number): SearchFilter | undefined {
        switch (range) {
          case L_RANGE.U_5MIN:
            return this._buildLengthSecondsRangeFilter({
              from: 0,
              to: 60 * 5
            });
          case L_RANGE.O_20MIN:
            return this._buildLengthSecondsRangeFilter({
              from: 60 * 20
            });
        }
        return undefined;
      }

      toString(): string {
        const result: string[] = [];
        result.push('q=' + encodeURIComponent(this._q));
        result.push('targets=' + this.targets.join(','));
        result.push('fields=' + this.fields.join(','));

        result.push('_sort=' + encodeURIComponent(this.sort));
        result.push('_limit=' + this.limit);
        result.push('_offset=' + this.offset);
        result.push('_context=' + this.context);

        const filters = this.stringfiedFilters;
        if (filters) {
          result.push(filters);
        }

        return result.join('&');
      }

      set now(v: number) {
        this._now = v;
      }

      get now(): number {
        return this._now || Date.now();
      }

    }

    NicoSearchApiV2Query.SORT = SORT;
    NicoSearchApiV2Query.F_RANGE = F_RANGE;
    NicoSearchApiV2Query.L_RANGE = L_RANGE;

    class NicoSearchApiV2Version {
      generation = 0;
      declare date: Date;
      declare lastUpdate: Date;
      constructor() {
        this.date = this.lastUpdate = this._baseDate;
      }

      get isLatest(): boolean {
        return ((this.date as unknown as number) - (this._baseDate as unknown as number)) > 0;
      }

      async update(isCurrent?: () => boolean): Promise<Date> {
        const now = Date.now();
        if (now - this.lastUpdate.getTime() <= 1000 * 60 * 5) { return this.date; }
        initializeCrossDomainGate();
        const generation = ++this.generation;
        const ticket = typeof RequestDiagnostics === 'undefined' ? null :
          RequestDiagnostics.begin('search', VERSION_URL, 'response', isCurrent);
        let response: Response | undefined;
        let decoded = false;
        let meta: NvapiEnvelope['meta'];
        try {
          response = await gate.fetch(VERSION_URL);
          const body = await response.json() as {last_modified?: unknown; meta?: NvapiEnvelope['meta']} | null;
          decoded = true;
          meta = body?.meta;
          ensureCurrent(isCurrent);
          if (response.status >= 300 || (meta && meta.status !== 200)) { throw new Error('snapshot version unavailable'); }
          const date = new Date(typeof body?.last_modified === 'string' ? body.last_modified : NaN);
          if (!Number.isFinite(date.getTime())) { throw new Error('snapshot version schema failure'); }
          if (generation === this.generation) {
            this.date = date;
            const serverTime = Date.parse(response.headers.get('Date') || '');
            this.lastUpdate = new Date(Number.isFinite(serverTime) ? serverTime : now);
          }
          ticket?.success();
          return date;
        } catch (error) {
          if (ticket) {
            ticket.failure(decoded ? RequestDiagnostics.responseFailure(response, meta, 'last_modified') :
              RequestDiagnostics.readFailure(response, error));
          }
          throw error;
        }
      }

      // スナップショット検索は日本時間5時の時点のデータなので、UTCの20時を取る
      //
      // Date.prototype.setUTCHours()はDateを書き換えた上でタイムスタンプの
      // 数値（ミリ秒のnumber）を返す（Dateオブジェクト自身は返さない）。
      // そのままreturnすると、this.date（コンストラクタ経由）やisLatestの
      // 比較（date - this._baseDate）はnumber同士の減算なので動いてしまう一方、
      // this.dateが一度もupdate()で本物のDateに置き換わらないまま
      // NicoSearchApiV2Loader.search()側でthis.version.date.getTime()を
      // 呼ぶと、numberにはgetTimeが無いため
      // 「this.version.date.getTime is not a function」で例外になる。
      // 明示的にDateオブジェクトのnowを返すよう修正。
      get _baseDate(): Date {
        let now = new Date();
        now.setUTCHours(now.getUTCHours() >= 20 ? 20 : -4, 0, 0);
        return now;
      }
    }

    /**
     * Task 067: ニコニコ本家の検索ページと同じ検索API（nvapi /v2/search/video）。
     *
     * 以前はスナップショット検索API（1日1回更新の索引）を使っていたため、
     * 本家の検索結果と件数・並び・新着動画の有無がずれていた。
     * 2026-09-16に本家のタグ検索ページ（/tag/{word}?responseType=json）が
     * サーバー側で呼んでいる $getSearchVideoV2 と、下記のパラメータで
     * nvapi /v2/search/video を直接呼んだ結果を実機で突き合わせ、
     * 動画ID列（32件）と総件数が完全一致することを確認した:
     *
     *  - 並び順: sort=h→sortKey=hot(sortOrder=none) / f→registeredAt /
     *    v→viewCount / n→lastCommentTime / r→commentCount / m→mylistCount /
     *    l→duration / likeCount→likeCount / p→personalized(none)。
     *    order=d→desc / a→asc。
     *  - 本家はログイン状態・センシティブ設定にかかわらず sensitiveContents=mask を付ける
     *    （付けないと総件数が少なくなり一致しない）。
     *  - l_range=1→maxDuration=300 / l_range=2→minDuration=1200
     *  - f_range=4→1時間前 / 1→24時間前 / 2→1週間前 / 3→1か月前(暦月) / 5→1年前 を minRegisteredAt に
     *  - start/end(YYYY-MM-DD)→ minRegisteredAt=startT00:00:00+09:00 / maxRegisteredAt=endT23:59:59+09:00
     *  - genre→genres
     *  - pageSize=100 の先頭32件は pageSize=32 の結果と同一
     *
     * なお、本家の検索ページ(JSONルート)を直接叩くと、指定した並び順が
     * ユーザーの本家側の既定の並び順として保存されてしまう（実機で確認）ため、
     * 副作用の無い nvapi を直接呼ぶ。
     *
     * 投稿者ID/チャンネルIDやコメント数での絞り込みは本家の検索に存在しないため、
     * それらが指定された時だけ従来のスナップショット検索を使う。
     */
    const NicoSearchNvapi: NicoSearchNvapiClient = (() => {
      const API_URL = 'https://nvapi.nicovideo.jp/v2/search/video';
      const PAGE_SIZE = 100;
      const OFFICIAL_PAGE_SIZE = 32; // 本家検索ページの1ページあたりの件数（page=Nの解釈用）
      // Task 073: nvapi /v2/search/video は page=50 (pageSize=100) までしか取れない
      // （page=51 は 400 INVALID_PARAMETER）。つまり1回の検索で取れるのは最大5000件。
      const MAX_API_PAGE = 50;
      const MAX_RESULT = PAGE_SIZE * MAX_API_PAGE;
      // Task 074: 2ページ目以降を同時に取得するページ数（多すぎるとAPIに負担をかけるため控えめに）
      const SEARCH_CONCURRENCY = 4;
      const SORT_KEY: Record<string, string> = {
        h: 'hot',
        f: 'registeredAt',
        v: 'viewCount',
        n: 'lastCommentTime',
        r: 'commentCount',
        m: 'mylistCount',
        l: 'duration',
        likeCount: 'likeCount',
        p: 'personalized',
        // 新しい本家URL形式（sort=registeredAt 等）がそのまま来た場合
        hot: 'hot',
        hotLikeAndMylist: 'hot',
        personalized: 'personalized',
        registeredAt: 'registeredAt',
        viewCount: 'viewCount',
        lastCommentTime: 'lastCommentTime',
        commentCount: 'commentCount',
        mylistCount: 'mylistCount',
        duration: 'duration'
      };
      const UNORDERABLE = ['hot', 'personalized'];
      const dateReg = /^\d{4}-\d{2}-\d{2}$/;

      // Task189（検索追補Q01）: 本家の検索条件のうち、公式コード・実測で値を確認できたものだけを送る。
      // selectContentType: long（公式playlist文脈の実測）/ short（公式クライアントのコード）。
      // channelVideoListingStatus: included（公式playlist文脈の実測）。
      // kind（URLのuser/any等）: 公式APIのどの値に当たるか未確認のため送らず、「適用していない条件」として返す。
      // 任意のURLパラメータをそのままAPIへ透過しない。
      const CONTENT_TYPES: unknown[] = ['long', 'short'];
      const LISTING_STATUSES: unknown[] = ['included'];
      const KIND_NEUTRAL = ['', 'any', 'all'];
      const normalizeConditions = (params: VideoSearchParams = {}): SearchConditions => {
        const applied: Record<string, unknown> = {}, unapplied: string[] = [];
        const contentType = params.selectContentType;
        if (contentType !== undefined && contentType !== null && contentType !== '') {
          CONTENT_TYPES.includes(contentType) ? (applied.selectContentType = contentType) : unapplied.push('selectContentType');
        }
        const listing = params.channelVideoListingStatus;
        if (listing !== undefined && listing !== null && listing !== '') {
          LISTING_STATUSES.includes(listing) ? (applied.channelVideoListingStatus = listing) : unapplied.push('channelVideoListingStatus');
        }
        if (params.kind !== undefined && params.kind !== null && !KIND_NEUTRAL.includes(String(params.kind))) {
          unapplied.push('kind');
        }
        return {applied, unapplied};
      };

      const canHandle = (params: VideoSearchParams = {}): boolean => {
        if (params.userId || params.channelId || params.commentCount) {
          return false;
        }
        return true;
      };

      const buildQuery = (word: string, params: VideoSearchParams = {}): NvapiSearchQuery => {
        const q: NvapiSearchQuery = {};
        const sortKey = SORT_KEY[params.sort as string] || 'hot';
        q.sortKey = sortKey;
        if (UNORDERABLE.includes(sortKey)) {
          q.sortOrder = 'none';
        } else {
          q.sortOrder = (params.order === 'a' || params.order === 'asc') ? 'asc' : 'desc';
        }
        if (params.searchType === 'tag') {
          q.tag = word;
        } else {
          q.keyword = word;
        }
        const lRange = (params.l_range as number) * 1;
        if (lRange === 1) {
          q.maxDuration = 300;
        } else if (lRange === 2) {
          q.minDuration = 1200;
        }
        const now = params._now ? new Date(params._now) : new Date();
        const fRange = (params.f_range as number) * 1;
        const from = new Date(now.getTime());
        switch (fRange) {
          case 4: from.setTime(now.getTime() - 60 * 60 * 1000); break;
          case 1: from.setTime(now.getTime() - 24 * 60 * 60 * 1000); break;
          case 2: from.setTime(now.getTime() - 7 * 24 * 60 * 60 * 1000); break;
          case 3: from.setMonth(from.getMonth() - 1); break;
          case 5: from.setFullYear(from.getFullYear() - 1); break;
        }
        if ([1, 2, 3, 4, 5].includes(fRange)) {
          q.minRegisteredAt = from.toISOString();
        }
        if (dateReg.test(params.start || '')) {
          q.minRegisteredAt = `${params.start}T00:00:00+09:00`;
        }
        if (dateReg.test(params.end || '')) {
          q.maxRegisteredAt = `${params.end}T23:59:59+09:00`;
        }
        if (params.dateFrom) {
          q.minRegisteredAt = new Date(params.dateFrom).toISOString();
        }
        if (params.dateTo) {
          q.maxRegisteredAt = new Date(params.dateTo).toISOString();
        }
        if (params.utimeFrom) {
          q.minRegisteredAt = new Date((params.utimeFrom as number) * 1000).toISOString();
        }
        if (params.utimeTo) {
          q.maxRegisteredAt = new Date((params.utimeTo as number) * 1000).toISOString();
        }
        if (params.genre && params.genre !== 'all') {
          q.genres = params.genre;
        }
        Object.assign(q, normalizeConditions(params).applied);
        q.sensitiveContents = 'mask';
        return q;
      };

      const toLegacyItem = (item: NvapiSearchItem): LegacySearchItem => {
        const count = item.count || {};
        const thumb = item.thumbnail || {};
        const sec = item.duration || 0;
        const dt = item.registeredAt ? textUtil.dateToString(new Date(item.registeredAt)) : '';
        return {
          // VideoListItem.createByMylistItem は content があればこちらを使う
          content: item,
          id: item.id,
          type: 0,
          length: sec ? Math.floor(sec / 60) + ':' + (sec % 60 + 100).toString().substring(1) : '',
          mylist_counter: count.mylist,
          view_counter: count.view,
          num_res: count.comment,
          like_counter: count.like,
          first_retrieve: dt,
          create_time: dt,
          thumbnail_url: thumb.listingUrl || thumb.middleUrl || thumb.url,
          title: item.title,
          description_short: item.shortDescription || '',
          description_full: item.shortDescription || '',
          length_seconds: sec,
          is_middle_thumbnail: !!(thumb.listingUrl || thumb.middleUrl)
        };
      };

      // NICOCOMPAT-04 / Task458: reject changed nvapi response shapes before
      // converting items to legacy cards. A malformed page is not "0 results".
      // Diagnostics have only stable codes, never user data or server payloads.
      const searchSchemaError = (): Error => Object.assign(
        new Error('nvapi search returned an unexpected schema'),
        {status: 'schema', kind: 'schema', errorCode: 'SEARCH_SCHEMA'}
      );
      const isSearchRecord = (value: unknown): value is Record<string, unknown> =>
        value !== null && typeof value === 'object' && !Array.isArray(value);
      const validSearchItem = (item: unknown): item is NvapiSearchItem => isSearchRecord(item) &&
        typeof item.id === 'string' && !!item.id.trim() && item.id.length <= 128 &&
        (item.title == null || typeof item.title === 'string') &&
        (item.shortDescription == null || typeof item.shortDescription === 'string') &&
        (item.duration == null || (typeof item.duration === 'number' &&
          Number.isFinite(item.duration) && item.duration >= 0)) &&
        (item.registeredAt == null || typeof item.registeredAt === 'string') &&
        (item.count == null || isSearchRecord(item.count)) &&
        (item.thumbnail == null || isSearchRecord(item.thumbnail));
      const validateSearchPage = (data: unknown, mark: (field: string) => void): NvapiSearchPage => {
        const page = data as Record<string, unknown> & {additionals?: Record<string, unknown> | null};
        let missing: string | undefined;
        if (!isSearchRecord(data) || !Array.isArray(page.items)) { missing = 'data.items'; }
        else if (!Number.isSafeInteger(page.totalCount) || (page.totalCount as number) < 0) { missing = 'data.totalCount'; }
        else if (page.hasNext != null && typeof page.hasNext !== 'boolean') { missing = 'data.hasNext'; }
        else if (page.items.some(item => !validSearchItem(item))) { missing = 'data.items'; }
        else if (page.additionals != null && (!isSearchRecord(page.additionals) ||
          (page.additionals.suggestedVideo != null && !validSearchItem(page.additionals.suggestedVideo)))) {
          missing = 'data.additionals';
        }
        if (missing) { mark(missing); throw searchSchemaError(); }
        return data as unknown as NvapiSearchPage;
      };

      const fetchPage = async (query: NvapiSearchQuery, page: number, pageSize: number,
        isCurrent?: () => boolean): Promise<NvapiSearchPage> => {
        ensureCurrent(isCurrent);
        const qs = new URLSearchParams(Object.assign({}, query, {pageSize, page}) as unknown as Record<string, string>);
        const url = `${API_URL}?${qs.toString()}`;
        const net: NetUtilFetcher = (typeof netUtil !== 'undefined') ? netUtil : {fetch: (u, o) => fetch(u, o as RequestInit)};
        return readSearchPage('search', url, () => net.fetch(url, {
          credentials: 'include', headers: {'X-Frontend-Id': '6', 'X-Frontend-Version': '0'},
          ...(typeof RequestDiagnostics !== 'undefined' ? {diagnosticActive: () => false} : {})
        }), (json, res, mark) => {
          if (res.status >= 300) {
            throw Object.assign(new Error('nvapi search HTTP failure'), {status: res.status, kind: 'http'});
          }
          if (json?.meta?.status !== 200) {
            throw Object.assign(new Error('nvapi search failed'), {status: json?.meta?.status});
          }
          return validateSearchPage(json.data, mark);
        }, isCurrent);
      };

      /**
       * @return {Promise<{status:'ok', count:number, list:Object[], engine:'nvapi'}>}
       */
      const search = async (word: string, params: VideoSearchParams = {},
        maxLimit: number | string = 100, isCurrent?: () => boolean): Promise<NvapiSearchResult> => {
        ensureCurrent(isCurrent);
        const query = buildQuery(word, params);
        // page=N は本家検索ページ(32件/ページ)のN ページ目から、と解釈する
        const officialPage = Math.max(parseInt(params.page as string, 10) || 1, 1);
        const startOffset = (officialPage - 1) * OFFICIAL_PAGE_SIZE;
        // Task 073: 以前は「最大10ページ(1000件)」で打ち切っていた。設定（search.limit）で
        // 最大件数を増やせるようにしたため、APIの上限（50ページ=5000件）まで取れるようにする。
        const limit = Math.min(Math.max(1, parseInt(maxLimit as string, 10) || 100), MAX_RESULT);
        const firstPage = Math.floor(startOffset / PAGE_SIZE) + 1;
        const firstSkip = startOffset % PAGE_SIZE;
        const toItems = (data: NvapiSearchPage, apiPage: number): LegacySearchItem[] => {
          let pageItems = data.items || [];
          // 本家の検索ページは1ページ目だけ additionals.suggestedVideo を先頭に差し込み、
          // 本体の一覧からは同じ動画を除く（配信JSの処理と同じ）。
          const suggested = data.additionals && data.additionals.suggestedVideo;
          if (suggested && startOffset === 0 && apiPage === 1) {
            pageItems = [suggested, ...pageItems.filter(item => item.id !== suggested.id)];
          }
          return (apiPage === firstPage ? pageItems.slice(firstSkip) : pageItems).map(toLegacyItem);
        };
        // 1ページ目は単独で取得する（総件数が分かり、失敗時はスナップショット検索へ切り替えるため）
        const first = await fetchPage(query, firstPage, PAGE_SIZE, isCurrent);
        ensureCurrent(isCurrent);
        const count = first.totalCount;
        let list = toItems(first, firstPage);
        // Task190: 続きがあるか。hasNextが返っていればそれに従い、無い時だけ従来どおり件数で判断する
        const pageHasNext = (data: NvapiSearchPage): boolean => data.hasNext === false ? false : (data.hasNext === true ? true : data.items.length >= PAGE_SIZE);
        let stopReason: string | null = null, failedPage: number | null = null;
        // Task 074: 2ページ目以降は総件数から必要なページ数を割り出し、同時にSEARCH_CONCURRENCY件ずつ
        // 並行して取得する（以前は1ページずつ順番に取得していたため1000件で約2〜3秒かかっていた）。
        // 結果の並び順はページ順のまま。途中のページが失敗した場合は、その直前までの連続した分だけを返す。
        const available = Math.min(count, MAX_RESULT) - (firstPage - 1) * PAGE_SIZE - firstSkip;
        const wanted = Math.min(limit, Math.max(0, available));
        const lastPage = Math.min(MAX_API_PAGE, firstPage + Math.ceil(Math.max(0, wanted - list.length) / PAGE_SIZE));
        if (!pageHasNext(first)) {
          stopReason = 'end';
        } else if (list.length < wanted && lastPage > firstPage) {
          const pages: number[] = [];
          for (let pg = firstPage + 1; pg <= lastPage; pg++) {
            pages.push(pg);
          }
          const results: Array<NvapiSearchPage | undefined> = new Array(pages.length);
          let failedAt = pages.length;
          for (let i = 0; i < pages.length && i < failedAt; i += SEARCH_CONCURRENCY) {
            ensureCurrent(isCurrent);
            const chunk = pages.slice(i, i + SEARCH_CONCURRENCY);
            await Promise.all(chunk.map((pg, k) =>
              fetchPage(query, pg, PAGE_SIZE, isCurrent)
                .then(data => { results[i + k] = data; })
                .catch(e => {
                  failedAt = Math.min(failedAt, i + k);
                  window.console.warn('nvapi検索: %dページ目の取得に失敗しました', pg, e);
                })
            ));
          }
          for (let i = 0; i < failedAt; i++) {
            const data = results[i];
            if (!data) { break; }
            list = list.concat(toItems(data, pages[i] as number));
            if (!pageHasNext(data)) { stopReason = 'end'; break; }
          }
          if (failedAt < pages.length && !stopReason) {
            stopReason = 'failed';
            failedPage = pages[failedAt] as number;
            window.console.warn('nvapi検索: 途中のページで失敗したため、%d件で打ち切ります', list.length);
          }
        }
        ensureCurrent(isCurrent);
        // Task190: 結果の状態を返す（既存のstatus:'ok'の契約は変えない）。
        //  complete: 最後まで取れた / truncated: 件数上限・APIのページ上限で止めた（続きはある）
        //  partial: 途中のページが失敗し、その直前までの連続した分だけ / empty: 正常な0件
        const returned = list.slice(0, limit);
        if (!stopReason) {
          stopReason = list.length >= limit ? 'limit' :
            ((firstPage - 1) * PAGE_SIZE + firstSkip + list.length >= MAX_RESULT ? 'api-page-limit' : 'end');
        }
        const resultState: SearchResultState = stopReason === 'failed' ? 'partial' :
          (returned.length === 0 && count === 0 ? 'empty' :
            (stopReason === 'end' ? 'complete' : 'truncated'));
        return {status: 'ok', count, list: returned, engine: 'nvapi', word, params,
          unappliedConditions: normalizeConditions(params).unapplied,
          resultState, complete: resultState === 'complete' || resultState === 'empty', partial: resultState === 'partial',
          stopReason, failedPage, returnedCount: returned.length};
      };

      return {canHandle, buildQuery, search, toLegacyItem, normalizeConditions};
    })();

    const KIND_NEUTRAL_FOR_SNAPSHOT = ['', 'any', 'all'];
    // #245: a stale PlayList request must not schedule additional GET pages.
    const SEARCH_SUPERSEDED = new Error('SEARCH_SUPERSEDED');
    const ensureCurrent = (check?: () => boolean): void => {
      if (check && !check()) { throw SEARCH_SUPERSEDED; }
    };

    // The reader owns both the wire response and its decoded envelope. Publish success only
    // after the consumer accepts the page, including endpoints with a legitimate empty fallback.
    const readSearchPage = async <T>(operation: 'search' | 'owner' | 'owner-videos', url: string,
      request: () => Promise<Response>,
      consume: (body: NvapiEnvelope | null, response: Response, mark: (field: string) => void) => T,
      isCurrent?: () => boolean, snapshot = false): Promise<T> => {
      const ticket = typeof RequestDiagnostics === 'undefined' ? null :
        RequestDiagnostics.begin(operation, url, 'response', isCurrent);
      let response: Response | undefined;
      let body: NvapiEnvelope | null = null;
      let decoded = false;
      let missing: string | undefined;
      try {
        response = await request();
        ensureCurrent(isCurrent);
        body = (snapshot ? NicoSearchApiV2Loader._jsonParse(await response.text(), () => { missing = 'json'; }) :
          await response.json()) as NvapiEnvelope | null;
        decoded = true;
        ensureCurrent(isCurrent);
        const status = body?.meta?.status;
        if (typeof status === 'number' && status > 200 && status < 300) { missing = 'meta.status'; }
        const result = consume(body, response, field => { missing = field; });
        if (ticket) {
          const failure = RequestDiagnostics.responseFailure(response, body?.meta, missing);
          if (failure) { ticket.failure(failure); } else { ticket.success(); }
        }
        return result;
      } catch (error) {
        if (ticket) {
          ticket.failure(decoded ? RequestDiagnostics.responseFailure(response, body?.meta, missing) || error :
            RequestDiagnostics.readFailure(response, error));
        }
        throw error;
      }
    };

    class NicoSearchApiV2Loader {
      static version = new NicoSearchApiV2Version;
      static cacheStorage: CacheStorage | undefined;
      static CACHE_EXPIRE_TIME = 24 * 60 * 60 * 1000;
      declare static nvapi: NicoSearchNvapiClient;

      static async search(word: string | VideoSearchParams, params?: VideoSearchParams): Promise<NvapiSearchResult | SnapshotSearchResult> {
        // Task1155: 動画とショートの両方を選んだ時は、それぞれ検索して合わせる
        {
          const p = ((word && (word as VideoSearchParams).searchWord) ? word : params) as VideoSearchParams | undefined;
          if (p?.selectContentType === 'both') {
            return NicoSearchApiV2Loader.searchBoth(type => {
              const typed = Object.assign({}, p, {selectContentType: type});
              return (word && (word as VideoSearchParams).searchWord) ?
                NicoSearchApiV2Loader.search(typed) : NicoSearchApiV2Loader.search(word, typed);
            }, p, 100) as Promise<NvapiSearchResult | SnapshotSearchResult>;
          }
        }
        // Task 067: 本家と同じ検索APIを優先し、失敗時・未対応の絞り込み時のみスナップショット検索
        const searchWord = (word && (word as VideoSearchParams).searchWord) ? (word as VideoSearchParams).searchWord : word;
        const searchParams = (word && (word as VideoSearchParams).searchWord) ? word as VideoSearchParams : (params || {});
        if (searchParams.selectContentType === 'short') {
          if (typeof searchWord !== 'string' || !NicoSearchNvapi.canHandle(searchParams)) {
            throw new Error('ショート検索では投稿者・コメント数による絞り込みは利用できません');
          }
          return NicoSearchNvapi.search(searchWord, searchParams, 100);
        }
        if (!searchParams.useSnapshotSearch && typeof searchWord === 'string' && NicoSearchNvapi.canHandle(searchParams)) {
          try {
            return await NicoSearchNvapi.search(searchWord, searchParams, 100);
          } catch (e) {
            window.console.warn('本家検索API(nvapi)での検索に失敗したため、スナップショット検索を使います', e);
          }
        }
        return NicoSearchApiV2Loader.searchBySnapshot(word, params);
      }

      static async searchBySnapshot(word: string | VideoSearchParams, params?: VideoSearchParams,
        isCurrent?: () => boolean): Promise<SnapshotSearchResult> {

        ensureCurrent(isCurrent);
        initializeCrossDomainGate();
        const query = new NicoSearchApiV2Query(word, params);
        const url = API_BASE_URL + '?' + query.toString();
        const version = this.version.isLatest
          ? this.version.date.getTime()
          : await this.version.update(isCurrent).then(date => date.getTime());
        ensureCurrent(isCurrent);

        if (!this.cacheStorage) {
          this.cacheStorage = new CacheStorage(sessionStorage);
        }
        const cacheKey = `search: ${[
          `words:${query.q}`,
          `targets:${query.targets.join(',')}`,
          `sort:${query.sort}`,
          `filters:${query.stringfiedFilters}`,
          `offset:${query.offset}`,
        ].join(', ')}`;
        const cached = this.cacheStorage.getItem(cacheKey) as {version?: unknown; data?: SnapshotSearchResult} | null;
        const saved = cached?.data;
        if (cached?.version === version && saved?.status === 'ok' && Array.isArray(saved.list) &&
            Number.isSafeInteger(saved.count) && saved.count >= 0 && saved.list.every(item =>
              typeof item?.id === 'string' && !!item.id.trim())) {
          return saved;
        }
        ensureCurrent(isCurrent);
        const result = await readSearchPage('search', url, () => gate.fetch(url), (json, res, mark) => {
          const page = res.status >= 300 ? res.status : NicoSearchApiV2Loader.parseSnapshotData(json, mark);
          if (typeof page !== 'number') { return page; }
          const descriptions: Record<number, string> = {400: 'INVALID QUERY', 500: 'INTERNAL SERVER ERROR', 503: 'MAINTENANCE'};
          throw {status: 'fail', description: descriptions[page] || 'UNKNOWN ERROR'};
        }, isCurrent, true);
        const data = Object.assign(result, {word, params});
        this.cacheStorage.setItem(cacheKey, {data, version}, this.CACHE_EXPIRE_TIME);
        return data;
      }

      /**
       * Task 066: 動画IDから投稿者ID(userId)／チャンネルID(channelId)を引く。
       * 投稿者欄が空の動画（退会・非公開扱い等）で、投稿者IDを補完するための
       * 最後の手段として使う。
       *
       * Codexのニコニコ解析（NICO-SNAPSHOT-LIVE-20260914-BATCH / -OWNER）で、
       * 空のq・filters[contentId][n]・fields=contentId,userId,channelId の指定で
       * 2件/36件/3件とも指定IDが全件返ること、sm46778748 の userId が
       * 広告単独情報APIの ownerId と一致することを実通信で確認済み。
       * ただしスナップショットは約1日1回の更新のため、新しい動画は載っていない。
       *
       * @param {string[]} watchIds
       * @return {Promise<Map<string,{userId:number|null,channelId:number|null}>>}
       */
      static async lookupOwnerIds(watchIds: unknown[] | null | undefined): Promise<Map<string, {userId: unknown; channelId: unknown}>> {

        initializeCrossDomainGate();
        const ids = [...new Set((watchIds || []).filter(Boolean).map(String))].slice(0, 50);
        const result = new Map<string, {userId: unknown; channelId: unknown}>();
        if (!ids.length) {
          return result;
        }
        const params = [
          'q=',
          'targets=title',
          'fields=contentId,userId,channelId',
          '_sort=-startTime',
          '_offset=0',
          `_limit=${ids.length}`,
          '_context=ZenzaWatch'
        ];
        ids.forEach((id, i) => params.push(`filters[contentId][${i}]=${encodeURIComponent(id)}`));
        const url = API_BASE_URL + '?' + params.join('&');
        return readSearchPage('owner', url, () => gate.fetch(url), (json, res, mark) => {
          if (res.status >= 300 || json?.meta?.status !== 200) { return result; }
          const rows = NicoSearchApiV2Loader.snapshotRows(json.data, mark);
          for (const item of rows || []) {
            result.set(item.contentId, {userId: item.userId || null, channelId: item.channelId || null});
          }
          return result;
        }, undefined, true);
      }

      /**
       * Task1197: 動画IDの一覧から、プレイリストの表示に使う情報をまとめて引く（1回の通信で最大100本）。
       * 返す形は getthumbinfo を読んだ結果と同じ名前にそろえる（投稿者名とタグは無い）。
       * 索引は約1日1回の更新なので、載っていない新しい動画などは返らない。呼ぶ側で1本ずつ補うこと。
       * 取れた分ごとに onRows を呼ぶ。途中で失敗したら、残りは頼まずに投げる。
       */
      static async lookupVideoInfo(watchIds: readonly string[], onRows: (rows: BulkVideoInfo[]) => void,
        isCurrent?: () => boolean): Promise<void> {
        const ids = [...new Set(watchIds)].filter(id => /^[a-z]{2}\d+$/.test(id));
        if (!ids.length) { return; }
        initializeCrossDomainGate();
        const chunks: string[][] = [];
        for (let i = 0; i < ids.length; i += 100) { chunks.push(ids.slice(i, i + 100)); }
        const count = (value: unknown): number => Number(value) || 0;
        const loadChunk = async (chunk: string[]): Promise<void> => {
          const params = [
            'q=',
            'targets=title',
            'fields=contentId,title,viewCounter,commentCounter,mylistCounter,likeCounter,lengthSeconds,thumbnailUrl,startTime',
            '_sort=-startTime',
            '_offset=0',
            `_limit=${chunk.length}`,
            '_context=ZenzaWatch',
            ...chunk.map((id, i) => `filters[contentId][${i}]=${id}`)
          ];
          const url = API_BASE_URL + '?' + params.join('&');
          const rows = await readSearchPage('search', url, () => gate.fetch(url), (json, res, mark) => {
            const found = res.status < 300 && json?.meta?.status === 200 ? NicoSearchApiV2Loader.snapshotRows(json.data, mark) : null;
            if (!found) { throw new Error('snapshot video lookup failed'); }
            return found;
          }, isCurrent, true);
          // 題名の無い行は使わない（1本ずつの取得に任せる）
          onRows(rows.filter(row => typeof row.title === 'string' && row.title).map(row => ({
            id: row.contentId,
            title: row.title as string,
            duration: count(row.lengthSeconds),
            viewCount: count(row.viewCounter),
            commentCount: count(row.commentCounter),
            mylistCount: count(row.mylistCounter),
            ...(typeof row.likeCounter === 'number' ? {like: row.likeCounter} : {}),
            thumbnail: typeof row.thumbnailUrl === 'string' ? row.thumbnailUrl : '',
            postedAt: textUtil.dateToString(new Date(row.startTime))
          })));
        };
        const worker = async (): Promise<void> => {
          for (let chunk = chunks.shift(); chunk; chunk = chunks.shift()) {
            ensureCurrent(isCurrent);
            try { await loadChunk(chunk); } catch (error) { chunks.length = 0; throw error; }
          }
        };
        await Promise.all([worker(), worker(), worker()]);
      }

      /**
       * 100件以上検索する用
       */
      static async searchMore(word: string, params?: VideoSearchParams | null,
        maxLimit: number | string = 300, isCurrent?: () => boolean): Promise<NvapiSearchResult | SnapshotSearchResult | OwnerSearchResult> {
        ensureCurrent(isCurrent);
        // Task1155: 動画とショートの両方。通常動画（今までの道。投稿者の絞り込みも使える）とショートを
        // 1つずつ順に検索して合わせる。ショートが使えない条件（投稿者など）の時は通常動画だけにして、そう知らせる。
        if (params?.selectContentType === 'both') {
          return NicoSearchApiV2Loader.searchBoth(type =>
            NicoSearchApiV2Loader.searchMore(word, Object.assign({}, params, {selectContentType: type}), maxLimit, isCurrent),
          params, maxLimit, isCurrent);
        }
        // Snapshot does not preserve the short-video scope: never substitute long videos.
        if (params?.selectContentType === 'short') {
          if (!NicoSearchNvapi.canHandle(params)) {
            throw new Error('ショート検索では投稿者・コメント数による絞り込みは利用できません');
          }
          return NicoSearchNvapi.search(word, params, maxLimit, isCurrent);
        }
        // Task 074: 「再生中の動画の投稿者の動画のみ」。スナップショット検索の userId 絞り込みは
        // 廃止されており(400 QUERY_PARSE_ERROR)、本家検索API(nvapi)も userId を無視するため専用の方法で探す
        if (params && (params.userId || params.channelId)) {
          return NicoSearchApiV2Loader.searchByOwner(word, params, maxLimit, isCurrent);
        }
        // Task 067: 本家と同じ検索API（100件ずつ取得）
        if (!(params && params.useSnapshotSearch) && typeof word === 'string' && NicoSearchNvapi.canHandle(params || {})) {
          try {
            const result = await NicoSearchNvapi.search(word, params || {}, maxLimit, isCurrent);
            ensureCurrent(isCurrent);
            window.console.info('%c検索(nvapi): "%s" %d件/全%d件', 'background: lightgreen;', word, result.list.length, result.count);
            return result;
          } catch (e) {
            if (e === SEARCH_SUPERSEDED) { throw e; }
            ensureCurrent(isCurrent);
            window.console.warn('本家検索API(nvapi)での検索に失敗したため、スナップショット検索を使います', e);
          }
        }
        // Task189: スナップショット検索では本家専用の条件（長さ種別・チャンネル掲載・kind・ジャンル）を反映できない。
        // 黙って同じ結果にせず、適用していない条件として返す
        ensureCurrent(isCurrent);
        const result = await NicoSearchApiV2Loader.searchMoreBySnapshot(word, params, maxLimit, isCurrent);
        ensureCurrent(isCurrent);
        const p: VideoSearchParams = params || {};
        const unapplied = ['selectContentType', 'channelVideoListingStatus', 'kind']
          .filter(key => p[key] !== undefined && p[key] !== null && !KIND_NEUTRAL_FOR_SNAPSHOT.includes(String(p[key])));
        if (p.genre && p.genre !== 'all') { unapplied.push('genre'); }
        if (result && typeof result === 'object' && unapplied.length) {
          result.unappliedConditions = unapplied;
        }
        return result;
      }

      /**
       * Task1155: 通常動画とショートの結果を合わせる。並び順が分かる項目（再生数・投稿日時など）なら
       * その順に混ぜ、分からない並び（人気・おすすめ・コメントが新しい順）は交互に並べる。
       */
      static async searchBoth(run: (type: 'long' | 'short') => Promise<any>, params: VideoSearchParams = {},
        maxLimit: number | string = 300, isCurrent?: () => boolean): Promise<any> {
        const long = await run('long');
        ensureCurrent(isCurrent);
        let short: any = null;
        try {
          short = await run('short');
        } catch (e) {
          if (e === SEARCH_SUPERSEDED) { throw e; }
          window.console.warn('ショートの検索に失敗したため、通常動画だけにします', e);
        }
        ensureCurrent(isCurrent);
        const limit = Math.max(1, parseInt(maxLimit as string, 10) || 300);
        const longList: any[] = (long && long.list) || [];
        const shortList: any[] = (short && short.list) || [];
        const FIELD: Record<string, string> = {f: 'first_retrieve', registeredAt: 'first_retrieve', v: 'view_counter', viewCount: 'view_counter',
          r: 'num_res', commentCount: 'num_res', m: 'mylist_counter', mylistCount: 'mylist_counter',
          likeCount: 'like_counter', l: 'length_seconds', duration: 'length_seconds'};
        const field = FIELD[String(params.sort || '')];
        const desc = !(params.order === 'a' || params.order === 'asc');
        const valueOf = (item: any) => {
          const v = item?.[field as string];
          if (field === 'first_retrieve') { const t = Date.parse(String(v || '')); return Number.isFinite(t) ? t : 0; }
          const n = Number(v);
          return Number.isFinite(n) ? n : 0;
        };
        const seen = new Set<string>();
        const merged: any[] = [];
        const push = (item: any) => {
          const id = String(item?.id || '');
          if (!id || seen.has(id)) { return; }
          seen.add(id);
          merged.push(item);
        };
        if (field) {
          longList.concat(shortList).map((item, index) => ({item, index}))
            .sort((a, b) => (desc ? valueOf(b.item) - valueOf(a.item) : valueOf(a.item) - valueOf(b.item)) || a.index - b.index)
            .forEach(({item}) => push(item));
        } else {
          for (let i = 0; i < Math.max(longList.length, shortList.length); i++) {
            if (i < longList.length) { push(longList[i]); }
            if (i < shortList.length) { push(shortList[i]); }
          }
        }
        const unapplied = new Set<string>(((long && long.unappliedConditions) || []).filter((key: string) => key !== 'selectContentType'));
        if (!short) { unapplied.add('selectContentType'); }
        return Object.assign({}, long, {
          count: Number(long?.count || 0) + Number(short?.count || 0),
          list: merged.slice(0, limit),
          engine: short ? 'both' : long?.engine,
          unappliedConditions: Array.from(unapplied)
        });
      }

      /**
       * Task 074: 投稿者の動画だけから検索する。
       *  1. nvapi /v3/users/{userId}/videos でその投稿者の公開動画一覧を取得（最大5000件、並行取得）
       *  2. スナップショット検索に「動画IDの一覧（100件ずつ）＋検索語」を渡し、語に一致する動画IDだけを得る
       *     （filters[contentId][n] は今も使える。-除外やORもスナップショット側で解釈される）
       *  3. 1の一覧から一致した動画だけを残し、期間・長さで絞り込み、並び順を揃える
       * 注意: スナップショットは約1日1回の更新のため、投稿から1日以内の動画はタグ・語が一致しても出ない。
       *       チャンネル動画は投稿動画一覧のAPIが無いため未対応。ジャンルの絞り込みは反映しない。
       */
      static async searchByOwner(word: string, params: VideoSearchParams = {},
        maxLimit: number | string = 300, isCurrent?: () => boolean): Promise<OwnerSearchResult> {
        ensureCurrent(isCurrent);
        if (params.channelId && !params.userId) {
          throw Object.assign(new Error('チャンネル動画では「投稿者の動画のみ」を使えません'), {status: 'fail'});
        }
        const userId = String(params.userId).replace(/[^0-9]/g, '');
        if (!userId) {
          throw Object.assign(new Error('投稿者IDが不明です'), {status: 'fail'});
        }
        const limit = Math.min(Math.max(1, parseInt(maxLimit as string, 10) || 300), 5000);
        const headers = {'X-Frontend-Id': '6', 'X-Frontend-Version': '0'};
        const net: NetUtilFetcher = (typeof netUtil !== 'undefined') ? netUtil : {fetch: (u, o) => fetch(u, o as RequestInit)};
        const missingOwnerPages: number[] = [];
        const fetchUserPage = async (page: number) => {

          ensureCurrent(isCurrent);
          const url = `https://nvapi.nicovideo.jp/v3/users/${userId}/videos?sortKey=registeredAt&sortOrder=desc&pageSize=100&page=${page}`;
          return readSearchPage('owner-videos', url, () => net.fetch(url, {credentials: 'include', headers,
            ...(typeof RequestDiagnostics !== 'undefined' ? {diagnosticActive: () => false} : {})}), (json, res, mark) => {
            const data = json?.data as OwnerVideosPage | undefined;
            if (res.status >= 300 || json?.meta?.status !== 200) {
              throw new Error(`投稿動画一覧の取得に失敗 (${res.status >= 300 ? res.status : json?.meta?.status ?? res.status})`);
            }
            if (!Array.isArray(data?.items)) {
              mark('data.items');
              throw new Error('投稿動画一覧の形式を読み取れません');
            }
            if ((page === 1 || data.totalCount != null) &&
                (!Number.isSafeInteger(data.totalCount) || (data.totalCount as number) < 0)) {
              mark('data.totalCount');
              throw new Error('投稿動画一覧の形式を読み取れません');
            }
            let damaged = false;
            const videos = data.items.map(row => row?.essential).filter((video): video is NvapiSearchItem => {
              if (video === null) { return false; }
              if (typeof video?.id === 'string' && video.id.trim()) { return true; }
              damaged = true;
              return false;
            });
            if (damaged) {
              mark('data.items.essential');
              if (!videos.length) { throw new Error('投稿動画一覧の形式を読み取れません'); }
              missingOwnerPages.push(page);
            }
            return {totalCount: data.totalCount, videos};
          }, isCurrent);
        };
        // 1. 投稿動画一覧（1ページ目で総数を知り、残りは4ページずつ並行取得）
        const first = await fetchUserPage(1);
        const total = Math.min(first.totalCount || 0, 5000);
        let videos = first.videos;
        const lastPage = Math.ceil(total / 100);
        for (let pg = 2; pg <= lastPage; pg += 4) {
          ensureCurrent(isCurrent);
          const chunk: number[] = [];
          for (let k = pg; k < pg + 4 && k <= lastPage; k++) { chunk.push(k); }
          // Retry only failed idempotent GET pages once. Keep successful siblings
          // even if the retry fails, and report the missing page explicitly.
          const pages = await Promise.all(chunk.map(k =>
            fetchUserPage(k).catch(() => fetchUserPage(k).catch(() => {
              missingOwnerPages.push(k);
              return null;
            }))));
          ensureCurrent(isCurrent);
          for (const data of pages) {
            // A failed page must not discard successful later siblings in this batch.
            if (!data) { continue; }
            videos = videos.concat(data.videos);
          }
        }
        // 2. スナップショットで検索語に一致する動画IDを調べる（100件ずつ）
        initializeCrossDomainGate();
        const targets = params.searchType === 'tag' ? 'tagsExact' : 'title,description,tags';
        const matched = new Set<unknown>();
        const ids = videos.map(v => v.id);
        for (let i = 0; i < ids.length; i += 100) {
          ensureCurrent(isCurrent);
          const batch = ids.slice(i, i + 100);
          const q = [
            `q=${encodeURIComponent(word)}`,
            `targets=${targets}`,
            'fields=contentId',
            '_sort=-startTime',
            '_offset=0',
            `_limit=${batch.length}`,
            '_context=ZenzaWatch'
          ];
          batch.forEach((id, n) => q.push(`filters[contentId][${n}]=${encodeURIComponent(id)}`));
          const url = API_BASE_URL + '?' + q.join('&');
          await readSearchPage('owner-videos', url, () => gate.fetch(url), (json, res, mark) => {
            const rows = res.status >= 300 || json?.meta?.status !== 200 ? null :
              NicoSearchApiV2Loader.snapshotRows(json.data, mark);
            if (!rows) { throw Object.assign(new Error('スナップショット検索に失敗しました'), {status: 'fail'}); }
            for (const item of rows) { matched.add(item.contentId); }
          }, isCurrent, true);
        }
        // 3. Apply owner-only conditions locally. Never report unsupported inputs as applied.
        const unapplied: string[] = [];
        const warn = (key: string): void => {
          if (!unapplied.includes(key)) { unapplied.push(key); }
        };
        const has = (value: unknown): boolean => value !== undefined && value !== null && value !== '';
        const parseDate = (value: unknown, endOfDay = false): number | null => {
          if (typeof value === 'number') { return Number.isFinite(value) ? value : null; }
          if (typeof value !== 'string' || !value.trim()) { return null; }
          const raw = value.trim();
          const dayOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
          if (dayOnly) {
            const [year, month, day] = raw.split('-').map(Number);
            if (new Date(Date.UTC(year as number, (month as number) - 1, day)).toISOString().slice(0, 10) !== raw) {
              return null;
            }
          }
          // Date-only search conditions are inclusive JST calendar dates.
          const timestamp = Date.parse(dayOnly ?
            raw + (endOfDay ? 'T23:59:59.999+09:00' : 'T00:00:00+09:00') : raw);
          return Number.isFinite(timestamp) ? timestamp : null;
        };
        const now = (typeof params._now === 'number' && Number.isFinite(params._now)) ?
          params._now : Date.now();
        const fRange = Number(params.f_range);
        const rangeMs = ({4: 3600e3, 1: 86400e3, 2: 7 * 86400e3,
          3: 31 * 86400e3, 5: 365 * 86400e3} as Record<number, number>)[fRange];
        let minTime: number | null = null;
        let maxTime: number | null = null;
        if (has(params.f_range)) {
          if (rangeMs) { minTime = now - rangeMs; } else { warn('f_range'); }
        }
        const applyDate = (raw: unknown, key: string, upper: boolean): void => {
          if (!has(raw)) { return; }
          const value = parseDate(raw, upper);
          if (value === null) { warn(key); return; }
          if (upper) { maxTime = value; } else { minTime = value; }
        };
        applyDate(params.start, 'start', false);
        applyDate(params.end, 'end', true);
        applyDate(params.dateFrom, 'dateFrom', false);
        applyDate(params.dateTo, 'dateTo', true);
        const applyUnix = (raw: unknown, key: string, upper: boolean): void => {
          if (!has(raw)) { return; }
          const seconds = Number(raw);
          if (!Number.isFinite(seconds) || seconds < 0) { warn(key); return; }
          if (upper) { maxTime = seconds * 1000; } else { minTime = seconds * 1000; }
        };
        applyUnix(params.utimeFrom, 'utimeFrom', false);
        applyUnix(params.utimeTo, 'utimeTo', true);
        const lRange = Number(params.l_range);
        if (has(params.l_range) && lRange !== 1 && lRange !== 2) { warn('l_range'); }
        const commentMinimum = has(params.commentCount) ? Number(params.commentCount) : null;
        const filterComments = commentMinimum !== null && Number.isSafeInteger(commentMinimum) &&
          (commentMinimum as number) >= 0;
        if (commentMinimum !== null && !filterComments) { warn('commentCount'); }
        let list = videos.filter(v => matched.has(v.id)).filter(v => {
          const sec = v.duration || 0;
          if (lRange === 1 && sec > 300) { return false; }
          if (lRange === 2 && sec < 1200) { return false; }
          if (minTime !== null || maxTime !== null) {
            const timestamp = Date.parse(v.registeredAt || '');
            if (!Number.isFinite(timestamp)) { return false; }
            if (minTime !== null && timestamp < minTime) { return false; }
            if (maxTime !== null && timestamp > maxTime) { return false; }
          }
          if (filterComments) {
            const comments = Number(v.count?.comment);
            if (!Number.isSafeInteger(comments) || comments < (commentMinimum as number)) { return false; }
          }
          return true;
        });
        const count = (v: NvapiSearchItem): NonNullable<NvapiSearchItem['count']> => v.count || {};
        const SORT: {f: (v: NvapiSearchItem) => number; [key: string]: (v: NvapiSearchItem) => number} = {
          f: v => new Date(v.registeredAt || 0).getTime(),
          v: v => Number(count(v).view) || 0,
          r: v => Number(count(v).comment) || 0,
          m: v => Number(count(v).mylist) || 0,
          likeCount: v => Number(count(v).like) || 0,
          l: v => v.duration || 0
        };
        const sortAliases: Record<string, string> = {
          registeredAt: 'f', viewCount: 'v', commentCount: 'r',
          mylistCount: 'm', duration: 'l'
        };
        const sortName = String(params.sort || 'f');
        const sortKey = sortAliases[sortName] || sortName;
        if (has(params.sort) && !SORT[sortKey]) { warn('sort'); }
        const key = SORT[sortKey] || SORT.f;
        if (has(params.order) && !['a', 'asc', 'd', 'desc'].includes(String(params.order))) {
          warn('order');
        }
        const dir = (params.order === 'a' || params.order === 'asc') ? 1 : -1;
        list.sort((a, b) => (key(a) - key(b)) * dir);
        if (has(params.channelId)) { warn('channelId'); }
        if (has(params.genre) && params.genre !== 'all') { warn('genre'); }
        if (has(params.selectContentType)) { warn('selectContentType'); }
        if (has(params.channelVideoListingStatus)) { warn('channelVideoListingStatus'); }
        if (has(params.kind) && !['any', 'all'].includes(String(params.kind))) { warn('kind'); }
        // The official search UI's page=N starts at (N-1)*32, not at item N.
        const page = has(params.page) ? Number(params.page) : 1;
        const validPage = Number.isSafeInteger(page) && page >= 1 && page <= 157;
        if (!validPage) { warn('page'); }
        const startOffset = validPage ? (page - 1) * 32 : 0;
        ensureCurrent(isCurrent);
        const nvapi = NicoSearchApiV2Loader.nvapi;
        const result = list.slice(startOffset, startOffset + limit).map(v => nvapi.toLegacyItem(v));
        window.console.info('%c投稿者の動画から検索: "%s" 投稿動画%d件中 %d件一致', 'background: lightgreen;', word, videos.length, list.length);
        const response: OwnerSearchResult = {status: 'ok', count: list.length, list: result, engine: 'owner', word, params};
        if (unapplied.length) { response.unappliedConditions = unapplied; }
        if (missingOwnerPages.length) {
          response.isPartial = true;
          response.missingOwnerPages = missingOwnerPages.sort((a, b) => a - b);
        }
        return response;
      }

      static async searchMoreBySnapshot(word: string | VideoSearchParams, params?: VideoSearchParams | null,
        maxLimit: number | string = 300, isCurrent?: () => boolean): Promise<SnapshotSearchResult> {
        ensureCurrent(isCurrent);

        const ONCE_LIMIT = 100; // 一回で取れる件数
        const PER_PAGE = 25; // 検索ページで1ページあたりに表示される件数
        const MAX_PAGE = 64; // 25 * 64 = 1600
        // Task 073: search.limit を増やせるようにしたが、スナップショット検索は
        // 1回ごとに待ち時間が伸びる（300ms × 回数）ため、従来通り1600件で打ち切る。
        maxLimit = Math.min(Math.max(1, parseInt(maxLimit as string, 10) || 300), PER_PAGE * MAX_PAGE);
        // Task644 (VS-PARAMS-MUTATE-003): 下のページ送りで page を書き換えるため、
        // 呼び出し元の検索条件オブジェクトではなく複製を使う。
        params = Object.assign({}, params || {});

        const result = await NicoSearchApiV2Loader.searchBySnapshot(word, params, isCurrent);
        ensureCurrent(isCurrent);

        const currentPage = params.page ? parseInt(params.page as string, 10) : 1;
        const currentOffset = (currentPage - 1) * PER_PAGE;

        if (result.count <= ONCE_LIMIT || maxLimit <= ONCE_LIMIT) {
          result.list = result.list.slice(0, maxLimit);
          return result;
        }

        const searchCount = Math.min(
          Math.ceil((result.count - currentOffset) / PER_PAGE) - 1,
          Math.ceil((maxLimit - ONCE_LIMIT) / ONCE_LIMIT)
        );

        //// TODO: 途中で失敗したらそこまででもいいので返す？
        for (let i = 1; i <= searchCount; i++) {
          ensureCurrent(isCurrent);
          await sleep(300 * i);
          ensureCurrent(isCurrent);
          let page = currentPage + i * (ONCE_LIMIT / PER_PAGE);
          console.log('searchNext: "%s"', word, page, params);
          let res = await NicoSearchApiV2Loader.searchBySnapshot(word, Object.assign(params, {page}), isCurrent);
          ensureCurrent(isCurrent);
          if (res && res.list && res.list.length) {
            result.list = result.list.concat(res.list);
          } else {
            break;
          }
        }
        result.list = result.list.slice(0, maxLimit);
        return Object.assign(result, {word, params});
      }

      static _jsonParse(result: string, onInvalid?: () => void): unknown {
        try {
          return JSON.parse(result);
        } catch (e) {
          onInvalid?.();
          window.console.error('JSON parse error', e);
          return null;
        }
      }

      static snapshotRows(value: unknown, mark?: (field: string) => void): SnapshotItem[] | null {
        if (!Array.isArray(value)) { mark?.('data'); return null; }
        if (value.some(row => typeof row?.contentId !== 'string' || !row.contentId.trim())) {
          mark?.('data.contentId');
          return null;
        }
        return value as SnapshotItem[];
      }

      static parseResult(jsonText: string): number | SnapshotSearchResult {
        return this.parseSnapshotData(this._jsonParse(jsonText) as NvapiEnvelope | null);
      }

      static parseSnapshotData(json: NvapiEnvelope | null, mark?: (field: string) => void): number | SnapshotSearchResult {
        const data = json as SnapshotResponse | null;
        const status = data?.meta?.status;
        if (status !== 200 || !data) { return typeof status === 'number' ? status : 0; }
        if (!Number.isSafeInteger(data.meta.totalCount) || data.meta.totalCount < 0) {
          mark?.('meta.totalCount');
          return 0;
        }
        const rows = this.snapshotRows(data.data, mark);
        if (!rows) { return 0; }
        const result: SnapshotSearchResult = {status: 'ok', count: data.meta.totalCount, list: []};
        const midThumbnailThreshold = 23608629; // .Mのついた最小ID?
        rows.forEach(item => {
          let description = typeof item.description === 'string' ? item.description.replace(/<.*?>/g, '') : '';
          // Task903 (ISSUE27-MISSING-URL-001, public parity): a snapshot item without
          // thumbnailUrl threw here and failed the whole search page.
          const thumbnailUrl = typeof item.thumbnailUrl === 'string' ? item.thumbnailUrl : '';
          if (thumbnailUrl.indexOf('.M') >= 0) {
            // Task644 (VS-SNAPSHOT-THUMB-002): 以前は存在しない item.thumbnail_url を読んで
            // TypeError になり、検索全体が失敗していた。末尾の .M を外して中サイズの印を付ける
            // （NicoQuery.fromFlapiMylistItem が is_middle_thumbnail の時に .M を付け直す）。
            item.thumbnailUrl = thumbnailUrl.replace(/\.M$/, '');
            item.is_middle_thumbnail = true;
          } else if (typeof item.contentId === 'string' &&
            item.contentId.indexOf('sm') === 0) {
            let _id = parseInt(item.contentId.substring(2), 10);
            if (_id >= midThumbnailThreshold) {
              item.is_middle_thumbnail = true;
            }
          }
          const dt = textUtil.dateToString(new Date(item.startTime));

          result.list.push({
            id: item.contentId,
            type: 0, // 0 = VIDEO,
            length: item.lengthSeconds ?
              Math.floor(item.lengthSeconds / 60) + ':' +
              (item.lengthSeconds % 60 + 100).toString().substring(1) : '',
            like_counter: item.likeCounter,
            mylist_counter: item.mylistCounter,
            view_counter: item.viewCounter,
            num_res: item.commentCounter,
            first_retrieve: dt,
            create_time: dt,
            thumbnail_url: item.thumbnailUrl,
            title: item.title,
            description_short: description.substring(0, 150),
            description_full: description,
            length_seconds: item.lengthSeconds,
            //last_res_body:     item.lastResBody,
            is_middle_thumbnail: item.is_middle_thumbnail
          });
        });
        return result;
      }
    }

    NicoSearchApiV2Loader.nvapi = NicoSearchNvapi;
    return {NicoSearchApiV2Query, NicoSearchApiV2Loader};
  })();

/**
 * videoSearch.sort の保存値（例: "playlist" / "f" / "l,a"）を解釈する。
 *
 * 検索パネル(VideoInfoPanel.jsのVideoSearchForm)の<select name="sort">は、
 * 選んだ項目の値をそのまま「フィールド」または「フィールド,方向」という
 * 1本の文字列としてvideoSearch.sortへ保存する（方向省略時は各フィールドの
 * 既定方向＝降順'd'を意味する。例:"l"=長い順(降順)、"l,a"=短い順(昇順)）。
 *
 * タグ検索(TagListView.jsの▶ボタン)も同じvideoSearch.sortを読むが、以前は
 * こことは別に「フィールド」と「方向('desc'/'asc'という単語）」を別々の
 * キー(videoSearch.sort/videoSearch.order)として独自に解釈しようとしていた。
 * その結果、(1) 検索パネル側でこの値を変更すると、次にタグをクリックした
 * 時に"l,a"のような値がSORTテーブルの照合に失敗してlastCommentTime（コメント
 * 日時順）へ無言でフォールバックし、(2) 独自に読んでいたvideoSearch.orderは
 * 実際のUIのどこからも更新されない上に'desc'/'asc'という単語自体が
 * NicoSearchApiV2Queryの期待する単一文字'd'/'a'と一致せず常に昇順に固定される、
 * という2つの不具合が起きていた（タグ検索は動くが並び順がところどころ
 * 意図と違う、という症状の原因）。
 *
 * 解釈を1箇所にまとめ、検索パネル・タグ検索の両方がここを通すことで
 * 表記のずれを無くす。
 *
 * 【Task 058で判明した不具合の注意】この関数の定義は、必ずファイル末尾の
 * 区切りコメント（BEGIN/ENDマーカー）より前の範囲内に置くこと。build.js の
 * requireFile() はそのBEGIN/ENDマーカーの範囲だけを他ファイルへinlineするため、
 * マーカーより後に置くとビルド後のスクリプトには一切含まれず、
 * "parseVideoSearchSortValue is not defined" という実行時エラーになる
 * （Task 056で実際にこの位置に置いてしまい、タグ検索が丸ごと壊れた）。
 * TypeScript化後(Task643)は生成器がBEGIN/ENDの範囲を自動で作る。
 */
const parseVideoSearchSortValue = (raw: string | null | undefined): SortValue => {
  const parts = (raw || '').split(',');
  const isPlaylistSort = parts[0] === 'playlist';
  return {
    sort: isPlaylistSort ? 'f' : (parts[0] || 'f'),
    order: parts[1] || 'd',
    playlistSort: isPlaylistSort
  };
};

export {
  NicoSearchApiV2Query,
  NicoSearchApiV2Loader,
  parseVideoSearchSortValue
};
