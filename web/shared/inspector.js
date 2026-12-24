// The health inspector. A guest who sees food on the floor may make a call. Ten seconds later somebody with a clipboard
// walks through every room, the kitchen included, and writes down what lies about.
//   food on the floor    the star meter runs down for as long as they look at it: half a star for each piece within three
//                        seconds, one star for the whole visit at most. Pick it up and it stops; serving fills the meter again.
//   body, goo, a hat     they run and call the police, on every level.
// Only the star meter goes down (`fine` in the sim), never the cash that goes to the savings.
import { K, isEvidence, isGadget } from './food.js';
import { hazy } from './gadgets.js';
import { callPolice } from './police.js';
import { shoulder } from './crowd.js';
import { VISION_HALF_ANGLE, dist, lerpAngle, r2, r3 } from './util.js';
import { running } from './twists.js';

export const INSPECT_WARNING = 10;
export const INSPECT_VISION = 4.4;
export const PER_PIECE = 0.5; // stars
export const PIECE_TIME = 3; // seconds until a piece has cost that much
export const PER_VISIT = 1; // stars
const CHANCE = 0.45; // that a guest who has seen it makes the call
const NOTICE = 0.75; // seconds a guest has to look at it first
const VISITS = 2; // per shift
const PEACE = 35; // seconds after a visit in which nobody calls again
const TOO_LATE = 25; // nobody comes in the last seconds of a shift
const STAY = 2.4; // looks around this long in every room
const HORROR = 0.9; // seconds until they believe what they see
const [SPEED, RUN] = [2.2, 3.7];
const [RED, GOLD, SKY, ORANGE, GREEN] = ['#FF3B30', '#FFD23F', '#7AE0FF', '#FF9B3D', '#5CE66E'];

/** Something that belongs on a plate. On the belt it is on its way, that is fine. */
export const isFood = (k) => !isEvidence(k) && !isGadget(k) && k !== K.SODA;
export const foodOnFloor = (sim) => sim.items.filter((i) => !i.fly && isFood(i.k) && !sim.map.onBelt(i));

// ------------------------------------------------------------------ the star meter
/** Cash as stars, with everything in between: 1.5 is half way from the first star to the second. */
export function starsAt(cash, goals) {
  const i = goals.findIndex((g) => cash < g), from = i > 0 ? goals[i - 1] : 0;
  return i < 0 ? goals.length : i + Math.max(0, cash - from) / (goals[i] - from);
}
export function cashAt(stars, goals) {
  const i = Math.min(goals.length - 1, Math.max(0, Math.floor(stars))), from = i > 0 ? goals[i - 1] : 0;
  return from + (goals[i] - from) * Math.min(1, Math.max(0, stars - i));
}
function drain(sim, stars) {
  const { goals } = sim, now = Math.min(sim.score, goals[goals.length - 1]); // a full meter starts to run at once
  sim.fine = sim.cash - cashAt(Math.max(0, starsAt(now, goals) - stars), goals);
}

// ------------------------------------------------------------------ the call
/** One of the looks a guest takes around, see scanEvidence in sim.js. */
export function tattle(sim, c) {
  if (sim.level === 1 || c.fussed || sim.lesson || sim.inspect || !sim.items.length) return;
  const food = foodOnFloor(sim).find((i) => sim.canSee(c, i));
  if (!food) { c.fuss = 0; return; }
  c.fuss = (c.fuss || 0) + 0.25;
  if (c.fuss < NOTICE) return;
  c.fussed = true;
  if (sim.raid || sim.visits >= VISITS || sim.peace > 0 || sim.time < TOO_LATE || sim.rng() > CHANCE) {
    sim.sfx('huh');
    return sim.popup(c, 1.9, 'EWW! IS THAT FOOD ON THE FLOOR?', ORANGE);
  }
  callInspector(sim, c);
}
export function callInspector(sim, c = sim.map.entrance) {
  if (sim.inspect || sim.state !== 'active') return false;
  sim.inspect = { soon: INSPECT_WARNING, who: null, taken: 0 };
  sim.visits++;
  sim.sfx('phone');
  sim.popup(c, 1.9, 'EWW! I AM CALLING THE HEALTH OFFICE!', RED);
  return true;
}

// ------------------------------------------------------------------ the visit
const face = (o, r) => Object.assign(o, { r, fx: Math.sin(r), fz: Math.cos(r) });
const goTo = (sim, o, q) => { o.way = sim.map.roam.path(o, q) || [{ x: q.x, z: q.z }]; };
export function inspectorSees(sim, o, q) {
  const dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz);
  if (d > INSPECT_VISION || (d > 0.35 && (dx * o.fx + dz * o.fz) / d < Math.cos(VISION_HALF_ANGLE))) return false;
  return !hazy(sim, o, q) && !sim.map.wallBetween(o.x, o.z, q.x, q.z);
}
/** Things an inspector should never find. */
const horrors = (sim) => [...sim.bodies.filter((b) => (b.hung || !b.hidden) && !b.cart && !(b.fancy > 0)), ...sim.goos, ...sim.items.filter((i) => isEvidence(i.k))];

function arrive(sim) {
  const o = sim.inspect.who = { id: sim.nextId++, ...sim.map.entrance, r: Math.PI, fx: 0, fz: -1, mv: false, way: [], leg: 0, wait: 0, st: 'walk', horror: 0, sees: null };
  goTo(sim, o, sim.map.inspect[0]);
  sim.sfx('bell');
  sim.popup(o, 1.95, 'HEALTH INSPECTION!', GOLD);
}
function leave(sim, o, how = 'leave') {
  Object.assign(o, { st: how, sees: null, wait: 0 });
  goTo(sim, o, sim.map.entrance);
}

export function updateInspector(sim, dt) {
  sim.peace = Math.max(0, sim.peace - dt);
  const { inspect } = sim;
  if (!inspect) return;
  const o = inspect.who;
  if (!o) { if ((inspect.soon -= dt) <= 0) { inspect.soon = 0; arrive(sim); } return; }
  o.mv = false;
  if (running(sim.twist) === 'disco') return; // the clipboard dances, too
  if (o.st === 'leave' || o.st === 'run') {
    walk(o, dt, o.st === 'run' ? RUN : SPEED);
    if (o.mv) shoulder(sim, o);
    if (o.way.length) return;
    sim.inspect = null;
    sim.peace = PEACE;
    return;
  }

  // Something far worse than a tomato on the floor?
  if (horrors(sim).some((q) => inspectorSees(sim, o, q))) {
    if (!o.horror) { sim.sfx('huh'); sim.popup(o, 1.95, 'WHAT IS THAT?!', ORANGE); }
    if ((o.horror += dt) < HORROR) return;
    const called = callPolice(sim, 'THE INSPECTOR CALLED THE POLICE!', true);
    sim.tally.horror++;
    sim.sfx('alert');
    sim.popup(o, 1.95, called ? 'POLICE! COME QUICKLY!' : 'OFFICER! OVER HERE!', RED);
    return leave(sim, o, 'run');
  }
  o.horror = Math.max(0, o.horror - dt);

  // Food: they stop, stare and write for as long as it is in sight and has not cost all it can.
  const open = foodOnFloor(sim).filter((i) => (i.fined || 0) < PER_PIECE - 1e-6), seen = open.filter((i) => i === o.sees ? dist(i, o) < INSPECT_VISION && !sim.map.wallBetween(o.x, o.z, i.x, i.z) : inspectorSees(sim, o, i));
  if (seen.length) {
    if (!seen.includes(o.sees)) {
      o.sees = seen.sort((a, b) => dist(a, o) - dist(b, o))[0];
      if (!o.sees.fined) { sim.sfx('tut'); sim.popup(o, 1.95, 'TUT TUT! FOOD ON THE FLOOR!', ORANGE); }
    }
    face(o, lerpAngle(o.r, Math.atan2(o.sees.x - o.x, o.sees.z - o.z), Math.min(1, dt * 9)));
    for (const i of seen) {
      const cost = Math.min((PER_PIECE / PIECE_TIME) * dt, PER_PIECE - (i.fined || 0), PER_VISIT - inspect.taken);
      i.fined = (i.fined || 0) + cost;
      inspect.taken += cost;
      drain(sim, cost);
    }
    sim.tally.fined = r2(sim.tally.fined + seen.length * dt);
    if (inspect.taken >= PER_VISIT - 1e-6) { sim.sfx('nope'); sim.popup(o, 1.95, 'ONE STAR LESS! GOOD DAY!', RED); return leave(sim, o); }
    return;
  }
  if (o.sees) {
    const still = sim.items.includes(o.sees);
    if (!still) { sim.sfx('sign'); sim.popup(o, 1.95, 'HM? WHERE DID IT GO?', SKY); }
    o.sees = null;
  }

  const posts = sim.map.inspect;
  if (o.way.length) { walk(o, dt, SPEED); if (!o.way.length) o.wait = STAY; if (o.mv) shoulder(sim, o); return; }
  const post = posts[o.leg];
  if (o.wait > 0) { // looks into every corner
    o.wait -= dt;
    return face(o, lerpAngle(o.r, Math.atan2(post.fx, post.fz) + Math.sin(((STAY - o.wait) / STAY) * Math.PI * 2) * 1.25, Math.min(1, dt * 8)));
  }
  if (++o.leg < posts.length) return goTo(sim, o, posts[o.leg]);
  const clean = inspect.taken < 0.01;
  if (clean) sim.tally.spotless++;
  sim.sfx(clean ? 'pass' : 'sign');
  sim.popup(o, 1.95, clean ? 'SPOTLESS! TOP MARKS!' : 'DO BETTER NEXT TIME!', clean ? GREEN : ORANGE);
  leave(sim, o);
}

function walk(o, dt, speed) {
  const t = o.way[0];
  if (!t) return;
  const dx = t.x - o.x, dz = t.z - o.z, d = Math.hypot(dx, dz), go = speed * dt;
  o.mv = true;
  if (d > 0.01) face(o, lerpAngle(o.r, Math.atan2(dx, dz), Math.min(1, dt * 9)));
  if (d <= go) { o.x = t.x; o.z = t.z; o.way.shift(); return; }
  o.x += (dx / d) * go;
  o.z += (dz / d) * go;
}

export const inspectorSnapshot = ({ inspect }) => inspect && {
  soon: r2(inspect.soon), taken: r2(inspect.taken),
  who: inspect.who && (({ id, x, z, r, mv, st, sees, horror }) => ({ id, x: r3(x), z: r3(z), r: r3(r), mv, st, sees: !!sees, horror: r2(horror) }))(inspect.who),
};
