import {VERSION} from './version.js';
import {defaultLogLimit, unlimitedLogLimit} from './log-retention.js';
export const developer=typeof window!=='undefined'&&window===window.top&&['dev','developer'].some(k=>new URLSearchParams(window.location.search).has(k));
export const levels=['Info','OK','Warn','Err','Stream','Debug'];
export function clean(value){
 const raw=String(value??'').slice(0,8192);
 if(/(?:^|[\s{,"'])((?:auth|pwd|key|session|sid|pin|otp|csrf|jwt|token|body|pass|form|code_verifier|access[_-]?key)["']?\s*[:=])|-----BEGIN|private.?key|authorization|set-cookie|cookie\b|bearer\s|pass(word|phrase|wd)|api.?key|token\b|secret|credential|session.?id|mnemonic|formdata|request.?body|recovery.?key|signature\s*[:=]/i.test(raw))return '[sensitive message omitted]';
 // Match URLs and local paths together so a sanitized https:// origin is
 // never reinterpreted as a Windows drive path on a second pass.
 return raw.replace(/(?:blob:)?(?:https?|wss?):\/\/[^\s<>"']+|(?:file:|[a-z]:[\\/]|\/(?:home|Users|private|var|tmp)\/)[^\n]*/gi,address=>{
  const position=address.match(/:\d+:\d+$/)?.[0]||'';
  if(!/^(?:blob:)?(?:https?|wss?):\/\//i.test(address))return '[local file]'+position;
  try{return new URL(address.replace(/^blob:/i,'')).origin+'/…'+position}
  catch{return '[address]'}
 })
 .replace(/(?:data:|[?#])[^\s]+|[\w+/-]{36,}={0,2}|[\w.+-]+@[\w.-]+/gi,'[redacted]').replace(/[\x00-\x09\x0b-\x1f\u202a-\u202e\u2066-\u2069]/g,' ');
}
// Self-contained because the renderer serializes this function into the opaque frame.
export function capture(host,emit){
 let start=0,count=0,lost=0,busy=false,timer;
 function report(level,args){
  if(busy)return;
  busy=true;
  try{
   const now=Date.now();
   if(now-start>=1000){start=now;count=0}
   if(++count>160){lost++;if(!timer)timer=setTimeout(()=>{timer=null;emit('Warn','Rate limit dropped '+lost+' messages');lost=0},1000);return}
   const seen=new WeakSet();let budget=64;
   function format(v,d=0){
    if(--budget<0)return '…';
    if(!v||typeof v!=='object')return typeof v==='function'?'[function]':String(v).slice(0,4096);
    if(seen.has(v))return '[circular]';seen.add(v);
    if(v instanceof Error)return String(v.stack||v.message).slice(0,4096);
    if(d>3)return '…';
    const list=Array.isArray(v),fields=[];
    for(const k in v){
     if(budget<1||fields.length===16){fields.push('…');break}
     const p=Object.getOwnPropertyDescriptor(v,k);if(!p)continue;
     fields.push((list?'':k.slice(0,80)+': ')+('value' in p?format(p.value,d+1):'[accessor]'));
    }
    return (list?'[':'{')+fields.join(', ')+(list?']':'}');
   }
   const s=args.slice(0,16).map(v=>format(v)).join(' ');
   emit(level,s.length>8192?s.slice(0,8180)+' [truncated]':s);
  }catch{}finally{busy=false}
 }
 for(const [name,level] of Object.entries({log:'Info',info:'Info',warn:'Warn',error:'Err',trace:'Debug',debug:'Debug',assert:'Err'})){
  try{
   const original=host.console[name];if(typeof original!=='function')continue;
   host.console[name]=function(...args){
    const result=Reflect.apply(original,host.console,args);
    if(name==='assert'){if(args[0])return result;args[0]='Assertion failed'}
    if(name==='trace')args.push(new Error('Trace'));
    report(level,args);return result;
   };
  }catch{}
 }
 host.addEventListener('error',e=>report('Err',e.error?[e.error]:[e.message||'Resource failed',e.target?.tagName||'',e.filename||'',e.lineno||'',e.colno||'']),true);
 host.addEventListener('unhandledrejection',e=>report('Err',['Unhandled rejection',e.reason]));
}
// Most entries are never searched. Build the original non-enumerable index
// only for rows actually queried, using the same fields as the log writer.
function searchText(){
 const {level,source,message,tab,origin,transport,status,ms,timing,request,active,pending,limit}=this;
 const value=[level,source,message,tab,origin,transport,status,ms,timing,request,active,pending,limit]
  .filter(item=>typeof item!=='object').join(' ').toLowerCase();
 Object.defineProperty(this,'search',{value,configurable:false});
 return value;
}
const searchProperty={get:searchText,configurable:true};

export class History {
 constructor(){
  this.limit=defaultLogLimit;
  this.seq=0;
  this.clear();
 }
 get size(){return this.rows.length}
 get firstId(){return this.seq-this.size+1}
 clear(){
  this.rows=[];
  this.head=this.dropped=0;
  this.last=null;
  this.lastKey=null;
  this.recentErrors=new Map();
  this.changed?.();
 }
 at(index){
  if(index<0||index>=this.size)return;
  return this.rows[(this.head+index)%this.size];
 }
 byId(id){return this.at(id-this.firstId)}
 *entries(afterId=0){
  for(let index=Math.max(0,afterId-this.firstId+1);index<this.size;index++)yield this.at(index);
 }
 values(){return Array.from(this.entries())}
 resize(limit){
  if(limit===this.limit)return;
  if(limit!==unlimitedLogLimit&&(!Number.isSafeInteger(limit)||limit<1))return;
  const excess=limit===unlimitedLogLimit?0:Math.max(0,this.size-limit);
  if(excess||this.head){
   this.rows=Array.from(this.entries(this.firstId+excess-1));
   this.head=0;
  }
  this.limit=limit;
  this.dropped+=excess;
  this.changed?.();
 }
 add(level,source,message,fields={}){
  const {tab,transport,status,ms,timing,request,active,pending,limit}=fields;
  let origin;
  try{
   if(fields.url){
    const url=new URL(fields.url);
    if(/^(https?|wss?):$/.test(url.protocol))origin=url.origin.slice(0,300);
   }
  }catch{}
  const row={level,source,message:clean(message),tab,origin,transport,status,ms,timing,request,active,pending,limit};
  const key=JSON.stringify(row);
  if(this.last&&this.lastKey===key){
   this.last.count++;
   this.changed?.();
   return this.last;
  }
  // Chatty sites can alternate console and renderer reports of the same
  // fault. Count short bursts per tab and origin without merging requests.
  const burst=level==='Err'&&(source==='Website'||source==='Renderer')&&request==null&&!timing&&row.message.length<=1024;
  const now=Date.now();
  let signature;
  if(burst){
   signature=JSON.stringify({...row,message:row.message.replace(/^\d{1,2}:\d\d:\d\d(?:\.\d+)?(?: [AP]M)?\s+(?=\[ERROR\])/i,'')});
   const previous=this.recentErrors.get(signature);
   if(previous&&now>=previous.time&&now-previous.time<2000){
    const entry=this.byId(previous.id);
    if(entry){entry.count++;this.changed?.();return entry}
   }
  }
  Object.defineProperty(row,'search',searchProperty);
  Object.assign(row,{id:++this.seq,time:new Date().toISOString(),count:1});
  if(this.limit===unlimitedLogLimit||this.size<this.limit)this.rows.push(row);
  else{
   this.rows[this.head]=row;
   this.head=(this.head+1)%this.limit;
   this.dropped++;
  }
  if(burst){
   this.recentErrors.delete(signature);
   if(this.recentErrors.size>=32)this.recentErrors.delete(this.recentErrors.keys().next().value);
   this.recentErrors.set(signature,{id:row.id,time:now});
  }
  this.last=row;
  this.lastKey=key;
  this.changed?.();
  return row;
 }
}
export const historyLog=new History();
export function record(...args){try{return historyLog.add(...args)}catch{}}
export function matches(r,{level,q,scope,transport,tab,origin}){
 return (!level||level===r.level)&&(!q||r.search.includes(q.toLowerCase()))&&(!transport||transport===r.transport)&&
 (!scope||(scope==='Tab'?tab!=null&&r.tab===tab:scope==='Site'?!!origin&&r.origin===origin:scope==='Requests'?!!r.request:r.source===scope));
}
export function report(rows,json=false){
 const meta={schema:1,version:VERSION,exported:new Date().toISOString(),evicted:historyLog.dropped};
 return json?JSON.stringify({...meta,entries:rows},null,2):'VOID III v'+VERSION+' · '+meta.exported+' · evicted '+meta.evicted+'\n'+rows.map(r=>JSON.stringify(r)).join('\n');
}
// Serialize the retained snapshot in bounded batches, independently of the UI preview.
export async function reportBlob(rows,json=false,evicted=historyLog.dropped,signal){
 const meta={schema:1,version:VERSION,exported:new Date().toISOString(),evicted};
 const parts=[json?JSON.stringify(meta).slice(0,-1)+',"entries":[':'VOID III v'+VERSION+' · '+meta.exported+' · evicted '+evicted];
 for(let i=0;i<rows.length;i+=500){
  signal?.throwIfAborted();
  const block=rows.slice(i,i+500).map(row=>JSON.stringify(row));
  parts.push(new Blob([(json?(i?',':''):'\n')+block.join(json?',':'\n')]));
  if(i+500<rows.length)await (globalThis.scheduler?.yield?.()??new Promise(resolve=>setTimeout(resolve,0)));
 }
 if(json)parts.push(']}');
 return new Blob(parts,{type:json?'application/json':'text/plain'});
}
export function summary(row,mode,connection){
 const related=[];
 for(let index=Math.min(historyLog.size-1,row.id-historyLog.firstId-1);index>=0&&related.length<5;index--){
  const previous=historyLog.at(index);
  if(previous.tab===row.tab&&previous.origin===row.origin)related.push(previous);
 }
 related.reverse();
 return ['VOID III v'+VERSION,'Build SHA-256 unavailable',navigator.userAgent,'Transport '+mode+' · Connection '+connection,'Error #'+row.id,JSON.stringify(row,null,2),'Preceding events in this context',...related.map(r=>JSON.stringify(r))].join('\n');
}
