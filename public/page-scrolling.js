import {nativeElasticMode} from './native-scroll.js';
import {bindScrollRecovery} from './elastic-input.js';
import {ScrollArea} from './scrolling.js';
import {normalizePageScrolling} from './page-scrolling-preferences.js';

const ignored='script,style,link,meta,svg,canvas,iframe,object,embed,input,select,textarea,[contenteditable]:not([contenteditable="false"]),.scrollbar-layer';
export function websiteScrollCandidate(node,doc,readStyle=globalThis.getComputedStyle){
 const root=node===doc.scrollingElement;
 if(!root&&(node.nodeType!==1||node.namespaceURI!=='http://www.w3.org/1999/xhtml'||node.closest(ignored)))return false;
 const y=node.scrollHeight-node.clientHeight>1,x=node.scrollWidth-node.clientWidth>1;
 if((!y&&!x)||!root&&(node.clientWidth<24||node.clientHeight<24))return false;
 const style=readStyle(node);
 if(!root&&!(y&&/auto|scroll/.test(style.overflowY)||x&&/auto|scroll/.test(style.overflowX)))return false;
 return style.scrollbarWidth!=='none'&&!node.querySelector?.(':scope > [role=scrollbar]')&&readStyle(node,'::-webkit-scrollbar').display!=='none';
}

// Runs in the website's own realm. It never reads the host's document or storage.
export function createPageScrolling(initial,environment={}){
 const doc=environment.document||globalThis.document,win=environment.window||globalThis;
 const createArea=environment.createArea||((node,manager)=>new ScrollArea(node,manager));
 const raf=callback=>win.requestAnimationFrame(callback),cancel=id=>win.cancelAnimationFrame(id);
 const lifecycle=new AbortController(),media=win.matchMedia('(prefers-reduced-motion: reduce)');
 let config,active=false,destroyed=false,abort,observer,resize,style,frame=0;
 const candidates=new Set(),walkers=new Map(),ownStyles=new WeakMap();
 const manager={page:true,areas:new Map(),look:null,
  reducedMotion:()=>!config.motion||media.matches,
  ownStyle:node=>ownStyles.set(node,node.getAttribute('style')),
  schedule:()=>{if(active&&!frame)frame=raf(draw);},
 };
 function owned(node){return !!node.closest?.('.scrollbar-layer,[data-void-page-scroll-style]');}
 function addAncestors(node){for(;node&&node!==doc;node=node.parentElement)if(!owned(node))candidates.add(node);}
 function scan(node){
  if(!node||node.nodeType!==1||owned(node))return;
  for(const root of walkers.keys())if(root.contains(node))return;
  for(const root of walkers.keys())if(node.contains(root))walkers.delete(root);
  walkers.set(node,{walker:doc.createTreeWalker(node,1),next:node});manager.schedule();
 }
 function nativePolicy(){doc.documentElement.setAttribute('data-void-native-elastic',nativeElasticMode(manager.look,manager.reducedMotion()));}
 function paintPreferences(area){
  area.layer.style.setProperty('--page-scroll-accent',config.accent);
  area.layer.style.setProperty('--page-scroll-time',manager.reducedMotion()?'0ms':'140ms');
 }
 function consider(node){
  if(!node.isConnected||manager.areas.has(node)||!websiteScrollCandidate(node,doc,win.getComputedStyle))return;
  const area=createArea(node,manager);manager.areas.set(node,area);paintPreferences(area);
 }
 function draw(now){
  frame=0;if(!active)return;
  for(const [node,area] of manager.areas)if(!node.isConnected||!area.layer.isConnected){area.destroy();manager.areas.delete(node);}
  let checked=0;const begin=win.performance.now();
  // Scan only changed subtrees, in bounded batches, rather than every element per scroll.
  for(const node of candidates){candidates.delete(node);consider(node);if(++checked>=160)break;}
  for(const [root,entry] of walkers){
   if(!root.isConnected){walkers.delete(root);continue;}
   while(entry.next&&checked<160&&win.performance.now()-begin<5){consider(entry.next);entry.next=entry.walker.nextNode();checked++;}
   if(!entry.next)walkers.delete(root);
   if(checked>=160||win.performance.now()-begin>=5)break;
  }
  manager.overlay=manager.modal=[...doc.querySelectorAll('dialog[open]:modal')].at(-1);
  let moving=false;
  for(const area of manager.areas.values())try{if(area.update(now))moving=true;}catch{area.fallback();}
  if(moving||candidates.size||walkers.size)manager.schedule();
 }
 function mutations(records){
  for(const record of records){
   if(owned(record.target))continue;
   if(record.type==='attributes'){
    if(record.attributeName==='style'&&ownStyles.get(record.target)===record.target.getAttribute('style'))continue;
    if(record.attributeName==='class'&&String(record.oldValue||'').replace(/\bscroll-managed\b/g,'').trim()===String(record.target.getAttribute('class')||'').replace(/\bscroll-managed\b/g,'').trim())continue;
    scan(record.target);
   }else if(record.addedNodes?.length>32||walkers.size>32)scan(record.target.nodeType===1?record.target:record.target.parentElement);else for(const node of record.addedNodes||[])scan(node);
   addAncestors(record.target);
  }
  manager.schedule();
 }
 function start(){
  if(active||destroyed||!config.enabled||!doc.body)return;
  active=true;abort=new AbortController();
  style=doc.createElement('style');style.setAttribute('data-void-ready','');style.setAttribute('data-void-page-scroll-style','');style.textContent=environment.css||'';doc.head.append(style);
  doc.documentElement.setAttribute('data-void-page-scrollbars','');nativePolicy();
  observer=new win.MutationObserver(mutations);observer.observe(doc.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,attributeFilter:['style','class','hidden','open']});
  resize=new win.ResizeObserver(()=>{addAncestors(doc.body);manager.schedule();});resize.observe(doc.body);
  bindScrollRecovery(manager,win,doc,abort.signal);
  const options={signal:abort.signal,passive:true};
  win.addEventListener('scroll',manager.schedule,{...options,capture:true});
  win.addEventListener('resize',()=>{scan(doc.body);manager.schedule();},options);
  win.addEventListener('orientationchange',manager.schedule,options);
  for(const type of ['resize','scroll'])win.visualViewport?.addEventListener(type,manager.schedule,options);
  doc.addEventListener('load',event=>{
   if(event.target?.matches?.('link[rel~="stylesheet"]'))scan(doc.body);
   else addAncestors(event.target);
   manager.schedule();
  },{...options,capture:true});
  for(const type of ['transitionend','animationend','toggle'])doc.addEventListener(type,event=>{if(!owned(event.target)){scan(event.target);addAncestors(event.target);manager.schedule();}},{...options,capture:true});
  media.addEventListener('change',()=>{nativePolicy();for(const area of manager.areas.values())paintPreferences(area);manager.schedule();},options);
  candidates.add(doc.scrollingElement);scan(doc.body);manager.schedule();
 }
 function stop(){
  active=false;cancel(frame);frame=0;observer?.disconnect();resize?.disconnect();abort?.abort();
  for(const area of manager.areas.values())area.destroy();manager.areas.clear();candidates.clear();walkers.clear();
  style?.remove();style=null;doc.documentElement.removeAttribute('data-void-page-scrollbars');doc.documentElement.removeAttribute('data-void-native-elastic');
 }
 const controller={
  update(value){
   if(destroyed)return;
   config=normalizePageScrolling(value);
   const viewportRadius=Number.isFinite(value?.viewportRadius)?Math.max(0,Math.min(40,value.viewportRadius)):0;
   manager.look={customScrollbars:config.enabled,elasticScrolling:config.elasticScrolling,elasticity:config.elasticity,bouncebackStrength:config.bouncebackStrength,viewportRadius};
   if(!config.enabled){stop();return;}
   start();if(active)nativePolicy();
   for(const area of manager.areas.values())paintPreferences(area);
   manager.schedule();
  },
  destroy(){if(destroyed)return;destroyed=true;stop();lifecycle.abort();},
 };
 doc.addEventListener('DOMContentLoaded',start,{once:true,signal:lifecycle.signal});
 win.addEventListener('pagehide',stop,{signal:lifecycle.signal});
 win.addEventListener('pageshow',start,{signal:lifecycle.signal});
 controller.update(initial);return controller;
}
