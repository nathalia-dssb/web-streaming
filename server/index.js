import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import WebSocket, { WebSocketServer } from 'ws';

const env = (k, d = '') => process.env[k] ?? d;
const PORT = env('PORT', '8787');
const OWNER_CODE = env('OWNER_CODE');
const GUEST_CODE = env('GUEST_CODE');
const NEKO_URL = env('NEKO_URL', 'http://neko:8080').replace(/\/$/, '');
const NEKO_USER_SECRET = env('NEKO_USER_SECRET');
const NEKO_ADMIN_SECRET = env('NEKO_ADMIN_SECRET');
const NEKO_ORIGIN = env('NEKO_ORIGIN', NEKO_URL);
const GRACE_MS = 90_000;

for (const k of ['OWNER_CODE', 'GUEST_CODE', 'NEKO_USER_SECRET', 'NEKO_ADMIN_SECRET']) {
  if (!process.env[k]) { console.error(`Falta la variable ${k}`); process.exit(1); }
}
if (OWNER_CODE === GUEST_CODE) { console.error('OWNER_CODE y GUEST_CODE deben ser distintos'); process.exit(1); }

const str = (v, n) => String(v ?? '').slice(0, n);
const same = (a, b) => {
  const x = Buffer.from(str(a, 200)), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };

let adminToken = null;
async function nekoLogin(username, password) {
  const r = await fetch(`${NEKO_URL}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!r.ok) throw new Error(`neko login ${r.status}`);
  return r.json();
}
async function nekoAdmin(method, path) {
  for (let i = 0; i < 2; i++) {
    if (!adminToken) adminToken = (await nekoLogin('watchparty-admin', NEKO_ADMIN_SECRET)).token;
    const r = await fetch(`${NEKO_URL}/api${path}`, { method, headers: { Authorization: `Bearer ${adminToken}` } });
    if (r.status !== 401) return r;
    adminToken = null;
  }
}
async function nekoKick(id) {
  if (!id) return;
  try {
    await nekoAdmin('POST', `/sessions/${encodeURIComponent(id)}/disconnect`);
    await nekoAdmin('DELETE', `/sessions/${encodeURIComponent(id)}`);
  } catch (e) { console.warn('no se pudo cerrar la sesión de neko', id, e.message); }
}

const KEYS = { Enter: 0xff0d, Backspace: 0xff08 };
let typist = null;

function typistEnsure() {
  if (typist && (!typist.ws || typist.ws.readyState <= WebSocket.OPEN)) return typist.ready;
  const t = (typist = { ws: null, id: null, host: false, ready: null, releaseT: null });
  t.ready = (async () => {
    const s = await nekoLogin('Watch Party', NEKO_ADMIN_SECRET);
    t.id = s.id;
    const wsUrl = `${NEKO_URL.replace(/^http/, 'ws')}/api/ws?token=${encodeURIComponent(s.token)}`;
    t.ws = new WebSocket(wsUrl, { headers: { Origin: NEKO_ORIGIN } });
    t.ws.on('message', (d) => {
      let m;
      try { m = JSON.parse(d); } catch { return; }
      if (m.event === 'system/heartbeat') t.ws.send(JSON.stringify({ event: 'client/heartbeat' }));
      if (m.event === 'control/host') t.host = m.payload?.host_id === t.id;
    });
    t.ws.on('close', () => { if (typist === t) typist = null; });
    t.ws.on('error', () => {});
    await new Promise((res, rej) => { t.ws.once('open', res); t.ws.once('error', rej); });
  })();
  t.ready.catch(() => { if (typist === t) typist = null; });
  return t.ready;
}

const queue = [];
let draining = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function typistSend(op) {
  const last = queue[queue.length - 1];
  if (op.paste && last?.paste !== undefined) last.paste += op.paste;
  else if (op.key && last?.key === op.key) last.n += op.n;
  else queue.push(op);
  if (!draining) drain();
}

async function drain() {
  draining = true;
  try {
    while (queue.length) {
      try {
        await typistEnsure();
      } catch (e) {
        queue.length = 0;
        return console.warn('teclado remoto: no se pudo conectar a neko', e.message);
      }
      const t = typist;
      if (!t || t.ws.readyState !== WebSocket.OPEN) { queue.length = 0; return; }
      const tx = (event, payload) => t.ws.send(JSON.stringify(payload ? { event, payload } : { event }));
      if (!t.host) { tx('control/request'); t.host = true; await sleep(30); }

      const op = queue.shift();
      if (op.paste !== undefined) {
        tx('control/paste', { text: op.paste });
        await sleep(120);
      } else {
        for (let i = 0; i < op.n; i++) {
          tx('control/keydown', { keysym: op.key });
          tx('control/keyup', { keysym: op.key });
        }
        await sleep(20 + op.n * 5);
      }

      clearTimeout(t.releaseT);
      t.releaseT = setTimeout(() => { if (t.ws.readyState === WebSocket.OPEN) tx('control/release'); t.host = false; }, 2000);
    }
  } finally {
    draining = false;
  }
}

function typistStop() {
  const t = typist;
  typist = null;
  queue.length = 0;
  if (!t) return;
  clearTimeout(t.releaseT);
  try { t.ws?.close(); } catch {}
  nekoKick(t.id);
}

const slots = { owner: null, guest: null };
const waiting = new Map();
const isOpen = () => !!slots.owner;
const other = (m) => (m.role === 'owner' ? slots.guest : slots.owner);

function admit(ws, role, cid, name) {
  let m = slots[role];
  if (m && m.cid === cid) {
    clearTimeout(m.graceT);
    if (m.ws && m.ws !== ws) m.ws.close(1000, 'replaced');
    m.ws = ws;
    m.name = name;
  } else {
    if (m) {
      send(m.ws, { t: 'replaced' });
      m.ws?.close(1000, 'replaced');
      nekoKick(m.nekoId);
      clearTimeout(m.graceT);
    }
    m = slots[role] = { cid, name, role, ws, nekoId: null, graceT: null };
  }
  ws.member = m;
  const o = other(m);
  send(ws, {
    t: 'welcome',
    role,
    peers: o && o.ws ? [{ name: o.name }] : [],
    invite: role === 'owner' ? GUEST_CODE : undefined,
  });
  if (o) send(o.ws, { t: 'peer', on: true, name });
}

function admitWaiting() {
  if (!isOpen() || slots.guest?.ws) return;
  const [ws, w] = waiting.entries().next().value ?? [];
  if (!ws) return;
  waiting.delete(ws);
  admit(ws, 'guest', w.cid, w.name);
}

function closeSession() {
  const { owner, guest } = slots;
  slots.owner = slots.guest = null;
  typistStop();
  for (const m of [owner, guest]) {
    if (!m) continue;
    clearTimeout(m.graceT);
    nekoKick(m.nekoId);
  }
  if (guest?.ws && guest.ws.readyState === 1) {
    guest.ws.member = null;
    send(guest.ws, { t: 'closed' });
    waiting.set(guest.ws, { cid: guest.cid, name: guest.name });
  }
  if (owner?.ws) owner.ws.member = null;
}

function memberGone(m) {
  if (m.role === 'owner') return closeSession();
  if (slots.guest === m) {
    slots.guest = null;
    nekoKick(m.nekoId);
    admitWaiting();
  }
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end(`ok ${isOpen() ? 'abierta' : 'cerrada'}`);
});
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

wss.on('connection', (ws) => {
  ws.alive = true;
  ws.on('pong', () => (ws.alive = true));

  ws.on('message', async (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;

    if (m.t === 'join') {
      if (ws.member || waiting.has(ws)) return;
      const cid = str(m.cid, 40);
      const name = str(m.name, 24).trim() || 'Invitado';
      const role = same(m.code, OWNER_CODE) ? 'owner' : same(m.code, GUEST_CODE) ? 'guest' : null;
      if (!cid || !role) { send(ws, { t: 'denied' }); return ws.close(1000, 'denied'); }

      if (role === 'owner') {
        admit(ws, 'owner', cid, name);
        return admitWaiting();
      }
      const g = slots.guest;
      if (g && g.cid !== cid && g.ws) { send(ws, { t: 'full' }); return ws.close(1000, 'full'); }
      if (!isOpen()) { waiting.set(ws, { cid, name }); return send(ws, { t: 'waiting' }); }
      return admit(ws, 'guest', cid, name);
    }

    const me = ws.member;
    if (!me || me.ws !== ws) return;
    const o = other(me);

    switch (m.t) {
      case 'browser': {
        try {
          const old = me.nekoId;
          const s = await nekoLogin(me.name, me.role === 'owner' ? NEKO_ADMIN_SECRET : NEKO_USER_SECRET);
          if (ws.member !== me) return nekoKick(s.id);
          me.nekoId = s.id;
          if (old) nekoKick(old);
          send(ws, { t: 'browser', token: s.token });
        } catch (e) {
          console.warn('neko login falló', e.message);
          send(ws, { t: 'browser', error: true });
        }
        break;
      }
      case 'type': {
        const text = str(m.text, 1000);
        if (text) typistSend({ paste: text });
        break;
      }
      case 'key': {
        const key = KEYS[m.k];
        const n = Math.min(Math.max(parseInt(m.n, 10) || 1, 1), 100);
        if (key) typistSend({ key, n });
        break;
      }
      case 'close':
        if (me.role === 'owner') closeSession();
        else memberGone(me);
        break;
      case 'chat': {
        const text = str(m.text, 500).trim();
        if (text && o) send(o.ws, { t: 'chat', text, name: me.name });
        break;
      }
    }
  });

  ws.on('close', () => {
    waiting.delete(ws);
    const m = ws.member;
    if (!m || m.ws !== ws) return;
    m.ws = null;
    const o = other(m);
    if (o) send(o.ws, { t: 'peer', on: false, name: m.name });
    m.graceT = setTimeout(() => memberGone(m), GRACE_MS);
  });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 25000);

server.listen(PORT, () => console.log(`Watch Party server en :${PORT}`));
