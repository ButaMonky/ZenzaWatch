'use strict';
// Task1194: 検索結果を「ニコニコランキングNG fix」に判定してもらい、NGの動画を後からプレイリストから外す。
// 相手のスクリプトの代わりに、決めた形のイベントをテストが出す。
const assert = require('assert');
const {JSDOM} = require('jsdom');
const {beginSection, createContext, run} = require('../helpers/extractSource');
const {createPlaylistContext} = require('../helpers/playlistHarness');

const KEY = 'nrnShare.ng.v1';

function setup({partner = true, share = null, items = null} = {}) {
  const {window} = new JSDOM('', {url: 'https://www.nicovideo.jp/'});
  if (share) { window.localStorage.setItem(KEY, JSON.stringify({v: 1, updatedAt: Date.now(), videoIds: share})); }
  const timers = new Map();
  let timerId = 0;
  const c = createContext({window, CustomEvent: window.CustomEvent, console: {warn() {}},
    setTimeout: (f, ms) => { timers.set(++timerId, {f, ms}); return timerId; }, clearTimeout: id => timers.delete(id)});
  run(`${beginSection('packages/zenza/src/sharedNg/SharedNgList.js')}; globalThis.SharedNgList = SharedNgList;`, c);
  const h = {window, enabled: true, requests: [], cancels: [], pings: 0, timers};
  const send = (type, data) => window.dispatchEvent(new window.CustomEvent(type, {detail: typeof data === 'string' ? data : JSON.stringify(data)}));
  h.ready = (enabled = true) => send('nrn-judge-ready', {v: 1, enabled});
  h.result = (patch, n = h.requests.length - 1) =>
    send('nrn-judge-result', {v: 1, requestId: h.requests[n].requestId, ng: [], ok: [], unknown: [], done: false, ...patch});
  h.send = send;
  h.expire = () => { for (const [id, {f}] of [...timers]) { timers.delete(id); f(); } };
  window.addEventListener('nrn-judge-ping', () => { h.pings++; if (partner) { h.ready(partner !== 'off'); } });
  window.addEventListener('nrn-judge-request', e => {
    assert.strictEqual(typeof e.detail, 'string');
    h.requests.push(JSON.parse(e.detail));
    h.result({});
  });
  window.addEventListener('nrn-judge-cancel', e => h.cancels.push(JSON.parse(e.detail).requestId));

  const p = createPlaylistContext(), updates = [];
  p.c.global.sharedVideoNg = c.SharedNgList.create({isEnabled: () => h.enabled});
  p.c.VideoListItem.createByMylistItem = item => p.item(item.id, item);
  const list = p.createPlaylist();
  list.on('update', () => updates.push(list.length));
  h.use = ids => {
    const found = ids.map(id => typeof id === 'string' ? {id} : id);
    list._nicoSearchApiLoader = {searchMore: async () => ({status: 'ok', count: found.length, list: found})};
  };
  h.use(items || ['sm1', 'sm2', 'sm3', 'sm4']);
  h.search = (options = {}) => list.loadSearchVideo('荒らし', options, 100);
  h.ids = () => Array.from(list.model.items, i => i.watchId).join();
  h.notices = () => p.commands.filter(a => a[0] === 'notify').map(a => a[1]);
  return Object.assign(h, {p, list, updates});
}

describe('検索結果をその場で判定してもらう（Task1194）', () => {
  it('全部を先に入れ、NGと分かった動画を、届くたびに外す', async () => {
    const h = setup();
    await h.search({searchType: 'tag'});
    assert.strictEqual(h.ids(), 'sm1,sm2,sm3,sm4');
    assert.deepStrictEqual([h.requests.length, h.requests[0].v, h.requests[0].kind, h.requests[0].query], [1, 1, 'tag', '荒らし']);
    assert.deepStrictEqual(h.requests[0].items.map(i => i.id), ['sm1', 'sm2', 'sm3', 'sm4']);
    const updates = h.updates.length;
    h.result({ng: ['sm2'], ok: ['sm1']});
    assert.strictEqual(h.ids(), 'sm1,sm3,sm4');
    assert.strictEqual(h.updates.length, updates + 1, '保存されるように知らせる');
    h.result({ok: ['sm3']});
    assert.strictEqual(h.updates.length, updates + 1, 'NGが無ければ何もしない');
    assert.deepStrictEqual(h.notices(), []);
    h.result({ng: ['sm4'], unknown: ['sm3'], done: true});
    assert.strictEqual(h.ids(), 'sm1,sm3', '判定できなかった動画は残す');
    assert.deepStrictEqual(h.notices(), ['共有NGの動画2件をプレイリストから除きました']);
    h.result({ng: ['sm1'], done: true});
    assert.strictEqual(h.ids(), 'sm1,sm3', '終わった依頼への返答は使わない');
    assert.strictEqual(h.timers.size, 0);
  });

  it('動画の情報を渡し、分からない項目は入れない', async () => {
    const h = setup({items: [
      {id: 'sm1', title: '題名', owner: {id: '12345', type: 'user', name: 'x'}, view_counter: 0, num_res: 5, mylist_counter: 6, like: 7,
        length_seconds: 320, first_retrieve: '2020-01-01T00:00:00+09:00'},
      {id: 'so2', title: 'c', owner: {id: 'ch678', type: 'channel', name: 'x'}, view_counter: undefined}
    ]});
    await h.search();
    const [user, channel] = h.requests[0].items;
    assert.strictEqual(h.requests[0].kind, 'search');
    assert.deepStrictEqual(user, {id: 'sm1', title: '題名', userId: '12345', viewCount: 0, commentCount: 5, mylistCount: 6, likeCount: 7,
      duration: 320, registeredAt: '2019-12-31T15:00:00.000Z'});
    assert.strictEqual(channel.channelId, '678');
    assert(!('userId' in channel) && !('viewCount' in channel) && !('likeCount' in channel));
  });

  it('再生中の動画、自分で開いた動画、前から一覧にあった動画は外さない', async () => {
    const h = setup();
    h.list.model.setItem([h.p.item('sm9'), h.p.item('sm2')]);
    h.list.setIndex(0);
    await h.search({append: true});
    assert.strictEqual(h.ids(), 'sm9,sm2,sm1,sm3,sm4');
    assert.deepStrictEqual(h.requests[0].items.map(i => i.id), ['sm1', 'sm3', 'sm4']);
    h.list.setIndex(3);
    h.result({ng: ['sm9', 'sm2', 'sm3', 'sm1']});
    assert.strictEqual(h.ids(), 'sm9,sm2,sm3,sm4');
    assert.strictEqual(h.list.getIndex(), 2, '再生中の位置を直す');
    assert.strictEqual(h.list.selectNext(), 'sm4');

    const opened = setup();
    await opened.search({watchId: 'sm3'});
    assert.deepStrictEqual(opened.requests[0].items.map(i => i.id), ['sm1', 'sm2', 'sm4']);
  });

  it('検索のやり直しと一覧の入れ替えで、前の判定をやめる', async () => {
    const h = setup();
    await h.search();
    h.use(['sm1', 'sm5']);
    await h.search();
    assert.deepStrictEqual(h.cancels, [h.requests[0].requestId]);
    h.result({ng: ['sm1'], done: true}, 0);
    assert.strictEqual(h.ids(), 'sm1,sm5', '前の依頼の返答は使わない');
    h.list.unserialize({items: [h.p.raw('sm1')], index: 0});
    assert.strictEqual(h.cancels.length, 2);
    h.result({ng: ['sm1'], done: true});
    assert.strictEqual(h.ids(), 'sm1', '復元した一覧はそのまま');
  });

  it('追加の検索では、前の判定も続ける', async () => {
    const h = setup();
    await h.search();
    h.use(['sm5', 'sm6']);
    await h.search({append: true});
    assert.deepStrictEqual(h.cancels, []);
    h.result({ng: ['sm1'], done: true}, 0);
    h.result({ng: ['sm5'], done: true}, 1);
    assert.strictEqual(h.ids(), 'sm2,sm3,sm4,sm6');
  });

  it('相手がいない・相手の設定がオフなら、渡さずに今まで通り動く', async () => {
    for (const partner of [false, 'off']) {
      const h = setup({partner, share: ['sm2']});
      await h.search();
      assert.strictEqual(h.ids(), 'sm1,sm3,sm4');
      assert.deepStrictEqual([h.pings, h.requests.length], [1, 0]);
      h.expire();
      h.ready();
      assert.deepStrictEqual([h.requests.length, h.cancels.length], [0, 0], '3秒を過ぎた依頼は捨てる');
      await h.search();
      assert.strictEqual(h.pings, 2, '次の検索でまた確かめる');
    }
  });

  it('相手が少し遅れて動き出したら、その時に1回だけ渡す', async () => {
    const h = setup({partner: false});
    await h.search();
    h.ready();
    h.ready();
    assert.strictEqual(h.requests.length, 1);
    assert.strictEqual(h.timers.size, 0, '最初の返答が来たら待ち時間を止める');
  });

  it('Zenza側の設定がオフなら頼まず、途中でオフにしたらやめる', async () => {
    const off = setup();
    off.enabled = false;
    await off.search();
    assert.strictEqual(off.pings, 0);
    const h = setup();
    await h.search();
    h.enabled = false;
    h.result({ng: ['sm1']});
    assert.strictEqual(h.ids(), 'sm1,sm2,sm3,sm4');
    assert.strictEqual(h.cancels.length, 1);
  });

  it('壊れた返答は無視する', async () => {
    const h = setup();
    await h.search();
    const requestId = h.requests[0].requestId;
    for (const bad of ['', '{', 'null', '[]', {v: 2, requestId, ng: ['sm1']}, {v: 1, requestId: 'x', ng: ['sm1']},
      {v: 1, requestId, ng: 'sm1'}, {v: 1, requestId, ng: [1, null, {}]}]) { h.send('nrn-judge-result', bad); }
    assert.strictEqual(h.ids(), 'sm1,sm2,sm3,sm4');
    h.result({error: 'disabled', done: true});
    assert.strictEqual(h.ids(), 'sm1,sm2,sm3,sm4');
  });
});
