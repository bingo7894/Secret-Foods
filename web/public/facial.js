// The beauty booth of the night fair, and what its mask takes along when it leaves. rides.js says how a ride works, skin.js how a face
// comes off. A horror picture made of toys: gum that used to be a face, and what was underneath it all the time.
import * as THREE from 'three';
import { BOAR, COP, DEER, K, OCTO, P } from '../shared/sim.js';
import { RIDES } from '../shared/rides.js';
import { kit } from './castle.js';
import { boneOf, bounds, candle, murk, skull } from './butcher.js';
import { rigid } from './puppet.js';
import { merge } from './surfaces.js';
import { at, ball, box, cyl, lathe, rnd, slab, tube } from './shapes.js';
import { Face, Gum, TAU, clamp, droop, ease, faceless, hard, lerp, ramp, ready, relief, smooth, snap, still, trim, weave, zoneOf } from './skin.js';

const [PINK, ROSE, CREAM, GOLD, STEEL, MINT, NIGHT] = ['#ff8fc0', '#ff5f9f', '#fff4ea', '#ffc933', '#ebe4f4', '#8fe3cf', '#3a1f45'];
const [RAW, MEAT, DEEP, BONE] = ['#ee6d93', '#bb2f60', '#5e1034', '#fff3da'];
const IRIS = ['#8a5218', '#3a7a34', '#e8860f', '#2f6fd0'];

// When what happens, in seconds after the lever: the mask holds on, it starts to pull, and the last bit gives way
const HOLD = 0.46, PULL = 1.75, OFF = RIDES.facial.time;
/** How far the mask has come with the face, 0 to 1. */
const pulled = (t) => { const k = clamp((t - PULL) / (OFF - PULL)); return 0.5 * ramp(k, 0, 0.32) + 0.2 * k + 0.3 * k ** 3; };
const AWAY = 1.1; // metres, in the end
const PEGS = [0.15, -0.415, 0.07]; // under the chin of the mask, seen from between its eyes

const heart = (s, n = 36) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return [(16 * Math.sin(a) ** 3 * s) / 32, ((13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * s) / 32]; });
const solid = (points, depth, r) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelThickness: r, bevelSize: r, bevelSegments: 4, curveSegments: 4 });

// ------------------------------------------------------------------ the booth
function model() {
  const [add, done] = kit(), gold = [GOLD, 0.25, 0.85], soft = [ROSE, 0.42, 0, 0, 'cloth'], bulb = (x, y, z, i, r = 0.03) => add(at(ball(r, 10, 8), x, y, z), i % 2 ? '#ffe6a8' : '#ffb3dc', 0.4, 0, 2.2);
  add(at(slab(1.3, 0.1, 1.12, 0.045), 0, 0.05, 0), CREAM, 0.35);
  add(at(slab(1.18, 0.06, 1.0, 0.025), 0, 0.12, 0), PINK, 0.35);
  for (let i = -5; i <= 5; i++) bulb(i * 0.115, 0.06, 0.565, i);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) bulb(s * 0.655, 0.06, -0.42 + i * 0.14, i);
  // A throne: golden feet, a thick cushion and a heart as big as whoever sits there
  add(at(slab(0.84, 0.16, 0.74, 0.07), 0, 0.33, 0.04), CREAM, 0.4);
  add(at(slab(0.8, 0.15, 0.72, 0.07), 0, 0.455, 0.06), ...soft);
  for (const x of [-1, 1]) for (const z of [-0.24, 0.32]) add(at(lathe([[0.03, 0], [0.055, 0.03], [0.03, 0.07], [0.05, 0.12]], 12), x * 0.34, 0.13, z), ...gold);
  const back = heart(1.18);
  add(at(solid(back, 0.05, 0.05), 0, 1.24, -0.52), ...soft);
  add(at(tube(back.map(([x, y]) => [x * 1.06, y * 1.06, 0]), 0.034, { n: 90, sides: 9, closed: true }), 0, 1.24, -0.47), ...gold);
  for (const [x, y] of [[0, 1.36], [-0.27, 1.5], [0.27, 1.5], [-0.17, 1.12], [0.17, 1.12], [-0.42, 1.3], [0.42, 1.3]]) add(at(ball(0.028, 10, 8), x, y, -0.41), ...gold);
  for (const s of [-1, 1]) { // arm rests that end like snails
    add(tube([[s * 0.46, 0.42, -0.34], [s * 0.48, 0.78, -0.36], [s * 0.47, 0.8, 0.05], [s * 0.47, 0.79, 0.36]], 0.05, { n: 22, sides: 9 }), CREAM, 0.35);
    add(at(new THREE.TorusGeometry(0.055, 0.03, 8, 18), s * 0.47, 0.745, 0.41, 0, Math.PI / 2), ...gold);
    add(at(cyl(0.03, 0.04, 0.34, 10), s * 0.47, 0.6, 0.32), ...gold);
    add(at(slab(0.13, 0.05, 0.4, 0.022), s * 0.47, 0.85, 0.08), ...soft);
  }
  // The pole of a barber, and this one has an arm
  add(at(cyl(0.12, 0.15, 0.1, 20), 0.5, 0.19, -0.42), ...gold);
  add(at(cyl(0.07, 0.07, 1.7, 20), 0.5, 1.08, -0.42), '#ffffff', 0.2);
  for (let k = 0; k < 2; k++) add(tube(Array.from({ length: 40 }, (_, i) => { const a = (i / 39) * TAU * 3.5 + k * Math.PI; return [0.5 + Math.cos(a) * 0.066, 0.27 + (i / 39) * 1.62, -0.42 + Math.sin(a) * 0.066]; }), 0.024, { n: 110, sides: 5 }), k ? '#3fb8c8' : '#f0386f', 0.25);
  add(at(cyl(0.1, 0.1, 0.07, 20), 0.5, 1.94, -0.42), ...gold);
  add(at(ball(0.085, 18, 12), 0.5, 2.02, -0.42), ...gold);
  // A round mirror with lamps
  add(at(cyl(0.022, 0.03, 0.9, 10), -0.52, 0.6, -0.4), ...gold);
  { const put = (g, ...look) => add(at(g, -0.56, 1.42, -0.36, -0.08, 0.42), ...look);
    put(at(cyl(0.29, 0.29, 0.04, 40), 0, 0, 0, Math.PI / 2), CREAM, 0.3);
    put(at(cyl(0.225, 0.225, 0.012, 40), 0, 0, 0.022, Math.PI / 2), '#a9d8ea', 0.06, 0.55);
    for (const [q, w] of [[-0.05, 0.05], [0.03, 0.025]]) put(at(slab(w, 0.27, 0.006, 0.002), q, 0.0, 0.028, 0, 0, -0.6), '#e8f8ff', 0.1, 0, 0.35);
    put(at(new THREE.TorusGeometry(0.232, 0.018, 8, 40), 0, 0, 0.022), ...gold);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; put(at(ball(0.032, 12, 9), Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0.035), '#fff0c0', 0.4, 0, 2.3); } }
  // What they put on your face, and what they put on your eyes
  add(at(cyl(0.15, 0.15, 0.03, 24), 0.67, 0.66, 0.36), CREAM, 0.3);
  add(at(new THREE.TorusGeometry(0.15, 0.014, 7, 26), 0.67, 0.66, 0.36, Math.PI / 2), ...gold);
  add(at(cyl(0.022, 0.03, 0.55, 9), 0.67, 0.38, 0.36), ...gold);
  add(at(cyl(0.05, 0.045, 0.075, 18), 0.62, 0.71, 0.3), MINT, 0.2);
  add(at(cyl(0.053, 0.053, 0.028, 18), 0.62, 0.762, 0.3), ...gold);
  add(at(cyl(0.036, 0.036, 0.1, 16), 0.71, 0.725, 0.28), '#ff9ac8', 0.2);
  add(at(ball(0.03, 12, 9), 0.71, 0.79, 0.28), ...gold);
  add(at(cyl(0.034, 0.034, 0.13, 14), 0.69, 0.71, 0.43, 0, 0.5, Math.PI / 2), '#4f9a3f', 0.45);
  for (const [x, z, r] of [[0.6, 0.41, 0], [0.585, 0.445, 0.5]]) { add(at(cyl(0.036, 0.036, 0.012, 16), x, 0.682 + r * 0.02, z), '#4f9a3f', 0.45); add(at(cyl(0.031, 0.031, 0.014, 16), x, 0.682 + r * 0.02, z), '#d5efa0', 0.35); }
  // The box with the lever, and a scale from fresh to far too fresh
  add(at(slab(0.2, 0.62, 0.24, 0.04), -0.66, 0.44, 0.38), CREAM, 0.35);
  add(at(slab(0.24, 0.05, 0.28, 0.02), -0.66, 0.77, 0.38), ...gold);
  add(at(cyl(0.085, 0.085, 0.02, 26), -0.66, 0.6, 0.502, Math.PI / 2), '#ffffff', 0.3);
  for (const [a, c] of [[0, '#8fe3cf'], [1, '#ff9ac8'], [2, '#d3184e']]) add(at(new THREE.TorusGeometry(0.066, 0.011, 5, 10, 0.86).rotateZ(2.62 - a * 0.95 - 0.43), -0.66, 0.59, 0.513), c, 0.4, 0, 0.5);
  add(at(solid(heart(0.09), 0.012, 0.006), -0.66, 0.36, 0.5), '#f0386f', 0.3, 0, 0.6);
  return done();
}

/** The outside of the mask at (x, y), seen from between its eyes. */
const SHELL = { x: 0.378, y: 0.348, mid: -0.07, back: -0.1, deep: 0.35 };
const round = (x, y) => { const v = (y - SHELL.mid) / SHELL.y; return Math.min(1, Math.hypot(x / (SHELL.x * (1 - 0.13 * clamp(-v) ** 1.6)), v)); };
const shell = (x, y) => SHELL.back + SHELL.deep * Math.sqrt(1 - round(x, y) ** 2.9);
const EYE = { x: 0.14, w: 0.105, h: 0.085 }; // the holes to look through
/** Steel, with the sweetest smile. Origin between the eyes, it looks along +z. */
function mask() {
  const [add, done] = kit(), steel = [STEEL, 0.24, 0.45], gold = [GOLD, 0.25, 0.85], rows = 22, turn = 64;
  for (const inside of [0, 1]) { // the shell, and the wet side of it
    const pos = [0, SHELL.mid, shell(0, SHELL.mid)], ix = [], id = (r, i) => (r ? 1 + (r - 1) * turn + (i % turn) : 0);
    for (let r = 1; r <= rows; r++) for (let i = 0; i < turn; i++) {
      const k = Math.sin((r / rows) * Math.PI / 2), a = (i / turn) * TAU, y = SHELL.mid + Math.cos(a) * SHELL.y * k, x = Math.sin(a) * SHELL.x * (1 - 0.13 * clamp(-Math.cos(a) * k) ** 1.6) * k;
      pos.push(x * (1 - inside * 0.045), SHELL.mid + (y - SHELL.mid) * (1 - inside * 0.045), shell(x, y) - inside * 0.02);
    }
    for (let i = 0; i < turn; i++) { ix.push(0, id(1, i + 1), id(1, i)); for (let r = 1; r < rows; r++) ix.push(id(r, i), id(r, i + 1), id(r + 1, i), id(r, i + 1), id(r + 1, i + 1), id(r + 1, i)); }
    if (inside) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
    const far = Array.from({ length: pos.length / 3 }, (_, i) => Math.hypot((Math.abs(pos[i * 3]) - EYE.x) / EYE.w, pos[i * 3 + 1] / EYE.h) - 1), cut = trim({ pos: [pos, 3] }, ix, far), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(cut.lists.pos[0], 3));
    g.setIndex(cut.ix);
    g.computeVertexNormals();
    add(g, ...(inside ? [DEEP, 0.2] : steel));
  }
  const on = (list, lift = 0) => list.map(([x, y]) => [x, y, shell(x, y) + lift]), rim = Array.from({ length: 44 }, (_, i) => { const a = (i / 44) * TAU, c = Math.cos(a); return [Math.sin(a) * SHELL.x * (1 - 0.13 * clamp(-c) ** 1.6), SHELL.mid + c * SHELL.y, SHELL.back]; });
  add(tube(rim, 0.027, { n: 120, sides: 9, closed: true }), ...gold);
  for (let i = 0; i < 12; i++) { const [x, y, z] = rim[Math.round((i / 12) * 44 + 1.8) % 44]; add(at(ball(0.017, 8, 6), x * 1.03, SHELL.mid + (y - SHELL.mid) * 1.03, z + 0.055), ...gold); }
  for (const s of [-1, 1]) {
    add(tube(on(Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU; return [s * EYE.x + Math.cos(a) * EYE.w, Math.sin(a) * EYE.h]; }), 0.004), 0.016, { n: 60, sides: 8, closed: true }), ...gold);
    for (let i = 0; i < 4; i++) { const a = 0.35 + i * 0.36, x = s * (EYE.x + Math.cos(a) * EYE.w * 1.08), y = Math.sin(a) * EYE.h * 1.08, l = 0.052; add(tube([[x, y, shell(x, y) + 0.008], [x + s * Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.55, shell(x, y) + 0.03], [x + s * Math.cos(a) * l * 1.05, y + Math.sin(a) * l * 1.25, shell(x, y) + 0.034]], 0.0085, { n: 8, sides: 6 }), NIGHT, 0.35); }
    add(tube(on([[s * 0.06, 0.125], [s * 0.13, 0.155], [s * 0.215, 0.125]], 0.004), 0.013, { n: 14, sides: 7 }), NIGHT, 0.4);
    const [cx, cy] = [s * 0.235, -0.13]; // rosy cheeks
    add(at(ball(1, 18, 12).scale(0.062, 0.056, 0.016), cx, cy, shell(cx, cy) - 0.002, 0.25, s * 0.85), '#ff8fb8', 0.35);
    // Where the steam comes out
    add(at(cyl(0.026, 0.032, 0.07, 12), s * 0.385, -0.02, SHELL.back + 0.09, 0, 0, s * -1.2), ...gold);
    add(at(new THREE.TorusGeometry(0.03, 0.011, 7, 16, Math.PI * 1.45), s * PEGS[0], PEGS[1] - 0.012, PEGS[2] - 0.02, 0, Math.PI / 2, Math.PI * 0.9), ...gold); // hooks under the chin
    add(at(cyl(0.012, 0.012, 0.09, 8), s * PEGS[0], PEGS[1] + 0.05, PEGS[2] - 0.05, 0.7), ...gold);
  }
  const smile = (k, d) => on([-1, -0.72, -0.36, 0, 0.36, 0.72, 1].map((u) => [u * 0.135, -0.235 + 0.062 * u * u + d * (1 - u * u) - 0.012 * k * Math.cos(u * 4.2)]), 0.006);
  add(tube(smile(1, 0.016), 0.021, { n: 34, sides: 9 }), '#e8204c', 0.12);
  add(tube(smile(0, -0.016), 0.024, { n: 34, sides: 9 }), '#d3123f', 0.12);
  add(tube(smile(0, 0.0).map(([x, y, z]) => [x * 1.06, y + 0.002, z + 0.014]), 0.0065, { n: 34, sides: 5 }), '#6d0a26', 0.4);
  add(at(ball(1, 16, 12).scale(0.034, 0.03, 0.026), 0, -0.1, shell(0, -0.1)), ...steel);
  add(at(ball(0.011, 8, 6), 0.165, -0.21, shell(0.165, -0.21) + 0.003), NIGHT, 0.4);
  add(at(solid(heart(0.12), 0.012, 0.008), 0, 0.19, shell(0, 0.19) - 0.004, -0.75), '#f0386f', 0.2, 0, 0.35);
  add(at(cyl(0.045, 0.06, 0.09, 16), 0, 0.285, -0.1, -0.35), ...gold); // the joint
  add(at(ball(0.062, 16, 12), 0, 0.335, -0.115), ...steel);
  return done();
}
const JOINT = new THREE.Vector3(0, 0.335, -0.115), POLE = new THREE.Vector3(0.5, 2.02, -0.42), PART = 0.63;
const HOOK = [0.88, 2.06, 0.36]; // where the mask hangs with what it has got
const HOME = { mask: [0.54, 1.8, 0.36], arm1: POLE.toArray(), arm2: POLE.toArray(), arm3: POLE.toArray(), lever: [-0.66, 0.78, 0.38], needle: [-0.66, 0.59, 0.525] };
function parts() {
  const pipe = (r, colour) => { const [add, done] = kit(); add(at(cyl(r, r, PART, 16), 0, 0, PART / 2, Math.PI / 2), ...colour); for (const z of [0.03, PART - 0.02]) add(at(new THREE.TorusGeometry(r, r * 0.32, 7, 18), 0, 0, z), GOLD, 0.25, 0.85); return done(); };
  const lever = kit(), needle = kit(), chrome = ['#d9dfec', 0.18, 0.9];
  lever[0](at(cyl(0.02, 0.024, 0.32, 10), 0, 0.16, 0), ...chrome);
  lever[0](at(solid(heart(0.15), 0.05, 0.02), 0, 0.36, -0.025), '#f0386f', 0.18);
  lever[0](at(cyl(0.05, 0.05, 0.06, 14), 0, 0, 0, Math.PI / 2), GOLD, 0.25, 0.85);
  needle[0](at(slab(0.012, 0.075, 0.012, 0.004), 0, 0.03, 0), NIGHT, 0.4);
  const make = { mask, arm1: () => pipe(0.052, [CREAM, 0.3]), arm2: () => pipe(0.038, chrome), arm3: () => pipe(0.026, chrome), lever: lever[1], needle: needle[1] };
  return Object.fromEntries(Object.entries(make).map(([k, f]) => [k, [f(), HOME[k]]]));
}

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), eul = new THREE.Euler();
const turned = (q, x, y, z) => q.setFromEuler(eul.set(x, y, z));
/** Where the mask waits: beside the guest, and it cannot take its eyes off them. */
function waiting({ T, rider, calm }, p, q) {
  const w = calm ? 0 : 1;
  p.set(...HOME.mask).add(va.set(-0.05 * rider, (0.02 + 0.015 * rider) * Math.sin(T * 1.5) * w, 0.08 * rider));
  turned(q, 0.1 + 0.05 * rider, -0.2 - 0.22 * rider, 0.07 * Math.sin(T * 0.9) * w - 0.05 * rider);
}
function move({ mask: m, arm1, arm2, arm3, lever, needle }, o, look) {
  const { on, t, dt, done, since, rider, calm, T } = o, first = !m.userData.base, base = m.userData.base ??= m.position.clone().sub(vb.set(...HOME.mask)), p = vb;
  if (on && look?.mask) { m.position.copy(look.mask.p).add(base); m.quaternion.copy(look.mask.q); m.scale.setScalar(look.mask.s); } else {
    waiting(o, p, qa);
    p.add(base);
    const k = first || !dt ? 1 : 1 - Math.exp(-dt * 5);
    m.position.lerp(p, k);
    m.quaternion.slerp(qa, k);
    m.scale.setScalar(lerp(m.scale.x, 1, k));
  }
  // Three pipes, one inside the other, from the pole to the mask
  const from = va.copy(POLE).add(base), to = p.copy(JOINT).multiplyScalar(m.scale.x).applyQuaternion(m.quaternion).add(m.position), way = to.clone().sub(from), long = way.length(), room = Math.max(0, long - PART);
  way.normalize();
  qb.setFromUnitVectors(Z, way);
  for (const [a, k] of [[arm1, 0], [arm2, room / 2], [arm3, room]]) { a.quaternion.copy(qb); a.position.copy(from).addScaledVector(way, k); }
  lever.rotation.set(0, 0, lerp(-0.5, 0.95, on ? (done ? 1 - ramp(since, 0.3, 0.7) : ramp(t, -0.06, 0.16)) : 0));
  const power = on ? ramp(t, HOLD, PULL) * (1 - (done ? ramp(since, 0.05, 0.8) : 0)) : rider * 0.15;
  needle.rotation.z = lerp(1.15, -1.15, power) + power * (calm ? 0 : Math.sin(T * 39) * 0.1);
}

// ------------------------------------------------------------------ what is underneath
const paint = (g, f) => { const v = g.attributes.position, col = new Float32Array(v.count * 3), c = new THREE.Color(); for (let i = 0; i < v.count; i++) { f(c, v.getX(i), v.getY(i), v.getZ(i)); col.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; };
/** Muscles, teeth, and two holes where a nose was. Seen from the head bone. Returns the still part, the lower jaw, and how to find the surface. */
function flesh(kind, sp, map, zone) {
  const { e, y: mid, rx, ry, mouth: m } = zone, base = smooth(zone, map.depth), [add, done] = kit(), jaw = kit(), goo = murk(sp, 0.95), dark = murk(sp, 0.5), red = new THREE.Color(MEAT), deep = new THREE.Color(DEEP);
  const soft = (x, y) => { let s = 0; for (const [a, b] of [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]]) s += map.depth(x + a, y + b); return s / 5; };
  const socket = (x, y) => Math.hypot((Math.abs(x) - e.x) / (e.r * 1.25), (y - e.y) / (e.r * 1.25));
  /** How far it sticks out: like the face, only that there is much less of everything. */
  const under = (x, y) => { const [k] = zone.polar(x, y), d = base(x, y); return Math.min(d + 0.5 * Math.max(0, soft(x, y) - d), map.depth(x, y) - 0.01) - 0.022 * (1 - Math.min(1, k) ** 5) - 0.03 * clamp(1.2 - socket(x, y)); };
  { // the ground of it
    const rows = 13, turn = 44, pos = [0, mid, under(0, mid)], ix = [], id = (r, i) => (r ? 1 + (r - 1) * turn + (i % turn) : 0);
    for (let r = 1; r <= rows; r++) for (let i = 0; i < turn; i++) { const [x, y] = zone.at(r / rows * 1.005, (i / turn) * TAU); pos.push(x, y, r === rows ? map.depth(x, y) - 0.004 : under(x, y)); }
    for (let i = 0; i < turn; i++) { ix.push(0, id(1, i + 1), id(1, i)); for (let r = 1; r < rows; r++) ix.push(id(r, i), id(r, i + 1), id(r + 1, i), id(r, i + 1), id(r + 1, i + 1), id(r + 1, i)); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    add(paint(g, (c, x, y) => { const [k, a] = zone.polar(x, y); c.copy(red).lerp(deep, clamp(0.9 * clamp(1.35 - socket(x, y)) + 0.55 * k ** 4)).lerp(goo, 0.22 + 0.22 * Math.sin(a * 17) * k); }), '#ffffff', 0.2);
  }
  const line = (list, r, colour, lift = 0.003, closed = false, to = add) => to(tube(list.map(([x, y]) => [x, y, under(x, y) + lift]), r, { n: list.length * 3, sides: 6, closed }), colour, 0.16);
  const strip = (x0, y0, x1, y1, bend, r, colour) => line(Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [lerp(x0, x1, t) + bend * Math.sin(t * Math.PI), lerp(y0, y1, t)]; }), r, colour);
  const top = (x) => mid + ry * 0.93 * Math.sqrt(1 - Math.min(1, x / rx) ** 2);
  for (let i = -4; i <= 4; i++) { const x = i * rx * 0.2; strip(x, top(x), x * 0.9, i % 2 && Math.abs(i) < 4 ? e.y + e.r * 1.35 : e.y + e.r * (Math.abs(i) > 3 ? 0.4 : 1.2), 0, 0.0165, i % 2 ? goo : RAW); } // forehead
  for (const s of [-1, 1]) {
    for (const [q, r, c] of [[1.62, 0.014, dark], [1.36, 0.0165, RAW], [1.1, 0.0145, goo]]) line(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU; return [s * e.x + Math.cos(a) * Math.min(e.r * q, e.x * 1.02), e.y + Math.sin(a) * e.r * q]; }), r, c, 0.004, true);
    const corner = Math.max(m.w * 1.7, 0.1); // from the cheekbones to the corners of the mouth, that is what pulls a smile
    for (let i = 0; i < 4; i++) strip(s * rx * (0.9 - i * 0.03), e.y - 0.02 - i * 0.045, s * corner, m.y + 0.04 - i * 0.024, s * (0.012 - i * 0.008), 0.0165 - i * 0.001, i % 2 ? goo : RAW);
    for (let i = 0; i < 3; i++) strip(s * rx * (0.83 - i * 0.13), mid - 0.05 - i * 0.03, s * rx * (0.6 - i * 0.14), mid - ry * (0.76 + i * 0.05), s * 0.012, 0.014, i % 2 ? RAW : dark);
    strip(s * e.x * 0.42, e.y + e.r * 0.9, s * 0.035, m.y + 0.075, s * -0.006, 0.013, goo);
  }
  { // where the nose was
    let ny = m.y + 0.09, best = -1;
    for (let y = m.y + 0.055; y < e.y; y += 0.01) { const d = soft(0, y) - base(0, y); if (d > best) { best = d; ny = y; } }
    ny = clamp(ny, m.y + 0.075, e.y - 0.02);
    for (const s of [-1, 1]) add(at(ball(1, 14, 10).scale(0.02, 0.031, 0.016), s * 0.026, ny, under(0.026, ny) + 0.003, 0, 0, s * 0.35), '#1a0410', 0.5);
    add(tube([[0, ny + 0.05, under(0, ny + 0.05) + 0.004], [0, ny + 0.01, under(0, ny) + 0.018], [0, ny - 0.025, under(0, ny - 0.025) + 0.008]], 0.0105, { n: 10, sides: 7 }), BONE, 0.4);
  }
  { // a grin without lips
    const w = clamp(m.w * 2.1, 0.12, 0.16), n = sp === DEER ? 7 : 9, curve = (x) => 0.034 * (x / w) ** 2, turnAt = (x, y) => -Math.atan((under(x + 0.012, y) - under(x - 0.012, y)) / 0.024), gum = (to, y, r) => line([-1.08, -0.75, -0.4, 0, 0.4, 0.75, 1.08].map((u) => [u * w, y + curve(u * w)]), r, RAW, 0.006, false, to);
    add(at(ball(1, 20, 12).scale(w * 1.12, 0.05, 0.016), 0, m.y + 0.012, under(0, m.y) + 0.003), '#1a0410', 0.6);
    gum(add, m.y + 0.052, 0.0175);
    gum(jaw[0], m.y - 0.047, 0.017);
    for (let i = 0; i < n; i++) for (const lower of [0, 1]) {
      const x = ((i + 0.5) / n) * 2 * w - w, y = m.y + curve(x) + (lower ? -0.023 : 0.026), fang = (sp === OCTO || i === 1 || i === n - 2) && !lower ? 1 : 0;
      (lower ? jaw[0] : add)(at(slab((1.86 * w) / n, lower ? 0.04 : 0.044 + 0.01 * fang, 0.026, 0.009), x, y - fang * 0.004, under(x, y) + 0.016, 0, turnAt(x, y)), sp === COP && i === 2 && !lower ? GOLD : i % 3 === 1 ? '#fbe9c4' : BONE, sp === COP && i === 2 ? 0.2 : 0.22, sp === COP && i === 2 && !lower ? 0.85 : 0);
    }
  }
  const bones = hard(kind).list.map(({ x, y, geo }) => geo.clone().translate(0, 0, under(x, y) - map.depth(x, y))); // tusks belong to a skull
  // The edge, raw and uneven, with shreds that got stuck, and what runs down from it
  const rim = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * TAU, [x, y] = zone.at(1.0 + 0.012 * Math.sin(i * 2.3), a); return [x, y, map.depth(x, y) + 0.003]; });
  add(tube(rim, 0.0165, { n: 130, sides: 7, closed: true }), RAW, 0.14);
  add(tube(rim.map(([x, y, z]) => [x * 0.955, mid + (y - mid) * 0.95, z - 0.004]), 0.011, { n: 120, sides: 6, closed: true }), MEAT, 0.14);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * TAU + 0.3 * rnd(i, 7), [x, y] = zone.at(1.04, a), l = 0.03 + 0.035 * rnd(i, 8), z = map.depth(x, y), look = map.look(x * 1.04, mid + (y - mid) * 1.04), out = [Math.sin(a), Math.cos(a) * 0.5 - 0.7];
    add(tube([[x * 0.97, mid + (y - mid) * 0.97, z + 0.004], [x + out[0] * l * 0.5, y + out[1] * l * 0.4, z + 0.018], [x + out[0] * l, y + out[1] * l, z + 0.006]], 0.0125, { n: 7, sides: 6 }).scale(1, 1, 1), new THREE.Color(look[0], look[1], look[2]).lerp(new THREE.Color(RAW), i % 3 ? 0.15 : 0.7), 0.3);
  }
  for (const [a, l, r] of [[2.35, 0.09, 0.011], [2.75, 0.15, 0.013], [3.15, 0.11, 0.012], [3.5, 0.17, 0.0125], [3.95, 0.08, 0.011]]) {
    const [x, y] = zone.at(1.0, a), z = map.depth(x, y) + 0.012;
    add(tube([[x, y, z], [x, y - l * 0.5, z + 0.006], [x, y - l, z]], r * 0.72, { n: 8, sides: 6 }), goo, 0.07, 0, 0.1);
    add(at(ball(1, 10, 8).scale(r * 1.35, r * 2.1, r * 1.3), x, y - l, z), goo, 0.07, 0, 0.12);
  }
  return { still: merge([done(), ...bones]), jaw: jaw[1](), under };
}
/** An eye with nothing around it. It looks along +z. */
function eyeball(sp, r) {
  const [add, done] = kit();
  add(ball(r, 26, 18), '#fdf8ee', 0.07, 0, 0.1);
  add(at(ball(1, 20, 12).scale(r * 0.52, r * 0.52, r * 0.2), 0, 0, r * 0.845), IRIS[sp] || IRIS[0], 0.1, 0, 0.15);
  add(at(ball(1, 16, 10).scale(r * 0.21, r * 0.21, r * 0.12), 0, 0, r * 0.985), '#12040c', 0.08);
  add(at(ball(r * 0.11, 8, 6), r * 0.2, r * 0.24, r * 0.99), '#ffffff', 0.1, 0, 1.2);
  for (let i = 0; i < 9; i++) { // tired
    const a = (i / 9) * TAU + 0.35 * rnd(i, 3), p = (q, b) => [Math.sin(b) * Math.cos(a + q) * r * 1.004, Math.sin(b) * Math.sin(a + q) * r * 1.004, Math.cos(b) * r * 1.004];
    add(tube([p(0, 1.75), p(0.14, 1.35), p(-0.1, 1.05), p(0.12, 0.76 + 0.12 * rnd(i, 5))], r * 0.034, { n: 9, sides: 4 }), '#ff5f7f', 0.2);
  }
  add(at(cyl(r * 0.3, r * 0.42, r * 0.5, 10), 0, 0, -r * 1.05, Math.PI / 2), MEAT, 0.2);
  return done();
}
/** A towel around the head, as it should be in a place like this. */
function towel(kind, zone) {
  const [add, done] = kit(), { position: { array: v }, skinIndex: { array: s } } = kind.geo.attributes, id = boneOf(kind, 'Head'), { p } = kind.bones[id], y = zone.y + zone.ry - 0.035, crown = bounds(kind, 'Head').max.y;
  let front = 0.12, back = -0.12;
  for (let i = 0; i < s.length; i += 4) if (s[i] === id && Math.abs(v[(i / 4) * 3] - p.x) < 0.07 && Math.abs(v[(i / 4) * 3 + 1] - p.y - y) < 0.05) { const z = v[(i / 4) * 3 + 2] - p.z; front = Math.max(front, z); back = Math.min(back, z); }
  const c = (front - back) / 2 + 0.012, a = c * 1.13, mid = (front + back) / 2, h = crown - y + 0.075, cloth = (g, colour) => add(g, colour, 0.9, 0, 0, 'cloth');
  const loop = (k, dy, tilt) => Array.from({ length: 22 }, (_, i) => { const q = (i / 22) * TAU; return [Math.sin(q) * a * k, y + dy - Math.cos(q) * tilt, mid + Math.cos(q) * c * k]; });
  cloth(at(ball(1, 28, 16).scale(a * 1.02, h, c * 1.02), 0, y, mid), '#f3b6d0');
  cloth(tube(loop(1.06, 0.012, 0.018), 0.05, { n: 60, sides: 9, closed: true }), PINK);
  cloth(tube(loop(0.98, 0.075, -0.02), 0.045, { n: 60, sides: 9, closed: true }), '#f6aecb');
  for (const q of [-1, 1]) cloth(tube([[q * 0.02, y + 0.05, mid + c * 1.12], [q * a * 0.5, y + h * 0.62, mid + c * 0.72], [q * a * 0.45, y + h * 0.98, mid], [q * a * 0.15, y + h * 0.62, mid - c * 0.8]], 0.036, { n: 26, sides: 8 }), '#ee9dc1');
  cloth(at(ball(1, 14, 10).scale(0.06, 0.05, 0.045), 0, y + 0.035, mid + c * 1.14), ROSE);
  return done();
}
function cucumber(r) {
  const [add, done] = kit();
  add(at(cyl(r, r, 0.026, 26), 0, 0, 0, Math.PI / 2), '#3f8a37', 0.45);
  add(at(cyl(r * 0.9, r * 0.9, 0.03, 26), 0, 0, 0, Math.PI / 2), '#d9f2a6', 0.3);
  add(at(cyl(r * 0.58, r * 0.58, 0.033, 22), 0, 0, 0, Math.PI / 2), '#b9e07c', 0.25);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; add(at(ball(1, 7, 5).scale(r * 0.05, r * 0.11, 0.006), Math.sin(a) * r * 0.4, Math.cos(a) * r * 0.4, 0.0165, 0, 0, -a), '#fdffe0', 0.4); }
  return done();
}

/**
 * How the mask has to sit on this face so that nothing sticks out of it: tilted along the face, larger for a large one, and out a bit.
 * Returns that, and deep(x, y): how far away the inside of it is then. All of it seen from between the eyes, in the size of the ride.
 */
function fitting(kind, map, zone) {
  const { e } = zone, pts = [], put = (x, y, z) => pts.push([x * 1.2, (y - e.y) * 1.2, (z - e.z) * 1.2]);
  for (let r = 1; r <= 14; r++) for (let i = 0; i < 40; i++) { const [x, y] = zone.at((r / 14) * 0.97, (i / 40) * TAU); put(x, y, map.depth(x, y)); }
  for (const { geo: { attributes: { position: v } } } of hard(kind).list) for (let i = 0; i < v.count; i += 4) put(v.getX(i), v.getY(i), v.getZ(i));
  let best = { cost: 1e9 };
  for (const tilt of [0.08, 0, -0.08, -0.16, -0.24, -0.32, -0.4]) for (let s = 1; s < 1.32; s += 0.04) for (const out of [0, 0.02, 0.04, 0.07, 0.1]) {
    const c = Math.cos(tilt), n = Math.sin(tilt);
    let cost = (s - 1) + tilt * tilt * 1.6 + out;
    for (const [x, y, z0] of pts) { const z = z0 - out, w = (z * c - y * n) / s; if (w > SHELL.back) cost += 3 * Math.max(0, w + 0.012 - shell(x / s, (y * c + z * n) / s)); }
    if (cost < best.cost) best = { cost, tilt, s, out };
  }
  const { tilt, s, out } = best, c = Math.cos(tilt), n = Math.sin(tilt);
  return {
    ...best,
    deep: (x, y) => { const v = y / s; return out + (shell(x / s, v) * c + v * n) * s - 0.022; },
    into: (x, y, z) => { const u = x / s, v = (y * c + (z - out) * n) / s; return [u, v, Math.min(((z - out) * c - y * n) / s, shell(u, v) - 0.02)]; },
  };
}
const cache = new Map();
/** Everything that all victims of one kind share. */
function prepare(kind, sp) {
  if (!cache.has(sp)) {
    const map = relief(kind), zone = zoneOf(kind, map), id = boneOf(kind, 'Head'), H = kind.bones[id].p, face = flesh(kind, sp, map, zone), move = (g) => g.translate(H.x, H.y, H.z), { e, gap } = zone;
    const lips = (x, y) => { // so that a face stays a face when nobody is behind it
      const c = map.look(x, y).slice(), k = Math.hypot(x / gap.w, (y - gap.y) / gap.h), q = Math.hypot((Math.abs(x) - e.x) / e.r, (y - e.y) / e.r), mix = (to, m) => { for (let i = 0; i < 3; i++) c[i] = lerp(c[i], to[i], m); };
      mix([0.72, 0.1, 0.2], 0.75 * ramp(k, 1.75, 1.35));
      mix([0.3, 0.05, 0.12], 0.5 * ramp(q, 1.35, 1.0));
      return c;
    };
    const skin = map.look(zone.rx * 0.8, zone.y - 0.03), colour = new THREE.Color(skin[0], skin[1], skin[2]), r = e.r * 1.02, seat = 0.36 + (H.y - 0.05) * 1.2;
    cache.set(sp, {
      map, zone, H, colour, flat: smooth(zone, map.depth), woven: weave(zone, map.depth, lips, { raw: MEAT, rim: RAW }), fit: fitting(kind, map, zone), rest: faceless(kind, zone), bare: rigid(move(face.still), id), jaw: move(face.jaw),
      ball: eyeball(sp, r), eyes: [1, -1].map((s) => [s * e.x, e.y, face.under(e.x, e.y) + r * 0.62]), r, towel: move(towel(kind, zone)), slice: cucumber(e.r * 1.22), slices: [1, -1].map((s) => [s * e.x, e.y, map.depth(e.x, e.y) + 0.04, s * e.turn * 0.75]),
      high: seat + e.y * 1.2, chin: seat + (zone.y - zone.ry) * 1.2, front: 0.06 + e.z * 1.2, // about where that is on the throne
    });
    const g = cache.get(sp);
    ready(g.woven, g.flat, g.fit.deep);
  }
  return cache.get(sp);
}

// ------------------------------------------------------------------ on somebody
/** What a happy guest wears: a towel, and a slice of cucumber on each eye. */
function dress(pup, sp, view) {
  const g = prepare(pup.kind, sp), all = new THREE.Group(), put = (geo) => { const m = new THREE.Mesh(geo, view.itemMat); m.castShadow = true; all.add(m); return m; };
  put(g.towel).position.copy(g.H).negate();
  for (const [x, y, z, turn] of g.slices) { const m = put(g.slice); m.position.set(x, y, z); m.rotation.set(-0.08, turn, 0); }
  pup.bones[pup.index.Head / 7].add(all);
  return all;
}

const inv = new THREE.Matrix4(), HM = new THREE.Matrix4(), MM = new THREE.Matrix4(), SM = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
/** Eyes that jump around, one place after the other. */
const dart = (T, i, k = 3.4) => { const n = Math.floor(T * k), f = ramp(T * k - n, 0, 0.22), v = (m) => (rnd(m, i) - 0.5) * 2; return lerp(v(n - 1), v(n), f); };
class Look {
  constructor(pup, sp, view) {
    const g = this.kit = prepare(pup.kind, sp), bone = (n) => pup.bones[pup.index[n] / 7], stuck = (geo, to, mat = view.itemMat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; to.add(m); return m; };
    Object.assign(this, { pup, sp, view, head: bone('Head'), group: new THREE.Group(), mask: { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 }, at: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, pegs: [0, 0, 0], from: new THREE.Vector3(), turn: new THREE.Quaternion(), seed: 1 + Math.floor(Math.random() * 97) });
    this.bare = pup.wear(g.bare);
    this.jaw = stuck(g.jaw, this.head, pup.mesh.material);
    this.towel = stuck(g.towel, this.head);
    for (const m of [this.jaw, this.towel]) m.position.copy(g.H).negate();
    this.balls = g.eyes.map((p) => { const m = stuck(g.ball, this.head); m.position.set(...p); return m; });
    this.slices = g.slices.map(() => stuck(g.slice, this.group));
    this.eyes = bone('Eyes');
    this.hide = ['KO', 'Open', 'Eyes', 'BrowL', 'BrowR'].map(bone).filter(Boolean);
    this.top = bone('Top');
    this.hat = sp === DEER ? null : this.top; // antlers do not come off
  }
  dispose() { this.face?.dispose(); this.gum?.dispose(); }
  /** What moves between head and mask. It is made while the mask is on its way, one thing per frame, so that nothing stutters. */
  weave() {
    if (this.gum) return;
    const { kit: g, view: { itemMat }, seed } = this;
    if (!this.face) { this.face = new Face(g.woven, itemMat, { t0: PULL, t1: OFF, pegs: this.pegs, seed }); this.group.add(this.face.mesh); return; }
    this.gum = new Gum(g.woven, itemMat, { t0: PULL, t1: OFF, skin: g.colour, goo: murk(this.sp, 0.95), into: g.fit.into, seed });
    this.group.add(this.gum.mesh);
  }
  set(o) {
    const { pup, kit: g, balls, head, mask } = this, { t, T, done, since, left, lying, calm } = o, off = t >= HOLD, coal = pup.mesh.material.userData.u.uBurn.value.x > 0.55, { e } = g.zone, w = calm ? 0 : 1;
    const lid = lying && pup.lid; // the mind reader is at work, and the towel goes up with the top of the head
    pup.mesh.geometry = !off ? pup.kind.geo : lid ? lid(g.rest) : g.rest; // under the mask nobody sees how it is done
    this.bare.visible = this.jaw.visible = off;
    this.towel.visible = !coal;
    if (lid) { const { top } = this; this.towel.quaternion.copy(top.quaternion); this.towel.position.copy(g.H).negate().sub(top.userData.rest).applyQuaternion(top.quaternion).add(top.position); } else if (this.hat) this.hat.scale.setScalar(1e-4);
    if (off) for (const b of this.hide) b.scale.setScalar(1e-4);
    else if (t < 0.12) this.eyes.scale.set(1, 0.13, 1); // lids that are shut, the slices are about to slide off
    for (const m of balls) m.visible = off && !coal && !lid; // it brings its own
    for (const m of this.slices) m.visible = false;
    if (!lying) this.ride(o); // everything that needs the mask
    if (!off) return;
    // Teeth that chatter, and a jaw that drops when they see themselves
    const gape = lying ? 0.6 : !done ? 0.35 * w * Math.abs(Math.sin(T * 9)) : ramp(since, 0.05, 0.2) * (1 - ramp(since, 0.35, 0.6)) + 0.16 * w * Math.max(0, Math.sin(T * 34)) * (1 - ramp(since, 0.9, 1.1)) + 1.35 * ramp(since, 1.25, 1.5) * (1 - 0.45 * ramp(since, 2.2, 2.6));
    this.jaw.position.set(-g.H.x, -g.H.y - 0.034 * gape, -g.H.z - 0.006 * gape);
    // Where they look: everywhere at once, at the mask that leaves, at you, at their own face, and then at nothing
    const out = lying || (done && since > 2.35), roll = lying ? 1 : ramp(since, 2.05, 2.4);
    inv.copy(head.matrixWorld).invert();
    balls.forEach((m, i) => {
      const s = i ? -1 : 1, big = (t < PULL ? 1 + 0.1 * ramp(t, HOLD, HOLD + 0.4) : done ? 1 + 0.16 * Math.max(0, 1 - Math.abs(since - 0.12) / 0.2) + 0.13 * ramp(since, 1.2, 1.45) * (1 - roll) : 1.1), suck = done ? 0 : ramp(t, HOLD, HOLD + 0.3) * (1 - ramp(t, PULL + 0.25, PULL + 0.8));
      m.scale.setScalar(big);
      m.position.z = g.eyes[i][2] + 0.05 * suck;
      let yaw, pitch;
      const at = (x, y, z) => { va.set(x, y, z).add(this.base).applyMatrix4(inv).sub(m.position); yaw = Math.atan2(va.x, va.z); pitch = -Math.atan2(va.y, Math.hypot(va.x, va.z)); };
      if (lying) { yaw = s * 0.35; pitch = -0.75; }
      else if (t < PULL) { yaw = dart(T * (calm ? 0.3 : 1), 3) * 0.6; pitch = dart(T * (calm ? 0.3 : 1), 8) * 0.38; }
      else if (!done) at(mask.p.x, mask.p.y, mask.p.z);
      else if (since < 1.05) { at(0.12, 1.4, 3.2); yaw += w * 0.05 * dart(T, 5, 7); pitch += w * 0.05 * dart(T, 6, 7); }
      else at(mask.p.x, mask.p.y - 0.62, mask.p.z);
      yaw = clamp(yaw, -0.45, 0.45) * (1 - roll) + s * 0.35 * roll;
      pitch = lerp(clamp(pitch, -0.8, 0.7), -0.95, roll);
      m.rotation.set(pitch, yaw, 0, 'YXZ');
    });
    void out; void left; void e;
  }
  /** Mask, stretching skin, strands and cucumbers, all in the space of the ride. */
  ride(o) {
    const { pup, kit: g, head, mask: shown, at: mask, group, from, turn } = this, { t, T, done, since, left, calm } = o, w = calm ? 0 : 1, { e } = g.zone;
    pup.mesh.updateWorldMatrix(true, true);
    this.base ??= new THREE.Vector3();
    this.base.setFromMatrixPosition(group.parent.matrixWorld);
    HM.copy(head.matrixWorld);
    for (let i = 0; i < 3; i++) HM.elements[12 + i] -= this.base.getComponent(i);
    // On the face the mask goes wherever the head goes
    va.set(0, e.y, e.z).applyMatrix4(HM);
    inv.extractRotation(HM);
    qb.setFromRotationMatrix(inv);
    if (t < PULL) {
      const k = clamp((t - 0.04) / (HOLD - 0.04)), q = k * k * (1.6 - 0.6 * k);
      if (k < 1) { // swings around the corner and right into their face
        waiting({ T, rider: 1, calm }, mask.p, mask.q);
        const mid = vb.set(0.44, 1.72, 1.35), a = (1 - q) ** 2, b = 2 * q * (1 - q), c = q * q;
        mask.p.multiplyScalar(a).addScaledVector(mid, b).addScaledVector(va, c);
        mask.q.slerp(qb, ease(q));
      } else {
        const hum = w * ramp(t, HOLD, HOLD + 0.3), thump = Math.exp(-(t - HOLD) * 9);
        mask.p.copy(va).add(vb.set(Math.sin(T * 67) * 0.006 * hum, Math.sin(T * 59) * 0.006 * hum, -0.03 * thump * Math.cos((t - HOLD) * 30)));
        mask.q.copy(qb).multiply(turned(qa, 0, 0, Math.sin(T * 53) * 0.014 * hum));
      }
      this.held = false;
    } else {
      if (!this.held) { this.held = true; from.copy(va); turn.copy(qb); }
      const k = pulled(t), step = w * 0.012 * Math.sin(t * 21) * (1 - k), far = AWAY * k + step;
      mask.p.copy(from).add(vb.set(0.1 * k, 0.13 * k + w * 0.008 * Math.sin(T * 43), far));
      mask.q.copy(turn).slerp(turned(qa, -0.12, 0.1, 0.05), k);
      if (done) { // off to the side with a whip, and there it hangs and shows what it has got
        const s = snap(since, calm ? 9 : 5.5, calm ? 0 : 11), r = calm ? 0 : Math.exp(-since * 2.6) * Math.sin(since * 11);
        mask.p.lerp(vb.set(...HOOK), s);
        mask.q.slerp(turned(qa, 0.06 + 0.12 * r, -0.24 + 0.3 * r, 0.2 * r + 0.012 * Math.sin(T * 1.1) * w), Math.min(1, s));
      }
    }
    { // the steel follows the face it holds
      const { tilt, s, out } = g.fit, f = ramp(t, HOLD * 0.4, HOLD), a = tilt * f * (done ? 1 - ramp(since, 0.05, 0.45) : 1), [x, y, z] = PEGS;
      shown.s = lerp(1, s, f);
      shown.q.copy(mask.q).multiply(turned(qa, a, 0, 0));
      shown.p.set(0, 0, out * f).applyQuaternion(mask.q).add(mask.p);
      this.pegs.splice(0, 3, x * shown.s, (y * Math.cos(a) - z * Math.sin(a)) * shown.s, out * f + (y * Math.sin(a) + z * Math.cos(a)) * shown.s);
    }
    this.slices.forEach((m, i) => { // they slide off, one after the other
      const [x, y, z, a] = g.slices[i], s = i ? -1 : 1, d = Math.max(0, t - 0.05 - i * 0.07), slide = Math.min(d, 0.13), fall = Math.max(0, d - 0.13);
      m.visible = t < 1.1;
      if (!m.visible) return;
      m.position.set(x + s * slide * 0.5, y - slide * 0.75, z + slide * 0.18).applyMatrix4(HM);
      m.position.x += s * fall * 0.55;
      m.position.y -= fall * (0.6 + 4.6 * fall);
      m.position.z += fall * 0.75;
      m.quaternion.copy(qb).multiply(turned(qa, -0.08 - fall * 9, a + slide * s, slide * s * 4));
      m.scale.setScalar(1.2 * (1 - ramp(t, 0.85, 1.1)));
    });
    if (t > 0.1) this.weave();
    if (t < HOLD) { for (const q of [this.face, this.gum]) if (q) q.mesh.visible = false; return; }
    while (!this.gum) this.weave(); // somebody who joins in the middle
    const { face, gum } = this, suck = ramp(t, HOLD, HOLD + 0.35);
    MM.compose(mask.p, mask.q, one);
    face.mesh.visible = !done || left > 0;
    if (face.mesh.visible) face.lay({ t, T, head: HM, mask: MM, suck: suck * (0.7 + 0.3 * w * Math.sin(T * 12)) * (done ? 1 - ramp(since, 0, 0.2) : 1), jiggle: 0.006 * w * suck, done: done ? since : -1, calm });
    gum.mesh.visible = t > PULL;
    if (gum.mesh.visible) gum.lay({ t, T, head: HM, mask: MM, steel: SM.compose(shown.p, shown.q, va.setScalar(shown.s)), calm });
  }
}

// ------------------------------------------------------------------ poses
function sit(p, sp, spread = 0.1) {
  if (sp === OCTO) return;
  p.legs(-1.4, spread);
  p.move('Body', 0, -0.05, 0);
}
/** Nothing in the world to worry about. Hums a little song. */
function enjoy(p, { T, calm }, sp) {
  const w = calm ? 0.3 : 1, a = Math.sin(T * 1.5), beat = Math.sin(T * 3);
  p.rest();
  sit(p, sp);
  p.arms(-1.2, 0.36);
  p.turn('ArmR', Math.max(0, beat) * -0.18 * w);
  p.turn('Body', -0.1, 0, a * 0.03 * w);
  p.turn('Head', -0.1, Math.sin(T * 0.8) * 0.08 * w, a * 0.11 * w);
  p.show('Eyes', 0.1);
  p.show('Open', 0.4 + 0.3 * Math.max(0, Math.sin(T * 6) * Math.sin(T * 1.1)));
  p.brows(-0.8);
  if (sp !== DEER) p.show('Top', 0); // a towel instead
  if (sp !== OCTO) { p.turn('LegL', Math.max(0, beat) * 0.3 * w); p.turn('LegR', Math.max(0, -beat) * 0.3 * w); }
  return 14;
}
function pose(p, o) {
  const { T, t, sp, done, since, calm } = o, w = calm ? 0 : 1, mix = (a, b, k) => a + (b - a) * k;
  p.rest();
  sit(p, sp);
  p.show('Eyes', t < 0.12 ? 1 : 1.3);
  p.show('Open', 1.3);
  p.brows(-1.7);
  if (!done) {
    const wake = ramp(t, 0.03, 0.2), hit = t < HOLD ? 0 : Math.exp(-(t - HOLD) * 7), hold = ramp(t, HOLD - 0.05, HOLD + 0.18), pull = ramp(t, PULL, PULL + 0.3), far = pulled(t), s = Math.sin(T * 57) * w, s2 = Math.sin(T * 43 + 1) * w;
    // First they jump, then they push against the mask, and then they reach for what it takes away
    p.arms(mix(mix(mix(-1.2, -2.6, wake), -2.05, hold), -1.75, pull) + s * 0.09 * hold, mix(mix(mix(0.36, 0.75, wake), 0.2, hold), -0.65, pull) + s2 * 0.05 * hold);
    p.turn('ArmL', s2 * 0.12 * pull);
    p.turn('ArmR', s * 0.12 * pull);
    p.turn('Body', mix(mix(-0.1, -0.02, wake), 0.06, hold) - hit * 0.22 + pull * (0.12 + 0.12 * far) + s * 0.015 * hold, 0, s2 * 0.022 * hold);
    p.turn('Head', mix(mix(-0.1, 0.02, wake), -0.02, hold) - hit * 0.26 - pull * 0.08 + s2 * 0.03 * hold, s * 0.05 * hold * (1 - 0.6 * pull), s2 * 0.06 * hold * (1 - 0.5 * pull));
    p.move('Head', 0, 0.02 * pull + 0.02 * far, 0.05 * pull + 0.07 * far); // necks are elastic as well
    p.legs(-0.12 * hold + s * 0.05 * hold, 0.1 * hold);
    if (sp !== OCTO) { p.turn('LegL', Math.sin(T * 17) * 0.35 * hold * w); p.turn('LegR', -Math.sin(T * 17) * 0.35 * hold * w); }
    p.squash = hit * 0.1 - 0.05 * pull;
    return t < HOLD + 0.15 ? 34 : 40;
  }
  // Free at last. They look at you, they feel their cheeks, they look over there, and that was too much
  const back = Math.exp(-since * 5) * Math.cos(since * 9), feel = ramp(since, 0.45, 0.8), turn = ramp(since, 0.95, 1.3), out = ramp(since, 2.05, 2.45), sad = 1 - out, tremble = Math.sin(T * 38) * 0.02 * w * sad;
  p.arms(mix(mix(-1.3, -2.12, feel), -0.75, out) - back * 0.5, mix(mix(0.5, 0.16, feel), 0.34, out) + Math.abs(back) * 0.7);
  p.turn('Body', mix(0.04, -0.12, out) - back * 0.3, 0.1 * turn * sad, mix(0, -0.1, out));
  p.turn('Head', mix(0.02, -0.3, out) - back * 0.45 + tremble, mix(0, 0.5, turn) * mix(1, 0.35, out), mix(0.05 * feel, -0.34, out) + tremble);
  p.legs(back * -0.25, 0.04);
  p.squash = -Math.max(0, back) * 0.08;
  return since < 0.3 ? 46 : 13;
}

// ------------------------------------------------------------------ the close look
/** Shots like in a film: [until, from, to], each a slow move, and a cut in between. x, y, z, turn, up, far, roll. */
const SHOTS = [
  [HOLD - 0.02, [0.06, 1.4, 0.2, -0.14, 0.1, 4.2, 0], [0.04, 1.42, 0.3, -0.06, 0.08, 3.6, 0.02]],
  [PULL, [0, 1.4, 0.45, 0.12, -0.02, 3.0, -0.03], [0, 1.42, 0.5, 0.05, 0.02, 2.2, 0.04]],
  [OFF, [0, 1.42, 0.45, 1.24, 0.06, 3.2, 0], [0, 1.4, 0.86, 1.0, 0.1, 3.95, -0.03]],
  [OFF + 1.0, [0, 1.38, 0.3, 0.02, -0.02, 3.0, 0.02], [0, 1.42, 0.35, 0, -0.04, 2.25, -0.04]],
  [OFF + 2.45, [0.42, 1.46, 0.2, -0.1, 0.02, 3.9, 0.02], [0.42, 1.46, 0.2, -0.02, 0.02, 3.65, 0]],
  [OFF + 9, [0.62, 1.52, 0.3, -0.02, 0.02, 3.6, 0.03], [0.82, 1.62, 0.36, 0.05, 0.02, 3.1, 0.02]],
];
function shot({ t, T, calm, done }) {
  const i = SHOTS.findIndex(([end]) => t < end), n = i < 0 ? SHOTS.length - 1 : i, [end, a, b] = SHOTS[n], start = n ? SHOTS[n - 1][0] : 0, k = ease(clamp((t - start) / Math.min(end - start, 2))), [x, y, z, turn, up, far, roll] = a.map((v, j) => lerp(v, b[j], k));
  const sway = calm ? 0 : 1, shake = !done && t > HOLD ? sway * (t < PULL ? 0.006 : 0.004) : 0;
  return { x: x + Math.sin(T * 49) * shake, y: y + Math.sin(T * 41) * shake, z, turn: turn + Math.sin(T * 0.7) * 0.03 * sway, up, far, roll, alone: n === 2 };
}
function light({ t, done, since }, rich) {
  const grim = done ? 1 : ramp(t, HOLD, PULL), cold = done ? ramp(since, 0, 0.3) : 0, show = done ? ramp(since, 0.9, 1.1) : 0; // on what hangs there
  return {
    hemi: [cold > 0.5 ? '#a9a0e0' : '#e0a8d8', (rich ? 0.75 : 1.0) * (1 - 0.35 * grim)], key: [cold > 0.5 ? '#ffe9e2' : '#fff0ea', (rich ? 1.35 : 1.7) * (1 - 0.12 * grim)],
    rim: [cold > 0.5 ? '#7f8bff' : '#ff4fa8', 2.4], lamp: [cold > 0.5 ? '#ffe0d0' : '#ffb8d8', 3.2 - 1.2 * grim + 1.2 * show], at: [lerp(0.7, 1.0, show), lerp(2.0, 1.55, show), lerp(1.5, 1.35, show)], env: 0.3 - 0.08 * grim,
  };
}
/** The back room. A clothes line with everybody who was here today. */
function room() {
  const [add, done] = kit(), out = [];
  for (let i = 0; i < 41; i++) { const a = (i / 40 - 0.5) * 3.9, R = 2.05 + (i % 2) * 0.05; add(at(cyl(0.135, 0.135, 3.4, 10), Math.sin(a) * R, 1.6, -Math.cos(a) * R), i % 2 ? '#c2447f' : '#8c2a63', 0.85, 0, 0, 'cloth'); }
  for (let x = -7; x < 7; x++) for (let z = -5; z < 7; z++) add(at(box(0.434, 0.06, 0.434), x * 0.44 + 0.22, -0.03, z * 0.44), (x + z) & 1 ? '#f1c9d8' : '#7c3c62', 0.4);
  for (const [x, z, r, s] of [[0.35, 0.75, 0.34, 1], [-0.5, 0.5, 0.2, 4], [0.9, 0.2, 0.16, 7]]) add(at(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2), x, 0.012 + s * 0.0004, z), '#5e1f52', 0.08);
  const line = (x) => 2.2 - 0.12 * Math.cos((x / 1.6) * 1.5);
  add(tube(Array.from({ length: 11 }, (_, i) => { const x = -1.6 + i * 0.32; return [x, line(x), -1.35]; }), 0.012, { n: 40, sides: 6 }), '#fff1dc', 0.8);
  [[-1.44, COP, 0.2], [-0.9, OCTO, 1.4], [-0.34, DEER, 2.6], [0.24, BOAR, 3.9]].forEach(([x, sp, k]) => { // faces, hung up to dry
    const g = cache.get(sp);
    for (const s of [-1, 1]) add(at(slab(0.03, 0.1, 0.035, 0.008), x + s * 0.12, line(x) - 0.02, -1.33), '#ffd27a', 0.6, 0, 0, 'wood');
    if (g) out.push(still(g.woven, (px, py, pz) => { const q = droop(g.zone, px, py, pz, g.flat(px, py), { f: (h) => 0.05 * Math.sin(k + h * 2), s: (h) => 0.07 * Math.sin(k * 1.7 + h * 1.5), long: 1.05, size: 0.98 }); return [q[0] + x, q[1] + line(x) - 0.05, q[2] - 1.33]; }, 0.014, false));
  });
  for (const s of [-1, 1]) { // shelves with creams, and with what floats in them
    add(at(slab(0.95, 0.04, 0.2, 0.012), s * 1.2, 1.0, -1.42), CREAM, 0.5);
    for (let i = 0; i < 4; i++) {
      const x = s * 1.2 + (i - 1.5) * 0.22, h = 0.15 + 0.05 * rnd(i, s + 3);
      add(at(cyl(0.072, 0.072, h, 18), x, 1.02 + h / 2, -1.42), ['#8fe3cf', '#ffb0d4', '#d9f2a6', '#c9b6f2'][(i + (s > 0 ? 1 : 0)) % 4], 0.12);
      add(at(cyl(0.078, 0.078, 0.03, 18), x, 1.035 + h, -1.42), GOLD, 0.25, 0.8);
      if (i % 2) add(at(ball(0.042, 14, 10), x, 1.02 + h * 0.5, -1.352), '#fdf8ee', 0.1); else continue;
      add(at(ball(0.019, 10, 8), x + 0.006, 1.02 + h * 0.5, -1.316), i === 1 ? '#3a7a34' : '#8a5218', 0.1);
      add(at(ball(0.009, 8, 6), x + 0.008, 1.02 + h * 0.5, -1.302), '#12040c', 0.1);
    }
  }
  skull(add, 1.42, 0, -0.85, -0.6, 0.15);
  for (const [x, z, h] of [[-1.4, -0.72, 0.24], [-1.58, -0.5, 0.15]]) candle(add, x, 0, z, h);
  return merge([done(), ...out]);
}

// ------------------------------------------------------------------ the food
/** A face like any other: the item does not say whose it was. */
const PLAIN = (() => {
  const bump = (x, y, cx, cy, w, h) => Math.exp(-(((x - cx) / w) ** 2) - ((y - cy) / h) ** 2), zone = { e: { x: 0.115, y: 0.06, z: 0.24, r: 0.062, turn: 0.3 }, y: 0, rx: 0.27, ry: 0.27, gap: { y: -0.115, w: 0.1, h: 0.034 } };
  const wave = (a) => 1 + 0.035 * Math.sin(a * 5 + 1) + 0.02 * Math.sin(a * 11 + 2.5);
  zone.at = (k, a) => [Math.sin(a) * zone.rx * k * wave(a), Math.cos(a) * zone.ry * k * wave(a)];
  zone.polar = (px, py) => { const a = Math.atan2(px, py); return [Math.hypot(px / zone.rx, py / zone.ry) / wave(a), a]; };
  const depth = (x, y) => 0.2 * Math.sqrt(Math.max(0, 1 - (x / 0.36) ** 2 - (y / 0.36) ** 2)) + 0.085 * bump(x, y, 0, -0.025, 0.05, 0.055) + 0.03 * bump(Math.abs(x), y, 0.17, -0.06, 0.07, 0.06) + 0.035 * bump(Math.abs(x), y, 0.115, 0.145, 0.075, 0.022)
    + 0.03 * (bump(x, y, 0, -0.063, 0.1, 0.02) + bump(x, y, 0, -0.17, 0.09, 0.02));
  return { zone, depth };
})();
const colours = (f) => (x, y) => { const c = new THREE.Color(f(x, y)); return Float32Array.of(c.r, c.g, c.b, 0.42, 0, 0, 0); };
/** Fresh and floppy, as it lies over a hand. It still looks at you. */
function face() {
  const { zone, depth } = PLAIN, woven = weave(zone, depth, colours((x, y) => (Math.abs(Math.abs(x) - 0.115) < 0.075 && Math.abs(y - 0.147) < 0.014 ? '#7a4632' : Math.hypot(x / 0.12, (y + 0.115) / 0.062) < 1 ? '#e0607c' : Math.hypot((Math.abs(x) - 0.18) / 0.06, (y + 0.06) / 0.05) < 1 ? '#ff9f9a' : '#f7b896')), { raw: MEAT, rim: RAW });
  return still(woven, (x, y, z) => {
    const r = Math.hypot(x, y) / 0.27, out = (z - 0.15) * 0.62 - 0.075 * (x / 0.27) ** 2 - 0.06 * Math.max(0, -y / 0.27) ** 3 + 0.013 * Math.sin(x * 31 + y * 9) * r, up = y * 0.98;
    return [x * 0.94, 0.17 + up * 0.62 + out * 0.78, -up * 0.78 + out * 0.62];
  }, 0.02);
}
/** The same, golden and crisp, with blisters all over. As a sheet that stands up, looking along +z. */
function crisp() {
  const { zone, depth } = PLAIN, [add, done] = kit(), at0 = (x, y, z) => { const r = Math.hypot(x, y) / 0.27; return [x * 0.92, y * 0.92, z * 0.72 + 0.022 * Math.sin(Math.atan2(x, y) * 9 + 1) * r ** 3 + 0.007 * Math.sin(x * 60) * Math.sin(y * 52)]; };
  const woven = weave(zone, depth, colours((x, y) => { const r = Math.hypot(x, y) / 0.27, k = clamp(1.25 * r ** 3 + 0.25 * Math.sin(x * 47 + y * 31) * Math.sin(y * 39 - x * 21)); return `#${new THREE.Color('#f3b04a').lerp(new THREE.Color('#9a4f16'), Math.abs(Math.abs(x) - 0.115) < 0.075 && Math.abs(y - 0.147) < 0.016 ? 0.9 : k).getHexString()}`; }), { raw: '#d98a30', rim: '#8a4412', rough: 0.5 });
  add(still(woven, at0, 0.024), '#ffffff', 0.36);
  for (let i = 0; i < 44; i++) { // blisters
    const a = rnd(i, 1) * TAU, k = 0.18 + 0.74 * Math.sqrt(rnd(i, 2)), [x, y] = zone.at(k, a), s = 0.008 + 0.013 * rnd(i, 3);
    if (Math.hypot(Math.abs(x) - 0.115, y - 0.06) < 0.085 || Math.hypot(x / 0.12, (y + 0.115) / 0.06) < 1.1) continue;
    const [px, py, pz] = at0(x, y, depth(x, y));
    add(at(ball(1, 9, 7).scale(s, s, s * 0.7), px, py, pz + 0.002), ['#ffd27a', '#f0a03c', '#c9722a'][i % 3], 0.28);
  }
  return done();
}
/** Lying down, as it is carried around. */
const cracker = () => at(crisp(), 0, 0.045, 0, -Math.PI / 2 + 0.22);
function plate(mask, thing) {
  const [add, done] = kit(), out = [thing('plate').clone()], base = thing('plate').boundingBox.max.y * 0.55, green = mask & P.LETTUCE;
  if (green) out.push(thing('on_lettuce').clone().translate(0, base, 0));
  if (mask & P.TOMATO) out.push(thing('on_tomato').clone().translate(0, base + (green ? 0.03 : 0), 0));
  const y = base + (green ? 0.07 : 0.02), look = crisp();
  out.push(at(look.scale(0.78, 0.78, 0.78), 0, y + 0.185, -0.07, -0.24)); // it stands there and looks at whoever eats it
  // A dip, and a small flag: nobody can miss what this is
  add(at(lathe([[0.001, 0], [0.05, 0.004], [0.066, 0.045], [0.058, 0.045], [0.046, 0.016], [0.001, 0.012]], 18), 0.16, y - 0.015, 0.13), '#ffffff', 0.15);
  add(at(cyl(0.056, 0.056, 0.008, 18), 0.16, y + 0.022, 0.13), '#ff5f8f', 0.12);
  add(at(cyl(0.006, 0.006, 0.26, 6), -0.17, y + 0.3, -0.1, 0, 0, 0.12), '#e8cf9c', 0.7);
  add(at(slab(0.15, 0.105, 0.012, 0.004), -0.105, y + 0.385, -0.1, 0, 0, 0.12), '#ff8fc0', 0.7, 0, 0, 'cloth');
  add(at(solid(heart(0.07), 0.008, 0.003), -0.103, y + 0.39, -0.095, 0, 0, 0.12), '#ffffff', 0.4, 0, 0.4);
  out.push(done());
  return merge(out);
}

// ------------------------------------------------------------------ steam and drops
const SNAPS = [0.55, 0.66, 0.74, 0.81, 0.87, 0.94].map((k) => lerp(PULL, OFF, k));
function fx(o, { emit, shake, chance }) {
  const { on, t, done, since, rider, calm, sp } = o, g = on && cache.get(sp);
  if (!on) {
    if (rider > 0.6 && chance(1.5)) emit({ x: (Math.random() - 0.5) * 0.8, y: 1.75, z: 0.35, up: 0.5, vel: 0.15, life: 1.5, size: 0.2, grow: 0.4, kind: 3, color: ['#ffffff', '#ffb3dc', '#bff0e4'] });
    if (rider > 0.6 && chance(0.8)) emit({ x: (Math.random() - 0.5) * 0.5, y: 1.7, z: 0.3, up: 0.6, vel: 0.1, life: 1.2, size: 0.2, kind: 2, color: ['#ff9ae0', '#fff1a8'] });
    return;
  }
  if (!g) return;
  const { high, front, chin } = g, goo = `#${murk(sp, 0.95).getHexString()}`, wet = [goo, RAW, goo], reach = front + AWAY * pulled(t);
  if (o.hit(HOLD)) { shake(0.2); emit({ y: high, z: front + 0.15, n: 12, spread: 0.36, vel: 1.2, up: 0.4, drag: 3, life: 0.45, size: 0.34, grow: 0.9, color: '#fff6f8', alpha: 0.75 }); }
  if (t > HOLD && t < PULL + 0.2) for (const s of [-1, 1]) if (chance(calm ? 4 : 11)) emit({ x: s * 0.46, y: high - 0.02, z: front - 0.08, vel: 0.25, up: 0.75, drag: 1.2, life: 0.75, size: 0.3, grow: 1.8, color: ['#ffffff', '#ffe3ee'], alpha: 0.55 });
  if (t > HOLD + 0.3 && !done && chance(7)) emit({ x: (Math.random() - 0.5) * 0.4, y: chin + 0.05, z: lerp(front, reach, Math.random()), vel: 0.2, up: 0.1, g: 7, life: 0.55, size: 0.075, color: wet });
  SNAPS.forEach((s, i) => { if (o.hit(s)) { shake(0.05); emit({ x: (i % 2 ? 1 : -1) * 0.12, y: high - 0.05, z: (front + reach) / 2, n: 5, spread: 0.12, vel: 1.1, up: 0.6, g: 7, life: 0.5, size: 0.08, color: wet }); } });
  if (o.hit(OFF)) { // off it comes
    shake(0.26);
    emit({ y: high - 0.05, z: front + 0.12, n: 26, spread: 0.24, vel: 2.4, up: 1.7, g: 8, drag: 0.6, life: 0.8, size: 0.13, color: wet });
    emit({ y: high, z: front + 0.5, n: 7, spread: 0.3, vel: 0.9, up: 0.5, drag: 2, life: 0.5, size: 0.5, grow: 1, color: goo, alpha: 0.5 });
  }
  if (done && chance(since < 2 ? 6 : 2.2)) emit({ x: (Math.random() - 0.5) * 0.28, y: chin, z: front - 0.02, vel: 0.05, up: 0, g: 6, life: 0.6, size: 0.075, color: goo });
  if (done && o.left && since > 0.6 && chance(since < 3 ? 5 : 1.8)) emit({ x: HOOK[0] + (Math.random() - 0.5) * 0.3, y: 1.1, z: HOOK[2] + 0.1, vel: 0.05, up: 0, g: 6, life: 0.55, size: 0.075, color: wet });
}

export const facial = {
  model, parts, move, lever: { x: -1.06, z: 0.42, r: 1.2 }, prepare, dress, enjoy, pose, Look, shot, light, room, fx, after: 0.01, glow: '#ff9fd0',
  splat: ({ t, done, since }) => (done ? 0.12 + 0.42 * ramp(since, 0, 0.1) : 0.12 * ramp(t, lerp(PULL, OFF, 0.6), OFF)),
  drain: (o) => (o.on && !o.done ? 0.2 * ramp(o.t, HOLD, HOLD + 0.4) * (o.calm ? 1 : 0.88 + 0.12 * Math.sin(o.t * 7)) : 0),
  say: { idle: 'Wait for a guest, or drag a body here', pull: 'Pull the lever', strap: 'Strap them in', busy: 'Hold still!' },
  items: { [K.FACE]: face, [K.GRL_FACE]: cracker }, plate,
};
