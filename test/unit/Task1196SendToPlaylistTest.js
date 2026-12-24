'use strict';
// Task1196: 記録の動画をまとめてプレイリストへ入れる処理。画面は test/browser/task1196-send-to-playlist.cjs。
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {stripTypeScriptTypes} = require('module');

const load = (name, extra = {}) => {
  const source = fs.readFileSync(path.resolve(__dirname, `../../tools/typescript-stage1/nico-src/${name}.ts`), 'utf8');
  const context = vm.createContext({console, ...extra});
  vm.runInContext(stripTypeScriptTypes(source).replace(/^import .*$/gm, '').replace(/export\s*\{[^}]+\};?/g, '') +
    `\nglobalThis.result=${name};`, context);
  return context.result;
};
const videos = (...ids) => ids.map(videoId => ({videoId, title: '題名' + videoId}));

describe('Task1196 プレイリストへ一括で送る', () => {
  const setup = ({ng = [], enabled = true, items = ['old', 'sm1']} = {}) => {
    const notices = [], calls = [];
    const role = load('NicoVideoPlayerDialogPlaylistSources', {global: {sharedVideoNg: {isNg: id => ng.includes(id)}}});
    const playlist = {
      items, isEnable: enabled,
      insertCurrentVideo: info => { if (!playlist.items.includes(info.watchId)) { playlist.items.push(info.watchId); } },
      removeNonActiveItem: () => { playlist.items = ['sm1']; playlist.isEnable = false; },
      toggleEnable: v => { playlist.isEnable = v; },
      appendWatchIds: async (ids, options) => {
        calls.push(options.insert);
        const fresh = ids.filter(id => !playlist.items.includes(id) && !ng.includes(id));
        Object.assign(options.report, {existing: ids.filter(id => playlist.items.includes(id)).length,
          sharedNg: ids.filter(id => ng.includes(id)).length, overflow: []});
        playlist.items.splice(options.insert ? playlist.items.indexOf('sm1') + 1 : playlist.items.length, 0, ...fresh);
        return fresh.length;
      }
    };
    const dialog = {_playlist: playlist, _state: {isOpen: true}, _watchId: 'sm1', _videoInfo: {watchId: 'sm1', videoId: 'sm1'},
      execCommand: (name, message) => notices.push(message)};
    return {playlist, notices, calls, send: (mode, list) => role._sendVideosToPlaylist.call(dialog, mode, list)};
  };

  it('次に再生は、再生中の動画のすぐ後ろへ順番通りに入れる', async () => {
    const t = setup({items: ['old', 'sm1', 'later']});
    await t.send('next', videos('sm2', 'sm1', 'sm3'));
    assert.deepStrictEqual(t.playlist.items, ['old', 'sm1', 'sm2', 'sm3', 'later']);
    assert.strictEqual(t.notices[0], '再生中の動画の次に2本入れました（1本は既にプレイリストにあります）');
  });
  it('入れ替えは再生中の動画を残し、連続再生の設定を変えない', async () => {
    for (const enabled of [true, false]) {
      const t = setup({enabled});
      await t.send('replace', videos('sm2', 'sm3'));
      assert.deepStrictEqual(t.playlist.items, ['sm1', 'sm2', 'sm3']);
      assert.strictEqual(t.playlist.isEnable, enabled);
      assert.strictEqual(/連続再生はOFF/.test(t.notices[0]), !enabled);
    }
  });
  it('入る動画が無い時は、入れ替えでも今のプレイリストを消さない', async () => {
    const t = setup({ng: ['sm2']});
    await t.send('replace', videos('sm1', 'sm2'));
    assert.deepStrictEqual(t.playlist.items, ['old', 'sm1']);
    assert.match(t.notices[0], /追加できる動画がありませんでした（1本は既にプレイリストにあります／共有NGの動画1本は除外）/);
  });
  it('同じ動画は最初の1つにまとめ、並びは変えない', () => {
    const menu = load('SendToPlaylistMenu');
    assert.deepStrictEqual(menu.unique(videos('sm3', 'sm1', 'sm3', '', 'sm2', 'sm1')).map(v => v.videoId), ['sm3', 'sm1', 'sm2']);
  });
});
