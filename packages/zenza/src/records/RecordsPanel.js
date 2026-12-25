import {ManualBookmarkDock} from '../resume/ManualBookmarkDock';
import {ManualBookmarkVirtualList} from '../resume/ManualBookmarkVirtualList';
import {RecordsBackup} from './RecordsBackup';
import {SendToPlaylistMenu} from './SendToPlaylistMenu';
// GENERATED FROM tools/typescript-stage1/nico-src/RecordsPanel.ts (Task1187). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require ManualBookmarkDock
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
        nicoru: [['', 'すべて'], ['deleted', '見られない動画']],
        watchLater: [['', 'すべて'], ['active', '登録中'], ['resume', '見ている途中'], ['gone', '外した・一覧に無い'], ['deleted', '見られない動画']],
        history: [['', 'すべて'], ['resume', '見ている途中'], ['repeat', '2回以上見た'], ['deleted', '見られない動画']]
    };
    /** 配置。side は操作を左に置き、一覧を2列にする。 */
    const LAYOUTS = [
        { id: 'side', label: '操作を左に、一覧を2列', icon: 'M1 2h3v12H1zM6 2h4v5H6zM11 2h4v5h-4zM6 9h4v5H6zM11 9h4v5h-4z' },
        { id: 'list', label: '1列のリスト', icon: 'M1 2h4v3H1zM6 3h9v1H6zM1 6.5h4v3H1zM6 7.5h9v1H6zM1 11h4v3H1zM6 12h9v1H6z' },
        { id: 'table', label: '表', icon: 'M1 2h14v2H1zM1 5h14v1H1zM1 8h14v1H1zM1 11h14v1H1zM1 14h14v1H1z' },
        { id: 'cards', label: 'カード', icon: 'M1 2h6v5H1zM9 2h6v5H9zM1 9h6v5H1zM9 9h6v5H9z' }
    ];
    const AT_LABELS = { like: 'いいねした日', nicoru: 'ニコられた日', watchLater: '登録した日', history: '視聴した日' };
    const UNIT_LABELS = {
        date: ['新しい順', '古い順'], number: ['多い順', '少ない順'], length: ['長い順', '短い順'], name: ['名前の逆順', '名前順']
    };
    /** 並べ替えの項目。値が無い（null）動画は、どちら向きでも最後に置く。 */
    const SORTS = [
        { key: 'at', label: '', unit: 'date', value: ({ entry }) => entry.at },
        { key: 'view', label: '再生', unit: 'number', value: ({ video }) => video.viewCount ?? null },
        { key: 'comment', label: 'コメント', unit: 'number', value: ({ video }) => video.commentCount ?? null },
        { key: 'mylist', label: 'マイリスト', unit: 'number', value: ({ video }) => video.mylistCount ?? null },
        { key: 'like', label: 'いいね数', unit: 'number', value: ({ video }) => video.likeCount ?? null },
        { key: 'posted', label: '投稿日', unit: 'date', value: ({ video }) => video.registeredAt },
        { key: 'length', label: '長さ', unit: 'length', value: ({ video }) => video.duration || null },
        { key: 'title', label: '題名', unit: 'name', value: ({ video }) => video.title || null },
        { key: 'count', label: 'ニコられた回数', unit: 'number', only: 'nicoru', value: ({ entry }) => entry.count || 1 },
        { key: 'views', label: '見た回数', unit: 'number', only: 'history', value: ({ entry }) => entry.views || 1 }
    ];
    const parseSort = (value, kind) => {
        const [key, direction] = String(value || '').split(':');
        const found = SORTS.find(item => item.key === key && (!item.only || item.only === kind));
        return found ? { key: found.key, asc: direction === 'asc' } : { key: 'at', asc: false };
    };
    const css = `
    .zenzaRecordsDock{width:min(var(--zw-records-width,1100px),var(--zw-records-room,calc(100% - 16px)));background:#171e2a;border-color:#455066;font-family:sans-serif}
    .zenzaRecordsDock.zenzaRecordsDock .znh-dock-header{display:none}
    .zenzaRecords{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;min-width:0;color:#eee;font-size:14px;line-height:1.5}
    .zenzaRecords *{box-sizing:border-box}
    .zenzaRecords [hidden]{display:none!important}
    .zenzaRecords button,.zenzaRecords input,.zenzaRecords select{font:inherit;color:inherit}
    .zenzaRecords button{cursor:pointer;background:#303c51;border:1px solid #455066;border-radius:5px;padding:3px 9px}
    .zenzaRecords button:hover:not(:disabled){background:#3d4c66}
    .zenzaRecords button:disabled{opacity:.5;cursor:default}
    .zenzaRecords :is(button,input,select,a):focus-visible{outline:2px solid #8ecbff;outline-offset:1px}
    .zenzaRecords .zwr-nav{display:flex;flex-wrap:wrap;flex-shrink:0;align-items:center;gap:5px 6px;padding:5px 10px;border-bottom:1px solid #303c51}
    .zenzaRecords .zwr-tabs{display:flex;flex:0 1 auto;min-width:0}
    .zenzaRecords .zwr-tabs button{flex:0 1 auto;min-width:0;padding:4px 9px;background:none;border:0;border-bottom:2px solid transparent;border-radius:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#b7c2d6}
    .zenzaRecords .zwr-tabs button[aria-selected=true]{color:#fff;border-bottom-color:#8ecbff}
    .zenzaRecords .zwr-tabs button[data-kind=like][aria-selected=true]{border-bottom-color:#ff7b9c}
    .zenzaRecords .zwr-count{font-size:11px;opacity:.75;margin-left:3px}
    .zenzaRecords .zwr-tools{display:flex;flex:1 1 100%;order:3;align-items:center;gap:6px;min-width:0;font-size:13px}
    .zenzaRecords[data-line=one] .zwr-tools{flex:1 1 0;order:0}
    .zenzaRecords .zwr-tools input{flex:1 1 90px;min-width:60px}
    .zenzaRecords .zwr-field{display:flex;gap:4px;min-width:0}
    .zenzaRecords .zwr-field>span{display:none;font-size:11px;color:#a9b5ca}
    .zenzaRecords .zwr-sort button{white-space:nowrap}
    .zenzaRecords .zwr-reload{white-space:nowrap}
    .zenzaRecords[data-line=one] .zwr-tools .zwr-status:not([data-busy=true]){display:none}
    .zenzaRecords[data-size=narrow] .zwr-tools{flex-wrap:wrap}
    .zenzaRecords[data-size=narrow] .zwr-tools .zwr-status:not([data-busy=true]){display:none}
    .zenzaRecords[data-size=narrow] .zwr-field{flex:0 0 auto}
    .zenzaRecords[data-size=narrow] .zwr-tabs{flex:1 1 auto}
    .zenzaRecords[data-size=narrow] .zwr-tabs button{flex:1 1 auto;padding-inline:4px}
    .zenzaRecords[data-size=narrow] .zwr-tabs [aria-hidden]{display:none}
    .zenzaRecords[data-layout=cards] .zwr-sort,.zenzaRecords[data-layout=table][data-size=wide] .zwr-sort{display:none}
    .zenzaRecords .zwr-actions-bar{display:flex;flex:0 0 auto;align-items:center;gap:6px;margin-left:auto}
    .zenzaRecords .zwr-layouts{display:flex}
    .zenzaRecords .zwr-layouts button{display:grid;place-items:center;padding:4px 6px;border-radius:0;margin-left:-1px;color:#b7c2d6}
    .zenzaRecords .zwr-layouts button:first-child{border-radius:5px 0 0 5px;margin-left:0}
    .zenzaRecords .zwr-layouts button:last-child{border-radius:0 5px 5px 0}
    .zenzaRecords .zwr-layouts button[aria-pressed=true]{background:#2f6fae;border-color:#5a9bdc;color:#fff}
    .zenzaRecords .zwr-layouts svg{display:block;width:15px;height:16px;fill:currentColor}
    .zenzaRecords .zwr-more{position:relative}
    .zenzaRecords .zwr-more-popup{position:absolute;z-index:9;top:calc(100% + 4px);right:0;display:grid;gap:6px;width:max-content;padding:8px;background:#22304a;border:1px solid #5a6d8f;border-radius:7px;box-shadow:0 6px 20px #000a}
    .zenzaRecords .zwr-more-popup button{width:100%;text-align:left}
    .zenzaRecords .zwr-chips{display:flex;flex-shrink:0;gap:5px;padding:5px 10px;overflow-x:auto;border-bottom:1px solid #303c51;scrollbar-width:thin}
    .zenzaRecords .zwr-chips button{flex:none;padding:0 10px;border-radius:12px;background:none;font-size:12px;white-space:nowrap}
    .zenzaRecords .zwr-chips button[aria-pressed=true]{background:#2f6fae;border-color:#5a9bdc;color:#fff}
    .zenzaRecords .zwr-content{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;min-height:0}
    .zenzaRecords[data-arrange=side]{flex-direction:row}
    .zenzaRecords[data-arrange=side] .zwr-nav{flex-flow:column nowrap;align-items:stretch;gap:9px;width:212px;padding:8px;border:0;border-right:1px solid #303c51;background:#1b2331}
    .zenzaRecords[data-arrange=side] .zwr-tabs{flex-direction:column}
    .zenzaRecords[data-arrange=side] .zwr-tabs button{display:flex;gap:5px;align-items:baseline;border:0;border-left:3px solid transparent;text-align:left}
    .zenzaRecords[data-arrange=side] .zwr-tabs button[aria-selected=true]{background:#2a364a;border-left-color:#8ecbff}
    .zenzaRecords[data-arrange=side] .zwr-tabs button[data-kind=like][aria-selected=true]{border-left-color:#ff7b9c}
    .zenzaRecords[data-arrange=side] .zwr-tabs .zwr-count{margin-left:auto}
    .zenzaRecords[data-arrange=side] .zwr-tools{flex:0 0 auto;order:0;flex-direction:column;align-items:stretch}
    .zenzaRecords[data-arrange=side] .zwr-tools input{flex:none}
    .zenzaRecords[data-arrange=side] .zwr-field{flex-wrap:wrap}
    .zenzaRecords[data-arrange=side] .zwr-field>span{display:block;flex:1 0 100%;margin-bottom:-3px}
    .zenzaRecords[data-arrange=side] .zwr-field :is(select,button){flex:0 0 auto;max-width:none;min-width:0;padding-inline:5px}
    .zenzaRecords[data-arrange=side] .zwr-field select{flex:1 1 90px}
    .zenzaRecords[data-arrange=side] .zwr-actions-bar{flex-direction:column;align-items:stretch;margin:auto 0 0}
    .zenzaRecords[data-arrange=side] .zwr-layouts button{flex:1}
    .zenzaRecords[data-arrange=side] .zwSendMenu{margin:0}
    .zenzaRecords[data-arrange=side] .zw-send-open{width:100%}
    .zenzaRecords[data-arrange=side] .zwSendMenu .zw-send-popup{top:auto;bottom:calc(100% + 4px);right:auto;left:0}
    .zenzaRecords[data-arrange=side] .zwr-more-open{display:none}
    .zenzaRecords[data-arrange=side] .zwr-more-popup.zwr-more-popup{position:static;display:grid!important;width:auto;padding:0;border:0;background:none;box-shadow:none}
    .zenzaRecords[data-arrange=side] .zwr-more-popup button{font-size:12px;text-align:center;padding-inline:4px}
    .zenzaRecords[data-arrange=side] .zwr-more-popup .zlo-idle{display:block}
    .zenzaRecords :is(input,select){background:#101620;border:1px solid #455066;border-radius:5px;padding:4px 7px}
    .zenzaRecords .zwr-tools select{max-width:170px}
    .zenzaRecords[data-line=one] .zwr-tools select{max-width:96px}
    .zenzaRecords .zwr-status{flex-shrink:0;font-size:11px;color:#a9b5ca}
    .zenzaRecords .zwr-content>.zwr-status{padding:6px 10px}
    .zenzaRecords .zwr-status[data-error=true]{color:#ffb4a8}
    .zenzaRecords .zwr-extra{flex-shrink:0;max-height:70%;overflow:auto;padding:6px 10px}
    .zenzaRecords .zwr-extra:empty{display:none}
    .zenzaRecords :is(.zwr-scroll,.zwr-extra,select){color-scheme:dark}
    .zenzaRecords .zwr-scroll{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain}
    .zenzaRecords .zwr-empty{padding:24px 16px;text-align:center;color:#a9b5ca}
    .zenzaRecords .zwr-row{position:relative;display:flex;gap:9px;min-width:0;padding:5px 10px;border-bottom:1px solid #283246}
    .zenzaRecords .zwr-row:hover{background:#1e2736}
    .zenzaRecords .zwr-number{flex:0 0 auto;min-width:2.2em;align-self:center;text-align:right;font-size:12px;font-variant-numeric:tabular-nums;color:#a9b5ca}
    .zenzaRecords .zwr-thumb{position:relative;display:block;text-decoration:none;flex:0 0 auto;width:calc(var(--zw-records-thumb,144px)*.78);aspect-ratio:16/9;padding:0;border:0;border-radius:4px;overflow:hidden;background:#0c1119;align-self:flex-start}
    .zenzaRecords .zwr-thumb img{display:block;width:100%;height:100%;object-fit:cover}
    .zenzaRecords .zwr-thumb>span{position:absolute;padding:0 4px;font-size:10px;line-height:1.5;border-radius:3px;background:#000b;color:#fff}
    .zenzaRecords .zwr-thumb>.zwr-time{right:3px;bottom:3px}
    .zenzaRecords .zwr-thumb>.zwr-number{left:3px;bottom:3px;min-width:0}
    .zenzaRecords .zwr-thumb>.zwr-liked{left:3px;top:3px;font-size:12px;line-height:1.35;color:#ff6b8f}
    .zenzaRecords .zwr-thumb>.zwr-progress{left:0;bottom:0;height:3px;padding:0;border-radius:0;background:#ff5470}
    .zenzaRecords .zwr-main{flex:1 1 0;min-width:0;overflow-wrap:anywhere}
    .zenzaRecords .zwr-title{display:-webkit-box;text-decoration:none;-webkit-box-orient:vertical;-webkit-line-clamp:var(--zw-records-lines,1);overflow:hidden;width:100%;padding:0;border:0;background:none;text-align:left;font-size:var(--zw-records-font,15px);font-weight:bold;line-height:1.4;color:#f3f6fc}
    .zenzaRecords .zwr-title:hover{color:#8ecbff;text-decoration:underline}
    .zenzaRecords .zwr-meta{font-size:12px;color:#a9b5ca}
    .zenzaRecords .zwr-stats{display:flex;flex-wrap:wrap;gap:0 9px;font-size:12px;font-variant-numeric:tabular-nums;color:#cdd7e8}
    .zenzaRecords .zwr-stats span{white-space:nowrap}
    .zenzaRecords .zwr-row>.zwr-stats{display:grid;grid-template-columns:76px 72px;flex:none;align-content:center}
    .zenzaRecords .zwr-badge{display:inline-block;margin-right:5px;padding:0 5px;border-radius:3px;background:#3a4559;color:#dbe4f5;font-size:10px}
    .zenzaRecords .zwr-badge[data-tone=warn]{background:#5c3a34;color:#ffd6cd}
    .zenzaRecords .zwr-badge[data-tone=good]{background:#2f5440;color:#d2f5e0}
    .zenzaRecords .zwr-body{margin:0 0 2px;font-size:14px;color:#fff;white-space:pre-wrap}
    .zenzaRecords .zwr-message{margin-top:2px;padding:0 8px;border-left:3px solid #ff7b9c;border-radius:0 5px 5px 0;background:#241d2b;font-size:12px;white-space:pre-wrap;user-select:text}
    .zenzaRecords div.zwr-message{cursor:pointer}
    .zenzaRecords div.zwr-message:not([aria-expanded=true]){white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .zenzaRecords div.zwr-message:focus-visible{outline:2px solid #8ecbff}
    .zenzaRecords details.zwr-message summary{cursor:pointer}
    .zenzaRecords .zwr-actions{position:absolute;z-index:1;right:6px;bottom:5px;display:flex;flex-wrap:wrap;gap:5px;align-items:center;max-width:calc(100% - 12px);font-size:12px;opacity:0;pointer-events:none}
    .zenzaRecords .zwr-actions button{padding:1px 8px;box-shadow:0 1px 6px #0008}
    .zenzaRecords :is(.zwr-row:hover,.zwr-row:focus-within)>.zwr-actions,.zenzaRecords .zwr-actions[data-ask]{opacity:1;pointer-events:auto}
    .zenzaRecords .zwr-actions[data-ask]{z-index:2;padding:5px 7px;border:1px solid #a8485a;border-radius:6px;background:#2b1a21}
    .zenzaRecords .zwr-actions .zwr-danger{background:#7a2f3d;border-color:#a8485a}
    .zenzaRecords .zwr-actions .zwr-ask{color:#ffd6cd}
    .zenzaRecords[data-layout=list][data-size=wide] .zwr-actions:not([data-ask]){position:static;flex:none;align-self:center;opacity:1;pointer-events:auto}
    .zenzaRecords[data-layout=list][data-size=wide] .zwr-actions:not([data-ask]) button{box-shadow:none}
    @media(hover:none){.zenzaRecords:not([data-layout=list][data-size=wide]) .zwr-row{flex-wrap:wrap}.zenzaRecords:not([data-layout=list][data-size=wide]) .zwr-actions:not([data-ask]){position:static;flex:1 0 100%;opacity:1;pointer-events:auto;transform:none}}
    .zenzaRecords .zwr-line{display:grid;grid-template-columns:repeat(var(--zw-records-columns,2),minmax(0,1fr))}
    .zenzaRecords[data-layout=side] .zwr-row{gap:8px;padding:6px 8px;border-right:1px solid #283246}
    .zenzaRecords[data-layout=side] .zwr-thumb{width:calc(var(--zw-records-thumb,144px)*.89)}
    .zenzaRecords .zwr-foot{display:flex;flex-wrap:wrap;align-items:flex-start;gap:0 8px}
    .zenzaRecords .zwr-foot>.zwr-meta{white-space:nowrap}
    .zenzaRecords .zwr-foot>.zwr-message{flex:1 1 90px;min-width:0;margin:0}
    .zenzaRecords[data-layout=cards] .zwr-line{gap:8px;padding:4px 8px}
    .zenzaRecords[data-layout=cards][data-layout] .zwr-row{flex-direction:column;flex-wrap:nowrap;gap:3px;padding:4px;border:0;border-radius:5px}
    .zenzaRecords[data-layout=cards] .zwr-thumb{width:100%}
    .zenzaRecords[data-layout=cards] .zwr-main{flex:none;width:100%}
    .zenzaRecords[data-layout=cards] .zwr-row>.zwr-number{align-self:flex-start;min-width:0}
    .zenzaRecords[data-layout=cards] .zwr-title{-webkit-line-clamp:calc(var(--zw-records-lines,1) + 1);font-size:calc(var(--zw-records-font,15px) - 1px)}
    .zenzaRecords[data-layout=cards] :is(.zwr-meta,.zwr-stats){font-size:11px}
    .zenzaRecords[data-layout=cards] .zwr-stats{gap:0 7px}
    .zenzaRecords[data-layout=cards] .zwr-actions{top:8px;right:8px;bottom:auto}
    .zenzaRecords[data-layout=table] .zwr-row{align-items:center;padding:3px 10px}
    .zenzaRecords[data-layout=table] .zwr-thumb{width:calc(var(--zw-records-thumb,144px)*.54);align-self:center}
    .zenzaRecords[data-layout=table] .zwr-title{-webkit-line-clamp:1;font-size:calc(var(--zw-records-font,15px) - 1px)}
    .zenzaRecords[data-layout=table] .zwr-body{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .zenzaRecords[data-layout=table] .zwr-sub{display:flex;gap:8px;align-items:baseline;min-width:0}
    .zenzaRecords[data-layout=table] .zwr-sub>.zwr-meta{flex:0 1 auto;min-width:0;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .zenzaRecords[data-layout=table] .zwr-sub>.zwr-message{flex:0 1 auto;min-width:3em;margin:0}
    .zenzaRecords[data-layout=table] .zwr-actions{bottom:auto;top:50%;transform:translateY(-50%)}
    .zenzaRecords .zwr-cell{flex:none;width:68px;text-align:right;font-size:13px;font-variant-numeric:tabular-nums}
    .zenzaRecords .zwr-cell[data-column=length]{width:56px}
    .zenzaRecords .zwr-cell[data-column=posted]{width:76px}
    .zenzaRecords .zwr-cell[data-column=at]{width:96px}
    .zenzaRecords:not([data-size=wide]) .zwr-cell:is([data-column=mylist],[data-column=length]),
    .zenzaRecords[data-size=narrow] .zwr-cell:is([data-column=comment],[data-column=like],[data-column=posted]){display:none}
    .zenzaRecords .zwr-columns{position:sticky;top:0;z-index:3;display:flex;gap:9px;padding:0 10px;border-bottom:1px solid #303c51;background:#202a3b}
    .zenzaRecords .zwr-columns button{padding:3px 0;border:0;border-radius:0;background:none;font-size:12px;white-space:nowrap;color:#b7c2d6}
    .zenzaRecords .zwr-columns button:hover:not(:disabled){background:none;color:#fff}
    .zenzaRecords .zwr-columns button[aria-pressed=true]{color:#8ecbff}
    .zenzaRecords .zwr-columns .zwr-cell[data-column=title]{flex:1 1 auto;width:auto;text-align:left}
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
    const watchUrl = (videoId) => 'https://www.nicovideo.jp/watch/' + encodeURIComponent(videoId);
    const pad = (value) => String(value).padStart(2, '0');
    const formatDate = (value) => {
        const d = new Date(value);
        return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    /** 狭い所向け。今年の分は年を省く。 */
    const formatShort = (value, now) => {
        const text = formatDate(value);
        return text.slice(0, 4) === String(new Date(now).getFullYear()) ? text.slice(5) : text.slice(0, 10);
    };
    const formatDay = (value) => formatDate(value).slice(2, 10);
    const formatCount = (value) => {
        const short = (n) => n < 100 ? String(Math.floor(n * 10) / 10) : String(Math.floor(n));
        return value < 10000 ? value.toLocaleString('ja-JP') : value < 1e8 ? short(value / 1e4) + '万' : short(value / 1e8) + '億';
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
        return options.sort ? sortRows(result, options.sort) : result;
    };
    /** 同じ値どうしは、元の並び（新しい順）を保つ。 */
    const sortRows = (rows, sort) => {
        const item = SORTS.find(entry => entry.key === sort.key) || SORTS[0];
        const collator = new Intl.Collator('ja', { numeric: true });
        const direction = sort.asc ? 1 : -1;
        return rows.map(row => ({ row, value: item.value(row) })).sort((a, b) => {
            if (a.value === null || b.value === null) {
                return a.value === b.value ? 0 : a.value === null ? 1 : -1;
            }
            return direction * (typeof a.value === 'number' && typeof b.value === 'number' ? a.value - b.value :
                collator.compare(String(a.value), String(b.value)));
        }).map(({ row }) => row);
    };
    const createView = (options) => {
        const { service, getValue, setValue, openVideo, loadResume, notify = () => { } } = options;
        const flag = (key) => getValue('records.' + key) !== false;
        const size = (key, fallback) => Number(getValue('records.' + key)) || fallback;
        const mount = (dock, isVisible) => {
            ensureStyle(document);
            const root = el('div', 'zenzaRecords');
            const nav = el('div', 'zwr-nav');
            const tabs = el('div', 'zwr-tabs');
            tabs.setAttribute('role', 'tablist');
            const tools = el('div', 'zwr-tools');
            const search = el('input');
            search.type = 'search';
            search.placeholder = '題名・投稿者・メッセージで検索';
            search.setAttribute('aria-label', '記録を検索');
            const field = (label, className, ...nodes) => {
                const node = el('div', 'zwr-field ' + className);
                node.append(el('span', '', label), ...nodes);
                return node;
            };
            const filter = el('select');
            filter.setAttribute('aria-label', '絞り込み');
            const sortSelect = el('select');
            sortSelect.setAttribute('aria-label', '並べ替え');
            const sortDirection = el('button');
            sortDirection.type = 'button';
            sortDirection.title = '向きを逆にする';
            const reload = el('button', 'zwr-reload', '更新');
            reload.type = 'button';
            reload.title = 'ニコニコから今すぐ取得します';
            const manage = el('button', 'zwr-manage', '書き出し・読み込み・削除');
            manage.type = 'button';
            manage.title = '記憶をファイルに書き出す・ファイルから足す・まとめて消す';
            manage.hidden = !options.backup;
            tools.append(search, field('絞り込み', 'zwr-filter', filter), field('並べ替え', 'zwr-sort', sortSelect, sortDirection), reload);
            const status = el('div', 'zwr-status');
            status.setAttribute('role', 'status');
            const actionsBar = el('div', 'zwr-actions-bar');
            const chips = el('div', 'zwr-chips');
            chips.setAttribute('role', 'group');
            chips.setAttribute('aria-label', '並べ替え');
            const extra = el('div', 'zwr-extra');
            const scroll = el('div', 'zwr-scroll');
            scroll.id = 'zenzaRecordsList';
            scroll.setAttribute('role', 'tabpanel');
            scroll.tabIndex = -1;
            const columns = el('div', 'zwr-columns');
            const empty = el('div', 'zwr-empty');
            const listHost = el('div');
            const older = el('button', '', 'もっと古い分を取得');
            older.type = 'button';
            older.style.cssText = 'display:block;margin:10px auto';
            scroll.append(columns, empty, listHost, older);
            const content = el('div', 'zwr-content');
            const backupHost = el('div', 'zwr-backup');
            backupHost.hidden = true;
            nav.append(tabs, tools, actionsBar);
            content.append(chips, extra, scroll, backupHost);
            root.append(nav, content);
            dock.append(root);
            let kind = 'like';
            let rows = [];
            /** 検索・絞り込みをした後の、今出ている行。 */
            let shownRows = [];
            let meta = { key: '' };
            let resume = new Map();
            /** 何番目の動画か。検索や絞り込みをしても変えない。 */
            let numbers = new Map();
            /** 今いいねしている動画。「いいね」以外のタブで♥を付ける。 */
            let liked = new Set();
            let sort = { key: 'at', asc: false };
            let layout = 'side';
            let columnCount = 1;
            /** 確認の途中に届いた変更を、確認が終わってから出す。 */
            let stale = false;
            /** 開いている間に読んだタブの記録。戻った時は、読み直しを待たずに出す。 */
            const cache = new Map();
            let loadId = 0, loaded = false, loadError = '', disposed = false;
            let disposeExtra = () => { };
            const layoutBox = el('div', 'zwr-layouts');
            layoutBox.setAttribute('role', 'group');
            layoutBox.setAttribute('aria-label', '一覧の配置');
            for (const item of LAYOUTS) {
                const node = el('button');
                node.type = 'button';
                node.dataset.layout = item.id;
                node.title = '配置: ' + item.label;
                node.setAttribute('aria-label', node.title);
                const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                svg.setAttribute('viewBox', '0 0 16 16');
                svg.setAttribute('aria-hidden', 'true');
                const icon = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                icon.setAttribute('d', item.icon);
                svg.append(icon);
                node.append(svg);
                node.addEventListener('click', () => {
                    if (layout === item.id) {
                        return;
                    }
                    setValue('records.layout', item.id);
                    applyLayout(item.id);
                });
                layoutBox.append(node);
            }
            actionsBar.append(layoutBox);
            // たまにしか使わないボタンは「⋯」へまとめる。左に操作を置く配置では、開いたまま並べる
            const more = el('div', 'zwr-more');
            const moreOpen = el('button', 'zwr-more-open', '⋯');
            moreOpen.type = 'button';
            moreOpen.title = 'そのほかの操作';
            moreOpen.setAttribute('aria-label', moreOpen.title);
            moreOpen.setAttribute('aria-expanded', 'false');
            const morePopup = el('div', 'zwr-more-popup');
            morePopup.hidden = true;
            const likesOlderHost = el('div');
            morePopup.append(likesOlderHost, manage);
            more.append(moreOpen, morePopup);
            const showMore = (show) => {
                morePopup.hidden = !show;
                moreOpen.setAttribute('aria-expanded', String(show));
            };
            moreOpen.addEventListener('click', () => showMore(morePopup.hidden === true));
            morePopup.addEventListener('click', event => { if (event.target.closest('button')) {
                showMore(false);
            } });
            const onMoreKey = (event) => {
                if (morePopup.hidden || event.key !== 'Escape') {
                    return;
                }
                event.preventDefault();
                event.stopImmediatePropagation();
                showMore(false);
                moreOpen.focus();
            };
            const onMoreOutside = (event) => {
                if (!morePopup.hidden && !event.composedPath().includes(more)) {
                    showMore(false);
                }
            };
            window.addEventListener('keydown', onMoreKey, true);
            document.addEventListener('pointerdown', onMoreOutside, true);
            const sendMenu = options.sendToPlaylist ? SendToPlaylistMenu.mount(actionsBar, {
                getVideos: () => {
                    const videos = shownRows.filter(row => !isUnavailable(row));
                    return {
                        videos: videos.map(({ entry, video }) => ({ videoId: entry.videoId, title: video.title, thumbnailUrl: video.thumbnailUrl })),
                        skipped: new Set(shownRows.filter(isUnavailable).map(row => row.entry.videoId)).size
                    };
                },
                send: options.sendToPlaylist
            }) : null;
            actionsBar.append(more);
            const button = (label, run, className = '') => {
                const node = el('button', className, label);
                node.type = 'button';
                node.addEventListener('click', run);
                return node;
            };
            const open = (row, time) => {
                if (getValue('records.openMode') === 'newTab') {
                    window.open(watchUrl(row.entry.videoId) + (time ? '?from=' + Math.floor(time) : ''), '_blank', 'noopener');
                    return;
                }
                openVideo(row.entry.videoId, time);
                if (flag('closeOnOpen')) {
                    options.close();
                }
            };
            /** 右クリックで URL のコピーや新しいタブを選べるよう、動画は本物のリンクにする。普通に押した時は今まで通りに開く。 */
            const videoLink = (row, className, text = '') => {
                // noHoverMenu: 一覧のリンクの上に Zen ボタンなどを出さない
                const node = el('a', className + ' noHoverMenu', text);
                node.href = watchUrl(row.entry.videoId);
                node.rel = 'noopener';
                node.addEventListener('click', event => {
                    // Ctrl・Shift などを押しながらの時は、ブラウザに任せる
                    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
                        return;
                    }
                    event.preventDefault();
                    open(row);
                });
                return node;
            };
            const renderActions = (row, host) => {
                const { entry, video } = row;
                const act = (work, done) => {
                    for (const node of host.querySelectorAll('button')) {
                        node.disabled = true;
                    }
                    delete host.dataset.ask;
                    work().then(() => { notify(done); }, (error) => {
                        renderActions(row, host);
                        host.dataset.ask = 'error';
                        host.append(el('span', 'zwr-ask', error instanceof Error && error.message ? error.message : '操作に失敗しました。'));
                    });
                };
                const ask = (question, label, run) => {
                    const cancel = button('やめる', () => {
                        renderActions(row, host);
                        host.querySelector('button')?.focus();
                        if (stale) {
                            updateList();
                        }
                    });
                    host.dataset.ask = 'confirm';
                    host.replaceChildren(el('span', 'zwr-ask', question), button(label, run, 'zwr-danger'), cancel);
                    cancel.focus();
                };
                const forget = () => button('記録から消す', () => ask('この端末の記録から消します。元に戻せません。', '消す', () => act(() => service.forget(kind, entry.id), '記録から消しました')));
                host.replaceChildren();
                delete host.dataset.ask;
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
                    const node = el('div', 'zwr-message', message);
                    node.title = message;
                    node.tabIndex = 0;
                    node.setAttribute('role', 'button');
                    node.setAttribute('aria-expanded', 'false');
                    const toggle = () => {
                        // 文字を選んだだけの時は閉じない
                        if (window.getSelection()?.toString()) {
                            return;
                        }
                        node.setAttribute('aria-expanded', String(node.getAttribute('aria-expanded') !== 'true'));
                    };
                    node.addEventListener('click', toggle);
                    node.addEventListener('keydown', event => {
                        if (event.key !== 'Enter' && event.key !== ' ') {
                            return;
                        }
                        event.preventDefault();
                        toggle();
                    });
                    return node;
                }
                const details = el('details', 'zwr-message');
                details.append(el('summary', '', 'いいねメッセージ'), document.createTextNode(message));
                return details;
            };
            const numberOf = (row) => String(numbers.get(row.entry.id) || '');
            const renderStats = ({ video }) => {
                const items = [['▶', '再生', video.viewCount], ['💬', 'コメント', video.commentCount],
                    ['★', 'マイリスト', video.mylistCount], ['♥', 'いいね', video.likeCount]];
                if (!flag('showStats') || items.every(([, , value]) => value === undefined)) {
                    return null;
                }
                const node = el('div', 'zwr-stats');
                for (const [icon, label, value] of items) {
                    if (value === undefined) {
                        continue;
                    }
                    const item = el('span', '', icon + ' ' + formatCount(value));
                    item.title = label + ' ' + value.toLocaleString('ja-JP');
                    node.append(item);
                }
                return node;
            };
            const renderRow = (row) => {
                const { entry, video } = row, now = Date.now();
                const node = el('div', 'zwr-row');
                node.dataset.videoId = entry.videoId;
                node.dataset.id = entry.id;
                const compact = layout === 'cards' || layout === 'side';
                const showThumb = flag('showThumbnail');
                let number = null;
                if (flag('showNumber')) {
                    number = el('span', 'zwr-number', numberOf(row));
                    number.dataset.id = entry.id;
                    if (!compact || !showThumb) {
                        node.append(number);
                    }
                }
                const isLiked = kind !== 'like' && flag('showLiked') && liked.has(entry.videoId);
                if (showThumb) {
                    const thumb = videoLink(row, 'zwr-thumb');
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
                    if (compact && number) {
                        thumb.append(number);
                    }
                    if (isLiked) {
                        const mark = el('span', 'zwr-liked', '♥');
                        mark.title = 'いいね済み';
                        thumb.append(mark);
                    }
                    const position = resume.get(entry.videoId);
                    if (position && video.duration && flag('showResume')) {
                        const bar = el('span', 'zwr-progress');
                        bar.style.width = Math.min(100, position / video.duration * 100) + '%';
                        thumb.append(bar);
                    }
                    node.append(thumb);
                }
                const main = el('div', 'zwr-main');
                const relative = getValue('records.dateFormat') === 'relative';
                const when = relative ? formatAgo(entry.at, now) : layout === 'list' ? formatDate(entry.at) : formatShort(entry.at, now);
                const at = (kind === 'like' ? 'いいね ' : kind === 'nicoru' ? '最後 ' : kind === 'watchLater' ? '登録 ' : '視聴 ') + when;
                const posted = video.registeredAt === null ? '' : '投稿 ' + (layout === 'list' ? formatDate(video.registeredAt).slice(0, 10) : formatDay(video.registeredAt));
                if (kind === 'nicoru') {
                    const body = el('div', 'zwr-body', entry.body || '（本文なし）');
                    body.title = entry.body || '';
                    main.append(body);
                }
                const title = videoLink(row, 'zwr-title', video.title || entry.videoId);
                title.title = video.title || entry.videoId;
                if (isLiked) {
                    title.setAttribute('aria-label', title.title + '（いいね済み）');
                }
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
                const parts = [flag('showOwner') ? video.ownerName : '', layout === 'table' ? '' : posted, layout === 'list' ? at : ''];
                info.append(document.createTextNode(parts.filter(Boolean).join('・')));
                const detail = [formatDate(entry.at),
                    entry.firstAt < entry.at ? '初回 ' + formatDate(entry.firstAt) : '',
                    entry.commentedAt ? 'コメント ' + formatDate(entry.commentedAt) : '',
                    entry.removedAt !== null ? '外した日時 ' + formatDate(entry.removedAt) : '',
                    video.registeredAt === null ? '' : '投稿 ' + formatDate(video.registeredAt), entry.videoId].filter(Boolean).join('\n');
                info.title = detail;
                const sub = el('div', 'zwr-sub');
                if (info.textContent) {
                    sub.append(info);
                }
                const stats = layout === 'table' ? null : renderStats(row);
                const statsRight = layout === 'list' && root.dataset.size === 'wide';
                if (stats && !statsRight) {
                    sub.append(stats);
                }
                if (compact) {
                    const date = el('div', 'zwr-meta', at);
                    date.title = detail;
                    sub.append(date);
                }
                const message = renderMessage(entry.message || '');
                if (message && layout === 'side') {
                    // 日時の右の空きに置いて、段を増やさない
                    const foot = el('div', 'zwr-foot');
                    foot.append(sub.lastElementChild, message);
                    sub.append(foot);
                }
                else if (message) {
                    sub.append(message);
                }
                if (entry.memo) {
                    sub.append(el('div', 'zwr-meta', 'メモ: ' + entry.memo));
                }
                main.append(sub);
                node.append(main);
                if (stats && statsRight) {
                    node.append(stats);
                }
                if (layout === 'table') {
                    for (const item of tableColumns()) {
                        if (item.key === 'title') {
                            continue;
                        }
                        const value = item.value(row);
                        const cell = el('div', 'zwr-cell', item.key === 'at' ? when : value === null ? '' : typeof value !== 'number' ? value :
                            item.key === 'posted' ? formatDay(value) : item.key === 'length' ? formatTime(value) : formatCount(value));
                        cell.dataset.column = item.key;
                        if (item.key === 'at') {
                            cell.title = detail;
                        }
                        else if (item.unit === 'number' && typeof value === 'number') {
                            cell.title = value.toLocaleString('ja-JP');
                        }
                        node.append(cell);
                    }
                }
                const actions = el('div', 'zwr-actions');
                renderActions(row, actions);
                node.append(actions);
                return node;
            };
            /** 表の列。題名・件数・日付の順に置く。 */
            const tableColumns = () => ['title', 'length', ...(flag('showStats') ? ['view', 'comment', 'mylist', 'like'] : []), 'posted', 'count', 'views', 'at']
                .map(key => SORTS.find(item => item.key === key)).filter(item => !item.only || item.only === kind);
            const sortChoices = () => SORTS.filter(item => (!item.only || item.only === kind) &&
                (flag('showStats') || !['view', 'comment', 'mylist', 'like'].includes(item.key)));
            const sortLabel = (key) => key === 'at' ? AT_LABELS[kind] : SORTS.find(item => item.key === key).label;
            const chooseSort = (key, asc) => {
                sort = { key, asc };
                setValue(`records.${kind}.sort`, key + (asc ? ':asc' : ':desc'));
                updateSort();
                updateList(true);
            };
            /** 同じ項目をもう一度押すと、向きを逆にする。題名だけは「あ」から始める。 */
            const pressSort = (key) => chooseSort(key, sort.key === key ? !sort.asc : key === 'title');
            const sortButton = (key, label, className = '') => {
                const node = button('', () => {
                    pressSort(key);
                    (node.parentElement || document).querySelector(`[data-column=${key}]`)?.focus();
                }, className);
                const active = sort.key === key, unit = UNIT_LABELS[SORTS.find(item => item.key === key).unit];
                node.textContent = label + (active ? (sort.asc ? ' ▲' : ' ▼') : '');
                node.title = active ? unit[sort.asc ? 1 : 0] + '（押すと逆順）' : label + 'で並べ替え';
                node.dataset.column = key;
                node.setAttribute('aria-pressed', String(active));
                return node;
            };
            const updateSort = () => {
                const focused = [chips, columns].find(host => host.contains(document.activeElement));
                const focusedKey = document.activeElement?.dataset?.column;
                const choices = sortChoices();
                sortSelect.replaceChildren(...choices.map(item => {
                    const option = el('option', '', sortLabel(item.key));
                    option.value = item.key;
                    return option;
                }));
                sortSelect.value = sort.key;
                const unit = UNIT_LABELS[SORTS.find(item => item.key === sort.key).unit];
                sortDirection.textContent = (sort.asc ? '↑ ' : '↓ ') + unit[sort.asc ? 1 : 0];
                chips.hidden = layout !== 'cards' || !backupHost.hidden;
                chips.replaceChildren(...(layout === 'cards' ? choices.map(item => sortButton(item.key, sortLabel(item.key))) : []));
                columns.hidden = layout !== 'table';
                const gap = (className) => { const node = el('span', className); node.style.height = '0'; node.style.aspectRatio = 'auto'; return node; };
                columns.replaceChildren(...(layout === 'table' ? [
                    ...(flag('showNumber') ? [gap('zwr-number')] : []), ...(flag('showThumbnail') ? [gap('zwr-thumb')] : []),
                    ...tableColumns().map(item => sortButton(item.key, item.key === 'title' ? '題名' : sortLabel(item.key), 'zwr-cell'))
                ] : []));
                if (focused && focusedKey) {
                    focused.querySelector(`[data-column=${focusedKey}]`)?.focus();
                }
            };
            sortSelect.addEventListener('change', () => chooseSort(sortSelect.value, sortSelect.value === 'title'));
            sortDirection.addEventListener('click', () => chooseSort(sort.key, !sort.asc));
            const list = new ManualBookmarkVirtualList(listHost, scroll, {
                key: line => line.key,
                estimate: line => layout === 'cards' ? 230 : layout === 'table' ? 51 : layout === 'side' ? 90 :
                    75 + (line.rows[0].entry.message ? 12 : 0),
                render: line => {
                    if (columnCount === 1) {
                        return renderRow(line.rows[0]);
                    }
                    const node = el('div', 'zwr-line');
                    node.append(...line.rows.map(renderRow));
                    return node;
                },
                release: () => { },
                // 確認の途中や文字の選択中に、見えなくなった行を片付けない
                pinned: node => node.contains(document.activeElement),
                // 表の見出しは一覧に重なったまま残る
                inset: () => columns.offsetHeight
            });
            const toLines = (items) => {
                const lines = [];
                for (let i = 0; i < items.length; i += columnCount) {
                    const group = items.slice(i, i + columnCount);
                    // 高さは配置と列の数で変わるので、覚えた高さを使い回さない
                    lines.push({ key: [layout, columnCount, group[0].entry.id].join('|'), rows: group });
                }
                return lines;
            };
            /** パネルの大きさに合わせて、操作の置き場所と列の数を決める。変わった時は true。 */
            const measure = () => {
                const rect = dock.getBoundingClientRect(), scale = dock.offsetWidth ? rect.width / dock.offsetWidth : 0;
                // プレイヤーの右の情報パネルに重ねてでも広げる。「中」「大」ではプレイヤーの左右の端にそろえる
                const span = ManualBookmarkDock.playerSpan(dock.parentElement);
                dock.style.left = span.left + 'px';
                dock.style.setProperty('--zw-records-room', span.right - span.left + 'px');
                const width = dock.clientWidth, height = dock.clientHeight;
                if (!width || !scale && !dock.offsetWidth) {
                    return false;
                }
                const arrange = layout === 'side' && width >= 760 && height >= 470 ? 'side' : 'bar';
                const sizeName = width >= 980 ? 'wide' : width >= 700 ? 'mid' : 'narrow';
                const line = (layout === 'table' || layout === 'cards') && width >= 1040 ? 'one' : 'two';
                const listWidth = width - (arrange === 'side' ? 212 : 0) - 16;
                const count = layout === 'side' ? (listWidth >= 620 ? 2 : 1) : layout === 'cards' ?
                    Math.max(2, Math.floor(listWidth / Math.max(150, size('thumbnailWidth', 144) * 1.4))) : 1;
                const same = root.dataset.arrange === arrange && root.dataset.size === sizeName && root.dataset.line === line && columnCount === count;
                Object.assign(root.dataset, { arrange, size: sizeName, line });
                columnCount = count;
                root.style.setProperty('--zw-records-columns', String(count));
                return !same;
            };
            /** 並べ方が変わっても、見ていた動画の近くを出し続ける。 */
            const keepPlace = (work) => {
                const top = scroll.getBoundingClientRect().top + columns.offsetHeight;
                const first = scroll.scrollTop > 0 ? [...listHost.querySelectorAll('.zwr-row')]
                    .find(node => node.getBoundingClientRect().bottom > top)?.dataset.id : undefined;
                work();
                updateList(true);
                const index = first === undefined ? -1 : shownRows.findIndex(row => row.entry.id === first);
                if (index <= 0) {
                    return;
                }
                const height = listHost.offsetHeight / Math.max(1, Math.ceil(shownRows.length / columnCount));
                scroll.scrollTop = Math.floor(index / columnCount) * height;
                list.refresh();
            };
            const applyLayout = (next) => {
                keepPlace(() => {
                    layout = next;
                    root.dataset.layout = next;
                    showMore(false);
                    sendMenu?.close();
                    for (const node of layoutBox.querySelectorAll('button')) {
                        node.setAttribute('aria-pressed', String(node.dataset.layout === next));
                    }
                    measure();
                    updateSort();
                });
            };
            const onResize = () => {
                if (!disposed && isVisible() && measure()) {
                    keepPlace(() => { });
                }
            };
            const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
            resizeObserver?.observe(dock);
            resizeObserver?.observe(dock.parentElement);
            window.addEventListener('resize', onResize);
            let disposeBackup = () => { };
            /** 一覧の代わりに、書き出し・読み込み・一括削除の画面を出す。 */
            const showBackup = (show) => {
                disposeBackup();
                disposeBackup = () => { };
                backupHost.replaceChildren();
                for (const node of [tools, status, extra, scroll, actionsBar]) {
                    node.hidden = show;
                }
                backupHost.hidden = !show;
                chips.hidden = show || layout !== 'cards';
                sendMenu?.close();
                showMore(false);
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
                status.dataset.busy = String(syncing);
                // 長い知らせは操作の行に入りきらないので、一覧の上に1行使って出す
                if (service.enabled(kind) && (syncing || !error)) {
                    reload.after(status);
                }
                else {
                    extra.before(status);
                }
                status.textContent = !service.enabled(kind) ? 'この種類の記録は上級者設定で OFF になっています。' :
                    syncing ? 'ニコニコから取得しています…' : error ||
                        (meta.lastSuccessAt ? `最後に取得: ${formatAgo(meta.lastSuccessAt, Date.now())}` : 'まだ取得していません');
            };
            const updateList = (reset = false) => {
                stale = false;
                const shown = select(rows, search.value, filter.value, resume, { showGone: flag('showGone'), sort });
                const order = select(rows, '', '', resume, { showGone: flag('showGone'), sort });
                numbers = new Map(order.map((row, index) => [row.entry.id, index + 1]));
                shownRows = shown;
                list.setItems(toLines(shown), reset);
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
                    const [result, likedNow] = await Promise.all([service.list(kind),
                        kind === 'like' ? new Set() : service.likedIds().catch(() => new Set())]);
                    if (id !== loadId || disposed || !isVisible()) {
                        return;
                    }
                    rows = result.rows;
                    meta = result.meta;
                    liked = likedNow;
                    cache.set(kind, { rows, meta, liked });
                    loadError = '';
                    loaded = true;
                }
                catch (error) {
                    if (id !== loadId || disposed) {
                        return;
                    }
                    // ログアウトしていたら、前に出した記録も隠す
                    rows = [];
                    cache.clear();
                    loadError = error instanceof Error && error.kind ? error.message : '記録を読み込めませんでした。';
                }
                // 確認の途中の行を、届いた数などで作り直さない
                if (!reset && listHost.querySelector('[data-ask=confirm]')) {
                    stale = true;
                }
                else {
                    updateList(reset);
                }
                updateStatus();
                updateCounts();
                // 数が取れなくても、記録は見られる
                if (loaded && flag('showStats')) {
                    service.refreshStats(kind, rows).catch(() => { });
                }
            };
            /** 続けて届いた変更は、まとめて1回で読み直す。 */
            let reloadTimer;
            const reloadSoon = () => {
                clearTimeout(reloadTimer);
                reloadTimer = setTimeout(() => { if (isVisible() && !disposed) {
                    void load();
                } }, 80);
            };
            /** 再生位置は別の保存先から読むので、一覧を待たせず、届いてから重ねる。 */
            const readResume = () => {
                loadResume().then(points => {
                    if (disposed || !isVisible()) {
                        return;
                    }
                    resume = points;
                    if (kind === 'nicoru' || !loaded) {
                        return;
                    }
                    if (listHost.querySelector('[data-ask=confirm]')) {
                        stale = true;
                    }
                    else {
                        updateList();
                    }
                }).catch(() => { });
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
                const known = cache.get(kind);
                rows = known?.rows || [];
                meta = known?.meta || { key: '' };
                liked = known?.liked || new Set();
                loaded = !!known;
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
                sort = parseSort(getValue(`records.${kind}.sort`), kind);
                updateSort();
                updateList(true);
                updateStatus();
                mountExtra();
                void load(!known);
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
                const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
                const nodes = [...tabs.querySelectorAll('button:not([hidden])')];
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
            const unsubscribe = service.subscribe((changed, updated) => {
                if (!isVisible() || disposed) {
                    return;
                }
                // いいねが変わると、ほかのタブの♥も変わる
                if (changed !== kind && changed !== 'like') {
                    updateCounts();
                    return;
                }
                updateStatus();
                if (updated) {
                    reloadSoon();
                }
            });
            return {
                open() {
                    dock.style.setProperty('--zw-records-width', size('panelWidth', 1100) + 'px');
                    dock.style.setProperty('--zw-records-thumb', size('thumbnailWidth', 144) + 'px');
                    dock.style.setProperty('--zw-records-font', size('titleFontSize', 15) + 'px');
                    dock.style.setProperty('--zw-records-lines', String(size('titleLines', 1)));
                    const saved = LAYOUTS.find(item => item.id === getValue('records.layout'));
                    applyLayout((saved || LAYOUTS[0]).id);
                    readResume();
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
                    cache.clear();
                    clearTimeout(reloadTimer);
                    showBackup(false);
                    rows = [];
                    shownRows = [];
                    liked = new Set();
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
                    clearTimeout(reloadTimer);
                    unsubscribe();
                    list.dispose();
                    disposeBackup();
                    disposeExtra();
                    sendMenu?.dispose();
                    resizeObserver?.disconnect();
                    window.removeEventListener('resize', onResize);
                    window.removeEventListener('keydown', onMoreKey, true);
                    document.removeEventListener('pointerdown', onMoreOutside, true);
                    root.remove();
                }
            };
        };
        return { label: LABEL, className: 'zenzaRecordsDock', mount };
    };
    return { createView, select, parseSort, formatCount };
})();
//===END===
export {RecordsPanel};
