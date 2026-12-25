// The night fair, levels 14 and up: rides that guests enjoy until somebody pulls the lever. Rules in shared/rides.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ANYBODY, BOAR, DEER, K, OCTO, P, PLATE, RECIPES, S, dishOf, fits, handTarget, isChoppable, isCutMeat, partOf, reachFor, sourceOf, speciesOf } from '../shared/sim.js';
import { ASH, RIDES, rideFree } from '../shared/rides.js';
import { startTwist } from '../shared/twists.js';
import { LEVELS, mapOf } from '../shared/levels.js';
import { at, lay, popups, press, run, seat, setup, stand, station, swing, use, wait } from './kit.js';

const FAIR = LEVELS.map((l, i) => (l.world === 4 ? i + 1 : 0)).filter(Boolean);
/** Somebody sits on the ride. */
function rider(kind = 'chair', sp = BOAR, level = LEVELS.findIndex((l) => l.has.includes(kind)) + 1) {
  const game = setup({ level }), { sim, map } = game, c = Object.assign(seat(sim, sp, 0, { dish: 'garden' }), { left: 40, max: 80 });
  sim.goBreak(c, kind, '', '');
  Object.assign(c, map[kind].spots[0], { way: [] });
  sim.arrived(c);
  sim.step();
  return { ...game, c, st: station(sim, kind) };
}

test('the thigh is ready to serve, and the dish does not ask for a species', () => {
  assert.equal(partOf(K.THIGH), P.THIGH);
  assert.deepEqual(sourceOf(P.THIGH), { sp: -1, fill: false, ride: 'chair', raw: K.THIGH });
  assert.deepEqual([speciesOf(K.THIGH), isCutMeat(K.THIGH), isChoppable(K.THIGH)], [-1, false, false]);
  assert.equal(dishOf(PLATE + P.THIGH + P.LETTUCE + P.CARROT), 'thighs');
  assert.equal(RECIPES.thighs.meat, ANYBODY);
  assert.ok(Object.values(P).every((b) => b < PLATE));
  assert.ok(fits(P.LETTUCE, P.THIGH, ['thighs']) && !fits(P.TOMATO, P.THIGH, ['thighs']));
});

test('every level of the fair has the ride for each of its dishes, and only known ones', () => {
  assert.ok(FAIR.length && FAIR[0] === 14);
  for (const n of FAIR) {
    const map = mapOf(n), need = LEVELS[n - 1].menu.map((id) => RECIPES[id].ride).filter(Boolean);
    assert.ok(need.length);
    for (const k of map.rides) assert.ok(RIDES[k] && map[k].spots.length === 1 && map[k].seat && map[k].door);
    for (const k of need) assert.ok(map.rides.includes(k));
  }
});

test('a guest takes a ride, sees nothing, and comes back in a better mood', () => {
  const { sim, c, st, map } = rider();
  assert.deepEqual([c.on, c.st, st.rider], ['chair', S.IN_SMOKING, c.id]);
  assert.ok(Math.hypot(c.x - map.chair.seat.x, c.z - map.chair.seat.z) < 0.01 && c.y > 0);
  assert.equal(sim.snapshot().customers[0].on, 'chair');
  lay(sim, BOAR, c.x, c.z + 1.2); // right in front of them
  run(sim, 3);
  assert.equal(c.st, S.IN_SMOKING);
  sim.bodies = [];
  assert.ok(!rideFree(sim, 'chair'));
  run(sim, 9);
  assert.deepEqual([c.on, c.y, c.st], ['', 0, S.ENTERING]);
  assert.equal(c.left, 50);
  assert.ok(rideFree(sim, 'chair'));
  run(sim, 8);
  assert.equal(c.st, S.SEATED);
});

test('the lever: a few seconds later there are two thighs, and at last only ash', () => {
  const { sim, p, c, st, map } = rider('chair', OCTO), R = RIDES.chair;
  use(sim, p, 'chair');
  assert.ok(!sim.customers.includes(c) && st.body?.sp === OCTO && !st.item);
  assert.deepEqual([sim.bonks, sim.tally.gone[OCTO], sim.tally.fried], [1, 1, 1]);
  assert.equal(p.work, sim.stations.indexOf(st));
  assert.equal(sim.evidenceCount(), 1);
  assert.equal(handTarget(p, map, sim), null, 'nobody can be pulled out of there');
  press(sim, p);
  assert.ok(popups(sim).includes('NOT DONE YET!'));
  sim.command(p.id, 0, 1, 0); // it does not need the chef any more
  assert.equal(p.work, -1);
  run(sim, R.time + 0.05);
  assert.deepEqual([st.item.k, st.more, st.done], [K.THIGH, 1, true]);
  const { body } = sim.snapshot().stations[sim.stations.indexOf(st)];
  assert.deepEqual(body, { id: st.body.id, sp: OCTO, flat: true });
  use(sim, p, 'chair');
  assert.equal(p.held.k, K.THIGH);
  p.held = sim.makeItem(PLATE + P.LETTUCE); // the second one straight onto a plate
  press(sim, p);
  assert.equal(p.held.k, PLATE + P.LETTUCE + P.THIGH);
  assert.deepEqual([st.item, st.body, sim.bodies.length], [null, null, 0]);
  assert.equal(sim.goos.length, 1);
  assert.equal(sim.goos[0].sp, ASH);
  p.held = null;
  p.cd = 0;
  sim.knifeKey(p);
  p.cd = 0;
  sim.knifeKey(p);
  assert.equal(sim.evidenceCount(), 0);
  assert.ok(rideFree(sim, 'chair'));
});

test('whoever sees the lever go down runs, and so does whoever finds the rest', () => {
  const { sim, p, st, map } = rider(), w = Object.assign(seat(sim, DEER, 1), { st: S.CHECKING, x: map.chair.spots[0].x - 0.6, z: map.chair.spots[0].z + 1.6, fx: 0, fz: -1, r: Math.PI, y: 0 });
  w.mind.look = { x: st.x, z: st.z };
  use(sim, p, 'chair');
  assert.equal(w.st, S.PANIC);
  const again = rider();
  use(again.sim, again.p, 'chair');
  run(again.sim, 4);
  const late = Object.assign(seat(again.sim, DEER, 1), { st: S.CHECKING, x: map.chair.spots[0].x, z: map.chair.spots[0].z + 1, fx: 0, fz: -1, r: Math.PI, y: 0, look: 9 });
  late.mind.look = { x: st.x, z: st.z };
  run(again.sim, 1.6);
  assert.equal(late.st, S.PANIC);
});

test('a body from elsewhere gets the same treatment, but only on a free seat', () => {
  const { sim, p, st, c } = rider(), b = lay(sim, DEER, 0, 0);
  stand(sim, p, st);
  Object.assign(b, { x: p.x, z: p.z });
  sim.grabBody(p, b);
  popups(sim);
  press(sim, p);
  assert.ok(popups(sim).includes('THIS SEAT IS TAKEN!') && p.drag === b);
  sim.removeCustomer(c);
  sim.step();
  assert.equal(sim.stations[reachFor(p, sim.map, sim).station], st);
  press(sim, p);
  assert.ok(!p.drag && st.body === b && b.stuck === 'chair' && sim.bodies.includes(b));
  run(sim, RIDES.chair.time + 0.1);
  assert.equal(st.item.k, K.THIGH);
  assert.equal(sim.bonks, 0, 'that one was counted when the knife came down');
});

test('an order for thighs sends somebody to the chair, rather not the one who ordered', () => {
  const { sim } = setup({ level: 14 }), a = seat(sim, BOAR, 0, { dish: 'thighs' });
  assert.deepEqual([sim.wantedRide(), sim.wanted()], ['chair', -1]);
  const b = seat(sim, DEER, 1, { dish: 'garden' });
  a.sat = b.sat = 5;
  sim.sendOnBreak();
  assert.deepEqual([a.st, b.st, b.where], [S.SEATED, S.GOING_SMOKING, 'chair']);
  sim.items.push(sim.makeItem(K.THIGH));
  assert.equal(sim.wantedRide(), '', 'there is one in the house');
  sim.items = [];
  station(sim, 'plate').item = sim.makeItem(PLATE + P.THIGH);
  assert.equal(sim.wantedRide(), '');
  const c = seat(sim, OCTO, 2, { dish: 'boar' });
  assert.equal(sim.wanted(), BOAR);
  assert.equal(c.meat, BOAR);
});

test('the knife still works on somebody in the chair, and leaves the usual mess', () => {
  const { sim, p, c, st, map } = rider('chair', DEER), q = map.chair.spots[0];
  at(p, q.x, q.z, 0, -1);
  swing(sim, p);
  assert.ok(!sim.customers.includes(c) && !st.body && sim.bodies.length === 1);
  assert.ok(Math.hypot(sim.bodies[0].x - q.x, sim.bodies[0].z - q.z) < 0.01, 'they lie in front of it');
  assert.ok(sim.goos.length && sim.items.some((i) => i.k === K.ANTLER));
});

test('fireworks: everybody looks up', () => {
  const { sim, p } = setup({ level: 14, twists: true }), c = Object.assign(seat(sim), { patience: 1e9 }), q = { x: c.x + Math.sin(c.r), z: c.z + Math.cos(c.r) };
  sim.due = [];
  assert.ok(sim.canSee(c, q));
  startTwist(sim, 'fireworks', 0);
  sim.step();
  assert.ok(!sim.canSee(c, q));
  const r = rider();
  startTwist(r.sim, 'fireworks', 0);
  use(r.sim, r.p, 'chair');
  assert.equal(r.sim.tally.rocket, 1);
  run(sim, 12);
  assert.ok(sim.canSee(c, q) && !sim.twist && p);
});

test('lessons of level 14 can be learned', () => {
  const { sim, p } = setup({ level: 14, lessons: true, open: false });
  sim.openShop();
  assert.equal(sim.lesson, 'zap');
  run(sim, 12);
  const c = sim.customers.find((o) => o.id === sim.star);
  assert.equal(c.on, 'chair');
  run(sim, 20);
  assert.equal(c.on, 'chair', 'waits for the lever');
  use(sim, p, 'chair');
  wait(sim, p, 0.1);
  run(sim, 4);
  assert.equal(sim.lesson, 'legs');
  use(sim, p, 'chair');
  p.held = null;
  use(sim, p, 'chair');
  run(sim, 0.1);
  assert.equal(sim.lesson, '');
});
