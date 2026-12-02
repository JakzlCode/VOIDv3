// Runs the pinned glue and actual WASM in a network-isolated Node VM.
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
export async function initializeWasm(){
 const glue=await readFile('node_modules/libcurl.js/libcurl_full.mjs','utf8');
 const sandbox=vm.createContext({document:Object.assign(new EventTarget(),{currentScript:null,baseURI:'file:///fixture.html'}),location:new URL('file:///fixture.html'),URL,URLSearchParams,crypto,atob,btoa,TextEncoder,TextDecoder,WebAssembly,EventTarget,Event,CustomEvent,Headers,Response,Request,Blob,performance,setTimeout,clearTimeout,console:{log(){},error(){},warn(){}},dispatchEvent(){},fetch:url=>{
  assert(String(url).startsWith('data:'));return fetch(url);
 }});
 sandbox.window=sandbox.self=sandbox;
 const start=performance.now(),module=new vm.SourceTextModule(glue,{context:sandbox,initializeImportMeta:meta=>meta.url='file:///fixture.mjs'});
 await module.link(()=>{throw Error('Unexpected import');});await module.evaluate();
 const curl=module.namespace.libcurl;await curl.load_wasm();assert(curl.ready);return performance.now()-start;
}
