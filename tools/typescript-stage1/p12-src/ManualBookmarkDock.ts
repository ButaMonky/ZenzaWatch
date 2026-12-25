/**
 * A closed-by-default floating manual-bookmark panel with a static heading.
 * Its hidden lifecycle home remains in the existing info tab; native
 * seek range, automatic markers, thumbnails and scene-search remain untouched.
 */
import {ManualBookmarkPanel} from './ManualBookmarkPanel.ts';
import type {ManualBookmarkPanelDependencies} from './ManualBookmarkPanel.ts';
import {ManualBookmarkSession} from './ManualBookmarkSession.ts';
import type {ManualBookmarkActionResult} from './ManualBookmarkSession.ts';

const contentSelector=
  '.zenzaWatchVideoInfoPanel .tabs.videoInfoTab .zenzaWatchVideoInfoPanelContent';
export class ManualBookmarkDock {
  private readonly node:HTMLElement;
  private panel:ManualBookmarkPanel|undefined;
  private readonly session:ManualBookmarkSession;
  private readonly deps:ManualBookmarkPanelDependencies;
  private unsubscribeMarkers:(()=>void)|undefined;
  private panelEvents?:AbortController;
  private openEvents?:AbortController;
  private disposed=false;
  private host:HTMLElement|null=null;
  private readonly home:HTMLElement;
  private resizeObserver:ResizeObserver|null=null;
  private layoutObserver:MutationObserver|null=null;
  private bottomReference:HTMLElement|null=null;
  private observedLayout=new Set<HTMLElement>();
  private observeLayoutChain(start:HTMLElement|null):void {
    for(let node=start;node;node=node.parentElement)if(!this.observedLayout.has(node)){
      this.observedLayout.add(node);this.layoutObserver?.observe(node,{attributes:true,attributeFilter:['class','style','hidden']});
    }
  }
  /**
   * 幅の広いパネルを置ける左右の範囲（host の中での位置）。
   * 「中」「大」ではプレイヤーと情報パネルを合わせた幅にそろえ、ほかの画面モードでは画面の端まで使う。
   */
  static playerSpan(host:HTMLElement):{left:number;right:number} {
    const doc=host.ownerDocument,win=doc.defaultView,box=host.getBoundingClientRect();
    const scale=box.width&&host.offsetWidth?box.width/host.offsetWidth:1;
    const origin=box.left+(host.clientLeft-host.scrollLeft)*scale;
    let left=origin+8,right=Math.max((win?.innerWidth||0)-8,origin+280);
    const floating=['zenzaScreenMode_normal','zenzaScreenMode_big'].some(name=>doc.body.classList.contains(name));
    const player=floating&&!doc.fullscreenElement?host.closest('.zenzaVideoPlayerDialogInner')?.getBoundingClientRect():undefined;
    if(player?.width){left=Math.max(8,player.left);right=Math.min(right,player.right);}
    return {left:(left-origin)/scale,right:(right-origin)/scale};
  }
  private position():void {
    if(!this.floating||!this.host)return;
    const host=this.host.getBoundingClientRect(),trigger=this.trigger?.getBoundingClientRect();
    const scaleX=host.width&&(this.host.offsetWidth||this.host.clientWidth)?host.width/(this.host.offsetWidth||this.host.clientWidth):1;
    const scaleY=host.height&&(this.host.offsetHeight||this.host.clientHeight)?host.height/(this.host.offsetHeight||this.host.clientHeight):1;
    const width=this.host.clientWidth||host.width,height=this.host.clientHeight||host.height;
    const win=this.node.ownerDocument.defaultView;
    const viewportHeight=win?.innerHeight||host.bottom;
    const anchor=this.host.querySelector<HTMLElement>('.commentHistorySwitch')||this.node.ownerDocument.querySelector<HTMLElement>('.commentHistorySwitch');
    if(anchor!==this.bottomReference){
      if(this.bottomReference)this.resizeObserver?.unobserve?.(this.bottomReference);
      this.bottomReference=anchor;
      if(anchor){this.resizeObserver?.observe(anchor);this.observeLayoutChain(anchor);
        if(anchor.parentElement)this.layoutObserver?.observe(anchor.parentElement,{attributes:true,childList:true,attributeFilter:['class','style','hidden']});}
    }
    const anchorRect=anchor?.getBoundingClientRect();
    const reference=anchorRect&&anchorRect.width>0&&anchorRect.height>0?anchorRect:undefined;
    // Same viewport baseline as CommentHistoryPanel; only convert coordinates.
    const viewportBottom=Math.max(16,Math.min(viewportHeight-120,reference?viewportHeight-reference.top+10:50));
    const targetBottom=viewportHeight-viewportBottom;
    const originLeft=host.left+(this.host.clientLeft-this.host.scrollLeft)*scaleX;
    const originBottom=host.top+(this.host.clientTop+height-this.host.scrollTop)*scaleY;
    // 保存一覧は、プレイヤーの右の情報パネルに重ねてでも広げる
    const wide=this.node.classList.contains('zw-library-wide');
    const span=wide?ManualBookmarkDock.playerSpan(this.host):{left:12,right:width-12};
    this.node.style.setProperty('--zw-library-room',span.right-span.left+'px');
    const panelWidth=this.node.offsetWidth||Math.min(wide?1100:400,span.right-span.left);
    this.node.style.left=Math.max(span.left,Math.min(((trigger?.left??originLeft+12*scaleX)-originLeft)/scaleX,span.right-panelWidth))+'px';
    this.node.style.right='auto';this.node.style.top='auto';
    this.node.style.bottom=(originBottom-targetBottom)/scaleY+'px';
    // Keep natural panel size. Restrict only the space available above its bottom.
    // 保存一覧は、通知履歴や「いいね・視聴の記録」と同じ高さにそろえる
    this.node.style.maxHeight=Math.max(1,wide?(targetBottom-Math.max(16,host.top+16))/scaleY:Math.min(height-24,(targetBottom-16)/scaleY))+'px';
    // 一覧の本数で高さが変わると操作の場所が動くので、保存一覧だけは高さを決めておく
    this.node.style.height=wide?this.node.style.maxHeight:'';
    this.node.style.setProperty('--zw-library-view',this.node.style.maxHeight);
    this.node.style.transformOrigin='left bottom';
  }
  private trigger:HTMLElement|null=null;
  private floating=false;
  private closing=false;
  private animation:Animation|null=null;
  private cancelAnimation():void {
    if(this.animation){this.animation.onfinish=null;this.animation.cancel();this.animation=null;}
  }
  private animate(open:boolean,done:()=>void=()=>{}):void {
    this.cancelAnimation();
    const win=this.node.ownerDocument.defaultView;
    if(typeof this.node.animate!=='function'||win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches){done();return;}
    const frames=open?
      [{opacity:0,transform:'translate(12px,18px) scale(.86)'},{opacity:1,transform:'none'}]:
      [{opacity:1,transform:'none'},{opacity:0,transform:'translate(8px,12px) scale(.92)'}];
    try {
      const animation=this.animation=this.node.animate(frames,{duration:open?220:160,easing:open?'cubic-bezier(.2,.9,.3,1.15)':'ease-in',fill:'both'});
      animation.onfinish=()=>{if(this.animation!==animation)return;this.cancelAnimation();done();};
    }catch {this.cancelAnimation();done();}
  }
  toggle(host:HTMLElement,trigger?:HTMLElement|null):void {
    if(this.disposed)return;
    if(this.floating&&!this.closing){this.close();return;}
    const panel=this.ensurePanel();
    this.cancelAnimation();this.closing=false;this.node.inert=false;
    this.resizeObserver?.disconnect();this.layoutObserver?.disconnect();this.observedLayout.clear();this.bottomReference=null;
    this.host=host;this.trigger=trigger||null;this.floating=true;
    this.watchOpenPanel();
    this.resizeObserver?.observe(this.node);this.resizeObserver?.observe(host);
    if(this.trigger)this.resizeObserver?.observe(this.trigger);
    this.observeLayoutChain(host);this.observeLayoutChain(this.trigger);
    host.append(this.node);this.node.hidden=false;this.node.classList.add('zw-points-floating');
    panel.refreshPreferences();panel.setVisible(true);this.trigger?.setAttribute('aria-expanded','true');
    this.position();
    // Refresh shared IndexedDB only on explicit reopen, without polling.
    void this.session.refreshIfIdle();
    this.node.querySelector<HTMLElement>('.zw-points-heading')?.focus({preventScroll:true});
    this.animate(true);
  }
  close(restoreFocus=true):void {
    if(this.disposed||this.closing)return;
    this.panel?.setVisible(false);
    this.openEvents?.abort();
    if(this.floating){
      this.closing=true;this.node.inert=true;
      this.trigger?.setAttribute('aria-expanded','false');
      if(restoreFocus&&this.trigger?.isConnected)this.trigger.focus({preventScroll:true});
      this.animate(false,()=>{
        this.node.hidden=true;this.node.inert=false;
        this.node.classList.remove('zw-points-floating');this.home.append(this.node);
        this.floating=false;this.closing=false;this.resizeObserver?.disconnect();this.layoutObserver?.disconnect();this.observedLayout.clear();this.bottomReference=null;
      });
    }else{this.node.hidden=true;}
  }
  get bookmarkStatus():string{return this.session.snapshot.status;}
  get bookmarkNeedsReload():boolean{return this.session.needsLoadRetry;}
  get isRepeating():boolean{return this.panel?.isRepeating??false;}
  setRepeatRange(a:number,b:number,activate=true):boolean {return !this.disposed&&this.ensurePanel().setRepeatRange(a,b,activate);}
  repeatAtEnd():boolean {return this.panel?.repeatAtEnd()??false;}
  stopUnresponsiveRepeat():void {this.panel?.stopUnresponsiveRepeat();}
  acknowledgeLoopSeek(time:number):void {this.panel?.acknowledgeLoopSeek(time);}
  refreshPreferences():void {this.panel?.refreshPreferences();}
  tick(time:number,paused:boolean,seeking:boolean):boolean {
    return this.panel?.tick(time,paused,seeking)??false;
  }
  private constructor(target:HTMLElement,session:ManualBookmarkSession,
    deps:ManualBookmarkPanelDependencies) {
    this.session=session;this.home=target;this.deps=deps;
    const doc=target.ownerDocument;
    const node=this.node=doc.createElement('section');
    node.setAttribute('role','dialog');node.setAttribute('aria-label','しおり・ABリピート');
    node.className='zenzaManualBookmarkDock';node.hidden=true;
    node.dataset.bookmarkOwner='manual';
    const series=target.querySelector(':scope > .seriesList');
    target.insertBefore(node,series||null);
    try {
      if(deps.onBookmarksChange)this.unsubscribeMarkers=session.subscribe(deps.onBookmarksChange);
    } catch(error) {node.remove();throw error;}
  }
  private ensurePanel():ManualBookmarkPanel {
    if(this.panel)return this.panel;
    const node=this.node,doc=node.ownerDocument;
    const summary=doc.createElement('h2');summary.className='zw-points-heading';summary.tabIndex=-1;
    summary.textContent='しおり・ABリピート';
    node.append(summary);
    const root=doc.createElement('section');
    root.className='zenzaManualBookmarkDockContent';
    node.append(root);
    const style=doc.createElement('style');
    style.textContent=ManualBookmarkDock.styles;
    node.append(style);
    this.unsubscribeMarkers?.();
    this.unsubscribeMarkers=undefined;
    try {
      this.panel=new ManualBookmarkPanel(root,this.session,this.deps);
      this.panel.setVisible(false);
    } catch(error) {
      this.panel?.dispose();
      this.panel=undefined;
      node.replaceChildren();
      if(this.deps.onBookmarksChange)this.unsubscribeMarkers=this.session.subscribe(this.deps.onBookmarksChange);
      throw error;
    }
    this.panelEvents=new doc.defaultView!.AbortController();
    const options={signal:this.panelEvents.signal};
    // All keyboard interaction within this dedicated dock belongs to its
    // summary, buttons and text fields, not the video's global shortcuts.
    // Stop bubbling (never preventDefault) without touching native seek keys.
    const keyHandler=(event:KeyboardEvent)=>{
      event.stopPropagation();
      if(event.type==='keydown'&&event.key==='Escape'){event.preventDefault();this.close();}
    };
    node.addEventListener('keydown',keyHandler,options);
    node.addEventListener('keyup',keyHandler,options);
    // Floating placement makes the player container an ancestor. Its click
    // handler cancels default actions, including details/summary and checkboxes.
    // Keep dock clicks here without cancelling their native default actions.
    node.addEventListener('click',event=>event.stopPropagation(),options);
    return this.panel;
  }
  private watchOpenPanel():void {
    this.openEvents?.abort();
    const doc=this.node.ownerDocument,win=doc.defaultView!;
    this.openEvents=new win.AbortController();
    const options={signal:this.openEvents.signal},capture={...options,capture:true};
    const position=()=>this.position();
    doc.addEventListener('scroll',event=>{
      if(event.target instanceof win.Node&&this.node.contains(event.target))return;
      position();
    },capture);
    doc.addEventListener('fullscreenchange',position,options);
    doc.addEventListener('webkitfullscreenchange',position,options);
    doc.addEventListener('transitionend',event=>{
      if(this.observedLayout.has(event.target as HTMLElement))position();
    },capture);
    win.addEventListener('resize',position,options);
    if(win.MutationObserver)this.layoutObserver??=new win.MutationObserver(position);
    if(win.ResizeObserver)this.resizeObserver??=new win.ResizeObserver(position);
    // When another tab was editing the same video, a visible open Dock
    // checks the latest record. Broadcast no video IDs or bookmark content.
    doc.addEventListener('visibilitychange',()=>{
      if(this.disposed||this.node.hidden||
         doc.visibilityState!=='visible')return;
      void this.session.refreshIfIdle();
    },options);
    const outside=(event:Event)=>{
      if(this.disposed||this.node.hidden)return;
      const path=event.composedPath();
      if(path.includes(this.node)||(this.trigger&&path.includes(this.trigger)))return;
      this.close(false);
    };
    doc.addEventListener('pointerdown',outside,capture);
    doc.addEventListener('click',outside,capture);
  }
  static mount(host:HTMLElement,session:ManualBookmarkSession,
    deps:ManualBookmarkPanelDependencies):ManualBookmarkDock {
    const target=host?.querySelector<HTMLElement>(contentSelector);
    if(!target)throw new Error('Manual bookmark info-tab mount missing');
    if(target.querySelector(':scope > .zenzaManualBookmarkDock')){
      throw new Error('Manual bookmark dock already owned');
    }
    return new ManualBookmarkDock(target,session,deps);
  }
  get element():HTMLElement{return this.node;}
  activate(videoId:string,duration:number):Promise<ManualBookmarkActionResult>{
    if(this.disposed)throw new Error('Manual bookmark dock disposed');
    return this.session.activate(videoId,duration);
  }
  deactivate():void{
    if(this.disposed)return;
    this.cancelAnimation();this.closing=false;this.node.hidden=true;this.node.inert=false;
    if(this.floating){this.node.classList.remove('zw-points-floating');this.home.append(this.node);this.floating=false;}
    this.openEvents?.abort();
    this.resizeObserver?.disconnect();this.layoutObserver?.disconnect();this.observedLayout.clear();this.bottomReference=null;this.trigger?.setAttribute('aria-expanded','false');this.panel?.setVisible(false);this.session.deactivate();
  }
  private static readonly styles=`
    .zenzaManualBookmarkDock[hidden]{display:none!important}
    .zenzaManualBookmarkDock{position:relative;color-scheme:dark;box-sizing:border-box;color:#e9edf5;background:#171e2a;border:1px solid #455066;border-radius:12px;font:13px/1.6 system-ui,sans-serif;text-align:left;overflow:hidden;isolation:isolate}
    .zenzaManualBookmarkDock>.zw-points-heading{margin:0;padding:10px 14px;font-size:inherit;font-weight:700;color:#f4f7ff}
    .zenzaManualBookmarkDock:not([hidden]){overflow:auto}
    .zenzaManualBookmarkDock.zw-points-floating{position:absolute;z-index:150000;right:12px;bottom:64px;width:400px;transition:width .18s ease;max-width:calc(100% - 24px);max-height:calc(100% - 88px);box-shadow:0 12px 48px #000a;overscroll-behavior:contain}
    .zenzaManualBookmarkDockContent{padding:0 14px 10px}
    .zenzaManualBookmarkDock:not(.zw-library-wide)>.zw-points-heading{padding-right:104px}
    .zenzaManualBookmarkDock:not(.zw-library-wide) .zw-library-nav{position:absolute;right:12px;top:5px;margin:0;padding:4px 9px;font-size:12px}
    .zenzaManualBookmarkDock .zw-point-section[data-point-section="repeat"]{margin-top:0;padding-top:0;border-top:0}
    .zenzaManualBookmarkDock [data-point-section="repeat"]>h3{display:none}
    .zenzaManualBookmarkDock [data-point-section="repeat"]>[data-point-status]{margin:3px 0 8px}
    .zenzaManualBookmarkDock [data-point-section="repeat"]>button{width:calc((100% - 12px)/3);margin:6px 4px 3px 0;padding:5px 3px;font-size:12px;vertical-align:top}
    .zenzaManualBookmarkDock [data-point-section="repeat"]>.zw-point-range{margin:8px 0}
    .zenzaManualBookmarkDock h3{font-size:13px;margin:12px 0 8px;color:#f4f7ff;letter-spacing:.02em}
    .zenzaManualBookmarkDock p{margin:5px 0 10px;color:#aebbd1;font-size:12px}
    .zenzaManualBookmarkDock button,.zenzaManualBookmarkDock input{box-sizing:border-box;font:inherit;line-height:1.4;border-radius:6px;min-height:32px;margin:3px 5px 3px 0}
    .zenzaManualBookmarkDock button{background:#303c51;color:#f4f7ff;border:1px solid #53627b;padding:6px 10px;cursor:pointer}
    .zenzaManualBookmarkDock button:hover{background:#435574}
    .zenzaManualBookmarkDock button:disabled{opacity:.45;cursor:default}
    .zenzaManualBookmarkDock button:focus-visible,.zenzaManualBookmarkDock input:focus-visible,.zenzaManualBookmarkDock summary:focus-visible{outline:2px solid #8ecbff;outline-offset:2px}
    .zenzaManualBookmarkDock input{background:#101722;color:#fff;border:1px solid #53627b;padding:6px 8px;max-width:100%}
    .zenzaManualBookmarkDock label{display:inline-flex;align-items:center;gap:8px;color:#cad5e8}
    .zenzaManualBookmarkDock input[data-point-field]{width:88px;font-variant-numeric:tabular-nums}
    .zenzaManualBookmarkDock input[data-bookmark-label]{width:calc(100% - 2px)}
    .zenzaManualBookmarkDock button[data-bookmark-action="add"]{width:100%;background:#286b91;border-color:#66b8e0;margin-bottom:8px;font-weight:700}
    .zenzaManualBookmarkDock ul{list-style:none;padding:0;margin:6px 0}
    .zenzaManualBookmarkDock li{padding:8px 0;border-top:1px solid #354056;display:flex;align-items:center;gap:4px;flex-wrap:wrap}
    .zenzaManualBookmarkDock li>span{display:block;flex:1 1 55%;overflow-wrap:anywhere;color:#e4edff;font-variant-numeric:tabular-nums}
    .zenzaManualBookmarkDock input[data-bookmark-rename-id]{width:130px;flex:1 1 100px}
    .zenzaManualBookmarkDock .zw-point-section{border-top:1px solid #354056;margin-top:12px;padding-top:2px}
    .zenzaManualBookmarkDock .zw-point-section:first-child{border-top:0;margin-top:0}
    .zenzaManualBookmarkDock .zw-point-range-inputs{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:start;gap:10px}
    .zenzaManualBookmarkDock .zw-point-range{height:6px;border-radius:3px;background:#354056;position:relative;margin:12px 0;overflow:hidden}
    .zenzaManualBookmarkDock .zw-point-range span{position:absolute;height:100%;background:#6ed9bc}
    .zenzaManualBookmarkDock button[aria-pressed="true"]{background:#245f52;border-color:#6ed9bc}
    .zenzaManualBookmarkDock .zw-point-tabs{display:flex;gap:4px;position:sticky;top:0;background:#171e2a;padding:4px 0 8px;z-index:1}
    .zenzaManualBookmarkDock .zw-point-tabs button{flex:1;padding:6px 3px;font-size:12px;margin:0;white-space:nowrap}
    .zenzaManualBookmarkDock [data-point-section][hidden]{display:none}
    .zenzaManualBookmarkDock .zw-bookmark-edit{flex:1 1 100%;border:0;background:transparent}
    .zenzaManualBookmarkDock .zw-bookmark-edit summary{font-size:11px;padding:2px 0;color:#aebbd1}
    .zenzaManualBookmarkDock small{display:block;color:#aebbd1;font-size:11px;line-height:1.6}
    .zenzaManualBookmarkDock [hidden]{display:none!important}
    .zenzaManualBookmarkDock .zw-scene-preview{flex:none;width:80px;aspect-ratio:16/9;background:#253346;color:#b9c9d9;border-radius:4px;display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:11px}
    .zenzaManualBookmarkDock .zw-scene-preview img,.zenzaManualBookmarkDock .zw-scene-preview canvas{width:100%;height:100%;object-fit:cover}
    .zenzaManualBookmarkDock li>span{flex:1 1 80px}
    .zenzaManualBookmarkDock .zw-point-line{display:flex;align-items:center;gap:8px;margin:10px 0}
    .zenzaManualBookmarkDock .zw-point-line>span{flex:1}
    .zenzaManualBookmarkDock .zw-auto-setting{display:flex;margin-top:10px}
    .zenzaManualBookmarkDock input[type=checkbox]{width:16px;height:16px;min-height:0;accent-color:#6ed9bc}
    .zenzaManualBookmarkDock .zw-automatic-edit summary,.zenzaManualBookmarkDock .zw-bookmark-edit summary{cursor:pointer}
    .zenzaManualBookmarkDock .zw-bookmark-edit[open],.zenzaManualBookmarkDock .zw-automatic-edit[open]{animation:zw-bookmark-reveal .14s ease}
    .zenzaManualBookmarkDock .zw-library-nav{display:block;margin-left:auto}
    .zenzaManualBookmarkDock select{background:#101722;color:#f4f7ff;border:1px solid #53627b;border-radius:5px;padding:6px;font:inherit}
    .zenzaManualBookmarkDock.zw-library-wide.zw-points-floating{width:min(var(--zw-library-width,1100px),var(--zw-library-room,calc(100% - 24px)));max-width:none;box-sizing:border-box;transition:none}
    .zenzaManualBookmarkDock.zw-library-wide:not([hidden]){overflow:hidden auto}
    .zenzaManualBookmarkDock.zw-library-wide>.zw-points-heading{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%)}
    .zenzaManualBookmarkDock.zw-library-wide>.zenzaManualBookmarkDockContent{padding:0}
    .zenzaManualBookmarkDock .zw-library-virtual-item{display:flow-root}
    .zenzaManualBookmarkDock .zw-library-thumbnail-frame{position:relative;display:block;text-decoration:none;flex:none;width:calc(var(--zw-video-thumb-width,144px)*.78);aspect-ratio:16/9;border-radius:4px;overflow:hidden;background:#253346}
    .zenzaManualBookmarkDock .zw-library-thumbnail-host{width:100%;height:100%;overflow:hidden;display:flex;align-items:center;justify-content:center;color:#b9c9d9;font-size:12px;line-height:1.4}
    .zenzaManualBookmarkDock .zw-library-thumbnail-host :is(.zw-library-thumbnail-image,.zw-library-thumbnail){display:block;width:100%;height:100%;object-fit:cover}
    .zenzaManualBookmarkDock .zw-library-thumbnail-frame>span{position:absolute;z-index:1;padding:0 4px;border-radius:3px;background:#000b;color:#fff;font-size:10px;font-weight:400;line-height:1.5}
    .zenzaManualBookmarkDock .zw-library-length{right:3px;bottom:4px}
    .zenzaManualBookmarkDock .zw-library-thumbnail-frame>.zw-library-liked{left:3px;top:3px;font-size:12px;line-height:1.35;color:#ff6b8f}
    .zenzaManualBookmarkDock .zw-library-thumbnail-frame>.zw-library-progress{left:0;bottom:0;height:3px;padding:0;border-radius:0;background:#ff5470}
    .zenzaManualBookmarkDock .zw-library-group{min-width:0;border-bottom:1px solid #283246}
    .zenzaManualBookmarkDock .zw-library-group>summary{position:relative;display:flex;align-items:center;gap:9px;min-width:0;padding:6px 10px;cursor:pointer;list-style:none}
    .zenzaManualBookmarkDock .zw-library-group>summary:hover{background:#1e2736}
    .zenzaManualBookmarkDock .zw-library-group>summary::before{content:'▸';flex:none;width:.8em;color:#aebbd1}
    .zenzaManualBookmarkDock .zw-library-group[open]>summary::before{content:'▾'}
    .zenzaManualBookmarkDock .zw-library-group>summary::-webkit-details-marker{display:none}
    .zenzaManualBookmarkDock .zw-library-group>div{padding:0 12px 8px}
    .zenzaManualBookmarkDock .zw-library-header{display:block;min-width:0;flex:1 1 0}
    .zenzaManualBookmarkDock .zw-library-title{text-decoration:none;font-size:var(--zw-library-title-size,15px);font-weight:700;line-height:1.4;color:#f3f6fc;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--zw-library-title-lines,1);overflow:hidden;overflow-wrap:anywhere}
    .zenzaManualBookmarkDock .zw-library-group[open] .zw-library-title{display:block;-webkit-line-clamp:unset;overflow:visible}
    .zenzaManualBookmarkDock .zw-library-header>small{font-size:12px;line-height:1.5;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
    .zenzaManualBookmarkDock .zw-library-header time[data-viewed-at]{display:inline;font-size:inherit}
    .zenzaManualBookmarkDock .zw-library-stats{display:flex;flex-wrap:wrap;gap:0 9px;font-size:12px;line-height:1.5;font-variant-numeric:tabular-nums;color:#cdd7e8}
    .zenzaManualBookmarkDock .zw-library-stats>span{white-space:nowrap}
    .zenzaManualBookmarkDock .zw-library-group>summary>.zw-library-stats{display:grid;grid-template-columns:76px 72px;flex:none}
    .zenzaManualBookmarkDock .zw-library-chips{display:flex;flex-wrap:wrap;align-items:center;gap:3px 5px;margin-top:2px;font-size:12px;color:#aebbd1}
    .zenzaManualBookmarkDock .zw-library-group[open] .zw-library-chips{display:none}
    .zenzaManualBookmarkDock .zw-library-chips>button{flex:0 1 auto;min-width:0;max-width:100%;min-height:22px;margin:0;padding:0 7px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:12px;font-weight:400;line-height:20px}
    .zenzaManualBookmarkDock .zw-library-chips>span{flex:none}
    .zenzaManualBookmarkDock .zw-library-empty{padding:24px 16px;text-align:center}
    .zenzaManualBookmarkDock .zw-library-cell{box-sizing:border-box;flex:none;width:68px;text-align:right;font-size:12px;font-variant-numeric:tabular-nums}
    .zenzaManualBookmarkDock .zw-library-cell[data-column=length]{width:56px}
    .zenzaManualBookmarkDock .zw-library[data-layout=table] .zw-library-group>summary>.zw-library-cell{font-size:13px;color:#cdd7e8}
    .zenzaManualBookmarkDock .zw-library .zw-library-sticky-header{position:sticky;top:0;z-index:3;background:#1b2331;border-bottom:1px solid #354056}
    .zenzaManualBookmarkDock .zw-library .zw-library-sticky-header :is(button,input,select){margin:0;min-height:28px;padding:3px 9px;font-size:13px;border-radius:5px}
    .zenzaManualBookmarkDock .zw-library .zw-library-bar{display:flex;align-items:center;gap:8px;padding:5px 10px 0}
    .zenzaManualBookmarkDock .zw-library .zw-library-bar>h3{margin:0;white-space:nowrap}
    .zenzaManualBookmarkDock .zw-library .zw-library-actions{display:flex;align-items:center;gap:8px;margin-left:auto}
    .zenzaManualBookmarkDock .zw-library .zw-library-layouts{display:flex}
    .zenzaManualBookmarkDock .zw-library .zw-library-layouts>button{display:grid;place-items:center;padding:4px 6px;border-radius:0;margin-left:-1px;color:#b7c2d6}
    .zenzaManualBookmarkDock .zw-library .zw-library-layouts>button:first-child{border-radius:5px 0 0 5px;margin-left:0}
    .zenzaManualBookmarkDock .zw-library .zw-library-layouts>button:last-child{border-radius:0 5px 5px 0}
    .zenzaManualBookmarkDock .zw-library .zw-library-layouts>button[aria-pressed=true]{background:#2f6fae;border-color:#5a9bdc;color:#fff}
    .zenzaManualBookmarkDock .zw-library .zw-library-layouts svg{display:block;width:15px;height:16px;fill:currentColor}
    .zenzaManualBookmarkDock .zw-library .zw-library-search{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:5px 10px}
    .zenzaManualBookmarkDock .zw-library .zw-library-search>input{flex:1 1 140px;min-width:90px}
    .zenzaManualBookmarkDock .zw-library .zw-library-search>p{flex:none;margin:0;font-size:11px}
    .zenzaManualBookmarkDock .zw-library .zw-library-sort{display:flex;gap:4px}
    .zenzaManualBookmarkDock .zw-library .zw-library-sort>button{white-space:nowrap}
    .zenzaManualBookmarkDock .zw-library .zw-library-columns{display:none;gap:9px;padding:0 10px}
    .zenzaManualBookmarkDock .zw-library .zw-library-columns>button{min-height:24px;padding:2px 0;border:0;border-radius:0;background:none;font-size:12px;white-space:nowrap;color:#b7c2d6}
    .zenzaManualBookmarkDock .zw-library .zw-library-columns>button:hover{background:none;color:#fff}
    .zenzaManualBookmarkDock .zw-library .zw-library-columns>button[aria-pressed=true]{background:none;color:#8ecbff}
    .zenzaManualBookmarkDock .zw-library .zw-library-columns>[data-column=title]{flex:1 1 auto;text-align:left;padding-left:calc(.8em + 18px + var(--zw-video-thumb-width,144px)*.54)}
    .zenzaManualBookmarkDock .zw-library[data-thumbnails=false] .zw-library-columns>[data-column=title]{padding-left:calc(.8em + 9px)}
    .zenzaManualBookmarkDock .zw-library[data-layout=table]:not([data-size=narrow]) .zw-library-columns{display:flex}
    .zenzaManualBookmarkDock .zw-library[data-layout=table]:not([data-size=narrow]) .zw-library-sort{display:none}
    .zenzaManualBookmarkDock .zw-library[data-layout=table] .zw-library-group>summary{padding-block:3px}
    .zenzaManualBookmarkDock .zw-library[data-layout=table] .zw-library-thumbnail-frame{width:calc(var(--zw-video-thumb-width,144px)*.54)}
    .zenzaManualBookmarkDock .zw-library[data-layout=table] .zw-library-group:not([open]) .zw-library-title{-webkit-line-clamp:1;font-size:calc(var(--zw-library-title-size,15px) - 1px)}
    .zenzaManualBookmarkDock .zw-library[data-layout=table] .zw-library-header{display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 8px;align-items:center}
    .zenzaManualBookmarkDock .zw-library[data-layout=table] .zw-library-title{grid-column:1/-1}
    .zenzaManualBookmarkDock .zw-library[data-layout=table] .zw-library-header>small{max-width:180px}
    .zenzaManualBookmarkDock .zw-library[data-layout=table] .zw-library-chips{flex-wrap:nowrap;overflow:hidden;margin:0}
    .zenzaManualBookmarkDock .zw-library:is([data-layout=cards],[data-layout=side]) .zw-library-chips{flex-wrap:nowrap}
    .zenzaManualBookmarkDock .zw-library:not([data-size=wide]) .zw-library-cell:is([data-column=mylist],[data-column=length],[data-column=points]){display:none}
    .zenzaManualBookmarkDock .zw-library[data-size=narrow] .zw-library-cell:not([data-column=view]){display:none}
    .zenzaManualBookmarkDock .zw-library[data-size=narrow][data-layout=list] .zw-library-group>summary{flex-wrap:wrap}
    .zenzaManualBookmarkDock .zw-library[data-size=narrow] .zw-library-group>summary>.zw-library-stats{display:flex;flex:1 0 100%}
    .zenzaManualBookmarkDock .zw-library li{padding:5px 0}
    .zenzaManualBookmarkDock .zw-library li>button{min-height:28px;padding:3px 10px}
    .zenzaManualBookmarkDock .zw-library .zw-bookmark-edit:not([open]){flex:none}
    .zenzaManualBookmarkDock .zw-library[data-size=narrow] .zw-library-bar{flex-wrap:wrap;gap:5px}
    .zenzaManualBookmarkDock .zw-library[data-size=narrow] .zw-library-bar>h3{display:none}
    .zenzaManualBookmarkDock .zw-library[data-size=narrow] .zw-library-actions{gap:5px}
    .zenzaManualBookmarkDock .zw-library[data-size=narrow] .zw-library-search>p{flex:1 0 100%;margin-top:-3px}
    .zenzaManualBookmarkDock .zw-library .zw-library-line{display:grid;grid-auto-flow:row dense;grid-template-columns:repeat(var(--zw-library-columns,2),minmax(0,1fr))}
    .zenzaManualBookmarkDock .zw-library .zw-library-line>[open]{grid-column:1/-1}
    .zenzaManualBookmarkDock .zw-library[data-layout=side] .zw-library-line>.zw-library-group{border-right:1px solid #283246}
    .zenzaManualBookmarkDock .zw-library[data-layout=side] .zw-library-group>summary{align-items:flex-start;gap:8px;padding:6px 8px}
    .zenzaManualBookmarkDock .zw-library[data-layout=side] .zw-library-line .zw-library-group>summary::before{display:none}
    .zenzaManualBookmarkDock .zw-library[data-layout=side] .zw-library-thumbnail-frame{width:calc(var(--zw-video-thumb-width,144px)*.89)}
    .zenzaManualBookmarkDock .zw-library[data-layout=cards] .zw-library-line{gap:4px;padding:4px}
    .zenzaManualBookmarkDock .zw-library[data-layout=cards] .zw-library-group{border:0;border-radius:5px}
    .zenzaManualBookmarkDock .zw-library[data-layout=cards] .zw-library-group:not([open])>summary{flex-direction:column;align-items:stretch;gap:3px;padding:4px;border-radius:5px}
    .zenzaManualBookmarkDock .zw-library[data-layout=cards] .zw-library-group>summary::before{display:none}
    .zenzaManualBookmarkDock .zw-library[data-layout=cards] .zw-library-group:not([open]) .zw-library-thumbnail-frame{width:100%}
    .zenzaManualBookmarkDock .zw-library[data-layout=cards] .zw-library-group:not([open]) .zw-library-header{flex:none}
    .zenzaManualBookmarkDock .zw-library[data-layout=cards] .zw-library-group:not([open]) .zw-library-title{-webkit-line-clamp:calc(var(--zw-library-title-lines,1) + 1);font-size:calc(var(--zw-library-title-size,15px) - 1px)}
    .zenzaManualBookmarkDock .zw-library[data-layout=cards] .zw-library-group[open]{background:#1e2736}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side]{display:grid;grid-template-columns:196px minmax(0,1fr);align-items:start}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zw-library-sticky-header{display:flex;flex-direction:column;gap:9px;min-height:calc(var(--zw-library-view,430px) - 2px);padding:8px;border:0;border-right:1px solid #354056}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zw-library-bar{display:contents}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zw-library-bar>button{order:0}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zw-library-bar>h3{order:1;font-size:14px}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zw-library-search{order:2;flex-flow:column nowrap;align-items:stretch;gap:9px;padding:0}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zw-library-search>input{flex:none;width:100%}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zw-library-sort>select{flex:1 1 0;min-width:0}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zw-library-actions{order:3;flex-direction:column;align-items:stretch;margin:auto 0 0}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zw-library-layouts>button{flex:1}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zwSendMenu{margin:0}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zw-send-open{width:100%}
    .zenzaManualBookmarkDock .zw-library[data-arrange=side] .zwSendMenu .zw-send-popup{top:auto;bottom:calc(100% + 4px);right:auto;left:0}
    .zenzaManualBookmarkDock time[data-viewed-at]{display:block;font-size:11px;color:#aebbd1;font-weight:400}
    .zenzaManualBookmarkDock .zw-scene-loading{position:relative;font-size:0}
    .zenzaManualBookmarkDock .zw-scene-loading::after{content:'';position:absolute;left:calc(50% - 8px);top:calc(50% - 8px);z-index:1;width:12px;height:12px;border:2px solid #53627b;border-top-color:#8ecbff;border-radius:50%;animation:zw-scene-loading-spin .8s linear infinite}
    @keyframes zw-scene-loading-spin{to{transform:rotate(360deg)}}
    @media(prefers-reduced-motion:reduce){.zenzaManualBookmarkDock .zw-scene-loading::after{animation:none}}
    .zenzaManualBookmarkDock .zw-point-range-inputs>div{display:grid;grid-template-columns:minmax(0,1fr) 80px;gap:5px 8px;min-width:0;align-items:end}
    .zenzaManualBookmarkDock .zw-point-range-inputs .zw-scene-preview{grid-column:2;grid-row:1;width:80px;height:45px;margin:0}
    .zenzaManualBookmarkDock .zw-point-range-inputs label{display:block;grid-column:1;grid-row:1;min-width:0}
    .zenzaManualBookmarkDock .zw-point-range-inputs>div:has(.zw-scene-preview[hidden]) label{grid-column:1/-1}
    .zenzaManualBookmarkDock .zw-point-range-inputs input{display:block;width:100%;margin:0}
    .zenzaManualBookmarkDock .zw-point-range-inputs button{grid-column:1/-1;width:100%;margin:0;padding:5px 2px;font-size:12px}
    @keyframes zw-bookmark-reveal{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}
    @media(prefers-reduced-motion:reduce){.zenzaManualBookmarkDock.zw-points-floating{transition:none}.zenzaManualBookmarkDock .zw-bookmark-edit[open],.zenzaManualBookmarkDock .zw-automatic-edit[open]{animation:none}}
    @media(pointer:coarse){.zenzaManualBookmarkDock button{min-height:44px}.zenzaManualBookmarkDock .zw-library-chips>button{min-height:32px}.zenzaManualBookmarkDock .zw-library-sticky-header :is(button,input,select){min-height:36px}.zenzaManualBookmarkDock:not(.zw-library-wide)>.zw-points-heading{box-sizing:border-box;min-height:54px}.zenzaManualBookmarkDock input:not([type=checkbox]),.zenzaManualBookmarkDock select{font-size:16px}}
    `;
  dispose():void {
    if(this.disposed)return;
    this.disposed=true;
    this.cancelAnimation();
    this.openEvents?.abort();this.panelEvents?.abort();this.unsubscribeMarkers?.();
    this.resizeObserver?.disconnect();this.layoutObserver?.disconnect();this.observedLayout.clear();this.bottomReference=null;
    this.panel?.dispose();
    this.session.dispose();
    this.node.remove();
  }
}
