'use strict';
// Desenho, câmera, efeitos, música e as mensagens que chegam do dono da sala.
const $ = id => document.getElementById(id), cv = $('cv'), ctx = cv.getContext('2d');
const INK = '#1d1a16', CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = { on: false, ps: [], items: [], ter: null, tc: null, theme: 'castelo', phase: 'idle', turn: -1, wind: 0, round: 1, end: 0, shot: null, walk: 0, sel: 0, ang: .8, pow: 0, charge: 0, last: 0, cam: { x: W / 2, y: 560, z: 1 }, zoom: 1, pan: 0, look: null, parts: [], txt: [], says: {}, shake: 0, time: 0, haunt: null };
const me = () => V.ps.find(p => p.id === NET.me), byId = id => V.ps.find(p => p.id === id);
const myTurn = () => V.on && V.phase === 'aim' && V.turn === NET.me && me() && !me().dead;

/* ---------- imagens ---------- */
const IMG = {}, TINT = {};
const NAMES = ['cavaleiro', 'mago', 'ladino', 'cavaleiro_atk', 'mago_atk', 'ladino_atk', 'fantasma', 'dragao', 'chapeu_elmo', 'chapeu_coroa', 'chapeu_viking', 'chapeu_bobo', 'chapeu_bruxo', 'chapeu_balde', 'axe', 'hammer', 'fire', 'dagger', 'poison', 'boulder', 'cow', 'egg', 'tele', 'mark', 'shield', 'leap', 'hook', 'heal', 'arm', 'trap', ...Object.keys(THEMES).map(t => 'bg_' + t)];
const loaded = Promise.all(NAMES.map(n => new Promise(ok => { const i = new Image(); i.onload = () => { IMG[n] = i; ok(); }; i.onerror = () => { console.warn('sem imagem', n); ok(); }; i.src = 'img/' + n + '.webp'; })));
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
// Troca o vermelho puro da roupa pela cor do jogador.
function tinted(name, col) {
  const im = IMG[name]; if (!im) return null; if (!col) return im;
  const key = name + col; if (TINT[key]) return TINT[key];
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data, t = hex(COLS[col]);
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i], gg = a[i + 1], b = a[i + 2], mx = r, mn = Math.min(gg, b);
    if (a[i + 3] < 8 || r < 50 || gg > r * .5 || b > r * .55 || Math.abs(gg - b) > r * .24 || (mx - mn) / mx < .5) continue;
    const l = r / 216, w = Math.max(0, l - 1) * 2; for (let k = 0; k < 3; k++) a[i + k] = Math.min(255, t[k] * Math.min(l, 1) + (255 - t[k]) * w + mn * .25);
  }
  g.putImageData(d, 0, 0); return TINT[key] = c;
}
// Onde fica a cabeça em cada sprite: centro x, base do chapéu y, largura (frações da imagem).
const BODY = {
  cavaleiro: { h: 89, foot: .542, head: [.501, .245, .971] }, cavaleiro_atk: { h: 96, foot: .45, head: [.47, .244, .812] },
  mago: { h: 72, foot: .33, head: [.33, .1, .6] }, mago_atk: { h: 71, foot: .32, head: [.355, .1, .455] },
  ladino: { h: 72, foot: .556, head: [.555, .11, .6] }, ladino_atk: { h: 72.5, foot: .45, head: [.56, .11, .45] },
};
const HATIMG = { Coroa: ['chapeu_coroa', .72, .3], Viking: ['chapeu_viking', 1.25, .42], Bobo: ['chapeu_bobo', 1.25, .3], Bruxo: ['chapeu_bruxo', 1.35, .2], Balde: ['chapeu_balde', 1, .45], Elmo: ['chapeu_elmo', 1.3, .62] };
function drawHero(g, o) {
  const name = o.atk && IMG[o.cls + '_atk'] ? o.cls + '_atk' : o.cls, im = tinted(name, o.col), b = BODY[name]; if (!im) { g.fillStyle = COLS[o.col]; g.fillRect(-14, -50, 28, 50); return; }
  const h = b.h, w = h * im.width / im.height, ox = -(b.foot ?? .5) * w; g.drawImage(im, ox, -h, w, h);
  const hat = HATIMG[HATS[o.hat]]; if (!hat || !IMG[hat[0]]) return;
  const hi = tinted(hat[0], o.col), hw = b.head[2] * w * hat[1], hh = hw * hi.height / hi.width;
  g.save(); g.translate(ox + b.head[0] * w, -h + b.head[1] * h); g.rotate(b.head[3] || 0); g.drawImage(hi, -hw / 2, -hh * (1 - hat[2]), hw, hh); g.restore();
}
function sprite(g, n, x, y, s, rot = 0, flip) {
  const im = IMG[n]; g.save(); g.translate(x, y); if (flip) g.scale(-1, 1); g.rotate(rot);
  if (im) { const k = s / Math.max(im.width, im.height); g.drawImage(im, -im.width * k / 2, -im.height * k / 2, im.width * k, im.height * k); }
  else { g.fillStyle = '#e9ae35'; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, s / 3, 0, 7); g.fill(); g.stroke(); } g.restore();
}
const PIMG = { ember: 'fire', meteor: 'fire', dfire: 'fire', rock: 'boulder' }, PSIZE = { axe: 36, hammer: 58, fire: 36, meteor: 42, dfire: 44, ember: 24, dagger: 34, poison: 32, boulder: 62, cow: 60, egg: 38, tele: 30, mark: 30, rock: 44, hook: 34 };

/* ---------- terreno visível ---------- */
function paintTerrain(ter, th) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), id = g.createImageData(W, H), px = new Uint32Array(id.data.buffer), N = 256;
  const pts = Array.from({ length: 46 }, () => [rnd(0, N), rnd(0, N), rnd(0, 1)]), tex = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 1e9, b = 1e9, v = 0; for (const p of pts) { let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); if (dx > N / 2) dx = N - dx; if (dy > N / 2) dy = N - dy; const d = dx * dx + dy * dy * 1.7; if (d < a) { b = a; a = d; v = p[2]; } else if (d < b) b = d; }
    const e = Math.sqrt(b) - Math.sqrt(a); tex[y * N + x] = e < 2.5 ? -.35 : e < 5 ? v + .35 : v;
  }
  const rgb = (r, gg, b) => 0xff000000 | (Math.max(0, Math.min(255, b)) << 16) | (Math.max(0, Math.min(255, gg)) << 8) | Math.max(0, Math.min(255, r));
  const dark = rgb(29, 26, 22);
  for (let x = 0; x < W; x++) {
    let dep = -1; const gr = 13 + Math.sin(x * .23) * 3 + Math.sin(x * .071) * 4;
    for (let y = 0; y < H; y++) {
      if (!ter.mask[y * W + x]) { dep = -1; continue; } dep++;
      let v; if (dep < 3) v = dark; else if (dep < 7) v = rgb(...th.hi); else if (dep < gr) v = rgb(...th.grass); else if (dep < gr + 3) v = rgb(th.a[0] * .55, th.a[1] * .55, th.a[2] * .55);
      else { const t = tex[(y & 255) * N + (x & 255)], s = 1 - Math.min(.4, dep / 1100); v = rgb((th.a[0] + (th.b[0] - th.a[0]) * t) * s, (th.a[1] + (th.b[1] - th.a[1]) * t) * s, (th.a[2] + (th.b[2] - th.a[2]) * t) * s); }
      px[y * W + x] = v;
    }
  }
  g.putImageData(id, 0, 0); return c;
}
function carveView(x, y, r) {
  V.ter.carve(x, y, r); const g = V.tc.getContext('2d');
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(29,22,18,.75)'; g.beginPath(); g.arc(x, y, r + 5, 0, 7); g.fill();
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x, y, r + .5, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
}

/* ---------- efeitos ---------- */
function puff(n, x, y, o) { if (V.parts.length > 700) return; for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), s = rnd(o.s0 || 0, o.s); V.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (o.up || 0), g: o.g || 0, r: rnd(o.r * .5, o.r), c: pick(o.c), t: 0, l: rnd(o.l * .5, o.l), grow: o.grow || 0 }); } }
function float(x, y, s, c) { V.txt.push({ x: x + rnd(-10, 10), y, s, c, t: 0 }); }
const FX = { hammer: ['#fff6c8', '#ffd84a', '#ffffff'], poison: ['#b06be0', '#7fd06b', '#5c3a86'], dagger: ['#e8eef2', '#a9b8c2', '#fff'], cow: ['#fff', '#e2719c', '#1d1a16'] };
function apply(e) {
  const p = e.id !== undefined ? byId(e.id) : null;
  switch (e.k) {
    case 'boom': {
      carveView(e.x, e.y, e.r); const c = FX[e.f] || ['#fff0a0', '#ffb52e', '#f0641e', '#c4281c'], th = THEMES[V.theme], d = `rgb(${th.b})`;
      puff(e.r / 2.2, e.x, e.y, { s: e.r * 3.4, r: e.r / 5, c, l: .5 }); puff(e.r / 3, e.x, e.y, { s: e.r * 1.5, r: e.r / 3, c: ['#4a423bcc', '#6b6058aa'], l: 1.3, grow: 14, up: 30 }); puff(e.r / 3, e.x, e.y, { s: e.r * 5, r: 5, c: [d, `rgb(${th.a})`], l: 1.3, g: 700, up: 130 });
      V.parts.push({ ring: 1, x: e.x, y: e.y, r: e.r, c: c[0], t: 0, l: .28 }); V.shake = Math.max(V.shake, e.r / 7); sfx('boom', e.r); break;
    }
    case 'push': puff(26, e.x, e.y, { s: 260, r: 13, c: ['#cfc6b4', '#8f8777', '#fff'], l: .7, up: 40 }); V.parts.push({ ring: 1, x: e.x, y: e.y, r: e.r, c: '#fff', t: 0, l: .25 }); V.shake = Math.max(V.shake, 7); sfx('boom', 40); break;
    case 'dmg': if (p) { p.hp = e.hp; p.sh = e.sh; p.hurt = .35; float(p.x, p.y - 90, e.v ? '-' + e.v : 'Bloqueou', e.poi ? '#c58bf0' : e.v ? '#ff6a4d' : '#8fd0ff'); sfx('hit'); } break;
    case 'heal': if (p) { p.hp = e.hp; float(p.x, p.y - 90, '+' + e.v, '#8fe07a'); puff(16, p.x, p.y - 30, { s: 70, r: 6, c: ['#8fe07a', '#fff'], l: .9, up: 60 }); sfx('good'); } break;
    case 'arm': if (p) { p.sp = e.sp; float(p.x, p.y - 95, SPECIALS[e.sp].nome + '!', '#ffd84a'); sfx('good'); } break;
    case 'trap': if (p) { p.hp = e.hp; p.sh = e.sh; p.hurt = .4; float(p.x, p.y - 95, 'Armadilha! -' + e.v, '#ff6a4d'); sfx('hit'); } break;
    case 'die': if (p) { p.dead = 1; p.hp = 0; p.sh = 0; p.gx = p.x; p.gy = Math.min(p.y, H - 80) - 90; puff(26, p.x, Math.min(p.y, H - 40) - 30, { s: 130, r: 12, c: ['#fff', '#cfe6ea'], l: 1.2, up: 40 }); banner(p.name + (e.how === 'queda' ? ' caiu no abismo' : ' virou fantasma')); sfx('die'); } break;
    case 'splash': puff(26, e.x, H - 34, { s: 150, r: 9, c: [THEMES[V.theme].liq2, THEMES[V.theme].liq], l: 1, g: 500, up: 230 }); break;
    case 'tele': puff(24, e.x, e.y - 30, { s: 120, r: 8, c: ['#7cf0ff', '#fff'], l: .7 }); puff(24, e.tx, e.ty - 30, { s: 120, r: 8, c: ['#7cf0ff', '#fff'], l: .7 }); sfx('good'); break;
    case 'mark': V.parts.push({ mark: 1, x: e.x, y: e.y, r: 60, t: 0, l: 2.4 }); banner('Chuva de Meteoros!'); break;
    case 'pop': puff(18, e.x, e.y, { s: 160, r: 9, c: ['#ffb52e', '#c4281c'], l: .5 }); sfx('fire'); break;
    case 'shield': if (p) { p.sh = e.sh; float(p.x, p.y - 90, 'Muralha!', '#8fd0ff'); sfx('good'); } break;
    case 'itemx': V.items = V.items.filter(i => i.id !== e.id); break;
  }
}

/* ---------- mensagens ---------- */
function syncPs(list) { for (const n of list) { let p = byId(n.id); if (!p) V.ps.push(p = { ...n, vy: 0 }); else Object.assign(p, n); if (p.dead && p.gx === undefined) { p.gx = p.x; p.gy = Math.min(p.y, H - 80) - 90; } } }
function syncItems(l) { const old = new Map(V.items.map(i => [i.id, i])); V.items = l.map(i => ({ ...i, vy: old.has(i.id) ? old.get(i.id).vy : i.y - 500 })); }
function finishShot() {
  const s = V.shot; if (!s) return; while (s.ei < s.m.ev.length) apply(s.m.ev[s.ei++]);
  syncPs(s.m.ps); syncItems(s.m.items); V.shot = null; hud();
}
function onMsg(m) {
  switch (m.t) {
    case 'welcome': NET.me = m.id; break;
    case 'lobby': uiLobby(m); break;
    case 'say': toast(m.msg); break;
    case 'start': startView(m); break;
    case 'turn': {
      finishShot(); V.phase = 'aim'; V.turn = m.id; V.wind = m.wind; V.round = m.round; V.end = performance.now() + m.secs * 1000; V.pan = 0; V.look = null; V.haunt = null;
      syncPs(m.ps); syncItems(m.items); const p = byId(m.id); V.charge = 0; V.pow = 0;
      if (m.id === NET.me) { p.vyy = p.vxx = p.ax = p.ay = 0; V.ang = p.ang; if (!m.again) V.walk = CLS[p.cls].walk; const c = CLS[p.cls].sk; if (V.sel === 3 ? !p.sp : (p.cd[V.sel] || c[V.sel].cast || m.again === true)) V.sel = 0; if (!m.again) { banner('Sua vez!'); sfx('turn'); } }
      else if (!m.again) banner('Vez de ' + p.name);
      hud(); break;
    }
    case 'mv': { const p = byId(m.id); if (p && !(m.id === NET.me && V.turn === NET.me && !p.auto)) { p.tx = m.x; p.ty = m.y; p.ang = m.ang; } break; }
    case 'ev': m.evs.forEach(apply); if (m.items) syncItems(m.items); if (m.trap) V.walk = 0; hud(); break;
    case 'shot': {
      finishShot(); for (const p of V.ps) if (p.tx !== undefined) { p.x = p.tx; p.y = p.ty; p.tx = undefined; }
      V.phase = 'anim'; V.charge = 0; V.shot = { m, t0: performance.now(), t: 0, ei: 0 }; V.pan = 0;
      if (m.dr) { banner('O dragão ataca todo mundo!'); sfx('dragon'); }
      else if (!m.rock) { const p = byId(m.by); p.atk = .5; if (m.ang !== undefined) p.ang = m.ang; if (m.sk) banner(m.nome); sfx('fire'); }
      hud(); break;
    }
    case 'haunt': {
      const g = byId(m.id); if (g) { g.boo = 0; g.scare = 1.6; const c = byId(V.turn); if (c && m.bot) { g.gtx = c.x - 90; g.gty = c.y - 130; } }
      if (m.what === 'wind') { V.wind = m.wind; banner(g.name + ' mudou o vento'); } else if (m.what === 'rock') banner(g.name + ' jogou uma pedra'); else { syncItems(m.items); banner(g.name + ' largou uma armadilha'); }
      sfx('ghost'); hud(); break;
    }
    case 'gm': { const p = byId(m.id); if (p && m.id !== NET.me) { p.gtx = m.x; p.gty = m.y; } break; }
    case 'emo': V.says[m.id] = { s: EMO[m.i], t: 2.6 }; break;
    case 'over': finishShot(); V.phase = 'over'; uiOver(m); break;
  }
}
function startView(m) {
  const th = m.map.theme; V.theme = th; V.ter = new Terrain(m.map); V.tc = paintTerrain(V.ter, THEMES[th]); for (const c of m.cr) carveView(...c);
  Object.assign(V, { on: true, gcam: 0, gl: '', ps: [], items: [], phase: 'wait', shot: null, parts: [], txt: [], says: {}, turn: -1, sel: 0, last: 0, zoom: 1, pan: 0 }); syncPs(m.ps); syncItems(m.items);
  V.cam.x = W / 2; V.cam.y = 560; uiPlay(); if (!m.cr.length) banner(THEMES[th].nome); hud();
}

/* ---------- atualização ---------- */
const keys = {}; let mvT = 0, mvLast = '';
function at(rec, t) { const f = Math.max(0, (t - rec.t0) * 30), n = rec.pts.length / 2 - 1, i = Math.min(n, Math.floor(f)), j = Math.min(n, i + 1), u = Math.min(1, f - i); return [rec.pts[i * 2] + (rec.pts[j * 2] - rec.pts[i * 2]) * u, rec.pts[i * 2 + 1] + (rec.pts[j * 2 + 1] - rec.pts[i * 2 + 1]) * u, rec.pts[j * 2] - rec.pts[i * 2], rec.pts[j * 2 + 1] - rec.pts[i * 2 + 1]]; }
function sendMv(force) { const p = me(), s = [Math.round(p.x), Math.round(p.y), V.ang.toFixed(2)].join(); if (s === mvLast && !force) return; mvLast = s; toHost({ t: 'mv', x: p.x, y: p.y, ang: V.ang }); }
function fireNow() {
  if (!V.charge || !myTurn()) return; const p = me(); if (p.vyy) { V.charge = 0; return; }
  if (V.ct < .18 && !(V.sel < 3 && CLS[p.cls].sk[V.sel].inst)) { V.charge = 0; V.pow = 0; toast('Segure o clique para carregar a força e solte para atirar'); return; }
  V.last = V.pow; V.charge = 0; V.phase = 'wait'; toHost({ t: 'fire', x: p.x, y: p.y, ang: V.ang, pow: V.pow, k: V.sel }); hud();
}
function castNow(k) { const p = me(); if (p.vyy) return; V.phase = 'wait'; toHost({ t: 'fire', x: p.x, y: p.y, ang: V.ang, pow: 50, k }); V.sel = 0; hud(); }
function update(dt) {
  V.time += dt; V.shake *= Math.pow(.02, dt);
  for (const p of V.ps) {
    if (p.hurt > 0) p.hurt -= dt; if (p.atk > 0) p.atk -= dt; if (p.scare > 0) p.scare -= dt; p.mov = 0;
    if (p.tx !== undefined) { const k = Math.min(1, dt * 14); if (Math.abs(p.tx - p.x) > .5) p.mov = 1; p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; }
  }
  for (const i of V.items) if (i.vy < i.y) i.vy = Math.min(i.y, i.vy + dt * 520);
  const s = V.shot;
  if (s) {
    s.t = (performance.now() - s.t0) / 1000; while (s.ei < s.m.ev.length && s.m.ev[s.ei].t <= s.t) { apply(s.m.ev[s.ei++]); s.dirty = 1; } if (s.dirty) { s.dirty = 0; hud(); }
    for (const k of s.m.tk) if (s.t >= k.t0) { const p = byId(k.id), a = at(k, s.t); if (p && !p.dead) { p.x = a[0]; p.y = a[1]; } }
    for (const r of s.m.pr) if (s.t >= r.t0 && s.t < r.t1 && Math.random() < dt * 60) { const a = at(r, s.t), f = /fire|meteor|ember/.test(r.k); puff(1, a[0], a[1], { s: 16, r: f ? 11 : 5, c: f ? ['#ffb52e', '#f0641e', '#5a4a42'] : r.k === 'tele' ? ['#7cf0ff'] : ['#fff8', '#fff5'], l: .6 }); }
    if (s.t > s.m.dur + .5) finishShot();
  }
  if (myTurn()) {
    const p = me(); p.tx = undefined; p.ang = V.ang; const dir = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
    if (p.vyy === undefined) p.vyy = 0; if (V.sx !== undefined && !dir && !p.vyy && !drag) aimAt(); p.ang = V.ang;
    if (p.vyy || isAir(V.ter, p)) { if (airStep(V.ter, p, dt, dir)) puff(8, p.x, p.y, { s: 50, r: 5, c: ['#fff8', `rgb(${THEMES[V.theme].b})`], l: .4 }); sendMv(); if (p.y > WATER + 12) { sendMv(1); V.phase = 'wait'; p.vyy = 0; } }
    else if (keys[' '] && V.walk > 0 && !V.charge) { V.walk = Math.max(0, V.walk - JUMPCOST); p.vyy = -JUMP; p.vxx = dir * JUMPX; p.ax = p.ay = 0; V.pan = 0; keys[' '] = 0; }
    else if (dir && V.walk > 0 && !V.charge) { V.wa = (V.wa || 0) + 105 * dt; while (V.wa >= 1 && V.walk > 0) { V.wa--; const r = walkStep(V.ter, p, dir); if (!r) { V.wa = 0; break; } V.walk--; p.mov = 1; if (r === 2) { p.vyy = 1; break; } } V.pan = 0; if (Math.cos(V.ang) * dir < 0) V.ang = Math.PI - V.ang; }
    mvT += dt; if (mvT > .08) { mvT = 0; sendMv(); }
    if (V.charge) { V.ct += dt; V.pow = Math.min(100, 20 + 80 * V.ct / 2.4); if (performance.now() > V.end) { V.charge = 0; V.pow = 0; toast('Acabou o tempo'); } }
  }
  const gh = V.on && me(); if (V.gcam > 0) V.gcam -= dt;
  if (gh && gh.dead && gh.gx !== undefined && V.phase !== 'over') {
    const dx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), dy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0), k = 1 - Math.pow(.004, dt);
    gh.gvx = (gh.gvx || 0) + (dx * 430 - (gh.gvx || 0)) * k; gh.gvy = (gh.gvy || 0) + (dy * 430 - (gh.gvy || 0)) * k; gh.gx = clamp(gh.gx + gh.gvx * dt, 0, W); gh.gy = clamp(gh.gy + gh.gvy * dt, -250, H - 70);
    if (dx) gh.gf = dx < 0; if (dx || dy) { V.gcam = 2; V.pan = 0; } V.gt = (V.gt || 0) + dt; const s = Math.round(gh.gx) + ',' + Math.round(gh.gy); if (V.gt > .12 && s !== V.gl) { V.gt = 0; V.gl = s; toHost({ t: 'gm', x: Math.round(gh.gx), y: Math.round(gh.gy) }); }
  }
  for (const p of V.ps) if (p.dead && p.gtx !== undefined) { const k = Math.min(1, dt * 9); if (Math.abs(p.gtx - p.gx) > 2) p.gf = p.gtx < p.gx; p.gx += (p.gtx - p.gx) * k; p.gy += (p.gty - p.gy) * k; }
  for (const a of V.parts) { a.t += dt; if (!a.ring && !a.mark) { a.vy += a.g * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.vx *= 1 - dt * 1.5; a.r += a.grow * dt; } } V.parts = V.parts.filter(a => a.t < a.l);
  for (const t of V.txt) { t.t += dt; t.y -= 34 * dt; } V.txt = V.txt.filter(t => t.t < 1.5);
  for (const k in V.says) if ((V.says[k].t -= dt) <= 0) delete V.says[k];
  // câmera
  const vw = cv.width / DPR, vh = cv.height / DPR, base = clamp(Math.min(vh / 640, vw / 900), .6, 1.7); let z = base * V.zoom, tx = V.cam.x, ty = V.cam.y;
  if (s) {
    const lv = s.m.pr.filter(r => s.t >= r.t0 && s.t < r.t1);
    if (s.m.dr) { const u = clamp(s.t / s.m.dr.dur, 0, 1); tx = (s.m.dr.dir > 0 ? u : 1 - u) * W; ty = 430; z = base * .8; }
    else if (lv.length) { tx = ty = 0; for (const r of lv) { const a = at(r, s.t); tx += a[0] / lv.length; ty += a[1] / lv.length; } V.look = [tx, ty]; }
    else { const mv = s.m.tk.find(k => s.t >= k.t0 && s.t < k.t1); if (mv) { const p = byId(mv.id); V.look = [p.x, p.y - 60]; } if (V.look) [tx, ty] = V.look; }
  } else if (!V.pan && V.on) { const p = byId(V.turn); if (p) { tx = p.x + (p.id === NET.me ? 0 : Math.cos(p.ang) * 200); ty = p.y - 130; } }
  if (V.on && V.gcam > 0 && me() && me().dead) { tx = me().gx; ty = me().gy; }
  if (!V.on) { tx = W / 2 + Math.sin(V.time * .1) * 300; ty = 520; }
  const k = V.pan ? 1 : 1 - Math.pow(s ? .002 : .01, dt), hw = vw / 2 / z, hh = vh / 2 / z; V.cam.z += (z - V.cam.z) * Math.min(1, dt * 6);
  V.cam.x += (tx - V.cam.x) * k; V.cam.y += (ty - V.cam.y) * k;
  V.cam.x = hw * 2 >= W + 200 ? W / 2 : clamp(V.cam.x, hw - 100, W + 100 - hw); V.cam.y = Math.min(V.cam.y, H + 20 - hh);
}

/* ---------- quadro ---------- */
let DPR = 1; const fit = () => { DPR = Math.min(devicePixelRatio || 1, 2); cv.width = innerWidth * DPR; cv.height = innerHeight * DPR; }; addEventListener('resize', fit); fit();
function outlined(g, s, x, y, size, fill, lw = 5) { g.font = `800 ${size}px 'Alegreya Sans',sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = INK; g.strokeText(s, x, y); g.fillStyle = fill; g.fillText(s, x, y); }
function draw() {
  const g = ctx, vw = cv.width / DPR, vh = cv.height / DPR, c = V.cam, th = THEMES[V.theme]; g.setTransform(DPR, 0, 0, DPR, 0, 0);
  const sky = g.createLinearGradient(0, 0, 0, vh); sky.addColorStop(0, th.sky[0]); sky.addColorStop(1, th.sky[1]); g.fillStyle = sky; g.fillRect(0, 0, vw, vh);
  const bg = IMG['bg_' + V.theme];
  if (bg) { const k = Math.max(vw * 1.22 / bg.width, vh * 1.22 / bg.height), bw = bg.width * k, bh = bg.height * k; g.drawImage(bg, -(bw - vw) * clamp(c.x / W, 0, 1), -(bh - vh) * clamp((c.y + 200) / (H + 200), 0, 1), bw, bh); }
  const sx = CALM ? 0 : rnd(-V.shake, V.shake), sy = CALM ? 0 : rnd(-V.shake, V.shake); g.translate(vw / 2 + sx, vh / 2 + sy); g.scale(c.z, c.z); g.translate(-c.x, -c.y);
  if (!V.on) { drawTitle(g); return; }
  for (const i of V.items) { const s = i.k === 'trap' ? 44 : 46; sprite(g, i.k, i.x, i.vy - (i.k === 'trap' ? 9 : 19), s); }
  g.drawImage(V.tc, 0, 0);
  // líquido
  const wv = (o, a) => { g.beginPath(); g.moveTo(-2000, H + 900); for (let x = -2000; x <= W + 2000; x += 24) g.lineTo(x, WATER + o + Math.sin(x / 60 + V.time * 1.6 + o) * 4); g.lineTo(W + 2000, H + 900); g.closePath(); g.globalAlpha = a; g.fill(); g.globalAlpha = 1; };
  g.fillStyle = th.liq2; wv(-3, .8); g.fillStyle = th.liq; wv(3, .92);
  for (const p of V.ps) if (!p.dead) drawPlayer(g, p); for (const p of V.ps) if (p.dead) drawGhost(g, p);
  const s = V.shot;
  if (s) {
    for (const r of s.m.pr) if (r.k === 'hook' && s.t >= r.t0 && s.t < r.t1 + .33) { const p = byId(s.m.by), a = at(r, s.t); g.lineCap = 'round'; for (const [w, c] of [[7, INK], [3.5, '#b98a54']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(p.x, p.y - CLS[p.cls].cy); g.lineTo(a[0], a[1]); g.stroke(); } g.lineCap = 'butt'; }
    for (const r of s.m.pr) if (s.t >= r.t0 && s.t < r.t1) { const a = at(r, s.t), sp = r.k === 'dagger', flame = PIMG[r.k] || r.k === 'fire'; sprite(g, PIMG[r.k] || r.k, a[0], a[1], PSIZE[r.k] || 34, sp ? Math.atan2(a[3], a[2]) : flame ? V.time * 5 : V.time * (r.k === 'cow' ? 4 : 11)); if (a[1] < c.y - vh / 2 / c.z) outlined(g, '▲', a[0], c.y - vh / 2 / c.z + 110, 22, '#fff3d2'); }
    if (s.m.dr && s.t < s.m.dr.dur) { const u = s.t / s.m.dr.dur, d = s.m.dr.dir, x = (d > 0 ? u : 1 - u) * (W + 800) - 400; sprite(g, 'dragao', x, 150 + Math.sin(V.time * 5) * 14, 340, Math.sin(V.time * 5) * .05, d < 0); }
  }
  for (const a of V.parts) {
    const u = a.t / a.l; if (a.ring) { g.globalAlpha = 1 - u; g.fillStyle = a.c; g.beginPath(); g.arc(a.x, a.y, a.r * (.5 + u * .6), 0, 7); g.fill(); }
    else if (a.mark) { g.globalAlpha = Math.min(1, (1 - u) * 2); sprite(g, 'mark', a.x, a.y, a.r * 1.6, a.t * 2); }
    else { g.globalAlpha = Math.min(1, (1 - u) * 1.6); g.fillStyle = a.c; g.beginPath(); g.arc(a.x, a.y, Math.max(.5, a.r * (a.grow ? 1 : 1 - u * .7)), 0, 7); g.fill(); } g.globalAlpha = 1;
  }
  if (myTurn()) drawAim(g, me());
  if (V.haunt && V.sx !== undefined) { const [x, y] = toWorld(V.sx, V.sy); g.globalAlpha = .85; sprite(g, V.haunt === 'rock' ? 'boulder' : 'trap', x, y, 44); g.globalAlpha = 1; }
  for (const t of V.txt) { g.globalAlpha = Math.min(1, (1.5 - t.t) * 2); outlined(g, t.s, t.x, t.y, 27, t.c, 7); g.globalAlpha = 1; }
  for (const id in V.says) { const p = byId(+id); if (!p) continue; const x = p.dead ? p.gx : p.x, y = (p.dead ? p.gy - 45 : p.y - 122), t = V.says[id].s; g.font = "800 18px 'Alegreya Sans',sans-serif"; const w = g.measureText(t).width + 24; g.fillStyle = '#fffaea'; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.roundRect(x - w / 2, y - 24, w, 32, 10); g.fill(); g.stroke(); g.fillStyle = INK; g.textAlign = 'center'; g.fillText(t, x, y - 2); }
  drawMini();
}
function drawPlayer(g, p) {
  if (p.y > H + 60) return; const f = Math.cos(p.ang) >= 0 ? 1 : -1, act = V.phase === 'aim' && V.turn === p.id, bob = p.mov ? Math.abs(Math.sin(V.time * 14)) * 5 : 0, br = 1 + Math.sin(V.time * 2.6 + p.id * 2) * .012;
  g.save(); g.translate(p.x, p.y + 2 - bob); if (p.hurt > 0) g.translate(Math.sin(V.time * 70) * 3, 0); g.scale(f, 1); g.rotate((p.mov ? Math.sin(V.time * 14) * .06 : 0) + (p.atk > 0 ? .1 : 0)); g.scale(2 - br, br); drawHero(g, { cls: p.cls, col: p.col, hat: p.hat, atk: p.atk > 0 }); g.restore();
  if (p.sh > 0) { const cy = CLS[p.cls].cy; g.strokeStyle = '#8fd0ff'; g.lineWidth = 4; g.globalAlpha = .55 + Math.sin(V.time * 4) * .2; g.beginPath(); g.arc(p.x, p.y - cy - 4, 50, 0, 7); g.stroke(); g.globalAlpha = .14; g.fillStyle = '#8fd0ff'; g.fill(); g.globalAlpha = 1; }
  if (p.poi && Math.random() < .12) puff(1, p.x + rnd(-14, 14), p.y - 40, { s: 8, r: 5, c: ['#b06be0', '#7fd06b'], l: 1, up: 30 });
  const top = p.y - (p.cls === 'cavaleiro' ? 108 : 96); g.fillStyle = INK; g.fillRect(p.x - 31, top + 6, 62, 10); g.fillStyle = p.hp / p.mhp > .35 ? '#7fd06b' : '#e8542c'; g.fillRect(p.x - 29, top + 8, 58 * p.hp / p.mhp, 6); if (p.sh) { g.fillStyle = '#8fd0ff'; g.fillRect(p.x - 29, top + 8, 58 * Math.min(1, p.sh / 50), 2); }
  outlined(g, p.name, p.x, top, 16, p.id === NET.me ? '#ffe28a' : '#fff');
  if (act && p.id !== NET.me) { const m = muzzle(p, p.ang); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(m.x + Math.cos(p.ang) * i * 13, m.y - Math.sin(p.ang) * i * 13, 3.4 - i * .5, 0, 7); g.fill(); } }
  if (act) { const y = top - 30 + Math.sin(V.time * 5) * 4; g.fillStyle = COLS[p.col]; g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(p.x - 11, y); g.lineTo(p.x + 11, y); g.lineTo(p.x, y + 13); g.closePath(); g.fill(); g.stroke(); }
}
function drawGhost(g, p) {
  if (p.gx === undefined) return; const c = V.phase === 'aim' && p.scare > 0 ? 1 : .72; g.globalAlpha = c; const y = p.gy + Math.sin(V.time * 2 + p.id) * 9; sprite(g, 'fantasma', p.gx, y, p.scare > 0 ? 82 : 58, 0, p.gf); g.globalAlpha = 1; outlined(g, p.name, p.gx, y - 38, 14, '#d5ecf0', 4);
}
function drawAim(g, p) {
  const sk = V.sel === 3 ? SPECIALS[p.sp] : CLS[p.cls].sk[V.sel]; if (!sk || sk.cast) return;
  if (sk.k === 'hook') { // linha reta até onde o gancho prende
    const m = muzzle(p, V.ang), ux = Math.cos(V.ang), uy = -Math.sin(V.ang); let d = 0; while (d < HOOKR && !V.ter.solid(m.x + ux * d, m.y + uy * d)) d += 4; const ok = d < HOOKR, x = m.x + ux * d, y = m.y + uy * d;
    g.strokeStyle = INK; g.lineWidth = 6; g.setLineDash([12, 9]); g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(x, y); g.stroke(); g.strokeStyle = ok ? '#8fe07a' : '#ff8a6a'; g.lineWidth = 3; g.stroke(); g.setLineDash([]); outlined(g, ok ? '◎' : '✕', x, y + 8, 26, ok ? '#8fe07a' : '#ff5a3c'); return;
  }
  const leap = sk.k === 'leap', pw = V.charge ? V.pow : (V.last || 60), v = pw / 100 * (leap ? LEAPV : VMAX), gr = leap ? GRAV * 1.7 : GRAV, m = leap ? { x: p.x, y: p.y - 6 } : muzzle(p, V.ang); let x = m.x, y = m.y, vx = Math.cos(V.ang) * v, vy = -Math.sin(V.ang) * v;
  g.strokeStyle = INK; g.lineWidth = 2; for (let i = 0; i < 27; i++) { vx += leap ? 0 : V.wind * WINDK * (sk.wf ?? 1) / 60; vy += gr / 60; x += vx / 60; y += vy / 60; if (V.ter.solid(x, y)) { g.globalAlpha = 1; outlined(g, '✕', x, y + 8, 26, '#ff5a3c'); break; } if (i % 3 === 0) { g.globalAlpha = 1 - i / 30; g.fillStyle = '#fff6da'; g.beginPath(); g.arc(x, y, 4.6 - i * .08, 0, 7); g.fill(); g.stroke(); } } g.globalAlpha = 1;
}
function drawTitle(g) { g.translate(c0(), 0); const L = [['mago', 1, 1], ['cavaleiro', 0, 0], ['ladino', 3, 0]]; L.forEach(([k, col, hat], i) => { const s = i === 1 ? 2.7 : 2.3; for (const sd of [-1, 1]) { if (sd * (i - 1) < 0 || (i === 1 && sd > 0)) continue; } g.save(); g.translate([-520, 0, 520][i], 905); g.scale(i === 2 ? -s : s, s * (1 + Math.sin(V.time * 2 + i) * .012)); if (i !== 1) drawHero(g, { cls: k, col, hat }); g.restore(); }); }
const c0 = () => V.cam.x;
const mg = $('mini').getContext('2d'); let mt = 0;
function drawMini() { if (V.time - mt < .1 && V.time > mt) return; mt = V.time; mg.clearRect(0, 0, 240, 100); mg.drawImage(V.tc, 0, 0, 240, 100); for (const p of V.ps) if (!p.dead) { mg.fillStyle = COLS[p.col]; mg.strokeStyle = p.id === V.turn ? '#fff' : INK; mg.lineWidth = 2; mg.beginPath(); mg.arc(p.x / 10, p.y / 10 - 4, 4.5, 0, 7); mg.fill(); mg.stroke(); } const w = innerWidth / V.cam.z / 10, h = innerHeight / V.cam.z / 10; mg.strokeStyle = '#fff8'; mg.lineWidth = 1; mg.strokeRect(V.cam.x / 10 - w / 2, V.cam.y / 10 - h / 2, w, h); }
let lt = performance.now(); function loop(t) { const dt = Math.min(.05, Math.max(0, (t - lt) / 1000)); lt = t; update(dt); draw(); hudTick(); requestAnimationFrame(loop); }

/* ---------- som ---------- */
let AC = null, mOn = localStorage.getItem('lag-m') !== '0', sOn = localStorage.getItem('lag-s') === '1', mGain, sGain, mNext = 0, mStep = 0;
function audio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; } AC = new (window.AudioContext || webkitAudioContext)(); mGain = AC.createGain(); sGain = AC.createGain(); mGain.gain.value = mOn ? .3 : 0; sGain.gain.value = sOn ? .5 : 0;
  const dl = AC.createDelay(), fb = AC.createGain(); dl.delayTime.value = .27; fb.gain.value = .28; mGain.connect(AC.destination); mGain.connect(dl); dl.connect(fb); fb.connect(dl); fb.connect(AC.destination); sGain.connect(AC.destination); mNext = AC.currentTime + .1; setInterval(music, 90);
}
const hz = n => 146.83 * Math.pow(2, n / 12), DOR = [0, 2, 3, 5, 7, 9, 10], deg = d => hz(DOR[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7));
function note(f, t, d, type, v, out = mGain) { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .05); }
let nb; function noise(t, d, v, f, out, f2) { if (!nb) { nb = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const a = nb.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; } const s = AC.createBufferSource(), l = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = nb; l.type = 'lowpass'; l.frequency.setValueAtTime(f, t); if (f2) l.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(l); l.connect(g); g.connect(out); s.start(t); s.stop(t + d); }
// Dança em 6/8, modo dórico: alaúde, flauta, bordão e tambor.
const MEL = [[7, 0, 8, 9, 0, 8, 7, 0, 6, 7, 0, 4], [7, 0, 8, 9, 0, 11, 10, 9, 8, 9, 0, 0], [11, 0, 11, 10, 0, 9, 8, 0, 9, 10, 0, 8], [7, 0, 6, 4, 0, 6, 7, 0, 0, 7, 0, 0], [9, 0, 10, 11, 0, 10, 9, 8, 7, 8, 0, 4], [7, 8, 9, 8, 0, 6, 7, 0, 0, 0, 0, 0]], FORM = [0, 1, 0, 3, 2, 1, 2, 3, 4, 5, 4, 3], CH = [[0, 4], [0, 3], [6, 4], [0, 0], [2, 6], [4, 0]];
function music() {
  if (!mOn || AC.state !== 'running') { mNext = AC.currentTime + .1; return; }
  if (mNext < AC.currentTime) mNext = AC.currentTime + .05;
  while (mNext < AC.currentTime + .3) {
    const bar = Math.floor(mStep / 12), i = mStep % 12, ph = FORM[bar % FORM.length], n = MEL[ph][i], t = mNext, root = CH[ph][i < 6 ? 0 : 1], arp = [0, 2, 4, 7, 4, 2][i % 6];
    if (n) { note(deg(n + 7), t, .5, 'triangle', .3); note(deg(n + 7) * 2.001, t, .22, 'sine', .07); if (bar % 12 > 5) note(deg(n + 7), t, .32, 'square', .035); }
    note(deg(root + arp - (root > 3 ? 7 : 0)), t, .42, 'triangle', .16); if (i % 6 === 0) { note(deg(root - 7 - (root > 3 ? 7 : 0)), t, 1.3, 'sawtooth', .045); note(74, t, .22, 'sine', .55); } if (i % 6 === 3 || i % 6 === 5) noise(t, .07, .09, 2400, mGain);
    mStep++; mNext += .205;
  }
}
function sfx(k, r = 50) {
  if (!AC || !sOn) return; const t = AC.currentTime;
  if (k === 'boom') { noise(t, .3 + r / 150, .9, 1500, sGain, 60); note(70, t, .3, 'sine', .7, sGain); } else if (k === 'fire') noise(t, .25, .35, 700, sGain, 3500); else if (k === 'hit') note(160, t, .14, 'square', .16, sGain);
  else if (k === 'good') [0, 4, 7].forEach((n, i) => note(440 * Math.pow(2, n / 12), t + i * .07, .25, 'triangle', .3, sGain)); else if (k === 'turn') [7, 12].forEach((n, i) => note(hz(n + 12), t + i * .12, .4, 'triangle', .4, sGain));
  else if (k === 'die') [10, 7, 3, 0].forEach((n, i) => note(hz(n), t + i * .13, .35, 'triangle', .35, sGain)); else if (k === 'dragon') noise(t, 1.4, .8, 300, sGain, 1200); else if (k === 'ghost') note(520, t, .7, 'sine', .25, sGain);
}
