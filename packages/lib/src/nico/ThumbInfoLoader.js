import {RequestDiagnostics} from '../infra/RequestDiagnostics';
import {CrossDomainGate} from '../infra/CrossDomainGate';
import {parseThumbInfo} from './parseThumbInfo';
// GENERATED FROM tools/typescript-stage1/nico-src/ThumbInfoLoader.ts (Task469). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require RequestDiagnostics
const ThumbInfoLoader = (() => {
    /**
     * Task1147: getthumbinfo の代わり。GET https://nvapi.nicovideo.jp/v1/videos?watchIds={id}（読み取りのみ・
     * *.nicovideo.jp から読める）を getthumbinfo を読んだ時と同じ形（parseThumbInfo の結果）にする。
     * タグ・説明文の全文は無い（tagList は空、description は短い説明）。MylistPocket も同じ関数を持つ。
     */
    const loadThumbInfoByNvapi = async (watchId) => {
        if (typeof fetch !== 'function' || !/(^|\.)nicovideo\.jp$/.test(String(globalThis.location?.hostname || ''))) {
            return { status: 'fail', code: 'FALLBACK_UNAVAILABLE', message: 'nvapi fallback is only available on nicovideo.jp' };
        }
        const res = await fetch(`https://nvapi.nicovideo.jp/v1/videos?watchIds=${encodeURIComponent(watchId)}`, {
            credentials: 'include', headers: { 'X-Frontend-Id': '6', 'X-Frontend-Version': '0' }
        });
        const json = await res.json().catch(() => null);
        const v = json?.data?.items?.[0]?.video;
        if (!res.ok || !v || typeof v.id !== 'string') {
            return { status: 'fail', code: res.status === 404 ? 'NOT_FOUND' : 'FALLBACK_FAILED', message: `nvapi videos ${res.status}` };
        }
        const pad = (n) => String(n).padStart(2, '0');
        const date = new Date(v.registeredAt);
        const postedAt = Number.isNaN(date.getTime()) ? '' :
            `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
        const owner = v.owner || {};
        const isChannel = v.id.startsWith('so') || owner.ownerType === 'channel' || !!v.isChannelVideo;
        const ownerId = String(owner.id ?? '').replace(/^ch/, '');
        const blank = 'https://secure-dcdn.cdn.nimg.jp/nicoaccount/usericon/defaults/blank.jpg';
        const result = {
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
    let gate = null;
    const initGate = () => {
        if (gate) {
            return gate;
        }
        gate = new CrossDomainGate({
            baseUrl: GATE_URL,
            origin: MESSAGE_ORIGIN,
            type: 'thumbInfo'
        });
        return undefined;
    };
    // Task1185: Firefox では窓（ext の robots.txt＝文字だけのページ）でユーザースクリプトが動かず、窓が返事をしない。
    // 毎回 8 秒待ってから nvapi に切り替えていたので、説明欄の動画カードなどがとても遅かった。
    //  ・窓が使えるか分からない間は、1.5 秒待って返事が無ければ nvapi も同時に取り、早い方を使う。
    //  ・窓が1回でも返事をしたら 'ok'（以後は今までどおり窓だけ。8 秒で nvapi）。
    //  ・窓が時間切れになったら 'broken'（このページを開いている間は、最初から nvapi で取る）。
    const FAST_FALLBACK_MS = 1500;
    let gateState = 'unknown';
    const fetchByGate = (url) => {
        initGate();
        const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ?
            AbortSignal.timeout(GATE_WAIT_MS) : undefined;
        return gate.fetch(url, { _format: 'text', expireTime: 24 * 60 * 60 * 1000, ...(signal ? { signal } : {}) })
            .then(result => { gateState = 'ok'; return result; }, error => { if (gateState !== 'ok') {
            gateState = 'broken';
        } throw error; });
    };
    const fetchByNvapi = async (watchId) => {
        const result = await loadThumbInfoByNvapi(watchId);
        if (!result || result.status !== 'ok') {
            throw result || { status: 'fail', code: 'FALLBACK_FAILED' };
        }
        return result;
    };
    /** 窓と nvapi のうち、先に取れた方を返す（両方だめなら窓の失敗を投げる） */
    const fetchThumbInfo = (watchId, url) => {
        if (gateState === 'broken') {
            return fetchByNvapi(watchId).catch(() => fetchByGate(url));
        }
        if (gateState === 'ok') {
            return fetchByGate(url).catch(async (e) => {
                const fallback = await fetchByNvapi(watchId).catch(() => null);
                if (fallback) {
                    return fallback;
                }
                throw e;
            });
        }
        return new Promise((resolve, reject) => {
            let settled = false, gateError = null, nvapiStarted = false, nvapiDone = false, gateDone = false;
            const startNvapi = () => {
                if (nvapiStarted || settled) {
                    return;
                }
                nvapiStarted = true;
                fetchByNvapi(watchId).then(result => { if (!settled) {
                    settled = true;
                    resolve(result);
                } }, () => { nvapiDone = true; if (gateDone && !settled) {
                    settled = true;
                    reject(gateError);
                } });
            };
            const timer = setTimeout(startNvapi, FAST_FALLBACK_MS);
            fetchByGate(url).then(result => {
                clearTimeout(timer);
                if (!settled) {
                    settled = true;
                    resolve(result);
                }
            }, error => {
                clearTimeout(timer);
                gateDone = true;
                gateError = error;
                if (!nvapiStarted) {
                    startNvapi();
                    return;
                }
                if (nvapiDone && !settled) {
                    settled = true;
                    reject(error);
                }
            });
        });
    };
    const load = async (watchId) => {
        const url = `${API_BASE}api/getthumbinfo/${watchId}`;
        const ticket = typeof RequestDiagnostics === 'undefined' ? null :
            RequestDiagnostics.begin('thumb-info', watchId, 'response', undefined, undefined, { url, method: 'GET' });
        const thumbInfo = await fetchThumbInfo(watchId, url)
            .catch((e) => {
            // Task1147: 窓も nvapi も取れなかった
            ticket?.failure(e);
            throw { status: 'fail', message: e?.message || `gate.fetch('${watchId}') failed` };
        });
        if (thumbInfo?.status !== 'ok') {
            const code = thumbInfo?.code;
            ticket?.failure(code === 'DELETED' || code === 'NOT_FOUND' ? { reason: 'not found' } :
                typeof code === 'string' && code !== 'INVALID_RESPONSE' ? { kind: 'service', errorCode: code } :
                    { kind: 'schema', missing: 'thumb.status' });
            return Promise.reject(thumbInfo ?? { status: 'fail', code: 'INVALID_RESPONSE' });
        }
        ticket?.success();
        return thumbInfo;
    };
    return { initGate, load, get gateState() { return gateState; } };
})();
//===END===
export {ThumbInfoLoader, parseThumbInfo};
