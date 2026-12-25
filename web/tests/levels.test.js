// The levels: every map can be walked, the numbers make sense, nothing breaks. The bots are in campaign.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, S, ACT, ANYBODY, P, RECIPES, DT } from '../shared/sim.js';
import { partsOf } from '../shared/food.js';
import { Nav } from '../shared/world.js';
import { LEVELS, WORLDS, clampLevel, mapOf } from '../shared/levels.js';
import { TWIST_IDS, daresOf } from '../shared/twists.js';
import { NEWS } from '../public/cards.js';
import { run, seat, setup } from './kit.js';

const numbers = LEVELS.map((_, i) => i + 1);

test('level table: sane numbers, and nothing is used before it exists', () => {
  const known = new Set(['chair', 'mind', 'facial', 'hook', 'hook2', 'belt', 'chute', 'well', 'dumpster', 'radio', 'sign', 'soda', 'stall', 'carrot', 'chop2', 'plate2', 'grill2']);
  const crate = { [P.LETTUCE]: 'lettuce', [P.TOMATO]: 'tomato', [P.CARROT]: 'carrot', [P.BUN]: 'bun' };
  LEVELS.forEach((l, i) => {
    assert.ok(WORLDS[l.world], l.name);
    assert.ok(l.stars[0] < l.stars[1] && l.stars[1] < l.stars[2], l.name);
    assert.ok(l.max > 1 && l.time > 60 && l.prep >= 20 && l.spawn > 4 && l.news.length, l.name);
    assert.ok(l.crowd[0] >= 1 && l.crowd[1] > l.crowd[0] && l.crowd[1] <= l.max && l.max <= l.tables * 2 && [1, 2, 3].includes(l.brains), `${l.name}: guests`);
    for (const h of l.has) assert.ok(known.has(h), `${l.name}: ${h}`);
    const kinds = new Set(mapOf(i + 1).stations.map((s) => s.kind)), meats = l.menu.map((id) => RECIPES[id].meat);
    for (const id of l.menu) for (const part of partsOf(RECIPES[id].parts)) if (crate[part]) assert.ok(kinds.has(crate[part]), `${l.name}: no ${crate[part]} for ${id}`);
    for (const k of ['chop', 'plate', 'grill', 'processor', 'incinerator']) assert.ok(kinds.has(k), `${l.name}: ${k}`);
    assert.ok(meats.includes(-1), `${l.name}: no salad`);
    for (const m of meats) assert.ok(m < 0 || l.mix.some((sp) => sp !== m), `${l.name}: a dish nobody orders, since nobody eats their own kind`);
    for (const sp of l.mix) assert.ok(l.hungry || meats.includes(sp) || (i === 0 && sp === 1), `${l.name}: guests of kind ${sp} are good for nothing`); // on the first evening deer only come to eat
    for (const sp of meats) assert.ok(sp < 0 || sp === ANYBODY || l.mix.includes(sp), `${l.name}: a dish nobody can be made into`);
    for (const id of l.menu) if (RECIPES[id].ride) assert.ok(kinds.has(RECIPES[id].ride), `${l.name}: no ${RECIPES[id].ride} for ${id}`);
    assert.ok(!(l.rude && l.police), `${l.name}: rude guests and police together`);
    const { tally } = new Sim({ level: i + 1 });
    for (const id of l.twists) assert.ok(TWIST_IDS.includes(id), `${l.name}: ${id}`);
    assert.equal(l.dares.length, 2);
    for (const id of l.news) assert.ok(NEWS[id]?.length === 2 && NEWS[id][1].length < 135, `${l.name}: card text ${id}`);
    assert.ok(i === 0 || l.twists.some((id) => l.news.includes(id)), `${l.name}: the card does not tell about its surprise`);
    for (const d of daresOf(l)) assert.ok(d.text.length < 46 && typeof tally[d.key] === 'number' && (d.need > 0) !== (d.most >= 0), `${l.name}: ${d.text}`);
  });
  assert.deepEqual([clampLevel(0), clampLevel('x'), clampLevel(99), clampLevel(3.7)], [1, 1, LEVELS.length, 3]);
  const map = mapOf(1);
  assert.deepEqual([map.hides.length, map.sign, map.radio, map.chute, map.belt], [0, null, null, null, null]);
});

test('maps: chefs and guests can get everywhere they need to', () => {
  for (const n of numbers) for (const gear of [[], ['cart']]) {
    const map = mapOf(n, gear), chef = new Nav(map.solid, 0.31), from = map.spawns[0], name = LEVELS[n - 1].name;
    for (const o of [...map.stations, ...map.hides, map.openSign, map.sign?.dock, map.radio, map.chute, map.well, map.cart, ...map.ducks].filter(Boolean)) {
      const near = [];
      for (let a = 0; a < 16; a++) for (const d of [0.75, 1, 1.3]) near.push({ x: o.x + Math.cos(a * 0.3927) * d, z: o.z + Math.sin(a * 0.3927) * d });
      assert.ok(near.some((q) => chef.free(q.x, q.z) && !map.wallBetween(q.x, q.z, o.x, o.z) && chef.path(from, q)), `${name}: cannot reach ${o.kind || o.title || 'tool'} at ${o.x},${o.z}`);
    }
    const goals = [...map.tables.flatMap((t) => t.seats.map((s) => ({ x: s.ax, z: s.az }))), ...map.restroom.spots, ...(map.smoke?.spots || []), ...map.rides.flatMap((k) => map[k].spots), ...map.patrol];
    for (const q of goals) {
      assert.ok(map.guests.path(map.entrance, q), `${name}: no way in to ${q.x},${q.z}`);
      assert.ok(map.guests.path(q, map.entrance), `${name}: no way out from ${q.x},${q.z}`);
    }
  }
});

test('guests finish trips to the restroom, outside and to every ride, and flee from anywhere, on every level', () => {
  for (const n of numbers) {
    const { sim } = setup({ level: n });
    sim.time = 1e9;
    sim.map.tables.forEach((_, table) => {
      for (const smoke of ['restroom', ...(sim.map.smoke ? ['smoke'] : []), ...sim.map.rides]) {
        sim.customers = [];
        const c = seat(sim, 0, table);
        c.left = 1e9;
        sim.goBreak(c, smoke, '', '');
        let away = false, back = false;
        for (let i = 0; i < 45 / DT && !back; i++) {
          sim.step();
          if (c.st === (smoke === 'restroom' ? S.IN_RESTROOM : S.IN_SMOKING)) away = true;
          if (away && c.st === S.SEATED) back = true;
        }
        assert.ok(back, `level ${n}, table ${table}, ${smoke}`);
      }
    });
    for (const q of [...sim.map.restroom.spots, ...(sim.map.smoke?.spots || []), ...sim.map.rides.flatMap((k) => sim.map[k].spots), ...sim.map.tables.map((t) => ({ x: t.seats[0].ax, z: t.seats[0].az }))]) {
      sim.customers = [];
      sim.floor = 0;
      const c = Object.assign(sim.spawnCustomer(0, 0), q, { st: S.ENTERING });
      sim.panic(c, 'TEST');
      sim.suspicion = 0;
      sim.raid = null;
      for (let i = 0; i < 9 / DT; i++) sim.step();
      assert.equal(sim.customers.length, 0, `level ${n}: stuck from ${q.x},${q.z}`);
      assert.equal(sim.floor, 15);
    }
  }
});

test('lessons: skip, no bust, and a lost guest is replaced', () => {
  const sim = new Sim({ rng: () => 0.5, level: 1 });
  sim.addPlayer('a');
  sim.begin();
  assert.deepEqual([sim.state, sim.lesson], ['prep', 'chop']);
  run(sim, sim.cfg.prep + 5); // the doors stay closed for as long as the chef is learning
  assert.deepEqual([sim.state, sim.prep], ['prep', sim.cfg.prep]);
  sim.takeEvents();
  sim.skipLessons();
  assert.equal(sim.lesson, '');
  assert.equal(sim.takeEvents().filter((e) => e.t === 'l').length, LEVELS[0].lessons.length);
  assert.equal(sim.state, 'prep');

  sim.learned = new Set(['chop', 'salad', 'open', 'serve']);
  sim.startLevel(1);
  sim.begin();
  assert.equal(sim.lesson, '');
  sim.openShop();
  assert.deepEqual([sim.lesson, sim.time], ['knife', sim.cfg.time]);
  run(sim, 1);
  const first = sim.star;
  assert.ok(first);
  sim.customers = [];
  sim.step();
  assert.ok(sim.star && sim.star !== first);
  sim.addSusp(500);
  run(sim, 1);
  assert.ok(sim.active && sim.suspicion <= 60);
});

test('soak: random two-player input on every level keeps a valid state', () => {
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dir = { a: [0, 0], b: [0, 0] }, hold = { a: 0, b: 0 };
  for (const n of numbers) {
    const sim = new Sim({ rng, level: n, lessons: n % 2 === 0 });
    sim.addPlayer('a'); sim.addPlayer('b');
    sim.begin();
    for (let i = 0; i < 120 / DT; i++) {
      for (const id of ['a', 'b']) {
        if (rng() < 0.02) hold[id] ^= ACT.HOLD;
        if (rng() < 0.03) dir[id] = [Math.round(rng() * 2 - 1), Math.round(rng() * 2 - 1)];
        sim.command(id, ...dir[id], rng() < 0.05 ? 1 << Math.floor(rng() * 3) : hold[id]);
      }
      sim.step();
      if (!sim.active) { sim.startLevel(n); sim.begin(); }
      for (const o of [...sim.players.values(), ...sim.items, ...sim.bodies.filter((b) => !b.by)]) assert.ok(o.x > -7.8 && o.x < 6.8 && o.z > -4.8 && o.z < 5.6, `level ${n}: out of the map at ${o.x},${o.z}`);
      assert.ok(Number.isFinite(sim.suspicion) && Number.isFinite(sim.time));
    }
    assert.ok(JSON.stringify(sim.snapshot()).length < 9000);
  }
});
