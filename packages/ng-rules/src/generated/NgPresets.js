// このファイルは packages/ng-rules/tools/build.mjs が src/NgPresets.ts から作ったものです。直接書き換えないでください。
// Task1159: 複合NG v2 第2段：プリセット・タグでの自動切り替え・一時的に全部切る・NGボタンのメニュー。
// 正本はこの TypeScript。packages/ng-rules/tools/build.mjs で generated/NgPresets.js を作る。
// NgRulesV2（同じモジュールの計算）を使う。画面の部品（NgMenu）は文字列の HTML を作るだけで、組み込みは本体側。
import { NgRulesV2 } from './NgRulesV2';
//===BEGIN===
//@require NgRulesV2
class NgPresets {
    static get VERSION() { return 1; }
    /** プリセットの中で「上級者設定の複合NGのルール（今まで通り v1 で保存）」を表す印 */
    static get V1_REF() { return '@v1'; }
    static get SHARED_LEVELS() { return ['NONE', 'LOW', 'MID', 'HIGH', 'MAX']; }
    static get SHARED_LABELS() { return { NONE: 'なし', LOW: '弱', MID: '中', HIGH: '強', MAX: '最強' }; }
    static get MAX_HISTORY() { return 10; }
    /** 最初から入っていることば集 */
    static builtinLists() {
        return [{ id: 'builtin:spoiler-words', name: 'ネタバレ語', entries: [
                    'ネタバレ', '犯人', '黒幕', '正体', '伏線', '結末', '最終回', '二週目', '二周目', '2周目', '2週目', '２周目',
                    'このあと', 'この後', '死ぬ', '知ってる'
                ] }];
    }
    /** 最初から入っているルール（ルール集） */
    static builtinRules() {
        const owner = (id) => ({ id: id + ':owner', mode: 'all', nodes: [{ field: 'fork', op: 'equals', value: 'owner' }] });
        return [
            { id: 'builtin:quiet-calm', name: '大きい・色付きを普通に', enabled: true, kind: 'change',
                when: { mode: 'any', nodes: [{ field: 'size', op: 'equals', value: 'big' }, { field: 'color', op: 'notEquals', value: '#FFFFFF' }] },
                unless: owner('builtin:quiet-calm'), effects: [{ type: 'size', to: 'medium' }, { type: 'color', to: 'white' }] },
            { id: 'builtin:quiet-dim', name: '弾幕っぽいコメントを薄く', enabled: true, kind: 'change',
                when: { mode: 'all', nodes: [{ field: 'repeat', op: 'gte', value: '5' }] },
                unless: owner('builtin:quiet-dim'), effects: [{ type: 'opacity', percent: 50 }] },
            { id: 'builtin:quiet-easy', name: 'かんたんコメントを隠す', enabled: true, kind: 'hide',
                when: { mode: 'all', nodes: [{ field: 'fork', op: 'equals', value: 'easy' }] } },
            { id: 'builtin:spoiler-hide', name: 'ネタバレ語を隠す', enabled: true, kind: 'hide',
                when: { mode: 'all', nodes: [{ field: 'text', op: 'list', value: 'ネタバレ語' }] }, unless: owner('builtin:spoiler-hide') },
            { id: 'builtin:craft-decorated', name: '装飾のあるコメントを守る', enabled: true, kind: 'protect',
                when: { mode: 'any', nodes: [{ field: 'decorated', op: 'equals', value: 'true' }, { field: 'ca', op: 'equals', value: 'true' },
                        { field: 'position', op: 'notEquals', value: 'naka' }] } },
            { id: 'builtin:craft-nicoru', name: 'ニコる数が多いコメントを守る', enabled: true, kind: 'protect',
                when: { mode: 'all', nodes: [{ field: 'nicoru', op: 'gte', value: '5' }] } },
            { id: 'builtin:craft-dim', name: '弾幕っぽいコメントは隠さず薄く', enabled: true, kind: 'change',
                when: { mode: 'all', nodes: [{ field: 'repeat', op: 'gte', value: '5' }] },
                unless: owner('builtin:craft-dim'), effects: [{ type: 'opacity', percent: 50 }] }
        ];
    }
    static builtinPresets() {
        const ref = (...ids) => ids.map(ruleId => ({ ruleId, enabled: true }));
        return [
            { id: 'normal', name: '通常', note: 'いつもの設定', sharedNgLevel: null, keepMine: true, refs: ref(NgPresets.V1_REF) },
            { id: 'quiet', name: '静かに見る', note: '大きい・色付きを普通に／弾幕を薄く／かんたんコメントを隠す', sharedNgLevel: 'MID', keepMine: true,
                refs: ref('builtin:quiet-calm', 'builtin:quiet-dim', 'builtin:quiet-easy', NgPresets.V1_REF) },
            { id: 'spoiler', name: 'ネタバレ防止', note: '初見向けのことばを隠す', sharedNgLevel: null, keepMine: true,
                refs: ref('builtin:spoiler-hide', NgPresets.V1_REF) },
            { id: 'craft', name: '職人コメントを残す', note: '装飾・ニコる数が多いコメントを守る', sharedNgLevel: 'LOW', keepMine: true,
                refs: ref('builtin:craft-decorated', 'builtin:craft-nicoru', 'builtin:craft-dim', NgPresets.V1_REF) }
        ];
    }
    static createStore() {
        return { version: NgPresets.VERSION, lists: NgPresets.builtinLists(), rules: NgPresets.builtinRules(),
            presets: NgPresets.builtinPresets(), activePresetId: 'normal' };
    }
    /**
     * 保存されている値を正しい形に直す。壊れている所は捨て、最初から入っているものが無ければ足す。
     * Task1160（第3段）：画面から編集できるようにしたので、最初から入っているルール・ことば集・プリセットの並びも、
     * 利用者が直したものを残す（正しくない時だけ最初の中身を使う）。
     */
    static normalize(raw) {
        const base = NgPresets.createStore();
        const r = (raw && typeof raw === 'object' ? raw : {});
        const L = NgRulesV2.LIMITS;
        const lists = [];
        const listIds = new Set(), listNames = new Set();
        const pushList = (l) => {
            if (!l || typeof l.id !== 'string' || !l.id || listIds.has(l.id) || typeof l.name !== 'string' || !l.name.trim() ||
                listNames.has(l.name) || !Array.isArray(l.entries) || lists.length >= L.lists) {
                return false;
            }
            listIds.add(l.id);
            listNames.add(l.name);
            lists.push({ id: l.id, name: l.name.slice(0, 40), entries: l.entries.map(String).slice(0, L.listEntries) });
            return true;
        };
        const storedLists = (Array.isArray(r.lists) ? r.lists : []);
        for (const b of base.lists) {
            const stored = storedLists.find(l => l && l.id === b.id);
            if (!(stored && pushList({ ...stored, name: b.name }))) {
                pushList(b);
            }
        }
        for (const l of storedLists) {
            pushList(l);
        }
        const rules = [];
        const ruleIds = new Set();
        const storedRules = (Array.isArray(r.rules) ? r.rules : []);
        const okRule = (x) => x && typeof x.id === 'string' && !ruleIds.has(x.id) && !NgRulesV2.ruleError(x, lists);
        for (const b of base.rules) {
            const stored = storedRules.find(x => x && x.id === b.id);
            const rule = stored && okRule(stored) ? stored : b;
            ruleIds.add(rule.id);
            rules.push(rule);
        }
        for (const x of storedRules) {
            if (rules.length >= L.rules) {
                break;
            }
            if (okRule(x)) {
                ruleIds.add(x.id);
                rules.push(x);
            }
        }
        ruleIds.add(NgPresets.V1_REF);
        const presets = [];
        const seen = new Set();
        for (const p of (Array.isArray(r.presets) ? r.presets : [])) {
            if (!p || typeof p.id !== 'string' || !p.id || seen.has(p.id) || typeof p.name !== 'string' || !p.name.trim()) {
                continue;
            }
            if (presets.length >= 100) {
                break;
            }
            seen.add(p.id);
            const refSeen = new Set();
            presets.push({
                id: p.id, name: p.name.slice(0, 40), note: typeof p.note === 'string' ? p.note.slice(0, 200) : '',
                sharedNgLevel: NgPresets.SHARED_LEVELS.includes(p.sharedNgLevel) ? p.sharedNgLevel : null,
                keepMine: p.keepMine !== false,
                refs: (Array.isArray(p.refs) ? p.refs : []).filter((x) => x && ruleIds.has(x.ruleId) && !refSeen.has(x.ruleId) && refSeen.add(x.ruleId))
                    .map((x) => ({ ruleId: x.ruleId, enabled: x.enabled !== false }))
            });
        }
        for (const p of base.presets) {
            if (!seen.has(p.id)) {
                presets.push(p);
            }
        }
        for (const p of presets) {
            const b = base.presets.find(x => x.id === p.id);
            if (b && !p.note) {
                p.note = b.note;
            }
        }
        const activePresetId = presets.some(p => p.id === r.activePresetId) ? r.activePresetId : 'normal';
        return { version: NgPresets.VERSION, lists, rules, presets, activePresetId };
    }
    // ---------------------------------------------------------------- Task1160：画面からの編集（どれも新しい store を返す）
    static newId(prefix = 'user') { return `${prefix}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`; }
    static isBuiltin(id) { return typeof id === 'string' && id.startsWith('builtin:'); }
    static isBuiltinPreset(id) { return NgPresets.builtinPresets().some(p => p.id === id); }
    static clone(value) { return JSON.parse(JSON.stringify(value)); }
    static _presets(store, presetId, edit) {
        return { ...store, presets: store.presets.map(p => p.id === presetId ? edit(NgPresets.clone(p)) : p) };
    }
    /** ルールをルール集に足し、プリセットの index 番目に並べる（-1 は「今までのルール」の前、無ければ最後） */
    static addRule(store, rule, presetId, index = 0) {
        const next = { ...store, rules: store.rules.concat(NgPresets.clone(rule)) };
        return NgPresets.addRef(next, presetId, rule.id, index);
    }
    static replaceRule(store, rule) {
        return { ...store, rules: store.rules.map(r => r.id === rule.id ? NgPresets.clone(rule) : r) };
    }
    /** ルール集から消す（最初から入っているものは消さない）。どのプリセットからも外れる */
    static removeRule(store, ruleId) {
        if (NgPresets.isBuiltin(ruleId)) {
            return store;
        }
        return { ...store, rules: store.rules.filter(r => r.id !== ruleId),
            presets: store.presets.map(p => ({ ...p, refs: p.refs.filter(x => x.ruleId !== ruleId) })) };
    }
    static addRef(store, presetId, ruleId, index = 0) {
        return NgPresets._presets(store, presetId, p => {
            if (p.refs.some(x => x.ruleId === ruleId)) {
                return p;
            }
            let at = index;
            if (at < 0) {
                at = p.refs.findIndex(x => x.ruleId === NgPresets.V1_REF);
                if (at < 0) {
                    at = p.refs.length;
                }
            }
            p.refs.splice(Math.min(Math.max(at, 0), p.refs.length), 0, { ruleId, enabled: true });
            return p;
        });
    }
    static removeRef(store, presetId, ruleId) {
        return NgPresets._presets(store, presetId, p => ({ ...p, refs: p.refs.filter(x => x.ruleId !== ruleId) }));
    }
    static setRefEnabled(store, presetId, ruleId, enabled) {
        return NgPresets._presets(store, presetId, p => ({ ...p, refs: p.refs.map(x => x.ruleId === ruleId ? { ...x, enabled: !!enabled } : x) }));
    }
    static moveRef(store, presetId, ruleId, delta) {
        return NgPresets._presets(store, presetId, p => {
            const i = p.refs.findIndex(x => x.ruleId === ruleId), j = i + delta;
            if (i < 0 || j < 0 || j >= p.refs.length) {
                return p;
            }
            const [item] = p.refs.splice(i, 1);
            p.refs.splice(j, 0, item);
            return p;
        });
    }
    static updatePreset(store, presetId, patch) {
        return NgPresets._presets(store, presetId, p => {
            const out = { ...p };
            if (typeof patch.name === 'string' && patch.name.trim()) {
                out.name = patch.name.trim().slice(0, 40);
            }
            if (typeof patch.note === 'string') {
                out.note = patch.note.slice(0, 200);
            }
            if ('sharedNgLevel' in patch) {
                out.sharedNgLevel = NgPresets.SHARED_LEVELS.includes(patch.sharedNgLevel) ? patch.sharedNgLevel : null;
            }
            if (typeof patch.keepMine === 'boolean') {
                out.keepMine = patch.keepMine;
            }
            return out;
        });
    }
    /** 新しいプリセット（from の中身を写す）。名前が重なる時は番号を付ける */
    static addPreset(store, name, fromPresetId) {
        const from = store.presets.find(p => p.id === fromPresetId);
        let label = String(name || '').trim().slice(0, 36) || '新しいプリセット';
        const names = new Set(store.presets.map(p => p.name));
        for (let n = 2; names.has(label); n++) {
            label = `${String(name || '新しいプリセット').trim().slice(0, 33)} ${n}`;
        }
        const preset = from ? { ...NgPresets.clone(from), id: NgPresets.newId('preset'), name: label } :
            { id: NgPresets.newId('preset'), name: label, note: '', sharedNgLevel: null, keepMine: true, refs: [{ ruleId: NgPresets.V1_REF, enabled: true }] };
        return { store: { ...store, presets: store.presets.concat(preset) }, preset };
    }
    /** 利用者が作ったプリセットを消す（最初から入っている4つは消さない） */
    static removePreset(store, presetId) {
        if (NgPresets.isBuiltinPreset(presetId)) {
            return store;
        }
        return { ...store, presets: store.presets.filter(p => p.id !== presetId),
            activePresetId: store.activePresetId === presetId ? 'normal' : store.activePresetId };
    }
    static movePreset(store, presetId, delta) {
        const list = store.presets.slice(), i = list.findIndex(p => p.id === presetId), j = i + delta;
        if (i < 0 || j < 0 || j >= list.length) {
            return store;
        }
        const [item] = list.splice(i, 1);
        list.splice(j, 0, item);
        return { ...store, presets: list };
    }
    /** 最初から入っているプリセット・ルール・ことば集を、最初の中身に戻す */
    static resetBuiltin(store, kind, id) {
        if (kind === 'preset') {
            const b = NgPresets.builtinPresets().find(p => p.id === id);
            return b ? { ...store, presets: store.presets.map(p => p.id === id ? b : p) } : store;
        }
        if (kind === 'rule') {
            const b = NgPresets.builtinRules().find(r => r.id === id);
            return b ? NgPresets.replaceRule(store, b) : store;
        }
        const b = NgPresets.builtinLists().find(l => l.id === id);
        return b ? { ...store, lists: store.lists.map(l => l.id === id ? b : l) } : store;
    }
    /** ことば集を足す・直す（名前は作る時だけ。ルールは名前で使うので、あとから変えない） */
    static upsertList(store, list) {
        const entries = (Array.isArray(list.entries) ? list.entries : String(list.entries || '').split('\n'))
            .map((x) => String(x).trim()).filter(Boolean).slice(0, NgRulesV2.LIMITS.listEntries);
        if (store.lists.some(l => l.id === list.id)) {
            return { ...store, lists: store.lists.map(l => l.id === list.id ? { ...l, entries } : l) };
        }
        const name = String(list.name || '').trim().slice(0, 40);
        if (!name || /[{}]/.test(name) || store.lists.some(l => l.name === name)) {
            return store;
        }
        return { ...store, lists: store.lists.concat({ id: list.id || NgPresets.newId('list'), name, entries }) };
    }
    /** ことば集を使っているルールの名前 */
    static listUsers(store, name) {
        const uses = (node) => !!node && (Array.isArray(node.nodes) ? node.nodes.some(uses) :
            (node.op === 'list' && node.value === name) || (node.op === 'regex' && String(node.value).includes(`{${name}}`)));
        return store.rules.filter(r => uses(r.when) || uses(r.unless) ||
            (r.effects || []).some((e) => e.type === 'replace' && e.regex && String(e.pattern).includes(`{${name}}`))).map(r => r.name || r.id);
    }
    static removeList(store, listId) {
        const list = store.lists.find(l => l.id === listId);
        if (!list || NgPresets.isBuiltin(listId) || NgPresets.listUsers(store, list.name).length) {
            return store;
        }
        return { ...store, lists: store.lists.filter(l => l.id !== listId) };
    }
    /** プリセットが「新しいNGの計算」を使うか（通常で、今までのルールだけを並べている時は使わない） */
    static needsV2(preset) {
        return preset.id !== 'normal' || preset.refs.some(x => x.ruleId !== NgPresets.V1_REF && x.enabled) ||
            !preset.refs.some(x => x.ruleId === NgPresets.V1_REF && x.enabled);
    }
    /** 保存してよい形か（取り込みの確かめ用）。null は「まだ作っていない」 */
    static isValidStore(value) {
        if (value === null) {
            return true;
        }
        const v = value;
        return !!v && typeof v === 'object' && !Array.isArray(v) && v.version === NgPresets.VERSION &&
            Array.isArray(v.presets) && Array.isArray(v.rules) && Array.isArray(v.lists) && typeof v.activePresetId === 'string' &&
            JSON.stringify(v).length <= 262144;
    }
    /**
     * 「タグで自動切り替え」の設定（上級者設定の文字の欄）を読む。1行に「プリセット名: タグ タグ…」。
     * 上の行ほど優先する。知らないプリセット名の行は無視する。
     */
    static parseTagRules(text, presets) {
        const byName = new Map(presets.map(p => [p.name, p.id]));
        const out = [];
        for (const line of String(text || '').split('\n')) {
            const m = /^\s*([^:：]+?)\s*[:：]\s*(.+)$/.exec(line);
            if (!m || !byName.has(m[1])) {
                continue;
            }
            const tags = m[2].split(/[\s　]+/).map(t => t.trim()).filter(Boolean);
            if (tags.length) {
                out.push({ presetId: byName.get(m[1]), tags });
            }
        }
        return out;
    }
    /** 動画のタグに当てはまる最初のプリセット（大文字小文字は区別しない） */
    static pickByTags(tagRules, videoTags) {
        const tags = new Set((videoTags || []).map(t => String(t).toLowerCase()));
        for (const rule of tagRules) {
            const tag = rule.tags.find(t => tags.has(t.toLowerCase()));
            if (tag) {
                return { presetId: rule.presetId, tag };
            }
        }
        return null;
    }
    /** プリセットのルール一覧（v2 の形）。@v1 は上級者設定の複合NG（v1）を移したもの。自分のコメントを守るルールを先頭に */
    static rulesFor(store, presetId, v1Rules) {
        const preset = store.presets.find(p => p.id === presetId) || store.presets[0];
        const byId = new Map(store.rules.map(r => [r.id, r]));
        const out = [];
        if (preset.keepMine) {
            out.push({ id: 'preset:keep-mine', name: '自分のコメントは常に出す', enabled: true, kind: 'protect',
                when: { mode: 'all', nodes: [{ field: 'mine', op: 'equals', value: 'true' }] } });
        }
        for (const ref of preset.refs) {
            if (!ref.enabled) {
                continue;
            }
            if (ref.ruleId === NgPresets.V1_REF) {
                out.push(...(NgRulesV2.fromV1(v1Rules) || []));
                continue;
            }
            const rule = byId.get(ref.ruleId);
            if (rule) {
                out.push(rule);
            }
        }
        return { preset, rules: out, lists: store.lists };
    }
    /** 保存する前の中身を履歴に残す（直前の10回分まで）。NGモードの「元に戻す」で使う */
    static pushHistory(history, store, now = Date.now()) {
        const list = Array.isArray(history) ? history.slice() : [];
        list.unshift({ at: now, store: JSON.parse(JSON.stringify(store)) });
        return list.slice(0, NgPresets.MAX_HISTORY);
    }
}
/**
 * プリセットの切り替え・タグでの自動切り替え・一時的に全部切る、をまとめる係（画面に依存しない）。
 * host は本体側が渡す：getConfig(key)・setConfig(key, value)・applyFilter(state)・notify(text)。
 */
class NgPresetController {
    constructor(host) {
        this.host = host;
        this.autoPresetId = null;
        this.autoTag = null;
        this.temporaryOff = false;
        this._store = null;
    }
    get store() {
        if (!this._store) {
            this._store = NgPresets.normalize(this.host.getConfig('ngComposite.store'));
        }
        return this._store;
    }
    reloadStore() { this._store = null; return this.store; }
    get historyCount() { const h = this.host.getConfig('ngComposite.history'); return Array.isArray(h) ? h.length : 0; }
    /** Task1160：直前の保存の前に戻す。戻したら true */
    undo() {
        const history = this.host.getConfig('ngComposite.history');
        if (!Array.isArray(history) || !history.length) {
            return false;
        }
        const [last, ...rest] = history;
        this.host.setConfig('ngComposite.history', rest);
        this._store = NgPresets.normalize(last && last.store);
        this.host.setConfig('ngComposite.store', this._store);
        this.apply();
        return true;
    }
    get activePreset() { return this.store.presets.find(p => p.id === this.store.activePresetId) || this.store.presets[0]; }
    get effectivePreset() {
        return (this.autoPresetId && this.store.presets.find(p => p.id === this.autoPresetId)) || this.activePreset;
    }
    /** 保存する。options.history が false の時（プリセットを選んだだけ等）は、元に戻すの履歴に残さない */
    saveStore(next, options = {}) {
        if (options.history !== false) {
            // まだ一度も保存していない時は、最初の中身を履歴に残す（初めての保存も元に戻せるように）
            const prev = this.host.getConfig('ngComposite.store');
            this.host.setConfig('ngComposite.history', NgPresets.pushHistory(this.host.getConfig('ngComposite.history'), NgPresets.normalize(prev)));
        }
        this._store = NgPresets.normalize(next);
        this.host.setConfig('ngComposite.store', this._store);
    }
    /** 選んだプリセットにする（タグでの自動切り替えは、この動画の間は解除） */
    setActive(presetId) {
        if (!this.store.presets.some(p => p.id === presetId)) {
            return false;
        }
        this.autoPresetId = null;
        this.autoTag = null;
        if (this.store.activePresetId !== presetId) {
            this.saveStore({ ...this.store, activePresetId: presetId }, { history: false });
        }
        this.apply();
        this.host.notify?.(`NGのプリセットを「${this.effectivePreset.name}」にしました`);
        return true;
    }
    next() {
        const list = this.store.presets, current = this.effectivePreset;
        const index = list.findIndex(p => p.id === current.id);
        return this.setActive(list[(index + 1) % list.length].id);
    }
    toggleTemporaryOff(value) {
        this.temporaryOff = typeof value === 'boolean' ? value : !this.temporaryOff;
        this.apply();
        this.host.notify?.(this.temporaryOff ? 'NGを一時的に全部切りました（もう一度で戻します）' : 'NGを元に戻しました');
    }
    /** 動画が変わった時。一時的に切った状態は戻し、タグで当てはまるプリセットがあれば切り替える */
    onVideo(videoTags) {
        this.temporaryOff = false;
        const picked = NgPresets.pickByTags(NgPresets.parseTagRules(this.host.getConfig('ngComposite.presetTags'), this.store.presets), videoTags);
        const prev = this.autoPresetId;
        this.autoPresetId = picked && picked.presetId !== this.store.activePresetId ? picked.presetId : null;
        this.autoTag = this.autoPresetId ? picked.tag : null;
        this.apply();
        if (this.autoPresetId && this.autoPresetId !== prev) {
            this.host.notify?.(`NGのプリセットを「${this.effectivePreset.name}」に切り替えました（タグ：${this.autoTag}）`);
        }
    }
    /** 今の状態をフィルターへ渡す。通常のプリセットで「新しいNGの計算」がオフなら、今まで通りの計算 */
    apply() {
        const preset = this.effectivePreset;
        const useV2 = NgPresets.needsV2(preset) || this.host.getConfig('ngComposite.engineV2') === true;
        const { rules, lists } = NgPresets.rulesFor(this.store, preset.id, this.host.getConfig('ngComposite.rules'));
        const state = {
            presetId: preset.id, presetName: preset.name, auto: !!this.autoPresetId, autoTag: this.autoTag,
            temporaryOff: this.temporaryOff,
            enabled: this.host.getConfig('enableFilter') !== false && !this.temporaryOff,
            sharedNgLevel: preset.sharedNgLevel || this.host.getConfig('sharedNgLevel') || 'MID',
            sharedFromPreset: !!preset.sharedNgLevel,
            rules: useV2 ? rules : null, lists
        };
        this.host.applyFilter?.(state);
        return state;
    }
    /** NGボタンのメニューに出す中身 */
    menuState(hiddenCount = null) {
        const preset = this.effectivePreset;
        return {
            enabled: this.host.getConfig('enableFilter') !== false,
            temporaryOff: this.temporaryOff,
            sharedNgLevel: preset.sharedNgLevel || this.host.getConfig('sharedNgLevel') || 'MID',
            sharedFromPreset: !!preset.sharedNgLevel,
            presets: this.store.presets.map(p => ({ id: p.id, name: p.name, note: p.note || '' })),
            activePresetId: this.store.activePresetId,
            effectivePresetId: preset.id,
            autoTag: this.autoPresetId ? this.autoTag : null,
            hiddenCount
        };
    }
}
/** NGボタンのメニューの中身（HTML の文字列）。押せる所は data-command で本体のコマンドへ流す */
class NgMenu {
    static escape(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    static html(state) {
        const e = NgMenu.escape;
        const levels = NgPresets.SHARED_LEVELS.map(level => `<li class="ngMenu-level${level === state.sharedNgLevel ? ' selected' : ''}" data-command="ng-sharedNgLevel" data-param="${level}"><span>${NgPresets.SHARED_LABELS[level]}</span></li>`).join('');
        const presets = state.presets.map((p) => `<li class="ngMenu-preset${p.id === state.effectivePresetId ? ' selected' : ''}" data-command="ng-preset" data-param="${e(p.id)}" title="${e(p.note)}"><span>${e(p.name)}${p.id === state.effectivePresetId && state.autoTag ? `<small>（タグ：${e(state.autoTag)}）</small>` : ''}</span></li>`).join('');
        return `
      <div class="triangle"></div>
      <p class="caption">コメントのNG</p>
      <ul>
        <li class="ngMenu-toggle${state.enabled ? ' selected' : ''}" data-command="ng-toggleEnable"><span>NGを使う：${state.enabled ? 'オン' : 'オフ'}</span></li>
        <li class="ngMenu-temp${state.temporaryOff ? ' selected' : ''}" data-command="ng-toggleTemporaryOff" title="ボタンの右クリックでも切り替えられます。動画を開き直すと戻ります。"><span>一時的に全部切る${state.temporaryOff ? '：切っています' : ''}</span></li>
      </ul>
      <p class="caption">NG共有の強さ${state.sharedFromPreset ? '（プリセットで指定）' : ''}</p>
      <ul class="ngMenu-levels">${levels}</ul>
      <p class="caption">プリセット</p>
      <ul class="ngMenu-presets">${presets}</ul>
      ${state.hiddenCount === null || state.hiddenCount === undefined ? '' : `<p class="ngMenu-count">今の動画で隠れているコメント：${Number(state.hiddenCount)}件</p>`}
      <ul>
        <li class="ngMenu-open" data-command="ng-openPanel"><span>NGモードを開く…</span></li>
        <li class="ngMenu-open" data-command="openAdvancedSettings"><span>上級者設定を開く…</span></li>
      </ul>`;
    }
}
//===END===
export { NgPresets, NgPresetController, NgMenu };
