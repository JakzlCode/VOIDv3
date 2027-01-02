import {withSignal} from './network-policy.js';
const jobs=new WeakMap();
// No cache is shared between browsing contexts. For responses requiring
// revalidation, a new fetch is safer than reusing unvalidated data URLs.
export function reuseUntil(headers,now=Date.now()){
 const policy=headers.get('cache-control')||'';
 if(/(?:^|,)\s*(?:no-store|private|no-cache)\b/i.test(policy)||
    headers.has('vary')||headers.has('set-cookie')||headers.has('content-range')||
    /no-cache/i.test(headers.get('pragma')||''))return 0;
 const ttl=policy.match(/(?:^|,)\s*max-age\s*=\s*"?(\d+)"?\s*(?:,|$)/i);
 const date=Date.parse(headers.get('date'))||now;
 const age=Number(headers.get('age')||0)*1000;
 if(!Number.isFinite(age)||age<0)return 0;
 const lifetime=ttl?Number(ttl[1])*1000:headers.has('expires')?Date.parse(headers.get('expires'))-date:
  /\bmax-age\b/i.test(policy)?0:60000;
 return lifetime>0?now+lifetime-Math.max(0,age,now-date):0;
}
// Document-owned resolved URL strings. Live consumers continue to own their results.
export class DocumentAssetCache extends Map {
 constructor(limit=32*1024*1024){
  super();this.limit=limit;this.bytes=0;this.sizes=new Map();
 }
 account(key,promise,result){
  if(this.get(key)!==promise||this.sizes.has(key))return;
  const size=2*(key.length+(result?.url?.length||0));
  if(size>this.limit){this.delete(key);return;}
  while(this.sizes.size&&this.bytes+size>this.limit)this.delete(this.sizes.keys().next().value);
  this.sizes.set(key,size);this.bytes+=size;
 }
 delete(key){
  this.bytes-=this.sizes.get(key)||0;this.sizes.delete(key);return super.delete(key);
 }
 clear(){this.sizes.clear();this.bytes=0;super.clear();}
}
export function resourceScope(context,signal){
 const scope=Object.create(context);scope.signal=signal;
 // Share document-owned queues/counters across short-lived cancellable callers.
 for(const key of ['moduleQueue','transforms','transformBytes','transformHits','jsMs'])Object.defineProperty(scope,key,{get:()=>context[key],set:value=>{context[key]=value;}});
 return scope;
}
export async function sharedResource(context,key,load){
 context.signal.throwIfAborted();let promise=context.assets.get(key),job=promise&&jobs.get(promise);
 if(job?.settled&&job.until!==undefined&&job.until<=Date.now()){
  context.assets.delete(key);promise=null;
 }
 if(!promise){
  const controller=new AbortController();job={controller,users:0,settled:false};
  const scope=resourceScope(context,AbortSignal.any([context.rootSignal||context.signal,controller.signal]));
  scope.responsePolicy=headers=>{job.until=reuseUntil(headers)};
  promise=Promise.resolve().then(()=>{scope.signal.throwIfAborted();return load(scope);});jobs.set(promise,job);
  if(context.assets.size>=400)context.assets.delete(context.assets.keys().next().value);context.assets.set(key,promise);
  promise.then(result=>{job.settled=true;
   if(context.assets.get(key)!==promise)return;
   if(job.until!==undefined&&job.until<=Date.now())context.assets.delete(key);
   else context.assets.account?.(key,promise,result);},()=>{job.settled=true;if(context.assets.get(key)===promise)context.assets.delete(key);});
 }
 if(job)job.users++;
 try{return await withSignal(()=>promise,context.signal);}finally{
  if(job&&!--job.users&&!job.settled){if(context.assets.get(key)===promise)context.assets.delete(key);job.controller.abort(new DOMException('Resource no longer needed','AbortError'));}
 }
}
