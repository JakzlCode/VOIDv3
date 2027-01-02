import {fixture} from './stage1a-fixture.mjs';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const b=await chromium.launch({executablePath:browserPath(),chromiumSandbox:true});
const f=await fixture(),out={browser:b.version(),errors:[]},p=await b.newPage();
p.setDefaultTimeout(7000);
let sockets=0;p.on('websocket',()=>sockets++);p.on('pageerror',e=>out.errors.push(e.name+': '+e.message.slice(0,100)));
const advanced=async()=>{await p.locator('#settings-button').click();await p.locator('[data-section=advanced]').click();};
const choose=async name=>{await p.getByRole('combobox',{name:'Transport Mode'}).click();await p.getByRole('option',{name}).click();};
const url=pathToFileURL(process.argv[2]).href;
const ready=()=>p.waitForFunction(()=>window.__VOID_APP_INITIALIZED__);
const status=p.locator('[data-bare-status]');
const save=async endpoint=>{await p.locator('#bare-root').fill(endpoint);await p.locator('#bare-form button').click();};
try{
 await p.goto(url);await ready();await p.getByRole('button',{name:/i understand/i}).click();
 await advanced();await choose(/^Bare v3 Only/);await status.filter({hasText:'authorized'}).waitFor();out.noEndpoint=true;
 await save(f.endpoint.replace('/bare/','/bad/'));await status.filter({hasText:'Invalid'}).waitFor();out.rejectedV2=true;
 await save(f.endpoint.replace('/bare/','/slow/'));await choose('Wisp Only');await choose(/^Bare v3 Only/);await save(f.endpoint);
 await status.filter({hasText:'advertised'}).waitFor();out.switchedDuringProbe=true;
 const count=sockets;await p.reload();await ready();
 const warning=p.getByRole('button',{name:/i understand/i});if(await warning.isVisible())await warning.click();
 await advanced();await status.filter({hasText:'advertised'}).waitFor();out.persisted=true;
 for(let i=1;i<=2;i++){
  await p.locator('#new-tab').click();await p.locator('#address').fill('https://site.example/redirect');await p.locator('#address').press('Enter');
  await p.waitForFunction(n=>document.querySelectorAll('#engine').length===1&&document.querySelector('#engine').contentDocument.querySelectorAll('iframe').length>=n,i);
  for(let j=0;j<50&&f.calls.filter(x=>x.path==='/api').length<i;j++)await p.waitForTimeout(100);
  await p.waitForTimeout(250);
  out.dynamic=p.frames().filter(x=>x.parentFrame()).length;
  const bodies=await Promise.all(p.frames().filter(x=>x.parentFrame()).map(x=>x.locator('body').innerText({timeout:500}).catch(()=>'')));
  out.rendered=bodies.filter(x=>x.includes('Dynamic success')).length;assert.equal(out.rendered,i);
 }
 assert(f.calls.some(x=>x.path==='/api'&&x.headers.cookie?.includes('a=1')));out.cookies=true;
 assert.equal(sockets,count);out.noWisp=true;
 await advanced();await choose('Wisp Only');await p.getByText('Connected',{exact:true}).first().waitFor({timeout:55000});out.wispReconnected=true;
 assert.equal(out.errors.length,0);
}finally{out.requests=f.calls.map(x=>x.path).slice(0,20);console.log(out);await writeFile(process.argv[3],JSON.stringify(out,null,2));await b.close();f.close();}
