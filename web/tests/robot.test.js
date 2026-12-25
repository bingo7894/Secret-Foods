// The robot from the night shop: who hires it, whom it listens to, and whether it can run a kitchen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACT, BOAR, DEER, DT, K, MAX_PLAYERS, PLATE, RECIPES, Sim } from '../shared/sim.js';
import { BOT, BOT_SLOT, ORDERS, robotSpot } from '../shared/robot.js';
import { LEVELS, goalsFor, mapOf } from '../shared/levels.js';
import { inside } from '../shared/world.js';
import { at, inRestroom, lay, popups, press, run, seat, setup, station } from './kit.js';

const helped = (opts = {}) => { const s = setup({ gear: ['robot'], ...opts }), { p: bot } = s.sim.robot; return { ...s, bot }; };
/** Let the shift go on until something is true, at most `sec` seconds. The person stands still. */
const until = (sim, ok, sec = 20) => { for (let i = 0; i < sec / DT; i++) { sim.command('a', 0, 0, 0); sim.step(); if (ok()) return true; } return false; };
/** A whole shift with somebody at the keys who does not press any. */
function shift(level, seed, orders = 'all') {
  let s = seed * 7919;
  const sim = new Sim({ rng: () => ((s = (s * 16807) % 2147483647) / 2147483647), level, lessons: false, gear: ['robot'] });
  sim.addPlayer('a');
  sim.tellRobot(orders);
  sim.begin();
  for (let i = 0; i < 25 / DT; i++) { sim.command('a', 0, 0, 0); sim.step(); }
  assert.equal(sim.state, 'prep', 'it opened the doors on its own');
  sim.openShop();
  for (let i = 0; i < 600 / DT && sim.active; i++) { sim.command('a', 0, 0, 0); sim.step(); }
  return sim;
}

test('it comes to work only for those who own it, and does not count as a chef', () => {
  assert.equal(setup().sim.robot, null);
  const { sim, bot } = helped({ open: false });
  assert.deepEqual([bot.id, bot.slot, bot.bot, sim.people.length, sim.crew], [BOT, BOT_SLOT, true, 1, 1]);
  assert.deepEqual(sim.goals, goalsFor(sim.level, 1));
  for (let i = 1; i < MAX_PLAYERS; i++) assert.equal(sim.addPlayer(`p${i}`).slot, i); // all four still fit
  assert.equal(sim.addPlayer('x'), null);
  assert.equal([...sim.players.keys()].at(-1), BOT);
  const seen = sim.snapshot().players.at(-1);
  assert.deepEqual([seen.bot, seen.task, seen.orders, Object.keys(seen.pocket).length], [true, 'idle', 'all', 0]);
  sim.setGear([]);
  sim.startLevel(sim.level);
  assert.equal(sim.robot, null); // put away again
});

test('it starts in the kitchen of every level, in nobody\'s way', () => {
  for (const level of LEVELS.map((_, i) => i + 1)) {
    const map = mapOf(level), q = robotSpot(map), free = { ...q };
    map.collide(free, 0.3);
    assert.ok(Math.hypot(free.x - q.x, free.z - q.z) < 1e-6 && inside(map.rooms.kitchen, q), `level ${level}`);
    for (const s of map.spawns) assert.ok(Math.hypot(s.x - q.x, s.z - q.z) > 0.6, `level ${level}`);
  }
});

test('lessons are for people: it watches until they are over', () => {
  const sim = new Sim({ rng: () => 0.5, level: 2, gear: ['robot'], learned: [] });
  sim.addPlayer('a');
  sim.begin();
  assert.ok(sim.lesson);
  run(sim, 6);
  const { p } = sim.robot;
  assert.equal(p.task, 'watch');
  assert.ok(!p.held && sim.stations.every((s) => !s.item));
  sim.skipLessons();
  assert.ok(until(sim, () => sim.stations.some((s) => s.item), 15), 'and then it gets going');
});

test('it leaves alone what somebody is about to use, and whom they are about to serve', () => {
  const { sim, p, bot } = helped({ level: 4 }), board = station(sim, 'chop');
  board.item = sim.makeItem(K.TOMATO);
  at(p, board.x, board.z + 0.8, 0, -1);
  at(bot, board.x + 1.4, board.z + 1, 0, -1);
  for (let i = 0; i < 3 / DT; i++) { sim.command('a', 0, 0, 0); sim.robot.quietFor.set('a', 0); sim.step(); }
  assert.equal(board.item?.k, K.TOMATO);
  assert.equal(p.work, -1);
  const near = seat(sim, BOAR, 0, { dish: 'rainbow' }), far = seat(sim, DEER, 2, { dish: 'rainbow' }), other = seat(sim, BOAR, 1, { dish: 'garden' }), all = [near, far, other], { robot } = sim;
  at(p, near.x + 1.2, near.z, -1, 0);
  p.held = sim.makeItem(PLATE);
  robot.quietFor.set('a', 0);
  assert.deepEqual(robot.mine(all), all); // an empty plate is for nobody yet
  p.held.k = PLATE + RECIPES.rainbow.parts;
  assert.deepEqual(robot.mine(all), [far, other]);
  robot.quietFor.set('a', 60); // whoever went away from the keys does not serve anybody
  assert.deepEqual(robot.mine(all), all);
});

test('it catches what is thrown to it, and a full pair of claws only goes clang', () => {
  const { sim, p, bot } = helped({ level: 4 });
  sim.robot.tick = () => {}; // stands still
  at(p, -4, 2.9, 1, 0);
  at(bot, -2.9, 2.9, -1, 0);
  p.held = sim.makeItem(K.TOMATO);
  press(sim, p, ACT.TOSS);
  run(sim, 1);
  assert.equal(bot.held?.k, K.TOMATO);
  bot.held = sim.makeItem(K.BUN);
  p.held = sim.makeItem(K.LETTUCE);
  sim.takeEvents();
  press(sim, p, ACT.TOSS);
  run(sim, 1);
  assert.ok(popups(sim).some((t) => t.startsWith('CLANG!')));
  assert.deepEqual([bot.held.k, bot.daze, sim.items.length], [K.BUN, 0, 1]); // a head made of steel
});

test('with the kitchen empty it chops, builds plates and serves on its own', () => {
  const { sim, p } = helped({ level: 4 });
  at(p, -6.5, 4, 0, 1);
  seat(sim, BOAR, 0, { dish: 'garden' });
  assert.ok(until(sim, () => sim.served === 1, 40));
  assert.ok(sim.cash > 0);
});

test('somebody who stands in the gangway and does not move cannot hold it up', () => {
  const { sim, p, bot } = helped({ level: 5 }), board = sim.stations[7];
  at(p, -0.38, -2.75, 0, -1);
  at(bot, 0.6, -3, -1, 0);
  bot.held = sim.makeItem(K.RAW_DEER);
  assert.equal(board.kind, 'chop');
  assert.ok(until(sim, () => sim.stations.some((s) => s.kind === 'chop' && s.item?.k === K.RAW_DEER), 5), `it is still at ${bot.x.toFixed(1)}, ${bot.z.toFixed(1)}`);
});

test('it hunts for meat, hides nothing it can grind, and wipes the floor', () => {
  const { sim, p } = helped({ level: 4 });
  at(p, 0, 4, 0, 1);
  const c = inRestroom(sim, BOAR);
  c.meat = -1;
  seat(sim, DEER, 0, { dish: 'boar' }).left = 200;
  assert.ok(until(sim, () => sim.bonks === 1, 30), 'nobody was knocked out');
  assert.ok(until(sim, () => sim.evidenceCount() === 0 && !sim.bodies.length, 30), 'it left traces');
});

test('a witness does not get past it', () => {
  const { sim, p, bot, map } = helped({ level: 4 }), c = seat(sim, DEER, 0);
  at(p, -6.5, 4, 0, 1);
  at(bot, map.entrance.x, map.entrance.z - 1.6, 0, -1);
  sim.panic(c, 'BODY!');
  assert.ok(until(sim, () => !sim.customers.includes(c), 15));
  assert.deepEqual([sim.tally.escaped, sim.bonks], [0, 1]);
});

test('with a second pair of hands a heavy body goes at full speed', () => {
  const { sim, p, bot } = helped({ level: 4 });
  at(p, -4, 1.4, 1, 0);
  at(bot, -4.6, 2.4, 0, -1);
  const b = lay(sim, BOAR, -4.8, 1.4);
  p.drag = b;
  b.by = 'a';
  let helps = false;
  for (let i = 0; i < 4 / DT && !helps; i++) { sim.command('a', 1, 0, 0); sim.step(); helps = b.help === BOT; }
  assert.ok(helps && bot.lift === b);
  assert.equal(bot.task === 'haul' || bot.task === 'idle', true);
  press(sim, p); // whoever lets go, lets go for both
  run(sim, 0.5);
  assert.equal(bot.lift, null);
});

test('orders: only the food, only the dirty work, or everything', () => {
  assert.deepEqual(ORDERS, ['all', 'cook', 'dirty']);
  const { sim } = helped({ level: 4 });
  sim.takeEvents();
  sim.tellRobot('cook');
  assert.equal(sim.snapshot().players.at(-1).orders, 'cook');
  assert.ok(popups(sim).some((t) => t.includes('JUST COOK')));
  for (const junk of ['nope', undefined, null, 7, 'constructor']) sim.tellRobot(junk);
  assert.equal(sim.orders, 'cook');
  const cook = shift(4, 3, 'cook'), dirty = shift(4, 3, 'dirty');
  assert.ok(cook.bonks === 0 && cook.served >= 3, `only the food: ${cook.bonks} knocked out, ${cook.served} served`);
  assert.ok(dirty.served === 0, `only the dirty work: ${dirty.served} served`);
});

test('it runs a kitchen all by itself: at least one star in most shifts of every kind of level', () => {
  for (const level of [2, 5, 9, 12]) {
    const runs = [1, 2, 3].map((seed) => shift(level, seed));
    assert.ok(runs.filter((s) => s.state === 'win' && s.stars >= 1).length >= 2, `level ${level}: ${runs.map((s) => `${s.state} ${s.stars}`)}`);
    assert.ok(runs.every((s) => s.robot && s.people.length === 1));
  }
});

test('it waits outside while the shop is open, and is back for the next shift', () => {
  const { sim } = helped({ level: 3 });
  [sim.cash] = sim.goals;
  sim.finish(false);
  sim.advance(false, true);
  assert.deepEqual([sim.state, sim.robot, sim.players.has(BOT)], ['shop', null, false]);
  const { exit } = sim.map;
  at(sim.players.get('a'), exit.x - 0.6, exit.z, 1, 0);
  press(sim, sim.players.get('a'));
  assert.deepEqual([sim.state, sim.level, sim.players.has(BOT)], ['ready', 4, true]);
});
