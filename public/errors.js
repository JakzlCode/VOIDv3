import {escapeHtml} from './utils.js';
import {icon} from './icons.js';

const http={
 400:['Bad Request','The server could not understand the request.','The address or request data may be invalid. Check the address and try again.'],
 401:['Unauthorized','This website requires authentication.','Sign in using the website’s own response, if supported.'],
 403:['Forbidden','The website refused access to this request.','Permissions or connection restrictions may apply. Try the site directly or check whether you need to sign in.'],
 404:['Not Found','The requested page could not be found.','The address or path may be incorrect, or the page may have moved or been deleted.'],
 405:['Method Not Allowed','The server does not allow this request method.','Return to the previous page and use the website’s own controls.'],
 408:['Request Timeout','The server waited too long for the request.','Try again when the connection is stable.'],
 409:['Conflict','The request conflicts with the resource’s current state.','Refresh the page before submitting again.'],
 410:['Gone','This resource is no longer available.','The website has removed the requested resource.'],
 418:["I’m a Teapot",'The server returned a humorous or application-specific response.','Check the website’s response for further details.'],
 422:['Unprocessable Content','The server understood the request but could not process its contents.','Check the submitted data using the website’s own response.'],
 429:['Too Many Requests','The website is rate-limiting requests.','Wait before trying again. Repeated retries may extend the restriction.'],
 500:['Internal Server Error','The website encountered an unexpected server-side problem.','Try again later.'],
 501:['Not Implemented','The server does not support the requested functionality.','Check the website’s response or try opening it directly.'],
 502:['Bad Gateway','A gateway received an invalid response from another server.','The failure may be between the website and an upstream server. Try again later.'],
 503:['Service Unavailable','The service is temporarily unavailable.','Maintenance or overload may be responsible. Try again later.'],
 504:['Gateway Timeout','A gateway did not receive an upstream response in time.','Try again later.'],
 520:['Unknown Origin Error','The server returned HTTP 520.','Commonly associated with Cloudflare receiving an empty or unexpected origin response. Try again later.'],
 521:['Origin Connection Refused','The server returned HTTP 521.','Commonly associated with an origin server refusing Cloudflare’s connection. Try again later.'],
 522:['Origin Connection Timed Out','The server returned HTTP 522.','Commonly associated with a connection timeout between Cloudflare and the origin. Try again later.'],
 523:['Origin Unreachable','The server returned HTTP 523.','Commonly associated with Cloudflare being unable to reach the origin server. Try again later.'],
 524:['Origin Response Timed Out','The server returned HTTP 524.','Commonly associated with an origin connection succeeding but the response taking too long. Try again later.'],
 525:['TLS Handshake Failed','The server returned HTTP 525.','Commonly associated with a TLS handshake failure between Cloudflare and the origin. The website operator may need to fix it.'],
 526:['Invalid Origin Certificate','The server returned HTTP 526.','Commonly associated with Cloudflare being unable to validate the origin certificate. The website operator may need to fix it.']
};

export function redactDetails(value){
 return String(value||'').replace(/https?:\/\/[^\s<>"']+/gi,raw=>{
  try{const url=new URL(raw);return `${url.protocol}//${url.host}${url.pathname}${url.search?'?[redacted]':''}${url.hash?'#[redacted]':''}`;}catch{return '[address omitted]';}
 }).replace(/\b(authorization|proxy-authorization|cookie|set-cookie)\s*[:=][^\r\n]*/gi,'$1: [redacted]')
 .replace(/\b(token|password|passwd|secret|api[_-]?key|access[_-]?key|session[_-]?id)\s*[:=]\s*["']?[^\s,"';]+/gi,'$1=[redacted]').slice(0,600);
}
export function displayAddress(value){
 try{const url=new URL(value),address=`${url.hostname}${url.port?':'+url.port:''}${url.pathname==='/'?'':url.pathname}`;return address.length>180?address.slice(0,179)+'…':address;}catch{return redactDetails(value).slice(0,160);}
}
export function describeFailure(failure={},url=''){
 if(typeof failure==='string')failure={message:failure};
 const raw=String(failure.message||''),detail=String(failure.detail||''),evidence=raw+(detail&&detail!==raw?'\n'+detail:''),kind=String(failure.kind||''),code=Number(failure.code)||Number(/(?:CURL(?:code)?\s*[:=]?\s*|error code\s+)(\d+)/i.exec(evidence)?.[1])||null;
 const supplied=Number(failure.status),reported=Number(/\bHTTP\s+(\d{3})\b/i.exec(raw)?.[1]);
 const status=supplied>=400&&supplied<=599?supplied:reported>=400&&reported<=599?reported:null;
 const result={kind:'unknown',status,code,label:'Loading error',title:'This page couldn’t be loaded',summary:'The cause of this failure is unknown.',explanation:'The available information does not identify the cause.',suggestion:'Retry the page, or open the address directly in your browser.',addressHint:'',addressHintDetail:'',details:redactDetails(evidence.trim())};
 const set=(type,label,title,summary,explanation,suggestion)=>Object.assign(result,{kind:type,label,title,summary,explanation,suggestion});
 if(status){
  const [name,explanation,suggestion]=http[status]||['HTTP Error',`The website returned HTTP ${status}.`,'Check the website’s response or try again later.'];
  set('http',`${status} — ${name}`,status===404?'Page not found':name,explanation,explanation,suggestion);
  if(status===404){result.addressHint='Check that the website address and page path are typed correctly.';result.addressHintDetail='The page may also have been moved or deleted.';}
 }else if(kind==='invalid-url'||/invalid (?:url|hostname)|malformed (?:url|address)|unrecognized domain|bad hostname/i.test(evidence)){
  set('invalid-url','Invalid address','Check the website address','This address could not be interpreted as a website URL.','The address or hostname has an invalid format.','Edit the address and enter a complete HTTP or HTTPS URL.');result.addressHint='Check that the website address is typed correctly.';
 }else if(code===6||/could(?:n.t| not) resolve host|DNS (?:resolution|lookup).*(?:fail|error)|name.*not.*resolved|NXDOMAIN|ENOTFOUND|domain not found/i.test(evidence)){
  set('dns','DNS resolution failed','This site can’t be reached',`The hostname ${displayAddress(url).split('/')[0]||'of this website'} could not be resolved.`,'DNS did not resolve the requested hostname. The address may be mistyped, the domain may not exist, or DNS may be temporarily unavailable.','Check the domain, then retry when your connection is available.');result.addressHint='Check that the domain is typed correctly.';result.addressHintDetail='The domain may not exist, or DNS may be temporarily unavailable.';
 }else if(code===5){set('relay','Proxy DNS failure','The proxy couldn’t connect','The proxy host could not be resolved.','DNS resolution failed for a proxy host, rather than the requested website.','Check your connection and retry the proxy.');
 }else if(/connection refused|ECONNREFUSED/i.test(evidence)){set('refused','Connection refused','This site can’t be reached','The destination refused the connection.','The service may be offline or not accepting connections.','Try again later or check the website directly.');
 }else if(kind==='certificate'||[51,58,60,77,83,90].includes(code)||/certificate.*(?:invalid|expired|untrusted|verify|verification)|ERR_CERT_/i.test(evidence)){set('certificate','TLS certificate error','The secure connection couldn’t be verified','A certificate check failed.','The certificate or trust configuration may be invalid, expired, or misconfigured. Security checks remain enabled.','Check the site directly or contact its operator.');
 }else if(code===35||/TLS.*handshake|SSL.*connect error/i.test(evidence)){set('tls','TLS handshake failed','The secure connection failed','The TLS handshake could not be completed.','The secure connection negotiation failed; the available details do not establish a certificate error.','Try the site directly or retry later.');
 }else if(kind==='connection-timeout'||kind!=='relay'&&/connection.*(?:timed out|timeout)|connect.*timed out/i.test(evidence)){set('timeout','Connection timed out','The connection timed out','The destination did not connect within the time limit.','The server or network may be unreachable or slow.','Check your connection and try again.');
 }else if(code===28||/timeout|timed out/i.test(kind+' '+evidence)){set('timeout',kind==='relay'?'Relay connection timed out':'Response timed out','The request timed out','The request exceeded its time limit.','The server, network, or relay did not finish in time. The timeout alone does not identify the cause.','Check your connection and try again.');
 }else if(/network (?:is )?unreachable|ENETUNREACH|EHOSTUNREACH|no route to host/i.test(evidence)){set('unreachable','Network unreachable','This site can’t be reached','The destination could not be reached through the current network.','Routing or network availability may be responsible.','Check your connection and try again later.');
 }else if(/connection reset|ECONNRESET/i.test(evidence)){set('reset','Connection reset','The connection was interrupted','The connection was unexpectedly closed.','The destination or a network intermediary reset the connection.','Retry the page when the connection is stable.');
 }else if(/\bCORS\b|blocked by.*cross.origin|access-control-allow-origin/i.test(evidence)){set('cors','Cross-origin restriction','A browser request was restricted','The reported failure identifies a cross-origin restriction.','The browser’s cross-origin policy prevented this request.','The website may require a browser capability this proxy cannot provide.');
 }else if(/websocket|\bwisp\b/i.test(evidence)){set('relay','WebSocket / Wisp connection error','The proxy connection was interrupted','The proxy’s WebSocket or Wisp connection failed.','The relay may be unavailable, interrupted, or unreachable through the current network.','Check your connection and retry.');
 }else if(['relay','transport'].includes(kind)){set(kind,'Proxy transport error','The proxy couldn’t connect','The proxy transport encountered a communication problem.','The available details do not establish a problem with the website address.','Check your connection and retry the proxy.');
 }else if(kind==='connection'||code===7){set('connection','Connection failed','This site can’t be reached','A connection to the destination could not be established.','The available details do not distinguish a refused connection from other network failures.','Check your connection or try the site directly.');
 }else if(kind==='frame-context'||kind==='unsupported'){set('unsupported','Unsupported browser capability','This page needs a different browser capability','The website requested a capability unavailable in this proxy context.','Some frame, login, media, or browser features cannot be reproduced inside the standalone proxy.','Open the website directly in your browser.');
 }else if(kind==='rate-limit'){set('rate-limit','Request cooldown','Requests are temporarily paused','A previous response asked the proxy to wait.','The proxy is respecting a service’s rate limit. This is a local cooldown, not a new HTTP response.','Wait before retrying.');
 }else if(kind==='redirect'){set('redirect','Redirect error','The page redirected too many times','The navigation could not finish.','The website exceeded the redirect limit.','Retry later or open the site directly.');
 }else if(kind==='policy'||/private network|direct IP|public HTTP/i.test(evidence)){set('policy','Address not supported','This address can’t be opened here','The proxy’s destination policy rejected the address.','Only supported public HTTP and HTTPS destinations are allowed.','Use a supported public website address.');}
 return result;
}
export function errorTooltipData(failure,url){return escapeHtml(JSON.stringify(describeFailure(failure,url)));}
export function errorInfoMarkup(failure,url,{label=null,className=''}={}){
 const description=describeFailure(failure,url);
 return `<button type="button" class="error-info ${className}" data-error-tooltip="${escapeHtml(JSON.stringify(description))}" aria-label="Explain ${escapeHtml(description.label)}" aria-expanded="false">${label?`<span>${escapeHtml(label)}</span>`:''}${icon('info')}</button>`;
}
