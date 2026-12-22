'use strict';
// Task1186: マイリストポケットの3件（大百科2648・2652・2654）。
// 1. 検索・タグのリスト表示で、NG の動画の目印（Hide by MylistPocket）が画面いっぱいに広がっていた。
//    リスト表示のカードにも cq-t_inline-size が付くようになり、タイル用の大きさ（横幅の % の余白）が当たっていた。
//    カードの寸法に依存しない形（中身を見えなくして上に重ねる）になっていることを確かめる。
// 2. 動画情報（「？」）にタグが出ないことがあった。窓（getthumbinfo）が 1.5 秒を過ぎると nvapi の情報
//    （タグ無し）が勝ち、それを 1 時間キャッシュしていた。窓が遅れて返したらキャッシュを置き換えること、
//    nvapi の情報は短く持つこと、視聴ページのタグで空のタグ欄を埋められることを確かめる。
// 3. Violentmonkey では本体・ブログパーツが Tampermonkey（@sandbox DOM）と違う場所で動いていた。
//    @inject-into content で同じ動き方にする。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const tick = async () => { for (let i = 0; i < 30; i++) { await Promise.resolve(); } };

const ngCss = () => {
  const s = read('dist/MylistPocket.user.js');
  const start = s.indexOf('const __ng_css__ = `');
  const end = s.indexOf('`;', start);
  assert(start > 0 && end > start, '__ng_css__ が見つからない');
  return s.slice(start, end);
};

describe('Task1186 マイリストポケット：NG の目印・タグ・Violentmonkey', () => {
  describe('NG の目印（大百科2652）', () => {
    it('表示形式のクラスで目印の大きさを決めない（リスト表示で広がらない）', () => {
      const css = ngCss();
      assert(!/cq-t_inline-size\[data-anchor-page/.test(css), 'タイル用の大きさの指定が残っている');
      assert(!/100% \* 5 \/ 16/.test(css), '横幅の % の余白が残っている');
      assert(!/w_thumbnail\\\\\.l/.test(css), 'サムネイルの大きさのクラスに頼っている');
    });

    it('カードの大きさをそのまま残し、中身を見えなくして上に重ねる', () => {
      const css = ngCss();
      const block = css.slice(css.indexOf('body:not(.is-ng-disable) [data-decoration-video-id]:has(.is-ng-rejected) {'));
      assert(block.length > 0 && css.includes('body:not(.is-ng-disable) [data-decoration-video-id]:has(.is-ng-rejected) {'));
      const head = block.slice(0, block.indexOf('body.is-ng-disable'));
      assert(/position:\s*relative/.test(head));
      assert(/> \*\s*\{\s*visibility:\s*hidden;/.test(head), '中身は display:none ではなく visibility:hidden');
      assert(!/display:\s*none/.test(head));
      assert((head.match(/position:\s*absolute/g) || []).length >= 2, '目印と文字はカードの上に重ねる');
      assert(head.includes("content: 'Hide by MylistPocket'"));
    });

    it('NG を一時的に OFF にした時は、カードを隠さず、カードの中のリンクの形も変えない', () => {
      const css = ngCss();
      assert(css.includes('body.is-ng-disable [data-decoration-video-id]:has(.is-ng-rejected) {'));
      assert(css.includes('body.is-ng-disable .is-ng-rejected:not([data-decoration-video-id] *) {'));
      assert(!/body\.is-ng-disable \.is-ng-rejected \{/.test(css));
    });
  });

  describe('動画情報のタグ（大百科2648）', () => {
    // src/_pocket.js の ThumbInfoLoader だけを取り出して、窓と nvapi を差し替えて動かす。
    const loadPocketLoader = () => {
      const src = read('src/_pocket.js');
      const start = src.indexOf('        const ThumbInfoLoader = (() => {');
      const end = src.indexOf('        MylistPocket.debug.ThumbInfoLoader = ThumbInfoLoader;');
      assert(start > 0 && end > start, 'ThumbInfoLoader が見つからない');
      const body = src.slice(start, end);
      const timers = [], calls = [], gatePending = [], stored = new Map(), expires = new Map();
      const nvapiJson = {data: {items: [{video: {
        id: 'sm9', title: 'nvapi', registeredAt: '2007-03-06T00:33:00+09:00', duration: 320,
        count: {view: 1, comment: 2, mylist: 3}, thumbnail: {url: 'https://nicovideo.cdn.nimg.jp/thumbnails/9/9'},
        isChannelVideo: false, owner: {ownerType: 'user', id: '4', name: '中の人'}
      }}]}};
      const ctx = {
        console, Promise, Date, JSON, String, Number, Object, Array, Error, encodeURIComponent,
        location: {hostname: 'www.nicovideo.jp'},
        AbortSignal: {timeout: ms => ({timeoutMs: ms})},
        setTimeout: fn => { timers.push(fn); return timers.length; },
        clearTimeout: id => { timers[id - 1] = null; },
        sessionStorage: {},
        CacheStorage: class {
          setItem(key, data, expire) { stored.set(key, data); expires.set(key, expire); }
          getItem(key) { return stored.get(key); }
        },
        CrossDomainGate: class {
          fetch() { calls.push('gate'); return new Promise((resolve, reject) => gatePending.push({resolve, reject})); }
        },
        Emitter: class {},
        WindowMessageEmitter: {},
        parseThumbInfo: () => null,
        OwnerSupplement: {supplementThumbInfo: async info => info},
        util: {getPageLanguage: () => 'ja'},
        fetch: async () => { calls.push('nvapi'); return {ok: true, status: 200, json: async () => nvapiJson}; }
      };
      vm.createContext(ctx);
      vm.runInContext(`${body}\nthis.Subject = ThumbInfoLoader;`, ctx);
      const runTimers = () => { const list = timers.splice(0); list.forEach(fn => fn && fn()); };
      return {L: ctx.Subject, calls, gatePending, runTimers, stored, expires};
    };
    const gateInfo = {status: 'ok', v: 'sm9', id: 'sm9', title: '窓から',
      tagList: [{text: 'ゲーム', lock: true}, {text: '例のアレ', lock: false}], owner: {type: 'user', id: '4'}};

    it('nvapi が先に勝っても、窓が遅れて返したらタグ付きの情報でキャッシュを置き換える', async () => {
      const t = loadPocketLoader();
      let first = null;
      t.L.load('sm9').then(v => { first = v; });
      await tick();
      t.runTimers();
      await tick();
      assert(first, 'nvapi の情報が返る');
      assert.strictEqual(first._source, 'nvapi');
      assert.strictEqual(first.tagList.length, 0);
      assert.strictEqual(t.expires.get('thumbInfo_sm9'), 2 * 60 * 1000, 'タグの無い情報は短く持つ');
      t.gatePending[0].resolve(gateInfo);
      await tick();
      const cached = t.stored.get('thumbInfo_sm9');
      assert.strictEqual(cached.title, '窓から');
      assert.strictEqual(cached.tagList.length, 2);
      assert.strictEqual(t.expires.get('thumbInfo_sm9'), 60 * 60 * 1000);
      t.calls.length = 0;
      const second = await t.L.load('sm9');
      assert.deepStrictEqual(t.calls, [], '2回目はキャッシュから');
      assert.strictEqual(second.tagList.length, 2);
    });

    it('窓が先に返った時は今までどおり 1 時間持つ', async () => {
      const t = loadPocketLoader();
      const first = t.L.load('sm9');
      await tick();
      t.gatePending[0].resolve(gateInfo);
      const info = await first;
      assert.strictEqual(info.tagList.length, 2);
      assert.strictEqual(t.expires.get('thumbInfo_sm9'), 60 * 60 * 1000);
    });

    it('nvapi の結果を書く前に窓が返っても、窓の情報を上書きしない', async () => {
      const t = loadPocketLoader();
      const first = t.L.load('sm9');
      await tick();
      t.runTimers();
      // nvapi の結果が load に戻る前（同じタイミング）に窓も返す
      t.gatePending[0].resolve(gateInfo);
      await first;
      await tick();
      assert.strictEqual(t.stored.get('thumbInfo_sm9').title, '窓から');
    });

    const loadThumbnail = () => {
      const src = read('packages/zenza/src/pocket/PocketThumbnail.js').split('//===BEGIN===')[1];
      const ctx = {console, URL, Date, Map, WeakMap, Promise, JSON, Array, Object, String,
        ThumbnailSourcePolicy: {select: (thumb, list) => list},
        DOMParser: class {
          parseFromString(html) {
            const m = /<meta name="server-response" content="([^"]*)"/.exec(html);
            const raw = m ? m[1].replace(/&quot;/g, '"') : null;
            return {querySelector: () => (raw ? {getAttribute: () => raw} : null)};
          }
        }};
      vm.createContext(ctx);
      vm.runInContext(`${src.split('//===END===')[0]}\nthis.Subject = PocketThumbnail;`, ctx);
      return ctx.Subject;
    };
    const watchHtml = (id, tags) => {
      const payload = {data: {response: {$watchV4: {data: {
        video: {id, description: '説明', thumbnail: {url: 'https://nicovideo.cdn.nimg.jp/thumbnails/9/9'}},
        tags: {items: tags, hasR18Tag: false}
      }}}}};
      return `<meta name="server-response" content="${JSON.stringify(payload).replace(/"/g, '&quot;')}">`;
    };

    it('視聴ページの $watchV4.data.tags.items からタグ（ロック付き）を読む', async () => {
      const P = loadThumbnail();
      const html = watchHtml('sm47196325', [{name: 'AI淫夢', isLocked: true}, {name: '例のアレ', isLocked: false}, {name: ' '}]);
      const fetcher = async () => ({ok: true, text: async () => html});
      const value = await P.getPresentation('sm47196325', fetcher, 'www.nicovideo.jp');
      assert.deepStrictEqual(JSON.parse(JSON.stringify(value.tags)), [{text: 'AI淫夢', lock: true}, {text: '例のアレ', lock: false}]);
      const again = await P.getPresentation('sm47196325', async () => { throw new Error('cache'); }, 'www.nicovideo.jp');
      assert.strictEqual(again.tags.length, 2, 'キャッシュからもタグが返る');
      again.tags[0].text = '書き換え';
      const third = await P.getPresentation('sm47196325', async () => { throw new Error('cache'); }, 'www.nicovideo.jp');
      assert.strictEqual(third.tags[0].text, 'AI淫夢', 'キャッシュの中身を書き換えられない');
    });

    it('タグの項目が無いページでは tags は null（空のタグ欄はそのまま）', async () => {
      const P = loadThumbnail();
      const value = await P.getPresentation('sm1', async () => ({ok: false}), 'www.nicovideo.jp');
      assert.strictEqual(value.tags, null);
    });

    it('ポップアップは、タグが空の時だけ視聴ページのタグで埋める', () => {
      const pocket = read('src/_pocket.js');
      assert(pocket.includes('if (metadata.tags) {'));
      assert(pocket.includes('vv.updateTags(vi, metadata.tags);'));
      assert(/updateTags\(videoInfo, tags\) \{[\s\S]{0,400}\(videoInfo\.tags && videoInfo\.tags\.length\)/.test(pocket));
    });
  });

  describe('Violentmonkey（大百科2654）', () => {
    const header = rel => { const s = read(rel); return s.slice(0, s.indexOf('// ==/UserScript==')); };
    it('本体とブログパーツは @sandbox DOM と同じ場所（content）で動かす', () => {
      for (const rel of ['dist/ZenzaWatch-dev_BM.user.js', 'dist/ZenzaBlogPartsButton.user.js']) {
        const h = header(rel);
        assert(/^\/\/ @sandbox\s+DOM$/m.test(h), rel);
        assert(/^\/\/ @inject-into\s+content$/m.test(h), rel);
      }
    });
    it('マイリストポケット（@grant none）はページ側のまま', () => {
      const h = header('dist/MylistPocket.user.js');
      assert(/^\/\/ @grant\s+none$/m.test(h));
      assert(!/@inject-into/.test(h));
    });
  });
});
