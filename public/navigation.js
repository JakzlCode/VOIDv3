import { destination, isInternal, pageTitle, isSettings, isSearchInput } from './utils.js';
import { settings } from './settings.js';

export class Navigation {
  constructor(tabs, proxy, render, toast) { Object.assign(this, { tabs, proxy, render, toast }); }
  go(input, tab = this.tabs.active, source = 'direct') {
    let url;
    try { url = destination(input,settings.searchEngine,settings.customSearchEngines,settings.searchEngineOverrides); } catch (error) {
      if(/^https?:/i.test(String(input).trim())&&!/credentials/i.test(error.message)){
        if(isSettings(tab.url))tab=this.tabs.create();
        if(tab.loading)this.proxy.send('stop',{id:tab.id});
        tab.requestedUrl=String(input).trim();tab.error=error.message;tab.errorKind='invalid-url';tab.errorCode=null;tab.errorDetail=null;tab.remoteStatus=0;tab.loading=false;tab.loadStage='error';this.render();
      }else this.toast(error.message);
      return;
    }
    if(isSettings(url)){this.select(this.tabs.openSettings(url).id);return;}
    const search=isSearchInput(input);
    if(search&&source==='address'&&!settings.addressSearch){this.toast('Enter a website URL, or enable address bar search in Settings.');return;}
    if(search&&source!=='direct'&&settings.searchNewTab)tab=this.tabs.create();
    Object.assign(tab,{requestedUrl:null,errorKind:null,errorCode:null,errorDetail:null,remoteStatus:0,dismissedError:null});
    if (isInternal(url)) {
      if(tab.loading)this.proxy.send('stop',{id:tab.id});
      if (!isInternal(tab.url) && !['void://newtab','void://home'].includes(url)) { tab = this.tabs.create(url); }
      else if (!isInternal(tab.url)) { tab.home = true; tab.url = url; tab.title = pageTitle(url); }
      else { tab.url = url; tab.title = pageTitle(url); }
      tab.error = null; tab.loading = false;
    } else {
      if (source!=='drop' && isSettings(tab.url)) tab = this.tabs.create();
      tab.retryUrl=url;tab.url = url; tab.home = false; tab.loading = true; tab.loadStarted=performance.now();tab.loadStage=this.proxy.ready===false?'connecting':'loading'; tab.error = null; tab.initialized = true;
      tab.title = pageTitle(url);
      this.proxy.send('go', { id: tab.id, url });
    }
    this.select(tab.id);
  }
  select(id) {
    const tab = this.tabs.tabs.find(tab => tab.id === id);
    if (!tab) return;
    this.tabs.activeId = id;
    if (!tab.initialized && !isInternal(tab.url)) {
      tab.initialized = true; tab.loading = true;tab.loadStarted=performance.now();tab.loadStage=this.proxy.ready===false?'connecting':'loading';
      const history=tab.restoreHistory,title=tab.restoredTitle;
      delete tab.restoreHistory;delete tab.restoredTitle;
      this.proxy.send('go', { id, url: tab.url, ...(history?{history}:{}), ...(title?{title}:{}) });
    }
    this.proxy.send('select', { id: !isInternal(tab.url) && !tab.home ? id : null });
    this.render();
  }
  back() {
    const tab = this.tabs.active;
    if (tab.home || isInternal(tab.url)) return;
    if (tab.index > 0||tab.history[tab.index]&&tab.history[tab.index]!==tab.url&&(tab.loading||tab.error||tab.loadStage==='stopped')) this.proxy.send('back', { id: tab.id });
    else if (tab.index === 0) { tab.home = true; tab.url = 'void://newtab'; tab.title = 'New tab'; this.select(tab.id); }
  }
  home() {
    const tab=this.tabs.active;
    if(isSettings(tab.url)){const home=this.tabs.tabs.find(item=>item.url==='void://home')||this.tabs.create('void://home');Object.assign(home,{requestedUrl:null,error:null,loading:false,remoteStatus:0});this.select(home.id);return;}
    tab.home=true;tab.url='void://home';tab.title='Home';tab.loading=false;tab.error=null;tab.requestedUrl=null;tab.remoteStatus=0;this.select(tab.id);
  }
  forward() {
    const tab = this.tabs.active;
    if (tab.home && tab.history.length) { tab.home = false; tab.url = tab.history[tab.index]; tab.title = pageTitle(tab.url); this.select(tab.id); }
    else if (tab.index < tab.history.length - 1) this.proxy.send('forward', { id: tab.id });
  }
  reload() {
    const tab = this.tabs.active;
    if(tab.requestedUrl){this.go(tab.requestedUrl,tab);return;}
    if (isInternal(tab.url) || tab.home) return;
    if (tab.loading) this.proxy.send('stop', { id: tab.id });
    else { tab.loading = true;tab.loadStarted=performance.now();tab.loadStage=this.proxy.ready===false?'connecting':'loading'; tab.error = null;tab.errorKind=null;tab.errorCode=null;tab.errorDetail=null;tab.remoteStatus=0;tab.dismissedError=null; this.proxy.send('reload', { id: tab.id }); this.render(); }
  }
  close(id,remember=true) { this.proxy.send('close', { id }); this.tabs.close(id,remember); this.select(this.tabs.activeId); }
  duplicate(source){const tab=this.tabs.duplicate(source);if(tab)this.select(tab.id);}
  reopen() { const tab=this.tabs.reopen();if(tab)this.select(tab.id);else this.toast('No closed tabs to reopen.'); }
}
