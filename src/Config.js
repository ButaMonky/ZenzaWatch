const PRODUCT = 'ZenzaWatch';
import { DataStorage } from '../packages/lib/src/infra/DataStorage';
import { buildDefaultKeyConfig } from '../packages/zenza/src/ShortcutActions';
import { ZenzaCommentHistorySettings } from '../packages/comment-history/src/generated/ZenzaCommentHistorySettings.generated.js';
import { CommentDisplayBudget } from '../packages/zenza/src/commentLayer/CommentDisplayBudget';
import { RelatedMenuActions } from '../packages/zenza/src/menu/RelatedMenuActions';
import { RelatedMenuOrder } from './RelatedMenuOrder';
import { ScreenshotFileName } from './ScreenshotFileName';
import { UiVisibilityRegistry } from './UiVisibilityRegistry';
import { SceneSearchPreferences } from '../packages/zenza/src/sceneSearch/SceneSearchPreferences';
import { NgCompositeRules } from './NgCompositeRules';
const location = { host: 'www.nicovideo.jp', search: '' };
const navigator = {};
const window = { console: console };
// let console = window.console;
import { ShareClipPreferences } from './ShareClipPreferences';
//===BEGIN===
//@require ../packages/lib/src/infra/StorageWriter.js
//@require ../packages/lib/src/infra/objUtil.js
//@require ../packages/lib/src/infra/DataStorage.js
//@require buildDefaultKeyConfig
//@require ZenzaCommentHistorySettings
//@require CommentDisplayBudget
//@require RelatedMenuActions
//@require RelatedMenuOrder
//@require ScreenshotFileName
//@require SceneSearchPreferences
//@require UiVisibilityRegistry
//@require NgCompositeRules
//@require ShareClipPreferences
const Config = (() => {
    const DEFAULT_CONFIG = {
        "externalLinks.enabled": true, "externalLinks.siteMode": "all", "externalLinks.sites": "", "externalLinks.excludedSites": "", "externalLinks.displayMode": "inline", "externalLinks.size": "small", "externalLinks.redirects": false, "externalLinks.textIds": false, "externalLinks.prefixes": "sm\nnm\nso\nss", "externalLinks.preflight": "off", "externalLinks.consoleLog": false,
        debug: false,
        volume: 0.3,
        showComment: true,
        autoPlay: true,
        'autoPlay:ginza': true,
        'autoPlay:others': true,
        enableResume: false,
        'resume.recordEnabled': true,
        'resume.clearOnComplete': true,
        'bookmark.showToolbarButton': true,
        'bookmark.showVideoThumbnails': true,
        'bookmark.showScenePreviews': true,
        'bookmark.showStats': true,
        'bookmark.layout': 'side', // 保存一覧の配置（list / table / cards / side）
        'bookmark.sort': 'updated:desc', // 並べ替え（項目:向き）
        'bookmark.panelWidth': 1100,
        'bookmark.thumbnailWidth': 144,
        'bookmark.titleFontSize': 15,
        'bookmark.titleLines': 1,
        'abRepeat.enabled': true,
        // Task1187: いいね・ニコられた・あとで見る・視聴履歴の記録（nico-src/RecordsSync.ts・RecordsPanel.ts）
        'records.like.enabled': true,
        'records.nicoru.enabled': true,
        'records.watchLater.enabled': true,
        'records.history.enabled': true,
        'records.like.interval': 60, // 定期取得の間隔（分）。0 = 定期取得しない
        'records.watchLater.interval': 180,
        'records.history.interval': 60,
        'records.startDelay': 15, // ページを開いてから最初に確認するまで（秒）
        'records.visibleOnly': false,
        'records.refreshOnOpen': 5, // 開いた時、これより古ければ取得し直す（分）。-1 = しない
        'records.likesOlder.showButton': true,
        'records.likesOlder.autoRestore': true, // 途中で止まった分を、次に開いたページで自動で戻す
        'records.likesOlder.max': 1000, // 一時的に解除する件数の上限
        'records.likesOlder.interval': 1000, // 解除・いいねし直しの間隔（ms）
        'records.nicoru.pages': 10, // 1回に取得するページ数（1ページ100件）
        'records.history.recordLocal': true,
        'records.history.limit': 0, // 0 = 無制限
        'records.like.showTab': true,
        'records.nicoru.showTab': true,
        'records.watchLater.showTab': true,
        'records.history.showTab': true,
        'records.defaultTab': 'last',
        'records.lastTab': 'like',
        'records.layout': 'side', // 一覧の配置（list / table / cards / side）
        'records.like.sort': 'at:desc', // 並べ替え（項目:向き）。タブごとに覚える
        'records.nicoru.sort': 'at:desc',
        'records.watchLater.sort': 'at:desc',
        'records.history.sort': 'at:desc',
        'records.openMode': 'player',
        'records.closeOnOpen': false,
        'records.confirmRemove': true,
        'records.showGone': true,
        'records.showNumber': true,
        'records.messageMode': 'show',
        'records.showResume': true,
        'records.showThumbnail': true,
        'records.showStats': true,
        'records.showLiked': true,
        'records.showOwner': true,
        'records.dateFormat': 'absolute',
        'records.panelWidth': 1100,
        'records.thumbnailWidth': 144,
        'records.titleFontSize': 15,
        'records.titleLines': 1,
        loop: false,
        mute: false,
        screenMode: 'normal',
        'screenMode:ginza': 'normal',
        'screenMode:others': 'normal',
        autoFullScreen: false,
        autoCloseFullScreen: true, // 再生終了時に自動でフルスクリーン解除するかどうか
        continueNextPage: false, // 動画再生中にリロードやページ切り替えしたら続きから開き直す
        backComment: false, // 全画面・ワイド表示でコメントを映像の上に全域表示
        autoPauseCommentInput: true, // コメント入力時に自動停止する
        sharedNgLevel: 'MID', // NG共有の強度 NONE, LOW, MID, HIGH, MAX
        enablePushState: true, // ブラウザの履歴に乗せる
        'historyExtension.enable': true, // Task1046 の旧キー（Task1047 以降は extensionIntegration.nicotubeSaver。OFF にしていた人はニコつべSaver 連携も OFF のまま）
        // Task1047: 外部のブラウザ拡張機能との連携（nico-src/ExtensionIntegrations.ts）
        'extensionIntegration.enable': true, // 外部連携の全体
        'extensionIntegration.nicotubeSaver': true, // ニコつべSaver
        enableHeatMap: true,
        // Original-page still image shown while native/comment PiP plays.
        pipPageThumbnail: true,
        // 'smart' prefers clean img.cdn OGP, otherwise player; 'legacy' preserves OGP first.
        pipPageThumbnailSource: 'smart',
        enableCommentPreview: false,
        enableAutoMylistComment: false, // マイリストコメントに投稿者を入れる
        menuScale: 1.0,
        enableTogglePlayOnClick: false, // 画面クリック時に再生/一時停止するかどうか
        enableDblclickClose: true, //
        smallModeOffsetX: 0, // 画面モード「小」の位置オフセットX(px)。ドラッグで動かした位置を記憶する
        smallModeOffsetY: 0, // 画面モード「小」の位置オフセットY(px)
        smallModeWidth: 0, // 画面モード「小」の幅(px)。0 = 既定値(SIDE_PLAYER_WIDTH)を使用
        smallModeHeight: 0, // 画面モード「小」の高さ(px)。0 = 既定値(SIDE_PLAYER_HEIGHT)を使用
        smallModeAspectLock: false, // 画面モード「小」のリサイズ時にアスペクト比を固定するか
        enableFullScreenOnDoubleClick: true,
        storyboardCacheMaxMB: 128, // Compressed disk cache MiB; not decoded RAM.
        storyboardCacheDays: 7, // Idle retention days.
        savedSceneFetch: true, // Fetch only visible missing saved-scene images.
        enableStoryboard: true, // シークバーサムネイル関連
        enableStoryboardBar: false, // シーンサーチ
        // Task926: Original PopupMessage hues (#0c0 / #c00), stored as six-digit HEX.
        'popup.notifyColor': '#00cc00',
        'popup.alertColor': '#cc0000',
        'popup.warningColor': '#cc6600',
        // Task1052: 診断（上級者向け）。不具合調査用の詳細ログをコンソールへ出す。全体スイッチは初期 OFF。
        'diagnostics.console.enabled': false,
        'diagnostics.console.errors': true,
        'diagnostics.console.startup': true,
        'diagnostics.console.player': true,
        'diagnostics.console.network': true,
        'diagnostics.console.notifications': true,
        'diagnostics.console.settings': true,
        'diagnostics.console.events': false,
        'diagnostics.console.performance': true,
        'diagnostics.console.intervalSec': 30,
        'notificationHistory.enabled': true,
        'notificationHistory.commentText': true,
        'notificationHistory.level.info': true,
        'notificationHistory.level.success': true,
        'notificationHistory.level.warning': true,
        'notificationHistory.level.error': true,
        'notificationHistory.record.general': true,
        'notificationHistory.record.player': true,
        'notificationHistory.record.comment': true,
        'notificationHistory.record.like': true,
        'notificationHistory.record.mylist': true,
        'notificationHistory.record.playlist': true,
        'notificationHistory.record.search': true,
        'notificationHistory.record.storyboard': true,
        'notificationHistory.record.tags': true,
        'notificationHistory.record.tagEdit': true, // Task1174: タグの追加・削除（成功）を通知して履歴に残す
        'notificationHistory.record.advertising': false,
        'notificationHistory.record.nicoadEnd': true, // Task1040: 動画の最後のニコニ広告一覧の取得エラー
        'notificationHistory.record.related': true,
        'notificationHistory.record.network': true,
        'notificationHistory.record.system': true,
        // Task1036: 仕様変更の疑い・スクリプトエラー・コメント操作の失敗、上限件数と保存期間。
        'notificationHistory.record.specChange': true,
        'notificationHistory.record.scriptError': true,
        'notificationHistory.record.commentAction': true,
        'notificationHistory.maxRecords': 5000,
        'notificationHistory.maxAgeDays': 90,
        'popup.backgroundTransparency': 0, // Shared background transparency: 0% opaque, 100% clear.
        videoInfoPanelTab: 'videoInfoTab',
        fullscreenControlBarMode: 'auto', // 'always-show' 'always-hide'
        // Task973: Small mode shows controls on pause by default; fullscreen stays hidden.
        'controlBar.showOnPause.small': true,
        'controlBar.showOnPause.fullscreen': false,
        // Mouse-initiated toolbar visibility keeps the previous defaults.
        'controlBar.hideAfterSeconds.small': 3,
        'controlBar.hideAfterSeconds.fullscreen': 0.4,
        // Ordinary editable example. Saved lists (including []) override this default.
        'relatedMenu.customLinks': [{
                id: 'example-nicochart',
                label: 'ニコチャートで開く',
                url: 'https://www.nicochart.jp/watch/{videoId}',
                enabled: true,
                openInNewTab: true
            }],
        'relatedMenu.order': [], // Empty = original seven items, then links and registered actions
        'relatedMenu.hiddenItems': [], // Per-row display visibility, without deleting actions
        'relatedMenu.builtinOptions': {}, // Optional labels/open modes/copy format for standard items
        // Optional UI visibility defaults are maintained in UiVisibilityRegistry.
        // Task 063: 以前は`forceEnable`という名前でここに定義されていたが、
        // 実際にコードから読まれていたのは`forceEconomy`という別の名前だった
        // （HoverMenu.js・initializer.jsの2箇所）。このキー自体がDEFAULT_CONFIGに
        // 存在しなかったため、エコノミーモードで強制的に開く機能は常にfalse扱いで
        // 一度も動作していなかった。正しい名前で復活させた（上級設定監査で発見）。
        forceEconomy: false, // 動画を強制的にエコノミーモードで開く(HoverMenu.js/initializer.jsが参照)
        // NG設定
        enableFilter: true,
        wordFilter: '',
        wordRegFilter: '',
        wordRegFilterFlags: 'i',
        userIdFilter: '',
        userIdWhitelist: '', // Task1131: NGホワイトユーザー（NGに関係なく表示するユーザーID、1行に1つ）
        commandFilter: '',
        removeNgMatchedUser: false, // NGにマッチしたユーザーのコメント全部消す
        'ngComposite.rules': [], // 上級者向け複合NG・置換（初期状態は既存挙動のまま）
        // Task1156: 複合NG v2 の新しい計算（packages/ng-rules）を使う。試験中のため初期オフ
        'ngComposite.engineV2': false,
        // Task1159: NGのプリセット（ルール集・ことば集・プリセット）。null はまだ作っていない（最初に開いた時に作る）
        'ngComposite.store': null,
        'ngComposite.history': [],
        // Task1159: タグでプリセットを自動で切り替える（1行に「プリセット名: タグ タグ」。上の行ほど優先）
        'ngComposite.presetTags': '',
        'filter.fork0': true, // 通常コメント
        'filter.fork1': true, // 投稿者コメント
        'filter.fork2': true, // かんたんコメント
        'filter.fork3': true, // AIキャラクターコメント
        'filter.defaultThread': true, // 通常コメント
        'filter.ownerThread': true, // 投稿者コメント
        'filter.communityThread': true, // チャンネルコメント / コミュニティコメント
        'filter.nicosThread': true, // ニコスクリプトコメント
        'filter.easyThread': true, // かんたんコメント
        'filter.aiThread': true, // AIキャラクターコメント
        'filter.extraDefaultThread': true, // ***extra-default
        'filter.extraOwnerThread': true, // ***extra-owner
        'filter.extraCommunityThread': true, // 引用コメント
        'filter.extraNicosThread': true, // ***extra-nicos
        'filter.extraEasyThread': true, // 引用かんたんコメント
        videoTagFilter: '',
        videoOwnerFilter: '',
        'sharedVideoNg.enabled': true, // Task1191: ニコニコランキングNG と共有する NG 動画の一覧を使う
        enableCommentPanel: true,
        enableCommentPanelAutoScroll: true,
        // Task1043: 投稿者の ▶ に出す「動画のみ」「ショートのみ」ボタンの形 row=名前の下の段の中央（既定）/ stack=右に縦2段 / square=四角 / shape=横長と縦長 / below=▶ の下 / off=出さない
        'videoInfo.ownerVideoKindsStyle': 'row',
        'commentPanel.nicoruStyle': 'dark', // Task1039: ニコるの見た目 dark=公式ダークモード / light=公式ライトモード / legacy=旧式
        commentSpeedRate: 1.0,
        autoCommentSpeedRate: false,
        playlistLoop: false,
        // Task974: rolling single-video accumulation, not a bulk-import truncation cap.
        'playlist.maxItems': 3000,
        // Task1139: 再生した動画をプレイリストへ入れる（今まで通り）。オフにすると見ただけでは入らない
        'playlist.addWatchedVideo': true,
        // Task1139: 連続再生中でも、マイリスト・シリーズ・投稿動画・検索などを読み込んだら置き換える（オフなら今まで通り追加）
        'playlist.replaceOnLoad': false,
        // Task1140: 前後の動画ボタンを連続再生中だけ出す（オフなら常に出す）
        'playlist.prevNextOnlyWhilePlaylist': false,
        // Task1140: 連続再生中、次の動画の案内を動画の右下に出す秒数（0 なら出さない）
        'playlist.nextNotice.seconds': 10,
        // Task1141: 同じブラウザで開いた ZenzaWatch どうしでプレイリストを共有する（オンのタブどうしだけ）
        'playlist.shareAcrossTabs': false,
        // Task1028: On by default. Users who turned it off keep their stored choice;
        // the runtime still refuses to prefetch while the data saver is on.
        'playlist.prefetchAhead.enabled': true,
        'playlist.prefetchAhead.sourcePlaylist': true,
        'playlist.prefetchAhead.sourceRelated': false,
        'playlist.prefetchAhead.sourceDescription': false,
        'playlist.prefetchAhead.order': 'playlist,related,description',
        'playlist.prefetchAhead.window': 5,
        'playlist.prefetchAhead.cacheMB': 128,
        'playlist.prefetchAhead.pacingMs': 0,
        'playlist.prefetchAhead.companions': true,
        'playlist.prefetchAhead.showMark': true,
        'playlist.prefetchAhead.notifyReady': false,
        'playlist.prefetchAhead.notifyHit': false,
        'playlist.prefetchAhead.notifyMiss': false,
        'playlist.prefetchAhead.notify': 'journal',
        // Task1029: 先読みとウォームスワップの判断経過をコンソールへ細かく出す（調査用）。
        'playlist.prefetchAhead.consoleLog': false,
        // Task1055: 先読みを止める条件は、どれも選んだ時だけ（初期値は先読みする）。
        'playlist.prefetchAhead.skipWhenLoop': false,
        'playlist.prefetchAhead.skipWhenPaused': false,
        'playlist.prefetchAhead.skipWhenDataSaver': false,
        enableAdDecoration: true, // プレイリストに広告の金冠・銀冠枠を表示する(Task 054)
        // Task 055: デバッグ用。読み込み済みの全動画について、都度サーバーへ
        // 問い合わせ直して広告装飾の表示がズレていないか確認し、コンソールへ
        // 出力する（重い処理なので既定はOFF。デバッグモード時のみ設定に表示）。
        debugCheckAdDecoration: false,
        commentLanguage: 'ja-jp',
        baseFontFamily: '',
        baseChatScale: 1.0,
        baseFontBolder: true,
        cssFontWeight: 'bold',
        allowOtherDomain: true,
        overrideWatchLink: false, // すべての動画リンクをZenzaWatchで開く
        'overrideWatchLink:allowPropagation': false, // Opt-in cooperation with read-marker scripts
        'overrideWatchLink:others': false, // すべての動画リンクをZenzaWatchで開く
        speakLark: false, // 一発ネタのコメント読み上げ機能. 飽きたら消す
        speakLarkVolume: 1.0, // 一発ネタのコメント読み上げ機能. 飽きたら消す
        // enableCommentLayoutWorker: true, // コメントの配置計算を一部マルチスレッド化(テスト中)
        enableSingleton: false,
        // 無料期間の過ぎた動画と同じのがdアニメにあったら、
        // コメントはそのままに映像だけ持ってくる (当然ながらdアニメ加入は必要)
        loadLinkedChannelVideo: false,
        commentLayerOpacity: 1.0, //
        'commentLayer.textShadowType': '', // フォントの修飾タイプ
        'commentLayer.enableSlotLayoutEmulation': false,
        // Task 206: 同時に表示を開始できるコメント数（取得件数とは別。表示中は寿命まで消さない）
        'commentLayer.maxDisplayComment': CommentDisplayBudget.DEFAULT,
        'commentLayer.protectCA': true,
        'commentLayer.mineBorder': true, // Task1161: 自分のコメントに黄色い枠を付ける（大百科 2641）
        'commentLayer.nicoruBorder': true, // Task1162: ニコったコメントに橙の枠を付ける
        'commentLayer.motionFrameRate': 'auto',
        'commentLayer.denseFrameRate': '30',
        'commentLayer.ownerCommentShadowColor': '#008800', // 投稿者コメントの影の色
        'commentLayer.easyCommentOpacity': 0.5, // かんたんコメントの透明度
        'commentLayer.aiCommentOpacity': 0.5, // かんたんコメントの透明度
        'officialLaunch.button': true,
        'officialLaunch.side': 'left',
        'officialLaunch.continueTime': true,
        'officialLaunch.restoreOnFailure': true,
        ...ShareClipPreferences.defaults,
        overrideGinza: false, // 視聴ページでも公式プレイヤーの代わりに起動する（Task1030 で復活。任意）
        // Task1077: 「公式の視聴ページでZenzaWatchを優先」の下の設定（nico-src/initializer.ts の createOfficialPlaybackGuard）
        'overrideGinza.officialPlayer': 'manual', // manual: 開いた時に止め、公式の再生ボタンを押した時だけ再生 / block: 押しても再生しない
        'overrideGinza.followNavigation': true, // 公式の画面で別の動画へ移ったら Zenza も切り替える
        'overrideGinza.openOnNavigation': true, // ページを読み込まずに視聴ページへ移ったら Zenza で開く
        'overrideGinza.shorts': true, // ショート動画のページでも Zenza で開く
        'overrideGinza.resumeOnClose': false, // Zenza を閉じたら公式で同じ所から続きを再生
        enableGinzaSlayer: false, // まだ実験中
        lastPlayerId: '',
        playbackRate: 1.0,
        // Task1029: Video Speed Controller などの拡張機能が <video>.playbackRate を
        // 直接書き換えたとき、その値を利用者の意図として受け入れる。
        // OFF にすると Zenza が自分の設定値へ戻す（従来の挙動）。
        'playbackRate.respectExternal': true,
        lastWatchId: 'sm9',
        message: '',
        enableVideoSession: true,
        videoServerType: 'dmc',
        // enableDmc: true, // 新サーバーを使うかどうか
        // autoDisableDmc: true, // smileのほうが高画質と思われる動画でdmcを無効にする
        autoDisableNew: true, // dmcのほうが高画質と思われる動画でdomandを無効にする
        dmcVideoQuality: 'auto', // 優先する画質 auto, veryhigh, high, mid, low
        domandVideoQuality: 'auto', // 優先する画質 auto, 1080p, 720, 480p, 360p, 144p
        // smileVideoQuality: 'default', // default eco
        // useWellKnownPort: false, // この機能なくなったぽい (常時true相当になった)
        // Task 063: 'video.hls.enable'と'video.hls.segmentDuration'は、コード上の
        // どこからも参照されていないことを確認したため削除した（実際にHLS切り替えの
        // 判定に使われているのは'video.hls.enableOnlyRequired'のみ）。
        'video.hls.enableOnlyRequired': true, // hlsが必須の動画だけ有効化する
        enableNicosJumpVideo: true, // @ジャンプのジャンプ先の動画をプレイリストに入れるかどうか（Task1142 で意味をはっきりさせた）
        enableNicosJumpSeek: true, // Task1142: @ジャンプの同じ動画の中の時間移動（目印へのジャンプも含む）をするかどうか
        'videoSearch.ownerOnly': false, // Task 073: 検索欄を開くたびにOFFへ戻す（VideoSearchForm）
        'videoSearch.mode': 'tag',
        'videoSearch.order': 'desc',
        'videoSearch.sort': 'playlist',
        'videoSearch.word': '',
        // Task 068: 検索パネルの絞り込み（本家の検索と同じ。0/'all'は指定なし）
        'videoSearch.f_range': 0,
        'videoSearch.l_range': 0,
        'videoSearch.genre': 'all',
        'videoSearch.selectContentType': 'long',
        // Task 072: sm〜等の動画IDを入力した時の、タグ予測と動画カードの表示方式
        //   'merged'  … A: 1つの一覧に「検索行→タグ予測→動画カード」の順でまとめる
        //   'side'    … B: 左にタグ予測、右に動画カードを並べる
        //   'delayed' … C: まずタグ予測だけ出し、入力が止まってから動画カードを追加する
        'videoSearch.videoIdSuggestMode': 'merged',
        // Search count policy: automatically count visible suggestions by default; reuse cached totals.
        // 'auto' deliberately performs extra search API requests; 'off' never requests totals.
        'videoSearch.wordCountMode': 'auto',
        // Task 072: 動画ヘッダー（タイトル・タグ欄）の表示位置（通常/大モード）
        //   'auto'            … 従来通り。動画の上に収まる時は外に、はみ出す時は動画に重ねて自動で隠す
        //   'outside'         … 常に動画の外（上）に表示。はみ出す時は画面上端に合わせてずらす（隠れない）
        //   'overlay'         … 常に動画に重ねて表示し、マウスを動かした時だけ表示（自動で隠す）
        //   'overlay-visible' … 常に動画に重ねて表示し、隠さない
        'videoHeader.position': 'auto',
        'uaa.enable': true,
        // Task 074: 本家と同じ「音声の自動調整」。動画ごとの音量差を小さくする
        // （視聴JSONの音量倍率を、ユーザーが決めた音量に掛ける）
        'audio.autoAdjust': true, // Task1168: 初期値ON（以前はOFF）。動画ごとの音の大きさをそろえる
        'audio.autoAdjustMode': 'both', // Task1168: both=上げ下げする / down=下げるだけ（本家と同じ）/ up=上げるだけ
        'audio.targetLoudness': -15, // Task1168: 目標の大きさ（LUFS、-24〜-5。Task1169 で -9 から広げた）
        'audio.manualBoost': 1, // Task1168: 音量を手で上げる（1〜3倍、すべての動画に効く）
        // Task 080: 動画の最後に流れる「提供」画面（ニコニ広告・ギフトの支援者クレジット）
        // （packages/zenza/src/videoPlayer/SupporterCredit.js）
        'supporterCredit.enable': true, // 提供画面を表示する
        'nicoadEnd.enable': true, // Task1038: 動画の最後にニコニ広告された動画を並べる
        'supporterCredit.voice': true, // 提供音声（期間ごとに変わる読み上げ）を鳴らす
        'supporterCredit.gift': true, // ギフトが落ちてくる演出を表示する
        'supporterCredit.skipInPlaylist': false, // 連続再生中は表示しない
        // Task 077: 画面フィルター（packages/zenza/src/videoPlayer/ScreenFilter.js）。
        // 全部の動画で共通の設定（動画ごとには覚えない）。値の意味・範囲は ScreenFilter.PARAMS 参照。
        // Task 080: 「使う」は廃止（標準＝OFF、それ以外は自動でON）。旧設定の移行にだけ使う
        'screenFilter.enable': true,
        // Task 080: ON/OFFショートカットで「標準」にした時の、直前の値（JSON）
        'screenFilter.saved': '',
        'screenFilter.bloom': 0,
        'screenFilter.bloomThreshold': 70,
        'screenFilter.bloomRadius': 3,
        'screenFilter.posterize': 0,
        'screenFilter.edge': 0,
        'screenFilter.edgeStyle': 'sketch',
        'screenFilter.rgbShift': 0,
        'screenFilter.grain': 0,
        'screenFilter.grainSize': 1,
        'screenFilter.scanlines': 0,
        'screenFilter.scanlineSpacing': 4,
        'screenFilter.userPresets': '', // 名前付きの色・画質調整（JSON）
        'screenFilter.showDescriptions': true,
        'screenFilter.showAdjustments': true,
        'screenFilter.renderQuality': 'normal',
        // Task1184: GPU（WebGL）で描く（使えない時は自動で今の方式）。GPU でだけ効く項目
        'screenFilter.useGpu': true,
        'screenFilter.vibrance': 0,
        'screenFilter.shadows': 0,
        'screenFilter.highlights': 0,
        'screenFilter.cas': 0,
        'screenFilter.changedOnly': false,
        'screenFilter.splitPosition': 50,
        'screenFilter.presetOrder': '',
        'screenFilter.brightness': 100, // 明るさ(%)
        'screenFilter.contrast': 100, // コントラスト(%)
        'screenFilter.saturate': 100, // 彩度(%)
        'screenFilter.sepia': 0, // 暖色(%)
        'screenFilter.hue': 0, // 色相(度)
        'screenFilter.blur': 0, // ぼかし(px)
        'screenFilter.invert': false, // 階調反転
        'screenFilter.gamma': 1.0, // ガンマ
        'screenFilter.blackLevel': 0, // 黒レベル（SVGフィルター）
        'screenFilter.whiteLevel': 0, // 白レベル（SVGフィルター）
        'screenFilter.sharpen': 0, // シャープ（SVGフィルター）
        // Task 077c: 追加した項目
        'screenFilter.temperature': 0, // 色温度（-100 青〜+100 橙）
        'screenFilter.tint': 0, // 色かぶり補正（-100 緑〜+100 赤紫）
        'screenFilter.autoLevels': false, // 自動レベル補正
        'screenFilter.vignette': 0, // 周辺減光(%)
        'screenFilter.colorize': 'none', // 着色（none/gold/sepia/blue/green）
        'screenFilter.flipH': false, // 左右反転（旧 toggle-flipH。ページを開き直すとOFFに戻る）
        'screenFilter.flipV': false, // 上下反転（旧 toggle-flipV。同上）
        'screenFilter.applyToScreenshot': true, // スクリーンショットにも反映する
        'screenFilter.applyToCommentPip': true, // P in P(コメント付き)にも反映する
        'screenshot.prefix': '', // スクリーンショットのファイル名の先頭につける文字
        'screenshot.filenameTemplate': '', // 空は従来書式。トークンでファイル名構成を指定可能
        // Task 073: 検索でプレイリストに読み込む最大件数。上級者向け設定で変更できる。
        // 100件ごとにAPIを1回呼ぶので多くするほど遅く・重くなる。推奨は1000件まで、上限5000件
        // （本家検索APIの上限。スナップショット検索に切り替わった時は1600件まで）。
        // Task 193: 初めて導入した時の値を1000件にする（設定画面の表記は変えない。変更済みの値はそのまま）。
        'search.limit': 1000,
        // Task1143: 検索欄に入れた動画IDのカードを一度に出す最大数（1〜20）
        'videoSearch.maxVideoIdCards': 5,
        // Task1153: 簡易検索の検索履歴（使う・一度に出す数＝覚える数 1〜30・動画IDだけの検索は残さない）
        'videoSearch.history.enable': true,
        'videoSearch.history.max': 10,
        'videoSearch.history.skipVideoId': true,
        //タッチパネルがある場合は null ない場合は undefined になるらしい
        //うちのデスクトップは無いのに null だが…
        'touch.enable': window.ontouchstart !== undefined,
        'touch.tap2command': '',
        'touch.tap3command': 'toggle-mute',
        'touch.tap4command': 'toggle-showComment',
        'touch.tap5command': 'screenShot',
        // Task 063: 'navi.*'(favorite/playlistButtonMode/ownerFilter/lastSearchQuery)は
        // コード上のどこからも参照されていないことを確認したため削除した。build.jsに
        // コメントアウトされたまま残る'_navi.js'（廃止された別のユーザースクリプト
        // 「Navi」向けのビルド対象）の設定の残骸と見られる。
        autoZenTube: false,
        bestZenTube: false,
        KEY_CLOSE: 27, // ESC
        KEY_RE_OPEN: 27 + 0x1000, // SHIFT + ESC
        KEY_HOME: 36 + 0x1000, // SHIFT + HOME
        KEY_SEEK_LEFT: 37 + 0x1000, // SHIFT + LEFT
        KEY_SEEK_RIGHT: 39 + 0x1000, // SHIFT + RIGHT
        // Task 065: KEY_SEEK_LEFT2 / KEY_SEEK_RIGHT2 (「カスタマイズ用の予備
        // スロット」2個のみ・秒数を変更する手段が無かった)はここから削除した。
        // 後継のCUSTOM_SEEK_1〜10(10個・秒数を自由入力可能)は、
        // packages/zenza/src/ShortcutActions.js側のbuildDefaultKeyConfig()に
        // よってKEY_CUSTOM_SEEK_1〜10の既定値(0=未設定)が自動的にここへ
        // マージされるため、このDEFAULT_CONFIGへ個別に書く必要はない。
        // 秒数側の既定値(PARAM_CUSTOM_SEEK_1〜10)は下のTask 065ブロック参照。
        // 1/60秒戻る・進む  本当は1コマ単位の移動にしたいが動画のフレームレートを取得できないため
        KEY_SEEK_PREV_FRAME: 188, // ,
        KEY_SEEK_NEXT_FRAME: 190, // .
        KEY_VOL_UP: 38 + 0x1000, // SHIFT + UP
        KEY_VOL_DOWN: 40 + 0x1000, // SHIFT + DOWN
        KEY_INPUT_COMMENT: 67, // C
        KEY_FULLSCREEN: 70, // F
        KEY_MUTE: 77, // M
        KEY_TOGGLE_COMMENT: 86, // V
        KEY_TOGGLE_LOOP: 82, // R 76, // L
        KEY_DEFLIST_ADD: 84, // T
        KEY_DEFLIST_REMOVE: 84 + 0x1000, // SHIFT + T
        KEY_TOGGLE_PLAY: 32, // SPACE
        KEY_TOGGLE_PLAYLIST: 80, // P
        KEY_SCREEN_MODE_1: 49 + 0x1000, // SHIFT + 1
        KEY_SCREEN_MODE_2: 50 + 0x1000, // SHIFT + 2
        KEY_SCREEN_MODE_3: 51 + 0x1000, // SHIFT + 3
        KEY_SCREEN_MODE_4: 52 + 0x1000, // SHIFT + 4
        KEY_SCREEN_MODE_5: 53 + 0x1000, // SHIFT + 5
        KEY_SCREEN_MODE_6: 54 + 0x1000, // SHIFT + 6
        KEY_SHIFT_RESET: 49, // 1
        KEY_SHIFT_DOWN: 188 + 0x1000, // <
        KEY_SHIFT_UP: 190 + 0x1000, // >
        KEY_NEXT_VIDEO: 74, // J
        KEY_PREV_VIDEO: 75, // K
        KEY_SCREEN_SHOT: 83, // S
        KEY_SCREEN_SHOT_WITH_COMMENT: 83 + 0x1000, // SHIFT + S
    };
    // =====================================================================
    // Task 063: モバイル(Android/iPad/CriOS=iOS版Chrome)向けの既定値上書き、
    // ここに一括でまとめてある。
    //
    // ※ZenzaWatchに専用のモバイル版UIやモバイル向けビルドは存在しない。あくまで
    // 「Tampermonkey等の拡張機能が動くモバイルブラウザでたまたま動かした場合」に、
    // 下記の設定項目だけ既定値が変わる、という程度の対応。各項目は元々デスクトップ
    // 向けの一般設定としてDEFAULT_CONFIGの上の方に定義されているが、このUA判定に
    // よって上書きされる項目だけをここに一覧化しておく（監査時にユーザーから
    // 「モバイル関連の設定が探しにくい」との指摘を受けて追加）。
    //
    //   設定名                      | 通常(デスクトップ)既定値 | モバイルでの既定値
    //   ---------------------------|--------------------------|--------------------
    //   overrideWatchLink          | false                     | true
    //   enableTogglePlayOnClick    | false                     | true
    //   autoFullScreen             | false                     | true
    //   autoCloseFullScreen        | true                      | false
    //   volume                     | 0.3                       | 1.0
    //   uaa.enable                 | true                      | false
    //
    // なお enableVideoSession もここで改めてtrueを代入しているが(表には含めず)、
    // この値自体を実際に参照している箇所がコード中に無いことを2026-09の上級設定
    // 監査で確認済み。削除するか、本来の用途（動画セッション機能自体のON/OFF）
    // として実装するかは今後の検討課題として残す。
    // =====================================================================
    if (navigator &&
        navigator.userAgent &&
        navigator.userAgent.match(/(Android|iPad;|CriOS)/i)) {
        DEFAULT_CONFIG.overrideWatchLink = true;
        DEFAULT_CONFIG.enableTogglePlayOnClick = true;
        DEFAULT_CONFIG.autoFullScreen = true;
        DEFAULT_CONFIG.autoCloseFullScreen = false;
        DEFAULT_CONFIG.volume = 1.0;
        DEFAULT_CONFIG.enableVideoSession = true;
        DEFAULT_CONFIG['uaa.enable'] = false;
    }
    // Task 059: ShortcutActions.js に登録された新しいショートカットキーの
    // 既定値(KEY_*)をここでマージする。buildDefaultKeyConfig()は、上の
    // DEFAULT_CONFIGに既に存在するキー(＝レガシーの29個のショートカット)は
    // 絶対に上書きしない設計になっているため、既存のキー割り当ては一切
    // 変更されない。新しいショートカットを追加する場合は
    // packages/zenza/src/ShortcutActions.js のSHORTCUT_ACTIONS配列に
    // エントリを足すだけでよく、ここを直接編集する必要はない。
    Object.assign(DEFAULT_CONFIG, UiVisibilityRegistry.defaults());
    // SCUI-02: add-only scene-search settings. Layout 01 preserves the old UI
    // until the user explicitly selects a different normal/fullscreen layout.
    // These are presentation preferences; no extra preview is mounted here.
    Object.assign(DEFAULT_CONFIG, {
        'sceneSearch.presentation.normal': 'follow',
        'sceneSearch.presentation.fullscreen': 'follow',
        'sceneSearch.presentation.migrationAcknowledged': false,
        'sceneSearch.layout.normal': '01',
        'sceneSearch.layout.fullscreen': '01',
        'sceneSearch.layout.linkFullscreen': false,
        'sceneSearch.seekStepSeconds': 5,
        // Discussion #6: 0 disables idle hiding; 2 seconds is the recommended default.
        'sceneSearch.idleHideSeconds': 2,
        'sceneSearch.controlsReveal': 'hover-focus',
        'sceneSearch.animation': 'subtle',
        'sceneSearch.enabled': true,
        'sceneSearch.commentListScale': 100,
        'sceneSearch.commentPreviewVisible': true,
        'sceneSearch.miniCommentVisible': true,
        'sceneSearch.commentListVisible': true,
        'sceneSearch.commentListBackgroundOpacity': 90,
        'sceneSearch.thumbnailScale': 100,
        'sceneSearch.miniCommentMode': 'flow'
    });
    Object.assign(DEFAULT_CONFIG, buildDefaultKeyConfig(DEFAULT_CONFIG));
    // Task 065: カスタムシークスロット(CUSTOM_SEEK_1〜10、
    // packages/zenza/src/ShortcutActions.js参照)の「秒数」側の既定値。
    // buildDefaultKeyConfig()が面倒を見るのはKEY_*(キー割り当て)だけなので、
    // PARAM_*(秒数、マイナス=戻る・プラス=進む)はここで個別に用意する。
    // 0 = 未設定(上級者向け設定パネルでは、キーも秒数も両方0のスロットは
    // 「追加」ボタンを押すまで非表示になる)。
    for (let i = 1; i <= 10; i++) {
        DEFAULT_CONFIG['PARAM_CUSTOM_SEEK_' + i] = 0;
    }
    Object.assign(DEFAULT_CONFIG, ZenzaCommentHistorySettings.HISTORY_PREFERENCE_DEFAULTS);
    // Task1130: 安全モード。このタブの間だけ、保存した設定を読まずにすべて既定値で動かす（不具合か設定かの切り分け用）。
    // 保存済みの設定は消さず、変更もこのタブの中だけで保存しない。URL の ?zenzaSafeMode=1 / 0、上級者設定の
    // 「安全モードで開き直す」、安全モード中の案内の「解除」で切り替える（キーは SafeModeNotice.js と共通）。
    const SAFE_MODE_KEY = 'ZenzaWatchSafeMode';
    const safeMode = (() => {
        try {
            const requested = new URLSearchParams(location.search).get('zenzaSafeMode');
            if (requested === '1') {
                sessionStorage.setItem(SAFE_MODE_KEY, '1');
            }
            if (requested === '0') {
                sessionStorage.removeItem(SAFE_MODE_KEY);
            }
            return sessionStorage.getItem(SAFE_MODE_KEY) === '1';
        }
        catch (_) {
            return false;
        }
    })();
    const memoryStorage = () => {
        const data = {};
        Object.defineProperty(data, 'removeItem', { value: (key) => { delete data[key]; } });
        Object.defineProperty(data, 'getItem', { value: (key) => Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null });
        Object.defineProperty(data, 'setItem', { value: (key, value) => { data[key] = String(value); } });
        return data;
    };
    const NG_LIST_KEYS = ['wordFilter', 'userIdFilter', 'commandFilter'];
    const config = DataStorage.create(DEFAULT_CONFIG, {
        // Import checks are intentionally independent of normal live updates.
        // Preserve legacy flat JSON backups; do not invent a new file format.
        normalizeImport: (key, value) => {
            // Task1154: NGワード・NGユーザーID・NGコマンドは、コメントのNGに登録した時に配列のまま保存されていた
            // （初期値は改行区切りの文字列）。そのまま書き出したファイルは「設定値が不正です: wordFilter」で
            // 取り込めなかったので、文字列の配列は改行でつないだ文字列として受け取る。
            if (NG_LIST_KEYS.includes(key) && Array.isArray(value) && value.every(item => typeof item === 'string')) {
                return value.join('\n');
            }
            if (['videoSearch.f_range', 'videoSearch.l_range'].includes(key) &&
                typeof value === 'string' && /^[0-9]+$/.test(value)) {
                return Number(value);
            }
            return value;
        },
        validateImport: (key, value) => {
            if (key.startsWith('shareClip.')) {
                return ShareClipPreferences.accepts(key, value);
            }
            if (key === 'storyboardCacheMaxMB') {
                return [0, 32, 64, 128, 256, 512].includes(value);
            }
            if (key === 'storyboardCacheDays') {
                return [1, 3, 7, 14, 30].includes(value);
            }
            if (key === 'savedSceneFetch') {
                return typeof value === 'boolean';
            }
            // Reject non-finite, non-integral and unknown enum values before
            // DataStorage writes any part of a settings import.
            if (key === 'sceneSearch.presentation.normal' || key === 'sceneSearch.presentation.fullscreen') {
                return ['follow', 'fixed', 'legacy'].includes(value);
            }
            if (key === 'sceneSearch.presentation.migrationAcknowledged') {
                return typeof value === 'boolean';
            }
            if (key === 'sceneSearch.layout.normal' ||
                key === 'sceneSearch.layout.fullscreen') {
                return typeof value === 'string' && /^(00|0[1-9]|10)$/.test(value);
            }
            if (key === 'sceneSearch.enabled' || key === 'sceneSearch.layout.linkFullscreen' ||
                key === 'sceneSearch.commentPreviewVisible' ||
                key === 'sceneSearch.miniCommentVisible' ||
                key === 'sceneSearch.commentListVisible') {
                return typeof value === 'boolean';
            }
            if (key === 'sceneSearch.miniCommentMode') {
                return ['flow', 'static', 'hidden'].includes(value);
            }
            if (key === 'sceneSearch.seekStepSeconds') {
                return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 600;
            }
            if (key === 'sceneSearch.idleHideSeconds') {
                return typeof value === 'number' && Number.isFinite(value) &&
                    value >= 0 && value <= 30 && Number.isInteger(value * 2);
            }
            if (key === 'sceneSearch.commentListBackgroundOpacity') {
                return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 100;
            }
            if (key === 'sceneSearch.commentListScale') {
                return typeof value === 'number' && Number.isSafeInteger(value) && value >= 100 && value <= 200;
            }
            if (key === 'sceneSearch.thumbnailScale') {
                return typeof value === 'number' && Number.isSafeInteger(value) && value >= 50 && value <= 200;
            }
            if (key === 'sceneSearch.controlsReveal') {
                return ['hover-focus', 'click', 'always'].includes(value);
            }
            if (key === 'sceneSearch.animation') {
                return ['off', 'subtle', 'full'].includes(value);
            }
            if (key.startsWith('sceneSearch.')) {
                return false;
            }
            if (key === 'ngComposite.engineV2') {
                return typeof value === 'boolean';
            }
            if (key === 'ngComposite.store') {
                const v = value;
                return v === null || (!!v && typeof v === 'object' && !Array.isArray(v) && v.version === 1 &&
                    Array.isArray(v.presets) && Array.isArray(v.rules) && Array.isArray(v.lists) && typeof v.activePresetId === 'string' &&
                    JSON.stringify(v).length <= 262144);
            }
            if (key === 'ngComposite.history') {
                return Array.isArray(value) && value.length <= 10;
            }
            if (key === 'ngComposite.presetTags') {
                return typeof value === 'string' && value.length <= 4000;
            }
            if (key === 'ngComposite.rules') {
                return typeof NgCompositeRules !== 'undefined' ? NgCompositeRules.validate(value) :
                    Array.isArray(value) && value.length === 0;
            }
            if (key === RelatedMenuActions.CONFIG_KEY) {
                return RelatedMenuActions.validateLinks(value).valid;
            }
            if (key === RelatedMenuOrder.CONFIG_KEY) {
                return RelatedMenuOrder.validateOrder(value);
            }
            if (key === RelatedMenuOrder.HIDDEN_KEY) {
                return RelatedMenuOrder.validateHiddenItems(value);
            }
            if (key === RelatedMenuOrder.OPTIONS_KEY) {
                return RelatedMenuOrder.validateOptions(value);
            }
            if (UiVisibilityRegistry.isVisibilityKey(key)) {
                return typeof value === 'boolean';
            }
            if (key === 'screenshot.filenameTemplate') {
                return ScreenshotFileName.validateTemplate(value);
            }
            if (key === 'controlBar.showOnPause.small' || key === 'controlBar.showOnPause.fullscreen') {
                return typeof value === 'boolean';
            }
            if (key === 'controlBar.hideAfterSeconds.small' || key === 'controlBar.hideAfterSeconds.fullscreen') {
                return typeof value === 'number' && Number.isFinite(value) && value >= 0.2 &&
                    value <= 10 && Math.abs(value * 10 - Math.round(value * 10)) < 0.000001;
            }
            if (key === 'commentHistory.enabled') {
                return typeof value === 'boolean';
            }
            if (key.startsWith('commentHistory.')) {
                const descriptor = ZenzaCommentHistorySettings.SETTINGS_SCHEMA.find(item => item.key === key);
                if (!descriptor) {
                    return false;
                }
                try {
                    ZenzaCommentHistorySettings.normalizeSettings({ [descriptor.name]: value });
                    return true;
                }
                catch (_) {
                    return false;
                }
            }
            const choices = {
                screenMode: ['normal', 'big', 'wide', 'small', 'sideView', '3D'],
                sharedNgLevel: ['NONE', 'LOW', 'MID', 'HIGH', 'MAX'],
                fullscreenControlBarMode: ['auto', 'always-show', 'always-hide'],
                pipPageThumbnailSource: ['smart', 'legacy'],
                'videoHeader.position': ['auto', 'outside', 'overlay', 'overlay-visible'],
                'commentPanel.nicoruStyle': ['dark', 'light', 'legacy'],
                'audio.autoAdjustMode': ['both', 'down', 'up'],
                'commentLayer.motionFrameRate': ['auto', 'adaptive', '15', '30', '60', '120'],
                'commentLayer.denseFrameRate': ['15', '30', '60'],
                'videoInfo.ownerVideoKindsStyle': ['row', 'stack', 'square', 'shape', 'below', 'off'],
                'videoSearch.videoIdSuggestMode': ['merged', 'side', 'delayed'],
                'videoSearch.wordCountMode': ['on-demand', 'auto', 'off'],
                'videoSearch.selectContentType': ['long', 'short', 'both'],
                'playlist.prefetchAhead.notify': ['off', 'journal', 'popup'],
                'playlist.prefetchAhead.order': ['playlist,related,description', 'playlist,description,related',
                    'related,playlist,description', 'related,description,playlist',
                    'description,playlist,related', 'description,related,playlist']
            };
            const name = key.startsWith('screenMode:') ? 'screenMode' : key;
            if (Object.prototype.hasOwnProperty.call(choices, name)) {
                return choices[name].includes(value);
            }
            if (key.startsWith('KEY_')) {
                return Number.isSafeInteger(value) && value >= 0;
            }
            if (key === CommentDisplayBudget.CONFIG_KEY) {
                return CommentDisplayBudget.isValidLimit(value);
            }
            if (key === 'commentLayer.protectCA' || key === 'commentLayer.mineBorder' || key === 'commentLayer.nicoruBorder') {
                return typeof value === 'boolean';
            }
            if (key === 'audio.autoAdjust') {
                return typeof value === 'boolean';
            }
            if (key === 'audio.targetLoudness') {
                return Number.isFinite(value) && value >= -24 && value <= -5;
            }
            if (key === 'audio.manualBoost') {
                return Number.isFinite(value) && value >= 1 && value <= 3;
            }
            if (key === 'playlist.maxItems') {
                return Number.isInteger(value) && value >= 1000 && value <= 10000 && value % 1000 === 0;
            }
            if (key === 'playlist.prefetchAhead.window') {
                return Number.isInteger(value) && value >= 1 && value <= 32;
            }
            if (key === 'playlist.prefetchAhead.cacheMB') {
                return Number.isInteger(value) && value >= 16 && value <= 512;
            }
            if (key === 'playlist.prefetchAhead.pacingMs') {
                return Number.isInteger(value) && value >= 0 && value <= 10000;
            }
            if (key === 'search.limit') {
                return Number.isInteger(value) && value >= 1 && value <= 5000;
            }
            if (key === 'videoSearch.maxVideoIdCards') {
                return Number.isInteger(value) && value >= 1 && value <= 20;
            }
            if (key === 'videoSearch.history.max') {
                return Number.isInteger(value) && value >= 1 && value <= 30;
            }
            if (key === 'videoSearch.history.enable' || key === 'videoSearch.history.skipVideoId') {
                return typeof value === 'boolean';
            }
            if (key === 'playlist.nextNotice.seconds') {
                return Number.isInteger(value) && value >= 0 && value <= 60;
            }
            if (['volume', 'speakLarkVolume', 'commentLayerOpacity',
                'commentLayer.easyCommentOpacity', 'commentLayer.aiCommentOpacity'].includes(key)) {
                return Number.isFinite(value) && value >= 0 && value <= 1;
            }
            if (['playbackRate', 'commentSpeedRate', 'baseChatScale', 'menuScale'].includes(key)) {
                return Number.isFinite(value) && value > 0;
            }
            if (['smallModeWidth', 'smallModeHeight'].includes(key)) {
                return Number.isFinite(value) && value >= 0;
            }
            return true;
        },
        preserveInvalidKeys: [...Object.keys(ZenzaCommentHistorySettings.HISTORY_PREFERENCE_DEFAULTS), 'screenFilter.userPresets'],
        prefix: PRODUCT,
        ignoreExportKeys: ['message', 'lastPlayerId', 'lastWatchId', 'debug'],
        readonly: !location || location.host !== 'www.nicovideo.jp',
        storage: safeMode ? memoryStorage() : localStorage
    });
    config.safeMode = safeMode;
    if (safeMode) {
        // 他のタブで保存された設定も取り込まない。
        config.refresh = async function (key) { return this.getValue(key); };
    }
    config.hasStoredValue = function (key) {
        try {
            const text = this.storage[this.getStorageKey(key)];
            if (typeof text !== 'string') {
                return false;
            }
            const value = JSON.parse(text);
            return Object.prototype.hasOwnProperty.call(this.default, key) &&
                typeof value === typeof this.default[key] && this.options.validateImport(key, value);
        }
        catch (_) {
            return false;
        }
    };
    config.resolveSceneSearch = function () {
        return typeof SceneSearchPreferences === 'undefined' ? null :
            SceneSearchPreferences.resolve(key => this.getValue(key), key => this.hasStoredValue(key));
    };
    config.persistSceneSearchSelection = function (values) {
        if (this.readonly) {
            throw new Error('設定は読み取り専用です');
        }
        const entries = Object.entries(values).map(([key, value]) => {
            if (!key.startsWith('sceneSearch.') || !Object.prototype.hasOwnProperty.call(this.default, key) ||
                typeof value !== typeof this.default[key] || !this.options.validateImport(key, value)) {
                throw new TypeError('無効なシーンサーチ設定: ' + key);
            }
            const storageKey = this.getStorageKey(key);
            return { key, value, storageKey, before: this.storage[storageKey], json: JSON.stringify(value) };
        });
        const written = [];
        try {
            for (const entry of entries) {
                written.push(entry);
                this.storage[entry.storageKey] = entry.json;
                if (this.storage[entry.storageKey] !== entry.json) {
                    throw new Error('設定を保存できません: ' + entry.key);
                }
            }
        }
        catch (error) {
            for (const entry of written.reverse()) {
                try {
                    if (entry.before === undefined) {
                        delete this.storage[entry.storageKey];
                    }
                    else {
                        this.storage[entry.storageKey] = entry.before;
                    }
                }
                catch (_) { /* Preserve the write error; never report success. */ }
            }
            throw error;
        }
        for (const { key, value } of entries) {
            this._data[key] = value;
            if (!this.silently) {
                this._changed.set(key, value);
            }
        }
        if (!this.silently && entries.length) {
            this._onChange();
        }
    };
    // Task1167: options（{lenient: true}）はそのまま渡す。戻り値は {imported, skipped}
    config.import = function (data, options = {}) {
        let input = data;
        if (data && typeof data === 'object' && !Array.isArray(data) && typeof SceneSearchPreferences !== 'undefined') {
            const record = data;
            const owns = (key) => Object.prototype.hasOwnProperty.call(record, key);
            const resolved = SceneSearchPreferences.resolve(key => record[key], owns);
            const imported = { ...record };
            for (const [key, value] of [
                ['sceneSearch.enabled', resolved.enabled],
                ['sceneSearch.presentation.normal', resolved.normal],
                ['sceneSearch.presentation.fullscreen', resolved.fullscreen],
                ['sceneSearch.miniCommentVisible', resolved.miniVisible]
            ]) {
                if (!owns(key))
                    imported[key] = value;
            }
            input = imported;
        }
        return Object.getPrototypeOf(this).import.call(this, input, options);
    };
    config.export = function (isAll = false) {
        const data = Object.getPrototypeOf(this).export.call(this, isAll);
        for (const key of ['sceneSearch.enabled', 'sceneSearch.presentation.normal', 'sceneSearch.presentation.fullscreen',
            'sceneSearch.miniCommentVisible']) {
            if (this.hasStoredValue(key)) {
                data[key] = this.getValue(key);
            }
        }
        // Task1154: 配列のまま保存されていたNGの一覧は、取り込める形（改行区切りの文字列）で書き出す。
        for (const key of NG_LIST_KEYS) {
            if (Array.isArray(data[key])) {
                data[key] = data[key].map(String).join('\n');
            }
        }
        return data;
    };
    // Task1154: 以前の版で配列のまま保存されたNGの一覧を、初期値と同じ改行区切りの文字列に直しておく。
    // 配列のままだと上級者設定の欄に「a,b」とつながって出て、そのまま保存すると1語になってしまう。
    for (const key of NG_LIST_KEYS) {
        const value = typeof config.getValue === 'function' ? config.getValue(key) : undefined;
        if (Array.isArray(value)) {
            try {
                config.setValue(key, value.map(String).join('\n'));
            }
            catch (_) { /* 読み込み時は失敗しても続ける */ }
        }
    }
    return config;
})();
Config.exportConfig = () => Config.export();
Config.importConfig = v => Config.import(v);
Config.exportToFile = () => {
    const json = Config.exportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    try {
        const a = Object.assign(document.createElement('a'), {
            download: `${new Date().toLocaleString().replace(/[:/]/g, '_')}_ZenzaWatch.config.json`,
            rel: 'noopener',
            href: url
        });
        a.click();
    }
    finally {
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
};
const NaviConfig = Config;
//===END===
export { Config, NaviConfig };
