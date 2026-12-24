// A simple chef that plays by the same inputs as a person. Used to check that every level can be won and to set
// the star goals:  node tests/bot.js [runs per level] [level]
import { Sim, S, K, P, ACT, DT, BURN_TIME, PLATE, RECIPES, SPECIES, accepts, dishOf, fits, isChoppable, isCutMeat, isEvidence, isGrilled, isPlate, partOf, partsOf, reachFor, sourceOf } from '../shared/sim.js';
import { copSees } from '../shared/police.js';
import { tossSpot } from '../shared/toss.js';
import { Nav, inside } from '../shared/world.js';
import { LEVELS } from '../shared/levels.js';
import { pathToFileURL } from 'node:url';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const navs = new Map();
const navOf = (map) => {
  if (!navs.has(map)) navs.set(map, new Nav(map.solid, 0.31));
  return navs.get(map);
};
const BIN = { [P.LETTUCE]: ['lettuce', K.LETTUCE], [P.TOMATO]: ['tomato', K.TOMATO], [P.CARROT]: ['carrot', K.CARROT] };

export class Bot {
  /** `think`: pause between two actions in seconds. `care`: looks out for witnesses before a blow or a drag. */
  constructor(sim, id, { think = 0.3, care = true } = {}) {
    Object.assign(this, { sim, p: sim.players.get(id), id, think, care, wait: 0, job: null, age: 0, foe: null, sure: 0, held: 0, trash: null, still: 0, aside: 0, way: 0, last: { x: 0, z: 0 } });
    (sim.bots ??= []).push(this); // cooks who work together split the jobs
  }

  tick() {
    const { sim, p } = this;
    this.wait -= DT;
    this.age += DT;
    this.sure -= DT; // how long it sticks to the decision to drag a body across
    this.held = p.drag && !p.mv ? this.held + DT : 0;
    if (this.held > 3) this.sure = 5; // waiting does not get any better, risk it
    if (this.foe) return this.attack();
    if (sim.lesson === 'toss' && p.held && isChoppable(p.held.k)) return this.throwIt();
    if (p.work >= 0) return sim.command(this.id, 0, 0, 0); // chopping
    if (!this.job || this.age > 0.35 || !(this.job.ok?.() ?? true)) { this.job = this.choose(); this.age = 0; }
    let mx = 0, mz = 0, act = 0;
    const j = this.job;
    // Somebody is in the way: use things from where it stands if they are in reach, else step aside for a moment.
    this.still = p.mv && dist(p, this.last) < 0.03 ? this.still + DT : Math.max(0, this.still - DT * 2);
    this.last = { x: p.x, z: p.z };
    if (this.still > 0.35 && sim.players.size > 1) { this.still = 0; this.aside = 0.35; this.way = p.r + (p.slot % 2 ? 1 : -1) * 1.9; if (j) j.near = Math.max(j.near ?? 0.25, 0.95); }
    if ((this.aside -= DT) > 0 && !(j && dist(p, j.at()) < (j.near ?? 0.25))) return sim.command(this.id, Math.sin(this.way), Math.cos(this.way), 0);
    if (j) {
      const at = j.at();
      if (dist(p, at) > (j.near ?? 0.25)) {
        const w = navOf(sim.map).path(p, at)?.[0] || at, d = dist(p, w) || 1;
        [mx, mz] = [(w.x - p.x) / d, (w.z - p.z) / d];
      } else if (this.wait <= 0 && j.foe) {
        if (!j.alone || j.alone()) { this.foe = j.foe; this.job = null; this.age = 0; return this.attack(true); }
      } else if (j.station !== undefined && this.wait > -4 && reachFor(p, sim.map, sim).station !== j.station) { // turn towards it, or take what lies in the way
        j.near = Math.max(j.near ?? 0, 0.6); // a step to the side is fine while turning
        const s = sim.stations[j.station], d = dist(p, s) || 1;
        [mx, mz] = [(s.x - p.x) / d, (s.z - p.z) / d];
      } else if (this.wait <= 0 && j.act) {
        act = j.act;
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
    const w = d > 1.1 ? navOf(sim.map).path(p, foe)?.[0] || foe : p, l = dist(p, w) || 1, go = w === p ? [0, 0] : [(w.x - p.x) / l, (w.z - p.z) / l];
    if (p.charge >= 1 && d < 1.6) { this.foe = null; this.wait = this.think * 0.5; return sim.command(this.id, 0, 0, 0); }
    sim.command(this.id, ...go, ACT.HOLD | (first || !p.charge ? ACT.BONK : 0));
  }

  /** Throw what it holds onto a free board: step back, turn towards it, hold the key until the ring lies there. */
  throwIt() {
    const { sim, p } = this, board = sim.stations.findIndex((s) => s.kind === 'chop' && !s.item), s = sim.stations[board];
    if (!s) return sim.command(this.id, 0, 0, 0); // it is on its way there
    const d = dist(p, s) || 1, to = [(s.x - p.x) / d, (s.z - p.z) / d];
    const at = tossSpot(p, p.held.k, p.aim, { map: sim.map, chefs: sim.players.values(), stations: sim.stations, menu: sim.cfg.menu });
    if (p.aim > 0) return sim.command(this.id, 0, 0, at.station >= 0 || p.aim >= 1 ? 0 : ACT.AIM);
    if (d < 1.9) { const q = navOf(sim.map).path(p, { x: s.x, z: s.z + 2.6 })?.[0] || p, l = dist(p, q) || 1; return sim.command(this.id, (q.x - p.x) / l, (q.z - p.z) / l, 0); }
    sim.command(this.id, ...to, p.fx * to[0] + p.fz * to[1] > 0.99 ? ACT.TOSS | ACT.AIM : 0);
  }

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
    const { sim } = this, way = navOf(sim.map).path(a, to) || [], pts = [];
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

  /** Do what the current lesson asks. Returns undefined when ordinary play gets there by itself. */
  study() {
    const { sim, p } = this, { map, lesson } = sim, star = sim.customers.find((c) => c.id === sim.star), drop = { at: () => p, act: ACT.TOSS };
    if (lesson === 'unzip') return p.held ? drop : this.use(sim.stations.find((s) => s.kind === 'hook' && s.body && !s.body.flat) || sim.stations[map.station('hook')]);
    if (lesson === 'hang') {
      if (p.drag) return this.use(this.down(p) || sim.stations.find((s) => s.kind === 'hook' && !s.body));
      if (p.held) return drop;
      const body = sim.bodies.find((b) => !b.hidden);
      if (body) return { at: () => body, near: 1.1, act: ACT.INTERACT };
      return star && star.st === S.IN_RESTROOM ? { at: () => star, near: 1.2, foe: star } : null;
    }
    const place = { hide: 'stall', alley: 'dumpster', chute: 'chute', belt: 'belt' }[lesson];
    if (place || lesson === 'knife') {
      if (p.drag) {
        if (place === 'chute') return this.use(map.chute);
        if (place === 'belt') return { at: () => ({ x: map.belt.x0 + 1.5, z: (map.belt.z0 + map.belt.z1) / 2 }), near: 0.4, act: ACT.INTERACT };
        return this.use(sim.hides.find((h) => h.kind === place), { near: 0.5 });
      }
      if (p.held) return drop;
      const body = sim.bodies.find((b) => !b.hidden);
      if (body) return map.onBelt(body) ? null : { at: () => body, near: 1.1, act: ACT.INTERACT };
      return star && (star.st === S.IN_RESTROOM || star.st === S.IN_SMOKING) ? { at: () => star, near: 1.2, foe: star } : null;
    }
    if (lesson === 'toss') return p.held ? drop : this.use(sim.stations[map.station('lettuce')]);
    if (lesson === 'open') return p.held ? undefined : this.use(map.openSign);
    if (lesson === 'soda') {
      if (p.held?.k === K.SODA) return star?.st === S.SEATED ? { at: () => sim.approach(star), near: 0.35, act: ACT.INTERACT } : null;
      return p.held ? drop : this.use(sim.stations[map.station('soda')]);
    }
    if (lesson === 'radio') return p.held ? drop : star?.st === S.SEATED && sim.radio <= 0 ? this.use(map.radio) : null;
    if (lesson === 'sign') return p.held ? drop : { ...this.use(map.sign.dock), act: star?.st === S.GOING_RESTROOM && sim.wet <= 0 ? ACT.INTERACT : 0 };
    if (lesson === 'spit') return sim.splats[0] ? { at: () => sim.splats[0], near: 0.9, act: ACT.BONK } : null;
    return undefined;
  }

  /** The way down from the room where `o` is: the chute in the restroom, the old well in the courtyard. */
  down(o) { const { chute, well, rooms } = this.sim.map; return chute && inside(rooms.restroom, o) ? chute : well && inside(rooms.alley, o) ? well : null; }
  /** A free hook for this body, if somebody waits for what it is stuffed with. */
  hookFor(b) {
    const { sim } = this;
    if (!b || b.flat) return null;
    const free = sim.stations.find((s) => s.kind === 'hook' && !s.body && !s.item), k = SPECIES[b.sp].fill;
    if (!free || !sim.customers.some((c) => !c.served && c.meat === b.sp && RECIPES[c.dish]?.fill && c.st !== S.PANIC && c.st !== S.LEAVING)) return null;
    const there = [...sim.allItems()].some((i) => i.k === k || i.k === k + 4 || (isPlate(i.k) && partsOf(i.k - PLATE).some((q) => sourceOf(q)?.fill && sourceOf(q).sp === b.sp)));
    return there || sim.stations.some((s) => s.kind === 'hook' && s.body?.sp === b.sp && !s.body.flat) ? null : free;
  }

  /** What to cook next. `want` lists dishes, most urgent first. Returns a job, or null when only waiting is left. */
  cook(want) {
    const { sim, p } = this, by = (list) => [...list].sort((a, b) => dist(a, p) - dist(b, p))[0], all = (kind) => sim.stations.filter((s) => s.kind === kind);
    const counters = all('plate'), boards = all('chop'), grills = all('grill'), proc = all('processor')[0], taken = new Set();
    const others = [...sim.players.values()].filter((q) => q !== p && q.held).map((q) => q.held.k), crew = sim.bots.filter((b) => b !== this && b.job && !b.p.held);
    const planned = new Set(crew.map((b) => sim.stations[b.job.station])); // where the others are heading
    for (const s of planned) for (const [kind, k] of Object.values(BIN)) if (s?.kind === kind) others.push(k);
    const loose = sim.items.filter((i) => !i.fly && !isEvidence(i.k) && i.k !== K.BURNT);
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
        if (sim.customers.some((c) => c.dish === dish && c.st === S.SEATED && !c.served)) return this.use(spot);
        continue;
      }
      for (const part of partsOf(need & ~have)) {
        if (others.some((k) => partOf(k) === part)) continue;
        if ([...boards, ...grills].some((s) => planned.has(s) && s.item && partOf(s.item.k) === part)) continue;
        const ready = by([...boards, ...grills].filter((s) => s.item && partOf(s.item.k) === part)) || loose.find((i) => partOf(i.k) === part);
        if (ready) return ready.kind ? this.use(ready) : pick(ready);
        if (part === P.BUN) return this.use(by(all('bun')));
        const from = sourceOf(part), meat = from ? from.sp : -1;
        if (from?.fill) { // off the hook and straight on the grill
          const k = SPECIES[meat].fill, hooks = all('hook'), out = hooks.find((s) => s.item?.k === k) || loose.find((i) => i.k === k);
          if (grills.some((s) => s.item?.k === k) || others.includes(k)) continue;
          if (out) { if (grills.some((s) => !s.item)) return out.kind ? this.use(out) : pick(out); continue; }
          const full = hooks.find((s) => s.body?.sp === meat && !s.body.flat && !s.item && ![...sim.players.values()].some((q) => q.work === sim.stations.indexOf(s)));
          if (full) return this.use(full);
          continue;
        }
        const raw = meat < 0 ? BIN[part][1] : K.RAW_BOAR + meat;
        const started = boards.find((s) => s.item && s.item.k === raw && ![...sim.players.values()].some((q) => q.work === sim.stations.indexOf(s)));
        if (started) return this.use(started);
        if (boards.some((s) => s.item?.k === raw) || others.includes(raw + 4)) continue;
        if (meat >= 0) { // what is chopped goes on the grill first: somebody may be waiting for the board
          const cut = boards.find((s) => s.item?.k === raw + 4) || loose.find((i) => i.k === raw + 4);
          if (grills.some((s) => s.item?.k === raw + 4)) continue;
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
        if (proc.item?.k === raw) return this.use(proc);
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
    const { sim, p } = this, { map, cfg } = sim;
    const homework = sim.lesson ? this.study() : undefined;
    if (homework !== undefined) return homework;
    const one = (kind) => sim.stations[map.station(kind)], all = (kind) => sim.stations.filter((s) => s.kind === kind), grills = all('grill'), boards = all('chop'), counters = all('plate');
    const proc = one('processor'), loose = sim.bodies.filter((b) => !b.hung || b.flat), subject = p.drag || loose.find((b) => !b.hidden) || loose[0], procFree = accepts(proc, subject ? subject.sp : sim.wanted());
    const by = (list) => [...list].sort((a, b) => dist(a, p) - dist(b, p))[0];
    const spots = sim.hides.filter((h) => !h.body), cop = sim.raid?.cop, copNear = !!sim.raid;
    const wants = sim.customers.filter((c) => !c.served && c.table >= 0 && c.st !== S.PANIC && c.st !== S.LEAVING);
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
      const k = p.held.k, dish = dishOf(k), drop = { at: () => p, act: ACT.TOSS };
      if (isEvidence(k) || k === K.BURNT || p.held === this.trash) return this.use(one('incinerator'));
      if (isChoppable(k)) { const b = by(boards.filter((s) => !s.item)); return b ? this.use(b) : k >= K.LETTUCE ? this.use(one(Object.values(BIN).find((q) => q[1] === k)[0])) : aside(boards[0]); }
      if (isCutMeat(k)) { const g = by(grills.filter((q) => !q.item)); return g ? this.use(g) : aside(grills[0]); }
      if (partOf(k)) {
        const orders = [...seated, ...wants].map((c) => RECIPES[c.dish].parts), mask = (s) => (s.item ? s.item.k - PLATE : 0);
        const good = (s, list) => fits(mask(s), partOf(k), cfg.menu) && list.some((r) => (r & (mask(s) | partOf(k))) === (mask(s) | partOf(k)));
        const c = by(counters.filter((s) => s.item && good(s, orders))) || by(counters.filter((s) => !s.item)) || by(counters.filter((s) => good(s, cfg.menu.map((d) => RECIPES[d].parts))));
        return c ? this.use(c) : drop;
      }
      const give = (c) => ({ at: () => sim.approach(c), act: ACT.INTERACT, ok: () => c.st === S.SEATED && !c.served, near: 0.35 });
      if (k === K.SODA) return seated.length ? give(by(seated)) : null;
      const c = dish && seated.find((q) => q.dish === dish || dish === 'special'), free = by(counters.filter((s) => !s.item));
      if (c) return give(c);
      return dish && wants.some((q) => q.dish === dish) ? this.wait > -6 ? { at: () => ({ x: map.tables[0].x, z: map.tables[0].z + 1 }), near: 0.5 } : free ? this.use(free) : null : free ? this.use(free) : drop;
    }

    if (cop && cop.st !== 'leave' && cop.call > 0 && !cop.helmet && !cop.used && dist(cop, p) < 6 && !copSees(sim, cop, p)) return { at: () => cop, near: 1.3, foe: cop, ok: () => sim.raid?.cop === cop };
    const witness = by(sim.customers.filter((c) => c.st === S.PANIC));
    if (witness && dist(witness, p) < 4) return { at: () => witness, near: 1.5, foe: witness, ok: () => sim.customers.includes(witness) };
    const body = by(sim.bodies.filter((b) => !b.hidden && !b.by)), clear = (o) => o.cart || !this.care || !this.risky(this.front(proc), o);
    const goo = by(sim.goos.filter((g) => !sim.bots.some((b) => b !== this && b.p !== p && b.job?.goo === g)));
    const mop = goo && { goo, at: () => goo, near: 1.2, act: ACT.BONK, ok: () => sim.goos.includes(goo) }, clue = by(sim.items.filter((i) => isEvidence(i.k) && !i.fly));
    if (map.rooms.cellar && (goo || clue) && (!body || (inside(map.rooms.cellar, body) && body.wake > 12)) && !(this.down(p) && sim.bodies.some((b) => !b.hidden && this.down(b)))) return mop || this.grab(clue); // nobody finds the body down there, but they do find this
    if (body && (((procFree || this.hookFor(body)) && (clear(body) || (sim.cart === 0 && inside(map.rooms.restroom, body)))) || spots.some((h) => dist(h, body) < 5) || this.down(body))) return { at: () => body, near: 1.1, act: ACT.INTERACT, ok: () => !body.by && !body.hidden };
    if (mop) return mop;
    if (body && proc.item && boards.some((b) => !b.item)) return this.use(proc); // the body has to go in there
    if (clue) return this.grab(clue);

    // Before the doors open: one salad on every counter and a board with something ready.
    if (sim.state === 'prep') {
      const ahead = this.cook(counters.map((_, i) => ['garden', 'crunch'].filter((d) => cfg.menu.includes(d))[i % (cfg.menu.includes('crunch') ? 2 : 1)]).filter((d, i) => !counters[i].item || dishOf(counters[i].item.k) !== d));
      if (ahead && !(ahead.station !== undefined && sim.stations[ahead.station].kind === 'plate')) return ahead;
      return this.use(map.openSign);
    }

    const burning = grills.find((g) => g.item && (g.item.k === K.BURNT || (isGrilled(g.item.k) && g.prog > BURN_TIME - 3)));
    if (burning) return this.use(burning);
    if (body?.cart && proc.item) { // something else is in the processor and every board is full: make room
      const full = boards.find((b) => !isChoppable(b.item.k)) || boards[0];
      return this.use(full);
    }
    const waking = sim.hides.find((h) => h.body && h.body.wake < 9);
    if (waking && procFree && !copNear && clear(this.front(waking))) return this.use(waking, { near: 0.5, sure: true });
    if (waking && waking.body.wake < 4.5 && !waking.body.snoozed) return this.use(waking, { near: 0.6, act: ACT.BONK });
    const urgent = seated.filter((c) => c.left < 14), racks = all('hook');
    const empty = racks.find((s) => s.body?.flat && !s.item && (racks.every((q) => q.body) || wants.some((c) => c.meat === s.body.sp && !RECIPES[c.dish].fill)));
    if (empty && procFree && !urgent.length) return this.use(empty);
    if (proc.item && !urgent.length && ((subject && !procFree) || wants.some((c) => c.meat === proc.item.k))) {
      const full = boards.every((b) => b.item) && boards.find((b) => !isChoppable(b.item.k));
      if (!full) return this.use(proc);
      if (isCutMeat(full.item.k) && grills.some((g) => !g.item)) return this.use(full);
    }
    const next = this.cook([...seated, ...wants.filter((c) => c.st !== S.SEATED)].map((c) => c.dish));
    const need = sim.wanted(), stash = by(sim.hides.filter((h) => h.body));
    if (stash && procFree && !copNear && clear(this.front(stash))) return this.use(stash, { near: 0.5, sure: true });

    // Hunt only for an order: every body is a risk. Somebody alone, or about to be.
    const prey = need >= 0 && !copNear && !loose.some((b) => !b.hung) && by(sim.customers.filter((c) => c.sp === need && [S.IN_RESTROOM, S.IN_SMOKING, S.LOOKING].includes(c.st)));
    const visitor = prey && sim.customers.some((c) => c !== prey && c.where === prey.where && (c.st === S.GOING_RESTROOM || c.st === S.GOING_SMOKING || c.st === S.SEARCHING));
    if (prey && !visitor && (procFree || spots.length || this.down(prey)) && !urgent.length) {
      return { at: () => prey, near: 1.2, foe: prey, alone: () => !this.care || !sim.customers.some((w) => w !== prey && sim.canSee(w, prey)), ok: () => sim.customers.includes(prey) };
    }
    if (next) return next;
    const soon = need >= 0 && !copNear && by(sim.customers.filter((c) => c.sp === need && (c.st === S.GOING_RESTROOM || c.st === S.GOING_SMOKING)));
    if (soon) return { at: () => map[soon.where].mid, near: 0.6 };
    const spit = by(sim.splats);
    if (spit) return { at: () => spit, near: 0.9, act: ACT.BONK, ok: () => sim.splats.includes(spit) };
    if (need >= 0 && !copNear && sim.soda && one('soda') && seated.some((c) => c.sp === need && c.meat !== need) && procFree && this.think < 1) return this.use(one('soda'));
    if (this.wait < -10 && seated.length && counters.every((s) => s.item)) { this.trash = counters[0].item; return this.use(counters[0]); } // two plates for the same order block everything else
    return null;
  }
}

/** Play one level to the end. */
export function playLevel(level, { seed = 1, lessons = false, chefs = 1, gear = [], watch = null, ...skill } = {}) {
  let s = seed * 7919;
  const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647), sim = new Sim({ rng, level, lessons, gear });
  const bots = Array.from({ length: chefs }, (_, i) => { sim.addPlayer(`b${i}`); return new Bot(sim, `b${i}`, skill); });
  sim.begin();
  let taught = 0;
  for (let i = 0; i < 900 / DT && sim.active; i++) {
    for (const b of bots) b.tick();
    sim.step();
    if (sim.lesson) taught += DT;
    const events = sim.takeEvents();
    watch?.(sim, events, bots);
  }
  return { sim, taught };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const runs = Number(process.argv[2]) || 12, only = Number(process.argv[3]) || 0;
  const skills = { quick: { think: 0.25 }, normal: { think: 0.8 }, slow: { think: 1.4 } };
  const mid = (a, q) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];
  for (let n = 1; n <= LEVELS.length; n++) {
    if (only && n !== only) continue;
    const line = Object.entries(skills).map(([name, skill]) => {
      const r = Array.from({ length: runs }, (_, i) => playLevel(n, { seed: i + 1, ...skill }).sim);
      const cash = r.map((q) => (q.state === 'busted' ? 0 : q.cash)), avg = (f) => (r.reduce((a, q) => a + f(q), 0) / runs).toFixed(1);
      return `${name} $${mid(cash, 0.2)}/${mid(cash, 0.5)}/${mid(cash, 0.8)} bust ${r.filter((q) => q.state === 'busted').length} meals ${avg((q) => q.served)} bonks ${avg((q) => q.bonks)} floor ${avg((q) => q.floor)}`;
    });
    console.log(`${String(n).padStart(2)} ${LEVELS[n - 1].name.padEnd(15)} ${LEVELS[n - 1].stars.join('/').padEnd(12)} | ${line.join(' | ')}`);
  }
}
