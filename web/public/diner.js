// The static set: rooms, street, props, sign and lights. Decoration only, collision lives in shared/world.js.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as W from '/shared/world.js';
import { worldUV, bakeFloorLight, bakeModel, part, merge, uber } from './surfaces.js';
import { neonLetters } from './neon.js';

const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);

/** Small studio used only for reflections: warm lamps, a cool window and two neon strips. */
export function makeEnvironment(renderer) {
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  s.background = new THREE.Color('#1b2138');
  const lamp = (c, k, x, y, z, w, h, d) => {
    const m = new THREE.Mesh(box(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }));
    m.position.set(x, y, z);
    s.add(m);
  };
  lamp('#ffdfb0', 9, 0, 6, 0, 5, 0.2, 1.2);
  lamp('#ffdfb0', 7, 0, 6, 4, 5, 0.2, 0.8);
  lamp('#8fb4ff', 3, -7, 3, -2, 0.2, 4, 5);
  lamp('#ff4b3e', 6, 3, 1.4, 8, 4, 0.5, 0.2);
  lamp('#5fe3e0', 5, -4, 1.4, 8, 3, 0.5, 0.2);
  lamp('#6d5140', 1, 0, -3, 0, 14, 0.2, 14);
  const env = pm.fromScene(s, 0.03).texture;
  pm.dispose();
  return env;
}

export class Diner {
  constructor(scene, models, surfaces) {
    this.scene = scene;
    this.models = models;
    this.parts = []; // everything merged into one static mesh
    this.surf = surfaces;
    this.floors();
    this.walls();
    this.props();
    this.decor();
    this.street();
    this.sign();
    this.sky();
    this.lights();
    const m = new THREE.Mesh(merge(this.parts), uber());
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    this.parts = null;
  }

  add(geo, color, rough, metal, glow, type) { this.parts.push(part(geo, color, rough, metal, glow, type)); }
  /** Textured geometry, UV-mapped in metres. */
  tex(geo, mat, cast = false) {
    const m = new THREE.Mesh(worldUV(geo), mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }
  floor(x0, x1, z0, z1, mat, y = 0) {
    return this.tex(at(new THREE.PlaneGeometry(x1 - x0, z1 - z0), (x0 + x1) / 2, y, (z0 + z1) / 2, -Math.PI / 2), mat);
  }

  floors() {
    const s = this.surf;
    this.floor(-6.5, 2.6, -0.8, 4.3, s.dining);
    this.floor(-6.5, -2.45, -4.6, -0.8, s.restroom);
    this.floor(-2.45, 2.6, -4.6, -0.8, s.kitchen);
    this.floor(2.6, 6.5, -4.7, 4.6, s.alley);
    this.floor(-60, 60, -50, 5.0, s.grass, -0.1);
    this.floor(-60, 60, 6.55, 12, s.street, -0.12);
    this.floor(-60, 60, 12, 40, s.grass, -0.1);
    this.tex(at(box(120, 0.12, 1.75), 0, -0.06, 5.68), s.walk);
    // Dashed centre line
    for (let i = -8; i < 9; i++) this.add(at(box(1.5, 0.01, 0.13), i * 3, -0.112, 9.2), '#e0b95c', 0.7);
    // Foundation
    this.tex(at(box(13.4, 0.12, 9.5), 0, -0.065, -0.15), s.walk);
  }

  walls() {
    const by = { wall: [], brick: [], trim: [] }, caps = [], rails = [];
    for (const w of W.WALLS) {
      by[w.mat].push(at(box(w.w, w.h, w.d), w.x, w.h / 2, w.z));
      caps.push(at(new RoundedBoxGeometry(w.w + 0.07, 0.09, w.d + 0.07, 2, 0.035), w.x, w.h + 0.03, w.z));
      rails.push(at(box(w.w + 0.025, 0.1, w.d + 0.025), w.x, 0.05, w.z));
      if (w.mat !== 'brick') this.add(at(box(w.w + 0.02, 0.035, w.d + 0.02), w.x, w.h - 0.05, w.z), '#dfe6ec', 0.16, 1);
    }
    const s = this.surf;
    this.tex(merge([...by.wall, ...by.trim]), s.subway, true);
    this.tex(merge(by.brick), s.brick, true);
    this.tex(merge(caps), s.wood, true);
    for (const r of rails) this.add(r, '#2b2320', 0.4);
  }

  /** Put a baked model into the static mesh. */
  put(name, x, z, scale, skip) {
    const g = bakeModel(this.models[name], { skip });
    if (scale) g.scale(...scale);
    this.parts.push(g.translate(x, 0, z));
  }
  /** Keep a model as its own mesh because it moves. */
  live(name, x, z, opts) {
    const m = new THREE.Mesh(bakeModel(this.models[name], opts), this.liveMat ??= uber());
    m.position.set(x, 0, z);
    m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  props() {
    for (const t of W.TABLE_CENTERS) this.put('prop_diner_booth', t.x, t.z, [0.76, 0.88, 0.84]);
    this.put('prop_restroom_sink', -3.35, -4.05);
    this.stations = W.STATIONS.map((s) => {
      if (s.kind === 'processor') return this.live(s.model, s.x, s.z);
      this.put(s.model, s.x, s.z);
      return null;
    });
    this.lids = W.HIDE_SPOTS.map((h) => {
      let lid = null;
      this.models[h.model].traverse((o) => { if (!lid && o.name.startsWith(h.lid)) lid = o; });
      this.put(h.model, h.x, h.z, null, lid);
      if (!lid) return null;
      const m = this.live(h.model, h.x, h.z, { only: lid });
      m.position.add(lid.getWorldPosition(new THREE.Vector3()));
      return m;
    });
    this.wetSign = this.live('prop_wet_sign', 0, 0);
    this.radio = this.live('prop_radio', W.RADIO_POS.x, W.RADIO_POS.z);
  }

  decor() {
    // Condiments on every table
    for (const t of W.TABLE_CENTERS) {
      const y = 0.655;
      const bottle = (x, z, c) => {
        this.add(at(cyl(0.032, 0.036, 0.13), t.x + x, y + 0.065, t.z + z), c, 0.25);
        this.add(at(cyl(0.008, 0.026, 0.055), t.x + x, y + 0.155, t.z + z), c, 0.3);
      };
      bottle(-0.07, -0.24, '#c8281e');
      bottle(0.01, -0.25, '#e8b021');
      this.add(at(new RoundedBoxGeometry(0.1, 0.11, 0.08, 2, 0.015), t.x + 0.12, y + 0.055, t.z - 0.24), '#dfe6ec', 0.12, 1);
      this.add(at(box(0.07, 0.03, 0.05), t.x + 0.12, y + 0.12, t.z - 0.24), '#fffaf0', 0.9);
    }
    // Back wall: menu board, clock, posters, towel rail
    const frame = (x, y, w, h, c) => {
      this.add(at(box(w + 0.07, h + 0.07, 0.04), x, y, -4.39), '#3a2418', 0.45, 0, 0, 'wood');
      this.add(at(box(w, h, 0.045), x, y, -4.385), c, 0.75);
    };
    frame(-1.0, 1.0, 0.7, 0.36, '#1d2b28');
    for (let i = 0; i < 4; i++) this.add(at(box(0.42 - (i % 2) * 0.12, 0.025, 0.05), -1.08 + (i % 2) * 0.03, 1.1 - i * 0.07, -4.382), '#f2ead2', 0.9);
    frame(-4.55, 0.95, 0.34, 0.44, '#d9503f');
    this.add(at(ball(0.09), -4.55, 0.98, -4.37), '#f3d06a', 0.8);
    this.add(at(cyl(0.17, 0.17, 0.05, 28), 0.3, 1.12, -4.38, Math.PI / 2), '#dfe6ec', 0.15, 1);
    this.add(at(cyl(0.145, 0.145, 0.055, 28), 0.3, 1.12, -4.378, Math.PI / 2), '#fbf6e6', 0.5);
    this.add(at(box(0.016, 0.1, 0.06), 0.3, 1.16, -4.376), '#22211f', 0.5);
    this.add(at(box(0.07, 0.014, 0.06), 0.33, 1.12, -4.376), '#22211f', 0.5);
    // Knife rail and hanging pans above the prep counter
    this.add(at(box(0.8, 0.03, 0.03), 1.25, 1.18, -4.37), '#dfe6ec', 0.15, 1);
    for (let i = 0; i < 4; i++) this.add(at(cyl(0.075 + (i % 2) * 0.025, 0.06, 0.03, 18), 0.95 + i * 0.2, 1.02, -4.35, Math.PI / 2), i % 2 ? '#b8683a' : '#3a3e46', 0.28, 0.95);
    // Entrance: mat, chrome posts with globe lamps
    this.add(at(new RoundedBoxGeometry(1.45, 0.03, 0.62, 2, 0.012), -1.8, 0.004, 3.96), '#8f2a22', 0.95, 0, 0, 'cloth');
    this.add(at(box(1.25, 0.03, 0.42), -1.8, 0.008, 3.96), '#a8382c', 0.95, 0, 0, 'cloth');
    for (const x of [-2.6, -1.0]) {
      this.add(at(cyl(0.05, 0.06, 0.62), x, 0.31, 4.27), '#dfe6ec', 0.12, 1);
      this.add(at(ball(0.11), x, 0.7, 4.27), '#ffd9a0', 0.4, 0, 2.2);
    }
    // Alley lamp
    this.add(at(cyl(0.045, 0.07, 2.4), 5.85, 1.2, -1.05), '#23262e', 0.45, 0.7);
    this.add(at(cyl(0.12, 0.15, 0.1), 5.85, 0.05, -1.05), '#23262e', 0.45, 0.7);
    this.add(at(cyl(0.03, 0.03, 0.5), 5.62, 2.4, -1.05, 0, 0, Math.PI / 2), '#23262e', 0.45, 0.7);
    this.add(at(cyl(0.06, 0.2, 0.16, 20), 5.36, 2.36, -1.05), '#1f4a45', 0.35, 0.3);
    this.add(at(ball(0.1), 5.36, 2.28, -1.05), '#ffcf7d', 0.4, 0, 3);
    // Crate with ashtray
    this.add(at(new RoundedBoxGeometry(0.34, 0.5, 0.34, 2, 0.02), 5.45, 0.25, -0.35), '#7a4929', 0.7, 0, 0, 'wood');
    this.add(at(cyl(0.09, 0.07, 0.04), 5.45, 0.52, -0.35), '#3a3e46', 0.3, 0.8);
    // Festoon lights along the alley's outer wall
    const wire = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28, z = -4.3 + t * 8.4, y = 1.06 - Math.abs(Math.sin(t * Math.PI * 4)) * 0.2 + 0.12;
      wire.push(new THREE.Vector3(6.5, y, z));
      if (i % 2) this.add(at(ball(0.042, 10, 8), 6.5, y - 0.05, z), ['#ff8a5c', '#ffd27a', '#7fe6dc'][((i - 1) / 2) % 3], 0.4, 0, 2.4);
    }
    this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 60, 0.012, 5), '#15161a', 0.8);
    // Manhole and bin bags beside the dumpster
    this.add(at(cyl(0.34, 0.34, 0.012, 28), 3.7, 0.006, 2.6), '#2c2f36', 0.42, 0.8);
    this.add(at(cyl(0.25, 0.25, 0.014, 28), 3.7, 0.008, 2.6), '#3d414a', 0.5, 0.8, 0, 'metal');
    for (const [x, z, r] of [[6.05, -4.3, 0.24], [6.22, -4.0, 0.19]]) {
      const b = ball(r, 14, 10);
      b.scale(1, 0.85, 1);
      this.add(at(b, x, r * 0.8, z), '#1c1e24', 0.24);
    }
  }

  street() {
    // Bushes: clumps of lumpy spheres
    const leaf = ['#2f6b3a', '#3d8246', '#275a35'];
    const spots = [[-5.9, 5.15, 0.5], [-3.9, 5.15, 0.42], [0.7, 5.15, 0.45], [-7.7, -2.8, 0.75], [-7.8, 1.4, 0.8], [7.7, -2.6, 0.72], [7.9, 1.7, 0.8],
      [-8.8, -0.6, 0.7], [-3, -6.2, 0.8], [3.2, -6.4, 0.9], [8.8, -5, 1], [-8.6, -5.4, 1]];
    let n = 0;
    for (const [x, z, r] of spots) for (let i = 0; i < 7; i++) {
      const a = i * 2.4, q = i ? r * 0.62 : 0, ico = new THREE.IcosahedronGeometry(r * (i ? 0.52 : 0.72), 2);
      ico.deleteAttribute('uv');
      ico.deleteAttribute('normal');
      const g = mergeVertices(ico), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const s = 1 + 0.11 * Math.sin(p.getX(k) * 23 + i) * Math.sin(p.getY(k) * 19 + x) * Math.sin(p.getZ(k) * 21);
        p.setXYZ(k, p.getX(k) * s, p.getY(k) * s * 0.85, p.getZ(k) * s);
      }
      g.computeVertexNormals();
      this.add(at(g, x + Math.cos(a) * q, r * (0.42 + (i % 3) * 0.13), z + Math.sin(a) * q * 0.8), leaf[n++ % 3], 0.9, 0, 0, 'fur');
    }
    // Low planter in front of the diner so the bushes sit in something
    for (const [x, w] of [[-4.75, 3.5], [0.75, 3.2]]) {
      this.tex(at(box(w, 0.2, 0.08), x, 0.08, 5.5), this.surf.brick, true);
      this.add(at(box(w, 0.08, 0.66), x, 0.03, 5.14), '#33241b', 0.95);
    }
    // Hydrant
    this.add(at(cyl(0.11, 0.13, 0.42), 7.2, 0.21, 5.7), '#c8352b', 0.35);
    this.add(at(ball(0.115), 7.2, 0.43, 5.7), '#c8352b', 0.35);
    this.add(at(cyl(0.05, 0.05, 0.34), 7.2, 0.29, 5.7, 0, 0, Math.PI / 2), '#dfe6ec', 0.2, 1);
    // A customer's ride, parked at the kerb
    const u = [0.5, 0.62, 8.5];
    const hull = new THREE.LatheGeometry([[0, -0.3], [0.5, -0.27], [1.15, -0.06], [1.42, 0.05], [1.15, 0.17], [0.62, 0.3], [0, 0.32]].map(([a, b]) => new THREE.Vector2(a, b)), 48);
    this.add(at(hull, ...u), '#cfd8e2', 0.16, 1);
    this.add(at(ball(0.58, 28, 16), u[0], u[1] + 0.2, u[2]), '#4fd0c8', 0.06, 0.2, 0.35);
    this.add(at(new THREE.TorusGeometry(1.42, 0.035, 8, 60), u[0], u[1] + 0.05, u[2], Math.PI / 2), '#c8352b', 0.3);
    for (let i = 0; i < 12; i++) this.add(at(ball(0.055, 10, 8), u[0] + Math.cos(i * 0.5236) * 1.24, u[1] + 0.14, u[2] + Math.sin(i * 0.5236) * 1.24), i % 2 ? '#ffd27a' : '#ff6a4e', 0.4, 0, 2.4);
    for (let i = 0; i < 3; i++) this.add(at(cyl(0.03, 0.05, 0.62), u[0] + Math.cos(i * 2.094) * 0.7, 0.18, u[2] + Math.sin(i * 2.094) * 0.7), '#8f98a3', 0.25, 1);
  }

  sign() {
    const g = this.signGroup = new THREE.Group();
    const p = [];
    const add = (geo, ...a) => p.push(part(geo, ...a));
    add(at(new RoundedBoxGeometry(3.7, 0.98, 0.16, 3, 0.07), 0, 0.72, 0), '#14262e', 0.35, 0.3);
    add(at(new RoundedBoxGeometry(3.82, 0.07, 0.2, 2, 0.03), 0, 1.22, 0), '#dfe6ec', 0.12, 1);
    add(at(new RoundedBoxGeometry(3.82, 0.07, 0.2, 2, 0.03), 0, 0.22, 0), '#dfe6ec', 0.12, 1);
    for (const x of [-1.5, 1.5]) add(at(cyl(0.06, 0.06, 0.4), x, 0.05, 0), '#dfe6ec', 0.15, 1);
    const m = new THREE.Mesh(merge(p), uber());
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
    const s = new THREE.Mesh(new THREE.SphereGeometry(70, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        void main() {
          float y = clamp(d.y, 0.0, 1.0);
          vec3 c = mix(vec3(0.20, 0.09, 0.19), vec3(0.028, 0.036, 0.11), smoothstep(0.0, 0.34, y));
          c = mix(c, vec3(0.42, 0.15, 0.13), exp(-y * 16.0) * 0.55);
          vec2 g = vec2(atan(d.x, d.z) * 42.0, d.y * 60.0), i = floor(g);
          float r = h(i); vec2 f = fract(g) - vec2(0.3 + 0.4 * h(i + 3.0), 0.3 + 0.4 * h(i + 7.0));
          c += step(0.93, r) * smoothstep(0.1, 0.0, length(f)) * smoothstep(0.02, 0.2, y) * (r - 0.9) * 14.0;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.scene.add(s);
    this.scene.fog = new THREE.Fog('#2a1c3c', 24, 58);
    // Mesas on the horizon
    for (const [x, z, r, h] of [[-30, -44, 9, 3.6], [-10, -50, 14, 2.3], [15, -48, 7, 4.6], [23, -50, 10, 2.8], [40, -40, 11, 3.8], [-46, -30, 9, 4]]) {
      this.add(at(cyl(r * 0.72, r, h, 9), x, h / 2 - 0.3, z), '#5b3860', 1);
    }
  }

  lights() {
    const s = this.scene;
    s.add(this.hemi = new THREE.HemisphereLight('#b9c6ff', '#7a5136', 0.85));
    const key = this.key = new THREE.DirectionalLight('#ffe3ba', 2.0);
    key.position.set(4.6, 11.5, 7.2);
    key.castShadow = true;
    Object.assign(key.shadow.camera, { left: -9.5, right: 9.5, top: 8.5, bottom: -7.5, near: 1, far: 28 });
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.025;
    key.shadow.radius = 5;
    key.shadow.intensity = 0.82;
    s.add(key);
    const rim = new THREE.DirectionalLight('#7f9cff', 0.75);
    rim.position.set(-6, 6, -8);
    s.add(rim);
    this.extra = [rim]; // switched off on slow machines
    const lamp = (c, p, x, y, z, r) => { const l = new THREE.PointLight(c, p, r, 1.8); l.position.set(x, y, z); s.add(l); this.extra.push(l); return l; };
    lamp('#ffc36b', 5, 5.3, 2.1, -1.05, 6);
    this.fire = lamp('#ff7a2e', 2.2, 1.2, 1.3, -3.1, 3.6);

    const warm = [0.62, 0.46, 0.26], L = [
      ...W.TABLE_CENTERS.map((t) => ({ x: t.x, z: t.z + 0.5, r: 1.55, c: warm })),
      { x: -2, z: 0.1, r: 3.6, c: [0.34, 0.27, 0.17] },
      { x: -4.5, z: -2.6, r: 2.2, c: [0.42, 0.5, 0.52] },
      { x: 0, z: -2.6, r: 2.6, c: [0.6, 0.48, 0.32] },
      { x: 0.4, z: -3.2, r: 1.1, c: [0.5, 0.2, 0.04] },
      { x: 5.2, z: -1.05, r: 2.1, c: [1.0, 0.68, 0.24] },
      { x: 5.9, z: 2.6, r: 1.5, c: [0.4, 0.22, 0.12] },
      { x: -1.8, z: 4.5, r: 1.2, c: [0.7, 0.45, 0.2], open: 1 },
      { x: 3.4, z: 5.9, r: 1.3, c: [1.1, 0.14, 0.08], open: 1 },
      { x: 5.7, z: 5.9, r: 1.3, c: [0.05, 0.75, 0.72], open: 1 },
    ];
    s.add(bakeFloorLight({ x: -9, z: -6.5, w: 18, d: 13 }, [...W.WALLS, ...W.PROPS], L, W.clearFraction));
  }

  update(t, busyProcessor, motion) {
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
    const p = this.stations.find(Boolean), wob = busyProcessor ? Math.sin(t * 38) * 0.035 : 0;
    p.scale.set(1 + wob, 1 - wob, 1 + wob);
    p.rotation.z = busyProcessor ? Math.sin(t * 31) * 0.02 : 0;
  }
}
