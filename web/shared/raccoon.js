// The trash raccoon: comes through its hole in the alley and carries off one loose thing from the floor. Good when that is
// evidence, bad when it is dinner. It always takes the closest thing, so a tossed tomato leads it away. When the floor is
// clean it begs in the dining room instead, and every guest at a table looks at it.
import { isEvidence, K } from './food.js';
import { Nav, inside } from './world.js';
import { dist, lerpAngle, r2, r3 } from './util.js';

const FIRST = 14; // seconds after the doors open
const [REST_MIN, REST_MAX] = [16, 24];
const BEG_TIME = 5;
const SNEAK = 2.3;
const DASH = 3.8;
const [GREEN, GOLD, ORANGE] = ['#5CE66E', '#FFD23F', '#FF9B3D'];

const navs = new WeakMap();
const navOf = (map) => navs.get(map) || navs.set(map, new Nav(map.solid, 0.2)).get(map);
const go = (sim, o, to) => { o.way = navOf(sim.map).path(o, to) || []; };

export const newRaccoon = () => ({ o: null, wait: FIRST });

export function updateRaccoon(sim, dt) {
  const R = sim.raccoon, { map } = sim;
  if (!R.o) {
    if ((R.wait -= dt) > 0) return;
    const [x, z] = map.den;
    R.o = { id: sim.nextId++, x, z, r: Math.PI, mv: false, way: [], st: 'seek', held: null, think: 0, left: 0, seen: false };
    sim.sfx('chitter');
    return sim.popup(R.o, 1.1, 'A RACCOON!', GOLD);
  }
  const o = R.o;
  if (o.st !== 'run' && (o.think -= dt) <= 0) {
    o.think = 0.4;
    const nav = navOf(map), loose = sim.items.filter((i) => !i.fly).map((i) => [nav.length(o, i), i]).filter(([d]) => d < 40).sort((a, b) => a[0] - b[0])[0]?.[1];
    if (loose) { o.st = 'seek'; o.want = loose; go(sim, o, loose); } else if (o.st !== 'beg') {
      o.st = 'beg';
      o.want = null;
      o.left = BEG_TIME;
      go(sim, o, { x: map.rooms.dining.at[0], z: map.rooms.dining.at[1] });
    }
  }
  walk(o, o.st === 'run' ? DASH : SNEAK, dt);
  if (o.st === 'seek' && o.want && dist(o, o.want) < 0.45 && sim.items.includes(o.want)) {
    sim.items = sim.items.filter((i) => i !== o.want);
    o.held = o.want;
    o.st = 'run';
    sim.sfx('pick');
    sim.popup(o, 1.1, isEvidence(o.held.k) ? 'MINE NOW!' : 'YOINK!', GOLD);
    go(sim, o, { x: map.den[0], z: map.den[1] });
  } else if (o.st === 'beg' && !o.way.length) {
    if (!o.seen) { o.seen = true; sim.sfx('chitter'); sim.popup(o, 1.2, 'AWWW!', '#FF74B8'); }
    if ((o.left -= dt) <= 0) { o.st = 'run'; go(sim, o, { x: map.den[0], z: map.den[1] }); }
  } else if (o.st === 'run' && !o.way.length) leave(sim, R);
}

function leave(sim, R) {
  const it = R.o.held;
  if (it) {
    const good = isEvidence(it.k);
    sim.popup(R.o, 1.3, good ? 'EVIDENCE GONE! GOOD RACCOON!' : 'THERE GOES DINNER!', good ? GREEN : ORANGE);
    if (good) { sim.tally.loot++; sim.burned++; }
    if (it.k === K.RADIO) sim.beeper = null;
  }
  R.o = null;
  R.wait = sim.rand(REST_MIN, REST_MAX);
}

function walk(o, speed, dt) {
  const t = o.way[0];
  o.mv = !!t;
  if (!t) return;
  const dx = t.x - o.x, dz = t.z - o.z, d = Math.hypot(dx, dz), step = speed * dt;
  if (d > 0.01) o.r = lerpAngle(o.r, Math.atan2(dx, dz), Math.min(1, dt * 10));
  if (d <= step) { o.x = t.x; o.z = t.z; o.way.shift(); return; }
  o.x += (dx / d) * step;
  o.z += (dz / d) * step;
}

/** The knife key beside it: it drops what it carries and runs. Nobody hurts the raccoon. */
export function shoo(sim, p) {
  const { o } = sim.raccoon;
  if (!o || dist(o, p) > 1.5 || sim.map.wallBetween(o.x, o.z, p.x, p.z)) return false;
  if (o.held) {
    sim.items.push(Object.assign(o.held, { x: o.x, y: 0.05, z: o.z, fly: null }));
    o.held = null;
  } else if (o.st === 'run') return false;
  o.st = 'run';
  go(sim, o, { x: sim.map.den[0], z: sim.map.den[1] });
  sim.sfx('chitter');
  sim.popup(o, 1.2, 'SHOO!', GOLD);
  return true;
}

/** Guests at the tables look at it while it is in the dining room. */
export function raccoonDraws(sim, c) {
  const { o } = sim.raccoon;
  return o && inside(sim.map.rooms.dining, o) && dist(o, c) < 6 ? o : null;
}
export const raccoonSnapshot = ({ raccoon: { o } }) => (o ? { id: o.id, x: r3(o.x), z: r3(o.z), r: r3(o.r), mv: o.mv, st: o.st === 'beg' && !o.mv ? 'beg' : o.st, held: o.held ? [o.held.id, o.held.k] : null, left: r2(o.left) } : null);
