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

const jm = location.pathname.match(/^\/([ja])\/([A-Za-z]{4})$/);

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
    if (ch) { $('pm').textContent = 'Which team are you?'; $('pick').replaceChildren(...g.names.map((n, i) => { const pb = Btn(n, () => { mine = i; sent = 0; store('team-' + code, i); tell({ t: 'team', team: i }); awake(); draw(); }); paint(pb, i); pb.style.background = 'var(--tc)'; pb.style.color = 'var(--tt)'; return pb; })); return; }
    const open = g.ph === 'play' && g.turn < 0, out = g.lock.includes(mine), me = g.ph === 'play' && g.turn === mine, was = H.className === 'me';
    $('pm').textContent = g.names[mine] + (g.ph === 'setup' ? '' : ': ' + g.sc[mine] + (g.ref ? ' · ' + g.ref : ''));
    paint(H, mine); H.disabled = !open || out || sent === g.o; H.className = me ? 'me' : '';
    H.textContent = me ? 'Your turn! Say a word' : g.ph === 'setup' ? 'You’re in! Wait for the start' : g.ph === 'end' ? g.msg : g.ph === 'shown' ? 'Wait for the next verse' : open ? out ? 'Sit this one out' : sent === g.o ? 'Buzzed…' : 'BUZZ!' : g.names[g.turn] + ' is up';
    if (me && !was && navigator.vibrate) navigator.vibrate(200);
  }
  draw();
}

const TC = [['#ff5a5f', '#fff'], ['#3fa9f5', '#fff'], ['#4cc864', '#123'], ['#ffd93d', '#123'], ['#7b5cff', '#fff'], ['#ff9f1c', '#123']];
const paint = (e, i) => { e.style.setProperty('--tc', TC[i % 6][0]); e.style.setProperty('--tt', TC[i % 6][1]); };
const NKJV = 'Scripture taken from the New King James Version®. Copyright © 1982 by Thomas Nelson. Used by permission. All rights reserved.';
const getj = async u => { try { const r = await fetch(u); return await r.json(); } catch (e) { return { ok: false, why: 'error' }; } };
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');

// ---------- big screen
function host() {
  const base = () => V.map(v => ({ ref: v[0], usfm: toUsfm(v[0]), text: v[1] }));
  const fresh = o => ({ ph: 'setup', names: ['Team 1', 'Team 2', 'Team 3', 'Team 4'], list: base(), ver: null, tx: {}, sel: START.map(r => V.findIndex(v => v[0] === r)).filter(i => i >= 0), clk: 15, sc: [], deck: [], r: 0, turn: -1, lock: [], up: [], msg: '', ...o });
  let tick = 0, left = 0, loading = '';
  let key = store('hostkey'), akey = store('akey'), code = store('hostcode'), moved = false, n = [0, 0, 0, 0, 0, 0], judges = 0, tok = Date.now(), hist = [];
  if (!key) { key = rnd(); store('hostkey', key); }
  if (!akey) { akey = rnd(); store('akey', akey); }
  let s = store('game');
  if (s && s.names) { if (s.clk === undefined) s.clk = 15; if (!s.list) { s.list = base(); s.ver = null; s.tx = {}; } }
  if (!s || !s.names || [...s.sel, ...s.deck].some(i => !s.list[i])) s = fresh();
  const push = () => { hist.push(JSON.stringify(s)); if (hist.length > 60) hist.shift(); };
  const nm = i => s.names[i].trim() || 'Team ' + (i + 1);
  const text = i => s.ver ? s.tx[i] || '' : s.list[i].text || '';
  const cur = () => s.deck[s.r], W = () => text(cur()).split(/\s+/).filter(Boolean);
  const letter = w => (w.match(/[A-Za-z0-9]/) || [w[0]])[0].toUpperCase();
  const open = () => { s.turn = -1; tok = Math.max(Date.now(), tok + 1); };
  const win = () => { const top = Math.max(...s.sc), t = s.sc.map((x, i) => i).filter(i => s.sc[i] === top); return t.length > 1 ? 'Tie: ' + t.map(nm).join(' and ') : nm(t[0]) + ' wins!'; };
  const copyLine = () => s.ver ? `Bible text: ${s.ver.title || s.ver.abbr} (${s.ver.abbr}), from YouVersion. ${s.ver.copy}` : NKJV;
  link(() => ({ t: 'host', key, akey, code }), m => {
    if (m.t === 'ok') { live = true; code = m.code; store('hostcode', code); qr(); share(); }
    if (m.t === 'phones') { n = m.n; judges = m.judges || 0; stat(); }
    if (m.t === 'buzz' && m.o === tok) take(m.team);
    if (m.t === 'cmd' && m.c) cmd(m.c);
    if (m.t === 'moved') { stopped = moved = true; live = false; stat(); }
  }, () => stat());
  function share() {
    const on = s.ph !== 'setup' && s.ph !== 'end', w = on ? W() : [], p = s.ph === 'play';
    tell({ t: 'g', g: { o: tok, ph: s.ph, names: s.names.map((x, i) => nm(i)), sc: s.sc, turn: s.turn, lock: s.lock, left: tick ? left : 0, low: left <= 3, ref: on ? s.list[cur()].ref : '', msg: s.ph === 'end' ? win() : '', tiles: w.map((x, i) => !p || s.up.includes(i) ? x : letter(x)) },
      a: { ph: s.ph, ref: on ? s.list[cur()].ref : s.ph === 'end' ? win() : '', words: w, up: s.up, turn: p && s.turn >= 0 ? nm(s.turn) : '', left: tick ? left : 0, low: left <= 3, n: on ? `Verse ${s.r + 1} of ${s.deck.length}` : '', next: s.ph === 'shown' ? (s.r + 1 < s.deck.length ? 'Next verse' : 'See the winner') : s.ph === 'end' ? 'Play again' : '', sc: s.names.map((x, i) => nm(i) + ' ' + (s.sc[i] || 0)).join(' · '), copy: copyLine() } });
  }
  const qrSvg = u => { const k = qrcode(0, 'M'); k.addData(u); k.make(); const t = document.createElement('template'); t.innerHTML = k.createSvgTag({ cellSize: 4, margin: 8, scalable: true }); return t.content; };
  function qr() {
    document.querySelectorAll('.qr').forEach(q => {
      const d = el('div', ''); d.append(el('p', 'Scan to get your team’s button'), el('p', code, 'big'), el('p', 'Or go to ' + location.host + ' and type the code'), el('p', '', 'cn'));
      q.replaceChildren(qrSvg(location.origin + '/j/' + code), d);
    }); stat();
  }
  const jshow = () => { if (!code) return; $('jqr').replaceChildren(qrSvg(location.origin + '/a/' + code + '#' + akey)); $('jq').hidden = false; };
  $('jgo').onclick = $('jgo2').onclick = jshow; $('jqx').onclick = () => { $('jq').hidden = true; };
  function stat() {
    const c = n.slice(0, s.names.length).filter(Boolean).length;
    const t = moved ? 'This game was opened on another screen. Reload to bring it back here.' : live ? `Teams with a phone: ${c} of ${s.names.length}` + (judges ? ' · Answer phone connected' : '') : 'Reconnecting…';
    document.querySelectorAll('.cn').forEach(e => { e.textContent = t; });
    [...$('teams').children].forEach((b, i) => { b.querySelector('small').textContent = n[i] ? n[i] > 1 ? n[i] + ' phones ready' : 'Phone ready' : ''; });
    $('st').textContent = !live ? t : s.ph === 'setup' ? '' : s.ph === 'end' ? 'Final score' : `Verse ${s.r + 1} of ${s.deck.length}`;
    $('jgo').textContent = $('jgo2').textContent = judges ? 'Answer phone connected (show code again)' : 'Connect my answer phone';
  }
  function take(i) { if (s.ph !== 'play' || s.turn >= 0 || s.lock.includes(i) || i >= s.names.length) return; push(); s.turn = i; s.msg = nm(i) + ' buzzed first! Guess a word'; beep(660, .12); beep(990, .3, 'triangle', .1); draw(); }
  function begin() { s.up = []; s.lock = []; s.msg = ''; s.ph = 'play'; open(); }
  function next() { if (s.r + 1 >= s.deck.length) { s.ph = 'end'; s.turn = -1; [523, 659, 784, 1047].forEach((f, i) => beep(f, .3, 'triangle', i * .14)); } else { s.r++; begin(); } }
  const again = () => { s = fresh({ names: s.names, sel: s.sel, clk: s.clk, list: s.list, ver: s.ver, tx: s.tx }); };
  const halt = () => { clearInterval(tick); tick = 0; };
  const showClock = () => { const c = $('clock'); c.hidden = !tick; c.textContent = left; c.className = 'big' + (left <= 3 ? ' low' : ''); };
  function clock(has) {
    if (!has || !s.clk) { halt(); return showClock(); }
    if (tick) return showClock();
    left = s.clk; tick = setInterval(() => { left--; if (left <= 0) { halt(); miss("Time's up!"); return; } if (left <= 3) beep(900, .08); showClock(); share(); }, 1000); showClock();
  }
  const ready = () => s.sel.filter(i => !text(i));
  const go = () => { const k = s.sel.length, miss = ready().length; $('go').disabled = !k || !!loading || !!miss; $('go').textContent = loading ? 'Loading verses…' : miss ? `${miss} checked verse${miss > 1 ? 's have' : ' has'} no text in this version` : k ? `Start with ${k} verse${k > 1 ? 's' : ''}` : 'Pick a verse first'; };

  // ---- Bible versions from YouVersion
  let bibles = null;
  async function loadBibles() {
    const d = await getj('/api/bibles');
    const sel = $('ver');
    if (!d.ok) { $('vnote').textContent = d.why === 'nokey' ? 'Other versions turn on once the YouVersion key is added on Render.' : 'Couldn’t reach YouVersion right now. The built-in verses still work.'; sel.disabled = true; return; }
    bibles = d.list.sort((a, b) => String(a.abbr).localeCompare(b.abbr));
    sel.replaceChildren(el('option', 'NKJV (built in)'), ...bibles.map(b => { const o = el('option', `${b.abbr}: ${b.title}`); o.value = b.id; return o; }));
    sel.firstChild.value = ''; sel.disabled = false; sel.value = s.ver ? s.ver.id : '';
    if (s.ver && sel.value !== String(s.ver.id)) { const o = el('option', s.ver.abbr); o.value = s.ver.id; sel.append(o); sel.value = s.ver.id; }
    $('vnote').textContent = `${bibles.length} versions from YouVersion.`;
  }
  async function fetchText(i) {
    const v = s.list[i]; if (!v.usfm) return;
    const d = await getj(`/api/passage?bible=${s.ver.id}&ref=${encodeURIComponent(v.usfm)}`);
    if (d.ok && d.text) s.tx[i] = d.text;
  }
  async function useVersion(id) {
    if (s.ph !== 'setup') return;
    if (!id) { s.ver = null; s.tx = {}; $('vnote').textContent = 'Using the built-in NKJV verses.'; return draw(); }
    loading = 'v'; go(); $('vnote').textContent = 'Loading…';
    const b = await getj('/api/bible?bible=' + id);
    if (!b.ok) { loading = ''; $('vnote').textContent = 'Couldn’t load that version. Try another.'; $('ver').value = s.ver ? s.ver.id : ''; return go(); }
    s.ver = { id: b.id, abbr: b.abbr, title: b.title, copy: b.copy }; s.tx = {};
    const all = s.list.map((x, i) => i); let done = 0;
    for (let k = 0; k < all.length; k += 5) { await Promise.all(all.slice(k, k + 5).map(fetchText)); done = Math.min(all.length, k + 5); $('vnote').textContent = `Loading ${b.abbr}… ${done} of ${all.length}`; }
    loading = '';
    const gone = all.filter(i => !s.tx[i]).length;
    $('vnote').textContent = `Using ${b.abbr}.` + (gone ? ` ${gone} verse${gone > 1 ? 's aren’t' : ' isn’t'} in this version.` : '') + (b.copy ? '' : ' YouVersion gave no copyright line for it.');
    draw();
  }
  $('ver').onchange = e => useVersion(e.target.value);
  $('addf').onsubmit = async e => {
    e.preventDefault(); const raw = $('addr').value.trim(), u = toUsfm(raw), M = t => { $('addmsg').textContent = t; };
    if (!u) return M('Type it like John 3:16, 1 John 5:18 or Psalm 23:1-3.');
    if (s.list.some(v => v.usfm === u)) return M('That verse is already on the list.');
    if (!s.ver) return M(bibles ? 'Pick a Bible version above first, so the game can get the words.' : 'Adding new verses needs the YouVersion key on Render.');
    M('Looking it up…');
    const d = await getj(`/api/passage?bible=${s.ver.id}&ref=${encodeURIComponent(u)}`);
    if (!d.ok || !d.text) return M(d.why === 'missing' ? 'That verse isn’t in this version.' : 'Couldn’t get that verse. Check the reference.');
    s.list.push({ ref: d.reference || raw, usfm: u, text: '', mine: 1 }); const i = s.list.length - 1; s.tx[i] = d.text; s.sel.push(i);
    $('addr').value = ''; M(`Added ${d.reference || raw}.`); draw();
  };
  function drop(i) { s.list.splice(i, 1); const f = x => x > i ? x - 1 : x; s.sel = s.sel.filter(x => x !== i).map(f); const t = {}; for (const k in s.tx) if (+k !== i) t[f(+k)] = s.tx[k]; s.tx = t; draw(); }

  function setup() {
    $('names').replaceChildren(...s.names.map((x, i) => { const e = el('input', ''); e.id = 'n' + i; e.maxLength = 18; e.value = x; e.setAttribute('aria-label', 'Name of team ' + (i + 1)); e.oninput = () => { s.names[i] = e.value; store('game', s); }; e.onchange = share; return e; }));
    $('list').replaceChildren(...s.list.map((v, i) => {
      const l = el('label', ''), c = el('input', ''); c.type = 'checkbox'; c.id = 'v' + i; c.checked = s.sel.includes(i);
      c.onchange = () => { s.sel = c.checked ? [...s.sel, i] : s.sel.filter(x => x !== i); go(); store('game', s); };
      l.append(c, el('span', v.ref + (text(i) ? '' : ' (not in this version)')));
      if (v.mine) l.append(Btn('Remove', e => { e.preventDefault(); drop(i); }, 'alt x'));
      return l;
    }));
    $('clk').value = s.clk; $('clk').onchange = e => { s.clk = +e.target.value; store('game', s); };
    $('add').disabled = s.names.length > 5; $('rem').disabled = s.names.length < 3; go();
  }
  function hit(i) {
    if (s.ph !== 'play' || s.turn < 0 || s.up.includes(i) || i >= W().length) return;
    push(); s.up.push(i); s.sc[s.turn]++; s.msg = nm(s.turn) + ' gets 1 point.'; s.lock = []; beep(880, .15); beep(1175, .2, 'triangle', .09);
    if (s.up.length === W().length) { s.ph = 'shown'; s.turn = -1; } else open(); draw();
  }
  function whole() { if (s.ph !== 'play' || s.turn < 0) return; push(); s.sc[s.turn] += 3; s.ph = 'shown'; s.turn = -1; [659, 880, 1175].forEach((f, i) => beep(f, .25, 'triangle', i * .1)); draw(); }
  function reveal() { if (s.ph !== 'play') return; push(); s.ph = 'shown'; s.turn = -1; draw(); }
  function onward() { if (s.ph !== 'shown' && s.ph !== 'end') return; push(); s.ph === 'end' ? again() : next(); draw(); }
  function cmd(c) {
    if (c.k === 'tile' && Number.isInteger(c.i)) hit(c.i);
    else if (c.k === 'wrong' && s.ph === 'play' && s.turn >= 0) miss('Nope!');
    else if (c.k === 'whole') whole(); else if (c.k === 'show') reveal(); else if (c.k === 'next') onward();
  }
  function draw() {
    const su = s.ph === 'setup', p = s.ph === 'play', end = s.ph === 'end', has = p && s.turn >= 0;
    $('setup').hidden = !su; $('game').hidden = su; store('game', s); $('copy').textContent = copyLine();
    if (su) { setup(); share(); return stat(); }
    const top = Math.max(...s.sc);
    $('teams').replaceChildren(...s.names.map((x, i) => { const b = Btn('', () => take(i), (end ? s.sc[i] === top : has && i === s.turn) ? 'on' : p && s.lock.includes(i) ? 'out' : ''), a = el('span', nm(i)); paint(b, i); a.append(el('small', '')); b.append(a, el('span', s.sc[i], 'big')); return b; })); stat();
    $('ref').textContent = end ? win() : s.list[cur()].ref;
    $('msg').textContent = p ? has ? s.msg : (s.msg ? s.msg + ' ' : '') + 'Hit your button!' : '';
    $('tiles').replaceChildren(...(end ? [] : W()).map((x, i) => {
      const u = !p || s.up.includes(i), b = Btn(u ? x : letter(x), () => hit(i), s.up.includes(i) ? 'up' : ''); b.disabled = u || !has; b.setAttribute('aria-label', u ? x : 'Letter ' + letter(x)); return b;
    }));
    clock(has); share();
    $('acts').hidden = !p; $('wrong').disabled = $('whole').disabled = !has; $('bon').hidden = p;
    $('bon').replaceChildren(...(p ? [] : [Btn(end ? 'Play again' : s.r + 1 < s.deck.length ? 'Next verse' : 'See the winner', onward)]));
    $('adj').replaceChildren(...s.names.map((x, i) => { const d = el('div', ''); d.append(el('span', nm(i)), ...[-1, 1].map(k => Btn(k < 0 ? '−1' : '+1', () => { push(); s.sc[i] += k; draw(); }, 'alt'))); return d; }));
    $('undo').disabled = !hist.length; $('skip').disabled = end;
  }
  $('add').onclick = () => { s.names.push('Team ' + (s.names.length + 1)); draw(); }; $('rem').onclick = () => { s.names.pop(); draw(); };
  $('five').onclick = () => { const ok = s.list.map((v, i) => i).filter(i => text(i)); s.sel = ok.map(i => [Math.random(), i]).sort((x, y) => x[0] - y[0]).slice(0, 5).map(x => x[1]); draw(); };
  $('all').onclick = () => { s.sel = s.list.map((v, i) => i).filter(i => text(i)); draw(); }; $('clr').onclick = () => { s.sel = []; draw(); };
  $('go').onclick = () => { if (loading || ready().length) return; hist = []; s.deck = [...s.sel]; s.sc = s.names.map(() => 0); s.r = 0; begin(); awake(); draw(); scrollTo(0, 0); };
  function miss(t) { push(); halt(); beep(110, .7, 'sawtooth'); $('x').textContent = t; $('x').hidden = false; setTimeout(() => { $('x').hidden = true; }, 900); s.msg = nm(s.turn) + ' missed.'; s.lock = s.lock.length + 1 >= s.names.length ? [] : [...s.lock, s.turn]; open(); draw(); }
  $('wrong').onclick = () => miss('Nope!');
  $('whole').onclick = whole; $('show').onclick = reveal;
  $('undo').onclick = () => { if (hist.length) { halt(); s = JSON.parse(hist.pop()); tok = Math.max(Date.now(), tok + 1); draw(); } };
  $('skip').onclick = () => { push(); next(); draw(); }; $('re').onclick = () => { hist = []; again(); draw(); };
  addEventListener('keydown', e => { if (e.target.tagName !== 'INPUT' && /^[1-6]$/.test(e.key)) take(e.key - 1); });
  draw(); loadBibles();
}

// ---------- host's answer phone
function judge(code) {
  const k = location.hash.slice(1); let A = null;
  $('judge').hidden = false; $('st').textContent = 'Answers · ' + code;
  history.replaceState(null, '', location.pathname + location.hash);
  link(() => ({ t: 'judge', code, k }), m => {
    if (m.t === 'none') { stopped = true; $('jt').textContent = 'This answer code doesn’t work. Scan it again from the big screen.'; return; }
    if (m.t === 'full') { stopped = true; $('jt').textContent = 'Too many answer phones are connected.'; return; }
    if (m.t === 'a') { live = true; A = m.a || A; awake(); draw(); }
  }, draw);
  const C = c => () => { tell({ t: 'cmd', c }); if (navigator.vibrate) navigator.vibrate(30); };
  $('jwrong').onclick = C({ k: 'wrong' }); $('jwhole').onclick = C({ k: 'whole' }); $('jshow').onclick = C({ k: 'show' }); $('jnext').onclick = C({ k: 'next' });
  function draw() {
    const a = A, ok = live && a;
    $('jstat').textContent = live ? '' : 'Connecting…';
    if (!ok) { $('jverse').hidden = $('jacts').hidden = $('jnext').hidden = true; $('jt').textContent = live ? 'Waiting for the big screen…' : 'Connecting…'; return; }
    const p = a.ph === 'play', has = p && !!a.turn;
    $('jt').textContent = a.ph === 'setup' ? 'Connected. Start the game on the big screen.' : a.ref + (a.n ? ' · ' + a.n : '');
    $('jclock').textContent = has && a.left ? a.left : ''; $('jclock').className = 'big' + (a.low ? ' low' : '');
    $('jverse').hidden = !a.words.length;
    $('jverse').replaceChildren(...a.words.map((w, i) => { const u = a.up.includes(i), b = Btn(w, C({ k: 'tile', i }), u ? 'up' : has ? 'go' : ''); b.disabled = u || !has; return b; }));
    $('jhelp').textContent = a.ph === 'setup' ? '' : has ? `${a.turn} is guessing. Tap the word if they get it right.` : p ? 'Waiting for a team to buzz.' : a.ph === 'end' ? a.ref : 'Verse is showing.';
    $('jacts').hidden = !p; $('jwrong').disabled = $('jwhole').disabled = !has;
    $('jnext').hidden = !a.next; $('jnext').textContent = a.next;
    $('jcopy').textContent = a.sc + (a.copy ? '\n' + a.copy : '');
  }
  draw();
}

if (location.pathname === '/host') host(); else if (jm && jm[1] === 'j') phone(jm[2].toUpperCase()); else if (jm) judge(jm[2].toUpperCase()); else home();
