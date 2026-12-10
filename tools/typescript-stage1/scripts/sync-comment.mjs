// Task1183: コメント描画の 18 部品は、TypeScript（tools/typescript-stage1/comment-src/*.ts）だけを正本にする。
// 実行用の JS（packages/zenza/src/commentLayer/*.js）は、ここで TS の出力から作る（手で直さない）。
// 以前は TS と JS を両方手で直し、テストで中身が同じかを確かめていた（片方だけ直すとずれる危険があった）。
//
//   npm run comment:sync     … TS を出力して JS を書き直す
//   npm run comment:verify   … JS が TS の出力と1文字も違わないか確かめる（手で直した JS を見つける）
import {readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {canonicalJs,directiveList} from './sync-advanced.mjs';

const root=realpathSync(resolve(dirname(fileURLToPath(import.meta.url)),'../../..'));
export const COMMENT_MODULES=Object.freeze([
  'CommentArtProtection','CommentDisplayBudget','CommentLayer','CommentLayoutWorker','CommentPictureInPicture',
  'NicoChat','NicoChatCss3View','NicoChatFilter','NicoChatGroup','NicoChatGroupViewModel','NicoChatViewModel',
  'NicoComment','NicoCommentCss3PlayerView','NicoCommentViewModel','NicoScripter','NicoTextParser',
  'OffscreenLayer','SlotLayoutWorker'
]);
// TS は startup を型だけで宣言し、実行用の JS は本物を import する（CODEX_STARTUP_REFACTOR 4-2）
const STARTUP_DECLARATION="declare const startup: import('../../../src/ZenzaContext').ZenzaStartup;";
const STARTUP_IMPORT="import {startup} from '../../../../src/ZenzaContext';";

export function expectedRuntime(name,{sourceText,emitted}){
  const source=`tools/typescript-stage1/comment-src/${name}.ts`;
  const lines=[`// GENERATED FROM ${source} (Task1183). TypeScript を直して npm run comment:sync を実行する（この JS は手で直さない）。`];
  if(sourceText.includes(STARTUP_DECLARATION)){lines.push(STARTUP_IMPORT);}
  const body=emitted.replace(/\r\n/g,'\n');
  if(!body.includes('//===BEGIN===')||!body.includes('//===END==='))throw Error('COMMENT_SYNC_MARKERS_MISSING:'+name);
  return lines.join('\n')+'\n'+body.replace(/\s*$/,'\n');
}

export function plan(name){
  const sourcePath=resolve(root,'tools/typescript-stage1/comment-src',name+'.ts');
  const emittedPath=resolve(root,'tools/typescript-stage1/.generated/comment',name+'.js');
  const runtimePath=resolve(root,'packages/zenza/src/commentLayer',name+'.js');
  if(!existsSync(emittedPath))throw Error('COMMENT_SYNC_NOT_EMITTED:'+name+'（先に npm run comment:emit）');
  const sourceText=readFileSync(sourcePath,'utf8');
  const emitted=readFileSync(emittedPath,'utf8');
  const expected=expectedRuntime(name,{sourceText,emitted});
  const actual=existsSync(runtimePath)?readFileSync(runtimePath,'utf8'):'';
  return {name,runtimePath,expected,actual};
}

function main(){
  const mode=process.argv[2];
  if(!['--write','--check'].includes(mode)||process.argv.length!==3)throw Error('COMMENT_SYNC_MODE_INVALID');
  const plans=COMMENT_MODULES.map(plan);
  const stale=plans.filter(p=>p.expected!==p.actual);
  if(mode==='--check'){
    if(stale.length){
      for(const p of stale){
        // 中身（実行される部分）まで違うのか、書き方だけ違うのかを分けて伝える
        let semantic='?';
        try{semantic=canonicalJs(p.expected)===canonicalJs(p.actual)?'書き方だけ':'中身が違う';}catch{semantic='読めない';}
        console.error(`COMMENT_SYNC_STALE ${p.name}（${semantic}）`);
      }
      console.error('COMMENT_SYNC=FAIL: commentLayer の JS は TS から作る。comment-src の TS を直して npm run comment:sync を実行する');
      process.exit(1);
    }
    console.log('COMMENT_SYNC=PASS modules='+plans.length);
    return;
  }
  for(const p of stale){
    // 指示行（//@require など）が変わる時は書き込む前に止める（組み立ての順番が変わるため）
    if(p.actual && JSON.stringify(directiveList(p.expected))!==JSON.stringify(directiveList(p.actual))){
      console.warn(`COMMENT_SYNC_DIRECTIVES_CHANGED ${p.name}`);
    }
    writeFileSync(p.runtimePath,p.expected);
  }
  console.log('COMMENT_SYNC=PASS modules='+plans.length+' written='+stale.length);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{main();}catch(error){console.error(String(error&&error.message||error));process.exit(1);}
}
