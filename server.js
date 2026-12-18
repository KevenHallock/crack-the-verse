const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const pub = f => path.join(__dirname, 'public', f);
const YV = process.env.YVP_BASE || 'https://api.youversion.com', KEY = process.env.YVP_APP_KEY || '';
const FILES = {
  '/app.js': [pub('app.js'), 'text/javascript'], '/verses.js': [pub('verses.js'), 'text/javascript'], '/books.js': [pub('books.js'), 'text/javascript'],
  '/style.css': [pub('style.css'), 'text/css'], '/sw.js': [pub('sw.js'), 'text/javascript'],
  '/manifest.webmanifest': [pub('manifest.webmanifest'), 'application/manifest+json'],
  '/icon-192.png': [pub('icon-192.png'), 'image/png'], '/icon-512.png': [pub('icon-512.png'), 'image/png'],
  '/qrcode.js': [require.resolve('qrcode-generator'), 'text/javascript']
};

// ---- YouVersion: the server asks YouVersion, so the app key stays here. Answers are kept for a day.
const cache = new Map();
async function yv(p) {
  const hit = cache.get(p); if (hit && Date.now() - hit.t < 864e5) return hit.v;
  const r = await fetch(YV + p, { headers: { 'X-YVP-App-Key': KEY, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw r.status;
  const v = await r.json(); if (cache.size > 3000) cache.clear(); cache.set(p, { v, t: Date.now() }); return v;
}
const json = (res, code, o) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
async function api(p, q, res) {
  if (!KEY) return json(res, 200, { ok: false, why: 'nokey' });
  try {
    if (p === '/api/bibles') {
      const lang = /^[a-z]{2,3}$/.test(q.get('lang') || '') ? q.get('lang') : 'en';
      const d = await yv(`/v1/bibles?language_ranges[]=${lang}&fields[]=id&fields[]=abbreviation&fields[]=localized_title&page_size=*`);
      return json(res, 200, { ok: true, list: (d.data || []).map(b => ({ id: b.id, abbr: b.abbreviation, title: b.localized_title })) });
    }
    const id = q.get('bible');
    if (!/^\d{1,6}$/.test(id || '')) return json(res, 400, { ok: false });
    if (p === '/api/bible') {
      const b = await yv(`/v1/bibles/${id}`);
      return json(res, 200, { ok: true, id: b.id, abbr: b.localized_abbreviation || b.abbreviation, title: b.localized_title || b.title, copy: (b.copyright || '').trim() || (b.promotional_content || '').trim() });
    }
    if (p === '/api/passage') {
      const u = q.get('ref') || '';
      if (!/^[1-3]?[A-Z]{2,3}\.\d{1,3}\.\d{1,3}(-\d{1,3})?$/.test(u)) return json(res, 400, { ok: false });
      const d = await yv(`/v1/bibles/${id}/passages/${u}?format=text`);
      return json(res, 200, { ok: true, text: String(d.content || '').replace(/[¶\u00a0]/g, ' ').replace(/\s+/g, ' ').trim(), reference: d.reference || '' });
    }
  } catch (e) { return json(res, 200, { ok: false, why: e === 404 ? 'missing' : 'error' }); }
  json(res, 404, { ok: false });
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname;
  if (p === '/healthz') return res.end('ok');
  if (p.startsWith('/api/')) return api(p, u.searchParams, res);
  const f = FILES[p] || (p === '/' || p === '/host' || /^\/[ja]\/[A-Za-z]{4}$/.test(p) ? [pub('index.html'), 'text/html'] : null);
  if (!f) { res.writeHead(302, { Location: '/' }); return res.end(); }
  fs.readFile(f[0], (e, b) => {
    if (e) { res.writeHead(500); return res.end(); }
    res.writeHead(200, { 'Content-Type': f[1] + (f[1].startsWith('image') ? '' : '; charset=utf-8'), 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    res.end(b);
  });
});

// One room per big screen: host, team phones, and the host's answer phones (judges)
const rooms = new Map(), L = 'BCDFGHJKLMNPQRSTVWXZ';
const newCode = () => { let c; do c = Array.from({ length: 4 }, () => L[crypto.randomInt(L.length)]).join(''); while (rooms.has(c)); return c; };
const send = (ws, m) => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));
const count = r => { const n = [0, 0, 0, 0, 0, 0]; for (const p of r.phones) if (p.team >= 0) n[p.team]++; send(r.host, { t: 'phones', n, judges: r.judges.size }); };
const team = x => Number.isInteger(x) && x >= 0 && x < 6;
const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

const wss = new WebSocketServer({ server, maxPayload: 65536 });
wss.on('connection', ws => {
  ws.alive = true; ws.team = -1; ws.room = null; ws.n = 0;
  ws.on('error', () => {});
  ws.on('pong', () => { ws.alive = true; });
  ws.on('message', buf => {
    if (++ws.n > 200) return ws.close();
    let m; try { m = JSON.parse(buf); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const r = ws.room;
    if (m.t === 'host' && !r && typeof m.key === 'string' && m.key.length >= 16 && typeof m.akey === 'string' && m.akey.length >= 16) {
      let code = typeof m.code === 'string' && /^[B-Z]{4}$/.test(m.code) ? m.code : null, x = code && rooms.get(code);
      if (x && !same(x.key, m.key)) { code = null; x = null; }
      if (!x) {
        if (rooms.size >= 300) return send(ws, { t: 'full' });
        code = code || newCode(); x = { code, key: m.key, phones: new Set(), judges: new Set(), g: null, a: null, won: 0 }; rooms.set(code, x);
      }
      if (x.akey && !same(x.akey, m.akey)) { for (const j of x.judges) j.close(); x.judges.clear(); }
      x.akey = m.akey;
      const old = x.host; x.host = ws; x.t = Date.now(); ws.room = x; ws.isHost = true;
      if (old && old !== ws) { send(old, { t: 'moved' }); old.close(); }
      send(ws, { t: 'ok', code }); count(x);
    } else if (m.t === 'g' && ws.isHost && r.host === ws && m.g && typeof m.g === 'object') {
      r.g = m.g; r.t = Date.now(); for (const p of r.phones) send(p, { t: 'g', g: r.g });
      if (m.a && typeof m.a === 'object') { r.a = m.a; for (const j of r.judges) send(j, { t: 'a', a: r.a }); }
    } else if (m.t === 'judge' && !r && typeof m.code === 'string') {
      const x = rooms.get(m.code.toUpperCase());
      if (!x || !same(x.akey, m.k)) return send(ws, { t: 'none' });
      if (x.judges.size >= 5) return send(ws, { t: 'full' });
      ws.room = x; ws.isJudge = true; x.judges.add(ws); send(ws, { t: 'a', a: x.a }); count(x);
    } else if (m.t === 'cmd' && ws.isJudge && r.judges.has(ws) && m.c && typeof m.c === 'object') {
      send(r.host, { t: 'cmd', c: m.c });
    } else if (m.t === 'join' && !r && typeof m.code === 'string') {
      const x = rooms.get(m.code.toUpperCase());
      if (!x) return send(ws, { t: 'none' });
      if (x.phones.size >= 100) return send(ws, { t: 'full' });
      ws.room = x; x.phones.add(ws); if (team(m.team)) ws.team = m.team;
      send(ws, { t: 'g', g: x.g }); count(x);
    } else if (m.t === 'team' && r && !ws.isHost && !ws.isJudge) {
      ws.team = team(m.team) ? m.team : -1; count(r);
    } else if (m.t === 'buzz' && r && !ws.isHost && !ws.isJudge && ws.team >= 0) {
      const g = r.g;
      if (g && g.ph === 'play' && g.turn < 0 && m.o === g.o && r.won !== g.o && Array.isArray(g.names) && ws.team < g.names.length && !(Array.isArray(g.lock) && g.lock.includes(ws.team)) && r.host && r.host.readyState === 1) {
        r.won = g.o; send(r.host, { t: 'buzz', team: ws.team, o: g.o });
      }
    } else if (m.t === 'hi') send(ws, { t: 'hi' });
  });
  ws.on('close', () => {
    const r = ws.room; if (!r) return;
    if (ws.isHost) { if (r.host === ws) { r.host = null; r.t = Date.now(); } }
    else if (ws.isJudge) { r.judges.delete(ws); count(r); }
    else { r.phones.delete(ws); count(r); }
  });
});
setInterval(() => { for (const ws of wss.clients) ws.n = 0; }, 10000);
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  for (const [c, r] of rooms) if (!r.host && Date.now() - r.t > 2 * 3600e3) { for (const p of [...r.phones, ...r.judges]) p.close(); rooms.delete(c); }
}, 20000);
server.listen(process.env.PORT || 3000, '0.0.0.0', () => {
  console.log('Crack the verse is running' + (KEY ? ' with YouVersion' : ''));
  if (KEY) yv('/v1/bibles?language_ranges[]=en&fields[]=id&fields[]=abbreviation&fields[]=localized_title&page_size=*')
    .then(d => console.log('YouVersion OK: ' + (d.data || []).length + ' English versions: ' + (d.data || []).map(b => b.abbreviation + '=' + b.id).join(', ')),
      e => console.log('YouVersion check failed: ' + e));
  if (KEY) yv('/v1/bibles/3034/passages/JHN.3.16?format=text').then(d => console.log('YouVersion verse OK: ' + String(d.content).slice(0, 60)), e => console.log('YouVersion verse failed: ' + e));
});
