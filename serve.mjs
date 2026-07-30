// Zero-dependency static server. ES modules cannot be loaded from file:// in
// any modern browser, so playing the modular source needs a server; this is it.
// (dist/blanksmith.html, produced by build.mjs, has no such requirement.)

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT || 8123);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

createServer(async (req, res) => {
  try {
    if (process.env.SNAP && req.method === 'POST' && req.url.startsWith('/snap/')) {
      const { writeFile, mkdir } = await import('node:fs/promises');
      const name = req.url.slice(6).replace(/[^a-z0-9_.-]/gi, '') || 'shot.png';
      let body = '';
      for await (const chunk of req) body += chunk;
      await mkdir(join(ROOT, 'shots'), { recursive: true });
      await writeFile(join(ROOT, 'shots', name),
        Buffer.from(body.replace(/^data:image\/png;base64,/, ''), 'base64'));
      res.writeHead(200).end('ok');
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end('read-only server');
      return;
    }
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/' || path === '') path = '/index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end('no'); return; }
    const s = await stat(file).catch(() => null);
    if (!s || !s.isFile()) { res.writeHead(404).end('not found'); return; }
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(body);
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
}).listen(PORT, () => {
  console.log(`BLANKSMITH — http://localhost:${PORT}`);
});
