import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
const browser=await chromium.launch({headless:true,executablePath:browserPath()});
const context=await browser.newContext({offline:true,viewport:{width:1440,height:1000},reducedMotion:'reduce'}),page=await context.newPage(),results=[],errors=[];
page.setDefaultTimeout(12000);page.on('pageerror',error=>errors.push(error.message));
const file=pathToFileURL(process.cwd()+'/VOID-III.html').href;
const prefs=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')));
const section=async name=>{if(!await page.locator('.settings-nav').isVisible())await page.locator('#settings-button').click();await page.locator(`[data-section=${name}]`).click();};
const quick=id=>page.locator(`[data-quick-row="${id}"]`);
const choose=async(root,label,value)=>{await root.getByRole('combobox',{name:label,exact:true}).click();await page.getByRole('option',{name:value,exact:true}).click();};
const step=async(name,fn)=>{await fn();results.push({name,passed:true});console.log('PASS',name);};
await mkdir('test-results',{recursive:true});
try{
 await page.goto(file);await page.locator('#start-input').waitFor();
 const favorites=['general.startup','appearance.tabPreset','appearance.tabIconUpload','privacy.panic','appearance.font','appearance.addressFont','appearance.fontSize','appearance.accent','appearance.showBookmarks','browsing.searchEngine','browsing.engine.brave','shortcut.newTab','privacy.profile'];
 await page.evaluate(ids=>{const value=JSON.parse(localStorage.getItem('void-iii:settings'));value.starredSettings=ids;value.appearance.font='inter';delete value.appearance.addressFont;value.tabAppearance={preset:'default',title:String.fromCharCode(110,102,109,115),icon:'default',upload:null};localStorage.setItem('void-iii:settings',JSON.stringify(value));},favorites);
 await page.reload();await section('general');
 await step('VOID III v1.3.4 preserves legacy fonts, favorites and the existing storage namespace',async()=>{
  const saved=await prefs();assert.deepEqual(saved.starredSettings,favorites);assert.equal(saved.appearance.font,'inter');assert.equal(saved.appearance.addressFont,'jetbrains');assert.equal(await page.title(),'VOID III');assert.equal(await page.locator('.identity>span').innerText(),'VOID III');const noteName=String.fromCharCode(110,102,109,115);assert.equal(await page.locator(`meta[name="${noteName}"]`).count(),1);assert.equal(await page.locator('body').innerText().then(text=>text.includes(noteName)),false);assert.equal(await page.locator('[data-version]').textContent(),'v1.3.4');assert.equal(await page.locator('meta[name=application-version]').getAttribute('content'),'1.3.4');
  assert.equal(await page.locator('#quick-access [data-quick-open]').count(),0);assert.equal(await page.getByRole('button',{name:'Open setting',exact:true}).count(),0);
 });
 await step('Quick Access renders complete shared Tab Cloaking controls with unique IDs',async()=>{
  const row=quick('appearance.tabPreset');await choose(row,'Tab appearance preset','Microsoft Word');assert.equal(await page.title(),'Word');assert.equal(await row.locator('.host-tab-preview span').textContent(),'Word');
  await row.locator('[id$=host-tab-title]').fill('Quick workspace');assert.equal(await page.title(),'Quick workspace');
  await section('appearance');assert.equal(await page.locator('#host-tab-title').inputValue(),'Quick workspace');
  await choose(page,'Tab appearance preset','Google Docs');await section('general');assert.equal(await row.locator('[id$=host-tab-title]').inputValue(),'Google Docs');
  const duplicates=await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(node=>node.id);return ids.filter((id,index)=>ids.indexOf(id)!==index);});assert.deepEqual(duplicates,[]);
 });
 await step('custom icon upload and restore work inside Quick Access through the original image validator',async()=>{
  const row=quick('appearance.tabIconUpload'),png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQYQAAAAASUVORK5CYII=','base64');
  await row.locator('[id$=tab-icon-file]').setInputFiles({name:'custom.png',mimeType:'image/png',buffer:png});await page.waitForFunction(()=>JSON.parse(localStorage.getItem('void-iii:settings')).tabAppearance.icon==='upload');assert((await prefs()).tabAppearance.upload.startsWith('data:image/png;base64,'));assert.equal(await row.locator('.host-tab-preview img').getAttribute('src'),(await prefs()).tabAppearance.upload);
  await row.locator('[id$=reset-tab-appearance]').click();assert.equal(await page.title(),'VOID III');assert.equal(await page.locator('.identity>span').innerText(),'VOID III');const noteName=String.fromCharCode(110,102,109,115);assert.equal(await page.locator(`meta[name="${noteName}"]`).count(),1);assert.equal(await page.locator('body').innerText().then(text=>text.includes(noteName)),false);assert.equal((await prefs()).tabAppearance.icon,'default');
 });
 await step('General Font and Address Bar Font apply independently in original and Quick Access controls',async()=>{
  await choose(quick('appearance.font'),'Quick Access General Font','Manrope');
  await choose(quick('appearance.addressFont'),'Quick Access Address Bar Font','JetBrains Mono');
  let styles=await page.evaluate(()=>({ui:getComputedStyle(document.body).fontFamily,address:getComputedStyle(document.querySelector('#address')).fontFamily,placeholder:getComputedStyle(document.querySelector('#address'),'::placeholder').fontFamily}));assert(styles.ui.includes('Manrope'));assert(styles.address.includes('JetBrains Mono'));assert.equal(styles.placeholder,styles.address);
  await choose(quick('appearance.addressFont'),'Quick Access Address Bar Font','Roboto');styles=await page.evaluate(()=>({ui:getComputedStyle(document.body).fontFamily,address:getComputedStyle(document.querySelector('#address')).fontFamily}));assert(styles.ui.includes('Manrope'));assert(styles.address.includes('Roboto'));
  await section('appearance');assert.equal(await page.getByRole('combobox',{name:'General Font',exact:true}).innerText(),'Manrope');assert.equal(await page.getByRole('combobox',{name:'Address Bar Font',exact:true}).innerText(),'Roboto');await page.locator('[data-reset-font=addressFont]').click();assert.equal((await prefs()).appearance.addressFont,'jetbrains');assert.equal((await prefs()).appearance.font,'manrope');await section('general');assert.equal(await quick('appearance.addressFont').locator('[data-quick-font-default]').isVisible(),true);
  await quick('appearance.font').locator('[data-quick-font-reset]').click();assert.equal((await prefs()).appearance.font,'sf');
 });
 await step('Quick Access startup controls include validated dependent URL editing',async()=>{
  const row=quick('general.startup');await choose(row,'Quick Access On startup','Startup URL');const form=row.locator('[data-quick-startup-url]');await form.locator('input').fill('javascript:alert(1)');await form.locator('button').click();assert.match(await row.locator(':scope>.field-error').innerText(),/HTTP/);
  await form.locator('input').fill('https://example.org/start?q=a#section');await form.locator('button').click();assert.equal((await prefs()).homeUrl,'https://example.org/start?q=a#section');assert.equal(await page.locator('#home-url').inputValue(),'https://example.org/start?q=a#section');await choose(row,'Quick Access On startup','Home');assert.equal(await form.isVisible(),false);
 });
 await step('shared Panic Key configuration, recorder, enable toggle and test work from Quick Access',async()=>{
  const row=quick('privacy.panic');await choose(row,'Panic action','Return Home');await row.locator('[id$=privacy-panic-key]').click();await page.keyboard.press('F8');await page.locator('.shortcut-recorder').waitFor({state:'detached'});await row.locator('[id$=panic-enabled]').check();assert.equal((await prefs()).shortcuts.panic,'F8');assert.equal((await prefs()).panic.enabled,true);await row.locator('[id$=test-panic]').click();await page.locator('#start-input').waitFor();await section('privacy');assert.equal(await page.locator('#panic-enabled').isChecked(),true);assert.equal(await page.getByRole('combobox',{name:'Panic action',exact:true}).innerText(),'Return Home');await section('general');
 });
 await step('search engine editing, Google warning, switches, sliders and recorders use live shared state',async()=>{
  await quick('browsing.engine.brave').locator('[data-quick-edit-engine]').click();await page.locator('#custom-search-name').fill('Brave Personal');await page.locator('.custom-search-dialog [type=submit]').click();await page.locator('.custom-search-dialog').waitFor({state:'detached'});assert.equal((await prefs()).searchEngineOverrides.brave.label,'Brave Personal');
  await choose(quick('browsing.searchEngine'),'Quick Access Search Engine','Google');await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal((await prefs()).searchEngine,'bing');
  await quick('appearance.showBookmarks').locator('input').uncheck();assert.equal((await prefs()).showBookmarks,false);
  await quick('appearance.fontSize').locator('input[type=range]').evaluate(input=>{input.value=15;input.dispatchEvent(new Event('input',{bubbles:true}));});assert.equal((await prefs()).appearance.fontSize,15);await quick('appearance.fontSize').locator('[data-quick-reset]').click();
  await quick('shortcut.newTab').locator('[data-quick-key]').click();await page.keyboard.press('Alt+N');await page.locator('.shortcut-recorder').waitFor({state:'detached'});assert.equal((await prefs()).shortcuts.newTab,'Alt+KeyN');await quick('shortcut.newTab').locator('[data-quick-reset-key]').click();assert.equal((await prefs()).shortcuts.newTab,null);
 });
 await step('profile export remains a direct action and includes both font preferences and favorites',async()=>{
  const waiting=page.waitForEvent('download');await quick('privacy.profile').locator('[data-quick-profile=export-profile]').click();const download=await waiting,profile=JSON.parse(await readFile(await download.path(),'utf8'));assert.equal(profile.application,'VOID III');assert.equal(profile.settings.appearance.addressFont,'jetbrains');assert.deepEqual(profile.settings.starredSettings,(await prefs()).starredSettings);
 });
 await step('Quick Access has one separator per entry, row padding and clean search focus styling',async()=>{
  const borders=await page.locator('#quick-access').evaluate(section=>({section:getComputedStyle(section).borderBottomWidth,last:getComputedStyle(section.querySelector('.quick-access-row:last-child')).borderBottomWidth}));assert.equal(borders.section,'0px');assert.equal(borders.last,'0px');
  for(const category of ['general','appearance','browsing','shortcuts','privacy','advanced','about']){
   await section(category);
   const rows=await page.locator('#settings-panel :is(.setting-row,.data-action,.slider-row,.shortcut-row,.quick-access-row)').evaluateAll(nodes=>nodes.filter(node=>node.checkVisibility()).map(node=>({nested:!!node.closest('.quick-access-control .privacy-tools'),left:parseFloat(getComputedStyle(node).paddingLeft),right:parseFloat(getComputedStyle(node).paddingRight)})));
   for(const row of rows){assert.equal(row.left,row.right,category);assert(row.nested?row.left===0:row.left>=4&&row.left<=8,category);}
   const dividers=await page.locator('#settings-panel').evaluate(panel=>[...panel.children].filter(node=>node.checkVisibility()&&getComputedStyle(node).borderBottomStyle!=='none').map(node=>{const bounds=node.getBoundingClientRect();return{left:bounds.left,right:bounds.right};}));
   for(const divider of dividers){assert(Math.abs(divider.left-dividers[0].left)<1,category);assert(Math.abs(divider.right-dividers[0].right)<1,category);}
  }
  await section('about');
  const creditOffsets=await page.locator('#settings-panel .settings-group').evaluateAll(groups=>groups.map(group=>{const heading=group.querySelector('h2'),text=group.querySelector('p,.font-credits,.component-credits'),start=node=>node.getBoundingClientRect().left+parseFloat(getComputedStyle(node).paddingLeft);return Math.abs(start(heading)-start(text));}));assert(creditOffsets.every(offset=>offset<1));
  assert.equal(await page.locator('#credits-inspiration a').getAttribute('href'),'https://github.com/nautilus-os/GUST');
  await page.locator('#toggle-settings-search').click();await page.locator('#settings-search').fill('Tab title and favicon preset');await page.locator('#settings-search-results [data-search-open]').first().click();assert.equal(await page.locator('.setting-found').evaluate(node=>getComputedStyle(node).outlineStyle),'none');assert.equal(await page.locator('.setting-control-found').count(),0);assert.equal(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle),'none');
 });
 await step('address first click and keyboard focus select all; second clicks and typing keep normal editing',async()=>{
  const address=page.locator('#address');await address.evaluate(input=>input.value='https://example.org/path?q=one#two');await page.locator('.settings-title-row>h1').click();await address.click();let selection=await address.evaluate(input=>[input.selectionStart,input.selectionEnd,input.value.length]);assert.deepEqual(selection,[0,selection[2],selection[2]]);
  await address.press('ArrowLeft');await address.type('X');assert((await address.inputValue()).startsWith('Xhttps://'));await address.click({position:{x:70,y:15}});selection=await address.evaluate(input=>[input.selectionStart,input.selectionEnd]);assert.equal(selection[0],selection[1]);
  await page.locator('#search-engine .dropdown-trigger').focus();await page.keyboard.press('Tab');assert(await address.evaluate(input=>input===document.activeElement));selection=await address.evaluate(input=>[input.selectionStart,input.selectionEnd,input.value.length]);assert.deepEqual(selection,[0,selection[2],selection[2]]);await address.type('https://new.example/a?x=1#hash');assert.equal(await address.inputValue(),'https://new.example/a?x=1#hash');
  await address.press('Escape');
 });
 await step('favorites and independent fonts persist after refresh with no duplicate IDs or runtime errors',async()=>{
  const before=await prefs();await page.reload();await section('general');const after=await prefs();assert.deepEqual(after.starredSettings,before.starredSettings);assert.equal(after.appearance.font,before.appearance.font);assert.equal(after.appearance.addressFont,before.appearance.addressFont);assert.equal(await page.locator('#quick-access [data-quick-open]').count(),0);assert.deepEqual(errors,[]);await page.screenshot({path:'test-results/void-iii-quick-access.png'});
 });
 await step('all themes and narrow viewports keep the shared groups and typography controls within the panel',async()=>{
  for(const width of [1440,390]){await page.setViewportSize({width,height:1000});for(const theme of ['purple','midnight','light']){await section('appearance');await page.locator(`[data-theme-choice=${theme}]`).click();assert.equal(await page.locator('#settings-panel').evaluate(node=>node.scrollWidth>node.clientWidth+1),false);await section('general');assert.equal(await page.locator('#settings-panel').evaluate(node=>node.scrollWidth>node.clientWidth+1),false);}}
  await section('appearance');await page.locator('[data-toggle=showBookmarks]').check();await choose(page,'Bookmarks orientation','Vertical');assert.equal(await page.locator('#settings-panel').evaluate(node=>node.scrollWidth>node.clientWidth+1),false);await section('general');assert.equal(await page.locator('#settings-panel').evaluate(node=>node.scrollWidth>node.clientWidth+1),false);await page.screenshot({path:'test-results/void-iii-quick-access-mobile.png'});
 });
}catch(error){console.error(error.stack);results.push({name:'Harness',passed:false,error:error.stack});process.exitCode=1;await page.screenshot({path:'test-results/quick-access-fonts-failure.png'});}
finally{await writeFile('test-results/quick-access-fonts.json',JSON.stringify({executedAt:new Date().toISOString(),results,errors},null,2));await browser.close();}
