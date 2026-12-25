// What guests make of what they see. `brains` in levels.js says how much of it they can do:
//   1  they look at the spot where something was, and at the chef when they get hungry
//   2  they get up to check what they saw, shy away from a raised knife and wonder where a neighbour went
//   3  they go and look for that neighbour, and a witness tells the others where to look
// Everything a guest does here is announced (a question mark, a label, a turned head), so the chef can still react.
// Those who have left their brain at the mind reader (`blank`, see rides.js) do nothing of all this, and nobody misses them.
import { S, dist } from './util.js';
import { inside } from './world.js';

const [GOLD, ORANGE, SKY, GREY] = ['#FFD23F', '#FF9B3D', '#7AE0FF', '#E8E0F0'];
const GAZE = 2.2; // seconds a guest keeps looking where something was
const DOUBT = 0.5; // that long in view, and it is worth a second look
const CHECK_TIME = 2.2; // looking around at the spot
const CHECK_AGAIN = 25;
const BLADE_TIME = 0.75; // a raised knife in view for that long
const BLADE_AGAIN = 6;
export const MISS_TIME = 22; // seconds until a neighbour is missed
const SCARED_TIME = 15; // no break for that long after seeing a knife
const HUNGRY = 0.3; // share of the patience that is left
const CALL_EVERY = 9;
const SHOUT_R = 3.6;
export const TOY_R = 6.5;
const CALLS = ['HELLO? CHEF?', 'MY STOMACH IS TALKING!', 'IS ANYBODY COOKING?'];

export const newMind = () => ({ look: null, left: 0, had: 0, calm: 0, blade: 0, scared: 0, miss: 0, place: '', call: 0, told: false });
const glance = (m, q, sec) => { m.look = { x: q.x, z: q.z }; m.left = Math.max(m.left, sec); };

/** Something odd is in view of `c`, four times a second. */
export function glimpse(sim, c, q) {
  const m = c.mind;
  m.had = Math.max(m.had, c.notice);
  if (sim.cfg.brains) glance(m, q, GAZE);
}
/** It is out of sight again, and the guest has calmed down: was it worth getting up for? */
export function wonder(sim, c) {
  const m = c.mind, had = m.had;
  m.had = 0;
  if (had >= DOUBT && sim.cfg.brains >= 2 && m.look && m.calm <= 0) check(sim, c, m.look, 'What was that?');
}

/** Get up and look at a place. Only one guest at a time does that, and only where guests can walk. */
function check(sim, c, q, text, where = '') {
  const { guests } = sim.map, to = { x: q.x, z: q.z };
  if (sim.lesson || c.st !== S.SEATED || c.wolf || c.love > 0 || c.chat > 0 || c.eat > 0 || sim.customers.some((o) => o.st === S.CHECKING)) return false;
  const restroom = where === 'restroom' || inside(sim.map.rooms.restroom, to);
  if (restroom && sim.taken(c)) return false; // one at a time in there
  const cell = guests.near(to);
  if (!cell || dist(cell, to) > 1.3 || !guests.path(c, cell)) return false;
  c.mind.calm = CHECK_AGAIN;
  sim.standUp(c);
  c.st = S.CHECKING;
  c.where = where || (restroom ? 'restroom' : '');
  c.look = CHECK_TIME;
  c.mind.look = to;
  sim.walk(c, cell);
  sim.say(c, text, GOLD);
  sim.sfx('huh');
  return true;
}

/** Every tick, for everybody who is not on the run. */
export function mindful(sim, c, dt) {
  if (c.blank) return;
  const m = c.mind, { brains } = sim.cfg;
  for (const k of ['left', 'calm', 'scared']) m[k] = Math.max(0, m[k] - dt);
  if (c.st === S.CHECKING && !c.way.length) { // at the spot: look around, then go back
    const home = Math.atan2(m.look.x - c.x, m.look.z - c.z);
    c.look -= dt;
    c.r = home + Math.sin(c.look * 2.8) * 0.9;
    c.fx = Math.sin(c.r);
    c.fz = Math.cos(c.r);
    if (c.look > 0) return;
    sim.popup(c, 1.7, 'JUST THE WIND...', GREY);
    m.had = 0;
    return sim.returnToSeat(c);
  }
  if (c.st !== S.SEATED || sim.lesson || c.wolf) return;
  if (m.miss > 0 && (m.miss -= dt) <= 0) {
    const place = sim.map[m.place];
    if (!place) return;
    if (brains >= 3 && m.place === 'restroom' && sim.taken(c)) { m.miss = 1; return; } // waits until the door is free
    if (brains >= 3 && check(sim, c, place.mid, 'Where are they?', m.place)) return;
    glance(m, place.door, 4);
    sim.addSusp(3);
    sim.sfx('huh');
    sim.popup(c, 1.8, 'THEY SHOULD BE BACK BY NOW... +3%', ORANGE);
  }
  if (brains && !c.served && c.left / c.max < HUNGRY && (m.call -= dt) <= 0) {
    m.call = CALL_EVERY;
    const chef = [...sim.players.values()].sort((a, b) => dist(a, c) - dist(b, c))[0];
    if (!chef) return;
    glance(m, chef, 2.5);
    sim.popup(c, 1.9, CALLS[c.id % CALLS.length], GOLD);
  }
}

/** A raised knife in plain view makes guests uneasy: whoever is up and about goes back to the table. */
export function seesKnife(sim, c) {
  const m = c.mind;
  if (sim.cfg.brains < 2 || sim.lesson || sim.holds(c) || c.wolf) return;
  if (m.blade < 0 || ![...sim.players.values()].some((p) => p.charge >= 1 && dist(p, c) < 3.4 && sim.canSee(c, p))) { m.blade = m.blade < 0 ? Math.min(0, m.blade + 0.25) : Math.max(0, m.blade - 0.25); return; }
  m.blade += 0.25;
  if (m.blade < BLADE_TIME) return;
  m.blade = -BLADE_AGAIN;
  m.scared = SCARED_TIME;
  sim.addSusp(4);
  sim.sfx('huh');
  sim.popup(c, 1.9, 'WHY THE KNIFE?! +4%', ORANGE);
  if (c.st !== S.SEATED && c.st !== S.ENTERING) sim.returnToSeat(c);
}

/** `gone` was knocked out. Somebody at the next chair or table will wonder where they are. */
export function leaveGap(sim, gone, from) {
  if (sim.cfg.brains < 2 || from < 0 || gone.pair || gone.blank) return; // a date looks for them anyway
  const t = sim.map.tables[from], near = sim.customers.filter((c) => c !== gone && c.st === S.SEATED && !c.wolf && !c.blank && dist(c, t) < 3.6).sort((a, b) => dist(a, t) - dist(b, t))[0];
  if (near) Object.assign(near.mind, { miss: MISS_TIME, place: gone.where || 'restroom' });
}

/** A witness gets going and tells everybody around where to look. */
export function shout(sim, c) {
  const m = c.mind;
  if (m.told || sim.cfg.brains < 3 || !m.look) return;
  m.told = true;
  const all = sim.customers.filter((o) => o !== c && o.st === S.SEATED && !o.wolf && !o.blank && dist(o, c) < SHOUT_R && !sim.map.wallBetween(o.x, o.z, c.x, c.z));
  if (!all.length) return;
  for (const o of all) glance(o.mind, m.look, 3);
  sim.popup(c, 2.1, 'OVER THERE! LOOK!', ORANGE);
}

/** Cake, or a good excuse: everything is forgotten. */
export function soothe(sim, c) {
  c.notice = 0;
  Object.assign(c.mind, newMind(), { calm: CHECK_AGAIN });
  sim.popup(c, 2.2, 'WHAT WAS I THINKING ABOUT?', SKY);
}

/** What draws the eyes of a guest who sits or stands still: a squeaking toy first, then their own thoughts. */
export const curious = (sim, c) => {
  if (c.blank) return null;
  const toy = sim.toys.filter((t) => dist(t, c) < TOY_R).sort((a, b) => dist(a, c) - dist(b, c))[0];
  return toy || (c.mind.left > 0 && c.mind.look) || null;
};

/** The nicest free table: not beside a rude guest, and not where somebody spat. */
export function comfort(sim, i) {
  const t = sim.map.tables[i];
  return sim.rng() - 3 * sim.splats.filter((s) => dist(s, t) < 1.7).length - 2 * sim.customers.filter((c) => (c.rude || c.wolf) && c.st === S.SEATED && dist(c, t) < 3.4).length;
}
