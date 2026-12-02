import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const candidate=pathToFileURL(process.argv[2]||'candidates/centered-dialog-blur/VOID-III.html').href;
const output='test-results/centered-dialog-blur/'+(process.env.VOID_BROWSER_REPORT||'chromium');
const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const report={browser:browser.version(),protocol:'file:',checks:[],errors:[]};

try{
 await mkdir(output,{recursive:true});
 const context=await browser.newContext({viewport:{width:1200,height:800}});
 await context.routeWebSocket('**/*',socket=>socket.close());
 const page=await context.newPage();
 page.setDefaultTimeout(8000);
 page.on('pageerror',error=>report.errors.push(error.message));
 const backdrop=()=>page.locator('body').evaluate(body=>{
  const style=getComputedStyle(body,'::before');
  return {opacity:Number(style.opacity),visibility:style.visibility,filter:style.backdropFilter,pointerEvents:style.pointerEvents,content:style.content};
 });
 const waitForBlur=opacity=>page.waitForFunction(opacity=>{
  const style=getComputedStyle(document.body,'::before');
  return Number(style.opacity)===opacity&&style.visibility===(opacity?'visible':'hidden');
 },opacity);
 const assertClear=async()=>{
  const style=await backdrop();
  assert.equal(style.opacity,0);
  assert.equal(style.visibility,'hidden');
 };
 const settings=async section=>{
  if(!await page.locator('.settings-panel').isVisible())await page.locator('#settings-button').click();
  await page.locator(`[data-section=${section}]`).click();
 };
 const screenshot=name=>page.screenshot({path:`${output}/${name}.png`});
 const escape=()=>page.keyboard.press('Escape');

 await page.goto(candidate,{waitUntil:'domcontentloaded'});
 const warning=page.getByRole('dialog',{name:'Elastic Scrolling Warning'});
 await warning.waitFor();
 await waitForBlur(1);
 assert.equal((await backdrop()).filter,'blur(4px)');
 await warning.getByRole('checkbox').check();
 await escape();
 await warning.waitFor({state:'detached'});
 await waitForBlur(0);
 await page.reload({waitUntil:'domcontentloaded'});
 await warning.getByRole('checkbox').check();
 await warning.getByRole('button',{name:'I understand',exact:true}).click();
 await warning.waitFor({state:'detached'});
 await waitForBlur(0);
 report.checks.push('Default blur applies to the centered warning at 4 px, with affirmative acknowledgement preserved');

 const request=page.getByRole('dialog',{name:'Request Activity'});
 await page.locator('#request-activity').click();
 await request.waitFor();
 await assertClear();
 await screenshot('request-monitor-clear');
 await escape();
 await request.waitFor({state:'hidden'});
 const quick=page.locator('.quick-settings');
 await page.locator('#quick-settings-button').click();
 await quick.waitFor();
 await assertClear();
 await quick.locator('[data-quick=theme] button').click();
 await page.getByRole('listbox',{name:'Quick theme'}).waitFor();
 await assertClear();
 await escape();
 assert(await quick.isVisible());
 await page.mouse.click(4,4);
 await quick.waitFor({state:'detached'});
 await page.locator('#search-engine button').click();
 await page.getByRole('option',{name:'Google',exact:true}).waitFor();
 await assertClear();
 await escape();
 await page.locator('#metrics-button').click({button:'right'});
 await page.locator('.context-menu').waitFor();
 await assertClear();
 await escape();
 await page.locator('.context-menu').waitFor({state:'detached'});
 report.checks.push('Request Activity, Quick Settings, nested toolbar dropdowns, search engines and context menus never turn on blur');

 await page.locator('#search-engine button').click();
 await page.getByRole('option',{name:'Google',exact:true}).click();
 const compatibility=page.getByRole('dialog',{name:'Google Search Compatibility'});
 await compatibility.waitFor();
 await waitForBlur(1);
 await compatibility.getByRole('button',{name:'Cancel',exact:true}).click();
 await compatibility.waitFor({state:'detached'});
 await waitForBlur(0);
 report.checks.push('Google compatibility dialog blurs after the unblurred engine menu closes and clears when canceled');

 await settings('general');
 const customize=page.getByRole('button',{name:'Customize',exact:true});
 await customize.click();
 const editor=page.getByRole('dialog',{name:'Customize Context Menu'});
 await waitForBlur(1);
 assert.equal(await editor.getAttribute('data-popup-kind'),'dialog');
 await editor.getByRole('combobox',{name:'Menu context'}).click();
 await page.getByRole('listbox',{name:'Menu context'}).waitFor();
 assert.equal((await backdrop()).opacity,1);
 assert.equal(await page.locator('body > dialog[open]').count(),1);
 await escape();
 assert.equal((await backdrop()).opacity,1);
 await screenshot('context-editor-blurred');
 await page.mouse.click(4,4);
 await editor.waitFor({state:'detached'});
 await waitForBlur(0);
 report.checks.push('The centered editor owns the backdrop through nested menu changes and closes on outside click');

 await settings('appearance');
 const toggle=page.getByRole('checkbox',{name:'Blur Background Behind Popups',exact:true});
 await page.getByText('Blur the background behind centered popup dialogs.',{exact:true}).waitFor();
 const intensity=page.getByRole('slider',{name:'Blur Intensity',exact:true});
 assert.equal(await intensity.getAttribute('min'),'1');
 assert.equal(await intensity.inputValue(),'4');
 await intensity.press('End');
 assert.equal(await intensity.inputValue(),'20');
 assert.equal(await page.locator('.popup-blur-sample').evaluate(node=>getComputedStyle(node).filter),'blur(20px)');
 const test=page.getByRole('button',{name:'Test Popup',exact:true});
 const dialog=page.getByRole('dialog',{name:'Test Popup',exact:true});
 await test.scrollIntoViewIfNeeded();
 const motion=await test.evaluate(async trigger=>{
  const frame=()=>new Promise(requestAnimationFrame);
  const take=async dialog=>{
   const samples=[];
   for(let i=0;i<12&&dialog.open;i++){
    await frame();
    samples.push([Number(getComputedStyle(dialog).opacity),Number(getComputedStyle(document.body,'::before').opacity)]);
   }
   return samples;
  };
  trigger.click();
  const dialog=document.querySelector('dialog:modal');
  const opening=await take(dialog);
  await Promise.all(dialog.getAnimations().map(animation=>animation.finished.catch(()=>{})));
  dialog.querySelector('[value=confirm]').click();
  return {opening,closing:await take(dialog)};
 });
 for(const samples of [motion.opening,motion.closing]){
  assert(samples.some(([dialog,blur])=>blur>.08&&blur<.94&&Math.abs(dialog-blur)<.22),JSON.stringify(samples));
 }
 report.motion=motion;
 await dialog.waitFor({state:'detached'});
 await waitForBlur(0);
 await test.click();
 await waitForBlur(1);
 assert.equal((await backdrop()).filter,'blur(20px)');
 assert.equal((await backdrop()).pointerEvents,'none');
 assert.equal(await dialog.evaluate(node=>getComputedStyle(node).filter),'none');
 await screenshot('test-popup-20px');
 await escape();
 await dialog.waitFor({state:'detached'});
 for(let cycle=0;cycle<3;cycle++){
  await test.evaluate(button=>{button.click();document.querySelector('dialog:modal').close();});
  await dialog.waitFor({state:'detached'});
  await waitForBlur(0);
 }
 report.checks.push('The sharp Test Popup uses 20 px and fades with the backdrop in both directions, including rapid dismissal');

 await toggle.uncheck();
 await test.click();
 assert(await dialog.isVisible());
 const disabledBackdrop=await backdrop();
 assert.equal(disabledBackdrop.content,'none');
 assert.equal(disabledBackdrop.filter,'none');
 await escape();
 await dialog.waitFor({state:'detached'});
 await toggle.check();
 await page.emulateMedia({reducedMotion:'reduce'});
 await test.click();
 assert.equal((await backdrop()).opacity,1);
 await escape();
 await assertClear();
 await page.emulateMedia({reducedMotion:'no-preference'});
 const animationSpeed=page.locator('[data-slider=animationSpeed]');
 await animationSpeed.press('Home');
 assert.equal(await animationSpeed.inputValue(),'0','Home must move the focused slider to zero');
 await test.click();
 assert.equal((await backdrop()).opacity,1);
 await escape();
 await assertClear();
 report.checks.push('Disabled blur, Reduce Motion, and animation speed zero take effect immediately');
 assert.deepEqual(report.errors,[]);
 console.log(report.checks.join('\n'));
}finally{
 await writeFile(`${output}/results.json`,JSON.stringify(report,null,2)+'\n');
 await browser.close();
}
