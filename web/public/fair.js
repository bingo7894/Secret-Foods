// What only the night fair has: the ring in the big top, tents, stalls, lamps, balloons and the big wheel. Decoration only: whatever
// blocks the way is in shared/world.js, and the rides that guests can sit on are in rides.js.
import * as THREE from 'three';
import { kit } from './castle.js';
import { at, ball, box, cyl, lathe, rnd, slab, tube } from './shapes.js';

const [GOLD, CREAM, RED, WOOD, INK, STEEL] = ['#ffc933', '#fff0d4', '#e4454f', '#a4673f', '#2b1d42', '#cfd8e6'];
const [PINK, TEAL, VIOLET, BLUE] = ['#ff8fc4', '#3fc4b8', '#8a5cc2', '#4f8fe8'];
const BULBS = ['#ffd27a', PINK, '#7fe6dc', '#fff1a8'];
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

/** A round body in stripes: radius a at the top, b at the bottom, h high, its foot at y. */
function striped(add, x, y, z, a, b, h, n, colours, glow = 0) {
  for (let i = 0; i < n; i++) add(at(new THREE.CylinderGeometry(a, b, h, 3, 1, true, (i / n) * TAU, TAU / n), x, y + h / 2, z), colours[i % colours.length], 0.78, 0, glow, 'cloth');
}
/** Half round flaps that hang from the edge of a roof. */
function scallops(add, x, y, z, r, n, colours) {
  for (let i = 0; i < n; i++) { const w = r * Math.sin(Math.PI / n); add(at(at(new THREE.CylinderGeometry(w, w, 0.04, 10, 1, false, -Math.PI / 2, Math.PI), 0, 0, r * 0.985, Math.PI / 2), x, y, z, 0, ((i + 0.5) / n) * TAU), colours[i % colours.length], 0.78, 0, 0, 'cloth'); }
}
/** A string of lamps from a to b, both [x, y, z]. */
function string(add, a, b, n = 9, sag = 0.35) {
  const p = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * sag, lerp(a[2], b[2], t)];
  add(tube(Array.from({ length: 7 }, (_, i) => p(i / 6)), 0.013, { n: 20, sides: 4 }), INK, 0.8);
  for (let i = 0; i < n; i++) { const [x, y, z] = p((i + 0.5) / n); add(at(ball(0.055, 9, 7), x, y - 0.055, z), BULBS[i % 4], 0.4, 0, 2.2); }
}
/** A pole in candy stripes with a lamp on top. */
function pole(add, x, z, h, lamp = '#ffd27a') {
  add(at(cyl(0.045, 0.055, h, 10), x, h / 2 - 0.08, z), CREAM, 0.45);
  for (let y = 0.12; y < h - 0.1; y += 0.24) add(at(cyl(0.056, 0.058, 0.1, 10), x, y, z, 0.18), RED, 0.45);
  add(at(ball(0.13, 14, 10), x, h + 0.02, z), lamp, 0.4, 0, 2);
}
function tent(add, x, z, s, colours, n = 12) {
  striped(add, x, -0.1, z, 1.3 * s, 1.42 * s, 1.42 * s, n, colours);
  striped(add, x, 1.3 * s, z, 0.05 * s, 1.66 * s, 1.1 * s, n, colours);
  scallops(add, x, 1.3 * s, z, 1.66 * s, n, [...colours].reverse());
  add(at(slab(0.66 * s, 1.0 * s, 0.1, 0.03), x, 0.42 * s, z + 1.33 * s, -0.07), '#ffb45c', 0.8, 0, 0.9); // somebody is still awake in there
  for (const k of [-1, 1]) add(at(slab(0.2 * s, 1.06 * s, 0.06, 0.02), x + k * 0.33 * s, 0.44 * s, z + 1.38 * s, -0.07, 0, k * 0.12), colours[1], 0.8, 0, 0, 'cloth');
  add(at(cyl(0.022, 0.022, 0.7 * s, 6), x, 2.6 * s, z), STEEL, 0.3, 0.7);
  add(at(new THREE.ConeGeometry(0.13 * s, 0.46 * s, 3).rotateZ(-Math.PI / 2), x + 0.24 * s, 2.82 * s, z), GOLD, 0.8, 0, 0, 'cloth');
}
/** A bunch of balloons on strings, tied up at (x, y, z). */
function balloons(add, x, y, z, n, h = 1.1) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + x, r = i ? 0.16 + 0.05 * (i % 4) : 0, bx = x + Math.cos(a) * r, by = y + h + (i % 3) * 0.17 - r * 0.7, bz = z + Math.sin(a) * r, c = [RED, GOLD, BLUE, PINK, '#5ccf7a', VIOLET][i % 6];
    add(tube([[x, y, z], [lerp(x, bx, 0.45), lerp(y, by, 0.55), lerp(z, bz, 0.45)], [bx, by - 0.14, bz]], 0.005, { n: 8, sides: 3 }), CREAM, 0.7);
    add(at(ball(1, 16, 12).scale(0.13, 0.155, 0.13), bx, by, bz), c, 0.14, 0, 0.22);
    add(at(new THREE.ConeGeometry(0.03, 0.045, 7), bx, by - 0.165, bz), c, 0.2);
    add(at(ball(1, 7, 5).scale(0.02, 0.035, 0.012), bx + 0.05, by + 0.07, bz + 0.1, -0.5, 0.5), '#ffffff', 0.1, 0, 0.8);
  }
}
/** A prize from one of the stalls. It has seen things. */
function teddy(add, x, y, z, c, turn = 0, s = 1) {
  const put = (g, ...look) => add(at(g.scale(s, s, s), x, y, z, 0, turn), ...look), fur = [c, 0.85, 0, 0, 'fur'], pale = ['#ffe6c4', 0.85, 0, 0, 'fur'];
  put(at(ball(1, 16, 12).scale(0.15, 0.16, 0.13), 0, 0.15, 0), ...fur);
  put(at(ball(1, 14, 10).scale(0.095, 0.105, 0.05), 0, 0.15, 0.095), ...pale);
  put(at(ball(1, 18, 14).scale(0.14, 0.125, 0.125), 0, 0.385, 0.01), ...fur);
  put(at(ball(1, 12, 9).scale(0.062, 0.05, 0.05), 0, 0.355, 0.115), ...pale);
  put(at(ball(0.02, 8, 6), 0, 0.375, 0.163), INK, 0.3);
  for (const k of [-1, 1]) {
    put(at(ball(0.052, 12, 9), k * 0.1, 0.49, 0), ...fur);
    put(at(ball(1, 12, 9).scale(0.055, 0.1, 0.055), k * 0.155, 0.2, 0.05, -0.5, 0, k * 0.7), ...fur);
    put(at(ball(1, 12, 9).scale(0.065, 0.06, 0.11), k * 0.1, 0.055, 0.13, 0, k * 0.35), ...fur);
    if (k > 0) put(at(ball(0.017, 8, 6), 0.05, 0.415, 0.122), INK, 0.2);
    else for (const q of [-1, 1]) put(at(slab(0.045, 0.011, 0.012, 0.004), -0.052, 0.415, 0.128, 0, 0, q * 0.785), INK, 0.4); // one button is gone
  }
}
/** A stall with a counter, a striped roof and prizes on it. Its front is +z. */
function stall(d, x, z, turn, colours, prize) {
  const put = (g, ...look) => d.add(at(g, x, 0, z, 0, turn), ...look);
  put(at(slab(2.1, 0.75, 0.6, 0.04), 0, 0.32, 0), colours[0], 0.6);
  for (let i = 0; i < 7; i += 2) put(at(slab(0.29, 0.7, 0.02, 0.008), -0.9 + i * 0.3, 0.32, 0.302), colours[1], 0.6);
  put(at(slab(2.24, 0.08, 0.76, 0.03), 0, 0.72, 0), '#d9a066', 0.6, 0, 0, 'wood');
  for (const k of [-1, 1]) put(at(cyl(0.04, 0.04, 1.4, 8), k * 1.02, 1.0, -0.25), CREAM, 0.5);
  put(at(slab(2.1, 1.0, 0.06, 0.02), 0, 1.15, -0.42), '#3a2a5e', 0.8);
  for (let i = 0; i < 9; i++) {
    put(at(slab(0.27, 0.04, 1.0, 0.012), -1.08 + i * 0.27, 1.78, 0.02, 0.24), colours[i % 2], 0.78, 0, 0, 'cloth');
    put(at(cyl(0.135, 0.135, 0.035, 14), -1.08 + i * 0.27, 1.65, 0.5, Math.PI / 2), colours[i % 2], 0.78, 0, 0, 'cloth');
  }
  for (let i = 0; i < 7; i++) put(at(ball(0.045, 9, 7), -0.9 + i * 0.3, 1.5, -0.36), BULBS[i % 4], 0.4, 0, 2.2);
  prize((g, ...look) => put(g, ...look));
}
/** Hit the plate, ring the bell. */
function striker(add, x, z) {
  add(at(slab(0.95, 0.16, 0.8, 0.04), x, 0.0, z), VIOLET, 0.5);
  add(at(cyl(0.2, 0.22, 0.1, 22), x, 0.12, z + 0.18), RED, 0.4);
  add(at(cyl(0.12, 0.12, 0.115, 20), x, 0.12, z + 0.18), GOLD, 0.35, 0.4);
  add(at(slab(0.36, 2.6, 0.12, 0.03), x, 1.35, z - 0.25), CREAM, 0.5);
  for (let i = 0; i < 9; i++) add(at(slab(0.34 - i * 0.0, 0.2, 0.03, 0.01), x, 0.35 + i * 0.25, z - 0.185), ['#4f8fe8', '#3fc4b8', '#5ccf7a', '#b9d84e', '#ffd23f', '#ffb02e', '#ff8a3d', '#ff5a3d', '#e4303f'][i], 0.5, 0, i > 6 ? 0.5 : 0.1);
  add(at(slab(0.1, 0.1, 0.06, 0.03), x, 1.62, z - 0.15), INK, 0.3);
  add(at(ball(0.19, 20, 12).scale(1, 0.8, 1), x, 2.72, z - 0.22), GOLD, 0.2, 0.9);
  add(at(cyl(0.21, 0.21, 0.03, 22), x, 2.6, z - 0.22), GOLD, 0.2, 0.9);
  add(at(cyl(0.025, 0.025, 0.75, 8), x + 0.62, 0.3, z + 0.25, 0, 0, 0.42), WOOD, 0.7, 0, 0, 'wood'); // the mallet leans against nothing at all
  add(at(cyl(0.11, 0.11, 0.3, 14), x + 0.46, 0.66, z + 0.25, 0, 0, Math.PI / 2 + 0.42), RED, 0.5);
}
/** A pony on a golden pole, r away from the middle. */
function pony(add, x, y, z, turn, c) {
  const put = (g, ...look) => add(at(g, x, y, z, 0, turn), ...look), skin = [c, 0.35];
  put(at(ball(1, 14, 10).scale(0.13, 0.13, 0.26), 0, 0, 0), ...skin);
  put(at(ball(1, 12, 9).scale(0.075, 0.16, 0.09), 0, 0.15, 0.2, 0.55), ...skin);
  put(at(ball(1, 12, 9).scale(0.065, 0.065, 0.12), 0, 0.27, 0.32, 0.35), ...skin);
  for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) put(at(cyl(0.03, 0.024, 0.26, 7), a * 0.07, -0.2, b * 0.16, b * -0.5), ...skin);
  put(at(ball(1, 10, 8).scale(0.03, 0.14, 0.07), 0, 0.2, 0.11, 0.5), GOLD, 0.6);
  put(at(ball(1, 10, 8).scale(0.03, 0.12, 0.05), 0, 0.02, -0.28, -0.6), GOLD, 0.6);
  put(at(slab(0.27, 0.05, 0.17, 0.02), 0, 0.12, -0.02), RED, 0.5);
  put(at(cyl(0.016, 0.016, 1.5, 7), 0, 0.2, 0.0), GOLD, 0.25, 0.85);
}
function carousel(add, x, z, s) {
  const c = [PINK, CREAM];
  add(at(cyl(1.75 * s, 1.85 * s, 0.24, 40), x, 0.02, z), VIOLET, 0.5);
  add(at(cyl(1.7 * s, 1.7 * s, 0.05, 40), x, 0.16, z), '#d9a066', 0.6, 0, 0, 'wood');
  striped(add, x, 0.15, z, 0.42 * s, 0.42 * s, 1.75 * s, 12, [GOLD, CREAM]);
  striped(add, x, 1.95 * s, z, 0.06, 1.95 * s, 0.85 * s, 16, c);
  add(at(cyl(1.92 * s, 1.92 * s, 0.13, 40), x, 1.93 * s, z), GOLD, 0.3, 0.6);
  scallops(add, x, 1.84 * s, z, 1.93 * s, 16, [CREAM, PINK]);
  for (let i = 0; i < 20; i++) add(at(ball(0.05, 9, 7), x + Math.sin((i / 20) * TAU) * 1.98 * s, 1.95 * s, z + Math.cos((i / 20) * TAU) * 1.98 * s), BULBS[i % 4], 0.4, 0, 2.2);
  add(at(ball(0.13 * s, 14, 10), x, 2.85 * s, z), GOLD, 0.25, 0.85);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; pony(add, x + Math.sin(a) * 1.25 * s, 0.68 + (i % 2) * 0.24, z + Math.cos(a) * 1.25 * s, a + Math.PI / 2, ['#ffffff', '#7fd3e8', '#ffb3d1', '#ffe27a', '#c9b6f2', '#9be0b4'][i]); }
}
/** The big wheel, around its hub. Gondolas are round, so nobody sees that they turn along. */
function wheel() {
  const [add, done] = kit(), R = 6.4, n = 12, wire = [STEEL, 0.4, 0.5];
  for (const z of [-0.45, 0.45]) {
    add(at(new THREE.TorusGeometry(R, 0.09, 7, 72), 0, 0, z), ...wire);
    add(at(new THREE.TorusGeometry(R * 0.55, 0.05, 6, 48), 0, 0, z), ...wire);
    for (let i = 0; i < n; i++) add(at(at(slab(0.09, R, 0.05, 0.02), 0, R / 2, z), 0, 0, 0, 0, 0, (i / n) * TAU), ...wire);
  }
  for (let i = 0; i < 48; i++) add(at(ball(0.13, 8, 6), Math.sin((i / 48) * TAU) * R, Math.cos((i / 48) * TAU) * R, 0.5), BULBS[i % 4], 0.4, 0, 2.4);
  for (let i = 0; i < 24; i++) add(at(ball(0.1, 8, 6), Math.sin((i / 24) * TAU) * R * 0.55, Math.cos((i / 24) * TAU) * R * 0.55, 0.5), BULBS[(i + 1) % 4], 0.4, 0, 2.4);
  add(at(cyl(0.6, 0.6, 1.3, 26), 0, 0, 0, Math.PI / 2), GOLD, 0.3, 0.7);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU, [x, y] = [Math.sin(a) * R, Math.cos(a) * R];
    add(at(ball(0.62, 18, 14), x, y, 0), [RED, TEAL, GOLD, VIOLET][i % 4], 0.35, 0, 0.25);
    add(at(new THREE.TorusGeometry(0.62, 0.07, 7, 26), x, y, 0), CREAM, 0.4);
  }
  return done();
}

/** A rocket the moment after it went off, for the cards. */
export function burst(n = 54) {
  const [add, done] = kit();
  for (let i = 0; i < n; i++) {
    const h = 1 - (2 * i + 1) / n, a = i * 2.39996, r = Math.sqrt(1 - h * h), out = 0.82 + rnd(i, 1) * 0.18, turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a) * r, h, Math.sin(a) * r));
    add(cyl(0.034, 0.004, 0.52 * out, 6).translate(0, 0.66 * out, 0).applyQuaternion(turn), '#ffffff');
    add(ball(0.05, 8, 6).translate(0, 0.94 * out, 0).applyQuaternion(turn), '#ffffff');
  }
  return done();
}

/** One clown, from the ruff up: hands: where they are, seen from the neck. bones: this one has been dead for a while, and nobody has told them. */
function clown(add, x, y, z, { turn = 0, tilt = 0, roll = 0, s = 1, hair, coat, hands = [], bones = false }) {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt, turn, roll, 'YXZ')).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z), put = (g, ...look) => add(g.applyMatrix4(m), ...look);
  put(at(ball(1, 14, 10).scale(0.15, 0.2, 0.13), 0, -0.17, 0), coat, 0.5);
  for (let i = 0; i < 2; i++) put(at(ball(0.035, 8, 6), 0, -0.1 - i * 0.11, 0.125), GOLD, 0.4);
  for (let i = 0; i < 9; i++) put(at(ball(0.058, 8, 6), Math.sin((i / 9) * TAU) * 0.135, 0.02, Math.cos((i / 9) * TAU) * 0.12), i % 3 ? '#ffffff' : hair, 0.7, 0, 0, 'cloth');
  put(at(ball(1, 18, 14).scale(0.185, 0.195, 0.175), 0, 0.2, 0), bones ? '#f3e6c4' : '#ffeedd', 0.45);
  put(at(ball(0.055, 12, 9), 0, 0.19, 0.185), RED, 0.15, 0, 0.35);
  for (const k of [-1, 1]) {
    for (const [a, b, r] of [[0.19, 0.2, 0.085], [0.17, 0.3, 0.07], [0.2, 0.11, 0.065]]) put(at(ball(r, 10, 8), k * a, b, -0.03), hair, 0.9, 0, 0, 'fur');
    put(at(ball(1, 12, 9).scale(0.05, 0.062, 0.02), k * 0.07, 0.265, 0.145, -0.2, k * 0.35), bones ? '#1c0f26' : k > 0 ? '#4fb4ff' : '#ff8fc4', 0.4);
    if (!bones) { put(at(ball(0.036, 10, 8), k * 0.068, 0.262, 0.153), '#ffffff', 0.2); put(at(ball(0.019, 8, 6), k * 0.064, 0.26, 0.184), INK, 0.15); }
    const [hx, hy, hz] = hands[k > 0 ? 1 : 0] || [k * 0.3, -0.12, 0.12];
    put(tube([[k * 0.12, -0.08, 0], [lerp(k * 0.12, hx, 0.55) + k * 0.05, lerp(-0.08, hy, 0.4), hz * 0.5], [hx, hy, hz]], 0.045, { n: 8, sides: 7 }), coat, 0.5);
    put(at(ball(0.068, 10, 8), hx, hy, hz), bones ? '#f3e6c4' : '#ffffff', 0.5);
  }
  put(tube([[-0.095, 0.125, 0.14], [-0.045, 0.075, 0.168], [0.045, 0.075, 0.168], [0.095, 0.125, 0.14]], 0.024, { n: 12, sides: 7 }), RED, 0.2); // painted on, it never stops
  if (bones) for (let i = -2; i <= 2; i++) put(at(slab(0.026, 0.034, 0.02, 0.006), i * 0.031, 0.085 + 0.004 * i * i, 0.182), '#fffdf0', 0.3);
  put(at(cyl(0.004, 0.075, 0.17, 12), 0.05, 0.45, -0.01, 0, 0, -0.28), coat === RED ? BLUE : RED, 0.5);
  put(at(ball(0.036, 8, 6), 0.077, 0.535, -0.01), '#ffffff', 0.8, 0, 0, 'fur');
}
let tiny = null;
/**
 * A tiny car and far too many clowns, the front is +x: { car, wheels (two, around their axle), at: [where the axles are], gangs: [three
 * bunches of clowns that bob up and down] }. Built once.
 */
export function clownCar() {
  if (tiny) return tiny;
  const [add, done] = kit(), dots = [RED, TEAL, VIOLET, BLUE], SUN = '#ffd23f', wheels = [kit(), kit()];
  add(at(slab(1.36, 0.3, 0.7, 0.12), 0, 0.33, 0), SUN, 0.25);
  add(at(ball(1, 20, 14).scale(0.36, 0.24, 0.33), 0.42, 0.44, 0), SUN, 0.25);
  add(at(ball(1, 20, 14).scale(0.32, 0.25, 0.34), -0.42, 0.44, 0), RED, 0.25);
  add(at(slab(1.44, 0.07, 0.76, 0.03), 0, 0.2, 0), CREAM, 0.35);
  for (const k of [-1, 1]) {
    for (let i = 0; i < 6; i++) add(at(cyl(0.055 - (i % 3) * 0.012, 0.055 - (i % 3) * 0.012, 0.012, 14), -0.52 + i * 0.21, 0.36 + (i % 2) * 0.075, k * 0.353, Math.PI / 2), dots[i % 4], 0.4);
    for (const x of [-0.46, 0.46]) add(at(ball(1, 14, 10).scale(0.23, 0.15, 0.1), x, 0.31, k * 0.34), TEAL, 0.3);
    add(at(ball(0.105, 14, 10), 0.68, 0.49, k * 0.19), '#ffffff', 0.12, 0, 0.6); // lamps that look around
    add(at(ball(0.05, 10, 8), 0.765, 0.485, k * 0.175), INK, 0.1);
    add(at(tube([[0.7, 0.62, k * 0.1], [0.68, 0.65, k * 0.2], [0.64, 0.63, k * 0.29]], 0.018, { n: 8, sides: 6 }), 0, 0, 0), INK, 0.5);
  }
  add(tube([[0.72, 0.31, -0.2], [0.79, 0.25, -0.09], [0.79, 0.25, 0.09], [0.72, 0.31, 0.2]], 0.03, { n: 14, sides: 7 }), RED, 0.2);
  add(tube([[0.12, 0.62, 0.3], [0.16, 0.82, 0.18], [0.16, 0.82, -0.18], [0.12, 0.62, -0.3]], 0.024, { n: 16, sides: 7 }), GOLD, 0.25, 0.85);
  add(at(cyl(0.03, 0.03, 0.2, 9), 0.2, 0.6, 0.38, 0, 0, Math.PI / 2 - 0.2), GOLD, 0.2, 0.9); // the horn
  add(at(cyl(0.085, 0.03, 0.12, 14), 0.36, 0.63, 0.38, 0, 0, -Math.PI / 2 - 0.2), GOLD, 0.2, 0.9);
  add(at(ball(0.055, 10, 8), 0.08, 0.575, 0.38), RED, 0.4);
  for (const [add2] of wheels) for (const k of [-1, 1]) {
    add2(at(cyl(0.175, 0.175, 0.1, 20), 0, 0, k * 0.36, Math.PI / 2), INK, 0.6);
    for (let i = 0; i < 6; i++) add2(at(new THREE.CylinderGeometry(0.115, 0.115, 0.112, 3, 1, false, (i / 6) * TAU, TAU / 6), 0, 0, k * 0.36, Math.PI / 2), i % 2 ? RED : CREAM, 0.4);
  }
  const gang = (list) => { const [a, end] = kit(); list(a); return end(); };
  const gangs = [
    gang((a) => { // up front: the driver, who looks at you and not at the road, and one on the bonnet
      clown(a, 0.02, 0.82, 0.12, { turn: 0.5, hair: RED, coat: BLUE, hands: [[-0.05, -0.05, 0.3], [0.2, 0.42, 0.1]] });
      clown(a, 0.42, 0.78, -0.12, { turn: 0.9, tilt: -0.15, roll: 0.2, hair: '#5ccf7a', coat: VIOLET, hands: [[-0.34, 0.34, 0.05], [0.33, 0.3, 0.05]] });
      clown(a, 0.1, 0.86, -0.28, { turn: 0.1, roll: 0.35, s: 0.95, hair: '#ff9a3d', coat: RED });
    }),
    gang((a) => { // in the middle they sit on top of each other
      clown(a, -0.26, 0.92, 0.2, { turn: 0.1, roll: 0.18, hair: '#ff8fc4', coat: TEAL, hands: [[-0.36, 0.3, 0.1], [0.28, -0.05, 0.16]] });
      clown(a, -0.3, 1.02, -0.2, { turn: -0.3, roll: -0.2, hair: BLUE, coat: GOLD, hands: [[-0.33, 0.36, 0.05], [0.3, 0.38, 0.05]] });
      clown(a, -0.12, 1.36, 0.02, { turn: 0.25, roll: -0.08, hair: '#ffd23f', coat: RED, hands: [[-0.36, 0.36, 0.1], [0.36, 0.4, 0.1]] });
      clown(a, -0.2, 1.78, 0.0, { turn: 0.35, roll: 0.16, s: 0.85, bones: true, hair: '#c48aff', coat: VIOLET, hands: [[-0.42, 0.12, 0.12], [0.36, 0.42, 0.12]] });
    }),
    gang((a) => { // at the back one went in head first, and one did not get in at all
      clown(a, -0.58, 0.84, 0.16, { turn: -0.35, roll: 0.3, hair: '#7dff8a', coat: '#ff8a3d', hands: [[-0.36, 0.26, 0.1], [0.3, 0.32, 0.1]] });
      clown(a, -0.6, 0.86, -0.22, { turn: -0.8, roll: 0.1, s: 0.95, hair: RED, coat: TEAL });
      clown(a, -1.12, 0.52, 0.05, { turn: Math.PI / 2 - 0.5, tilt: -0.35, roll: 0.0, hair: '#4fd6ff', coat: PINK, hands: [[-0.16, 0.12, 0.42], [0.14, 0.12, 0.42]] });
      for (const k of [-1, 1]) {
        a(tube([[-0.42, 0.7, k * 0.08 - 0.02], [-0.46, 1.05, k * 0.14 - 0.02], [-0.42, 1.3, k * 0.2 - 0.02]], 0.055, { n: 10, sides: 8 }), k > 0 ? CREAM : '#ff8fc4', 0.6);
        a(at(ball(1, 12, 9).scale(0.17, 0.065, 0.075), -0.34, 1.36, k * 0.21 - 0.02, 0, 0, 0.5), RED, 0.25);
        a(tube([[-1.24, 0.42, k * 0.05 + 0.05], [-1.5, 0.4, k * 0.1 + 0.05], [-1.72, 0.34, k * 0.12 + 0.05]], 0.05, { n: 9, sides: 8 }), PINK, 0.6);
        a(at(ball(1, 12, 9).scale(0.07, 0.16, 0.07), -1.8, 0.38, k * 0.13 + 0.05, 0, 0, 0.3), GOLD, 0.25);
      }
    }),
  ];
  return (tiny = { car: done(), wheels: wheels.map(([, end]) => end()), at: [0.46, -0.46], gangs });
}

/** Something big that is not open yet: a cloth over it, ropes, and a sign that says as much. */
function tarp(d, { x, z, w, d: deep }) {
  const g = lathe([[0.001, 1.1], [0.3, 1.09], [0.55, 1.05], [0.7, 0.96], [0.78, 0.8], [0.83, 0.5], [0.88, 0.25], [0.97, 0.02]].reverse(), 56), v = g.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const [X, Y, Z] = [v.getX(i), v.getY(i), v.getZ(i)], r = Math.hypot(X, Z), a = Math.atan2(X, Z), c = Math.abs(Math.sin(a)), s = Math.abs(Math.cos(a)), k = (c ** 4 + s ** 4) ** -0.25 * (1 + 0.045 * Math.sin(a * 13 + 0.6) * r * r);
    const bump = 0.22 * Math.exp(-((X - 0.3) ** 2 + (Z + 0.1) ** 2) * 9) + 0.12 * Math.exp(-((X + 0.35) ** 2 + (Z - 0.2) ** 2) * 14);
    v.setXYZ(i, X * k * w * 0.47, Y + bump * (1 - r * 0.4), Z * k * deep * 0.47);
  }
  g.computeVertexNormals();
  d.add(at(g, x, 0, z), '#2f9c94', 0.85, 0, 0, 'cloth');
  const rim = (t, q) => { const c = Math.abs(Math.sin(t)), s = Math.abs(Math.cos(t)), k = (c ** 4 + s ** 4) ** -0.25; return [x + Math.sin(t) * k * w * 0.465 * q, 0, z + Math.cos(t) * k * deep * 0.465 * q]; };
  d.add(tube(Array.from({ length: 28 }, (_, i) => { const p = rim((i / 28) * TAU, 1); return [p[0], 0.035, p[2]]; }), 0.028, { n: 90, sides: 6, closed: true }), GOLD, 0.6);
  for (const a of [0.5, -0.7]) d.add(tube(Array.from({ length: 9 }, (_, i) => { const t = (i - 4) / 4, p = rim(a + (t > 0 ? 0 : Math.PI), Math.abs(t) ** 0.7 * 0.93); return [p[0], 0.07 + 1.12 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 3.2)), p[2]]; }), 0.018, { n: 40, sides: 5 }), '#e8cf9c', 0.9);
  for (const [px, pz, r] of [[-0.42, 0.62, 0.2], [0.55, 0.5, -0.3]]) for (const k of [0, 1]) d.add(at(slab(0.2 - k * 0.05, 0.2 - k * 0.05, 0.02, 0.006), x + px, 0.5 + k * 0.0, z + pz * deep * 0.5 + 0.23 + k * 0.004, -0.14, 0, r), k ? PINK : CREAM, 0.85, 0, 0, 'cloth'); // patches
  // The sign: a question mark in lamps
  const sx = x - w * 0.36, sz = z + deep * 0.47;
  d.add(at(cyl(0.035, 0.04, 0.95, 8), sx, 0.45, sz - 0.03), WOOD, 0.7, 0, 0, 'wood');
  d.add(at(cyl(0.29, 0.29, 0.05, 30), sx, 1.0, sz, Math.PI / 2 - 0.25), INK, 0.6);
  d.add(at(new THREE.TorusGeometry(0.29, 0.03, 8, 34), sx, 1.0, sz, -0.25), GOLD, 0.3, 0.8);
  for (const [q, y] of [[-0.09, 0.07], [-0.055, 0.13], [0.01, 0.155], [0.075, 0.13], [0.1, 0.07], [0.07, 0.015], [0.02, -0.03], [0.005, -0.085], [0.005, -0.17]]) d.add(at(at(ball(0.026, 9, 7), q, y, 0.04), sx, 1.0, sz, -0.25), '#ffe27a', 0.4, 0, 2.6);
}
/** Popcorn, fresh and suspicious. It is sold towards the west. */
function popcorn(d, { x, z }) {
  const put = (g, ...look) => d.add(at(g, x, 0, z), ...look);
  put(at(slab(0.5, 0.42, 0.64, 0.04), 0, 0.5, 0), RED, 0.35);
  for (const q of [-0.2, 0, 0.2]) put(at(slab(0.02, 0.38, 0.09, 0.006), -0.252, 0.5, q), CREAM, 0.4);
  put(at(slab(0.56, 0.05, 0.7, 0.02), 0, 0.72, 0), GOLD, 0.3, 0.7);
  for (const s of [-1, 1]) {
    put(at(new THREE.TorusGeometry(0.2, 0.028, 8, 28), 0.02, 0.23, s * 0.35), GOLD, 0.3, 0.7);
    for (let i = 0; i < 4; i++) put(at(slab(0.022, 0.38, 0.02, 0.006), 0.02, 0.23, s * 0.35, 0, 0, (i * Math.PI) / 4), GOLD, 0.3, 0.7);
    put(at(ball(0.045, 10, 8), 0.02, 0.23, s * 0.37), RED, 0.3);
    for (const k of [-1, 1]) put(at(cyl(0.02, 0.02, 0.55, 8), k * 0.22, 1.0, s * 0.29), GOLD, 0.25, 0.8);
  }
  for (let i = 0; i < 80; i++) { const a = rnd(i, 1) * TAU, r = Math.sqrt(rnd(i, 2)), y = 0.77 + (1 - r) * 0.26 * rnd(i, 4) + (1 - r) * 0.06; put(at(ball(1, 7, 5).scale(0.05, 0.042, 0.048), Math.cos(a) * r * 0.2, y, Math.sin(a) * r * 0.27, rnd(i, 5) * 3, a), ['#fff6d8', '#ffe9a6', '#ffdc7a'][i % 3], 0.85, 0, 0.12); }
  for (let i = 0; i < 7; i++) {
    put(at(slab(0.7, 0.05, 0.12, 0.014), 0, 1.31, -0.36 + i * 0.12), i % 2 ? CREAM : RED, 0.7, 0, 0, 'cloth');
    put(at(cyl(0.06, 0.06, 0.03, 12), -0.345, 1.28, -0.36 + i * 0.12, 0, 0, Math.PI / 2), i % 2 ? CREAM : RED, 0.7, 0, 0, 'cloth');
  }
  // A giant bag on the roof, so that everybody knows
  for (let i = 0; i < 10; i++) put(at(new THREE.CylinderGeometry(0.15, 0.11, 0.24, 2, 1, true, (i / 10) * TAU, TAU / 10), 0, 1.46, 0), i % 2 ? CREAM : RED, 0.6);
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.032 * Math.sqrt(i) * 1.05; put(at(ball(1, 8, 6).scale(0.055, 0.046, 0.052), Math.cos(a) * r, 1.62 - r * 0.45, Math.sin(a) * r, i, a), i % 3 ? '#fff1c4' : '#ffd86a', 0.85, 0, 0.12); }
  put(at(ball(0.03, 10, 8), 0.035, 1.6, 0.13), '#ffffff', 0.15);
  put(at(ball(0.014, 8, 6), 0.03, 1.603, 0.157), INK, 0.2); // this one looks back
}
/** The ring that the guests sit in: a painted kerb in the sawdust, a star in the middle. */
function ring(d, x, z) {
  const flat = (g, y, ...look) => d.add(at(g, x, y, z, -Math.PI / 2), ...look), n = 28;
  for (let i = 0; i < n; i++) flat(new THREE.RingGeometry(2.24, 2.5, 3, 1, (i / n) * TAU, TAU / n), 0.004, i % 2 ? CREAM : RED, 0.8);
  for (const r of [2.2, 2.51]) flat(new THREE.RingGeometry(r, r + 0.035, 72), 0.0055, GOLD, 0.5, 0.3);
  const star = (r, k) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, q = i % 2 ? r * k : r; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q); } return new THREE.ShapeGeometry(s); };
  flat(star(1.12, 0.45), 0.004, GOLD, 0.7);
  flat(star(0.92, 0.45), 0.0055, RED, 0.75);
}

/** Everything around and in the fair. `d` is the Diner. */
export function fairSet(d) {
  const { map } = d, { rim } = map, add = (...a) => d.add(...a);
  d.off = { w: 0, e: 0, s: 0 }; // laid out for this very place
  d.beat = 'floor';
  ring(d, 0.15, 1.4);
  d.beat = 'prop';
  for (const b of map.blocks) d.together(b.x, b.z, () => ({ tarp, popcorn })[b.kind]?.(d, b));
  d.beat = 'small';
  // Backstage: a curtain on the back wall, and what the clowns left behind
  d.together(-1.0, -4.3, () => {
    for (let i = 0; i < 15; i++) add(at(cyl(0.105, 0.12, 1.04, 10), -2.3 + i * 0.19, 0.56, -4.35), i % 2 ? '#c4304a' : '#a8243e', 0.85, 0, 0, 'cloth');
    add(at(cyl(0.03, 0.03, 3.0, 10), -0.97, 1.13, -4.33, 0, 0, Math.PI / 2), GOLD, 0.25, 0.85);
    for (const k of [-2.47, 0.53]) add(at(ball(0.065, 12, 9), k, 1.13, -4.33), GOLD, 0.25, 0.85);
    for (let i = 0; i < 6; i++) add(at(new THREE.TorusGeometry(0.235, 0.022, 6, 14, Math.PI).rotateZ(Math.PI), -2.2 + 0.235 + i * 0.47, 1.04, -4.2), GOLD, 0.6);
  });
  d.together(2.55, -4.25, () => { // a ball to balance on, and a pair of shoes that are far too long
    for (let i = 0; i < 6; i++) add(at(new THREE.SphereGeometry(0.2, 5, 12, (i / 6) * TAU, TAU / 6), 2.55, 0.2, -4.24, 0.4, 0, 0.3), [RED, CREAM, BLUE, CREAM, GOLD, CREAM][i], 0.35);
    for (const k of [0, 1]) { add(at(ball(1, 14, 10).scale(0.075, 0.06, 0.17), 0.68 + k * 0.17, 0.05, -4.2, 0, k * 0.4 - 0.1), k ? GOLD : RED, 0.3); add(at(cyl(0.05, 0.06, 0.09, 12), 0.68 + k * 0.17, 0.1, -4.29), k ? GOLD : RED, 0.3); }
  });
  // Lamps on the fence and between the tables and the rides
  d.festoon([[rim.x0, rim.z1], [-1.25, rim.z1]], 0.86);
  d.festoon([[0.85, rim.z1], [rim.x1, rim.z1]], 0.86);
  d.festoon([[2.9, 2.55], [2.9, rim.z1]], 0.98);
  d.festoon([[2.9, -2.3], [2.9, 0.85]], 0.98);

  // ---- around it
  d.beat = 'around';
  d.floor(-60, 60, -50, 40, 'fairground', -0.1);
  // The kitchen is a wagon: it has wheels, a step and a lantern
  for (const z of [-3.7, -0.9]) {
    add(at(new THREE.TorusGeometry(0.46, 0.07, 9, 34), -8.02, 0.38, z, 0, Math.PI / 2), RED, 0.45);
    for (let i = 0; i < 5; i++) add(at(slab(0.05, 0.86, 0.055, 0.015), -8.02, 0.38, z, (i * Math.PI) / 5), GOLD, 0.35, 0.5);
    add(at(cyl(0.1, 0.1, 0.12, 16), -8.05, 0.38, z, 0, 0, Math.PI / 2), GOLD, 0.25, 0.85);
  }
  // Tents behind it, with lamps from pole to pole
  tent(add, -6.4, -7.2, 1.0, [RED, CREAM]);
  tent(add, -2.7, -7.7, 1.12, [TEAL, CREAM]);
  tent(add, 5.0, -7.4, 1.05, [VIOLET, '#ffd1e6']);
  carousel(add, 1.15, -7.7, 0.92);
  const posts = [[-8.4, -5.5], [-4.5, -5.35], [-0.75, -5.35], [3.1, -5.35], [7.3, -5.5]];
  for (const [x, z] of posts) pole(add, x, z, 2.05);
  posts.slice(1).forEach(([x, z], i) => string(add, [posts[i][0], 1.98, posts[i][1]], [x, 1.98, z], 9, 0.42));
  // West: hit the plate, and a tent for the late crowd
  striker(add, -9.3, 0.9);
  tent(add, -10.4, -3.2, 1.05, [BLUE, CREAM]);
  tent(add, -10.2, 4.6, 0.95, [GOLD, CREAM]);
  balloons(add, -8.6, 0.0, 2.9, 9, 1.35);
  add(at(cyl(0.13, 0.16, 0.2, 14), -8.6, 0.02, 2.9), INK, 0.6);
  // East: two stalls that nobody has ever won anything at
  stall(d, 8.55, -2.4, -Math.PI / 2 + 0.25, [BLUE, CREAM], (put) => { for (let i = 0; i < 4; i++) teddy((g, ...look) => put(at(g, -0.75 + i * 0.5, 0.76, 0.02), ...look), 0, 0, 0, ['#c98a4e', PINK, '#8ec6e8', '#b9a0f0'][i], 0, 0.85); });
  stall(d, 8.6, 1.55, -Math.PI / 2 - 0.1, [RED, CREAM], (put) => {
    for (let i = 0; i < 4; i++) { const c = d.model('duck'); put(at(c.scale(0.55, 0.55, 0.55), -0.72 + i * 0.48, 0.77, 0.05, 0, 0.5), '#ffffff', 0.35); }
    for (let i = 0; i < 6; i++) put(at(cyl(0.12, 0.12, 0.03, 20), -0.75 + i * 0.3, 1.15 + (i % 2) * 0.18, -0.37, Math.PI / 2), i % 2 ? RED : CREAM, 0.6);
  });
  pole(add, 7.35, -0.45, 1.75, PINK);
  string(add, [7.3, 1.98, -5.5], [7.35, 1.7, -0.45], 10, 0.4);
  balloons(add, 7.5, 0.0, 4.6, 8, 1.25);
  add(at(cyl(0.13, 0.16, 0.2, 14), 7.5, 0.02, 4.6), INK, 0.6);
  // South: along the path to the entrance
  const free = map.rides.includes('facial') ? 1.05 : 0; // the clowns need that strip, see paradeAt()
  d.bushes([[-6.9, 5.85, 0.34], [-5.7, 5.85, 0.32], [-2.55, 5.82, 0.32], [1.65, 5.82, 0.32], [7.6, 5.75, 0.4]].map(([x, z, r]) => [x, z + free, r]), ['#5fa86a', '#6fb878', '#ff8fc4', '#4f985c', '#c9a0ff']);
  teddy(add, -4.3, -0.02, 5.85 + free, '#c98a4e', 0.25, 1.15);
  teddy(add, -3.72, -0.02, 5.92 + free, PINK, -0.2, 0.95);
  teddy(add, 1.05, -0.02, 5.9 + free, '#8ec6e8', -0.3, 1.05);
  for (const [x, z] of [[-8.7, 5.9], [2.4, 6.2], [7.95, 6.4]]) pole(add, x, z + free * 0.6, 1.5);
  { // a booth for tickets
    const [x, z] = [-5.4, 7.0 + free * 0.5];
    striped(add, x, -0.1, z, 0.5, 0.52, 1.1, 12, [RED, CREAM]);
    striped(add, x, 1.05, z, 0.05, 0.72, 0.5, 12, [GOLD, CREAM]);
    scallops(add, x, 1.05, z, 0.72, 12, [CREAM, GOLD]);
    add(at(ball(0.09, 12, 9), x, 1.6, z), GOLD, 0.25, 0.85);
  }
  for (let i = 0; i < 90; i++) { // what a good night leaves behind: confetti, tickets, a cup here and there
    const side = i % 4, x = side === 0 ? -8.0 - rnd(i, 1) * 3.4 : side === 1 ? 6.9 + rnd(i, 1) * 3 : -9 + rnd(i, 1) * 18, z = side < 2 ? -5 + rnd(i, 2) * 11 : side === 2 ? -5.2 - rnd(i, 2) * 1.3 : 5.6 + rnd(i, 2) * 1.6;
    if (i % 9) add(at(slab(0.075, 0.012, 0.05, 0.004), x, z > 5.5 ? 0.012 : -0.085, z, 0, rnd(i, 3) * 3), [RED, GOLD, PINK, TEAL, CREAM][i % 5], 0.8);
    else for (let k = 0; k < 6; k++) add(at(new THREE.CylinderGeometry(0.075, 0.05, 0.13, 2, 1, true, (k / 6) * TAU, TAU / 6).rotateZ(1.45).rotateY(rnd(i, 4) * 6), x, z > 5.5 ? 0.07 : -0.03, z), k % 2 ? CREAM : RED, 0.7);
  }
  d.saucer(1.6, 0.62, 8.9);

  // ---- far away: only seen from the street
  d.beat = 'stay';
  tent(add, -16, -25, 4.3, [RED, CREAM], 18);
  tent(add, 25, -26, 3.4, [TEAL, CREAM], 18);
  tent(add, -29, -27, 3.0, [VIOLET, '#ffd1e6'], 16);
  for (const [a, b] of [[[-16, 11.2, -25], [-29, 1.5, -27]], [[-16, 11.2, -25], [-3.5, 1.5, -27]], [[25, 8.8, -26], [15.5, 1.5, -27]], [[25, 8.8, -26], [35, 1.5, -27]]]) string(add, a, b, 16, 1.2);
  { // the big wheel turns, see update() in diner.js
    const [x, y, z] = [9.5, 7.1, -23];
    const m = d.wheel = d.live(wheel(), 0, 0);
    m.position.set(x, y, z);
    m.castShadow = false;
    for (const k of [-1, 1]) for (const q of [-1.1, 1.1]) add(at(cyl(0.13, 0.2, 8.3, 8), x + k * 1.75, y - 3.95, z + q, 0, 0, k * 0.43), STEEL, 0.4, 0.5);
    add(at(slab(8, 0.7, 4, 0.1), x, 0.1, z), VIOLET, 0.6);
  }
  add(at(ball(3.4, 34, 22), -21, 21, -56), '#fff0c4', 0.9, 0, 0.95); // the moon
  for (const [a, b, r] of [[0.3, 0.35, 0.7], [-0.35, -0.1, 0.55], [0.12, -0.5, 0.42]]) add(at(ball(1, 14, 10).scale(r, r * 0.9, 0.25), -21 + Math.sin(a) * 3.2, 21 + Math.sin(b) * 3.2, -56 + Math.cos(a) * Math.cos(b) * 3.2), '#f5d79a', 0.9, 0, 0.8);
  for (const [x, z, r, h] of [[-34, -46, 13, 4], [-8, -54, 16, 3], [26, -50, 14, 4.4], [46, -42, 12, 4.6], [-50, -32, 11, 4.4]]) add(at(ball(1, 20, 10).scale(r, h, r * 0.6), x, -0.5, z), '#4a3478', 1);
}
