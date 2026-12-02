import {settings,updateSettings} from './settings.js';
import {addRelay,removeRelay,defaultRelayConfig,checkedRelayConfig} from './relay-config.js';
import {relayStateLabels,relayFailureMessage,relayStatus,copyableRelayDiagnostics} from './relay-diagnostics.js';
import {Dropdown} from './components/dropdown.js';
import {showModal} from './components/modal.js';
import {escapeHtml as esc} from './utils.js';

const time=value=>Number.isFinite(value)?new Date(value).toLocaleString():'Not recorded';
const duration=value=>Number.isFinite(value)?`${Math.round(value)} ms`:'Not measured';
const field=(label,value)=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
export function relaySettingsMarkup(){return `<section class="settings-group relay-settings" id="wisp-settings">
 <h2>Proxy / Wisp Servers</h2>
 <div data-relay-supported hidden>
  <dl class="proxy-info" data-relay-overview aria-label="Wisp connection overview"></dl>
  <p class="control-note" data-relay-fallback hidden>The selected server is unavailable. Automatic fallback is active.</p>
  <div class="setting-row" id="relay-mode-row"><div class="setting-label"><h2>Connection mode</h2></div><div class="setting-control"><div data-relay-choice="mode"></div></div></div>
  <div class="setting-row" id="relay-preferred-row"><div class="setting-label"><h2>Preferred server</h2></div><div class="setting-control relay-preferred"><div data-relay-choice="preferred"></div></div></div>
  <div class="setting-row" id="relay-fallback-row"><div class="setting-label"><h2>If the selected server fails</h2></div><div class="setting-control"><div data-relay-choice="fallback"></div></div></div>
  <p class="control-note">Tests and switches require idle page requests and no open website WebSockets. Tests run sequentially, briefly pausing new requests, and do not activate a different server.</p>
  <div class="relay-actions"><button type="button" class="quiet-button" data-relay-test-all>Test all</button><button type="button" class="quiet-button" data-relay-cancel hidden>Cancel tests</button><button type="button" class="quiet-button" data-relay-restore>Restore defaults</button></div>
  <p class="control-note" data-relay-progress role="status"></p>
  <div class="relay-list" data-relay-list role="list" aria-label="Configured Wisp servers"></div>
  <form class="url-setting relay-add" id="relay-add-form" novalidate><h3>Add custom server</h3><label for="relay-endpoint">Wisp endpoint</label><input id="relay-endpoint" type="url" placeholder="wss://server.example/wisp/" maxlength="2048" required autocomplete="off" spellcheck="false"><label for="relay-name">Name (optional)</label><div><input id="relay-name" type="text" maxlength="80" autocomplete="off"><button class="quiet-button" type="submit">Add server</button></div></form>
  <p data-relay-result class="control-note" role="status" aria-live="polite"></p>
  <details class="relay-diagnostics"><summary>Request scheduling</summary>
   <div class="setting-row"><div class="setting-label"><h3>Concurrency mode</h3></div><div class="setting-control" data-relay-choice="adaptive"></div></div>
   <div class="setting-row"><div class="setting-label"><h3>Maximum simultaneous requests</h3></div><div class="setting-control" data-relay-choice="maximum"></div></div>
  </details>
  <details class="relay-diagnostics"><summary>Connection diagnostics</summary><dl class="proxy-info" data-relay-detail></dl><h3>Recent connection events</h3><ol data-relay-events></ol><p class="control-note">Copied diagnostics include relay hostnames, which may reveal your network setup. Custom paths, queries and names are excluded.</p><div class="relay-actions"><button type="button" class="quiet-button" data-relay-copy>Copy diagnostics</button></div><textarea data-relay-copy-text readonly hidden aria-label="Connection diagnostics"></textarea></details>
 </div>
 <p class="control-note" data-relay-unavailable>Wisp management is available in the standalone application.</p>
 <p class="control-note">Public Wisp servers are operated by third parties. Use servers you trust. HTTPS protects encrypted website traffic, but relay operators may still observe connection metadata.</p>
</section>`;}

export class RelaySettings {
 constructor(root,{snapshot,action,toast}){
  Object.assign(this,{root,snapshot,action,toast,pending:false});this.widgets=[];this.rows=new Map();
  const choices=(items)=>items.map(([value,label])=>({value,label}));
  const make=(key,options,value,label,onChange)=>{const d=new Dropdown(root.querySelector(`[data-relay-choice="${key}"]`),{options,value,label,onChange});this.widgets.push(d);return d;};
  const configure=patch=>updateSettings({requestScheduling:{...settings.requestScheduling,...patch}});
  this.adaptive=make('adaptive',choices([['auto','Adaptive'],['fixed','Fixed']]),settings.requestScheduling.adaptive?'auto':'fixed','Concurrency mode',value=>configure({adaptive:value==='auto'}));
  this.maximum=make('maximum',[4,8,16,24,32,48,64].map(n=>({value:String(n),label:String(n)+(n>32?' (experimental)':'')})),String(settings.requestScheduling.maximum),'Maximum simultaneous requests',value=>configure({maximum:Number(value)}));
  this.mode=make('mode',choices([['automatic','Automatic'],['manual','Manual']]),settings.relays.mode,'Connection mode',mode=>this.run('configure',{...this.config(),mode}));
  this.preferred=make('preferred',[{value:settings.relays.preferred,label:settings.relays.preferred}],settings.relays.preferred,'Preferred Wisp server',value=>{if(value!==this.config().preferred)return this.run('switch',value);});
  this.fallback=make('fallback',choices([['yes','Automatically fall back'],['no','Stay on selected server']]),settings.relays.fallback?'yes':'no','Manual server failure behavior',value=>this.run('configure',{...this.config(),fallback:value==='yes'}));
  root.querySelector('[data-relay-test-all]').onclick=()=>this.run('test-all');
  root.querySelector('[data-relay-cancel]').onclick=()=>this.action('cancel').catch(error=>this.feedback(error.message));
  root.querySelector('[data-relay-restore]').onclick=async()=>{if(await showModal({title:'Restore Wisp defaults?',body:'<p>Remove custom server configuration and restore automatic selection. Website data and tabs stay.</p>',confirm:'Restore defaults'}))this.run('configure',defaultRelayConfig());};
  const form=root.querySelector('#relay-add-form');form.onsubmit=async event=>{event.preventDefault();try{const config=addRelay(this.config(),form.querySelector('#relay-endpoint').value,form.querySelector('#relay-name').value);if(await this.run('configure',config))form.reset();}catch(error){this.feedback(error.message);}};
  root.querySelector('[data-relay-list]').onclick=async event=>{
   const button=event.target.closest('button[data-relay-action]');if(!button)return;
   const endpoint=button.closest('[data-relay-endpoint]').dataset.relayEndpoint;
   if(button.dataset.relayAction==='remove'){
    if(await showModal({title:'Remove custom server?',body:`<p>${esc(endpoint)}</p><p>Website data and tabs stay.</p>`,confirm:'Remove',danger:true}))try{await this.run('configure',removeRelay(this.config(),endpoint));}catch(error){this.feedback(error.message);}
   }else await this.run(button.dataset.relayAction,endpoint);
  };
  root.querySelector('[data-relay-list]').onchange=event=>{const input=event.target.closest('[data-relay-enabled]');if(!input)return;const endpoint=input.closest('[data-relay-endpoint]').dataset.relayEndpoint,c=this.config();try{const disabled=input.checked?c.disabled.filter(e=>e!==endpoint):[...c.disabled,endpoint];this.run('configure',checkedRelayConfig({...c,disabled}));}catch(error){this.feedback(error.message);this.sync();}};
  root.querySelector('[data-relay-copy]').onclick=async()=>{const value=copyableRelayDiagnostics(this.snapshot());try{await navigator.clipboard.writeText(value);this.feedback('Diagnostics copied.');}catch{const box=root.querySelector('[data-relay-copy-text]');box.value=value;box.hidden=false;box.focus();box.select();this.feedback('Clipboard unavailable. Copy the selected diagnostic text.');}};
  this.sync();
 }
 config(){return this.snapshot()?.config||settings.relays;}
 feedback(message){if(!this.destroyed)this.root.querySelector('[data-relay-result]').textContent=message;}
 async run(action,value){
  if(this.pending)return false;this.pending=true;this.feedback('');this.sync();
  try{const result=await this.action(action,value);if(action==='test'||action==='test-all')this.feedback('Testing finished. See each server’s result.');else if(action==='switch'||result?.activeRelay!==this.lastActive)this.feedback('Connection validated and selected.');else this.feedback('Configuration saved.');return true;}
  catch(error){this.feedback(error.kind&&error.kind!=='configuration'?relayFailureMessage(error.kind):error.message);return false;}
  finally{this.pending=false;this.sync();}
 }
 sync(info=this.snapshot()){
  if(this.destroyed)return;const supported=!!info;
  this.root.querySelector('[data-relay-supported]').hidden=!supported;this.root.querySelector('[data-relay-unavailable]').hidden=supported;if(!info)return;
  const c=info.config,busy=this.pending||!!info.management||['CONNECTING','RECOVERING','DEGRADED'].includes(info.state);
  
  this.adaptive.setValue(settings.requestScheduling.adaptive?'auto':'fixed');this.maximum.setValue(String(settings.requestScheduling.maximum));
  this.mode.setValue(c.mode);this.fallback.setValue(c.fallback?'yes':'no');this.preferred.setOptions(info.relays.filter(r=>r.enabled).map(r=>({value:r.endpoint,label:r.name?`${r.name} — ${r.endpoint}`:r.endpoint})));this.preferred.setValue(c.preferred);
  for(const widget of this.widgets)widget.trigger.disabled=busy;
  if(!this.pending&&!info.activeRelay&&!info.management)this.preferred.trigger.disabled=false;
  this.root.querySelector('#relay-preferred-row').hidden=c.mode!=='manual';this.root.querySelector('#relay-fallback-row').hidden=c.mode!=='manual';
  this.root.querySelector('[data-relay-fallback]').hidden=!info.fallbackActive;
  const overview=field('Connection status',relayStateLabels[info.state]||'Disconnected')+field('Active Wisp endpoint',info.activeRelay||'None')+field('Connection mode',c.mode==='manual'?'Manual':'Automatic')+field('Last successful connection',time(info.lastSuccess))+field('Last connection failure',info.lastFailure?`${relayFailureMessage(info.lastFailure)} · ${time(info.lastFailureAt)}`:'None recorded')+field('Recent WebSocket handshake',duration(info.handshakeMs))+field('Recent HTTPS validation',duration(info.httpsMs))+field('Recovery attempts',String(info.recoveryAttempts))+field('Automatic retry',info.retryScheduledAt?`Attempt ${info.retryAttempt} at ${time(info.retryScheduledAt)}`:'None scheduled')+field('Relay ready',info.ready?'Yes':'No')+field('Active / queued requests',`${info.activeRequests} / ${info.pendingRequests}`);
  if(overview!==this.overview){this.root.querySelector('[data-relay-overview]').innerHTML=overview;this.overview=overview;}
  const list=this.root.querySelector('[data-relay-list]');
  for(const [endpoint,row] of this.rows)if(!info.relays.some(r=>r.endpoint===endpoint)){row.remove();this.rows.delete(endpoint);}
  for(const relay of info.relays){
   let row=this.rows.get(relay.endpoint);if(!row){row=document.createElement('div');row.className='relay-row';row.role='listitem';row.dataset.relayEndpoint=relay.endpoint;row.innerHTML='<div class="relay-row-info"></div><div class="relay-row-actions"></div>';this.rows.set(relay.endpoint,row);list.append(row);}
   const markup=relayRowMarkup(relay,info);
   if(row.infoMarkup!==markup){const open=row.querySelector('details')?.open;row.querySelector('.relay-row-info').innerHTML=markup;if(open)row.querySelector('details').open=true;row.infoMarkup=markup;}
   const actions=row.querySelector('.relay-row-actions');if(!actions.children.length){actions.innerHTML=`${relay.builtin?'<label class="switch"><input type="checkbox" data-relay-enabled><span></span></label>':''}<button class="quiet-button" data-relay-action="test">Test</button><button class="quiet-button" data-relay-action="switch">Select</button>${relay.builtin?'':'<button class="quiet-button" data-relay-action="remove">Remove</button>'}`;for(const el of actions.querySelectorAll('button,input'))el.setAttribute('aria-label',`${el.dataset.relayAction||'Enable automatic selection for'} ${relay.name||relay.endpoint}`);}
   for(const el of actions.querySelectorAll('button,input'))el.disabled=busy||(el.dataset.relayAction==='switch'&&!relay.enabled)||(el.matches('input,[data-relay-action=remove]')&&relay.active);
   const checkbox=actions.querySelector('input');if(checkbox)checkbox.checked=relay.enabled;
  }
  for(const selector of ['[data-relay-test-all]','[data-relay-restore]','#relay-add-form button','#relay-add-form input'])for(const el of this.root.querySelectorAll(selector))el.disabled=busy;
  this.root.querySelector('[data-relay-cancel]').hidden=info.management?.kind!=='test';
  this.root.querySelector('[data-relay-progress]').textContent=info.management?info.management.kind==='test'?`Testing ${info.management.completed} of ${info.management.total} complete${info.management.endpoint?` · ${info.management.endpoint}`:''}`:'Validating selected server…':'';
  this.root.querySelector('[data-relay-detail]').innerHTML=field('State',relayStateLabels[info.state]||'Disconnected')+field('Active relay',info.activeRelay||'None')+field('Mode',c.mode)+field('Generation',String(info.generation))+field('Recovery attempts',String(info.recoveryAttempts))+field('Automatic retry',info.retryScheduledAt?`Attempt ${info.retryAttempt} at ${time(info.retryScheduledAt)}`:'None scheduled')+field('Relay ready',info.ready?'Yes':'No')+field('Relay failovers',String(info.failovers))+field('Active / queued requests',`${info.activeRequests} / ${info.pendingRequests}`);
  const events=JSON.stringify(info.recent);if(events!==this.events){this.events=events;this.root.querySelector('[data-relay-events]').innerHTML=info.recent.length?info.recent.slice().reverse().map(e=>`<li>${esc(time(e.time))} — ${esc(e.event?.replaceAll('-',' ')||relayStateLabels[e.state]||(e.recovered?'Connection restored':relayFailureMessage(e.failure)))}</li>`).join(''):'<li>No connection events recorded.</li>';}
  this.lastActive=info.activeRelay;
 }
 destroy(){this.destroyed=true;this.widgets.forEach(widget=>widget.destroy());}
}

export function relayRowMarkup(relay,info){
 const scanning=info.management?.kind==='test'&&info.management.endpoint===relay.endpoint,status=scanning?'Scanning…':relayStatus(relay,info),test=relay.lastTest;
 const result=test?`${test.ok?'Passed':relayFailureMessage(test.kind)} · ${time(test.time)}`:'Not tested by user';
 return `<div class="relay-row-heading"><strong>${esc(relay.name||'Wisp server')}</strong>${relay.active?'<span class="relay-active">Active</span>':''}<span class="relay-state" role="status">${esc(status)}${scanning?'<span class="relay-spinner" aria-hidden="true"></span>':''}</span></div><code>${esc(relay.endpoint)}</code><div class="relay-timings"><span>Handshake <b>${esc(duration(relay.handshakeMs))}</b></span><span>HTTPS <b>${esc(duration(relay.latency))}</b></span><span>${relay.builtin?'Built-in':'Custom'}</span></div><details class="relay-test-details"><summary>Last test: ${esc(test?test.ok?'Passed':'Failed':'Not run')}</summary><small>${esc(result)}</small>${test?`<small>Handshake ${esc(duration(test.handshakeMs))} · HTTPS ${esc(duration(test.httpsMs))} · Total ${esc(duration(test.totalMs))}</small>`:''}${relay.lastFailure?`<small>${esc(relayFailureMessage(relay.lastFailure))}</small>`:''}</details>`;
}
