// Characters are solid. Chefs push each other around, guests on their feet give way a little and an officer never does.
// Nobody can be held for good: whoever does not get anywhere squeezes past, a chef after half a second, a guest after one.
// The online client runs the same push for its own chef (see game.js), with everybody else where the last news saw them.
import { S, dist } from './util.js';

export const CHEF_R = 0.3;
const GAP_CHEF = 0.56; // closest two chefs, or a chef and an officer, can get
const GAP_GUEST = 0.54;
const CHEF_GIVES = 0.5; // share of an overlap that the pushed one takes, the other one is held back by the rest
const GUEST_GIVES = 0.25;
const PASS_SIDE = 0.35; // chefs who run into each other head-on both step a little to the right
const DEEP = 0.1; // at most this far apart in one tick, so nobody jumps when a squeeze ends
const HELD_TIME = 1;
const SLIP_TIME = 1.2;
const PRESS_TIME = 0.45; // the same for chefs
const SQUEEZE_TIME = 0.7;
const STUCK_PACE = 1.5; // m/s, slower than this counts as not getting anywhere
const BUMP_AGAIN = 0.6;
const HEY_AGAIN = 5;
const HEY = ['HEY!', 'WATCH IT!', 'EXCUSE YOU!', 'MY FOOT!'];
const [WHITE, ORANGE] = ['#FFFFFF', '#FF9B3D'];

/** Is this guest somebody to bump into? Not at a table, and not while they squeeze past. */
const standing = (c) => c.st !== S.SEATED && !(c.slip > 0);

/** Push `p` and `o` apart: `o` takes `give` of it as far as there is room, `p` the rest. Returns how deep they were in each other. */
function part(map, p, o, gap, give, free) {
  let dx = o.x - p.x, dz = o.z - p.z;
  const d = Math.hypot(dx, dz), over = Math.min(gap - d, DEEP);
  if (over <= 0) return 0;
  if (d < 1e-3) { dx = p.id < o.id ? 1 : -1; dz = 0; } else { dx /= d; dz /= d; }
  if (give) {
    const { x, z } = o;
    o.x += dx * over * give;
    o.z += dz * over * give;
    map.collide(o, CHEF_R);
    if (free && !free(o.x, o.z)) { o.x = x; o.z = z; }
  }
  const rest = Math.min(DEEP, gap - ((o.x - p.x) * dx + (o.z - p.z) * dz));
  if (rest > 0) {
    p.x -= dx * rest;
    p.z -= dz * rest;
    if (p.mv && o.mv && o.fx !== undefined && p.fx * o.fx + p.fz * o.fz < -0.5) { p.x -= p.fz * rest * PASS_SIDE; p.z += p.fx * rest * PASS_SIDE; }
    map.collide(p, CHEF_R);
  }
  return over;
}

/**
 * After chef `p` took a step away from `from`: nobody stands inside anybody else. Works on a Sim and on (copies out of) a snapshot.
 * `met(o, isChef)` hears of everybody they touched.
 */
export function jostle(map, p, from, { players, customers, cop, clerk }, dt, met = null) {
  if (p.slip > 0) p.slip = Math.max(0, p.slip - dt);
  if (p.down > 0 || p.slip > 0) return; // lying on the floor: everybody steps over them
  let touched = false, soon = 1;
  const hit = (o, chef) => { touched = true; if (o.bot || (chef && p.bot)) soon = 3; met?.(o, chef); };
  // The robot makes way for people and never pushes them.
  for (const o of players) if (o.id !== p.id && !(o.down > 0) && !(o.slip > 0) && part(map, p, o, GAP_CHEF, p.bot || o.work >= 0 ? 0 : o.bot ? 1 : CHEF_GIVES)) hit(o, true);
  for (const c of customers) if (standing(c) && part(map, p, c, GAP_GUEST, c.mv ? GUEST_GIVES : 0, (x, z) => map.guests.free(x, z))) hit(c, false);
  for (const o of [cop, clerk]) if (o && part(map, p, o, GAP_CHEF, 0)) touched = true;
  p.press = touched && p.mv && dist(p, from) < STUCK_PACE * dt ? p.press + dt * soon : Math.max(0, p.press - dt);
  if (p.press > PRESS_TIME) Object.assign(p, { press: 0, slip: SQUEEZE_TIME });
}

/** The sim's side of it: a thud between chefs, and guests who mind being run into. */
export function bump(sim, p, from, dt) {
  p.bump = Math.max(0, p.bump - dt);
  jostle(sim.map, p, from, { players: sim.players.values(), customers: sim.customers, cop: sim.raid?.cop, clerk: sim.inspect?.who }, dt, (o, chef) => {
    const toward = p.mv ? (p.fx * (o.x - p.x) + p.fz * (o.z - p.z)) / (dist(o, p) || 1) : 0;
    if (chef) {
      if (p.bot || o.bot) return;
      if (toward > 0.6 && p.bump <= 0 && o.bump <= 0) {
        sim.tally.bumps++;
        sim.events.push({ t: 'k', a: p.id, b: o.id });
        sim.sfx('bump');
      }
      if (toward > 0) p.bump = o.bump = BUMP_AGAIN; // leaning on each other is one bump
    } else if (toward > 0.6 && o.st !== S.PANIC && !(o.hey > 0)) {
      o.hey = HEY_AGAIN;
      Object.assign(o.mind, { look: { x: p.x, z: p.z }, left: Math.max(o.mind.left, 1.5) });
      sim.sfx('huh');
      sim.popup(o, 1.8, o.blank ? 'HEHEHE...' : HEY[o.id % HEY.length], WHITE);
    }
  });
}

/** After guest `c` took a step: chefs in the way are pushed aside, and so is `c`. Blocked for too long, they squeeze through. */
export function press(sim, c, dt) {
  c.hey = Math.max(0, (c.hey || 0) - dt);
  if (c.slip > 0) { c.slip = Math.max(0, c.slip - dt); return; }
  let held = false;
  for (const p of sim.players.values()) if (!(p.down > 0) && !(p.slip > 0) && part(sim.map, c, p, GAP_GUEST, p.work >= 0 ? 0 : CHEF_GIVES)) held = true;
  c.held = Math.max(0, (c.held || 0) + (held ? dt : -dt));
  if (c.held < HELD_TIME) return;
  Object.assign(c, { held: 0, slip: SLIP_TIME });
  sim.popup(c, 1.8, c.st === S.PANIC ? 'LET ME THROUGH!' : 'EXCUSE ME!', c.st === S.PANIC ? ORANGE : WHITE);
}

/** An officer on the beat, or an inspector, walks straight on: whoever is in the way steps aside. */
export function shoulder(sim, o) {
  for (const p of sim.players.values()) if (!(p.down > 0) && !(p.slip > 0)) part(sim.map, o, p, GAP_CHEF, 1);
}
