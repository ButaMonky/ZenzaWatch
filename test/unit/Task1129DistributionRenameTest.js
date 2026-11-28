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
  it('differs from the legacy file only in identity, update destination and the distribution marker', () => {
    const legacy = fs.readFileSync(path.join(ROOT, 'dist/ZenzaWatch-dev.user.js'), 'utf8');
    const renamed = fs.readFileSync(path.join(ROOT, 'dist/ZenzaWatch-dev_BM.user.js'), 'utf8');
    const a = legacy.split('\n'), b = renamed.split('\n');
    assert.strictEqual(a.length, b.length);
    const changed = a.map((line, i) => line === b[i] ? null : [line, b[i]]).filter(Boolean);
    assert.deepStrictEqual(changed.map(([, now]) => now.replace(/\s+/g, ' ').trim()), [
      '// @name ZenzaWatch DEV版 (BM ver.)',
      '// @namespace https://github.com/ButaMonky/',
      '// @downloadURL https://github.com/ButaMonky/ZenzaWatch/raw/develop/dist/ZenzaWatch-dev_BM.user.js',
      '// @updateURL https://github.com/ButaMonky/ZenzaWatch/raw/develop/dist/ZenzaWatch-dev_BM.user.js',
      "const DISTRIBUTION = 'BM';"
    ]);
    const old = headerOf('dist/ZenzaWatch-dev.user.js');
    assert.strictEqual(field(old, 'name'), 'ZenzaWatch DEV版 fix playlist', 'existing installs keep updating');
    assert.strictEqual(field(old, 'namespace'), 'https://github.com/segabito/');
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
