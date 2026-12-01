'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

// 純粋な関数（並べ方・上限・ロック）だけを src から取り出して確かめる
function loadHelpers() {
  const src = fs.readFileSync(path.join(__dirname, '../../src/VideoSearchForm.js'), 'utf8');
  const pick = name => {
    const start = src.indexOf(`static ${name}(`);
    assert(start >= 0, name);
    let depth = 0, i = src.indexOf(') {\n', start) + 2;
    for (; i < src.length; i++) {
      if (src[i] === '{') { depth++; }
      if (src[i] === '}' && --depth === 0) { break; }
    }
    return src.slice(start + 'static '.length, i + 1);
  };
  const body = ['orderSearchHistory', 'addSearchHistory', 'toggleSearchHistoryLock', 'removeSearchHistory',
    'clearUnlockedSearchHistory', 'normalizeSearchHistory'].map(pick).join('\n');
  // eslint-disable-next-line no-new-func
  return new Function(`class VideoSearchForm {\n${body.replace(/^(\w+)\(/gm, 'static $1(')}\n}; return VideoSearchForm;`)();
}

describe('Task1153 検索履歴', () => {
  const V = loadHelpers();
  const words = items => items.map(i => i.word);

  it('ロックしたもの（ロックした順）→ ほか（新しい順）に並べる', () => {
    const items = V.normalizeSearchHistory({items: [
      {word: 'a', at: 1}, {word: 'b', at: 3}, {word: 'L2', locked: true, lockedAt: 9}, {word: 'L1', locked: true, lockedAt: 2}, {word: 'a', at: 5}
    ]});
    assert.deepStrictEqual(words(items), ['L1', 'L2', 'b', 'a']);
  });

  it('同じ語は一番上へ移し、上限はロックした分も数える', () => {
    let items = [];
    items = V.addSearchHistory(items, {word: 'x'}, {max: 3, now: 1});
    items = V.addSearchHistory(items, {word: 'y'}, {max: 3, now: 2});
    items = V.addSearchHistory(items, {word: 'x', genre: 'game'}, {max: 3, now: 3});
    assert.deepStrictEqual(words(items), ['x', 'y']);
    assert.strictEqual(items[0].genre, 'game');
    items = V.toggleSearchHistoryLock(items, 'y', 4);
    items = V.addSearchHistory(items, {word: 'z'}, {max: 3, now: 5});
    items = V.addSearchHistory(items, {word: 'w'}, {max: 3, now: 6});
    assert.deepStrictEqual(words(items), ['y', 'w', 'z']);
  });

  it('全部ロックしたら新しい語は覚えない。ロックした語は×では消えない', () => {
    let items = [{word: 'a', at: 1}, {word: 'b', at: 2}];
    items = V.toggleSearchHistoryLock(items, 'b', 10);
    items = V.toggleSearchHistoryLock(items, 'a', 11);
    assert.deepStrictEqual(words(items), ['b', 'a']);
    assert.deepStrictEqual(words(V.addSearchHistory(items, {word: 'c'}, {max: 2, now: 12})), ['b', 'a']);
    assert.deepStrictEqual(words(V.removeSearchHistory(items, 'a')), ['b', 'a']);
    const mixed = V.toggleSearchHistoryLock(items, 'a', 13);
    assert.deepStrictEqual(words(V.clearUnlockedSearchHistory(mixed)), ['b']);
  });
});
