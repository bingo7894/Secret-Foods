// Throwing. A tap throws a thing close by; the longer the key is held, the further it goes, up to full reach after a second.
// The ring on the floor and the throw itself use the same rule (tossSpot), so things come down where the ring was: it is
// drawn a little towards another chef, a fleeing witness, a helmet, and any board, grill or counter that has a use for the thing.
// Everything here works on a Sim and on a snapshot.
import { PLATE, fits, isChoppable, isCutMeat, isPlate, partOf } from './food.js';
import { CHEF_R } from './crowd.js';
import { dist } from './util.js';

export const AIM_TIME = 1; // seconds to full reach
export const AIM_PACE = 0.6; // walking while aiming
export const DAZE_TIME = 1; // a chef who gets hit by something they cannot catch
export const SAFE_TIME = 2; // and then nothing can hit them for this long
export const CATCH_R = 0.66;
export const HEAD = 1.5; // things above this fly over a chef
const TAP = 0.12; // share of AIM_TIME that still counts as a tap
const NEAR = 0.45, FAR = 2.4; // reach as a share of map.toss
const FLOAT = 1.5; // the same without gravity
const PULL = 1.05; // the ring feels things this close to it
const FIRM = 0.55; // and sits right on them from here on

const kindOf = (i) => (i ? i.k ?? i[1] : -1); // an item in the sim, or [id, kind] in a snapshot

/**
 * The toss key during one tick. `able`: there is something to throw. Returns how far it goes, 0 to 1, in the tick the key is let
 * go, otherwise -1. Also runs in the online client for its own chef.
 */
export function aimStep(p, pressed, holding, able, dt) {
  if (!able) { p.aim = 0; return -1; }
  if (pressed && !p.aim) p.aim = 1e-3;
  if (!p.aim) return -1;
  if (holding) { p.aim = Math.min(1, p.aim + dt / AIM_TIME); return -1; }
  const power = p.aim;
  p.aim = 0;
  return power;
}

/** Does something of kind `k` that comes down on this station stay there? `has`: what lies there, or -1. */
export function takes(kind, has, k, menu) {
  if (kind === 'chop') return has < 0 && isChoppable(k);
  if (kind === 'grill') return has < 0 && isCutMeat(k);
  if (kind !== 'plate') return false;
  if (has < 0) return isPlate(k) || (partOf(k) > 0 && fits(0, partOf(k), menu));
  return isPlate(has) && partOf(k) > 0 && fits(has - PLATE, partOf(k), menu);
}

/** How a chef takes what flies at them: 'hand', 'plate' (it lands on the one they carry) or '' for ouch. */
export function catches(q, k, menu) {
  if (q.drag || q.lift) return '';
  const held = kindOf(q.held);
  if (held < 0) return 'hand';
  return isPlate(held) && partOf(k) > 0 && fits(held - PLATE, partOf(k), menu) ? 'plate' : '';
}

/** Could a chef stand here? */
const roomy = (map, q) => map.solid.every((b) => Math.hypot(q.x - Math.min(Math.max(q.x, b.x0), b.x1), q.z - Math.min(Math.max(q.z, b.z0), b.z1)) > CHEF_R - 0.02);
/** A place on the floor for something that should come down at `to`: back along the throw until a chef could stand there. */
export function restSpot(map, from, to) {
  for (let k = 1; k > 0; k -= 0.05) {
    const q = { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k }, at = { ...q };
    map.collide(at, CHEF_R);
    if (dist(at, q) < 0.2 && roomy(map, at)) return at;
  }
  return { x: from.x, z: from.z };
}

/** The point `d` metres in front of `p`, or as far as the walls allow. */
export function ahead(map, p, d) {
  const [x0, x1, z0, z1] = map.bounds, room = (v, dir, lo, hi) => (dir > 1e-6 ? (hi - v) / dir : dir < -1e-6 ? (lo - v) / dir : Infinity);
  const k = Math.max(0, Math.min(d, room(p.x, p.fx, x0, x1), room(p.z, p.fz, z0, z1)));
  return { x: p.x + p.fx * k, z: p.z + p.fz * k };
}

/**
 * Where a thing of kind `k` comes down when `p` lets go at `aim`. `world`: { map, chefs, foes, stations, menu, light }.
 * Returns { x, y, z, d, chef, foe, station }: `chef` and `foe` are who it goes to, `station` an index or -1, `d` how far it flies.
 */
export function tossSpot(p, k, aim, { map, chefs, foes = [], stations, menu, light = false }) {
  const power = Math.max(0, (aim - TAP) / (1 - TAP)), to = ahead(map, p, map.toss * (NEAR + (FAR - NEAR) * power) * (light ? FLOAT : 1));
  let hit = null, gap = PULL;
  const feel = (o, what, more = 0) => {
    const d = dist(o, to) - more;
    if (d < gap && (o.x - p.x) * p.fx + (o.z - p.z) * p.fz > 0.2) { gap = d; hit = { o, ...what }; }
  };
  for (const q of chefs) if (q.id !== p.id && !(q.down > 0)) feel(q, { chef: q });
  for (const c of foes) feel(c, { foe: c }, 0.4); // they run, so the ring is more generous
  map.stations.forEach((s, i) => { if (takes(s.kind, kindOf(stations[i].item), k, menu)) feel(s, { station: i }); });
  const end = { chef: null, foe: null, station: -1, y: 0.06, ...hit };
  delete end.o;
  if (end.station >= 0) Object.assign(end, { x: hit.o.x, z: hit.o.z, y: map.stations[end.station].itemY });
  else if (hit) {
    const d = dist(hit.o, to), keep = d <= FIRM ? 0 : (d - FIRM) / Math.max(PULL - FIRM, d - FIRM + 1e-6);
    Object.assign(end, { x: hit.o.x + (to.x - hit.o.x) * keep, z: hit.o.z + (to.z - hit.o.z) * keep });
  } else Object.assign(end, restSpot(map, p, to));
  end.d = dist(p, end);
  return end;
}

/** The arc of a throw over `d` metres: how long it takes, and how high it goes above the straight line. */
export const flight = (d) => ({ T: 0.32 + 0.062 * d, h: 0.5 + 0.13 * d });
/** Height at `t`, 0 to 1, on the way from `y0` to `y1`. */
export const arcY = (y0, y1, h, t) => y0 + (y1 - y0) * t + 4 * h * t * (1 - t);
