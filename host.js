'use strict';
// Rede (PeerJS, ponto a ponto) e a lógica do dono da sala.
const PREFIX = 'lisan-al-ghaib-v1-', DRAGON_MIN = 12, MAXP = 6;
const NET = { host: false, peer: null, conn: null, code: '', me: 0, tries: 0, quit: false };
let ROOM = null; // {ps:[{id,name,cls,col,hat,phrase,bot,wins,token,conn}], theme}
let S = null;    // partida em andamento (só no dono)
let htimer = 0, btimer = 0, nextId = 1, itemId = 1;
const BOTN = ['Sir Errado', 'Dona Mira', 'Zé Trovão', 'Barão Torto', 'Frei Bomba', 'Lady Cratera'];
const BOTP = ['Bip bop, humanos.', 'Fui programado para isso.', 'Nem precisei mirar.'];
const send = (c, m) => { try { if (c && c.open) c.send(m); } catch (e) { console.warn(e); } };
const token = () => { let t = sessionStorage.getItem('lag-t'); if (!t) { t = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('lag-t', t); } return t; };

function cast(m) { for (const p of ROOM.ps) if (p.conn) send(p.conn, m); onMsg(structuredClone(m)); }
function toHost(m) { if (NET.host) hostRecv(NET.me, m); else send(NET.conn, m); }

function cleanProfile(m) {
  const s = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);
  return { name: s(m.name, 14) || 'Sem Nome', cls: Object.hasOwn(CLS, m.cls) ? m.cls : 'cavaleiro', col: clamp(m.col | 0, 0, COLS.length - 1), hat: clamp(m.hat | 0, 0, HATS.length - 1), phrase: s(m.phrase, 48) };
}
const freeCol = (want, id) => { const used = ROOM.ps.filter(p => p.id !== id).map(p => p.col); return used.includes(want) ? COLS.findIndex((c, i) => !used.includes(i)) : want; };
function openRoom(profile) {
  NET.host = true; NET.me = 0; nextId = 1;
  ROOM = { ps: [], theme: 'sorteio' }; ROOM.ps.push({ id: 0, ...cleanProfile(profile), wins: 0 });
}
function lobbyCast() { cast({ t: 'lobby', code: NET.code, theme: ROOM.theme, playing: !!S, ps: ROOM.ps.map(p => ({ id: p.id, name: p.name, cls: p.cls, col: p.col, hat: p.hat, phrase: p.phrase, bot: p.bot, off: p.off, wins: p.wins })) }); }
function addBot() {
  if (ROOM.ps.length >= MAXP) return; const used = ROOM.ps.map(p => p.name);
  const id = nextId++; ROOM.ps.push({ id, name: BOTN.find(n => !used.includes(n)) || 'Bot', cls: pick(Object.keys(CLS)), col: freeCol(0, id), hat: ri(0, HATS.length - 1), phrase: pick(BOTP), bot: 1, wins: 0 }); lobbyCast();
}

function hostNet(done, fail) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; NET.code = Array.from({ length: 5 }, () => A[ri(0, A.length - 1)]).join('');
  let ok = 0; const up = () => { if (!ok && !NET.quit) { ok = 1; done(); } };
  const relayOn = () => { if (!NET.relayEnd && !NET.quit) NET.relayEnd = Relay.host(NET.code, hostConn, up); };
  const giveUp = setTimeout(() => { if (!ok && !NET.quit) { ok = 1; fail(); } }, 15000); const done0 = done; done = () => { clearTimeout(giveUp); done0(); };
  if (window.Peer) {
    const peer = NET.peer = new Peer(PREFIX + NET.code);
    peer.on('open', () => { relayOn(); up(); });
    peer.on('error', e => { console.warn('peer', e.type); if (ok || NET.quit) return; if (e.type === 'unavailable-id') { clearTimeout(giveUp); peer.destroy(); hostNet(done0, fail); } else relayOn(); });
    peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500));
    peer.on('connection', hostConn);
  } else relayOn();
  clearInterval(NET.beat);
  NET.beat = setInterval(() => { if (ROOM) for (const p of ROOM.ps.slice()) if (p.conn) { send(p.conn, { t: 'ping' }); if (Date.now() - p.conn.seen > 15000) { const c = p.conn; c.close(); if (c.gone) c.gone(); } } }, 3000);
}
function hostConn(conn) {
  conn.seen = Date.now(); let pid = null;
  conn.on('data', m => {
    conn.seen = Date.now(); if (!ROOM || !m || typeof m !== 'object') return;
    if (m.t === 'hello') { pid = hostHello(conn, m); return; }
    if (pid !== null && ROOM.ps.some(p => p.id === pid && p.conn === conn)) hostRecv(pid, m);
  });
  const gone = () => { if (pid !== null && ROOM) { const p = ROOM.ps.find(q => q.id === pid && q.conn === conn); if (p) dropped(p); } pid = null; };
  conn.on('close', gone); conn.on('error', gone); conn.gone = gone;
}
function hostHello(conn, m) {
  let p = ROOM.ps.find(q => q.token && q.token === m.token);
  if (p) { if (p.conn && p.conn !== conn) { const c = p.conn; p.conn = null; c.close(); } p.conn = conn; p.off = 0; }
  else {
    if (S || ROOM.ps.length >= MAXP) { send(conn, { t: 'no', why: S ? 'A batalha já começou. Tente de novo quando ela acabar.' : 'A sala está cheia.' }); return null; }
    p = { id: nextId++, ...cleanProfile(m), token: String(m.token), conn, wins: 0 }; p.col = freeCol(p.col, p.id); ROOM.ps.push(p);
  }
  send(conn, { t: 'welcome', id: p.id }); 
  if (S) {
    const g = S.ps.find(q => q.id === p.id); if (g) g.bot = 0;
    send(conn, { t: 'start', map: S.map, cr: S.cr, ps: pub(), items: S.items });
    if (S.phase === 'aim') send(conn, turnMsg(true));
    cast({ t: 'say', msg: p.name + ' voltou' });
  }
  lobbyCast(); return p.id;
}
function dropped(p) {
  p.conn = null; p.off = 1;
  if (!S) { ROOM.ps.splice(ROOM.ps.indexOf(p), 1); lobbyCast(); return; }
  const g = S.ps.find(q => q.id === p.id); if (g) g.bot = 1;
  cast({ t: 'say', msg: p.name + ' caiu. Um bot assumiu.' }); lobbyCast();
  if (g && S.phase === 'aim' && cur() === g) botSoon();
}

const cur = () => S.ps[S.idx];
const pub = () => S.ps.map(p => ({ id: p.id, name: p.name, cls: p.cls, col: p.col, hat: p.hat, x: p.x, y: p.y, ang: p.ang, hp: p.hp, mhp: p.mhp, sh: p.sh, poi: p.poi, cd: p.cd, sp: p.sp, dead: p.dead, boo: p.boo }));

function hostStart() {
  const theme = ROOM.theme === 'sorteio' ? pick(Object.keys(THEMES)) : ROOM.theme, map = makeMap(theme);
  S = { map, ter: new Terrain(map), cr: [], items: [], wind: 0, round: 0, idx: -1, phase: 'intro', t0: Date.now() };
  const n = ROOM.ps.length, slots = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - .5);
  S.ps = ROOM.ps.map((r, i) => {
    const x = Math.round((slots[i] + .5) / n * (W - 160) + 80 + rnd(-40, 40)), i4 = x >> 2, y = S.ter.topAt(x, Math.min(map.hs[i4 - 2], map.hs[i4], map.hs[i4 + 2]) - 6), c = CLS[r.cls];
    return { id: r.id, name: r.name, cls: r.cls, col: r.col, hat: r.hat, bot: r.bot || r.off ? 1 : 0, x, y, ang: x < W / 2 ? .8 : Math.PI - .8, hp: c.hp, mhp: c.hp, sh: 0, poi: 0, cd: [0, 0, 0], sp: null, dead: 0, boo: 0 };
  }).sort(() => Math.random() - .5);
  dropItems(2);
  cast({ t: 'start', map, cr: [], ps: pub(), items: S.items });
  after(2200, nextTurn);
}
function after(ms, fn) { clearTimeout(htimer); clearTimeout(btimer); htimer = setTimeout(fn, ms); }
function dropItems(n) {
  for (let i = 0; i < n && S.items.length < 9; i++) {
    const x = ri(60, W - 60); if (S.ps.some(p => !p.dead && Math.abs(p.x - x) < 70)) continue;
    const r = Math.random(), k = r < .36 ? 'heal' : r < .68 ? 'arm' : 'trap', y = S.ter.topAt(x, 0); if (y < WATER) S.items.push({ id: itemId++, k, x, y });
  }
}
// Pega itens no chão. Retorna os eventos para mostrar.
function collect(p) {
  const evs = [];
  for (const it of S.items.slice()) if (!p.dead && Math.abs(it.x - p.x) < 24 && Math.abs(it.y - p.y) < 34) {
    S.items.splice(S.items.indexOf(it), 1);
    if (it.k === 'heal') { const v = Math.min(45, p.mhp - p.hp); p.hp += v; evs.push({ k: 'heal', id: p.id, v, hp: p.hp }); }
    else if (it.k === 'arm') { p.sp = pick(Object.keys(SPECIALS)); evs.push({ k: 'arm', id: p.id, sp: p.sp }); }
    else { const a = Math.min(p.sh, 25); p.sh -= a; p.hp = Math.max(0, p.hp - 25 + a); evs.push({ k: 'trap', id: p.id, x: it.x, y: it.y, v: 25 - a, hp: p.hp, sh: p.sh }); if (!p.hp) { p.dead = 1; evs.push({ k: 'die', id: p.id }); } }
  }
  return evs;
}
function turnMsg(again) { return { t: 'turn', id: cur().id, again, wind: S.wind, round: S.round, secs: Math.max(1, (S.end - Date.now()) / 1000), ps: pub(), items: S.items, dragon: (Date.now() - S.t0) / 60000 > DRAGON_MIN }; }
function checkOver() {
  const al = S.ps.filter(p => !p.dead); if (al.length > 1) return false;
  clearTimeout(htimer); clearTimeout(btimer); const w = al[0], r = w && ROOM.ps.find(p => p.id === w.id); if (r) r.wins++;
  S = null; ROOM.ps = ROOM.ps.filter(p => !p.off);
  cast({ t: 'over', win: r ? { id: r.id, name: r.name, cls: r.cls, col: r.col, hat: r.hat, phrase: r.phrase } : null, score: ROOM.ps.map(p => ({ name: p.name, wins: p.wins, col: p.col })).sort((a, b) => b.wins - a.wins) });
  return true;
}
function nextTurn() {
  if (!S || checkOver()) return;
  // Se o tempo acabou no meio de um pulo, termina a queda.
  for (const q of S.ps) if (!q.dead && isAir(S.ter, q)) { q.y = S.ter.topAt(q.x, Math.max(0, Math.floor(q.y))); if (q.y > WATER) { q.dead = 1; q.hp = 0; cast({ t: 'ev', evs: [{ k: 'splash', x: q.x }, { k: 'die', id: q.id, how: 'queda' }] }); return after(1500, nextTurn); } }
  let i = S.idx, wrap = S.round === 0;
  do { i++; if (i >= S.ps.length) { i = 0; wrap = true; } } while (S.ps[i].dead);
  if (wrap && !S.wrapped) {
    S.round++; S.wrapped = 1; dropItems(S.round > 1 ? 2 : 0); for (const p of S.ps) if (p.dead) p.boo = 1;
    if (S.round > 1 && (Date.now() - S.t0) / 60000 > DRAGON_MIN) { S.phase = 'anim'; S.idx = S.ps.length - 1; return play(simulate(S, null, null, 0, 0, true), {}, nextTurn); }
  }
  S.wrapped = 0; S.idx = i; const p = cur(); p.cd = p.cd.map(c => Math.max(0, c - 1)); S.wind = r1(rnd(-5, 5));
  if (p.poi) {
    p.poi--; p.hp = Math.max(0, p.hp - 12); const evs = [{ k: 'dmg', id: p.id, v: 12, a: 0, hp: p.hp, sh: p.sh, poi: 1 }]; if (!p.hp) { p.dead = 1; evs.push({ k: 'die', id: p.id }); }
    cast({ t: 'ev', evs }); if (p.dead) return after(1500, nextTurn);
  }
  beginAim(TURN, false);
}
function beginAim(secs, again) {
  S.phase = 'aim'; S.end = Date.now() + secs * 1000; cast(turnMsg(again)); after(secs * 1000 + 1200, nextTurn);
  if (cur().bot) botSoon();
  for (const g of S.ps) if (g.dead && g.bot && g.boo && Math.random() < .3) setTimeout(() => { if (S && S.phase === 'aim') { const v = pick(S.ps.filter(q => !q.dead)); haunt(g, pick(['wind', 'rock', 'rock', 'trap']), v.x + rnd(-60, 60)); } }, rnd(400, 1100));
}
function play(rec, extra, then) { cast({ t: 'shot', ...extra, ...rec, ps: pub(), items: S.items }); after(rec.dur * 1000 + 1300, then); }
function fire(p, k, ang, pow) {
  const sk = k === 3 ? SPECIALS[p.sp] : CLS[p.cls].sk[k]; if (!sk || (k < 3 && p.cd[k] > 0)) return false;
  S.phase = 'anim'; if (k === 3) p.sp = null; else p.cd[k] = sk.cd;
  p.ang = ang; const left = (S.end - Date.now()) / 1000, rec = simulate(S, p, sk, ang, pow);
  for (const q of S.ps) for (const e of collect(q)) { e.t = rec.dur; rec.ev.push(e); }
  play(rec, { by: p.id, sk: k, nome: sk.nome }, () => { if (!S || checkOver()) return; if (sk.free && !p.dead) beginAim(clamp(left, 20, TURN), true); else nextTurn(); });
  return true;
}
function haunt(g, what, x) {
  if (!g.dead || !g.boo || S.phase !== 'aim') return; const c = cur(); g.boo = 0; const m = { t: 'haunt', id: g.id, what, bot: g.bot };
  if (what === 'wind') { S.wind = r1((S.wind > 0 ? -1 : 1) * rnd(3.5, 6)); m.wind = S.wind; }
  else if (what === 'rock') { /* cai logo abaixo */ }
  else { x = clamp(Math.round(x) || 0, 30, W - 30); if (Math.abs(x - c.x) < 45) x += x < c.x ? -45 : 45; const y = S.ter.topAt(x, 0); if (y < WATER) S.items.push({ id: itemId++, k: 'trap', x, y }); m.items = S.items; }
  cast(m);
  if (what === 'rock') { // interrompe a vez por um instante e devolve o tempo que faltava
    const left = Math.max(8, (S.end - Date.now()) / 1000); S.phase = 'anim';
    const rec = simulate(S, null, null, 0, 0, false, clamp(Math.round(x) || 0, 10, W - 10));
    for (const q of S.ps) for (const e of collect(q)) { e.t = rec.dur; rec.ev.push(e); }
    cast({ t: 'shot', rock: 1, ...rec, ps: pub(), items: S.items }); after(rec.dur * 1000 + 450, () => { if (!S || checkOver()) return; if (c.dead) nextTurn(); else beginAim(left, 2); });
  }
}
const num = (v, a, b) => { v = Number(v); return Number.isFinite(v) ? clamp(v, a, b) : a; };
function hostRecv(id, m) {
  if (m.t === 'ping' || !ROOM) return;
  const r = ROOM.ps.find(p => p.id === id); if (!r) return;
  if (m.t === 'set' && !S) { const c = cleanProfile(m); c.col = freeCol(c.col, id); Object.assign(r, c); lobbyCast(); return; }
  if (m.t === 'emo') { cast({ t: 'emo', id, i: num(m.i, 0, 7) | 0 }); return; }
  if (!S) return; const p = S.ps.find(q => q.id === id); if (!p) return;
  if (m.t === 'gm') { if (p.dead) cast({ t: 'gm', id, x: num(m.x, 0, W), y: num(m.y, -250, H) }); return; }
  if (m.t === 'haunt') { haunt(p, ['wind', 'rock', 'trap'].includes(m.what) ? m.what : 'wind', num(m.x, 0, W)); return; }
  if (S.phase !== 'aim' || cur() !== p || p.dead) return;
  if (m.t === 'mv' || m.t === 'fire') { p.x = num(m.x, -400, W + 400); p.y = num(m.y, 0, H + 60); p.ang = num(m.ang, -4, 7); }
  if (m.t === 'mv') {
    if (p.y > WATER + 8) { p.dead = 1; p.hp = 0; S.phase = 'anim'; cast({ t: 'ev', evs: [{ k: 'splash', x: p.x }, { k: 'die', id: p.id, how: 'queda' }] }); after(1500, nextTurn); return; }
    cast({ t: 'mv', id, x: p.x, y: p.y, ang: p.ang }); const evs = collect(p);
    if (evs.length) { cast({ t: 'ev', evs, items: S.items, trap: evs.some(e => e.k === 'trap') }); if (p.dead) { S.phase = 'anim'; after(1500, nextTurn); } }
  } else if (m.t === 'fire') fire(p, num(m.k, 0, 3) | 0, p.ang, num(m.pow, 3, 100));
  else if (m.t === 'skip') nextTurn();
}
function botSoon() { clearTimeout(btimer); btimer = setTimeout(botPlay, 1300); }
function botPlay() {
  if (!S || S.phase !== 'aim') return; const p = cur(); if (!p.bot || p.dead) return;
  const foes = S.ps.filter(q => !q.dead && q !== p), opts = [0]; if (!p.cd[2]) opts.push(2, 2); if (p.sp) opts.push(3, 3);
  const k = pick(opts), sk = k === 3 ? SPECIALS[p.sp] : CLS[p.cls].sk[k]; let best = null;
  for (let i = 0; i < 420; i++) {
    const a = rnd(.15, Math.PI - .15), pw = rnd(30, 100), h = probe(S, p, a, pw, sk.wf ?? 1); if (!h) continue;
    if (Math.hypot(h.x - p.x, h.y - p.y + 25) < (sk.r || 150) + 45) continue;
    for (const q of foes) { const d = Math.hypot(h.x - q.x, h.y - q.y + 27) + q.hp * .08; if (!best || d < best.d) best = { d, a, pw }; }
  }
  best = best || { a: p.x < W / 2 ? .9 : Math.PI - .9, pw: 70 };
  const a = best.a + rnd(-.045, .045), pw = clamp(best.pw + rnd(-3, 3), 5, 100);
  p.ang = a; cast({ t: 'mv', id: p.id, x: p.x, y: p.y, ang: a });
  btimer = setTimeout(() => { if (S && S.phase === 'aim' && cur() === p && p.bot) fire(p, k, a, pw); }, 1100);
}

// Tenta a ligação direta e, se ela não abrir em 3,5 s, também o retransmissor. Vale a que responder primeiro.
function join(code, profile, fail) {
  NET.host = false; NET.code = code; NET.quit = false; let done = 0, noRoom = 0, stopRelay = null; const t0 = Date.now(), noP2P = /[?&]relay/.test(location.search);
  const peer = NET.peer = window.Peer && !noP2P ? new Peer() : null;
  const relay = () => { if (!done && !stopRelay && !NET.quit) stopRelay = Relay.join(code, win); };
  const clean = () => { clearInterval(iv); if (stopRelay) stopRelay(); };
  const rt = setTimeout(relay, peer ? 3500 : 0);
  const iv = setInterval(() => { if (NET.quit) { done = 1; clearTimeout(rt); clean(); return; } if (Date.now() - t0 > (noRoom ? 11000 : 22000)) { done = 1; clean(); if (peer) peer.destroy(); if (!retry()) { NET.quit = true; fail(noRoom ? 'Não existe sala aberta com esse código.' : 'Não consegui conectar. Confira o código e se a sala está aberta.'); } } }, 300);
  const retry = () => { if (!V.on || NET.tries++ >= 5) return false; toast('Conexão caiu. Tentando voltar...'); setTimeout(() => { if (!NET.quit) join(code, profile, fail); }, 1500); return true; };
  function win(c) {
    if (done) { c.close(); return; } done = 1; c.used = true; clearTimeout(rt); clean(); if (c.relay && peer) peer.destroy();
    NET.conn = c; let last = Date.now(), shut = 0;
    c.on('data', m => { last = Date.now(); if (m && m.t === 'welcome') NET.tries = 0; if (m && m.t === 'ping') send(c, m); else if (m && m.t === 'no') { NET.quit = true; c.close(); if (peer) peer.destroy(); fail(m.why); } else if (m) onMsg(m); });
    const down = () => { if (shut) return; shut = 1; clearInterval(w); if (NET.quit || NET.conn !== c) return; if (peer) peer.destroy(); if (!retry()) { NET.quit = true; fail('A conexão com a sala caiu. Entre de novo com o mesmo código.'); } };
    c.on('close', down); c.on('error', down); const w = setInterval(() => { if (Date.now() - last > 15000) { c.close(); down(); } }, 3000);
    send(c, { t: 'hello', token: token(), ...profile });
  }
  if (peer) {
    peer.on('error', e => { console.warn('peer', e.type); if (e.type === 'peer-unavailable') noRoom = 1; if (!done) relay(); });
    peer.on('open', () => { const c = peer.connect(PREFIX + code, { reliable: true }); c.on('open', () => win(c)); });
  }
}
function leave() { NET.quit = true; clearTimeout(htimer); clearTimeout(btimer); clearInterval(NET.beat); if (ROOM) for (const p of ROOM.ps) if (p.conn) { const c = p.conn; p.conn = null; c.close(); } if (NET.conn && NET.conn.relay) NET.conn.close(); const re = NET.relayEnd; NET.relayEnd = null; if (re) setTimeout(re, 800); if (NET.peer) NET.peer.destroy(); NET.peer = NET.conn = null; NET.host = false; ROOM = S = null; }
