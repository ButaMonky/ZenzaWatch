'use strict';
// Task1203: ボタンから開くメニューは、押したボタンの大きさからその場で広がる。
// 実際のマウスで、開く・もう一度押すと閉じる・項目が押せる・プレイヤーからはみ出さない・見出しがボタンと重ならないことを確かめる。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function check(screenMode, menus) {
  const page = await openZenzaPage({width: 1280, height: 800, beforeScript: ({evaluate}) => evaluate(() => {
    const original = window.fetch.bind(window);
    window.fetch = (url, options) => new URL(url, location.href).pathname === '/v1/users/me/mylists' ?
      Promise.resolve(Response.json({meta: {status: 200}, data: {mylists: [
        {id: 40, name: '作業用BGM', isPublic: true}, {id: 41, name: 'あとで見返す', isPublic: false}]}})) : original(url, options);
  })});
  try {
    await page.openPlayer('sm9');
    await page.evaluate(m => ZenzaWatch.config.setValue('screenMode', m), screenMode);
    await page.waitFor(m => !!document.querySelector('.zenzaScreenMode_' + m), {label: screenMode}, screenMode);
    // 動画の情報が取れないこの環境では、プレイリストは自分で用意させる
    await page.evaluate(async () => {
      const dialog = window.ZenzaWatch.debug.dialog;
      await dialog._initializePlaylist();
      dialog._playlist._initializeView();
    });
    await page.waitFor(() => !!document.querySelector('.playlist-count .menuTrigger') &&
      document.querySelectorAll('.mylistSelectMenu .mylistLink').length === 2, {label: 'menus'});
    await page.evaluate(() => {
      document.querySelectorAll('.is-loadFailed').forEach(x => x.classList.remove('is-loadFailed'));
      window.menuCommands = [];
      document.addEventListener('command', e => window.menuCommands.push([e.detail.command, e.detail.param]), true);
    });
    await sleep(700);
    const move = p => page.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: p.x, y: p.y});
    const at = selector => page.evaluate(s => {
      const r = document.querySelector(s).getBoundingClientRect();
      return {x: r.left + r.width / 2, y: r.top + r.height / 2};
    }, selector);
    const press = async p => {
      await move(p);
      for (const type of ['mousePressed', 'mouseReleased']) {
        await page.send('Input.dispatchMouseEvent', {type, x: p.x, y: p.y, button: 'left', clickCount: 1});
      }
    };
    const state = (menu, trigger) => page.evaluate((menu, trigger) => {
      const el = document.querySelector(menu), css = getComputedStyle(el);
      const box = r => ({left: r.left, top: r.top, right: r.right, bottom: r.bottom});
      const m = box(el.getBoundingClientRect()), t = box(document.querySelector(trigger).getBoundingClientRect());
      const c = box(el.querySelector('.caption').getBoundingClientRect());
      const li = el.querySelector('li:not(.selected)').getBoundingClientRect();
      const hit = document.elementFromPoint(li.left + li.width / 2, li.top + li.height / 2);
      return {visibility: css.visibility, opacity: Number(css.opacity), clip: css.clipPath, m, t, c, vw: innerWidth, vh: innerHeight,
        hit: !!hit && el.contains(hit), overflow: [...el.querySelectorAll('li')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent.trim())};
    }, menu, trigger);

    for (const {name, tab, trigger, menu} of menus) {
      const label = `${screenMode}:${name}`;
      if (tab) { await press(await at(tab)); await sleep(300); }
      const button = await at(trigger);
      await press(button);
      await sleep(60);
      const mid = await state(menu, trigger);
      assert.ok(mid.visibility === 'visible' && !/^inset\(0px round/.test(mid.clip), `${label} は途中の大きさを通って広がる: ${mid.clip}`);
      await sleep(400);
      const open = await state(menu, trigger);
      const text = `${label} ${JSON.stringify(open)}`;
      assert.equal(open.visibility, 'visible', text);
      assert.equal(open.opacity, 1, text);
      assert.match(open.clip, /^inset\(0px round 10px\)$/, text);
      assert.ok(open.m.left >= 0 && open.m.right <= open.vw && open.m.top >= -3 && open.m.bottom <= open.vh + 3, '画面に収まる ' + text);
      assert.ok(button.x > open.m.left && button.x < open.m.right && button.y > open.m.top && button.y < open.m.bottom, 'ボタンを含む大きさに広がる ' + text);
      assert.ok(open.c.right <= open.t.left + 1 || open.c.left >= open.t.right - 1, '見出しがボタンと重ならない ' + text);
      assert.ok(open.hit, '項目の上に何も被らない ' + text);
      assert.deepEqual(open.overflow, [], '項目の文字が切れない ' + text);
      if (process.env.ZENZA_SHOT) {
        const image = await page.send('Page.captureScreenshot', {format: 'png'});
        fs.writeFileSync(`${process.env.ZENZA_SHOT}.${screenMode}-${name}.png`, Buffer.from(image.result.data, 'base64'));
      }
      await press(button);
      await sleep(350);
      const closed = await state(menu, trigger);
      assert.equal(closed.visibility, 'hidden', `${label} はもう一度押すと閉じる`);
    }
    if (screenMode === 'normal') {
      // 項目を押すとコマンドが届き、メニューが閉じる
      await press(await at('.tabSelect.playlist'));
      await sleep(300);
      await press(await at('.playlist-count .menuTrigger'));
      await sleep(400);
      await press(await at('.playlist-menu [data-param="view:desc"]'));
      await sleep(400);
      assert.deepEqual(await page.evaluate(() => [getComputedStyle(document.querySelector('.playlist-menu')).visibility,
        document.querySelector('.playlist-menu [data-param="view:desc"]').classList.contains('selected')]), ['hidden', true]);
      await press(await at('.playbackRateMenu'));
      await sleep(400);
      await press(await at('.playbackRateSelectMenu [data-param="1.5"]'));
      await page.waitFor(() => document.querySelector('.playbackRateSelectMenu [data-param="1.5"]').classList.contains('selected'), {label: '1.5倍'});
      // 動きを減らす設定では、すぐ開く
      await page.send('Emulation.setEmulatedMedia', {features: [{name: 'prefers-reduced-motion', value: 'reduce'}]});
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.playlist-menu')).transitionProperty), 'none');
    }
    console.log('GROW_MENUS_PASS', screenMode);
  } finally {
    await page.close();
  }
}

const speed = {name: 'speed', trigger: '.playbackRateMenu > .controlButtonInner', menu: '.playbackRateSelectMenu'};
const screen = {name: 'screen', trigger: '.screenModeMenu > .controlButtonInner', menu: '.screenModeSelectMenu'};
const my = {name: 'mylist', trigger: '.mylistAddMenu > .menuButtonInner', menu: '.mylistSelectMenu'};
Promise.all([
  check('normal', [speed, screen, my,
    {name: 'playlist', tab: '.tabSelect.playlist', trigger: '.playlist-count .menuTrigger', menu: '.playlist-menu'},
    {name: 'comment', tab: '.tabSelect.comment', trigger: '.commentPanel-menu-toggle .menuTrigger', menu: '.commentPanel-menu'}]),
  check('wide', [speed, screen, my, {name: 'toolbar', trigger: '.fullscreenControlBarModeMenu > .controlButtonInner', menu: '.fullscreenControlBarModeSelectMenu'}]),
  check('small', [speed, screen, my])
]).catch(e => { console.error(e); process.exit(1); });
