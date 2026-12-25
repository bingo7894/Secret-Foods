// The robot from the night shop: a helper that cooks, serves, hunts and cleans up on its own. It is a chef like everybody else,
// with the same hands, the same knife and the same rules; only its keys are pressed by the brain in cook.js. On top of that
//   - it leaves alone what a person is about to use and whom they are about to serve or to knock out, and gets out of their way
//   - it stops a witness on the way to the door, by hand or with whatever it is holding
//   - it takes the other end of a heavy body, and picks food off the floor before an inspector sees it
// Lessons are for people: it waits until they are over. It does not count as a chef, so stars do not get dearer.
import { Cook, navOf } from './cook.js';
import { S, ACT, DT, K, SPECIES, dishOf, isEvidence, reachFor, towed, useful } from './sim.js';
import { foodOnFloor } from './inspector.js';
import { groundOf, running } from './twists.js';
import { tossSpot } from './toss.js';
import { inside } from './world.js';
import { dist } from './util.js';

export const BOT = 'bot'; // its id among the players
export const BOT_SLOT = 4; // people have 0 to 3
/** What it can be told to do: everything, only the food, or only what nobody may see. */
export const ORDERS = ['all', 'cook', 'dirty'];
const AWAKE = 4; // whoever has not moved for this many seconds does not need anything right now
const [CHEF, RUNNER] = [5.2, 4.4]; // m/s, a chef and a witness
const THROW = [1.3, 5.6]; // it throws at witnesses from this far
const REPLAN = 0.2; // seconds between two looks for a better way

/** Where it stands when a shift begins: in the kitchen, beside the others. */
export function robotSpot(map) {
  if (map.botSpot) return map.botSpot;
  const nav = navOf(map), [a, b] = [map.spawns[0], map.spawns[3]], mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  for (let r = 0.8; r < 5; r += 0.2) for (let i = 0; i < 16; i++) {
    const q = { x: mid.x + Math.cos(i * 0.3927) * r, z: mid.z + Math.sin(i * 0.3927) * r };
    if (inside(map.rooms.kitchen, q) && nav.free(q.x, q.z, 0.42) && map.spawns.every((s) => dist(s, q) > 0.8)) return (map.botSpot = q);
  }
  return (map.botSpot = { ...a });
}

export class Robot extends Cook {
  constructor(sim, p) {
    super(sim, p, { think: 0.3 });
    Object.assign(this, { home: { x: p.x, z: p.z }, quietFor: new Map(), claims: new Set(), trail: null, task: 'idle', since: 0 });
  }

  // ---- the people around
  awake(q, sec = AWAKE) { return (this.quietFor.get(q.id) ?? 0) < sec; }
  /** What people are about to use: what their key would do where they are, and one step further on. */
  watch() {
    const { sim, claims } = this, { map } = sim;
    claims.clear();
    for (const q of sim.people) {
      if (!this.awake(q) || q.down > 0 || q.daze > 0) continue;
      const free = !q.held && !q.drag && !q.lift;
      for (const step of q.mv ? [0, 0.9] : [0]) {
        const at = { ...q, x: q.x + q.fx * step, z: q.z + q.fz * step }, { station: i, hand } = reachFor(at, map, sim);
        if (i >= 0) { if (useful(map.stations[i].kind, sim.stations[i], q.held ? q.held.k : -1, !!q.drag) >= 1) claims.add(sim.stations[i]); } else if (hand) claims.add(hand.kind === 'hide' ? sim.hides[hand.i] : hand.o);
      }
      if (free) for (const c of sim.customers) if (c.st !== S.SEATED && (dist(q, c) < (q.charge > 0 ? 3.4 : 2.2) || (c.where && map[c.where] && dist(q, map[c.where].mid) < 1.9))) claims.add(c); // somebody is waiting for this one
    }
  }
  leave(o) { return this.claims.has(o); }
  mates() { return [...this.sim.players.values()].filter((q) => q !== this.p && this.awake(q, AWAKE * 2)); }
  /** Whoever carries a finished plate has one guest who waits for it. */
  mine(guests) {
    const theirs = new Set();
    for (const q of this.sim.people) {
      const dish = q.held && this.awake(q, AWAKE * 2) && dishOf(q.held.k), c = dish && guests.filter((g) => g.dish === dish && !g.served && !theirs.has(g)).sort((a, b) => dist(a, q) - dist(b, q))[0];
      if (c) theirs.add(c);
    }
    return theirs.size ? guests.filter((g) => !theirs.has(g)) : guests;
  }

  // ---- what the brain asks for
  path(a, b) { return navOf(this.sim.map).route(a, b); }
  /** Thinks about the way a few times a second, and walks on in between. */
  toward(to) {
    const { p } = this, t = this.trail;
    if (!t || (t.left -= DT) <= 0 || dist(t.to, to) > 0.3 || !t.way.length) this.trail = { to: { x: to.x, z: to.z }, left: REPLAN, way: this.path(p, to) || [{ x: to.x, z: to.z }] };
    const { way } = this.trail;
    while (way.length > 1 && dist(p, way[0]) < 0.12) way.shift();
    return way[0];
  }
  get alarm() { return !!this.sim.raid || !!this.sim.inspect?.who; }
  spare() { return this.use(this.sim.stations[this.sim.map.station('incinerator')]); }
  prepared() { return null; } // the doors are opened by people
  lure(seated) { const need = this.sim.wanted(); return this.closest(seated.filter((c) => c.sp === need && c.meat !== need && !c.urge)) || this.closest(seated); }

  tick() {
    const { sim, p } = this;
    for (const q of sim.people) this.quietFor.set(q.id, q.mv || q.work >= 0 || q.charge > 0 || q.aim > 0 ? 0 : (this.quietFor.get(q.id) ?? 0) + DT);
    this.cooks = sim.orders !== 'dirty';
    this.hunts = sim.orders !== 'cook';
    super.tick();
    const now = this.doing();
    this.since = now === this.task ? 0 : this.since + DT;
    if (this.since > 0.25) p.task = this.task = now; // not for every short thought in between
  }

  special() {
    const { sim, p } = this;
    if (p.lift) return this.follow();
    if (!p.held || !this.hunts || p.down > 0 || sim.lesson) return false;
    const c = p.aim > 0 ? this.aimed : this.closest(sim.foes.filter((q) => !this.leave(q) && dist(q, p) > THROW[0] && dist(q, p) < THROW[1] && !sim.map.wallBetween(p.x, p.z, q.x, q.z)));
    if (!c) return false;
    this.throwAt(c);
    return true;
  }
  /** Turn towards somebody who runs, and let go once the ring sits on them. */
  throwAt(c) {
    const { sim, p } = this, d = dist(p, c) || 1, to = [(c.x - p.x) / d, (c.z - p.z) / d];
    this.aimed = c;
    if (!p.aim) return sim.command(this.id, ...to, p.fx * to[0] + p.fz * to[1] > 0.97 ? ACT.TOSS | ACT.AIM : 0);
    const at = tossSpot(p, p.held.k, p.aim, { map: sim.map, chefs: sim.players.values(), foes: sim.foes, stations: sim.stations, menu: sim.cfg.menu, light: running(sim.twist) === 'zero' });
    sim.command(this.id, ...to, at.foe === c || p.aim >= 1 ? 0 : ACT.AIM);
  }
  /** At the other end of a body: walk along until it is where it has to go. */
  follow() {
    const { sim, p } = this, q = sim.players.get(p.lift.by), d = q ? dist(p, q) : 0;
    if (!q || !this.awake(q, 2.5)) sim.command(this.id, 0, 0, ACT.INTERACT); // they stopped for something else
    else if (d > 1.5) sim.command(this.id, (q.x - p.x) / d, (q.z - p.z) / d, 0);
    else sim.command(this.id, 0, 0, 0);
    return true;
  }

  choose() {
    const { sim, p, hunts } = this, idle = { at: () => this.home, near: 0.5, what: 'idle' };
    this.watch();
    if (sim.lesson) return idle;
    const free = !p.held && !p.drag;
    if (free && hunts) { const job = this.intercept() || this.lend(); if (job) return job; }
    if (free && sim.inspect) { const job = this.litter(); if (job) return job; }
    return super.choose() || (free && this.litter()) || idle;
  }

  /** Get to a witness before they get to the door. */
  intercept() {
    const { sim, p } = this;
    for (const c of sim.customers) {
      if (c.st !== S.PANIC || this.leave(c)) continue;
      let at = c, t = c.shock + c.dial + Math.max(0, c.stun);
      if (dist(p, c) < 3 && (c.stun > 0.4 || c.shock > 0.3 || c.dial > 0.3)) return { at: () => c, near: 1.4, foe: c, ok: () => sim.customers.includes(c) };
      for (const w of c.way) { // the first place on their way that it reaches in time to raise the knife
        const d = dist(at, w), n = Math.ceil(d / 0.7);
        for (let i = 1; i <= n; i++) {
          const q = { x: at.x + ((w.x - at.x) * i) / n, z: at.z + ((w.z - at.z) * i) / n };
          t += d / n / RUNNER;
          if ((dist(p, q) * 1.15) / CHEF + 0.35 < t) return { at: () => (dist(p, c) < 2.6 ? c : q), near: 1.3, foe: c, what: 'hunt', ok: () => sim.customers.includes(c) };
        }
        at = w;
      }
    }
    return null;
  }
  /** Somebody drags a body a long way: with a second pair of hands it goes at full speed. */
  lend() {
    const { sim, p } = this, q = sim.people.find((o) => o.drag && o.mv && towed(o.drag) !== null && SPECIES[o.drag.sp].drag < 0.9 && !groundOf(sim.map, sim.twist, o).light && dist(o, p) < 4.5 && dist(o, sim.stations[sim.map.station('processor')]) > 3), b = q?.drag;
    if (!b || sim.customers.some((c) => c.st === S.SEATED && !c.served && c.left < 14)) return null;
    return { at: () => b, near: 1.25, act: ACT.INTERACT, what: 'haul', ok: () => b.by === q.id && !b.help && dist(b, p) < 6 };
  }
  /** Food on the floor calls the inspector. */
  litter() {
    const i = this.closest(foodOnFloor(this.sim).filter((o) => !this.leave(o)));
    return i ? { ...this.grab(i), what: 'clean' } : null;
  }

  /** One word for what it is up to, for the tag above its head. */
  doing() {
    const { sim, p, job: j } = this;
    if (sim.lesson) return 'watch';
    if (p.lift || p.drag) return 'haul';
    if (this.foe || j?.foe || p.aim > 0) return 'hunt';
    if (p.work >= 0) return sim.stations[p.work].kind === 'hook' ? 'gut' : sim.stations[p.work].ride ? 'hunt' : 'cook';
    if (p.held) return isEvidence(p.held.k) || p.held.k === K.BURNT ? 'clean' : j?.guest ? 'serve' : 'cook';
    if (!j) return this.task;
    return j.what || (j.goo ? 'clean' : 'cook');
  }
}
