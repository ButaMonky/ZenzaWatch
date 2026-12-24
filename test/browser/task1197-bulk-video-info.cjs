'use strict';
// Task1197: プレイリストへまとめて入れる動画の情報を、スナップショット検索API（1回100本）から取ってそろえる。
// 通信用の窓（iframe）にも配布物を入れて、本番と同じ道（窓を通した通信）で確かめる。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');

const root = path.resolve(__dirname, '../..');
const script = path.resolve(root, process.env.ZENZA_LIVE_SCRIPT || 'dist/ZenzaWatch-dev_BM.user.js');
const COUNT = 250, MISSING = 'sm1003';

const run = async gateWorks => {
  const asked = [], single = [];
  const handleRequest = (req, res) => {
    const url = new URL(req.url, 'https://' + req.headers.host);
    const json = (status, body) => {
      res.writeHead(status, {'content-type': 'application/json', 'access-control-allow-origin': 'https://www.nicovideo.jp',
        'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'x-frontend-id,x-frontend-version'});
      res.end(JSON.stringify(body));
      return true;
    };
    if (url.host === 'snapshot.search.nicovideo.jp') {
      if (!url.pathname.endsWith('/contents/search')) { return json(404, {}); }
      const ids = [...url.searchParams].filter(([key]) => key.startsWith('filters[contentId]')).map(([, id]) => id);
      asked.push(ids);
      // 並びは頼んだ順とは限らない。索引に無い動画は返らない
      const data = ids.filter(id => id !== MISSING).reverse().map(id => ({contentId: id, title: '題名 ' + id, viewCounter: 1234, commentCounter: 56,
        mylistCounter: 7, likeCounter: 8, lengthSeconds: 90, thumbnailUrl: 'https://nicovideo.cdn.nimg.jp/thumbnails/1/1', startTime: '2020-01-02T03:04:05+09:00'}));
      return json(200, {meta: {status: 200, totalCount: data.length}, data});
    }
    if (url.host === 'nvapi.nicovideo.jp' && url.pathname === '/v1/videos') {
      if (req.method === 'OPTIONS') { return json(204, {}); }
      const id = url.searchParams.get('watchIds');
      single.push(id);
      return json(200, {meta: {status: 200}, data: {items: [{video: {id, title: '単独 ' + id, duration: 30, registeredAt: '2020-01-02T03:04:05+09:00',
        count: {view: 1, comment: 1, mylist: 1, like: 1}, thumbnail: {url: 'https://nicovideo.cdn.nimg.jp/thumbnails/1/1'}}}]}});
    }
    return false;
  };
  const page = await openZenzaPage({width: 1200, height: 760, handleRequest, beforeScript: async ({send}) => {
    if (!gateWorks) { return; }
    const source = `if (location.host === 'snapshot.search.nicovideo.jp') { addEventListener('DOMContentLoaded', () => {
      ${fs.readFileSync(path.join(root, 'node_modules/lodash/lodash.min.js'), 'utf8')}\n;${fs.readFileSync(script, 'utf8')}\n}); }`;
    await send('Page.addScriptToEvaluateOnNewDocument', {source});
  }});
  try {
    await page.openPlayer('sm9');
    const ids = Array.from({length: COUNT}, (_, i) => 'sm' + (1001 + i));
    const sent = await page.evaluate(async ids => {
      const dialog = window.ZenzaWatch.debug.dialog;
      const start = performance.now();
      await dialog._sendVideosToPlaylist('last', ids.map(videoId => ({videoId, title: '控え ' + videoId})));
      const items = dialog._playlist.model.items.filter(item => ids.includes(item.watchId));
      return {ms: performance.now() - start, order: items.map(item => item.watchId), blank: items.filter(item => item.isBlankData).map(item => item.watchId),
        first: {title: items[0].title, duration: items[0].duration, count: items[0].count, postedAt: items[0].postedAt, thumbnail: items[0].thumbnail}};
    }, ids);
    assert.deepEqual(sent.order, ids, '頼んだ順のまま入る');
    if (gateWorks) {
      assert.deepEqual(asked.slice(0, 3).map(x => x.length).sort((a, b) => b - a), [100, 100, 50], '100本ずつ頼む');
      assert.deepEqual(sent.blank, [MISSING], '入れた時点で、索引に無い動画のほかはそろっている');
      assert.deepEqual(sent.first, {title: '題名 sm1001', duration: 90, count: {comment: 56, mylist: 7, view: 1234, like: 8},
        postedAt: sent.first.postedAt, thumbnail: 'https://nicovideo.cdn.nimg.jp/thumbnails/1/1'});
      assert.match(sent.first.postedAt, /^2020\/01\/0[12] /);
      // 同じ動画で入れ替えても、情報の無い状態に戻らない
      const replaced = await page.evaluate(async ids => {
        const dialog = window.ZenzaWatch.debug.dialog;
        await dialog._sendVideosToPlaylist('replace', ids.map(videoId => ({videoId})));
        return dialog._playlist.model.items.filter(item => ids.includes(item.watchId) && item.isBlankData).map(item => item.watchId);
      }, ids);
      assert.deepEqual(replaced, [MISSING], '入れ替えでもそろっている');
    } else {
      assert.equal(sent.blank.length, COUNT, '窓が動かなくても、動画は入る');
      assert.ok(sent.ms < 4500, `待つのは約3秒まで: ${sent.ms}`);
      const again = await page.evaluate(async () => {
        const start = performance.now();
        await window.ZenzaWatch.debug.dialog._sendVideosToPlaylist('last', [{videoId: 'sm5001'}]);
        return performance.now() - start;
      });
      assert.ok(again < 1000, `次からは待たない: ${again}`);
    }
    // まとめて取れなかった分は、見えている動画から1本ずつ補う
    await page.waitFor(id => {
      const item = window.ZenzaWatch.debug.dialog._playlist.model.findByWatchId(id);
      if (item.isLazy) { item.isLazy = false; window.ZenzaWatch.debug.dialog._playlist._scheduleDetailFill(); }
      return item.title === '単独 ' + id;
    }, {timeout: 20000, label: '1本ずつの補完'}, MISSING);
    if (gateWorks) { assert.deepEqual([...new Set(single)].filter(id => ids.includes(id)), [MISSING], '1本ずつ取るのは、索引に無い動画だけ'); }
    assert.deepEqual(page.errors, []);
  } finally {
    await page.close();
  }
};

(async () => {
  await run(true);
  await run(false);
  console.log('TASK1197_BULK_VIDEO_INFO=PASS');
})().catch(error => { console.error(error); process.exitCode = 1; });
