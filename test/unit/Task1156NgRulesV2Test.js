'use strict';
// Task1156: 複合NG v2 の計算（packages/ng-rules）。守る→隠す→見た目の順、ただし欄、全部隠す、
// 動画全体の数、ことば集、有効期限、v1 からの移し替えと、v1 と同じ結果になることを確かめる。
const assert = require('assert');
const {execFileSync} = require('child_process');
const path = require('path');
const {createContext, run, beginSection, loadClass} = require('../helpers/extractSource');

function load() {
  const ctx = createContext({window: {console: {warn() {}}}});
  run(beginSection('packages/ng-rules/src/generated/NgRulesV2.js') + '\nglobalThis.NgRulesV2 = NgRulesV2;', ctx);
  run(beginSection('src/NgCompositeRules.js') + '\nglobalThis.NgCompositeRules = NgCompositeRules;', ctx);
  ctx.NgRulesV2.setRegexSafety((p, f) => ctx.NgCompositeRules.isSafeRegex(p, f));
  return ctx;
}
const chat = (no, text, extra = {}) => Object.assign({no, text, cmd: '', userId: 'u' + no, fork: 0, vpos: no * 100,
  props: {}, nicoru: 0}, extra);
const cond = (field, op, value, extra = {}) => Object.assign({field, op, value}, extra);
const rule = (id, kind, nodes, extra = {}) => Object.assign({id, name: id, enabled: true, kind, when: {mode: 'all', nodes}}, extra);
const visible = out => [...out.results].filter(([, s]) => s.visible).map(([, s]) => s.text);
const plain = x => JSON.parse(JSON.stringify(x));

describe('Task1156 複合NG v2（packages/ng-rules）', () => {
  const {NgRulesV2, NgCompositeRules} = load();

  it('生成した JavaScript が正本の TypeScript と同じ', () => {
    execFileSync(process.execPath, [path.join(__dirname, '../../packages/ng-rules/tools/build.mjs'), '--check'], {stdio: 'pipe'});
  });

  it('守る→隠す→見た目の順。守ったものは隠さず、隠れたものは見た目を変えない', () => {
    const chats = [chat(1, 'うぽつ'), chat(2, 'ネタバレ犯人', {fork: 1}), chat(3, 'ネタバレだよ'), chat(4, 'ｗｗｗｗｗ', {cmd: 'big red'})];
    const program = NgRulesV2.compile([
      rule('hideSpoiler', 'hide', [cond('text', 'contains', 'ネタバレ')]),
      rule('owner', 'protect', [cond('fork', 'equals', 'owner')]),
      rule('calm', 'change', [cond('repeat', 'gte', '5')], {effects: [{type: 'size', to: 'medium'}, {type: 'color', to: 'white'}, {type: 'opacity', percent: 50}]})
    ]);
    assert.deepStrictEqual(plain(program.errors), []);
    const out = NgRulesV2.evaluate(chats, program);
    assert.deepStrictEqual(visible(out), ['うぽつ', 'ネタバレ犯人', 'ｗｗｗｗｗ']);
    const calm = out.results.get(chats[3]);
    assert.strictEqual(calm.cmd, '');
    assert.strictEqual(calm.size, 'medium');
    assert.strictEqual(calm.color, '#FFFFFF');
    assert.strictEqual(calm.opacity, 0.5);
    assert.strictEqual(out.results.get(chats[1]).protectedBy, 'owner');
    assert.strictEqual(out.results.get(chats[2]).hiddenBy, 'hideSpoiler');
    assert.strictEqual(out.hits.get('hideSpoiler'), 1);
  });

  it('ただし欄・入れ子のまとまり（どれか／すべて／どれでもない）', () => {
    const chats = [chat(1, '中国人と日本人'), chat(2, 'ふつう', {cmd: 'shita'}), chat(3, '日本人'), chat(4, 'big', {cmd: 'big', fork: 1})];
    const program = NgRulesV2.compile([rule('r', 'hide', [{mode: 'any', nodes: [
      {mode: 'all', nodes: [cond('text', 'contains', '中国人'), cond('text', 'contains', '日本人')]},
      {mode: 'any', nodes: [cond('cmd', 'contains', 'big'), cond('cmd', 'contains', 'shita')]}
    ]}], {unless: {mode: 'all', nodes: [cond('fork', 'equals', 'owner')]}})]);
    assert.deepStrictEqual(visible(NgRulesV2.evaluate(chats, program)), ['日本人', 'big']);
    const none = NgRulesV2.compile([rule('n', 'hide', [{mode: 'none', nodes: [cond('text', 'contains', '日本人')]}])]);
    assert.deepStrictEqual(visible(NgRulesV2.evaluate(chats, none)), ['中国人と日本人', '日本人']);
  });

  it('当てはまった人のコメントを全部隠す', () => {
    const chats = [chat(1, '謝罪しろ', {userId: 'x'}), chat(2, 'こんにちは', {userId: 'x'}), chat(3, 'こんにちは', {userId: 'y'})];
    const program = NgRulesV2.compile([rule('a', 'hide', [cond('text', 'regex', '謝罪')], {hideAuthor: true})]);
    const out = NgRulesV2.evaluate(chats, program);
    assert.deepStrictEqual(visible(out), ['こんにちは']);
    assert.deepStrictEqual([...out.authorMatches.get('a')], ['x']);
  });

  it('動画全体の数（同じ文・同じ人・混み具合）', () => {
    const chats = [chat(1, '草', {userId: 'a'}), chat(2, '草', {userId: 'a'}), chat(3, '草', {userId: 'b'}), chat(30, 'いいね', {userId: 'a'})];
    const same = NgRulesV2.compile([rule('s', 'hide', [cond('sameText', 'gte', '3')])]);
    assert.deepStrictEqual(visible(NgRulesV2.evaluate(chats, same)), ['いいね']);
    const user = NgRulesV2.compile([rule('u', 'hide', [cond('userComments', 'gte', '3')])]);
    assert.deepStrictEqual(visible(NgRulesV2.evaluate(chats, user)), ['草']);
    const dense = NgRulesV2.compile([rule('d', 'change', [cond('density', 'gte', '3', {window: 2})], {effects: [{type: 'opacity', percent: 20}]})]);
    const out = NgRulesV2.evaluate(chats, dense);
    assert.deepStrictEqual([...out.results.values()].map(s => s.opacity), [0.2, 0.2, 0.2, 1]);
  });

  it('ことば集（条件のlist・正規表現の中の{名前}）と置き換えの $1', () => {
    const lists = [{id: 'l', name: 'ネタバレ語', entries: ['犯人', '黒幕', '/2周目|二週目/']}];
    const chats = [chat(1, '犯人はこいつ'), chat(2, '二週目です'), chat(3, '黒幕？'), chat(4, '中国人に謝罪')];
    const program = NgRulesV2.compile([
      rule('l', 'hide', [cond('text', 'list', 'ネタバレ語')]),
      rule('r', 'change', [cond('text', 'regex', '^{ネタバレ語}')], {effects: [{type: 'mask', text: '伏せ'}]}),
      rule('p', 'change', [cond('text', 'contains', '謝罪')], {effects: [{type: 'replace', regex: true, pattern: '(中国人)に謝罪', replacement: '$1に〇〇'}]})
    ], lists);
    assert.deepStrictEqual(plain(program.errors), []);
    const out = NgRulesV2.evaluate(chats, program);
    assert.deepStrictEqual(visible(out), ['中国人に〇〇']);
    assert.ok(/ことば集「無い」がありません/.test(NgRulesV2.ruleError(rule('x', 'hide', [cond('text', 'list', '無い')]), lists)));
  });

  it('有効期限が過ぎたルールは使わない。正しくないルールは外して理由を返す', () => {
    const chats = [chat(1, 'a')];
    const program = NgRulesV2.compile([
      rule('old', 'hide', [cond('text', 'contains', 'a')], {expiresAt: 1000}),
      rule('bad', 'hide', [cond('text', 'regex', '(a')]),
      rule('heavy', 'hide', [cond('text', 'regex', '(a+)+$')])
    ], [], {now: 2000});
    assert.strictEqual(NgRulesV2.evaluate(chats, program), null);
    assert.deepStrictEqual(plain(program.errors.map(e => e.ruleId)), ['bad', 'heavy']);
    assert.ok(/書き方に誤り/.test(program.errors[0].message));
    assert.ok(/時間がかかりすぎる/.test(program.errors[1].message));
  });

  it('見た目の追加の効果（長文を切る・改行を消す・コマンドを外す）', () => {
    const chats = [chat(1, 'あいうえおかきくけこ\nさしすせそ', {cmd: 'ue red'})];
    const program = NgRulesV2.compile([rule('c', 'change', [cond('length', 'gte', '5')], {effects: [
      {type: 'removeNewlines'}, {type: 'truncate', length: 12}, {type: 'stripCommands', commands: ['red']}]})]);
    const s = NgRulesV2.evaluate(chats, program).results.get(chats[0]);
    assert.strictEqual(s.text, 'あいうえおかきくけこ さ…');
    assert.strictEqual(s.cmd, 'ue');
    assert.strictEqual(s.color, '#FFFFFF');
  });

  it('v1 のルールを移すと、順番が関係しない組み合わせでは v1 と同じ結果になる', () => {
    const base = {enabled: true, scope: 'any', phase: 'after', stopOnMatch: false, exemptNicoru: false, nicoruMin: 0,
      unknownPolicy: 'evaluate', keepProtectedOnAuthorHide: false, pattern: '', replacement: '', mask: '', regexReplace: false,
      flags: 'g', strip: [], normalizeColor: 'keep', normalizeSize: 'keep', dim: 50};
    const group = (id, nodes, mode = 'all') => ({id, kind: 'group', mode, nodes});
    const node = (id, field, cmp, value, not = false) => ({id, field, cmp, value, not});
    const v1 = [
      Object.assign({}, base, {id: 'h', name: 'h', action: 'hide', conditions: group('g1', [node('n1', 'text', 'regex', '中国|日本人')])}),
      Object.assign({}, base, {id: 'a', name: 'a', action: 'hideAuthor', scope: 'normal', conditions: group('g2', [node('n2', 'text', 'contains', '荒らし')])}),
      Object.assign({}, base, {id: 'n', name: 'n', action: 'normalize', normalizeSize: 'medium', normalizeColor: 'white',
        exemptNicoru: true, nicoruMin: 5, conditions: group('g3', [node('n3', 'cmd', 'contains', 'big'), node('n4', 'cmd', 'contains', 'red')], 'any')}),
      Object.assign({}, base, {id: 'd', name: 'd', action: 'dim', dim: 30, conditions: group('g4', [node('n5', 'nicoru', 'lte', '0')])})
    ];
    assert.ok(NgCompositeRules.validate(v1));
    const chats = [
      chat(1, '中国の話'), chat(2, '荒らしです', {userId: 'z'}), chat(3, 'またね', {userId: 'z'}),
      chat(4, 'すごい', {cmd: 'big red', nicoru: 10}), chat(5, 'すごい', {cmd: 'big red', nicoru: 1}),
      chat(6, 'ふつう', {nicoru: 0}), chat(7, '荒らし', {userId: 'w', fork: 1})
    ];
    const legacy = s => s.text !== 'ふつう';
    const a = NgCompositeRules.projectWithMeta(chats, v1, legacy);
    const b = NgRulesV2.evaluate(chats, NgRulesV2.compile(NgRulesV2.fromV1(v1)), {legacyPredicate: legacy});
    for (const c of chats) {
      const x = a.results.get(c), y = b.results.get(c);
      for (const key of ['visible', 'text', 'cmd', 'color', 'size', 'opacity']) {
        assert.strictEqual(y[key], x[key], `${c.text} の ${key}`);
      }
    }
    assert.deepStrictEqual([...b.authorMatches.get('a')], [...a.authorMatches.get('a')]);
  });
});

describe('Task1156 NicoChatFilter で v2 の計算を使う', () => {
  function setup(rules, useEngineV2) {
    const c = createContext({console: {log() {}, error() {}, warn() {}, time() {}, timeEnd() {}},
      window: {console: {warn() {}}},
      Config: {getValue: () => false}, _: {compact: a => a.filter(Boolean), debounce: f => f},
      textUtil: {escapeRegs: s => s.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')}});
    run(beginSection('src/NgCompositeRules.js'), c);
    run(beginSection('packages/ng-rules/src/generated/NgRulesV2.js'), c);
    run(beginSection('packages/lib/src/Emitter.js'), c);
    run(beginSection('packages/zenza/src/commentLayer/NicoChatFilter.js'), c);
    c.rules = JSON.parse(JSON.stringify(rules));
    c.useV2 = useEngineV2;
    run('globalThis.filter=new NicoChatFilter({compositeRules:rules,sharedNgLevel:"NONE",useEngineV2:useV2});', c);
    return c.filter;
  }
  const v1 = (id, action, nodes, more = {}) => Object.assign({id, name: id, enabled: true, scope: 'any', phase: 'after',
    stopOnMatch: false, conditions: {id: id + 'g', kind: 'group', mode: 'all', nodes}, exemptNicoru: false, nicoruMin: 0,
    unknownPolicy: 'evaluate', keepProtectedOnAuthorHide: false, action, pattern: '', replacement: '', regexReplace: false,
    flags: 'g', strip: [], normalizeColor: 'keep', normalizeSize: 'keep', dim: 50, mask: ''}, more);
  function mk(id, text, cmd = '', userId = 'A') {
    const props = {id, cmd, text, color: '#FFFFFF', size: cmd.includes('big') ? 'big' : 'medium', type: 'naka', opacity: 1,
      fork: 0, threadLabel: 'default', nicoru: 0, nicoruKnown: true, score: 0, userId, vpos: 100};
    return {props, get text() {return props.text}, set text(v) {props.text = v},
      get cmd() {return props.cmd}, get color() {return props.color}, get size() {return props.size}, get type() {return props.type},
      get opacity() {return props.opacity}, get userId() {return props.userId}, get fork() {return props.fork},
      get nicoru() {return props.nicoru}, get nicoruKnown() {return props.nicoruKnown}, get score() {return props.score},
      get vpos() {return props.vpos}, get threadLabel() {return props.threadLabel}};
  }
  const rules = [
    v1('h', 'hide', [{id: 'n1', field: 'text', cmp: 'contains', value: 'NG', not: false}]),
    v1('d', 'normalize', [{id: 'n2', field: 'cmd', cmp: 'contains', value: 'big', not: false}], {normalizeSize: 'medium'})
  ];
  for (const useV2 of [false, true]) {
    it(useV2 ? '新しい計算' : '今までの計算', () => {
      const filter = setup(rules, useV2);
      assert.strictEqual(filter.useEngineV2, useV2);
      const data = [mk('a', 'NGです'), mk('b', 'おおきい', 'big'), mk('c', 'ふつう')];
      filter.setCompositeChatPool(data, 'sm9');
      assert.deepStrictEqual(filter.applyFilter(data).map(c => c.text), ['おおきい', 'ふつう']);
      assert.strictEqual(data[1].props.size, 'medium');
      assert.strictEqual(data[1].props.cmd, '');
    });
  }
  it('設定を切り替えると、その場で計算をやり直す', () => {
    const filter = setup(rules, false);
    const data = [mk('a', 'NGです'), mk('b', 'おおきい', 'big')];
    filter.setCompositeChatPool(data, 'sm9');
    filter.useEngineV2 = true;
    assert.deepStrictEqual(filter.applyFilter(data).map(c => c.text), ['おおきい']);
    assert.ok(filter._compositeV2, '新しい計算の組み立てができている');
  });
});
