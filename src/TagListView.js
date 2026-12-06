import {ZenzaWatch} from './ZenzaContext';
import {NicodicArticleLoader} from '../packages/lib/src/nico/loader';
import {BaseViewComponent} from '../packages/zenza/src/parts/BaseViewComponent';
import {TagEditApi} from '../packages/lib/src/nico/TagEditApi';
import {parseVideoSearchSortValue} from '../packages/lib/src/nico/VideoSearch';
import {Config} from './Config';
import {textUtil} from '../packages/lib/src/text/textUtil';
import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';

// GENERATED FROM tools/typescript-stage1/nico-src/TagListView.ts (Task963). Edit the .ts and run npm run nico:sync.
//===BEGIN===
class TagListView extends BaseViewComponent {
    /** Task1174: タグの件数を数える関数（タグ検索と同じ。VideoHeaderPanel が入れる） */
    static countTagVideos = null;
    /** Task1174: タグの予測を取る関数（タグ検索と同じ本家の予測。VideoSearchForm が入れる） */
    static loadTagSuggest = null;
    static _countCache = new Map();
    constructor({ parentNode }) {
        super({
            parentNode,
            name: 'TagListView',
            template: '<div class="TagListView"></div>',
            shadow: TagListView.__shadow__,
            css: TagListView.__css__
        });
        this._state = {
            isInputing: false,
            isUpdating: false,
            isEditing: false
        };
        this._tagEditApi = new TagEditApi();
        this._boundOnBodyClick = this._onBodyClick.bind(this);
        // Task1175: 動画の上など、クリックが body まで届かない所を押しても閉じる（押した場所がタグ欄の外なら閉じる）
        this._boundOnOutsidePointer = (e) => {
            const root = this._view;
            const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
            if (root && path.includes(root)) {
                return;
            }
            this._endInput();
        };
        this._inputFocusTimer = null;
    }
    _initDom(...args) {
        super._initDom(...args);
        const v = this._shadow || this._view;
        Object.assign(this._elm, {
            videoTags: v.querySelector('.videoTags'),
            videoTagsInner: v.querySelector('.videoTagsInner'),
            tagInput: v.querySelector('.tagInputText'),
            form: v.querySelector('form'),
            panelChips: v.querySelector('.tep-chips'),
            panelCount: v.querySelector('.tep-total'),
            panelSugs: v.querySelector('.tep-sugs'),
            panelStatus: v.querySelector('.tep-status')
        });
        this._elm.tagInput.addEventListener('input', () => this._onTagInputChange());
        this._elm.tagInput.addEventListener('keydown', this._onTagInputKeyDown.bind(this));
        this._elm.form.addEventListener('submit', this._onTagInputSubmit.bind(this));
        v.addEventListener('keydown', (e) => {
            if (this._state.isInputing) {
                e.stopPropagation();
            }
        });
        v.addEventListener('click', (e) => e.stopPropagation());
        ZenzaWatch.emitter.on('hideHover', () => {
            if (this._state.isEditing) {
                this._endEdit();
            }
        });
    }
    _onCommand(command, param) {
        switch (command) {
            case 'refresh':
                this._refreshTag();
                break;
            // Task1174: 「タグ編集」と「タグを追加」は1つのパネルにまとめた（どちらのコマンドもパネルを開け閉めする）
            case 'toggleEdit':
                if (this._state.isInputing) {
                    this._endInput();
                }
                else {
                    this._beginInput();
                }
                break;
            case 'toggleInput':
                if (!this._state.isInputing && !this._canEditTags()) {
                    this._showLockedNote();
                    break;
                }
                if (this._state.isInputing) {
                    this._endInput();
                }
                else {
                    this._beginInput();
                }
                break;
            case 'beginInput':
                this._beginInput();
                break;
            case 'endInput':
                this._endInput();
                break;
            case 'addTag':
                this._addTag(param);
                break;
            case 'removeTag': {
                let elm = Array.from(this._elm.videoTags.querySelectorAll('.tagItem[data-tag-id]')).find(node => node.getAttribute('data-tag-id') === String(param));
                if (!elm) {
                    return;
                }
                elm.classList.add('is-Removing');
                let data = JSON.parse(elm.getAttribute('data-tag'));
                this._removeTag(param, data.name);
                break;
            }
            case 'removeTagFromPanel': {
                const tag = (this._tagList || []).find((t) => t?.name === param);
                if (!tag || tag.isLocked) {
                    return;
                }
                const chip = this._panelChip(String(param));
                chip?.classList.add('is-Removing');
                this._removeTag(param, param);
                break;
            }
            case 'pickTagSuggest':
                this._pickSuggest(Number(param));
                break;
            case 'tag-search':
                this._onTagSearch(param);
                break;
            // Task 074: ジャンルのバッジ
            case 'set-search-genre':
                ZenzaWatch.emitter.emit('setSearchGenre', param);
                break;
            case 'none':
                break;
            default:
                super._onCommand(command, param);
                break;
        }
    }
    /**
     * タグの▶ボタンから検索する（Task0xx: タグ検索の不具合修正）。
     *
     * 以前は2つの不具合があった。
     * (1) searchTypeに検索パネルの共有設定videoSearch.modeをそのまま使っていた
     *     ため、直前に検索パネルで「キーワード」モードにしていると、タグを
     *     クリックしてもタグ完全一致(tagsExact)ではなくタイトル・説明文まで
     *     含めた曖昧検索になってしまっていた。タグをクリックした時点で検索語は
     *     常に「そのタグそのもの」なので、searchTypeは常に'tag'に固定する。
     * (2) 並び順の解釈が検索パネル側(VideoInfoPanel.jsのVideoSearchForm)と
     *     食い違っており(videoSearch.sortの値が検索パネル変更後の物だと
     *     照合に失敗してlastCommentTimeへフォールバックし、videoSearch.orderは
     *     どこからも更新されない上に'desc'/'asc'という単語自体がクエリ側の
     *     期待する'd'/'a'と一致せず常に昇順になっていた)ため、検索パネルと
     *     同じparseVideoSearchSortValue()を使うよう統一した。
     */
    _onTagSearch(word) {
        const config = Config.namespace('videoSearch');
        const { sort, order, playlistSort } = parseVideoSearchSortValue(config.getValue('sort') || 'playlist');
        let option = {
            searchType: 'tag',
            order,
            sort,
            playlistSort
            // Task 073: 以前は検索欄の「投稿者の動画のみ」の設定値も引き継いでいたが、
            // タグをクリックした時は常にタグ全体から検索する（検索欄の項目を将来削除しても影響しないよう切り離した）。
        };
        super._onCommand('playlistSetSearchVideo', { word, option });
    }
    update({ tagList = [], watchId = null, videoId = null, token = null, tagEdit = null, genre = undefined }) {
        if (this._state.isInputing) {
            this._endInput();
        }
        if (this._state.isEditing) {
            this._endEdit();
        }
        // Task 074: 再生中の動画のジャンル（タグ欄の先頭にバッジで出す）
        if (genre !== undefined) {
            this._genre = genre;
        }
        if (watchId) {
            this._watchId = watchId;
        }
        if (videoId) {
            this._videoId = videoId;
        }
        if (token) {
            this._token = token;
        }
        this._tagEdit = tagEdit || null;
        this.setState({
            isInputing: false,
            isUpdating: false,
            isEditing: false,
            isEmpty: false
        });
        this._update(tagList);
    }
    _onClick(e) {
        if (this._state.isInputing || this._state.isEditing) {
            e.stopPropagation();
        }
        super._onClick(e);
    }
    _canEditTags() {
        return !!(nicoUtil.isLogin() && this._tagEdit && this._tagEdit.isEditable === true);
    }
    _tagEditUnavailableMessage() {
        if (!nicoUtil.isLogin()) {
            return 'ログインしていません';
        }
        if (this._tagEdit && this._tagEdit.uneditableReason === 'PREMIUM_ONLY') {
            return 'プレミアム会員のみタグ編集できます';
        }
        return 'この動画ではタグ編集できません';
    }
    _update(tagList = []) {
        this._tagList = Array.isArray(tagList) ? tagList : [];
        this._tagNames = this._tagList.map((tag) => tag?.name).filter((name) => typeof name === 'string');
        let tags = [];
        const genre = this._genre;
        if (genre && genre.label) {
            // Task 074: クリックすると検索欄のジャンル絞り込みをこのジャンルに合わせる
            tags.push(`<li class="genreItem" title="ジャンル: ${textUtil.escapeHtml(genre.label)}（クリックで検索欄のジャンル絞り込みに設定）"
        ><span class="genreBadge command" data-command="set-search-genre" data-param="${textUtil.escapeHtml(genre.key)}"
        >${textUtil.escapeHtml(genre.label)}</span></li>`);
        }
        tagList.forEach((tag) => {
            tags.push(this._createTag(tag));
        });
        // Task1175: タグ編集のボタンは左上の鉛筆（.tagEditContainer）。
        // Task1176: 編集できない時も鉛筆は消さず、理由ごとの印（プレミアムのP・薄い鉛筆・斜線）を付けて押せなくする
        this.setState({ isTagEditable: this._canEditTags() });
        this._updatePencil();
        this.setState({ isEmpty: tagList.length < 1 });
        this._elm.videoTagsInner.innerHTML = tags.join('');
        this._renderPanel();
        this._updateNicodicIcons(tagList);
    }
    /**
     * 大百科の記事があるタグのアイコンを、取得できしだい差し替える（Task 044）。
     *
     * 以前は視聴ページAPIのタグ情報にあるisNicodicArticleExistsを見ていたが、
     * ニコニコ側がこの値を返さなくなり（2026-09時点で、明らかに記事がある
     * タグまで含めて常にfalse）、アイコンが一切出なくなっていた。
     * Task157では大百科APIへタグを一括送信し、request_titleで結果を対応付ける。
     * 詳しくはNicodicArticleLoaderと互換性追補を参照。
     *
     * 判定には通信が要るため、まず今まで通りの見た目で描画しておき、
     * 結果が返ったものから順にアイコンと状態を書き換える
     * （結果が返らなくても、記事なしの見た目のまま実害は無い）。
     */
    _updateNicodicIcons(tagList = []) {
        const container = this._elm.videoTagsInner;
        if (!container || !tagList.length) {
            return;
        }
        // 描画し直された後に古い結果が書き込まれないよう、世代で見分ける
        const generation = (this._nicodicGeneration = (this._nicodicGeneration || 0) + 1);
        const names = tagList.map((tag) => tag.name).filter((name) => name);
        NicodicArticleLoader.checkAll(names, (name, hasDic, article) => {
            if (generation !== this._nicodicGeneration || !hasDic) {
                return;
            }
            const li = container.querySelector(`li[data-tag-id="${window.CSS && CSS.escape ? CSS.escape(name) : name}"]`);
            if (!li) {
                return;
            }
            const menu = li.querySelector('.tagItemMenu');
            if (menu) {
                // この要素はシャドウDOMを持つカスタム要素。属性を書き換えると
                // attributeChangedCallbackが拾って見た目に反映される（Task 047）
                menu.dataset.hasNicodic = '1';
                if (article && article.summary) {
                    menu.dataset.nicodicSummary =
                        article.summary.replace(/\s+/g, ' ').slice(0, 200);
                }
            }
            // 以下はカスタム要素が使えない環境での予備表示（通常は描画されない）
            const img = li.querySelector('img.dicIcon');
            if (img) {
                img.src = TagListView.DIC_ICON_EXISTS;
            }
        });
    }
    /** Task1176: 鉛筆の状態。ok＝編集できる / premium＝プレミアム会員のみ / login＝ログインしていない / blocked＝この動画では止められている */
    _tagEditLockKind() {
        if (this._canEditTags()) {
            return 'ok';
        }
        if (!nicoUtil.isLogin()) {
            return 'login';
        }
        return this._tagEdit?.uneditableReason === 'PREMIUM_ONLY' ? 'premium' : 'blocked';
    }
    _updatePencil() {
        const btn = this._shadow?.querySelector?.('.tagEditButton');
        if (!btn) {
            return;
        }
        const kind = this._tagEditLockKind();
        const titles = {
            ok: 'タグ編集（削除と追加）',
            premium: 'プレミアム会員のみタグ編集できます',
            login: 'ログインしていません（ログインするとタグ編集できます）',
            blocked: 'この動画ではタグ編集できません'
        };
        btn.dataset.lock = kind;
        btn.title = titles[kind];
        btn.setAttribute('aria-label', kind === 'ok' ? titles.ok : `タグ編集（${titles[kind]}）`);
        btn.setAttribute('aria-disabled', kind === 'ok' ? 'false' : 'true');
    }
    /** Task1176: 編集できない時に鉛筆を押したら、小さく揺らして理由を少しの間だけ出す（パネルは開かない） */
    _showLockedNote() {
        const root = this._shadow;
        const btn = root?.querySelector?.('.tagEditButton');
        const note = root?.querySelector?.('.tagEditNote');
        if (!btn || !note) {
            return;
        }
        note.textContent = this._tagEditUnavailableMessage();
        note.classList.add('is-show');
        btn.classList.remove('is-shake');
        void btn.offsetWidth;
        btn.classList.add('is-shake');
        window.clearTimeout(this._lockedNoteTimer);
        this._lockedNoteTimer = window.setTimeout(() => note.classList.remove('is-show'), 2500);
    }
    _panelChip(name) {
        const list = this._elm.panelChips;
        if (!list) {
            return null;
        }
        return Array.from(list.querySelectorAll('[data-tag-name]')).find(el => el.dataset.tagName === name) || null;
    }
    /** Task1174: パネルの中のタグ（× で削除。ロックされたタグは鍵の印で、× は出さない） */
    _renderPanel() {
        const list = this._elm.panelChips;
        if (!list) {
            return;
        }
        const tags = (this._tagList || []);
        list.innerHTML = tags.map(tag => {
            const name = textUtil.escapeHtml(String(tag.name));
            const lock = tag.isLocked ? '<svg class="tep-lock" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" role="img" aria-label="ロック中"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>' : '';
            const del = tag.isLocked ? '' : `<button type="button" class="command tep-x" data-command="removeTagFromPanel" data-param="${name}" title="「${name}」を削除" aria-label="「${name}」を削除"><svg width="11" height="11" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
            return `<li class="tep-chip${tag.isLocked ? ' is-Locked' : ''}" data-tag-name="${name}"${tag.isLocked ? ' title="ロックされたタグ（削除できません）"' : ''}>${lock}<span>${name}</span>${del}</li>`;
        }).join('');
        const count = this._elm.panelCount;
        if (count) {
            count.textContent = `${tags.length} 個`;
        }
    }
    /** パネルが入れ物（縦に流れる欄）の下で切れないよう、見える所まで流す */
    _revealPanel(delay = 180) {
        const reveal = () => {
            const panel = (this._shadow || this._view)?.querySelector?.('.tagEditPanel');
            if (!panel || !this._state.isInputing) {
                return;
            }
            panel.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
            // Task1175: それでも画面の下からはみ出る時は、画面の下の端までの高さにして中でスクロール
            const top = panel.getBoundingClientRect?.().top || 0;
            panel.style.maxHeight = `${Math.max(180, Math.floor(window.innerHeight - top - 8))}px`;
        };
        if (delay > 0) {
            window.setTimeout(reveal, delay);
        }
        else {
            reveal();
        }
    }
    _setPanelStatus(text, isError = false) {
        const el = this._elm?.panelStatus;
        if (!el) {
            return;
        }
        el.textContent = text;
        el.classList.toggle('is-error', isError);
    }
    /** Task1174: 成功した追加・削除を通知して履歴に残す（上級者設定「タグの追加・削除」、初期値ON） */
    _notifyTagEdit(message) {
        let enabled = true;
        try {
            enabled = Config.getValue('notificationHistory.record.tagEdit') !== false;
        }
        catch (_) { /* 既定はON */ }
        if (!enabled) {
            return;
        }
        this.emit('command', 'notify', { message: `${message}（${this._watchId || this._videoId || ''}）`, journal: { source: 'tag-edit', level: 'success' } });
    }
    /** Task1174: 本家の返すエラーの種類ごとの説明（本家の視聴ページと同じ文言） */
    static tagEditErrorMessage(err, tag = '') {
        switch (err?.errorCode) {
            case 'TAG_TOO_LONG': return '最大文字数を超えているため追加できません';
            case 'TAG_RESERVED': return `タグ「${tag}」は登録できません（運営だけが付けられるタグです）`;
            case 'INVALID_PARAMETER': return '利用できない文字が含まれています';
            case 'TAG_ALREADY_REGISTERED': return `タグ「${tag}」はすでに登録されているため登録できません`;
            case 'TAG_LIMIT_EXCEEDED': return '登録数が上限に達しているため追加できません';
            default: return '';
        }
    }
    // --- Task1174: タグの予測（タグ検索と同じ本家の予測と件数） ---
    _lastWord() {
        const v = String(this._elm.tagInput?.value || '');
        if (/[\s\u3000]$/.test(v)) {
            return '';
        }
        const parts = v.split(/[\s\u3000]+/);
        return parts[parts.length - 1] || '';
    }
    _onTagInputChange() {
        window.clearTimeout(this._suggestTimer);
        const word = this._lastWord();
        if (!word) {
            this._renderSuggest([], '');
            return;
        }
        this._suggestTimer = window.setTimeout(() => this._loadSuggest(word), 150);
    }
    async _loadSuggest(word) {
        const seq = (this._suggestSeq = (this._suggestSeq || 0) + 1);
        let items = [];
        try {
            items = TagListView.loadTagSuggest ? await TagListView.loadTagSuggest(word) : [];
        }
        catch (_) {
            items = [];
        }
        if (seq !== this._suggestSeq || word !== this._lastWord()) {
            return;
        }
        this._renderSuggest(items.slice(0, 8), word);
    }
    _renderSuggest(items, word) {
        const ul = this._elm.panelSugs;
        if (!ul) {
            return;
        }
        this._suggestItems = items;
        this._suggestIndex = -1;
        const has = new Set((this._tagNames || []));
        ul.innerHTML = items.map((w, i) => {
            const e = textUtil.escapeHtml(w);
            return `<li role="option" class="command tep-sug" data-command="pickTagSuggest" data-param="${i}" data-word="${e}"><span class="tep-hash">#</span><span class="tep-word">${e}</span><span class="tep-count"></span>${has.has(w) ? '<span class="tep-has">付いています</span>' : ''}</li>`;
        }).join('');
        ul.classList.toggle('is-open', items.length > 0);
        if (items.length) {
            // 画面の下の端まで入る高さにして、入らない分は予測の中でスクロール
            const top = ul.getBoundingClientRect?.().top || 0;
            ul.style.maxHeight = `${Math.max(96, Math.floor(window.innerHeight - top - 12))}px`;
            this._revealPanel();
        }
        // 件数（タグ検索と同じ数え方）。上から順に数える（取得済みは覚えておく）
        const counter = TagListView.countTagVideos;
        if (!counter || !word) {
            return;
        }
        const cache = TagListView._countCache;
        items.forEach((w, i) => {
            const fill = (n) => {
                const li = ul.querySelectorAll('.tep-sug')[i];
                if (!li || li.dataset.word !== textUtil.escapeHtml(w) && li.dataset.word !== w) {
                    return;
                }
                const c = li.querySelector('.tep-count');
                if (c) {
                    c.textContent = typeof n === 'number' ? `${n.toLocaleString()}件` : '';
                }
            };
            if (cache.has(w)) {
                fill(cache.get(w));
                return;
            }
            counter(w).then(n => { cache.set(w, n); if (cache.size > 300) {
                cache.delete(cache.keys().next().value);
            } fill(n); }).catch(() => fill(null));
        });
    }
    _moveSuggest(step) {
        const items = this._suggestItems || [];
        if (!items.length) {
            return;
        }
        const n = items.length;
        // -1（入力欄）→ 0 → … → n-1 → -1 と回る
        this._suggestIndex = (((this._suggestIndex ?? -1) + 1 + step) % (n + 1) + (n + 1)) % (n + 1) - 1;
        this._elm.panelSugs.querySelectorAll('.tep-sug').forEach((li, i) => li.classList.toggle('is-selected', i === this._suggestIndex));
    }
    _pickSuggest(index) {
        const word = (this._suggestItems || [])[index];
        if (!word) {
            return;
        }
        const input = this._elm.tagInput;
        const parts = String(input.value || '').split(/[\s\u3000]+/).filter(Boolean);
        parts.pop();
        parts.push(word);
        // 選んだら、その語で追加する（ほかに打った語もまとめて）
        input.value = parts.join(' ');
        this._renderSuggest([], '');
        this._onTagInputSubmit({ preventDefault() { }, stopPropagation() { } });
    }
    _onApiResult(watchId, result) {
        if (watchId !== this._watchId) {
            return; // 通信してる間に動画変わったぽい
        }
        const err = result.error_msg;
        if (err) {
            this._onTagEditError(watchId, undefined, 'タグ一覧の取得');
        }
        this.update(result.tags);
    }
    // Task 066: タグ編集キーが期限切れで取り直された場合、以後の操作でも
    // 新しいキーを使うよう手元の tagEdit を更新する。
    _onEditKeyUpdate(watchId, newKey) {
        if (watchId !== this._watchId || !newKey) {
            return;
        }
        this._tagEdit = Object.assign({}, this._tagEdit || {}, { editKey: newKey });
    }
    // Task 066: 以前は失敗時にresultがundefinedになり、result.tags等の参照で
    // 例外になって「更新中」のまま固まっていた。失敗時は状態を戻して通知する。
    _onTagEditError(watchId, err, label) {
        if (watchId !== this._watchId) {
            return;
        }
        this.setState({ isUpdating: false });
        this._elm?.panelChips?.querySelectorAll('.is-Removing').forEach((el) => el.classList.remove('is-Removing'));
        const status = Number.isInteger(err?.status) && err.status >= 100 && err.status <= 599 ? err.status : undefined;
        const detail = status ? `（${status}）` : '';
        const msg = `${label}の結果を確認できません${detail}。通知履歴の詳細を確認してください。`;
        this._setPanelStatus(msg, true);
        this.emit('command', 'alert', msg);
    }
    /**
     * Task1150: ニコニコの仕様に合わせ、空白（半角・全角）で区切った複数のタグを一度に追加する。
     * タグ名には空白を含められないので、区切りは常に安全。同じ入力の重複と、すでに付いている
     * タグは送らない。1件ずつ順に送り、失敗したらそこで止めて、残りは送らない（上限などで
     * 続けても失敗するため）。最後に受け取ったタグ一覧で表示を更新する。
     */
    static splitTagInput(text) {
        const seen = new Set();
        return String(text ?? '').split(/[\s\u3000]+/).filter(tag => {
            if (!tag || seen.has(tag)) {
                return false;
            }
            seen.add(tag);
            return true;
        });
    }
    _addTag(tag) {
        if (!this._canEditTags()) {
            return;
        }
        const existing = new Set((this._tagNames || []));
        const requested = TagListView.splitTagInput(tag);
        const tags = requested.filter(name => !existing.has(name));
        const skipped = requested.length - tags.length;
        if (!tags.length) {
            if (skipped) {
                this._setPanelStatus('そのタグはすでに付いています', true);
            }
            return;
        }
        this._setPanelStatus('追加しています…');
        this.setState({ isUpdating: true });
        const wait3s = this._makeWait(3000);
        const watchId = this._watchId;
        const videoId = this._videoId;
        const csrfToken = this._token;
        const addTags = async () => {
            let last = null, added = 0;
            for (const name of tags) {
                if (watchId !== this._watchId) {
                    break;
                }
                try {
                    const result = await this._tagEditApi.add({
                        videoId,
                        tag: name,
                        csrfToken,
                        editKey: this._tagEdit?.editKey,
                        onEditKeyUpdate: (key) => this._onEditKeyUpdate(watchId, key)
                    });
                    last = result || last;
                    if (result?.error_msg) {
                        return { last, added, failed: name, err: undefined };
                    }
                    added++;
                }
                catch (err) {
                    return { last, added, failed: name, err };
                }
            }
            return { last, added, failed: null, err: undefined };
        };
        return Promise.all([addTags(), wait3s]).then(([outcome]) => {
            const { last, added, failed, err } = outcome;
            if (watchId !== this._watchId) {
                return;
            } // 待ってる間に動画が変わったぽい
            if (last?.tags) {
                this._update(last.tags);
            }
            this.setState({ isUpdating: false });
            const addedNames = tags.slice(0, added);
            if (added) {
                this._notifyTagEdit(`タグ「${addedNames.join('」「')}」を追加しました`);
            }
            if (failed !== null) {
                const reason = TagListView.tagEditErrorMessage(err, failed);
                if (tags.length > 1) {
                    const rest = tags.length - added;
                    const msg = `タグを${added}件追加しました。「${failed}」の追加に失敗したため、残り${rest}件は追加していません。` + (reason ? `（${reason}）` : '');
                    this._setPanelStatus(msg, true);
                    this.emit('command', 'alert', msg);
                    if (err) {
                        window.console.warn('[TagListView] タグの追加に失敗', failed, err);
                    }
                    return;
                }
                if (reason) {
                    this._setPanelStatus(reason, true);
                    this.emit('command', 'alert', reason);
                    return;
                }
                this._onTagEditError(watchId, err, 'タグの追加');
                return;
            }
            this._setPanelStatus(`「${addedNames.join('」「')}」を追加しました` + (skipped ? `（${skipped}件はすでに付いています）` : ''));
        });
    }
    _removeTag(tagId, tag = '') {
        if (!this._canEditTags()) {
            return;
        }
        this.setState({ isUpdating: true });
        const wait3s = this._makeWait(3000);
        const watchId = this._watchId;
        const videoId = this._videoId;
        const csrfToken = this._token;
        const editKey = this._tagEdit?.editKey;
        const removeTag = () => {
            return this._tagEditApi.remove({
                videoId,
                tag,
                id: tagId,
                csrfToken,
                editKey,
                onEditKeyUpdate: (key) => this._onEditKeyUpdate(watchId, key)
            });
        };
        return Promise.all([removeTag(), wait3s]).then((results) => {
            let result = results[0] || {};
            if (watchId !== this._watchId) {
                return;
            } // 待ってる間に動画が変わったぽい
            if (result.tags) {
                this._update(result.tags);
            }
            this.setState({ isUpdating: false });
            if (result.error_msg) {
                this._onTagEditError(watchId, undefined, 'タグの削除');
                return;
            }
            this._setPanelStatus(`「${tag}」を削除しました`);
            this._notifyTagEdit(`タグ「${tag}」を削除しました`);
        }).catch(err => this._onTagEditError(watchId, err, 'タグの削除'));
    }
    _refreshTag() {
        this.setState({ isUpdating: true });
        const watchId = this._watchId;
        const wait1s = this._makeWait(1000);
        const load = () => {
            return this._tagEditApi.load(this._videoId, this._tagEdit?.editKey, {
                onEditKeyUpdate: (key) => this._onEditKeyUpdate(watchId, key)
            });
        };
        return Promise.all([load(), wait1s]).then((results) => {
            let result = results[0] || {};
            if (watchId !== this._watchId) {
                return;
            } // 待ってる間に動画が変わったぽい
            this._update(result.tags || []);
            this.setState({ isUpdating: false, isInputing: false, isEditing: false });
        }).catch(err => this._onTagEditError(watchId, err, 'タグ一覧の取得'));
    }
    _makeWait(ms) {
        return new Promise(resolve => {
            setTimeout(() => {
                resolve(ms);
            }, ms);
        });
    }
    _createDicIcon(text, hasDic, isLocked) {
        let href = `https://dic.nicovideo.jp/a/${encodeURIComponent(text)}`;
        // TODO: 本家がHTML5に完全移行したらこのアイコンも消えるかもしれないので代替を探す
        let src = hasDic ?
            TagListView.DIC_ICON_EXISTS : TagListView.DIC_ICON_NONE;
        let icon = `<img class="dicIcon" src="${src}">`;
        let hasNicodic = hasDic ? 1 : 0;
        return (`<zenza-tag-item-menu${isLocked ? ' data-locked="1"' : ''}
        class="tagItemMenu"
        data-text="${encodeURIComponent(text)}"
        data-has-nicodic="${hasNicodic}"
      ><a target="_blank" class="nicodic" href="${href}">${icon}</a></zenza-tag-item-menu>`);
    }
    _createDeleteButton(id) {
        if (!this._canEditTags()) {
            return '';
        }
        return `<span target="_blank" class="deleteButton command" title="削除" data-command="removeTag" data-param="${textUtil.escapeHtml(String(id))}">－</span>`;
    }
    _createLink(text) {
        let href = `//www.nicovideo.jp/tag/${encodeURIComponent(text)}`;
        // タグはエスケープされた物が来るのでそのままでつっこんでいいはずだが、
        // 古いのはけっこういい加減なデータもあったりして信頼できない
        text = textUtil.escapeToZenkaku(textUtil.unescapeHtml(text));
        return `<a class="tagLink" href="${href}">${text}</a>`;
    }
    _createSearch(text) {
        let title = 'プレイリストに追加';
        let command = 'tag-search';
        let param = textUtil.escapeHtml(text);
        return (`<zenza-playlist-append class="playlistAppend" title="${title}" data-command="${command}" data-param="${param}">▶</zenza-playlist-append>`);
    }
    _createTag(tag) {
        let tagName = tag.name;
        let dic = this._createDicIcon(tagName, !!tag.isNicodicArticleExists, !!tag.isLocked);
        let del = this._createDeleteButton(tagName);
        let link = this._createLink(tagName);
        let search = this._createSearch(tagName);
        let data = textUtil.escapeHtml(JSON.stringify(tag));
        let className = tag.isLocked ? 'tagItem is-Locked' : 'tagItem';
        // Task1152: ロックされたタグは大百科の四角に黄色い枠を付けて一目で分かるようにする（A案）
        let lockTitle = tag.isLocked ? ' title="ロックされたタグ"' : '';
        return `<li class="${className}"${lockTitle} data-tag="${data}" data-tag-id="${textUtil.escapeHtml(String(tagName))}">${dic}${del}${link}${search}</li>`;
    }
    _onTagInputKeyDown(e) {
        if (this._state.isUpdating) {
            e.preventDefault();
            e.stopPropagation();
        }
        if (e.isComposing || e.keyCode === 229) {
            return;
        }
        switch (e.key) {
            case 'Escape':
                e.preventDefault();
                e.stopPropagation();
                if ((this._suggestItems || []).length) {
                    this._renderSuggest([], '');
                }
                else {
                    this._endInput();
                }
                break;
            case 'ArrowDown':
                e.preventDefault();
                this._moveSuggest(1);
                break;
            case 'ArrowUp':
                e.preventDefault();
                this._moveSuggest(-1);
                break;
            case 'Enter':
                if ((this._suggestIndex ?? -1) >= 0) {
                    e.preventDefault();
                    e.stopPropagation();
                    this._pickSuggest(this._suggestIndex);
                }
                break;
        }
    }
    _onTagInputSubmit(e) {
        if (this._state.isUpdating) {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        let val = (this._elm.tagInput.value || '').trim();
        if (!val) {
            return;
        }
        this._renderSuggest([], '');
        this._onCommand('addTag', val);
        this._elm.tagInput.value = '';
    }
    _onBodyClick() {
        this._endInput();
        this._endEdit();
    }
    _beginEdit() {
        if (!this._canEditTags()) {
            return;
        }
        this.setState({ isEditing: true });
        document.body.addEventListener('click', this._boundOnBodyClick);
    }
    _endEdit() {
        document.body.removeEventListener('click', this._boundOnBodyClick);
        this.setState({ isEditing: false });
    }
    _beginInput() {
        if (!this._canEditTags()) {
            return;
        }
        this.setState({ isInputing: true });
        document.body.addEventListener('click', this._boundOnBodyClick);
        document.addEventListener?.('pointerdown', this._boundOnOutsidePointer, true);
        this._elm.tagInput.value = '';
        this._setPanelStatus('');
        this._renderSuggest([], '');
        if (this._inputFocusTimer !== null) {
            window.clearTimeout(this._inputFocusTimer);
        }
        this._inputFocusTimer = window.setTimeout(() => {
            this._inputFocusTimer = null;
            if (this._state.isInputing) {
                this._elm.tagInput.focus();
                this._revealPanel(0);
            }
        }, 100);
    }
    _endInput() {
        if (this._inputFocusTimer !== null) {
            window.clearTimeout(this._inputFocusTimer);
            this._inputFocusTimer = null;
        }
        this._elm.tagInput.blur();
        document.body.removeEventListener('click', this._boundOnBodyClick);
        document.removeEventListener?.('pointerdown', this._boundOnOutsidePointer, true);
        this.setState({ isInputing: false });
    }
}
// 大百科の記事の有無を示すアイコン（Task 045）。
//
// 注意（Task 047で判明）: これは <zenza-tag-item-menu> のlight DOM側にある
// <img> 用で、**カスタム要素が使える環境では描画されない**（シャドウDOMに
// slotが無いため）。実際に見えているアイコンはTagItemMenuのシャドウDOM内の
// .icon.toggle で、そちらは画像を使わずCSSで描かれている。
// ここは、カスタム要素が定義できなかった場合の予備。
//
// 元は live.nicovideo.jp の画像2枚を参照していたが、この2つのURLは
// 現在どちらも404で、画像そのものが消えていた
// （実際に読み込みを試して確認。ソースにも「本家がHTML5に完全移行したら
//   このアイコンも消えるかもしれないので代替を探す」というTODOが残っていた）。
// つまり記事の有無を正しく判定できたとしても、アイコンは表示できない
// 状態だった。
//
// 二度と外部の都合で消えないよう、画像を外部から取るのをやめて、
// その場で描いたSVGを埋め込む（本を開いた形）。
const dicIconSvg = (left, right, opacity) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" opacity="' + opacity + '">' +
    '<path d="M1.4 2.6h5.3c.7 0 1.3.6 1.3 1.3v10c-.3-.5-.8-.8-1.3-.8H1.4z" fill="' + left + '"/>' +
    '<path d="M14.6 2.6H9.3c-.7 0-1.3.6-1.3 1.3v10c.3-.5.8-.8 1.3-.8h5.3z" fill="' + right + '"/>' +
    '</svg>');
// 記事あり: はっきり見える色。記事なし: 灰色で薄く。
TagListView.DIC_ICON_EXISTS = dicIconSvg('#d2483f', '#f0938c', '1');
TagListView.DIC_ICON_NONE = dicIconSvg('#999999', '#cccccc', '0.5');
TagListView.__shadow__ = (`
    <style>
      :host-context(.videoTagsContainer.sideTab) .tagLink {
        color: var(--zt-text-inverse, #000) !important;
        text-decoration: none;
      }

      .TagListView {
        position: relative;
        user-select: none;
      }

      .TagListView.is-Updating {
        cursor: wait;
      }

      :host-context(.videoTagsContainer.sideTab) .TagListView.is-Updating {
        overflow: hidden;
      }

      .TagListView.is-Updating:after {
        content: '${'\\0023F3'}';
        position: absolute;
        top: 50%;
        left: 50%;
        text-align: center;
        transform: translate(-50%, -50%);
        z-index: 10001;
        color: var(--zt-accent, #fe9);
        font-size: 24px;
        letter-spacing: 3px;
        text-shadow: 0 0 4px var(--zt-shadow, #000);
        pointer-events: none;
      }

      .TagListView.is-Updating:before {
        content: ' ';
        background: var(--zt-overlay-dark, rgba(0, 0, 0, 0.6));
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 100%;
        height: 100%;
        padding: 8px;
        z-index: 10000;
        box-shadow: 0 0 8px var(--zt-shadow, #000);
        border-radius: 8px;
        pointer-events: none;
      }

      .TagListView.is-Updating * {
        pointer-events: none;
      }

      *[data-tooltip] {
        position: relative;
      }

      .TagListView .button {
        position: relative;
        display: inline-block;
        min-width: 40px;
        min-height: 24px;
        cursor: pointer;
        user-select: none;
        transition: 0.2s transform, 0.2s box-shadow, 0.2s background;
        text-align: center;
      }

      .TagListView .button:hover {
        background: var(--zt-surface-3, #666);
      }

      .TagListView .button:active {
        transition: none;
        box-shadow: 0 0 2px var(--zt-shadow, #000) inset;
      }
      .TagListView .button .icon {
        position: absolute;
        display: inline-block;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
      }

      .TagListView *[data-tooltip]:hover:after {
        content: attr(data-tooltip);
        position: absolute;
        left: 50%;
        bottom: 100%;
        transform: translate(-50%, 0) scale(0.9);
        pointer-events: none;
        background: var(--zt-overlay-light, rgba(192, 192, 192, 0.9));
        box-shadow: 0 0 4px var(--zt-shadow, #000);
        color: black;
        font-size: 12px;
        margin: 0;
        padding: 2px 4px;
        white-space: nowrap;
        z-index: 10000;
        letter-spacing: 2px;
      }

      .videoTags {
        display: inline-block;
        padding: 0;
      }

      /* Task 075: タグ編集・リロードのボタン（.tagEditContainerが左上に重なって置かれている）と
         ジャンルのバッジが重ならないよう、ボタン2つ分の幅だけ右へずらす。
         タグが1件も無い時はボタンが通常の位置（in-flow）に戻るので、ずらさない。 */
      .genreItem {
        display: inline-block;
        vertical-align: middle;
        margin: 0 6px 2px 84px;
      }
      .TagListView.is-Empty .genreItem {
        margin-left: 0;
      }
      .genreBadge {
        display: inline-block;
        padding: 0 8px;
        border-radius: 10px;
        background: var(--zt-success, #4a6);
        color: var(--zt-text-0, #fff);
        font-size: 12px;
        line-height: 18px;
        font-weight: bold;
        cursor: pointer;
        white-space: nowrap;
      }
      .genreBadge:hover {
        background: var(--zt-success, #5c8);
      }

      .videoTagsInner {
        display: flex;
        flex-wrap: wrap;
        padding: 0 8px;
      }

      .TagListView .tagItem {
        position: relative;
        list-style-type: none;
        display: inline-flex;
        margin-right: 2px;
        line-height: 20px;
        max-width: 50vw;
        align-items: center;
      }

      .TagListView .tagItem:first-child {
        margin-left: 100px;
      }

      .tagLink {
        color: var(--zt-text-0, #fff);
        text-decoration: none;
        user-select: none;
        display: inline-block;
        border: 1px solid rgba(0, 0, 0, 0);
      }

      .TagListView .nicodic {
        display: inline-block;
        margin-right: 4px;
        line-height: 20px;
        cursor: pointer;
        vertical-align: middle;
      }

      /* Task 045: アイコンをインラインSVGに変えたため、表示サイズを明示する
         （元の外部画像は画像自身のサイズで表示されていた）。 */
      .TagListView .dicIcon {
        width: 16px;
        height: 16px;
        vertical-align: middle;
      }

      /* Task1152: ロックされたタグは大百科の四角に黄色い枠（A案）。カスタム要素が使えない時の予備（img）。
         実際に見えている四角は zenza-tag-item-menu のシャドウDOMの .toggle で、そちらは TagItemMenu の CSS で付ける（Task1157）。 */
      .TagListView .tagItem.is-Locked .dicIcon {
        outline: 1px solid var(--zt-accent, #ffd23f);
        outline-offset: -1px;
        border-radius: 1px;
      }

      .TagListView.is-Editing .tagItemMenu,
      .TagListView.is-Editing .nicodic,
      .TagListView:not(.is-Editing) .deleteButton {
        display: none !important;
      }

      .TagListView .deleteButton {
        display: inline-block;
        margin: 0px;
        line-height: 20px;
        width: 20px;
        height: 20px;
        font-size: 16px;
        background: var(--zt-danger, #f66);
        color: var(--zt-text-0, #fff);
        cursor: pointer;
        border-radius: 100%;
        transition: transform 0.2s, background 0.4s;
        text-shadow: none;
        transform: scale(1.2);
        text-align: center;
        opacity: 0.8;
      }

      .TagListView.is-Editing .deleteButton:hover {
        transform: rotate(0) scale(1.2);
        background: var(--zt-danger, #f00);
        opacity: 1;
      }

      .TagListView.is-Editing .deleteButton:active {
        transform: rotate(360deg) scale(1.2);
        transition: none;
        background: var(--zt-surface-3, #888);
      }

      .TagListView.is-Editing .is-Locked .deleteButton {
        visibility: hidden;
      }

      .TagListView .is-Removing .deleteButton {
        background: var(--zt-surface-3, #666);
      }

      .tagItem .playlistAppend {
        display: inline-block;
        position: relative;
        left: auto;
        bottom: auto;
      }

      .TagListView .tagItem .playlistAppend {
        display: inline-block;
        font-size: 16px;
        line-height: 24px;
        width: 24px;
        height: 24px;
        bottom: 4px;
        background: var(--zt-surface-3, #666);
        color: var(--zt-text-1, #ccc);
        text-decoration: none;
        border: 1px outset;
        cursor: pointer;
        text-align: center;
        user-select: none;
        visibility: hidden;
        margin-right: -2px;
      }

      .tagItem:hover .playlistAppend {
        visibility: visible;
      }

      .tagItem:hover .playlistAppend:hover {
        transform: scale(1.5);
      }

      .tagItem:hover .playlistAppend:active {
        transform: scale(1.4);
      }

      .tagItem.is-Removing {
        transform-origin: right !important;
        transform: translate(0, 150vh) !important;
        opacity: 0 !important;
        max-width: 0 !important;
        transition:
          transform 2s ease 0.2s,
          opacity 1.5s linear 0.2s,
          max-width 0.5s ease 1.5s
        !important;
        pointer-events: none;
        overflow: hidden !important;
        white-space: nowrap;
      }

      .is-Editing .playlistAppend {
        visibility: hidden !important;
      }

      .is-Editing .tagLink {
        pointer-events: none;
      }
      .is-Editing .dicIcon {
        display: none;
      }

      .tagItem:not(.is-Locked) {
        transition: transform 0.2s, text-shadow 0.2s;
      }

      .is-Editing .tagItem.is-Locked {
        position: relative;
        cursor: not-allowed;
      }

      .is-Editing .tagItem.is-Locked *{
        pointer-events: none;
      }

      .is-Editing .tagItem.is-Locked:hover:after {
        content: '${'\\01F6AB'} ロックタグ';
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        color: var(--zt-accent, #ff9);
        white-space: nowrap;
        background: var(--zt-overlay-dark, rgba(0, 0, 0, 0.6));
      }

      .is-Editing .tagItem:nth-child(11).is-Locked:hover:after {
        content: '${'\\01F6AB'} ロックマン';
      }

      .is-Editing .tagItem:not(.is-Locked) {
        text-shadow: 0 4px 4px var(--zt-shadow, rgba(0, 0, 0, 0.8));
      }

      .is-Editing .tagItem.is-Category * {
        color: var(--zt-accent, #ff9);
      }
      .is-Editing .tagItem.is-Category.is-Locked:hover:after {
        content: '${'\\01F6AB'} カテゴリタグ';
      }


      /* Task1174: タグ編集パネル。ボタンの下にふわっと出る（開く0.16秒・閉じる0.12秒） */
      .TagListView .tagEditContainer .tagEditButton {
        display: inline-flex; align-items: center; justify-content: center;
        border: 0; padding: 0; background: transparent; color: inherit; font: inherit; vertical-align: top;
      }
      .TagListView .tagEditContainer .tagEditButton[data-lock="ok"]:hover { background: var(--zt-surface-3, #666); }
      /* Task1176: 編集できない時の鉛筆（薄くして押せない印。プレミアム会員のみは右下にP、動画の側で止められている時は斜線） */
      .tagEditButton:not([data-lock="ok"]) { cursor: not-allowed; }
      .tagEditButton:not([data-lock="ok"]) svg { opacity: .38; }
      .tagEditSlash { display: none; stroke: var(--zt-danger, #ff8a8a); }
      .tagEditButton[data-lock="blocked"] .tagEditSlash { display: inline; }
      .tagEditButton[data-lock="blocked"] svg { opacity: .75; }
      .tagEditP {
        display: none; position: absolute; right: 7px; bottom: 1px; width: 11px; height: 11px; border-radius: 3px;
        background: var(--zt-warning, #f2b705); color: var(--zt-text-inverse, #3a2a00);
        font: 900 9px/11px Arial, sans-serif; text-align: center; pointer-events: none;
      }
      .tagEditButton[data-lock="premium"] .tagEditP { display: block; }
      .tagEditButton.is-shake { animation: tagEditShake .3s ease; }
      @keyframes tagEditShake { 0%,100% { transform: none; } 25% { transform: translateX(-3px); } 75% { transform: translateX(3px); } }
      .tagEditNote {
        position: absolute; left: 0; top: calc(100% + 2px); z-index: 2; white-space: nowrap;
        padding: 4px 8px; border-radius: 6px; font-size: 12px; line-height: 1.4;
        background: var(--zt-surface-1, #1e2532); color: var(--zt-text-0, #fff); box-shadow: 0 4px 12px var(--zt-shadow, rgba(0,0,0,.5));
        opacity: 0; visibility: hidden; transition: opacity .15s, visibility 0s linear .15s;
      }
      .tagEditNote.is-show { opacity: 1; visibility: visible; transition: opacity .15s; }
      @media (prefers-reduced-motion: reduce) { .tagEditButton.is-shake { animation: none; } }
      .TagListView.is-Inputing .tagEditContainer .tagEditButton { background: var(--zt-info, #66c); color: var(--zt-text-0, #fff); }
      .tagEditPanel {
        position: absolute; left: 0; right: 0; top: calc(100% + 4px); z-index: 5000;
        max-width: 780px; box-sizing: border-box; container-type: inline-size; overflow: auto; overscroll-behavior: contain;
        background: #1e2532; color: #e6ebf2; border: 1px solid #455066; border-radius: 10px;
        box-shadow: 0 10px 30px rgba(0,0,0,.5); font-size: 13px; text-align: left;
        opacity: 0; visibility: hidden; transform: translateY(-6px) scale(.98); transform-origin: 24px 0;
        transition: opacity .12s ease-in, transform .12s ease-in, visibility 0s linear .12s;
      }
      .is-Inputing .tagEditPanel {
        opacity: 1; visibility: visible; transform: none;
        transition: opacity .16s cubic-bezier(.2,.8,.2,1), transform .16s cubic-bezier(.2,.8,.2,1);
      }
      @media (prefers-reduced-motion: reduce) { .tagEditPanel, .is-Inputing .tagEditPanel { transition: none; } }
      .tep-head { display: flex; align-items: center; gap: 8px; padding: 8px 10px 8px 12px; border-bottom: 1px solid #33405a; }
      .tep-head b { font-size: 14px; }
      .tep-total { color: #a9b3c2; font-size: 12px; margin-left: auto; }
      .tep-close, .tep-x { display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 0; cursor: pointer; background: transparent; color: #c9d2df; border-radius: 50%; }
      .tep-close { width: 26px; height: 26px; }
      .tep-close:hover { background: #33405a; }
      /* Task1175: 広い所では、左に今のタグ・右に書き込む所（予測は右の列の中で下へ。高さは画面に合わせてスクロール） */
      .tep-body { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
      @container (min-width: 560px) {
        .tep-body { grid-template-columns: minmax(0, 1fr) 300px; }
        .tep-right { border-left: 1px solid #33405a; padding-top: 10px; }
      }
      .tep-chips { display: flex; flex-wrap: wrap; align-content: flex-start; gap: 6px; margin: 0; padding: 10px 12px; list-style: none; max-height: 40vh; overflow: auto; }
      .tep-chip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 4px 4px 10px; border-radius: 999px; background: #2b3546; border: 1px solid #445069; animation: tepIn .16s ease-out; transition: opacity .15s, transform .15s; }
      .tep-chip.is-Locked { padding-right: 10px; }
      .tep-chip.is-Removing { opacity: .35; transform: scale(.92); pointer-events: none; }
      .tep-lock { color: #ffd27a; flex: none; }
      .tep-x { width: 22px; height: 22px; }
      .tep-x:hover { background: #c0444466; color: #fff; }
      @keyframes tepIn { from { opacity: 0; transform: scale(.9); } to { opacity: 1; transform: none; } }
      .tep-form { margin: 0; padding: 0 12px; position: relative; }
      .tep-label { display: block; font-size: 12px; color: #a9b3c2; margin-bottom: 4px; }
      .tep-row { display: flex; gap: 6px; }
      .tep-row .tagInputText { flex: 1; min-width: 0; font: inherit; font-size: 14px; padding: 7px 9px; border-radius: 6px; border: 1px solid #53627b; background: #121823; color: #e6ebf2; outline: none; }
      .tep-row .tagInputText:focus { border-color: #4db8ff; }
      .tep-row .submit { font: inherit; font-size: 13px; padding: 7px 14px; border-radius: 6px; border: 1px solid #4db8ff; background: #2d4a66; color: #e6ebf2; cursor: pointer; }
      .tep-sugs { display: none; margin: 4px 0 0; padding: 0; list-style: none; border: 1px solid #33405a; border-radius: 6px; overflow: auto; overscroll-behavior: contain; background: #182030; }
      .tep-sugs.is-open { display: block; }
      .tep-sug { display: flex; align-items: center; gap: 8px; padding: 6px 10px; cursor: pointer; }
      .tep-sug:hover, .tep-sug.is-selected { background: #33405a; }
      .tep-hash { color: #7fa6d9; }
      .tep-word { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .tep-sug .tep-count { font-size: 12px; color: #a9b3c2; }
      .tep-has { font-size: 11px; color: #7fe0b0; }
      .tep-status { margin: 0; padding: 8px 12px 10px; min-height: 18px; font-size: 12px; color: #9fe0bd; }
      .tep-status.is-error { color: #ff9c9c; }
      .is-Updating .tagEditPanel { pointer-events: none; }

        .tagInput {
          border: 1px solid;
        }

        .tagInput:active {
          box-shadow: 0 0 4px var(--zt-accent, #fe9);
        }

        .submit, .cancel {
          background: var(--zt-surface-3, #666);
          color: var(--zt-text-1, #ccc);
          cursor: pointer;
          border: 1px solid;
          text-align: center;
        }

      .TagListView .tagEditContainer {
        position: absolute;
        left: 0;
        top: 0;
        z-index: 1000;
        display: inline-block;
      }

      .TagListView.is-Empty .tagEditContainer {
        position: relative;
      }

      .TagListView:hover .tagEditContainer {
        display: inline-block;
      }

      .TagListView.is-Updating .tagEditContainer * {
        pointer-events: none;
      }

      .TagListView .tagEditContainer .button,
      .TagListView .videoTags .button {
        border-radius: 16px;
        font-size: 24px;
        line-height: 24px;
        margin: 0;
      }

      .TagListView.is-Editing .button.toggleEdit,
      .TagListView .button.toggleEdit:hover {
        background: var(--zt-danger, #c66);
      }

      .TagListView .button.tagRefresh .icon {
        transform: translate(-50%, -50%) rotate(90deg);
        transition: transform 0.2s ease;
        font-family: STIXGeneral;
      }

      .TagListView .button.tagRefresh:active .icon {
        transform: translate(-50%, -50%) rotate(-330deg);
        transition: none;
      }

      .TagListView.is-Inputing .button.toggleInput {
        display: none;
      }

      .TagListView  .button.toggleInput:hover {
        background: var(--zt-info, #66c);
      }

      .tagEditContainer form {
        display: inline;
      }

    </style>
    <div class="root TagListView">
      <div class="tagEditContainer">
        <!-- Task1175: タグ編集は左上、リロードの隣の鉛筆（押すと削除と追加ができるパネル） -->
        <button type="button" class="button command tagEditButton" data-command="toggleInput" title="タグ編集（削除と追加）" aria-label="タグ編集（削除と追加）"
          ><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/><path class="tagEditSlash" d="M3 3l18 18"/></svg><span class="tagEditP" aria-hidden="true">P</span></button>
        <span class="tagEditNote" role="status" aria-live="polite"></span>
        <div class="button command tagRefresh"
          data-command="refresh"
          data-tooltip="リロード">
          <span class="icon">&#8635;</span>
        </div>
      </div>

      <div class="videoTags">
        <span class="videoTagsInner"></span>
        <!-- Task1174: タグ編集パネル（削除と追加を1つに） -->
        <div class="tagEditPanel" role="dialog" aria-label="タグ編集">
          <div class="tep-head"><b>タグ編集</b><span class="tep-total"></span>
            <button type="button" class="command tep-close" data-command="toggleInput" aria-label="閉じる" title="閉じる（Esc）"><svg width="12" height="12" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
          <div class="tep-body">
          <ul class="tep-chips"></ul>
          <div class="tep-right">
          <form class="tep-form" action="javascript: void">
            <label class="tep-label" for="zenzaTagInput">タグを追加（空白で区切ると、まとめて追加）</label>
            <div class="tep-row">
              <input type="text" id="zenzaTagInput" name="tagText" class="tagInputText" autocomplete="off" placeholder="タグを入力" title="空白（半角・全角）で区切ると、複数のタグをまとめて追加します。打つと、タグ検索と同じ予測と件数が出ます（↑↓で選んで Enter）">
              <button class="submit">追加</button>
            </div>
            <ul class="tep-sugs" role="listbox" aria-label="タグの予測"></ul>
          </form>
          <p class="tep-status" aria-live="polite"></p>
          </div>
          </div>
        </div>
      </div>
    </div>
  `).trim();
TagListView.__css__ = (`

    /* Firefox用 ShaowDOMサポートしたら不要 */
    .videoTagsContainer.sideTab .is-Updating {
      overflow: hidden;
    }
    .videoTagsContainer.sideTab a {
      color: var(--zt-text-inverse, #000) !important;
      text-decoration: none !important;
    }
    .videoTagsContainer.videoHeader a {
      color: var(--zt-text-0, #fff) !important;
      text-decoration: none !important;
    }
    .videoTagsContainer.sideTab .tagInputContainer {
      position: absolute;
    }

  `).trim();
class TagItemMenu extends HTMLElement {
    static template({ text }) {
        let host = location.host;
        return `
      <style>
        .root {
          display: inline-block;
          --icon-size: 16px;
          margin-right: 4px;
          outline: none;
        }

        .icon {
          position: relative;
          display: inline-block;
          vertical-align: middle;
          box-sizing: border-box;
          width: var(--icon-size);
          height: var(--icon-size);
          margin: 0;
          padding: 0;
          font-size: var(--icon-size);
          line-height: calc(var(--icon-size));
          text-align: center;
          cursor: pointer;
        }

        .nicodic, .toggle {
          background: var(--zt-surface-3, #888);
          color: var(--zt-text-1, #ccc);
          box-shadow: 0.1em 0.1em 0 var(--zt-shadow, #333);
          transition: background 0.2s ease, color 0.2s ease;
        }
        /* 記事があるタグ。灰色との差がはっきり出るようにしてある（Task 047） */
        .has-nicodic .nicodic,.has-nicodic .toggle {
          background: var(--zt-danger, #c62828);
          color: var(--zt-text-0, #fff);
        }
        /* Task1167: 「百」「？」を四角の真ん中に置く（行の高さで決めていたので、少し上・左に寄って見えた） */
        .toggle::after {
          content: '？';
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          line-height: 1;
          font-size: 0.8em;
          font-weight: bolder;
        }
        /* Keep the existing font and styling, changing only the article-present glyph. */
        .has-nicodic .toggle::after {
          content: '百';
        }
        /* Task1157: ロックされたタグは四角を黄色で縁取る（Task1152 は見えない予備の画像に付けていて、効いていなかった）。
           Task1164: 太すぎたので、四角の大きさは変えずに一番外側の1pxだけを黄色にする（外へはみ出さない） */
        :host([data-locked]) .toggle {
          outline: 1px solid var(--zt-accent, #ffd23f);
          outline-offset: -1px;
        }

        .menu {
          display: none;
          position: fixed;
          background-clip: content-box;
          border-style: solid;
          border-width: 16px 0 16px 0;
          border-color: transparent;
          padding: 0;
          z-index: 100;
          transform: translateY(-30px);
        }

        :host-context(.zenzaWatchVideoInfoPanelFoot) .menu {
          position: absolute;
          bottom: 0;
          transform: translateY(8px);
        }

        .root .menu:hover,
        .root:focus-within .menu {
          display: inline-block;
        }

        li {
          list-style-type: none;
          padding: 2px 8px 2px 20px;
          background: var(--zt-overlay-dark, rgba(80, 80, 80, 0.95));
        }

        li a {
          display: inline-block;
          white-space: nowrap;
          text-decoration: none;
          color: var(--zt-text-1, #ccc);
        }

        li a:hover {
          text-decoration: underline;
        }

      </style>
      <div class="root" tabindex="-1">
        <div class="icon toggle"></div>
        <ul class="menu">

          <li>
            <a href="//dic.nicovideo.jp/a/${text}"
              ${host !== 'dic.nicovideo.jp' ? 'target="_blank"' : ''}>
              大百科を見る
            </a>
          </li>
          <li>
            <a href="//ch.nicovideo.jp/search/${text}?type=video&mode=t"
              ${host !== 'ch.nicovideo.jp' ? 'target="_blank"' : ''}>
              チャンネル検索
            </a>
          </li>
          <li>
            <a href="https://www.google.co.jp/search?q=${text}%20site:www.nicovideo.jp&num=100&tbm=vid"
              ${host !== 'www.google.co.jp' ? 'target="_blank"' : ''}>
              Googleで検索
            </a>
          </li>
          <li>
            <a href="https://www.bing.com/videos/search?q=${text}%20site:www.nicovideo.jp&qft=+filterui:msite-nicovideo.jp"
              ${host !== 'www.bing.com' ? 'target="_blank"' : ''}>Bingで検索
            </a>
          </li>
          <li>
            <a href="https://www.google.co.jp/search?q=${text}%20site:www.nicovideo.jp/series&num=100"
              ${host !== 'www.google.co.jp' ? 'target="_blank"' : ''}>
              シリーズ検索
            </a>
          </li>
        </ul>
      </div>
    `;
    }
    constructor() {
        super();
        this.hasNicodic = parseInt(this.dataset.hasNicodic) !== 0;
        this.text = textUtil.escapeToZenkaku(this.dataset.text);
        const shadow = this._shadow = this.attachShadow({ mode: 'open' });
        shadow.innerHTML = this.constructor.template({ text: this.text });
        this._applyHasNicodic();
    }
    /*
      Task 047: 大百科アイコンが変わらなかった、本当の本当の原因。
      .
      Task 044・045では、この要素の**light DOM側**にある
      <img class="dicIcon"> を書き換えていた。ところがこの要素は
      シャドウDOMを持ち、その中に <slot> が無い。つまり
      **light DOMの中身は最初から一切描画されていない**（存在はするが見えない）。
      実際に画面に出ているアイコンは、シャドウDOM内の
      <div class="icon toggle"></div>（CSSで描いた四角＋「？」）の方で、
      記事の有無は .root に has-nicodic が付くかどうかで
      背景色（#888 → #900）が変わる仕組みだった。画像は使っていない。
      .
      そして、その has-nicodic はコンストラクタで一度きり設定されており、
      後から data-has-nicodic を書き換えても何も起きなかった。
      大百科の記事有無は通信して分かるものなので、後から反映できなければ
      意味がない。属性の変化を監視して反映するようにする。
    */
    static get observedAttributes() {
        return ['data-has-nicodic', 'data-nicodic-summary'];
    }
    attributeChangedCallback(name, oldValue, newValue) {
        if (!this._shadow || oldValue === newValue) {
            return;
        }
        if (name === 'data-has-nicodic') {
            this.hasNicodic = parseInt(newValue, 10) !== 0;
            this._applyHasNicodic();
            return;
        }
        if (name === 'data-nicodic-summary') {
            // 大百科APIが返す要約。マウスを乗せると読めるようにする
            this.title = newValue || '';
        }
    }
    _applyHasNicodic() {
        const root = this._shadow && this._shadow.querySelector('.root');
        if (!root) {
            return;
        }
        root.classList.toggle('has-nicodic', this.hasNicodic);
        if (!this.title) {
            this.title = this.hasNicodic ?
                '大百科に記事があります' : '大百科の記事はまだありません';
        }
    }
}
if (window.customElements) {
    window.customElements.define('zenza-tag-item-menu', TagItemMenu);
}
//===END===
export {
  TagListView
};
