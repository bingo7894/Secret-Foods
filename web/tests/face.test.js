// Level 15: the beauty booth that keeps the face, what becomes of the rest, and the clowns that everybody stares at. More about rides in fair.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ANYBODY, BOAR, COP, DEER, K, OCTO, P, PLATE, RECIPES, S, dishOf, fits, isChoppable, isCutMeat, partOf, sourceOf, speciesOf } from '../shared/sim.js';
import { RIDES, rideFree } from '../shared/rides.js';
import { clowns, paradeAt, startTwist } from '../shared/twists.js';
import { at, inRestroom, lay, popups, press, run, seat, setup, stand, station, swing, use, wait } from './kit.js';

const LEVEL = 15, R = RIDES.facial;
/** Somebody has their face done. */
function rider(sp = BOAR) {
  const game = setup({ level: LEVEL }), { sim, map } = game, c = Object.assign(seat(sim, sp, 0, { dish: 'garden' }), { left: 40, max: 80 });
  sim.goBreak(c, 'facial', '', '');
  Object.assign(c, map.facial.spots[0], { way: [] });
  sim.arrived(c);
  sim.step();
  return { ...game, c, st: station(sim, 'facial') };
}
/** The lever, the wait, and the face in the hands of the chef. */
function peeled(sp) {
  const game = rider(sp), { sim, p, st } = game;
  use(sim, p, 'facial');
  const { body } = st;
  run(sim, R.time + 0.05);
  use(sim, p, 'facial');
  return { ...game, body };
}
/** The chef takes hold of a body. */
function drag(sim, p, b) {
  p.held = null;
  at(p, b.x, b.z + 0.5, 0, -1);
  sim.grabBody(p, b);
  assert.equal(p.drag, b);
}

test('a face has to be grilled, and then it goes with lettuce and tomato', () => {
  assert.deepEqual([isCutMeat(K.FACE), isChoppable(K.FACE), partOf(K.FACE), partOf(K.GRL_FACE)], [true, false, 0, P.FACE]);
  assert.deepEqual(sourceOf(P.FACE), { sp: -1, fill: false, ride: 'facial', raw: K.FACE });
  assert.equal(speciesOf(K.FACE), -1);
  assert.equal(dishOf(PLATE + P.FACE + P.LETTUCE + P.TOMATO), 'crispy');
  assert.equal(RECIPES.crispy.meat, ANYBODY);
  assert.ok(fits(P.TOMATO, P.FACE, ['thighs', 'crispy']) && !fits(P.CARROT, P.FACE, ['thighs', 'crispy']) && !fits(P.THIGH, P.FACE, ['thighs', 'crispy']));
});

test('the lever: one face, and whoever had it lies in front of the booth for good', () => {
  const { sim, p, c, st, map } = rider(OCTO), q = map.facial.spots[0];
  use(sim, p, 'facial');
  assert.ok(!sim.customers.includes(c) && st.body?.sp === OCTO && !st.item);
  assert.deepEqual([sim.bonks, sim.tally.gone[OCTO], sim.tally.peeled, sim.tally.fried], [1, 1, 1, 0]);
  run(sim, R.time - 0.2);
  assert.ok(!st.item);
  run(sim, 0.3);
  assert.deepEqual([st.item.k, st.more, st.done], [K.FACE, 0, true]);
  assert.ok(!rideFree(sim, 'facial'), 'not before somebody took the face');
  const b = st.body;
  popups(sim);
  use(sim, p, 'facial');
  assert.equal(p.held.k, K.FACE);
  assert.deepEqual([st.item, st.body, sim.bodies.length], [null, null, 1]);
  assert.deepEqual([b.stuck, b.cut, b.x, b.z], ['', ['facial'], q.x, q.z]);
  assert.deepEqual(sim.snapshot().bodies[0].cut, ['facial']);
  assert.ok(popups(sim).includes(R.words[2]) && rideFree(sim, 'facial'));
  assert.equal(sim.evidenceCount(), 1);
  assert.equal(sim.goos.length, 0);
  run(sim, 90);
  assert.ok(sim.bodies.includes(b), 'nobody wakes up without a face');
});

test('the rest of them can be hidden, and still makes the usual meat', () => {
  const { sim, p, body } = peeled(DEER);
  drag(sim, p, body);
  const stall = sim.hides.find((h) => h.kind === 'dumpster');
  stand(sim, p, stall, 1.5);
  press(sim, p);
  assert.ok(body.hidden && stall.body === body);
  const again = peeled(BOAR), mill = station(again.sim, 'processor');
  drag(again.sim, again.p, again.body);
  stand(again.sim, again.p, mill);
  press(again.sim, again.p);
  assert.equal(mill.proc, BOAR);
  run(again.sim, 12);
  assert.equal(mill.item.k, K.RAW_BOAR);
});

test('nobody loses their face twice, but there is always the massage chair', () => {
  const { sim, p, body } = peeled(DEER), st = station(sim, 'facial'), chair = station(sim, 'chair');
  drag(sim, p, body);
  stand(sim, p, st);
  popups(sim);
  press(sim, p);
  assert.ok(popups(sim).includes('NOTHING LEFT TO TAKE!') && p.drag === body && !st.body);
  stand(sim, p, chair);
  press(sim, p);
  assert.ok(!p.drag && chair.body === body);
  run(sim, RIDES.chair.time + 0.1);
  assert.equal(chair.item.k, K.THIGH);
  assert.deepEqual([sim.tally.peeled, sim.tally.fried, sim.bonks], [1, 1, 1]);
});

test('a body from elsewhere can be peeled as well, officers included', () => {
  for (const sp of [BOAR, COP]) {
    const { sim, p } = setup({ level: LEVEL }), st = station(sim, 'facial'), b = lay(sim, sp, 3.6, 3.6);
    drag(sim, p, b);
    stand(sim, p, st);
    press(sim, p);
    assert.ok(st.body === b && b.stuck === 'facial');
    run(sim, R.time + 0.1);
    use(sim, p, 'facial');
    assert.deepEqual([p.held?.k, b.cut, b.wake], [K.FACE, ['facial'], Infinity]);
  }
});

test('the face goes on the grill as it is', () => {
  const { sim, p } = peeled(BOAR), grill = station(sim, 'grill');
  use(sim, p, 'grill');
  assert.equal(grill.item.k, K.FACE);
  run(sim, 6);
  assert.equal(grill.item.k, K.GRL_FACE);
  use(sim, p, 'grill');
  assert.equal(p.held.k, K.GRL_FACE);
  const plate = station(sim, 'plate');
  plate.item = sim.makeItem(PLATE + P.LETTUCE + P.TOMATO);
  use(sim, p, 'plate');
  assert.equal(p.held, null);
  assert.equal(dishOf(plate.item.k), 'crispy');
});

test('an order for a crispy face sends somebody to the booth, and a guest pays for it', () => {
  const { sim, p } = setup({ level: LEVEL }), a = seat(sim, BOAR, 0, { dish: 'crispy' }), b = seat(sim, DEER, 1, { dish: 'garden' });
  assert.equal(sim.wantedRide(), 'facial');
  a.sat = b.sat = 5;
  sim.sendOnBreak();
  assert.deepEqual([a.st, b.st, b.where], [S.SEATED, S.GOING_SMOKING, 'facial']);
  for (const k of [K.FACE, K.GRL_FACE, PLATE + P.FACE]) {
    sim.items = [sim.makeItem(k)];
    assert.equal(sim.wantedRide(), '', `there is one in the house: ${k}`);
  }
  p.held = sim.makeItem(PLATE + RECIPES.crispy.parts);
  const q = sim.approach(a);
  at(p, q.x, q.z);
  press(sim, p);
  assert.ok(a.served && sim.cash >= RECIPES.crispy.price);
});

test('the parade: everybody turns to the street, and what happens in their back stays unseen', () => {
  const { sim, map } = setup({ level: LEVEL }), c = seat(sim, BOAR, 1, { dish: 'garden' }), w = inRestroom(sim, DEER, 2), back = { x: c.x, z: c.z - 1.6 }, ahead = { x: c.x, z: c.z + 1.6 };
  c.left = c.max = 900;
  assert.equal(paradeAt(map, sim.twist), null);
  startTwist(sim, 'parade', 3);
  assert.equal(paradeAt(map, sim.twist), null, 'only the horn so far');
  run(sim, 3.1);
  const x0 = paradeAt(map, sim.twist).x;
  assert.ok(x0 < map.rim.x0 && paradeAt(map, sim.twist).z > map.rim.z1);
  while (paradeAt(map, sim.twist).x < c.x) sim.step(); // it is right in front of them now
  for (const o of [c, w]) {
    const car = paradeAt(map, sim.twist), a = Math.atan2(car.x - o.x, car.z - o.z);
    assert.ok(Math.cos(o.r - a) > 0.97 && Math.cos(Math.atan2(o.fx, o.fz) - a) > 0.97, 'follows it with their eyes');
  }
  assert.ok(sim.canSee(c, ahead) && !sim.canSee(c, back));
  run(sim, 5);
  assert.ok(paradeAt(map, sim.twist).x > c.x + 1);
  run(sim, 6);
  assert.equal(sim.twist, null);
  run(sim, 1.5);
  assert.equal(c.fz, 0, 'back to the plate');
});

test('the parade: whoever is on their feet stands still, but not in panic', () => {
  const { sim, map } = setup({ level: LEVEL }), c = sim.spawnCustomer(DEER, 1, { dish: 'garden' }), r = sim.spawnCustomer(BOAR, 2, { dish: 'garden' });
  run(sim, 0.4);
  startTwist(sim, 'parade', 0);
  sim.panic(r, 'SAW YOU!');
  assert.deepEqual([clowns(sim, r), clowns(sim, c)], [null, paradeAt(map, sim.twist)]);
  run(sim, 0.2);
  const { x, z } = c;
  run(sim, 3);
  assert.deepEqual([c.x, c.z, c.mv], [x, z, false]);
  assert.ok(!sim.customers.includes(r) || Math.hypot(r.x - map.entrance.x, r.z - map.entrance.z) > 0.5 || r.st === S.PANIC);
  run(sim, 10);
  run(sim, 9);
  assert.equal(c.st, S.SEATED, 'goes on afterwards');
});

test('the parade: the last row can be cleared from behind, the first one cannot', () => {
  const go = (victim, other) => {
    const { sim, p, map } = setup({ level: LEVEL }), a = seat(sim, BOAR, victim, { dish: 'garden' }), w = seat(sim, DEER, other, { dish: 'garden' });
    at(p, a.x, a.z - 1);
    swing(sim, p);
    assert.ok(sim.customers.includes(a), 'too public');
    startTwist(sim, 'parade', 0);
    while (paradeAt(map, sim.twist).x < a.x) sim.step();
    at(p, a.x, a.z - 0.9);
    swing(sim, p);
    assert.ok(!sim.customers.includes(a));
    assert.equal(sim.tally.parade, 1);
    assert.equal(sim.tally.dark, 0);
    return w;
  };
  assert.notEqual(go(0, 1).st, S.PANIC, 'nobody sits behind the table in the north');
  assert.equal(go(1, 0).st, S.PANIC, 'but that one sees everything between them and the street');
});

test('the parade is only for guests: a ride goes on, and the police keep their eyes open', () => {
  const { sim, c } = rider(BOAR), r = c.r;
  startTwist(sim, 'parade', 0);
  run(sim, 2);
  assert.deepEqual([c.on, c.r], ['facial', r]);
  assert.equal(clowns(sim, c), null);
});

test('lessons of level 15 can be learned', () => {
  const { sim, p } = setup({ level: LEVEL, lessons: true, open: false });
  sim.openShop();
  assert.equal(sim.lesson, 'peel');
  run(sim, 14);
  const c = sim.customers.find((o) => o.id === sim.star);
  assert.equal(c.on, 'facial');
  run(sim, 20);
  assert.equal(c.on, 'facial', 'waits for the lever');
  use(sim, p, 'facial');
  wait(sim, p, 0.1);
  run(sim, R.time + 0.2);
  assert.equal(sim.lesson, 'skin');
  use(sim, p, 'facial');
  run(sim, 0.2);
  assert.equal(sim.lesson, 'skin', 'raw is not enough');
  use(sim, p, 'grill');
  run(sim, 6);
  assert.equal(sim.lesson, '');
});
