import {findImportedFont} from '../font-library.js';
import {loadGoogleFontSubset} from '../google-font-subsets.js';

const concurrency=3,cacheLimit=18;
const sampleMessage={loading:'Loading preview…',unavailable:'Preview unavailable'};
const bundledLatin=text=>!/[^\u0000-\u00ff]/u.test(text);

async function prepare(font,entry,text,signal){
 if(entry&&!entry.imported&&bundledLatin(text)){
  const family='"'+font.name+'"';
  if((await document.fonts.load('400 18px '+family,text)).length)return {family,weight:400,faces:[],covers:bundledLatin};
 }
 const family='VOID-Catalog-'+font.id+(entry?.imported?'-local':'');
 if(entry?.imported){
  const stored=await findImportedFont(entry.value);
  if(stored){
   const face=await new FontFace(family,stored.bytes,{weight:stored.weight||'400'}).load();
   return {family,weight:400,faces:[face],covers:()=>true};
  }
 }
 return {family,...await loadGoogleFontSubset(font,family,text,signal)};
}

export function inlineFontPreviews(list,{sampleText,registered}){
 const visible=new Set(),cache=new Map(),jobs=new Map();
 let rows=[],timer,textTimer,closed=false;
 const observer=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(entry.isIntersecting&&list.contains(entry.target))visible.add(entry.target);
   else visible.delete(entry.target);
  }
  schedule();
 },{root:list,rootMargin:'96px 0px'});

 function paint(sample,state,text,result){
  if(sample.dataset.previewState!==state){
   sample.dataset.previewState=state;
   sample.replaceChildren();
   if(state!=='ready'){
    const note=document.createElement('span');
    note.className='font-preview-note';note.textContent=sampleMessage[state]||'';
    sample.append(note);
   }
  }
  sample.style.fontFamily=result?.family||'';
  sample.style.fontWeight=result?.weight||'';
  if(state==='ready'&&sample.textContent!==text)sample.textContent=text;
 }
 function schedule(delay=65){
  clearTimeout(timer);
  if(!closed)timer=setTimeout(reconcile,delay);
 }
 function drop(key){
  for(const face of cache.get(key)?.result?.faces||[])document.fonts.delete(face);
  cache.delete(key);
 }
 function reconcile(){
  if(closed||textTimer)return;
  const text=sampleText(),targets=new Set();
  const pending=[];
  for(const {row,font,sample} of rows){
   if(!visible.has(row)){paint(sample,'idle',text);continue;}
   const entry=registered(font),key=entry?.value||font.id;
   const cached=cache.get(key);
   targets.add(key);
   if(cached?.result?.covers(text)||cached?.failed===text){
    cache.delete(key);cache.set(key,cached);
    paint(sample,cached.result?'ready':'unavailable',text,cached.result);
   }else{
    paint(sample,'loading',text);
    pending.push({font,entry,key,text});
   }
  }
  for(const [key,job] of jobs)if(!targets.has(key)||job.text!==text)job.controller.abort();
  for(const {font,entry,key,text} of pending){
   if(jobs.size>=concurrency)break;
   if(jobs.has(key))continue;
   const controller=new AbortController();
   jobs.set(key,{controller,text});
   const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]);
   void prepare(font,entry,text,signal).then(result=>{
    if(controller.signal.aborted||closed)return;
    drop(key);
    for(const face of result.faces)document.fonts.add(face);
    cache.set(key,{result});
   },()=>{
    if(!controller.signal.aborted&&!closed){drop(key);cache.set(key,{failed:text});}
   }).finally(()=>{jobs.delete(key);schedule(0);});
  }
  for(const key of cache.keys())if(cache.size>cacheLimit&&!targets.has(key))drop(key);
 }
 return {
  observe(next){
   observer.disconnect();observer.takeRecords();visible.clear();rows=next;
   for(const {row,sample} of rows){paint(sample,'idle','');observer.observe(row);}
   schedule();
  },
  textChanged(){
   clearTimeout(textTimer);
   textTimer=setTimeout(()=>{textTimer=null;reconcile();},180);
   for(const {sample} of rows)paint(sample,'idle','');
   for(const {controller} of jobs.values())controller.abort();
  },
  refresh(){schedule();},
  destroy(){
   closed=true;clearTimeout(timer);clearTimeout(textTimer);observer.disconnect();rows=[];visible.clear();
   for(const {controller} of jobs.values())controller.abort();
   for(const key of cache.keys())drop(key);
  },
 };
}
