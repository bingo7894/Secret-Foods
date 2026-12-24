// The static set: rooms, surroundings, props, sign and lights. Decoration only, collision lives in shared/world.js.
// build(map) swaps the set for another map. Sky, sign and lights stay, so shaders are never recompiled mid-game.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { worldUV, bakeFloorLight, bakeModel, part, merge, uber } from './surfaces.js';
import { neonLetters } from './neon.js';

const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const slab = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, r);
const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
const rnd = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };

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
};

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
    this.mat = uber(); // everything that never moves
    this.liveMat = uber();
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
    this.parts = []; // merged into one static mesh below
    this.floors();
    this.walls();
    this.props();
    this.decor();
    this[map.theme]();
    this.belt();
    // Things outside the shadow map's area skip the shadow pass.
    const far = (g) => { g.computeBoundingSphere(); const c = g.boundingSphere.center; return Math.abs(c.x) > 7.4 || c.z < -5.2; };
    for (const outside of [false, true]) {
      const list = this.parts.filter((g) => far(g) === outside);
      if (!list.length) continue;
      const m = new THREE.Mesh(merge(list), this.mat);
      m.castShadow = !outside;
      m.receiveShadow = true;
      this.group.add(m);
    }
    this.parts = null;
    this.mood();
  }

  add(geo, color, rough, metal, glow, type) { this.parts.push(part(geo, color, rough, metal, glow, type)); }
  /** Textured geometry, UV-mapped in metres. */
  tex(geo, mat, cast = false) {
    const m = new THREE.Mesh(worldUV(geo), mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    this.group.add(m);
    return m;
  }
  floor(x0, x1, z0, z1, name, y = 0) {
    return this.tex(at(new THREE.PlaneGeometry(x1 - x0, z1 - z0), (x0 + x1) / 2, y, (z0 + z1) / 2, -Math.PI / 2), this.surf[name]);
  }

  floors() {
    const { rooms, span: [x0, x1] } = this.map, s = this.surf;
    for (const [name, r] of Object.entries(rooms)) this.floor(r.x0, r.x1, r.z0, r.z1, this.theme.floor[r.floor || name]);
    this.tex(at(box(x1 - x0, 0.12, 9.5), (x0 + x1) / 2, -0.065, -0.15), s.walk); // foundation
    this.tex(at(box(120, 0.12, 1.75), 0, -0.06, 5.68), s[this.theme.walk]); // the path in front
  }

  walls() {
    const plain = [], brick = [], { skirt, stripe, cap } = this.theme.trim;
    for (const w of this.map.walls) {
      const bricks = w.mat === 'brick';
      (bricks ? brick : plain).push(at(box(w.w, w.h, w.d), w.x, w.h / 2, w.z));
      this.add(at(new RoundedBoxGeometry(w.w + 0.1, 0.13, w.d + 0.1, 3, 0.055), w.x, w.h + 0.03, w.z), bricks ? '#ffd9a8' : cap, 0.5);
      if (bricks) continue;
      this.add(at(box(w.w + 0.03, w.h * 0.34, w.d + 0.03), w.x, w.h * 0.17, w.z), skirt, 0.5);
      this.add(at(slab(w.w + 0.06, 0.05, w.d + 0.06), w.x, w.h * 0.34, w.z), '#fff6e4', 0.45);
      this.add(at(box(w.w + 0.05, 0.07, w.d + 0.05), w.x, w.h - 0.07, w.z), stripe, 0.45);
    }
    this.tex(merge(plain), this.surf[this.theme.wall], true);
    if (brick.length) this.tex(merge(brick), this.surf.brick, true);
  }

  model(name, skip) {
    const key = skip ? `${name} without lid` : name;
    if (!this.baked.has(key)) this.baked.set(key, this.models[name] ? bakeModel(this.models[name], { skip }) : this.larder.thing(name));
    return this.baked.get(key).clone();
  }
  /** Put a baked model into the static mesh. */
  put(name, x, z, scale, skip) {
    const g = this.model(name, skip);
    if (scale) g.scale(...scale);
    this.parts.push(g.translate(x, 0, z));
  }
  /** Something that moves keeps its own mesh. */
  live(geo, x, z) {
    const m = new THREE.Mesh(geo, this.liveMat);
    m.position.set(x, 0, z);
    m.castShadow = m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  props() {
    const { map } = this;
    for (const t of map.tables) this.put('prop_diner_booth', t.x, t.z, [0.76, 0.88, 0.84]);
    this.put('prop_restroom_sink', map.sink.x, map.sink.z);
    this.processor = null;
    for (const s of map.stations) {
      if (s.kind === 'processor') this.processor = this.live(this.model(s.model), s.x, s.z);
      else this.put(s.model, s.x, s.z);
    }
    { // the sign at the door: closed on one side, open on the other
      const { things } = this.models, sign = things.children.find((o) => o.name === 'open_sign'), board = sign.children.find((o) => o.name === 'Board'), { x, z } = map.openSign;
      this.parts.push(bakeModel(things, { only: sign, skip: board }).translate(x, 0, z));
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
    if (map.chute) { // where things land: a padded mat with a target
      const { x, z } = map.chute.out;
      this.add(at(cyl(0.56, 0.6, 0.05, 32), x, 0.025, z), '#ffc933', 0.7, 0, 0, 'cloth');
      this.add(at(cyl(0.4, 0.4, 0.052, 32), x, 0.028, z), '#fff6e0', 0.7, 0, 0, 'cloth');
      this.add(at(cyl(0.22, 0.22, 0.055, 24), x, 0.03, z), '#f0483e', 0.7, 0, 0, 'cloth');
    }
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
    for (const t of map.tables) {
      const y = 0.655;
      const bottle = (x, z, c) => {
        this.add(at(cyl(0.032, 0.036, 0.13), t.x + x, y + 0.065, t.z + z), c, 0.25);
        this.add(at(cyl(0.008, 0.026, 0.055), t.x + x, y + 0.155, t.z + z), c, 0.3);
      };
      bottle(-0.07, -0.24, '#c8281e');
      bottle(0.01, -0.25, '#e8b021');
      this.add(at(slab(0.1, 0.11, 0.08, 0.015), t.x + 0.12, y + 0.055, t.z - 0.24), '#dfe6ec', 0.12, 1);
      this.add(at(box(0.07, 0.03, 0.05), t.x + 0.12, y + 0.12, t.z - 0.24), '#fffaf0', 0.9);
    }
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
      const [x, z] = turn ? [-6.57, mz + s] : [mx + s, 4.27];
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
    if (lights) { // festoon along the outer wall
      const [[ax, az], [bx, bz]] = lights, wire = [];
      for (let i = 0; i <= 28; i++) {
        const t = i / 28, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = 1.18 - Math.abs(Math.sin(t * Math.PI * 4)) * 0.2;
        wire.push(new THREE.Vector3(x, y, z));
        if (i % 2) this.add(at(ball(0.042, 10, 8), x, y - 0.05, z), ['#ff8a5c', '#ffd27a', '#7fe6dc'][((i - 1) / 2) % 3], 0.4, 0, 2.4);
      }
      this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 60, 0.012, 5), '#15161a', 0.8);
    }
    if (junk) { // manhole, bin bags beside the dumpster
      const [hx, hz] = junk.hole, [bx, bz] = junk.bags;
      this.add(at(cyl(0.34, 0.34, 0.012, 28), hx, 0.006, hz), '#2c2f36', 0.42, 0.8);
      this.add(at(cyl(0.25, 0.25, 0.014, 28), hx, 0.008, hz), '#3d414a', 0.5, 0.8, 0, 'metal');
      for (const [x, z, r] of [[bx, bz, 0.24], [bx + 0.17, bz + 0.3, 0.19]]) this.add(at(ball(r, 14, 10).scale(1, 0.85, 1), x, r * 0.8, z), '#3a3b52', 0.4);
    }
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
    this.floor(-60, 60, -50, 5.0, 'grass', -0.1);
    this.floor(-60, 60, 6.55, 12, 'street', -0.12);
    this.floor(-60, 60, 12, 40, 'grass', -0.1);
    for (let i = -8; i < 9; i++) this.add(at(box(1.5, 0.01, 0.18), i * 3, -0.112, 9.2), '#ffd98a', 0.7); // centre line
    const leaf = ['#3f9d46', '#57b34e', '#358a45'], closed = !!this.map.boarded;
    this.bushes([[-5.9, 5.15, 0.5], [-3.9, 5.15, 0.42], [0.7, 5.15, 0.45], [-7.7, -2.8, 0.75], [-7.8, 1.4, 0.8], [7.7, -2.6, 0.72], [7.9, 1.7, 0.8], [-8.8, -0.6, 0.7], [8.8, -5, 1], [-8.6, -5.4, 1]], leaf);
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
    this.planters([[-4.75, 3.5], [0.75, 3.2]], 'brick');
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
    this.floor(2.75, 6.6, -4.7, 4.5, 'dirt', -0.06);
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
    this.bushes([[-5.6, 5.12, 0.42], [-3.4, 5.12, 0.4], [-0.9, 5.12, 0.42]], ['#46b85f', '#ff8fa6', '#2fa45a', '#57c46a', '#ffd23f']);
    this.planters([[-3.3, 6.2]], 'deck');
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
    crater(3.6, 3.75, 0.26); // inside the "crater" room, flat enough to walk over
    crater(5.9, 3.85, 0.18);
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
      this.treadMat = new THREE.MeshLambertMaterial({ map: t });
    }
    const w = b.x1 - b.x0, d = b.z1 - b.z0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
    this.treadTex.repeat.set(Math.round(w / d), 1);
    this.tread = new THREE.Mesh(at(new THREE.PlaneGeometry(w, d), x, 0.05, z, -Math.PI / 2), this.treadMat);
    this.tread.receiveShadow = true;
    this.group.add(this.tread);
    this.add(at(box(w, 0.045, d), x, 0.022, z), '#3a3654', 0.7);
    for (const s of [b.z0, b.z1]) this.add(at(slab(w + 0.1, 0.09, 0.07), x, 0.045, s), '#31d3c6', 0.4);
    for (const s of [b.x0, b.x1]) this.add(at(cyl(0.06, 0.06, d + 0.05, 14), s, 0.045, z, Math.PI / 2), '#c9c3e2', 0.3, 0.7);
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
    g.position.set(4.55, 0, 5.25);
    g.rotation.x = -0.3;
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
    Object.assign(key.shadow.camera, { left: -9.5, right: 9.5, top: 8.5, bottom: -7.5, near: 1, far: 28 });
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
    const grills = map.stations.filter((s) => s.kind === 'grill'), gx = grills.reduce((a, g) => a + g.x, 0) / grills.length, gz = grills[0].z;
    this.fire.position.set(gx, 1.3, gz + 0.55);
    this.lamp.intensity = map.lamp ? 5 : 0; // stays in the scene: the number of lights must not change
    if (map.lamp) this.lamp.position.set(map.lamp.x - 0.55, 2.1, map.lamp.z);

    const pool = (r, rad, c) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, r: rad, c }), { restroom, kitchen, prep } = map.rooms, { x: mx, z: mz, side } = map.mat;
    const L = [
      ...map.tables.map((q) => ({ x: q.x, z: q.z + 0.5, r: 1.55, c: [0.26, 0.19, 0.08] })),
      pool(restroom, 2.2, [0.14, 0.18, 0.2]), pool(kitchen, 2.6, [0.24, 0.17, 0.08]), ...(prep ? [pool(prep, 2.3, [0.24, 0.17, 0.08])] : []),
      { x: gx, z: gz + 0.45, r: 1.1, c: [0.3, 0.12, 0.0] },
      { x: mx, z: side ? mz : 4.5, r: 1.2, c: [0.4, 0.26, 0.08], open: 1 },
      { x: 3.4, z: 5.9, r: 1.3, c: [0.7, 0.1, 0.06], open: 1 }, { x: 5.7, z: 5.9, r: 1.3, c: [0.0, 0.45, 0.46], open: 1 }, // under the sign
    ];
    if (map.lamp) L.push({ x: map.lamp.x - 0.65, z: map.lamp.z, r: 2.1, c: [0.55, 0.36, 0.08] });
    if (map.theme === 'road' && map.lamp) L.push({ x: 5.9, z: 2.6, r: 1.5, c: [0.25, 0.14, 0.06] });
    this.floorLight = bakeFloorLight({ x: -9, z: -6.5, w: 18, d: 13 }, [...map.walls, ...map.props], L, (...a) => map.clearFraction(...a), t.base);
    this.group.add(this.floorLight);
  }

  /** busy: the processor runs. turbo: it is overclocked. chute: seconds until something drops out. open: which side the door sign shows. */
  update(t, dt, { busy, turbo, chute, motion, open, siren }) {
    // The word HIDE cannot help itself.
    const k = t % 9, off = motion && ((k > 6.2 && k < 6.28) || (k > 6.4 && k < 6.5) || (k > 6.62 && k < 7.5));
    this.neon[2].userData.mat.color.copy(this.neon[2].userData.base).multiplyScalar(off ? 0.05 : 1);
    if (motion && Math.floor(t * 6) !== this.chase) {
      this.chase = Math.floor(t * 6);
      const c = new THREE.Color(), n = this.bulbs.count / 2;
      for (let i = 0; i < n * 2; i++) this.bulbs.setColorAt(i, c.set('#ffcf7a').multiplyScalar((i + this.chase) % 3 ? 0.35 : 2.6));
      this.bulbs.instanceColor.needsUpdate = true;
    }
    this.fire.intensity = 2.2 + (motion ? Math.sin(t * 13) * 0.6 + Math.sin(t * 29) * 0.4 : 0);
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
    this.booster.position.y = 0.62 + (busy && motion ? Math.abs(Math.sin(t * 47)) * 0.04 : 0);
    if (this.chute) { const q = chute > 0 ? Math.sin(t * 34) * 0.07 * Math.min(1, chute) : 0; this.chute.scale.set(1 + q, 1 - q, 1 + q); }
    if (this.tread) this.treadTex.offset.x = (this.treadTex.offset.x - (this.map.belt.vx * dt * this.treadTex.repeat.x) / (this.map.belt.x1 - this.map.belt.x0)) % 1;
  }
}
