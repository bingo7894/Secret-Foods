// A simple chef that plays by the same inputs as a person. Used to check that every level can be won and to set
// the star goals:  node tests/bot.js [runs per level] [level]
import { Sim, S, K, ACT, DT, BURN_TIME, isDish, isEvidence, isPrepped, isRaw } from '../shared/sim.js';
import { Nav, inside } from '../shared/world.js';
import { LEVELS } from '../shared/levels.js';
import { pathToFileURL } from 'node:url';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const navs = new Map();
const navOf = (map) => {
  if (!navs.has(map)) navs.set(map, new Nav(map.solid, 0.31));
  return navs.get(map);
};

export class Bot {
  /** `think`: pause between two actions in seconds. `care`: looks out for witnesses before a bonk or a drag. */
  constructor(sim, id, { think = 0.3, care = true } = {}) {
    Object.assign(this, { sim, p: sim.players.get(id), id, think, care, wait: 0, job: null, age: 0 });
  }

  tick() {
    const { sim, p } = this;
    this.wait -= DT;
    this.age += DT;
    if (!this.job || this.age > 0.35 || !(this.job.ok?.() ?? true)) { this.job = this.choose(); this.age = 0; }
    let mx = 0, mz = 0, act = 0;
    const j = this.job;
    if (j) {
      const at = j.at();
      if (dist(p, at) > (j.near ?? 0.25)) {
        const w = navOf(sim.map).path(p, at)?.[0] || at, d = dist(p, w) || 1;
        [mx, mz] = [(w.x - p.x) / d, (w.z - p.z) / d];
      } else if (this.wait <= 0 && j.act) {
        act = j.act;
        this.wait = this.think;
        this.job = null;
      }
    }
    sim.command(this.id, mx, mz, act);
  }

  /** A free place to stand beside something. */
  front(o) {
    const nav = navOf(this.sim.map);
    return [0.72, 0.9, 1.1].flatMap((d) => [[0, d], [d, 0], [-d, 0], [0, -d]]).map(([x, z]) => ({ x: o.x + x, z: o.z + z })).find((a) => nav.free(a.x, a.z)) || o;
  }
  use(o, extra = {}) {
    const at = this.front(o);
    return { at: () => at, act: ACT.INTERACT, ok: () => true, ...extra };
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
        if (!g.way.length && (g.st === S.GOING_RESTROOM || g.st === S.GOING_SMOKING)) Object.assign(g, { fx: sim.map[g.where].fx, fz: sim.map[g.where].fz });
        return false;
      });
    });
  }

  /** Do what the current lesson asks. Returns undefined when ordinary play gets there by itself. */
  study() {
    const { sim, p } = this, { map, lesson } = sim, star = sim.customers.find((c) => c.id === sim.star), drop = { at: () => p, act: ACT.TOSS };
    const place = { hide: 'stall', alley: 'dumpster', chute: 'chute', belt: 'belt' }[lesson];
    if (place) {
      if (p.drag) {
        if (place === 'chute') return this.use(map.chute);
        if (place === 'belt') return { at: () => ({ x: map.belt.x0 + 1.5, z: (map.belt.z0 + map.belt.z1) / 2 }), near: 0.4, act: ACT.INTERACT };
        return this.use(sim.hides.find((h) => h.kind === place), { near: 0.5 });
      }
      if (p.held) return drop;
      const body = sim.bodies.find((b) => !b.hidden);
      if (body) return map.onBelt(body) ? null : { at: () => body, near: 1.1, act: ACT.INTERACT };
      return star && (star.st === S.IN_RESTROOM || star.st === S.IN_SMOKING) ? { at: () => star, near: 1.2, act: ACT.BONK } : null;
    }
    if (lesson === 'soda') {
      if (p.held?.k === K.SODA) return star?.st === S.SEATED ? { at: () => sim.approach(star), near: 0.35, act: ACT.INTERACT } : null;
      return p.held ? drop : this.use(sim.stations[map.station('soda')]);
    }
    if (lesson === 'radio') return p.held ? drop : star?.st === S.SEATED && sim.radio <= 0 ? this.use(map.radio) : null;
    if (lesson === 'sign') return p.held ? drop : { ...this.use(map.sign.dock), act: star?.st === S.GOING_RESTROOM && sim.wet <= 0 ? ACT.INTERACT : 0 };
    if (lesson === 'spit') return sim.splats[0] ? { at: () => sim.splats[0], near: 0.9, act: ACT.BONK } : null;
    return undefined;
  }

  choose() {
    const { sim, p } = this, { map } = sim;
    const homework = sim.lesson ? this.study() : undefined;
    if (homework !== undefined) return homework;
    const one = (kind) => sim.stations[map.station(kind)], grills = sim.stations.filter((s) => s.kind === 'grill');
    const proc = one('processor'), chop = one('chop'), procFree = !proc.item && proc.proc < 0;
    const by = (list) => [...list].sort((a, b) => dist(a, p) - dist(b, p))[0];
    const spots = sim.hides.filter((h) => !h.body);
    const wants = sim.customers.filter((c) => !c.served && c.table >= 0 && c.st !== S.PANIC && c.st !== S.LEAVING);
    const seated = wants.filter((c) => c.st === S.SEATED);

    if (p.drag) {
      if (map.chute && inside(map.rooms.restroom, p)) return this.use(map.chute);
      const spot = by(spots), unsafe = this.care && dist(p, proc) > 2.5 && this.risky(this.front(proc));
      if ((!procFree || unsafe) && spot && dist(p, spot) < 5) return this.use(spot, { near: 0.5 });
      if (unsafe && !this.seen(p)) return null; // stay out of sight until the way is clear
      if (procFree) return this.use(proc);
      return spot ? this.use(spot, { near: 0.5 }) : null;
    }
    if (p.held) {
      const k = p.held.k;
      if (isEvidence(k) || k === K.BURNT) return this.use(one('incinerator'));
      if (isRaw(k)) return chop.item ? { at: () => this.front(chop), near: 0.4 } : this.use(chop);
      if (isPrepped(k)) {
        const g = grills.find((q) => !q.item);
        return g ? this.use(g) : { at: () => this.front(grills[0]), near: 0.4 };
      }
      const give = (c) => ({ at: () => sim.approach(c), act: ACT.INTERACT, ok: () => c.st === S.SEATED && !c.served, near: 0.35 });
      if (k === K.SODA) return seated.length ? give(by(seated)) : null;
      const c = by(seated.filter((q) => q.dish === k)) || (wants.some((q) => q.dish === k) ? null : by(seated));
      return c ? give(c) : { at: () => ({ x: map.tables[0].x, z: map.tables[0].z + 1 }), near: 0.5 };
    }

    const witness = by(sim.customers.filter((c) => c.st === S.PANIC));
    if (witness && dist(witness, p) < 4) return { at: () => witness, near: 1.4, act: ACT.BONK, ok: () => sim.customers.includes(witness) };
    const body = by(sim.bodies.filter((b) => !b.hidden && !b.by)), clear = (o) => !this.care || !this.risky(this.front(proc), o);
    if (body && ((procFree && clear(body)) || spots.some((h) => dist(h, body) < 5) || (map.chute && inside(map.rooms.restroom, body)))) return { at: () => body, near: 1.1, act: ACT.INTERACT, ok: () => !body.by && !body.hidden };
    const goo = by(sim.goos);
    if (goo) return { at: () => goo, near: 1.2, act: ACT.BONK, ok: () => sim.goos.includes(goo) };
    const clue = by(sim.items.filter((i) => isEvidence(i.k) && !i.fly));
    if (clue) return { at: () => clue, near: 0.9, act: ACT.INTERACT, ok: () => sim.items.includes(clue) };

    const done = grills.find((g) => g.item && (g.item.k === K.BURNT || (isDish(g.item.k) && (seated.length || g.prog > BURN_TIME - 3))));
    if (done) return this.use(done);
    if (chop.item && (isRaw(chop.item.k) || grills.some((g) => !g.item))) return this.use(chop);
    const waking = sim.hides.find((h) => h.body && h.body.wake < 9);
    if (waking && procFree && clear(this.front(waking))) return this.use(waking, { near: 0.5 });
    if (waking && waking.body.wake < 4.5 && !waking.body.snoozed) return this.use(waking, { near: 0.6, act: ACT.BONK });
    const cooking = sim.stations.filter((s) => s.item && s.kind !== 'crate' && s.kind !== 'processor').length;
    if (proc.item && !chop.item && cooking < 3) return this.use(proc);
    if (one('crate').item && !chop.item) return this.use(one('crate'));
    const stash = by(sim.hides.filter((h) => h.body));
    if (stash && procFree && clear(this.front(stash))) return this.use(stash, { near: 0.5 });
    const food = sim.items.find((i) => !i.fly && !isEvidence(i.k) && i.k !== K.BURNT);
    if (food) return { at: () => food, near: 0.9, act: ACT.INTERACT, ok: () => sim.items.includes(food) };

    // Hunt only when the kitchen runs dry: every extra body is a risk. Somebody alone, or about to be.
    const stock = sim.stations.reduce((n, s) => n + (s.item ? 1 + s.more : 0) + (s.proc >= 0 ? 1 : 0), 0) + sim.bodies.length;
    if (stock > 1 || sim.bodies.length) return null;
    const prey = by(sim.customers.filter((c) => !c.served && [S.IN_RESTROOM, S.IN_SMOKING, S.LOOKING].includes(c.st)));
    const visitor = prey && sim.customers.some((c) => c !== prey && c.where === prey.where && (c.st === S.GOING_RESTROOM || c.st === S.GOING_SMOKING || c.st === S.SEARCHING));
    if (prey && !visitor && (procFree || spots.length)) {
      const alone = !this.care || !sim.customers.some((w) => w !== prey && sim.canSee(w, prey));
      return { at: () => prey, near: 1.2, act: alone ? ACT.BONK : 0, ok: () => sim.customers.includes(prey) };
    }
    const soon = by(sim.customers.filter((c) => c.st === S.GOING_RESTROOM || c.st === S.GOING_SMOKING));
    if (soon) return { at: () => map[soon.where].spots[1], near: 0.6 };
    const spit = by(sim.splats);
    if (spit) return { at: () => spit, near: 0.9, act: ACT.BONK, ok: () => sim.splats.includes(spit) };
    if (sim.soda && one('soda') && seated.length && procFree && this.think < 1) return this.use(one('soda'));
    return null;
  }
}

/** Play one level to the end. */
export function playLevel(level, { seed = 1, lessons = false, chefs = 1, ...skill } = {}) {
  let s = seed * 7919;
  const rng = () => ((s = (s * 16807) % 2147483647) / 2147483647), sim = new Sim({ rng, level, lessons });
  const bots = Array.from({ length: chefs }, (_, i) => { sim.addPlayer(`b${i}`); return new Bot(sim, `b${i}`, skill); });
  sim.begin();
  let taught = 0;
  for (let i = 0; i < 900 / DT && sim.active; i++) {
    for (const b of bots) b.tick();
    sim.step();
    if (sim.lesson) taught += DT;
    sim.takeEvents();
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
