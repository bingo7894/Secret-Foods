// Stars, best takings, dares, savings, shop gear and finished lessons, kept in this browser. Works without storage too, it just forgets.
import { LEVELS } from '../shared/levels.js';
import { GEAR, validKit } from '../shared/gear.js';
import { DARE_PAY, daresOf } from '../shared/twists.js';
import { ORDERS } from '../shared/robot.js';

const KEY = 'bite-and-hide', RULES = 3; // RULES goes up when best takings are no longer comparable
const data = { rules: RULES, stars: {}, cash: {}, learned: [], saved: 0, gear: {}, kit: {}, dares: {}, bot: ORDERS[0] }; // gear: { mop: true } is in use, false is put away; kit: { cake: 2 }; dares: { 3: ['happy'] }
try {
  const old = JSON.parse(localStorage.getItem(KEY)) || {};
  for (let n = 1; n <= LEVELS.length; n++) {
    if (old.stars?.[n] > 0) data.stars[n] = Math.min(3, Math.trunc(old.stars[n]));
    if (old.rules === RULES && old.cash?.[n] > 0) data.cash[n] = Math.trunc(old.cash[n]);
    if (Array.isArray(old.dares?.[n])) data.dares[n] = daresOf(LEVELS[n - 1]).map((d) => d.key).filter((k) => old.dares[n].includes(k));
  }
  if (old.rules >= 2 && Array.isArray(old.learned)) data.learned = old.learned.filter((l) => typeof l === 'string');
  // Whoever played before the shop opened starts with their best takings.
  data.saved = old.saved >= 0 ? Math.trunc(old.saved) : old.rules >= 2 ? Object.values(old.cash || {}).reduce((a, v) => a + (Math.trunc(v) || 0), 0) : 0;
  for (const id of Object.keys(GEAR)) if (GEAR[id].kind === 'tool' && typeof old.gear?.[id] === 'boolean') data.gear[id] = old.gear[id];
  data.kit = validKit(old.kit);
  if (ORDERS.includes(old.bot)) data.bot = old.bot;
} catch { /* private mode or damaged data: start fresh */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* no storage */ } };

const everything = new URLSearchParams(location.search).get('levels') === 'all'; // for testing: opens every level
export const starsOf = (n) => data.stars[n] || 0;
export const bestOf = (n) => data.cash[n] || 0;
export const isOpen = (n) => everything || n === 1 || starsOf(n - 1) > 0 || starsOf(n) > 0;
/** The furthest level that can be played. */
export const furthest = () => { let n = LEVELS.length; while (!isOpen(n)) n--; return n; };
export const learned = () => [...data.learned];

/** Was this dare of level n met before? */
export const dared = (n, key) => !!data.dares[n]?.includes(key);
/** A dare was met. Each one pays once. @returns {number} what it pays now */
export function meetDare(n, key) {
  if (dared(n, key)) return 0;
  (data.dares[n] ??= []).push(key);
  data.saved += DARE_PAY;
  save();
  return DARE_PAY;
}

export function learn(id) {
  if (data.learned.includes(id)) return;
  data.learned.push(id);
  save();
}
// ---- the shop. With ?levels=all everything is free, and nothing of it is saved.
export const freeShop = everything;
const gear = everything ? {} : data.gear, kit = everything ? {} : data.kit;
export const savings = () => data.saved;
export const owns = (id) => id in gear;
/** What the chef takes to the next shift. */
export const gearInUse = () => Object.keys(gear).filter((id) => gear[id]);
/** Treats and gadgets in the bag: { cake: 2 }. */
export const kitInBag = () => ({ ...kit });
/** One of them was used up at work. */
export function useUp(id) {
  if (!(kit[id] > 0)) return;
  if (!--kit[id]) delete kit[id];
  save();
}
/** Money from a shift that was not raided. */
export function earn(cash) { data.saved += cash; save(); }
/** What keeps somebody from buying this: 'full' bag, already 'mine', 'poor', or '' when nothing does. */
export const hurdle = (id) => (owns(id) ? 'mine' : (kit[id] || 0) >= (GEAR[id].max ?? 1) ? 'full' : !everything && data.saved < GEAR[id].price ? 'poor' : '');
export function buy(id) {
  if (hurdle(id)) return false;
  if (!everything) data.saved -= GEAR[id].price;
  if (GEAR[id].kind === 'tool') gear[id] = true;
  else kit[id] = (kit[id] || 0) + 1;
  save();
  return true;
}
export function toggleGear(id) { gear[id] = !gear[id]; save(); }
/** What the robot was last told to take care of. */
export const botOrders = () => data.bot;
export function orderBot(what) { data.bot = what; save(); }
/** @returns {boolean} true when this is a new best */
export function record(n, stars, cash) {
  const best = stars > 0 && cash > bestOf(n);
  if (stars > starsOf(n)) data.stars[n] = stars;
  if (best) data.cash[n] = cash;
  save();
  return best;
}
