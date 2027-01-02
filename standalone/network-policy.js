export class ProxyFailure extends Error {
 constructor(kind,message,details={}){super(message);this.name='ProxyFailure';this.kind=kind;Object.assign(this,details);}
}
export const curlCode=error=>Number(error?.code)||Number(/error code (\d+)/i.exec(error?.message||'')?.[1])||null;
export function failureKind(error){
 if(error instanceof ProxyFailure)return error.kind;
 const code=curlCode(error);
 if([51,58,60,77,83,90].includes(code))return 'certificate';
 if([5,6,7].includes(code))return 'connection';
 if(code===28||error.name==='TimeoutError')return 'response-timeout';
 if([35,59,64,66,80,82].includes(code))return 'tls';
 if(/wisp.*(?:protocol|negotiat)|(?:protocol|negotiat).*wisp/i.test(error.message||''))return 'wisp-protocol';
 if([18,52,55,56].includes(code)||/websocket|wisp|socket.*clos|connection.*reset/i.test(error.message||''))return 'transport';
 return error.name==='AbortError'?'cancelled':'resource';
}
// Unlike a bare abort signal, this also settles adapters that ignore cancellation.
// Late completions remain observed and cannot publish a response into a new generation.
export function withSignal(operation,signal){
 return new Promise((resolve,reject)=>{
  let settled=false;
  const finish=(fn,value)=>{if(settled)return;settled=true;signal?.removeEventListener('abort',abort);fn(value);};
  const abort=()=>finish(reject,signal.reason||new DOMException('Aborted','AbortError'));
  if(signal?.aborted){abort();return;}
  signal?.addEventListener('abort',abort,{once:true});
  Promise.resolve().then(()=>{if(signal?.aborted)throw signal.reason;return operation();}).then(value=>{
   if(settled){try{value?.body?.cancel().catch(()=>{});}catch{}return;}
   finish(resolve,value);
  },error=>finish(reject,error));
 });
}
export function deadline(ms,parent,error){
 const controller=new AbortController(),abort=()=>controller.abort(parent.reason);
 if(parent?.aborted)abort();else parent?.addEventListener('abort',abort,{once:true});
 // A transferred stream may outlive the header budget. Keep one timer,
 // updating its target on progress instead of scheduling a timer per chunk.
 let timer=setTimeout(()=>controller.abort(error),ms);
 function idle(timeout,reason,until=Infinity){
  let last=performance.now();
  function check(){
   const now=performance.now(),left=Math.min(timeout-(now-last),until-now);
   if(left>0)timer=setTimeout(check,Math.ceil(left));
   else controller.abort(reason);
  }
  clearTimeout(timer);
  timer=setTimeout(check,Math.min(timeout,Math.max(0,until-last)));
  return ()=>{last=performance.now()};
 }
 return {signal:controller.signal,idle,abort:reason=>controller.abort(reason),dispose(){clearTimeout(timer);parent?.removeEventListener('abort',abort);}};
}
export const retryable=error=>['connection','transport','wisp-protocol','response-timeout'].includes(failureKind(error));
export function retryDelay(value,now=Date.now()){if(!value)return 30000;const seconds=Number(value);return Math.max(1000,Math.min(120000,Number.isFinite(seconds)?seconds*1000:Date.parse(value)-now||30000));}
export function abortableDelay(ms,signal){return new Promise((resolve,reject)=>{if(signal?.aborted){reject(new DOMException('Aborted','AbortError'));return;}const abort=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);reject(new DOMException('Aborted','AbortError'));};const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);signal?.addEventListener('abort',abort,{once:true});});}
