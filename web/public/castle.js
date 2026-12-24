// What only the old castle has: its set with the sunken cellar, the hooks, what guests are stuffed with, and the ghost.
// Everything here is decoration, the rules live in shared/.
import * as THREE from 'three';
import { K, P, PLATE } from '../shared/sim.js';
import { merge, part } from './surfaces.js';
import { at, ball, box, cyl, lathe, rnd, slab, tube } from './shapes.js';

const [WOOD, DARK, IRON, GOLD, CREAM, PLUM] = ['#b9793f', '#7a4a2b', '#4a4668', '#ffc933', '#fff6e0', '#6b4a92'];
/** Collects shapes with their looks: add(geometry, colour, roughness, metalness, glow, type). */
const kit = () => { const list = []; return [(g, ...look) => list.push(part(g, ...look)), () => merge(list)]; };

// ------------------------------------------------------------------ things in the cellar
/** A wooden post with an arm, a golden hook on a rope, and a basket for what comes out of the guests. */
export function hookPost() {
  const [add, done] = kit();
  for (const s of [-1, 1]) add(at(slab(0.1, 0.06, 0.72, 0.02), 0.02 + s * 0.4, 0.03, 0), DARK, 0.7, 0, 0, 'wood');
  for (let i = 0; i < 4; i++) add(at(slab(1.02, 0.045, 0.165, 0.015), 0.02, 0.078, -0.27 + i * 0.18), i % 2 ? '#b27a4b' : '#c18a58', 0.8, 0, 0, 'wood');
  add(at(slab(0.21, 2.5, 0.2, 0.03), 0.12, 1.3, -0.2), WOOD, 0.7, 0, 0, 'wood');
  for (const y of [0.32, 1.25, 2.2]) {
    add(at(slab(0.25, 0.075, 0.24, 0.015), 0.12, y, -0.2), IRON, 0.35, 0.7);
    add(at(ball(0.022, 8, 6), 0.12, y, -0.075), GOLD, 0.3, 0.8);
  }
  add(at(slab(0.86, 0.15, 0.16, 0.03), -0.18, 2.44, -0.2), WOOD, 0.7, 0, 0, 'wood');
  add(at(slab(0.09, 0.52, 0.09, 0.02), -0.06, 2.22, -0.2, 0, 0, 0.8), DARK, 0.7, 0, 0, 'wood');
  add(at(new THREE.TorusGeometry(0.095, 0.026, 8, 24), -0.24, 2.44, -0.2, 0, Math.PI / 2), '#e8cf9c', 0.9, 0, 0, 'cloth'); // the rope round the arm
  add(at(cyl(0.024, 0.024, 0.72, 8), -0.24, 2.02, -0.14, 0.12), '#e8cf9c', 0.9, 0, 0, 'cloth'); // it goes down behind the head and holds the collar
  add(at(new THREE.TorusGeometry(0.09, 0.028, 10, 24, Math.PI * 1.45), -0.24, 1.56, -0.09, 0, Math.PI / 2, 0), GOLD, 0.22, 0.9);
  add(at(ball(0.042, 12, 8), -0.24, 1.66, -0.09), GOLD, 0.22, 0.9);
  // the basket, with a cloth over the rim
  add(at(lathe([[0, 0], [0.17, 0], [0.225, 0.18], [0.235, 0.36], [0.2, 0.36], [0.19, 0.06], [0, 0.05]], 26), 0.37, 0.1, 0.13), '#d9a066', 0.85, 0, 0, 'wood');
  for (const y of [0.18, 0.28, 0.38]) add(at(new THREE.TorusGeometry(0.2 + y * 0.09, 0.016, 6, 28), 0.37, y, 0.13, Math.PI / 2), '#b9793f', 0.85);
  add(at(new THREE.TorusGeometry(0.225, 0.034, 8, 30).scale(1, 1, 0.7), 0.37, 0.46, 0.13, Math.PI / 2), '#f0605a', 0.9, 0, 0, 'cloth');
  for (let i = 0; i < 4; i++) add(at(slab(0.08, 0.085, 0.02, 0.008), 0.37 + Math.sin(i * 1.571 + 0.4) * 0.245, 0.42, 0.13 + Math.cos(i * 1.571 + 0.4) * 0.245, 0, i * 1.571 + 0.4), CREAM, 0.9, 0, 0, 'cloth');
  return done();
}

/** The dry old well in the courtyard. Whatever falls in slides into the cellar. */
export function oldWell() {
  const [add, done] = kit(), n = 11;
  for (let row = 0; row < 3; row++) for (let i = 0; i < n; i++) {
    const a = ((i + (row % 2) * 0.5) / n) * Math.PI * 2;
    add(at(slab(0.27, 0.19, 0.17, 0.045), Math.sin(a) * 0.42, 0.1 + row * 0.185, Math.cos(a) * 0.42, 0, a), ['#b3a7c6', '#a396b8', '#c0b5d1'][(i * 7 + row * 5) % 3], 0.85);
  }
  add(at(cyl(0.36, 0.36, 0.03, 26), 0, 0.5, 0), '#1c1530', 1);
  add(at(new THREE.TorusGeometry(0.43, 0.06, 8, 32).scale(1, 1, 0.75), 0, 0.6, 0, Math.PI / 2), '#d5cbe2', 0.8);
  for (const s of [-1, 1]) add(at(slab(0.09, 1.25, 0.09, 0.02), s * 0.44, 1.12, -0.06), WOOD, 0.7, 0, 0, 'wood');
  add(at(cyl(0.05, 0.05, 0.8, 12), 0, 1.3, -0.06, 0, 0, Math.PI / 2), DARK, 0.7, 0, 0, 'wood');
  add(at(cyl(0.085, 0.085, 0.22, 14), 0.02, 1.3, -0.06, 0, 0, Math.PI / 2), '#e8cf9c', 0.9, 0, 0, 'cloth');
  add(at(cyl(0.014, 0.014, 0.3, 6), 0.02, 1.12, 0.02), '#e8cf9c', 0.9);
  add(at(lathe([[0, 0], [0.09, 0], [0.12, 0.17], [0.1, 0.17], [0, 0.03]], 18), 0.02, 0.83, 0.02), '#8fa6bd', 0.35, 0.6); // bucket
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(at(slab(1.12, 0.04, 0.25, 0.014), 0, 1.93 - i * 0.105, -0.06 + s * (0.1 + i * 0.165), s * 0.56), i % 2 ? '#8a5cc2' : '#9d6fd6', 0.75, 0, 0, 'wood');
  return done();
}

/** A golden zip down the front of a guest, laid on whatever shape their belly has. Returns the teeth and the way of the slider. */
export function zip(kind) {
  const body = kind.bones.findIndex((b) => b.name === 'Body'), { p } = kind.bones[body], { position: v, skinIndex: s } = kind.geo.attributes, way = [];
  for (let i = 0; i < 15; i++) {
    const y = p.y + 0.36 - i * 0.033;
    let z = -1;
    for (let k = 0; k < v.count; k++) if (s.getX(k) === body && Math.abs(v.getX(k)) < 0.075 && Math.abs(v.getY(k) - y) < 0.035) z = Math.max(z, v.getZ(k));
    if (z > 0) way.push([y - p.y, z - p.z + 0.012]);
  }
  const [add, done] = kit(), lean = (i) => { const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)]; return Math.atan2(b[1] - a[1], a[0] - b[0]); };
  way.forEach(([y, z], i) => {
    add(at(slab(0.07, 0.036, 0.018, 0.006), 0, y, z - 0.006, -lean(i)), PLUM, 0.8, 0, 0, 'cloth');
    add(at(slab(0.03, 0.017, 0.022, 0.005), i % 2 ? 0.012 : -0.012, y, z + 0.004, -lean(i)), GOLD, 0.25, 0.85);
  });
  return { geo: done(), way };
}
/** The slider of that zip. */
export function slider() {
  const [add, done] = kit();
  add(at(slab(0.06, 0.05, 0.035, 0.012), 0, 0, 0.01), '#ffe27a', 0.2, 0.9);
  add(at(new THREE.TorusGeometry(0.032, 0.01, 6, 16), 0, -0.055, 0.02), '#ffe27a', 0.2, 0.9);
  return done();
}
/** Two crossed plasters: all fixed up again. */
export function plaster() {
  const [add, done] = kit();
  for (const r of [0.75, -0.75]) {
    add(at(slab(0.3, 0.095, 0.022, 0.01), 0, 0, r > 0 ? 0 : 0.012, 0, 0, r), '#ffd9b0', 0.85, 0, 0, 'cloth');
    if (r < 0) for (const [x, y] of [[-0.02, 0.02], [0.02, 0.02], [-0.02, -0.02], [0.02, -0.02]]) add(at(ball(0.007, 6, 5), x, y, 0.026), '#d79a6a', 0.9);
  }
  return done();
}
/** The pointed knife, held at its handle. The blade points along -y, away from the hand. */
export function pointedKnife() {
  const [add, done] = kit(), s = new THREE.Shape();
  s.moveTo(-0.05, 0); s.lineTo(0.05, 0); s.quadraticCurveTo(0.055, -0.3, -0.05, -0.52); s.lineTo(-0.05, 0);
  add(new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }).translate(0, -0.06, -0.008), '#eef4fa', 0.18, 0.8, 0.12);
  add(at(slab(0.15, 0.04, 0.07, 0.015), 0, -0.05, 0), GOLD, 0.25, 0.85);
  add(at(slab(0.07, 0.2, 0.06, 0.025), 0, 0.06, 0), '#3fae9f', 0.5);
  add(at(ball(0.042, 10, 8), 0, 0.17, 0), GOLD, 0.25, 0.85);
  return done();
}

// ------------------------------------------------------------------ what comes out, and what becomes of it
const LINK = { [K.LINK_BOAR]: ['#ff93a8', '#ffc2cd'], [K.LINK_DEER]: ['#cf5a6c', '#f08c98'], [K.GRL_LINK_BOAR]: ['#b85a2e', '#5d2c1c'], [K.GRL_LINK_DEER]: ['#94432c', '#451f1a'] };
/** One plump sausage along x, bent by `bend`. Grilled ones have dark stripes. */
function sausage(add, k, len, r, bend, place) {
  const [skin, mark] = LINK[k], grilled = k >= K.GRL_LINK_BOAR, h = len / 2, f = (x) => bend * (1 - (x / h) ** 2), put = (g, ...look) => add(place(g), ...look);
  put(tube([-1, -0.5, 0, 0.5, 1].map((q) => [q * h, f(q * h), 0]), r, { n: 14, sides: 12 }), skin, grilled ? 0.3 : 0.24, 0, 0, 'plain');
  for (const s of [-1, 1]) {
    put(at(ball(r, 12, 8), s * h, 0, 0), skin, grilled ? 0.3 : 0.24);
    put(at(ball(r * 0.36, 8, 6), s * (h + r * 1.08), -0.004, 0), mark, 0.5); // the knot
  }
  if (grilled) for (const q of [-0.6, -0.2, 0.2, 0.6]) put(at(new THREE.TorusGeometry(r * 1.0, r * 0.13, 5, 12, Math.PI * 0.8), q * h, f(q * h), 0, 0.31, Math.PI / 2 + 0.35, 0), mark, 0.6);
  else put(tube([-0.7, 0, 0.7].map((q) => [q * h, f(q * h) + r * 0.82, r * 0.42]), r * 0.16, { n: 8, sides: 5 }), mark, 0.2);
}
/** A nest of noodles as black as the night. */
function nest(add, k, r = 0.2, place = (g) => g) {
  const fried = k === K.GRL_INK_OCTO, tones = fried ? ['#33264f', '#443264', '#2a2044', '#57407c'] : ['#3d3176', '#4d3f92', '#33295f', '#6353b0'];
  for (let i = 0; i < 9; i++) {
    const R = r * (0.98 - i * 0.075), y = 0.035 + i * 0.017, pts = [];
    for (let j = 0; j < 9; j++) { const a = (j / 9) * Math.PI * 2 + i * 0.9; pts.push([Math.cos(a) * R * (1 + 0.13 * Math.sin(j * 2.3 + i)) + Math.sin(i * 2) * r * 0.1, y + 0.022 * Math.sin(j * 1.9 + i * 1.3), Math.sin(a) * R * (1 + 0.13 * Math.cos(j * 1.7 + i)) + Math.cos(i * 2.4) * r * 0.1]); }
    add(place(tube(pts, r * 0.105, { n: 40, sides: 6, closed: true })), tones[i % 4], fried ? 0.24 : 0.16);
  }
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; add(place(tube([[Math.cos(a) * r * 0.7, 0.09, Math.sin(a) * r * 0.7], [Math.cos(a) * r * 1.08, 0.07, Math.sin(a) * r * 1.08], [Math.cos(a + 0.35) * r * 1.22, 0.025, Math.sin(a + 0.35) * r * 1.22]], r * 0.1, { n: 8, sides: 6 })), tones[i], 0.2); }
  if (fried) for (let i = 0; i < 9; i++) add(place(at(ball(0.012, 6, 5).scale(1.3, 0.7, 1), Math.cos(i * 2.4) * r * 0.12 * (i % 5 + 1), 0.185 - (i % 5) * 0.014, Math.sin(i * 2.4) * r * 0.12 * (i % 5 + 1))), i % 3 ? '#ffe9b0' : '#8fe05a', 0.6);
}
/** Fillings as they are carried around, raw or grilled. */
export function filling(k) {
  const [add, done] = kit();
  if (k === K.INK_OCTO || k === K.GRL_INK_OCTO) nest(add, k);
  else { // three in a row, still tied together
    sausage(add, k, 0.23, 0.062, 0.03, (g) => at(g, -0.02, 0.062, 0.1, 0, 0.18));
    sausage(add, k, 0.23, 0.062, 0.03, (g) => at(g, 0.03, 0.062, -0.07, 0, -0.16));
    sausage(add, k, 0.22, 0.062, 0.04, (g) => at(g, 0.0, 0.158, 0.01, 0, 0.55));
  }
  return done();
}
/** A plate with a filling on it, and whatever else is there already. `thing` gives the ready models of the larder. */
export function fillingPlate(mask, thing) {
  const [add, done] = kit(), out = [thing('plate').clone()], base = thing('plate').boundingBox.max.y * 0.55, up = (y) => base + y;
  const lay = (name, y, scale = 1, turn = 0) => out.push(thing(name).clone().scale(scale, scale, scale).rotateY(turn).translate(0, up(y), 0));
  if (mask & P.INK) {
    if (mask & P.TOMATO) lay('on_tomato', 0);
    if (mask & P.CARROT) lay('on_carrot', 0);
    nest(add, K.GRL_INK_OCTO, 0.175, (g) => g.translate(0, up(0), 0));
    lay('top_octo', 0.17);
  } else if (mask & P.LINK_DEER) {
    if (mask & P.LETTUCE) lay('on_lettuce', 0);
    if (mask & P.CARROT) lay('on_carrot', mask & P.LETTUCE ? 0.03 : 0);
    for (const [y, z, r] of [[0.1, 0.06, 0.5], [0.1, -0.05, 0.5], [0.185, 0, -0.55]]) sausage(add, K.GRL_LINK_DEER, 0.25, 0.052, 0.035, (g) => at(g, 0, up(y), z, 0, r));
    lay('top_deer', 0.21);
  } else {
    const bun = !!(mask & P.BUN), y = bun ? 0.125 : 0.07;
    if (bun) { // a long bun, open at the top
      for (const s of [-1, 1]) {
        add(at(ball(1, 22, 14).scale(0.25, 0.085, 0.082), 0, up(0.085), s * 0.072, s * -0.42), '#e59a45', 0.5);
        add(at(ball(1, 18, 10).scale(0.215, 0.06, 0.05), 0, up(0.102), s * 0.046, s * -0.42), '#fff0cf', 0.85);
      }
      add(at(ball(1, 20, 12).scale(0.24, 0.05, 0.12), 0, up(0.045), 0), '#d98a3a', 0.5);
      for (let i = 0; i < 8; i++) add(at(ball(0.011, 6, 5).scale(1.4, 0.7, 1), -0.16 + i * 0.045, up(0.155 - Math.abs(i - 3.5) * 0.006), 0.108 + (i % 2) * 0.014), '#fff6e0', 0.7);
    }
    sausage(add, K.GRL_LINK_BOAR, 0.44, 0.058, 0.02, (g) => at(g, 0, up(y), 0));
    if (mask & P.TOMATO) {
      if (bun) add(tube(Array.from({ length: 13 }, (_, i) => [-0.2 + i * 0.0333, up(y + 0.066 + 0.02 * (1 - ((i - 6) / 6) ** 2)), i % 2 ? 0.032 : -0.032]), 0.014, { n: 60, sides: 6 }), '#f0402f', 0.25);
      for (const x of bun ? [-0.13, 0, 0.13] : [-0.12, 0.02]) add(at(cyl(0.055, 0.055, 0.02, 18), x, up(bun ? 0.13 : 0.03), bun ? -0.085 : 0.12, bun ? -1.0 : 0, 0, 0), '#ff5a48', 0.3);
    }
  }
  out.push(done());
  return merge(out);
}

/** The ghost of the castle: a sheet with a crown that is too small for it. */
export function ghostShape() {
  const [add, done] = kit(), sheet = lathe([[0.43, 0.02], [0.41, 0.3], [0.385, 0.62], [0.4, 0.92], [0.37, 1.14], [0.26, 1.33], [0.12, 1.41], [0.001, 1.43]], 48), v = sheet.attributes.position;
  for (let i = 0; i < v.count; i++) { // a wavy hem
    const [x, y, z] = [v.getX(i), v.getY(i), v.getZ(i)], a = Math.atan2(x, z), k = Math.max(0, 1 - y / 0.55);
    v.setXYZ(i, x * (1 + 0.12 * k * Math.sin(a * 6)), y + 0.09 * k * Math.sin(a * 6 + 0.6), z * (1 + 0.12 * k * Math.sin(a * 6)));
  }
  sheet.computeVertexNormals();
  add(sheet, '#f4eeff', 0.7, 0, 0.32, 'cloth');
  for (const s of [-1, 1]) {
    add(at(ball(1, 18, 12).scale(0.125, 0.24, 0.12), s * 0.42, 0.98, 0.16, -0.5, 0, s * -0.95), '#f4eeff', 0.7, 0, 0.32); // arms up
    add(at(ball(1, 16, 12).scale(0.068, 0.1, 0.04), s * 0.135, 1.06, 0.355, -0.12, s * 0.3), '#2b1d42', 0.15);
    add(at(ball(0.024, 8, 6), s * 0.135 + 0.02, 1.1, 0.392), '#ffffff', 0.2, 0, 1);
    add(at(ball(1, 12, 8).scale(0.06, 0.035, 0.02), s * 0.235, 0.93, 0.33, 0, s * 0.55), '#ffa9cf', 0.8, 0, 0.3);
  }
  add(at(ball(1, 18, 12).scale(0.085, 0.115, 0.04), 0, 0.86, 0.38), '#4a2560', 0.3);
  add(at(ball(1, 12, 8).scale(0.05, 0.045, 0.03), 0, 0.8, 0.398), '#ff7fa8', 0.4);
  add(at(cyl(0.17, 0.15, 0.09, 24), 0.07, 1.46, 0, 0, 0, -0.22), GOLD, 0.22, 0.9);
  for (let i = 0; i < 6; i++) { const a = i * 1.047; add(at(at(new THREE.ConeGeometry(0.045, 0.12, 6), Math.sin(a) * 0.15, 0.09, Math.cos(a) * 0.15), 0.07, 1.46, 0, 0, 0, -0.22), GOLD, 0.22, 0.9); add(at(at(ball(0.022, 8, 6), Math.sin(a + 0.52) * 0.165, 0, Math.cos(a + 0.52) * 0.165), 0.07, 1.46, 0, 0, 0, -0.22), i % 2 ? '#f0483e' : '#4fd0c8', 0.2); }
  return done();
}
/** A bolt of lightning for the opening card. */
export function bolt() {
  const s = new THREE.Shape([[0.1, 1], [-0.34, 0.36], [-0.05, 0.36], [-0.2, -0.3], [0.32, 0.52], [0.03, 0.52], [0.3, 1]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
}

// ------------------------------------------------------------------ the set
/** The cellar lies lower than the rest: walls down to it, stairs, lanterns and what stands about. `d` is the Diner. */
export function sink(d) {
  const { pit: { deep, stairs: q }, rooms: { cellar: r }, chute, well, rim } = d.map, low = deep + 0.12, h = low, y = -low / 2, face = [];
  d.beat = 'floor';
  const [x0, x1, z0, z1] = [r.x0, rim.x1, r.z0, rim.z1];
  face.push(box(0.26, h, z1 - z0 + 0.24).translate(x0, y, (z0 + z1) / 2), box(0.26, h, z1 - z0 + 0.24).translate(x1, y, (z0 + z1) / 2));
  face.push(box(x1 - x0, h, 0.28).translate((x0 + x1) / 2, y, z0), box(x1 - x0, h, 0.24).translate((x0 + x1) / 2, y, z1));
  // Four steps; chefs walk on a slope between them.
  const n = 4, step = (q.z1 - q.z0) / n;
  for (let i = 0; i < n; i++) {
    const top = -deep * ((i + 0.5) / n), z = q.z0 + step * (i + 0.5);
    face.push(box(q.x1 - x0 - 0.1, top + low, step).translate((q.x1 + x0 + 0.1) / 2, (top - low) / 2, z));
    d.add(at(slab(q.x1 - x0 - 0.16, 0.05, step + 0.03, 0.02), (q.x1 + x0 + 0.13) / 2, top + 0.005, z), i % 2 ? '#c9bfda' : '#d8cfe6', 0.8);
  }
  for (const g of face) d.stamp(g);
  d.tex(merge(face), d.surf.cellarWall, true);
  // Hand rail beside the stairs
  const slope = (z) => -deep * Math.min(1, Math.max(0, (z - q.z0) / (q.z1 - q.z0)));
  d.beat = 'prop';
  d.together(q.x1 + 0.05, 0.1, () => {
    for (const z of [q.z0 + 0.12, (q.z0 + q.z1) / 2, q.z1 - 0.06]) { d.add(at(cyl(0.035, 0.045, 0.62, 10), q.x1 + 0.05, slope(z) + 0.3, z), IRON, 0.35, 0.7); d.add(at(ball(0.055, 12, 8), q.x1 + 0.05, slope(z) + 0.63, z), GOLD, 0.25, 0.85); }
    const a = q.z0 + 0.12, b = q.z1 - 0.06;
    d.add(at(cyl(0.032, 0.032, Math.hypot(b - a, slope(b) - slope(a)), 10), q.x1 + 0.05, (slope(a) + slope(b)) / 2 + 0.58, (a + b) / 2, Math.PI / 2 - Math.atan2(slope(b) - slope(a), b - a)), WOOD, 0.6, 0, 0, 'wood');
  });
  d.beat = 'small';
  // Lanterns on the walls, a rug under the hooks, cobwebs in the corners
  for (const [x, z, s] of [[x1 - 0.2, 1.35, -1], [x1 - 0.2, 4.0, -1], [x0 + 0.2, 3.3, 1]]) d.together(x, z, () => {
    d.add(at(slab(0.05, 0.05, 0.05, 0.01), x - s * 0.04, 0.02, z), IRON, 0.4, 0.7);
    d.add(at(cyl(0.012, 0.012, 0.16, 6), x + s * 0.04, 0.02, z, 0, 0, Math.PI / 2), IRON, 0.4, 0.7);
    d.add(at(cyl(0.055, 0.07, 0.15, 6), x + s * 0.1, -0.1, z), '#ffd27a', 0.4, 0, 2.6);
    for (const y1 of [0.0, -0.19]) d.add(at(cyl(y1 ? 0.085 : 0.03, 0.085, 0.045, 6), x + s * 0.1, y1, z), IRON, 0.4, 0.7);
  });
  d.together(4.5, 2.9, () => { for (const [w, dz, c, k] of [[3.7, 1.75, '#8a3f63', 0.006], [3.5, 1.55, '#ffb861', 0.01], [3.4, 1.45, '#a34a72', 0.014]]) d.add(at(slab(w, 0.02, dz, 0.008), 4.5, -deep + k, 2.95), c, 0.95, 0, 0, 'cloth'); });
  for (const o of [chute, well]) if (o) d.together(o.out.x, o.out.z, () => d.target(o.out.x, -deep, o.out.z, 0.78));
}

/** The kitchen's storage: a shelf with jars and three barrels. They stand where map.blocks says. */
function storage(d) {
  const [shelf, barrels] = d.map.blocks;
  d.beat = 'prop';
  d.together(shelf.x, shelf.z, () => {
    const { x, z, w } = shelf;
    for (const s of [-1, 1]) d.add(at(slab(0.08, 1.05, 0.4, 0.02), x + (s * (w - 0.12)) / 2, 0.525, z), DARK, 0.7, 0, 0, 'wood');
    for (const y of [0.16, 0.6, 1.04]) d.add(at(slab(w, 0.06, 0.44, 0.02), x, y, z), WOOD, 0.7, 0, 0, 'wood');
    const glass = ['#ff9d3a', '#b45cff', '#5ce66e', '#ff5a8a', '#ffd23f'];
    for (const [y, n] of [[0.19, 4], [0.63, 5], [1.07, 5]]) for (let i = 0; i < n; i++) {
      const px = x - w / 2 + 0.2 + (i * (w - 0.4)) / (n - 1), r = 0.085 + rnd(i, y * 9) * 0.03, tall = 0.17 + rnd(i, y * 5) * 0.09, c = glass[(i + Math.round(y * 5)) % 5];
      d.add(at(cyl(r, r, tall, 16), px, y + tall / 2, z + 0.06), c, 0.12, 0, 0.35);
      d.add(at(cyl(r * 0.85, r * 0.85, 0.04, 16), px, y + tall + 0.02, z + 0.06), '#d9a066', 0.8, 0, 0, 'wood');
      if (i % 2) for (const s of [-1, 1]) { d.add(at(ball(0.024, 8, 6), px + s * 0.034, y + tall * 0.55, z + 0.06 + r * 0.92), '#ffffff', 0.2); d.add(at(ball(0.012, 6, 5), px + s * 0.034, y + tall * 0.55, z + 0.08 + r * 0.92), '#2b1d42', 0.3); } // pickled something, it looks back
    }
  });
  for (const [i, c] of ['#b9793f', '#a4673f', '#c98a4e'].entries()) d.together(barrels.x + (i - 1) * 0.57, barrels.z, () => {
    const x = barrels.x + (i - 1) * 0.57, { z } = barrels;
    d.add(at(lathe([[0, 0], [0.2, 0], [0.265, 0.33], [0.2, 0.68], [0.17, 0.68], [0.17, 0.64], [0, 0.64]], 22), x, 0, z), c, 0.65, 0, 0, 'wood');
    for (const y of [0.13, 0.54]) d.add(at(new THREE.TorusGeometry(0.237, 0.018, 8, 28), x, y, z, Math.PI / 2), IRON, 0.3, 0.8);
    if (i === 1) { d.add(at(cyl(0.02, 0.02, 0.1, 8), x, 0.3, z + 0.29, Math.PI / 2), GOLD, 0.25, 0.85); d.add(at(slab(0.07, 0.02, 0.02, 0.006), x, 0.34, z + 0.33), GOLD, 0.25, 0.85); }
  });
}

/** Towers, pumpkins and a big moon around the castle. */
export function castleSet(d) {
  const { map } = d, { rim } = map, leaf = ['#e8842e', '#f29a3a', '#d96a2a', '#ffb347'];
  storage(d);
  d.off = { w: 0, e: 0, s: 0 }; // laid out for this very castle
  d.beat = 'stay';
  const [px0, px1, pz0, pz1] = [map.rooms.cellar.x0 - 0.1, rim.x1 + 0.12, map.rooms.cellar.z0 - 0.1, rim.z1 + 0.1];
  for (const [a, b, c, e] of [[-60, 60, -50, pz0], [-60, px0, pz0, pz1], [px1, 60, pz0, pz1], [-60, 60, pz1, 40]]) d.floor(a, b, c, e, 'moor', -0.1); // nothing may cover the cellar
  d.beat = 'around';
  /** A round tower with battlements and a pointed roof. */
  const tower = (x, z, r, h, roof, flag) => {
    d.add(at(cyl(r, r * 1.08, h, 22), x, h / 2 - 0.1, z), '#b8abca', 0.9);
    for (const y of [0.3, h * 0.55]) d.add(at(cyl(r * 1.07 + 0.02, r * 1.09 + 0.02, 0.12, 22), x, y, z), '#9a8cb0', 0.9);
    d.add(at(cyl(r * 1.22, r * 1.05, 0.32, 22), x, h - 0.05, z), '#cbbfda', 0.9);
    for (let i = 0; i < 10; i++) d.add(at(slab(r * 0.36, 0.26, 0.2, 0.03), x + Math.sin(i * 0.628) * r * 1.13, h + 0.2, z + Math.cos(i * 0.628) * r * 1.13, 0, i * 0.628), '#cbbfda', 0.9);
    d.add(at(cyl(0.03, r * 1.08, r * 1.9, 22), x, h + r * 0.95 + 0.1, z), roof, 0.7);
    d.add(at(cyl(0.02, 0.02, 0.62, 6), x, h + r * 1.9 + 0.35, z), IRON, 0.4, 0.6);
    d.add(at(box(0.44, 0.24, 0.02), x + 0.23, h + r * 1.9 + 0.52, z), flag, 0.8, 0, 0, 'cloth');
    for (const [a, y] of [[-0.35, h * 0.42], [0.4, h * 0.74]]) { // lit windows
      const [wx, wz] = [x + Math.sin(a) * r * 1.01, z + Math.cos(a) * r * 1.01];
      d.add(at(slab(0.26, 0.42, 0.08, 0.03), wx, y, wz, 0, a), '#6b5c86', 0.8);
      d.add(at(slab(0.17, 0.32, 0.1, 0.03), wx, y, wz, 0, a), '#ffcf6a', 0.5, 0, 1.6);
    }
  };
  tower(-9.3, -5.4, 1.05, 3.1, '#8a5cc2', '#ffc933');
  tower(9.1, -5.6, 1.15, 3.6, '#d9563f', '#4fd0c8');
  tower(-3.4, -8.6, 1.2, 3.8, '#3fa7a0', '#f0483e');
  tower(3.6, -9.2, 1.35, 4.6, '#8a5cc2', '#ffc933');
  d.add(at(slab(17, 1.5, 0.6, 0.05), 0, 0.65, -7.9), '#a99cbd', 0.9); // the curtain wall
  for (let i = 0; i < 22; i++) d.add(at(slab(0.42, 0.34, 0.62, 0.04), -8.2 + i * 0.78, 1.55, -7.9), '#bcafce', 0.9);
  // Round orange trees on crooked trunks
  let n = 0;
  for (const [x, z, h] of [[-10.4, -1.2, 1.7], [-9.2, 3.2, 1.4], [10.3, 0.2, 1.7], [9.0, 3.6, 1.5], [-6.6, -6.3, 1.3], [6.3, -6.7, 1.4], [0.2, -6.4, 1.1]]) {
    d.add(tube([[x, -0.1, z], [x + 0.14, h * 0.35, z], [x - 0.1, h * 0.7, z + 0.05], [x + 0.04, h + 0.1, z]], 0.13, { n: 12, sides: 8 }), '#7a4a5c', 0.85);
    for (const [dx, dy, dz, r] of [[0, 0.35, 0, 0.72], [0.48, 0.02, 0.15, 0.48], [-0.46, 0.06, 0.1, 0.5], [0.05, 0.8, 0, 0.46]]) d.add(at(ball(r, 14, 10), x + dx, h + dy, z + dz), leaf[n++ % 4], 0.9);
  }
  /** `face`: carved, with a candle inside. */
  const pumpkin = (x, z, r, face, turn = 0) => {
    const put = (g, ...look) => d.add(at(g, x, -0.08, z, 0, turn), ...look);
    for (let i = 0; i < 8; i++) put(at(ball(1, 12, 10).scale(r * 0.42, r * 0.78, r * 0.52), Math.sin(i * 0.785) * r * 0.55, r * 0.74, Math.cos(i * 0.785) * r * 0.55, 0, i * 0.785), i % 2 ? '#ff8a2a' : '#f57a1c', 0.6);
    put(at(cyl(r * 0.09, r * 0.15, r * 0.42, 8), 0, r * 1.6, 0, 0.2, 0, 0.2), '#5a8a3a', 0.8);
    if (!face) return;
    for (const s of [-1, 1]) put(at(new THREE.ConeGeometry(r * 0.17, r * 0.24, 3), s * r * 0.34, r * 0.98, r * 1.0, 0.1, 0, 0), '#ffe27a', 0.5, 0, 2.4);
    put(at(new THREE.TorusGeometry(r * 0.36, r * 0.075, 6, 16, Math.PI), 0, r * 0.72, r * 1.05, 0, 0, Math.PI), '#ffe27a', 0.5, 0, 2.4);
  };
  for (const p of [[-7.0, 5.75, 0.34, true, 0.25], [-2.55, 5.72, 0.26, false], [0.35, 5.72, 0.3, true, -0.15], [7.35, 5.2, 0.4, true, -0.35], [-8.5, 0.6, 0.42, true, 0.7], [-8.75, 1.35, 0.27, false], [7.9, -2.4, 0.36, true, -0.6], [8.3, -1.75, 0.24, false], [-8.3, -3.0, 0.24, false]]) pumpkin(...p);
  d.bushes([[-6.2, 5.85, 0.36], [-3.6, 5.85, 0.36], [1.5, 5.85, 0.34], [-7.9, -1.6, 0.6], [7.8, 1.6, 0.62], [8.0, -4.4, 0.8]], ['#6d5aa8', '#8a5cc2', '#5b4a92', '#7d6cb8', '#ff9d3a']);
  // Torches along the path
  for (const [x, z] of [[-8.6, 5.9], [2.55, 6.1], [7.6, 6.5]]) {
    d.add(at(cyl(0.045, 0.06, 1.15, 10), x, 0.48, z), DARK, 0.7, 0, 0, 'wood');
    d.add(at(cyl(0.11, 0.06, 0.16, 12), x, 1.08, z), IRON, 0.4, 0.7);
    d.add(at(cyl(0, 0.1, 0.32, 10), x, 1.3, z), '#ff8a2a', 0.5, 0, 2.6);
    d.add(at(cyl(0, 0.055, 0.2, 8), x, 1.25, z + 0.04), '#ffe27a', 0.5, 0, 3);
  }
  for (let i = 0; i < 60; i++) { // tufts and mushrooms
    const side = i % 3, x = side === 0 ? -8.2 - rnd(i, 1) * 4 : side === 1 ? 7.4 + rnd(i, 1) * 4 : -9 + rnd(i, 1) * 18, z = side === 2 ? -5.3 - rnd(i, 2) * 2 : -4.6 + rnd(i, 2) * 9.6;
    if (i % 5) for (let k = 0; k < 3; k++) d.add(at(cyl(0, 0.045, 0.2 + rnd(i, k) * 0.12, 4), x + k * 0.07 - 0.07, -0.02, z + (k % 2) * 0.05, 0, 0, (1 - k) * 0.35), '#7f9a4a', 0.9);
    else { d.add(at(cyl(0.03, 0.04, 0.12, 8), x, -0.04, z), CREAM, 0.8); d.add(at(ball(0.085, 12, 8).scale(1, 0.62, 1), x, 0.04, z), i % 2 ? '#b45cff' : '#f0483e', 0.5); }
  }
  d.saucer(-1.2, 0.62, 8.7);
  // The moon with a few bats in front of it, and hills
  d.add(at(ball(6, 36, 24), -15, 14.5, -52), '#ffe9b8', 0.9, 0, 0.9);
  for (const [a, b, r] of [[0.3, 0.35, 1.2], [-0.35, -0.1, 0.9], [0.12, -0.5, 0.7]]) d.add(at(ball(1, 16, 12).scale(r, r * 0.9, 0.4), -15 + Math.sin(a) * 5.7, 14.5 + Math.sin(b) * 5.7, -52 + Math.cos(a) * Math.cos(b) * 5.7), '#f2cf92', 0.9, 0, 0.75);
  for (const [x, y, s] of [[-17, 13, 1], [-12.5, 16, 0.8], [-9.5, 12.5, 0.7], [-20.5, 17, 0.75]]) for (const k of [-1, 1]) {
    d.add(at(ball(1, 12, 8).scale(0.95 * s, 0.24 * s, 0.1), x + k * 0.8 * s, y + 0.16 * s, -44, 0, 0, k * 0.45), '#2b1d42', 1);
    d.add(at(ball(0.3 * s, 10, 8), x, y, -44), '#2b1d42', 1);
  }
  for (const [x, z, r, h] of [[-32, -44, 13, 4.4], [-6, -52, 16, 3.2], [24, -50, 14, 4.6], [44, -40, 12, 4.8], [-48, -30, 11, 4.6]]) d.add(at(ball(1, 20, 10).scale(r, h, r * 0.6), x, -0.5, z), '#5a3f7c', 1);
}
export const isFillPlate = (k) => k >= PLATE && !!((k - PLATE) & (P.LINK_BOAR | P.LINK_DEER | P.INK));

