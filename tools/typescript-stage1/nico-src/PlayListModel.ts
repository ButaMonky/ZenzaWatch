/**
 * Canonical TypeScript source for packages/zenza/src/Playlist/PlayListModel.js (Task851).
 */
/** The part of VideoListModel (./VideoListModel.js) used here. */
declare class VideoListModel {
  initialize(params: unknown): void;
  maxItems: number;
  items: unknown[];
  isUniq: boolean;
  _dedupe(existing: unknown[], incoming: unknown[]): unknown[];
  setItem(items: unknown[]): void;
  unserialize(itemDataList: unknown): void;
}

class PlayListModel extends VideoListModel {
  /** Task1191: 新しく入れてよい動画か。PlayList が決める。一覧にある動画には使わない。 */
  declare accepts?: ((item: unknown) => boolean) | null;
  /** Task1200: 記憶した動画にあるか。PlayList が決める。 */
  declare isWatched?: ((item: unknown) => boolean) | null;
  declare _isRestoring?: boolean;

  initialize(params: unknown) {
    super.initialize(params);
    this.maxItems = 3000;
    this.items = [];
    this.isUniq = true;

    // this._boundOnItemUpdate = this.onItemUpdate.bind(this);
  }

  /** 一覧に動画を加える操作は、どの経路でもここを通る。入れない動画の判定はここだけで行う。 */
  _dedupe(existing: unknown[], incoming: unknown[]): unknown[] {
    const accepts = this._isRestoring ? null : this.accepts;
    if (!accepts) { return super._dedupe(existing, incoming); }
    // 並べ替えなどで入れ直す動画は、もう一覧にあるので判定しない
    const current = new Set(this.items);
    return super._dedupe(existing, incoming.filter(item => current.has(item) || accepts(item)));
  }

  /** 保存・共有した一覧を元に戻す時は、判定せずにそのまま入れる。 */
  restoreItems(items: unknown[]): void {
    this._isRestoring = true;
    try { this.setItem(items); } finally { this._isRestoring = false; }
  }
  unserialize(itemDataList: unknown): void {
    this._isRestoring = true;
    try { super.unserialize(itemDataList); } finally { this._isRestoring = false; }
  }
}

export {PlayListModel};
