import {bytes,digest} from './update-protocol.js';
import {snapshotFonts,restoreFonts,fontLimits} from './font-library.js';
import {settings,migrateSettings} from './settings.js';
import {storage,recoverInterruptedRestore} from './persistence.js';
import {normalizeBookmarks} from './bookmarks.js';
import {VERSION} from './version.js';

const magic=bytes('VOID-BACKUP-1\n'),maxMeta=12*1024*1024;
const fail=()=>{throw Error('Invalid recovery file or password.');};
async function derive(password,salt){
 if(typeof password!=='string'||password.length<12)throw Error('Use at least 12 characters.');
 const base=await crypto.subtle.importKey('raw',bytes(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function seal(snapshot,password){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const meta=bytes(JSON.stringify({...snapshot,fonts:snapshot.fonts.map(({bytes,...item})=>item)}));
 if(meta.length>maxMeta)throw Error('Settings backup too large.');
 const length=new DataView(new ArrayBuffer(4));length.setUint32(0,meta.length);
 const plain=await new Blob([length,meta,...snapshot.fonts.map(f=>f.bytes)]).arrayBuffer();
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic},await derive(password,salt),plain);
 return new Blob([magic,salt,iv,encrypted],{type:'application/octet-stream'});
}
export async function unseal(file,password){
 if(file.size>fontLimits.total+maxMeta+128)fail();
 const data=new Uint8Array(await file.arrayBuffer()),i=magic.length;
 if(magic.some((x,j)=>data[j]!==x))fail();
 const key=await derive(password,data.slice(i,i+16));
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(i+16,i+28),additionalData:magic},key,data.subarray(i+28)).catch(fail);
 const length=new DataView(plain).getUint32(0);
 if(length>maxMeta)fail();
 const snapshot=JSON.parse(new TextDecoder().decode(new Uint8Array(plain,4,length)));
 let pos=4+length;
 for(const f of snapshot.fonts){
  if(!Number.isSafeInteger(f.size)||f.size<=0||f.size>fontLimits.catalogFile)fail();
  f.bytes=plain.slice(pos,pos+f.size);pos+=f.size;
 }
 if(pos!==plain.byteLength)fail();
 return validateBackup(snapshot);
}
export function validateBackup(value){
 if(value?.schema!==1||value.app!=='void-iii'||!value.settings||typeof value.settings!=='object'||Array.isArray(value.settings)||value.settings.version>5||
    !Array.isArray(value.bookmarks)||!Array.isArray(value.fonts)||value.tabs!=null&&!Array.isArray(value.tabs.tabs))fail();
 const bookmarks=normalizeBookmarks(value.bookmarks);
 if(bookmarks.length!==value.bookmarks.length)fail();
 return {...value,settings:migrateSettings(value.settings),bookmarks};
}
export async function snapshot(settingsOnly=false){
 const fonts=settingsOnly?[]:await snapshotFonts();
 return {app:'void-iii',schema:1,version:VERSION,time:Date.now(),settingsOnly,settings:structuredClone(settings),
  bookmarks:storage.read('bookmarks',[]),tabs:storage.read('tabs',null),fonts};
}
async function vault(key,value){
 const db=await new Promise((resolve,reject)=>{
  const open=indexedDB.open('void-iii:recovery',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('copies');
  open.onsuccess=()=>resolve(open.result);open.onerror=open.onblocked=()=>reject(Error('Recovery storage unavailable.'));
 });
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction('copies',value?'readwrite':'readonly'),store=tx.objectStore('copies');
  const q=value?store.put(value,key):store.get(key);
  tx.oncomplete=()=>resolve(q.result);tx.onabort=()=>reject(Error('Backup failed. Check available storage.'));
 });}finally{db.close();}
}
export async function backup(original){
 const copy=await snapshot();
 if(original){copy.original=original;copy.hash=await digest(original);}
 await vault('install',copy);
}
export async function recovery(key='install'){
 const copy=await vault(key);
 if(!copy)throw Error('No local backup in this browser location.');
 return validateBackup(copy);
}
export async function restore(value){
 const data=validateBackup(value);
 await vault('before-restore',await snapshot());
 await restoreFonts(data.fonts);
 const changes=[['local','bookmarks',data.bookmarks],['local','tabs',data.tabs],
  ['session','instance-appearance:v1',null],['session','private-settings:v1',data.settings.autoSyncSettings?null:data.settings]];
 if(data.settings.autoSyncSettings)changes.push(['local','settings',data.settings]);
 const area=where=>where==='local'?localStorage:sessionStorage;
 const prior=changes.map(([where,key])=>[where,key,area(where).getItem('void-iii:'+key)]);
 const journal='void-iii:restore-journal';
 localStorage.setItem(journal,JSON.stringify(prior));
 try{
  for(const [where,key,item] of changes){
   if(item==null)area(where).removeItem('void-iii:'+key);
   else area(where).setItem('void-iii:'+key,JSON.stringify(item));
  }
  localStorage.removeItem(journal);
 }catch(error){recoverInterruptedRestore(localStorage,sessionStorage);throw error;}
}
