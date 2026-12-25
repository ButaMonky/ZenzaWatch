'use strict';
// Task1207: 画面サイズ「中」「大」で、記録パネルとしおりの保存一覧がプレイヤーの左右に収まることと、
// プレイリストなどのタブの外側に、余分なスクロールバーが出ないことを確かめる。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');
const pause = ms => new Promise(r => setTimeout(r, ms));
const FLOATING = ['normal', 'big'];

(async () => {
  const page = await openZenzaPage({width: 1217, height: 680});
  try {
    const shot = async name => {
      if (!process.env.ZENZA_SHOT) { return; }
      await pause(400);
      const image = await page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(`${process.env.ZENZA_SHOT}.${name}.png`, Buffer.from(image.result.data, 'base64'));
    };
    const setMode = async (mode, width, height) => {
      await page.setViewport(width, height);
      await page.evaluate(m => ZenzaWatch.config.setValue('screenMode', m), mode);
      await page.waitFor(m => document.body.classList.contains('zenzaScreenMode_' + m), {label: mode}, mode);
    };
    await page.openPlayer('sm9');
    await page.evaluate(async () => {
      const videos = Array.from({length: 139}, (_, i) => ({videoId: 'sm' + (1001 + i), title: '動画 ' + (i + 1)}));
      await window.ZenzaWatch.debug.dialog._sendVideosToPlaylist('replace', videos);
    });

    // どのタブも外側はスクロールできず、プレイリストの操作の行がタブのすぐ下にある
    await setMode('normal', 1217, 680);
    await page.waitFor(() => !!document.querySelector('.playlist-frame iframe'), {label: 'プレイリスト'});
    await page.evaluate(() => document.querySelector('.zenzaWatchVideoInfoPanel').classList.remove('is-loadFailed', 'initializing'));
    for (const tab of ['videoInfoTab', 'relatedVideoTab', 'comment', 'playlist']) {
      await page.click('.tabSelect.' + tab);
      await page.waitFor(t => !!document.querySelector(`.tabs.${t}.activeTab`), {label: tab}, tab);
      const state = await page.evaluate(t => {
        const box = document.querySelector('.tabs.' + t);
        box.scrollTop = 100;
        return {moved: box.scrollTop, bar: box.offsetWidth - box.clientWidth, overflow: getComputedStyle(box).overflowY, over: box.scrollHeight - box.clientHeight};
      }, tab);
      assert.ok(state.moved === 0 && state.bar === 0 && (state.over <= 0 || state.overflow === 'clip'), tab + ' の外側がスクロールできる: ' + JSON.stringify(state));
    }
    const row = await page.evaluate(() => document.querySelector('.playlist-header').getBoundingClientRect().top -
      document.querySelector('.tabSelectContainer').getBoundingClientRect().bottom);
    assert.ok(Math.abs(row) < 1, '「連続再生」の行がずれない: ' + row);
    await shot('playlist');
    // 低いパネルでも、メニューの最後の項目まで届く
    await page.click('.playlist-count .menuTrigger');
    await pause(400);
    const last = await page.evaluate(() => {
      const list = document.querySelector('.playlist-menu .listInner');
      list.scrollTop = list.scrollHeight;
      const item = [...list.querySelectorAll('li')].pop(), r = item.getBoundingClientRect();
      return item.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 3));
    });
    assert.ok(last, 'メニューの最後の項目を押せる');
    await shot('menu');
    await page.click('.playlist-count .menuTrigger');

    const span = selector => page.evaluate(s => {
      const dock = document.querySelector(s), p = dock.closest('.zenzaVideoPlayerDialogInner').getBoundingClientRect();
      return {left: dock.offsetParent.getBoundingClientRect().left + dock.offsetLeft, width: dock.offsetWidth,
        player: [p.left, p.right], wide: dock.scrollWidth > dock.clientWidth + 1};
    }, selector);
    const check = async (name, selector) => {
      for (const [mode, sizes] of [['normal', [[1217, 680], [1920, 1000], [1000, 700], [900, 600], [700, 900]]],
        ['big', [[1217, 680], [1500, 820]]], ['wide', [[1500, 820]]], ['small', [[1500, 820]]]]) {
        for (const [width, height] of sizes) {
          await setMode(mode, width, height);
          const [left, right] = FLOATING.includes(mode) ?
            await page.evaluate(() => { const p = document.querySelector('.zenzaVideoPlayerDialogInner').getBoundingClientRect(); return [Math.max(8, p.left), Math.min(innerWidth - 8, p.right)]; }) : [8, width - 8];
          const expected = Math.min(1100, right - left);
          const label = `${name} ${mode} ${width}x${height}`;
          let s;
          for (let i = 0; i < 30; i++) {
            s = await span(selector);
            if (Math.abs(s.width - expected) <= 1 && s.left >= left - 1 && s.left + s.width <= right + 1) { break; }
            await pause(50);
          }
          const text = label + ' ' + JSON.stringify({...s, left2: left, right, expected});
          assert.ok(Math.abs(s.width - expected) <= 1, '幅が違う ' + text);
          assert.ok(s.left >= left - 1 && s.left + s.width <= right + 1, 'プレイヤーからはみ出す ' + text);
          assert.ok(!s.wide, '中身が横にあふれる ' + text);
          if (mode === 'normal' && width === 1217) { await shot(name); }
        }
      }
      await setMode('normal', 1217, 680);
    };
    await page.click('.recordsSwitch');
    await page.waitFor(() => !document.querySelector('.zenzaRecordsDock').hidden, {label: '記録'});
    await check('records', '.zenzaRecordsDock');
    await page.click('.recordsSwitch');
    await page.click('.playbackPointsSwitch');
    await page.waitFor(() => !!document.querySelector('[data-library-action=open]'), {label: 'しおり'});
    await page.evaluate(() => document.querySelector('[data-library-action=open]').click());
    await page.waitFor(() => !!document.querySelector('.zenzaManualBookmarkDock.zw-library-wide'), {label: '保存一覧'});
    await check('library', '.zenzaManualBookmarkDock');
    assert.deepEqual(page.errors, []);
    console.log('NORMAL_SIZE_PASS');
  } finally { await page.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
