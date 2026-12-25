'use strict';
// Task1199: しおりの保存一覧の4つの配置・並べ替え・まとめて取る再生数・その場での更新。配布物の画面で確かめる。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');

const root = path.resolve(__dirname, '../..');
const script = path.resolve(root, process.env.ZENZA_LIVE_SCRIPT || 'dist/ZenzaWatch-dev_BM.user.js');
const base = Date.parse('2026-12-20T00:00:00Z'), DAY = 86400000;
const TITLES = ['【オリジナル曲】夜明けのプラットホーム', '深夜の自販機めぐり その12', '30分で作る簡単チャーハン', 'レトロゲームを最短でクリアする', '猫が段ボールに入るまで', 'とても長い題名の動画です。題名が長いと一覧の幅に入りきらないので、途中で省略されるはずです'];
const LABELS = ['サビ', '作り方のコツ', '最初のボス', 'もう一度見たい場面'];
const thumbnail = n => `https://www.nicovideo.jp/thumb/${n}.svg`;
const views = n => (n * 7919) % 100003 * (n % 5 ? 1 : 40);
/** 索引に無い動画。数は出ず、並べ替えでは最後になる。 */
const MISSING = 103;
/** 記録（いいね）に無く、題名も知らない、しおりだけの動画。 */
const UNTITLED = 139;
const likes = [101, 104].map(n => ({likedAt: new Date(base).toISOString(), status: 'public', thanksMessage: null, video: {id: 'sm' + n, title: TITLES[n % 6] + ' ' + n,
  duration: 60 + n * 7, registeredAt: new Date(base - n * DAY).toISOString(), thumbnail: {listingUrl: thumbnail(n)}, owner: {id: '4', name: 'みなと工房'}}}));
const saved = Array.from({length: 40}, (_, i) => ({n: 100 + i, resume: i % 4 !== 3 && i !== 39, marks: i === 39 ? 1 : i % 4 === 3 ? 6 : i % 3}));

const run = async touch => {
  const asked = [];
  let hold = null;
  const handleRequest = (req, res) => {
    const url = new URL(req.url, 'https://' + req.headers.host), p = url.pathname;
    const headers = {'access-control-allow-origin': 'https://www.nicovideo.jp', 'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'x-frontend-id,x-frontend-version,x-request-with', 'access-control-allow-methods': 'GET,POST,PUT,DELETE', 'content-type': 'application/json'};
    if (p.startsWith('/thumb/')) {
      const n = parseInt(p.slice(7), 10);
      res.writeHead(200, {'content-type': 'image/svg+xml'});
      res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="hsl(${n * 47 % 360} 45% 38%)"/><circle cx="${60 + n * 31 % 200}" cy="95" r="46" fill="hsl(${n * 47 % 360 + 40} 60% 62%)"/></svg>`);
      return true;
    }
    if (url.host === 'snapshot.search.nicovideo.jp') {
      if (!p.endsWith('/contents/search')) { return false; }
      const ids = [...url.searchParams].filter(([key]) => key.startsWith('filters[contentId]')).map(([, id]) => id);
      asked.push(...ids);
      const data = ids.map(id => Number(id.slice(2))).filter(n => n !== MISSING).map(n => ({contentId: 'sm' + n, title: '索引の題名 ' + n, viewCounter: views(n),
        commentCounter: n * 3, mylistCounter: n * 2, likeCounter: n, lengthSeconds: 60 + n * 7, thumbnailUrl: thumbnail(n), startTime: new Date(base - n * DAY).toISOString()}));
      const reply = () => { res.writeHead(200, headers); res.end(JSON.stringify({meta: {status: 200, totalCount: data.length}, data})); };
      if (hold) { hold.then(reply); } else { reply(); }
      return true;
    }
    if (url.host !== 'nvapi.nicovideo.jp') { return false; }
    if (req.method === 'OPTIONS') { res.writeHead(204, headers); res.end(); return true; }
    const data = p === '/v1/users/me' ? {user: {id: 77}} :
      p === '/v1/users/me/likes' ? {items: likes, summary: {hasNext: false, canGetNextPage: false}} :
        p === '/v2/users/me/watch/history' ? {items: [], nextCursor: null} : null;
    res.writeHead(data ? 200 : 404, headers);
    res.end(JSON.stringify({meta: {status: data ? 200 : 404}, data}));
    return true;
  };
  const page = await openZenzaPage({width: 1500, height: 820, handleRequest, chromeArgs: touch ? [] :
    ['--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'], beforeScript: async ({send}) => {
    // 通信用の窓にも配布物を入れる（Task1197 と同じ）
    const source = `if (location.host === 'snapshot.search.nicovideo.jp') { addEventListener('DOMContentLoaded', () => {
      ${fs.readFileSync(path.join(root, 'node_modules/lodash/lodash.min.js'), 'utf8')}\n;${fs.readFileSync(script, 'utf8')}\n}); }`;
    await send('Page.addScriptToEvaluateOnNewDocument', {source});
  }});
  try {
    const DOCK = '.zenzaManualBookmarkDock ';
    const press = selector => page.evaluate(s => document.querySelector(s).click(), DOCK + selector);
    const pause = ms => new Promise(r => setTimeout(r, ms));
    const shot = async name => {
      if (!process.env.ZENZA_SHOT) { return; }
      await pause(400);
      const image = await page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(`${process.env.ZENZA_SHOT}.${name}${touch ? '-touch' : ''}.png`, Buffer.from(image.result.data, 'base64'));
    };
    const ids = () => page.evaluate(() => [...document.querySelectorAll('.zenzaManualBookmarkDock [data-library-video]')].map(x => Number(x.dataset.libraryVideo.slice(2))));
    const layout = id => press(`[data-library-action=layout][data-layout=${id}]`);
    const setSort = key => page.evaluate(key => {
      const s = document.querySelector('.zenzaManualBookmarkDock [data-library-sort]');
      s.value = key; s.dispatchEvent(new Event('change', {bubbles: true}));
    }, key);
    const count = selector => page.evaluate(s => document.querySelectorAll(s).length, DOCK + selector);

    await page.openPlayer('sm9');
    await page.click('.playbackPointsSwitch');
    await page.waitFor(() => !!document.querySelector('[data-library-action=open]'), {label: 'しおり'});
    // 一度開いて、しおりの保存先を作らせる
    await press('[data-library-action=open]');
    await page.waitFor(() => /^0 動画/.test(document.querySelector('[data-library-status]')?.textContent || ''), {label: '空の保存一覧'});
    await press('[data-library-action=back]');
    await page.evaluate(({saved, base, TITLES, LABELS}) => {
      const save = (name, store, rows) => new Promise((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onupgradeneeded = () => reject(new Error(name + ' がまだ無い'));
        open.onsuccess = () => {
          const tx = open.result.transaction(store, 'readwrite');
          for (const row of rows) { tx.objectStore(store).put(row); }
          tx.oncomplete = () => { open.result.close(); resolve(); };
          tx.onerror = () => reject(tx.error);
        };
      });
      const at = n => base - (n - 100) * 3600000;
      return Promise.all([
        save('watch-info', 'cache', saved.filter(x => x.resume).map(({n}) => ({watchId: 'sm' + n, videoId: 'sm' + n, threadId: '', ownerId: '', postedAt: 0,
          updatedAt: at(n), viewedAt: at(n), watchCount: 1, resume: [{now: at(n), time: 20 + n}],
          videoInfo: {videoId: 'sm' + n, watchId: 'sm' + n, title: TITLES[n % 6] + ' ' + n, thumbnail: `https://www.nicovideo.jp/thumb/${n}.svg`, duration: 60 + n * 7}}))),
        save('zenzawatch-manual-bookmarks', 'bookmarks', saved.filter(x => x.marks).map(({n, marks}) => ({videoId: 'sm' + n, items: Array.from({length: marks}, (_, i) => ({
          id: `B${n}x${i}`, videoId: 'sm' + n, time: 30 + i * 40, ...(i === 1 ? {endTime: 90} : {}), label: LABELS[(n + i) % 4], createdAt: at(n), updatedAt: at(n)}))})))
      ]);
    }, {saved, base, TITLES, LABELS});
    // いいねの記録を先に取らせる（♥と投稿者名を借りるため）
    await page.click('.recordsSwitch');
    await page.waitFor(() => document.querySelectorAll('.zenzaRecordsDock .zwr-stats').length === 2, {label: 'いいねの記録'});
    await page.click('.recordsSwitch');
    asked.length = 0;

    // 情報が届く前に、覚えている分をすぐ出す。届いたら、その場で画面も変わる
    let release;
    hold = new Promise(r => { release = r; });
    if (await page.evaluate(() => document.querySelector('.zenzaManualBookmarkDock').hidden)) { await page.click('.playbackPointsSwitch'); }
    await press('[data-library-action=open]');
    await page.waitFor(() => /40 動画/.test(document.querySelector('[data-library-status]')?.textContent || ''), {label: '保存一覧'});
    // いいねの記録から借りた分は、情報が届く前（hold の間）に出る。これで一覧が描き直されるので、編集はその後に始める
    await page.waitFor(() => document.querySelectorAll('.zw-library-stats').length === 2, {label: '借りた2本'});
    // 編集の途中なら、入力を消さずに待つ
    await press('[data-library-video=sm100] summary');
    await page.evaluate(() => {
      const edit = document.querySelector('[data-library-video=sm100] .zw-bookmark-edit');
      edit.open = true; const field = edit.querySelector('[data-library-start]'); field.focus(); field.value = '1:23';
    });
    release();
    hold = null;
    await page.waitFor(() => new Promise(resolve => {
      const open = indexedDB.open('zenzawatch-records');
      open.onsuccess = () => { const get = open.result.transaction('meta').objectStore('meta').get('saved');
        get.onsuccess = () => { open.result.close(); resolve((get.result?.videos || []).length === 38); }; };
    }), {label: '情報を覚える'});
    await pause(200);
    assert.deepEqual(await page.evaluate(() => [document.activeElement.value, document.querySelectorAll('.zw-library-stats').length]), ['1:23', 2], 'いいねの記録から借りた2本はすぐ出し、編集の途中の行を作り直さない');
    await page.evaluate(() => { document.querySelector('[data-library-video=sm100] .zw-bookmark-edit').open = false; document.activeElement.blur(); });
    await page.waitFor(() => document.querySelectorAll('.zw-library-stats').length > 5, {label: '再生数が画面に出る'});
    assert.ok(await count('.zw-library-liked') === 2, 'いいね済みの♥');
    await press('[data-library-video=sm100] summary');
    assert.equal(new Set(asked).size, asked.length, '同じ動画を2回聞かない');
    // 40本のうち、いいねの記録で今日調べた2本は聞かない
    assert.equal(asked.length, 38);

    // 「中」ではプレイヤーの幅（992px）までになる（Task1207）。初期の幅 1100px が入る「大」で、見える本数を確かめる
    const resize = async (mode, height) => {
      await page.setViewport(1500, height);
      await page.evaluate(m => window.ZenzaWatch.config.setValue('screenMode', m), mode);
      await pause(500);
    };
    await resize('big', 700);
    // 4つの配置。横にはみ出さず、行どうしが重ならない
    for (const [id, atLeast] of [['list', 6], ['table', 8], ['cards', 8], ['side', 10]]) {
      await layout(id);
      await pause(200);
      const state = await page.evaluate(() => {
        const dock = document.querySelector('.zenzaManualBookmarkDock'), box = dock.getBoundingClientRect(), library = dock.querySelector('.zw-library');
        const top = library.dataset.arrange === 'side' ? box.top : dock.querySelector('.zw-library-sticky-header').getBoundingClientRect().bottom;
        const rows = [...dock.querySelectorAll('[data-library-video]')].map(x => x.getBoundingClientRect());
        const inside = rows.filter(r => r.top >= top - 1 && r.bottom <= box.bottom + 1).length;
        const overlap = rows.some((a, i) => rows.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
        const nav = dock.querySelector('.zw-library-sticky-header').getBoundingClientRect();
        const spill = [...dock.querySelectorAll('.zw-library-sticky-header :is(button,select,input)')].filter(x => x.offsetWidth && !x.closest('.zw-send-popup'))
          .some(x => { const r = x.getBoundingClientRect(); return r.right > nav.right || r.left < nav.left || r.bottom > nav.bottom; });
        return {...library.dataset, inside, overlap, spill, wide: dock.scrollWidth > dock.clientWidth + 1, width: Math.round(box.width), height: Math.round(box.height), right: box.right <= innerWidth, top: box.top >= 0};
      });
      if (process.env.ZENZA_SHOT) { console.log(JSON.stringify(state)); }
      await shot(id);
      assert.equal(state.layout, id);
      assert.ok(!state.overlap && !state.wide && !state.spill && state.right && state.top, id + ' がはみ出す・重なる: ' + JSON.stringify(state));
      assert.ok(state.inside >= (touch ? 4 : atLeast), id + ' で見える本数: ' + JSON.stringify(state));
      // 開くと、その行だけ全体の幅を使って全部の位置を出す
      await press('[data-library-video=sm103] summary');
      await page.waitFor(() => document.querySelectorAll('[data-library-video=sm103] [data-library-row]').length === 6, {label: '位置の一覧'});
      await pause(100);
      const opened = await page.evaluate(() => { const g = document.querySelector('[data-library-video=sm103]'); return g.offsetWidth / g.closest('[data-library-groups]').offsetWidth; });
      assert.ok(opened > .95, id + ' で開いた行の幅: ' + opened);
      await shot(id + '-open');
      await press('[data-library-video=sm103] summary');
    }
    await resize('normal', 820);

    // 並べ替え。数の無い動画は、どちら向きでも最後。題名を知らなかった動画には索引の題名が入る
    const byViews = saved.map(x => x.n).filter(n => n !== MISSING).sort((a, b) => views(b) - views(a));
    await setSort('view');
    assert.deepEqual((await ids()).slice(0, 8), byViews.slice(0, 8), '再生の多い順');
    await press('[data-library-action=sort-direction]');
    assert.deepEqual((await ids()).slice(0, 8), [...byViews].reverse().slice(0, 8), '再生の少ない順');
    assert.match(await page.evaluate(() => document.querySelector('[data-library-status]').textContent), /再生が少ない順/);
    await page.evaluate(() => { const s = document.querySelector('.zenzaManualBookmarkDock'); s.scrollTop = s.scrollHeight; });
    await page.waitFor(n => [...document.querySelectorAll('[data-library-video]')].pop()?.dataset.libraryVideo === 'sm' + n, {label: '数の無い動画は最後'}, MISSING);
    await layout('table');
    await press('.zw-library-columns [data-column=length]');
    assert.equal((await ids())[0], 139, '長い順');
    assert.equal(await page.evaluate(() => document.querySelector('[data-library-video=sm139] .zw-library-title').textContent), '索引の題名 ' + UNTITLED);
    await page.evaluate(() => document.querySelector('.zw-library-columns [data-column=length]').focus());
    await press('.zw-library-columns [data-column=length]');
    assert.equal((await ids())[0], 100, '短い順');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.column), 'length', '押した見出しにフォーカスが残る');

    // 配置と並べ替えを覚える。開き直しても聞き直さない
    const before = asked.length;
    await press('[data-library-action=back]');
    await press('[data-library-action=open]');
    await page.waitFor(() => document.querySelectorAll('[data-library-video]').length > 5, {label: '開き直す'});
    assert.deepEqual([(await ids())[0], await page.evaluate(() => document.querySelector('.zw-library').dataset.layout)], [100, 'table']);
    await pause(300);
    assert.equal(asked.length, before, '1日のうちは聞き直さない');
    assert.deepEqual(await page.evaluate(() => ['layout', 'sort'].map(key => window.ZenzaWatch.config.getValue('bookmark.' + key))), ['table', 'length:asc']);

    // 配置を変えても、見ていた動画の近くを出し続ける
    await layout('list');
    await page.evaluate(() => { document.querySelector('.zenzaManualBookmarkDock').scrollTop = 1300; });
    await pause(150);
    const topId = () => page.evaluate(() => {
      const top = document.querySelector('.zw-library-sticky-header').getBoundingClientRect().bottom;
      return Number([...document.querySelectorAll('[data-library-video]')].find(x => x.getBoundingClientRect().bottom > top + 4).dataset.libraryVideo.slice(2));
    });
    const place = await topId();
    await layout('table');
    await pause(150);
    assert.ok(place > 105 && Math.abs(await topId() - place) <= 2, '見ていた場所: ' + place + ' → ' + await topId());

    // 狭い画面
    for (const [width, height] of [[1000, 760], [700, 620], [420, 700]]) {
      await page.send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false});
      await pause(300);
      for (const id of ['list', 'table', 'cards', 'side']) {
        await layout(id);
        await pause(150);
        const state = await page.evaluate(() => {
          const dock = document.querySelector('.zenzaManualBookmarkDock'), box = dock.getBoundingClientRect();
          const boxes = [...dock.querySelectorAll('.zw-library-sticky-header :is(button,select,input)')].filter(x => x.offsetWidth && !x.closest('.zw-library-layouts,.zw-send-popup')).map(x => x.getBoundingClientRect());
          return {...dock.querySelector('.zw-library').dataset, width: Math.round(box.width), right: box.right <= innerWidth, wide: dock.scrollWidth > dock.clientWidth + 1,
            spill: boxes.some(r => r.right > box.right + 1 || r.left < box.left - 1), rows: dock.querySelectorAll('[data-library-video]').length,
            cover: boxes.some((a, i) => boxes.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1))};
        });
        if (process.env.ZENZA_SHOT) { console.log(width, JSON.stringify(state)); }
        await shot(width + '-' + id);
        assert.ok(state.right && !state.wide && !state.spill && !state.cover && state.rows > 0, `${width}px ${id}: ` + JSON.stringify(state));
      }
    }
    assert.deepEqual(page.errors, []);
  } finally {
    await page.close();
  }
};

(async () => {
  await run(false);
  await run(true);
  console.log('TASK1199_BOOKMARK_LIBRARY=PASS');
})().catch(error => { console.error(error); process.exitCode = 1; });
