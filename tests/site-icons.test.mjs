import test from 'node:test';
import assert from 'node:assert/strict';
import {SiteIcons,iconAddress,iconType,ICON_LIMIT} from '../engine/site-icons.js';
import {safeSiteIcon} from '../public/site-icons.js';
const wait=()=>new Promise(resolve=>setTimeout(resolve,20));
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQYQAAAAASUVORK5CYII=';
test('website icons reject unsafe URLs, credentials, unsupported content and oversized payloads',()=>{
 assert.equal(iconAddress('../icon.svg','https://example.com/docs/'),'https://example.com/icon.svg');
 for(const value of ['javascript:alert(1)','file:///tmp/icon','data:text/html,hello','https://user:pass@example.com/a'])assert.equal(iconAddress(value,'https://example.com'),null);
 assert.equal(iconType(Buffer.from(png.split(',')[1],'base64')),'image/png');
 assert.throws(()=>iconType(new TextEncoder().encode('<html>not an icon</html>')));
 assert.throws(()=>iconType(new Uint8Array(ICON_LIMIT+1)));
 assert.equal(safeSiteIcon(png),png);assert.equal(safeSiteIcon('data:image/svg+xml,<svg/>'),null);assert.equal(safeSiteIcon('https://example.com/icon.png'),null);
 const huge=Buffer.from(png.split(',')[1],'base64');huge.writeUInt32BE(4000,16);assert.equal(safeSiteIcon('data:image/png;base64,'+huge.toString('base64')),null);
});
test('site icon fetches are nonblocking, deduplicated, cached and independent for live tabs',async()=>{
 let calls=0,finish;const emitted=[];
 const icons=new SiteIcons({fetch:async()=>{calls++;await new Promise(resolve=>finish=resolve);return {status:200,bytes:new ArrayBuffer(1),headers:[]};},decode:async()=>png,emit:(page,url)=>emitted.push([page.id,url])});
 const a={id:'a'},b={id:'b'};icons.begin(a,'https://example.com/a');icons.begin(b,'https://example.com/b');
 icons.discover(a,['/icon.png']);icons.discover(b,['/icon.png']);await wait();assert.equal(calls,1);finish();await wait();
 assert(emitted.some(([id,url])=>id==='a'&&url===png));assert(emitted.some(([id,url])=>id==='b'&&url===png));
 const c={id:'c'};icons.begin(c,'https://example.com/c');icons.discover(c,['/icon.png']);await wait();assert.equal(calls,1);assert.deepEqual(emitted.at(-1),['c',png]);icons.clear();assert.equal(icons.pending.size,0);assert.equal(icons.pages.size,0);
});
test('canceling one consumer retains shared work; closed pages cannot receive late icons',async()=>{
 let finish;const emitted=[];const icons=new SiteIcons({fetch:async()=>{await new Promise(resolve=>finish=resolve);return {status:200,bytes:new ArrayBuffer(1),headers:[]};},decode:async()=>png,emit:(page,url)=>emitted.push([page.id,url])});
 const a={id:'a'},b={id:'b'};icons.begin(a,'https://example.com/a');icons.begin(b,'https://example.com/b');icons.discover(a,['/icon.png']);icons.discover(b,['/icon.png']);await wait();icons.cancel(a);finish();await wait();assert(!emitted.some(([id,url])=>id==='a'&&url===png));assert(emitted.some(([id,url])=>id==='b'&&url===png));icons.clear();
});
test('HTTP rate limits stop icon fallback attempts',async()=>{
 let calls=0;const icons=new SiteIcons({fetch:async()=>{calls++;return {status:429,bytes:new ArrayBuffer(0),headers:[]};},emit(){}});const page={};icons.begin(page,'https://example.com/');icons.discover(page,['/first.png','/second.png']);await wait();assert.equal(calls,1);icons.clear();
});
test('new favicon declarations release obsolete requests without replacing the new image',async()=>{
 const requests=[],emitted=[];
 const icons=new SiteIcons({fetch:async(url,{signal})=>{requests.push({url,signal});if(url.endsWith('/old.png'))await new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')),{once:true}));return {status:200,bytes:new ArrayBuffer(1),headers:[]};},decode:async()=>png,emit:(_,url)=>emitted.push(url)});
 const page={};icons.begin(page,'https://example.com/');icons.discover(page,['/old.png']);await wait();icons.discover(page,['/new.png']);await wait();assert.equal(requests[0].signal.aborted,true);assert.equal(requests.length,2);assert.equal(icons.cache.get('https://example.com').source,'https://example.com/new.png');assert.equal(emitted.at(-1),png);icons.clear();
});
