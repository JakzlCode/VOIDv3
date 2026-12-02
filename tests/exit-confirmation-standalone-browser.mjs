import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {setTimeout as pause} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const candidate=pathToFileURL(process.argv[2]||'latest.html').href;
const previous=pathToFileURL('candidates/wisp-row-spacing/VOID-III.html').href;
const output='test-results/exit-confirmation-website-tabs/'+(process.env.VOID_BROWSER_REPORT||'chromium');
const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const report={browser:browser.version(),scenarios:[]};
const signal='VOID exit test ';

async function openContext(restore=false){
 const context=await browser.newContext({viewport:{width:1180,height:800},reducedMotion:'reduce',offline:restore});
 // Playwright's WebSocket hook uses an injected binding that may supply activation.
 if(!restore)await context.routeWebSocket('**/*',socket=>socket.close());
 await context.addInitScript(({restore,signal})=>{
  if(window!==top)return;
  if(location.protocol==='file:'&&!localStorage.getItem('void-iii:settings')){
   localStorage.setItem('void-iii:settings',JSON.stringify({scrollingWarningDismissed:true,...(restore?{startup:'restore',confirmBeforeLeaving:true}:null)}));
   if(restore)localStorage.setItem('void-iii:tabs',JSON.stringify({tabs:[{url:'https://one.example/'},{url:'https://two.example/'}],activeIndex:0}));
  }
  const add=window.addEventListener.bind(window),remove=window.removeEventListener.bind(window),listeners=new Map();
  window.addEventListener=(type,listener,options)=>{
   if(type!=='beforeunload')return add(type,listener,options);
   if(!listeners.has(listener))listeners.set(listener,event=>{
    listener.call(window,event);
    console.info(signal+JSON.stringify({requested:event.defaultPrevented,legacyValue:event.returnValue,activated:navigator.userActivation.hasBeenActive}));
   });
   return add(type,listeners.get(listener),options);
  };
  window.removeEventListener=(type,listener,options)=>{
   if(type!=='beforeunload')return remove(type,listener,options);
   remove(type,listeners.get(listener),options);
   listeners.delete(listener);
  };
  window.readExitListeners=()=>listeners.size;
 },{restore,signal});
 return context;
}

async function tracked(page){
 page.setDefaultTimeout(8000);
 const cdp=await page.context().newCDPSession(page);
 const handler=[];
 page.on('console',message=>{if(message.text().startsWith(signal))handler.push(JSON.parse(message.text().slice(signal.length)));});
 const read=async expression=>(await cdp.send('Runtime.evaluate',{expression,userGesture:false,returnByValue:true})).result.value;
 return {page,handler,read};
}

async function open(context,path){
 const target=await tracked(await context.newPage());
 await target.page.goto(path,{waitUntil:'domcontentloaded'});
 for(let attempt=0;attempt<160;attempt++){
  if(await target.read('window.__VOID_APP_INITIALIZED__ === true'))return target;
  await pause(50);
 }
 throw new Error('The standalone app did not initialize.');
}

const toggle=page=>page.getByRole('checkbox',{name:'Confirm Before Closing VOID III',exact:true});
async function general(page){
 await page.locator('#settings-button').click();
 await page.locator('[data-section=general]').click();
 await toggle(page).waitFor();
}
async function website(page,host){
 await page.locator('#new-tab').click();
 await page.locator('#address').fill(`https://${host}.example/`);
 await page.locator('#address').press('Enter');
 await page.getByRole('tab',{name:`${host}.example`,exact:true}).waitFor();
}

async function observe(target,test,conditions,action){
 const {page,read,handler}=target;
 const {activated,listeners}=await read('({activated:navigator.userActivation.hasBeenActive,listeners:window.readExitListeners()})');
 const start=handler.length;
 const dialogs=[];
 const onDialog=async dialog=>{
  dialogs.push(dialog.type());
  if(conditions.dismiss)await dialog.dismiss();else await dialog.accept();
 };
 page.on('dialog',onDialog);
 try{await action();}finally{page.off('dialog',onDialog);}
 const calls=handler.slice(start);
 const record={test,mode:conditions.mode||'file:',enabled:conditions.enabled,websiteTabs:conditions.websites,activated,listeners,handlerCalls:calls.length,activationAtHandler:calls.map(call=>call.activated),requested:calls.some(call=>call.requested),dialogs,dismissed:!!conditions.dismiss};
 report.scenarios.push(record);
 if(conditions.passive)assert.equal(activated,false,JSON.stringify(record));
 assert.equal(listeners,conditions.listeners??Number(conditions.enabled&&conditions.websites>=2),JSON.stringify(record));
 assert.equal(calls.length,conditions.calls??Number(conditions.enabled&&conditions.websites>=2),JSON.stringify(record));
 assert.equal(record.requested,conditions.requested??(conditions.enabled&&conditions.websites>=2),JSON.stringify(record));
 if(record.requested&&conditions.expectLegacy!==false)assert.equal(calls[0].legacyValue,'true');
 assert.deepEqual(dialogs,conditions.native?['beforeunload']:[],JSON.stringify(record));
}

const reload=({page,read})=>Promise.all([
 page.waitForEvent('domcontentloaded'),read('void setTimeout(() => location.reload(), 0)'),
]);
const close=({page})=>Promise.all([page.waitForEvent('close'),page.close({runBeforeUnload:true})]);
const leave=({page,read})=>Promise.all([
 page.waitForURL('about:blank#left'),read('void setTimeout(() => location.assign("about:blank#left"), 0)'),
]);

try{
 await mkdir(output,{recursive:true});
 // Keep another browser context open for Opera GX when the tested page closes.
 const context=await openContext();
 const page=await open(context,candidate);
 await general(page.page);
 assert.equal(await toggle(page.page).isChecked(),false);
 await website(page.page,'one');
 await website(page.page,'two');
 await observe(page,'Reload with toggle Off',{enabled:false,websites:2,native:false},()=>reload(page));
 await general(page.page);
 assert.equal(await toggle(page.page).isChecked(),false);
 await toggle(page.page).check();
 await observe(page,'Home and Settings only',{enabled:true,websites:0,native:false},()=>reload(page));
 await general(page.page);
 assert(await toggle(page.page).isChecked());
 await website(page.page,'one');
 await observe(page,'Navigate away with one website',{enabled:true,websites:1,native:false},()=>leave(page));

 await page.page.goto(candidate,{waitUntil:'domcontentloaded'});
 await general(page.page);
 assert(await toggle(page.page).isChecked());
 await website(page.page,'one');
 await website(page.page,'two');
 const latestTab=page.page.getByRole('tab',{name:'two.example',exact:true});
 await observe(page,'Internal tab selection and closure',{enabled:true,websites:2,calls:0,requested:false,native:false},async()=>{
  await page.page.getByRole('tab',{name:'one.example',exact:true}).click();
  await latestTab.click();
  await page.page.locator('.tab-row.active [data-close-tab]').click();
 });
 assert.equal(await page.read('readExitListeners()'),0);
 await page.page.locator('#metrics-button').click({button:'right'});
 await page.page.getByRole('menuitem',{name:/reopen closed tab/i}).click();
 await latestTab.waitFor();
 await page.page.locator('#error-page').waitFor({timeout:65000});
 await observe(page,'Cancel closing with two websites, including a connection error',{enabled:true,websites:2,native:true,dismiss:true},async()=>{
  const handled=page.page.waitForEvent('dialog');
  await page.page.close({runBeforeUnload:true});
  await handled;
 });
 assert.equal(page.page.isClosed(),false);
 assert.equal(await page.read('document.querySelectorAll("[data-select-tab]").length'),4);
 await page.page.locator('#settings-button').click();
 await page.page.locator('[data-section=privacy]').click();
 const [popup]=await Promise.all([page.page.waitForEvent('popup'),page.page.locator('#open-blank').click()]);
 const blank=await tracked(popup);
 await blank.page.locator('#home-button svg').waitFor({state:'attached'});
 assert.equal(blank.page.url(),'about:blank');
 await blank.page.locator('#address').click();
 await observe(blank,'Close about:blank copy',{mode:'about:blank',enabled:true,websites:2,native:true},()=>close(blank));
 assert.equal(page.page.isClosed(),false);
 await observe(page,'Accept top-level navigation',{enabled:true,websites:2,native:true},()=>leave(page));

 for(const [path,label,expectLegacy] of [[previous,'Previous candidate',false],[candidate,'Updated candidate',true]]){
  const passive=await openContext(true);
  const restored=await open(passive,path);
  await observe(restored,`${label} with two restored websites and no prior interaction`,{enabled:true,websites:2,native:false,expectLegacy,passive:true},()=>leave(restored));
  if(expectLegacy){
   await restored.page.goto(path,{waitUntil:'domcontentloaded'});
   await restored.page.locator('#address').click();
   await observe(restored,'Reload two restored websites after interaction',{enabled:true,websites:2,native:true},()=>reload(restored));
  }
  await passive.close();
 }
 await context.close();
 console.log(JSON.stringify(report,null,2));
}finally{
 await writeFile(`${output}/results.json`,JSON.stringify(report,null,2)+'\n');
 await browser.close();
}
