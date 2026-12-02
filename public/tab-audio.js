export function normalizeTabAudio(value={}){if(!value||typeof value!=='object')value={};const n=value.volume===null||typeof value.volume==='boolean'?NaN:Number(value.volume);return {volume:Number.isFinite(n)?Math.max(0,Math.min(200,Math.round(n))):100,muted:value.muted===true,lastNonzero:Number(value.lastNonzero)>0?Math.max(1,Math.min(200,Math.round(value.lastNonzero))):100};}
export function changeTabAudio(previous,change){const next=normalizeTabAudio({...previous,...change});if(next.volume>0)next.lastNonzero=next.volume;return next;}
// Serialized into each opaque page. It owns only this document's media graph.
export function installTabAudio(config,send,env=window){
 const doc=env.document,proto=env.HTMLMediaElement?.prototype,volume=proto&&Object.getOwnPropertyDescriptor(proto,'volume'),muted=proto&&Object.getOwnPropertyDescriptor(proto,'muted');
 let setting={volume:100,muted:false,...config},context,observer,disposed=false,limited=false,last='';const media=new Map(),known=new WeakMap(),listeners=[];
 const report=()=>{if(disposed)return;const active=[...media].some(([el,s])=>!el.paused&&!el.ended&&!s.muted&&s.volume>0),state=JSON.stringify([active,limited]);if(state!==last){last=state;send('audio-state',{active,limited});}};
 function apply(el,s){
  if(disposed)return;
  if(setting.volume>100&&!s.source&&!s.sourceFailed){try{
   const C=env.AudioContext||env.webkitAudioContext;if(!C)throw Error();context??=new C();
   if(context.state==='suspended'){context.resume().then(()=>{if(!disposed&&context.state==='running'){limited=false;for(const [m,state]of media)apply(m,state);report();}}).catch(()=>{});}
   if(context.state==='running'){const gain=context.createGain(),source=context.createMediaElementSource(el);s.source=source;try{source.connect(gain);gain.connect(context.destination);s.gain=gain;}catch(error){source.disconnect();source.connect(context.destination);throw error;}}else limited=true;
  }catch{s.sourceFailed=true;limited=true;}}
  if(setting.volume>100&&!s.gain)limited=true;
  s.expectedVolume=Math.min(1,s.volume*(s.gain?1:Math.min(setting.volume,100)/100));s.expectedMuted=s.muted||setting.muted;
  if(s.gain)s.gain.gain.setValueAtTime(setting.muted?0:setting.volume/100,context.currentTime);
  try{if(volume.get.call(el)!==s.expectedVolume)volume.set.call(el,s.expectedVolume);if(muted.get.call(el)!==s.expectedMuted)muted.set.call(el,s.expectedMuted);}catch{limited=true;}
 }
 function watch(el){if(disposed||media.has(el)||!volume?.set||!muted?.set)return;const s=known.get(el)||{volume:volume.get.call(el),muted:muted.get.call(el)};known.set(el,s);media.set(el,s);if(s.disconnected&&s.source){s.source.connect(s.gain||context.destination);s.gain?.connect(context.destination);s.disconnected=false;}
  const changed=()=>{const v=volume.get.call(el),m=muted.get.call(el);if(v!==s.expectedVolume){const scale=s.gain?1:Math.min(setting.volume,100)/100;s.volume=scale?Math.min(1,v/scale):v;}if(m!==s.expectedMuted)s.muted=m;apply(el,s);report();};
  s.events={play:()=>{apply(el,s);report();},pause:report,ended:report,emptied:report,volumechange:changed};for(const [name,fn]of Object.entries(s.events))el.addEventListener(name,fn);apply(el,s);
 }
 const scan=records=>{if(disposed)return;if(records){for(const record of records)for(const node of record.addedNodes||[]){if(node.matches?.('audio,video'))watch(node);node.querySelectorAll?.('audio,video').forEach(watch);}}else doc.querySelectorAll('audio,video').forEach(watch);for(const [el,s]of media)if(!el.isConnected&&s.seenConnected&&el.paused){for(const [name,fn]of Object.entries(s.events))el.removeEventListener(name,fn);s.source?.disconnect();s.gain?.disconnect();s.disconnected=true;media.delete(el);}else if(el.isConnected)s.seenConnected=true;report();};
 // Preserve site-requested volume/mute values; apply the tab multiplier underneath.
 if(volume?.configurable&&muted?.configurable){for(const [name,descriptor]of [['volume',volume],['muted',muted]])Object.defineProperty(proto,name,{...descriptor,get(){const s=media.get(this);return s?s[name]:descriptor.get.call(this);},set(value){descriptor.set.call(this,value);watch(this);const s=media.get(this);if(s)s[name]=name==='volume'?Number(value):Boolean(value);if(s)apply(this,s);report();}});}
 if(env.MutationObserver){observer=new env.MutationObserver(scan);observer.observe(doc,{childList:true,subtree:true});}
 // Media created via new Audio() may never be inserted into the DOM.
 const play=proto?.play;if(play){proto.play=function(...args){watch(this);const result=play.apply(this,args);report();return result;};}
 const gesture=()=>{if(setting.volume>100){limited=false;for(const [el,s]of media)apply(el,s);report();}};for(const name of ['pointerdown','keydown']){doc.addEventListener(name,gesture,true);listeners.push([name,gesture]);}
 scan();
 return {update(value){if(disposed)return;setting={...setting,...value};limited=setting.volume>100&&!proto;for(const [el,s]of media)apply(el,s);report();},dispose(){if(disposed)return;disposed=true;observer?.disconnect();for(const [name,fn]of listeners)doc.removeEventListener(name,fn,true);for(const [el,s]of media){for(const [name,fn]of Object.entries(s.events))el.removeEventListener(name,fn);s.source?.disconnect();s.gain?.disconnect();try{el.pause();}catch{}}media.clear();context?.close().catch(()=>{});if(proto&&volume?.configurable&&muted?.configurable){Object.defineProperty(proto,'volume',volume);Object.defineProperty(proto,'muted',muted);}if(proto&&play)proto.play=play;}};
}
