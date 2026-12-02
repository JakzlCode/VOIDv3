import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { browserPath } from './browser-path.mjs';
import { standaloneFixture, fixtureOrigin, site, website, openWebsite } from './standalone-ui-fixture.mjs';

const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const context=await browser.newContext({viewport:{width:1080,height:820},reducedMotion:'reduce'});
const report={browser:browser.version(),checks:[],dialogs:{},scenarios:[]};
try {
 await standaloneFixture(context,{pendingPath:'/pending'});
 // Count actual top-level app listener registrations without touching the
 // website frames. The browser still runs its real beforeunload algorithm.
 await context.addInitScript(() => {
  if (window!==top) return;
  const active=new Map();
  const add=window.addEventListener.bind(window),remove=window.removeEventListener.bind(window);
  window.addEventListener=(type,listener,options)=>{
    if(type!=='beforeunload')return add(type,listener,options);
    if(!active.has(listener))active.set(listener,event=>{
      listener.call(window,event);
      if(event.isTrusted)console.info('VOID fixture exit '+JSON.stringify({requested:event.defaultPrevented}));
    });
    return add(type,active.get(listener),options);
  };
  window.removeEventListener=(type,listener,options)=>{
    if(type!=='beforeunload')return remove(type,listener,options);
    remove(type,active.get(listener),options);
    active.delete(listener);
  };
  window.readExitListeners=()=>active.size;
 });
 const page=await context.newPage(),errors=[];
 page.setDefaultTimeout(6000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(fixtureOrigin);
 await page.locator('dialog [type=checkbox]').first().check();
 await page.getByRole('button',{name:'I understand',exact:true}).click();
 const checkbox=target=>target.getByRole('checkbox',{name:'Confirm Before Closing VOID III',exact:true});
 const general=async target=>{await target.locator('#settings-button').click();await checkbox(target).waitFor();return checkbox(target);};
 const count=target=>target.evaluate(()=>readExitListeners());
 const request=target=>target.evaluate(()=>{const event=new Event('beforeunload',{cancelable:true});dispatchEvent(event);return event.defaultPrevented;});
 const addSites=async target=>{
   await openWebsite(target);
   await target.locator('#new-tab').click();
   await openWebsite(target,'/destination');
 };
 async function observe(target,key,{enabled,websiteTabs,native},action){
  const dialogs=[],calls=[],listener=async dialog=>{dialogs.push(dialog.type());await dialog.accept();};
  const observeHandler=message=>{const text=message.text();if(text.startsWith('VOID fixture exit '))calls.push(JSON.parse(text.slice('VOID fixture exit '.length)));};
  const listeners=await count(target);
  target.on('console',observeHandler);
  target.on('dialog',listener);
  try{await action();}finally{target.off('dialog',listener);target.off('console',observeHandler);}
  report.dialogs[key]=dialogs;
  const requested=calls.some(call=>call.requested);
  report.scenarios.push({test:key,enabled,websiteTabs,listeners,handlerCalls:calls.length,requested,dialogs});
  assert.equal(calls.length,Number(native),key);
  assert.equal(requested,native,key);
  assert.deepEqual(dialogs,native?['beforeunload']:[],key);
 }
 const reload=target=>Promise.all([target.waitForNavigation({waitUntil:'domcontentloaded'}),target.evaluate(()=>setTimeout(()=>location.reload(),0))]);
 const leave=target=>Promise.all([target.waitForURL('**/leave'),target.evaluate(()=>setTimeout(()=>location.assign('/leave'),0))]);
 const close=target=>Promise.all([target.waitForEvent('close'),target.close({runBeforeUnload:true})]);

 const setting=await general(page);
 for(const key of ['autoOpenBlank','confirmBeforeLeaving','autoSyncSettings']){
  assert.equal(await page.locator(`[data-toggle=${key}]`).evaluate(control=>control.closest('.setting-row').querySelector('p')),null);
 }
 assert.equal(await setting.isChecked(),false);
 assert.equal(await count(page),0);
 await page.locator('#toggle-settings-search').click();
 await page.locator('#settings-search').fill('confirm before leaving');
 const result=page.getByRole('button',{name:'Open Confirm Before Closing VOID III',exact:true});await result.waitFor();
 await result.click();
 await page.getByRole('button',{name:'Star Confirm Before Closing VOID III',exact:true}).click({force:true});
 await page.getByRole('checkbox',{name:'Quick Access Confirm Before Closing VOID III',exact:true}).waitFor();
 await addSites(page);
 assert.equal(await request(page),false);
 const siteStillOwnsWarning=await website(page).locator('#destination').evaluate(()=>{
  const handler=event=>event.preventDefault();
  addEventListener('beforeunload',handler,{once:true});
  const warning=new Event('beforeunload',{cancelable:true});
  dispatchEvent(warning);
  return warning.defaultPrevented;
 });
 assert(siteStillOwnsWarning);
 const disabled={enabled:false,websiteTabs:2,native:false};
 const enabled={enabled:true,websiteTabs:2,native:true};
 await observe(page,'reload-off',disabled,()=>reload(page));
 assert.equal(await (await general(page)).isChecked(),false);
 report.checks.push('Off default, no app listener, settings search and favorites, native reload without app warning, and separate website handler still receives its event');

 const peer=await context.newPage();await peer.goto(fixtureOrigin);
 const peerSetting=await general(peer);
 await setting.check();
 await peer.waitForFunction(()=>document.querySelector('[data-toggle=confirmBeforeLeaving]')?.checked);
 assert.equal(await count(page),0);
 assert.equal(await count(peer),0);
 assert.equal(await request(page),false);
 await page.locator('[data-toggle=confirmClose]').uncheck();
 const group=page.getByRole('checkbox',{name:'Quick Access Confirm Before Closing VOID III',exact:true});
 await group.uncheck();assert.equal(await count(page),0);
 await group.check();assert.equal(await count(page),0);
 await openWebsite(page);
 await page.locator('#new-tab').click();
 await page.locator('#address').fill(site+'/pending');
 await page.locator('#address').press('Enter');
 await page.getByRole('button',{name:'Stop loading',exact:true}).waitFor();
 assert.equal(await count(page),1);
 await page.locator('#address').click();
 await observe(page,'reload-one-loaded-one-pending',enabled,()=>reload(page));
 await general(page);
 await addSites(page);
 assert.equal(await request(page),true);
 await observe(page,'internal-tabs',{...enabled,native:false},async()=>{
  await page.getByRole('tab',{name:'Fixture main',exact:true}).click();
  await page.getByRole('tab',{name:'Fixture destination',exact:true}).click();
  await page.locator('.tab-row.active [data-close-tab]').click();
 });
 assert.equal(await request(page),false);
 await page.locator('#new-tab').click();await openWebsite(page,'/destination');
 await page.locator('#address').click();
 await observe(page,'reload-on',enabled,()=>reload(page));
 assert.equal(await (await general(page)).isChecked(),true);
 assert.equal(await count(page),0);
 report.checks.push('On is synchronized and persistent, one loaded and one pending website prompt on reload, and dropping below two sites removes the listener');

 await addSites(page);
 await page.locator('#address').click();
 await observe(page,'navigate-on',enabled,()=>leave(page));
 await page.goto(fixtureOrigin);await general(page);
 await setting.uncheck();
 await peer.waitForFunction(()=>!document.querySelector('[data-toggle=confirmBeforeLeaving]')?.checked);
 assert.equal(await peerSetting.isChecked(),false);
 await addSites(page);await page.locator('#address').click();
 await observe(page,'navigate-off',disabled,()=>leave(page));

 await addSites(peer);await peer.locator('#address').click();
 await observe(peer,'close-off',disabled,()=>close(peer));
 await page.goto(fixtureOrigin);await general(page);await setting.check();
 await addSites(page);await page.locator('#address').click();
 assert.deepEqual(errors,[]);
 await observe(page,'close-on',enabled,()=>close(page));
 report.checks.push('Actual browser beforeunload dialogs on close, reload and navigation with On, and no app dialog on the same actions with Off');
 const output=process.env.VOID_BROWSER_OUTPUT||'test-results/exit-confirmation';await mkdir(output,{recursive:true});
 await writeFile(`${output}/${process.env.VOID_BROWSER_REPORT||'chromium'}.json`,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
}finally{await browser.close();}
