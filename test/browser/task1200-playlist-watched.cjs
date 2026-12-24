'use strict';
// Task1200: 記憶した動画（本物の IndexedDB）からの視聴済みの印と「視聴済み動画を消す」、いいね順、@ジャンプの位置。配布物の画面で確かめる。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');

const root = path.resolve(__dirname, '../..');
const script = path.resolve(root, process.env.ZENZA_LIVE_SCRIPT || 'dist/ZenzaWatch-dev_BM.user.js');
const RECORDS = 10000, ITEMS = 3000;
const LIKES = {sm1: 5, sm2: 70, sm3: 0, sm4: 900};

const handleRequest = (req, res) => {
  const url = new URL(req.url, 'https://' + req.headers.host);
  const json = (status, body) => {
    res.writeHead(status, {'content-type': 'application/json', 'access-control-allow-origin': 'https://www.nicovideo.jp',
      'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'x-frontend-id,x-frontend-version,x-request-with'});
    res.end(JSON.stringify(body));
    return true;
  };
  if (url.host === 'snapshot.search.nicovideo.jp' && url.pathname.endsWith('/contents/search')) {
    const ids = [...url.searchParams].filter(([key]) => key.startsWith('filters[contentId]')).map(([, id]) => id);
    const data = ids.filter(id => id in LIKES).map(id => ({contentId: id, title: '題名 ' + id, viewCounter: 1, commentCounter: 1,
      mylistCounter: 1, likeCounter: LIKES[id], lengthSeconds: 90, thumbnailUrl: 'https://nicovideo.cdn.nimg.jp/thumbnails/1/1', startTime: '2020-01-02T03:04:05+09:00'}));
    return json(200, {meta: {status: 200, totalCount: data.length}, data});
  }
  if (url.host !== 'nvapi.nicovideo.jp') { return false; }
  if (req.method === 'OPTIONS') { return json(204, {}); }
  if (url.pathname === '/v1/users/me') { return json(200, {meta: {status: 200}, data: {user: {id: 77777}}}); }
  return json(404, {meta: {status: 404}});
};

(async () => {
  const page = await openZenzaPage({width: 1200, height: 760, handleRequest, beforeScript: async ({send}) => {
    const source = `if (location.host === 'snapshot.search.nicovideo.jp') { addEventListener('DOMContentLoaded', () => {
      ${fs.readFileSync(path.join(root, 'node_modules/lodash/lodash.min.js'), 'utf8')}\n;${fs.readFileSync(script, 'utf8')}\n}); }`;
    await send('Page.addScriptToEvaluateOnNewDocument', {source});
  }});
  try {
    // 保存先は配布物に作らせてから、記録を入れる（いいね・視聴履歴・ニコられた・あとで見る）
    await page.evaluate(async ({RECORDS}) => {
      const db = await new Promise((resolve, reject) => {
        const open = indexedDB.open('zenzawatch-records', 1);
        open.onupgradeneeded = () => {
          open.result.createObjectStore('videos', {keyPath: 'videoId'});
          open.result.createObjectStore('entries', {keyPath: ['userId', 'kind', 'id']}).createIndex('videoId', 'videoId');
          open.result.createObjectStore('meta', {keyPath: 'key'});
        };
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      const tx = db.transaction(['entries', 'meta'], 'readwrite'), entries = tx.objectStore('entries');
      const put = (kind, id, userId = '77777') => entries.put({userId, kind, id, videoId: id.split('|')[0], at: 1, firstAt: 1, removedAt: null, missingSince: null, localAt: 0});
      put('history', 'sm1'); put('like', 'sm2'); put('nicoru', 'sm3|5|6'); put('watchLater', 'sm4'); put('history', 'sm5', '1');
      for (let i = 0; i < RECORDS; i++) { put('history', 'sm' + (100000 + i)); }
      tx.objectStore('meta').put({key: 'account', userId: '77777'});
      await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
      db.close();
    }, {RECORDS});
    await page.openPlayer('sm9');
    await page.waitFor(() => !!window.ZenzaWatch.debug.dialog?._playlist?._watched?.isReady, {label: '記憶の読み込み'});
    const list = () => page.evaluate(() => window.ZenzaWatch.debug.dialog._playlist.model.items.map(x => x.watchId));
    const menu = name => page.evaluate(s => document.querySelector(`.playlist-menu ${s}`).click(), name);
    const waitList = async (expected, label) => {
      const limit = Date.now() + 8000;
      let now = await list();
      while (JSON.stringify(now) !== JSON.stringify(expected) && Date.now() < limit) { await new Promise(r => setTimeout(r, 50)); now = await list(); }
      assert.deepEqual(now, expected, label);
    };
    await page.evaluate(() => {
      const dialog = window.ZenzaWatch.debug.dialog;
      dialog._state.currentTab = 'playlist';
      dialog._playlist._initializeView();
      dialog._playlist.replaceItems(['sm1', 'sm2', 'sm3', 'sm4', 'sm5', 'sm6'].map(id => ({id, title: id, length_seconds: 60, num_res: 1,
        mylist_counter: 1, view_counter: 1, thumbnail_url: '', first_retrieve: '2020/01/01 00:00:00'})), {});
    });

    // 画面の印。一覧は iframe か shadow DOM の中にあることがある
    const marks = () => page.evaluate(() => {
      const found = [];
      const walk = root => {
        for (const el of root.querySelectorAll('*')) {
          if (el.matches('.videoItem.is-played')) { found.push(el.dataset.watchId); }
          if (el.shadowRoot) { walk(el.shadowRoot); }
          if (el.tagName === 'IFRAME') { try { if (el.contentDocument) { walk(el.contentDocument); } } catch (_) { /* 別の生成元 */ } }
        }
      };
      walk(document);
      return found;
    });
    const waitMarks = async (expected, label) => {
      const limit = Date.now() + 8000;
      let now = await marks();
      while (JSON.stringify(now) !== JSON.stringify(expected) && Date.now() < limit) { await new Promise(r => setTimeout(r, 50)); now = await marks(); }
      assert.deepEqual(now, expected, label);
    };
    await waitMarks(['sm1', 'sm2', 'sm3'], '履歴・いいね・ニコられたに印。あとで見るとほかの人の記録には付けない');
    if (process.env.ZENZA_SHOT) {
      await new Promise(r => setTimeout(r, 1500));
      const image = await page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(process.env.ZENZA_SHOT, Buffer.from(image.result.data, 'base64'));
    }

    // いいね順。sm5・sm6 は数が無い
    await menu('[data-param="like:desc"]');
    await waitList(['sm4', 'sm2', 'sm1', 'sm3', 'sm5', 'sm6'], 'いいねの多い順');

    // 再生した動画の印は、記録に残した時にすぐ付く
    await page.evaluate(() => { window.ZenzaWatch.debug.dialog._recordVideo('history', {videoId: 'sm6', title: 'sm6'}); });
    await waitMarks(['sm2', 'sm1', 'sm3', 'sm6'], '再生した動画の印');

    await menu('[data-command=removePlayedItem]');
    await waitList(['sm4', 'sm5'], '視聴済みを消す');
    assert.equal(await page.evaluate(() => /未視聴にする/.test(document.querySelector('.playlist-menu').textContent)), false);
    const replace = list => page.evaluate(list => window.ZenzaWatch.debug.dialog._playlist.replaceItems(list.map(id => ({id, title: id, length_seconds: 60,
      num_res: 1, mylist_counter: 1, view_counter: 1, thumbnail_url: '', first_retrieve: '2020/01/01 00:00:00'})), {}), list);
    await replace(['sm1', 'sm4', 'sm3', 'sm5']);
    await menu('[data-command=removeUnplayedItem]');
    await waitList(['sm1', 'sm3'], '未視聴を消す');
    await replace(['sm4', 'sm5']);

    // @ジャンプ: 今の動画（sm9）が一覧に入った後で、ジャンプ先の情報が届く
    const jump = await page.evaluate(async () => {
      const dialog = window.ZenzaWatch.debug.dialog, playlist = dialog._playlist;
      playlist.setIndex(0, true);
      let arrive;
      playlist._thumbInfoLoader = {load: id => new Promise(resolve => { arrive = () => resolve({id, title: id, duration: 1, commentCount: 1,
        mylistCount: 1, viewCount: 1, thumbnail: '', postedAt: '2020/01/01 00:00:00', tagList: []}); })};
      const result = [];
      for (const enable of [false, true]) {
        playlist.toggleEnable(enable);
        const id = enable ? 'sm801' : 'sm800';
        dialog.execCommand('nextVideo', id);
        if (!enable) {
          playlist.insertCurrentVideo({watchId: 'sm9', contextWatchId: 'sm9', videoId: 'sm9', title: 'sm9', duration: 1, count: {comment: 1, mylist: 1, view: 1},
            thumbnail: '', postedAt: '2020/01/01 00:00:00', owner: {id: '1', name: 'a'}});
        }
        arrive();
        await new Promise(r => setTimeout(r, 50));
        result.push(playlist.model.items.map(x => x.watchId));
      }
      return result;
    });
    assert.deepEqual(jump, [['sm4', 'sm9', 'sm800', 'sm5'], ['sm4', 'sm9', 'sm801', 'sm800', 'sm5']], '@ジャンプは今の動画の次');

    // 記録1万件・プレイリスト3000件での速さ
    const speed = await page.evaluate(async ITEMS => {
      const playlist = window.ZenzaWatch.debug.dialog._playlist, watched = playlist._watched;
      playlist.replaceItems(Array.from({length: ITEMS}, (_, i) => ({id: 'sm' + (100000 + i * 5), title: 'x', length_seconds: 1, num_res: 1,
        mylist_counter: 1, view_counter: 1, thumbnail_url: '', first_retrieve: '2020/01/01 00:00:00'})), {});
      const items = playlist.model.items;
      let start = performance.now();
      const played = items.filter(item => item.isPlayed).length, judge = performance.now() - start;
      start = performance.now();
      const db = await new Promise(resolve => { const r = indexedDB.open('zenzawatch-records'); r.onsuccess = () => resolve(r.result); });
      const keys = await new Promise(resolve => { const r = db.transaction('entries').objectStore('entries').getAllKeys(); r.onsuccess = () => resolve(r.result.length); });
      const read = performance.now() - start;
      db.close();
      return {played, judge, keys, read, ready: watched.isReady};
    }, ITEMS);
    assert.equal(speed.played, 2000);
    assert.ok(speed.judge < 50, '判定が遅い: ' + JSON.stringify(speed));
    console.log(`3000件の判定 ${speed.judge.toFixed(1)}ms、${speed.keys}件の鍵の読み込み ${speed.read.toFixed(1)}ms`);
    assert.deepEqual(page.errors, []);
    console.log('TASK1200_PLAYLIST_WATCHED=PASS');
  } finally {
    await page.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
