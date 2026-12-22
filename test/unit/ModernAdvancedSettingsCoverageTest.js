'use strict';
const assert=require('assert');
const fs=require('fs');
const vm=require('vm');
const {JSDOM}=require('jsdom');
const {extract,beginSection,createContext,loadClass,run}=require('../helpers/extractSource');
const {ZenzaCommentHistorySettings}=require('../../packages/comment-history/src/generated/ZenzaCommentHistorySettings.generated.js');

describe('Task318 real source setting inventory',()=>{
  it('covers all real visible keys plus registered shortcut slots and feature pref keys',()=>{
    const ctx=createContext({ZenzaCommentHistorySettings,PRODUCT:'ZenzaWatch',
      navigator:{userAgent:''},location:{host:'www.nicovideo.jp'},localStorage:{},
      DataStorage:{create(defaults,options){
        return {default:defaults,options,getValue(key){return defaults[key]}};
      }}
    });
    ctx.CommentDisplayBudget=loadClass(
      'packages/zenza/src/commentLayer/CommentDisplayBudget.js','CommentDisplayBudget',ctx);
    ctx.RelatedMenuActions=loadClass(
      'packages/zenza/src/menu/RelatedMenuActions.js','RelatedMenuActions',ctx);
    ctx.RelatedMenuOrder=loadClass('src/RelatedMenuOrder.js','RelatedMenuOrder',ctx);
    ctx.ScreenshotFileName=loadClass('src/ScreenshotFileName.js','ScreenshotFileName',ctx);
    ctx.UiVisibilityRegistry=loadClass('src/UiVisibilityRegistry.js','UiVisibilityRegistry',ctx);
    run(beginSection('packages/zenza/src/ShortcutActions.js')+';this.actions=SHORTCUT_ACTIONS;',ctx);
    run('const Config='+extract('src/Config.js','Config','var')+';this.actual=Config;',ctx);
    const defaults=ctx.actual.default;
    const source=fs.readFileSync(require('path').resolve(__dirname,'../../src/_setting.js'),'utf8');
    const backtick=String.fromCharCode(96);
    const start=source.indexOf('SettingPanel.__tpl__ = ('+backtick);
    const end=source.indexOf(backtick+').trim();',start);
    assert(start>0&&end>start,'legacy settings template markers');
    const template=source.slice(start+'SettingPanel.__tpl__ = ('.length,end+1);
    const featureIds=Object.keys(defaults).filter(k=>
      k.startsWith('screenFilter.') || k.startsWith('commentHistory.'));
    const screen=featureIds.filter(k=>k.startsWith('screenFilter.')).map(k=>
      '<div class="control"><label><input data-setting-name="'+k+'">'+k+'</label></div>').join('');
    const history=featureIds.filter(k=>k.startsWith('commentHistory.')).map(k=>
      '<div class="control"><label><input data-history-setting="'+k.slice(15)+'">'+k+'</label></div>').join('');
    const html=vm.runInNewContext(template,{
      renderScreenFilterSettingsHtml:()=>screen,
      renderShortcutKeySettingsHtml:()=>'',commands:'<option value="">なし</option>',
      CommentDisplayBudget:{CHOICES:[40,100,200,400,800],DEFAULT:200}
    });
    const dom=new JSDOM(html,{url:'https://www.nicovideo.jp/my'});
    const root=dom.window.document.querySelector('.settingPanelInner');
    root.querySelector('.commentHistorySettingsContainer').innerHTML=history;
    const modelCtx=createContext({document:dom.window.document,UiVisibilityRegistry:ctx.UiVisibilityRegistry});
    const Model=loadClass('src/ModernAdvancedSettingsModel.js',
      'ModernAdvancedSettingsModel',modelCtx);
    const model=new Model({config:ctx.actual,legacyRoot:root,actions:ctx.actions,
      historySchema:ZenzaCommentHistorySettings.SETTINGS_SCHEMA});
    const launchKey='KEY_OPEN_OFFICIAL_WATCH';
    const inSection=(category,sub)=>model.sectionDescriptors(category,sub).find(row=>row.id===launchKey);
    const official=inSection('再生・音声','公式プレイヤー連携'), shortcut=inSection('ショートカット','プレイヤー全般');
    assert.ok(official && shortcut && official.sharedWith);
    model.set(official.id,89);
    assert.strictEqual(model.get(shortcut.id),89);
    model.resetItem(shortcut.id);
    assert.strictEqual(model.get(official.id),ctx.actual.default[launchKey]);
    const visibilityRows=model.sectionDescriptors('画面・映像','表示・非表示');
    for(const [id] of ctx.UiVisibilityRegistry.SHARED_SETTINGS) {
      const original=model.descriptor(id);
      const alias=visibilityRows.find(row=>row.id===id && row.sharedWith);
      assert.ok(original && alias,id);
      const saved=model.get(id);
      model.set(alias.id,!saved);
      assert.strictEqual(model.get(original.id),!saved,id);
      model.cancel();
      assert.strictEqual(model.get(alias.id),saved,id);
    }
    const legacy=[...root.querySelectorAll('[data-setting-name]')].map(x=>x.dataset.settingName);
    const internalKeys=new Set(['screenFilter.enable','screenFilter.saved','screenFilter.userPresets']);
    const missing=legacy.filter(key=>!model.descriptor(key)&&!internalKeys.has(key));
    const ignored=featureIds.filter(key=>!model.descriptor(key)&&!internalKeys.has(key));
    assert.deepStrictEqual(missing,[]);
    assert.deepStrictEqual(ignored,[]);
    // Task396 adds the previously absent original-video action, unbound by default.
    // Task1134: シリーズの前の動画へ・次の動画へ（キーは初期値なし）の2つを足した
    // Task1159: NGのプリセットを次へ・NGを一時的に全部切る（キーは初期値なし）の2つを足した
    // Task1187: いいね・視聴の記録を開く/閉じる
    assert.strictEqual(ctx.actions.filter(a=>!a.id.startsWith('SCENE_') && !a.shareShortcut).length,136,
      'keep existing actions and the official-page launcher');
    const share = model.sectionDescriptors('ショートカット','共有');
    assert.deepStrictEqual(Array.from(share, row=>row.id), ['KEY_SHARE_NICO_NEXT30','KEY_SHARE_ZENZA_FULL']);
    assert(share.every(row=>row.defaultKey===0 && row.description));
    const sceneActions=ctx.actions.filter(a=>a.id.startsWith('SCENE_'));
    assert.strictEqual(sceneActions.length,12,'register all twelve new scene actions');
    assert(sceneActions.every(a=>a.defaultKey===0),
      'never introduce new default key conflicts');
    assert(ctx.actions.some(a=>a.id==='OPEN_ORIGINAL_VIDEO' && a.defaultKey===0));
    assert.strictEqual(model.descriptors.filter(d=>d.type==='shortcut').length,
      ctx.actions.length,'every registered shortcut must appear once in advanced settings');
    assert.strictEqual(model.descriptors.filter(d=>d.type==='seconds').length,10);
    assert(model.descriptors.length>=195);
    assert.strictEqual(model.descriptors.length,
      new Set(model.descriptors.map(d=>d.id)).size);
    assert.strictEqual(model.validate().length,0);
    assert.strictEqual(model.descriptor('commentLayer.maxDisplayComment').category,'コメント表示');
    const cadence = model.descriptor('commentLayer.motionFrameRate');
    const dense = model.descriptor('commentLayer.denseFrameRate');
    assert.deepEqual(cadence.options.map(option => option.value),['auto','adaptive','15','30','60','120']);
    assert.strictEqual(dense.dependsOn,cadence.id);
    assert.strictEqual(dense.dependsOnValue,'adaptive');
    assert.strictEqual(ctx.actual.default[cadence.id],'auto');
    assert.strictEqual(ctx.actual.default[dense.id],'30');
    assert(model.disabledReason(dense.id));
    model.set(cadence.id,'adaptive');
    assert(!model.disabledReason(dense.id));
    model.set(dense.id,'15');
    model.set(cadence.id,'60');
    assert(model.disabledReason(dense.id));
    model.set(cadence.id,'adaptive');
    assert.strictEqual(model.draft[dense.id],'15');
    assert.strictEqual(model.descriptor('screenFilter.enable'),null);
    assert.strictEqual(model.descriptor('screenFilter.saved'),null);
    assert.strictEqual(model.descriptor('screenFilter.userPresets'),null);
    assert(model.descriptor('enableFilter'));
    assert(model.descriptor('sharedNgLevel'));
    assert(model.descriptor('screenFilter.applyToScreenshot'));
    assert(model.descriptor('enableCommentPanelAutoScroll'));
    assert.strictEqual(model.descriptor('relatedMenu.customLinks').subcategory,
      '関連メニュー › カスタムリンク');
    dom.window.close();
  });
});
