import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {pngContent} from '../scripts/png-idat.mjs';

const baseline='candidates/context-editor-blur/VOID-III.html';
const candidate=process.argv[2]||'candidates/popup-motion-alignment/VOID-III.html';
const output=process.env.VOID_BROWSER_OUTPUT||'test-results/popup-motion-alignment/'+(process.env.VOID_BROWSER_REPORT||'chromium');
const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const report={browser:browser.version(),checks:[],empty:[],address:[]};
const noResults='.settings-search-no-results';
const contextMenu='.context-menu:not([data-motion-closing])';

async function openFile(path){
 const context=await browser.newContext({viewport:{width:1200,height:800}});
 await context.routeWebSocket('**/*',socket=>socket.close());
 await context.addInitScript(()=>{
  if(location.protocol==='file:'&&!localStorage.getItem('void-iii:settings'))localStorage.setItem('void-iii:settings',JSON.stringify({scrollingWarningDismissed:true}));
 });
 const page=await context.newPage();
 page.setDefaultTimeout(10000);
 await page.goto(pathToFileURL(path).href,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__VOID_APP_INITIALIZED__===true);
 return page;
}

async function section(page,name){
 if(!await page.locator('.settings-panel').isVisible())await page.locator('#settings-button').click();
 await page.locator(`[data-section="${name}"]`).click();
}

async function measureEmpty(page,query='nomatchingoptionshere'){
 await page.locator('#toggle-settings-search').click();
 await page.locator('#settings-search').fill(query);
 await page.locator(noResults).waitFor();
 return page.locator(noResults).evaluate(async node=>{
  await new Promise(requestAnimationFrame);
  await Promise.all(node.closest('.settings-search').getAnimations({subtree:true}).map(animation=>animation.finished.catch(()=>{})));
  const box=node.getBoundingClientRect(),heading=node.querySelector('.settings-search-empty'),range=document.createRange();
  range.selectNodeContents(heading);
  const text=range.getBoundingClientRect();
  return {
   x:box.x,y:box.y,width:box.width,height:box.height,top:text.top-box.top,bottom:box.bottom-text.bottom,
   lineCount:range.getClientRects().length,
  };
 });
}

function inkRows(bytes){
 const {chunks,filtered}=pngContent(bytes),header=chunks.find(item=>item.type==='IHDR').chunk;
 const width=header.readUInt32BE(8),height=header.readUInt32BE(12),channels=header[17]===6?4:3;
 assert.equal(header[16],8);
 assert([2,6].includes(header[17]));
 let previous=new Uint8Array(width*channels);
 const rows=[];
 for(let y=0,offset=0;y<height;y++){
  const filter=filtered[offset++],row=new Uint8Array(previous.length);
  for(let x=0;x<row.length;x++){
   const left=row[x-channels]||0,above=previous[x],diagonal=previous[x-channels]||0;
   const p=left+above-diagonal;
   const [a,b,c]=[left,above,diagonal].map(value=>Math.abs(p-value));
   const paeth=a<=b&&a<=c?left:b<=c?above:diagonal;
   row[x]=(filtered[offset++]+[0,left,above,Math.floor((left+above)/2),paeth][filter])&255;
  }
  let bright=0;
  for(let x=0;x<row.length;x+=channels)if(row[x]+row[x+1]+row[x+2]>345)bright++;
  if(bright>=3)rows.push(y);
  previous=row;
 }
 assert(rows.length>0);
 return [rows[0],rows.at(-1)];
}

async function readAddress(page){
 return page.locator('#address-form').evaluate(form=>{
  const [input,display,icon]=['#address','.address-display','#address-icon svg'].map(id=>form.querySelector(id));
  const outer=form.getBoundingClientRect();
  const box=node=>{
   const rect=node.getBoundingClientRect(),style=getComputedStyle(node);
   return {x:rect.x,y:rect.y,height:rect.height,center:rect.y+rect.height/2,weight:style.fontWeight,lineHeight:style.lineHeight,padding:style.padding,font:style.fontFamily};
  };
  return {bar:{center:outer.y+outer.height/2,height:outer.height},input:box(input),display:box(display),icon:box(icon)};
 });
}

async function measureMotion(page,selector,trigger){
 return page.evaluate(async ({selector,trigger})=>{
  const button=document.querySelector(trigger);
  const frame=()=>new Promise(requestAnimationFrame);
  const read=()=>({
   popup:Number(getComputedStyle(document.querySelector(selector)).opacity),
   blur:Number(getComputedStyle(document.body,'::before').opacity),
   visible:getComputedStyle(document.body,'::before').visibility,
  });
  const take=async()=>{
   const samples=[];
   for(let i=0;i<8;i++){await frame();if(document.querySelector(selector))samples.push(read());}
   return samples;
  };
  button.click();
  const opening=await take();
  await Promise.all(document.querySelector(selector).getAnimations().map(animation=>animation.finished.catch(()=>{})));
  button.click();
  const closing=await take();
  await Promise.all((document.querySelector(selector)?.getAnimations()||[]).map(animation=>animation.finished.catch(()=>{})));
  await frame();
  return {opening,closing,visibility:getComputedStyle(document.body,'::before').visibility,popupExists:!!document.querySelector(selector)};
 },{selector,trigger});
}

async function benchmark(){
 const runs=[];
 for(const [build,path] of [['before',baseline],['after',candidate]]){
  const page=await openFile(path);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
  for(const intensity of [6,20]){
   await section(page,'appearance');
   await page.locator('[data-slider=blurIntensity]').evaluate((node,intensity)=>{node.value=intensity;node.dispatchEvent(new Event('input',{bubbles:true}));},intensity);
   await page.locator('#home-button').click();
   const exercise=cycles=>page.evaluate(async cycles=>{
    const button=document.querySelector('#quick-settings-button');
    const tick=()=>new Promise(requestAnimationFrame);
    const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const intervals=[];
    let previous,active=true;
    const frame=now=>{if(previous!==undefined)intervals.push(now-previous);previous=now;if(active)requestAnimationFrame(frame);};
    const times=[];
    requestAnimationFrame(frame);
    for(let cycle=0;cycle<cycles;cycle++){
     const start=performance.now();
     button.click();await tick();await tick();const open=performance.now()-start;
     await sleep(365);
     const end=performance.now();
     button.click();await tick();await tick();const close=performance.now()-end;
     await sleep(365);times.push({open,close});
    }
    active=false;
    return {intervals,times};
   },cycles);
   await exercise(1);
   const from=await metrics(),{intervals,times}=await exercise(4),to=await metrics();
   const sum=key=>Math.round((to[key]-from[key])*1000);
   const median=values=>+values.toSorted((a,b)=>a-b)[Math.floor(values.length/2)].toFixed(1);
   runs.push({
    build,intensity,cycles:times.length,throttle:4,taskMs:sum('TaskDuration'),scriptMs:sum('ScriptDuration'),
    layouts:to.LayoutCount-from.LayoutCount,styleRecalculations:to.RecalcStyleCount-from.RecalcStyleCount,
    medianOpenPaintOpportunityMs:median(times.map(row=>row.open)),medianClosePaintOpportunityMs:median(times.map(row=>row.close)),
    framesOver25ms:intervals.filter(value=>value>25).length,frames:intervals.length,
   });
  }
  await page.context().close();
 }
 await writeFile(output+'/benchmark.json',JSON.stringify(runs,null,2)+'\n');
 console.log(JSON.stringify(runs));
}

try{
 await mkdir(output,{recursive:true});
 if(process.env.VOID_POPUP_BENCHMARK==='1'){await benchmark();}
 else{
  const first=await openFile(baseline),page=await openFile(candidate),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const pass=label=>{report.checks.push(label);console.log('PASS',label);};
  const shot=name=>page.screenshot({path:output+'/'+name+'.png',animations:'disabled'});
  const quick=page.getByRole('button',{name:'Quick Settings',exact:true});
  const backdrop=()=>page.evaluate(()=>getComputedStyle(document.body,'::before').visibility);
  const waitBackdrop=value=>page.waitForFunction(value=>getComputedStyle(document.body,'::before').visibility===value,value);
  await section(first,'general');
  await section(page,'general');
  const original=await measureEmpty(first),centered=await measureEmpty(page);
  for(const key of ['x','y','width','height'])assert.equal(centered[key],original[key]);
  assert(Math.abs(centered.top-centered.bottom)<=1);
  report.empty.push({baseline:original,candidate:centered});
  await shot('centered-search');
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');
  await first.context().close();
  await page.setViewportSize({width:690,height:740});
  await section(page,'appearance');
  await page.locator('[data-theme-choice=light]').click();
  const font=page.getByRole('combobox',{name:'General Font',exact:true});
  await font.click();await page.getByRole('option',{name:'Inter',exact:true}).click();
  await page.evaluate(()=>{document.documentElement.style.zoom='1.25';document.documentElement.style.setProperty('--font-size','17px');});
  await measureEmpty(page);
  const wrapped=await page.locator(noResults).evaluate(node=>{
   node.querySelector('p').textContent='No settings found for this search. Try another search term to find an available setting.';
   const box=node.getBoundingClientRect(),range=document.createRange();
   range.selectNodeContents(node.querySelector('p'));
   const text=range.getBoundingClientRect();
   return {top:text.top-box.top,bottom:box.bottom-text.bottom,lines:range.getClientRects().length};
  });
  assert(wrapped.lines>1&&Math.abs(wrapped.top-wrapped.bottom)<=1);
  report.empty.push({wrapped});
  await shot('centered-search-narrow');
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');
  await page.evaluate(()=>document.documentElement.style.zoom='');
  await page.setViewportSize({width:1200,height:800});
  await section(page,'appearance');await page.locator('[data-theme-choice=purple]').click();
  pass('Empty Settings results keep the same bounds and center default and wrapped text, including Inter, Paper and 125% CSS zoom');

  for(const surface of ['#metrics-button','.tab-select','#bookmarks-bar']){
   await page.locator(surface).first().click({button:'right'});
   const menu=page.locator(contextMenu);await menu.waitFor();
   assert.equal(await menu.getAttribute('data-void-popup'),null);
   assert.equal(await backdrop(),'hidden');
   await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});
  }
  await quick.click();await waitBackdrop('visible');
  await page.locator('.quick-heading h2').click({button:'right'});
  assert(await page.locator(contextMenu).isVisible());
  assert.equal(await backdrop(),'visible');
  assert.equal(await page.locator('[data-void-popup]').count(),1);
  await page.keyboard.press('Escape');
  await page.locator('[data-quick=theme] button').click();
  assert.equal(await page.locator('[data-void-popup]').count(),2);
  await page.keyboard.press('Escape');assert.equal(await backdrop(),'visible');
  await page.mouse.click(4,4);await waitBackdrop('hidden');
  pass('Right-click menus never acquire blur ownership and an existing parent popup keeps its backdrop');

  for(const intensity of [6,20]){
   await section(page,'appearance');
   await page.locator('[data-slider=blurIntensity]').evaluate((node,value)=>{node.value=value;node.dispatchEvent(new Event('input',{bubbles:true}));},intensity);
   const cycle=await measureMotion(page,'.quick-settings','#quick-settings-button');
   report[`blur${intensity}`]=cycle;
   for(const samples of [cycle.opening,cycle.closing]){
    const middle=samples.filter(frame=>frame.blur>.08&&frame.blur<.94);
    assert(middle.length,JSON.stringify(cycle));
    assert(middle.every(frame=>Math.abs(frame.popup-frame.blur)<.22),JSON.stringify(cycle));
   }
   assert.equal(cycle.visibility,'hidden');assert(!cycle.popupExists);
  }
  const testPopup=page.getByRole('button',{name:'Test Popup',exact:true});
  await testPopup.click();
  const dialog=page.getByRole('dialog',{name:'Test Popup'});
  await page.waitForFunction(()=>getComputedStyle(document.body,'::before').opacity==='1');
  await shot('test-popup-20px');
  const modalExit=await dialog.evaluate(async node=>{
   node.querySelector('[value=confirm]').click();
   const samples=[];
   for(let i=0;i<8;i++){
    await new Promise(requestAnimationFrame);
    if(node.open)samples.push([Number(getComputedStyle(node).opacity),Number(getComputedStyle(document.body,'::before').opacity)]);
   }
   return samples;
  });
  assert(modalExit.some(([panel,background])=>background>.08&&background<.94&&Math.abs(panel-background)<.22),JSON.stringify(modalExit));
  await dialog.waitFor({state:'detached'});
  for(const action of ['open','close','open','close']){
   await quick.click();
   assert.equal(await quick.getAttribute('aria-expanded'),action==='open'?'true':'false');
  }
  await waitBackdrop('hidden');
  await page.emulateMedia({reducedMotion:'reduce'});
  await quick.click();assert.equal(await page.evaluate(()=>getComputedStyle(document.body,'::before').opacity),'1');
  await quick.click();assert.equal(await backdrop(),'hidden');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('[data-slider=animationSpeed]').press('Home');
  await quick.click();assert.equal(await page.evaluate(()=>getComputedStyle(document.body,'::before').opacity),'1');
  await quick.click();assert.equal(await backdrop(),'hidden');
  pass('Menu and native modal backdrops fade with their popups at 6 px and 20 px, including rapid reversals, Reduce Motion and speed 0');

  const url='https://www.example.test/path?q=hello#end';
  const address=page.locator('#address'),textArea=page.locator('.address-text');
  await address.fill(url);await address.press('Enter');
  const before=await readAddress(page);
  const unselected=inkRows(await textArea.screenshot({path:output+'/address-unfocused.png',caret:'hide'}));
  await address.click();
  assert.equal(await address.evaluate(node=>node.selectionEnd-node.selectionStart),url.length);
  await shot('address-selected');
  await address.press('ArrowLeft');
  const focused=inkRows(await textArea.screenshot({path:output+'/address-focused.png',caret:'hide'}));
  const after=await readAddress(page);
  assert.deepEqual(after,before);
  assert(Math.abs(before.icon.center-before.bar.center)<=.5);
  assert(Math.abs(before.input.center-before.display.center)<=.5);
  assert.deepEqual(focused,unselected);
  report.address.push({before,after,inkRows:{unselected,focused}});
  await address.press('Escape');
  await section(page,'browsing');
  await page.getByRole('checkbox',{name:'Show Full URL',exact:true}).uncheck();
  assert.equal(await page.locator('.address-display').textContent(),'settings/browsing');
  await section(page,'appearance');
  const addressFont=page.getByRole('combobox',{name:'Address Bar Font',exact:true});
  await addressFont.click();await page.getByRole('option',{name:'Inter',exact:true}).click();
  await page.getByRole('combobox',{name:'Tab orientation',exact:true}).click();
  await page.getByRole('option',{name:'Horizontal',exact:true}).click();
  await page.setViewportSize({width:600,height:740});
  const narrow=await readAddress(page);
  assert.equal(narrow.input.center,narrow.display.center);
  assert.equal(narrow.input.lineHeight,narrow.display.lineHeight);
  assert.equal(narrow.input.font,narrow.display.font);
  assert.equal(narrow.input.padding,narrow.display.padding);
  await shot('address-narrow-horizontal');
  report.address.push({narrow});
  pass('Full and simplified address layers share geometry; glyph rows stay fixed through focus and selection, including alternate font and horizontal tabs');
  assert.deepEqual(errors,[]);
  await writeFile(output+'/results.json',JSON.stringify(report,null,2)+'\n');
 }
}finally{await browser.close();}
