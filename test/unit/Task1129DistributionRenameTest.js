'use strict';
// Task1129: 名前を変えた配布物（ZenzaWatch-dev_BM.user.js）と、旧名の配布物に出す移行の案内。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {JSDOM} = require('jsdom');
const {beginSection, createContext, run} = require('../helpers/extractSource');
const ROOT = path.resolve(__dirname, '../..');

const headerOf = file => fs.readFileSync(path.join(ROOT, file), 'utf8').split('// ==/UserScript==')[0];
const field = (head, key) => head.match(new RegExp('^// @' + key + '\\s+([^\\r\\n]+)', 'm'))?.[1]?.trim();

function notice(url = 'https://www.nicovideo.jp/tag/test') {
  const dom = new JSDOM('<!doctype html><body></body>', {url});
  const context = createContext({window: dom.window, document: dom.window.document});
  run(beginSection('src/DistributionNotice.js') + ';globalThis.DistributionNotice = DistributionNotice;', context);
  return {dom, api: context.DistributionNotice, host: () => dom.window.document.getElementById('zenzaDistributionNotice')};
}

describe('Task1129 renamed distribution', () => {
  it('the renamed file has its own identity, update destination and the BM distribution marker', () => {
    // Task1138: 旧名の配布物は 2.7.508-task1137 で更新をやめた（中身は dist-manifest.json の legacyFrozen で固定）。
    // 以前は「旧名と5行だけ違う」ことを確かめていたが、今は BM版だけが更新される。
    const renamed = fs.readFileSync(path.join(ROOT, 'dist/ZenzaWatch-dev_BM.user.js'), 'utf8');
    const bm = headerOf('dist/ZenzaWatch-dev_BM.user.js');
    assert.strictEqual(field(bm, 'name'), 'ZenzaWatch DEV版 (BM ver.)');
    assert.strictEqual(field(bm, 'namespace'), 'https://github.com/ButaMonky/');
    assert.strictEqual(field(bm, 'downloadURL'), 'https://github.com/ButaMonky/ZenzaWatch/raw/develop/dist/ZenzaWatch-dev_BM.user.js');
    assert.strictEqual(field(bm, 'updateURL'), 'https://github.com/ButaMonky/ZenzaWatch/raw/develop/dist/ZenzaWatch-dev_BM.user.js');
    assert(renamed.includes("const DISTRIBUTION = 'BM';"));
    assert(!renamed.includes("const DISTRIBUTION = 'legacy';"));
    const legacy = fs.readFileSync(path.join(ROOT, 'dist/ZenzaWatch-dev.user.js'), 'utf8');
    const old = headerOf('dist/ZenzaWatch-dev.user.js');
    assert.strictEqual(field(old, 'name'), 'ZenzaWatch DEV版 fix playlist', 'the frozen legacy file keeps its identity');
    assert.strictEqual(field(old, 'namespace'), 'https://github.com/segabito/');
    assert.strictEqual(field(old, 'version'), '2.7.508-task1137', 'the legacy file is frozen at its last version');
    assert(legacy.includes("const DISTRIBUTION = 'legacy';"), 'the frozen legacy file still shows the migration notice');
  });

  it('build.js no longer writes the legacy file (Task1138)', () => {
    const build = fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8');
    assert(build.includes("const LEGACY_FROZEN_DIST = 'dist/ZenzaWatch-dev.user.js';"));
    assert(/commitOutputs\(outputs\.filter\(\(\{outFile\}\) => outFile !== LEGACY_FROZEN_DIST\)\)/.test(build));
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist-manifest.json'), 'utf8'));
    assert(!manifest.active.files.some(f => f.file === 'dist/ZenzaWatch-dev.user.js'));
    assert(manifest.legacyFrozen.files.some(f => f.file === 'dist/ZenzaWatch-dev.user.js'));
  });

  it('README installs the renamed file', () => {
    const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    assert(readme.includes('### かんたんインストール'));
    assert(readme.includes('https://raw.githubusercontent.com/ButaMonky/ZenzaWatch/develop/dist/ZenzaWatch-dev_BM.user.js'));
  });

  it('the legacy build shows the notice once with a link to the easy-install section', async () => {
    const h = notice();
    assert.strictEqual(h.api.shouldShow('BM', h.dom.window), false);
    h.api.show('legacy', h.dom.window, 0);
    assert.strictEqual(h.host(), null, 'waits until the page settles');
    await new Promise(r => setTimeout(r, 10));
    const root = h.host().shadowRoot;
    const link = root.querySelector('[data-act=install]');
    assert.strictEqual(link.getAttribute('href'), 'https://github.com/ButaMonky/ZenzaWatch#' + encodeURIComponent('かんたんインストール'));
    assert.strictEqual(link.getAttribute('target'), '_blank');
    h.api.show('legacy', h.dom.window, 0);
    await new Promise(r => setTimeout(r, 10));
    assert.strictEqual(h.dom.window.document.querySelectorAll('#zenzaDistributionNotice').length, 1);
  });

  it('"later" hides it for the session and "never" for good', () => {
    const later = notice();
    later.api.render(later.dom.window.document);
    later.host().shadowRoot.querySelector('[data-act=later]').click();
    assert.strictEqual(later.host(), null);
    assert.strictEqual(later.api.shouldShow('legacy', later.dom.window), false);
    later.dom.window.sessionStorage.clear();
    assert.strictEqual(later.api.shouldShow('legacy', later.dom.window), true);

    const never = notice();
    never.api.render(never.dom.window.document);
    never.host().shadowRoot.querySelector('[data-act=never]').click();
    never.dom.window.sessionStorage.clear();
    assert.strictEqual(never.api.shouldShow('legacy', never.dom.window), false);
  });

  it('does not show outside niconico', () => {
    const h = notice('https://www.google.com/search?q=sm9');
    assert.strictEqual(h.api.shouldShow('legacy', h.dom.window), false);
  });
});
