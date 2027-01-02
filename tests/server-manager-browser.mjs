import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {fixture} from './stage1a-fixture.mjs';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:browserPath(),chromiumSandbox:true}),f=await fixture(),g=await fixture();
const p=await browser.newPage(),report={browser:browser.version(),errors:[]};
p.setDefaultTimeout(7000);
p.on('pageerror',e=>report.errors.push(e.message.slice(0,100)));
const click=s=>p.locator(s).first().click();
const server=name=>p.locator('.relay-row').filter({hasText:name}).first();
const ready=async()=>{
 await p.waitForFunction(()=>window.__VOID_APP_INITIALIZED__);
 const btn=p.getByRole('button',{name:/i understand/i});if(await btn.isVisible())await btn.click();
 await click('#settings-button');const start=Date.now();await click('[data-section=advanced]');
 await p.locator('[data-bare-status]').first().waitFor();report.openMs=Date.now()-start;
};
await p.addInitScript(({endpoint})=>{
 if(window!==top)return;
 if(!localStorage.getItem('void-iii:settings'))localStorage.setItem('void-iii:settings',JSON.stringify({transport:{mode:'bare',endpoint}}));
 const dispatch=EventTarget.prototype.dispatchEvent;
 EventTarget.prototype.dispatchEvent=function(e){if(this.transport&&e.detail?.type==='requests')window.inspected=this;return dispatch.call(this,e);};
},{endpoint:f.endpoint});
const choose=async(label,option)=>{await p.getByRole('combobox',{name:label,exact:true}).click();await p.getByRole('option',{name:option}).click();};
const drop=text=>p.locator('[data-drop]').evaluate((node,text)=>{
 const dataTransfer=new DataTransfer();dataTransfer.items.add(new File([text],'test.txt'));node.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true,cancelable:true}));
},text);
const confirm=async()=>{await click('dialog[open] [value=confirm]');await p.locator('dialog[open]').waitFor({state:'hidden'});};
try{
 await p.goto(pathToFileURL(process.argv[2]).href);await ready();
 if(process.argv[4]){report.baseline=true;}else{
 await p.locator('[data-picker]').setInputFiles({name:'test.csv',mimeType:'text/csv',buffer:Buffer.from('Name,URL\nExample,wss://import.example/')});
 await click('dialog[open] [value=cancel]');await p.locator('dialog[open]').waitFor({state:'hidden'});
 assert.equal(await server('import.example').count(),0);report.cancel=true;
 await drop('wss://import.example/\n'+g.endpoint+'\n'+f.endpoint+'\ninvalid');
 await p.getByText(/2 valid .*1 duplicates .*1 invalid/).waitFor();await confirm();
 await server('import.example').waitFor();
 await choose('Server view','Bare v3');await server(g.endpoint).locator('.switch').click();
 await p.waitForFunction(()=>inspected.transport.members.length===2&&inspected.transport.members.every(m=>m.state==='CONNECTED'));
 await click('[data-relay-test-all]');await p.waitForFunction(()=>inspected.bareTests?.size===2&&!inspected.testing);
 assert(await p.evaluate(()=>[...inspected.bareTests.values()].every(t=>t.ok)));
 await server(g.endpoint).locator('[data-relay-action=edit]').click();await p.locator('#server-name').fill('Local v3');await confirm();
 await server('Local v3').waitFor();
 await server('Local v3').locator('[data-relay-action=switch]').click();
 await p.waitForFunction(url=>inspected.transport.members.length===1&&inspected.transport.root===url,g.endpoint);
 await choose('Connection mode','Automatic');await p.waitForFunction(()=>inspected.transport.members.length===2);
 report.manage=true;
 const download=p.waitForEvent('download');await click('[data-export]');assert.equal((await download).suggestedFilename(),'void-servers.json');
 await p.reload();await ready();await server('Local v3').waitFor();
 await click('[data-clear]');await confirm();await server('Local v3').waitFor({state:'detached'});
 await server(f.endpoint).waitFor();assert.equal(await server('import.example').count(),0);report.persistence=true;
 await p.locator('#relay-endpoint').fill('wss://manual.example/');await click('#relay-add-form button[type=submit]');
 await server('manual.example').locator('[data-relay-action=remove]').click();await confirm();await server('manual.example').waitFor({state:'detached'});
 const start=Date.now();await drop(Array.from({length:199},(_,i)=>'wss://r'+i+'.example').join('\n'));await p.getByText(/199 valid/).waitFor();report.previewMs=Date.now()-start;
 await confirm();await p.locator('[data-pages]').waitFor();await click('[data-next]');assert.equal(await p.locator('.relay-row').count(),10);
 await click('[data-clear]');await confirm();await p.locator('[data-pages]').waitFor({state:'hidden'});report.paging=true;
 await p.locator('#relay-endpoint').fill(f.endpoint.replace('/bare/','/slow/'));await click('#relay-add-form button[type=submit]');
 await server('/slow/').locator('[data-relay-action=test]').click();
 await click('[data-relay-cancel]');await p.waitForFunction(()=>!inspected.testing);
 await server('/slow/').locator('[data-relay-action=test]').click();
 await choose('Connection mode','Manual');await p.waitForFunction(()=>!inspected.testing&&inspected.transport.config.mode==='manual');
 report.abort=true;
 await click('[data-relay-restore]');await confirm();await p.waitForFunction(()=>inspected.mode==='wisp');report.defaults=true;
 assert.deepEqual(report.errors,[]);
 }
}finally{
 await p.screenshot({path:process.argv[3]+'.png'});await writeFile(process.argv[3],JSON.stringify(report,null,2));await browser.close();f.close();g.close();
}
