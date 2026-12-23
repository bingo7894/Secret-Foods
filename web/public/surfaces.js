// Procedural PBR surfaces and the "uber" material, so the game needs no texture downloads.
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

// ------------------------------------------------------------------ baked surfaces
/** `fn(u, v)` returns [color [r,g,b] 0-255, shade, height 0-1, roughness 0-1]. */
function surface(size, metres, bump, fn, extra = {}) {
  const make = () => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    return { c, ctx, img: ctx.createImageData(size, size) };
  };
  const col = make(), nor = make(), rou = make(), h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, [c, sh, ht, r] = fn(x / size, y / size);
    h[i] = ht;
    for (let k = 0; k < 3; k++) col.img.data[i * 4 + k] = c[k] * sh;
    rou.img.data[i * 4 + 1] = r * 255;
    col.img.data[i * 4 + 3] = rou.img.data[i * 4 + 3] = 255;
  }
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const dx = (at(x - 1, y) - at(x + 1, y)) * bump, dy = (at(x, y + 1) - at(x, y - 1)) * bump, l = Math.hypot(dx, dy, 1);
    nor.img.data[i] = (dx / l) * 127 + 128;
    nor.img.data[i + 1] = (dy / l) * 127 + 128;
    nor.img.data[i + 2] = (1 / l) * 127 + 128;
    nor.img.data[i + 3] = 255;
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
  return new THREE.MeshStandardMaterial({ map: tex(col, true), normalMap: tex(nor), roughnessMap: tex(rou), ...extra });
}

/** Square tiles with grout, glaze wear and slight per-tile colour drift. */
function tiles(n, colors, { grout = '#8d8578', gap = 0.035, gloss = 0.2, seed = 1, brickOffset = 0, rows = n } = {}) {
  const cs = colors.map(rgb), g = rgb(grout);
  return (u, v) => {
    const row = Math.floor(v * rows), uu = u * n + (row % 2) * brickOffset, ix = ((Math.floor(uu) % n) + n) % n;
    const fx = uu - Math.floor(uu), fy = v * rows - row, k = n / rows;
    const edge = Math.min(fx, 1 - fx, Math.min(fy, 1 - fy) / k);
    const t = step(gap * 0.5, gap, edge), id = hash(ix, row, seed);
    const c = cs[cs.length === 2 ? (ix + row) % 2 : Math.floor(id * cs.length)];
    const wear = fbm(u, v, 6, seed + 5), dirt = 1 - (1 - step(gap, gap + 0.12, edge)) * 0.1;
    return t > 0.5
      ? [c, (0.93 + id * 0.1) * dirt * (0.96 + wear * 0.06), t * 0.92 + id * 0.05, gloss + step(0.45, 0.8, wear) * 0.22]
      : [g, 0.8 + wear * 0.25, 0, 0.9];
  };
}

const matte = (m) => new THREE.MeshLambertMaterial({ map: m.map });

export function makeSurfaces() {
  return {
    dining: surface(512, 2.4, 2.2, tiles(4, ['#8fbfae', '#efe3c8'], { grout: '#7c7466', gap: 0.026, gloss: 0.17, seed: 3 }), { envMapIntensity: 0.9 }),
    restroom: surface(512, 2, 2.4, tiles(8, ['#7db4cf', '#dcebf0'], { grout: '#b9c4c6', gap: 0.05, gloss: 0.14, seed: 8 })),
    kitchen: surface(512, 1.8, 2.4, tiles(4, ['#95604a', '#8a5743', '#a06b54', '#7f4f3e'], { grout: '#5d4a3f', gap: 0.05, gloss: 0.32, seed: 14 })),
    subway: surface(512, 1.2, 3, tiles(4, ['#f0e6d0', '#ece0c8', '#f4ecd9'], { grout: '#a89c88', gap: 0.03, gloss: 0.13, seed: 21, rows: 8, brickOffset: 0.5 })),
    brick: surface(512, 1.28, 5, (() => {
      const f = tiles(4, ['#8a3f31', '#9b4a38', '#7a362b', '#a5563f'], { grout: '#5b5049', gap: 0.05, gloss: 0.78, seed: 33, rows: 12, brickOffset: 0.5 });
      return (u, v) => { const r = f(u, v), n = fbm(u, v, 24, 40); r[1] *= 0.8 + n * 0.4; r[2] = r[2] * 0.85 + n * 0.15; return r; };
    })()),
    alley: surface(512, 4, 1.7, (u, v) => {
      const big = fbm(u, v, 4, 51), grit = noise(u, v, 128, 52), wet = step(0.5, 0.72, big);
      return [rgb('#5a5a64'), (0.76 + grit * 0.34) * (1 - wet * 0.26), (0.35 + grit * 0.5) * (1 - wet), mix(0.86, 0.2, wet)];
    }),
    street: surface(512, 5, 1.3, (u, v) => {
      const big = fbm(u, v, 3, 61), grit = noise(u, v, 128, 62), wet = step(0.46, 0.7, big);
      return [rgb('#3f424e'), (0.76 + grit * 0.34) * (1 - wet * 0.2), grit * 0.8 * (1 - wet), mix(0.8, 0.14, wet)];
    }),
    walk: surface(256, 1.5, 2, tiles(1, ['#8c8a88'], { grout: '#4c4a4a', gap: 0.03, gloss: 0.8, seed: 70 })),
    // Grass fills a third of the screen, so it gets the cheap material.
    grass: matte(surface(256, 1.6, 4, (u, v) => {
      const b = noise(u, v, 64, 80), p = fbm(u, v, 5, 81);
      return [[mix(38, 62, p), mix(72, 104, p), mix(48, 52, p)], 0.55 + b * 0.6, b, 0.95];
    })),
    wood: surface(256, 0.9, 0.7, (u, v) => {
      const g = noise(u, v * 0.999, 4, 90) * 0.6 + noise(u * 0.999, v, 32, 91) * 0.12, l = (Math.sin((v * 14 + g * 3.2) * Math.PI * 2) + 1) / 2;
      return [[mix(88, 112, l), mix(53, 68, l), mix(34, 43, l)], 0.92 + g * 0.16, l * 0.4, 0.42 + l * 0.12];
    }),
    chrome: new THREE.MeshStandardMaterial({ color: '#dfe6ec', metalness: 1, roughness: 0.13 }),
  };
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
 * overlay, it replaces many real lights and an ambient-occlusion pass.
 */
export function bakeFloorLight(rect, boxes, lights, clearFraction) {
  const S = 14, w = Math.round(rect.w * S), d = Math.round(rect.d * S);
  let occ = new Float32Array(w * d);
  for (const b of boxes) {
    const x0 = Math.max(0, Math.floor((b.x - b.w / 2 - rect.x) * S)), x1 = Math.min(w, Math.ceil((b.x + b.w / 2 - rect.x) * S));
    const z0 = Math.max(0, Math.floor((b.z - b.d / 2 - rect.z) * S)), z1 = Math.min(d, Math.ceil((b.z + b.d / 2 - rect.z) * S));
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) occ[z * w + x] = 1;
  }
  const blur = (src, r) => {
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const out = new Float32Array(w * d);
      for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += src[clamp(z + dz * k, 0, d - 1) * w + clamp(x + dx * k, 0, w - 1)];
        out[z * w + x] = s / (2 * r + 1);
      }
      src = out;
    }
    return src;
  };
  const near = blur(blur(occ, 2), 2), far = blur(blur(occ, 7), 6);
  const data = new Uint8Array(w * d * 4);
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const i = z * w + x, px = rect.x + (x + 0.5) / S, pz = rect.z + (z + 0.5) / S;
    const l = [0.6, 0.62, 0.78]; // moonlit night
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
  const m = new THREE.Mesh(new THREE.PlaneGeometry(rect.w, rect.d), new THREE.MeshBasicMaterial({
    map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor,
  }));
  // Row 0 of the data is the north edge.
  const uv = m.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  m.rotation.x = -Math.PI / 2;
  m.position.set(rect.x + rect.w / 2, 0.014, rect.z + rect.d / 2);
  m.renderOrder = -5;
  return m;
}

// ------------------------------------------------------------------ uber material
// Every model is baked to one geometry whose vertices carry colour, roughness, metalness, glow and
// surface type. A character is then a single draw call instead of thirteen.
const T = { plain: 0, fur: 1, wood: 2, metal: 3, cloth: 4, meat: 5 };
function look(name, m) {
  const r = m.roughness, k = m.metalness;
  if (/Fur|Cream$|Snout/.test(name)) return [0.86, 0, 0, T.fur];
  if (/Wood|Butcher|Crate/.test(name)) return [0.5, 0, 0, T.wood];
  if (/Chrome/.test(name)) return [0.1, 1, 0, T.plain];
  if (/Steel|PanIron/.test(name)) return [Math.max(r, 0.3), 0.92, 0, T.metal];
  if (/Gold$/.test(name) && !/Ember/.test(name)) return [0.24, 1, 0, T.plain];
  if (/FireGlow/.test(name)) return [0.5, 0, 2.6, T.plain];
  if (/EmberGold|AlienGlow|AlienGem/.test(name)) return [0.3, 0, 1.5, T.plain];
  if (/Suit|Jacket|Sleeve|Coat|Pants|Cap$|Accent/.test(name)) return [0.8, 0, 0, T.cloth];
  if (/Meat|Steak/.test(name)) return [0.34, 0, 0, T.meat];
  if (/Vinyl/.test(name)) return [0.24, 0, 0, T.plain];
  if (/Ceramic|PlateWhite/.test(name)) return [0.12, 0, 0, T.plain];
  return [r, k, 0, T.plain];
}

/** Stamp one flat look on a geometry so it can be merged with baked models. */
export function part(geo, color, rough = 0.6, metal = 0, glow = 0, type = 'plain') {
  const g = geo.index ? geo : geo.clone(), n = g.attributes.position.count;
  const c = color.isColor ? color : new THREE.Color(color), col = new Float32Array(n * 3), mat = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); mat.set([rough, metal, glow, T[type] ?? type], i * 4); }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4));
  if (!g.index) g.setIndex([...Array(n).keys()]);
  return g;
}
export const merge = (list) => mergeGeometries(list);

/** Bake a loaded .glb to one geometry. `recolor(name, color)` may change a colour in place. */
export function bakeModel(root, { recolor, only, skip } = {}) {
  root.updateMatrixWorld(true);
  const base = (only || root).matrixWorld.clone().invert(), out = [];
  const inside = (o, a) => { for (; o; o = o.parent) if (o === a) return true; return false; };
  root.traverse((o) => {
    if (!o.isMesh || (only && !inside(o, only)) || (skip && inside(o, skip))) return;
    const g = o.geometry.clone().applyMatrix4(base.clone().multiply(o.matrixWorld));
    const c = o.material.color.clone();
    recolor?.(o.material.name, c);
    out.push(part(g, c, ...look(o.material.name, o.material)));
  });
  return merge(out);
}

const VERT = `
attribute vec4 aMat; varying vec4 vMat; varying vec3 vObj;
uniform vec4 uWalk; // step phase, stride, breath phase, shiver
`;
const DEFORM = `
vMat = aMat; vObj = position;
if (uWalk.y + uWalk.w > 0.0 || uWalk.z > 0.0) {
  float leg = 1.0 - smoothstep(0.08, 0.40, position.y);
  float side = clamp(position.x * 14.0, -1.0, 1.0) * 1.5708;
  transformed.z += sin(uWalk.x + side) * uWalk.y * leg;
  transformed.y += max(0.0, cos(uWalk.x + side)) * uWalk.y * 0.55 * leg;
  float chest = smoothstep(0.28, 0.55, position.y) * (1.0 - smoothstep(0.75, 1.0, position.y));
  transformed.xz *= 1.0 + 0.022 * sin(uWalk.z) * chest;
  float head = smoothstep(0.72, 1.05, position.y);
  transformed.x += sin(uWalk.x) * uWalk.y * 0.16 * head + sin(uWalk.z * 9.0) * uWalk.w * (0.3 + head);
  transformed.y += sin(uWalk.z) * 0.008 * head;
}
`;
const FRAG = `
varying vec4 vMat; varying vec3 vObj; uniform vec3 uRim; uniform vec4 uFlash;
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;
const DETAIL = `
float dT = vMat.w, dN = 0.5;
if (dT > 0.5) {
  if (dT < 1.5) { dN = n3(vObj * vec3(90.0, 26.0, 90.0)); diffuseColor.rgb *= 0.78 + 0.44 * dN; }
  else if (dT < 2.5) { dN = 0.5 + 0.5 * sin((vObj.y * 9.0 + vObj.z * 26.0 + n3(vObj * vec3(5.0, 9.0, 9.0)) * 4.0) * 3.0); diffuseColor.rgb *= 0.8 + 0.3 * dN; }
  else if (dT < 3.5) { dN = n3(vObj * vec3(8.0, 120.0, 8.0)); }
  else if (dT < 4.5) { dN = n3(vObj * 110.0); diffuseColor.rgb *= 0.88 + 0.2 * dN; }
  else { dN = n3(vObj * vec3(16.0, 30.0, 44.0)); diffuseColor.rgb = mix(diffuseColor.rgb * 0.75, diffuseColor.rgb * 1.3 + 0.03, dN); }
}
`;

/** One material per character (own animation state) or one shared by all static props. */
export function uber({ rim = '#000000', rimPower = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  const u = m.userData.u = {
    uWalk: { value: new THREE.Vector4() },
    uRim: { value: new THREE.Color(rim).multiplyScalar(rimPower) },
    uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = VERT + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${DEFORM}`);
    sh.fragmentShader = FRAG + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${DETAIL}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.x + (dT > 2.5 && dT < 3.5 ? (dN - 0.5) * 0.3 : 0.0), 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (dT > 0.5) normal = normalize(normal + (dN - 0.5) * vec3(0.22, 0.3, 0.0));`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vMat.z;')
      .replace('#include <opaque_fragment>', `
        float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight += uRim * fr * (0.35 + 0.65 * clamp(normal.y, 0.0, 1.0));
        outgoingLight = mix(outgoingLight, uFlash.rgb, uFlash.a);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'bh-uber';
  return m;
}
