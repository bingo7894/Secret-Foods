// Things from the night shop that a chef uses up during a shift: cake, toys, donuts, smoke, sparkles and a disguise.
// They sit in the chef's pocket, not in the hands. One key picks which one is on top (swap), another one uses it
// (useItem). Online everybody has a pocket of their own; chefs at one screen share what that screen has bought.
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
export const GIVE_REACH = 2.05; // to a guest at a table
export const DRESS_REACH = 1.7; // to a body on the floor

export const GADGET_ITEM = { cake: K.CAKE, toy: K.TOY, donut: K.DONUT, smoke: K.SMOKE, sparkle: K.SPARKLE, disguise: K.DISGUISE };
const IDS = kindOfGear('gadget');
export const gadgetOf = (k) => IDS.find((id) => GADGET_ITEM[id] === k) || '';
const BURSTS = ['toy', 'smoke', 'sparkle']; // go off where they land

const bagOf = (sim, p) => (p.bot ? null : sim.bags.find((b) => b.who === p.id) || sim.bags.find((b) => b.who === '')); // the robot has no pockets
/** What this chef has in the pocket: { smoke: 2 }, in shop order. */
export function pocketOf(sim, p) {
  const kit = bagOf(sim, p)?.kit || {};
  return Object.fromEntries(IDS.filter((id) => kit[id] > 0).map((id) => [id, kit[id]]));
}
/** The kind that comes after `id` in the pocket, or before it. */
const beside = (kit, id, step) => { const n = IDS.length, at = IDS.indexOf(id); return IDS.map((_, i) => IDS[(at + step * (i + 1) + n * 2) % n]).find((k) => kit[k]) || ''; };
/** What the item key would use now. When the last one of a kind is gone the next kind moves up. */
export function picked(sim, p, kit = pocketOf(sim, p)) { return kit[p.pick] ? p.pick : p.pick ? beside(kit, p.pick, 1) : Object.keys(kit)[0] || ''; }

/** One of these is used up for good. The page of whoever bought it hears about it. */
export function spend(sim, id, bag = sim.bags.find((b) => b.kit[id] > 0)) {
  if (!bag) return;
  if (!--bag.kit[id]) delete bag.kit[id];
  sim.events.push({ t: 'u', who: bag.who, id });
}

/** The switch key: the next kind in the pocket (step 1), or the one before (-1). */
export function swap(sim, p, step = 1) {
  const kit = pocketOf(sim, p), now = picked(sim, p, kit);
  p.pick = now && beside(kit, now, step);
  sim.sfx(p.pick ? 'pick' : 'sign');
  sim.events.push({ t: 'i', id: p.id, k: p.pick });
}

/** The item key. Works with full hands and with a body in tow. Nothing is used up when there is nobody to use it on. */
export function useItem(sim, p) {
  const id = picked(sim, p), nope = (at, text) => { sim.sfx('sign'); sim.popup(at, 1.8, text, GOLD); };
  if (!id) return nope(p, 'POCKETS EMPTY! TRY THE NIGHT SHOP');
  if (id === 'cake') {
    const c = sim.nearest(sim.customers, p, GIVE_REACH, (q) => q.st === S.SEATED && !q.wolf && !q.served) || sim.nearest(sim.customers, p, GIVE_REACH, (q) => q.st === S.SEATED);
    if (!c) return nope(p, 'CAKE? STAND BESIDE A GUEST!');
    if (c.wolf || c.served) return nope(c, c.wolf ? 'IT WANTS A REAL MEAL!' : 'ALREADY FULL!');
    c.left = c.max;
    soothe(sim, c);
    sim.tally.cakes++;
    sim.sfx('love');
    sim.popup(c, 1.5, 'CAKE! ALL THE TIME IN THE WORLD!', PINK);
  } else if (id === 'disguise') {
    const b = p.drag || sim.nearest(sim.bodies, p, DRESS_REACH, (q) => !q.hidden && !q.cart && !q.stuck && !(q.fancy > 0)) || sim.nearest(sim.bodies, p, DRESS_REACH, (q) => !q.hidden && !q.cart && !q.stuck);
    if (!b || b.cart) return nope(p, b ? 'NOBODY SEES IT UNDER THE CLOTH!' : 'STAND BESIDE A BODY!');
    if (b.fancy > 0) return nope(b, 'ALREADY PERFECT!');
    b.fancy = DISGUISE_TIME;
    sim.tally.dressed++;
    sim.sfx('sign');
    sim.sfx('ready');
    sim.popup(b, 1.6, 'JUST A TIRED GUEST! 25s', GREEN);
  } else sim.fling(p, sim.makeItem(GADGET_ITEM[id]));
  p.pick = id;
  spend(sim, id, bagOf(sim, p));
}

/** Something came down at its place, or hit somebody on the way. */
export function landed(sim, it) {
  const id = gadgetOf(it.k), at = { x: it.x, z: it.z };
  if (!BURSTS.includes(id)) return;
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
