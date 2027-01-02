import {defaultRelayConfig} from './relay-config.js';
import {VERSION} from './version.js';
import {arrangeContextMenu,menuAction} from './context-menu-settings.js';
import {dismissTopPopover,initializePopupDismissal} from './components/popovers.js';
import {bindLinkDrops} from './link-drop.js';
import {positionTabFavicon} from './tab-favicon.js';
import {showScrollingWarning} from './components/scrolling-warning.js';
import {initializeFontSharing,releaseFonts} from './font-library.js';
import {SidebarController} from './sidebar.js';
import {SettingsSync} from './appearance-sync.js';
import {RequestStatus} from './request-status.js';
import {RequestMonitor} from './components/request-monitor.js';
import {initializePressFeedback} from './press-feedback.js';
import {initializeFocusInput} from './focus-input.js';
import {record,capture,historyLog,developer} from './diagnostics.js';
import {openLogs,setupLogs} from './components/logs.js';
import {editBookmark} from './components/bookmark-editor.js';
import {AddressTools,openPageBookmark} from './address-tools.js';
import {changeTabAudio} from './tab-audio.js';
import {openTabAudio} from './components/tab-audio-popover.js';
import {TabFullscreen} from './fullscreen.js';
import {pageScrollingPreferences} from './page-scrolling-preferences.js';
import {initializeScrolling} from './scrolling.js';
import {initializeErrorTooltips} from './components/error-tooltips.js';
import {describeFailure,errorInfoMarkup,redactDetails} from './errors.js';
import { applyTabAppearance,watchTabColorScheme } from './tab-identity.js';
import { performPanic,openBlankApplication,automaticBlankLaunch } from './privacy.js';
import { applyAppearance } from './appearance.js';
import { settings,updateSettings,subscribeSettings,resetSettings,safeUrl,isMac } from './settings.js';
import {TabStripState} from './tab-strip-state.js';
import { TabManager } from './tabs.js';
import {TabDrag} from './tab-drag.js';
import { Navigation } from './navigation.js';
import { createProxy } from './proxy.js';
import { icon,paintIcons } from './icons.js';
import { escapeHtml,isInternal,isSettings,internalRoute,pageTitle } from './utils.js';
import { newTabPage,errorPage } from './pages.js';
import { SettingsView } from './settings-view.js';
import { Dropdown } from './components/dropdown.js';
import { showModal } from './components/modal.js';
import { searchEngineOptions,ADD_CUSTOM_SEARCH,cacheSearchIcon,searchIconRequests,searchUrl } from './search.js';
import { openCustomSearchEngine } from './components/custom-search.js';
import { LoadingOverlay } from './components/loading-overlay.js';
import { safeSiteIcon,siteOrigin } from './site-icons.js';
import { dispatchKey,isRecording } from './shortcuts.js';
import { formatBinding,editableTarget,shortcutTab } from './keys.js';
import { AddressEditor } from './address-editor.js';
import { Bookmarks } from './bookmarks.js';
import { bookmarkMarkup,bindBookmarks,renderBookmarkItems } from './bookmark-view.js';
import { openMenu,closeMenu } from './components/menu.js';
import { QuickSettings } from './components/quick-settings.js';
import { openMetrics } from './components/metrics.js';
import { initializeTooltips } from './components/tooltips.js';
import { enter,show,hide,captureLayout,animateLayout,exitGhost,setExpanded } from './motion.js';
import {exportProfile,validateProfile,saveProfile} from './profile.js';
import { storage } from './persistence.js';

const $=selector=>document.querySelector(selector);
initializeFocusInput();
initializePressFeedback();
applyAppearance();paintIcons();$('[data-version]').textContent='v'+VERSION;
watchTabColorScheme();
const restoreBlank=globalThis.__VOID_RESTORE_OPEN_TABS__===true,launchInBlank=settings.autoOpenBlank;
delete globalThis.__VOID_RESTORE_OPEN_TABS__;
const tabs=new TabManager({restore:restoreBlank||settings.startup==='restore'}),address=$('#address'),addressEditor=new AddressEditor(address),bookmarks=new Bookmarks(),startTime=performance.now();
const requests=new RequestStatus();
const requestMonitor=new RequestMonitor($('#request-activity'),requests,engineSnapshot);
let connectionState,lastSelectedId,tabDrag,dragLayout,websiteMenu;const metricWaiters=new Map();
let connectionPhase='initializing';
let proxy,navigation,settingsView,startEngine,displayedPage='',settingsTabId,toastTimer,startupError,readyTimer;
let testing=false,testResult='',lastError='',lastFailure=null,startupFailure=null,metadata={},leaving=false;
let exitConfirmationActive=false;
const appearanceSync=new SettingsSync({read:()=>settings,apply:(snapshot,source)=>updateSettings(snapshot,{source}),subscribe:subscribeSettings});
window.addEventListener('pagehide',event=>{if(!event.persisted)appearanceSync.close();});
const pending=[],audioListeners=new Set();let closeAudio;
const fullscreen=new TabFullscreen($('#viewport'),{active:()=>tabs.active,notify:toast,changed:owner=>{$('#exit-fullscreen').hidden=!owner;$('#fullscreen-tab').setAttribute('aria-pressed',String(!!owner));}});
function changeAudio(id,change){const tab=tabs.tabs.find(t=>t.id===id);if(!tab)return;tab.audio=changeTabAudio(tab.audio,change);proxy?.send('tab-audio',{id,audio:tab.audio});render();for(const listener of audioListeners)listener();}
function audioPopover(id,anchor){const tab=tabs.tabs.find(t=>t.id===id);if(!tab)return;closeAudio?.();closeAudio=openTabAudio(anchor,tab,{change:changeAudio,onClose:()=>{closeAudio=null;},subscribe:fn=>{audioListeners.add(fn);return()=>audioListeners.delete(fn);}});}
const loader=new LoadingOverlay($('#viewport'),{onTimeout:id=>{const tab=tabs.tabs.find(tab=>tab.id===id);if(!tab?.loading)return;proxy?.send('stop',{id});tab.loading=false;tab.loadStage='error';tab.errorKind='response-timeout';tab.error='The website took too long to become ready. Try reloading it.';render();}});
function toast(message,action){
  clearTimeout(toastTimer);
  const notice=$('#toast');notice.textContent=message;
  if(action){
    const button=document.createElement('button');button.className='quiet-button';
    button.textContent='Open in about:blank';button.onclick=action;notice.append(button);
  }
  show(notice);toastTimer=setTimeout(()=>{if(!notice.contains(document.activeElement))hide(notice);},action?9000:4500);
}
async function chooseSearch(engine){
  if(engine===ADD_CUSTOM_SEARCH){await openCustomSearchEngine();return;}
  if(engine===settings.searchEngine)return;
  if(engine==='google'&&!await showModal({
    title:'Google Search Compatibility',
    body:"<p>Google searches have a high chance of being blocked or failing to load through VOID III. Compatibility restrictions and Google's anti-abuse protections can cause this. Other search engines may work more reliably.</p>",
    confirm:'Agree',explicit:true,
  }))return;
  updateSettings({searchEngine:engine});
}
const engineDropdown=new Dropdown($('#search-engine'),{options:searchEngineOptions(settings.customSearchEngines,true,settings.searchEngineOverrides),value:settings.searchEngine,label:'Search engine',onChange:chooseSearch});
function openSettings(section=settings.lastSettingsSection){
  addressEditor.editing=false;
  navigation.select(tabs.openSettings(`void://settings/${section}`).id);
}
function openHome(){addressEditor.editing=false;navigation.home();}
function proxyInfo(){const states={CONNECTED:'Ready',CONNECTING:'Connecting',DEGRADED:'Checking connection',RECOVERING:'Reconnecting',DISCONNECTED:'Disconnected',UNAVAILABLE:'Unavailable'};return {...metadata,applicationVersion:VERSION,status:states[connectionState]||(startupError?'Unavailable':proxy?.ready?'Ready':'Connecting'),relays:proxy?.relaySnapshot?.(),canDiagnose:!!proxy&&(proxy.ready||!!proxy.host),lastError,lastFailure,testing,testResult};}
function initializeSettings(){
  settingsView=new SettingsView($('#internal-page'),{section:section=>{tabs.active.url=`void://settings/${section}`;updateSettings({lastSettingsSection:section});render();},searchEngine:chooseSearch,toast,
    dataAction,proxyInfo,relayAction:async(action,value)=>{if(!proxy?.manageRelays)throw new Error('Wisp management is available in the standalone application.');if(action==='restore-servers'){
     const defaults=defaultRelayConfig();
     proxy.configureTransport({transport:{mode:'wisp'},relays:defaults,scheduling:settings.requestScheduling,restore:true});
     updateSettings({relays:defaults,transport:{mode:'wisp'}});return proxy.relaySnapshot();
    }
    const snapshot=await proxy.manageRelays(action,value);if(JSON.stringify(settings.relays)!==JSON.stringify(snapshot.config))updateSettings({relays:snapshot.config});settingsView?.updateDiagnostics();return snapshot;},bookmarks,bookmarkOpen:openBookmark,diagnose:()=>{if(!proxyInfo().canDiagnose||testing)return;testing=true;testResult='';settingsView?.updateDiagnostics();proxy.send('diagnostic');}});
}
const tabStripState=new TabStripState();
function render(){
  historyLog.changed?.();
  syncExitConfirmation();
  if(websiteMenu&&!websiteMenu.current())websiteMenu.close(false);
  const active=tabs.active;fullscreen.sync(active);for(const listener of audioListeners)listener();active.url=internalRoute(active.url);
  if(tabStripState.changed(tabs.tabs,active.id)){
  const markup=tabs.tabs.map(tab=>`<div class="tab-row ${tab.id===active.id?'active':''}" data-tab-id="${tab.id}"><button class="tab-select" role="tab" aria-label="${escapeHtml(tab.title)}" id="tab-${tab.id}" aria-selected="${tab.id===active.id}" aria-controls="viewport" tabindex="${tab.id===active.id?0:-1}" data-select-tab="${tab.id}"><span class="tab-glyph ${tab.loading?'loading':''}${isInternal(tab.url)&&!isSettings(tab.url)?' home-glyph':''}">${isInternal(tab.url)?icon(isSettings(tab.url)?'settings':'home'):tab.faviconOrigin===siteOrigin(tab.url)&&safeSiteIcon(tab.favicon)?`<img class="site-favicon" draggable="false" src="${tab.favicon}" width="16" height="16" alt="">`:icon('globe')}</span><span class="tab-text" title="${escapeHtml(tab.title)}">${escapeHtml(tab.title)}</span></button><button class="tab-audio" data-audio-tab="${tab.id}" aria-label="${tab.audio.muted?'Unmute':'Mute'} ${escapeHtml(tab.title)}" aria-pressed="${tab.audio.muted}" ${!tab.audioActive&&!tab.audio.muted&&tab.audio.volume===100?'hidden':''}>${icon(tab.audio.muted||tab.audio.volume===0?'muted':'speaker')}</button><button class="tab-close" data-close-tab="${tab.id}" aria-label="Close ${escapeHtml(tab.title)}" title="Close tab">${icon('close')}</button></div>`).join('');
  renderTabRows(markup);tabStripState.remember(tabs.tabs,active.id);
  }
  applyLayout();syncTabIndicator();tabDrag?.sync();
  $('#tab-count').textContent=String(tabs.tabs.length);
  for(const tab of tabs.tabs){const button=$(`[data-select-tab="${tab.id}"]`),failure=tabFailure(tab);if(failure){button.dataset.errorTooltip=JSON.stringify(describeFailure(failure,tab.requestedUrl||tab.url));button.setAttribute('aria-expanded',button.getAttribute('aria-expanded')||'false');}else{delete button.dataset.errorTooltip;button.removeAttribute('aria-expanded');button.removeAttribute('aria-describedby');}}
  addressEditor.sync(active.requestedUrl||(['void://newtab','void://home'].includes(active.url)?'':active.url),settings.showFullUrl);
  $('#back').disabled=active.home||isInternal(active.url)||active.index<0;
  $('#forward').disabled=!(active.home&&active.history.length)&&active.index>=active.history.length-1;
  $('#fullscreen-tab').disabled=isInternal(active.url);
  $('#reload').disabled=isInternal(active.url)&&!active.requestedUrl;$('#reload').innerHTML=icon(active.loading?'stop':'reload');
  $('#reload').setAttribute('aria-label',active.loading?'Stop loading':'Reload');
  $('#reload').dataset.tooltip=active.loading?'Stop loading':`Reload${settings.shortcuts.reload?' · '+formatBinding(settings.shortcuts.reload,isMac):''}`;
  $('#new-tab').dataset.tooltip=`New tab${settings.shortcuts.newTab?' · '+formatBinding(settings.shortcuts.newTab,isMac):''}`;
  $('#progress').hidden=!active.loading;$('#address-icon').innerHTML=icon(isInternal(active.url)?'home':'globe');
  applyTabAppearance(settings.tabAppearance);
  const internal=isInternal(active.url);$('#internal-page').hidden=!internal;$('#engine').classList.toggle('concealed',internal);
  if(isSettings(active.url)){
    if(!settingsView||settingsTabId!==active.id){settingsView?.destroy();startEngine?.destroy();startEngine=null;initializeSettings();settingsTabId=active.id;}
    settingsView.setSection(active.url.split('/').at(-1));displayedPage=active.url;
  }else if(internal){
    const blank=active.url==='void://newtab'&&settings.newTab==='blank',pageKey=`${active.id}:${blank}`;
    if(displayedPage!==pageKey){settingsView?.destroy();settingsView=null;settingsTabId=null;startEngine?.destroy();startEngine=null;
      $('#internal-page').innerHTML=newTabPage({blank,bookmarks:bookmarks.items});$('#internal-page').scrollTop=0;displayedPage=pageKey;
      if($('#start-engine'))startEngine=new Dropdown($('#start-engine'),{options:searchEngineOptions(settings.customSearchEngines,true,settings.searchEngineOverrides),value:settings.searchEngine,label:'New tab search engine',onChange:chooseSearch});
      $('#start-form')?.addEventListener('submit',event=>{event.preventDefault();navigation.go($('#start-input').value,tabs.active,'newtab');});
    }
  }else{settingsView?.destroy();settingsView=null;startEngine?.destroy();startEngine=null;displayedPage='';settingsTabId=null;}
  $('#settings-button').classList.toggle('selected',isSettings(active.url));
  const failure=tabFailure(active)||(!internal&&startupError?(startupFailure||{message:startupError,kind:'relay'}):null);
  const responseAvailable=!!failure?.status&&!active.error&&!startupError;
  const errorKey=JSON.stringify([active.id,active.requestedUrl||active.url,failure]);
  const showError=!!failure&&(!responseAvailable||active.dismissedError!==errorKey);
  const errorHost=$('#error-page');errorHost.hidden=!showError;
  if(showError&&errorHost.dataset.errorKey!==errorKey){
    errorHost.dataset.errorKey=errorKey;errorHost.innerHTML=errorPage(active.requestedUrl||active.url,failure,{responseAvailable,developer});enter(errorHost,'panel');
    $('#retry').onclick=async()=>{
      const retryUrl=active.requestedUrl||active.retryUrl||active.url;
      if(proxy?.retryConnection&&['bare','relay','relay-timeout','transport','offline','queue-timeout'].includes(failure.kind)){
       startupError=null;startupFailure=null;
       const retry=proxy.retryConnection();
       if(safeUrl(retryUrl))navigation.go(retryUrl,active,'direct');else render();
       try{await retry;}catch(error){toast(error.message);}
      }else if(startupError&&failure.kind!=='invalid-url'){try{sessionStorage.setItem('void-iii:retry-url',retryUrl);location.reload();}catch{toast('The proxy needs to restart. Reopen this file, then retry the same address.');}}
      else{active.loading=false;navigation.go(retryUrl,active,'direct');}
    };
    $('#error-relay-settings')?.addEventListener('click',()=>openSettings('advanced'));
    $('#error-edit-address').onclick=()=>addressEditor.focus();$('#error-new-tab').onclick=newTab;
    $('#error-view-response')?.addEventListener('click',()=>{active.dismissedError=errorKey;render();});
  }
  if(!showError&&!failure)delete errorHost.dataset.errorKey;
  $('#home-button').classList.toggle('selected',['void://home','void://newtab'].includes(active.url));
  $('#bookmark-current').disabled=isInternal(active.url);$('#bookmark-current').setAttribute('aria-pressed',String(!isInternal(active.url)&&!!bookmarks.find(active.url)));const bookmarkLabel=bookmarks.find(active.url)?'Edit bookmark':'Bookmark current page';$('#bookmark-current').setAttribute('aria-label',bookmarkLabel);$('#bookmark-current').dataset.tooltip=bookmarkLabel;
  updateBrowserStatus();
  loader.update(active,{connected:connectionState==='CONNECTED'||!!proxy?.ready&&!globalThis.__VOID_STANDALONE__,phase:connectionPhase,error:!!startupError});
  if(lastSelectedId!==active.id){$(`#tab-${active.id}`).scrollIntoView({block:'nearest',inline:'nearest'});enter(internal?$('#internal-page'):$('#engine'),'panel');lastSelectedId=active.id;}
  settingsView?.updateDiagnostics();tabs.save(settings.saveSession);
}
function newTab(){addressEditor.editing=false;const tab=tabs.create(settings.newTab==='blank'?'void://newtab':'void://home');navigation.select(tab.id);$('#new-tab').scrollIntoView({block:'nearest',inline:'nearest'});if(settings.newTab==='blank')address.focus();else $('#start-input')?.focus();}
async function closeMultiple(which,keepId=tabs.activeId){
  const ids=tabs.tabs.filter(tab=>which==='all'||tab.id!==keepId).map(tab=>tab.id);
  if(ids.length>1&&settings.confirmClose&&!await showModal({title:`Close ${ids.length} tabs?`,body:'<p>Closed tabs can be reopened by their saved address. Live page state will be lost.</p>',confirm:'Close tabs'}))return;
  for(const id of ids)navigation.close(id);
}
function closeWebTabs(){for(const tab of [...tabs.tabs])if(!isInternal(tab.url)||tab.history.length)navigation.close(tab.id,false);}
async function dataAction(action,file){
  if(action==='sync-appearance'){const result=await appearanceSync.sync();toast(!result.available?'Manual sync is unavailable in this browser.':result.received?`Appearance synchronization checked with ${result.received} other VOID III instance${result.received===1?'':'s'}.`:'No other VOID III instances replied. Your browser may isolate local files.');return;}
  if(action==='open-blank'){try{openBlankApplication(toast,tabs.snapshot(true));}catch(error){toast(error.message);}return;}
  if(action==='test-panic'){runAction('panic');return;}
  if(action==='export-profile'){exportProfile(settings,bookmarks.items,tabs);return;}
  if(action==='import-profile'){
    try{if(file.size>8000000)throw new Error('Choose a profile smaller than 8 MB.');const profile=validateProfile(JSON.parse(await file.text()));
      if(!await showModal({title:'Import browser profile?',body:'<p>Replace saved preferences, bookmarks, and tab addresses with this profile, then reload VOID III. Live page state will be lost. Cookies and website storage stay.</p>',confirm:'Import',danger:true}))return;
      saveProfile(profile);leaving=true;location.reload();
    }catch(error){toast(error.message);}return;
  }
  if(action==='clear-data'){
    if(!proxy?.ready){toast('The proxy is still connecting.');return;}
    if(!await showModal({title:'Clear website data?',body:'<p>Close web tabs and remove proxied cookies and site storage available to VOID III. Host browser data and your preferences stay.</p>',confirm:'Clear site data',danger:true}))return;
    closeWebTabs();tabs.closed=[];proxy.send('clear');toast('Clearing site data…');
  }
  if(action==='clear-history'){
    if(!await showModal({title:'Clear VOID III history?',body:'<p>Close web tabs and remove navigation history, closed tabs, and saved tab addresses. Website data and host browser history stay.</p>',confirm:'Clear history',danger:true}))return;
    closeWebTabs();tabs.closed=[];storage.remove('tabs');tabs.save(settings.saveSession);toast('VOID III history cleared.');
  }
  if(action==='reset-settings'){
    if(!await showModal({title:'Reset browser settings?',body:'<p>Restore browser preferences, clear Quick Access stars and assigned shortcuts, and reset tab cloaking. Open tabs and website data stay.</p>',confirm:'Reset settings',danger:true}))return;
    resetSettings();toast('Settings reset.');
  }
}
function runAction(action){
  if(action!=='address')addressEditor.editing=false;
  if(action==='newTab')newTab();if(action==='closeTab')navigation.close(tabs.activeId);if(action==='reopenTab')navigation.reopen();
  if(action==='duplicateTab')navigation.duplicate();
  if(action==='address')addressEditor.focus();if(action==='reload')navigation.reload();
  if(action==='settings')openSettings();if(action==='home')openHome();if(action==='back')navigation.back();if(action==='forward')navigation.forward();
  if(action==='nextTab'||action==='previousTab'){addressEditor.editing=false;const index=tabs.tabs.findIndex(tab=>tab.id===tabs.activeId);navigation.select(tabs.tabs[(index+(action==='nextTab'?1:-1)+tabs.tabs.length)%tabs.tabs.length].id);}
  if(/^tab[1-9]$/.test(action)){addressEditor.editing=false;const tab=shortcutTab(tabs.tabs,action);if(tab)navigation.select(tab.id);}
  if(action==='panic'&&!isRecording())performPanic({home:openHome,internal:url=>url?.startsWith('void://settings/')?openSettings(url.split('/').at(-1)):openHome(),leave:value=>{leaving=value;},toast,closeOthers:()=>{for(const tab of [...tabs.tabs])if(tab.id!==tabs.activeId)navigation.close(tab.id,false);tabs.closed=[];tabs.save(settings.saveSession);}});
}
function renderTabRows(markup){
  const template=document.createElement('template');template.innerHTML=markup;
  const host=$('#tabs'),old=new Map([...host.children].map(row=>[row.dataset.tabId,row])),before=dragLayout||(!tabDrag?.active?captureLayout(host.children):null);dragLayout=null;
  let position=0;
  for(const next of [...template.content.children]){
    const id=next.dataset.tabId,row=old.get(id);
    if(row){old.delete(id);row.className=next.className;const button=row.querySelector('.tab-select'),nextButton=next.querySelector('.tab-select');button.setAttribute('aria-selected',nextButton.getAttribute('aria-selected'));button.setAttribute('aria-label',nextButton.getAttribute('aria-label'));button.tabIndex=nextButton.tabIndex;row.querySelector('.tab-glyph').className=next.querySelector('.tab-glyph').className;const glyph=row.querySelector('.tab-glyph'),nextGlyph=next.querySelector('.tab-glyph');if(glyph.innerHTML!==nextGlyph.innerHTML)glyph.innerHTML=nextGlyph.innerHTML;row.querySelector('.tab-text').textContent=next.querySelector('.tab-text').textContent;row.querySelector('.tab-text').title=next.querySelector('.tab-text').title;const audio=row.querySelector('.tab-audio'),nextAudio=next.querySelector('.tab-audio');audio.hidden=nextAudio.hidden;audio.innerHTML=nextAudio.innerHTML;for(const attr of ['aria-label','aria-pressed'])audio.setAttribute(attr,nextAudio.getAttribute(attr));row.querySelector('.tab-close').setAttribute('aria-label',next.querySelector('.tab-close').getAttribute('aria-label'));if(host.children[position]!==row)host.insertBefore(row,host.children[position]||null);}
    else{host.insertBefore(next,host.children[position]||null);enter(next);}
    position++;
  }
  for(const image of host.querySelectorAll('.site-favicon')){
    if(image.onload)continue;
    image.onload=()=>positionTabFavicon(image);
    image.onerror=()=>{
      const tab=tabs.tabs.find(tab=>tab.id===image.closest('[data-tab-id]')?.dataset.tabId);
      if(tab?.favicon===image.getAttribute('src')){tab.favicon=null;tab.faviconOrigin=null;render();}
    };
    if(image.complete){if(image.naturalWidth)image.onload();else queueMicrotask(()=>image.onerror());}
  }
  for(const row of old.values())exitGhost(row);
  if(before)animateLayout(before);
}
function syncTabIndicator(){
 const host=$('#tabs'),active=host.querySelector('.tab-row.active');if(!active)return;
 const layout=settings.tabsOrientation;
 if(host.dataset.layout!==layout){host.dataset.positioning='true';host.dataset.layout=layout;requestAnimationFrame(()=>delete host.dataset.positioning);}
 for(const [key,value] of Object.entries({x:active.offsetLeft,y:active.offsetTop,width:active.offsetWidth,height:active.offsetHeight}))host.style.setProperty(`--active-tab-${key}`,`${value}px`);
}
const tabObserver=new ResizeObserver(syncTabIndicator);tabObserver.observe($('#tabs'));
function applyLayout(){
  const strip=$('#tab-strip'),horizontal=settings.tabsOrientation==='horizontal',container=horizontal?$('#horizontal-tabs'):$('.sidebar');
  $('#horizontal-tabs').hidden=!horizontal;$('.tab-heading').hidden=horizontal;
  if(strip.parentElement!==container){if(horizontal)container.append(strip);else container.insertBefore(strip,$('.sidebar-footer'));strip.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});}
  sidebar.sync();$('#tabs').setAttribute('aria-orientation',settings.tabsOrientation);
  const collapse=$('#bookmarks-expanded'),restore=$('#show-bookmarks');
  if(collapse.dataset.visible!==String(settings.showBookmarks)){
    collapse.dataset.visible=String(settings.showBookmarks);
    setExpanded(collapse,settings.showBookmarks);
    restore.hidden=settings.showBookmarks;
  }
}
function tabFailure(tab){if((tab.home||isInternal(tab.url))&&!tab.requestedUrl)return null;return tab.error?{message:tab.error,kind:tab.errorKind,code:tab.errorCode,detail:tab.errorDetail,status:tab.remoteStatus}:!tab.loading&&tab.remoteStatus>=400?{status:tab.remoteStatus}:null;}
function updateBrowserStatus(requestEvent=false){
  const active=tabs.active;let label='Ready',state='ready';
  if(!navigator.onLine||startupError||['DISCONNECTED','UNAVAILABLE'].includes(connectionState)){label='Disconnected';state='disconnected';}
  else if(['DEGRADED','RECOVERING'].includes(connectionState)){label='Reconnecting';state='loading';}
  else if(connectionState==='CONNECTING'||!proxy?.ready){label='Connecting';state='loading';}
  else if(requests.idle){label='Ready';state='ready';}
  else if(active.error){label='Error';state='error';}
  else if(active.loading){label=requests.label(true);state='loading';}
  else if(active.remoteStatus>=400){label=`HTTP ${active.remoteStatus}`;state='error';}
  else if(requests.active!==null){label=requests.label();state=requests.active+requests.queued>0?'pending':'ready';}
  else label=requests.label();
  if(requests.active!==null&&!requests.idle&&!label.startsWith(requests.label()))label=`${requests.label()} · ${label}`;
  const pill=$('#browser-status'),caption=$('#status');
  if(pill.dataset.state!==state)pill.dataset.state=state;
  if(caption.textContent!==label){caption.textContent=label;caption.title=label;}
  const failure=tabFailure(active)||(startupError?(startupFailure||{message:startupError,kind:'relay'}):null),markup=failure?errorInfoMarkup(failure,active.requestedUrl||active.url):'';
  if(pill.dataset.explanation!==markup){pill.querySelector('.error-info')?.remove();if(markup)pill.insertAdjacentHTML('beforeend',markup);pill.dataset.explanation=markup;}
  requestMonitor.update(isInternal(active.url)?null:JSON.stringify([active.id,active.url]),requestEvent);
}
function engineSnapshot(){
  return new Promise((resolve,reject)=>{if(!proxy?.ready){resolve({});return;}const requestId=crypto.randomUUID();const timer=setTimeout(()=>{metricWaiters.delete(requestId);reject(new Error('Metrics unavailable'));},5000);metricWaiters.set(requestId,data=>{clearTimeout(timer);resolve(data);});proxy.send('metrics',{requestId});});
}
async function copy(value,success='Address copied.'){try{await navigator.clipboard.writeText(value);toast(success);}catch{toast('Clipboard access is unavailable in this browser.');}}
function bookmarkCurrent(){try{bookmarks.add(tabs.active.url,tabs.active.title,{detectedIcon:tabs.active.faviconOrigin===siteOrigin(tabs.active.url)?safeSiteIcon(tabs.active.favicon):null});toast('Bookmark saved.');}catch(error){toast(error.message);}}
function openBookmark(url,newPage=false){addressEditor.editing=false;navigation.go(url,newPage?tabs.create():tabs.active);}
const bookmarkMenu=bindBookmarks(document.body,{bookmarks,open:openBookmark,copy,toast,manage:()=>{openSettings('browsing');settingsView?.focusSetting('browsing.bookmarks');},toggleBar:()=>updateSettings({showBookmarks:false})});
bookmarks.addEventListener('change',()=>{proxy?.send('bookmark-icons',{entries:bookmarks.iconRequests({background:true})});renderBookmarks();settingsView?.syncBookmarks();if(['void://home','void://newtab'].includes(tabs.active.url)){const home=$('.home-bookmarks');if(home)renderBookmarkItems(home,bookmarks.items);}render();});
function renderBookmarks(){renderBookmarkItems($('#bookmarks-bar'),bookmarks.items,'<span class="empty-bookmarks">No bookmarks</span>',{addButton:true});}
renderBookmarks();
for(const [id,visible] of [['hide-bookmarks',false],['show-bookmarks',true]]){
 const button=$('#'+id);
 button.innerHTML=icon(visible?'chevron':'up');
 button.onclick=()=>{
  updateSettings({showBookmarks:visible});
  $(visible?'#hide-bookmarks':'#show-bookmarks').focus({preventScroll:true});
 };
}
window.addEventListener('online',updateBrowserStatus);window.addEventListener('offline',updateBrowserStatus);
function context(event){
  if(settings.contextMenuBehavior==='disabled'||event.defaultPrevented||!event.target?.closest||editableTarget(event.target)||document.querySelector('dialog[open]')||getSelection()?.toString())return;
  const bookmark=event.target.closest('[data-bookmark]'),link=event.target.closest('a[href]'),tabRow=event.target.closest('[data-tab-id]');
  if(link&&!bookmark&&(link.origin===location.origin||link.hasAttribute('download')))return;
  const rect=event.target.getBoundingClientRect(),position={clientX:event.clientX||rect.left+10,clientY:event.clientY||rect.bottom};
  if(bookmark){const item=bookmarks.items.find(item=>item.id===bookmark.dataset.bookmark);if(item){bookmarkMenu.item(item,position,bookmark);event.preventDefault();}return;}
  const bar=event.target.closest('#bookmarks-bar');
  const tab=tabRow?tabs.tabs.find(item=>item.id===tabRow.dataset.tabId):tabs.active;
  const items=[],add=(id,action,overrides)=>items.push(menuAction(id,action,overrides));
  let kind=bar?'bookmarksBar':'interface';
  if(link&&safeUrl(link.href)){
    kind='interfaceLink';
    add('openLink',()=>openBookmark(link.href,true));add('copyLink',()=>copy(link.href));
  }
  if(tabRow&&tab){
    kind='tabs';
    if(!isInternal(tab.url))add('duplicate',()=>navigation.duplicate(tab));
    add('mute',()=>changeAudio(tab.id,{muted:!tab.audio.muted}),{label:tab.audio.muted?'Unmute Tab':'Mute Tab',icon:tab.audio.muted?'speaker':'muted'});
    add('volume',()=>audioPopover(tab.id,tabRow),{label:`Tab volume · ${tab.audio.volume}%`});
    const index=tabs.tabs.indexOf(tab),horizontal=settings.tabsOrientation==='horizontal';
    add('tabEarlier',()=>{tabs.move(tab.id,index-1);render();},{label:horizontal?'Move tab left':'Move tab up',disabled:index===0});
    add('tabLater',()=>{tabs.move(tab.id,index+1);render();},{label:horizontal?'Move tab right':'Move tab down',disabled:index===tabs.tabs.length-1});
  }
  add('back',()=>runAction('back'),{disabled:$('#back').disabled});
  add('forward',()=>runAction('forward'),{disabled:$('#forward').disabled});
  add('reload',()=>navigation.reload(),{disabled:isInternal(tabs.active.url)});
  add('newTab',newTab);add('home',()=>runAction('home'));add('settings',()=>openSettings());
  add('copyPage',()=>copy(tabs.active.url),{disabled:isInternal(tabs.active.url)});
  if(bar)items.push(...bookmarkMenu.barItems(bar));
  else add('bookmarkBar',()=>updateSettings({showBookmarks:!settings.showBookmarks}),{label:settings.showBookmarks?'Hide Bookmarks Bar':'Show Bookmarks Bar'});
  add('bookmarkPage',bookmarkCurrent,{disabled:isInternal(tabs.active.url)});
  add('close',()=>navigation.close(tab.id));add('reopen',()=>navigation.reopen(),{disabled:!tabs.closed.length});
  add('closeOthers',()=>closeMultiple('others',tab.id),{disabled:tabs.tabs.length<2});
  add('closeAll',()=>closeMultiple('all'));
  event.preventDefault();
  openMenu({x:position.clientX,y:position.clientY,items:arrangeContextMenu(kind,items,settings.contextMenuLayout),anchor:bar||event.target.closest('button,a[href],[tabindex]')||document.activeElement,label:bar?'Bookmarks bar menu':'Browser menu'});
}

function showWebsiteMenu(message){
  const tab=tabs.active;
  const current=()=>settings.contextMenuBehavior==='everywhere'&&tabs.active===tab&&tab.id===message.id&&!tab.loading&&!isInternal(tab.url)&&message.isCurrent?.();
  if(!current()||document.querySelector('dialog[open]'))return;
  const items=[];
  const add=(id,action,overrides)=>items.push(menuAction(id,()=>{if(current())return action();},overrides));
  const canCopy=typeof navigator.clipboard?.writeText==='function';
  if(message.link){add('openLink',()=>openBookmark(message.link,true));if(canCopy)add('copyLink',()=>copy(message.link));}
  if(message.image){add('openImage',()=>openBookmark(message.image,true));if(canCopy)add('copyImage',()=>copy(message.image));}
  if(message.text){
    if(canCopy)add('copyText',()=>copy(message.text,'Text copied.'),{label:'Copy'});
    add('searchText',()=>openBookmark(searchUrl(message.text,settings.searchEngine,settings.customSearchEngines,settings.searchEngineOverrides),true));
  }
  const kind=items.length?'websiteContent':'website';
  if(!items.length){
    if(!$('#back').disabled)add('back',()=>navigation.back());
    if(!$('#forward').disabled)add('forward',()=>navigation.forward());
    add('reload',()=>navigation.reload());
    if(canCopy)add('copyPage',()=>copy(tab.url));
  }
  const arranged=arrangeContextMenu(kind,items,settings.contextMenuLayout);
  const close=openMenu({x:message.x,y:message.y,items:arranged,label:'Website menu',restoreFocus:()=>{if(current())message.focusPage?.();},onClose:()=>{websiteMenu=null;}});
  websiteMenu={current,close};
}
document.addEventListener('contextmenu',context);
document.addEventListener('keydown',event=>{if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10')context(event);});
$('#tabs').addEventListener('click',event=>{const audio=event.target.closest('[data-audio-tab]');if(audio){changeAudio(audio.dataset.audioTab,{muted:!tabs.tabs.find(t=>t.id===audio.dataset.audioTab).audio.muted});return;}const select=event.target.closest('[data-select-tab]'),close=event.target.closest('[data-close-tab]');if(select){addressEditor.editing=false;navigation.select(select.dataset.selectTab);}if(close){addressEditor.editing=false;navigation.close(close.dataset.closeTab);}});
tabDrag=new TabDrag($('#tabs'),{strip:$('#tab-strip'),orientation:()=>settings.tabsOrientation,move:(id,index,before)=>{tabs.move(id,index);dragLayout=before;render();}});
$('#tabs').addEventListener('keydown',event=>{if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;if(!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const index=tabs.tabs.findIndex(tab=>tab.id===tabs.activeId),next=event.key==='Home'?0:event.key==='End'?tabs.tabs.length-1:(index+(['ArrowDown','ArrowRight'].includes(event.key)?1:-1)+tabs.tabs.length)%tabs.tabs.length;addressEditor.editing=false;navigation.select(tabs.tabs[next].id);$(`#tab-${tabs.activeId}`).focus();});
$('#address-form').addEventListener('submit',event=>{event.preventDefault();const input=addressEditor.submit();navigation.go(input,tabs.active,'address');});
address.addEventListener('keydown',event=>{if(event.key==='Escape'){addressEditor.cancel(['void://newtab','void://home'].includes(tabs.active.url)?'':tabs.active.url);render();}});
$('#fullscreen-tab').onclick=()=>void fullscreen.enter(tabs.active);$('#exit-fullscreen').onclick=()=>void fullscreen.exit();
$('#new-tab').onclick=newTab;$('#back').onclick=()=>{addressEditor.editing=false;navigation.back();};$('#forward').onclick=()=>{addressEditor.editing=false;navigation.forward();};$('#reload').onclick=()=>navigation.reload();
$('#settings-button').onclick=()=>openSettings();$('#home-button').onclick=openHome;$('#bookmark-current').onclick=()=>{const tab=tabs.active;if(isInternal(tab.url))return;openPageBookmark(bookmarks,{...tab,favicon:tab.faviconOrigin===siteOrigin(tab.url)?safeSiteIcon(tab.favicon):null},{edit:editBookmark,anchor:$('#bookmark-current'),toast});};
const sidebar=new SidebarController(document.documentElement,$('#browser-sidebar'),$('#sidebar-toggle'),{read:()=>settings,change:sidebar=>updateSettings({sidebar})});
const quick=new QuickSettings($('#quick-settings-button'),{searchEngine:chooseSearch,openSettings});
const addressTools=new AddressTools($('#address-form'),{expanded:settings.addressToolsExpanded,onChange:addressToolsExpanded=>updateSettings({addressToolsExpanded}),onCollapse:()=>quick.close(false)});
initializePopupDismissal();initializeTooltips();initializeErrorTooltips();
const scrolling=initializeScrolling(()=>settings.appearance);
new ResizeObserver(([entry])=>document.documentElement.style.setProperty('--toolbar-measured-height',`${entry.borderBoxSize?.[0]?.blockSize||entry.target.getBoundingClientRect().height}px`)).observe($('.toolbar'));
capture(window,(level,text)=>record(level,'Application',text));
setupLogs({engineSnapshot,proxyInfo,toast,current:()=>tabs.active,relay:()=>proxy?.relaySnapshot?.()});
$('#logs-button').onclick=()=>openLogs();
$('#error-page').addEventListener('click',e=>{if(e.target.closest('[data-open-log]'))openLogs({error:true})});
$('#metrics-button').onclick=()=>openMetrics({engineSnapshot,tabCount:()=>tabs.tabs.length,queuedCommands:()=>proxy?.queue.length||pending.length,proxyInfo,startTime});
window.addEventListener('keydown',event=>dispatchKey(event,runAction));
function shouldConfirmExit() {
  return settings.confirmBeforeLeaving&&tabs.websiteCount>=2;
}
function confirmBeforeLeaving(event) {
  if(leaving||!shouldConfirmExit())return;
  event.preventDefault();
  event.returnValue=true;
}
function syncExitConfirmation() {
  const active=window===window.top&&shouldConfirmExit();
  if(active===exitConfirmationActive)return;
  exitConfirmationActive=active;
  if(active)window.addEventListener('beforeunload',confirmBeforeLeaving);
  else window.removeEventListener('beforeunload',confirmBeforeLeaving);
}
subscribeSettings((_,change)=>{
  if(settings.contextMenuBehavior==='disabled')closeMenu();
  proxy?.configureTransport?.({transport:settings.transport,relays:settings.relays,scheduling:settings.requestScheduling});
  proxy?.configureScheduling?.(settings.requestScheduling);
  if(settings.transport.mode!=='bare'&&change?.source!=='profile'&&proxy?.manageRelays&&JSON.stringify(settings.relays)!==JSON.stringify(proxy.relaySnapshot().config))proxy.manageRelays('configure',settings.relays).then(()=>settingsView?.updateDiagnostics()).catch(error=>{updateSettings({relays:proxy.relaySnapshot().config});toast(error.message);});
  applyAppearance();addressTools.sync(settings.addressToolsExpanded);const options=searchEngineOptions(settings.customSearchEngines,true,settings.searchEngineOverrides);engineDropdown.setOptions(options);startEngine?.setOptions(options);engineDropdown.setValue(settings.searchEngine);startEngine?.setValue(settings.searchEngine);settingsView?.sync();quick.sync();
  navigation.proxy.send('preferences',{preferences:{contextMenuBehavior:settings.contextMenuBehavior,scrolling:pageScrollingPreferences(settings.appearance),newWindowTabs:settings.newWindowTabs,searchIcons:searchIconRequests(settings.customSearchEngines,settings.searchEngineOverrides),shortcuts:{...settings.shortcuts,panic:settings.panic.enabled?settings.shortcuts.panic:null}}});render();scrolling.update();
});
navigation=new Navigation(tabs,{send(type,data){if(proxy){proxy.send(type,data);if(type==='go'){const tab=tabs.tabs.find(t=>t.id===data.id);if(tab)proxy.send('tab-audio',{id:tab.id,audio:tab.audio});}}else pending.push({type,data});}},render,toast);
bindLinkDrops({
 strip:$('#tab-strip'),toolbar:$('#horizontal-tabs'),address:$('#address-form'),
 dragging:()=>tabDrag.active,
 fill:url=>{addressEditor.focus();address.value=url;address.setSelectionRange(url.length,url.length);},
 navigate:(url,id)=>{
  const target=id?tabs.tabs.find(tab=>tab.id===id):tabs.create();
  if(!target)return;
  addressEditor.editing=false;address.blur();
  navigation.go(url,target,'drop');
 },
});
if(!restoreBlank&&settings.startup==='newtab'&&settings.newTab==='blank'){tabs.active.url='void://newtab';tabs.active.title='New tab';}
if(!restoreBlank&&settings.startup==='home')tabs.active.url=settings.homeUrl,tabs.active.title=pageTitle(settings.homeUrl),tabs.active.home=false,tabs.active.initialized=false;
try{const retryUrl=sessionStorage.getItem('void-iii:retry-url');sessionStorage.removeItem('void-iii:retry-url');if(retryUrl&&safeUrl(retryUrl))navigation.go(retryUrl,tabs.active,'direct');}catch{}
render();globalThis.__VOID_APP_INITIALIZED__=true;
automaticBlankLaunch(launchInBlank,{
 href:location.href,session:(()=>{try{return sessionStorage;}catch{return null;}})(),open:()=>openBlankApplication(toast,tabs.snapshot(true)),
 blocked:message=>toast(message,()=>dataAction('open-blank')),
});
try{
  proxy=await createProxy($('#engine'),{transport:settings.transport,relays:settings.relays,scheduling:settings.requestScheduling});
  for(const {type,data} of pending.splice(0))navigation.proxy.send(type,data);
  readyTimer=setTimeout(()=>{startupError='The proxy could not connect. Reload VOID III to try again.';lastError=startupError;startupFailure=lastFailure={message:startupError,kind:'relay'};render();},60000);
  proxy.addEventListener('message',({detail:message})=>{
    if(message.type==='ready'){proxy.send('bookmark-icons',{entries:bookmarks.iconRequests({background:true})});clearTimeout(readyTimer);startupError=null;startupFailure=null;metadata=message.info||{};const countRevision=requests.revision;engineSnapshot().then(snapshot=>{requests.seed(snapshot,countRevision);updateBrowserStatus(true);}).catch(()=>{});proxy.send('preferences',{preferences:{contextMenuBehavior:settings.contextMenuBehavior,scrolling:pageScrollingPreferences(settings.appearance),newWindowTabs:settings.newWindowTabs,searchIcons:searchIconRequests(settings.customSearchEngines,settings.searchEngineOverrides),shortcuts:{...settings.shortcuts,panic:settings.panic.enabled?settings.shortcuts.panic:null}}});render();}
    if(message.type==='website-context-menu')showWebsiteMenu(message);
    if(message.type==='context-menu-dismiss'&&message.id===tabs.activeId)dismissTopPopover();
    if(message.type==='requests'){const updated=requests.update(message);const connectionChanged=message.connectionState!==connectionState||message.connectionPhase&&message.connectionPhase!==connectionPhase;
      if(message.connectionPhase)connectionPhase=message.connectionPhase;
      if(message.connectionState){connectionState=message.connectionState;if(connectionState==='CONNECTED'){startupError=null;startupFailure=null;}}
      if(connectionChanged&&tabs.active.loading)loader.update(tabs.active,{connected:connectionState==='CONNECTED',phase:connectionPhase,error:!!startupError});settingsView?.updateDiagnostics();updateBrowserStatus(updated);}
    if(message.type==='metrics'){metricWaiters.get(message.requestId)?.(message);metricWaiters.delete(message.requestId);}
    if(message.type==='fatal'){clearTimeout(readyTimer);startupError=message.message;lastError=message.message;startupFailure=lastFailure={message:message.message,kind:message.kind||'relay',code:message.code,detail:message.detail};render();}
    if(message.type==='script-warning'&&message.id===tabs.activeId)toast('Some required scripts could not load. Open Logs for details.');
    if(message.type==='cleared')toast('Website data cleared.');if(message.type==='data-error')toast(message.message);
    if(message.type==='diagnostic'){testing=false;testResult=message.ok?`Connected · HTTP ${message.status} · ${message.duration} ms`:redactDetails(message.message);if(!message.ok){lastError=message.message;lastFailure={message:message.message,kind:message.kind,code:message.code,detail:message.detail};}settingsView?.updateDiagnostics();}
    if(message.type==='shortcut'&&!isRecording()&&!document.querySelector('dialog[open]')){const action=Object.entries(settings.shortcuts).find(([,binding])=>binding&&binding===message.binding)?.[0];if(action)runAction(action);}
    if(message.type==='newtab'&&safeUrl(message.url)){const tab=tabs.create();navigation.go(message.url,tab);}
    if(message.type==='search-icon'&&cacheSearchIcon(settings.customSearchEngines,message.id,message.url,settings.searchEngineOverrides)){const options=searchEngineOptions(settings.customSearchEngines,true,settings.searchEngineOverrides);engineDropdown.setOptions(options);startEngine?.setOptions(options);settingsView?.sync();quick.sync();}
    if(message.type==='bookmark-icon')bookmarks.cacheIcon(message.id,message.pageUrl,message.url);
    if(message.type==='favicon'){
      const tab=tabs.tabs.find(tab=>tab.id===message.id);if(!tab)return;
      const value=safeSiteIcon(message.url),origin=siteOrigin(message.pageUrl)||siteOrigin(isInternal(tab.url)?tab.history[tab.index]:tab.url);
      if(value){tab.favicon=value;tab.faviconOrigin=origin;bookmarks.cachePageIcon(origin,value);}
      else if(!tab.favicon||tab.faviconOrigin!==origin){tab.favicon=null;tab.faviconOrigin=null;}
      render();
    }
    if(message.type==='audio'){const tab=tabs.tabs.find(t=>t.id===message.id);if(tab){tab.audioActive=message.active===true;tab.audioLimited=message.limited===true;render();}}
    if(message.type==='state'){
      const tab=tabs.tabs.find(tab=>tab.id===message.id);if(!tab||!safeUrl(message.url))return;
      if(message.loading&&!tab.loading)tab.loadStarted=performance.now();
      if(message.loading){tab.audioActive=false;tab.audioLimited=false;}
      tab.loadStage=message.loadStage||(message.loading?'loading':message.error?'error':'ready');
      tab.remoteStatus=Number(message.remoteStatus)||0;tab.loading=!tab.home&&message.loading===true;tab.error=!tab.home&&typeof message.error==='string'?message.error:null;
      tab.errorKind=message.errorKind;tab.errorCode=message.errorCode;tab.errorDetail=message.errorDetail;if(message.loading){tab.dismissedError=null;tab.requestedUrl=null;}if(safeUrl(message.requestedUrl))tab.retryUrl=message.requestedUrl;
      if(tab.error){record('Err','Navigation',[tab.errorCode,tab.errorKind,tab.error].filter(Boolean).join(' · '),{tab:tab.id,url:message.url});lastError=tab.error;lastFailure=tabFailure(tab);}if(!tab.home)tab.title=String(message.title||new URL(message.url).hostname).slice(0,160);
      tab.history=Array.isArray(message.history)?message.history.filter(safeUrl):[];tab.index=Math.max(-1,Math.min(Number(message.index),tab.history.length-1));
      if(!tab.home)tab.url=message.url;render();
    }
  });navigation.select(tabs.activeId);
}catch{startupError=globalThis.__VOID_STANDALONE__?'The standalone session could not start. Reopen this file in a supported browser.':'The browsing session could not start. Run npm start and reload VOID III.';lastError=startupError;startupFailure=lastFailure={message:startupError,kind:'relay'};render();toast(startupError);}

const closeFontSharing=initializeFontSharing(()=>settings.autoSyncSettings!==false);
window.addEventListener('pagehide',event=>{if(!event.persisted){closeFontSharing();releaseFonts();}},{once:true});

void showScrollingWarning().catch(()=>toast('The scrolling warning could not be displayed.'));
import {startUpdates} from './updater.js';
if(window===top&&globalThis.__VOID_STANDALONE__)startUpdates(toast);
