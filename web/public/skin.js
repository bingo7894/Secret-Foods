// Faces that come off. Cuts the front out of the head of any character, weaves a thin elastic sheet that looks exactly like it, and
// lets that stretch like chewing gum, tear, and hang like laundry. All of it is measured on the model, so it works for everybody.
// What is done with it, and what is underneath, is in facial.js.
import * as THREE from 'three';
import { boneOf, bounds, eyes } from './butcher.js';

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
export const ease = (t) => t * t * (3 - 2 * t);
export const lerp = (a, b, t) => a + (b - a) * t;
/** 0 before a, 1 after b, soft in between. */
export const ramp = (t, a, b) => ease(clamp((t - a) / (b - a)));
/** Snaps to 1 like a rubber band, t seconds after it was let go. */
export const snap = (t, tight = 13, swing = 22) => (t <= 0 ? 0 : 1 - Math.exp(-tight * t) * Math.cos(swing * t));

// ------------------------------------------------------------------ measuring
const stiff = new WeakMap();
/**
 * What is hard in a face stays on the skull, whatever happens to the skin: teeth, tusks, a beak. Finds the separate pieces of a head and
 * sorts them out by looks. Returns { has: a set with the first index of each of their triangles, list: [{ x, y, geo }] seen from the head bone }.
 */
export function hard(kind) {
  if (stiff.has(kind)) return stiff.get(kind);
  const { attributes: { position: { array: v }, normal: { array: nor }, skinIndex: { array: skin }, color: { array: col }, aMat: { array: mat } }, index: { array: ix } } = kind.geo, id = boneOf(kind, 'Head'), { p } = kind.bones[id], H = [p.x, p.y, p.z], up = new Map(), pieces = new Map();
  const key = (i) => `${Math.round(v[i * 3] * 2e4)},${Math.round(v[i * 3 + 1] * 2e4)},${Math.round(v[i * 3 + 2] * 2e4)}`, find = (k) => { while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; };
  for (let t = 0; t < ix.length; t += 3) {
    if (skin[ix[t] * 4] !== id) continue;
    const q = [0, 1, 2].map((k) => key(ix[t + k]));
    for (const k of q) if (!up.has(k)) up.set(k, k);
    up.set(find(q[1]), find(q[0]));
    up.set(find(q[2]), find(q[0]));
  }
  for (let t = 0; t < ix.length; t += 3) {
    if (skin[ix[t] * 4] !== id) continue;
    const r = find(key(ix[t]));
    if (!pieces.has(r)) pieces.set(r, { at: [], min: [9, 9, 9], max: [-9, -9, -9], col: [0, 0, 0], mat: mat.subarray(ix[t] * 4, ix[t] * 4 + 4) });
    const g = pieces.get(r);
    g.at.push(t);
    for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) { const w = v[ix[t + k] * 3 + q] - H[q]; g.min[q] = Math.min(g.min[q], w); g.max[q] = Math.max(g.max[q], w); g.col[q] += col[ix[t + k] * 3 + q] / 3; }
  }
  const all = [...pieces.values()].map((g) => ({ ...g, col: g.col.map((q) => q / g.at.length) })), main = all.reduce((a, b) => (b.max[0] - b.min[0] > a.max[0] - a.min[0] ? b : a)), out = { has: new Set(), list: [] };
  for (const g of all) {
    const size = g.max.map((q, k) => q - g.min[k]), off = Math.hypot(...g.col.map((q, k) => q - main.col[k])), [, metal, glow] = g.mat;
    if (g === main || g.max[2] < 0.12 || size[0] < 0.03 || size[1] < 0.03 || metal || glow || !((g.mat[0] < 0.4 && Math.min(...g.col) > 0.45) || (off > 0.3 && g.max[2] > main.max[2] + 0.08))) continue;
    const seen = new Map(), list = [], a = { position: [], normal: [], color: [], aMat: [] };
    for (const t of g.at) {
      out.has.add(t);
      for (let k = 0; k < 3; k++) {
        const i = ix[t + k];
        if (!seen.has(i)) { seen.set(i, seen.size); for (let q = 0; q < 3; q++) { a.position.push(v[i * 3 + q] - H[q]); a.normal.push(nor[i * 3 + q]); a.color.push(col[i * 3 + q]); } a.aMat.push(...mat.subarray(i * 4, i * 4 + 4)); }
        list.push(seen.get(i));
      }
    }
    const geo = new THREE.BufferGeometry();
    for (const [k, q] of Object.entries(a)) geo.setAttribute(k, new THREE.Float32BufferAttribute(q, k === 'aMat' ? 4 : 3));
    geo.setIndex(list);
    out.list.push({ x: (g.min[0] + g.max[0]) / 2, y: (g.min[1] + g.max[1]) / 2, geo });
  }
  stiff.set(kind, out);
  return out;
}
const GRID = 100, W = GRID + 1, NONE = -9;
/** The front of a head without teeth, seen from straight ahead: how far it sticks out at (x, y) from its bone, and its colour and surface there. */
export function relief(kind) {
  const ids = new Set(['Head', 'BrowL', 'BrowR'].map((n) => boneOf(kind, n))), { has } = hard(kind), { p } = kind.bones[boneOf(kind, 'Head')], { min, max } = bounds(kind, 'Head');
  const { position: { array: v }, skinIndex: { array: skin }, color: { array: col }, aMat: { array: mat } } = kind.geo.attributes, ix = kind.geo.index.array;
  const sx = (max.x - min.x) / GRID, sy = (max.y - min.y) / GRID, z = new Float32Array(W * W).fill(NONE), look = new Float32Array(W * W * 7);
  for (let i = 0; i < ix.length; i += 3) {
    if (!ids.has(skin[ix[i] * 4]) || has.has(i)) continue;
    const q = [ix[i], ix[i + 1], ix[i + 2]], [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = q.map((n) => [(v[n * 3] - p.x - min.x) / sx, (v[n * 3 + 1] - p.y - min.y) / sy, v[n * 3 + 2] - p.z]), d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(d) < 1e-9) continue;
    const x1 = Math.min(GRID, Math.floor(Math.max(ax, bx, cx))), y1 = Math.min(GRID, Math.floor(Math.max(ay, by, cy)));
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= y1; y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= x1; x++) {
      const r = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, t = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, s = 1 - r - t, o = y * W + x, h = r * az + t * bz + s * cz;
      if (r < -1e-6 || t < -1e-6 || s < -1e-6 || h <= z[o]) continue;
      z[o] = h;
      for (let k = 0; k < 3; k++) look[o * 7 + k] = r * col[q[0] * 3 + k] + t * col[q[1] * 3 + k] + s * col[q[2] * 3 + k];
      for (let k = 0; k < 4; k++) look[o * 7 + 3 + k] = mat[q[0] * 4 + k];
    }
  }
  for (let pass = 0; pass < 7; pass++) { // carry the edge a little further out
    const old = z.slice();
    for (let y = 0; y <= GRID; y++) for (let x = 0; x <= GRID; x++) {
      const o = y * W + x;
      if (old[o] > NONE) continue;
      const near = [x > 0 && o - 1, x < GRID && o + 1, y > 0 && o - W, y < GRID && o + W].find((n) => n !== false && old[n] > NONE);
      if (near === undefined) continue;
      z[o] = old[near] - 0.015;
      look.copyWithin(o * 7, near * 7, near * 7 + 7);
    }
  }
  const at = (x, y) => [clamp((x - min.x) / sx, 0, GRID), clamp((y - min.y) / sy, 0, GRID)];
  return {
    depth(x, y) {
      const [u, q] = at(x, y), i = Math.min(GRID - 1, Math.floor(u)), j = Math.min(GRID - 1, Math.floor(q)), o = j * W + i;
      return Math.max(-0.2, lerp(lerp(z[o], z[o + 1], u - i), lerp(z[o + W], z[o + W + 1], u - i), q - j));
    },
    look(x, y) { const [u, q] = at(x, y), o = Math.round(q) * W + Math.round(u); return look.subarray(o * 7, o * 7 + 7); },
  };
}

/** Not a clean cut: how far out the edge of a face is in direction a, 0 is up. */
const jag = (a) => 1 + 0.035 * Math.sin(a * 5 + 1) + 0.02 * Math.sin(a * 11 + 2.5);
/** The part of a head that comes off: an uneven oval from above the brows down to the chin. Everything is seen from the head bone. */
export function zoneOf(kind, map) {
  const e = eyes(kind), low = bounds(kind, 'Head').min.y + 0.045, top = bounds(kind, 'BrowL', 'Head').max.y + 0.02, y = (top + low) / 2, m = bounds(kind, 'Open', 'Head');
  let rx = 0.3;
  while (rx > 0.2 && Math.min(map.depth(rx, y), map.depth(rx, e.y)) < 0.1) rx -= 0.005;
  rx = Math.max(rx, e.x + e.r + 0.02);
  const ry = (top - low) / 2, mouth = { y: (m.min.y + m.max.y) / 2, w: (m.max.x - m.min.x) / 2, h: (m.max.y - m.min.y) / 2 }, gap = { h: Math.max(mouth.h * 0.75, 0.024) };
  gap.y = Math.max(mouth.y, low + 0.05 + gap.h); // room for a lower lip
  gap.w = clamp(mouth.w * 1.25, 0.07, rx * 0.6 * Math.sqrt(1 - ((gap.y - y) / ry) ** 2));
  return {
    e, y, rx, ry, mouth, gap,
    /** A point of it: k from the middle (0) to the edge (1), in direction a. */
    at: (k, a) => [Math.sin(a) * rx * k * jag(a), y + Math.cos(a) * ry * k * jag(a)],
    /** The other way round. */
    polar(px, py) { const u = px / rx, v = (py - y) / ry, a = Math.atan2(u, v); return [Math.hypot(u, v) / jag(a), a]; },
  };
}

// ------------------------------------------------------------------ cutting
/** Cuts away everything where `far` (one number per vertex) is below zero, cleanly along the line in between. lists: { name: [numbers, how many per vertex] }. */
export function trim(lists, ix, far) {
  const out = Object.fromEntries(Object.entries(lists).map(([k, [a, size]]) => [k, [Array.from(a), size]])), more = new Map(), list = [];
  let n = far.length;
  const cut = (p, q) => {
    if (p > q) [p, q] = [q, p];
    const key = p * 1e6 + q;
    if (!more.has(key)) {
      const t = far[p] / (far[p] - far[q]);
      for (const [k, [a, size]] of Object.entries(out)) for (let i = 0; i < size; i++) a.push(k === 'aMat' || k.startsWith('skin') ? a[p * size + i] : lerp(a[p * size + i], a[q * size + i], t));
      more.set(key, n++);
    }
    return more.get(key);
  };
  for (let i = 0; i < ix.length; i += 3) {
    const tri = [ix[i], ix[i + 1], ix[i + 2]], poly = [];
    if (tri.every((p) => far[p] >= 0)) { list.push(...tri); continue; }
    tri.forEach((p, k) => { const q = tri[(k + 1) % 3], a = far[p] >= 0, b = far[q] >= 0; if (a) poly.push(p); if (a !== b) poly.push(cut(p, q)); });
    for (let k = 2; k < poly.length; k++) list.push(poly[0], poly[k - 1], poly[k]);
  }
  return { lists: out, ix: list, n };
}
/** The whole character without the front of the head. */
export function faceless(kind, zone) {
  const { geo } = kind, { position: { array: v, count }, skinIndex: { array: skin } } = geo.attributes, id = boneOf(kind, 'Head'), { p } = kind.bones[id], far = new Float32Array(count).fill(1);
  for (let i = 0; i < count; i++) if (skin[i * 4] === id && v[i * 3 + 2] - p.z > -0.04) far[i] = zone.polar(v[i * 3] - p.x, v[i * 3 + 1] - p.y)[0] - 1;
  const { has } = hard(kind), skins = geo.index.array.filter((_, i) => !has.has(i - (i % 3))); // teeth are somewhere else, see hard()
  const { lists, ix } = trim(Object.fromEntries(Object.entries(geo.attributes).map(([k, a]) => [k, [a.array, a.itemSize]])), skins, far), g = new THREE.BufferGeometry();
  for (const [k, [a, size]] of Object.entries(lists)) { const old = geo.attributes[k]; g.setAttribute(k, new THREE.BufferAttribute(new old.array.constructor(a), size, old.normalized)); }
  g.setIndex(ix);
  return g;
}

// ------------------------------------------------------------------ weaving
const TURN = 72, CORE = 13, GUM = 13;
/** From here to the edge the skin is stretched between mask and head. Further in, the mask holds it. */
const HELD = 0.7;
/** Where it finally tears, in direction a. */
const tear = (a) => 0.94 + 0.035 * Math.sin(a * 7 + 0.6) + 0.015 * Math.sin(a * 17);

/**
 * A thin sheet with two sides and an edge all around, from one with only a front: n vertices, their triangles, and what the outside
 * looks like (seven numbers per vertex: colour, roughness, metalness, glow, type).
 */
export class Sheet {
  constructor(n, ix, look, { raw, rim, rough = 0.16 }) {
    const seen = new Map(), slot = new Map();
    for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const p = ix[i + k], q = ix[i + ((k + 1) % 3)], key = Math.min(p, q) * 1e5 + Math.max(p, q); seen.set(key, seen.has(key) ? null : [p, q]); }
    const hem = [...seen.values()].filter(Boolean); // every edge of the border, with the skin on its left
    for (const e of hem) for (const p of e) if (!slot.has(p)) slot.set(p, slot.size);
    const m = slot.size, all = 2 * (n + m), index = [...ix], col = new Float32Array(all * 3), mat = new Float32Array(all * 4);
    for (let i = 0; i < ix.length; i += 3) index.push(ix[i] + n, ix[i + 2] + n, ix[i + 1] + n);
    for (const [p, q] of hem) { const a = 2 * n + slot.get(p), b = 2 * n + slot.get(q); index.push(a, a + m, b, b, a + m, b + m); }
    const c = [raw, rim].map((q) => new THREE.Color(q)), put = (i, [r, g, b], ...rest) => { col.set([r, g, b], i * 3); mat.set(rest, i * 4); };
    for (let i = 0; i < n; i++) {
      put(i, look.subarray(i * 7, i * 7 + 3), ...look.subarray(i * 7 + 3, i * 7 + 7));
      const k = 0.78 + 0.3 * Math.abs(Math.sin(i * 12.9898));
      put(n + i, [c[0].r * k, c[0].g * k, c[0].b * k], rough, 0, 0, 0);
    }
    for (let i = 0; i < 2 * m; i++) put(2 * n + i, [c[1].r, c[1].g, c[1].b], rough, 0, 0, 0);
    const list = (f) => Int32Array.from(hem, f);
    Object.assign(this, { n, m, all, hem, tris: ix.length / 3, index, col, mat, front: Int32Array.from(ix), hemA: list(([p]) => p), hemB: list(([, q]) => q), slotA: list(([p]) => slot.get(p)), slotB: list(([, q]) => slot.get(q)), slotV: Int32Array.from(slot.keys()) });
  }
  /** A geometry with room for all of it. It gets its shape from lay(). */
  geometry(moves = false) {
    const g = new THREE.BufferGeometry(), dyn = (a) => (moves ? a.setUsage(THREE.DynamicDrawUsage) : a);
    g.setAttribute('position', dyn(new THREE.BufferAttribute(new Float32Array(this.all * 3), 3)));
    g.setAttribute('normal', dyn(new THREE.BufferAttribute(new Float32Array(this.all * 3), 3)));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(this.mat, 4));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(this.index), 1));
    return g;
  }
  /** Put the front vertices at P (three numbers each) and everything else behind and around them. */
  lay(g, P, thick) {
    const { n, m, hemA, hemB, slotA, slotB, slotV, front } = this, pos = g.attributes.position.array, nor = g.attributes.normal.array, live = g.index.array, rim = 6 * n;
    nor.fill(0);
    for (let i = 0; i < front.length; i += 3) {
      if (live[i] === live[i + 1]) continue; // torn
      const a = front[i] * 3, b = front[i + 1] * 3, c = front[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      nor[a] += x; nor[a + 1] += y; nor[a + 2] += z;
      nor[b] += x; nor[b + 1] += y; nor[b + 2] += z;
      nor[c] += x; nor[c + 1] += y; nor[c + 2] += z;
    }
    for (let a = 0, b = 3 * n; a < 3 * n; a += 3, b += 3) {
      const long = Math.sqrt(nor[a] * nor[a] + nor[a + 1] * nor[a + 1] + nor[a + 2] * nor[a + 2]), l = 1 / (long || 1);
      if (!long) nor[a + 2] = 1; // nothing of it is left, but no direction at all would be a white dot on the screen
      const x = nor[a] *= l, y = nor[a + 1] *= l, z = nor[a + 2] *= l;
      nor[b] = -x; nor[b + 1] = -y; nor[b + 2] = -z;
      pos[a] = P[a]; pos[a + 1] = P[a + 1]; pos[a + 2] = P[a + 2];
      pos[b] = P[a] - x * thick; pos[b + 1] = P[a + 1] - y * thick; pos[b + 2] = P[a + 2] - z * thick;
    }
    for (let i = 0; i < hemA.length; i++) { // sideways, away from the skin
      const a = hemA[i] * 3, b = hemB[i] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], ox = y * nor[a + 2] - z * nor[a + 1], oy = z * nor[a] - x * nor[a + 2], oz = x * nor[a + 1] - y * nor[a], p = rim + slotA[i] * 3, q = rim + slotB[i] * 3;
      nor[p] += ox; nor[p + 1] += oy; nor[p + 2] += oz;
      nor[q] += ox; nor[q + 1] += oy; nor[q + 2] += oz;
    }
    for (let k = 0; k < m; k++) {
      const s = rim + k * 3, t = s + m * 3, a = slotV[k] * 3, b = a + n * 3, long = Math.sqrt(nor[s] * nor[s] + nor[s + 1] * nor[s + 1] + nor[s + 2] * nor[s + 2]), l = 1 / (long || 1);
      if (!long) nor[s + 1] = -1;
      for (let i = 0; i < 3; i++) { nor[t + i] = nor[s + i] *= l; pos[s + i] = pos[a + i]; pos[t + i] = pos[b + i]; }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    return g;
  }
}

/** Weave a face over depth(x, y), with holes for eyes and mouth. look(x, y): seven numbers, see Sheet. */
export function weave(zone, depth, look, flesh) {
  const pos = [0, zone.y, depth(0, zone.y)], ix = [], rows = CORE + GUM, id = (r, i) => (r ? 1 + (r - 1) * TURN + (i % TURN) : 0);
  for (let r = 1; r <= rows; r++) for (let i = 0; i < TURN; i++) {
    const [x, y] = zone.at(r <= CORE ? (HELD * r) / CORE : lerp(HELD, 1, (r - CORE) / GUM), (i / TURN) * TAU);
    pos.push(x, y, depth(x, y));
  }
  for (let i = 0; i < TURN; i++) {
    ix.push(0, id(1, i + 1), id(1, i));
    for (let r = 1; r < rows; r++) ix.push(id(r, i), id(r, i + 1), id(r + 1, i), id(r, i + 1), id(r + 1, i + 1), id(r + 1, i));
  }
  const { e, gap: m } = zone, far = new Float32Array(pos.length / 3);
  for (let i = 0; i < far.length; i++) {
    const [x, y] = [pos[i * 3], pos[i * 3 + 1]];
    far[i] = Math.min(e.r * (Math.hypot((Math.abs(x) - e.x) / (e.r * 1.02), (y - e.y) / (e.r * 0.98)) - 1), m.h * (Math.hypot(x / m.w, (y - m.y) / m.h) - 1));
  }
  const cut = trim({ pos: [pos, 3] }, ix, far), P = Float32Array.from(cut.lists.pos[0]), looks = new Float32Array(cut.n * 7), par = new Float32Array(cut.n * 2);
  for (let i = 0; i < cut.n; i++) { looks.set(look(P[i * 3], P[i * 3 + 1]), i * 7); par.set(zone.polar(P[i * 3], P[i * 3 + 1]), i * 2); }
  const sheet = new Sheet(cut.n, cut.ix, looks, flesh), rips = [], rest = [], { tris, hem, front } = sheet;
  // Which triangles give way when it tears, which of them stay on the head
  const side = (v) => par[v * 2] - tear(par[v * 2 + 1]);
  for (let i = 0; i < tris; i++) {
    const v = [0, 1, 2].map((k) => front[i * 3 + k]), s = v.map(side), out = s.filter((q) => q > 0).length;
    if (out === 3) rest.push([i * 3, 3], [(tris + i) * 3, 3]);
    else if (out) { const a = Math.atan2(v.reduce((q, p) => q + Math.sin(par[p * 2 + 1]), 0), v.reduce((q, p) => q + Math.cos(par[p * 2 + 1]), 0)); rips.push({ a, at: [i * 3, (tris + i) * 3] }); }
  }
  hem.forEach(([p, q], i) => { if (side(p) > 0 || side(q) > 0) rest.push([(tris * 2 + i * 2) * 3, 6]); });
  return { sheet, base: P, par, rips, rest, zone };
}

// ------------------------------------------------------------------ hanging
/** What never changes about a point (x, y, z) of a face that hangs, see droop(): [sideways, down because of the pegs, down because of its place, forwards, how far down 0..1]. */
function hang(zone, x, y, z, flat, size) {
  const u = x / zone.rx, h = (1 - (y - zone.y) / zone.ry) / 2, au = Math.abs(u), sag = au < 0.5 ? 0.045 * (1 - (au / 0.5) ** 2) : 0.2 * (au - 0.5) ** 1.3;
  return [u * zone.rx * size * (0.96 - 0.3 * h + 0.16 * h * h), sag * Math.max(0, 1 - h) ** 1.5, h * 2 * zone.ry * size * 1.22, 0.02 + (z - flat) * size * 0.62 + 0.026 * Math.cos(u * 8.2 + h * 1.6) * (0.2 + 0.8 * h), h];
}
/**
 * Where a point of a face is once it hangs from two pegs like laundry: (x, y, z) on the head, seen from between the eyes, in the
 * size of the ride. The pegs are at (0, 0, 0), the outside looks along +z. swing: { f, s } forwards and sideways, as angles of how
 * far down it is, long: how much its own weight pulls it.
 */
export function droop(zone, x, y, z, flat, { f = () => 0, s = () => 0, long = 1, size = 1.2 } = {}) {
  const [X, sag, down, Z, h] = hang(zone, x, y, z, flat, size), D = sag + down * long, a = f(h), b = s(h);
  return [X * Math.cos(b) + Math.sin(b) * D, -D * Math.cos(a) * Math.cos(b) - X * Math.sin(b) * 0.5, Z + Math.sin(a) * D];
}
/** A smooth face without nose and brows: what sticks out further than this is what makes a face. */
export function smooth(zone, depth) {
  const n = 24, ring = Array.from({ length: n }, (_, i) => depth(...zone.at(0.97, (i / n) * TAU))), top = depth(0, zone.e.y + 0.03);
  return (x, y) => {
    const [k, a] = zone.polar(x, y), q = ((a + TAU) % TAU) / TAU * n, i = Math.floor(q), edge = lerp(ring[i % n], ring[(i + 1) % n], q - i);
    return lerp(top, edge, Math.min(1, k) ** 2.2);
  };
}

/**
 * Everything about a woven face that is the same for each guest of a kind, once per kind: a table for each number of a point, how deep the
 * mask is there, where it points (sine, cosine), and the triangles in which holes can start (number, how far in, sine, cosine).
 */
export function ready(woven, flat, deep) {
  const { sheet, par, base, zone } = woven, { n } = sheet, { e } = zone, my = (zone.gap || zone.mouth).y, tri = [];
  const T = woven.tab = Object.fromEntries(['k', 's', 'stays', 'lx', 'my', 'mz', 'in', 'wave', 'suck', 'c', 'c8', 'ridge', 'X', 'sag', 'down', 'Z', 'h', 'lip', 'fall'].map((q) => [q, new Float32Array(n)]));
  woven.dir = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [base[i * 3], base[i * 3 + 1], base[i * 3 + 2]], [k, a] = [par[i * 2], par[i * 2 + 1]], s = clamp((1 - k) / (1 - HELD)), c = 4 * s * (1 - s);
    woven.dir.set([Math.sin(a), Math.cos(a)], i * 2);
    T.k[i] = k; T.s[i] = s; T.stays[i] = k > tear(a) ? 1 : 0;
    T.lx[i] = x * 1.2; T.my[i] = (y - e.y) * 1.2; T.mz[i] = (z - e.z) * 1.2;
    T.in[i] = 0.045 * (1 - k * k); T.wave[i] = a * 3 + k * 9; T.suck[i] = 1 - k ** 6;
    T.c[i] = c; T.c8[i] = c ** 0.8; T.ridge[i] = Math.sin(a * 11 + 1) * 0.6 + Math.sin(a * 23) * 0.4;
    [T.X[i], T.sag[i], T.down[i], T.Z[i], T.h[i]] = hang(zone, x, y, z, flat(x, y), 1.2);
    T.h[i] = clamp(T.h[i]);
    T.lip[i] = Math.sign(y - my) * 0.03 * Math.exp(-((x / 0.11) ** 2) - ((y - my) / 0.08) ** 2);
    T.fall[i] = 0.12 + 0.05 * (1 - (y - zone.y) / zone.ry);
  }
  for (let i = 0; i < sheet.tris; i++) {
    let x = 0, y = 0, k = 0;
    for (let j = 0; j < 3; j++) { const v = sheet.front[i * 3 + j]; k += par[v * 2] / 3; x += woven.dir[v * 2]; y += woven.dir[v * 2 + 1]; }
    const l = Math.hypot(x, y) || 1;
    if (k >= HELD + 0.02) tri.push(i, (1 - k) / (1 - HELD), x / l, y / l);
  }
  woven.tri = Float32Array.from(tri);
  woven.deep = Float32Array.from({ length: n }, (_, i) => deep(T.lx[i], T.my[i]));
  return woven;
}

const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), SWING = new Float32Array(68);
/** One face on its way from the head into the mask and out again. It lives in the space of the ride. */
export class Face {
  /**
   * woven: from weave() and ready(), t0: when the mask starts to pull, t1: when the last bit gives way, pegs: where it hangs
   * in the end, seen from between the eyes. seed: nobody tears like the one before.
   */
  constructor(woven, mat, { t0, t1, pegs, seed = 1 }) {
    Object.assign(this, { woven, t0, t1, pegs });
    const { sheet, par, tri } = woven, { n } = sheet, turn = seed * 0.9;
    this.geo = sheet.geometry(true);
    this.geo.setAttribute('color', new THREE.BufferAttribute(sheet.col.slice(), 3).setUsage(THREE.DynamicDrawUsage)); // it gets pale where it is stretched
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.P = new Float32Array(n * 3);
    // When the skin gives way, by direction: first between the strands
    this.when = (a) => lerp(t0, t1, 0.62 + 0.24 * (0.5 + 0.5 * Math.sin(a * 5 + turn)) + 0.1 * (0.5 + 0.5 * Math.sin(a * 13)));
    this.rips = woven.rips.map((r) => ({ t: this.when(r.a), at: r.at }));
    const holes = Array.from({ length: 5 }, (_, i) => { const a = (-Math.PI / 2 - turn + TAU * i) / 5; return { x: Math.sin(a), y: Math.cos(a), s: 0.4 + 0.16 * Math.sin(i * 2.4 + seed), t: this.when(a) - 0.3 * (t1 - t0) }; });
    for (const h of holes) for (let j = 0; j < tri.length; j += 4) { // they start small, and grow until everything between two strands is gone
      const s = tri[j + 1] - h.s, d = (2 - 2 * (tri[j + 2] * h.x + tri[j + 3] * h.y) + s * s) / 0.1764; // how far away, squared
      if (d < 1) this.rips.push({ t: h.t + 0.3 * (t1 - t0) * Math.max(0, d) ** 0.8, at: [tri[j] * 3, (sheet.tris + tri[j]) * 3] });
    }
    this.rips.sort((a, b) => a.t - b.t);
    this.torn = 0;
    this.tab = { ...woven.tab, when: Float32Array.from({ length: n }, (_, i) => this.when(par[i * 2 + 1])) };
  }
  dispose() { this.geo.dispose(); }
  /**
   * head: matrix from the head bone to the ride. mask: the same for the mask, whose origin is between the eyes. far: how far away it is.
   * suck 0..1, jiggle: a small shake inside the mask. done: seconds since it came off, before that -1. T: time, for what never stops.
   */
  lay({ t, T, head, mask, suck, jiggle, done, calm }) {
    const { woven: { base: B, sheet, zone, rest, deep }, P, tab, pegs, geo, rips } = this, { e } = zone, S = 1.2, col = geo.attributes.color, C = col.array, C0 = sheet.col, h = head.elements, q = m4.copy(mask).elements, live = geo.index.array;
    while (this.torn < rips.length && t > rips[this.torn].t) { for (const i of rips[this.torn].at) live[i] = live[i + 1] = live[i + 2] = 0; this.torn++; geo.index.needsUpdate = true; }
    if (done >= 0 && !this.off) { // nobody sees how the holes close again
      this.off = true;
      C.set(C0);
      col.needsUpdate = true;
      live.set(sheet.index);
      for (const r of this.woven.rips) for (const i of r.at) live[i] = live[i + 1] = live[i + 2] = 0;
      for (const [i, k] of rest) live.fill(0, i, i + k); geo.index.needsUpdate = true; } // nothing of it stays on the head
    const pull = done < 0 && t > this.t0, zr = 0.1;
    // From the middle of the face on the head to the middle of the face in the mask
    const ax = h[4] * zone.y + h[8] * zr + h[12], ay = h[5] * zone.y + h[9] * zr + h[13], az = h[6] * zone.y + h[10] * zr + h[14], ly = (zone.y - e.y) * S, lz = (zr - e.z) * S;
    const bx = q[4] * ly + q[8] * lz + q[12], by = q[5] * ly + q[9] * lz + q[13], bz = q[6] * ly + q[10] * lz + q[14], far = Math.hypot(bx - ax, by - ay, bz - az), thin = clamp(far / 0.8), thin8 = 0.58 * thin ** 0.8;
    const loose = done < 0 ? 0 : 1, w = calm ? 0.35 : 1, tau = Math.max(0, done - 0.2), n = P.length / 3, TT = T * 47, down = tab.down;
    if (loose) { // how it swings, at 17 heights from the pegs to the chin: [cos, sin] forwards and sideways
      const f0 = 0.85 * w * Math.exp(-1.7 * tau), s0 = 0.55 * w * Math.exp(-1.5 * tau);
      for (let i = 0; i <= 16; i++) {
        const d = i / 16, f = f0 * Math.sin(Math.max(0, tau - d * 0.1) * 7.4) + 0.045 * w * Math.sin(T * 1.7 - d * 1.4) + 0.03, s = s0 * Math.sin(Math.max(0, tau - d * 0.12) * 5.8) + 0.05 * w * Math.sin(T * 1.2 - d * 1.2);
        SWING[i * 4] = Math.cos(f); SWING[i * 4 + 1] = Math.sin(f); SWING[i * 4 + 2] = Math.cos(s); SWING[i * 4 + 3] = Math.sin(s);
      }
    }
    const long = 1 + (done > 0.2 ? 0.32 * Math.exp(-2.8 * tau) * Math.cos(tau * 11) : 0.32) * w, talk = loose && ramp(done, 1.2, 1.8) * Math.max(0, Math.sin(T * 2.3) * Math.sin(T * 0.8 + 1)) * w;
    for (let i = 0, o = 0; i < n; i++, o += 3) {
      const k = tab.k[i], s = tab.s[i];
      let lx = tab.lx[i], my = tab.my[i], mz = Math.min(tab.mz[i] + suck * (tab.in[i] + (jiggle ? jiggle * Math.sin(tab.wave[i] + TT) : 0)), deep[i]);
      if (loose) { // slides out of the mask, falls, and swings until it is still
        const fall = done >= 0.5 ? 1 : ramp(done, tab.fall[i], 0.5);
        if (fall > 0) {
          const g = tab.h[i] * 16, j = Math.min(15, Math.floor(g)), v = g - j, u = j * 4, cf = lerp(SWING[u], SWING[u + 4], v), sf = lerp(SWING[u + 1], SWING[u + 5], v), cs = lerp(SWING[u + 2], SWING[u + 6], v), ss = lerp(SWING[u + 3], SWING[u + 7], v), D = tab.sag[i] + down[i] * long, X = tab.X[i];
          lx = lerp(lx, X * cs + ss * D, fall);
          my = lerp(my, -D * cf * cs - X * ss * 0.5 + pegs[1] + tab.lip[i] * talk, fall);
          mz = lerp(mz, tab.Z[i] + sf * D + pegs[2], fall);
        }
      }
      const ix = q[0] * lx + q[4] * my + q[8] * mz + q[12], iy = q[1] * lx + q[5] * my + q[9] * mz + q[13], iz = q[2] * lx + q[6] * my + q[10] * mz + q[14];
      if (loose || (k <= HELD && pull)) { P[o] = ix; P[o + 1] = iy; P[o + 2] = iz; continue; }
      const x = B[o], y = B[o + 1], z = B[o + 2], hx = h[0] * x + h[4] * y + h[8] * z + h[12], hy = h[1] * x + h[5] * y + h[9] * z + h[13], hz = h[2] * x + h[6] * y + h[10] * z + h[14];
      if (!pull) { const g = suck * tab.suck[i]; P[o] = lerp(hx, ix, g); P[o + 1] = lerp(hy, iy, g); P[o + 2] = lerp(hz, iz, g); continue; }
      // Chewing gum: thin in the middle, with ridges along the pull, and it sags
      const c = tab.c[i], ridge = tab.ridge[i], neck = 1 - thin8 * tab.c8[i] + 0.12 * thin * c * ridge, pale = thin * c * (0.62 + 0.24 * ridge);
      for (let j = o; j < o + 3; j++) C[j] = C0[j] + (0.42 - 0.55 * C0[j]) * pale;
      const mx = lerp(ax, bx, s), ny = lerp(ay, by, s), nz = lerp(az, bz, s);
      let px = mx + (lerp(hx, ix, s) - mx) * neck, py = ny + (lerp(hy, iy, s) - ny) * neck - 0.05 * thin * c, pz = nz + (lerp(hz, iz, s) - nz) * neck;
      if (t > tab.when[i]) { const r = snap(t - tab.when[i]), on = tab.stays[i]; px = lerp(px, on ? hx : ix, r); py = lerp(py, on ? hy : iy, r); pz = lerp(pz, on ? hz : iz, r); }
      P[o] = px; P[o + 1] = py; P[o + 2] = pz;
    }
    if (pull) col.needsUpdate = true;
    sheet.lay(geo, P, 0.013 - 0.006 * (loose ? 0 : thin));
  }
}

// ------------------------------------------------------------------ strands
const RINGS = 15, SIDES = 7;
/** Thick strings of gum between head and mask. They get thinner and thinner, beads run together on them, and one after the other snaps. */
export class Gum {
  /** The last three strands hold on until t1. into(x, y, z): from between the eyes, in the size of the ride, to a place inside the steel. */
  constructor(woven, mat, { t0, t1, skin, goo, into, count = 13, seed = 1 }) {
    const { zone, base, par, dir } = woven, { e } = zone, r = (i, s) => { const v = Math.sin(i * 127.1 + (s + seed) * 311.7) * 43758.5453; return v - Math.floor(v); };
    this.t0 = t0;
    this.zone = zone;
    this.list = Array.from({ length: count }, (_, i) => {
      const a = ((i + 0.5 + (r(i, 1) - 0.5) * 0.7) / count) * TAU, u = Math.sin(a), v = Math.cos(a), near = (k) => { let best = 0, d = 99; for (let j = 0; j < par.length; j += 2) { const f = par[j] - k, e = f * f + 2 - 2 * (dir[j] * u + dir[j + 1] * v); if (e < d) { d = e; best = j / 2; } } return [0, 1, 2].map((q) => base[best * 3 + q]); }, [x, y, z] = near(tear(a) - 0.05).map((q, i) => (q - [0, e.y, e.z][i]) * 1.2);
      return { a, head: near(0.985), mask: into(x, y, z), r: 0.013 + 0.012 * r(i, 2), snap: lerp(t0, t1, 0.68 + 0.29 * r(i, 3)), wet: r(i, 4) * TAU, tail: 0.05 + 0.08 * r(i, 5) };
    });
    [...this.list].sort((p, q) => q.r - p.r).slice(0, 3).forEach((s) => { s.snap = t1; s.r *= 1.15; });
    this.snaps = this.list.map((s) => s.snap);
    const n = count * RINGS * SIDES, ix = [], col = new Float32Array(n * 3), look = new Float32Array(n * 4), ends = new THREE.Color(skin), mid = new THREE.Color(goo), c = new THREE.Color();
    for (let k = 0; k < count; k++) for (let j = 0; j < RINGS; j++) for (let i = 0; i < SIDES; i++) {
      const v = (k * RINGS + j) * SIDES, s = j / (RINGS - 1);
      c.copy(ends).lerp(mid, 0.25 + 0.75 * Math.sin(s * Math.PI) ** 0.6);
      col.set([c.r, c.g, c.b], (v + i) * 3);
      look.set([0.09, 0, 0.1, 0], (v + i) * 4);
      if (j < RINGS - 1) { const p = v + i, q = v + ((i + 1) % SIDES); ix.push(p, q, p + SIDES, q, q + SIDES, p + SIDES); }
    }
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(look, 4));
    g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }
  dispose() { this.geo.dispose(); }
  /** head, mask: matrices into the ride, see Face. steel: the same for the mask as it is drawn. */
  lay({ t, T, head, mask, steel, calm }) {
    const { list, geo, zone: { y, e }, t0 } = this, S = 1.2, pos = geo.attributes.position.array, nor = geo.attributes.normal.array, A = v3, Bq = new THREE.Vector3(), CA = new THREE.Vector3(0, y, 0.1).applyMatrix4(head), CB = new THREE.Vector3(0, (y - e.y) * S, (0.1 - e.z) * S).applyMatrix4(mask);
    const thin = clamp(CA.distanceTo(CB) / 0.8), grow = ramp(t, t0 + 0.05, t0 + 0.4), path = new Float32Array(RINGS * 3), p = new THREE.Vector3(), dir = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), up = new THREE.Vector3(0.3, 0.2, 1);
    list.forEach((g, k) => {
      A.set(...g.head).applyMatrix4(head);
      Bq.set(...g.mask).applyMatrix4(steel);
      const cut = t - g.snap, back = cut > 0 ? Math.exp(-7 * cut) * (0.6 + 0.4 * Math.cos(cut * 24)) : 1, hang = cut > 0 ? 1 - Math.exp(-6 * cut) : 0, sway = calm ? 0 : 1;
      for (let j = 0; j < RINGS; j++) {
        const s = j / (RINGS - 1), c = 4 * s * (1 - s), neck = 1 - 0.46 * thin * c ** 0.8;
        p.lerpVectors(A, Bq, s);
        const mx = lerp(CA.x, CB.x, s), my = lerp(CA.y, CB.y, s), mz = lerp(CA.z, CB.z, s);
        p.set(mx + (p.x - mx) * neck, my + (p.y - my) * neck - (0.05 + 0.06 * (g.tail * 8)) * thin * c, mz + (p.z - mz) * neck);
        p.y += sway * 0.006 * c * Math.sin(T * 31 + g.wet) * thin;
        if (cut > 0) { // both halves shoot back, then they hang
          const low = s < 0.5, o = low ? A : Bq, d = low ? s * 2 : (1 - s) * 2;
          p.sub(o).multiplyScalar(back).add(o);
          p.x += hang * Math.sin(T * 2.2 * sway + g.wet) * 0.014 * d;
          p.y -= hang * g.tail * d * (1 + 0.5 * Math.sin(clamp(cut / 0.5) * Math.PI));
          p.z += hang * 0.012 * d;
        }
        path.set([p.x, p.y, p.z], j * 3);
      }
      for (let j = 0; j < RINGS; j++) {
        const s = j / (RINGS - 1), o = (j ? j - 1 : 0) * 3, q = Math.min(RINGS - 1, j + 1) * 3, gap = cut > 0 && Math.abs(j - (RINGS - 2) / 2) < 1, d = cut > 0 ? (s < 0.5 ? s * 2 : (1 - s) * 2) : 0;
        dir.set(path[q] - path[o], path[q + 1] - path[o + 1], path[q + 2] - path[o + 2]).normalize();
        u.crossVectors(dir, up).normalize();
        w.crossVectors(dir, u);
        const bead = 1 + (0.25 + 0.75 * thin) * 0.55 * Math.sin(s * 15 + g.wet + T * 1.4 * sway) * Math.sin(s * Math.PI), ends = 1 + 0.9 * (1 - Math.sin(clamp(s, 0.02, 0.98) * Math.PI)) ** 2;
        const size = g.r * grow * (gap ? 0 : cut > 0 ? 0.55 + 0.75 * Math.exp(-(((d - 0.86) / 0.16) ** 2)) : lerp(1, 0.42, thin) * bead * ends);
        for (let i = 0; i < SIDES; i++) {
          const a = (i / SIDES) * TAU, v = ((k * RINGS + j) * SIDES + i) * 3, x = u.x * Math.cos(a) + w.x * Math.sin(a), yy = u.y * Math.cos(a) + w.y * Math.sin(a), z = u.z * Math.cos(a) + w.z * Math.sin(a);
          nor[v] = x; nor[v + 1] = yy; nor[v + 2] = z;
          pos[v] = path[j * 3] + x * size; pos[v + 1] = path[j * 3 + 1] + yy * size; pos[v + 2] = path[j * 3 + 2] + z * size;
        }
      }
    });
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  }
}

/** A sheet that never moves, for walls and plates. shape(x, y, z, i): where each point goes. back: somebody can see it from behind. */
export function still(woven, shape, thick = 0.014, back = true) {
  const { sheet, base } = woven, P = new Float32Array(sheet.n * 3), g = sheet.geometry(), live = g.index.array;
  for (let i = 0; i < sheet.n; i++) P.set(shape(base[i * 3], base[i * 3 + 1], base[i * 3 + 2], i), i * 3);
  for (const r of woven.rips) for (const i of r.at) live[i] = live[i + 1] = live[i + 2] = 0;
  for (const [i, k] of woven.rest) live.fill(0, i, i + k);
  sheet.lay(g, P, thick);
  const list = [];
  for (let i = 0; i < live.length; i += 3) if (live[i] !== live[i + 1] && (back || i < sheet.tris * 3 || i >= sheet.tris * 6)) list.push(live[i], live[i + 1], live[i + 2]);
  const { col, mat } = sheet;
  g.setIndex(list);
  g.setAttribute('color', new THREE.BufferAttribute(col.slice(), 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(mat.slice(), 4));
  return g;
}
