import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { browserPath } from './browser-path.mjs';
import { standaloneFixture, fixtureOrigin, website, openWebsite } from './standalone-ui-fixture.mjs';

const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const context=await browser.newContext({viewport:{width:1080,height:820},reducedMotion:'reduce'});
const report={browser:browser.version(),checks:[]};
let page;
try {
 await standaloneFixture(context);
 await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:fixtureOrigin});
 page=await context.newPage();const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.setDefaultTimeout(7000);
 await page.goto(fixtureOrigin);
 await page.locator('#scrolling-warning [type=checkbox],dialog [type=checkbox]').first().check();
 await page.getByRole('button',{name:'I understand',exact:true}).click();
 const browserMenu=page.getByRole('menu',{name:'Browser menu',exact:true});
 const websiteMenu=page.getByRole('menu',{name:'Website menu',exact:true});
 const close=async menu=>{await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});};
 const visible=async menu=>{await menu.waitFor();assert.equal(await page.locator('.context-menu[role=menu]').count(),1);assert.equal(await menu.getAttribute('data-void-popup'),null);};
 const general=async target=>{
  await target.locator('#settings-button').click();
  const field=target.getByRole('combobox',{name:'Context Menu Behavior',exact:true});await field.waitFor();return field;
 };
 const mode=async (target,name)=>{const field=await general(target);await field.click();await target.getByRole('option',{name,exact:true}).click();};
 const activeSite=async()=>{await page.getByRole('tab',{name:'Fixture main',exact:true}).click();await website(page).locator('#background').waitFor();};
 async function probe(target, expectedCanceled, expectedMenu=false) {
  await target.evaluate(node=>{
   node.removeAttribute('data-wheel-default');
   node.addEventListener('contextmenu',event=>setTimeout(()=>node.dataset.wheelDefault=String(event.defaultPrevented),20),{once:true});
  });
  await target.click({button:'right'});
  await target.locator('xpath=self::*[@data-wheel-default]').waitFor();
  assert.equal(await target.getAttribute('data-wheel-default'),String(expectedCanceled));
  if(expectedMenu)await visible(websiteMenu);else assert.equal(await websiteMenu.count(),0);
 }

 await page.locator('#internal-page').click({button:'right',position:{x:20,y:25}});
 await visible(browserMenu);await close(browserMenu);
 await page.getByRole('tab').first().click({button:'right'});
 await visible(browserMenu);assert(await browserMenu.getByText('Mute Tab',{exact:true}).count());await close(browserMenu);
 await page.locator('#metrics-button').click({button:'right'});await visible(browserMenu);await close(browserMenu);
 const field=await general(page);
 assert.match(await field.innerText(),/VOID III Interface/);
 await page.getByRole('button',{name:'Star Context Menu Behavior',exact:true}).click({force:true});
 await page.getByRole('combobox',{name:'Quick Access Context Menu Behavior',exact:true}).waitFor();
 await openWebsite(page);
 await probe(website(page).locator('#background'),false);
 report.checks.push('Interface default preserves shell menus and website defaults; favorite reaches Quick Access');

 await mode(page,'Everywhere');await activeSite();
 await page.waitForFunction(()=>[...fixtureProxy.renderer.contexts.values()].some(c=>c.page.id===fixtureProxy.activeId&&c.menuEnabled));
 await probe(website(page).locator('#background'),true,true);
 assert(await websiteMenu.getByRole('menuitem',{name:'Reload',exact:true}).count());
 await website(page).locator('#background').click();await websiteMenu.waitFor({state:'hidden'});
 await probe(website(page).locator('#target'),true,true);
 await websiteMenu.getByRole('menuitem',{name:'Copy link address',exact:true}).click();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://fixture.example/destination');
 await probe(website(page).locator('#image'),true,true);
 await websiteMenu.getByRole('menuitem',{name:'Copy image address',exact:true}).click();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://fixture.example/pixel.svg');
 await website(page).locator('#selection').evaluate(node=>{const range=document.createRange();range.selectNodeContents(node);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);});
 await probe(website(page).locator('#selection'),true,true);
 assert(await websiteMenu.getByRole('menuitem',{name:'Search selected text',exact:true}).count());
 await websiteMenu.getByRole('menuitem',{name:'Copy',exact:true}).click();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'Selected fixture words');
 await website(page).locator('#selection').evaluate(()=>getSelection().removeAllRanges());
 await probe(website(page).locator('#editing'),false);
 const token=await page.evaluate(()=>fixtureProxy.pages.get(fixtureProxy.activeId).context.token);
 await website(page).locator('body').evaluate((_,token)=>top.postMessage({type:'context-menu',voidPage:token,contextProof:'a'.repeat(32),x:.4,y:.4,link:'https://fixture.example/forged'},'*'),token);
 await page.waitForTimeout(80);
 assert.equal(await websiteMenu.count(),0);
 await probe(website(page).locator('#site-menu'),true);
 assert.equal(await website(page).locator('#site-menu').getAttribute('data-open'),'true');
 await probe(website(page).locator('#stopped'),false);
 const unsupported=website(page).locator('#unsupported');
 await unsupported.click({button:'right'});
 assert.equal(await websiteMenu.count(),0);
 report.checks.push('Website page, link, image, selected text, outside click; native editing, uninstrumented frames, custom site menu and stopped propagation');

 const nested=website(page).locator('#nested');
 await nested.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>[...fixtureProxy.renderer.contexts.values()].some(c=>c.parent&&c.menuEnabled));
 const rect=await nested.boundingBox();
 // The opaque data document scrolls 100 px on load. Drive the actual
 // browser hit target even on Playwright versions that omit nested opaque frames.
 const point={x:rect.x+(4+36)*.85,y:rect.y+(4+42)*.85};
 await page.mouse.click(point.x,point.y,{button:'right'});
 await visible(websiteMenu);
 const pos=await websiteMenu.evaluate(node=>({x:parseFloat(node.style.left),y:parseFloat(node.style.top),width:node.offsetWidth,height:node.offsetHeight}));
 assert(Math.abs(pos.x-Math.min(point.x,1080-pos.width-8))<5,JSON.stringify({pos,point}));
 assert(Math.abs(pos.y-Math.min(point.y,820-pos.height-8))<5,JSON.stringify({pos,point}));
 await websiteMenu.getByRole('menuitem',{name:'Open link in new tab',exact:true}).click();
 await website(page).locator('#destination').waitFor();
 assert.match(await page.locator('#address').inputValue(),/nested-destination/);
 await page.locator('.tab-row.active [data-close-tab]').click();
 await page.waitForFunction(()=>![...fixtureProxy.pages.values()].some(p=>p.url?.includes('nested-destination')));
 await activeSite();
 const edgeTarget=website(page).locator('#background');
 await edgeTarget.evaluate(node=>{getSelection().removeAllRanges();node.style.cssText='position:fixed;right:4px;bottom:4px;width:120px;margin:0;z-index:1000';});
 await probe(edgeTarget,true,true);
 const edge=await websiteMenu.boundingBox();
 assert(edge.x>=0&&edge.y>=0&&edge.x+edge.width<=1080&&edge.y+edge.height<=820);
 await close(websiteMenu);
 await edgeTarget.evaluate(node=>node.removeAttribute('style'));
 report.checks.push('Scaled and scrolled nested frame coordinates, clamped viewport edge, correct link action and tab cleanup');

 const peer=await context.newPage();await peer.goto(fixtureOrigin);
 assert.match(await (await general(peer)).innerText(),/Everywhere/);
 await mode(peer,'Disabled');
 await page.waitForFunction(()=>fixtureProxy.preferences.contextMenuBehavior==='disabled');
 await page.locator('#metrics-button').click({button:'right'});assert.equal(await browserMenu.count(),0);
 await activeSite();await probe(website(page).locator('#background'),false);
 await page.reload();assert.match(await (await general(page)).innerText(),/Disabled/);
 assert.deepEqual(errors,[]);
 report.checks.push('Disabled applies immediately to loaded frames and shell, synchronizes across instances, and persists after reload');
 const output=process.env.VOID_BROWSER_OUTPUT||'test-results/context-menu';await mkdir(output,{recursive:true});
 await writeFile(`${output}/${process.env.VOID_BROWSER_REPORT||'chromium'}.json`,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
} catch(error) {
 if(page)console.error(await page.evaluate(()=>({requests:globalThis.fixtureRequests,contexts:[...fixtureProxy.renderer.contexts.values()].map(c=>({url:c.url,ready:c.menuReady,diagnostics:c.page.scriptDiagnostics})),body:document.querySelector('#engine').contentDocument.body.children.length})).catch(()=>null),await website(page).locator('iframe').evaluateAll(nodes=>nodes.map(node=>[node.id,(node.getAttribute('src')||'').slice(0,80),node.sandbox.value])).catch(()=>null),page.frames().map(frame=>frame.url().slice(0,90)));
 throw error;
} finally {await browser.close();}
