// The night shop between two shifts. The chefs walk in, pick things from the stands and leave by the east door.
// Money and everything that was ever bought live in the browser of each player (public/progress.js). So a purchase here is
// only an event, { t: 'b', who, id }: the page of that player pays and then tells the sim what is in the bag now.
import { GEAR } from './gear.js';
import { shopMap } from './world.js';
import { dist } from './util.js';

const [GOLD, GREEN, SKY] = ['#FFD23F', '#5CE66E', '#7AE0FF'];
const TALK = ['FELL OFF A SPACESHIP. HONEST!', 'NO QUESTIONS, NO RECEIPTS!', 'THAT ONE? ALMOST NEW!', 'FOR YOU? BEST PRICE IN THE GALAXY!', 'I NEVER SAW YOU EITHER!', 'NICE KNIFE. I SELL A NICER ONE!'];

/** Walk in. `goTo` is the level the way out leads to, 0 means back to the level board. */
export function enterShop(sim, goTo) {
  sim.startLevel(goTo || sim.level);
  sim.callRobot(false); // it waits outside
  Object.assign(sim, { state: 'shop', goTo, map: shopMap(), stations: [], hides: [], duck: null, due: [], talk: 0 });
  for (const p of sim.players.values()) Object.assign(p, sim.map.spawns[p.slot], { r: Math.PI / 2, fx: 1, fz: 0, ready: false });
}

/** What the use key would do at `p`: a stand, the way out or a word with the keeper. Used by the sim and to draw the prompts. */
export function shopTarget(p, map) {
  let best = null, bd = Infinity;
  const look = (kind, o, reach) => {
    const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), q = d - 0.4 * ((dx * Math.sin(p.r) + dz * Math.cos(p.r)) / (d || 1));
    if (d < reach && q < bd) { bd = q; best = { kind, o }; }
  };
  for (const s of map.stands) look('stand', s, 1.35);
  look('exit', map.exit, 1.25);
  look('keeper', map.till, 1.45);
  return best;
}

export function shopUse(sim, p) {
  const t = shopTarget(p, sim.map);
  if (!t) return;
  if (t.kind === 'stand') return sim.events.push({ t: 'b', who: p.id, id: t.o.id });
  if (t.kind === 'keeper') { sim.sfx('chitter'); return sim.popup(sim.map.keeper, 2, TALK[sim.talk++ % TALK.length], '#FFFFFF'); }
  p.ready = !p.ready;
  sim.sfx(p.ready ? 'open' : 'sign');
  const left = [...sim.players.values()].filter((q) => !q.ready).length;
  if (left) return sim.popup(p, 1.8, p.ready ? 'READY!' : 'NOT YET!', p.ready ? GREEN : GOLD);
  leaveShop(sim);
}
export function leaveShop(sim) {
  if (sim.state !== 'shop') return;
  if (sim.goTo) sim.startLevel(sim.goTo);
  else { sim.state = 'left'; sim.events.push({ t: 'x' }); }
}

const gap = (sim, p) => Math.min(...sim.map.stands.map((s) => dist(s, p)));
/** Show both chefs what somebody just put into the bag. */
export function cheer(sim, old, bags) {
  for (const b of bags) {
    const was = old.find((o) => o.who === b.who), p = sim.players.get(b.who) || [...sim.players.values()].sort((q, o) => gap(sim, q) - gap(sim, o))[0];
    if (!was || !p) continue;
    const tool = b.gear.find((id) => !was.gear.includes(id)), thing = Object.keys(b.kit).find((id) => b.kit[id] > (was.kit[id] || 0)), id = tool || thing;
    if (id) sim.popup(p, 2.1, `${GEAR[id].name.toUpperCase()}!`, tool ? GOLD : SKY);
  }
}
