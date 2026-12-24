'use strict';
// Task1194: 検索結果を「ニコニコランキングNG fix」に判定してもらい、NGの動画を後から外す動きを、配布物で確かめる。
// 相手のスクリプトの代わりに、テストが決めた形のイベントへ返事をする。
const assert = require('node:assert/strict');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');

const COUNT = 500;
const found = Array.from({length: COUNT}, (_, i) => ({id: 'sm' + (1001 + i), contentType: 'video', title: '検索 ' + i, duration: 60,
  registeredAt: '2026-12-20T00:00:00+09:00', count: {view: 1, comment: 2, mylist: 3, like: 4}, thumbnail: {url: ''},
  owner: {type: 'user', id: String(i + 1), name: 'x', iconUrl: ''}}));

const handleRequest = (req, res) => {
  const isSearch = req.headers.host === 'nvapi.nicovideo.jp' && req.url.startsWith('/v2/search/video');
  if (!isSearch) { return false; }
  const query = new URL(req.url, 'https://nvapi.nicovideo.jp').searchParams;
  const size = Number(query.get('pageSize')) || 100, start = (Number(query.get('page') || 1) - 1) * size;
  res.writeHead(200, {'access-control-allow-origin': 'https://www.nicovideo.jp', 'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'x-frontend-id,x-frontend-version,x-request-with,x-niconico-language', 'content-type': 'application/json'});
  res.end(JSON.stringify(req.method === 'OPTIONS' ? {} :
    {meta: {status: 200}, data: {items: found.slice(start, start + size), totalCount: COUNT, hasNext: start + size < COUNT}}));
  return true;
};

(async () => {
  const page = await openZenzaPage({width: 1280, height: 800, handleRequest,
    beforeScript: ({evaluate}) => evaluate(() => {
      const partner = window.testPartner = {requests: [], cancels: []};
      const send = (type, data) => window.dispatchEvent(new CustomEvent(type, {detail: JSON.stringify({v: 1, ...data})}));
      partner.result = (n, data) => send('nrn-judge-result', {requestId: partner.requests[n].requestId, ng: [], ok: [], unknown: [], done: false, ...data});
      window.addEventListener('nrn-judge-ping', () => send('nrn-judge-ready', {enabled: true}));
      window.addEventListener('nrn-judge-request', e => {
        partner.requests.push(JSON.parse(e.detail));
        partner.result(partner.requests.length - 1, {});
      });
      window.addEventListener('nrn-judge-cancel', e => partner.cancels.push(JSON.parse(e.detail).requestId));
    })});
  try {
    await page.openPlayer('sm9');
    await page.waitFor(() => !!window.ZenzaWatch?.debug?.playlist, {label: 'playlist'});
    const search = () => page.evaluate(async count => {
      const list = window.ZenzaWatch.debug.playlist;
      await list.loadSearchVideo('x', {searchType: 'tag'}, count);
      return list.length;
    }, COUNT);
    const state = () => page.evaluate(() => {
      const list = window.ZenzaWatch.debug.playlist;
      return {length: list.length, active: list.model.getItemByIndex(list.getIndex())?.watchId || null, ids: list.model.items.map(i => i.watchId)};
    });

    assert.equal(await search(), COUNT, '先に全部を入れる');
    const request = await page.evaluate(() => window.testPartner.requests[0]);
    assert.deepEqual([request.kind, request.query, request.items.length], ['tag', 'x', COUNT]);
    assert.deepEqual(request.items[0], {id: 'sm1001', title: '検索 0', userId: '1', viewCount: 1, commentCount: 2, mylistCount: 3, likeCount: 4,
      duration: 60, registeredAt: '2026-12-19T15:00:00.000Z'});

    // 再生中の動画（50番目）を残して、偶数番目を2回に分けて外す
    await page.evaluate(() => window.ZenzaWatch.debug.playlist.setIndex(50));
    const ng = found.filter((_, i) => i % 2 === 0).map(v => v.id);
    await page.evaluate((a, b) => { window.testPartner.result(0, {ng: a}); window.testPartner.result(0, {ng: b, done: true}); }, ng.slice(0, 100), ng.slice(100));
    const after = await state();
    assert.equal(after.length, COUNT / 2 + 1);
    assert.equal(after.active, 'sm1051');
    assert.deepEqual(after.ids.filter(id => ng.includes(id)), ['sm1051']);

    // 検索のやり直しで前の判定をやめる
    await search();
    await search();
    const {cancels, ids} = await page.evaluate(() => ({cancels: window.testPartner.cancels, ids: window.testPartner.requests.map(r => r.requestId)}));
    assert.deepEqual(cancels, [ids[1]]);

    // Zenza側の設定がオフなら渡さない
    await page.evaluate(() => { window.ZenzaWatch.config.props['sharedVideoNg.enabled'] = false; });
    await search();
    assert.equal(await page.evaluate(() => window.testPartner.requests.length), 3);
    assert.deepEqual(page.errors, []);
    console.log('TASK1194_SHARED_NG_JUDGE=PASS');
  } finally { await page.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
