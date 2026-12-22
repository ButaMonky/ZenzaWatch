import {VideoList} from './VideoList';
import {VideoListItem} from './VideoListItem';
import {RecommendAPILoader} from '../../../lib/src/nico/RecommendAPILoader';
// GENERATED FROM tools/typescript-stage1/nico-src/RelatedVideoList.ts (Task851). Edit the .ts and run npm run nico:sync.
//===BEGIN===
class RelatedVideoList extends VideoList {
    /** Task1191: 共有NGの動画を隠す。一覧が変わったら、通信し直さずに今の関連動画へ当て直す。 */
    setSharedNg(sharedNg) {
        this._sharedNg = sharedNg;
        sharedNg?.onChange(() => {
            if (!this.view || !this._listData) {
                return;
            }
            this.model.setItem(this._createItems(this._listData));
        });
    }
    _createItems(listData) {
        // 先頭に出す再生中の動画は、自分で開いたものなので隠さない
        return listData.filter(itemData => itemData.id && (itemData.id === this._watchId ||
            !this._sharedNg?.isNg(itemData.id, itemData.uniq_id)))
            .map(itemData => new VideoListItem(itemData));
    }
    update(listData, watchId) {
        if (!this.view) {
            this._initializeView();
        }
        this._watchId = watchId;
        this._listData = listData;
        const items = this._createItems(listData);
        // A related-video list belongs to exactly one video, not the playlist.
        // A zero-item response must clear the previous video's rows and maps.
        this.model.setItem(items);
        this.view.scrollTop(0);
    }
    async fetchRecommend(videoId, watchId = null, videoInfo = null) {
        const requestId = this._requestGeneration = (this._requestGeneration || 0) + 1;
        const relatedVideo = [];
        watchId = watchId || videoId;
        videoInfo && relatedVideo.push(VideoListItem.createByVideoInfoModel(videoInfo).serialize());
        // Clear A as soon as B starts; optionally show B itself while loading.
        this.update(relatedVideo, watchId);
        const data = await RecommendAPILoader.load({ videoId, isCurrent: () => requestId === this._requestGeneration }).catch(() => ({}));
        // A network completion must not overwrite the later B request.
        if (requestId !== this._requestGeneration) {
            return;
        }
        const items = data.items || [];
        for (const item of items) {
            if (!item || typeof item.id !== 'string' || !item.id.trim() || (item.contentType && item.contentType !== 'video')) {
                continue;
            }
            const content = item.content;
            if (!content) {
                continue;
            }
            relatedVideo.push({
                _format: 'recommendApi',
                _data: item,
                id: item.id,
                title: content.title,
                length_seconds: content.duration,
                num_res: content.count?.comment,
                mylist_counter: content.count?.mylist,
                view_counter: content.count?.view,
                thumbnail_url: content.thumbnail?.url,
                first_retrieve: content.registeredAt,
                has_data: true,
                is_translated: false
            });
        }
        this.update(relatedVideo, watchId);
    }
}
//===END===
export {
  RelatedVideoList
};
