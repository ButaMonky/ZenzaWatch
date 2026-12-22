import * as $ from 'jquery';
import * as _ from 'lodash';
import {global} from './ZenzaContext';
import {CONSTANT} from './constant';
import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';
import {Fullscreen, ShortcutKeyEmitter, util} from './util';
import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';
import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';
import {UiVisibilityRegistry} from './UiVisibilityRegistry';
import {NotificationJournal} from './NotificationJournal';
import {NotificationHistoryPanel} from './NotificationHistoryPanel';
import {RelatedMenuOrder} from './RelatedMenuOrder';
import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';
import {NicoVideoPlayer} from './NicoVideoPlayer';
import {VideoFilter, VideoInfoModel} from './VideoInfo';
import {CommentInputPanel} from './CommentInputPanel';
import {CommentPanel} from './CommentPanel';
import {VideoControlBar} from './VideoControlBar';
import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';
import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';
import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';
import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';
import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';
import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';
import {VideoInfoPanel} from './VideoInfoPanel';
import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';
import {Emitter} from './baselib';
import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';
import {sleep} from '../packages/lib/src/infra/sleep';
import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';
import {PlayerState} from './State';
import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';
import {objUtil} from '../packages/lib/src/infra/objUtil';
import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';
import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';
import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';
import {css, cssUtil} from '../packages/lib/src/css/css';
import {textUtil} from '../packages/lib/src/text/textUtil';
import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';
import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';
import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';
import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';
import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';
import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';
import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';

// GENERATED FROM tools/typescript-stage1/nico-src/NicoVideoPlayerDialogNicoadEnd.ts (Task1060). Edit the .ts and run npm run nico:sync.
//===BEGIN===
/** 動画の終わりに出す、ニコニ広告した人の一覧（終了画面）。 */
const NicoVideoPlayerDialogNicoadEnd = {
    async _showNicoadEndScreen() {
        const props = this._playerConfig?.props || {};
        if (!props['uaa.enable'] || props['nicoadEnd.enable'] === false) {
            return;
        }
        if (NicoVideoPlayerDialog.isExternalPlayback()) {
            return;
        }
        const videoInfo = this._videoInfo;
        const parent = this._nicoVideoPlayer?._videoPlayer?._body;
        if (!videoInfo || !parent || this._nicoVideoPlayer?._videoPlayer?._isYouTube) {
            return;
        }
        const videoId = videoInfo.videoId;
        if (!/^[a-z]{2}\d+$/.test(String(videoId))) {
            return;
        }
        const requestId = this._requestId;
        const tags = (videoInfo.tagList || []).map((t) => t && (t.name || t.tag || t.text))
            .filter((t) => typeof t === 'string' && t).slice(0, 30);
        // Task1191: 共有NGの動画を除いても10件並ぶように、使っている時は多めに受け取る
        const sharedNg = global.sharedVideoNg?.isActive ? global.sharedVideoNg : null;
        const url = `https://api.nicoad.nicovideo.jp/v1/nicoad?frameId=12&limit=${sharedNg ? 20 : 10}` +
            '&tags=' + encodeURIComponent(tags.join(',')) + '&excludeVideoIds=' + encodeURIComponent(videoId) +
            '&allowSensitiveContents=true&decoration=video';
        const diagnostic = typeof RequestDiagnostics === 'undefined' ? null :
            RequestDiagnostics.begin('nicoad-end', videoId, 'response', () => this._requestId === requestId, undefined, { url, method: 'GET' });
        let items = [];
        let res;
        try {
            res = await fetch(url, { credentials: 'include', headers: { 'x-frontend-id': '6', 'x-frontend-version': '0' } });
            if (!res.ok) {
                diagnostic?.response(res);
                return;
            }
            const body = await res.json();
            const valid = Array.isArray(body?.data?.nicoads);
            diagnostic?.decoded(res, body?.meta, valid ? undefined : 'data.nicoads', false);
            if (!valid)
                return;
            items = NicoVideoPlayerDialog.nicoadEndItems(body, (ad) => !!sharedNg?.isNg(ad.contentId));
        }
        catch (e) {
            diagnostic?.failure(RequestDiagnostics.readFailure(res, e));
            return;
        }
        // 待っている間に再生・別の動画・閉じる操作があったら出さない。
        if (this._requestId !== requestId || !this._state?.isEnded || this.isPlaying || !items.length) {
            return;
        }
        this._hideNicoadEndScreen();
        NicoVideoPlayerDialog.ensureNicoadEndStyle();
        const view = document.createElement('div');
        view.className = 'zenzaNicoadEnd';
        view.setAttribute('role', 'region');
        view.setAttribute('aria-label', 'ニコニ広告された動画');
        const header = document.createElement('div');
        header.className = 'zenzaNicoadEnd-header';
        const title = document.createElement('span');
        title.textContent = 'ニコニ広告';
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'zenzaNicoadEnd-close';
        close.textContent = '×';
        close.title = '閉じる';
        close.addEventListener('click', e => { e.stopPropagation(); this._hideNicoadEndScreen(); });
        header.append(title, close);
        const list = document.createElement('div');
        list.className = 'zenzaNicoadEnd-list';
        for (const item of items) {
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'zenzaNicoadEnd-item' + (item.decoration ? ' is-' + item.decoration : '');
            card.title = item.title;
            const thumb = document.createElement('div');
            thumb.className = 'zenzaNicoadEnd-thumb' + (item.mask ? ' is-mask' : '');
            if (item.thumbnail) {
                thumb.style.backgroundImage = 'url("' + item.thumbnail.replace(/["\\]/g, '') + '")';
            }
            const name = document.createElement('div');
            name.className = 'zenzaNicoadEnd-title';
            name.textContent = item.title;
            const by = document.createElement('div');
            by.className = 'zenzaNicoadEnd-by';
            by.textContent = '提供：' + item.supporter;
            const pt = document.createElement('div');
            pt.className = 'zenzaNicoadEnd-pt';
            pt.textContent = item.point.toLocaleString('ja-JP') + 'pt';
            // Task1167: 関連動画と同じ ▶（プレイリストに追加）・✚（あとで見る）・？（マイリストポケットの動画情報）
            const actions = document.createElement('div');
            actions.className = 'zenzaNicoadEnd-actions';
            const pocket = window.MylistPocket;
            for (const [label, title, run, ok] of [
                ['▶', 'プレイリストに追加', () => this.execCommand('playlistAppend', item.id), true],
                ['✚', 'あとで見る', () => this.execCommand('deflistAdd', item.id), true],
                ['？', '動画情報（マイリストポケット）', () => window.MylistPocket?.external?.info(item.id), !!(pocket && pocket.isReady)]
            ]) {
                const b = document.createElement('span');
                b.className = 'zenzaNicoadEnd-action';
                b.setAttribute('role', 'button');
                b.tabIndex = 0;
                b.title = title;
                b.setAttribute('aria-label', title);
                b.textContent = label;
                b.hidden = !ok;
                const go = (e) => { e.stopPropagation(); e.preventDefault(); run(); };
                b.addEventListener('click', go);
                b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') {
                    go(e);
                } });
                actions.append(b);
            }
            // ぼかした（is-mask）サムネイルの中に置くとボタンまでぼけるので、外側の箱に重ねる
            const thumbBox = document.createElement('div');
            thumbBox.className = 'zenzaNicoadEnd-thumbBox';
            thumbBox.append(thumb, actions);
            card.append(thumbBox, name, by, pt);
            card.addEventListener('click', e => {
                e.stopPropagation();
                this._hideNicoadEndScreen();
                this.open(item.id, { openNow: true });
            });
            list.append(card);
        }
        view.append(header, list);
        for (const type of ['mousedown', 'dblclick', 'wheel']) {
            view.addEventListener(type, e => e.stopPropagation());
        }
        // Task1145: 動画の中ではなく、コメントより上の重ね用の入れ物に出す（以前はコメントの下に隠れていた）
        (this._videoOverlayHost?.() || parent).append(view);
        this._nicoadEnd = view;
    },
    _hideNicoadEndScreen() {
        const view = this._nicoadEnd;
        this._nicoadEnd = null;
        try {
            view?.remove();
        }
        catch (_) { /* noop */ }
    },
    /**
     * Task1145: 動画の上・コメントより上に重ねる入れ物（終了画面・次の動画の案内）。
     * 動画（.videoPlayer, z-index:100）とコメント（.commentLayerFrame, z-index:101）は .zenzaPlayerContainer の
     * 直接の子なので、動画の中に置いた物はコメントの下になる。同じ親に z-index:102 の入れ物を置き、動画と同じ位置・大きさに合わせる。
     */
    _videoOverlayHost() {
        const video = this._nicoVideoPlayer?._videoPlayer?._body;
        const container = video?.parentElement;
        if (!video || !container) {
            return null;
        }
        let host = this._videoOverlay;
        if (!host || host.parentElement !== container) {
            try {
                host?.remove();
            }
            catch (_) { /* noop */ }
            NicoVideoPlayerDialog.ensureNicoadEndStyle();
            host = document.createElement('div');
            host.className = 'zenzaVideoOverlay';
            container.append(host);
            this._videoOverlay = host;
        }
        this._syncVideoOverlayHost();
        return host;
    },
    _syncVideoOverlayHost() {
        const host = this._videoOverlay;
        const video = this._nicoVideoPlayer?._videoPlayer?._body;
        if (!host || !video || !host.parentElement) {
            return;
        }
        const r = video.getBoundingClientRect(), c = host.parentElement.getBoundingClientRect();
        const box = { left: `${r.left - c.left}px`, top: `${r.top - c.top}px`, width: `${r.width}px`, height: `${r.height}px` };
        for (const [k, v] of Object.entries(box)) {
            if (host.style.getPropertyValue(k) !== v) {
                host.style.setProperty(k, v);
            }
        }
    },
    /**
     * Task1140: 連続再生中、動画の終わりの指定した秒数前から、動画の右下に次の動画を出して残りの秒数を数える。
     * 押すと次の動画へ、×でその動画の間だけ消す。提供画面の「スキップ」とは重ならない高さに出す。
     * あわせて、操作バーの前後ボタンの「押せるか」と、乗せた時の動画の表示も更新する。
     * 再生中の timeupdate と、提供画面の間の creditTick（NicoVideoPlayer の100msごとの時計）から呼ぶ。
     */
    _updateNextVideoNotice() {
        const props = this._playerConfig?.props || {};
        this._updatePlaylistNeighbourButtons();
        if (this._nicoadEnd) {
            this._syncVideoOverlayHost();
        }
        const seconds = Number(props['playlist.nextNotice.seconds'] ?? 10);
        const player = this._nicoVideoPlayer;
        const next = this._playlist?.peekNeighbourItem?.(1) || null;
        const remain = player ? Number(player.timeUntilEnd) : NaN;
        const show = !!(this.isOpen && player && seconds > 0 && this.isPlaylistEnable && !props.loop && next &&
            this._nextNoticeDismissed !== this._requestId && !this._state?.isError &&
            Number.isFinite(remain) && remain <= seconds && (remain > 0 || player.isSupporterCreditActive));
        if (!show) {
            this._hideNextVideoNotice();
            return;
        }
        const host = this._videoOverlayHost();
        if (!host) {
            return;
        }
        let view = this._nextNotice;
        if (!view || view.parentElement !== host) {
            view = this._createNextVideoNotice();
            host.append(view);
            this._nextNotice = view;
        }
        if (view.dataset.watchId !== next.watchId) {
            view.dataset.watchId = next.watchId;
            view.querySelector('.zenzaNextNotice-title').textContent = next.title;
            const thumb = view.querySelector('.zenzaNextNotice-thumb');
            thumb.style.backgroundImage = /^https:\/\//.test(next.thumbnail) ? `url("${next.thumbnail.replace(/["\\]/g, '')}")` : '';
            view.title = `次の動画を再生: ${next.title}`;
        }
        const left = Math.max(0, Math.ceil(remain));
        const label = view.querySelector('.zenzaNextNotice-label');
        const text = `次の動画 · あと ${left} 秒`;
        if (label.textContent !== text) {
            label.textContent = text;
        }
        view.querySelector('.zenzaNextNotice-barFill').style.width =
            `${Math.max(0, Math.min(100, remain / seconds * 100))}%`;
        view.classList.toggle('is-credit', !!player.isSupporterCreditActive);
    },
    _createNextVideoNotice() {
        const view = document.createElement('div');
        view.className = 'zenzaNextNotice';
        view.setAttribute('role', 'button');
        view.tabIndex = 0;
        view.innerHTML = '<div class="zenzaNextNotice-body"><div class="zenzaNextNotice-thumb"></div>' +
            '<div class="zenzaNextNotice-text"><div class="zenzaNextNotice-label"></div><div class="zenzaNextNotice-title"></div></div></div>' +
            '<div class="zenzaNextNotice-bar"><div class="zenzaNextNotice-barFill"></div></div>' +
            '<button type="button" class="zenzaNextNotice-close" title="この動画では出さない" aria-label="閉じる">✕</button>';
        const go = (e) => {
            e.stopPropagation();
            e.preventDefault();
            this._hideNextVideoNotice();
            this.playNextVideo({ eventType: 'playlist' });
        };
        view.addEventListener('click', go);
        view.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') {
            go(e);
        } });
        view.querySelector('.zenzaNextNotice-close').addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            this._nextNoticeDismissed = this._requestId;
            this._hideNextVideoNotice();
        });
        for (const type of ['mousedown', 'dblclick', 'wheel', 'contextmenu']) {
            view.addEventListener(type, e => e.stopPropagation());
        }
        return view;
    },
    /**
     * Task1148: 乗せた時、見出しをボタンの説明（ショートカットキー付き）にそろえ、
     * ふきだしが画面の左右からはみ出さないようにずらす。
     */
    _placeVideoPreviewPop(button) {
        const pop = button.querySelector(':scope > .videoPreviewPop');
        if (!pop) {
            return;
        }
        const tip = button.querySelector(':scope > .tooltip, .tooltip');
        const label = (tip?.textContent || '').trim();
        const labelEl = pop.querySelector('.videoPreviewPop-label');
        if (labelEl.textContent !== label) {
            labelEl.textContent = label;
        }
        pop.style.setProperty('--pop-shift', '0px');
        const rect = pop.getBoundingClientRect();
        const view = button.ownerDocument.documentElement.clientWidth || window.innerWidth;
        const margin = 8;
        let shift = 0;
        if (rect.left < margin) {
            shift = margin - rect.left;
        }
        else if (rect.right > view - margin) {
            shift = view - margin - rect.right;
        }
        pop.style.setProperty('--pop-shift', `${Math.round(shift)}px`);
    },
    _hideNextVideoNotice() {
        const view = this._nextNotice;
        this._nextNotice = null;
        try {
            view?.remove();
        }
        catch (_) { /* noop */ }
    },
    /**
     * Task1140: 前後ボタン（プレイリスト・シリーズ）。プレイリストに前後の動画が無い時は is-playlist…Available を外して
     * グレーにし、乗せた時の説明にサムネイルとタイトルを出す。
     */
    _updatePlaylistNeighbourButtons() {
        const view = this._view;
        if (!view || typeof view.toggleClass !== 'function') {
            return;
        }
        const props = this._playerConfig?.props || {};
        const prev = this._playlist?.peekNeighbourItem?.(-1) || null;
        const next = this._playlist?.peekNeighbourItem?.(1) || null;
        const info = this._videoInfo;
        const seriesPrev = info?.prevVideo || null, seriesNext = info?.nextVideo || null;
        const thumbOf = (v) => {
            const t = v?.thumbnail;
            const url = typeof t === 'string' ? t : (t?.middleUrl || t?.url || t?.listingUrl || '');
            return typeof url === 'string' && /^https:\/\//.test(url) ? url : '';
        };
        const key = JSON.stringify([prev?.watchId, next?.watchId, seriesPrev?.id, seriesNext?.id,
            !!props['playlist.prevNextOnlyWhilePlaylist']]);
        if (this._neighbourKey === key) {
            return;
        }
        view.toggleClass('is-playlistPrevAvailable', !!prev);
        view.toggleClass('is-playlistNextAvailable', !!next);
        view.toggleClass('is-prevNextOnlyWhilePlaylist', !!props['playlist.prevNextOnlyWhilePlaylist']);
        const root = typeof document !== 'undefined' ?
            document.querySelector('.zenzaVideoPlayerDialog .videoControlBar') : null;
        if (!root) {
            return;
        }
        this._neighbourKey = key;
        // Task1148: ボタンの説明（.tooltip）は上級者設定のショートカットキーの表示に任せ、動画は別の
        // ふきだし（.videoPreviewPop）に出す。以前は説明の文字を動画で上書きしてキーの表示が消えていた。
        const fill = (selector, item) => {
            const button = root.querySelector(`.controlButton${selector}`);
            if (!button) {
                return;
            }
            let pop = button.querySelector(':scope > .videoPreviewPop');
            if (!pop) {
                pop = document.createElement('div');
                pop.className = 'videoPreviewPop';
                pop.setAttribute('aria-hidden', 'true');
                pop.innerHTML = '<img class="videoPreviewPop-thumb" alt=""><span class="videoPreviewPop-label"></span>' +
                    '<span class="videoPreviewPop-title"></span><i class="videoPreviewPop-arrow"></i>';
                button.append(pop);
            }
            if (button.dataset.videoPreviewBound !== '1') {
                button.dataset.videoPreviewBound = '1';
                button.addEventListener('mouseenter', () => this._placeVideoPreviewPop(button));
            }
            const thumb = pop.querySelector('.videoPreviewPop-thumb');
            if (item?.thumbnail) {
                if (thumb.getAttribute('src') !== item.thumbnail) {
                    thumb.src = item.thumbnail;
                }
                thumb.hidden = false;
            }
            else {
                thumb.removeAttribute('src');
                thumb.hidden = true;
            }
            pop.classList.toggle('is-empty', !item);
            pop.querySelector('.videoPreviewPop-title').textContent = item ? item.title : '';
            button.classList.add('has-videoPreview');
        };
        // Task1151: 前後の動画が無い時はボタンがグレーになるので、ふきだしは出さない（is-empty）。
        fill('.prevVideo', prev);
        fill('.nextVideo', next);
        fill('.seriesPrevVideo', seriesPrev && { title: String(seriesPrev.title || seriesPrev.id), thumbnail: thumbOf(seriesPrev) });
        fill('.seriesNextVideo', seriesNext && { title: String(seriesNext.title || seriesNext.id), thumbnail: thumbOf(seriesNext) });
    },
};
//===END===
export {NicoVideoPlayerDialogNicoadEnd};
