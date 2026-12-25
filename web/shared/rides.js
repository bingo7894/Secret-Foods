// The rides of the night fair, from level 14 on. A guest on a break tries one of them, and each is a way to turn somebody into
// food that nothing else in the diner makes. A ride is a station and a place for a break at the same time (see world.js).
// Whoever sits on it has `on` set to its kind, keeps their eyes shut and enjoys themselves.
//
//   chair   a massage chair with far too much current. The lever sends it through whoever sits there, or through a body that
//           was dragged there. Then two crispy thighs can be taken off. What is left falls to ash and has to be mopped up.
//   facial  a beauty booth. The mask with the sweet smile comes down, holds on, and takes the whole face along when it goes. The
//           face goes on the grill. The rest of them slides off, never wakes up and has to be hidden like any other body.
//   mind    the throne of a mind reader. The lever sends a small saw once around their head, and the brain can be taken out.
//           Whoever walked in on their own two feet gets the lid back on and goes back to the table: `blank` from now on. They
//           see nothing, miss nobody, are missed by nobody, and eat and pay for whatever is put in front of them.
//
// Rules only: what a ride looks like, and what it does to people, is in public/rides.js and in one file for each of them.
import { K, RECIPES } from './food.js';
import { S } from './util.js';
import { leaveGap, newMind } from './minds.js';

const [GOLD, RED, SKY, ORANGE, PINK] = ['#FFD23F', '#FF5A4E', '#7AE0FF', '#FF9B3D', '#FF74B8'];

/**
 * `time`: seconds from the lever until it is done, `beat`: between two of its noises. `item`: what can be taken off then, and how
 * many `pieces` of it. `stay`: how long a guest sits there, `soon`: the same while somebody is waiting for their order.
 * `calm`: seconds of patience that a ride gives back. `call`: what a guest thinks on the way there. `end`: what becomes of them
 * once everything was taken off, see END. `words`: when it starts, when it is done, and at the end. `sounds`: the beat, and when
 * it is done; a third one takes over from the beat number `late`. `cues`: noises at a certain second instead of a beat.
 * `tally`: what counts for the dares, `tried`: the lessons that are learned by pulling the lever and by emptying it.
 */
export const RIDES = {
  chair: {
    time: 3.4, beat: 0.55, item: K.THIGH, pieces: 2, stay: [8, 11], soon: [13, 17], calm: 10, call: 'Free massage!', end: 'ash',
    words: ['BZZZZZT!', 'DING! EXTRA CRISPY!', 'DUST TO DUST! SWEEP UP'], sounds: ['zap', 'ding'], tally: 'fried', tried: ['zap', 'legs'],
  },
  facial: {
    time: 3.6, beat: 0.6, item: K.FACE, pieces: 1, stay: [8, 11], soon: [13, 17], calm: 10, call: 'Free facial!', end: 'body',
    words: ['HOLD STILL!', 'WHAT A FRESH FACE!', 'NOW HIDE THE REST'], sounds: ['suck', 'peel', 'stretch'], late: 3, tally: 'peeled', tried: ['peel', 'skin'],
  },
  mind: {
    time: 3.7, cues: [[0.02, 'clamp'], [0.5, 'saw'], [1.95, 'pop'], [2.45, 'scoop'], [3.35, 'snap']], item: K.BRAIN, pieces: 1, stay: [8, 11], soon: [13, 17], calm: 10, call: 'Mind reading!', end: 'mindless',
    words: ['OPEN YOUR MIND!', 'PLOP! FRESH BRAIN!', 'PUT A LID ON IT!'], sounds: ['clamp', 'plop'], tally: 'scooped', tried: ['saw', 'scoop'],
  },
};
export const ASH = 9; // a puddle of its own, where others have a species
const LID_TIME = 1.6; // seconds until somebody without a brain gets up again
const SHUFFLE = 0.62; // and how fast they walk

const stationOf = (sim, kind) => sim.stations.find((s) => s.kind === kind);
/** The guest who sits on this ride, or null. */
export const riderOf = (sim, st) => sim.customers.find((c) => c.on === st.kind) || null;
/** Nobody on it, nobody on the way there, and nothing left to take off. `c` does not count. */
export function rideFree(sim, kind, c = null) {
  const st = stationOf(sim, kind);
  return !!st && !st.body && !st.item && !sim.customers.some((o) => o !== c && (o.on === kind || (o.where === kind && o.st === S.GOING_SMOKING)));
}

/** A guest gets to the ride. Returns false when it is not free any more. */
export function sitDown(sim, c) {
  if (!rideFree(sim, c.where, c)) return false;
  const { seat } = sim.map[c.where], [a, b] = RIDES[c.where][sim.lacking().length ? 'soon' : 'stay'];
  Object.assign(c, { st: S.IN_SMOKING, on: c.where, x: seat.x, y: seat.y, z: seat.z, r: 0, fx: 0, fz: 1, v: 0, hurry: false, secluded: sim.rand(a, b) });
  sim.sfx('hum');
  return true;
}
/** Back on their feet, in front of the ride. */
export function getOff(sim, c) {
  if (!c.on) return;
  const q = sim.map[c.on].spots[0];
  Object.assign(c, { on: '', x: q.x, y: 0, z: q.z });
}
/** The ride is over and nothing bad has happened: they come back in a better mood. */
export function relax(sim, c) {
  c.left = Math.min(c.max, c.left + RIDES[c.on].calm);
  c.spell = false;
  sim.sfx(c.blank ? 'duh' : 'ready');
  sim.popup(c, 2, c.blank ? 'I FEEL SO LIGHT!' : 'THAT WAS LOVELY!', c.blank ? PINK : SKY);
}
/** Nobody at home. The order is forgotten, and so are the waiting, bad manners, love, and whatever they have seen. */
function empty(sim, c) {
  for (const o of sim.customers) if (o.pair === c.id) o.pair = 0; // their date does not notice anything either
  const salad = sim.cfg.menu.filter((id) => RECIPES[id].meat < 0).sort((a, b) => RECIPES[b].price - RECIPES[a].price)[0];
  return Object.assign(c, {
    blank: true, cut: [...(c.cut || []), 'mind'], dish: salad, meat: -1, left: c.max, refused: '', rude: '', pair: 0, love: 0, urge: false, spell: false,
    notice: 0, fright: 0, booed: true, talked: true, chat: 0, pace: SHUFFLE, mind: newMind(),
  });
}

/** The lever. Returns false when nobody sits there. */
export function pull(sim, p, st) {
  const c = riderOf(sim, st), back = RIDES[st.kind].end === 'mindless';
  if (!c) return false;
  if (c.cut?.includes(st.kind)) { sim.sfx('sign'); sim.popup(st, 2, 'NOTHING LEFT TO TAKE!', GOLD); return true; }
  sim.removeCustomer(c);
  if (!back) leaveGap(sim, c, c.table);
  sim.witness(c);
  if (c.spell) sim.tally.trance++;
  if (back) sim.breakTimer = Math.max(sim.breakTimer, sim.cfg.lull); else sim.lose(c);
  const b = sim.newBody(c);
  if (back) b.guest = empty(sim, c); // they are coming back, see company in sim.js
  start(sim, p, st, b);
  return true;
}
/** Somebody who was knocked out elsewhere can have a ride as well, once on each. */
export function strap(sim, p, st) {
  const b = p.drag, no = st.item ? 'TAKE THE FOOD OFF FIRST!' : st.body || riderOf(sim, st) ? 'THIS SEAT IS TAKEN!' : b.cut?.includes(st.kind) ? 'NOTHING LEFT TO TAKE!' : '';
  if (no) return sim.popup(st, 2, no, RED);
  p.drag = null;
  sim.uncover(b);
  start(sim, p, st, b);
}
function start(sim, p, st, b) {
  const { seat } = sim.map[st.kind], { words, sounds, tally, tried } = RIDES[st.kind];
  Object.assign(b, { x: seat.x, z: seat.z, r: 0, by: 0, help: 0, fancy: 0, hidden: false, stuck: st.kind, wake: Infinity, wakeMax: 0 });
  Object.assign(st, { body: b, prog: 0, rider: 0, done: false });
  p.work = sim.stations.indexOf(st); // the hand stays on the lever, but it goes on without them
  sim.tally[tally]++;
  sim.tried.add(tried[0]);
  sim.sfx('lever');
  if (!RIDES[st.kind].cues) sim.sfx(sounds[0]);
  sim.popup(st, 2.3, words[0], SKY);
}

export function updateRides(sim, dt) {
  for (const st of sim.stations) {
    const R = RIDES[st.kind];
    if (!R) continue;
    const c = riderOf(sim, st), was = st.prog, passed = (s) => was < s && st.prog >= s;
    st.rider = c && !c.cut?.includes(st.kind) ? c.id : 0;
    if (!st.body || st.done) continue;
    st.prog += dt;
    if (R.cues) { for (const [s, n] of R.cues) if (passed(s)) sim.sfx(n); } else if (st.prog < R.time) { const n = Math.floor(st.prog / R.beat); if (n !== Math.floor(was / R.beat)) sim.sfx(R.sounds[n >= R.late ? 2 : 0]); }
    if (st.prog < R.time) continue;
    Object.assign(st, { done: true, prog: 0, item: sim.makeItem(R.item), more: R.pieces - 1 });
    sim.sfx(R.sounds[1]);
    sim.popup(st, 2.3, R.words[1], GOLD);
  }
}

const END = {
  /** Nothing is left of them but ash. */
  ash(sim, st, b) {
    const { x, z } = sim.map[st.kind].spots[0];
    sim.bodies = sim.bodies.filter((o) => o !== b);
    sim.goos.push({ id: sim.nextId++, sp: ASH, x, z: z - 0.12, scrub: 0 });
    sim.sfx('crumble');
  },
  /** They slide off and lie in front of it. Nobody wakes up from that, but the processor still makes the usual meat of them. */
  body(sim, st, b) {
    const { x, z } = sim.map[st.kind].spots[0];
    Object.assign(b, { x, z, r: 0, stuck: '', cut: [...(b.cut || []), st.kind] });
    sim.sfx('thud');
  },
  /** The lid goes back on. They sit there for a moment, then they get up and go back to their table. */
  mindless(sim, st, b) {
    const c = b.guest;
    if (!c) return END.body(sim, st, b); // somebody who was dragged there stays where they fall
    const { seat } = sim.map[st.kind];
    sim.bodies = sim.bodies.filter((o) => o !== b);
    if (sim.customers.some((o) => o.table === c.table && o.seat === c.seat)) c.table = -1; // should never happen. They would walk out of the door
    Object.assign(c, { on: st.kind, where: st.kind, st: S.IN_SMOKING, x: seat.x, y: seat.y, z: seat.z, r: 0, fx: 0, fz: 1, v: 0, way: [], secluded: LID_TIME });
    sim.customers.push(c);
    sim.sfx('lid');
  },
};
/** The last piece was taken off. */
export function emptied(sim, st) {
  const { end, words, tried } = RIDES[st.kind], b = st.body;
  Object.assign(st, { body: null, done: false });
  sim.tried.add(tried[1]);
  sim.popup(st, 1.9, words[2], ORANGE);
  END[end](sim, st, b);
}
