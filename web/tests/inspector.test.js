// The health inspector: who calls, what the star meter loses, and what makes them run for the police.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOAR, K } from '../shared/sim.js';
import { LEVELS } from '../shared/levels.js';
import { INSPECT_WARNING, PER_PIECE, PIECE_TIME, callInspector, cashAt, foodOnFloor, inspectorSees, starsAt } from '../shared/inspector.js';
import { SIREN_TIME } from '../shared/police.js';
import { at, lay, popups, run, seat, setup } from './kit.js';

const drop = (sim, x, z, k = K.TOMATO) => { const it = sim.makeItem(k); Object.assign(it, { x, z }); sim.items.push(it); return it; };
/** An inspector in the dining room who looks to the right and stays there. */
function visit(level = 3, cash = 0) {
  const all = setup({ level }), { sim } = all;
  sim.time = 500;
  sim.cash = cash;
  callInspector(sim);
  run(sim, INSPECT_WARNING + 0.05);
  const who = sim.inspect.who;
  Object.assign(who, { x: -3, z: 2.9, way: [], wait: 1e9, r: Math.PI / 2, fx: 1, fz: 0 });
  popups(sim);
  return { ...all, who };
}
const ahead = (sim, who, d = 1.5, k) => drop(sim, who.x + d, who.z, k);

test('cash and stars can be turned into each other', () => {
  const g = [100, 200, 400];
  assert.deepEqual([0, 50, 100, 150, 300, 400, 900].map((v) => starsAt(v, g)), [0, 0.5, 1, 1.5, 2.5, 3, 3]);
  for (const v of [0, 20, 100, 170, 333, 400]) assert.ok(Math.abs(cashAt(starsAt(v, g), g) - v) < 1e-6);
});

test('a guest who looks at food on the floor may call, on every level but the first', () => {
  for (const { n } of LEVELS.map((_, i) => ({ n: i + 1 }))) {
    const { sim } = setup({ level: n });
    sim.time = 200;
    sim.rng = () => 0.1;
    const c = Object.assign(seat(sim), { patience: 1e9 }), it = drop(sim, c.x, c.z);
    Object.assign(it, { x: c.x + Math.sin(c.r) * 0.7, z: c.z + Math.cos(c.r) * 0.7 });
    run(sim, 3);
    assert.equal(!!sim.inspect, n > 1, `level ${n}`);
    if (n > 1) { assert.equal(sim.inspect.who, null); assert.ok(popups(sim).some((t) => /HEALTH OFFICE/.test(t))); }
  }
});

test('some only make a face, nobody calls about evidence, gadgets or an empty floor', () => {
  const look = (k, luck) => {
    const { sim } = setup({ level: 3 });
    sim.time = 200;
    sim.rng = () => luck;
    const c = Object.assign(seat(sim), { patience: 1e9 });
    if (k !== null) drop(sim, c.x + Math.sin(c.r) * 0.7, c.z + Math.cos(c.r) * 0.7, k);
    run(sim, 3);
    return { called: !!sim.inspect, said: popups(sim).some((t) => /EWW/.test(t)) };
  };
  assert.deepEqual(look(K.TOMATO, 0.9), { called: false, said: true });
  assert.deepEqual(look(K.TOMATO, 0.1), { called: true, said: true });
  assert.deepEqual(look(null, 0.1), { called: false, said: false });
});

test('ten seconds of warning, then every room is looked at, and out again', () => {
  for (const level of [2, 5, 8, 10]) {
    const { sim } = setup({ level });
    sim.time = 500;
    callInspector(sim);
    assert.ok(!callInspector(sim), 'one at a time');
    run(sim, INSPECT_WARNING - 0.2);
    assert.equal(sim.snapshot().inspect.who, null);
    run(sim, 0.4);
    assert.ok(sim.snapshot().inspect.who);
    const been = sim.map.inspect.map(() => false);
    for (let i = 0; i < 90 * 10 && sim.inspect; i++) {
      run(sim, 0.1);
      sim.map.inspect.forEach((q, n) => { if (sim.inspect && Math.hypot(sim.inspect.who.x - q.x, sim.inspect.who.z - q.z) < 0.25) been[n] = true; });
    }
    assert.ok(been.every(Boolean), `level ${level}: ${been}`);
    assert.equal(sim.inspect, null);
    assert.ok(popups(sim).includes('SPOTLESS! TOP MARKS!'));
    assert.equal(sim.fine, 0);
    assert.ok(sim.tally.spotless);
  }
});

test('the places to look from can be reached, stand free and are in every room', () => {
  const maps = new Map(LEVELS.map((_, i) => setup({ level: i + 1 }).map).map((m) => [m.layout, m]));
  for (const map of maps.values()) {
    assert.ok(map.roam.free(map.entrance.x, map.entrance.z) || map.roam.near(map.entrance), 'entrance');
    for (const q of map.inspect) {
      assert.ok(map.roam.free(q.x, q.z), `${map.layout} ${q.x} ${q.z}`);
      assert.ok(map.roam.path(map.entrance, q), `${map.layout} ${q.x} ${q.z} has no way`);
    }
    for (const [name, r] of Object.entries(map.rooms)) if (!r.secret) assert.ok(map.inspect.some((q) => q.x > r.x0 && q.x < r.x1 && q.z > r.z0 && q.z < r.z1), `${map.layout}: nobody looks at the ${name}`);
  }
});

test('food in sight costs half a star in three seconds, no more', () => {
  const goals = setup({ level: 3 }).sim.goals, { sim, who } = visit(3, goals[1]);
  ahead(sim, who);
  run(sim, 0.1);
  assert.ok(popups(sim).some((t) => /TUT TUT/.test(t)));
  assert.ok(sim.snapshot().inspect.who.sees);
  run(sim, PIECE_TIME / 2 - 0.1);
  assert.ok(Math.abs(starsAt(sim.score, goals) - (2 - PER_PIECE / 2)) < 0.03, `${starsAt(sim.score, goals)}`);
  run(sim, 5);
  assert.ok(Math.abs(starsAt(sim.score, goals) - (2 - PER_PIECE)) < 0.02);
  assert.equal(sim.cash, goals[1], 'the money stays');
});

test('picked up in time it stops at once, and serving fills the meter again', () => {
  const goals = setup({ level: 3 }).sim.goals, { sim, p, who } = visit(3, goals[1]);
  const it = ahead(sim, who);
  run(sim, 1);
  sim.items.splice(sim.items.indexOf(it), 1);
  p.held = it;
  const left = sim.score;
  run(sim, 3);
  assert.equal(sim.score, left);
  assert.ok(left < goals[1]);
  sim.cash += 60;
  assert.equal(sim.score, left + 60);
});

test('a visit never costs more than one star, however much lies about', () => {
  const goals = setup({ level: 3 }).sim.goals, { sim, who } = visit(3, goals[2] + 200);
  for (const d of [0.9, 1.3, 1.7, 2.1, 2.5]) ahead(sim, who, d);
  run(sim, 8);
  assert.ok(Math.abs(starsAt(sim.score, goals) - 2) < 0.02, `${starsAt(sim.score, goals)}`);
  assert.equal(who.st, 'leave');
  assert.equal(foodOnFloor(sim).length, 5);
  run(sim, 30);
  assert.ok(Math.abs(starsAt(sim.score, goals) - 2) < 0.02);
});

test('less than one star at the end means the level again, but the money is kept', () => {
  const goals = setup({ level: 3 }).sim.goals;
  for (const messy of [false, true]) {
    const { sim, who } = visit(3, goals[0] + 5);
    if (messy) ahead(sim, who);
    run(sim, 4);
    sim.finish();
    assert.equal(sim.won, !messy);
    assert.equal(sim.stars, messy ? 0 : 1);
    assert.equal(sim.cash, goals[0] + 5);
    sim.advance();
    assert.equal(sim.level, messy ? 3 : 4);
  }
});

test('a body, goo or a hat makes them run and call the police, also where there is none', () => {
  for (const what of ['body', 'goo', 'hat']) {
    const { sim, who } = visit(3);
    if (what === 'body') lay(sim, BOAR, who.x + 1.5, who.z);
    if (what === 'goo') sim.goos.push({ id: sim.nextId++, x: who.x + 1.5, z: who.z, r: 0, s: 1 });
    if (what === 'hat') ahead(sim, who, 1.5, K.CAP);
    run(sim, 1.2);
    assert.equal(who.st, 'run', what);
    assert.ok(sim.raid, what);
    assert.equal(sim.fine, 0);
    run(sim, SIREN_TIME + 6);
    assert.ok(sim.raid?.cop, what);
    assert.equal(sim.inspect, null);
  }
});

test('they do not look through walls or smoke, and stop for the disco', () => {
  const { sim, who } = visit(3), it = ahead(sim, who, 1.5);
  assert.ok(inspectorSees(sim, who, it));
  assert.ok(!inspectorSees(sim, who, { x: who.x - 1.5, z: who.z }));
  assert.ok(!inspectorSees(sim, who, { x: who.x + 9, z: who.z }));
  sim.twist = { id: 'disco', soon: 0, left: 5 };
  run(sim, 2);
  assert.equal(sim.fine, 0);
});

test('chefs cannot walk through an inspector', () => {
  const { sim, p, who } = visit(3);
  at(p, who.x + 1.2, who.z, -1, 0);
  for (let i = 0; i < 90; i++) { sim.command(p.id, -1, 0, 0); sim.step(); }
  assert.ok(Math.hypot(p.x - who.x, p.z - who.z) > 0.4);
});
