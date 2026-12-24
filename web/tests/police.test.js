// The Space Police (section 9.1 of the design brief): C1 officers get dizzy, C2 officers can be cooked once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, K, ACT, BOAR, DEER, COP, COOK_TIME, PLATE, RECIPES } from '../shared/sim.js';
import { CALL_TIME, RADIO_BEEP, SIREN_TIME, callPolice } from '../shared/police.js';
import { Nav } from '../shared/world.js';
import { at, lay, popups, press, run, seat, setup, station, swing, use } from './kit.js';

/** A free spot in the dining room with room on both sides. */
function openFloor(map) {
  const nav = new Nav(map.solid, 0.31), { x0, x1, z0, z1 } = map.rooms.dining;
  for (let z = z1 - 0.5; z > z0; z -= 0.1) for (let x = x0 + 1.5; x < x1 - 2; x += 0.1) {
    let ok = true;
    for (let d = -1.2; d < 1.9; d += 0.1) ok &&= nav.free(x + d, z) && !map.onBelt({ x: x + d, z });
    if (ok) return { x, z };
  }
  throw new Error('no open floor');
}
/** An officer standing in the dining room, looking to the right. */
function raid(level) {
  const all = setup({ level }), { sim } = all;
  sim.time = 500;
  sim.checked = true;
  callPolice(sim, 'TEST');
  run(sim, SIREN_TIME + 0.1);
  const cop = sim.raid.cop;
  Object.assign(cop, openFloor(sim.map), { way: [], wait: 1e9, left: 1e9 });
  return { ...all, cop };
}
/** Behind them, out of the cone. */
const behind = (p, cop) => at(p, cop.x - 1, cop.z, 1, 0);
/** Facing right, and about to take a good look. */
const still = (cop) => Object.assign(cop, { r: Math.PI / 2, fx: 1, fz: 0, scan: 0 });

test('an escaped witness or a lot of suspicion calls the police, with a siren first', () => {
  const { sim } = setup({ level: 5 }), c = Object.assign(seat(sim), { x: 0, z: 3 });
  sim.panic(c, 'TEST');
  run(sim, 7);
  assert.equal(sim.customers.length, 0);
  assert.ok(sim.raid);

  const hot = setup({ level: 5 }).sim;
  hot.addSusp(75);
  run(hot, 0.1);
  assert.ok(hot.snapshot().siren > 4);
  assert.equal(hot.snapshot().cop, null);
  run(hot, SIREN_TIME);
  assert.ok(hot.snapshot().cop);
  assert.equal(callPolice(hot, 'AGAIN'), false); // one at a time

  const none = setup({ level: 3 }).sim; // no police in the first levels
  none.addSusp(75);
  run(none, 0.5);
  assert.equal(none.raid, null);
});

test('an officer walks the beat and leaves when everything is clean', () => {
  const { sim } = setup({ level: 5 });
  callPolice(sim, 'TEST');
  run(sim, SIREN_TIME + 40);
  assert.deepEqual([sim.raid, sim.state], [null, 'active']);
});

test('evidence in view: three seconds of radio call, then the shift is over', () => {
  const { sim, cop } = raid(5);
  still(cop);
  lay(sim, BOAR, cop.x + 1.6, cop.z);
  run(sim, 0.4);
  assert.ok(cop.sees);
  run(sim, CALL_TIME - 0.9);
  assert.equal(sim.state, 'active');
  run(sim, 1);
  assert.deepEqual([sim.state, sim.why], ['busted', 'police']);
});

test('taking the evidence away in time ends the call', () => {
  const { sim, cop } = raid(5);
  still(cop);
  const b = lay(sim, BOAR, cop.x + 1.6, cop.z);
  run(sim, 1.5);
  assert.ok(cop.call > 1);
  sim.bodies = sim.bodies.filter((q) => q !== b);
  run(sim, 0.4);
  assert.deepEqual([cop.call, cop.sees], [0, null]);
});

test('C1: a blow from behind makes the officer dizzy for 4 s, once per raid, and is no body', () => {
  const { sim, p, cop } = raid(5);
  still(cop);
  lay(sim, BOAR, cop.x + 1.6, cop.z);
  run(sim, 1.5);
  assert.ok(cop.call > 0);
  behind(p, cop);
  swing(sim, p);
  assert.deepEqual([cop.stun, cop.call, sim.bodies.length, sim.goos.length], [4, 0, 1, 0]);
  sim.bodies = [];
  run(sim, 3.8);
  assert.ok(cop.stun > 0);
  run(sim, 0.4);
  assert.deepEqual([cop.stun, sim.raid.cop], [0, cop]); // back to work
  still(cop);
  behind(p, cop);
  popups(sim);
  swing(sim, p);
  assert.equal(cop.stun, 0);
  assert.match(popups(sim).join(), /WON'T WORK TWICE/);
});

test('C1: guests who see the blow cost 18, and it never works from the front', () => {
  const { sim, p, cop } = raid(5), w = seat(sim, DEER);
  Object.assign(w, { x: cop.x, z: cop.z - 1.5, fx: 0, fz: 1 });
  still(cop);
  at(p, cop.x + 1, cop.z, -1, 0);
  swing(sim, p);
  assert.deepEqual([cop.stun, sim.suspicion], [0, 0]);
  behind(p, cop);
  swing(sim, p);
  assert.deepEqual([cop.stun, sim.suspicion, w.st], [4, 18, S.PANIC]);
});

test('C2: the first officer can be cooked; the radio must burn within 12 s', () => {
  const { sim, p, cop } = raid(9);
  still(cop);
  behind(p, cop);
  swing(sim, p);
  assert.deepEqual([sim.raid, sim.floor, sim.bodies.length, sim.bodies[0].sp], [null, 20, 1, COP]);
  assert.ok(sim.snapshot().beep > RADIO_BEEP - 0.5);
  p.held = sim.items.find((i) => i.k === K.RADIO);
  sim.items = [];
  use(sim, p, 'incinerator');
  assert.equal(sim.snapshot().beep, 0);

  // Everybody takes the Officer Special.
  station(sim, 'grill').item = sim.makeItem(K.CUT_COP);
  run(sim, COOK_TIME + 0.1);
  use(sim, p, 'grill');
  assert.equal(p.held.k, K.GRL_COP);
  use(sim, p, 'plate');
  press(sim, p);
  assert.equal(p.held.k, PLATE + RECIPES.special.parts);
  const c = seat(sim);
  sim.order(c, 'garden');
  Object.assign(p, sim.approach(c));
  press(sim, p);
  assert.equal(sim.cash, RECIPES.special.price);
});

test('C2: a radio that is not burned gives the diner away', () => {
  const { sim, p, cop } = raid(9);
  still(cop);
  behind(p, cop);
  swing(sim, p);
  sim.goos = [];
  sim.bodies = [];
  run(sim, RADIO_BEEP + 0.1);
  assert.deepEqual([sim.state, sim.why], ['busted', 'radio']);
});

test('C2: later officers wear a helmet: the knife goes clang, a tossed item gives 2 s, then the call starts over', () => {
  const { sim, p, cop } = raid(9);
  cop.helmet = true;
  still(cop);
  lay(sim, BOAR, cop.x + 1.6, cop.z);
  run(sim, 1.5);
  const { call } = cop;
  assert.ok(call > 1);
  behind(p, cop);
  popups(sim);
  swing(sim, p);
  assert.match(popups(sim).join(), /CLANG/);
  assert.deepEqual([cop.stun, cop.call >= call], [0, true]);
  p.held = sim.makeItem(K.TOMATO);
  press(sim, p, ACT.TOSS);
  run(sim, 0.3);
  assert.ok(cop.stun > 1.5);
  assert.equal(cop.call, 0);
  run(sim, 2.3); // the body is still there: three fresh seconds
  assert.ok(cop.call > 0 && cop.call < 1.2, `${cop.call}`);
  assert.equal(sim.state, 'active');
  run(sim, CALL_TIME);
  assert.equal(sim.why, 'police');

  const next = setup({ level: 10 }).sim;
  next.checked = next.copCooked = true;
  callPolice(next, 'TEST');
  run(next, SIREN_TIME + 0.1);
  assert.equal(next.raid.cop.helmet, true);
});

test('late levels have one routine check, whatever happens', () => {
  const { sim } = setup({ level: 9 });
  sim.time = sim.cfg.time * sim.cfg.checkin + 0.5;
  run(sim, 1);
  assert.ok(sim.raid && sim.checked);
});
