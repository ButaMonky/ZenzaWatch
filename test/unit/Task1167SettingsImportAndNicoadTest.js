'use strict';
// Task1167: 設定の取り込み（通常・上級者設定のどちらで書き出したファイルも、同じ寛容な取り込み）、
// 動画の後の広告の左上の印（ニコニコのリボン）と ？・あとで見る・プレイリストのボタン、タグの「百」を真ん中に。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {createContext, loadClass} = require('../helpers/extractSource');
const read = p => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8');

function storage(defaults, stored = {}) {
  const c = createContext();
  const D = loadClass('packages/lib/src/infra/DataStorage.js', 'DataStorage', c);
  const s = Object.create(D.prototype);
  s.default = defaults;
  s._data = Object.assign({}, defaults);
  s._ignoreExportKeys = [];
  s.prefix = 'Z_';
  s.readonly = false;
  s.storage = Object.assign({}, stored);
  s.getStorageKey = key => 'Z_' + key;
  s.options = {validateImport: (key, value) => key !== 'volume' || (value >= 0 && value <= 1)};
  return s;
}

describe('Task1167 設定の取り込み・広告・タグの百', () => {
  it('正しくない項目があっても、寛容な取り込みならほかは読み、その項目は今の値のまま残す', () => {
    const s = storage({volume: 0.3, mute: false, wordFilter: ''});
    s._data.volume = 0.5;
    const result = s.import({volume: 9, mute: true, wordFilter: 'あ\nい', unknownKey: 1}, {lenient: true});
    assert.deepStrictEqual(Array.from(result.skipped), ['volume']);
    assert.strictEqual(s._data.volume, 0.5, '正しくない項目は今の値のまま');
    assert.strictEqual(s._data.mute, true);
    assert.strictEqual(s.storage.Z_wordFilter, JSON.stringify('あ\nい'));
    assert.ok(!('Z_volume' in s.storage));
  });
  it('寛容でない時は今まで通り止める。先頭の BOM は外して読む', () => {
    const s = storage({volume: 0.3, mute: false});
    assert.throws(() => s.import({volume: 9}), /設定値が不正です: volume/);
    const r = s.importJson('﻿' + JSON.stringify({mute: true}), {lenient: true});
    assert.strictEqual(s._data.mute, true);
    assert.strictEqual(r.skipped.length, 0);
  });
  it('通常の設定と上級者設定は同じ寛容な取り込みを使い、上級者設定にもファイルの保存・読み込みがある', () => {
    assert.match(read('packages/components/src/element/SettingPanelElement.js'), /importJson\(ev\.target\.result, \{ lenient: true \}\)|importJson\(ev\.target\.result, \{lenient: true\}\)/);
    const ui = read('src/ModernAdvancedSettingsUI.js');
    assert.match(ui, /data-zw-backup-file-export/);
    assert.match(ui, /data-zw-backup-file-import/);
    assert.match(ui, /\.import\(data, \{ lenient: true \}\)|\.import\(data,\{lenient:true\}\)/);
    assert.match(read('src/Config.js'), /import\.call\(this, input, options\)|import\.call\(this,input,options\)/);
  });
  it('動画の後の広告：左上はニコニコのリボン（金・銀・銅）、ボタン3つはぼかしの外', () => {
    const css = read('tools/typescript-stage1/nico-src/NicoVideoPlayerDialog.ts');
    assert.ok(!/zenzaNicoadEnd-thumb::before \{ content:"📣"/.test(css));
    assert.match(css, /\.zenzaNicoadEnd-thumb::before \{ content:""; [^}]*%23FFD700/);
    assert.match(css, /is-silver \.zenzaNicoadEnd-thumb::before \{ background-image:url\("data:image\/svg\+xml,[^"]*%23BEC8C8/);
    assert.match(css, /is-bronze \.zenzaNicoadEnd-thumb::before \{ background-image:url\("data:image\/svg\+xml,[^"]*%23D9A06A/);
    const js = read('tools/typescript-stage1/nico-src/NicoVideoPlayerDialogNicoadEnd.ts');
    assert.match(js, /'playlistAppend', item\.id/);
    assert.match(js, /'deflistAdd', item\.id/);
    assert.match(js, /MylistPocket\?\.external\?\.info\(item\.id\)/);
    assert.match(js, /thumbBox\.append\(thumb, actions\)/);
  });
  it('タグの「百」「？」は四角の真ん中', () => {
    const src = read('src/TagListView.js');
    assert.match(src, /\.toggle::after \{\s*content: '？';\s*position: absolute;\s*inset: 0;\s*display: flex;\s*align-items: center;\s*justify-content: center;/);
  });
});
