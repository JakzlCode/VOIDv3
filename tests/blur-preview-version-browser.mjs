import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const candidate=pathToFileURL(process.argv[2]||'candidates/blur-preview-version/VOID-III.html').href;
const output='test-results/blur-preview-version/'+(process.env.VOID_BROWSER_REPORT||'chromium');
const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const checks=[];
const errors=[];

async function openContext(appearance){
 const context=await browser.newContext({viewport:{width:1120,height:780},reducedMotion:'reduce'});
 await context.routeWebSocket('**/*',socket=>socket.close());
 await context.addInitScript(appearance=>{
  if(location.protocol==='file:'&&!localStorage.getItem('void-iii:settings')){
   localStorage.setItem('void-iii:settings',JSON.stringify({scrollingWarningDismissed:true,appearance}));
  }
 },appearance);
 return context;
}

async function openPage(context){
 const page=await context.newPage();
 page.setDefaultTimeout(8000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(candidate,{waitUntil:'domcontentloaded'});
 await showAppearance(page);
 return page;
}

async function showAppearance(page){
 if(!await page.locator('.settings-panel').isVisible())await page.locator('#settings-button').click();
 await page.locator('[data-section=appearance]').click();
}

const toggle=page=>page.getByRole('checkbox',{name:'Blur Background Behind Popups',exact:true});
const slider=page=>page.getByRole('slider',{name:'Blur Intensity',exact:true});
const setIntensity=(page,value)=>slider(page).evaluate((input,value)=>{
 input.value=String(value);
 input.dispatchEvent(new Event('input',{bubbles:true}));
},value);

try{
 await mkdir(output,{recursive:true});
 const context=await openContext();
 const page=await openPage(context);
 const preview=page.locator('.popup-blur-preview');
 assert(await toggle(page).isChecked());
 assert.equal(await slider(page).inputValue(),'4');
 for(const [attribute,value] of [['min','1'],['max','20'],['step','1']]){
  assert.equal(await slider(page).getAttribute(attribute),value);
 }
 await slider(page).press('Home');
 await slider(page).press('ArrowLeft');
 assert.equal(await slider(page).inputValue(),'1');
 await slider(page).press('End');
 assert.equal(await slider(page).inputValue(),'20');

 for(const theme of ['purple','midnight','light']){
  await page.locator(`[data-theme-choice=${theme}]`).click();
  for(const value of [1,4,20]){
   await setIntensity(page,value);
   assert.equal(await preview.locator('output').innerText(),`${value}px`);
   const geometry=await preview.evaluate(node=>{
    const style=getComputedStyle(node);
    const background=node.querySelector('.popup-blur-sample');
    const chip=node.querySelector('.popup-blur-card');
    const outer=node.getBoundingClientRect(),inner=chip.getBoundingClientRect();
    return {
     radii:[style.borderTopLeftRadius,style.borderTopRightRadius,style.borderBottomRightRadius,style.borderBottomLeftRadius],
     backgroundFilter:getComputedStyle(background).filter,chipFilter:getComputedStyle(chip).filter,
     centerError:Math.hypot(outer.x+outer.width/2-inner.x-inner.width/2,outer.y+outer.height/2-inner.y-inner.height/2),
    };
   });
   assert.equal(new Set(geometry.radii).size,1);
   assert(parseFloat(geometry.radii[0])>0);
   assert.equal(geometry.backgroundFilter,`blur(${value}px)`);
   assert.equal(geometry.chipFilter,'none');
   assert(geometry.centerError<1);
   await preview.screenshot({path:`${output}/${theme}-${value}px.png`});
  }
 }
 checks.push('Rounded preview, sharp centered label, and live adjustment at 1, 4, and 20 px in Void, Midnight, and Paper');

 const peer=await openPage(context);
 await page.bringToFront();
 await setIntensity(page,4);
 await peer.waitForFunction(()=>document.querySelector('[data-slider=blurIntensity]')?.value==='4');
 await toggle(page).uncheck();
 await peer.waitForFunction(()=>document.querySelector('[data-toggle=popupBlur]')?.checked===false);
 await toggle(page).check();
 await peer.waitForFunction(()=>document.querySelector('[data-toggle=popupBlur]')?.checked===true);
 await peer.close();
 await page.reload({waitUntil:'domcontentloaded'});
 await showAppearance(page);
 assert.equal(await slider(page).inputValue(),'4');
 checks.push('Intensity and toggle synchronize between two instances and survive reload');

 await page.locator('[data-section=about]').click();
 const changelog=page.getByRole('button',{name:'Open changelog',exact:true});
 await changelog.hover();
 const [popup]=await Promise.all([page.waitForEvent('popup'),changelog.click()]);
 const newest=await popup.locator('.changelog-release > .changelog-meta').first().textContent();
 assert.equal(await page.locator('[data-version]').textContent(),newest.match(/v\d+\.\d+\.\d+/)[0]);
 checks.push('Footer version matches the newest entry in the actual changelog window');
 await popup.close();

 for(const saved of [0,6]){
  const context=await openContext({blurIntensity:saved,popupBlur:false});
  const page=await openPage(context);
  const sample=page.locator('.popup-blur-sample');
  assert.equal(await toggle(page).isChecked(),false);
  assert.equal(await sample.evaluate(node=>getComputedStyle(node).filter),'none');
  await toggle(page).check();
  const value=Math.max(1,saved);
  assert.equal(await slider(page).inputValue(),String(value));
  assert.equal(await page.locator('.popup-blur-example output').innerText(),`${value}px`);
  await page.getByRole('button',{name:'Test Popup',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Test Popup'});
  assert(await dialog.isVisible());
  assert.equal(await page.locator('body').evaluate(body=>getComputedStyle(body,'::before').backdropFilter),`blur(${value}px)`);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  await page.reload({waitUntil:'domcontentloaded'});
  await showAppearance(page);
  assert.equal(await slider(page).inputValue(),String(value));
  await context.close();
 }
 await context.close();
 checks.push('Saved 0 px migrates to 1 px, saved 6 px stays 6 px, and the Test Popup uses each applied value');
 assert.deepEqual(errors,[]);
 console.log(checks.join('\n'));
}finally{
 await writeFile(`${output}/results.json`,JSON.stringify({browser:browser.version(),protocol:'file:',checks,errors},null,2)+'\n');
 await browser.close();
}
