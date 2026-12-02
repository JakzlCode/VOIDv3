import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
const mode=process.argv[2]||'before',results=[];
const safe=value=>{try{const u=new URL(value);return /^https?:$/.test(u.protocol)?u.origin+u.pathname+(u.search?'?'+[...u.searchParams.keys()].join('&'):''):u.protocol==='data:'?'[embedded script]':u.protocol;}catch{return '[unknown]';}};
const clean=text=>String(text).replace(/(?:https?|data):[^\s"'<>]+/g,safe).slice(0,700);
const cases=[['Personal','https://login.live.com/'],['Work or school','https://login.microsoftonline.com/']];
for(const app of (process.env.VOID_MS_APP?[process.env.VOID_MS_APP]:['VOID III','GUST','Native']))for(const [name,url] of cases){
 const browser=await chromium.launch({headless:true,executablePath:browserPath()}),context=await browser.newContext({viewport:{width:1280,height:900}}),p=await context.newPage();p.setDefaultTimeout(6000);
 const record={app,name,url,mode,errors:[],httpFailures:[],nativeDocuments:[]};
 p.on('pageerror',e=>record.errors.push(clean(e.message)));
 p.on('console',m=>{if(m.type()==='error')record.errors.push(clean(m.text()));});
 p.on('response',r=>{if(r.status()>=400)record.httpFailures.push({url:safe(r.url()),status:r.status(),type:r.headers()['content-type']});if(r.request().isNavigationRequest())record.nativeDocuments.push({url:safe(r.url()),status:r.status()});});
 if(app==='GUST')await context.addInitScript(()=>{sessionStorage.setItem('__gust_inst__','gi_void_ms');for(const [key,value] of Object.entries({'gust:tutorial:v1':'done','gust:wisp:poolmode:v1':'0','gust:fallback:enabled':'0','gust:wisp:v1':'wss://wisp.mercurywork.shop/'}))localStorage.setItem('gi_void_ms:'+key,value);});
 try{
  if(app==='Native')await p.goto(url,{waitUntil:'domcontentloaded',timeout:45000});
  else{
   await p.goto(pathToFileURL(app==='GUST'?process.cwd()+'/GUST.html':mode==='before'?'/tmp/VOID-III-before-js.html':process.cwd()+'/VOID-III.html').href,{waitUntil:'domcontentloaded'});
   await p.evaluate(()=>{window.__msTrace=[];const safe=value=>{try{const u=new URL(value);return /^https?:$/.test(u.protocol)?u.origin+u.pathname+(u.search?'?'+[...u.searchParams.keys()].join('&'):''):'[embedded resource]';}catch{return '[unknown]';}};addEventListener('message',e=>{const m=e.data;if(window.__msTrace.length>=200)return;if(m?.voidPage&&['navigate','resource','module'].includes(m.type))window.__msTrace.push({type:m.type,url:safe(m.url),kind:m.kind});});});
   if(app==='GUST'){await p.locator('#tutorialSkip').click({timeout:1000}).catch(()=>{});await p.waitForFunction(()=>document.querySelector('#overlay')?.classList.contains('hidden'),null,{timeout:45000});}
   else{await p.locator('#settings-button').click();await p.locator('[data-section=advanced]').click();await p.waitForFunction(()=>document.querySelector('#proxy-info').textContent.includes('Ready'),null,{timeout:45000});}
   const address=p.locator(app==='GUST'?'#url':'#address');await address.fill(url);await address.press('Enter');
  }
  await p.waitForTimeout(13000);
  let frame=app==='Native'?p.mainFrame():p.frames().find(f=>app==='GUST'?f.url().startsWith('blob:'):f.parentFrame()?.parentFrame()===p.mainFrame());
  if(frame){record.title=await frame.title();const labels=[];for(const node of await frame.locator('h1,h2,[role=heading],button,label,p').all())if(await node.isVisible())labels.push(await node.innerText());record.body=clean(labels.join('\n'));record.emailFields=await frame.locator('input[type=email],input[name=loginfmt],input[name=login]').count();record.scripts=await frame.locator('script').evaluateAll(nodes=>nodes.map(node=>({src:node.getAttribute('data-void-original')||node.getAttribute('src')||'[inline]',type:node.type||'classic'})));record.scripts=record.scripts.map(s=>({...s,src:s.src.startsWith('[')?s.src:safe(s.src)}));record.scriptGlobals=await frame.evaluate(()=>({config:!!window.$Config,serverData:!!window.ServerData,ready:document.readyState}));await frame.locator('body').screenshot({path:`test-results/ms-${mode}-${app.replaceAll(' ','-')}-${name==='Personal'?'personal':'work'}.png`}).catch(()=>{});}
  if(app!=='Native'){record.destination=safe(await p.locator(app==='GUST'?'#url':'#address').inputValue());record.trace=await p.evaluate(()=>window.__msTrace);if(app==='VOID III'){record.pageError=clean(await p.locator('#error-page').innerText());await p.locator('#metrics-button').click();await p.locator('#metrics-refresh:not([disabled])').waitFor();record.scriptResponses=await p.locator('.script-responses li').allTextContents();record.scriptDiagnostics=await p.locator('.script-diagnostics:not(.script-responses) li').allTextContents();await p.locator('#metrics-close').click();}}else record.destination=safe(p.url());
  record.classification=/top-level browsing context/i.test(record.pageError||'')?'Unsupported browser capability':record.emailFields?'Sign-in entry rendered; authentication not tested':/jsdisabled|jsDisabled/i.test(record.destination||'')?'Incorrect no-JavaScript destination':'Inconclusive';
 }catch(e){record.harnessError=clean(e.message);}finally{console.log(JSON.stringify({app,name,destination:record.destination,emailFields:record.emailFields,body:record.body?.slice(0,200),errors:record.errors.slice(0,2),classification:record.classification,error:record.harnessError}));results.push(record);await writeFile(`test-results/microsoft-${mode}.json`,JSON.stringify(results,null,2));await browser.close();}
}
