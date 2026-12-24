'use strict';
// Task1200: 記憶した動画からの視聴済み、いいね順、@ジャンプの入る位置。実際の保存先と画面は test/browser/task1200-playlist-watched.cjs。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {stripTypeScriptTypes} = require('module');
const {createPlaylistContext, flush} = require('../helpers/playlistHarness');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const ids = p => Array.from(p.model.items, item => item.watchId);
const setup = (list, active) => {
  const h = createPlaylistContext(), p = h.createPlaylist();
  p.model.setItem(list.map(x => h.item(...[].concat(x))));
  p.setIndex(list.findIndex(x => [].concat(x)[0] === active), true);
  const pending = new Map();
  p._thumbInfoLoader = {load: id => new Promise(resolve => {
    pending.set(id, () => resolve({id, title: id, duration: 1, commentCount: 1, mylistCount: 1, viewCount: 1, thumbnail: '', postedAt: '2020/01/01 00:00:00', tagList: []}));
  })};
  return {h, p, arrive: async id => { pending.get(id)(); await flush(); }};
};

describe('Task1200 @ジャンプは今の動画の次に入る', () => {
  const yes = () => true;
  it('今の動画が一覧に入った後で情報が届いても、今の動画の前に入らない', async () => {
    const {h, p, arrive} = setup(['sm1', 'sm2'], 'sm1');
    p.insertJumpTarget('sm9', ['sm5'], yes);
    p.insertCurrentVideo(h.videoInfo('sm5'));
    await arrive('sm9');
    assert.deepStrictEqual(ids(p), ['sm1', 'sm5', 'sm9', 'sm2']);
    assert.strictEqual(p.peekNextId(), 'sm9');
  });
  it('情報が先に届いても、今の動画の次になる', async () => {
    const {h, p, arrive} = setup(['sm1', 'sm2'], 'sm1');
    p.insertJumpTarget('sm9', ['sm5'], yes);
    await arrive('sm9');
    p.insertCurrentVideo(h.videoInfo('sm5'));
    assert.deepStrictEqual(ids(p), ['sm1', 'sm5', 'sm9', 'sm2']);
  });
  it('今の動画が一覧の離れた所にある時も、その次に入る', async () => {
    const {p, arrive} = setup(['sm1', 'sm2', 'sm5', 'sm3'], 'sm1');
    p.insertJumpTarget('sm9', ['sm5'], yes);
    await arrive('sm9');
    assert.deepStrictEqual(ids(p), ['sm1', 'sm2', 'sm5', 'sm9', 'sm3']);
  });
  it('空の一覧でも、今の動画の次になる', async () => {
    const {h, p, arrive} = setup([], '');
    p.insertJumpTarget('sm9', ['sm5'], yes);
    await arrive('sm9');
    p.insertCurrentVideo(h.videoInfo('sm5'));
    assert.deepStrictEqual(ids(p), ['sm5', 'sm9']);
  });
  it('後ろの方にある動画は次へ移し、前にある動画と直後の動画は動かさない', () => {
    const {p} = setup(['sm1', 'sm2', 'sm3', 'sm4'], 'sm2');
    assert.strictEqual(p.insertJumpTarget('sm4', ['sm2'], yes), true);
    assert.deepStrictEqual(ids(p), ['sm1', 'sm2', 'sm4', 'sm3']);
    assert.strictEqual(p.getIndex(), 1);
    for (const id of ['sm1', 'sm4']) { assert.strictEqual(p.insertJumpTarget(id, ['sm2'], yes), false); }
    assert.deepStrictEqual(ids(p), ['sm1', 'sm2', 'sm4', 'sm3']);
  });
  it('一覧に入る前に別の動画へ移っていたら、入れない', async () => {
    const {h, p, arrive} = setup(['sm1', 'sm2'], 'sm1');
    let current = true;
    p.insertJumpTarget('sm9', ['sm5'], () => current);
    current = false;
    p.insertCurrentVideo(h.videoInfo('sm6'));
    await arrive('sm9');
    assert.deepStrictEqual(ids(p), ['sm1', 'sm6', 'sm2']);
  });
});

describe('Task1200 記憶した動画からの視聴済み', () => {
  const fake = (...list) => {
    const set = new Set(list), t = {isReady: true, isKnown: true, has: id => set.has(id), ready: async () => { t.isReady = true; },
      subscribe: f => { t.tell = f; return () => {}; },
      change: id => { if (!set.delete(id)) { set.add(id); } t.tell(new Set([id])); }};
    return t;
  };
  it('記憶にある動画は視聴済みになり、消せる。再生中の動画は残す', () => {
    const {h, p} = setup(['sm1', 'sm2', 'sm3', ['sm4', {played: true}], ['so5', {uniq_id: '123'}]], 'sm1');
    p.connectWatched(fake('sm1', 'sm3', '123'));
    assert.deepStrictEqual(Array.from(p.model.items, x => x.isPlayed), [true, false, true, true, true]);
    p.removePlayedItem();
    assert.deepStrictEqual(ids(p), ['sm1', 'sm2']);
    assert(h.commands.some(c => c[1] === 'notify' && /3本消しました/.test(c[2])) || h.commands.some(c => c.some(x => /3本消しました/.test(x))));
  });
  it('記憶から付けた印は保存せず、記憶が変わればその動画だけを描き直す', () => {
    const {p} = setup(['sm1', 'sm2'], 'sm1'), watched = fake('sm2');
    p.connectWatched(watched);
    const [a, b] = p.model.items, before = [a.timestamp, b.timestamp];
    assert.strictEqual(b.serialize().played, false);
    b.updateTimestamp = () => { b.state.timestamp = -1; };
    a.updateTimestamp = () => { throw new Error('印の変わらない動画は描き直さない'); };
    watched.change('sm2');
    assert.strictEqual(b.isPlayed, false);
    assert.strictEqual(b.timestamp, -1);
    assert.strictEqual(a.timestamp, before[0]);
  });
  it('未視聴の動画を消すと、視聴済みと再生中だけが残る。記憶を読めない時は消さない', () => {
    const {h, p} = setup(['sm1', 'sm2', 'sm3', ['sm4', {played: true}]], 'sm1'), watched = fake('sm3');
    p.connectWatched(watched);
    watched.isKnown = false;
    p._onCommand('removeUnplayedItem');
    assert.deepStrictEqual(ids(p), ['sm1', 'sm2', 'sm3', 'sm4']);
    assert(h.commands.some(c => c.includes('alert')));
    watched.isKnown = true;
    p._onCommand('removeUnplayedItem');
    assert.deepStrictEqual(ids(p), ['sm1', 'sm3', 'sm4']);
  });
  it('記憶を読み終える前に消すと、読み終えてから消す', async () => {
    const {p} = setup(['sm1', 'sm2', 'sm3'], 'sm1'), watched = fake('sm3');
    watched.isReady = false;
    p.connectWatched(watched);
    p.removePlayedItem();
    await flush();
    assert.deepStrictEqual(ids(p), ['sm1', 'sm2']);
  });
});

describe('Task1200 いいね順', () => {
  const lookup = (h, likes, gate) => {
    const asked = [];
    h.c.NicoSearchApiV2Loader = {lookupVideoInfo: async (list, onRows) => {
      asked.push(...list);
      await gate;
      onRows(list.filter(id => id in likes).map(id => ({id, like: likes[id]})));
    }};
    return asked;
  };
  it('数の無い動画だけを調べて多い順に並べ、分からない動画は最後に置く', async () => {
    const {h, p} = setup(['sm1', ['sm2', {like: 5}], 'sm3', ['sm4', {like: 0}]], 'sm3');
    const asked = lookup(h, {sm3: 50});
    p._onCommand('sortBy', 'like:desc');
    await flush();
    assert.deepStrictEqual(asked, ['sm1', 'sm3']);
    assert.deepStrictEqual(ids(p), ['sm3', 'sm2', 'sm4', 'sm1']);
    assert.strictEqual(p.getIndex(), 0, '再生中の動画の位置も直す');
    assert.strictEqual(p.model.items[0].serialize().like, 50, '取った数は保存する');
  });
  it('待つ間に別の並べ替えをしたら、後から並べ直さない', async () => {
    const {h, p} = setup(['sm1', 'sm2'], 'sm1');
    let open;
    lookup(h, {sm1: 9, sm2: 1}, new Promise(resolve => { open = resolve; }));
    h.c.setTimeout = () => 0;
    p.sortBy('like', true);
    p.reverse();
    open();
    await flush();
    assert.deepStrictEqual(ids(p), ['sm2', 'sm1']);
  });
});

describe('Task1200 見た動画のIDの読み込み', () => {
  const load = (name, extra) => {
    const source = fs.readFileSync(path.resolve(__dirname, `../../tools/typescript-stage1/nico-src/${name}.ts`), 'utf8');
    const context = vm.createContext({console, setTimeout, clearTimeout, ...extra});
    vm.runInContext(stripTypeScriptTypes(source).replace(/^import .*$/gm, '').replace(/export\s*\{[^}]+\};?/g, '') + `\nglobalThis.result=${name};`, context);
    return context.result;
  };
  it('使うまで読まず、通信もせず、再生した1本は読み直さずに足す。消した時は読み直す', async () => {
    let stored = ['sm1'], reads = 0, calls = 0;
    const repository = {getMeta: async key => ({key, userId: '7'}), patchMeta: async () => {}, recordLocal: async () => {}, forget: async () => {},
      videoIdsOf: async (userId, kinds) => { reads++; assert.deepStrictEqual([userId, ...kinds], ['7', 'history', 'like', 'nicoru']); return new Set(stored); }};
    const service = load('RecordsSync').create({repository, likeApi: {}, mylistApi: {}, getValue: () => true,
      call: async () => { calls++; return {ok: true, status: 200, json: async () => ({data: {user: {id: 7}}})}; }});
    const {watched} = service, changes = [];
    await wait(5);
    assert.strictEqual(reads, 0);
    watched.subscribe(diff => changes.push([...diff]));
    await watched.ready();
    assert.deepStrictEqual([watched.has('sm1'), reads, calls, watched.isKnown], [true, 1, 0, true]);
    await service.recordAdded('history', {videoId: 'sm2'});
    await service.recordAdded('watchLater', {videoId: 'sm3'});
    assert.deepStrictEqual([watched.has('sm2'), watched.has('sm3'), reads], [true, false, 1]);
    stored = ['sm2'];
    await service.forget('history', 'sm1');
    await wait(350);
    assert.deepStrictEqual([watched.has('sm1'), reads], [false, 2]);
    assert.deepStrictEqual(changes, [['sm1'], ['sm2'], ['sm1']]);
  });
});
