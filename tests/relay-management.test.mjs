import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,relayEndpoints,pause,deferred,curlError,until} from './reliability-fixture.mjs';
import {defaultRelayConfig,normalizeRelayConfig,configuredRelays,addRelay,removeRelay,relayUrl,checkedRelayConfig} from '../public/relay-config.js';
import {defaultSettings,migrateSettings,updateSettings,settings,resetSettings} from '../public/settings.js';
import {storage} from '../public/persistence.js';
import {copyableRelayDiagnostics,relayStatus} from '../public/relay-diagnostics.js';
import {SiteSession} from '../standalone/session.js';
const [first,second,third]=relayEndpoints,site='https://site.example/check';
function setup(t,options){const f=fixture(options);t.after(()=>f.transport.destroy());return f;}
const health=()=>new Response('Example Domain');

test('Stage 2 defaults and settings persistence retain unrelated user data',()=>{
 assert.deepEqual(defaultSettings().relays,defaultRelayConfig());
 const relays={...addRelay(defaultRelayConfig(),'wss://custom.example/a?route=1','Private relay'),mode:'manual',preferred:'wss://custom.example/a?route=1',fallback:false};
 updateSettings({relays,appearance:{theme:'midnight'},starredSettings:['appearance.theme']});
 const loaded=migrateSettings(storage.read('settings',{}));assert.deepEqual(loaded.relays,relays);assert.equal(loaded.appearance.theme,'midnight');assert.deepEqual(loaded.starredSettings,['appearance.theme']);resetSettings();
});
test('custom URL normalization retains significant path and query; duplicate detection includes built-ins',()=>{
 const a=addRelay(defaultRelayConfig(),' WSS://Relay.Example:443/Exact/Path?route=a%2Fb ','Name');assert.equal(a.custom[0].endpoint,'wss://relay.example/Exact/Path?route=a%2Fb');
 assert.throws(()=>addRelay(a,'wss://relay.example/Exact/Path?route=a%2Fb'),/already/);assert.throws(()=>addRelay(a,first),/already/);
});
for(const url of ['https://host.example/','ws://host.example/','file:///x','wss://user:pass@host.example/','wss://user@host.example/','wss://host.example/#private','wss://host.example/a b','wss://','not a url','wss://host.example/\\a'])test(`reject unsafe relay input ${url.split('@').at(-1)}`,()=>assert.throws(()=>relayUrl(url)));
test('corrupt stored configuration is bounded and recovers to an enabled built-in',()=>{
 const c=normalizeRelayConfig({mode:'broken',preferred:'missing',fallback:'no',disabled:relayEndpoints,custom:[null,{endpoint:'ws://bad/'},{endpoint:first},...Array.from({length:30},(_,i)=>({endpoint:`wss://relay${i}.example/`,name:'x'.repeat(100)}))]});assert.equal(c.mode,'automatic');assert.equal(c.fallback,true);assert.equal(c.custom.length,10);assert.ok(c.custom.every(r=>r.name.length===80));assert.equal(configuredRelays(c).filter(r=>r.builtin).length,5);
 const empty=normalizeRelayConfig({disabled:relayEndpoints,custom:'bad'});assert.ok(configuredRelays(empty).some(r=>r.enabled));assert.deepEqual(normalizeRelayConfig(null),defaultRelayConfig());
});
test('remove and restore configuration preserve built-ins and require at least one enabled endpoint',()=>{
 const c={...addRelay(defaultRelayConfig(),'wss://custom.example/'),disabled:relayEndpoints};assert.throws(()=>removeRelay(c,first),/disabled/);assert.throws(()=>removeRelay(c,c.custom[0].endpoint),/at least one/);assert.throws(()=>checkedRelayConfig({...defaultRelayConfig(),disabled:relayEndpoints}),/at least one/);updateSettings({relays:c});updateSettings({relays:defaultRelayConfig()});assert.deepEqual(settings.relays,defaultRelayConfig());
});
test('automatic mode skips disabled endpoints and retains a healthy active relay',async t=>{
 const f=setup(t),p=f.transport;await p.configure({...p.config,disabled:[first]});await p.initialize();assert.equal(p.endpoint,second);assert.ok(!f.sockets.some(s=>s.endpoint===first));await p.configure({...p.config,disabled:[]});assert.equal(p.endpoint,second);assert.equal(p.failovers,0);
});
test('manual selection validates then commits a new generation without losing cookie or storage state',async t=>{
 const jar=new SiteSession();t.after(()=>jar.clear());jar.setCookie(site,'kept=yes; Secure; Path=/');jar.write(site,'one','local',{saved:'yes'});const f=setup(t,{jar}),p=f.transport;await p.initialize();const old=p.curl,g=p.generation,snapshot=jar.snapshot(site,'one');await p.switchRelay(second);assert.equal(p.endpoint,second);assert.equal(p.config.mode,'manual');assert.equal(p.config.preferred,second);assert.equal(p.state,'CONNECTED');assert.ok(p.generation>g);assert.equal(old.closed,1);assert.deepEqual(jar.snapshot(site,'one'),snapshot);await p.fetch(site);assert.equal(f.calls.at(-1).endpoint,second);assert.equal(f.calls.at(-1).init.headers.Cookie,'kept=yes');
});
test('failed manual switch restores global endpoint and retains current session, generation and preference',async t=>{
 const f=setup(t),p=f.transport;await p.initialize();const old=p.curl,g=p.generation;f.plans.set(second,{health:()=>Promise.reject(curlError(7))});await assert.rejects(p.switchRelay(second));assert.equal(p.curl,old);assert.equal(old.closed,0);assert.equal(p.generation,g);assert.equal(p.endpoint,first);assert.equal(f.engine.endpoint,first);assert.equal(p.config.mode,'automatic');assert.equal(p.state,'CONNECTED');assert.equal(f.sessions.at(-1).closed,1);assert.equal((await p.fetch(site)).status,200);
});
for(const fallback of [false,true])test(`manual recovery respects fallback=${fallback}`,async t=>{
 const f=setup(t),p=f.transport;await p.configure({...p.config,mode:'manual',preferred:second,fallback});assert.equal(p.endpoint,second);f.plans.set(second,{probe:'fail'});f.disconnect();await until(()=>p.recoveryAttempts>0&&!p.recovering);if(fallback){assert.equal(p.state,'CONNECTED');assert.notEqual(p.endpoint,second);assert.equal(p.diagnostics().fallbackActive,true);}else{assert.equal(p.state,'UNAVAILABLE');assert.equal(p.curl,null);assert.ok(f.changes.every(e=>e===second));}
});
test('turning off manual fallback while on another relay validates preferred and rolls back on failure',async t=>{
 const f=setup(t),p=f.transport;await p.initialize();await p.configure({...p.config,mode:'manual',preferred:first});f.plans.set(first,{probe:'fail'});f.disconnect();await until(()=>p.recoveryAttempts>0&&!p.recovering);const active=p.endpoint;p.relayHealth(first).cooldownUntil=0;await assert.rejects(p.configure({...p.config,fallback:false}));assert.equal(p.config.fallback,true);assert.equal(p.endpoint,active);assert.equal(p.state,'CONNECTED');
});
test('manual switches obey cooldown and do not force an unvalidated server',async t=>{const f=setup(t),p=f.transport;await p.initialize();p.failed(second,curlError(7));const count=f.sockets.length;await assert.rejects(p.switchRelay(second),e=>e.kind==='cooldown');assert.equal(f.sockets.length,count);assert.equal(p.endpoint,first);});
test('cannot disable/remove active relay; inactive custom health is cleaned up on removal',async t=>{const f=setup(t),p=f.transport;await p.initialize();await assert.rejects(p.configure({...p.config,disabled:[first]}),/Switch away/);const config=addRelay(p.config,'wss://custom.example/');await p.configure(config);p.relayHealth(config.custom[0].endpoint);await p.configure(removeRelay(p.config,config.custom[0].endpoint));assert.equal(p.health.has('wss://custom.example/'),false);});
test('switch and test reject active HTTP work rather than interrupting or replaying a POST',async t=>{
 const f=setup(t),p=f.transport,body=deferred();await p.initialize();f.plans.set(first,{request:()=>body.promise});const post=p.fetch(site,{method:'POST',body:'once'});await until(()=>p.leases.size===1);await assert.rejects(p.switchRelay(second),e=>e.kind==='busy');await assert.rejects(p.testRelays([second]),e=>e.kind==='busy');body.resolve(new Response('done'));await post;assert.equal(f.calls.filter(c=>c.url===site).length,1);assert.equal(p.endpoint,first);
});
test('website WebSocket guard blocks endpoint-global operations without mutating the active connection',async t=>{const f=setup(t),p=f.transport;await p.initialize();p.hasOpenSockets=()=>true;await assert.rejects(p.testRelays([second]),e=>e.kind==='busy');await assert.rejects(p.switchRelay(second),e=>e.kind==='busy');assert.equal(p.endpoint,first);assert.equal(p.curl.closed,0);});
test('Test All is sequential, does not switch and cleans temporary sessions and connections',async t=>{
 const f=setup(t),p=f.transport;await p.initialize();const old=p.curl,g=p.generation;let active=0,max=0;for(const endpoint of relayEndpoints)f.plans.set(endpoint,{health:async()=>{active++;max=Math.max(max,active);await pause(2);active--;return health();}});
 const results=await p.testRelays(relayEndpoints);assert.equal(results.length,5);assert.ok(results.every(r=>r.ok));assert.equal(max,1);assert.equal(p.curl,old);assert.equal(p.generation,g);assert.equal(f.engine.endpoint,first);assert.equal(p.endpoint,first);assert.equal(old.closed,0);assert.ok(f.sessions.filter(s=>s!==old).every(s=>s.closed===1));await pause(2);assert.deepEqual(Object.keys(f.engine.wisp.wisp_connections),[first]);assert.equal(p.management,null);assert.equal(p.recovering,null);
});
for(const kind of ['outbound','body','timeout'])test(`relay test records ${kind} failure after a WebSocket opens without replacing the current session`,async t=>{
 const f=setup(t),p=f.transport;await p.initialize();f.plans.set(second,{health:()=>kind==='outbound'?Promise.reject(curlError(7)):kind==='timeout'?new Promise(()=>{}):new Response('not valid')});const [result]=await p.testRelays([second]);assert.equal(result.ok,false);assert.equal(result.kind,{outbound:'connection',body:'health-response',timeout:'relay-timeout'}[kind]);assert.ok(Number.isFinite(result.handshakeMs));assert.equal(result.httpsMs,null);assert.ok(result.totalMs>=0);assert.equal(p.endpoint,first);assert.equal(p.state,'CONNECTED');assert.equal(f.sessions.at(-1).closed,1);
});
test('cancelled tests settle, keep active session and suppress late validation results',async t=>{
 const f=setup(t),p=f.transport,late=deferred();await p.initialize();const old=p.curl,g=p.generation;f.plans.set(second,{health:()=>late.promise});const job=p.testRelays([second,third]);await until(()=>f.sessions.length===2);p.cancelManagement();await assert.rejects(job,e=>e.kind==='cancelled');late.resolve(health());await pause(5);assert.equal(p.endpoint,first);assert.equal(p.curl,old);assert.equal(p.generation,g);assert.equal(f.sessions.length,2);assert.equal(p.relayHealth(second).lastTest.kind,'cancelled');assert.equal(p.state,'CONNECTED');assert.equal((await p.fetch(site)).status,200);
});
test('concurrent management actions are rejected and new page work waits on existing coordination lock',async t=>{
 const f=setup(t),p=f.transport,late=deferred();await p.initialize();f.plans.set(second,{health:()=>late.promise});const job=p.switchRelay(second);await until(()=>f.sessions.length===2);await assert.rejects(p.switchRelay(third),e=>e.kind==='busy');await assert.rejects(p.testRelays([third]),e=>e.kind==='busy');const request=p.fetch(site);assert.equal(p.queue.length,1);assert.ok(!f.calls.some(c=>c.url===site));late.resolve(health());await job;assert.equal((await request).status,200);assert.equal(f.calls.at(-1).endpoint,second);
});
test('late validation after timeout cannot activate a failed manual switch',async t=>{
 const f=setup(t),p=f.transport,late=deferred();await p.initialize();const g=p.generation;f.plans.set(second,{health:()=>late.promise});await assert.rejects(p.switchRelay(second));late.resolve(health());await pause(5);assert.equal(p.endpoint,first);assert.equal(p.generation,g);assert.equal(f.engine.endpoint,first);assert.equal(f.sessions.at(-1).closed,1);
});
test('offline during switch aborts generation; online recovers with existing policy',async t=>{
 const f=setup(t),p=f.transport,late=deferred();await p.initialize();f.plans.set(second,{health:()=>late.promise});const job=p.switchRelay(second);await until(()=>f.sessions.length===2);f.navigator.onLine=false;f.events.dispatchEvent(new Event('offline'));await assert.rejects(job,e=>e.kind==='offline');assert.equal(p.state,'DISCONNECTED');f.navigator.onLine=true;f.plans.clear();f.events.dispatchEvent(new Event('online'));await until(()=>p.state==='CONNECTED'&&!p.recovering);late.resolve(health());await pause(5);assert.equal(p.endpoint,first);assert.equal(p.config.mode,'automatic');
});
test('queued navigation cancellation during relay test never makes a late request',async t=>{
 const f=setup(t),p=f.transport,late=deferred();await p.initialize();f.plans.set(second,{health:()=>late.promise});const job=p.testRelays([second]);await until(()=>f.sessions.length===2);const controller=new AbortController(),request=p.fetch(site,{signal:controller.signal});controller.abort();await assert.rejects(request,{name:'AbortError'});late.resolve(health());await job;assert.ok(!f.calls.some(c=>c.url===site));assert.equal(p.queue.length,0);
});
test('test of active endpoint reuses session and does not invent a new handshake measurement',async t=>{const f=setup(t),p=f.transport;await p.initialize();const [result]=await p.testRelays([first]);assert.equal(result.ok,true);assert.equal(result.handshakeMs,null);assert.equal(f.sessions.length,1);assert.equal(f.sessions[0].closed,0);assert.ok(Number.isFinite(result.httpsMs));});
test('snapshot status/measurements are real, copied, bounded and transient',async t=>{
 const f=setup(t),p=f.transport;const before=p.diagnostics();assert.equal(before.activeRelay,null);assert.equal(before.handshakeMs,null);assert.equal(relayStatus(before.relays[0],before),'Untested');await p.initialize();const snap=p.diagnostics();assert.equal(snap.activeRelay,first);assert.ok(Number.isFinite(snap.handshakeMs));assert.equal(relayStatus(snap.relays[0],snap),'Active');snap.config.disabled.push(first);assert.equal(p.config.disabled.length,0);for(let i=0;i<100;i++)p.record({event:'test-start'});assert.equal(p.diagnostics().recent.length,30);assert.equal(normalizeRelayConfig({...p.config,health:{bad:true}}).health,undefined);
});
test('copied diagnostics exclude custom tokens, labels, browsing samples and unknown event payloads',()=>{
 const info={state:'CONNECTED',activeRelay:'wss://relay.example/private-secret?token=query-secret',config:{mode:'manual',preferred:'wss://relay.example/private-secret?token=query-secret'},relays:[{endpoint:'wss://user:password@relay.example/private-secret?token=query-secret',name:'label-secret',lastFailure:'https://private.example/browsing-secret',lastTest:{ok:false,kind:'transport',url:'request-secret',totalMs:5}}],samples:[{url:'browsing-secret'}],cookies:'cookie-secret',recent:[{time:1,event:'anything-secret',failure:'cookie-secret',body:'body-secret'}]};const text=copyableRelayDiagnostics(info);const result=JSON.parse(text);assert.equal(result.activeRelay,'wss://relay.example/');assert.equal(result.relays[0].endpoint,'wss://relay.example/');assert.doesNotMatch(text,/secret|password|user:/);assert.equal(result.relays[0].lastTest.totalMs,5);
});

test('new requests during failed switch resume on preserved connection without replaying unsafe operations',async t=>{
 const f=setup(t),p=f.transport,late=deferred();await p.initialize();f.plans.set(second,{health:()=>late.promise});const switching=p.switchRelay(second);await until(()=>f.sessions.length===2);const request=p.fetch(site,{method:'POST',body:'once'});late.reject(curlError(7));await assert.rejects(switching);assert.equal((await request).status,200);assert.equal(f.calls.filter(c=>c.url===site).length,1);assert.equal(f.calls.at(-1).endpoint,first);assert.equal(f.engine.endpoint,first);
});
test('test-all deadline is bounded, restores active endpoint, and leaves later relays untested',async t=>{
 const f=setup(t,{limits:{cycle:35,health:25}}),p=f.transport;await p.initialize();for(const endpoint of relayEndpoints.slice(1))f.plans.set(endpoint,{health:()=>new Promise(()=>{})});await assert.rejects(p.testRelays(relayEndpoints),e=>e.kind==='relay-timeout');assert.equal(p.endpoint,first);assert.equal(p.state,'CONNECTED');assert.equal(p.recovering,null);assert.equal(p.management,null);assert.equal(f.engine.endpoint,first);assert.equal(p.relayHealth(relayEndpoints[4]).lastTest,undefined);assert.equal((await p.fetch(site)).status,200);
});
test('disconnect of active relay during alternate test is recovered after test cleanup',async t=>{
 const f=setup(t),p=f.transport,late=deferred();await p.initialize();f.plans.set(second,{health:()=>late.promise});const job=p.testRelays([second]);await until(()=>f.sessions.length===2);f.disconnect();late.resolve(health());await job;await until(()=>p.recoveryAttempts>0&&!p.recovering);assert.equal(p.state,'CONNECTED');assert.notEqual(p.endpoint,first);assert.equal((await p.fetch(site)).status,200);
});
test('manual configuration survives fresh manager initialization and test results do not persist',async t=>{
 const f=setup(t),p=f.transport;const config=normalizeRelayConfig({...defaultRelayConfig(),mode:'manual',preferred:third,fallback:false});p.applyConfig(config);await p.initialize();assert.equal(p.endpoint,third);assert.equal(p.config.fallback,false);assert.deepEqual(normalizeRelayConfig({...p.config,relays:p.diagnostics().relays}),config);
});
test('elapsed cooldown does not label a more recently failed relay healthy',()=>{
 const info={activeRelay:first};assert.equal(relayStatus({endpoint:second,enabled:true,lastSuccess:100,lastFailureAt:101,lastTest:{ok:true},cooldownUntil:102},info,200),'Last check failed');
});

test('cancelled test after loss of active connection settles without invalid state transitions',async t=>{
 const f=setup(t),p=f.transport,late=deferred();await p.initialize();f.plans.set(second,{health:()=>late.promise});const job=p.testRelays([second]);await until(()=>f.sessions.length===2);f.disconnect();p.cancelManagement();await assert.rejects(job,e=>e.kind==='cancelled');assert.equal(p.state,'UNAVAILABLE');assert.equal(p.curl,null);assert.equal(p.management,null);assert.equal(p.recovering,null);late.resolve(health());await pause(5);await p.ensure({manual:true});assert.equal(p.state,'CONNECTED');
});
test('management cannot resurrect a destroyed connection',async t=>{const f=setup(t),p=f.transport;await p.initialize();p.destroy();const count=f.changes.length;await assert.rejects(p.testRelays([second]),e=>e.kind==='cancelled');await assert.rejects(p.switchRelay(second),e=>e.kind==='cancelled');assert.equal(f.changes.length,count);assert.equal(p.state,'DISCONNECTED');});
