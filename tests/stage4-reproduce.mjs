// Controlled, non-browser proof against the preserved Stage 3 source.
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {FixtureDOMParser} from './stage3-dom-fixture.mjs';
const require=createRequire(import.meta.url),root=process.argv[2]||'/tmp/void-stage4-baseline';
const bundle=await build({stdin:{contents:`export {SiteSession} from '${root}/standalone/session.js';export {Renderer} from '${root}/standalone/renderer.js';`,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',write:false,plugins:[{name:'pinned',setup(p){p.onResolve({filter:/^acorn(?:-walk)?$/},a=>({path:require.resolve(a.path)}));}}]});
const {SiteSession,Renderer}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const jar=new SiteSession();jar.clear();jar.setCookie('https://evil.co.uk/','shared=attacker; Domain=co.uk; Secure');
const publicSuffixLeak=jar.cookieHeader('https://victim.co.uk/').includes('shared=attacker');
jar.setCookie('https://same.example/','sid=secure; Secure; Path=/');jar.setCookie('http://same.example/','sid=overwritten; Path=/');const secureOverwrite=jar.cookieHeader('https://same.example/').includes('sid=overwritten');
jar.write('https://private.example/','p','local',{secret:'fixture-only-secret'});jar.setCookie('https://private.example/','readable=fixture-only-cookie; Secure');
const page={id:'p',tokens:new Set(),entries:[],index:0,controller:new AbortController()},calls=[];
const renderer=new Renderer({jar,preferences:{shortcuts:{}},emit(){},transport:{async fetch(url,options){calls.push(options);return{url,status:200,headers:[['content-type','text/html']],bytes:new TextEncoder().encode('<html><head></head><body><p>Private document</p></body></html>').buffer};}}});globalThis.DOMParser=FixtureDOMParser;
const context=renderer.context(page,'https://evil.example/');let documentLeak=false,documentError;try{const result=await renderer.resource('https://private.example/',context,'document');documentLeak=Buffer.from(result.url.split(',')[1],'base64').toString().includes('fixture-only-secret');}catch(error){documentError=error.message;}
const result={kind:'Controlled source reproduction, not a browser exploit',source:root,publicSuffixCookieLeak:publicSuffixLeak,secureCookieOverwrite:secureOverwrite,crossOriginDocumentStorageExposure:documentLeak,documentError,resourceCredentials:calls[0]?.credentials||'rejected before transport'};
jar.clear();page.controller.abort();renderer.release(page);console.log(JSON.stringify(result,null,2));await writeFile('test-results/stage4/'+(process.argv[3]||'baseline')+'-reproductions.json',JSON.stringify(result,null,2)+'\n');
