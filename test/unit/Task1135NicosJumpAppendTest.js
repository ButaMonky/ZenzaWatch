'use strict';
// Task1135: 「＠ジャンプ sm…」のジャンプ先は、コメントで見つけた時点でプレイリストへ入れる。
// 連続再生中かどうかに関係なく、今の動画の次に入れる（Task1200）。再生できる状態（canPlay）を待たない。
// 入る位置そのものは test/unit/Task1200PlaylistTest.js で確かめる。
// Task1136: 検索欄の文章の中の動画IDを拾う。
const assert=require('assert'),fs=require('fs'),path=require('path');
const parser=require('@babel/parser');
const {createContext,run,installDialogRoles,extract}=require('../helpers/extractSource');
function compiled(name,file){
  const src=fs.readFileSync(path.resolve('tools/typescript-stage1/.generated/nico/'+file+'.js'),'utf8');
  const ast=parser.parse(src,{sourceType:'module',allowUndeclaredExports:true,plugins:['classProperties']});
  const node=ast.program.body.find(x=>x.type==='ClassDeclaration'&&x.id?.name===name);
  assert(node,name+' not emitted');
  return src.slice(node.start,node.end);
}
function dialog({playlistEnable,inList=[],enable=true}){
  const ctx=createContext({Emitter:class{},NicoVideoPlayer:class{on(){return this;}},
    AudioAdjuster:{initialize(){},gain:1,onChange(){}},ThreadLoader:class{},_:{debounce:fn=>fn}});
  run(compiled('NicoVideoPlayerDialog','NicoVideoPlayerDialog')+';globalThis.__dialog=NicoVideoPlayerDialog;',ctx);
  installDialogRoles('tools/typescript-stage1/.generated/nico/NicoVideoPlayerDialog.js',ctx.__dialog,ctx);
  const d=Object.create(ctx.__dialog.prototype);
  const commands=[];
  Object.defineProperty(d,'isPlaylistEnable',{get:()=>playlistEnable});
  Object.assign(d,{_watchId:'sm1',_videoInfo:{watchId:'sm1',videoId:'sm1'},
    _playerConfig:{props:{enableNicosJumpVideo:enable}},
    _playlist:{insertJumpTarget:(id,current)=>{ if(inList.includes(id)){return false;} commands.push(['insertJumpTarget',id,Array.from(current)]);return true; }},
    execCommand:(c,p)=>commands.push([c,p])});
  return {d,commands};
}
describe('Task1135 ＠ジャンプは見つけた時点でプレイリストへ',()=>{
const test=it;
test('連続再生中でも、していなくても、今の動画の次に入れる',()=>{
  for(const playlistEnable of [true,false]){
    const {d,commands}=dialog({playlistEnable});
    d._onNicosJumpVideo('sm9');
    assert.deepStrictEqual(commands,[['insertJumpTarget','sm9',['sm1','sm1','sm1']],['notify','@ジャンプ: sm9']]);
  }
});
test('動かさない動画・今の動画・設定OFFでは何もしない',()=>{
  for(const [opt,id] of [[{playlistEnable:true,inList:['sm9']},'sm9'],[{playlistEnable:true},'sm1'],[{playlistEnable:true,enable:false},'sm9']]){
    const {d,commands}=dialog(opt);
    d._onNicosJumpVideo(id);
    assert.strictEqual(commands.length,0,JSON.stringify(opt));
  }
});
test('canPlay では＠ジャンプを処理しない（見つけた時点で処理する）',()=>{
  const src=fs.readFileSync(path.resolve('tools/typescript-stage1/nico-src/NicoVideoPlayerDialog.ts'),'utf8');
  const body=src.slice(src.indexOf('  _onVideoCanPlay('),src.indexOf('  _onNicosJumpVideo('));
  assert(!/_nextVideo|playlistInsert/.test(body));
  const cmd=fs.readFileSync(path.resolve('tools/typescript-stage1/nico-src/NicoVideoPlayerDialogCommands.ts'),'utf8');
  assert(/case 'nextVideo':[\s\S]{0,120}this\._onNicosJumpVideo\(param\)/.test(cmd));
});

});
describe('Task1136 検索欄の文章の中の動画ID',()=>{
const test=it;
const sctx=createContext({Emitter:class{},window:{}});
run(extract('src/VideoSearchForm.js','VideoSearchForm')+';globalThis.Subject=VideoSearchForm;',sctx);
const S=sctx.Subject;
S.VIDEO_ID_REG=/^(?:https?:\/\/)?(?:(?:www\.|sp\.|embed\.)?nicovideo\.jp\/(?:watch|shorts)\/|nico\.ms\/)?((?:sm|nm|so|ss)\d+)(?:[\/?#&].*)?$/i;
S.MAX_VIDEO_ID_CARDS=5;
const p=t=>JSON.parse(JSON.stringify(S.parseVideoIdInput(t)));
test('文章の中の1つのIDを拾う（検索語としても扱う）',()=>{
  assert.deepStrictEqual(p('これ面白いですよ！sm9'),{ids:['sm9'],bare:true});
});
test('続けて書かれた複数のIDをそれぞれ拾う',()=>{
  assert.deepStrictEqual(p('この人以外にこんな動画もありますよ！sm1sm22ss333'),{ids:['sm1','sm22','ss333'],bare:true});
});
test('全角・URL・重複・英単語の一部',()=>{
  assert.deepStrictEqual(p('見て ｓｍ９ https://www.nicovideo.jp/watch/so12 sm9 class123'),{ids:['sm9','so12'],bare:true});
});
test('IDが無い文章・従来の形は今まで通り',()=>{
  assert.deepStrictEqual(p('初音ミク 歌ってみた'),{ids:[],bare:false});
  assert.deepStrictEqual(p('sm9 sm10'),{ids:['sm9','sm10'],bare:true});
  assert.deepStrictEqual(p('https://nico.ms/sm9'),{ids:['sm9'],bare:false});
});
test('最大5件',()=>{
  assert.strictEqual(p('sm1sm2sm3sm4sm5sm6 です').ids.length,5);
});
});

describe('Task1139/1142/1143 プレイリスト・@ジャンプ・検索の設定', () => {
  const dialogWith = props => {
    const {d, commands} = dialog({playlistEnable: true});
    d._playerConfig = {props};
    return {d, commands};
  };
  it('連続再生中に読み込むと足す。「連続再生中も置き換える」がオンなら置き換える。連続再生していない時は置き換える', () => {
    let x = dialogWith({});
    x.d._playlist = {isEnable: true};
    assert.strictEqual(x.d._playlistLoadAppends(), true);
    x = dialogWith({'playlist.replaceOnLoad': true});
    x.d._playlist = {isEnable: true};
    assert.strictEqual(x.d._playlistLoadAppends(), false);
    x = dialogWith({});
    x.d._playlist = {isEnable: false};
    assert.strictEqual(x.d._playlistLoadAppends(), false);
  });
  it('@ジャンプの時間移動はオフで止まる', () => {
    const off = dialogWith({enableNicosJumpSeek: false});
    Object.defineProperty(off.d, 'currentTime', {get: () => 0});
    off.d._onNicosSeek(30);
    assert.deepStrictEqual(off.commands, []);
    const on = dialogWith({});
    Object.defineProperty(on.d, 'currentTime', {get: () => 0});
    on.d._onNicosSeek(30);
    assert.deepStrictEqual(on.commands, [['fastSeek', 30]]);
  });
  it('検索欄の動画カードの最大数は設定で変えられる（1〜20、初期値5）', () => {
    const ctx = createContext({Emitter: class {}, window: {}, Config: {props: {'videoSearch.maxVideoIdCards': 12}}});
    run(extract('src/VideoSearchForm.js', 'VideoSearchForm') + ';globalThis.Subject=VideoSearchForm;', ctx);
    const F = ctx.Subject;
    F.MAX_VIDEO_ID_CARDS = 5;
    F.VIDEO_ID_REG = /^((?:sm|nm|so|ss)\d+)$/i;
    assert.strictEqual(F.maxVideoIdCards(), 12);
    assert.strictEqual(F.parseVideoIdInput(Array.from({length: 15}, (_, i) => 'sm' + (i + 1)).join('')).ids.length, 12);
    ctx.Config.props['videoSearch.maxVideoIdCards'] = 99;
    assert.strictEqual(F.maxVideoIdCards(), 5, '範囲外は初期値');
  });
});

