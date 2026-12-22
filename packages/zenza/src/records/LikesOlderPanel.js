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
    .zenzaRecords .zenzaLikesOlder button.zlo-danger{background:#7a2f3d;border-color:#a8485a}
  `;
    let running = null;
    let result = null;
    let warned = false;
    const listeners = new Set();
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
    const start = async (action, { service, getValue, notify }) => {
        if (running) {
            return;
        }
        const current = running = { action, abort: new AbortController(), progress: null };
        result = null;
        changed();
        try {
            const options = {
                userId: await service.getUserId(), signal: current.abort.signal,
                maxRemove: maxOf(getValue), interval: Math.max(1000, Number(getValue('records.likesOlder.interval')) || 1000),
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
            result = { reason: 'error', collected: 0, removed: 0, restored: 0, pending: 0, failed: [], orderKept: true, error };
        }
        finally {
            running = null;
            changed();
            service.sync('like').catch(() => { });
        }
    };
    /** 前に途中で止まっていたら、動画を開いた時に1回だけ知らせる。 */
    const warnIfPending = async (service, notify) => {
        if (warned) {
            return;
        }
        warned = true;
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
    /** 「いいね」タブの一覧の上に置く。戻り値で片付ける（実行中の処理は続く）。 */
    const mount = (host, options) => {
        const { service, getValue } = options;
        if (!document.getElementById(STYLE_ID)) {
            const style = el('style', css);
            style.id = STYLE_ID;
            document.head.append(style);
        }
        let disposed = false, confirming = false, userId = '';
        let state = { pending: 0, failed: [] }, elsewhere = false;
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
                '終わるまで、このタブを開いたままにしてください。途中で閉じた時は、次にここを開くと元に戻せます。'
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
            const box = el('div', '', 'zenzaLikesOlder');
            if (running) {
                const current = running, progress = current.progress;
                const text = el('p', progressText(current));
                text.setAttribute('role', 'status');
                const bar = el('progress');
                if (progress?.phase === 'restoring') {
                    bar.max = Math.max(1, progress.restored + progress.pending);
                    bar.value = progress.restored;
                }
                box.append(text, bar, el('p', '終わるまで、このタブを閉じないでください。パネルは閉じても続きます。'));
                if (current.action === 'run' && !current.abort.signal.aborted &&
                    (!progress || progress.phase === 'reading' || progress.phase === 'removing')) {
                    box.append(buttons(button('中止して元に戻す', () => { current.abort.abort(); changed(); })));
                }
            }
            else if (elsewhere) {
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
                    if (!result && !state.failed.length) {
                        box.classList.add('is-idle');
                    }
                    box.append(button('50件より前のいいねを取得…', () => { confirming = true; render(); }));
                }
                else if (!box.childNodes.length) {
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
        return () => { disposed = true; listeners.delete(listener); };
    };
    return { mount, inFlux, warnIfPending, minutesFor };
})();
//===END===
export {LikesOlderPanel};
