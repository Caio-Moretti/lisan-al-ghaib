'use strict';
// Telas, painel da partida e controles.
const EMO = ['Kkkkk!', 'Errou feio!', 'Foi o vento', 'Lisan al Ghaib!', 'Socorro!', 'Traidor!', 'GG', 'Mira em outro!'];
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const PROF = Object.assign({ name: '', cls: 'cavaleiro', col: 0, hat: 0, phrase: '' }, JSON.parse(localStorage.getItem('lag-p') || '{}'));
let LOB = null, tt = 0, bt = 0;
function toast(s) { const e = $('toast'); e.textContent = s; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); }
function banner(s) { const e = $('banner'); e.textContent = s; e.classList.add('on'); clearTimeout(bt); bt = setTimeout(() => e.classList.remove('on'), 1700); }
const show = id => { for (const s of ['title', 'lobby', 'over']) $(s).hidden = s !== id; $('hud').hidden = id !== null && id !== 'over'; };
const saveProf = () => localStorage.setItem('lag-p', JSON.stringify(PROF));
const pushProf = () => { saveProf(); toHost({ t: 'set', ...PROF }); };

/* título */
$('nm').value = PROF.name;
const hashCode = () => (location.hash.slice(1).match(/^[A-Za-z]{5}$/) || [''])[0].toUpperCase(); $('code').value = hashCode();
function ready() { audio(); PROF.name = $('nm').value.trim(); if (!PROF.name) { $('tErr').textContent = 'Escreva seu nome primeiro.'; $('nm').focus(); return false; } $('tErr').textContent = ''; saveProf(); return true; }
const busy = b => { for (const i of ['bCreate', 'bJoin', 'bSolo']) $(i).disabled = b; };
function backToTitle(why) { leave(); V.on = false; V.phase = 'idle'; V.shot = null; busy(false); show('title'); $('tErr').textContent = why || ''; }
$('bSolo').onclick = () => { if (!ready()) return; NET.quit = false; openRoom(PROF); NET.code = ''; addBot(); addBot(); };
$('bCreate').onclick = () => {
  if (!ready()) return; if (!window.Peer && !window.mqtt) { $('tErr').textContent = 'Sem internet para abrir a sala. Recarregue a página.'; return; }
  busy(true); NET.quit = false; openRoom(PROF); hostNet(() => { busy(false); lobbyCast(); }, () => backToTitle('Não consegui abrir a sala. Tente de novo em instantes.'));
};
$('bJoin').onclick = () => {
  if (!ready()) return; const c = $('code').value.trim().toUpperCase(); if (!/^[A-Z]{5}$/.test(c)) { $('tErr').textContent = 'O código tem 5 letras.'; $('code').focus(); return; }
  if (!window.Peer && !window.mqtt) { $('tErr').textContent = 'Sem internet. Recarregue a página.'; return; } busy(true); $('tErr').textContent = 'Entrando... pode levar uns 10 segundos.'; join(c, PROF, backToTitle);
};
for (const i of ['nm', 'code']) $(i).onkeydown = e => { if (e.key === 'Enter') ($('code').value ? $('bJoin') : $('bCreate')).click(); };

/* sala */
$('hats').innerHTML = HATS.map((h, i) => `<button class="chip" data-i="${i}">${h}</button>`).join('');
$('cols').innerHTML = COLS.map((c, i) => `<button class="chip" data-i="${i}" style="background:${c}" aria-label="Cor ${i + 1}"></button>`).join('');
$('mapSel').innerHTML = '<option value="sorteio">Sorteio</option>' + Object.entries(THEMES).map(([k, t]) => `<option value="${k}">${t.nome}</option>`).join('');
$('classes').innerHTML = Object.entries(CLS).map(([k, c]) => `<button class="cls" data-k="${k}"><canvas width="240" height="200"></canvas><b>${c.nome}</b><small>${c.hp} de vida. ${c.desc}</small><ul>${c.sk.map(s => `<li><strong>${s.nome}.</strong> ${s.d}</li>`).join('')}</ul></button>`).join('');
$('classes').onclick = e => { const b = e.target.closest('.cls'); if (b) { if (b.dataset.k === 'mago' && !PROF.hat) PROF.hat = 4; PROF.cls = b.dataset.k; pushProf(); } };
$('hats').onclick = e => { const b = e.target.closest('.chip'); if (b) { PROF.hat = +b.dataset.i; pushProf(); } };
$('cols').onclick = e => { const b = e.target.closest('.chip'); if (b) { PROF.col = +b.dataset.i; pushProf(); } };
let pht = 0; $('phrase').oninput = e => { PROF.phrase = e.target.value; clearTimeout(pht); pht = setTimeout(pushProf, 400); };
function heroCanvas(c, o, s) { const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.save(); g.translate(c.width / 2, c.height - 4); g.scale(s, s); drawHero(g, o); g.restore(); }
function uiLobby(m) {
  LOB = m; if (m.playing) return; const mine = m.ps.find(p => p.id === NET.me); if (!mine) return;
  if (!$('over').hidden) return; V.on = false; show('lobby');
  PROF.col = mine.col; $('lcode').textContent = m.code || 'de treino'; $('bCopy').hidden = !m.code; $('lhint').textContent = m.code ? 'Mande o link ou o código para seus amigos.' : 'Só você e os bots.';
  if (document.activeElement !== $('phrase')) $('phrase').value = PROF.phrase;
  for (const b of $('classes').children) { b.classList.toggle('on', b.dataset.k === mine.cls); heroCanvas(b.querySelector('canvas'), { cls: b.dataset.k, col: mine.col, hat: mine.hat }, 1.75); }
  for (const b of $('hats').children) b.classList.toggle('on', +b.dataset.i === mine.hat); for (const b of $('cols').children) { const i = +b.dataset.i; b.classList.toggle('on', i === mine.col); b.disabled = m.ps.some(p => p.col === i && p.id !== NET.me); }
  $('plist').innerHTML = m.ps.map(p => `<li><i style="background:${COLS[p.col]}"></i><span>${esc(p.name)} <small>${CLS[p.cls].nome}${p.wins ? ' · ' + p.wins + (p.wins > 1 ? ' vitórias' : ' vitória') : ''}</small></span>${NET.host && p.id ? `<button data-id="${p.id}" aria-label="Tirar ${esc(p.name)}">Tirar</button>` : ''}</li>`).join('');
  $('hostCtl').hidden = !NET.host; $('waitHost').hidden = NET.host; $('bBot').disabled = m.ps.length >= MAXP; $('bStart').disabled = m.ps.length < 2; $('mapSel').value = m.theme;
}
$('plist').onclick = e => { const id = +e.target.dataset.id; if (!id) return; const p = ROOM.ps.find(q => q.id === id); ROOM.ps.splice(ROOM.ps.indexOf(p), 1); if (p.conn) { send(p.conn, { t: 'no', why: 'O dono da sala tirou você.' }); const c = p.conn; setTimeout(() => c.close(), 500); } lobbyCast(); };
$('bBot').onclick = addBot; $('bStart').onclick = () => { if (!S && ROOM.ps.length > 1) hostStart(); };
$('mapSel').onchange = e => { ROOM.theme = e.target.value; lobbyCast(); };
$('bLeave').onclick = () => backToTitle('');
$('bCopy').onclick = async () => { const u = location.origin + location.pathname + '#' + NET.code; try { await navigator.clipboard.writeText(u); toast('Link copiado'); } catch { prompt('Copie o link:', u); } };

/* partida */
const HELP = $('help').textContent;
function uiPlay() { show(null); const h = $('help'); h.hidden = false; h.textContent = HELP; setTimeout(() => { h.hidden = true; }, 60000); }
$('emotes').innerHTML = EMO.map((e, i) => `<button data-i="${i}">${e}</button>`).join(''); $('emotes').onclick = e => { if (e.target.dataset.i) toHost({ t: 'emo', i: +e.target.dataset.i }); };
$('ghostbar').innerHTML = '<span>Assombre os vivos:</span><button class="btn" data-w="wind">Virar o vento</button><button class="btn" data-w="rock">Largar pedra</button><button class="btn" data-w="trap">Largar armadilha</button>';
$('ghostbar').onclick = e => { const w = e.target.dataset.w; if (!w) return; if (w === 'trap') { V.haunt = 'trap'; toast('Clique no mapa onde a armadilha vai cair'); } else { const g = me(); toHost({ t: 'haunt', what: w, x: g.gx, y: g.gy + 40 }); } };
$('skills').onclick = e => { const b = e.target.closest('.sk'); if (b) choose(+b.dataset.k); };
$('bSkip').onclick = () => { if (myTurn()) { V.phase = 'wait'; toHost({ t: 'skip' }); } };
function choose(k) { if (!myTurn() || V.charge) return; const p = me(), sk = k === 3 ? SPECIALS[p.sp] : CLS[p.cls].sk[k]; if (!sk || (k < 3 && p.cd[k])) return; if (sk.cast) return castNow(k); V.sel = k; hud(); }
const ICON = { cavaleiro: ['axe', 'shield', 'hammer'], mago: ['fire', 'tele', 'mark'], ladino: ['dagger', 'dagger', 'poison'] };
let skKey = '';
function hud() {
  if (!V.on) return; const m = me();
  $('cards').innerHTML = V.ps.map(p => `<div class="card${p.id === V.turn ? ' act' : ''}${p.dead ? ' dead' : ''}"><div><span>${esc(p.name)}</span><b>${p.dead ? 'Fantasma' : p.hp + (p.sh ? ' +' + p.sh : '')}</b></div><div class="bar"><i style="width:${p.hp / p.mhp * 100}%;background:${COLS[p.col]}"></i></div></div>`).join('');
  $('roundv').textContent = 'Rodada ' + V.round;
  if (m) {
    const list = [...CLS[m.cls].sk]; if (m.sp) list.push(SPECIALS[m.sp]); const key = m.cls + m.sp;
    if (key !== skKey) { skKey = key; $('skills').innerHTML = list.map((s, k) => `<button class="sk" data-k="${k}" title="${s.d}"><canvas width="68" height="68"></canvas><span>${s.nome}</span></button>`).join(''); [...$('skills').children].forEach((b, k) => sprite(b.firstChild.getContext('2d'), k === 3 ? m.sp : ICON[m.cls][k], 34, 34, 62, k === 1 && m.cls === 'ladino' ? -.7 : 0)); }
    [...$('skills').children].forEach((b, k) => { const cd = k < 3 ? m.cd[k] : 0; b.classList.toggle('on', k === V.sel); b.disabled = cd > 0; let e = b.querySelector('em'); if (cd) { if (!e) b.append(e = document.createElement('em')); e.textContent = cd; } else if (e) e.remove(); });
    $('bottom').hidden = !!m.dead; $('ghostbar').hidden = !(m.dead && m.boo && V.phase === 'aim');
  }
  $('bottom').classList.toggle('off', !myTurn());
  if (m && m.dead) { $('help').hidden = false; $('help').textContent = 'Você é um fantasma: voe com W A S D ou as setas · um poder por rodada'; }
}
const wc = $('windc').getContext('2d'); let ht = 0;
function hudTick() {
  if (!V.on) return; const s = V.phase === 'aim' ? Math.max(0, Math.ceil((V.end - performance.now()) / 1000)) : null; const T = $('timer'), tx = s === null ? '··' : String(s); if (T.textContent !== tx) { T.textContent = tx; T.classList.toggle('low', s !== null && s <= 10); }
  $('pfill').style.transform = `scaleX(${V.charge ? V.pow / 100 : 0})`; const pm = $('pmark'); pm.style.display = V.last ? 'block' : 'none'; pm.style.left = V.last + '%';
  const m = me(); if (m) $('walk').firstChild.style.width = V.walk / CLS[m.cls].walk * 100 + '%'; const a = Math.asin(Math.sin(V.ang)) * 57.3; $('angv').textContent = Math.round(a) + '°';
  if (V.time - ht > .05 || V.time < ht) { ht = V.time; const w = V.wind, d = Math.sign(w) || 1, L = 10 + Math.abs(w) / 6 * 44; wc.clearRect(0, 0, 120, 26); wc.save(); wc.translate(60, 13); wc.scale(d, 1); wc.fillStyle = Math.abs(w) > 3 ? '#c43c2c' : '#2f7fd8'; wc.strokeStyle = INK; wc.lineWidth = 2.5; wc.beginPath(); wc.moveTo(-L, -4); wc.lineTo(L - 10, -4); wc.lineTo(L - 10, -10); wc.lineTo(L + 3, 0); wc.lineTo(L - 10, 10); wc.lineTo(L - 10, 4); wc.lineTo(-L, 4); wc.closePath(); wc.fill(); wc.stroke(); wc.restore(); $('windv').textContent = Math.abs(w).toFixed(1); }
}
function uiOver(m) {
  setTimeout(() => {
    if (V.phase !== 'over') return; show('over'); const w = m.win; $('winn').textContent = w ? w.name + ' venceu!' : 'Ninguém sobrou'; $('winp').textContent = w && w.phrase ? '“' + w.phrase + '”' : ''; $('winc').hidden = !w; if (w) heroCanvas($('winc'), w, 2);
    $('score').innerHTML = m.score.map(s => `<li><span>${esc(s.name)}</span><b>${s.wins}</b></li>`).join(''); $('bAgain').hidden = !NET.host; $('againWait').hidden = NET.host;
  }, 1300);
}
$('bAgain').onclick = () => { $('over').hidden = true; V.phase = 'idle'; cast({ t: 'back' }); lobbyCast(); };
{ const base = onMsg; onMsg = m => { if (m.t === 'back') { $('over').hidden = true; V.phase = 'idle'; } else base(m); }; }

/* controles */
const toWorld = (x, y) => [(x - innerWidth / 2) / V.cam.z + V.cam.x, (y - innerHeight / 2) / V.cam.z + V.cam.y];
let drag = null;
cv.addEventListener('pointerdown', e => {
  audio(); V.sx = e.clientX; V.sy = e.clientY; if (!V.on) return; if (document.activeElement) document.activeElement.blur(); [V.mx, V.my] = toWorld(e.clientX, e.clientY);
  if (e.button === 2 || e.button === 1) { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); return; } if (e.button) return;
  if (V.haunt === 'trap') { V.haunt = null; toHost({ t: 'haunt', what: 'trap', x: V.mx }); return; }
  if (myTurn() && !me().vyy) { aimAt(); V.charge = 1; V.ct = 0; V.pow = 20; cv.setPointerCapture(e.pointerId); }
});
function aimAt() { const p = me(); [V.mx, V.my] = toWorld(V.sx, V.sy); V.ang = Math.atan2(-(V.my - (p.y - CLS[p.cls].cy)), V.mx - p.x); }
cv.addEventListener('pointermove', e => {
  if (V.charge && (e.buttons & 2)) { V.charge = 0; V.pow = 0; toast('Tiro cancelado'); }
  V.sx = e.clientX; V.sy = e.clientY;
  if (!V.on) return; if (drag) { V.cam.x -= (e.clientX - drag[0]) / V.cam.z; V.cam.y -= (e.clientY - drag[1]) / V.cam.z; drag = [e.clientX, e.clientY]; V.pan = 1; }
  [V.mx, V.my] = toWorld(e.clientX, e.clientY); if (myTurn() && !drag) aimAt();
});
cv.addEventListener('pointerup', e => { if (e.button === 0) fireNow(); drag = null; }); cv.addEventListener('pointercancel', () => { drag = null; V.charge = 0; });
cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('wheel', e => { e.preventDefault(); V.zoom = clamp(V.zoom * (e.deltaY < 0 ? 1.1 : .9), .5, 1.7); }, { passive: false });
addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !V.on || e.ctrlKey || e.metaKey) return; const k = e.key.toLowerCase(); if (k === ' ') { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); if (e.repeat) return; } keys[k] = 1;
  if (k >= '1' && k <= '4' && !e.repeat) choose(+k - 1); if (k === 'escape') { V.charge = 0; V.haunt = null; } if (k.startsWith('arrow')) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; V.charge = 0; });
addEventListener('beforeunload', e => { if (NET.host && ROOM && ROOM.ps.some(p => p.conn)) e.preventDefault(); });
const lab = () => { $('bMus').textContent = 'Música: ' + (mOn ? 'ligada' : 'desligada'); $('bSfx').textContent = 'Efeitos: ' + (sOn ? 'ligados' : 'desligados'); }; lab();
$('bMus').onclick = () => { mOn = !mOn; localStorage.setItem('lag-m', mOn ? '1' : '0'); audio(); mGain.gain.value = mOn ? .3 : 0; lab(); };
$('bSfx').onclick = () => { sOn = !sOn; localStorage.setItem('lag-s', sOn ? '1' : '0'); audio(); sGain.gain.value = sOn ? .5 : 0; lab(); };
loaded.then(() => { if (LOB && V.phase === 'idle') uiLobby(LOB); });
show('title'); requestAnimationFrame(loop);
