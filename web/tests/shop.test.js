// What the shop sells, and the paper that tells the story of the shift.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, K, ACT, BOAR, DEER, DT, handTarget } from '../shared/sim.js';
import { GEAR, validGear } from '../shared/gear.js';
import { LEVELS, mapOf } from '../shared/levels.js';
import { callPolice, SIREN_TIME } from '../shared/police.js';
import { morningPaper } from '../public/paper.js';
import { at, knockOut, lay, popups, press, run, seat, setup, stand, station, use, wait } from './kit.js';

test('gear: junk is ignored, and new things count from the next shift on', () => {
  assert.deepEqual(validGear(['cart', 'nope', 7, null, 'mop', 'mop']), ['mop', 'cart']);
  assert.deepEqual([validGear('cart'), validGear(undefined), validGear({ mop: 1 })], [[], [], []]);
  const { sim } = setup({ level: 4 });
  assert.equal(sim.cart, null);
  sim.setGear(['cart']);
  assert.deepEqual([sim.gear, sim.map.cart], [[], null]); // not in the middle of a shift
  sim.finish(true);
  sim.advance();
  assert.deepEqual([sim.gear, sim.cart], [['cart'], 0]);
  sim.setGear(['mop']); // the opening card is still up
  assert.deepEqual([sim.gear, sim.state, sim.map.cart], [['mop'], 'ready', null]);
  for (let n = 1; n <= LEVELS.length; n++) assert.ok(mapOf(n, Object.keys(GEAR)).cart && !mapOf(n).cart, `level ${n}`);
});

/** progress.js as a fresh page would load it, with this in the browser's storage. */
async function page(stored, search = '') {
  const box = { 'bite-and-hide': stored && JSON.stringify(stored) };
  globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  globalThis.location = { search };
  const it = await import(`../public/progress.js?${Math.random()}`);
  return { ...it, kept: () => JSON.parse(box['bite-and-hide'] || 'null') };
}

test('savings: earn, buy, put away, and all of it is still there next time', async () => {
  const first = await page(null);
  assert.deepEqual([first.savings(), first.gearInUse(), first.buy('turbo')], [0, [], false]);
  first.earn(GEAR.turbo.price + 40);
  assert.deepEqual([first.buy('turbo'), first.buy('turbo'), first.savings(), first.gearInUse()], [true, false, 40, ['turbo']]);
  const second = await page(first.kept());
  assert.deepEqual([second.savings(), second.gearInUse(), second.owns('mop')], [40, ['turbo'], false]);
  second.toggleGear('turbo');
  const third = await page(second.kept());
  assert.deepEqual([third.owns('turbo'), third.gearInUse()], [true, []]);
});

test('savings: earlier players start with their best takings, damaged data does no harm, test mode keeps nothing', async () => {
  assert.equal((await page({ rules: 2, stars: { 1: 2, 2: 1 }, cash: { 1: 420, 2: 200 } })).savings(), 620);
  assert.equal((await page({ rules: 2, cash: { 1: 420 }, saved: 15 })).savings(), 15);
  const odd = await page({ rules: 2, saved: 'lots', gear: { mop: 'yes', nope: true, cart: false } });
  assert.deepEqual([odd.savings(), odd.owns('mop'), odd.owns('nope'), odd.owns('cart')], [0, false, false, true]);
  const free = await page({ rules: 2, saved: 3 }, '?levels=all');
  assert.deepEqual([free.freeShop, free.buy('cart'), free.gearInUse(), free.savings()], [true, true, ['cart'], 3]);
  assert.deepEqual(free.kept().gear, {});
});

test('the bag: it holds a few of each, says why something cannot be bought, and forgets what was used up', async () => {
  const first = await page({ rules: 3, saved: GEAR.cake.price * 4 + GEAR.coffee.price });
  assert.deepEqual([first.hurdle('mop'), first.hurdle('cake'), first.kitInBag()], ['poor', '', {}]);
  assert.deepEqual([1, 2, 3, 4].map(() => first.buy('cake')), [true, true, true, false]);
  assert.deepEqual([first.buy('coffee'), first.buy('coffee'), first.hurdle('coffee'), first.hurdle('cake')], [true, false, 'full', 'full']);
  assert.deepEqual([first.kitInBag(), first.savings()], [{ cake: 3, coffee: 1 }, GEAR.cake.price]);
  first.useUp('coffee');
  first.useUp('cake');
  first.useUp('smoke'); // was never there
  const second = await page(first.kept());
  assert.deepEqual([second.kitInBag(), second.hurdle('coffee'), second.owns('cake')], [{ cake: 2 }, 'poor', false]);
  const odd = await page({ rules: 3, kit: { cake: 99, toy: -1, mop: 2, smoke: 'x', nope: 1 }, gear: { cake: true } });
  assert.deepEqual([odd.kitInBag(), odd.owns('cake')], [{ cake: 3 }, false]);
  const best = await page({ rules: 2, stars: { 1: 3 }, cash: { 1: 900 }, saved: 50 }); // old takings no longer compare, the rest stays
  assert.deepEqual([best.starsOf(1), best.bestOf(1), best.savings()], [3, 0, 50]);
  const free = await page({ rules: 3, saved: 0, kit: { cake: 1 } }, '?levels=all');
  assert.deepEqual([free.kitInBag(), free.buy('smoke'), free.kitInBag(), free.kept()?.kit], [{}, true, { smoke: 1 }, { cake: 1 }]);
});

test('turbo mop: one wipe per puddle', () => {
  const { sim, p } = setup({ gear: ['mop'] });
  knockOut(sim, p);
  assert.equal(sim.goos.length, 1);
  press(sim, p, ACT.BONK);
  assert.equal(sim.goos.length, 0);
});

test('overclocked processor: twice as fast, and guests nearby look up', () => {
  const { sim, p, map } = setup({ gear: ['turbo'] }), c = seat(sim, BOAR, 2), far = seat(sim, DEER, 0), { fx } = c;
  c.left = far.left = 1e9;
  p.drag = lay(sim, BOAR, 0, 0, { by: 'a' });
  use(sim, p, 'processor');
  run(sim, 0.6);
  assert.ok(c.fz < -0.5, 'did not look');
  assert.ok(Math.abs(far.fz) < 0.01, 'heard it from across the room');
  run(sim, 0.6);
  assert.equal(station(sim, 'processor').item.k, K.RAW_BOAR);
  run(sim, 3);
  assert.deepEqual([c.fx, c.fz], [fx, 0]);
  assert.ok(map);
});

test('cart: a body under the cloth is no evidence, does not slow anybody down, and its clock runs', () => {
  const { sim, p, map } = setup({ level: 5, gear: ['cart'] }), w = seat(sim, DEER, 0);
  w.left = 1e9;
  const b = p.drag = lay(sim, BOAR, 0, 0, { by: 'a' });
  stand(sim, p, map.cart);
  const pace = () => { const from = { ...p }; for (let i = 0; i < 6; i++) sim.command('a', 1, 0); return p.x - from.x; };
  assert.equal(sim.evidenceCount(), 1);
  press(sim, p);
  assert.deepEqual([b.cart, p.drag, sim.cart, sim.evidenceCount(), b.wake], [true, b, -1, 0, 27.5]);
  at(p, -5.8, 0.7);
  const pushed = pace();
  // Right in front of a guest and an officer.
  Object.assign(w, { x: -3, z: 0.6, fx: -1, fz: 0 });
  at(p, -5.4, 0.6, 1, 0);
  run(sim, 2);
  assert.deepEqual([w.notice, w.st], [0, S.SEATED]);
  sim.checked = true;
  callPolice(sim, 'TEST');
  run(sim, SIREN_TIME + 0.1);
  Object.assign(sim.raid.cop, { x: -3.2, z: 0.6, r: -Math.PI / 2, fx: -1, fz: 0, way: [], wait: 1, scan: 0 });
  run(sim, 0.4);
  assert.equal(sim.raid.cop.sees, null);
  sim.raid = null;
  use(sim, p, 'processor');
  assert.deepEqual([p.drag, sim.bodies.length, sim.tally.cart, sim.cart > 2], [null, 0, 1, true]);
  run(sim, 3.1);
  assert.equal(sim.cart, 0); // rolled back on its own
  p.drag = lay(sim, BOAR, 0, 0, { by: 'a' });
  at(p, -5.8, 0.7);
  assert.ok(pushed > pace() * 1.6);
});

test('cart: bumping into a table takes the cloth off, and the cart is gone for a while', () => {
  const { sim, p, map } = setup({ level: 5, gear: ['cart'] }), t = map.tables[1], b = p.drag = lay(sim, BOAR, 0, 0, { by: 'a', cart: true, wake: 20, wakeMax: 27 });
  at(p, t.x, t.z - 1.6, 0, 1);
  run(sim, 1);
  assert.equal(b.cart, true); // standing close is fine
  popups(sim);
  const push = (n, x, z) => { for (let i = 0; i < n && b.cart; i++) { sim.command('a', x, z); sim.step(); } };
  for (let i = 0; i < 40 && Math.abs(b.z - t.z) > 0.72; i++) push(1, 0, 1);
  push(6, 0, 1);
  push(12, 0, -1);
  assert.equal(b.cart, true); // a short touch is fine too
  for (let i = 0; i < 40 && b.cart; i++) { sim.command('a', 0, 1); sim.step(); }
  assert.deepEqual([b.cart, p.drag, sim.evidenceCount(), sim.tally.bumped], [false, b, 1, 1]);
  assert.match(popups(sim).join(), /CLOTH CAME OFF/);
  assert.ok(sim.cart > 8);
  p.drag = null;
  sim.bodies = [];
  const next = p.drag = lay(sim, DEER, 0, 0, { by: 'a' });
  stand(sim, p, map.cart);
  press(sim, p); // nothing to put it on yet
  assert.deepEqual([next.cart, p.drag], [undefined, null]);
});

test('cart: it can be left standing, and whoever lies in it still wakes up', () => {
  const { sim, p } = setup({ level: 5, gear: ['cart'] }), b = p.drag = lay(sim, BOAR, 0, 0, { by: 'a', cart: true, wake: 6, wakeMax: 27 });
  at(p, -3, 0.4, 1, 0);
  run(sim, 0.1);
  press(sim, p);
  assert.deepEqual([p.drag, b.cart, sim.evidenceCount()], [null, true, 0]);
  run(sim, 2);
  press(sim, p);
  assert.deepEqual([p.drag, b.cart], [b, true]);
  run(sim, 4.1);
  assert.deepEqual([p.drag, sim.bodies.length, sim.customers[0].st, sim.cart > 0], [null, 0, S.PANIC, true]);
});

test('cart: parked beside the processor it does not get in the way of the meat inside', () => {
  const { sim, p } = setup({ level: 5, gear: ['cart'] }), proc = station(sim, 'processor'), b = lay(sim, BOAR, proc.x + 0.5, proc.z + 1, { cart: true, wake: 20, wakeMax: 27 });
  proc.item = sim.makeItem(K.RAW_DEER);
  use(sim, p, 'processor');
  assert.deepEqual([p.held?.k, p.drag, b.cart], [K.RAW_DEER, null, true]);
});

test('cart: it stays on the chef\'s side of every wall, and can always be reached again', () => {
  for (const level of [1, 5, 7, 10]) {
    const { sim, p, map } = setup({ level, gear: ['cart'] });
    let seed = level, dx = 1, dz = 0;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const far = (o) => Math.hypot(o.x - p.x, o.z - p.z); // the sign or the radio may be closer
    for (let i = 0; i < 6000; i++) {
      if (!p.drag) { sim.bodies = []; p.drag = lay(sim, BOAR, p.x, p.z, { by: 'a', cart: true, wake: 1e9, wakeMax: 27 }); }
      if (i % 25 === 0) { const a = rnd() * Math.PI * 2; dx = Math.cos(a); dz = Math.sin(a); }
      sim.command('a', dx, dz);
      sim.step();
      const b = p.drag;
      if (!b.cart) { b.cart = true; b.rub = 0; continue; } // bumped into a table: a new cloth, and on we go
      assert.ok(map.clearFraction(p.x, p.z, b.x, b.z, map.barrier) === 1, `level ${level}: chef ${p.x},${p.z} cart ${b.x},${b.z}`);
      if (i % 50 === 49) { sim.dropBody(p); const { o } = handTarget(p, map, sim); assert.ok(o === b || far(o) < far(b), `level ${level}: lost at ${b.x},${b.z}`); p.drag = b; b.by = 'a'; }
    }
  }
});

test('cart: from its place to the processor without touching a table, on every map', () => {
  for (const level of [1, 4, 6, 9]) {
    const { sim, p, map } = setup({ level, gear: ['cart'] });
    p.drag = lay(sim, BOAR, 0, 0, { by: 'a' });
    stand(sim, p, map.cart);
    press(sim, p);
    assert.ok(p.drag.cart, `level ${level}`);
    // Straight to the doors and through them, the way a player would.
    const proc = station(sim, 'processor'), stop = { ...p }, way = (stand(sim, p, proc, 1.5), { x: p.x, z: p.z });
    Object.assign(p, { x: stop.x, z: stop.z });
    const route = map.guests.path(p, map.tables[0] && { x: map.restroom.door.x, z: map.restroom.door.z }) || [];
    const mid = level === 9 ? -0.95 : 0.1, door = { 1: 1.85, 4: 1.85, 6: -5.55, 9: 0 }[level];
    for (const q of [...route, { x: map.restroom.door.x, z: mid }, { x: door, z: mid }, { x: door, z: level === 9 ? 1.5 : -2.2 }, way]) {
      for (let i = 0; i < 400 && Math.hypot(q.x - p.x, q.z - p.z) > 0.12; i++) { sim.command('a', q.x - p.x, q.z - p.z); sim.step(); }
    }
    assert.equal(sim.tally.bumped, 0, `level ${level}: bumped`);
    if (level !== 9) assert.ok(Math.hypot(proc.x - p.x, proc.z - p.z) < 1.9, `level ${level}: stuck at ${p.x},${p.z}`);
  }
});

test('the paper always has a story, and the big ones come first', () => {
  const none = { gone: [0, 0, 0, 0, 0], rude: 0, date: 0, escaped: 0, woke: 0, slow: 0, wrong: 0, special: 0, dizzy: 0, clang: 0, cart: 0, bumped: 0 };
  const paper = (tally, s) => morningPaper({ tally: { ...none, ...tally }, why: '', cash: 300, served: 5, level: 2, stars: 1, won: true, ev: 0, ...s });
  for (let cash = 0; cash < 40; cash++) for (const t of [{}, { gone: [1, 0, 0, 0] }, { gone: [2, 2, 2, 0], slow: 3 }]) {
    const { head, story, picture, ad } = paper(t, { cash, won: cash > 20, stars: cash % 4 });
    assert.ok(head && story && picture && ad);
  }
  assert.match(paper({ rude: 1 }, { why: 'radio' }).head, /radio/i);
  assert.match(paper({ gone: [3, 0, 0, 1], slow: 4 }).head, /officer/i);
  assert.match(paper({}).head, /normal/i);
  for (const [t, word] of [[{ critic: 1 }, /five stars/i], [{ critic: -1 }, /shoes/i], [{ wolf: 1 }, /monster/i], [{ loot: 1 }, /raccoon/i], [{ washed: 2 }, /sea/i], [{ loved: 1 }, /proposes/i], [{ floated: 1 }, /gravity/i], [{ best: 9, gone: [1, 0, 0, 0] }, /complained/i]]) assert.match(paper(t).head, word);
  const { sim, p } = setup({ level: 3 });
  assert.equal(sim.snapshot().tally, null);
  knockOut(sim, p);
  sim.finish(false);
  assert.deepEqual(sim.snapshot().tally.gone, [1, 0, 0, 0, 0]);
  assert.ok(morningPaper(sim.snapshot()).head);
  wait(sim, p, DT);
});
