// The Space Police: a siren, then one officer who walks a beat and radios in whatever evidence they can see.
//   cfg.police 1 (C1)  a blow from outside their view stuns the officer for 4 s and ends the radio call, once per raid
//   cfg.police 2 (C2)  the first officer of a shift can be knocked out and cooked. Later ones wear a helmet: the knife
//                      only goes CLANG, but something tossed at them stuns them for 2 s and interrupts the radio.
import { COP, K, isEvidence } from './food.js';
import { DONUT_TIME, hazy } from './gadgets.js';
import { shoulder } from './crowd.js';
import { VISION_HALF_ANGLE, dist, lerpAngle, r2, r3 } from './util.js';
import { running } from './twists.js';

export const SIREN_TIME = 5;
export const PATROL_TIME = 18;
export const CALL_TIME = 3;
export const RADIO_BEEP = 12; // seconds to burn a dropped police radio
const STUN_KNIFE = 4;
const STUN_TOSS = 2;
export const COP_VISION = 4.2;
const SPEED = 2.6;
const [RED, GOLD, SKY, ORANGE] = ['#FF3B30', '#FFD23F', '#7AE0FF', '#FF9B3D'];

/** Ask for a raid. Only one at a time, never during a lesson. `anywhere`: also on levels without a police station nearby, see inspector.js. */
export function callPolice(sim, reason, anywhere = false) {
  if (!(sim.cfg.police || anywhere) || sim.raid || sim.lesson || sim.state !== 'active') return false;
  sim.raid = { siren: SIREN_TIME * (sim.gear.includes('scanner') ? 2 : 1), cop: null };
  sim.raids++;
  sim.sfx('siren');
  sim.popup(sim.map.entrance, 1.7, reason, RED);
  return true;
}

const evidence = (sim) => [...sim.bodies.filter((b) => !b.hidden && !b.cart && !(b.fancy > 0)), ...sim.goos, ...sim.items.filter((i) => isEvidence(i.k))];
export function copSees(sim, o, q, anywhere = false) {
  const dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz);
  if (d > COP_VISION || (!anywhere && d > 0.3 && (dx * o.fx + dz * o.fz) / d < Math.cos(VISION_HALF_ANGLE))) return false;
  return !hazy(sim, o, q) && !sim.map.wallBetween(o.x, o.z, q.x, q.z);
}
const DONUT_SMELL = 9;
/** Where an officer can stand to pick something up from the floor, or null. */
const nearby = (sim, q) => { const at = sim.map.guests.near(q); return at && dist(at, q) < 1.2 ? at : null; };
const face = (o, r) => Object.assign(o, { r, fx: Math.sin(r), fz: Math.cos(r) });
const goTo = (sim, o, q) => { o.way = sim.map.guests.path(o, q) || [{ x: q.x, z: q.z }]; };

function arrive(sim) {
  const helmet = sim.cfg.police > 1 && sim.copCooked, o = {
    id: sim.nextId++, ...sim.map.entrance, r: Math.PI, fx: 0, fz: -1, mv: false, way: [], leg: 0, wait: 0, st: 'patrol',
    left: PATROL_TIME, call: 0, stun: 0, used: false, helmet, scan: 0, sees: null, eat: 0, want: null,
  };
  sim.raid.cop = o;
  goTo(sim, o, sim.map.patrol[0]);
  sim.sfx('whistle');
  sim.popup(o, 1.9, 'POLICE CHECK!', RED);
}

export function endRaid(sim) { sim.raid = null; }

export function updatePolice(sim, dt) {
  beat(sim, dt);
  if (sim.raid?.cop?.mv) shoulder(sim, sim.raid.cop);
}
function beat(sim, dt) {
  if (sim.beeper) { // a police radio calls for help until it burns
    const was = Math.ceil(sim.beeper.left);
    sim.beeper.left -= dt;
    if (Math.ceil(sim.beeper.left) < was) sim.sfx('beep');
    if (sim.beeper.left <= 0) { sim.why = 'radio'; return sim.finish(true); }
  }
  if (sim.cfg.checkin && !sim.checked && !sim.raid && sim.time <= sim.cfg.time * sim.cfg.checkin) sim.checked = callPolice(sim, 'ROUTINE CHECK IN 5s!');
  const { raid } = sim;
  if (!raid) return;
  const o = raid.cop;
  if (!o) { if ((raid.siren -= dt) <= 0) arrive(sim); return; }

  o.mv = false;
  if (running(sim.twist) === 'disco') return; // even officers cannot help it
  if (o.stun > 0) {
    o.stun = Math.max(0, o.stun - dt);
    if (o.stun > 0) return;
    o.scan = 0; // look again at once: the call starts over if the evidence is still there
  }
  if (o.st === 'leave') {
    walk(o, dt);
    if (!o.way.length) { endRaid(sim); sim.sfx('pass'); sim.popup(sim.map.entrance, 1.7, 'ALL CLEAR!', '#5CE66E'); }
    return;
  }

  if (o.eat > 0) { // munching, eyes closed
    o.eat = Math.max(0, o.eat - dt);
    if (!o.eat) sim.popup(o, 1.9, 'BACK TO WORK!', SKY);
    return;
  }

  o.left -= dt;
  o.scan -= dt;
  if (o.scan <= 0) {
    o.scan = 0.2;
    const all = evidence(sim), still = o.sees && all.includes(o.sees) && copSees(sim, o, o.sees, true);
    if (!still) {
      const next = all.filter((q) => copSees(sim, o, q)).sort((a, b) => dist(a, o) - dist(b, o))[0] || null;
      if (o.sees && !next) { sim.popup(o, 1.9, 'HUH? NOTHING THERE.', SKY); o.call = 0; }
      if (!o.sees && next) { sim.sfx('radio'); sim.popup(o, 1.9, 'EVIDENCE! CALLING IT IN!', RED); }
      o.sees = next;
    }
  }
  if (o.sees) {
    face(o, lerpAngle(o.r, Math.atan2(o.sees.x - o.x, o.sees.z - o.z), Math.min(1, dt * 10)));
    o.call += dt;
    if (o.call >= CALL_TIME) { sim.why = 'police'; sim.finish(true); }
    return;
  }
  if (o.want && !sim.items.includes(o.want)) { o.want = null; o.way = []; } // somebody else was faster
  o.want ??= sim.items.filter((i) => i.k === K.DONUT && !i.fly && dist(i, o) < DONUT_SMELL && nearby(sim, i)).sort((a, b) => dist(a, o) - dist(b, o))[0] || null;
  if (o.want) {
    if (dist(o, o.want) < 0.75 || (!o.way.length && o.going === o.want)) {
      sim.items = sim.items.filter((i) => i !== o.want);
      Object.assign(o, { want: null, going: null, way: [], eat: DONUT_TIME });
      sim.sfx('serve');
      return sim.popup(o, 1.9, 'OOH, A DONUT!', GOLD);
    }
    if (o.going !== o.want) { o.going = o.want; goTo(sim, o, nearby(sim, o.want)); }
    return walk(o, dt);
  }
  if (o.left <= 0) { o.st = 'leave'; goTo(sim, o, sim.map.entrance); return; }
  if (o.way.length) { walk(o, dt); if (!o.way.length) o.wait = 1.5; return; }
  const post = sim.map.patrol[o.leg % sim.map.patrol.length];
  if (o.wait > 0) { // look around at each post
    o.wait -= dt;
    face(o, lerpAngle(o.r, Math.atan2(post.fx, post.fz) + Math.sin((1.5 - o.wait) * 4.2) * 0.75, Math.min(1, dt * 9)));
    return;
  }
  o.leg++;
  if (o.leg >= sim.map.patrol.length) { o.st = 'leave'; return goTo(sim, o, sim.map.entrance); }
  goTo(sim, o, sim.map.patrol[o.leg]);
}

function walk(o, dt) {
  const t = o.way[0];
  if (!t) return;
  const dx = t.x - o.x, dz = t.z - o.z, d = Math.hypot(dx, dz), go = SPEED * dt;
  o.mv = true;
  if (d > 0.01) face(o, lerpAngle(o.r, Math.atan2(dx, dz), Math.min(1, dt * 9)));
  if (d <= go) { o.x = t.x; o.z = t.z; o.way.shift(); return; }
  o.x += (dx / d) * go;
  o.z += (dz / d) * go;
}

/** The knife comes down on an officer. */
export function strikeCop(sim, p, o) {
  if (o.helmet) {
    sim.events.push({ t: 'w', id: p.id, k: 'clang' });
    sim.sfx('clang');
    sim.tally.clang++;
    return sim.popup(o, 1.9, '*CLANG!* TOSS SOMETHING!', '#FFFFFF');
  }
  if (o.stun <= 0 && copSees(sim, o, p)) { sim.sfx('sign'); return sim.popup(o, 1.9, 'THEY SEE YOU! COME FROM BEHIND!', GOLD); }
  if (sim.cfg.police > 1) {
    sim.raid = null;
    sim.copCooked = true;
    sim.floor = Math.min(60, sim.floor + 20);
    sim.addSusp(0);
    sim.popup(o, 2.2, 'OFFICER DOWN! FLOOR +20%', ORANGE);
    sim.beeper = { left: RADIO_BEEP };
    sim.knockOut({ sp: COP, x: o.x, z: o.z, id: o.id });
    return sim.popup(o, 1.5, `BURN THE RADIO! ${RADIO_BEEP}s`, RED);
  }
  if (o.used) { sim.sfx('sign'); return sim.popup(o, 1.9, 'WON\'T WORK TWICE!', GOLD); }
  Object.assign(o, { used: true, stun: STUN_KNIFE, call: 0, sees: null });
  sim.tally.dizzy++;
  sim.sfx('bonk');
  sim.sfx('stun');
  sim.events.push({ t: 'f', x: r2(o.x), z: r2(o.z) });
  sim.popup(o, 1.9, 'DIZZY! RADIO OFF!', GOLD);
  sim.witness(o);
}

/** Something flew into an officer. Only helmets care: everybody else is dealt with by hand. */
export function hitCop(sim, o) {
  if (!o.helmet || o.stun > 0) return false;
  Object.assign(o, { stun: STUN_TOSS, call: 0 });
  sim.sfx('clang');
  sim.sfx('stun');
  sim.popup(o, 1.9, 'DIZZY! CLEAN UP, QUICK!', GOLD);
  return true;
}

export const policeSnapshot = ({ raid, beeper }) => ({
  siren: raid && !raid.cop ? r2(raid.siren) : 0,
  beep: beeper ? r2(beeper.left) : 0,
  cop: raid?.cop ? (({ id, x, z, r, mv, helmet, call, stun, st, used, eat }) => ({ id, x: r3(x), z: r3(z), r: r3(r), mv, helmet, call: r2(call), stun: r2(stun), st, used, eat: r2(eat) }))(raid.cop) : null,
});
