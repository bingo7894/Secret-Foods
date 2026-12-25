// The surprises of each level, streaks, dares, and what two chefs can do together.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, K, PLATE, RECIPES, SPECIES, ACT, BOAR, DEER, OCTO, DT, handTarget } from '../shared/sim.js';
import { LEVELS } from '../shared/levels.js';
import { TWISTS, dareState, daresOf, running, startTwist } from '../shared/twists.js';
import { at, inRestroom, knockOut, lay, popups, press, run, seat, setup, stand, swing } from './kit.js';

const plate = (sim, dish) => sim.makeItem(PLATE + RECIPES[dish].parts);
/** Put a dish in front of a guest and return what came in. */
function serve(sim, p, c, dish = c.dish) {
  const was = sim.cash;
  at(p, c.x, c.z + 1);
  p.held = plate(sim, dish);
  press(sim, p);
  return sim.cash - was;
}
const loose = (sim, k, x, z) => { const i = Object.assign(sim.makeItem(k), { x, z }); sim.items.push(i); return i; };
const walk = (sim, p, mx, mz, sec) => { const x = p.x, z = p.z; for (let i = 0; i < Math.round(sec / DT); i++) { sim.command(p.id, mx, mz, 0); sim.step(); } return Math.hypot(p.x - x, p.z - z) / sec; };

test('events: announced, then running, then over, each at its share of the clock', () => {
  for (const [i, l] of LEVELS.entries()) for (const id of l.twists.filter((t) => TWISTS[t]?.last)) {
    const { sim } = setup({ level: i + 1, twists: true }), T = TWISTS[id], needs = ['cupid', 'trance'].includes(id); // these wait for somebody at a table
    sim.raccoon.wait = Infinity;
    sim.due = sim.due.filter((d) => d.id === id);
    assert.equal(sim.due.length, T.at.length);
    if (needs) Object.assign(seat(sim, BOAR, 0), { left: 999 });
    sim.time = T.at[0] * l.time + 1;
    run(sim, 0.9);
    assert.equal(sim.twist, null, `${id} too early`);
    if (needs) sim.customers[0].sat = 5;
    run(sim, 0.3);
    assert.deepEqual([sim.twist.id, running(sim.twist)], [id, '']);
    run(sim, T.soon);
    assert.equal(running(sim.twist), id);
    assert.deepEqual([sim.snapshot().twist.id, sim.snapshot().twist.soon], [id, 0]);
    run(sim, T.last + 0.2);
    assert.equal(sim.twist, null, `${id} never ends`);
  }
});

test('blackout: guests see a third as far, and one at a table can be knocked out', () => {
  const { sim, p } = setup({ level: 2 }), c = seat(sim, DEER, 1);
  const near = { x: c.x + c.fx * 1.2, z: c.z }, far = { x: c.x + c.fx * 2.5, z: c.z };
  assert.ok(sim.canSee(c, near) && sim.canSee(c, far));
  at(p, c.x, c.z + 1);
  swing(sim, p);
  assert.ok(sim.customers.includes(c)); // too public
  startTwist(sim, 'blackout', 0);
  assert.ok(sim.canSee(c, near) && !sim.canSee(c, far));
  assert.ok(sim.snapshot().customers[0].see < 0.4);
  at(p, c.x, c.z + 1);
  swing(sim, p);
  assert.equal(sim.customers.length, 0);
  assert.deepEqual([sim.bodies.length, sim.tally.dark, sim.suspicion], [1, 1, 0]);
  assert.ok(sim.map.guests.free(sim.bodies[0].x, sim.bodies[0].z)); // beside the table, not inside it
});

test('happy hour: half as much again, full soda machine, faster guests', () => {
  const { sim, p } = setup({ level: 3 }), a = seat(sim, BOAR, 0, { dish: 'garden' }), b = seat(sim, BOAR, 1, { dish: 'garden' });
  assert.equal(serve(sim, p, a), 55);
  sim.soda = 0;
  startTwist(sim, 'happy', 0);
  assert.equal(sim.soda, 3);
  assert.equal(serve(sim, p, b), 83);
  assert.equal(sim.tally.happy, 1);
  sim.spawnTimer = 10;
  seat(sim, BOAR, 2, { dish: 'garden' }); // somebody to cook for
  run(sim, 1);
  assert.ok(sim.spawnTimer < 8.4);
});

test('raccoon: takes the closest thing, evidence or dinner, and drops it when shooed', () => {
  const { sim, p, map } = setup({ level: 4 }), R = sim.raccoon, visit = () => { R.wait = 0; run(sim, 0.1); };
  at(p, -5, 3.5);
  loose(sim, K.CAP, 4.4, 1);
  loose(sim, K.TOMATO, -1, -2.6);
  visit();
  assert.ok(sim.snapshot().raccoon);
  run(sim, 7);
  assert.deepEqual([sim.items.map((i) => i.k), sim.tally.loot, R.o], [[K.TOMATO], 1, null]);
  assert.ok(R.wait > 10);
  visit();
  for (let i = 0; i < 20 / DT && !R.o.held; i++) sim.step(); // it finds its way into the kitchen
  assert.equal(R.o.held.k, K.TOMATO);
  Object.assign(p, { x: R.o.x + 0.8, z: R.o.z });
  press(sim, p, ACT.BONK);
  assert.deepEqual([R.o.held, sim.items.length], [null, 1]);
  assert.ok(popups(sim).includes('SHOO!'));
  run(sim, 9);
  assert.equal(R.o, null);

  // Nothing to steal: it begs, and the guests look at it.
  sim.items = [];
  const c = seat(sim, BOAR, 2, { dish: 'garden' }), home = c.r;
  c.left = 999;
  visit();
  for (let i = 0; i < 20 / DT && R.o.st !== 'beg' || R.o.way.length; i++) sim.step();
  run(sim, 1);
  assert.ok(Math.abs(c.r - home) > 0.3 && (R.o.x - c.x) * c.fx + (R.o.z - c.z) * c.fz > 0);
  run(sim, 12);
  assert.deepEqual([R.o, c.r], [null, home]);
  assert.ok(map.den);
});

test('disco: nobody looks, nobody loses patience, and four happy guests in a row start it', () => {
  const { sim, p } = setup({ level: 5 }), c = seat(sim, DEER, 0);
  lay(sim, BOAR, c.x + c.fx * 1.5, c.z);
  startTwist(sim, 'disco', 0);
  const { left } = c;
  run(sim, 4);
  assert.deepEqual([c.st, c.left], [S.SEATED, left]);
  run(sim, 7);
  assert.equal(sim.customers.filter((x) => x.st === S.SEATED).length, 0); // the music stops, the body is still there

  const next = setup({ level: 5 }), pays = [];
  for (let i = 0; i < 4; i++) {
    const g = seat(next.sim, BOAR, 0, { dish: 'garden' });
    pays.push(serve(next.sim, next.p, g));
    next.sim.customers = [];
  }
  assert.deepEqual(pays, [55, 55, 60, 65]);
  assert.deepEqual([running(next.sim.twist), next.sim.tally.party, next.sim.tally.best], ['disco', 1, 4]);
  assert.ok(p);
});

test('streak: a hungry guest or a witness ends it, a refused plate does not', () => {
  for (const [spoil, fine] of [
    [(sim, p, c) => serve(sim, p, c, 'crunch'), true],
    [(sim, p, c) => { c.left = 0.01; run(sim, 0.1); }],
    [(sim, p, c) => sim.panic(c, 'TEST')],
  ]) {
    const { sim, p } = setup({ level: 3 });
    for (let i = 0; i < 3; i++) { serve(sim, p, seat(sim, BOAR, 0, { dish: 'garden' })); sim.customers = []; }
    assert.equal(sim.snapshot().streak, 3);
    popups(sim);
    spoil(sim, p, seat(sim, BOAR, 0, { dish: 'garden' }));
    assert.deepEqual([sim.streak, sim.tally.best], [fine ? 3 : 0, 3]);
    assert.equal(popups(sim).includes('STREAK LOST!'), !fine);
  }
});

test('high tide: washes goo and loose things away, bodies float but wake sooner', () => {
  const { sim, p, map } = setup({ level: 6 }), { sp } = { sp: BOAR };
  sim.goos.push({ id: 90, sp, x: -2, z: 1, scrub: 0 }, { id: 91, sp, x: -1, z: -2, scrub: 0 });
  loose(sim, K.CAP, 1.5, 3);
  loose(sim, K.CAP, -4, -2);
  const b = lay(sim, BOAR, -4, 3.4, { wake: 20, wakeMax: 25 });
  at(p, -3, 1);
  const dry = walk(sim, p, 1, 0, 0.5);
  startTwist(sim, 'tide', 0);
  at(p, -3, 1);
  assert.ok(Math.abs(walk(sim, p, 1, 0, 0.5) / dry - 0.85) < 0.02);
  at(p, -4, 3.4);
  press(sim, p);
  assert.equal(p.drag, b);
  assert.ok(Math.abs(walk(sim, p, 1, 0, 0.5) / dry - 0.85) < 0.02); // the water carries the body
  press(sim, p);
  assert.ok(!p.drag);
  const { wake } = b;
  run(sim, 5);
  assert.ok(Math.abs(wake - b.wake - 10) < 0.2);
  assert.deepEqual([sim.goos.map((g) => g.id), sim.items.length, sim.tally.washed], [[91], 1, 2]); // the kitchen stays dry
  assert.ok(map.smoke);
});

test('cupid: the guest stares at the closest chef and pays double', () => {
  const { sim, p } = setup({ level: 7 }), c = seat(sim, BOAR, 1, { dish: 'garden' });
  run(sim, 1.5);
  assert.ok(startTwist(sim, 'cupid'));
  run(sim, 3.2);
  assert.ok(c.love > 11 && sim.snapshot().customers[0].love > 11);
  at(p, c.x, c.z + 1.6);
  run(sim, 1);
  assert.ok(c.fz > 0.95);
  assert.equal(serve(sim, p, c), 110);
  assert.deepEqual([sim.twist, sim.tally.loved], [null, 1]);
  run(sim, 1);
  assert.equal(c.fz, 0);
  assert.equal(startTwist(sim, 'cupid'), false); // nobody left to fall in love
});

test('couples: both halves happy counts once', () => {
  const { sim, p } = setup({ level: 7 }), a = seat(sim, BOAR, 1, { dish: 'garden' }), b = seat(sim, OCTO, 1, { dish: 'garden', seat: 1 });
  Object.assign(a, { pair: b.id, date: b.id });
  Object.assign(b, { pair: a.id, date: a.id });
  serve(sim, p, a);
  assert.equal(sim.tally.couples, 0);
  run(sim, 1);
  serve(sim, p, b);
  assert.equal(sim.tally.couples, 1);
});

test('food critic: sees further, waits less, pays well or writes a bad review', () => {
  const visit = () => {
    const kit = setup({ level: 8 });
    assert.ok(startTwist(kit.sim, 'critic'));
    const c = Object.assign(kit.sim.customers[0], { way: [], table: 2 });
    kit.sim.arrived(c);
    return { ...kit, c };
  };
  const { sim, p, c } = visit(), { vision } = SPECIES[c.sp];
  assert.ok(sim.canSee(c, { x: c.x + c.fx * vision * 1.2, z: c.z }));
  assert.ok(c.max < sim.cfg.patience && c.dish === 'rainbow');
  assert.equal(serve(sim, p, c), 175);
  assert.equal(sim.tally.critic, 1);

  const bad = visit();
  bad.sim.cash = 100;
  bad.c.left = 0.01;
  run(bad.sim, 0.1);
  assert.deepEqual([bad.sim.cash, bad.sim.tally.critic], [40, -1]);

  const gone = visit(); // no critic, no review
  Object.assign(gone.c, { st: S.IN_RESTROOM, ...gone.sim.map.restroom.spots[0] });
  at(gone.p, gone.c.x, gone.c.z - 0.6);
  swing(gone.sim, gone.p);
  assert.deepEqual([gone.sim.bodies.length, gone.sim.tally.critic], [1, 0]);
});

test('zero gravity: bodies weigh nothing, things fly further, the belt stands still', () => {
  const { sim, p, map } = setup({ level: 9 });
  at(p, -4, -1.6);
  const free = walk(sim, p, 1, 0, 0.5);
  p.drag = lay(sim, BOAR, -4, -1.6, { by: p.id });
  at(p, -4, -1.6);
  assert.ok(walk(sim, p, 1, 0, 0.5) < free * 0.6);
  startTwist(sim, 'zero', 0);
  at(p, -4, -1.6);
  assert.ok(Math.abs(walk(sim, p, 1, 0, 0.5) - free) < 0.05);
  assert.equal(sim.tally.floated, 1);
  sim.bodies = [];
  p.drag = null;
  const it = loose(sim, K.CAP, -3, (map.belt.z0 + map.belt.z1) / 2);
  at(p, -3.6, 3);
  run(sim, 1);
  assert.deepEqual([it.x, p.x], [-3, -3.6]);
  p.held = sim.makeItem(K.TOMATO);
  at(p, -5, -1.8, 1, 0);
  for (let i = 0; i < 1.1 / DT; i++) sim.command('a', 0, 0, ACT.AIM | (i ? 0 : ACT.TOSS));
  press(sim, p, 0);
  assert.ok(p.held === null && sim.items[1].fly.x1 - p.x > 9);
  run(sim, 10);
  assert.ok(it.x > -3);
});

test('the howler: cannot be knocked out or lured, eats three plates of anything', () => {
  const { sim, p } = setup({ level: 10 }), c = seat(sim, BOAR, 1, { dish: 'boar' }), o = seat(sim, OCTO, 0, { dish: 'garden' });
  run(sim, 1.5);
  c.pair = 0;
  o.pair = 1; // half of a couple never turns into one
  assert.ok(startTwist(sim, 'howler'));
  run(sim, 3.2);
  assert.deepEqual([c.wolf, o.wolf, sim.twist], [true, false, null]);
  const { left } = o;
  run(sim, 14.2);
  assert.ok(left - o.left > 21); // it howled
  startTwist(sim, 'blackout', 0);
  at(p, c.x, c.z + 1);
  swing(sim, p);
  assert.ok(sim.customers.includes(c));
  p.held = sim.makeItem(K.SODA);
  press(sim, p);
  assert.ok(p.held && c.st === S.SEATED);
  const pays = ['garden', 'crunch', 'octo'].map((d) => serve(sim, p, c, d));
  assert.deepEqual(pays, [35, 40, 105 + 150 + 5]);
  assert.deepEqual([c.served, sim.tally.wolf, sim.snapshot().customers[0].more], [1, 1, 0]);
  run(sim, 12);
  assert.ok(!sim.customers.includes(c));
});

test('small talk: a guest looks at the chef for five seconds, once', () => {
  const { sim, p } = setup({ level: 4 }), c = seat(sim, DEER, 1, { dish: 'garden' }), behind = { x: c.x + c.fx * 2, z: c.z };
  assert.ok(sim.canSee(c, behind));
  at(p, c.x, c.z + 1.2);
  press(sim, p);
  run(sim, 1);
  assert.ok(c.fz > 0.95 && !sim.canSee(c, behind));
  run(sim, 5.5);
  assert.ok(c.fz === 0 && sim.canSee(c, behind));
  press(sim, p);
  assert.deepEqual([c.chat, sim.tally.chats], [0, 1]);
});

test('two chefs on one body: full speed, and it ends when either lets go or they lose each other', () => {
  const { sim, p } = setup({ level: 4 }), q = sim.addPlayer('b'), b = lay(sim, BOAR, -4, 1);
  at(p, -4, 0.6, 1, 0);
  press(sim, p);
  const slow = walk(sim, p, 1, 0, 0.6);
  at(p, -4, 0.6, 1, 0);
  at(q, -5.2, 0.6, 1, 0);
  run(sim, 0.05);
  assert.equal(handTarget(q, sim.map, sim.snapshot()).kind, 'body');
  press(sim, q);
  assert.equal(q.lift, b);
  assert.equal(sim.snapshot().bodies[0].help, 'b');
  assert.ok(walk(sim, p, 1, 0, 0.8) > slow * 1.7);
  assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 2); // pulled along
  assert.ok(Math.hypot(b.x - (p.x + q.x) / 2, b.z - (p.z + q.z) / 2) < 0.3);
  press(sim, q, ACT.BONK);
  assert.equal(q.charge, 0); // hands full
  press(sim, q);
  assert.deepEqual([q.lift, b.help, p.drag], [null, 0, b]);
  press(sim, q);
  press(sim, p); // the owner lets go
  run(sim, 0.05);
  assert.deepEqual([q.lift, b.by, b.help], [null, 0, 0]);
  press(sim, p);
  press(sim, q);
  assert.ok(q.lift);
  q.x -= 4;
  run(sim, 0.05);
  assert.deepEqual([q.lift, b.help], [null, 0]);
});

test('dares: counted during the shift, limits are judged at the end, the duck is worth a look', () => {
  assert.deepEqual([[{ need: 3 }, 2, false], [{ need: 3 }, 3, false], [{ need: 3 }, 2, true], [{ most: 0 }, 0, false], [{ most: 0 }, 1, false], [{ most: 0 }, 0, true]].map((a) => dareState(...a)), [0, 1, -1, 0, -1, 1]);
  const { sim, p } = setup({ level: 2 });
  assert.deepEqual(sim.snapshot().dares, [0, 0, 0]);
  at(p, sim.duck.x, sim.duck.z + 1);
  stand(sim, p, sim.duck);
  press(sim, p);
  assert.deepEqual([sim.duck, sim.snapshot().dares], [null, [0, 0, 1]]);
  assert.equal(daresOf(sim.cfg).length, 3);
  sim.panic(inRestroom(sim, BOAR), 'TEST');
  assert.equal(sim.snapshot().dares[0], 1);
  sim.startLevel(2);
  assert.deepEqual(sim.snapshot().dares, [0, 0, 0]);
  assert.ok(sim.duck && knockOut);
});
