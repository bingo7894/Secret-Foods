// Who comes in, what they order, when they leave the table, couples and rude guests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, S, K, ACT, BOAR, DEER, OCTO, RECIPES, DT } from '../shared/sim.js';
import { LEVELS } from '../shared/levels.js';
import { at, inRestroom, knockOut, lay, press, run, seat, setup, station } from './kit.js';

const AWAY = [S.GOING_RESTROOM, S.IN_RESTROOM, S.GOING_SMOKING, S.IN_SMOKING, S.SEARCHING, S.LOOKING];
const dice = (seed) => { let s = seed * 7919; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

test('two orders out of three are salads, in the castle every second one, nobody eats their own kind, and meat orders never pile up', () => {
  for (let level = 1; level <= LEVELS.length; level++) {
    const { sim } = setup({ level, rng: dice(level) }), { meats, menu, hungry } = sim.cfg, eaten = new Set();
    let salads = 0;
    sim.turn = 1; // the very first guest always takes a salad
    for (let i = 0; i < 300; i++) {
      const sp = sim.cfg.mix[i % sim.cfg.mix.length], dish = sim.nextOrder(sp);
      assert.ok(menu.includes(dish));
      if (RECIPES[dish].meat < 0) salads++;
      else { assert.notEqual(RECIPES[dish].meat, sp, `level ${level}: ${dish}`); eaten.add(dish); } // nobody eats their own kind
    }
    assert.deepEqual(menu.filter((id) => RECIPES[id].meat >= 0 && !eaten.has(id)), [], `level ${level}: never ordered`);
    assert.ok(hungry ? salads >= 145 && salads <= 155 : salads >= 195 && salads <= (level === 1 ? 235 : 210), `level ${level}: ${salads} salads of 300`);
    for (let t = 0; t < sim.map.tables.length; t++) sim.order(seat(sim, BOAR, t), t < meats ? 'boar' : 'garden');
    for (let i = 0; i < 12; i++) assert.ok(RECIPES[sim.nextOrder(BOAR)].meat < 0, `level ${level}: one meat order too many`);
  }
});

test('somebody is always waiting for food, and guests never all walk off together', () => {
  for (const level of [1, 3, 5, 8, 10]) {
    const { sim, p } = setup({ level, guests: true, rng: dice(level + 40) });
    sim.spawnTimer = 0.6;
    sim.breakTimer = 9;
    let empty = 0, worst = 0, crowd = 0, n = 0;
    for (let i = 0; i < 120 / DT; i++) {
      sim.step();
      sim.time = 99;
      sim.suspicion = 0;
      sim.raid = null;
      // A quiet chef who serves everybody after about 15 seconds.
      for (const c of sim.customers) if (c.st === S.SEATED && !c.served && c.sat > 15) sim.serve(p, c, c.dish);
      if (i * DT < 6) continue;
      n++;
      const here = sim.inside();
      empty = here.some((c) => !c.served) ? 0 : empty + DT;
      worst = Math.max(worst, empty);
      if (here.filter((c) => AWAY.includes(c.st)).length > 1) crowd++;
      assert.ok(here.length <= sim.cfg.max);
    }
    assert.ok(worst < 6, `level ${level}: nobody to cook for during ${worst.toFixed(1)} s`);
    assert.ok(crowd / n < 0.05, `level ${level}: several guests away ${((100 * crowd) / n).toFixed(0)}% of the time`);
  }
});

test('when meat is ordered, a guest who can supply it leaves the table alone', () => {
  const { sim } = setup({ level: 5 }), hungry = seat(sim, BOAR, 0), deer = seat(sim, DEER, 1), boar = seat(sim, BOAR, 2);
  sim.order(hungry, 'boar');
  sim.order(deer, 'garden');
  sim.order(boar, 'garden');
  for (const c of [hungry, deer, boar]) c.sat = 5;
  assert.equal(sim.wanted(), BOAR);
  sim.breakTimer = 0;
  run(sim, 0.1);
  assert.ok(AWAY.includes(boar.st));
  assert.deepEqual([hungry.st, deer.st], [S.SEATED, S.SEATED]);
  station(sim, 'grill').item = sim.makeItem(K.CUT_BOAR);
  assert.equal(sim.wanted(), -1); // there is some already
});

test('whoever can become the meat of an order is let in, even when enough others are waiting', () => {
  for (let level = 1; level <= LEVELS.length; level++) {
    const { sim } = setup({ level, guests: true }), { menu, mix, max } = sim.cfg;
    for (const dish of menu.filter((id) => mix.includes(RECIPES[id].meat))) {
      sim.customers = [];
      const need = RECIPES[dish].meat, sp = mix.find((k) => k !== need);
      sim.order(seat(sim, sp, 0), dish);
      sim.wish = () => 1; // a slow chef: one guest is enough
      sim.spawnTimer = 4;
      for (let i = 0; i < 6 / DT && !sim.customers.some((c) => c.sp === need); i++) sim.direct(DT);
      const extra = sim.customers.filter((c) => c.sp === need);
      assert.ok(extra.length, `level ${level}: nobody comes who could be ${dish}`);
      for (const c of sim.customers) assert.notEqual(c.meat, c.sp);
      for (let i = 0; i < 20 / DT; i++) { sim.breakTimer = 9; sim.direct(DT); }
      assert.ok(sim.customers.length <= Math.min(max, 4), `level ${level}: ${sim.customers.length} guests`);
    }
  }
});

test('a guest who is no dish tonight never leaves the table alone', () => {
  const { sim } = setup({ level: 1 }), deer = seat(sim, DEER, 0);
  Object.assign(deer, { sat: 9, left: 1e9 });
  sim.breakTimer = 0;
  for (let i = 0; i < 60 / DT; i++) sim.step();
  assert.equal(deer.st, S.SEATED);
  const boar = seat(sim, BOAR, 1);
  Object.assign(boar, { sat: 9, left: 1e9 });
  run(sim, 4);
  assert.ok(AWAY.includes(boar.st));
});

test('a break is long when meat is needed and short when it is not', () => {
  for (const [dish, lo, hi] of [['garden', 4.4, 7.1], ['boar', 9.9, 14.1]]) {
    const { sim } = setup({ level: 3 }), c = seat(sim, BOAR, 0);
    sim.order(c, dish);
    sim.goBreak(c, false, '', '');
    for (let i = 0; i < 20 / DT && c.st !== S.IN_RESTROOM; i++) sim.step();
    assert.ok(c.secluded >= lo && c.secluded <= hi, `${dish}: ${c.secluded}`);
  }
});

test('nobody gets up right after a knock-out', () => {
  const { sim, p } = setup({ level: 3 });
  seat(sim, BOAR, 1).sat = 9;
  sim.breakTimer = 1;
  knockOut(sim, p);
  assert.equal(sim.breakTimer, sim.cfg.lull);
});

test('couples: the one left behind goes looking once, and the wet sign stops them', () => {
  for (const blocked of [false, true]) {
    const { sim } = setup({ level: 7 }), a = seat(sim, BOAR, 0), b = seat(sim, OCTO, 0, { seat: 1 });
    a.left = 1e9;
    a.pair = b.id;
    b.pair = a.id;
    b.where = 'restroom';
    run(sim, 0.1);
    sim.removeCustomer(b); // knocked out and long gone
    run(sim, 19);
    assert.equal(a.st, S.SEATED);
    run(sim, 1.5);
    assert.equal(a.st, S.SEARCHING);
    if (blocked) sim.wet = 9;
    let looked = false;
    for (let i = 0; i < 20 / DT && a.st !== S.SEATED; i++) { sim.step(); looked ||= a.st === S.LOOKING; }
    assert.equal(a.st, S.SEATED);
    assert.equal(looked, !blocked);
    assert.equal(sim.suspicion > 0, !blocked);
    run(sim, 30);
    assert.notEqual(a.st, S.SEARCHING); // gives up after one try
  }
});

test('couples: nobody goes looking right after a knock-out, there is time to clean up first', () => {
  const { sim, p } = setup({ level: 7 }), a = seat(sim, BOAR, 0);
  Object.assign(a, { pair: 999, whereMate: 'restroom', alone: 19.9 });
  knockOut(sim, p);
  run(sim, 5);
  assert.equal(a.st, S.SEATED);
  assert.ok(a.alone < 20 - sim.cfg.lull + 5.2);
});

test('spitters: at most two puddles, no evidence, slows chefs until wiped', () => {
  const { sim, p } = setup({ level: 8 });
  seat(sim, BOAR, 1, { rude: 'spit' });
  let n = 0;
  sim.rng = () => ((n += 0.37) % 1);
  run(sim, 50);
  assert.equal(sim.splats.length, 2);
  assert.equal(sim.evidenceCount(), 0);
  sim.customers = [];
  const far = (q) => { at(p, q.x, q.z); for (let i = 0; i < 6; i++) sim.command('a', 1, 0); return p.x - q.x; };
  const spit = sim.splats[0], slow = far(spit);
  assert.ok(slow > 0);
  at(p, spit.x, spit.z);
  press(sim, p, ACT.BONK);
  assert.equal(sim.splats.length, 1);
  sim.splats = [];
  assert.ok(far(spit) > slow * 1.15);
});

test('shovers knock over a chef in front of them, once per walk; from behind is safe', () => {
  const { sim, p } = setup({ level: 8 }), c = sim.spawnCustomer(BOAR, 1, { rude: 'shove' });
  const walk = () => { Object.assign(c, { x: 1.6, z: 3.1, st: S.ENTERING, v: 0 }); sim.walk(c, { x: -4, z: 3.1 }); };
  walk();
  at(p, 0.6, 3.1);
  p.held = sim.makeItem(K.BUN);
  run(sim, 0.8);
  assert.ok(p.down > 0);
  assert.equal(p.held, null);
  assert.equal(sim.items.length, 1);
  const { x } = p;
  sim.command('a', 1, 0, ACT.INTERACT);
  assert.equal(p.x, x); // cannot move or act while down
  for (let i = 0; i < 1.1 / DT; i++) sim.command('a', 0, 0);
  assert.equal(p.down, 0);
  walk();
  at(p, 2.3, 3.1);
  run(sim, 0.5);
  assert.equal(p.down, 0);
});

test('guests walk around each other and never get stuck', () => {
  for (const level of [3, 5, 7, 10]) {
    const { sim } = setup({ level });
    const list = [0, 1, 2].map((t) => sim.spawnCustomer(sim.cfg.mix[t % sim.cfg.mix.length], t)); // all at the door at once
    run(sim, 12);
    for (const c of list) assert.equal(c.st, S.SEATED, `level ${level}: still on the way`);
    const other = inRestroom(sim, BOAR, -1);
    lay(sim, BOAR, 20, 20);
    sim.goBreak(list[0], false, '', '');
    run(sim, 3);
    assert.ok(Math.hypot(other.x - list[0].x, other.z - list[0].z) > 0.3);
  }
});

test('an empty room fills up quickly after the doors open', () => {
  const sim = new Sim({ rng: dice(3), lessons: false, level: 4 });
  sim.addPlayer('a');
  sim.begin();
  sim.openShop();
  run(sim, 9);
  assert.ok(sim.inside().length >= 2);
});
