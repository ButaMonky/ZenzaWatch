'use strict';
// Task1198: 記録パネルの4つの配置・並べ替え・まとめて取る再生数・いいね済みの♥・覚えている一覧をすぐ出すこと。配布物の画面で確かめる。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');

const root = path.resolve(__dirname, '../..');
const script = path.resolve(root, process.env.ZENZA_LIVE_SCRIPT || 'dist/ZenzaWatch-dev_BM.user.js');
const base = Date.parse('2026-12-20T00:00:00Z'), DAY = 86400000;
const iso = ms => new Date(ms).toISOString();
const TITLES = ['【オリジナル曲】夜明けのプラットホーム', '深夜の自販機めぐり その12', '30分で作る簡単チャーハン', 'レトロゲームを最短でクリアする', '猫が段ボールに入るまで', 'とても長い題名の動画です。題名が長いと一覧の幅に入りきらないので、途中で省略されるはずです'];
const video = (n, patch = {}) => ({id: 'sm' + n, title: TITLES[n % TITLES.length] + ' ' + n, duration: 60 + n * 7, registeredAt: iso(base - n * DAY),
  thumbnail: {listingUrl: 'https://nicovideo.cdn.nimg.jp/thumbnails/1/1'}, owner: {id: '4', name: 'みなと工房'}, ...patch});
// 再生数は番号の順と違う並びにする。sm103 は検索の索引に無い
const views = n => (n * 7919) % 100003 * (n % 5 ? 1 : 40);
const MISSING = 103;
const likes = Array.from({length: 48}, (_, i) => ({likedAt: iso(base - i * 3600000), status: 'public', thanksMessage: i % 3 ? null : '聴いてくれてありがとう！\n次の曲は来月の予定です。', video: video(100 + i)}));
const history = Array.from({length: 60}, (_, i) => ({viewedAt: iso(base - i * 60000), video: video(120 + i)}));

/** 画面の無い Chrome はマウスが無い扱いになるので、マウスがある時（hover）は指定して開く。 */
const MOUSE = ['--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'];
const run = async mouse => {
  const asked = [];
  let delay = 0, extraLike = false;
  const handleRequest = (req, res) => {
    const url = new URL(req.url, 'https://' + req.headers.host), p = url.pathname;
    const headers = {'access-control-allow-origin': 'https://www.nicovideo.jp', 'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'x-frontend-id,x-frontend-version,x-request-with', 'access-control-allow-methods': 'GET,POST,PUT,DELETE', 'content-type': 'application/json'};
    if (url.host === 'snapshot.search.nicovideo.jp') {
      if (!p.endsWith('/contents/search')) { return false; }
      const ids = [...url.searchParams].filter(([key]) => key.startsWith('filters[contentId]')).map(([, id]) => id);
      asked.push(...ids);
      const data = ids.map(id => Number(id.slice(2))).filter(n => n !== MISSING).map(n => ({contentId: 'sm' + n, title: '題名 ' + n, viewCounter: views(n),
        commentCounter: n * 3, mylistCounter: n * 2, likeCounter: n, lengthSeconds: 60 + n * 7, thumbnailUrl: 'https://nicovideo.cdn.nimg.jp/thumbnails/1/1', startTime: iso(base - n * DAY)}));
      res.writeHead(200, headers);
      res.end(JSON.stringify({meta: {status: 200, totalCount: data.length}, data}));
      return true;
    }
    if (url.host !== 'nvapi.nicovideo.jp') { return false; }
    if (req.method === 'OPTIONS') { res.writeHead(204, headers); res.end(); return true; }
    const likedNow = extraLike ? [{likedAt: iso(base + DAY), status: 'public', thanksMessage: null, video: video(999)}, ...likes] : likes;
    const data = p === '/v1/users/me' ? {user: {id: 77}} :
      p === '/v1/users/me/likes' ? {items: likedNow, summary: {hasNext: false, canGetNextPage: false}} :
        p === '/v2/users/me/watch/history' ? {items: history, nextCursor: null} :
          p === '/v1/users/me/watch-later' ? {watchLater: {items: [], hasNext: false}} :
            p === '/v1/users/me/nicoru/receive' ? {items: [{id: '2', createdAt: iso(base), commentCreatedAt: iso(base - DAY), commentVpos: 2000, commentBody: 'おもしろい', totalCount: 4, video: video(101)}], next: null} : null;
    setTimeout(() => {
      res.writeHead(data ? 200 : 404, headers);
      res.end(JSON.stringify({meta: {status: data ? 200 : 404}, data}));
    }, delay);
    return true;
  };
  const page = await openZenzaPage({width: 1500, height: 820, handleRequest, chromeArgs: mouse ? MOUSE : [], beforeScript: async ({send}) => {
    // 通信用の窓にも配布物を入れる（Task1197 と同じ）
    const source = `if (location.host === 'snapshot.search.nicovideo.jp') { addEventListener('DOMContentLoaded', () => {
      ${fs.readFileSync(path.join(root, 'node_modules/lodash/lodash.min.js'), 'utf8')}\n;${fs.readFileSync(script, 'utf8')}\n}); }`;
    await send('Page.addScriptToEvaluateOnNewDocument', {source});
  }});
  try {
    const DOCK = '.zenzaRecordsDock ';
    const press = selector => page.evaluate(s => document.querySelector(s).click(), DOCK + selector);
    const pause = ms => new Promise(r => setTimeout(r, ms));
    const shot = async name => {
      if (!process.env.ZENZA_SHOT) { return; }
      await pause(300);
      const image = await page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(`${process.env.ZENZA_SHOT}.${name}.png`, Buffer.from(image.result.data, 'base64'));
    };
    const ids = () => page.evaluate(() => [...document.querySelectorAll('.zenzaRecordsDock .zwr-row')].map(x => Number(x.dataset.videoId.slice(2))));
    const layout = id => press(`.zwr-layouts [data-layout=${id}]`);
    const setSort = (key, asc) => page.evaluate(([key, asc]) => {
      const s = document.querySelector('.zenzaRecordsDock .zwr-sort select');
      if (s.value !== key) { s.value = key; s.dispatchEvent(new Event('change')); }
      const b = document.querySelector('.zenzaRecordsDock .zwr-sort button');
      if (b.textContent.startsWith('↑') !== asc) { b.click(); }
    }, [key, asc]);

    await page.openPlayer('sm9');
    await page.click('.recordsSwitch');
    await page.waitFor(() => document.querySelectorAll('.zenzaRecordsDock .zwr-stats').length > 8, {label: '再生数が届いて画面に出る'});
    assert.deepEqual([...new Set(asked)].length, asked.length, '同じ動画を2回聞かない');

    // 「中」ではプレイヤーの幅（992px）までになる（Task1207）。初期の幅 1100px が入る「大」で、見える本数を確かめる
    const resize = async (mode, height) => {
      await page.setViewport(1500, height);
      await page.evaluate(m => window.ZenzaWatch.config.setValue('screenMode', m), mode);
      await pause(500);
    };
    await resize('big', 700);
    // 4つの配置。どれも横にはみ出さず、行どうしが重ならない
    for (const [id, atLeast] of [['list', 6], ['table', 9], ['cards', 8], ['side', 10]]) {
      await layout(id);
      await pause(150);
      const state = await page.evaluate(() => {
        const root = document.querySelector('.zenzaRecords'), scroll = root.querySelector('.zwr-scroll'), box = scroll.getBoundingClientRect();
        const rows = [...root.querySelectorAll('.zwr-row')].map(x => x.getBoundingClientRect());
        const inside = rows.filter(r => r.top >= box.top - 1 && r.bottom <= box.bottom + 1);
        const overlap = rows.some((a, i) => rows.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
        const nav = root.querySelector('.zwr-nav');
        return {layout: root.dataset.layout, size: root.dataset.size, arrange: root.dataset.arrange, width: root.offsetWidth, inside: inside.length, overlap,
          wide: scroll.scrollWidth > scroll.clientWidth + 1, nav: [...nav.querySelectorAll('button,select,input')].filter(x => x.offsetWidth).some(x => { const a = x.getBoundingClientRect(), b = nav.getBoundingClientRect(); return a.right > b.right || a.bottom > b.bottom || a.left < b.left; }),
          headHeight: Math.round(box.top - root.getBoundingClientRect().top)};
      });
      if (process.env.ZENZA_SHOT) { console.log(JSON.stringify(state)); }
      await shot(id + (mouse ? '' : '-touch'));
      assert.equal(state.layout, id);
      assert.ok(!state.overlap && !state.wide && !state.nav, id + ' がはみ出す・重なる: ' + JSON.stringify(state));
      assert.ok(state.inside >= (mouse ? atLeast : 4), id + ' で見える本数: ' + JSON.stringify(state));
    }
    await resize('normal', 820);

    // 並べ替え。数の無い動画は、どちら向きでも最後
    const order = (a, b) => views(b) - views(a), all = likes.map((_, i) => 100 + i);
    const byViews = all.filter(n => n !== MISSING).sort(order);
    await setSort('view', false);
    assert.deepEqual((await ids()).slice(0, 8), byViews.slice(0, 8), '再生の多い順');
    await setSort('view', true);
    assert.deepEqual((await ids()).slice(0, 8), [...byViews].reverse().slice(0, 8), '再生の少ない順');
    await page.evaluate(() => { const s = document.querySelector('.zenzaRecordsDock .zwr-scroll'); s.scrollTop = s.scrollHeight; });
    await page.waitFor(n => [...document.querySelectorAll('.zenzaRecordsDock .zwr-row')].pop()?.dataset.videoId === 'sm' + n, {label: '数の無い動画は最後'}, MISSING);
    // 表では見出し、カードではボタンで並べ替える。もう一度押すと逆になる
    await layout('table');
    await press('.zwr-columns [data-column=length]');
    assert.equal((await ids())[0], 147, '長い順');
    await press('.zwr-columns [data-column=length]');
    assert.equal((await ids())[0], 100, '短い順');
    await layout('cards');
    await press('.zwr-chips [data-column=at]');
    assert.equal((await ids())[0], 100, 'いいねした日');

    // 覚えている一覧は、通信を待たずに出す。いいね以外のタブでは♥を画像の左上に付ける
    await layout('side');
    await press('.zwr-tabs [data-kind=history]');
    await page.waitFor(() => document.querySelectorAll('.zenzaRecordsDock .zwr-liked').length > 0, {label: '♥'});
    const mark = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.zenzaRecordsDock .zwr-row')];
      const node = rows.find(x => x.querySelector('.zwr-liked'));
      const heart = node.querySelector('.zwr-liked').getBoundingClientRect(), thumb = node.querySelector('.zwr-thumb').getBoundingClientRect();
      const lefts = new Set(rows.filter(x => Math.abs(x.getBoundingClientRect().left - node.getBoundingClientRect().left) < 2).map(x => Math.round(x.querySelector('.zwr-title').getBoundingClientRect().left)));
      return {corner: heart.left - thumb.left < 6 && heart.top - thumb.top < 6, text: node.querySelector('.zwr-liked').textContent, lefts: lefts.size,
        liked: rows.filter(x => x.querySelector('.zwr-liked')).every(x => Number(x.dataset.videoId.slice(2)) < 148)};
    });
    assert.deepEqual(mark, {corner: true, text: '♥', lefts: 1, liked: true}, '♥は左上で、題名の位置はずれない');
    await shot('history');
    await press('.zwr-tabs [data-kind=nicoru]');
    await page.waitFor(() => /おもしろい/.test(document.querySelector('.zenzaRecordsDock .zwr-body')?.textContent || ''), {label: 'ニコられた'});
    await shot('nicoru');
    // 一度見たタブは、押したその場で出る
    assert.ok(await page.evaluate(() => {
      document.querySelector('.zenzaRecordsDock .zwr-tabs [data-kind=history]').click();
      return document.querySelectorAll('.zenzaRecordsDock .zwr-row').length;
    }) > 5, '前に見たタブはすぐ出る');

    // 開き直した時も、通信（ここでは1.5秒かかる）より先に出る。新しい情報が届いたら、画面も変わる
    await press('.zwr-tabs [data-kind=like]');
    await page.click('.recordsSwitch');
    await page.waitFor(() => document.querySelector('.zenzaRecordsDock').hidden, {label: '閉じる'});
    delay = 1500;
    extraLike = true;
    await page.evaluate(() => {
      window.ZenzaWatch.config.setValue('records.refreshOnOpen', 0);
      window.__shownAt = 0;
      const start = performance.now(), timer = setInterval(() => {
        if (document.querySelector('.zenzaRecordsDock .zwr-row')) { window.__shownAt = performance.now() - start; clearInterval(timer); }
      }, 5);
      document.querySelector('.recordsSwitch').click();
    });
    await page.waitFor(() => window.__shownAt > 0, {label: '開き直した一覧'});
    const shownAt = await page.evaluate(() => window.__shownAt);
    if (process.env.ZENZA_SHOT) { console.log('shownAt', Math.round(shownAt)); }
    assert.ok(shownAt < 1000, '通信を待たずに出す: ' + shownAt);
    await page.waitFor(() => document.querySelector('.zenzaRecordsDock .zwr-row')?.dataset.videoId === 'sm999', {timeout: 15000, label: '新しいいいねが届いたら画面に出る'});
    delay = 0;

    // 長いメッセージは1行。押すと全部出る
    await page.evaluate(() => { const s = document.querySelector('.zenzaRecordsDock input[type=search]'); s.value = '来月の予定'; s.dispatchEvent(new Event('input')); });
    await page.waitFor(() => !document.querySelector('.zenzaRecordsDock [data-video-id=sm999]'), {label: '検索'});
    const height = () => page.evaluate(() => document.querySelector('.zenzaRecordsDock .zwr-message').offsetHeight);
    const folded = await height();
    await press('.zwr-message');
    assert.ok(await height() > folded, '押すと全部出る');
    await page.evaluate(() => { const s = document.querySelector('.zenzaRecordsDock input[type=search]'); s.value = ''; s.dispatchEvent(new Event('input')); });

    assert.equal(await page.evaluate(() => matchMedia('(hover:hover)').matches), mouse);
    // 狭い画面では、操作を上に回す
    for (const [width, height] of [[1000, 760], [700, 620], [420, 700]]) {
      await page.send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false});
      await pause(300);
      for (const id of ['list', 'table', 'cards', 'side']) {
        await layout(id);
        await pause(120);
        const state = await page.evaluate(() => {
          const root = document.querySelector('.zenzaRecords'), scroll = root.querySelector('.zwr-scroll'), dock = document.querySelector('.zenzaRecordsDock').getBoundingClientRect();
          const spill = [...root.querySelectorAll('.zwr-nav button,.zwr-nav select,.zwr-nav input')].filter(x => x.offsetWidth && !x.closest('.zwr-more-popup'))
            .filter(x => { const r = x.getBoundingClientRect(); return r.right > dock.right + 1 || r.left < dock.left - 1; }).map(x => x.textContent.slice(0, 12));
          const boxes = [...root.querySelectorAll('.zwr-nav button,.zwr-nav select,.zwr-nav input')].filter(x => x.offsetWidth && !x.closest('.zwr-more-popup,.zwr-layouts')).map(x => x.getBoundingClientRect());
          const cover = boxes.some((a, i) => boxes.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
          return {width: root.offsetWidth, arrange: root.dataset.arrange, size: root.dataset.size, spill, cover, wide: scroll.scrollWidth > scroll.clientWidth + 1, right: dock.right <= innerWidth, rows: root.querySelectorAll('.zwr-row').length};
        });
        if (process.env.ZENZA_SHOT) { console.log(width, id, JSON.stringify(state)); }
        await shot(width + '-' + id + (mouse ? '' : '-touch'));
        assert.ok(!state.spill.length && !state.cover && !state.wide && state.right && state.rows > 0, `${width}px ${id}: ` + JSON.stringify(state));
      }
    }
    assert.deepEqual(page.errors, []);
  } finally {
    await page.close();
  }
};

(async () => {
  await run(true);
  await run(false);
  console.log('TASK1198_RECORDS_LAYOUTS=PASS');
})().catch(error => { console.error(error); process.exitCode = 1; });
