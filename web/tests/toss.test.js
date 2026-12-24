// Charged throws: reach, the ring, catching, bumps on the head, and boards, grills and counters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACT, BOAR, DT, K, P, PLATE, S, dishOf } from '../shared/sim.js';
import { AIM_TIME, DAZE_TIME, SAFE_TIME, ahead, tossSpot } from '../shared/toss.js';
import { at, inRestroom, lay, popups, press, run, setup, station } from './kit.js';

const hold = (sim, p, sec, mx = 0, mz = 0) => { for (let i = 0; i < Math.round(sec / DT); i++) { sim.command(p.id, mx, mz, ACT.AIM | (i ? 0 : ACT.TOSS)); sim.step(); } };
const letGo = (sim, p) => sim.command(p.id, 0, 0, 0);
const give = (sim, p, k) => (p.held = sim.makeItem(k));
/** Two chefs in the dining room, `gap` metres apart, the first one looks at the second. */
function pair(gap = 3, opts = {}) {
  const game = setup({ level: 4, ...opts }), q = game.sim.addPlayer('b');
  at(game.p, -4 + 0, 2.9, 1, 0);
  at(q, -4 + gap, 2.9, -1, 0);
  return { ...game, q };
}
const worldOf = (sim) => ({ map: sim.map, chefs: sim.players.values(), foes: sim.foes, stations: sim.stations, menu: sim.cfg.menu });

test('a tap throws close by, holding the key goes further, and a second is all it takes', () => {
  const reach = [];
  for (const sec of [0, 0.35, 0.7, 1, 2.5]) {
    const { sim, p } = setup({ level: 4 });
    at(p, -6.5, 2.9, 1, 0);
    const it = give(sim, p, K.TOMATO);
    if (sec) hold(sim, p, sec); else press(sim, p, ACT.TOSS);
    if (sec) { assert.equal(p.held, it); letGo(sim, p); }
    assert.equal(p.held, null);
    assert.equal(p.aim, 0);
    reach.push(it.fly.x1 - p.x);
    run(sim, 1.2);
    assert.ok(!it.fly && sim.items.includes(it) && Math.abs(it.x - p.x - reach.at(-1)) < 0.01);
  }
  assert.ok(reach[0] > 0.8 && reach[0] < 1.5, `a tap goes ${reach[0]}`);
  for (let i = 1; i < 4; i++) assert.ok(reach[i] > reach[i - 1] + 0.7, `${reach}`);
  assert.ok(Math.abs(reach[4] - reach[3]) < 0.05 && reach[3] > 5, `${reach}`);
  assert.equal(AIM_TIME, 1);
});

test('chefs walk while they aim, but slower; the use key calls it off', () => {
  const { sim, p } = setup({ level: 4 }), walk = (act) => { at(p, -6.5, 2.9, 1, 0); for (let i = 0; i < 30; i++) sim.command('a', 1, 0, act | (act && !i ? ACT.TOSS : 0)); return p.x + 6.5; };
  give(sim, p, K.TOMATO);
  const free = walk(0), slow = walk(ACT.AIM);
  assert.ok(slow < free * 0.7 && slow > free * 0.4, `${slow} of ${free}`);
  sim.command('a', 0, 0, ACT.AIM | ACT.INTERACT);
  assert.equal(p.aim, 0);
  letGo(sim, p);
  assert.ok(!sim.items.some((i) => i.fly));
});

test('no throw with empty hands or a body in tow', () => {
  const { sim, p } = setup({ level: 4 });
  hold(sim, p, 0.5);
  assert.equal(p.aim, 0);
  p.drag = lay(sim, BOAR, p.x, p.z, { by: p.id });
  sim.takeEvents();
  press(sim, p, ACT.TOSS | ACT.AIM);
  assert.ok(popups(sim).includes('TOO HEAVY TO TOSS!'));
  assert.ok(p.drag && p.aim === 0);
});

test('the ring is drawn towards a chef who stands close to it', () => {
  const { sim, p, q } = pair(3.2);
  for (const [aim, off] of [[0.43, 0], [0.55, 0], [0.62, 1]]) {
    const to = tossSpot(p, K.TOMATO, aim, worldOf(sim));
    assert.equal(to.chef, q);
    assert.ok(Math.hypot(to.x - q.x, to.z - q.z) < 0.5 + off * 0.3, `${aim}: ${to.x} ${to.z}`);
  }
  assert.equal(tossSpot(p, K.TOMATO, 0, worldOf(sim)).chef, null);
  assert.equal(tossSpot(p, K.TOMATO, 1, worldOf(sim)).chef, null);
});

const throwAt = (g, k, sec = 0.5) => { const it = give(g.sim, g.p, k); hold(g.sim, g.p, sec); letGo(g.sim, g.p); g.sim.takeEvents(); run(g.sim, 1); return it; };

test('empty hands catch it', () => {
  const g = pair(), it = throwAt(g, K.LETTUCE);
  assert.equal(g.q.held, it);
  assert.equal(it.fly, null);
  assert.ok(!g.sim.items.includes(it));
  assert.equal(g.q.daze, 0);
  assert.ok(popups(g.sim).includes('CAUGHT!'));
});

test('a plate takes what fits on it: NICE CATCH!', () => {
  const g = pair();
  give(g.sim, g.q, PLATE + P.LETTUCE);
  const it = throwAt(g, K.CUT_TOMATO);
  assert.equal(dishOf(g.q.held.k), 'garden');
  assert.ok(!g.sim.items.includes(it) && g.q.daze === 0);
  assert.ok(popups(g.sim).includes('NICE CATCH!'));
});

test('full hands, a plate it does not fit on or a body in tow: dazed for a second, nothing falls out of their hands', () => {
  for (const load of [(s, q) => give(s, q, K.TOMATO), (s, q) => give(s, q, PLATE + P.LETTUCE), (s, q) => (q.drag = lay(s, BOAR, q.x, q.z, { by: q.id }))]) {
    const g = pair(), mine = load(g.sim, g.q), it = give(g.sim, g.p, K.LETTUCE);
    hold(g.sim, g.p, 0.5);
    letGo(g.sim, g.p);
    for (let i = 0; i < 90 && !g.q.daze; i++) g.sim.step();
    assert.equal(g.q.daze, DAZE_TIME);
    assert.ok(g.q.held === mine || g.q.drag === mine);
    assert.ok(g.sim.items.includes(it) && !it.fly && it.y < 0.1, 'it lies on the floor');
    const { x } = g.q;
    for (let i = 0; i < 0.9 / DT; i++) g.sim.command('b', 1, 0, 0);
    assert.equal(g.q.x, x);
    for (let i = 0; i < 0.3 / DT; i++) g.sim.command('b', 1, 0, 0);
    assert.ok(g.q.x > x + 0.2, 'back on their feet after a second');
  }
});

test('nobody is dazed twice in a row, but they can catch again at once', () => {
  const g = pair();
  give(g.sim, g.q, K.TOMATO);
  const hit = () => { const it = give(g.sim, g.p, K.LETTUCE); at(g.q, -1, 2.9, -1, 0); g.sim.items = []; hold(g.sim, g.p, 0.5); letGo(g.sim, g.p); for (let i = 0; i < 60; i++) g.sim.step(); return it; };
  const idle = (sec) => { for (let i = 0; i < sec / DT; i++) g.sim.command('b', 0, 0, 0); };
  hit();
  assert.equal(g.q.daze, 1);
  idle(1.1);
  hit();
  assert.equal(g.q.daze, 0, 'safe for a while');
  assert.equal(g.sim.tally.ouch, 1);
  const mine = g.q.held;
  g.q.held = null;
  const it = hit();
  assert.equal(g.q.held, it);
  g.q.held = mine;
  idle(SAFE_TIME);
  hit();
  assert.equal(g.q.daze, 1);
  assert.equal(g.sim.tally.ouch, 2);
});

test('a high throw flies over a chef who stands half way', () => {
  const g = pair(2.6), far = g.sim.addPlayer('c');
  at(far, 1.6, 2.9, -1, 0);
  g.q.held = g.sim.makeItem(K.TOMATO);
  const it = throwAt(g, K.LETTUCE, 1);
  assert.equal(far.held, it);
  assert.equal(g.q.daze, 0);
});

/** Stand `d` metres in front of a station and throw with the shortest hold that puts the ring on it. */
function onto(level, kind, k, before = () => {}, n = 0) {
  const g = setup({ level }), { sim, p } = g, st = station(sim, kind, n), i = sim.stations.indexOf(st);
  before(sim, st);
  for (const [dx, dz] of [[0, 2.4], [0, -2.4], [2.4, 0], [-2.4, 0], [1.6, 1.8], [-1.6, 1.8]]) {
    at(p, st.x + dx, st.z + dz, -dx / Math.hypot(dx, dz), -dz / Math.hypot(dx, dz));
    const q = { ...p };
    sim.map.collide(q, 0.3);
    if (Math.hypot(q.x - p.x, q.z - p.z) > 0.01) continue;
    const it = give(sim, p, k);
    for (let aim = 0.05; aim <= 1; aim += 0.05) if (tossSpot(p, k, aim, worldOf(sim)).station === i) {
      hold(sim, p, aim);
      letGo(sim, p);
      return { ...g, st, it };
    }
    return { ...g, st, it, missed: true };
  }
  throw new Error('no room');
}

test('things land on a free board, grill or counter', () => {
  for (const [kind, k] of [['chop', K.LETTUCE], ['chop', K.RAW_BOAR], ['grill', K.CUT_BOAR], ['plate', K.CUT_LETTUCE], ['plate', PLATE + P.LETTUCE]]) {
    const { sim, st, it, missed } = onto(4, kind, k);
    assert.ok(!missed, kind);
    run(sim, 1.2);
    assert.ok(st.item, kind);
    assert.equal(st.item.k, kind === 'plate' && k < PLATE ? PLATE + P.LETTUCE : k);
    assert.ok(!sim.items.includes(it));
    assert.ok(popups(sim).includes('NICE SHOT!'));
  }
});

test('they do not stick where they have no business', () => {
  for (const [kind, k, before] of [['grill', K.RAW_BOAR], ['chop', K.CUT_BOAR], ['plate', K.LETTUCE], ['chop', K.LETTUCE, (s, st) => { st.item = s.makeItem(K.TOMATO); }], ['incinerator', K.CAP], ['processor', K.LETTUCE]]) assert.ok(onto(4, kind, k, before).missed, `${kind} ${k}`);
});

test('when somebody is faster, the thing falls to the floor in front of the board', () => {
  const { sim, st, it } = onto(4, 'chop', K.LETTUCE);
  st.item = sim.makeItem(K.TOMATO);
  run(sim, 1.2);
  assert.equal(st.item.k, K.TOMATO);
  assert.ok(sim.items.includes(it) && !it.fly && it.y < 0.1);
  assert.equal(sim.map.clearFraction(it.x, it.z, it.x, it.z), 1);
});

test('a throw still stops a fleeing witness, who runs into it', () => {
  const { sim, p } = setup({ level: 4 }), c = inRestroom(sim);
  at(p, -6, 2.9, 1, 0);
  give(sim, p, K.TOMATO);
  hold(sim, p, 0.45);
  Object.assign(c, { x: -3, z: 2.9, st: S.IN_RESTROOM });
  sim.panic(c, 'SAW YOU!');
  c.shock = 0;
  assert.ok(c.stun <= 0);
  letGo(sim, p);
  for (let i = 0; i < 60 && c.stun <= 0; i++) sim.step();
  assert.ok(c.stun > 0);
  assert.equal(sim.tally.hits, 1);
});

test('nothing leaves the diner, and the ring says so', () => {
  const { sim, p, map } = setup({ level: 10 }), [x0, x1, z0, z1] = map.bounds;
  for (let r = 0; r < 6.28; r += 0.3) {
    at(p, 0, 2, Math.sin(r), Math.cos(r));
    const to = tossSpot(p, K.CAP, 1, worldOf(sim)), q = ahead(map, p, 99);
    for (const o of [to, q]) assert.ok(o.x >= x0 - 1e-6 && o.x <= x1 + 1e-6 && o.z >= z0 - 1e-6 && o.z <= z1 + 1e-6);
  }
});
