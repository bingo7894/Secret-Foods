// Bite & Hide game rules, ported from the Godot scripts in ../../scripts.
// No rendering, DOM or network code: the same class runs in the browser (solo / same keyboard),
// on the server (online co-op) and in the tests.
import * as W from './world.js';

export const DT = 1 / 60;
export const MAX_PLAYERS = 2;
export const SHIFT_DURATION = 150;
export const VISION_RANGE = 3.6;
export const VISION_HALF_ANGLE = (52 * Math.PI) / 180;
export const PROCESS_DURATION = 2.2;
export const COOK_TIME = 3.5;
export const BURN_TIME = 11;
export const MAX_SODA = 3;
export const WET_SIGN_DURATION = 9;
export const RADIO_DURATION = 8;
const CHEF_SPEED = 5.2;
const DRAG_MULT = 0.65;
const CHEF_R = 0.3;
const ALIEN_R = 0.28;
const CLEAN_DRIFT = 0.5;
const MAX_FLOOR = 60;

export const ACT = { INTERACT: 1, BONK: 2, TOSS: 4 };
export const BOAR = 0;
export const DEER = 1;

export const K = {
  RAW_BOAR: 0, RAW_DEER: 1, PREPPED_BOAR: 2, PREPPED_DEER: 3, BOAR_STEAK: 4,
  DEER_BURGER: 5, BURNT: 6, BOAR_CAP: 7, DEER_CASE: 8, SODA: 9,
};
export const ITEM_NAMES = [
  'RAW BOAR', 'RAW DEER', 'CHOPPED BOAR', 'CHOPPED DEER', 'BOAR STEAK!',
  'VENISON BURGER!', 'BURNT!', 'EVIDENCE: CAP!', 'EVIDENCE: ANTLER!', 'CHILI SODA!',
];
export const DISH_NAMES = { [K.BOAR_STEAK]: 'Boar Steak', [K.DEER_BURGER]: 'Venison Burger' };
export const isRaw = (k) => k === K.RAW_BOAR || k === K.RAW_DEER;
export const isPrepped = (k) => k === K.PREPPED_BOAR || k === K.PREPPED_DEER;
export const isDish = (k) => k === K.BOAR_STEAK || k === K.DEER_BURGER;
export const isEvidence = (k) => k === K.BOAR_CAP || k === K.DEER_CASE;

export const S = {
  ENTERING: 0, SEATED: 1, GOING_RESTROOM: 2, IN_RESTROOM: 3,
  GOING_SMOKING: 4, IN_SMOKING: 5, LEAVING: 6, PANIC: 7,
};

const NIGHTS = [
  { max: 2, spawn: 7.0, patience: 90, stars: [80, 160, 240] },
  { max: 3, spawn: 6.0, patience: 80, stars: [120, 240, 340] },
  { max: 3, spawn: 5.5, patience: 75, stars: [140, 270, 390] },
  { max: 3, spawn: 5.0, patience: 70, stars: [170, 320, 450] },
  { max: 3, spawn: 4.5, patience: 65, stars: [200, 360, 500] },
];
export const nightConfig = (n) => NIGHTS[Math.min(Math.max(n, 1), 5) - 1];

export const TUTORIAL = [
  '',
  'TUTORIAL 1/5: [E] Take START MEAT → [E] Place & [E] Chop on CHOP BOARD → GRILL → SERVE!',
  'TUTORIAL 2/5: Follow the customer to the RESTROOM and press [Space] BONK!',
  'TUTORIAL 3/5: Drag body [E] → hide inside the RESTROOM STALL [E]!',
  'TUTORIAL 4/5: Mop the Goo [Space ×2] & burn Evidence at INCINERATOR [E]!',
  'TUTORIAL 5/5: Retrieve body from Stall [E] & feed MEAT PROCESSOR [E]!',
];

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

/** Chef movement. Used by the sim and by the online client's prediction, so both agree. */
export function moveChef(p, mx, mz, dragging, dt = DT) {
  const len = Math.hypot(mx, mz);
  p.mv = len > 0.1;
  if (!p.mv) return;
  const nx = mx / len, nz = mz / len;
  const sp = CHEF_SPEED * (dragging ? DRAG_MULT : 1);
  p.fx = nx;
  p.fz = nz;
  p.x += nx * sp * dt;
  p.z += nz * sp * dt;
  p.r = lerpAngle(p.r, Math.atan2(nx, nz), Math.min(1, dt * 14));
  W.collide(p, CHEF_R);
}

export class Sim {
  constructor({ rng = Math.random, tutorial = true } = {}) {
    this.rng = rng;
    this.tutorialEnabled = tutorial;
    this.players = new Map();
    this.nextId = 1;
    this.tick = 0;
    this.nextBoar = true;
    this.events = [];
    this.startNight(1);
  }

  // ---------------------------------------------------------------- helpers
  rand(a, b) { return a + this.rng() * (b - a); }
  sfx(n) { this.events.push({ t: 's', n }); }
  popup(p, y, text, c) { this.events.push({ t: 'p', x: r2(p.x), y, z: r2(p.z), text, c }); }
  takeEvents() { const e = this.events; this.events = []; return e; }
  get active() { return this.state === 'active'; }

  clampSusp(v) {
    const hi = this.night === 1 && this.tutStep > 0 ? 99 : 100;
    return Math.min(Math.max(v, this.floor), hi);
  }
  addSusp(v) { this.suspicion = this.clampSusp(this.suspicion + v); }

  nearest(list, p, max, ok = () => true) {
    let best = null, bd = max;
    for (const o of list) {
      if (!ok(o)) continue;
      const d = dist(p, o);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  // ---------------------------------------------------------------- players
  addPlayer(id) {
    const slots = new Set([...this.players.values()].map((p) => p.slot));
    let slot = 0;
    while (slots.has(slot)) slot++;
    if (slot >= MAX_PLAYERS) return null;
    const sp = W.CHEF_SPAWNS[slot];
    const p = { id, slot, x: sp.x, z: sp.z, r: 0, fx: 0, fz: 1, mv: false, cd: 0, held: null, drag: null };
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
    moveChef(p, mx, mz, !!p.drag, dt);
    if (act & ACT.INTERACT) this.interact(p);
    if (act & ACT.BONK) this.bonkOrMop(p);
    if (act & ACT.TOSS) this.toss(p);
  }

  // ---------------------------------------------------------------- night flow
  startNight(n) {
    this.night = Math.min(Math.max(n, 1), 5);
    this.state = 'active';
    this.time = SHIFT_DURATION;
    this.cash = 0;
    this.suspicion = 0;
    this.floor = 0;
    this.served = 0;
    this.bonks = 0;
    this.burned = 0;
    this.stars = 0;
    this.won = false;
    this.tutReinforced = false;
    this.spawnTimer = nightConfig(this.night).spawn * 0.45;
    this.customers = [];
    this.items = []; // loose floor items only
    this.goos = [];
    this.bodies = [];
    this.stations = W.STATIONS.map((s) => ({ ...s, item: null, prog: 0, proc: -1 }));
    this.hides = W.HIDE_SPOTS.map((h) => ({ ...h, body: null }));
    this.stations[0].item = this.makeItem(K.RAW_BOAR);
    this.soda = MAX_SODA;
    this.wet = 0;
    this.radio = 0;
    for (const p of this.players.values()) {
      p.held = null;
      p.drag = null;
      Object.assign(p, W.CHEF_SPAWNS[p.slot]);
    }
    this.tutStep = 0;
    const c0 = this.spawnCustomer(BOAR, 0, K.BOAR_STEAK, false);
    const c1 = this.spawnCustomer(DEER, 1, K.DEER_BURGER, true);
    if (this.night === 1 && this.tutorialEnabled) {
      c0.routine = 999;
      c1.routine = 11;
      c1.smokeNext = false;
      this.tutStep = 1;
    }
  }

  nextNight() {
    if (this.active) return;
    this.startNight(this.state === 'win' && this.won ? this.night + 1 : this.night);
  }

  finish(busted) {
    this.state = busted ? 'busted' : 'win';
    this.stars = busted ? 0 : nightConfig(this.night).stars.filter((s) => this.cash >= s).length;
    this.won = this.stars >= 1;
    this.sfx(this.won ? 'pass' : 'busted');
  }

  step(dt = DT) {
    this.tick++;
    if (!this.active) return;
    this.time = Math.max(0, this.time - dt);
    if (this.time <= 0) return this.finish(false);

    const cfg = nightConfig(this.night);
    if (this.tutStep === 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.customers.length < cfg.max) {
        this.spawnTimer = cfg.spawn;
        const seat = this.freeTable();
        if (seat !== -1) {
          const sp = this.nextBoar ? BOAR : DEER;
          this.nextBoar = !this.nextBoar;
          this.spawnCustomer(sp, seat, sp === BOAR ? K.BOAR_STEAK : K.DEER_BURGER, seat % 2 === 1);
        }
      }
    } else {
      this.updateTutorial();
    }

    this.updateWorld(dt);
    for (const c of [...this.customers]) this.updateCustomer(c, dt);

    const ev = this.evidenceCount();
    this.addSusp(ev === 0 ? -dt * CLEAN_DRIFT : dt * ev * 0.4);
    if (this.suspicion >= 100) this.finish(true);
  }

  updateTutorial() {
    if (this.tutStep <= 2) {
      // Not in the Godot build: if every diner left before being bonked the tutorial could
      // never continue (spawns are paused), so send a replacement.
      if (this.bonks === 0 && !this.customers.some((c) => !c.served && c.st !== S.LEAVING && c.st !== S.PANIC)) {
        const t = this.freeTable();
        if (t !== -1) this.spawnCustomer(DEER, t, K.DEER_BURGER, false).routine = this.tutStep === 1 ? 11 : 1;
      }
    }
    switch (this.tutStep) {
      case 1:
        if (this.bonks >= 1) this.tutStep = 3;
        else if (this.served >= 1) this.tutStep = 2;
        break;
      case 2:
        if (this.bonks >= 1) this.tutStep = 3;
        else if (!this.customers.some((c) => c.st === S.GOING_RESTROOM || c.st === S.IN_RESTROOM)) {
          const c = this.customers.find((x) => !x.served && x.st === S.SEATED);
          if (c) this.forceBreak(c, false);
        }
        break;
      case 3:
        if (this.hides.some((h) => h.body)) this.tutStep = 4;
        break;
      case 4:
        if (!this.goos.length && this.burned >= 1) this.tutStep = 5;
        break;
      case 5:
        if (this.stations[1].proc >= 0) {
          this.tutStep = 0;
          for (const c of this.customers) c.routine = this.rand(7, 12);
          this.popup({ x: 0, z: -1.5 }, 1.8, 'TUTORIAL COMPLETE!', '#8EF567');
        }
        break;
    }
  }

  updateWorld(dt) {
    for (const st of this.stations) {
      if (st.kind === 'grill' && st.item) {
        st.prog += dt;
        if (isPrepped(st.item.k) && st.prog >= COOK_TIME) {
          st.item.k = st.item.k === K.PREPPED_BOAR ? K.BOAR_STEAK : K.DEER_BURGER;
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
          st.item = this.makeItem(st.proc === BOAR ? K.RAW_BOAR : K.RAW_DEER);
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
    }
    for (const p of this.players.values()) if (p.drag) this.placeDragged(p);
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
    return W.TABLE_SEATS.findIndex((_, i) => !this.customers.some((c) => c.table === i));
  }

  // ---------------------------------------------------------------- customers
  spawnCustomer(sp, table, dish, smoke) {
    const patience = nightConfig(this.night).patience;
    const c = {
      id: this.nextId++, sp, table, dish, x: W.ENTRANCE.x, z: W.ENTRANCE.z, y: 0, r: Math.PI, fx: 0, fz: -1,
      st: S.ENTERING, left: patience, max: patience, routine: this.rand(6.5, 11), secluded: 12, smokeNext: smoke,
      served: 0, leaveIn: 0, scan: 0.25, way: [W.TABLE_APPROACH[table]], label: 'Entering...', col: '#FFFFFF', mv: false,
    };
    this.customers.push(c);
    return c;
  }

  removeCustomer(c) { this.customers = this.customers.filter((x) => x !== c); }
  say(c, label, col) { c.label = label; c.col = col; }

  updateCustomer(c, dt) {
    if (!this.customers.includes(c)) return;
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
        W.collide(c, ALIEN_R);
      }
    }

    if (c.served && c.leaveIn > 0) {
      c.leaveIn -= dt;
      if (c.leaveIn <= 0) this.startLeaving(c);
    }
    if (c.st === S.SEATED && !c.served) {
      c.left -= dt;
      if (c.left <= 0) {
        this.addSusp(8);
        this.startLeaving(c);
        return;
      }
      c.routine -= dt;
      if (c.routine <= 0) this.startBreak(c);
    } else if (c.st === S.IN_RESTROOM || c.st === S.IN_SMOKING) {
      // The tutorial's restroom visitor waits until they are bonked.
      const hold = this.tutStep === 2 && c.st === S.IN_RESTROOM;
      if (!hold) c.secluded -= dt;
      this.say(c, hold ? '[Space] BONK!' : `[Space] BONK! (${Math.max(0, Math.ceil(c.secluded))}s)`, '#FF6A4E');
      if (c.secluded <= 0) this.returnToSeat(c);
    }

    if (c.st === S.GOING_RESTROOM && this.wet > 0 && c.z > -0.82 && dist(c, W.RESTROOM_DOOR) < 1.75) {
      c.way = [{ x: -3.15, z: 0.25 }, { x: -3.15, z: 2.15 }, W.TABLE_APPROACH[c.table]];
      c.st = S.ENTERING;
      c.routine = this.rand(8, 12);
      this.popup(c, 1.55, 'WET FLOOR!', GOLD);
      this.say(c, 'Wet Floor! Returning...', GOLD);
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
    if (c.st === S.SEATED) Object.assign(c, W.TABLE_APPROACH[c.table]);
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
        Object.assign(c, W.TABLE_SEATS[c.table], { y: W.SEAT_Y, fx: -1, fz: 0, r: -Math.PI / 2 });
        this.badge(c);
        break;
      case S.GOING_RESTROOM:
        Object.assign(c, { st: S.IN_RESTROOM, secluded: this.rand(10, 14), fx: 0, fz: 1, r: 0 });
        break;
      case S.GOING_SMOKING:
        Object.assign(c, { st: S.IN_SMOKING, secluded: this.rand(10, 14), fx: -1, fz: 0, r: -Math.PI / 2 });
        break;
      case S.LEAVING:
        this.removeCustomer(c);
        break;
      case S.PANIC:
        this.removeCustomer(c);
        this.floor = Math.min(MAX_FLOOR, this.floor + 15);
        this.addSusp(40);
        this.sfx('alert');
        this.popup(W.ENTRANCE, 1.5, `WITNESS ESCAPED! FLOOR ${this.floor}%!`, RED);
        break;
    }
  }

  goBreak(c, smoke, label, col) {
    this.standUp(c);
    c.st = smoke ? S.GOING_SMOKING : S.GOING_RESTROOM;
    c.way = smoke
      ? [{ x: -0.48, z: 2.15 }, { x: -0.48, z: 0.35 }, W.ALLEY_SIDE_DOOR, W.SMOKING_SPOT]
      : [{ x: -3.15, z: 2.15 }, { x: -3.15, z: 0.25 }, W.RESTROOM_DOOR, W.RESTROOM_SPOT];
    c.smokeNext = !smoke;
    this.say(c, label, col);
  }

  startBreak(c) {
    if (!c.smokeNext && this.wet > 0) { c.routine = 3; return; }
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
    const a = W.TABLE_APPROACH[c.table];
    c.way = c.st === S.IN_RESTROOM
      ? [W.RESTROOM_DOOR, { x: -3.15, z: 0.25 }, { x: -3.15, z: 2.15 }, a]
      : [W.ALLEY_SIDE_DOOR, { x: -0.48, z: 0.35 }, { x: -0.48, z: 2.15 }, a];
    c.st = S.ENTERING;
    c.routine = this.rand(9, 14);
    this.badge(c);
  }

  /** Waypoints to the front door from anywhere a customer can stand. */
  exitRoute(c) {
    if (c.x < -2.45 && c.z < -0.85) return [W.RESTROOM_DOOR, { x: -3.15, z: 0.25 }, { x: -3.15, z: 2.55 }, W.ENTRANCE];
    if (c.x > 2.65) return [W.ALLEY_SIDE_DOOR, { x: -0.48, z: 0.35 }, { x: -0.48, z: 2.55 }, W.ENTRANCE];
    // North of the booths, walk round them. The Godot build heads straight for z=2.55 here,
    // which pins the witness against a booth so they never escape.
    if (c.z < 1.9) {
      const ax = Math.abs(c.x + 3.15) < Math.abs(c.x + 0.48) ? -3.15 : -0.48;
      const way = [{ x: ax, z: 2.55 }, W.ENTRANCE];
      if (Math.abs(c.x - ax) > 0.25) way.unshift({ x: ax, z: 0.3 });
      return way;
    }
    return [{ x: c.x, z: 2.55 }, W.ENTRANCE];
  }

  startLeaving(c) {
    this.standUp(c);
    c.st = S.LEAVING;
    c.way = this.exitRoute(c);
    this.say(c, 'Bye!', '#FFFFFF');
  }

  panic(c, reason) {
    if (c.st === S.PANIC) return;
    this.standUp(c);
    c.st = S.PANIC;
    c.way = this.exitRoute(c);
    this.say(c, `! ${reason}`, RED);
  }

  canSee(c, p) {
    if (c.st === S.LEAVING) return false;
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
    if (d > VISION_RANGE) return false;
    if (d > 0.35 && (dx * c.fx + dz * c.fz) / d < Math.cos(VISION_HALF_ANGLE)) return false;
    return !W.wallBetween(c.x, c.z, p.x, p.z);
  }

  scanEvidence(c) {
    if (this.bodies.some((b) => !b.hidden && this.canSee(c, b))) {
      this.panic(c, 'SAW A BODY!!');
      this.addSusp(15);
      this.popup(c, 1.85, 'SAW A BODY!!', RED);
    } else if (this.goos.some((g) => this.canSee(c, g))) {
      this.panic(c, 'SPOTTED GOO!');
    } else if (this.items.some((i) => isEvidence(i.k) && this.canSee(c, i))) {
      this.panic(c, 'EVIDENCE!');
    } else return;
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

    if (!p.held) {
      const sign = this.wet > 0 ? W.WET_SIGN_DEPLOY : W.WET_SIGN_DOCK;
      if (this.wet <= 0 && dist(p, sign) < 1.55) {
        this.wet = WET_SIGN_DURATION;
        this.sfx('sign');
        return this.popup(p, 1.5, 'RESTROOM BLOCKED (9s)!', GOLD);
      }
      if (dist(p, W.RADIO_POS) < 1.55) {
        if (this.radio > 0) {
          this.radio = 0;
          this.sfx('sign');
          return this.popup(p, 1.5, 'RADIO OFF', GREY);
        }
        this.radio = RADIO_DURATION;
        this.sfx('radio');
        for (const c of this.customers) if (c.sp === BOAR && c.st === S.SEATED) this.forceBreak(c, true);
        return this.popup(p, 1.5, 'RADIO ON! BOARS -> ALLEY!', SKY);
      }
      const spot = this.nearest(this.hides, p, 1.95);
      if (spot && spot.body) {
        const b = spot.body;
        spot.body = null;
        b.hidden = false;
        this.grabBody(p, b);
        this.sfx('hide');
        return this.popup(spot, 1.5, 'RETRIEVED BODY!', ORANGE);
      }
      const body = this.nearest(this.bodies, p, 1.55, (b) => !b.hidden && !b.by);
      if (body) {
        this.grabBody(p, body);
        return this.popup(p, 1.5, 'DRAGGING! (SLOW)', ORANGE);
      }
      const it = this.nearest(this.items, p, 1.45, (i) => !i.fly);
      if (it) {
        this.items = this.items.filter((i) => i !== it);
        p.held = it;
      }
      return;
    }
    this.dropHeld(p);
  }

  interactDragging(p) {
    const st = this.nearest(this.stations, p, 1.72);
    if (st && st.kind === 'processor') {
      if (st.item || st.proc >= 0) return this.popup(st, 1.5, 'PROCESSOR BUSY!', '#FF5A4E');
      st.proc = p.drag.sp;
      st.prog = 0;
      this.bodies = this.bodies.filter((b) => b !== p.drag);
      p.drag = null;
      this.sfx('grind');
      return this.popup(st, 1.5, 'PROCESSING...', '#FF9B3D');
    }
    const spot = this.nearest(this.hides, p, 1.95);
    if (spot) {
      if (spot.body) return this.popup(spot, 1.5, 'SPOT FULL!', '#FF5A4E');
      const b = p.drag;
      p.drag = null;
      Object.assign(b, { by: 0, hidden: true, x: spot.x, z: spot.z });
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
        st.item.k = st.item.k === K.RAW_BOAR ? K.PREPPED_BOAR : K.PREPPED_DEER;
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
      st.item = null;
      st.prog = 0;
      return true;
    }
    if (held) {
      let msg = 'HANDS FULL! ([Q] TOSS)';
      if (st.kind === 'grill' && isRaw(held.k)) msg = 'CHOP ON BOARD FIRST!';
      else if (st.kind === 'grill' && st.item) msg = 'GRILL FULL!';
      else if (st.kind === 'chop' && st.item) msg = 'BOARD FULL! [E] EMPTY HAND';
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
    const base = k === K.BOAR_STEAK ? 60 : 70;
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
      this.cash += base / 2;
      this.addSusp(8);
      c.served = 1;
      this.say(c, 'WRONG?! 😠', '#FF9B3D');
      this.sfx('alert');
      this.popup(c, 1.5, `WRONG DISH! +$${base / 2} (+8% SUSP)`, '#FF9B3D');
    }
  }

  grabBody(p, b) {
    p.drag = b;
    b.by = p.id;
    this.placeDragged(p);
    if (this.tutStep === 3 && !this.tutReinforced) {
      this.tutReinforced = true;
      const t = this.freeTable();
      if (this.customers.length < 2 && t !== -1) {
        this.spawnCustomer(BOAR, t, K.BOAR_STEAK, false).routine = 999;
        this.popup(W.ENTRANCE, 1.5, 'HIDE THE BODY IN STALL!', ORANGE);
      }
    }
  }

  dropBody(p) {
    const b = p.drag;
    p.drag = null;
    Object.assign(b, { by: 0, x: p.x - p.fx * 0.45, z: p.z - p.fz * 0.45, r: p.r });
  }

  dropHeld(p) {
    const it = p.held;
    p.held = null;
    // Nudge clear of walls so evidence can never land out of reach.
    const at = { x: p.x + p.fx * 0.55, z: p.z + p.fz * 0.55 };
    W.collide(at, 0.12);
    Object.assign(it, at, { y: 0.05, fly: null });
    this.items.push(it);
  }

  bonkOrMop(p) {
    if (p.cd > 0) return;
    p.cd = 0.25;
    this.events.push({ t: 'w', id: p.id });

    const c = this.nearest(this.customers, p, 1.72, (x) => !x.served && x.st !== S.LEAVING && x.st !== S.SEATED);
    if (c) return this.bonk(c);

    const g = this.nearest(this.goos, p, 1.6);
    if (g) {
      g.scrub = Math.min(1, g.scrub + 0.55);
      this.sfx('mop');
      if (g.scrub >= 1) this.goos = this.goos.filter((x) => x !== g);
      return this.popup(g, 0.9, g.scrub >= 1 ? 'SPARKLING CLEAN!' : 'SCRUB!', SKY);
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
    this.bodies.push({ id: this.nextId++, sp: c.sp, x: c.x, z: c.z, r: 0, hidden: false, by: 0 });
    const ev = this.makeItem(c.sp === BOAR ? K.BOAR_CAP : K.DEER_CASE);
    Object.assign(ev, { x: c.x + 0.42, y: 0.05, z: c.z + 0.15 });
    this.items.push(ev);
    this.goos.push({ id: this.nextId++, sp: c.sp, x: c.x, z: c.z, scrub: 0 });
  }

  toss(p) {
    if (p.drag) return this.popup(p, 1.5, 'TOO HEAVY TO TOSS!', ORANGE);
    if (!p.held) return;
    const it = p.held;
    p.held = null;
    const end = {
      x: Math.min(Math.max(p.x + p.fx * 2.5, -5.8), 5.8),
      z: Math.min(Math.max(p.z + p.fz * 2.5, -3.9), 3.6),
    };
    W.collide(end, 0.12);
    it.fly = { t: 0, x0: p.x, z0: p.z, x1: end.x, z1: end.z };
    Object.assign(it, { x: p.x, y: 0.8, z: p.z });
    this.items.push(it);
  }

  // ---------------------------------------------------------------- snapshot
  /** Plain data for rendering and for the network. */
  snapshot() {
    return {
      tick: this.tick, state: this.state, night: this.night, time: r2(this.time), cash: this.cash,
      susp: r2(this.suspicion), floor: this.floor, served: this.served, bonks: this.bonks, burned: this.burned,
      stars: this.stars, won: this.won, tut: this.tutStep, ev: this.evidenceCount(),
      soda: this.soda, wet: r2(this.wet), radio: r2(this.radio),
      players: [...this.players.values()].map((p) => ({
        id: p.id, slot: p.slot, x: r3(p.x), z: r3(p.z), r: r3(p.r), fx: r3(p.fx), fz: r3(p.fz), mv: p.mv,
        held: p.held ? [p.held.id, p.held.k] : null, drag: p.drag ? p.drag.id : 0,
      })),
      customers: this.customers.map((c) => ({
        id: c.id, sp: c.sp, x: r3(c.x), y: c.y, z: r3(c.z), r: r3(c.r), st: c.st, mv: c.mv, table: c.table,
        dish: c.dish, left: Math.ceil(c.left), served: c.served, label: c.label, col: c.col,
      })),
      items: this.items.map((i) => ({ id: i.id, k: i.k, x: r3(i.x), y: r3(i.y), z: r3(i.z), fly: !!i.fly })),
      bodies: this.bodies.filter((b) => !b.hidden).map((b) => ({ id: b.id, sp: b.sp, x: r3(b.x), z: r3(b.z), r: r3(b.r), by: b.by })),
      goos: this.goos.map((g) => ({ id: g.id, sp: g.sp, x: r3(g.x), z: r3(g.z), scrub: g.scrub })),
      stations: this.stations.map((s) => ({ item: s.item ? [s.item.id, s.item.k] : null, prog: r2(s.prog), proc: s.proc })),
      hides: this.hides.map((h) => (h.body ? 1 : 0)),
    };
  }
}
