import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {createProxyFetch} from '../standalone/fetch.js';
import {createProxyXHR} from '../standalone/xhr.js';
import {pageScrollLifecycle} from '../standalone/page-scroll-lifecycle.js';
import {pageRuntime} from '../standalone/page-runtime.js';
import {rewriteJavaScript} from '../standalone/javascript.js';
const browser=await chromium.launch({headless:true,executablePath:browserPath()}),page=await browser.newPage(),results=[],errors=[];page.setDefaultTimeout(8000);
page.on('pageerror',e=>errors.push(e.message));
const data=source=>'data:text/javascript;base64,'+Buffer.from(source).toString('base64');
const moduleURL='https://example.com/numbers.js',moduleData=data('export const value=42;');
await page.exposeFunction('transformFixture',(source,module)=>({source:rewriteJavaScript(source,'https://example.com/',{module,resolveImport:()=>moduleURL}),imports:module?{[moduleURL]:moduleData}:undefined}));
await page.setContent('<iframe sandbox="allow-scripts" title="Runtime fixture"></iframe>');
await page.evaluate(({runtime,moduleURL,moduleData,lifecycle,xhr,fetchFactory})=>{
 window.calls=[];window.replyOrder=[];window.diagnostics=[];
 addEventListener('message',async event=>{const m=event.data;if(m?.voidPage!=='runtime-fixture')return;if(m.type==='script-diagnostic'){window.diagnostics.push({kind:m.kind,line:m.line});return;}if(!m.requestId)return;window.calls.push({type:m.type,url:m.url});let result;
  if(m.type==='resource'){if(m.url.endsWith('slow.js'))await new Promise(resolve=>setTimeout(resolve,120));const name=m.url.endsWith('slow.js')?'slow':'fast';window.replyOrder.push(name);result={url:'data:text/javascript;base64,'+btoa(`window.executionOrder.push('${name}');`)};}
  else if(m.type==='script')result=await window.transformFixture(m.source,m.module);
  else if(m.type==='module')result={url:moduleData,imports:{[moduleURL]:moduleData}};
  else return;
  event.source.postMessage({voidHost:'runtime-fixture',requestId:m.requestId,result},'*');
 });
 const config={token:'runtime-fixture',url:'https://example.com/',storage:{cookies:'',local:{},session:{}},imports:{},shortcuts:{}};
 document.querySelector('iframe').srcdoc=`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' data: blob:; style-src 'unsafe-inline'; connect-src 'none'"><script data-void-ready>(${runtime})(${JSON.stringify(config)},undefined,undefined,${lifecycle},${xhr},${fetchFactory});<\/script><h1>Runtime fixture</h1><p id="inline">Waiting</p><p id="subtree">Waiting</p><p id="module">Waiting</p><p id="replace">Waiting</p>`;
},{runtime:pageRuntime.toString(),moduleURL,moduleData,lifecycle:pageScrollLifecycle.toString(),xhr:createProxyXHR.toString(),fetchFactory:createProxyFetch.toString()});
const frame=page.frameLocator('iframe');await frame.locator('h1').waitFor();
const step=async(name,run)=>{try{await run();results.push({name,passed:true});console.log('PASS',name);}catch(error){results.push({name,passed:false,error:error.message});throw error;}};
try{
 await step('dynamic inline scripts execute after synchronous append insertion',async()=>{
  const connected=await frame.locator('body').evaluate(()=>{const script=document.createElement('script');script.textContent="document.querySelector('#inline').textContent='inline works'";document.head.append(script);return script.isConnected;});assert(connected);await frame.locator('#inline').filter({hasText:'inline works'}).waitFor();
 });
 await step('ordered external scripts remain ordered when the second response arrives first',async()=>{
  assert(await frame.locator('body').evaluate(()=>{window.executionOrder=[];const a=document.createElement('script'),b=document.createElement('script');a.async=b.async=false;a.src='https://example.com/slow.js';b.src='https://example.com/fast.js';document.head.append(a,b);return a.isConnected&&b.isConnected;}));
  await page.waitForFunction(()=>document.querySelector('iframe').contentWindow!==null);await frame.locator('body').evaluate(()=>new Promise((resolve,reject)=>{const deadline=setTimeout(()=>{clearInterval(timer);reject(new Error('Ordered scripts did not complete'));},5000);const timer=setInterval(()=>{if(window.executionOrder.length===2){clearInterval(timer);clearTimeout(deadline);resolve();}},10);}));
  assert.deepEqual(await frame.locator('body').evaluate(()=>window.executionOrder),['slow','fast']);assert.deepEqual(await page.evaluate(()=>window.replyOrder),['fast','slow']);
 });
 await step('scripts in connected subtrees and replacement insertion execute once',async()=>{
  assert(await frame.locator('body').evaluate(()=>{const box=document.createElement('div'),script=document.createElement('script');script.textContent="document.querySelector('#subtree').textContent='subtree works'";box.appendChild(script);document.body.appendChild(box);const old=document.querySelector('#replace'),next=document.createElement('script');next.textContent="document.body.dataset.replacement='works'";old.replaceWith(next);return box.isConnected&&script.isConnected&&next.isConnected;}));
  await frame.locator('#subtree').filter({hasText:'subtree works'}).waitFor();assert.equal(await frame.locator('body').getAttribute('data-replacement'),'works');
 });
 await step('dynamic inline modules install dependency maps before evaluation',async()=>{
  await frame.locator('body').evaluate(()=>{const script=document.createElement('script');script.type='module';script.textContent="import {value} from 'numbers';document.querySelector('#module').textContent='module '+value";document.head.append(script);});await frame.locator('#module').filter({hasText:'module 42'}).waitFor();
 });
 await step('dynamic import forwards bare specifiers to the parent resolver',async()=>{
  const value=await frame.locator('body').evaluate(()=>window.__voidImport('numbers').then(module=>module.value));assert.equal(value,42);assert.equal(await page.evaluate(()=>window.calls.filter(call=>call.type==='module').length),1);
 });
 await step('the runtime raises no unexpected JavaScript errors',()=>assert.deepEqual(errors,[]));
}catch(error){console.error(error.stack);process.exitCode=1;}finally{await writeFile('test-results/javascript-runtime.json',JSON.stringify({results,errors},null,2));await browser.close();}
