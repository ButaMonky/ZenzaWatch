'use strict';
// Task1188: 50件より前のいいね取得。2026-12-22 に実アカウントで確かめた動きを偽のサーバーで再現し、
// どこで止まっても、解除したいいねが失われないことを確かめる。
const assert = require('assert');
const vm = require('vm');
const {extract} = require('../helpers/extractSource');

const SOURCE = 'packages/lib/src/nico/LikeHistoryRecovery.js';
const USER = '100';

function fakeIndexedDB(rows) {
  const later = fn => queueMicrotask(fn);
  const key = value => JSON.stringify(value);
  return {open() {
    const req = {};
    later(() => {
      req.result = {
        createObjectStore() {}, close() {},
        transaction() {
          const tx = {};
          const done = result => { later(() => tx.oncomplete()); return {result}; };
          tx.objectStore = () => ({
            getAll: () => done([...rows.values()].map(v => structuredClone(v))),
            put: v => { rows.set(key([v.userId, v.videoId]), JSON.parse(JSON.stringify(v))); return done(); },
            delete: k => { rows.delete(key(k)); return done(); }
          });
          return tx;
        }
      };
      req.onupgradeneeded && req.onupgradeneeded();
      req.onsuccess();
    });
    return req;
  }};
}

function world(total, {deleted = [], premium = false} = {}) {
  const videos = new Map();
  const likes = []; // 先頭が新しい
  const rows = new Map();
  const log = [];
  for (let i = 0; i < total; i++) {
    const id = 'sm' + (1000 + i);
    videos.set(id, deleted.includes(i) ? 'deleted' : 'public');
    likes.push(id);
  }
  const dates = new Map(likes.map((id, i) => [id, 'date-' + i]));
  const w = {videos, likes, rows, log, account: USER, before: () => {}, locked: false, page2: 0};
  const error = status => Object.assign(new Error('HTTP ' + status), {status});
  const LikeApi = {
    async like(id) {
      log.push(['POST', id]);
      await w.before('POST', id);
      if (videos.get(id) !== 'public') { throw error(403); }
      if (!likes.includes(id)) { likes.unshift(id); }
      return {};
    },
    async unlike(id) {
      log.push(['DELETE', id]);
      const row = rows.get(JSON.stringify([USER, id]));
      assert.strictEqual(row && row.state, 'unliking', 'DELETE より先に作業記録が保存されている');
      await w.before('DELETE', id);
      likes.splice(likes.indexOf(id), 1);
      await w.before('DELETED', id);
      return {};
    }
  };
  const NVApi = {async call(url) {
    const respond = data => ({ok: true, status: 200, json: async () => ({data})});
    if (!url.includes('/likes')) { return respond({user: {id: Number(w.account)}}); }
    const page = Number(/page=(\d+)/.exec(url)[1]);
    if (page > 1) { w.page2++; }
    const size = premium ? 100 : 50;
    const hasNext = likes.length > size * page;
    return respond({summary: {hasNext, canGetNextPage: premium && hasNext},
      items: likes.slice(size * (page - 1), size * page).map(id => ({
        likedAt: dates.get(id), status: videos.get(id), thanksMessage: null, video: {id, title: 'title ' + id}}))});
  }};
  const context = vm.createContext({
    LikeApi, NVApi, indexedDB: fakeIndexedDB(rows), console, Date,
    setTimeout: fn => setImmediate(fn),
    window: {addEventListener() {}, removeEventListener() {}},
    navigator: {locks: {request: async (name, options, fn) => fn(w.locked ? null : {})}}
  });
  vm.runInContext('const LikeHistoryRecovery = ' + extract(SOURCE, 'LikeHistoryRecovery', 'var') +
    ';globalThis.api = LikeHistoryRecovery;', context);
  w.api = context.api;
  w.deletes = () => log.filter(x => x[0] === 'DELETE').length;
  return w;
}

describe('LikeHistoryRecovery (Task1188)', () => {
  it('全部読んで、いいねを元の並びのまま戻す', async () => {
    const w = world(137), original = [...w.likes], saved = new Set();
    const result = await w.api.run({userId: USER, onItems: items => items.forEach(x => saved.add(x.video.id))});
    assert.strictEqual(result.reason, 'complete');
    assert.strictEqual(saved.size, 137);
    assert.strictEqual(result.collected, 137);
    assert.deepStrictEqual(w.likes, original);
    assert.strictEqual(w.rows.size, 0);
    assert(w.deletes() < 137 - 50 + 10, '必要な分だけ解除する');
  });
  it('50件以下なら何も解除しない', async () => {
    const w = world(50);
    assert.strictEqual((await w.api.run({userId: USER})).reason, 'complete');
    assert.strictEqual(w.log.length, 0);
  });
  it('続きのページを読めるプレミアム会員では、何も解除しない', async () => {
    const w = world(250, {premium: true});
    const result = await w.api.run({userId: USER});
    assert.strictEqual(result.collected, 250);
    assert.strictEqual(w.log.length, 0);
  });
  it('削除済みの動画と、一覧では公開でもいいねを断られる動画は解除しない', async () => {
    const w = world(90, {deleted: [3, 20, 61]});
    w.before = (method, id) => {
      if (method === 'POST' && id === 'sm1005') { throw Object.assign(new Error('403'), {status: 403}); }
    };
    const result = await w.api.run({userId: USER});
    assert.strictEqual(result.reason, 'complete');
    assert.strictEqual(w.likes.length, 90);
    for (const id of ['sm1003', 'sm1020', 'sm1061', 'sm1005']) {
      assert(!w.log.some(x => x[0] === 'DELETE' && x[1] === id), id);
    }
  });
  it('解除できない動画だけが50件残ったら、そこで止めて戻す', async () => {
    const w = world(80, {deleted: Array.from({length: 60}, (_, i) => i)});
    const result = await w.api.run({userId: USER});
    assert.strictEqual(result.reason, 'no-more-removable');
    assert.strictEqual(w.likes.length, 80);
  });
  it('上限に達したら戻す', async () => {
    const w = world(200), original = [...w.likes];
    const result = await w.api.run({userId: USER, maxRemove: 25});
    assert.strictEqual(result.reason, 'limit');
    assert.strictEqual(w.deletes(), 25);
    assert.strictEqual(result.collected, 75, '最後に解除した分で見えた動画も読む');
    assert.deepStrictEqual(w.likes, original);
  });
  it('中止しても戻す', async () => {
    const w = world(200), original = [...w.likes], controller = new AbortController();
    const result = await w.api.run({userId: USER, signal: controller.signal,
      onProgress: p => { if (p.removed === 13) { controller.abort(); } }});
    assert.strictEqual(result.reason, 'cancelled');
    assert.deepStrictEqual(w.likes, original);
  });
  it('保存に失敗したら、それ以上解除せずに戻す', async () => {
    const w = world(200), original = [...w.likes];
    let calls = 0;
    const result = await w.api.run({userId: USER, onItems: async () => { if (++calls === 3) { throw new Error('quota'); } }});
    assert.strictEqual(result.reason, 'error');
    assert.strictEqual(result.error.message, 'quota');
    assert.strictEqual(w.deletes(), 20);
    assert.deepStrictEqual(w.likes, original);
  });
  it('解除の応答が届かなくても（解除は成立）、その動画も戻す', async () => {
    const w = world(120), original = [...w.likes];
    w.before = (method, id) => { if (method === 'DELETED' && id === 'sm1007') { throw new Error('timeout'); } };
    const result = await w.api.run({userId: USER});
    assert.strictEqual(result.reason, 'error');
    assert.strictEqual(result.pending, 0);
    assert.deepStrictEqual(w.likes, original);
  });
  it('一時的な通信エラーや混雑は、待ってやり直す', async () => {
    const w = world(120), original = [...w.likes];
    let left = 3;
    w.before = method => {
      if (method === 'POST' && w.deletes() >= 70 && left-- > 0) { throw Object.assign(new Error('503'), {status: 503}); }
    };
    const result = await w.api.run({userId: USER});
    assert.strictEqual(result.pending, 0);
    assert.deepStrictEqual(w.likes, original);
  });
  it('戻す途中で通信できなくなったら残りを覚えておき、restore で全部戻す', async () => {
    const w = world(120), original = [...w.likes];
    let online = true, restored = 0;
    w.before = method => {
      if (method === 'POST' && w.deletes() >= 70 && ++restored > 15) { online = false; }
      if (!online) { throw new Error('offline'); }
    };
    const result = await w.api.run({userId: USER});
    assert.strictEqual(result.reason, 'error');
    assert(result.pending > 0);
    assert.strictEqual((await w.api.status(USER)).pending, result.pending);
    await assert.rejects(w.api.run({userId: USER}), {kind: 'PENDING'});
    w.before = () => {};
    const again = await w.api.restore({userId: USER});
    assert.strictEqual(again.reason, 'restored');
    assert.strictEqual(again.pending, 0);
    assert.deepStrictEqual(w.likes, original);
  });
  it('作業中に非公開になった動画は残りとは別に知らせ、公開に戻れば restore で戻せる', async () => {
    const w = world(120);
    w.before = method => { if (method === 'POST' && w.deletes() >= 70) { w.videos.set('sm1030', 'hidden'); } };
    const result = await w.api.run({userId: USER});
    assert.deepStrictEqual(Array.from(result.failed, x => x.videoId), ['sm1030']);
    assert.strictEqual(result.failed[0].title, 'title sm1030');
    assert.strictEqual(w.likes.length, 119);
    w.before = () => {};
    w.videos.set('sm1030', 'public');
    assert.strictEqual((await w.api.restore({userId: USER})).failed.length, 0);
    assert.strictEqual(w.likes.length, 120);
  });
  it('続けて断られたら、動画の失敗と決めつけずに止まる', async () => {
    const w = world(120);
    w.before = method => { if (method === 'POST' && w.deletes() >= 70) { throw Object.assign(new Error('403'), {status: 403}); } };
    const result = await w.api.run({userId: USER});
    assert.strictEqual(result.failed.length, 0);
    assert.strictEqual(result.pending, w.deletes());
  });
  it('アカウントが変わったら、別のアカウントにはいいねしない', async () => {
    const w = world(120);
    w.before = method => { if (method === 'DELETE' && w.deletes() === 20) { w.account = '999'; } };
    const result = await w.api.run({userId: USER});
    assert.strictEqual(result.error.kind, 'ACCOUNT');
    assert.strictEqual(result.pending, 20);
    assert.strictEqual(w.log.at(-1)[0], 'DELETE');
    await assert.rejects(w.api.restore({userId: USER}), {kind: 'ACCOUNT'});
  });
  it('別のタブで実行中なら始めない', async () => {
    const w = world(120);
    w.locked = true;
    await assert.rejects(w.api.run({userId: USER}), {kind: 'BUSY'});
    assert.strictEqual(w.log.length, 0);
  });
  it('戻せなかった動画の一覧を片付けられる', async () => {
    const w = world(120);
    w.before = method => { if (method === 'POST' && w.deletes() >= 70) { w.videos.set('sm1030', 'deleted'); } };
    await w.api.run({userId: USER});
    await w.api.forgetFailed(USER);
    assert.strictEqual((await w.api.status(USER)).failed.length, 0);
  });
});
