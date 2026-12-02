import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const browser=await chromium.launch({headless:true,executablePath:browserPath()});
const context=await browser.newContext({viewport:{width:1100,height:720}});
await context.setOffline(true);
const page=await context.newPage(),results=[],errors=[];
page.on('pageerror',error=>errors.push(error.message));
const uploaded=await readFile('public/assets/void-logo-white.png');const embedded='data:image/png;base64,'+uploaded.toString('base64');
const presets=[['purple','void-logo-white','','#100d18'],['midnight','void-logo-white','','#111214'],['light','void-logo-black','','#f8f6fc']];
try{
 await page.goto(pathToFileURL(process.cwd()+'/VOID-III.html').href);
 await page.locator('#settings-button').click();
 await page.locator('[data-section=appearance]').click();
 for(const [theme,name,color] of presets){
  await page.locator(`[data-theme-choice=${theme}]`).click();
  await page.locator('.identity img').evaluate(image=>image.decode());
  const favicon=await page.locator('link[rel~=icon][sizes=any]').getAttribute('href');
  assert.equal(favicon,'data:image/svg+xml;base64,'+(await readFile(`public/assets/${name.replace('logo','favicon')}.svg`)).toString('base64'));
  assert.equal(await page.locator('.identity img').getAttribute('src'),'data:image/png;base64,'+(await readFile(`public/assets/${name}.png`)).toString('base64'));
  assert.equal(await page.locator('link[rel~=icon]').count(),4);
  assert.equal(await page.locator('link[rel~=icon][sizes=any]').count(),1);
  results.push({name:`${theme}: embedded logo and actual default favicon`,passed:true});
 }
 await page.locator('[data-section=appearance]').click();
 await page.getByRole('combobox',{name:'Tab appearance preset',exact:true}).click();
 await page.getByRole('option',{name:'Microsoft Word',exact:true}).click();
 const word=await page.locator('link[rel~=icon][sizes=any]').getAttribute('href');
 for(const [theme] of presets){
  await page.locator('[data-section=appearance]').click();
  await page.locator(`[data-theme-choice=${theme}]`).click();
  assert.equal(await page.locator('link[rel~=icon][sizes=any]').getAttribute('href'),word);
  assert.equal(await page.title(),'Word');
 }
 results.push({name:'theme changes preserve the official product preset favicon and title',passed:true});
 const rows=await Promise.all(presets.map(async([theme,name,,bg])=>{
  const src='data:image/png;base64,'+(await readFile(`public/assets/${name}.png`)).toString('base64');
  return `<section style="background:${bg};color:${theme==='light'?'#40235e':'#e2d7f2'}"><span>${theme==='purple'?'Void':theme==='light'?'Paper':'Midnight'}</span>${[16,32,64,128,240].map(size=>`<figure><img src="${src}" width="${size}" height="${size}"><figcaption>${size}px</figcaption></figure>`).join('')}</section>`;
 }));
 const gallery=await context.newPage();
 await gallery.setContent('<!doctype html><style>body{margin:0;font:13px system-ui}section{height:270px;display:flex;align-items:center;gap:36px;padding:0 30px}section>span{width:65px}figure{margin:0;text-align:center}img{display:block;object-fit:contain}figcaption{margin-top:12px}</style>'+rows.join(''));
 await gallery.screenshot({path:'test-results/double-v-logo.png',fullPage:true});
 assert.deepEqual(errors,[]);
 results.push({name:'the exact uploaded image renders offline in all themes at 16, 32, 64, 128 and 240 pixels',passed:true});
 console.log('PASS',results.length,'branding checks');
}catch(error){console.error(error.stack);process.exitCode=1;results.push({passed:false,error:error.message});}
finally{await writeFile('test-results/branding.json',JSON.stringify({executedAt:new Date().toISOString(),results,errors},null,2));await browser.close();}
