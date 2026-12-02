// Shared drag handling for the menu preview and Quick Access. The owner
// keeps its own data and supplies the accessible keyboard controls.
export function bindReorder(root,list,onDrop,{viewport=list,removeTarget,onRemove}={}){
 const events=new AbortController(),options={signal:events.signal};
 let source,marker,index;
 const rows=()=>[...list.querySelectorAll(':scope > [data-reorder-row]')];
 function clearMarker(){
  if(marker)delete marker.dataset.dropEdge;
  marker=null;
 }
 function clear(){
  clearMarker();
  if(source)delete source.dataset.dragging;
  source=null;
  if(removeTarget)delete removeTarget.dataset.dropRemove;
 }
 root.addEventListener('dragstart',event=>{
  source=event.target.closest('[data-reorder-source]');
  if(!source||!root.contains(source)||source.getAttribute('aria-disabled')==='true'){source=null;return;}
  source.dataset.dragging='true';
  event.dataTransfer.effectAllowed=source.closest('[data-reorder-row]')&&list.contains(source)?'move':'copy';
  event.dataTransfer.setData('text/plain',source.dataset.reorderSource);
 },options);
 viewport.addEventListener('dragover',event=>{
  if(!source)return;
  event.preventDefault();
  const items=rows();
  index=items.findIndex(row=>event.clientY<row.getBoundingClientRect().top+row.offsetHeight/2);
  if(index<0)index=items.length;
  clearMarker();
  marker=items[index]||items.at(-1)||list;
  marker.dataset.dropEdge=items[index]?'before':'after';
 },options);
 viewport.addEventListener('dragleave',event=>{
  if(!viewport.contains(event.relatedTarget))clearMarker();
 },options);
 viewport.addEventListener('drop',event=>{
  if(!source||!marker)return;
  event.preventDefault();
  const value=source.dataset.reorderSource;
  const row=source.closest('[data-reorder-row]');
  const from=row?rows().indexOf(row):-1;
  clear();
  onDrop(value,index,from);
 },options);
 if(removeTarget){
  removeTarget.addEventListener('dragover',event=>{
   if(!source||!list.contains(source)||source.dataset.removable!=='true')return;
   event.preventDefault();clearMarker();removeTarget.dataset.dropRemove='true';
  },options);
  removeTarget.addEventListener('dragleave',event=>{
   if(!removeTarget.contains(event.relatedTarget))delete removeTarget.dataset.dropRemove;
  },options);
  removeTarget.addEventListener('drop',event=>{
   if(!source||removeTarget.dataset.dropRemove!=='true')return;
   event.preventDefault();const from=rows().indexOf(source.closest('[data-reorder-row]'));
   clear();if(from>=0)onRemove(from);
  },options);
 }
 root.addEventListener('dragend',clear,options);
 return ()=>{clear();events.abort();};
}
export function insertAt(values,value,to,from=-1){
 const next=[...values];
 if(from>=0)next.splice(from,1);
 next.splice(Math.max(0,Math.min(next.length,to-(from>=0&&from<to?1:0))),0,value);
 return next;
}
