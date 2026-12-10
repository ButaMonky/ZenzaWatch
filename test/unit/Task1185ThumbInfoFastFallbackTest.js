'use strict';
// Task1185: Firefox では動画情報の窓（ext.nicovideo.jp/robots.txt＝文字だけのページ）でユーザースクリプトが動かず、
// 窓が返事をしないため、毎回 8 秒待ってから nvapi に切り替えていた（説明欄の動画カードが遅い・
// マイリストポケットの動画情報が出ない）。窓が使えるか分からない間は 1.5 秒で nvapi も同時に取り、
// 窓が時間切れになったら以後は最初から nvapi で取ることを確かめる。本体とマイリストポケットの両方。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {beginSection, createContext, run} = require('../helpers/extractSource');
const ROOT = path.resolve(__dirname, '../..');

const nvapi = {data: {items: [{watchId: 'sm9', video: {
  id: 'sm9', title: '新・豪血寺一族', registeredAt: '2007-03-06T00:33:00+09:00', duration: 320,
  count: {view: 100, comment: 20, mylist: 3, like: 1}, thumbnail: {url: 'https://nicovideo.cdn.nimg.jp/thumbnails/9/9'},
  isChannelVideo: false, owner: {ownerType: 'user', id: '4', name: '中の人'}
}}]}};
const tick = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); } };

const loadMain = () => {
  const timers = [], calls = [];
  const gatePending = [];
  const ctx = createContext({
    location: {hostname: 'www.nicovideo.jp'},
    AbortSignal: {timeout: ms => ({timeoutMs: ms})},
    setTimeout: fn => { timers.push(fn); return timers.length; },
    clearTimeout: id => { timers[id - 1] = null; },
    CrossDomainGate: class {
      fetch(url) {
        calls.push('gate');
        return new Promise((resolve, reject) => gatePending.push({resolve, reject}));
      }
    },
    fetch: async url => { calls.push('nvapi'); return {ok: true, status: 200, json: async () => nvapi}; }
  });
  ctx.globalThis = ctx;
  run(`${beginSection('packages/lib/src/nico/ThumbInfoLoader.js')}; globalThis.Subject = ThumbInfoLoader;`, ctx);
  const runTimers = () => { const list = timers.splice(0); list.forEach(fn => fn && fn()); };
  return {L: ctx.Subject, calls, gatePending, runTimers};
};

describe('Task1185 動画情報の窓が返事をしない時（Firefox）にすぐ nvapi へ切り替える', () => {
  it('窓が返事をしない間は 1.5 秒で nvapi も取り、先に取れた nvapi の結果を返す', async () => {
    const t = loadMain();
    let info = null;
    t.L.load('sm9').then(v => { info = v; });
    await tick();
    assert.deepStrictEqual(t.calls, ['gate'], 'はじめは窓だけ');
    assert.strictEqual(info, null);
    t.runTimers();
    await tick();
    assert.deepStrictEqual(t.calls, ['gate', 'nvapi']);
    assert.strictEqual(info && info._source, 'nvapi');
    assert.strictEqual(t.L.gateState, 'unknown', '窓はまだ時間切れになっていない');
  });

  it('窓が時間切れになったら、以後は窓を待たずに最初から nvapi で取る', async () => {
    const t = loadMain();
    const first = t.L.load('sm9');
    await tick();
    t.gatePending[0].reject(new Error('timeout'));
    await first;
    assert.strictEqual(t.L.gateState, 'broken');
    t.calls.length = 0;
    const info = await t.L.load('sm9');
    assert.deepStrictEqual(t.calls, ['nvapi'], '窓は使わない');
    assert.strictEqual(info._source, 'nvapi');
  });

  it('窓が返事をしたら、以後は今までどおり窓から取る（nvapi を同時に取らない）', async () => {
    const t = loadMain();
    const first = t.L.load('sm9');
    await tick();
    t.gatePending[0].resolve({status: 'ok', v: 'sm9', title: '窓から'});
    const info = await first;
    assert.strictEqual(info.title, '窓から');
    assert.strictEqual(t.L.gateState, 'ok');
    t.calls.length = 0;
    const second = t.L.load('sm9');
    await tick();
    t.runTimers();
    await tick();
    assert.deepStrictEqual(t.calls, ['gate'], '窓が使える時は nvapi を取らない');
    t.gatePending[1].resolve({status: 'ok', v: 'sm9', title: '窓から'});
    await second;
  });

  it('マイリストポケットも同じ直し方になっている', () => {
    const pocket = fs.readFileSync(path.join(ROOT, 'src/_pocket.js'), 'utf8');
    for (const needle of ['FAST_FALLBACK_MS = 1500', "gateState = 'broken'", 'fetchThumbInfo(watchId, options)']) {
      assert(pocket.includes(needle), needle);
    }
  });
});
