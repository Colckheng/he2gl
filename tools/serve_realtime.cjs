/* Manual entry point for the realtime comparison page.
   GLB and ES modules need HTTP; serve the repository root. */
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const port = Number(process.argv[2]) || 8420;
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.blend': 'application/octet-stream',
};

http.createServer(async (request, response) => {
  try {
    const name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = path.resolve(ROOT, '.' + (name === '/' ? '/public/realtime-review.html' : name));
    const relative = path.relative(ROOT, file);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      response.writeHead(403).end();
      return;
    }
    const bytes = await fs.readFile(file);
    response.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(bytes);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Realtime comparison : http://127.0.0.1:${port}/public/realtime-review.html`);
  console.log(`Formal mission      : http://127.0.0.1:${port}/public/index.html`);
  console.log(`Training ground     : http://127.0.0.1:${port}/public/training.html`);
});
