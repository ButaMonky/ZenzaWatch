'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {createContext, loadClass} = require('../helpers/extractSource');

describe('Task1152 ロックされたタグの目印', () => {
  const context = createContext({
    document: {body: {addEventListener() {}, removeEventListener() {}}},
    window: {setTimeout() {}, clearTimeout() {}},
    BaseViewComponent: class {},
    TagEditApi: class {},
    ZenzaWatch: {emitter: {on() {}}},
    NicodicArticleLoader: {},
    parseVideoSearchSortValue() { return {}; },
    Config: {namespace() { return {getValue() { return null; }}; }},
    textUtil: {escapeHtml: s => String(s), escapeToZenkaku: s => s, unescapeHtml: s => s},
    nicoUtil: {isLogin() { return true; }}
  });
  const TagListView = loadClass('src/TagListView.js', 'TagListView', context);
  const view = Object.create(TagListView.prototype);
  view._canEditTags = () => false;

  it('ロックされたタグだけ is-Locked と説明が付く', () => {
    const locked = view._createTag({name: 'ゲーム', isLocked: true, isNicodicArticleExists: true});
    const free = view._createTag({name: '実況', isLocked: false});
    assert.match(locked, /<li class="tagItem is-Locked" title="ロックされたタグ"/);
    assert.match(free, /<li class="tagItem" data-tag=/);
  });

  it('編集中でなくても大百科の四角に黄色い枠を付ける', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/TagListView.js'), 'utf8');
    assert.match(src, /\.TagListView \.tagItem\.is-Locked \.dicIcon \{\s*outline: 2px solid var\(--zt-accent, #ffd23f\);/);
  });
});
