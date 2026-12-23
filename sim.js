'use strict';
// Regras, terreno e simulação. Só o dono da sala simula; os outros recebem a gravação do tiro.
const W = 2400, H = 1000, GRAV = 420, VMAX = 1040, WINDK = 17, WATER = H - 34, TURN = 45;
const COLS = ['#d8402f', '#2f7fd8', '#e3a21a', '#3da35a', '#8d5bc4', '#e2719c'];
const HATS = ['Nenhum', 'Coroa', 'Viking', 'Bobo', 'Bruxo', 'Balde', 'Elmo'];
const CLS = {
  cavaleiro: { nome: 'Cavaleiro', hp: 280, walk: 170, def: .9, rad: 36, cy: 46, desc: 'Muita vida e armadura. A cabeça é enorme e fácil de acertar.', sk: [
    { nome: 'Machado', k: 'axe', cd: 0, r: 48, dmg: 38, d: 'Explosão média.' },
    { nome: 'Salto Heroico', k: 'leap', cd: 4, free: 1, d: 'Cai esmagando: até 62 de dano e empurrão. Não gasta a vez.' },
    { nome: 'Martelo do Juízo', k: 'hammer', cd: 4, r: 88, dmg: 62, kb: 420, d: 'Pancada gigante que arremessa.' }] },
  mago: { nome: 'Mago', hp: 210, walk: 170, def: 1, rad: 22, cy: 27, desc: 'Frágil, mas dono das maiores explosões.', sk: [
    { nome: 'Bola de Fogo', k: 'fire', cd: 0, r: 58, dmg: 39, d: 'Explosão larga.' },
    { nome: 'Passo Arcano', k: 'tele', cd: 4, free: 1, d: 'Teleporta para onde cair. Não gasta a vez.' },
    { nome: 'Chuva de Meteoros', k: 'mark', cd: 4, d: 'Marca o alvo e chama 6 meteoros.' }] },
  ladino: { nome: 'Ladino', hp: 225, walk: 280, def: 1, rad: 22, cy: 27, desc: 'O mais ágil: anda mais e tem a melhor mobilidade.', sk: [
    { nome: 'Adaga', k: 'dagger', cd: 0, r: 30, dmg: 46, wf: .35, d: 'Precisa e forte no acerto direto.' },
    { nome: 'Gancho', k: 'hook', cd: 2, free: 1, inst: 1, d: 'Prende longe e puxa você. Recarrega rápido e não gasta a vez.' },
    { nome: 'Bomba de Veneno', k: 'poison', cd: 4, r: 88, dmg: 26, poi: 3, d: 'Envenena por 3 turnos.' }] },
};
const SPECIALS = {
  boulder: { nome: 'Pedra de Catapulta', k: 'boulder', cd: 0, r: 112, dmg: 72, kb: 460, wf: .4, d: 'Uso único.' },
  cow: { nome: 'Vaca Voadora', k: 'cow', cd: 0, r: 60, dmg: 34, d: 'Quica três vezes. Uso único.' },
  egg: { nome: 'Ovo de Dragão', k: 'egg', cd: 0, r: 44, dmg: 24, d: 'Abre no ar em 7 brasas. Uso único.' },
};
const THEMES = {
  castelo: { nome: 'Castelo ao entardecer', grass: [128, 160, 62], hi: [186, 204, 92], a: [112, 74, 50], b: [146, 100, 64], liq: '#2b6b78', liq2: '#7cc0bd', sky: ['#17424f', '#d98f55'] },
  floresta: { nome: 'Floresta encantada', grass: [52, 140, 104], hi: [122, 214, 148], a: [62, 60, 66], b: [88, 80, 78], liq: '#2e5c3e', liq2: '#9ad66f', sky: ['#0f2f35', '#3f8f7c'] },
  gelo: { nome: 'Montanha de gelo', grass: [218, 234, 242], hi: [255, 255, 255], a: [82, 98, 124], b: [112, 132, 158], liq: '#1f4a72', liq2: '#a9dcef', sky: ['#24405e', '#b9d5e2'] },
  vulcao: { nome: 'Vulcão', grass: [98, 72, 70], hi: [226, 112, 50], a: [52, 42, 48], b: [76, 58, 60], liq: '#d9491a', liq2: '#ffc04a', sky: ['#1f1014', '#b8472a'] },
  masmorra: { nome: 'Masmorra', grass: [104, 112, 104], hi: [158, 168, 146], a: [66, 66, 76], b: [92, 90, 100], liq: '#3b2b52', liq2: '#9a7bd0', sky: ['#14141c', '#4a4452'] },
};
const rnd = (a, b) => a + Math.random() * (b - a), ri = (a, b) => Math.floor(rnd(a, b + 1)), pick = a => a[ri(0, a.length - 1)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, r1 = v => Math.round(v * 10) / 10;

function makeMap(theme) {
  const hs = [], ph = [rnd(0, 6), rnd(0, 6), rnd(0, 6), rnd(0, 6)], base = rnd(620, 690);
  for (let x = 0; x <= W; x += 4) hs.push(Math.round(clamp(base + Math.sin(x / 310 + ph[0]) * 95 + Math.sin(x / 142 + ph[1]) * 42 + Math.sin(x / 57 + ph[2]) * 10 + Math.sin(x / 700 + ph[3]) * 60, 400, H - 120)));
  const isl = [], n = ri(2, 3);
  for (let i = 0; i < n; i++) { const w = ri(190, 320); isl.push({ x: Math.round((i + .5) / n * W + rnd(-150, 150) - w / 2), y: ri(300, 410), w, h: ri(45, 75) }); }
  return { hs, isl, theme };
}
class Terrain {
  constructor(map) {
    this.map = map; const m = this.mask = new Uint8Array(W * H);
    for (let x = 0; x < W; x++) {
      const i = x >> 2, f = (x & 3) / 4, top = Math.round(map.hs[i] * (1 - f) + map.hs[i + 1] * f);
      for (let y = top; y < H; y++) m[y * W + x] = 1;
      for (const s of map.isl) if (x >= s.x && x < s.x + s.w) {
        const u = (x - s.x) / s.w * 2 - 1, e = Math.sqrt(1 - u * u), y0 = Math.round(s.y - e * 14), y1 = Math.round(s.y + e * s.h);
        for (let y = y0; y < y1; y++) m[y * W + x] = 1;
      }
    }
  }
  solid(x, y) { x = Math.floor(x); y = Math.floor(y); return x >= 0 && x < W && y >= 0 && y < H && this.mask[y * W + x] === 1; }
  foot(x, y) { return this.solid(x, y) || this.solid(x - 6, y) || this.solid(x + 6, y); }
  carve(cx, cy, r) {
    for (let y = Math.max(0, cy - r); y <= Math.min(H - 1, cy + r); y++) {
      const w = Math.floor(Math.sqrt(r * r - (y - cy) * (y - cy))), a = Math.max(0, cx - w), b = Math.min(W - 1, cx + w);
      if (b >= a) this.mask.fill(0, y * W + a, y * W + b + 1);
    }
  }
  topAt(x, from = 0) { for (let y = from; y < H; y++) if (this.foot(x, y)) return y - 1; return H + 50; }
}
// Um passo de 1px. Retorna 0 bloqueado, 1 andou, 2 ficou sem chão.
function walkStep(ter, p, dir) {
  const nx = p.x + dir; // sem parede nos cantos: quem passa da borda cai
  let ny = p.y, c = 0; while (ter.foot(nx, ny) && c <= 4) { ny--; c++; }
  if (c > 4) return 0;
  let d = 0; while (!ter.foot(nx, ny + 1) && d < 5) { ny++; d++; }
  p.x = nx; p.y = ny; return d >= 5 ? 2 : 1;
}
// Pulo: um quadro no ar para quem está jogando. Devolve true quando pousa.
const JUMP = 345, JUMPX = 135, JUMPCOST = 50;
function airStep(ter, p, dt, dir) {
  if (!p.vxx && dir) p.vxx = dir * JUMPX * .8;
  p.vyy += 720 * dt; p.ax = (p.ax || 0) + (p.vxx || 0) * dt; p.ay = (p.ay || 0) + p.vyy * dt;
  while (Math.abs(p.ax) >= 1) {
    const s = Math.sign(p.ax), nx = p.x + s; p.ax -= s; let c = 0; while (c <= 6 && ter.foot(nx, p.y - c)) c++;
    if (c > 6 || ter.solid(nx + s * 9, p.y - 22)) { p.vxx = 0; p.ax = 0; break; } p.x = nx; p.y -= c;
  }
  while (Math.abs(p.ay) >= 1) {
    const s = Math.sign(p.ay); p.ay -= s;
    if (s < 0) { if (ter.solid(p.x, p.y - 47)) { p.vyy = 0; p.ay = 0; break; } p.y--; }
    else if (ter.foot(p.x, p.y + 1)) { p.vyy = p.vxx = p.ax = p.ay = 0; return true; } else p.y++;
  }
  return false;
}
const LEAPV = 660, HOOKV = 1500, HOOKR = 950;
const muzzle = (p, a) => { const c = CLS[p.cls]; return { x: p.x + Math.cos(a) * 34, y: p.y - c.cy - Math.sin(a) * 34 }; };
const isAir = (t, q) => !t.foot(q.x, q.y + 1);

// S: {ter, ps, items, wind}. p pode ser null (dragão). Devolve a gravação completa.
function simulate(S, p, sk, ang, pow, dragon, rockX) {
  const soft = rockX !== undefined; // pedra do fantasma: só empurra, sem dano nem cratera
  const dt = 1 / 60, live = [], air = new Map(), queue = [], out = { pr: [], tk: [], ev: [] };
  let n = 0; const T = () => Math.round(n * dt * 1000) / 1000;
  const ev = o => { o.t = T(); out.ev.push(o); };
  const spawn = o => { const rec = { k: o.k, t0: T(), pts: [r1(o.x), r1(o.y)] }; out.pr.push(rec); live.push(Object.assign({ wf: 1, age: 0, b: 0 }, o, { rec })); };
  const die = (q, how) => { if (q.dead) return; q.dead = 1; q.hp = 0; q.sh = 0; q.poi = 0; ev({ k: 'die', id: q.id, how }); };
  const hurt = (q, v) => {
    if (q.dead) return; v = Math.max(1, Math.round(v * CLS[q.cls].def)); const a = Math.min(q.sh, v); q.sh -= a; q.hp = Math.max(0, q.hp - (v - a));
    ev({ k: 'dmg', id: q.id, v: v - a, a, hp: q.hp, sh: q.sh }); if (!q.hp) die(q);
  };
  const launch = (q, vx, vy) => {
    let a = air.get(q.id); if (a) { a.vx += vx; a.vy += vy; return; }
    const rec = { id: q.id, t0: T(), pts: [r1(q.x), r1(q.y)] }; out.tk.push(rec); air.set(q.id, { q, vx, vy, rec, age: 0 });
  };
  const boom = (x, y, o, direct) => {
    x = Math.round(x); y = Math.round(y); S.ter.carve(x, y, o.r); S.cr.push([x, y, o.r]); ev({ k: 'boom', x, y, r: o.r, f: o.k });
    for (const it of S.items.slice()) if (Math.hypot(it.x - x, it.y - 10 - y) < o.r + 4) { S.items.splice(S.items.indexOf(it), 1); ev({ k: 'itemx', id: it.id }); }
    for (const q of S.ps) if (!q.dead) {
      const c = CLS[q.cls], dx = q.x - x, dy = q.y - c.cy - y, d = Math.hypot(dx, dy) || 1, R = o.r + c.rad;
      if (d < R || q === direct) {
        const f = q === direct ? 1 : 1 - .6 * d / R; hurt(q, o.dmg * f);
        if (!q.dead) { if (o.poi) q.poi = o.poi; const kb = (o.kb || 240) * f; launch(q, dx / d * kb, -Math.abs(dy / d * kb) * .6 - kb * .45); }
      }
    }
    for (const q of S.ps) if (!q.dead && !air.has(q.id) && isAir(S.ter, q)) launch(q, 0, 0);
  };
  const shove = (x, y, ex, dmg = 0, r = 75) => {
    ev({ k: 'push', x: Math.round(x), y: Math.round(y), r });
    for (const q of S.ps) if (!q.dead && q !== ex) { const dx = q.x - x, d = Math.hypot(dx, q.y - CLS[q.cls].cy - y), R = r + CLS[q.cls].rad; if (d < R) { const f = 1 - .4 * d / R; if (dmg) hurt(q, dmg * (1 - .5 * d / R)); if (!q.dead) launch(q, (Math.sign(dx) || (Math.random() < .5 ? -1 : 1)) * 300 * f, -290 * f); } }
  };
  const impact = (o, x, y, direct) => {
    if (o.k === 'rock') { shove(x, y); return; }
    if (o.k === 'hook') {
      if (p.dead) return; const l = Math.hypot(o.vx, o.vy), ux = o.vx / l, uy = o.vy / l; let tx = Math.round(x), ty = Math.round(y), c = 0;
      while (!direct && S.ter.foot(tx, ty) && c < 100) { ty--; c++; }
      if (direct || c >= 100) { const b = direct ? 55 : 22; tx = Math.round(x - ux * b); ty = Math.round(y - uy * b + 14); c = 0; while (S.ter.foot(tx, ty) && c++ < 60) ty--; }
      const pts = [], x0 = p.x, y0 = p.y; for (let i = 0; i <= 10; i++) pts.push(r1(x0 + (tx - x0) * i / 10), r1(y0 + (ty - y0) * i / 10));
      out.tk.push({ id: p.id, t0: T(), t1: T() + .333, pts }); queue.push({ n: n + 20, fn: () => { p.x = tx; p.y = ty; launch(p, 0, 0); air.get(p.id).nf = 1; } }); return;
    }
    if (o.k === 'tele') {
      if (p.dead) return; let ty = Math.round(y), c = 0; const tx = Math.round(x);
      while (S.ter.foot(tx, ty) && c++ < 60) ty--;
      ev({ k: 'tele', id: p.id, x: p.x, y: p.y, tx, ty }); p.x = tx; p.y = ty; launch(p, 0, 0); return;
    }
    if (o.k === 'mark') {
      ev({ k: 'mark', x: Math.round(x), y: Math.round(y) });
      for (let i = 0; i < 6; i++) queue.push({ n: n + 28 + i * 13, fn: () => { const dir = i % 2 ? 1 : -1; spawn({ k: 'meteor', x: x + rnd(-115, 115) - dir * 160, y: y - 760, vx: dir * 160 / .95, vy: 600, wf: 0, r: 44, dmg: 27 }); } });
      return;
    }
    if (o.k === 'cow') {
      boom(x, y, o, direct);
      if (o.b < 2) spawn(Object.assign({}, o, { rec: null, x, y: y - 14, vx: o.vx * .55, vy: -300, b: o.b + 1, age: 0, noown: 1 }));
      return;
    }
    boom(x, y, o, direct);
  };
  if (soft) {
    for (const q of S.ps) if (!q.dead && isAir(S.ter, q)) launch(q, 0, 0);
    spawn({ k: 'rock', x: rockX, y: S.ter.topAt(rockX, 0) - 620, vx: 0, vy: 320, wf: 0 });
  } else if (dragon) {
    const dur = 5, dir = Math.random() < .5 ? 1 : -1; out.dr = { dir, dur };
    for (const q of S.ps) if (!q.dead) for (const off of [rnd(-50, 0), rnd(20, 80)]) {
      const u = (q.x + off * dir + 400) / (W + 800), at = (dir > 0 ? u : 1 - u) * dur;
      queue.push({ n: Math.round(at * 60), fn: () => spawn({ k: 'dfire', x: q.x + off * dir, y: 190, vx: 0, vy: 380, wf: 0, r: 46, dmg: 24 }) });
    }
    queue.push({ n: dur * 60, fn() { } });
  } else if (sk.k === 'leap') { const v = pow / 100 * LEAPV; p.y -= 2; launch(p, Math.cos(ang) * v, -Math.sin(ang) * v); Object.assign(air.get(p.id), { nf: 1, leap: 1 }); }
  else if (sk.k === 'hook') { const m = muzzle(p, ang); spawn({ k: 'hook', x: m.x, y: m.y, vx: Math.cos(ang) * HOOKV, vy: -Math.sin(ang) * HOOKV, wf: 0, gf: 0, max: Math.round(HOOKR / HOOKV * 60) }); }
  else if (sk.cast) { p.sh = 50; ev({ k: 'shield', id: p.id, sh: 50 }); }
  else {
    const v = pow / 100 * VMAX, cnt = sk.n || 1;
    for (let i = 0; i < cnt; i++) { const a = ang + (i - (cnt - 1) / 2) * .075, m = muzzle(p, a); spawn(Object.assign({}, sk, { x: m.x, y: m.y, vx: Math.cos(a) * v, vy: -Math.sin(a) * v })); }
  }
  for (; n < 1800; n++) {
    for (let i = 0; i < queue.length; i++) if (queue[i].n <= n) { const q = queue.splice(i--, 1)[0]; q.fn(); }
    if (!live.length && !air.size && !queue.length) break;
    for (const o of live.slice()) {
      o.age++; let end = 0, hit = null; const sub = Math.max(2, Math.ceil(Math.hypot(o.vx, o.vy) * dt / 4)), h = dt / sub;
      for (let s = 0; s < sub && !end; s++) {
        o.vx += S.wind * WINDK * o.wf * h; o.vy += GRAV * (o.gf ?? 1) * h; o.x += o.vx * h; o.y += o.vy * h;
        for (const q of S.ps) if (!q.dead && !(q === p && !dragon && o.k !== 'meteor' && o.age < 16)) { const c = CLS[q.cls]; if (Math.hypot(o.x - q.x, o.y - q.y + c.cy) < c.rad + 5) { hit = q; end = 1; } }
        if (!end && S.ter.solid(o.x, o.y)) end = 1;
      }
      if (!end && (o.y > WATER || o.x < -700 || o.x > W + 700)) { end = 2; if (o.y > WATER && o.x > 0 && o.x < W) ev({ k: 'splash', x: Math.round(o.x) }); }
      if (!end && o.max && o.age >= o.max) end = 2;
      if (!end && o.k === 'egg' && o.vy >= 0 && o.age > 18) { end = 3; ev({ k: 'pop', x: Math.round(o.x), y: Math.round(o.y) }); for (let i = 0; i < 7; i++) spawn({ k: 'ember', x: o.x, y: o.y, vx: o.vx * (.72 + i * .09), vy: -90 + (i % 3) * 45, r: 36, dmg: 23, wf: 1 }); }
      if (end || o.age % 2 === 0) o.rec.pts.push(r1(o.x), r1(o.y));
      if (end) { o.rec.t1 = T(); live.splice(live.indexOf(o), 1); if (end === 1) impact(o, o.x, o.y, hit); }
    }
    for (const [id, a] of air) {
      const q = a.q; a.age++; let done = 0;
      a.vy += GRAV * 1.7 * dt; const sub = Math.max(1, Math.ceil(Math.hypot(a.vx, a.vy) * dt / 2));
      for (let s = 0; s < sub && !done; s++) {
        const nx = clamp(q.x + a.vx * dt / sub, -400, W + 400), ny = q.y + a.vy * dt / sub;
        if (S.ter.solid(nx + Math.sign(a.vx) * 9, q.y - 16)) a.vx *= -.3; else q.x = nx;
        if (a.vy < 0) { if (S.ter.solid(q.x, ny - 46)) a.vy = 0; else q.y = ny; }
        else if (S.ter.foot(q.x, ny + 1)) { q.y = ny; done = 1; } else q.y = ny;
        if (q.y > WATER + 12) done = 2;
      }
      if (done) { q.x = Math.round(q.x); q.y = Math.round(q.y); let c = 0; while (done === 1 && S.ter.foot(q.x, q.y) && c++ < 50) q.y--; }
      if (done || a.age % 2 === 0) a.rec.pts.push(r1(q.x), r1(q.y));
      if (done) {
        a.rec.t1 = T(); air.delete(id);
        if (done === 2) { ev({ k: 'splash', x: q.x }); die(q, 'queda'); } else { if (a.leap) shove(q.x, q.y - 26, q, 62, 95); if (a.vy > 560 && !soft && !a.nf) hurt(q, (a.vy - 560) / 11); }
      }
    }
  }
  settleItems(S); out.dur = T();
  return out;
}
function settleItems(S) { for (const it of S.items.slice()) { it.y = S.ter.topAt(it.x, Math.max(0, it.y - 6)); if (it.y > WATER) S.items.splice(S.items.indexOf(it), 1); } }

// Voo simplificado para a mira dos bots.
function probe(S, p, a, pow, wf) {
  const m = muzzle(p, a), v = pow / 100 * VMAX; let { x, y } = m, vx = Math.cos(a) * v, vy = -Math.sin(a) * v;
  for (let i = 0; i < 480; i++) {
    vx += S.wind * WINDK * wf / 60; vy += GRAV / 60; x += vx / 60; y += vy / 60;
    if (y > WATER || x < -200 || x > W + 200) return null;
    if (S.ter.solid(x, y) || S.ter.solid(x - vx / 120, y - vy / 120)) return { x, y };
    for (const q of S.ps) if (!q.dead && q !== p && Math.hypot(x - q.x, y - q.y + CLS[q.cls].cy) < CLS[q.cls].rad + 4) return { x, y };
  }
  return null;
}
