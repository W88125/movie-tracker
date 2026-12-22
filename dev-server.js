// Tiny local server for trying the app on your computer: node dev-server.js
// Then open http://127.0.0.1:5174 (add ?demo for demo mode).
const http = require('http'), fs = require('fs'), path = require('path');
const root = __dirname, port = +process.env.PORT || 5174;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const blocked = /(^|[\\/])(\.|node_modules|scripts|supabase|swipe)/;
http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html');
  const p = path.join(root, rel);
  if (!p.startsWith(root) || blocked.test(path.relative(root, p))) { res.writeHead(403); return res.end(); }
  fs.readFile(p, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': (types[path.extname(p)] || 'application/octet-stream') + '; charset=utf-8' });
    res.end(data);
  });
}).listen(port, '127.0.0.1', () => console.log('Movie night on http://127.0.0.1:' + port));
