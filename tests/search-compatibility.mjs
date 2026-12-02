import { chromium } from 'playwright';
import { writeFile,mkdir } from 'node:fs/promises';
import { browserPath } from './browser-path.mjs';
import { searchEngines } from '../public/search.js';
const browser=await chromium.launch({headless:true,executablePath:browserPath()});
const page=await browser.newPage();
const results=[];
try {
 await page.goto('http://localhost:3000');
 for(const engine of searchEngines) {
  await page.getByRole('combobox',{name:'Search engine',exact:true}).click();await page.getByRole('option',{name:engine.label,exact:true}).click();
  if(engine.value==='google'){await page.getByRole('button',{name:'Agree',exact:true}).click();await page.locator('dialog').waitFor({state:'detached'});}
  await page.locator('#address').fill('browser proxy');await page.locator('#address').press('Enter');
  const start=Date.now();while(Date.now()-start<15000){if((await page.locator('#status').innerText())!=='Loading')break;await page.waitForTimeout(100);}
  const frame=page.frames().find(f=>f.url().includes('/proxy/'));
  const body=(await frame?.locator('body').innerText({timeout:2000}).catch(()=>''))||'';
  const result={engine:engine.label,url:await page.locator('#address').inputValue(),status:await page.locator('#status').innerText(),title:await frame?.title().catch(()=>''),sample:body.slice(0,650)};
  results.push(result);console.log(JSON.stringify(result));await page.locator('#new-tab').click();await page.locator('.tab-row').first().locator('.tab-close').click();
 }
}finally{await mkdir('test-results',{recursive:true});await writeFile('test-results/search-compatibility.json',JSON.stringify({executedAt:new Date().toISOString(),results},null,2));await browser.close();}
