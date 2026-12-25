// A chef that plays the whole game by the same inputs as a person, lessons included. Its brain is shared/cook.js. Used to check
// that every level can be won and to set the star goals:  node tests/bot.js [runs per level] [level]
import { Sim, S, K, ACT, DT, isChoppable } from '../shared/sim.js';
import { Cook } from '../shared/cook.js';
import { tossSpot } from '../shared/toss.js';
import { dist } from '../shared/util.js';
import { LEVELS } from '../shared/levels.js';
import { pathToFileURL } from 'node:url';

export class Bot extends Cook {
  constructor(sim, id, skill) { super(sim, sim.players.get(id), skill); }
  special() {
    const { sim, p } = this;
    if (!(sim.lesson === 'toss' && p.held && isChoppable(p.held.k))) return false;
    this.throwIt();
    return true;
  }
  choose() {
    const homework = this.sim.lesson ? this.study() : undefined;
    return homework !== undefined ? homework : super.choose();
  }

  /** Throw what it holds onto a free board: step back, turn towards it, hold the key until the ring lies there. */
  throwIt() {
    const { sim, p } = this, board = sim.stations.findIndex((s) => s.kind === 'chop' && !s.item), s = sim.stations[board];
    if (!s) return sim.command(this.id, 0, 0, 0); // it is on its way there
    const d = dist(p, s) || 1, to = [(s.x - p.x) / d, (s.z - p.z) / d];
    const at = tossSpot(p, p.held.k, p.aim, { map: sim.map, chefs: sim.players.values(), stations: sim.stations, menu: sim.cfg.menu });
    if (p.aim > 0) return sim.command(this.id, 0, 0, at.station >= 0 || p.aim >= 1 ? 0 : ACT.AIM);
    if (d < 1.9) { const q = this.path(p, { x: s.x, z: s.z + 2.6 })?.[0] || p, l = dist(p, q) || 1; return sim.command(this.id, (q.x - p.x) / l, (q.z - p.z) / l, 0); }
    sim.command(this.id, ...to, p.fx * to[0] + p.fz * to[1] > 0.99 ? ACT.TOSS | ACT.AIM : 0);
  }

  /** Do what the current lesson asks. Returns undefined when ordinary play gets there by itself. */
  study() {
    const { sim, p } = this, { map, lesson } = sim, star = sim.customers.find((c) => c.id === sim.star), drop = { at: () => p, act: ACT.TOSS };
    if (lesson === 'unzip') return p.held ? drop : this.use(sim.stations.find((s) => s.kind === 'hook' && s.body && !s.body.flat) || sim.stations[map.station('hook')]);
    if (lesson === 'zap') return p.held ? drop : star?.on === 'chair' ? this.use(sim.stations[map.station('chair')]) : null;
    if (lesson === 'legs') return this.use(p.held ? sim.stations.find((s) => s.kind === 'plate' && !s.item) || sim.stations[map.station('incinerator')] : sim.stations[map.station('chair')]);
    if (lesson === 'peel') return p.held ? drop : star?.on === 'facial' ? this.use(sim.stations[map.station('facial')]) : null;
    if (lesson === 'skin' && !p.held && sim.stations[map.station('facial')].body) return this.use(sim.stations[map.station('facial')]);
    if (lesson === 'saw') return p.held ? drop : star?.on === 'mind' ? this.use(sim.stations[map.station('mind')]) : null;
    if (lesson === 'scoop') return !p.held ? this.use(sim.stations[map.station('mind')]) : p.held.k === K.BRAIN ? this.use(sim.stations.find((s) => s.kind === 'grill' && !s.item)) : drop;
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
