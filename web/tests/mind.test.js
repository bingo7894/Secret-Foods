// The mind reader of the night fair, guests who have left their brain there, and the hypnotist. Rules in shared/rides.js and twists.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ANYBODY, BOAR, COP, DEER, K, OCTO, P, PLATE, RECIPES, S, dishOf, fits, isCutMeat, partOf, sourceOf, speciesOf } from '../shared/sim.js';
import { RIDES, rideFree } from '../shared/rides.js';
import { startTwist } from '../shared/twists.js';
import { LEVELS } from '../shared/levels.js';
import { playLevel } from './bot.js';
import { at, lay, popups, press, run, seat, setup, stand, station, swing, use, wait } from './kit.js';

const LEVEL = LEVELS.findIndex((l) => l.has.includes('mind')) + 1, R = RIDES.mind;
const open = (more = {}) => setup({ level: LEVEL, ...more });
/** Put a guest on the ride. */
function sitOn(sim, c, kind = 'mind') {
  sim.goBreak(c, kind, '', '');
  Object.assign(c, sim.map[kind].spots[0], { way: [] });
  sim.arrived(c);
  sim.step();
  return c;
}
/** A guest from table 0 sits at the mind reader's. */
function rider(sp = BOAR, dish = 'garden', more = {}) {
  const game = open(more), c = sitOn(game.sim, Object.assign(seat(game.sim, sp, 0, { dish }), { left: 40, max: 80 }));
  return { ...game, c, st: station(game.sim, 'mind') };
}
/** The whole visit: lever, brain, and back to the table. */
function mindless(sp = BOAR, dish = 'garden', more = {}) {
  const game = rider(sp, dish, more), { sim, p, c } = game;
  use(sim, p, 'mind');
  run(sim, R.time + 0.05);
  use(sim, p, 'mind');
  assert.equal(p.held.k, K.BRAIN);
  p.held = null;
  run(sim, 14);
  assert.equal(c.st, S.SEATED);
  popups(sim);
  return game;
}
/** Somebody goes to the restroom and does not come back. */
function takeOut(sim, p, c) {
  sim.goBreak(c, 'restroom', '', '');
  const q = sim.map.restroom.spots[c.at];
  Object.assign(c, { x: q.x, z: q.z, fx: q.fx, fz: q.fz, r: Math.atan2(q.fx, q.fz), way: [], st: S.IN_RESTROOM, secluded: 99 });
  at(p, c.x - c.fx * 0.6, c.z - c.fz * 0.6, c.fx, c.fz);
  p.held = null;
  swing(sim, p);
  assert.ok(!sim.customers.includes(c));
  return sim.bodies.at(-1);
}
const serve = (sim, p, c, dish) => { const q = sim.approach(c); at(p, q.x, q.z, c.x - q.x, c.z - q.z); p.held = sim.makeItem(PLATE + RECIPES[dish].parts); press(sim, p); };

test('the brain goes straight on the grill, and the dish does not ask for a species', () => {
  assert.deepEqual([isCutMeat(K.BRAIN), partOf(K.BRAIN), partOf(K.GRL_BRAIN), speciesOf(K.BRAIN)], [true, 0, P.BRAIN, -1]);
  assert.deepEqual(sourceOf(P.BRAIN), { sp: -1, fill: false, ride: 'mind', raw: K.BRAIN });
  assert.equal(dishOf(PLATE + P.BRAIN + P.TOMATO + P.CARROT), 'thought');
  assert.equal(RECIPES.thought.meat, ANYBODY);
  assert.ok(fits(P.TOMATO, P.BRAIN, ['thought']) && !fits(P.LETTUCE, P.BRAIN, ['thought']));
  const { sim, p } = open();
  p.held = sim.makeItem(K.BRAIN);
  use(sim, p, 'grill');
  run(sim, 4.1);
  assert.equal(station(sim, 'grill').item.k, K.GRL_BRAIN);
});

test('the lever: one brain, no body, and nobody is counted as gone', () => {
  const { sim, p, c, st } = rider(DEER);
  use(sim, p, 'mind');
  assert.ok(!sim.customers.includes(c) && st.body?.guest === c && sim.inside().includes(c));
  assert.deepEqual([sim.bonks, sim.tally.gone[DEER], sim.tally.scooped, sim.evidenceCount()], [0, 0, 1, 1]);
  assert.ok(!JSON.stringify(sim.snapshot()).includes('guest'));
  press(sim, p);
  assert.ok(popups(sim).includes('NOT DONE YET!'));
  run(sim, R.time + 0.05);
  assert.deepEqual([st.item.k, st.more, st.done], [K.BRAIN, 0, true]);
  run(sim, 5); // there is no hurry
  assert.equal(st.item.k, K.BRAIN);
  use(sim, p, 'mind');
  assert.equal(p.held.k, K.BRAIN);
  assert.deepEqual([st.item, st.body, sim.bodies.length, sim.evidenceCount()], [null, null, 0, 0]);
  assert.ok(sim.customers.includes(c) && c.blank && c.on === 'mind' && !rideFree(sim, 'mind'));
  assert.equal(sim.snapshot().stations[sim.stations.indexOf(st)].rider, 0, 'there is nothing to pull the lever for');
  p.held = null;
  use(sim, p, 'mind');
  assert.ok(popups(sim).includes('NOTHING LEFT TO TAKE!') && sim.customers.includes(c));
  run(sim, 2);
  assert.deepEqual([c.on, c.st, c.y], ['', S.ENTERING, 0]);
  assert.ok(rideFree(sim, 'mind'));
  run(sim, 12);
  assert.deepEqual([c.st, c.table, c.seat], [S.SEATED, 0, 0]);
  assert.ok(sim.snapshot().customers[0].blank);
});

test('the table stays theirs, and the house counts them, while they sit there', () => {
  const { sim, p, c } = rider();
  for (const t of [1, 2, 3, 4]) seat(sim, DEER, t);
  use(sim, p, 'mind');
  assert.equal(sim.freeTable(), -1);
  assert.notDeepEqual(sim.freeSeat(), [0, 0]);
  assert.equal(sim.inside().length, 5);
  run(sim, R.time + 0.05);
  for (const o of [...sim.customers]) if (o.table > 0) sim.removeCustomer(o);
  use(sim, p, 'mind');
  p.held = null;
  run(sim, 14);
  assert.equal(c.st, S.SEATED);
});

test('they see nothing, whatever happens in front of them, and nothing makes them curious', () => {
  const { sim, p, c } = mindless(), q = { x: c.x + Math.sin(c.r) * 0.9, z: c.z + Math.cos(c.r) * 0.9 };
  assert.equal(sim.snapshot().customers[0].see, 0);
  lay(sim, BOAR, q.x, q.z);
  sim.goos.push({ id: 999, sp: BOAR, ...q, scrub: 0 });
  sim.toys.push({ id: 998, x: q.x, z: q.z, left: 5, beat: 9 });
  sim.noise = 3;
  p.charge = 1;
  c.left = 5;
  run(sim, 4);
  assert.deepEqual([c.st, c.notice, c.mind.left, c.mind.scared, c.fz], [S.SEATED, 0, 0, 0, 0]);
  assert.ok(!popups(sim).some((t) => /WITNESS|SAW|KNIFE|HELLO|STOMACH|COOKING/.test(t)));
  assert.equal(sim.witness({ ...q }), false);
});

test('a neighbour does not miss them, and they miss nobody', () => {
  const { sim, p, c } = rider(BOAR), near = seat(sim, DEER, 1), other = seat(sim, OCTO, 2);
  use(sim, p, 'mind');
  assert.equal(near.mind.miss, 0);
  run(sim, R.time + 0.05);
  use(sim, p, 'mind');
  p.held = null;
  run(sim, 14);
  assert.equal(c.st, S.SEATED);
  sim.removeCustomer(other);
  takeOut(sim, p, near);
  assert.equal(c.mind.miss, 0);
  const next = seat(sim, OCTO, 1);
  takeOut(sim, p, c);
  assert.equal(next.mind.miss, 0);
});

test('they eat whatever is finished and pay for it, but whoever ordered it comes first', () => {
  const { sim, p, c } = mindless(BOAR, 'deer'), before = sim.cash;
  assert.deepEqual([c.meat, c.dish, sim.wanted()], [-1, 'rainbow', -1]);
  assert.ok(c.left > 60, 'they have forgotten how long they have been waiting');
  serve(sim, p, c, 'octo');
  assert.ok(!p.held && c.served && c.dish === 'octo');
  assert.ok(sim.cash - before >= RECIPES.octo.price);
  assert.equal(sim.tally.wrong, 0);
  run(sim, 8);
  assert.ok(![S.SEATED].includes(c.st));
  run(sim, 30);
  assert.ok(!sim.customers.includes(c), 'full and happy they go home');
  const two = mindless(BOAR), b = Object.assign(seat(two.sim, DEER, 0, { seat: 1, dish: 'crunch' })), q = two.sim.approach(two.c);
  at(two.p, q.x, q.z, two.c.x - q.x, 0);
  Object.assign(b, { x: two.c.x + 0.5, z: two.c.z + 0.6 });
  two.p.held = two.sim.makeItem(PLATE + RECIPES.crunch.parts);
  press(two.sim, two.p);
  assert.deepEqual([b.served, two.c.served], [1, 0]);
});

test('a brain for somebody who has none', () => {
  const { sim, p, c } = mindless(OCTO);
  serve(sim, p, c, 'thought');
  assert.equal(sim.tally.brainy, 1);
  assert.ok(popups(sim).includes('THAT FILLS THE GAP!'));
  const plain = open(), g = seat(plain.sim, BOAR, 0, { dish: 'thought' });
  serve(plain.sim, plain.p, g, 'thought');
  assert.deepEqual([g.served, plain.sim.tally.brainy], [1, 0]);
});

test('a plate that is not finished, raw meat and soda work as with anybody', () => {
  const { sim, p, c } = mindless(), q = sim.approach(c);
  at(p, q.x, q.z, c.x - q.x, 0);
  p.held = sim.makeItem(PLATE + P.TOMATO);
  press(sim, p);
  assert.ok(popups(sim).includes('THIS PLATE IS NOT FINISHED!') && !c.served);
  p.held = sim.makeItem(K.SODA);
  press(sim, p);
  assert.deepEqual([p.held, c.st], [null, S.GOING_RESTROOM]);
});

test('later the knife works on them, the body keeps the scar and never wakes up, and there is no second brain', () => {
  const { sim, p, c, st } = mindless(BOAR), b = takeOut(sim, p, c);
  assert.deepEqual([b.cut, b.guest, sim.bonks, sim.tally.gone[BOAR]], [['mind'], undefined, 1, 1]);
  assert.ok(sim.items.some((i) => i.k === K.CAP) && sim.goos.length);
  sim.startClock(b);
  assert.equal(b.wakeMax, 0);
  stand(sim, p, st);
  sim.grabBody(p, b);
  popups(sim);
  press(sim, p);
  assert.ok(popups(sim).includes('NOTHING LEFT TO TAKE!') && p.drag === b);
  use(sim, p, 'chair');
  assert.equal(station(sim, 'chair').body, b, 'but the legs are still there');
  assert.deepEqual(sim.snapshot().stations[sim.map.station('chair')].body.cut, ['mind']);
});

test('somebody who was dragged there stays a body', () => {
  const { sim, p } = open(), st = station(sim, 'mind'), b = lay(sim, COP, 0, 0);
  stand(sim, p, st);
  Object.assign(b, { x: p.x, z: p.z });
  sim.grabBody(p, b);
  press(sim, p);
  assert.ok(st.body === b && !p.drag);
  run(sim, R.time + 0.05);
  use(sim, p, 'mind');
  assert.equal(p.held.k, K.BRAIN);
  assert.ok(sim.bodies.includes(b) && !b.stuck && !sim.customers.length);
  assert.deepEqual(b.cut, ['mind']);
  const q = sim.map.mind.spots[0];
  assert.ok(Math.hypot(b.x - q.x, b.z - q.z) < 0.01);
  assert.equal(sim.evidenceCount(), 1);
});

test('nobody is sent there twice, and a mindless guest can still have a massage', () => {
  const { sim, c } = mindless(DEER);
  seat(sim, BOAR, 1, { dish: 'thought' });
  sim.customers.at(-1).sat = 0;
  c.sat = 9;
  assert.equal(sim.wantedRide(), 'mind');
  sim.sendOnBreak();
  assert.equal(c.st, S.SEATED);
  sim.rng = () => 0.9;
  for (let i = 0; i < 6; i++) assert.notEqual(sim.outside(c), 'mind');
  assert.ok(sim.outside(c), 'the other rides are still open to them');
  sitOn(sim, c, 'chair');
  assert.equal(c.on, 'chair');
  run(sim, RIDES.chair.soon[1] + 1);
  assert.ok(c.on === '' && c.blank);
});

test('without a table they walk out of the door', () => {
  const { sim, p, c } = rider();
  c.table = -1;
  use(sim, p, 'mind');
  run(sim, R.time + 0.05);
  use(sim, p, 'mind');
  p.held = null;
  run(sim, 2);
  assert.equal(c.st, S.LEAVING);
  run(sim, 14);
  assert.ok(!sim.customers.includes(c));
});

test('couples, critics, rude guests, love and ghosts', () => {
  const { sim, p } = open(), a = seat(sim, BOAR, 0, { dish: 'garden' }), b = seat(sim, DEER, 0, { seat: 1, dish: 'crunch' });
  Object.assign(a, { pair: b.id, date: b.id, rude: 'spit', love: 5, vip: true, urge: false });
  Object.assign(b, { pair: a.id, date: a.id });
  sitOn(sim, a);
  use(sim, p, 'mind');
  assert.deepEqual([a.pair, b.pair, a.rude, a.love], [0, 0, '', 0]);
  run(sim, 30);
  assert.equal(b.st, S.SEATED, 'their date does not go looking for them');
  use(sim, p, 'mind');
  p.held = null;
  run(sim, 14);
  assert.equal(a.st, S.SEATED);
  startTwist(sim, 'ghost', 0);
  sim.step();
  Object.assign(sim.twist, { x: a.x, z: a.z });
  b.booed = true;
  run(sim, 1);
  assert.equal(a.fright, 0);
  sim.twist = null;
  sim.removeCustomer(b);
  assert.equal(startTwist(sim, 'cupid', 0), false, 'nobody left to fall in love');
  assert.equal(startTwist(sim, 'howler', 0), false);
  const cash = sim.cash;
  serve(sim, p, a, 'boar');
  assert.ok(sim.cash - cash >= 180, 'the critic finds everything excellent now');
  assert.equal(sim.tally.critic, 1);
});

test('an order for a brain sends somebody there, and the robot does the rest', () => {
  const runs = [4, 6, 11, 12].map((seed) => playLevel(LEVEL, { seed, think: 0.3 }).sim);
  assert.ok(runs.every((s) => s.tally.scooped > 0), 'no brain in a whole shift');
  assert.ok(runs.filter((s) => s.tried.has('thought')).length >= 2, 'brains, but nobody gets one on a plate');
});

test('whoever waits for a dish never sits down on the ride that makes it', () => {
  const { sim } = open({ twists: true }), a = seat(sim, BOAR, 0, { dish: 'thought' });
  a.sat = 9;
  sim.due = [];
  sim.sendOnBreak();
  assert.notEqual(a.where, 'mind');
  for (let i = 0; i < 40; i++) assert.notEqual(sim.outside(a), 'mind');
  const b = seat(sim, DEER, 1, { dish: 'garden' });
  b.sat = 9;
  sim.sendOnBreak();
  assert.equal(b.where, 'mind', 'somebody else goes');
  for (let i = 0; i < 12; i++) {
    const { sim: s } = open({ twists: true }), c = seat(s, OCTO, 0, { dish: 'thought' });
    c.sat = 9;
    s.due = [];
    startTwist(s, 'trance', 0);
    s.step();
    assert.notEqual(c.where, 'mind');
  }
});

test('trance: nobody sees anything, and one or two walk to a ride by themselves', () => {
  const { sim, p, map } = open({ twists: true }), all = [0, 1, 2, 3].map((t) => Object.assign(seat(sim, [BOAR, DEER, OCTO, BOAR][t], t, { dish: 'garden' }), { sat: 5 }));
  sim.due = [];
  const q = { x: all[0].x + Math.sin(all[0].r), z: all[0].z };
  assert.ok(sim.canSee(all[0], q));
  startTwist(sim, 'trance', 0);
  sim.step();
  assert.ok(!sim.canSee(all[0], q));
  const gone = all.filter((c) => c.spell);
  assert.equal(gone.length, 2);
  assert.ok(gone[0].where !== gone[1].where && gone.every((c) => map.rides.includes(c.where)));
  const left = all[0].left;
  run(sim, 8);
  assert.ok(gone.every((c) => c.on && sim.snapshot().customers.find((o) => o.id === c.id).spell));
  assert.ok(all.filter((c) => !c.spell).every((c) => c.left === c.max || c.left === left), 'time stands still');
  use(sim, p, gone[0].where);
  assert.equal(sim.tally.trance, 1);
  run(sim, 3);
  assert.equal(sim.twist, null);
  run(sim, 20);
  assert.ok(sim.customers.every((c) => !c.spell));
});

test('trance waits for guests, and has no power over those without a mind', () => {
  const { sim } = open({ twists: true });
  sim.due = [];
  assert.equal(startTwist(sim, 'trance'), false);
  const m = mindless();
  m.sim.due = [];
  m.c.sat = 9;
  assert.equal(startTwist(m.sim, 'trance'), false);
  Object.assign(seat(m.sim, DEER, 1, { dish: 'garden' }), { sat: 9 });
  assert.ok(startTwist(m.sim, 'trance', 0));
  m.sim.step();
  assert.equal(m.c.st, S.SEATED);
  assert.ok(m.sim.customers.some((c) => c.spell));
});

test('lessons of the level can be learned, and a lost brain does not block them', () => {
  const { sim, p } = open({ lessons: true, open: false });
  sim.openShop();
  assert.equal(sim.lesson, 'saw');
  run(sim, 13);
  const c = sim.customers.find((o) => o.id === sim.star);
  assert.equal(c.on, 'mind');
  run(sim, 20);
  assert.equal(c.on, 'mind', 'waits for the lever');
  use(sim, p, 'mind');
  wait(sim, p, 0.1);
  run(sim, R.time + 0.1);
  assert.equal(sim.lesson, 'scoop');
  use(sim, p, 'mind');
  run(sim, 0.1);
  assert.equal(sim.lesson, 'scoop');
  use(sim, p, 'grill');
  run(sim, 0.1);
  assert.equal(sim.lesson, '');
  assert.ok(c.secluded < 3, 'they get up all the same');
  const again = open({ lessons: true, open: false });
  again.sim.openShop();
  run(again.sim, 13);
  use(again.sim, again.p, 'mind');
  run(again.sim, R.time + 0.1);
  use(again.sim, again.p, 'mind');
  use(again.sim, again.p, 'incinerator');
  run(again.sim, 0.1);
  assert.equal(again.sim.lesson, '');
});
