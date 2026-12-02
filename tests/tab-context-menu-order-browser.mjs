import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const path=pathToFileURL(process.argv[2]||'latest.html').href;
const output='test-results/tab-context-menu-order/'+(process.env.VOID_BROWSER_REPORT||'chromium');
const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const checks=[];

try{
 await mkdir(output,{recursive:true});
 const context=await browser.newContext({viewport:{width:1200,height:820},reducedMotion:'reduce'});
 await context.routeWebSocket('**/*',socket=>socket.close());
 await context.addInitScript(()=>{
  if(!localStorage.getItem('void-iii:settings'))localStorage.setItem('void-iii:settings',JSON.stringify({scrollingWarningDismissed:true}));
 });
 const open=async()=>{
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(path,{waitUntil:'domcontentloaded'});
  return page;
 };
 const openEditor=async page=>{
  await page.locator('#settings-button').click();
  await page.locator('[data-section=general]').click();
  await page.getByRole('button',{name:'Customize',exact:true}).click();
  const editor=page.getByRole('dialog',{name:'Customize Context Menu',exact:true});
  await editor.getByRole('combobox',{name:'Menu context'}).click();
  await page.getByRole('option',{name:'Tabs',exact:true}).click();
  return editor;
 };
 const menuItems=menu=>menu.locator('[role=menuitem] > span').allTextContents();
 const preview=editor=>editor.locator('.context-editor-preview [data-reorder-source]').evaluateAll(rows=>rows.map(row=>row.dataset.reorderSource));
 const readLayout=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')).contextMenuLayout);
 const page=await open();
 await page.locator('#settings-button').click();
 const menu=page.getByRole('menu',{name:'Browser menu',exact:true});
 for(const name of ['Home','Settings']){
  await page.getByRole('tab',{name,exact:true}).click({button:'right'});
  await menu.waitFor();
  const items=await menuItems(menu);
  assert.equal(items[0],'New tab');
  assert(!items.includes('Duplicate Tab'));
  await page.keyboard.press('Escape');
 }
 await page.locator('#new-tab').click();
 const address=page.locator('#address');
 await address.fill('https://order.example/');
 await address.press('Enter');
 const sites=page.getByRole('tab',{name:'order.example',exact:true});
 await sites.first().click({button:'right'});
 await menu.waitFor();
 assert.deepEqual((await menuItems(menu)).slice(0,2),['New tab','Duplicate Tab']);
 assert.deepEqual(await menu.locator(':scope > *').evaluateAll(rows=>rows.slice(0,3).map(row=>row.getAttribute('role'))),['menuitem','menuitem','menuitem']);
 await menu.getByRole('menuitem',{name:'Duplicate Tab',exact:true}).click();
 assert.equal(await sites.count(),2);
 await sites.last().click();
 await page.keyboard.press('Alt+d');
 assert.equal(await sites.count(),3);
 checks.push('Fresh website menu starts with New Tab then Duplicate Tab; internal menus omit Duplicate Tab; click and Option/Alt+D both duplicate the website tab');

 let editor=await openEditor(page);
 const defaults=await preview(editor);
 assert.deepEqual(defaults.slice(0,2),['newTab','duplicate']);
 const peer=await open();
 const peerEditor=await openEditor(peer);
 await page.bringToFront();
 const source=editor.getByRole('button',{name:'Move Duplicate Tab',exact:true});
 const destination=editor.getByRole('button',{name:'Move New tab',exact:true});
 const box=await destination.boundingBox();
 await source.dragTo(destination,{targetPosition:{x:box.width/2,y:3}});
 assert.deepEqual((await preview(editor)).slice(0,2),['duplicate','newTab']);
 await peer.waitForFunction(()=>document.querySelector('.context-editor-preview [data-reorder-source]')?.dataset.reorderSource==='duplicate');
 const custom=(await readLayout(page)).tabs.sequence;
 await page.reload({waitUntil:'domcontentloaded'});
 editor=await openEditor(page);
 assert.deepEqual((await readLayout(page)).tabs.sequence,custom);
 assert.deepEqual((await preview(editor)).slice(0,2),['duplicate','newTab']);
 await editor.getByRole('button',{name:'Reset to Default',exact:true}).click();
 assert.deepEqual(await preview(editor),defaults);
 assert.equal((await readLayout(page)).tabs,undefined);
 await peer.waitForFunction(()=>document.querySelector('.context-editor-preview [data-reorder-source]')?.dataset.reorderSource==='newTab');
 assert.deepEqual(await preview(peerEditor),defaults);
 checks.push('Drag-and-drop custom ordering persists through reload and syncs, and Reset to Default restores the exact new order in both instances');
 console.log(checks.join('\n'));
}finally{
 await writeFile(`${output}/results.json`,JSON.stringify({browser:browser.version(),protocol:'file:',checks},null,2)+'\n');
 await browser.close();
}
