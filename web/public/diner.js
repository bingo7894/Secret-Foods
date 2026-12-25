// The static set: rooms, surroundings, props, sign and lights. Decoration only, collision lives in shared/world.js.
// build(map) swaps the set for another map. Sky, sign and lights stay, so shaders are never recompiled mid-game.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DROP, FALL_TIME, bakeFloorLight, bakeModel, fallShadow, fallen, falls, merge, part, uber, worldUV } from './surfaces.js';
import { neonLetters } from './neon.js';
import { at, ball, box, cyl, rnd, slab } from './shapes.js';
import { castleSet, hookPost, oldWell, sink } from './castle.js';
import { smartKit } from './machines.js';
import { fairSet } from './fair.js';
import { ACTS } from './rides.js';
import { GEAR } from '../shared/gear.js';

/** Models that are built here instead of in Blender. */
const BUILT_HERE = { hook_post: () => hookPost(1), hook_post2: () => hookPost(-1), old_well: oldWell, smart_kit: smartKit, ...Object.fromEntries(Object.entries(ACTS).map(([id, act]) => [`ride_${id}`, act.model])) };

const THEME = {
  road: {
    floor: { dining: 'dining', restroom: 'restroom', kitchen: 'kitchen', alley: 'alley' }, wall: 'wall', walk: 'walk',
    trim: { skirt: '#3fae9f', stripe: '#ee4f42', cap: '#fff3dc' },
    sky: { low: [0.95, 0.46, 0.36], high: [0.16, 0.2, 0.58], glow: [1, 0.72, 0.36], stars: 1 }, fog: ['#f3a07c', 26, 74],
    hemi: ['#dfe8ff', '#d79a78', 1], key: ['#ffe6bf', 1], rim: '#a9b8ff', base: [0.9, 0.88, 0.96],
  },
  beach: {
    floor: { dining: 'diningBeach', restroom: 'restroom', kitchen: 'kitchen', alley: 'deck' }, wall: 'wallBeach', walk: 'deck',
    trim: { skirt: '#ff8a66', stripe: '#1f9fc4', cap: '#ffffff' },
    sky: { low: [0.7, 0.93, 0.98], high: [0.16, 0.54, 0.92], glow: [1, 0.97, 0.84], stars: 0 }, fog: ['#c4ecf5', 34, 90],
    hemi: ['#eaf7ff', '#f0d6a2', 1.02], key: ['#fff3d6', 1.08], rim: '#9fd8ff', base: [0.98, 0.97, 0.99],
  },
  moon: {
    floor: { dining: 'diningMoon', restroom: 'restroom', kitchen: 'kitchenMoon', alley: 'moon' }, wall: 'panel', walk: 'panel',
    trim: { skirt: '#7b62d6', stripe: '#31d3c6', cap: '#ded7ff' },
    sky: { low: [0.17, 0.11, 0.32], high: [0.02, 0.02, 0.08], glow: [0.42, 0.28, 0.72], stars: 2 }, fog: ['#2a1f4c', 26, 90],
    hemi: ['#dcd8ff', '#978dcc', 1], key: ['#eef0ff', 1], rim: '#b58cff', base: [0.88, 0.87, 1.0],
  },
  castle: {
    floor: { dining: 'diningCastle', restroom: 'restroom', kitchen: 'kitchenCastle', alley: 'yard', cellar: 'cellar' }, wall: 'wallCastle', walk: 'yard',
    trim: { skirt: '#8a5cc2', stripe: '#ffb52e', cap: '#efe6f7' },
    sky: { low: [1, 0.52, 0.36], high: [0.23, 0.12, 0.42], glow: [1, 0.7, 0.4], stars: 1.2 }, fog: ['#c9738a', 30, 88],
    hemi: ['#efe0ff', '#c08a78', 1], key: ['#ffe0b4', 1], rim: '#c79bff', base: [0.9, 0.86, 0.96],
  },
  fair: {
    floor: { dining: 'ring', restroom: 'restroom', kitchen: 'kitchen', alley: 'midway' }, wall: 'wallTent', walk: 'midway',
    trim: { skirt: '#6a3fb0', stripe: '#ffc933', cap: '#ffe9c2' },
    sky: { low: [0.42, 0.2, 0.52], high: [0.05, 0.05, 0.22], glow: [1, 0.5, 0.42], stars: 1.8 }, fog: ['#6a3f86', 26, 78],
    hemi: ['#e0d4ff', '#b07a90', 0.98], key: ['#ffdfb6', 0.94], rim: '#ff9ad0', base: [0.84, 0.8, 0.95],
  },
  market: { // the night shop
    floor: { market: 'market' }, wall: 'wallMarket', walk: 'walk',
    trim: { skirt: '#2f4d78', stripe: '#ffc933', cap: '#ffe2a8' },
    sky: { low: [0.36, 0.2, 0.5], high: [0.04, 0.05, 0.2], glow: [0.95, 0.5, 0.42], stars: 1.6 }, fog: ['#5b3a78', 24, 70],
    hemi: ['#d5d0ff', '#8a6a98', 0.9], key: ['#ffdcae', 0.86], rim: '#ff9ad0', base: [0.74, 0.7, 0.92],
  },
};
/** When each kind of piece starts to fall at the start of a level: from the west to the east within these seconds. */
const BEATS = { stay: [-9, -9], base: [0.1, 0.1], around: [0, 0.9], floor: [0.25, 0.75], wall: [0.8, 1.7], prop: [1.55, 2.45], small: [2.4, 2.95] };
const SIGN_AT = 3;
/** The set stands after that many seconds; the chefs come last. */
export const BUILT = 4.1, CHEFS_AT = 3.15;

/** Small studio used only for reflections: warm lamps, a cool window and two neon strips. */
export function makeEnvironment(renderer) {
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  s.background = new THREE.Color('#8fa4d8');
  const lamp = (c, k, x, y, z, w, h, d) => {
    const m = new THREE.Mesh(box(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));
    m.position.set(x, y, z);
    s.add(m);
  };
  lamp('#ffdfb0', 9, 0, 6, 0, 5, 0.2, 1.2);
  lamp('#ffdfb0', 7, 0, 6, 4, 5, 0.2, 0.8);
  lamp('#cfe0ff', 4, -7, 3, -2, 0.2, 4, 5);
  lamp('#ff4b3e', 6, 3, 1.4, 8, 4, 0.5, 0.2);
  lamp('#5fe3e0', 5, -4, 1.4, 8, 3, 0.5, 0.2);
  lamp('#d9a583', 1, 0, -3, 0, 14, 0.2, 14);
  const env = pm.fromScene(s, 0.03).texture;
  pm.dispose();
  return env;
}

export class Diner {
  constructor(scene, models, surfaces, larder) {
    this.scene = scene;
    this.larder = larder;
    this.models = models;
    this.surf = surfaces;
    this.baked = new Map();
    this.mat = uber({ set: true }); // everything that never moves
    this.liveMat = uber({ set: true });
    this.rideMat = uber({ set: true }); // what moves on the rides stays bright when everything else goes dim
    this.tone = { hemi: 1, key: 1 };
    this.group = new THREE.Group();
    scene.add(this.group);
    this.sign();
    this.sky();
    this.lights();
  }

  /** Replace the whole set. */
  build(map) {
    this.group.traverse((o) => o.geometry?.dispose());
    this.floorLight?.material.map.dispose();
    this.floorLight?.material.dispose();
    this.group.clear();
    this.map = map;
    this.theme = THEME[map.theme];
    const { x0, x1, z1 } = map.rim, east = Math.max(x1, 6.45);
    this.edge = { x0, x1: east, z1 };
    this.off = { w: x0 + 6.55, e: east - 6.45, s: z1 - 4.25 }; // the surroundings were laid out for a smaller diner
    this.parts = []; // merged into one static mesh below
    this.landings = [];
    this.anchor = null;
    this.wares = {};
    this.rides = {}; // the moving parts of each one, by name
    this.wheel = null;
    this.processor = this.chute = this.well = this.cart = null;
    this.floors();
    this.walls();
    if (!map.stands) {
      this.beat = 'prop';
      this.props();
      this.belt();
      this.beat = 'small';
      this.decor();
    }
    this.beat = 'around';
    this[map.theme]();
    this.landings.sort((a, b) => a.at - b.at);
    this.signGroup.visible = !map.stands;
    this.signX = map.boarded ? 2.35 : map.signX ?? 4.55; // always in the picture
    this.signGroup.position.set(this.signX, 0, z1 + 1);
    // Things outside the shadow map's area skip the shadow pass.
    const far = (g) => { g.computeBoundingSphere(); const c = g.boundingSphere.center; return c.x < x0 - 0.9 || c.x > east + 0.95 || c.z < -5.2; };
    for (const outside of [false, true]) {
      const list = this.parts.filter((g) => far(g) === outside);
      if (!list.length) continue;
      const m = new THREE.Mesh(merge(list), this.mat);
      m.castShadow = !outside;
      m.receiveShadow = true;
      this.group.add(m);
    }
    this.group.traverse((o) => { if (o.isMesh) o.customDepthMaterial = fallShadow; });
    this.parts = null;
    this.mood();
  }

  /**
   * Give a piece its turn in the fall from the sky, see DROP in surfaces.js. What belongs together shares an anchor. The surroundings
   * are pushed outwards here to make room for the diner.
   */
  stamp(g) {
    if (g.attributes.aDrop) return g;
    g.computeBoundingBox();
    const { min, max } = g.boundingBox, c = { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 }, { x0, x1 } = this.edge;
    let beat = this.beat;
    if (beat === 'around') {
      const dx = c.x < -6.8 ? this.off.w : c.x > 6.7 ? this.off.e : 0, dz = c.z > 4.85 ? this.off.s : 0;
      if (dx || dz) g.translate(dx, 0, dz);
      if (max.x - min.x > 30 || Math.abs(c.x) > 15 || c.z < -20) beat = 'stay'; // the ground and the horizon were always there
    }
    const a = this.anchor || c, [t0, t1] = BEATS[beat], k = Math.min(Math.max((a.x - x0 + (a.z + 4.5) * 0.35) / (x1 - x0 + 3.5), 0), 1);
    const t = t0 + (t1 - t0) * (0.8 * k + 0.2 * rnd(Math.round(a.x * 40), Math.round(a.z * 40))) + (beat === 'around' ? c.y * 0.09 : 0);
    g.setAttribute('aDrop', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(t), 1));
    if (this.anchor && (beat === 'prop' || beat === 'wall') && !this.landings.some((l) => l.x === a.x && l.z === a.z)) this.landings.push({ at: t + FALL_TIME, x: a.x, z: a.z, size: beat === 'wall' ? 1.3 : 0.9 });
    g.boundingBox = g.boundingSphere = null;
    return g;
  }
  /** Everything that `make` builds falls together. */
  together(x, z, make) { this.anchor = { x, z }; make(); this.anchor = null; }

  add(geo, color, rough, metal, glow, type) { this.parts.push(this.stamp(part(geo, color, rough, metal, glow, type))); }
  /** Textured geometry, UV-mapped in metres. */
  tex(geo, mat, cast = false) {
    const m = new THREE.Mesh(worldUV(this.stamp(geo)), mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }
  floor(x0, x1, z0, z1, name, y = 0) {
    return this.tex(at(new THREE.PlaneGeometry(x1 - x0, z1 - z0), (x0 + x1) / 2, y, (z0 + z1) / 2, -Math.PI / 2), this.surf[name]);
  }

  floors() {
    const { rooms, pit, span: [x0, x1], rim: { z1 } } = this.map, s = this.surf, z0 = Math.min(...Object.values(rooms).map((r) => r.z0)) - 0.3;
    this.beat = 'floor';
    for (const [name, r] of Object.entries(rooms)) for (const q of r.floors || [[r.x0, r.x1, r.z0, r.z1]]) this.floor(...q, this.theme.floor[r.floor || name], pit && name === 'cellar' ? -pit.deep : 0);
    this.beat = 'base';
    for (const [a, b, c, d] of this.around([x0, x1, z0, z1 + 0.35])) this.tex(at(box(b - a, 0.12, d - c), (a + b) / 2, -0.065, (c + d) / 2), s.walk); // foundation
    if (pit) sink(this);
    this.beat = 'stay';
    this.tex(at(box(120, 0.12, 1.75), 0, -0.06, z1 + 1.43), s[this.theme.walk]); // the path in front
  }

  /** A rectangle [x0, x1, z0, z1] on the ground, cut into pieces that leave the sunken cellar open if there is one. */
  around([a, b, c, d]) {
    const { pit, rooms: { cellar: r }, rim } = this.map;
    if (!pit) return [[a, b, c, d]];
    const [x0, x1, z0, z1] = [r.x0, rim.x1, r.z0, rim.z1];
    return [[a, b, c, z0], [a, x0, z0, z1], [x1, b, z0, z1], [a, b, z1, d]].filter(([p, q, m, n]) => q - p > 0.01 && n - m > 0.01);
  }
  /** Height of the floor for things that stand at (x, z). */
  level(x, z) { return this.map.level(x, z); }
  /** A padded mat with a target: where things land. */
  target(x, y, z, k = 1) {
    this.add(at(cyl(0.56 * k, 0.6 * k, 0.05, 32), x, y + 0.025, z), '#ffc933', 0.7, 0, 0, 'cloth');
    this.add(at(cyl(0.4 * k, 0.4 * k, 0.052, 32), x, y + 0.028, z), '#fff6e0', 0.7, 0, 0, 'cloth');
    this.add(at(cyl(0.22 * k, 0.22 * k, 0.055, 24), x, y + 0.03, z), '#f0483e', 0.7, 0, 0, 'cloth');
  }

  walls() {
    const plain = [], brick = [], { skirt, stripe, cap } = this.theme.trim;
    this.beat = 'wall';
    for (const w of this.map.walls) if (w.mat !== 'rail') this.together(w.x, w.z, () => {
      const bricks = w.mat === 'brick';
      (bricks ? brick : plain).push(this.stamp(at(box(w.w, w.h, w.d), w.x, w.h / 2, w.z)));
      this.add(at(new RoundedBoxGeometry(w.w + 0.1, 0.13, w.d + 0.1, 3, 0.055), w.x, w.h + 0.03, w.z), bricks ? '#ffd9a8' : cap, 0.5);
      if (bricks) return;
      this.add(at(box(w.w + 0.03, w.h * 0.34, w.d + 0.03), w.x, w.h * 0.17, w.z), skirt, 0.5);
      this.add(at(slab(w.w + 0.06, 0.05, w.d + 0.06), w.x, w.h * 0.34, w.z), '#fff6e4', 0.45);
      this.add(at(box(w.w + 0.05, 0.07, w.d + 0.05), w.x, w.h - 0.07, w.z), stripe, 0.45);
    });
    this.tex(merge(plain), this.surf[this.theme.wall], true);
    if (brick.length) this.tex(merge(brick), this.surf.brick, true);
  }

  model(name, skip) {
    const key = skip ? `${name} without lid` : name;
    if (!this.baked.has(key)) this.baked.set(key, BUILT_HERE[name] ? BUILT_HERE[name]() : this.models[name] ? bakeModel(this.models[name], { skip }) : this.larder.thing(name));
    return this.baked.get(key).clone();
  }
  /** Put a baked model into the static mesh. */
  put(name, x, z, scale, skip) {
    const g = this.model(name, skip);
    if (scale) g.scale(...scale);
    this.together(x, z, () => this.parts.push(this.stamp(g.translate(x, this.level(x, z), z))));
  }
  /** Something that moves keeps its own mesh. */
  live(geo, x, z) {
    this.together(x, z, () => this.stamp(geo));
    const m = new THREE.Mesh(geo, this.liveMat);
    m.position.set(x, this.level(x, z), z);
    m.castShadow = m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  props() {
    const { map } = this;
    for (const t of map.tables) this.put('prop_diner_booth', t.x, t.z, [0.76, 0.88, 0.84]);
    this.put('prop_restroom_sink', map.sink.x, map.sink.z);
    { const { x, z, r = 0 } = map.urinal; this.together(x, z, () => this.parts.push(this.stamp(this.urinal().rotateY(r).translate(x, 0, z)))); }
    this.processor = null;
    this.smart = [];
    for (const s of map.stations) {
      if (s.kind === 'processor') this.processor = this.live(this.model(s.model), s.x, s.z);
      else this.put(s.model, s.x, s.z);
      if (s.ride) this.rides[s.kind] = this.ride(s);
      if (s.kind === 'grill') this.smart.push(this.live(this.model('smart_kit'), s.x, s.z)); // only shown once it was bought
    }
    { // the sign at the door: closed on one side, open on the other
      const { things } = this.models, sign = things.children.find((o) => o.name === 'open_sign'), board = sign.children.find((o) => o.name === 'Board'), { x, z } = map.openSign;
      this.together(x, z, () => this.parts.push(this.stamp(bakeModel(things, { only: sign, skip: board }).translate(x, 0, z))));
      this.board = this.live(bakeModel(things, { only: board }), x, z);
      this.board.position.add(board.position);
      this.board.rotation.x = this.flip ?? 0;
    }
    this.lids = map.hides.map((h) => {
      let lid = null;
      this.models[h.model].traverse((o) => { if (!lid && o.name.startsWith(h.lid)) lid = o; });
      this.put(h.model, h.x, h.z, null, lid);
      if (!lid) return null;
      const m = this.live(bakeModel(this.models[h.model], { only: lid }), h.x, h.z);
      m.position.add(lid.getWorldPosition(new THREE.Vector3()));
      return m;
    });
    this.wetSign = map.sign && this.live(this.model('prop_wet_sign'), map.sign.dock.x, map.sign.dock.z);
    this.radio = map.radio && this.live(this.model('prop_radio'), map.radio.x, map.radio.z);
    { // On the side of the processor that has no wall next to it.
      const p = map.stations.find((q) => q.kind === 'processor');
      this.booster = this.live(this.model('booster').scale(1.3, 1.3, 1.3), p.x + (map.chute ? -0.36 : 0.4), p.z + 0.36);
    }
    if (map.cart) this.put('cart_dock', map.cart.x, map.cart.z);
    this.cart = map.cart && this.live(this.model('serving_cart'), map.cart.x, map.cart.z);
    this.chute = map.chute && this.live(this.chuteBox(), map.chute.x, map.chute.z);
    this.well = map.well && this.live(this.model('old_well'), map.well.x, map.well.z);
    if (map.chute && !map.pit) this.target(map.chute.out.x, 0, map.chute.out.z); // the cellar has its own, see castle.js
  }

  /** Whatever moves on a ride: one mesh for each part. */
  ride(s) {
    if (!this.baked.has(s.kind)) this.baked.set(s.kind, ACTS[s.kind].parts());
    return Object.fromEntries(Object.entries(this.baked.get(s.kind)).map(([name, [geo, [x, y, z]]]) => {
      const m = this.live(geo.clone(), s.x, s.z);
      m.material = this.rideMat;
      m.position.set(s.x + x, y, s.z + z);
      return [name, m];
    }));
  }

  /** The urinal, between two screens. Its back is towards -z. */
  urinal() {
    const p = [], add = (g, ...a) => p.push(part(g, ...a)), white = '#ffffff', steel = '#dfe6ec';
    add(at(new RoundedBoxGeometry(0.42, 0.74, 0.11, 3, 0.05), 0, 0.66, -0.15), white, 0.14);
    add(at(ball(0.2, 26, 16).scale(1, 0.92, 0.98), 0, 0.4, -0.03), white, 0.14); // the bowl
    add(at(new RoundedBoxGeometry(0.36, 0.42, 0.09, 3, 0.044), 0, 0.68, -0.085), '#e4f3f8', 0.12);
    add(at(ball(0.155, 22, 12).scale(1, 0.34, 0.8), 0, 0.555, -0.01, 0.42), '#8fc7dc', 0.1); // water in it
    add(at(new THREE.TorusGeometry(0.165, 0.034, 10, 28).scale(1, 0.84, 1), 0, 0.565, -0.005, -Math.PI / 2 + 0.42), white, 0.12);
    add(at(cyl(0.042, 0.042, 0.022, 16), 0.03, 0.6, 0.02, 0.42), '#ff8fc4', 0.5); // something that smells of roses
    add(at(cyl(0.024, 0.024, 0.2, 10), 0, 1.1, -0.15), steel, 0.14, 1);
    add(at(cyl(0.055, 0.055, 0.05, 16), 0, 1.13, -0.105, Math.PI / 2), steel, 0.14, 1);
    add(at(cyl(0.034, 0.034, 0.06, 14), 0, 1.13, -0.1, Math.PI / 2), '#f0483e', 0.35);
    for (const s of [-1, 1]) {
      add(at(slab(0.04, 0.72, 0.4), s * 0.27, 0.62, -0.02), '#1fb5a8', 0.45);
      add(at(slab(0.055, 0.045, 0.42), s * 0.27, 0.985, -0.02), '#fff6e4', 0.4);
      add(at(cyl(0.02, 0.026, 0.27, 8), s * 0.27, 0.135, 0.13), steel, 0.2, 0.9);
    }
    return merge(p);
  }

  /** A laundry chute: steel box with a wide round mouth that leans towards the room. */
  chuteBox() {
    const p = [], add = (g, ...a) => p.push(part(g, ...a));
    add(at(new RoundedBoxGeometry(0.8, 0.92, 0.66, 3, 0.07), 0, 0.46, -0.03), '#8fa6bd', 0.35, 0.5);
    add(at(new RoundedBoxGeometry(0.86, 0.1, 0.72, 2, 0.04), 0, 0.05, -0.03), '#3a3e52', 0.5, 0.3);
    add(at(new THREE.TorusGeometry(0.27, 0.075, 12, 30), 0, 0.86, 0.2, -0.75), '#ffc933', 0.4);
    add(at(cyl(0.26, 0.2, 0.05, 28), 0, 0.84, 0.17, Math.PI / 2 - 0.75), '#1d1826', 0.9);
    for (let i = 0; i < 3; i++) add(at(box(0.17, 0.05, 0.04), 0, 0.5 - i * 0.12, 0.31), i % 2 ? '#fff6e0' : '#f0483e', 0.5);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) add(at(ball(0.03, 8, 6), 0.32 * s, 0.24 + i * 0.36, 0.3), '#dfe6ec', 0.2, 0.9);
    return merge(p);
  }

  decor() {
    const { map } = this;
    // Condiments on every table
    for (const t of map.tables) this.together(t.x, t.z, () => {
      const y = 0.655;
      const bottle = (x, z, c) => {
        this.add(at(cyl(0.032, 0.036, 0.13), t.x + x, y + 0.065, t.z + z), c, 0.25);
        this.add(at(cyl(0.008, 0.026, 0.055), t.x + x, y + 0.155, t.z + z), c, 0.3);
      };
      bottle(-0.07, -0.24, '#c8281e');
      bottle(0.01, -0.25, '#e8b021');
      this.add(at(slab(0.1, 0.11, 0.08, 0.015), t.x + 0.12, y + 0.055, t.z - 0.24), '#dfe6ec', 0.12, 1);
      this.add(at(box(0.07, 0.03, 0.05), t.x + 0.12, y + 0.12, t.z - 0.24), '#fffaf0', 0.9);
    });
    // Back wall: menu board, poster, clock, knife rail with hanging pans
    const { board, clock, pans, poster } = map.onWall;
    const frame = (x, y, w, h, c) => {
      this.add(at(box(w + 0.07, h + 0.07, 0.04), x, y, -4.39), '#3a2418', 0.45, 0, 0, 'wood');
      this.add(at(box(w, h, 0.045), x, y, -4.385), c, 0.75);
    };
    frame(board, 1.0, 0.7, 0.36, '#1d2b28');
    for (let i = 0; i < 4; i++) this.add(at(box(0.42 - (i % 2) * 0.12, 0.025, 0.05), board - 0.08 + (i % 2) * 0.03, 1.1 - i * 0.07, -4.382), '#f2ead2', 0.9);
    frame(poster, 0.95, 0.34, 0.44, '#d9503f');
    this.add(at(ball(0.09), poster, 0.98, -4.37), '#f3d06a', 0.8);
    this.add(at(cyl(0.17, 0.17, 0.05, 28), clock, 1.12, -4.38, Math.PI / 2), '#dfe6ec', 0.15, 1);
    this.add(at(cyl(0.145, 0.145, 0.055, 28), clock, 1.12, -4.378, Math.PI / 2), '#fbf6e6', 0.5);
    this.add(at(box(0.016, 0.1, 0.06), clock, 1.16, -4.376), '#22211f', 0.5);
    this.add(at(box(0.07, 0.014, 0.06), clock + 0.03, 1.12, -4.376), '#22211f', 0.5);
    if (pans) {
      this.add(at(box(0.8, 0.03, 0.03), pans, 1.18, -4.37), '#dfe6ec', 0.15, 1);
      for (let i = 0; i < 4; i++) this.add(at(cyl(0.075 + (i % 2) * 0.025, 0.06, 0.03, 18), pans - 0.3 + i * 0.2, 1.02, -4.35, Math.PI / 2), i % 2 ? '#b8683a' : '#3a3e46', 0.28, 0.95);
    }
    // Entrance: mat, chrome posts with globe lamps
    const { x: mx, z: mz, side } = map.mat, turn = side === 'w' ? Math.PI / 2 : 0;
    this.add(at(slab(1.45, 0.03, 0.62, 0.012), mx, 0.004, mz, 0, turn), '#8f2a22', 0.95, 0, 0, 'cloth');
    this.add(at(box(1.25, 0.03, 0.42), mx, 0.008, mz, 0, turn), '#a8382c', 0.95, 0, 0, 'cloth');
    for (const s of [-0.8, 0.8]) {
      const [x, z] = turn ? [map.rim.x0, mz + s] : [mx + s, map.rim.z1];
      this.add(at(cyl(0.05, 0.06, 0.62), x, 0.31, z), '#dfe6ec', 0.12, 1);
      this.add(at(ball(0.11), x, 0.7, z), '#ffd9a0', 0.4, 0, 2.2);
    }
    const { lamp, ashtray, lights, junk } = map;
    if (lamp) {
      this.add(at(cyl(0.045, 0.07, 2.4), lamp.x, 1.2, lamp.z), '#23262e', 0.45, 0.7);
      this.add(at(cyl(0.12, 0.15, 0.1), lamp.x, 0.05, lamp.z), '#23262e', 0.45, 0.7);
      this.add(at(cyl(0.03, 0.03, 0.5), lamp.x - 0.23, 2.4, lamp.z, 0, 0, Math.PI / 2), '#23262e', 0.45, 0.7);
      this.add(at(cyl(0.06, 0.2, 0.16, 20), lamp.x - 0.49, 2.36, lamp.z), '#1f4a45', 0.35, 0.3);
      this.add(at(ball(0.1), lamp.x - 0.49, 2.28, lamp.z), '#ffcf7d', 0.4, 0, 3);
    }
    if (ashtray) { // on a crate
      this.add(at(slab(0.34, 0.5, 0.34), ashtray.x, 0.25, ashtray.z), '#7a4929', 0.7, 0, 0, 'wood');
      this.add(at(cyl(0.09, 0.07, 0.04), ashtray.x, 0.52, ashtray.z), '#3a3e46', 0.3, 0.8);
    }
    if (lights) this.festoon(lights);
    if (junk) { // manhole, bin bags beside the dumpster
      const [hx, hz] = junk.hole, [bx, bz] = junk.bags;
      this.add(at(cyl(0.34, 0.34, 0.012, 28), hx, 0.006, hz), '#2c2f36', 0.42, 0.8);
      this.add(at(cyl(0.25, 0.25, 0.014, 28), hx, 0.008, hz), '#3d414a', 0.5, 0.8, 0, 'metal');
      for (const [x, z, r] of [[bx, bz, 0.24], [bx + 0.17, bz + 0.3, 0.19]]) this.add(at(ball(r, 14, 10).scale(1, 0.85, 1), x, r * 0.8, z), '#3a3b52', 0.4);
    }
  }
  /** A string of coloured bulbs along an outer wall. */
  festoon([[ax, az], [bx, bz]], top = 1.18) {
    this.together((ax + bx) / 2, (az + bz) / 2, () => {
      const wire = [];
      for (let i = 0; i <= 28; i++) {
        const t = i / 28, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = top - Math.abs(Math.sin(t * Math.PI * 4)) * 0.2;
        wire.push(new THREE.Vector3(x, y, z));
        if (i % 2) this.add(at(ball(0.042, 10, 8), x, y - 0.05, z), ['#ff8a5c', '#ffd27a', '#7fe6dc'][((i - 1) / 2) % 3], 0.4, 0, 2.4);
      }
      this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 60, 0.012, 5), '#15161a', 0.8);
    });
  }

  // ---------------------------------------------------------------- surroundings
  lump(r, x, i, seed = 23) {
    const ico = new THREE.IcosahedronGeometry(r, 2);
    ico.deleteAttribute('uv');
    ico.deleteAttribute('normal');
    const g = mergeVertices(ico), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const s = 1 + 0.11 * Math.sin(p.getX(k) * seed + i) * Math.sin(p.getY(k) * 19 + x) * Math.sin(p.getZ(k) * 21);
      p.setXYZ(k, p.getX(k) * s, p.getY(k) * s * 0.85, p.getZ(k) * s);
    }
    g.computeVertexNormals();
    return g;
  }
  bushes(spots, leaf) {
    let n = 0;
    for (const [x, z, r] of spots) for (let i = 0; i < 7; i++) {
      const a = i * 2.4, q = i ? r * 0.62 : 0;
      this.add(at(this.lump(r * (i ? 0.52 : 0.72), x, i), x + Math.cos(a) * q, r * (0.42 + (i % 3) * 0.13), z + Math.sin(a) * q * 0.8), leaf[n++ % leaf.length], 0.9, 0, 0, 'fur');
    }
  }
  /** Low planter in front of the diner so the bushes sit in something. */
  planters(list, mat) {
    for (const [x, w] of list) {
      this.tex(at(box(w, 0.2, 0.08), x, 0.08, 5.5), this.surf[mat], true);
      this.add(at(box(w, 0.08, 0.66), x, 0.03, 5.14), '#7a4a30', 0.95);
    }
  }
  /** A customer's ride, parked outside. */
  saucer(x, y, z) {
    const hull = new THREE.LatheGeometry([[0, -0.3], [0.5, -0.27], [1.15, -0.06], [1.42, 0.05], [1.15, 0.17], [0.62, 0.3], [0, 0.32]].map(([a, b]) => new THREE.Vector2(a, b)), 48);
    this.add(at(hull, x, y, z), '#cfd8e2', 0.16, 1);
    this.add(at(ball(0.58, 28, 16), x, y + 0.2, z), '#4fd0c8', 0.06, 0.2, 0.35);
    this.add(at(new THREE.TorusGeometry(1.42, 0.035, 8, 60), x, y + 0.05, z, Math.PI / 2), '#c8352b', 0.3);
    for (let i = 0; i < 12; i++) this.add(at(ball(0.055, 10, 8), x + Math.cos(i * 0.5236) * 1.24, y + 0.14, z + Math.sin(i * 0.5236) * 1.24), i % 2 ? '#ffd27a' : '#ff6a4e', 0.4, 0, 2.4);
    for (let i = 0; i < 3; i++) this.add(at(cyl(0.03, 0.05, 0.62), x + Math.cos(i * 2.094) * 0.7, y - 0.44, z + Math.sin(i * 2.094) * 0.7), '#8f98a3', 0.25, 1);
  }

  road() {
    this.floor(-60, 60, -50, this.map.rim.z1 + 0.75, 'grass', -0.1);
    this.floor(-60, 60, 6.55, 12, 'street', -0.12);
    this.floor(-60, 60, 12, 40, 'grass', -0.1);
    for (let i = -8; i < 9; i++) this.add(at(box(1.5, 0.01, 0.18), i * 3, -0.112, 9.2), '#ffd98a', 0.7); // centre line
    const leaf = ['#3f9d46', '#57b34e', '#358a45'], closed = !!this.map.boarded;
    this.bushes([[-6.7, 5.15, 0.45], [-5.3, 5.15, 0.5], [-3.9, 5.15, 0.42], [0.7, 5.15, 0.45], [-7.7, -2.8, 0.75], [-7.8, 1.4, 0.8], [7.7, -2.6, 0.72], [7.9, 1.7, 0.8], [-8.8, -0.6, 0.7], [8.8, -5, 1], [-8.6, -5.4, 1]], leaf);
    // Lollipop trees behind the diner, grass tufts and daisies on the lawn
    let n = 0;
    for (const [x, z, h] of [[-5.6, -6.6, 1.5], [-2.6, -7.4, 1.8], [0.9, -6.7, 1.4], [4.6, -7.2, 1.7], [-9.6, -3.2, 1.5], [9.7, -1.2, 1.6], [-10, 3.2, 1.6], [10.2, 3.6, 1.4]]) {
      this.add(at(cyl(0.12, 0.17, h, 10), x, h / 2 - 0.1, z), '#a4673f', 0.8);
      for (const [dx, dy, dz, r] of [[0, 0.35, 0, 0.8], [0.5, 0, 0.15, 0.55], [-0.48, 0.05, 0.1, 0.58], [0.05, 0.85, 0, 0.52]]) this.add(at(ball(r, 14, 10), x + dx, h + dy, z + dz), leaf[n++ % 3], 0.9);
    }
    for (let i = 0; i < 90; i++) {
      const side = i % 3, x = side === 0 ? -7.1 - rnd(i, 1) * 5 : side === 1 ? 7 + rnd(i, 1) * 5 : -10 + rnd(i, 1) * 20, z = side === 2 ? -5.2 - rnd(i, 2) * 5 : -5 + rnd(i, 2) * 9.6;
      if (i % 4) for (let k = 0; k < 3; k++) this.add(at(cyl(0, 0.045, 0.2 + rnd(i, k) * 0.1, 4), x + k * 0.07 - 0.07, 0, z + (k % 2) * 0.05, 0, 0, (1 - k) * 0.35), '#4aa544', 0.9);
      else {
        this.add(at(ball(0.075, 8, 6).scale(1, 0.45, 1), x, 0.03, z), ['#ffffff', '#ffd1e0', '#fff0a8'][i % 3], 0.8);
        this.add(at(ball(0.035, 6, 5), x, 0.06, z), '#ffbe2e', 0.8);
      }
    }
    this.planters([[-5.5, 4.4], [0.75, 3.2]], 'brick');
    this.add(at(cyl(0.11, 0.13, 0.42), 7.2, 0.21, 5.7), '#c8352b', 0.35); // hydrant
    this.add(at(ball(0.115), 7.2, 0.43, 5.7), '#c8352b', 0.35);
    this.add(at(cyl(0.05, 0.05, 0.34), 7.2, 0.29, 5.7, 0, 0, Math.PI / 2), '#dfe6ec', 0.2, 1);
    this.saucer(0.5, 0.62, 8.5);
    if (closed) this.site();
    // Mesas on the horizon
    for (const [x, z, r, h] of [[-30, -44, 9, 3.6], [-10, -50, 14, 2.3], [15, -48, 7, 4.6], [23, -50, 10, 2.8], [40, -40, 11, 3.8], [-46, -30, 9, 4]]) this.add(at(cyl(r * 0.72, r, h, 9), x, h / 2 - 0.3, z), '#b0587a', 1);
  }

  /** Levels 1 to 3: the alley is still being built and its doors are boarded up. */
  site() {
    this.floor(2.75, 6.6, -4.7, this.map.rim.z1 + 0.25, 'dirt', -0.06);
    for (const [x, z] of this.map.boarded) {
      this.add(at(box(0.05, 0.86, 1.3), x - 0.17, 0.43, z), '#6b4630', 0.8);
      for (const [y, r] of [[0.28, 0.16], [0.52, -0.13], [0.76, 0.08]]) this.add(at(slab(0.07, 0.15, 1.72), x - 0.21, y, z, r), '#d9a066', 0.75, 0, 0, 'wood');
    }
    const cone = (x, z) => {
      this.add(at(slab(0.36, 0.05, 0.36), x, -0.03, z), '#d9501f', 0.6);
      this.add(at(cyl(0.035, 0.13, 0.42, 18), x, 0.2, z), '#ff7a2e', 0.55);
      this.add(at(cyl(0.075, 0.1, 0.1, 18), x, 0.23, z), '#fff6e0', 0.5);
    };
    for (const [x, z] of [[3.3, 3.7], [6.1, 3.6], [3.35, -1.5], [6.2, 0.4]]) cone(x, z);
    for (const z of [1.9]) { // striped barrier
      for (const x of [3.7, 5.6]) this.add(at(box(0.08, 0.72, 0.08), x, 0.3, z), '#fff6e0', 0.6);
      for (let i = 0; i < 8; i++) this.add(at(box(0.27, 0.2, 0.07), 3.72 + i * 0.267, 0.55, z), i % 2 ? '#fff6e0' : '#f0483e', 0.5);
    }
    for (let i = 0; i < 7; i++) this.add(at(slab(2.1, 0.12, 0.26), 4.75 + (i % 2) * 0.06, 0.02 + Math.floor(i / 3) * 0.13, -3.75 + (i % 3) * 0.3 + Math.floor(i / 3) * 0.1), ['#d9a066', '#cf955c', '#e3ad74'][i % 3], 0.75, 0, 0, 'wood');
    this.add(at(this.lump(0.72, 3, 2), 5.35, 0.0, -0.75), '#e8c88a', 1); // sand heap with a shovel
    this.add(at(cyl(0.028, 0.028, 0.9, 8), 5.15, 0.75, -0.55, 0.35, 0, -0.3), '#a4673f', 0.7);
    this.add(at(slab(0.2, 0.05, 0.1), 5.29, 1.2, -0.4, 0.35, 0, -0.3), '#f0483e', 0.5);
    for (let i = 0; i < 9; i++) this.add(at(slab(0.3, 0.13, 0.15), 3.55 + (i % 3) * 0.33, 0.02 + Math.floor(i / 3) * 0.14, -2.75 + (i % 2) * 0.04), i % 2 ? '#d9694c' : '#c95a42', 0.8);
  }

  beach() {
    this.floor(-60, 60, -50, 40, 'sand', -0.1);
    this.floor(-60, 60, -70, -7.6, 'sea', -0.085);
    // Wet sand and two lines of foam along the shore
    const shore = (z, w, c, y, k) => {
      const n = 80, pos = [], idx = [];
      for (let i = 0; i <= n; i++) {
        const x = -30 + (i / n) * 60, wave = Math.sin(x * 0.9 + k) * 0.16 + Math.sin(x * 2.1 + k * 2) * 0.07;
        pos.push(x, y, z + wave - w / 2, x, y, z + wave + w / 2);
        if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      this.add(g, c, 0.9);
    };
    shore(-7.35, 0.9, '#e2bd7c', -0.08, 1);
    shore(-7.65, 0.34, '#ffffff', -0.07, 1);
    shore(-8.5, 0.12, '#d6f6fa', -0.07, 2.6);
    const palm = (x, z, h, lean) => {
      for (let i = 0; i < 6; i++) { const t = i / 6; this.add(at(cyl(0.115 - t * 0.03, 0.14 - t * 0.03, h / 6 + 0.05, 10), x + lean * t * t, h * (t + 0.08), z, 0, 0, -lean * t * 0.5), i % 2 ? '#b9834f' : '#a87345', 0.85); }
      const tx = x + lean * 0.95;
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785 + x, c = ['#2fa45a', '#46b85f', '#279152'][i % 3];
        for (const [r, dy, tilt, len] of [[0.45, 0.08, -0.12, 0.52], [1.05, -0.12, -0.62, 0.42]]) {
          const g = ball(1, 12, 8).scale(len, 0.05, 0.2);
          g.rotateZ(tilt).translate(r, h + dy, 0).rotateY(a);
          this.add(g.translate(tx, 0, z), c, 0.8);
        }
      }
      for (let i = 0; i < 3; i++) this.add(at(ball(0.11, 12, 9), tx + Math.cos(i * 2.1) * 0.13, h - 0.07, z + Math.sin(i * 2.1) * 0.13), '#7a4a2b', 0.7);
    };
    for (const p of [[-9.4, -3.6, 2.5, 0.5], [-10.4, 1.6, 2.7, -0.4], [9.3, -4.2, 2.6, -0.5], [10.2, 1.4, 2.4, 0.4], [-4.9, -6.3, 2.1, 0.4], [0.4, -6.4, 2.3, -0.3], [5.4, -6.2, 2.2, 0.5]]) palm(...p);
    const parasol = (x, z, a, b) => {
      this.add(at(cyl(0.03, 0.03, 1.5, 8), x, 0.65, z), '#fff6e0', 0.5);
      for (let i = 0; i < 8; i++) this.add(at(new THREE.ConeGeometry(0.98, 0.42, 4, 1, false, i * Math.PI / 4, Math.PI / 4), x, 1.48, z), i % 2 ? a : b, 0.7, 0, 0, 'cloth');
      this.add(at(ball(0.06, 10, 8), x, 1.71, z), a, 0.5);
    };
    const towel = (x, z, ry, a, b) => { for (let i = 0; i < 5; i++) this.add(at(at(box(0.62, 0.03, 0.27), 0, 0, -0.54 + i * 0.27), x, -0.07, z, 0, ry), i % 2 ? a : b, 0.95, 0, 0, 'cloth'); };
    parasol(-8.6, 0.0, '#f0483e', '#fff6e0');
    towel(-8.1, 0.75, 0.3, '#3d8bea', '#fff6e0');
    parasol(8.5, -1.3, '#1fb5a8', '#fff6e0');
    towel(8.2, -0.5, -0.35, '#ffc933', '#fff6e0');
    towel(9.2, 3.0, 0.5, '#f0483e', '#ffd1e0');
    for (let i = 0; i < 6; i++) this.add(at(new THREE.SphereGeometry(0.3, 6, 14, i * Math.PI / 3, Math.PI / 3), -7.7, 0.2, 3.0, 0.5, 0, 0.35), ['#f0483e', '#fff6e0', '#3d8bea', '#fff6e0', '#ffc933', '#fff6e0'][i], 0.4);
    for (const [x, z, c, s, r] of [[-7.5, -4.3, '#ff7a4d', '#fff6e0', 0.16], [-7.95, -4.45, '#3dc2b4', '#ffe27a', -0.1], [7.4, -3.7, '#ffc933', '#f0483e', -0.14]]) { // boards standing in the sand
      this.add(at(ball(1, 20, 12).scale(0.27, 0.95, 0.05), x, 0.78, z, -0.1, 0, r), c, 0.3);
      this.add(at(ball(1, 16, 10).scale(0.06, 0.8, 0.055), x, 0.78, z + 0.005, -0.1, 0, r), s, 0.3);
    }
    for (const [x, z, r] of [[-7.4, 1.9, 0.3], [8.0, 1.9, 1.1], [9.0, -5.2, 2], [-8.5, -5.6, 0.7], [7.3, 4.2, 0.2]]) for (let i = 0; i < 5; i++) this.add(at(at(ball(1, 8, 6).scale(0.14, 0.04, 0.05), 0.12, 0, 0), x, -0.05, z, 0, r + i * 1.2566), '#ff8f5a', 0.8); // starfish
    const castle = [[0, 0, 0.3, 0.3], [-0.3, 0.12, 0.16, 0.42], [0.3, 0.1, 0.16, 0.42], [0, -0.26, 0.17, 0.58]];
    for (const [dx, dz, r, h] of castle) { this.add(at(cyl(r * 0.85, r, h, 14), -8.9 + dx, h / 2 - 0.1, 3.4 + dz), '#e3bd78', 1); this.add(at(cyl(0, r * 0.95, 0.2, 14), -8.9 + dx, h, 3.4 + dz), '#d6aa62', 1); }
    this.bushes([[-6.7, 5.12, 0.42], [-4.9, 5.12, 0.44], [-2.9, 5.12, 0.4], [-0.6, 5.12, 0.42]], ['#46b85f', '#ff8fa6', '#2fa45a', '#57c46a', '#ffd23f']);
    this.planters([[-3.6, 7.8]], 'deck');
    this.saucer(0.5, 0.62, 8.8);
    for (const [x, z, r, h] of [[-26, -52, 9, 2.6], [20, -56, 12, 3.4], [44, -48, 9, 2.4]]) this.add(at(ball(1, 18, 10).scale(r, h, r * 0.6), x, -0.4, z), '#6fbf8a', 1); // islands
  }

  moon() {
    this.floor(-60, 60, -60, 40, 'moon', -0.1);
    const crater = (x, z, r) => {
      this.add(at(new THREE.TorusGeometry(r, r * 0.17, 9, 36).scale(1, 1, 0.55), x, -0.09, z, Math.PI / 2), '#b3adc9', 1);
      this.add(at(cyl(r * 0.9, r * 0.9, 0.02, 32), x, -0.09, z), '#6b6587', 1);
    };
    for (const c of [[-8.6, -3.2, 0.95], [-9.6, 2.4, 0.6], [-7.7, 3.9, 0.35], [8.4, 3.2, 0.8], [9.6, -0.6, 0.5], [7.7, -5.7, 0.55], [-3.6, -6.4, 0.8], [2.2, -6.9, 1.1], [-7.4, -6.3, 0.4], [6.4, 7.4, 0.9], [-5, 8, 1.2]]) crater(...c);
    crater(4.3, 4.8, 0.26); // inside the "crater" room, flat enough to walk over
    crater(5.85, 3.9, 0.18);
    for (let i = 0; i < 26; i++) {
      const side = i % 3, x = side === 0 ? -7.3 - rnd(i, 1) * 4 : side === 1 ? 7.2 + rnd(i, 1) * 4 : -9 + rnd(i, 1) * 18, z = side === 2 ? -5.4 - rnd(i, 2) * 4 : -5 + rnd(i, 2) * 9.6;
      this.add(at(this.lump(0.1 + rnd(i, 3) * 0.2, x, i), x, -0.03, z), i % 2 ? '#77718f' : '#a59fbd', 1);
    }
    const crystals = (x, z, c) => { for (const [dx, dz, h, r] of [[0, 0, 0.75, 0], [0.18, 0.08, 0.5, -0.35], [-0.17, 0.05, 0.45, 0.4]]) this.add(at(cyl(0.02, 0.11, h, 6), x + dx, h / 2 - 0.1, z + dz, 0, 0, r), c, 0.2, 0, 0.75); };
    crystals(-7.6, 0.9, '#7fe6ff');
    crystals(7.5, 1.0, '#ff8ad8');
    crystals(8.9, -3.2, '#9d8cff');
    crystals(-9.9, -0.6, '#8effc0');
    // Toy rocket
    const [rx, rz] = [-8.9, -5.6];
    const body = new THREE.LatheGeometry([[0, 0], [0.42, 0], [0.56, 0.5], [0.5, 1.2], [0.27, 1.75], [0, 2.05]].map(([a, b]) => new THREE.Vector2(a, b)), 28);
    this.add(at(body, rx, 0.2, rz), '#fff6f0', 0.35);
    this.add(at(cyl(0, 0.33, 0.52, 28), rx, 2.05, rz), '#f0483e', 0.4);
    this.add(at(new THREE.TorusGeometry(0.17, 0.05, 10, 24), rx, 1.12, rz + 0.48), '#ffc933', 0.35);
    this.add(at(ball(0.15, 16, 12).scale(1, 1, 0.4), rx, 1.12, rz + 0.48), '#5ad6ff', 0.1, 0, 0.5);
    for (let i = 0; i < 3; i++) this.add(at(at(slab(0.09, 0.75, 0.5, 0.04), 0, 0.3, 0.62), rx, 0, rz, 0, i * 2.094 + 0.5), '#f0483e', 0.4);
    // Satellite dish, flag
    this.add(at(cyl(0.05, 0.09, 1.0, 10), 9.0, 0.4, -5.6), '#c9c3e2', 0.4, 0.5);
    this.add(at(new THREE.SphereGeometry(0.62, 24, 10, 0, 6.2832, 0, 1.0), 9.0, 1.02, -5.6, 2.3, 0, 0.4), '#efeaff', 0.4, 0.2);
    this.add(at(cyl(0.02, 0.02, 1.3, 8), -7.3, 0.5, -2.6), '#efeaff', 0.3, 0.6);
    this.add(at(box(0.62, 0.38, 0.03), -6.98, 0.96, -2.6), '#ffc933', 0.7, 0, 0, 'cloth');
    this.add(at(ball(0.09, 12, 9).scale(1, 1, 0.4), -6.98, 0.96, -2.59), '#3b1f3f', 0.6);
    for (let i = -9; i <= 9; i++) for (const z of [4.95, 6.42]) this.add(at(ball(0.06, 10, 8), i * 1.1, 0.02, z), i % 2 ? '#7fe6ff' : '#ff9ae0', 0.4, 0, 2);
    this.saucer(0.5, 0.62, 8.6);
    // Earth and the hills on the horizon
    this.add(at(ball(5.4, 40, 28), 17, 13, -52), '#3f8fe8', 0.9, 0, 0.45);
    for (const [a, b, r] of [[0.2, 0.3, 2.4], [-0.5, -0.2, 1.9], [0.55, -0.45, 1.6], [-0.35, 0.65, 1.3]]) this.add(at(ball(1, 16, 12).scale(r, r * 0.75, 0.5), 17 + Math.sin(a) * 5.1, 13 + Math.sin(b) * 5.1, -52 + Math.cos(a) * Math.cos(b) * 5.1), '#6fd07a', 0.9, 0, 0.4);
    for (const [x, z, r, h] of [[-32, -44, 13, 3.4], [-8, -52, 16, 2.4], [26, -50, 14, 3], [44, -40, 12, 4], [-48, -30, 11, 4]]) this.add(at(ball(1, 20, 10).scale(r, h, r * 0.6), x, -0.5, z), '#5d5680', 1);
  }

  castle() { castleSet(this); }
  fair() { fairSet(this); }

  // ---------------------------------------------------------------- the night shop
  market() {
    const { map } = this, { x0, x1, z1 } = map.rim, wood = ['#b9793f', '#c98a4e', '#a86a35'];
    this.floor(-60, 60, -50, 40, 'street', -0.1);
    this.beat = 'prop';
    const crate = (x, y, z, s, turn = 0) => {
      this.add(at(slab(s, s, s, 0.03), x, y + s / 2, z, 0, turn), wood[Math.round(Math.abs(x + z) * 3) % 3], 0.75, 0, 0, 'wood');
      for (const k of [0.12, 0.88]) this.add(at(slab(s + 0.03, s * 0.12, s + 0.03, 0.015), x, y + s * k, z, 0, turn), '#7a4a2b', 0.7, 0, 0, 'wood');
    };
    const barrel = (x, z, c) => {
      this.add(at(new THREE.LatheGeometry([[0, 0], [0.22, 0], [0.28, 0.3], [0.22, 0.62], [0, 0.62]].map(([a, b]) => new THREE.Vector2(a, b)), 22), x, 0, z), c, 0.65, 0, 0, 'wood');
      for (const y of [0.13, 0.49]) this.add(at(new THREE.TorusGeometry(0.255, 0.018, 8, 28), x, y, z, Math.PI / 2), '#3a3654', 0.3, 0.8);
    };
    // One look for each kind of thing: stages for the big machines, cabinets for tools, set tables for treats, crates for gadgets.
    map.stands.forEach((s, i) => {
      const { kind, big } = GEAR[s.id], top = big ? 0.18 : kind === 'tool' ? 0.72 : kind === 'treat' ? 0.66 : 0.6;
      this.together(s.x, s.z, () => {
        if (big) {
          this.add(at(slab(1.26, 0.1, 1.06, 0.04), s.x, 0.05, s.z), '#4a2f7a', 0.5);
          this.add(at(slab(1.12, 0.1, 0.92, 0.04), s.x, 0.14, s.z), '#ffc933', 0.4, 0.2);
          this.add(at(slab(1.02, 0.02, 0.82, 0.008), s.x, 0.19, s.z), '#fff1cf', 0.6, 0, 0, 'cloth');
          for (let k = -4; k <= 4; k++) this.add(at(ball(0.036, 10, 8), s.x + k * 0.142, 0.075, s.z + 0.535), k % 2 ? '#ff9ae0' : '#fff1a8', 0.4, 0, 2);
          for (const side of [-1, 1]) for (let k = 0; k < 6; k++) this.add(at(ball(0.036, 10, 8), s.x + side * 0.635, 0.075, s.z - 0.4 + k * 0.16), k % 2 ? '#ff9ae0' : '#fff1a8', 0.4, 0, 2);
        } else if (kind === 'tool') {
          this.add(at(slab(0.86, 0.66, 0.62, 0.04), s.x, 0.33, s.z), i % 2 ? '#1fb5a8' : '#e0684f', 0.5);
          this.add(at(slab(0.92, 0.07, 0.7, 0.03), s.x, 0.68, s.z), '#ffe2a8', 0.5, 0, 0, 'wood');
          this.add(at(slab(0.62, 0.34, 0.03, 0.02), s.x, 0.34, s.z + 0.31), '#fff6e0', 0.6);
          this.add(at(ball(0.035, 10, 8), s.x, 0.34, s.z + 0.34), '#ffc933', 0.25, 0.9);
        } else if (kind === 'treat') {
          this.add(at(cyl(0.44, 0.38, 0.6, 30), s.x, 0.32, s.z), '#f7efe6', 0.9, 0, 0, 'cloth');
          this.add(at(cyl(0.45, 0.45, 0.06, 30), s.x, 0.63, s.z), '#ff8fb8', 0.7, 0, 0, 'cloth');
          for (let k = 0; k < 9; k++) this.add(at(ball(0.075, 8, 6).scale(1, 0.7, 1), s.x + Math.cos(k * 0.698) * 0.42, 0.585, s.z + Math.sin(k * 0.698) * 0.42), '#ff8fb8', 0.7, 0, 0, 'cloth');
        } else {
          crate(s.x, 0, s.z, 0.56, 0);
          this.add(at(slab(0.66, 0.04, 0.62, 0.015), s.x, 0.585, s.z), '#7ae0ff', 0.6, 0, 0, 'cloth');
        }
      });
      if (s.id === 'robot') return; // that one is alive, see showBot in view.js
      const k = big ? { mop: 1.36, cart: 0.94 }[s.id] ?? 1.05 : 0.6, m = this.wares[s.id] = this.live(this.larder.ware(s.id).clone().scale(k, k, k), s.x, s.z);
      m.position.y = m.userData.top = top + 0.03;
    });
    { // the counter with the till
      const { x, z } = map.till;
      this.together(x, z, () => {
        this.add(at(slab(1.36, 0.8, 0.56, 0.05), x, 0.4, z), '#7b4aa0', 0.5);
        this.add(at(slab(1.46, 0.08, 0.68, 0.03), x, 0.83, z), '#ffe2a8', 0.5, 0, 0, 'wood');
        for (let i = 0; i < 5; i++) this.add(at(slab(0.18, 0.5, 0.03, 0.02), x - 0.5 + i * 0.25, 0.4, z + 0.285), i % 2 ? '#ffc933' : '#fff6e0', 0.6);
        this.add(at(slab(0.44, 0.2, 0.36, 0.04), x - 0.36, 0.97, z), '#f0483e', 0.35);
        this.add(at(slab(0.4, 0.2, 0.09, 0.03), x - 0.36, 1.15, z - 0.12, -0.25), '#f0483e', 0.35);
        this.add(at(slab(0.28, 0.1, 0.03, 0.01), x - 0.36, 1.18, z - 0.065, -0.25), '#8effc0', 0.3, 0, 1);
        for (let i = 0; i < 8; i++) this.add(at(slab(0.06, 0.03, 0.05, 0.01), x - 0.5 + (i % 4) * 0.092, 1.085, z + 0.02 + Math.floor(i / 4) * 0.08), '#fff6e0', 0.4);
        this.add(at(cyl(0.09, 0.11, 0.03), x + 0.4, 0.885, z + 0.05), '#ffc933', 0.25, 0.9); // bell
        this.add(at(ball(0.09, 16, 10).scale(1, 0.75, 1), x + 0.4, 0.91, z + 0.05), '#ffc933', 0.2, 0.9);
        this.add(at(cyl(0.012, 0.012, 0.05), x + 0.4, 0.99, z + 0.05), '#3a3654', 0.4);
      });
    }
    this.together(map.till.x, map.till.z, () => crate(map.keeper.x, 0, map.keeper.z, 0.42)); // the keeper stands on this
    // Rugs under both rows, and one red carpet for the machines
    for (const [id0, c, d] of [['coffee', '#c44f86', '#ff9cc4'], ['cake', '#2f7fa8', '#7ae0ff'], ['robot', '#b3344a', '#ffc933']]) {
      const row = map.stands.filter((s) => GEAR[s.id].kind === GEAR[id0].kind && !GEAR[s.id].big === !GEAR[id0].big), xs = row.map((s) => s.x), zs = row.map((s) => s.z), [xa, xb, za, zb] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      const big = !!GEAR[id0].big, x = (xa + xb) / 2, z = (za + zb) / 2 + 0.12, w = xb - xa + (big ? 1.6 : 1.3), h = zb - za + (big ? 1.5 : 1.35);
      this.add(at(slab(w, 0.02, h, 0.008), x, 0.008, z), c, 0.95, 0, 0, 'cloth');
      this.add(at(slab(w - 0.16, 0.02, h - 0.16, 0.008), x, 0.012, z), d, 0.95, 0, 0, 'cloth');
      this.add(at(slab(w - 0.24, 0.02, h - 0.24, 0.008), x, 0.016, z), c, 0.95, 0, 0, 'cloth');
    }
    // The way out: a mat with arrows between two lamps
    const e = map.exit;
    this.together(e.x, e.z, () => {
      this.add(at(slab(1.3, 0.03, 1.3, 0.012), e.x + 0.1, 0.008, e.z), '#2f8f55', 0.95, 0, 0, 'cloth');
      for (const x of [-0.3, 0.05, 0.4]) for (const s of [-1, 1]) this.add(at(slab(0.38, 0.035, 0.12, 0.012), e.x + x, 0.014, e.z + s * 0.12, 0, s * 0.75), '#d8ffb0', 0.8, 0, 0.5);
      for (const s of [-0.95, 0.95]) {
        this.add(at(cyl(0.05, 0.06, 1.5), x1, 0.75, e.z + s), '#dfe6ec', 0.12, 1);
        this.add(at(ball(0.13), x1, 1.58, e.z + s), '#b8ff8a', 0.4, 0, 2);
      }
    });
    this.beat = 'small';
    // A striped awning over the back wall, lanterns, barrels and boxes in the corners
    for (let i = 0; i < 26; i++) this.together(x0 + 0.25 + Math.floor(i / 5) * 2.5, -4, () => {
      const c = i % 2 ? '#fff6e0' : '#f0483e', x = x0 + 0.25 + i * 0.5;
      this.add(at(slab(0.5, 0.04, 0.6, 0.012), x, 1.44, -3.86, 0.32), c, 0.75, 0, 0, 'cloth');
      this.add(at(cyl(0.25, 0.25, 0.035, 20), x, 1.33, -3.57, Math.PI / 2), c, 0.75, 0, 0, 'cloth');
    });
    this.festoon([[x0, z1], [x1, z1]], 0.72);
    for (const [x, z, c] of [[-6.05, 2.95, '#b9793f'], [-5.5, 3.25, '#c96a4e'], [5.3, 3.28, '#4f78a8']]) this.together(x, z, () => barrel(x, z, c));
    for (const [x, y, z, s, r] of [[5.95, 0, 3.05, 0.6, 0.2], [5.9, 0.6, 3.1, 0.42, -0.3], [-6.1, 0, -2.5, 0.5, 0.15], [6.14, 0, -1.5, 0.46, 0.1]]) this.together(x, z, () => crate(x, y, z, s, r));
    this.beat = 'around';
    // Other stalls of the market, closed for tonight
    const tent = (x, z, a, b, s = 1) => {
      for (let i = 0; i < 8; i++) this.add(at(new THREE.ConeGeometry(1.5 * s, 0.9 * s, 4, 1, false, i * Math.PI / 4, Math.PI / 4), x, 1.75 * s, z), i % 2 ? a : b, 0.8, 0, 0, 'cloth');
      this.add(at(cyl(1.18 * s, 1.25 * s, 1.35 * s, 24), x, 0.62 * s, z), a, 0.85, 0, 0, 'cloth');
      this.add(at(slab(0.6 * s, 0.95 * s, 0.1, 0.03), x, 0.42 * s, z + 1.2 * s), '#2a1f3c', 0.9);
      this.add(at(ball(0.12 * s), x, 2.25 * s, z), '#ffc933', 0.3, 0.6);
    };
    tent(-9.4, -2.4, '#3d8bea', '#fff6e0');
    tent(-9.0, 2.6, '#1fb5a8', '#ffe27a', 0.85);
    tent(9.6, -3.2, '#ff8a4e', '#fff6e0', 1.05);
    tent(-4.6, -7.6, '#c44f86', '#fff6e0', 1.1);
    tent(0.8, -8.2, '#8a6bff', '#ffd1e0', 1.2);
    tent(5.4, -7.4, '#3dc25e', '#fff6e0', 1.0);
    for (const [x, z] of [[-7.6, 0.4], [7.6, -1.6], [7.7, 3.4], [-7.5, -4.9], [3.1, -5.6], [-1.9, -5.6]]) {
      this.add(at(cyl(0.035, 0.05, 1.9, 10), x, 0.85, z), '#3a3654', 0.4, 0.6);
      this.add(at(ball(0.17, 16, 12).scale(1, 1.2, 1), x, 1.9, z), '#ffb35c', 0.5, 0, 1.8);
    }
    this.saucer(-3.4, 0.62, 8.2);
    for (const [x, z, r, h] of [[-30, -44, 12, 3.4], [-8, -52, 16, 2.6], [24, -50, 13, 3.4], [44, -40, 12, 4]]) this.add(at(ball(1, 20, 10).scale(r, h, r * 0.6), x, -0.5, z), '#43336b', 1);
  }

  belt() {
    this.tread = null;
    const b = this.map.belt;
    if (!b) return;
    if (!this.treadTex) {
      const c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = c.height = 128;
      g.fillStyle = '#4a4668';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#565278';
      g.fillRect(0, 0, 58, 128);
      g.strokeStyle = '#ffc933';
      g.lineWidth = 13;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(46, 34);
      g.lineTo(78, 64);
      g.lineTo(46, 94);
      g.stroke();
      const t = this.treadTex = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      this.treadMat = falls(new THREE.MeshLambertMaterial({ map: t }));
    }
    const w = b.x1 - b.x0, d = b.z1 - b.z0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
    this.treadTex.repeat.set(Math.round(w / d), 1);
    this.anchor = { x, z };
    this.tread = new THREE.Mesh(this.stamp(at(new THREE.PlaneGeometry(w, d), x, 0.05, z, -Math.PI / 2)), this.treadMat);
    this.tread.receiveShadow = true;
    this.group.add(this.tread);
    this.add(at(box(w, 0.045, d), x, 0.022, z), '#3a3654', 0.7);
    for (const s of [b.z0, b.z1]) this.add(at(slab(w + 0.1, 0.09, 0.07), x, 0.045, s), '#31d3c6', 0.4);
    for (const s of [b.x0, b.x1]) this.add(at(cyl(0.06, 0.06, d + 0.05, 14), s, 0.045, z, Math.PI / 2), '#c9c3e2', 0.3, 0.7);
    this.anchor = null;
  }

  // ---------------------------------------------------------------- kept between maps
  sign() {
    const g = this.signGroup = new THREE.Group();
    const p = [];
    const add = (geo, ...a) => p.push(part(geo, ...a));
    add(at(new RoundedBoxGeometry(3.7, 0.98, 0.16, 3, 0.07), 0, 0.72, 0), '#14262e', 0.35, 0.3);
    add(at(new RoundedBoxGeometry(3.82, 0.07, 0.2, 2, 0.03), 0, 1.22, 0), '#dfe6ec', 0.12, 1);
    add(at(new RoundedBoxGeometry(3.82, 0.07, 0.2, 2, 0.03), 0, 0.22, 0), '#dfe6ec', 0.12, 1);
    for (const x of [-1.5, 1.5]) add(at(cyl(0.06, 0.06, 0.4), x, 0.05, 0), '#dfe6ec', 0.15, 1);
    const m = new THREE.Mesh(merge(p), this.mat);
    m.castShadow = true;
    g.add(m);
    const col = [new THREE.Color('#ff1c12').multiplyScalar(2.4), new THREE.Color('#ff9a0a').multiplyScalar(1.9), new THREE.Color('#00c9c4').multiplyScalar(2.2)];
    this.neon = neonLetters(3.2, col);
    for (const w of this.neon) { w.position.set(0, 0.72, 0.14); g.add(w); }
    // Chasing bulbs around the edge
    const n = 34;
    this.bulbs = new THREE.InstancedMesh(ball(0.028, 8, 6), new THREE.MeshBasicMaterial(), n * 2);
    const o = new THREE.Object3D();
    for (let i = 0; i < n * 2; i++) {
      o.position.set(-1.78 + ((i % n) / (n - 1)) * 3.56, i < n ? 1.14 : 0.3, 0.1);
      o.updateMatrix();
      this.bulbs.setMatrixAt(i, o.matrix);
      this.bulbs.setColorAt(i, new THREE.Color('#ffd27a'));
    }
    g.add(this.bulbs);
    g.rotation.x = -0.3; // placed by build()
    this.scene.add(g);
  }

  sky() {
    this.skyU = { low: { value: new THREE.Vector3() }, high: { value: new THREE.Vector3() }, glow: { value: new THREE.Vector3() }, stars: { value: 1 } };
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(70, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; uniform vec3 low, high, glow; uniform float stars;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        void main() {
          float y = clamp(d.y, 0.0, 1.0);
          vec3 c = mix(low, high, smoothstep(0.0, 0.42, y));
          c = mix(c, glow, exp(-y * 14.0) * 0.8);
          vec2 g = vec2(atan(d.x, d.z) * 42.0, d.y * 60.0), i = floor(g);
          float r = h(i); vec2 f = fract(g) - vec2(0.3 + 0.4 * h(i + 3.0), 0.3 + 0.4 * h(i + 7.0));
          c += step(1.0 - 0.05 * stars, r) * smoothstep(0.1, 0.0, length(f)) * smoothstep(0.1, 0.35, y + 0.1 * stars - 0.1) * 0.8;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })));
    this.scene.fog = new THREE.Fog('#f3a07c', 26, 74);
  }

  lights() {
    const s = this.scene;
    s.add(this.hemi = new THREE.HemisphereLight('#dfe8ff', '#d79a78', 1));
    const key = this.key = new THREE.DirectionalLight('#ffe6bf', 2.3);
    key.position.set(4.6, 11.5, 7.2);
    key.castShadow = true;
    Object.assign(key.shadow.camera, { left: -10, right: 10, top: 9, bottom: -8.2, near: 1, far: 28 });
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.025;
    key.shadow.radius = 5;
    key.shadow.intensity = 0.7;
    s.add(key);
    this.rim = new THREE.DirectionalLight('#a9b8ff', 0.8);
    this.rim.position.set(-6, 6, -8);
    s.add(this.rim);
    this.extra = [this.rim]; // switched off on slow machines
    const point = (c, p, r) => { const l = new THREE.PointLight(c, p, r, 1.8); s.add(l); this.extra.push(l); return l; };
    this.lamp = point('#ffc36b', 5, 6);
    this.fire = point('#ff7a2e', 2.2, 3.6);
  }

  /** Colours, light positions and the baked floor light for the current map. */
  mood() {
    const { map, theme: t, skyU: sky } = this;
    for (const k of ['low', 'high', 'glow']) sky[k].value.fromArray(t.sky[k]);
    sky.stars.value = t.sky.stars;
    this.scene.fog.color.set(t.fog[0]);
    [this.scene.fog.near, this.scene.fog.far] = t.fog.slice(1);
    this.hemi.color.set(t.hemi[0]);
    this.hemi.groundColor.set(t.hemi[1]);
    this.key.color.set(t.key[0]);
    this.rim.color.set(t.rim);
    this.tone = { hemi: t.hemi[2], key: t.key[1] };
    { // the shadows cover the diner, wherever its middle is
      const x = (this.edge.x0 + this.edge.x1) / 2, z = (this.edge.z1 - 4.5) / 2;
      this.key.position.set(4.6 + x, 11.5, 7.2 + z);
      this.key.target.position.set(x, 0, z);
      this.key.target.updateMatrixWorld();
    }
    const { x0, x1, z1 } = this.edge, rect = { x: x0 - 2.45, z: -6.5, w: x1 - x0 + 5, d: z1 + 8.75 };
    if (map.stands) {
      const { till, exit, stands } = map, L = [
        ...stands.map((s) => ({ x: s.x, z: s.z + 0.5, r: 1.1, c: [0.2, 0.15, 0.07] })),
        { x: till.x, z: till.z + 0.7, r: 1.7, c: [0.5, 0.32, 0.12] }, { x: exit.x, z: exit.z, r: 1.5, c: [0.12, 0.42, 0.1], open: 1 },
        { x: -5.2, z: 0.4, r: 2, c: [0.22, 0.16, 0.2] },
      ];
      this.fire.position.set(till.x - 0.4, 1.6, till.z + 0.6);
      this.lamp.intensity = 5;
      this.lamp.position.set(0, 2.4, 0.6);
      this.floorLight = bakeFloorLight(rect, [...map.walls, ...map.props], L, (...a) => map.clearFraction(...a), t.base);
      this.group.add(this.floorLight);
      return;
    }
    const grills = map.stations.filter((s) => s.kind === 'grill'), gx = grills.reduce((a, g) => a + g.x, 0) / grills.length, gz = grills[0].z;
    this.fire.position.set(gx, 1.3, gz + 0.55);
    this.lamp.intensity = map.lamp ? 5 : 0; // stays in the scene: the number of lights must not change
    this.lamp.color.set(map.pit ? '#ff2a1c' : '#ffc36b');
    if (map.lamp) this.lamp.position.set(map.lamp.x - 0.55, 2.1, map.lamp.z);
    if (map.pit) this.lamp.position.set(4.5, 1.5, 3.3); // only burns while somebody is busy at a hook, see update()

    const pool = (r, rad, c) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, r: rad, c }), { restroom, kitchen, prep } = map.rooms, { x: mx, z: mz, side } = map.mat;
    const L = [
      ...map.tables.map((q) => ({ x: q.x, z: q.z + 0.5, r: 1.55, c: [0.26, 0.19, 0.08] })),
      pool(restroom, 2.2, [0.14, 0.18, 0.2]), pool(kitchen, 2.6, [0.24, 0.17, 0.08]), ...(prep ? [pool(prep, 2.3, [0.24, 0.17, 0.08])] : []),
      { x: gx, z: gz + 0.45, r: 1.1, c: [0.3, 0.12, 0.0] },
      { x: mx, z: side ? mz : z1 + 0.25, r: 1.2, c: [0.4, 0.26, 0.08], open: 1 },
      { x: this.signX - 1.15, z: z1 + 1.65, r: 1.3, c: [0.7, 0.1, 0.06], open: 1 }, { x: this.signX + 1.15, z: z1 + 1.65, r: 1.3, c: [0.0, 0.45, 0.46], open: 1 }, // under the sign
    ];
    if (map.lamp) L.push({ x: map.lamp.x - 0.65, z: map.lamp.z, r: 2.1, c: [0.55, 0.36, 0.08] });
    if (map.pit) { // dim down there, but for the lanterns
      const { cellar: r } = map.rooms, x = (r.x0 + r.x1) / 2;
      L.push({ x, z: 0.8, r: 2.6, c: [-0.3, -0.34, -0.24] }, { x, z: 3.6, r: 3, c: [-0.32, -0.4, -0.3] });
      for (const [a, b, k] of [[5.7, 1.35, 1.6], [5.7, 4.0, 1.6], [2.8, 3.3, 1.5]]) L.push({ x: a, z: b, r: k, c: [0.42, 0.22, 0.06], open: 1 });
      for (const s of map.stations) if (s.kind === 'hook') L.push({ x: s.x, z: s.z + 0.7, r: 1.7, c: [0.34, 0.02, 0.03], open: 1 }); // a red shine that nobody can explain
    }
    if (map.theme === 'fair') {
      const { backstage } = map.rooms;
      L.push(pool(backstage, 2.4, [0.2, 0.1, 0.16]), { x: 0.15, z: 1.4, r: 3.2, c: [0.22, 0.16, 0.05] }, { x: 4.4, z: 1.7, r: 2.4, c: [0.24, 0.14, 0.12] });
      for (const s of map.stations) if (s.ride) L.push({ x: s.x, z: s.z + 0.75, r: 1.9, c: [0.42, 0.18, 0.4], open: 1 });
      for (const q of [-7.4, -4.4, 2.9, 6.3]) L.push({ x: q, z: 5.0, r: 1.3, c: [0.3, 0.2, 0.06], open: 1 }); // strings of lamps on the fence
    }
    if (map.theme === 'road' && map.lamp) L.push({ x: 5.9, z: 2.6, r: 1.5, c: [0.25, 0.14, 0.06] });
    this.floorLight = bakeFloorLight(rect, [...map.walls, ...map.props], L, (...a) => map.clearFraction(...a), t.base, map.pit && [...this.around([rect.x, rect.x + rect.w, rect.z, rect.z + rect.d]), [map.rooms.cellar.x0, map.rim.x1, map.rooms.cellar.z0, map.rim.z1, -map.pit.deep]]);
    this.group.add(this.floorLight);
  }

  /** The set `t` seconds into its fall from the sky; Infinity when it stands. */
  raise(t) {
    DROP.value = Math.min(t, 1e3);
    const show = Math.min(Math.max((t - 2) / 1.3, 0), 1);
    this.floorLight.material.userData.show.value = show * show * (3 - 2 * show);
    this.signGroup.position.y = fallen(t - SIGN_AT);
  }
  /** Moment and place at which the big sign comes down. */
  get slam() { return { at: SIGN_AT + FALL_TIME, x: this.signX, z: this.map.rim.z1 + 1.1 }; }

  /** busy: the processor runs. turbo: it is overclocked. smart: the grills have a face. chute: seconds until something drops out, `well`: it went that way. open: which side the door sign shows. gutting: somebody works at a hook. */
  update(t, dt, { busy, turbo, smart, chute, well, motion, open, siren, gutting }) {
    // The word HIDE cannot help itself.
    const k = t % 9, off = motion && ((k > 6.2 && k < 6.28) || (k > 6.4 && k < 6.5) || (k > 6.62 && k < 7.5));
    this.neon[2].userData.mat.color.copy(this.neon[2].userData.base).multiplyScalar(off ? 0.05 : 1);
    if (motion && Math.floor(t * 6) !== this.chase) {
      this.chase = Math.floor(t * 6);
      const c = new THREE.Color(), n = this.bulbs.count / 2;
      for (let i = 0; i < n * 2; i++) this.bulbs.setColorAt(i, c.set('#ffcf7a').multiplyScalar((i + this.chase) % 3 ? 0.35 : 2.6));
      this.bulbs.instanceColor.needsUpdate = true;
    }
    if (this.map.stands) return;
    this.fire.intensity = 2.2 + (motion ? Math.sin(t * 13) * 0.6 + Math.sin(t * 29) * 0.4 : 0);
    if (this.map.pit) { // the light down there turns red, and does not hold still
      this.dread = (this.dread ?? 0) + ((gutting ? 1 : 0) - (this.dread ?? 0)) * Math.min(1, dt * 7);
      const v = Math.sin(t * 23) * Math.sin(t * 7.3);
      this.lamp.intensity = this.dread * 16 * (!motion ? 1 : v > 0.55 ? 0.3 : 0.85 + 0.15 * v);
    }
    this.flip = (this.flip ?? 0) + ((open ? Math.PI : 0) - (this.flip ?? 0)) * (motion ? 1 - Math.exp(-dt * 7) : 1);
    this.board.rotation.x = this.flip + (motion ? Math.sin(t * 1.7) * 0.05 : 0);
    if (siren || this.siren) { // blue and red light sweeps over the diner
      this.siren = siren;
      this.rim.color.set(!siren ? this.theme.rim : Math.sin(t * 9) > 0 ? '#ff3040' : '#3070ff');
      this.rim.intensity = siren && motion ? 3.2 : 0.8;
    }
    const wob = busy ? Math.sin(t * 38) * 0.035 : 0;
    this.processor.scale.set(1 + wob, 1 - wob, 1 + wob);
    this.processor.rotation.z = busy ? Math.sin(t * 31) * 0.02 : 0;
    this.booster.visible = turbo;
    for (const m of this.smart) m.visible = smart;
    this.booster.position.y = this.processor.position.y + 0.62 + (busy && motion ? Math.abs(Math.sin(t * 47)) * 0.04 : 0);
    for (const [o, on] of [[this.chute, !well], [this.well, well]]) if (o) { const q = on && chute > 0 ? Math.sin(t * 34) * 0.07 * Math.min(1, chute) : 0; o.scale.set(1 + q, 1 - q, 1 + q); }
    if (this.wheel && motion) this.wheel.rotation.z = t * 0.09;
    if (this.tread) this.treadTex.offset.x = (this.treadTex.offset.x - (this.map.belt.vx * dt * this.treadTex.repeat.x) / (this.map.belt.x1 - this.map.belt.x0)) % 1;
  }
}
