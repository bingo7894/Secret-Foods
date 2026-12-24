// The castle, levels 11 to 13: hooks, fillings, the dishes made of them, and the surprises up there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACT, BOAR, COP, DEER, K, OCTO, P, PLATE, RECIPES, CUT, GUT_TIME, S, SPECIES, dishOf, fits, isCutMeat, isGrilled, partOf, sourceOf, speciesOf, towed } from '../shared/sim.js';
import { BOOM, FEAST, FRIGHT, startTwist } from '../shared/twists.js';
import { LEVELS, mapOf } from '../shared/levels.js';
import { at, inRestroom, lay, popups, press, run, seat, setup, stand, station, swing, use, wait } from './kit.js';

const CASTLE = LEVELS.map((l, i) => (l.world === 3 ? i + 1 : 0)).filter(Boolean);
/** Somebody hangs on the first hook. */
function hang(sp = BOAR, level = 13) {
  const game = setup({ level }), { sim, p } = game, hook = station(sim, 'hook');
  stand(sim, p, hook);
  const b = lay(sim, sp, p.x, p.z);
  sim.grabBody(p, b);
  press(sim, p);
  return { ...game, hook, b };
}

test('three levels in the castle, each with one more dish', () => {
  assert.deepEqual(CASTLE, [11, 12, 13]);
  assert.deepEqual(CASTLE.map((n) => LEVELS[n - 1].menu.filter((id) => RECIPES[id].fill).length), [1, 2, 3]);
  assert.deepEqual(CASTLE.map((n) => mapOf(n).stations.filter((s) => s.kind === 'hook').length), [1, 2, 2]);
});

test('item kinds: fillings go straight on the grill and then on a plate', () => {
  for (const [sp, raw, bit] of [[BOAR, K.LINK_BOAR, P.LINK_BOAR], [DEER, K.LINK_DEER, P.LINK_DEER], [OCTO, K.INK_OCTO, P.INK]]) {
    assert.equal(SPECIES[sp].fill, raw);
    assert.ok(isCutMeat(raw) && !partOf(raw) && isGrilled(raw + 4));
    assert.equal(partOf(raw + 4), bit);
    assert.deepEqual([speciesOf(raw), speciesOf(raw + 4), sourceOf(bit)], [sp, sp, { sp, fill: true }]);
  }
  assert.equal(dishOf(PLATE + (P.BUN | P.LINK_BOAR | P.TOMATO)), 'hotdog');
  assert.ok(fits(P.BUN, P.LINK_BOAR, ['hotdog']) && !fits(P.BUN, P.LINK_BOAR, ['boar']));
  for (const k of [K.CAKE, K.DONUT, K.SODA, K.CAP, K.LETTUCE]) assert.equal(speciesOf(k), -1);
});

test('nobody ever wakes up on a hook, and nobody counts them as evidence', () => {
  const { sim, p, hook, b } = hang();
  assert.equal(p.drag, null);
  assert.equal(hook.body, b);
  Object.assign(b, { wake: 1, wakeMax: 25 }); // about to wake up
  run(sim, 40);
  assert.ok(sim.bodies.includes(b));
  assert.equal(b.wake, 1);
  assert.equal(sim.evidenceCount(), 0);
  assert.deepEqual(sim.snapshot().stations[sim.stations.indexOf(hook)].body, { id: b.id, sp: BOAR, flat: false });
  assert.equal(sim.snapshot().bodies.length, 0);
});

test('one guest for each hook', () => {
  const { sim, p, hook } = hang();
  const b = lay(sim, DEER, p.x, p.z);
  sim.grabBody(p, b);
  popups(sim);
  press(sim, p);
  assert.equal(p.drag, b);
  assert.equal(hook.body.sp, BOAR);
  assert.ok(popups(sim).includes('THIS HOOK IS TAKEN!'));
});

test('the pointed knife opens the belly, then everything is pulled out. A step aside only pauses it', () => {
  const { sim, p, hook, b } = hang(), heard = () => sim.takeEvents().filter((e) => e.t === 's').map((e) => e.n);
  heard();
  press(sim, p);
  wait(sim, p, GUT_TIME * CUT * 0.8);
  assert.deepEqual(heard(), ['slice']);
  wait(sim, p, GUT_TIME * (0.5 - CUT * 0.8));
  assert.ok(heard().every((k) => k === 'tug'));
  assert.ok(hook.prog > 0 && !hook.item);
  sim.command(p.id, 1, 0, 0);
  wait(sim, p, GUT_TIME);
  assert.ok(!hook.item, 'walked away');
  stand(sim, p, hook);
  press(sim, p);
  wait(sim, p, GUT_TIME / 2 + 0.1);
  assert.equal(hook.item?.k, K.LINK_BOAR);
  assert.ok(b.flat);
  assert.ok(popups(sim).includes('SPLORCH! SAUSAGES!'));
  // first the filling, then the body: light, and it never wakes up any more
  press(sim, p);
  assert.equal(p.held?.k, K.LINK_BOAR);
  assert.equal(hook.item, null);
  p.held = null;
  press(sim, p);
  assert.equal(p.drag, b);
  assert.equal(hook.body, null);
  assert.equal(towed(b), null);
  assert.equal(b.wakeMax, 0);
  use(sim, p, 'processor');
  assert.equal(station(sim, 'processor').proc, BOAR);
  run(sim, 3);
  assert.equal(station(sim, 'processor').item.k, K.RAW_BOAR);
});

test('every species has its own filling, officers are full of donuts', () => {
  for (const [sp, k] of [[DEER, K.LINK_DEER], [OCTO, K.INK_OCTO], [COP, K.DONUT]]) {
    const { sim, p, hook } = hang(sp);
    press(sim, p);
    wait(sim, p, GUT_TIME + 0.1);
    assert.equal(hook.item.k, k);
    assert.equal(sim.tally.donuts, sp === COP ? 1 : 0);
  }
});

test('from the hook to the table: a hot dog', () => {
  const { sim, p } = hang();
  press(sim, p);
  wait(sim, p, GUT_TIME + 0.1);
  press(sim, p);
  use(sim, p, 'grill');
  run(sim, 4.2);
  use(sim, p, 'grill');
  assert.equal(p.held.k, K.GRL_LINK_BOAR);
  const plate = station(sim, 'plate');
  plate.item = sim.makeItem(PLATE + P.BUN + P.TOMATO);
  use(sim, p, 'plate');
  assert.equal(dishOf(plate.item.k), 'hotdog');
  use(sim, p, 'plate');
  const c = seat(sim, DEER, 1, { dish: 'hotdog' });
  Object.assign(p, sim.approach(c));
  press(sim, p);
  assert.equal(c.served, 1);
  assert.ok(sim.cash >= RECIPES.hotdog.price);
});

test('an order for a filling makes a guest of that kind leave the table, until one is in the house', () => {
  const { sim } = setup({ level: 13 }), c = seat(sim, DEER, 1, { dish: 'hotdog' });
  assert.equal(c.meat, BOAR);
  assert.equal(sim.wanted(), BOAR);
  const b = lay(sim, BOAR, 4, 1.5);
  assert.equal(sim.wanted(), -1);
  b.flat = true; // the filling is gone, chopped boar does not help
  assert.equal(sim.wanted(), BOAR);
  const it = sim.makeItem(K.GRL_LINK_BOAR);
  sim.items.push(it);
  assert.equal(sim.wanted(), -1);
});

test('the chute leads into the cellar, guests and inspectors never go there', () => {
  for (const n of CASTLE) {
    const { sim, p, map } = setup({ level: n }), { cellar } = map.rooms, inside = (q) => q.x > cellar.x0 && q.z > cellar.z0;
    stand(sim, p, map.chute);
    sim.grabBody(p, lay(sim, BOAR, p.x, p.z));
    press(sim, p);
    run(sim, 3);
    assert.ok(inside(sim.bodies[0]) && !sim.bodies[0].hidden);
    assert.equal(map.guests.near(map.chute.out), null);
    assert.ok(![...map.patrol, ...map.inspect].some(inside));
    assert.ok(map.roam.path(map.entrance, map.chute.out), 'chefs get down there');
    assert.ok(map.level(4.6, 4) < -0.5 && map.level(-3, 3) === 0 && map.level(1, -2) === 0);
    const { stairs: q } = map.pit, half = map.level((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2);
    assert.ok(half < -0.1 && half > -0.5);
  }
});

test('thunder: nobody looks while it roars', () => {
  const { sim } = setup({ level: 11, twists: true }), c = Object.assign(seat(sim), { patience: 1e9 }), q = { x: c.x + Math.sin(c.r), z: c.z + Math.cos(c.r) };
  sim.due = [];
  assert.ok(sim.canSee(c, q));
  startTwist(sim, 'thunder', 0);
  run(sim, 0.8);
  assert.ok(sim.twist.boom > 0 && !sim.canSee(c, q));
  run(sim, BOOM);
  assert.ok(sim.canSee(c, q));
  run(sim, 15);
  assert.equal(sim.twist, null);
});

test('the king\'s feast changes every open order and pays more', () => {
  const { sim, p } = setup({ level: 12 }), c = seat(sim, BOAR, 1, { dish: 'garden' });
  c.left = 5;
  startTwist(sim, 'feast', 0);
  assert.deepEqual([c.dish, c.meat], [FEAST, -1]);
  assert.ok(c.left > 40);
  assert.equal(sim.nextOrder(BOAR), FEAST);
  p.held = sim.makeItem(PLATE + RECIPES[FEAST].parts);
  Object.assign(p, sim.approach(c));
  press(sim, p);
  assert.ok(sim.cash >= RECIPES[FEAST].price * 1.5);
  assert.equal(sim.tally.feast, 1);
});

test('the ghost petrifies one guest after the other, once each', () => {
  const { sim, p } = setup({ level: 13, twists: true }), a = seat(sim, BOAR, 1), c = inRestroom(sim, DEER, 2);
  sim.due = [];
  c.secluded = 9;
  startTwist(sim, 'ghost', 0);
  let hit = 0;
  for (let i = 0; i < 100 && !(a.booed && c.booed); i++) { run(sim, 0.1); if (a.fright > 0 && !hit) { hit = 1; assert.ok(!sim.canSee(a, { x: a.x + a.fx, z: a.z + a.fz })); } }
  assert.ok(hit && a.booed && c.booed, 'both met it');
  assert.ok(sim.snapshot().twist.x !== undefined);
  assert.equal(c.st, S.IN_RESTROOM, 'too scared to leave');
  at(p, c.x + 0.6, c.z, -1, 0); // in plain sight
  swing(sim, p);
  assert.ok(!sim.customers.includes(c));
  run(sim, FRIGHT + 12);
  assert.ok(a.fright <= 0);
  assert.equal(sim.tally.boo, 2);
});

test('lessons of level 11 can be learned', () => {
  const { sim, p } = setup({ level: 11, lessons: true, open: false });
  sim.openShop();
  assert.equal(sim.lesson, 'hang');
  run(sim, 12);
  const c = sim.customers.find((q) => q.id === sim.star);
  assert.equal(c.st, S.IN_RESTROOM);
  sim.knockOut(c);
  sim.removeCustomer(c);
  const b = sim.bodies[0], hook = station(sim, 'hook');
  stand(sim, p, hook);
  sim.grabBody(p, b);
  press(sim, p, ACT.INTERACT);
  run(sim, 0.1);
  assert.equal(sim.lesson, 'unzip');
  press(sim, p);
  wait(sim, p, GUT_TIME + 0.1);
  run(sim, 0.1);
  assert.equal(sim.lesson, '');
});
