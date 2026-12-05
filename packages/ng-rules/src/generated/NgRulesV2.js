// このファイルは packages/ng-rules/tools/build.mjs が src/NgRulesV2.ts から作ったものです。直接書き換えないでください。
//===BEGIN===
const NG_V2_COLORS = Object.freeze({
    white: '#FFFFFF', red: '#FF0000', pink: '#FF8080', orange: '#FFC000',
    yellow: '#FFFF00', green: '#00FF00', cyan: '#00FFFF', blue: '#0000FF',
    purple: '#C000FF', black: '#000000', white2: '#CCCC99',
    niconicowhite: '#CCCC99', red2: '#CC0033', truered: '#CC0033',
    pink2: '#FF33CC', orange2: '#FF6600', passionorange: '#FF6600',
    yellow2: '#999900', madyellow: '#999900', green2: '#00CC66',
    elementalgreen: '#00CC66', cyan2: '#00CCCC', blue2: '#3399FF',
    marineblue: '#3399FF', purple2: '#6633CC', nobleviolet: '#6633CC',
    black2: '#666666'
});
class NgRulesV2 {
    static setRegexSafety(fn) { NgRulesV2._regexSafety = typeof fn === 'function' ? fn : null; }
    static isSafeRegex(pattern, flags = 'i') {
        const fn = NgRulesV2._regexSafety;
        try {
            return !!fn && fn(pattern, flags);
        }
        catch (_) {
            return false;
        }
    }
    static get COLORS() { return NG_V2_COLORS; }
    static get MAX_REGEX_INPUT() { return 2048; }
    static validFlags(flags) {
        return typeof flags === 'string' && /^[imsu]*$/.test(flags) && new Set(flags).size === flags.length;
    }
    static color(value) {
        if (typeof value !== 'string') {
            return null;
        }
        const key = value.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(NG_V2_COLORS, key)) {
            return NG_V2_COLORS[key];
        }
        return /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : null;
    }
    static number(value) {
        if (typeof value === 'number') {
            return Number.isFinite(value) ? value : null;
        }
        if (typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) {
            const n = Number(value);
            return Number.isFinite(n) ? n : null;
        }
        return null;
    }
    static commandColor(cmd, base) {
        let value = NgRulesV2.color(base) || '#FFFFFF';
        for (const token of String(cmd || '').toLowerCase().split(/\s+/)) {
            if (Object.prototype.hasOwnProperty.call(NG_V2_COLORS, token)) {
                value = NG_V2_COLORS[token];
            }
            else if (/^#[a-f0-9]{6}$/i.test(token)) {
                value = token.toUpperCase();
            }
        }
        return value;
    }
    static nicoru(s) {
        if (s.nicoruKnown === false || s.nicoru === null || s.nicoru === undefined) {
            return null;
        }
        const value = NgRulesV2.number(s.nicoru);
        return value !== null && value >= 0 ? value : null;
    }
    static get VERSION() { return 2; }
    static get KINDS() { return ['protect', 'hide', 'change']; }
    /** 条件の項目。数を比べるもの・はい／いいえのもの・文字のものに分かれる */
    static get NUMBER_FIELDS() {
        return ['nicoru', 'score', 'time', 'timeFromEnd', 'length', 'lines', 'repeat', 'postedDays', 'videoDay',
            'sameText', 'userComments', 'density'];
    }
    static get BOOL_FIELDS() { return ['anonymous', 'ca', 'mine', 'premium', 'decorated', 'nicoruKnown']; }
    static get TEXT_FIELDS() {
        return ['text', 'cmd', 'color', 'size', 'position', 'font', 'user', 'fork', 'videoTag', 'videoChannel', 'videoGenre', 'videoTitle'];
    }
    static get FIELDS() { return [...NgRulesV2.TEXT_FIELDS, ...NgRulesV2.NUMBER_FIELDS, ...NgRulesV2.BOOL_FIELDS]; }
    static get TEXT_OPS() { return ['contains', 'equals', 'notEquals', 'starts', 'ends', 'regex', 'list']; }
    static get NUMBER_OPS() { return ['gte', 'lte', 'equals']; }
    static get EFFECTS() { return ['size', 'color', 'opacity', 'stripCommands', 'replace', 'mask', 'truncate', 'removeNewlines']; }
    static get LIMITS() {
        return Object.freeze({ rules: 200, conditions: 100, depth: 4, lists: 50, listEntries: 2000, value: 1000, effects: 10 });
    }
    static get DECORATION_COMMANDS() { return ['full', 'ender', 'patissier', 'mincho', 'gothic', 'defont', 'live', 'invisible']; }
    // ---------------------------------------------------------------- 今のルール（v1）からの移し替え
    /**
     * v1 のルールを v2 の形にする。v1 として正しくない時は null。
     * 違い：v2 は「守る→隠す→見た目」の順に固定で、v1 の phase（before/after）と stopOnMatch は使わない。
     * 見た目を変えたあとの文で隠すかを決める（v1 の before の置き換え→隠す）書き方は、v2 では元の文で決まる。
     */
    static fromV1(rules) {
        // v1 として正しいかは、呼ぶ側（NgCompositeRules.validate / compile）で確かめてから渡す。
        if (!Array.isArray(rules)) {
            return null;
        }
        const v1 = JSON.parse(JSON.stringify(rules));
        const cond = (node) => {
            if (node.kind === 'group') {
                return { id: node.id, mode: node.mode === 'any' ? 'any' : 'all', nodes: node.nodes.map(cond) };
            }
            const out = { id: node.id, field: node.field, op: node.cmp, value: String(node.value), not: !!node.not };
            if (node.field === 'regex') {
                out.field = 'text';
                out.op = 'regex';
            }
            if (node.field === 'vpos') {
                out.field = 'time';
            }
            if (node.field === 'video') {
                out.field = 'videoId';
            }
            return out;
        };
        const ordered = v1.filter(r => r.phase === 'before').concat(v1.filter(r => r.phase !== 'before'));
        return ordered.map(r => {
            let when = cond(r.conditions);
            if (r.scope && r.scope !== 'any') {
                when = { id: r.id + ':scope', mode: 'all', nodes: [{ id: r.id + ':fork', field: 'fork', op: 'equals', value: r.scope }, when] };
            }
            const rule = { id: r.id, name: r.name, enabled: r.enabled, kind: 'hide', when };
            if (r.exemptNicoru) {
                const nodes = [{ id: r.id + ':nicoru', field: 'nicoru', op: 'gte', value: String(r.nicoruMin) }];
                if (r.unknownPolicy === 'skip') {
                    nodes.push({ id: r.id + ':unknown', field: 'nicoruKnown', op: 'equals', value: 'false' });
                }
                rule.unless = { id: r.id + ':unless', mode: 'any', nodes };
            }
            if (r.action === 'hideAuthor') {
                rule.hideAuthor = true;
                rule.keepUnlessOnAuthorHide = !!r.keepProtectedOnAuthorHide;
            }
            else if (r.action !== 'hide') {
                rule.kind = 'change';
                const e = [];
                if (r.action === 'replace') {
                    e.push({ type: 'replace', pattern: r.pattern, replacement: r.replacement, regex: !!r.regexReplace, flags: r.flags });
                }
                if (r.action === 'strip') {
                    e.push({ type: 'stripCommands', commands: r.strip.slice() });
                }
                if (r.action === 'normalize') {
                    if (r.normalizeSize !== 'keep') {
                        e.push({ type: 'size', to: r.normalizeSize });
                    }
                    if (r.normalizeColor !== 'keep') {
                        e.push({ type: 'color', to: r.normalizeColor });
                    }
                }
                if (r.action === 'dim') {
                    e.push({ type: 'opacity', percent: r.dim });
                }
                if (r.action === 'mask') {
                    e.push({ type: 'mask', text: r.mask });
                }
                rule.effects = e;
            }
            return rule;
        });
    }
    // ---------------------------------------------------------------- 形の確認
    /** 1つのルールの誤りを日本語で返す（無ければ null） */
    static ruleError(rule, lists = []) {
        const L = NgRulesV2.LIMITS;
        const r = rule;
        if (!r || typeof r !== 'object') {
            return 'ルールの形が正しくありません';
        }
        if (typeof r.id !== 'string' || !r.id || r.id.length > 80) {
            return 'ルールの識別子が正しくありません';
        }
        if (typeof r.name !== 'string' || r.name.length > 90) {
            return 'ルールの名前が長すぎます';
        }
        if (typeof r.enabled !== 'boolean') {
            return 'オン・オフの値が正しくありません';
        }
        if (!NgRulesV2.KINDS.includes(r.kind)) {
            return '動き（守る・隠す・見た目）が正しくありません';
        }
        if (r.expiresAt != null && !Number.isFinite(r.expiresAt)) {
            return '有効期限が正しくありません';
        }
        let count = 0, error = null;
        const listNames = new Set(lists.map(l => l.name));
        const walk = (node, depth) => {
            if (error) {
                return false;
            }
            if (!node || typeof node !== 'object') {
                error = '条件の形が正しくありません';
                return false;
            }
            if (Array.isArray(node.nodes)) {
                if (!['all', 'any', 'none'].includes(node.mode)) {
                    error = 'まとまりの種類が正しくありません';
                    return false;
                }
                if (depth >= L.depth) {
                    error = `まとまりの入れ子は${L.depth}段までです`;
                    return false;
                }
                if (!node.nodes.length) {
                    error = '空のまとまりがあります';
                    return false;
                }
                return node.nodes.every((n) => walk(n, depth + 1));
            }
            if (++count > L.conditions) {
                error = `条件は1つのルールに${L.conditions}個までです`;
                return false;
            }
            const e = NgRulesV2.condError(node, listNames);
            if (e) {
                error = e;
                return false;
            }
            return true;
        };
        if (!r.when || !Array.isArray(r.when.nodes)) {
            return '条件がありません';
        }
        walk(r.when, 0);
        if (!error && r.unless) {
            walk(r.unless, 0);
        }
        if (error) {
            return error;
        }
        if (r.kind === 'change') {
            if (!Array.isArray(r.effects) || !r.effects.length) {
                return '見た目の効果がありません';
            }
            if (r.effects.length > L.effects) {
                return `効果は${L.effects}個までです`;
            }
            for (const effect of r.effects) {
                const e = NgRulesV2.effectError(effect);
                if (e) {
                    return e;
                }
            }
        }
        return null;
    }
    static condError(node, listNames = new Set()) {
        const { field, op } = node;
        const value = typeof node.value === 'string' ? node.value : '';
        if (!NgRulesV2.FIELDS.includes(field) && field !== 'videoId') {
            return `「${field}」という条件はありません`;
        }
        if (!value.trim() || value.length > NgRulesV2.LIMITS.value) {
            return '条件の値が空か、長すぎます';
        }
        if (NgRulesV2.NUMBER_FIELDS.includes(field)) {
            if (!NgRulesV2.NUMBER_OPS.includes(op)) {
                return '数の条件は「以上・以下・同じ」だけです';
            }
            if (NgRulesV2.number(value) === null) {
                return '数を入れてください';
            }
            if (field === 'density' && !(Number(node.window) > 0 && Number(node.window) <= 60)) {
                return '混み具合の秒数は1〜60秒です';
            }
            return null;
        }
        if (NgRulesV2.BOOL_FIELDS.includes(field)) {
            return op === 'equals' && ['true', 'false'].includes(value) ? null : 'はい・いいえの条件の値が正しくありません';
        }
        if (!NgRulesV2.TEXT_OPS.includes(op)) {
            return '文字の条件の比べ方が正しくありません';
        }
        if (op === 'list' && !listNames.has(value)) {
            return `ことば集「${value}」がありません`;
        }
        if (op === 'regex') {
            return NgRulesV2.regexError(value, node.flags || 'i', listNames);
        }
        return null;
    }
    static effectError(effect) {
        const e = effect;
        if (!e || !NgRulesV2.EFFECTS.includes(e.type)) {
            return '見た目の効果の種類が正しくありません';
        }
        if (e.type === 'size' && !['medium', 'big', 'small'].includes(e.to)) {
            return '大きさの値が正しくありません';
        }
        if (e.type === 'color' && !NgRulesV2.color(e.to)) {
            return '色の値が正しくありません';
        }
        if (e.type === 'opacity' && !(Number.isFinite(e.percent) && e.percent >= 5 && e.percent <= 100)) {
            return '濃さは5〜100%です';
        }
        if (e.type === 'stripCommands' && !(Array.isArray(e.commands) && e.commands.length && e.commands.every((c) => typeof c === 'string' && c.length <= 40))) {
            return '外すコマンドが正しくありません';
        }
        if (e.type === 'replace') {
            if (typeof e.pattern !== 'string' || !e.pattern || e.pattern.length > 160) {
                return '置き換える文字が空か、長すぎます';
            }
            if (typeof e.replacement !== 'string' || e.replacement.length > 800) {
                return '置き換え後の文字が長すぎます';
            }
            if (e.regex) {
                return NgRulesV2.regexError(e.pattern, e.flags || 'g');
            }
        }
        if (e.type === 'mask' && !(typeof e.text === 'string' && e.text.length <= 800)) {
            return '伏せ字の文字が長すぎます';
        }
        if (e.type === 'truncate' && !(Number.isInteger(e.length) && e.length >= 1 && e.length <= 500)) {
            return '切る文字数は1〜500です';
        }
        return null;
    }
    /**
     * 正規表現の誤りを日本語で返す。{名前} はことば集を表す。
     * 第1段では画面側で判定するので、渡された確認関数（NgCompositeRules.isSafeRegex）で重くなる書き方を断る。
     * {名前} の所には、わざと紛らわしい「x か xy」を入れて確かめる（どんな語の一覧が入っても安全になる）。
     */
    static regexError(pattern, flags = 'i', listNames = new Set()) {
        if (!NgRulesV2.validFlags(flags.replace('g', ''))) {
            return 'フラグは i・u・s・m だけです';
        }
        const names = [...pattern.matchAll(/\{([^{}\d,][^{}]*)\}/g)].map(m => m[1]);
        for (const name of names) {
            if (!listNames.has(name)) {
                return `ことば集「${name}」がありません`;
            }
        }
        const template = pattern.replace(/\{([^{}\d,][^{}]*)\}/g, '(?:x|xy)');
        try {
            new RegExp(template, flags.replace('g', ''));
        }
        catch (e) {
            return '正規表現の書き方に誤りがあります（' + String(e.message || e).replace(/^Invalid regular expression: /, '') + '）';
        }
        if (!NgRulesV2.isSafeRegex(template, flags.replace(/[gsm]/g, '') || 'i')) {
            return 'この正規表現は時間がかかりすぎるおそれがあるため、今は使えません（繰り返しの中の繰り返しなど）';
        }
        return null;
    }
    // ---------------------------------------------------------------- 組み立て
    static escape(s) { return s.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&'); }
    /** ことば集を、1つの正規表現の部品にする。/…/ の行は正規表現として、ほかは文字として */
    static listSource(list) {
        const parts = (list?.entries || []).map(line => String(line).trim()).filter(Boolean).map(line => {
            const m = /^\/(.+)\/$/.exec(line);
            return m && NgRulesV2.isSafeRegex(m[1], 'i') ? `(?:${m[1]})` : NgRulesV2.escape(line);
        });
        return parts.length ? parts.join('|') : '(?!)';
    }
    /**
     * ルールの一覧を判定できる形にする。正しくないルールは外して、理由を errors に入れる。
     * options.now は有効期限の確かめに使う。
     */
    static compile(rules, lists = [], options = {}) {
        const now = options.now ?? Date.now();
        const errors = [];
        const byName = new Map(lists.map(l => [l.name, l]));
        const regexCache = new Map();
        const regexOf = (source, flags) => {
            const key = source + '\u0000' + flags;
            let re = regexCache.get(key);
            if (!re) {
                re = new RegExp(source, flags);
                regexCache.set(key, re);
            }
            return re;
        };
        const expand = (pattern) => pattern.replace(/\{([^{}\d,][^{}]*)\}/g, (_, name) => `(?:${NgRulesV2.listSource(byName.get(name))})`);
        const list = Array.isArray(rules) ? rules.slice(0, NgRulesV2.LIMITS.rules) : [];
        const active = [];
        const needs = { sameText: false, userComments: false, density: new Set() };
        for (const rule of list) {
            const message = NgRulesV2.ruleError(rule, lists);
            if (message) {
                errors.push({ ruleId: String(rule?.id ?? ''), message });
                continue;
            }
            if (!rule.enabled) {
                continue;
            }
            if (rule.expiresAt != null && rule.expiresAt <= now) {
                continue;
            }
            const prep = (node) => {
                if (Array.isArray(node.nodes)) {
                    return { mode: node.mode, nodes: node.nodes.map(prep) };
                }
                const c = { ...node };
                if (c.op === 'regex') {
                    c.re = regexOf(expand(c.value), (c.flags || 'i').replace('g', ''));
                }
                if (c.op === 'list') {
                    c.re = regexOf(NgRulesV2.listSource(byName.get(c.value)), 'i');
                }
                if (NgRulesV2.NUMBER_FIELDS.includes(c.field)) {
                    c.num = NgRulesV2.number(c.value);
                }
                if (c.field === 'sameText') {
                    needs.sameText = true;
                }
                if (c.field === 'userComments') {
                    needs.userComments = true;
                }
                if (c.field === 'density') {
                    needs.density.add(Number(c.window));
                }
                return c;
            };
            const effects = (rule.effects || []).map((e) => e.type === 'replace' && e.regex ?
                { ...e, re: regexOf(expand(e.pattern), (e.flags || 'g').includes('g') ? (e.flags || 'g') : (e.flags || '') + 'g') } : { ...e });
            active.push({ ...rule, when: prep(rule.when), unless: rule.unless ? prep(rule.unless) : null, effects });
        }
        return Object.freeze({
            version: 2,
            rules: active,
            protect: active.filter(r => r.kind === 'protect'),
            hide: active.filter(r => r.kind === 'hide'),
            change: active.filter(r => r.kind === 'change'),
            hasAuthors: active.some(r => r.kind === 'hide' && r.hideAuthor),
            needs, errors
        });
    }
    // ---------------------------------------------------------------- 判定
    /** v1 の NgCompositeRules.initialState と同じ形に、v2 で使う項目を足したもの */
    static stateOf(chat, videoId = '') {
        const p = chat.props || chat;
        return {
            text: String(chat.text || ''), cmd: String(chat.cmd || ''), color: chat.color || '#FFFFFF',
            size: chat.size || 'medium', type: chat.type || 'naka',
            opacity: Number.isFinite(chat.opacity) ? chat.opacity : 1,
            nicoru: chat.nicoru, nicoruKnown: chat.nicoruKnown !== undefined ? chat.nicoruKnown : p.nicoruKnown,
            userId: chat.userId || '', fork: chat.fork, score: chat.score, vpos: chat.vpos,
            videoId: videoId || '', threadLabel: chat.threadLabel, isCA: !!chat.isCA,
            date: Number(chat.date) || 0, isMine: !!chat.isMine,
            isPremium: chat.isPremium === undefined ? null : !!chat.isPremium
        };
    }
    static commandTokens(cmd) { return String(cmd || '').toLowerCase().split(/\s+/).filter(Boolean); }
    /** 動画全体で数えるもの（同じ文の数・同じ人の数・混み具合） */
    static aggregate(rows, needs) {
        const sameText = new Map(), userComments = new Map();
        if (needs.sameText) {
            for (const s of rows) {
                sameText.set(s.text, (sameText.get(s.text) || 0) + 1);
            }
        }
        if (needs.userComments) {
            for (const s of rows) {
                if (s.userId) {
                    userComments.set(s.userId, (userComments.get(s.userId) || 0) + 1);
                }
            }
        }
        const density = new Map();
        if (needs.density.size) {
            const times = rows.map(s => ({ s, t: Number(s.vpos) / 100 })).filter(x => Number.isFinite(x.t)).sort((a, b) => a.t - b.t);
            for (const w of needs.density) {
                const counts = new Map();
                let lo = 0, hi = 0;
                for (let i = 0; i < times.length; i++) {
                    while (times[lo].t < times[i].t - w) {
                        lo++;
                    }
                    while (hi + 1 < times.length && times[hi + 1].t <= times[i].t + w) {
                        hi++;
                    }
                    counts.set(times[i].s, hi - lo + 1);
                }
                density.set(w, counts);
            }
        }
        return { sameText, userComments, density };
    }
    static fieldValue(c, s, ctx) {
        const tokens = () => NgRulesV2.commandTokens(s.cmd);
        switch (c.field) {
            case 'text': return s.text;
            case 'cmd': return s.cmd;
            case 'color': return NgRulesV2.commandColor(s.cmd, s.color);
            case 'size': return s.size;
            case 'position': return s.type;
            case 'font': return tokens().find(t => ['mincho', 'gothic', 'defont'].includes(t)) || 'defont';
            case 'user': return s.userId;
            case 'fork': return { 0: 'normal', 1: 'owner', 2: 'easy' }[s.fork] || 'other';
            case 'videoId': return s.videoId;
            case 'videoTag': return ctx.video?.tags || [];
            case 'videoChannel': return ctx.video?.channelId ?? null;
            case 'videoGenre': return ctx.video?.genre ?? null;
            case 'videoTitle': return ctx.video?.title ?? null;
            case 'nicoru': return NgRulesV2.nicoru(s);
            case 'nicoruKnown': return NgRulesV2.nicoru(s) !== null;
            case 'score': return s.score;
            case 'time': {
                const n = NgRulesV2.number(s.vpos);
                return n === null ? null : n / 100;
            }
            case 'timeFromEnd': {
                const n = NgRulesV2.number(s.vpos), d = Number(ctx.duration);
                return n === null || !(d > 0) ? null : d - n / 100;
            }
            case 'length': return [...String(s.text)].length;
            case 'lines': return String(s.text).split('\n').length;
            case 'repeat': {
                let best = 0, run = 0, prev = '';
                for (const ch of String(s.text)) {
                    run = ch === prev ? run + 1 : 1;
                    prev = ch;
                    if (run > best) {
                        best = run;
                    }
                }
                return best;
            }
            case 'postedDays': return s.date > 0 ? (ctx.now / 1000 - s.date) / 86400 : null;
            case 'videoDay': return s.date > 0 && ctx.video?.postedAt ? (s.date * 1000 - ctx.video.postedAt) / 86400000 : null;
            case 'sameText': return ctx.agg.sameText.get(s.text) || 0;
            case 'userComments': return s.userId ? ctx.agg.userComments.get(s.userId) || 0 : null;
            case 'density': return ctx.agg.density.get(Number(c.window))?.get(s) ?? null;
            case 'anonymous': return tokens().includes('184');
            case 'ca': return s.isCA;
            case 'mine': return s.isMine;
            case 'premium': return s.isPremium;
            case 'decorated': return tokens().some(t => NgRulesV2.DECORATION_COMMANDS.includes(t));
        }
        return null;
    }
    static matchCond(c, s, ctx) {
        const actual = NgRulesV2.fieldValue(c, s, ctx);
        if (actual === null || actual === undefined) {
            return false;
        } // 分からない時は、否定しても当たらない
        let matched;
        if (NgRulesV2.NUMBER_FIELDS.includes(c.field)) {
            const a = Number(actual), b = c.num;
            if (!Number.isFinite(a) || b === null) {
                return false;
            }
            matched = c.op === 'gte' ? a >= b : c.op === 'lte' ? a <= b : a === b;
        }
        else if (NgRulesV2.BOOL_FIELDS.includes(c.field)) {
            matched = String(!!actual) === c.value;
        }
        else if (Array.isArray(actual)) {
            matched = actual.some(v => NgRulesV2.matchText(c, String(v), s));
        }
        else {
            matched = NgRulesV2.matchText(c, String(actual), s);
        }
        return c.not ? !matched : matched;
    }
    static matchText(c, a, s) {
        const b = c.field === 'color' ? NgRulesV2.color(c.value) || c.value : c.value;
        if (c.re) {
            if (a.length > NgRulesV2.MAX_REGEX_INPUT) {
                return false;
            }
            c.re.lastIndex = 0;
            return c.re.test(a);
        }
        if (c.field === 'cmd' && c.op === 'contains') {
            // コマンドは語ごとに比べる（「big」に「bigger」は当てはまらない）。空白区切りで複数書いたら、どれか。
            const tokens = NgRulesV2.commandTokens(a), wanted = NgRulesV2.commandTokens(b);
            return wanted.some(w => tokens.includes(w));
        }
        switch (c.op) {
            case 'contains': return a.includes(b);
            case 'starts': return a.startsWith(b);
            case 'ends': return a.endsWith(b);
            case 'notEquals': return a !== b;
            default: return a === b;
        }
    }
    static matchGroup(g, s, ctx) {
        const test = (n) => Array.isArray(n.nodes) ? NgRulesV2.matchGroup(n, s, ctx) : NgRulesV2.matchCond(n, s, ctx);
        if (g.mode === 'any') {
            return g.nodes.some(test);
        }
        if (g.mode === 'none') {
            return !g.nodes.some(test);
        }
        return g.nodes.every(test);
    }
    static ruleMatches(r, s, ctx) {
        return NgRulesV2.matchGroup(r.when, s, ctx) && !(r.unless && NgRulesV2.matchGroup(r.unless, s, ctx));
    }
    static isColorToken(t) { return Object.prototype.hasOwnProperty.call(NG_V2_COLORS, t.toLowerCase()) || /^#[a-f\d]{6}$/i.test(t); }
    /** コマンドの語を入れ替え、色・大きさを合わせ直す（v1 の normalize・strip と同じ結果） */
    static rewriteCommands(s, edit, colorChanged, sizeChanged) {
        const tokens = edit(String(s.cmd || '').split(/\s+/).filter(Boolean));
        s.cmd = tokens.join(' ');
        if (colorChanged) {
            s.color = NgRulesV2.commandColor(s.cmd, '#FFFFFF');
        }
        if (sizeChanged) {
            const lower = tokens.map(t => t.toLowerCase());
            s.size = lower.includes('big') ? 'big' : lower.includes('small') ? 'small' : 'medium';
        }
    }
    static applyEffect(e, s) {
        switch (e.type) {
            case 'size':
                NgRulesV2.rewriteCommands(s, t => {
                    const rest = t.filter(x => !['big', 'small'].includes(x.toLowerCase()));
                    return e.to === 'medium' ? rest : rest.concat(e.to);
                }, false, true);
                break;
            case 'color': {
                const white = String(NgRulesV2.color(e.to)) === '#FFFFFF';
                NgRulesV2.rewriteCommands(s, t => {
                    const rest = t.filter(x => !NgRulesV2.isColorToken(x));
                    return white ? rest : rest.concat(e.to);
                }, true, false);
                break;
            }
            case 'opacity':
                s.opacity *= e.percent / 100;
                break;
            case 'stripCommands': {
                const excluded = new Set(e.commands.map(v => v.toLowerCase()));
                const removed = String(s.cmd || '').split(/\s+/).filter(v => excluded.has(v.toLowerCase()));
                if (!removed.length) {
                    break;
                }
                NgRulesV2.rewriteCommands(s, t => t.filter(v => !excluded.has(v.toLowerCase())), removed.some(t => NgRulesV2.isColorToken(t)), removed.some(t => ['big', 'small'].includes(t.toLowerCase())));
                break;
            }
            case 'mask':
                s.text = e.text;
                break;
            case 'truncate': {
                const chars = [...String(s.text)];
                if (chars.length > e.length) {
                    s.text = chars.slice(0, e.length).join('') + '…';
                }
                break;
            }
            case 'removeNewlines':
                s.text = String(s.text).replace(/\s*\n\s*/g, ' ');
                break;
            case 'replace': {
                if (String(s.text).length > 8192) {
                    break;
                }
                let next;
                if (e.re) {
                    e.re.lastIndex = 0;
                    next = String(s.text).replace(e.re, e.replacement);
                    e.re.lastIndex = 0;
                }
                else {
                    next = String(s.text).split(e.pattern).join(e.replacement);
                }
                if (next.length <= 8192) {
                    s.text = next;
                }
                break;
            }
        }
    }
    /**
     * コメントの一覧を判定する。結果の形は v1 の NgCompositeRules.projectWithMeta と同じ
     * （results: コメント→表示の状態、authorMatches: ルール→全部隠す人の集まり）に、理由と件数を足したもの。
     *
     * 順番：プリセットの外の一覧（legacyPredicate。元の文で判定）→ 守る → 隠す → 見た目を変える。
     * - 守られたものは「隠す」で隠さない。protectAppearance なら見た目も変えない。
     * - プリセットの外の一覧で隠れたものは、守るでも戻さない。
     * - 見た目を変えるのは、隠れていないものだけ。効果は上から順に重ねる。
     */
    static evaluate(chats, program, options = {}) {
        if (!program || !program.rules.length) {
            return null;
        }
        const { legacyPredicate = () => true, sharedPredicate = null, videoId = '', baselines = null, seedBans = null, video = null, duration = null, now = Date.now() } = options;
        const rows = chats.map(chat => {
            const live = NgRulesV2.stateOf(chat, videoId), old = baselines?.get(chat);
            if (old) {
                for (const key of ['text', 'cmd', 'color', 'size', 'opacity']) {
                    live[key] = old[key];
                }
            }
            return Object.assign(live, { hidden: false, visible: true, legacyRejected: false, stopped: false,
                protectedBy: null, protectAppearance: false, hiddenBy: null, changedBy: [] });
        });
        const ctx = { agg: NgRulesV2.aggregate(rows, program.needs), video, duration, now };
        const hits = new Map();
        const hit = (r) => hits.set(r.id, (hits.get(r.id) || 0) + 1);
        for (const s of rows) {
            s.legacyRejected = !legacyPredicate(s);
        }
        for (const r of program.protect) {
            for (const s of rows) {
                if (s.legacyRejected || !NgRulesV2.ruleMatches(r, s, ctx)) {
                    continue;
                }
                if (!s.protectedBy) {
                    s.protectedBy = r.id;
                }
                if (r.protectAppearance) {
                    s.protectAppearance = true;
                }
                hit(r);
            }
        }
        // 共有NG（NGスコア）は「守る」で守れる。守られていないものだけ、プリセットの外の一覧と同じ扱いで隠す。
        if (typeof sharedPredicate === 'function') {
            for (const s of rows) {
                if (!s.legacyRejected && !s.protectedBy && !sharedPredicate(s)) {
                    s.legacyRejected = true;
                    s.sharedRejected = true;
                }
            }
        }
        const authorMatches = new Map();
        for (const r of program.hide) {
            const eligible = (s) => !s.hidden && !s.legacyRejected && !s.protectedBy;
            if (r.hideAuthor) {
                const ids = new Set(seedBans?.get(r.id) || []);
                for (const s of rows) {
                    if (eligible(s) && s.userId && NgRulesV2.ruleMatches(r, s, ctx)) {
                        ids.add(s.userId);
                    }
                }
                authorMatches.set(r.id, ids);
                for (const s of rows) {
                    if (!eligible(s) || !s.userId || !ids.has(s.userId)) {
                        continue;
                    }
                    if (r.keepUnlessOnAuthorHide && r.unless && NgRulesV2.matchGroup(r.unless, s, ctx)) {
                        continue;
                    }
                    s.hidden = true;
                    s.hiddenBy = r.id;
                    hit(r);
                }
                continue;
            }
            for (const s of rows) {
                if (!eligible(s) || !NgRulesV2.ruleMatches(r, s, ctx)) {
                    continue;
                }
                s.hidden = true;
                s.hiddenBy = r.id;
                hit(r);
            }
        }
        for (const r of program.change) {
            for (const s of rows) {
                if (s.hidden || s.legacyRejected || s.protectAppearance || !NgRulesV2.ruleMatches(r, s, ctx)) {
                    continue;
                }
                for (const e of r.effects) {
                    NgRulesV2.applyEffect(e, s);
                }
                s.changedBy.push(r.id);
                hit(r);
            }
        }
        const results = new Map();
        rows.forEach((s, i) => {
            s.visible = !s.hidden && !s.legacyRejected;
            s.stopped = s.hidden;
            results.set(chats[i], s);
        });
        return { results, authorMatches, hits, errors: program.errors };
    }
}
//===END===
export { NgRulesV2 };
