'use strict';
// Task1191: 「ニコニコランキングNG fix」と共有する NG 動画の一覧（localStorage の nrnShare.ng.v1）を、配布物で読む。
// 相手のスクリプトの代わりに、テストが同じ形のデータとイベントを出す。
const assert = require('node:assert/strict');
const {openZenzaPage} = require('./lib/zenza-live-page.cjs');

const KEY = 'nrnShare.ng.v1';
const data = patch => JSON.stringify({v: 1, updatedAt: Date.now(), videoIds: [], userIds: [], channelIds: [], allowVideoIds: [], ...patch});
const recommend = [['sm21', '1'], ['sm22', '2'], ['sm23', '7'], ['sm24', '7']].map(([id, owner]) => ({id, contentType: 'video',
  content: {title: '関連 ' + id, duration: 60, registeredAt: '2026-12-20T00:00:00+09:00', count: {view: 1, comment: 1, mylist: 1, like: 1},
    thumbnail: {url: ''}, owner: {type: 'user', id: owner, name: '投稿者' + owner, iconUrl: ''}}}));

const found = ['1', '7', '1'].map((owner, i) => ({...recommend[0].content, id: 'sm' + (31 + i), title: '検索', owner: {type: 'user', id: owner, name: 'x', iconUrl: ''}}));
const ads = [['sm41', 1], ['sm42', 7], ['so43', null], ['so44', null], ['sm45', 7]]
  .map(([id, ownerId]) => ({contentId: id, contentType: 'video', title: id, ownerId, userName: 'x', activePoint: 100}));
const adUrls = [];

const handleRequest = (req, res) => {
  const mock = req.method === 'OPTIONS' ? {} :
    req.headers.host === 'api.nicoad.nicovideo.jp' && req.url.startsWith('/v1/nicoad?') ? (adUrls.push(req.url), {nicoads: ads}) :
    req.headers.host === 'nvapi.nicovideo.jp' && req.url.startsWith('/v2/search/video') ? {items: found, totalCount: 3, hasNext: false} : null;
  if (mock) {
    res.writeHead(200, {'access-control-allow-origin': 'https://www.nicovideo.jp', 'access-control-allow-credentials': 'true',
      'access-control-allow-headers': 'x-frontend-id,x-frontend-version,x-request-with,x-niconico-language', 'content-type': 'application/json'});
    res.end(JSON.stringify({meta: {status: 200}, data: mock}));
    return true;
  }
  if (req.headers.host !== 'nvapi.nicovideo.jp' || !req.url.startsWith('/v1/recommend')) { return false; }
  res.writeHead(200, {'access-control-allow-origin': 'https://www.nicovideo.jp', 'access-control-allow-credentials': 'true', 'content-type': 'application/json'});
  res.end(JSON.stringify({meta: {status: 200}, data: {items: recommend}}));
  return true;
};

(async () => {
  // storage: で渡すと、iframe が開くたびに最初の値へ戻るので、起動の前に1回だけ書く
  const page = await openZenzaPage({width: 1280, height: 800, handleRequest,
    beforeScript: ({evaluate}) => evaluate((key, text) => localStorage.setItem(key, text), KEY,
      data({videoIds: ['sm9', 'sm23'], userIds: ['1', '2']}))});
  try {
    await page.openPlayer('sm9');
    await page.waitFor(() => !!window.ZenzaWatch?.debug?.playlist, {label: 'playlist'});

    // 関連動画（再生は出来ない手元の画面なので、再生可能になった合図だけを出す）
    const related = () => page.evaluate(() => (window.ZenzaWatch.debug.dialog._view.videoInfoPanel._relatedVideoList?.model.items || []).map(i => i.watchId));
    await page.evaluate(() => {
      const view = window.ZenzaWatch.debug.dialog._view, panel = view.videoInfoPanel;
      const info = {videoId: 'sm9', watchId: 'sm9', contextWatchId: 'sm9', title: '再生中', duration: 10, count: {}, thumbnail: '', postedAt: '2026/12/20',
        owner: {id: '7', type: 'user', name: '投稿者7'}};
      panel._videoInfo = info;
      void panel._onVideoCanPlay('sm9', info, {});
    });
    await page.waitFor(() => (window.ZenzaWatch.debug.dialog._view.videoInfoPanel._relatedVideoList?.model.length || 0) > 1, {label: '関連動画'});
    assert.deepEqual(await related(), ['sm9', 'sm21', 'sm22', 'sm24'], 'sm23 は隠し、再生中の sm9 は残す。投稿者の一覧は使わない');

    // 同じタブの知らせで、読み込み直さずに変わる
    const update = value => page.evaluate((key, text) => {
      if (text === null) { localStorage.removeItem(key); } else { localStorage.setItem(key, text); }
      window.dispatchEvent(new CustomEvent('nrn-share-ng-updated'));
    }, KEY, value);
    await update(data({videoIds: ['sm14', 'sm21']}));
    assert.deepEqual(await related(), ['sm9', 'sm22', 'sm23', 'sm24']);

    // 動画の最後の一覧
    await update(data({videoIds: ['sm45', 'so43', 'sm32']}));
    const ended = () => page.evaluate(async () => {
      // 手元の画面では動画を再生できないので、再生し終わった状態だけを作る
      const d = window.ZenzaWatch.debug.dialog, body = document.querySelector('.zenzaPlayerContainer');
      const values = {_videoInfo: {videoId: 'sm9', tagList: []}, _nicoVideoPlayer: {_videoPlayer: {_body: body}}, _state: {isEnded: true}, isPlaying: false,
        _videoOverlayHost: () => body};
      const before = Object.keys(values).map(key => [key, Object.getOwnPropertyDescriptor(d, key)]);
      for (const [key, value] of Object.entries(values)) { Object.defineProperty(d, key, {value, configurable: true, writable: true}); }
      try {
        await d._showNicoadEndScreen();
        return [...document.querySelectorAll('.zenzaNicoadEnd-item')].map(e => e.title);
      } finally {
        d._hideNicoadEndScreen();
        for (const [key, old] of before) { if (old) { Object.defineProperty(d, key, old); } else { delete d[key]; } }
      }
    });
    assert.deepEqual(await ended(), ['sm41', 'sm42', 'so44']);
    assert.match(adUrls.at(-1), /limit=20/);

    // プレイリストへの読み込み：NGの動画を入れない。後から NG になっても、入っている動画はそのまま
    const search = () => page.evaluate(async () => {
      const list = window.ZenzaWatch.debug.playlist, r = await list.loadSearchVideo('x', {}, 100);
      return [list.model.items.map(i => i.watchId), r.message];
    });
    const [ids, message] = await search();
    assert.deepEqual(ids, ['sm31', 'sm33']);
    assert.match(message, /共有NGの動画1件は除きました/);
    await update(data({videoIds: ['sm33', 'sm21']}));
    assert.deepEqual(await page.evaluate(() => window.ZenzaWatch.debug.playlist.model.items.map(i => i.watchId)), ['sm31', 'sm33']);

    // Zenza側の設定（初期値はオン）
    // 設定の変更は少し遅れて画面へ届く（onkey は非同期）ので、関連動画の本数が変わるまで待つ
    const toggle = async (value, count) => {
      await page.evaluate(v => { window.ZenzaWatch.config.props['sharedVideoNg.enabled'] = v; }, value);
      await page.waitFor(n => window.ZenzaWatch.debug.dialog._view.videoInfoPanel._relatedVideoList.model.length === n, {label: '関連動画が' + count + '本'}, count);
    };
    await toggle(false, 5);
    assert.equal((await related()).length, 5);
    assert.deepEqual((await search())[0], ['sm31', 'sm32', 'sm33']);
    await toggle(true, 4);
    assert.deepEqual(await related(), ['sm9', 'sm22', 'sm23', 'sm24']);
    assert.deepEqual((await search())[0], ['sm31', 'sm32']);

    // 共有OFF（キーの削除）
    await update(null);
    assert.equal((await related()).length, 5);
    assert.equal((await ended()).length, 5);
    assert.match(adUrls.at(-1), /limit=10/);
    assert.deepEqual((await search())[0], ['sm31', 'sm32', 'sm33']);
    assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), null, 'Zenza側からは書かない');
    assert.deepEqual(page.errors, []);
    console.log('TASK1191_SHARED_NG=PASS');
  } finally { await page.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
