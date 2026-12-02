import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCustomSearchEngine,normalizeCustomSearchEngines,searchEngineOptions,searchIconRequests,cacheSearchIcon} from '../public/search.js';
import {SearchIcons} from '../engine/search-icons.js';
import {SiteIcons} from '../engine/site-icons.js';
const base={value:'custom-example',label:'Example',template:'https://example.com/search?q=[query]',shortcut:'ex'};
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQYQAAAAASUVORK5CYII=';
test('built-in search icons are bundled and custom icon URLs are optional and validated',()=>{
 const options=searchEngineOptions();assert.equal(options.filter(option=>option.engine&&option.icon?.startsWith('/assets/')).length,4);
 assert.deepEqual(validateCustomSearchEngine(base),{label:base.label,template:base.template,shortcut:base.shortcut});
 for(const iconUrl of ['javascript:alert(1)','file:///logo.png','https://user:pass@example.com/icon.png','bad'])assert.throws(()=>validateCustomSearchEngine({...base,iconUrl}));
 assert.equal(normalizeCustomSearchEngines([{...base,iconUrl:'https://example.com/icon.png'}])[0].iconUrl,'https://example.com/icon.png');
 assert.deepEqual(searchIconRequests([base]),[{id:base.value,url:'https://example.com/',iconUrl:''}]);
});
test('custom icons accept only small decoded PNGs and cannot survive a changed engine configuration',()=>{
 assert.equal(cacheSearchIcon([base],base.value,'data:image/svg+xml,<svg/>'),false);assert.equal(cacheSearchIcon([],base.value,png),false);
 assert.equal(cacheSearchIcon([base],base.value,png),true);assert.equal(searchEngineOptions([base]).find(option=>option.value===base.value).icon,png);
 assert.equal(cacheSearchIcon([base],base.value,png),false);assert.equal(searchEngineOptions([{...base,template:'https://example.com/find/[query]'}]).find(option=>option.value===base.value).icon,png);assert.equal(searchEngineOptions([{...base,iconUrl:'https://example.com/new.png'}]).find(option=>option.value===base.value).icon,null);
});
test('custom icon reconciliation deduplicates preferences and cancels removed or changed engines',async()=>{
 const requests=[],emitted=[];let fetches=0;
 const icons=new SiteIcons({fetch:async(url)=>{requests.push(url);fetches++;return {status:200,headers:[],bytes:new Uint8Array([1]).buffer};},decode:async()=>png,emit:(scope,url)=>emitted.push([scope.searchEngineId,url])});
 const manager=new SearchIcons(icons),entries=[{id:base.value,url:'https://example.com/',iconUrl:'https://example.com/logo.png'}];
 manager.reconcile(entries);manager.reconcile(entries);await new Promise(resolve=>setTimeout(resolve,20));
 assert.equal(fetches,1);assert.deepEqual(requests,['https://example.com/logo.png']);assert.equal(emitted.at(-1)[1],png);
 manager.reconcile([{...entries[0],iconUrl:'https://example.com/new.png'}]);await new Promise(resolve=>setTimeout(resolve,20));assert.equal(fetches,2);assert.equal(icons.pages.size,1);
 manager.reconcile([]);assert.equal(icons.pages.size,0);assert.equal(manager.scopes.size,0);manager.clear();
});
test('configured search icons never replace page-tab or other configured engine icons on the same origin',async()=>{
 const emitted=[],icons=new SiteIcons({fetch:async url=>({status:200,headers:[],bytes:new Uint8Array([url.includes('custom')?2:1]).buffer}),decode:async bytes=>new Uint8Array(bytes)[0]===2?'custom':'site',emit:(scope,value)=>emitted.push([scope,value])});
 const manager=new SearchIcons(icons);manager.reconcile([{id:base.value,url:'https://example.com/',iconUrl:'https://example.com/custom.png'}]);await new Promise(resolve=>setTimeout(resolve,20));
 const page={};icons.begin(page,'https://example.com/');assert.deepEqual(emitted.at(-1),[page,null]);icons.discover(page);await new Promise(resolve=>setTimeout(resolve,20));assert.deepEqual(emitted.at(-1),[page,'site']);
 const second={};icons.begin(second,'https://example.com/');assert.deepEqual(emitted.at(-1),[second,'site']);manager.reconcile([{id:base.value,url:'https://example.com/',iconUrl:'https://example.com/other.png'}]);assert.equal(emitted.at(-1)[1],null);manager.clear();icons.clear();
});
