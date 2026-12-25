import assert from 'power-assert';
const {beginSection,createContext,run,loadClass}=require('../helpers/extractSource');
const lodash=require('lodash');

describe('Task1206 コメントの文字順',()=>{
  function subject(rows){
    const c=createContext({_:lodash,textUtil:{escapeHtml:String,dateToString:String,secToTime:String}});
    run(beginSection('packages/lib/src/Emitter.js'),c);
    c.CommentListItem=loadClass('src/CommentPanel.js','CommentListItem',c);c.CommentListItem._itemId=0;
    const Model=loadClass('src/CommentPanel.js','CommentListModel',c);
    const model=new Model({});
    model.setChatList({top:[],bottom:[],naka:rows.map(([text,vpos],i)=>({text,vpos,date:i}))});
    return {model,texts:()=>Array.from(model._items,i=>i.text),vpos:()=>Array.from(model._items,i=>i.vpos)};
  }
  it('記号・数字・英字・かな・漢字の順に並び、数字は大きさで比べる',()=>{
    const h=subject([['漢字',0],['いぬ',1],['アメ',2],['abc',3],['10',4],['2',5],['！',6],['うし',7]]);
    h.model.sortBy('text');
    assert.deepEqual(h.texts(),['！','2','10','abc','アメ','いぬ','うし','漢字']);
  });
  it('同じ文は、前の並び順に関係なく動画の位置順に続けて並ぶ',()=>{
    const h=subject([['草',300],['8888',50],['草',100],['草',200],['8888',10]]);
    h.model.sortBy('date',true);
    h.model.sortBy('text');
    assert.deepEqual(h.vpos(),[10,50,100,200,300]);
  });
  it('前後の空白は無視し、本文が無くても止まらない',()=>{
    const h=subject([['　い',0],['あ',1],[undefined,2]]);
    h.model.sortBy('text');
    assert.deepEqual(h.vpos(),[2,1,0]);
  });
  it('コメントを読み直しても文字順のまま',()=>{
    const h=subject([['b',0],['a',1]]);
    h.model.sortBy('text');
    h.model.setChatList({top:[],bottom:[],naka:[{text:'d',vpos:0},{text:'c',vpos:1}]});
    assert.deepEqual(h.texts(),['c','d']);
    assert.equal(h.model.currentSortKey,'text');
  });
});
