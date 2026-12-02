import test from 'node:test';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {buildPageScrollingSource} from '../scripts/page-scrolling.mjs';
import {pageScrollingPreferences,normalizePageScrolling} from '../public/page-scrolling-preferences.js';
import {pageViewportScrolling} from '../standalone/page-scroll-lifecycle.js';
import {scrollTrackRadius,trackGeometry} from '../public/scroll-geometry.js';
import {createPageScrolling,websiteScrollCandidate} from '../public/page-scrolling.js';
import {ScrollArea} from '../public/scrolling.js';
import {migrateSettings,defaultSettings} from '../public/settings.js';
import {definitionsFor,isFavoritableSetting} from '../public/setting-definitions.js';

test('website scrollbars default off independently of interface scrollbars and preserve existing preferences',()=>{
 const settings=migrateSettings({appearance:{customScrollbars:false,accent:'#70bba0'},starredSettings:['appearance.theme','appearance.pageScrollbars']});
 assert.equal(defaultSettings().appearance.pageScrollbars,false);assert.equal(settings.appearance.pageScrollbars,false);
 assert.equal(settings.appearance.customScrollbars,false);assert.equal(settings.appearance.accent,'#70bba0');
 assert.deepEqual(settings.starredSettings,['appearance.theme','appearance.pageScrollbars']);
 const disabled=migrateSettings({...settings,appearance:{...settings.appearance,pageScrollbars:false}});
 assert.equal(disabled.appearance.pageScrollbars,false);
 const setting=definitionsFor(disabled).find(def=>def.id==='appearance.pageScrollbars');
 assert(isFavoritableSetting(setting));assert.deepEqual(setting.path,['appearance','pageScrollbars']);assert.match(setting.keywords,/websites/);
});

test('only the main website viewport inherits the app corner geometry when its document has square corners',()=>{
 const preferences=pageScrollingPreferences({radius:8});
 const main=pageViewportScrolling(preferences,true);
 const nested=pageViewportScrolling(preferences,false);
 assert.equal(main.viewportRadius,16);
 assert.equal(nested.viewportRadius,undefined);
 const square={},authored={borderTopRightRadius:'24px',borderBottomRightRadius:'20px'};
 const path=(style,look,offset)=>trackGeometry(500,500,scrollTrackRadius(style,500,500,look.viewportRadius),'y',offset).path;
 for(const offset of [-24,24]){
  assert.match(path(square,main,offset),/ A 9 9 /);
  assert.doesNotMatch(path(square,nested,offset),/ A /);
  assert.equal(path(authored,main,offset),path(authored,nested,offset));
 }
 assert.doesNotMatch(path(square,main,0),/ A /);
});
test('only safe visual preferences enter the page configuration',()=>{
 const config=pageScrollingPreferences({pageScrollbars:false,customScrollbars:true,elasticity:140,bouncebackStrength:160,motion:false,accent:'#70bba0',radius:16,tabAppearance:{title:'private'},shortcuts:{panic:'F8'}});
 assert.deepEqual(config,{enabled:false,elasticScrolling:true,elasticity:140,bouncebackStrength:160,motion:false,accent:'#70bba0',radius:16});
 assert.equal(normalizePageScrolling({accent:'url(https://invalid/)',elasticity:900,radius:-5}).accent,'#9b6dff');
 assert.equal(normalizePageScrolling({elasticity:900,radius:-5}).radius,0);
 assert.equal(normalizePageScrolling({elasticity:900}).elasticity,200);
 assert.equal(normalizePageScrolling(null).elasticity,100);assert.equal(normalizePageScrolling(null).bouncebackStrength,120);assert.equal(normalizePageScrolling({bouncebackStrength:900}).bouncebackStrength,200);assert.equal(normalizePageScrolling({bouncebackStrength:30}).bouncebackStrength,30);
 assert.equal(normalizePageScrolling(null).enabled,false);
});

class Element extends EventTarget{
 constructor(name='div'){super();this.nodeType=1;this.localName=name;this.namespaceURI='http://www.w3.org/1999/xhtml';this.children=[];this.attributes=new Map();this.isConnected=true;this.scrollHeight=100;this.clientHeight=100;this.scrollWidth=300;this.clientWidth=300;this.overflowY='visible';this.overflowX='visible';this.style={setProperty:(key,value)=>this.attributes.set(key,value)};}
 append(node){node.parentElement=this;node.isConnected=true;this.children.push(node);}
 remove(){this.isConnected=false;this.parentElement?.children.splice(this.parentElement.children.indexOf(this),1);}
 setAttribute(name,value){this.attributes.set(name,value);}
 getAttribute(name){return this.attributes.get(name)??null;}
 removeAttribute(name){this.attributes.delete(name);}
 contains(node){return node===this||this.children.some(child=>child.contains(node));}
 closest(selector){return this.ignored?this:null;}
}
function fixture({enabled=true}={}){
 const doc=new EventTarget(),win=new EventTarget(),html=new Element('html'),body=new Element('body'),head=new Element('head');html.append(head);html.append(body);
 const panel=new Element();panel.scrollHeight=800;panel.clientHeight=200;panel.overflowY='auto';body.append(panel);
 Object.assign(doc,{documentElement:html,body,head,scrollingElement:html,createElement:tag=>new Element(tag),querySelectorAll:()=>[],createTreeWalker(root){let current=root;return{nextNode(){const all=[root];const walk=node=>{for(const child of node.children){all.push(child);walk(child);}};walk(root);current=all[all.indexOf(current)+1]||null;return current;}};}});
 html.scrollHeight=600;
 const visualViewport=new EventTarget();win.visualViewport=visualViewport;
 const frames=new Map(),made=[],observers=[],media=new EventTarget();media.matches=false;let next=0,observer;
 Object.assign(win,{performance:{now:()=>0},requestAnimationFrame(fn){frames.set(++next,fn);return next;},cancelAnimationFrame(id){frames.delete(id);},matchMedia:()=>media,getComputedStyle:node=>node,MutationObserver:class{constructor(fn){this.fn=fn;observer=this;observers.push(this);}observe(){this.connected=true;}disconnect(){this.connected=false;}},ResizeObserver:class{constructor(fn){this.fn=fn;}observe(){}disconnect(){}}});
 const createArea=(node,manager)=>{const area={node,manager,layer:new Element(),updates:0,destroyed:false,cancelGesture(){this.cancelled=(this.cancelled||0)+1;},update(){this.updates++;return false;},destroy(){this.destroyed=true;this.layer.remove();},fallback(){this.failed=true;}};made.push(area);return area;};
 const controller=createPageScrolling({enabled},{document:doc,window:win,createArea,css:'.test{}'});
 const flush=()=>{const entries=[...frames.values()];frames.clear();for(const fn of entries)fn(10);};
 return{doc,win,visualViewport,html,head,body,panel,controller,frames,made,observers,media,flush,mutate:records=>observer.fn(records)};
}
test('the root is eligible, real nested overflow is detected and native editors remain untouched',()=>{
 const doc={scrollingElement:{clientHeight:100,scrollHeight:200}};assert(websiteScrollCandidate(doc.scrollingElement,doc,value=>value));
 doc.scrollingElement.scrollHeight=100;assert(!websiteScrollCandidate(doc.scrollingElement,doc,value=>value));
 const node=new Element();node.scrollHeight=500;node.overflowY='auto';assert(websiteScrollCandidate(node,doc,value=>value));
 node.overflowY='hidden';assert.equal(websiteScrollCandidate(node,doc,value=>value),false);
 node.scrollHeight=100;node.scrollWidth=600;node.overflowX='scroll';assert(websiteScrollCandidate(node,doc,value=>value));
 node.ignored=true;assert.equal(websiteScrollCandidate(node,doc,value=>value),false);
});
test('mounting, preference updates and repeated toggles keep one instance per page scroller',t=>{
 const f=fixture();t.after(()=>f.controller.destroy());f.flush();assert.equal(f.made.length,2);assert.equal(f.head.children.length,1);
 const root=f.made.find(area=>area.node===f.html);assert(root);assert.equal(root.manager.look.elasticity,100);assert.equal(f.html.getAttribute('data-void-native-elastic'),'on');
 f.controller.update({enabled:true,accent:'#70bba0',elasticity:180,bouncebackStrength:150,motion:false});f.flush();
 assert.equal(f.made.length,2);assert.equal(root.manager.look.elasticity,180);assert.equal(root.manager.look.bouncebackStrength,150);assert.equal(f.html.getAttribute('data-void-native-elastic'),'off');assert.equal(root.layer.style&&root.layer.attributes.get('--page-scroll-accent'),'#70bba0');assert(root.manager.reducedMotion());
 f.controller.update({enabled:false});assert(f.made.every(area=>area.destroyed));assert.equal(f.head.children.length,0);assert.equal(f.frames.size,0);assert.equal(f.html.getAttribute('data-void-page-scrollbars'),null);
 f.controller.update({enabled:true});f.flush();assert.equal(f.made.length,4);assert.equal(f.head.children.length,1);assert.equal(f.observers.filter(item=>item.connected).length,1);
});
test('new nested scrollers are discovered, removed ones are released, and ordinary scrolling does not rescan',t=>{
 const f=fixture();t.after(()=>f.controller.destroy());f.flush();
 const nested=new Element();nested.overflowY='auto';nested.scrollHeight=900;f.panel.append(nested);
 f.mutate([{type:'childList',target:f.panel,addedNodes:[nested]}]);f.flush();assert.equal(f.made.length,3);
 nested.remove();f.mutate([{type:'childList',target:f.panel,addedNodes:[]}]);f.flush();assert(f.made[2].destroyed);
 const count=f.made.length;f.win.dispatchEvent(new Event('scroll'));f.flush();assert.equal(f.made.length,count);assert.equal(f.frames.size,0);
});
test('website scroll discovery yields on long documents rather than blocking a complete frame',t=>{
 const f=fixture();t.after(()=>f.controller.destroy());for(let i=0;i<420;i++)f.body.append(new Element());
 f.mutate([{type:'childList',target:f.body,addedNodes:[...f.body.children]}]);f.flush();assert(f.frames.size>0);
 for(let i=0;i<10&&f.frames.size;i++)f.flush();assert.equal(f.frames.size,0);assert.equal(f.made.length,2);
});
test('pagehide releases overlays and pageshow recreates them; destroy cannot be restarted',()=>{
 const f=fixture();f.flush();f.win.dispatchEvent(new Event('pagehide'));assert(f.made.every(area=>area.destroyed));assert.equal(f.head.children.length,0);
 f.win.dispatchEvent(new Event('pageshow'));f.flush();assert.equal(f.head.children.length,1);assert.equal(f.made.length,4);
 f.controller.destroy();f.controller.update({enabled:true});f.win.dispatchEvent(new Event('pageshow'));assert.equal(f.head.children.length,0);assert.equal(f.frames.size,0);
});
test('document scrolling uses actual client dimensions and honors body overflow locking',t=>{
 const saved={innerHeight:globalThis.innerHeight,innerWidth:globalThis.innerWidth,getComputedStyle:globalThis.getComputedStyle};Object.assign(globalThis,{innerHeight:700,innerWidth:1200,getComputedStyle:node=>node});t.after(()=>Object.assign(globalThis,saved));
 const body={overflowY:'visible',overflowX:'visible'},node={scrollHeight:2700,scrollTop:120,clientHeight:685,clientWidth:1185,ownerDocument:{body}};
 const area=Object.assign(Object.create(ScrollArea.prototype),{node,win:globalThis,root:true,offset:0});
 assert.equal(area.viewport(),685);assert.equal(area.viewport('x'),1185);assert.deepEqual(area.scrollState(),{position:120,maximum:2015,minimum:0,overscroll:0});assert(area.overflow({overflowY:'visible'}));
 body.overflowY='hidden';assert.equal(area.overflow({overflowY:'visible'}),false);assert(area.overflow({overflowY:'auto'}));
});
test('the sandbox bootstrap is bundled without external module dependencies and parses as an expression',async()=>{
 const source=await buildPageScrollingSource(process.cwd());parse('const install='+source,{sourceType:'module',ecmaVersion:'latest'});
 assert(source.includes('data-void-page-scrollbars'));assert(source.includes('scrollbar-thumb'));assert(!/\bimport\s*(?:\(|['"{])/.test(source));
});


test('website recovery listeners are active once and are removed across scrollbar toggles',t=>{
 const f=fixture();t.after(()=>f.controller.destroy());f.flush();f.win.dispatchEvent(new Event('blur'));
 assert(f.made.every(area=>area.cancelled===1));
 f.controller.update({enabled:false});f.win.dispatchEvent(new Event('blur'));assert(f.made.every(area=>area.cancelled===1));
 f.controller.update({enabled:true});f.flush();f.win.dispatchEvent(new Event('blur'));
 assert.equal(f.made.length,4);assert(f.made.every(area=>area.cancelled===1));
});
test('disabled website scrolling leaves page styles and scroll handlers alone',t=>{
 const f=fixture({enabled:false});t.after(()=>f.controller.destroy());f.flush();assert.equal(f.made.length,0);assert.equal(f.head.children.length,0);assert.equal(f.frames.size,0);assert.equal(f.html.getAttribute('data-void-page-scrollbars'),null);
});
test('visual viewport and orientation changes schedule fresh geometry, then stop on disable',t=>{
 const f=fixture();t.after(()=>f.controller.destroy());f.flush();f.visualViewport.dispatchEvent(new Event('resize'));assert.equal(f.frames.size,1);f.flush();f.win.dispatchEvent(new Event('orientationchange'));assert.equal(f.frames.size,1);f.flush();
 f.controller.update({enabled:false});f.visualViewport.dispatchEvent(new Event('scroll'));f.visualViewport.dispatchEvent(new Event('resize'));assert.equal(f.frames.size,0);
});
test('site-owned hidden scrollbars or accessible custom scrollbar controls are not replaced',()=>{
 const doc={scrollingElement:{}};const node=new Element();node.scrollHeight=800;node.overflowY='auto';node.scrollbarWidth='none';assert.equal(websiteScrollCandidate(node,doc,value=>value),false);
 node.scrollbarWidth='auto';node.querySelector=()=>({role:'scrollbar'});assert.equal(websiteScrollCandidate(node,doc,value=>value),false);
});
