'use strict';
// Task1161: 自分のコメントの枠を消す設定（大百科 2641）と、古い動画のサムネイルURL（tn.smilevideo.jp の停止）。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

describe('Task1161 自分のコメントの枠・古い動画のサムネイル', () => {
  it('設定 commentLayer.mineBorder（初期オン）と取り込み時の確認', () => {
    const config = read('src/Config.js');
    assert.match(config, /'commentLayer\.mineBorder': true/);
    assert.match(config, /key === 'commentLayer\.protectCA' \|\| key === 'commentLayer\.mineBorder' \|\| /);
    assert.match(read('src/ModernAdvancedSettingsModel.js'), /'commentLayer\.mineBorder', '自分のコメントに枠を付ける'/);
    assert.match(config, /'commentLayer\.nicoruBorder': true/);
    assert.match(config, /key === 'commentLayer\.nicoruBorder'\) \{/);
    assert.match(read('src/ModernAdvancedSettingsModel.js'), /'commentLayer\.nicoruBorder', 'ニコったコメントに枠を付ける'/);
  });
  it('オフの時はコメント層の body に is-noMineBorder を付け、枠を透明にする（JS と TS が同じ）', () => {
    for (const p of ['packages/zenza/src/commentLayer/NicoCommentCss3PlayerView.js', 'tools/typescript-stage1/comment-src/NicoCommentCss3PlayerView.ts']) {
      const s = read(p);
      assert.match(s, /toggle\('is-noMineBorder', v === false\)/, p);
      assert.match(s, /this\._config\.onkey\('mineBorder', updateMineBorder\)/, p);
      assert.match(s, /\.is-noMineBorder \.nicoChat\.mine:not\(\.nicotta\) \{\n  border-color: transparent;\n\}/, p);
      // Task1162: ニコったコメントの枠
      assert.match(s, /toggle\('is-noNicoruBorder', v === false\)/, p);
      assert.match(s, /this\._config\.onkey\('nicoruBorder', updateNicoruBorder\)/, p);
      assert.match(s, /\.is-noNicoruBorder \.nicoChat\.nicotta \{\n  border-color: transparent;\n\}/, p);
      assert.match(s, /\.is-noMineBorder\.is-noNicoruBorder \.nicoChat\.mine \{\n  border-color: transparent;\n\}/, p);
    }
  });
  it('古い動画のサムネイルは nimg の「ID/ID」（tn.smilevideo.jp は使わない）', () => {
    const s = read('packages/lib/src/nico/nicoUtil.js');
    const start = s.indexOf('getThumbnailUrlByVideoId');
    const body = s.slice(start, s.indexOf('getWatchId', start));
    assert.ok(!/`https:\/\/tn\.smilevideo/.test(body));
    const nicoUtil = {hasLargeThumbnail: id => Number(id.slice(2)) >= 16371888};
    const fn = new Function('nicoUtil', 'return ' + body.replace(/^getThumbnailUrlByVideoId:\s*/, '').replace(/,\s*$/, ''))(nicoUtil);
    assert.strictEqual(fn('sm9'), 'https://nicovideo.cdn.nimg.jp/thumbnails/9/9');
    assert.strictEqual(fn('sm30000000'), 'https://nicovideo.cdn.nimg.jp/thumbnails/30000000/30000000.L');
    assert.strictEqual(fn('sm43104422'), 'https://nicovideo.cdn.nimg.jp/thumbnails/43104422/43104422.L');
    assert.strictEqual(fn('watch'), null);
  });
});
