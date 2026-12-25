'use strict';
// Task1206: コメントのメニューの「文字順」を実際に押すと、一覧が本文の順に並び、印が付くこと。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const page = await openZenzaPage({width: 1280, height: 800});
  try {
    await page.openPlayer('sm9');
    await page.waitFor(() => !!document.querySelector('.commentPanel-menu-toggle .menuTrigger'), {label: 'menu'});
    // この環境では動画の情報が取れないので、コメントだけを渡す
    await page.evaluate(() => {
      document.querySelectorAll('.is-loadFailed').forEach(x => x.classList.remove('is-loadFailed'));
      window.commentPanel = window.ZenzaWatch.debug.commentPanel;
      const naka = [['草', 100], ['うぽつ', 200], ['10', 300], ['アメ', 400], ['2', 500], ['草', 50], ['wwww', 600], ['いいね', 700]]
        .map(([text, vpos], i) => ({text, vpos, date: 1700000000 + i, no: i + 1, cmd: '', userId: 'u' + i, nicoru: 0, fork: 0}));
      window.commentPanel._model.setChatList({top: [], naka, bottom: []});
    });
    const press = async selector => {
      const {x, y} = await page.evaluate(s => {
        const r = document.querySelector(s).getBoundingClientRect();
        return {x: r.left + r.width / 2, y: r.top + r.height / 2};
      }, selector);
      await page.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x, y});
      for (const type of ['mousePressed', 'mouseReleased']) {
        await page.send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
      }
      await sleep(500);
    };
    const shot = async name => {
      if (!process.env.ZENZA_SHOT) { return; }
      const image = await page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(`${process.env.ZENZA_SHOT}.${name}.png`, Buffer.from(image.result.data, 'base64'));
    };
    const rows = () => page.evaluate(() => {
      const doc = window.commentPanel._view._listView.frameLayer.frame.contentDocument;
      return [...doc.querySelectorAll('.commentListItem')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
        .map(x => x.querySelector('.text').textContent.trim());
    });
    const trigger = '.commentPanel-menu-toggle .menuTrigger';
    await press('.tabSelect.comment');
    await press(trigger);
    await press('.commentPanel-menu [data-param="text"]');
    await sleep(800);
    assert.deepEqual(await rows(), ['2', '10', 'wwww', 'アメ', 'いいね', 'うぽつ', '草', '草']);
    await press(trigger);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.commentPanel-menu [data-command="sortBy"].selected')].map(x => x.textContent)), ['文字順']);
    await shot('sorted');
    await press('.commentPanel-menu [data-param="vpos"]');
    await sleep(800);
    assert.deepEqual(await rows(), ['草', '草', 'うぽつ', '10', 'アメ', '2', 'wwww', 'いいね']);
    console.log('COMMENT_TEXT_SORT_PASS');
  } finally {
    await page.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
