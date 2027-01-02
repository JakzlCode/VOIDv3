import {webDestination} from './utils.js';

export function droppedLink(transfer){
 if(!transfer||transfer.types.includes('Files'))return null;
 const uri=transfer.getData('text/uri-list').split(/\r?\n/).find(line=>line&&!line.startsWith('#'));
 const value=(uri||transfer.getData('text/plain')).trim();
 if(!value||value.length>4096||/[\s\\\u0000-\u001f\u007f]/.test(value))return null;
 if(/^https?:\/\//i.test(value))return webDestination(value);
 // Recognize a plain host copied without a scheme, but never treat pasted text as a search.
 if(!uri&&/^(?:[\p{L}\d-]+\.)+[\p{L}\d-]+(?::\d+)?(?:[/?#]|$)/u.test(value))
  return webDestination('https://'+value);
 return null;
}

export function bindLinkDrops({strip,toolbar,address,fill,navigate,dragging}){
 const doc=strip.ownerDocument,win=doc.defaultView,abort=new AbortController();
 const options={signal:abort.signal};
 let highlighted;
 function clear(){
  highlighted?.removeAttribute('data-link-drop');
  highlighted=null;
 }
 function target(event){
  if(dragging()||!event.dataTransfer||event.dataTransfer.types.includes('Files')||
   !event.dataTransfer.types.some(type=>type==='text/uri-list'||type==='text/plain'))return null;
  const node=event.target;
  if(address.contains(node))return address;
  if(!strip.contains(node)&&!toolbar.contains(node))return null;
  if(node.closest('.scrollbar-layer'))return null;
  return node.closest('.tab-row[data-tab-id],#new-tab')||strip;
 }
 doc.addEventListener('dragover',event=>{
  const next=target(event);
  if(next!==highlighted){
   clear();
   if(next){highlighted=next;next.setAttribute('data-link-drop','');}
  }
  if(!next)return;
  event.preventDefault();
  event.dataTransfer.dropEffect='copy';
 },options);
 doc.addEventListener('drop',event=>{
  const next=target(event);
  clear();
  if(!next)return;
  event.preventDefault();
  const url=droppedLink(event.dataTransfer);
  if(!url)return;
  if(next===address)fill(url);
  else navigate(url,next.dataset.tabId);
 },options);
 doc.addEventListener('dragleave',event=>{
  if(highlighted?.contains(event.target)&&!highlighted.contains(event.relatedTarget))clear();
 },options);
 doc.addEventListener('dragend',clear,options);
 doc.addEventListener('keydown',event=>{if(event.key==='Escape')clear();},options);
 win.addEventListener('blur',clear,options);
 return ()=>{clear();abort.abort();};
}
