import assert from 'node:assert/strict';
import {pngContent} from '../scripts/png-idat.mjs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {gunzipSync} from 'node:zlib';
import {parse} from 'acorn';
import {full} from 'acorn-walk';
import {validateStandaloneOutput} from '../scripts/standalone-output.mjs';
import {validateSourceBuildVersion} from '../scripts/source-build-version.mjs';
const [optimized,normal,output,expectedVersion]=process.argv.slice(2);
const [html,before]=await Promise.all([optimized,normal].map(p=>readFile(p,'utf8')));
const stamp=validateStandaloneOutput(html,expectedVersion);
validateStandaloneOutput(before,expectedVersion||stamp);
const moduleOf=s=>s.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const code=moduleOf(html),old=moduleOf(before);
const templates=new Map([...html.matchAll(/<template id="([^"]+)">([^<]*)<\/template>/g)].map(([,id,data])=>[id,{content:{textContent:data}}]));
const heads=[...html.matchAll(/<link rel="icon"[^>]*href="([^"]+)"/g)].map(m=>({getAttribute:()=>m[1]}));
const style=html.match(/<style>([\s\S]*?)<\/style>/)[1];
assert.equal(style,before.match(/<style>([\s\S]*?)<\/style>/)[1]);
let clickHandler,lastDownload,capturedBlob;
const doc={head:{querySelectorAll:()=>heads,querySelector:()=>({textContent:style})},querySelector:()=>({textContent:code}),getElementById:id=>templates.get(id),
 createElement:()=>({click(){lastDownload=this.download;}}),addEventListener(name,handler){if(name==='click')clickHandler=handler;}};
const blobURL={createObjectURL(blob){capturedBlob=blob;return 'blob:fixture';},revokeObjectURL(){}};
const download=async(href)=>{
 capturedBlob=null;lastDownload=null;let intercepted=false;
 await clickHandler({target:{closest:()=>({getAttribute:()=>href})},preventDefault(){intercepted=true;}});
 return intercepted;
};
const env=vm.createContext({document:doc,btoa,TextEncoder,Response,CompressionStream,DecompressionStream,atob,Uint8Array,URL:blobURL,Blob,setTimeout:()=>0,clearTimeout});
const cut=code.indexOf('},true);')+8;
assert(cut>8&&code.slice(0,cut).includes("document.addEventListener('click'"));
vm.runInContext(code.slice(0,cut),env);
assert.equal(vm.runInContext('globalThis.__VOID_DOCUMENT__',env),html);
const directory=vm.runInContext('embeddedFiles',env);
const ast=parse(old,{ecmaVersion:'latest',sourceType:'module'});
const props=ast.body.flatMap(v=>v.declarations||[]).find(n=>n.id.name==='embeddedFiles').init.properties;
const hash=data=>createHash('sha256').update(data).digest('hex');
const applicationVersion=html.match(/<meta name="application-version" content="([^"]+)">/)?.[1];
let tarHash;
for(const prop of props){
 const key=prop.key.value,value=prop.value.value;
 assert(await download(key),'Missing download '+key);
 assert.equal(lastDownload,key==='/source.tar.gz'?'void-iii-source.tar.gz':key.split('/').slice(-2).join('-'));
 const bytes=Buffer.from(await capturedBlob.arrayBuffer());
 const original=Buffer.from(value.split(',')[1],'base64');
 assert.equal(capturedBlob.type,value.slice(5,value.indexOf(';')));
 if(key==='/source.tar.gz'){
  const tar=gunzipSync(bytes);tarHash=hash(tar);
  assert.deepEqual(tar,gunzipSync(original));
  if(stamp)validateSourceBuildVersion(tar,stamp);
 }else assert.deepEqual(bytes,original);
}
assert.equal(await download('https://example.com/'),false);
const raw=value=>value.startsWith('data:image/svg+xml,')?Buffer.from(decodeURIComponent(value.slice(value.indexOf(',')+1))):Buffer.from(value.split(',')[1],'base64');
function visualKey(bytes){
 if(bytes.subarray(1,4).toString()==='PNG'){
  const png=pngContent(bytes);
  return hash(Buffer.concat([...png.chunks.filter(c=>c.type!=='IDAT').map(c=>c.chunk),png.filtered]));
 }
 if(bytes.subarray(0,4).toString()==='<svg'){
  const normalized=bytes.toString().replace(/data:image\/png;base64,([A-Za-z0-9+/=]+)/g,(_,png)=>visualKey(Buffer.from(png,'base64')));
  return hash(normalized);
 }
 return hash(bytes);
}
const expected=[],actual=new Set();
function inspect(program,accept){full(parse(program,{sourceType:'module',ecmaVersion:'latest'}),node=>{
 if(node.type==='Literal'&&typeof node.value==='string'&&/^data:image\/[\w+-]+;base64,[\w+/=]+$/.test(node.value))accept(node.value);
});}
inspect(old,value=>expected.push(visualKey(raw(value))));
inspect(code,value=>actual.add(visualKey(raw(value))));
const names=[...code.slice(0,cut).matchAll(/const (voidAsset\d+)=/g)].map(m=>m[1]);
for(const name of names)actual.add(visualKey(raw(vm.runInContext(name,env))));
for(const expectedHash of expected)assert(actual.has(expectedHash),'Missing original image '+expectedHash);
assert.equal(heads.length,2);
for(const [i,match] of [...before.matchAll(/<link rel="icon"[^>]*href="([^"]+)"/g)].entries())assert.equal(visualKey(raw(heads[i].getAttribute())),visualKey(raw(match[1])));
const binary=Buffer.from(await vm.runInContext('voidWasm()',env));
assert.deepEqual(binary,await readFile('node_modules/libcurl.js/libcurl.wasm'));assert(WebAssembly.validate(binary));
const details={applicationVersion,bytes:Buffer.byteLength(html),sha256:hash(html),wasm:hash(binary),sourceTarSHA256:tarHash,downloadEntries:props.length,identicalUniqueRuntimeImages:new Set(expected).size,cssIdentical:true,blankDocumentRoundTrip:true};
await writeFile(output,JSON.stringify(details,null,2));console.log(details);
