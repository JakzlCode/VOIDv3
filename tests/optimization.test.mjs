import test from 'node:test';
import assert from 'node:assert/strict';
import {DocumentAssetCache,sharedResource} from '../standalone/resource-cache.js';
import {TabStripState} from '../public/tab-strip-state.js';
import {diagnosticUrl} from '../standalone/script-policy.js';
import {readFile} from 'node:fs/promises';
import {pngContent,losslessPng} from '../scripts/png-idat.mjs';
import {rewriteJavaScript} from '../standalone/javascript.js';

test('the byte budget evicts settled document resources and leaves pending consumers alone',async()=>{
 const assets=new DocumentAssetCache(50);
 const ctx={assets,signal:new AbortController().signal};
 let resolvePending;
 const waiting=sharedResource(ctx,'wait',()=>new Promise(resolve=>{resolvePending=resolve;}));
 await Promise.resolve();
 const read=key=>sharedResource(ctx,key,async()=>({url:'123456789012'}));
 const first=await read('a');
 assert.equal(await read('a'),first);
 await read('b');
 assert.deepEqual([...assets.keys()],['wait','b']);
 resolvePending({url:'x'.repeat(100)});
 assert.equal((await waiting).url.length,100);
 assert.deepEqual([...assets.keys()],['b']);
 assert.equal(assets.bytes,26);
 assets.clear();assert.equal(assets.sizes.size,0);assert.equal(assets.bytes,0);
});
test('late settlement after removal cannot charge or evict a replacement resource',()=>{
 const assets=new DocumentAssetCache(20),old=Promise.resolve(),current=Promise.resolve();
 assets.set('key',old);assets.delete('key');assets.set('key',current);
 assets.account('key',old,{url:'x'.repeat(20)});assert.equal(assets.bytes,0);
 assets.account('key',current,{url:'new'});assets.account('key',current,{url:'new'});
 assert.equal(assets.bytes,12);assert.equal(assets.get('key'),current);
 assets.delete('key');assert.equal(assets.bytes,0);
});
test('tab rows refresh on all visible fields, membership, order and active tab',()=>{
 const state=new TabStripState();
 const tab={id:'a',url:'https://example.com',title:'First',loading:false,favicon:'icon',faviconOrigin:'origin',audioActive:false,audio:{muted:false,volume:100}};
 const tabs=[tab,{...tab,id:'b'}];state.remember(tabs,'a');
 assert.equal(state.changed(tabs,'a'),false);
 assert.equal(state.changed([...tabs].reverse(),'a'),true);
 assert.equal(state.changed(tabs,'b'),true);
 assert.equal(state.changed(tabs.slice(1),'a'),true);
 for(const key of ['id','url','title','loading','favicon','faviconOrigin','audioActive']){
  const original=tab[key];tab[key]=typeof original==='boolean'?!original:original+'2';
  assert(state.changed(tabs,'a'),key);tab[key]=original;
 }
 tab.audio.muted=true;assert(state.changed(tabs,'a'));tab.audio.muted=false;
 tab.audio.volume=50;assert(state.changed(tabs,'a'));tab.audio.volume=100;
 tab.progress=42;assert.equal(state.changed(tabs,'a'),false);
});
test('closing Quick Settings drops panel and listener references without destroying later openings',async t=>{
 const previous=[globalThis.document,globalThis.window,globalThis.getComputedStyle];
 t.after(()=>{[globalThis.document,globalThis.window,globalThis.getComputedStyle]=previous;});
 const removed=[];
 globalThis.document={createElement:()=>({}),documentElement:{dataset:{motion:'off'}},removeEventListener:type=>removed.push(type)};
 globalThis.window={removeEventListener:type=>removed.push(type)};
 globalThis.getComputedStyle=()=>({opacity:1,transform:'none'});
 let closed=0,destroyed=0;
 const {QuickSettings}=await import('../public/components/quick-settings.js');
 const owner=new QuickSettings({setAttribute(){}},{});
 Object.assign(owner,{panel:{dataset:{},setAttribute(){},removeAttribute(){},querySelectorAll:()=>[],remove(){},removeEventListener:type=>removed.push(type)},dropdowns:[{close(){closed++;},destroy(){destroyed++;}}],releasePopover(){removed.push('popover');},resize(){}});
 owner.close(false);owner.close(false);
 assert.deepEqual(removed,['popover','resize']);
 for(const field of ['panel','releasePopover','resize'])assert.equal(owner[field],null);
 assert.equal(owner.dropdowns.length,0);assert.equal(closed,1);assert.equal(destroyed,1);
});
test('long diagnostic URLs are bounded and private components never enter diagnostic strings',()=>{
 const uri='https://user:secret@example.com/'+('path/'.repeat(1000))+'?querysecret=yes#fragment';
 const value=diagnosticUrl(uri);assert.equal(value.length,2048);assert(value.startsWith('https://example.com/path/'));
 assert(!value.includes('secret'));assert(!value.includes('#'));
});
test('dense JavaScript edits preserve local bindings, nested replacements and source ordering',()=>{
 const source='function f(location){return location.href;} const run=()=>[location.href,window.location.href,({location}).location];';
 const dense=Array.from({length:250},(_,i)=>'{'+source+'globalThis.out['+i+']=run();}').join('\n');
 const rewritten=rewriteJavaScript(dense,'https://example.com/');
 const global={out:[],__voidLocation:{href:'proxy'},__voidReceiver:value=>value};
 Function('globalThis','window',rewritten)(global,{location:{href:'receiver'}});
 assert.deepEqual(global.out,Array.from({length:250},()=>['proxy','receiver',global.__voidLocation]));
});
test('logo compression preserves filtered pixels, profile, transparency and physical dimensions',async()=>{
 const input=await readFile('public/assets/void-logo-white.png');
 const output=losslessPng(input),a=pngContent(input),b=pngContent(output);
 assert.deepEqual(b.filtered,a.filtered);
 assert.deepEqual(b.chunks.filter(c=>c.type!=='IDAT'),a.chunks.filter(c=>c.type!=='IDAT'));
 assert(output.length<=input.length);
});
