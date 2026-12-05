'use strict';
// Task1154: コメントのNGに登録した時に配列のまま保存されていたNGの一覧（wordFilter など）を、
// 書き出し・取り込み・起動時に改行区切りの文字列へそろえる。以前は書き出した設定を
// そのまま取り込むと「設定値が不正です: wordFilter」になった。
const assert = require('assert');
const {extract, createContext, run, loadClass} = require('../helpers/extractSource');
const {ZenzaCommentHistorySettings} = require('../../packages/comment-history/src/generated/ZenzaCommentHistorySettings.generated.js');

function loadConfig(stored = {}) {
  // DataStorage は保存された値をそのまま返す小さな偽物にする（Config 側の直し方だけを見る）
  class FakeStorage {
    constructor(defaults, options) {
      this.default = defaults;
      this.options = options;
      this._data = Object.assign({}, defaults, stored);
    }
    getValue(key) { return this._data[key]; }
    setValue(key, value) { this._data[key] = value; }
    hasStoredValue() { return false; }
    export() { return Object.assign({}, stored, {wordFilter: this._data.wordFilter, commandFilter: this._data.commandFilter}); }
  }
  const c = createContext({ZenzaCommentHistorySettings, PRODUCT: 'ZenzaWatch', navigator: {}, location: {host: 'www.nicovideo.jp'},
    localStorage: {}, buildDefaultKeyConfig: () => ({}),
    DataStorage: {create(defaults, options) { return new FakeStorage(defaults, options); }}});
  c.CommentDisplayBudget = loadClass('packages/zenza/src/commentLayer/CommentDisplayBudget.js', 'CommentDisplayBudget', c);
  c.RelatedMenuActions = loadClass('packages/zenza/src/menu/RelatedMenuActions.js', 'RelatedMenuActions', Object.assign(c, {URL}));
  c.RelatedMenuOrder = loadClass('src/RelatedMenuOrder.js', 'RelatedMenuOrder', c);
  c.ScreenshotFileName = loadClass('src/ScreenshotFileName.js', 'ScreenshotFileName', c);
  c.UiVisibilityRegistry = loadClass('src/UiVisibilityRegistry.js', 'UiVisibilityRegistry', c);
  run('const Config = ' + extract('src/Config.js', 'Config', 'var') + ';this.config=Config;', c);
  return c.config;
}

describe('Task1154 NGの一覧の書き出し・取り込み', () => {
  it('取り込みでは文字列の配列を改行でつないだ文字列として受け取る', () => {
    const {options} = loadConfig();
    assert.strictEqual(options.normalizeImport('wordFilter', ['あ', 'い']), 'あ\nい');
    assert.strictEqual(options.normalizeImport('userIdFilter', []), '');
    assert.strictEqual(options.normalizeImport('commandFilter', ['big', 'red']), 'big\nred');
    assert.deepStrictEqual(options.normalizeImport('wordFilter', [1]), [1]);
    assert.strictEqual(options.normalizeImport('wordFilter', 'そのまま'), 'そのまま');
  });

  it('配列のまま保存されていた値は起動時に文字列へ直り、書き出しも文字列になる', () => {
    const config = loadConfig({wordFilter: ['NG1', 'NG2'], commandFilter: []});
    assert.strictEqual(config.getValue('wordFilter'), 'NG1\nNG2');
    assert.strictEqual(config.getValue('commandFilter'), '');
    config._data.wordFilter = ['X', 'Y'];
    assert.strictEqual(config.export().wordFilter, 'X\nY');
  });
});
