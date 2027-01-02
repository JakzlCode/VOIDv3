import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {changelogHistory} from '../public/changelog-history.js';
import {VERSION} from '../public/version.js';

const candidate=pathToFileURL(process.argv[2]||'latest.html').href;
const original=pathToFileURL(process.argv[3]||'candidates/ui-refinement/VOID-III.html').href;
const output=process.env.VOID_BROWSER_OUTPUT||'test-results/changelog-milestones/'+(process.env.VOID_BROWSER_REPORT||'chromium');
const browser=await chromium.launch({executablePath:browserPath(),headless:true,chromiumSandbox:true});
const report={browser:browser.version(),protocol:'file:',checks:[],search:[],corners:[]};
try{
 await mkdir(output,{recursive:true});
 const context=await browser.newContext({viewport:{width:1180,height:800},reducedMotion:'reduce'});
 // UI coverage for the exact standalone bytes. Keep relays out of this test.
 await context.routeWebSocket('**/*',socket=>socket.close());
 await context.addInitScript(()=>{
  if(window!==top||location.protocol!=='file:')return;
  const key='void-iii:settings';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({scrollingWarningDismissed:true}));
 });

 const page=await context.newPage(),baseline=await context.newPage(),errors=[];
 const shot=(target,name)=>target.screenshot({path:output+'/'+name+'.png',animations:'disabled'});
 const pass=label=>{report.checks.push(label);console.log('PASS',label);};
 const section=async(target,name)=>{
  if(!await target.locator('.settings-panel').isVisible())await target.locator('#settings-button').click();
  const button=target.locator(`[data-section="${name}"]`);
  await button.click();assert.equal(await button.getAttribute('aria-current'),'page');
 };
 for(const target of [baseline,page]){
  target.setDefaultTimeout(9000);
  target.on('pageerror',error=>errors.push(error.message));
  await target.goto(target===page?candidate:original);
  assert(target.url().startsWith('file:'));
  await section(target,'general');
 }
 const emptySearch=async(target,width,font)=>{
  await target.setViewportSize({width,height:760});
  if(font)await target.evaluate(size=>document.documentElement.style.setProperty('--font-size',size+'px'),font);
  await target.locator('#toggle-settings-search').click();
  await target.locator('#settings-search').fill('zzznomatchzzz');
  const empty=target.getByText('No settings found',{exact:true}).filter({visible:true}).first();
  await empty.waitFor();
  return empty.evaluate(node=>{
   const popup=node.parentElement.getBoundingClientRect(),search=node.closest('.settings-search').getBoundingClientRect();
   const divider=document.querySelector('.settings-header').getBoundingClientRect().bottom;
   return {left:popup.left,top:popup.top,width:popup.width,height:popup.height,fieldTop:search.top,
    fieldGap:popup.top-search.bottom,dividerOverlap:popup.bottom-divider,paddingTop:getComputedStyle(node).paddingTop,
    paddingBottom:getComputedStyle(node).paddingBottom,font:getComputedStyle(node).fontSize,
    visible:!!document.elementFromPoint(popup.x+popup.width-12,popup.bottom-5)?.closest('.settings-search-results'),
    navRailVisibility:document.querySelector('[data-scroll-owner="settings-nav"]')?.checkVisibility({visibilityProperty:true})};
  });
 };
 for(const [width,font] of [[1180,0],[680,11],[680,17],[1000,20]]){
  const before=await emptySearch(baseline,width,font);
  const after=await emptySearch(page,width,font);
  report.search.push({width,font,before,after});
  console.log('GEOMETRY',width,font,JSON.stringify({before,after}));
  for(const key of ['left','top','width','fieldTop','font'])assert.equal(after[key],before[key],key+' at '+width);
  assert.equal(after.fieldGap,5);
  assert.equal(after.paddingTop,after.paddingBottom);
  assert.equal(after.height-before.height,6);
  assert(after.dividerOverlap>0&&after.dividerOverlap<=18,'The popup bottom should sit just below the divider');
  assert(after.left>=0&&after.left+after.width<=width&&after.visible);
  assert.equal(after.navRailVisibility,false);
  await shot(page,`search-${width}-${font||'default'}`);
  for(const target of [page,baseline]){
   await target.locator('#settings-search').press('Escape');
   await target.locator('#settings-search').press('Escape');
  }
 }
 await baseline.close();
 await page.setViewportSize({width:1180,height:800});
 pass('Original empty search position and width with centered content across four viewport and font combinations');

 for(const theme of ['purple','midnight','light']){
  await section(page,'appearance');
  await page.locator(`[data-theme-choice="${theme}"]`).click();
  await section(page,'general');
  const geometry=await page.locator('[data-section=general]').evaluate(tab=>{
   const style=getComputedStyle(tab),rect=tab.getBoundingClientRect(),nav=tab.parentElement;
   const line=nav.querySelector('.settings-indicator'),underline=line.getBoundingClientRect();
   return {radii:[style.borderTopLeftRadius,style.borderTopRightRadius,style.borderBottomRightRadius,style.borderBottomLeftRadius],
    tabBottom:rect.bottom,navBottom:nav.getBoundingClientRect().bottom,lineBottom:underline.bottom,
    leftGap:underline.left-rect.left,widthGap:underline.width-rect.width,underline:getComputedStyle(line).backgroundColor};
  });
  const [tl,tr,br,bl]=geometry.radii;
  assert.equal(tl,tr);assert(parseFloat(tl)>0);assert.equal(br,'0px');assert.equal(bl,'0px');
  assert(geometry.tabBottom===geometry.navBottom);
  assert(Math.abs(geometry.leftGap)<1&&Math.abs(geometry.widthGap)<=1);
  assert(geometry.tabBottom-geometry.lineBottom<=1.5);
  report.corners.push({theme,...geometry});
  await shot(page,'general-'+theme);
 }
 pass('General tab corners and accent underline are aligned in all three themes');

 await section(page,'about');
 const trigger=page.getByRole('button',{name:'Open changelog',exact:true});
 const version=page.locator('.about-version > span');
 const opacity=()=>trigger.evaluate(node=>getComputedStyle(node).opacity);
 assert.equal(await version.textContent(),`Version ${VERSION}`);
 await page.mouse.move(0,0);
 assert.equal(await opacity(),'0');
 const versionBox=await version.boundingBox();
 await version.hover();assert.equal(await opacity(),'1');
 assert.deepEqual(await version.boundingBox(),versionBox);
 await shot(page,'about-version-hover');
 await version.click();assert.equal(context.pages().length,1);
 const iconBox=await trigger.boundingBox();
 await page.mouse.move(iconBox.x+iconBox.width/2,iconBox.y+iconBox.height/2);
 await page.mouse.down();
 await page.mouse.move(versionBox.x,versionBox.y+versionBox.height/2,{steps:5});
 await page.mouse.up();
 assert.equal(await page.evaluate(()=>getSelection().toString()),'');
 assert.equal(context.pages().length,1);
 assert.equal(await page.locator('.release-notes').count(),0);
 await page.mouse.move(0,0);
 await page.getByRole('link',{name:'GUST'}).focus();await page.keyboard.press('Shift+Tab');
 assert.equal(await trigger.evaluate(node=>node===document.activeElement),true);
 assert.equal(await opacity(),'1');
 pass('The version label is ordinary text, and the adjacent icon reveals on hover and Tab focus without shifting the label');

 const [popup]=await Promise.all([page.waitForEvent('popup'),trigger.click()]);
 popup.on('pageerror',error=>errors.push(error.message));
 assert.equal(await popup.title(),'VOID III Changelog');
 assert.equal(await popup.locator('h1').textContent(),'Changelog');
 assert.equal(await popup.locator('main').evaluate(node=>node===document.activeElement),true);
 assert.equal(await page.evaluate(()=>getSelection().toString()),'');
 assert.equal(await popup.evaluate(()=>getSelection().toString()),'');
 assert.equal(await popup.evaluate(()=>window.opener===null),true);
 assert(await popup.getByText('Current version '+VERSION,{exact:true}).isVisible());
 const titles=await popup.locator('.changelog-release h3').allTextContents();
 assert.deepEqual(titles,changelogHistory.map(entry=>entry.title));
 const numbers=await popup.locator('.changelog-release > .changelog-meta').allTextContents();
 assert.deepEqual(numbers.map(text=>Number(text.match(/^Entry (\d+)/)[1])),changelogHistory.map((_,index)=>changelogHistory.length-index));
 const versions=numbers.map(text=>text.match(/^Entry \d+ · (v\d+\.\d+\.\d+(?:-(?:stage|rc\.)[\w.]+)?)/)[1]);
 assert.equal(new Set(versions).size,versions.length);
 assert.equal(versions[0],'v'+changelogHistory[0].version);
 assert(await popup.getByRole('heading',{name:'VOID III v1.5.0'}).isVisible());
 assert(!versions.includes('v1.4.11'));
 assert.equal(versions.at(-1),'v1.0.0');
 assert(versions.includes('v1.2.10'));
 await popup.locator('.scrollbar-svg:visible').first().waitFor({timeout:9000});
 const light=await popup.evaluate(()=>getComputedStyle(document.body).backgroundColor);
 await shot(popup,'changelog-paper');
 const selectionPoints=await popup.locator('.changelog-release > ul li').first().evaluate(note=>{
  const text=note.firstChild,range=document.createRange();
  return [0,25].map(offset=>{
   range.setStart(text,offset);range.collapse(true);
   const box=range.getBoundingClientRect();
   return [box.left,box.top+box.height/2];
  });
 });
 await popup.mouse.move(...selectionPoints[0]);
 await popup.mouse.down();
 await popup.mouse.move(...selectionPoints[1],{steps:6});
 await popup.mouse.up();
 assert(await popup.evaluate(()=>getSelection().toString().trim().length>0),'User selection must remain available in release notes');
 await popup.locator('h2').click();
 const firstEntry=popup.locator('.changelog-release').filter({hasText:'Changelog access and version history'});
 const records=firstEntry.getByText('Project records',{exact:true});
 await records.focus();await popup.keyboard.press('Enter');
 assert(await firstEntry.getByText('tests/changelog-window.test.mjs',{exact:true}).isVisible());
 await popup.keyboard.press('Enter');
 await popup.setViewportSize({width:430,height:570});
 assert(await popup.locator('.changelog-hero img').evaluate(img=>img.complete&&img.naturalWidth>0));
 assert(await popup.locator('main').evaluate(node=>node.scrollWidth===node.clientWidth&&node.scrollHeight>node.clientHeight));
 await shot(popup,'changelog-narrow');
 await popup.locator('main').focus();
 await popup.keyboard.press('End');
 await popup.locator('.changelog-release').last().scrollIntoViewIfNeeded();
 await popup.waitForFunction(()=>{
  const node=document.querySelector('main');
  return node.scrollHeight-node.clientHeight-node.scrollTop<=1;
 });
 await shot(popup,'changelog-earliest');
 pass('Pointer activation opens the standalone history without selection and leaves release notes selectable');

 await popup.emulateMedia({reducedMotion:'no-preference'});
 const main=popup.locator('main');
 const scrollbar=popup.locator('.scrollbar-layer[data-scroll-owner="changelog-history"]');
 const rail=scrollbar.locator('.scrollbar-rail').first();
 const thumb=scrollbar.locator('.scrollbar-thumb').first();
 assert.equal(await scrollbar.count(),1);
 const strokeShape=path=>path.evaluate(node=>{
  const style=getComputedStyle(node);
  return [style.strokeWidth,style.strokeLinecap,style.strokeLinejoin];
 });
 const appThumb=page.locator('[data-scroll-owner="settings-panel"] .scrollbar-thumb').first();
 assert.deepEqual(await strokeShape(thumb),await strokeShape(appThumb));
 const straight=await thumb.getAttribute('d');
 assert(!straight.includes(' A '));
 await popup.waitForFunction(()=>document.documentElement.dataset.nativeElastic==='on');
 await main.evaluate(node=>node.scrollTop=0);
 await popup.waitForFunction(()=>document.querySelector('main').scrollTop===0);
 const elasticity=await main.evaluate(async node=>{
  const frame=node.parentElement,content=node.firstElementChild,point=()=>[frame.offsetWidth,frame.offsetHeight,...['x','y'].map(k=>frame.getBoundingClientRect()[k])];
  const start=point(),rail=document.querySelector('[data-scroll-owner="changelog-history"] .scrollbar-rail'),path=rail.getAttribute('d');
  const thumb=rail.parentElement.querySelector('.scrollbar-thumb');
  const target=node.querySelector('summary');
  const link=document.createElement('a');link.href='#changelog-history';link.textContent='Test link';
  node.querySelector('.changelog-release li').append(link);
  const wheel=(element,deltaY)=>element.dispatchEvent(new WheelEvent('wheel',{deltaY,bubbles:true,cancelable:true,composed:true}));
  const snapshot=async()=>{
   const translate=content.style.translate;
   await new Promise(requestAnimationFrame);
   return {translate,offset:node.dataset.elasticOffset,scrollTop:node.scrollTop,extent:node.scrollHeight-node.clientHeight,curvature:getComputedStyle(node).borderTopRightRadius,frame:point(),path:rail.getAttribute('d'),thumb:thumb.getAttribute('d')};
  };
  node.scrollTop=0;wheel(link,-110);const top=await snapshot();wheel(link,230);const reversal=node.scrollTop;
  node.scrollTop=node.scrollHeight;wheel(target,110);const bottom=await snapshot();
  link.remove();
  return {start,path,top,bottom,reversal};
 });
 assert(parseFloat(elasticity.top.translate.split(' ')[1])>0);
 assert(parseFloat(elasticity.bottom.translate.split(' ')[1])<0);
 assert(elasticity.reversal>0);
 for(const state of [elasticity.top,elasticity.bottom]){
  assert.deepEqual(state.frame,elasticity.start);
  assert.equal(state.path,elasticity.path);
  assert(state.thumb.includes(' A '),JSON.stringify({straight,...state}));
 }
 await popup.waitForFunction(()=>!document.querySelector('.changelog-content').style.translate);
 await main.evaluate(node=>node.scrollTop=0);
 await popup.waitForFunction(()=>document.querySelector('#changelog-history').dataset.elasticOffset==='0');
 const coordinates=(path,fraction)=>path.evaluate((node,f)=>{
  const point=node.getPointAtLength(node.getTotalLength()*f);
  const svg=new DOMPoint(point.x,point.y).matrixTransform(node.getScreenCTM());
  return [svg.x,svg.y];
 },fraction);
 await popup.mouse.click(...await coordinates(rail,.7));
 await popup.waitForFunction(()=>document.querySelector('#changelog-history').scrollTop>300);
 const clickPosition=await main.evaluate(node=>node.scrollTop);
 const thumbFraction=await thumb.evaluate(node=>(Number(node.dataset.start)+Number(node.dataset.length)/2)/node.getTotalLength());
 const [tx,ty]=await coordinates(thumb,thumbFraction);
 await popup.mouse.move(tx,ty);await popup.mouse.down();await popup.mouse.move(tx,ty-48,{steps:6});await popup.mouse.up();
 assert(await main.evaluate(node=>node.scrollTop)<clickPosition);
 await main.evaluate(node=>node.scrollTop=240);
 await popup.mouse.move(140,140);await popup.mouse.wheel(0,100);
 await popup.waitForFunction(()=>document.querySelector('main').scrollTop>=339);
 pass('Shared scrollbar scrolls, reverses, drags and clicks, with real browser mouse input and synthetic first-gesture overscroll at both edges');

 await main.evaluate(node=>node.scrollTop=350);
 await page.bringToFront();
 await section(page,'general');
 await page.locator('[data-toggle=autoSyncSettings]').uncheck();
 await section(page,'appearance');
 for(const [name,expected] of [['Blue','#6ca8e8'],['Sage','#70bba0'],['Purple','#9b6dff']]){
  await page.getByRole('button',{name:name+' accent',exact:true}).click();
  await popup.waitForFunction(color=>document.documentElement.style.getPropertyValue('--accent')===color,expected);
 }
 await page.locator('#custom-accent').click();
 await page.locator('#picker-hex').fill('#c76c5a');
 await page.locator('#picker-apply').click();
 await popup.waitForFunction(()=>document.documentElement.style.getPropertyValue('--accent')==='#c76c5a');
 const appearance=target=>target.evaluate(()=>{
  const root=getComputedStyle(document.documentElement);
  return {scheme:root.colorScheme,background:getComputedStyle(document.body).backgroundColor,ink:root.getPropertyValue('--accent-ink').trim()};
 });
 assert.deepEqual(await appearance(popup),await appearance(page));
 assert.notEqual((await appearance(popup)).background,light);
 // The app has explicit themes. A test rule verifies that an OS-dependent
 // resolved token also updates by the media listener alone.
 await page.emulateMedia({colorScheme:'light'});
 const systemThemeRule=await page.addStyleTag({content:'@media (prefers-color-scheme: dark){:root[data-theme=light]{--paper-bg:#e8eaf0}}'});
 for(const colorScheme of ['dark','light']){
  await page.emulateMedia({colorScheme});
  const expected=(await appearance(page)).background;
  await popup.waitForFunction(color=>getComputedStyle(document.body).backgroundColor===color,expected);
  assert.deepEqual(await appearance(popup),await appearance(page));
  assert.equal(expected==='rgb(232, 234, 240)',colorScheme==='dark');
 }
 await systemThemeRule.evaluate(style=>style.remove());
 assert.equal(await main.evaluate(node=>node.scrollTop),350);
 assert.equal(await scrollbar.count(),1);
 await page.locator('[data-theme-choice=midnight]').click();
 await popup.waitForFunction(background=>getComputedStyle(document.body).backgroundColor!==background,light);
 await section(page,'about');
 await trigger.focus();await page.keyboard.press('Enter');
 assert.equal(context.pages().length,2);
 assert.notEqual(await popup.evaluate(()=>getComputedStyle(document.body).backgroundColor),light);
 await popup.setViewportSize({width:760,height:720});
 await popup.locator('main').focus();
 await popup.keyboard.press('Home');
 await popup.waitForFunction(()=>document.querySelector('main').scrollTop===0);
 await shot(popup,'changelog-midnight');
 await popup.close();
 pass('Accent presets, custom color, Paper tint and theme change live with cross-instance sync disabled and scroll position preserved');

 await page.bringToFront();
 await page.evaluate(()=>{window.priorOpen=window.open;window.open=()=>{window.popupAttempts=(window.popupAttempts||0)+1;return null;};});
 await trigger.click();
 const dialog=page.getByRole('dialog',{name:'VOID III Changelog'});
 await dialog.waitFor();
 assert.deepEqual(await dialog.locator('.changelog-release h3').allTextContents(),titles);
 assert.equal(await dialog.locator('.changelog-content').evaluate(node=>node===document.activeElement),true);
 assert.equal(await page.evaluate(()=>getSelection().toString()),'');
 await shot(page,'changelog-blocked-fallback');
 await page.keyboard.press('Escape');
 await dialog.waitFor({state:'detached'});
 assert.equal(await trigger.evaluate(node=>node===document.activeElement),true);
 assert.equal(await page.evaluate(()=>window.popupAttempts),1);
 assert.deepEqual(errors,[]);
 pass('Simulated popup blocking opens the same complete changelog in an accessible fallback and restores focus');

 await page.evaluate(()=>{window.open=window.priorOpen;delete window.priorOpen;});
 await section(page,'general');
 const confirm=page.getByRole('checkbox',{name:'Confirm Before Closing VOID III',exact:true});
 assert.equal(await confirm.isChecked(),false);
 await confirm.check();
 const requestsConfirmation=target=>target.evaluate(()=>{
  const event=new Event('beforeunload',{cancelable:true});dispatchEvent(event);return event.defaultPrevented;
 });
 assert.equal(await requestsConfirmation(page),false);
 const address=page.locator('#address');
 for(const domain of ['one.example','two.example']){
  await page.locator('#new-tab').click();
  await address.fill('https://'+domain+'/');await address.press('Enter');
  assert.equal(await requestsConfirmation(page),domain==='two.example');
 }
 await section(page,'privacy');
 const [blank]=await Promise.all([page.waitForEvent('popup'),page.locator('#open-blank').click()]);
 await blank.waitForFunction(()=>window.__VOID_APP_INITIALIZED__===true);
 assert.equal(blank.url(),'about:blank');
 assert.equal(await requestsConfirmation(blank),true);
 await blank.locator('#address').click();
 const dialogs=[];
 blank.on('dialog',async dialog=>{dialogs.push(dialog.type());await dialog.accept();});
 await Promise.all([blank.waitForEvent('close'),blank.close({runBeforeUnload:true})]);
 assert.deepEqual(dialogs,['beforeunload']);
 assert.equal(page.isClosed(),false);
 pass('Loading website tabs reach the threshold; the exact standalone about:blank copy shows one native confirmation for its own tabs');
 await writeFile(output+'/results.json',JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();}
