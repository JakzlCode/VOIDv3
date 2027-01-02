import {withSignal,ProxyFailure} from './network-policy.js';

export function mediaType(type=''){
 return /^(?:audio|video)\/|^application\/(?:dash\+xml|vnd\.apple\.mpegurl|vnd\.yt-ump|x-mpegurl|ogg)\s*(?:;|$)/i.test(type);
}

export function streamable(type){
 return mediaType(type)||/^(?:text\/(?:plain|event-stream)|application\/(?:octet-stream|x-ndjson|json-seq))\s*(?:;|$)/i.test(type);
}

// The scheduled operation owns the upstream reader until EOF, cancellation or
// timeout. Do not pass native transport exceptions or adjacent bytes to the page.
export async function pumpMedia(body,writer,signal,limit,logTiming,progress){
 const reader=body.getReader();
 let length=0;
 try{
  while(true){
   const {done,value}=await withSignal(()=>reader.read(),signal);
   if(done)break;
   if(!value.byteLength)continue;
   progress?.();
   logTiming?.read(value.byteLength);
   length+=value.byteLength;
   if(length>limit)throw new ProxyFailure('resource','Streamed response exceeded the resource limit.');
   const chunk=value.byteOffset||value.byteLength!==value.buffer.byteLength?value.slice():value;
   await withSignal(()=>writer.write(chunk),signal);
  }
  await withSignal(()=>writer.close(),signal);
  return length;
 }catch(error){
  reader.cancel().catch(()=>{});
  writer.upstreamFailed=true;
  writer.abort(new TypeError('Response stream interrupted')).catch(()=>{});
  throw error;
 }finally{reader.releaseLock();writer.releaseLock()}
}

// Keep website-provided error text, video IDs, queries and tokens out of Logs.
export function mediaFailure({mediaCode,mediaReason},page){
 if(mediaCode===2)return 'MediaError 2 · media download failed';
 if(mediaCode===3)return 'MediaError 3 · decoding failed';
 if(mediaCode===4)return 'MediaError 4 · source unsupported';
 if(mediaReason==='no-mse')return 'Media Source Extensions are unavailable in this browser.';
 if(mediaReason==='login'||mediaReason==='unavailable'){
  const host=new URL(page).hostname;
  if(/^(?:www\.|m\.)?youtube\.com$/.test(host))return mediaReason==='login'?
   'YouTube requires sign-in or verification before playback (LOGIN_REQUIRED).':
   'YouTube reported this video as unplayable (UNPLAYABLE).';
 }
 return 'Media initialization failed.';
}
