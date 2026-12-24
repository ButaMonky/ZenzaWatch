'use strict';
// Task1198: 記録パネルの並べ替え・数の書き方・数の重ね方。画面は test/browser/task1198-records-layouts.cjs で確かめる。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {stripTypeScriptTypes} = require('module');

const load = name => {
  const source = fs.readFileSync(path.resolve(__dirname, `../../tools/typescript-stage1/nico-src/${name}.ts`), 'utf8');
  const context = vm.createContext({console, setTimeout, clearTimeout});
  vm.runInContext(stripTypeScriptTypes(source).replace(/^import .*$/gm, '').replace(/export\s*\{[^}]+\};?/g, '') +
    `\nglobalThis.result=${name};`, context);
  return context.result;
};
const plain = value => JSON.parse(JSON.stringify(value));
const video = (patch = {}) => ({videoId: 'sm9', title: '題名', thumbnailUrl: '', duration: 320, ownerId: '4', ownerName: '投稿者',
  registeredAt: 1, status: 'public', detailsKnown: true, ...patch});

describe('Task1198 記録の並べ替え', () => {
  const panel = load('RecordsPanel');
  const row = (id, at, v = {}, entry = {}) => ({entry: {kind: 'like', id, videoId: id, at, firstAt: at, removedAt: null, missingSince: null, ...entry}, video: video({videoId: id, ...v})});
  // 記録は新しい順で渡される
  const rows = [row('a', 5, {viewCount: 10, title: '第10話', registeredAt: null}), row('b', 4, {title: '第2話', duration: 0}),
    row('c', 3, {viewCount: 0, title: ''}), row('d', 2, {viewCount: 300, title: 'あ'}, {count: 9}), row('e', 1, {viewCount: 10, title: 'い'})];
  const ids = (key, asc, query = '') => plain(panel.select(rows, query, '', new Map(), {showGone: true, sort: {key, asc}}).map(x => x.entry.id)).join('');
  it('数の無い動画はどちら向きでも最後。0回は数として扱う。同じ数は元の順', () => {
    assert.strictEqual(ids('view', false), 'daecb');
    assert.strictEqual(ids('view', true), 'caedb');
  });
  it('日付・長さ・題名（数字は大きさで比べる）・回数', () => {
    assert.strictEqual(ids('at', false), 'abcde');
    assert.strictEqual(ids('at', true), 'edcba');
    assert.strictEqual(ids('posted', true).slice(-1), 'a');
    assert.strictEqual(ids('length', false).slice(-1), 'b');
    assert.strictEqual(ids('title', true).slice(-1), 'c');
    assert.ok(ids('title', true).indexOf('b') < ids('title', true).indexOf('a'));
    assert.strictEqual(ids('count', false)[0], 'd');
  });
  it('元の配列は並べ替えない', () => {
    ids('view', true);
    assert.strictEqual(rows.map(x => x.entry.id).join(''), 'abcde');
  });
  it('保存した並べ替えを読む。知らない項目・別のタブだけの項目は新しい順に戻す', () => {
    assert.deepStrictEqual(plain(panel.parseSort('view:asc', 'like')), {key: 'view', asc: true});
    assert.deepStrictEqual(plain(panel.parseSort('count:desc', 'nicoru')), {key: 'count', asc: false});
    for (const [value, kind] of [['count:asc', 'like'], ['x:asc', 'like'], [undefined, 'like'], [3, 'history']]) {
      assert.deepStrictEqual(plain(panel.parseSort(value, kind)), {key: 'at', asc: false});
    }
  });
  it('大きい数は万・億で短くし、繰り上げない', () => {
    assert.deepStrictEqual([0, 9999, 10000, 19999, 999999, 1240552, 99999999, 123456789].map(panel.formatCount),
      ['0', '9,999', '1万', '1.9万', '99.9万', '124万', '9999万', '1.2億']);
  });
});

describe('Task1198 再生数などの重ね方', () => {
  const store = load('RecordsStore'), sync = load('RecordsSync');
  it('一覧に数が無い時も、前に取った数を消さない', () => {
    const merged = store.mergeVideo(video({viewCount: 5, statsAt: 9}), video({title: '新しい題名'}));
    assert.deepStrictEqual([merged.viewCount, merged.statsAt, merged.title], [5, 9, '新しい題名']);
  });
  it('削除された動画の一覧の行で、前に取った数を消さない', () => {
    const merged = store.mergeVideo(video({viewCount: 5}), video({title: '削除された動画', detailsKnown: false, status: 'deleted', viewCount: 0}));
    assert.deepStrictEqual([merged.viewCount, merged.title, merged.status], [5, '題名', 'deleted']);
  });
  it('一覧に付いている数を使う。見られない動画の数は使わない', () => {
    const raw = {id: 'sm9', title: '題名', duration: 10, count: {view: 1, comment: 2, mylist: 3, like: 4}};
    const read = status => sync.readItem('like', {likedAt: '2026-12-22T00:00:00Z', status, video: raw}).video;
    assert.deepStrictEqual([read('public').viewCount, read('public').likeCount, read('public').statsAt > 0], [1, 4, true]);
    assert.strictEqual(read('deleted').viewCount, undefined);
  });
});
