// Website icons are fetched by the proxy and decoded as images before reaching the shell.
export const ICON_LIMIT=262144;
export function iconCandidates(document,base){
 const candidates=[];
 for(const link of document.querySelectorAll('link[rel]')){
  const rel=(link.getAttribute('rel')||'').toLowerCase().split(/\s+/);
  if(!rel.some(value=>['icon','apple-touch-icon','apple-touch-icon-precomposed'].includes(value)))continue;
  const href=link.getAttribute('data-void-original')||link.getAttribute('href');if(!href)continue;
  const url=iconAddress(href,base);if(!url)continue;
  const sizes=link.getAttribute('sizes')||'',size=/\b(\d+)x\d+\b/i.exec(sizes);
  candidates.push({url,score:rel.includes('icon')?sizes==='any'?1:size?Math.abs(Number(size[1])-32)/32:2:8});
 }
 return [...new Map(candidates.sort((a,b)=>a.score-b.score).map(item=>[item.url,item])).keys()].slice(0,8);
}
export function iconAddress(value,base){
 if(typeof value!=='string'||value.length>ICON_LIMIT*1.5)return null;
 try{const url=new URL(value,base);if(url.username||url.password)return null;if(['https:','http:'].includes(url.protocol)){url.hash='';return url.href;}if(url.protocol==='data:'&&/^data:image\/(?:png|jpeg|gif|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon|ico)(?:;|,)/i.test(value))return value;}catch{}
 return null;
}
export function iconType(bytes,declared=''){
 const b=new Uint8Array(bytes),text=new TextDecoder().decode(b.subarray(0,2048)).replace(/^\uFEFF/,'').trimStart();
 if(b.length>ICON_LIMIT||b.length<4)throw new Error('Invalid website icon size');
 if(b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71)return 'image/png';
 if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b[0]===0&&b[1]===0&&b[2]===1&&b[3]===0)return 'image/x-icon';
 if(text.startsWith('GIF87a')||text.startsWith('GIF89a'))return 'image/gif';
 if(text.startsWith('RIFF')&&text.slice(8,12)==='WEBP')return 'image/webp';
 if(b.length>12&&String.fromCharCode(...b.subarray(4,8))==='ftyp'&&/^(avif|avis)$/.test(String.fromCharCode(...b.subarray(8,12))))return 'image/avif';
 if(/^(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg(?:\s|>)/i.test(text))return 'image/svg+xml';
 throw new Error('The website icon is not a supported image');
}
export function cleanIconSVG(source){
 const doc=new DOMParser().parseFromString(source,'image/svg+xml');
 if(doc.querySelector('parsererror')||doc.documentElement.localName!=='svg')throw new Error('Invalid SVG icon');
 const allowed=new Set(['svg','g','path','rect','circle','ellipse','line','polyline','polygon','defs','linearGradient','radialGradient','stop','clipPath','title','desc','use']);
 const nodes=[doc.documentElement,...doc.querySelectorAll('*')];if(nodes.length>2000)throw new Error('SVG icon is too complex');
 for(const node of nodes){if(!allowed.has(node.localName)){node.remove();continue;}for(const attribute of [...node.attributes]){
  const name=attribute.localName.toLowerCase(),value=attribute.value;
  if(name.startsWith('on')||name==='style'||name==='base'||['href','src'].includes(name)&&!/^#[\w:.-]+$/.test(value)||/(?:url\s*\(\s*['"]?(?!#)|@import|javascript:|data:)/i.test(value))node.removeAttributeNode(attribute);
 }}
 const root=doc.documentElement;root.setAttribute('xmlns','http://www.w3.org/2000/svg');return new XMLSerializer().serializeToString(root);
}
export async function rasterizeIcon(bytes,declared=''){
 const type=iconType(bytes,declared);let contents=bytes;if(type==='image/svg+xml')contents=cleanIconSVG(new TextDecoder().decode(bytes));
 const blob=new Blob([contents],{type}),url=URL.createObjectURL(blob),image=new Image();
 try{
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{image.src='';reject(new Error('Website icon decode timed out'));},2500);image.onload=()=>{clearTimeout(timer);resolve();};image.onerror=()=>{clearTimeout(timer);reject(new Error('Website icon could not be decoded'));};image.src=url;});
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth>4096||image.naturalHeight>4096)throw new Error('Invalid website icon dimensions');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=32;const context=canvas.getContext('2d');if(!context)throw new Error('Image decoding is unavailable');
  const scale=Math.min(32/image.naturalWidth,32/image.naturalHeight),width=image.naturalWidth*scale,height=image.naturalHeight*scale;
  context.drawImage(image,(32-width)/2,(32-height)/2,width,height);return canvas.toDataURL('image/png');
 }finally{image.onload=image.onerror=null;image.src='';URL.revokeObjectURL(url);}
}
export class SiteIcons {
 constructor({fetch,emit,validate=iconAddress,decode=rasterizeIcon}){Object.assign(this,{fetch,emit,validate,decode,cache:new Map(),pages:new Map(),pending:new Map()});}
 begin(page,url,signal,cacheKey=new URL(url).origin){
  this.cancel(page);const origin=new URL(url).origin,controller=new AbortController(),state={page,origin,cacheKey,url,controller,fingerprint:'',releases:new Set()};this.pages.set(page,state);
  const cancel=()=>this.cancel(page,state);signal?.addEventListener('abort',cancel,{once:true});state.detach=()=>signal?.removeEventListener('abort',cancel);
  const cached=this.cache.get(cacheKey);this.emit(page,cached&&Date.now()-cached.time<600000?cached.data:null);
 }
 cancel(page,expected){const state=this.pages.get(page);if(!state||expected&&expected!==state)return;state.controller.abort();clearTimeout(state.timer);state.detach?.();for(const release of state.releases)release();this.pages.delete(page);}
 clear(){for(const page of [...this.pages.keys()])this.cancel(page);this.cache.clear();}
 discover(page,values=[],base){
  const state=this.pages.get(page);if(!state)return;const candidates=[];
  for(const raw of values.slice(0,8)){const value=iconAddress(raw,base||state.url);if(value&&(value.startsWith('data:')||this.validate(value)))candidates.push(value);}
  const fallback=new URL('/favicon.ico',state.url).href;if(!candidates.includes(fallback))candidates.push(fallback);
  const fingerprint=candidates.join('\n');if(state.fingerprint===fingerprint)return;state.fingerprint=fingerprint;const generation=state.generation=(state.generation||0)+1;
  for(const release of [...state.releases])release();
  clearTimeout(state.timer);state.timer=setTimeout(()=>this.load(state,candidates,generation).catch(()=>{}),0);
 }
 async load(state,candidates,generation){
  const current=()=>this.pages.get(state.page)===state&&!state.controller.signal.aborted&&state.generation===generation;
  for(const url of candidates){if(!current())return;const cached=this.cache.get(state.cacheKey);if(cached?.source===url&&Date.now()-cached.time<600000){this.emit(state.page,cached.data);return;}
   try{const data=await this.get(url,state);if(!current())return;this.cache.delete(state.cacheKey);this.cache.set(state.cacheKey,{source:url,data,time:Date.now()});while(this.cache.size>64)this.cache.delete(this.cache.keys().next().value);this.emit(state.page,data);return;}catch(error){if(error.status===429||state.controller.signal.aborted)return;}
  }
 }
 async get(url,state){
  const key=state.origin+'\n'+url;let job=this.pending.get(key);if(job?.controller.signal.aborted){this.pending.delete(key);job=null;}
  if(!job){const controller=new AbortController();job={controller,users:new Set()};job.promise=(async()=>{
   let bytes,type;
   if(url.startsWith('data:')){const comma=url.indexOf(','),header=url.slice(0,comma),payload=url.slice(comma+1);type=header.slice(5).split(';')[0];bytes=/;base64$/i.test(header)?Uint8Array.from(atob(payload),c=>c.charCodeAt(0)):new TextEncoder().encode(decodeURIComponent(payload));}
   else{const result=await this.fetch(url,{siteIcon:true,source:state.url,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(6000)]),resource:true,tabId:state.page?.id,credentials:'include',priority:4,maxBytes:ICON_LIMIT});if(result.status>=400){const error=new Error('Website icon request failed');error.status=result.status;throw error;}bytes=result.bytes;type=new Headers(result.headers).get('content-type')||'';}
   return this.decode(bytes,type);
  })().finally(()=>{if(this.pending.get(key)===job)this.pending.delete(key);});this.pending.set(key,job);}
  const consumer={};job.users.add(consumer);const release=()=>{state.releases.delete(release);job.users.delete(consumer);if(!job.users.size)job.controller.abort();};state.releases.add(release);
  try{return await job.promise;}finally{release();}
 }
}
