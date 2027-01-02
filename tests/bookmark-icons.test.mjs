import test from 'node:test';
import assert from 'node:assert/strict';
import {Bookmarks,normalizeBookmarks,bookmarkIconSource,bookmarkDestination} from '../public/bookmarks.js';
import {BookmarkIcons} from '../engine/bookmark-icons.js';
import {SiteIcons} from '../engine/site-icons.js';
import {defaultSettings} from '../public/settings.js';
import {validateProfile} from '../public/profile.js';
import {storage} from '../public/persistence.js';

const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQYQAAAAASUVORK5CYII=';
const wait=()=>new Promise(resolve=>setTimeout(resolve,25));
function fixture(t){
 const previous=globalThis.localStorage,map=new Map();storage.remove('bookmarks');
 globalThis.localStorage={getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};
 t.after(()=>{storage.remove('bookmarks');if(previous===undefined)delete globalThis.localStorage;else globalThis.localStorage=previous;});
 return new Bookmarks();
}
test('bookmark addresses infer HTTPS only for websites and retain explicit protocols and URL components',()=>{
 for(const [input,expected] of [
  ['example.com','https://example.com/'],[' www.example.com/docs?q=a%20b#part ','https://www.example.com/docs?q=a%20b#part'],
  ['example.com:8443/path','https://example.com:8443/path'],['//example.org/path','https://example.org/path'],
  ['http://example.com/path?q=x#part','http://example.com/path?q=x#part'],['https://example.com/a b','https://example.com/a%20b'],
  ['https:/example.com','https://example.com/'],['пример.рф/path','https://xn--e1afmkfd.xn--p1ai/path'],
 ])assert.equal(bookmarkDestination(input),expected);
 for(const input of ['',null,{},'words to search','/relative/path','javascript:alert(1)','data:text/html,hello','file:///tmp/test','ftp://example.com','https://user:pass@example.com','user:pass@example.com','https://bad host.invalid','example.com:99999','https://[bad'])assert.equal(bookmarkDestination(input),null,String(input));
});
test('bare bookmark addresses normalize consistently during add, edit, duplicate lookup and persistence',t=>{
 const bookmarks=fixture(t),first=bookmarks.add('example.com/path','Example',{autoIcon:false});assert.equal(first.url,'https://example.com/path');
 assert.equal(bookmarks.find('example.com/path').id,first.id);assert.equal(bookmarks.add('https://example.com/path','Duplicate').id,first.id);assert.equal(bookmarks.items.length,1);
 const second=bookmarks.add('example.org','Other');assert.throws(()=>bookmarks.edit(second.id,{url:'example.com/path'}),/already uses/);
 bookmarks.edit(first.id,{url:'www.example.com/new?q=test#section'});assert.equal(bookmarks.items[0].url,'https://www.example.com/new?q=test#section');assert.equal(bookmarks.items[0].autoIcon,false);assert.deepEqual(new Bookmarks().items,bookmarks.items);
 assert.throws(()=>bookmarks.add('javascript:alert(1)','Invalid'));assert.throws(()=>bookmarks.edit(first.id,{url:'data:text/html,hi'}));
});

test('existing bookmarks default to detected icons while opting out uses only the bookmark glyph',async()=>{
 const items=normalizeBookmarks([{id:'a',url:'https://example.com',iconData:png},{id:'b',url:'https://example.org',autoIcon:false,iconData:png,detectedIcon:png}]);
 assert.equal(items[0].autoIcon,true);assert.equal(bookmarkIconSource(items[0]),png);assert.equal(bookmarkIconSource(items[1]),null);assert.equal(items[1].iconData,png);
 const previous=globalThis.document;globalThis.document={createElement:()=>({})};
 let bookmarkIcon;try{({bookmarkIcon}=await import('../public/bookmark-view.js'));}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
 assert.match(bookmarkIcon(items[0]),/<img/);assert.doesNotMatch(bookmarkIcon(items[1]),/<img/);assert.match(bookmarkIcon(items[1]),/<svg/);
});
test('bookmark detection, opt-out and re-enable preserve order, icon data and profile persistence',t=>{
 const bookmarks=fixture(t),a=bookmarks.add('https://example.com/','First'),b=bookmarks.add('https://example.org/','Second');
 assert.equal(a.autoIcon,true);assert.deepEqual(bookmarks.iconRequests(),[{id:a.id,url:a.url},{id:b.id,url:b.url}]);
 assert(bookmarks.cacheIcon(a.id,a.url,png));assert.equal(bookmarkIconSource(bookmarks.items[0]),png);
 bookmarks.edit(a.id,{url:a.url,autoIcon:false});assert.equal(bookmarkIconSource(bookmarks.items[0]),null);assert.equal(bookmarks.items[0].detectedIcon,png);
 assert.deepEqual(bookmarks.iconRequests(),[{id:b.id,url:b.url}]);assert.equal(new Bookmarks().items[0].autoIcon,false);
 const profile=validateProfile({application:'VOID III',version:1,settings:defaultSettings(),bookmarks:bookmarks.items});assert.deepEqual(profile.bookmarks,bookmarks.items);
 bookmarks.edit(a.id,{url:a.url,autoIcon:true});assert.equal(bookmarkIconSource(bookmarks.items[0]),png);assert.deepEqual(bookmarks.items.map(item=>item.id),[a.id,b.id]);
});
test('late, unsafe and disabled icon responses cannot replace a different destination or custom icon',t=>{
 const bookmarks=fixture(t),a=bookmarks.add('https://example.com/','First');
 assert.equal(bookmarks.cacheIcon(a.id,a.url,'data:image/svg+xml,<svg/>'),false);assert.equal(bookmarks.cacheIcon('missing',a.url,png),false);
 assert(bookmarks.cacheIcon(a.id,a.url,png));bookmarks.edit(a.id,{url:'https://example.org/'});assert.equal(bookmarks.items[0].detectedIcon,undefined);
 assert.equal(bookmarks.cacheIcon(a.id,a.url,png),false);bookmarks.edit(a.id,{url:'https://example.org/',autoIcon:false});assert.equal(bookmarks.cacheIcon(a.id,'https://example.org/',png),false);
 bookmarks.edit(a.id,{url:'https://example.org/',autoIcon:true,iconUrl:'https://example.org/custom.png'});assert.equal(bookmarks.cacheIcon(a.id,'https://example.org/',png),false);assert.deepEqual(bookmarks.iconRequests(),[]);
 assert.equal(bookmarkIconSource(bookmarks.items[0]),'https://example.org/custom.png');
});
test('detected icon caches remain usable in memory when browser storage is unavailable',t=>{
 const bookmarks=fixture(t),a=bookmarks.add('https://example.com/','First');
 globalThis.localStorage.setItem=()=>{throw new Error('Storage denied');};
 assert.equal(bookmarks.cacheIcon(a.id,a.url,png),true);assert.equal(new Bookmarks().items[0].detectedIcon,png);
});
test('icons discovered during browsing update matching bookmarks without replacing manual or disabled icons',t=>{
 const bookmarks=fixture(t),a=bookmarks.add('https://example.com/','First'),b=bookmarks.add('https://example.com/other','Second',{autoIcon:false}),c=bookmarks.add('https://example.com/custom','Custom',{iconUrl:'https://example.com/custom.png'});
 assert(bookmarks.cachePageIcon('https://example.com/page',png));assert.equal(bookmarks.items[0].detectedIcon,png);assert.equal(bookmarks.items[1].detectedIcon,undefined);assert.equal(bookmarks.items[2].iconUrl,c.iconUrl);assert.equal(bookmarks.cachePageIcon('https://example.com/',png),false);
 assert.deepEqual(bookmarks.items.map(item=>item.id),[a.id,b.id,c.id]);
});
test('automatic favicon requests share the site loader and cancel when a bookmark is removed',async t=>{
 const calls=[],emitted=[];let finish;
 const icons=new SiteIcons({fetch:async(url,{signal})=>{calls.push({url,signal});await new Promise(resolve=>finish=resolve);return {status:200,bytes:new Uint8Array([1]),headers:[]};},decode:async()=>png,emit:(scope,value)=>emitted.push([scope.bookmarkId,value])});
 const manager=new BookmarkIcons(icons);t.after(()=>{manager.clear();icons.clear();});
 const entries=[{id:'a',url:'https://example.com/a'},{id:'b',url:'https://example.com/b'}];manager.reconcile(entries);manager.reconcile(entries);await wait();
 assert.equal(calls.length,1);assert.equal(calls[0].url,'https://example.com/favicon.ico');manager.reconcile([entries[1]]);assert.equal(calls[0].signal.aborted,false);
 finish();await wait();assert(!emitted.some(([id,value])=>id==='a'&&value===png));assert(emitted.some(([id,value])=>id==='b'&&value===png));manager.reconcile([]);assert.equal(icons.pages.size,0);assert.equal(manager.scopes.size,0);
});
test('cached page icons satisfy bookmarks without another network request or lingering consumer',t=>{
 const bookmarks=fixture(t),a=bookmarks.add('https://example.com/','First');let calls=0,manager;
 const icons=new SiteIcons({fetch:async()=>{calls++;throw new Error('Unexpected request');},emit:(scope,value)=>{if(bookmarks.cacheIcon(scope.bookmarkId,scope.url,value))manager.reconcile(bookmarks.iconRequests());}});
 icons.cache.set('https://example.com',{source:'https://example.com/site.svg',data:png,time:Date.now()});manager=new BookmarkIcons(icons);t.after(()=>{manager.clear();icons.clear();});
 manager.reconcile(bookmarks.iconRequests());assert.equal(calls,0);assert.equal(bookmarks.items[0].detectedIcon,png);assert.equal(manager.scopes.size,0);assert.equal(icons.pages.size,0);assert.deepEqual(bookmarks.iconRequests(),[]);
});
test('invalid destinations are ignored and rejected favicon requests stay bounded',async t=>{
 let calls=0;const emitted=[],icons=new SiteIcons({validate:url=>!url.includes('localhost'),fetch:async()=>{calls++;return {status:429,bytes:new Uint8Array(),headers:[]};},emit:(_,value)=>emitted.push(value)}),manager=new BookmarkIcons(icons);t.after(()=>{manager.clear();icons.clear();});
 manager.reconcile([{id:'bad',url:'javascript:alert(1)'},{id:'credentials',url:'https://user:pass@example.com/'},{id:'local',url:'http://localhost/'},{id:'<unsafe>',url:'https://example.com/'},{id:'good',url:'https://example.com/'}]);await wait();
 manager.reconcile([{id:'good',url:'https://example.com/'}]);await wait();assert.equal(calls,1);assert.deepEqual(emitted,[null]);assert.equal(manager.scopes.size,1);
});
test('background icon refresh skips Example Domain homepage without changing saved bookmarks',t=>{
 const b=fixture(t),home=b.add('https://example.com/','Example'),other=b.add('https://example.com.other.org/','Other');
 assert.deepEqual(b.iconRequests({background:true}),[{id:other.id,url:other.url}]);
 assert.equal(b.iconRequests()[0].id,home.id);
 assert.ok(b.cachePageIcon(home.url,png));
});
