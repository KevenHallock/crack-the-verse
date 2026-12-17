const $ = i => document.getElementById(i);
const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
const el = (t, x, c) => { const e = document.createElement(t); e.textContent = x; if (c) e.className = c; return e; };
const Btn = (t, f, c) => { const b = el('button', t, c); b.onclick = f; return b; };
let ac;
function beep(f, d, w = 'triangle', at = 0) { try { ac = ac || new AudioContext(); const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = w; o.frequency.value = f; g.gain.setValueAtTime(.14, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); } catch (e) {} }

// A socket that reconnects by itself
let ws, live = false, stopped = false;
const tell = m => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
function link(hello, onMsg, onLive) {
  let last = Date.now(), timer;
  const open = () => {
    clearTimeout(timer); if (stopped || ws && ws.readyState < 2) return;
    const k = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    k.onopen = () => { last = Date.now(); k.send(JSON.stringify(hello())); };
    k.onmessage = e => { last = Date.now(); if (k === ws) onMsg(JSON.parse(e.data)); };
    k.onclose = () => { if (k !== ws) return; live = false; onLive(); timer = setTimeout(open, 1500); };
  };
  open();
  setInterval(() => { if (Date.now() - last > 25000 && ws.readyState === 1) ws.close(); else tell({ t: 'hi' }); }, 8000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) open(); });
}
const awake = () => { try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {} };
document.addEventListener('visibilitychange', () => { if (!document.hidden && location.pathname !== '/') awake(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

const jm = location.pathname.match(/^\/j\/([A-Za-z]{4})$/);
if (location.pathname === '/host') host(); else if (jm) phone(jm[1].toUpperCase()); else home();

// ---------- front door
function home() {
  $('home').hidden = false; $('code').value = new URLSearchParams(location.search).get('c') || '';
  if (location.search) $('st').textContent = 'That game was not found';
  $('jf').onsubmit = e => { e.preventDefault(); const c = $('code').value.trim().toUpperCase(); if (/^[A-Z]{4}$/.test(c)) location.href = '/j/' + c; };
  $('hostgo').onclick = () => { location.href = '/host'; };
  let ask; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('inst').hidden = false; });
  $('inst').onclick = () => { ask.prompt(); $('inst').hidden = true; };
  $('ios').hidden = !/iPhone|iPad/.test(navigator.userAgent) || !!navigator.standalone;
}

// ---------- team phone
function phone(code) {
  let G = null, sent = 0, mine = store('team-' + code);
  $('phone').hidden = false; $('st').textContent = 'Game ' + code;
  link(() => ({ t: 'join', code, team: mine }), m => {
    if (m.t === 'none') { if (!G) { stopped = true; location.replace('/?c=' + code); } else setTimeout(() => ws.close(), 2000); return; }
    if (m.t === 'full') { stopped = true; $('pm').textContent = 'This game is full.'; return; }
    if (m.t === 'g') { live = true; G = m.g || G; draw(); }
  }, draw);
  $('hit').onclick = () => { if (!G || !live) return; awake(); sent = G.o; tell({ t: 'buzz', o: G.o }); beep(440, .2); draw(); };
  $('sw').onclick = () => { mine = null; draw(); };
  function draw() {
    const g = G, ok = live && g && Array.isArray(g.names);
    if (!Number.isInteger(mine) || ok && mine >= g.names.length) mine = null;
    const ch = ok && mine == null, H = $('hit');
    $('pick').hidden = !ch; H.hidden = $('sw').hidden = !ok || ch; $('pl').hidden = !ok;
    if (!ok) { $('pt').hidden = true; $('pm').textContent = live ? 'Waiting for the big screen…' : 'Connecting…'; return; }
    $('pl').replaceChildren(...g.tiles.map(x => el('b', x)));
    const pt = $('pt'); pt.hidden = !(g.ph === 'play' && g.turn >= 0 && g.left > 0); pt.textContent = g.left; pt.className = 'big' + (g.low ? ' low' : '');
    if (ch) { $('pm').textContent = 'Which team are you?'; $('pick').replaceChildren(...g.names.map((n, i) => Btn(n, () => { mine = i; sent = 0; store('team-' + code, i); tell({ t: 'team', team: i }); awake(); draw(); }))); return; }
    const open = g.ph === 'play' && g.turn < 0, out = g.lock.includes(mine), me = g.ph === 'play' && g.turn === mine, was = H.className === 'me';
    $('pm').textContent = g.names[mine] + (g.ph === 'setup' ? '' : ': ' + g.sc[mine] + (g.ref ? ' · ' + g.ref : ''));
    H.disabled = !open || out || sent === g.o; H.className = me ? 'me' : '';
    H.textContent = me ? 'Your turn! Say a word' : g.ph === 'setup' ? 'You’re in! Wait for the start' : g.ph === 'end' ? g.msg : g.ph === 'shown' ? 'Wait for the next verse' : open ? out ? 'Sit this one out' : sent === g.o ? 'Buzzed…' : 'BUZZ!' : g.names[g.turn] + ' is up';
    if (me && !was && navigator.vibrate) navigator.vibrate(200);
  }
  draw();
}

// ---------- big screen
function host() {
  const fresh = o => ({ ph: 'setup', names: ['Team 1', 'Team 2', 'Team 3', 'Team 4'], sel: START.map(r => V.findIndex(v => v[0] === r)).filter(i => i >= 0), clk: 15, sc: [], deck: [], r: 0, turn: -1, lock: [], up: [], msg: '', ...o });
  let tick = 0, left = 0;
  let key = store('hostkey'), code = store('hostcode'), moved = false, n = [0, 0, 0, 0, 0, 0], tok = Date.now(), hist = [];
  if (!key) { key = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join(''); store('hostkey', key); }
  let s = store('game'); if (s && s.clk === undefined) s.clk = 15;
  if (!s || !s.names || [...s.sel, ...s.deck].some(i => !V[i])) s = fresh();
  const push = () => { hist.push(JSON.stringify(s)); if (hist.length > 60) hist.shift(); };
  const nm = i => s.names[i].trim() || 'Team ' + (i + 1), W = () => V[s.deck[s.r]][1].split(/\s+/);
  const letter = w => (w.match(/[A-Za-z0-9]/) || [w[0]])[0].toUpperCase();
  const open = () => { s.turn = -1; tok = Math.max(Date.now(), tok + 1); };
  const win = () => { const top = Math.max(...s.sc), t = s.sc.map((x, i) => i).filter(i => s.sc[i] === top); return t.length > 1 ? 'Tie: ' + t.map(nm).join(' and ') : nm(t[0]) + ' wins!'; };
  link(() => ({ t: 'host', key, code }), m => {
    if (m.t === 'ok') { live = true; code = m.code; store('hostcode', code); qr(); share(); }
    if (m.t === 'phones') { n = m.n; stat(); }
    if (m.t === 'buzz' && m.o === tok) take(m.team);
    if (m.t === 'moved') { stopped = moved = true; live = false; stat(); }
  }, () => stat());
  function share() {
    const on = s.ph !== 'setup' && s.ph !== 'end', w = on ? W() : [];
    tell({ t: 'g', g: { o: tok, ph: s.ph, names: s.names.map((x, i) => nm(i)), sc: s.sc, turn: s.turn, lock: s.lock, left: tick ? left : 0, low: left <= 3, ref: on ? V[s.deck[s.r]][0] : '', msg: s.ph === 'end' ? win() : '', tiles: w.map((x, i) => s.ph !== 'play' || s.up.includes(i) ? x : letter(x)) } });
  }
  function qr() {
    const url = location.origin + '/j/' + code;
    document.querySelectorAll('.qr').forEach(q => {
      const k = qrcode(0, 'M'); k.addData(url); k.make();
      const t = document.createElement('template'); t.innerHTML = k.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
      const d = el('div', ''); d.append(el('p', 'Scan to get your team’s button'), el('p', code, 'big'), el('p', 'Or go to ' + location.host + ' and type the code'), el('p', '', 'cn'));
      q.replaceChildren(t.content, d);
    }); stat();
  }
  function stat() {
    const c = n.slice(0, s.names.length).filter(Boolean).length;
    const t = moved ? 'This game was opened on another screen. Reload to bring it back here.' : live ? `Teams with a phone: ${c} of ${s.names.length}` : 'Reconnecting…';
    document.querySelectorAll('.cn').forEach(e => { e.textContent = t; });
    [...$('teams').children].forEach((b, i) => { b.querySelector('small').textContent = n[i] ? n[i] > 1 ? n[i] + ' phones ready' : 'Phone ready' : ''; });
    $('st').textContent = !live ? t : s.ph === 'setup' ? '' : s.ph === 'end' ? 'Final score' : `Verse ${s.r + 1} of ${s.deck.length}`;
  }
  function take(i) { if (s.ph !== 'play' || s.turn >= 0 || s.lock.includes(i) || i >= s.names.length) return; push(); s.turn = i; s.msg = nm(i) + ' buzzed first! Guess a word'; beep(660, .12); beep(990, .3, 'triangle', .1); draw(); }
  function begin() { s.up = []; s.lock = []; s.msg = ''; s.ph = 'play'; open(); }
  function next() { if (s.r + 1 >= s.deck.length) { s.ph = 'end'; s.turn = -1; [523, 659, 784, 1047].forEach((f, i) => beep(f, .3, 'triangle', i * .14)); } else { s.r++; begin(); } }
  const again = () => { s = fresh({ names: s.names, sel: s.sel, clk: s.clk }); };
  const halt = () => { clearInterval(tick); tick = 0; };
  const showClock = () => { const c = $('clock'); c.hidden = !tick; c.textContent = left; c.className = 'big' + (left <= 3 ? ' low' : ''); };
  function clock(has) {
    if (!has || !s.clk) { halt(); return showClock(); }
    if (tick) return showClock();
    left = s.clk; tick = setInterval(() => { left--; if (left <= 0) { halt(); miss("Time's up!"); return; } if (left <= 3) beep(900, .08); showClock(); share(); }, 1000); showClock();
  }
  const go = () => { const k = s.sel.length; $('go').disabled = !k; $('go').textContent = k ? `Start with ${k} verse${k > 1 ? 's' : ''}` : 'Pick a verse first'; };
  function setup() {
    $('names').replaceChildren(...s.names.map((x, i) => { const e = el('input', ''); e.id = 'n' + i; e.maxLength = 18; e.value = x; e.setAttribute('aria-label', 'Name of team ' + (i + 1)); e.oninput = () => { s.names[i] = e.value; store('game', s); }; e.onchange = share; return e; }));
    $('list').replaceChildren(...V.map((v, i) => { const l = el('label', ''), c = el('input', ''); c.type = 'checkbox'; c.id = 'v' + i; c.checked = s.sel.includes(i); c.onchange = () => { s.sel = c.checked ? [...s.sel, i] : s.sel.filter(x => x !== i); go(); store('game', s); }; l.append(c, v[0]); return l; }));
    $('clk').value = s.clk; $('clk').onchange = e => { s.clk = +e.target.value; store('game', s); };
    $('add').disabled = s.names.length > 5; $('rem').disabled = s.names.length < 3; go();
  }
  function draw() {
    const su = s.ph === 'setup', p = s.ph === 'play', end = s.ph === 'end', has = p && s.turn >= 0;
    $('setup').hidden = !su; $('game').hidden = su; store('game', s); share();
    if (su) { setup(); return stat(); }
    const top = Math.max(...s.sc);
    $('teams').replaceChildren(...s.names.map((x, i) => { const b = Btn('', () => take(i), (end ? s.sc[i] === top : has && i === s.turn) ? 'on' : p && s.lock.includes(i) ? 'out' : ''), a = el('span', nm(i)); a.append(el('small', '')); b.append(a, el('span', s.sc[i], 'big')); return b; })); stat();
    $('ref').textContent = end ? win() : V[s.deck[s.r]][0];
    $('msg').textContent = p ? has ? s.msg : (s.msg ? s.msg + ' ' : '') + 'Hit your button!' : '';
    $('tiles').replaceChildren(...(end ? [] : W()).map((x, i) => {
      const u = !p || s.up.includes(i), b = Btn(u ? x : letter(x), () => {
        push(); s.up.push(i); s.sc[s.turn]++; s.msg = nm(s.turn) + ' gets 1 point.'; s.lock = []; beep(880, .15); beep(1175, .2, 'triangle', .09);
        if (s.up.length === W().length) { s.ph = 'shown'; s.turn = -1; } else open(); draw();
      }, s.up.includes(i) ? 'up' : ''); b.disabled = u || !has; b.setAttribute('aria-label', u ? x : 'Letter ' + letter(x)); return b;
    }));
    clock(has); share();
    $('acts').hidden = !p; $('wrong').disabled = $('whole').disabled = !has; $('bon').hidden = p;
    $('bon').replaceChildren(...(p ? [] : [Btn(end ? 'Play again' : s.r + 1 < s.deck.length ? 'Next verse' : 'See the winner', () => { push(); end ? again() : next(); draw(); })]));
    $('adj').replaceChildren(...s.names.map((x, i) => { const d = el('div', ''); d.append(el('span', nm(i)), ...[-1, 1].map(k => Btn(k < 0 ? '−1' : '+1', () => { push(); s.sc[i] += k; draw(); }, 'alt'))); return d; }));
    $('undo').disabled = !hist.length; $('skip').disabled = end;
  }
  $('add').onclick = () => { s.names.push('Team ' + (s.names.length + 1)); draw(); }; $('rem').onclick = () => { s.names.pop(); draw(); };
  $('five').onclick = () => { s.sel = V.map((v, i) => [Math.random(), i]).sort((x, y) => x[0] - y[0]).slice(0, 5).map(x => x[1]); draw(); };
  $('all').onclick = () => { s.sel = V.map((v, i) => i); draw(); }; $('clr').onclick = () => { s.sel = []; draw(); };
  $('go').onclick = () => { hist = []; s.deck = [...s.sel]; s.sc = s.names.map(() => 0); s.r = 0; begin(); awake(); draw(); scrollTo(0, 0); };
  function miss(t) { push(); halt(); beep(110, .7, 'sawtooth'); $('x').textContent = t; $('x').hidden = false; setTimeout(() => { $('x').hidden = true; }, 900); s.msg = nm(s.turn) + ' missed.'; s.lock = s.lock.length + 1 >= s.names.length ? [] : [...s.lock, s.turn]; open(); draw(); }
  $('wrong').onclick = () => miss('Nope!');
  $('whole').onclick = () => { push(); s.sc[s.turn] += 3; s.ph = 'shown'; s.turn = -1; [659, 880, 1175].forEach((f, i) => beep(f, .25, 'triangle', i * .1)); draw(); };
  $('show').onclick = () => { push(); s.ph = 'shown'; s.turn = -1; draw(); };
  $('undo').onclick = () => { if (hist.length) { halt(); s = JSON.parse(hist.pop()); tok = Math.max(Date.now(), tok + 1); draw(); } };
  $('skip').onclick = () => { push(); next(); draw(); }; $('re').onclick = () => { hist = []; again(); draw(); };
  addEventListener('keydown', e => { if (e.target.tagName !== 'INPUT' && /^[1-6]$/.test(e.key)) take(e.key - 1); });
  draw();
}
