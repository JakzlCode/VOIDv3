import {recommendedMaximum} from './request-budget.js';
import {syncSliderControl} from './slider-control.js';
import {parseList,inventory,configuration,exportList,maxBytes} from './server-list.js';
import {bareServers,bareRoot} from './transport-config.js';
import {settings,updateSettings} from './settings.js';
import {relayUrl} from './relay-config.js';
import {relayStateLabels,relayFailureMessage,copyableRelayDiagnostics} from './relay-diagnostics.js';
import {Dropdown} from './components/dropdown.js';
import {showModal} from './components/modal.js';
import {escapeHtml as esc} from './utils.js';

const time=value=>Number.isFinite(value)?new Date(value).toLocaleString():'Not recorded';
const duration=value=>Number.isFinite(value)?`${Math.round(value)} ms`:'Not measured';
const field=(label,value)=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
const addForm=`<form class="url-setting relay-add" id="relay-add-form" novalidate><h3>Add custom server</h3><label for="relay-endpoint">WSS or HTTPS Bare endpoint</label><input id="relay-endpoint" type="url" placeholder="wss://server.example/wisp/" maxlength="2048" required autocomplete="off" spellcheck="false"><label for="relay-name">Name (optional)</label><div><input id="relay-name" type="text" maxlength="80" autocomplete="off"><button class="quiet-button" type="submit">Add server</button></div></form>`;
const maximumControl=`<div class="request-limit">
 <div class="slider-track"><input type="range" data-request-limit aria-label="Maximum simultaneous requests" min="4" max="64" step="4" aria-describedby="request-recommendation"><i aria-hidden="true"></i></div>
 <output></output><small id="request-recommendation"></small>
 <small data-high-limit hidden>High concurrency can increase CPU use, memory use and network congestion on lower-end devices.</small>
</div>`;
const schedulingRows=`
 <div class="setting-row" id="scheduling-mode-row"><div class="setting-label"><h2>Concurrency mode</h2></div><div class="setting-control" data-relay-choice="adaptive"></div></div>
 <div class="setting-row"><div class="setting-label"><h2>Maximum simultaneous requests</h2></div><div class="setting-control">${maximumControl}</div></div>`;
export function quickRelayControl(key){
 if(key==='scheduling')return `<div class="quick-scheduling">${schedulingRows}</div>`;
 if(key==='relayCustom')return addForm.replace('<h3>Add custom server</h3>','');
 const field={transport:'transport',relayMode:'mode',relayFallback:'fallback',relayPreferred:'preferred'}[key];
 return `<div data-relay-choice="${field}"></div>`;
}
export function relaySettingsMarkup(){return `<section class="settings-group relay-settings" id="wisp-settings">
 <h2>Transport Servers</h2>
 <div data-relay-supported hidden>
  <div class="setting-row" id="transport-mode-row"><div class="setting-label"><h2>Transport Mode</h2></div><div class="setting-control"><div data-relay-choice="transport"></div></div></div>
  <div data-bare-panel hidden>
   <p class="control-note">Use only a trusted, authorized server. It can read HTTPS content, passwords and cookies. Only Wisp supports website WebSockets. Hybrid is experimental. Switching stops active requests and sockets.</p>
   <form class="url-setting relay-add" id="bare-form" novalidate><label for="bare-root">Bare server base URL</label><input id="bare-root" type="url" placeholder="https://server.example/bare/" maxlength="2048" autocomplete="off" spellcheck="false"><label for="bare-backup">Second authorized server (optional)</label><div><input type="url" id="bare-backup" maxlength="2048" autocomplete="off" spellcheck="false"><button class="quiet-button" type="submit">Save and test</button></div></form>
   <p data-bare-status class="control-note" role="status"></p>
  </div>
  <details id="request-scheduling" class="relay-diagnostics"><summary class="disclosure-heading"><span class="disclosure-label">Request scheduling</span></summary><p class="control-note">The maximum applies across transports. Each destination origin has 12 slots. Wisp uses up to six connections per host. Browser and server limits may reduce overlap.</p>
   ${schedulingRows}
  </details>
  <div data-wisp-panel>
  <dl class="proxy-info" data-relay-overview aria-label="Wisp connection overview"></dl>
  <p class="control-note" data-relay-fallback hidden>The selected server is unavailable. Automatic fallback is active.</p>
  <div class="setting-row" id="relay-mode-row"><div class="setting-label"><h2>Connection mode</h2></div><div class="setting-control"><div data-relay-choice="mode"></div></div></div>
  <div class="setting-row" id="relay-preferred-row"><div class="setting-label"><h2>Preferred server</h2></div><div class="setting-control relay-preferred"><div data-relay-choice="preferred"></div></div></div>
  <div class="setting-row" id="relay-fallback-row"><div class="setting-label"><h2>If the selected server fails</h2></div><div class="setting-control"><div data-relay-choice="fallback"></div></div></div>
  <p class="control-note">Third-party relays handle browsing traffic. Use only trusted, authorized endpoints. Bare operators can read HTTPS content and credentials. Changing active Bare roots stops active requests and sockets. In Manual mode Hybrid uses the first selected Bare root and your preferred Wisp relay with its fallback rule.</p>
  <div class="relay-actions" data-drop>
   <input type="file" accept=".csv,.json,.txt,.md,.markdown" hidden data-picker>
   <button class="quiet-button" data-import>Import Server List</button>
   <button class="quiet-button" data-export>Export Server List</button>
   <button class="quiet-button" data-clear>Clear Imported Servers</button>
   <span class="control-note">Drop CSV, JSON, Markdown or TXT here · 512 KiB · 200 custom and imported servers</span>
  </div>
  <details class="relay-diagnostics"><summary class="disclosure-heading"><span class="disclosure-label">Host your own server</span></summary>
   <p>Wisp carries network streams over WSS. Use <a target="_blank" rel="noopener noreferrer" href="https://github.com/MercuryWorkshop/wisp-js">wisp-js</a> with WebSocket upgrades enabled. <a target="_blank" rel="noopener noreferrer" href="https://github.com/tomphttp/bare-server-node">Bare Server Node</a> forwards HTTP via a v3 root. Website sockets require Wisp.</p>
   <p>Check provider rules first. Use a maintained Node host, trusted TLS certificates and private authenticated network access. Restrict clients and outbound destinations, block private and metadata targets, limit requests and bandwidth, monitor resource costs and patch regularly. Never run an open proxy or put keys in a URL.</p>
   <p>Enter the WSS path or HTTPS Bare root below. For Bare, allow authorized origins, OPTIONS and X-Bare request and exposed response headers. Local files may send a null origin, which cannot authenticate a client. Use network access controls. Test with an idle browser, then open a permitted page. Check TLS, upgrades, root versions and CORS if validation fails.</p>
  </details>
  <div class="setting-row"><h3>Server list</h3><div data-relay-choice="view"></div></div>
  <p class="control-note">Test all checks enabled servers in this transport mode. Wisp needs idle requests and closed website sockets for HTTPS validation. Bare tests check v3 discovery and the Example Domain HTTPS response. Switch away from active Wisp before removing it.</p>
  <div class="relay-actions"><button type="button" class="quiet-button" data-relay-test-all>Test all</button><button type="button" class="quiet-button" data-relay-cancel hidden>Cancel tests</button><button type="button" class="quiet-button" data-relay-restore>Restore defaults</button></div>
  <p class="control-note" data-relay-progress role="status"></p>
  <div class="relay-list" data-relay-list role="list" aria-label="Transport servers"></div>
  <div data-pages hidden><button class="quiet-button" data-prev>Previous</button> <span data-count></span> <button class="quiet-button" data-next>Next</button></div>
  ${addForm}
  <p data-relay-result class="control-note" role="status" aria-live="polite"></p>
  <details class="relay-diagnostics"><summary class="disclosure-heading"><span class="disclosure-label">Connection diagnostics</span></summary><dl class="proxy-info" data-relay-detail></dl><h3>Recent connection events</h3><ol data-relay-events></ol><p class="control-note">Copied diagnostics include relay hostnames, which may reveal your network setup. Custom paths, queries and names are excluded.</p><div class="relay-actions"><button type="button" class="quiet-button" data-relay-copy>Copy diagnostics</button></div><textarea data-relay-copy-text readonly hidden aria-label="Connection diagnostics"></textarea></details>
  </div>
 </div>
 <p class="control-note" data-relay-unavailable>Wisp management is available in the standalone application.</p>
 <p class="control-note" data-wisp-note>Public Wisp servers are operated by third parties. Use servers you trust. HTTPS protects encrypted website traffic, but relay operators may still observe connection metadata.</p>
</section>`;}

export class RelaySettings {
 constructor(root,{snapshot,action,toast,quick=false}){
  Object.assign(this,{root,quick,snapshot,action,toast,pending:false});this.widgets=[];this.rows=new Map();
  const choices=(items)=>items.map(([value,label])=>({value,label}));
  const make=(key,options,value,label,onChange)=>{const host=root.querySelector(`[data-relay-choice="${key}"]`);if(!host)return;const d=new Dropdown(host,{options,value,label,onChange});this.widgets.push(d);return d;};
  const configure=patch=>updateSettings({requestScheduling:{...settings.requestScheduling,...patch}});
  this.adaptive=make('adaptive',choices([['auto','Adaptive'],['fixed','Fixed']]),settings.requestScheduling.adaptive?'auto':'fixed','Concurrency mode',value=>configure({adaptive:value==='auto'}));
  this.maximum=root.querySelector('[data-request-limit]');
  if(this.maximum){
   const limit=this.maximum,item={min:4,max:64,default:recommendedMaximum(),unit:'',displayDefaultValue:true,marker:'Recommended'};
   const box=limit.closest('.request-limit');
   box.querySelector('small').textContent='Recommended: '+item.default+' (estimate)';
   this.syncLimit=()=>{
    const value=settings.requestScheduling.maximum;
    // Older profiles may contain an intermediate integer. Keep it until edited.
    const step=value%4?'1':'4';if(limit.step!==step)limit.step=step;
    syncSliderControl(limit,box.querySelector('output'),item,value);
    box.querySelector('[data-high-limit]').hidden=value<48;
   };
   limit.oninput=()=>configure({maximum:Math.round(+limit.value/4)*4});
  }
  this.transport=make('transport',choices([['wisp','Wisp Only'],['bare','Bare v3 Only — Experimental'],['hybrid','Hybrid — Wisp + Bare v3']]),settings.transport.mode,'Transport Mode',mode=>updateSettings({transport:{...settings.transport,mode}}));
  const find=s=>root.querySelector(s);
  this.mode=make('mode',choices([['automatic','Automatic'],['manual','Manual']]),settings.relays.mode,'Connection mode',mode=>this.run('configure',{...this.config(),mode,...(mode==='manual'&&this.snapshot()?.activeRelay?{preferred:this.snapshot().activeRelay}:{})}));
  this.preferred=make('preferred',[{value:settings.relays.preferred,label:display(settings.relays.preferred)}],settings.relays.preferred,'Preferred Wisp server',value=>{if(value!==this.config().preferred)return this.snapshot()?.activeRelay?this.run('switch',value):this.run('configure',{...this.config(),mode:'manual',preferred:value});});
  this.fallback=make('fallback',choices([['yes','Automatically fall back'],['no','Stay on selected server']]),settings.relays.fallback?'yes':'no','Manual server failure behavior',value=>this.run('configure',{...this.config(),fallback:value==='yes'}));
  const form=find('#relay-add-form');
  if(form)form.onsubmit=async event=>{
   event.preventDefault();
   try{
    const raw=find('#relay-endpoint').value.trim(),type=/^wss:/i.test(raw)?'wisp':'bare';
    const endpoint=this.validate(raw,type);
    if(await this.save([...inventory(settings),{endpoint,type,name:find('#relay-name').value,enabled:true}]))form.reset();
   }catch(error){this.feedback(error.message);}
  };
  if(quick){this.sync();return;}
  this.endpoint=root.querySelector('#bare-root');
  this.backup=root.querySelector('#bare-backup');
  this.backup.oninput=()=>this.backup.setCustomValidity('');
  this.endpoint.oninput=()=>this.endpoint.setCustomValidity('');
  root.querySelector('#bare-form').onsubmit=async event=>{
   event.preventDefault();if(settings.transport.mode==='wisp')return;
   const endpoint=bareRoot(this.endpoint.value);
   if(!endpoint||/\/v(?!3\/?$)\d+\/?$/i.test(this.endpoint.value)){this.endpoint.setCustomValidity('Enter an HTTPS base URL without credentials, query or fragment. HTTP is limited to loopback.');this.endpoint.reportValidity();return;}
   this.endpoint.value=endpoint;
   const backup=bareRoot(this.backup.value);
   if(this.backup.value&&(!backup||backup===endpoint||/\/v(?!3\/?$)\d+\/?$/i.test(this.backup.value))){this.backup.setCustomValidity('Enter a different authorized server root.');this.backup.reportValidity();return;}
   if(endpoint!==settings.transport.endpoint||backup!==(settings.transport.backup||'')){
    const rows=inventory(settings),other=rows.filter(r=>r.type==='wisp'||![endpoint,backup].includes(r.endpoint));
    const chosen=[endpoint,backup].filter(Boolean).map(url=>({...rows.find(r=>r.endpoint===url),endpoint:url,type:'bare',enabled:true}));
    await this.save([...chosen,...other.map(r=>r.type==='bare'&&[settings.transport.endpoint,settings.transport.backup].includes(r.endpoint)?{...r,enabled:false}:r)]);
   }
   else try{await this.action('test-bare');}catch(error){this.toast(error.message);}
   this.sync();
  };
  this.filter='all';this.page=0;
  this.view=make('view',choices([['all','All servers'],['wisp','Wisp'],['bare','Bare v3']]),'all','Server view',value=>{this.filter=value;this.page=0;this.sync();});

  find('[data-prev]').onclick=()=>{this.page--;this.sync();};
  find('[data-next]').onclick=()=>{this.page++;this.sync();};
  find('[data-relay-test-all]').onclick=()=>this.check(this.servers());
  find('[data-relay-cancel]').onclick=()=>this.action('cancel').catch(error=>this.feedback(error.message));
  find('[data-relay-restore]').onclick=async()=>{
   if(await showModal({title:'Restore transport defaults?',body:'<p>Remove manual and imported servers and restore automatic Wisp Only. Active requests and sockets will stop.</p>',confirm:'Restore defaults'})){
    await this.action('restore-servers');this.sync();
   }
  };
  find('[data-relay-list]').onclick=async event=>{
   const button=event.target.closest('button[data-relay-action]');if(!button)return;
   const rows=inventory(settings),row=rows.find(r=>r.endpoint===button.closest('[data-relay-endpoint]').dataset.relayEndpoint);
   if(!row)return;
   const action=button.dataset.relayAction;
   if(action==='test')return this.check([row]);
   if(action==='switch'){
    if(row.type==='wisp')return this.run('switch',row.endpoint);
    const next=configuration(settings,[row,...rows.filter(r=>r!==row)]);
    updateSettings({transport:next.transport,relays:{...settings.relays,mode:'manual',preferred:this.snapshot().activeRelay||settings.relays.preferred}});this.sync();return;
   }
   if(action==='remove'){
    if(await showModal({title:'Remove server?',body:'<p>'+esc(display(row.endpoint))+'</p>',confirm:'Remove',danger:true}))await this.save(inventory(settings).filter(r=>r.endpoint!==row.endpoint));
   }else if(action==='edit'){
    const revision=JSON.stringify([settings.relays,settings.transport]);
    const pending=showModal({title:'Edit server',body:'<div class="url-setting relay-add"><label>Name<input id="server-name" maxlength="80"></label><label>Endpoint<input id="server-url" type="url" maxlength="2048" autocomplete="off"></label></div>',confirm:'Save'});
    const name=document.querySelector('#server-name'),url=document.querySelector('#server-url'),previous=row.endpoint;
    name.value=row.name;url.value=display(previous);
    if(await pending){
     try{
      if(revision!==JSON.stringify([settings.relays,settings.transport]))throw Error('Configuration changed. Reopen the editor.');
      row.name=name.value;
      if(url.value!==display(previous))row.endpoint=this.validate(url.value,row.type);
      await this.save(rows,settings.relays.preferred===previous?row.endpoint:undefined);
     }catch(error){this.feedback(error.message);}
    }
   }
  };
  find('[data-relay-list]').onchange=async event=>{
   const input=event.target.closest('[data-relay-enabled]');if(!input)return;
   const rows=inventory(settings),row=rows.find(r=>r.endpoint===input.closest('[data-relay-endpoint]').dataset.relayEndpoint);
   row.enabled=input.checked;await this.save(rows);this.sync();
  };
  const picker=find('[data-picker]'),drop=find('[data-drop]');
  find('[data-import]').onclick=()=>picker.click();
  picker.onchange=()=>{this.importFile(picker.files[0]);picker.value='';};
  drop.ondragover=e=>e.preventDefault();
  drop.ondrop=e=>{e.preventDefault();this.importFile(e.dataTransfer.files[0]);};
  find('[data-clear]').onclick=async()=>{
   if(await showModal({title:'Clear imported servers?',body:'<p>Keep built-in and manually added servers. Switch away from any active imported Wisp relay first.</p>',confirm:'Clear imported servers',danger:true}))await this.save(inventory(settings).filter(r=>!r.imported));
  };
  find('[data-export]').onclick=()=>{
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([exportList(inventory(settings))],{type:'application/json'}));
   a.download='void-servers.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  root.querySelector('[data-relay-copy]').onclick=async()=>{const value=copyableRelayDiagnostics(this.snapshot());try{await navigator.clipboard.writeText(value);this.feedback('Diagnostics copied.');}catch{const box=root.querySelector('[data-relay-copy-text]');box.value=value;box.hidden=false;box.focus();box.select();this.feedback('Clipboard unavailable. Copy the selected diagnostic text.');}};
  this.sync();
 }
 validate(raw,type){
  const endpoint=type==='bare'?bareRoot(raw):relayUrl(raw);
  if(!endpoint||/[?#\s]/.test(raw)||type==='bare'&&/\/v(?!3\/?$)\d+\/?$/i.test(raw))throw Error('Use a WSS endpoint or HTTPS Bare v3 root without credentials, query or fragment.');
  return endpoint;
 }
 async save(rows,preferred){
  try{
   const next=configuration(settings,rows,preferred);
   if(JSON.stringify(next.relays)!==JSON.stringify(settings.relays)&&!await this.run('configure',next.relays))return false;
   const persisted=updateSettings({transport:next.transport});
   if(!persisted){this.feedback('Applied for this session. Browser storage is unavailable.');return false;}
   await this.action('configuration-changed');this.sync();this.feedback('Configuration saved.');return true;
  }catch(error){this.feedback(error.message);return false;}
 }
 async importFile(file){
  if(!file)return;
  try{
   if(file.size>maxBytes||!/[.](txt|md|markdown|json|csv)$/i.test(file.name))throw Error('Choose CSV, JSON, Markdown or TXT up to 512 KiB.');
   const buf=new Uint8Array(await file.arrayBuffer());
   const encoding=buf[0]===255&&buf[1]===254?'utf-16le':buf[0]===254&&buf[1]===255?'utf-16be':'utf-8';
   const result=parseList(new TextDecoder(encoding,{fatal:true}).decode(buf),file.name,inventory(settings));
   if(this.destroyed)return;
   const {servers,wisp,bare,duplicates,invalid,unsupported}=result;
   const body='<p>'+servers.length+' valid · '+wisp+' Wisp · '+bare+' Bare v3 · '+duplicates+' duplicates · '+invalid+' invalid · '+unsupported+' unsupported or ambiguous</p><p>Speeds are provider claims. Imported servers start disabled. Verify the operator before enabling.</p><ol class="server-preview">'+servers.map(r=>'<li>'+esc([r.name,r.provider,r.endpoint,r.version,r.download&&'↓ '+r.download,r.upload&&'↑ '+r.upload].filter(Boolean).join(' · '))+'</li>').join('')+'</ol>';
   if(!servers.length||invalid||unsupported)await this.action('import-failed');
   if(await showModal({title:'Review server list',body,confirm:servers.length?'Import servers':'Close',cancel:servers.length?'Cancel':null})&&servers.length&&!this.destroyed)await this.save([...inventory(settings),...servers]);
  }catch(error){this.feedback(error.message);await this.action('import-failed');}
 }
 servers(info=this.snapshot()){
  const stats=new Map((info.pool||[]).map(m=>[m.endpoint,m]));
  return [...info.relays.map(r=>({...r,type:'wisp'})),...bareServers(settings.transport).map(r=>({...r,type:'bare'}))].map(r=>{
   const m=stats.get(r.endpoint),bare=r.type==='bare',test=bare?info.bareTests?.get(r.endpoint):r.lastTest;
   return {...r,lastTest:test,lastSuccess:Math.max(r.lastSuccess||0,m?.lastSuccess||0,test?.ok?test.time:0)||null,
    active:bare?m?.state==='CONNECTED':r.active,selected:bare?settings.transport.endpoint===r.endpoint:info.config.preferred===r.endpoint,
    unsupported:m?.unsupported||test?.unsupported&&!(m?.lastSuccess>test.time),connecting:m?.state==='CONNECTING',unavailable:m?.state==='UNAVAILABLE',
    cooldownUntil:Math.max(m?.cooldownUntil||0,r.cooldownUntil||0,test?.until||0),
    latency:m?.latencyMs??r.latency,discovery:m?.discovery??test?.discovery,bytesPerMs:m?.bytesPerMs??r.bytesPerMs,
    requests:m?.active??(r.active&&!bare?info.activeRequests:null),capacity:m?Math.min(m.limit,info.effective):r.active?info.effective:null};
  });
 }
 eligible(r){
  const mode=settings.transport.mode;
  return r.enabled&&(mode==='hybrid'||mode===r.type)&&!(r.cooldownUntil>Date.now());
 }
 async check(rows){
  const eligible=rows.filter(r=>this.eligible(r));
  if(!eligible.length)return this.feedback('No enabled servers eligible in this transport mode.');
  await this.run('check-servers',eligible);
 }
 config(){return this.snapshot()?.config||settings.relays;}
 feedback(message){if(this.destroyed)return;
  if(this.quick){if(message)this.toast(message);return;}
  this.root.querySelector('[data-relay-result]').textContent=message;}
 async run(action,value){
  if(action==='configure'&&(!this.snapshot()||settings.transport.mode==='bare')){
   updateSettings({relays:value});this.sync();return true;
  }
  if(action==='configure'&&value.mode!==this.config().mode&&this.snapshot()?.management?.kind==='test'){
   await this.action('cancel');await this.inflight?.catch(()=>{});
  }
  if(this.pending){
   if(action==='configure'&&value.mode!==this.config().mode)this.nextMode=value.mode;
   return false;
  }
  this.pending=true;this.feedback('');this.sync();
  try{const result=await (this.inflight=this.action(action,value));if(action==='check-servers'||action==='test'||action==='test-all')this.feedback('Testing finished. See each server’s result.');else if(action==='switch'||result?.activeRelay!==this.lastActive)this.feedback('Connection validated and selected.');else this.feedback('Configuration saved.');return true;}
  catch(error){this.feedback(error.name==='AbortError'?'Testing cancelled.':error.kind&&error.kind!=='configuration'?relayFailureMessage(error.kind):error.message);return false;}
  finally{
   this.pending=false;this.sync();
   const mode=this.nextMode;delete this.nextMode;
   if(mode&&mode!==this.config().mode)this.run('configure',{...this.config(),mode});
  }
 }
 sync(info=this.snapshot()){
  if(this.destroyed)return;const supported=!!info;
  const c=info?.config||settings.relays,bare=settings.transport.mode==='bare';
  const busy=this.pending||!!info?.management||['CONNECTING','RECOVERING','DEGRADED'].includes(info?.state);
  this.transport?.setValue(settings.transport.mode);
  this.adaptive?.setValue(settings.requestScheduling.adaptive?'auto':'fixed');
  this.syncLimit?.();
  this.mode?.setValue(c.mode);
  this.fallback?.setValue(c.fallback?'yes':'no');
  if(this.preferred){
   this.preferred.setOptions((info?.relays||[]).filter(r=>r.enabled).map(r=>({value:r.endpoint,label:r.name?`${r.name} — ${display(r.endpoint)}`:display(r.endpoint)})));
   this.preferred.setValue(c.preferred);
  }
  for(const widget of [this.preferred,this.fallback])if(widget)widget.trigger.disabled=bare||c.mode!=='manual'||(busy&&!!(info?.activeRelay||info?.management));
  if(this.quick)return;
  this.root.querySelector('[data-relay-supported]').hidden=!supported;this.root.querySelector('[data-relay-unavailable]').hidden=supported;if(!info)return;


  this.root.querySelector('[data-bare-panel]').hidden=settings.transport.mode==='wisp';
  this.root.querySelector('[data-relay-overview]').hidden=bare;
  this.root.querySelector('[data-wisp-note]').hidden=bare;
  if(this.savedEndpoint!==settings.transport.endpoint){
   this.endpoint.value=this.savedEndpoint=settings.transport.endpoint;this.endpoint.setCustomValidity('');
  }
  if(this.savedBackup!==(settings.transport.backup||'')){
   this.backup.value=this.savedBackup=settings.transport.backup||'';this.backup.setCustomValidity('');
  }
  this.root.querySelector('[data-bare-status]').textContent=info.bareReady?'Bare v3 advertised · HTTP only'+(info.error?' · One endpoint unavailable':''):info.error||(!settings.transport.endpoint?'Set an authorized Bare server URL to enable Bare traffic.':'Checking Bare server…');
  this.view.setValue(this.filter);
  this.view.trigger.disabled=false;

  this.root.querySelector('#relay-preferred-row').hidden=bare||c.mode!=='manual';this.root.querySelector('#relay-fallback-row').hidden=bare||c.mode!=='manual';
  this.root.querySelector('[data-relay-fallback]').hidden=!info.fallbackActive;
  const overview=field('Connection status',relayStateLabels[info.state]||'Disconnected')+field('Active Wisp endpoint',display(info.activeRelay)||'None')+field('Connection mode',c.mode==='manual'?'Manual':'Automatic')+field('Last successful connection',time(info.lastSuccess))+field('Last connection failure',info.lastFailure?`${relayFailureMessage(info.lastFailure)} · ${time(info.lastFailureAt)}`:'None recorded')+field('Recent WebSocket handshake',duration(info.handshakeMs))+field('Recent HTTPS validation',duration(info.httpsMs))+field('Recovery attempts',String(info.recoveryAttempts))+field('Automatic retry',info.retryScheduledAt?`Attempt ${info.retryAttempt} at ${time(info.retryScheduledAt)}`:'None scheduled')+field('Relay ready',info.ready?'Yes':'No')+field('Active / queued requests',`${info.activeRequests} / ${info.pendingRequests}`);
  if(overview!==this.overview){this.root.querySelector('[data-relay-overview]').innerHTML=overview;this.overview=overview;}
  const list=this.root.querySelector('[data-relay-list]');
  const servers=this.servers(info),visible=servers.filter(r=>this.filter==='all'||r.type===this.filter);
  const pages=Math.max(1,Math.ceil(visible.length/10));
  this.page=Math.max(0,Math.min(this.page,pages-1));
  const slice=visible.slice(this.page*10,this.page*10+10);
  this.root.querySelector('[data-pages]').hidden=pages===1;
  this.root.querySelector('[data-count]').textContent=(this.page+1)+' / '+pages;
  this.root.querySelector('[data-prev]').disabled=!this.page;
  this.root.querySelector('[data-next]').disabled=this.page===pages-1;
  this.root.querySelector('[data-clear]').disabled=!servers.some(s=>s.imported)||this.pending;
  for(const [endpoint,row] of this.rows)if(!slice.some(r=>r.endpoint===endpoint)){row.remove();this.rows.delete(endpoint);}
  for(const [index,relay] of slice.entries()){
   let row=this.rows.get(relay.endpoint);
   if(!row){
    row=document.createElement('div');row.className='relay-row';row.role='listitem';row.dataset.relayEndpoint=relay.endpoint;
    row.innerHTML='<div class="relay-row-info"></div><div class="relay-row-actions"><label class="switch"><input type="checkbox" data-relay-enabled><span></span></label><button class="quiet-button" data-relay-action="test">Test</button><button class="quiet-button" data-relay-action="switch">Select</button>'+(relay.builtin?'':'<button class="quiet-button" data-relay-action="edit">Edit</button><button class="quiet-button" data-relay-action="remove">Remove</button>')+'</div>';
    this.rows.set(relay.endpoint,row);
   }
   if(list.children[index]!==row)list.insertBefore(row,list.children[index]||null);
   const markup=relayRowMarkup(relay,info);
   if(row.infoMarkup!==markup){
    const open=row.querySelector('details')?.open,focused=row.querySelector('summary')===document.activeElement;
    row.querySelector('.relay-row-info').innerHTML=markup;if(open)row.querySelector('details').open=true;
    if(focused)row.querySelector('summary').focus({preventScroll:true});row.infoMarkup=markup;
   }
   for(const el of row.querySelectorAll('button,input')){
    const action=el.dataset.relayAction;
    el.disabled=this.pending||!!info.management||(['switch','test'].includes(action)&&!this.eligible(relay))||(!action||action==='remove')&&relay.type==='wisp'&&relay.active;
    el.setAttribute('aria-label',(action||'Enable')+' '+(relay.name||display(relay.endpoint)));
   }
   row.querySelector('input').checked=relay.enabled;
  }
  for(const selector of ['[data-relay-test-all]','[data-relay-restore]','#relay-add-form button'])this.root.querySelector(selector).disabled=this.pending||!!info.management;
  this.root.querySelector('[data-relay-cancel]').hidden=info.management?.kind!=='test';
  const nextExpiry=Math.min(...servers.map(r=>r.cooldownUntil).filter(t=>t>Date.now()));
  if(nextExpiry!==this.nextExpiry){
   clearTimeout(this.expiryTimer);this.nextExpiry=nextExpiry;
   if(Number.isFinite(nextExpiry))this.expiryTimer=setTimeout(()=>{this.nextExpiry=null;this.sync();},Math.min(2147483647,nextExpiry-Date.now()+1));
  }
  this.root.querySelector('[data-relay-progress]').textContent=info.management?info.management.kind==='test'?`Testing ${info.management.completed} of ${info.management.total} complete${info.management.endpoint?` · ${display(info.management.endpoint)}`:''}`:'Validating selected server…':'';
  const detail=field('State',relayStateLabels[info.state]||'Disconnected')+field('Active relay',display(info.activeRelay)||'None')+field('Mode',c.mode)+field('Generation',String(info.generation))+field('Recovery attempts',String(info.recoveryAttempts))+field('Automatic retry',info.retryScheduledAt?`Attempt ${info.retryAttempt} at ${time(info.retryScheduledAt)}`:'None scheduled')+field('Relay ready',info.ready?'Yes':'No')+field('Relay failovers',String(info.failovers))+field('Active / queued requests',`${info.activeRequests} / ${info.pendingRequests}`);
  if(detail!==this.detail){this.root.querySelector('[data-relay-detail]').innerHTML=detail;this.detail=detail;}
  const events=JSON.stringify(info.recent);if(events!==this.events){this.events=events;this.root.querySelector('[data-relay-events]').innerHTML=info.recent.length?info.recent.slice().reverse().map(e=>`<li>${esc(time(e.time))} — ${esc((e.event?.replaceAll('-',' ')||relayStateLabels[e.state]||'')+(e.id?' · '+e.id:'')+(e.limit?' · limit '+e.limit:'')+(e.failure?' · '+relayFailureMessage(e.failure):'')||(e.recovered?'Connection restored':relayFailureMessage(e.failure)))}</li>`).join(''):'<li>No connection events recorded.</li>';}
  this.lastActive=info.activeRelay;
 }
 destroy(){clearTimeout(this.expiryTimer);this.destroyed=true;this.widgets.forEach(widget=>widget.destroy());}
}

const display=url=>url?.split('?')[0]||'';
export function relayRowMarkup(r,info){
 const scanning=info.management?.kind==='test'&&info.management.endpoint===r.endpoint||r.connecting,bare=r.type==='bare',test=r.lastTest;
 const status=scanning?'Scanning…':!r.enabled?'Disabled':r.unsupported?'Unsupported':r.cooldownUntil>Date.now()?'Cooling down':r.unavailable||r.lastFailureAt>=(r.lastSuccess||1)||test?.ok===false&&test.time>=(r.lastSuccess||1)&&test.kind!=='cancelled'?'Unavailable':r.active?'Available':r.lastSuccess?'Available (last check)':'Untested';
 const metrics=[bare?'Bare v3 · HTTP only':'Wisp · HTTP and WebSockets',r.builtin?'Built-in':r.imported?'Imported':'Custom',r.provider,r.version&&'Listed version '+r.version,
 r.download&&'Advertised download '+r.download,r.upload&&'Advertised upload '+r.upload,
 r.bytesPerMs!=null?'Measured '+(r.bytesPerMs/1000).toPrecision(3)+' MB/s':'Speed unmeasured',
 r.requests!=null?'Active '+r.requests+' / '+r.capacity:null,'Last success '+time(r.lastSuccess),
 r.cooldownUntil>Date.now()?'Cooldown until '+time(r.cooldownUntil):null,
 test?.httpsMs!=null?'Test HTTPS '+duration(test.httpsMs):null,test?(test.ok?'Passed':test.kind?relayFailureMessage(test.kind):'Server check failed')+' · '+time(test.time)+' · '+duration(test.totalMs):'No user test',
 r.lastFailure&&relayFailureMessage(r.lastFailure)];
 return '<div class="relay-row-heading"><strong>'+esc(r.name||(bare?'Bare v3 server':'Wisp server'))+'</strong>'+(r.active?'<span class="relay-active">Active</span>':'')+(r.selected&&info.config?.mode==='manual'?'<span>Selected</span>':'')+'<span class="relay-state" role="status">'+status+(scanning?'<span class="relay-spinner" aria-hidden="true"></span>':'')+'</span></div><code>'+esc(display(r.endpoint))+'</code><div class="relay-timings"><span>'+esc(metrics[0].split(' · ')[0])+' · '+metrics[1]+'</span><span>'+(bare?'Discovery':'Handshake')+' <b>'+duration(bare?r.discovery:r.handshakeMs)+'</b></span><span>'+(bare?'Headers':'HTTPS')+' <b>'+duration(r.latency)+'</b></span></div><details class="relay-test-details"><summary class="disclosure-heading"><span class="disclosure-label">Server details</span></summary><small>'+esc(metrics.filter(Boolean).join(' · '))+'</small></details>';
}
