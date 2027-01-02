import {relayUrl,configuredRelays,checkedRelayConfig} from './relay-config.js';
import {bareRoot,bareServers,fromServers} from './transport-config.js';

export const maxBytes=524288,maxEntries=200;
const clean=x=>typeof x==='string'||typeof x==='number'?String(x).trim().slice(0,80):'';
const key=x=>(typeof x==='string'?x:'').toLowerCase().replace(/[^a-z0-9]/g,'');
const urlPattern=/\b(?:https?|wss?):\/\/[^\s<>()[\]"'|]+/gi;
export function speed(value){
 const text=clean(value),m=text.match(/^(\d+(?:\.\d+)?)\s*([kmgt]?)(i?)([bB]|bits?|bytes?)\s*(?:\/s(?:ec)?|ps)$/i);
 if(!m)return text;
 const bytes=m[4]==='B'||/^byte/i.test(m[4]);
 return Number((Number(m[1])*(m[3]?1024:1000)**' kmgt'.indexOf(m[2].toLowerCase())/(bytes?1:8)/1e6).toPrecision(6))+' MB/s';
}
function csv(text){
 const rows=[];let row=[],s='',quoted=false;
 for(let i=0;i<=text.length;i++){
  const ch=text[i]??'\n';
  if(ch==='"'){
   if(quoted&&text[i+1]==='"'){s+='"';i++;}else quoted=!quoted;
  }else if(!quoted&&(ch===','||ch==='\n')){
   row.push(s.trim());s='';
   if(row.length>64||rows.length>5000)throw Error('Too many columns or rows.');
   if(ch==='\n'){if(row.some(Boolean))rows.push(row);row=[];}
  }else s+=ch;
 }
 if(quoted)throw Error('Unclosed CSV quotation.');
 return rows;
}
function records(text,ext){
 const result=[];
 if(ext==='json'||!ext&&/^[{[]/.test(text)){
  let parsed;try{parsed=JSON.parse(text);}catch{throw Error('Invalid JSON file.');}
  function walk(o,depth=0,hint='',provider=''){
   if(depth>6||result.length>5000)throw Error('List is too large or deeply nested.');
   if(Array.isArray(o)){for(const item of o)walk(item,depth+1,hint,provider);return;}
   if(!o||typeof o!=='object'){result.push({url:o,type:hint,provider});return;}
   const groups=Object.entries(o).filter(([k,v])=>v&&typeof v==='object'&&/^(?:servers|providers|urls|endpoints|bare(?:v3)?(?:urls|servers)?|wisp(?:urls|servers)?)$/.test(key(k)));
   if(!groups.length)result.push({type:hint,provider,...o});
   else for(const [k,v] of groups)walk(v,depth+1,/^bare/i.test(k)?'bare':/^wisp/i.test(k)?'wisp':hint,o.provider||o.name||provider);
  }
  walk(parsed);return result;
 }
 let header;
 const table=cells=>{
  if(cells.some(c=>/^(?:wisp|bare|server)?(?:url|endpoint|address)$/.test(key(c)))){header=cells;return;}
  if(cells.every(c=>/^:?-+:?$/.test(c)))return;
  if(header)result.push(Object.fromEntries(header.map((h,i)=>[h,cells[i]])));
  else result.push({url:cells[0],download:cells[3],upload:cells[4]});
 };
 if(ext==='csv'){for(const row of csv(text)){if(row[0].startsWith('#'))header=null;else table(row);}return result;}
 for(const line of text.split(/\r?\n/)){
  if(!line.trim()||/^\s*#/.test(line))continue;
  if(line.includes('|')){table(line.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim()));continue;}
  const urls=line.match(urlPattern);
  if(!urls)result.push({url:line.trim()});
  else {const name=line.slice(0,256).match(/\[([^\]]+)\]\(/)?.[1];for(const url of urls)result.push({url,name});}
 }
 return result;
}
export function parseList(text,filename,existing=[]){
 if(text.length>maxBytes)throw Error('Maximum file size is 512 KiB.');
 const seen=new Set(existing.map(s=>s.endpoint)),out={servers:[],duplicates:0,invalid:0,unsupported:0,wisp:0,bare:0};
 
 const rows=records(text.trim(),filename.split('.').pop().toLowerCase());
 if(rows.length>5000)throw Error('Use at most 5,000 source rows.');
 for(const row of rows){
  const obj=Object.create(null);
  for(const [k,v] of Object.entries(row)){
   const label=key(k);if(label.length>80)continue;obj[label]=v;
   const dir=/^(download|down|dl)/.test(label)?'download':/^(upload|up|ul)/.test(label)?'upload':'';
   if(dir&&clean(v)){
    const unit=k.match(/([kKmMgGtT]?i?[bB](?:ps|\/s))\)?$/)?.[1];
    const val=speed(clean(v)+(unit&&/^[\d.]+$/.test(clean(v))?' '+unit:''));
    if(!obj[dir+'Value']||val.endsWith(' MB/s'))obj[dir+'Value']=val;
   }
  }
  const candidate=(obj.url||obj.endpoint||obj.address||obj.serverurl||obj.wispurl||obj.bareurl||obj.wisp||obj.bare||obj.server||'');
  const raw=typeof candidate==='string'?candidate.trim():'';
  if(raw.length>2200){out.invalid++;continue;}
  const url=raw.match(/^\[.*?\]\(([^)]+)\)$/)?.[1]||raw.replace(/^<|>$/g,'');
  const type=/^wss:/i.test(url)?'wisp':'bare',hint=key(obj.transport||obj.protocol||obj.type||''),version=clean(obj.protocolversion||obj.wispversion||obj.version||obj.ver||([obj.bareversions].flat().some(v=>/\bv?3\b/i.test(clean(v)))?'v3':clean(obj.bareversions)));
  if(!url||url.length>2048||/[\s?#\\]/.test(url)||!url.includes('://')){out.invalid++;continue;}
  if(!/^(wss|https?):\/\//i.test(url)||hint&&!(type==='bare'?/^(bare(v?3)?|https?)$/:/^(wisp(v?[12])?|wss)$/).test(hint)||version&&!(type==='bare'?/^v?3(\.0)?$/i:/^v?[12](\.\d+)?$/i).test(version)||/\/v(?!3\/?$)\d+\/?$/i.test(url)&&type==='bare'){out.unsupported++;continue;}
  let endpoint;try{endpoint=type==='bare'?bareRoot(url):relayUrl(url);}catch{}
  if(!endpoint){out.invalid++;continue;}
  if(seen.has(endpoint)){out.duplicates++;continue;}
  if(out.servers.length>=maxEntries)throw Error('Split the list into groups of up to 200 unique servers.');
  seen.add(endpoint);out[type]++;
  out.servers.push({type,endpoint,name:clean(obj.name||obj.servername||obj.label||raw.match(/^\[(.*?)\]/)?.[1]),imported:true,enabled:false,provider:clean(obj.provider||obj.providername||obj.operator),version,download:obj.downloadValue||'',upload:obj.uploadValue||''});
 }
 return out;
}
export function inventory({relays,transport}){
 return [...configuredRelays(relays).map(r=>({...r,type:'wisp'})),...bareServers(transport).map(r=>({...r,type:'bare'}))];
}
export function exportList(rows){
 return JSON.stringify({format:'VOID III servers 1',servers:rows.filter(r=>!r.endpoint.includes('?')&&!r.endpoint.includes('@')).map(({endpoint,type,name,provider,version,download,upload})=>({endpoint,type,name,provider,version,download,upload}))},null,2);
}
export function configuration(settings,rows,preferred=settings.relays.preferred){
 if(rows.filter(r=>!r.builtin).length>maxEntries)throw Error('Keep at most 200 manual and imported servers combined.');
 if(new TextEncoder().encode(exportList(rows)).length>maxBytes)throw Error('The combined export would exceed 512 KiB. Use a smaller list.');
 if(new Set(rows.map(r=>r.endpoint)).size!==rows.length)throw Error('Duplicate server.');
 const w=rows.filter(r=>r.type==='wisp'),b=rows.filter(r=>r.type==='bare');
 if(w.filter(r=>!r.builtin&&!r.imported).length>10||b.filter(r=>!r.builtin&&!r.imported).length>10)throw Error('Keep up to ten manual servers per type.');
 if(b.filter(r=>r.enabled).length>8)throw Error('Enable up to eight Bare roots at a time.');
 const relays=checkedRelayConfig({...settings.relays,preferred,disabled:w.filter(r=>!r.enabled).map(r=>r.endpoint),custom:w.filter(r=>!r.builtin)});
 return {relays,transport:fromServers(settings.transport.mode,b)};
}
