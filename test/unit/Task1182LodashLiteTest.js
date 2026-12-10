'use strict';
// Task1182: 外部の lodash を外して同梱した ZenzaLodash が、本物の lodash 4 と同じ結果を返すことを確かめる。
// debounce / throttle は仮の時計（setTimeout と Date.now を差し替えた vm）で、呼び出しの時刻と引数・this を比べる。

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const v8 = require('v8');
// vm の中と外で配列の原型が違うので、比べる前に同じ世界へ写す
const same = value => v8.deserialize(v8.serialize(value));

const root = path.join(__dirname, '../..');
const liteSource = fs.readFileSync(path.join(root, 'packages/lib/src/infra/lodashLite.js'), 'utf8')
  .split('//===BEGIN===')[1].split('//===END===')[0];
const lodashSource = fs.readFileSync(require.resolve('lodash/lodash.js'), 'utf8');

// 仮の時計つきの箱を作り、その中で lite と lodash を両方読み込む
function makeClock() {
  let now = 0, seq = 0;
  const timers = new Map();
  const sandbox = {
    Date: {now: () => now},
    setTimeout: (fn, ms) => { const id = ++seq; timers.set(id, {at: now + Math.max(0, +ms || 0), fn, seq: id}); return id; },
    clearTimeout: id => { timers.delete(id); },
    console
  };
  sandbox.window = sandbox; sandbox.self = sandbox; sandbox.global = sandbox;
  const ctx = vm.createContext(sandbox);
  const advance = to => {
    for (;;) {
      const next = [...timers.entries()].filter(([, t]) => t.at <= to).sort((a, b) => a[1].at - b[1].at || a[1].seq - b[1].seq)[0];
      if (!next) { break; }
      timers.delete(next[0]);
      now = next[1].at;
      next[1].fn();
    }
    now = to;
  };
  return {ctx, advance};
}

function loadBoth() {
  const clock = makeClock();
  const lite = vm.runInContext(liteSource + '\nZenzaLodash;', clock.ctx);
  vm.runInContext('var module = {exports: {}}, exports = module.exports;\n' + lodashSource, clock.ctx);
  const real = vm.runInContext('module.exports', clock.ctx);
  return {lite, real, clock};
}

// 呼び出し予定（時刻と引数）を流して、実際に呼ばれた時刻・引数・this・戻り値を記録する
function trace(kind, impl, options, script, extra) {
  const {clock} = extra;
  const log = [];
  let t = 0;
  const fn = impl[kind](function (...args) { log.push({t: clock.ctxNow(), args, self: this && this.name}); return args[0]; }, 100, options);
  const results = [];
  for (const step of script) {
    clock.advance(step.at);
    t = step.at;
    if (step.call !== undefined) { results.push(fn.call({name: 'ctx' + step.call}, step.call)); }
    if (step.cancel) { fn.cancel(); }
    if (step.flush) { results.push(fn.flush()); }
  }
  clock.advance(t + 1000);
  return {log, results};
}

describe('Task1182 同梱 lodash（ZenzaLodash）', () => {
  const scripts = [
    [{at: 0, call: 1}],
    [{at: 0, call: 1}, {at: 50, call: 2}, {at: 90, call: 3}],
    [{at: 0, call: 1}, {at: 50, call: 2}, {at: 120, call: 3}, {at: 160, call: 4}, {at: 350, call: 5}],
    [{at: 0, call: 1}, {at: 30, call: 2}, {at: 60, call: 3}, {at: 90, call: 4}, {at: 120, call: 5}, {at: 150, call: 6}, {at: 180, call: 7}, {at: 210, call: 8}, {at: 240, call: 9}],
    [{at: 0, call: 1}, {at: 40, cancel: true}, {at: 60, call: 2}],
    [{at: 0, call: 1}, {at: 40, flush: true}, {at: 60, call: 2}, {at: 70, flush: true}],
    [{at: 0, call: 1}, {at: 100, call: 2}, {at: 200, call: 3}, {at: 300, call: 4}],
  ];
  const optionSets = [undefined, {leading: true}, {trailing: false}, {leading: true, trailing: false}, {maxWait: 150}, {leading: false}];

  for (const kind of ['debounce', 'throttle']) {
    optionSets.forEach((options, oi) => {
      scripts.forEach((script, si) => {
        if (kind === 'throttle' && options && 'maxWait' in options) { return; }
        it(`${kind} options#${oi} script#${si} は lodash と同じ時刻・引数・this で呼ぶ`, () => {
          const a = loadBoth(), b = loadBoth();
          const withNow = x => Object.assign(x.clock, {ctxNow: () => vm.runInContext('Date.now()', x.clock.ctx)});
          const lite = trace(kind, a.lite, options, script, {clock: withNow(a)});
          const real = trace(kind, b.real, options, script, {clock: withNow(b)});
          assert.deepStrictEqual(lite, real);
        });
      });
    });
  }

  it('配列・型判定などの関数が lodash と同じ結果を返す', () => {
    const {lite, real} = loadBoth();
    const cases = [
      ['isNumber', [1], [NaN], ['1'], [null], [undefined], [new Number(2)]],
      ['isBoolean', [true], [false], [0], ['true'], [new Boolean(false)]],
      ['isFunction', [() => 1], [class X {}], [{}], [null]],
      ['isObject', [{}], [[]], [() => 1], [null], [1], ['s']],
      ['isArray', [[]], [{length: 0}], ['ab']],
      ['compact', [[0, 1, false, 2, '', 3, null, undefined, NaN, 'a']], [null]],
      ['uniq', [[1, 2, 1, '1', NaN, NaN, 3, 2]], [[]]],
      ['size', [[1, 2, 3]], [{a: 1, b: 2}], ['abc'], [null], [new Map([[1, 1]])], [new Set([1, 2])]],
      ['indexOf', [[1, 2, 3, 2], 2], [[1, 2, 3, 2], 2, 2], [[1, NaN], NaN], [[1, 2, 3], 3, -1], [[1, 2, 3], 1, -10], [null, 1]],
      ['sortedLastIndex', [[1, 2, 2, 3], 2], [[0, 10, 20], 15], [[0, 10, 20], 25], [[], 1], [[5, 6], 0], [[0, 1.5, 3.25, 9], 3.25], [[0, 1.5, 3.25, 9], 100]],
      ['has', [{a: 1}, 'a'], [{a: {b: 2}}, 'a.b'], [{a: {b: 2}}, ['a', 'c']], [Object.create({x: 1}), 'x'], [null, 'a']],
    ];
    for (const [name, ...argsList] of cases) {
      for (const args of argsList) {
        assert.deepStrictEqual(same(lite[name](...args)), same(real[name](...args)), `${name}(${JSON.stringify(args)})`);
      }
    }
  });

  it('sortBy は lodash と同じく安定で、undefined / null / NaN を後ろへ並べる', () => {
    const {lite, real} = loadBoth();
    const items = [{k: 3, n: 'a'}, {k: undefined, n: 'b'}, {k: 1, n: 'c'}, {k: null, n: 'd'}, {k: NaN, n: 'e'}, {k: 1, n: 'f'}, {k: 'x', n: 'g'}, {k: 2, n: 'h'}];
    assert.deepStrictEqual(same(lite.sortBy(items, it => it.k).map(x => x.n)), same(real.sortBy(items, it => it.k).map(x => x.n)));
    assert.deepStrictEqual(same(lite.sortBy(items, 'n').map(x => x.n)), same(real.sortBy(items, 'n').map(x => x.n)));
    const titles = [{postedAt: '2020', sortTitle: 'b'}, {postedAt: '2019', sortTitle: 'a'}, {postedAt: '2020', sortTitle: 'a'}];
    assert.deepStrictEqual(same(lite.sortBy(titles, it => it.postedAt + it.sortTitle)), same(real.sortBy(titles, it => it.postedAt + it.sortTitle)));
    assert.deepStrictEqual(same(lite.sortBy([3, 1, 2])), same(real.sortBy([3, 1, 2])));
    assert.deepStrictEqual(same(lite.sortBy(null)), same(real.sortBy(null)));
  });

  it('defaults・pull・shuffle・each が lodash と同じ働きをする', () => {
    const {lite, real} = loadBoth();
    const mk = () => ({a: 1, b: undefined, c: null});
    assert.deepStrictEqual(same(lite.defaults(mk(), {a: 9, b: 2, c: 3, d: 4}, {d: 5, e: 6})), same(real.defaults(mk(), {a: 9, b: 2, c: 3, d: 4}, {d: 5, e: 6})));
    const x1 = [1, 2, 3, 1, 2, NaN], x2 = [1, 2, 3, 1, 2, NaN];
    assert.strictEqual(lite.pull(x1, 2, NaN), x1);
    real.pull(x2, 2, NaN);
    assert.deepStrictEqual(x1, x2);
    const src = Array.from({length: 50}, (_, i) => i);
    const shuffled = lite.shuffle(src);
    assert.notStrictEqual(shuffled, src);
    assert.deepStrictEqual([...shuffled].sort((p, q) => p - q), src);
    const seen = [];
    lite.each([1, 2, 3, 4], (v, i) => { seen.push([v, i]); return v < 2; });
    const seenReal = [];
    real.each([1, 2, 3, 4], (v, i) => { seenReal.push([v, i]); return v < 2; });
    assert.deepStrictEqual(seen, seenReal);
    assert.strictEqual(lite.noop(1, 2), undefined);
  });

  it('配布ファイルは外部の lodash を読まず、ページの window._ を書き換えない', () => {
    for (const rel of ['dist/ZenzaWatch-dev_BM.user.js', 'dist/MylistPocket.user.js', 'dist/ZenzaBlogPartsButton.user.js']) {
      const text = fs.readFileSync(path.join(root, rel), 'utf8');
      const header = text.slice(0, text.indexOf('// ==/UserScript=='));
      assert.ok(!/lodash/i.test(header), rel + ' のヘッダーに lodash が残っている');
      assert.ok(!/zenzaLodash|GM_getResourceText/.test(text), rel + ' に @resource の読み込みが残っている');
      assert.ok(!/window\._\s*=[^=]/.test(text), rel + ' が window._ を書き換えている');
    }
    const bm = fs.readFileSync(path.join(root, 'dist/ZenzaWatch-dev_BM.user.js'), 'utf8');
    assert.ok(/const _ = ZenzaLodash;/.test(bm));
    const pocket = fs.readFileSync(path.join(root, 'dist/MylistPocket.user.js'), 'utf8');
    const monkeyAt = pocket.indexOf('const monkey = (PRODUCT) => {');
    const liteAt = pocket.indexOf('const ZenzaLodash = (() => {');
    assert.ok(monkeyAt > 0 && liteAt > monkeyAt, 'ポケットはページへ渡す関数の中に同梱する');
  });
});
