// Stars, best takings, dares, savings, shop gear and finished lessons, kept in this browser. Works without storage too, it just forgets.
import { LEVELS } from '../shared/levels.js';
import { GEAR } from '../shared/gear.js';
import { DARE_PAY, daresOf } from '../shared/twists.js';

const KEY = 'bite-and-hide', RULES = 2; // RULES goes up when takings and lessons are no longer comparable
const data = { rules: RULES, stars: {}, cash: {}, learned: [], saved: 0, gear: {}, dares: {} }; // gear: { mop: true } is in use, false is put away; dares: { 3: ['happy'] }
try {
  const old = JSON.parse(localStorage.getItem(KEY)) || {};
  for (let n = 1; n <= LEVELS.length; n++) {
    if (old.stars?.[n] > 0) data.stars[n] = Math.min(3, Math.trunc(old.stars[n]));
    if (old.rules === RULES && old.cash?.[n] > 0) data.cash[n] = Math.trunc(old.cash[n]);
    if (Array.isArray(old.dares?.[n])) data.dares[n] = daresOf(LEVELS[n - 1]).map((d) => d.key).filter((k) => old.dares[n].includes(k));
  }
  if (old.rules === RULES && Array.isArray(old.learned)) data.learned = old.learned.filter((l) => typeof l === 'string');
  // Whoever played before the shop opened starts with their best takings.
  data.saved = old.saved >= 0 ? Math.trunc(old.saved) : Object.values(data.cash).reduce((a, v) => a + v, 0);
  for (const id of Object.keys(GEAR)) if (typeof old.gear?.[id] === 'boolean') data.gear[id] = old.gear[id];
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
const gear = everything ? {} : data.gear;
export const savings = () => data.saved;
export const owns = (id) => id in gear;
/** What the chef takes to the next shift. */
export const gearInUse = () => Object.keys(gear).filter((id) => gear[id]);
/** Money from a shift that was not raided. */
export function earn(cash) { data.saved += cash; save(); }
export function buy(id) {
  if (owns(id) || (!everything && data.saved < GEAR[id].price)) return false;
  if (!everything) data.saved -= GEAR[id].price;
  gear[id] = true;
  save();
  return true;
}
export function toggleGear(id) { gear[id] = !gear[id]; save(); }
/** @returns {boolean} true when this is a new best */
export function record(n, stars, cash) {
  const best = stars > 0 && cash > bestOf(n);
  if (stars > starsOf(n)) data.stars[n] = stars;
  if (best) data.cash[n] = cash;
  save();
  return best;
}
