import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {browserPath} from './browser-path.mjs';

const baseline='candidates/centered-dialog-blur/VOID-III.html';
const candidate=process.argv[2]||'candidates/wisp-row-spacing/VOID-III.html';
const output='test-results/wisp-row-spacing/'+(process.env.VOID_BROWSER_REPORT||'chromium');
const browser=await chromium.launch({headless:true,chromiumSandbox:true,executablePath:browserPath()});
const report={browser:browser.version(),protocol:'file:',layouts:[],errors:[]};

try{
 await mkdir(output,{recursive:true});
 const context=await browser.newContext({viewport:{width:1360,height:900},reducedMotion:'reduce'});
 await context.routeWebSocket('**/*',socket=>socket.close());
 await context.addInitScript(()=>{
  if(!localStorage.getItem('void-iii:settings'))localStorage.setItem('void-iii:settings',JSON.stringify({scrollingWarningDismissed:true}));
 });
 const open=async path=>{
  const page=await context.newPage();
  page.on('pageerror',error=>report.errors.push(error.message));
  page.setDefaultTimeout(8000);
  await page.goto(pathToFileURL(path).href,{waitUntil:'domcontentloaded'});
  await page.locator('#settings-button').click();
  await page.locator('[data-section=advanced]').click();
  await page.locator('[data-relay-overview] dd').first().waitFor();
  return page;
 };
 const measure=(page,selector)=>page.locator(selector).evaluate(list=>{
  const textRects=node=>{
   const range=document.createRange();
   range.selectNodeContents(node);
   return [...range.getClientRects()].filter(rect=>rect.width>0);
  };
  const rows=[...list.children].map(row=>{
   const [label,value]=row.children;
   const labelBox=label.getBoundingClientRect(),valueBox=value.getBoundingClientRect();
   const labelText=textRects(label),valueText=textRects(value);
   const style=getComputedStyle(row);
   return {
    label:label.textContent,value:value.textContent,labelX:labelBox.left,valueX:valueBox.left,
    labelWidth:labelBox.width,valueWidth:valueBox.width,
    gap:valueBox.left-labelBox.right,labelLines:labelText.length,valueLines:valueText.length,
    padding:[parseFloat(style.paddingBlockStart),parseFloat(style.paddingBlockEnd)],
    height:row.getBoundingClientRect().height,
    textTop:Math.min(labelText[0]?.top??labelBox.top,valueText[0]?.top??valueBox.top),
    textBottom:Math.max(labelText.at(-1)?.bottom??labelBox.bottom,valueText.at(-1)?.bottom??valueBox.bottom),
    firstLineOffset:Math.abs((labelText[0]?.top??labelBox.top)-(valueText[0]?.top??valueBox.top)),
    overflowing:valueText.some(rect=>rect.right>valueBox.right+1)||labelText.some(rect=>rect.right>labelBox.right+1),
   };
  });
  return {width:list.clientWidth,scrollWidth:list.scrollWidth,rows};
 });
 const assertRestored=(original,layout,{columns,gap})=>{
  const [first]=layout.rows;
  assert.equal(layout.width,original.width);
  assert(layout.scrollWidth<=layout.width+1);
  assert.equal(layout.rows.length,original.rows.length);
  for(const [index,row] of layout.rows.entries()){
   const before=original.rows[index];
   assert.equal(row.labelX,first.labelX);
   assert.equal(row.valueX,first.valueX);
   assert.equal(row.labelWidth,columns);
   assert.equal(row.gap,gap);
   for(const key of ['label','labelX','valueX','labelWidth','valueWidth','labelLines','firstLineOffset']){
    assert.equal(row[key],before[key],`${row.label}: ${key}`);
   }
   assert.deepEqual(before.padding,[14,14]);
   assert.deepEqual(row.padding,[7,7]);
   assert.equal(row.overflowing,false,JSON.stringify(row));
   if(index)assert(row.textTop-layout.rows[index-1].textBottom>=8);
  }
 };
 const overview='[data-relay-overview]';
 const old=await open(baseline);
 const page=await open(candidate);
 const before=await measure(old,overview),after=await measure(page,overview);
 assertRestored(before,after,{columns:150,gap:20});
 assert.equal(before.rows[0].height-after.rows[0].height,14);
 report.layouts.push({scenario:'wide standalone UI, original and updated',before,after});

 const longEndpoint=`wss://relay.example.test/wisp/${'long-unbroken-path-segment'.repeat(12)}`;
 const injectState=(target,state,endpoint)=>target.locator(overview).evaluate((list,{state,endpoint})=>{
  // Rendering fixtures isolate wrapping from the availability of any public relay.
  list.children[0].querySelector('dd').textContent=state;
  list.children[1].querySelector('dd').textContent=endpoint;
 },{state,endpoint});
 const configure=async(target,{width,theme,fontSize,state,endpoint})=>{
  await target.setViewportSize({width,height:880});
  await target.locator('[data-section=appearance]').click();
  await target.locator(`[data-theme-choice=${theme}]`).click();
  const generalFont=target.getByRole('combobox',{name:'General Font',exact:true});
  await generalFont.click();
  await target.getByRole('option',{name:'Inter',exact:true}).click();
  await target.locator('[data-slider=fontSize]').evaluate((input,size)=>{
   input.value=String(size);
   input.dispatchEvent(new Event('input',{bubbles:true}));
  },fontSize);
  await target.locator('[data-section=advanced]').click();
  await target.locator(`${overview} dd`).first().waitFor();
  await injectState(target,state,endpoint);
 };
 for(const scenario of [
  {width:1360,theme:'midnight',fontSize:13,state:'Connected',endpoint:longEndpoint},
  {width:465,theme:'light',fontSize:17,state:'Connected',endpoint:longEndpoint},
  {width:375,theme:'purple',fontSize:11,state:'Disconnected',endpoint:'None'},
 ]){
  const {width,theme,fontSize,state,endpoint}=scenario;
  const columns=width>850?{columns:150,gap:20}:{columns:110,gap:14};
  await configure(old,scenario);
  await configure(page,scenario);
  const original=await measure(old,overview);
  const layout=await measure(page,overview);
  assertRestored(original,layout,columns);
  assert.equal(layout.rows[0].value,state);
  assert.equal(layout.rows[1].value,endpoint);
  if(width===465){
   assert(layout.rows[1].valueLines>1);
   assert.equal(layout.rows[1].valueLines,original.rows[1].valueLines);
   assert(layout.rows.find(row=>row.label==='Recent WebSocket handshake').labelLines>1);
  }
  await page.locator(overview).screenshot({path:`${output}/${width}-${theme}-${state.toLowerCase()}.png`,animations:'disabled'});
  await old.locator('.relay-diagnostics > summary').click();
  await page.locator('.relay-diagnostics > summary').click();
  const detail=await measure(page,'[data-relay-detail]');
  const diagnostics=await measure(page,'#proxy-info');
  assertRestored(await measure(old,'[data-relay-detail]'),detail,columns);
  assertRestored(await measure(old,'#proxy-info'),diagnostics,columns);
  report.layouts.push({scenario:{width,theme,fontSize,state},layout,detail,diagnostics});
 }
 assert.deepEqual(report.errors,[]);
 console.log('PASS original columns, first-line alignment and wrapping, with half the vertical padding in all three Advanced tables');
 console.log('PASS long endpoint wrapping, connected/disconnected fixtures, custom font, and all three themes');
}finally{
 await writeFile(`${output}/results.json`,JSON.stringify(report,null,2)+'\n');
 await browser.close();
}
