// Static files + authoritative co-op rooms. Run: npm start  (PORT env var, default 8080)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { Sim, DT, MAX_PLAYERS } from './shared/sim.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MOUNTS = [
  ['/shared/', path.join(HERE, 'shared')],
  ['/three/', path.join(HERE, 'node_modules/three')],
  ['/models/', path.join(HERE, '../assets/models')], // same .glb files the Godot build uses
  ['/', path.join(HERE, 'public')],
];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml',
};
const MAX_ROOMS = 200;
const SNAP_EVERY = 3; // ticks -> 20 snapshots per second
const EMPTY_ROOM_MS = 60_000;

async function serveFile(req, res) {
  let url;
  try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (url === '/') url = '/index.html';
  const [prefix, root] = MOUNTS.find(([p]) => url.startsWith(p));
  const file = path.resolve(root, url.slice(prefix.length));
  const type = TYPES[path.extname(file)];
  if (!file.startsWith(root + path.sep) || !type) { res.writeHead(404).end('Not found'); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}

const rooms = new Map();
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };

function newCode() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let c;
  do c = Array.from({ length: 4 }, () => abc[Math.floor(Math.random() * abc.length)]).join(''); while (rooms.has(c));
  return c;
}

class Room {
  constructor(tutorial) {
    this.code = newCode();
    this.sim = new Sim({ tutorial });
    this.clients = new Map(); // ws -> { id, queue, ack }
    this.started = false;
    this.nextPid = 1;
    this.emptySince = 0;
    this.last = performance.now();
    this.acc = 0;
  }
  join(ws) {
    const id = `p${this.nextPid++}`;
    const p = this.sim.addPlayer(id);
    if (!p) return false;
    this.clients.set(ws, { id, slot: p.slot, queue: [], ack: 0 });
    this.emptySince = 0;
    send(ws, { t: 'joined', code: this.code, id, slot: p.slot });
    this.lobby();
    return true;
  }
  leave(ws) {
    const c = this.clients.get(ws);
    if (!c) return;
    this.sim.removePlayer(c.id);
    this.clients.delete(ws);
    if (!this.clients.size) this.emptySince = performance.now();
    this.lobby();
  }
  lobby() {
    const m = { t: 'lobby', slots: [...this.clients.values()].map((c) => c.slot), started: this.started };
    for (const ws of this.clients.keys()) send(ws, m);
  }
  update(now) {
    this.acc = Math.min(this.acc + (now - this.last) / 1000, 0.25);
    this.last = now;
    if (!this.started || !this.clients.size) { this.acc = 0; return; }
    while (this.acc >= DT) {
      this.acc -= DT;
      for (const c of this.clients.values()) {
        // One command per tick; drain a little faster when a burst arrives after lag.
        let n = c.queue.length > 6 ? 2 : 1;
        while (n-- && c.queue.length) {
          const [seq, mx, mz, act] = c.queue.shift();
          c.ack = seq;
          this.sim.command(c.id, mx, mz, act);
        }
      }
      this.sim.step();
      if (this.sim.tick % SNAP_EVERY === 0) this.broadcast();
    }
  }
  broadcast() {
    const s = JSON.stringify(this.sim.snapshot());
    const e = JSON.stringify(this.sim.takeEvents());
    for (const [ws, c] of this.clients) {
      if (ws.readyState === 1 && ws.bufferedAmount < 256_000) ws.send(`{"t":"snap","ack":${c.ack},"e":${e},"s":${s}}`);
    }
  }
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, -1), 1) : 0);

function onMessage(ws, raw) {
  let m;
  try { m = JSON.parse(raw); } catch { return; }
  if (!m || typeof m !== 'object') return;
  const room = ws.room;
  if (m.t === 'create' && !room) {
    if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', msg: 'Server is full, try again later.' });
    const r = new Room(m.tutorial !== false);
    rooms.set(r.code, r);
    ws.room = r;
    r.join(ws);
  } else if (m.t === 'join' && !room) {
    const r = rooms.get(String(m.code || '').toUpperCase());
    if (!r) return send(ws, { t: 'error', msg: 'Room not found. Check the code.' });
    if (!r.join(ws)) return send(ws, { t: 'error', msg: `Room is full (${MAX_PLAYERS} players).` });
    ws.room = r;
  } else if (m.t === 'start' && room && !room.started) {
    room.started = true;
    room.lobby();
  } else if (m.t === 'next' && room) {
    room.sim.nextNight();
  } else if (m.t === 'in' && room && room.started && Array.isArray(m.c)) {
    const c = room.clients.get(ws);
    for (const cmd of m.c.slice(0, 30)) {
      if (!Array.isArray(cmd) || !Number.isSafeInteger(cmd[0]) || c.queue.length >= 60) continue;
      c.queue.push([cmd[0], num(cmd[1]), num(cmd[2]), cmd[3] & 7]);
    }
  } else if (m.t === 'ping') send(ws, { t: 'pong', at: Number(m.at) || 0 });
}

export function startServer(port = 8080) {
  const server = http.createServer(serveFile);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8192 });
  wss.on('connection', (ws) => {
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('message', (d) => onMessage(ws, d));
    ws.on('error', () => {});
    ws.on('close', () => ws.room?.leave(ws));
  });
  const loop = setInterval(() => {
    const now = performance.now();
    for (const [code, r] of rooms) {
      r.update(now);
      if (r.emptySince && now - r.emptySince > EMPTY_ROOM_MS) rooms.delete(code);
    }
  }, 8);
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, 15_000);
  server.on('close', () => { clearInterval(loop); clearInterval(beat); });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, () => ok({
      port: server.address().port,
      close: () => { for (const ws of wss.clients) ws.terminate(); wss.close(); server.close(); },
    }));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { port } = await startServer(Number(process.env.PORT) || 8080);
  console.log(`Bite & Hide: http://localhost:${port}`);
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list) if (a.family === 'IPv4' && !a.internal) console.log(`  same network: http://${a.address}:${port}`);
  }
}
