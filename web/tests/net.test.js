import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';

function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  const log = [];
  const waiting = [];
  ws.on('message', (d) => {
    const m = JSON.parse(d);
    log.push(m);
    for (const w of [...waiting]) if (w.ok(m)) { waiting.splice(waiting.indexOf(w), 1); w.res(m); }
  });
  return {
    ws, log,
    open: new Promise((r) => ws.on('open', r)),
    send: (m) => ws.send(JSON.stringify(m)),
    next: (ok) => new Promise((res, rej) => {
      waiting.push({ ok, res });
      setTimeout(() => rej(new Error('timeout')), 4000).unref();
    }),
  };
}

test('two clients share one authoritative room', async (t) => {
  const srv = await startServer(0);
  t.after(() => srv.close());
  const a = client(srv.port), b = client(srv.port), c = client(srv.port);
  await Promise.all([a.open, b.open, c.open]);

  let w = a.next((m) => m.t === 'joined');
  a.send({ t: 'create', tutorial: false });
  const { code, id } = await w;
  w = b.next((m) => m.t === 'joined');
  b.send({ t: 'join', code: code.toLowerCase() });
  assert.equal((await w).slot, 1);
  w = c.next((m) => m.t === 'error');
  c.send({ t: 'join', code });
  assert.match((await w).msg, /full/);
  w = c.next((m) => m.t === 'error');
  c.send({ t: 'join', code: '0000' });
  assert.match((await w).msg, /not found/);

  w = b.next((m) => m.t === 'snap');
  a.send({ t: 'start' });
  const first = (await w).s.players.find((p) => p.id === id);
  w = b.next((m) => m.t === 'snap' && m.s.players.find((p) => p.id === id).x > first.x + 0.5);
  a.send({ t: 'in', c: Array.from({ length: 20 }, (_, i) => [i + 1, 1, 0, 0]) });
  await w;
  if (!a.log.some((m) => m.ack === 20)) await a.next((m) => m.ack === 20);

  // Garbage must not take the room down.
  a.ws.send('not json'); a.ws.send('null'); a.send({ t: 'in', c: [null, ['x'], [21, 'NaN', null, 'z']] });
  w = b.next((m) => m.t === 'snap' && m.s.players.length === 1);
  a.ws.close();
  await w;
});

test('static files are served and paths cannot escape', async (t) => {
  const srv = await startServer(0);
  t.after(() => srv.close());
  const get = async (p) => (await fetch(`http://localhost:${srv.port}${p}`)).status;
  for (const p of ['/', '/shared/sim.js', '/models/chef_player.glb', '/three/build/three.module.js']) assert.equal(await get(p), 200, p);
  for (const p of ['/shared/..%2fserver.js', '/shared/..%2f..%2f.git%2fconfig', '/nope.js', '/%']) assert.notEqual(await get(p), 200, p);
});
