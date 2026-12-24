// GENERATED FROM tools/typescript-stage1/nico-src/SharedNgList.ts (Task1191). Edit the .ts and run npm run nico:sync.
//===BEGIN===
const SharedNgList = (() => {
    const KEY = 'nrnShare.ng.v1';
    const EVENT = 'nrn-share-ng-updated';
    const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
    /** 決めた上限は2万件。壊れた・大きすぎるデータで重くならないように、余裕を見て止める。 */
    const MAX_IDS = 50000;
    const MAX_CHARS = 4000000;
    const JUDGE_PING = 'nrn-judge-ping';
    const JUDGE_READY = 'nrn-judge-ready';
    const JUDGE_REQUEST = 'nrn-judge-request';
    const JUDGE_RESULT = 'nrn-judge-result';
    const JUDGE_CANCEL = 'nrn-judge-cancel';
    const JUDGE_TIMEOUT = 3000;
    /** 1回の依頼に入れられる動画の数（相手側の決まり）。 */
    const JUDGE_MAX_ITEMS = 5000;
    const parseJudgeDetail = (e) => {
        const detail = e.detail;
        if (typeof detail !== 'string') {
            return null;
        }
        try {
            const data = JSON.parse(detail);
            return data && typeof data === 'object' && data.v === 1 ? data : null;
        }
        catch (_) {
            return null;
        }
    };
    const parse = (raw) => {
        if (typeof raw !== 'string' || !raw || raw.length > MAX_CHARS) {
            return null;
        }
        let data;
        try {
            data = JSON.parse(raw);
        }
        catch (_) {
            return null;
        }
        if (!data || typeof data !== 'object' || data.v !== 1 || typeof data.updatedAt !== 'number' || !Number.isFinite(data.updatedAt)) {
            return null;
        }
        const ids = Array.isArray(data.videoIds) ? data.videoIds.slice(0, MAX_IDS) : [];
        return {
            updatedAt: data.updatedAt,
            videos: new Set(ids.filter((id) => typeof id === 'string' && /^(?:[a-z]{2})?\d{1,20}$/.test(id)))
        };
    };
    class Reader {
        constructor(options) {
            this._options = options;
            this._raw = null;
            this._data = null;
            this._listeners = new Set();
            this._jobs = new Map();
            const target = this._target = options.target || window;
            target.addEventListener(EVENT, () => this.reload());
            target.addEventListener('storage', (e) => {
                const key = e.key;
                // localStorage.clear() の時は key が null
                if (key === KEY || key === null) {
                    this.reload();
                }
            });
            target.addEventListener(JUDGE_READY, (e) => this._onJudgeReady(parseJudgeDetail(e)));
            target.addEventListener(JUDGE_RESULT, (e) => this._onJudgeResult(parseJudgeDetail(e)));
            this.reload();
        }
        reload() {
            let raw = null;
            try {
                raw = (this._options.storage || window.localStorage).getItem(KEY);
            }
            catch (_) {
                raw = null;
            }
            if (raw === this._raw) {
                return;
            }
            this._raw = raw;
            this._data = parse(raw);
            this.notify();
        }
        /** 一覧か設定が変わった時に、使っている側へ知らせる。 */
        notify() {
            for (const listener of [...this._listeners]) {
                try {
                    listener();
                }
                catch (e) {
                    window.console.warn('shared NG update failed', e);
                }
            }
        }
        onChange(listener) {
            this._listeners.add(listener);
            return () => { this._listeners.delete(listener); };
        }
        get isActive() {
            const data = this._data;
            return !!data && data.videos.size > 0 &&
                (this._options.now || Date.now)() - data.updatedAt < MAX_AGE && this._options.isEnabled();
        }
        /** 動画IDで判定する。同じ動画に別の表記があれば、どれかが当てはまればよい。 */
        isNg(...videoIds) {
            return this.isActive && videoIds.some(id => !!id && this._data.videos.has(String(id)));
        }
        /**
         * 動画を相手に判定してもらう。相手がいなければ何も起きない。
         * onResult は、返答のたびに呼ばれる（more 以外なら最後）。owner は cancelJudge で使い、やめた時は onResult を呼ばない。
         */
        judge(owner, build, onResult) {
            if (!this._options.isEnabled()) {
                return;
            }
            const requestId = `zenza-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
            const timer = setTimeout(() => this._stopJob(requestId), JUDGE_TIMEOUT);
            this._jobs.set(requestId, { owner, build, onResult, isSent: false, timer });
            this._send(JUDGE_PING, { v: 1 });
        }
        /** owner が頼んだ判定をやめる（検索のやり直し・一覧の入れ替え）。 */
        cancelJudge(owner) {
            for (const [requestId, job] of [...this._jobs]) {
                if (job.owner === owner) {
                    this._cancelJob(requestId);
                }
            }
        }
        _send(type, data) {
            this._target.dispatchEvent(new CustomEvent(type, { detail: JSON.stringify(data) }));
        }
        _finishJob(requestId) {
            const job = this._jobs.get(requestId);
            if (job) {
                clearTimeout(job.timer);
            }
            this._jobs.delete(requestId);
            return job;
        }
        _cancelJob(requestId) {
            if (this._finishJob(requestId)?.isSent) {
                this._send(JUDGE_CANCEL, { v: 1, requestId });
            }
        }
        _stopJob(requestId) {
            const job = this._jobs.get(requestId);
            this._cancelJob(requestId);
            job?.onResult(new Set(), 'stopped');
        }
        _onJudgeReady(data) {
            if (data?.enabled !== true) {
                return;
            }
            for (const [requestId, job] of [...this._jobs]) {
                if (job.isSent) {
                    continue;
                }
                job.isSent = true;
                const request = job.build();
                this._send(JUDGE_REQUEST, { v: 1, requestId, ...request, items: request.items.slice(0, JUDGE_MAX_ITEMS) });
            }
        }
        _onJudgeResult(data) {
            const requestId = String(data?.requestId), job = this._jobs.get(requestId);
            if (!data || !job) {
                return;
            }
            clearTimeout(job.timer);
            // 判定の途中で設定がオフになった
            if (!this._options.isEnabled()) {
                this._stopJob(requestId);
                return;
            }
            const isDone = data.done === true;
            if (isDone) {
                this._finishJob(requestId);
            }
            const ng = Array.isArray(data.ng) ? data.ng.filter((id) => typeof id === 'string') : [];
            job.onResult(new Set(ng), !isDone ? 'more' : data.error ? 'stopped' : 'done');
        }
    }
    return { KEY, EVENT, MAX_AGE, parse, create: (options) => new Reader(options) };
})();
//===END===
export {SharedNgList};
