'use strict';
// Task1165: NGモードを表中心に（並べ替え・絞り込み・生ID・時間ごとの数・人ごとの数・絞り込み→条件・CSV）。マイリストポケットのタグロック。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {createContext, run, beginSection} = require('../helpers/extractSource');

function load() {
  const c = createContext({console: {log() {}, error() {}, warn() {}}, window: {console: {warn() {}}},
    textUtil: {escapeRegs: s => s.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')}});
  run(beginSection('src/NgCompositeRules.js') + '\nglobalThis.NgCompositeRules = NgCompositeRules;', c);
  run(beginSection('packages/ng-rules/src/generated/NgRulesV2.js') + '\nglobalThis.NgRulesV2 = NgRulesV2;', c);
  run(beginSection('packages/ng-rules/src/generated/NgPresets.js') + '\nglobalThis.NgPresets = NgPresets;', c);
  run(beginSection('packages/ng-rules/src/generated/NgPanel.js') + '\nglobalThis.NgPanelModel = NgPanelModel;', c);
  c.NgRulesV2.setRegexSafety((p, f) => c.NgCompositeRules.isSafeRegex(p, f));
  return c;
}
const plain = x => JSON.parse(JSON.stringify(x));
const row = (index, extra) => Object.assign({index, time: index, text: 't' + index, shown: 't' + index, cmd: '', userId: 'nvc:a' + index, fork: 0,
  score: 0, nicoru: 0, status: 'shown', reason: '', visible: true, protectedBy: null, changedBy: [], no: index, date: 1700000000 + index,
  premium: false, threadLabel: 'default'}, extra);

describe('Task1165 NGモードの表', () => {
  const {NgPanelModel, NgRulesV2} = load();

  it('数字だけのユーザーIDは生ID（ユーザーページを開ける）、それ以外は匿名', () => {
    assert.strictEqual(NgPanelModel.userPageUrl('123456'), 'https://www.nicovideo.jp/user/123456');
    assert.strictEqual(NgPanelModel.userPageUrl('nvc:abc'), null);
    assert.strictEqual(NgPanelModel.userPageUrl('12ab'), null);
    assert.strictEqual(NgPanelModel.userPageUrl(''), null);
  });

  it('並べ替え：ニコる順・同じ人の多い順・2つ目の条件', () => {
    const rows = [row(0, {nicoru: 3, userId: 'a'}), row(1, {nicoru: 10, userId: 'b'}), row(2, {nicoru: 3, userId: 'b'}), row(3, {nicoru: null, userId: 'b'})];
    assert.deepStrictEqual(plain(NgPanelModel.sortRows(rows, [{key: 'nicoru', dir: -1}]).map(r => r.index)), [1, 0, 2, 3]);
    assert.deepStrictEqual(plain(NgPanelModel.sortRows(rows, [{key: 'nicoru', dir: -1}, {key: 'time', dir: -1}]).map(r => r.index)), [1, 2, 0, 3]);
    const counts = NgPanelModel.userCounts(rows);
    assert.deepStrictEqual(plain(NgPanelModel.sortRows(rows, [{key: 'user', dir: 1}], counts).map(r => r.userId)), ['b', 'b', 'b', 'a']);
  });

  it('絞り込み：状態・生IDだけ・この人・種類・ニコる以上・スコア以下・文字・/正規表現/', () => {
    const rows = [row(0, {text: 'うぽつ', userId: '123'}), row(1, {text: 'www', visible: false, status: 'hidden', score: -6000}),
      row(2, {text: 'UPOTSU', fork: 1, nicoru: 8}), row(3, {text: 'すごい', cmd: 'big'})];
    const ids = f => plain(NgPanelModel.filterTable(rows, f).map(r => r.index));
    assert.deepStrictEqual(ids({mode: 'hidden'}), [1]);
    assert.deepStrictEqual(ids({rawOnly: true}), [0]);
    assert.deepStrictEqual(ids({user: 'nvc:a3'}), [3]);
    assert.deepStrictEqual(ids({kind: 'owner'}), [2]);
    assert.deepStrictEqual(ids({nicoruMin: '5'}), [2]);
    assert.deepStrictEqual(ids({scoreMax: '-1000'}), [1]);
    assert.deepStrictEqual(ids({query: 'big'}), [3]);
    assert.deepStrictEqual(ids({query: '/^up/'}), [2]);
    assert.deepStrictEqual(ids({query: '/(/'}), [], '書きかけの正規表現は文字として探す');
  });

  it('今の絞り込みを複合NGの条件にでき、そのままルールとして使える', () => {
    const conds = NgPanelModel.filtersToConds({query: '/ネタ(バレ)?/i', rawOnly: true, nicoruMin: '0', scoreMax: '-1000', kind: 'easy', user: 'nvc:x', mode: 'hidden'});
    assert.deepStrictEqual(plain(conds.map(c => [c.field, c.op, c.value])), [
      ['text', 'regex', 'ネタ(バレ)?'], ['user', 'regex', '^\\d+$'], ['user', 'equals', 'nvc:x'], ['fork', 'equals', 'easy'], ['nicoru', 'gte', '0'], ['score', 'lte', '-1000']]);
    const rule = NgPanelModel.ruleFromBuilder(Object.assign(NgPanelModel.emptyBuilder(), {name: 'x', conds}));
    assert.strictEqual(NgRulesV2.ruleError(rule, []), null);
    assert.deepStrictEqual(plain(NgPanelModel.filtersToConds({mode: 'hidden'})), [], '状態の絞り込みだけでは条件にしない');
  });

  it('選んだ行から作る条件（同じ文／同じ人／ばらばらは文のどれか）', () => {
    assert.deepStrictEqual(plain(NgPanelModel.selectionConds([row(0, {text: 'a'}), row(1, {text: 'a'})])), {mode: 'all', conds: [{field: 'text', op: 'equals', value: 'a'}]});
    assert.deepStrictEqual(plain(NgPanelModel.selectionConds([row(0, {userId: 'u'}), row(1, {userId: 'u'})])), {mode: 'all', conds: [{field: 'user', op: 'equals', value: 'u'}]});
    assert.strictEqual(NgPanelModel.selectionConds([row(0), row(1)]).mode, 'any');
  });

  it('時間ごとの数（隠れる数つき）と、コメントの多い人', () => {
    const rows = [row(0, {time: 1}), row(1, {time: 2, visible: false}), row(2, {time: 59, userId: '5'}), row(3, {time: 59.5, userId: '5'})];
    const h = NgPanelModel.histogram(rows, 6, 60);
    assert.deepStrictEqual(plain(h.bins.map(b => [b.all, b.hidden])), [[2, 1], [0, 0], [0, 0], [0, 0], [0, 0], [2, 0]]);
    const top = NgPanelModel.topUsers(rows, 2);
    assert.deepStrictEqual(plain(top[0]), {userId: '5', count: 2, hidden: 0, raw: true});
  });

  it('CSV：BOM・見出し・引用（改行・カンマ・引用符）', () => {
    const csv = NgPanelModel.toCsv([row(0, {text: 'a,"b"\nc', time: 65, nicoru: 2})], ['time', 'text', 'nicoru']);
    assert.strictEqual(csv, '﻿時間,本文,ニコる\r\n1:05,"a,""b""\nc",2\r\n');
  });

  it('マイリストポケット：ロックされたタグの四角に data-locked を付ける', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/_pocket.js'), 'utf8');
    assert.match(src, /data-has-nicodic="0"\$\{tag\.isLocked \? `\s*data-locked="1"` : ''\}/);
  });
});
