// The gruesome corner of the castle: what the pointed knife does to somebody on a hook, and what is left of them afterwards.
// A horror picture made of toys. What drips is the alien goo of this game, never blood.
import * as THREE from 'three';
import { BOAR, CHICK, COP, DEER, K, OCTO } from '../shared/sim.js';
import { chain, hookPost, kit, sausage } from './castle.js';
import { merge } from './surfaces.js';
import { at, ball, cyl, lathe, rnd, slab, tube } from './shapes.js';

/** What is inside each kind of guest, by species. */
export const GOO = ['#B54CFF', '#36E0A8', '#FF5200', '#3FA9FF', '#FFC21A'];
export const FILL = { [BOAR]: K.LINK_BOAR, [DEER]: K.LINK_DEER, [OCTO]: K.INK_OCTO, [COP]: K.DONUT };
const [BONE, RAW, FLESH, PIT, SKIN] = ['#f4ead0', '#e2587f', '#8f1c4c', '#12030e', '#b03365'];
/** The same goo, but old and thick. */
export const murk = (sp, k = 0.42) => new THREE.Color(GOO[sp]).multiplyScalar(k).lerp(new THREE.Color('#3a0726'), 0.45);
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ measuring a character
export const boneOf = (kind, name) => kind.bones.findIndex((b) => b.name === name);
/** The corners of one part of a character, from the middle of bone `from`. */
export function bounds(kind, name, from = name, keep = () => true) {
  const id = boneOf(kind, name), { p } = kind.bones[boneOf(kind, from)], { position: v, skinIndex: s } = kind.geo.attributes, box = new THREE.Box3(), q = new THREE.Vector3();
  for (let i = 0; i < v.count; i++) if (s.array[i * 4] === id && keep(q.fromBufferAttribute(v, i))) box.expandByPoint(q.sub(p));
  return box;
}
/** How far the front of a part sticks out at (x, y), seen from its bone. Smoothed, so that belts and buttons do not poke through what lies on top. */
export function front(kind, name) {
  const id = boneOf(kind, name), { p } = kind.bones[id], { position: { array: v }, skinIndex: { array: skin } } = kind.geo.attributes, ix = kind.geo.index.array, b = bounds(kind, name), NX = 18, NY = 24, W = NX + 1, GAP = -9;
  const [x0, y0, w, h] = [b.min.x, b.min.y, b.max.x - b.min.x, b.max.y - b.min.y];
  let z = new Float32Array(W * (NY + 1)).fill(GAP), next = z.slice();
  for (let i = 0; i < ix.length; i += 3) { // the depth of every triangle on a grid
    if (skin[ix[i] * 4] !== id) continue;
    const [p0, p1, p2] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3], ax = ((v[p0] - p.x - x0) / w) * NX, ay = ((v[p0 + 1] - p.y - y0) / h) * NY, bx = ((v[p1] - p.x - x0) / w) * NX, by = ((v[p1 + 1] - p.y - y0) / h) * NY, cx = ((v[p2] - p.x - x0) / w) * NX, cy = ((v[p2 + 1] - p.y - y0) / h) * NY;
    const i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), i1 = Math.min(NX, Math.floor(Math.max(ax, bx, cx))), j0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))), j1 = Math.min(NY, Math.floor(Math.max(ay, by, cy))), d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (i0 > i1 || j0 > j1 || Math.abs(d) < 1e-9) continue;
    for (let y = j0; y <= j1; y++) for (let x = i0; x <= i1; x++) {
      const r = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, t = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
      if (r >= -1e-6 && t >= -1e-6 && r + t <= 1 + 1e-6) z[y * W + x] = Math.max(z[y * W + x], r * v[p0 + 2] + t * v[p1 + 2] + (1 - r - t) * v[p2 + 2] - p.z);
    }
  }
  for (let pass = 0; pass < 14; pass++) { // first carry the edge outwards, then soften
    for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) {
      const at0 = y * W + x, old = z[at0];
      let sum = 0, n = 0;
      if (x > 0 && z[at0 - 1] > GAP) { sum += z[at0 - 1]; n++; }
      if (x < NX && z[at0 + 1] > GAP) { sum += z[at0 + 1]; n++; }
      if (y > 0 && z[at0 - W] > GAP) { sum += z[at0 - W]; n++; }
      if (y < NY && z[at0 + W] > GAP) { sum += z[at0 + W]; n++; }
      next[at0] = !n ? old : old === GAP ? sum / n - 0.03 : pass > 10 ? Math.max(old, sum / n) : old;
    }
    [z, next] = [next, z];
  }
  return Object.assign((x, y) => {
    const u = clamp((x - x0) / w) * NX, q = clamp((y - y0) / h) * NY, i = Math.min(NX - 1, Math.floor(u)), j = Math.min(NY - 1, Math.floor(q)), k = j * W + i;
    return lerp(lerp(z[k], z[k + 1], u - i), lerp(z[k + W], z[k + W + 1], u - i), q - j);
  }, { box: b });
}

// ------------------------------------------------------------------ the hole in the belly
/**
 * A long cut down the front, wide open: raw edges, ribs, darkness behind them, goo hanging from the lower end.
 * Every point knows where it lies when the belly is still closed, so the hole can open from top to bottom, see Gore.open.
 */
function wound(kind, sp) {
  const skin = front(kind, 'Body'), { min, max } = skin.box, top = max.y - 0.12, low = min.y + 0.055, wide = Math.min(max.x, -min.x) * (sp === OCTO ? 0.86 : 0.74), [add, done] = kit();
  const Y = (t) => lerp(top, low, t), W = (t) => wide * Math.sin(Math.PI * clamp(t, 0.001, 0.999)) ** 0.55 * (0.86 + 0.14 * Math.sin(t * 9));
  { // the dark inside
    const rows = 22, cols = 10, pos = [], col = [], ix = [], c = new THREE.Color();
    for (let r = 0; r <= rows; r++) for (let i = 0; i <= cols; i++) {
      const t = r / rows, u = (i / cols) * 2 - 1, edge = Math.max(Math.abs(u) ** 2.2, Math.abs(t * 2 - 1) ** 5);
      pos.push(u * W(t), Y(t), 0.004);
      c.set(PIT).lerp(new THREE.Color(FLESH), clamp(edge * 1.1 - 0.08) * (0.55 + 0.45 * t));
      col.push(c.r, c.g, c.b);
      if (r < rows && i < cols) { const a = r * (cols + 1) + i, b = a + cols + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    add(g, '#ffffff', 0.18);
  }
  const line = (pts, r, ...look) => add(tube(pts, r, { n: pts.length * 3, sides: 7 }), ...look);
  for (let i = 0; i < 6; i++) add(at(ball(0.021, 8, 6).scale(1.15, 0.8, 0.8), 0, Y(0.1 + i * 0.085), 0.012), '#cdbd9a', 0.55); // the spine, far behind
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { // ribs
    const t = 0.15 + i * 0.125, w = W(t + 0.03) * (0.93 - i * 0.03);
    line([0.06, 0.3, 0.55, 0.8, 1].map((u) => [s * u * w, Y(t + 0.075 * u ** 1.6), 0.012 + 0.03 * Math.sin(u * 2.6)]), 0.0165 - i * 0.0012, i === 3 ? '#e6d9b8' : BONE, 0.42);
    add(at(ball(0.021, 8, 6), s * 0.93 * w, Y(t + 0.068), 0.02), BONE, 0.42);
  }
  // Raw edges, thick and uneven
  const rim = [], N = 34;
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, t = 0.5 - 0.5 * Math.cos(a), s = Math.sin(a) >= 0 ? 1 : -1; rim.push([s * W(t) * (1.02 + 0.05 * Math.sin(i * 2.7)), Y(t), 0.012]); }
  add(tube(rim, 0.024, { n: N * 3, sides: 8, closed: true }), RAW, 0.2);
  add(tube(rim.map(([x, y, z], i) => [x * 1.1, y + (i < 4 || i > N - 4 ? 0.02 : 0), z - 0.006]), 0.017, { n: N * 3, sides: 7, closed: true }), SKIN, 0.35);
  for (let i = 0; i < 9; i++) { const a = 0.5 + i * 0.68, t = 0.5 - 0.5 * Math.cos(a), s = Math.sin(a) >= 0 ? 1 : -1; add(at(ball(1, 9, 7).scale(0.026, 0.034, 0.02), s * W(t) * 0.99, Y(t), 0.02), i % 2 ? RAW : '#c43d6a', 0.16); } // shreds
  // Goo runs over the lower edge and hangs there in long drops
  const goo = murk(sp, 0.75);
  for (const [u, t, len] of [[-0.62, 0.86, 0.13], [-0.3, 0.95, 0.21], [0.02, 0.985, 0.3], [0.34, 0.94, 0.17], [0.66, 0.84, 0.24], [-0.88, 0.62, 0.12], [0.9, 0.58, 0.15]]) {
    const x = u * W(t), y = Y(t), n = 5;
    line(Array.from({ length: n }, (_, i) => [x, y - (len * i) / (n - 1), 0.026]), 0.011, goo, 0.08, 0, 0.1);
    add(at(ball(1, 10, 8).scale(0.022, 0.036, 0.02), x, y - len, 0.028), goo, 0.06, 0, 0.12);
  }
  const g = done(), v = g.attributes.position, base = new Float32Array(v.count * 3), mid = new Float32Array(v.count), when = new Float32Array(v.count);
  for (let i = 0; i < v.count; i++) {
    const [x, y, lift] = [v.getX(i), v.getY(i), v.getZ(i)], hang = Math.max(0, low - y); // drops hang straight down, they do not follow the legs
    base.set([x, y, skin(x, Math.max(y, low)) + lift - hang * 0.05], i * 3);
    mid[i] = skin(0, Math.max(y, low)) + lift - hang * 0.05;
    when[i] = clamp((top - y) / (top - low));
    v.setXYZ(i, base[i * 3], y, base[i * 3 + 2]);
  }
  g.computeBoundingSphere();
  return { geo: g, base, mid, when, Y, skin, wide };
}

// ------------------------------------------------------------------ the face
/** Where both eyes are, how large, and how far they look outwards. Measured on the dizzy eyes. */
export function eyes(kind) {
  const b = bounds(kind, 'KO', 'Head', (q) => q.x > 0.02), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  return { x: c.x, y: c.y, z: b.max.z - s.z * 0.42, r: Math.min(s.x, s.y) * 0.56, turn: Math.atan2(s.z * 0.55, s.x) };
}
/** Crossed out: nobody is at home any more. */
function deadEyes(kind) {
  const [add, done] = kit(), { x, y, z, r, turn } = eyes(kind);
  for (const s of [-1, 1]) {
    const put = (g, ...look) => add(at(g, s * x, y, z, -0.06, s * turn), ...look);
    put(ball(1, 18, 12).scale(r * 1.12, r * 1.16, r * 0.42), '#5b2145', 0.5);
    put(at(ball(1, 18, 12).scale(r, r * 1.04, r * 0.42), 0, 0, r * 0.08), '#e9e6cf', 0.22);
    for (const q of [-1, 1]) put(at(slab(r * 1.75, r * 0.32, r * 0.2, r * 0.09), 0, 0, r * 0.5, 0, 0, q * 0.78), '#1c0818', 0.35);
  }
  return done();
}
/** Two black holes, and goo runs out of them. */
function hollowEyes(kind, sp) {
  const [add, done] = kit(), { x, y, z, r, turn } = eyes(kind), goo = murk(sp, 0.75);
  for (const s of [-1, 1]) {
    const put = (g, ...look) => add(at(g, s * x, y, z, -0.06, s * turn), ...look);
    put(at(ball(1, 20, 14).scale(r * 1.22, r * 1.32, r * 0.34), 0, 0, r * 0.02), '#6b2148', 0.4);
    put(at(ball(1, 20, 14).scale(r * 1.02, r * 1.14, r * 0.34), 0, 0, r * 0.1), '#050006', 0.9);
    put(at(ball(1, 8, 6).scale(r * 0.13, r * 0.13, r * 0.1), r * 0.2 * s, r * 0.1, r * 0.42), '#ff3b52', 0.4, 0, 2.6); // something in there still looks at you
    for (const [q, len, w] of [[-0.35, 2.3, 0.13], [0.25, 1.5, 0.17]]) {
      put(tube([[q * r, -r * 0.85, r * 0.34], [q * r * 1.06, -r * (0.85 + len * 0.5), r * 0.36], [q * r * 1.1, -r * (0.85 + len), r * 0.24]], r * w, { n: 10, sides: 7 }), goo, 0.08, 0, 0.12);
      put(at(ball(1, 9, 7).scale(r * w * 1.7, r * w * 2.3, r * w * 1.4), q * r * 1.1, -r * (0.85 + len), r * 0.25), goo, 0.08, 0, 0.12);
    }
  }
  return done();
}
/** Far out of the mouth. Origin where it leaves the mouth. */
function tongue() {
  const [add, done] = kit(), pts = [[0, 0.01, -0.02], [0, 0, 0.045], [0.004, -0.055, 0.068], [0.012, -0.13, 0.062], [0.022, -0.2, 0.05]];
  add(tube(pts, 0.042, { n: 20, sides: 10 }).scale(1, 1, 0.62), '#e0527f', 0.2);
  add(at(ball(0.043, 12, 8).scale(1, 0.9, 0.62), 0.022, -0.2, 0.031), '#e0527f', 0.2);
  add(tube(pts.map(([x, y, z]) => [x, y, z * 0.62 + 0.024]), 0.008, { n: 16, sides: 5 }), '#a82d58', 0.3);
  return done();
}
export function fly() {
  const [add, done] = kit();
  add(ball(1, 10, 8).scale(0.03, 0.027, 0.042), '#1a1424', 0.4);
  add(at(ball(0.017, 8, 6), 0, 0.005, 0.042), '#7a1f30', 0.4);
  for (const s of [-1, 1]) add(at(ball(1, 8, 6).scale(0.036, 0.004, 0.018), s * 0.036, 0.021, -0.006, 0, s * 0.5, s * 0.35), '#6f7488', 0.5);
  return done();
}
/** A tangle that already bulges out of the hole. */
function bulge(sp) {
  const [add, done] = kit();
  for (const [x, y, z, r, s] of [[-0.02, 0.05, 0.03, 0.35, 1], [0.035, -0.03, 0.045, -0.5, 0.95], [-0.04, -0.1, 0.03, 0.75, 0.85]]) piece(add, sp, (g) => at(g.scale(s, s, s), x, y, z, 0, 0, r));
  return done();
}

// ------------------------------------------------------------------ what is pulled out
const GOLDEN = ['#ffc933', 0.2, 0.55], egg = (r) => lathe([[0, -1], [0.42, -0.9], [0.71, -0.62], [0.82, -0.2], [0.76, 0.24], [0.56, 0.64], [0.3, 0.9], [0, 1]].map(([a, b]) => [a * r, b * r]), 16);
/** The chicken's savings, all in one place. */
function nest() {
  const [add, done] = kit();
  for (const [x, y, z, a, b] of [[-0.09, 0.06, 0.05, 1.2, 0.3], [0.08, 0.06, 0.07, -1.1, -0.4], [0.02, 0.06, -0.09, 0.4, 1.2], [-0.02, 0.15, 0.01, 0.2, -0.3], [0.09, 0.13, -0.03, -0.6, 0.5]]) add(at(egg(0.078), x, y, z, b, 0, a), ...GOLDEN);
  return done();
}
/** One piece of the long, long chain, lying along x. */
function piece(add, sp, place = (g) => g) {
  if (sp === OCTO) {
    for (let j = 0; j < 3; j++) add(place(tube([-0.115, -0.05, 0.02, 0.07, 0.115].map((x, i) => [x, 0.028 * Math.sin(i * 1.9 + j * 2.1), 0.028 * Math.cos(i * 1.7 + j * 2.1)]), 0.02, { n: 14, sides: 6 })), ['#3d3176', '#5a4aa6', '#2c2358'][j], 0.12);
  } else if (sp === COP) {
    add(place(at(new THREE.TorusGeometry(0.058, 0.036, 9, 20), 0, 0, 0, 0.5)), '#e2a45c', 0.7);
    add(place(at(new THREE.TorusGeometry(0.058, 0.0375, 9, 20, Math.PI * 2).scale(1, 1, 0.72), 0, 0.006, 0.013, 0.5)), '#ff8fc4', 0.2);
    for (let i = 0; i < 6; i++) add(place(at(ball(0.008, 5, 4), Math.cos(i * 1.05) * 0.058, Math.sin(i * 1.05) * 0.05 - 0.008, 0.042)), ['#ffd23f', '#7fe6dc', '#ffffff'][i % 3], 0.5);
  } else if (sp === CHICK) { // golden eggs on a string of yolk
    add(place(tube([[-0.11, 0.012, 0], [-0.04, -0.012, 0.01], [0.04, 0.012, -0.01], [0.11, -0.01, 0]], 0.02, { n: 14, sides: 6 })), '#ffae1f', 0.1, 0, 0.15);
    add(place(at(egg(0.07), 0, 0, 0, 0, 0, Math.PI / 2)), ...GOLDEN);
  } else sausage(add, FILL[sp], 0.15, 0.056, rnd(sp, 3) * 0.02 + 0.006, place);
}
const STEP = 0.205, LINKS = 15, LONG = 2.1; // metres between two pieces, how many are ever in the air, and how much of it fits into one guest

/** The chain on its way from the belly through the chef's hands into the basket. */
export class Guts {
  constructor(sp, geo, mat) {
    this.group = new THREE.Group();
    this.links = Array.from({ length: LINKS }, () => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.visible = false; this.group.add(m); return m; });
  }
  /**
   * a: the belly, b: the hands, c: the basket, in the space of the group. pull: 0 nothing is out yet, 1 everything is in the basket.
   * @returns {number} how full the basket is, 0 to 1
   */
  lay(a, b, c, pull, shake = 0) {
    const P = [], way = [0], q = new THREE.Vector3(), bend = (p0, p1, p2, t) => p0.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p1, 2 * t * (1 - t)).addScaledVector(p2, t * t);
    const m1 = a.clone().lerp(b, 0.45).add(q.set(0, -0.2 + shake * 0.16, 0.16)), m2 = b.clone().lerp(c, 0.3).add(q.set(0, 0.06, 0.05));
    for (let i = 0; i <= 18; i++) P.push(bend(a, m1, b, i / 18));
    for (let i = 1; i <= 12; i++) P.push(bend(b, m2, c, i / 12));
    for (let i = 1; i < P.length; i++) way.push(way[i - 1] + P[i].distanceTo(P[i - 1]));
    const total = way[way.length - 1], out = pull * (LONG + total), x = new THREE.Vector3(1, 0, 0), dir = new THREE.Vector3();
    let n = 0;
    for (let s = Math.max(0, Math.ceil((out - total) / STEP)); s * STEP <= LONG && n < LINKS; s++) {
      const d = out - s * STEP;
      if (d < 0) break;
      let i = 1;
      while (i < way.length - 1 && way[i] < d) i++;
      const m = this.links[n++], k = (d - way[i - 1]) / (way[i] - way[i - 1] || 1);
      m.visible = pull > 0;
      m.position.copy(P[i - 1]).lerp(P[i], k);
      m.quaternion.setFromUnitVectors(x, dir.copy(P[i]).sub(P[i - 1]).normalize());
      m.rotateX(s * 1.9 + shake * 0.4);
      m.scale.setScalar(1.08 * Math.min(1, 0.45 + d * 4)); // squeezes through the hole
    }
    for (; n < LINKS; n++) this.links[n].visible = false;
    return clamp((out - total) / LONG);
  }
}

// ------------------------------------------------------------------ putting it on somebody
const cache = new Map();
/** Everything that all guests of one kind share. */
export function gore(kind, sp) {
  if (!cache.has(sp)) {
    const one = (f) => { const [add, done] = kit(); f(add); return done(); }, mouth = kind.bones[boneOf(kind, 'Open')].p.clone().sub(kind.bones[boneOf(kind, 'Head')].p);
    cache.set(sp, { low: sp === OCTO, hole: wound(kind, sp), dead: deadEyes(kind), hollow: hollowEyes(kind, sp), tongue: tongue(), mouth, fly: fly(), bulge: bulge(sp), link: one((add) => piece(add, sp)), pile: sp === CHICK ? nest() : null });
  }
  return cache.get(sp);
}

/** The look of somebody on a hook, and of the empty skin that is left. Belongs to one Puppet. */
export class Gore {
  constructor(pup, sp, mat) {
    const g = this.kit = gore(pup.kind, sp), bone = (n) => pup.bones[pup.index[n] / 7], mesh = (geo, to) => { const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = true; to.add(m); return m; };
    this.pup = pup;
    this.body = bone('Body');
    this.limbs = pup.bones.filter((b) => b.parent === this.body);
    this.head = bone('Head');
    const own = g.hole.geo.clone();
    pup.extra.push(own);
    this.hole = mesh(own, this.body);
    this.bulge = mesh(g.bulge, this.body);
    this.bulge.position.set(0, g.hole.Y(0.62), g.hole.skin(0, g.hole.Y(0.62)) - 0.01);
    this.dead = mesh(g.dead, this.head);
    this.hollow = mesh(g.hollow, this.head);
    this.tongue = mesh(g.tongue, this.head);
    this.tongue.position.copy(g.mouth);
    this.side = pup.seed > 5 ? 1 : -1; // it hangs out at one corner of the mouth
    this.flies = [0, 1, 2].map(() => mesh(g.fly, pup.mesh));
    this.was = -1;
  }
  /** Where the chain leaves the belly, in the space of `o`. */
  mouthOf(o, v = new THREE.Vector3()) {
    const { hole } = this.kit, y = hole.Y(0.55);
    o.updateWorldMatrix(true, true);
    return o.worldToLocal(v.set(0, y, hole.skin(0, y) + 0.02).applyMatrix4(this.body.matrixWorld));
  }
  /** cut: how far down the knife is. pull: how much is out. gone: nothing left inside. jerk: somebody pulls right now. Call it after settle(). */
  set({ T, cut = 0, pull = 0, gone = false, jerk = 0, thin = pull, flies = gone }) {
    const { pup } = this;
    this.open(cut, lerp(0.5, 1, gone ? 1 : pull) + jerk * 0.08);
    this.bulge.visible = cut > 0.55 && !gone;
    this.bulge.scale.setScalar(Math.max(0.01, clamp((cut - 0.55) / 0.45) * (1.25 - pull * 0.75) * (1 + jerk * 0.15)));
    this.dead.visible = !gone;
    this.dead.scale.setScalar(1 + jerk * 0.05);
    this.hollow.visible = gone;
    this.tongue.rotation.set(0, this.side * 0.35, this.side * (this.kit.low ? 1.05 : 0.45) + Math.sin(T * 1.6 + pup.seed) * 0.1 + jerk * 0.3);
    this.tongue.scale.set(1, (this.kit.low ? 0.8 : 0.9) + pull * 0.3, 1);
    this.flies.forEach((f, i) => {
      f.visible = flies;
      if (!flies) return;
      const a = T * (2.3 + i * 0.7) + i * 2.1 + pup.seed, b = T * (3.9 - i * 0.5) + i;
      f.position.set(Math.cos(a) * (0.42 + i * 0.07), 0.78 + i * 0.12 + Math.sin(b) * 0.16, 0.2 + Math.sin(a) * 0.4);
      f.rotation.set(0, -a, Math.sin(T * 60 + i) * 0.3);
    });
    pup.mesh.material.userData.u.uPale.value = lerp(0.3, 0.62, gone ? 1 : pull);
    this.shrink(ease(clamp(thin)));
  }
  /** The skin sags once the filling is out: the belly falls in, arms and legs get long and thin. */
  shrink(k) {
    const z = lerp(1, 0.4, k);
    this.body.scale.z *= z;
    this.body.scale.x *= lerp(1, 0.93, k);
    for (const b of this.limbs) {
      b.scale.z *= lerp(1, b === this.head ? 0.7 : 0.62, k) / z;
      if (b !== this.head) { b.scale.y *= lerp(1, 1.16, k); b.scale.x *= lerp(1, 0.82, k); }
    }
  }
  open(cut, wide) {
    this.hole.visible = cut > 0.001;
    if (!this.hole.visible || (this.was === cut * 10 + wide)) return;
    this.was = cut * 10 + wide;
    const { base, mid, when } = this.kit.hole, v = this.hole.geometry.attributes.position, a = v.array;
    for (let i = 0; i < mid.length; i++) {
      const o = ease(clamp((cut * 1.22 - when[i]) / 0.22)) * wide;
      a[i * 3] = base[i * 3] * o;
      a[i * 3 + 2] = mid[i] + o * o * (base[i * 3 + 2] - mid[i]) - Math.max(0, 0.16 - o) * 0.9; // what is not open yet hides inside
    }
    v.needsUpdate = true;
  }
}

/** Splashes on the apron and in the face of whoever did it. Two geometries, for the body and for the head. */
export function splashes(kind, sp) {
  const goo = murk(sp, 0.8), on = (name, spots) => {
    const [add, done] = kit(), skin = front(kind, name);
    for (const [x, y, r, run] of spots) {
      add(at(ball(1, 12, 9).scale(r, r * 0.9, 0.012), x, y, skin(x, y) + 0.004), goo, 0.08, 0, 0.1);
      for (let i = 0; i < 4; i++) { const a = i * 1.7 + x * 20, d = r * (1.25 + 0.4 * rnd(i, x + y)); add(at(ball(1, 8, 6).scale(r * 0.24, r * 0.24, 0.009), x + Math.cos(a) * d, y + Math.sin(a) * d, skin(x + Math.cos(a) * d, y + Math.sin(a) * d) + 0.003), goo, 0.08, 0, 0.1); }
      if (run) add(at(ball(1, 8, 6).scale(r * 0.26, run, 0.01), x + r * 0.3, y - r * 0.6 - run * 0.7, skin(x + r * 0.3, y - r * 0.6 - run * 0.7) + 0.004), goo, 0.08, 0, 0.1);
    }
    return done();
  };
  return { body: on('Body', [[-0.09, 0.2, 0.062, 0.07], [0.1, 0.28, 0.045, 0.05], [0.05, 0.09, 0.055, 0.06], [-0.14, 0.05, 0.034, 0]]), head: on('Head', [[0.2, 0.17, 0.045, 0.045], [-0.21, 0.28, 0.034, 0.03], [-0.12, 0.09, 0.022, 0]]) };
}

// ------------------------------------------------------------------ the cellar
const [IRON, RUST, OAK, WET] = ['#4a4668', '#7d5a5c', '#5c3d42', '#40183f'];
/** A puddle that has been there for years: flat, with a wavy edge. */
export function stain(x, z, r, seed = 0, squeeze = 1) {
  const n = 26, s = new THREE.Shape(Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = r * (0.82 + 0.13 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 5 + seed * 2.3) + 0.05 * Math.sin(a * 9 + seed)); return new THREE.Vector2(Math.cos(a) * k, Math.sin(a) * k * squeeze); }));
  return at(new THREE.ShapeGeometry(s, 1).rotateX(-Math.PI / 2), x, 0, z);
}
export function skull(add, x, y, z, turn, r = 0.13) {
  const put = (g, ...look) => add(at(g, x, y, z, 0, turn), ...look);
  put(at(ball(1, 16, 12).scale(r, r * 0.92, r * 1.02), 0, r * 0.95, 0), BONE, 0.6);
  put(at(slab(r * 1.05, r * 0.55, r * 0.75, r * 0.16), 0, r * 0.3, r * 0.42), BONE, 0.6);
  for (const s of [-1, 1]) {
    put(at(ball(1, 12, 9).scale(r * 0.33, r * 0.38, r * 0.24), s * r * 0.42, r * 0.95, r * 0.83), PIT, 0.9);
    put(at(cyl(r * 0.05, r * 0.13, r * 0.7, 8), s * r * 0.62, r * 1.95, 0, 0, 0, -s * 0.5), '#d9cba6', 0.6); // little horns: this was no human
  }
  put(at(new THREE.ConeGeometry(r * 0.13, r * 0.2, 3), 0, r * 0.62, r * 0.98, -0.2), PIT, 0.9);
  for (let i = 0; i < 4; i++) put(at(slab(r * 0.15, r * 0.2, r * 0.06, r * 0.02), (i - 1.5) * r * 0.22, r * 0.12, r * 0.8), '#fff8e2', 0.5);
}
export function bone(add, x, y, z, turn, len = 0.3, tilt = 0) {
  const put = (g) => add(at(g, x, y, z, 0, turn, tilt), BONE, 0.6);
  put(at(cyl(0.02, 0.02, len, 8), 0, 0, 0, 0, 0, Math.PI / 2));
  for (const s of [-1, 1]) for (const q of [-1, 1]) put(at(ball(0.03, 9, 7), (s * len) / 2, 0.004, q * 0.02));
}
export function candle(add, x, y, z, h) {
  add(at(cyl(0.035, 0.045, h, 10), x, y + h / 2, z), '#a8344a', 0.4);
  add(at(ball(1, 10, 6).scale(0.075, 0.02, 0.075), x, y + 0.012, z), '#8e2a40', 0.3);
  add(at(ball(1, 8, 8).scale(0.018, 0.045, 0.018), x, y + h + 0.05, z), '#ffb040', 0.5, 0, 3);
}
/** Knives, a saw and a hook on a board, at the wall behind (x, y, z). */
function tools(add, x, y, z) {
  add(at(slab(1.02, 0.09, 0.05, 0.015), x, y, z), OAK, 0.8, 0, 0, 'wood');
  for (let i = 0; i < 4; i++) add(at(cyl(0.012, 0.012, 0.08, 6), x - 0.38 + i * 0.255, y, z + 0.05, Math.PI / 2), IRON, 0.35, 0.8);
  const steel = ['#c9d2de', 0.25, 0.7], grip = ['#553440', 0.7, 0, 0, 'wood'], [a, b, c, d] = [0, 1, 2, 3].map((i) => x - 0.38 + i * 0.255);
  add(at(slab(0.05, 0.17, 0.035, 0.012), a, y - 0.11, z + 0.06), ...grip); // cleaver
  add(at(slab(0.17, 0.24, 0.016, 0.006), a + 0.045, y - 0.31, z + 0.06), ...steel);
  add(at(slab(0.15, 0.09, 0.02, 0.006), a + 0.05, y - 0.39, z + 0.064), WET, 0.12);
  add(at(slab(0.13, 0.12, 0.035, 0.02), b, y - 0.1, z + 0.06), ...grip); // saw
  add(at(new THREE.ConeGeometry(0.075, 0.42, 4).scale(1, 1, 0.12).rotateZ(Math.PI), b, y - 0.36, z + 0.06), ...steel);
  for (let i = 0; i < 6; i++) add(at(new THREE.ConeGeometry(0.016, 0.03, 4).rotateZ(1.75), b - 0.062 + i * 0.0085, y - 0.2 - i * 0.055, z + 0.06), ...steel);
  add(at(cyl(0.013, 0.013, 0.26, 8), c, y - 0.16, z + 0.06), ...steel); // hook
  add(at(new THREE.TorusGeometry(0.07, 0.014, 8, 18, Math.PI * 1.15).rotateZ(Math.PI), c + 0.07, y - 0.29, z + 0.06), ...steel);
  add(at(slab(0.045, 0.15, 0.035, 0.012), d, y - 0.1, z + 0.06), ...grip); // long knife
  add(at(slab(0.055, 0.36, 0.013, 0.005), d, y - 0.35, z + 0.06), ...steel);
  add(at(slab(0.05, 0.12, 0.017, 0.005), d, y - 0.47, z + 0.063), WET, 0.12);
}
/** Somebody is wrapped up in there. Better not to ask. */
function sack(add, x, y, z) {
  chain(add, x, y + 0.3, z, 4);
  add(at(new THREE.LatheGeometry([[0.001, -0.95], [0.12, -0.93], [0.2, -0.78], [0.21, -0.55], [0.165, -0.34], [0.18, -0.2], [0.13, -0.08], [0.045, 0]].map(([a, b]) => new THREE.Vector2(a, b)), 16), x, y, z), '#a08d92', 0.95, 0, 0, 'cloth');
  add(at(ball(0.06, 10, 8).scale(1, 0.8, 1), x, y + 0.03, z), '#a08d92', 0.95, 0, 0, 'cloth');
  for (const h of [-0.22, -0.52, -0.76]) add(at(new THREE.TorusGeometry(h < -0.3 ? 0.208 : 0.178, 0.012, 6, 20), x, y + h, z, Math.PI / 2 + 0.12), '#6d5648', 0.9);
  add(at(ball(1, 14, 10).scale(0.19, 0.14, 0.19), x, y - 0.83, z + 0.012), WET, 0.2);
}
/** What stands, hangs and dries up in the cellar. `d` is the Diner. */
export function den(d) {
  const { stations, chute, well, rim, pit, rooms: { cellar: r } } = d.map, low = -pit.deep, add = (...a) => d.add(...a), hooks = stations.filter((s) => s.kind === 'hook'), mill = stations.find((s) => s.kind === 'processor');
  d.beat = 'floor';
  // Old puddles, and the tracks of everybody who was dragged through here
  const track = (a, b, seed) => { for (const s of [-1, 1]) { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), nx = (-dz / l) * 0.1 * s, nz = (dx / l) * 0.1 * s; add(at(tube([0, 0.25, 0.5, 0.75, 1].map((t, i) => [a.x + dx * t + nx + Math.sin(i * 2.1 + seed) * 0.07, 0, a.z + dz * t + nz + Math.cos(i * 1.7 + seed) * 0.07]), 0.055 - 0.012 * s, { n: 26, sides: 6 }).scale(1, 0.09, 1), 0, low + 0.018, 0), '#51264f', 0.3); } };
  for (const [i, h] of hooks.entries()) {
    const x = h.x + h.bodyX * 0.4;
    add(at(stain(x, h.z + 0.55, 0.78, i * 2 + 1, 0.72), 0, low + 0.017, 0), WET, 0.22);
    add(at(stain(x + h.side * 0.62, h.z + 0.95, 0.24, i + 4), 0, low + 0.018, 0), WET, 0.22);
    for (let k = 0; k < 11; k++) { const a = rnd(k, i + 1) * 6.28, q = 0.8 + rnd(k, i + 5) * 0.5; add(at(stain(x + Math.cos(a) * q, h.z + 0.55 + Math.sin(a) * q * 0.8, 0.03 + rnd(k, i + 9) * 0.05, k), 0, low + 0.018, 0), WET, 0.22); }
    track({ x: h.x, z: h.z + 0.75 }, { x: mill.x - 0.2 + i * 0.4, z: mill.z + 0.75 }, i);
  }
  if (chute) track(chute.out, { x: hooks[hooks.length - 1].x, z: hooks[0].z + 0.9 }, 3);
  if (well) track(well.out, { x: hooks[0].x, z: hooks[0].z + 0.9 }, 5);
  add(at(cyl(0.2, 0.2, 0.012, 26), 4.5, low + 0.014, 3.4), PIT, 0.9); // the drain
  add(at(new THREE.TorusGeometry(0.205, 0.024, 6, 26).scale(1, 1, 0.7), 4.5, low + 0.022, 3.4, Math.PI / 2), RUST, 0.5, 0.5);
  for (let i = -2; i <= 2; i++) add(at(slab(0.02, 0.018, 2 * Math.sqrt(0.04 - (i * 0.066) ** 2), 0.006), 4.5 + i * 0.066, low + 0.024, 3.4), RUST, 0.5, 0.5);
  d.beat = 'small';
  const back = r.z0 + 0.17, east = rim.x1 - 0.16;
  d.together(5.75, back, () => tools(add, 5.72, 0.2, back));
  d.together(6.1, -0.35, () => { // what nobody needed
    skull(add, 6.06, low, -0.3, -0.5, 0.15);
    skull(add, 5.8, low, -0.46, 0.5, 0.11);
    skull(add, 6.13, low + 0.19, -0.52, -0.2, 0.12);
    for (const [x, y, z, a, l, t] of [[5.95, 0.03, -0.08, 0.6, 0.34, 0], [6.18, 0.03, 0.02, 1.5, 0.3, 0], [5.98, 0.07, -0.56, 0.15, 0.4, 0.1], [6.2, 0.13, -0.32, 1.3, 0.3, 0.3]]) bone(add, x, low + y, z, a, l, t);
  });
  for (const z of [0.42, 0.8]) d.together(east, z, () => { // for guests who stay longer
    add(at(new THREE.TorusGeometry(0.05, 0.014, 6, 14), east + 0.02, 0.46, z, 0, Math.PI / 2), IRON, 0.4, 0.7);
    chain(add, east - 0.03, 0.42, z, 7, 0.038, [RUST, 0.5, 0.6]);
    add(at(new THREE.TorusGeometry(0.075, 0.022, 8, 18), east - 0.05, -0.2, z, Math.PI / 2 - 0.4), IRON, 0.35, 0.75);
  });
  d.together(6.1, 4.75, () => sack(add, 6.08, 0.5, 4.82));
  d.together(5.6, 4.95, () => sack(add, 5.62, 0.44, 4.92));
  d.together(2.45, 4.9, () => { skull(add, 2.52, low, 4.86, 0.5, 0.13); for (const [x, z, h] of [[2.36, 4.62, 0.2], [2.72, 4.98, 0.13], [2.4, 4.98, 0.28]]) candle(add, x, low, z, h); });
  d.together(6.15, 1.75, () => { for (const [x, z, h] of [[6.2, 1.62, 0.17], [6.14, 1.84, 0.27]]) candle(add, x, low, z, h); });
}

// ------------------------------------------------------------------ a close look
const NEAR = 1; // the layer that only the close-up draws
/** What is behind and below somebody on a hook, seen from close up. Origin on the floor below them. */
export function backdrop(side) {
  const [add, done] = kit();
  for (let row = 0; row < 7; row++) for (let i = 0; i < 9; i++) {
    const w = 0.62, x = (i - 4) * w + (row % 2) * 0.31, k = rnd(i + row * 9, 2);
    add(at(slab(w - 0.03, 0.4, 0.2, 0.04), x, 0.2 + row * 0.43, -1.15 + k * 0.05), ['#4a3a57', '#40324c', '#54425f', '#3a2c46'][Math.floor(k * 4)], 0.9);
  }
  add(at(slab(6, 0.1, 5, 0.02), 0, -0.05, 1.2), '#382a40', 0.7);
  add(at(stain(0, 0.5, 0.95, 2, 0.7), 0, 0.008, 0), WET, 0.1);
  for (const [x, y, l, w] of [[-0.95, 1.9, 0.9, 0.05], [-0.72, 1.6, 0.5, 0.035], [0.5, 2.1, 1.2, 0.06], [1.62, 1.75, 0.8, 0.05]]) { add(at(ball(1, 12, 9).scale(w * 2.4, w * 2.2, 0.02), x, y, -1.0), WET, 0.12); add(at(ball(1, 10, 8).scale(w * 0.7, l / 2, 0.02), x + 0.02, y - l / 2, -1.0), WET, 0.12); }
  chain(add, side * -0.98, 2.7, -0.75, 13);
  add(at(new THREE.TorusGeometry(0.1, 0.022, 8, 20, Math.PI * 1.4), side * -0.98, 1.62, -0.75, 0, 0.6), RUST, 0.5, 0.6);
  chain(add, side * 1.55, 2.7, -0.7, 9);
  add(at(new THREE.TorusGeometry(0.1, 0.022, 8, 20, Math.PI * 1.4), side * 1.55, 1.94, -0.7, 0, 0.3), RUST, 0.5, 0.6);
  tools(add, side * 1.05, 1.72, -1.03);
  skull(add, side * -0.92, 0, -0.7, side * 0.5, 0.17);
  for (const [x, z, h] of [[-0.68, -0.78, 0.2], [-1.12, -0.5, 0.3], [1.62, -0.6, 0.24]]) candle(add, side * x, 0, z, h);
  return merge([done(), hookPost(side).translate(side * 0.24, 0, -0.16)]);
}
/** How the close-up looks at somebody on a hook. face 0..1: go closer, up to the face. jerk: somebody pulls right now. */
export function hookShot(side, T, { face = 0, jerk = 0, calm = false }) {
  const k = ease(face), sway = calm ? 0 : 1;
  return {
    x: side * lerp(0.4, 0.02, k), y: lerp(1.1, 1.46, k) + Math.sin(T * 47) * 0.012 * jerk * sway, z: 0, turn: side * lerp(-0.06, -0.2, k) + Math.sin(T * 0.7) * 0.03 * sway, up: lerp(0.2, 0.05, k),
    far: lerp(5, 3.2, k) - jerk * 0.12 * sway, roll: side * lerp(-0.02, 0.09, k) + jerk * 0.012 * sway,
  };
}
/** Red, and it does not hold still while somebody works there. */
export function hookLight(side, T, { busy, calm, rich }) {
  const v = Math.sin(T * 23) * Math.sin(T * 7.3), flick = calm ? 1 : busy && v > 0.55 ? 0.3 : 0.86 + 0.14 * v;
  return { hemi: ['#9c90c8', rich ? 0.5 : 0.8], key: [rich ? '#ffd2b8' : '#ff9a86', (rich ? 1.15 : 1.5) * flick], rim: ['#ff1f3a', 3.4 * flick], lamp: ['#ff4a2c', 9 * flick], at: [side * 0.3, 2.35, 0.75], env: 0.16 };
}

/**
 * A round window that opens while a chef of this screen does something to a guest that everybody wants to see. It needs no picture of
 * its own: around the circle the depth buffer is filled up first, so whatever is drawn after that stays inside.
 */
export class Lens {
  constructor(scene, mat) {
    scene.traverse((o) => { if (o.isLight) o.layers.enable(NEAR); }); // the same number of lights as everywhere else, or all shaders would have to be built again
    this.n = this.who = -1;
    this.left = this.size = this.zoom = this.splat = 0;
    this.near = []; // everything it shows of the game itself
    this.rooms = {}; // what is behind it, one for each kind of work
    this.cam = new THREE.PerspectiveCamera(27, 1, 0.5, 20);
    this.cam.layers.set(NEAR);
    const only = (g, m, order) => { const o = new THREE.Mesh(g, m); o.layers.set(NEAR); o.frustumCulled = o.visible = false; o.renderOrder = order; scene.add(o); return o; };
    const flat = (z) => `varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, ${z}, 1.0); }`;
    this.hole = only(new THREE.RingGeometry(1, 1.5, 72), new THREE.ShaderMaterial({ colorWrite: false, depthFunc: THREE.AlwaysDepth, vertexShader: flat('-0.9999'), fragmentShader: 'varying vec2 vP; void main() { gl_FragColor = vec4(0.0); }' }), -20);
    this.room = (key, make) => (this.rooms[key] ??= only(make(), mat, 0)); // built the first time, better do that ahead
    this.glass = only(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uP: { value: 0 }, uT: { value: 0 }, uSplat: { value: 0 }, uGoo: { value: new THREE.Color() }, uSide: { value: 1 } },
      vertexShader: flat('0.0'),
      fragmentShader: `varying vec2 vP; uniform float uP, uT, uSplat, uSide; uniform vec3 uGoo;
        float h(float n) { return fract(sin(n * 78.233) * 43758.5453); }
        void main() {
          float r = length(vP), a = atan(vP.x, vP.y) / 6.28318; a += step(a, 0.0);
          if (r > 1.0) discard;
          vec4 c = vec4(0.02, 0.0, 0.015, smoothstep(0.42, 0.98, r) * 0.82);
          for (int i = 0; i < 9; i++) { // it splashes on the glass, and runs down
            float n = float(i) + 1.0, on = clamp((uSplat - float(i) * 0.1) * 12.0, 0.0, 1.0), s = (0.05 + 0.075 * h(n)) * on;
            if (on <= 0.0) continue;
            float w = h(n + 20.0) * 6.283, d = 0.5 + 0.36 * h(n + 40.0); vec2 q = vP - vec2(cos(w), sin(w) * 0.9) * d;
            float t = atan(q.y, q.x), e = length(q) - s * (0.86 + 0.13 * sin(t * 2.0 + n) + 0.1 * sin(t * 3.0 + n * 2.7) + 0.07 * sin(t * 7.0 + n * 5.1)), run = (0.12 + 0.3 * h(n + 60.0)) * clamp(uSplat * 1.6 - float(i) * 0.12, 0.0, 1.0);
            float b = max(abs(q.x) - s * 0.28 * (1.0 + q.y / max(run, 0.01) * 0.4), max(q.y, -q.y - run)); e = min(e, b);
            for (int j = 0; j < 3; j++) { float m = n * 7.0 + float(j), g = h(m) * 6.283; e = min(e, length(q - vec2(cos(g), sin(g)) * s * (1.35 + 0.7 * h(m + 3.0))) - s * (0.08 + 0.13 * h(m + 9.0))); }
            float k = smoothstep(0.012, -0.012, e);
            c = mix(c, vec4(uGoo * (0.75 + 1.3 * smoothstep(0.02, 0.0, abs(length(q - vec2(-0.3, 0.35) * s) - s * 0.35)) * step(0.0, s - length(q))), 0.93), k);
          }
          float ring = smoothstep(0.905, 0.92, r), dark = smoothstep(0.985, 0.995, r) + smoothstep(0.935, 0.92, r);
          vec3 rim = mix(vec3(0.05, 0.035, 0.07), uGoo * 2.4 + 0.05, step(a, uP));
          c = mix(c, vec4(mix(rim, vec3(0.01, 0.005, 0.015), clamp(dark, 0.0, 1.0)), 1.0), ring);
          gl_FragColor = c;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }), 50);
  }
  get on() { return this.size > 0.02; }
  /** At once, for a new level. */
  shut() { this.left = this.size = 0; this.show([]); }
  /** The things from the game that can be seen in it from now on, in front of the room `key`, whose floor is at `at`. */
  show(list, key = '', at = null) {
    for (const o of this.near) o.traverse((q) => q.layers.disable(NEAR));
    this.near = list.filter(Boolean);
    for (const o of this.near) o.traverse((q) => q.layers.enable(NEAR));
    for (const o of [this.hole, this.glass]) o.visible = !!this.near.length;
    for (const [k, o] of Object.entries(this.rooms)) {
      o.visible = !!this.near.length && k === key;
      if (o.visible) o.position.set(at.x, at.y, at.z);
    }
    if (at) this.at = at;
  }
  /** Look at (x, y, z), seen from the floor of the room, out of the direction `turn` and `up`, `far` away. */
  aim({ x, y, z, turn, up, far, roll = 0 }) {
    const { cam, at: o } = this;
    cam.position.set(o.x + x + Math.sin(turn) * Math.cos(up) * far, o.y + y + Math.sin(up) * far, o.z + z + Math.cos(turn) * Math.cos(up) * far);
    cam.lookAt(o.x + x, o.y + y, o.z + z);
    cam.rotateZ(roll);
    cam.updateMatrixWorld();
  }
  /**
   * Draw it into `target` (or on the screen), over what is there. x, y, r: where, in CSS pixels from the top left. The lights of the set
   * change for this one picture: `this.light` = { hemi, key, rim, lamp: [colour, strength], at: where the lamp is, env: reflections }.
   * `fx` are the particles, whose size depends on the camera.
   */
  draw({ renderer, scene, fx, dpr }, target, { x, y, r }, { hemi, key, rim, lamp }) {
    const size = r * (this.size + Math.sin(Math.min(this.size, 1) * Math.PI) * 0.12), d = Math.max(4, Math.round(size * 2 * dpr)), X = Math.round((x - size) * dpr), Y = Math.round((innerHeight - y - size) * dpr);
    const was = [hemi, key, rim, lamp].map((l) => [l, l.intensity, l.color.clone(), l.position.clone()]), { environmentIntensity: env } = scene, scale = fx.mat.uniforms.uScale, old = scale.value, auto = renderer.autoClear;
    const { light, at: o } = this;
    for (const [l, [c, k]] of [[hemi, light.hemi], [key, light.key], [rim, light.rim], [lamp, light.lamp]]) { l.color.set(c); l.intensity = k; }
    lamp.position.set(o.x + light.at[0], o.y + light.at[1], o.z + light.at[2]);
    scene.environmentIntensity = light.env;
    scale.value = d / Math.tan((this.cam.fov * Math.PI) / 360) / 2;
    renderer.autoClear = scene.matrixWorldAutoUpdate = false;
    if (target) {
      target.viewport.set(X, Y, d, d);
      target.scissor.set(X, Y, d, d);
      target.scissorTest = true;
      renderer.setRenderTarget(target);
    } else {
      renderer.setViewport(X / dpr, Y / dpr, d / dpr, d / dpr);
      renderer.setScissor(X / dpr, Y / dpr, d / dpr, d / dpr);
      renderer.setScissorTest(true);
    }
    renderer.clearDepth();
    renderer.render(scene, this.cam);
    if (target) {
      target.viewport.set(0, 0, target.width, target.height);
      target.scissor.set(0, 0, target.width, target.height);
      target.scissorTest = false;
    } else {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, innerWidth, innerHeight);
    }
    renderer.autoClear = auto;
    scene.matrixWorldAutoUpdate = true;
    scene.environmentIntensity = env;
    scale.value = old;
    for (const [l, i, c, p] of was) { l.intensity = i; l.color.copy(c); l.position.copy(p); }
  }
}
