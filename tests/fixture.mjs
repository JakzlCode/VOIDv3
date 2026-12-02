import http from 'node:http';
import { readFile } from 'node:fs/promises';
export const fixtureRequests = [];
const base = 'http://fixture.void.test:3909';
const html = `<!doctype html><html><head><title>Proxy fixture</title><link rel="stylesheet" href="/style.css"><script src="/script.js" defer></script><script type="module" src="/module.js"></script></head><body><h1>Real proxy integration</h1><img id="image" src="/image.svg"><div id="css">CSS resource</div><div id="fetch">Waiting</div><div id="xhr">Waiting</div><div id="module">Waiting</div><button id="counter">Count 0</button><button id="push">Push state</button><button id="replace">Replace state</button><button id="hash">Hash state</button><a id="next" href="/next">Next page</a><a id="redirect" href="/redirect">Redirect</a><a id="new-window" href="/next" target="_blank">Open tab</a><form id="get-form" action="/echo"><input name="word" value="hello world"><button>GET form</button></form><form id="post-form" method="post" action="/echo"><input name="word" value="posted value"><button>POST form</button></form><button id="store">Set storage</button><div id="storage"></div><button id="cookie">Set cookie</button><div id="cookie-result"></div><input id="page-input" placeholder="Page state"></body></html>`;

export async function startFixture() {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, base);
    fixtureRequests.push({ path: url.pathname, method: req.method, cookie: req.headers.cookie || '' });
    if (url.pathname === '/redirect') { res.writeHead(302, { Location: '/next', 'Set-Cookie': 'redirect=kept; Path=/; HttpOnly; SameSite=Lax' }).end(); return; }
    if (url.pathname === '/style.css') { res.writeHead(200, { 'Content-Type': 'text/css' }).end('@font-face{font-family:FixtureMono;src:url(/font.woff2)}#css{color:rgb(30,140,80);font-family:FixtureMono}html{background:white;color:black}body{font-family:system-ui;padding:24px}img{width:30px;height:30px}button,a{margin:8px}'); return; }
    if (url.pathname === '/font.woff2') { res.writeHead(200, { 'Content-Type': 'font/woff2' }).end(await readFile(new URL('../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2', import.meta.url))); return; }
    if (url.pathname === '/image.svg') { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg" width="30" height="30"><rect fill="purple" width="30" height="30"/></svg>'); return; }
    if (url.pathname === '/api') { res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ text: 'Fetch works', cookie: req.headers.cookie || '' })); return; }
    if (url.pathname === '/module.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }).end('import {message} from "./dependency.js";document.querySelector("#module").textContent=message;'); return; }
    if (url.pathname === '/dependency.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }).end('export const message="ES modules work";'); return; }
    if (url.pathname === '/script.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript' }).end(`let count=0;counter.onclick=()=>counter.textContent='Count '+(++count);push.onclick=()=>{history.pushState({value:7},'', '/client-route');document.title='Client route'};replace.onclick=()=>{history.replaceState({value:9},'', '/replaced-route');document.title='Replaced route'};hash.onclick=()=>{location.hash='section'};fetch('/api').then(r=>r.json()).then(r=>document.querySelector('#fetch').textContent=r.text);let x=new XMLHttpRequest();x.open('GET','/api');x.onload=()=>document.querySelector('#xhr').textContent='XHR works';x.send();store.onclick=()=>{localStorage.setItem('fixture','persisted');sessionStorage.setItem('fixture','session');document.querySelector('#storage').textContent=localStorage.getItem('fixture')};document.querySelector('#storage').textContent=localStorage.getItem('fixture')||'empty';cookie.onclick=async()=>{document.cookie='client=kept; Path=/';const r=await (await fetch('/api')).json();document.querySelector('#cookie-result').textContent=r.cookie};`); return;
    }
    if (url.pathname === '/slow') { setTimeout(() => { if (!res.destroyed) res.writeHead(200, { 'Content-Type': 'text/html' }).end('<title>Slow page</title>Slow page'); }, 45000).unref(); return; }
    if (url.pathname === '/echo') {
      let body = ''; for await (const chunk of req) body += chunk;
      res.writeHead(200, { 'Content-Type': 'text/html' }).end(`<title>Form result</title><div id="method">${req.method}</div><div id="form-result">${req.method === 'GET' ? url.searchParams.get('word') : new URLSearchParams(body).get('word')}</div><div id="server-cookie">${req.headers.cookie || ''}</div>`); return;
    }
    if (url.pathname === '/next') { res.writeHead(200, { 'Content-Type': 'text/html' }).end('<title>Next page</title><h1>Next page</h1><a href="/">Return</a><div id="server-cookie">'+(req.headers.cookie || '')+'</div>'); return; }
    res.writeHead(200, { 'Content-Type': 'text/html', 'Set-Cookie': 'server=kept; Path=/; HttpOnly; SameSite=Lax' }).end(html);
  });
  await new Promise((done, fail) => { server.once('error', fail); server.listen(3909, '127.0.0.1', done); });
  return server;
}
