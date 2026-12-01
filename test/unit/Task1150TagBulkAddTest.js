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
    assert.deepStrictEqual(emitted.pop(), ['command', 'notify', 'タグを2件追加しました（1件はすでに付いています）']);
  });

  it('途中で失敗したら止め、追加できた分で表示を更新する', async () => {
    const {view, sent, emitted, updates} = makeView(TagListView, {failOn: 'B'});
    await view._addTag('A B C');
    assert.deepStrictEqual(sent, ['A', 'B']);
    assert.deepStrictEqual(updates.pop(), ['ゲーム', 'A']);
    assert.strictEqual(emitted.pop()[1], 'alert');
    assert.strictEqual(view._state.isUpdating, false);
  });

  it('1件だけなら今まで通り（通知なし）', async () => {
    const {view, sent, emitted} = makeView(TagListView);
    await view._addTag('新タグ');
    assert.deepStrictEqual(sent, ['新タグ']);
    assert.strictEqual(emitted.length, 0);
  });

  it('全部付いているタグなら送らない', async () => {
    const {view, sent, emitted} = makeView(TagListView);
    await view._addTag('ゲーム');
    assert.deepStrictEqual(sent, []);
    assert.deepStrictEqual(emitted.pop(), ['command', 'notify', 'そのタグはすでに付いています']);
  });
});
