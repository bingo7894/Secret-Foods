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
  a.send({ t: 'create', level: 9, learned: ['belt', 7, null], gear: ['cart'] });
  const { code, id } = await w;
  w = b.next((m) => m.t === 'joined');
  b.send({ t: 'join', code: code.toLowerCase(), gear: ['mop', 'nope', 3] });
  assert.equal((await w).slot, 1);
  w = c.next((m) => m.t === 'error');
  c.send({ t: 'join', code });
  assert.match((await w).msg, /full/);
  w = c.next((m) => m.t === 'error');
  c.send({ t: 'join', code: '0000' });
  assert.match((await w).msg, /not found/);

  w = b.next((m) => m.t === 'snap');
  a.send({ t: 'start' });
  const card = (await w).s; // the opening card: everybody waits
  assert.deepEqual([card.state, card.level, card.lesson, card.gear, card.cart], ['ready', 9, '', ['mop', 'cart'], 0]); // both use what either one owns
  const first = card.players.find((p) => p.id === id);
  w = a.next((m) => m.t === 'snap' && m.s.state === 'prep');
  b.send({ t: 'go' }); // either chef can close the card
  await w;
  w = b.next((m) => m.t === 'snap' && m.s.players.find((p) => p.id === id).x > first.x + 0.5);
  a.send({ t: 'in', c: Array.from({ length: 20 }, (_, i) => [i + 1, 1, 0, 0]) });
  await w;
  if (!a.log.some((m) => m.ack === 20)) await a.next((m) => m.ack === 20);

  // A knife that is held up is seen by the other chef, and goes down again.
  const charge = (m) => m.s.players.find((p) => p.id === id).charge;
  w = b.next((m) => m.t === 'snap' && charge(m) === 1);
  for (const from of [21, 46]) a.send({ t: 'in', c: Array.from({ length: 25 }, (_, i) => [from + i, 0, 0, from + i === 21 ? 10 : 8]) });
  await w;
  w = b.next((m) => m.t === 'snap' && charge(m) === 0);
  a.send({ t: 'in', c: [[71, 0, 0, 0]] });
  await w;

  // Garbage must not take the room down.
  a.ws.send('not json'); a.ws.send('null'); a.send({ t: 'in', c: [null, ['x'], [72, 'NaN', null, 'z']] });
  w = b.next((m) => m.t === 'snap' && m.s.players.length === 1);
  a.ws.close();
  await w;
});

test('online lessons: taught to a new chef, skipped for both, and bad levels are corrected', async (t) => {
  const srv = await startServer(0);
  t.after(() => srv.close());
  const a = client(srv.port), b = client(srv.port);
  await Promise.all([a.open, b.open]);
  a.send({ t: 'create', level: 'x', learned: 'nope' });
  b.send({ t: 'create', level: 999 });
  assert.equal((await b.next((m) => m.t === 'lobby')).level, 10);
  let w = a.next((m) => m.t === 'snap');
  a.send({ t: 'start' });
  const { s } = await w;
  assert.deepEqual([s.level, s.lesson, s.steps], [1, '', 8]);
  w = a.next((m) => m.t === 'snap' && m.s.state === 'prep' && !m.s.lesson && m.e.some((e) => e.t === 'l'));
  a.send({ t: 'go' });
  a.send({ t: 'skip' });
  await w;
  a.send({ t: 'next', retry: true }); // ignored in the middle of a shift
  assert.equal((await a.next((m) => m.t === 'snap')).s.state, 'prep');
});

test('the night shop online: each page pays for its own chef, everybody shares, and the door opens when both are ready', async (t) => {
  const srv = await startServer(0);
  t.after(() => srv.close());
  const a = client(srv.port), b = client(srv.port);
  await Promise.all([a.open, b.open]);
  let w = a.next((m) => m.t === 'joined');
  a.send({ t: 'create', level: 1, learned: ['chop', 'salad', 'open', 'serve', 'knife', 'grind', 'clean', 'burger'], kit: { cake: 2, coffee: 1, junk: 4 } });
  const { code, id } = await w, { sim } = srv.rooms.get(code);
  w = b.next((m) => m.t === 'joined');
  b.send({ t: 'join', code, kit: { cake: 9, smoke: 1 } });
  const other = (await w).id;
  w = b.next((m) => m.t === 'snap');
  a.send({ t: 'start' });
  assert.deepEqual((await w).s.shelf, { cake: 5, smoke: 1 }); // more than three do not fit into a bag

  // Treats are used up when the shift begins, and only the page of their owner has to count.
  w = b.next((m) => m.t === 'snap' && m.e.some((e) => e.t === 'u'));
  b.send({ t: 'go' });
  const used = await w;
  assert.deepEqual([used.e.filter((e) => e.t === 'u'), used.s.extras], [[{ t: 'u', who: id, id: 'coffee' }], ['coffee']]);

  sim.cash = 300;
  sim.finish(false);
  w = a.next((m) => m.t === 'snap' && m.s.state === 'shop');
  b.send({ t: 'next', shop: true });
  assert.equal((await w).s.goTo, 2);
  const stand = sim.map.stands.find((s) => s.id === 'mop'), press = (c, n) => c.send({ t: 'in', c: [[n, 0, 0, 1]] });
  Object.assign(sim.players.get(id), { x: stand.x, z: stand.z + 0.8, r: Math.PI });
  w = b.next((m) => m.t === 'snap' && m.e.some((e) => e.t === 'b'));
  press(a, 1);
  assert.deepEqual((await w).e.find((e) => e.t === 'b'), { t: 'b', who: id, id: 'mop' });
  w = b.next((m) => m.t === 'snap' && m.e.some((e) => e.text === 'TURBO MOP!')); // both see what was bought
  a.send({ t: 'gear', gear: ['mop'], kit: { cake: 2 } });
  await w;

  for (const who of [id, other]) Object.assign(sim.players.get(who), { x: sim.map.exit.x - 0.4, z: sim.map.exit.z, r: Math.PI / 2 });
  w = a.next((m) => m.t === 'snap' && m.s.players.some((p) => p.ready));
  press(b, 1);
  assert.equal((await w).s.state, 'shop');
  w = b.next((m) => m.t === 'snap' && m.s.state === 'ready');
  press(a, 2);
  const { s } = await w;
  assert.deepEqual([s.level, s.gear, s.shelf], [2, ['mop'], { cake: 5, smoke: 1 }]);
});

test('static files are served and paths cannot escape', async (t) => {
  const srv = await startServer(0);
  t.after(() => srv.close());
  const at = (p) => `http://localhost:${srv.port}${p}`, get = async (p) => (await fetch(at(p))).status;
  const page = await (await fetch(at('/'))).text();
  const links = [...page.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.some((l) => l.endsWith('.js')) && links.some((l) => l.endsWith('.css')) && links.some((l) => l.endsWith('.bin')));
  for (const l of links) {
    assert.ok(!/^(\/|https?:)/.test(l), `${l} must be relative so dist/ works in any folder`);
    assert.equal(await get(`/${l}`), 200, l);
  }
  const js = await fetch(at(`/${links.find((l) => l.endsWith('.js'))}`));
  assert.match(js.headers.get('cache-control'), /immutable/);
  assert.ok(js.headers.get('content-encoding'));
  assert.deepEqual(await (await fetch(at('/online'))).json(), { rooms: true });
  for (const p of ['/..%2fserver.js', '/..%2f..%2f.git%2fconfig', '/server.js', '/nope.js', '/%']) assert.notEqual(await get(p), 200, p);
});
