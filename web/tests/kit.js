// Helpers shared by the rule tests.
import { Sim, S, ACT, BOAR, DT, RAISE_TIME, SPECIES } from '../shared/sim.js';
import { Nav } from '../shared/world.js';

/** A diner that is open, with nobody inside and nobody on the way unless `guests` is set. No surprises either, unless `twists` is. */
export function setup({ level = 5, open = true, guests = false, twists = false, ...opts } = {}) {
  const sim = new Sim({ rng: () => 0.5, lessons: false, level, ...opts }), p = sim.addPlayer('a');
  sim.begin();
  if (open) sim.openShop();
  sim.spawnTimer = sim.breakTimer = 999;
  if (!guests) sim.arrive = () => {};
  if (!twists) { sim.due = []; sim.raccoon.wait = Infinity; }
  return { sim, p, map: sim.map };
}
export const run = (sim, sec) => { for (let i = 0; i < Math.round(sec / DT); i++) sim.step(); };
export const at = (p, x, z, fx = 0, fz = 1) => Object.assign(p, { x, z, fx, fz, r: Math.atan2(fx, fz), cd: 0, down: 0 });
export const press = (sim, p, act = ACT.INTERACT) => { p.cd = 0; sim.command(p.id, 0, 0, act); };
export const popups = (sim) => sim.takeEvents().filter((e) => e.t === 'p').map((e) => e.text);

const navs = new Map();
/** Put the chef on a free spot within reach of something, facing it, with no wall in between. */
export function stand(sim, p, o, reach = 1.2) {
  const { map } = sim, nav = navs.get(map) || navs.set(map, new Nav(map.solid, 0.31)).get(map);
  for (const d of [0.8, 0.9, 1, 1.1, reach]) for (const [x, z] of [[0, d], [d, 0], [-d, 0], [0, -d]]) {
    if (nav.free(o.x + x, o.z + z) && !map.wallBetween(o.x + x, o.z + z, o.x, o.z)) return at(p, o.x + x, o.z + z, -Math.sign(x), -Math.sign(z));
  }
  throw new Error(`no room beside ${JSON.stringify(o)}`);
}
export const station = (sim, kind, n = 0) => sim.stations.filter((s) => s.kind === kind)[n];
export const use = (sim, p, kind, n) => { stand(sim, p, station(sim, kind, n)); press(sim, p); };
/** Hold the knife key for `sec` seconds, then let go. */
export function swing(sim, p, sec = RAISE_TIME + 0.05) {
  p.cd = 0;
  sim.command(p.id, 0, 0, ACT.BONK | ACT.HOLD);
  for (let i = 1; i < Math.round(sec / DT); i++) sim.command(p.id, 0, 0, ACT.HOLD);
  sim.command(p.id, 0, 0, 0);
}
/** Stand still for a while; chopping goes on. */
export const wait = (sim, p, sec) => { for (let i = 0; i < Math.round(sec / DT); i++) sim.command(p.id, 0, 0, 0); };

export function seat(sim, sp = BOAR, table = 1, opts = {}) {
  const c = sim.spawnCustomer(sp, table, opts);
  c.way = [];
  sim.arrived(c);
  return c;
}
export function inRestroom(sim, sp = BOAR, table = 0) {
  const c = sim.spawnCustomer(sp, table), at = SPECIES[sp].he ? 0 : 1, q = sim.map.restroom.spots[at];
  return Object.assign(c, q, { st: S.IN_RESTROOM, where: 'restroom', way: [], secluded: 99, at, r: Math.atan2(q.fx, q.fz) });
}
const q = (c) => ({ fx: Math.sin(c.r), fz: Math.cos(c.r) });
export function knockOut(sim, p, sp = BOAR) {
  const c = inRestroom(sim, sp);
  at(p, c.x - q(c).fx * 0.6, c.z - q(c).fz * 0.6, q(c).fx, q(c).fz); // from behind
  swing(sim, p);
  return c;
}
/** A body on the floor, out of nowhere. */
export function lay(sim, sp, x, z, more = {}) {
  const b = { id: sim.nextId++, sp, x, z, r: 0, hidden: false, by: 0, wake: Infinity, wakeMax: 0, snoozed: false, ...more };
  sim.bodies.push(b);
  return b;
}
