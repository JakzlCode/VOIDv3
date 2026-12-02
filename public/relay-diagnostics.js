import {VERSION} from './version.js';
export const relayStateLabels={CONNECTED:'Connected',CONNECTING:'Connecting',RECOVERING:'Recovering',DEGRADED:'Degraded',DISCONNECTED:'Disconnected',UNAVAILABLE:'Unavailable'};
export const relayFailureLabels={
 'relay-websocket':'Unable to open the Wisp WebSocket connection.',
 'wisp-protocol':'The WebSocket opened but Wisp negotiation did not complete.',
 'health-response':'The server accepted the connection but failed the HTTPS response check.',
 'relay-timeout':'The connection or HTTPS validation timed out.',
 'connection':'The server could not establish the outbound connection.',
 'transport':'The relay transport connection was interrupted.',
 'offline':'Your device is offline.',
 'certificate':'The HTTPS certificate could not be verified.',
 'tls':'The HTTPS connection failed.',
 'cancelled':'Cancelled.',
 'busy':'Wait until page requests and website WebSocket connections finish. If a closed page is still connecting, reload VOID III before testing or switching.',
 'cooldown':'This server is cooling down after a failure. Retry shortly.',
 'resource':'The HTTPS check could not be completed.',
 'relay':'No configured Wisp servers are currently available.'
};
export const relayFailureMessage=kind=>relayFailureLabels[kind]||'The connection check failed.';
export function relayStatus(relay,info,now=Date.now()){
 if(info.management?.endpoint===relay.endpoint)return 'Testing';
 if(info.activeRelay===relay.endpoint)return 'Active';
 if(!relay.enabled)return 'Disabled';
 if(relay.cooldownUntil>now)return 'Cooling down';
 if(relay.lastFailureAt&&relay.lastFailureAt>=(relay.lastSuccess||0))return 'Last check failed';
 if(relay.lastTest?.ok===false&&!['cancelled','cooldown'].includes(relay.lastTest.kind))return 'Last test failed';
 return relay.lastTest?.ok||relay.lastSuccess?'Available (last check)':'Untested';
}
export function copyableRelayDiagnostics(info){
 // Only allowlisted fields: never serialize the runtime or its request samples.
 // Custom endpoint paths, queries and labels may contain tokens; omit all three.
 const address=value=>{if(!value)return null;try{const u=new URL(value);return `${u.protocol}//${u.host}/`;}catch{return null;}};
 const measured=value=>Number.isFinite(value)?value:null;
 const kind=value=>Object.hasOwn(relayFailureLabels,value)?value:null;
 return JSON.stringify({application:'VOID III',applicationVersion:VERSION,state:relayStateLabels[info.state]||'Disconnected',activeRelay:address(info.activeRelay),mode:info.config?.mode||'automatic',preferredRelay:address(info.config?.preferred),automaticFallback:info.config?.fallback!==false,lastSuccess:measured(info.lastSuccess),lastFailure:kind(info.lastFailure),lastFailureAt:measured(info.lastFailureAt),handshakeMs:measured(info.handshakeMs),httpsMs:measured(info.httpsMs),recoveryAttempts:measured(info.recoveryAttempts),activeRequests:measured(info.activeRequests),queuedRequests:measured(info.pendingRequests),relays:(info.relays||[]).map(r=>({endpoint:address(r.endpoint),builtin:r.builtin,enabled:r.enabled,lastSuccess:measured(r.lastSuccess),lastFailure:kind(r.lastFailure),lastFailureAt:measured(r.lastFailureAt),handshakeMs:measured(r.handshakeMs),httpsMs:measured(r.latency),lastTest:r.lastTest?{ok:r.lastTest.ok===true,time:measured(r.lastTest.time),kind:kind(r.lastTest.kind),handshakeMs:measured(r.lastTest.handshakeMs),httpsMs:measured(r.lastTest.httpsMs),totalMs:measured(r.lastTest.totalMs)}:null})),events:(info.recent||[]).slice(-30).map(e=>({time:measured(e.time),state:relayStateLabels[e.state]||undefined,event:['test-start','test-succeeded','test-failed','switch-requested','switch-completed','switch-failed','configuration-changed'].includes(e.event)?e.event:undefined,relay:Number.isInteger(e.relay)?e.relay:undefined,failure:kind(e.failure),recovered:e.recovered===true||undefined}))},null,2);
}
