// The mind reader of the night fair, and how she gets hold of what people have on their mind. rides.js says how a ride works.
// A horror picture made of toys: the top of a head comes off like that of a boiled egg, and somebody scoops out what is in there.
import * as THREE from 'three';
import { BOAR, COP, DEER, K, OCTO, P } from '../shared/sim.js';
import { GOO, boneOf, bounds, candle, eyes, fly, murk, skull } from './butcher.js';
import { kit } from './castle.js';
import { BODY_SCALE } from './puppet.js';
import { merge } from './surfaces.js';
import { at, ball, cyl, lathe, rnd, slab, tube } from './shapes.js';

const [VELVET, DEEP, NIGHT, GOLD, STEEL] = ['#7d42c8', '#4a2880', '#2a1a4c', '#ffc933', '#cfd8e6'];
const [BONE, FLESH, PINK, FOLD] = ['#f6ecd2', '#e2587f', '#ffa9bd', '#c94874'];
const IRIS = ['#a75f29', '#c9762e', '#e0567a', '#4563ba'];
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
/** 0 before a, 1 after b, soft in between. */
const ramp = (t, a, b) => ease(clamp((t - a) / (b - a)));
/** Jumps up at 0 and swings out, like everything soft that was hit. */
const wobble = (t, fast, slow) => (t < 0 ? 0 : Math.exp(-t * slow) * Math.sin(t * fast));

// When what happens, in seconds after the lever
const CUT = 0.5, ROUND = 1.86, OFF = 1.97, DIG = 2.42, LIFT = 2.66, SNAP = [2.78, 2.92, 3.06, 3.21, 3.36], AWAY = 3.46, SMILE = SNAP[4];
/** How far the saw has been around the head, 0 to 1. Slower in front, where everybody can see it. */
const around = (t) => { const k = clamp((t - CUT) / (ROUND - CUT)); return k + 0.09 * Math.sin(k * TAU); };
const FROM = -2.2; // it starts behind one ear. 0 is the front, a quarter turn is their left
const bearing = (t) => FROM + around(t) * TAU;
/** Fresh goo. Closer to the colour of the species than murk(), which turns orange into the red of blood. */
const sap = (sp) => murk(sp, 0.95).lerp(new THREE.Color(GOO[sp]), sp === OCTO ? 0.6 : 0.3);
/** The saw is in. */
const sawing = ({ t }) => ramp(t, CUT, CUT + 0.1) * (1 - ramp(t, ROUND - 0.05, ROUND + 0.05));
/** How many nerves have let go already. */
const snapped = (t) => SNAP.filter((s) => t >= s).length;

// ------------------------------------------------------------------ measuring a head
const N = 48; // directions in which it is measured
/** The head as pieces that hang together: the skull first, then ears, spots and whatever else there is. tris: where their triangles start in the index. */
function lumps(kind) {
  const id = boneOf(kind, 'Head'), { position: { array: v }, skinIndex: { array: s } } = kind.geo.attributes, ix = kind.geo.index.array, up = new Map(), out = new Map(), q = new THREE.Vector3();
  const key = (i) => [0, 1, 2].reduce((k, c) => k * 1e4 + Math.round((v[i * 3 + c] + 2) * 2e3), 0), find = (k) => { while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; };
  const mine = [];
  for (let i = 0; i < ix.length; i += 3) if (s[ix[i] * 4] === id) mine.push([i, [key(ix[i]), key(ix[i + 1]), key(ix[i + 2])]]);
  for (const [, k] of mine) { for (const p of k) if (!up.has(p)) up.set(p, p); up.set(find(k[0]), find(k[1])); up.set(find(k[1]), find(k[2])); }
  for (const [i, [k]] of mine) {
    const r = find(k), l = out.get(r) || out.set(r, { tris: [], box: new THREE.Box3() }).get(r);
    l.tris.push(i);
    for (let c = 0; c < 3; c++) l.box.expandByPoint(q.fromArray(v, ix[i + c] * 3));
  }
  const size = ({ box }) => { box.getSize(q); return q.x * q.y * q.z; };
  return [...out.values()].sort((a, b) => size(b) - size(a));
}
/** How far these triangles reach at height y, seen from (0, mid): a function of the direction. */
function slice(kind, tris, y, mid = 0) {
  const { array: v } = kind.geo.attributes.position, ix = kind.geo.index.array;
  let r = new Float32Array(N);
  for (const i of tris) {
    const hit = [];
    for (let k = 0; k < 3; k++) { const a = ix[i + k] * 3, b = ix[i + ((k + 1) % 3)] * 3, da = v[a + 1] - y, db = v[b + 1] - y; if (da * db < 0) hit.push([lerp(v[a], v[b], da / (da - db)), lerp(v[a + 2], v[b + 2], da / (da - db)) - mid]); }
    if (hit.length < 2) continue;
    const [[x0, z0], [x1, z1]] = hit, a = Math.atan2(x0, z0), turn = Math.atan2(x1, z1) - a, b = a + turn - Math.round(turn / TAU) * TAU;
    for (let n = Math.ceil((Math.min(a, b) / TAU) * N); n <= (Math.max(a, b) / TAU) * N; n++) {
      const w = (n / N) * TAU, s = Math.sin(w), c = Math.cos(w), d = (x1 - x0) * c - (z1 - z0) * s, u = d ? (z0 * s - x0 * c) / d : 0;
      r[(n + N * 2) % N] = Math.max(r[(n + N * 2) % N], (x0 + u * (x1 - x0)) * s + (z0 + u * (z1 - z0)) * c);
    }
  }
  for (let pass = 0; pass < 2; pass++) r = r.map((q, i) => { const l = [r[(i + N - 1) % N], q, q, r[(i + 1) % N]].filter(Boolean); return l.length ? l.reduce((m, p) => m + p, 0) / l.length : 0; });
  return (a) => { const q = (((a / TAU) % 1) + 1) % 1 * N, i = Math.floor(q); return lerp(r[i % N], r[(i + 1) % N], q - i); };
}
/** The whole character once more, but with a lid: the top of the skull, and whatever sits on it, moves with the hat from now on. `gone`: pieces that nobody needs any more. `hatless`: without the hat itself. */
function sawn(kind, all, y, gone, hatless = false) {
  const { attributes: A, index: { array: ix } } = kind.geo, names = Object.keys(A), size = names.map((n) => A[n].itemSize), data = names.map((n) => Array.from(A[n].array)), pos = data[names.indexOf('position')];
  const head = boneOf(kind, 'Head'), top = boneOf(kind, 'Top'), tie = names.indexOf('skinIndex'), known = new Map(), out = [];
  let count = A.position.count;
  const point = (key, i, j, q, up) => {
    if (!known.has(key)) {
      data.forEach((d, k) => { for (let c = 0; c < size[k]; c++) d.push(k !== tie ? lerp(d[i * size[k] + c], d[j * size[k] + c], q) : c ? 0 : up ? top : head); });
      known.set(key, count++);
    }
    return known.get(key);
  };
  const lid = (i) => point(i, i, i, 0, true), edge = (i, j, up) => (i > j ? edge(j, i, up) : point(`${i} ${j} ${up}`, i, j, (y - pos[i * 3 + 1]) / (pos[j * 3 + 1] - pos[i * 3 + 1]), up));
  for (let i = 0; i < ix.length; i += 3) { const b = A.skinIndex.array[ix[i] * 4]; if (b !== head && !(hatless && b === top)) out.push(ix[i], ix[i + 1], ix[i + 2]); }
  all.forEach((l, n) => {
    if (gone.includes(l)) return;
    const above = (l.box.min.y + l.box.max.y) / 2 > y;
    for (const i of l.tris) {
      const p = [ix[i], ix[i + 1], ix[i + 2]], d = p.map((q) => pos[q * 3 + 1] - y);
      if (n || d.every((q) => q <= 0) || d.every((q) => q >= 0)) { out.push(...((n ? above : d.some((q) => q > 0)) ? p.map(lid) : p)); continue; }
      for (const up of [true, false]) { // the skull is cut, everything else stays in one piece
        const poly = [];
        p.forEach((q, k) => { const r = (k + 1) % 3; if (up ? d[k] >= 0 : d[k] <= 0) poly.push(up ? lid(q) : q); if (d[k] * d[r] < 0) poly.push(edge(q, p[r], up)); });
        for (let k = 2; k < poly.length; k++) out.push(poly[0], poly[k - 1], poly[k]);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  names.forEach((n, k) => g.setAttribute(n, new THREE.BufferAttribute(new A[n].array.constructor(data[k]), size[k], A[n].normalized)));
  g.setIndex(out);
  return g;
}

// ------------------------------------------------------------------ shapes that fit around a head
const paintable = (pos, col, ix, nor = null) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(ix);
  if (!nor) g.computeVertexNormals();
  return g;
};
/** A surface in rings: rows of [how far out, how high, colour], from the outside to the middle as seen from above, or the other way round if it is seen from below. */
function rings(reach, mid, rows, below = false) {
  const pos = [], col = [], ix = [], c = new THREE.Color();
  rows.forEach(([k, y, colour]) => { c.set(colour); for (let i = 0; i <= N; i++) { const a = (i / N) * TAU, r = reach(a, k); pos.push(Math.sin(a) * r, y, mid + Math.cos(a) * r); col.push(c.r, c.g, c.b); } });
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, d = a + N + 1; if (below) ix.push(a, d + 1, b, a, d, d + 1); else ix.push(a, b, d + 1, a, d + 1, d); }
  return paintable(pos, col, ix);
}
/** A bar bent around the head at height y, from direction a0 to a1. w, h: half as thick and half as high as it is. */
function hoop(reach, mid, y, w, h, a0 = 0, a1 = TAU, n = 72, sides = 8) {
  const pos = [], nor = [], ix = [], v = new THREE.Vector3();
  for (let i = 0; i <= n; i++) for (let s = 0; s <= sides; s++) {
    const a = lerp(a0, a1, i / n), b = (s / sides) * TAU, r = reach(a) + w * Math.cos(b);
    pos.push(Math.sin(a) * r, y + h * Math.sin(b), mid + Math.cos(a) * r);
    v.set((Math.sin(a) * Math.cos(b)) / w, Math.sin(b) / h, (Math.cos(a) * Math.cos(b)) / w).normalize();
    nor.push(v.x, v.y, v.z);
    if (i < n && s < sides) { const p = i * (sides + 1) + s, q = p + sides + 1; ix.push(p, q, q + 1, p, q + 1, p + 1); }
  }
  return paintable(pos, null, ix, nor);
}
/** Something flat that is stuck on the outside, turned by `tilt`. reach(a, y): how far out it lies there. */
function sticker(reach, mid, a0, y0, len, wide, tilt, lift, colours) {
  const pos = [], col = [], ix = [], [U, V] = [16, 6], c = new THREE.Color();
  for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
    const u = (i / U) * 2 - 1, v = (j / V) * 2 - 1, x = (u * len) / 2, y = ((v * wide) / 2) * Math.sqrt(1 - Math.max(0, (Math.abs(u) - 0.78) / 0.22) ** 2.4 * 0.98);
    const h = y0 + x * Math.sin(tilt) + y * Math.cos(tilt), a = a0 + (x * Math.cos(tilt) - y * Math.sin(tilt)) / reach(a0, y0), r = reach(a, h) + lift * (i % U && j % V ? 1 : 0.2);
    pos.push(Math.sin(a) * r, h, mid + Math.cos(a) * r);
    c.set(colours[i % U && j % V ? 0 : 1]);
    col.push(c.r, c.g, c.b);
    if (i < U && j < V) { const p = i * (V + 1) + j, q = p + V + 1; ix.push(p, q, q + 1, p, q + 1, p + 1); }
  }
  return paintable(pos, col, ix);
}
/** Two halves full of folds: ridges between the zero lines of a few waves that run in all directions. The skull is cut at y = 0, everything else goes from -1 to 1. */
function brain(n = 96, m = 58, [light, dark] = [PINK, FOLD], fine = 9.5, seed = 0) {
  const waves = Array.from({ length: 16 }, (_, i) => { const z = rnd(i, seed + 1) * 2 - 1, a = rnd(i, seed + 2) * TAU, r = Math.sqrt(1 - z * z) * fine; return [Math.cos(a) * r, z * fine, Math.sin(a) * r, rnd(i, seed + 3) * TAU]; });
  const pos = [], col = [], ix = [], c = new THREE.Color(), hi = new THREE.Color(light), lo = new THREE.Color(dark);
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU, b = (j / m) * Math.PI, x = Math.sin(a) * Math.sin(b), y = Math.cos(b), z = Math.cos(a) * Math.sin(b);
    const g = waves.reduce((s, [p, q, r, f]) => s + Math.cos(p * x + q * y + r * z + f), 0) / 2.8, ridge = ease(clamp(Math.abs(g) / 0.5)), gap = Math.exp(-((x / 0.075) ** 2)) * clamp(y * 2 + 1.1);
    const h = 1 - 0.1 * (1 - ridge) - 0.24 * gap;
    pos.push(x * h * (1 - 0.1 * z), y * h * (y > 0 ? 1 : 0.5), z * h);
    c.copy(lo).lerp(hi, clamp(ridge * (1 - gap * 0.9) * (0.86 + 0.14 * Math.sin(g * 3))));
    col.push(c.r, c.g, c.b);
    if (i < n && j < m) { const p = j * (n + 1) + i, q = p + n + 1; ix.push(p, q, q + 1, p, q + 1, p + 1); }
  }
  const g = paintable(pos, col, ix), { array: v } = g.attributes.normal;
  for (let j = 0; j <= m; j++) for (let c = 0; c < 3; c++) { const p = j * (n + 1) * 3 + c, q = p + n * 3, k = (v[p] + v[q]) / 2; v[p] = v[q] = k; } // no seam
  return g;
}

// ------------------------------------------------------------------ what is done to a head
/** An eye as a real ball: the white of it with a dark rim, what looks around in it, and a lid that can fall. The middle of the ball is the origin. */
function eyeball(r, sp, skin) {
  const white = kit(), iris = kit(), lid = kit(), dome = (k, to, phi = TAU) => new THREE.SphereGeometry(r * k, 26, 12, 0, phi, 0, to), front = (g) => g.rotateX(Math.PI / 2), c = new THREE.Color(IRIS[sp] ?? IRIS[1]);
  white[0](front(dome(1, Math.PI * 0.56)), '#fffcf4', 0.1, 0, 0.07);
  white[0](at(new THREE.TorusGeometry(r * 0.985, r * 0.075, 7, 30), 0, 0, -r * 0.12), '#241019', 0.4);
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.35, p = (k, q) => [Math.cos(a + q) * Math.sin(k) * r, Math.sin(a + q) * Math.sin(k) * r, Math.cos(k) * r]; white[0](tube([p(1.45, 0), p(1.2, 0.12), p(1.0, -0.08), p(0.82, 0.06)], r * 0.022, { n: 7, sides: 4 }), '#e0506a', 0.3); }
  iris[0](front(dome(1.012, 0.6)), c.clone().multiplyScalar(0.28), 0.1);
  iris[0](front(dome(1.02, 0.5)), c, 0.1, 0, 0.1);
  iris[0](front(dome(1.03, 0.3)), '#12070c', 0.08);
  iris[0](at(ball(r * 0.13, 9, 7), -r * 0.27, r * 0.33, r * 0.93), '#ffffff', 0.1, 0, 0.9);
  iris[0](at(ball(r * 0.065, 7, 5), r * 0.2, -r * 0.24, r * 0.99), '#ffffff', 0.1, 0, 0.6);
  lid[0](dome(1.085, Math.PI / 2, Math.PI), skin, 0.55);
  lid[0](new THREE.TorusGeometry(r * 1.085, r * 0.05, 6, 24, Math.PI).rotateX(Math.PI / 2), '#241019', 0.5);
  return { white: white[1](), iris: iris[1](), lid: lid[1]() };
}
/** So happy, and nobody knows why: a mouth that hangs wide open, bent around the front of the head. w: half as wide, top: the middle of the upper lip, high: how far up the corners go, z(x): its surface. */
function grin(w, top, high, z, skin) {
  const [add, done] = kit(), deep = w * 0.78, upper = (u) => top + high * u * u, lower = (u) => upper(u) - deep * Math.max(0, 1 - u * u) ** 0.62, on = (u, y, lift = 0) => [u * w, y, z(u * w) - 0.2 * (upper(u) - y) + lift], c = new THREE.Color(), dark = new THREE.Color('#7d1a38');
  const pos = [], col = [], ix = [], [U, V] = [24, 6];
  for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
    const u = (i / U) * 2 - 1, k = j / V;
    pos.push(...on(u, lerp(upper(u), lower(u), k), -0.022 * Math.sin(k * Math.PI)));
    c.set('#24050f').lerp(dark, k * k);
    col.push(c.r, c.g, c.b);
    if (i < U && j < V) { const p = i * (V + 1) + j, q = p + V + 1; ix.push(p, p + 1, q + 1, p, q + 1, q); }
  }
  add(paintable(pos, col, ix), '#ffffff', 0.25);
  const rim = [...Array.from({ length: 13 }, (_, i) => { const u = i / 6 - 1; return on(u, upper(u)); }), ...Array.from({ length: 13 }, (_, i) => { const u = Math.cos(((i + 0.7) / 14.4) * Math.PI); return on(u, lower(u)); })];
  add(tube(rim, 0.0145, { n: 90, sides: 8, closed: true }), skin.clone().multiplyScalar(0.78), 0.4); // lips
  const chin = rim.slice(12).concat([rim[0]]), back = chin.map(([x, y, q], i) => [x * 0.86, y + 0.02 * Math.sin((i / (chin.length - 1)) * Math.PI), q - 0.12]), p2 = [], i2 = [];
  chin.forEach((p, i) => { p2.push(...p, ...back[i]); if (i) { const q = i * 2; i2.push(q - 2, q, q + 1, q - 2, q + 1, q - 1); } });
  add(paintable(p2, null, i2), skin, 0.55); // a jaw that dropped
  for (const s of [-1, 1]) {
    const [x, y, q] = on(s * 0.165, upper(0.165));
    add(at(slab(w * 0.29, w * 0.3, 0.02, 0.008), x, y - w * 0.15, q - 0.004), '#fffbea', 0.25, 0, 0.08);
    const [a, b, d] = on(s * 1.04, upper(1));
    add(at(ball(1, 12, 9).scale(w * 0.17, w * 0.15, 0.03), a + s * w * 0.07, b + w * 0.05, d - 0.016), '#ff7f93', 0.6);
  }
  return done();
}
/** Far out of the mouth. Origin where it leaves it. */
function tongue(w) {
  const [add, done] = kit(), pts = [[0, 0.01, -0.02], [0, 0, 0.03], [0.004, -w * 0.4, 0.045], [0.012, -w * 0.85, 0.036]], r = w * 0.24;
  add(tube(pts, r, { n: 16, sides: 10 }).scale(1, 1, 0.6), '#f0608c', 0.16);
  add(at(ball(r, 12, 8).scale(1, 0.9, 0.6), 0.012, -w * 0.85, 0.0216), '#f0608c', 0.16);
  add(tube(pts.map(([x, y, z]) => [x, y, z * 0.6 + r * 0.56]), r * 0.16, { n: 12, sides: 5 }), '#b03365', 0.3);
  return done();
}

const cache = new Map();
/** Everything that all victims of one kind share, in the space of the head bone. */
function prepare(kind, sp) {
  tools(); // now, not when somebody pulls the lever
  if (!cache.has(sp)) cache.set(sp, study(kind, sp));
  return cache.get(sp);
}
/** The same head without a face: `rest` is what the beauty booth has left of it, see facial.js. Antlers stay, everybody else wears a towel. */
function faceless(kind, sp, rest) {
  const g = prepare(kind, sp), bare = { ...kind, geo: rest };
  return g.bare ??= sawn(bare, lumps(bare), kind.bones[boneOf(kind, 'Head')].p.y + g.cut, [], sp !== DEER);
}
function study(kind, sp) {
  const H = kind.bones[boneOf(kind, 'Head')].p, T = kind.bones[boneOf(kind, 'Top')].p.clone().sub(H), all = lumps(kind), [{ tris, box }] = all, e = eyes(kind), peak = box.max.y - H.y;
  const cut = Math.min(bounds(kind, 'Eyes', 'Head').max.y + 0.006, peak - 0.105), first = slice(kind, tris, H.y + cut), mid = (first(0) - first(Math.PI)) / 2, reach = slice(kind, tris, H.y + cut, mid);
  // Down the sides of the head, and up over whatever they wear
  const { skinIndex: { array: s }, color } = kind.geo.attributes, ix = kind.geo.index.array, hats = kind.bones.map((b, i) => { while (i >= 0 && kind.bones[i].name !== 'Top') i = kind.bones[i].up; return i >= 0; }), hat = [];
  for (let i = 0; i < ix.length; i += 3) if (hats[s[ix[i] * 4]]) hat.push(i);
  const low = Array.from({ length: 10 }, (_, i) => slice(kind, tris, H.y + cut - 0.002 - i * 0.03, mid)), over = [0.004, 0.035, 0.07].map((y) => slice(kind, [...tris, ...hat], H.y + cut + y, mid));
  const wall = (a, y) => { const q = clamp((cut - y) / 0.03, 0, 8.99), i = Math.floor(q); return lerp(low[i](a), low[i + 1](a), q - i); };
  const outside = (a, y) => { if (y <= cut) return wall(a, y); const q = clamp((y - cut) / 0.035, 0, 1.99), i = Math.floor(q); return lerp(over[i](a), over[i + 1](a), q - i); };
  let crown = peak; // the highest point over the middle
  const { array: v } = kind.geo.attributes.position;
  for (const i of hat) {
    const [a, b, c] = [0, 1, 2].map((k) => ix[i + k] * 3), z = mid + H.z, d = (v[b + 2] - v[c + 2]) * (v[a] - v[c]) + (v[c] - v[b]) * (v[a + 2] - v[c + 2]), p = ((v[b + 2] - v[c + 2]) * (0 - v[c]) + (v[c] - v[b]) * (z - v[c + 2])) / d, q = ((v[c + 2] - v[a + 2]) * (0 - v[c]) + (v[a] - v[c]) * (z - v[c + 2])) / d;
    if (d && p >= 0 && q >= 0 && p + q <= 1) crown = Math.max(crown, p * v[a + 1] + q * v[b + 1] + (1 - p - q) * v[c + 1] - H.y);
  }
  const skin = new THREE.Color(0, 0, 0); // of the skull, on average
  for (const i of tris) skin.add(new THREE.Color().fromBufferAttribute(color, ix[i]));
  skin.multiplyScalar(1 / tris.length);

  const plain = (g) => { // no shadow of it stays on the skin either
    const { position: p, color: c, skinIndex: s } = g.attributes, id = boneOf(kind, 'Head'), tone = new THREE.Color(), around = new THREE.Color(0, 0, 0), mine = [];
    let n = 0;
    for (const i of new Set(tris.flatMap((i) => [ix[i], ix[i + 1], ix[i + 2]]))) {
      if (s.getX(i) !== id || p.getZ(i) < H.z) continue;
      const d = Math.hypot(p.getX(i) / (lips.max.x + 0.07), (p.getY(i) - H.y - m.y - 0.01) / ((lips.max.y - lips.min.y) / 2 + 0.06));
      if (d < 1) mine.push([i, d]); else if (d < 1.35) { around.add(tone.fromBufferAttribute(c, i)); n++; }
    }
    around.multiplyScalar(1 / Math.max(1, n));
    for (const [i, d] of mine) { tone.fromBufferAttribute(c, i).lerp(around, 0.9 * ramp(1 - d, 0, 0.35)); c.setXYZ(i, tone.r, tone.g, tone.b); }
    return g;
  };
  const goo = sap(sp), thick = (a) => 1 - 0.13 * ramp(Math.cos(a), 0.1, 0.9), way = (a, k) => reach(a) * (k > 0.9 ? k : k * thick(a)); // more bone in front, the eyes are right behind it
  const put = (f) => { const [add, done] = kit(); f(add); return done(); };
  /** The edge of the skull and the bowl inside. */
  const hole = (add) => {
    add(rings(way, mid, [[1.02, cut - 0.016, '#c23d68'], [1.018, cut - 0.002, FLESH], [0.985, cut + 0.004, FLESH], [0.975, cut + 0.009, BONE], [0.905, cut + 0.009, BONE], [0.885, cut - 0.004, '#ecd3ae'], [0.875, cut - 0.03, '#d98a92']]), '#ffffff', 0.42);
    add(rings(way, mid, [[0.876, cut - 0.028, '#d04a74'], [0.84, cut - 0.06, '#8e2352'], [0.74, cut - 0.105, '#5a153f'], [0.55, cut - 0.14, '#3a0c2c'], [0.3, cut - 0.158, '#2a0821'], [0.001, cut - 0.162, '#22061b']]), '#ffffff', 0.1);
    add(at(cyl(0.105, 0.105, 0.004, 26), 0, cut - 0.146, mid), goo, 0.05, 0, 0.14);
    add(at(cyl(0.026, 0.036, 0.05, 12), 0, cut - 0.128, mid - 0.02), '#ffc4b4', 0.2);
  };
  const B = 0.94 * 0.875, X = ((reach(TAU / 4) + reach(-TAU / 4)) / 2) * B, Z = ((reach(0) * 0.88 + reach(Math.PI)) / 2) * B, room = peak - cut, size = [X, clamp(room * 1.35, 0.19, 0.25), Z];
  const er = e.r * 1.14, eye = eyeball(er, sp, skin), sunk = Math.max(0, e.y + er - cut + 0.01), place = (s) => [s * e.x, e.y - sunk, e.z - er * 0.3];
  // The mouth: as wide as there is room below the eyes, and always in front of the chin
  const lips = bounds(kind, 'Open', 'Head'), m = lips.getCenter(new THREE.Vector3()), w = clamp(e.x * 1.32, 0.14, 0.2), under = e.y - sunk - er - 0.004, high = Math.min(w * 0.5, 0.085), top = Math.min(lips.max.y - 0.004, under - high), brink = slice(kind, tris, H.y + top + high * 0.8);
  let far = 0; // where the skull is at the corners of the mouth
  for (let a = 1.5; a > 0; a -= 0.02) if (Math.sin(a) * brink(a) >= w * 0.98) far = Math.cos(a) * brink(a);
  const near = Math.max(lips.max.z, brink(0)) + 0.012, bend = Math.max(0.6, (near - far - 0.012) / (w * w));
  const q = new THREE.Vector3(), shut = all.slice(1).filter(({ box }) => { const { x, y } = box.getCenter(q).sub(H); box.getSize(q); return Math.abs(x) < lips.max.x && y > lips.min.y && y < lips.max.y + 0.02 && q.y < 0.12 && q.z < 0.08; }); // the closed mouth. It will never be closed again
  const smile = grin(w, top, high, (x) => near - bend * x * x, skin), lick = tongue(w), side = 0.36 * w, lickAt = [side, top - w * 0.5, near - bend * side * side - 0.012];
  const lens = (s) => at(eye.white.clone(), ...place(s), 0, s * e.turn * 0.8);
  /** What they walk around with later: the lid was put back on, more or less. */
  const mended = (add) => {
    add(hoop((a) => wall(a, cut - 0.006), mid, cut - 0.008, 0.008, 0.009), goo, 0.1, 0, 0.1);
    for (const a of [-0.62, -0.2, 0.24, 1.75, 2.3, -2.5]) { const p = (y, l) => { const r = outside(a, y) + l; return [Math.sin(a) * r, y, mid + Math.cos(a) * r]; }; add(tube([p(cut - 0.036, 0), p(cut - 0.034, 0.014), p(cut, 0.02), p(cut + 0.034, 0.014), p(cut + 0.036, 0)], 0.0065, { n: 14, sides: 6 }), STEEL, 0.22, 0.85); }
    const far = (a, y) => Math.max(outside(a, y), outside(a - 0.14, y), outside(a + 0.14, y), outside(a, y + 0.02));
    for (const [tilt, l] of [[-0.75, 0.012], [0.65, 0.018]]) { add(sticker(far, mid, 0.78, cut + 0.012, 0.25, 0.082, tilt, l, ['#ffd9b0', '#c98d6a']), '#ffffff', 0.7); add(sticker(far, mid, 0.78, cut + 0.012, 0.085, 0.062, tilt, l + 0.005, ['#fff6e6', '#e8c8a4']), '#ffffff', 0.8); }
  };
  return {
    cut, mid, reach, wall, crown, size, e, place, m, w, eye, smile, lick, lickAt, goo, brow: bounds(kind, 'BrowL', 'Head').getCenter(new THREE.Vector3()).y,
    geo: plain(sawn(kind, all, H.y + cut, shut)),
    under: put((add) => add(rings((a, k) => reach(a) * k, mid, [[1.0, cut - 0.001, FLESH], [0.985, cut - 0.004, BONE], [0.9, cut - 0.004, BONE], [0.86, cut + 0.012, '#d98a92'], [0.72, cut + room * 0.4, '#c04a75'], [0.4, cut + room * 0.62, '#96305f'], [0.001, cut + room * 0.68, '#7c234f']], true).translate(-T.x, -T.y, -T.z), '#ffffff', 0.2)),
    groove: put((add) => add(hoop((a) => reach(a) + 0.001, mid, cut, 0.009, 0.0085, FROM, FROM + TAU, 96, 6), goo, 0.07, 0, 0.12)),
    drips: put((add) => { // from the edge down, as far as the brows allow
      for (const [a, len, r] of [[-1.42, 0.17, 0.011], [-0.98, 0.1, 0.009], [-0.05, 0.13, 0.012], [0.34, 0.05, 0.009], [1.02, 0.14, 0.011], [1.5, 0.21, 0.012], [2.3, 0.15, 0.011], [-2.2, 0.19, 0.012], [3.0, 0.12, 0.01]]) {
        const p = (d) => { const q = wall(a, cut - d) + 0.004; return [Math.sin(a) * q, -d, mid + Math.cos(a) * q]; };
        add(tube([p(0), p(len * 0.35), p(len * 0.7), p(len)], r, { n: 12, sides: 7 }), goo, 0.07, 0, 0.12);
        add(at(ball(1, 10, 8).scale(r * 1.7, r * 2.5, r * 1.6), ...p(len)), goo, 0.07, 0, 0.12);
      }
    }),
    // Two halves of a steel ring with a hinge behind the head: their right one, their left one
    band: [-1, 1].map((s) => put((add) => {
      const back = mid - reach(Math.PI) - 0.02, y = cut - 0.047;
      add(hoop((a) => wall(a, y) + 0.018, mid, y, 0.009, 0.026, s > 0 ? 0.02 : -Math.PI, s > 0 ? Math.PI : -0.02, 40, 10).translate(0, 0, -back), STEEL, 0.18, 0.9);
      add(at(cyl(0.02, 0.02, 0.07, 10), 0, y, 0), GOLD, 0.25, 0.85);
      if (s > 0) add(at(slab(0.05, 0.062, 0.03, 0.012), 0, y, mid + wall(0, y) + 0.022 - back), GOLD, 0.25, 0.85);
    })),
    hinge: [0, 0, mid - reach(Math.PI) - 0.02],
    screws: [-1.22, 1.22].map((a) => { const y = cut - 0.047, r = wall(a, y) + 0.03; return { p: new THREE.Vector3(Math.sin(a) * r, y, mid + Math.cos(a) * r), a }; }),
    brain: thinker(sp),
    mend: put(mended), shell: put(hole),
    alive: put((add) => { hole(add); for (const s of [1, -1]) add(lens(s), '#ffffff', 0.1, 0, 0.07); add(smile.clone(), '#ffffff', 0.3); }),
  };
}

/** A brain as each kind has it, in units of half its size, and what they always had on their mind. sp: null for one like any other. */
function thinker(sp = null, n = 96, m = 58, tones = [PINK, FOLD], rough = 0.17) {
  const [add, done] = kit(), aim = (g, x, y, z) => g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(x, y, z).normalize())).translate(x, y, z), wet = ['#ffffff', rough];
  if (sp === OCTO) { // one for the head, and one for every arm
    add(brain(80, 48, ['#ffb0cf', '#a8447f'], 8, 3).scale(0.8, 0.9, 0.8).translate(0, 0.08, 0), ...wet);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; add(brain(26, 16, ['#ffc0da', '#a8447f'], 5, i + 5).scale(0.3, 0.36, 0.3).rotateY(a).translate(Math.sin(a) * 0.78, -0.02 + 0.12 * (i % 2), Math.cos(a) * 0.78), ...wet); }
    return done();
  }
  add(brain(n, m, tones), ...wet);
  for (let i = 0; i < 4; i++) add(at(ball(1, 16, 8).scale(0.36 - i * 0.05, 0.085, 0.27 - i * 0.04), 0, -0.2 - i * 0.12, -0.7 + i * 0.03), i % 2 ? tones[1] : tones[0], rough); // the small one below, in layers
  add(tube([[0, -0.3, -0.35], [0, -0.55, -0.32], [0.02, -0.72, -0.4]], 0.13, { n: 8, sides: 9 }), '#ffd2c2', rough);
  if (sp === COP) { // a donut left its mark
    add(aim(new THREE.TorusGeometry(0.27, 0.13, 10, 26), 0.46, 0.7, 0.42), '#e2a45c', 0.6);
    add(aim(new THREE.TorusGeometry(0.27, 0.132, 10, 26).scale(1, 1, 0.8).translate(0, 0, 0.035), 0.46, 0.7, 0.42), '#ff7fc0', 0.15);
    for (let i = 0; i < 9; i++) add(aim(at(slab(0.07, 0.025, 0.025, 0.01), Math.cos(i * 0.7) * 0.27, Math.sin(i * 0.7) * 0.27, 0.145, 0, 0, i * 1.9), 0.46, 0.7, 0.42), ['#ffd23f', '#7fe6dc', '#ffffff'][i % 3], 0.4);
  }
  if (sp === BOAR) { // an acorn
    add(aim(ball(1, 14, 10).scale(0.13, 0.13, 0.17).translate(0, 0, 0.1), 0.42, 0.78, 0.34), '#c98a3c', 0.3);
    add(aim(ball(1, 14, 10).scale(0.155, 0.155, 0.085).translate(0, 0, 0.18), 0.42, 0.78, 0.34), '#7a4a2b', 0.8);
    add(aim(cyl(0.02, 0.025, 0.1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.3), 0.42, 0.78, 0.34), '#7a4a2b', 0.8);
  }
  if (sp === DEER) { // a daisy
    add(aim(cyl(0.02, 0.025, 0.24, 6).rotateX(Math.PI / 2).translate(0, 0, 0.06), 0.4, 0.8, 0.36), '#58b04a', 0.6);
    for (let i = 0; i < 9; i++) add(aim(at(ball(1, 9, 6).scale(0.09, 0.042, 0.016), 0.105, 0, 0).rotateZ(i * 0.698).translate(0, 0, 0.19), 0.4, 0.8, 0.36), '#ffffff', 0.6);
    add(aim(ball(1, 10, 8).scale(0.06, 0.06, 0.04).translate(0, 0, 0.195), 0.4, 0.8, 0.36), '#ffc933', 0.6);
  }
  return done();
}

// ------------------------------------------------------------------ what comes out of the star
let made = null;
/** Everything she works with, built once. Whatever turns around the head has its outside at +z. */
const tools = () => made ??= Object.fromEntries(Object.entries({
  shaft(add) { add(at(cyl(0.026, 0.026, 1, 12), 0, 0.5, 0), STEEL, 0.16, 0.92); },
  plunger(add) { // the crown of the head is where it stands
    add(lathe([[0.15, 0], [0.158, 0.018], [0.146, 0.062], [0.112, 0.105], [0.066, 0.132], [0.046, 0.15], [0.046, 0.2], [0.001, 0.2]], 30), '#e0384f', 0.3);
    add(at(new THREE.TorusGeometry(0.152, 0.014, 8, 34), 0, 0.012, 0, Math.PI / 2), '#a81f3c', 0.35);
    add(at(cyl(0.056, 0.056, 0.04, 16), 0, 0.2, 0), GOLD, 0.25, 0.85);
  },
  arm(add) {
    const gold = [GOLD, 0.25, 0.85];
    add(at(cyl(0.062, 0.062, 0.1, 18), 0, 0.64, 0), ...gold);
    add(at(slab(0.05, 0.05, 0.56, 0.02), 0, 0.64, 0.24), ...gold);
    add(at(ball(0.05, 14, 10), 0, 0.64, 0.52), ...gold);
    add(at(ball(0.062, 14, 10), 0, 0.64, -0.13), STEEL, 0.16, 0.92);
    add(at(cyl(0.021, 0.021, 0.5, 10), 0, 0.39, 0.52), STEEL, 0.16, 0.92);
    add(at(cyl(0.062, 0.07, 0.15, 18), 0, 0.12, 0.52), VELVET, 0.35);
    for (const y of [0.05, 0.19]) add(at(new THREE.TorusGeometry(0.066, 0.012, 7, 22), 0, y, 0.52, Math.PI / 2), ...gold);
  },
  guard(add) { // carries the blade
    add(at(cyl(0.022, 0.022, 0.1, 10), 0, 0.04, 0), STEEL, 0.16, 0.92);
    add(at(cyl(0.05, 0.062, 0.03, 20), 0, 0.045, 0), GOLD, 0.25, 0.85);
    add(at(new THREE.TorusGeometry(0.182, 0.012, 7, 26, Math.PI * 0.8).rotateZ(-Math.PI * 0.4).rotateX(-Math.PI / 2), 0, 0.03, 0), GOLD, 0.25, 0.85);
    for (const s of [-1, 0, 1]) add(at(slab(0.016, 0.014, 0.15, 0.005).translate(0, 0, 0.105), 0, 0.035, 0, 0, s * 0.9), GOLD, 0.25, 0.85);
  },
  blade(add) {
    const s = new THREE.Shape(), n = 24;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = a + TAU / n / 1.5; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.142, Math.sin(a) * 0.142); s.lineTo(Math.cos(b) * 0.172, Math.sin(b) * 0.172); }
    add(new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 0.005, 0), '#eef4fb', 0.16, 0.9, 0.1);
    add(at(cyl(0.03, 0.03, 0.034, 12), 0, 0, 0), '#e0384f', 0.3);
    for (let i = 0; i < 3; i++) add(at(cyl(0.018, 0.018, 0.016, 10), Math.cos(i * 2.09) * 0.09, 0, Math.sin(i * 2.09) * 0.09), '#5a5570', 0.6);
    add(at(new THREE.TorusGeometry(0.055, 0.006, 6, 22), 0, 0.006, 0, Math.PI / 2), '#e0384f', 0.3);
  },
  scoop(add) { // for ice cream, its handle points to +x
    add(lathe([[0.001, -0.25], [0.1, -0.23], [0.185, -0.17], [0.235, -0.09], [0.252, 0], [0.24, 0.006], [0.234, 0], [0.218, -0.085], [0.172, -0.155], [0.09, -0.212], [0.001, -0.23]], 36), '#e6ecf5', 0.14, 0.92);
    add(tube([[0.23, -0.05, 0], [0.33, -0.01, 0], [0.45, 0.05, 0]], 0.024, { n: 10, sides: 9 }), '#e6ecf5', 0.14, 0.92);
    add(at(cyl(0.042, 0.036, 0.26, 14), 0.56, 0.106, 0, 0, 0, -1.1), '#31c9bb', 0.35);
    for (const x of [0.452, 0.668]) add(at(cyl(0.045, 0.045, 0.026, 14), x, 0.106 + (x - 0.56) * 0.51, 0, 0, 0, -1.1), GOLD, 0.25, 0.85);
  },
  rod(add) { add(at(cyl(0.018, 0.018, 1, 9), 0, 0.5, 0), STEEL, 0.16, 0.92); },
  screw(add) { // turns about z, its point is at the origin
    add(at(cyl(0.014, 0.014, 0.1, 9), 0, 0, 0.05, Math.PI / 2), STEEL, 0.16, 0.92);
    for (let i = 0; i < 4; i++) add(at(new THREE.TorusGeometry(0.016, 0.004, 5, 12), 0, 0, 0.02 + i * 0.015), '#9fa9bd', 0.25, 0.9);
    for (const s of [-1, 1]) add(at(ball(1, 12, 9).scale(0.036, 0.02, 0.012), s * 0.03, 0, 0.105), GOLD, 0.25, 0.85);
    add(at(ball(0.02, 10, 8), 0, 0, 0.102), GOLD, 0.25, 0.85);
  },
  fly(add) { add(fly(), '#ffffff', 0.45); },
}).map(([name, f]) => { const [add, done] = kit(); f(add); return [name, done()]; }));

const LINES = 16, BENDS = 10, SIDES = 5;
const WAY = [-0.95, 0.9, -2.0, 2.1, 0.12]; // in which direction each of the five nerves leaves. The last one is right in front
/** Nerves and strings of goo: one mesh that is laid anew in every frame. Each of them is a curve through the air between four points. */
class Strings {
  constructor(goo, mat) {
    const n = LINES * (BENDS + 1) * SIDES, col = [], look = [], ix = [], c = new THREE.Color();
    for (let l = 0; l < LINES; l++) for (let j = 0; j <= BENDS; j++) for (let k = 0; k < SIDES; k++) {
      c.set(l > 9 ? goo : ['#ffd9c4', '#ffb3b8', '#ffe6cf'][l % 3]);
      col.push(c.r, c.g, c.b);
      look.push(l > 9 ? 0.07 : 0.2, 0, l > 9 ? 0.12 : 0.05, 0);
      if (j < BENDS) { const a = (l * (BENDS + 1) + j) * SIDES, b = a + SIDES, q = (k + 1) % SIDES; ix.push(a + k, a + q, b + q, a + k, b + q, b + k); }
    }
    const g = this.geo = new THREE.BufferGeometry();
    for (const [name, list, size] of [['position', n * 3, 3], ['normal', n * 3, 3], ['color', col, 3], ['aMat', look, 4]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), size));
    g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.v = Array.from({ length: 4 }, () => new THREE.Vector3());
  }
  /** Line l from a to d, pulled towards b and c on its way. r: how thick, thin: how much less in the middle, torn: it ends in a drop. */
  lay(l, a, b, c, d, r, thin = 0, torn = false) {
    const { position: { array: p }, normal: { array: m } } = this.geo.attributes, [at, dir, u, w] = this.v;
    for (let j = 0; j <= BENDS; j++) {
      const t = j / BENDS, s = 1 - t, q = r * (torn && j > BENDS - 3 ? [1.45, 1.6, 0][j - BENDS + 2] : 1 - thin * Math.sin(Math.PI * t));
      at.set(0, 0, 0).addScaledVector(a, s * s * s).addScaledVector(b, 3 * s * s * t).addScaledVector(c, 3 * s * t * t).addScaledVector(d, t * t * t);
      dir.set(0, 0, 0).addScaledVector(a, -s * s).addScaledVector(b, s * s - 2 * s * t).addScaledVector(c, 2 * s * t - t * t).addScaledVector(d, t * t).normalize();
      u.set(Math.abs(dir.z) < 0.9 ? 0 : 1, 0, Math.abs(dir.z) < 0.9 ? 1 : 0).cross(dir).normalize();
      w.crossVectors(dir, u);
      for (let k = 0; k < SIDES; k++) {
        const e = (k / SIDES) * TAU, i = ((l * (BENDS + 1) + j) * SIDES + k) * 3;
        for (const [c3, x] of ['x', 'y', 'z'].entries()) { m[i + c3] = u[x] * Math.cos(e) + w[x] * Math.sin(e); p[i + c3] = at[x] + m[i + c3] * q; }
      }
    }
  }
  hide(l) { const n = (BENDS + 1) * SIDES * 3; this.geo.attributes.position.array.fill(0, l * n, (l + 1) * n); }
  done() { this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true; }
  dispose() { this.geo.dispose(); }
}

// Where things are, seen from the middle of the floor below the throne
const BOWL = new THREE.Vector3(0.74, 0.95, 0.04), STAR = new THREE.Vector3(0, 2.76, 0.05), EYE = new THREE.Vector3(0, 2.4, -0.42), ELBOW = new THREE.Vector3(0.6, 1.98, -0.5);
const [A, B, C, D, V, M] = [...Array.from({ length: 5 }, () => new THREE.Vector3()), new THREE.Matrix4()], [Q, E] = [new THREE.Quaternion(), new THREE.Euler()];

/** Everything that happens to one head. Belongs to one Puppet, also later, when they walk around without a care in the world. */
class Look {
  constructor(pup, sp, view) {
    const bone = (n) => pup.bones[pup.index[n] / 7];
    Object.assign(this, { pup, sp, kit: prepare(pup.kind, sp), mat: view.itemMat, head: bone('Head'), top: bone('Top'), group: new THREE.Group(), gaze: [[0, 0], [0, 0]], own: [], side: pup.seed > 5 ? 1 : -1 });
    pup.mesh.geometry = this.kit.geo;
  }
  dispose() { for (const g of this.own) g.dispose(); }
  /** Drawn like everything else around here. */
  put(geo, to = this.group, shadow = false) { const m = new THREE.Mesh(geo, this.mat); m.castShadow = shadow; m.receiveShadow = true; to.add(m); return m; }
  /** Both eyes, as real balls. s = 1 is their left one. */
  eyes(white) {
    const { kit: g, head } = this;
    return [1, -1].map((s) => {
      const o = new THREE.Group();
      o.position.set(...g.place(s));
      head.add(o);
      const ball = white && this.put(g.eye.white, o), iris = this.put(g.eye.iris, o), lid = this.put(g.eye.lid, o);
      if (ball) ball.rotation.y = s * g.e.turn * 0.8;
      return { s, o, iris, lid };
    });
  }
  /** Lift the lid, and everything on it, off the head and turn it about the middle of the cut. */
  lift(x, y, z, rx = 0, ry = 0, rz = 0) {
    const { top, kit: { cut, mid } } = this;
    Q.setFromEuler(E.set(rx, ry, rz));
    V.set(0, cut, mid);
    top.position.sub(V).applyQuaternion(Q).add(V).add(V.set(x, y, z));
    top.quaternion.premultiply(Q);
  }

  // -------------------------------------------------- in the machine
  stage() {
    this.pup.lid = (rest) => faceless(this.pup.kind, this.sp, rest); // for scars from other rides
    const { kit: g, head, top } = this, T = tools(), groove = g.groove.clone();
    this.own.push(groove);
    this.on = Object.assign(Object.fromEntries(['shaft', 'plunger', 'arm', 'guard', 'blade', 'scoop', 'rod', 'fly'].map((n) => [n, this.put(T[n], this.group, n === 'arm' || n === 'plunger' || n === 'scoop')])), {
      groove: this.put(groove, head), shell: this.put(g.shell, head), under: this.put(g.under, top), drips: this.put(g.drips, head), band: g.band.map((b) => this.put(b, head)),
      screws: g.screws.map(() => this.put(T.screw, head)), brain: this.put(g.brain, this.group, true), smile: this.put(g.smile, head), lick: this.put(g.lick, head), eyes: this.eyes(true), strings: new Strings(g.goo, this.mat),
    });
    const { drips, band, lick, strings } = this.on;
    drips.position.y = g.cut;
    for (const b of band) b.position.set(...g.hinge);
    lick.position.set(...g.lickAt);
    this.group.add(strings.mesh);
    this.own.push(strings);
  }
  /** Where one eye wants to look: to their left, and down. */
  aim({ t, T, calm }, s) {
    const { cut, mid, reach, place } = this.kit, slow = calm ? 0 : 1;
    if (s < 0 && t > SNAP[1]) return [-0.6 + 0.09 * Math.sin(T * 0.8) * slow, 0.42 + 0.1 * Math.sin(T * 0.55) * slow]; // gone for a walk
    if (s > 0 && t > SNAP[3]) return [-0.16 + 0.12 * Math.sin(T * 0.6) * slow, -0.5 + 0.06 * Math.sin(T) * slow];
    if (t > DIG - 0.1) return [0.5, -0.4];
    if (t > ROUND) return [-s * 0.16, -0.62];
    if (t < CUT - 0.05) return [-s * 0.12, -0.6];
    const a = bearing(t), r = reach(a) + 0.05, [x, y, z] = place(s);
    if (a > 1.9) return [-s * 0.62, -0.1]; // it is behind them. Nobody can look that far
    return [clamp(Math.atan2(Math.sin(a) * r - x, mid + Math.cos(a) * r - z + 0.05), -0.78, 0.78), -clamp(Math.atan2(cut - y, 0.14), 0, 0.6)];
  }
  set(o) {
    if (o.lying) { this.later(o); return; }
    if (!this.on) this.stage();
    const { kit: g, head, top, group, on } = this, { t, T, dt, done, since, calm } = o, still = calm ? 0 : 1, k = t - OFF, n = snapped(t), cutting = sawing(o);
    // The lid: trembles, is pressed down, plop, and up it goes
    const up = (k < 0 ? -0.012 * ramp(t, ROUND - 0.02, OFF - 0.03) + cutting * around(t) * 0.004 * Math.sin(T * 70) * still : 0.09 * ramp(k, 0, 0.05) + 0.4 * ramp(k, 0.1, 0.5) + 0.03 * wobble(k - 0.4, 14, 5)) / BODY_SCALE;
    this.lift(0, up, 0, 0.16 * wobble(k, 16, 3.4), 0, -0.12 * wobble(k, 13, 2.6) + (k > 0 ? 0.03 * Math.sin(T * 1.3) * still * ramp(k, 0.5, 1) : 0));
    const free = k > -0.005;
    on.shell.visible = on.under.visible = free;
    on.groove.visible = t > CUT;
    on.groove.geometry.setDrawRange(0, Math.floor(around(t) * 96) * 36);
    on.drips.visible = t > CUT + 0.3;
    on.drips.scale.y = Math.max(0.01, ramp(t, CUT + 0.3, 2.8) * 0.75 + 0.25 * ramp(t, OFF, OFF + 0.7));
    // The ring snaps shut, and the screws turn
    const shut = ramp(t, 0.03, 0.17), open = (1 - shut) * 1.25 + 0.1 * wobble(t - 0.17, 40, 14) * still;
    on.band.forEach((b, i) => { b.rotation.y = (i ? 1 : -1) * open; b.scale.setScalar(lerp(0.7, 1, ramp(t, 0, 0.08))); });
    on.screws.forEach((m, i) => { const { p, a } = g.screws[i], q = 1 - ramp(t, 0.16, 0.46); m.visible = t > 0.12; m.position.copy(p); m.position.x += Math.sin(a) * q * 0.07; m.position.z += Math.cos(a) * q * 0.07; m.rotation.set(0, a, q * 16, 'YXZ'); });

    // The face. Their eyes follow the saw as far as they can, and later each of them goes its own way
    for (const [i, { s, o: ball, iris, lid }] of on.eyes.entries()) {
      const want = this.aim(o, s), now = this.gaze[i], quick = dt >= 1 ? 1 : 1 - Math.exp(-dt * (n ? 7 : 20)), lost = s < 0 ? ramp(t, SNAP[1], SNAP[1] + 0.2) : ramp(t, SNAP[3], SNAP[3] + 0.25);
      for (const j of [0, 1]) now[j] += (want[j] - now[j]) * quick;
      iris.rotation.set(now[1], now[0], 0, 'YXZ');
      iris.scale.setScalar(1 + 0.012 * lost);
      ball.visible = t > 0.045;
      ball.scale.setScalar(lerp(0.7, 1.06, ramp(t, 0.04, 0.14)) + 0.16 * wobble(t - 0.06, 18, 7) + 0.14 * wobble(k, 16, 5) + 0.05 * cutting * (0.5 + 0.5 * Math.sin(T * 9)) * still);
      lid.rotation.x = lerp(-1.28, s < 0 ? -0.66 : -0.24, lost) + (done && !calm ? 0.9 * Math.max(0, Math.sin(T * 0.9 + s) - 0.985) / 0.015 : 0);
    }
    const joy = 0.3 * ramp(t, SMILE, SMILE + 0.1) + 0.7 * ramp(t, SMILE + 0.16, SMILE + 0.62), out = t - SNAP[2]; // slowly. That is the worst of it
    on.smile.visible = joy > 0;
    on.smile.scale.set(lerp(0.4, 1, joy), lerp(0.25, 1, joy) + 0.02 * Math.sin(T * 2.1) * still, 1);
    on.smile.position.set(0, g.m.y * (1 - on.smile.scale.y), 0); // it opens from the middle of the mouth
    on.lick.visible = out > 0;
    on.lick.scale.set(1, Math.max(0.01, ramp(out, 0, 0.16)) * (1 + 0.35 * wobble(out - 0.1, 20, 5)), 1);
    on.lick.rotation.z = 0.25 + (calm ? 0 : 0.07 * Math.sin(T * 1.7)) + 0.3 * wobble(out, 15, 4);

    // Everything else is not on the head but on the throne: M brings a point of the head there
    group.updateWorldMatrix(true, false);
    top.updateWorldMatrix(true, false);
    M.copy(group.matrixWorld).invert().multiply(head.matrixWorld);
    const mid = this.mid ??= new THREE.Vector3(), a = bearing(t);
    mid.set(0, g.cut, g.mid).applyMatrix4(M);
    o.head = mid;
    // Out of the star comes a plunger. It holds the hat while the saw goes around, and pulls when that is done
    A.set(0, g.crown, g.mid).sub(top.userData.rest).applyMatrix4(top.matrixWorld);
    group.worldToLocal(A);
    const down = ramp(t, 0.26, 0.42), tip = lerp(STAR.y - 0.12, A.y, down);
    for (const m of [on.plunger, on.shaft]) m.visible = t > 0.24;
    on.plunger.position.set(lerp(STAR.x, A.x, down), tip, lerp(STAR.z, A.z, down));
    on.plunger.scale.set(1 + 0.14 * wobble(t - 0.42, 26, 9) + 0.12 * ramp(t, ROUND, OFF) * (1 - ramp(k, 0, 0.06)), 1 - 0.25 * wobble(t - 0.42, 26, 9) - 0.3 * ramp(t, ROUND, OFF) * (1 - ramp(k, 0, 0.06)), 1);
    on.plunger.scale.z = on.plunger.scale.x;
    B.set(on.plunger.position.x, tip + 0.2 * on.plunger.scale.y, on.plunger.position.z);
    this.reach(on.shaft, B, STAR);
    // The saw runs around that like a hand around a clock
    const there = ramp(t, 0.36, 0.5) * (1 - ramp(t, ROUND, ROUND + 0.12));
    for (const m of [on.arm, on.guard, on.blade]) m.visible = there > 0.01;
    if (there > 0.01) {
      const r = g.reach(a) * BODY_SCALE + 0.075 + 0.24 * (1 - ramp(t, CUT - 0.06, CUT + 0.08)) + 0.24 * ramp(t, ROUND - 0.06, ROUND + 0.05), lost = 0.5 * (1 - there);
      on.arm.position.set(mid.x, mid.y + lost, mid.z);
      on.arm.rotation.y = a;
      on.arm.scale.setScalar(there);
      o.spot = this.spot ??= new THREE.Vector3();
      o.spot.set(mid.x + Math.sin(a) * r * there, mid.y + lost, mid.z + Math.cos(a) * r * there);
      for (const m of [on.guard, on.blade]) { m.position.copy(o.spot); m.scale.setScalar(there); }
      on.guard.rotation.y = a;
      on.blade.rotation.y = -T * (calm ? 9 : 41);
    }

    this.dig(o);
    // One lonely fly
    on.fly.visible = done && since > 0.7;
    if (on.fly.visible) {
      const w = T * (calm ? 0.7 : 2.6), q = T * 1.7;
      on.fly.position.set(mid.x + Math.cos(w) * 0.24, mid.y + 0.24 + Math.sin(q) * 0.07 + 0.5 * (1 - ramp(since, 0.7, 1.5)), mid.z + Math.sin(w) * 0.2);
      on.fly.rotation.set(0, -w, calm ? 0 : Math.sin(T * 60) * 0.3);
    }
  }
  /** One of the rods, from a to b. */
  reach(m, a, b) {
    m.position.copy(a);
    D.copy(b).sub(a);
    m.scale.set(1, Math.max(0.01, D.length()), 1);
    m.quaternion.setFromUnitVectors(V.set(0, 1, 0), D.normalize());
  }
  /** The brain, the scoop that gets it out, and what still holds on to it. */
  dig(o) {
    const { kit: g, on } = this, { t, T, done, since, calm } = o, still = calm ? 0 : 1, k = t - OFF, { brain: b, scoop, rod, strings } = on, [X, Y, Z] = g.size, big = X / 0.235;
    b.visible = k > -0.005;
    // It rises like dough, and is pulled up bit by bit: every nerve holds it back until it breaks
    const dig = ramp(t, DIG, LIFT), pull = SNAP.reduce((s, q, i) => s + 0.05 * ramp(t, q, q + 0.09) + 0.024 * ramp(t, (SNAP[i - 1] ?? LIFT) + 0.03, q), 0), high = pull + 0.12 * ramp(t, SNAP[4], AWAY + 0.03), over = ramp(t, AWAY, 3.63), fall = clamp((t - 3.6) / 0.1);
    A.set(0, g.cut + 0.01, g.mid - 0.012).applyMatrix4(M);
    A.y += high * 1.12;
    C.set(BOWL.x, A.y + 0.05, BOWL.z);
    A.lerp(C, over);
    A.y += Math.sin(over * Math.PI) * 0.12;
    A.y = lerp(A.y, BOWL.y, done ? 1 : fall * fall);
    const jelly = 0.2 * wobble(k, 24, 4.5) + 0.1 * dig * (1 - ramp(t, LIFT, LIFT + 0.1)) + SNAP.reduce((s, q) => s + 0.13 * wobble(t - q, 30, 8), 0) + (done ? 0.34 * wobble(since, 19, 4.2) : 0);
    const beat = calm ? 0.5 + 0.5 * Math.sin(T * 2) : Math.max(0, Math.sin(T * 5.7)) ** 6 + 0.6 * Math.max(0, Math.sin(T * 5.7 - 0.9)) ** 6, size = lerp(BODY_SCALE, 0.9 / Math.max(1, big * 0.95), done ? 1 : over) * (1 + 0.035 * beat) * lerp(0.72, 1, ramp(k, 0, 0.07));
    b.position.copy(A);
    b.scale.set(X * size * (1 + jelly * 0.55), Y * size * (1 - jelly), Z * size * (1 + jelly * 0.55));
    b.rotation.set(0, done ? 0.5 : 0.5 * over, (dig - ramp(t, LIFT, LIFT + 0.2)) * 0.2 + 0.05 * still * Math.sin(T * 23) * dig * (1 - over));

    // The scoop comes from their left, goes in between bone and brain, and turns until it is underneath
    const turn = lerp(1.8, 0, dig) - 2.3 * fall, come = 1 - ramp(t, DIG - 0.24, DIG), gone = done ? ramp(since, 0.05, 0.4) : 0;
    scoop.visible = rod.visible = t > DIG - 0.24 && gone < 1;
    if (scoop.visible) {
      C.copy(done ? this.last : A);
      if (!done) (this.last ??= new THREE.Vector3()).copy(fall > 0 ? this.last : A);
      if (fall > 0 && !done) C.copy(this.last);
      scoop.position.set(C.x + come * 0.55 + gone * 0.1 + 0.03 * (1 - dig), C.y + 0.02 + come * 0.42 + gone * 0.5, C.z - gone * 0.3);
      scoop.rotation.set(0, -0.25 * (1 - over), turn);
      scoop.scale.setScalar(BODY_SCALE * 0.98 * big * lerp(1, 0.8, over) * (1 - gone));
      scoop.updateMatrix();
      this.reach(rod, V.set(0.69, 0.172, 0).applyMatrix4(scoop.matrix).clone(), ELBOW);
    }

    // Nerves run from the bottom of the skull over the rim of the scoop. One after the other lets go, and both ends snap back
    const { cut, mid } = g, rimR = done ? 0.272 : 0.258 * scoop.scale.x, rimY = done ? BOWL.y + 0.055 : scoop.position.y + 0.012;
    for (let i = 0; i < 5; i++) {
      if (t < LIFT) { strings.hide(i); strings.hide(i + 5); continue; }
      const w = WAY[i], sx = Math.sin(w), cz = Math.cos(w), tear = t - SNAP[i], tight = ramp(t, SNAP[i] - 0.16, SNAP[i]), sway = 0.04 * Math.sin(T * 7 + i * 2) * still * (1 - tight), P = (v, r, y) => v.set(b.position.x + sx * r, y, b.position.z + cz * r);
      A.set(sx * 0.07, cut - 0.14, mid + cz * 0.07).applyMatrix4(M); // in the skull
      P(B, rimR * 0.8, rimY + 0.004); // in the brain
      if (tear < 0) {
        P(D, rimR + 0.035, rimY + 0.03);
        C.set(lerp(A.x, D.x, 0.45) + sx * 0.05 * (1 - tight) + sway, lerp(A.y, D.y, 0.5), lerp(A.z, D.z, 0.45) + cz * 0.05 * (1 - tight));
        strings.lay(i, A, C, D, B, 0.02 - 0.006 * tight + 0.003 * tight * Math.sin(T * 40) * still, 0.15 + 0.4 * tight);
        strings.hide(i + 5);
        continue;
      }
      // What stays in the skull flops over its edge and hangs in their face. The rest hangs from the rim
      const q = ramp(tear, 0, 0.15), swing = 0.6 * wobble(tear - 0.1, 17, 4) + 0.1 * Math.sin(T * 1.4 + i) * still, e = w * 0.9 + 0.1 * swing, r = g.reach(e), long = 0.07 + 0.035 * ((i * 2) % 3), S = (v, x, y) => v.set(Math.sin(e) * x, cut + y, mid + Math.cos(e) * x).applyMatrix4(M);
      S(C, r * 0.8, 0.1 + 0.03 * swing).lerp(B, (1 - q) * 0.6);
      S(D, r + 0.055 + 0.03 * swing, 0.09).lerp(B, (1 - q) * 0.8);
      S(V, g.wall(e, cut - long) + 0.022 + 0.02 * swing, -long).lerp(B, 1 - q);
      strings.lay(i, A, C, D, V, 0.0145, 0.1, true);
      const hang = lerp(0.34, 0.15 + 0.03 * (i % 2), q) * (done ? 0.75 : 1);
      P(C, rimR + 0.03, rimY + 0.05);
      P(D, rimR + 0.05, rimY - hang * 0.4).x += swing * 0.05;
      P(V, rimR + 0.035, rimY - hang).x += swing * 0.11;
      strings.lay(i + 5, B, C, D, V, 0.013, 0.1, true);
    }
    // Strings of goo between the skull and its lid, like cheese
    const far = clamp(k / 0.36);
    for (let i = 0; i < 6; i++) {
      if (k < 0 || far >= 0.55 + i * 0.08) { strings.hide(i + 10); continue; }
      const w = i * 1.05 - 0.9, r = g.reach(w) * 0.98, { top, group } = this;
      A.set(Math.sin(w) * r, g.cut, g.mid + Math.cos(w) * r);
      B.copy(A).sub(top.userData.rest).applyMatrix4(top.matrixWorld);
      group.worldToLocal(B);
      A.applyMatrix4(M);
      C.copy(A).lerp(B, 0.33).x += 0.02 * Math.sin(i * 3);
      D.copy(A).lerp(B, 0.66).z += 0.03 * Math.sin(i * 5);
      strings.lay(i + 10, A, C.clone(), D.clone(), B, 0.022 * (1 - far * 0.6), 0.5 + far * 0.45);
    }
    strings.done();
  }

  // -------------------------------------------------- and afterwards
  /** The lid is back on, a bit askew. alive: they walk around with it. fresh: seconds since it was put there. go, phase: how they walk. */
  later({ T, calm, alive = false, fresh = 99, go = 0, phase = 0 }) {
    const { kit: g, head, top, pup, side } = this;
    if (!this.on) this.on = { face: this.put(alive ? g.alive : g.shell, head), mend: this.put(g.mend, head), under: this.put(g.under, top), lick: alive && this.put(g.lick, head), eyes: alive ? this.eyes(false) : [] };
    const { mend, under, eyes: balls, lick } = this.on, bare = top.scale.x < 0.5; // whatever they wear now has no room for the lid
    pup.mesh.geometry = bare ? pup.kind.geo : g.geo;
    under.visible = !bare;
    mend.visible = fresh > 0.85;
    const s = fresh - 0.22, drop = Math.max(0, 0.4 - (s > 0 ? 5.5 * s * s : 0)), land = s - 0.27, still = calm ? 0 : 1;
    const hop = land > 0 ? Math.abs(0.09 * wobble(land, 13, 5)) + 0.012 + 0.016 * Math.abs(Math.sin(phase)) * go * still : 0;
    this.lift(0.012 * side, drop + hop, -0.01, -0.05, 0.25 * side, side * (0.13 + 0.03 * Math.sin(T * 1.1 + pup.seed) * still + 0.3 * wobble(land, 11, 4)));
    if (lick) {
      lick.position.set(...g.lickAt);
      lick.rotation.z = 0.25 + (0.08 * Math.sin(T * 1.9) + 0.25 * Math.sin(phase) * go) * still;
    }
    for (const { s: q, iris, lid } of balls) { // one looks at the ceiling, one at the floor
      const w = T * 0.7 + pup.seed;
      iris.rotation.set((q * side > 0 ? -0.42 : 0.36) + 0.08 * Math.sin(w * 1.3) * still, q * (q * side > 0 ? -0.2 : 0.5) + 0.14 * Math.sin(w) * still, 0, 'YXZ');
      lid.rotation.x = q * side > 0 ? -0.75 : -0.28;
    }
  }
}

// ------------------------------------------------------------------ poses
function sit(p, sp, spread = 0.1) {
  if (sp === OCTO) return;
  p.legs(-1.4, spread);
  p.move('Body', 0, -0.05, 0);
}
/** Both arms on the rests. k: how much of them has left already, from 0 to 1 = nobody is at home any more. */
function limp(p, { T, calm }, k) {
  const s = calm ? 0 : Math.sin(T * 1.1 + p.seed);
  p.arms(lerp(-1.22, -1.0, k), lerp(0.42, 0.36, k));
  p.turn('Body', 0.05 * k, 0, 0.03 * s * k);
  p.turn('Head', 0.06 * k, 0.09 * s * k, (0.13 + 0.05 * s) * k);
}
/** A soft seat, a soft voice, and all those stars. */
function enjoy(p, { T, calm, blank }, sp) {
  const t = T + p.seed;
  p.rest();
  sit(p, sp);
  limp(p, { T, calm }, blank ? 1 : 0);
  if (blank) { p.show('Eyes', 0); p.turn('BrowL', 0, 0, -0.4); return 12; }
  p.turn('Body', -0.06, 0, Math.sin(t * 0.9) * 0.03);
  p.turn('Head', -0.14, Math.sin(t * 0.7) * 0.14, Math.sin(t * 0.9) * 0.1);
  p.lids = ramp(Math.sin(t * 0.6), -0.35, -0.1); // what a soft voice
  p.show('Open', 0.5 + 0.25 * Math.sin(t * 1.4));
  p.brows(-0.9);
  return 10;
}
function pose(p, o, { kit: g }) {
  const { T, t, sp, calm } = o, still = calm ? 0 : 1, k = t - OFF, q = sawing(o) * still, jerk = Math.sin(T * 57) * q, wild = Math.sin(T * 43 + 1) * q, fear = ramp(t, 0, 0.14), off = ramp(t, SNAP[0], SNAP[4] + 0.2), ring = ramp(t, 0.1, 0.3);
  const push = 0.5 * ramp(t, 0.38, 0.44) * (1 - ramp(t, 0.46, 0.6)) + ramp(t, ROUND, OFF - 0.02) * (1 - ramp(k, 0, 0.04)), pop = wobble(k, 15, 4.5), last = SNAP.findLast((s) => t >= s) ?? LIFT, next = SNAP.find((s) => t < s);
  const tug = t < LIFT ? 0 : (next ? ramp(t, last, next) : 0) - (t >= SNAP[0] ? 1.3 * wobble(t - last, 21, 8) : 0); // every nerve pulls the head along until it breaks
  p.rest();
  sit(p, sp, 0.1 + 0.12 * q);
  limp(p, o, off);
  p.arms(-0.1 * sawing(o) + jerk * 0.05, -0.06 * sawing(o));
  p.turn('Body', -0.05 * fear + jerk * 0.03 + 0.05 * push, wild * 0.03, wild * 0.03 - 0.02 * tug);
  p.turn('Head', -0.05 * fear * (1 - off) + jerk * 0.035 + 0.08 * push - 0.1 * pop, wild * 0.05, jerk * 0.045 - 0.06 * tug);
  p.move('Head', 0, -0.03 * push + 0.025 * pop + 0.012 * tug, 0);
  if (q > 0.1) { p.turn('LegL', Math.sin(T * 19) * 0.2 * q); p.turn('LegR', -Math.sin(T * 19) * 0.2 * q); }
  p.show('Eyes', t > 0.05 ? 0 : 1.2); // from here on they have others, see Look
  p.show('Open', t > SMILE ? 0 : (lerp(0.6, 1.4, fear) + 0.3 * sawing(o) + 0.2 * wild) * lerp(1, 0.8, off));
  for (const s of [-1, 1]) { // the ring sits where the brows were. The first nerve was that of the left one
    const name = s > 0 ? 'BrowL' : 'BrowR', drop = s > 0 ? ramp(t, SNAP[0], SNAP[0] + 0.1) : ramp(t, SMILE, SMILE + 0.3) * 0.2;
    p.turn(name, 0, 0, s * lerp(-0.62 * fear, 0.3, drop));
    p.move(name, 0, (g.cut - 0.05 - g.brow) * ring - 0.045 * drop, 0.02 * ring);
  }
  p.squash = 0.06 * push - 0.07 * pop + jerk * 0.012;
  return q > 0.1 || push > 0 || (k > 0 && k < 0.4) ? 44 : 22;
}

// ------------------------------------------------------------------ the throne
const star = (r, depth = 0.05, k = 0.46) => {
  const s = new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU, q = i % 2 ? r * k : r; return new THREE.Vector2(Math.sin(a) * q, Math.cos(a) * q); }));
  return new THREE.ExtrudeGeometry(s, { depth, bevelSize: r * 0.09, bevelThickness: r * 0.09, bevelSegments: 2 }).translate(0, 0, -depth / 2);
};
const moon = (r, depth = 0.05) => {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0.75, TAU - 0.75, false);
  s.absarc(r * 0.42, 0, r * 0.75, TAU - 1.14, 1.14, true);
  return new THREE.ExtrudeGeometry(s, { depth, bevelSize: r * 0.08, bevelThickness: r * 0.08, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -depth / 2);
};
function model() {
  const [add, done] = kit(), gold = [GOLD, 0.25, 0.85], silver = ['#e6ecf5', 0.14, 0.92];
  add(at(slab(1.3, 0.1, 1.12, 0.045), 0, 0.05, 0), NIGHT, 0.5);
  add(at(slab(1.18, 0.06, 1.0, 0.025), 0, 0.12, 0), VELVET, 0.7, 0, 0, 'cloth');
  for (let i = -4; i <= 4; i++) add(at(ball(0.03, 10, 8), i * 0.14, 0.06, 0.565), i % 2 ? '#c79bff' : '#fff1a8', 0.4, 0, 2.2);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) add(at(ball(0.03, 10, 8), s * 0.655, 0.06, -0.42 + i * 0.14), i % 2 ? '#c79bff' : '#fff1a8', 0.4, 0, 2.2);
    add(at(star(0.075, 0.012).rotateX(-Math.PI / 2), s * 0.44, 0.156, 0.4), ...gold);
  }
  // The seat, with a stool for the feet
  add(at(slab(0.7, 0.24, 0.62, 0.05), 0, 0.27, -0.02), DEEP, 0.5);
  for (const x of [-0.22, 0, 0.22]) add(at(star(0.06, 0.012), x, 0.27, 0.3), ...gold);
  add(at(slab(0.82, 0.05, 0.74, 0.022), 0, 0.4, 0.03), ...gold);
  add(at(slab(0.78, 0.15, 0.72, 0.07), 0, 0.47, 0.05), '#e0559f', 0.45, 0, 0, 'cloth');
  add(at(cyl(0.2, 0.2, 0.09, 26), 0, 0.23, 0.5, 0.3), '#e0559f', 0.45, 0, 0, 'cloth');
  add(at(new THREE.TorusGeometry(0.2, 0.02, 8, 30), 0, 0.23, 0.5, 0.3 + Math.PI / 2), ...gold);
  // The back is as high as that of a queen, and round at the top
  const arch = (w, h, d) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h - w); s.absarc(0, h - w, w, 0, Math.PI, false); s.lineTo(-w, 0); return new THREE.ExtrudeGeometry(s, { depth: d, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 22 }); };
  add(at(arch(0.44, 1.6, 0.06), 0, 0.42, -0.56, -0.05), DEEP, 0.5);
  add(at(arch(0.36, 1.46, 0.05), 0, 0.46, -0.5, -0.05), VELVET, 0.6, 0, 0, 'cloth');
  add(tube([[-0.45, 0.4, -0.5], [-0.45, 1.1, -0.53], [-0.45, 1.6, -0.56], [-0.32, 1.93, -0.575], [0, 2.07, -0.58], [0.32, 1.93, -0.575], [0.45, 1.6, -0.56], [0.45, 1.1, -0.53], [0.45, 0.4, -0.5]], 0.036, { n: 70, sides: 9 }), ...gold);
  for (const [x, y, r] of [[-0.24, 1.72, 0.055], [0.25, 1.62, 0.04], [-0.28, 1.36, 0.035], [0.28, 1.24, 0.055], [-0.24, 1.0, 0.045], [0.2, 0.9, 0.035]]) add(at(star(r, 0.01), x, y, -0.43 - (y - 0.46) * 0.05), ...gold);
  add(at(moon(0.1, 0.012), 0, 1.82, -0.49, 0, 0, 0.5), ...gold);
  for (const s of [-1, 1]) {
    add(at(slab(0.15, 0.09, 0.74, 0.04), s * 0.45, 0.83, 0.07), VELVET, 0.6, 0, 0, 'cloth'); // arm rests
    add(tube([[s * 0.46, 0.42, 0.3], [s * 0.5, 0.56, 0.36], [s * 0.46, 0.72, 0.4], [s * 0.45, 0.8, 0.36]], 0.034, { n: 14, sides: 9 }), ...gold);
    add(at(slab(0.05, 0.4, 0.05, 0.02), s * 0.46, 0.6, -0.3), ...gold);
    add(at(ball(0.066, 14, 10), s * 0.45, 0.83, 0.45), ...gold);
    add(at(cyl(0.045, 0.055, 1.62, 14), s * 0.56, 0.95, -0.46), ...gold); // two posts with a moon on each
    for (const y of [0.3, 0.98, 1.66]) add(at(new THREE.TorusGeometry(0.058, 0.018, 7, 20), s * 0.56, y, -0.46, Math.PI / 2), VELVET, 0.35);
    add(at(ball(0.075, 16, 12), s * 0.56, 1.8, -0.46), ...gold);
    add(at(moon(0.13, 0.03).scale(s, 1, 1), s * 0.56, 1.99, -0.46, 0, 0, s * -0.35), '#fff1a8', 0.35, 0, 0.9);
    add(tube([[s * 0.4, 1.86, -0.56], [s * 0.42, 2.3, -0.56], [s * 0.3, 2.68, -0.38], [0, STAR.y + 0.06, STAR.z]], 0.026, { n: 26, sides: 8 }), ...gold); // what the star hangs from
  }
  // She sees everything
  add(at(cyl(0.05, 0.08, 0.34, 12), 0, 2.15, -0.52), ...gold);
  add(at(cyl(0.27, 0.27, 0.05, 30), 0, EYE.y, -0.5, Math.PI / 2), DEEP, 0.4);
  add(at(new THREE.TorusGeometry(0.235, 0.034, 10, 36), 0, EYE.y, -0.46), ...gold);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; add(at(new THREE.ConeGeometry(0.042, i % 2 ? 0.11 : 0.17, 6), Math.sin(a) * (i % 2 ? 0.31 : 0.34), EYE.y + Math.cos(a) * (i % 2 ? 0.31 : 0.34), -0.5, 0, 0, -a), ...gold); }
  add(at(ball(0.19, 26, 18), EYE.x, EYE.y, EYE.z), '#fffaf0', 0.12, 0, 0.1);
  // A silver bowl. Usually there is a crystal ball in it
  const [x, y, z] = [BOWL.x, BOWL.y - 0.17, BOWL.z];
  add(at(lathe([[0.17, 0], [0.175, 0.025], [0.1, 0.05], [0.045, 0.09], [0.036, 0.4], [0.05, 0.62], [0.09, 0.7], [0.03, y - 0.02]], 26), x, 0.02, z), ...gold);
  add(at(ball(0.06, 14, 10), x, 0.42, z), VELVET, 0.3);
  add(at(lathe([[0.001, 0], [0.07, 0], [0.17, 0.045], [0.24, 0.13], [0.256, 0.2], [0.27, 0.212], [0.262, 0.226], [0.244, 0.214], [0.226, 0.14], [0.155, 0.065], [0.001, 0.04]], 36), x, y, z), ...silver);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; add(at(ball(0.017, 8, 6), x + Math.sin(a) * 0.262, y + 0.17, z + Math.cos(a) * 0.262), i % 2 ? '#e0559f' : '#5fe3e0', 0.15, 0, 0.5); }
  // Where the lever sticks out, and a card that tells the future
  add(at(slab(0.2, 0.62, 0.24, 0.04), -0.66, 0.44, 0.38), VELVET, 0.4);
  add(at(slab(0.24, 0.05, 0.28, 0.02), -0.66, 0.77, 0.38), ...gold);
  add(at(slab(0.24, 0.05, 0.28, 0.02), -0.66, 0.15, 0.38), ...gold);
  add(at(slab(0.14, 0.24, 0.012, 0.005), -0.66, 0.5, 0.503), '#fff6e0', 0.5);
  add(at(ball(1, 12, 9).scale(0.045, 0.04, 0.01), -0.66, 0.52, 0.512), PINK, 0.4);
  add(at(slab(0.006, 0.075, 0.012, 0.002), -0.66, 0.52, 0.518), FOLD, 0.4);
  for (const s of [-1, 1]) add(at(star(0.018, 0.006), -0.66 + s * 0.045, 0.5 + s * 0.09, 0.511), ...gold);
  return done();
}

/** The thought bubble of somebody who still has thoughts. */
function dream(add, draw) {
  for (const [x, y, r] of [[0, 0, 0.17], [-0.16, -0.02, 0.12], [0.16, -0.01, 0.125], [-0.08, 0.09, 0.12], [0.09, 0.1, 0.115], [0.03, -0.09, 0.12]]) add(at(ball(1, 18, 12).scale(r, r, r * 0.42), x, y, 0), '#ffffff', 0.7, 0, 0.3);
  for (const [x, y, r] of [[-0.14, -0.2, 0.04], [-0.2, -0.29, 0.025]]) add(at(ball(1, 12, 9).scale(r, r, r * 0.6), x, y, 0), '#ffffff', 0.7, 0, 0.3);
  draw((g, ...look) => add(g.translate(0, 0, 0.075), ...look));
}
function parts() {
  const make = (f) => { const [add, done] = kit(); f(add); return done(); }, gold = [GOLD, 0.25, 0.85];
  const cuff = (s) => make((add) => { add(at(new THREE.TorusGeometry(0.09, 0.024, 8, 18, Math.PI), -s * 0.09, 0, 0), ...gold); add(at(star(0.045, 0.02).rotateX(-Math.PI / 2), -s * 0.09, 0.105, 0), '#fff1a8', 0.4, 0, 0.7); add(at(ball(0.036, 10, 8), 0, 0, 0), VELVET, 0.35); });
  return {
    lever: [make((add) => { add(at(cyl(0.02, 0.024, 0.34, 10), 0, 0.17, 0), STEEL, 0.2, 0.9); add(at(moon(0.085, 0.05), 0, 0.4, 0, 0, 0, 0.4), '#fff1a8', 0.3, 0, 0.6); add(at(cyl(0.05, 0.05, 0.06, 14), 0, 0, 0, Math.PI / 2), ...gold); }), [-0.66, 0.78, 0.38]],
    orb: [make((add) => { // clouds in glass
      const g = new THREE.SphereGeometry(0.19, 36, 26), v = g.attributes.position, col = [], c = new THREE.Color(), tones = ['#3b1f9e', '#7a4bff', '#ff7fd0', '#a9f2ff'].map((q) => new THREE.Color(q));
      for (let i = 0; i < v.count; i++) { const [x, y, z] = [v.getX(i) * 14, v.getY(i) * 14, v.getZ(i) * 14], n = clamp(0.5 + 0.32 * Math.sin(x + 1.7 * Math.sin(y + 0.7 * z)) + 0.26 * Math.sin(1.6 * z + 1.3 * Math.sin(x * 0.9 - y)), 0, 0.999) * 3, j = Math.floor(n); c.copy(tones[j]).lerp(tones[j + 1], ease(n - j)); col.push(c.r, c.g, c.b); }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      add(g, '#ffffff', 0.04, 0, 0.75);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, q = (rnd(i, 3) - 0.5) * 1.8, r = Math.sqrt(1 - q * q * 0.8) * 0.187; add(at(ball(0.009 + 0.006 * rnd(i, 5), 6, 5), Math.sin(a) * r, q * 0.17, Math.cos(a) * r), '#fff6c8', 0.3, 0, 2); }
    }), [BOWL.x, BOWL.y + 0.07, BOWL.z]],
    iris: [make((add) => { const cap = (k, q) => new THREE.SphereGeometry(0.19 * k, 28, 8, 0, TAU, 0, q).rotateX(Math.PI / 2); add(cap(1.012, 0.72), '#3a1670', 0.12); add(cap(1.022, 0.6), '#9a4bff', 0.12, 0, 0.35); add(cap(1.034, 0.34), '#0e0616', 0.1); add(at(ball(0.026, 9, 7), -0.055, 0.075, 0.172), '#ffffff', 0.1, 0, 1); }), EYE.toArray()],
    lids: [make((add) => { add(new THREE.SphereGeometry(0.205, 28, 12, 0, Math.PI, 0, Math.PI / 2), VELVET, 0.4); for (let i = 0; i < 7; i++) { const a = 0.35 + (i / 6) * (Math.PI - 0.7); add(tube([[Math.cos(a) * 0.205, 0, Math.sin(a) * 0.205], [Math.cos(a) * 0.25, 0.012, Math.sin(a) * 0.25], [Math.cos(a) * 0.285, 0.045, Math.sin(a) * 0.285]], 0.011, { n: 6, sides: 6 }), NIGHT, 0.4); } }), EYE.toArray()],
    star: [make((add) => { add(star(0.17, 0.05), '#ffe27a', 0.35, 0, 1.1); add(star(0.17, 0.05).rotateY(Math.PI / 2), '#ffd23f', 0.35, 0, 1.1); add(at(cyl(0.05, 0.06, 0.05, 14), 0, 0.165, 0), ...gold); }), STAR.toArray()],
    cuffL: [cuff(1), [0.545, 0.88, 0.3]], cuffR: [cuff(-1), [-0.545, 0.88, 0.3]],
    burger: [make((add) => dream(add, (put) => { put(at(ball(1, 18, 12).scale(0.11, 0.075, 0.04), 0, 0.025, 0), '#eaa04a', 0.5); put(at(slab(0.22, 0.03, 0.07, 0.013), 0, -0.012, 0.004), '#7ed957', 0.6); put(at(slab(0.2, 0.034, 0.066, 0.014), 0, -0.042, 0), '#7a3a22', 0.6); put(at(slab(0.21, 0.04, 0.066, 0.016), 0, -0.08, 0), '#e59a45', 0.5); for (let i = 0; i < 5; i++) put(at(ball(0.008, 6, 5), -0.05 + i * 0.026, 0.058 + (i % 2) * 0.018, 0.034), '#fff6e0', 0.6); })), [0.3, 2.3, 0.1]],
    heart: [make((add) => dream(add, (put) => { const s = new THREE.Shape(); s.moveTo(0, -0.1); s.bezierCurveTo(-0.19, 0.02, -0.12, 0.15, 0, 0.065); s.bezierCurveTo(0.12, 0.15, 0.19, 0.02, 0, -0.1); put(new THREE.ExtrudeGeometry(s, { depth: 0.025, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 2 }), '#ff5fa2', 0.35, 0, 0.35); })), [0.3, 2.3, 0.1]],
  };
}
function move({ lever, orb, iris, lids, star: lamp, cuffL, cuffR, burger, heart }, o) {
  const { T, on, t, done, since, over, rider, calm } = o, still = calm ? 0 : 1, home = (m) => (m.userData.home ??= m.position.clone()), back = done ? ramp(since, 0.3, 0.7) : 0;
  lever.rotation.set(0, 0, lerp(-0.5, 0.95, on ? (done ? 1 - back : ramp(t, -0.06, 0.16)) : 0));
  const shut = on && !over ? ramp(t, 0.02, 0.12) : 0;
  cuffL.rotation.z = lerp(-2.1, 0, shut);
  cuffR.rotation.z = lerp(2.1, 0, shut);
  // The crystal ball sees what is coming, and leaves
  const ball = on ? 1 - ramp(t, 0.04, 0.34) : 1;
  orb.visible = ball > 0.02;
  orb.scale.setScalar(Math.max(0.01, ball));
  orb.position.y = home(orb).y + (0.012 * Math.sin(T * 1.7) * still + 0.03 * rider) * ball - 0.1 * (1 - ball);
  orb.rotation.set(0.25, T * (0.5 + rider * 1.4) * (calm ? 0.3 : 1), 0);
  // The big eye looks around, then at whoever sits there, and does not blink until it is done
  const busy = on ? 1 : rider * 0.8, blink = on && !done ? 0 : Math.max(0, Math.sin(T * 0.8) - 0.985) / 0.015;
  iris.rotation.set(lerp(0.25 + 0.15 * Math.sin(T * 0.37), done ? 0.62 : 0.72, busy), lerp(0.55 * Math.sin(T * 0.5), done && since > 0.6 ? 0.75 : 0, busy), 0, 'YXZ');
  iris.scale.setScalar(1 + 0.012 * busy);
  lids.rotation.x = lerp(lerp(-0.5, -0.32, rider), -1.12, on ? ramp(t, 0, 0.1) * (1 - 0.5 * back) : 0) + blink * 0.9;
  lamp.rotation.set(0, T * (on ? 0.4 : 0.8) * (calm ? 0.3 : 1), 0);
  for (const [m, at0] of [[burger, 0], [heart, 0.5]]) { // rise from their head, one after the other
    const k = calm ? 0.45 : (T * 0.21 + at0) % 1, size = on ? 0 : rider * Math.min(1, Math.sin(k * Math.PI) * 2.2) * (calm && at0 ? 0 : 1);
    m.visible = size > 0.02;
    m.scale.setScalar(Math.max(0.01, size));
    m.position.copy(home(m)).add(V.set(0.12 + 0.07 * Math.sin(k * 5), -0.28 + k * 0.75, 0.12));
    m.rotation.set(-0.55, 0, 0.08 * Math.sin(T * 1.8 + at0) * still);
  }
}

// ------------------------------------------------------------------ the close look
// When, then where to look (x, height above the cut, z), out of which direction, from how high up, how far away, and how tilted
const PATH = [
  [0, -0.2, -0.42, 0.1, -0.12, 0.16, 4.7, 0.02], [0.42, 0, -0.1, 0.12, 0.1, 0.12, 3.05, 0], [0.7, 0, -0.06, 0.12, -0.2, 0.3, 2.8, -0.03], [1.4, 0, -0.06, 0.12, 0.26, 0.34, 2.65, 0.03],
  [1.9, 0, 0.08, 0.08, 0.12, 0.24, 3.0, 0], [2.3, 0, 0.2, 0.05, -0.08, 0.34, 3.25, 0], [2.72, 0.05, 0.12, 0.05, 0.16, 0.42, 2.75, 0.02], [3.2, 0, -0.04, 0.1, 0.1, 0.24, 2.5, 0], [3.55, 0, -0.2, 0.16, 0.02, 0.08, 2.2, 0],
  [4.7, 0, -0.21, 0.16, 0.06, 0.06, 2.05, 0.03], [5.7, 0.19, -0.2, 0.05, -0.04, 0.54, 3.6, 0], [7.6, 0.19, -0.19, 0.05, 0.06, 0.46, 3.4, 0],
];
/** A soft way through all of them. */
function along(t) {
  const n = PATH.length, i = clamp(PATH.findIndex((p) => p[0] > t) - 1, 0, n - 2) || (t >= PATH[n - 1][0] ? n - 2 : 0), [p0, p1, p2, p3] = [PATH[Math.max(0, i - 1)], PATH[i], PATH[i + 1], PATH[Math.min(n - 1, i + 2)]], w = p2[0] - p1[0], k = clamp((t - p1[0]) / w), a = k * k * (3 - 2 * k);
  return p1.map((v, j) => { const m1 = ((p2[j] - p0[j]) / (p2[0] - p0[0])) * w, m2 = ((p3[j] - v) / (p3[0] - p1[0])) * w; return v * (1 - a) + p2[j] * a + m1 * k * (1 - k) ** 2 - m2 * k * k * (1 - k); });
}
function shot(o) {
  const { t, T, calm, head } = o, [, x, y, z, turn, up, far, roll] = along(t), still = calm ? 0 : 1;
  return { x, y: (head?.y ?? 1.6) + y, z, turn: turn + Math.sin(T * 0.8) * 0.04 * still, up, far, roll: roll + sawing(o) * Math.sin(T * 41) * 0.006 * still };
}
function light(o, rich) {
  const { t, done, since } = o, open = ramp(t, OFF, OFF + 0.4), end = done ? ramp(since, 0.6, 1.8) : 0, work = sawing(o);
  return {
    hemi: ['#a493ee', (rich ? 0.62 : 0.9) * (1 - 0.18 * work)], key: [work > 0.5 ? '#ffe9d0' : '#ffe2c4', (rich ? 1.2 : 1.55) * (1 - 0.15 * open)], rim: [open > 0.5 ? '#ff7fc4' : '#9a6bff', 2.8],
    lamp: [open > 0.5 ? '#ffc7a8' : '#d9b8ff', 3.4 + 0.4 * open + 1.6 * end], at: [lerp(0.45, 0.7, end), lerp(2.3, 1.95, open), 1.55], env: 0.26,
  };
}
/** What the curtain of the booth usually hides. */
function room() {
  const [add, done] = kit(), gold = [GOLD, 0.25, 0.85], steel = ['#cfd8e6', 0.22, 0.8], wood = [0.8, 0, 0, 'wood'];
  add(at(slab(6.4, 0.1, 5, 0.02), 0, -0.05, 1.0), '#2c1d4a', 0.75);
  for (let i = -8; i <= 8; i++) add(at(slab(0.33, 0.02, 5, 0.008), i * 0.36, 0.004, 1.0), i % 2 ? '#40305f' : '#382955', 0.75, 0, 0, 'wood');
  for (let i = 0; i < 15; i++) add(at(slab(0.4, 3.6, 0.08, 0.02), (i - 7) * 0.41, 1.75, -1.62), i % 2 ? '#3f2d63' : '#372757', ...wood);
  // The curtain is open now, with stars on it
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const x = s * (1.35 + i * 0.24);
    add(at(cyl(0.13, 0.16, 3.4, 12), x, 1.7, -1.25 + 0.05 * (i % 2)), i % 2 ? '#6a35b0' : '#53288c', 0.8, 0, 0, 'cloth');
    if (i % 2) add(at(star(0.06, 0.01), x, 1.0 + rnd(i, s + 4) * 1.5, -1.04), ...gold);
  }
  for (const s of [-1, 1]) add(tube([[s * 1.2, 1.32, -1.1], [s * 1.6, 1.2, -1.0], [s * 2.4, 1.3, -1.05]], 0.03, { n: 14, sides: 7 }), ...gold);
  // A board with tools that no fortune teller needs
  add(at(slab(1.9, 0.07, 0.06, 0.02), 0, 2.5, -1.52), '#6e4a48', ...wood);
  const hang = (x, y, g, ...look) => add(at(g, x, y, -1.5), ...look), disc = (r, n) => { const s = new THREE.Shape(); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = a + TAU / n / 1.5; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86); s.lineTo(Math.cos(b) * r, Math.sin(b) * r); } return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }); };
  for (const [x, y, r] of [[-0.82, 2.16, 0.22], [-0.55, 1.78, 0.14], [0.86, 2.2, 0.17]]) { hang(x, y, disc(r, 20), ...steel); hang(x, y, cyl(r * 0.2, r * 0.2, 0.06, 14).rotateX(Math.PI / 2), '#7a5560', 0.5); }
  hang(0.55, 2.24, slab(0.06, 0.24, 0.05, 0.02), '#8a4a5a', ...wood); // a bone saw
  hang(0.57, 1.98, slab(0.1, 0.34, 0.016, 0.005), ...steel);
  for (let i = 0; i < 8; i++) hang(0.51, 2.12 - i * 0.04, new THREE.ConeGeometry(0.016, 0.03, 4).rotateZ(Math.PI / 2), ...steel);
  hang(-0.3, 2.3, cyl(0.02, 0.02, 0.3, 8), ...steel); // a scoop in a larger size
  hang(-0.3, 2.06, ball(1, 18, 12).scale(0.13, 0.13, 0.09), ...steel);
  // A head with a map on it
  add(at(slab(0.56, 0.72, 0.03, 0.01), 1.05, 1.52, -1.5, 0, 0, -0.05), '#f3e2bd', 0.8);
  add(at(ball(1, 22, 16).scale(0.18, 0.2, 0.02), 1.05, 1.6, -1.475), '#e8b9a0', 0.8);
  add(at(slab(0.14, 0.16, 0.03, 0.01), 1.08, 1.38, -1.48), '#e8b9a0', 0.8);
  for (const [x, y, sx, sy, c] of [[0.97, 1.69, 0.07, 0.07, '#7fd3bd'], [1.1, 1.72, 0.08, 0.06, '#ff9d6a'], [1.16, 1.6, 0.05, 0.08, '#8fb4ff'], [1.03, 1.58, 0.07, 0.05, '#ffd23f']]) add(at(ball(1, 14, 10).scale(sx, sy, 0.012), x, y, -1.455), c, 0.8);
  // Glasses with what she got from those before, and they still glow a little
  add(at(slab(1.0, 0.05, 0.3, 0.015), -1.0, 1.1, -1.42), '#6e4a48', ...wood);
  add(at(slab(1.0, 0.05, 0.3, 0.015), 1.12, 0.94, -1.42), '#6e4a48', ...wood);
  const small = [brain(34, 22, ['#ffb0c4', '#b84878'], 7, 2), brain(34, 22, ['#d8c0ff', '#6a48a8'], 7, 4), brain(34, 22, ['#c8f0b8', '#4a8a5a'], 7, 6)];
  for (const [i, [x, y, r]] of [[-1.32, 1.125, 0.13], [-0.98, 1.125, 0.11], [-0.68, 1.125, 0.12], [0.86, 0.965, 0.12], [1.26, 0.965, 0.14]].entries()) {
    add(at(cyl(r, r, 0.02, 20), x, y + 0.01, -1.4), '#9fc8d8', 0.1, 0, 0.3);
    add(small[i % 3].clone().scale(r * 0.82, r * 0.85, r * 0.8).translate(x, y + r * 0.95, -1.4), '#ffffff', 0.2, 0, 0.18);
    for (let k = 0; k < 3; k++) add(at(new THREE.TorusGeometry(r, 0.008, 6, 24), x, y + 0.02 + k * r * 0.95, -1.4, Math.PI / 2), '#bfe8f2', 0.05, 0, 0.35);
    add(at(cyl(r * 0.8, r * 0.8, 0.05, 18), x, y + r * 2.0, -1.4), GOLD, 0.3, 0.7);
  }
  skull(add, -1.18, 0, -0.75, 0.5, 0.17);
  skull(add, 1.52, 0, -0.62, -0.6, 0.15);
  add(at(ball(1, 14, 10).scale(0.13, 0.045, 0.13), 1.52, 0.255, -0.62), '#1c0a18', 0.8); // that one has no lid either
  for (const [x, z, h] of [[-0.9, -0.95, 0.3], [-1.44, -0.5, 0.18], [1.2, -0.9, 0.26], [1.82, -0.35, 0.16]]) candle(add, x, 0, z, h);
  return done();
}

// ------------------------------------------------------------------ the food
let raw = null, crisp = null;
const helping = (fried) => (fried ? crisp ??= thinker(null, 84, 50, ['#f7b752', '#7a3008'], 0.3) : raw ??= thinker(null, 84, 50, ['#ffa3b9', '#b5305f'])).clone();
/** As it is carried around. */
function portion(fried) {
  const [add, done] = kit();
  add(helping(fried).scale(0.2, 0.165, 0.21).translate(0, 0.125, 0.02), '#ffffff', fried ? 0.32 : 0.15);
  if (fried) for (let i = 0; i < 12; i++) { const a = i * 0.524 + 0.2, r = 0.185 + 0.02 * rnd(i, 2); add(at(ball(1, 7, 5).scale(0.03, 0.018, 0.022), Math.sin(a) * r, 0.045 + 0.03 * rnd(i, 4), Math.cos(a) * r * 1.02, 0, a), i % 3 ? '#a9561a' : '#5d2c10', 0.45); } // crisp around the edges
  return done();
}
function plate(mask, thing) {
  const [add, done] = kit(), out = [thing('plate').clone()], base = thing('plate').boundingBox.max.y * 0.55, red = mask & P.TOMATO;
  if (red) out.push(thing('on_tomato').clone().translate(0, base, 0));
  if (mask & P.CARROT) out.push(thing('on_carrot').clone().translate(0, base + (red ? 0.02 : 0), 0));
  const y = base + (red || mask & P.CARROT ? 0.03 : 0.005);
  add(helping(true).scale(0.155, 0.14, 0.165).translate(0, y + 0.1, -0.05), '#ffffff', 0.28);
  // A bright idea on a stick
  add(at(cyl(0.007, 0.007, 0.2, 6), 0.05, y + 0.27, -0.08, 0, 0, -0.12), '#e8cf9c', 0.7);
  const tip = (g, ...look) => add(at(g, 0.064, y + 0.39, -0.08, 0, 0, -0.12), ...look);
  tip(cyl(0.024, 0.02, 0.04, 12), '#aab4c8', 0.25, 0.85);
  tip(lathe([[0.022, 0.02], [0.035, 0.045], [0.058, 0.08], [0.056, 0.115], [0.034, 0.142], [0.001, 0.152]], 20), '#fff2a0', 0.1, 0, 1.1);
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.62; tip(at(slab(0.012, 0.035, 0.012, 0.004), Math.sin(a) * 0.095, 0.095 + Math.cos(a) * 0.09, 0, 0, 0, -a), '#ffd23f', 0.4, 0, 0.9); }
  out.push(done());
  return merge(out);
}

// ------------------------------------------------------------------ dust, drops and steam
function fx(o, { emit, shake, chance }) {
  const { on, t, done, since, rider, calm, sp, head: h = { x: 0, y: 1.6, z: 0.05 }, spot } = o, goo = [sap(sp), new THREE.Color(GOO[sp])], tears = ['#ffb3c4', goo[0], goo[1]];
  if (!on) {
    if (rider > 0.6 && chance(1.8)) emit({ x: BOWL.x, y: BOWL.y + 0.2, z: BOWL.z, spread: 0.2, up: 0.6, vel: 0.15, life: 1.3, size: 0.2, kind: 2, color: ['#c79bff', '#fff1a8', '#5fe3e0'] });
    return;
  }
  if (o.hit(0.06)) emit({ x: BOWL.x, y: BOWL.y + 0.1, z: BOWL.z, n: 10, spread: 0.12, vel: 0.9, up: 1.2, drag: 2, life: 0.7, size: 0.2, kind: 2, color: ['#c79bff', '#fff1a8'] });
  if (o.hit(0.17)) { shake(0.12); emit({ x: h.x, y: h.y, z: h.z + 0.2, n: 8, spread: 0.3, vel: 0.8, up: 0.3, drag: 3, life: 0.35, size: 0.18, kind: 1, color: ['#ffffff', '#fff1a8'] }); }
  if (o.hit(0.42)) shake(0.08);
  if (spot && t > CUT && t < ROUND) { // bone dust flies off, and something wet with it
    if (chance(calm ? 8 : 30)) emit({ x: spot.x, y: spot.y + 0.02, z: spot.z, n: 1, spread: 0.05, vel: 0.9, up: 0.6, g: 1.5, drag: 2, life: 0.55, size: 0.1, grow: 1.1, color: ['#fff6e2', '#f1e0c4'], alpha: 0.6 });
    if (chance(calm ? 5 : 22)) emit({ x: spot.x, y: spot.y, z: spot.z, n: 2, spread: 0.04, vel: 1.2, up: 1.3, g: 7, drag: 0.6, life: 0.55, size: 0.075, color: goo, alpha: 0.95 });
    if (chance(calm ? 3 : 12)) emit({ x: spot.x, y: spot.y, z: spot.z, vel: 1.8, up: 0.8, g: 5, drag: 0.8, life: 0.35, size: 0.07, kind: 1, color: ['#fff1a8', '#ffffff'] });
  }
  if (o.hit(OFF)) { // plop
    shake(0.2);
    emit({ x: h.x, y: h.y + 0.05, z: h.z, n: 16, spread: 0.3, vel: 1.4, up: 0.5, drag: 3, life: 0.7, size: 0.42, grow: 1.4, color: ['#ffffff', '#ffe6ee'], alpha: 0.6 });
    emit({ x: h.x, y: h.y + 0.05, z: h.z, n: 16, spread: 0.28, vel: 1.7, up: 2.2, g: 7, drag: 0.7, life: 0.8, size: 0.1, color: tears, alpha: 0.95 });
  }
  if (t > OFF && t < 2.75 && chance(12)) emit({ x: h.x, y: h.y + 0.2, z: h.z, spread: 0.25, vel: 0.1, up: 0.9, drag: 0.8, life: 1.0, size: 0.28, grow: 1.6, color: '#fff2f6', alpha: 0.38 });
  for (const s of SNAP) if (o.hit(s)) emit({ x: h.x, y: h.y + 0.12, z: h.z + 0.08, n: 7, spread: 0.1, vel: 1.1, up: 1.4, g: 7, drag: 0.7, life: 0.6, size: 0.075, color: tears, alpha: 0.95 });
  if (o.hit(o.time)) { // into the bowl
    shake(0.1);
    emit({ x: BOWL.x, y: BOWL.y + 0.08, z: BOWL.z, n: 16, spread: 0.18, vel: 1.2, up: 2, g: 8, drag: 0.6, life: 0.7, size: 0.095, color: tears, alpha: 0.95 });
    emit({ x: BOWL.x, y: BOWL.y + 0.2, z: BOWL.z, n: 8, spread: 0.2, vel: 0.6, up: 1.2, life: 0.9, size: 0.2, kind: 2, color: ['#fff1a8', '#ff9ac8'] });
  }
  if (done) {
    if (since > 0.2 && chance(2.2)) emit({ x: BOWL.x, y: BOWL.y + 0.2, z: BOWL.z, spread: 0.12, up: 0.55, vel: 0.06, drag: 0.6, life: 1.2, size: 0.2, grow: 1.5, color: '#fff2f6', alpha: 0.32 });
    if (since > 0.6 && chance(1.1)) emit({ x: h.x, y: h.y + 0.15, z: h.z, spread: 0.1, up: 0.5, vel: 0.05, drag: 0.6, life: 1.3, size: 0.2, grow: 1.4, color: '#fff2f6', alpha: 0.28 });
  }
}

export const mind = {
  model, parts, move, lever: { x: -1.06, z: 0.42, r: 1.2 }, prepare, enjoy, pose, Look, shot, light, room, fx, after: 0, glow: '#c79bff',
  goo: (sp) => sap(sp).multiplyScalar(sp === OCTO ? 0.72 : 0.6),
  splat: ({ t }) => 0.2 * ramp(t, CUT + 0.4, ROUND) + 0.24 * ramp(t, OFF, OFF + 0.1),
  drain: (o) => (o.on && !o.done ? 0.5 * ramp(o.t, 0.1, 0.5) * (1 - ramp(o.t, 3.3, 3.7)) : 0),
  say: { idle: 'Wait for a guest, or drag a body here', pull: 'Read their mind', strap: 'Strap them in', busy: 'Hold still, please!' },
  items: { [K.BRAIN]: () => portion(false), [K.GRL_BRAIN]: () => portion(true) }, plate,
};
