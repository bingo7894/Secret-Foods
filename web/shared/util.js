// Small maths shared by the rules, and what a guest can be doing.
export const S = {
  ENTERING: 0, SEATED: 1, GOING_RESTROOM: 2, IN_RESTROOM: 3,
  GOING_SMOKING: 4, IN_SMOKING: 5, LEAVING: 6, PANIC: 7, SEARCHING: 8, LOOKING: 9,
  CHECKING: 10, // got up to look at something odd, see minds.js
};
export const VISION_HALF_ANGLE = (52 * Math.PI) / 180;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const r2 = (v) => Math.round(v * 100) / 100;
export const r3 = (v) => Math.round(v * 1000) / 1000;
export function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
/** Fisher-Yates with the caller's random numbers. Shuffles in place. */
export function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
