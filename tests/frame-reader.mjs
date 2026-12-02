// Some Chromium OOPIFs appear in CDP before Playwright registers their child Frame.
// Read the actual browser document, not the embedded response bytes.
export async function nestedDocument(page,parent,selector='iframe'){
 const element=parent.locator(selector),url=await element.evaluate(e=>e.getAttributeNS(null,'src'));
 const session=await page.context().newCDPSession(parent);
 try{for(let attempt=0;attempt<40;attempt++){
  const tree=(await session.send('Page.getFrameTree')).frameTree;const frames=[];const visit=node=>{frames.push(node.frame);for(const child of node.childFrames||[])visit(child)};visit(tree);
  const frame=frames.find(frame=>frame.url===url);if(frame){const {executionContextId}=await session.send('Page.createIsolatedWorld',{frameId:frame.id,worldName:'void-render-verification'});const result=await session.send('Runtime.evaluate',{contextId:executionContextId,returnByValue:true,expression:'({text:document.body?.innerText,ready:document.readyState,width:document.body?.getBoundingClientRect().width})'});if(result.result.value?.text)return result.result.value;}
  await page.waitForTimeout(250);
 }throw new Error('The nested browser document did not become readable.');}finally{await session.detach();}
}
