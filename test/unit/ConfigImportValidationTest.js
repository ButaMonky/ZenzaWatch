const assert = require('assert');
const {extract, createContext, run, loadClass} = require('../helpers/extractSource');
const {ZenzaCommentHistorySettings} = require('../../packages/comment-history/src/generated/ZenzaCommentHistorySettings.generated.js');
function setup() {
  const c = createContext({});
  run(extract('packages/lib/src/infra/DataStorage.js', 'DataStorage')+';this.DS=DataStorage;', c);
  const storage = {CFG_volume:'0.7', CFG_mute:'true'};
  const s = Object.create(c.DS.prototype);
  Object.assign(s, {default:{volume:0.3,mute:false,'view.mode':'normal',secret:'keep'},
    _data:{volume:0.7,mute:true,'view.mode':'wide',secret:'private'},
    props:{volume:0,mute:0,'view.mode':0,view:{}},prefix:'CFG_',storage,
    options:{validateImport:(key,v)=>key!=='volume'||(v>=0&&v<=1)},_ignoreExportKeys:['secret'],_changed:new Map(),_onChange(){}});
  return s;
}
function configSchema() {
 const c=createContext({ZenzaCommentHistorySettings,PRODUCT:'ZenzaWatch',navigator:{},location:{host:'www.nicovideo.jp'},localStorage:{},buildDefaultKeyConfig:()=>({}),DataStorage:{create(defaults,options){return {default:defaults,options};}}});
 c.CommentDisplayBudget=loadClass('packages/zenza/src/commentLayer/CommentDisplayBudget.js','CommentDisplayBudget',c); // Task 206
 c.RelatedMenuActions=loadClass('packages/zenza/src/menu/RelatedMenuActions.js','RelatedMenuActions',Object.assign(c,{URL}));
 c.RelatedMenuOrder=loadClass('src/RelatedMenuOrder.js','RelatedMenuOrder',c);
 c.ScreenshotFileName=loadClass('src/ScreenshotFileName.js','ScreenshotFileName',c);
 c.UiVisibilityRegistry=loadClass('src/UiVisibilityRegistry.js','UiVisibilityRegistry',c);
 run('const Config = '+extract('src/Config.js','Config','var')+';this.config=Config;',c);
 return c.config;
}
describe('Config import validation',()=>{
 for(const value of [null,[],42,'bad',true])it('rejects non-object '+JSON.stringify(value)+' without writes',()=>{
  const s=setup(),before=JSON.stringify([s.storage,s._data]);assert.throws(()=>s.import(value));assert.strictEqual(JSON.stringify([s.storage,s._data]),before);
 });
 for(const value of ['0.5',null,NaN,Infinity,-1,2])it('rejects invalid volume '+String(value)+' atomically',()=>{
  const s=setup(),before=JSON.stringify([s.storage,s._data]);assert.throws(()=>s.import({mute:false,volume:value}));assert.strictEqual(JSON.stringify([s.storage,s._data]),before);
 });
 it('imports flat known keys, resets omitted keys, ignores namespace and private/unknown keys',()=>{
  const s=setup();s.import(JSON.parse('{"volume":0.5,"view.mode":"small","view":{"mode":"bad"},"secret":"bad","unknown":1,"__proto__":{"polluted":true},"hasOwnProperty":false}'));
  assert.strictEqual(s.getValue('volume'),0.5);assert.strictEqual(s.getValue('mute'),false);assert.strictEqual(s.getValue('view.mode'),'small');assert.strictEqual(s.getValue('secret'),'private');assert(!('CFG_view' in s.storage));assert(!('CFG_unknown' in s.storage));
 });
 it('reports storage failure and restores earlier writes without changing memory',()=>{
  const s=setup(),store=s.storage,before=JSON.stringify([store,s._data]);let once=true;
  s.storage=new Proxy(store,{set(o,k,v){if(k==='CFG_mute'&&once){once=false;throw new Error('quota');}o[k]=v;return true;}});
  assert.throws(()=>s.import({volume:0.1,mute:false}),/quota/);assert.strictEqual(JSON.stringify([store,s._data]),before);
 });
 it('rejects a malformed JSON before altering memory or storage',()=>{const s=setup(),before=JSON.stringify([s.storage,s._data]);assert.throws(()=>s.importJson('{'));assert.strictEqual(JSON.stringify([s.storage,s._data]),before);});
 it('validates key-specific ranges and choices from actual Config',()=>{
  const {options}=configSchema();assert.strictEqual(typeof options.validateImport,'function');
  for(const [key,bad,good] of [['volume',1.1,0.5],['playbackRate',0,1],['commentSpeedRate',-1,1],['sharedNgLevel','oops','MID'],['screenMode','oops','normal'],['search.limit',5001,5000],['KEY_PLAY_PAUSE',-1,32],
    ['commentLayer.maxDisplayComment',150,200],['commentLayer.maxDisplayComment','200',800],['commentLayer.maxDisplayComment',20000,40],['commentLayer.protectCA','true',true],['commentLayer.motionFrameRate','144','adaptive'],['commentLayer.motionFrameRate',30,'30'],['commentLayer.denseFrameRate','120','15']]) {
   assert.strictEqual(options.validateImport(key,bad),false,key);assert.strictEqual(options.validateImport(key,good),true,key);
  }
 });
 it('registers clip defaults and validates imported qualities, ranges and layers', () => {
   const {default:defaults, options} = configSchema();
   const cases = [
     ['previewQuality', 'source', 'low', 720],
     ['sceneQuality', 'low', '480', 'unknown'],
     ['exportQuality', 'source', '720', '1440'],
     ['initialDurationSeconds', 30, 1, 0],
     ['initialDurationSeconds', 30, 600, 601],
     ['initialDurationSeconds', 30, 25, 1.5],
     ['includeComments', false, true, 'true'],
     ['includeEffects', false, false, 0],
     ['openXDraft', true, false, 'true']
   ];
   for (const [name, initial, good, bad] of cases) {
     const id = 'shareClip.' + name;
     assert.strictEqual(defaults[id], initial, id);
     assert.strictEqual(options.validateImport(id, good), true, id);
     assert.strictEqual(options.validateImport(id, bad), false, id);
   }
 });
 it('validates the Task936 toolbar pause toggles and bounded seconds',()=>{
  const {options,default:d}=configSchema();
  for(const key of ['controlBar.showOnPause.small','controlBar.showOnPause.fullscreen']){
    assert.strictEqual(d[key],key==='controlBar.showOnPause.small',key);
    assert.strictEqual(options.validateImport(key,true),true,key);
    assert.strictEqual(options.validateImport(key,false),true,key);
    for(const bad of ['false','true',0,1,null]){
      assert.strictEqual(options.validateImport(key,bad),false,key+'='+bad);
    }
  }
  for(const [key,initial] of [
    ['controlBar.hideAfterSeconds.small',3],
    ['controlBar.hideAfterSeconds.fullscreen',0.4]
  ]){
    assert.strictEqual(d[key],initial,key);
    for(const good of [0.2,0.4,1,1.3,3,10]){
      assert.strictEqual(options.validateImport(key,good),true,key+'='+good);
    }
    for(const bad of [0,0.1,10.1,-1,1.25,'1.0',NaN,Infinity,null]){
      assert.strictEqual(options.validateImport(key,bad),false,key+'='+bad);
    }
  }
 });
 it('validates PiP original-page thumbnail mode without touching existing settings',()=>{
  const {options,default:d}=configSchema();
  assert.strictEqual(d.pipPageThumbnail,true);
  assert.strictEqual(d.pipPageThumbnailSource,'smart');
  for(const mode of ['smart','legacy']){
    assert.strictEqual(options.validateImport('pipPageThumbnailSource',mode),true,mode);
  }
  for(const invalid of ['auto','ogp','player',false,null,1,'']){
    assert.strictEqual(options.validateImport('pipPageThumbnailSource',invalid),false,String(invalid));
  }
  assert.strictEqual(options.validateImport('pipPageThumbnail',true),true);
  assert.strictEqual(options.validateImport('pipPageThumbnail',false),true);
 });
 it('allows only the three supported search count traffic modes',()=>{
  const {options,default:d}=configSchema();
  const key='videoSearch.wordCountMode';
  assert.strictEqual(d[key],'auto');
  for(const mode of ['on-demand','auto','off'])assert.strictEqual(options.validateImport(key,mode),true,mode);
  for(const mode of [null,false,'always','hover',1])assert.strictEqual(options.validateImport(key,mode),false,String(mode));
 });
 it('rejects malformed mixed related-menu orders without touching custom links',()=>{
  const {options,default:d}=configSchema();
  assert.deepStrictEqual(Array.from(d['relatedMenu.order']),[]);
  assert.strictEqual(options.validateImport('relatedMenu.order',
    ['link:history','builtin:official','action:external']),true);
  for(const bad of [null,'builtin:official',['builtin:official','builtin:official'],
    ['builtin:unknown'],['action:<script>']]){
    assert.strictEqual(options.validateImport('relatedMenu.order',bad),false);
  }
 });
 it('accepts safe screenshot templates and validates per-button visibility',()=>{
  const {options,default:d}=configSchema();
  assert.strictEqual(d['screenshot.filenameTemplate'],'');
  assert.strictEqual(options.validateImport('screenshot.filenameTemplate',
    '{date}_{watchId}@{time}{suffix}'),true);
  for(const invalid of ['{invalid}','../oops','file/name','file:bad']){
    assert.strictEqual(options.validateImport('screenshot.filenameTemplate',invalid),false);
  }
  assert.strictEqual(options.validateImport('relatedMenu.hiddenItems',
    ['builtin:official','link:a']),true);
  assert.strictEqual(options.validateImport('relatedMenu.hiddenItems',
    ['builtin:official','builtin:official']),false);
  assert.strictEqual(options.validateImport('ui.hover.like',false),true);
  assert.strictEqual(options.validateImport('ui.hover.like','false'),false);
  for(const key of ['ui.relatedMenu','ui.commentInput']){
    assert.strictEqual(d[key],true,key);
    assert.strictEqual(options.validateImport(key,false),true,key);
    assert.strictEqual(options.validateImport(key,'false'),false,key);
  }
 });
 it('accepts every existing default setting',()=>{const {options,default:d}=configSchema();for(const k of Object.keys(d))assert.strictEqual(options.validateImport(k,d[k]),true,k);});
 it('validates and round-trips custom related-menu links without executing code',()=>{
  const {options,default:d}=configSchema(),key='relatedMenu.customLinks';
  assert.strictEqual(d[key][0].url,'https://www.nicochart.jp/watch/{videoId}');
  const good=[{id:'stat',label:'統計',url:'https://example.com/video/{videoId}',enabled:true,openInNewTab:false}];
  assert.strictEqual(options.validateImport(key,good),true);
  for(const bad of [null,'javascript:alert(1)',[{id:'script',label:'no',url:'javascript:alert(1)'}],
    [{id:'bad',label:'x',url:'https://example.com/{unknown}'}]]) {
    assert.strictEqual(options.validateImport(key,bad),false,JSON.stringify(bad));
  }
  const s=setup();s.default=d;s.options=options;s._data={...d};s.props=Object.fromEntries(Object.keys(d).map(k=>[k,null]));
  const json=s.exportJson();assert.strictEqual(Object.hasOwn(JSON.parse(json),key),false); // defaults are omitted
  s.import({[key]:good});
  assert.strictEqual(s.getValue(key)[0].id,'stat');
  assert.strictEqual(JSON.parse(s.exportJson())[key][0].url,good[0].url);
 });
});


describe('Config legacy search range roundtrip',()=>{
 for(const [key,values] of [['videoSearch.f_range',['0','1','2','3','4','5']],['videoSearch.l_range',['0','1','2']]])for(const value of values)it('accepts existing '+key+' select value '+value,()=>{
  const s=setup(),schema=configSchema();
  s.default=schema.default;s.options=schema.options;s._data={...schema.default,[key]:value};
  s.props=Object.fromEntries(Object.keys(s.default).map(k=>[k,null]));
  const json=s.exportJson();s.importJson(json);
  assert.strictEqual(s.getValue(key),Number(value));
 });
 it('still rejects malformed numeric strings before writing',()=>{
  const s=setup(),schema=configSchema();s.default=schema.default;s.options=schema.options;const before=JSON.stringify(s.storage);
  assert.throws(()=>s.import({'videoSearch.f_range':'not-a-number'}));assert.strictEqual(JSON.stringify(s.storage),before);
 });
});

describe('Nicochart editable related-menu default',()=>{
 const key='relatedMenu.customLinks';
 function storageWithDefaults(){
  const s=setup(),schema=configSchema();
  s.default=schema.default;s.options=schema.options;
  s._data={...s.default};s.props=Object.fromEntries(Object.keys(s.default).map(k=>[k,null]));
  return s;
 }
 it('offers a valid ordinary custom link on an unconfigured installation',async()=>{
  const s=storageWithDefaults();await s.restore();
  const rows=s.getValue(key);
  assert.strictEqual(rows.length,1);
  assert.strictEqual(rows[0].label,'ニコチャートで開く');
  assert.strictEqual(rows[0].url,'https://www.nicochart.jp/watch/{videoId}');
  assert.strictEqual(rows[0].openInNewTab,true);
  assert.strictEqual(s.options.validateImport(key,rows),true);
 });
 it('keeps saved custom links unchanged without inserting or duplicating the example',async()=>{
  const s=storageWithDefaults();
  const rows=[{id:'link-1',label:'My chart',url:'https://www.nicochart.jp/watch/{videoId}',enabled:true,openInNewTab:false}];
  s.storage['CFG_'+key]=JSON.stringify(rows);await s.restore();
  assert.strictEqual(JSON.stringify(s.getValue(key)),JSON.stringify(rows));
 });
 it('preserves deletion across reload and export/import',async()=>{
  const s=storageWithDefaults();
  s.setValueSilently(key,[]);
  assert.strictEqual(s.storage['CFG_'+key],'[]');
  await s.restore();
  assert.strictEqual(s.getValue(key).length,0);
  const json=s.exportJson();
  assert.deepStrictEqual(JSON.parse(json)[key],[]);
  s.importJson(json);
  assert.strictEqual(s.getValue(key).length,0);
  assert.strictEqual(s.default[key].length,1,'deletion must not mutate the default');
 });
});

describe('External preference registry for nested custom-link defaults',()=>{
 it('registers the setting without treating its link fields as preference keys',()=>{
  const fs=require('fs'),path=require('path');
  for(const file of ['ZenzaWatch-dev_BM.user.js','ZenzaBlogPartsButton.user.js']){
   const source=fs.readFileSync(path.join(__dirname,'../../dist',file),'utf8');
   const match=source.match(/createDisplaySettings\(window,gm,(\[[^\n]+\])\);/);
   assert(match,file);
   const keys=JSON.parse(match[1]);
   assert(keys.includes('relatedMenu.customLinks'),file);
   for(const key of ['id','label','url','enabled','openInNewTab'])assert(!keys.includes(key),file+': '+key);
  }
 });
});
