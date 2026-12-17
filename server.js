const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const pub = f => path.join(__dirname, 'public', f);
const FILES = {
  '/app.js': [pub('app.js'), 'text/javascript'], '/verses.js': [pub('verses.js'), 'text/javascript'],
  '/style.css': [pub('style.css'), 'text/css'], '/sw.js': [pub('sw.js'), 'text/javascript'],
  '/manifest.webmanifest': [pub('manifest.webmanifest'), 'application/manifest+json'],
  '/icon-192.png': [pub('icon-192.png'), 'image/png'], '/icon-512.png': [pub('icon-512.png'), 'image/png'],
  '/qrcode.js': [require.resolve('qrcode-generator'), 'text/javascript']
};
const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (p === '/healthz') return res.end('ok');
  const f = FILES[p] || (p === '/' || p === '/host' || /^\/j\/[A-Za-z]{4}$/.test(p) ? [pub('index.html'), 'text/html'] : null);
  if (!f) { res.writeHead(302, { Location: '/' }); return res.end(); }
  fs.readFile(f[0], (e, b) => {
    if (e) { res.writeHead(500); return res.end(); }
    res.writeHead(200, { 'Content-Type': f[1] + (f[1].startsWith('image') ? '' : '; charset=utf-8'), 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(b);
  });
});

// One room per big screen: {key, host, phones:Set, g (what phones see), won (the round already claimed), t}
const rooms = new Map(), L = 'BCDFGHJKLMNPQRSTVWXZ';
const newCode = () => { let c; do c = Array.from({ length: 4 }, () => L[crypto.randomInt(L.length)]).join(''); while (rooms.has(c)); return c; };
const send = (ws, m) => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));
const count = r => { const n = [0, 0, 0, 0, 0, 0]; for (const p of r.phones) if (p.team >= 0) n[p.team]++; send(r.host, { t: 'phones', n }); };
const team = x => Number.isInteger(x) && x >= 0 && x < 6;

const wss = new WebSocketServer({ server, maxPayload: 16384 });
wss.on('connection', ws => {
  ws.alive = true; ws.team = -1; ws.room = null; ws.n = 0;
  ws.on('error', () => {});
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', buf => {
    if (++ws.n > 200) return ws.close();           // more than 200 messages in 10 s
    let m; try { m = JSON.parse(buf); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const r = ws.room;
    if (m.t === 'host' && !r && typeof m.key === 'string' && m.key.length >= 16) {
      let code = typeof m.code === 'string' && /^[B-Z]{4}$/.test(m.code) ? m.code : null, x = code && rooms.get(code);
      if (x && x.key !== m.key) { code = null; x = null; }
      if (!x) {
        if (rooms.size >= 300) return send(ws, { t: 'full' });
        code = code || newCode(); x = { code, key: m.key, phones: new Set(), g: null, won: 0 }; rooms.set(code, x);
      }
      const old = x.host; x.host = ws; x.t = Date.now(); ws.room = x; ws.isHost = true;
      if (old && old !== ws) { send(old, { t: 'moved' }); old.close(); }
      send(ws, { t: 'ok', code }); count(x);
    } else if (m.t === 'g' && ws.isHost && r.host === ws && m.g && typeof m.g === 'object') {
      r.g = m.g; r.t = Date.now(); for (const p of r.phones) send(p, { t: 'g', g: r.g });
    } else if (m.t === 'join' && !r && typeof m.code === 'string') {
      const x = rooms.get(m.code.toUpperCase());
      if (!x) return send(ws, { t: 'none' });
      if (x.phones.size >= 100) return send(ws, { t: 'full' });
      ws.room = x; x.phones.add(ws); if (team(m.team)) ws.team = m.team;
      send(ws, { t: 'g', g: x.g }); count(x);
    } else if (m.t === 'team' && r && !ws.isHost) {
      ws.team = team(m.team) ? m.team : -1; count(r);
    } else if (m.t === 'buzz' && r && !ws.isHost && ws.team >= 0) {
      const g = r.g;                                // the first valid buzz of a round wins
      if (g && g.ph === 'play' && g.turn < 0 && m.o === g.o && r.won !== g.o && Array.isArray(g.names) && ws.team < g.names.length && !(Array.isArray(g.lock) && g.lock.includes(ws.team)) && r.host && r.host.readyState === 1) {
        r.won = g.o; send(r.host, { t: 'buzz', team: ws.team, o: g.o });
      }
    } else if (m.t === 'hi') send(ws, { t: 'hi' });
  });
  ws.on('close', () => {
    const r = ws.room; if (!r) return;
    if (ws.isHost) { if (r.host === ws) { r.host = null; r.t = Date.now(); } }
    else { r.phones.delete(ws); count(r); }
  });
});
setInterval(() => { for (const ws of wss.clients) { ws.n = 0; } }, 10000);
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  for (const [c, r] of rooms) if (!r.host && Date.now() - r.t > 2 * 3600e3) { for (const p of r.phones) p.close(); rooms.delete(c); }
}, 20000);
server.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Crack the verse is running'));
