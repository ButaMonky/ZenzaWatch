'use strict';
// Task1204: 共有ボタンに乗せて出るメニューは、マウスをゆっくり・斜めに動かしても、項目に届くまで消えない。
const assert = require('node:assert/strict');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const page = await openZenzaPage({width: 1280, height: 800});
  try {
    await page.openPlayer('sm9');
    await page.evaluate(() => {
      window.shared = [];
      document.addEventListener('command', e => {
        if (!/^share/.test(e.detail.command)) { return; }
        window.shared.push(e.detail.command);
        e.stopImmediatePropagation();
      }, true);
    });
    const visible = () => page.evaluate(() => document.querySelector('.shareQuickActions').getClientRects().length > 0);
    const commands = ['shareNicoNext30', 'shareZenzaFull'];
    for (const mode of ['normal', 'small']) {
      await page.evaluate(m => ZenzaWatch.config.setValue('screenMode', m), mode);
      await page.waitFor(m => !!document.querySelector('.zenzaScreenMode_' + m), {label: mode}, mode);
      await sleep(700);
      const button = await page.center('.zenzaTweetButton');
      for (const command of commands) {
        for (const dx of [-12, 0, 12]) {
          const from = {x: button.x + dx, y: button.y};
          await page.mouseMove(200, 400);
          await page.waitFor(() => !document.querySelector('.shareQuickActions').getClientRects().length, {label: '離れたら閉じる'});
          await page.mouseMove(from.x, from.y);
          await sleep(200);
          const to = await page.center(`[data-command=${command}]`);
          const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 6);
          for (let i = 1; i <= steps; i++) {
            const x = from.x + (to.x - from.x) * i / steps, y = from.y + (to.y - from.y) * i / steps;
            await page.mouseMove(x, y);
            await sleep(10);
            assert.ok(await visible(), `${mode} ${command} ${dx}: ボタンから ${Math.round(x - button.x)},${Math.round(y - button.y)} の所で消えた`);
          }
          await sleep(600);
          assert.ok(await visible(), '項目に乗せている間は消えない');
        }
        await page.click(`[data-command=${command}]`);
        assert.equal(await page.evaluate(() => window.shared.pop()), command, '押せる');
        await page.evaluate(() => document.activeElement.blur());
      }
    }
    assert.deepEqual(page.errors, []);
    console.log('TASK1204_SHARE_MENU_PATH=PASS');
  } finally {
    await page.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
