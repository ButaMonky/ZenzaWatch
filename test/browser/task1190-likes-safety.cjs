'use strict';
// Task1190: 「50件より前のいいね」の安全装置。配布物と偽の nvapi で、
//  1) プレイヤーを閉じても、別の動画を開いても、作業が続く（ページの右下に進み具合が出る）
//  2) 途中で再読み込みしても、次に開いたページが自動で、元の並びのまま全部いいねし直す
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');

const wait = ms => new Promise(r => setTimeout(r, ms));
const base = Date.parse('2026-12-20T00:00:00Z');
const likes = Array.from({length: 62}, (_, i) => 'sm' + (1000 + i)); // 先頭が新しい
const original = [...likes];
const dates = new Map(likes.map((id, i) => [id, new Date(base - i * 60000).toISOString()]));
let deletes = 0;

const handleRequest = (req, res) => {
  const url = new URL(req.url, 'https://' + req.headers.host);
  if (req.headers.host !== 'nvapi.nicovideo.jp') { return false; }
  const headers = {'access-control-allow-origin': 'https://www.nicovideo.jp', 'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'x-frontend-id,x-frontend-version,x-request-with', 'access-control-allow-methods': 'GET,POST,DELETE', 'content-type': 'application/json'};
  if (req.method === 'OPTIONS') { res.writeHead(204, headers); res.end(); return true; }
  let data = null, status = 200;
  if (url.pathname === '/v1/users/me') { data = {user: {id: 77}}; }
  else if (url.pathname === '/v1/users/me/likes') {
    data = {summary: {hasNext: likes.length > 50, canGetNextPage: false}, items: likes.slice(0, 50).map(id => ({
      likedAt: dates.get(id), status: 'public', thanksMessage: null,
      video: {id, title: '動画 ' + id, duration: 100, thumbnail: {}, owner: {id: '4', name: '投稿者'}}}))};
  } else if (url.pathname === '/v1/users/me/likes/items') {
    const id = url.searchParams.get('videoId'), at = likes.indexOf(id);
    data = {thanksMessage: null};
    if (req.method === 'DELETE') { deletes++; if (at >= 0) { likes.splice(at, 1); } }
    else if (at < 0) { likes.unshift(id); status = 201; }
  }
  res.writeHead(data ? 200 : 404, headers);
  res.end(JSON.stringify({meta: {status: data ? status : 404}, data}));
  return true;
};

(async () => {
  const page = await openZenzaPage({width: 1200, height: 720, handleRequest});
  try {
    page.onEvent('Page.javascriptDialogOpening', () => { void page.send('Page.handleJavaScriptDialog', {accept: true}); });
    const shot = async name => {
      if (!process.env.ZENZA_SHOT) { return; }
      const image = await page.send('Page.captureScreenshot', {format: 'png'});
      fs.writeFileSync(process.env.ZENZA_SHOT + name + '.png', Buffer.from(image.result.data, 'base64'));
    };
    const floatText = () => page.evaluate(() => document.querySelector('.zenzaLikesOlder.is-float')?.textContent || '');
    await page.evaluate(() => { window.ZenzaWatch.config.setValue('records.likesOlder.max', 50); });
    await page.openPlayer('sm9');
    await page.click('.recordsSwitch');
    await page.waitFor(() => document.querySelectorAll('.zwr-row').length > 3 && !!document.querySelector('.zlo-idle button'), {label: 'いいねの一覧'});
    await wait(400);

    // 番号は、検索で絞っても変わらない
    assert.equal(await page.evaluate(() => document.querySelector('.zwr-row .zwr-number').textContent), '1');
    await page.evaluate(() => { const i = document.querySelector('.zwr-tools input'); i.value = 'sm1006'; i.dispatchEvent(new Event('input')); });
    await page.waitFor(() => document.querySelectorAll('.zwr-row').length === 1, {label: '検索'});
    assert.equal(await page.evaluate(() => document.querySelector('.zwr-number').textContent), '7');
    await page.evaluate(() => { const i = document.querySelector('.zwr-tools input'); i.value = ''; i.dispatchEvent(new Event('input')); });

    // マウスを乗せると、押す前に仕組みと危険が読める
    const tip = () => page.evaluate(() => {
      const node = document.querySelector('.zlo-tip'), r = node.getBoundingClientRect(), dock = document.querySelector('.zenzaRecordsDock').getBoundingClientRect();
      const top = document.querySelector('.zwr-extra').contains(document.elementFromPoint(r.left + 20, r.bottom - 6)) || getComputedStyle(node).pointerEvents === 'none';
      return {shown: getComputedStyle(node).visibility === 'visible', text: node.textContent, inside: r.bottom <= dock.bottom && r.right <= dock.right, top};
    });
    assert.equal((await tip()).shown, false);
    const target = await page.center('.zlo-idle button');
    await page.mouseMove(target.x, target.y);
    await wait(300);
    const shown = await tip();
    assert.ok(shown.shown && shown.inside, JSON.stringify(shown));
    for (const word of ['危険', '一般会員', '一時的に解除', 'いいねし直して', '元に戻せません', '制限']) { assert.ok(shown.text.includes(word), word); }
    await shot('tip');

    await page.evaluate(() => { document.querySelector('.zlo-idle button').click(); });
    await page.evaluate(() => { document.querySelector('.zenzaLikesOlder input').click(); document.querySelector('.zlo-danger').click(); });
    await page.waitFor(() => /解除中 [2-9]件/.test(document.querySelector('.zwr-extra').textContent), {timeout: 20000, label: '解除が始まる'});

    // プレイヤーを閉じても続き、別の動画を開いても続く
    await page.evaluate(() => { window.ZenzaWatch.external.execCommand('close'); });
    await page.waitFor(() => !document.querySelector('.zenzaVideoPlayerDialog.is-open'), {label: 'プレイヤーを閉じる'});
    const closedAt = deletes;
    await wait(2500);
    assert.ok(deletes > closedAt, '閉じても続く');
    assert.match(await floatText(), /古いいいねを集めています[\s\S]*閉じないでください[\s\S]*中止して元に戻す/);
    const box = await page.center('.zenzaLikesOlder.is-float');
    assert.ok(await page.evaluate(({x, y}) => !!document.elementFromPoint(x, y)?.closest('.is-float'), box), '右下に見えている');
    await shot('float');
    await page.openPlayer('sm10');
    const openedAt = deletes;
    await wait(2000);
    assert.ok(deletes > openedAt, '別の動画を開いても続く');

    // 解除の途中で再読み込みする
    const missing = original.length - likes.length;
    assert.ok(missing >= 4, '解除したままの動画がある: ' + missing);
    await page.send('Page.reload');
    await wait(1500);
    const script = fs.readFileSync(path.resolve(__dirname, '../../dist/ZenzaWatch-dev_BM.user.js'), 'utf8');
    await page.evaluate(script + '\n;1');
    await page.waitFor(() => !!document.querySelector('.zenzaLikesOlder.is-float'), {timeout: 20000, label: '自動で続きを始める'});
    assert.match(await floatText(), /前に途中で止まった分の続き/);
    await page.waitFor(() => /元に戻しました/.test(document.querySelector('.zenzaLikesOlder.is-float')?.textContent || ''), {timeout: 60000, label: '元に戻した'});
    assert.deepEqual(likes, original, '全部戻り、並びも同じ');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.zenzaLikesWorking), undefined);
    assert.deepEqual(page.errors, []);
    console.log('TASK1190_LIKES_SAFETY=PASS');
  } finally { await page.close(); }
})().catch(error => { console.error(error); process.exit(1); });
