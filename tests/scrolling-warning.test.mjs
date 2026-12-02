import test from 'node:test';
import assert from 'node:assert/strict';
import {settings,defaultSettings,migrateSettings,updateSettings} from '../public/settings.js';
import {storage} from '../public/persistence.js';
import {showScrollingWarning} from '../public/components/scrolling-warning.js';
import {showModal} from '../public/components/modal.js';

function fresh(t){
 const previous=structuredClone(settings),local=globalThis.localStorage,values=new Map();
 globalThis.localStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
 updateSettings({scrollingWarningDismissed:false});
 t.after(()=>{updateSettings(previous);if(local===undefined)delete globalThis.localStorage;else globalThis.localStorage=local;});
 return values;
}

test('startup warning repeats until acknowledged with Do not show again checked',async t=>{
 fresh(t);let calls=0;
 const modal=async options=>{
  calls++;assert.equal(options.confirm,'I understand');assert.equal(options.cancel,null);
  assert.equal(options.checkbox.label,'Do not show again');assert.match(options.body,/bugged when using a touchpad/);assert.match(options.body,/Mouse scrolling works normally/);assert.match(options.body,/fixing the touchpad issue as soon as possible/);
  return true;
 };
 await showScrollingWarning({modal});await showScrollingWarning({modal});assert.equal(calls,2);assert.equal(settings.scrollingWarningDismissed,false);
 await showScrollingWarning({modal:async options=>{options.checkbox.onChange(true);return true;}});
 assert.equal(settings.scrollingWarningDismissed,true);
 const loaded=migrateSettings(JSON.parse(JSON.stringify(storage.read('settings',{}))));assert.equal(loaded.scrollingWarningDismissed,true);
 Object.assign(settings,loaded);assert.equal(await showScrollingWarning({modal}),false);assert.equal(calls,2);
});

test('unchecking the box or dismissing without acknowledgment does not suppress the warning',async t=>{
 fresh(t);
 await showScrollingWarning({modal:async options=>{options.checkbox.onChange(true);options.checkbox.onChange(false);return true;}});assert.equal(settings.scrollingWarningDismissed,false);
 await showScrollingWarning({modal:async options=>{options.checkbox.onChange(true);return false;}});assert.equal(settings.scrollingWarningDismissed,false);
});

test('missing or corrupt warning preferences show it; saved strengths and unrelated data survive dismissal',async t=>{
 fresh(t);assert.equal(defaultSettings().scrollingWarningDismissed,false);
 for(const value of [null,'true',1,{},false])assert.equal(migrateSettings({scrollingWarningDismissed:value}).scrollingWarningDismissed,false);
 updateSettings({appearance:{elasticity:130,bouncebackStrength:45,theme:'midnight'},starredSettings:['appearance.elasticity']});
 await showScrollingWarning({modal:async options=>{options.checkbox.onChange(true);return true;}});
 assert.equal(settings.appearance.elasticity,130);assert.equal(settings.appearance.bouncebackStrength,45);assert.equal(settings.appearance.theme,'midnight');assert.deepEqual(settings.starredSettings,['appearance.elasticity']);
});

function dialogFixture(t){
 const previous={document:globalThis.document,getComputedStyle:globalThis.getComputedStyle};
 let current,focused=0;const checkbox=new EventTarget(),confirm={},heading={focus(){doc.activeElement=this;},closest(){return current;}};checkbox.checked=false;
 const doc={documentElement:{dataset:{motion:'off'}},activeElement:{isConnected:true,focus(){focused++;}},body:{append(value){current=value;}},querySelector:()=>current?.open?current:null,createElement(){
  const dialog=new EventTarget();Object.assign(dialog,{dataset:{},open:false,returnValue:'',setAttribute(){},querySelector:selector=>selector==='h2'?heading:selector==='[value=confirm]'?confirm:checkbox,showModal(){this.open=true;},close(value){if(value!==undefined)this.returnValue=value;this.open=false;this.dispatchEvent(new Event('close'));},remove(){this.removed=true;},getBoundingClientRect:()=>({left:0,top:0,right:400,bottom:300})});return dialog;
 }};
 globalThis.document=doc;globalThis.getComputedStyle=()=>({opacity:'1',transform:'none'});
 t.after(()=>{for(const [key,value] of Object.entries(previous))if(value===undefined)delete globalThis[key];else globalThis[key]=value;});
 return {get dialog(){return current;},checkbox,confirm,get focused(){return focused;}};
}

test('warning dialog renders a labeled checkbox and one acknowledgment button, then saves and removes itself',async t=>{
 fresh(t);const f=dialogFixture(t),result=showScrollingWarning();
 assert(f.dialog.open);assert.match(f.dialog.innerHTML,/<label class="modal-checkbox"><input type="checkbox"/);assert.match(f.dialog.innerHTML,/>Do not show again</);assert.match(f.dialog.innerHTML,/type="button" value="confirm"[^>]*>I understand<\/button>/);assert(!f.dialog.innerHTML.includes('value="cancel"'));
 f.checkbox.checked=true;f.checkbox.dispatchEvent(new Event('change'));f.confirm.onclick();
 assert.equal(await result,true);assert.equal(settings.scrollingWarningDismissed,true);assert(f.dialog.removed);assert.equal(f.focused,1);
});

test('existing confirmation modals retain Cancel and their boolean return value',async t=>{
 const f=dialogFixture(t),result=showModal({title:'Existing confirmation',body:'<p>Confirm?</p>'});
 assert.match(f.dialog.innerHTML,/value="cancel"/);assert(!f.dialog.innerHTML.includes('modal-checkbox'));f.dialog.close('cancel');assert.equal(await result,false);assert(f.dialog.removed);
});
