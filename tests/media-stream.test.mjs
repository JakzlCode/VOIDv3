import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mediaType,pumpMedia} from '../standalone/media-stream.js';
import {exposedResponse} from '../standalone/cors-policy.js';
test('media types are distinct from scripts and HTML',()=>{
 for(const v of ['audio/ogg','video/webm','application/dash+xml','application/vnd.apple.mpegurl'])assert(mediaType(v));
 for(const v of ['text/html','text/javascript','application/octet-stream'])assert(!mediaType(v));
});
test('range metadata survives filtering only when exposed',()=>{
 const r={url:'https://a.test/',status:206,headers:[['content-range','bytes 0-4/9'],['content-length','5'],['accept-ranges','bytes']]};
 assert.deepEqual(exposedResponse(r,r.url,{}),r);
 assert.equal(exposedResponse(r,'https://b.test/',{mode:'no-cors'}).bytes.byteLength,0);
 assert.equal(exposedResponse(r,'https://b.test/',{}).headers.length,1);
});
test('media consumer controls read rate and receives only bytes in view',async()=>{
 let count=0;
 const src=new ReadableStream({pull(c){if(++count===4)c.close();else c.enqueue(new Uint8Array([99,count,88]).subarray(1,2))}},{highWaterMark:0});
 const pipe=new TransformStream(),task=pumpMedia(src,pipe.writable.getWriter(),new AbortController().signal,3);
 await new Promise(r=>setTimeout(r,20));assert.equal(count,1);
 const reader=pipe.readable.getReader();
 for(let i=1;i<=3;i++){const {value}=await reader.read();assert.deepEqual([...new Uint8Array(value.buffer)],[i])}
 assert((await reader.read()).done);assert.equal(await task,3);assert(!src.locked);
});
for(const reason of ['abort','oversize','interruption'])test('media cleanup on '+reason,async()=>{
 const ctrl=new AbortController(),pipe=new TransformStream();
 const src=new ReadableStream({pull(c){if(reason==='interruption')c.error(Error('internal'));else c.enqueue(new Uint8Array(3))}});
 const task=pumpMedia(src,pipe.writable.getWriter(),ctrl.signal,reason==='oversize'?2:16);
 if(reason==='abort')ctrl.abort();
 await assert.rejects(task);assert(!src.locked);assert(!pipe.writable.locked);
});
