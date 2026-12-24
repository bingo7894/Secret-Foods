// Bite & Hide game rules, ported from the Godot scripts in ../../scripts. Maps: world.js, levels: levels.js.
// No rendering, DOM or network code: the same class runs in the browser (solo / same keyboard),
// on the server (online co-op) and in the tests.
import { ALIEN_R, SEAT_Y, inside } from './world.js';
import { LEVELS, clampLevel, levelConfig, mapOf } from './levels.js';

export const DT = 1 / 60;
export const MAX_PLAYERS = 2;
export const VISION_RANGE = 3.6; // most species; see SPECIES[].vision
export const VISION_HALF_ANGLE = (52 * Math.PI) / 180;
export const PROCESS_DURATION = 2.2;
export const COOK_TIME = 3.5;
export const BURN_TIME = 11;
export const MAX_SODA = 3;
export const WET_SIGN_DURATION = 9;
export const RADIO_DURATION = 8;
const CHEF_SPEED = 5.2;
const SHOCK_TIME = 0.9; // a witness freezes this long before running, so there is time to react
const STUN_TIME = 2; // a tossed item stops a fleeing witness this long
const WAKE_WARNING = 5; // seconds of frantic shaking before a hidden body wakes
const SNOOZE_TIME = 15;
const CHEF_R = 0.3;
const CLEAN_DRIFT = 0.5;
const MAX_FLOOR = 60;
const CHUTE_TIME = 1.3;
const DATE_WAIT = 20; // seconds before a guest goes looking for a missing date
const SEARCH_TIME = 2.5;
const DOWN_TIME = 1; // a shoved chef lies on the floor this long
const MAX_SPIT = 2;
const SPIT_R = 0.55;
const SPIT_SLOW = 0.8;
const LESSON_PAUSE = 90; // a lesson stops the clock for at most this long

export const ACT = { INTERACT: 1, BONK: 2, TOSS: 4 };
export const BOAR = 0;
export const DEER = 1;
export const OCTO = 2;

export const K = {
  RAW_BOAR: 0, RAW_DEER: 1, PREPPED_BOAR: 2, PREPPED_DEER: 3, BOAR_STEAK: 4,
  DEER_BURGER: 5, BURNT: 6, BOAR_CAP: 7, DEER_CASE: 8, SODA: 9,
  RAW_OCTO: 10, PREPPED_OCTO: 11, TAKOYAKI: 12,
};
export const ITEM_NAMES = [
  'RAW BOAR', 'RAW DEER', 'CHOPPED BOAR', 'CHOPPED DEER', 'BOAR STEAK!',
  'VENISON BURGER!', 'BURNT!', 'EVIDENCE: CAP!', 'EVIDENCE: ANTLER!', 'CHILI SODA!',
  'RAW OCTO', 'CHOPPED OCTO', 'TAKOYAKI!',
];
export const DISH_NAMES = { [K.BOAR_STEAK]: 'Boar Steak', [K.DEER_BURGER]: 'Venison Burger', [K.TAKOYAKI]: 'Takoyaki' };

/** Everything that differs between species. `drag` is the solo drag speed, `meat` the processor yield. */
export const SPECIES = [
  { raw: K.RAW_BOAR, prepped: K.PREPPED_BOAR, dish: K.BOAR_STEAK, price: 60, drag: 0.55, meat: 2, vision: VISION_RANGE, evidence: K.BOAR_CAP, goo: [[0, 0]] },
  { raw: K.RAW_DEER, prepped: K.PREPPED_DEER, dish: K.DEER_BURGER, price: 70, drag: 0.65, meat: 1, vision: 4.2, evidence: K.DEER_CASE, goo: [[0, 0]] },
  // Octo-folk drop no item: their evidence is a second puddle.
  { raw: K.RAW_OCTO, prepped: K.PREPPED_OCTO, dish: K.TAKOYAKI, price: 85, drag: 0.65, meat: 1, vision: VISION_RANGE, evidence: null, goo: [[-0.35, 0.1], [0.65, 0.4]] },
];
const of = (key, k) => SPECIES.find((s) => s[key] === k);
export const isRaw = (k) => !!of('raw', k);
export const isPrepped = (k) => !!of('prepped', k);
export const isDish = (k) => !!of('dish', k);
export const isEvidence = (k) => k === K.BOAR_CAP || k === K.DEER_CASE;

export const S = {
  ENTERING: 0, SEATED: 1, GOING_RESTROOM: 2, IN_RESTROOM: 3,
  GOING_SMOKING: 4, IN_SMOKING: 5, LEAVING: 6, PANIC: 7, SEARCHING: 8, LOOKING: 9,
};

/**
 * What the player tries once, with the clock stopped. `guest` is the scripted visitor: 'seat' stays at the table,
 * the others walk to that place and wait there to be bonked. A lesson can never get stuck: if the guest is gone,
 * another one comes in (see runLesson).
 */
const hidden = (kind) => (s) => s.hides.some((h) => h.kind === kind && h.body);
const LESSONS = {
  cook: { guest: 'seat', sp: BOAR, done: (s) => s.served > 0 },
  bonk: { guest: 'restroom', sp: BOAR, done: (s) => s.bodies.length > 0 },
  grind: { done: (s) => !s.bodies.length },
  clean: { done: (s) => !s.evidenceCount() && ![...s.players.values()].some((p) => p.held && isEvidence(p.held.k)) },
  hide: { guest: 'restroom', sp: DEER, done: hidden('stall') },
  fetch: { done: (s) => !s.bodies.length },
  soda: { guest: 'seat', sp: BOAR, done: (s) => s.tried.has('soda') },
  alley: { guest: 'smoke', sp: DEER, done: hidden('dumpster') },
  radio: { guest: 'seat', sp: BOAR, done: (s) => s.tried.has('radio') },
  chute: { guest: 'restroom', sp: OCTO, done: (s) => s.tried.has('chute') },
  sign: { guest: 'restroom', sp: BOAR, done: (s) => s.tried.has('sign') },
  spit: { guest: 'seat', sp: BOAR, rude: 'spit', done: (s) => s.tried.has('wipe') },
  belt: { guest: 'restroom', sp: BOAR, done: (s) => s.tried.has('belt') },
};

const GOLD = '#FFD23F', RED = '#FF3B30', GREEN = '#5CE66E', ORANGE = '#FF8A4E', SKY = '#7AE0FF', GREY = '#B0A8A0';
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/** How fast a chef can go: slower with a body in tow or on spit, not at all while knocked over. */
export const paceOf = (p, dragged, splats) => (p.down > 0 ? 0 : (dragged === null ? 1 : SPECIES[dragged].drag) * (splats.some((s) => dist(s, p) < SPIT_R) ? SPIT_SLOW : 1));

/**
 * What empty hands would take at `p`: a body first, else whatever is closest, so a cap beside the stall can be picked
 * up without pulling the body out. `s` is a Sim or a snapshot, so the prompts on screen follow the same rule.
 */
export function handTarget(p, map, s) {
  let best = null, bd = Infinity;
  const look = (kind, o, reach, size = 0, i = 0) => { const d = dist(p, o); if (d < reach && d - size < bd && !map.wallBetween(p.x, p.z, o.x, o.z)) { bd = d - size; best = { kind, o, i }; } };
  if (map.sign && s.wet <= 0) look('sign', map.sign.dock, 1.55);
  if (map.radio) look('radio', map.radio, 1.55);
  s.hides.forEach((h, i) => { if (h && h.body !== null) look('hide', map.hides[i], 1.95, 0.4, i); });
  for (const b of s.bodies) if (!b.hidden && !b.by) look('body', b, 1.55, 0.6);
  for (const i of s.items) if (!i.fly) look('item', i, 1.45);
  return best;
}

/** Chef movement. Used by the sim and by the online client's prediction, so both agree. */
export function moveChef(map, p, mx, mz, pace = 1, dt = DT) {
  const len = Math.hypot(mx, mz), belt = map.onBelt(p);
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

export class Sim {
  /** `learned` lists lessons the player already did; they are not taught again. */
  constructor({ rng = Math.random, lessons = true, level = 1, learned = [] } = {}) {
    this.rng = rng;
    this.teach = lessons;
    this.learned = new Set(learned);
    this.players = new Map();
    this.nextId = 1;
    this.tick = 0;
    this.events = [];
    this.startLevel(level);
  }

  // ---------------------------------------------------------------- helpers
  rand(a, b) { return a + this.rng() * (b - a); }
  sfx(n) { this.events.push({ t: 's', n }); }
  popup(p, y, text, c) { this.events.push({ t: 'p', x: r2(p.x), y, z: r2(p.z), text, c }); }
  takeEvents() { const e = this.events; this.events = []; return e; }
  get active() { return this.state === 'active'; }

  clampSusp(v) {
    return Math.min(Math.max(v, this.floor), this.lesson ? 60 : 100);
  }
  addSusp(v) { this.suspicion = this.clampSusp(this.suspicion + v); }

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

  // ---------------------------------------------------------------- players
  addPlayer(id) {
    const slots = new Set([...this.players.values()].map((p) => p.slot));
    let slot = 0;
    while (slots.has(slot)) slot++;
    if (slot >= MAX_PLAYERS) return null;
    const p = { id, slot, ...this.map.spawns[slot], r: 0, fx: 0, fz: 1, mv: false, cd: 0, down: 0, held: null, drag: null };
    this.players.set(id, p);
    return p;
  }

  removePlayer(id) {
    const p = this.players.get(id);
    if (!p) return;
    if (p.drag) this.dropBody(p);
    if (p.held) this.dropHeld(p);
    this.players.delete(id);
  }

  /** One tick of one player's input. Call once per DT per player. */
  command(id, mx, mz, act = 0, dt = DT) {
    const p = this.players.get(id);
    if (!p || !this.active) return;
    p.cd = Math.max(0, p.cd - dt);
    moveChef(this.map, p, mx, mz, paceOf(p, p.drag ? p.drag.sp : null, this.splats), dt);
    if (p.down > 0) { p.down = Math.max(0, p.down - dt); return; }
    if (act & ACT.INTERACT) this.interact(p);
    if (act & ACT.BONK) this.bonkOrMop(p);
    if (act & ACT.TOSS) this.toss(p);
  }

  // ---------------------------------------------------------------- level flow
  /** Set the table. The shift waits in state 'ready' until begin(), so the opening card can be read in peace. */
  startLevel(n) {
    this.level = clampLevel(n);
    const cfg = this.cfg = levelConfig(this.level), map = this.map = mapOf(this.level);
    this.state = 'ready';
    this.time = cfg.time;
    this.turn = 0;
    this.cash = this.suspicion = this.floor = this.served = this.bonks = this.burned = this.stars = 0;
    this.won = false;
    this.customers = [];
    this.items = []; // loose floor items only
    this.goos = [];
    this.splats = []; // spit: slows chefs, no evidence
    this.bodies = [];
    this.stations = map.stations.map((s) => ({ ...s, item: null, prog: 0, proc: -1, more: 0 }));
    this.hides = map.hides.map((h) => ({ ...h, body: null }));
    this.chute = null; // { body, left } while something slides down
    this.fillCrate(cfg.crate);
    this.soda = MAX_SODA;
    this.wet = 0;
    this.radio = 0;
    for (const p of this.players.values()) Object.assign(p, { held: null, drag: null, down: 0 }, map.spawns[p.slot]);
    this.tried = new Set();
    this.queue = this.teach ? cfg.lessons.filter((l) => !this.learned.has(l)) : [];
    this.lessons = this.queue.length;
    this.lesson = '';
    this.star = 0; // id of the scripted guest
    this.spawnTimer = 0;
    this.nextLesson();
  }
  begin() { if (this.state === 'ready') this.state = 'active'; }

  /** After a shift: the next level when this one was passed, otherwise (or with `retry`) the same one again. */
  advance(retry = false) {
    if (this.state !== 'win' && this.state !== 'busted') return;
    this.startLevel(this.won && !retry ? this.level + 1 : this.level);
  }

  finish(busted) {
    this.state = busted ? 'busted' : 'win';
    this.stars = busted ? 0 : this.cfg.stars.filter((s) => this.cash >= s).length;
    this.won = this.stars >= 1;
    this.sfx(this.won ? 'pass' : 'busted');
  }

  step(dt = DT) {
    this.tick++;
    if (!this.active) return;
    if (this.lesson) this.lessonTime += dt;
    if (!this.lesson || this.lessonTime > LESSON_PAUSE) this.time = Math.max(0, this.time - dt);
    if (this.time <= 0) return this.finish(false);

    if (this.lesson) this.runLesson();
    else {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) this.arrive();
    }
    this.updateWorld(dt);
    for (const c of [...this.customers]) this.updateCustomer(c, dt);

    const ev = this.evidenceCount();
    this.addSusp(ev === 0 ? -dt * CLEAN_DRIFT : dt * ev * 0.4);
    if (this.suspicion >= 100) this.finish(true);
  }

  /** Let the next guest in, or a couple. Rude guests and couples are never inside together. */
  arrive() {
    const cfg = this.cfg, seat = this.freeTable(), n = this.customers.length;
    if (seat === -1 || n >= cfg.max) return;
    const sp = cfg.mix[this.turn % cfg.mix.length], rude = this.customers.some((c) => c.rude), pair = this.customers.some((c) => c.pair);
    if (cfg.pair && this.turn % cfg.pair === 1 && !rude) {
      if (n + 2 > cfg.max) return; // wait until both fit
      const a = this.spawnCustomer(sp, seat), b = this.spawnCustomer(cfg.mix[(this.turn + 1) % cfg.mix.length], seat, { seat: 1 });
      a.pair = b.id;
      b.pair = a.id;
      b.x += 0.5;
      this.map.collide(b, ALIEN_R);
    } else this.spawnCustomer(sp, seat, { smoke: this.turn % 2 === 1, rude: cfg.rude && !rude && !pair && this.rng() < cfg.rude ? (this.rng() < 0.5 ? 'spit' : 'shove') : '' });
    // Two tables fill at once when the doors open, after that the level sets the pace.
    this.spawnTimer = this.turn++ === 0 ? 1.5 : cfg.spawn;
  }

  // ---------------------------------------------------------------- lessons
  nextLesson() {
    this.lesson = this.queue.shift() || '';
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
      if (!this.lesson) this.openDoors();
      return;
    }
    if (this.lesson === 'cook' && !this.anyFood()) this.fillCrate(1);
    if (this.lesson === 'soda' && this.soda < 1) this.soda = 1;
    if (!L.guest || this.bodies.length) return;
    let c = this.customers.find((x) => x.id === this.star && !x.served && x.st !== S.LEAVING && x.st !== S.PANIC);
    if (!c) {
      const seat = this.freeTable();
      c = this.customers.find((x) => !x.served && x.st === S.SEATED && x.sp === L.sp && !L.rude) || (seat !== -1 && this.spawnCustomer(L.sp, seat, { rude: L.rude }));
      if (!c) return;
      this.star = c.id;
      c.routine = 1.2;
      c.spit = 1.5;
    }
    if (c.st === S.SEATED && c.routine <= 0 && L.guest !== 'seat') this.goBreak(c, L.guest === 'smoke', L.guest === 'smoke' ? 'Smoke Break...' : 'Restroom...', SKY);
  }
  /** The scripted guest waits to be bonked, however long that takes. */
  holds(c) { return c.id === this.star && ['bonk', 'hide', 'alley', 'chute', 'belt'].includes(this.lesson); }
  anyFood() {
    const food = (i) => i && (isRaw(i.k) || isPrepped(i.k) || isDish(i.k));
    return this.items.some(food) || this.stations.some((s) => food(s.item)) || [...this.players.values()].some((p) => food(p.held));
  }
  fillCrate(n) {
    const crate = this.stations[this.map.station('crate')];
    crate.item = n > 0 ? this.makeItem(K.RAW_BOAR) : null;
    crate.more = Math.max(0, n - 1);
  }

  skipLessons() {
    if (!this.lesson) return;
    for (const l of [this.lesson, ...this.queue]) { this.learned.add(l); this.events.push({ t: 'l', id: l }); }
    this.queue = [];
    this.nextLesson();
    this.openDoors();
  }
  /** Lessons are over: mistakes made while learning are forgiven and the clock starts. */
  openDoors() {
    this.floor = 0;
    this.suspicion = Math.min(this.suspicion, 15);
    this.spawnTimer = 1;
    for (const c of this.customers) { c.routine = this.rand(5, 9); if (c.st === S.IN_RESTROOM || c.st === S.IN_SMOKING) c.secluded = this.rand(8, 12); }
    this.popup({ x: this.map.rooms.dining.at[0], z: this.map.rooms.dining.at[1] }, 1.6, 'DOORS OPEN!', GREEN);
    this.sfx('pass');
  }

  updateWorld(dt) {
    for (const st of this.stations) {
      if (st.kind === 'grill' && st.item) {
        st.prog += dt;
        if (isPrepped(st.item.k) && st.prog >= COOK_TIME) {
          st.item.k = of('prepped', st.item.k).dish;
          st.prog = 0;
          this.sfx('serve');
        } else if (isDish(st.item.k) && st.prog >= BURN_TIME) {
          st.item.k = K.BURNT;
          st.prog = 0;
          this.sfx('alert');
        }
      } else if (st.proc >= 0) {
        st.prog += dt;
        if (st.prog >= PROCESS_DURATION) {
          st.item = this.makeItem(SPECIES[st.proc].raw);
          st.more = SPECIES[st.proc].meat - 1;
          st.proc = -1;
          st.prog = 0;
          this.sfx('serve');
          this.popup(st, 1.55, 'FRESH MEAT READY!', GREEN);
        }
      }
    }
    this.wet = Math.max(0, this.wet - dt);
    this.radio = Math.max(0, this.radio - dt);
    for (const it of this.items) {
      if (!it.fly) continue;
      const f = it.fly;
      f.t = Math.min(1, f.t + dt / 0.36);
      it.x = f.x0 + (f.x1 - f.x0) * f.t;
      it.z = f.z0 + (f.z1 - f.z0) * f.t;
      it.y = 0.8 + (0.06 - 0.8) * f.t + 3.8 * f.t * (1 - f.t);
      if (f.t >= 1) it.fly = null;
      const hit = it.fly && this.nearest(this.customers, it, 0.7, (c) => c.st === S.PANIC && c.stun <= 0);
      if (hit) {
        hit.stun = STUN_TIME;
        Object.assign(it, { fly: null, y: 0.05 });
        this.sfx('stun');
        this.popup(hit, 1.85, 'STUNNED! BONK THEM!', GOLD);
      }
    }
    for (const p of this.players.values()) if (p.drag) this.placeDragged(p);
    if (this.map.belt) {
      const kitchen = this.map.rooms.kitchen, ride = (o) => { if (this.map.onBelt(o)) o.x += this.map.belt.vx * dt; };
      for (const it of this.items) if (!it.fly) ride(it);
      for (const b of this.bodies) if (!b.hidden && !b.by) { ride(b); if (this.map.onBelt(b) && inside(kitchen, b)) this.tried.add('belt'); }
    }
    if (this.chute && (this.chute.left -= dt) <= 0) {
      const b = this.chute.body;
      this.chute = null;
      Object.assign(b, { hidden: false, x: this.map.chute.out.x, z: this.map.chute.out.z, r: 0 });
      this.sfx('thud');
      this.popup(b, 1.4, 'SPECIAL DELIVERY!', GOLD);
    }
    // Hidden bodies come round. The clock belongs to the body and stops while it is out of the
    // hiding spot, so moving it neither resets nor drains the time left.
    if (!this.lesson) for (const h of this.hides) {
      if (!h.body) continue;
      const was = h.body.wake;
      h.body.wake -= dt;
      if (h.body.wake <= 0) this.wakeUp(h);
      else if (was > WAKE_WARNING && h.body.wake <= WAKE_WARNING) {
        this.sfx('rattle');
        this.popup(h, 1.9, 'WAKING UP!', RED);
      }
    }
  }

  wakeUp(h) {
    const b = h.body;
    h.body = null;
    this.bodies = this.bodies.filter((x) => x !== b);
    const c = this.spawnCustomer(b.sp, -1);
    Object.assign(c, h.out);
    this.panic(c, 'I REMEMBER YOU!');
    this.sfx('alert');
    this.popup(c, 1.85, 'WOKE UP!', RED);
  }

  // ---------------------------------------------------------------- entities
  makeItem(k) { return { id: this.nextId++, k, x: 0, y: 0, z: 0, fly: null }; }

  placeDragged(p) {
    p.drag.x = p.x - Math.sin(p.r) * 0.78;
    p.drag.z = p.z - Math.cos(p.r) * 0.78;
    p.drag.r = p.r;
  }

  evidenceCount() {
    return this.goos.length + this.items.filter((i) => isEvidence(i.k)).length + this.bodies.filter((b) => !b.hidden).length;
  }

  freeTable() {
    return this.map.tables.findIndex((_, i) => !this.customers.some((c) => c.table === i));
  }

  // ---------------------------------------------------------------- customers
  /** `rude` is '', 'spit' or 'shove'. A table of -1 means the guest is not coming to eat. */
  spawnCustomer(sp, table, { dish = SPECIES[sp].dish, smoke = false, seat = 0, rude = '' } = {}) {
    const { patience } = this.cfg, at = this.map.entrance;
    const c = {
      id: this.nextId++, sp, table, seat, dish, x: at.x, z: at.z, y: 0, r: Math.PI, fx: 0, fz: -1,
      st: S.ENTERING, left: patience, max: patience, routine: this.rand(6.5, 11), secluded: 12, smokeNext: smoke && !!this.map.smoke,
      served: 0, leaveIn: 0, scan: 0.25, way: [], label: 'Entering...', col: '#FFFFFF', mv: false,
      stun: 0, shock: 0, notice: 0, look: 0, rude, spit: this.rand(4, 8), shoved: false, pair: 0, where: '', alone: 0, searched: false,
    };
    if (table >= 0) this.walk(c, this.approach(c));
    this.customers.push(c);
    return c;
  }
  chairOf(c) { return this.map.tables[c.table].seats[c.seat]; }
  approach(c) { const q = this.chairOf(c); return { x: q.ax, z: q.az }; }
  walk(c, to) { c.way = this.map.guests.path(c, to) || [to]; c.shoved = false; }

  removeCustomer(c) { this.customers = this.customers.filter((x) => x !== c); }
  say(c, label, col) { c.label = label; c.col = col; }

  updateCustomer(c, dt) {
    if (!this.customers.includes(c)) return;
    if (c.stun > 0) {
      c.stun -= dt;
      c.mv = false;
      return;
    }
    if (c.shock > 0) {
      c.shock -= dt;
      c.mv = false;
      return;
    }
    c.mv = c.way.length > 0;
    if (c.mv) {
      const t = c.way[0];
      const dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz);
      if (d <= 0.22) {
        c.way.shift();
        if (!c.way.length) {
          this.arrived(c);
          if (!this.customers.includes(c)) return;
        }
      } else {
        const sp = c.st === S.PANIC ? 4.4 : 2.25;
        c.fx = dx / d;
        c.fz = dz / d;
        c.r = Math.atan2(c.fx, c.fz);
        c.x += c.fx * sp * dt;
        c.z += c.fz * sp * dt;
        this.map.collide(c, ALIEN_R);
      }
    }

    if (c.served && c.leaveIn > 0) {
      c.leaveIn -= dt;
      if (c.leaveIn <= 0) this.startLeaving(c);
    }
    if (c.mv && c.rude === 'shove' && !c.shoved && c.st !== S.PANIC) this.tryShove(c);
    if (c.pair) this.minePair(c, dt);
    if (c.st === S.SEATED && !c.served) {
      if (c.rude === 'spit' && (c.spit -= dt) <= 0) this.spitOut(c);
      if (!this.lesson) c.left -= dt; // nobody loses patience during a lesson
      if (c.left <= 0) {
        this.addSusp(8);
        this.startLeaving(c);
        return;
      }
      c.routine -= dt;
      if (c.routine <= 0 && !this.lesson) this.startBreak(c);
    } else if (c.st === S.IN_RESTROOM || c.st === S.IN_SMOKING) {
      const hold = this.holds(c);
      if (!hold) c.secluded -= dt;
      this.say(c, hold ? '[Space] BONK!' : `[Space] BONK! (${Math.max(0, Math.ceil(c.secluded))}s)`, '#FF6A4E');
      if (c.sp === DEER && c.st === S.IN_RESTROOM) { // jumpy: keeps glancing left and right at the sink
        c.look += dt;
        c.r = Math.sin(c.look * 1.7) * 1.05;
        c.fx = Math.sin(c.r);
        c.fz = Math.cos(c.r);
      }
      if (c.secluded <= 0) this.returnToSeat(c);
    } else if (c.st === S.LOOKING) {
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
    if (this.wet > 0 && (c.st === S.GOING_RESTROOM || (c.st === S.SEARCHING && c.where === 'restroom')) && !inside(rooms.restroom, c) && dist(c, restroom.door) < 1.75) {
      this.returnToSeat(c);
      c.routine = this.rand(8, 12);
      this.popup(c, 1.55, 'WET FLOOR!', GOLD);
      this.say(c, 'Wet Floor! Returning...', GOLD);
      this.tried.add('sign');
    }

    if (c.st !== S.PANIC && c.st !== S.LEAVING) {
      c.scan -= dt;
      if (c.scan <= 0) {
        c.scan = 0.25;
        this.scanEvidence(c);
      }
    }
  }

  standUp(c) {
    if (c.st === S.SEATED) Object.assign(c, this.approach(c));
    c.y = 0;
  }

  badge(c) {
    if (c.served) this.say(c, 'YUM!', GREEN);
    else this.say(c, `Wants: ${DISH_NAMES[c.dish]}`, GOLD);
  }

  arrived(c) {
    switch (c.st) {
      case S.ENTERING:
        c.st = S.SEATED;
        { const q = this.chairOf(c); Object.assign(c, { x: q.x, z: q.z, y: SEAT_Y, fx: q.fx, fz: 0, r: Math.atan2(q.fx, 0) }); }
        this.badge(c);
        break;
      case S.GOING_RESTROOM:
      case S.GOING_SMOKING: {
        const { fx, fz } = this.map[c.where];
        Object.assign(c, { st: c.st === S.GOING_SMOKING ? S.IN_SMOKING : S.IN_RESTROOM, secluded: this.lesson === 'sign' ? 1.5 : this.rand(10, 14), fx, fz, r: Math.atan2(fx, fz) });
        break;
      }
      case S.SEARCHING:
        c.st = S.LOOKING;
        c.look = SEARCH_TIME;
        this.say(c, 'Hello...?', GOLD);
        this.sfx('sign');
        break;
      case S.LEAVING:
        this.removeCustomer(c);
        break;
      case S.PANIC:
        this.removeCustomer(c);
        this.floor = Math.min(MAX_FLOOR, this.floor + 15);
        this.addSusp(this.cfg.escape);
        this.sfx('alert');
        this.popup(this.map.entrance, 1.5, `WITNESS ESCAPED! FLOOR ${this.floor}%!`, RED);
        break;
    }
  }

  /** Everyone at, or on the way to, the restroom ('restroom') or the smoking spot ('smoke'). */
  crowd(place) { return this.customers.filter((c) => c.where === place && [S.GOING_RESTROOM, S.IN_RESTROOM, S.GOING_SMOKING, S.IN_SMOKING].includes(c.st)); }

  goBreak(c, smoke, label, col) {
    const place = smoke ? 'smoke' : 'restroom', { spots } = this.map[place], taken = this.crowd(place).length;
    this.standUp(c);
    c.st = smoke ? S.GOING_SMOKING : S.GOING_RESTROOM;
    c.where = place;
    this.walk(c, spots[Math.min(taken, spots.length - 1)]);
    c.smokeNext = !smoke && !!this.map.smoke;
    this.say(c, label, col);
  }

  /** One guest at a time per place, so waiting in the right spot pays off. */
  startBreak(c) {
    if (this.crowd('smoke').length && c.smokeNext) c.smokeNext = false;
    if (!c.smokeNext && (this.wet > 0 || this.crowd('restroom').length)) {
      if (this.map.smoke && !this.crowd('smoke').length) c.smokeNext = true;
      else { c.routine = 3; return; }
    }
    if (c.smokeNext) this.goBreak(c, true, 'Smoke Break...', '#FF74B8');
    else this.goBreak(c, false, 'Restroom...', SKY);
  }

  forceBreak(c, smoke) {
    if (c.served || c.st === S.PANIC || c.st === S.LEAVING) return false;
    if (smoke) this.goBreak(c, true, 'Radio -> Smoke Break!', '#FF74B8');
    else this.goBreak(c, false, 'URGENT RESTROOM!!', '#FF6B6B');
    return true;
  }

  returnToSeat(c) {
    this.walk(c, this.approach(c));
    c.st = S.ENTERING;
    c.routine = this.lesson && c.id === this.star ? 1.2 : this.rand(9, 14);
    this.badge(c);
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
    c.routine = Math.max(c.routine, 3); // never leave the table empty
    c.alone += dt;
    if (c.alone < DATE_WAIT || c.searched || !c.whereMate) return;
    c.alone = 0;
    c.searched = true;
    this.standUp(c);
    c.st = S.SEARCHING;
    c.where = c.whereMate;
    this.walk(c, this.map[c.where].spots[1]);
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
      p.down = DOWN_TIME;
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
    this.walk(c, this.map.entrance);
    this.say(c, 'Bye!', '#FFFFFF');
  }

  panic(c, reason) {
    if (c.st === S.PANIC) return;
    this.standUp(c);
    c.st = S.PANIC;
    c.shock = SHOCK_TIME;
    this.walk(c, this.map.entrance);
    this.say(c, `! ${reason}`, RED);
  }

  canSee(c, p) {
    if (c.st === S.LEAVING) return false;
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
    if (c.stun > 0 || d > SPECIES[c.sp].vision) return false;
    if (d > 0.35 && (dx * c.fx + dz * c.fz) / d < Math.cos(VISION_HALF_ANGLE)) return false;
    return !this.map.wallBetween(c.x, c.z, p.x, p.z);
  }

  /** Four looks a second. A glimpse only makes a guest wonder; they panic once it stays in view (cfg.notice). */
  scanEvidence(c) {
    const body = this.bodies.some((b) => !b.hidden && this.canSee(c, b)), goo = !body && this.goos.some((g) => this.canSee(c, g));
    if (!body && !goo && !this.items.some((i) => isEvidence(i.k) && this.canSee(c, i))) { c.notice = Math.max(0, c.notice - 0.25); return; }
    if (!c.notice) this.sfx('huh');
    c.notice += 0.25;
    if (c.notice < this.cfg.notice) return;
    this.panic(c, body ? 'SAW A BODY!!' : goo ? 'SPOTTED GOO!' : 'EVIDENCE!');
    if (body) {
      this.addSusp(15);
      this.popup(c, 1.85, 'SAW A BODY!!', RED);
    }
    this.sfx('alert');
  }

  // ---------------------------------------------------------------- chef actions
  interact(p) {
    if (p.drag) return this.interactDragging(p);

    const held = p.held;
    if (held) {
      const diner = this.nearest(this.customers, p, 2.05, (c) => !c.served && c.st === S.SEATED);
      if (diner && held.k === K.SODA) {
        p.held = null;
        this.forceBreak(diner, false);
        this.tried.add('soda');
        this.sfx('soda');
        return this.popup(diner, 1.6, 'FIZZY SODA! -> RESTROOM!', '#FF6B6B');
      }
      if (diner && isDish(held.k)) return this.serve(p, diner);
      if (diner) {
        this.sfx('sign');
        return this.popup(diner, 1.65, isEvidence(held.k) || held.k === K.BURNT ? 'BURN IN INCINERATOR!' : 'CHOP & GRILL FIRST!', GOLD);
      }
    }

    const st = this.nearest(this.stations, p, 1.62);
    if (st && this.useStation(p, st)) return;

    if (p.held) return this.dropHeld(p);
    const pick = handTarget(p, this.map, this);
    if (!pick) return;
    const o = pick.o;
    switch (pick.kind) {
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
        for (const c of this.customers) if (c.sp === BOAR && c.st === S.SEATED && this.forceBreak(c, true)) this.tried.add('radio');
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
        this.grabBody(p, o);
        return this.popup(p, 1.5, 'DRAGGING! (SLOW)', ORANGE);
      default:
        this.items = this.items.filter((x) => x !== o);
        p.held = o;
    }
  }

  interactDragging(p) {
    const st = this.nearest(this.stations, p, 1.72);
    if (st && st.kind === 'processor') {
      if (st.item || st.proc >= 0) return this.popup(st, 1.5, 'BUSY! EMPTY IT FIRST', '#FF5A4E');
      st.proc = p.drag.sp;
      st.prog = 0;
      this.bodies = this.bodies.filter((b) => b !== p.drag);
      p.drag = null;
      this.sfx('grind');
      return this.popup(st, 1.5, 'PROCESSING...', '#FF9B3D');
    }
    const spot = this.nearest(this.hides, p, 1.95), { chute } = this.map;
    if (chute && this.nearest([chute], p, 1.5) && (!spot || dist(p, chute) < dist(p, spot))) {
      if (this.chute) return this.popup(chute, 1.5, 'CHUTE BUSY!', '#FF5A4E');
      this.chute = { body: p.drag, left: CHUTE_TIME };
      Object.assign(p.drag, { by: 0, hidden: true });
      p.drag = null;
      this.tried.add('chute');
      this.sfx('chute');
      return this.popup(chute, 1.5, 'WHEEE!', SKY);
    }
    if (spot) {
      if (spot.body) return this.popup(spot, 1.5, 'SPOT FULL!', '#FF5A4E');
      const b = p.drag;
      p.drag = null;
      Object.assign(b, { by: 0, hidden: true, x: spot.x, z: spot.z });
      if (!b.wakeMax) b.wake = b.wakeMax = this.rand(25, 30);
      spot.body = b;
      this.sfx('hide');
      return this.popup(spot, 1.5, 'BODY HIDDEN!', SKY);
    }
    this.dropBody(p);
  }

  /** Returns true when the station handled the key press. */
  useStation(p, st) {
    const held = p.held;
    if (st.kind === 'soda' && !held) {
      if (this.soda <= 0) { this.popup(st, 1.45, 'OUT OF SODA!', GREY); return true; }
      this.soda--;
      p.held = this.makeItem(K.SODA);
      this.sfx('soda');
      this.popup(st, 1.45, 'CHILI SODA! SERVE TO LURE!', '#FF6B6B');
      return true;
    }
    if (st.kind === 'incinerator' && held && (isEvidence(held.k) || held.k === K.BURNT)) {
      p.held = null;
      if (isEvidence(held.k)) {
        this.burned++;
        this.addSusp(-10);
        this.popup(st, 1.35, 'EVIDENCE DESTROYED!', GREEN);
      } else this.popup(st, 1.35, 'BURNT TRASH!', '#FF9B3D');
      this.sfx('burn');
      return true;
    }
    if (st.kind === 'chop') {
      if (held && isRaw(held.k) && !st.item) {
        st.item = held;
        p.held = null;
        return true;
      }
      if (!held && st.item && isRaw(st.item.k)) {
        st.item.k = of('raw', st.item.k).prepped;
        this.sfx('chop');
        this.popup(st, 1.35, 'CHOPPED!', GOLD);
        return true;
      }
    }
    if (st.kind === 'grill' && held && isPrepped(held.k) && !st.item) {
      st.item = held;
      st.prog = 0;
      p.held = null;
      this.sfx('sizzle');
      return true;
    }
    if (!held && st.item) {
      p.held = st.item;
      st.item = st.more > 0 ? this.makeItem(st.item.k) : null; // a big catch comes out one piece at a time
      st.more = Math.max(0, st.more - 1);
      st.prog = 0;
      return true;
    }
    if (held) {
      let msg = 'HANDS FULL! [Q] THROWS IT';
      if (st.kind === 'grill' && isRaw(held.k)) msg = 'CHOP ON BOARD FIRST!';
      else if (st.kind === 'grill' && st.item) msg = 'GRILL FULL!';
      else if (st.kind === 'chop' && st.item) msg = 'BOARD FULL! EMPTY YOUR HANDS';
      else if (st.kind === 'processor') msg = 'DRAG KO BODY HERE!';
      else if (st.kind === 'incinerator') msg = 'ONLY EVIDENCE / BURNT!';
      this.sfx('sign');
      this.popup(st, 1.55, msg, GOLD);
      return true;
    }
    return false;
  }

  serve(p, c) {
    const k = p.held.k;
    p.held = null;
    const base = of('dish', k).price, half = Math.floor(base / 2);
    this.served++;
    c.leaveIn = 1.2;
    if (c.dish === k) {
      const pay = base + (c.left / c.max > 0.4 ? 20 : 5);
      this.cash += pay;
      c.served = 1;
      this.say(c, 'YUM! ★', GREEN);
      this.sfx('serve');
      this.popup(c, 1.5, `+$${pay} SERVED!`, GREEN);
    } else {
      this.cash += half;
      this.addSusp(8);
      c.served = 1;
      this.say(c, 'WRONG?! 😠', '#FF9B3D');
      this.sfx('alert');
      this.popup(c, 1.5, `WRONG DISH! +$${half} (+8% SUSP)`, '#FF9B3D');
    }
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
    Object.assign(b, { by: 0, r: p.r }, this.land(p, { x: p.x - p.fx * 0.45, z: p.z - p.fz * 0.45 }, 0.12));
  }

  dropHeld(p) {
    const it = p.held;
    p.held = null;
    Object.assign(it, this.land(p, { x: p.x + p.fx * 0.55, z: p.z + p.fz * 0.55 }, 0.12), { y: 0.05, fly: null });
    this.items.push(it);
  }

  bonkOrMop(p) {
    if (p.cd > 0) return;
    p.cd = 0.25;
    this.events.push({ t: 'w', id: p.id });

    const c = this.nearest(this.customers, p, 1.72, (x) => !x.served && x.st !== S.LEAVING && x.st !== S.SEATED);
    if (c) return this.bonk(c);

    const spot = this.nearest(this.hides, p, 1.95, (h) => h.body && h.body.wake <= WAKE_WARNING);
    if (spot) {
      if (spot.body.snoozed) return this.popup(spot, 1.5, 'WON\'T WORK TWICE! MOVE IT!', RED);
      spot.body.snoozed = true;
      spot.body.wake += SNOOZE_TIME;
      this.sfx('bonk');
      return this.popup(spot, 1.5, `SNOOZE! +${SNOOZE_TIME}s`, GOLD);
    }

    const g = this.nearest(this.goos, p, 1.6);
    if (g) {
      g.scrub = Math.min(1, g.scrub + 0.55);
      this.sfx('mop');
      if (g.scrub >= 1) this.goos = this.goos.filter((x) => x !== g);
      return this.popup(g, 0.9, g.scrub >= 1 ? 'SPARKLING CLEAN!' : 'SCRUB!', SKY);
    }
    const spit = this.nearest(this.splats, p, 1.3);
    if (spit) {
      this.splats = this.splats.filter((x) => x !== spit);
      this.tried.add('wipe');
      this.sfx('mop');
      return this.popup(spit, 0.9, 'WIPED!', SKY);
    }
    const seated = this.nearest(this.customers, p, 1.85, (x) => !x.served && x.st === S.SEATED);
    if (seated) {
      this.sfx('sign');
      this.popup(seated, 1.65, 'TOO PUBLIC! WAIT ALONE OR LURE!', GOLD);
    }
  }

  bonk(c) {
    const seen = this.customers.filter((w) => w !== c && this.canSee(w, c));
    if (seen.length) {
      for (const w of seen) this.panic(w, 'SAW YOU!');
      this.addSusp(18);
      this.sfx('alert');
      this.popup(c, 1.5, 'WITNESSED!', RED);
    } else this.popup(c, 1.5, 'BONK! DRAG TO KITCHEN!', GOLD);
    this.sfx('bonk');
    this.events.push({ t: 'f', x: r2(c.x), z: r2(c.z) });
    this.bonks++;
    this.removeCustomer(c);
    for (const w of this.customers) { // time to clean up before the next visitor, even one who misses a date
      w.routine = Math.max(w.routine, this.cfg.lull);
      w.alone = Math.min(w.alone, DATE_WAIT - this.cfg.lull);
    }
    this.bodies.push({ id: this.nextId++, sp: c.sp, x: c.x, z: c.z, r: 0, hidden: false, by: 0, wake: Infinity, wakeMax: 0, snoozed: false });
    const { evidence, goo } = SPECIES[c.sp];
    if (evidence !== null) this.items.push(Object.assign(this.makeItem(evidence), this.land(c, { x: c.x + 0.42, z: c.z + 0.15 }, 0.12), { y: 0.05 }));
    for (const [dx, dz] of goo) {
      this.goos.push({ id: this.nextId++, sp: c.sp, ...this.land(c, { x: c.x + dx, z: c.z + dz }, 0.3), scrub: 0 });
    }
  }

  toss(p) {
    if (p.drag) return this.popup(p, 1.5, 'TOO HEAVY TO TOSS!', ORANGE);
    if (!p.held) return;
    const it = p.held;
    p.held = null;
    const { bounds: [x0, x1, z0, z1], toss } = this.map;
    const end = { x: Math.min(Math.max(p.x + p.fx * toss, x0), x1), z: Math.min(Math.max(p.z + p.fz * toss, z0), z1) };
    this.map.collide(end, 0.12);
    it.fly = { t: 0, x0: p.x, z0: p.z, x1: end.x, z1: end.z };
    Object.assign(it, { x: p.x, y: 0.8, z: p.z });
    this.items.push(it);
  }

  // ---------------------------------------------------------------- snapshot
  /** Plain data for rendering and for the network. */
  snapshot() {
    return {
      tick: this.tick, state: this.state, level: this.level, time: r2(this.time), cash: this.cash,
      susp: r2(this.suspicion), floor: this.floor, served: this.served, bonks: this.bonks, burned: this.burned,
      stars: this.stars, won: this.won, lesson: this.lesson, step: this.lessons - this.queue.length, steps: this.lessons, ev: this.evidenceCount(),
      soda: this.soda, wet: r2(this.wet), radio: r2(this.radio), chute: this.chute ? r2(this.chute.left) : 0, star: this.star,
      players: [...this.players.values()].map((p) => ({
        id: p.id, slot: p.slot, x: r3(p.x), z: r3(p.z), r: r3(p.r), fx: r3(p.fx), fz: r3(p.fz), mv: p.mv, down: r2(p.down),
        held: p.held ? [p.held.id, p.held.k] : null, drag: p.drag ? p.drag.id : 0,
      })),
      customers: this.customers.map((c) => ({
        id: c.id, sp: c.sp, x: r3(c.x), y: c.y, z: r3(c.z), r: r3(c.r), st: c.st, mv: c.mv, table: c.table,
        dish: c.dish, left: Math.ceil(c.left), rude: c.rude, pair: c.pair, served: c.served, label: c.label, col: c.col, stun: c.stun > 0, huh: c.st === S.PANIC ? 0 : r2(Math.min(1, c.notice / this.cfg.notice)),
      })),
      items: this.items.map((i) => ({ id: i.id, k: i.k, x: r3(i.x), y: r3(i.y), z: r3(i.z), fly: !!i.fly })),
      bodies: this.bodies.filter((b) => !b.hidden).map((b) => ({ id: b.id, sp: b.sp, x: r3(b.x), z: r3(b.z), r: r3(b.r), by: b.by })),
      splats: this.splats.map((g) => ({ id: g.id, x: r2(g.x), z: r2(g.z) })),
      goos: this.goos.map((g) => ({ id: g.id, sp: g.sp, x: r3(g.x), z: r3(g.z), scrub: g.scrub })),
      stations: this.stations.map((s) => ({ item: s.item ? [s.item.id, s.item.k] : null, prog: r2(s.prog), proc: s.proc, more: s.more })),
      hides: this.hides.map(({ body: b }) => (b ? { left: r2(b.wake), max: r2(b.wakeMax), snoozed: b.snoozed } : null)),
    };
  }
}
