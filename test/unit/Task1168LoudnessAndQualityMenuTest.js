'use strict';
// Task1168: 音量を自動でそろえる（上げ下げ・目標・上限・手で上げる）と、作り直した「画」メニュー。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

const loadAdjuster = () => {
  const src = read('packages/zenza/src/audio/AudioAdjuster.js')
    .replace(/^export \{[\s\S]*?\};?\s*$/m, '') + '\n;globalThis.__AA = AudioAdjuster;';
  const ctx = {console};
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return ctx.__AA;
};
const fakeConfig = props => {
  const handlers = {};
  return {
    props,
    getValue: k => props[k],
    onkey: (k, fn) => { (handlers[k] = handlers[k] || []).push(fn); },
    set(k, v) { props[k] = v; (handlers[k] || []).forEach(fn => fn(v)); }
  };
};
const db = g => 20 * Math.log10(g);

describe('Task1168 音量を自動でそろえる', () => {
  it('測った大きさと目標の差だけ上げ下げする（上限・そろえ方）', () => {
    const AA = loadAdjuster();
    const config = fakeConfig({'audio.autoAdjust': true, 'audio.autoAdjustMode': 'both',
      'audio.targetLoudness': -15, 'audio.manualBoost': 1});
    AA.initialize(config);
    // sm9（-6.5 LUFS）は 8.5dB 下げる
    AA.setContext({integratedLoudness: -6.5, loudness: 0.376});
    assert.ok(Math.abs(db(AA.gain) + 8.5) < 0.01, String(db(AA.gain)));
    // -18.9 LUFS は 3.9dB 上げる
    AA.setContext({integratedLoudness: -18.9, loudness: 1});
    assert.ok(Math.abs(db(AA.gain) - 3.9) < 0.01);
    // Task1169: 上限は無い。-35.2 LUFS（sm47118982）は目標 -15 まで +20.2dB
    AA.setContext({integratedLoudness: -35.2, loudness: 1});
    assert.ok(Math.abs(db(AA.gain) - 20.2) < 0.01, String(db(AA.gain)));
    // 測った値が壊れている時の安全装置：+40dB で止める
    AA.setContext({integratedLoudness: -69, loudness: 1});
    assert.ok(Math.abs(db(AA.gain) - 40) < 0.01);
    AA.setContext({integratedLoudness: -30, loudness: 1});
    // 下げるだけ：上げない
    config.set('audio.autoAdjustMode', 'down');
    assert.strictEqual(AA.gain, 1);
    AA.setContext({integratedLoudness: -6.5, loudness: 0.376});
    assert.ok(Math.abs(db(AA.gain) + 8.5) < 0.01);
    // 上げるだけ：下げない
    config.set('audio.autoAdjustMode', 'up');
    assert.strictEqual(AA.gain, 1);
    // 目標を -5 にすると -12.5 の動画は 7.5dB 上げる（Task1169 で -9 から広げた）
    config.set('audio.targetLoudness', -5);
    AA.setContext({integratedLoudness: -12.5, loudness: 0.75});
    assert.ok(Math.abs(db(AA.gain) - 7.5) < 0.01);
    // 目標を -9 にすると -12.5 の動画は 3.5dB 上げる
    config.set('audio.targetLoudness', -9);
    AA.setContext({integratedLoudness: -12.5, loudness: 0.75});
    assert.ok(Math.abs(db(AA.gain) - 3.5) < 0.01);
  });
  it('測った大きさが無い時は本家の倍率（下げるだけ）、オフなら1、手で上げるは掛け算', () => {
    const AA = loadAdjuster();
    const config = fakeConfig({'audio.autoAdjust': true, 'audio.autoAdjustMode': 'both',
      'audio.targetLoudness': -15, 'audio.manualBoost': 1});
    AA.initialize(config);
    AA.setContext({loudness: 0.5});
    assert.strictEqual(AA.gain, 0.5);
    config.set('audio.manualBoost', 2);
    assert.strictEqual(AA.gain, 1);
    config.set('audio.autoAdjust', false);
    assert.strictEqual(AA.gain, 2, '自動がオフでも手で上げるは効く');
    const d = AA.describe();
    assert.strictEqual(d.parts.manualBoost, 2);
    assert.ok(!('loudnessNormalize' in d.parts));
    config.set('audio.manualBoost', 9);
    assert.strictEqual(AA.gain, 3, '3倍で止める');
  });
  it('設定の既定値と確かめ方、上級者設定・設定パネル・ショートカット', () => {
    const config = read('src/Config.js');
    assert.match(config, /'audio\.autoAdjust': true,/);
    assert.match(config, /'audio\.autoAdjustMode': 'both',/);
    assert.match(config, /'audio\.targetLoudness': -15,/);
    assert.ok(!config.includes("'audio.maxBoostDb'"), 'Task1169: 上げる上限の設定は無くした');
    assert.match(config, /'audio\.manualBoost': 1,/);
    assert.match(config, /'audio\.autoAdjustMode': \['both', 'down', 'up'\]/);
    assert.match(config, /key === 'audio\.manualBoost'\) \{/);
    const model = read('src/ModernAdvancedSettingsModel.js');
    for (const key of ['audio.autoAdjust', 'audio.autoAdjustMode', 'audio.targetLoudness', 'audio.manualBoost']) {
      assert.ok(model.includes(`'${key}'`), key);
    }
    const panel = read('packages/components/src/element/SettingPanelElement.js');
    assert.match(panel, /data-setting-name="audio\.autoAdjustMode"/);
    assert.match(panel, /data-setting-name="audio\.manualBoost" data-type="number"/);
    const actions = read('packages/zenza/src/ShortcutActions.js');
    assert.match(actions, /command: 'audioManualBoostUp'/);
    assert.match(actions, /command: 'audioManualBoostDown'/);
  });
  it('音を上げる WebAudio は MSE（blob:）の時だけつなぎ、割れ防止を通す', () => {
    const s = read('src/NicoVideoPlayer.js');
    assert.match(s, /src\.startsWith\('blob:'\)/);
    assert.match(s, /createDynamicsCompressor\(\)/);
    assert.match(s, /createMediaElementSource\(video\)/);
    assert.match(s, /b\.ctx\.state !== 'running'/, '音の許可が出る前はつながない（無音になるため）');
    assert.match(read('src/VideoInfo.js'), /get integratedLoudness\(\)/);
    assert.match(read('src/NicoVideoPlayerDialog.js'), /integratedLoudness: videoInfo\.integratedLoudness/);
  });
  it('「画」メニューは 音 → 画質・動画サーバー → 今の再生 の順', () => {
    const s = read('src/VideoControlBar.js');
    // Task1170: 画質と動画サーバーは1つの段にまとめた
    const order = ['zwqm-audio', 'zwqm-quality', 'zwqm-info'].map(c => s.indexOf(`class="zwqm-sec ${c}"`));
    assert.ok(order.every(i => i > 0), JSON.stringify(order));
    assert.deepStrictEqual([...order].sort((a, b) => a - b), order);
    assert.match(s, /data-command="update-audio\.autoAdjustMode" data-param="up" title="[^"]+">上げるだけ</);
    assert.match(s, /\.videoServerTypeMenu:not\(\.is-domand-playing\) \.domandVideoQuality/);
  });
});

describe('Task1169 音量のスライダー・百の印・NGパネルの大きさ', () => {
  it('上げる仕組みを通している間も、音量を変えたら volumeChange を出す（スライダーが追いつく）', () => {
    const s = read('src/NicoVideoPlayer.js');
    assert.match(s, /if \(prev !== vol && Math\.abs\(this\._video\.volume - prevMedia\) < 0\.0001\) \{\s*this\.emit\('volumeChange', this\.volume, this\.muted\);/);
  });
  it('「百」は文字のまま（Task1170 で SVG をやめて Task1167 の中央寄せの文字に戻した）', () => {
    const s = read('src/TagListView.js');
    assert.match(s, /\.has-nicodic \.toggle::after \{\s*content: '百';\s*\}/);
    assert.ok(!/mask: url\("data:image\/svg\+xml/.test(s));
  });
  it('NGパネルは初め画面のほぼ全体。前の版で覚えた大きさは使わない。画面いっぱいのボタン', () => {
    const s = read('packages/ng-rules/src/NgPanel.ts');
    // Task1174: 下端をほかのパネルとそろえたので、覚えた大きさの版を 3 にした
    assert.match(s, /prefs\.geometryVersion === 3 \? prefs\.geometry \|\| null : null/);
    assert.match(s, /NgPanel\.sharedBottom\(H\)/);
    assert.match(s, /Math\.min\(1800, W - 32\)/);
    assert.match(s, /class="ngw-max"/);
  });
});
