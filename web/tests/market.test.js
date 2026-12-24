// The night shop, and everything it sells at work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, S, K, ACT, PLATE, RECIPES, BOAR, DEER, DT, BURN_TIME, CHOP_VEG, CHOP_MEAT, COOK_TIME, MAX_SODA } from '../shared/sim.js';
import { CLOCK_TIME, GEAR, LONGER_NAP, kindOfGear, validKit } from '../shared/gear.js';
import { DISGUISE_TIME, DONUT_TIME, SMOKE_TIME, TOY_TIME, picked, pocketOf } from '../shared/gadgets.js';
import { shopTarget } from '../shared/market.js';
import { callPolice, SIREN_TIME } from '../shared/police.js';
import { Nav, shopMap } from '../shared/world.js';
import { at, knockOut, lay, popups, press, run, seat, setup, stand, station, swing, use, wait } from './kit.js';

const goo = (sim, x, z) => { const g = { id: sim.nextId++, sp: BOAR, x, z, scrub: 0 }; sim.goos.push(g); return g; };
/** Switch to one gadget in the pocket and use it. */
const pull = (sim, p, id) => { for (let i = 0; i < 9 && picked(sim, p) !== id; i++) press(sim, p, ACT.NEXT); assert.equal(picked(sim, p), id); press(sim, p, ACT.ITEM); };
const finish = (sim) => { [sim.cash] = sim.goals; sim.finish(false); };

test('what the shop sells: every thing has a stand, a price and a text that fits', () => {
  const map = shopMap(), chef = new Nav(map.solid, 0.31);
  assert.deepEqual(map.stands.map((s) => s.id).sort(), Object.keys(GEAR).sort());
  for (const [id, g] of Object.entries(GEAR)) {
    assert.ok(g.price > 0 && g.from >= 1 && g.name.length < 22 && g.text.length < 130, id);
    const s = map.stands.find((o) => o.id === id), p = { r: Math.PI };
    let found = false;
    for (let a = 0; a < 16 && !found; a++) for (const d of [0.7, 0.85, 1]) {
      const q = { x: s.x + Math.cos(a * 0.3927) * d, z: s.z + Math.sin(a * 0.3927) * d };
      if (chef.free(q.x, q.z) && chef.path(map.spawns[0], q) && shopTarget({ ...p, ...q, r: Math.atan2(s.x - q.x, s.z - q.z) }, map)?.o === s) { found = true; break; }
    }
    assert.ok(found, `${id} is out of reach`);
  }
  assert.deepEqual(validKit({ cake: 2.7, toy: 99, mop: 1, coffee: 'x', nope: 3, donut: -1 }), { cake: 2, toy: 3 });
  assert.deepEqual([validKit(null), validKit([1])], [{}, {}]);
});

test('the way through the shop: walk in, buy, walk out to the next level', () => {
  const sim = new Sim({ rng: () => 0.5, lessons: false, level: 2 }), p = sim.addPlayer('a'), q = sim.addPlayer('b');
  sim.advance(false, true);
  assert.equal(sim.state, 'ready'); // not in the middle of something else
  sim.begin();
  finish(sim);
  sim.advance(false, true);
  assert.deepEqual([sim.state, sim.goTo, sim.snapshot().state], ['shop', 3, 'shop']);
  const { x } = p;
  for (let i = 0; i < 30; i++) sim.command('a', 1, 0);
  assert.ok(p.x > x + 1);
  const mop = sim.map.stands.find((s) => s.id === 'mop');
  at(p, mop.x, mop.z + 0.8, 0, -1);
  sim.takeEvents();
  press(sim, p);
  assert.deepEqual(sim.takeEvents().filter((e) => e.t === 'b'), [{ t: 'b', who: 'a', id: 'mop' }]);
  const bag = (who, gear = [], kit = {}) => ({ who, gear, kit });
  sim.setBags([bag('a'), bag('b')]);
  sim.setBags([bag('a', ['mop'], { cake: 1 }), bag('b')]);
  assert.ok(popups(sim).includes('TURBO MOP!'));
  run(sim, 5); // time stands still in here
  assert.equal(sim.state, 'shop');
  for (const c of [p, q]) at(c, sim.map.exit.x - 0.6, sim.map.exit.z, 1, 0);
  press(sim, p);
  assert.ok(p.ready && sim.state === 'shop');
  press(sim, p);
  assert.ok(!p.ready);
  press(sim, p);
  press(sim, q);
  assert.deepEqual([sim.state, sim.level, sim.gear, p.ready], ['ready', 3, ['mop'], false]);
  assert.deepEqual([pocketOf(sim, p), pocketOf(sim, q)], [{ cake: 1 }, {}]); // everybody carries their own
});

test('the shop after a failed shift, from the board, and when one chef drops out', () => {
  const sim = new Sim({ rng: () => 0.5, lessons: false, level: 4 }), p = sim.addPlayer('a');
  sim.addPlayer('b');
  sim.begin();
  sim.finish(true);
  sim.advance(false, true);
  assert.equal(sim.goTo, 4); // the same one again
  at(p, sim.map.exit.x - 0.6, sim.map.exit.z, 1, 0);
  press(sim, p);
  sim.removePlayer('b');
  assert.deepEqual([sim.state, sim.level], ['ready', 4]);
});

test('treats: used up when the doors open, each does its part', () => {
  const kit = { coffee: 1, music: 1, clock: 1, flyers: 1, candles: 1, lawyer: 1, cake: 2 }, { sim, p } = setup({ level: 5, open: false, kit }), plain = setup({ level: 5, open: false });
  assert.deepEqual(sim.extras.sort(), kindOfGear('treat').sort());
  assert.deepEqual(sim.takeEvents().filter((e) => e.t === 'u').length, 6);
  assert.deepEqual(sim.bags[0].kit, { cake: 2 });
  assert.equal(sim.time, plain.sim.time + CLOCK_TIME);
  assert.equal(sim.room, plain.sim.room + 1);
  const pace = (s, q) => { at(q, -3, 0.6, 1, 0); for (let i = 0; i < 12; i++) s.command('a', 1, 0); return q.x + 3; };
  assert.ok(pace(sim, p) > pace(plain.sim, plain.p) * 1.08);
  sim.openShop(); plain.sim.openShop();
  sim.spawnTimer = sim.breakTimer = plain.sim.spawnTimer = plain.sim.breakTimer = 999;
  const a = seat(sim, DEER, 0), b = seat(plain.sim, DEER, 0);
  assert.ok(Math.abs(a.max / b.max - 1.25) < 0.001);
  assert.ok(plain.sim.canSee(b, { x: b.x + b.fx * 2.9, z: b.z }));
  assert.ok(!sim.canSee(a, { x: a.x + a.fx * 2.9, z: a.z }) || sim.canSee(a, { x: a.x + a.fx * 2, z: a.z }));
  sim.customers = [];
  lay(sim, BOAR, -2, -2.6); // with a body on the floor nobody calms down
  sim.suspicion = 100;
  sim.step();
  assert.deepEqual([sim.state, Math.round(sim.suspicion)], ['active', 50]);
  assert.ok(popups(sim).some((t) => t.startsWith('OBJECTION')));
  sim.suspicion = 100;
  sim.step();
  assert.equal(sim.state, 'busted'); // once per shift
  sim.advance();
  sim.begin();
  assert.deepEqual(sim.extras, []);
});

test('tools: knife, grill, tank, gloves, shoes, pillow, scanner and the tip jar', () => {
  const gear = ['knife', 'grill', 'tank', 'gloves', 'shoes', 'pillow', 'scanner', 'tips'], { sim, p } = setup({ level: 5, gear }), old = setup({ level: 5 });
  p.held = sim.makeItem(K.TOMATO);
  use(sim, p, 'chop');
  wait(sim, p, CHOP_VEG / 2 + 0.05);
  assert.equal(station(sim, 'chop').item.k, K.CUT_TOMATO);
  station(sim, 'chop').item = null;
  p.held = sim.makeItem(K.RAW_BOAR);
  use(sim, p, 'chop');
  wait(sim, p, CHOP_MEAT / 2 + 0.05);
  assert.equal(station(sim, 'chop').item.k, K.CUT_BOAR);
  const grill = station(sim, 'grill');
  grill.item = sim.makeItem(K.CUT_BOAR);
  run(sim, COOK_TIME / 2 + 0.1);
  assert.equal(grill.item.k, K.GRL_BOAR);
  run(sim, BURN_TIME * 1.5);
  assert.equal(grill.item.k, K.GRL_BOAR); // never burns
  assert.equal(sim.soda, MAX_SODA + 2);
  const pace = ({ sim: s, p: q }, drag) => { at(q, -3, 0.6, 1, 0); if (drag) q.drag = lay(s, BOAR, -3, 0.6, { by: 'a' }); for (let i = 0; i < 12; i++) s.command('a', 1, 0); q.drag = null; s.bodies = []; return q.x + 3; };
  assert.ok(pace({ sim, p }) > pace(old) * 1.1);
  assert.ok(pace({ sim, p }, true) > pace(old, true) * 1.4);
  const b = lay(sim, BOAR, 0, 0);
  sim.startClock(b);
  assert.equal(b.wake, 27.5 + LONGER_NAP);
  sim.bodies = [];
  const c = seat(sim, BOAR, 0, { dish: 'garden' });
  Object.assign(p, sim.approach(c), { held: sim.makeItem(PLATE + RECIPES.garden.parts) });
  press(sim, p);
  assert.equal(sim.cash, RECIPES.garden.price + 25);
  callPolice(sim, 'TEST');
  assert.equal(sim.raid.siren, SIREN_TIME * 2);
});

test('the pocket: one key switches, one key uses, and the hands stay free for work', () => {
  const { sim, p } = setup({ level: 5, kit: { cake: 1, smoke: 2, disguise: 1 } }), top = () => sim.snapshot().players[0].pick, turn = (act) => { press(sim, p, act); return top(); };
  assert.deepEqual([top(), pocketOf(sim, p)], ['cake', { cake: 1, smoke: 2, disguise: 1 }]);
  assert.deepEqual([turn(ACT.NEXT), turn(ACT.NEXT), turn(ACT.NEXT), turn(ACT.PREV), turn(ACT.PREV)], ['smoke', 'disguise', 'cake', 'disguise', 'smoke']);
  const tomato = p.held = sim.makeItem(K.TOMATO);
  at(p, -1, 1, 1, 0);
  press(sim, p, ACT.ITEM);
  assert.deepEqual([p.held, top(), pocketOf(sim, p), sim.items.map((i) => i.k)], [tomato, 'smoke', { cake: 1, smoke: 1, disguise: 1 }, [K.SMOKE]]);
  press(sim, p, ACT.ITEM);
  assert.deepEqual([top(), pocketOf(sim, p)], ['disguise', { cake: 1, disguise: 1 }]); // the last one is gone, the next kind moves up
  sim.takeEvents();
  press(sim, p, ACT.ITEM); // nobody lies here: it stays in the pocket
  assert.match(popups(sim).join(), /BESIDE A BODY/);
  assert.deepEqual(pocketOf(sim, p), { cake: 1, disguise: 1 });
  const none = setup({ level: 1 });
  press(none.sim, none.p, ACT.NEXT);
  press(none.sim, none.p, ACT.ITEM);
  assert.deepEqual([none.sim.items, none.sim.snapshot().players[0].pick], [[], '']);
  assert.match(popups(none.sim).join(), /EMPTY/);
});

test('a throw from the pocket works with a body in tow', () => {
  const { sim, p } = setup({ level: 5, kit: { smoke: 1, disguise: 1 } }), b = lay(sim, BOAR, -1, 1.4);
  at(p, -1, 0.8, 0, 1);
  press(sim, p);
  assert.equal(p.drag, b);
  pull(sim, p, 'disguise');
  assert.deepEqual([b.fancy, p.drag, sim.evidenceCount()], [DISGUISE_TIME, b, 0]);
  pull(sim, p, 'smoke');
  run(sim, 0.7);
  assert.deepEqual([sim.clouds.length, p.drag], [1, b]);
});

test('cake: all the patience back, and doubts are gone', () => {
  const { sim, p } = setup({ level: 5, kit: { cake: 2 } }), c = seat(sim, DEER, 0);
  Object.assign(c, { left: 3, notice: 0.9 });
  at(p, 6, -3);
  pull(sim, p, 'cake'); // nobody around to give it to
  assert.deepEqual(sim.bags[0].kit, { cake: 2 });
  Object.assign(p, sim.approach(c));
  pull(sim, p, 'cake');
  assert.deepEqual([p.held, c.left, c.notice, c.served, sim.tally.cakes, sim.bags[0].kit], [null, c.max, 0, 0, 1, { cake: 1 }]);
});

test('smoke: nobody sees through it for a while', () => {
  const { sim, p } = setup({ level: 5, kit: { smoke: 1 } }), c = seat(sim, DEER, 0), spot = { x: c.x + c.fx * 2.4, z: c.z };
  c.left = 1e9;
  lay(sim, BOAR, spot.x, spot.z);
  assert.ok(sim.canSee(c, spot));
  at(p, spot.x, spot.z - 2.4, 0, 1);
  pull(sim, p, 'smoke');
  run(sim, 0.7);
  assert.equal(sim.clouds.length, 1);
  assert.deepEqual([sim.canSee(c, spot), sim.items.length, pocketOf(sim, p)], [false, 0, {}]);
  run(sim, SMOKE_TIME - 1);
  assert.equal(c.st, S.SEATED);
  run(sim, 3);
  assert.notEqual(c.st, S.SEATED);
});

test('squeaky toy: everybody around looks at it', () => {
  const { sim, p } = setup({ level: 5, kit: { toy: 1 } }), c = seat(sim, DEER, 0), { fx } = c;
  c.left = 1e9;
  at(p, c.x, c.z + 1.2, 0, 1);
  pull(sim, p, 'toy');
  run(sim, 1.6);
  assert.equal(sim.toys.length, 1);
  assert.ok(c.fz > 0.9);
  run(sim, TOY_TIME + 1.5);
  assert.deepEqual([sim.toys.length, c.fx], [0, fx]);
});

test('sparkle bomb: cleans everything around it, only the radio stays', () => {
  const { sim, p } = setup({ level: 5, kit: { sparkle: 1 } });
  goo(sim, -2, 1); goo(sim, -1, 1.4); goo(sim, -5.5, -2.5);
  for (const k of [K.CAP, K.TOMATO, K.RADIO]) sim.items.push(Object.assign(sim.makeItem(k), { x: -1.6, z: 0.9 }));
  at(p, -4, 0.7, 1, 0);
  pull(sim, p, 'sparkle');
  run(sim, 1);
  assert.deepEqual([sim.goos.length, sim.items.map((i) => i.k)], [1, [K.TOMATO, K.RADIO]]);
});

test('party disguise: a body that looks like a tired guest, until the moustache falls off', () => {
  const { sim, p } = setup({ level: 5, kit: { disguise: 1 } }), c = seat(sim, DEER, 0), b = lay(sim, BOAR, c.x + c.fx * 1.8, c.z + 0.3);
  at(p, b.x, b.z + 0.9, 0, -1);
  pull(sim, p, 'disguise');
  assert.deepEqual([p.held, b.fancy, sim.evidenceCount(), p.drag], [null, DISGUISE_TIME, 0, null]);
  c.left = 1e9;
  run(sim, 5);
  assert.deepEqual([c.st, c.notice], [S.SEATED, 0]);
  press(sim, p); // still a body that can be dragged
  assert.equal(p.drag, b);
  press(sim, p);
  run(sim, DISGUISE_TIME);
  assert.notEqual(c.st, S.SEATED);
});

test('police donut: the officer walks over, eats it, and sees nothing meanwhile', () => {
  const { sim, p } = setup({ level: 5, kit: { donut: 1 } });
  callPolice(sim, 'TEST');
  run(sim, sim.raid.siren + 3);
  const { cop } = sim.raid;
  assert.ok(cop);
  at(p, -4.5, 1, 1, 0);
  pull(sim, p, 'donut');
  assert.deepEqual(sim.bags[0].kit, {});
  let ate = false;
  for (let i = 0; i < 12 / DT && !ate; i++) { sim.step(); ate = cop.eat > 0; }
  assert.ok(ate, 'did not find it');
  assert.equal(sim.items.length, 0);
  lay(sim, BOAR, cop.x + cop.fx * 1.5, cop.z + cop.fz * 1.5);
  const { x, z } = cop;
  run(sim, DONUT_TIME - 0.5);
  assert.deepEqual([cop.x, cop.z, cop.sees], [x, z, null]);
});

test('two bags: everybody uses their own gadgets, the owner hears that one is gone, and gear of one helps both', () => {
  const { sim, p } = setup({ level: 5 }), q = sim.addPlayer('b');
  sim.finish(true);
  sim.setBags([{ who: 'a', gear: ['mop'], kit: {} }, { who: 'b', gear: ['cart'], kit: { cake: 1, coffee: 1 } }]);
  sim.advance();
  assert.deepEqual([sim.gear.sort(), !!sim.map.cart], [['cart', 'mop'], true]);
  sim.takeEvents();
  sim.begin();
  sim.openShop();
  const told = () => sim.takeEvents().filter((e) => e.t === 'u');
  assert.deepEqual(told(), [{ t: 'u', who: 'b', id: 'coffee' }]);
  const c = seat(sim, BOAR, 0);
  Object.assign(p, sim.approach(c));
  Object.assign(q, sim.approach(c));
  press(sim, p, ACT.ITEM);
  assert.deepEqual([told(), sim.tally.cakes], [[], 0]);
  pull(sim, q, 'cake');
  assert.deepEqual([told(), sim.tally.cakes], [[{ t: 'u', who: 'b', id: 'cake' }], 1]);
  assert.ok(swing && knockOut);
});
