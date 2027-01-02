import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {readBuildVersion} from '../scripts/build-version.mjs';
import {validateSourceBuildVersion} from '../scripts/source-build-version.mjs';
import {browserPath} from './browser-path.mjs';

const args=process.argv.slice(2),candidateOnly=args[0]==='--candidate-only';
if(candidateOnly)args.shift();
const [current='latest.html',...archives]=args;
const older=candidateOnly?[]:archives.length?archives:['candidates/stage7-ui-refinements/VOID-III.html','candidates/stage7-settings-ui-reliability/VOID-III.html'];
const build=await readBuildVersion(resolve(import.meta.dirname,'..'));
const version=build.split('-')[0];
const output=process.env.VOID_VERSION_REPORT||`test-results/v${version}/version-browser.json`;
const browser=await chromium.launch({executablePath:browserPath(),chromiumSandbox:true});
const report={browser:browser.version(),version,builds:[],checks:[]};
try{
 const ctx=await browser.newContext({reducedMotion:'reduce',acceptDownloads:true,offline:true});
 await ctx.routeWebSocket('**/*',ws=>ws.close());
 await ctx.addInitScript(()=>{
  if(window!==top)return;
  if(!localStorage.getItem('void-iii:settings'))localStorage.setItem('void-iii:settings',JSON.stringify({scrollingWarningDismissed:true,applicationVersion:'99.99.99',appearance:{applicationVersion:'99.99.99'}}));
  // Inspect the app's copy output independently of file-origin clipboard permissions.
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copiedVersionTestText=value;}}});
 });
 const page=await ctx.newPage();
 const section=async (p,key)=>{if(!await p.locator('.settings-panel').isVisible())await p.locator('#settings-button').click();await p.locator(`[data-section="${key}"]`).click();};
 const versionFor=async file=>(await readFile(file,'utf8')).match(/<meta name="application-version" content="([^"]+)">/)[1];
 const ready=p=>p.waitForFunction(()=>window.__VOID_APP_INITIALIZED__);
 const about=async(p,expected)=>{
  await section(p,'about');
  assert.equal(await p.locator('meta[name=application-version]').getAttribute('content'),expected===version?build:expected);
  assert.equal(await p.locator('[data-version]').innerText(),'v'+expected);
  const versionLabel=p.locator('.about-identity [data-about-version]');
  if(await versionLabel.count())assert.equal(await versionLabel.innerText(),'Version '+expected);
  else assert((await p.locator('.about-identity').innerText()).includes('Version '+expected));
 };
 const open=async file=>{
  await page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded',timeout:30000});
  await ready(page);
 };
 const verifyBuild=async (file,expected,isCurrent)=>{
  await open(file);
  assert.equal(await page.locator('.footer-brand [data-version]').innerText(),'v'+expected);
  await about(page,expected);
  const changelogButton=page.getByRole('button',{name:'Open changelog'});
  if(isCurrent){
   await changelogButton.hover();
   await page.getByRole('tooltip').filter({hasText:`VOID III v${expected} · Open changelog`}).waitFor();
  }
  const [changelog]=await Promise.all([page.waitForEvent('popup'),changelogButton.click()]);
  await changelog.getByText('Current version '+expected,{exact:true}).waitFor();
  assert(await changelog.getByText('Entry 1 · v1.0.0',{exact:true}).count());
  const entries=await changelog.locator('.changelog-release').allTextContents();
  await changelog.close();
  await section(page,'privacy');
  const [blank]=await Promise.all([page.waitForEvent('popup'),page.locator('#open-blank').click()]);
  await ready(blank);
  assert.equal(blank.url(),'about:blank');
  await about(blank,expected);
  await blank.close();
  report.builds.push({file,version:expected,offline:true,aboutBlank:true,changelog:true,tooltip:isCurrent});
  return entries;
 };
 const currentHistory=await verifyBuild(current,version,true);
 await section(page,'about');
 const [source]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Download source'}).click()]);
 const archive=await readFile(await source.path());
 const extracted=source.suggestedFilename().endsWith('.xz')?spawnSync('xz',['-dc'],{input:archive,maxBuffer:64*1024*1024}):null;
 if(extracted)assert.equal(extracted.status,0,String(extracted.stderr));
 validateSourceBuildVersion(extracted?extracted.stdout:gunzipSync(archive),build);
 await section(page,'advanced');
 const diagnostics=page.locator('#proxy-info');
 assert.equal(await diagnostics.locator('div').filter({has:page.getByText('Application version',{exact:true})}).locator('dd').innerText(),version);
 await page.locator('.relay-diagnostics > summary').filter({hasText:'Connection diagnostics'}).click();
 await page.locator('[data-relay-copy]').click();
 await page.waitForFunction(()=>window.copiedVersionTestText);
 assert.equal(JSON.parse(await page.evaluate(()=>window.copiedVersionTestText)).applicationVersion,version);
 await page.locator('#metrics-button').click();
 await page.getByRole('dialog',{name:'Browser Metrics'}).getByText('Application version',{exact:true}).waitFor();
 assert.equal(await page.locator('.metrics-content dl>div').filter({has:page.getByText('Application version',{exact:true})}).locator('dd').innerText(),version);
 await page.keyboard.press('Escape');
 await section(page,'privacy');
 const [download]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Export',exact:true}).click()]);
 assert.equal(JSON.parse(await readFile(await download.path(),'utf8')).applicationVersion,version);
 report.checks.push('Embedded source, Diagnostics, copied relay diagnostics, Browser Metrics, profile export');
 const sync=fields=>page.evaluate(payload=>{
  const channel=new BroadcastChannel('void-iii:settings-sync:v1');
  channel.postMessage({type:'update',version:1,source:'version-test',fields:payload});channel.close();
 },fields);
 await sync({'appearance.theme':{stamp:[500,'version-test'],value:'light'}});
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('void-iii:settings')).appearance.theme==='light');
 await sync({applicationVersion:{stamp:[501,'version-test'],value:'99.99.99'}});
 await about(page,version);
 report.checks.push('Settings sync applies a real preference without changing the build identity');
 let olderSettings;
 for(const file of older){
  const expected=await versionFor(file);
  const entries=await verifyBuild(file,expected,false);
  const restoreDevelopmentLabel=entry=>{
   const build=entry.match(/Verified application version (v1\.5\.0-stage[\w.]+)\b/)?.[1];
   return build?entry.replace(/(Entry \d+ · )v1\.4\.(?:11|12)(?= · )/,'$1'+build):entry;
  };
  assert.deepEqual(currentHistory.slice(-entries.length),entries.map(restoreDevelopmentLabel),'Historical entries retain their numbers and content');
  if(file===older[0])olderSettings=await page.evaluate(()=>JSON.parse(localStorage.getItem('void-iii:settings')));
 }
 if(older.length){
  await open(current);
  await about(page,version);
  await page.evaluate(value=>localStorage.setItem('void-iii:settings',JSON.stringify(value)),olderSettings);
 }
 await page.reload({waitUntil:'domcontentloaded'});
 await ready(page);
 await about(page,version);
 report.checks.push(older.length?'Latest → archived builds → latest, using archived settings and reloading offline':'Offline reload');
 await ctx.close();
}finally{
 await browser.close();
 await mkdir(dirname(output),{recursive:true});
 await writeFile(output,JSON.stringify(report,null,2)+'\n');
}
