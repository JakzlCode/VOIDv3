export const b64=s=>'https://httpbin.org/base64/'+Buffer.from(s).toString('base64');
// httpbin now serves decoded input as text/plain with nosniff. These owned
// integration fixtures need HTML semantics. Adapt only their test response,
// after real relay fetching; production MIME handling remains untouched.
export async function installHtmlFixtures(page){
 await page.addInitScript(()=>{
  const dispatch=EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent=function(event){
   if(event.type==='message'&&event.detail?.type==='ready'&&this.transport&&!this.transport.fixtureWrapped){
    const fetch=this.transport.fetch.bind(this.transport);this.transport.fixtureWrapped=true;
    this.transport.fetch=async(url,options)=>{
     const response=await fetch(url,options),address=new URL(url);
     if(address.hostname==='httpbin.org'&&address.pathname.startsWith('/base64/')&&!options?.resource){
      const source=new TextDecoder().decode(response.bytes);
      if(source.startsWith('<!doctype html><title>Standalone fixture')||source.startsWith('<title>Cancellation</title>')||source.startsWith('<meta http-equiv="refresh"')){
       const headers=new Headers(response.headers);headers.set('content-type','text/html; charset=utf-8');
       window.__testHTMLFixtureAdapted__=(window.__testHTMLFixtureAdapted__||0)+1;
       return {...response,headers:[...headers]};
      }
     }
     return response;
    };
   }
   return dispatch.call(this,event);
  };
 });
}
export const fixture=b64(`<!doctype html><title>Standalone fixture</title><style>body{font-family:system-ui;color:rgb(30,140,80)}</style><h1>Dynamic page</h1><img id="image" src="https://httpbin.org/image/png"><button id="counter">Count 0</button><button id="push">Push state</button><button id="store">Save storage</button><p id="stored"></p><p id="api">Waiting</p><p id="xhr">Waiting</p><p id="cookie"></p><form action="https://httpbin.org/get"><input name="word" value="hello world"><button>GET form</button></form><form method="post" action="https://httpbin.org/post"><input name="word" value="posted value"><button>POST form</button></form><script>let count=0;counter.onclick=()=>counter.textContent='Count '+(++count);push.onclick=()=>history.pushState({n:7},'','/client-route');store.onclick=()=>{localStorage.setItem('probe','saved');stored.textContent=localStorage.getItem('probe')};stored.textContent=localStorage.getItem('probe')||'empty';document.cookie='voidtest=kept; Path=/';fetch('/get').then(r=>r.json()).then(r=>{api.textContent='Fetch works';document.querySelector('#cookie').textContent=r.headers.Cookie||''});let x=new XMLHttpRequest();x.open('GET','/get');x.onload=()=>document.querySelector('#xhr').textContent='XHR works';x.send();</script>`);
