declare const RequestDiagnostics: typeof import('./RequestDiagnostics').RequestDiagnostics;
/**
 * Canonical TypeScript source for packages/lib/src/nico/VideoInfoLoader.js (Task649).
 * Loads the official watch page's server-response metadata first (Task904),
 * falling back to legacy responseType=json when needed. Adapts watch v4 at the
 * boundary (schema check, lazy owner/series, comment/media/payment normalization),
 * converts to the legacy player contract, supplements missing owners and handles
 * paid/linked channel videos and retries.
 */
import type {NetFetchOptions} from './NicoApiTypes';

declare const netUtil: {fetch(url: string, options: NetFetchOptions): Promise<Response>};
declare const nicoUtil: {hasLargeThumbnail(videoId: string): boolean};
declare const emitter: {emitAsync(...args: unknown[]): unknown};
declare const debug: Record<string, unknown>;
declare const Config: {getValue(key: string): unknown};
declare class CacheStorage {
  constructor(storage: Storage);
  setItem(key: string, data: unknown, expireTime?: number): unknown;
}
declare const CommentPostTarget: typeof import('./CommentPostTarget').CommentPostTarget;
declare const NicoSearchApiV2Loader: {lookupOwnerIds(ids: string[]): Promise<Map<string, {userId: unknown}>>};

/**
 * The raw watch JSON is only partly validated (validWatchV4Structure); the legacy
 * conversion reads many optional nested fields. This alias is the only `any`.
 */
type Loose = Record<string, any>;

export interface LoadOptions {
  /** Set to true internally when falling back to economy (flv). */
  economy?: boolean;
  /** Optional cancellation supplied by a caller; playback Dialog currently does not wire it. */
  signal?: AbortSignal;
  onWatchPage?: () => void;
  /**
   * Task1192: called once the watch page alone is enough to play (before the optional owner/series
   * reads). The data is the ordinary result except that the owner is the one embedded in the page.
   */
  onPlayable?: (data: Loose) => void;
  [key: string]: unknown;
}
export interface WatchLoadError {
  watchId?: string;
  reason?: string;
  message?: string;
  type?: string;
  errorCode?: string | null;
  info?: unknown;
  [key: string]: unknown;
}
export interface VideoInfoLoaderClient {
  loadStoryboardInfo(watchId:string,options:LoadOptions):Promise<Loose>;
  /** Passive, cancellable metadata read; does not touch active watch ownership or publish events. */
  prefetch(watchId:string,options:LoadOptions):Promise<Loose>;
  adoptPrefetched(watchId: string, data: Loose, options: LoadOptions): Promise<Loose>;
  beginFirstOpenPageRead(watchId: string, launchOptions: {economy?: boolean}, onWatchPage?: () => void): () => void;
  /** Resolves the legacy `html5watchApi` data; rejects with a WatchLoadError. */
  load(watchId: string, options: LoadOptions, launchOptions?: object): Promise<Loose>;
}

const VideoInfoLoader: VideoInfoLoaderClient = (function () {
  // Release data left by older builds; full watch responses contain credentials.
  debug.watchApiData = undefined;
  const cacheStorage = new CacheStorage(sessionStorage);
  // Anonymous load generation: suppress only late module-level event publication.
  // Dialog owns its own requestId and remains the final UI gate.
  let anonymousWatchLoadSerial = 0;
  // Caller opt-in only. Do not abort requests without a supplied signal.
  // Use a fixed, non-identifying error; never expose an AbortSignal.reason.
  const isCancelled = (options: LoadOptions): boolean => options.signal?.aborted === true;
  const cancelledError = () => ({reason: 'cancelled', message: 'Video info request cancelled'});
  const requireActive = (options: LoadOptions): void => {
    if (isCancelled(options)) { throw cancelledError(); }
  };

  // NICOCOMPAT-04 / Task455: validate only the structural fields that the
  // existing V4-to-legacy conversion must dereference. A missing optional
  // comment/media/owner section is not itself a schema failure.
  /**
   * Task1036: 形式が想定と違うとき、最初に食い違った項目の場所を返す（問題なければ null）。
   * ニコニコの仕様変更で壊れたとき、通知履歴に「どの項目が読めなかったか」を出すため。値は返さない。
   */
  const record = (value: unknown): boolean => value !== null && typeof value === 'object' && !Array.isArray(value);
  const missingWatchV4Field = (data: Loose): string | null => {
    const checks: [string, () => boolean][] = [
      ['data', () => record(data)],
      ['data.client', () => record(data.client)],
      ['data.client.watchId', () => typeof data.client.watchId === 'string' && !!data.client.watchId],
      ['data.client.watchTrackId', () => data.client.watchTrackId === undefined || typeof data.client.watchTrackId === 'string'],
      ['data.video', () => record(data.video)],
      ['data.video.id', () => typeof data.video.id === 'string' && !!data.video.id],
      ['data.video.title', () => typeof data.video.title === 'string'],
      ['data.video.duration', () => typeof data.video.duration === 'number' &&
        Number.isFinite(data.video.duration) && data.video.duration >= 0],
      ['data.video.count', () => record(data.video.count)],
      ['data.video.thumbnail', () => data.video.thumbnail == null || record(data.video.thumbnail)],
      ['data.player', () => record(data.player)],
      ['data.genre', () => record(data.genre)],
      ['data.tags', () => record(data.tags)],
      ['data.tags.items', () => Array.isArray(data.tags.items) && data.tags.items.every(record)]
    ];
    for (const [path, ok] of checks) {
      try { if (!ok()) { return path; } } catch (_) { return path; }
    }
    return null;
  };
  const validWatchV4Structure = (data: Loose): boolean => missingWatchV4Field(data) === null;

  // netUtil's fetch timeout ends when the headers arrive. Keep the same deadline
  // while consuming optional JSON so a stalled body cannot hold up playback.
  const readOptionalJson = async (response: Response, deadline: number, signal?: AbortSignal): Promise<Loose> => {
    if (!response.body) return response.json() as Promise<Loose>; // Already buffered gate/legacy adapter.
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timeout = () => controller.abort(Object.assign(new Error('timeout'), {name:'TimeoutError'}));
    const remaining = deadline - Date.now();
    if (signal?.aborted) abort();
    else if (remaining <= 0) timeout();
    else signal?.addEventListener('abort', abort, {once: true});
    const timer = setTimeout(timeout, Math.max(0, remaining));
    try {
      const stream = response.body.pipeThrough(new TransformStream(), {signal: controller.signal});
      return await new Response(stream).json() as Loose;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  };

  const fetchOptionalMetadata = async (
    operation: 'watch-lazy' | 'watch-owner' | 'linked-channel', watchId: string, url: string,
    options: NetFetchOptions, isCurrent: () => boolean, missingField: (body: Loose | null) => string | undefined
  ): Promise<Loose | null> => {
    const active = () => isCurrent() && !options.signal?.aborted;
    const ticket = typeof RequestDiagnostics === 'undefined' ? null :
      RequestDiagnostics.begin(operation, watchId, 'response', active, undefined, {url, method:options.method || 'GET'});
    const deadline = options.timeout ? Date.now() + options.timeout : undefined;
    let response: Response | undefined;
    try {
      response = await netUtil.fetch(url, ticket ? {...options, diagnosticActive: () => false} : options);
      if (operation === 'watch-owner' && !response?.ok) {
        ticket?.failure(RequestDiagnostics.readFailure(response, null));
        return null;
      }
      const body = deadline ? await readOptionalJson(response, deadline, options.signal || undefined) : await response.json();
      ticket?.decoded(response, body?.meta, missingField(body), operation === 'watch-lazy');
      return body;
    } catch (error) {
      ticket?.failure(RequestDiagnostics.readFailure(response, error));
      throw error;
    }
  };

  /** Pure conversion of a validated V4 payload. `lazy` is the optional owner/series response ({} when absent). */
  const adaptWatchV4 = (data: Loose, lazy: Loose): Loose => {
    // Task182 (F05): lazy owner first; otherwise keep the identity carried by the
    // initial V4 data, accepting only a channel ID (ch+digits) or a numeric user ID.
    const initialOwner = data.metadata?.jsonLd?.owner;
    const fallbackOwner = ((): Loose | null => {
      if (!initialOwner || typeof initialOwner !== 'object') { return null; }
      const id = String(initialOwner.id ?? '');
      const icon = typeof initialOwner.iconUrl === 'string' ? initialOwner.iconUrl : undefined;
      if (initialOwner.type === 'channel' && /^ch\d+$/.test(id)) {
        return {type: 'channel', id, name: initialOwner.name, thumbnail: {url: icon, smallUrl: icon}};
      }
      if (initialOwner.type === 'user' && /^\d+$/.test(id)) {
        return {type: 'user', id, nickname: initialOwner.name, icon: {url: icon}};
      }
      return null;
    })();
    const owner = lazy.owner?.type === 'channel' || lazy.owner?.type === 'user' ? lazy.owner : fallbackOwner;
    // Task183 (F07): a missing/partial comment structure must not break video parsing,
    // but it is recorded as an issue instead of being silently treated as normal.
    const comment: Loose = data.comment && typeof data.comment === 'object' ? data.comment : {};
    const commentIssues: string[] = [];
    if (!data.comment || typeof data.comment !== 'object') { commentIssues.push('comment'); }
    if (!Array.isArray(comment.threads)) { commentIssues.push('threads'); }
    if (!Array.isArray(comment.layers)) { commentIssues.push('layers'); }
    const media = data.media;
    return {
      ...data,
      channel: owner?.type === 'channel' ? {...owner, thumbnail: owner.thumbnail || {}} : null,
      owner: owner?.type === 'user' ? {...owner, iconUrl: owner.icon?.url} : null,
      series: lazy.series ?? null,
      // Task172 (F01): V4 has no content-tree flag. Keep it unknown (null) instead of
      // inventing false; an explicit boolean, if present, is preserved.
      external: {commons: {hasContentTree:
        typeof data.external?.commons?.hasContentTree === 'boolean' ? data.external.commons.hasContentTree : null}},
      tag: data.tags,
      video: {
        ...data.video,
        thumbnail: {
          ...data.video.thumbnail,
          url: data.video.thumbnail?.normal ?? data.video.thumbnail?.url,
          middleUrl: data.video.thumbnail?.middle ?? data.video.thumbnail?.middleUrl,
          largeUrl: data.video.thumbnail?.large ?? data.video.thumbnail?.largeUrl
        },
        viewer: {like: {isLiked: data.video.isLikedByViewer === true}}
      },
      comment: {
        ...comment, keys: {}, server: {url: comment.nvComment?.server},
        ng: {...comment.ng, channel: comment.ng?.channel || [], owner: comment.ng?.owner || []},
        threads: (Array.isArray(comment.threads) ? comment.threads : [])
          .map((thread: Loose) => ({...thread, isDefaultPostTarget: thread.isPostTarget === true})),
        layers: (Array.isArray(comment.layers) ? comment.layers : []).map((layer: Loose) => {
          if (!Array.isArray(layer?.components)) { commentIssues.push('components'); }
          return {...layer,
            threadIds: (Array.isArray(layer?.components) ? layer.components : [])
              .map(({threadId, fork}: Loose) => ({id: threadId, fork}))};
        }),
        metadataIssues: commentIssues
      },
      media: {delivery: null, domand: media?.accessRightKey && media.contents ? {
        ...media.contents, accessRightKey: media.accessRightKey,
        isStoryboardAvailable: media.isStoryboardAvailable
      } : null},
      payment: {video: {
        isAdmission: data.payment?.admission?.isEnabled === true,
        isPpv: data.payment?.ppv?.isEnabled === true,
        isPremium: data.payment?.premium?.isEnabled === true
      }}
    };
  };

  // Task153: adapt watch v4 at the boundary; keep the existing player contract.
  // Task1128: prefetch must not leave a watch-history entry. The official player asks the lazy API for
  // owner/series data with noSideEffect:true for playlist entries it has not played yet.
  const normalizeWatchV4 = async (response: Loose | undefined, requestedWatchId: string, signal?: AbortSignal,
    isCurrent: () => boolean = () => true, noSideEffect = false, onBase?: (base: Loose) => void): Promise<Loose | undefined> => {
    const data = response?.$watchV4?.data;
    if (!data || (response as Loose).errorCode) return response;
    if (data.errorCode) return data;
    if (!validWatchV4Structure(data)) {
      // Never retain raw responses, URLs or key material in diagnostics.
      return {errorCode: 'WATCH_SCHEMA', reasonCode: 'MALFORMED_WATCH_V4', missing: missingWatchV4Field(data) || 'unknown'};
    }

    // Task1192: the page already holds everything playback needs; hand it over before the optional read.
    onBase?.(adaptWatchV4(data, {}));

    // Lazy keys are bound to the requested ID (including numeric channel IDs).
    // Optional owner/series metadata must not make otherwise playable media fail.
    let lazy: Loose = {};
    if (data.lazy?.authKey && typeof data.client.watchTrackId === 'string' &&
        !!data.client.watchTrackId) {
      try {
        const timeout = 5000;
        const result = await fetchOptionalMetadata('watch-lazy', requestedWatchId,
          `https://nvapi.nicovideo.jp/v4/watch/lazy/${encodeURIComponent(requestedWatchId)}`, {
            method: 'POST', credentials: 'include', timeout, ...(signal ? {signal} : {}),
            headers: {
              'Content-Type': 'application/json', 'X-Frontend-Id': '6',
              'X-Frontend-Version': '0', 'X-Request-With': 'https://www.nicovideo.jp'
            },
            body: JSON.stringify({actionTrackId: data.client.watchTrackId, keyToken: data.lazy.authKey,
              ...(noSideEffect ? {noSideEffect: true} : {})})
          }, isCurrent, body => record(body?.data) ? undefined : 'data');
        if (result?.meta?.status === 200) lazy = result.data || {};
      } catch (_) {
        window.console.warn('watch v4 optional metadata unavailable');
      }
    }
    return adaptWatchV4(data, lazy);
  };

  const recordWatchSideEffect = (watchId: string): void => {
    fetchWatchResponse(watchId, {}, () => false)
      .then(page => normalizeWatchV4(page?.data?.response, watchId, undefined, () => false))
      .catch(() => window.console.warn('watch history side effect unavailable'));
  };

  /** Task1192: report playable page data early. An optional step: a failure leaves the ordinary read alone. */
  const reportPlayable = (base: Loose, watchId: string, isCurrent: () => boolean, onPlayable: (data: Loose) => void): void => {
    parseWatchApiData({data: {response: base}}, watchId, false, isCurrent).then(data => {
      if (data && !data.reject && data.isPlayable && isCurrent()) { onPlayable(data); }
    }).catch(() => window.console.warn('early playback data unavailable'));
  };

  const parseWatchApiData = async function (json: Loose | null | undefined, requestedWatchId: string, publishCsrf = true,
    isCurrent: () => boolean = () => true, signal?: AbortSignal, noSideEffect = false,
    onPlayable?: (data: Loose) => void): Promise<Loose | null> {
    const response = await normalizeWatchV4(json?.data?.response, requestedWatchId, signal, isCurrent, noSideEffect,
      onPlayable && (base => reportPlayable(base, requestedWatchId, isCurrent, onPlayable)));
    if (!response) {
      return null;
    }

    // Task 091: 削除済み・不存在などの watch API エラー応答は、通常動画の
    // client/comment/media 等を持たない。通常動画として分割代入すると、本来の
    // errorCode を読む前に TypeError になり、連続再生の「次へ」判定にも届かない。
    if (response.errorCode || !response.client) {
      const statusCode = response.statusCode || null;
      const errorCode = response.errorCode || null;
      const reasonCode = response.reasonCode || null;
      const isNotFound = errorCode === 'NOT_FOUND';
      const isForbidden = errorCode === 'FORBIDDEN';
      let message = response.deletedMessage || '';
      if (!message) {
        if (reasonCode === 'ADMINISTRATOR_DELETE_VIDEO') {
          message = 'この動画は削除されています';
        } else if (isNotFound) {
          message = '動画が見つかりません';
        } else if (isForbidden) {
          message = 'この動画は視聴できません';
        } else {
          message = '動画情報の取得に失敗しました';
        }
      }
      return {
        reject: true,
        reason: isNotFound ? 'not found' : (isForbidden ? 'forbidden' : 'watch api'),
        message,
        statusCode,
        errorCode,
        reasonCode,
        ...(typeof response.missing === 'string' ? {missing: response.missing} : {})
      };
    }

    const _data = response;
    // Fields read from the normalized response. Nullable: channel, community, owner,
    // media.delivery (dmcInfo), media.domand, player.initialPlayback, video.viewer, viewer.
    // genre.label is shown in the header (Task 074). Unused fields of the watch response
    // (ads, ranking, waku, video.rating ...) are deliberately not listed here: comments
    // inside the pattern were folded by tsc into trailing-whitespace lines (Task650).
    const {
      channel,
      client: {
        watchId,
        watchTrackId,
      },
      comment: {
        keys: {
          userKey,
        },
        layers,
        ng: {
          channel: channelNg,
          owner: ownerNg,
        },
        nvComment,
        server: {
          url: commentServer,
        },
        threads,
      },
      community,
      external: {
        commons: {
          hasContentTree,
        },
      },
      genre: {
        key: genreKey,
        label: genreLabel,
      },
      media: {
        delivery: dmcInfo,
        domand: domandInfo,
      },
      owner,
      payment: {
        video: {
          isAdmission: isMemberFree,
          isPpv: isNeedPayment,
          isPremium: isPremiumFree,
        },
      },
      player: {
        initialPlayback,
      },
      series,
      tag: {
        edit: tagEdit,
        items: tags,
      },
      video: {
        count: {
          comment: commentCount,
          like: likeCount,
          mylist: mylistCount,
          view: viewCount,
        },
        description,
        duration,
        id: videoId,
        registeredAt,
        thumbnail: {
          largeUrl: thumbnailUrl,
          url: thumbnail,
          player: largeThumbnail,
        },
        title,
        viewer: videoStatusForViewer,
      },
      viewer,
    } = _data;

    const hasLargeThumbnail = nicoUtil.hasLargeThumbnail(videoId);
    const csrfToken = null;
    const watchAuthKey = null;
    threads.forEach((thread: Loose) => {
      thread.layer = layers.find(({threadIds}: Loose) => {
        return threadIds.some(({id, fork}: Loose) => id === thread.id && fork === thread.fork);
      });
    });
    const resumeInfo = (() => {
      const {
        type = '',
        positionSec = null,
      } = { ...initialPlayback } as Loose;
      return {
        initialPlaybackType: type,
        initialPlaybackPosition: positionSec ?? 0,
      };
    })();
    const isLiked = videoStatusForViewer?.like.isLiked ?? false;
    const viewerInfo = (() => {
      const {
        id = 0,
        isPremium = false,
      } = { ...viewer } as Loose;
      return { id, isPremium };
    })();
    // Task183 (F07): no post target -> comments can still be read, but posting is
    // disabled explicitly; never fall back to an arbitrary thread such as threads[0].
    const commentMetadataIssues = Array.isArray(_data.comment?.metadataIssues) ? _data.comment.metadataIssues : [];
    const postTarget = CommentPostTarget.select(threads, commentMetadataIssues) as Loose;
    const {defaultThread, threadId, canPost, postUnavailableReason, optionalThreads} = postTarget;
    const msgInfo = {
      server: commentServer,
      threadId,
      canPost,
      postUnavailableReason,
      commentMetadataIssues,
      duration,
      videoId,
      nvComment,
      userId: viewerInfo.id,
      isNeedKey: threads.findIndex((t: Loose) => t.isThreadkeyRequired) >= 0, // (isChannel || isCommunity)
      optionalThreadId: '',
      defaultThread,
      optionalThreads,
      threads,
      userKey,
      hasOwnerThread: threads.find((t: Loose) => t.isOwnerThread),
      when: null,
      frontendId: 6,
      frontendVersion: 0
    };

    const isDmc = dmcInfo?.movie.session != null;
    const isDomand = domandInfo != null;
    const isPlayable = isDmc || isDomand;

    cacheStorage.setItem('csrfToken', csrfToken, 30 * 60 * 1000);

    const playlist = {playlist: []};

    const tagList = tags.map((tag: Loose) => {
      const {
        isLocked,
        isNicodicArticleExists,
        name,
      } = tag;
      return {
        _data: tag,
        isLocked,
        isNicodicArticleExists,
        name,
      }
    });

    let channelInfo, channelId, uploaderInfo: Loose | null = null;
    if (channel) {
      const {
        id,
        name,
        thumbnail: {
          smallUrl,
          url,
        },
      } = { ...channel } as Loose;
      channelInfo = {
        iconUrl: smallUrl ?? url ?? undefined,
        id,
        linkId: id,
        name,
      };
      channelId = id;
    }
    if (owner) {
      const {
        iconUrl,
        id,
        nickname,
      } = { ...owner } as Loose;
      uploaderInfo = {
        iconUrl,
        id,
        linkId: `user/${id}`,
        name: nickname,
      };
    }

    const watchApiData = {
      videoDetail: {
        v: watchId,
        id: videoId,
        title,
        // title_original: data.video.originalTitle,
        description,
        // description_original: data.video.originalDescription,
        postedAt: registeredAt,
        thumbnail,
        largeThumbnail,
        length: duration,

        commons_tree_exists: hasContentTree,

        // width: data.video.width, // dmcInfo?.movie.videos[0].metadata.resolution.width
        // height: data.video.height, // dmcInfo?.movie.videos[0].metadata.resolution.height

        isChannel: channel && channel.id,
        isMymemory: false,
        communityId: community?.id ?? null,
        isLiked,
        channelId,

        commentCount,
        likeCount,
        mylistCount,
        viewCount,

        tagList,
        tagEdit,
      },
      viewerInfo,
      channelInfo,
      uploaderInfo,
      clientTrackId: watchTrackId,
    };

    const ngFilters = Array.prototype.concat(channelNg, ownerNg);

    const result = {
      _format: 'html5watchApi',
      _data,
      watchApiData,
      domandInfo,
      dmcInfo,
      msgInfo,
      playlist,
      isPlayable,
      isDomand,
      isDmc,
      thumbnailUrl,
      csrfToken,
      watchAuthKey,
      series,
      genreKey,
      genreLabel,
      ngFilters,

      isMemberFree,
      isNeedPayment,
      isPremiumFree,
      linkedChannelVideo: null,
      resumeInfo,
    };

    if (publishCsrf) emitter.emitAsync('csrfTokenUpdate', csrfToken);
    return result;
  };


  const loadLinkedChannelVideoInfo = (originalData: Loose, isCurrent: () => boolean = () => true): Promise<Loose> => {
    const linkedChannelVideo = originalData.linkedChannelVideo;
    const originalVideoId = originalData.watchApiData.videoDetail.id;
    const videoId = linkedChannelVideo.linkedVideoId;

    if (originalVideoId === videoId) {
      originalData.linkedChannelVideo = null;
      // Task650: never reject without a reason (callers read err.reason).
      return Promise.reject({reason: 'not supported', message: 'この動画はZenzaWatchで再生できません'});
    }

    window.console.info('%cloadLinkedChannelVideoInfo', 'background: cyan');
    return new Promise(r => {
      setTimeout(r, 1000);
    }).then(() => fetchWatchResponse(videoId, {}, isCurrent))
      .then(async json => {
        const data = await parseWatchApiData(json, videoId, true, isCurrent) as Loose;
        //window.console.info('linkedChannelData', data);
        originalData.dmcInfo = data.dmcInfo;
        originalData.domandInfo = data.domandInfo;
        originalData.isPlayable = data.isPlayable;
        originalData.isDmc = data.isDmc;
        originalData.isDomand = data.isDomand;
        return originalData;
      })
      .catch(() => {
        originalData.linkedChannelVideo = null;
        return Promise.reject({reason: 'network', message: '通信エラー(loadLinkedChannelVideoInfo)'});
      });
  };

  /**
   * Task 066: 投稿者欄が空（視聴情報の owner が null）の動画で、投稿者IDを補完する。
   *
   * 退会・非公開扱いの投稿者の動画では視聴情報に owner が無く、
   * 「投稿者の動画を検索」等で投稿者IDが NaN になって壊れていた。
   * Codexのニコニコ解析（NICO-COMMUNITY-20260914-AD-METADATA /
   * NICO-SNAPSHOT-LIVE-20260914-OWNER）で、
   *  1. 広告の単独動画情報 GET api.nicoad.nicovideo.jp/v1/contents/video/{id}
   *     の ownerId（認証不要・www からCORS可）
   *  2. スナップショット検索の userId
   * のどちらからも投稿者IDが取れ、sm46778748 で両者が一致することを実通信で確認済み。
   * 1で取れなければ2を試す。どちらも駄目なら従来通り（IDなし）のまま。
   * 投稿者の退会/非公開状態そのものは判断しない（名前は分からないので従来の表示のまま）。
   */
  const resolveMissingOwner = async (data: Loose | null, isCurrent: () => boolean = () => true): Promise<void> => {
    const wad = data && data.watchApiData;
    if (!wad || wad.channelInfo || (wad.uploaderInfo && wad.uploaderInfo.id)) {
      return;
    }
    const videoId = wad.videoDetail && wad.videoDetail.id;
    if (!videoId || !/^(sm|nm)\d+$/.test(videoId)) {
      return;
    }
    let ownerId: unknown = null, ownerName: unknown = null, ownerIcon: unknown = null, source = '';
    try {
      const json = await fetchOptionalMetadata('watch-owner', videoId,
        `https://api.nicoad.nicovideo.jp/v1/contents/video/${videoId}`,
        {credentials: 'omit', timeout:3000}, isCurrent, body =>
          !record(body?.data) ? 'data' : String(body?.data.id) === videoId ? undefined : 'data.id');
      const d = json?.data;
      if (d && String(d.id) === videoId && d.ownerId) {
        ownerId = d.ownerId;
        ownerName = d.ownerName || null;
        ownerIcon = d.ownerIcon || null;
        source = 'nicoad';
      }
    } catch (e) {
      // 広告履歴の無い動画は404。次の手段へ
    }
    if (!ownerId && typeof NicoSearchApiV2Loader !== 'undefined' && NicoSearchApiV2Loader.lookupOwnerIds) {
      try {
        const map = await Promise.race([
          NicoSearchApiV2Loader.lookupOwnerIds([videoId]),
          new Promise<never>((resolve, reject) => setTimeout(() => reject(new Error('timeout')), 5000))
        ]);
        const hit = map.get(videoId);
        if (hit && hit.userId) {
          ownerId = hit.userId;
          source = 'snapshot';
        }
      } catch (e) {
        window.console.warn('投稿者IDの補完(snapshot)に失敗');
      }
    }
    if (!ownerId) {
      window.console.info('投稿者IDを補完できませんでした');
      return;
    }
    wad.uploaderInfo = {
      iconUrl: ownerIcon || undefined,
      id: ownerId,
      linkId: `user/${ownerId}`,
      name: ownerName || undefined,
      isSupplemented: true,
      supplementedFrom: source
    };
    window.console.info('投稿者IDを補完しました');
  };

  const onLoadPromise = async (watchId: string, options: LoadOptions, isRetry: boolean, isCurrent: () => boolean, resp: Loose): Promise<Loose> => {
    const data = await parseWatchApiData(resp, watchId, true, isCurrent, options.signal, false, options.onPlayable);
    requireActive(options);
    if (!data) {
      throw {
        reason: 'network',
        message: '通信エラー。動画情報の取得に失敗しました。(watch api)'
      };
    }

    if (data.reject) {
      throw data;
    }

    await resolveMissingOwner(data, isCurrent).catch(() => window.console.warn('resolveMissingOwner failed'));
    requireActive(options);

    if (data.isPlayable) {
      // Old responses still settle their own promises, but cannot publish the
      // module event after a newer load or a caller-supplied abort.
      if (isCurrent()) {
        emitter.emitAsync('loadVideoInfo', data, 'WATCH_API', watchId);
      }
      return data;
    }

    if (data.isNeedPayment && data.genreKey === 'anime' && Config.getValue('loadLinkedChannelVideo')) {
      const query = new URLSearchParams({ videoId: data.watchApiData.videoDetail.id, _frontendId: data.msgInfo.frontendId });
      const url = `https://public-api.ch.nicovideo.jp/v1/user/channelVideoDAnimeLinks?${query.toString()}`;
      const linkedChannelVideos = await fetchOptionalMetadata('linked-channel', watchId, url, {credentials:'include'},
        isCurrent, body => Array.isArray(body?.data?.items) ? undefined : 'data.items').catch(() => null);
      const links = linkedChannelVideos?.data?.items;
      data.linkedChannelVideo = Array.isArray(links) ? links.find(ch => ch?.isChannelMember && ch.linkedVideoId) : undefined;
      // Task650 (VI-LINKED-REJECT-001): a "linked" video with the same ID used to reject
      // with no reason, which then crashed the retry handler (TypeError) and hid the
      // payment message. Treat it as no linked video and report the payment error below.
      if (data.linkedChannelVideo != null &&
          data.linkedChannelVideo.linkedVideoId === data.watchApiData.videoDetail.id) {
        data.linkedChannelVideo = null;
      }
      if (data.linkedChannelVideo != null) {
        return await loadLinkedChannelVideoInfo(data, isCurrent);
      }
    }

    const error = (({isMemberFree, isNeedPayment, isPremiumFree}: Loose): Loose => {
      if (!isNeedPayment && isPremiumFree) {
        return {
          reason: 'premium only',
          message: 'プレミアム会員限定',
        };
      }
      if (!isNeedPayment && isMemberFree) {
        return {
          reason: 'member only',
          message: 'CH会員限定',
        };
      }
      if (!isNeedPayment) {
        return {
          reason: 'not supported',
          message: 'この動画はZenzaWatchで再生できません',
        };
      }
      let err = {
        reason: 'need payment',
        message: 'この動画は有料です',
      };
      if (isPremiumFree) {
        err.message += ' (プレミアム会員無料)';
      }
      if (isMemberFree) {
        err.message += ' (CH会員無料)';
      }
      return err;
    })(data);
    throw {
      ...error,
      info: data,
    };
  };

  // Even a message, name or status string can contain a URL or server payload.
  // Keep diagnostics to fixed reasons, HTTP status numbers and boolean flags.
  const safeLoadError = (err: Loose | null | undefined): Loose => {
    const reasons = ['network', 'forbidden', 'not found', 'flv', 'need payment', 'watch api', 'cancelled'];
    const status = err?.statusCode ?? err?.info?.statusCode;
    return {
      reason: reasons.includes(err?.reason) ? err?.reason : 'unknown',
      statusCode: Number.isInteger(status) && status >= 100 && status <= 599 ? status : null,
      isPlayable: typeof err?.info?.isPlayable === 'boolean' ? err.info.isPlayable : undefined,
      isNeedPayment: typeof err?.info?.isNeedPayment === 'boolean' ? err.info.isNeedPayment : undefined
    };
  };

  const createSleep = function (sleepTime: number): Promise<unknown> {
    return new Promise(resolve => setTimeout(resolve, sleepTime));
  };

  // Task904: The official watch page embeds the current watch-v4 response in
  // <meta name="server-response">. The old responseType=json URL now returns
  // HTTP 400 for otherwise playable videos (observed 2026-10-20).
  const parseWatchPageResponse = (html: string): Loose | null => {
    const page = new DOMParser().parseFromString(html, 'text/html');
    const raw = page.querySelector('meta[name="server-response"]')?.getAttribute('content');
    if (!raw) return null;
    try {
      const json = JSON.parse(raw) as Loose;
      if (json && typeof json === 'object' && json.data?.response &&
          typeof json.data.response === 'object') {
        return json;
      }
    } catch (_) { /* Invalid embedded JSON: report only a safe error code. */ }
    throw {
      reason: 'watch api', errorCode: 'WATCH_PAGE_SCHEMA',
      message: '公式動画ページの情報形式を読み取れませんでした'
    };
  };

  const fetchWatchResponse = async (watchId: string, options: LoadOptions, isCurrent: () => boolean = () => true): Promise<Loose> => {
    requireActive(options);
    // Existing callers keep the identical options shape when no signal exists.
    // CrossDomainGate strips the signal from its serializable transport payload.
    const fetchOptions: Pick<NetFetchOptions, 'credentials' | 'signal' | 'diagnosticActive'> = options.signal ?
      {credentials: 'include', signal: options.signal} : {credentials: 'include'};
    if (typeof RequestDiagnostics !== 'undefined') { fetchOptions.diagnosticActive = isCurrent; }
    const pageUrl = `https://www.nicovideo.jp/watch/${encodeURIComponent(watchId)}` +
      (options.economy === true ? '?eco=1' : '');
    const pageResponse = await netUtil.fetch(pageUrl, fetchOptions);
    requireActive(options);
    // Older test/extension adapters may offer json() only.
    if (typeof pageResponse.text !== 'function') {
      const json = await pageResponse.json() as Loose;
      requireActive(options);
      return json;
    }
    if (pageResponse.status >= 500) {
      throw {reason: 'network', message: '通信エラー(network)'};
    }
    const html = await pageResponse.text();
    requireActive(options);
    const embedded = parseWatchPageResponse(html);
    if (embedded) return embedded;

    // Keep supporting layouts without the embedded metadata (e.g. older
    // channel/error pages), without making the legacy endpoint the normal path.
    const legacyUrl = pageUrl + (options.economy === true ? '&' : '?') + 'responseType=json';
    const legacyResponse = await netUtil.fetch(legacyUrl, fetchOptions);
    requireActive(options);
    let json: Loose | undefined;
    try {
      json = await legacyResponse.json() as Loose;
    } catch (_) { /* Legacy endpoint may return HTML or 400 without JSON. */ }
    requireActive(options);
    if (json?.data?.response) return json;
    throw {
      reason: 'watch api', errorCode: 'WATCH_PAGE_META_MISSING',
      message: '動画情報が見つかりません（公式ページの構造を要確認）'
    };
  };

  // Only a confirmed local first open owns a pending read. The ordinary foreground
  // path consumes its response once and keeps ownership of all playback effects.
  let pendingFirstOpen: {
    intent: object; watchId: string; economy: boolean; controller: AbortController;
    response: Promise<Loose>; owner: FirstOpenOwner;
  } | undefined;
  /** `base` waits here when the page arrives before the dialog adopts the read. */
  type FirstOpenOwner = {isCurrent?: () => boolean; base?: Loose | undefined; onBase?: (base: Loose) => void};

  /**
   * Task1192: open the connections playback always needs while the watch page is still loading.
   * Only the handshake; nothing is requested. An already open connection is reused by the browser.
   * Browsers keep requests without credentials (CORS preflights, comments) on separate connections.
   */
  const preconnect = (): void => {
    if (typeof document === 'undefined' || !document.head || location.host !== 'www.nicovideo.jp') { return; }
    document.head.querySelectorAll('link[data-zenza-preconnect]').forEach(link => link.remove());
    for (const [host, crossOrigin] of [
      ['nvapi', 'use-credentials'], ['nvapi', 'anonymous'], ['public.nvcomment', 'anonymous'],
      ['delivery.domand', 'use-credentials'], ['asset.domand', 'use-credentials']
    ] as const) {
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.crossOrigin = crossOrigin;
      link.href = `https://${host}.nicovideo.jp`;
      link.dataset.zenzaPreconnect = '';
      document.head.append(link);
    }
  };

  const beginFirstOpenPageRead = (watchId: string, launchOptions: {economy?: boolean}, onWatchPage?: () => void): (() => void) => {
    pendingFirstOpen?.controller.abort();
    preconnect();
    const controller = new AbortController();
    const economy = launchOptions.economy === true;
    const owner: FirstOpenOwner = {};
    const options = {economy, signal: controller.signal};
    const response = fetchWatchResponse(watchId, options, () => owner.isCurrent?.() === true).then(async page => {
      onWatchPage?.();
      if (!page.data?.response?.$watchV4) return page;
      requireActive(options);
      // Owner/series use the selected video's V4 key. Start their normal read while
      // the dialog is being built; only the foreground loader publishes the result.
      const normalized = await normalizeWatchV4(page.data.response, watchId, controller.signal, () => owner.isCurrent?.() ?? true, false,
        base => { if (owner.onBase) { owner.onBase(base); } else { owner.base = base; } });
      requireActive(options);
      return {...page, data: {...page.data, response: normalized}};
    });
    // A rejection can precede adoption or follow abandonment. Keep the original
    // promise for normal error classification and retries if the dialog adopts it.
    void response.catch(() => {});
    pendingFirstOpen = {intent: launchOptions, watchId, economy, controller, response, owner};
    return () => {
      if (pendingFirstOpen?.controller !== controller) return;
      pendingFirstOpen = undefined;
      controller.abort();
    };
  };

  const takeFirstOpen = (watchId: string, options: LoadOptions, launchOptions: object | undefined,
    isCurrent: () => boolean): Promise<Loose> | undefined => {
    const read = pendingFirstOpen;
    if (!read) return;
    pendingFirstOpen = undefined;
    if (read.intent !== launchOptions || read.watchId !== watchId ||
      read.economy !== (options.economy === true) || isCancelled(options)) {
      read.controller.abort();
      return;
    }
    read.owner.isCurrent = isCurrent;
    const onPlayable = options.onPlayable;
    if (onPlayable) {
      const onBase = (base: Loose): void => reportPlayable(base, watchId, isCurrent, onPlayable);
      if (read.owner.base) { onBase(read.owner.base); } else { read.owner.onBase = onBase; }
      read.owner.base = undefined;
    }
    const signal = options.signal;
    if (!signal) return read.response;
    const abort = () => read.controller.abort();
    signal.addEventListener('abort', abort, {once: true});
    return read.response.finally(() => signal.removeEventListener('abort', abort));
  };

  const loadPromise = function (this: unknown, watchId: string, options: LoadOptions, isRetry = false, isCurrent: () => boolean = () => true, firstResponse?: Promise<Loose>): Promise<Loose> {
    if (isCancelled(options)) { return Promise.reject(cancelledError()); }
    const diagnostic = typeof RequestDiagnostics === 'undefined' ? null :
      RequestDiagnostics.begin('video-info', watchId, 'response', () => isCurrent() && !isCancelled(options));
    console.log('loadFromWatchApiData');
    return (firstResponse ?? fetchWatchResponse(watchId, options, isCurrent))
      .catch(err => {
        diagnostic?.failure(err);
        return Promise.reject(isCancelled(options) ? cancelledError() :
          err && typeof err === 'object' && err.reason ? err :
            {reason: 'network', message: '通信エラー(network)'});
      })
      .then(page => {
        options.onWatchPage?.();
        return onLoadPromise(watchId, options, isRetry, isCurrent, page);
      })
      .then(result => { diagnostic?.success(); return result; })
      .catch((err: Loose): Promise<Loose> => {
        diagnostic?.failure(err);
        if (isCancelled(options)) { return Promise.reject(cancelledError()); }
        window.console.error('watch api error', {err: safeLoadError(err), isRetry});
        if (isRetry) {
          return Promise.reject({
            watchId,
            message: err.message || '動画情報の取得に失敗したか、未対応の形式です',
            type: 'watchapi'
          });
        }

        if (err.reason === 'forbidden' || err.reason === 'not found') {
          return Promise.reject({...err, watchId});
        } else if (err.reason === 'watch api' &&
            ['WATCH_SCHEMA', 'WATCH_PAGE_SCHEMA', 'WATCH_PAGE_META_MISSING'].includes(err.errorCode)) {
          return Promise.reject({
            watchId, reason: 'watch api', errorCode: err.errorCode,
            ...(typeof err.missing === 'string' ? {missing: err.missing} : {}),
            message: err.message || '動画情報の形式が変更されました'
          });
        } else if (err.reason === 'network') {
          return createSleep(5000).then(() => {
            requireActive(options);
            window.console.warn('network error & retry');
            return loadPromise(watchId, options, true, isCurrent);
          });
        } else if (err.reason === 'flv' && !options.economy) {
          options.economy = true;
          window.console.log(
            '%cエコノミーにフォールバック(flv)',
            'background: cyan; color: red;');
          return createSleep(500).then(() => {
            requireActive(options);
            return loadPromise(watchId, options, true, isCurrent);
          });
        } else {
          window.console.info('watch api fail', safeLoadError(err));
          return Promise.reject({
            watchId,
            message: err.message || '動画情報の取得に失敗',
            info: err.info
          });
        }
      });
  };

  return {
    beginFirstOpenPageRead,
    // Passive lookup: never increments playback ownership, publishes video
    // events, resolves owners, loads lazy metadata, or follows paid-video links.
    loadStoryboardInfo: async (watchId:string,options:LoadOptions):Promise<Loose> => {
      if(!/^(?:sm|so|nm)?\d+$/.test(watchId))throw new TypeError('Invalid video ID');
      requireActive(options);
      const response=(await fetchWatchResponse(watchId,options,()=>false))?.data?.response;
      requireActive(options);
      const data=response?.$watchV4?.data||response;
      const video=data?.video,client=data?.client;
      if(!video||client?.watchId!==watchId||typeof video.id!=='string'||
        !Number.isFinite(video.duration)||video.duration<=0||typeof client.watchTrackId!=='string'){
        throw Object.assign(new Error('Scene metadata unavailable'),{errorCode:'WATCH_SCHEMA'});
      }
      const media=data.media;
      const domand=response?.$watchV4?media?.accessRightKey&&media.contents&&{
        accessRightKey:media.accessRightKey,isStoryboardAvailable:media.isStoryboardAvailable
      }:media?.domand;
      if(!domand?.isStoryboardAvailable||typeof domand.accessRightKey!=='string'||!domand.accessRightKey){
        throw Object.assign(new Error('Scene images unavailable'),{errorCode:'STORYBOARD_SCHEMA'});
      }
      return {watchId,duration:video.duration,actionTrackId:client.watchTrackId,
        domandInfo:{videoId:video.id,accessRightKey:domand.accessRightKey,isStoryboardAvailable:true}};
    },
    // Read only: avoid anonymousWatchLoadSerial, csrfTokenUpdate and paid-channel
    // redirection. Normal playback retains exclusive control of those states.
    prefetch: async (watchId: string, options: LoadOptions): Promise<Loose> => {
      if (!/^(?:sm|so|nm)?\d+$/.test(watchId)) throw new TypeError('Invalid video ID');
      requireActive(options);
      const payload = await fetchWatchResponse(watchId, options, () => false);
      requireActive(options);
      const data = await parseWatchApiData(payload, watchId, false, () => false, options.signal, true);
      requireActive(options);
      if (!data || data.reject || !data.isPlayable) {
        throw Object.assign(new Error('Video unavailable for prefetch'), {name: 'PrefetchUnavailable'});
      }
      return data;
    },
    /**
     * Task1030: 先読みで取得済みの視聴メタデータを、通常の読み込み結果として採用する。
     * 切り替え時間の大半は watch ページの再取得（300〜600ms）だったため、これを省く。
     * prefetch() が省いていた「通常再生だけが持つ処理」（読み込み世代の更新・CSRFトークンの
     * 公開・投稿者の補完・loadVideoInfo イベント）はここで行い、load() と同じ状態にする。
     */
    adoptPrefetched: async function (watchId: string, data: Loose, options: LoadOptions): Promise<Loose> {
      debug.watchApiData = undefined;
      const generation = ++anonymousWatchLoadSerial;
      const callerSignal = options?.signal;
      const isCurrent = (): boolean => generation === anonymousWatchLoadSerial &&
        !(callerSignal != null && typeof callerSignal === 'object' && callerSignal.aborted === true);
      if (!data || data.reject || !data.isPlayable) {
        throw Object.assign(new Error('Prefetched data is not playable'), {name: 'PrefetchUnavailable'});
      }
      requireActive(options || {});
      if (data.csrfToken) { emitter.emitAsync('csrfTokenUpdate', data.csrfToken); }
      await resolveMissingOwner(data, isCurrent).catch(() => window.console.warn('resolveMissingOwner failed'));
      requireActive(options || {});
      if (isCurrent()) {
        emitter.emitAsync('loadVideoInfo', data, 'WATCH_API', watchId);
        // Task1128: the prefetch skipped the side effect (watch history). Now that this video is really played,
        // repeat the ordinary page read and lazy request in the background, as load() would have done.
        recordWatchSideEffect(watchId);
      }
      return data;
    },
    load: function (watchId: string, options: LoadOptions, launchOptions?: object): Promise<Loose> {
      debug.watchApiData = undefined;
      const generation = ++anonymousWatchLoadSerial;
      const callerSignal = options.signal;
      const isCurrent = (): boolean => generation === anonymousWatchLoadSerial &&
        !(callerSignal != null && typeof callerSignal === 'object' &&
          callerSignal.aborted === true);
      const timeKey = `watchAPI:${generation}`;
      console.time(timeKey);
      const firstResponse = takeFirstOpen(watchId, options, launchOptions, isCurrent);
      if (!firstResponse) { preconnect(); }
      return loadPromise(watchId, options, false, isCurrent, firstResponse).then(
        (result) => {
          console.timeEnd(timeKey);
          return result;
        },
        (err) => {
          err.watchId = watchId;
          console.timeEnd(timeKey);
          return Promise.reject(err);
        }
      );
    }
  };
})();

export {VideoInfoLoader};
