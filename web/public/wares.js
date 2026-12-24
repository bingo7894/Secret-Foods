// Small models of what the night shop sells, built from simple shapes. A few are the real things from the kitchen.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bakeModel, merge, part } from './surfaces.js';
import { smartKit } from './machines.js';

const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
const slab = (w, h, d, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const cyl = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r, x = 1, y = 1, z = 1) => new THREE.SphereGeometry(r, 20, 14).scale(x, y, z);
const ring = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 12, 30, arc);
const star = (r, d = 0.05) => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, q = i % 2 ? r * 0.48 : r; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q); }
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }).translate(0, 0, -d / 2);
};
const [INK, CREAM, YELLOW, RED, TEAL, STEEL, BROWN, PINK, BLUE, GREEN] = ['#3b2740', '#fff6e0', '#ffc933', '#f0483e', '#1fb5a8', '#dfe6ec', '#a4673f', '#ff8fb8', '#3d8bea', '#3dc25e'];

/** Each entry calls add(geometry, colour, roughness, metalness, glow, type) for its pieces. */
const MADE = {
  knife(add) {
    add(at(slab(0.62, 0.3, 0.035, 0.015), 0.12, 0.42, 0), STEEL, 0.22, 0.85);
    add(at(slab(0.62, 0.07, 0.04, 0.012), 0.12, 0.26, 0), '#ffffff', 0.12, 0.6, 0.25);
    add(at(cyl(0.028, 0.028, 0.05), 0.34, 0.5, 0, Math.PI / 2), INK, 0.6);
    add(at(slab(0.34, 0.1, 0.075, 0.04), -0.36, 0.5, 0), RED, 0.45);
    for (const x of [-0.45, -0.28]) add(at(ball(0.018), x, 0.5, 0.036), YELLOW, 0.3, 0.8);
    add(at(star(0.09, 0.02), 0.4, 0.62, 0.05), '#fff3b0', 0.4, 0, 1.4);
  },
  tank(add) {
    add(at(cyl(0.2, 0.2, 0.52), 0, 0.36, 0), RED, 0.3);
    for (const y of [0.1, 0.62]) add(at(ball(0.2, 1, 0.45, 1), 0, y, 0), RED, 0.3);
    for (const y of [0.18, 0.54]) add(at(ring(0.205, 0.02), 0, y, 0, Math.PI / 2), STEEL, 0.2, 0.9);
    add(at(cyl(0.05, 0.05, 0.1), 0, 0.75, 0), STEEL, 0.2, 0.9);
    add(at(cyl(0.09, 0.09, 0.03), 0, 0.81, 0), YELLOW, 0.4);
    add(at(cyl(0.085, 0.085, 0.03), 0, 0.37, 0.2, Math.PI / 2), CREAM, 0.4);
    add(at(slab(0.012, 0.07, 0.01), 0.015, 0.39, 0.22, 0, 0, -0.5), INK, 0.5);
    for (const [x, y, r] of [[-0.09, 0.5, 0.025], [0.1, 0.24, 0.03], [-0.06, 0.2, 0.02]]) add(at(ball(r), x, y, 0.18), '#ffc9c2', 0.2, 0, 0.3);
  },
  shoes(add) {
    for (const [x, r] of [[-0.17, 0.12], [0.17, -0.1]]) {
      const put = (g, ...a) => add(at(g, x, 0, 0, 0, r), ...a);
      put(at(slab(0.24, 0.08, 0.56, 0.04), 0, 0.05, 0), CREAM, 0.6);
      put(at(ball(0.13, 0.9, 0.75, 1.15), 0, 0.13, 0.13), TEAL, 0.5, 0, 0, 'cloth');
      put(at(slab(0.21, 0.2, 0.3, 0.08), 0, 0.17, -0.1), TEAL, 0.5, 0, 0, 'cloth');
      put(at(slab(0.215, 0.05, 0.2, 0.02), 0, 0.16, -0.05, 0.6), YELLOW, 0.4);
      put(at(ring(0.075, 0.02), 0, 0.27, -0.13, Math.PI / 2), CREAM, 0.6);
      for (const z of [0.02, 0.08]) put(at(slab(0.13, 0.02, 0.02, 0.008), 0, 0.235 - z * 0.7, z), CREAM, 0.6);
    }
  },
  tips(add) {
    add(at(cyl(0.21, 0.19, 0.4), 0, 0.22, 0), '#bfeaf5', 0.08, 0.1, 0.12);
    add(at(cyl(0.225, 0.225, 0.05), 0, 0.43, 0), TEAL, 0.4);
    add(at(slab(0.26, 0.16, 0.03, 0.02), 0, 0.22, 0.2), CREAM, 0.8);
    add(at(slab(0.03, 0.1, 0.02, 0.008), 0, 0.22, 0.222), GREEN, 0.5);
    add(at(ring(0.032, 0.011, 4), 0, 0.24, 0.222, 0, 0, 0.6), GREEN, 0.5);
    add(at(ring(0.032, 0.011, 4), 0, 0.195, 0.222, 0, 0, 3.7), GREEN, 0.5);
    for (const [x, z, r] of [[-0.07, 0.03, 0.5], [0.08, -0.05, -0.4]]) add(at(slab(0.13, 0.26, 0.02, 0.008), x, 0.54, z, 0, r, r * 0.5), '#8ddc7c', 0.8);
    for (const [x, z] of [[0.02, 0.09], [0.12, 0.05], [-0.1, -0.08]]) add(at(cyl(0.06, 0.06, 0.02), x, 0.47, z, 0.5, 0, x * 3), YELLOW, 0.25, 0.9);
  },
  gloves(add) {
    for (const [x, r] of [[-0.18, 0.18], [0.18, -0.18]]) {
      const put = (g, ...a) => add(at(g, x, 0, 0, 0, 0, r), ...a), s = Math.sign(x);
      put(at(slab(0.24, 0.24, 0.13, 0.06), 0, 0.32, 0), YELLOW, 0.7, 0, 0, 'cloth');
      for (let i = 0; i < 4; i++) put(at(new THREE.CapsuleGeometry(0.034, 0.12, 6, 12), -0.09 + i * 0.06, 0.5 + (i % 3 ? 0.03 : 0), 0), YELLOW, 0.7, 0, 0, 'cloth');
      put(at(new THREE.CapsuleGeometry(0.036, 0.1, 6, 12), -s * 0.15, 0.36, 0.02, 0, 0, s * 0.8), YELLOW, 0.7, 0, 0, 'cloth');
      put(at(slab(0.28, 0.13, 0.16, 0.05), 0, 0.13, 0), RED, 0.7, 0, 0, 'cloth');
      put(at(star(0.055, 0.02), 0, 0.33, 0.075), CREAM, 0.6);
    }
  },
  pillow(add) {
    const g = slab(0.66, 0.3, 0.46, 0.15), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / 0.33, z = p.getZ(i) / 0.23, k = Math.sqrt(Math.max(0, 1 - (x * x) ** 2 * 0.75)) * Math.sqrt(Math.max(0, 1 - (z * z) ** 2 * 0.75)); p.setY(i, p.getY(i) * (0.35 + 0.75 * k)); }
    g.computeVertexNormals();
    add(at(g, 0, 0.2, 0), '#f3f7ff', 0.9, 0, 0, 'cloth');
    for (const x of [-1, 1]) for (const z of [-1, 1]) add(at(ball(0.035), x * 0.31, 0.2, z * 0.21), BLUE, 0.7);
    add(at(slab(0.2, 0.035, 0.03, 0.01), 0.02, 0.44, 0.05), BLUE, 0.6);
    add(at(slab(0.2, 0.035, 0.03, 0.01), 0.02, 0.58, 0.05), BLUE, 0.6);
    add(at(slab(0.22, 0.035, 0.03, 0.01), 0.02, 0.51, 0.05, 0, 0, 0.68), BLUE, 0.6);
  },
  scanner(add) {
    add(at(slab(0.32, 0.5, 0.16, 0.05), 0, 0.27, 0), '#34507e', 0.45);
    add(at(cyl(0.014, 0.02, 0.36), -0.1, 0.66, 0), INK, 0.4);
    add(at(ball(0.03), -0.1, 0.85, 0), YELLOW, 0.4);
    add(at(cyl(0.04, 0.04, 0.05), 0.08, 0.54, 0), INK, 0.4);
    add(at(slab(0.23, 0.1, 0.02, 0.015), 0, 0.41, 0.08), '#8effc0', 0.3, 0, 0.9);
    for (let i = 0; i < 4; i++) add(at(slab(0.2, 0.02, 0.02, 0.006), 0, 0.28 - i * 0.045, 0.08), INK, 0.6);
    add(at(ball(0.035), -0.07, 0.07, 0.08), RED, 0.3, 0, 1.6);
    add(at(ball(0.035), 0.07, 0.07, 0.08), '#4f8dff', 0.3, 0, 1.6);
  },
  coffee(add) {
    add(at(cyl(0.18, 0.13, 0.42), 0, 0.23, 0), CREAM, 0.6);
    add(at(cyl(0.172, 0.148, 0.18), 0, 0.23, 0).scale(1.03, 1, 1.03), BROWN, 0.8, 0, 0, 'cloth');
    add(at(cyl(0.19, 0.19, 0.04), 0, 0.455, 0), INK, 0.4);
    add(at(cyl(0.15, 0.175, 0.05), 0, 0.495, 0), INK, 0.4);
    add(at(ball(0.05, 1, 0.7, 0.5), -0.022, 0.24, 0.165, 0, 0, 0.5), CREAM, 0.5);
    for (const [x, h] of [[-0.05, 0.13], [0.05, 0.17]]) add(at(ring(0.035, 0.012, Math.PI), x, 0.55 + h * 0.4, 0, 0, 0, Math.PI / 2), '#ffffff', 0.8, 0, 0.3), add(at(ring(0.035, 0.012, Math.PI), x, 0.62 + h * 0.4, 0, 0, 0, -Math.PI / 2), '#ffffff', 0.8, 0, 0.3);
  },
  music(add) { // a gramophone
    add(at(slab(0.46, 0.16, 0.46, 0.04), 0, 0.09, 0), BROWN, 0.5, 0, 0, 'wood');
    add(at(cyl(0.19, 0.19, 0.025, 32), 0, 0.185, 0.02), '#2a2334', 0.3);
    add(at(cyl(0.06, 0.06, 0.03), 0, 0.187, 0.02), RED, 0.4);
    add(at(cyl(0.022, 0.03, 0.34), 0.17, 0.33, -0.17, 0, 0, 0.12), YELLOW, 0.25, 0.9);
    const horn = new THREE.LatheGeometry([[0.025, 0], [0.04, 0.12], [0.08, 0.24], [0.17, 0.34], [0.27, 0.38], [0.255, 0.39], [0.15, 0.36], [0.06, 0.25], [0.015, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 32);
    add(at(horn, 0.12, 0.46, -0.15, 0.85, 0, 0.35), YELLOW, 0.25, 0.8);
    add(at(ball(0.045, 1, 0.8, 0.6), -0.2, 0.52, 0.1), PINK, 0.4, 0, 0.6);
    add(at(slab(0.018, 0.17, 0.018, 0.006), -0.16, 0.6, 0.1), PINK, 0.4, 0, 0.6);
    add(at(slab(0.08, 0.03, 0.018, 0.008), -0.13, 0.67, 0.1, 0, 0, -0.35), PINK, 0.4, 0, 0.6);
  },
  clock(add) {
    add(at(cyl(0.24, 0.24, 0.14, 36), 0, 0.3, 0, Math.PI / 2), TEAL, 0.35);
    add(at(cyl(0.2, 0.2, 0.15, 36), 0, 0.3, 0, Math.PI / 2), CREAM, 0.5);
    for (let i = 0; i < 12; i++) add(at(slab(0.016, i % 3 ? 0.02 : 0.04, 0.015, 0.005), Math.sin(i * 0.5236) * 0.165, 0.3 + Math.cos(i * 0.5236) * 0.165, 0.074, 0, 0, -i * 0.5236), INK, 0.5);
    add(at(slab(0.026, 0.12, 0.015, 0.008), 0.035, 0.34, 0.082, 0, 0, -0.7), INK, 0.5);
    add(at(slab(0.02, 0.15, 0.015, 0.008), -0.015, 0.37, 0.085, 0, 0, 0.2), RED, 0.5);
    for (const s of [-1, 1]) {
      add(at(ball(0.09, 1, 0.72, 1), s * 0.14, 0.55, 0, 0, 0, -s * 0.5), YELLOW, 0.2, 0.9);
      add(at(cyl(0.02, 0.03, 0.14), s * 0.15, 0.07, 0, 0, 0, s * 0.5), INK, 0.5);
    }
    add(at(cyl(0.012, 0.012, 0.1), 0, 0.58, 0), INK, 0.5);
    add(at(ball(0.03), 0, 0.635, 0), RED, 0.4);
  },
  flyers(add) {
    for (let i = 0; i < 7; i++) add(at(slab(0.4, 0.018, 0.52, 0.006), (i % 3) * 0.012 - 0.01, 0.02 + i * 0.022, (i % 2) * 0.014, 0, (i % 4) * 0.05 - 0.07), ['#ffe27a', '#ffd1e0', '#bfeaf5'][i % 3], 0.9);
    const put = (g, ...a) => add(at(g, 0.04, 0.4, 0.02, 0.3, 0.25), ...a);
    put(slab(0.4, 0.5, 0.02, 0.006), '#ffe27a', 0.9);
    put(at(slab(0.32, 0.07, 0.012, 0.004), 0, 0.17, 0.012), RED, 0.7);
    put(at(ball(0.09, 1, 0.55, 0.2), 0, 0.05, 0.012), '#e8a04c', 0.7);
    put(at(slab(0.19, 0.03, 0.016, 0.006), 0, 0.01, 0.014), GREEN, 0.7);
    put(at(ball(0.09, 1, 0.35, 0.2), 0, -0.025, 0.012), '#e8a04c', 0.7);
    for (const y of [-0.11, -0.17]) put(at(slab(0.28, 0.025, 0.012, 0.004), 0, y, 0.012), INK, 0.7);
  },
  candles(add) {
    add(at(cyl(0.13, 0.17, 0.05), 0, 0.03, 0), YELLOW, 0.25, 0.9);
    add(at(cyl(0.025, 0.03, 0.3), 0, 0.18, 0), YELLOW, 0.25, 0.9);
    add(at(ring(0.17, 0.02, Math.PI), 0, 0.34, 0, 0, 0, Math.PI), YELLOW, 0.25, 0.9);
    for (const [x, h] of [[-0.17, 0.16], [0, 0.24], [0.17, 0.16]]) {
      add(at(cyl(0.055, 0.035, 0.03), x, 0.35, 0), YELLOW, 0.25, 0.9);
      add(at(cyl(0.032, 0.034, h), x, 0.36 + h / 2, 0), CREAM, 0.7);
      add(at(ball(0.034, 0.75, 1.7, 0.75), x, 0.42 + h, 0), '#ffb52e', 0.5, 0, 2.6);
    }
  },
  lawyer(add) {
    add(at(slab(0.6, 0.38, 0.17, 0.05), 0, 0.22, 0), '#7a3f2a', 0.45, 0, 0, 'wood');
    add(at(ring(0.09, 0.024, Math.PI), 0, 0.41, 0), INK, 0.4);
    for (const x of [-0.17, 0.17]) { add(at(slab(0.07, 0.39, 0.18, 0.01), x, 0.22, 0), '#5d2d1e', 0.5); add(at(slab(0.06, 0.06, 0.02, 0.01), x, 0.28, 0.093), YELLOW, 0.25, 0.9); }
    add(at(star(0.11, 0.03), 0, 0.2, 0.09), YELLOW, 0.3, 0.6, 0.3);
    add(at(slab(0.26, 0.09, 0.12, 0.03), 0.12, 0.62, 0, 0, 0, 0.5), BROWN, 0.5, 0, 0, 'wood');
    add(at(cyl(0.02, 0.02, 0.34), 0.0, 0.52, 0, 0, 0, 0.5 + Math.PI), BROWN, 0.6);
  },
  cake(add) {
    add(at(cyl(0.3, 0.26, 0.03, 32), 0, 0.02, 0), STEEL, 0.2, 0.3);
    add(at(cyl(0.22, 0.22, 0.12, 32), 0, 0.09, 0), '#f3c27a', 0.8);
    add(at(cyl(0.225, 0.225, 0.04, 32), 0, 0.1, 0), PINK, 0.6);
    add(at(cyl(0.22, 0.22, 0.1, 32), 0, 0.18, 0), '#f3c27a', 0.8);
    add(at(cyl(0.232, 0.228, 0.06, 32), 0, 0.24, 0), '#fff8f0', 0.5);
    for (let i = 0; i < 8; i++) { const a = i * 0.7854; add(at(ball(0.042, 1, 0.9, 1), Math.cos(a) * 0.18, 0.285, Math.sin(a) * 0.18), '#fff8f0', 0.5); add(at(ball(0.024, 1, 1.5, 0.7), Math.cos(a) * 0.226, 0.2, Math.sin(a) * 0.226), '#fff8f0', 0.5); }
    add(at(ball(0.06), 0, 0.32, 0), RED, 0.2);
    add(at(ring(0.05, 0.008, 1.7), 0.045, 0.37, 0, 0, 0, 1.6), GREEN, 0.6);
  },
  toy(add) { // a wind-up mouse
    add(at(ball(0.18, 0.9, 0.85, 1.35), 0, 0.16, 0), '#9fd0ff', 0.4);
    add(at(ball(0.1, 1, 0.9, 1.1), 0, 0.15, 0.2), '#9fd0ff', 0.4);
    add(at(ball(0.032), 0, 0.16, 0.32), PINK, 0.3);
    for (const s of [-1, 1]) {
      add(at(ball(0.085, 1, 1, 0.35), s * 0.11, 0.31, 0.1), '#9fd0ff', 0.4);
      add(at(ball(0.055, 1, 1, 0.35), s * 0.11, 0.31, 0.125), PINK, 0.5);
      add(at(ball(0.024), s * 0.055, 0.21, 0.28), INK, 0.15);
      add(at(cyl(0.055, 0.055, 0.05), s * 0.12, 0.05, 0.08, 0, 0, Math.PI / 2), YELLOW, 0.5);
    }
    add(at(ring(0.1, 0.016, 3.6), 0, 0.17, -0.31, 0, Math.PI / 2, 1.2), PINK, 0.5);
    add(at(cyl(0.012, 0.012, 0.1), 0, 0.34, -0.06), STEEL, 0.2, 0.9);
    for (const s of [-1, 1]) add(at(ring(0.035, 0.012), s * 0.04, 0.41, -0.06), YELLOW, 0.25, 0.9);
  },
  donut(add) {
    add(at(ring(0.17, 0.095), 0, 0.1, 0, Math.PI / 2), '#e0a050', 0.7);
    add(at(ring(0.17, 0.09).scale(1, 1, 0.75), 0, 0.135, 0, Math.PI / 2), '#ff7fb5', 0.25);
    const c = ['#fff6e0', '#4fd6ff', '#ffd23f', '#5ce66e', '#8a6bff'];
    for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 0.12 + ((i * 7) % 5) * 0.025; add(at(new THREE.CapsuleGeometry(0.009, 0.026, 4, 6), Math.cos(a) * r, 0.206 - Math.abs(r - 0.17) * 0.28, Math.sin(a) * r, Math.PI / 2, 0, i), c[i % 5], 0.5); }
  },
  smoke(add) {
    add(at(ball(0.2), 0, 0.2, 0), '#4b4a68', 0.35, 0.2);
    add(at(ring(0.2, 0.028), 0, 0.2, 0, Math.PI / 2), '#7ae0ff', 0.4, 0, 0.4);
    add(at(cyl(0.065, 0.075, 0.07), 0, 0.41, 0), STEEL, 0.2, 0.9);
    add(at(ring(0.08, 0.014, 1.9), 0.075, 0.44, 0, 0, 0, 1.3), CREAM, 0.8);
    add(at(ball(0.035), 0.142, 0.47, 0), '#ffb52e', 0.4, 0, 2.4);
    for (const [x, y, r] of [[-0.05, 0.31, 0.05], [0.03, 0.33, 0.06], [0.085, 0.29, 0.04]]) add(at(ball(r, 1, 0.8, 0.5), x, y - 0.02, 0.15), '#f4efe6', 0.8);
  },
  sparkle(add) {
    add(at(ball(0.2), 0, 0.2, 0), '#8fe8ff', 0.06, 0.1, 0.3);
    add(at(cyl(0.07, 0.08, 0.06), 0, 0.4, 0), YELLOW, 0.25, 0.9);
    add(at(ring(0.05, 0.014), 0, 0.46, 0), YELLOW, 0.25, 0.9);
    add(at(star(0.12, 0.04), 0, 0.2, 0.17), '#ffffff', 0.4, 0, 1.2);
    for (const [x, y, z, r] of [[0.2, 0.38, 0.05, 0.055], [-0.23, 0.33, 0.06, 0.045], [-0.17, 0.05, 0.14, 0.04]]) add(at(star(r, 0.015), x, y, z), '#fff3b0', 0.4, 0, 1.8);
  },
  bucket(add) { // comes with the turbo mop, on wheels and full of foam
    add(at(slab(0.5, 0.34, 0.4, 0.07), 0, 0.25, 0), YELLOW, 0.45);
    add(at(slab(0.56, 0.055, 0.46, 0.026), 0, 0.42, 0), '#ffe27a', 0.45);
    add(at(slab(0.44, 0.03, 0.34, 0.014), 0, 0.445, 0), '#9fdcf2', 0.2);
    for (const [x, z, r] of [[-0.14, -0.06, 0.1], [0.02, 0.07, 0.11], [0.15, -0.05, 0.085], [-0.1, 0.09, 0.07], [0.07, -0.1, 0.09], [0.17, 0.09, 0.055]]) add(at(ball(r, 1, 0.8, 1), x, 0.455, z), '#ffffff', 0.35, 0, 0.12);
    for (const x of [-0.18, 0.18]) for (const z of [-0.13, 0.13]) add(at(cyl(0.055, 0.055, 0.05, 14), x, 0.055, z, 0, 0, Math.PI / 2), INK, 0.6);
    add(at(ring(0.26, 0.016, Math.PI), 0, 0.44, -0.17, -0.5), STEEL, 0.2, 0.9);
    add(at(star(0.09, 0.02), 0, 0.25, 0.205), RED, 0.5);
  },
  disguise(add) { // origin between the lenses, see dressBody in twists.js
    for (const s of [-1, 1]) {
      add(at(ring(0.1, 0.022), s * 0.125, 0, 0), INK, 0.35);
      add(at(slab(0.024, 0.026, 0.2, 0.01), s * 0.235, 0.01, -0.1), INK, 0.35);
      add(at(slab(0.17, 0.05, 0.05, 0.022), s * 0.12, 0.155, 0.01, 0, 0, s * -0.22), '#6b3b22', 0.9);
    }
    add(at(slab(0.06, 0.026, 0.03, 0.01), 0, 0.02, 0), INK, 0.35);
    add(at(ball(0.075, 0.9, 1.15, 1), 0, -0.07, 0.07), '#ffb09a', 0.6);
    for (const s of [-1, 1]) for (const [x, y, r] of [[0.05, -0.185, 0.055], [0.12, -0.19, 0.045], [0.18, -0.165, 0.03]]) add(at(ball(r, 1.2, 0.8, 0.7), s * x, y, 0.05), '#6b3b22', 0.9, 0, 0, 'fur');
  },
};

const make = (id) => { const out = []; MADE[id]((geo, ...look) => out.push(part(geo, ...look))); return merge(out); };
/** Glasses, nose and moustache in real size, to be worn. */
export const disguise = () => make('disguise');
/** The real things, as they stand in the kitchen. */
const REAL = {
  mop: (larder) => merge([larder.thing('turbo_mop').clone().rotateZ(-0.14).translate(0.2, 0.03, 0.2), make('bucket').rotateY(0.3).translate(-0.16, 0, -0.12)]), turbo: (larder) => larder.thing('booster').clone(), cart: (larder) => larder.thing('serving_cart').clone(),
  grill: (larder) => merge([bakeModel(larder.models.prop_grill_station), smartKit()]),
};
/** The model of one thing from the shop, standing on the floor. Its longest side is one metre long. */
export function ware(id, larder) {
  const g = MADE[id] ? make(id) : REAL[id](larder);
  g.computeBoundingBox();
  const b = g.boundingBox, s = b.getSize(new THREE.Vector3()), k = 1 / Math.max(s.x, s.y, s.z);
  g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2).scale(k, k, k);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
