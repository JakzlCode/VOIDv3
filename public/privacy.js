import {panicDestination} from './panic-destination.js';
import {settings,updateSettings} from './settings.js';
import {storage} from './persistence.js';
export function openBlankApplication(onError=()=>{},openTabs){
 const source=globalThis.__VOID_DOCUMENT__;
 if(!source)throw new Error('Open VOID-III.html directly to use about:blank mode.');
 const child=window.open('about:blank','_blank');
 if(!child||child.closed)throw new Error('The browser blocked the new tab. Allow popups for VOID III and try again.');
 try{
  // The pristine, bundled document creates one independent runtime in the new tab.
  child.__VOID_ISOLATE_TABS__=true;
  child.__VOID_RESTORE_OPEN_TABS__=!!openTabs;
  child.__VOID_INITIAL_STORAGE__={settings:structuredClone(settings),bookmarks:storage.read('bookmarks',[]),tabs:openTabs||storage.read('tabs',null)};
  const parsed=new DOMParser().parseFromString(source,'text/html');
  // Populate the existing blank document without document.open changing its URL.
  const doc=child.document;
  doc.replaceChild(doc.importNode(parsed.documentElement,true),doc.documentElement);
  if(!doc.doctype)doc.insertBefore(doc.implementation.createDocumentType('html','',''),doc.documentElement);
  for(const inert of [...doc.scripts]){
   const script=doc.createElement('script');for(const attr of inert.attributes)script.setAttribute(attr.name,attr.value);
   script.textContent=inert.textContent;inert.replaceWith(script);
  }
  child.opener=null;
 }catch{child.close();throw new Error('The browser prevented VOID III from initializing in about:blank. Keep using the original tab.');}
 setTimeout(()=>{try{if(!child.closed&&!child.__VOID_APP_INITIALIZED__)onError('The blank tab could not initialize. Use the original file tab.');}catch{onError('The browser restricted the blank tab. Use the original file tab.');}},10000);
 return child;
}
// This callback belongs to startup, not the settings subscription.
const blankAttempt='void-iii:auto-blank-attempt';
export function automaticBlankLaunch(enabled,{href,open,blocked,session}){
 if(href.startsWith('about:blank'))return false;
 try{
  if(!enabled){session?.removeItem(blankAttempt);return false;}
  if(session?.getItem(blankAttempt))return false;
  session?.setItem(blankAttempt,'1');
 }catch{}
 if(!enabled)return false;
 try{open();return true;}
 catch(error){blocked(error.message);return false;}
}
export function panicConfigurationError(panic,binding){
 if(!binding)return 'Choose a Panic Key shortcut first.';
 if(['navigate','newTab'].includes(panic.action)&&!panicDestination(panic.url))return 'Save an HTTP or HTTPS address or an absolute local file path.';
 return '';
}
export function performPanic({home,internal,leave,closeOthers,toast}){
 if(!settings.panic.enabled)return;
 const error=panicConfigurationError(settings.panic,settings.shortcuts.panic);if(error){toast(error);return;}
 const {action}=settings.panic,url=panicDestination(settings.panic.url);
 if(url?.startsWith('file:')&&/^https?:$/.test(location.protocol)&&['navigate','newTab'].includes(action)){
  toast('This browser restricts local-file navigation. Open the local VOID III file or open the destination directly.');return;
 }
 if(action==='internal'){if(settings.panic.closeOthers)closeOthers();internal?.(settings.panic.internalPage);return;}
 if(action==='home'){if(settings.panic.closeOthers)closeOthers();home();return;}
 if(action==='newTab'){
  const child=window.open('about:blank','_blank');
  if(!child||child.closed){toast('The browser blocked the new tab. Allow popups and try again.');return;}
  try{child.opener=null;child.location.replace(url);if(settings.panic.closeOthers)closeOthers();}catch{child.close();toast('The browser prevented opening the destination.');}return;
 }
 if(action==='close'){
  leave(true);try{window.close();}catch{leave(false);toast('The browser prevented closing this tab. Use its tab close control.');return;}setTimeout(()=>{leave(false);toast('This browser did not allow the tab to close. Close it with the browser’s tab control.');},250);return;
 }
 if(settings.panic.closeOthers)closeOthers();leave(true);try{location.replace(url);}catch{leave(false);toast('The browser prevented opening the panic destination.');}
}

export function setPanicEnabled(enabled){const error=enabled?panicConfigurationError(settings.panic,settings.shortcuts.panic):'';if(error)throw new Error(error);return updateSettings({panic:{enabled}});}
export function setPanicAction(action){return updateSettings({panic:{action}});}
