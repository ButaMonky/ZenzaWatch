'use strict';
// Task1141: 別タブとのプレイリスト共有。Task1140: 並びを動かさずに前後の動画を見る（peekNeighbourItem）。
// 2つのタブを同じ vm の中の2つの PlayList で表し、localStorage と storage イベントをまねる。
const assert = require('assert');
const {createPlaylistContext, flush} = require('../helpers/playlistHarness');

function tabs() {
  const h = createPlaylistContext();
  const store = new Map();
  const listeners = [];
  // 本物の storage イベントは「書いたタブ以外」に届く。ここでは書いたタブを覚えて、ほかの PlayList にだけ送る
  let writer = null;
  h.c.localStorage = {
    getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => {
      store.set(k, String(v));
      for (const l of listeners.filter(l => l.owner !== writer)) { l.fn({key: k, newValue: String(v)}); }
    }
  };
  let registering = null;
  h.c.addEventListener = (type, fn) => { if (type === 'storage') { listeners.push({owner: registering, fn}); } };
  h.c.removeEventListener = (type, fn) => {
    const i = listeners.findIndex(l => l.fn === fn);
    if (i >= 0) { listeners.splice(i, 1); }
  };
  const make = ids => {
    const p = h.createPlaylist();
    p.model.setItem(ids.map(id => h.item(id)));
    const share = p.setShareMode.bind(p);
    p.setShareMode = (on, opt) => { registering = p; try { share(on, opt); } finally { registering = null; } };
    const write = p._writeShared.bind(p);
    p._writeShared = force => { writer = p; try { write(force); } finally { writer = null; } };
    return p;
  };
  return {h, store, make, order: p => Array.from(p.model.items, x => x.watchId)};
}

describe('Task1141 別タブとのプレイリスト共有', function() {
  this.timeout(10000);

  it('オンにしたタブの一覧を共有し、あとから開いた（オンの）タブはそれで上書きされる', async () => {
    const t = tabs();
    const a = t.make(['sm1', 'sm2', 'sm3']);
    a.setIndex(1);
    a.setShareMode(true);
    const saved = JSON.parse(t.store.get('ZenzaWatchSharedPlaylist'));
    assert.deepStrictEqual(saved.items.map(i => i.id), ['sm1', 'sm2', 'sm3']);
    assert(saved.items.every(i => !('active' in i) && !('last_activated' in i)), '再生中の印はタブごとなので共有しない');
    const b = t.make(['sm9']);
    b.setShareMode(true, {adoptShared: true});
    assert.deepStrictEqual(t.order(b), ['sm1', 'sm2', 'sm3']);
    assert.strictEqual(b.getIndex(), -1, '再生中の動画はタブごと（b は今の動画を持っていない）');
  });

  it('片方で増やすともう片方にも入り、再生中の位置はタブごとに残る', async () => {
    const t = tabs();
    const a = t.make(['sm1', 'sm2', 'sm3']);
    a.setShareMode(true);
    const b = t.make([]);
    b.setShareMode(true, {adoptShared: true});
    a.setIndex(0);
    b.setIndex(2);
    a.model.appendItem(t.h.item('sm4'));
    a._writeShared();
    assert.deepStrictEqual(t.order(b), ['sm1', 'sm2', 'sm3', 'sm4']);
    assert.strictEqual(b._activeItem.watchId, 'sm3', 'b の再生中は sm3 のまま');
    assert.strictEqual(a._activeItem.watchId, 'sm1');
    // b が同じ内容を書き返しても a は変わらず、行き来が止まる
    const before = t.store.get('ZenzaWatchSharedPlaylist');
    b._writeShared();
    assert.strictEqual(t.store.get('ZenzaWatchSharedPlaylist'), before, '同じ中身は書き直さない');
    await flush();
  });

  it('オフのタブは書かないし、ほかのタブの変更も受け取らない', () => {
    const t = tabs();
    const a = t.make(['sm1']);
    a.setShareMode(true);
    const off = t.make(['sm5', 'sm6']);
    off.model.appendItem(t.h.item('sm7'));
    off._writeShared();
    assert.deepStrictEqual(JSON.parse(t.store.get('ZenzaWatchSharedPlaylist')).items.map(i => i.id), ['sm1']);
    a.model.appendItem(t.h.item('sm2'));
    a._writeShared();
    assert.deepStrictEqual(t.order(off), ['sm5', 'sm6', 'sm7']);
  });

  it('このタブでオフにしたら、それ以降は受け取らない', () => {
    const t = tabs();
    const a = t.make(['sm1']);
    a.setShareMode(true);
    const b = t.make([]);
    b.setShareMode(true, {adoptShared: true});
    b.setShareMode(false);
    a.model.appendItem(t.h.item('sm2'));
    a._writeShared();
    assert.deepStrictEqual(t.order(b), ['sm1']);
  });
});

describe('Task1140 前後の動画を並びを動かさずに見る', () => {
  it('次・前の動画を返し、端では null（ループ中は反対側）。今の位置は変わらない', () => {
    const t = tabs();
    const p = t.make(['sm1', 'sm2', 'sm3']);
    p.setIndex(0);
    assert.strictEqual(p.peekNeighbourItem(1).watchId, 'sm2');
    assert.strictEqual(p.peekNeighbourItem(-1), null);
    assert.strictEqual(p.getIndex(), 0);
    p.setIndex(2);
    assert.strictEqual(p.peekNeighbourItem(1), null);
    p._isLoop = true;
    assert.strictEqual(p.peekNeighbourItem(1).watchId, 'sm1');
    assert.strictEqual(p.peekNeighbourItem(-1).watchId, 'sm2');
    const empty = t.make([]);
    assert.strictEqual(empty.peekNeighbourItem(1), null);
  });
});
