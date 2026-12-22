// Local development only. No npm packages required.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function createServer() {
  return http.createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const port = pathname.startsWith('/re/') ? 8081 : pathname.startsWith('/stocksdata/') ? 8082 : pathname.startsWith('/pf/') ? 8083 : null;
    if (port) {
      const upstream = http.request({
        hostname: '127.0.0.1', port, path: request.url, method: request.method,
        headers: { ...request.headers, host: 'localhost:' + port }
      }, result => {
        response.writeHead(result.statusCode, result.headers);
        result.pipe(response);
      });
      upstream.on('error', () => {
        if (!response.headersSent) response.writeHead(502, { 'Content-Type': 'text/plain' });
        response.end('Backend unavailable on localhost:' + port + '. Start the backend and retry.');
      });
      request.on('aborted', () => upstream.destroy());
      request.pipe(upstream);
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }
    let file;
    try {
      file = path.resolve(root, '.' + decodeURIComponent(pathname === '/' ? '/index.html' : pathname));
    } catch {
      response.writeHead(400); response.end('Invalid URL'); return;
    }
    const relative = path.relative(root, file);
    if (relative.startsWith('..') || path.isAbsolute(relative) || !types[path.extname(file)] || relative.split(path.sep).some(part => part.startsWith('.'))) {
      response.writeHead(404); response.end('Not found'); return;
    }
    fs.readFile(file, (error, data) => {
      if (error) { response.writeHead(404); response.end('Not found'); return; }
      response.writeHead(200, { 'Content-Type': types[path.extname(file)] + '; charset=utf-8', 'Cache-Control': 'no-store' });
      response.end(request.method === 'HEAD' ? undefined : data);
    });
  });
}

if (require.main === module) {
  const server = createServer();
  server.on('error', error => { console.error(error.message); process.exitCode = 1; });
  server.listen(5500, '127.0.0.1', () => console.log('NHD frontend: http://localhost:5500\nProxy: /re/ -> localhost:8081, /stocksdata/ -> localhost:8082\nPress Ctrl+C to stop.'));
}
module.exports = { createServer };
