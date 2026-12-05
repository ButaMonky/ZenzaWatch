'use strict';
// Task1159: 複合NG v2 第2段（packages/ng-rules の NgPresets）。プリセット・タグでの自動切り替え・一時的に全部切る・
// 共有NGを「守る」で守る・NG ボタンのメニュー。
const assert = require('assert');
const {execFileSync} = require('child_process');
const path = require('path');
const {createContext, run, beginSection} = require('../helpers/extractSource');

function load() {
  const ctx = createContext({window: {console: {warn() {}}}});
  run(beginSection('packages/ng-rules/src/generated/NgRulesV2.js') + '\nglobalThis.NgRulesV2 = NgRulesV2;', ctx);
  run(beginSection('packages/ng-rules/src/generated/NgPresets.js') +
    '\nglobalThis.NgPresets = NgPresets; globalThis.NgPresetController = NgPresetController; globalThis.NgMenu = NgMenu;', ctx);
  run(beginSection('src/NgCompositeRules.js') + '\nglobalThis.NgCompositeRules = NgCompositeRules;', ctx);
  ctx.NgRulesV2.setRegexSafety((p, f) => ctx.NgCompositeRules.isSafeRegex(p, f));
  return ctx;
}
const plain = x => JSON.parse(JSON.stringify(x));
const chat = (no, text, extra = {}) => Object.assign({no, text, cmd: '', userId: 'u' + no, fork: 0, vpos: no * 100, score: 0, nicoru: 0}, extra);

describe('Task1159 NGのプリセット（packages/ng-rules）', () => {
  const {NgPresets, NgPresetController, NgMenu, NgRulesV2} = load();

  it('生成した JavaScript が正本の TypeScript と同じ', () => {
    execFileSync(process.execPath, [path.join(__dirname, '../../packages/ng-rules/tools/build.mjs'), '--check'], {stdio: 'pipe'});
  });

  it('最初のプリセットは 通常・静かに見る・ネタバレ防止・職人コメントを残す。ルールはすべて正しい', () => {
    const store = NgPresets.createStore();
    assert.deepStrictEqual(plain(store.presets.map(p => p.name)), ['通常', '静かに見る', 'ネタバレ防止', '職人コメントを残す']);
    for (const rule of store.rules) {assert.strictEqual(NgRulesV2.ruleError(rule, store.lists), null, rule.id);}
    assert.ok(NgPresets.isValidStore(store));
    assert.ok(NgPresets.isValidStore(null));
    assert.ok(!NgPresets.isValidStore({version: 9}));
  });

  it('壊れた保存値は直し、選んでいたプリセットと自分で足したものは残す', () => {
    const store = NgPresets.normalize({version: 1, activePresetId: 'spoiler', presets: [{id: 'spoiler', name: 'ネタバレ防止', refs: []}, {bad: 1}],
      rules: [{id: 'mine', name: 'x', enabled: true, kind: 'hide', when: {mode: 'all', nodes: [{field: 'text', op: 'contains', value: 'a'}]}}, {id: 'broken'}],
      lists: 'x'});
    assert.strictEqual(store.activePresetId, 'spoiler');
    assert.ok(store.rules.some(r => r.id === 'mine'));
    assert.ok(!store.rules.some(r => r.id === 'broken'));
    assert.strictEqual(store.presets.length, 4);
    // Task1160（第3段）から、最初から入っているプリセットの並びも利用者が直したものを残す（初期化はNGモードから）
    assert.strictEqual(store.presets.find(p => p.id === 'spoiler').refs.length, 0, '保存した並びを残す');
  });

  it('タグでの自動切り替え：上の行ほど優先、知らない名前の行は無視、大文字小文字は区別しない', () => {
    const presets = NgPresets.createStore().presets;
    const rules = NgPresets.parseTagRules('ネタバレ防止: ゲーム 実況プレイ動画\n無い名前: ゲーム\n静かに見る：Vocaloid ゲーム', presets);
    assert.deepStrictEqual(plain(rules), [{presetId: 'spoiler', tags: ['ゲーム', '実況プレイ動画']}, {presetId: 'quiet', tags: ['Vocaloid', 'ゲーム']}]);
    assert.deepStrictEqual(plain(NgPresets.pickByTags(rules, ['音楽', 'vocaloid'])), {presetId: 'quiet', tag: 'Vocaloid'});
    assert.deepStrictEqual(plain(NgPresets.pickByTags(rules, ['ゲーム'])), {presetId: 'spoiler', tag: 'ゲーム'});
    assert.strictEqual(NgPresets.pickByTags(rules, ['料理']), null);
  });

  it('プリセットのルール：自分のコメントを守るルールが先頭、@v1 は上級者設定の複合NG', () => {
    const v1 = [{id: 'v', name: 'v', enabled: true, scope: 'any', phase: 'after', stopOnMatch: false, exemptNicoru: false, nicoruMin: 0,
      unknownPolicy: 'evaluate', keepProtectedOnAuthorHide: false, action: 'hide', pattern: '', replacement: '', regexReplace: false,
      flags: 'g', strip: [], normalizeColor: 'keep', normalizeSize: 'keep', dim: 50, mask: '',
      conditions: {id: 'g', kind: 'group', mode: 'all', nodes: [{id: 'n', field: 'text', cmp: 'contains', value: 'NG', not: false}]}}];
    const {rules} = NgPresets.rulesFor(NgPresets.createStore(), 'spoiler', v1);
    assert.deepStrictEqual(plain(rules.map(r => r.id)), ['preset:keep-mine', 'builtin:spoiler-hide', 'v']);
  });

  it('ネタバレ防止で隠れ、自分と投稿者のコメントは残る。共有NGは「守る」で守れる', () => {
    const store = NgPresets.createStore();
    const spoiler = NgPresets.rulesFor(store, 'spoiler', []);
    const program = NgRulesV2.compile(spoiler.rules, spoiler.lists);
    assert.deepStrictEqual(plain(program.errors), []);
    const chats = [chat(1, '犯人はこいつ'), chat(2, '犯人はこいつ', {isMine: true}), chat(3, '犯人は…', {fork: 1}), chat(4, 'うぽつ')];
    const out = NgRulesV2.evaluate(chats, program);
    assert.deepStrictEqual(plain([...out.results.values()].map(s => s.visible)), [false, true, true, true]);
    const craft = NgPresets.rulesFor(store, 'craft', []);
    const c2 = [chat(1, 'すごい', {cmd: 'mincho', score: -5000}), chat(2, 'すごい', {score: -5000})];
    const out2 = NgRulesV2.evaluate(c2, NgRulesV2.compile(craft.rules, craft.lists), {sharedPredicate: s => !(s.score <= -1000)});
    assert.deepStrictEqual(plain([...out2.results.values()].map(s => s.visible)), [true, false]);
  });

  it('切り替えの係：選ぶ・次へ・タグで自動・一時的に全部切る・開き直すと戻る・履歴', () => {
    const config = {enableFilter: true, sharedNgLevel: 'HIGH', 'ngComposite.store': null, 'ngComposite.history': [],
      'ngComposite.presetTags': 'ネタバレ防止: ゲーム', 'ngComposite.rules': [], 'ngComposite.engineV2': false};
    const applied = [], notes = [];
    const ng = new NgPresetController({getConfig: k => config[k], setConfig: (k, v) => {config[k] = v;},
      applyFilter: s => applied.push(s), notify: t => notes.push(t)});
    let state = ng.apply();
    assert.strictEqual(state.rules, null, '通常で新しい計算がオフなら、今まで通りの計算');
    assert.strictEqual(state.sharedNgLevel, 'HIGH');
    ng.setActive('quiet');
    assert.strictEqual(config['ngComposite.store'].activePresetId, 'quiet');
    assert.strictEqual(applied.at(-1).sharedNgLevel, 'MID');
    assert.ok(applied.at(-1).rules.length > 0);
    ng.setActive('normal');
    // Task1160：プリセットを選んだだけでは「元に戻す」の履歴に残さない
    assert.strictEqual(config['ngComposite.history'].length, 0);
    ng.onVideo(['ゲーム', '実況']);
    assert.strictEqual(ng.effectivePreset.id, 'spoiler');
    assert.match(notes.at(-1), /ネタバレ防止.*タグ：ゲーム/);
    ng.toggleTemporaryOff();
    assert.strictEqual(applied.at(-1).enabled, false);
    ng.onVideo(['料理']);
    assert.strictEqual(applied.at(-1).enabled, true);
    assert.strictEqual(ng.effectivePreset.id, 'normal');
    ng.next();
    assert.strictEqual(ng.effectivePreset.id, 'quiet');
    const html = NgMenu.html(ng.menuState(12));
    assert.match(html, /data-command="ng-preset" data-param="quiet"/);
    assert.match(html, /隠れているコメント：12件/);
    assert.match(html, /data-command="ng-toggleTemporaryOff"/);
  });
});

describe('Task1159 NicoChatFilter にプリセットのルールを渡す', () => {
  function setup(sharedNgLevel = 'HIGH') {
    const c = createContext({console: {log() {}, error() {}, warn() {}, time() {}, timeEnd() {}}, window: {console: {warn() {}}},
      Config: {getValue: () => false}, _: {compact: a => a.filter(Boolean), debounce: f => f},
      textUtil: {escapeRegs: s => s.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')}});
    run(beginSection('src/NgCompositeRules.js'), c);
    run(beginSection('packages/ng-rules/src/generated/NgRulesV2.js'), c);
    run(beginSection('packages/ng-rules/src/generated/NgPresets.js') + '\nglobalThis.NgPresets = NgPresets;', c);
    run(beginSection('packages/lib/src/Emitter.js'), c);
    run(beginSection('packages/zenza/src/commentLayer/NicoChatFilter.js'), c);
    c.level = sharedNgLevel;
    run('globalThis.filter=new NicoChatFilter({compositeRules:[],sharedNgLevel:level});', c);
    return c;
  }
  function mk(id, text, extra = {}) {
    const props = Object.assign({id, cmd: '', text, color: '#FFFFFF', size: 'medium', type: 'naka', opacity: 1, fork: 0,
      threadLabel: 'default', nicoru: 0, nicoruKnown: true, score: 0, userId: 'U' + id, vpos: 100}, extra);
    const o = {props};
    for (const k of Object.keys(props)) {Object.defineProperty(o, k, {get: () => props[k], set: v => {props[k] = v;}});}
    return o;
  }
  it('プリセットのルールで隠し、守ったものは共有NGでも出す。隠れた数が分かる', () => {
    const c = setup('HIGH');
    const {rules, lists} = c.NgPresets.rulesFor(c.NgPresets.createStore(), 'craft', []);
    c.filter.setPresetRules(rules, lists);
    const data = [mk('a', 'ふつう', {score: -5000}), mk('b', '職人', {score: -5000, cmd: 'mincho'}), mk('c', 'よい')];
    c.filter.setCompositeChatPool(data, 'sm9');
    assert.deepStrictEqual(c.filter.applyFilter(data).map(x => x.text), ['職人', 'よい']);
    assert.strictEqual(c.filter.hiddenCount, 1);
    c.filter.setPresetRules(null);
    assert.deepStrictEqual(c.filter.applyFilter(data).map(x => x.text), ['よい'], 'プリセットを外すと今まで通り');
  });
});
