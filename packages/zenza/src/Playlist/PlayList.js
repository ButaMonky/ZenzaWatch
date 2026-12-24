import {global} from '../../../../src/ZenzaContext';
import {VideoListItem} from './VideoListItem';
import {VideoListModel} from './VideoListModel';
import {VideoListItemView} from './VideoListItemView';
import {PlayListModel} from './PlayListModel';
import {VideoList} from './VideoList';
import {RelatedVideoList} from './RelatedVideoList';
import {NicoSearchApiV2Loader} from '../../../lib/src/nico/VideoSearch';
import {PlayListSession} from './PlayListSession';
import {VideoListView} from './VideoListView';
import {PlayListView} from './PlayListView';

import {textUtil} from '../../../lib/src/text/textUtil';
import {PlaylistApiLoader} from '../../../lib/src/nico/PlaylistApiLoader';
import {MylistApiLoader} from '../../../lib/src/nico/MylistApiLoader';
// GENERATED FROM tools/typescript-stage1/nico-src/PlayList.ts (Task870). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require VideoListItem
//@require VideoListModel
//@require VideoListItemView
//@require PlayListModel
//@require VideoList
//@require RelatedVideoList
//@require PlayListSession
//@require VideoListView
//@require PlayListView
class PlayList extends VideoList {
    /** 1回に判定してもらう件数。相手がタグをまとめて調べる件数に合わせる。 */
    static JUDGE_CHUNK = 100;
    static JUDGE_START_DELAY = 300;
    static JUDGE_INTERVAL = 50;
    static JUDGE_REMOVE_DELAY = 1500;
    initialize(params) {
        this._thumbInfoLoader = params.loader || global.api.ThumbInfoLoader;
        this._container = params.container;
        this._index = -1;
        this._isEnable = false;
        this._isLoop = params.loop;
        this.model = new PlayListModel({});
        this.model.accepts = item => this._acceptsItem(item);
        this.setRetentionLimit(params.retentionLimit);
        // Task 093: item の watchId の変更で model が重複を外した時も、再生位置（_index）を再生中の item に合わせる
        this.model.on('item-removed', () => this._refreshIndex());
        // Task196: 表示範囲に入った情報不明の項目の詳細を補完する
        this.model.on('update', () => this._scheduleDetailFill());
        // Task 054: プレイリストの動画に広告(ニコニ広告)の金冠・銀冠枠を表示する。
        // 実装は基底クラスVideoList側にある（RelatedVideoList等とも共通化する
        // ため）。PlayListはinitialize()自体を上書きしているので、明示的に
        // 呼び出す必要がある。
        this._initializeAdDecoration(params);
        global.debug.playlist = this;
        this.on('update', _.debounce(() => PlayListSession.save(this.serialize()), 3000));
        // Task1141: 別タブとの共有がオンなら、中身が変わった時に共有用の保存場所へ書く
        this.on('update', _.debounce(() => this._writeShared(), 800));
        global.emitter.on('tabChange', tab => {
            if (tab === 'playlist') {
                this.scrollToActiveItem();
            }
        });
    }
    /** Task1200: 視聴済みの印を、記憶した動画から付ける。記憶が変わった時は、印の変わる動画だけを描き直す。 */
    connectWatched(watched) {
        this._watched = watched;
        const isIn = (ids, item) => ids.has(item.watchId) || ids.has(item.uniqId);
        this.model.isWatched = item => isIn(watched, item);
        const redraw = (changed) => {
            const items = this.model.items.filter(item => !item.state.isPlayed && isIn(changed, item));
            for (const item of items) {
                item.updateTimestamp();
            }
            if (items.length) {
                this.model.onUpdate();
            }
        };
        watched.subscribe(redraw);
        redraw(watched);
    }
    static normalizeRetentionLimit(value) {
        return typeof value === 'number' && Number.isInteger(value) && value >= 1000 &&
            value % 1000 === 0 ? Math.min(10000, value) : 3000;
    }
    setRetentionLimit(value) {
        this._retentionLimit = PlayList.normalizeRetentionLimit(value);
        // Changing a preference is not an instruction to delete current entries.
        this.model.maxItems = Math.max(this._retentionLimit, this.model.length);
    }
    _reserveLoadedItems(items, replace = false) {
        // Reserve for an explicit successful result only, after stale-load checks.
        // The base model still handles deduplication, active-item retention and
        // rolling single-item growth. Do not let the preference cap API collection.
        const count = this.model._dedupe(replace ? [] : this.model.items, items).length;
        this.model.maxItems = Math.max(replace ? 0 : this.model.length, this._retentionLimit || 3000, Math.min(10000, count));
    }
    _boundedBulkItems(items, replace = false) {
        const previous = replace ? [] : this.model.items;
        const fresh = this.model._dedupe(previous, items).slice(previous.length);
        // Preserve older oversized lists until replacement. New bulk imports
        // cannot silently discard existing videos or grow past 10,000 items.
        const space = Math.max(0, 10000 - previous.length);
        const accepted = new Set(fresh.slice(0, space));
        const existingIds = new Set(previous.map(item => item.watchId));
        return { items: items.filter(item => existingIds.has(item.watchId) || accepted.has(item)),
            overflow: Math.max(0, fresh.length - space) };
    }
    serialize() {
        return {
            items: this.model.serialize(),
            index: this._index,
            enable: this._isEnable,
            loop: this._isLoop
        };
    }
    unserialize(data, preparedItems) {
        if (!data || !Array.isArray(data.items)) {
            return false;
        }
        // A manual session/import restore supersedes pending network replacements.
        this._replaceLoadGeneration = (this._replaceLoadGeneration || 0) + 1;
        this._invalidateAdditiveLoads();
        this._initializeView();
        console.log('Playlist session restored');
        // Older sessions may contain over 10k entries. Keep the active video's
        // identity/position instead of blindly taking the first 10k rows.
        const oldIndex = PlayList.normalizeRestoredIndex(data.index, data.items.length, -1);
        const start = data.items.length > 10000 && oldIndex >= 0 ?
            Math.max(0, Math.min(oldIndex - 5000, data.items.length - 10000)) : 0;
        const restored = data.items.slice(start, start + 10000);
        const restoredIndex = oldIndex < 0 ? -1 : oldIndex - start;
        this.model.maxItems = Math.max(this._retentionLimit || 3000, restored.length);
        // A validated file import can commit preconstructed items atomically,
        // without running constructors after the live playlist has been changed.
        if (preparedItems) {
            this.model.restoreItems(preparedItems);
        }
        else {
            this.model.unserialize(restored);
        }
        this._isEnable = data.enable;
        this._isLoop = data.loop;
        this.emit('update');
        // Task 093: 保存した位置が無い・範囲外なら、再生中の item 無し（-1）にする（以前は NaN が入ることがあった）
        const index = PlayList.normalizeRestoredIndex(restoredIndex, this.model.length, -1);
        this.setIndex(index, true);
        return true;
    }
    /**
     * Task 093: 保存・書き出したプレイリストの index を、今の件数の範囲に収める。
     * 数値でない・無い・負の数は fallback、件数以上は最後の item、小数は切り捨て。件数0なら -1。
     */
    static normalizeRestoredIndex(index, length, fallback = 0) {
        if (!(length > 0)) {
            return -1;
        }
        const n = typeof index === 'number' ? Math.floor(index) : parseInt(index, 10);
        if (!isFinite(n) || n < 0) {
            return Math.min(fallback, length - 1);
        }
        return Math.min(n, length - 1);
    }
    /**
     * Task1141: 別のタブとプレイリストを共有する（上級者設定「別のタブとプレイリストを共有する」）。
     * 共有するのは中身（並び・追加・削除・再生済みの印）だけ。再生中の動画（active）と連続再生のオン・オフはタブごと。
     * 保存場所は localStorage（同じ www.nicovideo.jp のタブどうしで見える）。ほかのタブが書くと storage イベントが来る。
     * adoptShared=true（開いた時）は共有中の一覧で自分を上書きし、false（このタブで設定をオンにした時）は自分の一覧を共有にする。
     * 設定はタブを開いた時に読む。開いたままのオフのタブはそのまま（書かないし、読まない）。
     */
    setShareMode(on, { adoptShared = false } = {}) {
        const enable = !!on;
        if (enable === !!this._shareMode) {
            return;
        }
        this._shareMode = enable;
        if (!enable) {
            if (this._onShareStorage) {
                window.removeEventListener('storage', this._onShareStorage);
            }
            this._onShareStorage = null;
            return;
        }
        this._shareTabId = this._shareTabId || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        this._onShareStorage = (e) => {
            if (e.key === PlayList.SHARE_KEY && e.newValue) {
                this._applyShared(e.newValue);
            }
        };
        window.addEventListener('storage', this._onShareStorage);
        let raw = null;
        try {
            raw = window.localStorage.getItem(PlayList.SHARE_KEY);
        }
        catch (_) {
            raw = null;
        }
        if (adoptShared && raw) {
            this._applyShared(raw, true);
        }
        else {
            this._writeShared(true);
        }
    }
    get isShareMode() { return !!this._shareMode; }
    /** Task1141: 別タブとのプレイリスト共有の保存場所（localStorage） */
    static get SHARE_KEY() { return 'ZenzaWatchSharedPlaylist'; }
    /** 共有する形（タブごとの active・last_activated を除く）。 */
    _sharedItems() {
        return this.model.serialize().map((item) => {
            const copy = { ...item };
            delete copy.active;
            delete copy.last_activated;
            return copy;
        });
    }
    _writeShared(force = false) {
        if (!this._shareMode || this._applyingShared) {
            return;
        }
        let items = this._sharedItems();
        const json = JSON.stringify(items);
        if (!force && json === this._shareLastJson) {
            return;
        }
        for (;;) {
            try {
                window.localStorage.setItem(PlayList.SHARE_KEY, JSON.stringify({ version: 1, from: this._shareTabId, at: Date.now(), items }));
                this._shareLastJson = json;
                return;
            }
            catch (e) {
                const quota = e && (e.name === 'QuotaExceededError' || e.code === 22);
                if (!quota || items.length <= 100) {
                    window.console.warn('プレイリストを別のタブと共有できませんでした', e);
                    this._shareLastJson = json;
                    return;
                }
                // 容量が足りない時は新しい方（後ろ）を残して半分にする
                items = items.slice(-Math.floor(items.length / 2));
            }
        }
    }
    _applyShared(raw, fromOpen = false) {
        let data;
        try {
            data = JSON.parse(raw);
        }
        catch (_) {
            return;
        }
        if (!data || data.version !== 1 || !Array.isArray(data.items)) {
            return;
        }
        if (!fromOpen && data.from === this._shareTabId) {
            return;
        }
        const activeIds = [this._activeItem?.watchId].filter(Boolean);
        this._applyingShared = true;
        try {
            this._replaceLoadGeneration = (this._replaceLoadGeneration || 0) + 1;
            this._invalidateAdditiveLoads();
            this._initializeView();
            const items = data.items.slice(0, 10000);
            this.model.maxItems = Math.max(this._retentionLimit || 3000, items.length);
            this.model.unserialize(items);
            const active = activeIds.length ? this.model.findByWatchId(activeIds[0]) : null;
            this.setIndex(active ? this.model.indexOf(active) : -1, true);
            this._shareLastJson = JSON.stringify(this._sharedItems());
            this.emit('update');
        }
        finally {
            this._applyingShared = false;
        }
    }
    restoreFromSession() {
        this.unserialize(PlayListSession.restore());
    }
    _initializeView() {
        if (this.view) {
            return;
        }
        this.view = new PlayListView({
            container: this._container,
            model: this.model,
            playlist: this
        });
        this.view.on('command', this._onCommand.bind(this));
        this.view.on('deflistAdd', this._onDeflistAdd.bind(this));
        this.view.on('moveItem', this._onMoveItem.bind(this));
    }
    _onCommand(command, param, itemId) {
        let item;
        switch (command) {
            case 'toggleEnable':
                this.toggleEnable();
                break;
            case 'toggleLoop':
                this.toggleLoop();
                break;
            case 'shuffle':
                this.shuffle();
                break;
            case 'reverse':
                this.reverse();
                break;
            case 'sortBy': {
                let [key, order] = param.split(':');
                this.sortBy(key, order === 'desc');
                break;
            }
            case 'clear':
                this._setItemData([]);
                break;
            case 'select':
                item = this.model.findByItemId(itemId);
                if (!item) {
                    break;
                }
                this.setIndex(this.model.indexOf(item));
                this.emit('command', 'openNow', item.watchId);
                break;
            case 'playlistRemove':
                item = this.model.findByItemId(itemId);
                this.model.removeItem(item);
                this._refreshIndex();
                this.emit('update');
                break;
            case 'removePlayedItem':
                this.removePlayedItem();
                break;
            case 'removeUnplayedItem':
                this.removeUnplayedItem();
                break;
            case 'removeNonActiveItem':
                this.removeNonActiveItem();
                break;
            case 'exportFile':
                this._onExportFileCommand();
                break;
            case 'importFile':
                this._onImportFileCommand(param);
                break;
            case 'scrollToActiveItem':
                this.scrollToActiveItem(true);
                break;
            default:
                this.emit('command', command, param);
        }
    }
    _onExportFileCommand() {
        const dt = new Date();
        const title = prompt('プレイリストを保存\nプレイヤーにドロップすると復元されます', textUtil.dateToString(dt) + 'のプレイリスト');
        if (!title) {
            return;
        }
        const data = JSON.stringify(this.serialize(), null, 2);
        // Task 093: 中身は JSON（以前は text/html にしていた）
        const blob = new Blob([data], { 'type': 'application/json' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        Object.assign(a, {
            download: title + '.playlist.json',
            rel: 'noopener',
            href: url
        });
        document.body.append(a);
        a.click();
        setTimeout(() => {
            a.remove();
            window.URL.revokeObjectURL(url);
        }, 1000);
    }
    // #242: Validate every imported item before pausing or replacing the live
    // playlist. The constructor reads item IDs, title and dates immediately;
    // JSON.parse success alone does not make an item safe to construct.
    static prepareImportItems(data) {
        if (!data || !Array.isArray(data.items) || data.items.length > 10000 ||
            (data.index != null && !['number', 'string'].includes(typeof data.index)) ||
            (data.enable != null && typeof data.enable !== 'boolean') ||
            (data.loop != null && typeof data.loop !== 'boolean')) {
            return null;
        }
        const result = [];
        try {
            for (const raw of data.items) {
                if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
                    !Object.prototype.hasOwnProperty.call(raw, 'id') ||
                    !((typeof raw.id === 'string' && raw.id.trim().length > 0 && raw.id.length <= 128) ||
                        (typeof raw.id === 'number' && Number.isSafeInteger(raw.id) && raw.id > 0)) ||
                    (raw.title != null && typeof raw.title !== 'string') ||
                    (raw.uniq_id != null && !['string', 'number'].includes(typeof raw.uniq_id)) ||
                    (raw.uniqId != null && !['string', 'number'].includes(typeof raw.uniqId)) ||
                    (raw.first_retrieve != null && !['string', 'number'].includes(typeof raw.first_retrieve))) {
                    return null;
                }
                // VideoListItem normalizes some raw fields; do not mutate the parsed
                // payload used for the live commit if preflight fails partway through.
                result.push(new VideoListItem({ ...raw }));
            }
        }
        catch (_) {
            return null;
        }
        return result;
    }
    _onImportFileCommand(fileData) {
        const invalid = () => this.emit('command', 'alert', 'ファイルの形式が正しくありません');
        if (!textUtil.isValidJson(fileData)) {
            invalid();
            return;
        }
        // Task 093: restore index from the parsed object, not the raw JSON string.
        let data;
        try {
            data = JSON.parse(fileData);
        }
        catch (_) {
            invalid();
            return;
        }
        const preparedItems = PlayList.prepareImportItems(data);
        if (!preparedItems) {
            invalid();
            return;
        }
        // Commit only after complete validation; malformed files must not pause
        // playback, alter the current playlist or schedule an old openNow.
        try {
            if (!this.unserialize(data, preparedItems)) {
                invalid();
                return;
            }
        }
        catch (_) {
            invalid();
            return;
        }
        const importGeneration = this._importCompletionGeneration =
            (this._importCompletionGeneration || 0) + 1;
        this.emit('command', 'pause');
        this.emit('command', 'notify', 'プレイリストを復元');
        const restoredModel = this.model;
        const index = PlayList.normalizeRestoredIndex(data.index, restoredModel.length, 0);
        const item = restoredModel.getItemByIndex(index);
        const selectedItem = this._activeItem;
        window.setTimeout(() => {
            if (this._importCompletionGeneration !== importGeneration ||
                this.model !== restoredModel || this._activeItem !== selectedItem ||
                restoredModel.getItemByIndex(index) !== item) {
                return;
            }
            if (item) {
                this.setIndex(index, true);
                this.emit('command', 'openNow', item.watchId);
            }
        }, 2000);
    }
    _onMoveItem(fromItemId, toItemId) {
        const fromItem = this.model.findByItemId(fromItemId);
        const toItem = this.model.findByItemId(toItemId);
        if (!fromItem || !toItem) {
            return;
        }
        // const destIndex = this._model.indexOf(destItem);
        // this._model.removeItem(srcItem);
        // this._model.insertItem(srcItem, destIndex);
        this.model.moveItemTo(fromItem, toItem);
        this._refreshIndex();
    }
    _setItemData(listData) {
        this._invalidateAdditiveLoads();
        const items = listData.map(itemData => new VideoListItem(itemData));
        this._reserveLoadedItems(items, true);
        this.model.setItem(items);
        this.setIndex(items.length > 0 ? 0 : -1);
    }
    _replaceAll(videoListItems, options) {
        // Committed replacement also invalidates previously started fetches.
        this._replaceLoadGeneration = (this._replaceLoadGeneration || 0) + 1;
        this._invalidateAdditiveLoads();
        options = options || {};
        this.model.setItem(videoListItems);
        const item = this.model.findByWatchId(options.watchId);
        if (item) {
            item.isActive = true;
            item.isPlayed = true;
            this._activeItem = item;
            setTimeout(() => this.view.scrollToItem(item), 1000);
        }
        this.setIndex(this.model.indexOf(item));
    }
    // Task 041: 実際に何件追加できたかを返すようにした。
    // プレイリストは重複（同じ動画）を弾く作りになっているため、読み込んだ一覧が
    // すべて既にプレイリストに入っていると、1件も増えないまま
    // 「プレイリストに追加しました」と表示され、利用者からは
    // 「何も起きない・動画が入らない」としか分からない状態だった。
    // 呼び出し側で件数を見て、メッセージを正しく出し分けられるようにする。
    // Task 093: 以前は「件数の増え方」で数えていたため、上限（maxItems）で古い分が落ちると、
    // 新しく入っても 0件（全部登録済み）と表示されていた。「渡した item のうち、追加後に一覧にある新しい item」を数える。
    _countNewlyAdded(videoListItems, beforeItemIds) {
        return videoListItems.filter(item => item && !beforeItemIds.has(item.itemId) && this.model.findByItemId(item.itemId) === item).length;
    }
    _appendAll(videoListItems, options) {
        options = options || {};
        const beforeItemIds = new Set(this.model.items.map(item => item.itemId));
        this.model.appendItem(videoListItems);
        const added = this._countNewlyAdded(videoListItems, beforeItemIds);
        const item = this.model.findByWatchId(options.watchId);
        if (item) {
            item.isPlayed = true;
            if (!this._activeItem || this.model.indexOf(this._activeItem) < 0) {
                this._activeItem = item;
            }
            this._refreshIndex(false);
        }
        setTimeout(() => this.view.scrollToItem(videoListItems[0]), 1000);
        return added;
    }
    // Task296: series / uploader neighbours are placed around the active item.
    // Preserve existing objects and entries, even when the playlist is at capacity.
    _insertNeighbourItems(videoListItems, options = {}) {
        const model = this.model;
        const anchor = (options.watchId && model.findByWatchId(options.watchId)) ||
            (this._activeItem && model.indexOf(this._activeItem) >= 0 ? this._activeItem : null);
        const incoming = model._dedupe(model.items, videoListItems).slice(model.length);
        const fresh = new Set(incoming);
        const anchorAt = anchor ? videoListItems.findIndex(item => item.watchId === anchor.watchId) : -1;
        const preceding = videoListItems.filter((item, i) => fresh.has(item) && anchorAt >= 0 && i < anchorAt);
        const following = videoListItems.filter((item, i) => fresh.has(item) && (anchorAt < 0 || i > anchorAt));
        const room = Math.max(0, (model.maxItems || 0) - model.length);
        const accepted = [...preceding, ...following].slice(0, room);
        if (!accepted.length) {
            return { added: 0, overflow: incoming.length };
        }
        if (!anchor) {
            model.insertItem(accepted, this.getIndex() + 1);
        }
        else {
            // Existing neighbours are fixed anchors. Index them once, then attach
            // before/after buckets; repeated findIndex/splice made large loads quadratic.
            const existing = model.items;
            const positions = new Map(existing.map((item, index) => [item.watchId, index]));
            const acceptedSet = new Set(accepted);
            const before = new Map(), after = new Map();
            const at = model.indexOf(anchor);
            let cursor = at;
            for (let i = anchorAt - 1; i >= 0; i--) {
                const item = videoListItems[i];
                const position = positions.get(item.watchId);
                if (position !== undefined && position < cursor) {
                    cursor = position;
                }
                else if (position === undefined && acceptedSet.has(item)) {
                    const bucket = before.get(cursor) || [];
                    bucket.push(item);
                    before.set(cursor, bucket);
                }
            }
            cursor = at;
            const tail = anchorAt >= 0 ? videoListItems.slice(anchorAt + 1) : videoListItems;
            for (const item of tail) {
                const position = positions.get(item.watchId);
                if (position !== undefined && position > cursor) {
                    cursor = position;
                }
                else if (position === undefined && acceptedSet.has(item)) {
                    const bucket = after.get(cursor) || [];
                    bucket.push(item);
                    after.set(cursor, bucket);
                }
            }
            const next = [];
            existing.forEach((item, index) => {
                const previous = before.get(index);
                if (previous) {
                    for (let i = previous.length - 1; i >= 0; i--) {
                        next.push(previous[i]);
                    }
                }
                next.push(item);
                const following = after.get(index);
                if (following) {
                    for (const entry of following) {
                        next.push(entry);
                    }
                }
            });
            model._commit(next, 'tail');
        }
        this._refreshIndex(false);
        return { added: accepted.length, overflow: incoming.length - accepted.length };
    }
    // Task199: insert at an explicit index (same bookkeeping as _insertAll)
    _insertAllAt(videoListItems, index, options) {
        options = options || {};
        const beforeItemIds = new Set(this.model.items.map(item => item.itemId));
        this.model.insertItem(videoListItems, index);
        const added = this._countNewlyAdded(videoListItems, beforeItemIds);
        this._refreshIndex(false);
        return added;
    }
    _insertAll(videoListItems, options) {
        options = options || {};
        const beforeItemIds = new Set(this.model.items.map(item => item.itemId));
        this.model.insertItem(videoListItems, this.getIndex() + 1);
        const added = this._countNewlyAdded(videoListItems, beforeItemIds);
        const item = this.model.findByWatchId(options.watchId);
        if (item) {
            item.isPlayed = true;
            if (!this._activeItem || this.model.indexOf(this._activeItem) < 0) {
                this._activeItem = item;
            }
            this._refreshIndex(false);
        }
        setTimeout(() => this.view.scrollToItem(videoListItems[0]), 1000);
        return added;
    }
    replaceItems(videoListItemsRawData, options) {
        const items = videoListItemsRawData.map(raw => new VideoListItem(raw));
        this._reserveLoadedItems(items, true);
        return this._replaceAll(items, options);
    }
    appendItems(videoListItemsRawData, options) {
        const items = videoListItemsRawData.map(raw => new VideoListItem(raw));
        const bounded = this._boundedBulkItems(items);
        this._reserveLoadedItems(bounded.items);
        return this._appendAll(bounded.items, options);
    }
    insertItems(videoListItemsRawData, options) {
        const items = videoListItemsRawData.map(raw => new VideoListItem(raw));
        const bounded = this._boundedBulkItems(items);
        this._reserveLoadedItems(bounded.items);
        return this._insertAll(bounded.items, options);
    }
    _invalidateAdditiveLoads() {
        // A new list owner invalidates prior append/insert completions.
        this._additiveListGeneration = (this._additiveListGeneration || 0) + 1;
        this._additiveLoadTail = null;
        // Task1194: 前の一覧の判定は要らなくなる
        this._stopJudging();
    }
    _beginAdditiveLoad(options) {
        if (!options.insert && !options.append) {
            return null;
        }
        const previous = this._additiveLoadTail || Promise.resolve();
        let release;
        this._additiveLoadTail = new Promise(resolve => { release = resolve; });
        return {
            previous, release,
            model: this.model,
            generation: this._additiveListGeneration || 0
        };
    }
    _isStaleAdditiveLoad(owner) {
        return !!owner && (this.model !== owner.model ||
            (this._additiveListGeneration || 0) !== owner.generation);
    }
    _waitForAdditiveTurn(networkPromise, owner) {
        if (!owner) {
            return networkPromise;
        }
        // Observe network failures immediately, even while an older add is
        // pending, so deferred rejection cannot become unhandled.
        const settled = Promise.resolve(networkPromise).then(value => ({ ok: true, value }), error => ({ ok: false, error }));
        return owner.previous.then(() => settled).then(result => {
            if (result.ok) {
                return result.value;
            }
            throw result.error;
        });
    }
    _beginReplaceLoad(options) {
        // A newer add/insert request also supersedes an older pending replacement.
        const generation = this._replaceLoadGeneration =
            (this._replaceLoadGeneration || 0) + 1;
        if (options.insert || options.append) {
            return null;
        }
        this._invalidateAdditiveLoads();
        return { generation, model: this.model };
    }
    _isSupersededReplaceLoad(owner) {
        return !!owner && (this._replaceLoadGeneration !== owner.generation ||
            this.model !== owner.model);
    }
    _isStalePlaylistLoad(owner, isCurrent, additiveOwner) {
        return this._isSupersededReplaceLoad(owner) ||
            this._isStaleAdditiveLoad(additiveOwner) ||
            (typeof isCurrent === 'function' && !isCurrent());
    }
    /**
     * Task1191: プレイリストに入れてよい動画か（共有NGの動画は入れない）。判定は PlayListModel._dedupe から呼ばれる。
     * 再生中の動画と、_allowSharedNg で通した動画（投稿者の動画一覧・読み込みの起点）は、NGでも入れる。
     */
    _acceptsItem(item) {
        return !!item.isActive || item === this._activeItem || !!this._sharedNgAllowed?.has(item) ||
            !global.sharedVideoNg?.isNg(item.watchId, item.uniqId);
    }
    _allowSharedNg(items) {
        this._sharedNgAllowed ||= new WeakSet();
        for (const item of items) {
            this._sharedNgAllowed.add(item);
        }
    }
    /** 読み込んだ動画のうち共有NGで入らないものがあれば、件数を伝える一文（無ければ空）。 */
    _sharedNgNotice(items, options, isUploader = false) {
        const playing = [options.watchId, this._activeItem?.watchId].filter(Boolean).map(String);
        this._allowSharedNg(isUploader ? items : items.filter(item => playing.includes(String(item.watchId))));
        const count = items.filter(item => !this._acceptsItem(item)).length;
        return count ? `（共有NGの動画${count}件は除きました）` : '';
    }
    static _toJudgeItem(item) {
        const { count, owner, postedAt } = item, ownerId = String(owner?.id ?? '').replace(/^ch/, '');
        const result = { id: String(item.watchId), title: item.title };
        if (/^\d+$/.test(ownerId)) {
            result[owner.type === 'channel' ? 'channelId' : 'userId'] = ownerId;
        }
        for (const [key, value] of Object.entries({ viewCount: count.view, commentCount: count.comment,
            mylistCount: count.mylist, likeCount: count.like, duration: item.duration })) {
            if (Number.isFinite(value)) {
                result[key] = value;
            }
        }
        const time = Date.parse(postedAt);
        if (time > 0) {
            result.registeredAt = new Date(time).toISOString();
        }
        return result;
    }
    /**
     * Task1194: 検索で入れた動画を「ニコニコランキングNG fix」に判定してもらい、NGと分かったものを後から外す。
     * 対象はこの検索で入れた動画だけ。前から一覧にあった動画、再生中の動画は外さない。
     * Task1195: 一度に全部を頼むと、相手の判定が終わるまで画面が固まる。見えている動画から少しずつ頼む。
     */
    _judgeSearchItems(items, word, options) {
        if (!global.sharedVideoNg) {
            return;
        }
        const inList = new Set(this.model.items);
        const waiting = new Set(items.filter(item => inList.has(item) && !this._sharedNgAllowed?.has(item)));
        if (!waiting.size) {
            return;
        }
        const search = { kind: options.searchType === 'tag' ? 'tag' : 'search', query: String(word ?? ''), waiting };
        if (this._judging) {
            this._judging.searches.push(search);
            return;
        }
        this._judging = { searches: [search], ngItems: new Set(), removed: 0, removeTimer: null,
            // 一覧が描かれて、どの動画が見えているか分かるまで待つ
            nextTimer: setTimeout(() => this._judgeNext(), PlayList.JUDGE_START_DELAY) };
    }
    /** 次に判定してもらう動画。見えている動画（無ければ再生中の動画）から下へ、最後まで行ったら先頭から。 */
    _takeJudgeItems(waiting) {
        const items = this.model.items, visible = items.findIndex(item => !item.isLazy);
        const start = Math.max(0, visible >= 0 ? visible : this.model.indexOf(this._activeItem));
        const result = [];
        for (let i = 0; i < items.length && result.length < PlayList.JUDGE_CHUNK; i++) {
            const item = items[(start + i) % items.length];
            if (waiting.delete(item)) {
                result.push(item);
            }
        }
        return result;
    }
    _judgeNext() {
        const judging = this._judging;
        if (!judging) {
            return;
        }
        let items = [];
        while (judging.searches[0] && !(items = this._takeJudgeItems(judging.searches[0].waiting)).length) {
            judging.searches.shift();
        }
        const search = judging.searches[0];
        if (!search || !global.sharedVideoNg) {
            this._finishJudging();
            return;
        }
        const sent = new Map(items.map(item => [String(item.watchId), item]));
        global.sharedVideoNg.judge(this, () => ({ kind: search.kind, query: search.query, items: items.map(PlayList._toJudgeItem) }), (ngIds, state) => {
            for (const id of ngIds) {
                if (sent.has(id)) {
                    judging.ngItems.add(sent.get(id));
                }
            }
            if (state === 'stopped') {
                this._finishJudging();
                return;
            }
            // 見えている動画はすぐに外す。見えていない動画は、描き直しが続かないようにまとめる
            if ([...judging.ngItems].some(item => !item.isLazy)) {
                this._removeJudgedItems();
            }
            else if (judging.ngItems.size) {
                judging.removeTimer ??= setTimeout(() => this._removeJudgedItems(), PlayList.JUDGE_REMOVE_DELAY);
            }
            if (state === 'done') {
                judging.nextTimer = setTimeout(() => this._judgeNext(), PlayList.JUDGE_INTERVAL);
            }
        });
    }
    _removeJudgedItems() {
        const judging = this._judging;
        if (!judging) {
            return;
        }
        clearTimeout(judging.removeTimer ?? undefined);
        judging.removeTimer = null;
        const ngItems = judging.ngItems, before = this.model.length;
        judging.ngItems = new Set();
        const isKept = (item) => !ngItems.has(item) || item.isActive || item === this._activeItem;
        if (ngItems.size && this.model.removeByFilter(isKept)) {
            judging.removed += before - this.model.length;
            this._refreshIndex(false);
        }
    }
    _finishJudging() {
        this._removeJudgedItems();
        const removed = this._judging?.removed;
        this._stopJudging();
        if (removed) {
            this.emit('command', 'notify', `共有NGの動画${removed}件をプレイリストから除きました`);
        }
    }
    /** 一覧が入れ替わる時など、残りの判定をやめる。 */
    _stopJudging() {
        const judging = this._judging;
        if (!judging) {
            return;
        }
        this._judging = null;
        clearTimeout(judging.nextTimer);
        clearTimeout(judging.removeTimer ?? undefined);
        global.sharedVideoNg?.cancelJudge(this);
    }
    load(playlist, options, msgInfo, isCurrent) {
        this._initializeView();
        options = options || {};
        const replaceOwner = this._beginReplaceLoad(options);
        if (!this._playlistApiLoader) {
            this._playlistApiLoader = PlaylistApiLoader;
        }
        const timeKey = `loadPlaylist #${PlayList._loadSeq = (PlayList._loadSeq || 0) + 1}`;
        window.console.time(timeKey);
        const additiveOwner = this._beginAdditiveLoad(options);
        const loadCurrent = () => !this._isStalePlaylistLoad(replaceOwner, isCurrent, additiveOwner);
        // Task1040: 投稿動画一覧は、投稿ショート動画も一緒に読み込み、投稿日時の順に並べる。
        // playlist.contentType: 'all'（既定）/ 'long'（動画のみ）/ 'short'（ショートのみ）
        const isUploader = playlist?.type === 'user-uploaded';
        const contentType = isUploader && ['long', 'short'].includes(playlist.contentType) ? playlist.contentType : 'all';
        const { contentType: _ignored, ...apiRequest } = playlist || {};
        let shortsNotice = '';
        // Task1042: 投稿動画一覧は「動画○件・ショート○件を読み込みました」と知らせる
        let uploaderCounts = null;
        const uploaderLabel = () => {
            if (!uploaderCounts) {
                return '';
            }
            const parts = [];
            if (contentType !== 'short') {
                parts.push(`動画${uploaderCounts.videos}件`);
            }
            if (contentType !== 'long') {
                parts.push(`ショート${uploaderCounts.shorts}件`);
            }
            return parts.join('・') + 'を読み込みました';
        };
        const loadShorts = () => {
            const loader = this._playlistApiLoader;
            if (!isUploader || contentType === 'long' || typeof loader.loadUserShorts !== 'function') {
                return Promise.resolve([]);
            }
            return loader.loadUserShorts(playlist.id, { maxItems: 10000, isCurrent: loadCurrent }).catch((error) => {
                if (contentType === 'short') {
                    throw error;
                }
                window.console.warn?.('[ZenzaWatch] 投稿ショート動画の取得に失敗しました', { userId: playlist?.id, error: String(error?.message || error) });
                shortsNotice = '（ショート動画は取得できませんでした）';
                return [];
            });
        };
        const loadLong = () => contentType === 'short' ? Promise.resolve([]) :
            this._playlistApiLoader.load({ ...apiRequest,
                // Independent collection safety budget, never the rolling preference.
                maxItems: 10000,
                isCurrent: loadCurrent
            }, msgInfo);
        // Task1041: ショートだけ投稿している人などで投稿動画側の取得が失敗しても、ショートが取れたらそれで読み込む。
        // どちらの失敗も、取得先と理由をコンソールに出す（原因の切り分け用）。
        const network = Promise.allSettled([loadLong(), loadShorts()]).then(([longResult, shortsResult]) => {
            if (shortsResult.status === 'rejected') {
                throw shortsResult.reason;
            }
            const shorts = shortsResult.value || [];
            if (longResult.status === 'rejected') {
                window.console.warn?.('[ZenzaWatch] 投稿動画一覧の取得に失敗しました', { userId: playlist?.id, error: String(longResult.reason?.message || longResult.reason) });
                if (!shorts.length) {
                    throw longResult.reason;
                }
                shortsNotice = '（投稿動画は取得できず、ショート動画だけ読み込みました）';
            }
            const long = longResult.status === 'fulfilled' ? longResult.value : [];
            if (isUploader) {
                window.console.info?.('[ZenzaWatch] 投稿動画一覧', { userId: playlist?.id, contentType,
                    videos: Array.isArray(long) ? long.length : 0, shorts: shorts.length });
            }
            const isShortItem = (item) => item?.content?.contentType === 'short' || /^ss\d+$/.test(String(item?.content?.id || item?.watchId || ''));
            if (isUploader) {
                const all = [...(Array.isArray(long) ? long : []), ...shorts];
                const ids = new Set(), shortIds = new Set();
                for (const item of all) {
                    const id = String(item?.content?.id || item?.watchId || '');
                    if (!id) {
                        continue;
                    }
                    ids.add(id);
                    if (isShortItem(item)) {
                        shortIds.add(id);
                    }
                }
                uploaderCounts = { videos: ids.size - shortIds.size, shorts: shortIds.size };
            }
            if (!shorts.length) {
                return long;
            }
            const seen = new Set();
            const time = (item) => {
                const t = Date.parse(item?.content?.registeredAt || '');
                return Number.isFinite(t) ? t : 0;
            };
            const merged = [...(Array.isArray(long) ? long : []), ...shorts].filter((item) => {
                const id = item?.content?.id || item?.watchId;
                if (!id || seen.has(id)) {
                    return false;
                }
                seen.add(id);
                return true;
            });
            // 新しい順（/v1/playlist/user-uploaded の既定と同じ）。下で古い順に反転される。
            merged.sort((a, b) => time(b) - time(a));
            const info = long?.playlistLoadInfo;
            if (info) {
                Object.defineProperty(merged, 'playlistLoadInfo', { value: info, enumerable: false });
            }
            return merged;
        });
        return this._waitForAdditiveTurn(network, additiveOwner).then(items => {
            if (this._isStalePlaylistLoad(replaceOwner, isCurrent, additiveOwner)) {
                return { status: 'superseded', message: '' };
            }
            const loaded = items.playlistLoadInfo;
            const capacityNotice = loaded?.limited ?
                `（上限${loaded.maxItems}件まで取得${loaded.totalCount !== null ? `／全${loaded.totalCount}件` : ''}）` : '';
            let videoListItems = items.map((item) => VideoListItem.createByMylistItem(item));
            if (videoListItems.length < 1) {
                return Promise.reject({
                    status: 'fail',
                    // Task1042: 種類を絞った投稿動画一覧で0件のときは、そうと分かる文にする
                    message: isUploader && uploaderCounts ?
                        (contentType === 'short' ? '投稿ショート動画はありませんでした' : contentType === 'long' ? '投稿動画（ショート以外）はありませんでした' : '投稿動画はありませんでした') :
                        'プレイリストの取得に失敗しました'
                });
            }
            const sharedNgNotice = this._sharedNgNotice(videoListItems, options, isUploader);
            if (options.shuffle) {
                videoListItems = _.shuffle(videoListItems);
            }
            else if (playlist.type === 'user-uploaded' && playlist.options == null) {
                videoListItems.reverse();
            }
            const bounded = this._boundedBulkItems(videoListItems, !options.insert && !options.append);
            videoListItems = bounded.items;
            // 全部が共有NGなら、今の一覧を空にせずに残す
            if (sharedNgNotice && !videoListItems.length && !bounded.overflow) {
                return { status: 'ok', message: '追加できる動画がありませんでした' + sharedNgNotice };
            }
            this._reserveLoadedItems(videoListItems, !options.insert && !options.append);
            let added = null;
            let overflow = bounded.overflow;
            // Task296: series/user uploads have a meaningful preceding/following order.
            // Generic mylist and search insertion retain their existing semantics.
            if (options.insert && ['series', 'user-uploaded'].includes(playlist.type)) {
                const result = this._insertNeighbourItems(videoListItems, options);
                added = result.added;
                overflow += result.overflow;
            }
            else if (options.insert) {
                added = this._insertAll(videoListItems, options);
            }
            else if (options.append) {
                added = this._appendAll(videoListItems, options);
            }
            else {
                this._replaceAll(videoListItems, options);
            }
            this.emit('update');
            if (overflow && added === 0) {
                return Promise.resolve({
                    status: 'ok',
                    message: `プレイリストの上限により${overflow}件追加できませんでした${capacityNotice}${sharedNgNotice}`
                });
            }
            // Task 041: 1件も増えなかった場合は、そうと分かるメッセージにする
            // （全部すでにプレイリストに入っていた、という状況を利用者が
            //   区別できないと「壊れている」ようにしか見えないため）。
            if (added === 0) {
                return Promise.resolve({
                    status: 'ok',
                    message: `追加できる動画がありませんでした（${videoListItems.length}件すべて既にプレイリストにあります）${capacityNotice}${sharedNgNotice}`
                });
            }
            return Promise.resolve({
                status: 'ok',
                message: (uploaderCounts ?
                    uploaderLabel() + (added !== null ? `（プレイリストに${added}件追加${overflow ? `・上限により${overflow}件追加できませんでした` : ''}）` : '') :
                    added !== null ?
                        `プレイリストに${added}件追加しました${overflow ? `（上限により${overflow}件追加できませんでした）` : ''}` :
                        'プレイリストに読み込みしました') + capacityNotice + shortsNotice + sharedNgNotice
            });
        }, error => {
            if (this._isStalePlaylistLoad(replaceOwner, isCurrent, additiveOwner)) {
                return { status: 'superseded', message: '' };
            }
            throw error;
        }).finally(() => {
            window.console.timeEnd(timeKey);
            if (additiveOwner) {
                additiveOwner.release();
            }
        });
    }
    /**
     * Task 073: 検索でプレイリストに読み込む最大件数（設定 search.limit）を安全な範囲に丸める。
     * 数値以外・古い設定値でも壊れないよう、必ず SEARCH_LIMIT_MIN〜SEARCH_LIMIT_MAX に収める。
     */
    static normalizeSearchLimit(value) {
        const n = parseInt(value, 10);
        if (!isFinite(n) || n <= 0) {
            return PlayList.SEARCH_LIMIT_DEFAULT;
        }
        return Math.min(Math.max(n, PlayList.SEARCH_LIMIT_MIN), PlayList.SEARCH_LIMIT_MAX);
    }
    // Task189: 検索で適用できなかった条件を利用者へ伝える一文（無ければ空）
    static searchNotice(result) {
        const unapplied = (result && Array.isArray(result.unappliedConditions)) ? result.unappliedConditions : [];
        const LABEL = { selectContentType: '動画の長さ種別', channelVideoListingStatus: 'チャンネル動画の掲載', kind: '投稿者の種類(kind)', genre: 'ジャンル' };
        let notice = unapplied.length ? `（未対応のため適用していない条件: ${unapplied.map((key) => LABEL[key] || key).join('、')}）` : '';
        // Task190: 途中のページの取得に失敗した時は、取れた分だけであることを伝える
        if (result && (result.partial === true || result.isPartial === true)) {
            notice += `（途中のページの取得に失敗したため、取得できた${result.returnedCount ?? (result.list || []).length}件だけです）`;
        }
        return notice;
    }
    loadSearchVideo(word, options, limit = PlayList.SEARCH_LIMIT_DEFAULT, isCurrent) {
        this._initializeView();
        limit = PlayList.normalizeSearchLimit(limit);
        if (!this._nicoSearchApiLoader) {
            this._nicoSearchApiLoader = NicoSearchApiV2Loader;
        }
        // Task 074: 同じ語の検索が並行して走るとconsole.timeのラベルが重複して警告になるため、番号を付ける
        const timerLabel = `loadSearchVideos #${PlayList._searchSeq = (PlayList._searchSeq || 0) + 1}`;
        window.console.time(timerLabel);
        options = options || {};
        const replaceOwner = this._beginReplaceLoad(options);
        // Own the additive turn before starting the request, like load() above.
        const additiveOwner = this._beginAdditiveLoad(options);
        const searchCurrent = () => !this._isStalePlaylistLoad(replaceOwner, isCurrent, additiveOwner);
        // Task 067: 検索は NicoSearchApiV2Loader.searchMore() 側で本家と同じ検索API(nvapi)を
        // 使うようになったため、Task 066で追加した「0件の時にnvapiで取り直す」処理は撤去した
        // （同じ条件で同じAPIをもう一度呼ぶだけになるため）。
        let searchResult = null;
        const loadItems = async () => {
            const result = searchResult = await this._nicoSearchApiLoader.searchMore(word, options, limit, searchCurrent);
            const items = (result && result.list) || [];
            return items
                .filter(item => {
                return (item.item_data &&
                    parseInt(item.item_data.deleted, 10) === 0) ||
                    (item.thumbnail_url || '').indexOf('video_deleted') < 0;
            }).map(item => VideoListItem.createByMylistItem(item));
        };
        const network = loadItems();
        return this._waitForAdditiveTurn(network, additiveOwner).then(videoListItems => {
            if (this._isStalePlaylistLoad(replaceOwner, isCurrent, additiveOwner)) {
                return { status: 'superseded', message: '' };
            }
            if (videoListItems.length < 1) {
                const notice = PlayList.searchNotice(searchResult);
                if (searchResult?.status === 'ok' && Array.isArray(searchResult.list)) {
                    const empty = searchResult.count === 0 && searchResult.list.length === 0;
                    return { status: 'ok', message: (empty ?
                            '該当する動画がありませんでした（0件）' : '追加できる動画がありませんでした') + notice };
                }
                return notice ? { status: 'ok', message: '追加できる動画がありませんでした' + notice } : Promise.reject({});
            }
            const sharedNgNotice = this._sharedNgNotice(videoListItems, options);
            const searchNotice = sharedNgNotice + PlayList.searchNotice(searchResult);
            if (options.playlistSort) {
                // 連続再生のために結果を古い順に並べる
                // 検索対象のソート順とは別
                videoListItems = _.sortBy(videoListItems, (item) => item.postedAt + item.sortTitle);
            }
            if (options.shuffle) {
                videoListItems = _.shuffle(videoListItems);
            }
            const bounded = this._boundedBulkItems(videoListItems, !options.insert && !options.append);
            videoListItems = bounded.items;
            // 全部が共有NGなら、今の一覧を空にせずに残す
            if (sharedNgNotice && !videoListItems.length && !bounded.overflow) {
                return { status: 'ok', message: '追加できる動画がありませんでした' + searchNotice };
            }
            this._reserveLoadedItems(videoListItems, !options.insert && !options.append);
            let added = null;
            if (options.insert) {
                added = this._insertAll(videoListItems, options);
            }
            else if (options.append) {
                added = this._appendAll(videoListItems, options);
            }
            else {
                this._replaceAll(videoListItems, options);
            }
            this.emit('update');
            this._judgeSearchItems(videoListItems, word, options);
            if (added === 0) {
                return Promise.resolve({
                    status: 'ok',
                    message: `追加できる動画がありませんでした（${videoListItems.length}件すべて既にプレイリストにあります）` + searchNotice
                });
            }
            return Promise.resolve({
                status: 'ok',
                message: (added !== null ?
                    `検索結果を${added}件プレイリストに追加しました` :
                    '検索結果をプレイリストに読み込みしました') +
                    (bounded.overflow ? `（上限により${bounded.overflow}件追加できませんでした）` : '') + searchNotice
            });
        }, error => {
            if (this._isStalePlaylistLoad(replaceOwner, isCurrent, additiveOwner)) {
                return { status: 'superseded', message: '' };
            }
            throw error;
        }).finally(() => {
            window.console.timeEnd(timerLabel);
            if (additiveOwner) {
                additiveOwner.release();
            }
        });
    }
    /**
     * 動画IDの配列を、その順番のままプレイリストへ追加する（Task 043）。
     *
     * 既存の append(watchId) は1件ずつで、追加のたびに通知を出し
     * 末尾へスクロールする作りのため、コンテンツツリーのように
     * 十数件をまとめて入れる用途には向かない。こちらは
     *
     *  - 動画情報の取得は並行して行い（待ち時間を短くする）
     *  - 並び順は渡された配列の通りに保ち（親→子の順を崩さない）
     *  - 通知は呼び出し側でまとめて1回出せるよう、実際に追加できた件数を返す
     *
     * という形にしてある。情報が取れなかった動画（削除済み等）は
     * タイトル無しの項目として追加する（既存の append と同じ扱い）。
     *
     * @param {string[]} watchIds
     * @param {object} options insert: trueなら現在位置の次に挿入
     * @return {Promise<number>} 実際に追加できた件数
     */
    async appendWatchIds(watchIds, options = {}) {
        this._initializeView();
        if (!Array.isArray(watchIds) || !watchIds.length) {
            return 0;
        }
        // Task192 (COM-04): optional display hints by watchId, used only when the full
        // video information cannot be loaded. They are never written to any cache.
        const hints = options.hints && typeof options.hints === 'object' ? options.hints : null;
        // Task196: 大量のID（親子作品の全件等）は、詳細の取得を待たずに一度で追加する（詳細は表示範囲から補完）
        if (options.deferDetails === true) {
            const details = options.details || await this.loadDetails(watchIds, options.isCancelled);
            return this._appendIdsDeferred(watchIds, options, hints, details);
        }
        const loadOne = (watchId) => this._thumbInfoLoader.load(watchId).then(info => {
            // APIにwatchIdを指定してもvideoIdが返るので上書きする. バッドノウハウ
            info.id = watchId;
            return VideoListItem.createByThumbInfo(info);
        }).catch(() => VideoListItem.createBlankInfo(watchId, hints && hints[watchId]));
        // 一度に全部投げると、数十件・数百件の時にAPIへ一気に負荷をかけてしまう。
        // 並列数を絞って順に処理する（Task 044）。
        // 並び順は watchIds の通りに保つ必要があるので、結果は添字で書き戻す。
        const CONCURRENCY = 8;
        // Task181 (F04): the caller may cancel (video switched / closed / superseded)
        // while metadata is loading; then nothing is added and null is returned.
        const isCancelled = typeof options.isCancelled === 'function' ? options.isCancelled : () => false;
        const items = new Array(watchIds.length);
        for (let i = 0; i < watchIds.length; i += CONCURRENCY) {
            if (isCancelled()) {
                return null;
            }
            const chunk = watchIds.slice(i, i + CONCURRENCY);
            const loaded = await Promise.all(chunk.map(loadOne));
            loaded.forEach((item, j) => { items[i + j] = item; });
        }
        if (isCancelled()) {
            return null;
        }
        const added = options.insert ?
            this._insertAll(items, options) : this._appendAll(items, options);
        this.emit('update');
        return added;
    }
    /**
     * Task1197: まだ情報の無い動画の情報を、100本ずつまとめて取る。戻り値は動画ID → 情報（取れなかった動画は入らない）。
     * 待つのは DETAILS_WAIT_MS まで。過ぎたら取れた分だけで返し、後から届いた分は、入れた後の項目へ反映する。
     * includeKnown は、もう情報のそろっている項目の分も取る（入れ替えで、その項目を外してから入れ直す時）。
     * Firefox のように通信用の窓が動かない環境では毎回待ち切るので、一度何も取れなければ、次からは待たない。
     */
    async loadDetails(watchIds, isCancelled, includeKnown = false) {
        const details = new Map();
        const ids = [...new Set(watchIds.filter(Boolean).map(String))].filter(id => {
            const item = this.model.findByWatchId(id);
            return item && !includeKnown ? item.isBlankData : !global.sharedVideoNg?.isNg(id);
        }).slice(0, this.model.maxItems);
        if (!ids.length || typeof NicoSearchApiV2Loader === 'undefined' ||
            typeof NicoSearchApiV2Loader.lookupVideoInfo !== 'function') {
            return details;
        }
        let late = false;
        const isCurrent = typeof isCancelled === 'function' ? () => !isCancelled() : undefined;
        const loading = NicoSearchApiV2Loader.lookupVideoInfo(ids, rows => {
            this._detailsStalled = false;
            for (const row of rows) {
                details.set(row.id, row);
            }
            if (late) {
                this._applyDetails(details);
            }
        }, isCurrent).catch(() => { });
        if (!this._detailsStalled) {
            let timer = 0;
            await Promise.race([loading, new Promise(resolve => {
                    timer = window.setTimeout(() => { this._detailsStalled = !details.size; resolve(); }, PlayList.DETAILS_WAIT_MS);
                })]);
            window.clearTimeout(timer);
        }
        late = true;
        return details;
    }
    get hasBlankItems() { return this.model.items.some(item => item.isBlankData); }
    /** 情報不明のまま残っている項目を、まとめて取った情報で完全にする */
    _applyDetails(details) {
        for (const item of [...this.model.items]) {
            if (item.isBlankData && details.has(item.watchId)) {
                item.upgradeByThumbInfo(details.get(item.watchId));
            }
        }
    }
    /**
     * Task196: IDの一覧を、動画の詳細（getthumbinfo）の取得を待たずにプレイリストへ追加する。
     *  - 既にプレイリストにある動画は追加しない（詳細も取りに行かない）。
     *  - 上限（model.maxItems）に入りきらない分は追加せず、report.overflow に残す（既存の項目も新しい項目も黙って捨てない）。
     *  - 全件を1回で挿入する（何度にも分けて「再生中の次」へ入れると、後の分が前に来て順番が逆転するため）。
     *  - details（loadDetails の結果）にある動画は、はじめから情報のそろった項目にする（Task1197）。
     *  - それ以外の項目は「情報不明（IDだけ）」で、表示範囲に入った項目から少しずつ詳細を補完する（_scheduleDetailFill）。
     * 戻り値は追加した件数。取消された時は null（何も追加しない）。options.report に内訳を書く。
     */
    _appendIdsDeferred(watchIds, options = {}, hints = null, details = new Map()) {
        const isCancelled = typeof options.isCancelled === 'function' ? options.isCancelled : () => false;
        const report = options.report && typeof options.report === 'object' ? options.report : {};
        const seen = new Set();
        const ids = [];
        for (const id of Array.isArray(watchIds) ? watchIds : []) {
            const key = id == null ? '' : String(id);
            if (!key || seen.has(key)) {
                continue;
            }
            seen.add(key);
            ids.push(key);
        }
        const existing = ids.filter(id => this.model.findByWatchId(id));
        // Task1191: 共有NGの動画は入れない（件数は report.sharedNg）
        const sharedNg = ids.filter(id => !this.model.findByWatchId(id) && id !== String(options.watchId) && !!global.sharedVideoNg?.isNg(id));
        const fresh = ids.filter(id => !this.model.findByWatchId(id) && !sharedNg.includes(id));
        const room = Math.max(0, (this.model.maxItems || 0) - this.model.length);
        const accepted = fresh.slice(0, room);
        const overflow = fresh.slice(room);
        Object.assign(report, { requested: ids.length, existing: existing.length, accepted: accepted.length,
            overflow, capacity: this.model.maxItems, before: this.model.length, added: 0, sharedNg: sharedNg.length });
        if (isCancelled()) {
            return null;
        }
        this._applyDetails(details);
        if (!accepted.length) {
            return 0;
        }
        const items = accepted.map(id => details.has(id) ?
            VideoListItem.createByThumbInfo(details.get(id)) : VideoListItem.createBlankInfo(id, hints && hints[id]));
        this._allowSharedNg(items.filter(item => item.watchId === String(options.watchId)));
        const beforeIds = new Set(this.model.items.map(item => item.watchId));
        // Task199: a resumed batch can be placed right after a given item (the previous batch's last item)
        const anchor = options.insert && options.insertAfterWatchId ? this.model.findByWatchId(options.insertAfterWatchId) : null;
        const added = anchor ? this._insertAllAt(items, this.model.indexOf(anchor) + 1, options) :
            (options.insert ? this._insertAll(items, options) : this._appendAll(items, options));
        report.added = added;
        report.addedIds = accepted.filter(id => !beforeIds.has(id) && this.model.findByWatchId(id));
        report.existingIds = existing;
        this.emit('update');
        this._scheduleDetailFill();
        return added;
    }
    /**
     * Task196: 情報不明（IDだけ）の項目の詳細を、画面に見えている（isLazy=false）項目から順に、少ない並列数で取得して
     * 同じ項目のまま完全にする。見えていない項目は取りに行かない（約1000件の詳細を一度に待たない）。
     * 失敗しても項目とIDは残す（detailFailed）。プレイリストから外れた項目の結果は反映しない。
     */
    _scheduleDetailFill() {
        if (this._detailFillTimer) {
            return;
        }
        this._detailFillTimer = window.setTimeout(() => {
            this._detailFillTimer = null;
            this._fillDetails();
        }, PlayList.DETAIL_FILL_DELAY_MS);
    }
    _fillDetails() {
        const loader = this._thumbInfoLoader;
        if (!loader || typeof loader.load !== 'function') {
            return;
        }
        this._detailRunning = this._detailRunning || 0;
        const slots = PlayList.DETAIL_CONCURRENCY - this._detailRunning;
        if (slots <= 0) {
            return;
        }
        const active = Math.max(0, this.model.activeIndex);
        const candidates = this.model.items
            .map((item, index) => ({ item, index }))
            .filter(({ item }) => item.isBlankData && !item.isLazy && !item.state.detailRequested &&
            (item.state.detailAttempts || 0) < 3 &&
            (item.state.detailRetryAt || 0) <= Date.now() && /^[a-z]{2}\d+$/.test(item.watchId))
            .sort((a, b) => Math.abs(a.index - active) - Math.abs(b.index - active))
            .slice(0, slots);
        for (const { item } of candidates) {
            item.state.detailRequested = true;
            this._detailRunning++;
            Promise.resolve().then(() => loader.load(item.watchId)).then(info => {
                if (this.model.findByItemId(item.itemId) === item && item.isBlankData) {
                    item.upgradeByThumbInfo(info);
                    item.state.detailFailed = false;
                    item.state.detailAttempts = 0;
                    item.state.detailRetryAt = 0;
                }
            }).catch(() => {
                if (this.model.findByItemId(item.itemId) !== item || !item.isBlankData)
                    return;
                const attempts = (item.state.detailAttempts || 0) + 1;
                item.state.detailAttempts = attempts;
                item.state.detailFailed = true;
                if (attempts >= 3)
                    return; // Permanently unavailable videos must not retry forever.
                item.state.detailRequested = false;
                const delay = Math.min(8000, 1000 * 2 ** (attempts - 1));
                item.state.detailRetryAt = Date.now() + delay;
                window.setTimeout(() => {
                    if (this.model.findByItemId(item.itemId) === item && !item.isLazy &&
                        item.isBlankData)
                        this._scheduleDetailFill();
                }, delay);
            }).then(() => {
                this._detailRunning--;
                this._scheduleDetailFill();
            });
        }
    }
    /**
     * Task196: 表示用のヒント（動画ID → {title, thumbnailUrl}）を、情報不明の項目にだけ反映する。戻り値は更新した件数。
     */
    applyHints(hintMap) {
        if (!hintMap) {
            return 0;
        }
        const get = typeof hintMap.get === 'function' ? (id) => hintMap.get(id) : (id) => hintMap[id];
        let n = 0;
        for (const item of this.model.items) {
            if (!item.isBlankData) {
                continue;
            }
            const hint = get(item.watchId);
            if (hint && item.applyHint(hint)) {
                n++;
            }
        }
        return n;
    }
    _notifySharedNg(item) {
        this.emit('command', 'notify', `共有NGの動画なので、プレイリストに入れませんでした: ${item.title}`);
    }
    /** 今の動画の項目。まだ一覧に入っていなければ undefined。 */
    _findCurrent(currentIds) {
        return currentIds.filter(Boolean).map(id => this.model.findByWatchId(id)).find(Boolean);
    }
    /**
     * Task1200: ＠ジャンプのジャンプ先を、今の動画の次に置く。
     * もう一覧の後ろの方にあれば、今の動画の次へ移す。今の動画より前にある動画は動かさない（同じ動画を行き来して終わらなくなるため）。
     * 何もしなかった時は false。
     */
    insertJumpTarget(watchId, currentIds, isCurrent) {
        this._initializeView();
        const model = this.model, item = model.findByWatchId(watchId);
        if (!item) {
            void this.insert(watchId, currentIds, isCurrent);
            return true;
        }
        const anchor = this._findCurrent(currentIds) || this._activeItem;
        if (!anchor || item === this._activeItem || model.indexOf(item) <= model.indexOf(anchor) + 1) {
            return false;
        }
        const next = model.items.filter(other => other !== item);
        next.splice(next.indexOf(anchor) + 1, 0, item);
        model._commit(next, 'tail');
        this._refreshIndex(true);
        return true;
    }
    /**
     * 今の動画の次に入れる。currentIds は今開いている動画のID。
     * 動画は再生できるようになってから一覧に入るので、頼んだ時の _activeItem は1本前の動画のことがある。
     * Task1200: 情報が届いた時に今の動画が一覧にあれば、必ずその次に入れる（以前は1本前の動画の次＝今の動画の前に入っていた）。
     */
    insert(watchId, currentIds = [], isCurrent = () => true) {
        this._initializeView();
        if (this._activeItem && this._activeItem.watchId === watchId) {
            return Promise.resolve();
        }
        const model = this.model;
        const generation = this._additiveListGeneration || 0;
        const anchor = this._activeItem;
        // The numeric position can change while thumbnail metadata is loading.
        // Re-resolve the original playing item against the same playlist model.
        const getInsertIndex = () => {
            if (this.model !== model || (this._additiveListGeneration || 0) !== generation) {
                return null;
            }
            const current = this._findCurrent(currentIds);
            if (current) {
                return model.indexOf(current) + 1;
            }
            // 一覧に入る前に別の動画へ移っていた
            if (!isCurrent()) {
                return null;
            }
            if (anchor) {
                const currentIndex = model.indexOf(anchor);
                return currentIndex >= 0 ? currentIndex + 1 : null;
            }
            return Math.min(model.length, Math.max(0, this._index + 1));
        };
        return this._thumbInfoLoader.load(watchId).then(info => {
            const index = getInsertIndex();
            if (index === null) {
                return;
            }
            // APIにwatchIdを指定してもvideoIdが返るので上書きする. バッドノウハウ
            // チャンネル動画はsoXXXXに統一したいのでvideoIdを使う. バッドノウハウ
            info.id = info.isChannel ? info.id : watchId;
            const item = VideoListItem.createByThumbInfo(info);
            if (!this._acceptsItem(item)) {
                return this._notifySharedNg(item);
            }
            model.insertItem(item, index);
            this._refreshIndex(true);
            this.emit('update');
            this.emit('command', 'notifyHtml', `次に再生: <img src="${item.thumbnail}" style="width: 96px;">${textUtil.escapeToZenkaku(item.title)}`);
        }).catch(result => {
            const index = getInsertIndex();
            if (index === null) {
                return;
            }
            const item = VideoListItem.createBlankInfo(watchId);
            model.insertItem(item, index);
            this._refreshIndex(true);
            this.emit('update');
            window.console.error(result);
            this.emit('command', 'alert', `動画情報の取得に失敗: ${watchId}`);
        });
    }
    insertCurrentVideo(videoInfo) {
        this._initializeView();
        // Task 093: 情報不明（blank）の item も、同じ object のまま完全な情報にする（updateByVideoInfo が blank なら完全化する）。
        // 以前は blank を除外して完全な item を新しく入れようとし、重複で弾かれて「動画情報不明」が残り続けていた。
        // チャンネル動画は、数字のID（contextWatchId）で入れた item が so〜（watchId）になるので、両方で探す。
        const ids = [videoInfo.watchId, videoInfo.contextWatchId].filter(Boolean).map(id => id.toString());
        const matches = (item) => item && ids.includes(item.watchId);
        if (this._activeItem && matches(this._activeItem) && this.model.indexOf(this._activeItem) >= 0) {
            this._activeItem.updateByVideoInfo(videoInfo);
            this._activeItem.isPlayed = true;
            this.scrollToActiveItem();
            return;
        }
        let currentItem = ids.map(id => this.model.findByWatchId(id)).find(Boolean);
        if (currentItem) {
            currentItem.updateByVideoInfo(videoInfo);
            currentItem.isPlayed = true;
            this.setIndex(this.model.indexOf(currentItem));
            this.scrollToActiveItem();
            return;
        }
        const item = VideoListItem.createByVideoInfoModel(videoInfo);
        item.isPlayed = true;
        // The new playing row must be protected before the model trims a full
        // list; marking it active after insert would already have dropped it.
        item.isActive = true;
        if (this._activeItem) {
            this._activeItem.isActive = false;
        }
        this.model.insertItem(item, this._index + 1);
        this._activeItem = this.model.findByItemId(item.itemId) || this.model.findByWatchId(videoInfo.watchId) || null;
        this._refreshIndex(true);
    }
    removeItemByWatchId(watchId) {
        const item = this.model.findByWatchId(watchId);
        if (!item || item.isActive) {
            return;
        }
        this.model.removeItem(item);
        this._refreshIndex(true);
    }
    append(watchId) {
        this._initializeView();
        if (this._activeItem && this._activeItem.watchId === watchId) {
            return Promise.resolve();
        }
        const model = this.model;
        const generation = this._additiveListGeneration || 0;
        const isCurrent = () => this.model === model &&
            (this._additiveListGeneration || 0) === generation;
        return this._thumbInfoLoader.load(watchId).then(info => {
            if (!isCurrent()) {
                return;
            }
            // APIにwatchIdを指定してもvideoIdが返るので上書きする. バッドノウハウ
            info.id = watchId;
            const item = VideoListItem.createByThumbInfo(info);
            //window.console.info(item, info);
            if (!this._acceptsItem(item)) {
                return this._notifySharedNg(item);
            }
            model.appendItem(item);
            this._refreshIndex();
            this.emit('update');
            this.emit('command', 'notifyHtml', `リストの末尾に追加: <img src="${item.thumbnail}" style="width: 96px;">${textUtil.escapeToZenkaku(item.title)}`);
        }).catch(result => {
            if (!isCurrent()) {
                return;
            }
            const item = VideoListItem.createBlankInfo(watchId);
            model.appendItem(item);
            this._refreshIndex(true);
            this.emit('update');
            window.console.error(result);
            this.emit('command', 'alert', '動画情報の取得に失敗: ' + watchId);
        });
    }
    getIndex() {
        return this._activeItem ? this._index : -1;
    }
    setIndex(v, force) {
        v = parseInt(v, 10);
        if (this._index !== v || force) {
            this._index = v;
            if (this._activeItem) {
                this._activeItem.isActive = false;
            }
            this._activeItem = this.model.getItemByIndex(v);
            if (this._activeItem) {
                this._activeItem.isActive = true;
            }
            this.emit('update');
        }
    }
    _refreshIndex(scrollToActive) {
        this.setIndex(this.model.indexOf(this._activeItem), true);
        if (scrollToActive) {
            setTimeout(() => this.scrollToActiveItem(true), 1000);
        }
    }
    _setIndexByItemId(itemId) {
        const item = this.model.findByItemId(itemId);
        if (item) {
            this._setIndexByItem(item);
        }
    }
    _setIndexByItem(item) {
        const index = this.model.indexOf(item);
        if (index >= 0) {
            this.setIndex(index);
        }
    }
    toggleEnable(v) {
        if (!_.isBoolean(v)) {
            this._isEnable = !this._isEnable;
            this.emit('update');
            return;
        }
        if (this._isEnable !== v) {
            this._isEnable = v;
            this.emit('update');
        }
    }
    toggleLoop() {
        this._isLoop = !this._isLoop;
        this.emit('update');
    }
    // Task 093: 並びを逆にした後、再生位置（_index）を再生中の item の新しい位置に直して update を出す（保存にも反映）
    reverse() {
        this._nextOrder();
        this.model.reverse();
        this._refreshIndex();
    }
    shuffle() {
        this._nextOrder();
        this.model.shuffle();
        if (this._activeItem) {
            this.model.removeItem(this._activeItem);
            this.model.insertItem(this._activeItem, 0);
            this.setIndex(0, true);
        }
        else {
            this.setIndex(-1, true);
        }
        this.view.scrollTop(0);
    }
    /** 並べ替えの番号を進める。いいね数を待っている並べ替えは、後から別の並べ替えをしたらやめる。 */
    _nextOrder() { return this._orderSeq = (this._orderSeq || 0) + 1; }
    /**
     * Task1200: いいね数の無い動画の分を、100本ずつまとめて取る。
     * 通信用の窓が動かない環境（Firefox など）では何も届かないので、最初の1件は DETAILS_WAIT_MS までしか待たない。
     */
    async _loadLikes(isCurrent) {
        const missing = new Map(this.model.items.filter(item => item.likeCount === undefined)
            .map(item => [item.watchId, item]));
        if (!missing.size || typeof NicoSearchApiV2Loader === 'undefined' ||
            typeof NicoSearchApiV2Loader.lookupVideoInfo !== 'function') {
            return;
        }
        let found = false;
        const timers = [];
        const loading = NicoSearchApiV2Loader.lookupVideoInfo([...missing.keys()], rows => {
            found = true;
            for (const row of rows) {
                const item = missing.get(row.id);
                if (item?.isBlankData) {
                    item.upgradeByThumbInfo(row);
                }
                else if (item) {
                    item.likeCount = row.like;
                }
            }
        }, isCurrent).catch(() => { });
        timers.push(window.setTimeout(() => {
            if (isCurrent()) {
                this.emit('command', 'notify', 'いいね数を取得中...');
            }
        }, 700));
        await Promise.race([loading, new Promise(resolve => {
                timers.push(window.setTimeout(() => { if (!found) {
                    resolve();
                } }, PlayList.DETAILS_WAIT_MS), window.setTimeout(resolve, PlayList.LIKES_WAIT_MS));
            })]);
        for (const timer of timers) {
            window.clearTimeout(timer);
        }
    }
    async _sortByLike(isDesc) {
        const order = this._nextOrder(), generation = this._additiveListGeneration || 0;
        const isCurrent = () => this._orderSeq === order && (this._additiveListGeneration || 0) === generation;
        await this._loadLikes(isCurrent);
        if (!isCurrent()) {
            return;
        }
        this._applySort('like', isDesc);
        const unknown = this.model.items.filter(item => item.likeCount === undefined).length;
        if (unknown) {
            this.emit('command', 'notify', `いいね数の分からない動画${unknown}本は、最後に並べました`);
        }
    }
    sortBy(key, isDesc) {
        if (key === 'like') {
            void this._sortByLike(!!isDesc);
            return;
        }
        this._nextOrder();
        this._applySort(key, isDesc);
    }
    _applySort(key, isDesc) {
        this.model.sortBy(key, isDesc);
        this._refreshIndex(true);
        setTimeout(() => {
            this.view.scrollToItem(this._activeItem);
        }, 1000);
    }
    removePlayedItem() { this._removeByWatched(true); }
    /** 再生中の動画は残す。記憶を読めない時は、見た動画まで消してしまうので何もしない。 */
    removeUnplayedItem() { this._removeByWatched(false); }
    _removeByWatched(played) {
        // 記憶をまだ読み終えていなければ、終わってから消す
        if (this._watched && !this._watched.isReady) {
            void this._watched.ready().then(() => this._removeByWatched(played));
            return;
        }
        if (!played && !this._watched?.isKnown) {
            this.emit('command', 'alert', '視聴の記憶を読めないため、未視聴の動画を消せませんでした');
            return;
        }
        const before = this.model.length, label = played ? '視聴済み' : '未視聴';
        if (played) {
            this.model.removePlayedItem();
        }
        else {
            this.model.removeUnplayedItem();
        }
        const removed = before - this.model.length;
        this.emit('command', 'notify', removed ? `${label}の動画を${removed}本消しました` : `消せる${label}の動画はありませんでした`);
        this._refreshIndex(true);
        setTimeout(() => this.view.scrollToItem(this._activeItem), 1000);
    }
    removeNonActiveItem() {
        this.model.removeNonActiveItem();
        this._refreshIndex(true);
        this.toggleEnable(false);
    }
    /** Read-only next-N candidate selection for prefetch. Never advances the active item. */
    peekNextIds(count) {
        const result = [];
        const total = this.length;
        const limit = Number.isFinite(count) ? Math.min(32, Math.max(0, Math.floor(count))) : 0;
        if (total < 1 || limit < 1)
            return result;
        const currentIndex = this.getIndex();
        const currentId = currentIndex >= 0 ? this.model.getItemByIndex(currentIndex)?.watchId : null;
        const seen = new Set(typeof currentId === 'string' ? [currentId] : []);
        for (let step = 1; step <= total && result.length < limit; step++) {
            let index = currentIndex + step;
            if (index >= total) {
                if (!this.isLoop)
                    break;
                index %= total;
            }
            if (index === currentIndex)
                break;
            const id = this.model.getItemByIndex(index)?.watchId;
            if (typeof id !== 'string' || !id || seen.has(id))
                continue;
            seen.add(id);
            result.push(id);
        }
        return result;
    }
    /**
     * Task1140: 前（-1）・次（1）に再生する動画を、並びを動かさずに見る（次の動画の案内・前後ボタンの表示用）。
     * selectNext / selectPrevious と同じ決まり（ループ中は端で反対側へ回る）で選ぶ。
     */
    peekNeighbourItem(direction) {
        const len = this.length;
        if (len < 1) {
            return null;
        }
        const index = this.getIndex();
        let target;
        if (index < 0) {
            if (direction < 0) {
                return null;
            }
            target = 0;
        }
        else {
            target = index + direction;
            if (target < 0 || target >= len) {
                if (!this.isLoop) {
                    return null;
                }
                target = (target + len) % len;
            }
            if (target === index) {
                return null;
            }
        }
        const item = this.model.getItemByIndex(target);
        if (!item || typeof item.watchId !== 'string' || !item.watchId) {
            return null;
        }
        return { watchId: item.watchId, title: String(item.title || item.watchId), thumbnail: String(item.thumbnail || '') };
    }
    /** Backward-compatible convenience helper for single-video prefetch. */
    peekNextId() {
        return this.peekNextIds(1)[0] ?? null;
    }
    selectNext() {
        if (!this.hasNext) {
            return null;
        }
        const index = this.getIndex();
        const len = this.length;
        if (len < 1) {
            return null;
        }
        if (index < -1) {
            this.setIndex(0);
        }
        else if (index + 1 < len) {
            this.setIndex(index + 1);
        }
        else if (this.isLoop) {
            this.setIndex((index + 1) % len);
        }
        return this._activeItem ? this._activeItem.watchId : null;
    }
    selectPrevious() {
        const index = this.getIndex();
        const len = this.length;
        if (len < 1) {
            return null;
        }
        if (index < -1) {
            this.setIndex(0);
        }
        else if (index > 0) {
            this.setIndex(index - 1);
        }
        else if (this.isLoop) {
            this.setIndex((index + len - 1) % len);
        }
        else {
            return null;
        }
        return this._activeItem ? this._activeItem.watchId : null;
    }
    scrollToActiveItem(force) {
        if (this._activeItem && (force || !this.view.hasFocus)) {
            this.view.scrollToItem(this._activeItem, force);
        }
    }
    scrollToWatchId(watchId) {
        const item = this.model.findByWatchId(watchId);
        if (item) {
            this.view.scrollToItem(item);
        }
    }
    findByWatchId(watchId) {
        return this.model.findByWatchId(watchId);
    }
    get isEnable() {
        return this._isEnable;
    }
    get isLoop() {
        return this._isLoop;
    }
    get length() {
        return this.model.length;
    }
    get hasNext() {
        const len = this.length;
        return len > 0 && (this.isLoop || this._index < len - 1);
    }
}
/* Task 073: 検索でプレイリストに読み込む最大件数。本家検索API(nvapi)の上限が5000件。 */
PlayList.DETAIL_CONCURRENCY = 2;
PlayList.DETAIL_FILL_DELAY_MS = 200;
PlayList.DETAILS_WAIT_MS = 3000;
PlayList.LIKES_WAIT_MS = 20000;
PlayList.SEARCH_LIMIT_DEFAULT = 1000; // Task 193: 設定の初期値（search.limit）と同じ
PlayList.SEARCH_LIMIT_MIN = 1;
PlayList.SEARCH_LIMIT_MAX = 5000;
//===END===
export {
  PlayList,
  PlayListSession,
  VideoListItem,
  VideoListModel,
  VideoListItemView,
  VideoListView,
  PlayListView,
  PlayListModel,
  VideoList,
  RelatedVideoList
};
