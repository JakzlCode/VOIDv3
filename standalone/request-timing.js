// One clock per admitted request. Retries and redirects keep its scheduler slot.
export class RequestTiming {
 constructor(queuedAt=performance.now()){
  this.queuedAt=queuedAt;
  this.retries=0;
  this.retryWait=0;
 }
 start(at=performance.now()){this.startedAt=at;}
 nextResponse(){this.headersAt=this.firstByteAt=undefined;}
 headers(){this.headersAt=performance.now();}
 read(byteLength){
  if(byteLength&&this.firstByteAt===undefined)this.firstByteAt=performance.now();
 }
 openStream(){this.streamAt=performance.now();}
 finish(at=performance.now()){
  if(this.final)return this.final;
  const start=this.startedAt;
  const elapsed=(end,begin)=>end===undefined||begin===undefined?null:Math.round(end-begin);
  this.final=Object.freeze({
   queueMs:elapsed(start??at,this.queuedAt),
   executionMs:elapsed(at,start),
   headersMs:elapsed(this.headersAt,start),
   firstByteMs:elapsed(this.firstByteAt,start),
   totalMs:elapsed(at,this.queuedAt),
   retries:this.retries,
   retryWaitMs:this.retries?Math.round(this.retryWait):null,
   streamOpenMs:elapsed(this.streamAt,start),
   streamMs:elapsed(at,this.streamAt)
  });
  // No stream was opened if the origin only returned a media content type.
  return this.final;
 }
}
