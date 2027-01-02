import {createServer} from 'node:http';
import {once} from 'node:events';
// Closed fixture: no DNS or outbound forwarding.
export async function fixture(){
 const calls=[];
 const server=createServer(async(req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Private-Network','true');
  res.setHeader('Access-Control-Allow-Methods','GET, POST, PUT, PATCH, HEAD, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers',req.headers['access-control-request-headers']||'*');
  res.setHeader('Access-Control-Expose-Headers','*');
  if(req.method==='OPTIONS'&&!req.headers['x-bare-url']){res.writeHead(204);return res.end();}
  if(req.url==='/bad/')return res.end('{"versions":["v2"]}');
  if(req.url==='/slow/')return;
  if(req.url==='/bare/')return res.end('{"versions":["v3"]}');
  if(req.url!=='/bare/v3/'||!req.headers['x-bare-url'])return res.writeHead(404).end();
  const url=new URL(req.headers['x-bare-url']),path=url.pathname;
  let json=req.headers['x-bare-headers']||'';
  for(let i=0;req.headers['x-bare-headers-'+i];i++)json+=req.headers['x-bare-headers-'+i].slice(1);
  const headers=JSON.parse(json),chunks=[];
  for await(const chunk of req)chunks.push(chunk);
  const body=Buffer.concat(chunks);
  calls.push({method:req.method,url:url.href,path,headers,body});
  if(path==='/limit')return res.writeHead(429,{'Retry-After':'5'}).end();
  if(path==='/bad')return res.writeHead(200,{'X-Bare-Status':'200','X-Bare-Headers':'{'}).end();
  if(path==='/fail')return res.writeHead(502).end();
  function reply(status,fields,content){
   const text=JSON.stringify(fields);
   res.setHeader('X-Bare-Status',String(status));
   res.setHeader('X-Bare-Status-Text','Fixture');
   if(path==='/split'){res.setHeader('X-Bare-Headers-0',';'+text.slice(0,5));res.setHeader('X-Bare-Headers-1',';'+text.slice(5));}
   else res.setHeader('X-Bare-Headers',text);
   if(path==='/hang'||path==='/stream'){res.write('one');if(path==='/stream')setTimeout(()=>res.end('two'),80);return;}
   res.end(content);
  }
  if(url.href==='https://example.com/')return reply(200,{},'Example Domain');
  if(path==='/redirect')return reply(302,{Location:'/page','Set-Cookie':['a=1; Secure; HttpOnly','b=2; Secure']},'');
  if(path==='/html-error')return reply(403,{'Content-Type':'text/html'},'<!doctype html><h1>Fixture refusal</h1>');
  if(path==='/links')return reply(200,{'Content-Type':'text/html'},'<!doctype html><title>Link fixture</title><a href="/page">Drag this link</a>');
  if(path==='/page')return reply(200,{'Content-Type':'text/html'},'<!doctype html><title>Stage fixture</title><h1>Local page</h1><script>fetch("/api").then(r=>r.json()).then(x=>document.querySelector("h1").textContent=x.ok?"Dynamic success":"Failed")</script>');
  if(path==='/api')return reply(200,{'Content-Type':'application/json'},'{"ok":true}');
  if(path==='/range'&&headers.range==='bytes=1-2')return reply(206,{'Content-Range':'bytes 1-2/4'},Buffer.from([255,0]));
  reply(path==='/error'?404:200,{'X-Test':'yes','Content-Type':'text/plain'},body.length?body:'hello');
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 return {calls,endpoint:'http://127.0.0.1:'+server.address().port+'/bare/',close(){server.closeAllConnections();server.close();}};
}
