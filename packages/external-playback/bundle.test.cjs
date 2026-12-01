const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
const code=fs.readFileSync(path.join(__dirname,'../../dist/ZenzaBlogPartsButton.user.js'),'utf8');

const mainCode=fs.readFileSync(path.join(__dirname,'../../dist/ZenzaWatch-dev_BM.user.js'),'utf8');

test('actual child frame receives userscript lexical dependencies before bootstrap',async()=>{
 const parent=new JSDOM('',{url:'https://example.org/',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:new (require('jsdom').VirtualConsole)()}).window;
 const frame=parent.document.createElement('iframe');frame.src='https://www.nicovideo.jp/robots.txt';parent.document.body.append(frame);
 const w=frame.contentWindow;w.name='ZenzaWatchExternalTrialPlayer';w.document.open();w.document.write('<html><head></head><body></body></html>');w.document.close();
 assert.notEqual(w,w.top);w.__dependency=require('lodash');
 const store=new Map([['settings-v2',{version:2,values:{screenMode:'big',menuScale:1.2,'video.hls.maxBufferLength':45}}]]);
 const settingListeners=[];w.GM_getValue=key=>store.get(key);w.GM_setValue=(key,value)=>store.set(key,value);w.GM_deleteValue=()=>{};w.GM_addValueChangeListener=(key,fn)=>{settingListeners.push({key,fn});return settingListeners.length;};w.GM_removeValueChangeListener=()=>{};
 w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};
 let instrumented=mainCode.replace('externalTrial.gm=createGmNetwork','window.__start=startRuntime;externalTrial.configure=value=>{window.__configured=value;};externalTrial.gm=createGmNetwork');
 instrumented=instrumented.replaceAll("new Function('u', 'return import(u)')","(() => Promise.resolve({}))");
 instrumented=instrumented.replace('api:NicoVideoApi,','api: NicoVideoApi, testConfig: Config, testApi: ZenzaWatch.api, testHls: () => createHlsConfig(Emitter,"test"), testDefineHls: defineHlsDebugElements,');
 try{w.eval('const _=window.__dependency;'+instrumented);await w.__start();assert.equal(typeof w.__configured?.initialize,'function');
   assert.equal(w.__configured.testConfig.props.screenMode,'big');assert.equal(w.__configured.testConfig.props.menuScale,1.2);
   w.__configured.api.configBridge=()=>{throw Error('redundant bridge');};await w.__configured.connect();
   assert.equal(typeof w.__configured.testApi.openAdvancedSettings,'function');
   await w.__configured.testApi.openAdvancedSettings();assert.ok(w.document.querySelector('.zw-modern-root'));
   assert.equal([...w.document.querySelectorAll('[data-zw-major]')].at(-1).dataset.zwMajor,'外部サイトからの再生');
   w.document.querySelector('[data-zw-major="外部サイトからの再生"]').click();
   assert.ok(w.document.querySelector('.zw-modern-root').textContent.includes('外部サイトからの再生'));
   w.document.querySelector('[data-zw-sub="外部サイトからの再生|基本設定"]').click();
   assert.ok(w.document.querySelector('.zw-modern-root').textContent.includes('検出する動画IDの接頭辞'));
   assert.equal(w.document.querySelector('textarea[data-setting-name="externalLinks.prefixes"]').value,'sm\nnm\nso\nss');
   assert.ok(w.document.querySelector('textarea[data-setting-name="externalLinks.sites"]'));
   w.__configured.testConfig.setValue('externalLinks.textIds',true);
   for(let i=0;i<100&&!store.get('external-links-v1');i++)await new Promise(r=>w.setTimeout(r,10));
   assert.equal(store.get('external-links-v1')['externalLinks.textIds'],true);
   store.set('external-links-v1',{...store.get('external-links-v1'),'externalLinks.textIds':false});
   settingListeners.filter(x=>x.key==='external-links-v1').forEach(x=>x.fn());
   assert.equal(w.__configured.testConfig.getValue('externalLinks.textIds'),false);
   w.__configured.testApi.closeAdvancedSettings();
   const settings=w.document.createElement('zenza-setting-panel');settings.config=w.__configured.testConfig;
   const input=w.document.createElement('input');input.type='number';input.step='0.1';input.dataset.settingName='menuScale';input.dataset.type='number';input.value='1.5';
   settings.onChange({target:input,stopPropagation(){},preventDefault(){}});
   assert.equal(w.__configured.testConfig.props.menuScale,1.5);
   const hls=w.__configured.testHls();assert.equal(hls.Config.get('maxBufferLength'),45);
   w.__configured.testDefineHls(hls.Config.raw,{Storage:{clear:async()=>{}},HTMLDialogElement:w.HTMLDialogElement});
   const panel=w.document.createElement('video-debug-dialog');panel.hlsConfig=hls.Config.raw;panel.defaultConfig=hls.DEFAULT_CONFIG;panel.settingBounds=hls.settingBounds;w.document.body.append(panel);
   assert.ok(panel.shadowRoot.querySelector('h1').textContent.includes('HLS'));assert.ok(panel.fields.maxBufferLength);
   let updated=false;hls.Config.on('update',()=>updated=true);assert.equal(hls.Config.applySettings({maxBufferLength:60}),true);assert.equal(updated,true);
   await new Promise(r=>w.setTimeout(r,350));
   assert.equal(store.get('trial-settings-v2').values['video.hls.maxBufferLength'],60);assert.equal(store.get('trial-settings-v2').values.menuScale,1.5);
   assert.equal(w.__configured.testHls().Config.get('maxBufferLength'),60);
 }
 finally{parent.close();}
});

for(const origin of ['https://example.org/','https://www.nicovideo.jp/robots.txt']) {
test('shared runtime and GM gate work at '+origin,async()=>{
 const {VirtualConsole}=require('jsdom');
 const w=new JSDOM('',{url:origin,runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:new VirtualConsole()}).window;
 w.name='ZenzaWatchExternalTrialPlayer';w._=require('lodash');w.GM_getValue=()=>undefined;w.GM_setValue=()=>{};w.GM_deleteValue=()=>{};
 w.GM_addValueChangeListener=()=>1;w.GM_removeValueChangeListener=()=>{};
 w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};
 let requests=0;w.fetch=()=>{requests++;throw Error('Unexpected traffic');};
 let instrumented=mainCode.replace('externalTrial.gm=createGmNetwork',
  'window.__start=startRuntime;externalTrial.configure=value=>{window.__configured=value;};externalTrial.gm=createGmNetwork');
 instrumented=instrumented.replace('if(!playerFrame&&!loader){', 'if (false) {').replace('api:NicoVideoApi,','api: NicoVideoApi, testLogin: () => util.isLogin(),');
 // The DOM emulator has no dynamic browser imports. Keep this dependency
 // stub explicit: this is bootstrap coverage, not a playback success claim.
 instrumented=instrumented.replaceAll("new Function('u', 'return import(u)')","(() => Promise.resolve({}))");
 try {w.eval(instrumented);await w.__start();await new Promise(r=>w.setTimeout(r,40));
  assert.equal(typeof w.__configured?.api?.fetch,'function');w.__configured.setLogin();assert.equal(w.__configured.testLogin(),true);assert.equal(typeof w.__configured?.initialize,'function');
  assert.equal(requests,0);assert.equal(w.document.querySelector('.zenzaPlayerContainer'),null);
  // Exercise the actual generated gate used by API calls and worker forwarding.
  Object.assign(w,{Headers,Request,Response,TextDecoder,TextEncoder});
  const gmCalls=[];
  w.GM_xmlhttpRequest=options=>{gmCalls.push(options);queueMicrotask(()=>options.onload({status:200,response:new TextEncoder().encode('{"ok":true}').buffer,responseHeaders:'Content-Type: application/json',finalUrl:options.url}));return {abort(){}};};
  for(const endpoint of ['https://nvapi.nicovideo.jp/v1/test','https://public.nvcomment.nicovideo.jp/v1/test']){
    const response=await w.__configured.api.fetch(endpoint,{method:'POST',body:'{}',headers:{'Content-Type':'application/json'}});
    assert.deepEqual(await response.json(),{ok:true});
  }
  const wire=await w.__configured.api.fetch('https://nvapi.nicovideo.jp/v1/test',{_format:'arraybuffer'});
  assert.ok(wire.buffer.byteLength>0);assert.equal(gmCalls.length,3);assert.equal(requests,0);
  w.GM_xmlhttpRequest=options=>{queueMicrotask(()=>options.onload({status:204,response:new ArrayBuffer(0),finalUrl:options.url,responseHeaders:''}));return {abort(){}};};
  const empty=await w.__configured.api.fetch('https://nvapi.nicovideo.jp/v1/test',{method:'DELETE'});
  assert.equal(empty.status,204);assert.equal(await empty.text(),'');
 } finally {w.close();}
});

}
test('installing the bundle only mounts buttons: no network, workers, or player',async()=>{
 const w=new JSDOM('<a href="https://www.nicovideo.jp/watch/sm9">video</a><a href="/watch/sm9">local</a>',
  {url:'https://example.org/',runScripts:'outside-only'}).window;
 let requests=0,writes=0;w.fetch=()=>{requests++;throw Error('Unexpected network');};
 w.GM_getValue=()=>false;w.GM_setValue=()=>{writes++;};w.Worker=()=>{throw Error('Unexpected worker');};
 w.GM_deleteValue=()=>{};w.eval(code);await new Promise(r=>w.setTimeout(r,35));
 assert.equal(w.document.querySelectorAll('[data-zenza-external-overlay]').length,1);
 w.document.querySelector('a').dispatchEvent(new w.Event('pointerover',{bubbles:true}));
 assert.equal(w.document.querySelectorAll('[data-zenza-external-inline]').length,1);
 assert.equal(w.ZenzaWatch,undefined);assert.equal(requests,0);assert.equal(writes,0);
 await new Promise(r=>w.setTimeout(r,0));
 assert.equal(writes,0,'scripted clicks cannot enable authenticated bridging');
 assert.equal(requests,0);w.dispatchEvent(new w.Event('pagehide'));w.close();
});
test('official pages are untouched by the trial entry',()=>{
 const w=new JSDOM('<a href="https://www.nicovideo.jp/watch/sm9">video</a>',{url:'https://www.nicovideo.jp/my',runScripts:'outside-only'}).window;
 w.eval(code);assert.equal(w.document.querySelector('button'),null);assert.equal(w.ZenzaWatch,undefined);w.close();
});
test('official entry publishes only display settings without starting a player',()=>{
 const w=new JSDOM('',{url:'https://www.nicovideo.jp/my',runScripts:'outside-only'}).window;
 let snapshot;w.GM_setValue=(key,value)=>{assert.equal(key,'settings-v2');snapshot=value;};
 w.localStorage.setItem('ZenzaWatch_screenMode','"big"');w.localStorage.setItem('ZenzaWatch_lastWatchId','"sm9"');
 w.eval(code);assert.equal(snapshot.values.screenMode,'big');assert.equal(snapshot.values.lastWatchId,undefined);assert.equal(w.ZenzaWatch,undefined);w.close();
});
test('trial keeps the destination whitelist and confines extra source permission to enabled HTTPS origins',async()=>{
 const begin=mainCode.indexOf('const gate = () => {'),end=mainCode.indexOf('return { post, parseUrl, isNicoServiceHost, isWhiteHost, uFetch, xFetch, init };',begin);
 assert.ok(begin>0&&end>begin);
 const gateSource=mainCode.slice(begin,mainCode.indexOf('};',mainCode.indexOf('};',end)+2)+2)+'\nwindow.testGate=gate();';
 const w=new JSDOM('',{url:'https://www.nicovideo.jp/robots.txt',runScripts:'outside-only'}).window;
 w.externalTrial={isEnabledOrigin:o=>o==='https://example.org'};w.PRODUCT='ZenzaWatchExternalTrial';
 w.eval(gateSource);
 assert.equal(w.testGate.isWhiteHost('https://example.org/page'),true);
 assert.equal(w.testGate.isWhiteHost('https://evil.example/'),false);
 assert.equal(w.testGate.isWhiteHost('http://example.org/'),false);
 assert.equal(w.testGate.isWhiteHost('https://account.nicovideo.jp/'),false);
 await assert.rejects(w.testGate.uFetch({url:'https://example.org/steal',options:{}}));
 w.close();
});
test('main shares the normal runtime and selects external hooks only in its isolated host',()=>{
 const header=code.slice(0,code.indexOf('// ==/UserScript=='));
 assert.ok(header.includes('@updateURL'));assert.ok(header.includes('@downloadURL'));
 assert.ok(!code.includes('const monkey = async'));
 assert.ok(mainCode.includes("const hoverMenu = externalTrial ? {setPlayer() {}}"));
 assert.ok(mainCode.includes('if(!externalTrial) replaceRedirectLinks()'));
 assert.ok(mainCode.includes('if(externalTrial) PlayerSession.init(sessionStorage); else initializeLastSession(dialog);'));
 assert.ok(mainCode.includes("if(!externalTrial) domEvent.dispatchCustomEvent(document.body, 'BeforeZenzaWatchInitialize'"));
 assert.ok(mainCode.includes('currentSite:externalSettingsHost'));
 assert.ok(mainCode.includes('externalTrial.gm.fetch(url,options)'));
 assert.ok(mainCode.includes('loader:externalTrial.gm.Loader'));
 assert.ok(mainCode.includes("externalTrial ? 'no' : nativeHlsPreference"));
 assert.ok(!mainCode.includes('@connect        *'));
});

test('release trial waits for final save and excludes automatic performance probes',()=>{
 assert.ok(mainCode.includes('dialog._playbackPositionSaves?.values()'));
 assert.ok(code.includes('finishPlayerClose(pendingSaves'));
 assert.ok(!code.includes('ZENZA_HOST_DIAG'));
 assert.ok(!code.includes('ZENZA_RETURN_DIAG'));
 assert.ok(!code.includes('ZENZA_UI_DIAG'));
 assert.ok(!code.includes('installUiDiagnostics'));
});
for(const origin of ['https://www.nicovideo.jp/','https://example.org/'])test('distributed blog button routes trusted clicks at '+origin,()=>{
 const parent=new JSDOM('<iframe src="https://ext.nicovideo.jp/thumb/sm9?tracking=1"></iframe>',{url:origin,runScripts:'outside-only'}).window;
 const w=parent.document.querySelector('iframe').contentWindow;w.document.open();w.document.write('<html><head></head><body></body></html>');w.document.close();
 const sent=[],store=new Map();parent.postMessage=(data,target)=>sent.push({data,target});
 w.GM_getValue=k=>store.get(k);w.GM_setValue=(k,v)=>store.set(k,v);w.GM_deleteValue=k=>store.delete(k);
 try{
  w.eval(code);const button=w.document.querySelector('#zenzaButton');assert(button);
  button.onclick({isTrusted:false});assert.equal(sent.length,0);
  button.onclick({isTrusted:true,shiftKey:false});assert.equal(sent.length,1);
  if(origin.includes('nicovideo.jp')){const data=JSON.parse(sent[0].data);assert.equal(data.type,'blogParts');assert.equal(data.body.message.watchId,'sm9');assert.equal(data.body.message.command,'open');assert.equal(store.size,0);}
  else{assert.equal(sent[0].data.type,'ZenzaBlogPartsClick');assert.equal(store.size,1);assert.equal([...store.values()][0].id,'sm9');}
 }finally{parent.close();}
});
// Task1033: ワーカーの中で動くコードは本体側の変数 externalTrial を参照できない。
test('worker-side fetch does not reference the main-thread externalTrial variable',()=>{
 const start=mainCode.indexOf('self.xFetch = async (url, options = {}) => {');
 assert.ok(start>0,'worker xFetch must exist');
 const body=mainCode.slice(start,mainCode.indexOf('};',mainCode.indexOf('return new Response',start)));
 assert.ok(!/\bexternalTrial\b/.test(body),'worker xFetch must not use externalTrial');
 assert.ok(body.includes("PRODUCT !== 'ZenzaWatchExternalTrial'"),'worker decides by PRODUCT');
});
