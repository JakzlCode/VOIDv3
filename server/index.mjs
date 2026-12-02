import {readBuildVersion,versionMeta,versionModule} from '../scripts/build-version.mjs';
import {readFile} from 'node:fs/promises';
import {buildPageScrollingSource} from '../scripts/page-scrolling.mjs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { server as wisp, logging } from '@mercuryworkshop/wisp-js/server';
import { resolvePublicHost, validHost, validUpgrade } from './security.mjs';
import { serveFile } from './static.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const modules = Object.fromEntries(['scramjet', 'scramjet-controller', 'scramjet-utils', 'epoxy-transport'].map(name => {
  const entry = require.resolve(`@mercuryworkshop/${name}`);
  return [`/vendor/${name}/`, dirname(entry)];
}));
modules['/fonts/'] = resolve(root, 'node_modules/@fontsource/jetbrains-mono/files');

export async function startServers({ port = 3000, enginePort = port + 1, resolver = resolvePublicHost, fixtureMode = false } = {}) {
  const [pageScrollingSource,version,template]=await Promise.all([buildPageScrollingSource(root),readBuildVersion(root),readFile(resolve(root,'public/index.html'),'utf8')]);
  const shellDocument=template.replace('</head>',versionMeta(version)+'</head>');
  Object.assign(wisp.options, {
    allow_private_ips: false, allow_loopback_ips: fixtureMode, allow_direct_ip: false,
    allow_udp_streams: false, allow_tcp_streams: true, port_whitelist: fixtureMode ? [80, 443, 3909] : [80, 443],
    stream_limit_total: 128, stream_limit_per_host: -1, parse_real_ip: false,
    dns_method: resolver, dns_ttl: 30000,
    hostname_blacklist: [/^localhost\.?$/i, /\.local\.?$/i],
  });
  logging.set_level(logging.ERROR);

  const handler = engine => async (request, response) => {
    const currentPort = engine ? enginePort : port;
    if (!validHost(request.headers.host, currentPort)) { response.writeHead(403).end('Host not allowed'); return; }
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (pathname === '/favicon.ico') { response.writeHead(204).end(); return; }
    response.setHeader('Referrer-Policy', 'no-referrer');
    if (!engine) {
      response.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data: https://raw.githubusercontent.com https://*.github.io; connect-src 'self' https://raw.githubusercontent.com/google/fonts/ https://fonts.googleapis.com/css2 https://fonts.gstatic.com/; frame-src http://localhost:${enginePort} http://127.0.0.1:${enginePort}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`);
      if (request.method==='GET'||request.method==='HEAD'){
        if(pathname==='/'||pathname==='/index.html'||pathname==='/version.js'){
          const module=pathname==='/version.js';
          response.writeHead(200,{'Content-Type':module?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store'});
          response.end(module?versionModule(version):shellDocument);return;
        }
      }
      if (pathname === '/config.json') {
        response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        response.end(JSON.stringify({ enginePort })); return;
      }
      if (pathname === '/source.tar.gz') {
        if (await serveFile(response, resolve(root, 'licenses'), '/void-iii-source.tar.gz', { headers: { 'Content-Disposition': 'attachment; filename="void-iii-source.tar.gz"' } })) return;
      }
      if (pathname.startsWith('/licenses/')) {
        if (await serveFile(response, root, pathname)) return;
      }
    } else {
      if(pathname==='/page-scrolling-source.js'){response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});response.end('export default '+JSON.stringify(pageScrollingSource)+';');return;}
      response.setHeader('Content-Security-Policy', `frame-ancestors http://localhost:${port} http://127.0.0.1:${port} 'self'`);
      if (pathname.startsWith('/proxy/')) {
        response.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end('<!doctype html><title>Page unavailable</title><p>The proxy session has ended. Reload this tab in VOID III.</p>'); return;
      }
      for (const [prefix, dir] of Object.entries(modules)) {
        if (pathname.startsWith(prefix) && await serveFile(response, dir, pathname.slice(prefix.length - 1), { cache: true })) return;
      }
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405).end(); return; }
    const publicPath = engine ? resolve(root, 'engine') : resolve(root, 'public');
    const path = pathname === '/' ? '/index.html' : pathname;
    if (await serveFile(response, publicPath, path)) return;
    if (!engine && pathname.startsWith('/fonts/') && await serveFile(response, modules['/fonts/'], pathname.slice(6), { cache: true })) return;
    response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  };

  const shell = http.createServer(handler(false));
  const engine = http.createServer(handler(true));
  engine.on('upgrade', (request, socket, head) => {
    if (!validUpgrade(request, enginePort)) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
    wisp.routeRequest(request, socket, head);
  });
  await Promise.all([shell, engine].map((server, i) => new Promise((done, fail) => {
    server.once('error', fail); server.listen(i ? enginePort : port, '127.0.0.1', done);
  })));
  return { shell, engine, close: () => Promise.all([shell, engine].map(s => new Promise(r => s.close(r)))) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.VOID_PORT || 3000);
  if (!Number.isInteger(port) || port < 1024 || port > 65534) throw new Error('VOID_PORT must be between 1024 and 65534');
  await startServers({ port });
  console.log(`VOID III by JAKZL\nLocal: http://localhost:${port}\nProxy runtime: http://localhost:${port + 1}`);
}
