'use strict';
// Task1160: 複合NG v2 第3段（packages/ng-rules の NgPanel・NgPresets の編集・元に戻す、NicoChatFilter の panelContext・動画の条件）。
const assert = require('assert');
const {execFileSync} = require('child_process');
const path = require('path');
const {createContext, run, beginSection} = require('../helpers/extractSource');

function load() {
  const c = createContext({console: {log() {}, error() {}, warn() {}, time() {}, timeEnd() {}}, window: {console: {warn() {}}},
    Config: {getValue: () => false}, _: {compact: a => a.filter(Boolean), debounce: f => f},
    textUtil: {escapeRegs: s => s.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')}});
  run(beginSection('src/NgCompositeRules.js') + '\nglobalThis.NgCompositeRules = NgCompositeRules;', c);
  run(beginSection('packages/ng-rules/src/generated/NgRulesV2.js') + '\nglobalThis.NgRulesV2 = NgRulesV2;', c);
  run(beginSection('packages/ng-rules/src/generated/NgPresets.js') +
    '\nglobalThis.NgPresets = NgPresets; globalThis.NgPresetController = NgPresetController; globalThis.NgMenu = NgMenu;', c);
  run(beginSection('packages/ng-rules/src/generated/NgPanel.js') + '\nglobalThis.NgPanelModel = NgPanelModel; globalThis.NgPanel = NgPanel;', c);
  run(beginSection('packages/lib/src/Emitter.js'), c);
  run(beginSection('packages/zenza/src/commentLayer/NicoChatFilter.js') + '\nglobalThis.NicoChatFilter = NicoChatFilter;', c);
  c.NgRulesV2.setRegexSafety((p, f) => c.NgCompositeRules.isSafeRegex(p, f));
  return c;
}
const plain = x => JSON.parse(JSON.stringify(x));
function mk(id, text, extra = {}) {
  const props = Object.assign({id, cmd: '', text, color: '#FFFFFF', size: 'medium', type: 'naka', opacity: 1, fork: 0,
    threadLabel: 'default', nicoru: 0, nicoruKnown: true, score: 0, userId: 'U' + id, vpos: 100}, extra);
  const o = {props};
  for (const k of Object.keys(props)) {Object.defineProperty(o, k, {get: () => props[k], set: v => {props[k] = v;}});}
  return o;
}
const hideRule = (id, value, extra = {}) => Object.assign({id, name: id, enabled: true, kind: 'hide',
  when: {mode: 'all', nodes: [{field: 'text', op: 'contains', value}]}}, extra);

describe('Task1160 NGモード（packages/ng-rules の NgPanel）', () => {
  const c = load();
  const {NgPresets, NgPresetController, NgPanelModel, NgRulesV2, NicoChatFilter} = c;

  it('生成した JavaScript が正本の TypeScript と同じ', () => {
    execFileSync(process.execPath, [path.join(__dirname, '../../packages/ng-rules/tools/build.mjs'), '--check'], {stdio: 'pipe'});
  });

  it('最初から入っているルール・ことば集・プリセットの並びも、直した中身を保存し直しても残す', () => {
    let store = NgPresets.createStore();
    const edited = {...store.rules.find(r => r.id === 'builtin:quiet-easy'), name: 'かんたんは隠す（直した）'};
    store = NgPresets.replaceRule(store, edited);
    store = NgPresets.moveRef(store, 'quiet', 'builtin:quiet-easy', -2);
    store = NgPresets.upsertList(store, {id: 'builtin:spoiler-words', entries: '犯人\n/真相.*/'});
    const again = NgPresets.normalize(plain(store));
    assert.strictEqual(again.rules.find(r => r.id === 'builtin:quiet-easy').name, 'かんたんは隠す（直した）');
    assert.strictEqual(again.presets.find(p => p.id === 'quiet').refs[0].ruleId, 'builtin:quiet-easy');
    assert.deepStrictEqual(plain(again.lists[0].entries), ['犯人', '/真相.*/']);
    const reset = NgPresets.resetBuiltin(NgPresets.resetBuiltin(again, 'rule', 'builtin:quiet-easy'), 'preset', 'quiet');
    assert.strictEqual(reset.rules.find(r => r.id === 'builtin:quiet-easy').name, 'かんたんコメントを隠す');
    assert.strictEqual(reset.presets.find(p => p.id === 'quiet').refs[0].ruleId, 'builtin:quiet-calm');
  });

  it('ルール・プリセット・ことば集の編集。最初から入っているもの・使っていることば集は消さない', () => {
    let store = NgPresets.createStore();
    store = NgPresets.addRule(store, hideRule('user:a', 'あ'), 'normal', 0);
    assert.deepStrictEqual(plain(store.presets[0].refs.map(r => r.ruleId)), ['user:a', '@v1']);
    store = NgPresets.addRef(store, 'spoiler', 'user:a', -1);
    assert.deepStrictEqual(plain(store.presets.find(p => p.id === 'spoiler').refs.map(r => r.ruleId)), ['builtin:spoiler-hide', 'user:a', '@v1']);
    store = NgPresets.setRefEnabled(store, 'normal', 'user:a', false);
    assert.strictEqual(store.presets[0].refs[0].enabled, false);
    assert.strictEqual(NgPresets.removeRule(store, 'builtin:quiet-easy'), store, '最初から入っているルールは消さない');
    store = NgPresets.removeRule(store, 'user:a');
    assert.ok(store.presets.every(p => p.refs.every(r => r.ruleId !== 'user:a')));
    const made = NgPresets.addPreset(store, '静かに見る', 'quiet');
    assert.strictEqual(made.preset.name, '静かに見る 2');
    assert.deepStrictEqual(plain(made.preset.refs), plain(store.presets.find(p => p.id === 'quiet').refs));
    store = NgPresets.updatePreset(made.store, made.preset.id, {sharedNgLevel: 'HIGH', keepMine: false, name: ' 夜 '});
    assert.strictEqual(store.presets.at(-1).name, '夜');
    assert.strictEqual(NgPresets.removePreset(store, 'quiet'), store, '最初から入っているプリセットは消さない');
    store = NgPresets.removePreset({...store, activePresetId: made.preset.id}, made.preset.id);
    assert.strictEqual(store.activePresetId, 'normal');
    store = NgPresets.upsertList(store, {name: '固有名詞', entries: ['ア', ' ', 'イ']});
    const list = store.lists.at(-1);
    assert.deepStrictEqual(plain(list.entries), ['ア', 'イ']);
    assert.strictEqual(NgPresets.upsertList(store, {name: '固有名詞', entries: []}), store, '同じ名前は作らない');
    assert.strictEqual(NgPresets.upsertList(store, {name: '{x}', entries: []}), store, '{ } を含む名前は作らない');
    store = NgPresets.addRule(store, {id: 'user:b', name: 'b', enabled: true, kind: 'hide',
      when: {mode: 'all', nodes: [{field: 'text', op: 'regex', value: '{固有名詞}$', flags: 'i'}]}}, 'normal');
    assert.deepStrictEqual(plain(NgPresets.listUsers(store, '固有名詞')), ['b']);
    assert.strictEqual(NgPresets.removeList(store, list.id), store, '使っている間は消さない');
    assert.ok(NgPresets.isValidStore(store));
  });

  it('通常でも自分のルールを入れたら新しい計算を使う。元に戻すは直前の保存の前に戻す', () => {
    const config = {enableFilter: true, sharedNgLevel: 'MID', 'ngComposite.rules': [], 'ngComposite.history': []};
    const applied = [];
    const ng = new NgPresetController({getConfig: k => config[k], setConfig: (k, v) => {config[k] = plain(v);}, applyFilter: s => applied.push(s)});
    assert.strictEqual(ng.apply().rules, null, '通常で今までのルールだけなら今まで通り');
    ng.saveStore(NgPresets.addRule(ng.store, hideRule('user:a', 'あ'), 'normal'));
    ng.saveStore(NgPresets.addRule(ng.store, hideRule('user:b', 'い'), 'normal'));
    assert.strictEqual(ng.historyCount, 2, '初めての保存も元に戻せる');
    assert.ok(Array.isArray(ng.apply().rules));
    assert.ok(ng.undo());
    assert.deepStrictEqual(plain(ng.store.presets[0].refs.map(r => r.ruleId)), ['user:a', '@v1']);
    assert.ok(ng.undo());
    assert.deepStrictEqual(plain(ng.store.presets[0].refs.map(r => r.ruleId)), ['@v1']);
    assert.strictEqual(ng.historyCount, 0);
    assert.ok(!ng.undo());
    ng.setActive('quiet');
    assert.strictEqual(ng.historyCount, 0, 'プリセットを選んだだけでは履歴に残さない');
  });

  function filterWith(rules, chats, options = {}) {
    const f = new NicoChatFilter(Object.assign({compositeRules: [], sharedNgLevel: 'HIGH', wordFilter: 'ばか', userIdFilter: 'Ubad', commandFilter: 'shita'}, options));
    if (rules) {f.setPresetRules(rules, options.lists || []);}
    f.setCompositeChatPool(chats, 'sm9');
    return f;
  }

  it('一覧の行：隠れた理由（NGワード・NGユーザー・NGコマンド・共有NG・ルール）、守る・見た目、件数', () => {
    const store = NgPresets.createStore();
    const {rules, lists} = NgPresets.rulesFor(store, 'craft', []);
    rules.push(hideRule('user:kusa', 'くさ'));
    const chats = [mk('1', 'ばかだな'), mk('2', 'ふつう', {userId: 'Ubad'}), mk('3', 'した', {cmd: 'shita'}),
      mk('4', 'こわい', {score: -5000}), mk('5', '職人', {score: -5000, cmd: 'mincho'}), mk('6', 'くさ'),
      mk('7', 'ああああああ'), mk('8', 'よい', {vpos: 9000})];
    const f = filterWith(rules, chats);
    f.applyFilter(chats);
    const a = NgPanelModel.analyze(f.panelContext(), rules, lists);
    const by = Object.fromEntries(a.rows.map(r => [r.text, r]));
    assert.strictEqual(by['ばかだな'].reason, 'NGワード「ばか」');
    assert.strictEqual(by['ふつう'].reason, 'NGユーザー');
    assert.strictEqual(by['した'].reason, 'NGコマンド「shita」');
    assert.strictEqual(by['こわい'].reason, '共有NG（スコア -5000）');
    assert.strictEqual(by['職人'].status, 'protected');
    assert.match(by['職人'].reason, /守る：装飾のあるコメントを守る/);
    assert.strictEqual(by['くさ'].status, 'hidden');
    assert.strictEqual(by['くさ'].reason, 'user:kusa');
    assert.strictEqual(by['ああああああ'].status, 'changed');
    assert.strictEqual(by['ああああああ'].opacity, 0.5);
    assert.strictEqual(by['よい'].status, 'shown');
    const n = NgPanelModel.counts(a.rows);
    assert.deepStrictEqual(plain(n), {all: 8, shown: 3, hidden: 5, legacy: 4, protected: 1, changed: 1, shared: 1});
    assert.strictEqual(a.hits.get('user:kusa'), 1);
    const s = NgPanelModel.stats(a, rules);
    assert.ok(s.zero.some(r => r.id === 'builtin:craft-nicoru'), '0件のルールが分かる');
    assert.deepStrictEqual(plain(s.legacy.map(x => x[0]).sort()), ['NGコマンド', 'NGユーザー', 'NGワード', '共有NG'].sort());
    // 絞り込み
    assert.strictEqual(NgPanelModel.filterRows(a.rows, {mode: 'hidden'}).length, 5);
    assert.deepStrictEqual(plain(NgPanelModel.filterRows(a.rows, {near: true, nearSec: 30, time: 90}).map(r => r.text)), ['よい']);
    assert.deepStrictEqual(plain(NgPanelModel.filterRows(a.rows, {query: 'NGユーザー'}).map(r => r.text)), ['ふつう']);
  });

  it('NGが切れている時・一時的に切った時はルールを使わない', () => {
    const config = {enableFilter: true, 'ngComposite.rules': []};
    const ng = new NgPresetController({getConfig: k => config[k], setConfig: (k, v) => {config[k] = v;}, applyFilter() {}});
    ng.setActive('quiet');
    assert.ok(NgPanelModel.effectiveRules(ng, [], {enabled: true}).rules.length > 0);
    ng.toggleTemporaryOff(true);
    assert.strictEqual(NgPanelModel.effectiveRules(ng, [], {enabled: true}).rules.length, 0);
    ng.toggleTemporaryOff(false);
    assert.strictEqual(NgPanelModel.effectiveRules(ng, [], {enabled: false}).off, true);
  });

  it('似た文をまとめ、選んだコメントから条件の候補を作る', () => {
    const rows = NgPanelModel.analyze({chats: [mk('1', 'ｗｗｗｗｗ', {vpos: 6100, cmd: '184 big'}), mk('2', 'wwwwwwww'), mk('3', 'WWW'), mk('4', '別')],
      legacyPredicate: () => true}, [], []).rows;
    const groups = NgPanelModel.groupSimilar(rows);
    assert.strictEqual(groups[0].rows.length, 3);
    const cands = NgPanelModel.candidates(rows[0], rows);
    const labels = cands.map(x => x.label);
    assert.ok(labels.includes('本文が「ｗｗｗｗｗ」と同じ'));
    assert.ok(labels.includes('同じ文字が5回以上続く'));
    assert.ok(labels.includes('このユーザー（1件）'));
    assert.ok(labels.includes('184（匿名）のコメント'));
    assert.ok(labels.includes('コマンドに「big」を含む'));
    assert.ok(labels.includes('0:56〜1:06の間'));
    for (const cand of cands) {
      const rule = NgPanelModel.ruleFromBuilder(Object.assign(NgPanelModel.emptyBuilder(), {name: cand.label, conds: cand.conds}));
      assert.strictEqual(NgRulesV2.ruleError(rule, []), null, cand.label);
    }
  });

  it('組み立て欄：試しの差（＋隠れる／−出る）と、保存したルールの読み戻し', () => {
    const chats = [mk('1', 'ネタバレだ'), mk('2', 'ふつう'), mk('3', '犯人は', {fork: 1})];
    const ctx = {chats, legacyPredicate: () => true};
    const base = NgPanelModel.analyze(ctx, [], []);
    const b = Object.assign(NgPanelModel.emptyBuilder(), {name: 'ネタバレ', conds: [{field: 'text', op: 'list', value: 'ネタバレ語'}]});
    const rule = NgPanelModel.ruleFromBuilder(b);
    assert.strictEqual(rule.unless.nodes[0].value, 'owner', '投稿者のコメントは除く（初期オン）');
    const lists = NgPresets.builtinLists();
    const trial = NgPanelModel.analyze(ctx, NgPanelModel.trialRules([], rule), lists);
    const d = NgPanelModel.diff(base.rows, trial.rows);
    assert.strictEqual(d.hide, 1);
    assert.strictEqual(d.show, 0);
    assert.strictEqual(trial.hits.get(rule.id), 1);
    assert.match(NgPanelModel.describeRule(rule), /本文がことば集「ネタバレ語」のどれかを含む、ただし 種類が「投稿者」と同じ は除く → 隠す/);
    assert.strictEqual(NgPanelModel.highlight('<ネタバレ>', b.conds, lists), '&lt;<mark>ネタバレ</mark>&gt;');
    // 読み戻し
    const back = NgPanelModel.builderFromRule(rule);
    assert.deepStrictEqual(plain(NgPanelModel.ruleFromBuilder(back)), plain(rule));
    const change = NgPanelModel.ruleFromBuilder(Object.assign(NgPanelModel.emptyBuilder(), {id: 'r', name: 'x', kind: 'change',
      conds: [{field: 'text', op: 'regex', value: '中国', flags: 'i'}],
      effects: {useOpacity: true, opacity: 40, size: true, color: false, useMask: false, mask: '', useReplace: true, replace: {pattern: '(中国)', replacement: '[$1]', regex: true}}}));
    assert.strictEqual(NgRulesV2.ruleError(change, []), null);
    assert.deepStrictEqual(plain(change.effects.map(e => e.type)), ['replace', 'size', 'opacity']);
    assert.deepStrictEqual(plain(NgPanelModel.ruleFromBuilder(NgPanelModel.builderFromRule(change))), plain(change));
    // 入れ子のまとまりは保ったまま
    const nested = {id: 'n', name: 'n', enabled: true, kind: 'hide', when: {mode: 'any', nodes: [{mode: 'all', nodes: [{field: 'text', op: 'contains', value: 'a'}]}]}};
    const nb = NgPanelModel.builderFromRule(nested);
    assert.ok(nb.complex);
    nb.name = '直した';
    assert.deepStrictEqual(plain(NgPanelModel.ruleFromBuilder(nb).when), plain(nested.when));
  });

  it('フィルターに動画の条件を渡すと、タグ・終わりまでの秒数の条件が効く', () => {
    const rules = [{id: 't', name: 't', enabled: true, kind: 'hide', when: {mode: 'all', nodes: [{field: 'videoTag', op: 'equals', value: 'ゲーム'}, {field: 'timeFromEnd', op: 'lte', value: '60'}]}}];
    const chats = [mk('1', '終盤', {vpos: 55000}), mk('2', '序盤', {vpos: 1000})];
    const f = filterWith(rules, chats);
    assert.strictEqual(f.applyFilter(chats).length, 2, '動画の条件が無い時は当てはまらない');
    let pool = 0;
    f.on('poolChange', () => pool++);
    f.setVideoContext({tags: ['ゲーム', '実況']}, 600);
    assert.deepStrictEqual(plain(f.applyFilter(chats).map(x => x.text)), ['序盤']);
    const a = NgPanelModel.analyze(f.panelContext(), rules, []);
    assert.deepStrictEqual(plain(a.rows.filter(r => !r.visible).map(r => r.text)), ['終盤']);
    f.setCompositeChatPool(chats, 'sm9');
    assert.strictEqual(pool, 1, 'コメントの集まりが変わったら知らせる');
  });
});
