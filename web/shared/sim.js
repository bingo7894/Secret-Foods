// Bite & Hide game rules. Maps: world.js, levels: levels.js, food and dishes: food.js, the Space Police: police.js.
// No rendering, DOM or network code: the same class runs in the browser (solo / same keyboard),
// on the server (online co-op) and in the tests.
import { ALIEN_R, SEAT_Y, inside } from './world.js';
import { clampLevel, goalsFor, levelConfig, mapOf } from './levels.js';
import {
  ANYBODY, BOAR, DEER, OCTO, COP, CHICK, K, PLATE, RECIPES, SPECIES, grilled, grilledOf, rawOf, isFill, partsOf, rideOf, sourceOf, speciesOf, chopped, dishOf, fits, isChoppable, isCutMeat, isEvidence, isGadget, isGrilled, isPlate, isRawMeat, isRawVeg, itemName, partOf,
} from './food.js';
import { S, VISION_HALF_ANGLE, dist, lerpAngle, r2, r3, shuffle } from './util.js';
import { CLOCK_TIME, COFFEE_PACE, GLOVE_PULL, LONGER_NAP, MUSIC_PATIENCE, SHOE_PACE, kindOfGear, validGear, validKit } from './gear.js';
import { hazy, landed, picked, pocketOf, spend, swap, updateGadgets, useItem } from './gadgets.js';
import { comfort, curious, glimpse, leaveGap, mindful, newMind, seesKnife, shout, wonder } from './minds.js';
import { cheer, enterShop, leaveShop, shopUse } from './market.js';
import { CHEF_R, bump, press } from './crowd.js';
import { callPolice, hitCop, policeSnapshot, strikeCop, updatePolice } from './police.js';
import { inspectorSnapshot, tattle, updateInspector } from './inspector.js';
import {
  FEAST, WOLF_PLATES, arrivalPace, attend, breakStreak, chat, chatTarget, clowns, daresOf, feed, groundOf, guestPace, payFor, planTwists, running, sightOf, updateTwists, wakePace,
} from './twists.js';
import { newRaccoon, raccoonSnapshot, shoo } from './raccoon.js';
import { RIDES, emptied, getOff, pull, relax, rideFree, sitDown, strap, updateRides } from './rides.js';
import { DIAL_TIME, EGG_PAY, FIRST_CALL, deals, hotline, takeover } from './rooster.js';
import { BOT, BOT_SLOT, ORDERS, Robot, robotSpot } from './robot.js';
import { AIM_PACE, CATCH_R, DAZE_TIME, HEAD, SAFE_TIME, ahead, aimStep, arcY, catches, flight, restSpot, takes, tossSpot } from './toss.js';

export * from './food.js';
export { S, VISION_HALF_ANGLE };
export const DT = 1 / 60;
export const MAX_PLAYERS = 4;
const MANY = 2; // from this many chefs on, the first levels get a second board, counter and grill
/** Seconds in the processor. `gear` lists what the chefs own, see gear.js. */
export const processTime = (gear) => (gear.includes('turbo') ? 1.1 : 2.2);
export const COOK_TIME = 4;
export const cookTime = (gear) => (gear.includes('grill') ? COOK_TIME / 2 : COOK_TIME);
export const BURN_TIME = 11;
export const CHOP_VEG = 1.1; // seconds at the board
export const CHOP_MEAT = 1.7;
/** At a hook: first a long cut with the pointed knife, then everything has to come out, hand over hand. */
export const GUT_TIME = 3, CUT = 0.3, TUG = 0.3; // seconds for all of it, the share of the cut, seconds between two pulls
export const gutTime = (gear) => GUT_TIME * (gear.includes('knife') ? 0.5 : 1);
export const chopTime = (k, gear) => (isRawMeat(k) || k === K.CASE ? CHOP_MEAT : CHOP_VEG) * (gear.includes('knife') ? 0.5 : 1);
export const RAISE_TIME = 0.55; // hold this long before the knife can come down
export const MAX_SODA = 3;
export const sodaMax = (gear) => (gear.includes('tank') ? 5 : MAX_SODA);
export const WET_SIGN_DURATION = 9;
export const RADIO_DURATION = 8;
export const WAKE_WARNING = 5; // the last seconds before a body wakes: it shakes, its stars blink red
const CHEF_SPEED = 5.2;
const RAISE_PACE = 0.65; // walking with the knife up
const STRIKE_REACH = 1.72;
const SHOCK_TIME = 1; // a witness freezes this long before running, so there is time to react
const STUN_TIME = 2; // a tossed item stops a fleeing witness this long
const HOMING = 3.2; // m/s: a throw follows a moving target this much
const SNOOZE_TIME = 15;
const GUEST_SPEED = 2.25;
const CLEAN_DRIFT = 0.5;
const MAX_FLOOR = 60;
const CHUTE_TIME = 1.3;
const DATE_WAIT = 20; // seconds before a guest goes looking for a missing date
const SEARCH_TIME = 2.5;
const DOWN_TIME = 1; // a shoved chef lies on the floor this long
const MAX_SPIT = 2;
const SPIT_R = 0.55;
const SPIT_SLOW = 0.8;
const NOISE_TIME = 1.6; // guests within NOISE_R look at an overclocked processor this long
const NOISE_R = 6.5;
const CART_REACH = 0.74; // the cart is pushed this far ahead of the chef
const CART_NEAR = 0.2; // the same with a wall right in front of them
const CART_R = 0.3;
const CART_BUMP = 0.16; // seconds against a table before the cloth slips, brushing past one is fine
const CART_BACK = 3; // seconds until the empty cart is back in its place
const CART_LOST = 9; // the same after the cloth came off
const LIFT_GAP = 0.78; // two chefs carry a body between them, each this far from its middle
const LIFT_MAX = 1.5; // further apart than twice the gap plus this, and the helper loses their grip
const LESSON_PAUSE = 90; // a lesson stops the clock for at most this long
const MEAT_PATIENCE = 1.75; // guests who order meat know that it takes a while
const HOT = 70; // suspicion that brings the police, once per shift
const REFUSED = 3; // seconds of patience that a wrong dish costs
const LAST_CALL = 12; // nobody comes in any more in the last seconds
const RINSE = 3.6; // the last seconds in the restroom belong to clean hands
const [GLANCE_EVERY, GLANCE] = [5, 1.7]; // jumpy guests turn round at the sink, that often and that long

/**
 * BONK is the moment the knife key goes down, HOLD stays on for as long as it is held. TOSS and AIM are the same for the toss key.
 * ITEM uses what is on top in the pocket, NEXT and PREV switch it.
 */
export const ACT = { INTERACT: 1, BONK: 2, TOSS: 4, HOLD: 8, ITEM: 16, NEXT: 32, PREV: 64, AIM: 128 };
export const ACT_MASK = 255;

const AWAY = [S.SEARCHING, S.LOOKING, S.CHECKING];
const ON_BREAK = [S.GOING_RESTROOM, S.IN_RESTROOM, S.GOING_SMOKING, S.IN_SMOKING];
const BINS = { lettuce: K.LETTUCE, tomato: K.TOMATO, carrot: K.CARROT, bun: K.BUN };

/**
 * What the player tries once, with the clock stopped. `guest` is the scripted visitor: 'seat' stays at the table,
 * the others walk to that place and wait there. A lesson can never get stuck: if the guest is gone, another one
 * comes in (see runLesson). Lessons marked `prep` belong to the time before the doors open.
 */
const hidden = (kind) => (s) => s.hides.some((h) => h.kind === kind && h.body);
const LESSONS = {
  chop: { prep: true, done: (s) => s.allItems().some((i) => i.k >= K.CUT_LETTUCE && i.k <= K.CUT_CARROT) || s.allItems().some((i) => isPlate(i.k)) },
  salad: { prep: true, done: (s) => s.allItems().some((i) => i.k === PLATE + RECIPES.garden.parts) },
  open: { prep: true, done: (s) => s.state === 'active' },
  serve: { guest: 'seat', sp: BOAR, dish: 'garden', done: (s) => s.served > 0 },
  knife: { guest: 'restroom', sp: BOAR, dish: 'garden', done: (s) => s.bodies.length > 0 },
  grind: { done: (s) => !s.bodies.length },
  clean: { done: (s) => !s.evidenceCount() && ![...s.players.values()].some((p) => p.held && isEvidence(p.held.k)) },
  burger: { guest: 'seat', sp: DEER, dish: 'boar', done: (s) => s.tried.has('boar') },
  toss: { prep: true, done: (s) => s.tried.has('toss') },
  hide: { guest: 'restroom', sp: DEER, done: hidden('stall') },
  fetch: { done: (s) => !s.bodies.length },
  soda: { guest: 'seat', sp: BOAR, done: (s) => s.tried.has('soda') },
  alley: { guest: 'smoke', sp: DEER, done: hidden('dumpster') },
  radio: { guest: 'seat', sp: BOAR, done: (s) => s.tried.has('radio') },
  chute: { guest: 'restroom', sp: OCTO, done: (s) => s.tried.has('chute') },
  sign: { guest: 'restroom', sp: BOAR, done: (s) => s.tried.has('sign') },
  spit: { guest: 'seat', sp: BOAR, rude: 'spit', done: (s) => s.tried.has('wipe') },
  belt: { guest: 'restroom', sp: BOAR, done: (s) => s.tried.has('belt') },
  hang: { guest: 'restroom', sp: BOAR, done: (s) => s.tried.has('hang') },
  unzip: { done: (s) => s.tried.has('unzip') },
  zap: { guest: 'chair', sp: BOAR, done: (s) => s.tried.has('zap') },
  legs: { done: (s) => s.tried.has('legs') },
  peel: { guest: 'facial', sp: DEER, done: (s) => s.tried.has('peel') },
  skin: { done: (s) => s.tried.has('skin') && !s.allItems().some((i) => i.k === K.FACE) }, // well done, or burnt: raw no more
  saw: { guest: 'mind', sp: DEER, done: (s) => s.tried.has('saw') },
  // Fried, or no longer there: on the grill counts, and so does a brain that somebody has thrown away.
  scoop: { done: (s) => s.tried.has('scoop') && (s.stations.some((q) => q.kind === 'grill' && q.item?.k === K.BRAIN) || !s.allItems().some((i) => i.k === K.BRAIN)) },
};
/** What a scripted guest says on the way to their break. */
const breakLabel = (place) => RIDES[place]?.call || (place === 'smoke' ? 'Smoke Break...' : 'Restroom...');

const GOLD = '#FFD23F', RED = '#FF3B30', GREEN = '#5CE66E', ORANGE = '#FF8A4E', SKY = '#7AE0FF', GREY = '#B0A8A0', PINK = '#FF74B8';

/** The processor takes one body at a time, and never mixes two kinds of meat. */
export const accepts = (st, sp) => st.proc < 0 && (!st.item || st.item.k === rawOf(sp));

/** The species in tow when it slows a chef down, or null. It does not under the cloth of the cart, with a second chef at the other end, or without its filling. */
export const towed = (body) => (body && !body.cart && !body.help && !body.flat ? body.sp : null);
/** What shoes, gloves and coffee do for a chef. */
export const feetOf = (gear, extras) => ({ walk: (gear.includes('shoes') ? SHOE_PACE : 1) * (extras.includes('coffee') ? COFFEE_PACE : 1), pull: gear.includes('gloves') ? GLOVE_PULL : 0, sure: gear.includes('shoes') });
const BAREFOOT = feetOf([], []);
/** How fast a chef can go: slower with a body in tow, a raised knife, while aiming a throw or on spit, not at all while knocked over or dazed. `ground` comes from groundOf, `feet` from feetOf. */
export const paceOf = (p, dragged, splats, ground, feet = BAREFOOT) => (p.down > 0 || p.daze > 0 ? 0 : ground.walk * feet.walk * (dragged === null || ground.light ? 1 : Math.max(feet.pull, SPECIES[dragged].drag)) * (p.charge > 0 ? RAISE_PACE : p.aim > 0 ? AIM_PACE : 1) * (!feet.sure && splats.some((s) => dist(s, p) < SPIT_R) ? SPIT_SLOW : 1));

const kindOf = (i) => (i ? i.k ?? i[1] : -1); // an item in the sim, or [id, kind] in a snapshot
/** How useful the interact key is at this station, 0 to 1. `has` is what lies there, both are item kinds or -1. */
export function useful(kind, { item, body, rider }, held, drag) {
  const has = kindOf(item);
  if (RIDES[kind] && !isPlate(held)) return drag ? !body && !item && !rider : held < 0 && (!!rider || has >= 0);
  if (kind === 'hook') return drag ? !body && !item : held < 0 && (!!body || has >= 0);
  if (drag) return kind === 'processor';
  const bin = BINS[kind], here = bin !== undefined ? partOf(bin) : has >= 0 ? partOf(has) : 0;
  if (held < 0) return bin !== undefined || kind === 'soda' || (has >= 0 && !(kind === 'grill' && isCutMeat(has)));
  if (isPlate(held)) return kind === 'plate' ? has < 0 : here > 0 && !((held - PLATE) & here);
  if (bin !== undefined) return held === bin && !partOf(held) ? 0.4 : 0; // putting it back is rarely what they want
  if (kind === 'chop') return isChoppable(held) && has < 0;
  if (kind === 'grill') return isCutMeat(held) && has < 0;
  if (kind === 'plate') return partOf(held) > 0 && (has < 0 || (isPlate(has) && !((has - PLATE) & partOf(held))));
  return kind === 'incinerator' && (isEvidence(held) || held === K.BURNT);
}

/**
 * The station a chef at `p` would use: the closest one, with a preference for what they are facing and for a station
 * that has a use for what is in their hands. `stations` comes from a Sim or a snapshot.
 */
export const stationTarget = (p, map, stations, reach) => closestStation(p, map, stations, reach).i;
function closestStation(p, map, stations, reach = p.drag ? 1.72 : 1.62) {
  let best = -1, bd = Infinity;
  const fx = Math.sin(p.r), fz = Math.cos(p.r), held = kindOf(p.held);
  map.stations.forEach((s, i) => {
    const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz), q = d - 0.45 * ((dx * fx + dz * fz) / (d || 1)) + 0.6 * (1 - useful(s.kind, stations[i], held, !!p.drag));
    if (d < reach && q < bd && !map.wallBetween(p.x, p.z, s.x, s.z)) { bd = q; best = i; }
  });
  return { i: best, gap: bd };
}

/**
 * What empty hands would take at `p`: a body on the floor first, else whatever is closest, so a cap beside the stall can be picked
 * up without pulling the body out. `s` is a Sim or a snapshot, so the prompts on screen follow the same rule.
 */
export function handTarget(p, map, s) {
  let best = null, bd = Infinity;
  const look = (kind, o, reach, size = 0, i = 0) => { const d = dist(p, o); if (d < reach && d - size < bd && !map.wallBetween(p.x, p.z, o.x, o.z)) { bd = d - size; best = { kind, o, i }; } };
  if (s.state === 'prep') look('open', map.openSign, 1.6);
  if (map.sign && s.wet <= 0) look('sign', map.sign.dock, 1.55);
  if (map.radio) look('radio', map.radio, 1.55);
  s.hides.forEach((h, i) => { if (h && h.body !== null) look('hide', map.hides[i], 1.95, 0.4, i); });
  for (const b of s.bodies) {
    if (b.stuck) continue; // nobody gets them off a ride
    if (!b.hidden && !b.by) look('body', b, 1.55, b.cart ? 0 : 0.6); // a parked cart does not get in the way of the counters
    else if (b.by && b.by !== p.id && !b.help && !b.cart) look('body', b, 1.45, 0.3); // the other chef could use a hand
  }
  for (const i of s.items) if (!i.fly) look('item', i, 1.45);
  if (s.duck) look('duck', s.duck, 1.4);
  return best && { ...best, gap: bd };
}

/** Where a chef who has a body in tow would put it, apart from the processor: a hiding place, a way down (the chute, the old well) or the parked cart. */
export function putTarget(p, map, s) {
  let best = null, bd = Infinity;
  const look = (kind, o, reach, i = 0) => { const d = dist(p, o); if (d < reach && d < bd && !map.wallBetween(p.x, p.z, o.x, o.z)) { bd = d; best = { kind, o, i }; } };
  map.hides.forEach((h, i) => look('hide', h, 1.95, i));
  if (map.chute) look('chute', map.chute, 1.5);
  if (map.well) look('chute', map.well, 1.6, 1);
  if (map.cart && s.cart === 0) look('cart', map.cart, 1.6);
  return best;
}

/** What the use key does at `p`: take or use `hand` when there is something closer than the `station` (an index or -1). With a body in tow: `put` is where it would go, unless the station takes it. */
export function reachFor(p, map, s) {
  const { i, gap } = closestStation(p, map, s.stations), hand = p.held || p.drag ? null : handTarget(p, map, s);
  if (p.drag) {
    const st = map.stations[i], put = st?.kind === 'processor' || st?.kind === 'hook' ? null : putTarget(p, map, s);
    return put && !(st?.ride && dist(p, st) < dist(p, put.o)) ? { station: -1, hand, put } : { station: i, hand, put: null };
  }
  if (!hand) return { station: i, hand };
  return i >= 0 && gap <= hand.gap && useful(map.stations[i].kind, s.stations[i], -1, false) ? { station: i, hand: null } : { station: -1, hand };
}

/** Chef movement. Used by the sim and by the online client's prediction, so both agree. */
export function moveChef(map, p, mx, mz, pace = 1, dt = DT, moving = true) {
  const len = Math.hypot(mx, mz), belt = moving && map.onBelt(p);
  p.mv = len > 0.1 && pace > 0;
  if (p.mv) {
    const nx = mx / len, nz = mz / len, sp = CHEF_SPEED * pace;
    p.fx = nx;
    p.fz = nz;
    p.x += nx * sp * dt;
    p.z += nz * sp * dt;
    p.r = lerpAngle(p.r, Math.atan2(nx, nz), Math.min(1, dt * 14));
  }
  if (belt) p.x += map.belt.vx * dt;
  if (p.mv || belt) map.collide(p, CHEF_R);
}

/** Where the cart stands in front of the chef who pushes it. It never ends up behind a wall. Used by the sim and to draw it. */
export function cartSpot(p, map) {
  const dx = Math.sin(p.r), dz = Math.cos(p.r), free = map.clearFraction(p.x, p.z, p.x + dx * CART_REACH, p.z + dz * CART_REACH, map.barrier);
  const k = free < 1 ? Math.max(CART_NEAR, free * CART_REACH - CART_R) : CART_REACH, q = { x: p.x + dx * k, z: p.z + dz * k };
  if (free === 1) map.collide(q, CART_R - 0.06);
  return map.clearFraction(p.x, p.z, q.x, q.z, map.barrier) < 1 ? { x: p.x + dx * CART_NEAR, z: p.z + dz * CART_NEAR } : q;
}

export class Sim {
  /** `learned` lists lessons the player already did; they are not taught again. `gear` and `kit` are what they bought, see gear.js. */
  constructor({ rng = Math.random, lessons = true, level = 1, learned = [], gear = [], kit = {} } = {}) {
    this.rng = rng;
    this.teach = lessons;
    this.learned = new Set(learned);
    this.players = new Map();
    this.nextId = 1;
    this.tick = 0;
    this.events = [];
    this.goTo = 0;
    this.crew = 1; // how many chefs the star goals are meant for
    this.robot = null; // the helper from the night shop, see robot.js. It is among the players, but nobody plays it
    this.orders = ORDERS[0]; // what it takes care of
    /** What was brought along: { who, gear, kit } for each player, or a single bag that belongs to '' when everybody plays on one screen. */
    this.bags = [{ who: '', gear: validGear(gear), kit: validKit(kit) }];
    this.startLevel(level);
  }

  // ---------------------------------------------------------------- helpers
  rand(a, b) { return a + this.rng() * (b - a); }
  sfx(n) { this.events.push({ t: 's', n }); }
  popup(p, y, text, c, more) { this.events.push({ t: 'p', x: r2(p.x), y, z: r2(p.z), text, c, ...more }); }
  takeEvents() { const e = this.events; this.events = []; return e; }
  /** Chefs can move and work: before the doors open and during the shift. */
  get active() { return this.state === 'active' || this.state === 'prep'; }

  clampSusp(v) {
    return Math.min(Math.max(v, this.floor), this.lesson ? 60 : 100);
  }
  addSusp(v) {
    this.suspicion = this.clampSusp(this.suspicion + v);
    this.tally.peak = Math.max(this.tally.peak, Math.round(this.suspicion));
    if (this.suspicion >= HOT && !this.hot) this.hot = callPolice(this, 'SOMEBODY CALLED THE POLICE!');
  }

  /** Closest one within `max`, never through a wall. */
  nearest(list, p, max, ok = () => true) {
    let best = null, bd = max;
    for (const o of list) {
      const d = dist(p, o);
      if (d < bd && ok(o) && !this.map.wallBetween(p.x, p.z, o.x, o.z)) { bd = d; best = o; }
    }
    return best;
  }

  /** Where something let go at `from` comes to rest: near `to`, but never inside a wall, on its far side or out of the map. */
  land(from, to, r) {
    const q = { x: to.x, z: to.z };
    this.map.collide(q, r);
    return this.map.clearFraction(from.x, from.z, q.x, q.z, this.map.barrier) < 1 ? { x: from.x, z: from.z } : q;
  }

  /** Every item in the diner, wherever it is. */
  allItems() {
    return [...this.items, ...this.stations.map((s) => s.item), ...[...this.players.values()].map((p) => p.held)].filter(Boolean);
  }

  // ---------------------------------------------------------------- players
  /** The chefs that somebody plays, without the robot. */
  get people() { return [...this.players.values()].filter((p) => !p.bot); }
  newChef(id, slot, at) { return { id, slot, ...at, r: 0, fx: 0, fz: 1, mv: false, cd: 0, down: 0, held: null, drag: null, lift: null, charge: 0, aim: 0, daze: 0, safe: 0, work: -1, ready: false, bump: 0, press: 0, slip: 0, pick: '' }; }
  addPlayer(id) {
    const slots = new Set(this.people.map((p) => p.slot));
    let slot = 0;
    while (slots.has(slot)) slot++;
    if (slot >= MAX_PLAYERS) return null;
    const p = this.newChef(id, slot, this.map.spawns[slot]);
    this.players.set(id, p);
    if (this.robot) { this.players.delete(BOT); this.players.set(BOT, this.robot.p); } // always the last one
    const n = this.people.length;
    if (this.state === 'ready' && n >= MANY !== this.big) this.startLevel(this.level); // the kitchen grows
    if (this.state === 'ready' || this.state === 'prep') this.crew = n;
    return p;
  }
  /** The robot comes to work on every shift for which somebody has brought it along. */
  callRobot(on) {
    this.players.delete(BOT);
    this.bots = (this.bots || []).filter((b) => b !== this.robot);
    this.robot = null;
    if (!on) return;
    const p = Object.assign(this.newChef(BOT, BOT_SLOT, robotSpot(this.map)), { bot: true, task: 'idle' });
    this.players.set(BOT, p);
    this.robot = new Robot(this, p);
  }
  /** Tell it what to do from now on, see ORDERS. */
  tellRobot(what) {
    if (!ORDERS.includes(what) || what === this.orders) return;
    this.orders = what;
    if (!this.robot) return;
    this.sfx('ready');
    this.events = this.events.filter((e) => !e.told); // somebody tapped through the list: only the last word counts
    this.popup(this.robot.p, 2.2, { all: 'ALL SYSTEMS GO!', cook: 'KNIFE AWAY. I JUST COOK!', dirty: 'LEAVE THE DIRTY WORK TO ME!' }[what], SKY);
    this.events.at(-1).told = true;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    if (p.drag) this.dropBody(p);
    if (p.held) this.dropHeld(p);
    this.letGo(p);
    this.players.delete(id);
    const { people } = this;
    if (people.length && this.state !== 'win' && this.state !== 'busted') this.crew = Math.min(this.crew, people.length); // whoever joins late does not make the stars dearer
    if (this.state === 'shop' && people.length && people.every((q) => q.ready)) leaveShop(this);
  }

  /** One tick of one player's input. Call once per DT per player. */
  command(id, mx, mz, act = 0, dt = DT) {
    const p = this.players.get(id), shop = this.state === 'shop';
    if (!p || !(this.active || shop)) return;
    p.cd = Math.max(0, p.cd - dt);
    const ground = groundOf(this.map, this.twist, p), from = { x: p.x, z: p.z };
    moveChef(this.map, p, mx, mz, paceOf(p, towed(p.drag), this.splats, ground, this.feet), dt, ground.belt);
    bump(this, p, from, dt);
    if (shop) { if (act & ACT.INTERACT) shopUse(this, p); return; }
    p.safe = Math.max(0, p.safe - dt);
    if (p.down > 0) { p.down = Math.max(0, p.down - dt); return; }
    if (p.daze > 0) { p.daze = Math.max(0, p.daze - dt); return; }
    if (p.work >= 0) this.chopOn(p, dt);
    if (act & ACT.INTERACT) { p.charge = p.aim = 0; this.interact(p); }
    if (act & ACT.BONK) this.knifeKey(p);
    if (p.charge > 0) {
      if (act & (ACT.HOLD | ACT.BONK)) {
        const was = p.charge;
        p.charge = Math.min(1, p.charge + dt / RAISE_TIME);
        if (was < 1 && p.charge >= 1) this.sfx('ready');
      } else if (p.charge >= 1) this.strike(p);
      else p.charge = 0; // let go too early: the knife goes down again
    }
    if (act & ACT.TOSS) { p.charge = 0; if (p.drag) this.popup(p, 1.5, 'TOO HEAVY TO TOSS!', ORANGE); }
    const was = p.aim, power = aimStep(p, act & ACT.TOSS, act & ACT.AIM, !!p.held && !p.drag, dt);
    if (power >= 0) this.toss(p, power);
    else if (was < 1 && p.aim >= 1) this.sfx('ready');
    if (act & ACT.NEXT) swap(this, p);
    if (act & ACT.PREV) swap(this, p, -1);
    if (act & ACT.ITEM) useItem(this, p);
  }

  // ---------------------------------------------------------------- level flow
  /** Cash for one, two and three stars. More chefs have to earn more. */
  get goals() { return goalsFor(this.level, this.crew); }
  /** What the star meter shows: the cash, less what the health inspector took off. */
  get score() { return Math.max(0, this.cash - this.fine); }
  /** Set the table. The shift waits in state 'ready' until begin(), so the opening card can be read in peace. */
  startLevel(n) {
    this.level = clampLevel(n);
    this.gear = validGear(this.bags.flatMap((b) => b.gear)); // everybody uses what any of them owns
    this.extras = []; // treats that count for this shift, see begin()
    this.feet = feetOf(this.gear, this.extras);
    this.crew = Math.max(1, this.people.length);
    this.big = this.crew >= MANY;
    const cfg = this.cfg = levelConfig(this.level), map = this.map = mapOf(this.level, this.gear, this.big);
    this.state = 'ready';
    this.why = '';
    this.time = this.span = cfg.time;
    this.prep = cfg.prep;
    this.flow = 0.35; // how well the chefs keep up, 0 to 1, see wish()
    this.turn = 0;
    this.cash = this.fine = this.suspicion = this.floor = this.served = this.bonks = this.burned = this.stars = 0;
    this.won = false;
    this.customers = [];
    this.items = []; // loose floor items only
    this.goos = [];
    this.splats = []; // spit: slows chefs, no evidence
    this.bodies = [];
    this.stations = map.stations.map((s) => ({ ...s, item: null, prog: 0, proc: -1, more: 0, body: null }));
    this.hides = map.hides.map((h) => ({ ...h, body: null }));
    this.chute = null; // { body, left, out, well } while something slides down
    this.cartBack = 0; // seconds until the empty cart is in its place again
    this.noise = 0; // guests look at the loud processor
    this.clouds = []; // smoke, toys that squeak: see gadgets.js
    this.toys = [];
    this.tally = { // for the morning paper and the dares
      gone: SPECIES.map(() => 0), rude: 0, date: 0, escaped: 0, woke: 0, slow: 0, wrong: 0, special: 0, dizzy: 0, clang: 0, cart: 0, bumped: 0,
      best: 0, peak: 0, panics: 0, hits: 0, dark: 0, happy: 0, sodas: 0, loot: 0, party: 0, radio: 0, chute: 0, washed: 0, loved: 0, couples: 0, critic: 0, floated: 0, wolf: 0, chats: 0, team: 0, duck: 0,
      cakes: 0, dressed: 0, lawyer: 0, bumps: 0, shots: 0, catches: 0, ouch: 0, fined: 0, horror: 0, spotless: 0,
      hung: 0, links: 0, donuts: 0, storm: 0, feast: 0, boo: 0, fried: 0, rocket: 0, cases: 0, hotline: 0, peeled: 0, parade: 0,
      scooped: 0, brainy: 0, trance: 0,
    };
    this.streak = 0; // happy guests in a row
    this.twist = null; // the surprise that is going on, see twists.js
    this.due = planTwists(cfg); // and the ones to come
    this.raccoon = newRaccoon();
    this.duck = { ...map.ducks[(this.level - 1) % map.ducks.length] };
    this.soda = sodaMax(this.gear);
    this.wet = 0;
    this.radio = 0;
    this.raid = this.beeper = null; // see police.js
    this.raids = 0;
    this.inspect = null; // see inspector.js
    this.visits = this.peace = 0;
    this.hot = this.checked = this.copCooked = false;
    this.stuffed = false; // the last meat order was for a filling, or for something off a ride
    this.treats = []; // dishes from rides that are still to come in this round
    this.treated = false;
    this.bag = []; // orders to come, see nextOrder
    this.spawnTimer = 0;
    this.breakTimer = 0;
    this.lazy = false; // the pause until the next break was set while nobody needed meat
    for (const p of this.people) Object.assign(p, { held: null, drag: null, lift: null, down: 0, charge: 0, aim: 0, daze: 0, safe: 0, work: -1, ready: false, bump: 0, press: 0, slip: 0 }, map.spawns[p.slot]);
    this.callRobot(this.gear.includes('robot'));
    this.tried = new Set();
    this.queue = this.teach ? cfg.lessons.filter((l) => !this.learned.has(l)) : [];
    this.lessons = this.queue.length;
    this.lesson = '';
    this.star = 0; // id of the scripted guest
  }
  /** New things count from the next shift on, or at once while the opening card is still up. */
  setBags(bags) {
    const old = this.bags;
    this.bags = bags;
    if (this.state === 'ready') this.startLevel(this.level);
    else if (this.state === 'shop') cheer(this, old, bags);
  }
  setGear(gear, kit = {}) { this.setBags([{ who: '', gear: validGear(gear), kit: validKit(kit) }]); }
  /** Close the card: chefs get some quiet time to prepare before guests may come in. */
  begin() {
    if (this.state !== 'ready') return;
    this.state = 'prep';
    this.extras = kindOfGear('treat').filter((id) => this.bags.some((b) => b.kit[id] > 0));
    for (const id of this.extras) spend(this, id);
    this.feet = feetOf(this.gear, this.extras);
    if (this.extras.includes('clock')) this.time = this.span += CLOCK_TIME;
    this.nextLesson();
  }
  /** Turn the sign at the door. Prep time that is left over is added to the shift. */
  openShop() {
    if (this.state !== 'prep') return;
    this.time = this.span += Math.floor(this.lessons ? 0 : this.prep);
    this.prep = 0;
    this.state = 'active';
    this.spawnTimer = 0.6;
    this.breakTimer = this.rand(9, 13);
    this.sfx('open');
    this.popup(this.map.openSign, 1.8, 'WE ARE OPEN!', GREEN);
    if (!this.lesson) this.nextLesson();
  }

  /** After a shift: the next level when this one was passed, otherwise (or with `retry`) the same one again. `shop`: by way of the night shop. */
  advance(retry = false, shop = false) {
    if (this.state !== 'win' && this.state !== 'busted') return;
    const next = clampLevel(this.won && !retry ? this.level + 1 : this.level);
    if (shop) enterShop(this, next);
    else this.startLevel(next);
  }

  finish(busted) {
    this.state = busted ? 'busted' : 'win';
    this.stars = busted ? 0 : this.goals.filter((s) => this.score >= s).length;
    this.won = this.stars >= 1;
    this.twist = null;
    this.sfx(this.won ? 'pass' : 'busted');
  }

  step(dt = DT) {
    this.tick++;
    if (!this.active) return;
    this.robot?.tick();
    if (this.lesson) { this.lessonTime += dt; this.runLesson(); }
    if (this.state === 'prep') {
      if (!this.lesson && (this.prep -= dt) <= 0) this.openShop();
      return this.updateWorld(dt);
    }
    if (!this.lesson || this.lessonTime > LESSON_PAUSE) this.time = Math.max(0, this.time - dt);
    if (this.time <= 0) return this.finish(false);
    if (!this.lesson) { this.direct(dt); updateTwists(this, dt); updatePolice(this, dt); if (this.active) updateInspector(this, dt); }
    if (!this.active) return;
    this.updateWorld(dt);
    for (const c of [...this.customers]) this.updateCustomer(c, dt);

    const ev = this.evidenceCount();
    this.addSusp(ev === 0 ? -dt * CLEAN_DRIFT : dt * ev * 0.4);
    if (this.suspicion < 100) return;
    if (this.extras.includes('lawyer') && !this.tally.lawyer) {
      this.tally.lawyer = 1;
      this.suspicion = Math.max(50, this.floor);
      this.sfx('pass');
      return this.popup({ x: this.map.rooms.dining.at[0], z: this.map.rooms.dining.at[1] }, 2, 'OBJECTION! THE SPACE LAWYER SAVES YOU!', GOLD);
    }
    this.why = 'suspicion';
    this.finish(true);
  }

  // ---------------------------------------------------------------- the guest director
  /** All guests, with those who sit at the mind reader's and will be back in a moment: their place at the table is not free. */
  get company() { const away = this.bodies.filter((b) => b.guest); return away.length ? [...this.customers, ...away.map((b) => b.guest)] : this.customers; }
  /** Guests who still count as company: not running, not on their way out. */
  inside() { return this.company.filter((c) => c.table >= 0 && c.st !== S.LEAVING && c.st !== S.PANIC); }
  /** How many guests fit in at once. Every further chef brings one more, and so do flyers. */
  get room() { return this.cfg.max + Math.max(0, this.people.length - 1) + (this.extras.includes('flyers') ? 1 : 0); }
  /**
   * How many guests should be waiting for food right now: few for a chef who struggles or has a mess to hide, more for one
   * who keeps up. A shift starts gently and ends with a rush.
   */
  wish() {
    const { crowd: [lo, hi], max } = this.cfg, gone = 1 - this.time / this.span;
    let n = lo + (hi - lo) * this.flow;
    if (gone < 0.12) n = Math.min(n, lo + 0.4);
    else if (gone > 0.6) n += 0.5;
    if (this.evidenceCount() > 1 || this.raid) n -= 0.8;
    if (running(this.twist) === 'happy') n += 1;
    return Math.max(1, n + this.room - max);
  }
  /** A served guest tells how well the chefs keep up. `left` is the share of their patience that was left, 0 for somebody who gave up. */
  keepUp(left) { this.flow = Math.min(1, Math.max(0, this.flow + (left > 0.6 ? 0.13 : left > 0.35 ? 0.05 : left > 0 ? -0.1 : -0.35))); }

  /** Keeps the room lively: never empty for long, never more than the chefs can take, never everybody away at once. */
  direct(dt) {
    const here = this.inside().filter((c) => !c.served), waiting = here.length, need = this.wanted();
    let gap = this.wish() - waiting;
    if (gap <= 0 && need >= 0 && !here.some((c) => c.sp === need)) gap = 0.5; // however many are waiting: nobody of them can become the meat that was ordered
    if (gap > 0) this.spawnTimer -= dt * arrivalPace(this) * (gap >= 1 ? 1.8 : 1);
    if (this.spawnTimer > 2 && !waiting) this.spawnTimer = 2; // nobody left to cook for
    if (this.spawnTimer <= 0 && gap > 0 && this.time > LAST_CALL) this.arrive();
    if (need >= 0 && this.lazy) { this.lazy = false; this.breakTimer = Math.min(this.breakTimer, this.cfg.lull); } // now an order is waiting for somebody to leave the table
    this.breakTimer -= dt;
    if (this.breakTimer <= 0) this.sendOnBreak();
  }

  /** The guests whose meat, filling or thigh is not in the house yet, first come first. */
  lacking() {
    const stock = { meat: SPECIES.map(() => 0), fill: SPECIES.map(() => 0) }, put = (sp, fill, n = 1) => { if (sp >= 0) stock[fill ? 'fill' : 'meat'][sp] += n; };
    const ride = Object.fromEntries(this.map.rides.map((k) => [k, 0]));
    for (const { k } of this.allItems()) {
      if (isPlate(k)) for (const from of partsOf(k - PLATE).map(sourceOf)) { if (from?.ride) ride[from.ride]++; else if (from) put(from.sp, from.fill); }
      else if (rideOf(k)) ride[rideOf(k)]++;
      else put(speciesOf(k), isFill(k));
    }
    for (const b of this.bodies) if (!b.stuck) { put(b.sp, false, SPECIES[b.sp].yield); if (!b.flat && this.map.station('hook') >= 0) put(b.sp, true); }
    for (const s of this.stations) {
      if (s.proc >= 0) put(s.proc, false, SPECIES[s.proc].yield);
      if (s.ride) ride[s.kind] += s.more + (s.body && !s.done ? RIDES[s.kind].pieces : 0); // still attached, or not done yet
      else if (s.more) put(speciesOf(s.item.k), false, s.more);
    }
    return this.inside().filter((c) => !c.served && c.meat >= 0 && (RECIPES[c.dish].ride ? --ride[RECIPES[c.dish].ride] < 0 : --stock[RECIPES[c.dish].fill ? 'fill' : 'meat'][c.meat] < 0));
  }
  /** The species whose meat somebody is waiting for while there is none left in the kitchen, or -1. */
  wanted() { const c = this.lacking().find((q) => !RECIPES[q.dish].ride); return c ? c.meat : -1; }
  /** The ride that has to run for somebody's order, or ''. */
  wantedRide() { const c = this.lacking().find((q) => RECIPES[q.dish].ride); return c ? RECIPES[c.dish].ride : ''; }

  /** The nicest empty table if there is one, else the free chair across from a guest who came alone. */
  freeSeat(pair = false) {
    const all = this.company, at = this.map.tables.map((_, i) => all.filter((c) => c.table === i));
    let empty = -1, best = -Infinity;
    at.forEach((l, i) => { const nice = l.length ? -Infinity : comfort(this, i); if (nice > best) { best = nice; empty = i; } });
    if (empty >= 0) return [empty, 0];
    const half = pair ? -1 : at.findIndex((l) => l.length === 1 && !l[0].pair);
    return half < 0 ? null : [half, 1 - at[half][0].seat];
  }
  freeTable() { const all = this.company; return this.map.tables.findIndex((_, i) => !all.some((c) => c.table === i)); }

  /** Let the next guest in, or a couple. Rude guests and couples are never inside together, nor rude guests and police. */
  arrive() {
    const { cfg } = this, here = this.inside(), n = here.length, max = this.room + here.filter((c) => c.wolf).length;
    if (n >= max) return;
    const need = this.wanted(), someone = need >= 0 && here.some((c) => c.sp === need && !c.served);
    const sp = need >= 0 && !someone && cfg.mix.includes(need) ? need : cfg.mix[this.turn % cfg.mix.length];
    const rude = this.customers.some((c) => c.rude), couple = this.customers.some((c) => c.pair);
    if (cfg.pair && this.turn % cfg.pair === 1 && !rude) {
      const seat = this.freeSeat(true);
      if (n + 2 > max || !seat) return; // wait until both fit
      const a = this.spawnCustomer(sp, seat[0]), b = this.spawnCustomer(cfg.mix[(this.turn + 1) % cfg.mix.length], seat[0], { seat: 1 });
      a.pair = a.date = b.id;
      b.pair = b.date = a.id;
      b.x += 0.5;
      this.map.collide(b, ALIEN_R);
    } else {
      const seat = this.freeSeat();
      if (!seat) return;
      this.spawnCustomer(sp, seat[0], { seat: seat[1], rude: cfg.rude && !rude && !couple && !this.raid && this.rng() < cfg.rude ? (this.rng() < 0.5 ? 'spit' : 'shove') : '' });
    }
    // Two guests come soon after the doors open, after that the level sets the pace.
    this.spawnTimer = this.turn++ === 0 ? 2.5 : cfg.spawn * this.rand(0.75, 1.25);
  }

  /** One salad or meat dish, but nobody eats their own kind. Two orders out of three are salads, where guests are `hungry` every second one, and only a few meat orders are open at a time. Meat and fillings take turns, so that one body is good for both. */
  nextOrder(sp) {
    const { menu, meats } = this.cfg, salads = menu.filter((id) => RECIPES[id].meat < 0);
    if (running(this.twist) === 'feast') return FEAST;
    if (!this.bag.length) { this.bag = shuffle(this.cfg.hungry ? ['meat', 'salad'] : ['meat', 'salad', 'salad'], () => this.rng()); if (!this.turn && this.bag[0] === 'meat') this.bag.reverse(); }
    const theirs = menu.filter((id) => RECIPES[id].meat >= 0 && RECIPES[id].meat !== sp), busy = !theirs.length || this.inside().filter((c) => !c.served && c.meat >= 0).length >= meats;
    const i = busy ? this.bag.findIndex((b) => b === 'salad') : 0, kind = i < 0 ? 'salad' : this.bag.splice(i, 1)[0];
    const rare = (id) => !!(RECIPES[id].fill || RECIPES[id].ride), other = theirs.filter((id) => rare(id) !== this.stuffed), list = kind === 'salad' ? salads : other.length ? other : theirs;
    const dish = list.every((id) => RECIPES[id].ride) ? this.nextTreat(list) : list[Math.floor(this.rng() * list.length)];
    if (kind === 'meat') this.stuffed = rare(dish);
    return dish;
  }
  /** Dishes from rides take turns, so that every ride has something to do. The newest one, last on the menu, comes first and twice as often. */
  nextTreat(list) {
    if (!this.treats.length) {
      const star = list[list.length - 1], first = !this.treated;
      this.treats = shuffle([...list, star], () => this.rng());
      if (first) this.treats.sort((a, b) => (b === star) - (a === star)).splice(1, 1); // once now, and once in the next round
      this.treated = true;
    }
    return this.treats.shift();
  }

  /** Now and then one guest at a time leaves the table. When meat is needed, it is somebody who can supply it. */
  sendOnBreak() {
    const away = this.customers.filter((c) => ON_BREAK.includes(c.st) || AWAY.includes(c.st));
    if (away.length >= 1 || this.wet > 0 && !this.map.outing) { this.breakTimer = 1.5; return; }
    const free = this.customers.filter((c) => c.st === S.SEATED && !c.served && c.sat > 3 && !c.wolf && !(c.love > 0) && !(c.mind.scared > 0) && !this.mateAway(c));
    const first = this.lacking()[0], ride = first && RECIPES[first.dish].ride;
    if (ride && rideFree(this, ride)) {
      const c = free.find((q) => this.fancies(q, ride));
      if (c) this.goBreak(c, ride, RIDES[ride].call, PINK);
      this.lazy = false;
      this.breakTimer = c ? this.rand(9, 13) : 1.5;
      return;
    }
    const need = this.wanted(), fit = free.filter((c) => c.sp === need).sort((a, b) => (a.meat >= 0) - (b.meat >= 0)); // rather somebody whose order costs little
    const good = free.filter((c) => this.cfg.menu.some((id) => [c.sp, ANYBODY].includes(RECIPES[id].meat))); // whoever is no dish tonight stays where they are
    const c = need >= 0 ? fit[0] : good[Math.floor(this.rng() * good.length)];
    if (!c) { this.breakTimer = need >= 0 ? 1.5 : 3; return; }
    this.startBreak(c);
    this.lazy = need < 0; // no hurry
    this.breakTimer = this.lazy ? this.rand(17, 26) : this.rand(9, 13);
  }
  mateAway(c) { const m = c.pair && this.customers.find((x) => x.id === c.pair); return !!c.pair && (!m || (m.st !== S.SEATED && m.st !== S.ENTERING)); }

  // ---------------------------------------------------------------- lessons
  /** The next lesson of this phase, if any: `prep` lessons only run before the doors open. */
  nextLesson() {
    const next = this.queue[0];
    this.lesson = next && !!LESSONS[next].prep === (this.state === 'prep') ? this.queue.shift() : '';
    this.lessonTime = 0;
    this.star = 0;
  }

  runLesson() {
    const L = LESSONS[this.lesson];
    if (L.done(this)) {
      this.learned.add(this.lesson);
      this.events.push({ t: 'l', id: this.lesson });
      this.sfx('serve');
      this.nextLesson();
      if (!this.lesson && this.state === 'active') this.openDoors();
      return;
    }
    if (this.lesson === 'burger' && this.wantedIn(BOAR)) this.stations[this.map.station('processor')].item ??= this.makeItem(K.RAW_BOAR);
    if (this.lesson === 'soda' && this.soda < 1) this.soda = 1;
    if (!L.guest || this.bodies.length) return;
    let c = this.customers.find((x) => x.id === this.star && !x.served && x.st !== S.LEAVING && x.st !== S.PANIC);
    if (!c) {
      const seat = this.freeTable();
      c = this.customers.find((x) => !x.served && x.st === S.SEATED && x.sp === L.sp && !L.rude) || (seat !== -1 && this.spawnCustomer(L.sp, seat, { rude: L.rude, dish: L.dish }));
      if (!c) return;
      if (L.dish) this.order(c, L.dish);
      this.star = c.id;
      c.spit = 1.5;
    }
    if (c.st === S.SEATED && c.sat > 1.2 && L.guest !== 'seat' && (L.guest !== 'restroom' || !this.taken(c))) this.goBreak(c, L.guest, breakLabel(L.guest), SKY);
  }
  /** The scripted guest waits for the knife, however long that takes. */
  holds(c) { return c.id === this.star && ['knife', 'hide', 'alley', 'chute', 'belt', 'hang', 'zap', 'peel', 'saw'].includes(this.lesson); }
  /** No meat of this species is left and none is on its way. */
  wantedIn(sp) {
    return !this.bodies.length && !this.stations.some((s) => s.proc === sp) && !this.allItems().some(({ k }) => (!isFill(k) && speciesOf(k) === sp) || (isPlate(k) && (k - PLATE) & partOf(grilledOf(sp))));
  }

  skipLessons() {
    if (!this.lesson) return;
    for (const l of [this.lesson, ...this.queue]) { this.learned.add(l); this.events.push({ t: 'l', id: l }); }
    this.queue = [];
    this.lessons = 0;
    this.lesson = '';
    if (this.state === 'active') this.openDoors();
  }
  /** Lessons are over: mistakes made while learning are forgiven and the clock starts. */
  openDoors() {
    this.floor = 0;
    this.suspicion = Math.min(this.suspicion, 15);
    this.spawnTimer = 1;
    this.breakTimer = this.rand(6, 10);
    for (const c of this.customers) if ((c.st === S.IN_RESTROOM || c.st === S.IN_SMOKING) && !c.blank) c.secluded = this.rand(8, 12);
    this.popup({ x: this.map.rooms.dining.at[0], z: this.map.rooms.dining.at[1] }, 1.6, 'THE CLOCK IS TICKING!', GREEN);
    this.sfx('pass');
  }

  // ---------------------------------------------------------------- the diner itself
  updateWorld(dt) {
    for (const st of this.stations) {
      if (st.kind === 'grill' && st.item) {
        st.prog += dt;
        if (isCutMeat(st.item.k) && st.prog >= cookTime(this.gear)) {
          st.item.k = grilled(st.item.k);
          st.prog = 0;
          this.sfx('serve');
        } else if (isGrilled(st.item.k) && st.prog >= BURN_TIME && !this.gear.includes('grill')) {
          st.item.k = K.BURNT;
          st.prog = 0;
          this.sfx('alert');
        }
      } else if (st.proc >= 0) {
        st.prog += dt;
        if (st.prog >= processTime(this.gear)) {
          const { yield: meat } = SPECIES[st.proc];
          if (st.item) st.more += meat; // on top of what was left in there
          else { st.item = this.makeItem(rawOf(st.proc)); st.more = meat - 1; }
          st.proc = -1;
          st.prog = 0;
          this.sfx('serve');
          this.popup(st, 1.55, 'FRESH MEAT READY!', GREEN);
        }
      }
    }
    if (this.map.rides.length) updateRides(this, dt);
    this.wet = Math.max(0, this.wet - dt);
    this.radio = Math.max(0, this.radio - dt);
    this.noise = Math.max(0, this.noise - dt);
    this.cartBack = Math.max(0, this.cartBack - dt);
    updateGadgets(this, dt);
    for (const it of [...this.items]) if (it.fly) this.flyOn(it, dt);
    for (const p of this.players.values()) if (p.drag) this.placeDragged(p);
    this.carryTogether();
    if (this.map.belt && running(this.twist) !== 'zero') {
      const kitchen = this.map.rooms.kitchen, ride = (o) => { if (this.map.onBelt(o)) o.x += this.map.belt.vx * dt; };
      for (const it of this.items) if (!it.fly) ride(it);
      for (const b of this.bodies) if (!b.hidden && !b.by) { ride(b); if (this.map.onBelt(b) && inside(kitchen, b)) this.tried.add('belt'); }
    }
    if (this.chute && (this.chute.left -= dt) <= 0) {
      const { body: b, out } = this.chute;
      this.chute = null;
      Object.assign(b, { hidden: false, x: out.x, z: out.z, r: 0 });
      this.sfx('thud');
      this.popup(b, 1.4, 'SPECIAL DELIVERY!', GOLD);
    }
    // The wake clock belongs to the body. It starts the first time the body is hidden and never stops or resets after
    // that: not while it is dragged, lies on the floor or is hidden again.
    if (!this.lesson) for (const b of [...this.bodies]) {
      if (!b.wakeMax || b.hung) continue; // nobody ever gets off a hook
      const was = b.wake;
      b.wake -= dt * wakePace(this, b);
      if (b.wake <= 0) this.wakeUp(b);
      else if (was > WAKE_WARNING && b.wake <= WAKE_WARNING) {
        this.sfx('rattle');
        this.popup(b, 1.9, 'WAKING UP!', RED);
      }
    }
  }

  /** Out of the hiding place, out of the chef's hands or up from the floor, and straight to the door. */
  wakeUp(b) {
    const h = this.hides.find((x) => x.body === b), p = this.players.get(b.by);
    if (h) h.body = null;
    if (p) Object.assign(p, { drag: null, down: 0.6, aim: 0 });
    this.uncover(b);
    this.tally.woke++;
    if (this.chute?.body === b) this.chute = null;
    this.bodies = this.bodies.filter((x) => x !== b);
    const c = this.spawnCustomer(b.sp, -1);
    Object.assign(c, h ? h.out : this.land(p || b, b, ALIEN_R));
    this.panic(c, p ? 'LET ME GO!' : 'I REMEMBER YOU!');
    this.sfx('alert');
    this.popup(c, 1.85, p ? 'WOKE UP IN YOUR HANDS!' : 'WOKE UP!', RED);
  }

  makeItem(k) { return { id: this.nextId++, k, x: 0, y: 0, z: 0, fly: null }; }

  placeDragged(p) {
    const b = p.drag, k = b.cart ? CART_REACH : -0.78;
    Object.assign(b, { x: p.x + Math.sin(p.r) * k, z: p.z + Math.cos(p.r) * k, r: p.r });
    if (!b.cart) return;
    const touch = p.mv && this.map.tables.some((t) => Math.hypot(Math.max(0, Math.abs(b.x - t.x) - 0.67), Math.max(0, Math.abs(b.z - t.z) - 0.41)) < CART_R);
    b.rub = touch ? (b.rub || 0) + DT : 0;
    if (b.rub > CART_BUMP) {
      this.uncover(b, CART_LOST);
      this.tally.bumped++;
      this.sfx('alert');
      this.popup(b, 1.7, 'THE CLOTH CAME OFF!', RED);
      return this.placeDragged(p);
    }
    Object.assign(b, cartSpot(p, this.map));
  }

  // ---------------------------------------------------------------- the serving cart
  /** null: there is none. 0: parked. More: on its way back. -1: somebody lies under the cloth. */
  get cart() { return !this.map.cart ? null : this.bodies.some((b) => b.cart) ? -1 : r2(this.cartBack); }
  /** The body leaves the cart, which then rolls back on its own. */
  uncover(b, wait = CART_BACK) {
    if (!b.cart) return;
    b.cart = false;
    this.cartBack = wait;
  }

  evidenceCount() {
    return this.goos.length + this.items.filter((i) => isEvidence(i.k)).length + this.bodies.filter((b) => !b.hidden && !b.cart && !(b.fancy > 0)).length;
  }

  // ---------------------------------------------------------------- customers
  /** `rude` is '', 'spit' or 'shove'. A table of -1 means the guest is not coming to eat. */
  spawnCustomer(sp, table, { dish = '', seat = 0, rude = '' } = {}) {
    const at = this.map.entrance;
    const c = {
      id: this.nextId++, sp, table, seat, dish: '', meat: -1, x: at.x, z: at.z, y: 0, r: Math.atan2(-at.x, -at.z), fx: 0, fz: -1,
      st: S.ENTERING, left: 0, max: 1, sat: 0, secluded: 12, smokeNext: this.turn % 2 === 1 && this.map.outing, pace: this.rand(0.92, 1.1) * (SPECIES[sp].pace || 1), v: 0, stuck: 0,
      served: 0, eat: 0, no: 0, scan: 0.25, way: [], label: 'Entering...', col: '#FFFFFF', mv: false,
      stun: 0, shock: 0, notice: 0, look: 0, at: 0, urge: false, rude, spit: this.rand(4, 8), shoved: false, pair: 0, date: 0, sweet: false, where: '', alone: 0, searched: false,
      vip: false, wolf: false, fed: 0, howl: 0, love: 0, chat: 0, chatBy: '', talked: false, mind: newMind(), refused: '', fright: 0, booed: false, on: '',
      phone: 0, dial: 0, ring: sp === CHICK ? this.rand(...FIRST_CALL) : 0, // see rooster.js
    };
    c.fx = Math.sin(c.r);
    c.fz = Math.cos(c.r);
    if (table >= 0) { this.order(c, dish || this.nextOrder(sp)); this.walk(c, this.approach(c)); }
    this.customers.push(c);
    return c;
  }
  order(c, dish) {
    c.dish = dish;
    c.meat = RECIPES[dish].meat;
    c.left = c.max = this.cfg.patience * (SPECIES[c.sp].patience || 1) * (c.meat >= 0 ? MEAT_PATIENCE : 1) * (this.extras.includes('music') ? MUSIC_PATIENCE : 1);
  }
  chairOf(c) { return this.map.tables[c.table].seats[c.seat]; }
  approach(c) { const q = this.chairOf(c); return { x: q.ax, z: q.az }; }
  walk(c, to) { c.way = this.map.guests.path(c, to) || this.map.roam.path(c, to) || [to]; c.shoved = false; c.stuck = 0; } // whoever wakes up behind the scenes finds the way out as well

  removeCustomer(c) { this.customers = this.customers.filter((x) => x !== c); }
  say(c, label, col) { c.label = label; c.col = col; }

  /** Walk to the next way point: turn smoothly, step around guests and chefs, never march on the spot. */
  stride(c, dt) {
    const t = c.way[0], dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz), flee = c.st === S.PANIC;
    if (d <= (c.way.length > 1 ? 0.24 : 0.14)) { c.way.shift(); if (!c.way.length) this.arrived(c); return; }
    let ux = dx / d, uz = dz / d, slow = 1;
    if (!flee && d > 0.5) for (const o of [...this.customers, ...this.players.values(), ...(this.raid?.cop ? [this.raid.cop] : []), ...(this.inspect?.who ? [this.inspect.who] : [])]) {
      if (o === c || o.st === S.SEATED || (o.slot !== undefined && c.rude === 'shove')) continue;
      const ox = o.x - c.x, oz = o.z - c.z, od = Math.hypot(ox, oz);
      if (od > 0.95 || od < 1e-3) continue;
      const ahead = (ox * ux + oz * uz) / od;
      if (ahead < 0.15) continue;
      const side = ux * oz - uz * ox > 0.02 ? -1 : 1, push = ((0.95 - od) / 0.95) * 1.5 * ahead;
      [ux, uz] = [ux - uz * push * side, uz + ux * push * side];
      if (od < 0.6) slow = 0.55;
    }
    if (flee && this.cfg.brains >= 2) for (const p of this.players.values()) { // around the chef, not into their arms
      const ox = p.x - c.x, oz = p.z - c.z, od = Math.hypot(ox, oz), ahead = (ox * ux + oz * uz) / (od || 1);
      if (od > 1.5 || od < 1e-3 || ahead < 0.2) continue;
      const side = ux * oz - uz * ox > 0 ? -1 : 1, push = ((1.5 - od) / 1.5) * 0.9 * ahead;
      [ux, uz] = [ux - uz * push * side, uz + ux * push * side];
    }
    const l = Math.hypot(ux, uz) || 1, top = (flee ? 4.4 : GUEST_SPEED * c.pace * (c.hurry ? 1.5 : 1)) * slow * guestPace(this);
    c.v += Math.min(Math.max(top - c.v, -14 * dt), 9 * dt);
    const x0 = c.x, z0 = c.z;
    c.x += (ux / l) * c.v * dt;
    c.z += (uz / l) * c.v * dt;
    this.map.collide(c, ALIEN_R);
    press(this, c, dt);
    c.r = lerpAngle(c.r, Math.atan2(ux, uz), 1 - Math.exp(-dt * 11));
    c.fx = Math.sin(c.r);
    c.fz = Math.cos(c.r);
    c.stuck = Math.hypot(c.x - x0, c.z - z0) < c.v * dt * 0.3 ? c.stuck + dt : 0;
    if (c.stuck > 0.8) this.walk(c, c.way[c.way.length - 1]); // find another way round
  }

  updateCustomer(c, dt) {
    if (!this.customers.includes(c)) return;
    if (c.stun > 0) { c.stun -= dt; c.mv = false; c.v = 0; if (c.dial > 0) c.dial = DIAL_TIME; return; }
    if (c.fright > 0) { c.fright -= dt; c.mv = false; c.v = 0; return; } // petrified, see the ghost in twists.js
    if (c.shock > 0) { c.shock -= dt; c.mv = false; c.v = 0; if (c.shock <= 0 && c.st === S.PANIC) shout(this, c); return; }
    if (c.dial > 0 && hotline(this, c, dt)) { c.mv = false; c.v = 0; return; }
    if (c.sp === CHICK) deals(this, c, dt);
    const car = c.st === S.SEATED ? null : clowns(this, c);
    if (car) { // stops on the spot and stares
      c.v = 0;
      c.r = lerpAngle(c.r, Math.atan2(car.x - c.x, car.z - c.z), Math.min(1, dt * 7));
      c.fx = Math.sin(c.r);
      c.fz = Math.cos(c.r);
    }
    c.mv = c.way.length > 0 && !car;
    if (c.mv) {
      this.stride(c, dt);
      if (!this.customers.includes(c)) return;
    }

    if (c.no > 0) c.no -= dt;
    if (c.eat > 0 && (c.eat -= dt) <= 0) this.finishMeal(c);
    if (c.mv && c.rude === 'shove' && !c.shoved && c.st !== S.PANIC) this.tryShove(c);
    if (c.pair) this.minePair(c, dt);
    if (c.st !== S.PANIC && c.st !== S.LEAVING) mindful(this, c, dt);
    if (c.st === S.SEATED) {
      c.sat += dt;
      attend(this, c, dt);
      if (c.urge && this.wet <= 0 && !this.taken(c)) { this.goBreak(c, false, 'FINALLY!', '#FF6B6B'); c.hurry = true; return; }
      if (!c.served && !c.wolf) {
        if (c.rude === 'spit' && (c.spit -= dt) <= 0) this.spitOut(c);
        if (!this.lesson && !['disco', 'trance'].includes(running(this.twist))) c.left -= dt; // nobody loses patience during a lesson, on the dance floor or in a trance
        if (c.left <= 0) {
          this.addSusp(8);
          this.tally.slow++;
          this.keepUp(0);
          breakStreak(this, c);
          this.popup(c, 1.8, 'TOO SLOW! +8%', ORANGE);
          this.sfx('alert');
          this.startLeaving(c);
          return;
        }
      }
    } else if (c.st === S.IN_RESTROOM || c.st === S.IN_SMOKING) {
      const hold = this.holds(c), spot = this.map[c.where]?.spots[c.at];
      if (!hold) c.secluded -= dt;
      if (c.on && c.blank) this.say(c, '...', '#FFFFFF');
      else this.say(c, hold ? 'Alone!' : `Alone for ${Math.max(0, Math.ceil(c.secluded))}s`, '#FF6A4E');
      const odd = curious(this, c), jumpy = c.sp === DEER && c.st === S.IN_RESTROOM;
      if (c.on) { if (c.secluded <= 0) { relax(this, c); this.returnToSeat(c); } return; } // sits there with closed eyes
      if (jumpy) c.look += dt;
      if (!c.mv && spot && !car) { // the back to the room, unless something odd is going on. Jumpy guests check behind them now and then
        const back = jumpy && c.look % GLANCE_EVERY > GLANCE_EVERY - GLANCE ? Math.PI + Math.sin((c.look % GLANCE_EVERY) * 4) * 0.5 : 0;
        c.r = lerpAngle(c.r, odd ? Math.atan2(odd.x - c.x, odd.z - c.z) : Math.atan2(spot.fx, spot.fz) + back, Math.min(1, dt * 7));
        c.fx = Math.sin(c.r);
        c.fz = Math.cos(c.r);
      }
      if (c.st === S.IN_RESTROOM && c.at === 0 && !c.mv && !hold && c.secluded < RINSE) {
        this.sfx('flush');
        if (c.rude || c.id % 7 === 0) { this.popup(c, 1.7, 'NO TIME TO WASH HANDS!', '#C9E265'); c.secluded = 0; } else { c.at = 1; c.mv = true; this.walk(c, this.map.restroom.spots[1]); }
      }
      if (c.secluded <= 0) this.returnToSeat(c);
    } else if (c.st === S.LOOKING && !car) {
      c.look -= dt;
      c.r = Math.sin(c.look * 2.6) * 1.9;
      c.fx = Math.sin(c.r);
      c.fz = Math.cos(c.r);
      if (c.look <= 0) {
        this.addSusp(5);
        this.popup(c, 1.6, 'WHERE DID THEY GO? +5%', '#FF9B3D');
        this.returnToSeat(c);
      }
    }

    const { restroom, rooms } = this.map;
    if (this.wet > 0 && (c.st === S.GOING_RESTROOM || ((c.st === S.SEARCHING || c.st === S.CHECKING) && c.where === 'restroom')) && !inside(rooms.restroom, c) && dist(c, restroom.door) < 1.75) {
      this.returnToSeat(c);
      this.popup(c, 1.55, 'WET FLOOR!', GOLD);
      this.say(c, 'Wet floor!', GOLD);
      this.tried.add('sign');
    }

    if (c.st !== S.PANIC && c.st !== S.LEAVING && !c.wolf) {
      c.scan -= dt;
      if (c.scan <= 0) {
        c.scan = 0.25;
        this.scanEvidence(c);
        tattle(this, c);
        seesKnife(this, c);
      }
    }
  }

  /** The processor, while it is so loud that this guest turns their head. */
  loud(c) {
    const o = this.map.stations[this.map.station('processor')];
    return this.noise > 0 && dist(c, o) < NOISE_R ? o : null;
  }

  standUp(c) {
    if (c.st === S.SEATED) Object.assign(c, this.approach(c));
    getOff(this, c);
    c.y = 0;
    c.sat = 0;
    c.eat = 0;
    c.hurry = false;
  }

  badge(c) {
    if (c.served) this.say(c, 'YUM!', GREEN);
    else if (c.blank) this.say(c, 'Eats anything!', GOLD);
    else this.say(c, `Wants: ${RECIPES[c.dish].name}`, GOLD);
  }

  arrived(c) {
    switch (c.st) {
      case S.ENTERING:
        c.st = S.SEATED;
        c.sat = 0;
        { const q = this.chairOf(c); Object.assign(c, { x: q.x, z: q.z, y: SEAT_Y, fx: q.fx, fz: 0, r: Math.atan2(q.fx, 0), v: 0 }); }
        this.badge(c);
        break;
      case S.GOING_RESTROOM:
      case S.GOING_SMOKING: {
        if (RIDES[c.where]) { if (!sitDown(this, c)) { this.popup(c, 1.9, 'NOT FREE? WHAT A PITY!', GOLD); this.returnToSeat(c); } break; }
        const { fx, fz } = this.map[c.where].spots[c.at];
        if (c.where === 'restroom' && c.at) this.sfx('splash');
        Object.assign(c, { st: c.st === S.GOING_SMOKING ? S.IN_SMOKING : S.IN_RESTROOM, secluded: this.lesson === 'sign' ? 1.5 : c.hurry || this.wanted() >= 0 ? this.rand(10, 14) : this.rand(4.5, 7), fx, fz, r: Math.atan2(fx, fz), v: 0, hurry: false });
        break;
      }
      case S.IN_RESTROOM: // from the urinal to the sink
        c.v = 0;
        this.sfx('splash');
        break;
      case S.SEARCHING:
        c.st = S.LOOKING;
        c.look = SEARCH_TIME;
        this.say(c, 'Hello...?', GOLD);
        this.sfx('sign');
        break;
      case S.CHECKING: // see mindful()
        c.v = 0;
        break;
      case S.LEAVING:
        this.removeCustomer(c);
        break;
      case S.PANIC:
        this.removeCustomer(c);
        this.tally.escaped++;
        if (c.called) { this.popup(this.map.entrance, 1.5, 'THE CHICKEN GOT AWAY!', RED); break; } // the police are here because of him, he costs no more than that
        this.floor = Math.min(MAX_FLOOR, this.floor + 15);
        this.addSusp(this.cfg.escape);
        this.sfx('alert');
        this.popup(this.map.entrance, 1.5, `WITNESS ESCAPED! FLOOR ${this.floor}%!`, RED);
        callPolice(this, 'THE WITNESS CALLED THE POLICE!');
        break;
    }
  }

  /** Everyone at, or on the way to, the restroom ('restroom'), the smoking spot ('smoke') or a ride. */
  crowd(place) { return this.customers.filter((c) => c.where === place && ON_BREAK.includes(c.st)); }

  /** Whoever is in the restroom, or on the way there, has it for themselves: there is one urinal, one sink and one door. `c` does not count. */
  taken(c = null) {
    const room = this.map.rooms.restroom;
    return this.customers.find((o) => o !== c && (inside(room, o) || (o.where === 'restroom' && (ON_BREAK.includes(o.st) || AWAY.includes(o.st)))));
  }

  /** `place`: 'restroom', 'smoke' or a ride. Also true for smoking and false for the restroom. */
  goBreak(c, place, label, col) {
    if (typeof place !== 'string') place = place ? 'smoke' : 'restroom';
    const { spots } = this.map[place], out = place !== 'restroom';
    c.at = out ? Math.min(this.crowd(place).length, spots.length - 1) : SPECIES[c.sp].he ? 0 : 1;
    this.standUp(c);
    c.st = out ? S.GOING_SMOKING : S.GOING_RESTROOM;
    c.where = place;
    c.urge = false;
    c.ring = 0; // whoever has a phone uses it now
    this.walk(c, spots[c.at]);
    c.smokeNext = !out && this.map.outing;
    this.say(c, label, col);
  }

  /** Would `c` sit down on this ride? Nobody goes twice to one that has already taken something from them, and nobody becomes the dish they wait for themselves. */
  fancies(c, ride) { return !c.cut?.includes(ride) && (c.served || RECIPES[c.dish]?.ride !== ride); }

  /** Where `c` can go besides the restroom right now: outside to smoke, or to one of the rides. */
  outside(c) {
    const { map } = this;
    if (!map.rides.length) return map.smoke && !this.crowd('smoke').length ? 'smoke' : '';
    const free = map.rides.filter((k) => rideFree(this, k) && this.fancies(c, k));
    return free.length ? free[Math.floor(this.rng() * free.length)] : '';
  }
  /** One guest at a time per place, so waiting in the right spot pays off. */
  startBreak(c) {
    const shut = this.wet > 0 || !!this.taken(c), out = this.outside(c);
    if (shut && !out) return false;
    if (!out || (!c.smokeNext && !shut)) this.goBreak(c, 'restroom', breakLabel('restroom'), SKY);
    else this.goBreak(c, out, breakLabel(out), PINK);
    return true;
  }

  forceBreak(c, smoke) {
    if (c.served || c.wolf || c.st === S.PANIC || c.st === S.LEAVING) return false;
    if (smoke) this.goBreak(c, true, 'Radio! Outside!', PINK);
    else if (this.taken(c)) { // crosses their legs and waits for the door
      c.urge = true;
      this.popup(c, 2.2, 'OCCUPIED?! HURRY UP IN THERE!', GOLD);
      return true;
    } else this.goBreak(c, false, 'URGENT RESTROOM!!', '#FF6B6B');
    c.hurry = true;
    return true;
  }

  returnToSeat(c) {
    c.spell = false;
    if (c.table < 0) return this.startLeaving(c); // already ate, the chair is free for somebody else
    getOff(this, c);
    this.walk(c, this.approach(c));
    c.st = S.ENTERING;
    this.badge(c);
  }

  /** Full and happy. Some freshen up before they go home. */
  finishMeal(c) {
    const quiet = !this.customers.some((x) => ON_BREAK.includes(x.st));
    c.pair = 0;
    if (this.lesson || c.wolf || !quiet || this.rng() > 0.4 || !this.startBreak(c)) this.startLeaving(c);
    c.table = -1; // the chair is free: somebody else may have been waiting for it
    this.spawnTimer = Math.max(this.spawnTimer, 0.8);
  }

  // ---------------------------------------------------------------- couples and rude guests
  /** Couples wait for each other. When one stays away too long the other goes to look, once. */
  minePair(c, dt) {
    const mate = this.customers.find((x) => x.id === c.pair);
    if (c.served || mate?.served || mate?.st === S.PANIC || mate?.st === S.LEAVING) { c.pair = 0; return; }
    if (mate) c.whereMate = mate.where;
    const away = !mate || (mate.st !== S.SEATED && mate.st !== S.ENTERING);
    if (!away) { c.alone = 0; return; }
    if (c.st !== S.SEATED) return;
    if (!mate && c.searched) { c.pair = 0; return; } // gave up
    c.alone += dt;
    if (c.alone < DATE_WAIT || c.searched || !c.whereMate || (c.whereMate === 'restroom' && this.taken(c))) return;
    c.alone = 0;
    c.searched = true;
    this.standUp(c);
    c.st = S.SEARCHING;
    c.where = c.whereMate;
    this.walk(c, this.map[c.where].mid);
    this.say(c, 'Where is my date?', GOLD);
    this.sfx('sign');
  }

  /** Spit is gross but no evidence: it only slows chefs down. */
  spitOut(c) {
    c.spit = this.rand(12, 15);
    if (this.splats.length >= MAX_SPIT) return;
    const from = this.approach(c);
    for (let i = 0; i < 10; i++) {
      const a = this.rng() * Math.PI * 2, d = this.rand(0.5, 1.7), q = { x: from.x + Math.cos(a) * d, z: from.z + Math.sin(a) * d };
      if (!inside(this.map.rooms.dining, q) || !this.map.guests.free(q.x, q.z, 0.4) || this.map.wallBetween(from.x, from.z, q.x, q.z)) continue;
      this.splats.push({ id: this.nextId++, x: q.x, z: q.z });
      this.events.push({ t: 'z', x0: r2(c.x), z0: r2(c.z), x: r2(q.x), z: r2(q.z) });
      this.sfx('spit');
      return;
    }
  }

  /** Shovers knock over a chef who stands in their way, once per trip. Coming from behind is safe. */
  tryShove(c) {
    for (const p of this.players.values()) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
      if (p.down > 0 || d > 0.95 || d < 1e-3 || (dx * c.fx + dz * c.fz) / d < 0.5) continue;
      c.shoved = true;
      Object.assign(p, { down: DOWN_TIME, charge: 0, aim: 0, work: -1 });
      if (p.held) this.dropHeld(p); // a dragged body stays in hand
      p.x += (dx / d) * 0.35;
      p.z += (dz / d) * 0.35;
      this.map.collide(p, CHEF_R);
      this.sfx('shove');
      this.popup(p, 1.6, 'SHOVED!', '#FF9B3D');
      return;
    }
  }

  // ---------------------------------------------------------------- leaving and witnesses
  startLeaving(c) {
    this.standUp(c);
    c.st = S.LEAVING;
    c.table = -1;
    this.walk(c, this.map.entrance);
    this.say(c, c.blank ? 'Byeeee...' : 'Bye!', '#FFFFFF');
  }

  panic(c, reason) {
    if (c.st === S.PANIC) return;
    this.standUp(c);
    c.st = S.PANIC;
    c.table = -1;
    c.shock = SHOCK_TIME;
    if (c.sp === CHICK && this.cfg.police && !this.raid && !this.lesson) c.dial = DIAL_TIME;
    this.tally.panics++;
    breakStreak(this, c);
    this.walk(c, this.map.entrance);
    this.say(c, `! ${reason}`, RED);
  }

  canSee(c, p) {
    if (c.st === S.LEAVING) return false;
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
    if (c.stun > 0 || c.wolf || d >= SPECIES[c.sp].vision * sightOf(this, c) || (this.clouds.length && hazy(this, c, p))) return false;
    if (d > 0.35 && (dx * c.fx + dz * c.fz) / d < Math.cos(VISION_HALF_ANGLE)) return false;
    return !this.map.wallBetween(c.x, c.z, p.x, p.z);
  }

  /** Four looks a second. A glimpse only makes a guest wonder; they panic once it stays in view (cfg.notice). */
  scanEvidence(c) {
    const body = this.bodies.find((b) => !b.hidden && !b.cart && !(b.fancy > 0) && this.canSee(c, b)), goo = !body && this.goos.find((g) => this.canSee(c, g));
    const what = body || goo || this.items.find((i) => isEvidence(i.k) && this.canSee(c, i));
    if (!what) {
      const was = c.notice;
      c.notice = Math.max(0, c.notice - 0.25);
      if (was > 0 && !c.notice) wonder(this, c);
      return;
    }
    if (!c.notice) this.sfx('huh');
    c.notice += 0.25;
    glimpse(this, c, what);
    if (c.notice < this.cfg.notice) return;
    this.panic(c, body ? 'SAW A BODY!!' : goo ? 'SPOTTED GOO!' : 'EVIDENCE!');
    if (body) {
      this.addSusp(15);
      this.popup(c, 1.85, 'SAW A BODY!!', RED);
    }
    this.sfx('alert');
  }

  /** Anyone who sees what happened at `c` panics. */
  witness(c) {
    const seen = this.customers.filter((w) => w !== c && w.st !== S.PANIC && this.canSee(w, c));
    if (!seen.length) return false;
    for (const w of seen) this.panic(w, 'SAW YOU!');
    this.addSusp(18);
    this.sfx('alert');
    this.popup(c, 1.5, 'WITNESSED!', RED);
    return true;
  }

  // ---------------------------------------------------------------- chef actions
  interact(p) {
    if (p.lift) return this.letGo(p);
    if (p.drag) return this.interactDragging(p);

    const held = p.held;
    if (held) {
      const dish = dishOf(held.k), hungry = (c) => !c.served && c.st === S.SEATED;
      const diner = (dish && (this.nearest(this.customers, p, 2.05, (c) => hungry(c) && !c.blank && (c.dish === dish || c.wolf || dish === 'special')) || this.nearest(this.customers, p, 2.05, (c) => hungry(c) && c.blank))) || this.nearest(this.customers, p, 2.05, hungry);
      if (diner && held.k === K.SODA) {
        if (diner.wolf || diner.urge) { this.sfx('sign'); return this.popup(diner, 1.8, diner.urge ? 'NO MORE! I AM WAITING FOR THE DOOR!' : 'IT WANTS FOOD, NOT SODA!', GOLD); }
        p.held = null;
        this.forceBreak(diner, false);
        this.tally.sodas++;
        this.tried.add('soda');
        this.sfx('soda');
        return this.popup(diner, 1.6, 'FIZZY SODA! -> RESTROOM!', '#FF6B6B');
      }
      if (diner && dish) return this.serve(p, diner, dish);
      if (diner && !isGadget(held.k)) {
        this.sfx('sign');
        return this.popup(diner, 1.65, held.k === K.CASE ? 'BURN IT, OR CUT IT OPEN ON A BOARD!' : isEvidence(held.k) || held.k === K.BURNT ? 'BURN IT IN THE INCINERATOR!' : isPlate(held.k) ? 'THIS PLATE IS NOT FINISHED!' : 'PUT IT ON A PLATE FIRST!', GOLD);
      }
    }

    const { station, hand: pick } = reachFor(p, this.map, this), st = this.stations[station];
    if (st && this.useStation(p, st)) return;
    if (p.held) return this.dropHeld(p);
    if (!pick) {
      const guest = chatTarget(p, this.map, this);
      return guest ? chat(this, p, guest) : undefined;
    }
    const o = pick.o;
    switch (pick.kind) {
      case 'duck':
        this.duck = null;
        this.tally.duck = 1;
        this.sfx('quack');
        return this.popup(p, 1.7, 'QUACK! THE GOLDEN DUCK!', GOLD);
      case 'open':
        if (this.lesson && this.lesson !== 'open') { this.sfx('sign'); return this.popup(o, 1.8, 'MAKE A SALAD FIRST!', GOLD); }
        return this.openShop();
      case 'sign':
        this.wet = WET_SIGN_DURATION;
        this.sfx('sign');
        return this.popup(p, 1.5, 'RESTROOM BLOCKED (9s)!', GOLD);
      case 'radio':
        if (this.radio > 0) {
          this.radio = 0;
          this.sfx('sign');
          return this.popup(p, 1.5, 'RADIO OFF', GREY);
        }
        this.radio = RADIO_DURATION;
        this.sfx('radio');
        for (const c of this.customers) if (c.sp === BOAR && c.st === S.SEATED && this.forceBreak(c, true)) { this.tried.add('radio'); this.tally.radio++; }
        return this.popup(p, 1.5, 'RADIO ON! BOARS GO OUTSIDE!', SKY);
      case 'hide': {
        const h = this.hides[pick.i], b = h.body;
        h.body = null;
        b.hidden = false;
        this.grabBody(p, b);
        this.sfx('hide');
        return this.popup(h, 1.5, 'RETRIEVED BODY!', ORANGE);
      }
      case 'body':
        if (o.by) return this.liftBody(p, o);
        this.grabBody(p, o);
        return p.bot || this.popup(p, 1.5, o.cart ? 'ROOM SERVICE!' : 'DRAGGING! (SLOW)', o.cart ? GOLD : ORANGE);
      default:
        this.items = this.items.filter((x) => x !== o);
        p.held = o;
    }
  }

  interactDragging(p) {
    const { station, put } = reachFor(p, this.map, this), st = this.stations[station];
    if (st?.ride) return strap(this, p, st);
    if (st && st.kind === 'processor') {
      if (!accepts(st, p.drag.sp)) return this.popup(st, 1.5, st.proc >= 0 ? 'STILL BUSY!' : 'TAKE THE OTHER MEAT OUT FIRST!', '#FF5A4E');
      const b = p.drag, loud = this.gear.includes('turbo');
      st.proc = b.sp;
      st.prog = 0;
      this.bodies = this.bodies.filter((x) => x !== b);
      p.drag = null;
      if (b.cart) this.tally.cart++;
      this.uncover(b);
      if (loud) this.noise = NOISE_TIME;
      this.sfx(loud ? 'turbo' : 'grind');
      return this.popup(st, 1.5, loud ? 'VROOOM!' : 'PROCESSING...', '#FF9B3D');
    }
    if (st && st.kind === 'hook') {
      if (st.body || st.item) return this.popup(st, 1.9, st.body ? 'THIS HOOK IS TAKEN!' : 'EMPTY THE BASKET FIRST!', '#FF5A4E');
      const b = p.drag;
      p.drag = null;
      this.uncover(b);
      Object.assign(st, { body: b, prog: 0 });
      Object.assign(b, { by: 0, help: 0, hidden: true, hung: true, x: st.x, z: st.z });
      this.tally.hung++;
      this.tried.add('hang');
      this.sfx('hang');
      return this.popup(st, 1.95, b.flat ? 'BACK ON THE HOOK!' : 'NOBODY GETS OFF THIS HOOK!', SKY);
    }
    const b = p.drag;
    if (!put) return this.dropBody(p);
    const { o } = put;
    if (put.kind === 'cart') {
      b.cart = true;
      this.startClock(b);
      this.placeDragged(p);
      this.tried.add('cart');
      this.sfx('hide');
      return this.popup(o, 1.5, 'NOBODY SEES A THING!', SKY);
    }
    if (put.kind === 'chute') {
      if (this.chute) return this.popup(o, 1.5, 'SOMEBODY IS STILL SLIDING!', '#FF5A4E');
      this.chute = { body: b, left: CHUTE_TIME, out: o.out, well: put.i };
      Object.assign(b, { by: 0, hidden: true, x: o.out.x, z: o.out.z });
      p.drag = null;
      this.uncover(b);
      this.tally.chute++;
      this.tried.add('chute');
      this.sfx('chute');
      return this.popup(o, 1.5, 'WHEEE!', SKY);
    }
    const spot = this.hides[put.i];
    if (spot.body) return this.popup(spot, 1.5, 'SPOT FULL!', '#FF5A4E');
    p.drag = null;
    Object.assign(b, { by: 0, hidden: true, x: spot.x, z: spot.z });
    this.uncover(b);
    this.startClock(b);
    spot.body = b;
    this.sfx('hide');
    this.popup(spot, 1.5, 'BODY HIDDEN!', SKY);
  }
  /** A body that is out of sight for the first time will wake up after a while. Not after a ride. */
  startClock(b) { if (!b.wakeMax && !b.flat && !b.cut) b.wake = b.wakeMax = this.rand(25, 30) + (this.gear.includes('pillow') ? LONGER_NAP : 0); }

  /** Put one more part on a plate. */
  addPart(plate, part, at) {
    if (!fits(plate.k - PLATE, part, this.cfg.menu)) {
      this.sfx('sign');
      this.popup(at, 1.55, (plate.k - PLATE) & part ? 'ALREADY ON THE PLATE!' : 'NOT ON THE MENU LIKE THAT!', GOLD);
      return false;
    }
    plate.k += part;
    const dish = dishOf(plate.k), more = [...this.cfg.menu].some((id) => RECIPES[id].parts !== plate.k - PLATE && (RECIPES[id].parts & (plate.k - PLATE)) === plate.k - PLATE);
    this.sfx(dish ? 'serve' : 'plate');
    if (dish) this.popup(at, 1.55, `${RECIPES[dish].name.toUpperCase()}${more ? '' : '!'}`, GREEN);
    return true;
  }
  takeOff(st) {
    const it = st.item;
    st.item = st.more > 0 ? this.makeItem(it.k) : null; // a big catch comes out one piece at a time
    st.more = Math.max(0, st.more - 1);
    if (st.proc < 0) st.prog = 0;
    if (st.ride && !st.item) emptied(this, st);
    return it;
  }

  /** Returns true when the station handled the key press. */
  useStation(p, st) {
    const held = p.held, k = held ? held.k : -1, bin = BINS[st.kind], nope = (msg) => { this.sfx('sign'); this.popup(st, 1.55, msg, GOLD); return true; };
    if (st.kind === 'soda' && !held) {
      if (this.soda <= 0) { this.popup(st, 1.45, 'OUT OF SODA!', GREY); return true; }
      this.soda--;
      p.held = this.makeItem(K.SODA);
      this.sfx('soda');
      this.popup(st, 1.45, 'CHILI SODA! SERVE TO LURE!', '#FF6B6B');
      return true;
    }
    // A plate in hand can collect finished food anywhere.
    if (held && isPlate(k) && st.kind !== 'plate') {
      const part = bin !== undefined ? partOf(bin) : st.item ? partOf(st.item.k) : 0;
      if (part) { if (this.addPart(held, part, st) && bin === undefined) this.takeOff(st); return true; }
    }
    if (bin !== undefined) {
      if (held && k !== bin) return nope(isPlate(k) ? 'CHOP IT FIRST!' : 'HANDS FULL!');
      p.held = held ? null : this.makeItem(bin);
      this.sfx('pick');
      return true;
    }
    if (st.kind === 'plate') {
      const part = held ? partOf(k) : 0;
      if (part && !st.item) {
        if (!fits(0, part, this.cfg.menu)) return nope('NOT ON THE MENU!');
        st.item = this.makeItem(PLATE);
        this.addPart(st.item, part, st);
        p.held = null;
        return true;
      }
      if (part) { if (isPlate(st.item.k) && this.addPart(st.item, part, st)) p.held = null; return true; }
      if (held && isPlate(k) && !st.item) { st.item = held; p.held = null; this.sfx('plate'); return true; }
      if (held) return nope(isPlate(k) ? 'COUNTER FULL!' : isChoppable(k) && !isEvidence(k) ? 'CHOP IT FIRST!' : isCutMeat(k) ? 'GRILL IT FIRST!' : 'ONLY FOOD GOES HERE!');
    }
    if (st.kind === 'hook') {
      if (held) return nope('EMPTY HANDS FIRST!');
      if (!st.item && !st.body) return nope('HANG SOMEBODY HERE!');
      if (!st.item && !st.body.flat) { p.work = this.stations.indexOf(st); return true; } // the pointed knife: it goes on for as long as the chef stands there
      if (!st.item) {
        const b = st.body;
        st.body = null;
        Object.assign(b, { hidden: false, hung: false });
        this.grabBody(p, b);
        this.sfx('hide');
        this.popup(st, 1.6, 'NOTHING BUT SKIN!', GOLD);
        return true;
      }
    }
    if (st.ride && !st.item) {
      if (st.body) return nope('NOT DONE YET!');
      if (held) return nope('EMPTY HANDS FIRST!');
      return pull(this, p, st) || nope('NOBODY SITS HERE! WAIT FOR A GUEST');
    }
    if (st.kind === 'incinerator' && held && (isEvidence(k) || k === K.BURNT)) {
      p.held = null;
      if (k === K.RADIO) {
        this.burned++;
        this.beeper = null;
        this.popup(st, 1.35, 'RADIO SILENCED!', GREEN);
      } else if (isEvidence(k)) {
        this.burned++;
        this.addSusp(-10);
        this.popup(st, 1.35, 'EVIDENCE DESTROYED!', GREEN);
      } else this.popup(st, 1.35, 'BURNT TRASH!', '#FF9B3D');
      this.sfx('burn');
      return true;
    }
    if (st.kind === 'incinerator' && held && k !== K.SODA && !isGadget(k)) { // a plate nobody wants any more
      p.held = null;
      this.sfx('burn');
      this.popup(st, 1.35, 'THROWN AWAY!', '#FF9B3D');
      return true;
    }
    if (st.kind === 'chop') {
      if (held && isChoppable(k) && !st.item) {
        Object.assign(st, { item: held, prog: 0 });
        p.held = null;
        p.work = this.stations.indexOf(st); // starts right away and goes on for as long as the chef stands there
        return true;
      }
      if (!held && st.item && isChoppable(st.item.k)) { p.work = this.stations.indexOf(st); return true; }
    }
    if (st.kind === 'grill' && held && isCutMeat(k) && !st.item) {
      st.item = held;
      st.prog = 0;
      p.held = null;
      this.sfx('sizzle');
      return true;
    }
    if (st.kind === 'grill' && !held && st.item && isCutMeat(st.item.k)) return nope('STILL COOKING!');
    if (!held && st.item) {
      p.held = this.takeOff(st);
      this.sfx('pick');
      return true;
    }
    if (held) {
      let msg = 'HANDS FULL! [Q] THROWS IT';
      if (st.kind === 'grill' && isRawMeat(k)) msg = 'CHOP IT ON THE BOARD FIRST!';
      else if (st.kind === 'grill' && (isRawVeg(k) || (k >= K.CUT_LETTUCE && k <= K.CUT_CARROT))) msg = 'SALAD IS SERVED COLD!';
      else if (st.kind === 'grill' && st.item) msg = 'GRILL FULL!';
      else if (st.kind === 'chop' && st.item) msg = 'BOARD FULL! EMPTY YOUR HANDS';
      else if (st.kind === 'chop') msg = 'NOTHING TO CHOP';
      else if (st.kind === 'processor') msg = 'DRAG KO BODY HERE!';
      else if (st.kind === 'incinerator') msg = isGadget(k) ? 'FAR TOO GOOD TO BURN!' : 'SERVE THE SODA TO A GUEST!';
      return nope(msg);
    }
    return false;
  }

  /** Chopping goes on while the chef stays at the board. Walking off keeps what is done so far. */
  chopOn(p, dt) {
    const st = this.stations[p.work];
    if (st?.kind === 'hook') return this.gutOn(p, st, dt);
    if (st?.ride) { if (p.mv || !st.body || st.done) p.work = -1; return; } // it runs by itself, see rides.js
    if (p.mv || p.held || p.drag || p.charge > 0 || !st?.item || !isChoppable(st.item.k)) { p.work = -1; return; }
    const need = chopTime(st.item.k, this.gear), was = Math.floor(st.prog / 0.22);
    p.r = lerpAngle(p.r, Math.atan2(st.x - p.x, st.z - p.z), Math.min(1, dt * 14));
    st.prog += dt;
    if (Math.floor(st.prog / 0.22) !== was) this.sfx('chop');
    if (st.prog < need) return;
    p.work = -1;
    if (st.item.k === K.CASE) return takeover(this, st);
    st.item.k = chopped(st.item.k);
    st.prog = 0;
    this.popup(st, 1.35, 'CHOPPED!', GOLD);
  }

  /** The pointed knife opens the belly of whoever hangs there, then the chef pulls out what they are stuffed with. A step aside only pauses it. */
  gutOn(p, st, dt) {
    if (p.mv || p.held || p.drag || p.charge > 0 || !st.body || st.body.flat || st.item) { p.work = -1; return; }
    const all = gutTime(this.gear), tugs = () => Math.floor((st.prog - CUT * all) / TUG), was = tugs(), { sp } = st.body;
    p.r = lerpAngle(p.r, Math.atan2(st.x + st.bodyX - p.x, st.z - p.z), Math.min(1, dt * 14));
    if (!st.prog) this.sfx('slice');
    st.prog += dt;
    if (tugs() !== was && tugs() >= 0) this.sfx('tug');
    if (st.prog < all) return;
    const { fill } = SPECIES[sp], eggs = fill === null;
    st.item = eggs ? null : this.makeItem(fill);
    st.prog = 0;
    st.body.flat = true;
    Object.assign(st.body, { wake: Infinity, wakeMax: 0 });
    p.work = -1;
    this.tried.add('unzip');
    this.tally[sp === COP ? 'donuts' : 'links']++;
    this.sfx('gutted');
    if (eggs) { this.cash += EGG_PAY; this.sfx('buy'); }
    this.popup(st, 1.95, eggs ? `SPLORCH! GOLDEN EGGS! +$${EGG_PAY}` : `SPLORCH! ${sp === COP ? 'DONUTS' : sp === OCTO ? 'INK NOODLES' : 'SAUSAGES'}!`, GOLD);
  }

  /** Guests only take what they ordered. The Officer Special is the one dish nobody can say no to, and the Howler eats anything. So does whoever has no brain to complain with. */
  serve(p, c, dish) {
    const { price } = RECIPES[dish], wild = dish === 'special';
    if (c.dish !== dish && !wild && !c.wolf && !c.blank) return this.refuse(c, dish);
    p.held = null;
    if (c.blank) c.dish = dish; // that is what they are eating now
    if (c.blank && dish === 'thought') { this.tally.brainy++; this.popup(c, 2.2, 'THAT FILLS THE GAP!', PINK); }
    if (wild) this.tally.special++;
    if (c.wolf) return feed(this, c, dish);
    this.served++;
    this.tried.add(dish);
    c.served = 1;
    c.urge = false;
    c.sat = 0;
    this.keepUp(c.left / c.max);
    const date = c.date && this.customers.find((x) => x.id === c.date);
    if (c.sweet) this.tally.couples++; // their date got what they wanted, and now they do too
    else if (date) date.sweet = true;
    const pay = payFor(this, c, price + (wild ? 0 : c.left / c.max > 0.4 ? 20 : 5));
    this.cash += pay;
    c.eat = this.rand(5, 7);
    this.say(c, 'YUM! ★', GREEN);
    this.sfx('serve');
    this.popup(c, 1.5, `+$${pay} SERVED!`, GREEN);
  }
  /** The wrong plate stays in the chef's hands. Offering it costs the guest some patience. */
  refuse(c, dish) {
    if (c.refused !== dish) { this.tally.wrong++; c.left = Math.max(1, c.left - REFUSED); }
    c.refused = dish;
    c.no = 0.9; // shakes the head
    this.sfx('nope');
    this.popup(c, 1.7, `NO! I ORDERED ${/^[AEIOU]/.test(RECIPES[c.dish].name) ? 'AN' : 'A'} ${RECIPES[c.dish].name.toUpperCase()}!`, ORANGE);
  }

  grabBody(p, b) {
    p.drag = b;
    b.by = p.id;
    this.placeDragged(p);
    if (this.lesson === 'hide' && this.customers.length < 1) { // somebody walks in at the worst moment
      this.star = this.spawnCustomer(BOAR, this.freeTable()).id;
      this.popup(this.map.entrance, 1.5, 'SOMEBODY IS COMING!', ORANGE);
    }
  }

  dropBody(p) {
    const b = p.drag;
    p.drag = null;
    Object.assign(b, { by: 0, help: 0, r: p.r }, b.cart ? cartSpot(p, this.map) : this.land(p, { x: p.x - p.fx * 0.45, z: p.z - p.fz * 0.45 }, 0.12));
  }

  // ---------------------------------------------------------------- two chefs, one body
  /** The second chef takes the other end: together they walk at full speed. */
  liftBody(p, b) {
    p.lift = b;
    p.charge = 0;
    b.help = p.id;
    this.tally.team++;
    this.sfx('pick');
    this.popup(b, 1.5, 'TEAMWORK! FULL SPEED!', GREEN);
  }
  letGo(p) {
    if (!p.lift) return;
    if (p.lift.help === p.id) p.lift.help = 0;
    p.lift = null;
  }
  /** The body hangs between the two, and the helper is pulled along when they fall behind. */
  carryTogether() {
    for (const p of this.players.values()) {
      const b = p.lift, a = b && this.players.get(b.by);
      if (!b) continue;
      const d = a ? dist(a, p) : 0;
      if (a?.drag !== b || b.cart || b.hidden || p.down > 0 || a.down > 0 || d > LIFT_GAP * 2 + LIFT_MAX || this.map.wallBetween(a.x, a.z, p.x, p.z) && d > LIFT_GAP * 2 + 0.6) { this.letGo(p); continue; }
      const dx = (p.x - a.x) / (d || 1), dz = (p.z - a.z) / (d || 1), over = d - LIFT_GAP * 2;
      if (over > 0) {
        p.x -= dx * Math.min(over, 6.5 * DT);
        p.z -= dz * Math.min(over, 6.5 * DT);
        this.map.collide(p, CHEF_R);
      }
      Object.assign(b, { x: a.x + dx * Math.min(LIFT_GAP, d / 2), z: a.z + dz * Math.min(LIFT_GAP, d / 2), r: Math.atan2(-dx, -dz) });
    }
  }

  dropHeld(p) {
    const it = p.held;
    p.held = null;
    Object.assign(it, this.land(p, { x: p.x + p.fx * 0.55, z: p.z + p.fz * 0.55 }, 0.12), { y: 0.05, fly: null });
    this.items.push(it);
  }

  /** Someone the knife could meet: on their feet and not just leaving. */
  prey(p, reach) {
    const { raid } = this;
    return this.nearest(raid?.cop ? [...this.customers, raid.cop] : this.customers, p, reach, (x) => x.st !== S.LEAVING && (x.st !== S.SEATED || ['blackout', 'parade'].includes(running(this.twist))) && !x.wolf && x.st !== 'leave');
  }

  /** The knife key goes down. Next to a target it raises the knife, next to a mess it mops. */
  knifeKey(p) {
    if (p.cd > 0 || p.drag || p.lift) { if (p.drag || p.lift) this.popup(p, 1.5, 'LET GO FIRST!', ORANGE); return; }
    if (!this.prey(p, STRIKE_REACH + 0.9) && this.tidy(p)) return;
    if (p.held) { this.sfx('sign'); return this.popup(p, 1.6, 'HANDS FULL!', GOLD); }
    p.charge = 0.001;
    p.work = -1;
    this.sfx('raise');
  }

  /** Snooze a waking body, mop goo or wipe up spit. Returns true when there was something to do. */
  tidy(p) {
    const done = (k) => { p.cd = 0.25; this.events.push({ t: 'w', id: p.id, k }); return true; };
    const waking = (b) => b && b.wakeMax && b.wake <= WAKE_WARNING, spot = this.nearest(this.hides, p, 1.95, (h) => waking(h.body)) || this.nearest(this.bodies, p, 1.5, (b) => !b.hidden && waking(b));
    if (!spot && shoo(this, p)) return done('mop');
    if (spot) {
      const b = spot.body || spot;
      if (b.snoozed) { this.popup(spot, 1.5, 'WON\'T WORK TWICE! MOVE IT!', RED); return done('snooze'); }
      b.snoozed = true;
      b.wake += SNOOZE_TIME;
      this.sfx('bonk');
      this.popup(spot, 1.5, `SNOOZE! +${SNOOZE_TIME}s`, GOLD);
      return done('snooze');
    }
    const g = this.nearest(this.goos, p, 1.6);
    if (g) {
      g.scrub = this.gear.includes('mop') ? 1 : Math.min(1, g.scrub + 0.55);
      this.sfx('mop');
      if (g.scrub >= 1) this.goos = this.goos.filter((x) => x !== g);
      this.popup(g, 0.9, g.scrub >= 1 ? 'SPARKLING CLEAN!' : 'SCRUB!', SKY);
      return done('mop');
    }
    const spit = this.nearest(this.splats, p, 1.3);
    if (spit) {
      this.splats = this.splats.filter((x) => x !== spit);
      this.tried.add('wipe');
      this.sfx('mop');
      this.popup(spit, 0.9, 'WIPED!', SKY);
      return done('mop');
    }
    return false;
  }

  /** The raised knife comes down, flat side first. */
  strike(p) {
    p.charge = 0;
    p.cd = 0.3;
    this.events.push({ t: 'w', id: p.id, k: 'strike' });
    const c = this.prey(p, STRIKE_REACH);
    if (!c) {
      const seated = this.nearest(this.customers, p, 1.85, (x) => x.st === S.SEATED);
      this.sfx(seated ? 'sign' : 'whiff');
      if (seated) this.popup(seated, 1.65, seated.wolf ? 'FAR TOO STRONG! FEED IT!' : 'TOO PUBLIC! WAIT UNTIL THEY ARE ALONE', GOLD);
      return;
    }
    p.r = Math.atan2(c.x - p.x, c.z - p.z);
    if (c === this.raid?.cop) return strikeCop(this, p, c);
    this.removeCustomer(c);
    leaveGap(this, c, c.table);
    if (c.st === S.SEATED) { Object.assign(c, this.approach(c)); this.tally[running(this.twist) === 'parade' ? 'parade' : 'dark']++; } // only in a blackout, or while everybody stares at the clowns
    getOff(this, c);
    this.knockOut(c);
  }

  /** What counts for everybody who does not come back, however it happened. */
  lose(c) {
    this.bonks++;
    this.tally.gone[c.sp]++;
    if (c.rude) this.tally.rude++;
    if (this.twist?.boom > 0) this.tally.storm++;
    if (running(this.twist) === 'fireworks') this.tally.rocket++;
    if (c.pair) this.tally.date++;
    this.breakTimer = Math.max(this.breakTimer, this.cfg.lull); // time to clean up before the next visitor
    this.spawnTimer = Math.max(this.spawnTimer, 2.5);
    for (const w of this.customers) w.alone = Math.min(w.alone, DATE_WAIT - this.cfg.lull); // even one who misses a date
  }
  newBody(c) {
    const b = { id: this.nextId++, sp: c.sp, x: c.x, z: c.z, r: 0, hidden: false, cart: false, by: 0, help: 0, wake: Infinity, wakeMax: 0, snoozed: false, ...(c.cut && { cut: c.cut }) };
    this.bodies.push(b);
    return b;
  }

  /** `c` goes down, whoever saw it panics, and there is a mess to clean up. */
  knockOut(c) {
    if (!this.witness(c)) this.popup(c, 1.5, 'KNOCKED OUT! DRAG THEM AWAY!', GOLD);
    this.sfx('bonk');
    this.events.push({ t: 'f', x: r2(c.x), z: r2(c.z) });
    this.lose(c);
    this.newBody(c);
    const { evidence, goo } = SPECIES[c.sp];
    if (evidence !== null) this.items.push(Object.assign(this.makeItem(evidence), this.land(c, { x: c.x + 0.42, z: c.z + 0.15 }, 0.12), { y: 0.05 }));
    for (const [dx, dz] of goo) {
      this.goos.push({ id: this.nextId++, sp: c.sp, ...this.land(c, { x: c.x + dx, z: c.z + dz }, 0.3), scrub: 0 });
    }
  }

  // ---------------------------------------------------------------- throwing, see toss.js
  /** Who the ring is drawn to, apart from chefs: whoever a hit would stop. */
  get foes() { const cop = this.raid?.cop; return [...this.customers.filter((c) => c.st === S.PANIC && c.stun <= 0), ...(cop?.helmet && cop.stun <= 0 ? [cop] : [])]; }
  /** What a chef holds goes to where the ring was. `power`: how long the key was held, 0 to 1. */
  toss(p, power) {
    const it = p.held, to = tossSpot(p, it.k, power, { map: this.map, chefs: this.players.values(), foes: this.foes, stations: this.stations, menu: this.cfg.menu, light: running(this.twist) === 'zero' });
    p.held = null;
    this.fling(p, it, to);
  }
  /** Something leaves a chef's hand or pocket in a high arc. Things from the pocket always go equally far. */
  fling(p, it, to = null) {
    this.events.push({ t: 'w', id: p.id, k: 'toss' });
    this.sfx('throw');
    to ??= { y: 0.06, station: -1, ...restSpot(this.map, p, ahead(this.map, p, this.map.toss * (running(this.twist) === 'zero' ? 1.7 : 1))) };
    it.fly = { t: 0, by: p.id, x0: p.x, y0: 0.9, z0: p.z, x1: to.x, y1: to.y, z1: to.z, ...flight(dist(p, to)), station: to.station, who: to.chef || to.foe || null };
    Object.assign(it, { x: p.x, y: 0.9, z: p.z });
    this.items.push(it);
  }
  /** One more tick in the air. It may meet a chef, a witness or an officer on the way. */
  flyOn(it, dt) {
    const f = it.fly, away = f.who ? dist(f.who, { x: f.x1, z: f.z1 }) : 0;
    if (away > 0.01 && (this.players.has(f.who.id) || this.foes.includes(f.who))) { // it follows whoever it was meant for a little
      const k = Math.min(1, (HOMING * dt) / away);
      f.x1 += (f.who.x - f.x1) * k;
      f.z1 += (f.who.z - f.z1) * k;
    }
    f.t = Math.min(1, f.t + dt / f.T);
    Object.assign(it, { x: f.x0 + (f.x1 - f.x0) * f.t, y: arcY(f.y0, f.y1, f.h, f.t), z: f.z0 + (f.z1 - f.z0) * f.t });
    const stop = () => { Object.assign(it, { fly: null, y: 0.05 }); landed(this, it); };
    if (!isGadget(it.k)) for (const q of this.players.values()) if (q.id !== f.by && it.y < HEAD && dist(q, it) < CATCH_R && this.hitChef(q, it)) return;
    const hit = this.nearest(this.customers, it, 0.7, (c) => c.st === S.PANIC && c.stun <= 0);
    if (hit) {
      hit.stun = STUN_TIME;
      this.tally.hits++;
      this.sfx('stun');
      this.popup(hit, 1.85, 'STUNNED! GET THEM!', GOLD);
      return stop();
    }
    if (this.raid?.cop && dist(it, this.raid.cop) < 0.75 && hitCop(this, this.raid.cop)) return stop();
    if (f.t < 1) return;
    if (f.station >= 0 && this.setDown(this.stations[f.station], it)) return;
    if (f.station >= 0 || f.who) Object.assign(it, restSpot(this.map, { x: f.x0, z: f.z0 }, it)); // somebody was faster, or stepped aside
    stop();
  }
  /** A throw comes down on a board, a grill or a counter. Returns false when there is no room for it any more. */
  setDown(st, it) {
    if (!takes(st.kind, st.item ? st.item.k : -1, it.k, this.cfg.menu)) return false;
    this.items = this.items.filter((x) => x !== it);
    it.fly = null;
    const part = st.kind === 'plate' && !isPlate(it.k) ? partOf(it.k) : 0;
    if (part) { st.item ??= this.makeItem(PLATE); this.addPart(st.item, part, st); } else {
      Object.assign(st, { item: it, prog: 0 });
      this.sfx(st.kind === 'grill' ? 'sizzle' : 'plate');
    }
    this.tried.add('toss');
    this.tally.shots++;
    this.popup(st, 1.95, 'NICE SHOT!', GOLD);
    return true;
  }
  /** Something flies into another chef: into their hands, onto their plate, or against their head. Returns false when it flies on. */
  hitChef(q, it) {
    if (q.down > 0 || q.daze > 0) return false;
    const how = catches(q, it.k, this.cfg.menu);
    if (!how && q.safe > 0) return false;
    if (how) {
      this.items = this.items.filter((x) => x !== it);
      it.fly = null;
      Object.assign(q, { charge: 0, work: -1 });
      if (how === 'plate') this.addPart(q.held, partOf(it.k), { x: q.x, z: q.z + 0.5 });
      else q.held = it;
      this.tried.add('toss');
      this.tally.catches++;
      this.sfx('catch');
      this.events.push({ t: 'w', id: q.id, k: 'catch' });
      this.popup(q, 1.95, how === 'plate' ? 'NICE CATCH!' : 'CAUGHT!', how === 'plate' ? GOLD : GREEN);
      return true;
    }
    if (!q.bot) Object.assign(q, { daze: DAZE_TIME, safe: DAZE_TIME + SAFE_TIME, charge: 0, aim: 0, work: -1 }); // whatever they carry stays with them
    const f = it.fly, d = Math.hypot(f.x1 - f.x0, f.z1 - f.z0) || 1;
    Object.assign(it, this.land(q, { x: q.x - ((f.x1 - f.x0) / d) * 0.5, z: q.z - ((f.z1 - f.z0) / d) * 0.5 }, 0.12), { fly: null, y: 0.05 });
    if (q.bot) { q.safe = SAFE_TIME; this.sfx('clang'); this.popup(q, 1.95, 'CLANG! HANDS WERE FULL!', ORANGE); return true; } // a head made of steel
    this.tally.ouch++;
    this.sfx('ouch');
    this.popup(q, 1.95, 'OUCH! HANDS WERE FULL!', ORANGE);
    return true;
  }

  // ---------------------------------------------------------------- snapshot
  /** Plain data for rendering and for the network. */
  snapshot() {
    return {
      tick: this.tick, state: this.state, level: this.level, time: r2(this.time), prep: r2(Math.max(0, this.prep)), cash: this.cash, score: Math.round(this.score), inspect: inspectorSnapshot(this),
      susp: r2(this.suspicion), floor: this.floor, served: this.served, bonks: this.bonks, burned: this.burned, why: this.why,
      stars: this.stars, won: this.won, lesson: this.lesson, step: this.lessons - this.queue.length, steps: this.lessons, ev: this.evidenceCount(),
      twist: this.twist && { id: this.twist.id, soon: r2(Math.max(0, this.twist.soon)), left: r2(this.twist.left), max: this.twist.max, who: this.twist.who, boom: r2(this.twist.boom || 0), ...(this.twist.id === 'ghost' && this.twist.soon <= 0 && { x: r3(this.twist.x), z: r3(this.twist.z), r: r3(this.twist.r) }) }, raccoon: raccoonSnapshot(this),
      streak: this.streak, duck: this.duck, dares: daresOf(this.cfg).map((d) => this.tally[d.key]),
      extras: this.extras, clouds: this.clouds.map((o) => ({ id: o.id, x: r2(o.x), z: r2(o.z), left: r2(o.left) })), toys: this.toys.map((o) => ({ id: o.id, x: r2(o.x), z: r2(o.z), left: r2(o.left) })), goTo: this.goTo,
      soda: this.soda, wet: r2(this.wet), radio: r2(this.radio), chute: this.chute ? r2(this.chute.left) : 0, well: this.chute?.well || 0, star: this.star, ...policeSnapshot(this),
      gear: this.gear, big: this.big, goals: this.goals, cart: this.cart, tally: this.state === 'win' || this.state === 'busted' ? this.tally : null,
      players: [...this.players.values()].map((p) => ({
        id: p.id, slot: p.slot, x: r3(p.x), z: r3(p.z), r: r3(p.r), fx: r3(p.fx), fz: r3(p.fz), mv: p.mv, down: r2(p.down),
        held: p.held ? [p.held.id, p.held.k] : null, drag: p.drag ? p.drag.id : 0, lift: p.lift ? p.lift.id : 0, charge: r2(p.charge), aim: r2(p.aim), daze: r2(p.daze), work: p.work, ready: p.ready, press: r2(p.press), slip: r2(p.slip), pocket: pocketOf(this, p), pick: picked(this, p),
        ...(p.bot && { bot: true, task: p.task, orders: this.orders }),
      })),
      customers: this.customers.map((c) => ({
        id: c.id, sp: c.sp, x: r3(c.x), y: c.y, z: r3(c.z), r: r3(c.r), st: c.st, mv: c.mv, table: c.table, seat: c.seat, dish: c.dish, meat: c.meat,
        left: Math.ceil(c.left), max: Math.ceil(c.max), eat: c.eat > 0, rude: c.rude, pair: c.pair, served: c.served, label: c.label, col: c.col, stun: c.stun > 0, see: r2(c.wolf ? 0 : sightOf(this, c)), vip: c.vip, wolf: c.wolf, more: c.wolf ? WOLF_PLATES - c.fed : 0, howl: c.wolf ? r2(c.howl) : 0, love: r2(Math.max(0, c.love)), chat: c.chat > 0, talked: c.talked, no: c.no > 0, slip: c.slip > 0, scared: c.fright > 0, at: c.at, urge: c.urge, wary: c.mind.left > 0, huh: c.st === S.PANIC ? 0 : r2(Math.min(1, c.notice / this.cfg.notice)), ...(c.on && { on: c.on }), ...((c.phone > 0 || c.dial > 0) && { phone: c.dial > 0 ? 2 : 1 }),
        ...(c.blank && { blank: true, cut: c.cut }), ...(c.spell && { spell: true }),
      })),
      items: this.items.map((i) => ({ id: i.id, k: i.k, x: r3(i.x), y: r3(i.y), z: r3(i.z), fly: !!i.fly })),
      bodies: this.bodies.filter((b) => !b.hidden).map((b) => ({ id: b.id, sp: b.sp, x: r3(b.x), z: r3(b.z), r: r3(b.r), by: b.by, help: b.help || 0, cart: !!b.cart, fancy: r2(b.fancy || 0), wake: b.wakeMax ? r2(b.wake) : null, snoozed: b.snoozed, flat: !!b.flat, ...(b.cut && { cut: b.cut }), ...(b.stuck && { stuck: b.stuck }) })),
      splats: this.splats.map((g) => ({ id: g.id, x: r2(g.x), z: r2(g.z) })),
      goos: this.goos.map((g) => ({ id: g.id, sp: g.sp, x: r3(g.x), z: r3(g.z), scrub: g.scrub })),
      stations: this.stations.map((s) => ({ item: s.item ? [s.item.id, s.item.k] : null, prog: r2(s.prog), proc: s.proc, more: s.more, ...((s.kind === 'hook' || s.ride) && { body: s.body && { id: s.body.id, sp: s.body.sp, flat: !!(s.body.flat || s.done), ...(s.body.cut && { cut: s.body.cut }) } }), ...(s.ride && { rider: s.rider || 0 }) })),
      hides: this.hides.map(({ body: b }) => (b ? { left: r2(b.wake), max: r2(b.wakeMax), snoozed: b.snoozed } : null)),
    };
  }
}
