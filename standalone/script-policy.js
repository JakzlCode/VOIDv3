const types=new Set(['application/ecmascript','application/javascript','application/x-ecmascript','application/x-javascript','text/ecmascript','text/javascript','text/jscript','text/livescript','text/x-ecmascript','text/x-javascript',...Array.from({length:6},(_,i)=>`text/javascript1.${i}`)]);
export const scriptType=value=>String(value||'').split(';')[0].trim().toLowerCase();
export const javascriptType=value=>types.has(scriptType(value));
export const executableScript=value=>!String(value||'').trim()||scriptType(value)==='module'||javascriptType(value);
export function scriptResponse(response,module=false){
 const headers=new Headers(response.headers),mime=scriptType(headers.get('content-type'));
 if(response.status>=400)return {kind:'http',status:response.status,mime,message:'The script request was rejected.'};
 if(module&&!javascriptType(mime)||headers.get('x-content-type-options')?.toLowerCase()==='nosniff'&&!javascriptType(mime)||/^(image|audio|video)\//.test(mime)||mime==='text/csv')return {kind:'mime',status:response.status,mime,message:'The response has an unsupported script MIME type.'};
 return null;
}
export function diagnosticUrl(value,base){try{const url=new URL(value,base);return /^https?:$/.test(url.protocol)?(url.origin+url.pathname).slice(0,2048):url.protocol==='data:'?'[embedded script]':'[page script]';}catch{return '[page script]';}}
export function normalizeImportMap(map,base){
 const normalize=table=>Object.fromEntries(Object.entries(table||{}).map(([key,value])=>{try{return [/^(https?:|\.|\/)/.test(key)?new URL(key,base).href:key,value===null?null:new URL(value,base).href];}catch{return [key,null];}}));
 const scopes={};for(const [scope,entries]of Object.entries(map.scopes||{}))try{scopes[new URL(scope,base).href]=normalize(entries);}catch{}
 return {imports:normalize(map.imports),scopes};
}
export function resolveModule(spec,base,map={imports:{},scopes:{}}){
 const key=/^(https?:|\.|\/)/.test(spec)?new URL(spec,base).href:spec;
 const lookup=table=>{if(Object.hasOwn(table,key))return {found:true,value:table[key]};const prefix=Object.keys(table).filter(prefix=>prefix.endsWith('/')&&key.startsWith(prefix)).sort((a,b)=>b.length-a.length)[0];return prefix?{found:true,value:table[prefix]===null?null:table[prefix]+key.slice(prefix.length)}:{found:false};};
 for(const scope of Object.keys(map.scopes||{}).filter(scope=>base.startsWith(scope)).sort((a,b)=>b.length-a.length)){const result=lookup(map.scopes[scope]);if(result.found){if(result.value===null)throw new Error('The import map blocks this module.');return result.value;}}
 const result=lookup(map.imports||{});if(result.found){if(result.value===null)throw new Error('The import map blocks this module.');return result.value;}
 if(!/^(https?:|\.|\/)/.test(spec))throw new Error('The module specifier could not be resolved.');return new URL(spec,base).href;
}
