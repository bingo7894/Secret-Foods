// One to four chefs who are solid, and a restroom for one guest at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, S, K, ACT, BOAR, DEER, OCTO, DT, MAX_PLAYERS } from '../shared/sim.js';
import { LEVELS, goalsFor } from '../shared/levels.js';
import { inside } from '../shared/world.js';
import { callPolice } from '../shared/police.js';
import { playLevel } from './bot.js';
import { at, inRestroom, lay, popups, press, run, seat, setup, station } from './kit.js';

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const walk = (sim, p, x, z, sec) => { for (let i = 0; i < Math.round(sec / DT); i++) sim.command(p.id, x, z, 0); };
const chefs = (n, opts) => { const s = setup(opts); while (s.sim.players.size < n) s.sim.addPlayer('abcdef'[s.sim.players.size]); return { ...s, all: [...s.sim.players.values()] }; };

test('up to four chefs, each at a free place of their own; a fifth has to wait', () => {
  for (const level of LEVELS.map((_, i) => i + 1)) {
    const { sim, map, all } = chefs(MAX_PLAYERS, { level });
    assert.equal(MAX_PLAYERS, 4);
    assert.equal(sim.addPlayer('x'), null);
    assert.deepEqual(all.map((p) => p.slot), [0, 1, 2, 3]);
    for (const [i, p] of all.entries()) {
      const q = { x: p.x, z: p.z };
      map.collide(q, 0.3);
      assert.ok(gap(p, q) < 1e-6, `level ${level}, chef ${i + 1} starts inside something`);
      for (const o of all.slice(i + 1)) assert.ok(gap(p, o) > 0.6);
    }
  }
  const { sim } = chefs(3);
  sim.removePlayer('b');
  assert.equal(sim.addPlayer('y').slot, 1); // the free colour is given out again
});

test('chefs push each other, and somebody at the chop board stands firm', () => {
  const { sim, all: [p, q] } = chefs(2);
  at(p, -4, 1.2, 1, 0);
  at(q, -3, 1.2, 1, 0);
  walk(sim, p, 1, 0, 0.3);
  assert.ok(q.x > -2.95, 'was not pushed');
  assert.ok(gap(p, q) > 0.5, `${gap(p, q)}`);
  assert.ok(sim.tally.bumps === 1 && sim.takeEvents().some((e) => e.t === 'k' && e.a === 'a' && e.b === 'b'));
  const board = station(sim, 'chop');
  board.item = sim.makeItem(K.LETTUCE);
  at(q, board.x, board.z + 0.7, 0, -1);
  press(sim, q);
  assert.ok(q.work >= 0);
  at(p, board.x + 0.75, board.z + 0.7, -1, 0);
  walk(sim, p, -1, 0, 0.2);
  assert.deepEqual([q.x, q.work >= 0], [board.x, true]);
});

test('nobody is stuck for good: chefs face to face in a doorway get past each other', () => {
  const { sim, map, all: [p, q] } = chefs(2), { door } = map.restroom;
  at(p, door.x, door.z - 0.9, 0, 1);
  at(q, door.x, door.z + 0.9, 0, -1);
  for (let i = 0; i < 2.5 / DT; i++) { sim.command('a', 0, 1, 0); sim.command('b', 0, -1, 0); }
  assert.ok(p.z > door.z + 0.8 && q.z < door.z - 0.8, `${p.z} ${q.z}`);
});

test('a chef in the way is told so, and holds a guest up for a moment only', () => {
  const { sim, p, map } = setup(), c = seat(sim, DEER, 0);
  sim.goBreak(c, false, '', '');
  at(p, map.restroom.door.x, map.restroom.door.z, 0, 1);
  let near = 9, texts = [];
  for (let i = 0; i < 12 / DT && c.st !== S.IN_RESTROOM; i++) {
    at(p, map.restroom.door.x, map.restroom.door.z, 0, 1); // does not budge
    sim.step();
    if (!(c.slip > 0)) near = Math.min(near, gap(p, c));
    texts.push(...popups(sim));
  }
  assert.equal(c.st, S.IN_RESTROOM);
  assert.ok(near > 0.4, `${near}`);
  const o = seat(sim, BOAR, 1);
  o.st = S.ENTERING;
  o.way = [{ x: o.x, z: 4 }];
  Object.assign(o, { x: -2.4, z: 1, y: 0 });
  at(p, -3.4, 1, 1, 0);
  walk(sim, p, 1, 0, 0.25);
  assert.match(popups(sim).join(), /HEY!|WATCH IT!|EXCUSE YOU!|MY FOOT!/);
});

test('an officer walks straight on and shoves chefs aside', () => {
  const { sim, p } = setup({ level: 5 });
  callPolice(sim, 'TEST');
  run(sim, sim.raid.siren + 0.6);
  const { cop } = sim.raid;
  let closest = 9;
  for (let i = 0; i < 4 / DT; i++) { sim.step(); if (cop.way.length && gap(p, cop) > 1) at(p, cop.x + cop.fx * 0.7, cop.z + cop.fz * 0.7); closest = Math.min(closest, gap(p, cop)); }
  assert.ok(closest > 0.35, `${closest}`);
});

test('more chefs: a bigger kitchen, more guests and dearer stars, and leaving makes them cheaper again', () => {
  const sim = new Sim({ rng: () => 0.5, lessons: false, level: 1 });
  sim.addPlayer('a');
  const boards = () => sim.stations.filter((s) => s.kind === 'chop').length, { room, goals } = sim;
  assert.deepEqual([boards(), goals], [1, LEVELS[0].stars]);
  sim.addPlayer('b');
  assert.equal(boards(), 2);
  sim.addPlayer('c');
  sim.addPlayer('d');
  assert.deepEqual([sim.room, sim.goals, sim.snapshot().goals], [room + 3, goalsFor(1, 4), goalsFor(1, 4)]);
  sim.begin();
  sim.openShop();
  sim.removePlayer('d');
  assert.deepEqual(sim.goals, goalsFor(1, 3));
  sim.addPlayer('e'); // joins in the middle of a shift: the others do not pay for it
  assert.deepEqual(sim.goals, goalsFor(1, 3));
  for (let n = 1; n <= LEVELS.length; n++) for (let c = 1; c < 4; c++) goalsFor(n, c + 1).forEach((v, i) => assert.ok(v > goalsFor(n, c)[i]));
});

// ------------------------------------------------------------------ the restroom
test('boars and octo-folk stand at the urinal with their backs to the room, then wash their hands; deer wash their faces', () => {
  for (const level of [3, 6, 9]) for (const sp of [BOAR, DEER, OCTO]) {
    const { sim, map } = setup({ level }), { spots: [urinal, sink] } = map.restroom, c = seat(sim, sp, 0), spots = new Set(), sounds = [];
    c.id = 15; // one of those who wash
    c.left = 1e9;
    sim.goBreak(c, false, '', '');
    let round = 0;
    for (let i = 0; i < 30 / DT && c.st !== S.ENTERING; i++) {
      sim.step();
      sounds.push(...sim.takeEvents().filter((e) => e.t === 's').map((e) => e.n));
      if (c.st !== S.IN_RESTROOM || c.mv) continue;
      const spot = map.restroom.spots[c.at];
      assert.ok(gap(c, spot) < 0.2);
      spots.add(c.at);
      if (c.at === 0) assert.ok(c.fx * spot.fx + c.fz * spot.fz > 0.9 || c.secluded > 4, 'looks away from the wall');
      else if (c.fx * spot.fx + c.fz * spot.fz < -0.5) round++;
    }
    assert.equal(c.st, S.ENTERING);
    assert.deepEqual([...spots], sp === DEER ? [1] : [0, 1], `level ${level}, species ${sp}`);
    assert.ok(sounds.includes('splash') && sounds.includes('flush') === (sp !== DEER));
    if (sp !== DEER) assert.equal(round, 0);
    assert.ok(gap(urinal, sink) > 0.9);
  }
});

test('jumpy deer turn round at the sink every few seconds, boars never do', () => {
  const back = (sp) => {
    const { sim } = setup({ level: 5 }), c = inRestroom(sim, sp);
    let n = 0;
    for (let i = 0; i < 10 / DT; i++) { sim.step(); if (c.fz > 0.6) n++; }
    return n * DT;
  };
  assert.equal(back(BOAR), 0);
  assert.ok(back(DEER) > 1.5 && back(DEER) < 5, `${back(DEER)}`);
});

test('occupied: a guest full of soda waits at the table, and goes when the door is free', () => {
  const { sim, map } = setup({ level: 6 }), first = inRestroom(sim, OCTO), c = seat(sim, BOAR, 1);
  c.left = first.left = 1e9;
  first.secluded = 2;
  sim.forceBreak(c, false);
  assert.deepEqual([c.st, c.urge], [S.SEATED, true]);
  assert.match(popups(sim).join(), /OCCUPIED/);
  let met = false, went = false;
  for (let i = 0; i < 25 / DT && !went; i++) {
    sim.step();
    met ||= inside(map.rooms.restroom, c) && inside(map.rooms.restroom, first);
    went = c.st === S.IN_RESTROOM;
  }
  assert.ok(went && !met && !c.urge);
});

test('a date and a curious neighbour wait outside too', () => {
  const { sim } = setup({ level: 9 }), busy = inRestroom(sim, BOAR), a = seat(sim, DEER, 1), n = seat(sim, OCTO, 2);
  Object.assign(a, { left: 1e9, pair: 999, whereMate: 'restroom', alone: 19.9 });
  Object.assign(n, { left: 1e9 });
  Object.assign(n.mind, { miss: 0.5, place: 'restroom' });
  run(sim, 3);
  assert.deepEqual([a.st, n.st], [S.SEATED, S.SEATED]);
  sim.removeCustomer(busy);
  run(sim, 1.2);
  const up = [a, n].filter((c) => c.st !== S.SEATED);
  assert.equal(up.length, 1, 'only one of them goes');
});

test('whole shifts: there are never two guests in the restroom', () => {
  for (const [level, chefs] of [[2, 1], [5, 2], [7, 1], [8, 3], [10, 2]]) for (const seed of [1, 2]) {
    let visits = 0;
    playLevel(level, { seed, chefs, watch: (s) => {
      const in_ = s.customers.filter((c) => inside(s.map.rooms.restroom, c));
      if (in_.length) visits++;
      assert.ok(in_.length < 2, `level ${level}: ${in_.map((c) => `${c.sp} ${c.st} ${c.label} ${c.x.toFixed(1)},${c.z.toFixed(1)}`)}`);
    } });
    assert.ok(visits > 60);
  }
  assert.ok(lay && ACT);
});
