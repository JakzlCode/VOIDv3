import {build} from 'esbuild';
import assert from 'node:assert/strict';

// Exercise the application entry point and its real Settings navigation in two clean
// windows. The private test origin serves only the UI. All external traffic is blocked.
export async function verifyAppWindows(browser,{index,css,logos}){
 const origin='https://void-app.test';
 const app=(await build({entryPoints:['public/app.js'],bundle:true,format:'esm',write:false})).outputFiles[0].text;
 const html=index.replace(/<link rel="stylesheet"[^>]*>/g,'').replace('</head>',()=>'<style>'+css+'</style></head>');
 const ctx=await browser.newContext({viewport:{width:1150,height:850},serviceWorkers:'block'});
 const errors=[];
 try{
  await ctx.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html});
   if(url.pathname==='/app.js')return route.fulfill({contentType:'text/javascript',body:app});
   if(logos.has(url.pathname))return route.fulfill({contentType:'image/png',body:logos.get(url.pathname)});
   return route.abort();
  });
  const ready=async page=>{
   await page.waitForFunction(()=>window.__VOID_APP_INITIALIZED__===true);
   const dialog=page.getByRole('dialog').filter({has:page.getByText('Elastic Scrolling Warning')});
   if(await dialog.isVisible()){
    await dialog.getByRole('checkbox').check();
    await dialog.getByRole('button',{name:'I understand'}).click();
   }
   await page.locator('#settings-button').click();
  };
  const open=async()=>{const p=await ctx.newPage();p.on('pageerror',err=>errors.push(err.message));await p.goto(origin);await ready(p);return p;};
  const section=(p,area)=>p.locator('[data-section="'+area+'"]').click();
  const toggle=p=>p.locator('label:has(input[data-toggle="autoSyncSettings"])');
  const theme=(p,value)=>p.waitForFunction(v=>document.documentElement.dataset.theme===v,value);
  const setTheme=async(p,value)=>{await section(p,'appearance');await p.locator('[data-theme-choice="'+value+'"]').click();};
  const a=await open(),b=await open();
  await setTheme(a,'light');await theme(b,'light');
  await section(a,'general');await toggle(a).click();
  await setTheme(a,'midnight');await setTheme(b,'purple');
  await a.reload();await ready(a);await section(a,'general');
  assert(!(await toggle(a).locator('input').isChecked()));await theme(a,'midnight');await theme(b,'purple');
  await section(a,'appearance');await a.locator('#sync-appearance').click();await theme(b,'midnight');
  await setTheme(b,'light');await theme(a,'midnight');
  await section(a,'general');await toggle(a).click();await theme(a,'light');
  await setTheme(a,'purple');await theme(b,'purple');
  assert.deepEqual(errors,[]);
 }finally{await ctx.close();}
}
