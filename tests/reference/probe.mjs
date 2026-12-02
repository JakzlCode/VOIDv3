import {chromium} from 'playwright';import {browserPath} from '../browser-path.mjs';import {readFile,writeFile} from 'node:fs/promises';import {pathToFileURL} from 'node:url';
const library=await readFile('node_modules/libcurl.js/libcurl_full.js','utf8');await writeFile('tests/reference/probe.html',`<script>${library}</script>`);
const browser=await chromium.launch({headless:true,executablePath:browserPath()});const page=await browser.newPage();await page.goto(pathToFileURL(process.cwd()+'/tests/reference/probe.html').href);await page.evaluate(()=>libcurl.load_wasm());
for(const endpoint of ['wss://wisp.mercurywork.shop/','wss://anura.pro/','wss://wisp.terbiumon.top/wisp/','wss://mages.io/wisp/','wss://motor-cycle-part.org/wisp/']){
 console.log(await page.evaluate(async endpoint=>{libcurl.set_websocket(endpoint);let session=new libcurl.HTTPSession();try{const r=await session.fetch('https://example.com/',{signal:AbortSignal.timeout(8000)});return {endpoint,status:r.status,body:(await r.text()).slice(0,80)};}catch(e){return{endpoint,error:e.message};}finally{session.close();}},endpoint));
}await browser.close();
