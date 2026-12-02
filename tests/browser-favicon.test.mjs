import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {defaultFaviconLinks,setLogoAppearance} from '../public/branding.js';
import {logoVariants} from '../public/logo-variants.js';
import {tabIcon,applyTabAppearance,watchTabColorScheme} from '../public/tab-identity.js';

const variant=value=>logoVariants.find(item=>item.value===value);
const appearance={preset:'default',title:'VOID III',icon:'default'};

test('default favicon uses black in light/unknown mode and white in dark mode independently of app theme',t=>{
 const previous={document:globalThis.document,matchMedia:globalThis.matchMedia};
 t.after(()=>{setLogoAppearance({logo:'auto'});for(const [key,value] of Object.entries(previous))if(value===undefined)delete globalThis[key];else globalThis[key]=value;});
 for(const dark of [false,true])for(const theme of ['purple','midnight','light'])for(const logo of ['auto','white','black','light-purple','dark-purple']){
  globalThis.document={documentElement:{dataset:{theme}}};globalThis.matchMedia=query=>{assert.equal(query,'(prefers-color-scheme: dark)');return {matches:dark};};
  setLogoAppearance({logo});const expected=variant(dark?'white':'black'),links=defaultFaviconLinks();
  assert.equal(tabIcon(appearance),expected.favicon);assert.deepEqual(links,[...expected.pngs,{href:expected.favicon,type:'image/svg+xml',sizes:'any'}]);
 }
 for(const query of [undefined,()=>{throw new Error('Unavailable');}]){
  globalThis.matchMedia=query;assert.equal(tabIcon(appearance),variant('black').favicon);assert.doesNotThrow(()=>watchTabColorScheme()());
 }
});

test('live preference changes update actual favicon links and preview without changing titles or cloaked icons',t=>{
 const saved={document:globalThis.document,matchMedia:globalThis.matchMedia},links=[],listeners=new Set(),preview={src:''};
 const media={matches:false,addEventListener(type,listener){assert.equal(type,'change');listeners.add(listener);},removeEventListener(type,listener){listeners.delete(listener);}};
 const doc={documentElement:{dataset:{theme:'purple'}},baseURI:'file:///VOID-III.html',title:'',querySelector:selector=>selector==='.host-tab-preview img'?preview:null,querySelectorAll:selector=>selector==='link[rel~="icon"]'?[...links]:[],createElement:()=>({remove(){links.splice(links.indexOf(this),1);}}),head:{append:link=>links.push(link)}};
 globalThis.document=doc;globalThis.matchMedia=()=>media;
 const stop=watchTabColorScheme();t.after(()=>{stop();for(const [key,value] of Object.entries(saved))if(value===undefined)delete globalThis[key];else globalThis[key]=value;});
 const change=dark=>{media.matches=dark;for(const listener of listeners)listener({matches:dark});};
 applyTabAppearance(appearance);assert.equal(links.length,4);assert.equal(links.at(-1).href,variant('black').favicon);assert.equal(doc.title,'VOID III');
 change(true);assert.equal(links.length,4);assert.equal(links.at(-1).href,variant('white').favicon);assert.equal(preview.src,variant('white').favicon);assert.equal(doc.title,'VOID III');
 const unchanged=[...links];change(true);assert.deepEqual(links,unchanged);
 change(false);assert.equal(links.length,4);assert.equal(links.at(-1).href,variant('black').favicon);
 applyTabAppearance({preset:'google',title:'Google',icon:'google'});const cloaked=[...links];change(true);assert.equal(links.length,1);assert.deepEqual(links,cloaked);assert.equal(doc.title,'Google');
 const upload='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQYQAAAAASUVORK5CYII=';
 applyTabAppearance({preset:'custom',title:'Custom title',icon:'upload',upload});change(false);assert.equal(links.length,1);assert.equal(links[0].href,upload);assert.equal(doc.title,'Custom title');
 applyTabAppearance(appearance);assert.equal(links.length,4);assert.equal(links.at(-1).href,variant('black').favicon);stop();assert.equal(listeners.size,0);
});

test('legacy color-scheme listeners can update the favicon and release their subscription',t=>{
 const saved={document:globalThis.document,matchMedia:globalThis.matchMedia},listeners=new Set();
 const media={matches:false,addListener:listener=>listeners.add(listener),removeListener:listener=>listeners.delete(listener)};
 globalThis.matchMedia=()=>media;
 // The actual document update is exercised above; this checks older API ownership.
 const stop=watchTabColorScheme();assert.equal(listeners.size,1);stop();assert.equal(listeners.size,0);
 t.after(()=>{for(const [key,value] of Object.entries(saved))if(value===undefined)delete globalThis[key];else globalThis[key]=value;});
});

test('the file declares an embedded-build-compatible black fallback and a dark-mode white favicon before startup',async()=>{
 const html=await readFile('public/index.html','utf8');
 assert.match(html,/<link rel="icon" type="image\/svg\+xml" sizes="any" href="\/assets\/void-favicon-black.svg">/);
 assert.match(html,/<link rel="icon"[^>]*media="\(prefers-color-scheme: dark\)"[^>]*href="\/assets\/void-favicon-white.svg">/);
});
