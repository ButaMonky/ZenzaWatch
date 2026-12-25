import {NICORU} from './ZenzaContext';
import _ from 'lodash';
import {global} from './ZenzaContext';
import {BaseViewComponent} from './util';
import {FrameLayer} from '../packages/zenza/src/parts/FrameLayer';
import {CONSTANT} from './constant';
// NICORU（ニコるアイコンの data URL）は src/_template.js の monkey 内で const として定義され、
// 連結ビルドで同じスコープに入る。どのモジュールも export していないため import では表せない（Task 087 / ZW-007）
import {Emitter} from './baselib';
import {bounce, throttle} from '../packages/lib/src/infra/bounce';
import {textUtil} from '../packages/lib/src/text/textUtil';
import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';
import {css} from '../packages/lib/src/css/css';
import {uq} from '../packages/lib/src/uQuery';
import {Clipboard} from '../packages/lib/src/dom/Clipboard';
import {cssUtil} from '../packages/lib/src/css/css';
import {env} from '../packages/lib/src/infra/env';
import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';

// GENERATED FROM tools/typescript-stage1/nico-src/CommentPanel.ts (Task963). Edit the .ts and run npm run nico:sync.
//===BEGIN===
class CommentListModel extends Emitter {
    constructor(params) {
        super();
        this._isUniq = params.uniq;
        this._items = [];
        this._positions = [];
        this._maxItems = params.maxItems || 100;
        this._currentSortKey = 'vpos';
        this._readingEpoch = 0;
        this._isDesc = false;
        this._currentTime = 0;
        this._currentIndex = -1;
    }
    setItem(itemList) {
        this._items = Array.isArray(itemList) ? itemList : [itemList];
    }
    clear() {
        this._readingEpoch++;
        this._items = [];
        this._positions = [];
        this._currentTime = 0;
        this._currentIndex = -1;
        this.emit('update', [], true);
    }
    setChatList(chatList) {
        chatList = chatList.top.concat(chatList.naka, chatList.bottom);
        const items = [];
        const positions = [];
        for (let i = 0, len = chatList.length; i < len; i++) {
            items.push(new CommentListItem(chatList[i]));
            positions.push(parseFloat(chatList[i].vpos, 10) / 100);
        }
        this._items = items;
        this._positions = positions.sort((a, b) => a - b);
        // Same-video replacements keep the clock; clear() resets it on video changes.
        this._currentIndex = -1;
        this.sort();
        this.emit('update', this._items, true);
    }
    removeItemByIndex(index) {
        const target = this._getItemByIndex(index);
        if (!target) {
            return;
        }
        this.removeItem(target);
    }
    get length() {
        return this._items.length;
    }
    _getItemByIndex(index) {
        return this._items[index];
    }
    indexOf(item) {
        return (this._items || []).indexOf(item);
    }
    getItemByIndex(index) {
        const item = this._getItemByIndex(index);
        if (!item) {
            return null;
        }
        return item;
    }
    findByItemId(itemId) {
        itemId = parseInt(itemId, 10);
        return this._items.find((item) => item.itemId === itemId);
    }
    removeItem(item) {
        const beforeLen = this._items.length;
        this._items = this._items.filter((i) => i !== item); //_.pull(this._items, item);
        const afterLen = this._items.length;
        if (beforeLen !== afterLen) {
            this._positions = this._items.map((item) => item.vpos / 100).sort((a, b) => a - b);
            this._currentIndex = -1;
            this.emit('update', this._items);
        }
    }
    _onItemUpdate(item, key, value) {
        this.emit('itemUpdate', item, key, value);
    }
    sortBy(key, isDesc) {
        const table = {
            vpos: 'vpos',
            date: 'date',
            text: 'text',
            user: 'userId',
            nicoru: 'nicoru'
        };
        if (!key) {
            return;
        }
        const func = table[key];
        if (!func) {
            return;
        }
        this._items = key === 'text' ? this._sortedByText() : _.sortBy(this._items, (item) => item[func]);
        if (isDesc) {
            this._items.reverse();
        }
        this._currentSortKey = key;
        this._isDesc = !!isDesc;
        this._currentIndex = -1;
        this.onUpdate(true);
    }
    /** 記号・数字・英字・かな・漢字の順。数字は大きさで比べ、同じ文字のコメントは動画の位置順に並べる。 */
    _sortedByText() {
        const { compare } = new Intl.Collator('ja', { numeric: true });
        return this._items
            .map((item) => ({ item, text: String(item.text ?? '').trim() }))
            .sort((a, b) => compare(a.text, b.text) || a.item.vpos - b.item.vpos)
            .map((entry) => entry.item);
    }
    sort() {
        this.sortBy(this._currentSortKey, this._isDesc);
    }
    get currentSortKey() {
        return this._currentSortKey;
    }
    onUpdate(replaceAll = false) {
        this.emitAsync('update', this._items, replaceAll);
    }
    getInViewIndex(sec) {
        const index = Math.max(0, _.sortedLastIndex(this._positions, sec + 1) - 1);
        return this._isDesc ? Math.max(0, this._positions.length - 1 - index) : index;
    }
    set currentTime(sec) {
        if (this._currentTime !== sec && typeof sec === 'number') {
            this._currentTime = sec;
            const inviewIndex = this.getInViewIndex(sec);
            if (this._currentSortKey === 'vpos' && this._currentIndex !== inviewIndex) {
                this.emit('currentTimeUpdate', sec, inviewIndex);
            }
            this._currentIndex = inviewIndex;
        }
    }
    get currentTime() { return this._currentTime; }
}
/**
 * DOM的に隔離したiframeの中に生成する。
 * かなり実験要素が多いのでまだまだ変わる。
 */
class CommentListView extends Emitter {
    constructor(params) {
        super();
        this._ItemView = CommentListItemView;
        this._itemCss = CommentListItemView.CSS;
        this._className = params.className || 'commentList';
        this._config = params.config || null;
        this._retryGetIframeCount = 0;
        this._maxItems = 100000;
        this._inviewItemList = new Map;
        this._scrollTop = 0;
        this.timeScrollTop = 0;
        this.newItems = [];
        this.removedItems = [];
        this._innerHeight = 100;
        this._model = params.model;
        this._modelUpdateVersion = 0;
        this._isModelUpdatePending = false;
        if (this._model) {
            const update = _.debounce(this._onModelUpdate.bind(this), 500);
            this._model.on('update', (items, replaceAll) => {
                this._isModelUpdatePending = true;
                update(items, replaceAll, ++this._modelUpdateVersion);
            });
        }
        // this.syncScrollTop = throttle.raf(this.syncScrollTop.bind(this));
        this.setScrollTop = throttle.raf(this.setScrollTop.bind(this));
        this._initializeView(params, 0);
    }
    async _initializeView(params) {
        const html = CommentListView.__tpl__.replace('%CSS%', this._itemCss);
        const frame = this.frameLayer = new FrameLayer({
            container: params.container,
            html,
            className: 'commentListFrame'
        });
        const contentWindow = await frame.wait();
        this._initFrame(contentWindow);
    }
    _initFrame(w) {
        this.contentWindow = w;
        const doc = this.document = w.document;
        const body = this.body = doc.body;
        const classList = this.classList = ClassList(body);
        const $body = this._$body = uq(body);
        if (this._className) {
            classList.add(this._className);
        }
        // Task1039: ニコるの見た目（dark=公式ダークモード・既定 / light=公式ライトモード / legacy=旧式の画像）
        const applyNicoruStyle = () => {
            const value = this._config?.props?.['commentPanel.nicoruStyle'];
            const style = ['dark', 'light', 'legacy'].includes(value) ? value : 'dark';
            for (const name of ['dark', 'light', 'legacy']) {
                body.classList.toggle('nicoruStyle-' + name, name === style);
            }
        };
        applyNicoruStyle();
        try {
            this._config?.onkey?.('commentPanel.nicoruStyle', applyNicoruStyle);
        }
        catch (_) { /* 設定が無い環境 */ }
        this._container = doc.querySelector('#listContainer');
        this._$container = uq(this._container);
        this._list = doc.getElementById('listContainerInner');
        if (this._html) {
            this._list.innerHTML = this._html;
        }
        this._$menu = $body.find('.listMenu');
        this._$itemDetail = $body.find('.itemDetailContainer');
        $body
            .on('click', this._onClick.bind(this))
            .on('dblclick', this._onDblClick.bind(this))
            .on('keydown', (e) => global.emitter.emit('keydown', e))
            .on('keyup', (e) => global.emitter.emit('keyup', e))
            .toggleClass('is-guest', !nicoUtil.isLogin())
            .toggleClass('is-premium', nicoUtil.isPremium())
            .toggleClass('is-firefox', env.isFirefox());
        // this.frameLayer.addEventBridge('keydown').addEventBridge('keyup');
        this.frameLayer.frame.addEventListener('visibilitychange', (e) => {
            const { isVisible } = e.detail;
            if (!isVisible) {
                return;
            }
            this._refreshCurrentPoint();
            this._refreshInviewElements();
        });
        this._$menu.on('click', this._onMenuClick.bind(this));
        this._$itemDetail.on('click', this._onItemDetailClick.bind(this));
        this._onScroll = this._onScroll.bind(this);
        this._onScrolling = _.throttle(this._onScrolling.bind(this), 100);
        this._onScrollEnd = _.debounce(this._onScrollEnd.bind(this), 500);
        this._container.addEventListener('scroll', this._onScroll, { passive: true });
        this._$container.on('mouseover', this._onMouseOver.bind(this))
            .on('mouseleave', this._onMouseOut.bind(this))
            .on('wheel', _.throttle(this._onWheel.bind(this), 100), { passive: true });
        w.addEventListener('resize', this._onResize.bind(this));
        this._innerHeight = w.innerHeight;
        this._refreshInviewElements = _.throttle(this._refreshInviewElements.bind(this), 100);
        this._appendNewItems = throttle.raf(this._appendNewItems.bind(this));
        // cssUtil.registerProps(
        // {name: '--current-time', syntax: '<time>', initialValue: cssUtil.s(0), inherits: true, window: w},
        // {name: '--duration', syntax: '<time>', initialValue: cssUtil.s(4), inherits: true, window: w},
        // {name: '--scroll-top',   syntax: '<number>', initialValue: 0, inherits: true, window: w},
        // {name: '--time-scroll-top',   syntax: '<number>', initialValue: 0, inherits: true, window: w},
        // {name: '--inner-height', syntax: '<number>', initialValue: 0, inherits: true, window: w},
        // {name: '--list-height', syntax: '<number>', initialValue: 0, inherits: true, window: w},
        // {name: '--height-pp', syntax: '<length>', initialValue: cssUtil.px(0), inherits: true, window: w},
        // {name: '--trans-y-pp', syntax: '<length>', initialValue: cssUtil.px(0), inherits: true, window: w},
        // {name: '--vpos-time', syntax: '<time>', initialValue: cssUtil.s(0), inherits: true, window: w}
        // );
        cssUtil.setProps([body, '--inner-height', this._innerHeight]);
        this._debouncedOnItemClick = _.debounce(this._onItemClick.bind(this), 300);
        // 互換用
        global.debug.$commentList = uq(this._list);
        global.debug.getCommentPanelItems = () => Array.from(doc.querySelectorAll('.commentListItem'));
        this.emitResolve('frame-ready');
    }
    // Task200: row IDs are disposable; reading state follows the original comment.
    _readingKey(item) {
        const chat = item && item.nicoChat;
        if (!chat) {
            return null;
        }
        const thread = chat.threadId ?? chat.thread, no = Number(chat.no), fork = Number(chat.fork);
        if (thread != null && String(thread) && Number.isSafeInteger(no) && no > 0 && Number.isInteger(fork)) {
            return JSON.stringify([String(thread), fork, no]);
        }
        return chat.id == null ? null : 'pending:' + String(chat.id);
    }
    _captureReadingState() {
        const views = this._itemViews || [], height = CommentListView.ITEM_HEIGHT;
        const changedVideo = this._readingEpoch !== this._model?._readingEpoch;
        const top = changedVideo ? 0 : Math.max(0, this._container?.scrollTop || 0);
        const index = Math.min(views.length - 1, Math.floor(top / height));
        const anchors = [];
        if (!changedVideo) {
            for (let distance = 0; distance < 12; distance++) {
                for (const i of [index + distance, index - distance]) {
                    const key = this._readingKey(views[i]?._item);
                    if (key && !anchors.includes(key)) {
                        anchors.push(key);
                    }
                }
            }
        }
        const previous = (id) => id == null ? null : views.find((v) => String(v._item?.itemId) === String(id))?._item;
        const detail = this._$itemDetail?.[0];
        return { anchors, offset: top % height, scrollTop: top,
            manual: this.isActive || this.isAutoScroll === false || this._model?.currentSortKey !== 'vpos',
            selected: changedVideo ? null : this._readingKey(previous(this._selectedItem?.dataset.itemId)),
            detail: changedVideo || !detail?.classList.contains('show') ? null : this._readingKey(previous(detail.dataset.itemId)) };
    }
    _restoreReadingState(state) {
        if (!state) {
            return;
        }
        const views = this._itemViews || [], byKey = new Map();
        views.forEach((view, index) => { const key = this._readingKey(view._item); if (key && !byKey.has(key)) {
            byKey.set(key, { view, index });
        } });
        this._clearSelectedItem();
        this._selectedItem = null;
        if (state.manual && this._container) {
            const anchor = state.anchors.map((key) => byKey.get(key)).find(Boolean);
            const top = anchor ? anchor.index * CommentListView.ITEM_HEIGHT + state.offset : state.scrollTop;
            const maximum = views.length ? Math.max(0, views.length * CommentListView.ITEM_HEIGHT + 100 - this._innerHeight) : 0;
            this._scrollTop = Math.max(0, Math.min(top, maximum));
            this._container.scrollTop = this._scrollTop;
        }
        const selected = byKey.get(state.selected);
        if (selected) {
            this._selectItem(selected.view.viewElement);
        }
        const detail = byKey.get(state.detail);
        if (detail) {
            this.showItemDetail(detail.view._item);
        }
        else {
            this.hideItemDetail();
        }
    }
    _isReadCurrent(owner) {
        return owner.model === this._model && owner.epoch === (this._model?._readingEpoch ?? 0) &&
            owner.revision === this._modelUpdateVersion;
    }
    async _onModelUpdate(itemList, replaceAll, revision = this._modelUpdateVersion) {
        const owner = { model: this._model,
            epoch: this._model?._readingEpoch ?? 0, revision };
        if (!this._isFrameReady) {
            await this.promise('frame-ready');
        }
        if (!this._isReadCurrent(owner)) {
            return;
        }
        this._isFrameReady = true;
        console.time('update commentlistView');
        this.addClass('updating');
        itemList = Array.isArray(itemList) ? itemList : [itemList];
        // Preserve manual browsing while the list is rebuilt.
        if (replaceAll) {
            this._scrollTop = this._container ? this._container.scrollTop : 0;
        }
        const itemViews = itemList.map((item, i) => new this._ItemView({ item: item, index: i, height: CommentListView.ITEM_HEIGHT }));
        await cssUtil.setProps([this.body, '--list-height',
            Math.max(CommentListView.ITEM_HEIGHT * itemViews.length, this._innerHeight) + 100]);
        if (!this._isReadCurrent(owner) || !this._list) {
            return;
        }
        const readingState = this._captureReadingState();
        this._readingEpoch = this._model?._readingEpoch;
        this._itemViews = itemViews;
        this._isModelUpdatePending = false;
        this.newItems.length = 0;
        this.removedItems.length = 0;
        this._list.textContent = '';
        this._inviewItemList.clear();
        this._$menu.removeClass('show');
        this._refreshCurrentPoint();
        this._restoreReadingState(readingState);
        this._refreshInviewElements();
        window.setTimeout(() => {
            if (!this._isReadCurrent(owner)) {
                return;
            }
            this.removeClass('updating');
            this.emit('update');
        }, 100);
        console.timeEnd('update commentlistView');
    }
    _onClick(e) {
        e.stopPropagation();
        global.emitter.emitAsync('hideHover');
        const item = e.target.closest('.commentListItem');
        if (item) {
            return this._debouncedOnItemClick(e, item);
        }
    }
    _onItemClick(e, item) {
        if (e.target.closest('.nicoru-icon, .nicoru-legacy-icon')) {
            // Display state is committed only after the server accepts the Nicoru.
            // Task1039: ニコった後にもう一度押すとニコるを取り消す（公式と同じ。旧式のアイコンでも同じ）。
            this.emit('command', item.classList.contains('nicotta') ? 'nicoru-cancel' : 'nicoru', item, item.dataset.itemId);
            return;
        }
        // Task1166: 同じコメントをもう一度押したら閉じる
        if (this._$menu.hasClass('show') && this._$menu.attr('data-item-id') === item.dataset.itemId) {
            this._$menu.removeClass('show');
            return;
        }
        this._$menu
            .css('transform', `translate(0, ${item.dataset.top}px)`)
            .attr('data-item-id', item.dataset.itemId)
            .attr('data-is-mine', item.dataset.isMine)
            .addClass('show');
    }
    _onMenuClick(e) {
        const target = e.target.closest('.menuButton');
        this._$menu.removeClass('show');
        if (!target) {
            return;
        }
        const { itemId } = e.target.closest('.listMenu').dataset;
        if (!itemId) {
            return;
        }
        const { command } = target.dataset;
        if (command === 'addUserIdFilter' || command === 'addWordFilter') {
            Array.from(this._list.querySelectorAll(`.item${itemId}`))
                .forEach(e => e.remove());
        }
        this.emit('command', command, null, itemId);
    }
    _onItemDetailClick(e) {
        const target = e.target.closest('.command');
        if (!target) {
            return;
        }
        const itemId = this._$itemDetail.attr('data-item-id');
        if (!itemId) {
            return;
        }
        const { command, param } = target.dataset;
        if (command === 'hideItemDetail') {
            return this.hideItemDetail();
        }
        if (command === 'reloadComment') {
            this.hideItemDetail();
        }
        this.emit('command', command, param, itemId);
    }
    _clearSelectedItem() {
        if (this._selectedItem) {
            this._selectedItem.classList.remove('is-active');
            this._selectedItem = null;
        }
    }
    _selectItem(item) {
        if (!item) {
            return;
        }
        this._clearSelectedItem();
        this._selectedItem = item;
        item.classList.add('is-active');
        // Task1166: ダブルクリックの印（点線）は少しだけ出して消す（残り続けて変に見えた）
        window.clearTimeout(this._selectTimer);
        this._selectTimer = window.setTimeout(() => this._clearSelectedItem(), 1500);
    }
    _onDblClick(e) {
        e.stopPropagation();
        const item = e.target.closest('.commentListItem');
        if (!item) {
            return;
        }
        e.preventDefault();
        this._selectItem(item);
        const itemId = item.dataset.itemId;
        this.emit('command', 'select', null, itemId);
    }
    _onMouseMove() {
        this.isActive = true;
        this.addClass('is-active');
    }
    _onMouseOver(e) {
        this.isActive = true;
        this.addClass('is-active');
        // Task1166: 「？・copy・NGuser…」のボタンは、ほかのコメントに乗ったら閉じる（押したあと出続けていた）
        if (this._$menu?.hasClass('show') && !e?.target?.closest?.('.listMenu')) {
            const item = e?.target?.closest?.('.commentListItem');
            if (item && item.dataset.itemId !== this._$menu.attr('data-item-id')) {
                this._$menu.removeClass('show');
            }
        }
    }
    _onWheel() {
        this.isActive = true;
        // this.syncScrollTop();
        this.addClass('is-active');
    }
    _onMouseOut() {
        this.isActive = false;
        // Task1166: 欄からマウスが出たら、ボタンとダブルクリックの印を消す
        this._$menu?.removeClass('show');
        this._clearSelectedItem();
        // this.syncScrollTop();
        this.removeClass('is-active');
    }
    _onResize() {
        this._innerHeight = this.contentWindow.innerHeight;
        cssUtil.setProps([this.body, '--inner-height', this._innerHeight]);
        // this.syncScrollTop();
        this._refreshInviewElements();
    }
    _onScroll(e) {
        if (!this.hasClass('is-scrolling')) {
            this.addClass('is-scrolling');
        }
        // self.console.log('scroll', this._container.scrollTop, e);
        this._onScrolling();
        this._onScrollEnd();
    }
    _onScrolling() {
        this.syncScrollTop();
        this._refreshInviewElements();
    }
    _onScrollEnd() {
        this.removeClass('is-scrolling');
        // this.syncScrollTop();
    }
    _refreshInviewElements() {
        if (!this._list || !this.frameLayer.isVisible) {
            return;
        }
        const itemHeight = CommentListView.ITEM_HEIGHT;
        const scrollTop = this._scrollTop;
        const innerHeight = this._innerHeight;
        const windowBottom = scrollTop + innerHeight;
        const itemViews = this._itemViews || [];
        const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - 10);
        const endIndex = Math.min(itemViews.length, Math.floor(windowBottom / itemHeight) + 10);
        let changed = 0;
        const newItems = this.newItems, inviewItemList = this._inviewItemList;
        for (let i = startIndex; i < endIndex; i++) {
            if (inviewItemList.has(i) || !itemViews[i]) {
                continue;
            }
            changed++;
            newItems.push(itemViews[i].viewElement);
            inviewItemList.set(i, itemViews[i]);
        }
        const removedItems = this.removedItems;
        for (const i of inviewItemList.keys()) {
            if (i >= startIndex && i <= endIndex) {
                continue;
            }
            changed++;
            removedItems.push(inviewItemList.get(i).viewElement);
            inviewItemList.delete(i);
        }
        if (changed < 1) {
            return;
        }
        this._appendNewItems();
    }
    _appendNewItems() {
        if (this.removedItems.length) {
            for (const e of this.removedItems) {
                e.remove();
            }
            this.removedItems.length = 0;
        }
        if (!this.newItems.length) {
            return;
        }
        const f = this._appendFragment = this._appendFragment || document.createDocumentFragment();
        f.append(...this.newItems);
        this._list.append(f);
        for (const e of this.newItems) {
            e.style.contentVisibility = 'visible';
        }
        this.newItems.length = 0;
    }
    _updatePerspective() {
        const keys = Object.keys(this._inviewItemList);
        let avr = 0;
        if (!this._inviewItemList.size) {
            avr = 50;
        }
        else {
            let min = 0xffff;
            let max = -0xffff;
            keys.forEach(key => {
                let item = this._inviewItemList.get(key);
                min = Math.min(min, item.time3dp);
                max = Math.max(max, item.time3dp);
                avr += item.time3dp;
            });
            avr = avr / keys.length * 100 + 50; //max * 100; //(min + max) / 2 + 10; //50 + avr / keys.length;
        }
        this._list.style.transform = `translateZ(-${avr}px)`;
    }
    addClass(className) {
        this.classList && this.classList.add(className);
    }
    removeClass(className) {
        this.classList && this.classList.remove(className);
    }
    toggleClass(className, v) {
        this.classList && this.classList.toggle(className, v);
    }
    hasClass(className) {
        return this.classList.contains(className);
    }
    find(query) {
        return this.document.querySelectorAll(query);
    }
    syncScrollTop() {
        if (!this.contentWindow || !this.frameLayer.isVisible) {
            return;
        }
        if (this.isActive) {
            this._scrollTop = this._container.scrollTop;
        }
    }
    setScrollTop(v) {
        if (!this.contentWindow || this._isModelUpdatePending || this.isActive ||
            this.isAutoScroll === false || (this._model && this._model.currentSortKey !== 'vpos')) {
            return;
        }
        this._scrollTop = v;
        if (!this.frameLayer.isVisible) {
            return;
        }
        // this._container.removeEventListener('scroll', this._onScroll);
        this._container.scrollTop = v;
        // this._container.addEventListener('scroll', this._onScroll, {passive: true});
    }
    _refreshCurrentPoint() {
        const model = this._model;
        if (!model || model.currentSortKey !== 'vpos') {
            return;
        }
        this.setCurrentPoint(model.currentTime, model.getInViewIndex(model.currentTime), this.isAutoScroll);
    }
    setCurrentPoint(sec, idx, isAutoScroll) {
        this.isAutoScroll = isAutoScroll;
        if (!this.contentWindow || !this._itemViews || this._isModelUpdatePending) {
            return;
        }
        const innerHeight = this._innerHeight;
        const itemViews = this._itemViews;
        const len = itemViews.length;
        const view = itemViews[idx];
        if (len < 1 || !view) {
            this.timeScrollTop = 0;
            if (!this.isActive && isAutoScroll) {
                this.setScrollTop(0);
            }
            return;
        }
        const itemHeight = CommentListView.ITEM_HEIGHT;
        const top = Math.max(0, view.top - innerHeight + itemHeight);
        this.timeScrollTop = top;
        this.isAutoScroll = isAutoScroll;
        // cssUtil.setProps(
        //   [this.body, '--time-scroll-top', top],
        //   [this.body, '--current-time', css.s(sec)]
        // );
        if (!this.isActive && isAutoScroll) {
            this.setScrollTop(top);
        }
    }
    showItemDetail(item) {
        const $d = this._$itemDetail;
        $d.attr('data-item-id', item.itemId);
        $d.find('.resNo').text(item.no).end()
            .find('.vpos').text(item.timePos).end()
            .find('.time').text(item.formattedDate).end()
            .find('.userId').text(item.userId).end()
            .find('.cmd').text(item.cmd).end()
            .find('.text').text(item.text).end()
            .addClass('show');
        global.debug.$itemDetail = $d;
    }
    hideItemDetail() {
        this._$itemDetail.removeClass('show');
    }
}
CommentListView.ITEM_HEIGHT = 40;
CommentListView.__css__ = '';
CommentListView.__tpl__ = (`
<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>CommentList</title>
<style type="text/css">
  ${CONSTANT.BASE_CSS_VARS}

  body {
    user-select: none;
    margin: 0;
    padding: 0;
    overflow: hidden;
  }

  body .is-debug {
    perspective: 100px;
    perspective-origin: left top;
    transition: perspective 0.2s ease;
  }

  body.is-scrolling #listContainerInner *{
    pointer-events: none;
  }

  .is-firefox .virtualScrollBarContainer {
    content: '';
    position: fixed;
    top: 0;
    right: 0;
    width: 16px;
    height: 100vh;
    background: var(--zt-overlay-dark, rgba(0, 0, 0, 0.6));
    z-index: 100;
    contain: strict;
    pointer-events: none;
  }

  #listContainer {
    position: absolute;
    top: -1px;
    left:0;
    margin: 0;
    padding: 0;
    width: 100vw;
    height: 100vh;
    overflow-y: scroll;
    overflow-x: hidden;
    overscroll-behavior: none;
    will-change: transform;
    scrollbar-width: 16px;
    scrollbar-color: var(--zt-info-strong, #039393);
  }
  .is-firefox #listContainer {
    will-change: auto;
  }

  #listContainerInner {
    height: calc(var(--list-height) * 1px);
    min-height: calc(100vh + 100px);
  }

  .is-debug #listContainerInner {
    transform-style: preserve-3d;
    transform: translateZ(-50px);
    transition: transform 0.2s;
  }

  #listContainerInner:empty::after {
    content: 'コメントは空です';
    color: var(--zt-text-inverse, #666);
    display: inline-block;
    text-align: center;
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    pointer-events: none;
  }

  .is-guest .forMember {
    display: none !important;
  }

  .itemDetailContainer {
    position: fixed;
    display: block;
    top: 50%;
    left: 50%;
    line-height: normal;
    min-width: 280px;
    max-height: 100%;
    overflow-y: scroll;
    overscroll-behavior: none;
    font-size: 14px;
    transform: translate(-50%, -50%);
    opacity: 0;
    pointer-events: none;
    z-index: 100;
    border: 2px solid var(--zt-warning, #fc9);
    background-color: var(--zt-overlay-light, rgba(255, 255, 232, 0.9));
    box-shadow: 4px 4px 0 var(--zt-accent-translucent, rgba(99, 99, 66, 0.8));
    transition: opacity 0.2s;
  }

  .itemDetailContainer.show {
    opacity: 1;
    pointer-events: auto;
  }
  .itemDetailContainer>* {
  }
  .itemDetailContainer * {
    word-break: break-all;
  }
  .itemDetailContainer .reloadComment {
    display: inline-block;
    padding: 0 4px;
    cursor: pointer;
    transform: scale(1.4);
    transition: transform 0.1s;
  }
  .itemDetailContainer .reloadComment:hover {
    transform: scale(1.8);
  }
  .itemDetailContainer .reloadComment:active {
    transform: scale(1.2);
    transition: none;
  }
  .itemDetailContainer .resNo,
  .itemDetailContainer .vpos,
  .itemDetailContainer .time,
  .itemDetailContainer .userId,
  .itemDetailContainer .cmd {
    font-size: 12px;
  }
  .itemDetailContainer .time {
    cursor: pointer;
    color: var(--zt-info-strong, #339);
  }
  .itemDetailContainer .time:hover {
    text-decoration: underline;
  }
  .itemDetailContainer .time:hover:after {
    position: absolute;
    content: '${'\\00231A'} 過去ログ';
    right: 16px;
    text-decoration: none;
    transform: scale(1.4);
  }
  .itemDetailContainer .resNo:before,
  .itemDetailContainer .vpos:before,
  .itemDetailContainer .time:before,
  .itemDetailContainer .userId:before,
  .itemDetailContainer .cmd:before {
    display: inline-block;
    min-width: 50px;
  }
  .itemDetailContainer .resNo:before {
    content: 'no';
  }
  .itemDetailContainer .vpos:before {
    content: 'pos';
  }
  .itemDetailContainer .time:before {
    content: 'date';
  }
  .itemDetailContainer .userId:before {
    content: 'user';
  }
  .itemDetailContainer .cmd:before {
    content: 'cmd';
  }
  .itemDetailContainer .text {
    border: 1px inset var(--zt-border-light, #ccc);
    padding: 8px;
    margin: 4px 8px;
  }
  .itemDetailContainer .close {
    border: 2px solid var(--zt-border, #666);
    width: 50%;
    cursor: pointer;
    text-align: center;
    margin: auto;
    user-select: none;
  }

  .is-firefox .timeBar { display: none !important; }
  /*.timeBar {
    position: fixed;
    visibility: hidden;
    z-index: 110;
    right: 0;
    top: 1px;
    width: 14px;
    --height-pp:  calc(1px * var(--inner-height) * var(--inner-height) / var(--list-height));
    --trans-y-pp: calc((1px * var(--inner-height) - var(--height-pp)) * var(--time-scroll-top) / var(--list-height));
    min-height: 10px;
    height: var(--height-pp);
    max-height: 100vh;
    transform: translateY(var(--trans-y-pp));
    pointer-events: none;
    will-change: transform;
    border: 1px dashed var(--zt-special, #e12885);
    opacity: 0.8;
  }
  .timeBar::after {
    width: calc(100% + 6px);
    height: calc(100% + 6px);
    left: -3px;
    top: -3px;
    content: '';
    position: absolute;
    border: 2px solid var(--zt-border-dark, #2b2b2b);
    outline: 2px solid var(--zt-border-dark, #2b2b2b);
    outline-offset: -5px;
    box-sizing: border-box;
  }*/
  body:hover .timeBar {
    visibility: visible;
  }
  .virtualScrollBar {
    display: none;
  }
/*
  .is-firefox .virtualScrollBar {
    display: inline-block;
    position: fixed;
    z-index: 100;
    right: 0;
    top: 0px;
    width: 16px;
    --height-pp: calc( 1px * var(--inner-height) * var(--inner-height) / var(--list-height) );
    --trans-y-pp: calc( 1px * var(--inner-height) * var(--scroll-top) / var(--list-height));
    height: var(--height-pp);
    background: var(--zt-info-strong, #039393);
    max-height: 100vh;
    transform: translateY(var(--trans-y-pp));
    pointer-events: none;
    will-change: transform;
    z-index: 110;
  }
*/
</style>
<style id="listItemStyle">%CSS%</style>
<body class="zenzaRoot">
  <div class="itemDetailContainer">
    <div class="resNo"></div>
    <div class="vpos"></div>
    <div class="time command" data-command="reloadComment"></div>
    <div class="userId"></div>
    <div class="cmd"></div>
    <div class="text"></div>
    <div class="command close" data-command="hideItemDetail">O K</div>
  </div>
  <div class="virtualScrollBarContainer"><div class="virtualScrollBar"></div></div><div class="timeBar"></div>
  <div id="listContainer">
    <div class="listMenu">
      <span class="menuButton itemDetailRequest" data-command="itemDetailRequest" title="詳細">？</span>
      <span class="menuButton removeComment"     data-command="removeComment" title="コメントを削除">delete</span>
      <span class="menuButton clipBoard"         data-command="clipBoard" title="クリップボードにコピー">copy</span>
      <span class="menuButton addUserIdFilter"   data-command="addUserIdFilter" title="NGユーザー">NGuser</span>
      <span class="menuButton addUserIdWhitelist" data-command="addUserIdWhitelist" title="ホワイトユーザー（NGに関係なく表示）">White</span>
      <span class="menuButton addWordFilter"     data-command="addWordFilter" title="NGワード">NGword</span>
    </div>
    <div id="listContainerInner"></div>
  </div>
</body>
</html>

  `).trim();
const CommentListItemView = (() => {
    // なんか汎用性を持たせようとして失敗してる奴
    // ここはDOM的に隔離されてるので外部要因との干渉を考えなくてよい
    const CSS = (`
      * {
        box-sizing: border-box;
      }

      body {
        background: var(--zt-surface-0, #000);
        margin: 0;
        padding: 0;
        overflow: hidden;
        line-height: 0;
      }

      ${CONSTANT.SCROLLBAR_CSS}

      .listMenu {
        position: absolute;
        width: 100%;
        right: 0;
        z-index: 100;

        display: flex;
        flex-direction: row;
        justify-content: flex-end;
        gap: 8px;
        padding-inline: 8px;
      }

      .listMenu:not(.show) {
        display: none;
      }

      .listMenu  .menuButton {
        font-size: 13px;
        line-height: 20px;
        border: 1px solid var(--zt-border, #666);
        color: var(--zt-text-0, #fff);
        background: var(--zt-surface-3, #666);
        cursor: pointer;
        text-align: center;
        width: 48px;
      }

      .listMenu .menuButton:hover {
        border: 1px solid var(--zt-border-light, #ccc);
        box-shadow: 2px 2px 2px var(--zt-shadow, #333);
      }

      .listMenu .menuButton:active {
        box-shadow: none;
        transform: translate(0, 1px);
      }

      .listMenu .itemDetailRequest {
        width: auto;
        padding: 0 8px;
      }

      /* 自分の投稿をNGに突っ込む奴いるのかな？とは思いつつ残す。どっかで消すかなんかしたい
      .listMenu[data-is-mine="true"] .addWordFilter {
        display: none;
      }

      .listMenu[data-is-mine="true"] .addUserIdFilter {
        display: none;
      }*/

      .listMenu:not([data-is-mine="true"]) .removeComment {
        display: none;
      }

      .commentListItem {
        position: absolute;
        display: inline-block;
        will-change: transform;
        width: 100%;
        height: 40px;
        line-height: 20px;
        font-size: 20px;
        white-space: nowrap;
        margin: 0;
        padding: 0;
        background: var(--zt-surface-1, #222);
        z-index: 50;
        contain: strict;
      }
      .is-firefox .commentListItem {
        contain: layout !important;
        width: calc(100vw - 16px);
        will-change: auto;
      }

      .is-active .commentListItem {
        pointer-events: auto;
      }

      .commentListItem * {
        cursor: default;
      }

      .commentListItem.odd {
        background: var(--zt-surface-2, #333);
      }
      .commentListItem[data-nicoru] {
        background: var(--zt-surface-1, #332);
      }
      .commentListItem.odd[data-nicoru] {
        background: var(--zt-surface-2, #443);
      }
      .commentListItem[data-nicoru]:hover::before {
        position: absolute;
        content: attr(data-nicoru);
        color: var(--zt-text-1, #ccc);
        font-size: 12px;
        left: 80px;
      }
      /* Task1038: ニコるのアイコンと動きを公式と同じにする（形・色・1秒の動きは公式CSSに合わせた）。 */
      /* Task1039: 色は設定で選ぶ。既定は公式のダークモードと同じ（線 #999 → ニコると #fcd842、地 #262626）。 */
      body, body.nicoruStyle-dark {
        --nicoru-off-fg: #999; --nicoru-off-bg: #262626; --nicoru-on-fg: #fcd842; --nicoru-on-bg: #262626;
      }
      body.nicoruStyle-light {
        --nicoru-off-fg: #999; --nicoru-off-bg: #fff; --nicoru-on-fg: #262626; --nicoru-on-bg: #fcd842;
      }
      body:not(.nicoruStyle-legacy) .commentListItem .nicoru-legacy-icon,
      body.nicoruStyle-legacy .commentListItem .nicoru-icon,
      body.nicoruStyle-legacy .commentListItem .nicoru-effect { display: none; }
      /* 旧式（以前の ZenzaWatch の画像アイコン）。ニコると270°回って金色に光る。 */
      .commentListItem .nicoru-legacy-icon {
        position: absolute; pointer-events: auto; display: inline-block; cursor: pointer; visibility: hidden;
        transition: transform 0.2s linear, filter 0.2s; transform-origin: center;
        left: 50px; top: -2px; width: 24px; height: 24px; contain: strict;
      }
      .commentListItem:hover .nicoru-legacy-icon { visibility: visible; }
      .commentListItem.nicotta .nicoru-legacy-icon {
        visibility: visible; transform: rotate(270deg); filter: drop-shadow(0px 0px 6px gold);
      }
      .commentListItem .nicoru-icon {
        --nicoru-fg: var(--nicoru-off-fg);
        --nicoru-bg: var(--nicoru-off-bg);
        position: absolute;
        pointer-events: auto;
        display: inline-block;
        cursor: pointer;
        visibility: hidden;
        transition: transform 0.2s ease-in;
        transform-origin: center;
        left: 50px;
        top: 0;
        width: 20px;
        height: 20px;
        overflow: visible;
      }
      .commentListItem .nicoru-icon .nicoru-background { fill: var(--nicoru-bg); }
      .commentListItem .nicoru-icon .nicoru-frame,
      .commentListItem .nicoru-icon .nicoru-mouth { fill: var(--nicoru-fg); }
      .commentListItem .nicoru-icon .nicoru-left-eye,
      .commentListItem .nicoru-icon .nicoru-right-eye,
      .commentListItem .nicoru-icon .nicoru-right-eye-wink { stroke: var(--nicoru-fg); }
      .commentListItem .nicoru-icon .nicoru-right-eye-wink {
        transform-box: fill-box; transform-origin: left center; transform: scaleX(0);
      }
      .commentListItem .nicoru-icon .nicoru-right-eye { transform-box: fill-box; transform-origin: center bottom; }
      .commentListItem .nicoru-effect {
        position: absolute; left: 70px; top: -7px; width: 9px; height: 20px;
        pointer-events: none; overflow: visible; visibility: hidden;
      }
      .commentListItem .nicoru-effect path { stroke: #fcd842; }
      .commentListItem:hover .nicoru-icon {
        visibility: visible;
      }
      /* ニコった状態は公式と同じく -90° に倒して色だけ変える（目は開いたまま）。
         もう一度押すと取り消し、0.2秒で元の向きに戻る（公式の transition: transform 0.2s ease-in）。 */
      .commentListItem.nicotta .nicoru-icon {
        visibility: visible;
        transform: rotate(-90deg);
        --nicoru-fg: var(--nicoru-on-fg);
        --nicoru-bg: var(--nicoru-on-bg);
      }
      .commentListItem.is-nicoruPending .nicoru-icon,
      .commentListItem.is-nicoruPending .nicoru-legacy-icon { pointer-events: none; opacity: .6; }
      .commentListItem.nicoru-animated .nicoru-icon {
        animation: zenzaNicoruRotate 1s ease-in-out forwards;
      }
      .commentListItem.nicoru-animated .nicoru-icon .nicoru-background { animation: zenzaNicoruBg 1s ease-in-out both; }
      .commentListItem.nicoru-animated .nicoru-icon .nicoru-frame,
      .commentListItem.nicoru-animated .nicoru-icon .nicoru-mouth { animation: zenzaNicoruFill 1s ease-in-out both; }
      .commentListItem.nicoru-animated .nicoru-icon .nicoru-left-eye { animation: zenzaNicoruStroke 1s ease-in-out both; }
      .commentListItem.nicoru-animated .nicoru-icon .nicoru-right-eye {
        animation: zenzaNicoruEyeClose 1s ease-in-out forwards, zenzaNicoruStroke 1s ease-in-out both;
      }
      .commentListItem.nicoru-animated .nicoru-icon .nicoru-right-eye-wink {
        animation: zenzaNicoruEyeOpen 1s ease-in-out forwards, zenzaNicoruStroke 1s ease-in-out both;
      }
      .commentListItem.nicoru-animated .nicoru-effect { visibility: visible; }
      .commentListItem.nicoru-animated .nicoru-effect path { animation: zenzaNicoruEffect 1s ease-in-out forwards; }
      @keyframes zenzaNicoruRotate {
        0% { transform: rotate(0); } 25% { transform: rotate(-20deg); } 50% { transform: rotate(30deg); }
        65% { transform: rotate(30deg); } 100% { transform: rotate(-90deg); }
      }
      @keyframes zenzaNicoruEyeClose {
        0%, 35% { transform: scaleY(1); } 50%, 65% { transform: scaleY(0); } 85%, 100% { transform: scaleY(1); }
      }
      @keyframes zenzaNicoruEyeOpen {
        0%, 35% { transform: scaleX(0); } 50%, 65% { transform: scaleX(1); } 85%, 100% { transform: scaleX(0); }
      }
      @keyframes zenzaNicoruEffect {
        0%, 35% { stroke-dashoffset: -8px; } 50%, 65% { stroke-dashoffset: 0; } 85%, 100% { stroke-dashoffset: -8px; }
      }
      @keyframes zenzaNicoruFill { 0%, 49% { fill: var(--nicoru-off-fg); } 50%, 100% { fill: var(--nicoru-on-fg); } }
      @keyframes zenzaNicoruStroke { 0%, 49% { stroke: var(--nicoru-off-fg); } 50%, 100% { stroke: var(--nicoru-on-fg); } }
      @keyframes zenzaNicoruBg { 0%, 49% { fill: var(--nicoru-off-bg); } 50%, 100% { fill: var(--nicoru-on-bg); } }

      .commentListItem.updating {
        opacity: 0.5;
        cursor: wait;
      }

      .commentListItem .info {
        display: flex;
        justify-content: space-between;
        width: 100%;
        font-size: 14px;
        height: 20px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        color: var(--zt-text-2, #888);
        margin: 0;
        padding: 0 8px 0;
      }
      .commentListItem[data-valhalla="1"] .info {
        color: var(--zt-danger, #f88);
      }
      .commentListItem .timepos {
        display: inline-block;
        width: 100px;
      }

      .commentListItem .text {
        display: block;
        font-size: 16px;
        height: 20px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        color: var(--zt-text-1, #ccc);
        margin: 0;
        padding: 0 8px;
        font-family: '游ゴシック', 'Yu Gothic', 'YuGothic', arial, 'Menlo';
        font-feature-settings: "palt" 1;
      }
      .commentListItem[data-valhalla="1"] .text {
        color: red;
        font-weight: bold;
      }

      .is-active .commentListItem:hover {
        overflow-x: hidden;
        overflow-y: visible;
        z-index: 60;
        height: auto;
        box-shadow: 2px 2px 2px var(--zt-shadow, #000), 2px -2px 2px var(--zt-shadow, #000);
        contain: layout style paint;
      }

      .is-active .commentListItem:hover .text {
        white-space: normal;
        word-break: break-all;
        height: auto;
      }

      .commentListItem.fork1 .timepos {
        text-shadow: 1px 1px 0 var(--zt-success-strong, #008800), -1px -1px 0 var(--zt-success-strong, #008800) !important;
      }
      .commentListItem:where(.fork2, .fork3) .timepos {
        opacity: 0.6;
      }
      .commentListItem.fork1 .text {
        font-weight: bolder;
      }

      .commentListItem.subThread {
        opacity: 0.6;
      }

      /* Task1166: ダブルクリックした行の印。行の内側に細く出し、少しで消す（外へ4pxはみ出して隣の行に重なっていた） */
      .commentListItem.is-active {
        outline: dashed 1px var(--zt-accent, #ff8);
        outline-offset: -2px;
      }

      .font-gothic .text {font-family: "游ゴシック", "Yu Gothic", 'YuGothic', "ＭＳ ゴシック", "IPAMonaPGothic", sans-serif, Arial, Menlo;}
      .font-mincho .text {font-family: "游明朝体", "Yu Mincho", 'YuMincho', Simsun, Osaka-mono, "Osaka−等幅", "ＭＳ 明朝", "ＭＳ ゴシック", "モトヤLシーダ3等幅", 'Hiragino Mincho ProN', monospace;}
      .font-defont .text {font-family: 'Yu Gothic', 'YuGothic', "ＭＳ ゴシック", "MS Gothic", "Meiryo", "ヒラギノ角ゴ", "IPAMonaPGothic", sans-serif, monospace, Menlo; }
/*
      .commentListItem .progress-negi {
        position: absolute;
        width: 2px;
        height: 100%;
        bottom: 0;
        right: 0;
        pointer-events: none;
        background: var(--zt-surface-3, #888);
        will-change: transform;
        animation-duration: var(--duration);
        animation-delay: calc(var(--vpos-time) - var(--current-time) - 1s);
        animation-name: negi-moving;
        animation-timing-function: linear;
        animation-fill-mode: forwards;
        animation-play-state: paused !important;
        contain: paint layout style size;
      }
      @keyframes negi-moving {
        0% { background: #ebe194;}
        50% { background: #fff; }
        80% { background: #fff; }
        100% { background: #039393; }
      }
*/
    `).trim();
    const TPL = (`
      <div class="commentListItem" style="position: absolute;">
        <img src="${NICORU}" class="nicoru-legacy-icon" data-command="nicoru" title="Nicorü" alt="ニコる">
        <svg class="nicoru-icon" data-command="nicoru" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ニコる"><title>ニコる</title><path class="nicoru-background" fill-rule="evenodd" d="M12 24a12.01 12.01 0 1 1 12-12c0 6.62-5.38 12-12 12"/><path class="nicoru-frame" fill-rule="evenodd" d="M2.45 12a9.56 9.56 0 0 0 19.1 0 9.56 9.56 0 0 0-19.1 0M0 12a12.01 12.01 0 1 1 12 12C5.38 24 0 18.62 0 12"/><path class="nicoru-left-eye" fill="none" stroke-linecap="round" stroke-width="2.4" d="M9 6.9v2.95"/><path class="nicoru-right-eye" fill="none" stroke-linecap="round" stroke-width="2.4" d="M15 6.9v2.95"/><path class="nicoru-right-eye-wink" fill="none" stroke-linecap="round" stroke-width="2.4" d="M17.68 9.85h-2.96"/><path class="nicoru-mouth" fill-rule="evenodd" d="M15 12.94c.66 0 1.2.54 1.2 1.2v3c0 .66-.54 1.2-1.2 1.2H9a1.2 1.2 0 0 1-1.2-1.2v-3a1.2 1.2 0 0 1 2.4 0v1.8h3.6v-1.8c0-.67.54-1.2 1.2-1.2"/></svg><svg class="nicoru-effect" viewBox="0 0 10.35 10.88" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path class="nicoru-effect2" fill="none" stroke-dasharray="8" stroke-dashoffset="8" stroke-linecap="round" stroke-width="2.4" d="M7.33 1.2 1.2 4.91"/><path class="nicoru-effect1" fill="none" stroke-dasharray="8" stroke-dashoffset="8" stroke-linecap="round" stroke-width="2.4" d="M9.15 7.79 2.24 9.68"/></svg>
        <p class="info">
          <span class="timepos"></span>&nbsp;&nbsp;<span class="date"></span>
        </p>
        <p class="text"></p>
        <span class="progress-negi" style="position: absolute; will-change: transform; contain: strict;"></span>
      </div>
    `).trim();
    let counter = 0;
    let template;
    class CommentListItemView {
        static get template() {
            if (!template) {
                const t = document.createElement('template');
                t.id = 'CommentListItemView-template' + Date.now();
                t.innerHTML = TPL;
                // document.body.append(t);
                template = {
                    t,
                    clone: () => {
                        return document.importNode(t.content, true).firstChild;
                    },
                    commentListItem: t.content.querySelector('.commentListItem'),
                    timepos: t.content.querySelector('.timepos'),
                    date: t.content.querySelector('.date'),
                    text: t.content.querySelector('.text')
                };
            }
            return template;
        }
        constructor(params) {
            this.initialize(params);
        }
        initialize(params) {
            this._item = params.item;
            this._index = params.index;
            this._height = params.height;
            this._id = counter++;
        }
        build() {
            const template = this.constructor.template;
            const { commentListItem, timepos, date, text } = template;
            const item = this._item;
            const oden = (this._index % 2 === 0) ? 'even' : 'odd';
            const time3dp = Math.round(this._item.time3dp * 100);
            const formattedDate = item.formattedDate;
            commentListItem.id = this.domId;
            const font = item.fontCommand || 'default';
            commentListItem.className =
                `commentListItem no${item.no} item${this._id} ${oden} fork${item.fork} font-${font} ${item.isSubThread ? 'subThread' : ''}`;
            commentListItem.classList.toggle('nicotta', item.nicotta);
            commentListItem.classList.remove('nicoru-animated');
            commentListItem.style.cssText = `top: ${this.top}px; content-visibility: hidden;`;
            /*--duration: ${item.duration}s;
            --vpos-time: ${item.vpos / 100}s;*/
            // commentListItem.style.transform = `translateZ(${time3dp}px)`;
            //commentListItem.setAttribute('data-time-3dp', time3dp);
            Object.assign(commentListItem.dataset, {
                itemId: item.itemId,
                no: item.no,
                uniqNo: item.uniqNo,
                vpos: item.vpos,
                top: this.top,
                thread: item.threadId,
                isMine: item.isMine,
                title: `${item.no}: ${formattedDate} ID:${item.userId}\n${item.text}`,
                time3dp,
                valhalla: item.valhalla,
            });
            item.nicoru > 0 ?
                (commentListItem.dataset.nicoru = item.nicoru) :
                (delete commentListItem.dataset.nicoru);
            timepos.textContent = item.timePos;
            date.textContent = formattedDate;
            text.textContent = item.text.trim();
            const color = item.color;
            text.style.textShadow = color ? `0px 0px 2px ${color}` : '';
            this._view = template.clone();
        }
        get viewElement() {
            if (!this._view) {
                this.build();
            }
            return this._view;
        }
        get itemId() {
            return this._item.itemId;
        }
        get domId() {
            return `item${this._item.itemId}`;
        }
        get top() {
            return this._index * this._height;
        }
        remove() {
            if (!this._view) {
                return;
            }
            this._view.remove();
        }
        toString() {
            return this.viewElement.outerHTML;
        }
        get time3dp() {
            return this._item.time3dp;
        }
        get time3d() {
            return this._item.time3d;
        }
        get nicotta() {
            return this._item.nicotta;
        }
        set nicotta(v) {
            this._item.nicotta = v;
            this._view.classList.toggle('nicotta', v);
        }
        get nicoru() {
            return this._item.nicoru;
        }
        set nicoru(v) {
            this._item.nicoru = v;
            v > 0 ?
                (this._view.dataset.nicoru = v) : (delete this._view.dataset.nicoru);
        }
    }
    CommentListItemView.TPL = TPL;
    CommentListItemView.CSS = CSS;
    return CommentListItemView;
})();
class CommentListItem {
    constructor(nicoChat) {
        this.nicoChat = nicoChat;
        this._itemId = CommentListItem._itemId++;
        this._vpos = nicoChat.vpos;
        this._text = nicoChat.text;
        this._escapedText = textUtil.escapeHtml(this._text);
        this._userId = nicoChat.userId;
        this._date = nicoChat.date;
        this._fork = nicoChat.fork;
        this._no = nicoChat.no;
        this._color = nicoChat.color;
        this._fontCommand = nicoChat.fontCommand;
        this._isSubThread = nicoChat.isSubThread;
        this._formattedDate = textUtil.dateToString(this._date * 1000);
        this._timePos = textUtil.secToTime(this._vpos / 100);
    }
    get itemId() { return this._itemId; }
    get vpos() { return this._vpos; }
    get timePos() { return this._timePos; }
    get cmd() { return this.nicoChat.cmd; }
    get text() { return this._text; }
    get escapedText() { return this._escapedText; }
    get userId() { return this._userId; }
    get color() { return this._color; }
    get date() { return this._date; }
    get time() { return this._date * 1000; }
    get formattedDate() { return this._formattedDate; }
    get fork() { return this._fork; }
    get no() { return this._no; }
    get uniqNo() { return this.nicoChat.uniqNo; }
    get fontCommand() { return this._fontCommand; }
    get isSubThread() { return this._isSubThread; }
    get threadId() { return this.nicoChat.threadId; }
    get time3d() { return this.nicoChat.time3d; }
    get time3dp() { return this.nicoChat.time3dp; }
    get nicoru() { return this.nicoChat.nicoru; }
    set nicoru(v) { this.nicoChat.nicoru = v; }
    get duration() { return this.nicoChat.duration; }
    get valhalla() { return this.nicoChat.valhalla; }
    get nicotta() { return this.nicoChat.nicotta; }
    set nicotta(v) { this.nicoChat.nicotta = v; }
    get nicoruId() { return this.nicoChat.nicoruId; }
    set nicoruId(v) { this.nicoChat.nicoruId = v; }
    get isMine() { return this.nicoChat.isMine; }
}
CommentListItem._itemId = 0;
/**
 * Task1201: コメントを全てニコる。1件ずつ間隔を空けて送る。
 * ニコニコは続けてニコると 429（連続でニコることはできません）を返すので、休んでから間隔を倍にし、続くならやめる。
 * ログイン切れ・利用停止・権限なしは、送り続けずにすぐやめる。
 */
class NicoruAllJob {
    static INTERVAL = 1000;
    static REST = 60000;
    static MAX_LIMITED = 3;
    static MAX_FAILURES = 5;
    static FATAL = ['UNAUTHORIZED', 'FORBIDDEN', 'NOT_ALLOWED', 'PREMIUM_ONLY', 'BANNED', 'BOT_USER', 'MAINTENANCE'];
    interval = NicoruAllJob.INTERVAL;
    index = 0;
    done = 0;
    failed = 0;
    resting = false;
    stopped = false;
    error = '';
    constructor(params) {
        Object.assign(this, params);
        this._wake = null;
    }
    static targets(chats) {
        // 投稿者コメント（1）と AI コメント（3）は、公式でもニコれない
        return chats.filter(chat => !chat.nicotta && Number(chat.no) > 0 && chat.fork !== 1 && chat.fork !== 3);
    }
    get remainMs() { return (this.chats.length - this.index) * (this.interval + 200); }
    stop() {
        this.stopped = true;
        this._wake?.();
    }
    _wait(ms) {
        if (this.stopped) {
            return Promise.resolve();
        }
        return new Promise(resolve => {
            const timer = setTimeout(() => this._wake?.(), ms);
            this._wake = () => { clearTimeout(timer); this._wake = null; resolve(); };
        });
    }
    async run() {
        let limited = 0, failures = 0, renewed = false;
        while (!this.stopped && this.index < this.chats.length) {
            const chat = this.chats[this.index];
            if (chat.nicotta) {
                this.index++;
                continue;
            }
            try {
                const result = await this.send(chat);
                this.done++;
                failures = 0;
                this.onDone(chat, result);
            }
            catch (e) {
                const error = e;
                const status = Number(error?.statusCode ?? error?.result?.status ?? error?.result?.httpStatus) || 0;
                const code = String(error?.errorCode ?? error?.result?.errorCode ?? '');
                if (status === 429 || code === 'TOO_MANY_REQUESTS') {
                    if (++limited >= NicoruAllJob.MAX_LIMITED) {
                        this.error = 'ニコニコの回数制限にかかったため、やめました。時間をおいて、もう一度押すと続きから送れます';
                        break;
                    }
                    this.interval *= 2;
                    this.resting = true;
                    this.onUpdate();
                    await this._wait(NicoruAllJob.REST);
                    this.resting = false;
                    continue;
                }
                if ((code === 'EXPIRED_TOKEN' || code === 'INVALID_TOKEN') && !renewed) {
                    renewed = true;
                    await this._wait(this.interval);
                    continue;
                }
                if (status === 401 || status === 403 || NicoruAllJob.FATAL.includes(code)) {
                    this.error = 'ニコニコに断られたため、やめました' + (/^[A-Z_]+$/.test(code) ? `（${code}）` : '');
                    break;
                }
                this.failed++;
                if (++failures >= NicoruAllJob.MAX_FAILURES) {
                    this.error = `続けて${failures}件失敗したため、やめました`;
                    break;
                }
            }
            renewed = false;
            this.index++;
            this.onUpdate();
            if (this.index < this.chats.length) {
                await this._wait(this.interval);
            }
        }
        this.stopped = true;
    }
}
class CommentPanelView extends Emitter {
    languages = [
        ['ja-jp', "日本語"],
        ['en-us', "English (US)"],
        ['zh-tw', "中文 (繁體)"]
    ];
    constructor(params) {
        super();
        this.$container = params.$container;
        this.model = params.model;
        this.commentPanel = params.commentPanel;
        css.addStyle(CommentPanelView.__css__);
        const $view = this.$view = uq.html(CommentPanelView.__tpl__);
        this.$container.append($view);
        const langs = document.querySelector('.commentLanguageSelector');
        for (const [language, label] of this.languages) {
            const list = document.createElement('li');
            list.className = 'commentPanel-command';
            Object.assign(list.dataset, {
                command: 'update-commentLanguage',
                param: language,
            });
            list.textContent = label ?? null;
            langs?.append(list);
        }
        const $menu = this._$menu = this.$view.find('.commentPanel-menu');
        global.debug.commentPanelView = this;
        const listView = this._listView = new CommentListView({
            container: this.$view.find('.commentPanel-frame')[0],
            model: this.model,
            className: 'commentList',
            builder: CommentListItemView,
            itemCss: CommentListItemView.__css__,
            config: this.commentPanel?._player?._playerConfig
        });
        listView.on('command', this._onCommand.bind(this));
        this._timeMachineView = new TimeMachineView({
            parentNode: document.querySelector('.timeMachineContainer')
        });
        this._timeMachineView.on('command', this._onCommand.bind(this));
        this.commentPanel.on('threadInfo', _.debounce(this._onThreadInfo.bind(this), 100));
        this.commentPanel.on('update', _.debounce(this._onCommentPanelStatusUpdate.bind(this), 100));
        this.commentPanel.on('itemDetailResp', _.debounce((item) => listView.showItemDetail(item), 100));
        this._onCommentPanelStatusUpdate();
        this.model.on('currentTimeUpdate', this._onModelCurrentTimeUpdate.bind(this));
        this.$view.on('click', this._onCommentListCommandClick.bind(this));
        // パネルが低い時は、メニューの中をスクロールさせて全部の項目を押せるようにする
        $menu[0].parentElement.addEventListener('focusin', () => {
            const height = this.$view[0].clientHeight;
            if (height) {
                $menu[0].style.setProperty('--menu-max', `${Math.max(120, height - 48)}px`);
            }
            this._markSort();
        });
        // 開いている時にもう一度ボタンを押したら閉じる
        const trigger = $menu[0].parentElement.querySelector('.menuTrigger');
        let wasOpen = false;
        trigger.addEventListener('pointerdown', () => { wasOpen = $menu[0].parentElement.contains(document.activeElement); });
        trigger.addEventListener('click', () => {
            if (wasOpen) {
                document.activeElement?.blur?.();
            }
            wasOpen = false;
        });
        global.emitter.on('hideHover', () => $menu.removeClass('show'));
    }
    toggleClass(className, v) {
        return this.$view.raf.toggleClass(className, v);
    }
    _onModelCurrentTimeUpdate(sec, viewIndex) {
        if (!this.$view) {
            return;
        }
        this._lastCurrentTime = sec;
        this._listView.setCurrentPoint(sec, viewIndex, this.commentPanel.isAutoScroll);
    }
    _onCommand(command, param, itemId) {
        switch (command) {
            case 'nicoru':
                // The row remains retryable until the request is confirmed.
                this.emit('command', command, param, itemId);
                break;
            default:
                this.emit('command', command, param, itemId);
                break;
        }
    }
    _onCommentListCommandClick(e) {
        const target = e.target.closest('[data-command]');
        if (!target) {
            return;
        }
        const { command, param } = target.dataset;
        e.stopPropagation();
        if (!command) {
            return;
        }
        const $view = this.$view;
        const setUpdating = () => {
            document.activeElement.blur();
            $view.raf.addClass('updating');
            window.setTimeout(() => $view.removeClass('updating'), 1000);
        };
        switch (command) {
            case 'sortBy':
                setUpdating();
                this.emit('command', command, param);
                break;
            case 'reloadComment':
                setUpdating();
                this.emit('command', command, param);
                break;
            default:
                this.emit('command', command, param);
        }
        global.emitter.emitAsync('hideHover');
    }
    /** 今の並び順に印を付ける（動画を開き直すと位置順に戻るので、開くたびに読み直す） */
    _markSort() {
        const key = this.model.currentSortKey;
        for (const li of this._$menu[0].querySelectorAll('[data-command="sortBy"]')) {
            li.classList.toggle('selected', li.dataset.param.split(':')[0] === key);
        }
    }
    /** Task1201: 「全てニコる」の確認・進み具合・結果を、一覧の下に出す。text が空なら閉じる。 */
    setNicoruAllBar(text, buttons = []) {
        const bar = this.$view[0].querySelector('.commentPanel-nicoruAll');
        bar.hidden = !text;
        bar.querySelector('.nicoruAll-text').textContent = text;
        const box = bar.querySelector('.nicoruAll-buttons');
        // 進み具合を書き直すたびにボタンを作り直すと、押している途中の操作が消える
        const key = JSON.stringify(buttons);
        if (box.dataset.key === key) {
            return;
        }
        box.dataset.key = key;
        box.replaceChildren(...buttons.map(([command, label]) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.command = command;
            button.textContent = label;
            return button;
        }));
    }
    /** 一覧に出ている行も、読み直さずにニコった表示へ変える。 */
    markNicotta(chat) {
        const row = (this._listView._itemViews || []).find((view) => view._item?.nicoChat === chat)?._view;
        if (row) {
            row.dataset.nicoru = chat.nicoru;
            row.classList.add('nicotta');
        }
    }
    _onThreadInfo(threadInfo) {
        this._timeMachineView.update(threadInfo, { videoPostedAt: this.commentPanel?._player?._videoInfo?.postedAt });
    }
    _onCommentPanelStatusUpdate() {
        const commentPanel = this.commentPanel;
        this._listView.isAutoScroll = commentPanel.isAutoScroll;
        this._listView._refreshCurrentPoint();
        const $view = this.toggleClass('autoScroll', commentPanel.isAutoScroll);
        const langClass = `lang-${commentPanel.getLanguage()}`;
        if (!$view.hasClass(langClass)) {
            $view.raf.removeClass(this.languages.map(([x]) => `lang-${x}`).join(' '));
            $view.raf.addClass(langClass);
        }
    }
}
CommentPanelView.__css__ = `
    :root {
      --zenza-comment-panel-header-height: 64px;
    }

    .commentPanel-container {
      height: 100%;
      overflow: hidden;
      user-select: none;
    }

    .commentPanel-header {
      height: var(--zenza-comment-panel-header-height);
      border-bottom: 1px solid var(--zt-border-dark, #000);
      background: var(--zt-surface-2, #333);
      color: var(--zt-text-1, #ccc);
    }

    .commentPanel-menu-button {
      display: inline-block;
      cursor: pointer;
      border: 1px solid var(--zt-border-dark, #333);
      padding: 0px 4px;
      margin: 0 4px;
      background: var(--zt-surface-3, #666);
      font-size: 16px;
      line-height: 28px;
      white-space: nowrap;
    }
    .commentPanel-menu-button:hover {
      border: 1px outset;
    }
    .commentPanel-menu-button:active {
      border: 1px inset;
    }
    .commentPanel-menu-button .commentPanel-menu-icon {
      font-size: 24px;
      line-height: 28px;
    }

    .commentPanel-container.autoScroll .autoScroll {
      text-shadow: 0 0 6px var(--zt-danger, #f99);
      color: var(--zt-accent, #ff9);
    }

    .commentPanel-frame {
      height: calc(100% - var(--zenza-comment-panel-header-height));
      transition: opacity 0.3s;
    }

    .updating .commentPanel-frame,
    .shuffle .commentPanel-frame {
      opacity: 0;
    }

    .commentPanel-menu-toggle {
      position: absolute;
      right: 8px;
      display: inline-block;
      font-size: 14px;
      line-height: 32px;
      cursor: pointer;
      outline: none;
    }
    .commentPanel-menu-toggle:focus-within {
      pointer-events: none;
    }
    .commentPanel-menu-toggle .menuTrigger {
      pointer-events: auto;
      position: relative;
      z-index: 50001;
      display: inline-block;
      height: 28px;
      line-height: 28px;
      padding: 0 8px;
      border-radius: 6px;
    }
    .commentPanel-menu-toggle .menuTrigger:hover {
      background: var(--zt-overlay-light, rgba(255, 255, 255, 0.12));
    }
    .commentPanel-menu-toggle > .commentPanel-menu {
      --menu-w: 304px;
      --menu-tw: 88px;
      right: 0;
      top: 0;
    }
    .commentPanel-menu .listInner {
      --menu-cols: 2;
      max-height: var(--menu-max, none);
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    .commentPanel-menu .commentLanguageSelector {
      --menu-cols: 3;
    }

    .commentPanel-container.lang-ja-jp .commentPanel-command[data-param=ja-jp],
    .commentPanel-container.lang-en-us .commentPanel-command[data-param=en-us],
    .commentPanel-container.lang-zh-tw .commentPanel-command[data-param=zh-tw] {
      font-weight: bold;
      background: var(--zt-surface-light, #fff);
      color: var(--zt-text-inverse, #14171d);
    }

    .commentPanel-container {
      position: relative;
    }
    .commentPanel-nicoruAll {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 10;
      padding: 10px 12px;
      border-top: 1px solid var(--zt-border-dark, #000);
      background: var(--zt-surface-2, #333);
      color: var(--zt-text-1, #ccc);
      font-size: 13px;
      line-height: 1.6;
    }
    .commentPanel-nicoruAll[hidden] {
      display: none;
    }
    .nicoruAll-text {
      white-space: pre-line;
    }
    .nicoruAll-buttons {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 8px;
    }
    .nicoruAll-buttons button {
      padding: 4px 14px;
      border: 1px solid var(--zt-border-dark, #333);
      background: var(--zt-surface-3, #666);
      color: inherit;
      font-size: 13px;
      cursor: pointer;
    }

  `.trim();
CommentPanelView.__tpl__ = (`
    <div class="commentPanel-container">
      <div class="commentPanel-header">
        <label class="commentPanel-menu-button autoScroll commentPanel-command"
          data-command="toggleScroll"><icon class="commentPanel-menu-icon">⬇️</icon> 自動スクロール</label>

        <div class="commentPanel-command commentPanel-menu-toggle" tabindex="-1">
          <span class="menuTrigger">▼ メニュー</span>
          <div class="zenzaGrowMenu commentPanel-menu">
            <p class="caption">並べ替え</p>
            <div class="listInner">
            <ul>
              <li class="commentPanel-command" data-icon="clock" data-command="sortBy" data-param="vpos">コメント位置順</li>
              <li class="commentPanel-command" data-icon="date" data-command="sortBy" data-param="date:desc">新しい順</li>
              <li class="commentPanel-command" data-icon="title" data-command="sortBy" data-param="text">文字順</li>
              <li class="commentPanel-command" data-icon="nicoru" data-command="sortBy" data-param="nicoru:desc">ニコる数が多い順</li>
            </ul>
            <p class="menuHead">まとめて</p>
            <ul>
              <li class="commentPanel-command is-wide" data-icon="nicoru" data-command="nicoruAll">コメントを全てニコる</li>
            </ul>
            <p class="menuHead">言語</p>
            <ul class="commentLanguageSelector is-center">
            </ul>
            </div>
          </div>
        </div>
        <div class="timeMachineContainer"></div>
      </div>
      <div class="commentPanel-frame"></div>
      <div class="commentPanel-nicoruAll" role="status" hidden><div class="nicoruAll-text"></div><div class="nicoruAll-buttons"></div></div>
    </div>
  `).trim();
class CommentPanel extends Emitter {
    constructor(params) {
        super();
        this._thumbInfoLoader = params.loader || global.api.ThumbInfoLoader;
        this._$container = params.$container;
        const player = this._player = params.player;
        this._autoScroll = _.isBoolean(params.autoScroll) ? params.autoScroll : true;
        this._model = new CommentListModel({});
        this._language = params.language || 'ja-jp';
        player.on('commentParsed', _.debounce(this._onCommentParsed.bind(this), 500));
        player.on('commentChange', _.debounce(this._onCommentChange.bind(this), 500));
        player.on('commentReady', _.debounce(this._onCommentReady.bind(this), 500));
        player.on('open', this._onPlayerOpen.bind(this));
        player.on('close', this._onPlayerClose.bind(this));
        global.debug.commentPanel = this;
    }
    _initializeView() {
        if (this._view) {
            return;
        }
        this._view = new CommentPanelView({
            $container: this._$container,
            model: this._model,
            commentPanel: this,
            builder: CommentListItemView,
            itemCss: CommentListItemView.__css__
        });
        this._view.on('command', this._onCommand.bind(this));
    }
    startTimer() {
        this.stopTimer();
        this._timer = window.setInterval(this._onTimer.bind(this), 200);
    }
    stopTimer() {
        if (this._timer) {
            window.clearInterval(this._timer);
            this._timer = null;
        }
    }
    _onTimer() {
        if (this._autoScroll) {
            this.currentTime = this._player.currentTime;
        }
    }
    _onCommand(command, param, itemId) {
        let item;
        const hasItemId = itemId !== undefined && itemId !== null;
        if (hasItemId) {
            item = this._model.findByItemId(itemId);
        }
        const needsItem = ['select', 'clipBoard', 'removeComment',
            'addUserIdFilter', 'addUserIdWhitelist', 'addWordFilter', 'nicoru', 'nicoru-cancel', 'itemDetailRequest'].includes(command);
        // A menu event can outlive its row after a reload, filter, or video change.
        if (!item && (hasItemId || needsItem)) {
            return;
        }
        switch (command) {
            case 'toggleScroll':
                this.toggleScroll();
                break;
            case 'sortBy': {
                const tmp = param.split(':');
                this.sortBy(tmp[0], tmp[1] === 'desc');
                break;
            }
            case 'select': {
                const vpos = item.vpos;
                this.emit('command', 'seek', vpos / 100);
                // TODO: コメント強調
                break;
            }
            case 'clipBoard':
                Clipboard.copyText(item.text);
                this.emit('command', 'notify', 'クリップボードにコピーしました');
                break;
            case 'removeComment':
                (new Promise((resolve, reject) => this.emit('deleteChat', { resolve, reject }, item.nicoChat)))
                    .then(() => this._model.removeItem(item))
                    // The dialog has already displayed the server error; keep this row
                    // and consume the expected rejection without an unhandled Promise.
                    .catch(() => { });
                break;
            case 'addUserIdWhitelist':
                // Task1131: 行は消さない（表示はそのまま）
                this.emit('command', command, item.userId);
                break;
            case 'addUserIdFilter':
                this._model.removeItem(item);
                this.emit('command', command, item.userId);
                break;
            case 'addWordFilter':
                this._model.removeItem(item);
                this.emit('command', command, item.text);
                break;
            case 'reloadComment':
                if (item) {
                    param = {};
                    const dt = new Date(item.time);
                    this.emit('command', 'notify', item.formattedDate + '頃のログ');
                    param.when = Math.floor(dt.getTime() / 1000);
                }
                this.emit('command', command, param);
                break;
            case 'itemDetailRequest':
                if (item) {
                    this.emit('itemDetailResp', item);
                }
                break;
            case 'nicoruAll':
                void this._confirmNicoruAll();
                break;
            case 'nicoruAll-start':
                void this._runNicoruAll();
                break;
            case 'nicoruAll-stop':
                this._closeNicoruAll();
                break;
            case 'nicoru': {
                // One in-flight request per actual row. Do not present success before
                // the server confirms it, and never revive a row after a list switch.
                if (!this._nicoruPending) {
                    this._nicoruPending = new WeakSet();
                }
                if (this._nicoruPending.has(item) || item.nicotta) {
                    break;
                }
                this._nicoruPending.add(item);
                const row = param;
                if (row?.classList) {
                    row.classList.add('is-nicoruPending');
                }
                const chat = item.nicoChat;
                const oldCount = Number(item.nicoru) || 0;
                (new Promise((resolve, reject) => this.emit('command', command, chat, { resolve, reject })))
                    .then(result => {
                    if (this._model.findByItemId(itemId) !== item) {
                        return;
                    }
                    const authoritative = Number(result?.count);
                    const count = Number.isFinite(authoritative) && authoritative >= 0 &&
                        result?.count !== undefined ? authoritative : oldCount + 1;
                    item.nicoru = count;
                    item.nicotta = true;
                    // A test or third-party model need not use the normal property proxies.
                    chat.nicoru = count;
                    chat.nicotta = true;
                    // Task1039: 取り消し（DELETE /v1/users/me/nicoru/send/{nicoruId}）に使う
                    const nicoruId = result?.id;
                    if (typeof nicoruId === 'string' && nicoruId) {
                        chat.nicoruId = nicoruId;
                    }
                    if (row?.isConnected !== false && row?.dataset &&
                        String(row.dataset.itemId) === String(itemId)) {
                        row.dataset.nicoru = count;
                        row.classList.add('nicotta');
                        // Task1038: 公式と同じ1秒の動き。終わったら外す（行は使い回されるため）。
                        row.classList.remove('nicoru-animated');
                        void row.offsetWidth;
                        row.classList.add('nicoru-animated');
                        setTimeout(() => row.classList.remove('nicoru-animated'), 1100);
                    }
                })
                    // The dialog already displays the server failure. Leave the row
                    // and its model unchanged so the user can retry.
                    .catch(() => { })
                    .finally(() => {
                    this._nicoruPending.delete(item);
                    if (row?.classList) {
                        row.classList.remove('is-nicoruPending');
                    }
                });
                break;
            }
            case 'nicoru-cancel': {
                // Task1039: ニコるの取り消し。サーバーが受け付けてから表示を戻す。
                if (!this._nicoruPending) {
                    this._nicoruPending = new WeakSet();
                }
                if (this._nicoruPending.has(item) || !item.nicotta) {
                    break;
                }
                const chat = item.nicoChat;
                const nicoruId = chat?.nicoruId;
                if (typeof nicoruId !== 'string' || !nicoruId) {
                    this.emit('command', 'alert', 'このニコるは取り消せません（取り消しに必要な情報がありません。コメントを読み込み直すと取り消せます）');
                    break;
                }
                this._nicoruPending.add(item);
                const row = param;
                if (row?.classList) {
                    row.classList.add('is-nicoruPending');
                }
                const oldCount = Number(item.nicoru) || 0;
                (new Promise((resolve, reject) => this.emit('command', command, chat, { resolve, reject })))
                    .then(() => {
                    if (this._model.findByItemId(itemId) !== item) {
                        return;
                    }
                    const count = Math.max(0, oldCount - 1);
                    item.nicoru = count;
                    item.nicotta = false;
                    chat.nicoru = count;
                    chat.nicotta = false;
                    chat.nicoruId = null;
                    if (row?.isConnected !== false && row?.dataset &&
                        String(row.dataset.itemId) === String(itemId)) {
                        row.classList.remove('nicoru-animated');
                        row.classList.remove('nicotta');
                        count > 0 ? (row.dataset.nicoru = count) : (delete row.dataset.nicoru);
                    }
                })
                    .catch(() => { })
                    .finally(() => {
                    this._nicoruPending.delete(item);
                    if (row?.classList) {
                        row.classList.remove('is-nicoruPending');
                    }
                });
                break;
            }
            default:
                this.emit('command', command, param);
        }
    }
    _onCommentParsed(language) {
        this.setLanguage(language);
        this._initializeView();
        this.setChatList(this._player.chatList);
        this.startTimer();
    }
    _onCommentChange(language) {
        this.setLanguage(language);
        this._initializeView();
        this.setChatList(this._player.chatList);
    }
    _onCommentReady(result, threadInfo) {
        this._threadInfo = threadInfo;
        this.emit('threadInfo', threadInfo);
    }
    /** Task1201: 誤って押しても送らないよう、件数と時間を見せてから始める。 */
    async _confirmNicoruAll() {
        if (this._nicoruAll?.running) {
            return;
        }
        if (!nicoUtil.isLogin()) {
            this.emit('command', 'alert', 'ニコるにはログインが必要です');
            return;
        }
        // 一覧に出ている順に送る。NGで隠れているコメントは含まない
        const chats = NicoruAllJob.targets(this._model._items.map((item) => item.nicoChat));
        if (!chats.length) {
            this.emit('command', 'notify', 'ニコれるコメントがありません');
            return;
        }
        let source;
        try {
            source = await new Promise((resolve, reject) => this.emit('command', 'nicoru-all', null, { resolve, reject }));
        }
        catch (e) {
            this.emit('command', 'alert', e?.message || 'ニコれなかった＞＜');
            return;
        }
        const job = new NicoruAllJob({
            chats, send: source.send,
            onDone: (chat, result) => {
                const count = Number(result?.count);
                chat.nicoru = result?.count !== undefined && Number.isFinite(count) ? count : (Number(chat.nicoru) || 0) + 1;
                chat.nicotta = true;
                if (typeof result?.id === 'string') {
                    chat.nicoruId = result.id;
                }
                this._view.markNicotta(chat);
            },
            onUpdate: () => this._showNicoruAllProgress()
        });
        this._nicoruAll = { job, title: source.title, record: source.record, running: false };
        this._view.setNicoruAllBar(`一覧のコメント${chats.length}件をニコります（約${this._minutes(job.remainMs)}分）。\n` +
            '相手に通知が届くことがあります。まとめて取り消すことはできません。短い時間にたくさん送るため、ニコニコから制限を受けるおそれがあります。', [['nicoruAll-stop', 'やめる'], ['nicoruAll-start', '始める']]);
    }
    _minutes(ms) { return Math.max(1, Math.ceil(ms / 60000)); }
    _showNicoruAllProgress() {
        const all = this._nicoruAll;
        if (!all?.running) {
            return;
        }
        const { job } = all;
        this._view.setNicoruAllBar(`ニコっています ${job.index} / ${job.chats.length}件` + (job.failed ? `（失敗${job.failed}件）` : '') +
            (job.resting ? '\n回数制限のため、1分休んでから続けます' : `　残り約${this._minutes(job.remainMs)}分`) +
            (all.title ? `\n${all.title}` : ''), [['nicoruAll-stop', '止める']]);
    }
    async _runNicoruAll() {
        const all = this._nicoruAll;
        if (!all || all.running) {
            return;
        }
        const { job } = all;
        all.running = true;
        this._showNicoruAllProgress();
        await job.run();
        if (job.done) {
            all.record(job.done);
        }
        if (this._nicoruAll !== all) {
            return;
        }
        this._nicoruAll = null;
        const text = `${job.done}件ニコりました` + (job.failed ? `（失敗${job.failed}件）` : '') + (job.error ? `。${job.error}` : '');
        this._view.setNicoruAllBar(text, [['nicoruAll-stop', '閉じる']]);
        this.emit('command', job.error ? 'alert' : 'notify', text);
    }
    /** 確認の「やめる」・途中の「止める」・結果の「閉じる」。途中なら、送った件数を出して終わる。 */
    _closeNicoruAll() {
        if (this._nicoruAll?.running) {
            this._nicoruAll.job.stop();
            return;
        }
        this._nicoruAll = null;
        this._view?.setNicoruAllBar('');
    }
    _onPlayerOpen() {
        this._model.clear();
        // 始めたものは、動画を切り替えても続ける。確認の途中なら閉じる
        if (!this._nicoruAll?.running) {
            this._closeNicoruAll();
        }
    }
    _onPlayerClose() {
        this._closeNicoruAll();
        this._model.clear();
        this.stopTimer();
    }
    setChatList(chatList) {
        if (!this._model) {
            return;
        }
        this._model.setChatList(chatList);
    }
    get isAutoScroll() {
        return this._autoScroll;
    }
    getLanguage() {
        return this._language || 'ja-jp';
    }
    getThreadInfo() {
        return this._threadInfo;
    }
    setLanguage(lang) {
        if (lang !== this._language) {
            this._language = lang;
            this.emit('update');
        }
    }
    toggleScroll(v) {
        if (!_.isBoolean(v)) {
            this._autoScroll = !this._autoScroll;
            if (this._autoScroll) {
                this._model.sortBy('vpos');
            }
            this.emit('update');
            return;
        }
        if (this._autoScroll !== v) {
            this._autoScroll = v;
            if (this._autoScroll) {
                this._model.sortBy('vpos');
            }
            this.emit('update');
        }
    }
    sortBy(key, isDesc) {
        this._model.sortBy(key, isDesc);
        if (key !== 'vpos') {
            this.toggleScroll(false);
        }
    }
    set currentTime(sec) {
        if (!this._view || this._player.currentTab !== 'comment') {
            return;
        }
        this._model.currentTime = sec;
    }
    get currentTime() {
        return this._model.currentTime;
    }
}
class TimeMachineView extends BaseViewComponent {
    constructor({ parentNode }) {
        super({
            parentNode,
            name: 'TimeMachineView',
            template: '<div class="TimeMachineView"></div>',
            shadow: TimeMachineView._shadow_,
            css: ''
        });
        this._bound._onTimer = this._onTimer.bind(this);
        this._state = {
            isWaybackMode: false,
            isSelecting: false,
        };
        this._currentTimestamp = Date.now();
        global.debug.timeMachineView = this;
        window.setInterval(this._bound._onTimer, 3 * 1000);
    }
    _initDom(...args) {
        super._initDom(...args);
        const v = this._shadow || this._view;
        Object.assign(this._elm, {
            time: v.querySelector('.dateTime'),
            back: v.querySelector('.backToTheFuture'),
            input: v.querySelector('.dateTimeInput'),
            submit: v.querySelector('.dateTimeSubmit'),
            cancel: v.querySelector('.dateTimeCancel')
        });
        this._updateTimestamp();
        this._elm.time.addEventListener('click', this._toggle.bind(this));
        this._elm.back.addEventListener('mousedown', _.debounce(this._onBack.bind(this), 300));
        this._elm.submit.addEventListener('click', this._onSubmit.bind(this));
        this._elm.cancel.addEventListener('click', this._onCancel.bind(this));
    }
    update(threadInfo, { videoPostedAt } = {}) {
        // Thread IDs are opaque: neither a newer 10-digit ID nor a long ID is the video date.
        const published = typeof videoPostedAt === 'string' ? Date.parse(videoPostedAt) : NaN;
        this._videoPostTime = Number.isFinite(published) && published > 0 && published <= Date.now() ? published : null;
        const isWaybackMode = threadInfo.isWaybackMode;
        this.setState({ isWaybackMode, isSelecting: false });
        if (isWaybackMode) {
            this._currentTimestamp = threadInfo.when * 1000;
        }
        else {
            this._currentTimestamp = Date.now();
        }
        this._updateTimestamp();
    }
    _updateTimestamp() {
        if (isNaN(this._currentTimestamp)) {
            return;
        }
        this._elm.time.textContent = this._currentTime = this._toDate(this._currentTimestamp);
    }
    openSelect() {
        const input = this._elm.input;
        const now = this._toTDate(Date.now());
        input.setAttribute('max', now);
        input.setAttribute('value', this._toTDate(this._currentTimestamp));
        input.value = this._toTDate(this._currentTimestamp);
        if (Number.isFinite(this._videoPostTime)) {
            input.setAttribute('min', this._toTDate(this._videoPostTime));
        }
        else {
            input.removeAttribute('min');
        }
        this.setState({ isSelecting: true });
        window.setTimeout(() => {
            if (this._state.isSelecting && this._elm.input === input) {
                input.focus();
            }
        }, 0);
    }
    closeSelect() {
        this.setState({ isSelecting: false });
    }
    _toggle() {
        if (this._state.isSelecting) {
            this.closeSelect();
        }
        else {
            this.openSelect();
        }
    }
    _onTimer() {
        if (this._state.isWaybackMode) {
            return;
        }
        let now = Date.now();
        let str = this._toDate(now);
        if (this._currentTime === str) {
            return;
        }
        this._currentTimestamp = now;
        this._updateTimestamp();
    }
    _padTime(time) {
        const pad = (v) => v.toString().padStart(2, '0');
        const dt = new Date(time);
        return {
            yyyy: dt.getFullYear(),
            mm: pad(dt.getMonth() + 1),
            dd: pad(dt.getDate()),
            h: pad(dt.getHours()),
            m: pad(dt.getMinutes()),
            s: pad(dt.getSeconds())
        };
    }
    _toDate(time) {
        const { yyyy, mm, dd, h, m } = this._padTime(time);
        return `${yyyy}/${mm}/${dd} ${h}:${m}`;
    }
    _toTDate(time) {
        const { yyyy, mm, dd, h, m, s } = this._padTime(time);
        return `${yyyy}-${mm}-${dd}T${h}:${m}:${s}`;
    }
    _onSubmit() {
        const val = this._elm.input.value;
        if (!val || !/^\d\d\d\d-\d\d-\d\dT\d\d:\d\d(:\d\d(?:\.\d{1,3})?)?$/.test(val)) {
            return;
        }
        const time = new Date(val).getTime();
        if (!Number.isFinite(time) || time <= 0 || time > Date.now()) {
            return;
        }
        const when = Math.floor(Math.max(time, this._videoPostTime || 0) / 1000);
        this.emit('command', 'reloadComment', { when });
        this.closeSelect();
    }
    _onCancel() {
        this.closeSelect();
    }
    _onBack() {
        // Leave the successful historical label intact until the latest load succeeds.
        this.closeSelect();
        this.emit('command', 'reloadComment', { when: 0 });
    }
}
TimeMachineView._shadow_ = (`
    <style>
      .dateTime {
        display: inline-block;
        margin: auto 4px 4px;
        padding: 0 4px;
        border: 1px solid;
        background: var(--zt-surface-3, #888);
        color: var(--zt-text-inverse, #000);
        font-size: 20px;
        line-height: 24px;
        font-family: monospace;
        cursor: pointer;
      }

      .is-WaybackMode .dateTime {
        background: var(--zt-surface-0, #000);
        color: var(--zt-text-2, #888);
        box-shadow: 0 0 4px var(--zt-glow-light, #ccc), 0 0 4px var(--zt-glow-light, #ccc) inset;
      }
      .reloadButton {
        display: inline-block;
        line-height: 24px;
        font-size: 16px;
        margin: auto 4px;
        cursor: pointer;
        user-select: none;
        transition: transform 0.1s;
      }

      .is-WaybackMode .reloadButton {
        display: none;
      }
        .reloadButton .icon {
          display: inline-block;
          transform: rotate(90deg) scale(1.3);
          transition: transform 1s, color 0.2s, text-shadow 0.2s;
          text-shadow: none;
          font-family: 'STIXGeneral';
          margin-right: 8px;
        }
        .reloadButton:hover {
          text-decoration: underline;
        }
        .reloadButton:active {
          color: var(--zt-text-2, #888);
          cursor: wait;
        }
        .reloadButton:active .icon {
          text-decoration: none;
          transform: rotate(-270deg) scale(2);
          transition: none;
          color: var(--zt-accent, #ff0);
          text-shadow: 0 0 4px var(--zt-accent, #ff8);
        }

      .backToTheFuture {
        display: none;
        line-height: 24px;
        font-size: 16px;
        margin: auto 4px;
        cursor: pointer;
        transition: transform 0.1s;
        user-select: none;
      }
      .backToTheFuture:hover {
        text-shadow: 0 0 8px var(--zt-accent-soft, #ffc);
        transform: translate(0, -2px);
      }
      .backToTheFuture:active {
        text-shadow: none;
        transform: translate(0px, -1000px);
      }

      .is-WaybackMode .backToTheFuture {
        display: inline-block;
      }

      .inputContainer {
        display: none;
        position: absolute;
        top: 32px;
        left: 4px;
        background: var(--zt-surface-2, #333);
        box-shadow: 0 0 4px var(--zt-glow-light, #fff);
      }
      .is-Selecting .inputContainer {
        display: block;
      }
        .dateTimeInput {
          display: block;
          font-size: 16px;
          min-width: 256px;
        }
        .submitContainer {
          text-align: right;
        }
          .dateTimeSubmit, .dateTimeCancel {
            display: inline-block;
            min-width: 50px;
            cursor: pointer;
            padding: 4px 8px;
            margin: 4px;
            border: 1px solid var(--zt-border, #888);
            text-align: center;
            transition: background 0.2s, transform 0.2s, box-shadow 0.2s;
            user-select: none;
          }
          .dateTimeSubmit:hover, .dateTimeCancel:hover {
            background: var(--zt-surface-3, #666);
            transform: translate(0, -2px);
            box-shadow: 0 4px 2px var(--zt-shadow, #000);
          }
          .dateTimeSubmit:active, .dateTimeCancel:active {
            background: var(--zt-surface-2, #333);
            transform: translate(0, 0);
            box-shadow: 0 0 2px var(--zt-shadow, #000) inset;
          }

          .dateTimeSubmit {
          }
          .dateTimeCancel {
          }

    </style>
    <div class="root TimeMachine">
      <div class="dateTime" title="TimeMachine">0000/00/00 00:00</div>
      <div class="reloadButton command" data-command="reloadComment" data-param="0" title="コメントのリロード"><span class="icon">&#8635;</span>リロード</div>
      <div class="backToTheFuture" title="Back To The Future">&#11152; Back</div>
      <div class="inputContainer">
        <input type="datetime-local" class="dateTimeInput" step="1">
        <div class="submitContainer">
        <div class="dateTimeSubmit">G&nbsp;&nbsp;O</div>
        <div class="dateTimeCancel">Cancel</div>
        </div>
      </div>
    </div>
  `).trim();
TimeMachineView.__tpl__ = ('<div class="TimeMachineView"></div>').trim();
//===END===
export {
  CommentPanel
};
