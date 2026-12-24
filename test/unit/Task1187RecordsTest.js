'use strict';
// Task1187: いいね・ニコられた・あとで見る・視聴履歴の記録。通信も IndexedDB も使わない部分を確かめる。
// 保存と定期取得、画面は test/browser/task1187-records.cjs が本物の IndexedDB で確かめる。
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
const MINUTE = 60000;
const video = (patch = {}) => ({videoId: 'sm9', title: '題名', thumbnailUrl: 'https://example.com/a.jpg', duration: 320,
  ownerId: '4', ownerName: '投稿者', registeredAt: 1, status: 'public', detailsKnown: true, ...patch});
const item = (at, patch = {}) => ({id: 'sm9', at, video: video(), ...patch});

describe('Task1187 記録の重ね方', () => {
  const store = load('RecordsStore');
  it('削除された動画の差し替え文字で、覚えた題名・サムネイル・投稿者を上書きしない', () => {
    const merged = store.mergeVideo(video(), video({title: '削除された動画', thumbnailUrl: 'https://example.com/deleted.jpg',
      duration: 0, ownerId: '', ownerName: '', status: 'deleted', detailsKnown: false}));
    assert.deepStrictEqual(plain(merged), plain(video({status: 'deleted'})));
  });
  it('公開中の動画の新しい題名は取り込み、隠れた投稿者名は覚えたものを残す', () => {
    const merged = store.mergeVideo(video(), video({title: '新しい題名', ownerId: '', ownerName: ''}));
    assert.strictEqual(merged.title, '新しい題名');
    assert.strictEqual(merged.ownerName, '投稿者');
  });
  it('空のいいねメッセージで、受け取ったメッセージを消さない', () => {
    const first = store.mergeEntry(undefined, item(1000, {message: 'ありがとう'}), '1', 'like', 9e6);
    assert.strictEqual(store.mergeEntry(first, item(1000, {message: ''}), '1', 'like', 9e6).message, 'ありがとう');
  });
  it('操作の直前・直後に取得した一覧では、解除した印を戻さない。1分たてば公式の状態に合わせる', () => {
    const at = 100 * MINUTE;
    const removed = {...store.mergeEntry(undefined, item(1000), '1', 'like', 5000), removedAt: at, localAt: at};
    assert.strictEqual(store.mergeEntry(removed, item(1000), '1', 'like', at - 10).removedAt, at);
    assert.strictEqual(store.mergeEntry(removed, item(1000), '1', 'like', at + 10000).removedAt, at);
    assert.strictEqual(store.mergeEntry(removed, item(1000), '1', 'like', at + 2 * MINUTE).removedAt, null);
  });
  it('視聴履歴は見た回数を数え、同じ範囲を取り直しても二重に数えない', () => {
    let entry;
    for (const at of [500, 400, 300]) { entry = store.mergeEntry(entry, item(at), '1', 'history', 0); }
    assert.deepStrictEqual([entry.views, entry.at, entry.firstAt], [3, 500, 300]);
    for (const at of [600, 500, 400]) { entry = store.mergeEntry(entry, item(at), '1', 'history', 0); }
    assert.deepStrictEqual([entry.views, entry.at], [4, 600]);
  });
  it('ニコられたは最後の日時と合計回数を残し、古い行で戻さない', () => {
    let entry = store.mergeEntry(undefined, item(900, {count: 12, body: 'www'}), '1', 'nicoru', 0);
    entry = store.mergeEntry(entry, item(100, {count: 3, body: 'www'}), '1', 'nicoru', 0);
    assert.deepStrictEqual([entry.at, entry.firstAt, entry.count], [900, 100, 12]);
  });
});

describe('Task1187 一覧の読み取り', () => {
  const sync = load('RecordsSync');
  const raw = {id: 'sm9', title: '題名', duration: 320, registeredAt: '2020-01-01T00:00:00+09:00',
    thumbnail: {listingUrl: 'https://example.com/a.jpg'}, owner: {id: '4', name: '投稿者'}};
  it('4種類の行から日時と種類ごとの項目を読む', () => {
    const at = '2026-12-22T10:00:00+09:00', ms = Date.parse(at);
    const like = sync.readItem('like', {likedAt: at, status: 'public', thanksMessage: 'どうも', video: raw});
    assert.deepStrictEqual([like.id, like.at, like.message, like.video.ownerName], ['sm9', ms, 'どうも', '投稿者']);
    const later = sync.readItem('watchLater', {addedAt: at, itemId: 7, memo: 'めも', status: 'public', video: raw});
    assert.deepStrictEqual([later.itemId, later.memo], ['7', 'めも']);
    assert.strictEqual(sync.readItem('history', {viewedAt: at, video: raw}).at, ms);
    const nicoru = sync.readItem('nicoru', {createdAt: at, commentCreatedAt: at, commentVpos: 1234, commentBody: '草',
      count: 2, totalCount: 5, video: raw});
    assert.deepStrictEqual([nicoru.count, nicoru.vpos, nicoru.body], [5, 1234, '草']);
  });
  it('同じコメントは、何回ニコられても同じ番号になる', () => {
    const row = createdAt => sync.readItem('nicoru', {createdAt, commentCreatedAt: '2026-12-01T00:00:00Z', commentVpos: 10,
      commentBody: 'a', totalCount: 2, video: raw}).id;
    assert.strictEqual(row('2026-12-22T00:00:00Z'), row('2026-12-21T00:00:00Z'));
  });
  it('状態が無い一覧で長さが 0 の動画は、見られない動画として題名を信用しない', () => {
    const row = sync.readItem('history', {viewedAt: '2026-12-22T00:00:00Z', video: {...raw, duration: 0}});
    assert.deepStrictEqual([row.video.status, row.video.detailsKnown], ['unavailable', false]);
  });
  it('形の合わない行は読まない', () => {
    assert.strictEqual(sync.readItem('like', {likedAt: 'x', video: raw}), null);
    assert.strictEqual(sync.readItem('like', {likedAt: '2026-12-22T00:00:00Z', video: {id: '<img>'}}), null);
    assert.strictEqual(sync.readItem('like', null), null);
  });
});

describe('Task1187 検索と絞り込み', () => {
  const panel = load('RecordsPanel');
  const row = (id, entry = {}, v = {}) => ({entry: {kind: 'like', id, videoId: id, at: 1, firstAt: 1, removedAt: null, missingSince: null,
    ...entry}, video: video({videoId: id, ...v})});
  const rows = [row('sm1', {message: 'ありがとう'}), row('sm2', {removedAt: 5}), row('sm3', {missingSince: 5}, {status: 'deleted'}), row('sm4', {views: 3, count: 9}, {title: 'ＡＢＣ 歌'})];
  const ids = (...args) => plain(panel.select(rows, ...args).map(r => r.entry.id));
  const none = new Map();
  it('題名・投稿者・メッセージ・動画IDを、全角半角や大小を気にせず探す', () => {
    assert.deepStrictEqual(ids('abc 歌', '', none, {showGone: true}), ['sm4']);
    assert.deepStrictEqual(ids('ありがとう', '', none, {showGone: true}), ['sm1']);
    assert.deepStrictEqual(ids('SM2', '', none, {showGone: true}), ['sm2']);
  });
  it('解除・消えた動画を隠す設定でも、専用の絞り込みでは見られる', () => {
    assert.deepStrictEqual(ids('', '', none, {showGone: false}), ['sm1', 'sm4']);
    assert.deepStrictEqual(ids('', 'gone', none, {showGone: false}), ['sm2', 'sm3']);
    assert.deepStrictEqual(ids('', 'deleted', none, {showGone: true}), ['sm3']);
  });
  it('途中まで見た動画・2回以上・回数順', () => {
    assert.deepStrictEqual(ids('', 'resume', new Map([['sm1', 30]]), {showGone: true}), ['sm1']);
    assert.deepStrictEqual(ids('', 'repeat', none, {showGone: true}), ['sm4']);
    assert.strictEqual(ids('', '', none, {showGone: true, sort: {key: 'count', asc: false}})[0], 'sm4');
  });
});
