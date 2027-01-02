import {serverFields} from './server-fields.js';
// Shared by persistence, the settings view and the existing connection manager.
export const relayEndpoints=['wss://wisp.mercurywork.shop/','wss://anura.pro/','wss://wisp.terbiumon.top/wisp/','wss://mages.io/wisp/','wss://motor-cycle-part.org/wisp/'];
export const MAX_CUSTOM_RELAYS=10;
export const defaultRelayConfig=()=>({mode:'automatic',preferred:relayEndpoints[0],fallback:true,disabled:[],custom:[]});
export function relayUrl(value){
 if(typeof value!=='string'||value.length>2048||/[\s\\]/.test(value.trim()))throw new Error('Enter a valid wss:// endpoint without spaces.');
 let url;try{url=new URL(value.trim());}catch{throw new Error('Enter a valid wss:// endpoint.');}
 if(url.protocol!=='wss:'||!url.hostname||url.username||url.password||value.includes('#'))throw new Error('Use wss:// without credentials or a fragment.');
 return url.href;
}
export function normalizeRelayConfig(value){
 const source=value&&typeof value==='object'?value:{},seen=new Set(relayEndpoints),custom=[];let imported=0,manual=0;
 for(const item of Array.isArray(source.custom)?source.custom:[]){
  try{const endpoint=relayUrl(item?.endpoint);if(seen.has(endpoint)||(item.imported===true?imported>=200:manual>=MAX_CUSTOM_RELAYS))continue;seen.add(endpoint);if(item.imported===true)imported++;else manual++;custom.push(serverFields(item,endpoint));}catch{}
 }
 const disabled=[...new Set((Array.isArray(source.disabled)?source.disabled:[]).filter(endpoint=>seen.has(endpoint)))];
 if(disabled.length===seen.size)disabled.splice(0,1);
 const enabled=[...relayEndpoints.filter(endpoint=>!disabled.includes(endpoint)),...custom.map(item=>item.endpoint).filter(e=>!disabled.includes(e))];
 return {mode:source.mode==='manual'?'manual':'automatic',preferred:enabled.includes(source.preferred)?source.preferred:enabled[0],fallback:source.fallback!==false,disabled,custom};
}
export function configuredRelays(config){const c=normalizeRelayConfig(config);return [...relayEndpoints.map(endpoint=>({endpoint,name:'',builtin:true,enabled:!c.disabled.includes(endpoint)})),...c.custom.map(item=>({...item,builtin:false,enabled:!c.disabled.includes(item.endpoint)}))];}
export function addRelay(config,value,name=''){
 const c=normalizeRelayConfig(config),endpoint=relayUrl(value);
 if(configuredRelays(c).some(item=>item.endpoint===endpoint))throw new Error('That Wisp endpoint is already configured.');
 if(c.custom.filter(r=>!r.imported).length>=MAX_CUSTOM_RELAYS)throw new Error(`Keep up to ${MAX_CUSTOM_RELAYS} custom Wisp servers.`);
 return {...c,custom:[...c.custom,{endpoint,name:String(name).trim().slice(0,80)}]};
}
export function removeRelay(config,endpoint){const c=normalizeRelayConfig(config);if(relayEndpoints.includes(endpoint))throw new Error('Built-in servers can be disabled, not deleted.');return checkedRelayConfig({...c,custom:c.custom.filter(item=>item.endpoint!==endpoint)});}
export function checkedRelayConfig(config){
 const c=normalizeRelayConfig(config);
 const enabled=[...relayEndpoints.filter(endpoint=>!config.disabled?.includes(endpoint)),...(Array.isArray(config.custom)?config.custom:[]).filter(r=>!config.disabled?.includes(r.endpoint))];
 if(!enabled.length)throw new Error('Keep at least one Wisp server enabled.');
 return c;
}
