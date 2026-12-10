'use strict';
// Task1131: NGホワイトユーザー。登録したユーザーのコメントは NG に関係なく表示する。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {beginSection, createContext, run} = require('../helpers/extractSource');
const ROOT = path.resolve(__dirname, '../..');

function context() {
  const logger = {log() {}, time() {}, timeEnd() {}};
  const c = createContext({console: logger, _: {compact: xs => xs.filter(Boolean), debounce: fn => fn},
    Config: {getValue: () => false}, textUtil: {escapeRegs: s => s}});
  run(beginSection('packages/lib/src/Emitter.js'), c);
  run(beginSection('packages/zenza/src/commentLayer/NicoChatFilter.js'), c);
  run(`function chat(no, text, userId, extra = {}) {
    return Object.assign({no, text, userId, fork: 0, threadId: 1, threadLabel: 'default', type: 'naka', score: 0, cmd: ''}, extra);
  }`, c);
  return c;
}

describe('Task1131 NG whitelist users', () => {
  it('shows a whitelisted user even when NG word, NG user and shared NG would hide it', () => {
    const c = context();
    run(`const filter = new NicoChatFilter({wordFilter: '解説', userIdFilter: 'helper', sharedNgLevel: 'MAX',
        userIdWhitelist: 'helper\\n'});
      const helperWord = chat(1, '長い解説です', 'helper');
      const helperScore = chat(2, 'clean', 'helper', {score: -100000});
      const other = chat(3, '解説', 'someone');
      const otherScore = chat(4, 'clean', 'someone', {score: -100000});
      globalThis.out = filter.applyFilter([helperWord, helperScore, other, otherScore]).map(x => x.no);
      globalThis.safe = [filter.isSafe(helperWord), filter.isSafe(other)];
      globalThis.list = filter.userIdWhitelist;`, c);
    assert.deepStrictEqual(Array.from(c.out), [1, 2]);
    assert.deepStrictEqual(Array.from(c.safe), [true, false]);
    assert.deepStrictEqual(Array.from(c.list), ['helper']);
  });

  it('is not removed by "remove all comments of an NG-matched user", and still follows thread and fork switches', () => {
    const c = context();
    run(`const filter = new NicoChatFilter({wordFilter: 'bad', removeNgMatchedUser: true, userIdWhitelist: 'helper',
        fork2: false});
      const a = chat(1, 'bad', 'helper'), b = chat(2, 'clean', 'helper'), hidden = chat(3, 'clean', 'helper', {fork: 2});
      globalThis.out = filter.applyFilter([a, b, hidden]).map(x => x.no);`, c);
    assert.deepStrictEqual(Array.from(c.out), [1, 2]);
  });

  it('adding and removing a user notifies a change once', () => {
    const c = context();
    run(`const filter = new NicoChatFilter({});
      let changes = 0; filter.on('change', () => changes++);
      filter.addUserIdWhitelist(' helper '); filter.addUserIdWhitelist('helper');
      const after = filter.userIdWhitelist.slice();
      filter.removeUserIdWhitelist('helper');
      globalThis.result = {changes, after, now: filter.userIdWhitelist.slice()};`, c);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(c.result)), {changes: 2, after: ['helper'], now: []});
  });

  it('does nothing while the NG filter is off', () => {
    const c = context();
    run(`const filter = new NicoChatFilter({enableFilter: false, userIdWhitelist: 'helper'});
      globalThis.out = filter.applyFilter([chat(1, 'x', 'helper'), chat(2, 'y', 'other')]).map(x => x.no);`, c);
    assert.deepStrictEqual(Array.from(c.out), [1, 2]);
  });

  it('the TypeScript source and the runtime JS carry the same whitelist logic', () => {
    for (const file of ['tools/typescript-stage1/comment-src/NicoChatFilter.ts', 'packages/zenza/src/commentLayer/NicoChatFilter.js']) {
      // Task1183: JS は TS から作るので、改行・空白の違いは気にしない
      const text = fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\s+/g, '');
      for (const needle of ['addUserIdWhitelist', 'removeUserIdWhitelist', 'set userIdWhitelist', '_isWhiteUser',
        '||this._isWhiteUser(chat)', 'if (this._isWhiteUser(chat)) { continue; }']) {
        assert(text.includes(needle.replace(/\s+/g, '')), file + ': ' + needle);
      }
    }
  });
});
