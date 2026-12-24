'use strict';
// Task1193: 記憶の書き出し・読み込み・一括削除。ファイルの検査と重ね方だけを確かめる。
// 本物の IndexedDB と画面は test/browser/task1193-records-backup.cjs。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {stripTypeScriptTypes} = require('module');

const stage = path.resolve(__dirname, '../../tools/typescript-stage1');
const load = (name, extra = {}) => {
  const context = vm.createContext({console, URL, ...extra});
  vm.runInContext(stripTypeScriptTypes(fs.readFileSync(`${stage}/nico-src/${name}.ts`, 'utf8'))
    .replace(/^import .*$/gm, '').replace(/export\s*\{[^}]+\};?/g, '') + `\nglobalThis.result=${name};`, context);
  return context.result;
};
const policy = vm.createContext({});
vm.runInContext(stripTypeScriptTypes(fs.readFileSync(`${stage}/p12-src/ManualBookmarkPolicy.ts`, 'utf8')).replace(/^export /gm, ''), policy);
const backup = load('RecordsBackup', {normalizeManualBookmarks: policy.normalizeManualBookmarks});
const plain = value => JSON.parse(JSON.stringify(value));
const file = patch => JSON.stringify({format: 'zenzawatch-memory', version: 1, exportedAt: 1000, ...patch});

describe('Task1193 ファイルの検査', () => {
  it('別のファイル・壊れたファイル・新しい版のファイルは、理由を付けて断る', () => {
    assert.throws(() => backup.parse('{'), /読み取れません/);
    assert.throws(() => backup.parse('[]'), /書き出したファイルではありません/);
    assert.throws(() => backup.parse('{"format":"other","version":1}'), /書き出したファイルではありません/);
    assert.throws(() => backup.parse(file({version: 2})), /更新してから/);
  });
  it('形の合わない行だけを飛ばし、件数を数える', () => {
    const data = backup.parse(file({
      videos: [{videoId: 'sm9', title: '題名', thumbnailUrl: 'https://nicovideo.cdn.nimg.jp/a', detailsKnown: true, status: 'public'}],
      records: {like: [{videoId: 'sm9', at: 5}, {videoId: '<img>', at: 5}, {videoId: 'sm8'}, null], history: 'x'},
      bookmarks: [{videoId: 'sm9', items: [
        {id: 'B1', time: 3, endTime: 9, label: '区間', createdAt: 1, updatedAt: 1},
        {id: 'B2', time: -1, label: 'x', createdAt: 1, updatedAt: 1}]}],
      resume: [{videoId: 'sm9', time: 30, duration: 100}, {videoId: 'sm8', time: 100, duration: 100}, {videoId: 'sm7', time: 0}]
    }));
    assert.strictEqual(data.records.like.length, 1);
    assert.strictEqual(data.records.like[0].video.title, '題名');
    assert.deepStrictEqual(plain(data.records.history), []);
    assert.deepStrictEqual(plain(data.bookmarks[0].items.map(x => [x.id, x.time, x.endTime])), [['B1', 3, 9]]);
    assert.deepStrictEqual(plain(data.resume.map(x => x.watchId)), ['sm9']);
    assert.strictEqual(data.skipped, 6);
  });
  it('ニコニコ以外のサムネイルの場所は読まない', () => {
    const thumb = thumbnailUrl => backup.parse(file({videos: [{videoId: 'sm9', thumbnailUrl}], records: {like: [{videoId: 'sm9', at: 5}]}}))
      .records.like[0].video.thumbnailUrl;
    assert.strictEqual(thumb('https://example.com/a.jpg'), '');
    assert.strictEqual(thumb('https://evilnimg.jp/a.jpg'), '');
    assert.strictEqual(thumb('javascript:alert(1)'), '');
    assert.strictEqual(thumb('https://img.cdn.nimg.jp/a.jpg'), 'https://img.cdn.nimg.jp/a.jpg');
  });
});

describe('Task1193 書き出しと削除の組み立て', () => {
  const row = {entry: {userId: '77777', kind: 'watchLater', id: 'sm9', videoId: 'sm9', at: 5, firstAt: 5, removedAt: null, missingSince: null,
    localAt: 9, itemId: '123', memo: 'めも'}, video: {videoId: 'sm9', title: '題名'}};
  const make = (patch = {}) => backup.create({now: () => 1000,
    service: {counts: async () => ({like: 1}), list: async () => ({rows: [row]}), importRows: async (kind, rows) => rows.length, clear: async () => 1, forgetSaved: async () => {}},
    points: {listBookmarks: async () => [], importBookmarks: async () => 0, clearBookmarks: async () => 2,
      listResume: async () => [{watchId: 'sm9', time: 5, title: 't', thumbnailUrl: '', duration: 9}], importResume: async () => 0, clearResume: async () => 3}, ...patch});
  it('選んだ種類だけを書き出し、アカウントの番号を入れない。書き出したものはそのまま読める', async () => {
    const {text, counts} = await make().exportText(['watchLater', 'resume']);
    assert.ok(!/77777|userId|itemId|localAt/.test(text));
    assert.deepStrictEqual(plain(counts), {watchLater: 1, resume: 1});
    const data = backup.parse(text);
    assert.strictEqual(data.records.watchLater[0].entry.memo, 'めも');
    assert.strictEqual(data.records.like.length, 0);
    assert.strictEqual(data.resume[0].time, 5);
    assert.strictEqual(data.skipped, 0);
  });
  it('1種類でも読めなければ、欠けたファイルを作らない', async () => {
    const service = {list: async () => { throw new Error('x'); }};
    await assert.rejects(make({service}).exportText(['like', 'resume']));
  });
  it('1種類の削除に失敗しても残りは続け、失敗した種類を返す', async () => {
    const service = {clear: async kind => { if (kind === 'like') { throw Object.assign(new Error('戻し終えていない'), {kind: 'API'}); } return 4; },
      forgetSaved: async () => {}};
    const result = plain(await make({service}).clear(['like', 'history', 'bookmark'], true));
    assert.deepStrictEqual(result, {counts: {history: 4, bookmark: 2}, failed: [{kind: 'like', message: '戻し終えていない'}]});
  });
  it('保存一覧のために覚えた動画の情報は、しおりかここまで見たを消した時だけ消す', async () => {
    let forgot = 0;
    const service = {clear: async () => 1, forgetSaved: async () => { forgot++; }};
    await make({service}).clear(['like', 'history'], true);
    assert.strictEqual(forgot, 0);
    await make({service}).clear(['bookmark'], true);
    await make({service}).clear(['resume'], true);
    assert.strictEqual(forgot, 2);
  });
});

describe('Task1193 読み込んだ記録の重ね方', () => {
  const store = load('RecordsStore');
  const entry = (kind, patch) => ({userId: '1', kind, id: 'sm9', videoId: 'sm9', at: 500, firstAt: 500, removedAt: null, missingSince: null, localAt: 0, ...patch});
  it('今ある記録の状態を優先し、無いメッセージと最初の日時だけを補う', () => {
    const merged = store.mergeImported(entry('like', {removedAt: 700}), entry('like', {at: 100, firstAt: 100, message: 'お礼'}));
    assert.deepStrictEqual([merged.at, merged.firstAt, merged.removedAt, merged.message], [500, 100, 700, 'お礼']);
  });
  it('視聴回数は、数えた範囲が重なれば多い方、離れていれば合計。もう一度読み込んでも増えない', () => {
    const now = entry('history', {views: 1, countedFrom: 500, countedTo: 500});
    const old = entry('history', {at: 300, firstAt: 100, views: 5, countedFrom: 100, countedTo: 300});
    const once = store.mergeImported(now, old);
    assert.deepStrictEqual([once.views, once.at, once.firstAt], [6, 500, 100]);
    assert.deepStrictEqual(plain(store.mergeImported(once, old)), plain(once));
    assert.strictEqual(store.mergeImported(entry('history', {views: 3, countedFrom: 200, countedTo: 500}), old).views, 5);
  });
});
