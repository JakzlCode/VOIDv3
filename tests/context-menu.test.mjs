import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultSettings, migrateSettings } from '../public/settings.js';
import { sharedPreferences } from '../public/appearance-sync.js';
import { validFavoriteId } from '../public/setting-definitions.js';
import { pageMessage } from '../standalone/bridge-policy.js';
import { WebsiteMenuBridge } from '../standalone/website-menu-bridge.js';

const proof = 'a'.repeat(32);

test('context menu choices migrate, synchronize, and can be favorited', () => {
  assert.equal(defaultSettings().contextMenuBehavior, 'interface');
  assert.equal(migrateSettings({contextMenuBehavior:'unknown'}).contextMenuBehavior, 'interface');
  for (const choice of ['interface','everywhere','disabled']) {
    const normalized = migrateSettings({ contextMenuBehavior: choice });
    assert.equal(sharedPreferences(normalized).contextMenuBehavior, choice);
  }
  assert(validFavoriteId('general.contextMenuBehavior'));
});

test('context menu bridge packets accept bounded coordinates and context only', () => {
  const packet = {type:'context-menu', contextProof:proof, x:.5, y:0, text:'example'};
  assert.deepEqual(pageMessage(packet), packet);
  for (const bad of [{x:Infinity}, {y:-1}, {x:1.1}, {text:'x'.repeat(2001)}, {link:'x'.repeat(8193)}, {label:'privileged command'}, {contextProof:''}, {requestId:1}]) {
    assert.throws(() => pageMessage({...packet,...bad}), /Invalid page request/);
  }
});

test('bridge ignores forged gestures and stale or hidden tabs, and sanitizes action addresses', () => {
  const win={innerWidth:800,innerHeight:600,getComputedStyle:()=>({})};
  const frame={ownerDocument:{defaultView:win},isConnected:true,hidden:false,offsetWidth:800,offsetHeight:600,clientWidth:800,clientHeight:600,clientLeft:0,clientTop:0,getBoundingClientRect:()=>({left:0,top:0,width:800,height:600})};
  const controller=new AbortController();
  const page={id:1,controller,frame,documentId:'original'};
  const context={page,documentId:page.documentId,signal:controller.signal,token:'frame',menuReady:true,menuProof:proof,window:win};
  page.context=context;
  const events=[];
  const proxy={preferences:{contextMenuBehavior:'everywhere'},activeId:1,pages:new Map([[1,page]]),renderer:{contexts:new Map([[context.token,context]])},element:frame,emit:(type,message)=>events.push({type,message})};
  const bridge=new WebsiteMenuBridge(proxy);
  const packet={type:'context-menu',contextProof:proof,x:.25,y:.5,link:'https://a.example/path',image:'https://127.0.0.1/image'};
  bridge.receive(context,{...packet,contextProof:'b'.repeat(32)});
  page.frame.hidden=true;bridge.receive(context,packet);
  page.frame.hidden=false;page.documentId='next';bridge.receive(context,packet);
  assert.equal(events.length,0);
  page.documentId='original';
  const viewport={innerWidth:globalThis.innerWidth,innerHeight:globalThis.innerHeight};
  Object.assign(globalThis,{innerWidth:800,innerHeight:600});
  try { bridge.receive(context,packet); } finally { Object.assign(globalThis,viewport); }
  assert.equal(events.length,1);
  const {message} = events[0];
  assert.deepEqual([message.x,message.y,message.link,message.image],[200,300,'https://a.example/path',null]);
  assert.equal(message.isCurrent(),true);
  controller.abort();
  assert.equal(message.isCurrent(),false);
});
