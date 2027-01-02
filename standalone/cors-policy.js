import {checkResourceCors} from './resource-policy.js';
import {ProxyFailure} from './network-policy.js';
const fail=()=>{throw new ProxyFailure('cors','The website does not permit this cross-origin request.');};
const forbidden=/^(host|cookie|origin|referer|connection|content-length|sec-)/i;
const unsafeByte=/[\x00-\x08\x0a-\x1f\x7f"():<>?@\[\]{}\\]/;
export function unsafeHeaders(headers){return [...new Headers(headers)].filter(([name,value])=>{
 if(forbidden.test(name))return false;if(value.length>128)return true;
 if(name==='accept')return unsafeByte.test(value);
 if(['accept-language','content-language'].includes(name))return !/^[0-9A-Za-z *,\-.;=]*$/.test(value);
 if(name==='content-type')return unsafeByte.test(value)||!['application/x-www-form-urlencoded','multipart/form-data','text/plain'].includes(value.split(';')[0].trim().toLowerCase());
 if(name==='range')return !/^bytes=\d+-\d*$/.test(value);
 return true;
}).map(([name])=>name);}
export function fetchPolicy(transport,context,options){
 const origin=new URL(context.url).origin,credentials=options.credentials||'same-origin',mode=options.mode||'cors';
 const preflight=async(url,{method,headers,signal,adapter=transport})=>{
  if(new URL(url).origin===origin)return;const unsafe=unsafeHeaders(headers),simple=['GET','HEAD','POST'].includes(method);
  if(mode==='same-origin'||mode==='no-cors'&&(!simple||unsafe.length))fail();
  if(mode==='no-cors'||simple&&!unsafe.length)return;
  context.preflights??=new Map();const key=JSON.stringify([url,method,unsafe.sort(),credentials]);if(context.preflights.get(key)>Date.now())return;
  const r=await adapter.request(url,{method:'OPTIONS',headers:{'Access-Control-Request-Method':method,...(unsafe.length?{'Access-Control-Request-Headers':unsafe.join(', ')}:{})},source:context.url,credentials:'omit',cors:true,redirect:'error',signal,maxBytes:1024*1024});
  if(r.status<200||r.status>=300)fail();checkResourceCors(r,context.url,credentials);const h=new Headers(r.headers),methods=(h.get('access-control-allow-methods')||'').split(',').map(x=>x.trim()),names=(h.get('access-control-allow-headers')||'').toLowerCase().split(',').map(x=>x.trim());
  if(!simple&&!methods.includes(method)&&!(methods.includes('*')&&credentials!=='include'))fail();
  if(unsafe.some(name=>!names.includes(name)&&!(name!=='authorization'&&names.includes('*')&&credentials!=='include')))fail();
  const seconds=Math.min(300,Math.max(0,Number(h.get('access-control-max-age')||5)||0));if(context.preflights.size>=128)context.preflights.delete(context.preflights.keys().next().value);context.preflights.set(key,Date.now()+seconds*1000);
 };
 return {beforeRequest:preflight,checkResponse:response=>{if(mode!=='no-cors')checkResourceCors(response,context.url,credentials);}};
}
export function exposedResponse(response,source,options){
 const manual=options.redirect==='manual'&&[301,302,303,307,308].includes(response.status),cross=new URL(response.url).origin!==new URL(source).origin;
 // Filtering belongs in the privileged bridge: website code can bypass Fetch's wrapper.
 if(manual||cross&&options.mode==='no-cors')return {type:manual?'opaqueredirect':'opaque',url:'',status:0,statusText:'',headers:[],bytes:new ArrayBuffer(0)};
 if(!cross)return response;
 const h=new Headers(response.headers),exposed=(h.get('access-control-expose-headers')||'').toLowerCase().split(',').map(s=>s.trim()),allowed=new Set(['cache-control','content-language','content-length','content-type','expires','last-modified','pragma',...exposed]);
 return {...response,headers:[...h].filter(([name])=>!['set-cookie','set-cookie2'].includes(name)&&(allowed.has(name)||exposed.includes('*')&&options.credentials!=='include'))};
}
