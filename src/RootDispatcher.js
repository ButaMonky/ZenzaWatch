import {PRODUCT} from './ZenzaContext';
import {ZenzaWatch} from './ZenzaContext';
import {PopupMessage} from './util';
import {PlayerConfig} from './NicoVideoPlayerDialog';
import {Clipboard} from '../packages/lib/src/dom/Clipboard';
import {VideoSharePanel} from './VideoSharePanel';
import {ShortcutKeyEmitter} from '../packages/zenza/src/ShortcutKeyEmitter';
import {VideoHoverMenu} from './VideoHoverMenu';
import {CommentPictureInPicture} from '../packages/zenza/src/commentLayer/CommentPictureInPicture';
import {PipPageThumbnail} from '../packages/zenza/src/videoPlayer/PipPageThumbnail';
import {ScreenFilter} from '../packages/zenza/src/videoPlayer/ScreenFilter';
import {RelatedMenuOrder} from './RelatedMenuOrder';
import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';
// GENERATED FROM tools/typescript-stage1/nico-src/RootDispatcher.ts (Task965). Edit the .ts and run npm run nico:sync.
//===BEGIN===
//@require CommentPictureInPicture
//@require PipPageThumbnail
//@require RelatedMenuOrder
//@require RelatedMenuActions
//@require ShortcutKeyEmitter
//@require VideoHoverMenu
//@require VideoSharePanel
const RootDispatcher = (() => {
    let config;
    let player;
    let playerState;
    let lifetime = 0;
    let closeShare;
    let clipSource;
    class RootDispatcher {
        static initialize(dialog) {
            player = dialog;
            clipSource = undefined;
            lifetime++;
            playerState = ZenzaWatch.state.player;
            config = PlayerConfig.getInstance(config);
            config.on('update', RootDispatcher.onConfigUpdate);
            PipPageThumbnail.initialize({
                document,
                config,
                state: playerState,
                getContainer: () => dialog._nicoVideoPlayer?._videoPlayer?._body,
                getVideo: () => dialog._nicoVideoPlayer?._videoPlayer?.videoElement
            });
            player.on('command', (command, params) => {
                if (player === dialog) {
                    return RootDispatcher.execCommand(command, params);
                }
                return undefined;
            });
            player.on('open', () => {
                if (player === dialog) {
                    lifetime++;
                    clipSource = undefined;
                    closeShare?.();
                }
            });
            player.on('close', () => {
                if (player !== dialog) {
                    return;
                }
                lifetime++;
                clipSource = undefined;
                closeShare?.();
                // Task712: the video dialog is gone, so its *native* PiP must also
                // close. Stopping the comment-PiP session alone does not close it.
                // Capture ownership first: never dismiss another site's PiP window.
                const active = document.pictureInPictureElement;
                const ownVideo = player?._nicoVideoPlayer?._videoPlayer?.videoElement;
                const closeNative = !!active && active === ownVideo &&
                    active.classList?.contains('zenzaWatchVideoElement');
                CommentPictureInPicture.stop();
                PipPageThumbnail.stop();
                if (closeNative && document.pictureInPictureElement === active &&
                    typeof document.exitPictureInPicture === 'function') {
                    try {
                        Promise.resolve(document.exitPictureInPicture()).catch(error => {
                            console.warn('native picture-in-picture close failed', error);
                        });
                    }
                    catch (error) {
                        console.warn('native picture-in-picture close failed', error);
                    }
                }
            });
        }
        static toggleCommentPictureInPicture() {
            const owner = player;
            const ownerLifetime = lifetime;
            const nicoVideoPlayer = player && player._nicoVideoPlayer;
            if (!nicoVideoPlayer) {
                return;
            }
            if (!CommentPictureInPicture.isSupported()) {
                PopupMessage.alert('このブラウザはコメント付きピクチャーインピクチャーに対応していません');
                return;
            }
            CommentPictureInPicture.toggle({
                config,
                getVideo: () => player === owner && lifetime === ownerLifetime ? nicoVideoPlayer.drawableVideoElement : null,
                getViewModel: () => player === owner && lifetime === ownerLifetime ? nicoVideoPlayer.commentViewModel : null,
                onPlay: () => { if (player === owner && lifetime === ownerLifetime) {
                    owner.execCommand('play');
                } },
                onPause: () => { if (player === owner && lifetime === ownerLifetime) {
                    owner.execCommand('pause');
                } },
                // Comment PiP removes its auxiliary video before the browser may emit leave.
                onEnd: () => { if (player === owner && lifetime === ownerLifetime) {
                    PipPageThumbnail.stop();
                } }
            }).catch((err) => {
                if (player !== owner || lifetime !== ownerLifetime) {
                    return;
                }
                console.warn('comment picture-in-picture fail', err);
                PopupMessage.alert(`コメント付きピクチャーインピクチャーを開始できませんでした: ${err && err.message || err}`);
            });
        }
        static openRelatedUrl(id, original) {
            const option = RelatedMenuOrder.getOption(config.getValue(RelatedMenuOrder.OPTIONS_KEY), id);
            const context = RelatedMenuActions.makeContext(playerState.videoInfo, player.currentTime);
            const url = option.urlTemplate && ['twitter', 'tree'].includes(id) ?
                RelatedMenuActions.resolveUrl(option.urlTemplate, context).url : original;
            return RelatedMenuOrder.openUrl(id, url, option, (...args) => window.open(...args));
        }
        static execCommand(command, params) {
            let result = { status: 'ok' };
            switch (command) {
                case 'openAdvancedSettings':
                    ZenzaWatch.api.openAdvancedSettings().catch(() => PopupMessage.alert('上級者設定を開けませんでした。'));
                    return;
                case 'notifyHtml':
                    PopupMessage.notify(params, true);
                    break;
                case 'notify':
                    // Task1174: {message, journal} の形なら、履歴の種類（source）も添える
                    if (params && typeof params === 'object' && typeof params.message === 'string') {
                        PopupMessage.notify(params.message, false, params.journal);
                    }
                    else {
                        PopupMessage.notify(params);
                    }
                    break;
                case 'warning':
                    PopupMessage.warning(params);
                    break;
                case 'alert':
                    PopupMessage.alert(params);
                    break;
                case 'alertHtml':
                    PopupMessage.alert(params, true);
                    break;
                case 'copy-related-text': {
                    if (typeof params !== 'string' || !params || params.length > 655360) {
                        break;
                    }
                    const failed = () => PopupMessage.notify('コピーできませんでした。ブラウザの権限を確認してください');
                    try {
                        Promise.resolve(Clipboard.copyText(params)).then(result => {
                            if (result === false) {
                                failed();
                            }
                            else {
                                PopupMessage.notify('コピーしました');
                            }
                        }, failed);
                    }
                    catch (_) {
                        failed();
                    }
                    break;
                }
                case 'copy-video-watch-url': {
                    const info = playerState.videoInfo;
                    if (!info) {
                        break;
                    }
                    const opts = RelatedMenuOrder.getOption(config.getValue(RelatedMenuOrder.OPTIONS_KEY), 'copy-url');
                    const format = opts.copyFormat || 'url';
                    const context = {
                        videoId: info.videoId, watchId: info.watchId || info.videoId,
                        videoUrl: info.watchUrl, videoTitle: info.title,
                        currentTime: player?.currentTime || 0
                    };
                    const value = RelatedMenuOrder.formatCopy(format, context);
                    if (value) {
                        Clipboard.copyText(value);
                    }
                    break;
                }
                case 'shareNicoNext30':
                case 'shareZenzaFull':
                case 'tweet': {
                    if (command !== 'tweet') {
                        if (!params?.isTrusted || !params.eventPhase)
                            break;
                        const authorized = params instanceof MouseEvent ? VideoHoverMenu.consumeShareClick(params, command) :
                            params instanceof KeyboardEvent && ShortcutKeyEmitter.consumeSharePress(params, command);
                        if (!authorized)
                            break;
                    }
                    const info = playerState.videoInfo;
                    if (!info || !info.watchId || info.watchId !== player.watchId) {
                        break;
                    }
                    const session = lifetime;
                    const currentPlayer = () => session === lifetime && player.watchId === info.watchId && playerState.videoInfo === info
                        ? player._nicoVideoPlayer : null;
                    const getCurrentVideo = () => {
                        const displayed = currentPlayer()?.drawableVideoElement;
                        const frame = displayed && 'drawableElement' in displayed ? displayed.drawableElement : displayed;
                        return frame instanceof HTMLVideoElement ? frame : null;
                    };
                    const share = command === 'tweet' ? VideoSharePanel.open : VideoSharePanel.quick.bind(VideoSharePanel, command);
                    share(info, player.currentTime || 0, getCurrentVideo, {
                        clipSession: session,
                        config, getViewModel: () => currentPlayer()?.commentViewModel ?? null,
                        getStoryboardInterval() {
                            const model = currentPlayer() && player._view?.videoControlBar?.storyboard?.model;
                            return model?.isAvailable ? model.cellIntervalMs / 1000 : undefined;
                        },
                        getFragmentCache(video) {
                            return getCurrentVideo() === video ? currentPlayer()?.drawableVideoElement?.clipFragmentCache : undefined;
                        },
                        getCurrentHlsSource(video) {
                            if (getCurrentVideo() !== video || video.mediaKeys)
                                return undefined;
                            const displayed = currentPlayer()?.drawableVideoElement;
                            return displayed?.src;
                        },
                        getCurrentHlsRendition(video) {
                            if (getCurrentVideo() !== video)
                                return undefined;
                            const hls = currentPlayer()?.drawableVideoElement?.hls;
                            return hls?.levels[hls.currentLevel];
                        },
                        getCurrentFileSource(video) {
                            // HLS wrappers display a different, MediaSource-backed element.
                            const displayed = currentPlayer()?.drawableVideoElement;
                            if (displayed !== video || getCurrentVideo() !== video)
                                return undefined;
                            return video.srcObject instanceof Blob ? video.srcObject : video.src || video.currentSrc;
                        },
                        getThumbnail(host, seconds) {
                            if (!currentPlayer() || !info.watchId) {
                                return undefined;
                            }
                            const board = player._view?.videoControlBar?.storyboard;
                            if (!board)
                                return undefined;
                            if (!clipSource || clipSource.board !== board || clipSource.watchId !== info.watchId) {
                                clipSource = { board, watchId: info.watchId, draw: board.createClipPreviewSource(info.watchId) };
                            }
                            return clipSource.draw(host, seconds);
                        },
                        seekCurrentVideo(video, seconds) {
                            const displayed = currentPlayer()?.drawableVideoElement;
                            if (!displayed || getCurrentVideo() !== video) {
                                return false;
                            }
                            displayed.currentTime = seconds;
                            return true;
                        }
                    });
                    closeShare = VideoSharePanel.close;
                    break;
                }
                // Task 060: 関連メニュー(RelatedInfoMenu、VideoInfoPanel.js内)の
                // 「ニコニ広告で宣伝」「twitterの反応を見る」「親作品・コンテンツ
                // ツリー」と同じURLをキーボードショートカットからも開けるように
                // する。URLの組み立て方はRelatedInfoMenu._onCommand()の該当箇所と
                // 完全に同じにしてあり、そちら側のコード・挙動は一切変更していない
                // （あちらはクリック時にそのパネルが持つ動画IDから作るのに対し、
                // こちらは現在再生中の動画のplayerState.videoInfo.videoIdから作る、
                // という参照元が違うだけ）。
                case 'open-uad': {
                    const info = playerState.videoInfo;
                    const uadVideoId = info && (info.watchId || info.videoId);
                    if (!uadVideoId) {
                        break;
                    }
                    const uadUrl = `//nicoad.nicovideo.jp/video/publish/${uadVideoId}?frontend_id=6&frontend_version=0&zenza_watch`;
                    RootDispatcher.openRelatedUrl('ad', uadUrl);
                    break;
                }
                case 'open-twitter-hash': {
                    const hashVideoId = playerState.videoInfo && playerState.videoInfo.videoId;
                    if (!hashVideoId) {
                        break;
                    }
                    RootDispatcher.openRelatedUrl('twitter', `https://twitter.com/hashtag/${hashVideoId}`);
                    break;
                }
                case 'open-parent-video': {
                    const parentVideoId = playerState.videoInfo && playerState.videoInfo.videoId;
                    if (!parentVideoId) {
                        break;
                    }
                    RootDispatcher.openRelatedUrl('tree', `https://commons.nicovideo.jp/works/${parentVideoId}?transit_from=pcvideo_watch_contentstree&rf=nvpc&rp=watch&ra=content_tree`);
                    break;
                }
                case 'open-original-video': {
                    // Match the related menu's internal openNow route (community/mymemory only).
                    const info = playerState.videoInfo;
                    if (info && (info.isCommunityVideo || info.isMymemory) && info.videoId) {
                        player.execCommand('openNow', info.videoId);
                    }
                    break;
                }
                // Task 060: 「小」モードの位置・サイズを初期状態に戻す機能
                // （既存の.zenzaSmallModeResetButton、Task 032〜）を、キーボード
                // ショートカットからも実行できるようにする。位置・サイズの計算
                // ロジック自体は既存のボタンのクリックハンドラ内に閉じたローカル
                // 変数で実装されているため複製せず、既存ボタンをプログラム的に
                // クリックさせることで同じ処理をそのまま再利用する。
                case 'resetSmallModePosition': {
                    const resetBtn = document.querySelector('.zenzaSmallModeResetButton');
                    if (resetBtn) {
                        resetBtn.click();
                    }
                    break;
                }
                case 'export-config':
                    config.exportToFile();
                    break;
                case 'toggleConfig': {
                    config.props[params] = !config.props[params];
                    break;
                }
                case 'picture-in-picture': {
                    const owner = player;
                    const ownerLifetime = lifetime;
                    CommentPictureInPicture.stop();
                    const video = player?._nicoVideoPlayer?._videoPlayer?.videoElement ||
                        document.querySelector('.zenzaWatchVideoElement');
                    if (!video || typeof video.requestPictureInPicture !== 'function') {
                        PopupMessage.alert('この動画ではピクチャーインピクチャーを開始できません');
                        break;
                    }
                    // Keep this call synchronous with the user's click (user activation).
                    // Some Chrome/HLS paths do not deliver the non-bubbling enter event
                    // to document. Also activate the page thumbnail on confirmed success.
                    try {
                        Promise.resolve(video.requestPictureInPicture()).then(() => {
                            if (player === owner && lifetime === ownerLifetime && document.pictureInPictureElement === video) {
                                PipPageThumbnail.activate(video);
                            }
                        }, error => {
                            if (player !== owner || lifetime !== ownerLifetime) {
                                return;
                            }
                            PipPageThumbnail.stopFor(video);
                            console.warn('picture-in-picture start failed', error);
                        });
                    }
                    catch (error) {
                        console.warn('picture-in-picture start failed', error);
                    }
                    break;
                }
                // Task 070: 流れるコメントも一緒に映るPiP（もう一度実行すると閉じる）
                case 'picture-in-picture-comment':
                    RootDispatcher.toggleCommentPictureInPicture();
                    break;
                case 'toggle-comment':
                case 'toggle-showComment':
                case 'toggle-backComment':
                case 'toggle-mute':
                case 'toggle-loop':
                case 'toggle-debug':
                case 'toggle-enableFilter':
                case 'toggle-enableNicosJumpVideo':
                case 'toggle-useWellKnownPort':
                case 'toggle-bestZenTube':
                case 'toggle-autoCommentSpeedRate':
                case 'toggle-video.hls.enableOnlyRequired':
                // Task 059: ショートカットキー設定の拡張で追加した、新しい
                // トグル系ショートカット向けのcase(14件)。挙動は既存のcaseと
                // 全く同じ(configの真偽値を反転するだけの)汎用処理。
                case 'toggle-enableStoryboard':
                case 'toggle-enableStoryboardBar':
                case 'toggle-enableCommentPanel':
                case 'toggle-enableCommentPanelAutoScroll':
                case 'toggle-enableHeatMap':
                case 'toggle-enableAdDecoration':
                case 'toggle-autoPlay':
                case 'toggle-continueNextPage':
                case 'toggle-autoZenTube':
                case 'toggle-enableDblclickClose':
                case 'toggle-smallModeAspectLock':
                case 'toggle-enableFullScreenOnDoubleClick':
                case 'toggle-removeNgMatchedUser':
                case 'toggle-enableCommentPreview':
                // Task 074: 音声の自動調整
                case 'toggle-audio.autoAdjust':
                // Task 080: 動画の最後の「提供」画面
                case 'toggle-supporterCredit.enable':
                    command = command.replace(/^toggle-/, '');
                    config.props[command] = !config.props[command];
                    if (command === 'supporterCredit.enable') {
                        PopupMessage.notify(`提供画面の表示: ${config.props[command] ? 'ON' : 'OFF'}`);
                    }
                    break;
                // Task1168: 音量を自動でそろえる・手で上げる（「画」メニュー・ショートカット）
                case 'update-audio.autoAdjustMode':
                    if (['both', 'down', 'up'].includes(params)) {
                        config.props['audio.autoAdjustMode'] = params;
                    }
                    break;
                case 'update-audio.targetLoudness':
                case 'update-audio.manualBoost': {
                    const key = command.replace(/^update-/, '');
                    const [lo, hi] = { 'audio.targetLoudness': [-24, -5], 'audio.manualBoost': [1, 3] }[key] || [0, 0];
                    const v = Number(params);
                    if (isFinite(v)) {
                        config.props[key] = Math.min(hi, Math.max(lo, v));
                    }
                    break;
                }
                case 'audioManualBoostUp':
                case 'audioManualBoostDown': {
                    const now = Number(config.props['audio.manualBoost']) || 1;
                    const next = Math.round(Math.min(3, Math.max(1, now + (command === 'audioManualBoostUp' ? 0.1 : -0.1))) * 100) / 100;
                    config.props['audio.manualBoost'] = next;
                    PopupMessage.notify(`音量を手で上げる: ${Math.round(next * 100)}%`);
                    break;
                }
                case 'baseFontFamily':
                case 'baseChatScale':
                case 'enableFilter':
                case 'update-enableFilter':
                case 'screenMode':
                case 'update-screenMode':
                case 'update-sharedNgLevel':
                case 'update-commentSpeedRate':
                case 'update-fullscreenControlBarMode':
                    command = command.replace(/^update-/, '');
                    if (config.props[command] === params) {
                        break;
                    }
                    config.props[command] = params;
                    break;
                case 'nop':
                    break;
                case 'echo':
                    window.console.log('%cECHO', 'font-weight: bold;', { params });
                    PopupMessage.notify(`ECHO: 「${typeof params === 'string' ? params : JSON.stringify(params)}」`);
                    break;
                default:
                    // Task 077: 画面フィルター（toggle-screenFilter.* / screenFilter-*）
                    if (typeof command === 'string' && /^(toggle-)?screenFilter[.-]/.test(command)) {
                        const message = ScreenFilter.execCommand(command, params);
                        message && PopupMessage.notify(message);
                        break;
                    }
                    ZenzaWatch.emitter.emit(`command-${command}`, command, params);
                    window.dispatchEvent(new CustomEvent(`${PRODUCT}-command`, { detail: { command, params, param: params } }));
            }
            return result;
        }
        static onConfigUpdate(key, value) {
            switch (key) {
                case 'enableFilter':
                    playerState.isEnableFilter = value;
                    break;
                case 'backComment':
                    playerState.isBackComment = !!value;
                    break;
                case 'showComment':
                    playerState.isShowComment = !!value;
                    break;
                case 'loop':
                    playerState.isLoop = !!value;
                    break;
                case 'mute':
                    playerState.isMute = !!value;
                    break;
                case 'debug':
                    playerState.isDebug = !!value;
                    PopupMessage.notify('debug: ' + (value ? 'ON' : 'OFF'));
                    break;
                case 'sharedNgLevel':
                    playerState.sharedNgLevel = value;
                    break;
                case 'screenMode':
                    playerState.screenMode = value;
                    break;
                case 'playbackRate':
                    playerState.playbackRate = value;
                    break;
            }
        }
    }
    return RootDispatcher;
})();
//===END===
export {
  RootDispatcher
};
