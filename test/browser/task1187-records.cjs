'use strict';
// Task1187: いいね・ニコられた・あとで見る・視聴履歴の記録。
//  A. 保存と取得（RecordsStore・RecordsSync）を、本物の IndexedDB と偽の nvapi で動かす
//  B. 配布物でボタンを押し、パネルの高さ・開閉・検索・いいね解除の画面を動かす
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {stripTypeScriptTypes} = require('node:module');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');
const wait = ms => new Promise(r => setTimeout(r, ms));
const read = name => stripTypeScriptTypes(fs.readFileSync(path.resolve(__dirname, `../../tools/typescript-stage1/nico-src/${name}.ts`), 'utf8'))
  .replace(/^import .*$/gm, '').replace(/export\s*\{[^}]+\};?/g, '');

const DAY = 86400000, base = Date.parse('2026-12-20T00:00:00Z');
const iso = ms => new Date(ms).toISOString();
const video = (id, patch = {}) => ({id, title: '動画 ' + id, duration: 100, registeredAt: iso(base - 100 * DAY),
  thumbnail: {listingUrl: 'https://nicovideo.cdn.nimg.jp/thumbnails/1/1'}, owner: {id: '4', name: '投稿者'}, ...patch});
const like = (n, patch = {}) => ({likedAt: iso(base + n * 1000), status: 'public', thanksMessage: null, video: video('sm' + n), ...patch});

const testStore = async page => {
  await page.evaluate(`window.__records = (() => {${read('RecordsStore')}\n${read('RecordsSync')}\nreturn {RecordsStore, RecordsSync};})(); 1`);
  return page.evaluate(async ({base, likes}) => {
    const {RecordsStore, RecordsSync} = window.__records;
    const out = {};
    const iso = ms => new Date(ms).toISOString();
    const video = (id, patch = {}) => ({id, title: '動画 ' + id, duration: 100, thumbnail: {listingUrl: 'https://a.example/1'}, owner: {id: '4', name: '投稿者'}, ...patch});
    let clock = base + 1e9, calls = [], flux = false;
    const data = {likes, later: [], history: [], nicoru: []};
    const ok = value => ({ok: true, status: 200, json: async () => ({data: value})});
    let status = 200, response = true;
    const call = async url => {
      const u = new URL(url);
      calls.push(u.pathname + u.search);
      if (!response) { return undefined; }
      if (status !== 200) { return {ok: false, status, json: async () => ({})}; }
      if (u.pathname === '/v1/users/me') { return ok({user: {id: 77}}); }
      if (u.pathname.endsWith('/likes')) {
        return ok({items: data.likes.slice(0, 50), summary: {hasNext: data.likes.length > 50, canGetNextPage: false}});
      }
      if (u.pathname.endsWith('/watch-later')) {
        const p = Number(u.searchParams.get('page'));
        return ok({watchLater: {items: data.later.slice((p - 1) * 100, p * 100), hasNext: data.later.length > p * 100}});
      }
      const list = u.pathname.endsWith('/watch/history') ? data.history : data.nicoru;
      const from = Number(u.searchParams.get('cursor') || 0), next = from + 100 < list.length ? String(from + 100) : null;
      return ok({items: list.slice(from, from + 100), nextCursor: next, next});
    };
    const settings = {'records.nicoru.pages': 2, 'records.like.interval': 60};
    const make = () => RecordsSync.create({repository: RecordsStore.create(indexedDB), call, now: () => clock, wait: async () => {},
      likeApi: {like: async () => ({data: {thanksMessage: 'ありがとう'}}), unlike: async () => ({})},
      mylistApi: {addDeflistItem: async () => ({}), removeDeflistItem: async () => ({})},
      getValue: key => settings[key], likesInFlux: async () => flux,
      lookupVideo: async id => id === 'sm999' ? {title: '見た時の題名'} : null});
    const s = make();
    const find = async (kind, id) => (await s.list(kind)).rows.find(row => row.entry.id === id);
    const state = async id => { const row = await find('like', id); return row && {removed: !!row.entry.removedAt, missing: !!row.entry.missingSince}; };

    // いいね: 50件で切れても全部残す・409 になるページを要求しない
    out.added = await s.sync('like');
    out.likePages = calls.filter(c => c.includes('/likes')).length;
    // 新しい3件が入り、下の3件が押し出された。押し出された分は「消えた」にしない
    clock += 3600000;
    const all = data.likes;
    const make1 = n => ({likedAt: iso(base + n * 1000), status: 'public', thanksMessage: null, video: video('sm' + n)});
    data.likes = [make1(203), make1(202), make1(201), ...all];
    await s.sync('like');
    out.pushed = await state(all[49].video.id);
    // 範囲の途中から抜けたものは「一覧に無い」
    clock += 3600000;
    const gone = data.likes[10].video.id;
    data.likes = data.likes.filter(x => x.video.id !== gone);
    await s.sync('like');
    out.gone = await state(gone);
    out.goneOthers = (await s.list('like')).rows.filter(row => row.entry.missingSince).length;
    // いいねし直して日時は古いまま先頭へ動いたもの。押し出された動画を消えた扱いにしない
    clock += 3600000;
    data.likes = [data.likes[45], ...data.likes.filter((_, i) => i !== 45)];
    await s.sync('like');
    out.reorder = (await s.list('like')).rows.filter(row => row.entry.missingSince).length;
    // まとめて解除の途中は、一覧から抜けていても判定しない
    clock += 3600000;
    const before = data.likes;
    flux = true; data.likes = before.slice(20);
    await s.sync('like');
    flux = false; data.likes = before; clock += 3600000;
    await s.sync('like');
    out.flux = (await s.list('like')).rows.filter(row => row.entry.missingSince).length;
    // 解除・いいねし直し。直後の古い一覧で状態を戻さない
    const target = data.likes[5].video.id;
    clock += 3600000;
    await s.unlike(target);
    clock += 2000;
    await s.sync('like');
    out.unliked = await state(target);
    out.message = await s.like((await find('like', target)).video);
    out.reliked = {...await state(target), message: (await find('like', target)).entry.message};
    // 削除された動画: 前に覚えた題名を残す
    clock += 3600000;
    data.likes = data.likes.map(x => x.video.id === target ? {...x, status: 'deleted', video: video(target, {title: '削除された動画', duration: 0, owner: {}})} : x);
    data.likes = [{likedAt: iso(base + 9e8), status: 'deleted', thanksMessage: 'お礼', video: video('sm999', {title: '削除された動画', duration: 0})}, ...data.likes];
    await s.sync('like');
    out.deleted = (await find('like', target)).video;
    out.filled = (await find('like', 'sm999')).video;

    // あとで見る: 2ページ読んで、無くなったものに印
    data.later = Array.from({length: 130}, (_, i) => ({addedAt: iso(base - i * 1000), itemId: i, memo: i ? '' : 'めも', status: 'public', video: video('so' + (i + 1))}));
    out.later = await s.sync('watchLater');
    clock += 3600000;
    data.later = data.later.slice(1);
    await s.sync('watchLater');
    out.laterGone = !!(await find('watchLater', 'so1')).entry.missingSince;
    out.shared = (await s.repository.getVideos(['so1']))[0].title;

    // 視聴履歴: 同じ動画は1行・回数。2回目は新しいページだけ
    data.history = Array.from({length: 250}, (_, i) => ({viewedAt: iso(base - i * 60000), video: video('sm' + (5000 + i % 125))}));
    out.history = await s.sync('history');
    out.views = (await find('history', 'sm5000')).entry.views;
    data.history = [{viewedAt: iso(base + 60000), video: video('sm5000')}, ...data.history];
    calls = [];
    await s.sync('history');
    out.historyCalls = calls.filter(c => c.includes('/history')).length;
    out.views2 = (await find('history', 'sm5000')).entry.views;
    settings['records.history.limit'] = 100;
    await s.sync('history');
    out.trimmed = (await s.list('history')).rows.length;
    out.videoCleaned = (await s.repository.getVideos(['sm5120'])).length;

    // ニコられた: 上限で止まり、続きから取れる。増えた分だけ取り直す
    const nico = (n, comment, total) => ({id: String(1e6 + n), createdAt: iso(base + n * 1000), commentCreatedAt: iso(base - comment * 1000),
      commentVpos: comment, commentBody: 'コメント' + comment, totalCount: total, count: 1, video: video('sm9')});
    data.nicoru = Array.from({length: 250}, (_, i) => nico(250 - i, i % 50, 5));
    await s.sync('nicoru');
    out.nicoru = (await s.list('nicoru')).rows.length;
    out.older = !!(await s.list('nicoru')).meta.olderCursor;
    await s.syncOlderNicoru();
    out.olderDone = !(await s.list('nicoru')).meta.olderCursor;
    data.nicoru = [nico(300, 7, 6), ...data.nicoru];
    calls = [];
    await s.sync('nicoru');
    out.nicoruCalls = calls.filter(c => c.includes('/nicoru')).length;
    const seventh = (await s.list('nicoru')).rows[0].entry;
    out.nicoruTop = [seventh.body, seventh.count];

    // 複数タブ: 間隔の中では1回だけ。失敗したら約10分後に取り直す
    clock += 1e8;
    const other = make();
    out.claims = (await Promise.all([s.syncIfDue('like', 3600000), other.syncIfDue('like', 3600000)])).filter(Boolean).length;
    clock += 3600001; status = 500;
    out.failed = await s.syncIfDue('like', 3600000).then(() => '', e => e.kind);
    status = 200;
    out.tooSoon = await s.syncIfDue('like', 3600000);
    clock += 11 * 60000;
    out.retried = await s.syncIfDue('like', 3600000);
    // 通信できない時も覚えた分は見られる。ログアウト中は出さない
    clock += 3600000; response = false;
    out.offline = (await make().list('like')).rows.length > 50;
    response = true; status = 401;
    // 覚えている記録をすぐ出し、裏で確かめてログアウトしていたら知らせる。その後は出さない（Task1198）
    const guest = make(), told = new Promise(resolve => { guest.subscribe(resolve); });
    out.instant = (await guest.list('like')).rows.length > 50;
    await told;
    out.logout = await guest.list('like').then(() => '', e => e.kind);
    guest.repository.close();
    status = 200;
    // 読めない行があれば、解除の前の保存を失敗にする
    out.unreadable = await s.saveLikes([{}]).then(() => '', e => e.kind);
    settings['records.like.enabled'] = false;
    out.disabled = await s.syncIfDue('like', 0);
    s.repository.close(); other.repository.close();
    await new Promise((resolve, reject) => { const r = indexedDB.deleteDatabase('zenzawatch-records'); r.onsuccess = resolve; r.onerror = r.onblocked = reject; });
    return out;
  }, {base, likes: Array.from({length: 60}, (_, i) => like(100 - i))});
};

(async () => {
  const lib = await openZenzaPage({width: 900, height: 600, page: '/tag/lib'});
  try {
    const out = await testStore(lib);
    assert.equal(out.added, 50);
    assert.equal(out.likePages, 1, '409 になるページは要求しない');
    assert.deepEqual(out.pushed, {removed: false, missing: false}, '50件から押し出されただけ');
    assert.deepEqual(out.gone, {removed: false, missing: true});
    assert.equal(out.goneOthers, 1);
    assert.equal(out.reorder, 1, '並び順が変わっても、消えた扱いを増やさない');
    assert.equal(out.flux, 1, 'まとめて解除の途中は判定しない');
    assert.deepEqual(out.unliked, {removed: true, missing: false});
    assert.deepEqual(out.reliked, {removed: false, missing: false, message: 'ありがとう'});
    assert.equal(out.message, 'ありがとう');
    assert.match(out.deleted.title, /^動画 /);
    assert.deepEqual([out.deleted.status, out.deleted.ownerName], ['deleted', '投稿者']);
    assert.deepEqual([out.filled.title, out.filled.status], ['見た時の題名', 'deleted']);
    assert.deepEqual([out.later, out.laterGone, out.shared], [130, true, '動画 so1']);
    assert.deepEqual([out.history, out.views, out.historyCalls, out.views2], [125, 2, 1, 3]);
    assert.deepEqual([out.trimmed, out.videoCleaned], [100, 0]);
    assert.deepEqual([out.nicoru, out.older, out.olderDone, out.nicoruCalls], [50, true, true, 1]);
    assert.deepEqual(out.nicoruTop, ['コメント7', 6]);
    assert.deepEqual([out.claims, out.failed, out.tooSoon, out.retried], [1, 'API', false, true]);
    assert.ok(out.instant, '通信を待たずに、覚えている記録を出す');
    assert.deepEqual([out.offline, out.logout, out.unreadable, out.disabled], [true, 'LOGIN', 'SCHEMA', false]);
  } finally { await lib.close(); }

  const requests = [];
  const later = [{addedAt: iso(base), itemId: 1, memo: 'めも', status: 'public', video: video('so55')}];
  const likes = [like(5, {thanksMessage: 'いいねありがとう\n2行目'}), like(4), like(3, {status: 'deleted', video: video('sm3', {title: '削除された動画', duration: 0})}),
    ...Array.from({length: 45}, (_, i) => like(100 + i))];
  const handleRequest = (req, res) => {
    const url = new URL(req.url, 'https://' + req.headers.host);
    if (req.headers.host !== 'nvapi.nicovideo.jp') { return false; }
    const headers = {'access-control-allow-origin': 'https://www.nicovideo.jp', 'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'x-frontend-id,x-frontend-version,x-request-with', 'access-control-allow-methods': 'GET,POST,DELETE', 'content-type': 'application/json'};
    if (req.method === 'OPTIONS') { res.writeHead(204, headers); res.end(); return true; }
    requests.push(req.method + ' ' + url.pathname + url.search);
    const p = url.pathname;
    const data = p === '/v1/users/me' ? {user: {id: 77}} :
      p === '/v1/users/me/likes' ? {items: likes, summary: {hasNext: true, canGetNextPage: false}} :
        p === '/v1/users/me/watch-later' ? {watchLater: {items: later, hasNext: false}} :
          p === '/v2/users/me/watch/history' ? {items: [{viewedAt: iso(base), video: video('sm9')}], nextCursor: null} :
            p === '/v1/users/me/nicoru/receive' ? {items: [{id: '2', createdAt: iso(base), commentCreatedAt: iso(base - DAY), commentVpos: 2000, commentBody: 'おもしろい', totalCount: 4, video: video('sm9')}], next: null} :
              p === '/v1/users/me/likes/items' ? {thanksMessage: null} : null;
    res.writeHead(data ? 200 : 404, headers);
    res.end(JSON.stringify({meta: {status: data ? 200 : 404}, data}));
    return true;
  };
  const page = await openZenzaPage({width: 1200, height: 720, handleRequest});
  try {
    const text = selector => page.evaluate(s => document.querySelector(s)?.textContent || '', selector);
    const press = selector => page.evaluate(s => document.querySelector(s).click(), selector);
    const rect = selector => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom].map(Math.round); }, selector);
    await page.openPlayer('sm9');
    await page.click('.recordsSwitch');
    await page.waitFor(() => document.querySelectorAll('.zenzaRecordsDock .zwr-row').length > 3, {label: 'いいねの一覧'});
    await wait(400);
    if (process.env.ZENZA_SHOT) {
      const shot = await page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(process.env.ZENZA_SHOT, Buffer.from(shot.result.data, 'base64'));
    }
    assert.equal(await page.evaluate(() => document.querySelector('.recordsSwitch').getAttribute('aria-expanded')), 'true');
    assert.ok(await page.evaluate(() => document.querySelectorAll('.zwr-row').length < 40), '見えている分だけ作る');
    assert.match(await text('.zwr-status'), /最後に取得/);
    assert.equal(await text('.zwr-tabs [data-kind=like] .zwr-count'), '48');
    const records = await rect('.zenzaRecordsDock');

    // 検索・いいねメッセージ
    const type = value => page.evaluate(v => { const i = document.querySelector('.zwr-tools input'); i.value = v; i.dispatchEvent(new Event('input')); }, value);
    await type('ありがとう');
    await page.waitFor(() => document.querySelectorAll('.zwr-row').length === 1, {label: '検索'});
    assert.match(await text('.zwr-message'), /2行目/);
    // いいね解除は確認してから
    const action = label => page.evaluate(t => { const b = [...document.querySelectorAll('.zwr-actions button')].find(x => x.textContent === t); b.click(); }, label);
    await action('いいね解除');
    assert.ok(!requests.some(r => r.startsWith('DELETE')), '確認の前に解除しない');
    await action('やめる');
    await action('いいね解除');
    await action('解除する');
    await page.waitFor(() => /解除済み/.test(document.querySelector('.zwr-row')?.textContent || ''), {label: '解除済みの表示'});
    assert.ok(requests.includes('DELETE /v1/users/me/likes/items?videoId=sm5'));
    assert.match(await text('.zwr-message'), /ありがとう/, '解除してもメッセージは残る');
    await action('いいねし直す');
    await page.waitFor(() => !/解除済み/.test(document.querySelector('.zwr-row')?.textContent || '解除済み'), {label: 'いいねし直し'});
    await type('sm3');
    await page.waitFor(() => /削除された動画/.test(document.querySelector('.zwr-row')?.textContent || ''), {label: '削除された動画'});
    await action('いいね解除');
    assert.match(await text('.zwr-ask'), /元に戻せない/);
    await action('やめる');

    // ほかのタブ
    for (const [kind, pattern] of [['nicoru', /おもしろい[\s\S]*4回ニコられた/], ['watchLater', /メモ: めも/], ['history', /動画 sm9/]]) {
      await press(`.zwr-tabs [data-kind=${kind}]`);
      await page.waitFor(source => new RegExp(source).test(document.querySelector('.zwr-scroll').textContent), {label: kind}, pattern.source);
    }

    // 50件より前: 注意を読んでチェックするまで始められない
    await press('.zwr-tabs [data-kind=like]');
    await page.waitFor(() => /50件より前/.test(document.querySelector('.zenzaLikesOlder')?.textContent || ''), {label: '50件より前のボタン'});
    await press('.zlo-idle button');
    const caution = await text('.zwr-extra .zenzaLikesOlder');
    for (const word of ['削除・非公開', '通知', '利用を制限', '約50分']) { assert.ok(caution.includes(word), '注意に「' + word + '」がある'); }
    assert.equal(await page.evaluate(() => document.querySelector('.zlo-danger').disabled), true);
    await press('.zenzaLikesOlder input');
    assert.equal(await page.evaluate(() => document.querySelector('.zlo-danger').disabled), false);
    if (process.env.ZENZA_SHOT) {
      const shot = await page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(process.env.ZENZA_SHOT + '.older.png', Buffer.from(shot.result.data, 'base64'));
    }
    await press('.zenzaLikesOlder .zlo-buttons button:last-child');
    // 自動の復元（Task1190、専用のテストがある）と重ならないよう、ここでは手で戻す
    await page.evaluate(() => { window.ZenzaWatch.config.setValue('records.likesOlder.autoRestore', false); });
    // 前に途中で止まっていたら、開いた時に「元に戻す」が出て、押すといいねし直す
    await page.evaluate(() => new Promise((resolve, reject) => {
      const open = indexedDB.open('zenza-like-recovery', 1);
      open.onerror = reject;
      open.onsuccess = () => {
        const tx = open.result.transaction('items', 'readwrite');
        tx.objectStore('items').put({userId: '77', videoId: 'sm100', seq: 0, state: 'unliked', title: '動画 sm100', likedAt: '', updatedAt: 1});
        tx.oncomplete = () => { open.result.close(); resolve(); };
      };
    }));
    await press('.zwr-tabs [data-kind=history]');
    await press('.zwr-tabs [data-kind=like]');
    await page.waitFor(() => /1件のいいねが、まだ元に戻っていない/.test(document.querySelector('.zenzaLikesOlder')?.textContent || ''), {label: '戻し終えていない知らせ'});
    await press('.zlo-danger');
    await page.waitFor(() => /閉じないでください/.test(document.querySelector('.zenzaLikesOlder')?.textContent || ''), {label: '進み具合'});
    await page.waitFor(() => /1件のいいねを元に戻しました/.test(document.querySelector('.zwr-extra .zenzaLikesOlder')?.textContent || ''), {timeout: 30000, label: '元に戻した'});
    assert.ok(requests.includes('POST /v1/users/me/likes/items?videoId=sm100'));
    await press('.zwr-tabs [data-kind=history]');

    // 外を押すと閉じる。閉じたら行を手放す
    await page.clickAt(60, 120);
    await page.waitFor(() => document.querySelector('.zenzaRecordsDock').hidden, {label: '外を押して閉じる'});
    assert.equal(await page.evaluate(() => document.querySelectorAll('.zwr-row').length), 0);
    // 通知履歴と同じ高さ。別のパネルを開いたら重ねない
    await press('.notificationHistorySwitch');
    await wait(300);
    assert.deepEqual(await rect('.zenzaNotificationDock:not(.zenzaRecordsDock)'), records, '高さがほかのパネルと同じ');
    await page.evaluate(() => { window.ZenzaWatch.external.execCommand('toggle-records'); });
    await page.waitFor(() => document.querySelector('.zenzaNotificationDock:not(.zenzaRecordsDock)').hidden && !document.querySelector('.zenzaRecordsDock').hidden, {label: '入れ替わり'});
    assert.equal(await page.evaluate(() => document.querySelector('.zwr-tabs [aria-selected=true]').dataset.kind), 'history', '前のタブを覚えている');
    await page.send('Input.dispatchKeyEvent', {type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
    await page.waitFor(() => document.querySelector('.zenzaRecordsDock').hidden, {label: 'Esc で閉じる'});
    assert.ok(await page.evaluate(() => !!document.querySelector('.zenzaVideoPlayerDialog.is-open, .zenzaVideoPlayerDialog.show')), 'プレイヤーは閉じない');
    assert.deepEqual(page.errors, []);
    console.log('TASK1187_RECORDS=PASS');
  } finally { await page.close(); }
})().catch(error => { console.error(error); process.exit(1); });
