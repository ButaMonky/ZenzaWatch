import assert from 'power-assert';
import fs from 'fs';
import {VideoFilter, VideoInfoModel} from '../../src/VideoInfo';
import {createContext, loadClass} from '../helpers/extractSource';

const fixture = () => JSON.parse(fs.readFileSync('./test/fixtures/VideoInfoRawData.json', 'utf8'));

// 視聴ページの owner.id は数値（例: sm9 は 4）、channel.id は「ch」付きの文字列。
const userVideo = (id) => {
  const raw = fixture();
  raw.watchApiData.videoDetail.channelId = undefined;
  raw.watchApiData.channelInfo = undefined;
  raw.watchApiData.uploaderInfo = {id, linkId: `user/${id}`, name: '投稿者'};
  return new VideoInfoModel(raw);
};
const channelVideo = (id) => {
  const raw = fixture();
  raw.watchApiData.videoDetail.channelId = id;
  raw.watchApiData.channelInfo = {id, linkId: id, name: 'チャンネル'};
  return new VideoInfoModel(raw);
};

describe('投稿者NG（Task1189）', () => {
  it('投稿者IDが数値で来ても、設定に書いた一般ユーザーをNGにする', () => {
    const filter = new VideoFilter('2525 #コメント\n4', '');
    assert.equal(filter.isNgVideo(userVideo(4)), true);
    assert.equal(filter.isNgVideo(userVideo(2525)), true);
    assert.equal(filter.isNgVideo(userVideo('4')), true, '補完した文字列のID');
  });

  it('書いていない投稿者、IDの一部が同じ投稿者、IDの無い投稿者はNGにしない', () => {
    const filter = new VideoFilter('4\n', '');
    for (const id of [5, 44, 14, undefined, null, 0, '']) {
      assert.equal(filter.isNgVideo(userVideo(id)), false, String(id));
    }
    assert.equal(new VideoFilter('', '').isNgVideo(userVideo(4)), false);
  });

  it('チャンネルは今まで通り ch 付きで比べ、同じ数字のユーザーと混同しない', () => {
    const filter = new VideoFilter('ch2620795', '');
    assert.equal(filter.isNgVideo(channelVideo('ch2620795')), true);
    assert.equal(filter.isNgVideo(userVideo(2620795)), false);
    assert.equal(new VideoFilter('2620795', '').isNgVideo(channelVideo('ch2620795')), false);
  });

  it('設定の変更を、プレイヤーを作り直さずに反映する', () => {
    const Dialog = loadClass('src/NicoVideoPlayerDialog.js', 'NicoVideoPlayerDialog', createContext({Emitter: class {}}));
    const dialog = Object.create(Dialog.prototype);
    dialog._videoFilter = new VideoFilter('', '');
    const video = userVideo(4);
    dialog._onPlayerConfigUpdate('videoOwnerFilter', '4');
    assert.equal(dialog._videoFilter.isNgVideo(video), true);
    dialog._onPlayerConfigUpdate('videoOwnerFilter', '');
    assert.equal(dialog._videoFilter.isNgVideo(video), false);
    const tag = video.tagList[0].name;
    dialog._onPlayerConfigUpdate('videoTagFilter', tag);
    assert.equal(dialog._videoFilter.isNgVideo(video), true);
    dialog._onPlayerConfigUpdate('videoTagFilter', '');
    assert.equal(dialog._videoFilter.isNgVideo(video), false);
  });
});
