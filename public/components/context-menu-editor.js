import {animateDialog,animateLayout} from '../motion.js';
import {settings,updateSettings} from '../settings.js';
import {contextMenus,menuCommands,menuSequence,menuDivider,menuLimit,normalizeContextMenus} from '../context-menu-settings.js';
import {icon} from '../icons.js';
import {Dropdown} from './dropdown.js';
import {registerPopover} from './popovers.js';
import {bindReorder,insertAt} from './reorder-list.js';

export function bindContextMenuEditor(trigger){
 let finish;
 trigger.onclick=()=>finish?finish(true):open();
 function open(){
  const dialog=document.createElement('dialog');
  dialog.className='modal context-menu-editor';
  dialog.dataset.popupKind='dialog';
  dialog.setAttribute('aria-label','Customize Context Menu');
  dialog.innerHTML=`<header><h2>Customize Context Menu</h2><div data-menu-context></div></header>
   <div class="context-editor-grid">
    <section><h3 id="available-menu-heading">Available Items</h3><div class="context-editor-list" data-scroll-area aria-labelledby="available-menu-heading"><div data-menu-pool></div></div></section>
    <section><h3 id="menu-preview-heading">Menu Preview</h3><div class="context-editor-preview" data-scroll-area aria-labelledby="menu-preview-heading"><div data-menu-preview></div></div></section>
   </div>
   <p class="control-note">Drag actions into the preview, or back to Available Items to remove them. Use arrow keys to move a focused action, or Delete to remove it.</p>
   <p class="context-editor-status" role="status"></p>
   <div class="dialog-actions"><button type="button" class="quiet-button" data-reset>Reset to Default</button><button type="button" class="quiet-button" data-undo disabled>Undo</button><button type="button" class="quiet-button" data-cancel>Cancel</button><button type="button" class="primary-button" data-done>Save</button></div>`;
  const list=dialog.querySelector('.context-editor-list'),preview=dialog.querySelector('.context-editor-preview');
  const pool=list.querySelector('[data-menu-pool]'),rows=preview.querySelector('[data-menu-preview]');
  const status=dialog.querySelector('[role=status]'),undo=dialog.querySelector('[data-undo]');
  let context='interface',last,closing=false;
  const draft=structuredClone(settings.contextMenuLayout),changed=new Set();
  const options=Object.entries(contextMenus).map(([value,menu])=>({value,label:menu.label}));
  const dropdown=new Dropdown(dialog.querySelector('[data-menu-context]'),{options,value:context,label:'Menu context',onChange:value=>{
   context=value;list.scrollTop=preview.scrollTop=0;status.textContent='';dropdown.setValue(value);render();
  }});
  function current(){return menuSequence(context,draft[context]);}
  function render(){
   const sequence=current(),included=new Set(sequence),commands=menuCommands(context);
   const lookup=new Map(commands.map(item=>[item.id,item]));
   const poolTop=list.scrollTop,previewTop=preview.scrollTop;
   pool.innerHTML=commands.map(({id,label,icon:glyph})=>`<button type="button" class="context-editor-item" data-pool="${id}" data-reorder-source="${id}" draggable="true" ${included.has(id)?'aria-disabled="true"':''}>${icon(glyph)}<span>${label}</span><small>${included.has(id)?'Included':'Add'}</small></button>`).join('')
    +`<button type="button" class="context-editor-item divider-source" data-pool="${menuDivider}" data-reorder-source="${menuDivider}" draggable="true"><span>Section Divider</span><small>Add</small></button>`;
   rows.innerHTML=sequence.map((id,index)=>{
    const command=lookup.get(id),label=command?.label||'Section Divider';
    return `<div class="context-editor-entry ${command?'':'context-editor-divider'}" data-reorder-row>
     <button type="button" class="context-preview-label" data-reorder-source="${id}" data-position="${index}" draggable="true" data-removable="${command?.optional!==false}" aria-label="Move ${label}">${command?icon(command.icon)+'<span title="'+label+'">'+label+'</span>':'<span class="menu-divider" role="separator"></span>'}</button>

    </div>`;
   }).join('');
   undo.disabled=!last||last.context!==context||JSON.stringify(sequence)!==JSON.stringify(last.after);
   list.scrollTop=poolTop;preview.scrollTop=previewTop;
  }
  function revise(sequence,before=current()){
   if(JSON.stringify(sequence)===JSON.stringify(before))return false;
   draft[context]={sequence};changed.add(context);
   last={context,before,after:current()};render();
   status.textContent='Preview updated.';
   return true;
  }
  function move(id,to,from=-1){
   const before=current();
   if(from<0&&id!==menuDivider&&before.includes(id))from=before.indexOf(id);
   const next=insertAt(before,id,to,from);
   const normalized=menuSequence(context,{sequence:next});
   if(normalized.length!==next.length||next.length>menuLimit){
    status.textContent='Place dividers between actions, with one divider per gap.';
    return;
   }
   const bounds=[...rows.children].map(row=>row.getBoundingClientRect());
   if(revise(next)){
    const order=insertAt([...bounds],from<0?null:bounds[from],to,from);
    animateLayout(new Map([...rows.children].flatMap((row,i)=>order[i]?[[row,order[i]]]:[])));
    preview.querySelector(`[data-position="${Math.max(0,to-(from>=0&&from<to?1:0))}"]`)?.focus({preventScroll:true});
   }
  }
  const unbind=bindReorder(dialog,rows,move,{viewport:preview,removeTarget:list,onRemove:remove});
  list.onclick=event=>{
   const item=event.target.closest('[data-pool]');
   if(!item||item.getAttribute('aria-disabled')==='true')return;
   const sequence=current();
   const id=item.dataset.pool;
   const position=id===menuDivider?sequence.findLastIndex((action,i)=>i>0&&action!==menuDivider&&sequence[i-1]!==menuDivider):sequence.length;
   if(position<0){status.textContent='Every section already has a divider.';return;}
   move(id,position);
  };
  function remove(index){
   const next=current();
   if(menuCommands(context).find(command=>command.id===next[index])?.optional===false)return;
   next.splice(index,1);revise(next);
   preview.querySelector(`[data-position="${Math.min(index,rows.children.length-1)}"]`)?.focus({preventScroll:true});
  }
  preview.onkeydown=event=>{
   const grip=event.target.closest('[data-position]');
   if(!grip||!['ArrowUp','ArrowDown','Delete','Backspace'].includes(event.key))return;
   event.preventDefault();const index=Number(grip.dataset.position);
   if(event.key==='Delete'||event.key==='Backspace'){remove(index);return;}
   move(grip.dataset.reorderSource,index+(event.key==='ArrowUp'?-1:2),index);
  };
  dialog.querySelector('[data-reset]').onclick=()=>revise(menuSequence(context));
  undo.onclick=()=>{if(!undo.disabled){revise(last.before);last=null;undo.disabled=true;}};
  dialog.querySelector('[data-cancel]').onclick=()=>finish(true);
  dialog.querySelector('[data-done]').onclick=()=>{
   if(changed.size){
    const currentLayout={...settings.contextMenuLayout};
    for(const id of changed)currentLayout[id]=draft[id];
    updateSettings({contextMenuLayout:normalizeContextMenus(currentLayout)});
   }
   finish(true);
  };
  render();
  document.body.append(dialog);animateDialog(dialog);dialog.show();
  const release=registerPopover(dialog,trigger,restore=>finish(restore));
  trigger.setAttribute('aria-expanded','true');
  finish=(restore=false)=>{
   if(closing)return;
   closing=true;unbind();dropdown.destroy();release();
   trigger.setAttribute('aria-expanded','false');dialog.close();
   if(restore&&trigger.isConnected)trigger.focus({preventScroll:true});
  };
  dialog.addEventListener('void-dialog-close',()=>finish(true),{once:true});
  dialog.addEventListener('close',()=>{finish(false);finish=null;dialog.remove();},{once:true});
  dropdown.trigger.focus();
 }
 return ()=>{finish?.(false);trigger.onclick=null;};
}
