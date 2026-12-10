'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const manifest=JSON.parse(read('dist-manifest.json'));
const prefix='https://github.com/ButaMonky/ZenzaWatch/raw/develop/dist/';
const installers='https://raw.githubusercontent.com/ButaMonky/ZenzaWatch/develop/dist/';
const expected={
 'ZenzaWatch-dev_BM.user.js':'2.7.542-task1185',
 'ZenzaWatch-dev.user.js':'2.7.508-task1137', // Task1138: frozen
 'ZenzaHLS.user.js':'0.1.0-task997',
 'MylistPocket.user.js':'0.5.111-task1185',
 'ZenzaAdvancedSettings.user.js':'0.4.0-task993',
 'ZenzaBlogPartsButton.user.js':'1.1.116-task1185'
};
describe('Public promotion: release channel and installer integrity',function(){
 it('preserves 10 active and 4 frozen distribution files',()=>{
  // Task1129: ZenzaWatch-dev_BM.user.js is the renamed main file next to the legacy name.
  // Task1138: the legacy name (ZenzaWatch-dev.user.js) is frozen at 2.7.508-task1137.
  assert.strictEqual(manifest.active.files.length,10);
  assert.strictEqual(manifest.legacyFrozen.files.length,4);
 });
 it('all active headers use public download and update URLs',()=>{
  for(const entry of manifest.active.files){
   const name=path.basename(entry.file||entry);
   const data=read('dist/'+name).split('// ==/UserScript==')[0];
   assert(data.includes('// @downloadURL'),name);
   assert(data.includes('// @updateURL'),name);
   const links=data.split('\n').filter(line=>line.includes('@downloadURL')||line.includes('@updateURL'));
   for(const link of links){
    assert(link.includes(prefix+name),name+': incorrect distribution channel');
    assert(!link.includes('ZenzaWatch-Back-up'),name);
   }
  }
 });
 it('active installer links and runtime versions remain current',()=>{
  const readme=read('README.md');
  for(const [name,version] of Object.entries(expected)){
   if(!['ZenzaAdvancedSettings.user.js','ZenzaHLS.user.js','ZenzaWatch-dev.user.js'].includes(name)) assert(readme.includes('('+installers+name+')'),name+': installer link missing');
   assert(read('dist/'+name).includes(version),name+': version mismatch');
  }
 });
 it('retains alert and notification settings in both runtime bundles',()=>{
  const watch=read('dist/ZenzaWatch-dev_BM.user.js');
  const settings=watch;
  assert(read('dist/ZenzaAdvancedSettings.user.js').includes('削除してください'));
  assert(!read('dist/ZenzaAdvancedSettings.user.js').includes('createAdvancedSettingsPanel'));
  assert(watch.includes('popup.backgroundTransparency'));
  assert(watch.includes('popup.notifyColor'));
  assert(settings.includes('\u901a\u77e5\u80cc\u666f\u306e\u900f\u660e\u5ea6'));
 });
});