'use strict';
// Task1147: 2026-12 から https://ext.nicovideo.jp/（トップ）が www へ 301 転送されるようになり、
// 動画情報（getthumbinfo）の通信用の窓がつながらず待ち続けていた。窓を /robots.txt に移し、
// つながらない時は nvapi の動画情報から getthumbinfo と同じ形を作る。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {beginSection, createContext, run} = require('../helpers/extractSource');
const ROOT = path.resolve(__dirname, '../..');

const load = ({gateFails = true, nvapi} = {}) => {
  const gates = [], fetches = [];
  const ctx = createContext({
    location: {hostname: 'www.nicovideo.jp'},
    AbortSignal: {timeout: ms => ({timeoutMs: ms})},
    CrossDomainGate: class {
      constructor(options) { this.options = options; gates.push(options); }
      fetch(url, options) { fetches.push({url, options}); return gateFails ? Promise.reject(new Error('Gate initialization timeout')) : Promise.resolve({status: 'ok', v: 'sm9'}); }
    },
    fetch: async (url, init) => {
      fetches.push({url, init});
      return {ok: true, status: 200, json: async () => nvapi};
    }
  });
  ctx.globalThis = ctx;
  run(`${beginSection('packages/lib/src/nico/ThumbInfoLoader.js')}; globalThis.Subject = ThumbInfoLoader;`, ctx);
  return {L: ctx.Subject, gates, fetches};
};

const nvapi = {data: {items: [{watchId: 'sm9', video: {
  id: 'sm9', title: '新・豪血寺一族', registeredAt: '2007-03-06T00:33:00+09:00', duration: 320,
  count: {view: 100, comment: 20, mylist: 3, like: 1}, shortDescription: '説明',
  thumbnail: {url: 'https://nicovideo.cdn.nimg.jp/thumbnails/9/9', middleUrl: 'https://nicovideo.cdn.nimg.jp/thumbnails/9/9.M'},
  isChannelVideo: false, owner: {ownerType: 'user', id: '4', name: '中の人', iconUrl: 'https://example.nimg.jp/u.jpg'}
}}]}};

describe('Task1147 動画情報（getthumbinfo）の窓と代わりの取り方', () => {
  it('窓は転送されない https://ext.nicovideo.jp/robots.txt に開き、getthumbinfo は ext の API を読む', async () => {
    const t = load({gateFails: false});
    await t.L.load('sm9');
    assert.strictEqual(t.gates[0].baseUrl, 'https://ext.nicovideo.jp/robots.txt');
    assert.strictEqual(t.gates[0].origin, 'https://ext.nicovideo.jp/');
    assert.strictEqual(t.fetches[0].url, 'https://ext.nicovideo.jp/api/getthumbinfo/sm9');
    assert.strictEqual(t.fetches[0].options.signal.timeoutMs, 8000, '待ち続けずに8秒で諦める');
  });

  it('窓がつながらない時は nvapi から getthumbinfo と同じ形で返す', async () => {
    const t = load({nvapi});
    const info = await t.L.load('sm9');
    const call = t.fetches.find(f => /nvapi/.test(f.url));
    assert.strictEqual(call.url, 'https://nvapi.nicovideo.jp/v1/videos?watchIds=sm9');
    assert.strictEqual(call.init.credentials, 'include');
    assert.strictEqual(call.init.headers['X-Frontend-Id'], '6');
    assert.strictEqual(info.status, 'ok');
    assert.strictEqual(info._source, 'nvapi');
    assert.strictEqual(info.title, '新・豪血寺一族');
    assert.strictEqual(info.thumbnail, 'https://nicovideo.cdn.nimg.jp/thumbnails/9/9');
    assert.strictEqual(info.duration, 320);
    assert.strictEqual(info.viewCount, 100);
    assert.strictEqual(info.commentCount, 20);
    assert.strictEqual(info.mylistCount, 3);
    assert(/^2007\/03\/0\d \d\d:\d\d:\d\d$/.test(info.postedAt));
    assert.deepStrictEqual(JSON.parse(JSON.stringify(info.owner)), {type: 'user', id: '4', linkId: 'user/4', name: '中の人',
      url: 'https://www.nicovideo.jp/user/4', icon: 'https://example.nimg.jp/u.jpg'});
    assert.deepStrictEqual(Array.from(info.tagList), []);
  });

  it('nvapi も取れない時は今まで通り失敗を返す', async () => {
    const t = load({nvapi: {data: {items: []}}});
    await assert.rejects(t.L.load('sm1'), e => e.status === 'fail');
  });

  it('本体・MylistPocket は ext.nicovideo.jp/robots.txt で動き、転送されるトップでは動かない', () => {
    for (const file of ['src/_template.js', 'src/_pocket.js']) {
      const head = fs.readFileSync(path.join(ROOT, file), 'utf8').split('// ==/UserScript==')[0];
      assert(/@match\s+\*:\/\/ext\.nicovideo\.jp\/robots\.txt\*/.test(head), file);
      assert(!/@match\s+\*:\/\/ext\.nicovideo\.jp\/(#\*)?\s*$/m.test(head), file);
    }
    const pocket = fs.readFileSync(path.join(ROOT, 'src/_pocket.js'), 'utf8');
    assert(pocket.includes("const GATE_URL = 'https://ext.nicovideo.jp/robots.txt';"));
    assert(/baseUrl: GATE_URL/.test(pocket));
  });
});
