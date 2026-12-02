import {readFile,writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {parse} from 'acorn';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [artifact,output,source='.']=process.argv.slice(2);
const load=path=>import(pathToFileURL(resolve(source,path)));
const {rewriteJavaScript}=await load('standalone/javascript.js');
const {TabManager}=await load('public/tabs.js');
const html=await readFile(artifact,'utf8');
const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const wasm=await readFile('node_modules/libcurl.js/libcurl.wasm');
const results={};
function sample(name,run){
  const timings=[];
  for(let i=0;i<11;i++){
    const start=performance.now();run();timings.push(performance.now()-start);
  }
  const sorted=timings.slice(2).sort((a,b)=>a-b);
  results[name]={firstMs:timings[0],medianMs:sorted[4],minMs:sorted[0],maxMs:sorted.at(-1),samples:timings.slice(2)};
}
sample('moduleSyntaxParse',()=>parse(script,{sourceType:'module',ecmaVersion:'latest'}));
sample('wasmCompile',()=>new WebAssembly.Module(wasm));
const fixture=Array.from({length:1500},(_,i)=>'const value'+i+'=window.location.href;').join('\n');
sample('rewrite1500Locations',()=>rewriteJavaScript(fixture,'https://fixture.example/'));
sample('thirtyTabsOpenSwitchClose',()=>{
  const tabs=new TabManager();
  for(let i=0;i<30;i++)tabs.create('https://fixture.example/'+i);
  for(let i=0;i<1000;i++){tabs.activeId=tabs.tabs[i%30].id;if(!tabs.active)throw Error('Missing tab');}
  while(tabs.tabs.length>1)tabs.close(tabs.activeId);
});
const logo=await readFile(resolve(source,'public/assets/void-favicon-black.svg'));
const href='data:image/svg+xml;base64,'+logo.toString('base64');
const built=await build({entryPoints:[resolve(source,'public/tab-identity.js')],bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'production-icon',setup(plugin){
  plugin.onLoad({filter:/logo-variants\.js$/},async args=>({contents:(await readFile(args.path,'utf8')).replace('/assets/void-favicon-black.svg',href),loader:'js'}));
}}]});
const identity=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
let title='',writes=0;
globalThis.document={baseURI:'file:///fixture.html',get title(){return title;},set title(value){writes++;title=value;},createElement:()=>({}),head:{append(){}},querySelectorAll:()=>[]};
const appearance=identity.defaultTabAppearance();
globalThis.gc?.();const before=process.memoryUsage().heapUsed;
sample('oneHundredHostIdentityUpdates',()=>{for(let i=0;i<100;i++)identity.applyTabAppearance(appearance);});
globalThis.gc?.();
const heapDelta=process.memoryUsage().heapUsed-before;
await writeFile(resolve(output),JSON.stringify({engine:process.version,artifact,units:'milliseconds, Node CPU fixtures',forcedGC:!!globalThis.gc,identityRetainedHeapDelta:heapDelta,titleWrites:writes,results},null,2));
