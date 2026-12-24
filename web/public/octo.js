// Octo-folk and their food, modelled in code to match the .glb cast: chunky, smooth, big dark eyes.
import * as THREE from 'three';
import { part, merge } from './surfaces.js';

const SKIN = '#ff7d4d', DARK = '#e85a35', PALE = '#ffc9a6', INK = '#2a1a1e';
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, n = 18) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)).scale(sx, sy, sz).translate(x, y, z);

/** A tube along `pts` that thins from r0 to r1, with a round tip. */
function arm(pts, r0, r1, seg = 16, sides = 9) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(curve, seg, r0, sides), p = g.attributes.position, c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    const k = THREE.MathUtils.lerp(1, r1 / r0, i / seg);
    for (let j = 0; j <= sides; j++) { const n = i * (sides + 1) + j; p.setXYZ(n, c.x + (p.getX(n) - c.x) * k, c.y + (p.getY(n) - c.y) * k, c.z + (p.getZ(n) - c.z) * k); }
  }
  return [g, new THREE.SphereGeometry(r1, 9, 7).translate(c.x, c.y, c.z)];
}

export function octoGeometry() {
  const g = [], add = (geo, c, rough = 0.5, metal = 0) => g.push(part(geo, c, rough, metal));
  // Head: one big dome that bulges at the back
  add(ball(0.37, 0, 0.93, -0.02, 1.08, 1.0, 1.0, 30), SKIN);
  add(ball(0.3, 0, 1.12, -0.13, 1.05, 0.95, 1.0, 24), SKIN);
  add(ball(0.27, 0, 0.6, 0, 1.05, 0.95, 0.95, 24), SKIN);
  for (const [x, y, z, r] of [[-0.2, 1.33, 0.02, 0.06], [0.1, 1.39, -0.06, 0.075], [0.27, 1.2, -0.05, 0.05], [-0.3, 1.12, -0.12, 0.055]]) add(ball(r, x, y, z, 1, 0.6, 1, 12), DARK);
  // Face
  for (const s of [-1, 1]) {
    add(ball(0.105, 0.155 * s, 0.98, 0.31, 0.9, 1.15, 0.55), INK, 0.12);
    add(ball(0.036, 0.155 * s + 0.03, 1.03, 0.365, 1, 1, 0.5, 10), '#ffffff', 0.3);
    add(ball(0.018, 0.155 * s - 0.03, 0.94, 0.367, 1, 1, 0.5, 8), '#ffffff', 0.3);
    add(ball(0.06, 0.27 * s, 0.86, 0.265, 1, 0.65, 0.5, 12), '#ff5f7a', 0.7);
    add(new THREE.CapsuleGeometry(0.016, 0.09, 4, 8).rotateZ(Math.PI / 2 + s * 0.22).translate(0.155 * s, 1.145, 0.325), '#8c2f1d', 0.7);
  }
  add(new THREE.TorusGeometry(0.05, 0.026, 9, 18).translate(0, 0.83, 0.36), DARK, 0.45);
  add(ball(0.045, 0, 0.83, 0.345, 1, 1, 0.5, 12), INK, 0.4);
  // Sailor hat and neckerchief
  add(new THREE.CylinderGeometry(0.2, 0.17, 0.1, 24).translate(0, 1.41, -0.06), '#ffffff', 0.7);
  add(ball(0.2, 0, 1.45, -0.06, 1, 0.4, 1), '#ffffff', 0.7);
  add(new THREE.TorusGeometry(0.19, 0.03, 8, 26).rotateX(Math.PI / 2).translate(0, 1.38, -0.06), '#2f6fd0', 0.6);
  add(new THREE.TorusGeometry(0.25, 0.055, 9, 28).rotateX(Math.PI / 2).translate(0, 0.66, 0), '#2f6fd0', 0.65);
  for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.075, 0.18, 10).rotateZ(s * 0.5).translate(0.06 * s, 0.56, 0.26), '#2f6fd0', 0.65);
  // Two raised arms, six legs that curl out along the floor
  for (const s of [-1, 1]) for (const a of arm([[0.18 * s, 0.56, 0.04], [0.42 * s, 0.5, 0.12], [0.52 * s, 0.68, 0.2], [0.42 * s, 0.82, 0.24]], 0.085, 0.045)) add(a, SKIN);
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) * (Math.PI / 3), x = Math.sin(a), z = Math.cos(a), t = [Math.cos(a) * 0.12, -Math.sin(a) * 0.12];
    for (const q of arm([[x * 0.12, 0.5, z * 0.12], [x * 0.24, 0.24, z * 0.24], [x * 0.36, 0.08, z * 0.36], [x * 0.5, 0.07, z * 0.5], [x * 0.55 + t[0], 0.13, z * 0.55 + t[1]]], 0.115, 0.05)) add(q, i % 2 ? SKIN : '#f7703f');
    for (const k of [0.33, 0.42, 0.5]) add(ball(0.03, x * k + t[0] * 0.3, 0.045, z * k + t[1] * 0.3, 1, 0.9, 1, 8), PALE);
  }
  return merge(g);
}

/** Raw piece: a fat curled tentacle with suckers. */
export function octoMeat() {
  const g = [];
  for (const a of arm([[-0.2, 0.08, 0.08], [0, 0.08, 0.13], [0.17, 0.09, 0.03], [0.1, 0.12, -0.12], [-0.06, 0.15, -0.08], [-0.03, 0.18, 0.02]], 0.085, 0.035, 22)) g.push(part(a, '#ff6f45', 0.35));
  g.push(part(ball(0.082, -0.2, 0.08, 0.08, 0.35, 1, 1), '#fff0e2', 0.4));
  for (const [x, z] of [[-0.1, 0.19], [0, 0.215], [0.1, 0.18], [0.2, 0.1]]) g.push(part(ball(0.028, x, 0.08, z, 1, 1, 0.7, 8), PALE, 0.4));
  return merge(g);
}

/** Five sauced dough balls in a paper boat. */
export function takoyaki() {
  const g = [], boat = new THREE.CylinderGeometry(0.3, 0.2, 0.09, 4, 1, true).rotateY(Math.PI / 4).scale(1.1, 1, 0.78).translate(0, 0.05, 0);
  g.push(part(boat, '#fff1d2', 0.7), part(boat.clone().scale(0.94, 1, 0.94), '#e9c48a', 0.8), part(new THREE.BoxGeometry(0.3, 0.015, 0.21).translate(0, 0.012, 0), '#e9c48a', 0.8));
  boat.index && g[1].index.array.reverse(); // inside faces
  [[-0.12, 0.05], [0.12, 0.05], [0, -0.05], [-0.13, -0.08], [0.13, -0.08]].forEach(([x, z], i) => {
    const y = 0.1 + (i === 2 ? 0.05 : 0);
    g.push(part(ball(0.082, x, y, z), '#e0953f', 0.45), part(ball(0.074, x, y + 0.03, z, 1, 0.75, 1), '#6b2a14', 0.18));
    for (let k = 0; k < 3; k++) g.push(part(ball(0.014, x + Math.cos(k * 2.1 + i) * 0.035, y + 0.082, z + Math.sin(k * 2.1 + i) * 0.035, 1, 0.5, 1, 6), k ? '#fff6dc' : '#5fbf4a', 0.6));
  });
  return merge(g);
}
