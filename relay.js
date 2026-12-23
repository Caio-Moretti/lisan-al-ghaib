'use strict';
// Caminho reserva: quando a ligação direta (WebRTC) não fecha, as mensagens passam por servidores MQTT públicos,
// criptografadas com uma chave derivada do código da sala. As conexões imitam a interface do PeerJS.
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const Relay = {
  async key(code) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('lisan-al-ghaib|' + code)); return crypto.subtle.importKey('raw', h, 'AES-GCM', false, ['encrypt', 'decrypt']); },
  async enc(k, o) { const iv = crypto.getRandomValues(new Uint8Array(12)), d = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(o)))), r = new Uint8Array(12 + d.length); r.set(iv); r.set(d, 12); return r; },
  async dec(k, b) { b = new Uint8Array(b); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)))); },
  mq(url) { return mqtt.connect(url, { clientId: 'lag' + Math.random().toString(36).slice(2, 12), clean: true, reconnectPeriod: 2000, connectTimeout: 8000, keepalive: 30 }); },
  // Conexão genérica: put(o) publica {s: sequência, m: mensagem}.
  conn(put, end) {
    const on = {}; let seq = 0, seen = 0, q = Promise.resolve();
    const c = { relay: true, open: false, on(e, f) { (on[e] = on[e] || []).push(f); }, fire(e, v) { for (const f of on[e] || []) f(v); },
      raw(m) { const s = ++seq; q = q.then(() => put({ s, m })).catch(e => console.warn('relay', e)); return q; },
      send(m) { if (c.open) c.raw(m); },
      take(o) { if (o.s <= seen) return; seen = o.s; if (o.m === 'bye') c.shut(); else if (o.m !== 'open' && o.m !== 'ok') c.fire('data', o.m); },
      shut() { if (c.dead) return; c.dead = true; c.open = false; if (end) end(); c.fire('close'); },
      close() { if (c.dead) return; c.raw('bye').then(() => setTimeout(() => c.shut(), 200)); c.open = false; } };
    return c;
  },
  // Dono da sala: escuta em todos os servidores. Devolve função para encerrar.
  host(code, onConn, onUp) {
    const base = PREFIX + 'r/' + code, all = [];
    for (const url of window.mqtt ? BROKERS : []) {
      const cl = Relay.mq(url), conns = new Map(), kp = Relay.key(code); let chain = Promise.resolve(); all.push(cl);
      cl.on('error', e => console.warn('relay', url, e.message)); cl.on('connect', () => cl.subscribe(base + '/h', { qos: 1 }, e => { if (!e) onUp(); }));
      cl.on('message', (t, b) => { chain = chain.then(async () => {
        const o = await Relay.dec(await kp, b), id = String(o.c); if (!/^[a-z0-9]{6,20}$/.test(id)) return; let c = conns.get(id);
        if (!c) {
          if (o.m !== 'open' || conns.size > 40) return;
          c = Relay.conn(async x => cl.publish(base + '/c/' + id, await Relay.enc(await kp, x), { qos: 1 }), () => conns.delete(id)); c.open = true; conns.set(id, c); c.raw('ok'); onConn(c);
        }
        c.take(o);
      }).catch(() => {}); });
    }
    return () => all.forEach(c => c.end());
  },
  // Convidado: tenta todos os servidores e chama onOpen com cada conexão que o dono confirmar.
  join(code, onOpen) {
    const base = PREFIX + 'r/' + code, stops = [];
    for (const url of window.mqtt ? BROKERS : []) {
      const cl = Relay.mq(url), kp = Relay.key(code), id = Math.random().toString(36).slice(2, 12).padEnd(8, '0'); let chain = Promise.resolve(), asked = 0;
      const c = Relay.conn(async x => cl.publish(base + '/h', await Relay.enc(await kp, { ...x, c: id }), { qos: 1 }), () => cl.end());
      cl.on('error', e => console.warn('relay', url, e.message)); cl.on('connect', () => cl.subscribe(base + '/c/' + id, { qos: 1 }, e => { if (!e && !asked) { asked = 1; c.raw('open'); } }));
      cl.on('message', (t, b) => { chain = chain.then(async () => { const o = await Relay.dec(await kp, b); if (o.m === 'ok' && !c.open && !c.dead) { c.open = true; onOpen(c); } c.take(o); }).catch(() => {}); });
      stops.push(() => { if (!c.used) { if (c.open) c.close(); else { c.dead = true; cl.end(); } } });
    }
    return () => stops.forEach(f => f());
  },
};
