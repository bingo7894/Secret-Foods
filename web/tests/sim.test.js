import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, S, K, ACT, BOAR, DEER, DT, BURN_TIME } from '../shared/sim.js';
import * as W from '../shared/world.js';

function setup(opts = {}) {
  const sim = new Sim({ rng: () => 0.5, tutorial: false, ...opts });
  const p = sim.addPlayer('a');
  return { sim, p };
}
const run = (sim, sec) => { for (let i = 0; i < sec / DT; i++) sim.step(); };
const at = (p, x, z, fx = 0, fz = 1) => Object.assign(p, { x, z, fx, fz, cd: 0 });
const press = (sim, p, act) => { p.cd = 0; sim.command(p.id, 0, 0, act); };
const alone = (sim, c) => { sim.customers = [c]; sim.spawnTimer = 999; };
function koInRestroom(sim, p, sp = BOAR) {
  const c = sim.spawnCustomer(sp, 0, K.BOAR_STEAK, false);
  alone(sim, c);
  Object.assign(c, W.RESTROOM_SPOT, { st: S.IN_RESTROOM, way: [], secluded: 99 });
  at(p, W.RESTROOM_SPOT.x, W.RESTROOM_SPOT.z - 0.6);
  press(sim, p, ACT.BONK);
  return c;
}

test('random customers order the dish of their own species', () => {
  const { sim } = setup();
  for (let i = 0; i < 6; i++) {
    sim.customers = [];
    sim.spawnTimer = 0;
    sim.step();
    const c = sim.customers[0];
    assert.equal(c.dish, c.sp === BOAR ? K.BOAR_STEAK : K.DEER_BURGER);
  }
});

test('full loop: bonk, mop, burn, hide, retrieve, process, chop, grill, serve', () => {
  const { sim, p } = setup();
  koInRestroom(sim, p);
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
  at(p, -5, -3);
  press(sim, p, ACT.INTERACT);
  assert.equal(p.drag, null);
  assert.equal(sim.evidenceCount(), before - 1);
  press(sim, p, ACT.INTERACT);
  assert.ok(p.drag);
  assert.equal(sim.evidenceCount(), before);

  // Processor
  sim.stations[1].item = null;
  at(p, 0.15, -2.3);
  press(sim, p, ACT.INTERACT);
  assert.equal(p.drag, null);
  assert.equal(sim.bodies.length, 0);
  run(sim, 2.3);
  assert.equal(sim.stations[1].item.k, K.RAW_BOAR);
  press(sim, p, ACT.INTERACT);
  assert.equal(p.held.k, K.RAW_BOAR);

  // Chop (place, chop, take)
  at(p, -1.55, -2.95);
  for (let i = 0; i < 3; i++) press(sim, p, ACT.INTERACT);
  assert.equal(p.held.k, K.PREPPED_BOAR);

  // Grill
  at(p, -0.25, -2.95);
  press(sim, p, ACT.INTERACT);
  run(sim, 3.6);
  press(sim, p, ACT.INTERACT);
  assert.equal(p.held.k, K.BOAR_STEAK);

  // Serve with a fast tip
  const diner = sim.spawnCustomer(BOAR, 1, K.BOAR_STEAK, false);
  sim.arrived(Object.assign(diner, { way: [] }));
  at(p, -1.38, 2.3);
  press(sim, p, ACT.INTERACT);
  assert.equal(sim.cash, 80);

  // Burn the cap
  const cap = sim.items.find((i) => i.k === K.BOAR_CAP);
  sim.items = [];
  p.held = cap;
  sim.suspicion = 50;
  at(p, 1.9, -2.95);
  press(sim, p, ACT.INTERACT);
  assert.equal(sim.suspicion, 40);
  assert.equal(sim.evidenceCount(), 0);
});

test('dishes left on the grill burn', () => {
  const { sim } = setup();
  sim.stations[3].item = sim.makeItem(K.PREPPED_DEER);
  run(sim, 3.6);
  assert.equal(sim.stations[3].item.k, K.DEER_BURGER);
  run(sim, BURN_TIME);
  assert.equal(sim.stations[3].item.k, K.BURNT);
});

test('walls block vision; a witnessed bonk costs 18 and causes panic', () => {
  const { sim, p } = setup();
  const w = sim.spawnCustomer(DEER, 1, K.DEER_BURGER, false);
  Object.assign(w, { x: -3, z: 0, fx: -0.5, fz: -0.86, st: S.SEATED });
  assert.equal(sim.canSee(w, { x: -3.2, z: -2 }), false);
  Object.assign(w, { x: -4.85, z: -1.3, fx: 0, fz: -1 });
  const c = sim.spawnCustomer(BOAR, 0, K.BOAR_STEAK, false);
  sim.customers = [w, c];
  Object.assign(c, W.RESTROOM_SPOT, { st: S.IN_RESTROOM, way: [] });
  at(p, -4.85, -3.3);
  press(sim, p, ACT.BONK);
  assert.equal(sim.suspicion, 18);
  assert.equal(w.st, S.PANIC);
});

test('panicking witnesses reach the exit from every room and raise the floor', () => {
  for (const [x, z] of [[-4.85, -2.75], [-4.2, -0.75], [-4.2, 0.3], [-2, 0.2], [1.2, 0.3], [2.6, 0.85], [4.85, -1.05], [-4.08, 2.15], [1.27, 2.15], [-3.15, 1.4]]) {
    const { sim } = setup();
    const c = sim.spawnCustomer(BOAR, 0, K.BOAR_STEAK, false);
    alone(sim, c);
    Object.assign(c, { x, z, st: S.ENTERING });
    sim.panic(c, 'TEST');
    run(sim, 6);
    assert.equal(sim.customers.length, 0, `stuck from ${x},${z}`);
    assert.equal(sim.floor, 15);
  }
});

test('customers complete restroom and smoking trips without getting stuck', () => {
  for (const table of [0, 1, 2]) for (const smoke of [false, true]) {
    const { sim } = setup();
    const c = sim.spawnCustomer(BOAR, table, K.BOAR_STEAK, smoke);
    alone(sim, c);
    c.routine = 0.1;
    let secluded = false, back = false;
    for (let i = 0; i < 45 / DT && !back; i++) {
      sim.step();
      if (c.st === (smoke ? S.IN_SMOKING : S.IN_RESTROOM)) secluded = true;
      if (secluded && c.st === S.SEATED) back = true;
    }
    assert.ok(back, `table ${table} smoke ${smoke}`);
  }
});

test('tools: soda lures to the restroom, wet sign turns them back, radio lures boars', () => {
  const { sim, p } = setup();
  const c = sim.customers[0];
  alone(sim, c);
  run(sim, 3);
  assert.equal(c.st, S.SEATED);
  p.held = sim.makeItem(K.SODA);
  at(p, -4.08, 2.3);
  press(sim, p, ACT.INTERACT);
  assert.equal(c.st, S.GOING_RESTROOM);
  at(p, -3.3, 0.2);
  press(sim, p, ACT.INTERACT);
  assert.ok(sim.wet > 8);
  run(sim, 5);
  assert.notEqual(c.st, S.IN_RESTROOM);
  c.routine = 99;
  run(sim, 4);
  assert.equal(c.st, S.SEATED);
  at(p, 2.05, 1.7);
  press(sim, p, ACT.INTERACT);
  assert.equal(c.st, S.GOING_SMOKING);
});

test('co-op: two chefs, toss pass, no shared body, leaving drops what they carry', () => {
  const { sim, p } = setup();
  const q = sim.addPlayer('b');
  assert.equal(sim.addPlayer('c'), null);
  p.held = sim.makeItem(K.RAW_DEER);
  sim.customers = [];
  at(p, -1.5, 3, 1, 0);
  press(sim, p, ACT.TOSS);
  run(sim, 0.4);
  at(q, 0.5, 3); // outside the radio radius
  press(sim, q, ACT.INTERACT);
  assert.equal(q.held.k, K.RAW_DEER);

  koInRestroom(sim, p);
  sim.goos = [];
  press(sim, p, ACT.INTERACT);
  assert.ok(p.drag);
  q.held = null;
  at(q, p.x, p.z);
  sim.items = [];
  press(sim, q, ACT.INTERACT);
  assert.equal(q.drag, null);
  sim.removePlayer('a');
  assert.equal(sim.bodies[0].by, 0);
  press(sim, q, ACT.INTERACT);
  assert.ok(q.drag);
});

test('night 1 tutorial can be completed and never busts', () => {
  const { sim, p } = setup({ tutorial: true });
  assert.equal(sim.tutStep, 1);
  run(sim, 4);
  const boar = sim.customers.find((c) => c.sp === BOAR);
  p.held = sim.makeItem(K.BOAR_STEAK);
  at(p, -4.08, 2.3);
  press(sim, p, ACT.INTERACT);
  assert.equal(boar.served, 1);
  run(sim, 12);
  assert.equal(sim.tutStep, 2);
  const c = sim.customers.find((x) => x.st === S.IN_RESTROOM);
  assert.ok(c);
  at(p, c.x, c.z - 0.6);
  press(sim, p, ACT.BONK);
  sim.step();
  assert.equal(sim.tutStep, 3);
  press(sim, p, ACT.INTERACT);
  at(p, -5, -3);
  press(sim, p, ACT.INTERACT);
  sim.step();
  assert.equal(sim.tutStep, 4);
  sim.goos = [];
  p.held = sim.items.pop();
  at(p, 1.9, -2.95);
  press(sim, p, ACT.INTERACT);
  sim.step();
  assert.equal(sim.tutStep, 5);
  at(p, -5, -3);
  press(sim, p, ACT.INTERACT);
  at(p, 0.15, -2.3);
  press(sim, p, ACT.INTERACT);
  sim.step();
  assert.equal(sim.tutStep, 0);
});

test('shift ends: stars, next night, busted retry', () => {
  const { sim } = setup();
  sim.cash = 170;
  sim.time = 0.01;
  sim.step();
  assert.deepEqual([sim.state, sim.stars, sim.won], ['win', 2, true]);
  sim.nextNight();
  assert.equal(sim.night, 2);
  sim.suspicion = 100;
  sim.bodies.push({ id: 1, sp: 0, x: 5, z: 3, r: 0, hidden: false, by: 0 });
  sim.step();
  assert.equal(sim.state, 'busted');
  sim.nextNight();
  assert.equal(sim.night, 2);
});

test('soak: 5 nights of random two-player input keeps a valid state', () => {
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const sim = new Sim({ rng });
  sim.addPlayer('a'); sim.addPlayer('b');
  const dir = { a: [0, 0], b: [0, 0] };
  for (let i = 0; i < 5 * 150 / DT; i++) {
    for (const id of ['a', 'b']) {
      if (rng() < 0.03) dir[id] = [Math.round(rng() * 2 - 1), Math.round(rng() * 2 - 1)];
      sim.command(id, ...dir[id], rng() < 0.05 ? 1 << Math.floor(rng() * 3) : 0);
    }
    sim.step();
    if (!sim.active) { sim.state = 'win'; sim.won = true; sim.nextNight(); }
    for (const p of sim.players.values()) {
      assert.ok(p.x > -6.6 && p.x < 6.5 && p.z > -4.7 && p.z < 4.6, `out of map ${p.x},${p.z}`);
    }
    assert.ok(Number.isFinite(sim.suspicion));
  }
  JSON.stringify(sim.snapshot());
});
