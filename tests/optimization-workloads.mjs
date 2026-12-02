// Controlled comparisons only. No browser, real relay, remote sites, or live user data.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile,writeFile} from 'node:fs/promises';
import {Parser} from 'htmlparser2';
import vm from 'node:vm';
import {initializeWasm} from './optimization-wasm-fixture.mjs';

const [sourceArg,artifactArg,outputArg]=process.argv.slice(2);
const source=resolve(sourceArg),artifact=resolve(artifactArg),output=resolve(outputArg);
process.chdir(source);
const load=path=>import(pathToFileURL(resolve(source,path)));
const {setup,visible}=await load('tests/stage4-proxy-fixture.mjs');
const {sharedResource,DocumentAssetCache}=await load('standalone/resource-cache.js');
const html=await readFile(artifact,'utf8');
const code=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const samples={};
async function measure(key,run){
 const start=performance.now();await run();
 (samples[key]??=[]).push(performance.now()-start);
}
function collect(){globalThis.gc?.();return process.memoryUsage();}
const tabMemory=[];
for(let round=0;round<9;round++){
 await measure('htmlTokenization',()=>{let modules=0;new Parser({onopentag(name){if(name==='script')modules++;}}).end(html);assert.equal(modules,1);});
 await measure('v8ModuleConstruction',()=>new vm.SourceTextModule(code,{context:vm.createContext({})}));
 const cleanup=[];let f;
 await measure('controlledRelayInitialization',async()=>{f=await setup({after:fn=>cleanup.push(fn)});});
 const p=f.proxy,base='https://fixture.example/';
 const navigate=async(key,url)=>{await p.navigate(key,url);await visible(p,p.pages.get(key));};
 try{
  await measure('firstNavigation',()=>navigate('a',base));
  await measure('sixSameDomainNavigations',async()=>{for(let i=0;i<6;i++)await navigate('a',base+i);});
  await measure('sixSameURLNavigations',async()=>{for(let i=0;i<6;i++)await navigate('a',base);});
  p.close('a');f.messages.length=0;f.calls.length=0;
  const startHeap=collect().heapUsed;
  await measure('openTwelveTabs',async()=>{for(let i=0;i<12;i++)await navigate('tab'+i,base+i);});
  f.messages.length=0;f.calls.length=0;
  const openHeap=collect().heapUsed;
  await measure('switchTwelveTabs120Times',()=>{for(let i=0;i<120;i++)p.select('tab'+i%12);});
  await measure('collectMetricsAndLogs100Times',async()=>{for(let i=0;i<100;i++){p.relaySnapshot();await p.command({type:'metrics',requestId:i});}});
  await measure('closeTwelveTabs',()=>{for(const id of [...p.pages.keys()])p.close(id);});
  f.messages.length=0;f.calls.length=0;
  assert.equal(p.pages.size,0);assert.equal(p.renderer.contexts.size,0);
  tabMemory.push({twelveOpenHeapDelta:openHeap-startHeap,afterCloseHeapDelta:collect().heapUsed-startHeap});
 }finally{for(const fn of cleanup.reverse())await fn();}
}
const wasmInit=[];
for(let i=0;i<7;i++){wasmInit.push(await initializeWasm());collect();}

async function cacheTrial(name,assets){
 const context={assets,signal:new AbortController().signal};
 let fetches=0;
 const before=collect();
 const request=i=>sharedResource(context,'key'+i,async()=>{
  fetches++;
  return {url:'data:application/octet-stream;base64,'+Buffer.alloc(512*1024,i).toString('base64')};
 });
 for(let i=0;i<48;i++)await request(i);
 const entries=assets.size;
 const estimated=[...assets.keys()];
 let retainedStringBytes=0;
 for(const key of estimated)retainedStringBytes+=2*(key.length+(await assets.get(key)).url.length);
 const open=collect();
 for(let i=42;i<48;i++)await request(i);
 const warmMisses=fetches-48;
 await request(0);
 const coldMisses=fetches-48-warmMisses;
 assets.clear();
 const closed=collect();
 return {name,entries,retainedStringBytes,warmMisses,coldMisses,openHeapAndExternalDelta:open.heapUsed+open.external-before.heapUsed-before.external,afterClearHeapAndExternalDelta:closed.heapUsed+closed.external-before.heapUsed-before.external};
}
const caches=[];
for(const limit of DocumentAssetCache?[8,16,32]:[null]){
 const trials=[];
 for(let i=0;i<5;i++)trials.push(await cacheTrial(limit?limit+' MiB':'Stage 5',limit?new DocumentAssetCache(limit*1048576):new Map()));
 caches.push(trials);
}
const stats=values=>{const sorted=[...values].sort((a,b)=>a-b);return {first:values[0],median:sorted[Math.floor(sorted.length/2)],min:sorted[0],max:sorted.at(-1),samples:values};};
await writeFile(output,JSON.stringify({
 source,artifact,environment:{node:process.version,arch:process.arch,explicitGC:!!globalThis.gc},
 description:'Node-only runtime fixtures. Fake relay, frame and visible events. HTML tokenizer and V8 module construction exclude paint and module execution.',
 timings:Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,{coldFirst:v[0],...stats(v.slice(2))}])),
 pinnedWasmStartupMs:stats(wasmInit),tabMemory:tabMemory.slice(2),caches
},null,2));
