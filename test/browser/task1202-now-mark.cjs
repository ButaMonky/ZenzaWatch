'use strict';
// Task1202: プレイリストの「いまここ」。スクロールバーには操作を通す細い線だけを置き、
// 再生中の動画が見えない時だけ、その向きの矢印の付いた丸いボタンを出す。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');

const COUNT = 120, ACTIVE = 60;

(async () => {
  const page = await openZenzaPage({width: 1200, height: 760});
  try {
    await page.openPlayer('sm9');
    await page.evaluate(async count => {
      const videos = Array.from({length: count}, (_, i) => ({videoId: 'sm' + (1001 + i), title: '動画 ' + (i + 1)}));
      await window.ZenzaWatch.debug.dialog._sendVideosToPlaylist('replace', videos);
    }, COUNT);
    await page.click('.tabSelect.playlist');
    await page.evaluate(index => window.ZenzaWatch.debug.dialog._playlist.setIndex(index, true), ACTIVE);
    await page.waitFor(() => !!document.querySelector('.playlist-frame iframe')?.contentDocument.querySelector('.is-active'), {label: '再生中の動画'});
    // 開いた直後の自動の移動（1秒後）が終わるのを待つ
    await new Promise(r => setTimeout(r, 1300));

    const state = () => page.evaluate(() => {
      const doc = document.querySelector('.playlist-frame iframe').contentDocument, view = doc.defaultView;
      const button = doc.querySelector('.scrollToActive'), line = doc.querySelector('.nowLine'), style = view.getComputedStyle(button);
      const box = button.getBoundingClientRect(), lineBox = line.getBoundingClientRect(), top = doc.querySelector('.scrollToTop').getBoundingClientRect();
      const blocked = [];
      for (let y = 0; y < view.innerHeight; y++) {
        for (const x of [view.innerWidth - 1, view.innerWidth - 8, view.innerWidth - 16]) {
          const hit = doc.elementFromPoint(x, y);
          if (hit && hit.closest('.command:not([data-command=select]), .nowLine')) { blocked.push([x, y]); }
        }
      }
      return {shown: style.visibility === 'visible', arrow: view.getComputedStyle(button, '::before').content.replace(/"/g, ''),
        line: {shown: view.getComputedStyle(line).display !== 'none', height: lineBox.height, at: (lineBox.top + lineBox.height / 2) / view.innerHeight},
        gap: top.left - box.right, sameRow: box.top === top.top, blocked: blocked.length};
    });
    const scroll = where => page.evaluate(where => {
      const box = document.querySelector('.playlist-frame iframe').contentDocument.querySelector('#listContainer');
      box.scrollTop = where === 'end' ? box.scrollHeight : where;
    }, where);
    const waitState = async (expected, label) => {
      const limit = Date.now() + 3000;
      let now = await state();
      while ((now.shown !== expected.shown || (expected.shown && now.arrow !== expected.arrow)) && Date.now() < limit) {
        await new Promise(r => setTimeout(r, 50));
        now = await state();
      }
      assert.equal(now.shown, expected.shown, label);
      if (expected.shown) { assert.equal(now.arrow, expected.arrow, label); }
      assert.equal(now.blocked, 0, label + ': スクロールバーの上をふさがない');
      return now;
    };
    const shot = async name => {
      if (!process.env.ZENZA_SHOT) { return; }
      const image = await page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(`${process.env.ZENZA_SHOT}.${name}.png`, Buffer.from(image.result.data, 'base64'));
    };

    await scroll(0);
    const below = await waitState({shown: true, arrow: '↓'}, '下にある時');
    assert.ok(below.line.shown && below.line.height <= 6, '細い線を出す: ' + JSON.stringify(below.line));
    assert.ok(Math.abs(below.line.at - (ACTIVE + 0.5) / COUNT) < 0.01, '線は並び順の位置: ' + JSON.stringify(below.line));
    assert.ok(below.gap >= 4 && below.sameRow, '「一番上へ」の隣に重ならずに並ぶ: ' + JSON.stringify(below));
    await new Promise(r => setTimeout(r, 300));
    await shot('below');
    await scroll('end');
    await waitState({shown: true, arrow: '↑'}, '上にある時');
    await new Promise(r => setTimeout(r, 300));
    await shot('above');

    // 本物のクリックで再生中の動画へ移り、見えている間はボタンを消す
    const point = await page.evaluate(() => {
      const frame = document.querySelector('.playlist-frame iframe'), outer = frame.getBoundingClientRect();
      const inner = frame.contentDocument.querySelector('.scrollToActive').getBoundingClientRect();
      return {x: outer.left + inner.left + inner.width / 2, y: outer.top + inner.top + inner.height / 2};
    });
    await page.clickAt(point.x, point.y);
    await waitState({shown: false}, '押すと移動して消える');
    assert.equal(await page.evaluate(() => {
      const doc = document.querySelector('.playlist-frame iframe').contentDocument;
      const box = doc.querySelector('.is-active').getBoundingClientRect();
      return box.top > -box.height / 2 && box.bottom < doc.defaultView.innerHeight + box.height / 2;
    }), true, '再生中の動画が見える');
    await shot('visible');

    // スクロールしなくても、再生中の動画が変われば付け直す
    await page.evaluate(() => {
      const list = window.ZenzaWatch.debug.dialog._playlist;
      list.scrollToActiveItem = () => {};
      list.setIndex(0, true);
    });
    await waitState({shown: true, arrow: '↑'}, '再生中の動画が変わった時');

    // 関連動画の一覧には出さない
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('iframe')].every(frame => {
      const doc = frame.contentDocument, button = doc && doc.querySelector('.scrollToActive');
      return !button || doc.body.classList.contains('playlist') ||
        [button, doc.querySelector('.nowLine')].every(x => doc.defaultView.getComputedStyle(x).display === 'none');
    })), true, 'ほかの一覧には出さない');
    assert.deepEqual(page.errors, []);
    console.log('TASK1202_NOW_MARK=PASS');
  } finally {
    await page.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
