// How to run the diner: the brain of a chef that nobody plays. It sees what a person sees and presses the same keys (see
// command in sim.js). The robot from the night shop thinks with it (robot.js), and so do the bots that find out whether every
// level can be won (tests/bot.js). What differs between them are the small methods marked "hook".
import { S, K, P, ACT, DT, BURN_TIME, PLATE, RECIPES, SPECIES, accepts, chopped, dishOf, fits, grilled, isChoppable, isCutMeat, isEvidence, isGrilled, isPlate, isRawVeg, partOf, partsOf, rawOf, reachFor, sourceOf, speciesOf } from './sim.js';
import { copSees } from './police.js';
import { Nav, inside } from './world.js';
import { riderOf } from './rides.js';
import { dist } from './util.js';

const navs = new WeakMap();
/** Where a chef can walk on this map. */
export const navOf = (map) => navs.get(map) || navs.set(map, new Nav(map.solid, 0.31)).get(map);
const BIN = { [P.LETTUCE]: ['lettuce', K.LETTUCE], [P.TOMATO]: ['tomato', K.TOMATO], [P.CARROT]: ['carrot', K.CARROT] };

/**
 * A job: { at(), near, act, ok() } is where to go, how close, which key to press there and whether it still makes sense.
 * `station` has to be the one the key would use, `foe` is somebody to knock out, `goo` a mess to mop up, `guest` who gets the
 * plate, and `what` one word for it (see doing in robot.js).
 */
export class Cook {
  /** `think`: pause between two actions in seconds. `care`: looks out for witnesses before a blow or a drag. */
  constructor(sim, p, { think = 0.3, care = true } = {}) {
    Object.assign(this, { sim, p, id: p.id, think, care, wait: 0, job: null, age: 0, foe: null, sure: 0, held: 0, trash: null, still: 0, aside: 0, way: 0, last: { x: 0, z: 0 } });
    this.cooks = this.hunts = true; // what it takes care of: the food, and everything that nobody may see
    (sim.bots ??= []).push(this); // cooks who work together split the jobs
  }

  // ---- hooks
  /** Way points from `a` to `b`. */
  path(a, b) { return navOf(this.sim.map).path(a, b); }
  /** The next point on the way to `to`. */
  toward(to) { return this.path(this.p, to)?.[0] || to; }
  /** Something that comes before any job. Returns true when it took care of this tick. */
  special() { return false; }
  /** Everybody else who works here. */
  mates() { return [...this.sim.players.values()].filter((q) => q !== this.p); }
  /** Is somebody else about to use this? */
  leave() { return false; }
  /** The guests that are left for this cook to serve. */
  mine(guests) { return guests; }
  /** Somebody who should not see anything is in the house. */
  get alarm() { return !!this.sim.raid; }
  /** What to do with food that fits nowhere. */
  spare() { return this.tossed === this.p.held ? this.use(this.sim.stations.find((s) => s.kind === 'incinerator')) : { at: () => this.p, act: ACT.TOSS }; } // it lay in the way and was picked up again: gone for good
  /** Everything is prepared, the doors can open. */
  prepared() { return this.use(this.sim.map.openSign); }
  /** Metres per tick: whoever walks and gets less far than this is stuck. Against a belt with a body in tow it is a long way. */
  get crawl() { return this.p.drag ? 0.004 : 0.03; }
  /** Who gets the soda. */
  lure(seated) { return this.closest(seated); }

  tick() {
    const { sim, p } = this;
    this.wait -= DT;
    this.age += DT;
    this.sure -= DT; // how long it sticks to the decision to drag a body across
    this.held = p.drag && !p.mv ? this.held + DT : 0;
    if (this.held > 3) this.sure = 5; // waiting does not get any better, risk it
    if (this.foe) return this.attack();
    if (this.special()) return;
    if (p.work >= 0) return sim.command(this.id, 0, 0, 0); // chopping
    if (!this.job || this.age > 0.35 || !(this.job.ok?.() ?? true)) { this.job = this.choose(); this.age = 0; }
    let mx = 0, mz = 0, act = 0;
    const j = this.job;
    // Somebody is in the way: use things from where it stands if they are in reach, else step aside for a moment.
    this.still = p.mv && dist(p, this.last) < this.crawl ? this.still + DT : Math.max(0, this.still - DT * 2);
    this.last = { x: p.x, z: p.z };
    if (this.still > 0.35 && sim.players.size > 1) { this.still = 0; this.aside = 0.35; this.way = p.r + (p.slot % 2 ? 1 : -1) * 1.9; if (j) j.near = Math.max(j.near ?? 0.25, 0.95); }
    if ((this.aside -= DT) > 0 && !(j && dist(p, j.at()) < (j.near ?? 0.25))) return sim.command(this.id, Math.sin(this.way), Math.cos(this.way), 0);
    if (j) {
      const at = j.at();
      if (dist(p, at) > (j.near ?? 0.25)) {
        const w = this.toward(at), d = dist(p, w) || 1;
        [mx, mz] = [(w.x - p.x) / d, (w.z - p.z) / d];
      } else if (this.wait <= 0 && j.foe) {
        if (!j.alone || j.alone()) { this.foe = j.foe; this.job = null; this.age = 0; return this.attack(true); }
      } else if (j.station !== undefined && this.wait > -4 && reachFor(p, sim.map, sim).station !== j.station) { // turn towards it, or take what lies in the way
        j.near = Math.max(j.near ?? 0, 0.6); // a step to the side is fine while turning
        const s = sim.stations[j.station], d = dist(p, s) || 1;
        [mx, mz] = [(s.x - p.x) / d, (s.z - p.z) / d];
      } else if (this.wait <= 0 && j.act) {
        act = j.act;
        if (act === ACT.TOSS) this.tossed = p.held;
        this.wait = this.think;
        if (j.sure) this.sure = 4;
        this.job = null;
      }
    }
    sim.command(this.id, mx, mz, act);
  }

  /** Raise the knife, stay close and let it fall. */
  attack(first = false) {
    const { sim, p, foe } = this, here = sim.customers.includes(foe) || sim.raid?.cop === foe, d = dist(p, foe);
    if (!here || d > 3.4 || this.age > 2.5) { this.foe = null; this.wait = this.think; return sim.command(this.id, 0, 0, 0); }
    const w = d > 1.1 ? this.toward(foe) : p, l = dist(p, w) || 1, go = w === p ? [0, 0] : [(w.x - p.x) / l, (w.z - p.z) / l];
    if (p.charge >= 1 && d < 1.6) { this.foe = null; this.wait = this.think * 0.5; return sim.command(this.id, 0, 0, 0); }
    sim.command(this.id, ...go, ACT.HOLD | (first || !p.charge ? ACT.BONK : 0));
  }

  closest(list) { return [...list].sort((a, b) => dist(a, this.p) - dist(b, this.p))[0]; }
  /** A free place to stand beside something. */
  front(o) {
    const nav = navOf(this.sim.map), { map } = this.sim;
    return [0.72, 0.8, 0.9, 1.1].flatMap((d) => [[0, d], [0, -d], [d, 0], [-d, 0], [d * 0.7, d * 0.7], [-d * 0.7, d * 0.7]]).map(([x, z]) => ({ x: o.x + x, z: o.z + z })).find((a) => nav.free(a.x, a.z) && !map.wallBetween(a.x, a.z, o.x, o.z)) || o;
  }
  /** Pick something up. What lies between furniture is taken from as close as it gets. */
  grab(i) { return { at: () => i, near: navOf(this.sim.map).free(i.x, i.z) ? 0.4 : 0.8, act: ACT.INTERACT, ok: () => this.sim.items.includes(i) }; }
  use(o, extra = {}) {
    const at = this.front(o), station = this.sim.stations.indexOf(o);
    return { at: () => at, act: ACT.INTERACT, ok: () => true, ...(station >= 0 && { station }), ...extra };
  }
  seen(q) { return this.sim.customers.some((c) => c.st !== S.PANIC && this.sim.canSee(c, q)); }
  /** Would anyone see a body pulled from `a` to `to`? Looks ahead along the paths guests are walking right now. */
  risky(to, a = this.p) {
    const { sim } = this, way = this.path(a, to) || [], pts = [];
    let at = { x: a.x, z: a.z }, left = 0;
    for (const q of way) {
      const d = dist(at, q);
      for (; left < d; left += 0.8) pts.push({ x: at.x + ((q.x - at.x) * left) / d, z: at.z + ((q.z - at.z) * left) / d }); // 0.8 m every quarter second
      left -= d;
      at = q;
    }
    return sim.customers.some((c) => {
      if (c.st === S.LEAVING || c.st === S.PANIC) return false;
      const g = { ...c, way: [...c.way] };
      let looks = c.notice / 0.25;
      return pts.some((q) => {
        if (sim.canSee(g, q)) { if (++looks >= sim.cfg.notice / 0.25) return true; } else looks = Math.max(0, looks - 1);
        for (let go = 0.56; go > 0 && g.way.length;) {
          const w = g.way[0], d = dist(g, w);
          if (d < 0.05) { g.way.shift(); continue; }
          const k = Math.min(go, d);
          g.fx = (w.x - g.x) / d;
          g.fz = (w.z - g.z) / d;
          g.x += g.fx * k;
          g.z += g.fz * k;
          go -= k;
        }
        if (!g.way.length && (g.st === S.GOING_RESTROOM || g.st === S.GOING_SMOKING)) Object.assign(g, { fx: sim.map[g.where].spots[g.at].fx, fz: sim.map[g.where].spots[g.at].fz });
        return false;
      });
    });
  }

  /** The way down from the room where `o` is: the chute in the restroom, the old well in the courtyard. */
  down(o) { const { chute, well, rooms } = this.sim.map; return chute && inside(rooms.restroom, o) ? chute : well && inside(rooms.alley, o) ? well : null; }
  /** A free hook for this body, if somebody waits for what it is stuffed with. */
  hookFor(b) {
    const { sim } = this;
    if (!b || b.flat) return null;
    const free = sim.stations.find((s) => s.kind === 'hook' && !s.body && !s.item), k = SPECIES[b.sp].fill;
    if (!free || !sim.customers.some((c) => !c.served && c.meat === b.sp && RECIPES[c.dish]?.fill && c.st !== S.PANIC && c.st !== S.LEAVING)) return null;
    const there = [...sim.allItems()].some((i) => i.k === k || i.k === grilled(k) || (isPlate(i.k) && partsOf(i.k - PLATE).some((q) => sourceOf(q)?.fill && sourceOf(q).sp === b.sp)));
    return there || sim.stations.some((s) => s.kind === 'hook' && s.body?.sp === b.sp && !s.body.flat) ? null : free;
  }

  /** Somebody waits for what only a ride makes: the lever while nobody looks, or a place close by when a guest is on the way there. */
  trap() {
    const { sim } = this, kind = sim.wantedRide(), st = kind && sim.stations.find((s) => s.kind === kind);
    if (!st || this.leave(st)) return null;
    const c = riderOf(sim, st);
    if (c?.cut?.includes(kind)) return null; // about to get up again, without a brain
    const quiet = () => !this.care || !sim.customers.some((w) => w !== c && sim.canSee(w, st));
    if (c) return quiet() ? this.use(st, { what: 'hunt', ok: () => riderOf(sim, st) === c && quiet() }) : { at: () => this.front(st), near: 0.4, what: 'hunt' };
    const soon = sim.customers.some((q) => q.where === kind && q.st === S.GOING_SMOKING);
    return soon ? { at: () => this.front(st), near: 0.8, what: 'hunt' } : null;
  }

  /** What to cook next. `want` lists dishes, most urgent first. Returns a job, or null when only waiting is left. */
  cook(want) {
    const { sim } = this, by = (list) => this.closest(list), all = (kind) => sim.stations.filter((s) => s.kind === kind), left = (s) => !this.leave(s);
    const counters = all('plate'), boards = all('chop'), grills = all('grill'), rides = sim.stations.filter((s) => s.ride), proc = all('processor')[0], taken = new Set();
    const others = this.mates().filter((q) => q.held).map((q) => q.held.k), crew = sim.bots.filter((b) => b !== this && b.job && !b.p.held);
    const planned = new Set(crew.map((b) => sim.stations[b.job.station])); // where the others are heading
    for (const s of sim.stations) if (this.leave(s)) planned.add(s);
    for (const s of planned) for (const [kind, k] of Object.values(BIN)) if (s?.kind === kind) others.push(k);
    const loose = sim.items.filter((i) => !i.fly && !isEvidence(i.k) && i.k !== K.BURNT && left(i));
    const pick = (i) => this.grab(i);
    for (const dish of want) {
      const need = RECIPES[dish].parts, whole = PLATE + need;
      if (others.includes(whole)) continue;
      const lies = loose.find((i) => i.k === whole);
      if (lies) return pick(lies);
      const spot = by(counters.filter((s) => s.item && !taken.has(s) && (mask(s) & need) === mask(s) && mask(s) !== 0).sort((a, b) => partsOf(mask(b)).length - partsOf(mask(a)).length).slice(0, 1)) || counters.find((s) => !s.item && !taken.has(s));
      if (!spot) continue;
      taken.add(spot);
      const have = spot.item ? mask(spot) : 0;
      if (have === need) {
        if (left(spot) && this.mine(sim.customers).some((c) => c.dish === dish && c.st === S.SEATED && !c.served)) return this.use(spot);
        continue;
      }
      for (const part of partsOf(need & ~have)) {
        if (others.some((k) => partOf(k) === part)) continue;
        if ([...boards, ...grills].some((s) => planned.has(s) && s.item && partOf(s.item.k) === part)) continue;
        const ready = by([...boards, ...grills, ...rides].filter((s) => s.item && partOf(s.item.k) === part && !(s.ride && planned.has(s)))) || loose.find((i) => partOf(i.k) === part);
        if (ready) return ready.kind ? this.use(ready) : pick(ready);
        if (part === P.BUN) return this.use(by(all('bun')));
        const from = sourceOf(part), meat = from ? from.sp : -1;
        if (from?.fill || from?.ride) { // off the hook or the ride and straight on the grill
          const k = from.ride ? from.raw : SPECIES[meat].fill, hooks = (from.ride ? rides : all('hook')).filter(left), out = hooks.find((s) => s.item?.k === k) || loose.find((i) => i.k === k);
          if (grills.some((s) => s.item?.k === k) || others.includes(k)) continue;
          if (out) { if (grills.some((s) => !s.item)) return out.kind ? this.use(out) : pick(out); continue; }
          if (from.ride) continue; // somebody has to sit down there first, see trap
          const full = hooks.find((s) => s.body?.sp === meat && !s.body.flat && !s.item && ![...sim.players.values()].some((q) => q.work === sim.stations.indexOf(s)));
          if (full) return this.use(full);
          continue;
        }
        const raw = meat < 0 ? BIN[part][1] : rawOf(meat), sliced = chopped(raw);
        const started = boards.find((s) => s.item && s.item.k === raw && ![...sim.players.values()].some((q) => q.work === sim.stations.indexOf(s)));
        if (started) return this.use(started);
        if (boards.some((s) => s.item?.k === raw) || others.includes(sliced)) continue;
        if (meat >= 0) { // what is chopped goes on the grill first: somebody may be waiting for the board
          const cut = boards.find((s) => s.item?.k === sliced && left(s)) || loose.find((i) => i.k === sliced);
          if (grills.some((s) => s.item?.k === sliced)) continue;
          if (cut) { if (grills.some((s) => !s.item)) return cut.kind ? this.use(cut) : pick(cut); continue; }
        }
        if (others.includes(raw)) continue;
        if (!boards.some((s) => !s.item)) { // clear the board
          const full = boards.find((s) => !isChoppable(s.item.k) && !want.some((d) => RECIPES[d].parts & partOf(s.item.k))); // nobody needs it right now
          if (!full || (isCutMeat(full.item.k) && !grills.some((s) => !s.item))) continue;
          if (partOf(full.item.k) && !counters.some((s) => !s.item)) this.trash = full.item;
          return this.use(full);
        }
        if (meat < 0) return this.use(by(all(BIN[part][0])));
        if (proc.item?.k === raw && left(proc)) return this.use(proc);
        const l = loose.find((i) => i.k === raw);
        if (l) return pick(l);
      }
    }
    // Every counter holds something that nobody asked for: throw one away.
    const wrong = want.length && counters.every((s) => s.item) && counters.find((s) => !want.some((d) => (mask(s) & RECIPES[d].parts) === mask(s)));
    if (wrong) { this.trash = wrong.item; return this.use(wrong); }
    // Several cooks got in each other's way: every board holds something ready that fits nowhere.
    const jam = want.length && sim.players.size > 1 && this.still <= 0 && !others.length && boards.every((s) => s.item && !isChoppable(s.item.k)) && boards.find((s) => !isCutMeat(s.item.k) && !planned.has(s) && !want.some((d) => counters.some((q) => q.item && isPlate(q.item.k) && (mask(q) & RECIPES[d].parts) === mask(q) && partOf(s.item.k) & RECIPES[d].parts & ~mask(q))));
    if (jam) { this.trash = jam.item; return this.use(jam); }
    return null;
    function mask(s) { return s.item.k - PLATE; }
  }

  choose() {
    const { sim, p, cooks, hunts } = this, { map, cfg } = sim, by = (list) => this.closest(list), left = (o) => !this.leave(o);
    const one = (kind) => sim.stations[map.station(kind)], all = (kind) => sim.stations.filter((s) => s.kind === kind), grills = all('grill'), boards = all('chop'), counters = all('plate');
    const proc = one('processor'), loose = sim.bodies.filter((b) => (!b.hung || b.flat) && !b.stuck), subject = p.drag || loose.find((b) => !b.hidden) || loose[0], procFree = accepts(proc, subject ? subject.sp : sim.wanted());
    const spots = sim.hides.filter((h) => !h.body), cop = sim.raid?.cop, copNear = this.alarm;
    const wants = this.mine(sim.customers.filter((c) => !c.served && c.table >= 0 && c.st !== S.PANIC && c.st !== S.LEAVING));
    const seated = wants.filter((c) => c.st === S.SEATED).sort((a, b) => a.left - b.left);
    const aside = (s) => ({ at: () => this.front(s), near: 0.4 });

    if (p.drag) {
      if (sim.cart === 0 && procFree && inside(map.rooms.restroom, p) && !map.chute) return this.use(map.cart);
      // Nobody sees it, so there is no hurry: leave the cart close by while the processor is emptied.
      if (p.drag.cart) return procFree ? this.use(proc) : dist(p, proc) < 2.4 ? { at: () => p, act: ACT.INTERACT } : { at: () => this.front(proc), near: 0.4 };
      if (this.down(p)) return this.use(this.down(p));
      const hook = this.hookFor(p.drag), goal = hook || proc;
      const spot = by(spots), unsafe = this.care && this.sure <= 0 && dist(p, goal) > 2.5 && (this.risky(this.front(goal)) || (copNear && dist(p, goal) > 4));
      if (hook && !unsafe) return this.use(hook);
      if ((!procFree || unsafe) && spot && dist(p, spot) < 5) return this.use(spot, { near: 0.5 });
      if (unsafe && !this.seen(p) && !(cop && copSees(sim, cop, p))) return procFree ? null : { at: () => p, act: ACT.INTERACT }; // wait for a quiet moment, or let go and empty the processor first
      if (procFree) return this.use(proc);
      return spot ? this.use(spot, { near: 0.5 }) : { at: () => p, act: ACT.INTERACT };
    }
    if (p.held) {
      const k = p.held.k, dish = dishOf(k), drop = this.spare(), free = (s) => !s.item && left(s);
      const safe = k === K.CASE && sim.suspicion < 40 && !copNear && !(seated[0]?.left < 14) && by(boards.filter(free));
      if (safe) return this.use(safe); // there is cash in it
      if (isEvidence(k) || k === K.BURNT || p.held === this.trash) return this.use(one('incinerator'));
      if (isChoppable(k)) { const b = by(boards.filter(free)); return b ? this.use(b) : isRawVeg(k) ? this.use(one(Object.values(BIN).find((q) => q[1] === k)[0])) : aside(boards[0]); }
      if (isCutMeat(k)) { const g = by(grills.filter(free)); return g ? this.use(g) : aside(grills[0]); }
      if (partOf(k)) {
        const orders = [...seated, ...wants].map((c) => RECIPES[c.dish].parts), mask = (s) => (s.item ? s.item.k - PLATE : 0);
        const good = (s, list) => fits(mask(s), partOf(k), cfg.menu) && list.some((r) => (r & (mask(s) | partOf(k))) === (mask(s) | partOf(k)));
        const c = by(counters.filter((s) => s.item && good(s, orders))) || by(counters.filter((s) => !s.item)) || by(counters.filter((s) => good(s, cfg.menu.map((d) => RECIPES[d].parts))));
        return c ? this.use(c) : drop;
      }
      const give = (c) => ({ at: () => sim.approach(c), act: ACT.INTERACT, ok: () => c.st === S.SEATED && !c.served, near: 0.35, guest: c });
      if (k === K.SODA) return seated.length ? give(this.lure(seated)) : null;
      const c = dish && (seated.find((q) => q.dish === dish || dish === 'special') || seated.find((q) => q.blank)), room = by(counters.filter((s) => !s.item));
      if (c) return give(c);
      return dish && wants.some((q) => q.dish === dish) ? this.wait > -6 ? { at: () => ({ x: map.tables[0].x, z: map.tables[0].z + 1 }), near: 0.5 } : room ? this.use(room) : null : room ? this.use(room) : drop;
    }

    const body = hunts && by(sim.bodies.filter((b) => !b.hidden && !b.by && !b.stuck && left(b))), clear = (o) => o.cart || !this.care || !this.risky(this.front(proc), o);
    if (hunts) {
      if (cop && cop.st !== 'leave' && cop.call > 0 && !cop.helmet && !cop.used && dist(cop, p) < 6 && !copSees(sim, cop, p)) return { at: () => cop, near: 1.3, foe: cop, ok: () => sim.raid?.cop === cop };
      const witness = by(sim.customers.filter((c) => c.st === S.PANIC));
      if (witness && dist(witness, p) < 4) return { at: () => witness, near: 1.5, foe: witness, ok: () => sim.customers.includes(witness) };
      const goo = by(sim.goos.filter((g) => !sim.bots.some((b) => b !== this && b.p !== p && b.job?.goo === g)));
      const mop = goo && { goo, at: () => goo, near: 1.2, act: ACT.BONK, what: 'clean', ok: () => sim.goos.includes(goo) }, clue = by(sim.items.filter((i) => isEvidence(i.k) && !i.fly && left(i)));
      if (map.rooms.cellar && (goo || clue) && (!body || (inside(map.rooms.cellar, body) && body.wake > 12)) && !(this.down(p) && sim.bodies.some((b) => !b.hidden && this.down(b)))) return mop || { ...this.grab(clue), what: 'clean' }; // nobody finds the body down there, but they do find this
      if (body && (((procFree || this.hookFor(body)) && (clear(body) || (sim.cart === 0 && inside(map.rooms.restroom, body)))) || spots.some((h) => dist(h, body) < 5) || this.down(body))) return { at: () => body, near: 1.1, act: ACT.INTERACT, what: 'haul', ok: () => !body.by && !body.hidden };
      if (mop) return mop;
      const roast = !body && sim.stations.find((s) => s.ride && s.item && left(s)); // whoever still sits there must not be seen
      if (roast) return this.use(roast);
      if (body && proc.item && boards.some((b) => !b.item)) return this.use(proc); // the body has to go in there
      if (clue) return { ...this.grab(clue), what: 'clean' };
    }

    // Before the doors open: one salad on every counter and a board with something ready.
    if (sim.state === 'prep') {
      const easy = ['garden', 'crunch', 'rainbow'].filter((d) => cfg.menu.includes(d)).slice(0, 2);
      const ahead = cooks && this.cook(counters.map((_, i) => easy[i % easy.length]).filter((d, i) => !counters[i].item || dishOf(counters[i].item.k) !== d));
      if (ahead && !(ahead.station !== undefined && sim.stations[ahead.station].kind === 'plate')) return ahead;
      return this.prepared();
    }

    const urgent = seated.filter((c) => c.left < 14);
    if (cooks) {
      const shut = boards.find((b) => b.item?.k === K.CASE && left(b) && ![...sim.players.values()].some((q) => q.work === sim.stations.indexOf(b)));
      if (shut) return this.use(shut); // somebody left it there
      const burning = grills.find((g) => g.item && (g.item.k === K.BURNT || (isGrilled(g.item.k) && g.prog > BURN_TIME - 3)));
      if (burning) return this.use(burning);
    }
    if (hunts) {
      if (body?.cart && proc.item) { // something else is in the processor and every board is full: make room
        const full = boards.find((b) => !isChoppable(b.item.k)) || boards[0];
        return this.use(full);
      }
      const waking = sim.hides.find((h) => h.body && h.body.wake < 9);
      if (waking && procFree && !copNear && clear(this.front(waking))) return this.use(waking, { near: 0.5, sure: true, what: 'haul' });
      if (waking && waking.body.wake < 4.5 && !waking.body.snoozed) return this.use(waking, { near: 0.6, act: ACT.BONK, what: 'haul' });
      const racks = all('hook'), empty = racks.find((s) => s.body?.flat && !s.item && (racks.every((q) => q.body) || wants.some((c) => c.meat === s.body.sp && !RECIPES[c.dish].fill)));
      if (empty && procFree && !urgent.length) return this.use(empty, { what: 'haul' });
    }
    if (proc.item && !urgent.length && ((subject && !procFree) || wants.some((c) => c.meat === speciesOf(proc.item.k))) && left(proc)) {
      const full = boards.every((b) => b.item) && boards.find((b) => !isChoppable(b.item.k));
      if (!full) return this.use(proc);
      if (isCutMeat(full.item.k) && grills.some((g) => !g.item)) return this.use(full);
    }
    const next = cooks ? this.cook([...seated, ...wants.filter((c) => c.st !== S.SEATED)].map((c) => c.dish)) : null;
    if (!hunts) return next || this.rest(seated, counters);
    const trap = !copNear && !loose.some((b) => !b.hung && !b.hidden) && !urgent.length && this.trap();
    if (trap) return trap;
    const need = sim.wanted(), stash = by(sim.hides.filter((h) => h.body));
    if (stash && procFree && !copNear && clear(this.front(stash))) return this.use(stash, { near: 0.5, sure: true, what: 'haul' });

    // Hunt only for an order: every body is a risk. Somebody alone, or about to be.
    const prey = need >= 0 && !copNear && !loose.some((b) => !b.hung) && by(sim.customers.filter((c) => c.sp === need && [S.IN_RESTROOM, S.IN_SMOKING, S.LOOKING].includes(c.st) && left(c)));
    const visitor = prey && sim.customers.some((c) => c !== prey && c.where === prey.where && (c.st === S.GOING_RESTROOM || c.st === S.GOING_SMOKING || c.st === S.SEARCHING));
    if (prey && !visitor && (procFree || spots.length || this.down(prey)) && !urgent.length) {
      return { at: () => prey, near: 1.2, foe: prey, alone: () => !this.care || !sim.customers.some((w) => w !== prey && sim.canSee(w, prey)), ok: () => sim.customers.includes(prey) };
    }
    if (next) return next;
    const soon = need >= 0 && !copNear && by(sim.customers.filter((c) => c.sp === need && (c.st === S.GOING_RESTROOM || c.st === S.GOING_SMOKING) && left(c)));
    if (soon) return { at: () => map[soon.where].mid, near: 0.6, what: 'hunt' };
    const spit = by(sim.splats);
    if (spit) return { at: () => spit, near: 0.9, act: ACT.BONK, what: 'clean', ok: () => sim.splats.includes(spit) };
    if (need >= 0 && !copNear && sim.soda && one('soda') && seated.some((c) => c.sp === need) && procFree && this.think < 1) return this.use(one('soda'));
    return this.rest(seated, counters);
  }

  /** Nothing to do. Returns a job all the same when two plates for the same order block everything else. */
  rest(seated, counters) {
    if (this.wait < -10 && seated.length && counters.every((s) => s.item)) { this.trash = counters[0].item; return this.use(counters[0]); }
    return null;
  }
}
