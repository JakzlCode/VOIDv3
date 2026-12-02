import {BookmarkIcons} from './bookmark-icons.js';
import pageScrollingSource from '/page-scrolling-source.js';
import {SearchIcons} from './search-icons.js';
import EpoxyTransport from '/vendor/epoxy-transport/index.mjs';
import { handleReleasedFrames } from './request-lifecycle.js';
import { keyBinding,preserveTextEditing,editingEvent } from './keys.js';
import {SiteIcons,iconCandidates,ICON_LIMIT} from './site-icons.js';

let channel;
let controller;
let activeId;
let preferences = { newWindowTabs: true };
let requestCounters={active:0,completed:0},requestNotice,lastRoundTrip=null;
const pages = new Map();
const send = (type, data = {}) => channel?.postMessage({ type, ...data });
const webUrl = value => {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null; } catch { return null; }
};
const favicons=new SiteIcons({validate:webUrl,emit:(page,url)=>page.searchEngineId?send('search-icon',{id:page.searchEngineId,url}):page.bookmarkId?send('bookmark-icon',{id:page.bookmarkId,url,pageUrl:page.url}):send('favicon',{id:page.id,url,pageUrl:favicons.pages.get(page)?.url||page.url}),fetch:async(url,{signal})=>{
  for(let redirects=0;redirects<6;redirects++){
    // The transport wrapper logs optional icon failures as console exceptions.
    // Use its same pinned client directly and handle these failures locally.
    const pending=controller.transport.client.fetch(url,{method:'GET',headers:{},redirect:'manual'}).then(response=>{if(signal.aborted){response.body?.cancel?.().catch(()=>{});throw new DOMException('Aborted','AbortError');}return response;});
    const response=await new Promise((resolve,reject)=>{const abort=()=>reject(new DOMException('Aborted','AbortError'));if(signal.aborted){abort();pending.catch(()=>{});return;}signal.addEventListener('abort',abort,{once:true});pending.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));});
    const headers=new Headers(Object.entries(response.rawHeaders).flatMap(([key,value])=>Array.isArray(value)?value.map(item=>[key,item]):[[key,value]]));
    const location=headers.get('location');if([301,302,303,307,308].includes(response.status)&&location){await response.body?.cancel?.();const next=webUrl(new URL(location,url).href);if(!next)throw new Error('Invalid icon redirect');url=next;continue;}
    const reader=response.body?.getReader(),chunks=[];let length=0;
    if(reader)try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>ICON_LIMIT){await reader.cancel();throw new Error('Website icon is too large');}chunks.push(value);}}finally{reader.releaseLock();}
    const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    return {url,status:response.status,headers:[...headers],bytes:bytes.buffer};
  }throw new Error('Too many icon redirects');
}});

const searchIcons=new SearchIcons(favicons),bookmarkIcons=new BookmarkIcons(favicons);

function state(page) {
  if (!pages.has(page.id)) return;
  send('state', { id: page.id, url: page.url, title: page.title, loading: page.loading,loadStage:page.loadStage,
    history: page.history, index: page.index, error: page.error });
}

function commit(page, value, action = 'push') {
  const url = webUrl(value);
  if (!url || !pages.has(page.id)) return;
  if (action === 'replace' && page.index >= 0) page.history[page.index] = url;
  else if (action !== 'traverse' && page.history[page.index] !== url) {
    page.history.splice(page.index + 1);
    page.history.push(url);
    page.index = page.history.length - 1;
  }
  page.url = url;
  state(page);
}

function busy(page) {
  clearTimeout(page.timeout);
  page.loading = true;
  page.loadStage='loading';favicons.cancel(page);
  page.error = null;
  state(page);
  page.timeout = setTimeout(() => {
    if (!pages.has(page.id)) return;
    page.element.contentWindow?.stop();
    page.loading = false;
    page.loadStage='error';
    page.error = 'This page took too long to respond. Check the connection and try again.';
    state(page);
  }, 35000);
}

function createPage(id) {
  const element = document.createElement('iframe');
  element.title = 'Proxied web page';
  element.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-pointer-lock');
  element.setAttribute('referrerpolicy', 'no-referrer');
  element.hidden = id !== activeId;
  const page = { id, element, history: [], index: -1, loading: false, title: 'Loading…', url: '', error: null,
    pending: 'push', cleanup: null, timeout: null };
  pages.set(id, page);
  const { Tap } = $scramjet;
  const frame = controller.createFrame(element, { plugins: [new $scramjetUtils.EventHandlerPlugin()] });
  page.frame = frame;
  frame.getPlugin('event-handler').addEventToCapture('click');
  frame.getPlugin('event-handler').addEventToCapture('auxclick');

  Tap.tap(frame.hooks.fetch.intercept, ({ parsed }) => {
    if (parsed.destination === 'document' && !parsed.isIframe) {
      if (!page.loading) busy(page);
    }
  });
  Tap.tap(frame.hooks.error.request, ({ rawrequest }, props) => {
    props.suppressError = true;
    if (rawrequest.destination === 'iframe' || rawrequest.destination === 'document') {
      clearTimeout(page.timeout);
      page.loading = false;
      page.loadStage='error';
      page.error = 'The page could not be reached. It may be offline or unavailable through the proxy.';
      state(page);
    }
    props.setResponse = { status: 502, statusText: 'Bad Gateway', headers: [['Content-Type', 'text/plain']], body: 'Page unavailable' };
  });
  Tap.tap(frame.hooks.init.post, ({ client, window: pageWindow, isTopLevel }) => {
    if (!isTopLevel || !pages.has(id)) return;
    page.cleanup?.();
    const action = page.pending || 'push';
    commit(page, client.url.href, action);
    page.pending = null;
    const doc = pageWindow.document;
    page.installScrolling=()=>installWebsiteScrolling(page,pageWindow);
    page.installScrolling();

    page.loadStage='rendering';state(page);page.iconController?.abort();page.iconController=new AbortController();favicons.begin(page,page.url,page.iconController.signal);
    let iconTimer;
    const updateIcons=()=>{clearTimeout(iconTimer);iconTimer=setTimeout(()=>{if(pages.has(id)&&!page.iconController.signal.aborted)favicons.discover(page,iconCandidates(doc,client.url.href),client.url.href);},60);};
    const onShortcut=event=>{
      if(!event.isTrusted||event.repeat||preserveTextEditing(event))return;
      const binding=keyBinding(event);
      if(binding===preferences.shortcuts?.panic&&editingEvent(event))return;
      if(binding&&Object.values(preferences.shortcuts||{}).includes(binding)){
        event.preventDefault();send('shortcut',{binding});
      }
    };
    pageWindow.addEventListener('keydown',onShortcut,true);
    // Keep the controller jar current before an immediate fetch after document.cookie.
    // The upstream client otherwise delivers cookie writes over an asynchronous RPC.
    const cookieDescriptor = Object.getOwnPropertyDescriptor(pageWindow.Document.prototype, 'cookie');
    if (cookieDescriptor?.set && cookieDescriptor?.get) {
      Object.defineProperty(pageWindow.Document.prototype, 'cookie', {
        ...cookieDescriptor,
        get() { return Reflect.apply(cookieDescriptor.get, this, []); },
        set(value) {
          controller.cookieJar.setCookies(String(value), client.url);
          return Reflect.apply(cookieDescriptor.set, this, [value]);
        },
      });
    }
    const updateTitle = () => {
      const title = (doc.title || new URL(page.url).hostname).slice(0, 160);
      if (title !== page.title) { page.title = title; state(page); }
    };
    const observer = new MutationObserver(()=>{updateTitle();updateIcons();});
    observer.observe(doc.head || doc, { subtree: true, childList: true, characterData: true,attributes:true,attributeFilter:['rel','href','sizes'] });
    updateTitle();updateIcons();
    const onReady = () => {
      clearTimeout(page.timeout); page.loading = false;page.loadStage='ready'; updateTitle(); state(page);
    };
    pageWindow.addEventListener('load', onReady, { once: true });
    pageWindow.addEventListener('DOMContentLoaded', onReady, { once: true });
    if(doc.readyState!=='loading')onReady();
    page.cleanup = () => {page.scrolling?.destroy();page.scrolling=null;page.installScrolling=null;observer.disconnect();clearTimeout(iconTimer);page.iconController?.abort();favicons.cancel(page);pageWindow.removeEventListener('keydown',onShortcut,true);pageWindow.removeEventListener('load',onReady);pageWindow.removeEventListener('DOMContentLoaded',onReady);};

    let historyAction = 'push';
    for (const method of ['pushState', 'replaceState']) {
      const original = pageWindow.history[method];
      pageWindow.history[method] = function (...args) {
        historyAction = method === 'replaceState' ? 'replace' : 'push';
        const result = Reflect.apply(original, this, args);
        commit(page, client.url.href, historyAction);
        historyAction = 'push';
        return result;
      };
    }
    Tap.tap(client.hooks.lifecycle.navigate, ({ type }, props) => {
      if (type === 'location') busy(page);
      if (type === 'hashchange') commit(page, props.url, page.pending || 'push');
    });
    pageWindow.addEventListener('popstate', () => {
      commit(page, client.url.href, page.pending || 'traverse'); page.pending = null;
    });
    pageWindow.addEventListener('hashchange', () => {
      commit(page, client.url.href, page.pending || 'push'); page.pending = null;
    });

    const events = frame.getPlugin('event-handler');
    for (const eventName of ['click', 'auxclick']) events.addEventListener(pageWindow, eventName, event => {
      if (event.defaultPrevented) return;
      const anchor = event.target?.closest?.('a[href],area[href]');
      if (!anchor || anchor.hasAttribute('download')) return;
      const url = webUrl(anchor.href);
      if (!url) return;
      if (event.button === 1 || event.ctrlKey || event.metaKey || anchor.target === '_blank') {
        event.preventDefault();
        if (preferences.newWindowTabs || event.button === 1 || event.ctrlKey || event.metaKey) send('newtab', { url });
        else { busy(page); frame.go(url); }
      }
    });
    pageWindow.open = url => {
      const destination = webUrl(new URL(url || 'about:blank', client.url.href).href);
      if (destination) {
        if (preferences.newWindowTabs) send('newtab', { url: destination });
        else { busy(page); frame.go(destination); }
      }
      return null;
    };
  });
  document.querySelector('#pages').append(element);
  return page;
}

function removePage(id) {
  const page = pages.get(id);
  if (!page) return;
  pages.delete(id);
  favicons.cancel(page);
  clearTimeout(page.timeout);
  page.cleanup?.();
  page.element.contentWindow?.stop();
  page.element.remove();
  controller.frames = controller.frames.filter(frame => frame !== page.frame);
  page.frame.fetchHandler.trackedClients.clear();
  // Removing the browsing context terminates its page timers and workers.
}

function installWebsiteScrolling(page,pageWindow){
 if(preferences.scrolling?.enabled!==true){page.scrolling?.destroy();page.scrolling=null;return;}
 if(page.scrolling){page.scrolling.update(preferences.scrolling);return;}
 const doc=pageWindow.document,key='__voidScroll'+crypto.randomUUID().replaceAll('-',''),script=doc.createElement('script');script.setAttribute('data-void-ready','');
 script.textContent=`Object.defineProperty(globalThis,${JSON.stringify(key)},{configurable:true,value:(${pageScrollingSource})(${JSON.stringify(preferences.scrolling)})});`;
 try{(doc.head||doc.documentElement).append(script);page.scrolling=pageWindow[key];delete pageWindow[key];}catch{}finally{script.remove();}
}

async function command(message) {
  const { type, id } = message;
  if(type==='metrics'){
    const page=pages.get(activeId);let pagePerformance=null,storage=null,cacheEntries=null;
    try{
      if(page&&!page.loading){const perf=page.element.contentWindow.performance,entry=perf.getEntriesByType('navigation')[0];
        pagePerformance={url:page.url,loadTime:entry?.loadEventEnd>0?entry.loadEventEnd-entry.startTime:null,fcp:perf.getEntriesByName('first-contentful-paint')[0]?.startTime??null,resources:perf.getEntriesByType('resource').length};}
    }catch{}
    try{storage=await navigator.storage?.estimate?.();}catch{}
    try{let count=0;for(const key of await caches.keys())count+=(await(await caches.open(key)).keys()).length;cacheEntries=count;}catch{}
    send('metrics',{requestId:message.requestId,activeRequests:requestCounters.active,completedRequests:requestCounters.completed,endpoint:`${location.protocol==='https:'?'wss':'ws'}://${location.host}/wisp/`,lastRoundTrip,storage,cacheEntries,pagePerformance,liveFrames:pages.size});return;
  }
  if(type==='diagnostic'){
    const start=performance.now();
    try{
      const response=await controller.transport.request(new URL('https://example.com/'),'GET',null,[],AbortSignal.timeout(10000));
      await response.body?.cancel?.();
      lastRoundTrip=Math.round(performance.now()-start);
      send('diagnostic',{ok:response.status>=200&&response.status<400,status:response.status,duration:Math.round(performance.now()-start),message:'The test destination returned an unsuccessful response.'});
    }catch{send('diagnostic',{ok:false,message:'The proxy connection test failed. The destination or network may be unavailable.'});}
    return;
  }
  if(type==='bookmark-icons'){bookmarkIcons.reconcile(message.entries);return;}
  if (type === 'preferences') { preferences = { ...preferences, ...message.preferences }; searchIcons.reconcile(preferences.searchIcons);for(const page of pages.values())page.installScrolling?.(); return; }
  if (type === 'select') {
    activeId = id;
    for (const page of pages.values()) page.element.hidden = page.id !== id;
    if (pages.has(id)) state(pages.get(id));
    return;
  }
  if (type === 'close') { removePage(id); return; }
  if (type === 'clear') {
    for (const key of [...pages.keys()]) removePage(key);
    searchIcons.clear();bookmarkIcons.clear();favicons.clear();
    controller.cookieJar.clear();
    await controller.persistCookies();
    await controller.propagateCookieSync([], { clear: true });
    localStorage.clear(); sessionStorage.clear();
    for (const key of await caches.keys()) await caches.delete(key);
    const databases = await indexedDB.databases?.() || [];
    await Promise.all(databases.filter(db => db.name !== '__scramjet_controller').map(db => new Promise((done, fail) => {
      const req = indexedDB.deleteDatabase(db.name); req.onsuccess = done; req.onerror = fail;
      req.onblocked = () => fail(new Error('Site data is still open in another window'));
    })));
    send('cleared'); return;
  }
  let page = pages.get(id);
  if (type === 'go') {
    const url = webUrl(message.url);
    if (!url) return;
    page ||= createPage(id);
    page.pending = 'push';
    page.url = url;
    page.title = new URL(url).hostname;
    busy(page);
    page.frame.go(url); return;
  }
  if (!page) return;
  if (type === 'reload') {
    page.pending = 'replace'; busy(page);
    if (page.url !== page.history[page.index]) page.frame.go(page.url);
    else page.frame.reload();
  }
  if (type === 'stop') { page.element.contentWindow?.stop();favicons.cancel(page); clearTimeout(page.timeout); page.loading = false;page.loadStage='stopped'; state(page); }
  if (type === 'back' || type === 'forward') {
    const next = page.index + (type === 'back' ? -1 : 1);
    if (next >= 0 && next < page.history.length) {
      page.index = next; page.pending = 'traverse';
      page.url = page.history[next]; state(page);
      page.frame[type]();
    }
  }
}

async function boot() {
  if (!navigator.serviceWorker) throw new Error('A secure browser context is required');
  const initialWorker = navigator.serviceWorker.controller;
  const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
  await registration.update();
  const installing = registration.installing || registration.waiting;
  if (installing && installing.state !== 'activated') await new Promise((done, fail) => {
    const changed = () => {
      if (installing.state === 'activated') { installing.removeEventListener('statechange', changed); done(); }
      if (installing.state === 'redundant') { installing.removeEventListener('statechange', changed); fail(new Error('Proxy worker could not activate')); }
    };
    installing.addEventListener('statechange', changed); changed();
  });
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller || navigator.serviceWorker.controller !== registration.active) {
    await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
  }
  // Start page frames from a document fetched under the current worker. Some
  // embedded browsers expose clients.claim() before routing descendant loads.
  if (initialWorker !== navigator.serviceWorker.controller) {
    location.reload();
    await new Promise(() => {});
  }
  const transport = new EpoxyTransport({ wisp: `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/wisp/` });
  await transport.init();
  controller = new $scramjetController.Controller({ serviceworker: navigator.serviceWorker.controller, transport,
    config: { prefix: '/proxy/', scramjetPath: '/vendor/scramjet/scramjet.js', injectPath: '/vendor/scramjet-controller/controller.inject.js', wasmPath: '/vendor/scramjet/scramjet.wasm' } });
  await controller.wait();
  requestCounters=handleReleasedFrames(controller,counts=>{
    clearTimeout(requestNotice);requestNotice=setTimeout(()=>send('requests',counts),80);
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    controller.serviceWorkerController = navigator.serviceWorker.controller;
    controller.guardServiceWorkerRevive = false;
    controller.setupMessagePort();
  });
}

const ready = boot();
window.addEventListener('message', async event => {
  const shellPort = Number(location.port) - 1;
  if (event.source !== parent || ![`http://localhost:${shellPort}`, `http://127.0.0.1:${shellPort}`].includes(event.origin)
    || event.data?.type !== 'void-connect' || !event.ports[0] || channel) return;
  channel = event.ports[0];
  try {
    await ready;
    channel.onmessage = event => { command(event.data).catch(() => send('data-error', { message: 'Site data could not be cleared. Close other VOID III windows and try again.' })); };
    channel.start(); send('ready',{info:{engine:'Scramjet',version:$scramjet.versionInfo.version,transport:'Epoxy / Wisp',worker:'Active'}});
  } catch { send('fatal', { message: 'The browsing session could not start. Reload VOID III to reconnect.' }); }
});
ready.catch(() => {});
