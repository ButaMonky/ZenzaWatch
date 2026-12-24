import {LikeHistoryRecovery} from '../../../lib/src/nico/LikeHistoryRecovery';
// GENERATED FROM tools/typescript-stage1/nico-src/LikesOlderPanel.ts (Task1187). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require LikeHistoryRecovery
const LikesOlderPanel = (() => {
    const LOCK_NAME = 'zenza-like-recovery';
    const STYLE_ID = 'zenzaLikesOlderStyle';
    const css = `
    .zenzaLikesOlder{padding:7px 9px;border:1px solid #6b4450;border-radius:6px;background:#241d2b;font-size:12px}
    .zenzaLikesOlder.is-idle{padding:0;border:0;background:none}
    .zenzaLikesOlder p{margin:0 0 6px}
    .zenzaLikesOlder ul{margin:0 0 6px;padding-left:1.4em}
    .zenzaLikesOlder li{margin:2px 0}
    .zenzaLikesOlder a{color:#8ecbff}
    .zenzaLikesOlder label{display:block;margin:0 0 6px}
    .zenzaLikesOlder progress{display:block;width:100%;margin:0 0 6px;accent-color:#ff7b9c}
    .zenzaLikesOlder .zlo-buttons{display:flex;flex-wrap:wrap;gap:6px}
    .zenzaLikesOlder .zlo-idle{position:relative;display:inline-block}
    .zenzaLikesOlder .zlo-tip{position:absolute;left:0;top:calc(100% + 6px);z-index:20;width:min(440px,78vw);padding:9px 11px;border:1px solid #a8485a;border-radius:6px;background:#2b1a21;color:#fff;box-shadow:0 6px 18px #000a;font-size:12px;line-height:1.6;visibility:hidden;opacity:0;transition:opacity .12s,visibility .12s;pointer-events:none}
    .zenzaLikesOlder .zlo-idle:is(:hover,:focus-within) .zlo-tip{visibility:visible;opacity:1}
    .znh-dock-header .zenzaLikesOlder button{padding:2px 9px;border:1px solid #455066;border-radius:5px;background:#303c51;color:#e8eefb;font:13px/1.5 sans-serif;cursor:pointer}
    .znh-dock-header .zenzaLikesOlder button:hover{background:#3d4c66}
    .znh-dock-header .zenzaLikesOlder button:focus-visible{outline:2px solid #8ecbff;outline-offset:1px}
    .zwr-more .zenzaLikesOlder .zlo-tip{left:auto;right:0;width:min(440px,60vw)}
    .zenzaRecords[data-arrange=side] .zwr-more .zenzaLikesOlder .zlo-tip{top:auto;bottom:calc(100% + 6px);left:0;right:auto}
    .zenzaLikesOlder .zlo-tip strong{color:#ffb4a8}
    .zenzaLikesOlder .zlo-tip>*{margin:0 0 4px}
    .zenzaRecords .zwr-extra:has(.zlo-idle){overflow:visible}
    .zenzaLikesOlder.is-float{position:fixed;right:16px;bottom:16px;z-index:9999;box-sizing:border-box;width:min(340px,calc(100vw - 32px));color:#fff;font-family:sans-serif;line-height:1.5;box-shadow:0 4px 16px #0008}
    .zenzaLikesOlder.is-float[hidden]{display:none}
    .zenzaLikesOlder.is-float button{padding:3px 9px;border:1px solid #455066;border-radius:5px;background:#303c51;color:inherit;font:inherit;cursor:pointer}
    html[data-zenza-likes-working] .recordsSwitch{animation:zenzaLikesWorking 1.6s ease-in-out infinite}
    @keyframes zenzaLikesWorking{50%{color:#ff7b9c;opacity:1}}
    @media (prefers-reduced-motion:reduce){html[data-zenza-likes-working] .recordsSwitch{animation:none;color:#ff7b9c;opacity:1}}
    .zenzaRecords .zenzaLikesOlder button.zlo-danger{background:#7a2f3d;border-color:#a8485a}
  `;
    const RETRY_KEY = 'zenzaLikesRecoveryRetryAt';
    const RETRY_WAIT = 15 * 60000;
    const FIRST_CHECK = 8000;
    const CHECK_INTERVAL = 5 * 60000;
    let running = null;
    let result = null;
    let warned = false;
    const listeners = new Set();
    const ensureStyle = () => {
        if (document.getElementById(STYLE_ID)) {
            return;
        }
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = css;
        document.head.append(style);
    };
    const changed = () => { for (const listener of [...listeners]) {
        listener();
    } };
    const isLocked = async () => {
        const state = await navigator.locks?.query?.();
        return !!state?.held?.some(lock => lock.name === LOCK_NAME);
    };
    /** 解除の途中か、戻し終えていない分があるか。この間の公式の一覧は、本来の姿ではない。 */
    const inFlux = async (userId) => await isLocked() || (await LikeHistoryRecovery.status(userId)).pending > 0;
    const maxOf = (getValue) => Math.max(50, Math.min(3000, Number(getValue('records.likesOlder.max')) || 1000));
    /** 実測は解除と戻しで1件あたり約3秒、最後の確認に約15秒（間隔1秒の時）。 */
    const minutesFor = (count, interval) => Math.max(1, Math.round((count * (1 + interval * 2 / 1000) + 15) / 60));
    const start = async (action, { service, getValue, notify }, auto = false) => {
        if (running) {
            return;
        }
        const current = running = { action, auto, abort: new AbortController(), progress: null };
        result = null;
        ensureStyle();
        mountFloat({ service, getValue, notify });
        document.documentElement.dataset.zenzaLikesWorking = '1';
        changed();
        try {
            const options = {
                userId: await service.getUserId(), signal: current.abort.signal,
                maxRemove: maxOf(getValue), interval: Math.max(1000, Number(getValue('records.likesOlder.interval')) || 1000),
                // 自動の続きは、ページを移っても次のページでまた続くので、移る前に引き止めない
                guardUnload: !auto,
                // 保存が確定してからでないと、その分の解除へ進まない
                onItems: (items) => service.saveLikes(items),
                onProgress: (progress) => { current.progress = progress; changed(); }
            };
            result = await (action === 'run' ? LikeHistoryRecovery.run(options) : LikeHistoryRecovery.restore(options));
            if (result.pending) {
                notify('いいねを戻し終えていません。「いいね・視聴の記録」から元に戻してください');
            }
            else if (!result.error) {
                notify(action === 'run' ? '50件より前のいいねの取得が終わりました' : 'いいねを元に戻しました');
            }
        }
        catch (error) {
            // 自動の時に別のタブが先に始めていたら、そちらに任せる
            result = auto && error.kind === 'BUSY' ? null : { reason: 'error', collected: 0, removed: 0, restored: 0, pending: 0, failed: [], orderKept: true, error };
        }
        finally {
            running = null;
            delete document.documentElement.dataset.zenzaLikesWorking;
            setRetry(result?.error ? Date.now() + RETRY_WAIT : 0);
            changed();
            service.sync('like').catch(() => { });
        }
    };
    /** 失敗した直後に何度も送らないよう、次に自動で試す時刻をほかのタブとも分け合う。 */
    const setRetry = (at) => {
        try {
            if (at) {
                localStorage.setItem(RETRY_KEY, String(at));
            }
            else {
                localStorage.removeItem(RETRY_KEY);
            }
        }
        catch { /* 保存できなくても、復元そのものはできる */ }
    };
    const retryAt = () => {
        try {
            return Number(localStorage.getItem(RETRY_KEY)) || 0;
        }
        catch {
            return 0;
        }
    };
    /** 途中で止まった分があり、どのタブも作業していなければ、自動で元に戻す。 */
    const resume = async (options) => {
        if (running || options.getValue('records.likesOlder.autoRestore') === false || Date.now() < retryAt()) {
            return;
        }
        // 残りが無ければ、通信はしない
        if (!await LikeHistoryRecovery.anyPending() || await isLocked()) {
            return;
        }
        const { pending } = await LikeHistoryRecovery.status(await options.service.getUserId());
        if (pending) {
            await start('restore', options, true);
        }
    };
    /** ページを開いた時と、開いている間の見張り。作業中のタブが閉じられた時は、残ったタブが引き継ぐ。 */
    const watch = (options) => {
        const check = () => { resume(options).catch(() => { console.warn('Likes recovery check failed'); }); };
        const first = setTimeout(check, FIRST_CHECK);
        const timer = setInterval(check, CHECK_INTERVAL);
        return () => { clearTimeout(first); clearInterval(timer); };
    };
    /** 前に途中で止まっていたら、動画を開いた時に1回だけ知らせる。 */
    const warnIfPending = async (service, notify) => {
        if (warned) {
            return;
        }
        warned = true;
        if (running?.auto) {
            notify('前に途中で止まった分のいいねを、自動で元に戻しています。このタブは閉じずにお待ちください');
            return;
        }
        if (!await LikeHistoryRecovery.anyPending()) {
            return;
        }
        const { pending } = await LikeHistoryRecovery.status(await service.getUserId());
        if (pending && !running && !await isLocked()) {
            notify(`いいね${pending}件が、まだ元に戻っていないか、並び直し待ちです。「いいね・視聴の記録」を開いて元に戻してください`);
        }
    };
    const el = (tag, text = '', className = '') => {
        const node = document.createElement(tag);
        node.textContent = text;
        node.className = className;
        return node;
    };
    const button = (label, run, className = '') => {
        const node = el('button', label, className);
        node.type = 'button';
        node.addEventListener('click', run);
        return node;
    };
    const buttons = (...nodes) => {
        const row = el('div', '', 'zlo-buttons');
        row.append(...nodes);
        return row;
    };
    const progressText = ({ action, abort, progress }) => {
        if (!progress) {
            return '準備しています…';
        }
        const { phase, collected, removed, restored, pending } = progress;
        if (phase === 'restoring') {
            return `いいねを元に戻しています… ${restored}件戻しました（残り${pending}件）`;
        }
        if (phase === 'verifying') {
            return '元に戻ったか確かめています…';
        }
        if (action === 'restore') {
            return '元に戻す準備をしています…';
        }
        return abort.signal.aborted ? '中止しています。このあと、解除した分を元に戻します。' :
            `古いいいねを集めています… ${collected}件（一時的に解除中 ${removed}件）`;
    };
    const resultText = (value) => {
        const saved = value.collected ? `${value.collected}件のいいねを確認し、記録しました。` : '';
        if (value.error) {
            const message = value.error instanceof Error ? value.error.message : '';
            return saved + `途中で止まりました。${message || '時間をおいて、もう一度試してください。'}`;
        }
        const text = {
            complete: '一番古いいいねまで取得しました。',
            'no-more-removable': 'これ以上は解除できる動画が無いため、ここまでで終わりました。',
            limit: '1回の上限まで取得しました。もっと古い分は、上級者設定で上限を増やすと取得できます。',
            cancelled: '中止して、元に戻しました。',
            restored: value.restored + '件のいいねを元に戻しました。'
        };
        const order = value.orderKept || value.pending || value.failed.length ? '' : '並び順の一部を元に戻せませんでした。';
        return saved + (text[value.reason] || '') + order;
    };
    /** 実行中の表示。毎秒変わるので、押している途中のボタンが消えないよう、作り直さずに文字だけ変える。 */
    const showRunning = (host, current, className = '') => {
        const { action, auto, abort, progress } = current;
        const canAbort = action === 'run' && !abort.signal.aborted &&
            (!progress || progress.phase === 'reading' || progress.phase === 'removing');
        const mode = `${action}:${canAbort}`;
        let box = host.querySelector('.zenzaLikesOlder[data-mode]');
        if (!box || box.dataset.mode !== mode) {
            box = el('div', '', ('zenzaLikesOlder ' + className).trim());
            box.dataset.mode = mode;
            const label = el('p');
            label.setAttribute('role', 'status');
            box.append(label, el('progress'), el('p', auto ?
                '前に途中で止まった分の続きです。ページを移っても、次のページで続けます。' :
                'ZenzaWatchを閉じたり、別の動画を開いたりしても続きます。このタブは閉じないでください。止まった時は、次にニコニコのページを開くと自動で元に戻します。'));
            if (canAbort) {
                box.append(buttons(button('中止して元に戻す', () => { abort.abort(); changed(); })));
            }
            host.replaceChildren(box);
        }
        box.querySelector('p').textContent = progressText(current);
        const bar = box.querySelector('progress');
        if (progress?.phase === 'restoring') {
            bar.max = Math.max(1, progress.restored + progress.pending);
            bar.value = progress.restored;
        }
        else {
            bar.removeAttribute('value');
        }
    };
    /** ページの右下に出す進み具合。プレイヤーより下の重なりに置くので、閉じた時に見える。 */
    let floatHost = null;
    const mountFloat = (options) => {
        if (floatHost) {
            return;
        }
        const host = floatHost = el('div');
        document.body.append(host);
        let timer;
        const close = () => {
            clearTimeout(timer);
            listeners.delete(render);
            host.remove();
            floatHost = null;
        };
        const render = () => {
            if (running) {
                showRunning(host, running, 'is-float');
                return;
            }
            if (!result) {
                close();
                return;
            }
            const { error, pending, failed } = result, box = el('div', '', 'zenzaLikesOlder is-float');
            const actions = buttons(button('閉じる', close));
            if (pending) {
                actions.prepend(button('元に戻す', () => { void start('restore', options); }, 'zlo-danger'));
            }
            box.append(el('p', resultText(result)));
            if (pending) {
                box.append(el('p', `${pending}件のいいねが、まだ元に戻っていないか、並び直し待ちです。15分以上たつと、開いているニコニコのページで自動でもう一度試します。`));
            }
            if (failed.length) {
                box.append(el('p', `${failed.length}件はいいねし直せませんでした。「いいね・視聴の記録」で確かめられます。`));
            }
            box.append(actions);
            host.replaceChildren(box);
            if (!error && !pending && !failed.length) {
                timer = setTimeout(close, 15000);
            }
        };
        listeners.add(render);
        render();
    };
    /** 「いいね」タブの一覧の上に置く。戻り値で片付ける（実行中の処理は続く）。 */
    const mount = (host, options) => {
        const { service, getValue, buttonHost } = options;
        ensureStyle();
        let disposed = false, confirming = false, userId = '';
        let state = { pending: 0, failed: [] }, elsewhere = false;
        /** 押す前に、仕組みと危険をマウスを乗せただけで読めるようにする。 */
        const idleButton = (run) => {
            const wrap = el('div', '', 'zlo-idle'), open = button('⚠ 50件より前のいいねを取得…', run), tip = el('div', '', 'zlo-tip');
            tip.id = 'zenzaLikesOlderTip';
            tip.setAttribute('role', 'tooltip');
            open.setAttribute('aria-describedby', tip.id);
            tip.append(el('strong', '⚠ 危険な操作を含む機能です'), el('p', '一般会員が見られるいいねは、新しい50件までです。それより前を出すために、新しい方のいいねを一時的に解除し、古い分を記録した後で、全部いいねし直して元に戻します。'));
            const list = el('ul');
            for (const text of ['解除している間に削除・非公開になった動画のいいねは、元に戻せません。',
                '投稿者へ通知がもう一度届いたり、ニコニコから利用を制限されたりする可能性があります。',
                '解除する前に順番を1件ずつ記録するので、途中で止まっても続きから元に戻せます。']) {
                list.append(el('li', text));
            }
            tip.append(list, el('p', '押しただけでは始まりません。次の画面で確認してから始めます。'));
            wrap.append(open, tip);
            return wrap;
        };
        const renderConfirm = (box) => {
            const max = maxOf(getValue), interval = Math.max(1000, Number(getValue('records.likesOlder.interval')) || 1000);
            box.append(el('p', '一般会員が見られるいいねは新しい50件までです。新しい方から一時的に解除して古い分を出し、最後に全部いいねし直して元に戻します。始める前に確認してください。'));
            const list = el('ul');
            for (const text of [
                '作業中に削除・非公開になった動画には、いいねし直せません（すでに見られない動画は解除しません）。',
                '公開中の動画どうしの並び順は元に戻しますが、削除・非公開の動画は、公式の一覧では下のほうへ移ります。',
                'いいねし直した時に、投稿者へもう一度通知が届くことがあります。',
                '件数の制限を避ける使い方なので、ニコニコから利用を制限される可能性があります。',
                `最大${max}件を解除します。全部で約${minutesFor(max, interval)}分かかります。件数が少なければ早く終わります。`,
                'ZenzaWatchを閉じても、別の動画を開いても、作業は続きます。このタブを閉じる・再読み込みする・別のページへ移ると取得は止まりますが、次にニコニコのページを開いた時に自動で元に戻します。',
                '元に戻すための順番は、解除する前に1件ずつこの端末へ記録します。元に戻るまで、ブラウザの閲覧データ（サイトのデータ）を消さないでください。'
            ]) {
                list.append(el('li', text));
            }
            const label = el('label'), check = el('input');
            check.type = 'checkbox';
            label.append(check, ' 上の内容を理解しました');
            const go = button('解除して取得を始める', () => { confirming = false; void start('run', options); }, 'zlo-danger');
            go.disabled = true;
            check.addEventListener('change', () => { go.disabled = !check.checked; });
            box.append(list, label, buttons(go, button('やめる', () => { confirming = false; render(); })));
        };
        const renderFailed = (box) => {
            box.append(el('p', `${state.failed.length}件は、削除や非公開のためいいねし直せませんでした。記録には残っています。`));
            const list = el('ul');
            for (const item of state.failed) {
                const row = el('li'), link = el('a', item.title || item.videoId);
                link.href = 'https://www.nicovideo.jp/watch/' + encodeURIComponent(item.videoId);
                link.target = '_blank';
                link.rel = 'noopener';
                row.append(link);
                list.append(row);
            }
            box.append(list, el('p', '公開に戻ったら、もう一度試すと元の位置へ戻せます。それより新しい動画も1件ずつ解除していいねし直すため、件数に応じて時間がかかります。'), buttons(button('もう一度いいねし直す', () => { void start('restore', options); }), button('この知らせを片付ける', () => { void LikeHistoryRecovery.forgetFailed(userId).then(load); })));
        };
        const render = () => {
            if (disposed) {
                return;
            }
            buttonHost?.replaceChildren();
            if (running) {
                showRunning(host, running);
                return;
            }
            const box = el('div', '', 'zenzaLikesOlder');
            if (elsewhere) {
                box.append(el('p', '別のタブで「50件より前のいいね」を処理しています。'));
            }
            else if (state.pending) {
                box.append(el('p', `前の処理が途中で止まりました。${state.pending}件のいいねが、まだ元に戻っていないか、並び直し待ちです。元に戻してください。`), buttons(button('元に戻す', () => { void start('restore', options); }, 'zlo-danger')));
            }
            else if (confirming) {
                renderConfirm(box);
            }
            else {
                if (result) {
                    box.append(el('p', resultText(result)));
                }
                if (state.failed.length) {
                    renderFailed(box);
                }
                if (getValue('records.likesOlder.showButton') !== false) {
                    const idle = idleButton(() => { confirming = true; render(); });
                    if (buttonHost) {
                        const slot = el('div', '', 'zenzaLikesOlder is-idle');
                        slot.append(idle);
                        buttonHost.append(slot);
                    }
                    else {
                        if (!box.childNodes.length) {
                            box.classList.add('is-idle');
                        }
                        box.append(idle);
                    }
                }
                if (!box.childNodes.length) {
                    host.replaceChildren();
                    return;
                }
            }
            host.replaceChildren(box);
        };
        const load = async () => {
            try {
                userId = await service.getUserId();
                state = await LikeHistoryRecovery.status(userId);
                elsewhere = !running && await isLocked();
            }
            catch { /* 状態を読めない時は、一覧の側に理由が出る */
                return;
            }
            render();
        };
        let wasRunning = !!running;
        const listener = () => {
            // 終わった時だけ、残りの件数を読み直す
            if (wasRunning && !running) {
                void load();
            }
            else {
                render();
            }
            wasRunning = !!running;
        };
        listeners.add(listener);
        if (running) {
            render();
        }
        void load();
        return () => { disposed = true; listeners.delete(listener); buttonHost?.replaceChildren(); };
    };
    return { mount, inFlux, warnIfPending, watch, minutesFor };
})();
//===END===
export {LikesOlderPanel};
