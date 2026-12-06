'use strict';

const assert = require('assert');
const {createContext, loadClass} = require('../helpers/extractSource');

function load() {
  class BaseViewComponent {}
  const context = createContext({
    document: {body: {addEventListener() {}, removeEventListener() {}}},
    window: {setTimeout() {}, clearTimeout() {}, console: {warn() {}}},
    BaseViewComponent,
    TagEditApi: class {},
    ZenzaWatch: {emitter: {on() {}}},
    NicodicArticleLoader: {},
    parseVideoSearchSortValue() { return {}; },
    Config: {namespace() { return {getValue() { return null; }}; }},
    textUtil: {},
    nicoUtil: {isLogin() { return true; }}
  });
  return loadClass('src/TagListView.js', 'TagListView', context);
}

function makeView(TagListView, {failOn} = {}) {
  const view = Object.create(TagListView.prototype);
  const sent = [], emitted = [], updates = [];
  let tags = [{name: 'ゲーム'}];
  view._watchId = 'sm9';
  view._videoId = 'sm9';
  view._tagEdit = {editKey: 'k'};
  view._tagNames = ['ゲーム'];
  view._state = {};
  view.setState = patch => Object.assign(view._state, patch);
  view._canEditTags = () => true;
  view._makeWait = () => Promise.resolve();
  view._update = list => { updates.push(list.map(t => t.name)); };
  view._onEditKeyUpdate = () => {};
  view.emit = (...args) => emitted.push(args);
  view._tagEditApi = {
    add: async ({tag}) => {
      sent.push(tag);
      if (tag === failOn) { throw Object.assign(new Error('NG'), {status: 400}); }
      tags = tags.concat({name: tag});
      return {tags};
    }
  };
  return {view, sent, emitted, updates};
}

describe('Task1150 タグの一括追加', () => {
  const TagListView = load();

  it('半角・全角の空白で区切り、重複を除く', () => {
    assert.deepStrictEqual(Array.from(TagListView.splitTagInput(' A  B　C\tA ')), ['A', 'B', 'C']);
    assert.deepStrictEqual(Array.from(TagListView.splitTagInput('')), []);
  });

  it('複数のタグを1件ずつ順に送り、付いているタグは送らない', async () => {
    const {view, sent, emitted, updates} = makeView(TagListView);
    await view._addTag('実況　ゲーム RPG');
    assert.deepStrictEqual(sent, ['実況', 'RPG']);
    assert.deepStrictEqual(updates.pop(), ['ゲーム', '実況', 'RPG']);
    assert.strictEqual(view._state.isUpdating, false);
    // Task1174: 成功は「タグの追加・削除」の通知として履歴に残す（動画IDを添える）
    assert.deepStrictEqual(JSON.parse(JSON.stringify(emitted.pop())), ['command', 'notify', {message: 'タグ「実況」「RPG」を追加しました（sm9）', journal: {source: 'tag-edit', level: 'success'}}]);
  });

  it('途中で失敗したら止め、追加できた分で表示を更新する', async () => {
    const {view, sent, emitted, updates} = makeView(TagListView, {failOn: 'B'});
    await view._addTag('A B C');
    assert.deepStrictEqual(sent, ['A', 'B']);
    assert.deepStrictEqual(updates.pop(), ['ゲーム', 'A']);
    assert.strictEqual(emitted.pop()[1], 'alert');
    assert.strictEqual(emitted.pop()[2].message, 'タグ「A」を追加しました（sm9）', '追加できた分は記録する');
    assert.strictEqual(view._state.isUpdating, false);
  });

  it('Task1174: 1件でも通知して履歴に残す（設定でOFFにできる）', async () => {
    const {view, sent, emitted} = makeView(TagListView);
    await view._addTag('新タグ');
    assert.deepStrictEqual(sent, ['新タグ']);
    assert.strictEqual(emitted.pop()[2].message, 'タグ「新タグ」を追加しました（sm9）');
  });

  it('Task1174: 本家のエラーの種類ごとに、本家と同じ説明を出す', () => {
    assert.strictEqual(TagListView.tagEditErrorMessage({errorCode: 'TAG_TOO_LONG'}), '最大文字数を超えているため追加できません');
    assert.strictEqual(TagListView.tagEditErrorMessage({errorCode: 'INVALID_PARAMETER'}), '利用できない文字が含まれています');
    assert.strictEqual(TagListView.tagEditErrorMessage({errorCode: 'TAG_LIMIT_EXCEEDED'}), '登録数が上限に達しているため追加できません');
    assert.match(TagListView.tagEditErrorMessage({errorCode: 'TAG_RESERVED'}, 'X'), /タグ「X」は登録できません/);
    assert.strictEqual(TagListView.tagEditErrorMessage({errorCode: 'OTHER'}), '');
  });

  it('Task1174: 上限などで失敗した時は、その理由を出す', async () => {
    const {view, emitted} = makeView(TagListView);
    view._tagEditApi.add = async () => { throw Object.assign(new Error('NG'), {status: 400, errorCode: 'TAG_LIMIT_EXCEEDED'}); };
    await view._addTag('新タグ');
    assert.deepStrictEqual(emitted.pop(), ['command', 'alert', '登録数が上限に達しているため追加できません']);
  });

  it('全部付いているタグなら送らない', async () => {
    const {view, sent, emitted} = makeView(TagListView);
    await view._addTag('ゲーム');
    assert.deepStrictEqual(sent, []);
    assert.strictEqual(emitted.length, 0, 'パネルの中に「すでに付いています」と出す（通知はしない）');
  });
});
