import { validMenuPoint } from './context-menu.js';
// Website frames can request web operations, never host management or transport tuning.
export const MAX_PENDING_REQUESTS=2048;
const requestTypes=new Set(['fetch','resource','css','srcset','script','module','worker','socket-open']);
const messages=new Set([...requestTypes,'console-entry','audio-state','ready','visible','loaded','scrolling-installed','cancel-request','socket-send','socket-close','favicon','script-diagnostic','cookie','storage','navigate','reload','history','traverse','title','performance','shortcut','context-menu','context-menu-position','context-menu-dismiss']);
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const text=(v,max=65536)=>typeof v==='string'&&v.length<=max;
export const requestId=value=>Number.isSafeInteger(value)&&value>0;
const requireValue=(condition)=>{if(!condition)throw new Error('Invalid page request.');};
export const validContextProof=value=>typeof value==='string'&&/^[a-f0-9]{32}$/.test(value);
function headers(value){
 requireValue(value===undefined||object(value)||Array.isArray(value)&&value.length<=256);
 const h=new Headers(value||{});let length=0,count=0;for(const [k,v]of h){length+=k.length+v.length;requireValue(++count<=256&&length<=65536);}return [...h];
}
function body(value){requireValue(value===undefined||value===null||typeof value==='string'||value instanceof ArrayBuffer||ArrayBuffer.isView(value));requireValue((typeof value==='string'?value.length*2:value?.byteLength||0)<=64*1024*1024);return value;}
export function requestOptions(value={},navigation=false){
 requireValue(object(value));const permitted=navigation?['method','headers','body']:['method','headers','body','credentials','cors','mode','redirect'];
 requireValue(Object.keys(value).every(key=>permitted.includes(key)));
 const method=(value.method||'GET').toUpperCase();requireValue(text(method,32)&&/^[!#$%&'*+.^_`|~0-9A-Z-]+$/.test(method)&&!['CONNECT','TRACE','TRACK'].includes(method));
 const out={method,headers:headers(value.headers),body:body(value.body)};
 requireValue(!['GET','HEAD'].includes(method)||!out.body?.byteLength&&!out.body?.length);
 if(navigation)requireValue(['GET','POST'].includes(method)&&out.headers.every(([name,value])=>name==='content-type'&&['application/x-www-form-urlencoded','multipart/form-data','text/plain'].includes(value.split(';')[0].trim().toLowerCase())));
 if(!navigation){out.credentials=value.credentials||'same-origin';out.mode=value.mode||'cors';out.redirect=value.redirect||'follow';requireValue(['include','same-origin','omit'].includes(out.credentials)&&['cors','no-cors','same-origin'].includes(out.mode)&&['follow','error','manual'].includes(out.redirect));out.cors=out.mode==='cors';}return out;
}
export function pageMessage(raw){
 requireValue(object(raw)&&text(raw.type,32)&&messages.has(raw.type));const m={...raw};
 if(requestTypes.has(m.type))requireValue(requestId(m.requestId));else requireValue(m.requestId===undefined);
 if(['fetch','resource','socket-open','navigate','history'].includes(m.type))requireValue(text(m.url));
 if(m.type==='worker')requireValue((m.importOnly===undefined||m.importOnly===true&&m.module===false&&m.credentials==='omit')&&text(m.url)&&typeof m.module==='boolean'&&['omit','same-origin'].includes(m.credentials));
 if(m.type==='fetch')m.options=requestOptions(m.options);
 if(m.type==='navigate')m.options=requestOptions(m.options,true);
 if(m.type==='resource'){
  requireValue([undefined,'','auto','high','low'].includes(m.fetchPriority));
  m.kind=m.kind||'asset';requireValue(['asset','script','css','document'].includes(m.kind)&&[undefined,true,false].includes(m.module));const o=m.options||{};
  requireValue(object(o)&&Object.keys(o).every(k=>['integrity','cors','credentials'].includes(k))&&[undefined,true,false].includes(o.cors)&&[undefined,'include','same-origin','omit'].includes(o.credentials)&&['undefined','string'].includes(typeof o.integrity));requireValue(!o.integrity||text(o.integrity,8192));m.options={...o};
 }
 if(['css','script','srcset'].includes(m.type))requireValue(text(m.source,m.type==='srcset'?1048576:32*1024*1024)&&[undefined,true,false].includes(m.module));
 if(m.type==='module')requireValue(m.specifier?text(m.specifier)&&(!m.base||text(m.base)):text(m.url));
 if(m.type.startsWith('socket-'))requireValue(text(m.socketId,128)&&m.socketId.length>0);
 if(m.type==='socket-open'){m.protocols??=[];requireValue(Array.isArray(m.protocols)&&m.protocols.length<=32&&m.protocols.every(p=>text(p,256)&&/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(p))&&new Set(m.protocols).size===m.protocols.length);}
 if(m.type==='socket-send')body(m.data);
 if(m.type==='cancel-request')requireValue(requestId(m.id));
 if(m.type==='audio-state')requireValue(typeof m.active==='boolean'&&typeof m.limited==='boolean');
 if(m.type==='cookie')requireValue(text(m.value,8192));
 if(m.type==='storage')requireValue(['local','session'].includes(m.kind)&&object(m.items));
 if(m.type==='favicon')requireValue(Array.isArray(m.icons)&&m.icons.length<=8&&m.icons.every(v=>text(v,393216)));
 if(m.type==='title')requireValue(text(m.title,4096));
 if(m.type==='shortcut')requireValue(text(m.binding,128));
 if(m.type==='context-menu'||m.type==='context-menu-position'||m.type==='context-menu-dismiss'){
  const fields=m.type==='context-menu'?['x','y','link','image','text']:m.type==='context-menu-position'?['x','y','ticket']:[];
  requireValue(validContextProof(m.contextProof)&&Object.keys(m).every(key=>fields.includes(key)||['voidPage','type','contextProof'].includes(key)));
  if(m.type!=='context-menu-dismiss')requireValue(validMenuPoint(m));
  if(m.type==='context-menu')requireValue([m.link,m.image].every(value=>value===undefined||text(value,8192))&&(m.text===undefined||text(m.text,2000)));
  if(m.type==='context-menu-position')requireValue(text(m.ticket,36)&&m.ticket.length===36);
 }
 if(m.type==='traverse')requireValue(Number.isSafeInteger(m.delta));
 if(m.type==='history'){requireValue(['push','replace'].includes(m.action));requireValue(boundedState(m.state));}
 if(m.type==='console-entry')requireValue(text(m.message,8192)&&['Info','Debug','Warn','Err'].includes(m.level)&&Object.keys(m).every(k=>['voidPage','type','message','level'].includes(k)));
 if(m.type==='script-diagnostic')requireValue((m.url===undefined||text(m.url))&&(m.line===undefined||Number.isSafeInteger(m.line)));
 if(m.type==='performance'){requireValue(object(m.page));m.page=Object.fromEntries(['loadTime','fcp','resources'].map(k=>[k,Number.isFinite(m.page[k])&&m.page[k]>=0?m.page[k]:null]));}
 return m;
}
export function boundedState(value){
 const seen=new Set(),pending=[value];let count=0,bytes=0;
 while(pending.length){const v=pending.pop();if(++count>10000)return false;if(typeof v==='string'){if((bytes+=v.length*2)>2097152)return false;}else if(v&&typeof v==='object'&&!seen.has(v)){seen.add(v);if(v instanceof ArrayBuffer||ArrayBuffer.isView(v)){if((bytes+=v.byteLength)>2097152)return false;}else if(v instanceof Map){if(v.size>10000)return false;for(const [k,item]of v)pending.push(k,item);}else if(v instanceof Set){if(v.size>10000)return false;pending.push(...v);}else{const keys=Object.keys(v);if(keys.length>10000)return false;for(const key of keys){bytes+=key.length*2;pending.push(v[key]);}}}}
 return bytes<=2097152;
}
