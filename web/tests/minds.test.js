// How clever the guests are, and how many of them come in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, K, ACT, BOAR, DEER, DT } from '../shared/sim.js';
import { MISS_TIME } from '../shared/minds.js';
import { LEVELS } from '../shared/levels.js';
import { at, inRestroom, knockOut, lay, popups, press, run, seat, setup, swing } from './kit.js';
import { playLevel } from './bot.js';

const goo = (sim, x, z) => { const g = { id: sim.nextId++, sp: BOAR, x, z, scrub: 0 }; sim.goos.push(g); return g; };

test('a glimpse: guests keep looking at the spot, clever ones get up and check it', () => {
  for (const level of [2, 4]) {
    const { sim } = setup({ level }), c = seat(sim, DEER, 0);
    c.left = 1e9;
    goo(sim, c.x + c.fx * 1.6, c.z + 0.9);
    run(sim, 0.8); // not long enough to be sure
    assert.ok(c.notice >= 0.5 && c.st === S.SEATED);
    sim.goos = [];
    run(sim, 0.5);
    assert.ok(c.fz > 0.2, 'does not look there');
    popups(sim);
    run(sim, 1);
    assert.equal(c.st, level === 4 ? S.CHECKING : S.SEATED);
    assert.equal(sim.suspicion, 0);
    let there = false;
    for (let i = 0; i < 20 / DT && c.st !== S.SEATED; i++) { sim.step(); there ||= c.st === S.CHECKING && !c.way.length; }
    assert.equal(there, level === 4);
    assert.equal(c.st, S.SEATED);
    run(sim, 3);
    assert.ok(Math.abs(c.fz) < 0.01);
  }
});

test('somebody who checks a spot finds what is still there, and can be knocked out on the way', () => {
  const start = () => {
    const kit = setup({ level: 4 }), c = seat(kit.sim, DEER, 0), g = goo(kit.sim, c.x + c.fx * 1.6, c.z + 0.9);
    c.left = 1e9;
    run(kit.sim, 0.8);
    kit.sim.goos = [];
    run(kit.sim, 1.5);
    assert.equal(c.st, S.CHECKING);
    return { ...kit, c, g };
  };
  const found = start();
  found.sim.goos.push(found.g);
  run(found.sim, 4);
  assert.notEqual(found.c.st, S.SEATED);
  assert.ok(found.sim.suspicion > 0);
  const { sim, p, c } = start();
  at(p, c.x - c.fx * 0.9, c.z - c.fz * 0.9);
  swing(sim, p);
  assert.ok(!sim.customers.includes(c));
});

test('only one guest at a time gets up to look', () => {
  const { sim } = setup({ level: 5 }), all = [0, 1, 2].map((t) => Object.assign(seat(sim, DEER, t), { left: 1e9 }));
  for (let i = 0; i < 6; i++) {
    for (const c of all) if (c.st === S.SEATED) Object.assign(c.mind, { had: 1, look: { x: c.x, z: c.z + 1.2 }, calm: 0 }), (c.notice = 0.25);
    run(sim, 0.3);
    assert.ok(all.filter((c) => c.st === S.CHECKING).length <= 1);
  }
  assert.equal(all.filter((c) => c.st === S.CHECKING).length, 1);
});

test('a raised knife in plain view makes guests uneasy', () => {
  for (const [level, susp] of [[3, 0], [5, 4]]) {
    const { sim, p } = setup({ level }), c = seat(sim, DEER, 0);
    c.left = 1e9;
    at(p, c.x + c.fx * 2, c.z + 0.6, -c.fx, 0);
    for (let i = 0; i < 2.5 / DT; i++) { sim.command('a', 0, 0, ACT.HOLD | (i ? 0 : ACT.BONK)); sim.step(); }
    assert.equal(sim.suspicion > 0, susp > 0, `level ${level}`);
    assert.ok(sim.suspicion <= susp);
    assert.equal(c.mind.scared > 0, susp > 0);
  }
});

test('a missing neighbour is missed after a while; cake or a new guest does not bring them back', () => {
  const { sim, p } = setup({ level: 5 }), c = seat(sim, DEER, 0);
  c.left = 1e9;
  const gone = inRestroom(sim, BOAR, 1);
  at(p, gone.x, gone.z - 0.6);
  swing(sim, p);
  assert.ok(!sim.customers.includes(gone));
  sim.bodies = []; sim.goos = []; sim.items = [];
  sim.suspicion = 0;
  assert.ok(c.mind.miss > 0);
  run(sim, MISS_TIME + 0.2);
  assert.ok(sim.suspicion > 2 && sim.suspicion <= 3);
  assert.ok(popups(sim).some((t) => t.startsWith('THEY SHOULD BE BACK')));
  const simple = setup({ level: 2 }), d = seat(simple.sim, DEER, 0);
  knockOut(simple.sim, simple.p);
  assert.equal(d.mind.miss, 0);
});

test('hungry guests call for the chef, and a witness tells the others', () => {
  const { sim, p } = setup({ level: 9 }), c = seat(sim, DEER, 0);
  at(p, c.x, c.z + 2);
  c.left = c.max * 0.29;
  popups(sim);
  run(sim, 1);
  assert.ok(c.fz > 0.8);
  assert.equal(popups(sim).length, 1);
  const o = Object.assign(seat(sim, BOAR, 1), { left: 1e9 });
  Object.assign(o, { x: c.x + 2 });
  c.mind.look = { x: c.x, z: c.z + 2.4 };
  sim.panic(c, 'TEST');
  run(sim, 1.6);
  assert.ok(popups(sim).includes('OVER THERE! LOOK!'));
  assert.ok(o.fz > 0.3);
});

test('clever guests run around the chef instead of into their arms', () => {
  const closest = (level) => {
    const { sim, p } = setup({ level }), c = sim.spawnCustomer(BOAR, 0);
    Object.assign(c, { x: -3, z: 0.6, st: S.ENTERING, way: [] });
    sim.panic(c, 'TEST');
    let near = 0;
    at(p, -2.65, 2.7);
    for (let i = 0; i < 6 / DT && sim.customers.length; i++) { sim.step(); if (Math.hypot(c.x - p.x, c.z - p.z) < 0.6) near++; }
    assert.equal(sim.customers.length, 0);
    return near; // ticks in arm's reach
  };
  assert.ok(closest(4) < closest(3) * 0.8, `${closest(4)} and ${closest(3)}`);
});

test('the flow of guests: never an empty room for long, never more than the chef can take', () => {
  for (const n of [1, 3, 5, 8, 10]) for (const think of [0.4, 1.6]) {
    const { crowd: [, hi], max } = LEVELS[n - 1];
    let ticks = 0, none = 0, over = 0, most = 0;
    playLevel(n, { seed: n, think, watch: (s) => {
      if (s.state !== 'active') return;
      const w = s.inside().filter((c) => !c.served && !c.wolf).length; // the Howler sits there in addition
      ticks++;
      if (!w) none++;
      if (w > hi + 1.5) over++;
      most = Math.max(most, s.inside().length);
    } });
    assert.ok(none / ticks < 0.06, `level ${n}: nobody there for ${Math.round((none / ticks) * 100)}% of the shift`);
    assert.ok(over / ticks < 0.12, `level ${n}: too many for ${Math.round((over / ticks) * 100)}% of the shift`);
    assert.ok(most <= max + 1, `level ${n}: ${most} inside`);
  }
});

test('a chef who struggles gets fewer guests than one who keeps up', () => {
  const { sim } = setup({ level: 5, guests: true });
  sim.time = sim.span * 0.6;
  sim.flow = 0;
  const few = sim.wish();
  sim.flow = 1;
  assert.ok(sim.wish() > few + 1.2);
  const calm = sim.wish();
  for (let i = 0; i < 3; i++) lay(sim, BOAR, -2, -2.5);
  assert.ok(sim.wish() < calm); // a mess gives a break
  sim.addPlayer('b');
  assert.ok(sim.room === sim.cfg.max + 1);
  sim.flow = 0.5;
  for (let i = 0; i < 3; i++) sim.keepUp(0);
  assert.equal(sim.flow, 0);
  for (let i = 0; i < 9; i++) sim.keepUp(0.8);
  assert.equal(sim.flow, 1);
  assert.ok(K && press);
});
