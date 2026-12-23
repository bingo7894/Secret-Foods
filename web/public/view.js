// three.js view of a sim snapshot: characters, items, effects and labels. Holds no game rules.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as W from '/shared/world.js';
import {
  S, K, ITEM_NAMES, isDish, isEvidence, isPrepped, isRaw, BOAR, MAX_SODA, SHIFT_DURATION, nightConfig,
  VISION_RANGE, VISION_HALF_ANGLE, COOK_TIME, BURN_TIME, PROCESS_DURATION,
} from '/shared/sim.js';
import { bakeModel, makeSurfaces, part, merge, uber } from './surfaces.js';
import { Diner, makeEnvironment } from './diner.js';
import { Particles, Post, PUFF, GLOW, STAR, BUBBLE } from './fx.js';
import { dishIcon } from './icons.js';

export const ACCENT = ['#3B7DD8', '#F26D5B'];
const GOO = ['#B54CFF', '#36E0A8'];
const CONE_SEGS = 40;
const FOV = 32.5;
const GOLD = '#FFD23F';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const ease = (t) => t * t * (3 - 2 * t);
function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export class View {
  constructor(canvas, labelRoot, quality) {
    this.canvas = canvas;
    this.labelRoot = labelRoot;
    this.models = {};
    this.ents = new Map();
    this.labels = new Map();
    this.pops = [];
    this.swings = new Map();
    this.time = 0;
    this.shake = 0;
    this.punch = 0;
    this.freeze = 0; // hit-stop, seconds
    this.menu = 1; // 1 = street camera behind the menus, 0 = play camera
    this.danger = 0;
    this.keyNames = [['E', 'Space'], ['E', 'Space']]; // use and bonk, per chef
    this.quality = quality;
    this.slow = this.frames = 0;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 0, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // redrawn every second frame, see render()
    this.scene = new THREE.Scene();
    this.env = this.scene.environment = makeEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.55;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 90);
    this.focus = new THREE.Vector2();
    this.fx = new Particles(this.scene);
    this.post = new Post(this.renderer, this.scene, this.camera);
    this.tmp = new THREE.Vector3();
    addEventListener('resize', () => this.resize());
  }

  /** 2: everything, sharper on high-density screens. 1: fewer pixels, smaller shadows. 0: no post effects. */
  setQuality(q) {
    this.quality = q;
    const post = q > 0;
    this.renderer.toneMapping = post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.72;
    for (const l of this.diner.extra) l.visible = q === 2;
    this.scene.environment = q ? this.env : null;
    this.diner.hemi.intensity = [1.5, 1.05, 0.85][q];
    const size = q === 2 ? 2048 : 1024, sh = this.diner.key.shadow;
    if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); sh.map?.dispose(); sh.map = null; }
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.dpr = [Math.min(devicePixelRatio, 1) * 0.85, Math.min(devicePixelRatio, 1.5) * 0.8, Math.min(devicePixelRatio, 1.5)][this.quality];
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.post.resize(w, h, this.dpr);
    this.camera.aspect = w / h;
    // Keep the whole diner in frame on narrow screens.
    this.half = Math.tan((FOV / 2) * (Math.PI / 180)) * Math.max(1, 1.74 / this.camera.aspect);
    this.labelPx = Math.max(9, (h / (2 * this.half * 17.3)) * 0.19);
    this.labelRoot.style.fontSize = `${this.labelPx}px`;
    for (const l of this.labels.values()) l.w = l.h = 0;
  }

  /** Step quality down when the machine cannot keep up (never back up, to avoid flicker). */
  watchSpeed(dt) {
    if (dt > 0.2 || document.hidden || this.time < 4 || !this.quality || this.lockQuality) return;
    this.frames++;
    if (dt > 1 / 42) this.slow++;
    if (this.frames < 90) return;
    if (this.slow > 45) this.setQuality(this.quality - 1);
    this.frames = this.slow = 0;
  }

  async load(onProgress) {
    const names = ['chef_player', 'alien_boar', 'alien_deer', 'item_meat_boar', 'item_meat_deer', 'item_plate_dish', 'item_lure_soda',
      'prop_diner_booth', 'prop_restroom_sink', 'prop_wet_sign', 'prop_radio', ...new Set([...W.STATIONS, ...W.HIDE_SPOTS].map((s) => s.model))];
    const loader = new GLTFLoader();
    let n = 0;
    const files = Promise.all(names.map(async (m) => {
      this.models[m] = (await loader.loadAsync(`/models/${m}.glb`)).scene;
      onProgress(++n / names.length);
    }));
    await new Promise((r) => setTimeout(r, 30)); // let the requests go out, then paint textures while they arrive
    const surfaces = makeSurfaces();
    await files;
    this.diner = new Diner(this.scene, this.models, surfaces);
    this.buildShared();
    this.setQuality(this.quality);
    // Compile shaders while the loading text is up, not on the first frame. One of each moving thing is enough.
    const warm = [this.makeChef(0), this.makeAlien(0), this.makeItem(K.SODA), this.makeGoo(0)];
    this.scene.add(...warm);
    this.renderer.setRenderTarget(this.quality ? this.post.rt : null);
    await this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.scene.remove(...warm);
    this.keep = warm; // holding on to these keeps their shader programs alive between customers
  }

  buildShared() {
    const M = this.models, accent = (hex) => (name, c) => { if (/accent/i.test(name)) c.set(hex); };
    const tint = (hex, k) => (_, c) => c.lerp(new THREE.Color(hex), k);
    this.geo = {
      chef: ACCENT.map((c) => bakeModel(M.chef_player, { recolor: accent(c) })),
      alien: [bakeModel(M.alien_boar), bakeModel(M.alien_deer)],
      item: {
        [K.RAW_BOAR]: bakeModel(M.item_meat_boar), [K.RAW_DEER]: bakeModel(M.item_meat_deer),
        [K.PREPPED_BOAR]: this.chopped('#C4354F'), [K.PREPPED_DEER]: this.chopped('#8E1B22'),
        [K.BOAR_STEAK]: bakeModel(M.item_plate_dish), [K.DEER_BURGER]: this.burger(),
        [K.BURNT]: bakeModel(M.item_plate_dish, { recolor: tint('#1c1a19', 0.9) }),
        [K.SODA]: bakeModel(M.item_lure_soda), [K.BOAR_CAP]: this.cap(), [K.DEER_CASE]: this.antler(),
      },
    };
    this.itemMat = uber({ rim: '#ffe2b0', rimPower: 0.35 });
    this.gooMat = GOO.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.06, emissive: c, emissiveIntensity: 0.55, transparent: true, opacity: 0.93, envMapIntensity: 1.6 }));
    this.gooGeo = this.goo();
    this.starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(GOLD).multiplyScalar(1.7) });

    const ring = (r0, r1, color, k = 1) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, opacity: 0.9, depthWrite: false }));
      m.renderOrder = 1;
      return m;
    };
    this.makeRing = ring;
    this.spots = [ring(0.5, 0.56, GOLD, 1.3), ring(0.5, 0.56, GOLD, 1.3)];
    // Tutorial pointer
    this.guide = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(GOLD).multiplyScalar(1.5), depthTest: false, transparent: true }));
    cone.rotation.x = Math.PI;
    cone.renderOrder = 9; // never hidden behind a wall or a chef
    this.guide.add(cone, ring(0.42, 0.52, GOLD, 1.5));
    for (const o of [...this.spots, this.guide]) { o.visible = false; this.scene.add(o); }
    // Cooking progress, one bar per station
    this.bars = W.STATIONS.map((s) => {
      const g = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1);
      const back = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: '#14110f' }));
      back.scale.set(0.8, 0.13, 0.05);
      const fill = new THREE.Mesh(box, new THREE.MeshBasicMaterial());
      g.add(back, fill);
      g.position.set(s.x, 1.36, s.z + 0.1);
      g.rotation.x = -0.75;
      this.scene.add(g);
      return { g, fill };
    });
  }

  // ---------------------------------------------------------------- small models
  chopped(c) {
    const g = [], col = new THREE.Color(c);
    for (let i = 0; i < 6; i++) {
      const b = new THREE.BoxGeometry(0.11, 0.08, 0.1).rotateY(i * 1.3).translate(Math.cos(i * 1.05) * 0.1, 0.05 + (i % 2) * 0.05, Math.sin(i * 1.05) * 0.09);
      g.push(part(b, col.clone().offsetHSL(0, 0, (i % 3) * 0.03), 0.34, 0, 0, 'meat'));
    }
    return merge(g);
  }
  burger() {
    const cyl = (r0, r1, h, y) => new THREE.CylinderGeometry(r0, r1, h, 24).translate(0, y, 0);
    const g = [
      part(cyl(0.24, 0.17, 0.03, 0.02), '#fff6ea', 0.12), part(cyl(0.145, 0.135, 0.05, 0.065), '#c9822f', 0.6),
      part(cyl(0.155, 0.155, 0.045, 0.11), '#4a1c0e', 0.4, 0, 0, 'meat'), part(new THREE.BoxGeometry(0.24, 0.014, 0.24).rotateY(0.6).translate(0, 0.14, 0), '#ffbe2e', 0.35),
      part(cyl(0.17, 0.165, 0.02, 0.155), '#58a83a', 0.5), part(cyl(0.145, 0.145, 0.018, 0.172), '#d8392b', 0.25),
      part(new THREE.SphereGeometry(0.15, 24, 10, 0, 6.2832, 0, Math.PI / 2).scale(1, 0.78, 1).translate(0, 0.18, 0), '#d38c35', 0.42),
    ];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 0.028 * Math.sqrt(i) * 1.25, y = 0.18 + Math.sqrt(Math.max(0, 0.0225 - r * r)) * 0.78;
      g.push(part(new THREE.SphereGeometry(0.011, 6, 5).translate(Math.cos(a) * r, y, Math.sin(a) * r), '#fff0c8', 0.6));
    }
    return merge(g);
  }
  cap() {
    return merge([
      part(new THREE.SphereGeometry(0.19, 24, 12, 0, 6.2832, 0, Math.PI / 2).scale(1, 0.75, 1).translate(0, 0.03, 0), '#F07A2E', 0.75, 0, 0.12, 'cloth'),
      part(new THREE.CylinderGeometry(0.15, 0.15, 0.025, 20).scale(1, 1, 0.9).translate(0, 0.035, 0.14), '#C95A18', 0.75, 0, 0.12, 'cloth'),
      part(new THREE.SphereGeometry(0.025, 8, 6).translate(0, 0.175, 0), '#fff0c8', 0.5),
    ]);
  }
  antler() {
    const g = [];
    const bone = (len, x, y, rz) => g.push(part(new THREE.CapsuleGeometry(0.024, len, 4, 8).rotateZ(rz).translate(x, y, 0), '#E8C374', 0.45, 0, 0.1));
    for (const s of [-1, 1]) { bone(0.26, 0.1 * s, 0.14, -s * 0.5); bone(0.12, 0.2 * s, 0.2, -s * 1.25); bone(0.1, 0.08 * s, 0.26, s * 0.5); }
    return merge(g);
  }
  goo() {
    const segs = 56, rings = 8, pos = [0, 0.05, 0], idx = [];
    for (let r = 1; r <= rings; r++) for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2, k = r / rings;
      const R = 0.62 * (1 + 0.16 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5) + 0.05 * Math.sin(a * 9 + 2));
      pos.push(Math.cos(a) * R * k, 0.02 + 0.045 * Math.sqrt(1 - k ** 4) + 0.006 * Math.sin(a * 4 + k * 9), Math.sin(a) * R * k);
      const n = (r - 1) * segs + 1, j = (i + 1) % segs;
      if (r === 1) idx.push(0, 1 + j, 1 + i);
      else { const p = n - segs; idx.push(p + i, p + j, n + i, p + j, n + j, n + i); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // ---------------------------------------------------------------- entity factories
  character(geo, rim, rimPower) {
    const mat = uber({ rim, rimPower }), m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  makeChef(slot) {
    const g = new THREE.Group(), body = this.character(this.geo.chef[slot], ACCENT[slot], 0.8);
    g.add(body, this.makeRing(0.35, 0.42, ACCENT[slot], 1.6).translateY(0.03));
    g.userData = { body, own: [body.material], phase: 0 };
    return g;
  }

  makeAlien(sp) {
    const g = new THREE.Group(), body = this.character(this.geo.alien[sp], '#ffd9a0', 0.8);
    const geo = new THREE.BufferGeometry(); // filled in every frame by shapeCone()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((CONE_SEGS + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('edge', new THREE.BufferAttribute(new Float32Array((CONE_SEGS + 1) * 2), 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < CONE_SEGS; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uCol: { value: new THREE.Color() }, uT: { value: 0 }, uR: { value: VISION_RANGE }, uA: { value: 1 } },
      vertexShader: 'attribute float edge; varying vec3 vP; varying float vE; void main() { vP = position; vE = edge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; varying float vE; uniform vec3 uCol; uniform float uT, uR, uA;
        void main() {
          float r = length(vP.xz), k = r / uR;
          float sweep = smoothstep(0.82, 1.0, fract(k * 2.5 - uT));
          float a = 0.34 - 0.14 * k + sweep * 0.13;
          a = max(a, smoothstep(uR - 0.11, uR - 0.05, r) * 0.95);
          a = max(a, smoothstep(0.965, 0.985, abs(vE)) * 0.6);
          gl_FragColor = vec4(uCol, a * uA * smoothstep(0.12, 0.4, r));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const fan = new THREE.Mesh(geo, mat);
    fan.position.y = 0.03;
    fan.frustumCulled = false;
    g.add(body, fan);
    g.userData = { body, fan, own: [body.material, mat, geo], phase: 0 };
    return g;
  }

  /** Cut the vision cone where walls block it, so it shows exactly what the alien can see. */
  shapeCone(fan, x, z, r) {
    const f = fan.geometry.attributes.position, e = fan.geometry.attributes.edge;
    for (let i = 0; i <= CONE_SEGS; i++) {
      const q = (2 * i) / CONE_SEGS - 1, a = VISION_HALF_ANGLE * q;
      const len = VISION_RANGE * W.clearFraction(x, z, x + Math.sin(a + r) * VISION_RANGE, z + Math.cos(a + r) * VISION_RANGE);
      f.setXYZ(i * 2, 0, 0, 0);
      f.setXYZ(i * 2 + 1, Math.sin(a) * len, 0, Math.cos(a) * len);
      e.setX(i * 2, q);
      e.setX(i * 2 + 1, q);
    }
    f.needsUpdate = e.needsUpdate = true;
  }

  makeBody(sp) {
    const g = new THREE.Group(), m = this.character(this.geo.alien[sp], '#ffd9a0', 0.8);
    m.rotation.x = Math.PI / 2;
    m.position.set(0, 0.24, -0.35);
    const stars = new THREE.Group(), s = this.starGeo ??= (() => {
      const sh = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, r = i % 2 ? 0.045 : 0.1; sh[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
      return new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 });
    })();
    for (let i = 0; i < 4; i++) {
      const o = new THREE.Mesh(s, this.starMat), a = (i * Math.PI) / 2;
      o.position.set(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32);
      stars.add(o);
    }
    g.add(m, stars);
    g.userData = { body: m, stars, own: [m.material] };
    return g;
  }

  makeItem(k) {
    const m = new THREE.Mesh(this.geo.item[k], this.itemMat);
    m.castShadow = m.receiveShadow = true;
    if (isDish(k)) m.scale.setScalar(1.15);
    return m;
  }
  makeGoo(sp) {
    const m = new THREE.Mesh(this.gooGeo, this.gooMat[sp]);
    m.receiveShadow = true;
    return m;
  }

  ent(key, make) {
    let e = this.ents.get(key);
    if (!e) {
      e = { obj: make(), born: this.time };
      this.scene.add(e.obj);
      this.ents.set(key, e);
    }
    e.seen = this.time;
    e.obj.userData.age = this.time - e.born;
    return e.obj;
  }
  drop(key, e) {
    this.scene.remove(e.obj);
    for (const o of e.obj.userData.own || []) o.dispose();
    this.ents.delete(key);
  }

  // ---------------------------------------------------------------- labels
  /** `[E]` in the text is drawn as a key cap. cls: '' plain tag, 'act' prompt, 'bad' danger, 'good', 'room'. */
  label(key, text, x, y, z, { cls = '', size = 1, color = '' } = {}) {
    if (this.quiet) return;
    if (text.includes('[')) {
      // Name the key of whichever chef is closest.
      const c = this.chefs.reduce((m, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(m.x - x, m.z - z) ? q : m)), k = this.keyNames[c.slot];
      text = text.replace('[E]', `[${k[0]}]`).replace('[Space]', `[${k[1]}]`);
    }
    let l = this.labels.get(key);
    if (!l) {
      l = { el: document.createElement('div') };
      this.labelRoot.append(l.el);
      this.labels.set(key, l);
    }
    l.seen = this.time;
    if (l.text !== text) {
      l.text = text;
      l.w = 0;
      l.el.replaceChildren(...text.split(/(\[[^\]]+\])/).filter(Boolean).map((t) => {
        if (t[0] !== '[') return document.createTextNode(t.trim());
        const kbd = document.createElement('kbd');
        kbd.textContent = t.slice(1, -1);
        return kbd;
      }));
    }
    if (l.cls !== cls) { l.el.className = l.cls = cls; l.w = 0; }
    if (l.color !== color) l.el.style.color = l.color = color;
    this.place(l, x, y, z, size);
  }

  /** What a seated diner wants, inside a ring that runs down with their patience. */
  bubble(c, x, y, z, patience) {
    if (this.quiet) return;
    const key = `o${c.id}`;
    let l = this.labels.get(key);
    if (!l) {
      l = { el: document.createElement('div') };
      l.el.className = 'bubble';
      l.el.innerHTML = dishIcon(c.dish);
      this.labelRoot.append(l.el);
      this.labels.set(key, l);
    }
    l.seen = this.time;
    const p = Math.round(clamp(c.left / patience) * 100);
    if (l.p !== p) {
      l.p = p;
      l.el.style.setProperty('--p', p);
      l.el.style.setProperty('--c', p > 40 ? '#3fae5a' : p > 20 ? '#eaa81f' : '#e0392b');
    }
    this.place(l, x, y, z, p <= 20 && !calm.matches ? 1 + 0.08 * Math.sin(this.time * 10) : 1);
  }

  place(l, x, y, z, size) {
    const v = this.tmp.set(x, y, z).project(this.camera);
    l.x = ((v.x + 1) / 2) * innerWidth;
    l.y = ((1 - v.y) / 2) * innerHeight;
    l.size = size;
  }

  /** Slide labels up until none overlap. Name tags and order bubbles stay put, then prompts, then the rest. */
  layoutLabels() {
    const rank = { who: 0, bubble: 0, act: 1, bad: 2 }, done = [];
    const list = [...this.labels.values()].map((l) => {
      l.w ||= l.el.offsetWidth;
      l.h ||= l.el.offsetHeight;
      return { l, r: l.cls === 'room' ? 9 : rank[l.p !== undefined ? 'bubble' : l.cls] ?? 3 };
    }).sort((a, b) => a.r - b.r || b.l.y - a.l.y);
    for (const { l, r } of list) {
      const w = (l.w * l.size) / 2, h = (l.h * l.size) / 2 + 1;
      let y = l.y;
      if (r > 0 && r < 9) for (let i = 0; i < 8; i++) {
        const hit = done.find((d) => Math.abs(d.x - l.x) < d.w + w && Math.abs(d.y - y) < d.h + h);
        if (!hit) break;
        y = hit.y - hit.h - h - 1;
      }
      if (r < 9) done.push({ x: l.x, y, w, h });
      l.off = l.off === undefined ? y - l.y : l.off + (y - l.y - l.off) * 0.25;
      l.el.style.transform = `translate(${l.x.toFixed(1)}px,${(l.y + l.off).toFixed(1)}px) translate(-50%,-50%) scale(${l.size.toFixed(2)})`;
    }
  }

  project(el, x, y, z, size = 1) {
    const v = this.tmp.set(x, y, z).project(this.camera);
    const px = ((v.x + 1) / 2) * innerWidth, py = ((1 - v.y) / 2) * innerHeight;
    el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-50%) scale(${size.toFixed(2)})`;
  }

  // ---------------------------------------------------------------- effects
  /** Visual part of a sim event. The popup wording tells us which moment it was. */
  event(e) {
    const fx = this.fx;
    if (e.t === 'w') { this.swings.set(e.id, this.time); return; }
    if (e.t === 'f') {
      this.shake = 0.34;
      this.punch = 1;
      this.hit = { x: e.x, z: e.z };
      this.freeze = calm.matches ? 0 : 0.075;
      fx.emit({ n: 1, x: e.x, y: 0.95, z: e.z, kind: GLOW, size: 2.6, life: 0.16, color: '#fff3c8' });
      fx.emit({ n: 14, x: e.x, y: 0.5, z: e.z, spread: 0.2, vel: 3.4, up: 0.8, drag: 4.5, life: 0.6, size: 0.5, grow: 0.9, color: ['#fff6e2', '#e8dcc8'], alpha: 0.85 });
      fx.emit({ n: 9, x: e.x, y: 1.1, z: e.z, vel: 2.4, up: 3, g: 6, drag: 1, life: 0.85, size: 0.26, kind: STAR, color: [GOLD, '#fff1a8'] });
      return;
    }
    if (e.t !== 'p') return;
    if (/SAW A BODY/.test(e.text)) { this.shake = Math.max(this.shake, 0.22); return; } // the alien's own label says it
    const el = document.createElement('div');
    el.className = 'pop';
    el.textContent = e.text.startsWith('BONK') ? 'BONK!' : e.text; // the tutorial already says what to do next
    el.style.color = e.c;
    this.labelRoot.append(el);
    this.pops.push({ ...e, el, age: 0 });

    const at = { x: e.x, y: e.y - 0.5, z: e.z }, T = e.text;
    if (/^\+\$/.test(T)) {
      fx.emit({ ...at, n: 12, vel: 1.5, up: 3.6, g: 8, drag: 0.6, life: 0.9, size: 0.2, kind: STAR, color: ['#8ef567', GOLD] });
      fx.emit({ ...at, n: 1, kind: GLOW, size: 1.8, life: 0.3, color: '#ffe9a0', alpha: 0.6 });
    } else if (/CHOPPED/.test(T)) {
      this.shake = Math.max(this.shake, 0.1);
      fx.emit({ ...at, n: 10, vel: 1.5, up: 2.2, g: 9, life: 0.5, size: 0.1, color: ['#e05a6a', '#ffc9b8'] });
    } else if (/SCRUB|SPARKLING/.test(T)) {
      const done = /SPARKLING/.test(T);
      fx.emit({ x: e.x, y: 0.15, z: e.z, n: done ? 16 : 10, spread: 0.45, vel: 0.5, up: 1.3, drag: 1.5, life: 0.95, size: 0.22, kind: BUBBLE, color: ['#eafcff', '#bfeaff'] });
      if (done) fx.emit({ x: e.x, y: 0.2, z: e.z, n: 7, spread: 0.5, up: 1.4, life: 0.8, size: 0.24, kind: STAR, color: '#ffffff' });
    } else if (/DESTROYED|BURNT TRASH/.test(T)) {
      fx.emit({ x: e.x, y: 1, z: e.z, n: 20, spread: 0.2, vel: 0.5, up: 3, drag: 1.4, life: 0.75, size: 0.42, kind: GLOW, color: ['#ff7a1e', '#ffb52e', '#ff3d1e'] });
      fx.emit({ x: e.x, y: 1.2, z: e.z, n: 6, spread: 0.15, up: 1.6, life: 1.3, size: 0.5, grow: 1.3, color: '#3a3436', alpha: 0.5 });
      this.shake = Math.max(this.shake, 0.08);
    } else if (/MEAT READY/.test(T)) fx.emit({ ...at, n: 8, vel: 1.1, up: 2.6, g: 5, life: 0.8, size: 0.2, kind: STAR, color: ['#8ef567', '#ffffff'] });
    else if (/SODA/.test(T)) fx.emit({ ...at, n: 8, spread: 0.2, up: 1.6, life: 0.8, size: 0.14, kind: BUBBLE, color: ['#ffb9c4', '#ffffff'] });
    else if (/WITNESSED|ESCAPED/.test(T)) this.shake = Math.max(this.shake, 0.22);
  }

  /** Remove everything that belongs to a finished game. */
  clear() {
    for (const [k, e] of this.ents) this.drop(k, e);
    for (const l of this.labels.values()) l.el.remove();
    this.labels.clear();
    for (const p of this.pops) p.el.remove();
    this.pops = [];
    this.fx.clear();
    this.danger = this.shake = this.punch = 0;
    for (const o of [...this.spots, this.guide]) o.visible = false;
  }

  // ---------------------------------------------------------------- frame
  /**
   * Draw the world between snapshots `a` and `b` (t = 0..1).
   * `own` optionally overrides one player's transform with the predicted one.
   * `attract` is the street view behind the menus: no labels, no HUD helpers.
   */
  render(a, b, t, dt, own = null, attract = false) {
    if (this.quiet !== attract) { this.quiet = attract; if (attract) for (const s of this.spots) s.visible = false; }
    this.watchSpeed(dt);
    if (this.freeze > 0) { this.freeze -= dt; dt = 0.0001; }
    this.time += dt;
    this.moveCamera(dt, b, attract);
    this.sync(a || b, b, t, own, dt);
    this.diner.update(this.time, b.stations.some((s) => s.proc >= 0), !calm.matches);
    this.updatePops(dt);
    this.fx.update(dt, innerHeight * this.dpr, this.camera.fov);
    const want = attract || b.state !== 'active' ? 0 : clamp((b.susp - 60) / 40);
    this.danger += (want - this.danger) * Math.min(1, dt * 3);
    this.tick = (this.tick + 1) % 2 || 0;
    if (!this.tick) this.renderer.shadowMap.needsUpdate = true;
    if (this.quality) this.post.render(calm.matches ? 0 : this.time, this.danger, this.quality === 2 ? 1 : 0);
    else this.renderer.render(this.scene, this.camera);
  }

  moveCamera(dt, s, attract) {
    const c = this.camera, still = calm.matches;
    this.menu += ((attract ? 1 : 0) - this.menu) * (still ? 1 : 1 - Math.exp(-dt * 3.2));
    if (Math.abs(this.menu - (attract ? 1 : 0)) < 0.0005) this.menu = attract ? 1 : 0;
    const m = ease(this.menu), T = this.time, wide = c.aspect > 1.15;
    // Lean a little towards the chefs, and into a bonk.
    let fx = 0, fz = 0;
    if (!attract && s.players.length) for (const p of s.players) { fx += p.x / s.players.length; fz += p.z / s.players.length; }
    const k = 1 - Math.exp(-dt * 2.2);
    this.focus.x += (fx * 0.07 - this.focus.x) * k;
    this.focus.y += (fz * 0.05 - this.focus.y) * k;
    this.punch *= Math.exp(-dt * 9);
    this.shake *= Math.exp(-dt * 7);
    const sway = still ? 0 : Math.sin(T * 0.16) * m;
    const px = lerp(0.1 + this.focus.x, wide ? 2.2 + sway * 0.9 : 3.6 + sway * 0.5, m);
    const py = lerp(12.1, wide ? 3.1 : 3.4, m), pz = lerp(12.4 + this.focus.y, wide ? 14.2 : 17.5, m);
    const lx = lerp(0.1 + this.focus.x, wide ? 0.75 + sway * 0.3 : 3.6, m), ly = lerp(0, wide ? 0.35 : -1.3, m), lz = lerp(0.42 + this.focus.y, 0, m);
    c.position.set(px, py, pz);
    c.lookAt(lx, ly, lz);
    let half = lerp(this.half, Math.tan((wide ? 18.5 : 22) * (Math.PI / 180)), m);
    if (!still) {
      if (this.hit) { c.position.x += (this.hit.x - px) * 0.02 * this.punch; half *= 1 - 0.035 * this.punch; }
      c.position.x += Math.sin(T * 71) * this.shake * 0.3;
      c.position.y += Math.sin(T * 83 + 1) * this.shake * 0.3;
      c.rotateZ(Math.sin(T * 61) * this.shake * 0.012);
    }
    c.fov = (2 * Math.atan(half) * 180) / Math.PI;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  sync(a, b, t, own, dt) {
    const T = this.time, fx = this.fx;
    const chance = (perSecond) => Math.random() < perSecond * dt;
    const mix = (list, o) => {
      const p = list.find((q) => q.id === o.id) || o;
      return { x: lerp(p.x, o.x, t), y: lerp(p.y ?? 0, o.y ?? 0, t), z: lerp(p.z, o.z, t), r: lerpAngle(p.r ?? 0, o.r ?? 0, t) };
    };
    const drawItem = (id, k, x, y, z, r, tag = true) => {
      const o = this.ent(`i${id}:${k}`, () => this.makeItem(k)), pop = clamp(o.userData.age / 0.22);
      o.position.set(x, y, z);
      o.rotation.y = r;
      o.scale.setScalar((isDish(k) ? 1.15 : 1) * (1 + Math.sin(pop * Math.PI) * 0.35));
      if (tag && isEvidence(k)) this.label(`i${id}`, ITEM_NAMES[k].replace('EVIDENCE: ', 'Evidence: ').toLowerCase().replace('e', 'E'), x, y + 0.5, z, { cls: 'bad', size: 0.95 + 0.06 * Math.sin(T * 9) });
      return o;
    };

    // ---- chefs
    const chefs = this.chefs = [], byId = {};
    for (const p of b.players) {
      const m = own && own.id === p.id ? own : { ...mix(a.players, p), mv: p.mv };
      chefs.push({ ...m, slot: p.slot });
      byId[p.id] = m;
      const o = this.ent(`p${p.id}:${p.slot}`, () => this.makeChef(p.slot)), u = o.userData, w = u.body.material.userData.u.uWalk.value;
      u.phase += dt * (p.drag ? 9 : 15);
      u.go = lerp(u.go || 0, m.mv ? 1 : 0, Math.min(1, dt * 12));
      w.set(u.phase, u.go * 0.17, T * 2.6 + p.slot, 0);
      const bob = Math.abs(Math.sin(u.phase)) * u.go * 0.045;
      o.position.set(m.x, 0, m.z);
      o.rotation.y = m.r;
      // Pan swing: wind up, whip through, settle.
      const sw = clamp((T - (this.swings.get(p.id) ?? -9)) / 0.3), q = sw < 1 ? Math.sin(sw * Math.PI) : 0;
      u.body.position.y = bob;
      u.body.rotation.set(u.go * (p.drag ? -0.16 : 0.1) + q * 0.42, sw < 1 ? lerp(-1.0, 0, ease(sw)) * (1 - sw) + q * 0.5 : 0, Math.sin(u.phase) * 0.05 * u.go);
      u.body.scale.set(1 + 0.1 * q, 1 - 0.09 * q, 1 + 0.1 * q);
      if (m.mv && chance(9)) fx.emit({ x: m.x - Math.sin(m.r) * 0.2, y: 0.07, z: m.z - Math.cos(m.r) * 0.2, vel: 0.25, up: 0.35, life: 0.4, size: 0.2, grow: 0.8, color: '#e9dcc6', alpha: 0.35 });
      if (b.players.length > 1) this.label(`p${p.id}`, `P${p.slot + 1}`, m.x, 1.62, m.z, { cls: 'who', color: p.slot ? '#ffb0a4' : '#a9ccff' });
      if (p.held) drawItem(p.held[0], p.held[1], m.x + Math.sin(m.r) * 0.55, 0.7 + bob, m.z + Math.cos(m.r) * 0.55, m.r, false);
    }
    const near = (o, r) => chefs.some((c) => Math.hypot(c.x - o.x, c.z - o.z) <= r);

    // The one station each chef would use if they pressed E now.
    const targets = chefs.map((c) => {
      let best = null, bd = 1.62;
      for (const s of W.STATIONS) {
        const d = Math.hypot(c.x - s.x, c.z - s.z);
        if (d < bd) { bd = d; best = s; }
      }
      return best;
    });
    this.spots.forEach((r, i) => {
      const s = !this.quiet && targets[i];
      r.visible = !!s;
      if (s) { r.position.set(s.x, 0.035, s.z); r.scale.setScalar(1.12 + Math.sin(T * 5) * 0.04); }
    });

    // ---- customers
    const patience = nightConfig(b.night).patience;
    for (const c of b.customers) {
      const m = mix(a.customers, c), o = this.ent(`c${c.id}`, () => this.makeAlien(c.sp)), u = o.userData, panic = c.st === S.PANIC;
      o.position.set(m.x, m.y, m.z);
      o.rotation.y = m.r;
      u.phase += dt * (panic ? 19 : 9.5);
      u.go = lerp(u.go || 0, c.mv ? 1 : 0, Math.min(1, dt * 10));
      u.body.material.userData.u.uWalk.value.set(u.phase, u.go * (panic ? 0.2 : 0.13), T * 2 + c.id, panic ? 0.02 : 0);
      const eating = c.served && c.st === S.SEATED;
      u.body.position.y = Math.abs(Math.sin(u.phase)) * u.go * 0.05 + (eating ? Math.abs(Math.sin(T * 11)) * 0.05 : 0);
      u.body.rotation.set(panic ? 0.2 : u.go * 0.05 + (eating ? Math.sin(T * 11) * 0.08 : 0), 0, Math.sin(u.phase) * 0.055 * u.go);
      const see = c.st !== S.LEAVING;
      u.fan.visible = see && !this.quiet;
      if (u.fan.visible) {
        const f = u.fan.material.uniforms;
        f.uCol.value.set(panic ? '#ff2a1c' : '#ffa31a');
        f.uT.value = T * (panic ? 2.4 : 0.55);
        f.uA.value = c.served ? 0.55 : 1;
        this.shapeCone(u.fan, m.x, m.z, m.r);
      }
      if (panic && chance(14)) fx.emit({ x: m.x, y: 1.2, z: m.z, vel: 1.4, up: 1.6, g: 7, life: 0.5, size: 0.12, color: '#bfe8ff', alpha: 0.9 });
      const y = m.y + 1.66;
      if (panic) this.label(`c${c.id}`, c.label.replace(/^! /, ''), m.x, y, m.z, { cls: 'bad', size: 1.12 });
      else if (c.st === S.SEATED && !c.served) this.bubble(c, m.x, y + 0.12, m.z, patience);
      else if (c.st === S.IN_RESTROOM || c.st === S.IN_SMOKING) this.label(`c${c.id}`, c.label.replace('BONK!', 'Bonk'), m.x, y, m.z, { cls: 'act' });
      else if (c.st !== S.ENTERING || c.served) this.label(`c${c.id}`, c.label.replace(' ★', ''), m.x, y, m.z, { cls: c.served ? 'good' : '', size: 0.95 });
    }

    // ---- knocked-out bodies
    for (const k of b.bodies) {
      let m = mix(a.bodies, k);
      const by = k.by && byId[k.by];
      if (by) m = { x: by.x - Math.sin(by.r) * 0.78, z: by.z - Math.cos(by.r) * 0.78, r: by.r };
      const o = this.ent(`b${k.id}`, () => this.makeBody(k.sp)), u = o.userData, land = clamp(u.age / 0.3);
      o.position.set(m.x, 0, m.z);
      o.rotation.y = m.r;
      u.body.position.y = 0.24 + Math.sin(land * Math.PI) * 0.35 * (1 - land);
      u.body.rotation.z = by ? Math.sin(T * 9) * 0.06 : 0;
      u.stars.position.set(0, 0.66 + Math.sin(T * 5) * 0.05, 0.45);
      u.stars.rotation.y = T * 4;
      if (by && by.mv && chance(10)) fx.emit({ x: m.x, y: 0.08, z: m.z, spread: 0.2, vel: 0.2, up: 0.3, life: 0.5, size: 0.24, grow: 1, color: '#e9dcc6', alpha: 0.4 });
      this.label(`b${k.id}`, k.by ? 'Hide it or feed the processor' : near(m, 1.7) ? '[E] Drag' : 'Body!', m.x, 1.02, m.z, { cls: k.by || near(m, 1.7) ? 'act' : 'bad' });
    }

    // ---- goo and loose items
    for (const g of b.goos) {
      const o = this.ent(`g${g.id}`, () => this.makeGoo(g.sp)), grow = ease(clamp(o.userData.age / 0.35)), s = Math.max(0.2, 1 - g.scrub * 0.82) * grow;
      const w = Math.sin(T * 2.4 + g.id) * 0.018;
      o.position.set(g.x, 0, g.z);
      o.rotation.y = g.id * 1.7;
      o.scale.set(s * (1 + w), 1, s * (1 - w));
      if (near(g, 2)) this.label(`g${g.id}`, '[Space] Mop', g.x, 0.05, g.z + 0.72, { cls: 'act', size: 0.92 });
    }
    for (const i of b.items) {
      const m = mix(a.items, i), o = drawItem(i.id, i.k, m.x, m.y, m.z, i.fly ? T * 9 : i.id);
      o.rotation.x = i.fly ? T * 7 : 0;
      if (!i.fly && near(m, 1.45) && !isEvidence(i.k)) this.label(`i${i.id}`, '[E] Pick up', m.x, m.y + 0.45, m.z, { cls: 'act', size: 0.9 });
    }

    // ---- stations. Names show for the first seconds of a night, then only when you are close.
    const intro = SHIFT_DURATION - b.time < 9;
    W.STATIONS.forEach((def, n) => {
      const st = b.stations[n], item = st.item && st.item[1];
      let ratio = 0, col = '#ffc02e';
      if (st.proc >= 0) ratio = st.prog / PROCESS_DURATION;
      else if (def.kind === 'grill' && st.item) {
        if (isPrepped(item)) ratio = st.prog / COOK_TIME;
        else if (isDish(item)) { ratio = 1 - st.prog / BURN_TIME; col = ratio > 0.35 ? '#49c764' : '#ff3d2e'; }
      }
      ratio = clamp(ratio);
      const { g, fill } = this.bars[n];
      g.visible = ratio > 0.01 && !this.quiet;
      fill.scale.set(0.74 * Math.max(0.03, ratio), 0.08, 0.06);
      fill.position.x = -0.37 * (1 - ratio);
      fill.material.color.set(col);
      if (st.item) drawItem(st.item[0], item, def.x, def.itemY, def.z, 0, false);

      // Heat, steam and smoke
      if (def.kind === 'grill' && item !== null && item !== undefined) {
        const burning = isDish(item) && st.prog > BURN_TIME * 0.65 || item === K.BURNT;
        if (isPrepped(item) && chance(9)) fx.emit({ x: def.x, y: 0.98, z: def.z, spread: 0.18, vel: 0.12, up: 0.9, drag: 0.8, life: 1.1, size: 0.26, grow: 1.6, color: '#f4efe6', alpha: 0.34 });
        if (isPrepped(item) && chance(7)) fx.emit({ x: def.x, y: 0.95, z: def.z, spread: 0.2, vel: 0.7, up: 1.3, g: 5, life: 0.4, size: 0.09, kind: GLOW, color: '#ffb04a' });
        if (burning && chance(13)) fx.emit({ x: def.x, y: 1, z: def.z, spread: 0.16, up: 1.2, drag: 0.7, life: 1.2, size: 0.34, grow: 1.8, color: '#2b2726', alpha: 0.55 });
        else if (isDish(item) && chance(3)) fx.emit({ x: def.x, y: 1.05, z: def.z, spread: 0.1, up: 0.6, drag: 0.6, life: 1.1, size: 0.2, grow: 1.4, color: '#ffffff', alpha: 0.26 });
      }
      if (def.kind === 'incinerator' && chance(2.4)) fx.emit({ x: def.x + 0.22, y: 1.35, z: def.z, spread: 0.06, vel: 0.15, up: 0.9, drag: 0.5, life: 1.2, size: 0.07, kind: GLOW, color: '#ff8a2e' });
      if (st.proc >= 0 && chance(16)) fx.emit({ x: def.x, y: 1.05, z: def.z, spread: 0.15, vel: 0.9, up: 1.6, g: 6, life: 0.5, size: 0.13, color: [GOO[st.proc], '#ffffff'], alpha: 0.9 });

      const close = targets.includes(def);
      if (!close && !intro) return;
      let text = def.title[0] + def.title.slice(1).toLowerCase();
      if (def.kind === 'soda') text = b.soda ? `${close ? '[E] ' : ''}Chili soda, ${b.soda} of ${MAX_SODA} left` : 'Soda machine is empty';
      else if (st.proc >= 0) text = 'Processing';
      else if (close && item !== null && item !== undefined) {
        text = def.kind === 'chop' && isRaw(item) ? '[E] Chop' : def.kind === 'grill' && isPrepped(item) ? 'Cooking' : `[E] Take ${ITEM_NAMES[item].replace('!', '').toLowerCase()}`;
      } else if (close) text = { crate: 'Crate is empty', processor: 'Drag a body here', chop: 'Bring raw meat here', grill: 'Bring chopped meat here', incinerator: '[E] Burn evidence' }[def.kind];
      this.label(`s${n}`, text, def.x, 1.62, def.z, { cls: close ? 'act' : '', size: close ? 1 : 0.88 });
    });

    // ---- hiding spots
    W.HIDE_SPOTS.forEach((def, n) => {
      const full = b.hides[n], close = near(def, 2.05), lid = this.diner.lids[n];
      if (lid) lid.rotation.z = full && !calm.matches ? Math.sin(T * 28) * 0.1 * Math.max(0, Math.sin(T * 2.4)) : 0;
      const name = def.name[0] + def.name.slice(1).toLowerCase(), drags = b.players.some((p) => p.drag);
      if (full) this.label(`h${n}`, close ? '[E] Take body out' : 'Body hidden', def.x, 1.6, def.z, { cls: close ? 'act' : 'good' });
      else if (drags) this.label(`h${n}`, close ? `[E] Hide in ${name.toLowerCase()}` : name, def.x, 1.6, def.z, { cls: 'act' });
      else if (close || intro) this.label(`h${n}`, name, def.x, 1.6, def.z, { size: 0.88 });
    });

    // ---- wet floor sign and radio
    const sp = b.wet > 0 ? W.WET_SIGN_DEPLOY : W.WET_SIGN_DOCK, sn = near(sp, 1.55);
    this.diner.wetSign.position.set(sp.x, 0, sp.z);
    if (b.wet > 0) this.label('wet', `Restroom blocked, ${Math.ceil(b.wet)}s`, sp.x, 1.05, sp.z, { cls: 'good' });
    else if (sn || intro) this.label('wet', sn ? '[E] Block the restroom' : 'Wet floor sign', sp.x, 1.05, sp.z, sn ? { cls: 'act' } : { size: 0.88 });
    const on = b.radio > 0, rn = near(W.RADIO_POS, 1.55), beat = on ? Math.abs(Math.sin(T * 9)) * 0.08 : 0;
    this.diner.radio.scale.set(1 + beat * 0.6, 1 - beat * 0.4, 1 + beat * 0.6);
    if (on && chance(5)) fx.emit({ x: W.RADIO_POS.x, y: 1, z: W.RADIO_POS.z, up: 0.7, vel: 0.5, life: 0.9, size: 0.3, grow: 1.6, kind: BUBBLE, color: ['#ffd23f', '#7fe6dc'], alpha: 0.8 });
    if (on) this.label('radio', `Luring boars, ${Math.ceil(b.radio)}s`, W.RADIO_POS.x, 1.4, W.RADIO_POS.z, { cls: 'good' });
    else if (rn || intro) this.label('radio', rn ? '[E] Lure boars outside' : 'Radio', W.RADIO_POS.x, 1.4, W.RADIO_POS.z, rn ? { cls: 'act' } : { size: 0.88 });

    // ---- rooms
    if (intro) {
      this.label('r1', 'Restroom', -4.3, 0.05, -2.7, { cls: 'room' });
      this.label('r2', 'Kitchen', 1.5, 0.05, -1.9, { cls: 'room' });
      this.label('r3', 'Smoking alley', 4.3, 0.05, 0.9, { cls: 'room' });
      this.label('r4', 'Dining room', -1.8, 0.05, 3, { cls: 'room' });
    }

    const goal = !this.quiet && b.state === 'active' ? this.goal(b) : null;
    this.guide.visible = !!goal;
    if (goal) {
      this.guide.position.set(goal.x, 0.03, goal.z);
      this.guide.children[0].position.y = goal.h + Math.abs(Math.sin(T * 4)) * 0.2;
      this.guide.children[0].rotation.y = T * 2;
      this.guide.children[1].scale.setScalar(1 + 0.18 * Math.sin(T * 5));
    }

    // Drop whatever was not drawn this frame.
    for (const [k, e] of this.ents) if (e.seen !== T) this.drop(k, e);
    for (const [k, l] of this.labels) if (l.seen !== T) { l.el.remove(); this.labels.delete(k); }
    this.layoutLabels();
  }

  /** Where the tutorial arrow should point for the current step. */
  goal(s) {
    const st = (i, h = 1.5) => ({ x: W.STATIONS[i].x, z: W.STATIONS[i].z, h });
    const held = s.players.map((p) => p.held && p.held[1]).filter((k) => k !== null);
    const who = (ok) => { const c = s.customers.find(ok); return c && { x: c.x, z: c.z, h: 2 }; };
    const loose = (ok) => { const i = s.items.find((q) => ok(q.k)); return i && { x: i.x, z: i.z, h: 0.95 }; };
    const body = s.bodies.find((b) => !b.by), dragging = s.players.some((p) => p.drag), stall = { ...W.HIDE_SPOTS[0], h: 2 };
    switch (s.tut) {
      case 1: {
        const dish = held.find(isDish), grill = [3, 4].find((i) => s.stations[i].item);
        if (dish !== undefined) return who((c) => !c.served && c.st === S.SEATED && c.dish === dish) || null;
        if (held.some(isPrepped)) return st(3);
        if (held.some(isRaw) || s.stations[2].item) return st(2);
        if (grill) return st(grill);
        if (s.stations[0].item) return st(0, 1.15);
        return loose((k) => isRaw(k) || isPrepped(k) || isDish(k)) || null;
      }
      case 2: return who((c) => c.st === S.IN_RESTROOM || c.st === S.GOING_RESTROOM) || null;
      case 3: return dragging ? stall : body ? { x: body.x, z: body.z, h: 1.5 } : null;
      case 4:
        if (held.some(isEvidence)) return st(5, 1.75);
        if (s.goos.length) return { x: s.goos[0].x, z: s.goos[0].z, h: 0.95 };
        return loose(isEvidence) || null;
      case 5: return dragging ? st(1) : body ? { x: body.x, z: body.z, h: 1.5 } : s.hides[0] ? stall : s.hides[1] ? { ...W.HIDE_SPOTS[1], h: 2 } : null;
      default: return null;
    }
  }

  updatePops(dt) {
    this.pops = this.pops.filter((p) => {
      p.age += dt;
      if (p.age > 1.35) { p.el.remove(); return false; }
      p.el.style.opacity = Math.min(1, (1.35 - p.age) / 0.45);
      const s = p.age < 0.12 ? 0.5 + (p.age / 0.12) * 0.75 : Math.max(1, 1.25 - (p.age - 0.12) * 2.2);
      this.project(p.el, p.x, p.y + 0.25 + ease(clamp(p.age / 1.2)) * 0.7, p.z, s);
      return true;
    });
  }
}
