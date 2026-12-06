// このファイルは packages/ng-rules/tools/build.mjs が src/NgPanel.ts から作ったものです。直接書き換えないでください。
// Task1160: 複合NG v2 第3段：NGモード（右下の NG ボタンで開く、浮いたパネル）。
// 正本はこの TypeScript。packages/ng-rules/tools/build.mjs で generated/NgPanel.js を作る。
// - NgPanelModel：画面に依存しない計算（一覧の行・理由・絞り込み・似た文・条件の候補・ルールの1文・差・集計）。
// - NgPanel：画面。本体からは host（下の NgPanelHost）だけを受け取り、ほかの部品には依存しない。
// 設計：docs/design-pack/TASK1160_NG_MODE_PANEL.md
import { NgRulesV2 } from './NgRulesV2';
import { NgPresets } from './NgPresets';
//===BEGIN===
//@require NgRulesV2
//@require NgPresets
class NgPanelModel {
    static get FIELD_LABELS() {
        return {
            text: '本文', cmd: 'コマンド', color: '色', size: '大きさ', position: '位置', font: 'フォント', user: 'ユーザーID',
            fork: '種類', videoTag: '動画のタグ', videoChannel: 'チャンネル', videoGenre: 'ジャンル', videoTitle: '動画のタイトル',
            videoId: '動画ID', nicoru: 'ニコる数', score: 'NGスコア', time: '時間（秒）', timeFromEnd: '終わりまでの秒数',
            length: '文字数', lines: '行数', repeat: '同じ文字の連続', postedDays: '投稿からの日数', videoDay: '動画の投稿から何日後',
            sameText: '同じ文の数', userComments: '同じ人のコメント数', density: '混み具合', anonymous: '184（匿名）',
            ca: 'コメントアート', mine: '自分のコメント', premium: 'プレミアム会員', decorated: '装飾あり', nicoruKnown: 'ニコる数が分かる'
        };
    }
    static get OP_LABELS() {
        return { contains: 'を含む', equals: 'と同じ', notEquals: 'と違う', starts: 'で始まる', ends: 'で終わる',
            regex: 'に当てはまる（正規表現）', list: 'のどれかを含む（ことば集）', gte: '以上', lte: '以下' };
    }
    static get KIND_LABELS() { return { protect: '守る', hide: '隠す', change: '見た目を変える' }; }
    static get FORK_LABELS() { return { normal: '通常', owner: '投稿者', easy: 'かんたん', other: 'そのほか' }; }
    static get SIZE_LABELS() { return { medium: '普通', big: '大きく', small: '小さく' }; }
    /** 組み立て欄の「よく使う形」 */
    static get REGEX_SNIPPETS() {
        return [
            { label: '同じ文字が5回以上', pattern: '(.)\\1{4,}' }, { label: 'ｗ・草の連続', pattern: '[wｗ草]{3,}' },
            { label: '8の連続', pattern: '[8８]{4,}' }, { label: 'URLらしいもの', pattern: 'https?://|www\\.|\\.(?:com|jp|net)\\b' },
            { label: '数字だけ', pattern: '^[0-9０-９\\s]+$' }, { label: '記号だけ', pattern: '^[^\\p{L}\\p{N}]+$', flags: 'iu' },
            { label: '1文字だけ', pattern: '^.$', flags: 'iu' }, { label: 'カタカナだけ', pattern: '^[\\u30A0-\\u30FFー\\s]+$' },
            { label: '絵文字を含む', pattern: '\\p{Extended_Pictographic}', flags: 'iu' }
        ];
    }
    static escape(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    /** 一覧では改行を「⏎」にして1行で出す（コメントアートが何行にも広がらないように） */
    static oneLine(s) { return String(s ?? '').replace(/\s*[\r\n]+\s*/g, ' ⏎ ').trim(); }
    static short(s, n = 24) { const a = [...String(s ?? '').replace(/\s+/g, ' ')]; return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); }
    static formatTime(sec) {
        const t = Math.max(0, Math.floor(Number(sec) || 0));
        return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    }
    static fieldType(field) {
        return NgRulesV2.NUMBER_FIELDS.includes(field) ? 'number' : NgRulesV2.BOOL_FIELDS.includes(field) ? 'bool' : 'text';
    }
    // ---------------------------------------------------------------- 1文にする
    static describeCond(c) {
        const label = NgPanelModel.FIELD_LABELS[c.field] || c.field;
        const type = NgPanelModel.fieldType(c.field);
        let out;
        if (type === 'bool') {
            out = c.value === 'true' ? label : `${label}ではない`;
        }
        else if (type === 'number') {
            const v = c.field === 'density' ? `前後${c.window}秒に${c.value}件` : c.value;
            out = c.op === 'equals' ? `${label}が${v}` : `${label}が${v}${NgPanelModel.OP_LABELS[c.op] || ''}`;
        }
        else {
            let v = c.value;
            if (c.field === 'fork') {
                v = NgPanelModel.FORK_LABELS[v] || v;
            }
            if (c.field === 'size') {
                v = { medium: '普通', big: '大', small: '小' }[v] || v;
            }
            if (c.op === 'regex') {
                out = `${label}が /${NgPanelModel.short(v, 40)}/${(c.flags || 'i').replace('i', '') ? (c.flags || '') : ''} に当てはまる`;
            }
            else if (c.op === 'list') {
                out = `${label}がことば集「${v}」のどれかを含む`;
            }
            else {
                out = `${label}が「${NgPanelModel.short(v, 30)}」${NgPanelModel.OP_LABELS[c.op] || c.op}`;
            }
        }
        return c.not ? `「${out}」ではない` : out;
    }
    static describeGroup(g, depth = 0) {
        if (!g || !Array.isArray(g.nodes)) {
            return '';
        }
        const parts = g.nodes.map((n) => Array.isArray(n.nodes) ? `（${NgPanelModel.describeGroup(n, depth + 1)}）` : NgPanelModel.describeCond(n));
        if (g.mode === 'none') {
            return `次のどれでもない：${parts.join('、')}`;
        }
        return parts.join(g.mode === 'any' ? ' または ' : ' かつ ');
    }
    static describeEffect(e) {
        switch (e.type) {
            case 'size': return `大きさを${NgPanelModel.SIZE_LABELS[e.to] || e.to}に`;
            case 'color': return `色を${e.to}に`;
            case 'opacity': return `${e.percent}%に薄く`;
            case 'stripCommands': return `コマンド（${(e.commands || []).join(' ')}）を外す`;
            case 'replace': return `「${NgPanelModel.short(e.pattern, 16)}」を「${NgPanelModel.short(e.replacement, 16)}」に置き換え${e.regex ? '（正規表現）' : ''}`;
            case 'mask': return `「${NgPanelModel.short(e.text, 16)}」に伏せる`;
            case 'truncate': return `${e.length}文字で切る`;
            case 'removeNewlines': return '改行をなくす';
        }
        return String(e.type);
    }
    static describeRule(r) {
        if (!r) {
            return '';
        }
        let action = NgPanelModel.KIND_LABELS[r.kind] || r.kind;
        if (r.kind === 'hide' && r.hideAuthor) {
            action = 'その人のコメントを全部隠す';
        }
        if (r.kind === 'protect' && r.protectAppearance) {
            action = '守る（見た目も変えない）';
        }
        if (r.kind === 'change') {
            action = (r.effects || []).map(NgPanelModel.describeEffect).join('・') || action;
        }
        const unless = r.unless ? `、ただし ${NgPanelModel.describeGroup(r.unless)} は除く` : '';
        return `${NgPanelModel.describeGroup(r.when)}${unless} → ${action}`;
    }
    // ---------------------------------------------------------------- 計算
    /** 今のプリセットのルール（NGが切れている・一時的に切っている時は空） */
    static effectiveRules(controller, v1Rules, ctx) {
        const store = controller.store, preset = controller.effectivePreset;
        const { rules, lists } = NgPresets.rulesFor(store, preset.id, v1Rules);
        const off = !ctx || ctx.enabled === false || controller.temporaryOff;
        return { preset, rules: off ? [] : rules, lists, off };
    }
    /**
     * 読み込まれているコメント全部を判定し、一覧の行にする。
     * ctx は NicoChatFilter.panelContext()：chats・legacyPredicate・sharedPredicate・legacyReason・baselines・videoId・video・duration。
     */
    static analyze(ctx, rules, lists, options = {}) {
        const chats = ctx?.chats ? Array.from(ctx.chats) : [];
        const program = rules.length ? NgRulesV2.compile(rules, lists, { now: options.now }) : null;
        const out = program && program.rules.length ? NgRulesV2.evaluate(chats, program, {
            legacyPredicate: ctx?.legacyPredicate, sharedPredicate: ctx?.sharedPredicate, videoId: ctx?.videoId,
            baselines: ctx?.baselines, video: ctx?.video, duration: ctx?.duration, now: options.now
        }) : null;
        const names = new Map(rules.map(r => [r.id, r.name || '名前のないルール']));
        const legacy = typeof ctx?.legacyPredicate === 'function' ? ctx.legacyPredicate : () => true;
        const rows = chats.map((chat, index) => {
            const old = ctx?.baselines?.get?.(chat);
            let s = out?.results.get(chat);
            if (!s) {
                s = NgRulesV2.stateOf(chat, ctx?.videoId);
                if (old) {
                    for (const key of ['text', 'cmd', 'color', 'size', 'opacity']) {
                        s[key] = old[key];
                    }
                }
                s.legacyRejected = !legacy(s);
                if (!s.legacyRejected && typeof ctx?.sharedPredicate === 'function' && !ctx.sharedPredicate(s)) {
                    s.legacyRejected = true;
                    s.sharedRejected = true;
                }
                s.hidden = false;
                s.visible = !s.legacyRejected;
                s.changedBy = [];
                s.protectedBy = null;
            }
            const baseText = old ? String(old.text) : String(chat.text ?? '');
            const baseCmd = old ? String(old.cmd) : String(chat.cmd ?? '');
            let status = 'shown', reason = '';
            if (s.legacyRejected) {
                status = 'legacy';
                reason = s.sharedRejected ? `共有NG（スコア ${s.score}）` : (ctx?.legacyReason?.({ ...s, text: baseText, cmd: baseCmd }) || 'NGの一覧');
            }
            else if (s.hidden) {
                status = 'hidden';
                reason = names.get(s.hiddenBy) || '';
            }
            else if (s.changedBy?.length) {
                status = 'changed';
                reason = s.changedBy.map((id) => names.get(id) || id).join('・');
                if (s.protectedBy) {
                    reason = `守る：${names.get(s.protectedBy) || ''}／${reason}`;
                }
            }
            else if (s.protectedBy) {
                status = 'protected';
                reason = `守る：${names.get(s.protectedBy) || ''}`;
            }
            const date = Number(chat.date);
            return { index, chat, time: (Number(chat.vpos) || 0) / 100, text: baseText, shown: String(s.text), cmd: baseCmd,
                shownCmd: String(s.cmd), opacity: s.opacity, userId: String(chat.userId || ''), fork: chat.fork, score: chat.score,
                nicoru: s.nicoru, status, reason, hiddenBy: s.hiddenBy || null, protectedBy: s.protectedBy || null,
                changedBy: s.changedBy || [], visible: !!s.visible,
                // Task1165: 表の列
                date: Number.isFinite(date) && date > 0 ? date : null, no: Number(chat.no) || 0, premium: chat.isPremium === true,
                threadLabel: String(chat.threadLabel || ''), mine: chat.isMine === true };
        });
        return { rows, hits: out?.hits || new Map(), errors: program?.errors || [], ruleNames: names };
    }
    static counts(rows) {
        const c = { all: rows.length, shown: 0, hidden: 0, legacy: 0, protected: 0, changed: 0, shared: 0 };
        for (const r of rows) {
            if (r.visible) {
                c.shown++;
            }
            else {
                c.hidden++;
            }
            if (r.status === 'legacy') {
                c.legacy++;
                if (r.reason.startsWith('共有NG')) {
                    c.shared++;
                }
            }
            if (r.protectedBy) {
                c.protected++;
            }
            if (r.changedBy.length) {
                c.changed++;
            }
        }
        return c;
    }
    /** 一覧の絞り込み。mode：all・hidden・shown・protected・changed */
    static filterRows(rows, opt = {}) {
        const q = String(opt.query || '').trim().toLowerCase();
        const now = Number(opt.time) || 0, near = opt.near ? Number(opt.nearSec) || 30 : 0;
        return rows.filter(r => {
            if (opt.mode === 'hidden' && r.visible) {
                return false;
            }
            if (opt.mode === 'shown' && !r.visible) {
                return false;
            }
            if (opt.mode === 'protected' && !r.protectedBy) {
                return false;
            }
            if (opt.mode === 'changed' && !r.changedBy.length) {
                return false;
            }
            if (near && Math.abs(r.time - now) > near) {
                return false;
            }
            if (q && !r.text.toLowerCase().includes(q) && !r.userId.toLowerCase().includes(q) && !r.reason.toLowerCase().includes(q)) {
                return false;
            }
            return true;
        });
    }
    /** 似た文をまとめる時の見出し（全角半角・大文字小文字・空白・3回以上の繰り返しをそろえる） */
    static similarKey(text) {
        return String(text).normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace(/(.)\1{2,}/gu, '$1$1$1');
    }
    static groupSimilar(rows) {
        const map = new Map();
        for (const r of rows) {
            const key = NgPanelModel.similarKey(r.text);
            let g = map.get(key);
            if (!g) {
                g = { key, first: r, rows: [], hidden: 0 };
                map.set(key, g);
            }
            g.rows.push(r);
            if (!r.visible) {
                g.hidden++;
            }
        }
        return [...map.values()].sort((a, b) => b.rows.length - a.rows.length || a.first.index - b.first.index);
    }
    static maxRun(text) {
        let best = 0, run = 0, prev = '';
        for (const ch of String(text)) {
            run = ch === prev ? run + 1 : 1;
            prev = ch;
            if (run > best) {
                best = run;
            }
        }
        return best;
    }
    /** 選んだコメントから作れる条件の候補 */
    static candidates(row, rows) {
        const out = [];
        const t = row.text, s = NgPanelModel.short;
        if (t) {
            out.push({ label: `本文が「${s(t, 14)}」と同じ`, conds: [{ field: 'text', op: 'equals', value: t }] });
            out.push({ label: `本文に「${s(t, 14)}」を含む`, conds: [{ field: 'text', op: 'contains', value: t }] });
        }
        const run = NgPanelModel.maxRun(t);
        if (run >= 4) {
            out.push({ label: `同じ文字が${run}回以上続く`, conds: [{ field: 'repeat', op: 'gte', value: String(run) }] });
        }
        const same = rows.filter(r => r.text === t).length;
        if (same >= 3) {
            out.push({ label: `同じ文が${same}回以上ある文（どの文でも）`, conds: [{ field: 'sameText', op: 'gte', value: String(same) }] });
        }
        if (row.userId) {
            const n = rows.filter(r => r.userId === row.userId).length;
            out.push({ label: `このユーザー（${n}件）`, conds: [{ field: 'user', op: 'equals', value: row.userId }] });
        }
        for (const tok of NgRulesV2.commandTokens(row.cmd)) {
            out.push(tok === '184' ? { label: '184（匿名）のコメント', conds: [{ field: 'anonymous', op: 'equals', value: 'true' }] } :
                { label: `コマンドに「${s(tok, 12)}」を含む`, conds: [{ field: 'cmd', op: 'contains', value: tok }] });
        }
        const a = Math.max(0, Math.floor(row.time - 5)), b = Math.ceil(row.time + 5);
        out.push({ label: `${NgPanelModel.formatTime(a)}〜${NgPanelModel.formatTime(b)}の間`,
            conds: [{ field: 'time', op: 'gte', value: String(a) }, { field: 'time', op: 'lte', value: String(b) }] });
        const len = [...t].length;
        if (len >= 20) {
            out.push({ label: `${len}文字以上`, conds: [{ field: 'length', op: 'gte', value: String(len) }] });
        }
        const fork = { 1: 'owner', 2: 'easy' }[row.fork];
        if (fork) {
            out.push({ label: `種類が${NgPanelModel.FORK_LABELS[fork]}`, conds: [{ field: 'fork', op: 'equals', value: fork }] });
        }
        return out;
    }
    /** 試しのルールを入れた時と今の差（出ていたのに隠れる・隠れていたのに出る・見た目が変わる） */
    static diff(baseRows, trialRows) {
        const d = { hide: 0, show: 0, change: 0, hideIndexes: new Set(), showIndexes: new Set() };
        trialRows.forEach((t, i) => {
            const b = baseRows[i];
            if (!b) {
                return;
            }
            if (b.visible && !t.visible) {
                d.hide++;
                d.hideIndexes.add(i);
            }
            else if (!b.visible && t.visible) {
                d.show++;
                d.showIndexes.add(i);
            }
            else if (t.visible && (b.shown !== t.shown || b.shownCmd !== t.shownCmd || b.opacity !== t.opacity)) {
                d.change++;
            }
        });
        return d;
    }
    /** 集計：段ごとの数・一覧の内訳・ルールごとの件数（0件の印）・隠れた文の上位 */
    static stats(analysis, rules) {
        const rows = analysis.rows;
        const c = NgPanelModel.counts(rows);
        const legacy = new Map();
        for (const r of rows) {
            if (r.status !== 'legacy') {
                continue;
            }
            const kind = r.reason.replace(/[「（].*$/, '');
            legacy.set(kind, (legacy.get(kind) || 0) + 1);
        }
        const perRule = rules.filter(r => r.id !== 'preset:keep-mine' || analysis.hits.get(r.id))
            .map(r => ({ id: r.id, name: r.name || r.id, kind: r.kind, hits: analysis.hits.get(r.id) || 0 }));
        const topHidden = NgPanelModel.groupSimilar(rows.filter(r => !r.visible)).slice(0, 10)
            .map(g => ({ text: g.first.text, count: g.rows.length }));
        return { counts: c, legacy: [...legacy].sort((a, b) => b[1] - a[1]), perRule, zero: perRule.filter(r => !r.hits), topHidden };
    }
    // ---------------------------------------------------------------- Task1165：表
    /** 表の列。w は初めの幅（px）。text だけは残りの幅を使う */
    static get COLUMNS() {
        return [
            { key: 'time', label: '時間', w: 56, num: true }, { key: 'text', label: '本文', w: 0 },
            { key: 'user', label: 'ユーザー', w: 130, title: '数字のIDは押すとユーザーページ、匿名は押すとその人だけに絞り込み' },
            { key: 'nicoru', label: 'ニコる', w: 54, num: true }, { key: 'score', label: 'スコア', w: 62, num: true, title: 'NGスコア（共有NGに使う数）' },
            { key: 'date', label: '投稿日時', w: 112, num: true }, { key: 'state', label: '状態', w: 150 },
            { key: 'cmd', label: 'コマンド', w: 110 }, { key: 'kind', label: '種類', w: 76 }, { key: 'no', label: '番号', w: 60, num: true },
            { key: 'premium', label: 'プレミアム', w: 72 }
        ];
    }
    static get DEFAULT_COLUMNS() { return ['time', 'text', 'user', 'nicoru', 'score', 'date', 'state']; }
    /** 184 を付けずに書いた人（生ID）は数字のユーザーIDが届く。それ以外は匿名の文字列 */
    static isRawUserId(id) { return /^\d{1,12}$/.test(String(id ?? '')); }
    static userPageUrl(id) { return NgPanelModel.isRawUserId(id) ? `https://www.nicovideo.jp/user/${id}` : null; }
    static kindLabel(r) {
        const fork = { 1: 'owner', 2: 'easy' }[r.fork] || 'normal';
        return NgPanelModel.FORK_LABELS[fork] + (r.threadLabel && !['default', 'owner', 'easy'].includes(r.threadLabel) ? `（${r.threadLabel}）` : '');
    }
    static formatDate(sec) {
        const t = Number(sec);
        if (!Number.isFinite(t) || t <= 0) {
            return '';
        }
        const d = new Date(t * 1000), p = (n) => String(n).padStart(2, '0');
        return `${String(d.getFullYear()).slice(2)}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    }
    static stateLabel(r) { return r.status === 'shown' ? '出る' : r.reason || { hidden: '隠れる', legacy: '隠れる', protected: '守る', changed: '変わる' }[r.status] || ''; }
    static userCounts(rows) {
        const m = new Map();
        for (const r of rows) {
            if (r.userId) {
                m.set(r.userId, (m.get(r.userId) || 0) + 1);
            }
        }
        return m;
    }
    /** 並べ替えに使う値 */
    static sortValue(r, key, counts) {
        switch (key) {
            case 'time': return r.time;
            case 'text': return r.text;
            case 'user': return counts ? -(counts.get(r.userId) || 0) * 1e6 + 0 : r.userId; // 件数の多い人から（同じ人はまとめる）
            case 'nicoru': return Number.isFinite(r.nicoru) && r.nicoru !== null ? r.nicoru : -1;
            case 'score': return Number(r.score) || 0;
            case 'date': return r.date ?? 0;
            case 'state': return { shown: 0, changed: 1, protected: 2, hidden: 3, legacy: 4 }[r.status] ?? 9;
            case 'cmd': return r.cmd;
            case 'kind': return Number(r.fork) || 0;
            case 'no': return r.no;
            case 'premium': return r.premium ? 1 : 0;
        }
        return 0;
    }
    /** sort：[{key, dir: 1|-1}, …]。最後は時間・番号の順でそろえる */
    static sortRows(rows, sort, counts) {
        const keys = (sort || []).filter(x => x && x.key);
        const out = rows.slice();
        out.sort((a, b) => {
            for (const { key, dir } of keys) {
                let va = NgPanelModel.sortValue(a, key, counts), vb = NgPanelModel.sortValue(b, key, counts);
                if (key === 'user' && counts) {
                    const d = va - vb;
                    if (d) {
                        return d * (dir || 1);
                    }
                    va = a.userId;
                    vb = b.userId;
                }
                const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'ja');
                if (c) {
                    return c * (dir || 1);
                }
            }
            return a.time - b.time || a.no - b.no || a.index - b.index;
        });
        return out;
    }
    /** 絞り込みの文字。/…/ と書いたら正規表現（i）。書きかけの正規表現は文字として扱う */
    static queryMatcher(query) {
        const q = String(query ?? '').trim();
        if (!q) {
            return null;
        }
        const m = /^\/(.+)\/([a-z]*)$/.exec(q);
        if (m) {
            try {
                const re = new RegExp(m[1], (m[2] || 'i').replace(/[gy]/g, ''));
                return r => re.test(r.text) || re.test(r.userId) || re.test(r.cmd);
            }
            catch (_) { /* 書きかけ */ }
        }
        const low = q.toLowerCase();
        return r => r.text.toLowerCase().includes(low) || r.userId.toLowerCase().includes(low) || r.cmd.toLowerCase().includes(low) || r.reason.toLowerCase().includes(low);
    }
    /** 表の絞り込み：mode・query・rawOnly・nicoruMin・scoreMax・kind・user・around（{time, sec}） */
    static filterTable(rows, f = {}) {
        const match = NgPanelModel.queryMatcher(f.query);
        const nicoruMin = f.nicoruMin === '' || f.nicoruMin === null || f.nicoruMin === undefined ? null : Number(f.nicoruMin);
        const scoreMax = f.scoreMax === '' || f.scoreMax === null || f.scoreMax === undefined ? null : Number(f.scoreMax);
        return rows.filter(r => {
            if (f.mode === 'hidden' && r.visible) {
                return false;
            }
            if (f.mode === 'shown' && !r.visible) {
                return false;
            }
            if (f.mode === 'protected' && !r.protectedBy) {
                return false;
            }
            if (f.mode === 'changed' && !r.changedBy.length) {
                return false;
            }
            if (f.rawOnly && !NgPanelModel.isRawUserId(r.userId)) {
                return false;
            }
            if (f.user && r.userId !== f.user) {
                return false;
            }
            if (f.kind && ({ 1: 'owner', 2: 'easy' }[r.fork] || 'normal') !== f.kind) {
                return false;
            }
            if (nicoruMin !== null && Number.isFinite(nicoruMin) && !(Number(r.nicoru) >= nicoruMin)) {
                return false;
            }
            if (scoreMax !== null && Number.isFinite(scoreMax) && !(Number(r.score) <= scoreMax)) {
                return false;
            }
            if (f.around && Math.abs(r.time - f.around.time) > f.around.sec) {
                return false;
            }
            return !match || match(r);
        });
    }
    /** 今の絞り込みを複合NGの条件にする（状態の絞り込みは条件にしない） */
    static filtersToConds(f = {}) {
        const conds = [];
        const q = String(f.query ?? '').trim();
        const m = /^\/(.+)\/([a-z]*)$/.exec(q);
        if (m) {
            conds.push({ field: 'text', op: 'regex', value: m[1], flags: (m[2] || 'i').replace(/[gy]/g, '') });
        }
        else if (q) {
            conds.push({ field: 'text', op: 'contains', value: q });
        }
        if (f.rawOnly) {
            conds.push({ field: 'user', op: 'regex', value: '^\\d+$', flags: '' });
        }
        if (f.user) {
            conds.push({ field: 'user', op: 'equals', value: f.user });
        }
        if (f.kind) {
            conds.push({ field: 'fork', op: 'equals', value: f.kind });
        }
        if (f.nicoruMin !== '' && f.nicoruMin !== null && f.nicoruMin !== undefined && Number.isFinite(Number(f.nicoruMin))) {
            conds.push({ field: 'nicoru', op: 'gte', value: String(f.nicoruMin) });
        }
        if (f.scoreMax !== '' && f.scoreMax !== null && f.scoreMax !== undefined && Number.isFinite(Number(f.scoreMax))) {
            conds.push({ field: 'score', op: 'lte', value: String(f.scoreMax) });
        }
        return conds;
    }
    /** 選んだ行から作る条件（同じ文・同じ人ならそれ、ばらばらなら文のどれか） */
    static selectionConds(rows) {
        if (!rows.length) {
            return { mode: 'all', conds: [] };
        }
        const texts = [...new Set(rows.map(r => r.text))], users = [...new Set(rows.map(r => r.userId).filter(Boolean))];
        if (texts.length === 1) {
            return { mode: 'all', conds: [{ field: 'text', op: 'equals', value: texts[0] }] };
        }
        if (users.length === 1 && rows.every(r => r.userId === users[0])) {
            return { mode: 'all', conds: [{ field: 'user', op: 'equals', value: users[0] }] };
        }
        return { mode: 'any', conds: texts.slice(0, 40).map(t => ({ field: 'text', op: 'equals', value: t })) };
    }
    /** 時間ごとのコメント数（隠れる数つき） */
    static histogram(rows, bins = 60, duration) {
        const max = Math.max(1, Number(duration) || 0, ...rows.map(r => r.time));
        const size = max / bins;
        const out = Array.from({ length: bins }, (_, i) => ({ from: i * size, all: 0, hidden: 0 }));
        for (const r of rows) {
            const i = Math.min(bins - 1, Math.max(0, Math.floor(r.time / size)));
            out[i].all++;
            if (!r.visible) {
                out[i].hidden++;
            }
        }
        return { bins: out, size, peak: Math.max(1, ...out.map(b => b.all)) };
    }
    /** コメントの多い人（集計） */
    static topUsers(rows, n = 20) {
        const m = new Map();
        for (const r of rows) {
            if (!r.userId) {
                continue;
            }
            let u = m.get(r.userId);
            if (!u) {
                u = { userId: r.userId, count: 0, hidden: 0, raw: NgPanelModel.isRawUserId(r.userId) };
                m.set(r.userId, u);
            }
            u.count++;
            if (!r.visible) {
                u.hidden++;
            }
        }
        return [...m.values()].sort((a, b) => b.count - a.count).slice(0, n);
    }
    static cellText(r, key) {
        switch (key) {
            case 'time': return NgPanelModel.formatTime(r.time);
            case 'text': return r.text;
            case 'user': return r.userId;
            case 'nicoru': return Number.isFinite(r.nicoru) && r.nicoru !== null ? String(r.nicoru) : '';
            case 'score': return String(Number(r.score) || 0);
            case 'date': return NgPanelModel.formatDate(r.date);
            case 'state': return NgPanelModel.stateLabel(r);
            case 'cmd': return r.cmd;
            case 'kind': return NgPanelModel.kindLabel(r);
            case 'no': return String(r.no);
            case 'premium': return r.premium ? 'はい' : '';
        }
        return '';
    }
    /** 表計算ソフトで開ける CSV（先頭に BOM） */
    static toCsv(rows, cols) {
        const labels = new Map(NgPanelModel.COLUMNS.map(c => [c.key, c.label]));
        const q = (v) => { const t = String(v ?? ''); return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
        const lines = [cols.map(c => q(labels.get(c) || c)).join(',')];
        for (const r of rows) {
            lines.push(cols.map(c => q(NgPanelModel.cellText(r, c))).join(','));
        }
        return '﻿' + lines.join('\r\n') + '\r\n';
    }
    // ---------------------------------------------------------------- 組み立て欄
    static emptyBuilder() {
        return { id: null, name: '', kind: 'hide', mode: 'all', conds: [], exceptOwner: true, hideAuthor: false, protectAppearance: false,
            effects: { opacity: 50, useOpacity: true, size: false, color: false, mask: '', useMask: false, replace: { pattern: '', replacement: '', regex: false }, useReplace: false },
            complex: null, enabled: true, expiresDays: '' };
    }
    static isOwnerUnless(g) {
        return g && g.mode === 'all' && g.nodes?.length === 1 && g.nodes[0].field === 'fork' && g.nodes[0].op === 'equals' && g.nodes[0].value === 'owner' && !g.nodes[0].not;
    }
    /** 保存してあるルールを組み立て欄の形にする。入れ子のまとまりなど、ここで直せない形は complex に残して、そのまま保つ */
    static builderFromRule(rule) {
        const b = NgPanelModel.emptyBuilder();
        b.id = rule.id;
        b.name = rule.name || '';
        b.kind = rule.kind;
        b.enabled = rule.enabled !== false;
        b.hideAuthor = !!rule.hideAuthor;
        b.protectAppearance = !!rule.protectAppearance;
        const flat = rule.when && rule.when.mode !== 'none' && rule.when.nodes.every((n) => !Array.isArray(n.nodes));
        const unlessOk = !rule.unless || NgPanelModel.isOwnerUnless(rule.unless);
        b.exceptOwner = !!rule.unless && NgPanelModel.isOwnerUnless(rule.unless);
        const effects = rule.effects || [];
        const known = effects.every((e) => ['opacity', 'size', 'color', 'mask', 'replace'].includes(e.type)) &&
            new Set(effects.map((e) => e.type)).size === effects.length;
        if (flat && unlessOk) {
            b.mode = rule.when.mode;
            b.conds = rule.when.nodes.map((n) => ({ ...n }));
        }
        else {
            b.complex = { when: rule.when, unless: rule.unless || null };
        }
        if (rule.kind === 'change') {
            if (known) {
                const f = b.effects;
                f.useOpacity = false;
                for (const e of effects) {
                    if (e.type === 'opacity') {
                        f.useOpacity = true;
                        f.opacity = e.percent;
                    }
                    if (e.type === 'size') {
                        f.size = e.to === 'medium';
                    }
                    if (e.type === 'color') {
                        f.color = String(NgRulesV2.color(e.to)) === '#FFFFFF';
                    }
                    if (e.type === 'mask') {
                        f.useMask = true;
                        f.mask = e.text;
                    }
                    if (e.type === 'replace') {
                        f.useReplace = true;
                        f.replace = { pattern: e.pattern, replacement: e.replacement, regex: !!e.regex, flags: e.flags };
                    }
                }
                if ((effects.some((e) => e.type === 'size') && !f.size) || (effects.some((e) => e.type === 'color') && !f.color)) {
                    b.rawEffects = effects;
                }
            }
            else {
                b.rawEffects = effects;
            }
        }
        if (rule.expiresAt) {
            b.expiresAt = rule.expiresAt;
        }
        return b;
    }
    static builderEffects(b) {
        if (b.rawEffects) {
            return b.rawEffects;
        }
        const f = b.effects, out = [];
        if (f.useReplace && f.replace.pattern) {
            out.push({ type: 'replace', pattern: f.replace.pattern, replacement: f.replace.replacement || '', regex: !!f.replace.regex, ...(f.replace.regex ? { flags: f.replace.flags || 'gi' } : {}) });
        }
        if (f.useMask) {
            out.push({ type: 'mask', text: String(f.mask || '') });
        }
        if (f.size) {
            out.push({ type: 'size', to: 'medium' });
        }
        if (f.color) {
            out.push({ type: 'color', to: 'white' });
        }
        if (f.useOpacity) {
            out.push({ type: 'opacity', percent: Math.min(100, Math.max(5, Number(f.opacity) || 50)) });
        }
        return out;
    }
    static ruleFromBuilder(b, now = Date.now()) {
        const conds = b.conds.map((c, i) => {
            const out = { id: `c${i}`, field: c.field, op: c.op, value: String(c.value ?? '') };
            if (c.not) {
                out.not = true;
            }
            if (c.op === 'regex') {
                out.flags = c.flags ?? 'i';
            }
            if (c.field === 'density') {
                out.window = Number(c.window) || 5;
            }
            return out;
        });
        const rule = { id: b.id || NgPresets.newId('rule'), name: String(b.name || '').trim() || '名前のないルール',
            enabled: b.enabled !== false, kind: b.kind,
            when: b.complex ? b.complex.when : { id: 'when', mode: b.mode === 'any' ? 'any' : 'all', nodes: conds } };
        if (b.complex) {
            if (b.complex.unless) {
                rule.unless = b.complex.unless;
            }
        }
        else if (b.exceptOwner) {
            rule.unless = { id: 'unless', mode: 'all', nodes: [{ id: 'u0', field: 'fork', op: 'equals', value: 'owner' }] };
        }
        if (b.kind === 'hide' && b.hideAuthor) {
            rule.hideAuthor = true;
        }
        if (b.kind === 'protect' && b.protectAppearance) {
            rule.protectAppearance = true;
        }
        if (b.kind === 'change') {
            rule.effects = NgPanelModel.builderEffects(b);
        }
        const days = Number(b.expiresDays);
        if (days > 0) {
            rule.expiresAt = now + days * 86400000;
        }
        else if (b.expiresAt && b.expiresDays === '') {
            rule.expiresAt = b.expiresAt;
        }
        return rule;
    }
    /** 試し用に、プリセットのルールの並びへ組み立て中のルールを入れる（直している時は置き換える） */
    static trialRules(rules, trial) {
        const i = rules.findIndex(r => r.id === trial.id);
        if (i >= 0) {
            const out = rules.slice();
            out[i] = trial;
            return out;
        }
        const keep = rules[0]?.id === 'preset:keep-mine' ? 1 : 0;
        return rules.slice(0, keep).concat(trial, rules.slice(keep));
    }
    /** 試しの一覧で、当てはまった所に印を付ける（本文の条件だけ） */
    static highlight(text, conds, lists) {
        const e = NgPanelModel.escape;
        const ranges = [];
        for (const c of conds || []) {
            if (c.field !== 'text' || c.not || !c.value) {
                continue;
            }
            try {
                let re = null;
                if (c.op === 'regex') {
                    const byName = new Map(lists.map(l => [l.name, l]));
                    re = new RegExp(String(c.value).replace(/\{([^{}\d,][^{}]*)\}/g, (_, name) => `(?:${NgRulesV2.listSource(byName.get(name))})`), (c.flags ?? 'i').replace('g', '') + 'g');
                }
                else if (c.op === 'list') {
                    re = new RegExp(NgRulesV2.listSource(lists.find(l => l.name === c.value)), 'gi');
                }
                else if (['contains', 'equals', 'starts', 'ends'].includes(c.op)) {
                    re = new RegExp(NgRulesV2.escape(String(c.value)), 'g');
                }
                if (!re || text.length > NgRulesV2.MAX_REGEX_INPUT) {
                    continue;
                }
                let m, guard = 0;
                while ((m = re.exec(text)) && guard++ < 50) {
                    if (!m[0].length) {
                        re.lastIndex++;
                        continue;
                    }
                    ranges.push([m.index, m.index + m[0].length]);
                }
            }
            catch (_) { /* 書きかけの正規表現は印を付けない */ }
        }
        if (!ranges.length) {
            return e(text);
        }
        ranges.sort((a, b) => a[0] - b[0]);
        let out = '', pos = 0;
        for (const [a, b] of ranges) {
            if (b <= pos) {
                continue;
            }
            const from = Math.max(a, pos);
            out += e(text.slice(pos, from)) + '<mark>' + e(text.slice(from, b)) + '</mark>';
            pos = b;
        }
        return out + e(text.slice(pos));
    }
}
/** NGモードの画面。右下の NG ボタンで開く大きな浮いた窓。主役はコメントの表、右の欄に複合NG（全画面の時は全画面の中に出す） */
class NgPanel {
    static get ROW_H() { return 22; }
    static get PREFS_KEY() { return 'ZenzaWatchNgPanelPrefs'; }
    constructor(host) {
        this.host = host;
        const prefs = NgPanel.loadPrefs();
        const cols = Array.isArray(prefs.cols) ? prefs.cols.filter((k) => NgPanelModel.COLUMNS.some(c => c.key === k)) : [];
        this.state = {
            sideTab: ['build', 'rules', 'lists', 'stats'].includes(prefs.sideTab) ? prefs.sideTab : 'rules', sideOpen: prefs.sideOpen !== false,
            filter: { mode: 'all', query: '', rawOnly: false, nicoruMin: '', scoreMax: '', kind: '', user: '' },
            follow: false, sort: Array.isArray(prefs.sort) && prefs.sort.length ? prefs.sort : [{ key: 'time', dir: 1 }],
            cols: cols.includes('text') ? cols : NgPanelModel.DEFAULT_COLUMNS.slice(), widths: prefs.widths && typeof prefs.widths === 'object' ? prefs.widths : {},
            // Task1169: 初めの大きさを広げた。Task1174: 下端をほかのパネルとそろえたので、前の版で覚えた大きさは使わない
            geometry: prefs.geometryVersion === 3 ? prefs.geometry || null : null, selected: new Set(), anchor: null, scrollTop: 0,
            builder: null, editPresetId: null, message: '', menu: null, openList: null
        };
        this.base = null;
        this.trial = null;
        this.view = [];
        this._dirty = true;
        this._timer = null;
        this._trialTimer = null;
        this._followTimer = null;
        this._paintQueued = false;
        this._confirm = null;
        this._drag = null;
        this._pos = null;
        this._resizeObserver = null;
        const doc = document;
        NgPanel.ensureStyle(doc);
        // Task1163: ZenzaWatch の画面を開いている間は、body の子のうち zen-family の印が無いものは
        // 「pointer-events: none」になる（ページ側を触れなくする仕組み）。印が無いとパネルの中が押せなかった。
        const frame = this.frame = this.container = doc.createElement('div');
        frame.className = 'zenzaNgPanelWindow zen-family';
        frame.setAttribute('role', 'dialog');
        frame.setAttribute('aria-label', 'NGモード');
        frame.innerHTML = '<div class="ngw-title"><span class="ngw-handle" title="ここをつかんで動かせます">NGモード：コメントの表</span>' +
            '<button type="button" class="ngw-max" title="画面いっぱいにする（タイトルをダブルクリックでも）">□</button>' +
            '<button type="button" class="ngw-close" title="閉じる（Esc）">×</button></div>';
        const root = this.root = doc.createElement('div');
        root.className = 'zenzaNgPanel';
        frame.appendChild(root);
        root.addEventListener('click', e => this._onClick(e));
        root.addEventListener('change', e => this._onChange(e));
        root.addEventListener('input', e => this._onInput(e));
        root.addEventListener('contextmenu', e => this._onContextMenu(e));
        root.addEventListener('pointerdown', e => this._onPointerDown(e));
        root.addEventListener('scroll', e => {
            const t = e.target;
            if (!t.classList?.contains('ngt-body')) {
                return;
            }
            this._closeMenu();
            // 横に送った時は見出しも一緒に送る
            const head = this.root.querySelector('.ngt-head');
            if (head) {
                head.style.transform = `translateX(${-t.scrollLeft}px)`;
            }
            this._queuePaint();
        }, true);
        frame.querySelector('.ngw-close').addEventListener('click', () => this.close());
        frame.querySelector('.ngw-max').addEventListener('click', () => this.toggleMaximize());
        frame.querySelector('.ngw-handle').addEventListener('dblclick', () => this.toggleMaximize());
        // 全画面の時はプレイヤーの中に置くので、操作がプレイヤー（再生・一時停止・ショートカット）へ伝わらないようにする
        for (const name of ['click', 'dblclick', 'mousedown', 'mouseup', 'wheel', 'contextmenu', 'keyup', 'keypress']) {
            frame.addEventListener(name, e => e.stopPropagation());
        }
        frame.addEventListener('keydown', e => {
            e.stopPropagation();
            if (e.key === 'Escape') {
                e.preventDefault();
                if (this.state.menu) {
                    this._closeMenu();
                }
                else {
                    this.close();
                }
            }
        });
        const handle = frame.querySelector('.ngw-handle');
        handle.addEventListener('pointerdown', e => this._dragStart(e));
        this._onFullscreen = () => { if (this.isOpen) {
            this._attach();
        } };
        doc.addEventListener('fullscreenchange', this._onFullscreen);
        if (typeof ResizeObserver === 'function') {
            this._resizeObserver = new ResizeObserver(() => {
                if (!this.isOpen) {
                    return;
                }
                this._rememberGeometry();
                this._queuePaint();
            });
            this._resizeObserver.observe(frame);
        }
    }
    static loadPrefs() {
        try {
            return JSON.parse(window.localStorage.getItem(NgPanel.PREFS_KEY) || '{}') || {};
        }
        catch (_) {
            return {};
        }
    }
    _savePrefs() {
        const st = this.state;
        try {
            window.localStorage.setItem(NgPanel.PREFS_KEY, JSON.stringify({ cols: st.cols, widths: st.widths, sort: st.sort,
                sideOpen: st.sideOpen, sideTab: st.sideTab, geometry: st.geometry, geometryVersion: 3 }));
        }
        catch (_) { /* 保存できない環境では覚えない */ }
    }
    get isOpen() { return !!this.frame.isConnected && this.frame.classList.contains('is-open'); }
    get isVisible() { return this.isOpen; }
    _attach() {
        const doc = this.frame.ownerDocument;
        const parent = doc.fullscreenElement || doc.body;
        if (this.frame.parentNode !== parent) {
            parent.appendChild(this.frame);
        }
        this._clampPosition();
    }
    /** Task1169: 初めは画面のほぼ全体（左右16px・上下は9割）。動かした位置と大きさは覚えておく */
    _applyGeometry() {
        const g = this.state.geometry, W = window.innerWidth, H = window.innerHeight;
        if (this.frame.classList.contains('is-maximized')) {
            Object.assign(this.frame.style, { width: (W - 16) + 'px', height: (H - 16) + 'px', right: 'auto', bottom: 'auto' });
            this._pos = { left: 8, top: 8 };
            this._clampPosition();
            return;
        }
        const width = Math.min(Math.max(360, Number(g?.width) || Math.min(1800, W - 32)), W - 16);
        // Task1174: 初めの位置は、下端をほかのパネル（コメント増量・画面フィルター・通知履歴）と同じ高さにそろえる
        const bottom = NgPanel.sharedBottom(H);
        const height = Math.min(Math.max(240, Number(g?.height) || H - bottom - 16), H - 16);
        Object.assign(this.frame.style, { width: width + 'px', height: height + 'px', right: 'auto', bottom: 'auto' });
        this._pos = { left: Number.isFinite(g?.left) ? g.left : (W - width) / 2, top: Number.isFinite(g?.top) ? g.top : Math.max(8, H - bottom - height) };
        this._clampPosition();
    }
    /**
     * Task1174: ほかのパネルの下端（画面の下からの距離）。Task1002 で決めた式と同じ：
     * コメント増量ボタン（.commentHistorySwitch）の上端の10px下。無ければ50px。16px〜（高さ−120px）の間。
     */
    static sharedBottom(H) {
        const r = document.querySelector('.commentHistorySwitch')?.getBoundingClientRect();
        return r && r.width > 0 && r.height > 0 ? Math.max(16, Math.min(H - 120, H - r.top + 10)) : 50;
    }
    /** Task1169: 画面いっぱい ⇔ 元の大きさ */
    toggleMaximize() {
        const on = !this.frame.classList.contains('is-maximized');
        this.frame.classList.toggle('is-maximized', on);
        const b = this.frame.querySelector('.ngw-max');
        if (b) {
            b.textContent = on ? '❐' : '□';
            b.setAttribute('title', on ? '元の大きさに戻す' : '画面いっぱいにする（タイトルをダブルクリックでも）');
        }
        this._applyGeometry();
        this._queuePaint();
    }
    _rememberGeometry() {
        if (this.frame.classList.contains('is-maximized')) {
            return;
        } // 画面いっぱいの時の大きさは覚えない
        const r = this.frame.getBoundingClientRect();
        if (!r.width || !r.height) {
            return;
        }
        this.state.geometry = { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
        if (this._timer) {
            clearTimeout(this._timer);
        }
        this._timer = window.setTimeout(() => { this._timer = null; this._savePrefs(); }, 400);
    }
    open() {
        this._attach();
        this.frame.classList.add('is-open');
        this._applyGeometry();
        this.render();
        // Task1174: 開いた直後は操作バーが動いている途中のことがあるので、まだ動かしていなければ少し後に下端を合わせ直す
        if (!this.state.geometry) {
            window.setTimeout(() => {
                if (this.isOpen && !this.state.geometry && !this._drag) {
                    this._applyGeometry();
                }
            }, 350);
        }
    }
    close() {
        this._closeMenu();
        this.frame.classList.remove('is-open');
        this._syncFollowTimer();
    }
    toggle() { this.isOpen ? this.close() : this.open(); }
    _dragStart(e) {
        if (e.button !== 0) {
            return;
        }
        e.preventDefault();
        const rect = this.frame.getBoundingClientRect();
        this._drag = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
        const move = (ev) => {
            if (!this._drag) {
                return;
            }
            this._pos = { left: ev.clientX - this._drag.dx, top: ev.clientY - this._drag.dy };
            this._clampPosition();
        };
        const up = () => {
            this._drag = null;
            this._rememberGeometry();
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
    }
    /** 動かした位置が画面の外へ出ないように */
    _clampPosition() {
        if (!this._pos) {
            return;
        }
        const w = this.frame.offsetWidth || 440;
        const left = Math.min(Math.max(0, this._pos.left), Math.max(0, window.innerWidth - Math.min(w, 120)));
        const top = Math.min(Math.max(0, this._pos.top), Math.max(0, window.innerHeight - 40));
        this._pos = { left, top };
        Object.assign(this.frame.style, { left: left + 'px', top: top + 'px', right: 'auto', bottom: 'auto' });
    }
    get controller() { return this.host.controller; }
    get store() { return this.controller.store; }
    /** 本体から：コメント・設定・プリセットが変わった時。開いていない間は印だけ付けて、開いた時に計算する */
    refresh() {
        this._dirty = true;
        if (!this.isVisible) {
            return;
        }
        if (this._timer) {
            clearTimeout(this._timer);
        }
        this._timer = window.setTimeout(() => { this._timer = null; this.render(); }, 200);
    }
    destroy() {
        this.frame.ownerDocument.removeEventListener('fullscreenchange', this._onFullscreen);
        this._resizeObserver?.disconnect();
        this.frame.remove();
        if (this._followTimer) {
            clearInterval(this._followTimer);
        }
    }
    // ---------------------------------------------------------------- 計算
    _compute() {
        const ctx = this.host.context();
        const eff = NgPanelModel.effectiveRules(this.controller, this.host.v1Rules(), ctx);
        const a = NgPanelModel.analyze(ctx, eff.rules, eff.lists);
        this.base = { ...a, ctx, eff, userCounts: NgPanelModel.userCounts(a.rows) };
        this._dirty = false;
        this._computeTrial();
    }
    _computeTrial() {
        const b = this.state.builder;
        if (!b || !this.base) {
            this.trial = null;
            return;
        }
        const rule = NgPanelModel.ruleFromBuilder(b);
        const error = NgRulesV2.ruleError(rule, this.base.eff.lists);
        if (error || this.base.eff.off) {
            this.trial = { error: error || 'NGが切れているので、試せません', rule };
            return;
        }
        const rules = NgPanelModel.trialRules(this.base.eff.rules, rule);
        const a = NgPanelModel.analyze(this.base.ctx, rules, this.base.eff.lists);
        this.trial = { ...a, rule, diff: NgPanelModel.diff(this.base.rows, a.rows), hitCount: a.hits.get(rule.id) || 0 };
    }
    get rows() { return (this.trial && !this.trial.error ? this.trial.rows : this.base?.rows) || []; }
    /** 絞り込みと並べ替えをした、表に出す行 */
    _buildView() {
        const st = this.state;
        const counts = this.base?.userCounts;
        this.view = NgPanelModel.sortRows(NgPanelModel.filterTable(this.rows, st.filter), st.sort, counts);
    }
    // ---------------------------------------------------------------- 表示
    render() {
        if (this._dirty || !this.base) {
            this._compute();
        }
        const e = NgPanelModel.escape, st = this.state, c = this.controller;
        const preset = c.effectivePreset;
        const off = this.base.eff.off;
        const counts = NgPanelModel.counts(this.base.rows);
        const m = c.menuState ? c.menuState(null) : { enabled: true, temporaryOff: false, sharedNgLevel: 'MID', sharedFromPreset: false, presets: [], effectivePresetId: preset.id };
        const levels = NgPresets.SHARED_LEVELS.map(l => `<option value="${l}"${l === m.sharedNgLevel ? ' selected' : ''}>${NgPresets.SHARED_LABELS[l]}</option>`).join('');
        const body = this.root.querySelector('.ngt-body');
        if (body) {
            st.scrollTop = body.scrollTop;
        }
        this.root.innerHTML = `
      <div class="ngp-quick">
        <button type="button" class="ngp-toggle${m.enabled ? ' is-on' : ''}" data-action="qEnable" title="NGを使うかどうか（いつもの設定）">NG：${m.enabled ? 'オン' : 'オフ'}</button>
        <button type="button" class="ngp-toggle${m.temporaryOff ? ' is-warn' : ''}" data-action="qTemp" title="NGボタンの右クリックでも切り替えられます。動画を開き直すと戻ります。">${m.temporaryOff ? '一時的に切っています' : '一時的に全部切る'}</button>
        <label title="${e(preset.note || '')}">プリセット <select data-action="qPreset">${m.presets.map((p) => `<option value="${e(p.id)}"${p.id === m.effectivePresetId ? ' selected' : ''}>${e(p.name)}</option>`).join('')}</select></label>
        <label title="${m.sharedFromPreset ? 'プリセットで指定している強さです' : 'いつもの設定の強さです'}">NG共有 <select data-action="qShared">${levels}</select></label>
        ${c.autoPresetId && c.autoTag ? `<span class="ngp-note">タグ「${e(c.autoTag)}」で自動で切り替えました</span>` : ''}
        <span class="ngp-headCount">隠れる ${counts.hidden}／${counts.all}</span>
        <button type="button" class="ngp-btn" data-action="undo" ${c.historyCount ? '' : 'disabled'} title="直前の保存の前に戻します（${c.historyCount}回分）">元に戻す</button>
        <button type="button" class="ngp-btn" data-action="colMenu" title="表に出す列を選ぶ">列</button>
        <button type="button" class="ngp-btn" data-action="csv" title="今の絞り込みと並びのまま、表計算ソフトで開けるファイル（CSV）に保存">CSV</button>
        <button type="button" class="ngp-btn${st.sideOpen ? ' is-active' : ''}" data-action="side" title="複合NG（ルール・ことば集・集計）の欄を出す／しまう">複合NG</button>
      </div>
      ${off ? `<p class="ngp-banner">${c.temporaryOff ? 'NGを一時的に全部切っています（右下のNGボタンの右クリックでも戻せます）' : 'NGがオフです。表の「状態」は「NGの一覧」だけの判定です'}</p>` : ''}
      ${this.base.errors.length ? `<p class="ngp-banner is-error">使えないルールがあります：${this.base.errors.map((x) => e(x.message)).join('、')}</p>` : ''}
      ${st.message ? `<p class="ngp-message">${e(st.message)}</p>` : ''}
      ${this._renderFilters()}
      <div class="ngp-main${st.sideOpen ? ' has-side' : ''}">
        <div class="ngp-left">
          <div class="ngp-hist" title="時間ごとのコメントの数（赤は隠れる数）。押すとその時間へ"></div>
          <div class="ngt"><div class="ngt-head"></div><div class="ngt-body" tabindex="0"><div class="ngt-inner"></div></div></div>
          <div class="ngp-foot"></div>
        </div>
        ${st.sideOpen ? `<div class="ngp-side">${this._renderSide()}</div>` : ''}
      </div>
      <div class="ngp-menu" hidden></div>`;
        this._refreshTable(true);
        this._syncFollowTimer();
    }
    _renderFilters() {
        const e = NgPanelModel.escape, f = this.state.filter, c = NgPanelModel.counts(this.rows);
        const modes = [['all', '全部', c.all], ['hidden', '隠れる', c.hidden], ['shown', '出る', c.shown], ['protected', '守る', c.protected], ['changed', '変わる', c.changed]];
        const kinds = [['', '種類：全部'], ['normal', '通常'], ['owner', '投稿者'], ['easy', 'かんたん']];
        return `<div class="ngp-filters">
      <select data-action="fMode" title="状態で絞り込む">${modes.map(([id, label, n]) => `<option value="${id}"${f.mode === id ? ' selected' : ''}>${label}（${n}）</option>`).join('')}</select>
      <select data-action="fKind">${kinds.map(([id, label]) => `<option value="${id}"${f.kind === id ? ' selected' : ''}>${label}</option>`).join('')}</select>
      <label title="184 を付けずに書いた人（数字のユーザーIDが分かる人）だけ"><input type="checkbox" data-action="fRaw"${f.rawOnly ? ' checked' : ''}>生IDだけ</label>
      <label>ニコる<input type="number" min="0" class="ngp-num" data-action="fNicoru" value="${e(f.nicoruMin)}" placeholder="0">以上</label>
      <label title="NGスコア（共有NGに使う数。マイナスほどNGされている）">スコア<input type="number" class="ngp-num" data-action="fScore" value="${e(f.scoreMax)}" placeholder="0">以下</label>
      ${f.user ? `<span class="ngp-chip is-on">この人だけ：${e(NgPanelModel.short(f.user, 14))}<button type="button" class="ngp-x" data-action="fUserClear" title="絞り込みをやめる">×</button></span>` : ''}
      <input type="search" class="ngp-query" data-action="query" placeholder="文・ユーザー・コマンドで絞り込む（/正規表現/ も可）" value="${e(f.query)}">
      <label title="今流れているコメントの行に色を付け、表を自動で送ります（時間の順に並べている時）"><input type="checkbox" data-action="follow"${this.state.follow ? ' checked' : ''}>今の時間に追従</label>
      <button type="button" class="ngp-btn" data-action="filterToRule" title="今の絞り込み（文字・生ID・ニコる・スコア・種類・この人）を条件にして、ルールの組み立て欄を開きます">この絞り込みをNGルールにする</button>
    </div>`;
    }
    /** 列が入りきらない時は横に送れるよう、表の最小の幅を出す */
    _minWidth() {
        const st = this.state, defs = new Map(NgPanelModel.COLUMNS.map(c => [c.key, c]));
        return st.cols.reduce((n, k) => n + (Number(st.widths[k]) > 0 ? Number(st.widths[k]) : k === 'text' ? 160 : defs.get(k)?.w || 80), 0);
    }
    _gridTemplate() {
        const st = this.state, defs = new Map(NgPanelModel.COLUMNS.map(c => [c.key, c]));
        return st.cols.map((k) => {
            const w = Number(st.widths[k]);
            if (k === 'text') {
                return w > 0 ? `${w}px` : 'minmax(160px, 1fr)';
            }
            return `${w > 0 ? w : defs.get(k)?.w || 80}px`;
        }).join(' ');
    }
    /** 表（見出し・行・棒・足元）を描き直す。行は見えている所だけ描く */
    _refreshTable(restoreScroll = false) {
        const table = this.root.querySelector('.ngt');
        if (!table) {
            return;
        }
        this._buildView();
        const e = NgPanelModel.escape, st = this.state;
        table.style.setProperty('--ngt-cols', this._gridTemplate());
        table.style.setProperty('--ngt-minw', `${this._minWidth()}px`);
        const defs = new Map(NgPanelModel.COLUMNS.map(c => [c.key, c]));
        table.querySelector('.ngt-head').innerHTML = st.cols.map((k) => {
            const d = defs.get(k), i = st.sort.findIndex((s) => s.key === k);
            const mark = i < 0 ? '' : `${st.sort[i].dir > 0 ? '▲' : '▼'}${st.sort.length > 1 ? i + 1 : ''}`;
            return `<div class="ngt-th${d.num ? ' is-num' : ''}" data-action="sort" data-col="${k}" title="${e(d.title || '押すと並べ替え（Shiftを押しながらで、2つ目の並べ替え）')}">${e(d.label)}<span class="ngt-mark">${mark}</span><span class="ngt-rs" data-col="${k}" title="ドラッグで幅を変える"></span></div>`;
        }).join('');
        const body = table.querySelector('.ngt-body');
        if (restoreScroll) {
            body.scrollTop = st.scrollTop;
        }
        this._paintRows();
        this._paintHistogram();
        const foot = this.root.querySelector('.ngp-foot');
        if (foot) {
            foot.innerHTML = !this.base.rows.length ? 'コメントがまだ読み込まれていません。' :
                `${this.rows.length}件中 ${this.view.length}件を表示${st.selected.size ? `／${st.selected.size}件を選択中（右クリックでルールにできます）` : '　行を右クリックすると、この文・この人などのルールを作れます'}`;
        }
    }
    _queuePaint() {
        if (this._paintQueued) {
            return;
        }
        this._paintQueued = true;
        window.requestAnimationFrame(() => { this._paintQueued = false; this._paintRows(); });
    }
    _paintRows() {
        const body = this.root.querySelector('.ngt-body');
        const inner = this.root.querySelector('.ngt-inner');
        if (!body || !inner || !this.base) {
            return;
        }
        const e = NgPanelModel.escape, st = this.state, H = NgPanel.ROW_H, view = this.view;
        inner.style.height = `${view.length * H}px`;
        const first = Math.max(0, Math.floor(body.scrollTop / H) - 8);
        const last = Math.min(view.length, first + Math.ceil((body.clientHeight || 400) / H) + 16);
        const trial = this.trial && !this.trial.error ? this.trial : null;
        const now = st.follow ? (this.host.currentTime?.() || 0) : null;
        const counts = this.base.userCounts;
        const html = [];
        for (let i = first; i < last; i++) {
            const r = view[i];
            const cls = [`ngt-row is-${r.status}`, st.selected.has(r.index) ? 'is-selected' : '', trial?.diff.hideIndexes.has(r.index) ? 'is-trialHide' : '',
                trial?.diff.showIndexes.has(r.index) ? 'is-trialShow' : '', now !== null && Math.abs(r.time - now) <= 1.5 ? 'is-now' : ''].filter(Boolean).join(' ');
            const cells = st.cols.map((k) => {
                if (k === 'time') {
                    return `<div class="ngt-td is-num"><span class="ngt-time" data-action="seek" title="この時間へ">${NgPanelModel.formatTime(r.time)}</span></div>`;
                }
                if (k === 'user') {
                    const n = counts.get(r.userId) || 0, cnt = n > 1 ? `<span class="ngt-cnt">（${n}）</span>` : '';
                    if (!r.userId) {
                        return '<div class="ngt-td"></div>';
                    }
                    const url = NgPanelModel.userPageUrl(r.userId);
                    return url ? `<div class="ngt-td"><a class="ngt-user is-raw" href="${url}" target="_blank" rel="noopener" title="ユーザーページを新しいタブで開く">${e(r.userId)}</a>${cnt}</div>` :
                        `<div class="ngt-td"><span class="ngt-user" data-action="userFilter" title="${e(r.userId)}（押すとこの人だけに絞り込む）">匿名 ${e(NgPanelModel.short(r.userId.replace(/^nvc:/, ''), 6))}</span>${cnt}</div>`;
                }
                if (k === 'text') {
                    const text = r.status === 'changed' && r.shown !== r.text ? `${e(NgPanelModel.oneLine(r.text))}<span class="ngp-arrow"> → ${e(NgPanelModel.oneLine(r.shown))}</span>` : e(NgPanelModel.oneLine(r.text));
                    return `<div class="ngt-td ngt-text" title="${e(r.text)}">${text}</div>`;
                }
                const d = NgPanelModel.cellText(r, k);
                return `<div class="ngt-td${['nicoru', 'score', 'no'].includes(k) ? ' is-num' : ''}${k === 'state' ? ' ngt-state' : ''}" title="${e(d)}">${e(d)}</div>`;
            }).join('');
            html.push(`<div class="${cls}" data-index="${r.index}" style="top:${i * H}px">${cells}</div>`);
        }
        inner.innerHTML = html.join('') || (this.base.rows.length ? '<div class="ngp-empty" style="padding:8px">当てはまるコメントはありません</div>' : '');
    }
    _paintHistogram() {
        const box = this.root.querySelector('.ngp-hist');
        if (!box || !this.base) {
            return;
        }
        const h = NgPanelModel.histogram(this.rows, 80, this.base.ctx?.duration);
        box.innerHTML = h.bins.map(b => `<span data-action="histSeek" data-time="${b.from.toFixed(1)}" title="${NgPanelModel.formatTime(b.from)}〜 ${b.all}件（隠れる ${b.hidden}）"><i style="height:${Math.round(b.all / h.peak * 100)}%"><b style="height:${b.all ? Math.round(b.hidden / b.all * 100) : 0}%"></b></i></span>`).join('');
    }
    _renderSide() {
        const st = this.state;
        const tabs = [['build', st.builder ? (st.builder.id ? 'ルールを直す' : 'ルールを作る') : '作る・試す'], ['rules', 'ルール'], ['lists', 'ことば集'], ['stats', '集計']]
            .map(([id, label]) => `<button type="button" class="ngp-tab${st.sideTab === id ? ' is-active' : ''}" data-action="sideTab" data-param="${id}">${label}</button>`).join('');
        let body = '';
        switch (st.sideTab) {
            case 'rules':
                body = this._renderRules();
                break;
            case 'lists':
                body = this._renderLists();
                break;
            case 'stats':
                body = this._renderStats();
                break;
            default: body = st.builder ? this._renderBuilder() :
                `<p class="ngp-note">表の行を右クリックすると「この文」「この人」「この時間帯」などからルールを作れます。上の「この絞り込みをNGルールにする」でも作れます。作っている間は、表にその結果（赤＝新しく隠れる、青＝新しく出る）が出ます。</p>
          <p><button type="button" class="ngp-btn" data-action="newRule">新しいルール</button></p>`;
        }
        return `<div class="ngp-tabs">${tabs}</div><div class="ngp-sideBody">${body}</div>`;
    }
    _refreshSide() {
        const side = this.root.querySelector('.ngp-side');
        if (side) {
            side.innerHTML = this._renderSide();
        }
    }
    _syncFollowTimer() {
        const want = this.state.follow && this.isOpen;
        if (want && !this._followTimer) {
            this._followTimer = window.setInterval(() => this._follow(), 500);
        }
        else if (!want && this._followTimer) {
            clearInterval(this._followTimer);
            this._followTimer = null;
        }
    }
    /** 今の時間の行へ表を送る（時間の順に並べている時だけ送る。ほかの並びでは色だけ付ける） */
    _follow() {
        if (!this.isVisible || !this.state.follow) {
            return;
        }
        const body = this.root.querySelector('.ngt-body');
        const s0 = this.state.sort[0];
        if (body && s0?.key === 'time' && !this.state.menu && !body.matches(':hover')) {
            const now = this.host.currentTime?.() || 0;
            let lo = 0, hi = this.view.length;
            while (lo < hi) {
                const mid = (lo + hi) >> 1;
                if ((s0.dir > 0 ? this.view[mid].time < now - 1 : this.view[mid].time > now + 1)) {
                    lo = mid + 1;
                }
                else {
                    hi = mid;
                }
            }
            body.scrollTop = Math.max(0, lo * NgPanel.ROW_H - body.clientHeight / 3);
        }
        this._paintRows();
    }
    _fieldOptions(selected) {
        const groups = [
            ['コメント', ['text', 'cmd', 'user', 'fork', 'color', 'size', 'position', 'font', 'length', 'lines', 'repeat', 'nicoru', 'score', 'anonymous', 'ca', 'decorated', 'mine', 'premium', 'nicoruKnown', 'postedDays']],
            ['時間', ['time', 'timeFromEnd', 'videoDay']],
            ['動画全体', ['sameText', 'userComments', 'density']],
            ['動画の条件', ['videoTag', 'videoChannel', 'videoGenre', 'videoTitle']]
        ];
        const L = NgPanelModel.FIELD_LABELS;
        return groups.map(([label, fields]) => `<optgroup label="${label}">${fields.map(f => `<option value="${f}"${f === selected ? ' selected' : ''}>${L[f]}</option>`).join('')}</optgroup>`).join('');
    }
    _opOptions(field, selected) {
        const type = NgPanelModel.fieldType(field);
        const ops = type === 'number' ? NgRulesV2.NUMBER_OPS : type === 'bool' ? ['equals'] : NgRulesV2.TEXT_OPS;
        const label = (op) => type === 'number' && op === 'equals' ? 'ちょうど' : type === 'bool' ? '' : (NgPanelModel.OP_LABELS[op] || op);
        return ops.map(op => `<option value="${op}"${op === selected ? ' selected' : ''}>${label(op)}</option>`).join('');
    }
    _valueInput(c, i) {
        const e = NgPanelModel.escape, type = NgPanelModel.fieldType(c.field);
        if (type === 'bool') {
            return `<select data-action="cond" data-key="value" data-param="${i}"><option value="true"${c.value === 'true' ? ' selected' : ''}>はい</option><option value="false"${c.value === 'false' ? ' selected' : ''}>いいえ</option></select>`;
        }
        if (c.field === 'fork') {
            return `<select data-action="cond" data-key="value" data-param="${i}">${Object.entries(NgPanelModel.FORK_LABELS).map(([k, v]) => `<option value="${k}"${c.value === k ? ' selected' : ''}>${v}</option>`).join('')}</select>`;
        }
        if (c.op === 'list') {
            return `<select data-action="cond" data-key="value" data-param="${i}"><option value=""></option>${this.store.lists.map((l) => `<option value="${e(l.name)}"${c.value === l.name ? ' selected' : ''}>${e(l.name)}</option>`).join('')}</select>`;
        }
        const extra = c.op === 'regex' ? `<input class="ngp-flags" data-action="cond" data-key="flags" data-param="${i}" value="${e(c.flags ?? 'i')}" title="フラグ（i：大文字小文字を区別しない・u・s・m）" size="3">` :
            c.field === 'density' ? `<input class="ngp-flags" type="number" min="1" max="60" data-action="cond" data-key="window" data-param="${i}" value="${e(c.window ?? 5)}" title="前後の秒数">秒に` : '';
        return `${extra}<input class="ngp-value" ${type === 'number' ? 'type="number" step="any"' : ''} data-action="cond" data-key="value" data-param="${i}" value="${e(c.value ?? '')}" placeholder="${c.op === 'regex' ? '正規表現（{ことば集の名前} も使えます）' : ''}">`;
    }
    _renderBuilder() {
        const e = NgPanelModel.escape, b = this.state.builder;
        const kinds = ['hide', 'protect', 'change'].map(k => `<label><input type="radio" name="ngp-kind" data-action="b" data-key="kind" value="${k}"${b.kind === k ? ' checked' : ''}>${NgPanelModel.KIND_LABELS[k]}</label>`).join('');
        const conds = b.complex ? `<p class="ngp-note">この画面では直せない形の条件です（入れ子のまとまりなど）。条件はそのまま保ちます：<br>${e(NgPanelModel.describeGroup(b.complex.when))}${b.complex.unless ? `、ただし ${e(NgPanelModel.describeGroup(b.complex.unless))} は除く` : ''}</p>` :
            `${b.conds.map((c, i) => `<div class="ngp-cond">
          <select data-action="cond" data-key="field" data-param="${i}">${this._fieldOptions(c.field)}</select>
          ${NgPanelModel.fieldType(c.field) === 'bool' ? '' : `<select data-action="cond" data-key="op" data-param="${i}">${this._opOptions(c.field, c.op)}</select>`}
          ${this._valueInput(c, i)}
          <label title="当てはまらないものを選ぶ"><input type="checkbox" data-action="cond" data-key="not" data-param="${i}"${c.not ? ' checked' : ''}>逆</label>
          <button type="button" class="ngp-x" data-action="removeCond" data-param="${i}" title="この条件を消す">×</button>
        </div>`).join('') || '<p class="ngp-note">条件がありません。下のボタンか、一覧のコメントを押して候補から足してください。</p>'}
        <div class="ngp-condTools">
          <button type="button" class="ngp-btn" data-action="addCond">条件を足す</button>
          <select data-action="snippet"><option value="">よく使う形（正規表現）…</option>${NgPanelModel.REGEX_SNIPPETS.map((s, i) => `<option value="${i}">${e(s.label)}</option>`).join('')}</select>
          <label><input type="checkbox" data-action="b" data-key="exceptOwner"${b.exceptOwner ? ' checked' : ''}>投稿者のコメントは除く</label>
        </div>`;
        const f = b.effects;
        const options = b.kind === 'hide' ? `<label><input type="checkbox" data-action="b" data-key="hideAuthor"${b.hideAuthor ? ' checked' : ''}>当てはまった人のコメントを全部隠す</label>` :
            b.kind === 'protect' ? `<label><input type="checkbox" data-action="b" data-key="protectAppearance"${b.protectAppearance ? ' checked' : ''}>見た目の変更からも守る</label>` :
                b.rawEffects ? `<p class="ngp-note">効果：${e(b.rawEffects.map(NgPanelModel.describeEffect).join('・'))}（この画面では直せない形なので、そのまま保ちます）</p>` :
                    `<div class="ngp-effects">
            <label><input type="checkbox" data-action="eff" data-key="useOpacity"${f.useOpacity ? ' checked' : ''}>薄くする</label><input type="number" min="5" max="100" data-action="eff" data-key="opacity" value="${e(f.opacity)}" size="3">%
            <label><input type="checkbox" data-action="eff" data-key="size"${f.size ? ' checked' : ''}>普通の大きさに</label>
            <label><input type="checkbox" data-action="eff" data-key="color"${f.color ? ' checked' : ''}>白に</label><br>
            <label><input type="checkbox" data-action="eff" data-key="useMask"${f.useMask ? ' checked' : ''}>伏せる：</label><input data-action="eff" data-key="mask" value="${e(f.mask)}" placeholder="（伏せ字）" size="8">
            <br><label><input type="checkbox" data-action="eff" data-key="useReplace"${f.useReplace ? ' checked' : ''}>置き換え：</label><input data-action="eff" data-key="replace.pattern" value="${e(f.replace.pattern)}" placeholder="この文字を" size="8">→<input data-action="eff" data-key="replace.replacement" value="${e(f.replace.replacement)}" placeholder="この文字に（$1 も可）" size="8"><label><input type="checkbox" data-action="eff" data-key="replace.regex"${f.replace.regex ? ' checked' : ''}>正規表現</label>
          </div>`;
        return `<div class="ngp-builder">
      <div class="ngp-builderHead"><b>${b.id ? 'ルールを直す' : '新しいルール'}</b><span class="ngp-note">保存するまでは試しです。一覧に結果が出ます。</span></div>
      <div class="ngp-row2"><input class="ngp-name" data-action="b" data-key="name" value="${e(b.name)}" placeholder="ルールの名前"> ${kinds}</div>
      ${b.complex ? '' : `<div class="ngp-row2">条件：<select data-action="b" data-key="mode"><option value="all"${b.mode !== 'any' ? ' selected' : ''}>すべてに当てはまる</option><option value="any"${b.mode === 'any' ? ' selected' : ''}>どれかに当てはまる</option></select></div>`}
      ${conds}
      <div class="ngp-row2">${options}</div>
      <div class="ngp-row2"><label>期限：<input type="number" min="0" max="3650" data-action="b" data-key="expiresDays" value="${e(b.expiresDays)}" size="3" placeholder="なし">日で切る</label>${b.expiresAt ? `<span class="ngp-note">（今の期限：${new Date(b.expiresAt).toLocaleDateString()}）</span>` : ''}</div>
      <div class="ngp-trialResult">${this._renderTrialResult()}</div>
      <div class="ngp-row2 ngp-actions">
        <button type="button" class="ngp-btn is-primary" data-action="saveRule">${b.id ? '直して保存' : 'ルール集に保存して、今のプリセットに入れる'}</button>
        <button type="button" class="ngp-btn" data-action="cancelRule">やめる</button>
      </div>
    </div>`;
    }
    _renderTrialResult() {
        const e = NgPanelModel.escape, t = this.trial;
        if (!t) {
            return '';
        }
        if (t.error) {
            return `<p class="ngp-error">${e(t.error)}</p>`;
        }
        const d = t.diff, b = this.state.builder;
        const verb = b.kind === 'protect' ? '守ります' : b.kind === 'change' ? '見た目を変えます' : '隠します';
        const sample = t.rows.filter((r) => r.hiddenBy === t.rule.id || r.protectedBy === t.rule.id || r.changedBy.includes(t.rule.id)).slice(0, 20);
        return `<p class="ngp-trialCount">この条件で <b>${t.hitCount}件</b> ${verb}（<span class="is-hide">＋${d.hide}件 隠れる</span>／<span class="is-show">−${d.show}件 出る</span>${d.change ? `／${d.change}件 見た目が変わる` : ''}）</p>
      <p class="ngp-note">${e(NgPanelModel.describeRule(t.rule))}</p>
      ${sample.length ? `<ul class="ngp-sample">${sample.map((r) => `<li><span class="ngp-time">${NgPanelModel.formatTime(r.time)}</span>${NgPanelModel.highlight(r.text, b.complex ? [] : b.conds, this.base.eff.lists)}</li>`).join('')}</ul>` : ''}`;
    }
    _rulesById() { return new Map(this.store.rules.map((r) => [r.id, r])); }
    _renderRules() {
        const e = NgPanelModel.escape, c = this.controller, store = this.store;
        const editId = store.presets.some((p) => p.id === this.state.editPresetId) ? this.state.editPresetId : c.effectivePreset.id;
        const preset = store.presets.find((p) => p.id === editId);
        const isEffective = editId === c.effectivePreset.id;
        const hits = this.base.hits;
        const byId = this._rulesById();
        const v1 = NgRulesV2.fromV1(this.host.v1Rules()) || [];
        const v1Hits = v1.reduce((n, r) => n + (hits.get(r.id) || 0), 0);
        const count = (n) => isEffective ? `<span class="ngp-hits${n ? '' : ' is-zero'}" title="この動画で当てはまった数">${n}件</span>` : '';
        const refs = preset.refs.map((ref, i) => {
            const isV1 = ref.ruleId === NgPresets.V1_REF, rule = byId.get(ref.ruleId);
            const name = isV1 ? '上級者設定の複合NG（今までのルール）' : rule?.name || ref.ruleId;
            const desc = isV1 ? `${v1.length}個のルール` : NgPanelModel.describeRule(rule);
            const kind = isV1 ? 'v1' : rule?.kind;
            return `<li class="ngp-ruleItem${ref.enabled ? '' : ' is-off'}" data-rule="${e(ref.ruleId)}">
        <input type="checkbox" data-action="refEnabled"${ref.enabled ? ' checked' : ''} title="このプリセットで使う">
        <span class="ngp-kind is-${kind}">${isV1 ? '今まで' : NgPanelModel.KIND_LABELS[kind] || ''}</span>
        <span class="ngp-ruleName" title="${e(desc)}">${e(name)}<small>${e(desc)}</small></span>
        ${count(isV1 ? v1Hits : hits.get(ref.ruleId) || 0)}
        <span class="ngp-ruleBtns">
          <button type="button" data-action="refUp" ${i ? '' : 'disabled'} title="上へ（先に評価）">↑</button><button type="button" data-action="refDown" ${i < preset.refs.length - 1 ? '' : 'disabled'} title="下へ">↓</button>
          ${isV1 ? '<button type="button" data-action="openAdvanced">直す</button>' : '<button type="button" data-action="editRule">直す</button>'}
          <button type="button" data-action="refRemove" title="このプリセットから外す（ルール集には残ります）">外す</button>
        </span></li>`;
        }).join('');
        const inPreset = new Set(preset.refs.map((r) => r.ruleId));
        const library = store.rules.filter((r) => !inPreset.has(r.id)).map((r) => `<li class="ngp-ruleItem" data-rule="${e(r.id)}">
        <span class="ngp-kind is-${r.kind}">${NgPanelModel.KIND_LABELS[r.kind]}</span>
        <span class="ngp-ruleName">${e(r.name)}<small>${e(NgPanelModel.describeRule(r))}</small></span>
        <span class="ngp-ruleBtns"><button type="button" data-action="refAdd">入れる</button><button type="button" data-action="editRule">直す</button>
        ${NgPresets.isBuiltin(r.id) ? '<button type="button" data-action="resetRule" title="最初の中身に戻す">初期化</button>' : `<button type="button" data-action="deleteRule">${this._confirm === 'rule:' + r.id ? '本当に消す' : '消す'}</button>`}</span></li>`).join('');
        const levels = [['', 'いつもの設定'], ...NgPresets.SHARED_LEVELS.map(l => [l, NgPresets.SHARED_LABELS[l]])];
        const builtin = NgPresets.isBuiltinPreset(editId);
        return `<div class="ngp-presetBar">
        <select data-action="editPreset">${store.presets.map((p) => `<option value="${e(p.id)}"${p.id === editId ? ' selected' : ''}>${p.id === c.effectivePreset.id ? '● ' : ''}${e(p.name)}</option>`).join('')}</select>
        ${isEffective ? '<span class="ngp-note">使っているプリセット</span>' : '<button type="button" class="ngp-btn" data-action="activatePreset">このプリセットにする</button>'}
        <button type="button" class="ngp-btn" data-action="presetUp" title="上へ（タグで切り替える時、上ほど優先）">↑</button><button type="button" class="ngp-btn" data-action="presetDown">↓</button>
      </div>
      <div class="ngp-presetProps">
        <label>名前 <input data-action="presetName" value="${e(preset.name)}" size="12"></label>
        <label>NG共有の強さ <select data-action="presetShared">${levels.map(([v, l]) => `<option value="${v}"${(preset.sharedNgLevel || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label><input type="checkbox" data-action="presetKeepMine"${preset.keepMine ? ' checked' : ''}>自分のコメントは常に出す</label>
        <span class="ngp-presetBtns">
          <button type="button" class="ngp-btn" data-action="copyPreset">写して新しいプリセット</button>
          ${builtin ? '<button type="button" class="ngp-btn" data-action="resetPreset" title="ルールの並びを最初の中身に戻す">初期化</button>' : `<button type="button" class="ngp-btn" data-action="deletePreset">${this._confirm === 'preset:' + editId ? '本当に消す' : 'プリセットを消す'}</button>`}
        </span>
      </div>
      <p class="ngp-note">上のルールから順に評価します（段の順は 守る → 隠す → 見た目）。${isEffective ? '件数はこの動画で当てはまった数です。0件のルールには印を付けています。' : ''}</p>
      <ol class="ngp-rules">${refs || '<li class="ngp-empty">ルールがありません</li>'}</ol>
      <h4 class="ngp-h">ルール集（このプリセットに入っていないもの）</h4>
      <ul class="ngp-rules">${library || '<li class="ngp-empty">ありません</li>'}</ul>
      <p><button type="button" class="ngp-btn" data-action="newRule">新しいルール</button></p>`;
    }
    _renderLists() {
        const e = NgPanelModel.escape, store = this.store;
        const items = store.lists.map((l) => {
            const users = NgPresets.listUsers(store, l.name);
            return `<details class="ngp-listItem" data-list="${e(l.id)}"${this.state.openList === l.id ? ' open' : ''}>
        <summary><b>${e(l.name)}</b>（${l.entries.length}語）${users.length ? `<small>使っているルール：${e(users.join('、'))}</small>` : ''}</summary>
        <textarea rows="6" data-list-entries="${e(l.id)}">${e(l.entries.join('\n'))}</textarea>
        <div><button type="button" class="ngp-btn is-primary" data-action="saveList">保存</button>
        ${NgPresets.isBuiltin(l.id) ? '<button type="button" class="ngp-btn" data-action="resetList">初期化</button>' :
                users.length ? '<span class="ngp-note">ルールで使っている間は消せません</span>' : `<button type="button" class="ngp-btn" data-action="deleteList">${this._confirm === 'list:' + l.id ? '本当に消す' : '消す'}</button>`}</div>
      </details>`;
        }).join('');
        return `<p class="ngp-note">1行に1つ。<code>/…/</code> と書いた行は正規表現です。ルールでは「ことば集のどれかを含む」か、正規表現の中の <code>{名前}</code> で使います。</p>
      ${items}
      <div class="ngp-newList"><input data-action="newListName" placeholder="新しいことば集の名前" size="14"><button type="button" class="ngp-btn" data-action="addList">作る</button></div>`;
    }
    _renderStats() {
        const e = NgPanelModel.escape;
        const s = NgPanelModel.stats(this.base, this.base.eff.rules);
        const c = s.counts;
        const kind = (k) => NgPanelModel.KIND_LABELS[k] || '';
        return `<dl class="ngp-stats">
        <dt>読み込まれたコメント</dt><dd>${c.all}件</dd>
        <dt>出る</dt><dd>${c.shown}件</dd>
        <dt>隠れる</dt><dd>${c.hidden}件（NGの一覧 ${c.legacy - c.shared}・共有NG ${c.shared}・ルール ${c.hidden - c.legacy}）</dd>
        <dt>守られた</dt><dd>${c.protected}件</dd>
        <dt>見た目が変わった</dt><dd>${c.changed}件</dd>
      </dl>
      ${s.legacy.length ? `<h4 class="ngp-h">NGの一覧の内訳</h4><ul class="ngp-statList">${s.legacy.map(([k, n]) => `<li>${e(k)}<span>${n}件</span></li>`).join('')}</ul>` : ''}
      <h4 class="ngp-h">ルールごとの数</h4>
      <ul class="ngp-statList">${s.perRule.map(r => `<li class="${r.hits ? '' : 'is-zero'}"><span class="ngp-kind is-${r.kind}">${kind(r.kind)}</span>${e(r.name)}<span>${r.hits}件</span></li>`).join('') || '<li class="ngp-empty">ルールがありません</li>'}</ul>
      ${s.zero.length ? `<p class="ngp-note">この動画で1件も当てはまらなかったルール：${s.zero.length}個</p>` : ''}
      <h4 class="ngp-h">コメントの多い人</h4>
      <ul class="ngp-statList">${NgPanelModel.topUsers(this.base.rows, 15).map(u => `<li><span class="ngt-user${u.raw ? ' is-raw' : ''}" data-action="userFilter" data-user="${e(u.userId)}" title="押すとこの人だけに絞り込む">${u.raw ? e(u.userId) : '匿名 ' + e(NgPanelModel.short(u.userId.replace(/^nvc:/, ''), 6))}</span><span>${u.count}件${u.hidden ? `（隠れる ${u.hidden}）` : ''}</span></li>`).join('') || '<li class="ngp-empty">ありません</li>'}</ul>
      ${s.topHidden.length ? `<h4 class="ngp-h">よく隠れた文</h4><ul class="ngp-statList">${s.topHidden.map(t => `<li>${e(NgPanelModel.short(t.text, 30))}<span>${t.count}件</span></li>`).join('')}</ul>` : ''}`;
    }
    // ---------------------------------------------------------------- 保存
    _save(next, message) {
        this.controller.saveStore(next);
        this.controller.apply?.();
        this.state.message = message;
        this.host.notify?.(message);
        this._dirty = true;
        this.render();
    }
    _openBuilder(b) {
        const st = this.state;
        st.builder = b;
        st.sideOpen = true;
        st.sideTab = 'build';
        this._computeTrial();
        this.render();
        this.root.querySelector('.ngp-name')?.focus?.();
    }
    _scheduleTrial() {
        if (this._trialTimer) {
            clearTimeout(this._trialTimer);
        }
        this._trialTimer = window.setTimeout(() => {
            this._trialTimer = null;
            this._computeTrial();
            this._refreshTable();
            const trial = this.root.querySelector('.ngp-trialResult');
            if (trial) {
                trial.innerHTML = this._renderTrialResult();
            }
        }, 250);
    }
    // ---------------------------------------------------------------- 右クリックのメニュー・列のメニュー
    _menuAt(html, x, y, kind) {
        const menu = this.root.querySelector('.ngp-menu');
        if (!menu) {
            return;
        }
        menu.innerHTML = html;
        menu.hidden = false;
        this.state.menu = kind;
        const fr = this.frame.getBoundingClientRect();
        const w = menu.offsetWidth || 240, h = menu.offsetHeight || 200;
        menu.style.left = `${Math.min(Math.max(4, x - fr.left), fr.width - w - 4)}px`;
        menu.style.top = `${Math.min(Math.max(4, y - fr.top), fr.height - h - 4)}px`;
    }
    _closeMenu() {
        const menu = this.root.querySelector('.ngp-menu');
        if (menu) {
            menu.hidden = true;
            menu.innerHTML = '';
        }
        this.state.menu = null;
    }
    _selectedRows() {
        const byIndex = new Map(this.rows.map(r => [r.index, r]));
        return [...this.state.selected].map(i => byIndex.get(i)).filter(Boolean);
    }
    _onContextMenu(ev) {
        const rowEl = ev.target.closest('.ngt-row');
        if (!rowEl) {
            return;
        }
        ev.preventDefault();
        const st = this.state, index = Number(rowEl.dataset.index);
        if (!st.selected.has(index)) {
            st.selected = new Set([index]);
            st.anchor = index;
            this._paintRows();
        }
        const rows = this._selectedRows(), r = rows.find(x => x.index === index) || rows[0];
        if (!r) {
            return;
        }
        const e = NgPanelModel.escape;
        const cands = NgPanelModel.candidates(r, this.base.rows).slice(0, 9);
        const multi = rows.length > 1;
        const url = NgPanelModel.userPageUrl(r.userId);
        const items = [
            multi ? `<li data-action="mSelection">選んだ${rows.length}件からルールを作る</li><li class="sep"></li>` : '',
            `<li class="ttl">この条件でルールを作る</li>`,
            ...cands.map((c, i) => `<li data-action="mCand" data-param="${i}">${e(c.label)}</li>`),
            `<li class="sep"></li>`,
            r.userId ? `<li data-action="mUserOnly">この人のコメントだけ表示</li>` : '',
            url ? `<li data-action="mUserPage">ユーザーページを新しいタブで開く</li>` : '',
            `<li data-action="mSeek">この時間（${NgPanelModel.formatTime(r.time)}）へ</li>`,
            `<li data-action="mCopyText">本文をコピー${multi ? `（${rows.length}件）` : ''}</li>`,
            r.userId ? `<li data-action="mCopyUser">ユーザーIDをコピー</li>` : ''
        ].join('');
        st.menuRow = r.index;
        this._menuAt(`<ul>${items}</ul>`, ev.clientX, ev.clientY, 'row');
    }
    _openColumnMenu(btn) {
        const e = NgPanelModel.escape, st = this.state;
        const items = NgPanelModel.COLUMNS.map(c => `<li><label><input type="checkbox" data-action="colToggle" value="${c.key}"${st.cols.includes(c.key) ? ' checked' : ''}${c.key === 'text' ? ' disabled' : ''}>${e(c.label)}</label></li>`).join('');
        const r = btn.getBoundingClientRect();
        this._menuAt(`<ul><li class="ttl">表に出す列</li>${items}<li class="sep"></li><li data-action="colReset">初めの列と幅に戻す</li></ul>`, r.left, r.bottom + 2, 'cols');
    }
    _copy(text, label) {
        const done = () => { this.state.message = `${label}をコピーしました`; this._flash(); };
        try {
            navigator.clipboard.writeText(text).then(done, () => { this.state.message = 'コピーできませんでした'; this._flash(); });
        }
        catch (_) {
            this.state.message = 'コピーできませんでした';
            this._flash();
        }
    }
    /** 上の知らせだけを書き換える（表は描き直さない） */
    _flash() {
        let p = this.root.querySelector('.ngp-message');
        if (!p) {
            p = document.createElement('p');
            p.className = 'ngp-message';
            this.root.querySelector('.ngp-filters')?.before(p);
        }
        p.textContent = this.state.message;
    }
    _downloadCsv() {
        const csv = NgPanelModel.toCsv(this.view, this.state.cols);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `comments_${this.base?.ctx?.videoId || 'video'}.csv`;
        this.frame.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        this.state.message = `${this.view.length}件をCSVに保存しました`;
        this._flash();
    }
    // ---------------------------------------------------------------- 操作
    _ruleIdOf(target) { return target.closest('[data-rule]')?.dataset.rule || ''; }
    _editPresetId() {
        const id = this.state.editPresetId;
        return this.store.presets.some((p) => p.id === id) ? id : this.controller.effectivePreset.id;
    }
    _twoStep(key) {
        if (this._confirm === key) {
            this._confirm = null;
            return true;
        }
        this._confirm = key;
        window.setTimeout(() => { if (this._confirm === key) {
            this._confirm = null;
            this._refreshSide();
        } }, 3000);
        this._refreshSide();
        return false;
    }
    /** 列の幅をドラッグで変える */
    _onPointerDown(ev) {
        const rs = ev.target.closest('.ngt-rs');
        if (!rs || ev.button !== 0) {
            return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        const key = rs.dataset.col, th = rs.parentElement, st = this.state;
        const x0 = ev.clientX, w0 = th.getBoundingClientRect().width;
        const table = this.root.querySelector('.ngt');
        const move = (e) => {
            st.widths[key] = Math.round(Math.max(36, Math.min(1200, w0 + e.clientX - x0)));
            table.style.setProperty('--ngt-cols', this._gridTemplate());
            table.style.setProperty('--ngt-minw', `${this._minWidth()}px`);
        };
        const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            st.justResized = Date.now();
            this._savePrefs();
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
    }
    _selectRow(index, ev) {
        const st = this.state;
        if (ev.shiftKey && st.anchor !== null) {
            const ids = this.view.map(r => r.index);
            const a = ids.indexOf(st.anchor), b = ids.indexOf(index);
            if (a >= 0 && b >= 0) {
                const [from, to] = a < b ? [a, b] : [b, a];
                st.selected = new Set(ids.slice(from, to + 1));
            }
        }
        else if (ev.ctrlKey || ev.metaKey) {
            if (st.selected.has(index)) {
                st.selected.delete(index);
            }
            else {
                st.selected.add(index);
            }
            st.anchor = index;
        }
        else {
            st.selected = st.selected.size === 1 && st.selected.has(index) ? new Set() : new Set([index]);
            st.anchor = index;
        }
        this._refreshTable();
    }
    _onClick(ev) {
        const target = ev.target;
        const st = this.state;
        const inMenu = target.closest('.ngp-menu');
        if (st.menu && !inMenu) {
            this._closeMenu();
        }
        const el = target.closest('[data-action]');
        const action = el?.dataset.action || '';
        const rowEl = target.closest('.ngt-row');
        if (target.closest('a.ngt-user')) {
            return;
        } // 生IDのリンクはそのまま新しいタブで開く
        if (el && ['INPUT', 'SELECT', 'TEXTAREA', 'LABEL'].includes(el.tagName)) {
            return;
        } // 入力欄は change / input で扱う
        if (!action && rowEl) {
            this._selectRow(Number(rowEl.dataset.index), ev);
            return;
        }
        if (!action) {
            return;
        }
        const store = this.store, presetId = this._editPresetId();
        const ruleId = this._ruleIdOf(el);
        const rowOf = (i) => this.rows.find(r => r.index === i);
        if (!['sort', 'seek', 'histSeek', 'userFilter'].includes(action) && !action.startsWith('m') && !action.startsWith('col')) {
            st.message = '';
        }
        switch (action) {
            case 'qEnable':
                this.host.command?.('ng-toggleEnable');
                this._dirty = true;
                this.render();
                break;
            case 'qTemp':
                this.controller.toggleTemporaryOff();
                this._dirty = true;
                this.render();
                break;
            case 'side':
                st.sideOpen = !st.sideOpen;
                this._savePrefs();
                this.render();
                break;
            case 'sideTab':
                st.sideTab = el.dataset.param;
                this._savePrefs();
                this._refreshSide();
                break;
            case 'colMenu':
                this._openColumnMenu(el);
                break;
            case 'colReset':
                st.cols = NgPanelModel.DEFAULT_COLUMNS.slice();
                st.widths = {};
                this._savePrefs();
                this._closeMenu();
                this._refreshTable();
                break;
            case 'csv':
                this._downloadCsv();
                break;
            case 'sort': {
                if (st.justResized && Date.now() - st.justResized < 300) {
                    break;
                }
                const key = el.dataset.col, i = st.sort.findIndex((s) => s.key === key);
                const num = NgPanelModel.COLUMNS.find(c => c.key === key)?.num;
                const first = num && key !== 'time' ? -1 : 1; // 数の列は大きい順から
                if (ev.shiftKey) {
                    if (i < 0) {
                        st.sort = st.sort.concat({ key, dir: first });
                    }
                    else {
                        st.sort = st.sort.map((s, j) => j === i ? { key, dir: -s.dir } : s);
                    }
                }
                else {
                    st.sort = [{ key, dir: i === 0 && st.sort.length === 1 ? -st.sort[0].dir : first }];
                }
                this._savePrefs();
                this._refreshTable();
                break;
            }
            case 'seek':
                if (rowEl) {
                    this.host.seek?.(rowOf(Number(rowEl.dataset.index))?.time || 0);
                }
                break;
            case 'histSeek':
                this.host.seek?.(Number(el.dataset.time) || 0);
                break;
            case 'userFilter': {
                const user = el.dataset.user || (rowEl && rowOf(Number(rowEl.dataset.index))?.userId);
                if (user) {
                    st.filter.user = user;
                    this.render();
                }
                break;
            }
            case 'fUserClear':
                st.filter.user = '';
                this.render();
                break;
            case 'filterToRule': {
                const conds = NgPanelModel.filtersToConds(st.filter);
                if (!conds.length) {
                    st.message = '文字・生IDだけ・ニコる・スコア・種類・この人のどれかで絞り込んでから押してください';
                    this._flash();
                    break;
                }
                this._openBuilder(Object.assign(NgPanelModel.emptyBuilder(), { name: '表の絞り込みから', conds }));
                break;
            }
            case 'mCand': {
                const r = rowOf(st.menuRow);
                const cand = r && NgPanelModel.candidates(r, this.base.rows)[Number(el.dataset.param)];
                this._closeMenu();
                if (!cand) {
                    break;
                }
                const b = st.builder && !st.builder.complex ? st.builder : Object.assign(NgPanelModel.emptyBuilder(), { name: cand.label });
                b.conds.push(...cand.conds.map((c) => ({ ...c })));
                this._openBuilder(b);
                break;
            }
            case 'mSelection': {
                const sel = NgPanelModel.selectionConds(this._selectedRows());
                this._closeMenu();
                this._openBuilder(Object.assign(NgPanelModel.emptyBuilder(), { name: `選んだ${st.selected.size}件から`, mode: sel.mode, conds: sel.conds }));
                break;
            }
            case 'mUserOnly': {
                const r = rowOf(st.menuRow);
                this._closeMenu();
                if (r?.userId) {
                    st.filter.user = r.userId;
                    this.render();
                }
                break;
            }
            case 'mUserPage': {
                const r = rowOf(st.menuRow);
                this._closeMenu();
                const url = r && NgPanelModel.userPageUrl(r.userId);
                if (url) {
                    window.open(url, '_blank', 'noopener');
                }
                break;
            }
            case 'mSeek': {
                const r = rowOf(st.menuRow);
                this._closeMenu();
                if (r) {
                    this.host.seek?.(r.time);
                }
                break;
            }
            case 'mCopyText': {
                const rows = this._selectedRows();
                this._closeMenu();
                this._copy(rows.map(r => r.text).join('\n'), '本文');
                break;
            }
            case 'mCopyUser': {
                const r = rowOf(st.menuRow);
                this._closeMenu();
                if (r?.userId) {
                    this._copy(r.userId, 'ユーザーID');
                }
                break;
            }
            case 'undo':
                if (this.controller.undo?.()) {
                    st.message = '直前の保存の前に戻しました';
                    this.host.notify?.(st.message);
                    this._dirty = true;
                    this.render();
                }
                break;
            case 'newRule':
                this._openBuilder(NgPanelModel.emptyBuilder());
                break;
            case 'addCond':
                st.builder.conds.push({ field: 'text', op: 'contains', value: '' });
                this._computeTrial();
                this.render();
                break;
            case 'removeCond':
                st.builder.conds.splice(Number(el.dataset.param), 1);
                this._computeTrial();
                this.render();
                break;
            case 'cancelRule':
                st.builder = null;
                this.trial = null;
                this.render();
                break;
            case 'saveRule': {
                const rule = NgPanelModel.ruleFromBuilder(st.builder);
                const error = NgRulesV2.ruleError(rule, store.lists);
                if (error) {
                    st.message = error;
                    this.render();
                    break;
                }
                const exists = store.rules.some((r) => r.id === rule.id);
                const next = exists ? NgPresets.replaceRule(store, rule) : NgPresets.addRule(store, rule, this.controller.effectivePreset.id, 0);
                st.builder = null;
                this.trial = null;
                this._save(next, exists ? `ルール「${rule.name}」を直しました` : `ルール「${rule.name}」を「${this.controller.effectivePreset.name}」に入れました`);
                break;
            }
            case 'editRule': {
                const rule = this._rulesById().get(ruleId);
                if (rule) {
                    this._openBuilder(NgPanelModel.builderFromRule(rule));
                }
                break;
            }
            case 'openAdvanced':
                this.host.openAdvancedSettings?.();
                break;
            case 'refUp':
                this._save(NgPresets.moveRef(store, presetId, ruleId, -1), 'ルールの順番を変えました');
                break;
            case 'refDown':
                this._save(NgPresets.moveRef(store, presetId, ruleId, 1), 'ルールの順番を変えました');
                break;
            case 'refRemove':
                this._save(NgPresets.removeRef(store, presetId, ruleId), 'プリセットから外しました（ルール集には残っています）');
                break;
            case 'refAdd':
                this._save(NgPresets.addRef(store, presetId, ruleId, 0), 'プリセットに入れました');
                break;
            case 'resetRule':
                this._save(NgPresets.resetBuiltin(store, 'rule', ruleId), 'ルールを最初の中身に戻しました');
                break;
            case 'deleteRule':
                if (this._twoStep('rule:' + ruleId)) {
                    this._save(NgPresets.removeRule(store, ruleId), 'ルールを消しました');
                }
                break;
            case 'activatePreset':
                this.controller.setActive(presetId);
                this._dirty = true;
                this.render();
                break;
            case 'presetUp':
                this._save(NgPresets.movePreset(store, presetId, -1), 'プリセットの順番を変えました');
                break;
            case 'presetDown':
                this._save(NgPresets.movePreset(store, presetId, 1), 'プリセットの順番を変えました');
                break;
            case 'copyPreset': {
                const src = store.presets.find((p) => p.id === presetId);
                const { store: next, preset } = NgPresets.addPreset(store, `${src?.name || ''}のコピー`, presetId);
                st.editPresetId = preset.id;
                this._save(next, `プリセット「${preset.name}」を作りました`);
                break;
            }
            case 'resetPreset':
                this._save(NgPresets.resetBuiltin(store, 'preset', presetId), 'プリセットを最初の中身に戻しました');
                break;
            case 'deletePreset':
                if (this._twoStep('preset:' + presetId)) {
                    st.editPresetId = null;
                    this._save(NgPresets.removePreset(store, presetId), 'プリセットを消しました');
                }
                break;
            case 'saveList': {
                const id = el.closest('[data-list]').dataset.list;
                const area = this.root.querySelector(`textarea[data-list-entries="${CSS.escape(id)}"]`);
                st.openList = id;
                this._save(NgPresets.upsertList(store, { id, entries: area.value }), 'ことば集を保存しました');
                break;
            }
            case 'resetList': {
                const id = el.closest('[data-list]').dataset.list;
                this._save(NgPresets.resetBuiltin(store, 'list', id), 'ことば集を最初の中身に戻しました');
                break;
            }
            case 'deleteList': {
                const id = el.closest('[data-list]').dataset.list;
                if (this._twoStep('list:' + id)) {
                    this._save(NgPresets.removeList(store, id), 'ことば集を消しました');
                }
                break;
            }
            case 'addList': {
                const input = this.root.querySelector('[data-action="newListName"]');
                const name = input.value.trim();
                if (!name || /[{}]/.test(name) || store.lists.some((l) => l.name === name)) {
                    st.message = '名前が空か、{ } を含むか、同じ名前のことば集があります';
                    this._flash();
                    break;
                }
                const id = NgPresets.newId('list');
                st.openList = id;
                this._save(NgPresets.upsertList(store, { id, name, entries: [] }), `ことば集「${name}」を作りました`);
                break;
            }
        }
    }
    _onChange(ev) {
        const el = ev.target;
        const action = el.dataset.action, st = this.state, b = st.builder, f = st.filter;
        const store = this.store, presetId = this._editPresetId();
        switch (action) {
            case 'qPreset':
                this.controller.setActive(el.value);
                st.editPresetId = null;
                this._dirty = true;
                this.render();
                break;
            case 'qShared':
                this.host.command?.('ng-sharedNgLevel', el.value);
                this._dirty = true;
                this.render();
                break;
            case 'fMode':
                f.mode = el.value;
                this._refreshTable();
                break;
            case 'fKind':
                f.kind = el.value;
                this._refreshTable();
                break;
            case 'fRaw':
                f.rawOnly = el.checked;
                this._refreshTable();
                break;
            case 'fNicoru':
                f.nicoruMin = el.value;
                this._refreshTable();
                break;
            case 'fScore':
                f.scoreMax = el.value;
                this._refreshTable();
                break;
            case 'follow':
                st.follow = el.checked;
                this._syncFollowTimer();
                this._follow();
                break;
            case 'colToggle': {
                const key = el.value;
                st.cols = el.checked ? NgPanelModel.COLUMNS.map(c => c.key).filter(k => k === key || st.cols.includes(k)) : st.cols.filter((k) => k !== key);
                this._savePrefs();
                this._refreshTable();
                break;
            }
            case 'b':
                if (el.type === 'checkbox') {
                    b[el.dataset.key] = el.checked;
                }
                else {
                    b[el.dataset.key] = el.value;
                }
                if (['kind', 'mode'].includes(el.dataset.key)) {
                    this._computeTrial();
                    this.render();
                }
                else {
                    this._scheduleTrial();
                }
                break;
            case 'eff':
                this._setEffect(el);
                this._scheduleTrial();
                break;
            case 'cond': {
                const c = b.conds[Number(el.dataset.param)], key = el.dataset.key;
                c[key] = el.type === 'checkbox' ? el.checked : el.value;
                if (key === 'field') {
                    const type = NgPanelModel.fieldType(c.field);
                    c.op = type === 'number' ? 'gte' : type === 'bool' ? 'equals' : 'contains';
                    c.value = type === 'bool' ? 'true' : c.field === 'fork' ? 'owner' : '';
                    if (c.field === 'density') {
                        c.window = 5;
                    }
                    this._computeTrial();
                    this.render();
                }
                else if (key === 'op') {
                    if (c.op === 'list') {
                        c.value = store.lists[0]?.name || '';
                    }
                    this._computeTrial();
                    this.render();
                }
                else {
                    this._scheduleTrial();
                }
                break;
            }
            case 'snippet': {
                const s = NgPanelModel.REGEX_SNIPPETS[Number(el.value)];
                if (s) {
                    b.conds.push({ field: 'text', op: 'regex', value: s.pattern, flags: s.flags || 'i' });
                    this._computeTrial();
                    this.render();
                }
                break;
            }
            case 'refEnabled':
                this._save(NgPresets.setRefEnabled(store, presetId, this._ruleIdOf(el), el.checked), el.checked ? 'ルールを使います' : 'ルールを止めました');
                break;
            case 'editPreset':
                st.editPresetId = el.value;
                this._refreshSide();
                break;
            case 'presetName':
                if (el.value.trim()) {
                    this._save(NgPresets.updatePreset(store, presetId, { name: el.value }), 'プリセットの名前を変えました');
                }
                break;
            case 'presetShared':
                this._save(NgPresets.updatePreset(store, presetId, { sharedNgLevel: el.value || null }), 'NG共有の強さを変えました');
                break;
            case 'presetKeepMine':
                this._save(NgPresets.updatePreset(store, presetId, { keepMine: el.checked }), '自分のコメントの扱いを変えました');
                break;
        }
    }
    _setEffect(el) {
        const f = this.state.builder.effects, key = el.dataset.key;
        const value = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value;
        if (key.startsWith('replace.')) {
            f.replace[key.slice(8)] = value;
        }
        else {
            f[key] = value;
        }
    }
    _onInput(ev) {
        const el = ev.target, action = el.dataset.action;
        if (action === 'query') {
            this.state.filter.query = el.value;
            const body = this.root.querySelector('.ngt-body');
            if (body) {
                body.scrollTop = 0;
            }
            this._refreshTable();
            return;
        }
        if (el.type === 'checkbox' || el.tagName === 'SELECT' || el.type === 'radio') {
            return;
        }
        if (['fNicoru', 'fScore'].includes(action)) {
            this._onChange(ev);
            return;
        }
        const b = this.state.builder;
        if (!b) {
            return;
        }
        if (action === 'b') {
            b[el.dataset.key] = el.value;
            this._scheduleTrial();
        }
        if (action === 'eff') {
            this._setEffect(el);
            this._scheduleTrial();
        }
        if (action === 'cond' && !['field', 'op'].includes(el.dataset.key)) {
            b.conds[Number(el.dataset.param)][el.dataset.key] = el.value;
            this._scheduleTrial();
        }
    }
    static ensureStyle(doc) {
        if (!doc || doc.getElementById('zenzaNgPanelStyle')) {
            return;
        }
        const style = doc.createElement('style');
        style.id = 'zenzaNgPanelStyle';
        style.textContent = NgPanel.CSS;
        (doc.head || doc.documentElement).appendChild(style);
    }
    static get CSS() {
        return `
.zenzaNgPanelWindow{position:fixed;right:16px;bottom:72px;width:460px;max-width:calc(100vw - 32px);height:min(640px,calc(100vh - 110px));min-width:300px;min-height:200px;
  z-index:6060000;display:none;flex-direction:column;box-sizing:border-box;border-radius:8px;border:1px solid rgba(255,255,255,.2);
  background:rgba(24,24,28,.94);box-shadow:0 4px 20px rgba(0,0,0,.6);resize:both;overflow:hidden;text-align:left;
  font-family:'Hiragino Sans','Yu Gothic UI','Meiryo',sans-serif;}
.zenzaNgPanelWindow.is-open{display:flex;animation:zenzaNgPanelIn .18s ease-out both;}
@keyframes zenzaNgPanelIn{from{opacity:0;transform:translate(8px,12px) scale(.96);}to{opacity:1;transform:none;}}
@media (prefers-reduced-motion: reduce){.zenzaNgPanelWindow.is-open{animation-duration:.01s;}}
.zenzaNgPanelWindow .ngw-title{flex:none;display:flex;align-items:center;gap:6px;padding:4px 6px 4px 10px;border-bottom:1px solid rgba(255,255,255,.12);color:#ddd;font-size:12px;font-weight:bold;}
.zenzaNgPanelWindow .ngw-handle{flex:1;cursor:move;user-select:none;}
.zenzaNgPanelWindow .ngw-max,.zenzaNgPanelWindow .ngw-close{border:none;background:transparent;color:#ccc;font-size:16px;line-height:1;cursor:pointer;padding:2px 6px;border-radius:3px;}
.zenzaNgPanelWindow .ngw-max:hover,.zenzaNgPanelWindow .ngw-close:hover{background:rgba(255,255,255,.12);color:#fff;}
.zenzaNgPanel{box-sizing:border-box;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;overflow:hidden;padding:6px 8px 6px;font-size:12px;line-height:1.5;color:var(--zt-text,#ddd);position:relative;}
.zenzaNgPanel .ngp-filters{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;margin:4px 0;flex:none;}
.zenzaNgPanel .ngp-num{width:4.5em;margin:0 2px;}
.zenzaNgPanel .ngp-chip{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--zt-border,#555);border-radius:12px;padding:0 4px 0 8px;}
.zenzaNgPanel .ngp-chip.is-on{border-color:var(--zt-accent,#ffd23f);color:var(--zt-accent,#ffd23f);}
.zenzaNgPanel .ngp-chip .ngp-x{border:none;background:transparent;padding:0 3px;}
.zenzaNgPanel .ngp-btn.is-active{border-color:var(--zt-accent,#ffd23f);color:var(--zt-accent,#ffd23f);}
.zenzaNgPanel .ngp-main{flex:1 1 auto;min-height:0;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;}
.zenzaNgPanel .ngp-main.has-side{grid-template-columns:minmax(0,1fr) minmax(280px,34%);}
.zenzaNgPanel .ngp-left{display:flex;flex-direction:column;min-height:0;min-width:0;}
.zenzaNgPanel .ngp-hist{flex:none;height:30px;display:flex;align-items:stretch;gap:1px;margin-bottom:4px;}
.zenzaNgPanel .ngp-hist span{flex:1;display:flex;align-items:flex-end;cursor:pointer;}
.zenzaNgPanel .ngp-hist span:hover{background:rgba(255,255,255,.08);}
.zenzaNgPanel .ngp-hist i{display:flex;flex-direction:column;justify-content:flex-start;width:100%;background:#4a6fa5;min-height:0;}
.zenzaNgPanel .ngp-hist b{display:block;width:100%;background:#c0504d;}
.zenzaNgPanel .ngt{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;border:1px solid var(--zt-border,#555);border-radius:4px;overflow:hidden;}
.zenzaNgPanel .ngt-head,.zenzaNgPanel .ngt-row{display:grid;grid-template-columns:var(--ngt-cols);}
.zenzaNgPanel .ngt-head{flex:none;background:var(--zt-surface-3,#2a2a2a);border-bottom:1px solid var(--zt-border,#555);min-width:var(--ngt-minw,0);will-change:transform;}
.zenzaNgPanel .ngt-th{position:relative;padding:3px 6px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;user-select:none;}
.zenzaNgPanel .ngt-th:hover{background:rgba(255,255,255,.06);}
.zenzaNgPanel .ngt-th.is-num,.zenzaNgPanel .ngt-td.is-num{text-align:right;}
.zenzaNgPanel .ngt-mark{margin-left:3px;color:var(--zt-accent,#ffd23f);font-size:10px;}
.zenzaNgPanel .ngt-rs{position:absolute;top:0;right:0;width:6px;height:100%;cursor:col-resize;}
.zenzaNgPanel .ngt-rs:hover{background:var(--zt-accent,#ffd23f);opacity:.5;}
.zenzaNgPanel .ngt-body{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;outline:none;}
.zenzaNgPanel .ngt-inner{position:relative;min-width:var(--ngt-minw,0);}
.zenzaNgPanel .ngt-row{position:absolute;left:0;right:0;height:22px;line-height:22px;border-bottom:1px solid color-mix(in srgb,var(--zt-border,#555) 45%,transparent);cursor:default;}
.zenzaNgPanel .ngt-row:hover{background:rgba(255,255,255,.05);}
.zenzaNgPanel .ngt-row.is-selected{background:color-mix(in srgb,var(--zt-accent,#ffd23f) 20%,transparent);}
.zenzaNgPanel .ngt-row.is-now{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--zt-accent,#ffd23f) 60%,transparent);}
.zenzaNgPanel .ngt-row.is-legacy .ngt-text,.zenzaNgPanel .ngt-row.is-hidden .ngt-text{text-decoration:line-through;opacity:.55;}
.zenzaNgPanel .ngt-row.is-protected .ngt-state{color:#7fd7ff;}
.zenzaNgPanel .ngt-row.is-changed .ngt-state{color:#b6e388;}
.zenzaNgPanel .ngt-row.is-legacy .ngt-state,.zenzaNgPanel .ngt-row.is-hidden .ngt-state{color:#ff9a9a;}
.zenzaNgPanel .ngt-row.is-trialHide{box-shadow:inset 3px 0 #ff7a7a;}
.zenzaNgPanel .ngt-row.is-trialShow{box-shadow:inset 3px 0 #7fd7ff;}
.zenzaNgPanel .ngt-td{padding:0 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;}
.zenzaNgPanel .ngt-time{cursor:pointer;font-variant-numeric:tabular-nums;opacity:.8;}
.zenzaNgPanel .ngt-time:hover{text-decoration:underline;opacity:1;}
.zenzaNgPanel .ngt-user{cursor:pointer;opacity:.85;}
.zenzaNgPanel .ngt-user:hover{text-decoration:underline;opacity:1;}
.zenzaNgPanel .ngt-user.is-raw{color:#7fb8ff;text-decoration:underline;}
.zenzaNgPanel .ngt-cnt{opacity:.6;margin-left:2px;}
.zenzaNgPanel .ngp-foot{flex:none;padding:3px 2px 0;opacity:.75;font-size:11px;}
.zenzaNgPanel .ngp-side{min-height:0;min-width:0;display:flex;flex-direction:column;border-left:1px solid var(--zt-border,#555);padding-left:8px;}
.zenzaNgPanel .ngp-sideBody{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding-bottom:16px;}
.zenzaNgPanel .ngp-menu{position:absolute;z-index:5;min-width:220px;max-width:360px;max-height:70%;overflow:auto;background:#26262b;border:1px solid var(--zt-border,#666);border-radius:6px;box-shadow:0 4px 14px rgba(0,0,0,.5);padding:4px 0;}
.zenzaNgPanel .ngp-menu ul{list-style:none;margin:0;padding:0;}
.zenzaNgPanel .ngp-menu li{padding:3px 12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.zenzaNgPanel .ngp-menu li[data-action]{cursor:pointer;}
.zenzaNgPanel .ngp-menu li[data-action]:hover{background:color-mix(in srgb,var(--zt-accent,#ffd23f) 22%,transparent);}
.zenzaNgPanel .ngp-menu li.ttl{opacity:.6;font-size:11px;}
.zenzaNgPanel .ngp-menu li.sep{height:1px;padding:0;margin:4px 0;background:var(--zt-border,#555);}
.zenzaNgPanel .ngp-quick{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;margin-bottom:4px;flex:none;}
.zenzaNgPanel .ngp-toggle.is-on{border-color:#5fbf78;background:#2d6a3e;}
.zenzaNgPanel .ngp-toggle.is-warn{border-color:var(--zt-accent,#ffd23f);color:var(--zt-accent,#ffd23f);}
.zenzaNgPanel *{box-sizing:border-box;}
.zenzaNgPanel button,.zenzaNgPanel input,.zenzaNgPanel select,.zenzaNgPanel textarea{font:inherit;color:var(--zt-text,#ddd);background:var(--zt-surface-3,#2a2a2a);border:1px solid var(--zt-border,#555);border-radius:3px;}
.zenzaNgPanel button{cursor:pointer;padding:1px 6px;}
.zenzaNgPanel button:disabled{opacity:.4;cursor:default;}
.zenzaNgPanel button:not(:disabled):hover{border-color:var(--zt-accent,#ffd23f);}
.zenzaNgPanel .ngp-btn.is-primary{background:var(--zt-accent,#ffd23f);color:#000;border-color:transparent;}
.zenzaNgPanel .ngp-head{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:4px;}
.zenzaNgPanel .ngp-presetName b{color:var(--zt-accent,#ffd23f);}
.zenzaNgPanel .ngp-headCount{margin-left:auto;opacity:.8;}
.zenzaNgPanel .ngp-banner{flex:none;margin:4px 0;padding:3px 6px;background:color-mix(in srgb,var(--zt-accent,#ffd23f) 18%,transparent);border-radius:3px;}
.zenzaNgPanel .ngp-banner.is-error,.zenzaNgPanel .ngp-error{color:var(--zt-danger,#ff7a7a);}
.zenzaNgPanel .ngp-message{flex:none;margin:2px 0;color:var(--zt-accent,#ffd23f);}
.zenzaNgPanel .ngp-tabs{display:flex;gap:2px;margin:4px 0 6px;border-bottom:1px solid var(--zt-border,#555);}
.zenzaNgPanel .ngp-tab{border:none;border-radius:3px 3px 0 0;background:transparent;opacity:.7;}
.zenzaNgPanel .ngp-tab.is-active{opacity:1;background:var(--zt-surface-3,#2a2a2a);box-shadow:inset 0 -2px var(--zt-accent,#ffd23f);}
.zenzaNgPanel .ngp-toolbar{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;margin:4px 0;}
.zenzaNgPanel .ngp-query{flex:1 1 120px;min-width:80px;}
.zenzaNgPanel .ngp-list,.zenzaNgPanel .ngp-rules,.zenzaNgPanel .ngp-sample,.zenzaNgPanel .ngp-statList{list-style:none;margin:0;padding:0;}
.zenzaNgPanel .ngp-row{display:flex;gap:6px;align-items:baseline;padding:2px 4px;border-bottom:1px solid color-mix(in srgb,var(--zt-border,#555) 50%,transparent);cursor:pointer;}
.zenzaNgPanel .ngp-row:hover,.zenzaNgPanel .ngp-row.is-selected{background:color-mix(in srgb,var(--zt-accent,#ffd23f) 12%,transparent);}
.zenzaNgPanel .ngp-time{flex:none;width:3.6em;text-align:right;opacity:.7;font-variant-numeric:tabular-nums;}
.zenzaNgPanel .ngp-row .ngp-time:hover{text-decoration:underline;opacity:1;}
.zenzaNgPanel .ngp-count{flex:none;width:3.6em;text-align:right;color:var(--zt-accent,#ffd23f);}
.zenzaNgPanel .ngp-text{flex:1 1 auto;min-width:0;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;white-space:pre-wrap;}
.zenzaNgPanel .ngp-reason{flex:0 1 40%;min-width:0;font-size:11px;opacity:.75;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.zenzaNgPanel .ngp-row.is-legacy .ngp-text,.zenzaNgPanel .ngp-row.is-hidden .ngp-text{text-decoration:line-through;opacity:.55;}
.zenzaNgPanel .ngp-row.is-protected .ngp-reason{color:#7fd7ff;opacity:1;}
.zenzaNgPanel .ngp-row.is-changed .ngp-reason{color:#b6e388;opacity:1;}
.zenzaNgPanel .ngp-row.is-trialHide{box-shadow:inset 3px 0 #ff7a7a;}
.zenzaNgPanel .ngp-row.is-trialShow{box-shadow:inset 3px 0 #7fd7ff;}
.zenzaNgPanel .ngp-arrow{opacity:.7;}
.zenzaNgPanel .ngp-cands{padding:4px 6px 6px 4.4em;background:color-mix(in srgb,var(--zt-accent,#ffd23f) 7%,transparent);}
.zenzaNgPanel .ngp-meta{opacity:.75;margin-bottom:2px;overflow-wrap:anywhere;}
.zenzaNgPanel .ngp-chip{margin:2px 4px 2px 0;border-radius:10px;}
.zenzaNgPanel .ngp-builder{border:1px solid var(--zt-accent,#ffd23f);border-radius:4px;padding:6px;margin-bottom:6px;}
.zenzaNgPanel .ngp-builderHead{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;}
.zenzaNgPanel .ngp-row2{margin:4px 0;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;}
.zenzaNgPanel .ngp-name{flex:1 1 140px;}
.zenzaNgPanel .ngp-cond{display:flex;flex-wrap:wrap;gap:3px;align-items:center;margin:3px 0;}
.zenzaNgPanel .ngp-cond select{max-width:9em;}
.zenzaNgPanel .ngp-value{flex:1 1 90px;min-width:60px;}
.zenzaNgPanel .ngp-flags{width:3.4em;}
.zenzaNgPanel .ngp-condTools{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;margin:4px 0;}
.zenzaNgPanel .ngp-effects input[type=number]{width:3.6em;}
.zenzaNgPanel .ngp-note{opacity:.7;font-size:11px;margin:2px 0;}
.zenzaNgPanel .ngp-trialCount .is-hide{color:#ff9a9a;}
.zenzaNgPanel .ngp-trialCount .is-show{color:#7fd7ff;}
.zenzaNgPanel .ngp-sample{max-height:12em;overflow:auto;border-top:1px dashed var(--zt-border,#555);}
.zenzaNgPanel .ngp-sample li{display:flex;gap:6px;}
.zenzaNgPanel mark{background:color-mix(in srgb,var(--zt-accent,#ffd23f) 55%,transparent);color:inherit;}
.zenzaNgPanel .ngp-presetBar,.zenzaNgPanel .ngp-presetProps{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;margin:4px 0;}
.zenzaNgPanel .ngp-ruleItem{display:flex;flex-wrap:wrap;gap:2px 6px;align-items:center;padding:3px 0;border-bottom:1px solid color-mix(in srgb,var(--zt-border,#555) 50%,transparent);}
.zenzaNgPanel .ngp-ruleItem.is-off .ngp-ruleName{opacity:.5;}
.zenzaNgPanel .ngp-ruleName{flex:1 1 10em;min-width:0;}
.zenzaNgPanel .ngp-ruleName small{display:block;opacity:.65;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.zenzaNgPanel .ngp-ruleBtns{flex:none;display:flex;gap:2px;margin-left:auto;}
.zenzaNgPanel .ngp-kind{flex:none;font-size:10px;padding:0 4px;border-radius:3px;background:#555;color:#fff;}
.zenzaNgPanel .ngp-kind.is-protect{background:#2b7fa6;}
.zenzaNgPanel .ngp-kind.is-hide{background:#a63a3a;}
.zenzaNgPanel .ngp-kind.is-change{background:#4f7f2b;}
.zenzaNgPanel .ngp-hits{flex:none;font-size:11px;}
.zenzaNgPanel .ngp-hits.is-zero,.zenzaNgPanel .ngp-statList .is-zero{opacity:.5;}
.zenzaNgPanel .ngp-hits.is-zero::before{content:"○ ";}
.zenzaNgPanel .ngp-h{margin:10px 0 4px;font-size:12px;}
.zenzaNgPanel .ngp-listItem{margin:4px 0;}
.zenzaNgPanel .ngp-listItem summary{cursor:pointer;}
.zenzaNgPanel .ngp-listItem summary small{margin-left:6px;opacity:.65;}
.zenzaNgPanel .ngp-listItem textarea{width:100%;margin:4px 0;}
.zenzaNgPanel .ngp-stats{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin:4px 0;}
.zenzaNgPanel .ngp-stats dt{opacity:.75;}
.zenzaNgPanel .ngp-stats dd{margin:0;}
.zenzaNgPanel .ngp-statList li{display:flex;gap:6px;padding:1px 0;}
.zenzaNgPanel .ngp-statList li>span:last-child{margin-left:auto;}
.zenzaNgPanel .ngp-empty{opacity:.6;padding:6px 0;}
.zenzaNgPanel .ngp-more{width:100%;margin-top:4px;}
.zenzaNgPanel code{background:var(--zt-surface-3,#2a2a2a);padding:0 3px;}`;
    }
}
//===END===
export { NgPanelModel, NgPanel };
