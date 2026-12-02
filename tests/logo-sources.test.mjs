import test from 'node:test';
import assert from 'node:assert/strict';
import {logoConfiguration} from '../public/logo-config.js';
import {createLogoSource,normalizeLogoConfiguration,validateLogoAssetUrl} from '../public/logo-sources.js';

const remote='https://raw.githubusercontent.com/owner/project/0123456789/logo.svg';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('logo URLs accept direct raw and Pages images but reject repository pages and unsafe schemes',()=>{
 assert.equal(validateLogoAssetUrl(remote),remote);
 assert.equal(validateLogoAssetUrl('https://owner.github.io/project/logo.png'),'https://owner.github.io/project/logo.png');
 for(const value of ['https://github.com/owner/project/blob/main/logo.svg','javascript:alert(1)','data:image/png;base64,YQ==','https://example.com/logo.svg','https://raw.githubusercontent.com/owner/project','https://owner.github.io/project/index.html','https://user:pass@owner.github.io/logo.svg'])assert.throws(()=>validateLogoAssetUrl(value));
 assert.throws(()=>normalizeLogoConfiguration({...logoConfiguration,mode:'github'}));
 assert.throws(()=>normalizeLogoConfiguration({...logoConfiguration,embeddedFallback:'https://owner.github.io/logo.svg'}));
});
test('embedded mode stays offline and preserves the uploaded image in every theme',async()=>{
 let requests=0;const source=createLogoSource(logoConfiguration,{load:()=>{requests++;}});
 assert.equal(source.source('purple'),'/assets/void-logo-white.png');
 assert.equal(source.source('light'),'/assets/void-logo-black.png');
 assert.equal(source.source('midnight'),'/assets/void-logo-white.png');
 await tick();assert.equal(requests,0);
});
test('remote assets deduplicate, become available only after loading, and fall back without retry loops',async()=>{
 let resolveLoad,requests=0,changes=0;
 const source=createLogoSource({...logoConfiguration,mode:'github',assetUrl:remote},{load:()=>{requests++;return new Promise(resolve=>resolveLoad=resolve);},onChange:()=>changes++});
 for(let i=0;i<10;i++)assert.equal(source.source('purple'),'/assets/void-logo-white.png');
 await tick();assert.equal(requests,1);resolveLoad();await tick();
 assert.equal(source.source('purple'),remote);assert.equal(source.source('light'),remote);assert.equal(changes,1);
 assert.equal(source.reject(remote),true);assert.equal(source.reject(remote),false);
 for(let i=0;i<10;i++)assert.equal(source.source('purple'),'/assets/void-logo-white.png');
 await tick();assert.equal(requests,1);
});
test('offline remote failures preserve the embedded upload and do not poll',async()=>{
 let requests=0;const source=createLogoSource({...logoConfiguration,mode:'github',assetUrl:remote},{load:async()=>{requests++;throw new Error('offline');}});
 source.source('light');await tick();assert.equal(source.source('light'),'/assets/void-logo-black.png');assert.equal(source.source('purple'),'/assets/void-logo-white.png');
 await tick();assert.equal(requests,1);
});
test('configuration changes cancel old work and ignore stale success',async()=>{
 let release,signal;const source=createLogoSource({...logoConfiguration,mode:'github',assetUrl:remote},{load:(_,currentSignal)=>{signal=currentSignal;return new Promise(resolve=>release=resolve);}});
 source.source();await tick();source.configure(logoConfiguration);assert.equal(signal.aborted,true);release();await tick();assert.equal(source.source(),'/assets/void-logo-white.png');source.dispose();
});
test('optional light and dark assets share the same bounded loader and embedded fallback rules',async()=>{
 const requests=[];const light='https://owner.github.io/release/light.png',dark='https://owner.github.io/release/dark.svg';
 const source=createLogoSource({...logoConfiguration,mode:'github',assetUrl:remote,lightAssetUrl:light,darkAssetUrl:dark},{load:async url=>requests.push(url)});
 source.source('light');source.source('purple');source.source('midnight');await tick();
 assert.deepEqual(requests,[light,dark]);assert.equal(source.source('light'),light);assert.equal(source.source('purple'),dark);assert.equal(source.source('midnight'),dark);
});
