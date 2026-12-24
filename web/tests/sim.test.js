import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, S, K, ACT, BOAR, DEER, OCTO, SPECIES, DT, BURN_TIME, handTarget } from '../shared/sim.js';
import { Nav } from '../shared/world.js';

/** A running level with nobody inside yet. */
function setup({ level = 5, ...opts } = {}) {
  const sim = new Sim({ rng: () => 0.5, lessons: false, level, ...opts });
  const p = sim.addPlayer('a');
  sim.begin();
  sim.spawnTimer = 999;
  return { sim, p, map: sim.map };
}
const run = (sim, sec) => { for (let i = 0; i < Math.round(sec / DT); i++) sim.step(); };
const at = (p, x, z, fx = 0, fz = 1) => Object.assign(p, { x, z, fx, fz, cd: 0, down: 0 });
const press = (sim, p, act) => { p.cd = 0; sim.command(p.id, 0, 0, act); };
const navs = new Map();
/** Put the chef on a free spot within reach of something, with no wall in between. */
function stand(sim, p, o, reach = 1.2) {
  const { map } = sim, nav = navs.get(map) || navs.set(map, new Nav(map.solid, 0.31)).get(map);
  for (const d of [0.8, 0.9, 1, 1.1, reach]) for (const [x, z] of [[0, d], [d, 0], [-d, 0], [0, -d]]) {
    if (nav.free(o.x + x, o.z + z) && !map.wallBetween(o.x + x, o.z + z, o.x, o.z)) return at(p, o.x + x, o.z + z, -Math.sign(x), -Math.sign(z));
  }
  throw new Error(`no room beside ${JSON.stringify(o)}`);
}
const station = (sim, kind) => sim.stations[sim.map.station(kind)];
const use = (sim, p, kind) => { stand(sim, p, station(sim, kind)); press(sim, p, ACT.INTERACT); };
function seat(sim, sp = BOAR, table = 1, opts = {}) {
  const c = sim.spawnCustomer(sp, table, opts);
  c.way = [];
  sim.arrived(c);
  c.routine = 999;
  return c;
}
function inRestroom(sim, sp = BOAR, table = 0) {
  const c = sim.spawnCustomer(sp, table), { spots: [q], fx, fz } = sim.map.restroom;
  return Object.assign(c, q, { st: S.IN_RESTROOM, where: 'restroom', way: [], secluded: 99, fx, fz });
}
function knockOut(sim, p, sp = BOAR) {
  const c = inRestroom(sim, sp);
  at(p, c.x, c.z - 0.6);
  press(sim, p, ACT.BONK);
  return c;
}

test('guests order the dish of their own species, in the order the level asks for', () => {
  for (const level of [1, 2, 6]) {
    const { sim } = setup({ level });
    for (const sp of [...sim.cfg.mix, ...sim.cfg.mix]) {
      sim.customers = [];
      sim.arrive();
      assert.equal(sim.customers[0].sp, sp);
      assert.equal(sim.customers[0].dish, SPECIES[sp].dish);
    }
  }
});

test('full loop: bonk, mop, burn, hide, retrieve, process, chop, grill, serve', () => {
  const { sim, p } = setup();
  knockOut(sim, p);
  assert.equal(sim.customers.length, 0);
  assert.equal(sim.evidenceCount(), 3);
  press(sim, p, ACT.BONK);
  press(sim, p, ACT.BONK);
  assert.equal(sim.goos.length, 0);
  assert.equal(sim.evidenceCount(), 2);

  // Drag, then hide: exactly one less evidence; retrieve: exactly one more.
  press(sim, p, ACT.INTERACT);
  assert.ok(p.drag);
  const before = sim.evidenceCount();
  stand(sim, p, sim.hides[0]);
  press(sim, p, ACT.INTERACT);
  assert.equal(p.drag, null);
  assert.equal(sim.evidenceCount(), before - 1);
  press(sim, p, ACT.INTERACT);
  assert.ok(p.drag);
  assert.equal(sim.evidenceCount(), before);

  // Processor. A boar is worth two pieces, and it stays busy until both are out.
  const proc = station(sim, 'processor');
  use(sim, p, 'processor');
  assert.equal(p.drag, null);
  assert.equal(sim.bodies.length, 0);
  run(sim, 2.3);
  assert.equal(proc.item.k, K.RAW_BOAR);
  press(sim, p, ACT.INTERACT);
  assert.equal(p.held.k, K.RAW_BOAR);
  assert.equal(proc.item.k, K.RAW_BOAR);
  const q = sim.addPlayer('b'), extra = { id: 999, sp: DEER, x: 0, z: 0, r: 0, hidden: false, by: 'b' };
  sim.bodies.push(extra);
  q.drag = extra;
  use(sim, q, 'processor');
  assert.equal(q.drag, extra);
  proc.item = null;
  press(sim, q, ACT.INTERACT);
  assert.equal(q.drag, null);
  sim.removePlayer('b');

  stand(sim, p, station(sim, 'chop')); // place, chop, take
  for (let i = 0; i < 3; i++) press(sim, p, ACT.INTERACT);
  assert.equal(p.held.k, K.PREPPED_BOAR);
  use(sim, p, 'grill');
  run(sim, 3.6);
  press(sim, p, ACT.INTERACT);
  assert.equal(p.held.k, K.BOAR_STEAK);
  const diner = seat(sim);
  Object.assign(p, sim.approach(diner));
  press(sim, p, ACT.INTERACT);
  assert.equal(sim.cash, 80); // $60 and a fast tip

  p.held = sim.items.find((i) => i.k === K.BOAR_CAP);
  sim.items = [];
  sim.suspicion = 50;
  use(sim, p, 'incinerator');
  assert.equal(sim.suspicion, 40);
  assert.equal(sim.evidenceCount(), 0);
});

test('octo: two puddles, no loose item, cooks into takoyaki for $85 plus tip', () => {
  const { sim, p } = setup();
  knockOut(sim, p, OCTO);
  assert.equal(sim.goos.length, 2);
  assert.equal(sim.items.length, 0);
  for (let i = 0; i < 4; i++) press(sim, p, ACT.BONK);
  assert.equal(sim.goos.length, 0);
  const grill = station(sim, 'grill');
  grill.item = sim.makeItem(K.PREPPED_OCTO);
  run(sim, 3.6);
  assert.equal(grill.item.k, K.TAKOYAKI);
  const diner = seat(sim, OCTO);
  p.held = sim.makeItem(K.TAKOYAKI);
  Object.assign(p, sim.approach(diner));
  press(sim, p, ACT.INTERACT);
  assert.equal(sim.cash, 105);
});

test('hidden bodies wake up; a snooze bonk works once and only while the spot shakes', () => {
  for (const hide of [0, 1]) {
    const { sim, p } = setup();
    knockOut(sim, p);
    sim.goos = []; sim.items = [];
    press(sim, p, ACT.INTERACT);
    const spot = sim.hides[hide];
    stand(sim, p, spot, 1.5);
    press(sim, p, ACT.INTERACT);
    const b = spot.body;
    assert.equal(b.wake, 27.5);

    // Taking it out pauses the clock; hiding it again does not reset it.
    run(sim, 10);
    press(sim, p, ACT.INTERACT);
    const left = b.wake;
    run(sim, 3);
    assert.equal(b.wake, left);
    press(sim, p, ACT.INTERACT);
    assert.equal(b.wake, left);

    press(sim, p, ACT.BONK);
    assert.equal(b.snoozed, false);
    run(sim, left - 4);
    press(sim, p, ACT.BONK);
    assert.ok(b.snoozed && b.wake > 18);
    run(sim, 15);
    press(sim, p, ACT.BONK);
    assert.ok(b.wake < 5);
    run(sim, 5);
    assert.equal(spot.body, null);
    assert.equal(sim.bodies.length, 0);
    assert.equal(sim.customers[0].st, S.PANIC);
    run(sim, 7);
    assert.equal(sim.customers.length, 0, `stuck after waking in the ${spot.name}`);
    assert.equal(sim.floor, 15);
  }
});

test('a witness is shocked for a moment, a tossed item stuns them for 2 seconds', () => {
  const { sim, p } = setup();
  const c = sim.spawnCustomer(BOAR, 1);
  Object.assign(c, { x: -3.15, z: 3.2, st: S.ENTERING });
  sim.panic(c, 'TEST');
  run(sim, 0.8);
  assert.equal(c.x, -3.15);
  p.held = sim.makeItem(K.RAW_BOAR);
  at(p, -4.6, 3.2, 1, 0);
  press(sim, p, ACT.TOSS);
  run(sim, 0.4);
  assert.ok(c.stun > 0);
  const x = c.x;
  run(sim, 1.2);
  assert.equal(c.x, x);
  run(sim, 5);
  assert.equal(sim.customers.length, 0);
});

test('dishes left on the grill burn', () => {
  const { sim } = setup(), grill = station(sim, 'grill');
  grill.item = sim.makeItem(K.PREPPED_DEER);
  run(sim, 3.6);
  assert.equal(grill.item.k, K.DEER_BURGER);
  run(sim, BURN_TIME);
  assert.equal(grill.item.k, K.BURNT);
});

test('walls block vision; a witnessed bonk costs 18 and causes panic', () => {
  const { sim, p } = setup();
  const w = seat(sim, DEER);
  Object.assign(w, { x: -3, z: 0, fx: -0.5, fz: -0.86 });
  assert.equal(sim.canSee(w, { x: -3.2, z: -2 }), false);
  Object.assign(w, { x: -4.85, z: -1.3, fx: 0, fz: -1 });
  const c = inRestroom(sim);
  at(p, c.x, c.z - 0.55);
  press(sim, p, ACT.BONK);
  assert.equal(sim.suspicion, 18);
  assert.equal(w.st, S.PANIC);
});

test('evidence must stay in sight for a while before a guest panics', () => {
  const { sim } = setup();
  const c = seat(sim), goo = { id: 900, sp: BOAR, x: c.x - 1.5, z: c.z, scrub: 0 };
  sim.goos.push(goo);
  run(sim, sim.cfg.notice - 0.3);
  assert.equal(c.st, S.SEATED);
  assert.ok(sim.snapshot().customers[0].huh > 0.4);
  sim.goos = [];
  run(sim, 2);
  assert.equal(c.notice, 0);
  sim.goos.push(goo);
  run(sim, sim.cfg.notice + 0.3);
  assert.equal(c.st, S.PANIC);
});

test('nothing can be reached through a wall', () => {
  const { sim, p, map } = setup({ level: 6 });
  // The chute (restroom) and the processor (prep) stand back to back with a wall between them.
  const body = { id: 900, sp: BOAR, x: -3.3, z: -2.4, r: 0, hidden: false, by: 0 };
  sim.bodies.push(body);
  at(p, -2.35, -2.4);
  assert.ok(map.wallBetween(p.x, p.z, body.x, body.z));
  assert.equal(handTarget(p, map, sim), null);
  press(sim, p, ACT.INTERACT);
  assert.equal(p.drag, null);
  at(p, -3.3, -1.8);
  press(sim, p, ACT.INTERACT);
  assert.equal(p.drag, body);
});

test('whatever is dropped against a wall can be picked up again', () => {
  for (const level of [3, 5, 8, 10]) {
    const { sim, p, map } = setup({ level }), nav = new Nav(map.solid, 0.301);
    let n = 0;
    for (let x = -6.4; x < 6.4; x += 0.13) for (let z = -4.4; z < 4.2; z += 0.13) {
      if (!nav.free(x, z) || nav.free(x, z, 0.4)) continue; // only spots right against something
      for (const [fx, fz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (map.onBelt({ x, z })) continue;
        n++;
        at(p, x, z, fx, fz);
        const b = { id: 900, sp: BOAR, x, z, r: 0, hidden: false, by: 'a' };
        sim.bodies = [b];
        p.drag = b;
        sim.dropBody(p);
        assert.equal(handTarget(p, map, { ...sim, wet: 1, hides: [] })?.o, b, `level ${level}: body lost at ${x},${z}`);
        sim.bodies = [];
        const cap = p.held = sim.makeItem(K.BOAR_CAP);
        sim.items = [];
        sim.dropHeld(p);
        assert.ok(!map.wallBetween(p.x, p.z, cap.x, cap.z) && Math.hypot(cap.x - p.x, cap.z - p.z) < 1.45, `level ${level}: cap lost at ${x},${z}`);
      }
    }
    assert.ok(n > 500);
  }
});

test('empty hands take a body first, otherwise whatever is closest', () => {
  const { sim, p } = setup();
  const spot = sim.hides[0], b = { id: 900, sp: BOAR, x: spot.x, z: spot.z, r: 0, hidden: true, by: 0, wake: 20, wakeMax: 27, snoozed: false };
  spot.body = b;
  sim.bodies.push(b);
  stand(sim, p, spot);
  const cap = Object.assign(sim.makeItem(K.BOAR_CAP), { x: p.x + 0.2, z: p.z + 0.1 });
  sim.items.push(cap);
  press(sim, p, ACT.INTERACT);
  assert.equal(p.held, cap); // not the body in the stall
  p.held = null;
  press(sim, p, ACT.INTERACT);
  assert.equal(p.drag, b);
});

test('tools: soda lures to the restroom, wet sign turns guests back, radio lures boars', () => {
  const { sim, p } = setup({ level: 10 });
  const c = seat(sim), d = seat(sim, DEER, 2);
  p.held = sim.makeItem(K.SODA);
  Object.assign(p, sim.approach(c));
  press(sim, p, ACT.INTERACT);
  assert.equal(c.st, S.GOING_RESTROOM);
  stand(sim, p, sim.map.sign.dock);
  press(sim, p, ACT.INTERACT);
  assert.ok(sim.wet > 8);
  run(sim, 5);
  assert.notEqual(c.st, S.IN_RESTROOM);
  c.routine = 99;
  run(sim, 5);
  assert.equal(c.st, S.SEATED);
  stand(sim, p, sim.map.radio);
  press(sim, p, ACT.INTERACT);
  assert.equal(c.st, S.GOING_SMOKING);
  assert.equal(d.st, S.SEATED);
});

test('breaks: one guest per place, and nobody gets up right after a bonk', () => {
  const { sim, p } = setup({ level: 3 });
  const [a, b] = [seat(sim, BOAR, 0), seat(sim, DEER, 1)];
  a.routine = b.routine = 0;
  run(sim, 0.1);
  assert.equal([a, b].filter((c) => c.st === S.GOING_RESTROOM).length, 1);
  assert.equal(sim.crowd('restroom').length, 1);

  const calm = setup({ level: 3 }), guest = seat(calm.sim, BOAR, 1);
  guest.routine = 1;
  knockOut(calm.sim, calm.p);
  assert.equal(guest.routine, calm.sim.cfg.lull);
  assert.ok(p);
});

test('couples: the one left behind goes looking once, and the wet sign stops them', () => {
  for (const blocked of [false, true]) {
    const { sim } = setup({ level: 7 });
    const a = seat(sim, BOAR, 0), b = seat(sim, OCTO, 0, { seat: 1 });
    a.pair = b.id;
    b.pair = a.id;
    b.where = 'restroom';
    run(sim, 0.1);
    sim.removeCustomer(b); // bonked and long gone
    run(sim, 19);
    assert.equal(a.st, S.SEATED);
    run(sim, 1.5);
    assert.equal(a.st, S.SEARCHING);
    if (blocked) sim.wet = 9;
    let looked = false;
    for (let i = 0; i < 20 / DT && a.st !== S.SEATED; i++) { sim.step(); looked ||= a.st === S.LOOKING; }
    assert.equal(a.st, S.SEATED);
    assert.equal(looked, !blocked);
    assert.equal(sim.suspicion > 0, !blocked);
    run(sim, 30);
    assert.notEqual(a.st, S.SEARCHING); // gives up after one try
  }
});

test('couples: nobody goes looking right after a bonk, there is time to clean up first', () => {
  const { sim, p } = setup({ level: 7 }), a = seat(sim, BOAR, 0);
  Object.assign(a, { pair: 999, whereMate: 'restroom', alone: 19.9 });
  knockOut(sim, p);
  run(sim, 5);
  assert.equal(a.st, S.SEATED);
  assert.ok(a.alone < 20 - sim.cfg.lull + 5.2);
});

test('spitters: at most two puddles, no evidence, slows chefs until wiped', () => {
  const { sim, p } = setup({ level: 8 });
  const c = seat(sim, BOAR, 1, { rude: 'spit' });
  let n = 0;
  sim.rng = () => ((n += 0.37) % 1);
  run(sim, 50);
  assert.equal(sim.splats.length, 2);
  assert.equal(sim.evidenceCount(), 0);
  sim.customers = [];
  const far = (q) => { at(p, q.x, q.z); for (let i = 0; i < 6; i++) sim.command('a', 1, 0); return p.x - q.x; };
  const spit = sim.splats[0], slow = far(spit);
  assert.ok(slow > 0);
  at(p, spit.x, spit.z);
  press(sim, p, ACT.BONK);
  assert.equal(sim.splats.length, 1);
  sim.splats = [];
  assert.ok(far(spit) > slow * 1.15);
  assert.ok(c);
});

test('shovers knock over a chef in front of them, once per walk; from behind is safe', () => {
  const { sim, p } = setup({ level: 8 });
  const c = sim.spawnCustomer(BOAR, 1, { rude: 'shove' });
  const walk = () => { Object.assign(c, { x: 1.6, z: 3.1, st: S.ENTERING }); sim.walk(c, { x: -4, z: 3.1 }); };
  walk();
  at(p, 0.6, 3.1);
  p.held = sim.makeItem(K.BOAR_STEAK);
  run(sim, 0.4);
  assert.ok(p.down > 0);
  assert.equal(p.held, null);
  assert.equal(sim.items.length, 1);
  const { x } = p;
  sim.command('a', 1, 0, ACT.INTERACT);
  assert.equal(p.x, x); // cannot move or act while down
  for (let i = 0; i < 1.1 / DT; i++) sim.command('a', 0, 0);
  assert.equal(p.down, 0);
  walk();
  at(p, 2.3, 3.1);
  run(sim, 0.5);
  assert.equal(p.down, 0);
});

test('chute: the body lands beside the processor; one at a time', () => {
  const { sim, p, map } = setup({ level: 6 });
  knockOut(sim, p);
  sim.goos = []; sim.items = [];
  press(sim, p, ACT.INTERACT);
  stand(sim, p, map.chute);
  press(sim, p, ACT.INTERACT);
  assert.equal(p.drag, null);
  assert.ok(sim.snapshot().chute > 1);
  assert.equal(sim.evidenceCount(), 0);
  const more = { id: 901, sp: DEER, x: p.x, z: p.z, r: 0, hidden: false, by: 'a' };
  sim.bodies.push(more);
  p.drag = more;
  press(sim, p, ACT.INTERACT);
  assert.equal(p.drag, more);
  run(sim, 1.4);
  const b = sim.bodies.find((q) => q !== more);
  assert.deepEqual([b.x, b.z, b.hidden], [map.chute.out.x, map.chute.out.z, false]);
});

test('belt: carries bodies into the kitchen and pushes chefs along', () => {
  const { sim, p, map } = setup({ level: 9 });
  const z = (map.belt.z0 + map.belt.z1) / 2, body = { id: 900, sp: BOAR, x: map.belt.x0 + 0.5, z, r: 0, hidden: false, by: 0 };
  sim.bodies.push(body);
  run(sim, 3);
  assert.ok(body.x > map.rooms.kitchen.x0);
  run(sim, 9);
  assert.ok(body.x <= map.belt.x1 + 0.1);
  at(p, -1, z);
  for (let i = 0; i < 30; i++) sim.command('a', 0, 0);
  assert.ok(p.x > -0.3);
});

test('co-op: two chefs, toss pass, no shared body, leaving drops what they carry', () => {
  const { sim, p } = setup();
  const q = sim.addPlayer('b');
  assert.equal(sim.addPlayer('c'), null);
  p.held = sim.makeItem(K.RAW_DEER);
  at(p, -1.5, 3.4, 1, 0);
  press(sim, p, ACT.TOSS);
  run(sim, 0.5);
  at(q, 0.6, 3.4);
  press(sim, q, ACT.INTERACT);
  assert.equal(q.held.k, K.RAW_DEER);

  q.held = null;
  knockOut(sim, p);
  sim.goos = []; sim.items = [];
  press(sim, p, ACT.INTERACT);
  assert.ok(p.drag);
  at(q, p.x, p.z);
  press(sim, q, ACT.INTERACT);
  assert.equal(q.drag, null);
  sim.removePlayer('a');
  assert.equal(sim.bodies[0].by, 0);
  press(sim, q, ACT.INTERACT);
  assert.ok(q.drag);
});

test('level flow: waits for the card, stars, next, retry, busted', () => {
  const sim = new Sim({ rng: () => 0.5, lessons: false, level: 1 });
  sim.addPlayer('a');
  run(sim, 5);
  assert.deepEqual([sim.state, sim.time, sim.customers.length], ['ready', sim.cfg.time, 0]);
  sim.advance();
  assert.equal(sim.state, 'ready'); // only after a shift
  sim.begin();
  sim.cash = sim.cfg.stars[1];
  sim.time = 0.01;
  sim.step();
  assert.deepEqual([sim.state, sim.stars, sim.won], ['win', 2, true]);
  sim.advance(true);
  assert.deepEqual([sim.level, sim.state, sim.cash], [1, 'ready', 0]);
  sim.begin();
  sim.cash = sim.cfg.stars[0];
  sim.time = 0.01;
  sim.step();
  sim.advance();
  assert.equal(sim.level, 2);
  sim.begin();
  sim.suspicion = 100;
  sim.bodies.push({ id: 1, sp: 0, x: 2, z: 3, r: 0, hidden: false, by: 0 });
  sim.step();
  assert.equal(sim.state, 'busted');
  sim.advance();
  assert.equal(sim.level, 2);
});
