'use strict';
// Task1201: コメントメニューの「コメントを全てニコる」。確認してから1件ずつ送り、行の表示を変え、途中で止められること。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');
const legacy = require('../fixtures/watch-legacy-darasan.sanitized.json').data.response;

const videoId = legacy.video.id;
const forks = ['owner', 'main', 'easy'];
const threads = forks.map(forkLabel => ({id: 1, fork: {main: 0, owner: 1, easy: 2}[forkLabel], forkLabel, videoId, isPostTarget: forkLabel === 'main',
  isOwnerThread: forkLabel === 'owner', label: forkLabel === 'main' ? 'default' : forkLabel}));
const watch = {data: {response: {$watchV4: {data: {
  ...legacy, tags: legacy.tag, client: {...legacy.client, watchTrackId: 'track'},
  metadata: {jsonLd: {owner: {id: '123', type: 'user', name: 'owner'}}},
  comment: {threads, layers: [{index: 0, components: threads.map(t => ({threadId: 1, fork: t.fork, forkLabel: t.forkLabel}))}], ng: {},
    nvComment: {threadKey: 'key', server: 'https://public.nvcomment.nicovideo.jp', params: {targets: forks.map(fork => ({id: '1', fork})), language: 'ja-jp'}}},
  media: {accessRightKey: 'right', contents: {
    videos: [{id: 'video-360p', isAvailable: true, qualityLevel: 0, label: '360p', bitRate: 600000, width: 640, height: 360}],
    audios: [{id: 'audio', isAvailable: true, qualityLevel: 0, bitRate: 64000}]}}
}}}}};
const html = `<!DOCTYPE html><html><head><meta name="server-response" content="${JSON.stringify(watch)
  .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"></head><body></body></html>`;
const comment = (fork, no, extra) => ({id: fork + no, no, vposMs: no * 1000, body: fork + no, commands: [], userId: 'u' + no, score: 0,
  postedAt: '2026-01-01T00:00:00+09:00', nicoruCount: 0, nicoruId: null, isMyPost: false, ...extra});

(async () => {
  const keys = [], sent = [];
  let refuse = '', refused = 0;
  const handleRequest = (req, res) => {
    const host = String(req.headers.host).split(':')[0];
    const cors = {'access-control-allow-origin': req.headers.origin || '*', 'access-control-allow-credentials': 'true',
      'access-control-allow-headers': req.headers['access-control-request-headers'] || '*', 'access-control-allow-methods': '*'};
    const json = (body, status = 200) => { res.writeHead(status, {'content-type': 'application/json', ...cors}); res.end(JSON.stringify(body)); };
    if (req.method === 'OPTIONS') { res.writeHead(200, cors); res.end(); return true; }
    if (host === 'www.nicovideo.jp') {
      if (!req.url.startsWith('/watch/')) { return false; }
      res.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); res.end(html); return true;
    }
    if (req.url.includes('/comment/keys/nicoru')) {
      const fork = new URL(req.url, 'https://x').searchParams.get('fork');
      keys.push(fork);
      if (refuse === 'key') { json({meta: {status: 401, errorCode: 'UNAUTHORIZED'}}, 401); return true; }
      json({meta: {status: 200}, data: {nicoruKey: 'key-' + fork}});
    } else if (req.url === '/v1/threads/1/nicorus') {
      let body = '';
      req.on('data', x => { body += x; }).on('end', () => {
        const data = JSON.parse(body);
        if (refuse === 'post') { refused++; json({meta: {status: 403, errorCode: 'BOT_USER'}}, 403); return; }
        sent.push(data);
        json({meta: {status: 201}, data: {nicoruId: 'n' + sent.length, nicoruCount: 5}}, 201);
      });
    } else if (host === 'public.nvcomment.nicovideo.jp') {
      json({meta: {status: 200}, data: {globalComments: [{id: '1', count: 7}], threads: [
        {id: '1', fork: 'owner', commentCount: 1, comments: [comment('owner', 1)]},
        {id: '1', fork: 'main', commentCount: 4, comments: [comment('main', 1), comment('main', 2, {nicoruId: 'old', nicoruCount: 1}), comment('main', 3), comment('main', 5)]},
        {id: '1', fork: 'easy', commentCount: 1, comments: [comment('easy', 4)]}]}});
    } else if (req.url.includes('/access-rights/hls')) {
      json({meta: {status: 201}, data: {contentUrl: 'https://delivery.domand.nicovideo.jp/test.m3u8', expireTime: new Date(Date.now() + 864e5).toISOString()}}, 201);
    } else { json({meta: {status: 404}}, 404); }
    return true;
  };
  const page = await openZenzaPage({handleRequest, width: 1280, height: 800, beforeScript: ({evaluate}) => evaluate(() => {
    const header = document.createElement('div');
    header.id = 'CommonHeader';
    header.dataset.commonHeader = JSON.stringify({initConfig: {user: {isLogin: true, isPremium: true, id: 1}}});
    document.body.append(header);
  })});
  const bar = () => page.evaluate(() => {
    const el = document.querySelector('.commentPanel-nicoruAll');
    return el.hidden ? '' : el.textContent;
  });
  const press = command => page.evaluate(c => { document.querySelector(`.commentPanel-container [data-command="${c}"]`).click(); }, command);
  try {
    await page.evaluate(id => { window.ZenzaWatch.debug.dialog.open(id, {eventType: 'click'}); }, videoId);
    await page.waitFor(() => window.ZenzaWatch.debug.commentPanel?._model.length === 6, {label: 'コメント一覧'});
    await page.evaluate(() => {
      ZenzaWatch.debug.dialog.execCommand('selectTab', 'comment');
      document.querySelectorAll('.is-loadFailed').forEach(x => x.classList.remove('is-loadFailed'));
    });
    assert.equal(await page.evaluate(() => document.querySelector('[data-command="nicoruAll"]').textContent.trim()), 'コメントを全てニコる');

    // 確認だけでは送らない。やめられる
    await press('nicoruAll');
    await page.waitFor(() => !document.querySelector('.commentPanel-nicoruAll').hidden, {label: '確認'});
    assert.match(await bar(), /4件をニコります/);
    if (process.env.ZENZA_SHOT) {
      await new Promise(r => setTimeout(r, 1500));
      const shot = await page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(process.env.ZENZA_SHOT, Buffer.from(shot.result.data, 'base64'));
    }
    await press('nicoruAll-stop');
    assert.equal(await bar(), '');
    assert.equal(sent.length, 0);

    // 実際の応答の形で、断られたらすぐやめる（鍵の取得・送信のどちらでも）
    for (const [kind, code] of [['key', 'UNAUTHORIZED'], ['post', 'BOT_USER']]) {
      refuse = kind;
      await press('nicoruAll');
      await page.waitFor(() => /件をニコります/.test(document.querySelector('.commentPanel-nicoruAll').textContent), {label: '確認 ' + kind});
      await press('nicoruAll-start');
      await page.waitFor(c => document.querySelector('.commentPanel-nicoruAll').textContent.includes(c), {label: '断られた ' + kind}, code);
      assert.match(await bar(), /^0件ニコりました/);
      await press('nicoruAll-stop');
    }
    assert.equal(refused, 1);
    refuse = '';
    keys.length = 0;

    // 始めて、途中で止める
    await press('nicoruAll');
    await page.waitFor(() => !document.querySelector('.commentPanel-nicoruAll').hidden, {label: '確認2'});
    await press('nicoruAll-start');
    await page.waitFor(() => /ニコっています 1 \/ 4/.test(document.querySelector('.commentPanel-nicoruAll').textContent), {label: '1件目'});
    await press('nicoruAll-stop');
    await page.waitFor(() => /ニコりました/.test(document.querySelector('.commentPanel-nicoruAll').textContent), {label: '停止'});
    const first = sent.length;
    assert(first >= 1 && first < 4);

    // もう一度押すと、残りだけを送る
    await press('nicoruAll');
    await page.waitFor(n => document.querySelector('.commentPanel-nicoruAll').textContent.includes(`${n}件をニコります`), {label: '続き'}, 4 - first);
    await press('nicoruAll-start');
    await page.waitFor(() => /ニコりました/.test(document.querySelector('.commentPanel-nicoruAll').textContent), {label: '完了', timeout: 15000});
    assert.deepEqual(sent.map(x => [x.fork, x.no, x.content, x.nicoruKey]), [
      ['main', 1, 'main1', 'key-main'], ['main', 3, 'main3', 'key-main'], ['easy', 4, 'easy4', 'key-easy'], ['main', 5, 'main5', 'key-main']]);
    assert(keys.length < sent.length + 1, '鍵を使い回す');
    const state = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('iframe')].flatMap(f => { try { return [...f.contentDocument.querySelectorAll('.commentListItem.nicotta')]; } catch (_) { return []; } });
      return {rows: rows.length, ids: window.ZenzaWatch.debug.commentPanel._model._items.filter(x => x.nicotta && x.nicoruId).length};
    });
    assert.deepEqual(state, {rows: 5, ids: 5}, '一覧の表示と、取り消しに使うID');
    assert.deepEqual(page.errors, []);
    console.log('TASK1201_NICORU_ALL=PASS');
  } finally { await page.close(); }
})().catch(error => { console.error(error); process.exit(1); });
