/** Task469: typed gateway boundary for legacy thumbnail XML lookup. */
declare const RequestDiagnostics: typeof import('./RequestDiagnostics').RequestDiagnostics;
export interface ThumbInfoGatewayResult {
  status: string;
  readonly [key: string]: unknown;
}
export interface ThumbInfoSuccess extends ThumbInfoGatewayResult {
  status: 'ok';
}
interface ThumbInfoGate {
  fetch(url: string, options: {_format: 'text'; expireTime: number; signal?: AbortSignal}): Promise<ThumbInfoGatewayResult>;
}
export interface ThumbInfoLoaderClient {
  /** On first creation legacy initGate() returns undefined; subsequent calls return the gate. */
  initGate(): ThumbInfoGate | undefined;
  load(watchId: string): Promise<ThumbInfoSuccess>;
}
declare const CrossDomainGate: new(options: {
  baseUrl: string; origin: string; type: 'thumbInfo';
}) => ThumbInfoGate;

const ThumbInfoLoader: ThumbInfoLoaderClient = (() => {
  /**
   * Task1147: getthumbinfo の代わり。GET https://nvapi.nicovideo.jp/v1/videos?watchIds={id}（読み取りのみ・
   * *.nicovideo.jp から読める）を getthumbinfo を読んだ時と同じ形（parseThumbInfo の結果）にする。
   * タグ・説明文の全文は無い（tagList は空、description は短い説明）。MylistPocket も同じ関数を持つ。
   */
  const loadThumbInfoByNvapi = async (watchId: string): Promise<any> => {
    if (typeof fetch !== 'function' || !/(^|\.)nicovideo\.jp$/.test(String(globalThis.location?.hostname || ''))) {
      return {status: 'fail', code: 'FALLBACK_UNAVAILABLE', message: 'nvapi fallback is only available on nicovideo.jp'};
    }
    const res = await fetch(`https://nvapi.nicovideo.jp/v1/videos?watchIds=${encodeURIComponent(watchId)}`, {
      credentials: 'include', headers: {'X-Frontend-Id': '6', 'X-Frontend-Version': '0'}
    });
    const json: any = await res.json().catch(() => null);
    const v: any = json?.data?.items?.[0]?.video;
    if (!res.ok || !v || typeof v.id !== 'string') {
      return {status: 'fail', code: res.status === 404 ? 'NOT_FOUND' : 'FALLBACK_FAILED', message: `nvapi videos ${res.status}`};
    }
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = new Date(v.registeredAt);
    const postedAt = Number.isNaN(date.getTime()) ? '' :
      `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    const owner: any = v.owner || {};
    const isChannel = v.id.startsWith('so') || owner.ownerType === 'channel' || !!v.isChannelVideo;
    const ownerId = String(owner.id ?? '').replace(/^ch/, '');
    const blank = 'https://secure-dcdn.cdn.nimg.jp/nicoaccount/usericon/defaults/blank.jpg';
    const result: any = {
      status: 'ok', _format: 'thumbInfo', _source: 'nvapi',
      v: isChannel ? v.id : watchId, id: v.id, videoId: v.id, watchId: isChannel ? v.id : watchId,
      originalVideoId: (!isChannel && watchId !== v.id) ? v.id : '', isChannel,
      title: typeof v.title === 'string' ? v.title : null,
      description: typeof v.shortDescription === 'string' ? v.shortDescription : '',
      thumbnail: String(v.thumbnail?.url || v.thumbnail?.middleUrl || ''),
      movieType: null,
      lastResBody: typeof v.latestCommentSummary === 'string' ? v.latestCommentSummary : '',
      duration: Number(v.duration) || 0,
      postedAt,
      mylistCount: Number(v.count?.mylist) || 0,
      viewCount: Number(v.count?.view) || 0,
      commentCount: Number(v.count?.comment) || 0,
      tagList: []
    };
    if (ownerId) {
      result.owner = isChannel ? {
        type: 'channel', id: ownerId, linkId: `ch${ownerId}`, name: owner.name || '(非公開チャンネル)',
        url: `https://ch.nicovideo.jp/ch${ownerId}`, icon: owner.iconUrl || blank
      } : {
        type: 'user', id: ownerId, linkId: `user/${ownerId}`, name: owner.name || '(非公開ユーザー)',
        url: `https://www.nicovideo.jp/user/${ownerId}`, icon: owner.iconUrl || blank
      };
    }
    return result;
  };
  // Task1147: 2026-12 から https://ext.nicovideo.jp/（トップ）は www.nicovideo.jp へ301で転送されるようになり、
  // そこに開いていた通信用の窓（iframe）がつながらず、動画情報を待ち続けていた。
  // 転送されない /robots.txt に窓を置く（www・dic と同じ形）。getthumbinfo 自体は今も ext で返る。
  const GATE_URL = 'https://ext.nicovideo.jp/robots.txt';
  const API_BASE = 'https://ext.nicovideo.jp/';
  const MESSAGE_ORIGIN = 'https://ext.nicovideo.jp/';
  // 窓がつながらない時に待つ長さ。過ぎたら下の代わりの方法で取る
  const GATE_WAIT_MS = 8000;
  let gate: ThumbInfoGate | null = null;
  const initGate = () => {
    if (gate) { return gate; }
    gate = new CrossDomainGate({
      baseUrl: GATE_URL,
      origin: MESSAGE_ORIGIN,
      type: 'thumbInfo'
    });
    return undefined;
  };

  const load = async (watchId: string): Promise<ThumbInfoSuccess> => {
    initGate();
    const url = `${API_BASE}api/getthumbinfo/${watchId}`;
    const ticket = typeof RequestDiagnostics === 'undefined' ? null :
      RequestDiagnostics.begin('thumb-info',watchId,'response',undefined,undefined,{url,method:'GET'});
    const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ?
      AbortSignal.timeout(GATE_WAIT_MS) : undefined;
    const thumbInfo = await gate!.fetch(url,
        {_format: 'text', expireTime: 24 * 60 * 60 * 1000, ...(signal ? {signal} : {})})
        .catch(async (e: {message?: unknown}) => {
          // Task1147: 窓がつながらない・時間切れの時は、ニコニコの公開API（nvapi）から同じ形で取る
          const fallback = await loadThumbInfoByNvapi(watchId).catch(() => null);
          if (fallback && fallback.status === 'ok') {
            return fallback as ThumbInfoGatewayResult;
          }
          ticket?.failure(e);
          throw {status:'fail', message:e?.message || `gate.fetch('${watchId}') failed`};
        });
    if (thumbInfo?.status !== 'ok') {
      const code = thumbInfo?.code;
      ticket?.failure(code === 'DELETED' || code === 'NOT_FOUND' ? {reason:'not found'} :
        typeof code === 'string' && code !== 'INVALID_RESPONSE' ? {kind:'service',errorCode:code} :
        {kind:'schema',missing:'thumb.status'});
      return Promise.reject(thumbInfo ?? {status:'fail',code:'INVALID_RESPONSE'});
    }
    ticket?.success();
    return thumbInfo as ThumbInfoSuccess;
  };
  return {initGate, load};
})();

export {ThumbInfoLoader};
