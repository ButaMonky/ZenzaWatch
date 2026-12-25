// Task457: allowlisted NicoNico API modules whose canonical source is TypeScript.
// Fixed paths only. Adding a module requires a new owned task, a pre-migration
// fixture, its original runtime SHA-256 and parity tests (see README).
const ROOT='tools/typescript-stage1';
// shape: 'object' => `const X = {` ... `};`, 'iife' => `const X = (() => {` ... `})();` (Task461)
//        'class'  => `class X {` ... `}` (Task475)
//        'declarations' => the exact ordered list of top-level open/close lines in
//        `topLevel` and the exported names in `exportNames` (Task643: VideoSearch, whose
//        legacy file defines several top-level symbols; Task645: parseThumbInfo, a
//        function declaration that MylistPocket injects via toString(); Task646:
//        NicoQuery, an object plus a class).
const DECLARATION_MODULES=Object.freeze(['VideoSearch','parseThumbInfo','NicoQuery','ThreadLoader','VideoInfoLoader',
  'VideoSessionWorker','sleep','speech','bounce','AntiPrototypeJs','Observable','CrossDomainGate','ClassList','watchResize','MediaTimeline','css','VideoCaptureUtil','gate','messageUtil','Emitter','uQuery',
  'createVideoElement','PlayListModel','externalStartup','PlayerSession','saveMymemory','RelatedVideoList','PlayListSession',
  'VideoListModel','VideoList','VideoListItem','PlayList',
  'VideoListItemView','VideoListView','PlayListView',
  'Storyboard','StoryboardInfoModel','SeekBarThumbnail','AudioAdjuster','inintCssProps',
  'WatchPageHistory','BaseViewComponent','replaceRedirectLinks','HoverMenu',
  'CustomElements','ShortcutKeyEmitter','YouTubeWrapper',
  'StoryboardView','HeatMapWorker','SupporterCredit','StoryboardWorker','VideoInfo',
  'ScreenFilter','TagListView','CommentInputPanel','CommentPanel','NicoVideoPlayer',
  'VideoControlBar','VideoInfoPanel','NicoVideoPlayerDialog','NicoVideoPlayerDialogView','VideoHoverMenu',
  'ShortcutActions','PipPageThumbnail','BaseCommandElement','SettingPanelElement','VideoItemElement','RootDispatcher','initializer','State','CommentPlayer',
  'DialogElement','VideoHeaderPanel','VideoSearchForm','UaaView','RelatedInfoMenu','VideoMetaInfo','CommentPreview','SeekBarToolTip','SmoothSeekBarPointer','VariablesMapper',
  'ShareClipPreferences','ShareClipQueue','SharePlaybackFile','ShareHlsPreview','ShareClipRenderer','ShareHlsClipSource','ShareClipClipboard','ShareFastClip','ShareClipJobs','ShareClipTimeline','ShareOfficialClip','ShareLocalClip','VideoSharePanel','PlaybackStartupTrace','PlaybackInterruptionTrace',
  'DataStorage','PocketDescriptionCard',
  'util','constant','ZenzaContext','boot','DistributionNotice','SafeModeNotice','VideoSeriesLabel','RangeBarElement','modernLazyload','ThumbnailSourcePolicy','ZenzaDetector','GinzaSlayer',
  'NoWebComponent','dll',
  'lodashLite',
  'ScreenFilterGL']);
// Task966: 'entry' => a userscript entry file without //===BEGIN===. The ==UserScript==
// header and imports stay JS (read from the runtime file); the body is generated, must keep
// exactly `topLevel` and the build directives in `directives`, and exports nothing.
const ENTRY_MODULES=Object.freeze(['UQueryEntry','CapTubeEntry','MaskedWatchEntry','HeatSyncEntry',
  'GamePadEntry','HlsEntry','PocketEntry']);
function api({name,runtime,originalSha256,preamble,beginLines=[],extraExports=[],task,shape='object',
  topLevel=[],exportNames=[],afterEnd=[],afterEndExports=[],directives=[]}){
  if(shape==='entry'){
    if(!ENTRY_MODULES.includes(name)||!/^src\/_[a-z]+\.js$/.test(runtime)||topLevel.length<1||exportNames.length||
      extraExports.length||afterEnd.length||afterEndExports.length||beginLines.length||(preamble||[]).length)
      throw Error('NICO_API_ENTRY_INVALID');
    return Object.freeze({
      id:'nico-'+name,name,symbol:name,shape,
      source:`${ROOT}/nico-src/${name}.ts`,
      emitted:`${ROOT}/.generated/nico/${name}.js`,
      runtime,
      manifest:`${ROOT}/nico-api-manifests/${name}.json`,
      fixture:`${ROOT}/test/fixtures/${name}.before-${task}.js`,
      originalSha256,
      header:`// GENERATED FROM ${ROOT}/nico-src/${name}.ts (${task.replace('task','Task')}). Edit the .ts and run npm run nico:sync.`,
      preamble:Object.freeze([]),beginLines:Object.freeze([]),extraExports:Object.freeze([]),
      topLevel:Object.freeze([...topLevel]),exportNames:Object.freeze([]),
      afterEnd:Object.freeze([]),afterEndExports:Object.freeze([]),
      directives:Object.freeze([...directives]),
      prefix:'NICO_API_SYNC_'+name.toUpperCase()
    });
  }
  if(ENTRY_MODULES.includes(name))throw Error('NICO_API_ENTRY_INVALID');
  if(shape!=='object'&&shape!=='iife'&&shape!=='class'&&shape!=='declarations')throw Error('NICO_API_SHAPE_INVALID');
  if(extraExports.length && (name!=='ThumbInfoLoader'||extraExports.join(',')!=='parseThumbInfo'))
    throw Error('NICO_API_EXTRA_EXPORT_INVALID');
  // Task850: uQuery keeps its module-only alias `const $ = uQuery;` after //===END=== (outside
  // the bundled section, so the userscript never gets a global `$`). Only this exact case.
  if((afterEnd.length||afterEndExports.length) &&
    (name!=='uQuery'||afterEnd.join('\n')!=='const $ = uQuery;'||afterEndExports.join(',')!=='$'))
    throw Error('NICO_API_AFTER_END_INVALID');
  const declarations=shape==='declarations';
  if(declarations!==DECLARATION_MODULES.includes(name)||
    // Task1179/1180: modernLazyload と NoWebComponent は何も export しない（置き換え・登録だけをする）
    (declarations?(topLevel.length<2||(exportNames.length<1&&!['modernLazyload','NoWebComponent'].includes(name))||extraExports.length>0):(topLevel.length||exportNames.length)))
    throw Error('NICO_API_DECLARATIONS_INVALID');
  return Object.freeze({
    id:'nico-'+name,
    name,
    symbol:name,
    shape,
    source:`${ROOT}/nico-src/${name}.ts`,
    emitted:`${ROOT}/.generated/nico/${name}.js`,
    runtime,
    manifest:`${ROOT}/nico-api-manifests/${name}.json`,
    fixture:`${ROOT}/test/fixtures/${name}.before-${task}.js`,
    originalSha256,
    header:`// GENERATED FROM ${ROOT}/nico-src/${name}.ts (${task.replace('task','Task')}). Edit the .ts and run npm run nico:sync.`,
    preamble:Object.freeze([...preamble]),
    beginLines:Object.freeze([...beginLines]),
    extraExports:Object.freeze([...extraExports]),
    topLevel:Object.freeze([...topLevel]),
    exportNames:Object.freeze([...exportNames]),
    afterEnd:Object.freeze([...afterEnd]),
    afterEndExports:Object.freeze([...afterEndExports]),
    prefix:'NICO_API_SYNC_'+name.toUpperCase()
  });
}
export const NICO_API_MODULES=Object.freeze([
  api({
    name:'NVApi',
    runtime:'packages/lib/src/nico/NVApi.js',
    originalSha256:'2718141c1580d12d177ba66edd2edb14e9210ea2e174e76d421e211ddd93c745',
    preamble:["import {netUtil} from '../infra/netUtil';"],
    task:'task457'
  }),
  api({
    name:'LikeApi',
    runtime:'packages/lib/src/nico/LikeApi.js',
    originalSha256:'930e32d3d5a93c2e8e73c2a6af8dc530f2973cf68bd6b992ffcb5762a010d113',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {netUtil} from '../infra/netUtil';","import {NVApi} from './NVApi';"],
    beginLines:['//@require RequestDiagnostics','//@require NVApi'],
    task:'task457'
  }),
  api({
    name:'RecommendAPILoader',
    runtime:'packages/lib/src/nico/RecommendAPILoader.js',
    originalSha256:'5cbcefcc24773ac9da51c3b22bae219f0220c5fa303eda30b45e3db98b9b3fa5',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {netUtil} from '../infra/netUtil';","import {textUtil} from '../text/textUtil';"],
    shape:'iife',
    task:'task461'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    name:'NVWatchCaller',
    runtime:'packages/lib/src/nico/NVWatchCaller.js',
    originalSha256:'961e477ca5184a43ea90a0ca47ba92ea7ec651c23d3271788c5910beaf6c5815',
    preamble:["import {netUtil} from '../infra/netUtil';"],
    shape:'iife',
    task:'task461'
  }),
  api({
    name:'MatrixRankingLoader',
    runtime:'packages/lib/src/nico/MatrixRankingLoader.js',
    originalSha256:'51e0d563325cc933b22c2bdf3b964c3263d81b3662ae4b675d9d239f73165936',
    beginLines:['//@require RequestDiagnostics'],
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {netUtil} from '../infra/netUtil';"],
    task:'task461'
  }),
  api({
    name:'TagSuggestLoader',
    runtime:'packages/lib/src/nico/TagSuggestLoader.js',
    originalSha256:'926722cd126ab535b62eacb16755f60ca6a551d9db029d6bc75b16392f0311f4',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {netUtil} from '../infra/netUtil';"],
    shape:'iife',
    task:'task463'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    name:'PlaylistApiLoader',
    runtime:'packages/lib/src/nico/PlaylistApiLoader.js',
    originalSha256:'3d3412abbc0957add6f0b5e1157b4f29bd4372c86945998a8df3ad5a8778cd93',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {netUtil} from '../infra/netUtil';","import {CacheStorage} from '../infra/CacheStorage';"],
    shape:'iife',
    task:'task463'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    name:'NicodicArticleLoader',
    runtime:'packages/lib/src/nico/NicodicArticleLoader.js',
    originalSha256:'b71cecfe21196b39cf46ef8a107ec07d0f27d1b995281afc194001c6c301fdd2',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {CacheStorage} from '../infra/CacheStorage';"],
    shape:'iife',
    task:'task466'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    name:'ThumbInfoLoader',
    runtime:'packages/lib/src/nico/ThumbInfoLoader.js',
    originalSha256:'8749cbbccd60befada30dd9b15fb490511794f60b07b7a43ec3258e04efd3869',
    beginLines:['//@require RequestDiagnostics'],
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {CrossDomainGate} from '../infra/CrossDomainGate';","import {parseThumbInfo} from './parseThumbInfo';"],
    extraExports:['parseThumbInfo'],
    shape:'iife',
    task:'task469'
  }),
  api({
    name:'OwnerSupplement',
    runtime:'packages/lib/src/nico/OwnerSupplement.js',
    originalSha256:'ce43734aa8d2e14b41e010b305a7d53456d5933c6a357179c777a8a138f5d025',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {netUtil} from '../infra/netUtil';"],
    shape:'iife',
    task:'task467'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    name:'MylistApiLoader',
    runtime:'packages/lib/src/nico/MylistApiLoader.js',
    originalSha256:'2a5c8ad99827df0582bd023995a29f2b2cda7f03678d3564769531df9813419d',
    // The emitter line lives outside //===BEGIN=== in the legacy file and is kept verbatim (Task471).
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {netUtil} from '../infra/netUtil';","import {CacheStorage} from '../infra/CacheStorage';",
      "import {Emitter} from '../Emitter';","const emitter = new Emitter();"],
    shape:'iife',
    task:'task471'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    name:'TagEditApi',
    runtime:'packages/lib/src/nico/TagEditApi.js',
    originalSha256:'060fc47ddf88b5f5727afb2d3ae652edc7985b5d3af95dc94d432cc8ea006bd6',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {util} from '../../../../src/util';"],
    shape:'class',
    task:'task475'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    name:'NicoVideoApi',
    runtime:'packages/lib/src/nico/NicoVideoApi.js',
    originalSha256:'419ce78ab6dbac0c1e45dffe03e00bd85a0404231d2d1947c3ce354ed6b666f6',
    preamble:["import {CrossDomainGate} from '../infra/CrossDomainGate';"],
    shape:'iife',
    task:'task477'
  }),
  api({
    name:'NicoRssLoader',
    runtime:'packages/lib/src/nico/NicoRssLoader.js',
    originalSha256:'dd134cbe40ec9016cf9251aee20fcf12cba5ef6e8b981a835a54aaefbe0a6825',
    beginLines:['//@require RequestDiagnostics'],
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {textUtil} from '../text/textUtil';","import {netUtil} from '../infra/netUtil';"],
    shape:'iife',
    task:'task465'
  }),
  api({
    name:'AdDecorationLoader',
    runtime:'packages/lib/src/nico/AdDecorationLoader.js',
    originalSha256:'ae6ccd5d4b51168e4ed1d72fa22be47945117a324340564affa613e230feeea5',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {netUtil} from '../infra/netUtil';"],
    shape:'iife',
    task:'task468'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    name:'UaaLoader',
    runtime:'packages/lib/src/nico/UaaLoader.js',
    originalSha256:'0050f990d67d1b8141f1a4ce8b50c0ee50011eb659fb3a2eb955d5b8432f18f9',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {netUtil} from '../infra/netUtil';"],
    task:'task470'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    name:'CommonsTreeLoader',
    runtime:'packages/lib/src/nico/CommonsTreeLoader.js',
    originalSha256:'84df32912838bf165ae0458aa54e4920ca48302cceb717fcf5af0fb9dc8f7f5b',
    beginLines:['//@require RequestDiagnostics'],
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {netUtil} from '../infra/netUtil';"],
    shape:'iife',
    task:'task479'
  }),
  api({
    name:'CommentPostWire',
    runtime:'packages/lib/src/nico/CommentPostWire.js',
    originalSha256:'337c177b08d16fba132910880c0d527b5cb389c638f07cb93392681a76cb7b69',
    preamble:["import {netUtil} from '../infra/netUtil';"],
    shape:'iife',
    task:'task478'
  }),
  api({
    name:'CommentPostTarget',
    runtime:'packages/lib/src/nico/CommentPostTarget.js',
    originalSha256:'b1bb816a0afb5251dfb9ae10bd0484d3ea83f2945d630e038c129d75b8cd1eba',
    preamble:[],
    task:'task502'
  }),
  api({
    name:'CommentSubmitLifetime',
    runtime:'packages/lib/src/nico/CommentSubmitLifetime.js',
    originalSha256:'7d2be606b423dd47481751a1a84e96632cee56e2a52bbe4ee56e48c02c90eeb6',
    preamble:[],
    shape:'iife',
    task:'task505'
  }),
  api({
    name:'PlaybackPosition',
    runtime:'packages/lib/src/nico/PlaybackPosition.js',
    originalSha256:'91a4b7e888668fb41f65fc30b09456027f963695b83e0c1e3ef83c731db8edb9',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {netUtil} from '../infra/netUtil';"],
    beginLines:['//@require RequestDiagnostics'],
    shape:'iife',
    task:'task480'
  }),
  api({
    name:'CommentReadAdapter',
    runtime:'packages/lib/src/nico/CommentReadAdapter.js',
    originalSha256:'ff58d43512d68f85980f6dc68e419a46278f27bd53acbc47ce21c3678d1d044b',
    preamble:[],
    shape:'iife',
    task:'task498'
  }),
  api({
    name:'nicoUtil',
    runtime:'packages/lib/src/nico/nicoUtil.js',
    originalSha256:'4c652342d88404f463a7b94bf304eb3c5bc47eef28423e0359ae585d1eb5f61f',
    preamble:["import {textUtil} from '../text/textUtil';"],
    task:'task508'
  }),
  api({
    name:'VideoItemObserver',
    runtime:'packages/lib/src/nico/VideoItemObserver.js',
    originalSha256:'a56791b873e222f10b4fcda92365afe3bd7667b97a359c34d84a36bbeeac5193',
    preamble:["import {ThumbInfoLoader} from './ThumbInfoLoader';", "const _ = {", "  throttle: () => {}", "};"],
    shape:'iife',
    task:'task515'
  }),
  api({
    name:'GateAPI',
    runtime:'packages/lib/src/nico/GateAPI.js',
    originalSha256:'785b514c43fb5f1a262b28a7e35c166c4afef1b7b21216b98492a0d7cdf7b313',
    // `const PRODUCT` lives outside //===BEGIN=== in the legacy file (Task481).
    // The in-body //@require gate / ThumbInfoCacheDb directives come from the TS comments.
    preamble:["import {gate} from '../message/gate';","import {ThumbInfoCacheDb} from './ThumbInfoCacheDb';",
      "import {parseThumbInfo} from './parseThumbInfo';","import {WatchInfoCacheDb} from './WatchInfoCacheDb';",
      "const PRODUCT = 'ZenzaWatch';"],
    shape:'iife',
    task:'task481'
  }),
  api({name:'RequestDiagnostics', runtime:'packages/lib/src/infra/RequestDiagnostics.js', originalSha256:'7ed2e5f94b027bfcb8e5678ccc54aff73cbd1390a075e09d5dc8786d9777050d',
    preamble:[], shape:'iife', task:'task991'}),
  api({
    // Task640: the shared transport lives in infra/, not nico/ (only allowed exception).
    name:'netUtil',
    runtime:'packages/lib/src/infra/netUtil.js',
    originalSha256:'23f7d1bd280ca3fa219eb1e2feb0121833422e120af1bfb4f449173dcebc2112',
    // Task641: ajax and its jQuery/NicoVideoApi stub preamble removed (NETUTIL-AJAX-001).
    preamble:["import {RequestDiagnostics} from './RequestDiagnostics';", "import {NicoVideoApi} from '../nico/NicoVideoApi';"],
    task:'task640'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    name:'StoryboardCacheDb',
    runtime:'packages/lib/src/nico/StoryboardCacheDb.js',
    originalSha256:'0e518166feab3e7b400f7e68e0a11884d1a4ef1077b7a120c56b5799ae42f79d',
    preamble:["import {IndexedDbStorage} from '../infra/IndexedDbStorage';","import {NicoVideoApi} from './loader';"],
    shape:'iife',
    task:'task642'
  }),
  api({
    name:'VideoSearch',
    runtime:'packages/lib/src/nico/VideoSearch.js',
    originalSha256:'0231c8eaf1b8cb01ddd13a2d9c948618529a36e9ab74208d2f18e7975576aec9',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';", "import {CrossDomainGate} from '../infra/CrossDomainGate';", "import {WindowMessageEmitter} from '../message/messageUtil';", "import {textUtil} from '../text/textUtil';", "import {sleep} from '../infra/sleep';", "import {netUtil} from '../infra/netUtil';"],
    shape:'declarations',
    topLevel:['const { NicoSearchApiV2Query, NicoSearchApiV2Loader } = (function () {','})();',
      'const parseVideoSearchSortValue = (raw) => {','};'],
    exportNames:['NicoSearchApiV2Query','NicoSearchApiV2Loader','parseVideoSearchSortValue'],
    task:'task643'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    // Task645 takes over the stalled Task493 lane from current develop.
    name:'parseThumbInfo',
    runtime:'packages/lib/src/nico/parseThumbInfo.js',
    originalSha256:'355e8d4a8b06df4ea618aef853b08f6b048454cabb131128ef2e373052a7da52',
    preamble:[],
    shape:'declarations',
    topLevel:['function parseThumbInfo(xmlText) {','}'],
    exportNames:['parseThumbInfo'],
    task:'task645'
  }),
  api({
    // Task646 takes over the stalled Task495 lane from current develop.
    name:'ThumbInfoCacheDb',
    runtime:'packages/lib/src/nico/ThumbInfoCacheDb.js',
    originalSha256:'86509acdfaf82509f5a7cb251c00310c1c3ee84f4125c53ee50ebece736bcd9b',
    preamble:["import {IndexedDbStorage} from '../infra/IndexedDbStorage';",
      "import {parseThumbInfo} from './parseThumbInfo';",
      "import {global} from '../../../../src/ZenzaWatchIndex';"],
    shape:'iife',
    task:'task646'
  }),
  api({
    // Task646 takes over the stalled (BLOCKED) Task506 lane from current develop.
    name:'WatchInfoCacheDb',
    runtime:'packages/lib/src/nico/WatchInfoCacheDb.js',
    originalSha256:'c195ab7a15a622b7625a1cc76dce7ba42bf8eedc6cb49a326a34ee9e47d1f148',
    preamble:["import {IndexedDbStorage} from '../infra/IndexedDbStorage';",
      "import {VideoInfoModel} from '../../../../src/VideoInfo';"],
    shape:'iife',
    task:'task646'
  }),
  api({
    // Task646 takes over the stalled Task523 lane from current develop.
    name:'NicoQuery',
    runtime:'packages/lib/src/nico/NicoQuery.js',
    originalSha256:'1d162276bcc8ba491cc382f41187c1b41df0571f6a02ad09fdd29a895e6172ea',
    beginLines:['//@require RequestDiagnostics'],
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {textUtil} from '../text/textUtil';","import {netUtil} from '../infra/netUtil';",
      "import {MylistApiLoader} from './MylistApiLoader';","import {RecommendAPILoader} from './RecommendAPILoader';",
      "import {NicoRssLoader} from './NicoRssLoader';","import {NicoSearchApiV2Loader} from './VideoSearch';"],
    shape:'declarations',
    topLevel:['const ItemDataConverter = {','};','class NicoQuery {','}'],
    exportNames:['NicoQuery','ItemDataConverter'],
    task:'task646'
  }),
  api({
    // Task646 takes over the stalled Task504 lane from current develop.
    name:'StoryboardInfoLoader',
    runtime:'packages/lib/src/nico/StoryboardInfoLoader.js',
    originalSha256:'dbfa84769dde25a014c8cb94be8610f611f0f07eefd6c7de1e0d940ce83b7e6f',
    preamble:["import {util} from '../../../../src/util';","import {VideoSessionWorker} from './VideoSessionWorker';"],
    task:'task646'
  }),
  api({
    // Task648 takes over the stalled comment lane (Task487-498) for the remaining body.
    // `//@require` directives stay as the first lines of the build section.
    name:'ThreadLoader',
    runtime:'packages/lib/src/nico/ThreadLoader.js',
    originalSha256:'28b3f664440864f303f60bf2d88afc0d251ab6c9593bc822113dd4b0e01e2e34',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {PopupMessage} from '../ui/PopupMessage';","import {sleep} from '../infra/sleep';",
      "import {netUtil} from '../../../lib/src/infra/netUtil';","import {logSafe} from '../infra/logSafe';",
      "import {CommentPostWire} from './CommentPostWire';","import {CommentReadAdapter} from './CommentReadAdapter';",
      "import {ZenzaCommentHistoryCore} from '../../../comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';",
      "","const debug = {};",""],
    beginLines:['//@require RequestDiagnostics',"","// Task 088（監査v2 ZW-056）: 送信内容・キー・本文・ユーザーID をログに出す時は logSafe.redact を通す",
      "//@require logSafe","//@require CommentPostWire","//@require CommentReadAdapter","//@require ZenzaCommentHistoryCore",""],
    shape:'declarations',
    topLevel:['const { ThreadLoader } = (() => {','})();'],
    exportNames:['ThreadLoader'],
    task:'task648'
  }),
  api({
    // Task649 takes over the stalled watch-v4 lane (Task551). The legacy file uses a
    // `function` IIFE, so the exact open line is allowlisted.
    name:'VideoInfoLoader',
    runtime:'packages/lib/src/nico/VideoInfoLoader.js',
    originalSha256:'44448848976cbbe144aff37392b17cc9462a3a67e0fff7ca40bda2458cef21d5',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';", "import {netUtil} from '../infra/netUtil';", "import {textUtil} from '../text/textUtil';", "import {nicoUtil} from '../nico/nicoUtil';", "import {Emitter} from '../Emitter';", "import {CacheStorage} from '../infra/CacheStorage';", "import {CommentPostTarget} from './CommentPostTarget';", "", "const Config = {", "  getValue: () => {}", "};", "", "const emitter = new Emitter();", "const debug = {};", "import {NicoSearchApiV2Loader} from './VideoSearch';", ""],
    beginLines:['//@require RequestDiagnostics','//@require CommentPostTarget'],
    shape:'declarations',
    topLevel:['const VideoInfoLoader = (function () {','})();'],
    exportNames:['VideoInfoLoader'],
    task:'task649'
  }),
  api({
    // Task651 takes over the stalled storyboard lane. createStoryboardClasses and the
    // Worker body are stringified into the Worker, so they stay self-contained.
    name:'VideoSessionWorker',
    runtime:'packages/lib/src/nico/VideoSessionWorker.js',
    originalSha256:'7c9b4492546baad66b9d48d555bf1ffba7ca90e1635813bf67f3393602ef0274',
    preamble:["import {RequestDiagnostics} from '../infra/RequestDiagnostics';","import {workerUtil} from '../infra/workerUtil';","import {StoryboardCacheDb} from './StoryboardCacheDb';"],
    shape:'declarations',
    topLevel:['const createStoryboardClasses = (util) => {','};','const VideoSessionWorker = (() => {','})();'],
    exportNames:['VideoSessionWorker','createStoryboardClasses'],
    task:'task651'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  // Task726: infra helpers (precedent: Task640 netUtil) share this generator.
  api({
    name:'sleep',
    runtime:'packages/lib/src/infra/sleep.js',
    originalSha256:'7bd1996d5a227df3af4a520744bca1f70402e0f7770183d62b98bc241f85802e',
    preamble:[],
    shape:'declarations',
    topLevel:['const sleep = Object.assign(function (time = 0) {','}, {','});'],
    exportNames:['sleep'],
    task:'task726'
  }),
  api({
    name:'env',
    runtime:'packages/lib/src/infra/env.js',
    originalSha256:'8757d9c38f331b416f303c0122ef201ba260e3c8fe6c8b097bdfb3517c9bc3e3',
    preamble:["// import {browser} from './browser';"],
    task:'task726'
  }),
  api({
    name:'dimport',
    runtime:'packages/lib/src/infra/dimport.js',
    originalSha256:'2713dcbc65c450d22f9902a60baec609dbcef7c9cd535b8053de967276bc339d',
    preamble:[],
    shape:'iife',
    task:'task726'
  }),
  api({
    name:'speech',
    runtime:'packages/lib/src/infra/speech.js',
    originalSha256:'d0cb3251edecc386584cfecdc3e05593c522f7d1f9a85e6c42c953d379741bd5',
    preamble:[],
    shape:'declarations',
    topLevel:['class speech {','}','speech.promise = Promise.resolve();'],
    exportNames:['speech'],
    task:'task726'
  }),
  api({
    // `func` is stringified into a worker by workerUtil; keep it self-contained.
    name:'StorageWriter',
    runtime:'packages/lib/src/infra/StorageWriter.js',
    originalSha256:'84756b652b2a1bc178ce88cb6efb1a3e52b7f149b3a0e4664cd43b5231cd19d6',
    preamble:["import {workerUtil} from './workerUtil';"],
    shape:'iife',
    task:'task726'
  }),
  api({
    name:'CacheStorage',
    runtime:'packages/lib/src/infra/CacheStorage.js',
    originalSha256:'09a45aa85684381b67656d7179cfc49a95ec7d6d99bdc909495e481d6847ce58',
    preamble:["import {textUtil} from '../text/textUtil';","import {netUtil} from './netUtil';","",
      "const PRODUCT = 'TEST';","const _ = window._;"],
    shape:'iife',
    task:'task726'
  }),
  api({
    name:'MediaSessionApi',
    runtime:'packages/lib/src/infra/MediaSessionApi.js',
    originalSha256:'185e85b37c4d00bbde4bc15a1f4eace8e1fb7ca3269b14d744f1fe3c20e22080',
    preamble:["import {Emitter} from '../Emitter';"],
    shape:'iife',
    task:'task726'
  }),
  api({
    name:'bounce',
    runtime:'packages/lib/src/infra/bounce.js',
    originalSha256:'01f61f0be02efcbcbf10e4db7001ab7f83a00584e013bd261e7d052413dd5c9e',
    preamble:["import {PromiseHandler} from '../Emitter';"],
    shape:'declarations',
    topLevel:['const bounce = {','};','const throttle = (func, interval) => {','};',
      'throttle.time = (func, interval = 0) => throttle(func, interval);',
      'throttle.raf = function (func) {','}.bind({ req: null, count: 0, id: 0 });',
      'throttle.idle = (func) => {','};'],
    exportNames:['bounce','throttle'],
    task:'task726'
  }),
  api({
    // The runtime file name has a hyphen; the exported symbol is AntiPrototypeJs.
    name:'AntiPrototypeJs',
    runtime:'packages/lib/src/infra/AntiPrototype-js.js',
    originalSha256:'3c24f9df859b3dd97a970b99b34a7780e16905325e0ab7f828a651aea21cb075',
    preamble:[],
    shape:'declarations',
    topLevel:['const AntiPrototypeJs = function () {','}.bind({ promise: null });'],
    exportNames:['AntiPrototypeJs'],
    task:'task726'
  }),
  // Task782: remaining infra helpers (logSafe was deferred from Task726, T726-LOCK-001).
  api({
    name:'logSafe',
    runtime:'packages/lib/src/infra/logSafe.js',
    originalSha256:'9e19c189b260b090c1de86a24ec82557ea7a43c8451c530712be6692a380b9fb',
    preamble:[],
    shape:'iife',
    task:'task782'
  }),
  api({
    name:'objUtil',
    runtime:'packages/lib/src/infra/objUtil.js',
    originalSha256:'a04d13cf3472381e842cc1a846d6d9e82416d8cb1a8b9120378997a8dfbe6f96',
    preamble:["import {bounce} from './bounce';"],
    shape:'iife',
    task:'task782'
  }),
  api({
    name:'Observable',
    runtime:'packages/lib/src/infra/Observable.js',
    originalSha256:'92b977f26162e50f80e1cbcc56b3dd06c58c5531dee1fa87f7e075e950f55153',
    preamble:["import {Handler, PromiseHandler} from '../Emitter';"],
    shape:'declarations',
    topLevel:['const Observable = (() => {','})();',"const WindowResizeObserver = Observable.fromEvent(window, 'resize')"],
    exportNames:['Observable','WindowResizeObserver'],
    task:'task782'
  }),
  api({
    // Task783: messageWrapper and the worker funcs are stringified into Workers; they
    // stay self-contained. The module-level PID/bcast/portMap stay in the preamble.
    name:'workerUtil',
    runtime:'packages/lib/src/infra/workerUtil.js',
    originalSha256:'b09c4322f49d748fada318fb30e816946debe6b0e1aea6c2cde27d983fb8b92f',
    preamble:["import {netUtil} from './netUtil';","// import {globalEmitter} from '../../../../src/ZenzaWatchIndex';",
      "import {Config} from '../../../../src/Config';","import {TOKEN, PRODUCT} from '../../../../src/ZenzaWatchIndex';",
      "import {PopupMessage} from '../ui/PopupMessage';","import {EmitterInitFunc} from '../Emitter';",
      "const PID = 'PID';","const bcast = {};","const portMap = {};"],
    shape:'iife',
    task:'task783'
  }),
  api({
    name:'IndexedDbStorage',
    runtime:'packages/lib/src/infra/IndexedDbStorage.js',
    originalSha256:'526a348918b6516a2829d6c68ac35ba51366db783c375be09f52450e6409c12a',
    preamble:["import {workerUtil} from './workerUtil';"],
    shape:'iife',
    task:'task783'
  }),
  api({
    // Task784: a class with a base class (`extends Emitter`), so the exact open line is
    // allowlisted. TOKEN stays a module-level constant outside the bundled section.
    name:'CrossDomainGate',
    runtime:'packages/lib/src/infra/CrossDomainGate.js',
    originalSha256:'8b03c52f3c559e81ee9e454224df89372b3b4b68955c1cb6cbdeaec1afd85a5a',
    preamble:["import {Emitter, PromiseHandler} from '../Emitter';","import { PRODUCT } from '../../../../src/ZenzaWatchIndex';",
      "import {BroadcastEmitter} from '../message/messageUtil';","","const TOKEN = 'ranbu';"],
    shape:'declarations',
    topLevel:['class CrossDomainGate extends Emitter {','}'],
    exportNames:['CrossDomainGate'],
    task:'task784'
  }),
  // Task785: dom / text / ui helpers on the same generator.
  api({
    // The runtime file is ClassListWrapper.js; the exported symbol is ClassList.
    name:'ClassList',
    runtime:'packages/lib/src/dom/ClassListWrapper.js',
    originalSha256:'a95fad662e1d20929d3c38da7e10fc868c63d7919e931dfa5ebdee5f42baa36e',
    preamble:[],
    shape:'declarations',
    topLevel:['const ClassList = function (element) {','}.bind({ map: new WeakMap() });'],
    exportNames:['ClassList'],
    task:'task785'
  }),
  api({
    name:'Clipboard',
    runtime:'packages/lib/src/dom/Clipboard.js',
    originalSha256:'ae0cd39bfa0239c7c35b3dd18c8fb0b149271bc191dfb7d0c258d2e41491f672',
    preamble:["import {Fullscreen} from './Fullscreen';"],
    task:'task785'
  }),
  api({
    name:'domEvent',
    runtime:'packages/lib/src/dom/domEvent.js',
    originalSha256:'be7f6ee7357488e1f12bf1aab9880f960a4b3a97f360ce54517108235f5c92c1',
    preamble:["import {global} from '../../../../src/ZenzaContext';"],
    task:'task785'
  }),
  api({
    name:'domUtil',
    runtime:'packages/lib/src/dom/domUtil.js',
    originalSha256:'68cdac8796e235ca5ace9d9282d893eaed767b6bde1d4a9da9b09edc25b701c1',
    preamble:[],
    shape:'class',
    task:'task785'
  }),
  api({
    name:'watchResize',
    runtime:'packages/lib/src/dom/watchResize.js',
    originalSha256:'9be9fe67df9240d4f0f552696c80b9d75fb6d9398629b56a34695421fc5b46c0',
    preamble:[],
    shape:'declarations',
    topLevel:['const watchResize = (target, callback) => {','};'],
    exportNames:['watchResize'],
    task:'task785'
  }),
  api({
    name:'Fullscreen',
    runtime:'packages/lib/src/dom/Fullscreen.js',
    originalSha256:'364cd68d5b6fd1f128a7f20a357fd5e394d8264f4086a20499f2dc56d9ee459a',
    preamble:["// import * as _ from 'lodash';","// const emitter;","import {global} from '../../../../src/ZenzaContext';",
      "import {ClassList} from './ClassListWrapper';"],
    task:'task785'
  }),
  api({
    name:'reg',
    runtime:'packages/lib/src/text/reg.js',
    originalSha256:'a86c8469090b1f232c1e5db77e7a58230721682fab1c68add7b6a6e207e42f05',
    preamble:[],
    shape:'iife',
    task:'task785'
  }),
  api({
    name:'textUtil',
    runtime:'packages/lib/src/text/textUtil.js',
    originalSha256:'19c39fa76bc3a5eb577d964aaff841554951a6dd02bf8ef37f2c148f52a0159a',
    preamble:[],
    task:'task785'
  }),
  api({
    name:'PopupMessage',
    runtime:'packages/lib/src/ui/PopupMessage.js',
    originalSha256:'a1e742fc6a39afb3a66f5d9582e812f39bb9d3b52135e9b732e240e6275f70c4',
    preamble:["import { CONSTANT } from '../../../../src/constant';","import {css} from '../css/css';",
      "import {Config} from '../../../../src/Config';",
      "import {NotificationJournal} from '../../../../src/NotificationJournal';"],
    beginLines:['//@require Config','//@require NotificationJournal'],
    shape:'iife',
    task:'task785'
  }),
  api({
    // Task786: class plus static members assigned after the class body.
    name:'MediaTimeline',
    runtime:'packages/lib/src/dom/MediaTimeline.js',
    originalSha256:'7a69c8621d08930adeb04bf9eca40900643056afcdd5efbc013effefc5a3be96',
    preamble:["import {objUtil} from '../infra/objUtil';","import {sleep} from '../infra/sleep';"],
    shape:'declarations',
    topLevel:['class MediaTimeline {','}','MediaTimeline.MAP = {','};',
      "MediaTimeline.isSharable = ('SharedArrayBuffer' in self) && ('animate' in document.documentElement);",
      "MediaTimeline.register = function (name = 'main', media = null) {",'}.bind({ map: new Map() });',
      'MediaTimeline.get = name => MediaTimeline.register(name);'],
    exportNames:['MediaTimeline'],
    task:'task786'
  }),
  api({
    name:'css',
    runtime:'packages/lib/src/css/css.js',
    originalSha256:'c4628a7ab7dbf55597f46970ae5cde5ffe4149f1f6f1b5f242c240001d1694fd',
    preamble:["// const PRODUCT = 'Zenza';","import {global} from '../../../../src/ZenzaWatchIndex';",
      "import {bounce, throttle} from '../infra/bounce';"],
    shape:'declarations',
    topLevel:['const css = (() => {','})();','const cssUtil = css;'],
    exportNames:['css','cssUtil'],
    task:'task786'
  }),
  api({
    // Task788: `func` is stringified into the TextLabel worker; keep it self-contained.
    name:'TextLabel',
    runtime:'packages/lib/src/ui/TextLabel.js',
    originalSha256:'e29dad771e7752ff94540c06116ab6a898e137832dcf0b06887638ed820296d1',
    preamble:["import {workerUtil} from '../infra/workerUtil';"],
    shape:'iife',
    task:'task788'
  }),
  api({
    name:'VideoCaptureUtil',
    runtime:'packages/lib/src/dom/VideoCaptureUtil.js',
    originalSha256:'6909b7d74baa74adc8c98462f13266e52fb71b3d49efc81fd60ca087c5060277',
    preamble:["import {createVideoElement} from '../../../zenza/src/videoPlayer/createVideoElement';",
      "import {sleep} from '../infra/sleep';","import {CrossDomainGate} from '../infra/CrossDomainGate';",
      "import {PRODUCT} from '../../../../src/ZenzaContext';"],
    shape:'declarations',
    topLevel:['const VideoCaptureUtil = (() => {','})();',
      'VideoCaptureUtil.capture = function (src, sec, { signal, timeout = 30000 } = {}) {','}.bind({});',
      'VideoCaptureUtil.initCapTube = function () {',
      '}.bind({ promises: {}, sessionId: 1, bridge: null, frameWindow: null, messageHandler: null });',
      'VideoCaptureUtil.capTube = ({ title, videoId, author }) => {','};',
      "VideoCaptureUtil.capTubeThumbnail = (width = 320, height = 180, type = 'image/webp') => {",'};'],
    exportNames:['VideoCaptureUtil'],
    task:'task788'
  }),
  // Task789: message/ (cross-domain loader side and window/broadcast messaging).
  api({
    // PRODUCT stays a module-level constant before the bundled section.
    name:'gate',
    runtime:'packages/lib/src/message/gate.js',
    originalSha256:'624d216c929061123e9c5b37025cedb30c726c601f76c2cb4e1e08568c62a7db',
    preamble:["const PRODUCT = 'ZenzaWatch';","import {workerUtil} from '../infra/workerUtil';","/*","post = {",
      "  id: 'PRODUCT',","  type: 'nicovideoApi',","  token: 22222,","  sessionId: 11111,","  url: location.href,",
      "  body: {command: 'hello', params: {}, status: 'ok'},","}","*/"],
    shape:'declarations',
    topLevel:['const gate = () => {','};'],
    exportNames:['gate'],
    task:'task789'
  }),
  api({
    name:'messageUtil',
    runtime:'packages/lib/src/message/messageUtil.js',
    originalSha256:'f509a7e49aa1801db1a3fa367b1bdd65dc54d0ac238b34d69756a89c1bae0b2f',
    preamble:["import {startup} from '../../../../src/ZenzaContext';","import {Emitter} from '../Emitter';","import {PRODUCT} from '../../../../src/ZenzaContext';","import {global} from '../../../../src/ZenzaContext';",
      "import {Config} from '../../../../src/Config';","import {NicoVideoApi} from '../nico/NicoVideoApi';",""],
    shape:'declarations',
    topLevel:["const messageUtil = {};","const WindowMessageEmitter = messageUtil.WindowMessageEmitter = ((safeOrigins = []) => {","})(['http://ext.nicovideo.jp', 'https://ext.nicovideo.jp']);","const BroadcastEmitter = messageUtil.BroadcastEmitter = (() => {","})();"],
    exportNames:['messageUtil','BroadcastEmitter','WindowMessageEmitter'],
    task:'task789'
  }),
  api({
    // Task800: EmitterInitFunc is injected into workers via toString(); keep it a
    // self-contained function declaration (tests also locate it by that name).
    name:'Emitter',
    runtime:'packages/lib/src/Emitter.js',
    originalSha256:'5557027aa40f1635bfb2f82389f68d5c68387abc08547ad7ee6c2b3538c5478a',
    preamble:[],
    shape:'declarations',
    topLevel:['function EmitterInitFunc() {','}','const { Handler, PromiseHandler, Emitter } = EmitterInitFunc();'],
    exportNames:['EmitterInitFunc','Handler','PromiseHandler','Emitter'],
    task:'task800'
  }),
  api({
    // Task850: `$` stays a module-only alias after //===END=== (see afterEnd in api()).
    name:'uQuery',
    runtime:'packages/lib/src/uQuery.js',
    originalSha256:'e14b74a3259db8f81151ba1b17f5c44309d831046f5dbcb9d5165ed9f0cfd489',
    preamble:['','','// Arrayを継承したjQuery劣化版','//','// walkから全要素に適用できる',
      "// $('div').find('.thumbnail').walk.src = '';","// $('.message').walk.textContent = 'hello';",
      "// $('span').walk.style.color = 'blue';","import {bounce, throttle} from './infra/bounce';",
      "import {Emitter, PromiseHandler} from './Emitter';"],
    shape:'declarations',
    topLevel:['const uQuery = (() => {','})();','const uq = uQuery;'],
    exportNames:['uQuery','uq'],
    afterEnd:['const $ = uQuery;'],
    afterEndExports:['$'],
    task:'task850'
  }),
  // Task851: small packages/zenza modules (dev build only) on the same generator.
  api({
    name:"createVideoElement",
    runtime:"packages/zenza/src/videoPlayer/createVideoElement.js",
    originalSha256:"c548ca818eba1c154d8eb2b62fbb4e561b9220b2b18efa195de36d1abe48993f",
    preamble:["import {ZenzaWatch} from '../../../../src/ZenzaContext';"],
    shape:"declarations",
    topLevel:["const createVideoElement = (...args) => {","};"],
    exportNames:["createVideoElement"],
    task:'task851'
  }),
  api({
    name:"PlayListModel",
    runtime:"packages/zenza/src/Playlist/PlayListModel.js",
    originalSha256:"e04444b8a1ff3ea624b74e6ac6a2bf221e820d2434cd6bb715443cf660aa7fb1",
    preamble:["import {VideoListModel} from './VideoListModel';"],
    shape:"declarations",
    topLevel:["class PlayListModel extends VideoListModel {","}"],
    exportNames:["PlayListModel"],
    task:'task851'
  }),
  api({
    name:"MylistPocketDetector",
    runtime:"packages/zenza/src/init/MylistPocketDetector.js",
    originalSha256:"9074597a9699788071593742f08922dbb79d5ca6bab078a22930c3bd641f499d",
    preamble:[],
    shape:"iife",
    task:'task851'
  }),
  api({
    name:"externalStartup",
    runtime:"packages/zenza/src/init/externalStartup.js",
    originalSha256:"4ed43db9bc002502bc1efdaf698e2b505774fadb5e0692d3b81be6668620897f",
    preamble:["// Initialize the external-domain player without making Google search wait","// for the cross-domain configuration/login bridge (which may be blocked)."],
    shape:"declarations",
    topLevel:["const initializeExternalSite = ({ host, pathname, initializePlayer, connect, readUser, onError = () => { } }) => {","};"],
    exportNames:["initializeExternalSite"],
    task:'task851'
  }),
  api({
    name:"PlayerSession",
    runtime:"packages/zenza/src/init/PlayerSession.js",
    originalSha256:"950b637c772fb48b511a4d8254dcd5e2c6e9bc069fc4531688e815f4c4a020d9",
    preamble:["import {PRODUCT} from '../../../../src/ZenzaContext';"],
    shape:"declarations",
    topLevel:["const PlayerSession = {","};","PlayerSession.KEY = `ZenzaWatch_PlayingStatus`;"],
    exportNames:["PlayerSession"],
    task:'task851'
  }),
  api({
    name:"saveMymemory",
    runtime:"packages/zenza/src/parts/saveMymemory.js",
    originalSha256:"4eaecf62a393ca87e329bc8084b9fac403b09d28c10f58cf7b72b4dd628c828b",
    preamble:["import {ZenzaWatch} from '../../../../src/ZenzaContext';",""],
    shape:"declarations",
    topLevel:["/*","const saveMymemory = (player, videoInfo) => {","};"],
    exportNames:["saveMymemory"],
    task:'task851'
  }),
  api({
    name:"RelatedVideoList",
    runtime:"packages/zenza/src/Playlist/RelatedVideoList.js",
    originalSha256:"63ae92216138d6f9a6ef28f0606537288e430b619939c1c1868e8a403faf0e82",
    preamble:["import {VideoList} from './VideoList';","import {VideoListItem} from './VideoListItem';","import {RecommendAPILoader} from '../../../lib/src/nico/RecommendAPILoader';"],
    shape:"declarations",
    topLevel:["class RelatedVideoList extends VideoList {","}"],
    exportNames:["RelatedVideoList"],
    task:'task851'
  }),
  api({
    name:"FrameLayer",
    runtime:"packages/zenza/src/parts/FrameLayer.js",
    originalSha256:"faeb680718f10a3003688881c0e241ee118f93bca6f464139d287dbe0af1617b",
    preamble:["import {PromiseHandler} from '../../../lib/src/Emitter';",""],
    shape:"class",
    task:'task851'
  }),
  api({
    name:"PagePreviewGuard",
    runtime:"packages/zenza/src/init/PagePreviewGuard.js",
    originalSha256:"44609294a03d258c0c6ad60b61850e341233279c621bbe2ea64277a229aba0f3",
    preamble:["import {nicoUtil} from '../../../lib/src/nico/nicoUtil';"],
    shape:"class",
    task:'task851'
  }),
  api({
    name:"PlayListSession",
    runtime:"packages/zenza/src/Playlist/PlayListSession.js",
    originalSha256:"c0946bf0435dff7865891caf989d15fb21eb976c1a343cb56d79dab8e4a74ead",
    preamble:[],
    shape:"declarations",
    topLevel:["const PlayListSession = ((storage) => {","})(sessionStorage);","PlayListSession.MAX_ITEMS = 10000;","PlayListSession.MIN_ITEMS = 100;","PlayListSession.diagnostics = false;","const PlaylistSession = PlayListSession;"],
    exportNames:["PlayListSession","PlaylistSession"],
    task:'task851'
  }),
  // Task852: playlist core models (dev build).
  api({
    name:"VideoListModel",
    runtime:"packages/zenza/src/Playlist/VideoListModel.js",
    originalSha256:"04b17cf62b5dafb5d4a6215a913c91be850d93c2bac42d24f589784fc41232ac",
    preamble:["import {Emitter} from '../../../lib/src/Emitter';","import {bounce, throttle} from '../../../lib/src/infra/bounce';","import {VideoListItem} from './VideoListItem';"],
    shape:'declarations',
    topLevel:["class VideoListModel extends Emitter {","}"],
    exportNames:["VideoListModel"],
    task:'task852'
  }),
  api({
    name:"VideoList",
    runtime:"packages/zenza/src/Playlist/VideoList.js",
    originalSha256:"5a7eb4fd9ac087390a2ac401337584de8c25a2dc20dfd1dafc1fed33a944f03c",
    preamble:["import {Emitter} from '../../../lib/src/Emitter';","import {VideoListModel} from './VideoListModel';","import {VideoListView} from './VideoListView';","import {bounce} from '../../../lib/src/infra/bounce';","import {ThumbInfoLoader} from '../../../lib/src/nico/ThumbInfoLoader';","import {AdDecorationLoader} from '../../../lib/src/nico/AdDecorationLoader';",""],
    beginLines:["//@require AdDecorationLoader"],
    shape:'declarations',
    topLevel:["class VideoList extends Emitter {","}"],
    exportNames:["VideoList"],
    task:'task852'
  }),
  api({
    name:"VideoListItem",
    runtime:"packages/zenza/src/Playlist/VideoListItem.js",
    originalSha256:"5c0127aa27b4adc4ad434f6c7924eab9675e4079ab2b72ac63010ac37963afa4",
    preamble:["import {bounce, throttle} from '../../../lib/src/infra/bounce';","import {textUtil} from '../../../lib/src/text/textUtil';"],
    shape:'declarations',
    topLevel:["/*","class VideoListItem {","}","VideoListItem._itemId = 1;"],
    exportNames:["VideoListItem"],
    task:'task852'
  }),
  // Task870: PlayList (dev build).
  api({
    name:"PlayList",
    runtime:"packages/zenza/src/Playlist/PlayList.js",
    originalSha256:"fddac2dfd8d269699523bab69836808c550bb8423efb588c594a04d62879edb0",
    preamble:["import {global} from '../../../../src/ZenzaContext';","import {VideoListItem} from './VideoListItem';","import {VideoListModel} from './VideoListModel';","import {VideoListItemView} from './VideoListItemView';","import {PlayListModel} from './PlayListModel';","import {VideoList} from './VideoList';","import {RelatedVideoList} from './RelatedVideoList';","import {NicoSearchApiV2Loader} from '../../../lib/src/nico/VideoSearch';","import {PlayListSession} from './PlayListSession';","import {VideoListView} from './VideoListView';","import {PlayListView} from './PlayListView';","","import {textUtil} from '../../../lib/src/text/textUtil';","import {PlaylistApiLoader} from '../../../lib/src/nico/PlaylistApiLoader';","import {MylistApiLoader} from '../../../lib/src/nico/MylistApiLoader';"],
    beginLines:["//@require VideoListItem","//@require VideoListModel","//@require VideoListItemView","//@require PlayListModel","//@require VideoList","//@require RelatedVideoList","//@require PlayListSession","//@require VideoListView","//@require PlayListView"],
    shape:'declarations',
    topLevel:["class PlayList extends VideoList {","}","/* Task 073: 検索でプレイリストに読み込む最大件数。本家検索API(nvapi)の上限が5000件。 */","PlayList.DETAIL_CONCURRENCY = 2;","PlayList.DETAIL_FILL_DELAY_MS = 200;","PlayList.DETAILS_WAIT_MS = 3000;", "PlayList.LIKES_WAIT_MS = 20000;","PlayList.SEARCH_LIMIT_DEFAULT = 1000; // Task 193: 設定の初期値（search.limit）と同じ","PlayList.SEARCH_LIMIT_MIN = 1;","PlayList.SEARCH_LIMIT_MAX = 5000;"],
    exportNames:["PlayList","PlayListSession","VideoListItem","VideoListModel","VideoListItemView","VideoListView","PlayListView","PlayListModel","VideoList","RelatedVideoList"],
    task:'task870'
  }),
  // Task900: playlist views (dev build).
  api({
    name:"VideoListItemView",
    runtime:"packages/zenza/src/Playlist/VideoListItemView.js",
    originalSha256:"dcb1b1aad8cbab7fc6763f3ffc7cf8650cc71c55a3f9bbc3e2434e4c7ff4e29f",
    preamble:["import {textUtil} from '../../../lib/src/text/textUtil';","import {dll} from '../../../components/src/dll';"],
    shape:'declarations',
    topLevel:["class VideoListItemView {","}","VideoListItemView.map = new WeakMap;"],
    exportNames:["VideoListItemView"],
    task:'task900'
  }),
  api({
    name:"VideoListView",
    runtime:"packages/zenza/src/Playlist/VideoListView.js",
    originalSha256:"acd32dcdebe1801eded23ff79ade947cf1934b3ad09b8b7e2323d6560a76e031",
    preamble:["import {global} from '../../../../src/ZenzaContext';","import {Emitter} from '../../../lib/src/Emitter';","import {bounce} from '../../../lib/src/infra/bounce';","import {cssUtil} from '../../../lib/src/css/css';","import {uq} from '../../../lib/src/uQuery';","import {ClassList} from '../../../lib/src/dom/ClassListWrapper';","import {sleep} from '../../../lib/src/infra/sleep';","import {VideoListItemView} from './VideoListItemView';","import {MylistPocketDetector} from '../init/MylistPocketDetector.js';","import {CONSTANT} from '../../../../src/constant';","import {FrameLayer} from '../parts/FrameLayer';","import {dll} from '../../../components/src/dll';",""],
    shape:'declarations',
    topLevel:["class VideoListView extends Emitter {","}","VideoListView.__tpl__ = (`","<!DOCTYPE html>","<html lang=\"ja\">","<head>","<meta charset=\"utf-8\">","<title>VideoList</title>","<style type=\"text/css\">","</style>","<style id=\"listItemStyle\">%CSS%</style>","<body class=\"zenzaRoot\">","<div id=\"listContainer\">","</div>","<div class=\"nowLine\"></div>","<div class=\"scrollToActive command\" title=\"いまここ（再生中の動画へ移動）\" data-command=\"scrollToActiveItem\"></div>","<div class=\"scrollToTop command\" title=\"一番上にスクロール\" data-command=\"scrollToTop\">&#x2303;</div>","</body>","</html>"],
    exportNames:["VideoListView"],
    task:'task900'
  }),
  api({
    name:"PlayListView",
    runtime:"packages/zenza/src/Playlist/PlayListView.js",
    originalSha256:"b7a1fa434cc2c74fa4a2d553cd97423cfc063d16e2cc5caf8867499b98247b80",
    preamble:["import {VideoListView} from './VideoListView';","","import {Emitter} from '../../../lib/src/Emitter';","import {cssUtil} from '../../../lib/src/css/css';","import {ClassList} from '../../../lib/src/dom/ClassListWrapper';","import {uq} from '../../../lib/src/uQuery';","import {global} from '../../../../src/ZenzaContext';",""],
    shape:'declarations',
    topLevel:["class PlayListView extends Emitter {","}","PlayListView.__css__ = (`","PlayListView.__tpl__ = (`"],
    exportNames:["PlayListView"],
    task:'task900'
  }),
  // Task901: storyboard, audio adjuster and css-prop init (dev build).
  api({
    name:"Storyboard",
    runtime:"packages/zenza/src/storyboard/Storyboard.js",
    originalSha256:"d10c5e59db5531afef83c0e8949aaa12588fbc1126735b7324f10f9d645ff3bd",
    preamble:["import {VideoInfoLoader} from '../../../lib/src/nico/VideoInfoLoader';","import {VideoSessionWorker} from '../../../lib/src/nico/VideoSessionWorker';","import {netUtil} from '../../../lib/src/infra/netUtil';","import {RequestDiagnostics} from '../../../lib/src/infra/RequestDiagnostics';","import {Emitter} from '../../../lib/src/Emitter';","import {StoryboardInfoLoader} from '../../../lib/src/nico/StoryboardInfoLoader';","import {StoryboardCacheDb} from '../../../lib/src/nico/StoryboardCacheDb';","import {StoryboardView} from './StoryboardView';","import {StoryboardInfoModel} from './StoryboardInfoModel';","import {SeekBarThumbnail} from './SeekBarThumbnail';","import {StoryboardWorker} from './StoryboardWorker';","import {global} from '../../../../src/ZenzaContext';","import {ClassList} from '../../../lib/src/dom/ClassListWrapper';",""],
    beginLines:["//@require VideoInfoLoader","//@require netUtil","//@require RequestDiagnostics","//@require StoryboardInfoModel","//@require StoryboardView","//@require SeekBarThumbnail","//@require StoryboardWorker"],
    shape:'declarations',
    topLevel:["class SavedSceneLoader {","}","class Storyboard extends Emitter {","}"],
    exportNames:["Storyboard","SeekBarThumbnail","StoryboardWorker","SavedSceneLoader"],
    task:'task901'
  }),
  api({
    name:"StoryboardInfoModel",
    runtime:"packages/zenza/src/storyboard/StoryboardInfoModel.js",
    originalSha256:"c213fa61d5e0bacc41abc8962673d45998abea92c3bd2a3db38048093a546596",
    preamble:["import {Emitter} from '../../../lib/src/Emitter';"],
    shape:'declarations',
    topLevel:["class StoryboardInfoModel extends Emitter {","}"],
    exportNames:["StoryboardInfoModel"],
    task:'task901'
  }),
  api({
    name:"SeekBarThumbnail",
    runtime:"packages/zenza/src/storyboard/SeekBarThumbnail.js",
    originalSha256:"859f3d9a9f42f06353fba61f28e786d1b409d4f35ff1a84ea953ebf827e2d55e",
    preamble:["import {cssUtil} from '../../../lib/src/css/css';","import {uQuery} from '../../../lib/src/uQuery';","import {global} from '../../../../src/ZenzaContext';","import {StoryboardWorker} from './StoryboardWorker';","import {ClassList} from '../../../lib/src/dom/ClassListWrapper';"],
    shape:'declarations',
    topLevel:["class SeekBarThumbnail {","}","SeekBarThumbnail.BASE_WIDTH = 160;","SeekBarThumbnail.BASE_HEIGHT = 90;","SeekBarThumbnail.__tpl__ = (`","`).trim();","SeekBarThumbnail.__css__ = (`","`).trim();"],
    exportNames:["SeekBarThumbnail"],
    task:'task901'
  }),
  api({
    name:"AudioAdjuster",
    runtime:"packages/zenza/src/audio/AudioAdjuster.js",
    originalSha256:"d7dacfd7569818b80877f9b0a20c23f16bc5971f139e508cb624f460d8652a48",
    preamble:[],
    shape:'declarations',
    topLevel:["/*","const AudioAdjuster = (() => {","})();","/*","const loudnessGain = (context, props) => {","};","AudioAdjuster.register({","});","/* Task1168: 「手で上げる」（audio.manualBoost、1〜3倍）。すべての動画に効く */","AudioAdjuster.register({","});"],
    exportNames:["AudioAdjuster"],
    task:'task901'
  }),
  api({
    name:"inintCssProps",
    runtime:"packages/zenza/src/init/inintCssProps.js",
    originalSha256:"9fb388e879fc540822f299c212b7e8853487b8992e8223a2a1f1f63fe26c6208",
    preamble:["import {cssUtil} from '../../../lib/src/css/css';","import {CONSTANT} from '../../../../src/constant';","import {global} from '../../../../src/ZenzaContext';"],
    shape:'declarations',
    topLevel:["const initCssProps = (win) => {","};"],
    exportNames:["initCssProps"],
    task:'task901'
  }),
  api({
    name:'SavedVideoThumbnail',
    runtime:'packages/zenza/src/resume/SavedVideoThumbnail.js',
    originalSha256:'daba95d2ccecfcce21194366bd14a8c1adb6a47a7db903d89ecea94296b564e9',
    preamble:[],shape:'iife',task:'task1001'
  }),
  api({
    name:'NotificationJournalPolicy',
    runtime:'packages/zenza/src/notification/NotificationJournalPolicy.js',
    originalSha256:'e7388faf4ee93c27ca8f5cb262719f651d982129a413964d09b5cf5c3ccf96e6',
    preamble:["import {RequestDiagnostics} from '../../../lib/src/infra/RequestDiagnostics';"], beginLines:['//@require RequestDiagnostics'], shape:'iife', task:'task990'
  }),
  api({
    name:'NotificationJournalStore',
    runtime:'packages/zenza/src/notification/NotificationJournalStore.js',
    originalSha256:'dd71f3753751896b4d3cfb2d033d73b7fc0f7ab9d7e6f40d324c09876352e66e',
    preamble:[], shape:'iife', task:'task990'
  }),
  // ZW-NOTIFY-JOURNAL-20261023: dedicated TypeScript-canonical notification services.
  api({
    name:'NotificationJournal',
    runtime:'src/NotificationJournal.js',
    originalSha256:'55afae85195ea0a5918633cdd00dd52d88b8f74efd2fd2f47dc793e6891ab05a',
    preamble:["import {NotificationJournalPolicy} from '../packages/zenza/src/notification/NotificationJournalPolicy';",
      "import {NotificationJournalStore} from '../packages/zenza/src/notification/NotificationJournalStore';"],
    beginLines:['//@require NotificationJournalPolicy','//@require NotificationJournalStore'],
    shape:'iife',
    task:'taskNLOG20261023'
  }),
  api({
    name:'NotificationHistoryPanel',
    runtime:'src/NotificationHistoryPanel.js',
    originalSha256:'eb600e75ba3689584fbe26f07ccbe231c16b2827432ec2efc75028bb555e2e14',
    preamble:["import {PlaybackStartupTrace} from './PlaybackStartupTrace';", "import {NotificationJournal} from './NotificationJournal';", "import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';"],
    beginLines:["//@require PlaybackStartupTrace", '//@require NotificationJournal','//@require RequestDiagnostics'],
    shape:'iife',
    task:'taskNLOG20261023'
  }),
  // Task1187: いいね・ニコられた・あとで見る・視聴履歴の記録。
  // Task1191: 別のユーザースクリプトと共有する NG 動画の一覧（読むだけ）。
  api({
    name:"SharedNgList",
    runtime:"packages/zenza/src/sharedNg/SharedNgList.js",
    originalSha256:"7f487dd402e258028b79dd53ea18bbd2130f279e1e5ac5f24549ca0de48cc9cd",
    preamble:[],
    shape:'iife',
    task:'task1191'
  }),
  api({
    name:"RecordsStore",
    runtime:"packages/zenza/src/records/RecordsStore.js",
    originalSha256:"4e0273c494a6396fe7f8acc2545880abe18c67730cf6b1147b1cf3e06850084a",
    preamble:[],
    shape:'iife',
    task:'task1187'
  }),
  api({
    name:"LikeHistoryRecovery",
    runtime:"packages/lib/src/nico/LikeHistoryRecovery.js",
    originalSha256:"210a0ba9ecfd14c35b152edc68c0c12ecdafa9b7d0586491e28217df2eefaa0b",
    preamble:["import {LikeApi} from './LikeApi';","import {NVApi} from './NVApi';"],
    beginLines:['//@require LikeApi','//@require NVApi'],
    shape:'iife',
    task:'task1188'
  }),
  api({
    name:"LikesOlderPanel",
    runtime:"packages/zenza/src/records/LikesOlderPanel.js",
    originalSha256:"893a8bc05333e46846f75a7a986dac14586777fd7e5562dc433ff607f88d5838",
    preamble:["import {LikeHistoryRecovery} from '../../../lib/src/nico/LikeHistoryRecovery';"],
    beginLines:['//@require LikeHistoryRecovery'],
    shape:'iife',
    task:'task1187'
  }),
  api({
    name:"RecordsSync",
    runtime:"packages/zenza/src/records/RecordsSync.js",
    originalSha256:"5ed940d93d5026b4607610ae83b7be4c3e40fe7b2b61754feb5759accd32fa37",
    preamble:["import {RecordsStore} from './RecordsStore';","import {LikesOlderPanel} from './LikesOlderPanel';","import {NVApi} from '../../../lib/src/nico/NVApi';","import {LikeApi} from '../../../lib/src/nico/LikeApi.js';","import {MylistApiLoader} from '../../../lib/src/nico/MylistApiLoader';","import {WatchInfoCacheDb} from '../../../lib/src/nico/WatchInfoCacheDb';","import {NicoSearchApiV2Loader} from '../../../lib/src/nico/VideoSearch';"],
    beginLines:['//@require RecordsStore','//@require LikesOlderPanel','//@require NVApi','//@require LikeApi'],
    shape:'iife',
    task:'task1187'
  }),
  api({
    name:"RecordsBackup",
    runtime:"packages/zenza/src/records/RecordsBackup.js",
    originalSha256:"e8b90e385f722a0017d10dd308efb392a00b7aeee69ff0914ea7151bfda22cec",
    preamble:["import {normalizeManualBookmarks} from '../resume/ManualBookmarkPolicy';","import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../resume/ManualBookmarkStore';","import {WatchInfoCacheDb} from '../../../lib/src/nico/WatchInfoCacheDb';"],
    beginLines:['//@require normalizeManualBookmarks','//@require ManualBookmarkRepository'],
    shape:'iife',
    task:'task1193'
  }),
  api({
    name:"SendToPlaylistMenu",
    runtime:"packages/zenza/src/records/SendToPlaylistMenu.js",
    originalSha256:"2f949d28cc032ada86a909076cfb2aa67b211caf00f218b766fd253ea6e1b537",
    preamble:[],
    beginLines:[],
    shape:'iife',
    task:'task1196'
  }),
  api({
    name:"RecordsPanel",
    runtime:"packages/zenza/src/records/RecordsPanel.js",
    originalSha256:"0447bd977d921c050c2ad370904b6c813bc66123c2cfbfd4882c5b2ddba63887",
    preamble:["import {ManualBookmarkDock} from '../resume/ManualBookmarkDock';","import {ManualBookmarkVirtualList} from '../resume/ManualBookmarkVirtualList';","import {RecordsBackup} from './RecordsBackup';","import {SendToPlaylistMenu} from './SendToPlaylistMenu';"],
    beginLines:['//@require ManualBookmarkDock','//@require ManualBookmarkVirtualList','//@require RecordsBackup','//@require SendToPlaylistMenu'],
    shape:'iife',
    task:'task1187'
  }),
  // Task1047: adapters for third-party browser extensions (e.g. history savers), used by WatchPageHistory.
  api({
    name:'ExtensionIntegrations',
    runtime:'packages/zenza/src/init/ExtensionIntegrations.js',
    originalSha256:'e83e2547ea32d24b19419c7ae0f2185205b108adb16bdbda68f61d4663c6c394',
    preamble:[],
    shape:'iife',
    task:'task1047'
  }),
  // Task902: hover menu, base view and page helpers (dev build).
  api({
    name:"WatchPageHistory",
    runtime:"packages/zenza/src/init/WatchPageHistory.js",
    originalSha256:"75e18a9b66e94b75126789d18c90348d2eb522ee2c5abf437cdcc818b111febd",
    preamble:["import {nicoUtil} from '../../../lib/src/nico/nicoUtil';","import {PRODUCT} from '../../../../src/ZenzaContext';","import {ExtensionIntegrations} from './ExtensionIntegrations';","const NicoVideoApi = {};",""],
    beginLines:['//@require ExtensionIntegrations'],
    shape:'declarations',
    topLevel:["const WatchPageHistory = (() => {","})();"],
    exportNames:["WatchPageHistory"],
    task:'task902'
  }),
  api({
    name:"BaseViewComponent",
    runtime:"packages/zenza/src/parts/BaseViewComponent.js",
    originalSha256:"7fab5c2b2943f8caa6b43c5f9e25d9c54aa17fdc4073c98446ee8a4902af5b9b",
    preamble:["import {Emitter} from '../../../lib/src/Emitter';","import {PRODUCT} from '../../../../src/ZenzaContext';","import {cssUtil} from '../../../lib/src/css/css';","import {bounce} from '../../../lib/src/infra/bounce';","import {ClassList} from '../../../lib/src/dom/ClassListWrapper';"],
    shape:'declarations',
    topLevel:["class BaseViewComponent extends Emitter {","}"],
    exportNames:["BaseViewComponent"],
    task:'task902'
  }),
  api({
    name:"replaceRedirectLinks",
    runtime:"packages/zenza/src/init/replaceRedirectLinks.js",
    originalSha256:"cafa7ce20e2014c908e2fbcf90123d29e73e3d577f3085f4d1ec6aa0161e60af",
    preamble:["import {uq} from '../../../lib/src/uQuery';","import {textUtil} from '../../../lib/src/text/textUtil';","import {cssUtil} from '../../../lib/src/css/css';","import {nicoUtil} from '../../../lib/src/nico/nicoUtil';",""],
    shape:'declarations',
    topLevel:["const replaceRedirectLinks = async () => {","};"],
    exportNames:["replaceRedirectLinks"],
    task:'task902'
  }),
  api({
    name:"HoverMenu",
    runtime:"packages/zenza/src/menu/HoverMenu.js",
    originalSha256:"c15b76744b85ae5f75a1bed53ab0d9b992ab245fe7e063536743c6eb32b2fc13",
    preamble:["import {PlaybackStartupTrace} from '../../../../src/PlaybackStartupTrace';", "import {ZenzaWatch} from '../../../../src/ZenzaContext';","import {uq} from '../../../lib/src/uQuery';","import {nicoUtil} from '../../../lib/src/nico/nicoUtil';","import {cssUtil} from '../../../lib/src/css/css';","import {PagePreviewGuard} from '../init/PagePreviewGuard';","import {WatchClickNavigation} from './WatchClickNavigation';","import {VideoInfoLoader} from '../../../lib/src/nico/VideoInfoLoader';"],
    beginLines:["//@require PlaybackStartupTrace", "//@require PagePreviewGuard","//@require WatchClickNavigation","//@require VideoInfoLoader"],
    shape:'declarations',
    topLevel:["class HoverMenu {","}"],
    exportNames:["HoverMenu"],
    task:'task902'
  }),
  // Task960: custom elements, shortcut keys and YouTube wrapper (dev build).
  api({
    name:"CustomElements",
    runtime:"packages/zenza/src/parts/CustomElements.js",
    originalSha256:"ebeba5562f4269720cd0d5e9e5c353100f93cff41ff13bda6798ec4246a8435f",
    preamble:["// import {browser} from '../browser';","// const window = browser.window;",""],
    shape:'declarations',
    topLevel:["const CustomElements = {};","CustomElements.initialize = (() => {","*, *::after, *::before {","}",":host(.owner-comment) * {","}",".root * {","}",".root {","}",".label {","}",".root:hover .label {","}","});"],
    exportNames:["CustomElements"],
    task:'task960'
  }),
  api({
    name:"ShortcutKeyEmitter",
    runtime:"packages/zenza/src/ShortcutKeyEmitter.js",
    originalSha256:"9e68ba0215c23a2cdd4a40011bb4317e038e202a88fb001876b65dd15f6b636c",
    preamble:["import {Emitter} from '../../lib/src/Emitter';","import {SHORTCUT_ACTIONS} from './ShortcutActions';"],
    beginLines:["//@require SHORTCUT_ACTIONS"],
    shape:'declarations',
    topLevel:["class ShortcutKeyEmitter {","}"],
    exportNames:["ShortcutKeyEmitter"],
    task:'task960'
  }),
  api({
    name:"YouTubeWrapper",
    runtime:"packages/zenza/src/videoPlayer/YouTubeWrapper.js",
    originalSha256:"141f3b7151535cccf4bf81c819b50040c15942214812c41887347a1f04797394",
    preamble:["import {startup} from '../../../../src/ZenzaContext';","// import * as _ from 'lodash';","import {global} from '../../../../src/ZenzaContext';","import {Emitter} from '../../../lib/src/Emitter';","import {textUtil} from '../../../lib/src/text/textUtil';"],
    shape:'declarations',
    topLevel:["const { YouTubeWrapper } = (() => {","})();","startup.add('YouTubeWrapper:debug', () => {","});"],
    exportNames:["YouTubeWrapper"],
    task:'task960'
  }),
  // Task962: storyboard view/worker, heat map, supporter credit and video info (legacy strictness) (dev build).
  api({
    name:"StoryboardView",
    runtime:"packages/zenza/src/storyboard/StoryboardView.js",
    originalSha256:"0a44fb81d53fa303a83da3a37d3e93ff7c8d3004cf9c9e7953d6711bcea7bc5b",
    preamble:["import {Emitter} from '../../../lib/src/Emitter';","import {StoryboardInfoModel} from './StoryboardInfoModel';","import {global} from '../../../../src/ZenzaContext';","import {cssUtil} from '../../../lib/src/css/css';","import {textUtil} from '../../../lib/src/text/textUtil';","import {uq} from '../../../lib/src/uQuery';","import {domEvent} from '../../../lib/src/dom/domEvent';","import {TextLabel} from '../../../lib/src/ui/TextLabel';","import {StoryboardWorker} from './StoryboardWorker';","import {MediaTimeline} from '../../../lib/src/dom/MediaTimeline';","import {ClassList} from '../../../lib/src/dom/ClassListWrapper';","","// import {bounce} from '';"],
    shape:'declarations',
    topLevel:["class StoryboardView extends Emitter {","}","StoryboardView.__tpl__ = `","StoryboardView.__css__ = (`","`).trim();"],
    exportNames:["StoryboardView"],
    task:'task962'
  }),
  api({
    name:"HeatMapWorker",
    runtime:"packages/zenza/src/heatMap/HeatMapWorker.js",
    originalSha256:"580924190640fa0cf57a70b155be9a5e526bb3b8b4d6b5d552595bb64f36a87a",
    preamble:["import {workerUtil} from '../../../lib/src/infra/workerUtil';","import {global} from '../../../../src/ZenzaContext';","// import {WatchInfoCacheDb} from '../../../lib/src/nico/WatchInfoCacheDb';",""],
    shape:'declarations',
    topLevel:["function HeatMapInitFunc(self) {","} // end of HeatMapInitFunc","const HeatMapWorker = (() => {","})();","const HeatMap = HeatMapInitFunc({","});","const heatMapCacheEntry = (payload, currentWatchId) => {","};"],
    exportNames:["HeatMap","HeatMapWorker","heatMapCacheEntry"],
    task:'task962'
  }),
  api({
    name:"SupporterCredit",
    runtime:"packages/zenza/src/videoPlayer/SupporterCredit.js",
    originalSha256:"337984deab1563413345ba0e6cc43ce3a706dccac0161df489209c156aaaefcc",
    preamble:["import {RequestDiagnostics} from '../../../lib/src/infra/RequestDiagnostics';"],
    shape:'declarations',
    topLevel:["/*","const SupporterCredit = (() => {","})();"],
    exportNames:["SupporterCredit"],
    task:'task962'
    ,beginLines:['//@require RequestDiagnostics']
  }),
  api({
    name:"StoryboardWorker",
    runtime:"packages/zenza/src/storyboard/StoryboardWorker.js",
    originalSha256:"516b6c9c9f604030d3cfb40f1eb6ed10987017f18f7908ddac5fe927f97a27d8",
    preamble:["import {workerUtil} from '../../../lib/src/infra/workerUtil';","import {StoryboardInfoModel} from './StoryboardInfoModel';"],
    shape:'declarations',
    topLevel:["const StoryboardWorker = (() => {","})();"],
    exportNames:["StoryboardWorker"],
    task:'task962'
  }),
  api({
    name:"VideoInfo",
    runtime:"src/VideoInfo.js",
    originalSha256:"8fe0643872460863ed2caccdca5c7415bd69aca49d1878da661cf9c72f54df04",
    preamble:["import {textUtil} from '../packages/lib/src/text/textUtil';","import {PromiseHandler} from '../packages/lib/src/Emitter';","import {selectAutoResume} from '../packages/zenza/src/resume/AutoResumePolicy';",""],
    shape:'declarations',
    topLevel:["class JSONable {","}","class DomandInfo extends JSONable {","}","class DmcInfo extends JSONable {","}","class VideoFilter {","}","class VideoInfoModel extends JSONable {","}"],
    exportNames:["DmcInfo","VideoInfoModel","VideoFilter"],
    task:'task962'
  }),
  // Task963: screen filter, tag list, comment input/panel and video player (legacy strictness) (dev build).
  api({
    name:"ScreenFilter",
    runtime:"packages/zenza/src/videoPlayer/ScreenFilter.js",
    originalSha256:"c47d2b1c3a2ef086000d14a4f14bd1f7baf17ea6de8bc5336b94a56f1fca29ed",
    // Task1184: GPU で描く部品を使う（上級者設定など同梱しない所では無いので、使う側で有無を確かめる）
    preamble:["import {ScreenFilterGL} from './ScreenFilterGL';"],
    shape:'declarations',
    topLevel:["/*","const ScreenFilter = (() => {","})();","/*","const ScreenFilterPanel = (() => {","})();"],
    exportNames:["ScreenFilter","ScreenFilterPanel"],
    task:'task963'
  }),
  api({
    name:"TagListView",
    runtime:"src/TagListView.js",
    originalSha256:"649a28545e4e31728b88be64ae2f47f1cdfafc94f7c62973dac48c08b5735527",
    preamble:["import {ZenzaWatch} from './ZenzaContext';","import {NicodicArticleLoader} from '../packages/lib/src/nico/loader';","import {BaseViewComponent} from '../packages/zenza/src/parts/BaseViewComponent';","import {TagEditApi} from '../packages/lib/src/nico/TagEditApi';","import {parseVideoSearchSortValue} from '../packages/lib/src/nico/VideoSearch';","import {Config} from './Config';","import {textUtil} from '../packages/lib/src/text/textUtil';","import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';",""],
    shape:'declarations',
    topLevel:["class TagListView extends BaseViewComponent {","}","const dicIconSvg = (left, right, opacity) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 16 16\" opacity=\"' + opacity + '\">' +","TagListView.DIC_ICON_EXISTS = dicIconSvg('#d2483f', '#f0938c', '1');","TagListView.DIC_ICON_NONE = dicIconSvg('#999999', '#cccccc', '0.5');","TagListView.__shadow__ = (`","TagListView.__css__ = (`","class TagItemMenu extends HTMLElement {","}","if (window.customElements) {","}"],
    exportNames:["TagListView"],
    task:'task963'
  }),
  api({
    name:"CommentInputPanel",
    runtime:"src/CommentInputPanel.js",
    originalSha256:"6b8d08eee0ec4ef845168c27d6c6a35733cddd65ca12875dd902a6346b2bd04a",
    preamble:["import * as _ from 'lodash';","import {CONSTANT} from './constant';","import {Emitter} from './baselib';","import {css} from '../packages/lib/src/css/css';","import {uq} from '../packages/lib/src/uQuery';","import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';","import {UiVisibilityRegistry} from './UiVisibilityRegistry';","import {CommentSubmitLifetime} from '../packages/lib/src/nico/CommentSubmitLifetime';"],
    beginLines:["//@require UiVisibilityRegistry","//@require CommentSubmitLifetime"],
    shape:'declarations',
    topLevel:["/*","const CommandPicker = (() => {","})();","class CommentInputPanel extends Emitter {","}","CommentInputPanel.CommandPicker = CommandPicker;","CommentInputPanel.POPOVER_EDGE_MARGIN = 8;","CommentInputPanel.__css__ = (`","`).trim();","CommentInputPanel.__tpl__ = (() => {","})();"],
    exportNames:["CommentInputPanel"],
    task:'task963'
  }),
  api({
    name:"CommentPanel",
    runtime:"src/CommentPanel.js",
    originalSha256:"1d9daffb7354b5057b3dd0b509986c184266f94e1891f8df036e43945814ce94",
    preamble:["import {NICORU} from './ZenzaContext';","import _ from 'lodash';","import {global} from './ZenzaContext';","import {BaseViewComponent} from './util';","import {FrameLayer} from '../packages/zenza/src/parts/FrameLayer';","import {CONSTANT} from './constant';","// NICORU（ニコるアイコンの data URL）は src/_template.js の monkey 内で const として定義され、","// 連結ビルドで同じスコープに入る。どのモジュールも export していないため import では表せない（Task 087 / ZW-007）","import {Emitter} from './baselib';","import {bounce, throttle} from '../packages/lib/src/infra/bounce';","import {textUtil} from '../packages/lib/src/text/textUtil';","import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';","import {css} from '../packages/lib/src/css/css';","import {uq} from '../packages/lib/src/uQuery';","import {Clipboard} from '../packages/lib/src/dom/Clipboard';","import {cssUtil} from '../packages/lib/src/css/css';","import {env} from '../packages/lib/src/infra/env';","import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';",""],
    shape:'declarations',
    topLevel:["class CommentListModel extends Emitter {","}","class CommentListView extends Emitter {","}","CommentListView.ITEM_HEIGHT = 40;","CommentListView.__css__ = '';","CommentListView.__tpl__ = (`","<!DOCTYPE html>","<html lang=\"ja\">","<head>","<meta charset=\"utf-8\">","<title>CommentList</title>","<style type=\"text/css\">","/*","*/","</style>","<style id=\"listItemStyle\">%CSS%</style>","<body class=\"zenzaRoot\">","</body>","</html>","const CommentListItemView = (() => {","/*","*/","})();","class CommentListItem {","}","CommentListItem._itemId = 0;","class NicoruAllJob {","}","class CommentPanelView extends Emitter {","}","CommentPanelView.__css__ = `","CommentPanelView.__tpl__ = (`","class CommentPanel extends Emitter {","}","class TimeMachineView extends BaseViewComponent {","}","TimeMachineView._shadow_ = (`","TimeMachineView.__tpl__ = ('<div class=\"TimeMachineView\"></div>').trim();"],
    exportNames:["CommentPanel"],
    task:'task963'
  }),
  api({
    name:"NicoVideoPlayer",
    runtime:"src/NicoVideoPlayer.js",
    beginLines:["//@require createPlaybackRateReconciler"],
    originalSha256:"698a43dc2d2c0559dc31166c6af471de6fbf234dde3fe6346a3a82c6c630c86e",
    preamble:["import {global} from './ZenzaContext';","import {NicoCommentPlayer} from './CommentPlayer';","import {util, Config, Fullscreen, VideoCaptureUtil, BaseViewComponent} from './util';","import {YouTubeWrapper} from '../packages/zenza/src/videoPlayer/YouTubeWrapper';","import {CONSTANT} from './constant';","import {Emitter} from './baselib';","import {NicoChatFilter} from '../packages/zenza/src/commentLayer/NicoChatFilter';","import {cssUtil} from '../packages/lib/src/css/css';","import {MediaTimeline} from '../packages/lib/src/dom/MediaTimeline';","import {bounce} from '../packages/lib/src/infra/bounce';","import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';","import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';","import {ScreenFilter} from '../packages/zenza/src/videoPlayer/ScreenFilter';","import {SupporterCredit} from '../packages/zenza/src/videoPlayer/SupporterCredit';","import {ScreenshotFileName} from './ScreenshotFileName';","import {createPlaybackRateReconciler} from '../packages/zenza/src/videoPlayer/PlaybackRateReconciler';",""],
    shape:'declarations',
    topLevel:["class NicoVideoPlayer extends Emitter {","}","NicoVideoPlayer.CREDIT_PRELOAD_SEC = 45;","NicoVideoPlayer.CREDIT_WAIT_MS = 5000;","class ContextMenu extends BaseViewComponent {","}","ContextMenu.__css__ = (`","ContextMenu.__tpl__ = (`","`).trim();","class VideoPlayer extends Emitter {","}","VideoPlayer.__css__ = `","class TouchWrapper extends Emitter {","}"],
    exportNames:["NicoVideoPlayer","ContextMenu","VideoPlayer"],
    task:'task963'
  }),
  // Task964: video control bar, video info panel and player dialog (legacy strictness) (dev build).
  api({
    name:"VideoControlBar",
    runtime:"src/VideoControlBar.js",
    originalSha256:"d09abbae24d0048e7b9fa3e9d28ad9d2052901457fd2107d0032f5a3c3ec5250",
    preamble:["import {startup} from './ZenzaContext';","// import * as _ from 'lodash';", "import {ZenzaWatch, global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {SeekBarThumbnail, Storyboard} from './StoryBoard';", "import {util, BaseViewComponent} from './util';", "import {Emitter} from './baselib';", "import {throttle, bounce} from '../packages/lib/src/infra/bounce';", "import {HeatMapWorker, heatMapCacheEntry} from '../packages/zenza/src/heatMap/HeatMapWorker';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {TextLabel} from '../packages/lib/src/ui/TextLabel';", "import {cssUtil} from '../packages/lib/src/css/css';", "import {RequestAnimationFrame} from '../packages/lib/src/infra/RequestAnimationFrame';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {VideoControlState} from './State';", "import {WindowResizeObserver} from '../packages/lib/src/infra/Observable';", "import {ScreenFilter} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {TimelineGeometry} from '../packages/zenza/src/sceneSearch/TimelineGeometry';", "import {SceneResumeMarkerPresenter} from '../packages/zenza/src/sceneSearch/SceneResumeMarkerPresenter';", "import {CommentPreview} from './CommentPreview';", "import {SeekBarToolTip} from './SeekBarToolTip';", "import {SmoothSeekBarPointer, WheelSeeker} from './SmoothSeekBarPointer';"],
    beginLines:["//@require ZenzaCommentHistoryCore","//@require UiVisibilityRegistry","//@require TimelineGeometry","//@require SceneResumeMarkerPresenter"],
    shape:'declarations',
    topLevel:["const historyTriggerKeyGuard = (event) => {","};","class VideoControlBar extends Emitter {","}","VideoControlBar.BASE_HEIGHT = CONSTANT.CONTROL_BAR_HEIGHT;","VideoControlBar.BASE_SEEKBAR_HEIGHT = 10;","startup.add('VideoControlBar:style', () => {","`, { className: 'videoControlBar' });","`, { className: 'screenMode for-popup videoControlBar', disabled: true });","`, { className: 'screenMode for-full videoControlBar', disabled: true });","`, { className: 'screenMode for-screen-full videoControlBar', disabled: true });","});","VideoControlBar.__tpl__ = (`"],
    exportNames:["VideoControlBar", "HeatMapWorker"],
    task:'task964'
  }),
  api({
    name:"CommentPreview",
    runtime:"src/CommentPreview.js",
    originalSha256:"a73130f559324963d454d1e49a62bcd344a45830370ebc73d212388df1788f58",
    preamble:["import {startup} from './ZenzaContext';","// import * as _ from 'lodash';","import {ZenzaWatch, global} from './ZenzaContext';","import {CONSTANT} from './constant';","import {SeekBarThumbnail, Storyboard} from './StoryBoard';","import {util, BaseViewComponent} from './util';","import {Emitter} from './baselib';","import {throttle, bounce} from '../packages/lib/src/infra/bounce';","import {HeatMapWorker, heatMapCacheEntry} from '../packages/zenza/src/heatMap/HeatMapWorker';","import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';","import {TextLabel} from '../packages/lib/src/ui/TextLabel';","import {cssUtil} from '../packages/lib/src/css/css';","import {RequestAnimationFrame} from '../packages/lib/src/infra/RequestAnimationFrame';","import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';","import {VideoControlState} from './State';","import {WindowResizeObserver} from '../packages/lib/src/infra/Observable';","import {ScreenFilter} from '../packages/zenza/src/videoPlayer/ScreenFilter';","import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';","import {UiVisibilityRegistry} from './UiVisibilityRegistry';","import {TimelineGeometry} from '../packages/zenza/src/sceneSearch/TimelineGeometry';","import {SceneResumeMarkerPresenter} from '../packages/zenza/src/sceneSearch/SceneResumeMarkerPresenter';"],
    shape:'declarations',
    topLevel:["class CommentPreviewModel extends Emitter {","}","class CommentPreviewView {","}","class CommentPreviewChatItem {","}","CommentPreviewView.MAX_HEIGHT = 200;","CommentPreviewView.WIDTH = 350;","CommentPreviewView.HOVER_WIDTH = 180;","CommentPreviewView.ITEM_HEIGHT = 20;","CommentPreviewView.__tpl__ = (`","startup.add('CommentPreview:style', () => {","`, { className: 'commentPreview' });","`, { className: 'commentPreview list' });","`, { className: 'commentPreview hover' });","});","class CommentPreview {","}"],
    exportNames:["CommentPreviewModel", "CommentPreviewView", "CommentPreview"],
    task:'task1063'
  }),
  api({
    name:"SeekBarToolTip",
    runtime:"src/SeekBarToolTip.js",
    originalSha256:"33b205048cefe07df04ff75dec6766c4fc5e9d9711eaf70262cc0688b3868528",
    preamble:["// import * as _ from 'lodash';","import {ZenzaWatch, global} from './ZenzaContext';","import {CONSTANT} from './constant';","import {SeekBarThumbnail, Storyboard} from './StoryBoard';","import {util, BaseViewComponent} from './util';","import {Emitter} from './baselib';","import {throttle, bounce} from '../packages/lib/src/infra/bounce';","import {HeatMapWorker, heatMapCacheEntry} from '../packages/zenza/src/heatMap/HeatMapWorker';","import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';","import {TextLabel} from '../packages/lib/src/ui/TextLabel';","import {cssUtil} from '../packages/lib/src/css/css';","import {RequestAnimationFrame} from '../packages/lib/src/infra/RequestAnimationFrame';","import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';","import {VideoControlState} from './State';","import {WindowResizeObserver} from '../packages/lib/src/infra/Observable';","import {ScreenFilter} from '../packages/zenza/src/videoPlayer/ScreenFilter';","import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';","import {UiVisibilityRegistry} from './UiVisibilityRegistry';","import {TimelineGeometry} from '../packages/zenza/src/sceneSearch/TimelineGeometry';","import {SceneResumeMarkerPresenter} from '../packages/zenza/src/sceneSearch/SceneResumeMarkerPresenter';"],
    shape:'declarations',
    topLevel:["class SeekBarToolTip {", "}", "SeekBarToolTip.__css__ = (`", "SeekBarToolTip.__tpl__ = (`"],
    exportNames:["SeekBarToolTip"],
    task:'task1063'
  }),
  api({
    name:"SmoothSeekBarPointer",
    runtime:"src/SmoothSeekBarPointer.js",
    originalSha256:"6323b230c7d3adbb9432098c5027ae6727e4b431bd8a169a2cdcfe576002378f",
    preamble:["// import * as _ from 'lodash';","import {ZenzaWatch, global} from './ZenzaContext';","import {CONSTANT} from './constant';","import {SeekBarThumbnail, Storyboard} from './StoryBoard';","import {util, BaseViewComponent} from './util';","import {Emitter} from './baselib';","import {throttle, bounce} from '../packages/lib/src/infra/bounce';","import {HeatMapWorker, heatMapCacheEntry} from '../packages/zenza/src/heatMap/HeatMapWorker';","import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';","import {TextLabel} from '../packages/lib/src/ui/TextLabel';","import {cssUtil} from '../packages/lib/src/css/css';","import {RequestAnimationFrame} from '../packages/lib/src/infra/RequestAnimationFrame';","import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';","import {VideoControlState} from './State';","import {WindowResizeObserver} from '../packages/lib/src/infra/Observable';","import {ScreenFilter} from '../packages/zenza/src/videoPlayer/ScreenFilter';","import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';","import {UiVisibilityRegistry} from './UiVisibilityRegistry';","import {TimelineGeometry} from '../packages/zenza/src/sceneSearch/TimelineGeometry';","import {SceneResumeMarkerPresenter} from '../packages/zenza/src/sceneSearch/SceneResumeMarkerPresenter';"],
    shape:'declarations',
    topLevel:["class SmoothSeekBarPointer {", "}", "class WheelSeeker extends BaseViewComponent {", "}"],
    exportNames:["SmoothSeekBarPointer", "WheelSeeker"],
    task:'task1063'
  }),
  api({
    name:"VideoInfoPanel",
    runtime:"src/VideoInfoPanel.js",
    originalSha256:"adefb638a20d57bf47fcb604725a2e20841a51236a2de5792cd98234af4011ce",
    preamble:["import {startup} from './ZenzaContext';","import {ZenzaWatch, global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {Config} from './Config';", "import {UaaLoader} from '../packages/lib/src/nico/loader';", "import {NVApi} from '../packages/lib/src/nico/NVApi';", "import {RelatedVideoList} from '../packages/zenza/src/Playlist/RelatedVideoList';", "import {TagListView} from './TagListView';", "import {parseVideoSearchSortValue, NicoSearchApiV2Loader} from '../packages/lib/src/nico/VideoSearch';", "import {TagSuggestLoader} from '../packages/lib/src/nico/TagSuggestLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {BaseViewComponent} from '../packages/zenza/src/parts/BaseViewComponent';", "import {Emitter} from '../packages/lib/src/Emitter';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {Fullscreen} from '../packages/lib/src/dom/Fullscreen';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {uq} from '../packages/lib/src/uQuery';", "import {domEvent} from '../packages/lib/src/dom/domEvent';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {MylistPocketDetector} from '../packages/zenza/src/init/MylistPocketDetector';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "const VideoItemObserver = {", "  observe: () => {}", "};", "import {VideoHeaderPanel} from './VideoHeaderPanel';", "import {UaaView} from './UaaView';", "import {RelatedInfoMenu} from './RelatedInfoMenu';", "import {VideoMetaInfo} from './VideoMetaInfo';"],
    beginLines:["//@require RelatedMenuActions","//@require RelatedMenuOrder","//@require UiVisibilityRegistry","//@require OfficialPlayerRoute"],
    shape:'declarations',
    topLevel:["class VideoInfoPanel extends Emitter {","}","startup.add('VideoInfoPanel:style-1', () => {","`, { className: 'screenMode for-full videoInfoPanel' });","`, { className: 'screenMode for-popup videoInfoPanel' });","});","uq.ready().then(() => {","});","startup.add('VideoInfoPanel:style-2', () => {","`, { className: 'screenMode for-dialog videoInfoPanel' });","`, { className: 'domain slack-com', disabled: true });","});","VideoInfoPanel.__tpl__ = (`"],
    exportNames:["VideoInfoPanel"],
    task:'task964'
  }),
  api({
    name:"VideoHeaderPanel",
    runtime:"src/VideoHeaderPanel.js",
    originalSha256:"d15c4e8034d82b096c955255b2b482d07bd11a307620b9c7e2ef101c4cf39919",
    preamble:["import {startup} from './ZenzaContext';","import {ZenzaWatch, global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {Config} from './Config';", "import {UaaLoader} from '../packages/lib/src/nico/loader';", "import {RelatedVideoList} from '../packages/zenza/src/Playlist/RelatedVideoList';", "import {TagListView} from './TagListView';", "import {parseVideoSearchSortValue, NicoSearchApiV2Loader} from '../packages/lib/src/nico/VideoSearch';", "import {TagSuggestLoader} from '../packages/lib/src/nico/TagSuggestLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {BaseViewComponent} from '../packages/zenza/src/parts/BaseViewComponent';", "import {Emitter} from '../packages/lib/src/Emitter';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {Fullscreen} from '../packages/lib/src/dom/Fullscreen';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {uq} from '../packages/lib/src/uQuery';", "import {domEvent} from '../packages/lib/src/dom/domEvent';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {MylistPocketDetector} from '../packages/zenza/src/init/MylistPocketDetector';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "const VideoItemObserver = {", "  observe: () => {}", "};", "import {VideoSearchForm} from './VideoSearchForm';", "import {RelatedInfoMenu} from './RelatedInfoMenu';", "import {VideoMetaInfo} from './VideoMetaInfo';"],
    shape:'declarations',
    topLevel:["class VideoHeaderPanel extends Emitter {","}","startup.add('VideoHeaderPanel:style', () => {","`, { className: 'screenMode for-popup videoHeaderPanel', disabled: true });","`, { className: 'screenMode for-dialog videoHeaderPanel', disabled: true });","`, { className: 'screenMode for-full videoHeaderPanel', disabled: true });","});","VideoHeaderPanel.__css__ = (`","VideoHeaderPanel.HOLD_LINGER_MS = 1500;","VideoHeaderPanel.__tpl__ = (`"],
    exportNames:["VideoHeaderPanel"],
    task:'task1063'
  }),
  api({
    name:"VideoSearchForm",
    runtime:"src/VideoSearchForm.js",
    originalSha256:"f743e4fe47d98f94f76e0356c381aaa19b55a1aed3d6795b1e96b6559d9dc19a",
    beginLines:['//@require RequestDiagnostics'],
    preamble:["import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';","import {startup} from './ZenzaContext';","import {ZenzaWatch, global} from './ZenzaContext';","import {CONSTANT} from './constant';","import {Config} from './Config';","import {UaaLoader} from '../packages/lib/src/nico/loader';","import {RelatedVideoList} from '../packages/zenza/src/Playlist/RelatedVideoList';","import {TagListView} from './TagListView';","import {parseVideoSearchSortValue, NicoSearchApiV2Loader} from '../packages/lib/src/nico/VideoSearch';","import {TagSuggestLoader} from '../packages/lib/src/nico/TagSuggestLoader';","import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';","import {BaseViewComponent} from '../packages/zenza/src/parts/BaseViewComponent';","import {Emitter} from '../packages/lib/src/Emitter';","import {sleep} from '../packages/lib/src/infra/sleep';","import {Fullscreen} from '../packages/lib/src/dom/Fullscreen';","import {textUtil} from '../packages/lib/src/text/textUtil';","import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';","import {css, cssUtil} from '../packages/lib/src/css/css';","import {uq} from '../packages/lib/src/uQuery';","import {domEvent} from '../packages/lib/src/dom/domEvent';","import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';","import {MylistPocketDetector} from '../packages/zenza/src/init/MylistPocketDetector';","import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';","import {RelatedMenuOrder} from './RelatedMenuOrder';","import {UiVisibilityRegistry} from './UiVisibilityRegistry';","import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';","const VideoItemObserver = {","  observe: () => {}","};"],
    shape:'declarations',
    topLevel:["class VideoSearchForm extends Emitter {","}","VideoSearchForm.UNORDERABLE = ['h', 'p'];","startup.add('VideoSearchForm:style', () => {","`, { className: 'screenMode for-popup videoSearchPanel', disabled: true });","});","VideoSearchForm.VIDEO_ID_REG =","VideoSearchForm.MAX_VIDEO_ID_CARDS = 5;","VideoSearchForm.VIDEO_ID_SUGGEST_MODES = ['merged', 'side', 'delayed'];","VideoSearchForm.MAX_VIDEO_ID_TAGS = 10;","VideoSearchForm.VIDEO_ID_CARD_DELAY_MS = 500;","VideoSearchForm.WORD_COUNT_DELAY_MS = 300;","VideoSearchForm.WORD_COUNT_CACHE_SIZE = 200;","VideoSearchForm.__css__ = (`","VideoSearchForm.__tpl__ = (`"],
    exportNames:["VideoSearchForm"],
    task:'task1063'
  }),
  api({
    name:"UaaView",
    runtime:"src/UaaView.js",
    originalSha256:"c6a88ae4f41eea8063fe4f78520d5df228f0c41ae8f542139dfaea966f059726",
    preamble:["import {ZenzaWatch, global} from './ZenzaContext';","import {CONSTANT} from './constant';","import {Config} from './Config';","import {UaaLoader} from '../packages/lib/src/nico/loader';","import {RelatedVideoList} from '../packages/zenza/src/Playlist/RelatedVideoList';","import {TagListView} from './TagListView';","import {parseVideoSearchSortValue, NicoSearchApiV2Loader} from '../packages/lib/src/nico/VideoSearch';","import {TagSuggestLoader} from '../packages/lib/src/nico/TagSuggestLoader';","import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';","import {BaseViewComponent} from '../packages/zenza/src/parts/BaseViewComponent';","import {Emitter} from '../packages/lib/src/Emitter';","import {sleep} from '../packages/lib/src/infra/sleep';","import {Fullscreen} from '../packages/lib/src/dom/Fullscreen';","import {textUtil} from '../packages/lib/src/text/textUtil';","import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';","import {css, cssUtil} from '../packages/lib/src/css/css';","import {uq} from '../packages/lib/src/uQuery';","import {domEvent} from '../packages/lib/src/dom/domEvent';","import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';","import {MylistPocketDetector} from '../packages/zenza/src/init/MylistPocketDetector';","import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';","import {RelatedMenuOrder} from './RelatedMenuOrder';","import {UiVisibilityRegistry} from './UiVisibilityRegistry';","import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';","const VideoItemObserver = {","  observe: () => {}","};"],
    shape:'declarations',
    topLevel:["class UaaView extends BaseViewComponent {", "}", "UaaView._shadow_ = (`", "UaaView.__tpl__ = ('<div class=\"uaaView\"></div>').trim();", "UaaView.__css__ = (`"],
    exportNames:["UaaView"],
    task:'task1063'
  }),
  api({
    name:"RelatedInfoMenu",
    runtime:"src/RelatedInfoMenu.js",
    originalSha256:"33dd63d41d97a9adb295584187f0ab95c066cc4b01b1eeb25617878663345247",
    preamble:["import {ZenzaWatch, global} from './ZenzaContext';","import {CONSTANT} from './constant';","import {Config} from './Config';","import {UaaLoader} from '../packages/lib/src/nico/loader';","import {RelatedVideoList} from '../packages/zenza/src/Playlist/RelatedVideoList';","import {TagListView} from './TagListView';","import {parseVideoSearchSortValue, NicoSearchApiV2Loader} from '../packages/lib/src/nico/VideoSearch';","import {TagSuggestLoader} from '../packages/lib/src/nico/TagSuggestLoader';","import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';","import {BaseViewComponent} from '../packages/zenza/src/parts/BaseViewComponent';","import {Emitter} from '../packages/lib/src/Emitter';","import {sleep} from '../packages/lib/src/infra/sleep';","import {Fullscreen} from '../packages/lib/src/dom/Fullscreen';","import {textUtil} from '../packages/lib/src/text/textUtil';","import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';","import {css, cssUtil} from '../packages/lib/src/css/css';","import {uq} from '../packages/lib/src/uQuery';","import {domEvent} from '../packages/lib/src/dom/domEvent';","import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';","import {MylistPocketDetector} from '../packages/zenza/src/init/MylistPocketDetector';","import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';","import {RelatedMenuOrder} from './RelatedMenuOrder';","import {UiVisibilityRegistry} from './UiVisibilityRegistry';","import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';","const VideoItemObserver = {","  observe: () => {}","};"],
    shape:'declarations',
    topLevel:["class RelatedInfoMenu extends BaseViewComponent {", "}", "RelatedInfoMenu._css_ = ('').trim();", "RelatedInfoMenu._shadow_ = (`"],
    exportNames:["RelatedInfoMenu"],
    task:'task1063'
  }),
  api({
    name:"VideoMetaInfo",
    runtime:"src/VideoMetaInfo.js",
    originalSha256:"d5889a611090ab6e867fdaa5937361bf2afac1beec46b3beaa47708bbfab2116",
    preamble:["import {ZenzaWatch, global} from './ZenzaContext';","import {CONSTANT} from './constant';","import {Config} from './Config';","import {UaaLoader} from '../packages/lib/src/nico/loader';","import {RelatedVideoList} from '../packages/zenza/src/Playlist/RelatedVideoList';","import {TagListView} from './TagListView';","import {parseVideoSearchSortValue, NicoSearchApiV2Loader} from '../packages/lib/src/nico/VideoSearch';","import {TagSuggestLoader} from '../packages/lib/src/nico/TagSuggestLoader';","import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';","import {BaseViewComponent} from '../packages/zenza/src/parts/BaseViewComponent';","import {Emitter} from '../packages/lib/src/Emitter';","import {sleep} from '../packages/lib/src/infra/sleep';","import {Fullscreen} from '../packages/lib/src/dom/Fullscreen';","import {textUtil} from '../packages/lib/src/text/textUtil';","import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';","import {css, cssUtil} from '../packages/lib/src/css/css';","import {uq} from '../packages/lib/src/uQuery';","import {domEvent} from '../packages/lib/src/dom/domEvent';","import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';","import {MylistPocketDetector} from '../packages/zenza/src/init/MylistPocketDetector';","import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';","import {RelatedMenuOrder} from './RelatedMenuOrder';","import {UiVisibilityRegistry} from './UiVisibilityRegistry';","import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';","const VideoItemObserver = {","  observe: () => {}","};"],
    shape:'declarations',
    topLevel:["class VideoMetaInfo extends BaseViewComponent {", "}", "VideoMetaInfo._css_ = ('').trim();", "VideoMetaInfo._shadow_ = (`"],
    exportNames:["VideoMetaInfo"],
    task:'task1063'
  }),
  // Task1060: NicoVideoPlayerDialog.ts から分割した部品。
  api({
    name:"VideoHoverMenu",
    runtime:"src/VideoHoverMenu.js",
    originalSha256:"49349df9f96c3bd53c39d0cfaf8050197e0d9607c1164e9d7a57398f9c43c832",
    preamble:["import {startup} from './ZenzaContext';", "import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", ""],
    shape:'declarations',
    topLevel:["class VideoHoverMenu {", "}", "startup.add('VideoHoverMenu:style', () => {", "});", "VideoHoverMenu.__tpl__ = (`"],
    exportNames:["VideoHoverMenu"],
    task:'task1060'
  }),
  // Task1060: NicoVideoPlayerDialog.ts から分割した部品。
  api({
    name:"NicoVideoPlayerDialogView",
    runtime:"src/NicoVideoPlayerDialogView.js",
    originalSha256:"cb3ed4b0c4f2a43a052f4a0ab3f80d7ab782dfc229114a233c62495336df7f9e",
    preamble:["import {startup} from './ZenzaContext';","import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {VideoHoverMenu} from './VideoHoverMenu';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", "import {NicoVideoPlayerDialogViewSmallMode} from './NicoVideoPlayerDialogViewSmallMode';", "import {NicoVideoPlayerDialogViewBookmarks} from './NicoVideoPlayerDialogViewBookmarks';", "import {NicoVideoPlayerDialogViewFeedback} from './NicoVideoPlayerDialogViewFeedback';", "import {VariablesMapper} from './VariablesMapper';", ""],
    beginLines:["//@require NicoVideoPlayerDialogViewSmallMode", "//@require NicoVideoPlayerDialogViewBookmarks", "//@require NicoVideoPlayerDialogViewFeedback"],
    shape:'declarations',
    topLevel:["class NicoVideoPlayerDialogView extends Emitter {","}","for (const role of [NicoVideoPlayerDialogViewSmallMode, NicoVideoPlayerDialogViewBookmarks, NicoVideoPlayerDialogViewFeedback]) {","}","startup.add('NicoVideoPlayerDialogView:style', () => {","`, { className: 'screenMode for-full', disabled: true });","`, { className: 'screenMode for-popup', disabled: true });","body.zenzaScreenMode_sideView,","body.zenzaScreenMode_small {","}","`, { className: 'domain slack-com', disabled: true });","`, { className: 'screenMode for-dialog', disabled: true });","`, { className: 'zenza-open', disabled: true });","});","NicoVideoPlayerDialogView.__css__ = `","NicoVideoPlayerDialogView.__tpl__ = (`"],
    exportNames:["NicoVideoPlayerDialogView"],
    task:'task1060'
  }),
  api({
    name:"VariablesMapper",
    runtime:"src/VariablesMapper.js",
    originalSha256:"489aa85a0ec50e224aac2f703686304b2d64204c4a6d8b336aa75de56d6666fa",
    preamble:["import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {VideoHoverMenu} from './VideoHoverMenu';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", ""],
    shape:'declarations',
    topLevel:["class VariablesMapper {", "}"],
    exportNames:["VariablesMapper"],
    task:'task1063'
  }),
  api({
    name:"NicoVideoPlayerDialogViewSmallMode",
    runtime:"src/NicoVideoPlayerDialogViewSmallMode.js",
    originalSha256:"fa1da8faa702efb455e8be02ed4222d3923cddc258ada11fc31d94f3ef38c89a",
    preamble:["import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {VideoHoverMenu} from './VideoHoverMenu';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", "import {NicoVideoPlayerDialogViewBookmarks} from './NicoVideoPlayerDialogViewBookmarks';", "import {NicoVideoPlayerDialogViewFeedback} from './NicoVideoPlayerDialogViewFeedback';", ""],
    task:'task1063'
  }),
  api({
    name:"NicoVideoPlayerDialogViewBookmarks",
    runtime:"src/NicoVideoPlayerDialogViewBookmarks.js",
    originalSha256:"f97a8068b9aa011471b892d34bf31a38886539ac89014fc9c64e55e708296945",
    preamble:["import {SendToPlaylistMenu} from '../packages/zenza/src/records/SendToPlaylistMenu';","import {RecordsSync} from '../packages/zenza/src/records/RecordsSync';", "import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {VideoHoverMenu} from './VideoHoverMenu';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", "import {NicoVideoPlayerDialogViewSmallMode} from './NicoVideoPlayerDialogViewSmallMode';", "import {NicoVideoPlayerDialogViewFeedback} from './NicoVideoPlayerDialogViewFeedback';", ""],
    task:'task1063'
  }),
  api({
    name:"NicoVideoPlayerDialogViewFeedback",
    runtime:"src/NicoVideoPlayerDialogViewFeedback.js",
    originalSha256:"53c89ea14fd164469f844c3757d7eed0b01274521f6fa27dabe8a4e10dcf6055",
    preamble:["import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {VideoHoverMenu} from './VideoHoverMenu';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", "import {NicoVideoPlayerDialogViewSmallMode} from './NicoVideoPlayerDialogViewSmallMode';", "import {NicoVideoPlayerDialogViewBookmarks} from './NicoVideoPlayerDialogViewBookmarks';", ""],
    task:'task1063'
  }),
  // Task1060: NicoVideoPlayerDialog の役割ごとのメソッド。
  api({
    name:"NicoVideoPlayerDialogPrefetch",
    runtime:"src/NicoVideoPlayerDialogPrefetch.js",
    originalSha256:"54b46d201e5f7a967cb8c8fc3360d84afb79f5efcc1a9188dc7dff96498f076f",
    preamble:["import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", "import {DiagnosticConsole} from '../packages/zenza/src/diagnostics/DiagnosticConsole';", ""],
    task:'task1060'
  }),
  // Task1060: NicoVideoPlayerDialog の役割ごとのメソッド。
  api({
    name:"NicoVideoPlayerDialogPlaylistSources",
    runtime:"src/NicoVideoPlayerDialogPlaylistSources.js",
    originalSha256:"668820ddf3175dfe3b26291cbe82bbe2b3bc918feb2a11c4e27c68211d13155e",
    preamble:["import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", "import {CrossDomainGate} from '../packages/lib/src/infra/CrossDomainGate';", "import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';", ""],
    task:'task1060'
  }),
  // Task1060: NicoVideoPlayerDialog の役割ごとのメソッド。
  api({
    name:"NicoVideoPlayerDialogComments",
    runtime:"src/NicoVideoPlayerDialogComments.js",
    // Task1159: NGのプリセット（packages/ng-rules のモジュール）
    beginLines:['//@require RequestDiagnostics', '//@require NgPresets', '//@require NgPanel'],
    originalSha256:"bc875c9a51a5e04646ca12c9e2f42c351a42c946c96c5c69c726f8d46acd3b15",
    preamble:["import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';", "import {NgPresets, NgPresetController, NgMenu} from '../packages/ng-rules/src/generated/NgPresets';", "import {NgPanelModel, NgPanel} from '../packages/ng-rules/src/generated/NgPanel';", "import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", ""],
    task:'task1060'
  }),
  // Task1060: NicoVideoPlayerDialog の役割ごとのメソッド。
  api({
    name:"NicoVideoPlayerDialogResume",
    runtime:"src/NicoVideoPlayerDialogResume.js",
    originalSha256:"2cff4a72db03dc88589287e7a9a88e7d3f326ac8d136c5e391fd2a994058ff9f",
    preamble:["import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", ""],
    task:'task1060'
  }),
  // Task1060: NicoVideoPlayerDialog の役割ごとのメソッド。
  api({
    name:"NicoVideoPlayerDialogUserActions",
    runtime:"src/NicoVideoPlayerDialogUserActions.js",
    originalSha256:"8433f92aa71b29d964e85cbf60e0b92b483cd2f5cd3d56f80bf69b1deaaa737a",
    preamble:["import {RecordsSync} from '../packages/zenza/src/records/RecordsSync';", "import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", ""],
    task:'task1060'
  }),
  // Task1060: NicoVideoPlayerDialog の役割ごとのメソッド。
  api({
    name:"NicoVideoPlayerDialogNotifications",
    runtime:"src/NicoVideoPlayerDialogNotifications.js",
    originalSha256:"21acbc8caba9cb985f9bc6ad2c8ed069ba452a43f0502b07ceef5be91cb39376",
    preamble:["import {RecordsBackup} from '../packages/zenza/src/records/RecordsBackup';","import {LikesOlderPanel} from '../packages/zenza/src/records/LikesOlderPanel';", "import {RecordsSync} from '../packages/zenza/src/records/RecordsSync';", "import {RecordsPanel} from '../packages/zenza/src/records/RecordsPanel';", "import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", ""],
    task:'task1060'
  }),
  // Task1060: NicoVideoPlayerDialog の役割ごとのメソッド。
  api({
    name:"NicoVideoPlayerDialogNicoadEnd",
    runtime:"src/NicoVideoPlayerDialogNicoadEnd.js",
    originalSha256:"9d3feb10b687ef31b98abd5db608e7548793fa2a063a8882546f1b68f384ac46",
    preamble:["import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", "import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';", ""],
    task:'task1060'
  }),
  // Task1060: NicoVideoPlayerDialog の役割ごとのメソッド。
  api({
    name:"NicoVideoPlayerDialogCommands",
    runtime:"src/NicoVideoPlayerDialogCommands.js",
    originalSha256:"221f3aa8b797085cf537778f70217068ca45bd2412fe6e61fcdc2f526d34ddd5",
    preamble:["import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {NicoVideoPlayerDialog} from './NicoVideoPlayerDialog';", ""],
    task:'task1060'
  }),
  api({
    name:"NicoVideoPlayerDialog",
    runtime:"src/NicoVideoPlayerDialog.js",
    originalSha256:"f8aee1bd20743c27ff2e5142bf08836ec1685afeb86ec8cdbd74995b08adeb89",
    preamble:["import {RecordsSync} from '../packages/zenza/src/records/RecordsSync';", "import {RecordsPanel} from '../packages/zenza/src/records/RecordsPanel';", "import {PlaybackStartupTrace} from './PlaybackStartupTrace';", "import * as $ from 'jquery';", "import * as _ from 'lodash';", "import {global} from './ZenzaContext';", "import {CONSTANT} from './constant';", "import {PlaybackPosition, VideoInfoLoader, NVWatchCaller, CommonsTreeLoader} from '../packages/lib/src/nico/loader';", "import {Fullscreen, ShortcutKeyEmitter, util} from './util';", "import {SHORTCUT_ACTIONS} from '../packages/zenza/src/ShortcutActions';", "import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';", "import {UiVisibilityRegistry} from './UiVisibilityRegistry';", "import {NotificationJournal} from './NotificationJournal';", "import {NotificationHistoryPanel} from './NotificationHistoryPanel';", "import {RelatedMenuOrder} from './RelatedMenuOrder';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {NicoVideoPlayer} from './NicoVideoPlayer';", "import {VideoFilter, VideoInfoModel} from './VideoInfo';", "import {CommentInputPanel} from './CommentInputPanel';", "import {CommentPanel} from './CommentPanel';", "import {VideoControlBar} from './VideoControlBar';", "import {SceneSearchPlayerBinding} from '../packages/zenza/src/sceneSearch/SceneSearchPlayerBinding';", "import {AutoResumeClearCoordinator} from '../packages/zenza/src/resume/AutoResumeClearCoordinator';", "import {IndexedDbManualBookmarkBackend, ManualBookmarkRepository} from '../packages/zenza/src/resume/ManualBookmarkStore';", "import {ManualBookmarkSession} from '../packages/zenza/src/resume/ManualBookmarkSession';", "import {ManualBookmarkDock} from '../packages/zenza/src/resume/ManualBookmarkDock';", "import {SavedVideoThumbnail} from '../packages/zenza/src/resume/SavedVideoThumbnail';", "import {VideoInfoPanel} from './VideoInfoPanel';", "import {PlayList, PlayListSession} from '../packages/zenza/src/Playlist/PlayList';", "import {Emitter} from './baselib';", "import {ThreadLoader} from '../packages/lib/src/nico/ThreadLoader';", "import {sleep} from '../packages/lib/src/infra/sleep';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {PlayerState} from './State';", "import {ClassList} from '../packages/lib/src/dom/ClassListWrapper';", "import {objUtil} from '../packages/lib/src/infra/objUtil';", "import {MylistApiLoader} from '../packages/lib/src/nico/MylistApiLoader';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {css, cssUtil} from '../packages/lib/src/css/css';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "import {MediaSessionApi} from '../packages/lib/src/infra/MediaSessionApi';", "import {LikeApi} from '../packages/lib/src/nico/LikeApi.js';", "import {AudioAdjuster} from '../packages/zenza/src/audio/AudioAdjuster';", "import {ScreenFilter, ScreenFilterPanel} from '../packages/zenza/src/videoPlayer/ScreenFilter';", "import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';", "import {VideoHoverMenu} from './VideoHoverMenu';", "import {NicoVideoPlayerDialogView} from './NicoVideoPlayerDialogView';", "import {VariablesMapper} from './VariablesMapper';", "import {NicoVideoPlayerDialogPrefetch} from './NicoVideoPlayerDialogPrefetch';", "import {NicoVideoPlayerDialogPlaylistSources} from './NicoVideoPlayerDialogPlaylistSources';", "import {NicoVideoPlayerDialogComments} from './NicoVideoPlayerDialogComments';", "import {NicoVideoPlayerDialogResume} from './NicoVideoPlayerDialogResume';", "import {NicoVideoPlayerDialogUserActions} from './NicoVideoPlayerDialogUserActions';", "import {NicoVideoPlayerDialogNotifications} from './NicoVideoPlayerDialogNotifications';", "import {NicoVideoPlayerDialogNicoadEnd} from './NicoVideoPlayerDialogNicoadEnd';", "import {NicoVideoPlayerDialogCommands} from './NicoVideoPlayerDialogCommands';", ""],
    beginLines:["//@require PlaybackStartupTrace", "//@require ZenzaCommentHistoryCore", "//@require MediaSessionApi", "//@require LikeApi", "//@require AudioAdjuster", "//@require SHORTCUT_ACTIONS", "//@require RelatedMenuActions", "//@require UiVisibilityRegistry", "//@require RelatedMenuOrder", "//@require OfficialPlayerRoute", "//@require SceneSearchPlayerBinding", "//@require AutoResumeClearCoordinator", "//@require ManualBookmarkRepository", "//@require ManualBookmarkSession", "//@require ManualBookmarkDock", "//@require SavedVideoThumbnail", "//@require NotificationHistoryPanel", "//@require RecordsSync", "//@require RecordsPanel", "//@require VideoHoverMenu", "//@require NicoVideoPlayerDialogView", "//@require VariablesMapper", "//@require NicoVideoPlayerDialogPrefetch", "//@require NicoVideoPlayerDialogPlaylistSources", "//@require NicoVideoPlayerDialogComments", "//@require NicoVideoPlayerDialogResume", "//@require NicoVideoPlayerDialogUserActions", "//@require NicoVideoPlayerDialogNotifications", "//@require NicoVideoPlayerDialogNicoadEnd", "//@require NicoVideoPlayerDialogCommands"],
    shape:'declarations',
    topLevel:["class PlayerConfig {", "}", "class VideoWatchOptions {", "}", "class NicoVideoPlayerDialog extends Emitter {", "}", "for (const role of [NicoVideoPlayerDialogPrefetch, NicoVideoPlayerDialogPlaylistSources, NicoVideoPlayerDialogComments, NicoVideoPlayerDialogResume, NicoVideoPlayerDialogUserActions, NicoVideoPlayerDialogNotifications, NicoVideoPlayerDialogNicoadEnd, NicoVideoPlayerDialogCommands]) {", "}"],
    exportNames:["PlayerConfig", "VideoWatchOptions", "PlayerState", "NicoVideoPlayerDialog"],
    task:'task964'
  }),
  // Task965: shortcut actions, elements, dispatcher, initializer, state and comment player (legacy strictness) (dev build).
  api({
    name:"ShortcutActions",
    runtime:"packages/zenza/src/ShortcutActions.js",
    originalSha256:"c313e0b1cb7869d0fe7e4023d2afc3ad38688ac95d009d407ed1b1d7ea6d54a1",
    preamble:["// Task 059: ショートカットキー設定の中核モジュール。","//","// 「どんなショートカットキーが存在するか」「既定のキーは何か」「押されたら","// 何をするか」を、この1ファイルの配列 SHORTCUT_ACTIONS に集約する。","//","// 【今後、新しい機能・設定を追加するタスクへの恒久的なお願い】","// 新しい設定項目やトグル機能を追加した場合は、原則として必ずこの配列に","// 対応するショートカットキーのエントリも1つ追加すること（既定キーは","// 0 = 未設定のままでよい。ユーザーが設定パネルで自由に割り当てられる","// ようにする、という意味の追加でよい）。追加を忘れないよう、この配列の","// 直前と直後にもコメントで注意書きを置いてある。","//","// 【設計方針】","// - id: 'KEY_' + id という名前でConfig.jsのプロパティに保存される","//   （例: id='TOGGLE_PLAY' なら Config.props.KEY_TOGGLE_PLAY）。","//   これは既存(レガシー)のショートカットキーと完全に同じ命名規則・","//   同じ整数エンコード方式（keyCode + 修飾キーのビットフラグ合算）を","//   踏襲しており、後方互換性を壊さない。","// - legacy: true の項目は、ShortcutKeyEmitter.js の既存のswitch文と","//   NicoVideoPlayerDialog.js の既存のTABLEで「個別に」処理されている","//   既存ショートカット。挙動は一切変更していない（既定キーの値も","//   src/Config.jsの記述と完全に一致させてある）。","// - legacy: false（省略可）の項目は、この配列に登録するだけで","//   自動的に有効になる「汎用ショートカット」。command プロパティに","//   NicoVideoPlayerDialog.execCommand() へそのまま渡すコマンド文字列を","//   指定する。実行対象のコマンドは、既存の execCommand の switch文、","//   または RootDispatcher.js の 'toggle-<設定名>' / 'update-<設定名>'","//   汎用ハンドラで既に処理できるものを選ぶこと（真新しいコマンド文字列を","//   使う場合は、NicoVideoPlayerDialog.js か RootDispatcher.js 側に","//   対応するcaseを1行追加する必要がある。詳細は","//   claude/design-pack/67_TASK_059_SHORTCUT_KEY_SETTINGS.md 参照）。","// - defaultKey: 0 は「既定では未割り当て」を意味する。新しく追加する","//   ショートカットは、既存のキー配置と衝突しないよう、基本的に","//   defaultKey: 0（未設定）から始め、ユーザー自身が上級者向け設定パネルで","//   好きなキーを割り当てる運用にしている（B系のバグ修正と違い、勝手に","//   新しいデフォルトキーバインドを増やすとユーザーの既存の操作感覚と","//   衝突する恐れがあるため）。"],
    shape:'declarations',
    topLevel:["const KEY_MOD = {","};","const encodeKeyCombo = (e) => {","};","const KEY_NAME_TABLE = {","};","for (let i = 96; i <= 105; i++) {","}","const formatKeyCombo = (code) => {","};","const SHORTCUT_ACTIONS = [","];","const buildDefaultKeyConfig = (existingDefaults = {}) => {","};","const groupShortcutActionsByCategory = () => {","};"],
    exportNames:["SHORTCUT_ACTIONS","KEY_MOD","encodeKeyCombo","formatKeyCombo","buildDefaultKeyConfig","groupShortcutActionsByCategory"],
    task:'task965'
  }),
  api({
    name:"PipPageThumbnail",
    runtime:"packages/zenza/src/videoPlayer/PipPageThumbnail.js",
    originalSha256:"83b9266307b490bf955f0e028c3734f9230a98c5ac0e643a806dfa22f28eb94d",
    preamble:["// Task638: Native/video-with-comments PiP keeps playing the video in the floating","// window; only the *original ZenzaWatch page player* shows its thumbnail.","// A plain <img> intentionally avoids canvas readback and cross-origin CORS limits.","import {ThumbnailSourcePolicy} from '../../../lib/src/nico/ThumbnailSourcePolicy';"],
    beginLines:["//@require ThumbnailSourcePolicy"],
    shape:'declarations',
    topLevel:["const PipPageThumbnail = (() => {","})();"],
    exportNames:["PipPageThumbnail"],
    task:'task965'
  }),
  api({
    name:"BaseCommandElement",
    runtime:"packages/components/src/element/BaseCommandElement.js",
    originalSha256:"bdf493f291f04a3a788e10ac23fa2e49ffe7933eef247ca43b88e8639aabb853",
    preamble:["// import {html, render} from 'lit/html.js';","// import * as lit from 'https://esm.run/lit';","import * as lit from '../../../../node_modules/lit/html.js';","// import * as lit from 'https://esm.run/lit';","// const {html, render} = lit;","const dll = {lit};","import {util} from '../../../../src/util.js';"],
    shape:'declarations',
    topLevel:["class BaseCommandElement extends HTMLElement {","}"],
    exportNames:["BaseCommandElement"],
    task:'task965'
  }),
  api({
    name:"SettingPanelElement",
    runtime:"packages/components/src/element/SettingPanelElement.js",
    originalSha256:"bde61a3ce9e1f4094889e8286fc2867cefa052990122244017d0a0731416bfc2",
    preamble:["","import { DialogElement } from './DialogElement.js';","import { domEvent } from '../../../lib/src/dom/domEvent';","// import {textUtil} from '../../../lib/src/text/textUtil';","// import {cssUtil} from '../../../lib/src/css/css';","const dll = {};"],
    shape:'declarations',
    topLevel:["const { SettingPanelElement } = (() => {","})();"],
    exportNames:["SettingPanelElement"],
    task:'task965'
  }),
  api({
    name:"VideoItemElement",
    runtime:"packages/components/src/element/VideoItemElement.js",
    originalSha256:"6053a3bfe21ddabf9f46c03a036ac6af93150ca1d1ccd15c684f604127480333",
    preamble:["import { BaseCommandElement } from './BaseCommandElement.js';","import {textUtil} from '../../../lib/src/text/textUtil';","// import {util} from '../util/util.js';","// console.info('BaseCommandElement', BaseCommandElement);","const dll = {};"],
    shape:'declarations',
    topLevel:["const { VideoItemElement, VideoItemProps } = (() => {","})();"],
    exportNames:["VideoItemElement","VideoItemProps"],
    task:'task965'
  }),
  api({
    name:"RootDispatcher",
    runtime:"src/RootDispatcher.js",
    originalSha256:"c87ba817c6a4963a653d5ed26eebb958313b7916899c59b937f4c3bb2a2a63c8",
    preamble:["import {PRODUCT} from './ZenzaContext';","import {ZenzaWatch} from './ZenzaContext';","import {PopupMessage} from './util';","import {PlayerConfig} from './NicoVideoPlayerDialog';","import {Clipboard} from '../packages/lib/src/dom/Clipboard';","import {VideoSharePanel} from './VideoSharePanel';","import {ShortcutKeyEmitter} from '../packages/zenza/src/ShortcutKeyEmitter';","import {VideoHoverMenu} from './VideoHoverMenu';","import {CommentPictureInPicture} from '../packages/zenza/src/commentLayer/CommentPictureInPicture';","import {PipPageThumbnail} from '../packages/zenza/src/videoPlayer/PipPageThumbnail';","import {ScreenFilter} from '../packages/zenza/src/videoPlayer/ScreenFilter';","import {RelatedMenuOrder} from './RelatedMenuOrder';","import {RelatedMenuActions} from '../packages/zenza/src/menu/RelatedMenuActions';"],
    beginLines:["//@require CommentPictureInPicture","//@require PipPageThumbnail","//@require RelatedMenuOrder","//@require RelatedMenuActions","//@require ShortcutKeyEmitter","//@require VideoHoverMenu","//@require VideoSharePanel"],
    shape:'declarations',
    topLevel:["const RootDispatcher = (() => {","})();"],
    exportNames:["RootDispatcher"],
    task:'task965'
  }),
  api({
    name:"initializer",
    runtime:"src/initializer.js",
    originalSha256:"286e0b76e918bd2e2380301cd0688b4228e2a0bc6a4e00f2c5671deba709e353",
    preamble:["import {SharedNgList} from '../packages/zenza/src/sharedNg/SharedNgList';", "import {RecordsSync} from '../packages/zenza/src/records/RecordsSync';", "import {HlsRuntime} from '../packages/zenza/src/hls/HlsRuntime';", "import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';", "import {NotificationJournal} from './NotificationJournal';", "import {ZenzaWatch, global} from './ZenzaContext';", "import {", "  Config,", "  PlayerSession,", "  util,", "  WatchPageHistory", "} from './util';", "import {PlaylistSession} from '../packages/zenza/src/Playlist/PlayListSession';", "import {NicoComment} from './CommentPlayer';", "import {NicoVideoPlayerDialog, PlayerConfig, PlayerState} from './NicoVideoPlayerDialog';", "import {initializeGinzaSlayer} from './GinzaSlayer';", "import {OfficialPlayerRoute} from '../packages/zenza/src/menu/OfficialPlayerRoute';", "import {CONSTANT} from './constant';", "import {CustomElements} from '../packages/zenza/src/parts/CustomElements';", "import {RootDispatcher} from './RootDispatcher';", "import {BroadcastEmitter} from '../packages/lib/src/message/messageUtil';", "import {HoverMenu} from '../packages/zenza/src/menu/HoverMenu';", "import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';", "import {replaceRedirectLinks} from '../packages/zenza/src/init/replaceRedirectLinks';", "import {cssUtil} from '../packages/lib/src/css/css';", "import {ThumbInfoLoader} from '../packages/lib/src/nico/ThumbInfoLoader';", "import {StoryboardWorker} from '../packages/zenza/src/storyboard/StoryboardWorker';", "import {VideoSessionWorker} from '../packages/lib/src/nico/VideoSessionWorker';", "import {StoryboardCacheDb} from '../packages/lib/src/nico/StoryboardCacheDb';", "import {CommentLayoutWorker} from '../packages/zenza/src/commentLayer/CommentLayoutWorker';", "import {WatchInfoCacheDb} from '../packages/lib/src/nico/WatchInfoCacheDb';", "import {domEvent} from '../packages/lib/src/dom/domEvent';", "import {uq} from '../packages/lib/src/uQuery';", "// import {domUtil} from '../packages/lib/src/dom/domUtil';", "import {textUtil} from '../packages/lib/src/text/textUtil';", "const START_PAGE_QUERY = 'hoge=fuga';", "import {Emitter} from '../packages/lib/src/Emitter';", "import {dimport} from '../packages/lib/src/infra/dimport';", ""],
    shape:'declarations',
    topLevel:["const { initialize } = (() => {","})();"],
    exportNames:["initialize"],
    task:'task965'
    ,beginLines:["//@require HlsRuntime",'//@require RequestDiagnostics','//@require NotificationJournal','//@require SharedNgList']
  }),
  api({
    name:"State",
    runtime:"src/State.js",
    originalSha256:"31b9ea39072514c933c9137b1badb692583bfb644277f60f1129a585da8dbb62",
    preamble:["import {Emitter} from './baselib';","import {global} from './ZenzaContext';","import {CONSTANT} from './constant';","import {bounce} from '../packages/lib/src/infra/bounce';","import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';"],
    shape:'declarations',
    topLevel:["class BaseState extends Emitter {","}","class PlayerState extends BaseState {","}","class VideoControlState extends BaseState {","}"],
    exportNames:["BaseState","PlayerState","VideoControlState"],
    task:'task965'
  }),
  api({
    name:"CommentPlayer",
    runtime:"src/CommentPlayer.js",
    originalSha256:"49bc7bfa40997386454d557fd6d2ff151273c720bc655077c97a4621b15ea334",
    preamble:["import {startup} from './ZenzaContext';","import * as _ from 'lodash';","import {global} from './ZenzaContext';","import {Config, PopupMessage, VideoCaptureUtil} from './util';","import {NicoScripter} from '../packages/zenza/src/commentLayer/NicoScripter';","import {SlotLayoutWorker} from '../packages/zenza/src/commentLayer/SlotLayoutWorker';","import {Emitter} from './baselib';","import {bounce} from '../packages/lib/src/infra/bounce';","import {sleep} from '../packages/lib/src/infra/sleep';","import {ZenzaCommentHistoryCore} from '../packages/comment-history/src/generated/ZenzaCommentHistoryCore.generated.js';","","import {CommentLayer} from '../packages/zenza/src/commentLayer/CommentLayer';","import {NicoChatFilter} from '../packages/zenza/src/commentLayer/NicoChatFilter';","import {NicoTextParser} from '../packages/zenza/src/commentLayer/NicoTextParser';","import {NicoChat} from '../packages/zenza/src/commentLayer/NicoChat';","import {NicoChatViewModel} from '../packages/zenza/src/commentLayer/NicoChatViewModel';","import {OffscreenLayer} from '../packages/zenza/src/commentLayer/OffscreenLayer';","import {NicoChatCss3View} from '../packages/zenza/src/commentLayer/NicoChatCss3View';","import {NicoChatGroup} from '../packages/zenza/src/commentLayer/NicoChatGroup';","import {NicoChatGroupViewModel} from '../packages/zenza/src/commentLayer/NicoChatGroupViewModel';","import {NicoComment} from '../packages/zenza/src/commentLayer/NicoComment';","import {NicoCommentViewModel} from '../packages/zenza/src/commentLayer/NicoCommentViewModel';","import {NicoCommentCss3PlayerView} from '../packages/zenza/src/commentLayer/NicoCommentCss3PlayerView';"],
    beginLines:["//@require ZenzaCommentHistoryCore","//@require NicoTextParser","//@require CommentLayer"],
    shape:'declarations',
    topLevel:["class NicoCommentPlayer extends Emitter {","}","startup.add('CommentPlayer:config-1', () => {","});","const updateSpeedRate = () => {","};","startup.add('CommentPlayer:config-2', () => {","});","startup.add('CommentPlayer:config-3', () => {","});"],
    exportNames:["NicoCommentPlayer","NicoComment","NicoCommentViewModel","NicoChatGroup","NicoChatGroupViewModel","NicoChat","NicoChatViewModel","NicoCommentCss3PlayerView","NicoChatFilter"],
    task:'task965'
  }),
  // Task966: userscript entry scripts (legacy strictness) (dev build).
  api({
    name:"UQueryEntry",
    runtime:"src/_uquery.js",
    originalSha256:"c6e63907071136d1fe7be4172ceb687d4c07d006592f32aab02d36f64280a8b8",
    shape:'entry',
    topLevel:["AntiPrototypeJs().then(() => {","});"],
    directives:["//@require ../packages/lib/src/infra/AntiPrototype-js.js","//@version","//@environment","//@require ../packages/lib/src/Emitter.js","//@require bounce","//@require ../packages/lib/src/uQuery.js"],
    task:'task966'
  }),
  api({
    name:"CapTubeEntry",
    runtime:"src/_captube.js",
    originalSha256:"01a667c226c12692a98a631240f36b39429dcc2eea4e70ebbf3f842f26baf9fc",
    shape:'entry',
    topLevel:["(() => {","})();"],
    directives:["//@require EmitterInitFunc","//@require throttle","//@require cssUtil","//@require workerUtil"],
    task:'task966'
  }),
  api({
    name:"MaskedWatchEntry",
    runtime:"src/_shape.js",
    originalSha256:"640567980a330e34de593c3017fa1d5a536b391fa89f1d6ddab73fb020eddc43",
    shape:'entry',
    topLevel:["(() => {","})();"],
    directives:["//@version","//@environment","//@require throttle","//@require css"],
    task:'task966'
  }),
  api({
    name:"HeatSyncEntry",
    runtime:"src/_heatsync.js",
    originalSha256:"4bf9a6a2e1753d48f477d3a68548b7eacfec3876d1e367c95190dc2a38f7304d",
    shape:'entry',
    topLevel:["(() => {","})();"],
    directives:["//@require Emitter","//@require ZenzaDetector"],
    task:'task966'
  }),
  api({
    name:"GamePadEntry",
    runtime:"src/_gamepad.js",
    originalSha256:"77b1cf07ea3e4c8d4d8437808c98d59533f178530a32c12a45794bb0b3c67650",
    shape:'entry',
    topLevel:["(async (window) => {","})(globalThis ? globalThis.window : window);"],
    directives:["//@require ZenzaDetector"],
    task:'task966'
  }),
  api({
    name:"HlsEntry",
    runtime:"src/_hls.js",
    originalSha256:"37fe249f2bff92fb77990d2e5940e30f5a46a5212473ade3b420a349a948a722",
    shape:'entry',
    topLevel:["(() => {","})();"],
    directives:[],
    task:'task966'
  }),
  // Task966: dialog element (legacy strictness) (dev build).
  api({
    name:"DialogElement",
    runtime:"packages/components/src/element/DialogElement.js",
    originalSha256:"6f5bd9070adf70e08d21e25d271c25ede9b2f5a0d110ae0eaf6015c84505b178",
    preamble:["import { BaseCommandElement } from './BaseCommandElement.js';","import {textUtil} from '../../../lib/src/text/textUtil';","import {cssUtil} from '../../../lib/src/css/css';","const dll = {};"],
    shape:'declarations',
    topLevel:["const { DialogElement, DialogProps } = (() => {","})();"],
    exportNames:["DialogElement","DialogProps"],
    task:'task966'
  }),
  // Task1177: clip and share modules, playback traces (dev build).
  api({
    name:"ShareClipPreferences",
    runtime:"src/ShareClipPreferences.js",
    originalSha256:"02e43e09a6fad16d656acd76f885dcd5357665493e674ffee3e3772cfb6501a8",
    preamble:[],
    shape:'declarations',
    topLevel:["class ShareClipPreferences {","}"],
    exportNames:["ShareClipPreferences"],
    task:'task1177'
  }),
  api({
    name:"ShareClipQueue",
    runtime:"src/ShareClipQueue.js",
    originalSha256:"2474117a68e0e07c90c94720046a77e9baa937e9877a4dd478c521d284ed6620",
    preamble:[],
    shape:'declarations',
    topLevel:["const ShareClipQueue = (() => {","})();"],
    exportNames:["ShareClipQueue"],
    task:'task1177'
  }),
  api({
    name:"SharePlaybackFile",
    runtime:"src/SharePlaybackFile.js",
    originalSha256:"3adc385cecdddb46177b0327e69138c5cced408ea9416f4081f84f23b82a3f30",
    preamble:[],
    shape:'declarations',
    topLevel:["const SharePlaybackFile = (() => {","})();"],
    exportNames:["SharePlaybackFile"],
    task:'task1177'
  }),
  api({
    name:"ShareHlsPreview",
    runtime:"src/ShareHlsPreview.js",
    originalSha256:"b6cc951e43d1ca0ddf2e07252bd2599e5b7e7a532af20ce37b8ca5f403b4d3f7",
    preamble:["import {HlsLibrary} from '../packages/zenza/src/hls/HlsLibrary';","import {ShareHlsClipSource} from './ShareHlsClipSource';"],
    beginLines:["//@require HlsLibrary","//@require ShareHlsClipSource"],
    shape:'declarations',
    topLevel:["const ShareHlsPreview = {","};"],
    exportNames:["ShareHlsPreview"],
    task:'task1177'
  }),
  api({
    name:"ShareClipRenderer",
    runtime:"src/ShareClipRenderer.js",
    originalSha256:"b4ae6ebf40aeadaf66f4b1f271813ae1b028f6a5cfda02d368f1fc7486495bde",
    preamble:["import {CommentDisplayBudget} from '../packages/zenza/src/commentLayer/CommentDisplayBudget';","import {NicoChat} from '../packages/zenza/src/commentLayer/NicoChat';","import {NicoChatViewModel} from '../packages/zenza/src/commentLayer/NicoChatViewModel';","import {CommentPictureInPicture} from '../packages/zenza/src/commentLayer/CommentPictureInPicture';","import {ScreenFilter} from '../packages/zenza/src/videoPlayer/ScreenFilter';"],
    beginLines:["//@require CommentPictureInPicture","//@require ScreenFilter","//@require CommentDisplayBudget","//@require NicoChat","//@require NicoChatViewModel"],
    shape:'declarations',
    topLevel:["const ShareClipRenderer = {","};"],
    exportNames:["ShareClipRenderer"],
    task:'task1177'
  }),
  api({
    name:"ShareHlsClipSource",
    runtime:"src/ShareHlsClipSource.js",
    originalSha256:"0c2741db4769f2b26ce5887758838f95efe5851725c4ff63fb6a14702806576d",
    preamble:["import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';"],
    beginLines:["//@require RequestDiagnostics"],
    shape:'declarations',
    topLevel:["const ShareHlsClipSource = (() => {","})();"],
    exportNames:["ShareHlsClipSource"],
    task:'task1177'
  }),
  api({
    name:"ShareClipClipboard",
    runtime:"src/ShareClipClipboard.js",
    originalSha256:"d86350f6b9bb60638d69b75df4da876e2fbe906d72dcf8cc7462f45fdd607970",
    preamble:[],
    shape:'declarations',
    topLevel:["const ShareClipClipboard = (() => {","})();"],
    exportNames:["ShareClipClipboard"],
    task:'task1177'
  }),
  api({
    name:"ShareFastClip",
    runtime:"src/ShareFastClip.js",
    originalSha256:"126ff3895150c1e810449776f9c0278fae2f22ca2c2b5637e25512d3e0261ef9",
    preamble:["import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';","import {ShareHlsClipSource} from './ShareHlsClipSource';","import {ShareClipPreferences} from './ShareClipPreferences';"],
    beginLines:["//@require RequestDiagnostics","//@require ShareHlsClipSource","//@require ShareClipPreferences"],
    shape:'declarations',
    topLevel:["const ShareFastClip = (() => {","})();"],
    exportNames:["ShareFastClip"],
    task:'task1177'
  }),
  api({
    name:"ShareClipJobs",
    runtime:"src/ShareClipJobs.js",
    originalSha256:"69dd1600d8879f2fb997efd416becfabc691f76ad128ff2593be7c4560a92d74",
    preamble:["import {ShareClipQueue} from './ShareClipQueue';","import {ShareFastClip} from './ShareFastClip';"],
    beginLines:["//@require ShareFastClip","//@require ShareClipQueue"],
    shape:'declarations',
    topLevel:["const ShareClipJobs = (() => {","})();"],
    exportNames:["ShareClipJobs"],
    task:'task1177'
  }),
  api({
    name:"ShareClipTimeline",
    runtime:"src/ShareClipTimeline.js",
    originalSha256:"1479767967244f8914683b2995d73bbe7bda4e765ece1adf9fe187989946484c",
    preamble:["import {ShareHlsPreview} from './ShareHlsPreview';","import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';"],
    beginLines:["//@require ShareHlsPreview","//@require RequestDiagnostics"],
    shape:'declarations',
    topLevel:["const ShareClipTimeline = (() => {","})();"],
    exportNames:["ShareClipTimeline"],
    task:'task1177'
  }),
  api({
    name:"ShareOfficialClip",
    runtime:"src/ShareOfficialClip.js",
    originalSha256:"068bca62ffdd9ce1e2a1d03d176347bca0a35744dc9fdafd56765f7c653d67c2",
    preamble:["import {ShareClipQueue} from './ShareClipQueue';","import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';"],
    beginLines:["//@require RequestDiagnostics","//@require ShareClipQueue"],
    shape:'declarations',
    topLevel:["const ShareOfficialClip = (() => {","<p>${sharedEditor ? 'ニコニコが元動画の3〜30秒を切り出し、連携したXに直接投稿します。' : 'ニコニコが元動画の指定区間（3〜30秒）を切り出します。コメントと音声はプレビューで確認し、ここから連携済みのXに投稿できます。'}</p>","<p name=\"account\"></p>","<div class=\"shareRow\">","</div>","<div name=\"editor\" hidden>","<p name=\"license\" hidden></p>","<button type=\"button\" name=\"create\" disabled>プレビューを作成</button>","<div name=\"composer\" hidden>","<video aria-label=\"作成したビデオクリップ\" controls playsinline preload=\"metadata\" hidden></video>","<label>投稿本文<textarea name=\"clipText\" rows=\"3\"></textarea></label>","<div class=\"shareRow\"><button type=\"button\" name=\"post\" disabled>この内容でXに投稿する</button>","<button type=\"button\" name=\"check\" hidden>状態を再確認</button>","<button type=\"button\" name=\"again\" hidden>別のクリップを作成</button>","<button type=\"button\" name=\"discard\" hidden>クリップを削除して選び直す</button></div></div>","</div>","<p role=\"status\" class=\"shareStatus\"></p>","<details name=\"otherReceipts\" hidden><summary>ほかの区間の未確認の投稿</summary><div name=\"receiptActions\"></div></details>","<p name=\"receiptResult\" role=\"status\" hidden></p>","<div class=\"shareRow\"><button name=\"useLocal\" type=\"button\" hidden>この範囲を端末で作成</button>","<a class=\"shareAction\" target=\"_blank\" rel=\"noopener noreferrer\">ニコニコの視聴ページで開く</a></div>`;","})();"],
    exportNames:["ShareOfficialClip"],
    task:'task1177'
  }),
  api({
    name:"ShareLocalClip",
    runtime:"src/ShareLocalClip.js",
    originalSha256:"1e58b1d6d37a6f85fada7c93915c1ef09401e8301031b6015b59d4c541ee85a0",
    preamble:["import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';","import {ShareClipClipboard} from './ShareClipClipboard';","import {ShareClipPreferences} from './ShareClipPreferences';","import {ShareClipTimeline} from './ShareClipTimeline';","import {ShareClipQueue} from './ShareClipQueue';","import {ShareClipJobs} from './ShareClipJobs';","import {ShareFastClip} from './ShareFastClip';"],
    beginLines:["//@require RequestDiagnostics","//@require ShareClipClipboard","//@require ShareClipPreferences","//@require ShareClipTimeline","//@require ShareFastClip","//@require ShareClipQueue","//@require ShareClipJobs"],
    shape:'declarations',
    topLevel:["const ShareLocalClip = {","};"],
    exportNames:["ShareLocalClip"],
    task:'task1177'
  }),
  api({
    name:"VideoSharePanel",
    runtime:"src/VideoSharePanel.js",
    originalSha256:"2cee1c2b72e14af3fe1a681612a8a395c9afa1d663e5e52719ad47e01ec910a4",
    preamble:["import {PopupMessage} from '../packages/lib/src/ui/PopupMessage';","import {ShareOfficialClip} from './ShareOfficialClip';","import {textUtil} from '../packages/lib/src/text/textUtil';","import {ShareClipRenderer} from './ShareClipRenderer';","import {ShareClipQueue} from './ShareClipQueue';","import {ShareClipClipboard} from './ShareClipClipboard';","import {ShareClipPreferences} from './ShareClipPreferences';","import {ShareClipJobs} from './ShareClipJobs';","import {ShareLocalClip} from './ShareLocalClip';","import {SharePlaybackFile} from './SharePlaybackFile';","import {HlsLibrary} from '../packages/zenza/src/hls/HlsLibrary';"],
    beginLines:["//@require PopupMessage","//@require HlsLibrary","//@require ShareClipClipboard","//@require ShareClipPreferences","//@require SharePlaybackFile","//@require ShareClipRenderer"],
    shape:'declarations',
    topLevel:["function defaultShareText(info) {","}","function createVideoSharePanel() {",".zenzaShare {color-scheme:dark;box-sizing:border-box;width:min(64rem,calc(100vw - 24px));max-width:none;",".zenzaShare::backdrop {background:#090c1066}",".zenzaShare summary {cursor:pointer}",".zenzaShare * {box-sizing:border-box}",".zenzaShare header,.zenzaShare > section {padding:14px 18px}",".zenzaShare header {display:flex;align-items:center;justify-content:space-between;padding-bottom:4px}",".zenzaShare h2 {font:700 19px/1.5 system-ui;margin:0;color:inherit}",".zenzaShare p {margin:6px 0 10px}",".zenzaShare .shareTitle {color:#c3cdd7;padding:0 18px;overflow-wrap:anywhere}",".zenzaShare .shareRow {display:flex;align-items:center;flex-wrap:wrap;gap:8px}",".zenzaShare button,.zenzaShare a {color:#edf3fb;font:inherit;cursor:pointer}",".zenzaShare button,.zenzaShare .shareAction {display:inline-block;background:#313a46;border:1px solid #526175;border-radius:6px;padding:5px 10px;text-decoration:none;line-height:1.5}",".zenzaShare :is(a,button):hover {background:#414d5c}",".zenzaShare :focus-visible {outline:2px solid #85d2ff;outline-offset:2px}",".zenzaShare input,.zenzaShare textarea,.zenzaShare select {font:inherit;color:#f2f5f8;background:#11161c;border:1px solid #697889;border-radius:4px;padding:5px}",".zenzaShare input[type=number] {width:6em}",".zenzaShare input[type=file],.zenzaShare video {max-width:100%}",".zenzaShare video {display:block;width:100%;max-height:190px}",".zenzaShare textarea,.zenzaShare input[readonly] {display:block;width:100%;margin:4px 0 10px}",".zenzaShare textarea {resize:vertical;min-height:4em}",".zenzaShare :disabled {opacity:.55;cursor:default}",".zenzaShare [hidden] {display:none!important}",".zenzaShare .shareTime {margin-bottom:10px}",".zenzaShare .shareStatus {min-height:1.5em;margin:6px 0 0;color:#afdfff}",".zenzaShare header {gap:12px;padding-block:9px 3px}",".zenzaShare header h2,.zenzaShare header button {flex:none}",".zenzaShare header .shareTitle {min-width:0;margin:0 auto 0 0;padding:0;color:#b9c6d5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",".zenzaShare .clipPages {display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px}",".zenzaShare .clipPages button {font-size:.9em;line-height:1.25;padding:5px 9px;background:transparent;border-color:transparent}",".zenzaShare .clipPages button[aria-pressed=true] {color:#d7edff;background:#344658;border-color:#6683a0}",".zenzaShare .clipWorkspace {display:grid;grid-template-columns:minmax(0,1.7fr) minmax(15rem,1fr);align-items:start;gap:18px}",".zenzaShare [data-editor-pane] {min-width:0}",".zenzaShare .clipWorkspace [data-role=quality] {display:grid;gap:9px}",".zenzaShare [data-role=quality] label {display:flex;align-items:center;justify-content:space-between;gap:8px}",".zenzaShare [data-role=timeline] {min-width:0}",".zenzaShare .zwClipTimeline .zwClipScreen {max-height:clamp(54px,calc(100dvh - 430px),420px)}",".zenzaShare .clipFooter {border-top:1px solid #465365;margin-top:8px;padding-top:8px;display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px}",".zenzaShare .clipFooter .clipActions,.zenzaShare .clipFooter p {margin:0}",".zenzaShare [role=status][data-busy=true]::before {content:\"\";display:inline-block;vertical-align:-.1em;width:.8em;height:.8em;margin-right:.45em;border:2px solid #647382;border-top-color:#b8deff;border-radius:50%;animation:zwShareSpin .85s linear infinite}",".zenzaShare [data-role=clipProgress] {font-size:.85em;font-variant-numeric:tabular-nums;white-space:nowrap}",".zenzaShare [data-role=clipProgress] progress {width:4em;height:.5em;vertical-align:middle;accent-color:#83caff}","@keyframes zwShareSpin {to {transform:rotate(360deg)}}","@media (prefers-reduced-motion:reduce) {.zenzaShare [role=status][data-busy=true]::before {animation:none}}",".zenzaShare [role=status] {overflow-wrap:anywhere}",".zenzaShare [data-role=result] {grid-column:1/-1;display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:6px 18px}",".zenzaShare [data-role=result] video {grid-row:span 2;max-height:clamp(80px,calc(100dvh - 240px),420px)}",".zenzaShare .zenzaLocalClip:not([data-page=range]) [data-role=timeline],.zenzaShare .zenzaLocalClip:not([data-page=result]) [data-role=result] {display:none}",".zenzaShare .clipSourceName {max-width:100%}",".zenzaShare .shareBody {min-width:0}",".zenzaShare .shareBodyLabel {display:flex;align-items:baseline;gap:5px 8px;flex-wrap:wrap;justify-content:space-between}",".zenzaShare [name=shareFormat] {font-size:.9em;padding:2px 4px}",".zenzaShare:has([data-text-composer]:not([hidden])) {width:min(36rem,calc(100vw - 12px))}",".zenzaShare [data-link-option] {font-size:.9em}",".zenzaShare [data-action=tools] {font-size:.9em}",".zenzaShare [data-text-count] {color:#b9c6d5;font-size:.85em}",".zenzaShare [name=shareText] {display:block;margin:2px 0;resize:vertical;min-height:2em;max-height:9em}",".zenzaShare [data-official-editor] p,.zenzaShare [data-selection-note] {margin:3px 0;overflow-wrap:anywhere}",".zenzaShare .clipFooter [data-action=official-submit] {background:#b8deff;color:#11263c;font-weight:700}",".zenzaShare .clipFooter .clipActions [data-action=create] {background:#313a46;color:#edf3fb;border-color:#65788c;font-weight:500}",".zenzaShare #zenzaShareGuide {flex:0 0 100%;font-size:.9em;color:#d4e4f3}",".zenzaShare [data-page=result] #zenzaShareGuide {display:none}",".zenzaShare #zenzaShareOfficial {margin-top:4px;font-size:.9em}",".zenzaShare:has([data-page=result]) #zenzaShareOfficial {display:none}",".zenzaShare #zenzaShareOfficial summary {width:fit-content;overflow-wrap:anywhere;color:#c9d7e5}",".zenzaShare [data-official-editor] > :is([name=account],[role=status]) {display:none}",".zenzaShare [data-official-editor] > p:first-child {display:none}",".zenzaShare [data-action=x][aria-disabled=true] {opacity:.55;cursor:default}",".zenzaShare [data-share-tools] {margin-top:5px;border-top:1px solid #465365;padding-top:4px}",".zenzaShare [data-share-tools] summary {width:fit-content;color:#c7d5e4}",".zenzaShare .shareToolsGrid {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 16px;align-items:start;padding:5px 0}",".zenzaShare .shareStatus:empty {display:none}",".zenzaShare [name=composer] video {max-height:clamp(58px,calc(100dvh - 355px),240px)}","@media(max-width:559px) {","}","@media(min-width:560px) and (max-height:470px) {","}","@media(max-height:550px),(max-width:500px) {","}","@media(min-width:560px) and (max-height:470px) {","}","@media(max-width:380px) {","}","`;","<style></style>","<header><h2 id=\"zenzaShareHeading\">動画を共有</h2><p class=\"shareTitle\"></p><button type=\"button\" data-action=\"tools\" aria-controls=\"zenzaShareTools\" aria-expanded=\"false\">リンク・埋め込み</button><button type=\"button\" data-action=\"close\" aria-label=\"共有画面を閉じる\">閉じる</button></header>","<section>","<div class=\"shareBody\" data-share-body>","<div class=\"shareBodyLabel\"><label for=\"zenzaShareText\">投稿本文</label><select name=\"shareFormat\" aria-label=\"投稿形式\"><option value=\"clip\">動画付き</option><option value=\"text\">本文のみ</option></select><label data-link-option title=\"下書きに視聴ページのリンクを添える\"><input type=\"checkbox\" name=\"includeLink\" checked> 動画リンク</label><span data-text-count></span></div>","<textarea id=\"zenzaShareText\" name=\"shareText\" rows=\"2\"></textarea></div>","<div id=\"zenzaShareLocal\" data-clip-editor></div>","<div data-text-composer hidden><div data-text-slot></div><p>本文のみの場合は、ニコニコでX連携済みでも、別タブのXで内容を確認して投稿します。</p></div>","<p id=\"zenzaShareGuide\">3〜30秒の区間を連携先のXへ自動投稿します。元のタブを残せば、投稿中もこの画面を閉じられます。</p>","<button type=\"button\" data-action=\"official-submit\" disabled aria-describedby=\"zenzaShareGuide\">ニコニコでXに投稿</button>","<a class=\"shareAction\" data-action=\"x\" target=\"_blank\" rel=\"noopener noreferrer\">本文でX下書き</a>","<div id=\"zenzaShareOfficial\"><p data-selection-note hidden></p>","<details><summary><span aria-live=\"polite\">ニコニコ連携の詳細</span></summary><div data-official-editor></div></details></div>","<div id=\"zenzaShareTools\" data-share-tools hidden></div></section>`;","<div class=\"shareRow shareTime\"><label><input type=\"checkbox\" name=\"includeTime\"> 開始位置を指定</label>","<label><input type=\"number\" name=\"linkStart\" min=\"0\" step=\"0.01\" inputmode=\"decimal\"> 秒から</label></div>","<label>共有リンク<input readonly name=\"link\" aria-label=\"共有リンク\"></label>","<div class=\"shareRow\"><button type=\"button\" data-copy=\"link\">リンクをコピー</button>","<button type=\"button\" data-copy=\"text\">本文とリンクをコピー</button>","<button type=\"button\" data-action=\"system\" hidden>端末で共有</button></div></details>","<details data-embed-tools name=\"zenzaShareCopyTools\"><summary>埋め込みコード</summary>","<label>プレーヤーのサイズ <select name=\"embedSize\"><option value=\"320,180\">小（320 × 180）</option><option value=\"640,360\">中（640 × 360）</option><option value=\"720,480\">大（720 × 480）</option></select></label>","<label>外部プレーヤー<textarea rows=\"2\" name=\"embed\" readonly></textarea></label>","<button type=\"button\" data-copy=\"embed\">プレーヤーのコードをコピー</button>","<label>動画情報とサムネイル<textarea rows=\"2\" name=\"thumb\" readonly></textarea></label>","<button type=\"button\" data-copy=\"thumb\">動画情報のコードをコピー</button></details></div>","<p class=\"shareStatus\" role=\"status\"></p>`;","}","const VideoSharePanel = (() => {","})();"],
    exportNames:["VideoSharePanel"],
    task:'task1177'
  }),
  api({
    name:"PlaybackStartupTrace",
    runtime:"src/PlaybackStartupTrace.js",
    originalSha256:"395887683bfff17aa5612d427982f92abf775ba1505caf029eee25e8f3167d2f",
    preamble:["import {NotificationJournal} from './NotificationJournal';","import {PlaybackInterruptionTrace} from './PlaybackInterruptionTrace';"],
    beginLines:["//@require NotificationJournal","//@require PlaybackInterruptionTrace"],
    shape:'declarations',
    topLevel:["const PlaybackStartupTrace = (() => {","})();"],
    exportNames:["PlaybackStartupTrace"],
    task:'task1177'
  }),
  api({
    name:"PlaybackInterruptionTrace",
    runtime:"src/PlaybackInterruptionTrace.js",
    originalSha256:"6a6de7ba818e230a5fabec56aef5db3feafd31a5d1d7c5f949afeac785664e6b",
    preamble:["import {NotificationJournal} from './NotificationJournal';"],
    beginLines:["//@require NotificationJournal"],
    shape:'declarations',
    topLevel:["const PlaybackInterruptionTrace = (() => {","})();"],
    exportNames:["PlaybackInterruptionTrace"],
    task:'task1177'
  }),
  // Task1178: MylistPocket entry, description card and DataStorage (dev build).
  api({
    name:"DataStorage",
    runtime:"packages/lib/src/infra/DataStorage.js",
    originalSha256:"d1d7a7f2ee3de52b2ab324023cec51adf16d5c3831a96e3a0fe743dacc9ca8d5",
    preamble:["import {Emitter} from '../Emitter';","import {objUtil} from './objUtil';","import {Observable} from './Observable';","import {bounce} from './bounce';","import {dimport} from './dimport';","import {global} from '../../../../src/ZenzaWatchIndex';"],
    beginLines:["//@require Observable","//@require bounce"],
    shape:'declarations',
    topLevel:["class DataStorage {","}"],
    exportNames:["DataStorage"],
    task:'task1178'
  }),
  api({
    name:"PocketDescriptionCard",
    runtime:"packages/zenza/src/pocket/PocketDescriptionCard.js",
    originalSha256:"d1a5c37729274045f56a82263c38be8a5cc9ddc0414f9f767e98f1a1e629d7cb",
    preamble:["// Task950: small, standalone video cards for MylistPocket description links.","// Shares ZenzaWatch's existing ThumbInfo/AdDecoration APIs but has no lit/DLL dependency."],
    shape:'declarations',
    topLevel:["const PocketDescriptionCard = (() => {","})();"],
    exportNames:["PocketDescriptionCard"],
    task:'task1178'
  }),
  api({
    name:"PocketEntry",
    runtime:"src/_pocket.js",
    originalSha256:"87a90343b3d11489a02be74546f6624e7bccfddb2d81570c8d60edf03ebe8998",
    shape:'entry',
    topLevel:["AntiPrototypeJs().then(() => {","});"],
    directives:["//@require AntiPrototypeJs","//@require ZenzaLodash","//@require ThumbnailSourcePolicy","//@require PocketHoverSurface","//@require PocketThumbnail","//@require PocketDescriptionCard","//@require PocketCardMetadataLoader","//@require bounce","//@require css","//@require nicoUtil","//@require netUtil","//@require AdDecorationLoader","//@require textUtil","//@require reg","//@require objUtil","//@require StorageWriter","//@require DataStorage","//@require CrossDomainGate","//@require OwnerSupplement","//@require MylistApiLoader","//@require Emitter","//@require parseThumbInfo","//@require workerUtil","//@require IndexedDbStorage","//@require ThumbInfoCacheDb","//@require gate"],
    task:'task1178'
  }),
  // Task1179: shared utilities, constants, notices, elements and menus (dev build).
  api({
    name:"util",
    runtime:"src/util.js",
    originalSha256:"485fec24fc00905fda170f7ec9e2343acc6f1b3b582094e31e282eff1c58ad58",
    preamble:["import {startup} from './ZenzaContext';","import {CONSTANT} from './constant';","import {Emitter} from './baselib';","import {Config} from './Config';","import {browser} from './browser';","import {PRODUCT} from './ZenzaContext';","import {ZenzaWatch} from './ZenzaContext';","import {StyleSwitcher} from '../packages/lib/src/css/StyleSwitcher';","import {dimport} from '../packages/lib/src/infra/dimport';","import {VideoItemObserver} from '../packages/lib/src/nico/VideoItemObserver';","import {NicoQuery} from '../packages/lib/src/nico/NicoQuery';","import {uQuery} from '../packages/lib/src/uQuery';","import {textUtil} from '../packages/lib/src/text/textUtil';","import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';","import {netUtil} from '../packages/lib/src/infra/netUtil';","import {messageUtil} from '../packages/lib/src/message/messageUtil';","import {sleep} from '../packages/lib/src/infra/sleep';","import {bounce} from '../packages/lib/src/infra/bounce';","import {css} from '../packages/lib/src/css/css';","import {reg} from '../packages/lib/src/text/reg';","import {Fullscreen} from '../packages/lib/src/dom/Fullscreen';","import {PopupMessage} from '../packages/lib/src/ui/PopupMessage';","import {RequestAnimationFrame} from '../packages/lib/src/infra/RequestAnimationFrame';","import {env} from '../packages/lib/src/infra/env';","import {Clipboard} from '../packages/lib/src/dom/Clipboard';","import {createVideoElement} from '../packages/zenza/src/videoPlayer/createVideoElement';","import {domEvent} from '../packages/lib/src/dom/domEvent';","import {VideoCaptureUtil} from '../packages/lib/src/dom/VideoCaptureUtil';","import {speech} from '../packages/lib/src/infra/speech';","import {MylistPocketDetector} from '../packages/zenza/src/init/MylistPocketDetector';","import {ShortcutKeyEmitter} from '../packages/zenza/src/ShortcutKeyEmitter';","import {PlayerSession} from '../packages/zenza/src/init/PlayerSession';","import {WatchPageHistory} from '../packages/zenza/src/init/WatchPageHistory';","import {watchResize} from '../packages/lib/src/dom/watchResize';","import {BaseViewComponent} from '../packages/zenza/src/parts/BaseViewComponent';","import {FrameLayer} from '../packages/zenza/src/parts/FrameLayer';","import {saveMymemory} from '../packages/zenza/src/parts/saveMymemory';","","const {navigator, location} = browser.window;","const window = browser.window;","const document = browser.document;","const history = window.history;","let console = window.console;","","Object.assign(window, {","  ZenzaWatch,","});","","let NicoVideoApi = {};","const util = {};","",""],
    beginLines:["//@require reg"],
    shape:'declarations',
    topLevel:["util.reg = reg;","const AsyncEmitter = (() => {","})();","startup.add('util:async-emitter', () => {","});","util.fullscreen = Fullscreen;","const dummyConsole = {};","window.console.timeLog || (window.console.timeLog = () => { });","for (const k of Object.keys(window.console)) {","}","['assert', 'error', 'warn'].forEach(k => dummyConsole[k] = window.console[k].bind(window.console));","startup.add('util:console', () => {","});","Object.assign(util, css);","Object.assign(util, textUtil);","Object.assign(util, nicoUtil);","Object.assign(util, messageUtil);","Object.assign(util, env);","util.copyToClipBoard = Clipboard.copyText;","Object.assign(util, netUtil);","util.videoCapture = VideoCaptureUtil.capture;","util.capTube = VideoCaptureUtil.capTube;","util.saveMymemory = saveMymemory;","util.speak = speech.speak;","util.watchResize = watchResize;","util.sortedLastIndex = (arr, value) => {","};","util.createVideoElement = createVideoElement;","Object.assign(util, domEvent);","util.$ = uQuery;","util.createDom = util.$.html;","util.isTL = util.$.isTL;","util.RequestAnimationFrame = RequestAnimationFrame;","util.StyleSwitcher = StyleSwitcher;","util.dimport = dimport;","util.VideoItemObserver = VideoItemObserver;","util.NicoQuery = NicoQuery;","util.sleep = sleep;","util.bounce = bounce;"],
    exportNames:["util","console","Config","Fullscreen","AsyncEmitter","ShortcutKeyEmitter","PopupMessage","PlayerSession","WatchPageHistory","RequestAnimationFrame","FrameLayer","MylistPocketDetector","VideoCaptureUtil","BaseViewComponent"],
    task:'task1179'
  }),
  api({
    name:"constant",
    runtime:"src/constant.js",
    originalSha256:"92d69f222241881ad96ff53155c4ae952a9dec92f2cbb05bb5535f0858d5a82f",
    preamble:[],
    shape:'declarations',
    topLevel:["const CONSTANT = {","};","CONSTANT.BASE_CSS_VARS = (() => {","})();","CONSTANT.COMMON_CSS = `","`.trim();","CONSTANT.SCROLLBAR_CSS = `","`.trim();"],
    exportNames:["CONSTANT"],
    task:'task1179'
  }),
  api({
    name:"ZenzaContext",
    runtime:"src/ZenzaContext.js",
    originalSha256:"626bf492aeb13e3f9f40faf2cdad5538149fbdcc19ef7eafd429ff87a618f222",
    preamble:["// Task1067（ES モジュール化 第3段階の1）: 起動の関数（_template.js の monkey）の中で作っていた ZenzaWatch と global を、","// ここで「空の入れ物」として先に作る。中身は今までどおり monkey の中の同じ場所で Object.assign で入れる。","// 各部品はこの2つを import すれば、ES モジュールのままでも同じ入れ物を受け取れる（第4段階で import 先をここへ移す）。","// 入れ物の同一性だけが大事なので、ここで新しい値を足したり、作り直したりしないこと。","// Task1068: NICORU（ニコるの画像）・dll（後で lit を入れる）・util（中身は src/util.js などが入れる）もここで作る。","// monkey の先頭（コンソールへの起動表示より前）で読み込まれる。util.js などは読み込んですぐ util を使うため、この位置のままにすること。","// Task1074: startup は「部品を読み込んだ時に動かしていた処理」を登録する所。startup.add(名前, 関数) で登録する。","// 今の配布物（//@require でつなぐビルド）では、登録したその場ですぐ呼ぶ（今までと同じ順番・同じ時機）。","// バンドラでまとめた物では、先に startup.defer() してから部品を読み込み、設定を読み込んだ後で startup.run() で順に呼ぶ。","// 作り直しの手順: docs/handoff/CODEX_STARTUP_REFACTOR.md","// Task1070: PRODUCT（製品名。今までは monkey の引数）と TOKEN（起動ごとの乱数。今までは monkey の中の let）もここで作る。","// 値は今までどおり monkey の引数（名前を _product に変えた。同じ名前を本文で const にすると構文エラーになるため）から受け取る。","// 外部サイト再生の配布物では、引数が 'ZenzaWatchExternalTrial' になることがある（packages/external-playback/runtime-adapter.cjs）。","// ES モジュールにする時（第5段階）は、起動の関数からこの値を渡す形にする。"],
    shape:'declarations',
    topLevel:["const PRODUCT = typeof _product === 'string' ? _product : 'ZenzaWatch';","const TOKEN = 'r:' + (Math.random());","const NICORU = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAGh0lEQVRIS3VWeWxUxxn/zbxjvWuvvV4vXp9g43OddTB2EYEWnEuKgl3USqRHIpRIbVS7KapUmSbUIUpBBIjdtGpKHan9p0IkkQhNGtlUFaWFkGIi4WJq8BqMbQ4fuz7WV3bt3fdmXjWza8uozZOe3ryZb77fd/zm+4bgfx8VgCmmczN21HocoefiLFYfnI3VzBtBu5jP0HKWcjJtvbpiuzgd9Z6emL/076Sa1b0raska/WJMATBgp6/MM9o+MjO1y7QWV0W2Fmly/MVdY3VOJU4UZ607Ozhd0AJ8FgCgAOAALCG0AiC+4uUObXOT13mvYyQcFuv8t3sL2PbKdJrr0qnTpkj5xRizJubivHtgge87OSoU0mK3G6HFDc1R49p7SUMFgLUCIIRYul59yKENHQxGomj/fr6xd0e2lu3RAUIBzgEujUqYQhNbJ6fjOHlp0mj5YEzLSXUgapQcXoj3vZH0hAkpGTcbrWvKtA90BCMRs6ullO7akkW5YWEuwqSzKTpBio0mHQfiJgfnFuw2CqJSnL06wxva7vCc1FR1dqmyOcZ7hCdq0oOnfcXu6/0j4Sl0tpTyhq3rqBU3cerSFE6cC8KhEzzzqAs/3ZUPm41iaGwJv+oag6YAlBLs/2Yh8nId6Oqe5I3td2ixex1GwpuqgL8HJECZp7xzcPp2Q9v38o2WbxVq3OQyQ8c+foDXz0zIUHxnSzr++KMyONNVdPfPY/ubA6uJvnm8GlXr7TJ07Z+MGfs/HNPKPOVdg9O3G0luxpO104vXegw+y4MnNlNvlgZmchBQvNM5iv0fjktFP9jpwm9eKkFaqoqrtxaw5Y0AqrwU/SGOW21+lBc4pFwobCDnlWtco5nU49xcR/y5/rduTNw48O7eAuMnjfkaMxgoIbAsgl93jqIlCfByvQvvvPgwQE2+gt4xhoG2alQU2mEaFlSd4nedY8a+k6OaP9d/lFRkl1y+NTm07eqRKlZX5lRYjIOKXFoEh8/cx5sfB6VljZuceH9fuQzRlf55bFsTov63q+FbnwSwUfQMLrKvtfYrFdkl3cSl50fn4mP28RM1Vm6WTpgJECJYaOHcf+Zxvm8WCgX8hWnYs9UDTSeYmInj054wrCS7dte54XbqYJxBUalYt/Je6RW6l0SSra+X6PjrgWo4UxVwJgASfCeEgHHhDaAKMnMLMjvCAvGKheSXi7EFUAVYjDA8e7QP/xqKyyNjPVVpw6c/98ORokpuCwCx73zfPL4YXJTeVBWmoqE2CwolmF00cerzEJbiDAYDvrvNg5I8OxiDXI8um9j99g2cH4iBKMQTYda0I/RejZXt0gmXIbJkDg59dA+//CQkvXnpGxno+GEZUlIohsdjKPnZ9VWanjtQjqc3uWEaDKpGMDkXt7xNvUJ3lJS6vZfvhEPbAm3VrHK9Q3mIRV2jaPkgQdOWZz04+nwxVBvFg4llbGntQ1Ya0B/kuPB6Ber9GassGrgfZb79fUqp29tNavK9b/WOhQ6c+nGR8fzjXs2McZlU4cHac9D8pAut3y6CQ1cwMrWMHYcCyEkDhsMc/2ytwOPVSQAbxfsXQsYLv7+r1eR7jxKfZ0NtYPp+z/YSjf+ttZqmrcnDkT/fx8EziRCJx5+nSQovxS0MTsqWIZ9//KICTzyaATALX8Y4njnSxy8PGdTnWV8nS4XPm9oZCEUaTu/baOzZ6dWMZROaQvH5wByO/WUcMcPEcpzDYFx6JkB0lUBXKSrzHHhtdyHysjQQjeKjS1PGc+8Oaz5valcgFGmUAFl6ViVR5gLTSwz9xx/hvo3p1Fw2ZagiMY54XNQmskpfsUcCEQJ7CpHGKDYFgeEFXvXqTeqxK7CYyzcTnxlYLddFmY6mu7PRDkUhZuD4I7Rsg1NW1ITF4lxQIHk+Em1EeJM4BtBUDN5b5L5Xb3LGLLUo09F8dza6tlzLNseK3eqhkbB5UFh4/rVyo97v0hSdyNhaPEHdxAG0QETDUQhY3MLFG3PGU8duy35a7FYPj4TNhxqO3LPSMjdmak3jC0bHMgNe3uniL9bnsMoCB013UKqpiTZmmNxaiHI+MBrlf7oYVP7w2RxNUYC8dK15eNb4vy1zBUQ2/dw03edKZe2BENuV4AnBC485UZpjk393gjGcuiIuA4mS4vMqZ+ciSsvEl/GvbPqrlFtpoWLisQ1abYxbe649MJ8AsAmAvLYAWAJwfXOBesGmkNNX7hlfeW35LyB037N9NspNAAAAAElFTkSuQmCC';","const dll = {};","const util = {};","const ZenzaWatch = {};","const global = {};","const startup = (() => {","})();"],
    exportNames:["ZenzaWatch","global","NICORU","dll","util","PRODUCT","TOKEN","startup"],
    task:'task1179'
  }),
  api({
    name:"boot",
    runtime:"src/boot.js",
    originalSha256:"d09bdcf48f4c93e8e3375f1a6487c2080274c0ea2939c779a3fe23596eb270cb",
    preamble:["import {GateAPI} from '../packages/lib/src/nico/GateAPI';","import {AntiPrototypeJs} from '../packages/lib/src/infra/AntiPrototype-js';",""],
    shape:'declarations',
    topLevel:["const boot = async (monkey, PRODUCT, START_PAGE_QUERY, pageRealm = false) => {","};"],
    exportNames:["boot"],
    task:'task1179'
  }),
  api({
    name:"DistributionNotice",
    runtime:"src/DistributionNotice.js",
    originalSha256:"a287a6bce2f0426d6413f2b0106b9a9d433874bbe6a4e2fa820ee774852e98d4",
    preamble:["// Task1129: 旧名の配布物（ZenzaWatch DEV版 fix playlist / ZenzaWatch-dev.user.js）を使っている人に、","// 名前を変えた配布物（ZenzaWatch DEV版 (BM ver.) / ZenzaWatch-dev_BM.user.js）への移行を一度だけ案内する。","// 旧名は本家・kphrx版と名前も作者の識別も同じで、両方を入れると上書きになっていた。"],
    shape:'declarations',
    topLevel:["const DistributionNotice = (() => {","})();"],
    exportNames:["DistributionNotice"],
    task:'task1179'
  }),
  api({
    name:"SafeModeNotice",
    runtime:"src/SafeModeNotice.js",
    originalSha256:"02d0d977fd5eb06898d603f03f362290e37d2a3900ccf50b9c4cf818d5f9b997",
    preamble:["// Task1130: 安全モード中であることを、画面の隅に出し続ける（設定が既定値で動いていることに気づけるように）。","// 安全モードの判定と切り替えは Config（advanced-src/Config.ts）が sessionStorage の同じキーで行う。"],
    shape:'declarations',
    topLevel:["const SafeModeNotice = (() => {","})();"],
    exportNames:["SafeModeNotice"],
    task:'task1179'
  }),
  api({
    name:"VideoSeriesLabel",
    runtime:"packages/components/src/element/VideoSeriesLabel.js",
    originalSha256:"ac328ea4e104011245c44d5704160a62c289f19db48a5e4856868b2e0ad143cf",
    preamble:["import {BaseCommandElement} from './BaseCommandElement.js';","import {textUtil} from '../../../lib/src/text/textUtil';","// import {util} from '../util/util.js';","// console.info('BaseCommandElement', BaseCommandElement);","const dll = {};"],
    shape:'declarations',
    topLevel:["const { VideoSeriesProps, VideoSeriesLabel } = (() => {","})();"],
    exportNames:["VideoSeriesProps","VideoSeriesLabel"],
    task:'task1179'
  }),
  api({
    name:"RangeBarElement",
    runtime:"packages/components/src/element/RangeBarElement.js",
    originalSha256:"98d47f13b5a682610f9120f4cdf5f119dfc2c426ef25df44ce908e6049415833",
    preamble:["import {startup} from '../../../../src/ZenzaContext';","import {throttle} from '../../../lib/src/infra/bounce';","import {uq} from '../../../lib/src/uQuery';","import {cssUtil} from '../../../lib/src/css/css';","import {domEvent} from '../../../lib/src/dom/domEvent';"],
    shape:'declarations',
    topLevel:["class RangeBarElement extends HTMLElement {","}","startup.add('RangeBarElement:style', () => {","});","if (window.customElements) {","}"],
    exportNames:["RangeBarElement"],
    task:'task1179'
  }),
  api({
    name:"modernLazyload",
    runtime:"packages/lib/src/nico/modernLazyload.js",
    originalSha256:"de7b574a46457d30cc1005cf337d4b6bd50fc53dda6e571bdceb41c9a4c91d9a",
    preamble:["// ==UserScript==","// @name         modern lazyload","// @namespace    http://tampermonkey.net/","// @version      0.1","// @description  try to take over the world!","// @author       You","// @match        https://www.nicovideo.jp/*","// @grant        none","// @run-at       document-body","// @noframes","// ==/UserScript==",""],
    shape:'declarations',
    topLevel:["(() => {","})();"],
    exportNames:[],
    task:'task1179'
  }),
  api({
    name:"ThumbnailSourcePolicy",
    runtime:"packages/lib/src/nico/ThumbnailSourcePolicy.js",
    originalSha256:"5de9f5d8955b6967267cefc5a306e5f6bd085fd958c793a3cbcfaaab192c74be",
    preamble:["// Task952: one pure policy shared by PiP and MylistPocket. No fetch or UI.","// Accepted URL data is never fabricated or modified (signed keys are opaque)."],
    shape:'declarations',
    topLevel:["const ThumbnailSourcePolicy = (() => {","})();"],
    exportNames:["ThumbnailSourcePolicy"],
    task:'task1179'
  }),
  api({
    name:"ZenzaDetector",
    runtime:"packages/components/src/util/ZenzaDetector.js",
    originalSha256:"1681c47082c627c7dd763820be0111117a5f448d7313e8ebf8922ed7ff48cb04",
    preamble:["import {Emitter} from '../../../../src/baselib.js';","import {MylistPocketDetector} from '../../../zenza/src/init/MylistPocketDetector';"],
    shape:'declarations',
    topLevel:["const ZenzaDetector = (() => {","})();"],
    exportNames:["ZenzaDetector","MylistPocketDetector"],
    task:'task1179'
  }),
  api({
    name:"GinzaSlayer",
    runtime:"src/GinzaSlayer.js",
    originalSha256:"ca3b7a2c01e19245a29e181031da87451182e5f7242f1d8b9410ca9195bb903c",
    preamble:["import {nicoUtil} from '../packages/lib/src/nico/nicoUtil';","import {uq} from '../packages/lib/src/uQuery';"],
    shape:'declarations',
    topLevel:["const initializeGinzaSlayer = (dialog, query) => {","};"],
    exportNames:["initializeGinzaSlayer"],
    task:'task1179'
  }),
  // Task1180: custom element fallback and the lit renderer holder (dev build).
  api({
    name:"NoWebComponent",
    runtime:"packages/components/src/element/NoWebComponent.js",
    originalSha256:"79751d89425bb3ba56ce12e1f5cc0897cbe0e46a39d596f99b525ef75baf31b7",
    preamble:[""],
    shape:'declarations',
    topLevel:["if (window.customElements && !customElements.get('no-web-component')) {","}"],
    exportNames:[],
    task:'task1180'
  }),
  api({
    name:"dll",
    runtime:"packages/components/src/dll.js",
    originalSha256:"baf2d358e9ecb8ba6b2db8cf8039d76fe5568292ce5f9fdce185ab9f13dc0a3a",
    preamble:["// Shared renderer for the player, its settings, and playlist directives.","import * as lit from 'lit/html.js';","import {repeat} from 'lit/directives/repeat.js';","import {classMap} from 'lit/directives/class-map.js';","","const dll = { directives: {}};"],
    shape:'declarations',
    topLevel:["dll.lit = lit;","dll.directives.repeat = repeat;","dll.directives.classMap = classMap;"],
    exportNames:["dll"],
    task:'task1180'
  }),
  // Task1182: bundled lodash subset (replaces @require lodash) (dev build).
  api({
    name:"lodashLite",
    runtime:"packages/lib/src/infra/lodashLite.js",
    originalSha256:"c2dcbda0a3cb9adf32d0cfb73bb04f32dc167b15725aa92a263f9a81e1994826",
    preamble:[],
    shape:'declarations',
    topLevel:["const ZenzaLodash = (() => {","})();"],
    exportNames:["ZenzaLodash"],
    task:'task1182'
  }),
  // Task1184: WebGL screen filter renderer (dev build).
  api({
    name:"ScreenFilterGL",
    runtime:"packages/zenza/src/videoPlayer/ScreenFilterGL.js",
    originalSha256:"9dede9604973b34b74184ea659ebb7ec7cf2d0d8f03278693ac7a1191bd18f24",
    preamble:[],
    shape:'declarations',
    topLevel:["/*","const ScreenFilterGL = (() => {","in vec2 a_pos;","out vec2 v_uv;","void main() {","}`;","precision highp float;","in vec2 v_uv;","out vec4 outColor;","uniform sampler2D u_src;","uniform sampler2D u_tone;","uniform vec2 u_px;","uniform bool u_useMatrix;","uniform mat3 u_matrix;","uniform vec3 u_offset;","uniform bool u_useTone;","uniform float u_vibrance;","uniform float u_shadows;","uniform float u_highlights;","uniform float u_lod;","uniform float u_sharpen;","uniform int u_radius;","uniform float u_weights[3];","uniform float u_cas;","const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);","float g_local = 0.5;","vec3 tone(vec3 c) {","}","vec3 base(vec2 uv) {","}","void main() {","}`;","precision highp float;","in vec2 v_uv;","out vec4 outColor;","uniform sampler2D u_tex;","uniform float u_slope;","uniform float u_intercept;","void main() {","}`;","precision highp float;","in vec2 v_uv;","out vec4 outColor;","uniform sampler2D u_tex;","uniform vec2 u_dir;","uniform float u_sigma;","uniform int u_radius;","void main() {","}`;","precision highp float;","in vec2 v_uv;","out vec4 outColor;","uniform sampler2D u_tex;","uniform sampler2D u_bloom;","uniform vec2 u_px;","uniform float u_bloomK;","uniform float u_levels;","uniform float u_edge;","uniform bool u_mono;","uniform float u_kernel[9];","uniform float u_bias;","const vec3 SAT0 = vec3(0.213, 0.715, 0.072);","vec3 pre(vec2 uv) {","}","void main() {","}`;","precision highp float;","in vec2 v_uv;","out vec4 outColor;","uniform sampler2D u_tex;","uniform vec2 u_px;","uniform float u_shift;","uniform float u_grain;","uniform float u_grainCell;","uniform float u_scan;","uniform float u_scanPeriod;","uniform float u_scanThick;","uniform float u_height;","float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }","float noise(vec2 p) {","}","float softLight(float b, float s) {","}","void main() {","}`;","})();"],
    exportNames:["ScreenFilterGL"],
    task:'task1184'
  })
]);
export const NICO_API_BY_NAME=Object.freeze(
  Object.fromEntries(NICO_API_MODULES.map(spec=>[spec.name,spec])));
// Task1064: ES モジュールとして読めるように preamble へ足した import（本文で使っているのに import していなかった名前）。
// nico-api-task457 のテストは、移行前のフィクスチャとの差としてこれだけを許す。
export const ESM_ADDED_IMPORTS=Object.freeze({
 "messageUtil": ["import {startup} from '../../../../src/ZenzaContext';"],
 "CommentPlayer": ["import {startup} from './ZenzaContext';"],
 "YouTubeWrapper": ["import {startup} from '../../../../src/ZenzaContext';"],
 "CommentPreview": ["import {startup} from './ZenzaContext';"],
 "VideoSearchForm": ["import {startup} from './ZenzaContext';"],
 "VideoHoverMenu": [
  "import {startup} from './ZenzaContext';"
 ],
 "PlayList": [
  "import {global} from '../../../../src/ZenzaContext';"
 ],
 "VideoListView": [
  "import {global} from '../../../../src/ZenzaContext';"
 ],
 "CommentPanel": [
  "import {NICORU} from './ZenzaContext';"
 ],
 "VideoControlBar": [
  "import {startup} from './ZenzaContext';",
  "import {CommentPreview} from './CommentPreview';",
  "import {SeekBarToolTip} from './SeekBarToolTip';",
  "import {SmoothSeekBarPointer, WheelSeeker} from './SmoothSeekBarPointer';"
 ],
 "VideoInfoPanel": [
  "import {startup} from './ZenzaContext';",
  "import {VideoHeaderPanel} from './VideoHeaderPanel';",
  "import {UaaView} from './UaaView';",
  "import {RelatedInfoMenu} from './RelatedInfoMenu';",
  "import {VideoMetaInfo} from './VideoMetaInfo';"
 ],
 "VideoHeaderPanel": [
  "import {startup} from './ZenzaContext';",
  "import {VideoSearchForm} from './VideoSearchForm';",
  "import {RelatedInfoMenu} from './RelatedInfoMenu';",
  "import {VideoMetaInfo} from './VideoMetaInfo';"
 ],
 "NicoVideoPlayerDialogView": [
  "import {startup} from './ZenzaContext';",
  "import {VariablesMapper} from './VariablesMapper';"
 ],
 "NicoVideoPlayerDialogPlaylistSources": [
  "import {CrossDomainGate} from '../packages/lib/src/infra/CrossDomainGate';",
  "import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';"
 ],
 "NicoVideoPlayerDialogNicoadEnd": [
  "import {RequestDiagnostics} from '../packages/lib/src/infra/RequestDiagnostics';"
 ],
 "NicoVideoPlayerDialogPrefetch": [
  "import {DiagnosticConsole} from '../packages/zenza/src/diagnostics/DiagnosticConsole';"
 ],
 "initializer": [
  "import {Emitter} from '../packages/lib/src/Emitter';",
  "import {dimport} from '../packages/lib/src/infra/dimport';"
 ],
 "RecordsSync": [
  "import {NicoSearchApiV2Loader} from '../../../lib/src/nico/VideoSearch';"
 ],
 "VideoInfoLoader": [
  "import {NicoSearchApiV2Loader} from './VideoSearch';"
 ],
 "VideoSearch": [
  "import {netUtil} from '../infra/netUtil';"
 ],
 "netUtil": [
  "import {NicoVideoApi} from '../nico/NicoVideoApi';"
 ]
});
