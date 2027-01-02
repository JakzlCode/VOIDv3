import {appearanceKeys} from './instance-appearance.js';
// Preference-only replication. Website state, Wisp endpoints and diagnostics never enter this channel.
const CHANNEL='void-iii:settings-sync:v1',KEY='void-iii:settings-sync:v1';
// Older candidates can still share an origin. Ignore only their retired fields.
const retiredScrollFields=new Set(['appearance.elasticMode']);
const extensionFields=new Set(['contextMenuLayout','autoOpenBlank','showFullUrl']);
const popupFields=new Set(['appearance.popupBlur','appearance.blurIntensity']);
const fieldGroup=key=>key==='relaySelection'||key==='appearance.pressFeedback'?9:key.startsWith('log')?8:key==='autoUpdates'?7:key==='requestScheduling'?6:key==='transport'?5:key==='appearance.customAccents'?4:popupFields.has(key)?3:key==='quickSettingsOrder'?2:extensionFields.has(key)?1:0;
const motionKeys=new Set(['motion','animationSpeed','lastAnimationSpeed']);
const top=['logFollow','logLimit','logWidth','autoUpdates','requestScheduling','transport','startup','homeUrl','newTab','confirmClose','confirmBeforeLeaving','contextMenuBehavior','contextMenuLayout','quickSettingsOrder','autoOpenBlank','showFullUrl','saveSession','scrollingWarningDismissed','tabsOrientation','bookmarksOrientation','showBookmarks','newWindowTabs','addressSearch','searchNewTab','starredSettings','addressToolsExpanded','sidebar','tabAppearance'];
const record=v=>v&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
export function sharedPreferences(settings){
 const fields={};for(const key of top)fields[key]=structuredClone(settings[key]);
 for(const key of appearanceKeys)if(!motionKeys.has(key))fields['appearance.'+key]=settings.appearance[key]??null;
 if(settings.relays)fields.relaySelection={mode:settings.relays.mode,fallback:settings.relays.fallback};
 fields.motion={motion:settings.appearance.motion,animationSpeed:settings.appearance.animationSpeed,lastAnimationSpeed:settings.appearance.lastAnimationSpeed??settings.appearance.animationSpeed};
 fields.search={searchEngine:settings.searchEngine,customSearchEngines:structuredClone(settings.customSearchEngines),searchEngineOverrides:structuredClone(settings.searchEngineOverrides)};
 fields.keys={shortcuts:{...settings.shortcuts},shortcutCustomizations:[...settings.shortcutCustomizations],shortcutPreset:settings.shortcutPreset,panic:{...settings.panic}};
 return fields;
}
const visual=key=>key.startsWith('appearance.')||['motion','tabsOrientation','bookmarksOrientation','showBookmarks','tabAppearance'].includes(key);
const newer=(a,b)=>a[0]>b[0]||a[0]===b[0]&&a[1]>b[1];
const stamp=v=>Array.isArray(v)&&v.length===2&&Number.isSafeInteger(v[0])&&v[0]>=0&&typeof v[1]==='string'&&v[1].length<=80;
export class SettingsSync {
 constructor({read,apply,subscribe,createChannel=name=>new BroadcastChannel(name),events=globalThis.window,store,makeId=()=>crypto.randomUUID(),waitMs=650}={}){
  Object.assign(this,{read,apply,events,source:makeId(),waitMs,closed:false,clock:0,applying:false});this.fields=sharedPreferences(read());this.stamps={};this.pending=new Map();this.manualReceipts=new Set();
  this.enabled=read().autoSyncSettings!==false;
  try{this.store=store===undefined?globalThis.localStorage:store;}catch{}
  const disk=this.diskRevisions();
  for(const [key,value] of Object.entries(disk)){if(this.enabled)this.stamps[key]=value;this.clock=Math.max(this.clock,value[0]);}
  try{this.channel=createChannel(CHANNEL);this.listener=event=>this.receive(event.data);this.channel.addEventListener('message',this.listener);}catch{try{this.channel?.close();}catch{}this.channel=null;}
  this.storageListener=event=>{if(event.key===KEY&&event.newValue&&event.newValue.length<=4000000)try{this.receive(JSON.parse(event.newValue));}catch{}};
  events?.addEventListener('storage',this.storageListener);this.unsubscribe=subscribe?.(()=>this.localChange());if(this.enabled)this.post({type:'hello'});
 }
 diskRevisions(){
  const revisions={};try{const saved=JSON.parse(this.store?.getItem(KEY)||'null');
   for(const key of Object.keys(this.fields)){const value=saved?.stamps?.[key]??saved?.fields?.[key]?.stamp;if(stamp(value))revisions[key]=value;}
  }catch{}return revisions;
 }
 rejoin(){
  // Paused edits have no shared revision. Adopt the shared snapshot, then ask live peers
  // for newer fields. Never publish the private snapshot just because the switch changed.
  this.stamps={};
  try{
   const saved=JSON.parse(this.store?.getItem('void-iii:settings')||'null');
   if(saved){const revisions=this.diskRevisions(),fields=sharedPreferences(saved);
    this.receive({version:1,type:'state',source:'storage',target:this.source,fields:Object.fromEntries(Object.entries(fields).map(([k,value])=>[k,{value,stamp:revisions[k]||[0,'']}]))},true);}
  }catch{}
  this.post({type:'hello'});
 }
 post(packet,persist=false){const message={...packet,version:1,source:this.source};let sent=false;try{if(this.channel){this.channel.postMessage(message);sent=true;}}catch{}if(persist)try{this.store?.setItem(KEY,JSON.stringify(message));}catch{}return sent;}
 // Previous candidates reject a packet containing an unknown key. Publish
 // newer fields separately so their established preferences still synchronize.
 publish(type,keys,extra={},persist=false){
  for(const group of [0,1,2,3,4,5,6,7,8,9]){
   const batch=keys.filter(key=>fieldGroup(key)===group);
   if(batch.length)this.post({type,...extra,fields:this.packet(batch)},persist);
  }
 }
 packet(keys=Object.keys(this.fields)){return Object.fromEntries(keys.map(key=>[key,{value:this.fields[key],stamp:this.stamps[key]||[0,'']} ]));}
 localChange(){
  if(this.closed||this.applying)return;
  const state=this.read(),enabled=state.autoSyncSettings!==false,next=sharedPreferences(state);
  if(enabled!==this.enabled){this.enabled=enabled;this.fields=next;if(enabled)this.rejoin();return;}
  if(!enabled){this.fields=next;return;}
  const changed=Object.keys(next).filter(key=>JSON.stringify(next[key])!==JSON.stringify(this.fields[key]));if(!changed.length)return;
  const revision=++this.clock;for(const key of changed)this.stamps[key]=[revision,this.source];this.fields=next;
  // Only changed values travel on each update; keep revision metadata for safe reopening.
  this.publish('update',changed,{stamps:this.stamps},true);
 }
 receive(message,fromDisk=false){
  if(this.closed||!record(message)||message.version!==1||typeof message.source!=='string'||!message.source||message.source.length>80||message.source===this.source)return;
  if(message.target&&message.target!==this.source)return;
  if(message.type==='ack'){const entry=this.pending.get(message.id);if(entry&&entry.peers.size<128)entry.peers.add(message.source);return;}
  if(!this.enabled&&!['retry','ack'].includes(message.type)){
   // Observe sequence numbers only, so an explicit manual send can supersede prior revisions
   // even in browsers that provide a channel but deny localStorage.
   if(record(message.fields))for(const key of Object.keys(this.fields)){const rev=message.fields[key]?.stamp;if(stamp(rev)){this.clock=Math.max(this.clock,rev[0]);if(newer(rev,this.stamps[key]||[0,'']))this.stamps[key]=rev;}}
   return;
  }
  if(message.type==='hello'){this.publish('state',Object.keys(this.fields),{target:message.source});return;}
  if(!['update','state','retry'].includes(message.type)||!record(message.fields))return;
  let size;try{size=JSON.stringify(message).length;}catch{return;}if(size>4000000)return;
  const retryId=message.type==='retry'&&typeof message.id==='string'&&message.id.length>0&&message.id.length<=80?JSON.stringify([message.source,message.id]):null;
  if(message.type==='retry'&&!retryId)return;
  if(retryId&&this.manualReceipts.has(retryId)){this.post({type:'ack',target:message.source,id:message.id});return;}
  const accepted=[],patch={};for(const [key,entry]of Object.entries(message.fields)){
   if(retiredScrollFields.has(key)||key==='appearance.customAccents'&&!Object.hasOwn(this.fields,key))continue;
   if(message.type==='retry'&&!visual(key))return;
   if(!Object.hasOwn(this.fields,key)||!record(entry)||!stamp(entry.stamp))return;
   const initialize=message.type==='state'&&message.target===this.source&&!Object.hasOwn(this.stamps,key);
   const prior=this.stamps[key]||[0,''];
   // An isolated local edit may differ at the same shared revision. Only an explicit,
   // previously unseen manual request may reapply that revision to a paused instance.
   const explicit=retryId&&!this.enabled&&entry.stamp[0]===prior[0]&&entry.stamp[1]===prior[1];
   if(!initialize&&!explicit&&!newer(entry.stamp,prior))continue;
   accepted.push([key,entry]);if(key.startsWith('appearance.'))(patch.appearance??={})[key.slice(11)]=entry.value;
   else if(key==='relaySelection'){
    const v=entry.value;
    if(!record(v)||!['manual','automatic'].includes(v.mode)||typeof v.fallback!=='boolean')return;
    patch.relays={...this.read().relays,mode:v.mode,fallback:v.fallback};
   }
   else if(key==='motion'){if(!record(entry.value)||Object.keys(entry.value).some(k=>!motionKeys.has(k)))return;Object.assign(patch.appearance??={},entry.value);}
   else if(key==='search'||key==='keys'){if(!record(entry.value))return;const allowed=key==='search'?['searchEngine','customSearchEngines','searchEngineOverrides']:['shortcuts','shortcutCustomizations','shortcutPreset','panic'];if(Object.keys(entry.value).some(k=>!allowed.includes(k)))return;Object.assign(patch,entry.value);}
   else patch[key]=entry.value;
  }
  if(accepted.length){this.applying=true;try{this.apply(patch,fromDisk?'sync-rejoin':'sync');for(const [key,entry]of accepted){this.stamps[key]=entry.stamp;this.clock=Math.max(this.clock,entry.stamp[0]);}this.fields=sharedPreferences(this.read());if(this.enabled&&!fromDisk)this.persist();}catch{}finally{this.applying=false;}}
  if(retryId){if(this.manualReceipts.size>=128)this.manualReceipts.delete(this.manualReceipts.values().next().value);
   this.manualReceipts.add(retryId);this.post({type:'ack',target:message.source,id:message.id});}
 }
 persist(){try{this.store?.setItem(KEY,JSON.stringify({version:1,source:this.source,type:'metadata',stamps:this.stamps}));}catch{}}
 sync(){
  if(this.closed||!this.channel)return Promise.resolve({available:false,received:0});if(this.pending.size)return this.pending.values().next().value.promise;
  const id=crypto.randomUUID(),entry={peers:new Set()};entry.promise=new Promise(resolve=>{entry.finish=available=>{clearTimeout(entry.timer);this.pending.delete(id);resolve({available,received:entry.peers.size});};entry.timer=setTimeout(()=>entry.finish(true),this.waitMs);});this.pending.set(id,entry);
  const keys=Object.keys(this.fields).filter(visual);
  if(!this.enabled){
   for(const rev of Object.values(this.diskRevisions()))this.clock=Math.max(this.clock,rev[0]);
   const revision=[++this.clock,this.source];for(const key of keys)this.stamps[key]=revision;
  }
  if(!this.post({type:'retry',id,fields:this.packet(keys)}))entry.finish(false);
  return entry.promise;
 }
 close(){if(this.closed)return;this.closed=true;this.unsubscribe?.();this.events?.removeEventListener('storage',this.storageListener);this.channel?.removeEventListener('message',this.listener);this.channel?.close();for(const entry of this.pending.values())entry.finish(false);}
}
