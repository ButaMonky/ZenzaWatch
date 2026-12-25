// Task457: NVApi/LikeApi TypeScript migration — sync, shape and behavior parity.
// Pre-migration JS fixtures and generated runtimes run against identical fakes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {NICO_API_MODULES,NICO_API_BY_NAME,ESM_ADDED_IMPORTS} from '../scripts/nico-api-registry.mjs';
import {renderNicoLegacy,syncNicoApi} from '../scripts/sync-nico-api.mjs';
import {emitNico,read,loadLegacy,snapshot,settle} from './nico-api-harness.mjs';
import {createRequire} from 'node:module';
// Task1069: global・ZenzaWatch の import 先を src/ZenzaContext へ移した（第4段階）。移行前のフィクスチャも同じ規則で読み替えて比べる。
const {rewriteLine:rewriteContextImport}=createRequire(import.meta.url)('../../esm/rewrite-context-imports.cjs');
// ZenzaContext からの import は、行の分け方・名前の順番を問わない（書き換えを2回に分けたため2行になったものがある）。
const normalizeContextImports=lines=>{
  const merged=new Map(),out=[];
  for(const line of lines){
    const m=/^import \{([^}]*)\} from '([^']*ZenzaContext)';$/.exec(line);
    if(!m){out.push(line);continue;}
    if(!merged.has(m[2])){merged.set(m[2],new Set());out.push({path:m[2]});}
    m[1].split(',').map(x=>x.trim()).filter(Boolean).forEach(x=>merged.get(m[2]).add(x));
  }
  return out.map(x=>typeof x==='string'?x:`import {${[...merged.get(x.path)].sort().join(', ')}} from '${x.path}';`);
};

const sha=s=>createHash('sha256').update(s.replace(/\r\n/g,'\n')).digest('hex');
emitNico();
emitNico('tsconfig.nico.contract.json');

test('registry is fixed and every pre-migration fixture matches its recorded hash',()=>{
  assert.deepEqual(NICO_API_MODULES.map(s=>s.name).slice(0,2),['NVApi','LikeApi']);
  for(const key of ['id','runtime','manifest','source','emitted','fixture']){
    assert.equal(new Set(NICO_API_MODULES.map(s=>s[key])).size,NICO_API_MODULES.length,key);
  }
  for(const spec of NICO_API_MODULES){
    assert.equal(sha(read(spec.fixture)),spec.originalSha256,spec.name);
    // Task640: infra/netUtil.js was the first runtime outside nico/; Task726 adds a fixed
    // list of infra helpers. Anything else outside nico/ is still rejected.
    // Task916: two notification runtimes have exact, fixed src/ ownership.
    // Preserve the existing restricted allowlist for every other module.
    if (spec.name === 'NotificationJournal' || spec.name === 'NotificationHistoryPanel') {
      assert.equal(spec.runtime, 'src/' + spec.name + '.js');
    } else if (spec.name === 'SavedVideoThumbnail') {
      assert.equal(spec.runtime, 'packages/zenza/src/resume/SavedVideoThumbnail.js');
    } else if (['NotificationJournalPolicy','NotificationJournalStore'].includes(spec.name)) {
      assert.equal(spec.runtime, 'packages/zenza/src/notification/' + spec.name + '.js');
    } else {
      assert.match(spec.runtime,/^(?:packages\/(?:lib\/src\/(?:nico\/[A-Za-z]+|infra\/(?:lodashLite|DataStorage|RequestDiagnostics|netUtil|sleep|env|dimport|speech|StorageWriter|CacheStorage|MediaSessionApi|bounce|AntiPrototype-js|logSafe|objUtil|Observable|workerUtil|IndexedDbStorage|CrossDomainGate)|dom\/(?:ClassListWrapper|Clipboard|domEvent|domUtil|watchResize|Fullscreen|MediaTimeline|VideoCaptureUtil)|text\/(?:reg|textUtil)|ui\/(?:PopupMessage|TextLabel)|css\/css|message\/(?:gate|messageUtil)|Emitter|uQuery)|zenza\/src\/(?:pocket\/PocketDescriptionCard|records\/(?:RecordsStore|RecordsSync|RecordsPanel|RecordsBackup|SendToPlaylistMenu|LikesOlderPanel)|sharedNg\/SharedNgList|videoPlayer\/(?:createVideoElement|YouTubeWrapper|SupporterCredit|ScreenFilterGL|ScreenFilter|PipPageThumbnail)|Playlist\/(?:PlayListModel|RelatedVideoList|PlayListSession|VideoListModel|VideoList|VideoListItem|PlayList|VideoListItemView|VideoListView|PlayListView)|storyboard\/(?:Storyboard|StoryboardInfoModel|SeekBarThumbnail|StoryboardView|StoryboardWorker)|heatMap\/HeatMapWorker|audio\/AudioAdjuster|init\/(?:MylistPocketDetector|externalStartup|PlayerSession|PagePreviewGuard|inintCssProps|WatchPageHistory|replaceRedirectLinks|ExtensionIntegrations)|parts\/(?:saveMymemory|FrameLayer|BaseViewComponent|CustomElements)|ShortcutKeyEmitter|ShortcutActions|menu\/HoverMenu)|components\/src\/(?:element\/(?:BaseCommandElement|SettingPanelElement|VideoItemElement|DialogElement|VideoSeriesLabel|RangeBarElement|NoWebComponent)|util\/ZenzaDetector|dll))|src\/(?:VideoInfo|TagListView|CommentInputPanel|CommentPanel|NicoVideoPlayer|VideoControlBar|VideoInfoPanel|NicoVideoPlayerDialog(?:View(?:SmallMode|Bookmarks|Feedback)?|Prefetch|PlaylistSources|Comments|Resume|UserActions|Notifications|NicoadEnd|Commands)?|VideoHoverMenu|VariablesMapper|VideoHeaderPanel|VideoSearchForm|UaaView|RelatedInfoMenu|VideoMetaInfo|CommentPreview|SeekBarToolTip|SmoothSeekBarPointer|RootDispatcher|initializer|State|CommentPlayer|_uquery|_captube|_shape|_heatsync|_gamepad|_hls|Share(?:ClipPreferences|ClipQueue|PlaybackFile|HlsPreview|ClipRenderer|HlsClipSource|ClipClipboard|FastClip|ClipJobs|ClipTimeline|OfficialClip|LocalClip)|VideoSharePanel|PlaybackStartupTrace|PlaybackInterruptionTrace|_pocket|util|constant|ZenzaContext|boot|DistributionNotice|SafeModeNotice|GinzaSlayer))\.js$/);
    }
  }
});

test('generated runtimes and manifests are current (read-only check)',()=>{
  const results=syncNicoApi('--check');
  assert.equal(results.length,NICO_API_MODULES.length);
  assert.ok(results.every(r=>r.status==='PASS'));
});

test('legacy build directives are preserved in each runtime',()=>{
  for(const spec of NICO_API_MODULES){
    const before=read(spec.fixture),after=read(spec.runtime);
    // Task726: `import` statements only exist outside the BEGIN/END section; text
    // inside it (e.g. dimport's module loader template) is not a directive.
    const directives=t=>{
      let inSection=false;
      return t.split('\n').map(s=>s.trim()).filter(s=>{
        if(/^\/\/===BEGIN===$/.test(s)){inSection=true;return true;}
        if(/^\/\/===END===$/.test(s)){inSection=false;return true;}
        return (!inSection&&/^import\s/.test(s))||/^\/\/@(?:require|dev-require)/.test(s);
      });
    };
    const runtimeLines=new Set(directives(after));
    const expected = directives(before).flatMap(line=>{
      const next=rewriteContextImport(line);
      return next&&!runtimeLines.has(line)?next:[line];
    });
    const diagnosticPaths = {
      netUtil:'./RequestDiagnostics', VideoInfoLoader:'../infra/RequestDiagnostics',
      ThreadLoader:'../infra/RequestDiagnostics', VideoSessionWorker:'../infra/RequestDiagnostics',
      NicoVideoPlayerDialogComments:'../packages/lib/src/infra/RequestDiagnostics',
      TagEditApi:'../infra/RequestDiagnostics',
      TagSuggestLoader:'../infra/RequestDiagnostics',
      AdDecorationLoader:'../infra/RequestDiagnostics',
      UaaLoader:'../infra/RequestDiagnostics',
      LikeApi:'../infra/RequestDiagnostics',
      PlaybackPosition:'../infra/RequestDiagnostics',
      RecommendAPILoader:'../infra/RequestDiagnostics',
      VideoSearch:'../infra/RequestDiagnostics',
      PlaylistApiLoader:'../infra/RequestDiagnostics',
      MylistApiLoader:'../infra/RequestDiagnostics',
      SupporterCredit:'../../../lib/src/infra/RequestDiagnostics',
      NicodicArticleLoader:'../infra/RequestDiagnostics',
      NicoQuery:'../infra/RequestDiagnostics',
      ThumbInfoLoader:'../infra/RequestDiagnostics',
      NicoRssLoader:'../infra/RequestDiagnostics',
      MatrixRankingLoader:'../infra/RequestDiagnostics',
      CommonsTreeLoader:'../infra/RequestDiagnostics',
      VideoSearchForm:'../packages/lib/src/infra/RequestDiagnostics',
      OwnerSupplement:'../infra/RequestDiagnostics',
      NotificationJournalPolicy:'../../../lib/src/infra/RequestDiagnostics',
      initializer:'../packages/lib/src/infra/RequestDiagnostics'
    };
    if (spec.name === 'NotificationHistoryPanel') {
      expected.splice(expected.indexOf('//===BEGIN==='), 0,
        "import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';");
      expected.splice(expected.indexOf('//@require NotificationJournal') + 1,0,'//@require RequestDiagnostics');
    }
    if (diagnosticPaths[spec.name]) {
      expected.unshift("import {RequestDiagnostics} from '" + diagnosticPaths[spec.name] + "';");
      if (spec.name === 'initializer') {
        expected.splice(1,0,"import {NotificationJournal} from './NotificationJournal';");
      }
      expected.splice(expected.indexOf('//===BEGIN===') + 1,0,'//@require RequestDiagnostics',
        ...(spec.name === 'initializer' ? ['//@require NotificationJournal'] : []));
    }

    if (spec.name === 'initializer') {
      expected.unshift("import {HlsRuntime} from '../packages/zenza/src/hls/HlsRuntime';");
      expected.splice(expected.indexOf('//===BEGIN===') + 1,0,'//@require HlsRuntime');
    }
    if (spec.name === 'HlsEntry') {
      // Task997 retirement has no imports or build-time dependencies.
      assert.deepEqual(directives(after),[]);
      continue;
    }

    if (spec.name === 'VideoInfoPanel') {
      // Task1137: 説明欄のユーザー・シリーズのカードは NVApi で読み取る
      expected.splice(expected.indexOf("import {UaaLoader} from '../packages/lib/src/nico/loader';") + 1, 0,
        "import {NVApi} from '../packages/lib/src/nico/NVApi';");
    }
    if (spec.name === 'NicoVideoPlayerDialogComments') {
      // Task1159: NGのプリセット（packages/ng-rules のモジュール）
      expected.splice(expected.indexOf("import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';") + 1, 0,
        "import {NgPresets, NgPresetController, NgMenu} from '../packages/ng-rules/src/generated/NgPresets';");
      expected.splice(expected.indexOf('//@require RequestDiagnostics') + 1, 0, '//@require NgPresets');
      // Task1160: NGモードの画面（同じモジュールの NgPanel）
      expected.splice(expected.indexOf("import {NgPresets, NgPresetController, NgMenu} from '../packages/ng-rules/src/generated/NgPresets';") + 1, 0,
        "import {NgPanelModel, NgPanel} from '../packages/ng-rules/src/generated/NgPanel';");
      expected.splice(expected.indexOf('//@require NgPresets') + 1, 0, '//@require NgPanel');
    }
    if (spec.name === 'Storyboard') {
      expected.splice(expected.indexOf("import {StoryboardInfoLoader} from '../../../lib/src/nico/StoryboardInfoLoader';") + 1, 0,
        "import {StoryboardCacheDb} from '../../../lib/src/nico/StoryboardCacheDb';");
    }
    if (spec.name === 'ThreadLoader') {
      expected.splice(expected.indexOf('//===BEGIN==='), 0,
        "import {ZenzaCommentHistoryCore} from '../../../comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';");
      expected.splice(expected.indexOf('//@require CommentReadAdapter') + 1,0,'//@require ZenzaCommentHistoryCore');
    }
    if (spec.name === 'VideoInfo') {
      // P12 adds the single canonical automatic-resume policy dependency.
      // Keep the exact import constrained; any other runtime preamble still fails.
      expected.splice(expected.indexOf('//===BEGIN==='), 0,
        "import {selectAutoResume} from '../packages/zenza/src/resume/AutoResumePolicy';");
    }
    if (spec.name === 'NotificationJournal') {
      expected.splice(expected.indexOf('//===BEGIN==='), 0,
        "import {NotificationJournalPolicy} from '../packages/zenza/src/notification/NotificationJournalPolicy';",
        "import {NotificationJournalStore} from '../packages/zenza/src/notification/NotificationJournalStore';");
      expected.splice(expected.indexOf('//===BEGIN===') + 1, 0,
        '//@require NotificationJournalPolicy', '//@require NotificationJournalStore');
    }
    if (spec.name === 'PopupMessage') {
      // Task926: PopupMessage reads validated notification preferences via Config,
      // then records the same messages through NotificationJournal. Both newly
      // required runtime dependencies must be preserved in this exact order.
      expected.splice(expected.indexOf('//===BEGIN==='), 0,
        "import {Config} from '../../../../src/Config';",
        "import {NotificationJournal} from '../../../../src/NotificationJournal';");
      expected.splice(expected.indexOf('//===END==='), 0,
        '//@require Config', '//@require NotificationJournal');
    }
    if (spec.name === 'ScreenFilter') {
      // Task1184: GPU で描く部品（ScreenFilterGL）を import する。追加はこの 1 行だけ。
      expected.unshift("import {ScreenFilterGL} from './ScreenFilterGL';");
    }
    if (spec.name === 'PocketEntry') {
      // Task1182: 外部の lodash をやめ、同梱の ZenzaLodash をページへ渡す関数の中に入れた。追加はこの 1 つだけ。
      expected.splice(expected.indexOf("import {gate} from '../packages/lib/src/message/gate';"), 0,
        "import {ZenzaLodash} from '../packages/lib/src/infra/lodashLite';");
      expected.splice(expected.indexOf('//@require AntiPrototypeJs') + 1, 0, '//@require ZenzaLodash');
    }
    if (spec.name === 'NicoVideoPlayer') {
      // Task1029: 外部の拡張機能が変えた再生速度を受け入れる仕組みを別モジュールにした。追加はこの 1 つだけ。
      expected.splice(expected.indexOf('//===BEGIN==='), 0,
        "import {createPlaybackRateReconciler} from '../packages/zenza/src/videoPlayer/PlaybackRateReconciler';");
      expected.splice(expected.indexOf('//===BEGIN===') + 1, 0, '//@require createPlaybackRateReconciler');
    }
    if (spec.name === 'WatchPageHistory') {
      // Task1047: 外部のブラウザ拡張機能との連携を ExtensionIntegrations に分けた。追加はこの 1 つだけ。
      expected.splice(expected.indexOf('//===BEGIN==='), 0, "import {ExtensionIntegrations} from './ExtensionIntegrations';");
      expected.splice(expected.indexOf('//===END==='), 0, '//@require ExtensionIntegrations');
    }
    if (spec.name === 'ExtensionIntegrations') {
      // Task1047 で新しく作ったモジュール。移行前の足場（2c65708b）には import も require も無い。
      assert.deepEqual(directives(after),['//===BEGIN===','//===END===']);
      continue;
    }
    if (spec.name === 'HoverMenu') {
      // Task202: real video clicks are claimed by WatchClickNavigation before
      // page/React navigation. Keep the single added owner and its require order exact.
      expected.splice(expected.indexOf('//===BEGIN==='), 0,
        "import {WatchClickNavigation} from './WatchClickNavigation';",
        "import {VideoInfoLoader} from '../../../lib/src/nico/VideoInfoLoader';");
      expected.splice(expected.indexOf('//===END==='), 0, '//@require WatchClickNavigation', '//@require VideoInfoLoader');
    }
    if (spec.name === 'NicoVideoPlayerDialog') {
      // P12's local auto-clear coordinator and independent bookmark dock are
      // new, fixed preamble owners. Keep both the import and require order exact.
      const beforeVideoInfo=expected.indexOf("import {VideoInfoPanel} from './VideoInfoPanel';");
      assert(beforeVideoInfo>=0,'Nico Dialog fixture missing VideoInfoPanel owner');
      expected.splice(beforeVideoInfo,0,
        "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';",
        "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';",
        "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';",
        "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';",
        "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';");
      expected.splice(expected.indexOf('//@require NotificationHistoryPanel'),0,
        '//@require AutoResumeClearCoordinator','//@require ManualBookmarkRepository',
        '//@require ManualBookmarkSession','//@require ManualBookmarkDock','//@require SavedVideoThumbnail');
      // Task1060: 画面・ホバーメニュー・役割ごとのメソッドを別ファイルへ分割した。import と require はこの順番。
      const split=['VideoHoverMenu','NicoVideoPlayerDialogView','NicoVideoPlayerDialogPrefetch',
        'NicoVideoPlayerDialogPlaylistSources','NicoVideoPlayerDialogComments','NicoVideoPlayerDialogResume',
        'NicoVideoPlayerDialogUserActions','NicoVideoPlayerDialogNotifications','NicoVideoPlayerDialogNicoadEnd',
        'NicoVideoPlayerDialogCommands'];
      expected.splice(expected.indexOf('//===BEGIN==='),0,...split.map(name=>`import {${name}} from './${name}';`));
      expected.splice(expected.indexOf('//@require NotificationHistoryPanel')+1,0,...split.map(name=>'//@require '+name));
      // Task1063: 画面の VariablesMapper を別ファイルにした（画面の直後に読み込む）。
      expected.splice(expected.indexOf("import {NicoVideoPlayerDialogView} from './NicoVideoPlayerDialogView';")+1,0,
        "import {VariablesMapper} from './VariablesMapper';");
      expected.splice(expected.indexOf('//@require NicoVideoPlayerDialogView')+1,0,'//@require VariablesMapper');
    }
    if (spec.name === 'NicoVideoPlayerDialogView') {
      // Task1063: 画面の役割ごとのメソッドを別ファイルへ分けた。先に読み込んでから本体の for 文で取り付ける。
      const roles=['NicoVideoPlayerDialogViewSmallMode','NicoVideoPlayerDialogViewBookmarks','NicoVideoPlayerDialogViewFeedback'];
      expected.splice(expected.indexOf('//===BEGIN==='),0,...roles.map(name=>`import {${name}} from './${name}';`));
      expected.splice(expected.indexOf('//===BEGIN===')+1,0,...roles.map(name=>'//@require '+name));
    }
    if (spec.name === 'VideoControlBar') {
      // Preserve the exact order of both added native seek dependencies.
      // A previously unchanged fixture predates geometry and resume presentation.
      expected.splice(expected.indexOf('//===BEGIN==='), 0,
        "import {TimelineGeometry} from '../packages/zenza/src/sceneSearch/TimelineGeometry';",
        "import {SceneResumeMarkerPresenter} from '../packages/zenza/src/sceneSearch/SceneResumeMarkerPresenter';");
      expected.splice(expected.indexOf('//@require UiVisibilityRegistry') + 1, 0,
        '//@require TimelineGeometry', '//@require SceneResumeMarkerPresenter');
      // Task1063: コメントのプレビューと一緒に CommentPreview.js へ移った（読み込む位置は同じ）。
      expected.splice(expected.indexOf('//@require HeatMapWorker'), 1);
      assert.match(read('src/CommentPreview.js'), /^\/\/@require HeatMapWorker$/m);
    }
    if (spec.name === 'Storyboard') {
      expected.unshift(
        "import {VideoInfoLoader} from '../../../lib/src/nico/VideoInfoLoader';",
        "import {VideoSessionWorker} from '../../../lib/src/nico/VideoSessionWorker';",
        "import {netUtil} from '../../../lib/src/infra/netUtil';",
        "import {RequestDiagnostics} from '../../../lib/src/infra/RequestDiagnostics';");
      expected.splice(expected.indexOf('//===BEGIN===')+1,0,
        '//@require VideoInfoLoader','//@require netUtil','//@require RequestDiagnostics');
      // VideoSessionWorker is provided by the shared ZenzaLib scope, not redeclared.
    }
    if (spec.name === 'RootDispatcher') {
      const oldTweet = expected.indexOf("import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';");
      assert.notEqual(oldTweet, -1);
      expected.splice(oldTweet, 1, "import {VideoSharePanel} from './VideoSharePanel';",
        "import {ShortcutKeyEmitter} from '../packages/zenza/src/ShortcutKeyEmitter';",
        "import {VideoHoverMenu} from './VideoHoverMenu';");
      expected.splice(expected.indexOf('//@require RelatedMenuActions') + 1, 0,
        '//@require ShortcutKeyEmitter', '//@require VideoHoverMenu', '//@require VideoSharePanel');
    }
    // Task1064: ES モジュールとして読めるように、本文で使う名前の import を足した（ビルドの //@require は変えない）。
    // 足した import は registry の ESM_ADDED_IMPORTS に記録したものだけを許す。
    const added=new Set(ESM_ADDED_IMPORTS[spec.name]||[]);
    const actualDirectives=directives(after).filter(line=>!added.has(line));
    if (['HoverMenu', 'NicoVideoPlayerDialog', 'NotificationHistoryPanel'].includes(spec.name)) {
      const folder = spec.name === 'HoverMenu' ? '../../../../src/' : './';
      expected.unshift("import {PlaybackStartupTrace} from '" + folder + "PlaybackStartupTrace';");
      expected.splice(expected.indexOf('//===BEGIN===') + 1, 0, '//@require PlaybackStartupTrace');
    }
    // Task1187: いいね・視聴の記録を使う側は、先頭でその部品を読み込む。
    const recordsUsers = {
      NicoVideoPlayerDialog: ['RecordsSync', 'RecordsPanel'],
      NicoVideoPlayerDialogNotifications: ['RecordsBackup', 'LikesOlderPanel', 'RecordsSync', 'RecordsPanel'],
      NicoVideoPlayerDialogUserActions: ['RecordsSync'],
      NicoVideoPlayerDialogViewBookmarks: ['SendToPlaylistMenu', 'RecordsSync'],
      initializer: ['RecordsSync']
    };
    if (recordsUsers[spec.name]) {
      expected.unshift(...recordsUsers[spec.name].map(name => `import {${name}} from '../packages/zenza/src/records/${name}';`));
      if (spec.name === 'NicoVideoPlayerDialog') {
        expected.splice(expected.indexOf('//@require NotificationHistoryPanel') + 1, 0,
          '//@require RecordsSync', '//@require RecordsPanel');
      }
    }
    // Task1193: 記録のパネルは、書き出し・読み込み・一括削除の部品を読み込む。
    if (spec.name === 'RecordsPanel') {
      expected.splice(expected.indexOf('//===BEGIN==='), 0, "import {RecordsBackup} from './RecordsBackup';");
      expected.splice(expected.indexOf('//@require ManualBookmarkVirtualList') + 1, 0, '//@require RecordsBackup');
    }
    // Task1196: 記録のパネルは、プレイリストへまとめて送るメニューを読み込む。
    if (spec.name === 'RecordsPanel') {
      expected.splice(expected.indexOf('//===BEGIN==='), 0, "import {SendToPlaylistMenu} from './SendToPlaylistMenu';");
      expected.splice(expected.indexOf('//@require RecordsBackup') + 1, 0, '//@require SendToPlaylistMenu');
    }
    // Task1207: 記録のパネルは、置ける左右の範囲をしおりのパネルと同じ計算で決める。
    if (spec.name === 'RecordsPanel') {
      expected.unshift("import {ManualBookmarkDock} from '../resume/ManualBookmarkDock';");
      expected.splice(expected.indexOf('//===BEGIN===') + 1, 0, '//@require ManualBookmarkDock');
    }
    // Task1191: 共有NGの一覧は、起動の処理だけが読み込む。
    if (spec.name === 'initializer') {
      expected.unshift("import {SharedNgList} from '../packages/zenza/src/sharedNg/SharedNgList';");
      expected.splice(expected.indexOf('//@require NotificationJournal') + 1, 0, '//@require SharedNgList');
    }
    assert.deepEqual(normalizeContextImports(actualDirectives), normalizeContextImports(expected), spec.name);
    for(const line of added)assert(directives(after).includes(line),spec.name+' missing ESM import '+line);
    // Task475: compare exported names, since legacy exports may span lines.
    const exported=t=>[...t.matchAll(/^export\s*\{([^}]*)\}/gm)]
      .flatMap(m=>m[1].split(',').map(s=>s.trim()).filter(Boolean)).sort();
    // Task1060: 画面・ホバーメニュー（と VariablesMapper）は分割先のファイルから export する。
    // Task1063: VideoInfoPanel・VideoControlBar・画面も同じく分割先から export する。
    const movedOut={
      NicoVideoPlayerDialog:['NicoVideoPlayerDialogView','VariablesMapper','VideoHoverMenu'],
      NicoVideoPlayerDialogView:['VariablesMapper'],
      VideoInfoPanel:['VideoHeaderPanel','VideoSearchForm','UaaView','RelatedInfoMenu','VideoMetaInfo'],
      VideoControlBar:['CommentPreviewModel','CommentPreviewView','CommentPreview','SeekBarToolTip'],
    }[spec.name]||[];
    assert.deepEqual(exported(after),spec.name==='Storyboard'?[...exported(before),'SavedSceneLoader'].sort():
      exported(before).filter(name=>!movedOut.includes(name)),spec.name+' exports');
  }
});

test('renderer rejects unexpected compiler output shapes',()=>{
  const spec=NICO_API_BY_NAME.NVApi;
  const ok='const NVApi = {\n    a: 1\n};\nexport { NVApi };\n';
  assert.ok(renderNicoLegacy(spec,ok).includes('//===BEGIN==='));
  assert.throws(()=>renderNicoLegacy(spec,'const NVApi = {\n};\nexport { Other };'),/UNEXPECTED_EXPORT/);
  assert.throws(()=>renderNicoLegacy(spec,'import x from "y";\nconst NVApi = {\n};\nexport { NVApi };'),/UNEXPECTED_OUTPUT/);
  assert.throws(()=>renderNicoLegacy(spec,'const helper = 1;\nconst NVApi = {\n};\nexport { NVApi };'),/UNEXPECTED_TOP_LEVEL/);
  assert.throws(()=>renderNicoLegacy(spec,'const NVApi = {\n};\nfetch(1);\nexport { NVApi };'),/UNEXPECTED_TOP_LEVEL/);
  assert.throws(()=>renderNicoLegacy(spec,'//===END===\nconst NVApi = {\n};\nexport { NVApi };'),/UNEXPECTED_OUTPUT/);
  assert.throws(()=>renderNicoLegacy({...spec},ok),/UNREGISTERED_NICO_API_MODULE/);
});

// ---------- NVApi parity ----------
function nvHarness(code,behavior){
  const calls=[],warns=[];
  const netUtil={fetch:(url,opts)=>{calls.push([url,opts]);return behavior();}};
  // Like the real console.warn, the fake returns undefined (legacy catch returned its value).
  const api=loadLegacy(code,'NVApi',{netUtil,console:{warn:(...a)=>{warns.push(a);}}});
  return {api,calls,warns};
}
const nvCases=[
  ['default GET',api=>api.call('https://nvapi.nicovideo.jp/v1/a')],
  ['explicit DELETE',api=>api.call('https://nvapi.nicovideo.jp/v1/a',{method:'DELETE'})],
  ['empty method falls back',api=>api.call('https://nvapi.nicovideo.jp/v1/a',{method:''})],
  ['headers follow mutable FRONT_ID',api=>{api.FRONT_ID='9';return api.call('u');}]
];
test('NVApi: identical request, response identity and failure handling',async()=>{
  const before=read(NICO_API_BY_NAME.NVApi.fixture),after=read(NICO_API_BY_NAME.NVApi.runtime);
  for(const [name,run] of nvCases){
    for(const mode of ['ok','fail']){
      const response={status:200};
      const behavior=()=>mode==='ok'?Promise.resolve(response):Promise.reject(Error('offline'));
      const a=nvHarness(before,behavior),b=nvHarness(after,behavior);
      const ra=await run(a.api),rb=await run(b.api);
      assert.equal(ra,mode==='ok'?response:undefined,name);
      assert.equal(rb,ra,name+' '+mode);
      assert.deepEqual(snapshot(b.calls),snapshot(a.calls),name);
      // Task503 deliberately improves the legacy error diagnostics: the
      // public request/response contract stays the same, but raw error
      // objects, URLs and parameters must not be printed on failure.
      if (mode === 'ok') {
        assert.deepEqual(snapshot(b.warns),snapshot(a.warns),name);
      } else {
        assert.equal(a.warns.length,1,name+' legacy warning was emitted');
        assert.deepEqual(snapshot(b.warns),[['nvapi fail']],name+' redacted warning');
      }
    }
  }
});

// ---------- LikeApi parity ----------
function likeHarness(code,response){
  const calls=[];
  const NVApi={call:(url,params)=>{calls.push([url,params]);return Promise.resolve(response);}};
  return {api:loadLegacy(code,'LikeApi',{NVApi,Object,Error,Promise}),calls};
}
const res=(status,body,{throws=false}={})=>({status,json:async()=>{
  if(throws)throw SyntaxError('bad json');return body;}});
const likeCases=[
  ['no response (network)',()=>undefined],
  ['201 with thanks',()=>res(201,{meta:{status:201},data:{thanksMessage:'ありがとう'}})],
  ['unparseable 200',()=>res(200,null,{throws:true})],
  ['unparseable 503',()=>res(503,null,{throws:true})],
  ['403 errorCode',()=>res(403,{meta:{status:403,errorCode:'FORBIDDEN'}})],
  ['meta.status not number',()=>res(500,{meta:{status:'201'}})],
  ['meta 2xx overrides http error',()=>res(500,{meta:{status:200}})],
  ['primitive body',()=>res(200,'text')],
  ['truthy non-object meta',()=>res(404,{meta:1})],
  ['null body 204',()=>res(204,null)],
  ['falsy body 200',()=>res(200,0)],
  ['zero meta status',()=>res(200,{meta:{status:0}})],
  ['missing meta',()=>res(200,{data:{}})]
];
const likeCalls=[
  ['like',api=>api.like('sm9')],
  ['unlike',api=>api.unlike('sm9')],
  ['call default',api=>api.call('so1&x=1')],
  ['call DELETE',api=>api.call('sm9','DELETE')]
];
test('LikeApi: identical URLs, results and classified errors for every response shape',async()=>{
  const before=read(NICO_API_BY_NAME.LikeApi.fixture),after=read(NICO_API_BY_NAME.LikeApi.runtime);
  let compared=0;
  for(const [caseName,make] of likeCases){
    for(const [callName,run] of likeCalls){
      const label=caseName+' / '+callName;
      const responseA=make(),responseB=make();
      const a=likeHarness(before,responseA),b=likeHarness(after,responseB);
      const ra=await settle(()=>run(a.api)),rb=await settle(()=>run(b.api));
      // AUD #260 intentionally changes a dangerous legacy success condition:
      // HTTP 500 is never success even if meta.status happens to be 200.
      const contradictedHttp=caseName==='meta 2xx overrides http error';
      if(contradictedHttp){
        assert.equal(ra.ok,true,label+' legacy accepted contradictory HTTP response');
        assert.equal(rb.ok,false,label+' fixed runtime must reject HTTP error');
        assert.equal(rb.error.kind,'API',label);
        assert.equal(rb.error.status,500,label);
      }else{
        assert.equal(rb.ok,ra.ok,label);
        assert.deepEqual(snapshot(rb),snapshot(ra),label);
      }
      assert.deepEqual(snapshot(b.calls),snapshot(a.calls),label);
      if(!ra.ok&&!contradictedHttp){
        assert.deepEqual(Object.keys(rb.error).sort(),Object.keys(ra.error).sort(),label);
        assert.ok(['NETWORK','API'].includes(rb.error.kind),label);
      }
      compared++;
    }
  }
  assert.equal(compared,likeCases.length*likeCalls.length);
});

test('LikeApi: successful body object identity is preserved (no cloning)',async()=>{
  const body={meta:{status:201},data:{thanksMessage:'x'}};
  const {api}=likeHarness(read(NICO_API_BY_NAME.LikeApi.runtime),res(201,body));
  assert.equal(await api.like('sm9'),body);
});
