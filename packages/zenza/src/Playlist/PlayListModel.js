import {VideoListModel} from './VideoListModel';
// GENERATED FROM tools/typescript-stage1/nico-src/PlayListModel.ts (Task851). Edit the .ts and run npm run nico:sync.
//===BEGIN===
class PlayListModel extends VideoListModel {
    initialize(params) {
        super.initialize(params);
        this.maxItems = 3000;
        this.items = [];
        this.isUniq = true;
        // this._boundOnItemUpdate = this.onItemUpdate.bind(this);
    }
    /** 一覧に動画を加える操作は、どの経路でもここを通る。入れない動画の判定はここだけで行う。 */
    _dedupe(existing, incoming) {
        const accepts = this._isRestoring ? null : this.accepts;
        if (!accepts) {
            return super._dedupe(existing, incoming);
        }
        // 並べ替えなどで入れ直す動画は、もう一覧にあるので判定しない
        const current = new Set(this.items);
        return super._dedupe(existing, incoming.filter(item => current.has(item) || accepts(item)));
    }
    /** 保存・共有した一覧を元に戻す時は、判定せずにそのまま入れる。 */
    restoreItems(items) {
        this._isRestoring = true;
        try {
            this.setItem(items);
        }
        finally {
            this._isRestoring = false;
        }
    }
    unserialize(itemDataList) {
        this._isRestoring = true;
        try {
            super.unserialize(itemDataList);
        }
        finally {
            this._isRestoring = false;
        }
    }
}
//===END===
export {
  PlayListModel
};
