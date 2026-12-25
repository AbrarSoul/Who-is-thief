// Start with: node server.js   (Node 20 or newer, nothing to install)
const http = require('http'), fs = require('fs'), path = require('path'), E = require('./engine.js');
const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace('<!--MODE-->', '<script>window.ONLINE=true</script>');
const engine = fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8');
const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url.split('?')[0] === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }); return res.end(page); }
  if (req.method === 'GET' && req.url.split('?')[0] === '/engine.js') { res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache' }); return res.end(engine); }
  if (req.method !== 'POST' || req.url !== '/api') return send(res, 404, { error: 'not found' });
  let raw = '';
  req.setEncoding('utf8');
  req.on('data', d => { raw += d; if (raw.length > 4000) req.destroy(); });
  req.on('end', () => {
    try {
      const b = JSON.parse(raw);
      if (b.op === 'create') { if (E.rooms.size >= 500) return send(res, 503, { error: 'সার্ভার ভরে গেছে, পরে চেষ্টা করুন' }); return send(res, 200, E.create(b.name, b.g, b.dev)); }
      if (b.op === 'join') return send(res, 200, E.join(b.code, b.name, b.g, b.dev));
      if (b.op === 'rejoin') return send(res, 200, E.rejoin(b.code, b.pin, b.dev));
      if (b.op === 'status') return send(res, 200, E.status(b.code, b.token, b.cancel));
      if (b.op === 'act') E.act(b.code, b.token, b.type, b.v);
      if (b.op === 'act' && b.type === 'leave') return send(res, 200, {});
      send(res, 200, E.view(b.code, b.token, Number(b.since) || 0));
    } catch (e) { if (!e.user && !(e instanceof SyntaxError)) console.error(e); send(res, 400, { error: e.user ? e.message : 'কিছু একটা ভুল হয়েছে', gone: !!e.gone }); }
  });
});
setInterval(() => E.tick(), 100);
server.listen(process.env.PORT || 3000, () => console.log('Game running: http://localhost:' + (process.env.PORT || 3000)));
