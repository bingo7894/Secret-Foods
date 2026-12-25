// Painted toy surfaces and the "uber" material, so the game needs no texture downloads.
// House style: clean flat colour, big shapes, soft bevels. No grain or dirt, they turn to noise at play distance.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ------------------------------------------------------------------ tileable noise
const hash = (x, y, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const fade = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const step = (a, b, v) => fade(clamp((v - a) / (b - a)));
/** Value noise that repeats every `n` cells, so textures tile without seams. */
function noise(u, v, n, s = 0) {
  const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y), fx = fade(x - xi), fy = fade(y - yi);
  const w = (i) => ((i % n) + n) % n;
  return mix(
    mix(hash(w(xi), w(yi), s), hash(w(xi + 1), w(yi), s), fx),
    mix(hash(w(xi), w(yi + 1), s), hash(w(xi + 1), w(yi + 1), s), fx), fy);
}
const fbm = (u, v, n, s = 0) => noise(u, v, n, s) * 0.55 + noise(u, v, n * 2, s + 1) * 0.28 + noise(u, v, n * 4, s + 2) * 0.17;
const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

// ------------------------------------------------------------------ the set falls from the sky
// At the start of a level every piece of the set drops into its place. All pieces of a kind are one mesh, so the shader does it:
// `aDrop` is when a piece starts to fall, `uDrop` what time it is now. Geometry without aDrop starts at 0.
export const DROP = { value: 1e3 };
export const FALL_TIME = 0.5;
/** Height above its place, `q` seconds after a piece was let go. The shader below does the same. */
export const fallen = (q) => (q < 0 ? 60 : q < FALL_TIME ? 15 * (1 - (q / FALL_TIME) ** 2) : q > 2 ? 0 : 0.34 * Math.exp(-(q - FALL_TIME) * 9) * Math.abs(Math.sin((q - FALL_TIME) * 14)));
const FALL_HEAD = 'attribute float aDrop; uniform float uDrop;\n';
const FALL = `
{ float q = uDrop - aDrop, l = q - 0.5;
  float y = q < 0.0 ? 60.0 : q < 0.5 ? 15.0 * (1.0 - q * q * 4.0) : q > 2.0 ? 0.0 : 0.34 * exp(-l * 9.0) * abs(sin(l * 14.0));
  transformed += transpose(mat3(modelMatrix)) * vec3(0.0, y, 0.0); }`;
/** Let a stock material take part. */
export function falls(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDrop = DROP;
    sh.vertexShader = FALL_HEAD + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${FALL}`);
  };
  m.customProgramCacheKey = () => 'bh-falls';
  return m;
}
/** Shadows of falling pieces. */
export const fallShadow = falls(new THREE.MeshDepthMaterial());

// ------------------------------------------------------------------ baked surfaces
/** `fn(u, v, o)` fills o with [r, g, b (0-255), shade, height 0-1, roughness 0-1]. It runs a quarter of a million times, so it makes no arrays. */
function surface(size, metres, bump, fn, extra = {}) {
  const make = () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    return { c, ctx, img: ctx.createImageData(size, size) };
  };
  const col = make(), h = new Float32Array(size * size), o = new Float64Array(6), { data } = col.img;
  let rough = 1; // one value per surface: the shiniest part, which is the tile face
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    fn(x / size, y / size, o);
    data[i * 4] = o[0] * o[3];
    data[i * 4 + 1] = o[1] * o[3];
    data[i * 4 + 2] = o[2] * o[3];
    data[i * 4 + 3] = 255;
    h[i] = o[4];
    if (o[5] < rough) rough = o[5];
  }
  const nor = bump && make(), last = size - 1; // sizes are powers of two, so & last wraps around
  if (bump) for (let y = 0, i = 0, d = nor.img.data; y < size; y++) for (let x = 0, row = y * size, up = ((y - 1) & last) * size, down = ((y + 1) & last) * size; x < size; x++, i += 4) {
    const dx = (h[row + ((x - 1) & last)] - h[row + ((x + 1) & last)]) * bump, dy = (h[down + x] - h[up + x]) * bump, l = 127 / Math.sqrt(dx * dx + dy * dy + 1);
    d[i] = dx * l + 128;
    d[i + 1] = dy * l + 128;
    d[i + 2] = l + 128;
    d[i + 3] = 255;
  }
  const tex = ({ c, ctx, img }, srgb) => {
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / metres, 1 / metres); // UVs are in metres
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return falls(new THREE.MeshStandardMaterial({ map: tex(col, true), normalMap: nor ? tex(nor) : null, roughness: rough, ...extra }));
}

/** One dot of a surface. */
function put(o, c, shade, height, rough) { o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = shade; o[4] = height; o[5] = rough; }
/**
 * Rounded tiles with a painted bevel: light along the far edge, shade along the near one.
 * `rows` differs from `n` for bricks; `drift` is how much neighbouring tiles vary in brightness.
 */
function tiles(n, colors, { grout = '#8d8578', gap = 0.03, round = 0.1, gloss = 0.4, seed = 1, brickOffset = 0, rows = n, drift = 0.07 } = {}) {
  const cs = colors.map(rgb), g = rgb(grout), k = rows / n; // k: tile height in tile widths is 1 / k
  const hx = 0.5 - gap / 2 - round, hy = 0.5 / k - gap / 2 - round;
  let tile = -1, id = 0, c = g; // of the dot before this one
  return (u, v, o) => {
    const row = Math.floor(v * rows), uu = u * n + (row % 2) * brickOffset, ix = ((Math.floor(uu) % n) + n) % n;
    const qx = Math.abs(uu - Math.floor(uu) - 0.5) - hx, qy = Math.abs(v * rows - row - 0.5) / k - hy, ax = Math.max(qx, 0), ay = Math.max(qy, 0);
    const d = Math.sqrt(ax * ax + ay * ay) + Math.min(Math.max(qx, qy), 0) - round; // < 0 inside
    if (d > 0) return put(o, g, 1, 0, 0.9);
    if (tile !== row * n + ix) { tile = row * n + ix; id = hash(ix, row, seed); c = cs[cs.length === 2 ? (ix + row) % 2 : Math.floor(id * cs.length)]; }
    const flat = 1 - drift / 2 + id * drift + (0.5 - v * rows + row) * 0.05, side = (v * rows - row - 0.5) * 2; // canvas v runs downwards
    if (d <= -0.07) return put(o, c, flat, 1, gloss);
    put(o, c, flat - (1 - step(0, 0.07, -d)) * side * 0.13, step(0, 0.06, -d), gloss);
  };
}
/** Two or three flat tones in big soft-edged patches, like gouache. */
const patches = (colors, n, seed, edge = 0.03) => {
  const cs = colors.map(rgb);
  return (u, v, o) => {
    const p = fbm(u, v, n, seed), t = p * 1.5 - 0.25, i = clamp(Math.floor(t * cs.length), 0, cs.length - 1), f = step(1 - edge * cs.length, 1, t * cs.length - i);
    const a = cs[i], b = cs[Math.min(i + 1, cs.length - 1)];
    put(o, a, 1, 0, 0.85);
    for (let k = 0; k < 3; k++) o[k] = mix(a[k], b[k], f);
  };
};
const matte = (m) => new THREE.MeshLambertMaterial({ map: m.map });

const PAINT = {
  dining: () => surface(512, 3, 1.6, tiles(4, ['#7fd3bd', '#fff3da'], { grout: '#d9c9a8', gap: 0.022, round: 0.06, gloss: 0.3, seed: 3 })),
  restroom: () => surface(512, 2, 1.6, tiles(4, ['#6fc3ec', '#eefaff'], { grout: '#b4d6e4', gap: 0.03, round: 0.07, gloss: 0.26, seed: 8 })),
  kitchen: () => surface(512, 2.4, 1.6, tiles(4, ['#e58a5a', '#dc7d50', '#eb9665', '#e2834f'], { grout: '#b05f3f', gap: 0.035, round: 0.08, gloss: 0.42, seed: 14 })),
  wall: () => surface(512, 1.6, 1.8, tiles(4, ['#fff0d2', '#ffecc8', '#fff4dc'], { grout: '#e0c697', gap: 0.035, round: 0.07, gloss: 0.4, seed: 21, rows: 8, brickOffset: 0.5, drift: 0.05 })),
  brick: () => surface(512, 2, 2.6, tiles(4, ['#d9694c', '#c95a42', '#e27a58', '#cf6247'], { grout: '#f0c9a4', gap: 0.05, round: 0.09, gloss: 0.8, seed: 33, rows: 8, brickOffset: 0.5, drift: 0.1 })),
  alley: () => surface(512, 4, 1.8, tiles(4, ['#7b7a9c', '#8584a8', '#737294', '#8d8bb0'], { grout: '#56557a', gap: 0.045, round: 0.13, gloss: 0.8, seed: 51, rows: 6, brickOffset: 0.5, drift: 0.08 })),
  walk: () => surface(256, 1.5, 1.6, tiles(1, ['#d8cdbf'], { grout: '#a99c90', gap: 0.03, round: 0.05, gloss: 0.85, seed: 70 })),
  // Ground fills a third of the screen, so it gets the cheap material.
  street: () => matte(surface(256, 9, 0, patches(['#5c5f7e', '#626585', '#696c8c'], 3, 61))),
  grass: () => matte(surface(256, 7, 0, patches(['#5fb64a', '#6dc452', '#7fd05c'], 4, 81))),
  dirt: () => matte(surface(256, 5, 0, patches(['#b98a5c', '#c69668', '#ab7c50'], 4, 84))),
  // Seaside
  diningBeach: () => surface(512, 3, 1.6, tiles(4, ['#ffcf86', '#fff7e4'], { grout: '#e8cfa0', gap: 0.022, round: 0.06, gloss: 0.32, seed: 5 })),
  wallBeach: () => surface(512, 1.6, 1.8, tiles(4, ['#ffffff', '#f3fbff', '#fffaf0'], { grout: '#c9e2ea', gap: 0.035, round: 0.07, gloss: 0.4, seed: 23, rows: 8, brickOffset: 0.5, drift: 0.05 })),
  deck: () => surface(512, 2.4, 1.8, tiles(2, ['#dba46a', '#cf965c', '#e6b27a', '#c98e56'], { grout: '#8a5a38', gap: 0.014, round: 0.025, gloss: 0.7, seed: 40, rows: 12, brickOffset: 0.5, drift: 0.09 })),
  sand: () => matte(surface(256, 7, 0, patches(['#f0d193', '#f5dca4', '#f9e6b8'], 4, 91))),
  sea: () => matte(surface(256, 8, 0, patches(['#22a7c4', '#2fb8cf', '#49cbd9'], 4, 95))),
  // Moon
  diningMoon: () => surface(512, 3, 1.6, tiles(4, ['#a898e6', '#efe8ff'], { grout: '#8678bd', gap: 0.022, round: 0.06, gloss: 0.26, seed: 6 })),
  kitchenMoon: () => surface(512, 2.4, 1.6, tiles(4, ['#6f83c6', '#6779ba', '#7a90d2', '#6c80c2'], { grout: '#465290', gap: 0.035, round: 0.08, gloss: 0.34, seed: 16 })),
  panel: () => surface(512, 2.4, 1.8, tiles(2, ['#e9e4fb', '#ded6f5', '#f2eeff'], { grout: '#a398cc', gap: 0.02, round: 0.05, gloss: 0.35, seed: 27, rows: 5, brickOffset: 0.5, drift: 0.05 })),
  // Castle
  diningCastle: () => surface(512, 3, 1.6, tiles(4, ['#c9566a', '#ffe6c4'], { grout: '#e0b896', gap: 0.022, round: 0.06, gloss: 0.32, seed: 7 })),
  kitchenCastle: () => surface(512, 2.6, 1.8, tiles(3, ['#93a3c4', '#8797ba', '#9fafce', '#8c9cbe'], { grout: '#5d6a92', gap: 0.04, round: 0.1, gloss: 0.5, seed: 18, rows: 4, brickOffset: 0.5 })),
  wallCastle: () => surface(512, 1.9, 2, tiles(3, ['#e3d9ee', '#d8cce6', '#ece4f4', '#d2c5e2'], { grout: '#a494ba', gap: 0.045, round: 0.09, gloss: 0.6, seed: 29, rows: 6, brickOffset: 0.5, drift: 0.07 })),
  cellar: () => surface(512, 2.4, 2, tiles(4, ['#7d6ea0', '#87789f', '#74659a', '#8f80ab'], { grout: '#4f4274', gap: 0.05, round: 0.12, gloss: 0.7, seed: 53, rows: 6, brickOffset: 0.5, drift: 0.1 })),
  cellarWall: () => surface(512, 1.6, 2, tiles(4, ['#8a79ad', '#7f6ea4', '#9484b6'], { grout: '#55477c', gap: 0.05, round: 0.1, gloss: 0.7, seed: 57, rows: 8, brickOffset: 0.5, drift: 0.1 })),
  yard: () => surface(512, 2.2, 1.8, tiles(5, ['#b9aec6', '#ada2bc', '#c5bbd0', '#a69ab6'], { grout: '#8a9a6a', gap: 0.07, round: 0.2, gloss: 0.8, seed: 59, brickOffset: 0.5, rows: 5, drift: 0.1 })),
  moor: () => matte(surface(256, 7, 0, patches(['#7a8f4a', '#8b9e50', '#a3ad58'], 4, 83))),
  // Night fair
  ring: () => { // sawdust
    const [a, b, c] = ['#eebd74', '#f8d79b', '#c98a45'].map(rgb);
    return surface(512, 3.2, 1.3, (u, v, o) => {
      const t = step(0.3, 0.7, fbm(u, v, 4, 71)), light = step(0.74, 0.86, noise(u, v, 72, 72)), dark = step(0.8, 0.9, noise(u, v, 46, 74));
      put(o, a, 1, 0.3 + 0.5 * light - 0.3 * dark, 0.9);
      for (let k = 0; k < 3; k++) o[k] = mix(mix(mix(a[k], b[k], t), 255, light * 0.4), c[k], dark * 0.55);
    });
  },
  midway: () => surface(512, 2.2, 1.8, tiles(5, ['#8c84bd', '#7f77b0', '#9a92ca', '#867eb6'], { grout: '#5a5290', gap: 0.07, round: 0.2, gloss: 0.7, seed: 63, brickOffset: 0.5, rows: 5, drift: 0.1 })),
  wallTent: () => { // striped canvas, a little fuller in the middle of every stripe
    const cs = ['#e4454f', '#fff0d4'].map(rgb);
    return surface(512, 1.6, 1.2, (u, _, o) => {
      const s = u * 4, i = Math.floor(s), edge = Math.min(s - i, 1 - s + i);
      put(o, cs[i % 2], 0.88 + 0.13 * step(0, 0.35, edge), step(0, 0.4, edge) * 0.6, 0.78);
    });
  },
  fairground: () => matte(surface(256, 8, 0, patches(['#4c4880', '#55518b', '#5f5a97'], 4, 65))),
  // Night shop
  market: () => surface(512, 3, 1.8, tiles(4, ['#8a5a9c', '#7a4c8e', '#9466a6', '#82539a'], { grout: '#4c2c5e', gap: 0.03, round: 0.09, gloss: 0.5, seed: 61 })),
  wallMarket: () => surface(512, 1.6, 1.8, tiles(2, ['#4f78a8', '#46709f', '#5b84b3'], { grout: '#2f4d78', gap: 0.03, round: 0.03, gloss: 0.6, seed: 44, rows: 7, brickOffset: 0.5, drift: 0.08 })),
  moon: () => matte(surface(256, 7, 0, patches(['#837da0', '#918bae', '#9f99ba'], 4, 99))),
};
/** Each surface is painted on first use and then kept, so a world only pays for its own floors. */
export function makeSurfaces() {
  const made = {};
  return new Proxy(made, { get: (_, name) => (made[name] ??= PAINT[name]()) });
}

/** UVs in metres taken from world position, so tiles line up across every wall and floor. */
export function worldUV(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    uv[i * 2] = ax > ay && ax > az ? -p.getZ(i) * Math.sign(n.getX(i)) : p.getX(i);
    uv[i * 2 + 1] = ay >= ax && ay >= az ? -p.getZ(i) : p.getY(i);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// ------------------------------------------------------------------ baked floor light
/**
 * Contact shadows plus light pools for the whole map in one texture. Drawn as a 2x multiply
 * overlay, it replaces many real lights and an ambient-occlusion pass. `pieces`: rectangles [x0, x1, z0, z1, height]
 * to lay it on when the floor is not one flat sheet.
 */
export function bakeFloorLight(rect, boxes, lights, clearFraction, base, pieces) {
  const S = 14, w = Math.round(rect.w * S), d = Math.round(rect.d * S);
  let occ = new Float32Array(w * d);
  for (const b of boxes) {
    const x0 = Math.max(0, Math.floor((b.x - b.w / 2 - rect.x) * S)), x1 = Math.min(w, Math.ceil((b.x + b.w / 2 - rect.x) * S));
    const z0 = Math.max(0, Math.floor((b.z - b.d / 2 - rect.z) * S)), z1 = Math.min(d, Math.ceil((b.z + b.d / 2 - rect.z) * S));
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) occ[z * w + x] = 1;
  }
  const blur = (src, r) => { // every row, then every column. A sum that moves along: one value comes in, one goes out
    for (const [lines, next, n, on] of [[d, w, w, 1], [w, 1, d, w]]) {
      const out = new Float32Array(w * d);
      for (let i = 0; i < lines; i++) {
        const a = i * next, z = a + (n - 1) * on;
        let s = src[a] * (r + 1);
        for (let k = 1; k <= r; k++) s += src[Math.min(a + k * on, z)];
        for (let k = 0, p = a; k < n; k++, p += on) {
          out[p] = s / (2 * r + 1);
          s += src[Math.min(p + (r + 1) * on, z)] - src[Math.max(p - r * on, a)];
        }
      }
      src = out;
    }
    return src;
  };
  const near = blur(blur(occ, 2), 2), far = blur(blur(occ, 7), 6);
  const data = new Uint8Array(w * d * 4);
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const i = z * w + x, px = rect.x + (x + 0.5) / S, pz = rect.z + (z + 0.5) / S;
    const l = [...base];
    for (const L of lights) {
      const q = ((px - L.x) ** 2 + (pz - L.z) ** 2) / (L.r * L.r);
      if (q > 4) continue;
      const vis = L.open || clearFraction(L.x, L.z, px, pz) > 0.985 ? 1 : 0.12;
      for (let k = 0; k < 3; k++) l[k] += L.c[k] * Math.exp(-q * 1.6) * vis;
    }
    const ao = (1 - near[i] * 0.5) * (1 - far[i] * 0.55);
    for (let k = 0; k < 3; k++) data[i * 4 + k] = clamp((l[k] * ao) / 2) * 255;
    data[i * 4 + 3] = 255;
  }
  // Soften the hard edges of light coming through doorways.
  for (let k = 0; k < 3; k++) {
    let ch = new Float32Array(w * d);
    for (let i = 0; i < w * d; i++) ch[i] = data[i * 4 + k];
    ch = blur(ch, 1);
    for (let i = 0; i < w * d; i++) data[i * 4 + k] = ch[i];
  }
  const t = new THREE.DataTexture(data, w, d);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({
    map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor,
  }), show = mat.userData.show = { value: 1 }; // fades in once the room stands
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uShow = show;
    sh.fragmentShader = 'uniform float uShow;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(0.5), diffuseColor.rgb, uShow);');
  };
  const pos = [], uv = [], idx = [];
  for (const [x0, x1, z0, z1, y = 0] of pieces || [[rect.x, rect.x + rect.w, rect.z, rect.z + rect.d]]) {
    const n = pos.length / 3;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { pos.push(x, y + 0.014, z); uv.push((x - rect.x) / rect.w, (z - rect.z) / rect.d); } // row 0 of the data is the north edge
    idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, mat);
  m.renderOrder = -5;
  return m;
}

// ------------------------------------------------------------------ uber material
// Every model is baked to one geometry whose vertices carry colour, roughness, metalness, glow and
// surface type. A character is then a single draw call instead of forty.
const T = { plain: 0, fur: 1, wood: 2, metal: 3, cloth: 4, meat: 5 };
function look(name, m) {
  const r = m.roughness, k = m.metalness;
  if (/Fur|Cream$|Snout/.test(name)) return [0.7, 0, 0, T.fur];
  if (/Wood|Butcher|Crate/.test(name)) return [0.6, 0, 0, T.wood];
  if (/Chrome/.test(name)) return [0.2, 0.85, 0, T.plain];
  if (/Steel|PanIron/.test(name)) return [Math.max(r, 0.38), 0.6, 0, T.metal];
  if (/Gold$/.test(name) && !/Ember/.test(name)) return [0.24, 1, 0, T.plain];
  if (/FireGlow/.test(name)) return [0.5, 0, 1.7, T.plain];
  if (/EmberGold|AlienGlow|AlienGem/.test(name)) return [0.3, 0, 1.5, T.plain];
  if (/Suit|Jacket|Sleeve|Coat|Pants|Cap$|Accent/.test(name)) return [0.66, 0, 0, T.cloth];
  if (/Meat|Steak/.test(name)) return [0.34, 0, 0, T.meat];
  if (/Vinyl/.test(name)) return [0.24, 0, 0, T.plain];
  if (/Ceramic|PlateWhite/.test(name)) return [0.12, 0, 0, T.plain];
  return [r, k, 0, T.plain];
}

/** Stamp one look on a geometry so it can be merged with baked models. Colours painted on the vertices are tinted by `color`. */
export function part(geo, color, rough = 0.6, metal = 0, glow = 0, type = 'plain') {
  const g = geo.index ? geo : geo.clone(), n = g.attributes.position.count, old = g.attributes.color;
  const { r, g: green, b } = color.isColor ? color : new THREE.Color(color), kind = T[type] ?? type, col = new Float32Array(n * 3), mat = new Float32Array(n * 4);
  for (let i = 0, p = 0, q = 0; i < n; i++) {
    col[p++] = old ? r * old.getX(i) : r;
    col[p++] = old ? green * old.getY(i) : green;
    col[p++] = old ? b * old.getZ(i) : b;
    mat[q++] = rough; mat[q++] = metal; mat[q++] = glow; mat[q++] = kind;
  }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
  if (!g.index) g.setIndex(new THREE.BufferAttribute((n > 65535 ? Uint32Array : Uint16Array).from({ length: n }, (_, i) => i), 1));
  return g;
}
export const merge = (list) => mergeGeometries(list);

/** One mesh of a loaded .glb as a mergeable geometry, moved by `matrix`. */
export function paint(mesh, matrix, recolor) {
  const c = mesh.material.color.clone();
  if (/FireGlow/.test(mesh.material.name)) c.set('#ff7a1a');
  recolor?.(mesh.material.name, c);
  return part(mesh.geometry.clone().applyMatrix4(matrix), c, ...look(mesh.material.name, mesh.material));
}

/** Bake a loaded .glb to one geometry. `recolor(name, color)` may change a colour in place. */
export function bakeModel(root, { recolor, only, skip } = {}) {
  root.updateMatrixWorld(true);
  const base = (only || root).matrixWorld.clone().invert(), out = [];
  const inside = (o, a) => { for (; o; o = o.parent) if (o === a) return true; return false; };
  root.traverse((o) => {
    if (!o.isMesh || (only && !inside(o, only)) || (skip && inside(o, skip))) return;
    out.push(paint(o, base.clone().multiply(o.matrixWorld), recolor));
  });
  return merge(out);
}

const VERT = `
attribute vec4 aMat; varying vec4 vMat; varying vec3 vObj;
#ifdef INNER
uniform float uNear;
#endif
` + FALL_HEAD;
const DEFORM = 'vMat = aMat; vObj = position;';
const FRAG = `
varying vec4 vMat; varying vec3 vObj; uniform vec3 uRim, uBurn; uniform vec4 uFlash; uniform float uGround, uPale, uGlow;
#ifdef INNER
uniform float uFade;
#endif
`;
/** Added to the surface type of whatever belongs to a leg: those get a golden crust where the rest turns to coal. */
export const LEG = 10;
// Hand-painted look: everything is a little darker and cooler near the ground, wood gets a few broad grain bands.
const DETAIL = `
#ifdef INNER
if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > uFade) discard; // comes and goes like static
#endif
float dLeg = step(9.5, vMat.w), dT = vMat.w - dLeg * 10.0, dEmber = 0.0;
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.72, 0.82), uGround * (1.0 - smoothstep(0.0, 0.55, vObj.y)));
if (dT > 1.5 && dT < 2.5) {
  float g = vObj.y * 7.0 + sin(vObj.x * 5.0 + vObj.z * 3.0) * 0.35;
  diffuseColor.rgb *= 0.93 + 0.1 * smoothstep(0.35, 0.5, abs(fract(g) - 0.5));
}
diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * vec3(0.8, 0.93, 0.98), uPale);
if (uBurn.x > 0.0) { // a front of embers creeps down from the head: coal above it, and the legs come out golden and crisp
  float n = sin(vObj.x * 29.0 + sin(vObj.z * 21.0) * 1.7) * sin(vObj.y * 25.0 + vObj.x * 11.0), m = sin(vObj.x * 71.0 + vObj.y * 53.0) * sin(vObj.z * 67.0 - vObj.y * 41.0);
  float d = vObj.y + n * 0.055 + m * 0.02 - mix(1.7, -0.12, uBurn.x), burnt = smoothstep(-0.015, 0.03, d);
  float net = abs(sin(vObj.x * 15.0 + sin(vObj.y * 12.0) * 2.1) + sin(vObj.y * 17.0 + sin(vObj.z * 14.0 + vObj.x * 5.0) * 2.1)), crack = smoothstep(0.2, 0.02, net);
  vec3 coal = vec3(0.045, 0.034, 0.042) * (0.75 + 0.5 * n + 0.25 * m) + vec3(0.02, 0.018, 0.022) * smoothstep(0.55, 0.2, net);
  vec3 crust = mix(vec3(0.62, 0.25, 0.045), vec3(0.24, 0.07, 0.012), smoothstep(0.15, 0.85, 0.5 + 0.5 * m * n + 0.35 * m)) * (1.0 + 0.35 * smoothstep(0.35, 0.9, m));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(coal, crust, dLeg), burnt);
  dEmber = (smoothstep(0.075, 0.0, abs(d - 0.012)) * step(uBurn.x, 0.985) + crack * burnt * uBurn.y * (0.75 + 0.5 * n)) * (1.0 - dLeg * 0.85);
}
`;

/**
 * One material per character (it can flash) or one shared by all static props. `ground`: how much darker the feet of things are.
 * `set`: falls from the sky. `near`: shines through whatever is less than so many metres in front of it, like bones through a body,
 * as much as uFade says.
 */
export function uber({ rim = '#000000', rimPower = 1, ground = 1, set = false, near = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  const u = m.userData.u = {
    uRim: { value: new THREE.Color(rim).multiplyScalar(rimPower) },
    uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
    uGround: { value: ground },
    uPale: { value: 0 }, // 1: no colour left in the face
    uBurn: { value: new THREE.Vector3() }, // how far down it has burnt, 0 to 1, and how hot the cracks still are
    uGlow: { value: 1 }, // lamps can go down
    uNear: { value: near },
    uFade: { value: 1 },
    uDrop: set ? DROP : { value: 1e3 },
  };
  if (near) m.defines.INNER = '';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = VERT + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${DEFORM}${FALL}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef INNER\n{ vec4 dNear = projectionMatrix * (mvPosition + vec4(0.0, 0.0, uNear, 0.0)); gl_Position.z = dNear.z / dNear.w * gl_Position.w; }\n#endif');
    sh.fragmentShader = FRAG + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${DETAIL}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.x, 0.04, 1.0);\nif (uBurn.x > 0.0) roughnessFactor = mix(roughnessFactor, mix(0.92, 0.42, dLeg), step(0.5, uBurn.x));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y * (1.0 - step(0.5, uBurn.x));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vMat.z * uGlow + vec3(2.6, 0.62, 0.08) * dEmber;')
      .replace('#include <opaque_fragment>', `
        float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight += uRim * fr * (0.35 + 0.65 * clamp(normal.y, 0.0, 1.0));
        outgoingLight = mix(outgoingLight, uFlash.rgb, uFlash.a);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'bh-uber';
  return m;
}
