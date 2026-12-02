import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

// Controlled image responses exercise the actual browser loader without making
// any external repository a required application or test dependency.
const root=process.cwd(),fallback='data:image/png;base64,'+Buffer.from(await readFile('public/assets/void-logo-white.png')).toString('base64');
const favicon='data:image/svg+xml;base64,'+Buffer.from(await readFile('public/assets/void-favicon-white.svg')).toString('base64');
const paper='data:image/png;base64,'+Buffer.from(await readFile('public/assets/void-logo-black.png')).toString('base64');
const remote='https://raw.githubusercontent.com/void-test/fixtures/1/logo.svg',missing=remote.replace('logo.svg','missing.svg');
const javascript=(await build({stdin:{contents:`import {logoConfiguration} from './public/logo-config.js';import {setLogoConfiguration,updateBranding} from './public/branding.js';import {applyTabAppearance,tabIcon,defaultTabAppearance} from './public/tab-identity.js';globalThis.logoTest={logoConfiguration,setLogoConfiguration,applyTabAppearance,tabIcon,defaultTabAppearance};updateBranding();applyTabAppearance(defaultTabAppearance());`,resolveDir:root},bundle:true,format:'esm',write:false,plugins:[{name:'test-assets',setup(plugin){plugin.onLoad({filter:/public\/.*\.js$/},async args=>{let contents=await readFile(args.path,'utf8');const paths=[...contents.matchAll(/\/assets\/[\w/.-]+\.(?:svg|png)/g)].map(match=>match[0]);for(const path of new Set(paths)){const mime=path.endsWith('.svg')?'image/svg+xml':'image/png';contents=contents.split(path).join(`data:${mime};base64,${Buffer.from(await readFile(root+'/public'+path)).toString('base64')}`);}return {contents,loader:'js'};});}}]})).outputFiles[0].text;
const path='/tmp/void-logo-sources-test.html';
await writeFile(path,`<!doctype html><html data-theme="purple"><head><meta charset="utf-8"><title>VOID III</title></head><body><img data-brand="main" src="${fallback}"><img data-brand="compact" src="${fallback}"><img data-brand="main" data-brand-theme="light" src="${paper}"><div class="host-tab-preview"><img src="${fallback}"></div><script type="module">${javascript.replace(/<\/script/gi,'<\\/script')}</script></body></html>`);
const browser=await chromium.launch({headless:true,executablePath:browserPath()}),context=await browser.newContext(),page=await context.newPage(),results=[],errors=[];
page.on('pageerror',error=>errors.push(error.message));
await context.route('https://raw.githubusercontent.com/**',async route=>route.request().url()===remote?route.fulfill({status:200,contentType:'image/svg+xml',headers:{'cache-control':'public,max-age=3600'},body:await readFile('public/assets/void-midnight.svg')}):route.abort('failed'));
try{
 await page.goto(pathToFileURL(path).href);await page.waitForFunction(()=>!!globalThis.logoTest);
 assert.equal(await page.locator('img[data-brand]').first().getAttribute('src'),fallback);
 assert.equal(await page.locator('link[rel~=icon][sizes=any]').getAttribute('href'),favicon);
 results.push({name:'file document uses unchanged embedded logo and default favicon',passed:true});
 await page.evaluate(remote=>logoTest.setLogoConfiguration({...logoTest.logoConfiguration,mode:'github',assetUrl:remote}),remote);
 await page.waitForFunction(remote=>document.querySelector('link[rel~=icon][sizes=any]').href===remote,remote);
 assert.deepEqual(await page.locator('img[data-brand]').evaluateAll(images=>images.map(image=>image.getAttribute('src'))),[remote,remote,remote]);
 assert.equal(await page.locator('.host-tab-preview img').getAttribute('src'),remote);
 assert.equal(await page.locator('link[rel~=icon][sizes=any]').count(),1);
 await page.locator('img[data-brand]').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
 results.push({name:'validated remote image synchronizes branding, actual favicon link, and default preview',passed:true});
 await page.evaluate(missing=>logoTest.setLogoConfiguration({...logoTest.logoConfiguration,mode:'github',assetUrl:missing}),missing);
 await page.waitForFunction(fallback=>document.querySelector('link[rel~=icon][sizes=any]').href===fallback,favicon);
 await page.waitForTimeout(100);
 assert.deepEqual(await page.locator('img[data-brand]').evaluateAll(images=>images.map(image=>image.getAttribute('src'))),[fallback,fallback,paper]);
 results.push({name:'failed remote image retains matching embedded theme fallbacks',passed:true});
 await page.evaluate(remote=>{logoTest.applyTabAppearance({preset:'word',title:'Word',icon:'word'});logoTest.setLogoConfiguration({...logoTest.logoConfiguration,mode:'github',assetUrl:remote});},remote);
 const word=await page.locator('link[rel~=icon][sizes=any]').getAttribute('href');await page.waitForFunction(remote=>document.querySelector('img[data-brand]').src===remote,remote);
 assert.equal(await page.locator('link[rel~=icon][sizes=any]').getAttribute('href'),word);assert.equal(await page.title(),'Word');assert(word.startsWith('data:image/svg+xml;base64,'));
 results.push({name:'late logo replacement leaves official product favicon and host title intact',passed:true});
 await page.evaluate(()=>{logoTest.applyTabAppearance({preset:'custom',title:'Custom',icon:'upload',upload:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQYQAAAAASUVORK5CYII='});logoTest.setLogoConfiguration(logoTest.logoConfiguration);});
 assert((await page.locator('link[rel~=icon][sizes=any]').getAttribute('href')).startsWith('data:image/png;base64,'));assert.equal(await page.title(),'Custom');
 results.push({name:'custom uploaded tab icon is independent of configured branding',passed:true});
 assert.deepEqual(errors,[]);console.log('PASS',results.length,'logo source browser checks');
}catch(error){console.error(error.stack);results.push({passed:false,error:error.message});process.exitCode=1;}
finally{await writeFile('test-results/logo-sources.json',JSON.stringify({executedAt:new Date().toISOString(),results,errors},null,2));await browser.close();}
