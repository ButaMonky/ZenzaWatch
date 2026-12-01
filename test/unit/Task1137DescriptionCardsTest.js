// Task1137: 説明欄のユーザー（user/123・ユーザーページのURL）とシリーズ（series/123・/user/…/series/…のURL）のリンクの
// 直下にカードを置く。ユーザーはアイコン（押すとユーザーページを新しいタブで開く）・名前（押しても何もしない）・
// 「▶ 投稿動画一覧をプレイリストで開く」。退会などで 404 の時は名前に取り消し線を引き ▶ を出さない。
// シリーズはサムネイル・名前・動画の数・▶。jsdom での確認（通信は NVApi のまねで返す）。
import assert from 'power-assert';
import {JSDOM} from 'jsdom';

const {beginSection, createContext, run, loadClass} = require('../helpers/extractSource');

const json = (status, body) => ({status, ok: status >= 200 && status < 300, json: async () => body});
function subject(responses = {}) {
  const dom = new JSDOM('<!doctype html><body><div id="description"></div>', {url: 'https://www.nicovideo.jp/watch/sm9'});
  const w = dom.window;
  const domClasses = Object.fromEntries(Object.getOwnPropertyNames(w).filter(n => /^[A-Z]/.test(n) && typeof w[n] === 'function').map(n => [n, w[n]]));
  const calls = [];
  const c = createContext({
    ...domClasses,
    window: w, document: w.document, CSS: w.CSS, customElements: w.customElements,
    sleep: {promise: () => Promise.resolve()},
    nicoUtil: {getThumbnailUrlByVideoId: () => null},
    NVApi: {call: async url => { calls.push(url); const r = Object.entries(responses).find(([k]) => url.includes(k)); return r ? r[1] : json(500, null); }},
    requestAnimationFrame: f => setTimeout(f, 0), cancelAnimationFrame: id => clearTimeout(id)
  });
  run(beginSection('packages/lib/src/Emitter.js'), c);
  run(beginSection('packages/lib/src/infra/bounce.js'), c);
  run(`${beginSection('packages/lib/src/text/textUtil.js')}; globalThis.textUtil = textUtil;`, c);
  run(`${beginSection('packages/lib/src/uQuery.js')}; globalThis.uq = uq;`, c);
  const VideoInfoPanel = loadClass('src/VideoInfoPanel.js', 'VideoInfoPanel', c);
  VideoInfoPanel._descriptionCardCache = undefined;
  const panel = {_description: w.document.getElementById('description')};
  const update = async html => {
    await VideoInfoPanel.prototype._updateVideoDescription.call(panel, html, null);
    await new Promise(r => setTimeout(r, 0));
    await new Promise(r => setTimeout(r, 0));
  };
  return {doc: w.document, update, calls, close: () => w.close()};
}

const userOk = json(200, {data: {user: {id: 26885253, nickname: 'まひる',
  icons: {small: 'https://img.nicoprofile.nimg.jp/usericon/2688/26885253.jpg', large: 'https://img.nicoprofile.nimg.jp/usericon/2688/26885253.jpg'}}}});
const seriesOk = json(200, {data: {totalCount: 73, detail: {id: 518638, title: 'コスプレ決闘者シリーズ', thumbnailUrl: 'https://example.nimg.jp/s.jpg'}, items: []}});

describe('Task1137 説明欄のユーザー・シリーズのカード', function() {
  this.timeout(20000);

  it('ユーザーページのURLのリンクの直下に、アイコン・名前・▶ のカードを置く', async function() {
    const s = subject({'/v1/users/26885253': userOk});
    await s.update('前アカウント: <a href="https://www.nicovideo.jp/user/26885253">https://www.nicovideo.jp/user/26885253</a><br>');
    const a = s.doc.querySelector('a.userLink');
    const card = a.nextElementSibling;
    assert.equal(card.tagName.toLowerCase(), 'zenza-description-card');
    assert.ok(card.classList.contains('is-user') && !card.classList.contains('is-loading'));
    const iconLink = card.querySelector('a.zenzaDescriptionCard-iconLink');
    assert.equal(iconLink.getAttribute('href'), 'https://www.nicovideo.jp/user/26885253');
    assert.equal(iconLink.target, '_blank');
    assert.equal(iconLink.querySelector('img').getAttribute('src'), 'https://img.nicoprofile.nimg.jp/usericon/2688/26885253.jpg');
    const name = card.querySelector('.zenzaDescriptionCard-name');
    assert.equal(name.textContent, 'まひる');
    assert.equal(name.closest('a, [data-command]'), null, '名前は押しても何もしない');
    const btn = card.querySelector('zenza-playlist-append');
    assert.equal(btn.dataset.command, 'playlistSetUploadedVideo');
    assert.equal(btn.dataset.param, '26885253');
    s.close();
  });

  it('省略した形 user/123 のリンクでもカードを置く。同じユーザーは一度だけ取りに行く', async function() {
    const s = subject({'/v1/users/26885253': userOk});
    await s.update('<a href="https://www.nicovideo.jp/user/26885253">user/26885253</a> と <a href="https://www.nicovideo.jp/user/26885253">user/26885253</a>');
    assert.equal(s.doc.querySelectorAll('zenza-description-card.is-user').length, 2);
    assert.equal(s.calls.filter(u => u.includes('/v1/users/26885253')).length, 1);
    s.close();
  });

  it('退会などで見つからない（404）ユーザーは、名前に取り消し線（is-missing）で ▶ を出さない', async function() {
    const s = subject({'/v1/users/1234': json(404, {meta: {status: 404, errorCode: 'NOT_FOUND'}})});
    await s.update('<a href="https://www.nicovideo.jp/user/1234">user/1234</a>');
    const card = s.doc.querySelector('zenza-description-card');
    assert.ok(card.classList.contains('is-missing'));
    assert.equal(card.querySelector('.zenzaDescriptionCard-name').textContent, 'user/1234');
    assert.equal(card.querySelector('zenza-playlist-append'), null);
    assert.equal(card.querySelector('a'), null);
    s.close();
  });

  it('通信に失敗したユーザーはカードを出さない', async function() {
    const s = subject({});
    await s.update('<a href="https://www.nicovideo.jp/user/55">user/55</a>');
    assert.equal(s.doc.querySelector('zenza-description-card'), null);
    s.close();
  });

  it('シリーズのURLそのもののリンクに ▶ を付け、直下にサムネイル・名前・件数・▶ のカードを置く', async function() {
    const s = subject({'/v2/series/518638': seriesOk});
    await s.update('前シリーズ: <a href="https://www.nicovideo.jp/user/26885253/series/518638">https://www.nicovideo.jp/user/26885253/series/518638</a>');
    const wrap = s.doc.querySelector('zenza-series-link');
    assert.ok(wrap, 'URLの文字でも ▶ が付く');
    assert.equal(wrap.querySelector('zenza-playlist-append').dataset.param, '518638');
    const card = wrap.nextElementSibling;
    assert.ok(card.classList.contains('is-series'));
    assert.equal(card.querySelector('.zenzaDescriptionCard-thumbnail').getAttribute('src'), 'https://example.nimg.jp/s.jpg');
    assert.equal(card.querySelector('.zenzaDescriptionCard-name').textContent, 'コスプレ決闘者シリーズ');
    assert.equal(card.querySelector('.zenzaDescriptionCard-count').textContent, '動画シリーズ・全73件');
    assert.equal(s.doc.querySelector('zenza-description-card.is-user'), null);
    assert.equal(card.querySelector('zenza-playlist-append').dataset.command, 'playlistSetSeries');
    assert.equal(s.doc.querySelector('zenza-description-card.is-user'), null, 'シリーズのURLをユーザーと取り違えない');
    s.close();
  });

  it('見つからないシリーズはカードを出さない（リンクと ▶ は残る）。マイリストのURLにも ▶ が付く', async function() {
    const s = subject({'/v2/series/9': json(404, {meta: {status: 404}})});
    await s.update('<a href="https://www.nicovideo.jp/series/9">series/9</a> <a href="https://www.nicovideo.jp/user/1/mylist/77">https://www.nicovideo.jp/user/1/mylist/77</a>');
    assert.ok(s.doc.querySelector('zenza-series-link'));
    assert.equal(s.doc.querySelector('zenza-description-card'), null);
    assert.equal(s.doc.querySelector('zenza-mylist-link').dataset.mylistId, '77');
    s.close();
  });

  it('名前やタイトルは文字として入れる（HTML として解釈しない）', async function() {
    const s = subject({'/v1/users/7': json(200, {data: {user: {id: 7, nickname: '<img src=x onerror=alert(1)>', icons: {large: 'javascript:alert(1)'}}}})});
    await s.update('<a href="https://www.nicovideo.jp/user/7">user/7</a>');
    const card = s.doc.querySelector('zenza-description-card');
    assert.equal(card.querySelector('.zenzaDescriptionCard-name').textContent, '<img src=x onerror=alert(1)>');
    assert.equal(card.querySelectorAll('img').length, 1);
    assert.ok(/blank\.jpg$/.test(card.querySelector('img').getAttribute('src')), 'https 以外のアイコンは使わない');
    s.close();
  });
});
