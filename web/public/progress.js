// Stars, best takings and finished lessons, kept in this browser. Works without storage too, it just forgets.
import { LEVELS } from '../shared/levels.js';

const KEY = 'bite-and-hide';
const data = { stars: {}, cash: {}, learned: [] };
try {
  const old = JSON.parse(localStorage.getItem(KEY)) || {};
  for (let n = 1; n <= LEVELS.length; n++) {
    if (old.stars?.[n] > 0) data.stars[n] = Math.min(3, Math.trunc(old.stars[n]));
    if (old.cash?.[n] > 0) data.cash[n] = Math.trunc(old.cash[n]);
  }
  if (Array.isArray(old.learned)) data.learned = old.learned.filter((l) => typeof l === 'string');
} catch { /* private mode or damaged data: start fresh */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* no storage */ } };

const everything = new URLSearchParams(location.search).get('levels') === 'all'; // for testing: opens every level
export const starsOf = (n) => data.stars[n] || 0;
export const bestOf = (n) => data.cash[n] || 0;
export const isOpen = (n) => everything || n === 1 || starsOf(n - 1) > 0 || starsOf(n) > 0;
/** The furthest level that can be played. */
export const furthest = () => { let n = LEVELS.length; while (!isOpen(n)) n--; return n; };
export const learned = () => [...data.learned];

export function learn(id) {
  if (data.learned.includes(id)) return;
  data.learned.push(id);
  save();
}
/** @returns {boolean} true when this is a new best */
export function record(n, stars, cash) {
  const best = stars > 0 && cash > bestOf(n);
  if (stars > starsOf(n)) data.stars[n] = stars;
  if (best) data.cash[n] = cash;
  save();
  return best;
}
