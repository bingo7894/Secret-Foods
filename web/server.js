// Serves dist/ and runs the authoritative co-op rooms. Run: npm start  (PORT env var, default 8080)
// `node server.js --dev` rebuilds dist/ every time the page is loaded.
import http from 'node:http';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { WebSocketServer } from 'ws';
import { Sim, DT, ACT_MASK, MAX_PLAYERS } from './shared/sim.js';
import { clampLevel } from './shared/levels.js';
import { validGear, validKit } from './shared/gear.js';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};
const MAX_ROOMS = 200;
const SNAP_EVERY = 3; // ticks -> 20 snapshots per second
const EMPTY_ROOM_MS = 60_000;

/** Every servable file, compressed once and kept in memory. Nothing else on disk can be reached. */
let files = new Map();
async function loadFiles(rebuild) {
  if (rebuild || !existsSync(path.join(DIST, 'index.html'))) await (await import('./build.mjs')).build({ minify: !rebuild });
  const next = new Map();
  for (const name of await readdir(DIST)) {
    const body = await readFile(path.join(DIST, name)), type = TYPES[path.extname(name)];
    const text = /html|css|js|svg|webmanifest/.test(path.extname(name));
    next.set(`/${name}`, {
      type, body,
      gzip: text && gzipSync(body),
      br: text && !rebuild && brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 10 } }),
      // Names carry a content hash, so only the page itself ever needs to be checked again.
      cache: /-[A-Z0-9]{8}\.\w+$/.test(name) ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
  }
  files = next;
}

/** The address of this computer for phones on the same network, without the adapters of virtual machines. */
function lanAddress() {
  for (const [name, list] of Object.entries(networkInterfaces())) {
    if (/vethernet|wsl|docker|virtual|vmware|hyper-v|vpn|tailscale|zerotier/i.test(name)) continue;
    const a = list.find((q) => q.family === 'IPv4' && !q.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(q.address));
    if (a) return a.address;
  }
  return '';
}

const DEV = process.argv.includes('--dev');
let rebuilding = null; // pages opened at the same moment share one rebuild
async function serveFile(req, res) {
  let url;
  try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  // Lets the page find out whether online rooms exist here, also from another host (see COOP_SERVER in build.mjs).
  if (url === '/online') {
    const [, host, port = '80'] = /^(localhost|127\.0\.0\.1|\[::1\])(?::(\d+))?$/.exec(req.headers.host || '') || [], lan = host && lanAddress(); // an invite with "localhost" in it opens on no other device
    res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' }).end(JSON.stringify({ rooms: true, ...(lan && { lan: `http://${lan}:${port}` }) }));
    return;
  }
  if (url === '/') url = '/index.html';
  if (DEV && url === '/index.html') {
    try { await (rebuilding ??= loadFiles(true).finally(() => { rebuilding = null; })); } catch (e) { res.writeHead(500, { 'content-type': 'text/plain' }).end(String(e.message)); return; }
  }
  const f = files.get(url);
  if (!f?.type) { res.writeHead(404).end('Not found'); return; }
  const ok = req.headers['accept-encoding'] || '', enc = f.br && /\bbr\b/.test(ok) ? 'br' : f.gzip && /\bgzip\b/.test(ok) ? 'gzip' : '';
  const body = enc ? f[enc === 'br' ? 'br' : 'gzip'] : f.body;
  res.writeHead(200, {
    'content-type': f.type, 'content-length': body.length, 'cache-control': f.cache, vary: 'accept-encoding',
    'x-content-type-options': 'nosniff', ...(enc && { 'content-encoding': enc }),
  }).end(req.method === 'HEAD' ? undefined : body);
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
  constructor(level, learned) {
    this.code = newCode();
    this.sim = new Sim({ level, learned });
    this.clients = new Map(); // ws -> { id, bag, queue, ack }
    this.started = false;
    this.nextPid = 1;
    this.emptySince = 0;
    this.last = performance.now();
    this.acc = 0;
  }
  join(ws, gear, kit) {
    const id = `p${this.nextPid++}`;
    const p = this.sim.addPlayer(id);
    if (!p) return false;
    this.clients.set(ws, { id, slot: p.slot, bag: { who: id, gear: validGear(gear), kit: validKit(kit) }, queue: [], ack: 0 });
    this.shareBags();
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
    this.shareBags();
    if (!this.clients.size) this.emptySince = performance.now();
    this.lobby();
  }
  /** Everybody uses the tools that any of them owns. The sim takes from these bags whatever is used up, and tells the page of the owner. */
  shareBags() { this.sim.setBags([...this.clients.values()].map((c) => c.bag)); }
  lobby() {
    const m = { t: 'lobby', slots: [...this.clients.values()].map((c) => c.slot), started: this.started, level: this.sim.level };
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
    const learned = Array.isArray(m.learned) ? m.learned.slice(0, 40).filter((l) => typeof l === 'string' && l.length < 12) : [];
    const r = new Room(clampLevel(m.level), learned);
    r.sim.tellRobot(m.bot);
    rooms.set(r.code, r);
    ws.room = r;
    r.join(ws, m.gear, m.kit);
  } else if (m.t === 'join' && !room) {
    const r = rooms.get(String(m.code || '').toUpperCase());
    if (!r) return send(ws, { t: 'error', msg: 'Room not found. Check the code.' });
    if (!r.join(ws, m.gear, m.kit)) return send(ws, { t: 'error', msg: `Room is full (${MAX_PLAYERS} players).` });
    ws.room = r;
  } else if (m.t === 'start' && room && !room.started) {
    room.started = true;
    room.lobby();
  } else if (m.t === 'go' && room?.started) room.sim.begin();
  else if (m.t === 'skip' && room?.started) room.sim.skipLessons();
  else if (m.t === 'bot' && room?.started) room.sim.tellRobot(m.what);
  else if (m.t === 'next' && room) {
    room.sim.advance(m.retry === true, m.shop === true);
  } else if (m.t === 'in' && room && room.started && Array.isArray(m.c)) {
    const c = room.clients.get(ws);
    for (const cmd of m.c.slice(0, 30)) {
      if (!Array.isArray(cmd) || !Number.isSafeInteger(cmd[0]) || c.queue.length >= 60) continue;
      c.queue.push([cmd[0], num(cmd[1]), num(cmd[2]), cmd[3] & ACT_MASK]);
    }
  } else if (m.t === 'gear' && room) {
    const c = room.clients.get(ws);
    c.bag = { who: c.id, gear: validGear(m.gear), kit: validKit(m.kit) };
    room.shareBags();
  } else if (m.t === 'ping') send(ws, { t: 'pong', at: Number(m.at) || 0 });
}

export async function startServer(port = 8080) {
  await loadFiles(DEV);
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
      port: server.address().port, rooms,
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
