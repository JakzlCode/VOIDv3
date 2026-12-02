import assert from 'node:assert/strict';
import test from 'node:test';
import {panicDestination} from '../public/panic-destination.js';
import {accentChange} from '../public/accent-colors.js';
import {migrateSettings,settings,updateSettings} from '../public/settings.js';
import {setPanicAction} from '../public/privacy.js';
import {fixture,relayEndpoints,until} from './reliability-fixture.mjs';

test('panic destinations are normalized without accepting unsafe schemes or remote file shares',()=>{
 for(const [input,expected] of Object.entries({
  'example.com':'https://example.com/',
  'bing.com/search':'https://bing.com/search',
  'http://localhost:8080':'http://localhost:8080/',
  '/tmp/file name #1.html':'file:///tmp/file%20name%20%231.html',
  'C:\\Users\\Test Person\\index.html':'file:///C:/Users/Test%20Person/index.html',
  'file:///tmp/test.html':'file:///tmp/test.html',
 }))assert.equal(panicDestination(input),expected,input);
 for(const input of ['javascript:alert(1)','data:text/html,x','https://a:b@example.com','file://remote/a','invalid text','http:\\example.com'])assert.equal(panicDestination(input),null,input);
});
test('an enabled panic shortcut remains enabled when an action lacks a configured destination',()=>{
 const saved=structuredClone(settings);
 try{
  updateSettings({shortcuts:{panic:'F8'},panic:{enabled:true,action:'home',url:''}});
  setPanicAction('newTab');
  assert.equal(settings.panic.enabled,true);
  updateSettings({panic:{enabled:false,url:'example.org'}});
  setPanicAction('navigate');
  assert.equal(settings.panic.enabled,false);
  assert.equal(settings.panic.url,'https://example.org/');
 }finally{updateSettings(saved);}
});
test('custom accents migrate and use deterministic least-recently-used replacement',()=>{
 let appearance=migrateSettings({appearance:{accent:'#123456',customAccent:'#123456'}}).appearance;
 assert.deepEqual(appearance.customAccents,['#123456']);
 for(const [color,action] of [['#234567','add'],['#345678','add'],['#123456','select'],['#456789','add']])appearance={...appearance,...accentChange(appearance,color,action)};
 assert.deepEqual(appearance.customAccents,['#345678','#123456','#456789']);
 const repeat=accentChange(appearance,'#123456','add');
 assert.deepEqual(repeat.customAccents,['#345678','#456789','#123456']);
 const removed=accentChange({...appearance,...repeat},'#123456','remove');
 assert.equal(removed.accent,'#456789');
 assert.deepEqual(migrateSettings({appearance:{...appearance,customAccents:[]}}).appearance.customAccents,[]);
});
test('a bounded startup retry keeps the pending GET and validates the recovered relay',async t=>{
 const f=fixture({limits:{reconnect:[15],cycle:500}}),p=f.transport;t.after(()=>p.destroy());
 for(const endpoint of relayEndpoints)f.plans.set(endpoint,{probe:'fail'});
 const startup=p.initialize(),job=p.fetch('https://example.com/page');
 await until(()=>p.diagnostics().retryScheduledAt!==null);
 assert.equal(p.diagnostics().retryAttempt,1);
 // Controlled fixture time. No request is dispatched before validation.
 for(const endpoint of relayEndpoints)p.relayHealth(endpoint).cooldownUntil=0;
 f.plans.clear();await startup;
 assert.equal((await job).status,200);
 assert.equal(p.diagnostics().retryScheduledAt,null);
 assert.equal(p.diagnostics().retryAttempt,0);
 assert.equal(p.diagnostics().ready,true);
});
