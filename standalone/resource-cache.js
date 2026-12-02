import {withSignal} from './network-policy.js';
const jobs=new WeakMap();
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
 if(!promise){
  const controller=new AbortController();job={controller,users:0,settled:false};
  const scope=resourceScope(context,AbortSignal.any([context.rootSignal||context.signal,controller.signal]));
  promise=Promise.resolve().then(()=>{scope.signal.throwIfAborted();return load(scope);});jobs.set(promise,job);
  if(context.assets.size>=400)context.assets.delete(context.assets.keys().next().value);context.assets.set(key,promise);
  promise.then(result=>{job.settled=true;context.assets.account?.(key,promise,result);},()=>{job.settled=true;if(context.assets.get(key)===promise)context.assets.delete(key);});
 }
 if(job)job.users++;
 try{return await withSignal(()=>promise,context.signal);}finally{
  if(job&&!--job.users&&!job.settled){if(context.assets.get(key)===promise)context.assets.delete(key);job.controller.abort(new DOMException('Resource no longer needed','AbortError'));}
 }
}
