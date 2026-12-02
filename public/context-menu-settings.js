const definitions={
 back:['Back','back'],forward:['Forward','forward'],reload:['Reload','reload'],
 newTab:['New tab','plus'],home:['Open Home','home'],settings:['Open Settings','settings'],
 copyPage:['Copy page URL','copy'],bookmarkPage:['Bookmark current page','bookmark'],
 bookmarkBar:['Show or hide Bookmarks Bar','bookmark'],close:['Close tab','close'],
 reopen:['Reopen closed tab','reload'],closeOthers:['Close other tabs','close'],closeAll:['Close all tabs','close'],
 duplicate:['Duplicate Tab','copy'],mute:['Mute or unmute tab','speaker'],volume:['Tab volume','speaker'],
 tabEarlier:['Move tab earlier','back'],tabLater:['Move tab later','forward'],
 openLink:['Open link in new tab','plus'],copyLink:['Copy link address','copy'],
 openImage:['Open image in new tab','image'],copyImage:['Copy image address','copy'],
 copyText:['Copy selection','copy'],searchText:['Search selected text','search'],
 openBookmark:['Open bookmark','arrow'],newBookmarkTab:['Open in new tab','plus'],
 editBookmark:['Edit Bookmark','settings'],copyBookmark:['Copy address','copy'],
 bookmarkEarlier:['Move earlier','back'],bookmarkLater:['Move later','forward'],
 removeBookmark:['Remove bookmark','close'],addBookmark:['Add Bookmark','plus'],manageBookmarks:['Manage Bookmarks','bookmark'],
 hideBookmarks:['Hide Bookmarks Bar','bookmark'],
};
const navigation=['back','forward','reload'],launch=['newTab','home','settings','copyPage'],closing=['close','reopen','closeOthers','closeAll'];
const bookmarks=['bookmarkBar','bookmarkPage'];
const shell=[navigation,launch,bookmarks,closing];
const tabActions=['duplicate','mute','volume'],tabMoves=['tabEarlier','tabLater'];
const legacyTabGroups=[tabActions,tabMoves,...shell];
export const contextMenus={
 interface:{label:'VOID III interface',groups:shell,required:'newTab'},
 tabs:{label:'Tabs',groups:[['newTab',...tabActions],tabMoves,navigation,launch.slice(1),bookmarks,closing],required:'newTab'},
 interfaceLink:{label:'Links in VOID III',groups:[['openLink','copyLink'],...shell],required:'openLink'},
 bookmarksBar:{label:'Bookmarks bar',groups:[navigation,launch,['addBookmark','manageBookmarks','hideBookmarks','bookmarkPage'],closing],required:'newTab'},
 bookmark:{label:'Bookmarks',groups:[['openBookmark','newBookmarkTab','editBookmark','copyBookmark'],['bookmarkEarlier','bookmarkLater','removeBookmark'],['addBookmark','manageBookmarks']],required:'openBookmark'},
 website:{label:'Website background',groups:[['back','forward','reload','copyPage']],required:'reload'},
 websiteContent:{label:'Website links, images and selection',groups:[['openLink','copyLink','openImage','copyImage','copyText','searchText']],required:['openLink','openImage','searchText']},
};
export const menuLabel=id=>definitions[id]?.[0]||'';
export function menuAction(id,action,overrides={}){
 const [label,icon]=definitions[id];
 return {id,label,icon,action,...overrides};
}
function optional(menu,id){return ![menu.required].flat().includes(id);}
export function menuCommands(context){
 const menu=contextMenus[context];
 return menu.groups.flat().map(id=>({id,label:menuLabel(id),icon:definitions[id][1],optional:optional(menu,id)}));
}
export const menuDivider='@divider';
export const menuLimit=80;

function cleanSequence(items,valid){
 const seen=new Set(),result=[];
 let divider=false;
 for(const id of items.slice(0,menuLimit)){
  if(id===menuDivider){divider=result.length>0;continue;}
  if(!valid.has(id)||seen.has(id))continue;
  if(divider&&result.length)result.push(menuDivider);
  divider=false;seen.add(id);result.push(id);
 }
 return result;
}

export function menuSequence(context,saved){
 const {groups,required}=contextMenus[context],defaults=groups.flat(),valid=new Set(defaults);
 if(Array.isArray(saved?.sequence)){
  const result=cleanSequence(saved.sequence,valid);
  for(const id of [required].flat())if(!result.includes(id))result.push(id);
  return result;
 }
 const savedOrder=Array.isArray(saved?.order)?saved.order.slice(0,menuLimit).filter(id=>valid.has(id)):[];
 const hidden=new Set(Array.isArray(saved?.hidden)?saved.hidden.slice(0,menuLimit):[]);
 // Older custom layouts inherit the defaults and separators of their original format.
 const orderedGroups=context==='tabs'&&(savedOrder.length||defaults.some(id=>hidden.has(id)&&optional(contextMenus[context],id)))?legacyTabGroups:groups;
 const order=[...new Set([...savedOrder,...orderedGroups.flat()])];
 const groupOf=new Map(orderedGroups.flatMap((group,index)=>group.map(id=>[id,index])));
 const sequence=[];
 let prior;
 for(const id of order){
  if(hidden.has(id)&&optional(contextMenus[context],id))continue;
  const group=groupOf.get(id);
  if(sequence.length&&prior!==group)sequence.push(menuDivider);
  sequence.push(id);prior=group;
 }
 return sequence;
}

export function normalizeContextMenus(value){
 const normalized={};
 if(!value||typeof value!=='object')return normalized;
 for(const [key,menu] of Object.entries(contextMenus)){
  const saved=Object.hasOwn(value,key)?value[key]:null;
  if(!saved||typeof saved!=='object')continue;
  const sequence=menuSequence(key,saved);
  const standard=menuSequence(key);
  if(sequence.length===standard.length&&sequence.every((id,index)=>id===standard[index]))continue;
  const order=sequence.filter(id=>id!==menuDivider);
  const hidden=menu.groups.flat().filter(id=>!order.includes(id));
  normalized[key]={order,hidden,sequence};
 }
 return normalized;
}

export function arrangeContextMenu(context,items,preferences){
 const available=new Map(items.filter(item=>!item.separator).map(item=>[item.id,item]));
 const ids=cleanSequence(menuSequence(context,preferences?.[context]),new Set(available.keys()));
 return ids.map(id=>id===menuDivider?{separator:true}:available.get(id));
}
