import test from 'node:test';
import assert from 'node:assert/strict';
import {describeFailure,redactDetails,displayAddress} from '../public/errors.js';
import {thumbMetrics,trackPath,scrollingDefaults} from '../public/scroll-geometry.js';
import {migrateSettings} from '../public/settings.js';
import {definitionsFor,isFavoritableSetting} from '../public/setting-definitions.js';
import {destination} from '../public/utils.js';
import {Navigation} from '../public/navigation.js';

test('malformed hostnames fail before navigation while valid path spaces remain supported',()=>{
 for(const value of ['https://bad host.invalid/path','https://bad%20host.invalid/path','https://[bad'])assert.throws(()=>destination(value));
 assert.equal(destination('https://example.com/a b?q=a%20b'),'https://example.com/a%20b?q=a%20b');
 const tab={url:'void://home',title:'Home'},commands=[];let rendered=0;
 const navigation=new Navigation({active:tab},{send:(...command)=>commands.push(command)},()=>rendered++,()=>assert.fail('Malformed HTTP input should show the address error page'));
 navigation.go('https://[bad');assert.equal(tab.errorKind,'invalid-url');assert.equal(tab.requestedUrl,'https://[bad');assert.equal(rendered,1);assert.deepEqual(commands,[]);
});

test('each HTTP explanation preserves the real status and specific meaning',()=>{
 const expectations={400:/understand/,401:/authentication/,403:/refused/,404:/found/,405:/method/,408:/too long/,409:/conflicts/,410:/longer/,418:/humorous/,422:/contents/,429:/rate.limit/,500:/server.side/,501:/support/,502:/invalid response/,503:/unavailable/,504:/time/,520:/empty or unexpected/,521:/refusing/,522:/connection timeout/,523:/reach/,524:/response taking too long/,525:/handshake/,526:/certificate/};
 for(const [status,pattern] of Object.entries(expectations)){const failure=describeFailure({status:Number(status)},'https://example.com/missing');assert.equal(failure.status,Number(status));assert.match(failure.explanation+' '+failure.suggestion,pattern);assert.equal(!!failure.addressHint,Number(status)===404);}
 assert.equal(describeFailure({message:'The website returned HTTP 404.'}).status,404);
 assert.equal(describeFailure({message:'resource 404 bytes, no further information'}).status,null);
 assert.equal(describeFailure({status:200,message:'Unknown'}).status,null);
});
test('DNS, certificates, timeouts, relay failures and unknown causes stay distinct',()=>{
 const cases=[['dns',{kind:'connection',code:6,message:'The destination connection could not be established.'},true],['relay',{code:5},false],['connection',{code:7},false],['certificate',{code:60},false],['tls',{code:35},false],['timeout',{code:28},false],['refused',{message:'ECONNREFUSED'},false],['reset',{message:'ECONNRESET'},false],['unreachable',{message:'ENETUNREACH'},false],['relay',{message:'Wisp WebSocket closed'},false],['transport',{kind:'transport'},false],['cors',{message:'Blocked by CORS policy'},false],['invalid-url',{message:'Invalid hostname'},true],['unknown',{message:'Something failed'},false],['rate-limit',{kind:'rate-limit'},false]];
 for(const [kind,input,hint] of cases){const result=describeFailure(input,'https://exmaple.invalid/path');assert.equal(result.kind,kind);assert.equal(result.status,null);assert.equal(!!result.addressHint,hint);}
 assert.match(describeFailure({message:'Unknown failure'}).summary,/unknown/);
 assert.doesNotMatch(describeFailure({status:403}).suggestion,/blocked.*proxy|you.*blocked/i);
 assert.doesNotMatch(describeFailure({message:'Failed to fetch'}).label,/CORS/);
});
test('error details omit URL credentials, query values, fragments and secret headers',()=>{
 const details=redactDetails('https://alice:password@example.com/path?token=private#secret\nAuthorization: Bearer key\nCookie: session=123\napi_key=example-value');
 for(const value of ['alice','password','private','secret','Bearer key','session=123','example-value'])assert(!details.includes(value),value);
 assert(details.includes('example.com/path'));assert(redactDetails('x'.repeat(2000)).length<=600);
 assert.equal(displayAddress('https://example.com/'+'a'.repeat(2000)+'?token=hidden').length,180);
});
test('thumb dimensions track the actual scroll ratio and the same elastic displacement',()=>{
 const normal=thumbMetrics(400,500,2000,750),top=thumbMetrics(400,500,2000,0,30),bottom=thumbMetrics(400,500,2000,1500,-30);
 assert.equal(normal.base,100);assert.equal(normal.start,150);assert.equal(top.start,0);assert.equal(top.size,85);assert.equal(bottom.start+bottom.size,400);
 assert(thumbMetrics(8,10,300,0,100).size>0);assert.match(trackPath(300,500,12),/A/);assert.match(trackPath(100,80,12),/A/);assert.doesNotMatch(trackPath(100,80,0),/A/);
});
test('scrolling preferences migrate safely, retain favorites and use shared eligible definitions',()=>{
 const old=migrateSettings({appearance:{theme:'midnight'},starredSettings:['appearance.theme','about.scrollbarDesign']});assert.equal(old.appearance.theme,'midnight');for(const [key,value] of Object.entries(scrollingDefaults))assert.equal(old.appearance[key],value);assert.deepEqual(old.starredSettings,['appearance.theme']);
 const next=migrateSettings({...old,appearance:{...old.appearance,customScrollbars:false,elasticScrolling:false,elasticity:'strong'},starredSettings:['appearance.elasticity','appearance.customScrollbars']});assert.equal(next.appearance.elasticity,140);assert.equal(next.appearance.customScrollbars,false);assert.deepEqual(next.starredSettings,['appearance.elasticity','appearance.customScrollbars']);
 assert.equal(migrateSettings({appearance:{elasticity:'invalid',customScrollbars:'false'}}).appearance.customScrollbars,true);
 const defs=definitionsFor(next);assert(defs.filter(def=>['appearance.customScrollbars','appearance.elasticScrolling','appearance.elasticity'].includes(def.id)).every(isFavoritableSetting));assert.equal(isFavoritableSetting(defs.find(def=>def.id==='about.scrollbarDesign')),false);
});
