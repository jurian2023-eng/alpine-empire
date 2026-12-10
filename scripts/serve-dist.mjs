// Minimal static server that mimics GitHub Pages project hosting:
// the build in ./dist is served under /alpine-empire/ (sub-directory).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.env.DIST_DIR
  ? (process.env.DIST_DIR.endsWith('/') ? process.env.DIST_DIR : process.env.DIST_DIR + '/')
  : fileURLToPath(new URL('../dist/', import.meta.url));
const base = process.env.BASE_PATH ?? '/alpine-empire/';
const port = Number(process.env.PORT ?? 4174);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (!url.pathname.startsWith(base)) {
    res.writeHead(404).end('Not found (expected sub-path ' + base + ')');
    return;
  }
  let rel = decodeURIComponent(url.pathname.slice(base.length)) || 'index.html';
  const file = normalize(join(root, rel));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const info = await stat(file);
    const target = info.isDirectory() ? join(file, 'index.html') : file;
    let body = await readFile(target);
    // Test hook for service-worker updates: a cookie "ae_sw_rev=N" makes the
    // server announce a new app version (different cache name), like a new deploy.
    if (rel === 'sw.js') {
      const rev = /(?:^|;\s*)ae_sw_rev=(\w+)/.exec(req.headers.cookie ?? '')?.[1];
      if (rev) body = Buffer.from(body.toString('utf8').replace(/const VERSION = '([^']*)';/, `const VERSION = '$1-rev${rev}';`));
    }
    // Test hook: DELAY_MS=n delays every response by up to n ms (slow mobile network).
    const delay = Number(process.env.DELAY_MS ?? 0);
    if (delay > 0) await new Promise((r) => setTimeout(r, Math.random() * delay));
    // GitHub Pages sends max-age=600; mimic it except for sw.js (registered with updateViaCache: 'none')
    res.writeHead(200, {
      'content-type': types[extname(target)] ?? 'application/octet-stream',
      'cache-control': rel === 'sw.js' ? 'no-cache' : 'max-age=600',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, () => console.log(`Serving dist at http://localhost:${port}${base}`));
