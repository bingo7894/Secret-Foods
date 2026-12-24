// Things from the supply shelf that a chef carries and uses up by hand: smoke, toys, sparkles, donuts, a disguise and cake.
// What is on the shelf is whatever the bags hold minus what is lying or being carried around, so nothing is lost before it is used.
import { K, isEvidence } from './food.js';
import { kindOfGear } from './gear.js';
import { S, dist } from './util.js';
import { soothe } from './minds.js';

const [GOLD, GREEN, SKY, PINK] = ['#FFD23F', '#5CE66E', '#7AE0FF', '#FF74B8'];
export const SMOKE_TIME = 6;
export const SMOKE_R = 1.7;
export const TOY_TIME = 6;
export const SPARKLE_R = 2.6;
export const DISGUISE_TIME = 25;
export const DONUT_TIME = 8;

export const GADGET_ITEM = { cake: K.CAKE, toy: K.TOY, donut: K.DONUT, smoke: K.SMOKE, sparkle: K.SPARKLE, disguise: K.DISGUISE };
const IDS = kindOfGear('gadget');
export const gadgetOf = (k) => IDS.find((id) => GADGET_ITEM[id] === k) || '';
const BURSTS = ['toy', 'smoke', 'sparkle']; // go off where they land

/** How many of each are left on the shelf. */
export function shelfStock(sim) {
  const out = {}, away = [...sim.items, ...[...sim.players.values()].map((p) => p.held)].filter((i) => i && !i.spent);
  if (sim.raccoon?.o?.held && !sim.raccoon.o.held.spent) away.push(sim.raccoon.o.held);
  for (const id of IDS) {
    const n = sim.bags.reduce((a, b) => a + (b.kit[id] || 0), 0) - away.filter((i) => i.k === GADGET_ITEM[id]).length;
    if (n > 0) out[id] = n;
  }
  return out;
}
/** One of these is used up for good: out of the bag of whoever brought it. Their page hears about it. */
export function spend(sim, id) {
  const bag = sim.bags.find((b) => b.kit[id] > 0);
  if (!bag) return;
  if (!--bag.kit[id]) delete bag.kit[id];
  sim.events.push({ t: 'u', who: bag.who, id });
}
function use(sim, item) {
  if (!item.spent) spend(sim, gadgetOf(item.k));
  item.spent = true;
}

/** The use key at the shelf: take what is on offer. With a gadget in hand it goes back and the next kind comes out. */
export function shelfUse(sim, p, st) {
  const held = p.held && gadgetOf(p.held.k), stock = shelfStock(sim);
  if (p.held && (!held || p.held.spent)) return false;
  if (held) { stock[held] = (stock[held] || 0) + 1; p.held = null; }
  const order = held ? [...IDS.slice(IDS.indexOf(held) + 1), ...IDS.slice(0, IDS.indexOf(held))] : st.item ? [gadgetOf(st.item.k), ...IDS] : IDS, next = order.find((id) => stock[id]);
  if (next) p.held = sim.makeItem(GADGET_ITEM[next]);
  else if (!held) { sim.sfx('sign'); sim.popup(st, 1.6, 'EMPTY! THE NIGHT SHOP FILLS IT', GOLD); return true; }
  sim.sfx('pick');
  restock(sim);
  return true;
}
/** Put something on the shelf for everybody to see. */
export function restock(sim) {
  const st = sim.stations.find((s) => s.kind === 'shelf');
  if (!st) return;
  const stock = shelfStock(sim), id = st.item && stock[gadgetOf(st.item.k)] ? gadgetOf(st.item.k) : IDS.find((i) => stock[i]);
  st.item = !id ? null : st.item?.k === GADGET_ITEM[id] ? st.item : sim.makeItem(GADGET_ITEM[id]);
}

/** The use key with a gadget in hand. Returns true when it did something. */
export function applyGadget(sim, p) {
  const id = p.held && gadgetOf(p.held.k);
  if (id === 'cake') {
    const c = sim.nearest(sim.customers, p, 2.05, (q) => q.st === S.SEATED);
    if (!c) return false;
    if (c.wolf || c.served) { sim.sfx('sign'); sim.popup(c, 1.8, c.wolf ? 'IT WANTS A REAL MEAL!' : 'ALREADY FULL!', GOLD); return true; }
    use(sim, p.held);
    p.held = null;
    c.left = c.max;
    soothe(sim, c);
    sim.tally.cakes++;
    sim.sfx('love');
    sim.popup(c, 1.5, 'CAKE! ALL THE TIME IN THE WORLD!', PINK);
    return true;
  }
  if (id === 'disguise') {
    const b = sim.nearest(sim.bodies, p, 1.7, (q) => !q.hidden && !q.cart && !q.by);
    if (!b) return false;
    if (b.fancy > 0) { sim.popup(b, 1.5, 'ALREADY PERFECT!', GOLD); return true; }
    use(sim, p.held);
    p.held = null;
    b.fancy = DISGUISE_TIME;
    sim.tally.dressed++;
    sim.sfx('sign');
    sim.sfx('ready');
    sim.popup(b, 1.6, 'JUST A TIRED GUEST! 25s', GREEN);
    return true;
  }
  return false;
}

/** Something a chef tossed leaves their hands. */
export function tossed(sim, it) { if (gadgetOf(it.k) === 'donut') use(sim, it); }
/** Something came down at its place, or hit somebody on the way. */
export function landed(sim, it) {
  const id = gadgetOf(it.k), at = { x: it.x, z: it.z };
  if (!BURSTS.includes(id)) return;
  use(sim, it);
  sim.items = sim.items.filter((x) => x !== it);
  if (id === 'smoke') {
    sim.clouds.push({ id: sim.nextId++, ...at, left: SMOKE_TIME });
    sim.sfx('burn');
    return sim.popup(at, 1.4, 'POOF! NOBODY SEES A THING!', SKY);
  }
  if (id === 'toy') {
    sim.toys.push({ id: sim.nextId++, ...at, left: TOY_TIME, beat: 0 });
    return sim.popup(at, 1.3, 'SQUEAK! LOOK OVER HERE!', GOLD);
  }
  const hit = (o) => dist(o, at) < SPARKLE_R, n = sim.goos.filter(hit).length + sim.splats.filter(hit).length + sim.items.filter((i) => isEvidence(i.k) && i.k !== K.RADIO && hit(i)).length;
  sim.goos = sim.goos.filter((o) => !hit(o));
  sim.splats = sim.splats.filter((o) => !hit(o));
  sim.items = sim.items.filter((i) => !(isEvidence(i.k) && i.k !== K.RADIO && hit(i)));
  sim.sfx('dare');
  sim.popup(at, 1.4, n ? 'SPOTLESS!' : 'SHINY! NOTHING TO CLEAN', n ? GREEN : GOLD);
}

export function updateGadgets(sim, dt) {
  for (const o of sim.clouds) o.left -= dt;
  sim.clouds = sim.clouds.filter((o) => o.left > 0);
  for (const o of sim.toys) { o.left -= dt; if ((o.beat -= dt) <= 0) { o.beat = 0.9; sim.sfx('squeak'); } }
  sim.toys = sim.toys.filter((o) => o.left > 0);
  for (const b of sim.bodies) if (b.fancy > 0 && (b.fancy -= dt) <= 0) { b.fancy = 0; sim.popup(b, 1.5, 'THE MOUSTACHE FELL OFF!', '#FF9B3D'); }
}
/** Is there smoke between two points, or around one of them? */
export function hazy(sim, a, b) {
  return sim.clouds.some((c) => {
    const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz, t = l ? Math.min(Math.max(((c.x - a.x) * dx + (c.z - a.z) * dz) / l, 0), 1) : 0;
    return Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z) < SMOKE_R;
  });
}
