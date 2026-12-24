'use strict';
// Task1196: いいね・ニコられた・しおりなどの一覧から、プレイリストへまとめて送る。配布物の画面で確かめる。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');

const base = Date.parse('2026-12-20T00:00:00Z');
const iso = ms => new Date(ms).toISOString();
const video = id => ({id, title: '動画 ' + id, duration: 100, registeredAt: iso(base - 1e9),
  thumbnail: {listingUrl: 'https://nicovideo.cdn.nimg.jp/thumbnails/1/1'}, owner: {id: '4', name: '投稿者'}});
const likes = [5, 4, 3, 2, 1].map(n => ({likedAt: iso(base + n * 1000), status: n === 4 ? 'deleted' : 'public', thanksMessage: null, video: video('sm10' + n)}));
const nicoru = ['sm201', 'sm201', 'sm202', 'sm201', 'sm103'].map((id, n) => ({id: String(n + 1), createdAt: iso(base - n * 1000),
  commentCreatedAt: iso(base - 1e8), commentVpos: 2000, commentBody: 'コメント' + n, totalCount: 1, video: video(id)}));
const handleRequest = (req, res) => {
  if (req.headers.host !== 'nvapi.nicovideo.jp') { return false; }
  const p = new URL(req.url, 'https://' + req.headers.host).pathname;
  const headers = {'access-control-allow-origin': 'https://www.nicovideo.jp', 'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'x-frontend-id,x-frontend-version,x-request-with', 'access-control-allow-methods': 'GET,POST,PUT,DELETE', 'content-type': 'application/json'};
  if (req.method === 'OPTIONS') { res.writeHead(204, headers); res.end(); return true; }
  const data = p === '/v1/users/me' ? {user: {id: 77777}} :
    p === '/v1/users/me/likes' ? {items: likes, summary: {hasNext: false, canGetNextPage: false}} :
      p === '/v1/users/me/nicoru/receive' ? {items: nicoru, next: null} : null;
  res.writeHead(data ? 200 : 404, headers);
  res.end(JSON.stringify({meta: {status: data ? 200 : 404}, data}));
  return true;
};

(async () => {
  const page = await openZenzaPage({width: 1200, height: 760, handleRequest});
  try {
    const text = selector => page.evaluate(s => document.querySelector(s)?.textContent || '', selector);
    const press = selector => page.evaluate(s => document.querySelector(s).click(), selector);
    // プレイリストの中身は、保存用の書き出しから読む
    const list = () => page.evaluate(() => {
      const playlist = window.ZenzaWatch.debug.dialog._playlist;
      return playlist ? playlist.model.items.map(x => x.watchId) : [];
    });
    const shot = async name => {
      if (!process.env.ZENZA_SHOT) { return; }
      const image = await page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(`${process.env.ZENZA_SHOT}.${name}.png`, Buffer.from(image.result.data, 'base64'));
    };
    const send = async (dock, mode, expected, label) => {
      await press(`${dock} .zw-send-open`);
      await press(`${dock} [data-send-mode=${mode}]`);
      const limit = Date.now() + 5000;
      let now = await list();
      while (JSON.stringify(now) !== JSON.stringify(expected) && Date.now() < limit) {
        await new Promise(r => setTimeout(r, 50));
        now = await list();
      }
      assert.deepEqual(now, expected, label);
    };
    const RECORDS = '.zenzaRecordsDock', POINTS = '.zenzaManualBookmarkDock';

    await page.openPlayer('sm9');
    await page.click('.recordsSwitch');
    await page.waitFor(() => document.querySelectorAll('.zenzaRecordsDock .zwr-row').length === 5 &&
      !!document.querySelector('.znh-dock-header .zlo-idle button'), {label: 'いいねの一覧'});

    // 題名の行に、取得の状態・50件より前・プレイリストへ、が1行で収まる。一覧の上に余分な行が無い
    await page.waitFor(() => /最後に取得/.test(document.querySelector('.znh-dock-header .zwr-status')?.textContent || ''), {label: '状態'});
    const layout = await page.evaluate(() => {
      const rect = s => document.querySelector('.zenzaRecordsDock ' + s).getBoundingClientRect();
      const header = rect('.znh-dock-header'), dock = document.querySelector('.zenzaRecordsDock').getBoundingClientRect();
      const inside = ['.znh-dock-header strong', '.zlo-idle button', '.zw-send-open'].map(rect);
      return {height: header.height, oneRow: inside.every(r => r.top >= header.top && r.bottom <= header.bottom && r.right <= dock.right),
        gap: rect('.zwr-scroll').top - rect('.zwr-tools').bottom, extra: document.querySelector('.zwr-extra').childNodes.length};
    });
    assert.ok(layout.oneRow && layout.height < 48, '題名の行: ' + JSON.stringify(layout));
    assert.ok(layout.gap < 8 && layout.extra === 0, '一覧の上を空けない: ' + JSON.stringify(layout));

    // 見られない動画は送らない。Esc はメニューだけを閉じる
    await press('.zw-send-open');
    assert.equal(await text('.zw-send-head'), '今出ている一覧の動画 4本\n見られない動画1本は送りません');
    await shot('likes');
    await page.send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
    await page.send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
    assert.deepEqual(await page.evaluate(() => [document.querySelector('.zw-send-popup').hidden, document.querySelector('.zenzaRecordsDock').hidden]), [true, false]);

    // 絞り込んだ結果だけを、見えている順で送る
    await page.evaluate(() => { const s = document.querySelector('.zenzaRecords input[type=search]'); s.value = 'sm103'; s.dispatchEvent(new Event('input')); });
    await page.waitFor(() => document.querySelectorAll('.zwr-row').length === 1, {label: '検索'});
    await send(RECORDS, 'last', ['sm103'], '検索した1本');
    await page.evaluate(() => { const s = document.querySelector('.zenzaRecords input[type=search]'); s.value = ''; s.dispatchEvent(new Event('input')); });
    await page.waitFor(() => document.querySelectorAll('.zwr-row').length === 5, {label: '検索を戻す'});
    await send(RECORDS, 'last', ['sm103', 'sm105', 'sm102', 'sm101'], '重複を足さず、最後に追加');

    // ニコられた: 5件のコメントを、動画3本にまとめる
    await press('.zwr-tabs [data-kind=nicoru]');
    await page.waitFor(() => document.querySelectorAll('.zwr-row').length >= 3 && /コメント/.test(document.querySelector('.zwr-body')?.textContent || ''), {label: 'ニコられた'});
    assert.equal(await page.evaluate(() => !!document.querySelector('.znh-dock-header .zlo-idle')), false, 'いいね以外では出さない');
    await press('.zw-send-open');
    assert.match(await text('.zw-send-head'), /動画 3本/);
    await shot('nicoru');
    await press('.zw-send-open');
    await send(RECORDS, 'replace', ['sm201', 'sm202', 'sm103'], '入れ替え');

    // 書き出しの画面では出さない
    await press('.zwr-manage');
    assert.equal(await page.evaluate(() => document.querySelector('.zwr-head-actions').hidden), true);
    await page.waitFor(() => /件/.test(document.querySelector('.zwr-backup [data-kind=bookmark]')?.parentElement.textContent || ''), {label: '件数'});
    await page.evaluate(({base}) => new Promise((resolve, reject) => {
      const open = indexedDB.open('zenzawatch-manual-bookmarks');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction('bookmarks', 'readwrite'), mark = (id, videoId, time) => ({id, videoId, time, label: id, createdAt: base, updatedAt: base + time});
        tx.objectStore('bookmarks').put({videoId: 'sm301', items: [mark('B1', 'sm301', 20), mark('B2', 'sm301', 30)]});
        tx.objectStore('bookmarks').put({videoId: 'sm302', items: [mark('B3', 'sm302', 10)]});
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    }), {base});
    await page.click('.recordsSwitch');

    // しおりの保存一覧
    await page.click('.playbackPointsSwitch');
    await page.waitFor(() => !!document.querySelector('[data-library-action=open]'), {label: 'しおり'});
    await press('[data-library-action=open]');
    await page.waitFor(() => /2 動画/.test(document.querySelector('[data-library-status]')?.textContent || ''), {label: '保存一覧'});
    await press(POINTS + ' .zw-send-open');
    assert.match(await text(POINTS + ' .zw-send-head'), /動画 2本/);
    await page.waitFor(() => {
      const dock = document.querySelector('.zenzaManualBookmarkDock').getBoundingClientRect();
      const last = document.querySelector('.zenzaManualBookmarkDock [data-send-mode=replace]').getBoundingClientRect();
      return last.bottom <= dock.bottom && last.right <= dock.right && last.left >= dock.left;
    }, {label: 'メニューがパネルに収まる'});
    await shot('library');
    await press(POINTS + ' .zw-send-open');
    await send(POINTS, 'last', ['sm201', 'sm202', 'sm103', 'sm301', 'sm302'], '保存一覧から最後に追加');
    assert.deepEqual(page.errors, []);
    console.log('TASK1196_SEND_TO_PLAYLIST=PASS');
  } finally {
    await page.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
