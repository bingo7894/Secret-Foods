// The massage chair of the night fair, and what far too much current does to whoever sits there. rides.js says how a ride works.
// A horror picture made of toys: bones that shine through, a husk of coal, and two legs that are done to a turn.
import * as THREE from 'three';
import { BOAR, COP, DEER, K, OCTO, P } from '../shared/sim.js';
import { bolt, kit } from './castle.js';
import { boneOf, bounds, candle, eyes, murk, skull } from './butcher.js';
import { rigid } from './puppet.js';
import { merge, uber } from './surfaces.js';
import { at, ball, cyl, lathe, rnd, slab, tube } from './shapes.js';

const [VINYL, SEAM, GOLD, STEEL, MINT, VIOLET] = ['#e8487f', '#a32a63', '#ffc933', '#cfd8e6', '#6fd8c8', '#4a2f7a'];
const [BONE, CRISP, CRUST, EMBER] = ['#dff6ff', '#d9892b', '#a9561a', '#ff6a1a'];
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
/** 0 before a, 1 after b, soft in between. */
const ramp = (t, a, b) => ease(clamp((t - a) / (b - a)));

// When what happens, in seconds after the lever
const ON = 0.45, OFF = 2.75;
/** How much the bones shine through right now, 0 to 1: slow waves, so that nothing flickers. */
const xray = ({ t, calm }) => (calm ? ramp(t, 0.6, 1.1) * (1 - ramp(t, 2.1, 2.7)) : ramp(t, ON, ON + 0.15) * (1 - ramp(t, OFF - 0.25, OFF)) * ramp(Math.sin((t - ON) * Math.PI * 2 * 1.75 - 0.6), -0.35, 0.45));
/** How hard they are shaken. */
const shock = ({ t }) => ramp(t, ON - 0.1, ON + 0.1) * (1 - ramp(t, OFF, OFF + 0.25));

// ------------------------------------------------------------------ the chair
function model() {
  const [add, done] = kit(), vinyl = [VINYL, 0.22], gold = [GOLD, 0.25, 0.85], steel = [STEEL, 0.2, 0.9];
  add(at(slab(1.3, 0.1, 1.12, 0.045), 0, 0.05, 0), VIOLET, 0.5);
  add(at(slab(1.18, 0.06, 1.0, 0.025), 0, 0.12, 0), GOLD, 0.35, 0.3);
  for (let i = -5; i <= 5; i++) add(at(ball(0.03, 10, 8), i * 0.115, 0.06, 0.565), i % 2 ? '#ff9ae0' : '#fff1a8', 0.4, 0, 2.2);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) add(at(ball(0.03, 10, 8), s * 0.655, 0.06, -0.42 + i * 0.14), i % 2 ? '#ff9ae0' : '#fff1a8', 0.4, 0, 2.2);
  add(at(cyl(0.17, 0.25, 0.2, 22), 0, 0.24, 0.02), ...steel);
  // Seat, back and foot rest in fat pleats
  add(at(slab(0.8, 0.17, 0.76, 0.07), 0, 0.4, 0.05), SEAM, 0.3);
  for (const x of [-0.25, 0, 0.25]) add(at(slab(0.25, 0.12, 0.74, 0.055), x, 0.485, 0.06), ...vinyl);
  add(at(slab(0.86, 1.18, 0.1, 0.045), 0, 1.02, -0.5, -0.07), SEAM, 0.3);
  for (const x of [-0.26, 0, 0.26]) add(at(slab(0.265, 1.06, 0.16, 0.07), x, 1.02, -0.42, -0.07), ...vinyl);
  for (const x of [-0.13, 0.13]) for (const y of [0.8, 1.08, 1.36]) add(at(ball(0.026, 10, 8), x, y, -0.335 - (y - 1) * 0.07), ...gold);
  add(at(slab(0.52, 0.07, 0.3, 0.03), 0, 0.26, 0.5, 0.35), ...vinyl);
  for (const s of [-1, 1]) add(at(cyl(0.02, 0.02, 0.3, 8), s * 0.2, 0.22, 0.42, 1.1), ...steel);
  for (const s of [-1, 1]) {
    add(at(slab(0.15, 0.1, 0.74, 0.045), s * 0.45, 0.83, 0.07), ...vinyl); // arm rests
    add(at(slab(0.07, 0.32, 0.46, 0.03), s * 0.46, 0.62, 0.02), ...gold);
    add(at(ball(0.062, 14, 10), s * 0.45, 0.83, 0.44), ...gold);
    // Two coils that nobody ever saw on a massage chair
    add(at(cyl(0.1, 0.13, 0.16, 18), s * 0.53, 0.2, -0.4), '#2c2348', 0.4, 0.4);
    add(at(cyl(0.05, 0.07, 1.0, 14), s * 0.53, 0.76, -0.4), '#f3e6d2', 0.25);
    for (let i = 0; i < 11; i++) add(at(new THREE.TorusGeometry(0.088 - i * 0.0022, 0.015, 6, 20), s * 0.53, 0.4 + i * 0.072, -0.4, Math.PI / 2), '#d9703a', 0.28, 0.85);
    add(at(cyl(0.028, 0.028, 0.16, 10), s * 0.53, 1.3, -0.4), ...steel);
    add(at(ball(0.1, 18, 14), s * 0.53, 1.44, -0.4), ...steel);
    add(at(new THREE.TorusGeometry(0.12, 0.026, 8, 24), s * 0.53, 1.44, -0.4, Math.PI / 2), ...gold);
  }
  add(tube([[0, 0.5, -0.6], [0, 1.4, -0.63], [0, 1.82, -0.6], [0, 1.93, -0.5]], 0.042, { n: 16, sides: 10 }), ...gold); // holds the hood
  add(at(cyl(0.065, 0.065, 0.2, 16), 0, 1.93, -0.5, 0, 0, Math.PI / 2), ...steel);
  // The box with the lever and a dial
  add(at(slab(0.2, 0.62, 0.24, 0.04), -0.66, 0.44, 0.38), '#4f78c4', 0.4);
  add(at(slab(0.24, 0.05, 0.28, 0.02), -0.66, 0.77, 0.38), ...gold);
  add(at(cyl(0.085, 0.085, 0.02, 26), -0.66, 0.6, 0.502, Math.PI / 2), '#fff6e0', 0.3);
  for (const [a, c] of [[0, '#4cc96a'], [1, '#ffc933'], [2, '#ff4a3d']]) add(at(new THREE.TorusGeometry(0.066, 0.011, 5, 10, 0.86).rotateZ(2.62 - a * 0.95 - 0.43), -0.66, 0.59, 0.513), c, 0.4, 0, 0.5);
  add(at(ball(0.02, 8, 6), -0.66, 0.4, 0.505), '#ff4a3d', 0.4, 0, 2);
  add(at(bolt().scale(0.08, 0.08, 0.08), -0.66, 0.245, 0.5), '#ffd23f', 0.4, 0, 1.2);
  for (const [x, z, r] of [[-0.53, -0.4, 0.02], [0.53, -0.4, 0.016]]) add(tube([[-0.66, 0.2, 0.3], [-0.72, 0.17, 0.0], [x * 1.12, 0.17, -0.3], [x, 0.2, z]], r, { n: 20, sides: 6 }), '#2c2348', 0.6);
  return done();
}

function parts() {
  const hood = kit(), cuff = (s) => { const [add, done] = kit(); add(at(new THREE.TorusGeometry(0.09, 0.026, 8, 18, Math.PI), -s * 0.09, 0, 0), STEEL, 0.2, 0.9); add(at(ball(0.036, 10, 8), 0, 0, 0), GOLD, 0.25, 0.85); return done(); };
  { // like at the hairdresser's, but for the coil on top and what sticks out inside
    const [add] = hood, y = -0.02, z = 0.56;
    add(tube([[0, 0, 0], [0, 0.1, 0.1], [0, 0.23, 0.3], [0, 0.22, 0.52]], 0.036, { n: 16, sides: 9 }), GOLD, 0.25, 0.85);
    add(at(lathe([[0.001, 0.2], [0.16, 0.185], [0.3, 0.12], [0.41, 0], [0.465, -0.15], [0.475, -0.25], [0.445, -0.25], [0.435, -0.14], [0.38, 0], [0.28, 0.09], [0.15, 0.15], [0.001, 0.165]].reverse(), 40), 0, y, z), MINT, 0.16);
    add(at(new THREE.TorusGeometry(0.462, 0.034, 10, 44), 0, y - 0.25, z, Math.PI / 2), GOLD, 0.25, 0.85);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; add(at(ball(0.026, 10, 8), Math.sin(a) * 0.492, y - 0.19, z + Math.cos(a) * 0.492), i % 2 ? '#fff1a8' : '#ff9ae0', 0.4, 0, 2.2); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; add(at(new THREE.ConeGeometry(0.022, 0.13, 8).rotateX(-Math.PI / 2 - 0.5), Math.sin(a) * 0.36, y - 0.1, z + Math.cos(a) * 0.36, 0, a + Math.PI), STEEL, 0.2, 0.9); }
    for (let i = 0; i < 4; i++) add(at(new THREE.TorusGeometry(0.085 - i * 0.013, 0.017, 7, 20), 0, y + 0.225 + i * 0.042, z, Math.PI / 2), '#d9703a', 0.28, 0.85);
    add(at(ball(0.055, 14, 10), 0, y + 0.42, z), STEEL, 0.2, 0.9);
    add(at(bolt().scale(0.13, 0.13, 0.1), 0.0, y - 0.075, z + 0.44, -0.22), '#ffd23f', 0.4, 0, 1.5);
  }
  const lever = kit(), needle = kit();
  lever[0](at(cyl(0.02, 0.024, 0.34, 10), 0, 0.17, 0), STEEL, 0.2, 0.9);
  lever[0](at(ball(0.068, 16, 12), 0, 0.36, 0), '#f0323a', 0.18);
  lever[0](at(cyl(0.05, 0.05, 0.06, 14), 0, 0, 0, Math.PI / 2), GOLD, 0.25, 0.85);
  needle[0](at(slab(0.012, 0.075, 0.012, 0.004), 0, 0.03, 0), '#3b1f3f', 0.4);
  return {
    hood: [hood[1](), [0, 1.93, -0.5]], cuffL: [cuff(1), [0.545, 0.88, 0.3]], cuffR: [cuff(-1), [-0.545, 0.88, 0.3]],
    lever: [lever[1](), [-0.66, 0.78, 0.38]], needle: [needle[1](), [-0.66, 0.59, 0.525]],
  };
}

/** How far the hood is down: 0 tilted back, 1 on their head. */
function hoodAt({ on, t, done, since, rider, calm }) {
  if (!on) return rider * 0.62;
  if (done) return 1 - ramp(since, 0.12, 0.6);
  const k = clamp((t - 0.05) / 0.26);
  return lerp(0.62, 1, k * k) - (calm ? 0 : Math.sin(clamp((t - 0.31) / 0.2) * Math.PI) * 0.07);
}
function move({ hood, cuffL, cuffR, lever, needle }, o) {
  const { T, on, t, done, since, over, rider, calm } = o, s = on && !calm ? shock(o) : 0;
  hood.rotation.set(lerp(-1.0, 0, hoodAt(o)) + (on ? 0 : rider * Math.sin(T * 5) * 0.025) + s * Math.sin(T * 71) * 0.014, 0, s * Math.sin(T * 63) * 0.02);
  const shut = on && !over ? ramp(t, 0.02, 0.12) : 0;
  cuffL.rotation.z = lerp(-2.1, 0, shut);
  cuffR.rotation.z = lerp(2.1, 0, shut);
  lever.rotation.set(0, 0, lerp(-0.5, 0.95, on ? (done ? 1 - ramp(since, 0.3, 0.7) : ramp(t, -0.06, 0.16)) : 0));
  const power = on ? ramp(t, 0.1, ON + 0.3) * (1 - ramp(t, OFF, OFF + 0.6)) : rider * 0.22;
  needle.rotation.z = lerp(1.15, -1.15, power) + power * (calm ? 0 : Math.sin(T * 47) * 0.09);
}

// ------------------------------------------------------------------ what shines through
/** A long bone with knobs at both ends. */
function limb(add, a, b, r = 0.022) {
  const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), len = d.length(), side = new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  const g = cyl(r * 0.85, r * 0.85, len, 9).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const m = p.clone().add(q).multiplyScalar(0.5);
  add(g.translate(m.x, m.y, m.z), BONE, 0.4, 0, 1.15);
  for (const e of [p, q]) for (const s of [-1, 1]) add(at(ball(r * 1.35, 9, 7), e.x + side.x * r * s * 0.9, e.y + side.y * r * s * 0.9, e.z + side.z * r * s * 0.9), BONE, 0.4, 0, 1.15);
}
/** The bones of anybody, measured on their body, so that they move with it. Octo-folk have none: they have something else inside. */
function skeleton(kind, sp) {
  const list = [], glow = [BONE, 0.4, 0, 1.15], dark = ['#0a1230', 0.9], e = eyes(kind), H = kind.bones[boneOf(kind, 'Head')].p;
  const tie = (name, build) => { const [add, done] = kit(); build(add); list.push(rigid(done(), boneOf(kind, name))); };
  if (sp === OCTO) {
    tie('Head', (add) => { // the last supper
      const y = H.y + 0.38;
      add(tube([[-0.2, y, 0.1], [0, y + 0.015, 0.12], [0.17, y, 0.1]], 0.014, { n: 12, sides: 7 }), ...glow);
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) add(tube([[-0.13 + i * 0.058, y, 0.115], [-0.145 + i * 0.058, y + s * (0.05 + 0.02 * Math.sin(i * 0.8 + 0.6)), 0.115], [-0.165 + i * 0.058, y + s * (0.09 + 0.025 * Math.sin(i * 0.8 + 0.6)), 0.11]], 0.01, { n: 6, sides: 6 }), ...glow);
      add(at(ball(1, 14, 10).scale(0.085, 0.07, 0.05), 0.22, y, 0.1), ...glow);
      add(at(ball(0.02, 8, 6), 0.235, y + 0.015, 0.145), ...dark);
      for (const s of [-1, 1]) add(at(new THREE.ConeGeometry(0.03, 0.12, 5), -0.235, y + s * 0.045, 0.1, 0, 0, Math.PI / 2 + s * -0.7), ...glow);
    });
    tie('Body', (add) => { // an old boot and a tin
      add(at(slab(0.09, 0.17, 0.09, 0.03), -0.07, 0.5, 0.1), ...glow);
      add(at(slab(0.18, 0.075, 0.09, 0.03), -0.03, 0.4, 0.1), ...glow);
      add(at(slab(0.19, 0.02, 0.095, 0.008), -0.03, 0.355, 0.1), ...dark);
      add(at(cyl(0.05, 0.05, 0.11, 16), 0.12, 0.57, 0.08, 0.3, 0, 0.5), ...glow);
      for (const q of [-0.03, 0.03]) add(at(at(new THREE.TorusGeometry(0.051, 0.006, 5, 18).rotateX(Math.PI / 2), 0, q, 0), 0.12, 0.57, 0.08, 0.3, 0, 0.5), ...dark);
    });
    return merge(list);
  }
  tie('Head', (add) => {
    const y = H.y + e.y, z = H.z + e.z - 0.27, put = (g, ...look) => add(g.translate(0, y, z), ...look), wide = sp === DEER ? 0.85 : 1;
    put(ball(1, 26, 18).scale(0.25, 0.225, 0.25).translate(0, 0.05, 0), ...glow);
    put(slab(0.31, 0.13, 0.2, 0.055).translate(0, -0.08, 0.11), ...glow);
    put(slab(0.2 * wide, 0.11, sp === DEER ? 0.24 : 0.14, 0.04).translate(0, -0.15, sp === DEER ? 0.2 : 0.15), ...glow);
    for (const s of [-1, 1]) {
      put(ball(1, 16, 12).scale(0.082, 0.092, 0.05).translate(s * 0.105, 0.005, 0.205), ...dark);
      put(ball(1, 10, 8).scale(0.022, 0.03, 0.02).translate(s * 0.03, -0.115, sp === DEER ? 0.31 : 0.215), ...dark);
      if (sp === BOAR || sp === COP) put(tube([[s * 0.1, -0.19, 0.17], [s * 0.155, sp === BOAR ? -0.16 : -0.25, 0.22], [s * 0.165, sp === BOAR ? -0.07 : -0.34, 0.215]], 0.021, { n: 8, sides: 7 }), ...glow);
    }
    const jaw = -0.25, deep = sp === DEER ? 0.28 : 0.2;
    put(tube([[-0.16, -0.06, 0.02], [-0.15, jaw - 0.02, 0.08], [0, jaw - 0.06, deep], [0.15, jaw - 0.02, 0.08], [0.16, -0.06, 0.02]], 0.028, { n: 22, sides: 8 }), ...glow);
    for (let i = 0; i < 5; i++) for (const [ty, h] of [[-0.205, 0.045], [jaw - 0.012, 0.04]]) put(slab(0.031, h, 0.02, 0.006).translate((i - 2) * 0.039 * wide, ty, deep + 0.015 - Math.abs(i - 2) * 0.017), ...glow);
  });
  tie('Body', (add) => {
    for (let i = 0; i < 9; i++) add(at(ball(1, 10, 8).scale(0.034, 0.024, 0.03), 0, 0.27 + i * 0.054, -0.03), ...glow);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const y = 0.67 - i * 0.068, w = 0.19 - Math.abs(i - 1) * 0.016; add(tube([[0, y, -0.05], [s * w * 0.75, y + 0.012, -0.04], [s * w, y - 0.012, 0.05], [s * w * 0.8, y - 0.03, 0.13], [s * 0.045, y - 0.035, 0.17]], 0.0145, { n: 14, sides: 7 }), ...glow); }
    add(at(slab(0.05, 0.24, 0.03, 0.012), 0, 0.545, 0.175), ...glow);
    for (const s of [-1, 1]) add(at(ball(1, 14, 10).scale(0.1, 0.075, 0.05), s * 0.075, 0.31, 0, 0, 0, s * 0.5), ...glow);
    // What they had for lunch
    if (sp === COP) { add(at(cyl(0.062, 0.062, 0.035, 20), 0.02, 0.4, 0.13, Math.PI / 2), ...glow); for (const s of [-1, 1]) add(at(ball(0.026, 9, 7), 0.02 + s * 0.045, 0.455, 0.13), ...glow); add(at(slab(0.008, 0.045, 0.01, 0.003), 0.02, 0.412, 0.152), ...dark); add(at(slab(0.035, 0.008, 0.01, 0.003), 0.034, 0.4, 0.152), ...dark); } // an alarm clock
    else if (sp === DEER) { add(at(slab(0.022, 0.15, 0.012, 0.005), 0, 0.41, 0.13, 0, 0, 0.6), ...glow); for (const q of [-0.024, 0, 0.024]) add(at(at(slab(0.012, 0.07, 0.01, 0.004), q, 0.1, 0), 0, 0.41, 0.13, 0, 0, 0.6), ...glow); } // a fork
    else { add(at(ball(1, 14, 10).scale(0.075, 0.05, 0.05), -0.01, 0.39, 0.12), ...glow); add(at(ball(0.038, 12, 9), 0.045, 0.45, 0.13), ...glow); add(at(slab(0.04, 0.014, 0.03, 0.006), 0.088, 0.445, 0.14), ...glow); add(at(ball(0.008, 6, 5), 0.055, 0.462, 0.166), ...dark); } // a rubber duck
  });
  for (const s of [-1, 1]) {
    const n = s > 0 ? 'L' : 'R', id = boneOf(kind, `Arm${n}`), p = kind.bones[id].p, b = bounds(kind, `Arm${n}`), far = s > 0 ? b.max.x : b.min.x, hand = [p.x + far - s * 0.1, p.y + b.min.y + 0.1, p.z + 0.02], mid = [(p.x + hand[0]) / 2 + s * 0.02, (p.y + hand[1]) / 2 + 0.01, p.z - 0.01];
    tie(`Arm${n}`, (add) => {
      limb(add, [p.x, p.y, p.z], mid);
      limb(add, mid, hand, 0.018);
      for (const q of [-1, 0, 1]) add(tube([hand, [hand[0] + s * (0.045 + q * 0.012), hand[1] - 0.045, hand[2] + q * 0.03], [hand[0] + s * (0.052 + q * 0.02), hand[1] - 0.1, hand[2] + q * 0.042]], 0.0125, { n: 6, sides: 6 }), ...glow);
    });
    const l = kind.bones[boneOf(kind, `Leg${n}`)].p;
    tie(`Leg${n}`, (add) => {
      limb(add, [l.x, l.y + 0.05, l.z], [l.x, l.y * 0.62, l.z + 0.015], 0.026);
      limb(add, [l.x, l.y * 0.56, l.z + 0.015], [l.x, 0.075, l.z + 0.005], 0.022);
      for (const q of [-1, 0, 1]) add(tube([[l.x, 0.05, l.z], [l.x + q * 0.025, 0.05, l.z + 0.08], [l.x + q * 0.035, 0.035, l.z + 0.14]], 0.015, { n: 6, sides: 6 }), ...glow);
    });
  }
  return merge(list);
}

// ------------------------------------------------------------------ what is left
/** Two holes with embers in them, and a mouth that will never close again. */
function husk(kind) {
  const { x, y, z, r, turn } = eyes(kind), H = kind.bones[boneOf(kind, 'Head')].p, m = kind.bones[boneOf(kind, 'Open')].p, [add, done] = kit(), pit = ['#050204', 0.95];
  for (const s of [-1, 1]) {
    const put = (g, ...look) => add(at(g, H.x + s * x, H.y + y, H.z + z, -0.06, s * turn), ...look);
    put(at(ball(1, 20, 14).scale(r * 1.28, r * 1.36, r * 0.42), 0, 0, 0), ...pit);
    put(at(new THREE.TorusGeometry(r * 1.12, r * 0.1, 7, 26).scale(1, 1.06, 1), 0, 0, r * 0.3), EMBER, 0.6, 0, 1.5);
    put(at(ball(1, 12, 9).scale(r * 0.3, r * 0.34, r * 0.2), 0, -r * 0.1, r * 0.36), '#ffb45a', 0.5, 0, 3);
  }
  add(at(ball(1, 20, 14).scale(0.125, 0.105, 0.05), m.x, m.y - 0.005, m.z + 0.005), ...pit);
  add(at(ball(1, 14, 10).scale(0.07, 0.045, 0.03), m.x, m.y - 0.03, m.z + 0.036), EMBER, 0.6, 0, 1.8);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) if (i !== 1 || s < 0) add(at(new THREE.ConeGeometry(0.018, 0.05, 5).rotateX(s > 0 ? Math.PI : 0), m.x + (i - 2) * 0.042, m.y + s * (0.075 - Math.abs(i - 2) * 0.012) - 0.005, m.z + 0.045), '#e8d6b0', 0.6, 0, 0.25);
  const g = done();
  return rigid(g, boneOf(kind, 'Head'));
}
/** An eye that has left its place, on a long nerve. It hangs from the origin. */
function popped(kind, sp) {
  const [add, done] = kit(), { r } = eyes(kind), goo = murk(sp, 0.8), len = r * 2.6;
  add(tube([[0, 0.01, -0.01], [0.008, -len * 0.25, 0.035], [-0.01, -len * 0.62, 0.03], [0, -len, 0.025]], r * 0.13, { n: 16, sides: 7 }), goo, 0.12, 0, 0.1);
  add(tube([[0.004, 0.0, 0.0], [-0.016, -len * 0.3, 0.045], [0.014, -len * 0.6, 0.036], [0, -len * 0.98, 0.034]], r * 0.06, { n: 14, sides: 5 }), '#ff5a7a', 0.15);
  const y = -len - r * 0.7, z = 0.03;
  add(at(ball(1, 22, 16).scale(r * 0.98, r * 0.98, r * 0.98), 0, y, z), '#f7f1e4', 0.12, 0, 0.12);
  add(at(ball(1, 16, 12).scale(r * 0.52, r * 0.52, r * 0.24), 0, y - r * 0.12, z + r * 0.82), '#7a4a1c', 0.15);
  add(at(ball(1, 12, 9).scale(r * 0.28, r * 0.28, r * 0.14), 0, y - r * 0.12, z + r * 1.0), '#0c0408', 0.1);
  add(at(ball(r * 0.13, 8, 6), r * 0.22, y + r * 0.14, z + r * 1.0), '#ffffff', 0.1, 0, 1);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; add(tube([[Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92, z + r * 0.3], [Math.cos(a + 0.1) * r * 0.78, y + Math.sin(a + 0.1) * r * 0.78, z + r * 0.64], [Math.cos(a - 0.1) * r * 0.6, y + Math.sin(a - 0.1) * r * 0.6, z + r * 0.82]], r * 0.035, { n: 6, sides: 4 }), '#d8304a', 0.2); }
  return done();
}
/** Where a leg was: a bit of bone and burnt cloth. Origin at the hip. */
function stump() {
  const [add, done] = kit();
  add(at(cyl(0.09, 0.075, 0.07, 14), 0, 0, 0.02, Math.PI / 2), '#120c0e', 0.95);
  add(at(cyl(0.05, 0.05, 0.03, 14), 0, 0, 0.06, Math.PI / 2), CRUST, 0.4);
  add(at(cyl(0.022, 0.022, 0.09, 9), 0, 0, 0.09, Math.PI / 2), '#f3e2bd', 0.5);
  for (const s of [-1, 1]) add(at(ball(0.026, 9, 7), s * 0.016, 0, 0.135), '#f3e2bd', 0.5);
  return done();
}

const cache = new Map();
/** Everything that all victims of one kind share. */
function prepare(kind, sp) {
  if (!cache.has(sp)) cache.set(sp, { bones: skeleton(kind, sp), husk: husk(kind), eye: popped(kind, sp), stump: stump(), at: eyes(kind), hip: kind.bones[boneOf(kind, 'LegL')].p.clone().sub(kind.bones[boneOf(kind, 'Body')].p) });
  return cache.get(sp);
}

// ------------------------------------------------------------------ the current
const ARCS = 9, BENDS = 9;
/** Crooked lightning between pairs of points: one mesh that gets new shapes a few times per second. */
class Arcs {
  constructor() {
    const n = ARCS * (BENDS + 1) * 3, ix = [];
    for (let a = 0; a < ARCS; a++) for (let i = 0; i < BENDS; i++) for (let k = 0; k < 3; k++) { const p = (a * (BENDS + 1) + i) * 3, q = p + 3, m = (k + 1) % 3; ix.push(p + k, q + k, p + m, p + m, q + k, q + m); }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(ix);
    this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#a9dcff').multiplyScalar(2.6) });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.beat = -1;
  }
  /** list: [from, to, how thick] in the space of the ride. Shapes change with `beat`. */
  lay(list, beat) {
    this.mesh.visible = list.length > 0;
    if (!list.length || beat === this.beat) return;
    this.beat = beat;
    const v = this.geo.attributes.position;
    for (let a = 0; a < ARCS; a++) {
      const [p, q, r] = list[a] || [[0, -9, 0], [0, -9, 0], 0], len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      for (let i = 0; i <= BENDS; i++) {
        const t = i / BENDS, w = Math.sin(t * Math.PI) * len * 0.3, d = (k) => (Math.random() - 0.5) * w + Math.sin(t * Math.PI) * len * 0.14 * Math.sin(a * 2.4 + k + beat);
        const x = lerp(p[0], q[0], t) + d(0), y = lerp(p[1], q[1], t) + d(1) + Math.sin(t * Math.PI) * len * 0.1, z = lerp(p[2], q[2], t) + d(2), s = r * (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI));
        for (let k = 0; k < 3; k++) v.setXYZ((a * (BENDS + 1) + i) * 3 + k, x + Math.cos(k * 2.094) * s, y + Math.sin(k * 2.094) * s, z + Math.sin(k * 2.094 + 1) * s);
      }
    }
    v.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

/** Everything that the current does to one Puppet. */
class Look {
  constructor(pup, sp, view) {
    const g = this.kit = prepare(pup.kind, sp), bone = (n) => pup.bones[pup.index[n] / 7], stuck = (geo, to) => { const m = new THREE.Mesh(geo, view.itemMat); m.castShadow = true; to.add(m); return m; };
    Object.assign(this, { pup, sp, head: bone('Head'), body: bone('Body'), group: new THREE.Group() });
    this.bones = pup.wear(g.bones, this.inner = uber({ near: 0.5 }));
    this.husk = pup.wear(g.husk);
    this.eye = stuck(g.eye, this.head);
    this.eye.position.set(-g.at.x, g.at.y - g.at.r * 0.5, g.at.z + g.at.r * 0.3);
    this.stumps = [1, -1].map((s) => { const m = stuck(g.stump, this.body); m.position.set(s * g.hip.x, g.hip.y, g.hip.z + 0.03); return m; });
    this.arcs = new Arcs();
    this.group.add(this.arcs.mesh);
  }
  dispose() { this.inner.dispose(); this.arcs.dispose(); }
  set(o) {
    const { pup } = this, { t, T, done, since, left, over, calm } = o, u = pup.mesh.material.userData.u, x = done ? 0 : xray(o), power = done ? 0 : shock(o);
    u.uBurn.value.set(ramp(t, 0.75, OFF - 0.1), ramp(t, 0.9, 1.6) * (done ? lerp(1.15, 0.5, clamp(since / 3)) * (calm ? 1 : 1 + 0.25 * Math.sin(T * 2.7)) : 1.1), 0);
    const ash = ramp(over, 0.02, 0.5);
    if (over) pup.flash.set(0.16, 0.14, 0.15, 0.85 * ash); else pup.flash.set(0.012, 0.02, 0.085, 0.93 * x);
    this.bones.visible = x > 0.14;
    this.inner.userData.u.uFade.value = ramp(x, 0.08, 0.8);
    this.husk.visible = done;
    this.eye.visible = done && !over;
    if (this.eye.visible) { // swings, and always hangs straight down
      const w = calm ? 0 : Math.exp(-since * 1.1), tilt = this.head.rotation.z + this.body.rotation.z, nod = this.head.rotation.x + this.body.rotation.x;
      this.eye.rotation.set(-nod + 0.1 + Math.sin(since * 6.5 + 0.5) * 0.5 * w, 0, -tilt + Math.sin(since * 5.2) * 0.75 * w + (calm ? 0 : Math.sin(T * 1.3) * 0.04));
      this.eye.scale.set(1, lerp(0.3, 1, ramp(since, 0, 0.16)) + Math.sin(clamp(since / 0.4) * Math.PI) * 0.35, 1);
    }
    this.stumps.forEach((m, i) => { m.visible = done && !over && left <= 1 - i; });
    if (over) { // sinks into itself
      const k = ramp(over, 0.1, 0.62);
      pup.mesh.scale.y *= lerp(1, 0.06, k);
      pup.mesh.scale.x *= lerp(1, 1.12, k) * (1 - ramp(over, 0.62, 0.9));
      pup.mesh.scale.z *= lerp(1, 0.9, k) * (1 - ramp(over, 0.62, 0.9));
      pup.mesh.position.y += 0.18 * k;
    }
    // Coils, hood, hands and knees, whatever is closest
    const list = [], S = 1, crown = 1.72, hop = (i) => Math.sin(o.t * 3.1 + i * 2.2) * 0.5 + 0.5;
    if (power > 0.2) {
      list.push([[-0.53, 1.44, -0.4], [-0.42, crown, 0.06 - 0.3 * hop(0)], 0.02 * S], [[0.53, 1.44, -0.4], [0.42, crown, 0.06 - 0.3 * hop(1)], 0.02 * S]);
      if (calm) list.length = 2;
      else {
        list.push([[-0.44, 0.93, 0.32], [-0.36, crown - 0.02, 0.32], 0.013], [[0.44, 0.93, 0.32], [0.36, crown - 0.02, 0.32], 0.013]);
        list.push([[-0.42, 0.93, 0.36], [0.42, 0.93, 0.36], 0.012], [[lerp(-0.4, 0.4, hop(2)), crown - 0.04, 0.46], [lerp(-0.2, 0.2, hop(3)), 1.12, 0.36], 0.013]);
        list.push([[-0.2, 0.62, 0.42], [0.2, 0.62, 0.42], 0.01], [[-0.53, 1.44, -0.4], [-0.66, 0.84, 0.36], 0.012], [[0.53, 1.44, -0.4], [0.47, 0.2, 0.42], 0.011]);
        if (power < 0.6) list.length = 4;
      }
    }
    this.arcs.lay(list, Math.floor(T * (calm ? 1.2 : 11)));
  }
}

// ------------------------------------------------------------------ poses
function sit(p, sp, spread = 0.1) {
  if (sp === OCTO) return;
  p.legs(-1.4, spread);
  p.move('Body', 0, -0.05, 0);
}
/** Heaven: leans back, both arms on the rests, and hums along. */
function enjoy(p, { T, calm }, sp) {
  const buzz = calm ? 0 : Math.sin(T * 52);
  p.rest();
  sit(p, sp);
  p.arms(-1.22, 0.42);
  p.turn('Body', -0.1, 0, Math.sin(T * 1.6 + p.seed) * 0.03 + buzz * 0.008);
  p.turn('Head', -0.06, Math.sin(T * 1.1 + p.seed) * 0.16, Math.sin(T * 1.6 + p.seed) * 0.13);
  p.show('Eyes', 0.1);
  p.show('Open', 0.55);
  p.brows(-0.9);
  p.squash = buzz * 0.012;
  if (sp !== OCTO) { p.turn('LegL', Math.max(0, Math.sin(T * 3.2)) * 0.3); p.turn('LegR', Math.max(0, -Math.sin(T * 3.2)) * 0.3); }
  return 14;
}
function pose(p, o) {
  const { T, t, sp, done, since, left, over, calm } = o, s = done ? 0 : shock(o), q = calm ? 0 : s, jerk = Math.sin(T * 61) * q, wild = Math.sin(T * 47 + 1) * q, still = done ? ramp(since, 0, 0.5) : 0;
  p.rest();
  sit(p, sp, 0.1 + s * 0.12);
  if (sp !== DEER) p.show('Top', t > 0.3 ? 0 : 1); // no room for a hat under the hood
  if (!done) { // wide awake at once, then every muscle at the same time
    const fear = ramp(t, 0.0, 0.18);
    p.arms(-1.22 - s * 0.12 + jerk * 0.05, 0.42 - s * 0.05);
    p.turn('Body', lerp(-0.1, 0.02, fear) - s * 0.2 + jerk * 0.05, wild * 0.05, wild * 0.06);
    p.turn('Head', lerp(-0.06, 0.06, fear) + s * -0.16 + wild * 0.08, jerk * 0.12, jerk * 0.1);
    p.show('Eyes', lerp(1, 1.32, fear) + s * (0.24 + 0.28 * ramp(t, 1.2, OFF)));
    p.move('Eyes', 0, 0, s * (0.015 + 0.05 * ramp(t, 1.4, OFF)));
    p.show('Open', lerp(0.6, 1.5, fear) + s * 0.35 + wild * 0.12);
    p.brows(-1.7);
    p.legs(s * 0.3 + jerk * 0.14, 0);
    p.turn('LegL', wild * 0.22);
    p.turn('LegR', -wild * 0.22);
    p.squash = -0.05 * s + jerk * 0.016;
    return s > 0.1 ? 46 : 26;
  }
  // Done: a husk that still smokes. One pop, then everything goes limp.
  const pop = Math.sin(clamp(since / 0.22) * Math.PI);
  p.arms(lerp(-1.22, -0.95, still), lerp(0.4, 0.34, still));
  p.turn('Body', lerp(-0.18, 0.05, still) - pop * 0.12, 0, 0.05 * still);
  p.turn('Head', lerp(-0.2, 0.1, still) - pop * 0.2, 0.06 * still, 0.26 * still + (calm ? 0 : Math.sin(T * 0.9) * 0.015));
  p.show('Eyes', 0);
  p.show('Open', 0);
  p.show('BrowL', 0);
  p.show('BrowR', 0);
  if (sp === OCTO) p.legs(-0.25, 0);
  if (left < 2) { p.show('LegL', 0); p.show('LegL2', 0); }
  if (left < 1) { p.show('LegR', 0); p.show('LegR2', 0); }
  if (over) { p.turn('Head', 0.5, 0, 0.35); p.arms(0.5, 0.4); }
  p.squash = -pop * 0.08;
  return pop > 0.1 ? 40 : 12;
}

// ------------------------------------------------------------------ the close look
function shot({ t, done, since, calm, T }) {
  const near = ramp(t, 0.5, 1.5), back = done ? ramp(since, 0, 0.35) : 0, last = done ? ramp(since, 0.85, 1.9) : 0, sway = calm ? 0 : 1;
  const mix = (a, b, c, d) => lerp(lerp(lerp(a, b, near), c, back), d, last);
  return {
    x: mix(-0.3, 0, 0, -0.07), y: mix(1.08, 1.42, 1.02, 1.36), z: mix(0.1, 0.2, 0.2, 0.26),
    turn: mix(-0.12, 0.2, 0.0, 0.34) + Math.sin(T * 0.8) * 0.05 * sway, up: mix(0.16, -0.27, 0.24, -0.02), far: mix(4.9, 3.0, 4.0, 2.6),
    roll: (calm || done ? 0 : shock({ t }) * Math.sin(T * 39) * 0.008) + mix(0.02, -0.04, 0, 0.06),
  };
}
function light(o, rich) {
  const { t, done, since } = o, x = done ? 0 : xray(o), power = done ? 0 : shock(o), warm = done ? ramp(since, 0, 0.5) : 0;
  return {
    hemi: [warm ? '#8f86d8' : '#8f9ee6', (rich ? 0.55 : 0.85) * (1 - 0.6 * x) * (1 - 0.25 * warm)], key: ['#ffe6d2', (rich ? 1.15 : 1.5) * (1 - 0.5 * power - 0.25 * x - 0.3 * warm)],
    rim: [warm > 0.5 ? '#ff7a3a' : '#8f6bff', 2.6], lamp: [warm > 0.5 ? '#ff8a3c' : '#9fd8ff', 3 + 9 * power * (0.8 - 0.55 * x) + 1.5 * warm], at: warm > 0.5 ? [0.3, 1.9, 1.2] : [0, 1.8, 0.95], env: 0.2 * (1 - 0.5 * x),
  };
}
/** Behind the curtain of the booth. Those who had a free massage before are still here. */
function room() {
  const [add, done] = kit();
  for (let i = 0; i < 17; i++) add(at(cyl(0.2, 0.2, 3.4, 12), (i - 8) * 0.35, 1.6, -1.45), i % 2 ? '#5a2f86' : '#3a2162', 0.85, 0, 0, 'cloth');
  add(at(slab(6.4, 0.1, 5, 0.02), 0, -0.05, 1.0), '#33244f', 0.75);
  for (let i = -8; i <= 8; i++) add(at(slab(0.33, 0.02, 5, 0.008), i * 0.36, 0.004, 1.0), i % 2 ? '#4a3468' : '#412d5e', 0.75, 0, 0, 'wood');
  for (const [y, k] of [[2.45, 0.16], [2.0, 0.12]]) { // strings of lamps
    add(tube(Array.from({ length: 13 }, (_, i) => [(i - 6) * 0.45, y - Math.abs(Math.sin(i * 0.9)) * k, -1.18]), 0.012, { n: 60, sides: 5 }), '#1d1430', 0.7);
    for (let i = 0; i < 12; i++) add(at(ball(0.045, 10, 8), (i - 5.5) * 0.45, y - Math.abs(Math.sin((i + 0.5) * 0.9)) * k - 0.06, -1.16), ['#ffd27a', '#ff8fc4', '#7fe6dc'][i % 3], 0.4, 0, 1.5);
  }
  // Two happy customers on the wall: before and after
  for (const [x, back] of [[1.12, '#8fe0c8'], [1.66, '#3a1a3a']]) { add(at(slab(0.48, 0.6, 0.05, 0.02), x, 1.42, -1.2), GOLD, 0.3, 0.8); add(at(slab(0.38, 0.5, 0.06, 0.01), x, 1.42, -1.19), back, 0.7); }
  add(at(ball(1, 20, 14).scale(0.13, 0.13, 0.03), 1.12, 1.42, -1.15), '#ffd23f', 0.5);
  for (const s of [-1, 1]) add(at(ball(0.018, 8, 6), 1.12 + s * 0.045, 1.455, -1.115), '#3b1f3f', 0.4);
  add(at(new THREE.TorusGeometry(0.06, 0.011, 6, 16, Math.PI).rotateZ(Math.PI), 1.12, 1.41, -1.115), '#3b1f3f', 0.4);
  skull(add, 1.66, 1.27, -1.2, 0, 0.13);
  // Legs of former guests, hung up to cool down
  add(at(cyl(0.02, 0.02, 1.5, 8), -1.5, 1.96, -1.05, 0, 0, Math.PI / 2), GOLD, 0.3, 0.8);
  for (let i = 0; i < 4; i++) { add(at(cyl(0.006, 0.006, 0.26, 5), -2.02 + i * 0.34, 1.83, -1.05), '#e8cf9c', 0.9); drumstick((g, ...look) => add(at(g, -2.02 + i * 0.34, 1.5 - (i % 2) * 0.04, -1.05, 0, i * 1.3, (rnd(i, 3) - 0.5) * 0.3), ...look)); }
  skull(add, 1.5, 0, -0.72, -0.5, 0.17);
  skull(add, 1.88, 0, -0.5, -0.9, 0.13);
  add(at(ball(1, 18, 12).scale(0.34, 0.09, 0.26), 1.62, 0.02, -0.42), '#5a5560', 1);
  for (const [x, z, h] of [[-1.42, -0.62, 0.24], [-1.68, -0.4, 0.15]]) candle(add, x, 0, z, h);
  return done();
}

// ------------------------------------------------------------------ the food
/** A leg, done to a turn: thick at the bottom, with a bone to hold it by. Origin in the middle of the meat. */
function drumstick(add) {
  add(lathe([[0.001, -0.175], [0.06, -0.168], [0.108, -0.125], [0.128, -0.05], [0.115, 0.03], [0.078, 0.1], [0.047, 0.145], [0.04, 0.165], [0.001, 0.17]], 24), CRISP, 0.34);
  for (let i = 0; i < 34; i++) { // the crust
    const a = rnd(i, 1) * 6.283, y = -0.14 + rnd(i, 2) * 0.25, r = y < -0.05 ? 0.118 - Math.max(0, -0.1 - y) * 0.9 : lerp(0.125, 0.06, clamp((y + 0.05) / 0.17)), s = 0.014 + rnd(i, 3) * 0.018;
    add(at(ball(1, 7, 5).scale(s, s * 0.8, s * 0.55), Math.sin(a) * r, y, Math.cos(a) * r, 0, a), ['#f0b04a', CRUST, '#e39a35', '#7a3a12'][i % 4], 0.4);
  }
  add(at(cyl(0.024, 0.026, 0.16, 10), 0, 0.22, 0), '#fff3d6', 0.5);
  for (const s of [-1, 1]) add(at(ball(0.036, 12, 9), s * 0.024, 0.305, 0), '#fff3d6', 0.5);
}
/** On its side, as it is carried around. */
function thigh() {
  const [add, done] = kit();
  drumstick((g, ...look) => add(at(g.scale(1.12, 1.12, 1.12), -0.05, 0.135, 0, 0.0, 0, -1.42), ...look));
  return done();
}
function plate(mask, thing) {
  const [add, done] = kit(), out = [thing('plate').clone()], base = thing('plate').boundingBox.max.y * 0.55, green = mask & P.LETTUCE;
  if (green) out.push(thing('on_lettuce').clone().translate(0, base, 0));
  if (mask & P.CARROT) out.push(thing('on_carrot').clone().translate(0, base + (green ? 0.03 : 0), 0));
  const y = base + (green ? 0.09 : 0.02);
  drumstick((g, ...look) => add(at(g, -0.03, y + 0.115, 0.01, 0.12, 0.25, -1.12), ...look));
  // A paper frill and a small flag with a bolt: nobody can miss what this is
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; add(at(at(slab(0.03, 0.06, 0.008, 0.003), Math.sin(a) * 0.036, 0.185, Math.cos(a) * 0.036, 0, a), -0.03, y + 0.115, 0.01, 0.12, 0.25, -1.12), i % 2 ? '#ffffff' : '#ff9ac0', 0.7, 0, 0, 'cloth'); }
  add(at(cyl(0.006, 0.006, 0.3, 6), -0.1, y + 0.28, -0.03, 0, 0, 0.1), '#e8cf9c', 0.7);
  add(at(slab(0.17, 0.115, 0.012, 0.004), -0.028, y + 0.375, -0.03, 0, 0, 0.1), '#7a3fc4', 0.7, 0, 0, 'cloth');
  add(at(bolt().scale(0.072, 0.072, 0.06), -0.022, y + 0.345, -0.024, 0, 0, 0.1), '#ffd23f', 0.4, 0, 0.8);
  out.push(done());
  return merge(out);
}
/** All that is left in the end: a heap of ash with a small skull in it. */
export function ashes() {
  const [add, done] = kit(), heap = lathe([[0.001, 0.2], [0.07, 0.185], [0.17, 0.115], [0.29, 0.05], [0.42, 0.018], [0.5, 0.004]].reverse(), 30), v = heap.attributes.position;
  for (let i = 0; i < v.count; i++) { const [x, y, z] = [v.getX(i), v.getY(i), v.getZ(i)], a = Math.atan2(x, z), k = 1 + 0.14 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 7); v.setXYZ(i, x * k, y * (1.35 + 0.2 * Math.sin(a * 5 + y * 20)), z * k * 0.86); }
  heap.computeVertexNormals();
  add(heap, '#837e8c', 1);
  for (let i = 0; i < 22; i++) { const a = rnd(i, 4) * 6.283, r = 0.1 + rnd(i, 5) * 0.36, s = 0.018 + rnd(i, 6) * 0.03; add(at(slab(s * 1.5, s, s * 1.2, 0.006), Math.sin(a) * r, 0.015 + 0.21 * (1 - r / 0.46) ** 1.5, Math.cos(a) * r * 0.86, rnd(i, 7), a, rnd(i, 8)), ['#2a2430', '#454050', '#8b8694'][i % 3], 0.95); }
  for (let i = 0; i < 7; i++) { const a = i * 2.4 + 0.4, r = 0.08 + (i % 4) * 0.055; add(at(ball(0.014, 7, 5), Math.sin(a) * r, 0.04 + 0.2 * (1 - r / 0.46) ** 1.5, Math.cos(a) * r * 0.86), EMBER, 0.6, 0, 2.4); }
  skull((g, ...look) => add(at(g, 0.05, 0.125, 0.07, -0.25, 0.25, 0.22), ...look), 0, 0, 0, 0, 0.11);
  return done();
}

// ------------------------------------------------------------------ sparks and smoke
function fx(o, { emit, shake, chance }) {
  const { on, t, done, since, over, rider, calm, sp } = o, spark = ['#bfe6ff', '#ffffff', '#fff1a8'], top = sp === OCTO ? 1.95 : 1.8;
  if (!on) {
    if (rider > 0.6 && chance(1.6)) emit({ x: (Math.random() - 0.5) * 0.7, y: 1.7, z: 0.3, up: 0.6, vel: 0.15, life: 1.2, size: 0.22, kind: 2, color: ['#ff9ae0', '#fff1a8', '#ffffff'] });
    return;
  }
  if (o.hit(0.3)) { shake(0.12); emit({ y: 1.72, z: 0.1, n: 8, spread: 0.4, vel: 0.8, up: 0.3, drag: 3, life: 0.4, size: 0.3, grow: 0.8, color: '#fff6e2', alpha: 0.7 }); }
  if (o.hit(ON)) { shake(0.22); emit({ y: 1.5, z: 0.3, n: 20, spread: 0.3, vel: 3, up: 2.2, g: 8, drag: 1, life: 0.6, size: 0.15, kind: 1, color: spark }); }
  if (t > ON && t < OFF) {
    if (chance(calm ? 3 : 20)) emit({ x: (Math.random() < 0.5 ? -1 : 1) * 0.5, y: 1.5, z: -0.3, n: 2, vel: 1.7, up: 1.5, g: 8, drag: 0.8, life: 0.5, size: 0.11, kind: 1, color: spark });
    if (t > 1.0 && chance(15)) emit({ x: (Math.random() - 0.5) * 0.4, y: top - 0.1, z: 0.1, spread: 0.12, vel: 0.2, up: 1.3, drag: 0.7, life: 1.3, size: 0.34, grow: 1.7, color: ['#3a3440', '#565060'], alpha: 0.55 });
    if (t > 1.3 && chance(9)) emit({ y: 0.95 + Math.random() * 0.5, z: 0.4, spread: 0.3, vel: 0.5, up: 1.1, g: -0.5, drag: 1, life: 0.8, size: 0.09, kind: 1, color: ['#ff7a1e', '#ffb52e'] });
  }
  if (o.hit(o.time)) { // DING
    shake(0.2);
    emit({ y: 1.45, z: 0.35, n: 22, spread: 0.3, vel: 2, up: 1.3, drag: 2.6, life: 1.1, size: 0.6, grow: 1.4, color: ['#4a4450', '#6d6874', '#2f2a34'], alpha: 0.7 });
    emit({ y: 1.45, z: 0.4, n: 14, spread: 0.2, vel: 2, up: 2.6, g: 7, drag: 0.8, life: 0.8, size: 0.13, kind: 1, color: ['#ff7a1e', '#ffd23f'] });
    emit({ y: 0.75, z: 0.55, n: 12, spread: 0.3, vel: 1.2, up: 2.2, g: 4, life: 0.9, size: 0.22, kind: 2, color: ['#ffd23f', '#fff1a8'] });
  }
  if (done && !over) {
    if (chance(since < 2 ? 9 : 3.5)) emit({ x: (Math.random() - 0.5) * 0.3, y: 1.62, z: 0.15, up: 0.8, vel: 0.1, drag: 0.6, life: 1.5, size: 0.26, grow: 1.8, color: ['#4a4450', '#7a7482'], alpha: 0.4 });
    if (chance(2.5)) emit({ y: 1.3, z: 0.3, spread: 0.3, vel: 0.2, up: 0.6, life: 0.9, size: 0.07, kind: 1, color: ['#ff7a1e', '#ffb52e'] });
    if (chance(3)) emit({ x: (Math.random() - 0.5) * 0.3, y: 0.8, z: 0.5, up: 0.5, vel: 0.06, drag: 0.6, life: 1.0, size: 0.16, grow: 1.4, color: '#fff6e2', alpha: 0.35 });
  }
  if (over && over < 0.75) { // pours down in front of the chair
    if (over < 0.05) shake(0.1);
    if (chance(60)) emit({ x: (Math.random() - 0.5) * 0.6, y: lerp(1.5, 0.6, over / 0.75), z: 0.15 + Math.random() * 0.4, vel: 0.5, up: 0.2, g: 5, drag: 0.8, life: 0.9, size: 0.2, grow: 0.8, color: ['#6d6874', '#8b8694', '#454050'], alpha: 0.9 });
    if (chance(20)) emit({ y: 0.4, z: 0.7, spread: 0.35, vel: 0.5, up: 0.6, drag: 1.5, life: 1.2, size: 0.6, grow: 1.2, color: ['#8b8694', '#a8a3b0'], alpha: 0.4 });
  }
}

export const chair = {
  model, parts, move, lever: { x: -1.06, z: 0.42, r: 1.2 }, prepare, enjoy, pose, Look, shot, light, room, fx, after: 0.9, glow: '#9fd8ff',
  splat: ({ done, since }) => (done ? 0.42 * ramp(since, 0, 0.12) : 0),
  drain: (o) => (o.on && !o.done ? shock(o) * (o.calm ? 0.45 : 0.75 + 0.2 * Math.sin(o.t * 9)) : 0),
  say: { idle: 'Wait for a guest, or drag a body here', pull: 'Pull the lever', strap: 'Strap them in', busy: 'Do not touch!' },
  items: { [K.THIGH]: thigh }, plate,
};
