const DB='void-iii:fonts:v1',STORE='fonts';
export const fontLimits=Object.freeze({file:8*1024*1024,catalogFile:64*1024*1024,total:96*1024*1024,count:20});
export const importedFontId=value=>typeof value==='string'&&/^custom-font-[a-f0-9]{64}$/.test(value);
export const importedFonts=new Map();
const listeners=new Set();
export const fontEvents={addEventListener:(_type,fn)=>listeners.add(fn),removeEventListener:(_type,fn)=>listeners.delete(fn)};
let sharing;
const faces=new Map(),pending=new Map(),revisions=new Map();let connection,opening,epoch=0,selected=new Set();
const meta=record=>({value:record.id,label:record.name,family:`"VOID-${record.id}", system-ui, sans-serif`,size:record.size,format:record.format,created:record.created,source:record.source,catalogId:record.catalogId,weight:record.weight,imported:true});
const validRecord=record=>record&&importedFontId(record.id)&&typeof record.name==='string'&&record.name.length<=100&&record.bytes instanceof ArrayBuffer&&record.size===record.bytes.byteLength&&record.size<=(record.source==='google-fonts'?fontLimits.catalogFile:fontLimits.file)&&['woff','woff2','ttf','otf'].includes(record.format);
function changed(){for(const fn of [...listeners])fn();}
function database(){
 if(connection)return Promise.resolve(connection);if(opening)return opening;
 opening=new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB)return reject(new Error('This browser cannot save imported fonts here.'));
  const request=indexedDB.open(DB,1);let finished=false;
  const timer=setTimeout(()=>fail(),4000);
  const fail=()=>{if(finished)return;finished=true;clearTimeout(timer);reject(new Error('Font storage is unavailable. Close other font managers and try again.'));};
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE,{keyPath:'id'});};
  request.onerror=request.onblocked=fail;
  request.onsuccess=()=>{clearTimeout(timer);if(finished){request.result.close();return;}finished=true;connection=request.result;connection.onversionchange=()=>{connection.close();connection=null;};resolve(connection);};
 }).finally(()=>{opening=null;});return opening;
}
function transaction(db,mode,run){return new Promise((resolve,reject)=>{
 const tx=db.transaction(STORE,mode);let result,failure;
 tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(failure||new Error('Unable to save fonts. Browser storage may be full or unavailable.'));
 try{run(tx.objectStore(STORE),value=>{result=value;},message=>{failure=new Error(message);tx.abort();});}catch(error){failure=error;tx.abort();}
 });}
export async function listImportedFonts(){
 const db=await database();const entries=await transaction(db,'readonly',(store,done)=>{
  const result=[],request=store.openCursor();request.onsuccess=()=>{const cursor=request.result;if(cursor){if(validRecord(cursor.value))result.push(meta(cursor.value));cursor.continue();}else done(result);};
 });
 importedFonts.clear();for(const entry of entries)importedFonts.set(entry.value,entry);changed();return entries;
}
export async function findImportedFont(id){
 if(!importedFontId(id))return null;
 const db=await database();return transaction(db,'readonly',(store,done)=>{const q=store.get(id);q.onsuccess=()=>done(validRecord(q.result)?q.result:null);});
}
export function validateFontBytes(name,bytes,maxBytes=fontLimits.file){
 const extension=name.split('.').at(-1).toLowerCase(),view=new Uint8Array(bytes);
 if(!['woff2','woff','ttf','otf'].includes(extension))throw new Error('Choose a WOFF2, WOFF, TTF or OTF font.');
 if(!view.byteLength||view.byteLength>maxBytes)throw new Error(`Choose a font no larger than ${maxBytes/1024/1024} MB.`);
 const signature=Array.from(view.subarray(0,4)),tag=String.fromCharCode(...signature);
 const sfnt=tag==='OTTO'||tag==='true'||signature.join(',')==='0,1,0,0';
 const valid={woff2:tag==='wOF2',woff:tag==='wOFF',otf:sfnt,ttf:sfnt}[extension];
 if(!valid||view.byteLength<44)throw new Error('This file does not contain a supported font.');return extension;
}
export async function importFont(file){
 return saveFont(file);
}
export async function installCatalogFont(font,bytes){
 return saveFont({name:font.file,size:bytes.byteLength,arrayBuffer:()=>bytes},
  {name:font.name,source:'google-fonts',catalogId:font.id,weight:font.weight});
}
export const installedCatalogFont=id=>[...importedFonts.values()].find(font=>font.catalogId===id);

async function saveFont(file,catalog){

 const maxBytes=catalog?fontLimits.catalogFile:fontLimits.file;
 if(!file||file.size>maxBytes)throw new Error(`Choose a font no larger than ${maxBytes/1024/1024} MB.`);
 const bytes=await file.arrayBuffer(),format=validateFontBytes(file.name,bytes,maxBytes);
 if(!globalThis.FontFace||!globalThis.crypto?.subtle)throw new Error('This browser cannot validate local fonts here.');
 try{await new FontFace('VOID-validation',bytes,{weight:catalog?.weight||'400'}).load();}catch{throw new Error('The browser could not read this font. Choose a valid font file.');}
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const record={id:'custom-font-'+hash,name:file.name.replace(/\.(woff2?|ttf|otf)$/i,'').slice(0,100)||'Imported font',bytes,size:bytes.byteLength,format,created:Date.now(),...catalog};
 const db=await database();const saved=await transaction(db,'readwrite',(store,done,fail)=>{
  let count=0,total=0;
  const request=store.openCursor();
  request.onsuccess=()=>{
   const cursor=request.result;
   if(cursor){
    const existing=cursor.value;
    if(validRecord(existing)){
     if(existing.id===record.id||catalog&&existing.catalogId===catalog.catalogId){
      if(catalog&&!existing.catalogId)cursor.update(Object.assign(existing,catalog));
      done(existing);return;
     }
     count++;total+=existing.size;
    }
    cursor.continue();return;
   }
   if(count>=fontLimits.count||total+record.size>fontLimits.total){
    fail('Font storage limit reached. Delete an imported font before adding another.');return;
   }
   store.put(record);done(record);
  };
 });importedFonts.set(saved.id,meta(saved));changed();sharing?.send(saved.id);return meta(saved);
}
export async function loadImportedFont(id){
 if(!importedFontId(id))return false;
 if(faces.has(id)){const face=faces.get(id);faces.delete(id);faces.set(id,face);return true;}
 if(pending.has(id))return pending.get(id);
 const generation=epoch,revision=revisions.get(id)||0;
 const task=(async()=>{
  const record=await findImportedFont(id);if(!record)return false;
  const face=await new FontFace('VOID-'+id,record.bytes,{weight:record.weight||'400'}).load();if(generation!==epoch||revision!==(revisions.get(id)||0))return false;document.fonts.add(face);
  faces.set(id,face);importedFonts.set(id,meta(record));
  for(const [key,value] of faces)if(faces.size>selected.size+3&&!selected.has(key)){document.fonts.delete(value);faces.delete(key);}
  changed();return true;
 })();pending.set(id,task);try{return await task;}finally{pending.delete(id);revisions.delete(id);}
}
export function keepSelectedFonts(ids){selected=new Set(ids.filter(importedFontId));}
export async function deleteImportedFont(id){
 if(!importedFontId(id))throw new Error('Built-in fonts cannot be deleted.');
 const db=await database();await transaction(db,'readwrite',(store)=>store.delete(id));
 if(pending.has(id))revisions.set(id,(revisions.get(id)||0)+1);
 // A pending preview must finish before its registered face can be released.
 try{await pending.get(id);}catch{}
 if(faces.has(id))document.fonts.delete(faces.get(id));faces.delete(id);importedFonts.delete(id);changed();sharing?.send(id);
}
export function releaseFonts(){epoch++;connection?.close();connection=null;for(const face of faces.values())document.fonts.delete(face);faces.clear();selected.clear();}

export function initializeFontSharing(enabled){
 if(sharing)return()=>{};
 let channel;
 try{channel=new BroadcastChannel('void-iii:font-catalog:v1');}catch{return()=>{};}
 const listener=async event=>{
  if(!enabled()||event.data?.type!=='changed'||!importedFontId(event.data.id))return;
  const id=event.data.id;
  try{
   const record=await findImportedFont(id);if(!enabled())return;
   if(record){importedFonts.set(id,meta(record));if(selected.has(id))await loadImportedFont(id);}
   else{if(pending.has(id))revisions.set(id,(revisions.get(id)||0)+1);importedFonts.delete(id);if(faces.has(id))document.fonts.delete(faces.get(id));faces.delete(id);}
   changed();
  }catch{}
 };
 channel.addEventListener('message',listener);
 sharing={send(id){if(enabled())channel.postMessage({type:'changed',id});}};
 return()=>{channel.removeEventListener('message',listener);channel.close();sharing=null;};
}

// Recovery merges by content hash without deleting other installed fonts.
export async function snapshotFonts(){
 return transaction(await database(),'readonly',(store,done)=>{
  const q=store.getAll();q.onsuccess=()=>done(q.result.filter(validRecord));
 });
}
export async function restoreFonts(records){
 if(!Array.isArray(records)||records.length>fontLimits.count||!records.every(validRecord))throw Error('Invalid font backup.');
 for(const record of records){
  validateFontBytes('font.'+record.format,record.bytes,fontLimits.catalogFile);
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',record.bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if(record.id!=='custom-font-'+hash)throw Error('Font checksum failed.');
 }
 await transaction(await database(),'readwrite',(store,done,fail)=>{
  const q=store.getAll();q.onsuccess=()=>{
   const all=new Map(q.result.map(r=>[r.id,r]));
   for(const item of records)if(!all.has(item.id)){all.set(item.id,item);store.add(item);}
   if(all.size>fontLimits.count||[...all.values()].reduce((n,r)=>n+r.size,0)>fontLimits.total)fail('Font storage limit exceeded.');
  };
 });
}
