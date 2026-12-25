import {ManualBookmarkVirtualList} from './ManualBookmarkVirtualList.ts';
/**
 * P12-03 optional standalone manual bookmark panel.
 * Never takes ownership of the native seekbar or automatic resume markers.
 */
import type {ManualBookmarkPanelSnapshot}
  from './ManualBookmarkSession.ts';
import {ManualBookmarkSession} from './ManualBookmarkSession.ts';
import type {ManualBookmark} from './ManualBookmarkPolicy.ts';
export interface ManualBookmarkLibraryEntry {
  videoId:string;title:string;duration:number;updatedAt:number;
  automaticTime:number|null;bookmarks:readonly ManualBookmark[];
  thumbnailUrl?:string;viewedAt?:number;
  /** まとめて取った情報。取れていない項目は無い。 */
  viewCount?:number;commentCount?:number;mylistCount?:number;likeCount?:number;registeredAt?:number;ownerName?:string;
  liked?:boolean;unavailable?:boolean;
}
export type ManualBookmarkLibraryLayout='side'|'list'|'table'|'cards';
type LibraryItem={video:ManualBookmarkLibraryEntry;automatic:boolean;bookmarks:readonly ManualBookmark[]};
/** 一覧の1段。2列やカードでは、横に並ぶ何本かをまとめる。 */
type LibraryLine={key:string;items:readonly LibraryItem[]};
type LibraryUnit='date'|'number'|'length'|'name';
type LibrarySort={key:string;label:string;unit:LibraryUnit;value:(video:ManualBookmarkLibraryEntry)=>number|string|null|undefined};
export interface ManualBookmarkPanelDependencies {
  libraryAppearance?:()=>{showVideoThumbnails:boolean;showScenePreviews:boolean;thumbnailWidth:number;titleFontSize:number;titleLines:number;
    showStats?:boolean;layout?:string;sort?:string;panelWidth?:number};
  /** 一覧の配置（layout）と並べ替え（sort）を覚える。 */
  saveLibraryPreference?:(key:'layout'|'sort',value:string)=>void;
  automaticViewedAt?:()=>number|null;
  setRecordingEnabled?:(enabled:boolean)=>void;
  createVideoThumbnail?:(host:HTMLElement,video:ManualBookmarkLibraryEntry)=>()=>void;
  createScenePreview?:(host:HTMLElement,videoId:string,time:number)=>()=>void;
  loadLibrary?:()=>Promise<readonly ManualBookmarkLibraryEntry[]>;
  /** 再生数などをまとめて取り、届いた分を足した一覧を update へ渡す。 */
  refreshLibrary?:(rows:readonly ManualBookmarkLibraryEntry[],update:(rows:readonly ManualBookmarkLibraryEntry[])=>void)=>void;
  /** 保存一覧に出ている動画をまとめてプレイリストへ送るボタンを置く。戻り値で片付ける。 */
  mountLibrarySend?:(host:HTMLElement,videos:()=>readonly ManualBookmarkLibraryEntry[])=>()=>void;
  openLibraryPosition?:(videoId:string,time:number,endTime?:number)=>void;
  editLibraryBookmark?:(videoId:string,id:string,changes:{time:number;endTime?:number;label:string},duration:number)=>Promise<void>;
  deleteLibraryBookmark?:(videoId:string,id:string,duration:number)=>Promise<void>;
  editLibraryAutomatic?:(videoId:string,time:number,duration:number)=>Promise<void>;
  deleteLibraryAutomatic?:(videoId:string)=>Promise<void>;
  onRepeatRangeChange?:(range:{a:number|null;b:number|null;active:boolean}|null)=>void;
  currentVideoId:()=>string|null|undefined;
  currentTime:()=>number;
  timestamp:()=>number;
  newId:()=>string;
  seek:(seconds:number)=>void;
  duration?:()=>number;
  automaticTime?:()=>number|null;
  editAutomatic?:(seconds:number)=>Promise<boolean>;
  deleteAutomatic?:()=>Promise<boolean>;
  recordingEnabled?:()=>boolean;
  repeatEnabled?:()=>boolean;
  repeatState?:(active:boolean)=>void;
  /** Read-only feed for the seekbar owner; never manipulates native seek DOM. */
  onBookmarksChange?:(snapshot:ManualBookmarkPanelSnapshot)=>void;
}
const displayTime=(time:number):string=>{
  const seconds=Math.max(0,Math.floor(time));
  return Math.floor(seconds/3600)>0?
    Math.floor(seconds/3600)+':'+
      String(Math.floor(seconds%3600/60)).padStart(2,'0')+':'+
      String(seconds%60).padStart(2,'0'):
    Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
};
export class ManualBookmarkPanel {
  private readonly root:HTMLElement;
  private readonly session:ManualBookmarkSession;
  private readonly deps:ManualBookmarkPanelDependencies;
  private readonly unsubscribe:()=>void;
  private disposed=false;
  private last:ManualBookmarkPanelSnapshot;
  private readonly clickHandler:(event:MouseEvent)=>void;
  private readonly keyHandler:(event:KeyboardEvent)=>void;
  private readonly inputHandler:(event:Event)=>void;
  private addDraftRevision=0;
  private pointDrafts:Record<string,string>={a:'',b:''};
  private loop:{a:number;b:number}|null=null;
  /** Persist an AB seek failure across dock redraws, but never across videos. */
  private loopFailureNotice:string|null=null;
  private awaitingLoopSeek=false;
  private pointGeneration=0;
  private pointBusyRequest:{generation:number}|null=null;
  private automaticDraftDirty=false;
  private automaticDraftRevision=0;
  private activeTab='automatic';
  private visible=true;
  private previewLeases=new Map<HTMLElement,()=>void>();
  private previewLeaseKeys=new Map<HTMLElement,string>();
  private previewCandidates=new Set<HTMLElement>();
  private previewObserver:IntersectionObserver|null=null;
  private previewObserved=new Set<HTMLElement>();
  private library=false;
  private libraryGeneration=0;
  private libraryRows:readonly ManualBookmarkLibraryEntry[]=[];
  private libraryStatus:'idle'|'loading'|'ready'|'error'='idle';
  private librarySearch='';
  private libraryFilter='all';
  private libraryVirtual:ManualBookmarkVirtualList<LibraryLine>|null=null;
  /** 配置。side は操作を左に置き、一覧を2列にする。 */
  private static readonly LAYOUTS:ReadonlyArray<{id:ManualBookmarkLibraryLayout;label:string;icon:string}>=[
    {id:'side',label:'操作を左に、一覧を2列',icon:'M1 2h3v12H1zM6 2h4v5H6zM11 2h4v5h-4zM6 9h4v5H6zM11 9h4v5h-4z'},
    {id:'list',label:'1列のリスト',icon:'M1 2h4v3H1zM6 3h9v1H6zM1 6.5h4v3H1zM6 7.5h9v1H6zM1 11h4v3H1zM6 12h9v1H6z'},
    {id:'table',label:'表',icon:'M1 2h14v2H1zM1 5h14v1H1zM1 8h14v1H1zM1 11h14v1H1zM1 14h14v1H1z'},
    {id:'cards',label:'カード',icon:'M1 2h6v5H1zM9 2h6v5H9zM1 9h6v5H1zM9 9h6v5H9z'}
  ];
  private static readonly UNITS:Record<LibraryUnit,readonly [desc:string,asc:string]>={
    date:['新しい順','古い順'],number:['多い順','少ない順'],length:['長い順','短い順'],name:['名前の逆順','名前順']};
  /** 並べ替えの項目。値が無い動画は、どちら向きでも最後に置く。 */
  private static readonly SORTS:readonly LibrarySort[]=[
    {key:'updated',label:'更新',unit:'date',value:video=>video.updatedAt||null},
    {key:'viewed',label:'視聴',unit:'date',value:video=>video.viewedAt||null},
    {key:'points',label:'保存の数',unit:'number',value:video=>video.bookmarks.length+Number(video.automaticTime!==null)},
    {key:'progress',label:'見た割合',unit:'number',value:video=>{
      const length=ManualBookmarkPanel.lengthOf(video);return length&&video.automaticTime!==null?video.automaticTime/length:null;}},
    {key:'view',label:'再生',unit:'number',value:video=>video.viewCount},
    {key:'comment',label:'コメント',unit:'number',value:video=>video.commentCount},
    {key:'mylist',label:'マイリスト',unit:'number',value:video=>video.mylistCount},
    {key:'like',label:'いいね数',unit:'number',value:video=>video.likeCount},
    {key:'posted',label:'投稿日',unit:'date',value:video=>video.registeredAt},
    {key:'length',label:'長さ',unit:'length',value:video=>ManualBookmarkPanel.lengthOf(video)},
    {key:'title',label:'題名',unit:'name',value:video=>video.title}
  ];
  private static readonly STATS:readonly string[]=['view','comment','mylist','like'];
  private static readonly COLUMNS:readonly string[]=['title','length','view','comment','mylist','like','posted','points','updated'];
  private libraryLayout:ManualBookmarkLibraryLayout='side';
  private librarySort='updated';
  private librarySortAsc=false;
  private libraryColumns=1;
  /** 今の画面を作った時の設定。 */
  private libraryDrawn='';
  /** 編集の途中に届いた情報を、編集が終わってから画面に出す。 */
  private libraryStale=false;
  private libraryResize:ResizeObserver|null=null;
  /** 長さの分からない動画は、保存側がとても大きい値を入れている。 */
  private static lengthOf(video:ManualBookmarkLibraryEntry):number|null {
    return video.duration>0&&video.duration<1e9?video.duration:null;
  }
  private static formatCount(value:number):string {
    const short=(n:number)=>n<100?String(Math.floor(n*10)/10):String(Math.floor(n));
    return value<10000?value.toLocaleString('ja-JP'):value<1e8?short(value/1e4)+'万':short(value/1e8)+'億';
  }
  private static formatDay(value:number):string {
    const date=new Date(value),pad=(n:number)=>String(n).padStart(2,'0');
    return pad(date.getFullYear()%100)+'/'+pad(date.getMonth()+1)+'/'+pad(date.getDate());
  }
  /** 同じ値どうしは、元の並び（更新が新しい順）を保つ。 */
  static sortLibrary(rows:readonly ManualBookmarkLibraryEntry[],key:string,asc:boolean):ManualBookmarkLibraryEntry[] {
    const item=this.SORTS.find(sort=>sort.key===key)||this.SORTS[0]!,direction=asc?1:-1;
    const collator=new Intl.Collator('ja',{numeric:true});
    return rows.map(video=>({video,value:item.value(video)??null})).sort((a,b)=>{
      if(a.value===null||b.value===null)return a.value===b.value?0:a.value===null?1:-1;
      return direction*(typeof a.value==='number'&&typeof b.value==='number'?a.value-b.value:
        collator.compare(String(a.value),String(b.value)));
    }).map(({video})=>video);
  }
  private videoThumbnailLeases=new Map<HTMLElement,()=>void>();
  private libraryShown:readonly ManualBookmarkLibraryEntry[]=[];
  private disposeLibrarySend:(()=>void)|null=null;
  private libraryResetScroll=false;
  private libraryDrafts=new Map<string,{values:Record<string,string>;open:boolean}>();
  private expandedVideos=new Set<string>();
  private readonly changeHandler:(event:Event)=>void;
  setVisible(visible:boolean):void {this.visible=visible;this.libraryVirtual?.setActive(visible);if(!visible)this.releaseVideoThumbnails();this.refreshPreviews();}
  private clearPreviews():void {
    this.previewObserver?.disconnect();this.previewObserver=null;this.previewCandidates.clear();this.previewObserved.clear();
    for(const cleanup of this.previewLeases.values()){try{cleanup();}catch{/* optional preview */}}
    this.previewLeases.clear();this.previewLeaseKeys.clear();
  }
  private preview(videoId:string,time:number):HTMLElement {
    const host=this.root.ownerDocument.createElement('div');host.className='zw-scene-preview';
    host.hidden=this.deps.libraryAppearance?.().showScenePreviews===false;
    host.dataset.sceneVideo=videoId;host.dataset.sceneTime=String(time);
    host.textContent='場面画像';host.setAttribute('aria-label',displayTime(time)+' 付近の場面画像');
    return host;
  }
  private previewEligible(host:HTMLElement):boolean {
    if(!this.visible||this.disposed||!this.root.contains(host)||host.closest('[hidden]'))return false;
    const group=host.closest<HTMLDetailsElement>('details[data-library-video]');
    return !group||group.open;
  }
  private fillPreviewLeases():void {
    if(!this.visible||this.disposed||!this.deps.createScenePreview||this.deps.libraryAppearance?.().showScenePreviews===false)return;
    const videos=new Set(Array.from(this.previewLeases.keys(),host=>host.dataset.sceneVideo!));
    for(const host of this.previewCandidates){
      if(this.previewLeases.size>=12)break;
      if(this.previewLeases.has(host)||!this.previewEligible(host))continue;
      const videoId=host.dataset.sceneVideo!;
      if(!videos.has(videoId)&&videos.size>=3)continue;
      try{
        this.previewLeases.set(host,this.deps.createScenePreview(host,videoId,Number(host.dataset.sceneTime)));
        this.previewLeaseKeys.set(host,videoId+'|'+host.dataset.sceneTime);
        videos.add(videoId);
      }catch{/* Missing previews never disable text actions. */}
    }
  }
  private refreshPreviews():void {
    if(!this.visible||this.disposed||!this.deps.createScenePreview||this.deps.libraryAppearance?.().showScenePreviews===false){this.clearPreviews();return;}
    const hosts=Array.from(this.root.querySelectorAll<HTMLElement>('[data-scene-video]'))
      .filter(host=>this.previewEligible(host));
    const eligible=new Set(hosts);
    for(const host of this.previewObserved)if(!eligible.has(host)){
      this.previewObserver?.unobserve?.(host);this.previewObserved.delete(host);this.previewCandidates.delete(host);
    }
    for(const [host,cleanup] of this.previewLeases)if(!eligible.has(host)||this.previewLeaseKeys.get(host)!==host.dataset.sceneVideo+'|'+host.dataset.sceneTime){
      this.previewLeases.delete(host);this.previewLeaseKeys.delete(host);try{cleanup();}catch{/* optional preview */}
    }
    const Observer=this.root.ownerDocument.defaultView?.IntersectionObserver;
    if(Observer){
      let observer=this.previewObserver;
      if(!observer){observer=new Observer(entries=>{
        if(this.previewObserver!==observer||!this.visible||this.disposed)return;
        for(const entry of entries){
          const host=entry.target as HTMLElement;
          if(entry.isIntersecting&&this.previewEligible(host))this.previewCandidates.add(host);
          else{
            this.previewCandidates.delete(host);
            const cleanup=this.previewLeases.get(host);
            if(cleanup){this.previewLeases.delete(host);this.previewLeaseKeys.delete(host);try{cleanup();}catch{/* optional preview */}}
          }
        }
        this.fillPreviewLeases();
      },{root:this.root.closest('.zenzaManualBookmarkDock'),rootMargin:'100px'});
      this.previewObserver=observer;}
      for(const host of hosts)if(!this.previewObserved.has(host)){this.previewObserved.add(host);observer.observe(host);}
      this.fillPreviewLeases();
    }else{
      // Older engines lack visibility notifications; never load the entire library.
      this.previewCandidates=new Set(hosts.slice(0,12));
      this.fillPreviewLeases();
    }
  }
  setRepeatRange(a:number,b:number,activate=true):boolean {
    const duration=this.deps.duration?.()||0;
    if(!this.ownsVideo()||!Number.isFinite(a)||!Number.isFinite(b)||a<0||b>duration||b-a<0.25||
       (activate&&this.deps.repeatEnabled?.()===false))return false;
    this.pointDrafts={a:ManualBookmarkPanel.formatTime(a),b:ManualBookmarkPanel.formatTime(b)};
    this.loop=activate?{a,b}:null;this.loopFailureNotice=null;this.resetLoopSeek();
    this.libraryDrafts.clear();this.library=false;this.activeTab='repeat';this.render(this.last);
    if(activate){try{this.deps.seek(a);}catch{this.stopLoopAfterSeekFailure();}}
    return true;
  }
  private selectTab(name:string):void {
    if(!['manual','automatic','repeat'].includes(name))return;
    this.activeTab=name;
    for(const section of this.root.querySelectorAll<HTMLElement>('[data-point-section]')){
      section.hidden=section.dataset.pointSection!==name;
    }
    for(const button of this.root.querySelectorAll<HTMLButtonElement>('[data-point-tab]')){
      button.setAttribute('aria-pressed',String(button.dataset.pointTab===name));
    }
    this.refreshPreviews();
  }
  get isRepeating():boolean{return this.loop!==null;}
  refreshPreferences():void {
    if(this.deps.repeatEnabled?.()===false){this.loop=null;this.loopFailureNotice=null;this.resetLoopSeek();}
    if(this.library&&this.root.querySelector('.zw-library')&&this.libraryDrawn===this.libraryLook())return;
    this.render(this.last);
  }
  private static formatTime(time:number):string {
    const milliseconds=Math.round(time*1000);
    const decimal=milliseconds%1000;
    return displayTime(Math.floor(milliseconds/1000))+(decimal?'.'+String(decimal).padStart(3,'0'):'');
  }
  static parseTime(value:string):number|null {
    const text=value.trim();
    if(!/^\d+(?:\.\d+)?$/.test(text)&&
       !/^\d+:\d{1,2}(?:\.\d+)?$/.test(text)&&
       !/^\d+:\d{1,2}:\d{1,2}(?:\.\d+)?$/.test(text))return null;
    const parts=text.split(':').map(Number);
    if(parts.slice(1).some(n=>n>=60))return null;
    const seconds=parts.reduce((n,part)=>n*60+part,0);
    return Number.isFinite(seconds)?seconds:null;
  }
  // Media timeupdate is the existing clock; never create a second interval.
  // Bounded retries handle ignored seeks without locking the repeat state forever.
  private loopSeekRequestedAt:number|null=null;
  private loopSeekAttempts=0;
  private resetLoopSeek():void {
    this.awaitingLoopSeek=false;this.loopSeekRequestedAt=null;this.loopSeekAttempts=0;
  }
  private stopLoopAfterSeekFailure():void {
    this.loop=null;this.resetLoopSeek();this.updateLoopDisplay();
    this.loopFailureNotice='シークできなかったため、区間リピートを停止しました。A・Bを確認して再開してください。';
    this.pointMessage('repeat',this.loopFailureNotice);
  }
  stopUnresponsiveRepeat():void {
    if(!this.disposed&&this.ownsVideo()&&this.loop)this.stopLoopAfterSeekFailure();
  }
  private issueLoopSeek(loop:{a:number;b:number}):boolean {
    this.awaitingLoopSeek=true;
    const now=this.deps.timestamp();
    this.loopSeekRequestedAt=Number.isFinite(now)?now:0;
    this.loopSeekAttempts++;
    try{this.deps.seek(loop.a);return true;}
    catch{this.stopLoopAfterSeekFailure();return false;}
  }
  /** Called by the real media clock. No timer and no forced play on pause. */
  tick(time:number,paused:boolean,seeking:boolean):boolean {
    if(this.disposed||!this.ownsVideo()||this.deps.repeatEnabled?.()===false){
      this.loop=null;this.resetLoopSeek();this.updateLoopDisplay();return false;
    }
    const loop=this.loop;
    if(loop)this.deps.repeatState?.(true);
    if(!loop||!Number.isFinite(time))return false;
    // Pending YouTube seeks report an optimistic target, not a landing.
    if(seeking)return false;
    if(time<loop.b){this.resetLoopSeek();return false;}
    if(paused)return false;
    if(this.awaitingLoopSeek){
      const now=this.deps.timestamp();
      if(!Number.isFinite(now)||this.loopSeekRequestedAt===null||
         now-this.loopSeekRequestedAt<1800)return false;
      if(this.loopSeekAttempts>=2){this.stopLoopAfterSeekFailure();return false;}
    }
    return this.issueLoopSeek(loop);
  }
  /** A seek event is not proof of landing: verify the current interval and clock. */
  acknowledgeLoopSeek(time:number):void {
    const loop=this.loop;
    if(this.disposed||!this.ownsVideo()||this.deps.repeatEnabled?.()===false||
       !this.awaitingLoopSeek||!loop||!Number.isFinite(time))return;
    if(time>=loop.a&&time<loop.b)this.resetLoopSeek();
  }
  repeatAtEnd():boolean {
    if(this.disposed||!this.ownsVideo()||this.deps.repeatEnabled?.()===false||!this.loop)return false;
    // timeupdate and one or more ended events can belong to one terminal seek.
    // Keep ownership without issuing another seek or consuming its retry budget.
    if(this.awaitingLoopSeek){
      const now=this.deps.timestamp();
      if(!Number.isFinite(now)||this.loopSeekRequestedAt===null||
         now-this.loopSeekRequestedAt<1800)return true;
      if(this.loopSeekAttempts>=2){this.stopLoopAfterSeekFailure();return false;}
    }
    return this.issueLoopSeek(this.loop);
  }
  private pointButton(action:string,label:string):HTMLButtonElement {
    const button=this.root.ownerDocument.createElement('button');
    button.type='button';button.dataset.pointAction=action;button.textContent=label;
    return button;
  }
  private pointField(name:string,label:string,value:string):HTMLLabelElement {
    const wrapper=this.root.ownerDocument.createElement('label');
    wrapper.textContent=label;
    const field=this.root.ownerDocument.createElement('input');
    field.type='text';field.inputMode='decimal';field.dataset.pointField=name;
    field.value=value;field.placeholder='0:00';field.setAttribute('aria-label',label);
    wrapper.append(field);return wrapper;
  }
  private pointSection(title:string):HTMLElement {
    const section=this.root.ownerDocument.createElement('section');
    section.className='zw-point-section';
    const heading=this.root.ownerDocument.createElement('h3');heading.textContent=title;
    section.append(heading);return section;
  }
  private renderPointControls(region:HTMLElement,automatic:boolean):void {
    if(!this.deps.duration)return;
    const section=this.pointSection(automatic?'ここまで見た':'ABリピート');
    section.dataset.pointSection=automatic?'automatic':'repeat';
    const status=this.root.ownerDocument.createElement('p');
    status.setAttribute('role','status');
    if(automatic){
      status.dataset.pointStatus='automatic';
      const time=this.deps.automaticTime?.();
      status.textContent=this.deps.recordingEnabled?.()===false?
        '自動記録はOFFです。手動の編集・しおりは利用できます。':
        time===null||time===undefined?'自動位置はまだありません':'自動で更新される位置は1件だけです。';
      const setting=this.root.ownerDocument.createElement('label');setting.className='zw-auto-setting';
      const check=this.root.ownerDocument.createElement('input');check.type='checkbox';
      check.dataset.recordingEnabled='1';check.checked=this.deps.recordingEnabled?.()!==false;
      check.disabled=!this.deps.setRecordingEnabled;setting.append(check,'再生位置を自動で記録');
      const note=this.root.ownerDocument.createElement('small');
      note.textContent='すべての動画に適用。OFFでも保存済みの位置は残ります。';
      const line=this.root.ownerDocument.createElement('div');line.className='zw-point-line';
      if(time!==null&&time!==undefined)line.append(this.preview(this.last.videoId!,time));
      const position=this.root.ownerDocument.createElement('span');position.dataset.automaticPosition='1';
      position.textContent=time===null||time===undefined?'未記録':displayTime(time);
      const go=this.pointButton('seek-automatic','続きへ');go.disabled=time===null||time===undefined;
      line.append(position,go);
      const edit=this.root.ownerDocument.createElement('div');edit.className='zw-automatic-edit';
      edit.append(this.pointField('automatic','保存位置',
        time===null||time===undefined?'':ManualBookmarkPanel.formatTime(time)),
        this.pointButton('save-automatic','位置を保存'),
        this.pointButton('current-automatic','現在位置で更新'),
        this.pointButton('delete-automatic','削除'));
      section.append(setting,note,line);
      const viewed=this.viewedDate(this.deps.automaticViewedAt?.());if(viewed)section.append(viewed);
      section.append(edit,status);
    }else{
      status.dataset.pointStatus='repeat';
      status.textContent=this.loop?'区間リピート中':
        (this.loopFailureNotice||'A（開始）とB（終了）を指定します。');
      const row=this.root.ownerDocument.createElement('div');row.className='zw-point-range-inputs';
      for(const name of ['a','b']){
        const column=this.root.ownerDocument.createElement('div');
        const time=ManualBookmarkPanel.parseTime(this.pointDrafts[name]||'');
        const preview=this.root.ownerDocument.createElement('div');preview.className='zw-scene-preview';preview.dataset.endpointPreview=name;
        if(time!==null){preview.dataset.sceneVideo=this.last.videoId!;preview.dataset.sceneTime=String(time);}
        preview.hidden=this.deps.libraryAppearance?.().showScenePreviews===false;
        preview.textContent=time===null?'時刻を指定':'場面画像';
        column.append(this.pointField(name,name==='a'?'A 開始':'B 終了',this.pointDrafts[name]||''),preview,
          this.pointButton('set-'+name,'現在位置を'+name.toUpperCase()+'に'));
        row.append(column);
      }
      section.append(status,row,this.pointButton('repeat',this.loop?'リピートを停止':'リピートを開始'),
        this.pointButton('save-range','しおりに保存'),this.pointButton('clear-repeat','区間をクリア'));
      const range=this.root.ownerDocument.createElement('div');
      range.className='zw-point-range';range.dataset.pointRange='1';range.setAttribute('aria-hidden','true');
      const selected=this.root.ownerDocument.createElement('span');range.append(selected);section.append(range);
      const hint=this.root.ownerDocument.createElement('small');
      hint.textContent='時刻は 1:23 ／ 1:02:03 ／ 秒数で入力できます。動画を切り替えると区間は解除されます。';
      section.append(hint);
      if(this.deps.repeatEnabled?.()===false){
        status.textContent='ABリピートは上級者設定でOFFになっています。';
        for(const control of section.querySelectorAll<HTMLInputElement|HTMLButtonElement>('input,button'))control.disabled=true;
      }
    }
    region.append(section);
  }
  private pointMessage(kind:string,message:string):void {
    const node=this.root.querySelector<HTMLElement>('[data-point-status="'+kind+'"]');
    if(node)node.textContent=message;
  }
  private updateLoopDisplay():void {
    this.deps.repeatState?.(!!this.loop);
    const button=this.root.querySelector<HTMLButtonElement>('[data-point-action="repeat"]');
    if(button){button.textContent=this.loop?'リピートを停止':'リピートを開始';button.setAttribute('aria-pressed',String(!!this.loop));}
    const span=this.root.querySelector<HTMLElement>('[data-point-range] span');
    const duration=this.deps.duration?.()||0;
    const a=ManualBookmarkPanel.parseTime(this.pointDrafts.a||'');
    const b=ManualBookmarkPanel.parseTime(this.pointDrafts.b||'');
    this.deps.onRepeatRangeChange?.(!this.ownsVideo()||(a===null&&b===null)?null:{a,b,active:!!this.loop});
    let previewChanged=false;
    for(const [name,time] of [['a',a],['b',b]] as const){
      const host=this.root.querySelector<HTMLElement>('[data-endpoint-preview="'+name+'"]');
      if(host&&host.dataset.sceneTime!==(time===null?undefined:String(time))){
        host.replaceChildren();host.textContent=time===null?'時刻を指定':'場面画像';
        if(time===null){delete host.dataset.sceneVideo;delete host.dataset.sceneTime;}
        else{host.dataset.sceneVideo=this.last.videoId!;host.dataset.sceneTime=String(time);}
        previewChanged=true;
      }
    }
    if(previewChanged)this.refreshPreviews();
    if(span){span.style.left=duration>0&&a!==null?100*a/duration+'%':'0%';
      span.style.width=duration>0&&a!==null&&b!==null&&b>a?100*(b-a)/duration+'%':'0%';}
  }
  private updatePointBusyControls():void {
    const busy=this.pointBusyRequest!==null;
    for(const name of ['save-automatic','delete-automatic','current-automatic']){
      const button=this.root.querySelector<HTMLButtonElement>('[data-point-action="'+name+'"]');
      if(button){button.disabled=busy;button.setAttribute('aria-busy',String(busy));}
    }
  }
  private async pointAction(action:string):Promise<void> {
    if(!this.ownsVideo())return;
    const duration=this.deps.duration?.()||0;
    const read=(name:string)=>this.root.querySelector<HTMLInputElement>('[data-point-field="'+name+'"]');
    if(action==='seek-automatic'){
      const time=this.deps.automaticTime?.();if(time!==null&&time!==undefined&&time>=0&&time<duration)this.deps.seek(time);return;
    }
    if(action==='save-range'){
      const a=ManualBookmarkPanel.parseTime(this.pointDrafts.a||''),b=ManualBookmarkPanel.parseTime(this.pointDrafts.b||'');
      if(a===null||b===null||a<0||b>duration||b-a<0.25){this.pointMessage('repeat','Aより後のBを動画の長さ以内で指定してください。');return;}
      const generation=this.pointGeneration;
      try{
        const result=await this.session.add(this.deps.newId(),a,this.deps.timestamp(),'区間 '+displayTime(a),b);
        if(!this.disposed&&generation===this.pointGeneration)this.pointMessage('repeat',result.status==='applied'?'区間をしおりに保存しました。':'保存できませんでした。区間は残っています。');
      }catch{if(!this.disposed&&generation===this.pointGeneration)this.pointMessage('repeat','保存できませんでした。区間は残っています。');}
      return;
    }
    if(action==='set-a'||action==='set-b'){
      const name=action==='set-a'?'a':'b',field=read(name),time=this.deps.currentTime();
      if(!Number.isFinite(time)||time<0||time>duration)return;
      this.pointDrafts[name]=ManualBookmarkPanel.formatTime(time);if(field)field.value=this.pointDrafts[name]!;
      this.loop=null;this.loopFailureNotice=null;this.resetLoopSeek();this.updateLoopDisplay();return;
    }
    if(action==='clear-repeat'){
      this.loop=null;this.loopFailureNotice=null;this.resetLoopSeek();this.pointDrafts={a:'',b:''};
      for(const name of ['a','b']){const field=read(name);if(field)field.value='';}
      this.pointMessage('repeat','区間をクリアしました。');this.updateLoopDisplay();return;
    }
    if(action==='repeat'){
      this.loopFailureNotice=null;
      if(this.loop){this.loop=null;this.pointMessage('repeat','停止しました。区間は残っています。');this.updateLoopDisplay();return;}
      if(this.deps.repeatEnabled?.()===false)return;
      const a=ManualBookmarkPanel.parseTime(read('a')?.value||''),b=ManualBookmarkPanel.parseTime(read('b')?.value||'');
      if(a===null||b===null||a<0||b>duration||b-a<0.25){
        this.pointMessage('repeat','Aより後のBを指定してください（間隔0.25秒以上・動画の長さ以内）。');return;
      }
      this.pointDrafts={a:read('a')!.value,b:read('b')!.value};
      this.loop={a,b};this.resetLoopSeek();
      this.pointMessage('repeat',ManualBookmarkPanel.formatTime(a)+' → '+ManualBookmarkPanel.formatTime(b)+' をリピート中');
      this.updateLoopDisplay();
      try{this.deps.seek(a);}catch{this.stopLoopAfterSeekFailure();}
      return;
    }
    if(action==='current-automatic'){
      if(this.pointBusyRequest)return;
      this.automaticDraftDirty=true;this.automaticDraftRevision++;
      const field=read('automatic');if(field)field.value=ManualBookmarkPanel.formatTime(this.deps.currentTime());
      await this.pointAction('save-automatic');return;
    }
    if(this.pointBusyRequest!==null)return;
    if(action!=='save-automatic'&&action!=='delete-automatic')return;
    const seconds=ManualBookmarkPanel.parseTime(read('automatic')?.value||'');
    if(action==='save-automatic'&&(seconds===null||seconds>=duration)){
      this.pointMessage('automatic','動画の長さより前の時刻を入力してください。');return;
    }
    const videoId=this.last.videoId,generation=this.pointGeneration,revision=this.automaticDraftRevision;
    const request={generation};
    this.pointBusyRequest=request;this.updatePointBusyControls();
    try{
      const ok=action==='delete-automatic'?await this.deps.deleteAutomatic?.():
        await this.deps.editAutomatic?.(seconds!);
      if(this.disposed||this.pointGeneration!==generation||this.last.videoId!==videoId)return;
      this.pointMessage('automatic',ok?(action==='delete-automatic'?'自動位置を削除しました。':'この端末に保存しました。次の自動記録で更新されます。'):'保存できませんでした。入力は残っています。');
      if(ok){
        if(revision===this.automaticDraftRevision)this.automaticDraftDirty=false;
        this.clearPreviews();
        const line=this.root.querySelector<HTMLElement>('[data-point-section="automatic"] .zw-point-line');
        line?.querySelector('[data-scene-video]')?.remove();
        if(action!=='delete-automatic'&&line)line.prepend(this.preview(videoId!,seconds!));
        this.refreshPreviews();
        const position=this.root.querySelector<HTMLElement>('[data-automatic-position]');
        if(position)position.textContent=action==='delete-automatic'?'未記録':displayTime(seconds!);
        const go=this.root.querySelector<HTMLButtonElement>('[data-point-action="seek-automatic"]');
        if(go)go.disabled=action==='delete-automatic';
      }
      if(ok&&action==='delete-automatic'&&revision===this.automaticDraftRevision){const field=read('automatic');if(field)field.value='';}
    }catch{if(!this.disposed&&this.pointGeneration===generation&&this.last.videoId===videoId)this.pointMessage('automatic','保存できませんでした。入力は残っています。');}
    finally{if(this.pointBusyRequest===request){this.pointBusyRequest=null;this.updatePointBusyControls();}}
  }
  constructor(root:HTMLElement,session:ManualBookmarkSession,
    deps:ManualBookmarkPanelDependencies){
    if(!root||!root.ownerDocument)throw new TypeError('Bookmark panel container missing');
    this.root=root;this.session=session;this.deps=deps;
    this.last=session.snapshot;
    this.clickHandler=event=>this.onClick(event);
    this.changeHandler=event=>{
      const target=event.target as HTMLInputElement|null;
      if(target?.matches('[data-recording-enabled]')&&this.ownsVideo()){
        this.deps.setRecordingEnabled?.(target.checked);this.pointMessage('automatic',target.checked?'自動記録をONにしました。':'自動記録をOFFにしました。保存済みの位置は残ります。');
      }
      if(target?.matches('[data-library-filter]')){this.libraryFilter=target.value;this.libraryResetScroll=true;this.renderLibraryGroups();}
      if(target?.matches('[data-library-sort]'))this.chooseLibrarySort(target.value,target.value==='title');
    };
    this.inputHandler=event=>{
      const target=event.target as Element|null;
      if(target?.matches?.('[data-library-search]')){this.librarySearch=(target as HTMLInputElement).value;this.libraryResetScroll=true;this.renderLibraryGroups();return;}
      if(target?.matches?.('input[data-point-field]')){
        const field=target as HTMLInputElement;
        if(field.dataset.pointField==='automatic'){this.automaticDraftDirty=true;this.automaticDraftRevision++;}
        if(field.dataset.pointField==='a'||field.dataset.pointField==='b'){
          this.pointDrafts[field.dataset.pointField]=field.value;
          this.loop=null;this.loopFailureNotice=null;this.resetLoopSeek();this.updateLoopDisplay();
          this.pointMessage('repeat','区間を変更しました。「リピートを開始」で反映します。');
        }
      }
      if(target?.matches?.('input[data-bookmark-label]')&&
         this.root.contains(target))this.addDraftRevision++;
    };
    this.keyHandler=event=>{
      if(event.key!=='Enter'||event.isComposing||event.keyCode===229||event.repeat)return;
      const field=event.target as HTMLInputElement|null;
      if(!field?.matches('input')||!this.root.contains(field))return;
      let button:HTMLButtonElement|null=null;
      const edit=field.closest('.zw-bookmark-edit');
      if(edit)button=edit.querySelector('[data-bookmark-action="rename"],[data-library-action="save"],[data-library-action="save-auto"]');
      else if(field.dataset.pointField==='automatic')button=this.root.querySelector('[data-point-action="save-automatic"]');
      else if(field.dataset.pointField==='a'||field.dataset.pointField==='b')button=this.root.querySelector('[data-point-action="save-range"]');
      else if(field.hasAttribute('data-bookmark-label'))button=this.root.querySelector('[data-bookmark-action="add"]');
      if(button&&!button.disabled){event.preventDefault();event.stopPropagation();button.click();}
    };
    root.addEventListener('keydown',this.keyHandler);
    root.addEventListener('click',this.clickHandler);
    root.addEventListener('input',this.inputHandler);
    root.addEventListener('change',this.changeHandler);
    this.unsubscribe=session.subscribe(snapshot=>{
      // 保存一覧は自分で読み直すので、同じ動画の知らせでは作り直さない（入力や見ている場所を保つ）
      if(!this.library||snapshot.videoId!==this.last.videoId)this.render(snapshot);
      this.last=snapshot;
      deps.onBookmarksChange?.(snapshot);
    });
  }
  private ownsVideo():boolean{
    return !this.disposed&&this.last.videoId!==null&&
      this.last.videoId===this.deps.currentVideoId();
  }
  private button(action:string,label:string,id?:string):HTMLButtonElement{
    const button=this.root.ownerDocument.createElement('button');
    button.type='button';button.dataset.bookmarkAction=action;
    if(id!==undefined)button.dataset.bookmarkId=id;
    button.textContent=label;return button;
  }
  private render(snapshot:ManualBookmarkPanelSnapshot):void{
    if(this.disposed)return;
    if(this.library)this.captureLibraryDrafts();
    this.disposeLibrarySend?.();this.disposeLibrarySend=null;this.libraryShown=[];
    this.libraryResize?.disconnect();this.libraryResize=null;this.libraryStale=false;
    this.libraryVirtual?.dispose();this.libraryVirtual=null;this.releaseVideoThumbnails();
    // A refresh of the same video must not silently discard an unsaved rename.
    // A changed canonical label (including our own completed rename) wins.
    // The library belongs to this panel/session identity, including idle -> idle.
    // Current-video seeking and edits still require a non-null playback owner.
    const sameIdentity=snapshot.videoId===this.last.videoId;
    const sameVideo=snapshot.videoId!==null&&sameIdentity;
    if(!sameIdentity){
      this.libraryDrafts.clear();this.libraryGeneration++;this.libraryBusyRequest=null;
      this.library=false;this.libraryStatus='idle';
      this.expandedVideos=new Set(snapshot.videoId?[snapshot.videoId]:[]);
    }
    // A different bookmark's save must not destroy the unsent Add label.
    if(!sameVideo){this.pointGeneration++;this.pointBusyRequest=null;this.automaticDraftDirty=false;this.loop=null;this.loopFailureNotice=null;this.resetLoopSeek();this.pointDrafts={a:'',b:''};}
    this.clearPreviews();
    const previousTimes=new Map(this.last.bookmarks.map(item=>[item.id,{time:item.time,endTime:item.endTime}]));
    const timeDrafts=new Map<string,{start:string;end:string}>();
    if(sameVideo)for(const edit of this.root.querySelectorAll<HTMLElement>('.zw-bookmark-edit')){
      const start=edit.querySelector<HTMLInputElement>('[data-bookmark-start-id]');
      const end=edit.querySelector<HTMLInputElement>('[data-bookmark-end-id]');
      if(start&&end)timeDrafts.set(start.dataset.bookmarkStartId!,{start:start.value,end:end.value});
    }
    const previousAutomatic=sameVideo?this.root.querySelector<HTMLInputElement>('[data-point-field="automatic"]'):null;
    const automaticDraft=this.automaticDraftDirty?previousAutomatic?.value:undefined;
    const previousAdd=sameVideo?this.root.querySelector<HTMLInputElement>(
      'input[data-bookmark-label]'):null;
    const addDraft=previousAdd?.value||'';
    const focusedAdd=previousAdd!==null&&
      previousAdd===this.root.ownerDocument.activeElement?
      {start:previousAdd.selectionStart,end:previousAdd.selectionEnd}:null;
    const previousLabels=new Map(this.last.bookmarks.map(item=>
      [item.id,item.label] as const));
    const openRenames=new Set<string>();
    const drafts=new Map<string,string>();
    let focusedRename:{id:string;start:number|null;end:number|null}|null=null;
    if(sameVideo){
      for(const details of this.root.querySelectorAll<HTMLDetailsElement>('details.zw-bookmark-edit')){
        const id=details.querySelector<HTMLInputElement>('input[data-bookmark-rename-id]')?.dataset.bookmarkRenameId;
        if(details.open&&id!==undefined&&previousLabels.has(id))openRenames.add(id);
      }
      for(const field of this.root.querySelectorAll<HTMLInputElement>(
        'input[data-bookmark-rename-id]')){
        const id=field.dataset.bookmarkRenameId;
        if(id===undefined||!previousLabels.has(id))continue;
        if(field.value!==previousLabels.get(id))drafts.set(id,field.value);
        if(field===this.root.ownerDocument.activeElement){
          focusedRename={id,start:field.selectionStart,end:field.selectionEnd};
          openRenames.add(id);
        }
      }
    }
    this.last=snapshot;
    const doc=this.root.ownerDocument;
    if(this.library){this.renderLibrary();return;}
    this.root.closest('.zenzaManualBookmarkDock')?.classList.remove('zw-library-wide');
    const region=doc.createElement('section');
    region.setAttribute('role','region');
    region.setAttribute('aria-label','手動しおり');
    const title=doc.createElement('h3');
    title.textContent='手動しおり';
    if(snapshot.videoId!==null)this.renderPointControls(region,true);
    const manual=doc.createElement('section');manual.dataset.pointSection='manual';
    region.append(manual);manual.append(title);
    const status=doc.createElement('p');
    status.dataset.bookmarkStatus=snapshot.status;
    status.textContent=snapshot.status==='error'?
      (this.session.needsLoadRetry?
        'しおりの読み込みに失敗しました。パネルを開き直すと再試行します。':
        'しおりの保存に失敗しました'):
      snapshot.status==='loading'?'しおりを読み込み中':snapshot.status==='idle'?
        '再生する動画を選択してください':'';
    manual.append(status);
    if(snapshot.videoId!==null){
      const label=doc.createElement('input');
      label.type='text';label.maxLength=80;
      label.dataset.bookmarkLabel='1';
      label.value=addDraft;
      label.placeholder='名前（省略できます）';
      label.setAttribute('aria-label','しおりの名前');
      manual.append(label);
      manual.append(this.button('add','＋ 現在位置にしおり'));
    }
    const list=doc.createElement('ul');
    const currentDuration=this.deps.duration?.();
    for(const entry of [...snapshot.bookmarks].sort((a,b)=>a.time-b.time)){
      const outsideCurrent=typeof currentDuration==='number'&&
        Number.isFinite(currentDuration)&&currentDuration>0&&
        entry.time>=currentDuration;
      const item=doc.createElement('li');
      const description=doc.createElement('span');
      description.textContent=displayTime(entry.time)+(entry.endTime===undefined?'':' – '+displayTime(entry.endTime))+' '+entry.label+
        (outsideCurrent?'（現在の動画の長さを超えています）':'');
      const rename=doc.createElement('input');
      rename.type='text';rename.maxLength=80;
      rename.dataset.bookmarkRenameId=entry.id;
      rename.value=drafts.has(entry.id)&&
        previousLabels.get(entry.id)===entry.label?
        drafts.get(entry.id)!:entry.label;
      rename.setAttribute('aria-label','しおり名を編集');
      const edit=doc.createElement('details');edit.className='zw-bookmark-edit';
      edit.open=openRenames.has(entry.id);
      const summary=doc.createElement('summary');summary.textContent='編集';
      const start=this.pointField('bookmark-start','開始',ManualBookmarkPanel.formatTime(entry.time));
      const end=this.pointField('bookmark-end','終了（任意）',entry.endTime===undefined?'':ManualBookmarkPanel.formatTime(entry.endTime));
      const startInput=start.querySelector('input')!,endInput=end.querySelector('input')!;
      startInput.dataset.bookmarkStartId=entry.id;endInput.dataset.bookmarkEndId=entry.id;endInput.placeholder='位置のみ';
      const previous=previousTimes.get(entry.id),draft=timeDrafts.get(entry.id);
      if(draft&&previous?.time===entry.time&&previous?.endTime===entry.endTime){startInput.value=draft.start;endInput.value=draft.end;}
      edit.append(summary,rename,start,end,this.button('rename','保存',entry.id),this.button('remove','削除',entry.id));
      const seekButton=this.button('seek','ここから再生',entry.id);
      if(outsideCurrent){
        seekButton.disabled=true;
        seekButton.title='現在の動画の長さを超えているためシークできません';
      }
      item.append(this.preview(snapshot.videoId!,entry.time),description,seekButton);
      if(entry.endTime!==undefined)item.append(this.button('repeat-range','リピート',entry.id));
      item.append(edit);
      list.append(item);
    }
    if(!snapshot.bookmarks.length){
      const empty=doc.createElement('p');empty.className='zw-point-empty';
      empty.textContent='残しておきたい場面を、現在位置から登録できます。';manual.append(empty);
    }
    manual.append(list);
    if(snapshot.videoId!==null)this.renderPointControls(region,false);
    if(this.deps.duration){
      const nav=doc.createElement('nav');nav.className='zw-point-tabs';nav.setAttribute('aria-label','保存位置の種類');
      for(const [name,label] of [['automatic','ここまで見た'],['manual','しおり'],['repeat','ABリピート']]){
        const button=doc.createElement('button');button.type='button';button.dataset.pointTab=name!;
        button.textContent=label!;nav.append(button);
      }
      region.prepend(nav);
    }
    if(this.deps.loadLibrary){const nav=this.libraryButton('open','保存一覧');nav.className='zw-library-nav';region.prepend(nav);}
    if(this.deps.libraryAppearance?.().showScenePreviews!==false){const hint=doc.createElement('small');hint.textContent='画像は近い時刻の代表コマです。';region.append(hint);}
    // Only this dedicated container is mutated, not native marker DOM.
    this.root.replaceChildren(region);
    if(automaticDraft!==undefined){
      const field=this.root.querySelector<HTMLInputElement>('[data-point-field="automatic"]');
      if(field)field.value=automaticDraft;
    }
    this.updateLoopDisplay();
    this.updatePointBusyControls();
    if(this.deps.duration)this.selectTab(this.activeTab);
    if(focusedAdd){
      const replacement=this.root.querySelector<HTMLInputElement>(
        'input[data-bookmark-label]');
      if(replacement){
        replacement.focus({preventScroll:true});
        if(focusedAdd.start!==null&&focusedAdd.end!==null){
          replacement.setSelectionRange(focusedAdd.start,focusedAdd.end);
        }
      }
    }
    if(focusedRename){
      const replacement=Array.from(this.root.querySelectorAll<HTMLInputElement>(
        'input[data-bookmark-rename-id]')).find(field=>
        field.dataset.bookmarkRenameId===focusedRename!.id);
      if(replacement){
        replacement.focus({preventScroll:true});
        if(focusedRename.start!==null&&focusedRename.end!==null){
          replacement.setSelectionRange(focusedRename.start,focusedRename.end);
        }
      }
    }
  }
  private onClick(event:MouseEvent):void{
    const target=event.target as Element|null;
    const library=target?.closest?.('button[data-library-action]') as HTMLButtonElement|null;
    if(library&&this.root.contains(library)){event.preventDefault();event.stopPropagation();void this.libraryAction(library);return;}
    const link=target?.closest?.('a[data-library-link]') as HTMLAnchorElement|null;
    if(link&&this.root.contains(link)){
      // Ctrl・Shift などを押しながらの時は、ブラウザに任せる
      if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      const group=link.closest<HTMLDetailsElement>('details.zw-library-group')!;
      group.open=!group.open;group.querySelector<HTMLElement>('summary')!.focus({preventScroll:true});return;
    }
    const tab=target?.closest?.('button[data-point-tab]') as HTMLButtonElement|null;
    if(tab&&this.root.contains(tab)){event.preventDefault();event.stopPropagation();this.selectTab(tab.dataset.pointTab||'');return;}
    const point=target?.closest?.('button[data-point-action]') as HTMLButtonElement|null;
    if(point&&this.root.contains(point)){
      event.preventDefault();event.stopPropagation();void this.pointAction(point.dataset.pointAction||'');return;
    }
    const button=target?.closest?.('button[data-bookmark-action]') as
      HTMLButtonElement|null;
    if(!button||!this.root.contains(button)||!this.ownsVideo())return;
    const action=button.dataset.bookmarkAction;
    const id=button.dataset.bookmarkId;
    const bookmark=this.last.bookmarks.find(item=>item.id===id);
    if(action==='repeat-range'){
      if(bookmark?.endTime!==undefined)this.setRepeatRange(bookmark.time,bookmark.endTime);
      event.preventDefault();event.stopPropagation();
    }else if(action==='seek'){
      if(!bookmark)return;
      event.preventDefault();event.stopPropagation();
      const currentDuration=this.deps.duration?.();
      if(typeof currentDuration==='number'&&Number.isFinite(currentDuration)&&
         currentDuration>0&&bookmark.time>=currentDuration)return;
      this.deps.seek(bookmark.time);
    }else if(action==='remove'){
      if(!bookmark)return;
      event.preventDefault();event.stopPropagation();
      void this.session.remove(bookmark.id);
    }else if(action==='rename'){
      if(!bookmark)return;
      const field=button.closest('li')?.querySelector<HTMLInputElement>(
        'input[data-bookmark-rename-id]');
      if(!field||field.dataset.bookmarkRenameId!==bookmark.id)return;
      event.preventDefault();event.stopPropagation();
      const start=button.closest('li')?.querySelector<HTMLInputElement>('[data-bookmark-start-id]');
      const end=button.closest('li')?.querySelector<HTMLInputElement>('[data-bookmark-end-id]');
      const time=ManualBookmarkPanel.parseTime(start?.value||'');
      const endTime=end?.value.trim()?ManualBookmarkPanel.parseTime(end.value):undefined;
      const duration=this.deps.duration?.()||Infinity;
      if(time===bookmark.time&&endTime===bookmark.endTime&&(time>=duration||(endTime!==undefined&&endTime>duration))){
        void this.session.rename(bookmark.id,field.value,this.deps.timestamp());return;
      }
      if(time===null||time>=duration||endTime===null||(endTime!==undefined&&(endTime<=time||endTime>duration))){
        const status=this.root.querySelector<HTMLElement>('[data-bookmark-status]');if(status)status.textContent='開始と終了を動画の長さ以内で指定してください。';return;
      }
      void this.session.update(bookmark.id,{time,...(endTime===undefined?{}:{endTime}),label:field.value},this.deps.timestamp());
    }else if(action==='add'){
      event.preventDefault();event.stopPropagation();
      const label=this.root.querySelector<HTMLInputElement>(
        'input[data-bookmark-label]')?.value||'';
      const time=this.deps.currentTime(),now=this.deps.timestamp(),
        newId=this.deps.newId(),videoId=this.last.videoId,
        submittedRevision=this.addDraftRevision;
      // The pure model validates time, ID, label and limit. Preserve the
      // draft on failure; only clear the text that was actually submitted.
      void this.session.add(newId,time,now,label).then(result=>{
        if(result.status!=='applied'||this.disposed||this.last.videoId!==videoId||
           this.addDraftRevision!==submittedRevision)return;
        const field=this.root.querySelector<HTMLInputElement>(
          'input[data-bookmark-label]');
        if(field?.value===label)field.value='';
      },()=>{/* A failed edit must leave the draft available for retry. */});
    }
  }

  private captureLibraryDrafts(container:HTMLElement=this.root):void {
    for(const row of container.querySelectorAll<HTMLElement>('[data-library-draft-key]')){
      const key=row.dataset.libraryDraftKey!;
      if(row.dataset.libraryDraftCommitted==='true'){this.libraryDrafts.delete(key);continue;}
      const fields=Array.from(row.querySelectorAll<HTMLInputElement>('input[data-library-start],input[data-library-end],input[data-library-name]'));
      if(!fields.some(field=>field.value!==field.defaultValue)){this.libraryDrafts.delete(key);continue;}
      const values:Record<string,string>={};
      for(const field of fields){const name=field.hasAttribute('data-library-name')?'name':field.hasAttribute('data-library-end')?'end':'start';values[name]=field.value;}
      this.libraryDrafts.set(key,{values,open:row.querySelector<HTMLDetailsElement>('.zw-bookmark-edit')?.open===true});
    }
  }
  private libraryButton(action:string,label:string,videoId?:string,id?:string):HTMLButtonElement {
    const button=this.root.ownerDocument.createElement('button');button.type='button';
    button.dataset.libraryAction=action;button.textContent=label;
    if(videoId)button.dataset.videoId=videoId;if(id)button.dataset.bookmarkId=id;return button;
  }
  private async loadLibrary():Promise<void> {
    const generation=++this.libraryGeneration,videoId=this.last.videoId;
    // 覚えている一覧があれば出したまま読み直し、届いたらその場で入れ替える
    if(this.libraryStatus!=='ready'){this.libraryStatus='loading';this.render(this.last);}
    else if(!this.root.querySelector('[data-library-groups]'))this.render(this.last);
    const current=()=>!this.disposed&&generation===this.libraryGeneration&&videoId===this.last.videoId&&this.library;
    try{
      const rows=await this.deps.loadLibrary?.()||[];
      if(!current())return;
      const shown=this.libraryStatus==='ready';
      this.libraryRows=[...rows].sort((a,b)=>b.updatedAt-a.updatedAt);this.libraryStatus='ready';
      if(shown)this.renderLibraryGroups();else this.render(this.last);
    }catch{
      if(!current())return;
      this.libraryStatus='error';this.render(this.last);return;
    }
    this.deps.refreshLibrary?.(this.libraryRows,rows=>{
      if(!current())return;
      this.libraryRows=rows;this.libraryStale=true;this.showStaleLibrary();
    });
  }
  /** 届いた情報を画面に出す。編集・保存の途中なら、終わるまで待つ。 */
  private showStaleLibrary():void {
    const groups=this.root.querySelector<HTMLElement>('[data-library-groups]');
    if(!this.libraryStale||!groups||this.libraryBusyRequest||groups.querySelector('.zw-bookmark-edit[open]'))return;
    const active=this.root.ownerDocument.activeElement as HTMLElement|null;
    const inside=active&&groups.contains(active)?active:null;
    const video=inside?.closest<HTMLElement>('[data-library-video]')?.dataset.libraryVideo;
    this.renderLibraryGroups();
    if(!inside||video===undefined)return;
    const group=Array.from(groups.querySelectorAll<HTMLElement>('[data-library-video]')).find(node=>node.dataset.libraryVideo===video);
    const same=Array.from(group?.querySelectorAll<HTMLElement>('button')||[]).find(node=>
      node.dataset.libraryAction===inside.dataset.libraryAction&&node.dataset.bookmarkId===inside.dataset.bookmarkId);
    (same||group?.querySelector<HTMLElement>('summary'))?.focus({preventScroll:true});
  }
  private libraryLook():string {return JSON.stringify([this.deps.libraryAppearance?.(),this.deps.repeatEnabled?.()]);}
  private libraryScroller():HTMLElement {return this.root.closest<HTMLElement>('.zenzaManualBookmarkDock')||this.root;}
  private libraryChoices():readonly LibrarySort[] {
    return this.deps.libraryAppearance?.().showStats===false?
      ManualBookmarkPanel.SORTS.filter(item=>!ManualBookmarkPanel.STATS.includes(item.key)):ManualBookmarkPanel.SORTS;
  }
  private librarySortOf():LibrarySort {return this.libraryChoices().find(item=>item.key===this.librarySort)||ManualBookmarkPanel.SORTS[0]!;}
  private saveLibraryPreference(key:'layout'|'sort',value:string):void {
    this.deps.saveLibraryPreference?.(key,value);
    // 押した側で画面を直すので、設定が変わった知らせでは作り直さない
    this.libraryDrawn=this.libraryLook();
  }
  private chooseLibrarySort(key:string,asc:boolean):void {
    this.librarySort=key;this.librarySortAsc=asc;
    this.saveLibraryPreference('sort',key+(asc?':asc':':desc'));
    this.updateLibraryControls();this.libraryResetScroll=true;this.renderLibraryGroups();
  }
  /** 配置・並べ替えの表示を、今の状態に合わせる。 */
  private updateLibraryControls():void {
    const region=this.root.querySelector<HTMLElement>('.zw-library');if(!region)return;
    const sort=this.librarySortOf(),unit=ManualBookmarkPanel.UNITS[sort.unit][this.librarySortAsc?1:0];
    region.dataset.layout=this.libraryLayout;
    for(const node of region.querySelectorAll<HTMLElement>('[data-library-action="layout"]'))
      node.setAttribute('aria-pressed',String(node.dataset.layout===this.libraryLayout));
    region.querySelector<HTMLSelectElement>('[data-library-sort]')!.value=sort.key;
    region.querySelector('[data-library-action="sort-direction"]')!.textContent=(this.librarySortAsc?'↑ ':'↓ ')+unit;
    for(const node of region.querySelectorAll<HTMLElement>('[data-library-action="sort"]')){
      const item=ManualBookmarkPanel.SORTS.find(choice=>choice.key===node.dataset.column)!,active=item.key===sort.key;
      node.textContent=item.label+(active?(this.librarySortAsc?' ▲':' ▼'):'');
      node.title=active?unit+'（押すと逆順）':item.label+'で並べ替え';
      node.setAttribute('aria-pressed',String(active));
    }
  }
  /** パネルの大きさに合わせて、操作の置き場所と列の数を決める。変わった時は true。 */
  private measureLibrary():boolean {
    const region=this.root.querySelector<HTMLElement>('.zw-library');if(!region)return false;
    const scroller=this.libraryScroller(),width=scroller.clientWidth,height=scroller.clientHeight;
    if(!width)return false;
    const layout=this.libraryLayout,arrange=layout==='side'&&width>=760&&height>=430?'side':'bar';
    const size=width>=940?'wide':width>=660?'mid':'narrow',list=width-(arrange==='side'?196:0)-16;
    const thumb=this.libraryNumber(this.deps.libraryAppearance?.().thumbnailWidth,144,64,240);
    const columns=layout==='side'?(list>=620?2:1):layout==='cards'?Math.max(2,Math.floor(list/Math.max(150,thumb*1.4))):1;
    const same=region.dataset.arrange===arrange&&region.dataset.size===size&&this.libraryColumns===columns;
    region.dataset.arrange=arrange;region.dataset.size=size;this.libraryColumns=columns;
    region.style.setProperty('--zw-library-columns',String(columns));
    return !same;
  }
  private libraryNumber(value:number|undefined,fallback:number,min:number,max:number):number {
    return Number.isFinite(value)?Math.min(max,Math.max(min,value!)):fallback;
  }
  /** 並べ方が変わっても、見ていた動画の近くを出し続ける。 */
  private arrangeLibrary(change:()=>void=()=>{}):void {
    const groups=this.root.querySelector<HTMLElement>('[data-library-groups]');if(!groups)return;
    const scroller=this.libraryScroller(),top=scroller.getBoundingClientRect().top+this.libraryInset();
    const first=scroller.scrollTop>0?Array.from(groups.querySelectorAll<HTMLElement>('[data-library-video]'))
      .find(node=>node.getBoundingClientRect().bottom>top)?.dataset.libraryVideo:undefined;
    change();this.measureLibrary();
    this.libraryResetScroll=true;this.renderLibraryGroups();
    const index=first===undefined?-1:this.libraryShown.findIndex(video=>video.videoId===first);
    if(index<=0)return;
    const scale=scroller.offsetHeight?scroller.getBoundingClientRect().height/scroller.offsetHeight:1;
    const start=(groups.getBoundingClientRect().top-scroller.getBoundingClientRect().top)/(scale||1)+scroller.scrollTop-this.libraryInset();
    const line=groups.offsetHeight/Math.max(1,Math.ceil(this.libraryShown.length/this.libraryColumns));
    scroller.scrollTop=start+Math.floor(index/this.libraryColumns)*line;
    // 高さは見込みなので、行の高さを測り終えて動かなくなるまで、実際の位置に合わせ直す
    for(let i=0,still=0;i<8&&still<2;i++){
      this.libraryVirtual?.refresh();
      const node=Array.from(groups.querySelectorAll<HTMLElement>('[data-library-video]')).find(row=>row.dataset.libraryVideo===first);
      const gap=node?(node.getBoundingClientRect().top-scroller.getBoundingClientRect().top)/(scale||1)-this.libraryInset():0;
      if(Math.abs(gap)<2)still++;else{still=0;scroller.scrollTop+=gap;}
    }
  }
  /** 一覧の上に重なったまま残る操作の高さ。 */
  private libraryInset():number {
    const region=this.root.querySelector<HTMLElement>('.zw-library');
    return region?.dataset.arrange==='side'?0:region?.querySelector<HTMLElement>('.zw-library-sticky-header')?.offsetHeight||0;
  }
  private renderLibrary():void {
    const doc=this.root.ownerDocument,region=doc.createElement('section'),scroller=this.libraryScroller();
    const appearance=this.deps.libraryAppearance?.();this.libraryDrawn=this.libraryLook();
    this.root.closest('.zenzaManualBookmarkDock')?.classList.add('zw-library-wide');
    scroller.style.setProperty('--zw-library-width',this.libraryNumber(appearance?.panelWidth,1100,320,1800)+'px');
    if(appearance?.layout)this.libraryLayout=ManualBookmarkPanel.LAYOUTS.find(item=>item.id===appearance.layout)?.id||'side';
    if(appearance?.sort){const [key,direction]=appearance.sort.split(':');this.librarySort=key!;this.librarySortAsc=direction==='asc';}
    region.className='zw-library';
    const sticky=doc.createElement('div');sticky.className='zw-library-sticky-header';region.append(sticky);
    // 一覧を広くするため、見出しと操作をまとめる。side では、これがそのまま左の列になる
    const bar=doc.createElement('div');bar.className='zw-library-bar';sticky.append(bar);
    const title=doc.createElement('h3');title.textContent='保存一覧';
    bar.append(this.libraryButton('back','← 今の動画へ'),title);
    const layouts=doc.createElement('div');layouts.className='zw-library-layouts';
    layouts.setAttribute('role','group');layouts.setAttribute('aria-label','一覧の配置');
    for(const item of ManualBookmarkPanel.LAYOUTS){
      const button=this.libraryButton('layout','');button.dataset.layout=item.id;
      button.title='配置: '+item.label;button.setAttribute('aria-label',button.title);
      const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),icon=doc.createElementNS('http://www.w3.org/2000/svg','path');
      svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');icon.setAttribute('d',item.icon);
      svg.append(icon);button.append(svg);layouts.append(button);
    }
    const search=doc.createElement('input');search.type='search';search.dataset.librarySearch='1';
    search.placeholder='動画名・しおり名で検索';search.setAttribute('aria-label',search.placeholder);search.value=this.librarySearch;
    const select=(label:string,choices:ReadonlyArray<readonly [string,string]>)=>{
      const node=doc.createElement('select');node.setAttribute('aria-label',label);
      for(const [value,text] of choices){const option=doc.createElement('option');option.value=value;option.textContent=text;node.append(option);}
      return node;
    };
    const filter=select('保存情報の種類',[['all','すべて'],['resume','ここまで見た'],['point','しおり'],['range','区間']]);
    filter.dataset.libraryFilter='1';filter.value=this.libraryFilter;
    const sort=select('並べ替え',this.libraryChoices().map(item=>[item.key,item.label] as const));sort.dataset.librarySort='1';
    const direction=this.libraryButton('sort-direction','');direction.title='向きを逆にする';
    const sorting=doc.createElement('div');sorting.className='zw-library-sort';sorting.append(sort,direction);
    const status=doc.createElement('p');status.dataset.libraryStatus='1';status.setAttribute('role','status');
    const toolbar=doc.createElement('div');toolbar.className='zw-library-search';toolbar.append(search,filter,sorting,status);sticky.append(toolbar);
    const actions=doc.createElement('div');actions.className='zw-library-actions';actions.append(layouts);bar.append(actions);
    this.disposeLibrarySend=this.deps.mountLibrarySend?.(actions,()=>this.libraryShown)??null;
    const columns=doc.createElement('div');columns.className='zw-library-columns';
    for(const key of ManualBookmarkPanel.COLUMNS){
      if(appearance?.showStats===false&&ManualBookmarkPanel.STATS.includes(key))continue;
      const button=this.libraryButton('sort','');button.className='zw-library-cell';button.dataset.column=key;columns.append(button);
    }
    sticky.append(columns);
    const list=doc.createElement('div');list.className='zw-library-list';region.append(list);
    if(this.libraryStatus==='loading')status.textContent='保存一覧を読み込んでいます…';
    if(this.libraryStatus==='error'){status.textContent='保存一覧を読み込めませんでした。';list.append(this.libraryButton('retry','再試行'));}
    const groups=doc.createElement('div');groups.dataset.libraryGroups='1';list.append(groups);
    // 編集を終えた時に、待たせていた情報を出す
    groups.addEventListener('focusout',()=>{setTimeout(()=>this.showStaleLibrary(),0);});
    this.root.replaceChildren(region);
    this.updateLibraryControls();this.measureLibrary();
    const Observer=doc.defaultView?.ResizeObserver;
    if(Observer){
      this.libraryResize=new Observer(()=>{if(this.visible&&this.measureLibrary())this.arrangeLibrary();});
      this.libraryResize.observe(scroller);
    }
    if(this.libraryStatus==='ready')this.renderLibraryGroups();
  }
  private renderLibraryGroups():void {
    const groups=this.root.querySelector<HTMLElement>('[data-library-groups]');if(!groups||this.disposed||this.libraryStatus!=='ready')return;
    this.libraryStale=false;
    this.captureLibraryDrafts();this.clearPreviews();const doc=this.root.ownerDocument;
    const appearance=this.deps.libraryAppearance?.();
    const thumbnail=this.libraryNumber(appearance?.thumbnailWidth,144,64,240),font=this.libraryNumber(appearance?.titleFontSize,15,11,20);
    const lines=Math.round(this.libraryNumber(appearance?.titleLines,1,1,3)),region=groups.closest<HTMLElement>('.zw-library')!;
    region.style.setProperty('--zw-video-thumb-width',thumbnail+'px');
    region.style.setProperty('--zw-library-title-size',font+'px');
    region.style.setProperty('--zw-library-title-lines',String(lines));
    region.dataset.thumbnails=String(appearance?.showVideoThumbnails!==false);
    const query=this.librarySearch.trim().toLocaleLowerCase(),filter=this.libraryFilter,sort=this.librarySortOf();
    const matching=ManualBookmarkPanel.sortLibrary(this.libraryRows,sort.key,this.librarySortAsc).map(video=>{
      const matches=[video.title,video.ownerName||'',video.videoId].some(text=>text.toLocaleLowerCase().includes(query));
      const automatic=video.automaticTime!==null&&(filter==='all'||filter==='resume')&&(matches||'ここまで見た'.includes(query));
      const bookmarks=video.bookmarks.filter(item=>(filter==='all'||filter===(item.endTime===undefined?'point':'range'))&&
        (matches||item.label.toLocaleLowerCase().includes(query))).sort((a,b)=>a.time-b.time);
      return {video,automatic,bookmarks};
    }).filter(item=>item.automatic||item.bookmarks.length);
    this.libraryShown=matching.map(item=>item.video);
    const videoCount=matching.length,count=matching.reduce((sum,item)=>sum+item.bookmarks.length+Number(item.automatic),0);
    if(!this.libraryVirtual){
      this.libraryVirtual=new ManualBookmarkVirtualList(groups,this.libraryScroller(),{
        key:line=>line.key,
        estimate:line=>{
          const layout=this.libraryLayout,scale=this.deps.libraryAppearance?.().showVideoThumbnails===false?0:9/16;
          const closed=layout==='cards'?230:layout==='table'?51:layout==='side'?94:Math.max(thumbnail*.78*scale,font*1.4*lines+42)+12;
          return line.items.reduce((sum,item)=>sum+(this.expandedVideos.has(item.video.videoId)?
            (item.bookmarks.length+Number(item.automatic))*90:0),closed);
        },
        render:line=>{
          const nodes=line.items.map(item=>this.renderLibraryGroup(item.video,item.automatic,item.bookmarks));
          if(this.libraryColumns===1)return nodes[0]!;
          const node=doc.createElement('div');node.className='zw-library-line';node.append(...nodes);return node;
        },
        release:node=>{if(this.library)this.captureLibraryDrafts(node);this.releaseVideoThumbnails(node);},
        pinned:node=>!!node.querySelector('[data-library-saving="true"]'),
        changed:()=>this.refreshPreviews(),
        inset:()=>this.libraryInset()
      });
    }
    const items:LibraryLine[]=[];
    for(let i=0;i<matching.length;i+=this.libraryColumns){
      // 高さは配置と列の数で変わるので、覚えた高さを使い回さない
      items.push({key:[this.libraryLayout,this.libraryColumns,matching[i]!.video.videoId].join('|'),items:matching.slice(i,i+this.libraryColumns)});
    }
    this.libraryVirtual.setActive(this.visible);
    this.libraryVirtual.setItems(items,this.libraryResetScroll);this.libraryResetScroll=false;
    const status=this.root.querySelector<HTMLElement>('[data-library-status]');
    if(status)status.textContent=videoCount+' 動画 · '+count+' 件 · '+sort.label+(sort.unit==='name'?'の':'が')+
      ManualBookmarkPanel.UNITS[sort.unit][this.librarySortAsc?1:0];
    if(!count){const empty=doc.createElement('p');empty.className='zw-library-empty';empty.textContent='該当する保存情報はありません';groups.append(empty);}
  }
  private releaseVideoThumbnails(container?:HTMLElement):void {
    for(const [host,release] of this.videoThumbnailLeases)if(!container||container.contains(host)){
      this.videoThumbnailLeases.delete(host);try{release();}catch{/* optional thumbnail */}
    }
  }
  private renderLibraryGroup(video:ManualBookmarkLibraryEntry,automatic:boolean,bookmarks:readonly ManualBookmark[]):HTMLElement {
      const doc=this.root.ownerDocument,appearance=this.deps.libraryAppearance?.();
      const group=doc.createElement('details');group.className='zw-library-group';group.dataset.libraryVideo=video.videoId;
      group.open=this.expandedVideos.has(video.videoId);
      const summary=doc.createElement('summary');
      if(appearance?.showVideoThumbnails!==false){
        const frame=this.libraryLink(video.videoId,'zw-library-thumbnail-frame'),host=doc.createElement('div');frame.setAttribute('aria-hidden','true');
        host.className='zw-library-thumbnail-host';frame.append(host);summary.append(frame);
        const length=ManualBookmarkPanel.lengthOf(video);
        const mark=(className:string,text:string,label='')=>{
          const node=doc.createElement('span');node.className=className;node.textContent=text;if(label)node.title=label;frame.append(node);return node;};
        if(video.liked)mark('zw-library-liked','♥','いいね済み');
        if(length)mark('zw-library-length',displayTime(length));
        if(length&&video.automaticTime!==null)mark('zw-library-progress','').style.width=Math.min(100,video.automaticTime/length*100)+'%';
        if(this.deps.createVideoThumbnail){try{this.videoThumbnailLeases.set(host,this.deps.createVideoThumbnail(host,video));}catch{host.textContent='画像なし';}}
        else if(video.thumbnailUrl){try{
          const url=new URL(video.thumbnailUrl);
          if(url.protocol==='https:'||url.protocol==='http:'){
            const image=doc.createElement('img');image.className='zw-library-thumbnail';image.alt='';
            image.setAttribute('loading','lazy');image.decoding='async';image.referrerPolicy='no-referrer';image.src=url.href;
            image.addEventListener('error',()=>{image.remove();host.textContent='画像なし';},{once:true});host.append(image);
          }
        }catch{/* invalid old URL */}}
      }
      const header=doc.createElement('span');header.className='zw-library-header';
      const title=this.libraryLink(video.videoId,'zw-library-title');title.textContent=video.title;title.title=video.title;header.append(title);
      const total=bookmarks.length+Number(automatic),stats=appearance?.showStats===false?null:this.libraryStats(video);
      const meta=doc.createElement('small');meta.textContent=[video.videoId===this.last.videoId?'再生中':'',this.libraryLayout==='table'?'':total+'件',
        video.unavailable?'見られない動画':'',video.ownerName||'',
        video.registeredAt&&this.libraryLayout!=='table'?'投稿 '+ManualBookmarkPanel.formatDay(video.registeredAt):''].filter(Boolean).join(' · ');
      if(meta.textContent)header.append(meta);
      const viewed=this.libraryLayout==='table'?null:this.viewedDate(video.viewedAt);
      if(viewed){viewed.title=viewed.textContent!;viewed.textContent=viewed.title.replace(/:\d\d$/,'');meta.append(' · ',viewed);}
      if(stats&&this.libraryLayout!=='list'&&this.libraryLayout!=='table')header.append(stats);
      header.append(this.libraryChips(video,automatic,bookmarks));
      summary.title='押すと、保存した位置をすべて出して編集できます';
      summary.append(header);
      if(stats&&this.libraryLayout==='list')summary.append(stats);
      if(this.libraryLayout==='table')summary.append(...this.libraryCells(video,total));
      group.append(summary);
      // A video's stored manual points are bounded to 100 by ManualBookmarkPolicy.
      // Keep one native details group and one outer scrollbar, without row pages.
      const body=doc.createElement('div');let materialized=false;
      const renderBody=()=>{
        const list=doc.createElement('ul');body.append(list);
        if(automatic)list.append(this.libraryRow(video,null));
        for(const item of bookmarks)list.append(this.libraryRow(video,item));
        materialized=true;
      };
      if(group.open){renderBody();group.append(body);}
      group.addEventListener('toggle',()=>{
        if(this.disposed||!group.isConnected)return;
        if(group.open){this.expandedVideos.add(video.videoId);if(!materialized)renderBody();group.append(body);}
        else{this.expandedVideos.delete(video.videoId);this.captureLibraryDrafts(body);body.remove();}
        this.libraryVirtual?.refresh();this.refreshPreviews();this.showStaleLibrary();
      });
      return group;
  }
  /** 右クリックで URL のコピーや新しいタブを選べるようにする。普通に押した時は、今まで通り行を開く・閉じる（onClick）。 */
  private libraryLink(videoId:string,className:string):HTMLAnchorElement {
    // noHoverMenu: 一覧のリンクの上に Zen ボタンなどを出さない。Tab キーでは行（summary）だけに止まる
    const node=this.root.ownerDocument.createElement('a');node.className=className+' noHoverMenu';node.dataset.libraryLink='1';
    node.href='https://www.nicovideo.jp/watch/'+encodeURIComponent(videoId);node.rel='noopener';node.tabIndex=-1;return node;
  }
  private libraryStats(video:ManualBookmarkLibraryEntry):HTMLElement|null {
    const node=this.root.ownerDocument.createElement('span');node.className='zw-library-stats';
    for(const [icon,label,value] of [['▶','再生',video.viewCount],['💬','コメント',video.commentCount],
      ['★','マイリスト',video.mylistCount],['♥','いいね',video.likeCount]] as const){
      if(value===undefined)continue;
      const item=this.root.ownerDocument.createElement('span');item.textContent=icon+' '+ManualBookmarkPanel.formatCount(value);
      item.title=label+' '+value.toLocaleString('ja-JP');node.append(item);
    }
    return node.childElementCount?node:null;
  }
  /** 表の数字の列。 */
  private libraryCells(video:ManualBookmarkLibraryEntry,total:number):HTMLElement[] {
    return ManualBookmarkPanel.COLUMNS.filter(key=>key!=='title'&&this.libraryChoices().some(item=>item.key===key)).map(key=>{
      const node=this.root.ownerDocument.createElement('span'),item=ManualBookmarkPanel.SORTS.find(sort=>sort.key===key)!;
      const value=key==='points'?total:item.value(video);
      node.className='zw-library-cell';node.dataset.column=key;
      if(typeof value==='number'){
        node.textContent=item.unit==='date'?ManualBookmarkPanel.formatDay(value):item.unit==='length'?displayTime(value):ManualBookmarkPanel.formatCount(value);
        node.title=item.label+' '+(item.unit==='date'?new Date(value).toLocaleString('ja-JP'):item.unit==='length'?node.textContent:value.toLocaleString('ja-JP'));
      }
      return node;
    });
  }
  /** 保存した位置へ、項目を開かずに飛べるボタン。 */
  private libraryChips(video:ManualBookmarkLibraryEntry,automatic:boolean,bookmarks:readonly ManualBookmark[]):HTMLElement {
    const doc=this.root.ownerDocument,node=doc.createElement('span');node.className='zw-library-chips';
    const points:Array<ManualBookmark|null>=[...(automatic?[null]:[]),...bookmarks],limit=this.libraryColumns>1||points.length>3?2:3;
    for(const item of points.slice(0,limit)){
      const time=item?.time??video.automaticTime!,label=item?.label||'ここまで見た';
      const button=this.libraryButton(item?'seek':'seek-auto','▶ '+displayTime(time)+' '+(item?label:'続き'),video.videoId,item?.id);
      button.title=label+'（'+displayTime(time)+(item?.endTime===undefined?'':' – '+displayTime(item.endTime))+'）から再生';
      button.disabled=time<0||!this.deps.openLibraryPosition;
      node.append(button);
    }
    if(points.length>limit){const rest=doc.createElement('span');rest.textContent='ほか '+(points.length-limit)+'件';node.append(rest);}
    return node;
  }
  private viewedDate(value:number|null|undefined):HTMLTimeElement|null {
    if(typeof value!=='number'||!Number.isFinite(value)||value<=0)return null;
    const date=new Date(value);if(!Number.isFinite(date.getTime()))return null;
    const time=this.root.ownerDocument.createElement('time');time.dataset.viewedAt='1';
    time.dateTime=date.toISOString();time.textContent='視聴 '+date.toLocaleString('ja-JP');return time;
  }
  private libraryRow(video:ManualBookmarkLibraryEntry,item:ManualBookmark|null):HTMLElement {
    const doc=this.root.ownerDocument,row=doc.createElement('li'),time=item?.time??video.automaticTime!;
    row.dataset.libraryRow='1';row.dataset.libraryDraftKey=JSON.stringify([video.videoId,item?.id??null]);
    const description=doc.createElement('span');description.textContent=(item?.label||'ここまで見た')+' · '+displayTime(time)+
      (item?.endTime===undefined?'':' – '+displayTime(item.endTime));
    const seek=this.libraryButton(item?'seek':'seek-auto',item?'ここから再生':'続きへ',video.videoId,item?.id);
    // Task1041: 終わりの位置でも押せるようにする（開く側が最初から再生する）
    seek.disabled=time<0||!this.deps.openLibraryPosition;
    row.append(this.preview(video.videoId,time),description,seek);
    if(item?.endTime!==undefined){const repeat=this.libraryButton('repeat','リピート',video.videoId,item.id);
      repeat.disabled=!this.deps.openLibraryPosition||this.deps.repeatEnabled?.()===false;row.append(repeat);}
    const edit=doc.createElement('details');edit.className='zw-bookmark-edit';const summary=doc.createElement('summary');summary.textContent='編集';edit.append(summary);
    if(item){const name=doc.createElement('input');name.dataset.libraryName='1';name.value=item.label;name.maxLength=80;name.setAttribute('aria-label','名前');edit.append(name);}
    const start=this.pointField('library-start',item?'開始':'保存位置',ManualBookmarkPanel.formatTime(time));
    start.querySelector('input')!.dataset.libraryStart='1';edit.append(start);
    if(item){const end=this.pointField('library-end','終了（任意）',item.endTime===undefined?'':ManualBookmarkPanel.formatTime(item.endTime));
      end.querySelector('input')!.dataset.libraryEnd='1';end.querySelector('input')!.placeholder='位置のみ';edit.append(end);}
    const save=this.libraryButton(item?'save':'save-auto','保存',video.videoId,item?.id);
    const remove=this.libraryButton(item?'delete':'delete-auto','削除',video.videoId,item?.id);
    save.disabled=item?!this.deps.editLibraryBookmark:!this.deps.editLibraryAutomatic;
    remove.disabled=item?!this.deps.deleteLibraryBookmark:!this.deps.deleteLibraryAutomatic;
    edit.append(save,remove);row.append(edit);
    const draft=this.libraryDrafts.get(row.dataset.libraryDraftKey!);
    for(const field of row.querySelectorAll<HTMLInputElement>('input')){
      field.defaultValue=field.value;
      const name=field.hasAttribute('data-library-name')?'name':field.hasAttribute('data-library-end')?'end':'start';
      if(draft?.values[name]!==undefined)field.value=draft.values[name]!;
    }
    if(draft)edit.open=draft.open;
    return row;
  }
  private libraryBusyRequest:{generation:number}|null=null;
  private async libraryAction(button:HTMLButtonElement):Promise<void> {
    if(this.disposed||button.disabled)return;
    const action=button.dataset.libraryAction;
    if(action==='back'){this.libraryDrafts.clear();this.library=false;this.libraryGeneration++;this.libraryBusyRequest=null;this.render(this.last);return;}
    if(action==='open'){this.libraryBusyRequest=null;this.library=true;this.libraryResetScroll=true;this.expandedVideos.add(this.last.videoId||'');await this.loadLibrary();return;}
    if(action==='retry'){await this.loadLibrary();return;}
    if(action==='layout'){
      const layout=ManualBookmarkPanel.LAYOUTS.find(item=>item.id===button.dataset.layout)!.id;
      if(layout===this.libraryLayout)return;
      this.arrangeLibrary(()=>{this.libraryLayout=layout;this.updateLibraryControls();});
      this.saveLibraryPreference('layout',layout);return;
    }
    // 同じ項目をもう一度押すと、向きを逆にする。題名だけは「あ」から始める
    if(action==='sort'){const key=button.dataset.column!;this.chooseLibrarySort(key,this.librarySortOf().key===key?!this.librarySortAsc:key==='title');return;}
    if(action==='sort-direction'){this.chooseLibrarySort(this.librarySortOf().key,!this.librarySortAsc);return;}
    // Saved rows carry their own video identity; browsing them requires no playable current video.
    if(!this.library)return;
    const video=this.libraryRows.find(v=>v.videoId===button.dataset.videoId);
    if(!video)return;
    const item=video.bookmarks.find(row=>row.id===button.dataset.bookmarkId);
    const time=item?.time??video.automaticTime;
    if(action==='seek'||action==='seek-auto'||action==='repeat'){
      if(time===null||time<0||(action==='repeat'&&time>=video.duration))return;
      if(action==='repeat'&&item?.endTime!==undefined&&video.videoId===this.last.videoId&&this.ownsVideo()){this.setRepeatRange(time,item.endTime);return;}
      this.libraryDrafts.clear();this.library=false;this.libraryGeneration++;this.render(this.last);
      this.deps.openLibraryPosition?.(video.videoId,time,action==='repeat'?item?.endTime:undefined);return;
    }
    if(this.libraryBusyRequest)return;
    const row=button.closest<HTMLElement>('[data-library-row]');if(!row)return;
    const a=ManualBookmarkPanel.parseTime(row.querySelector<HTMLInputElement>('[data-library-start]')?.value||'');
    const end=row.querySelector<HTMLInputElement>('[data-library-end]')?.value.trim()||'';
    const b=end?ManualBookmarkPanel.parseTime(end):undefined;
    const status=this.root.querySelector<HTMLElement>('[data-library-status]');
    if((action==='save'||action==='save-auto')&&(a===null||a>=video.duration||b===null||(b!==undefined&&(b<=a||b>video.duration)))){
      if(status)status.textContent='動画の長さ以内の時刻を入力してください。終了は開始より後にします。';return;
    }
    const generation=this.libraryGeneration,owner=this.last.videoId;
    const request={generation};this.libraryBusyRequest=request;row.dataset.librarySaving='true';
    const controls=Array.from(row.querySelectorAll<HTMLButtonElement>('button'));
    controls.forEach(control=>control.disabled=true);
    try{
      if(action==='save'&&item)await this.deps.editLibraryBookmark?.(video.videoId,item.id,
        {time:a!,...(b===undefined||b===null?{}:{endTime:b}),label:row.querySelector<HTMLInputElement>('[data-library-name]')?.value||''},video.duration);
      else if(action==='save-auto')await this.deps.editLibraryAutomatic?.(video.videoId,a!,video.duration);
      else if(action==='delete'&&item)await this.deps.deleteLibraryBookmark?.(video.videoId,item.id,video.duration);
      else if(action==='delete-auto')await this.deps.deleteLibraryAutomatic?.(video.videoId);
      else return;
      if(this.disposed||generation!==this.libraryGeneration||owner!==this.last.videoId||!this.library)return;
      row.dataset.libraryDraftCommitted='true';this.libraryDrafts.delete(row.dataset.libraryDraftKey!);
      await this.loadLibrary();
    }catch{
      if(!this.disposed&&generation===this.libraryGeneration&&owner===this.last.videoId&&status?.isConnected)
        status.textContent='保存できませんでした。入力は残っています。再度お試しください。';
    }finally{
      delete row.dataset.librarySaving;
      if(this.libraryBusyRequest===request)this.libraryBusyRequest=null;
      this.libraryVirtual?.refresh();
      if(row.isConnected)controls.forEach(control=>control.disabled=false);
      this.showStaleLibrary();
    }
  }

  dispose():void{
    if(this.disposed)return;
    this.loop=null;this.deps.repeatState?.(false);this.deps.onRepeatRangeChange?.(null);this.clearPreviews();this.libraryDrafts.clear();this.libraryGeneration++;
    this.disposeLibrarySend?.();this.disposeLibrarySend=null;
    this.libraryResize?.disconnect();this.libraryResize=null;
    this.libraryVirtual?.dispose();this.libraryVirtual=null;this.releaseVideoThumbnails();this.libraryDrafts.clear();
    this.disposed=true;this.pointGeneration++;this.pointBusyRequest=null;this.unsubscribe();
    this.root.removeEventListener('keydown',this.keyHandler);
    this.root.removeEventListener('click',this.clickHandler);
    this.root.removeEventListener('input',this.inputHandler);
    this.root.removeEventListener('change',this.changeHandler);
    this.root.replaceChildren();
  }
}
