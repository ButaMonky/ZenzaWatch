'use strict';
// Task1192: 動画を開いてから再生が始まるまでの、待ち時間と無駄な読み込みを減らす
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {beginSection, createContext, run} = require('../helpers/extractSource');
const fixture = require('../fixtures/watch-legacy-darasan.sanitized.json');
const id = fixture.data.response.video.id;
const tick = () => new Promise(resolve => setImmediate(resolve));

const watchPage = (extra = {}) => {
  const legacy = fixture.data.response;
  return {data: {response: {$watchV4: {data: {
    ...legacy, lazy: {authKey: 'test'}, client: {...legacy.client, watchId: id, watchTrackId: 'test'},
    tags: legacy.tag, metadata: {jsonLd: {owner: {id: '123', type: 'user', name: 'page owner'}}},
    media: {accessRightKey: 'test', contents: {videos: [{id: 'v'}], audios: [{id: 'a'}]}}, ...extra
  }}}}};
};

function setupLoader() {
  const requests = [], events = [];
  const context = createContext({
    AbortController, CacheStorage: class {setItem() {}}, sessionStorage: {},
    debug: {}, Config: {getValue: () => false}, textUtil: {},
    nicoUtil: {hasLargeThumbnail: () => false},
    emitter: {emitAsync: (...args) => events.push(args)},
    console: {log() {}, info() {}, warn() {}, error() {}, time() {}, timeEnd() {}},
    netUtil: {fetch: (url, options) => new Promise((resolve, reject) => {
      requests.push({url, respond: data => resolve({json: async () => data})});
      options.signal?.addEventListener('abort', () => reject(Error('aborted')), {once: true});
    })}
  });
  run(beginSection('packages/lib/src/nico/VideoInfoLoader.js') + '\nglobalThis.loader = VideoInfoLoader;', context);
  return {loader: context.loader, requests, events};
}

describe('Task1192 再生開始までの待ちを減らす', () => {
  describe('VideoInfoLoader.onPlayable', () => {
    it('補足情報（lazy）の返事を待たずに、再生に必要な情報を渡す', async () => {
      const {loader, requests, events} = setupLoader();
      const early = [];
      let settled = false;
      const load = loader.load(id, {onPlayable: data => early.push(data)}).finally(() => { settled = true; });
      requests[0].respond(watchPage());
      await tick();
      assert.match(requests[1].url, /watch\/lazy\//);
      assert.equal(settled, false);
      assert.equal(early.length, 1);
      assert.equal(early[0].domandInfo.accessRightKey, 'test');
      assert.equal(String(early[0].watchApiData.uploaderInfo.id), '123');
      assert.deepEqual(events, [], '早い段階の情報は、読み込み完了として知らせない');
      requests[1].respond({meta: {status: 200}, data: {owner: {type: 'user', id: 456, nickname: 'lazy owner'}, series: {id: 7}}});
      const result = await load;
      assert.equal(String(result.watchApiData.uploaderInfo.id), '456');
      assert.equal(result.series.id, 7);
      assert.equal(early.length, 1);
      // コメントの取得に使う情報は、補足情報の有無で変わらない（早い方をそのまま使ってよい）
      assert.equal(JSON.stringify(result.msgInfo), JSON.stringify(early[0].msgInfo));
      assert.equal(JSON.stringify(result.domandInfo), JSON.stringify(early[0].domandInfo));
    });

    for (const pageFirst of [true, false]) {
      it('クリック時に始めた読み込みを引き継いだ時も渡す（ページの到着が' + (pageFirst ? '先' : '後') + '）', async () => {
        const {loader, requests} = setupLoader();
        const intent = {}, early = [];
        loader.beginFirstOpenPageRead(id, intent);
        if (pageFirst) { requests[0].respond(watchPage()); await tick(); }
        const load = loader.load(id, {onPlayable: data => early.push(data)}, intent);
        if (!pageFirst) { requests[0].respond(watchPage()); }
        await tick();
        assert.equal(early.length, 1);
        requests[1].respond({meta: {status: 200}, data: {}});
        await load;
        assert.equal(early.length, 1);
        assert.equal(requests.length, 2);
      });
    }

    it('別の動画の読み込みに替わった後と、再生できない動画では渡さない', async () => {
      const {loader, requests} = setupLoader();
      const early = [];
      const onPlayable = data => early.push(data);
      loader.load(id, {onPlayable}).catch(() => {});
      loader.load('sm2', {}).catch(() => {});
      requests[0].respond(watchPage());
      await tick();
      loader.load(id, {onPlayable}).catch(() => {});
      requests.at(-1).respond(watchPage({media: null}));
      await tick();
      assert.equal(early.length, 0);
    });
  });

  describe('自動画質の回線の測定', () => {
    const source = fs.readFileSync('packages/zenza/src/hls/HlsVideoElement.js', 'utf8');
    const body = source.match(/static hasMeasuredBandwidth\(config\) \{([\s\S]*?)\n {12}\}/)[1];
    const measured = new Function('config', body);
    it('測った速度がある時だけ省く。初期値のままなら今まで通り測る', () => {
      for (const v of [undefined, 0, NaN, 5e5, 5e6]) { assert.equal(measured({abrEwmaDefaultEstimate: v}), false, String(v)); }
      assert.equal(measured(undefined), false);
      assert.equal(measured({abrEwmaDefaultEstimate: 12345678}), true);
    });
  });

  describe('先に始めた再生の許可とコメント', () => {
    const setup = ({serverType = 'domand', ng = false, pending = null} = {}) => {
      const log = [];
      const context = createContext({
        AbortController, _: {debounce: f => f, throttle: f => f}, global: {}, NicoVideoPlayerDialog: {}, PlayListSession: undefined,
        VideoInfoLoader: {}, VideoInfoModel: class { constructor(data) { this.data = data; } },
        VideoSessionWorker: {create: async params => {
          log.push(['create', params.prefetch]);
          return {connect: async () => ({url: 'https://example.invalid/a.m3u8'}), close: async () => { log.push(['close']); }};
        }}
      });
      const role = run(beginSection('src/NicoVideoPlayerDialogPrefetch.js') + ';NicoVideoPlayerDialogPrefetch', context);
      let signal;
      const dialog = Object.assign(Object.create(role), {
        _requestId: 'play-1', _prefetchPending: pending, _playerConfig: {props: {commentLanguage: 'ja-jp'}},
        _videoFilter: {isNgVideo: () => ng}, _selectVideoServer: () => ({serverType, videoQuality: 'auto', useHLS: true}),
        threadLoader: {load: (msgInfo, options) => { signal = options.signal; log.push(['comments', msgInfo.language]); return new Promise(() => {}); }}
      });
      return {dialog, log, aborted: () => signal?.aborted};
    };

    it('1つの動画につき1回だけ始め、動画情報がそろった時に引き渡す', async () => {
      const {dialog, log, aborted} = setup();
      const data = {msgInfo: {threadId: 1}};
      dialog._startEarlyPlayback('play-1', data);
      dialog._startEarlyPlayback('play-1', data);
      assert.deepEqual(log, [['create', true], ['comments', 'ja-jp']]);
      const full = {msgInfo: {threadId: 1}};
      const early = dialog._takeEarlyPlayback('play-1', full);
      assert.equal(full.msgInfo, data.msgInfo);
      assert.equal((await early.session).sessionInfo.url, 'https://example.invalid/a.m3u8');
      dialog._startEarlyPlayback('play-1', data);
      dialog._disposeEarlyPlayback();
      await tick();
      assert.equal(log.length, 2, '引き渡した後は、始め直しも片付けもしない');
      assert.equal(aborted(), false);
    });

    it('別の動画を開いた・閉じた時は、コメントを止めて再生の許可を閉じる', async () => {
      const {dialog, log, aborted} = setup();
      dialog._startEarlyPlayback('play-1', {msgInfo: {}});
      dialog._disposeEarlyPlayback();
      await tick();
      assert.equal(aborted(), true);
      assert.deepEqual(log.at(-1), ['close']);
    });

    it('NGの動画・古い読み込み・先読み済みの動画では始めない。旧システムはコメントだけ', () => {
      for (const [options, request] of [[{ng: true}, 'play-1'], [{}, 'play-0'], [{pending: {requestId: 'play-1'}}, 'play-1']]) {
        const {dialog, log} = setup(options);
        dialog._startEarlyPlayback(request, {msgInfo: {}});
        assert.deepEqual(log, []);
      }
      const {dialog, log} = setup({serverType: 'dmc'});
      dialog._startEarlyPlayback('play-1', {msgInfo: {}});
      assert.deepEqual(log, [['comments', 'ja-jp']]);
    });
  });
});
