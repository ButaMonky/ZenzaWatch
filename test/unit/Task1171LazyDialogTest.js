'use strict';
// Task1171: 視聴ページ以外では、プレイヤー本体を初めて使う時まで作らない入れ物（createLazyDialog）。
const assert = require('assert');
const {extract, createContext, run} = require('../helpers/extractSource');

function harness() {
  const created = [];
  const playerConfig = {name: 'playerConfig'};
  const context = createContext({
    Config: {}, ZenzaWatch: {state: {}},
    PlayerConfig: {getInstance: () => playerConfig},
    PlayerState: {getInstance: () => ({name: 'state'})}
  });
  run('const preparePlayerState = ' + extract('src/initializer.js', 'preparePlayerState', 'var') + ';', context);
  const createLazyDialog = run('(' + extract('src/initializer.js', 'createLazyDialog', 'var') + ')', context);
  const makeReal = () => {
    const listeners = [];
    const real = {
      listeners, isOpen: true, value: 7,
      on(name, fn) { listeners.push([name, fn]); return real; },
      open(id) { return 'open:' + id + ':' + (this === real); }
    };
    created.push(real);
    return real;
  };
  return {created, playerConfig, context, dialog: createLazyDialog(makeReal)};
}

describe('Task1171 createLazyDialog（プレイヤーを後から作る入れ物）', () => {
  it('起動の間に触られる on・isOpen・_playerConfig だけでは本物を作らない', () => {
    const h = harness();
    const fn = () => {};
    assert.strictEqual(h.dialog.on('open', fn), h.dialog);
    h.dialog.once('close', fn);
    assert.strictEqual(h.dialog.isOpen, false);
    assert.strictEqual(h.dialog.isLastOpenedPlayer, false);
    assert.strictEqual(h.dialog._playerConfig, h.playerConfig);
    assert.strictEqual(h.dialog.then, undefined, 'await されても本物を作らない');
    assert.strictEqual(h.created.length, 0);
    assert.deepStrictEqual(h.context.ZenzaWatch.state.player, {name: 'state'}, 'RootDispatcher が読む状態は先に用意する');
  });

  it('ほかに触れた時に本物を作り、覚えていたイベントを付け直す。関数は本物に結び付ける', () => {
    const h = harness();
    const a = () => {}, b = () => {};
    h.dialog.on('open', a);
    h.dialog.on('close', b);
    h.dialog.off('close', b);
    assert.strictEqual(h.dialog.open('sm9'), 'open:sm9:true');
    assert.strictEqual(h.created.length, 1);
    assert.deepStrictEqual(h.created[0].listeners.map(x => x[0]), ['open']);
    assert.strictEqual(h.dialog.isOpen, true, '作った後は本物の値');
    h.dialog.value = 9;
    assert.strictEqual(h.created[0].value, 9);
    Object.defineProperty(h.dialog, 'currentTime', {configurable: true, value: 1.25});
    assert.strictEqual(h.created[0].currentTime, 1.25, 'defineProperty も本物へ');
    assert.strictEqual(h.dialog.currentTime, 1.25);
    h.dialog.open('sm10');
    assert.strictEqual(h.created.length, 1, '本物は1回だけ作る');
  });
});
