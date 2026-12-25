'use strict';
// Task1205: 記録パネルと、しおりの保存一覧の動画が、右クリックや Ctrl+クリックで本物のリンクとして働くこと。普通に押した時は今まで通り。
const assert = require('node:assert/strict');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');

const base = Date.parse('2026-12-20T00:00:00Z'), iso = ms => new Date(ms).toISOString();
const likes = [101, 102, 103].map(n => ({likedAt: iso(base - n * 1000), status: 'public', thanksMessage: null, video: {id: 'sm' + n, title: '動画の題名 ' + n,
  duration: 200, registeredAt: iso(base), thumbnail: {listingUrl: 'https://nicovideo.cdn.nimg.jp/thumbnails/1/1'}, owner: {id: '4', name: 'みなと工房'}}}));
const handleRequest = (req, res) => {
  const url = new URL(req.url, 'https://' + req.headers.host), p = url.pathname;
  if (url.host !== 'nvapi.nicovideo.jp') { return false; }
  const headers = {'access-control-allow-origin': 'https://www.nicovideo.jp', 'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'x-frontend-id,x-frontend-version,x-request-with', 'access-control-allow-methods': 'GET,POST,PUT,DELETE', 'content-type': 'application/json'};
  if (req.method === 'OPTIONS') { res.writeHead(204, headers); res.end(); return true; }
  const data = p === '/v1/users/me' ? {user: {id: 77}} : p === '/v1/users/me/likes' ? {items: likes, summary: {hasNext: false, canGetNextPage: false}} : null;
  res.writeHead(data ? 200 : 404, headers);
  res.end(JSON.stringify({meta: {status: data ? 200 : 404}, data}));
  return true;
};
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const page = await openZenzaPage({width: 1500, height: 820, handleRequest,
    chromeArgs: ['--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4']});
  try {
    const mouse = async (selector, button, modifiers = 0) => {
      const {x, y} = await page.center(selector);
      await page.mouseMove(x, y);
      for (const type of ['mousePressed', 'mouseReleased']) { await page.send('Input.dispatchMouseEvent', {type, x, y, button, clickCount: 1, modifiers}); }
      await pause(150);
    };
    const tabs = async () => (await page.send('Target.getTargets')).result.targetInfos.filter(t => t.type === 'page');
    const opened = () => page.evaluate(() => window.__opened.splice(0));
    /** 実際のマウスで、リンクとして働くことを確かめる。 */
    const checkLink = async (selector, id) => {
      const url = 'https://www.nicovideo.jp/watch/' + id;
      await mouse(selector, 'right');
      assert.deepEqual(await page.evaluate(() => window.__menus.splice(0)), [{href: url, prevented: false}], selector + ' を右クリックした時のリンク先');
      for (const [label, button, modifiers] of [['Ctrl+クリック', 'left', 2], ['中クリック', 'middle', 0]]) {
        const before = new Set((await tabs()).map(t => t.targetId));
        await mouse(selector, button, modifiers);
        let added = [];
        for (let i = 0; i < 30 && !added.some(t => t.url === url); i++) { await pause(100); added = (await tabs()).filter(t => !before.has(t.targetId)); }
        assert.deepEqual(added.map(t => t.url), [url], `${selector} の${label}は、新しいタブで開く`);
        for (const t of added) { await page.send('Target.closeTarget', {targetId: t.targetId}); }
      }
      await page.send('Page.bringToFront');
      assert.deepEqual(await opened(), [], '新しいタブで開く時は、プレイヤーの動画を変えない');
      // 乗せたままにしても、Zen ボタンを重ねない
      const {x, y} = await page.center(selector);
      await page.mouseMove(x + 2, y);
      await pause(800);
      assert.equal(await page.evaluate(() => document.querySelectorAll('.ZenButton.show').length), 0, selector + ' に Zen ボタンを出さない');
    };

    await page.openPlayer('sm9');
    await page.evaluate(() => {
      window.__menus = [];
      window.addEventListener('contextmenu', e => { setTimeout(() => window.__menus.push({href: e.target.closest('a[href]')?.href || null, prevented: e.defaultPrevented})); }, true);
      window.__opened = [];
      window.ZenzaWatch.emitter.on('DialogPlayerOpen', id => { window.__opened.push(id); });
    });

    // 記録パネル（4つの配置）
    await page.evaluate(() => window.ZenzaWatch.config.setValue('records.closeOnOpen', false));
    await page.click('.recordsSwitch');
    await page.waitFor(() => document.querySelectorAll('.zenzaRecordsDock .zwr-row').length === 3, {label: 'いいねの一覧'});
    await pause(400);
    for (const layout of ['list', 'table', 'cards', 'side']) {
      await page.evaluate(id => document.querySelector(`.zenzaRecordsDock .zwr-layouts [data-layout=${id}]`).click(), layout);
      await pause(200);
      const row = '.zenzaRecordsDock [data-video-id=sm102] ';
      for (const part of ['.zwr-title', '.zwr-thumb']) {
        await checkLink(row + part, 'sm102');
        assert.equal(await page.evaluate(s => getComputedStyle(document.querySelector(s)).textDecorationLine, '.zenzaRecordsDock [data-video-id=sm101] ' + part), 'none');
      }
    }
    for (const [part, id] of [['.zwr-title', 'sm102'], ['.zwr-thumb', 'sm103']]) {
      await mouse(`.zenzaRecordsDock [data-video-id=${id}] ${part}`, 'left');
      await page.waitFor(() => window.__opened.length > 0, {label: part + ' を押した時の再生'});
      assert.deepEqual(await opened(), [id], '普通に押すと、今まで通りプレイヤーで開く');
    }
    assert.equal(await page.evaluate(() => location.pathname), '/tag/test', 'ページは移動しない');
    await page.click('.recordsSwitch');

    // しおりの保存一覧
    await page.click('.playbackPointsSwitch');
    await page.waitFor(() => !!document.querySelector('[data-library-action=open]'), {label: 'しおり'});
    await page.evaluate(() => document.querySelector('[data-library-action=open]').click());
    await page.waitFor(() => /^0 動画/.test(document.querySelector('[data-library-status]')?.textContent || ''), {label: '空の保存一覧'});
    await page.evaluate(async base => {
      document.querySelector('[data-library-action=back]').click();
      await new Promise((resolve, reject) => {
        const open = indexedDB.open('zenzawatch-manual-bookmarks');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('bookmarks', 'readwrite');
          for (const id of ['sm101', 'sm102']) { tx.objectStore('bookmarks').put({videoId: id, items: [{id: 'B' + id, videoId: id, time: 30, label: 'サビ', createdAt: base, updatedAt: base}]}); }
          tx.oncomplete = () => { open.result.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
      });
      document.querySelector('[data-library-action=open]').click();
    }, base);
    await page.waitFor(() => document.querySelectorAll('[data-library-video]').length === 2, {label: '保存一覧'});
    await pause(500);
    const group = '[data-library-video=sm102]';
    for (const layout of ['list', 'table', 'cards', 'side']) {
      await page.evaluate(id => document.querySelector(`[data-library-action=layout][data-layout=${id}]`).click(), layout);
      await pause(200);
      for (const part of [' .zw-library-title', ' .zw-library-thumbnail-frame']) {
        await checkLink(group + part, 'sm102');
        // 普通に押すと、今まで通り行が開き、もう一度押すと閉じる
        for (const expected of [true, false]) {
          await mouse(group + part, 'left');
          assert.equal(await page.evaluate(s => document.querySelector(s).open, group), expected, layout + part + ' を押した時の開閉');
        }
        assert.ok(await page.evaluate(s => document.activeElement === document.querySelector(s + '>summary'), group), 'キーボードの位置は行に残る');
      }
    }
    assert.deepEqual(await opened(), []);
    assert.deepEqual(page.errors, []);
    console.log('TASK1205_VIDEO_LINKS=PASS');
  } finally {
    await page.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
