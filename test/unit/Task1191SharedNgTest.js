'use strict';
// Task1191: 「ニコニコランキングNG fix」と共有する NG 動画の一覧（nrnShare.ng.v1）の受け取り。
// 相手のスクリプト・実際のニコニコ動画での確認ではない。
const assert = require('assert');
const {JSDOM} = require('jsdom');
const {beginSection, createContext, loadClass, run} = require('../helpers/extractSource');
const {createPlaylistContext} = require('../helpers/playlistHarness');
const {createDialogHarness} = require('../helpers/dialogHarness');

const KEY = 'nrnShare.ng.v1';
const DAY = 24 * 60 * 60 * 1000;
const NOW = 1797960000000;

function shared(initial) {
  const {window} = new JSDOM('', {url: 'https://www.nicovideo.jp/'});
  const c = createContext({window, CustomEvent: window.CustomEvent, console: {warn() {}}});
  run(`${beginSection('packages/zenza/src/sharedNg/SharedNgList.js')}; globalThis.SharedNgList = SharedNgList;`, c);
  const h = {window, enabled: true, now: NOW, changes: 0, writes: 0};
  h.put = (data) => {
    window.localStorage.setItem(KEY, typeof data === 'string' ? data : JSON.stringify({v: 1, updatedAt: NOW, ...data}));
  };
  h.sameTab = (data) => { h.put(data); window.dispatchEvent(new window.CustomEvent('nrn-share-ng-updated')); };
  h.otherTab = (key) => window.dispatchEvent(new window.StorageEvent('storage', {key}));
  if (initial !== undefined) { h.put(initial); }
  h.reader = c.SharedNgList.create({isEnabled: () => h.enabled, now: () => h.now});
  h.reader.onChange(() => h.changes++);
  return h;
}

describe('共有NGの一覧を読む（Task1191）', () => {
  it('動画IDだけで判定し、投稿者・チャンネルの一覧は使わない', () => {
    const {reader} = shared({videoIds: ['sm9', 'so123'], userIds: ['12345'], channelIds: ['678'], allowVideoIds: []});
    assert.strictEqual(reader.isNg('so123'), true);
    assert.strictEqual(reader.isNg('1500000000', 'so123'), true, '別の表記のどれかが当てはまる');
    assert.strictEqual(reader.isNg('sm1'), false);
    assert.strictEqual(reader.isNg('12345'), false);
    assert.strictEqual(reader.isNg('ch678', '678'), false);
    assert.strictEqual(reader.isNg(undefined, null, ''), false);
    assert.strictEqual(shared({userIds: ['12345'], channelIds: ['678']}).reader.isActive, false, '動画が無ければ何もしない');
  });

  it('壊れたデータ、違う版、日時の無いデータは使わず、知らない項目は無視する', () => {
    for (const bad of ['', '{', 'null', '[]', '"x"', '{"v":2,"updatedAt":1797960000000,"videoIds":["sm9"]}',
      '{"v":"1","updatedAt":1797960000000,"videoIds":["sm9"]}', '{"v":1,"videoIds":["sm9"]}', '{"v":1,"updatedAt":"x","videoIds":["sm9"]}']) {
      assert.strictEqual(shared(bad).reader.isNg('sm9'), false, bad);
    }
    const {reader} = shared({videoIds: ['sm9', 5, null, {}, '<b>'], userIds: 'x', allowVideoIds: null, future: {a: 1}});
    assert.strictEqual(reader.isNg('sm9'), true);
    assert.strictEqual(reader.isNg('<b>'), false);
  });

  it('30日以上更新されていない一覧は使わない（開いたままのタブでも）', () => {
    const h = shared({videoIds: ['sm9'], updatedAt: NOW - 30 * DAY + 1000});
    assert.strictEqual(h.reader.isNg('sm9'), true);
    h.now += 1000;
    assert.strictEqual(h.reader.isNg('sm9'), false);
  });

  it('同じタブ・別のタブの更新と、共有OFF（キーの削除）を反映する', () => {
    const h = shared();
    assert.strictEqual(h.reader.isNg('sm9'), false);
    h.sameTab({videoIds: ['sm9']});
    assert.strictEqual(h.reader.isNg('sm9'), true);
    h.put({videoIds: ['sm10']});
    h.otherTab('ZenzaWatch_volume');
    assert.strictEqual(h.reader.isNg('sm9'), true, '関係の無いキーでは読み直さない');
    h.otherTab(KEY);
    assert.strictEqual(h.reader.isNg('sm10'), true);
    assert.strictEqual(h.reader.isNg('sm9'), false);
    h.otherTab(KEY);
    assert.strictEqual(h.changes, 2, '中身が同じなら知らせない');
    h.window.localStorage.removeItem(KEY);
    h.otherTab(KEY);
    assert.strictEqual(h.reader.isNg('sm10'), false);
    h.sameTab({videoIds: ['sm9']});
    h.window.localStorage.clear();
    h.otherTab(null);
    assert.strictEqual(h.reader.isNg('sm9'), false);
  });

  it('Zenza側の設定をオフにすると使わない', () => {
    const h = shared({videoIds: ['sm9']});
    h.enabled = false;
    assert.strictEqual(h.reader.isNg('sm9'), false);
  });
});

describe('プレイリストへの読み込みの共有NG（Task1191）', () => {
  const content = (id, owner) => ({content: {id, owner: {type: 'user', id: owner, name: 'x'}}});
  const four = [content('sm1', '1'), content('sm2', '1'), content('sm3', '7'), content('sm4', '7')];
  const setup = (enabled = true) => {
    const h = shared({videoIds: ['sm2', 'sm3'], userIds: ['7'], channelIds: ['7']}), p = createPlaylistContext();
    h.enabled = enabled;
    p.c.global.sharedVideoNg = h.reader;
    p.c.VideoListItem.createByMylistItem = item => p.item(item.content.id, {owner: item.content.owner});
    const list = p.createPlaylist();
    list.view = {scrollToItem() {}, scrollTop() {}, hasFocus: false};
    const use = items => {
      list._nicoSearchApiLoader = {searchMore: async () => ({status: 'ok', count: items.length, list: items})};
      list._playlistApiLoader = {load: async () => items};
    };
    use(four);
    return {h, p, list, use, ids: () => Array.from(list.model.items, i => i.watchId).join()};
  };
  for (const [name, load] of [['検索', (list, o) => list.loadSearchVideo('x', o, 100)], ['マイリストなど', (list, o) => list.load({type: 'mylist', id: 1}, o)]]) {
    it(name + '：共有NGの動画を入れず、件数を知らせる', async () => {
      const {list, ids} = setup(), r = await load(list, {});
      assert.strictEqual(ids(), 'sm1,sm4');
      assert.match(r.message, /共有NGの動画2件は除きました/);
    });
    it(name + '：自分で開いている動画は、NGでも外さない', async () => {
      const byOption = setup();
      await load(byOption.list, {watchId: 'sm3'});
      assert.strictEqual(byOption.ids(), 'sm1,sm3,sm4');
      const byActive = setup();
      byActive.list.insertCurrentVideo(byActive.p.videoInfo('sm2'));
      byActive.list.setIndex(0);
      await load(byActive.list, {});
      assert.strictEqual(byActive.ids(), 'sm1,sm2,sm4');
    });
    it(name + '：全部NGなら今の一覧を残し、オフなら全部読み込む', async () => {
      const all = setup();
      all.use(four.slice(1, 3));
      all.list.model.setItem([all.p.item('sm9')]);
      const r = await load(all.list, {});
      assert.strictEqual(r.status, 'ok');
      assert.match(r.message, /追加できる動画がありませんでした（共有NGの動画2件は除きました）/);
      assert.strictEqual(all.ids(), 'sm9');
      const off = setup(false), m = await load(off.list, {});
      assert.strictEqual(off.ids(), 'sm1,sm2,sm3,sm4');
      assert.doesNotMatch(m.message, /共有NG/);
    });
  }
  it('投稿者の動画一覧から入れる時だけは、NGの動画も入れる', async () => {
    const {list, ids} = setup();
    list._playlistApiLoader.loadUserShorts = async () => [];
    const r = await list.load({type: 'user-uploaded', id: 7}, {});
    assert.strictEqual(ids().split(',').sort().join(), 'sm1,sm2,sm3,sm4');
    assert.doesNotMatch(r.message, /共有NG/);
    list.sortBy('watchId');
    list.reverse();
    list.shuffle();
    assert.strictEqual(list.length, 4, '並べ替えで消えない');
  });
  it('連続再生中の追加（insert・append）とシリーズでも入れない', async () => {
    for (const [type, how] of [['mylist', 'insert'], ['mylist', 'append'], ['series', 'insert']]) {
      const {p, list, ids} = setup();
      list.model.setItem([p.item('sm9')]);
      list.setIndex(0);
      await list.load({type, id: 1}, {[how]: true, watchId: 'sm9'});
      assert.strictEqual(ids(), 'sm9,sm1,sm4', type + how);
    }
  });
  it('1件ずつの追加・次に再生でも入れず、理由を知らせる', async () => {
    const {c, list, ids, p} = (h => ({...h, c: h.p.c}))(setup());
    list._thumbInfoLoader = {load: async id => ({id, title: 't' + id, owner: {type: 'user', id: '7', name: 'x'}})};
    c.VideoListItem.createByThumbInfo = info => p.item(info.id, {title: info.title, owner: info.owner});
    for (const id of ['sm3', 'sm2', 'sm31']) { await list.append(id); }
    for (const id of ['sm3', 'sm2', 'sm32']) { await list.insert(id); }
    assert.strictEqual(ids().split(',').sort().join(), 'sm31,sm32');
    assert.strictEqual(p.commands.filter(a => a[0] === 'notify' && /共有NGの動画なので/.test(a[1])).length, 4);
  });
  it('IDだけの追加（親子作品・大百科）でも入れず、件数を返す', async () => {
    const {list, ids} = setup(), report = {};
    const added = await list.appendWatchIds(['sm2', 'sm30', 'sm3', 'sm31'], {deferDetails: true, report});
    assert.strictEqual(ids(), 'sm30,sm31');
    assert.deepStrictEqual([added, report.sharedNg, report.accepted], [2, 2, 2]);
  });
  it('自分で開いた動画と、保存した一覧の復元はそのまま入れる', () => {
    const {list, ids, p} = setup();
    list.insertCurrentVideo(p.videoInfo('sm2', {owner: {id: 7, type: 'user', name: 'x'}}));
    assert.strictEqual(ids(), 'sm2');
    const saved = {items: ['sm1', 'sm2'].map(id => p.raw(id)), index: 0};
    list.unserialize(saved);
    assert.strictEqual(ids(), 'sm1,sm2');
    list.unserialize(saved, saved.items.map(raw => new p.VideoListItem(raw)));
    assert.strictEqual(ids(), 'sm1,sm2');
    list.model.appendItem(p.item('sm2'));
    assert.strictEqual(list.length, 2);
  });
  it('入っている動画は、後からNGになっても再生の順番に影響しない', () => {
    const {h, p, list} = setup();
    list.model.setItem(['sm1', 'sm5', 'sm6'].map(id => p.item(id)));
    list.setIndex(0);
    h.sameTab({videoIds: ['sm5']});
    assert.strictEqual(list.selectNext(), 'sm5');
    assert.strictEqual(list.length, 3);
  });
});

describe('動画の最後の一覧の共有NG（Task1191）', () => {
  it('除いた後に10件まで並べ、使っていない時の一覧は今まで通り', () => {
    const {Dialog, dialog} = createDialogHarness(), D = Dialog || dialog.constructor;
    const body = {data: {nicoads: Array.from({length: 15}, (_, i) => ({contentId: 'sm' + (i + 1), contentType: 'video'}))}};
    const ids = list => Array.from(list, i => i.id);
    assert.deepStrictEqual(ids(D.nicoadEndItems(body)), body.data.nicoads.slice(0, 10).map(a => a.contentId));
    assert.deepStrictEqual(ids(D.nicoadEndItems(body, ad => ['sm2', 'sm3'].includes(ad.contentId))),
      ['sm1', 'sm4', 'sm5', 'sm6', 'sm7', 'sm8', 'sm9', 'sm10', 'sm11', 'sm12']);
  });
});

describe('関連動画の共有NG（Task1191）', () => {
  it('動画IDで隠し、再生中の動画は残し、一覧が変わったら通信せずに当て直す', async () => {
    const h = shared({videoIds: ['sm1', 'sm2', 'sm3'], userIds: ['8']});
    const content = (id, owner) => ({id, contentType: 'video', content: {title: id, owner}});
    let loads = 0;
    const c = createContext({
      VideoList: class {},
      VideoListItem: class {
        constructor(data) { this.data = data; }
        static createByVideoInfoModel(info) { return {serialize: () => ({id: info.watchId})}; }
      },
      RecommendAPILoader: {load: async () => { loads++; return {items: [content('sm2'), content('sm3', {type: 'user', id: '7'}),
        content('sm4', {type: 'user', id: '8', name: null}), content('sm5', {type: 'user', id: '7'})]}; }}
    });
    const List = loadClass('packages/zenza/src/Playlist/RelatedVideoList.js', 'RelatedVideoList', c);
    const list = new List();
    let items = [];
    list.view = {scrollTop() {}};
    list.model = {setItem(v) { items = v; }};
    const ids = () => items.map(item => item.data.id).join();
    list.setSharedNg(h.reader);
    await list.fetchRecommend('sm1', 'sm1', {watchId: 'sm1'});
    assert.strictEqual(ids(), 'sm1,sm4,sm5');
    h.sameTab({videoIds: ['sm4']});
    assert.strictEqual(ids(), 'sm1,sm2,sm3,sm5');
    h.enabled = false;
    h.reader.notify();
    assert.strictEqual(ids(), 'sm1,sm2,sm3,sm4,sm5');
    assert.strictEqual(loads, 1);
  });
});

describe('再生中の共有NG（Task1191）', () => {
  it('開いた動画は、共有NGでも止めない', async () => {
    const h = createDialogHarness();
    h.context.global.sharedVideoNg = shared({videoIds: ['smNext']}).reader;
    void h.dialog.open('smNext', {});
    await h.flush();
    h.cacheGet.calls[0].resolve(null);
    h.loader.calls[0].resolve({...h.videoData('smNext'), owner: {id: 7, type: 'user'}});
    await h.flush();
    assert(h.log.includes('loadComment:smNext'));
    assert.strictEqual(h.state.errorMessage, '');
  });
});
