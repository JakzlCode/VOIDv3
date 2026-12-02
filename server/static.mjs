import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.gz': 'application/gzip' };

export async function serveFile(response, root, pathname, { cache = false, headers = {} } = {}) {
  let path;
  try { path = resolve(root, `.${decodeURIComponent(pathname)}`); } catch { return false; }
  if (!path.startsWith(resolve(root) + sep)) return false;
  try {
    const info = await stat(path);
    if (!info.isFile()) return false;
    const ext = path.slice(path.lastIndexOf('.'));
    response.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', 'Content-Length': info.size,
      'Cache-Control': cache ? 'public, max-age=86400' : 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
    createReadStream(path).on('error', () => response.destroy()).pipe(response);
    return true;
  } catch { return false; }
}
