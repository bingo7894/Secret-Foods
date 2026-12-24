// The campaign itself: every map can be walked, every lesson can be finished, every level can be won.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, S, DT } from '../shared/sim.js';
import { Nav } from '../shared/world.js';
import { LEVELS, WORLDS, clampLevel, mapOf } from '../shared/levels.js';
import { playLevel } from './bot.js';

const numbers = LEVELS.map((_, i) => i + 1);

test('level table: sane numbers, and nothing is used before it exists', () => {
  const known = new Set(['belt', 'chute', 'dumpster', 'grill2', 'radio', 'sign', 'soda', 'stall']);
  for (const l of LEVELS) {
    assert.ok(WORLDS[l.world], l.name);
    assert.ok(l.stars[0] < l.stars[1] && l.stars[1] < l.stars[2], l.name);
    assert.ok(l.crate > 0 && l.max > 0 && l.time > 60 && l.news.length, l.name);
    for (const h of l.has) assert.ok(known.has(h), `${l.name}: ${h}`);
  }
  assert.deepEqual([clampLevel(0), clampLevel('x'), clampLevel(99), clampLevel(3.7)], [1, 1, LEVELS.length, 3]);
  const map = mapOf(1);
  assert.deepEqual([map.hides.length, map.sign, map.radio, map.chute, map.belt], [0, null, null, null, null]);
});

test('maps: chefs and guests can get everywhere they need to', () => {
  for (const n of numbers) {
    const map = mapOf(n), chef = new Nav(map.solid, 0.31), from = map.spawns[0], name = LEVELS[n - 1].name;
    for (const o of [...map.stations, ...map.hides, map.sign?.dock, map.radio, map.chute].filter(Boolean)) {
      const near = [];
      for (let a = 0; a < 16; a++) for (const d of [0.75, 1, 1.3]) near.push({ x: o.x + Math.cos(a * 0.3927) * d, z: o.z + Math.sin(a * 0.3927) * d });
      assert.ok(near.some((q) => chef.free(q.x, q.z) && !map.wallBetween(q.x, q.z, o.x, o.z) && chef.path(from, q)), `${name}: cannot reach ${o.kind || o.title || 'tool'} at ${o.x},${o.z}`);
    }
    const goals = [...map.tables.flatMap((t) => t.seats.map((s) => ({ x: s.ax, z: s.az }))), ...map.restroom.spots, ...(map.smoke?.spots || [])];
    for (const q of goals) {
      assert.ok(map.guests.path(map.entrance, q), `${name}: no way in to ${q.x},${q.z}`);
      assert.ok(map.guests.path(q, map.entrance), `${name}: no way out from ${q.x},${q.z}`);
    }
  }
});

test('guests finish restroom and smoking trips, and flee from anywhere, on every level', () => {
  for (const n of numbers) {
    const sim = new Sim({ rng: () => 0.5, lessons: false, level: n });
    sim.addPlayer('a');
    sim.begin();
    sim.spawnTimer = 1e9;
    sim.time = 1e9;
    sim.map.tables.forEach((_, table) => {
      for (const smoke of sim.map.smoke ? [false, true] : [false]) {
        sim.customers = [];
        const c = sim.spawnCustomer(0, table, { smoke });
        c.routine = 0.1;
        c.left = 1e9;
        let away = false, back = false;
        for (let i = 0; i < 45 / DT && !back; i++) {
          sim.step();
          if (c.st === (smoke ? S.IN_SMOKING : S.IN_RESTROOM)) away = true;
          if (away && c.st === S.SEATED) back = true;
        }
        assert.ok(back, `level ${n}, table ${table}, smoke ${smoke}`);
      }
    });
    for (const q of [...sim.map.restroom.spots, ...(sim.map.smoke?.spots || []), ...sim.map.tables.map((t) => ({ x: t.seats[0].ax, z: t.seats[0].az }))]) {
      sim.customers = [];
      sim.floor = 0;
      const c = Object.assign(sim.spawnCustomer(0, 0), q, { st: S.ENTERING });
      sim.panic(c, 'TEST');
      sim.suspicion = 0;
      for (let i = 0; i < 9 / DT; i++) sim.step();
      assert.equal(sim.customers.length, 0, `level ${n}: stuck from ${q.x},${q.z}`);
      assert.equal(sim.floor, 15);
    }
  }
});

test('every lesson can be finished, stops the clock, and is taught only once', () => {
  for (const n of numbers.filter((q) => LEVELS[q - 1].lessons.length)) {
    const { lessons, time } = LEVELS[n - 1];
    const { sim, taught } = playLevel(n, { seed: n, lessons: true, think: 1.2 });
    assert.equal(sim.lesson, '', `level ${n} stuck in "${sim.lesson}"`);
    for (const l of lessons) assert.ok(sim.learned.has(l), `level ${n}: ${l}`);
    assert.ok(taught > 1 && taught < 60, `level ${n}: ${taught} s of lessons`);
    if (sim.state === 'win') assert.ok(Math.abs(sim.tick * DT - taught - time) < 1, `level ${n}: the clock ran during lessons`);
    sim.startLevel(n);
    assert.equal(sim.lesson, '');
  }
});

test('lessons: skip, no bust, and a lost guest is replaced', () => {
  const sim = new Sim({ rng: () => 0.5, level: 1 });
  sim.addPlayer('a');
  sim.begin();
  sim.skipLessons();
  assert.equal(sim.lesson, '');
  assert.equal(sim.takeEvents().filter((e) => e.t === 'l').length, 4);

  sim.learned = new Set(['cook']);
  sim.startLevel(1);
  sim.begin();
  assert.equal(sim.lesson, 'bonk');
  for (let i = 0; i < 60; i++) sim.step();
  const first = sim.star;
  assert.ok(first);
  sim.customers = [];
  sim.step();
  assert.ok(sim.star && sim.star !== first);
  sim.addSusp(500);
  for (let i = 0; i < 60; i++) sim.step();
  assert.ok(sim.active && sim.suspicion <= 60);
});

test('every level can be won by a plain bot, and stars are neither free nor out of reach', () => {
  for (const n of numbers) {
    const runs = [1, 2, 3, 4].map((seed) => playLevel(n, { seed, think: 0.8 }).sim), quick = [1, 2, 3, 4].map((seed) => playLevel(n, { seed, think: 0.25 }).sim);
    assert.ok(runs.filter((s) => s.won).length >= 3, `level ${n}: ${runs.map((s) => `${s.state} $${s.cash}`)}`);
    assert.ok(quick.some((s) => s.stars === 3), `level ${n}: nobody gets three stars, ${quick.map((s) => `$${s.cash}`)}`);
    const idle = new Sim({ rng: () => 0.5, lessons: false, level: n });
    idle.addPlayer('a');
    idle.begin();
    while (idle.active) idle.step();
    assert.equal(idle.won, false);
  }
});

test('soak: random two-player input on every level keeps a valid state', () => {
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dir = { a: [0, 0], b: [0, 0] };
  for (const n of numbers) {
    const sim = new Sim({ rng, level: n, lessons: n % 2 === 0 });
    sim.addPlayer('a'); sim.addPlayer('b');
    sim.begin();
    for (let i = 0; i < 120 / DT; i++) {
      for (const id of ['a', 'b']) {
        if (rng() < 0.03) dir[id] = [Math.round(rng() * 2 - 1), Math.round(rng() * 2 - 1)];
        sim.command(id, ...dir[id], rng() < 0.05 ? 1 << Math.floor(rng() * 3) : 0);
      }
      sim.step();
      if (!sim.active) { sim.startLevel(n); sim.begin(); }
      for (const o of [...sim.players.values(), ...sim.items, ...sim.bodies.filter((b) => !b.by)]) assert.ok(o.x > -7 && o.x < 6.8 && o.z > -4.8 && o.z < 4.7, `level ${n}: out of the map at ${o.x},${o.z}`);
      assert.ok(Number.isFinite(sim.suspicion));
    }
    assert.ok(JSON.stringify(sim.snapshot()).length < 8000);
  }
});
