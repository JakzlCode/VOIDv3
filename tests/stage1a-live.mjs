import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
const b=await chromium.launch({executablePath:browserPath(),chromiumSandbox:true});
const out={browser:b.version(),sites:[]};
const save=()=>writeFile(process.argv[3],JSON.stringify(out,null,2));
try{
 const p=await b.newPage();p.setDefaultTimeout(8000);
 const errors={};function add(key){errors[key]=(errors[key]||0)+1;}
 p.on('pageerror',e=>add(e.name));
 p.on('console',m=>{if(m.type()==='error')add(/CORS|Content Security Policy|ERR_[A-Z_]+|TypeError|ReferenceError|SyntaxError|WebSocket|Blocked/.exec(m.text())?.[0]||'other');});
 await p.addInitScript(()=>{if(window===top){const orig=EventTarget.prototype.dispatchEvent;EventTarget.prototype.dispatchEvent=function(e){if(e.detail?.type==='requests'&&this.transport){window.proxyForTiming=this;if(e.detail.connectionState==='CONNECTED')window.connectedAt??=performance.now();}return orig.call(this,e);};}});
 await p.goto(pathToFileURL(process.argv[2]).href);await p.waitForFunction(()=>window.__VOID_APP_INITIALIZED__);
 out.start=await p.evaluate(()=>[performance.now(),performance.memory.usedJSHeapSize]);
 await p.getByRole('button',{name:/i understand/i}).click();
 await p.waitForFunction(()=>window.connectedAt,null,{timeout:58000});
 out.ready=await p.evaluate(()=>[window.connectedAt,performance.memory.usedJSHeapSize]);
 for(const target of ['http://example.com/','https://example.com/','https://www.iana.org/help/example-domains',...(process.argv[4]?['https://paperio.site/','https://www.youtube.com/','https://open.spotify.com/','https://krillion.io/','https://www.twitch.tv/','https://free.ai/','https://duck.ai/','https://chatgpt.com/','https://agar.io/','https://slither.io/']:[])]){
  if(out.sites.length===1||out.sites.length===2)await p.locator('#new-tab').click();
  const start=Date.now();for(const key of Object.keys(errors))delete errors[key];
  await p.locator('#address').fill(target);await p.locator('#address').press('Enter');
  await p.waitForTimeout(250);
  await p.waitForFunction(()=>{const proxy=window.proxyForTiming,page=proxy.pages.get(proxy.activeId);return page&&!page.loading;},null,{timeout:15000}).catch(()=>{});
  await p.waitForTimeout(out.sites.length<3?400:3200);
  const state=await p.evaluate(()=>{const t=window.proxyForTiming,s=t.transport,page=t.pages.get(t.activeId);return {title:page?.title?.slice(0,60),loading:page?.loading,status:page?.remoteStatus,kind:page?.errorKind,timing:page?.networkTimings,heap:performance.memory.usedJSHeapSize,active:s.active,queued:s.queue.length,sockets:t.relaySockets.size,buffer:s.queue.buffered,tabs:t.pages.size};});
  for(const frame of p.frames().filter(f=>f.parentFrame()?.parentFrame())){
   try{if(!await (await frame.frameElement()).isVisible())continue;
    state.dom=await frame.evaluate(()=>({text:document.body.innerText.length,example:document.body.innerText.includes('Example Domain'),images:[...document.images].filter(i=>i.naturalWidth).length,canvas:document.querySelectorAll('canvas').length,media:[...document.querySelectorAll('video,audio')].map(v=>[v.readyState,v.currentTime,v.paused]).slice(0,4),challenge:/verify you are human|just a moment|captcha|access denied/i.test(document.body.innerText)}));break;
   }catch{}
  }
  out.sites.push({target,ms:Date.now()-start,...state,errors:{...errors}});await save();
 }
}finally{await save();await b.close();}
