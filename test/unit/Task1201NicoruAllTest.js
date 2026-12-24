'use strict';
const assert = require('assert');
const {createContext, loadClass} = require('../helpers/extractSource');

for (const file of ['src/CommentPanel.js', 'dist/ZenzaWatch-dev_BM.user.js']) {
  describe('Task1201 コメントを全てニコる ' + file, () => {
    const setup = (count, reply) => {
      const Job = loadClass(file, 'NicoruAllJob', createContext({setTimeout, clearTimeout}));
      const sent = [], waits = [];
      const chats = Array.from({length: count}, (_, i) => ({no: i + 1, fork: 0}));
      const job = new Job({chats, onUpdate() {},
        onDone: chat => { chat.nicotta = true; },
        send: async chat => { sent.push(chat.no); return reply(chat, sent.length, job); }});
      job._wait = async ms => { waits.push(ms); };
      return {Job, job, sent, waits, chats};
    };
    it('投稿者・AI・ニコった済みを除く', () => {
      const {Job} = setup(0);
      const chats = [{no: 1, fork: 0}, {no: 2, fork: 1}, {no: 3, fork: 2}, {no: 4, fork: 3}, {no: 5, fork: 0, nicotta: true}, {no: 0, fork: 0}];
      assert.deepStrictEqual(Array.from(Job.targets(chats), c => c.no), [1, 3]);
    });
    it('1件ずつ間隔を空けて送り、途中でニコったものは飛ばす', async () => {
      const h = setup(4, () => { h.chats[2].nicotta = true; return {}; });
      await h.job.run();
      assert.deepStrictEqual(h.sent, [1, 2, 4]);
      assert.deepStrictEqual(h.waits, [1000, 1000]);
      assert.strictEqual(h.job.done, 3);
    });
    it('回数制限なら休んで間隔を倍にし、同じコメントからやり直す。3回目でやめる', async () => {
      const once = setup(2, (_, n) => { if (n === 1) { throw {statusCode: 429}; } return {}; });
      await once.job.run();
      assert.deepStrictEqual(once.sent, [1, 1, 2]);
      assert.deepStrictEqual(once.waits, [60000, 2000]);
      const always = setup(9, () => { throw {result: {status: 429}}; });
      await always.job.run();
      assert.strictEqual(always.sent.length, 3);
      assert(/回数制限/.test(always.job.error));
    });
    it('断られたらすぐやめる', async () => {
      for (const error of [{statusCode: 401}, {statusCode: 403}, {statusCode: 400, errorCode: 'BOT_USER'}, {result: {errorCode: 'BANNED'}}]) {
        const h = setup(5, () => { throw error; });
        await h.job.run();
        assert.strictEqual(h.sent.length, 1);
        assert(h.job.error);
      }
    });
    it('消えたコメントは飛ばし、失敗が5件続いたらやめる', async () => {
      const some = setup(3, chat => { if (chat.no === 2) { throw {statusCode: 404}; } return {}; });
      await some.job.run();
      assert.deepStrictEqual([some.job.done, some.job.failed, some.job.error], [2, 1, '']);
      const all = setup(9, () => { throw {}; });
      await all.job.run();
      assert.strictEqual(all.sent.length, 5);
    });
    it('鍵の期限切れは1回だけやり直す', async () => {
      const h = setup(1, () => { throw {statusCode: 400, errorCode: 'EXPIRED_TOKEN'}; });
      await h.job.run();
      assert.deepStrictEqual([h.sent.length, h.job.failed], [2, 1]);
    });
    it('止めたら次を送らない', async () => {
      const h = setup(5, (_, n, job) => { if (n === 2) { job.stop(); } return {}; });
      await h.job.run();
      assert.deepStrictEqual([h.sent.length, h.job.done], [2, 2]);
    });
    it('待っている間に止めると、すぐ終わる', async () => {
      const h = setup(2, () => ({}));
      delete h.job._wait;
      const running = h.job.run();
      await new Promise(r => setTimeout(r, 20));
      const from = Date.now();
      h.job.stop();
      await running;
      assert(Date.now() - from < 500);
      assert.strictEqual(h.sent.length, 1);
    });
  });
}
