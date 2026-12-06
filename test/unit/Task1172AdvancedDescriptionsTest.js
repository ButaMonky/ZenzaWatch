'use strict';
// Task1172: 上級者設定の項目には、どれにも説明文がある（説明の無い76項目に足した）。設定画面には安全モードのボタン。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

/** group('分類','小分類',[ ['key','名前',{…}], … ]) の項目を取り出す */
function groupEntries(source) {
  const out = [];
  const skipString = (s, i) => { const q = s[i]; i++; while (s[i] !== q) { if (s[i] === '\\') i++; i++; } return i; };
  for (const m of source.matchAll(/\.\.\.group\('([^']*)','([^']*)',\[/g)) {
    let i = m.index + m[0].length - 1, depth = 0;
    const start = i;
    for (;; i++) {
      const c = source[i];
      if (c === "'" || c === '"' || c === '`') { i = skipString(source, i); continue; }
      if (c === '[' || c === '{' || c === '(') depth++;
      if (c === ']' || c === '}' || c === ')') { depth--; if (depth === 0) break; }
    }
    const body = source.slice(start + 1, i);
    let d = 0, cur = '';
    for (let j = 0; j < body.length; j++) {
      const c = body[j];
      if (c === "'" || c === '"' || c === '`') { const k = skipString(body, j); cur += body.slice(j, k + 1); j = k; continue; }
      if ('[{('.includes(c)) d++;
      if (']})'.includes(c)) d--;
      cur += c;
      if (d === 0 && c === ']') { out.push({group: m[1] + ' / ' + m[2], text: cur.trim().replace(/^,/, '').trim()}); cur = ''; }
    }
  }
  return out.map(e => ({...e, key: (/^\['([^']+)'/.exec(e.text) || [])[1]})).filter(e => e.key);
}

describe('Task1172 上級者設定の説明・設定画面の安全モード', () => {
  it('上級者設定のどの項目にも説明文がある', () => {
    const entries = groupEntries(read('tools/typescript-stage1/advanced-src/ModernAdvancedSettingsModel.ts'));
    assert.ok(entries.length > 200, String(entries.length));
    const missing = entries.filter(e => !/description\s*:/.test(e.text)).map(e => e.group + ' ' + e.key);
    assert.deepStrictEqual(missing, []);
  });
  it('実際の動きと合わせて直した説明（NGワード・タッチ・装飾枠）', () => {
    const s = read('src/ModernAdvancedSettingsModel.js');
    assert.match(s, /英字の大文字・小文字は区別しません。全角と半角は別の文字として扱います/);
    assert.match(s, /2本指で上下になぞると再生速度を上げ下げ/);
    assert.match(s, /\['enableAdDecoration', *'関連動画で広告の装飾枠を表示'/);
  });
  it('設定画面の上（上級者設定の隣）に安全モードのボタンと詳しい説明', () => {
    const s = read('packages/components/src/element/SettingPanelElement.js');
    assert.match(s, /data-command="openAdvancedSettings">上級者設定を開く<\/button>\s*<!-- Task1172/);
    assert.match(s, /data-command="toggleSafeMode"/);
    assert.match(s, /安全モードで直る → 設定のどれかが原因です/);
    assert.match(s, /class="command safe-mode-button" data-command="toggleSafeMode"\s*title="【安全モードとは】/);
    assert.match(s, /sessionStorage\.setItem\('ZenzaWatchSafeMode', '1'\)/);
  });
});
