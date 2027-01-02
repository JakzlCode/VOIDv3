import {serverFields} from './server-fields.js';
// Accept a server root, never an embedded password or a signed query.
export function bareRoot(value){
 if(typeof value!=='string'||value.length>2048||!/^https?:\/\//i.test(value.trim())||/[?#\\\x00-\x1f]/.test(value))return '';
 try{
  const url=new URL(value);
  if(url.username||url.password||url.protocol!=='https:'&&!['127.0.0.1','[::1]','localhost'].includes(url.hostname))return '';
  url.pathname=url.pathname.replace(/\/+$/,'').replace(/\/v3$/,'')+'/';
  return url.href.length<=2048?url.href:'';
 }catch{return '';}
}
export function transportConfig(value){
 const endpoint=bareRoot(value?.endpoint),backup=bareRoot(value?.backup);
 if(Array.isArray(value?.servers))return fromServers(value.mode,value.servers);
 return {mode:['bare','hybrid'].includes(value?.mode)?value.mode:'wisp',endpoint,...(backup&&endpoint&&backup!==endpoint?{backup}:{})};
}
// Add canonical HTTPS roots only after operator permission and standalone validation.
// Newly approved roots are opt-in. Never expand an existing user's active routes.
export const builtInBare=Object.freeze([]);
export function bareInventory(rows,catalog){
 const known=new Map(catalog.map(server=>[server.endpoint,server]));
 const result=rows.map(({builtin,...row})=>{
  const preset=known.get(row.endpoint);
  if(!preset)return row;
  known.delete(row.endpoint);
  return {...row,name:row.name||preset.name,builtin:true};
 });
 for(const {endpoint,name} of known.values())result.push({endpoint,name,enabled:false,builtin:true});
 return result;
}
export function bareServers(config){
 const rows=config.servers||[config.endpoint,config.backup].filter(Boolean).map(endpoint=>({endpoint,name:'',enabled:true}));
 return bareInventory(rows,builtInBare);
}
export function fromServers(mode,rows){
 const servers=[],seen=new Set(),active=[];
 for(const row of rows.slice(0,210)){
  const endpoint=bareRoot(row?.endpoint);
  if(!endpoint||seen.has(endpoint))continue;
  seen.add(endpoint);
  const enabled=row.enabled===true&&active.length<8;
  if(enabled)active.push(endpoint);
  servers.push({...serverFields(row,endpoint),enabled});
 }
 return {...transportConfig({mode,endpoint:active[0],backup:active[1]}),servers};
}
