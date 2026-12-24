import {ManualBookmarkVirtualList} from '../resume/ManualBookmarkVirtualList';
import {RecordsBackup} from './RecordsBackup';
import {SendToPlaylistMenu} from './SendToPlaylistMenu';
// GENERATED FROM tools/typescript-stage1/nico-src/RecordsPanel.ts (Task1187). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require ManualBookmarkVirtualList
//@require RecordsBackup
//@require SendToPlaylistMenu
const RecordsPanel = (() => {
    const STYLE_ID = 'zenzaRecordsStyle';
    const LABEL = 'いいね・視聴の記録';
    const TABS = [
        { kind: 'like', label: 'いいね', icon: '♥', empty: 'いいねした動画がここに残ります。' },
        { kind: 'nicoru', label: 'ニコられた', icon: '☺', empty: 'ニコられた自分のコメントがここに残ります。' },
        { kind: 'watchLater', label: 'あとで見る', icon: '✚', empty: '「あとで見る」に入れた動画がここに残ります。' },
        { kind: 'history', label: '視聴履歴', icon: '◷', empty: '見た動画がここに残ります。' }
    ];
    const FILTERS = {
        like: [['', 'すべて'], ['active', 'いいね中'], ['message', 'メッセージあり'], ['gone', '解除・一覧に無い'], ['deleted', '見られない動画']],
        nicoru: [['', '新しい順'], ['count', '回数の多い順']],
        watchLater: [['', 'すべて'], ['active', '登録中'], ['resume', '見ている途中'], ['gone', '外した・一覧に無い'], ['deleted', '見られない動画']],
        history: [['', 'すべて'], ['resume', '見ている途中'], ['repeat', '2回以上見た'], ['deleted', '見られない動画']]
    };
    const css = `
    .zenzaRecordsDock{width:min(var(--zw-records-width,720px),calc(100% - 16px));background:#171e2a;border-color:#455066;font-family:sans-serif}
    .zenzaRecordsDock .znh-dock-header{flex-wrap:wrap;gap:4px 8px;padding:6px 10px 6px 12px;border-color:#303c51}
    .zenzaRecordsDock .znh-dock-header [hidden]{display:none!important}
    .zenzaRecordsDock .znh-dock-header .zwr-status{flex:1 1 0;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:11px;color:#a9b5ca}
    .zenzaRecordsDock .zwr-head-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;margin-left:auto}
    .zenzaRecords{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;font-size:14px;line-height:1.5}
    .zenzaRecords *{box-sizing:border-box}
    .zenzaRecords [hidden]{display:none!important}
    .zenzaRecords button,.zenzaRecords input,.zenzaRecords select{font:inherit;color:inherit}
    .zenzaRecords button{cursor:pointer;background:#303c51;border:1px solid #455066;border-radius:5px;padding:3px 9px}
    .zenzaRecords button:hover:not(:disabled){background:#3d4c66}
    .zenzaRecords button:disabled{opacity:.5;cursor:default}
    .zenzaRecords :is(button,input,select,a):focus-visible{outline:2px solid #8ecbff;outline-offset:1px}
    .zenzaRecords .zwr-tabs{display:flex;flex-shrink:0;border-bottom:1px solid #303c51}
    .zenzaRecords .zwr-tabs button{flex:1 1 0;min-width:0;padding:7px 2px;background:none;border:0;border-bottom:2px solid transparent;border-radius:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#b7c2d6}
    .zenzaRecords .zwr-tabs button[aria-selected=true]{color:#fff;border-bottom-color:#8ecbff}
    .zenzaRecords .zwr-tabs button[data-kind=like][aria-selected=true]{border-bottom-color:#ff7b9c}
    .zenzaRecords .zwr-count{font-size:11px;opacity:.75;margin-left:3px}
    .zenzaRecords .zwr-tools{display:flex;flex-wrap:wrap;flex-shrink:0;gap:6px;padding:8px 10px 4px}
    .zenzaRecords .zwr-tools input{flex:1 1 90px;min-width:0}
    .zenzaRecords :is(input,select){background:#101620;border:1px solid #455066;border-radius:5px;padding:4px 7px}
    .zenzaRecords .zwr-tools select{max-width:42%}
    .zenzaRecords .zwr-status{flex-shrink:0;padding:0 10px 6px;font-size:11px;color:#a9b5ca}
    .zenzaRecords .zwr-status[data-error=true]{color:#ffb4a8}
    .zenzaRecords .zwr-extra{flex-shrink:0;max-height:70%;overflow:auto;padding:0 10px 6px}
    .zenzaRecords .zwr-extra:empty{display:none}
    .zenzaRecords :is(.zwr-scroll,.zwr-extra,select){color-scheme:dark}
    .zenzaRecords .zwr-scroll{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;border-top:1px solid #303c51}
    .zenzaRecords .zwr-empty{padding:24px 16px;text-align:center;color:#a9b5ca}
    .zenzaRecords .zwr-row{display:flex;gap:9px;padding:8px 10px;border-bottom:1px solid #283246}
    .zenzaRecords .zwr-row:hover{background:#1e2736}
    .zenzaRecords .zwr-number{flex:0 0 auto;min-width:2.2em;align-self:center;text-align:right;font-size:12px;font-variant-numeric:tabular-nums;color:#a9b5ca}
    .zenzaRecords .zwr-thumb{position:relative;flex:0 0 auto;width:var(--zw-records-thumb,144px);aspect-ratio:16/9;padding:0;border:0;border-radius:4px;overflow:hidden;background:#0c1119;align-self:flex-start}
    .zenzaRecords .zwr-thumb img{display:block;width:100%;height:100%;object-fit:cover}
    .zenzaRecords .zwr-time{position:absolute;right:3px;bottom:3px;padding:0 4px;font-size:10px;line-height:1.5;border-radius:3px;background:#000b;color:#fff}
    .zenzaRecords .zwr-main{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
    .zenzaRecords .zwr-title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--zw-records-lines,2);overflow:hidden;width:100%;padding:0;border:0;background:none;text-align:left;font-size:var(--zw-records-font,15px);font-weight:700;color:#e8eefb}
    .zenzaRecords button.zwr-title:hover:not(:disabled){background:none;color:#8ecbff;text-decoration:underline}
    .zenzaRecords .zwr-meta{font-size:12px;color:#a9b5ca}
    .zenzaRecords .zwr-badge{display:inline-block;margin-right:5px;padding:0 5px;border-radius:3px;background:#3a4559;color:#dbe4f5;font-size:10px}
    .zenzaRecords .zwr-badge[data-tone=warn]{background:#5c3a34;color:#ffd6cd}
    .zenzaRecords .zwr-badge[data-tone=good]{background:#2f5440;color:#d2f5e0}
    .zenzaRecords .zwr-body{margin:2px 0;font-size:15px;color:#fff;white-space:pre-wrap}
    .zenzaRecords .zwr-message{margin:5px 0 2px;padding:5px 8px;border-left:3px solid #ff7b9c;border-radius:0 5px 5px 0;background:#241d2b;white-space:pre-wrap;user-select:text}
    .zenzaRecords details.zwr-message summary{cursor:pointer}
    .zenzaRecords .zwr-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:5px;font-size:12px}
    .zenzaRecords .zwr-actions .zwr-danger{background:#7a2f3d;border-color:#a8485a}
    .zenzaRecords .zwr-actions .zwr-ask{flex-basis:100%;color:#ffd6cd}
    .zenzaRecords .zwr-backup{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:10px 14px 16px;color-scheme:dark}
    .zenzaRecords .zwr-backup :is(h3,h4,p,fieldset){margin:0 0 8px}
    .zenzaRecords .zwr-backup h3{margin:0 0 0 6px;font-size:15px}
    .zenzaRecords .zwr-backup fieldset{margin-top:8px}
    .zenzaRecords .zwr-backup h4{font-size:14px}
    .zenzaRecords .zwr-backup p{font-size:12px;color:#c3cde0}
    .zenzaRecords .zwr-backup section{margin-top:10px;padding:10px 12px;border:1px solid #303c51;border-radius:6px;background:#1b2331}
    .zenzaRecords .zwr-backup section[data-tone=danger]{border-color:#6b4450;background:#241d2b}
    .zenzaRecords .zwr-backup fieldset{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:4px 12px;padding:8px 12px;border:1px solid #455066;border-radius:6px}
    .zenzaRecords .zwr-backup legend{padding:0 4px;font-size:12px;color:#a9b5ca}
    .zenzaRecords .zwr-backup label{display:flex;gap:6px;align-items:baseline;cursor:pointer}
    .zenzaRecords .zwr-backup .zwr-buttons{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
    .zenzaRecords .zwr-backup ul{margin:0 0 8px;padding-left:1.4em}
    .zenzaRecords .zwr-backup .zwr-danger{background:#7a2f3d;border-color:#a8485a}
    .zenzaRecords .zwr-backup .zwr-result{margin-top:10px;font-size:13px;color:#d2f5e0;white-space:pre-wrap}
    .zenzaRecords .zwr-backup .zwr-result[data-error=true]{color:#ffb4a8}
    .zenzaRecords .zwr-backup .zwr-result:empty{display:none}
  `;
    const ensureStyle = (doc) => {
        if (doc.getElementById(STYLE_ID)) {
            return;
        }
        const style = doc.createElement('style');
        style.id = STYLE_ID;
        style.textContent = css;
        doc.head.append(style);
    };
    const el = (tag, className = '', text = '') => {
        const node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text) {
            node.textContent = text;
        }
        return node;
    };
    const pad = (value) => String(value).padStart(2, '0');
    const formatDate = (value) => {
        const d = new Date(value);
        return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    const formatAgo = (value, now) => {
        const minutes = Math.floor((now - value) / 60000);
        return minutes < 1 ? 'たった今' : minutes < 60 ? `${minutes}分前` : minutes < 1440 ? `${Math.floor(minutes / 60)}時間前` :
            minutes < 43200 ? `${Math.floor(minutes / 1440)}日前` : formatDate(value).slice(0, 10);
    };
    const formatTime = (seconds) => {
        const s = Math.max(0, Math.floor(seconds)), h = Math.floor(s / 3600);
        return h ? `${h}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`;
    };
    const fold = (value) => value.normalize('NFKC').toLowerCase();
    const isGone = ({ entry }) => entry.removedAt !== null || entry.missingSince !== null;
    const isUnavailable = ({ video }) => video.status !== '' && video.status !== 'public';
    /** 検索・絞り込み・並び順。画面から切り離して確かめられるようにする。 */
    const select = (rows, query, filter, resume, options) => {
        const words = fold(query).split(/\s+/).filter(Boolean);
        const result = rows.filter(row => {
            const { entry, video } = row;
            if (filter === 'active' && isGone(row)) {
                return false;
            }
            if (filter === 'gone' ? !isGone(row) : !options.showGone && isGone(row)) {
                return false;
            }
            if (filter === 'message' && !entry.message) {
                return false;
            }
            if (filter === 'deleted' && !isUnavailable(row)) {
                return false;
            }
            if (filter === 'resume' && !resume.has(entry.videoId)) {
                return false;
            }
            if (filter === 'repeat' && (entry.views || 1) < 2) {
                return false;
            }
            if (!words.length) {
                return true;
            }
            const target = fold([video.title, video.ownerName, entry.videoId, entry.message, entry.body, entry.memo].join('\n'));
            return words.every(word => target.includes(word));
        });
        return filter === 'count' ? result.sort((a, b) => (b.entry.count || 0) - (a.entry.count || 0)) : result;
    };
    const createView = (options) => {
        const { service, getValue, setValue, openVideo, loadResume, notify = () => { } } = options;
        const flag = (key) => getValue('records.' + key) !== false;
        const size = (key, fallback) => Number(getValue('records.' + key)) || fallback;
        const mount = (dock, isVisible) => {
            ensureStyle(document);
            const root = el('div', 'zenzaRecords');
            const tabs = el('div', 'zwr-tabs');
            tabs.setAttribute('role', 'tablist');
            const tools = el('div', 'zwr-tools');
            const search = el('input');
            search.type = 'search';
            search.placeholder = '題名・投稿者・メッセージで検索';
            search.setAttribute('aria-label', '記録を検索');
            const filter = el('select');
            filter.setAttribute('aria-label', '絞り込み');
            const reload = el('button', '', '更新');
            reload.type = 'button';
            reload.title = 'ニコニコから今すぐ取得します';
            const manage = el('button', 'zwr-manage', '書き出し・読み込み・削除');
            manage.type = 'button';
            manage.title = '記憶をファイルに書き出す・ファイルから足す・まとめて消す';
            manage.hidden = !options.backup;
            tools.append(search, filter, reload, manage);
            const status = el('div', 'zwr-status');
            status.setAttribute('role', 'status');
            const extra = el('div', 'zwr-extra');
            const scroll = el('div', 'zwr-scroll');
            scroll.id = 'zenzaRecordsList';
            scroll.setAttribute('role', 'tabpanel');
            scroll.tabIndex = -1;
            const empty = el('div', 'zwr-empty');
            const listHost = el('div');
            const older = el('button', '', 'もっと古い分を取得');
            older.type = 'button';
            older.style.cssText = 'display:block;margin:10px auto';
            scroll.append(empty, listHost, older);
            const backupHost = el('div', 'zwr-backup');
            backupHost.hidden = true;
            root.append(tabs, tools, status, extra, scroll, backupHost);
            dock.append(root);
            let kind = 'like';
            let rows = [];
            /** 検索・絞り込みをした後の、今出ている行。 */
            let shownRows = [];
            let meta = { key: '' };
            let resume = new Map();
            /** 何番目の動画か。検索や絞り込みをしても変えない。 */
            let numbers = new Map();
            let loadId = 0, loaded = false, loadError = '', disposed = false;
            let disposeExtra = () => { };
            // 一覧を広くするため、操作のボタンと取得の状態は題名の行に置く
            const headActions = el('div', 'zwr-head-actions');
            const likesOlderHost = el('div');
            headActions.append(likesOlderHost);
            dock.querySelector('.znh-dock-header').append(headActions);
            const sendMenu = options.sendToPlaylist ? SendToPlaylistMenu.mount(headActions, {
                getVideos: () => {
                    const videos = shownRows.filter(row => !isUnavailable(row));
                    return {
                        videos: videos.map(({ entry, video }) => ({ videoId: entry.videoId, title: video.title, thumbnailUrl: video.thumbnailUrl })),
                        skipped: new Set(shownRows.filter(isUnavailable).map(row => row.entry.videoId)).size
                    };
                },
                send: options.sendToPlaylist
            }) : null;
            const button = (label, run, className = '') => {
                const node = el('button', className, label);
                node.type = 'button';
                node.addEventListener('click', run);
                return node;
            };
            const open = (row, time) => {
                if (getValue('records.openMode') === 'newTab') {
                    window.open('https://www.nicovideo.jp/watch/' + encodeURIComponent(row.entry.videoId) +
                        (time ? '?from=' + Math.floor(time) : ''), '_blank', 'noopener');
                    return;
                }
                openVideo(row.entry.videoId, time);
                if (flag('closeOnOpen')) {
                    options.close();
                }
            };
            const renderActions = (row, host) => {
                const { entry, video } = row;
                const act = (work, done) => {
                    for (const node of host.querySelectorAll('button')) {
                        node.disabled = true;
                    }
                    work().then(() => { notify(done); }, (error) => {
                        renderActions(row, host);
                        host.append(el('span', 'zwr-ask', error instanceof Error && error.message ? error.message : '操作に失敗しました。'));
                    });
                };
                const ask = (question, label, run) => {
                    const cancel = button('やめる', () => { renderActions(row, host); host.querySelector('button')?.focus(); });
                    host.replaceChildren(el('span', 'zwr-ask', question), button(label, run, 'zwr-danger'), cancel);
                    cancel.focus();
                };
                const forget = () => button('記録から消す', () => ask('この端末の記録から消します。元に戻せません。', '消す', () => act(() => service.forget(kind, entry.id), '記録から消しました')));
                host.replaceChildren();
                const position = resume.get(entry.videoId);
                if (position && kind !== 'nicoru' && flag('showResume')) {
                    host.append(button(`${formatTime(position)} から続きを見る`, () => open(row, position)));
                }
                if (kind === 'nicoru') {
                    const time = Math.max(0, (entry.vpos || 0) / 100 - 3);
                    host.append(button(`${formatTime((entry.vpos || 0) / 100)} のコメントを見る`, () => open(row, time)), forget());
                    return;
                }
                if (kind === 'history') {
                    host.append(forget());
                    return;
                }
                const isLike = kind === 'like';
                if (isGone(row)) {
                    host.append(button(isLike ? 'いいねし直す' : '登録し直す', () => act(() => isLike ? service.like(video) : service.addWatchLater(video, entry.memo || ''), isLike ? 'いいね！しました' : 'あとで見るに登録しました')), forget());
                    return;
                }
                const remove = () => act(() => isLike ? service.unlike(entry.videoId) : service.removeWatchLater(entry.videoId), isLike ? 'いいねを解除しました' : 'あとで見るから外しました');
                const question = isUnavailable(row) ?
                    `見られなくなった動画です。${isLike ? '解除' : '外'}すと、元に戻せないおそれがあります。` :
                    isLike ? 'いいねを解除しますか？' : 'あとで見るから外しますか？';
                const label = isLike ? 'いいね解除' : '外す';
                host.append(button(label, () => {
                    // 見られない動画は戻せないおそれがあるので、確認を省く設定でも必ず聞く
                    if (flag('confirmRemove') || isUnavailable(row)) {
                        ask(question, isLike ? '解除する' : '外す', remove);
                    }
                    else {
                        remove();
                    }
                }));
            };
            const renderMessage = (message) => {
                const mode = getValue('records.messageMode');
                if (!message || mode === 'hide') {
                    return null;
                }
                if (mode !== 'fold') {
                    return el('div', 'zwr-message', message);
                }
                const details = el('details', 'zwr-message');
                details.append(el('summary', '', 'いいねメッセージ'), document.createTextNode(message));
                return details;
            };
            const numberOf = (row) => String(numbers.get(row.entry.id) || '');
            const renderRow = (row) => {
                const { entry, video } = row, now = Date.now();
                const node = el('div', 'zwr-row');
                node.dataset.videoId = entry.videoId;
                if (flag('showNumber')) {
                    const number = el('span', 'zwr-number', numberOf(row));
                    number.dataset.id = entry.id;
                    node.append(number);
                }
                if (flag('showThumbnail')) {
                    const thumb = button('', () => open(row), 'zwr-thumb');
                    thumb.tabIndex = -1;
                    thumb.setAttribute('aria-hidden', 'true');
                    if (/^https:\/\//.test(video.thumbnailUrl)) {
                        const image = el('img');
                        image.alt = '';
                        image.loading = 'lazy';
                        image.decoding = 'async';
                        image.referrerPolicy = 'no-referrer';
                        image.addEventListener('error', () => image.remove());
                        image.src = video.thumbnailUrl;
                        thumb.append(image);
                    }
                    if (video.duration) {
                        thumb.append(el('span', 'zwr-time', formatTime(video.duration)));
                    }
                    node.append(thumb);
                }
                const main = el('div', 'zwr-main');
                const when = (value) => getValue('records.dateFormat') === 'relative' ? formatAgo(value, now) : formatDate(value);
                if (kind === 'nicoru') {
                    main.append(el('div', 'zwr-body', entry.body || '（本文なし）'));
                }
                const title = button(video.title || entry.videoId, () => open(row), 'zwr-title');
                title.title = video.title || entry.videoId;
                main.append(title);
                const info = el('div', 'zwr-meta');
                const badge = (text, tone = '') => {
                    const item = el('span', 'zwr-badge', text);
                    item.dataset.tone = tone;
                    info.append(item);
                };
                if (kind === 'nicoru') {
                    badge(`${entry.count || 1}回ニコられた`, 'good');
                }
                if ((entry.views || 1) > 1) {
                    badge(`${entry.views}回`);
                }
                if (entry.removedAt !== null) {
                    badge(kind === 'like' ? '解除済み' : '外した', 'warn');
                }
                else if (entry.missingSince !== null) {
                    badge('公式の一覧にありません', 'warn');
                }
                if (isUnavailable(row)) {
                    badge(video.status === 'deleted' ? '削除された動画' : '見られない動画', 'warn');
                }
                const parts = [flag('showOwner') ? video.ownerName : '',
                    (kind === 'like' ? 'いいね ' : kind === 'nicoru' ? '最後 ' : kind === 'watchLater' ? '登録 ' : '視聴 ') + when(entry.at)];
                info.append(document.createTextNode(parts.filter(Boolean).join('・')));
                info.title = [formatDate(entry.at),
                    entry.firstAt < entry.at ? '初回 ' + formatDate(entry.firstAt) : '',
                    entry.commentedAt ? 'コメント ' + formatDate(entry.commentedAt) : '',
                    entry.removedAt !== null ? '外した日時 ' + formatDate(entry.removedAt) : '', entry.videoId].filter(Boolean).join('\n');
                main.append(info);
                const message = renderMessage(entry.message || '');
                if (message) {
                    main.append(message);
                }
                if (entry.memo) {
                    main.append(el('div', 'zwr-meta', 'メモ: ' + entry.memo));
                }
                const actions = el('div', 'zwr-actions');
                renderActions(row, actions);
                main.append(actions);
                node.append(main);
                return node;
            };
            const list = new ManualBookmarkVirtualList(listHost, scroll, {
                key: row => row.entry.kind + row.entry.id,
                estimate: row => 112 + (row.entry.message ? 40 : 0),
                render: renderRow,
                release: () => { },
                // 確認の途中や文字の選択中に、見えなくなった行を片付けない
                pinned: node => node.contains(document.activeElement)
            });
            let disposeBackup = () => { };
            /** 一覧の代わりに、書き出し・読み込み・一括削除の画面を出す。 */
            const showBackup = (show) => {
                disposeBackup();
                disposeBackup = () => { };
                backupHost.replaceChildren();
                for (const node of [tools, status, extra, scroll]) {
                    node.hidden = show;
                }
                backupHost.hidden = !show;
                sendMenu?.close();
                headActions.hidden = show;
                if (show && options.backup) {
                    disposeBackup = RecordsBackup.mount(backupHost, { backup: options.backup, notify, back: () => {
                            showBackup(false);
                            void load(true);
                            manage.focus();
                        } });
                }
            };
            manage.addEventListener('click', () => showBackup(true));
            const updateStatus = () => {
                const syncing = service.isSyncing(kind), error = loadError || service.errorOf(kind);
                reload.disabled = syncing || !service.enabled(kind);
                older.hidden = kind !== 'nicoru' || !meta.olderCursor;
                older.disabled = syncing;
                status.dataset.error = String(!syncing && !!error);
                // 長い知らせは題名の行に入りきらないので、一覧の上に1行使って出す
                if (service.enabled(kind) && (syncing || !error)) {
                    headActions.before(status);
                }
                else {
                    tools.after(status);
                }
                status.textContent = !service.enabled(kind) ? 'この種類の記録は上級者設定で OFF になっています。' :
                    syncing ? 'ニコニコから取得しています…' : error ||
                        (meta.lastSuccessAt ? `最後に取得: ${formatAgo(meta.lastSuccessAt, Date.now())}` : 'まだ取得していません');
            };
            const updateList = (reset = false) => {
                const shown = select(rows, search.value, filter.value, resume, { showGone: flag('showGone') });
                const order = select(rows, '', filter.value === 'count' ? 'count' : '', resume, { showGone: flag('showGone') });
                numbers = new Map(order.map((row, index) => [row.entry.id, index + 1]));
                shownRows = shown;
                list.setItems(shown, reset);
                // 新しい動画が増えると、出ている行の番号もずれる
                for (const node of listHost.querySelectorAll('.zwr-number')) {
                    node.textContent = String(numbers.get(node.dataset.id) || '');
                }
                const tab = TABS.find(item => item.kind === kind);
                empty.hidden = shown.length > 0;
                empty.textContent = !loaded ? (loadError ? '' : '読み込み中…') : rows.length ? '条件に合う記録はありません。' : tab.empty;
            };
            const updateCounts = () => {
                service.counts().then(counts => {
                    if (disposed) {
                        return;
                    }
                    for (const node of tabs.querySelectorAll('button')) {
                        node.querySelector('.zwr-count').textContent = String(counts[node.dataset.kind] || 0);
                    }
                }).catch(() => { });
            };
            const load = async (reset = false) => {
                const id = ++loadId;
                try {
                    const [result, points] = await Promise.all([service.list(kind),
                        kind === 'nicoru' ? new Map() : loadResume().catch(() => new Map())]);
                    if (id !== loadId || disposed || !isVisible()) {
                        return;
                    }
                    rows = result.rows;
                    meta = result.meta;
                    resume = points;
                    loadError = '';
                    loaded = true;
                }
                catch (error) {
                    if (id !== loadId || disposed) {
                        return;
                    }
                    loadError = error instanceof Error && error.kind ? error.message : '記録を読み込めませんでした。';
                }
                updateList(reset);
                updateStatus();
                updateCounts();
            };
            const mountExtra = () => {
                disposeExtra();
                extra.replaceChildren();
                disposeExtra = kind === 'like' && options.mountLikesOlder ? options.mountLikesOlder(extra, likesOlderHost) : () => { };
            };
            const refreshIfOld = () => {
                const minutes = Number(getValue('records.refreshOnOpen') ?? 5);
                if (minutes < 0) {
                    return;
                }
                // 失敗の理由は状態の行に出る
                service.syncIfDue(kind, minutes * 60000).catch(() => { });
            };
            const selectTab = (next) => {
                showBackup(false);
                kind = next;
                rows = [];
                meta = { key: '' };
                loaded = false;
                loadError = '';
                search.value = '';
                filter.replaceChildren(...FILTERS[kind].map(([value, label]) => {
                    const option = el('option', '', label);
                    option.value = value;
                    return option;
                }));
                for (const node of tabs.querySelectorAll('button')) {
                    const active = node.dataset.kind === kind;
                    node.setAttribute('aria-selected', String(active));
                    node.tabIndex = active ? 0 : -1;
                }
                updateList(true);
                updateStatus();
                mountExtra();
                void load(true);
                refreshIfOld();
            };
            const chooseTab = (next) => {
                setValue('records.lastTab', next);
                selectTab(next);
            };
            for (const tab of TABS) {
                const node = button('', () => { if (kind !== tab.kind || !backupHost.hidden) {
                    chooseTab(tab.kind);
                } });
                node.setAttribute('role', 'tab');
                node.setAttribute('aria-controls', scroll.id);
                node.dataset.kind = tab.kind;
                const icon = el('span', '', tab.icon + ' ');
                icon.setAttribute('aria-hidden', 'true');
                node.append(icon, tab.label, el('span', 'zwr-count'));
                tabs.append(node);
            }
            tabs.addEventListener('keydown', event => {
                const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                const nodes = [...tabs.querySelectorAll('button')];
                const index = nodes.indexOf(event.target);
                if (!step || index < 0) {
                    return;
                }
                event.preventDefault();
                const next = nodes[(index + step + nodes.length) % nodes.length];
                next.focus();
                next.click();
            });
            let searchTimer;
            search.addEventListener('input', () => {
                clearTimeout(searchTimer);
                searchTimer = setTimeout(() => updateList(true), 150);
            });
            filter.addEventListener('change', () => updateList(true));
            reload.addEventListener('click', () => { service.sync(kind).catch(() => { }); });
            older.addEventListener('click', () => { service.syncOlderNicoru().catch(() => { }); });
            const unsubscribe = service.subscribe(changed => {
                if (!isVisible() || disposed) {
                    return;
                }
                if (changed !== kind) {
                    updateCounts();
                    return;
                }
                updateStatus();
                if (!service.isSyncing(kind)) {
                    void load();
                }
            });
            return {
                open() {
                    dock.style.setProperty('--zw-records-width', size('panelWidth', 720) + 'px');
                    dock.style.setProperty('--zw-records-thumb', size('thumbnailWidth', 144) + 'px');
                    dock.style.setProperty('--zw-records-font', size('titleFontSize', 15) + 'px');
                    dock.style.setProperty('--zw-records-lines', String(size('titleLines', 2)));
                    const first = getValue('records.defaultTab');
                    const wanted = first === 'last' || !first ? getValue('records.lastTab') : first;
                    for (const node of tabs.querySelectorAll('button')) {
                        node.hidden = !flag(node.dataset.kind + '.showTab');
                    }
                    const shown = TABS.filter(tab => flag(tab.kind + '.showTab'));
                    selectTab((shown.find(tab => tab.kind === wanted) || shown[0] || TABS[0]).kind);
                },
                // 閉じている間は記録を持ち続けない
                closed() {
                    loadId++;
                    showBackup(false);
                    rows = [];
                    shownRows = [];
                    resume = new Map();
                    numbers = new Map();
                    list.setItems([], true);
                    disposeExtra();
                    extra.replaceChildren();
                },
                focusTarget: () => tabs.querySelector('[aria-selected=true]'),
                dispose() {
                    disposed = true;
                    clearTimeout(searchTimer);
                    unsubscribe();
                    list.dispose();
                    disposeBackup();
                    disposeExtra();
                    sendMenu?.dispose();
                    headActions.remove();
                    status.remove();
                    root.remove();
                }
            };
        };
        return { label: LABEL, className: 'zenzaRecordsDock', mount };
    };
    return { createView, select };
})();
//===END===
export {RecordsPanel};
