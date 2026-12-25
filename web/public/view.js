// three.js view of a sim snapshot: characters, items, effects and labels. Holds no game rules.
import * as THREE from 'three';

import {
  S, K, CHICK, SPECIES, PLATE, RECIPES, PART_NAMES, cutOf, rawOf, isChoppable, isCutMeat, isEvidence, isGrilled, isPlate, dishOf, partOf, partsOf, itemName,
  putTarget, cartSpot, reachFor, sourceOf, gutTime, processTime, chopTime, cookTime, sodaMax, VISION_HALF_ANGLE, BURN_TIME, WAKE_WARNING, CUT, TUG,
} from '../shared/sim.js';
import { COP_VISION } from '../shared/police.js';
import { INSPECT_VISION, isFood } from '../shared/inspector.js';
import { levelConfig, mapFor } from '../shared/levels.js';
import { shopTarget } from '../shared/market.js';
import { DRESS_REACH, GIVE_REACH, SMOKE_R, TOY_TIME, gadgetOf } from '../shared/gadgets.js';
import { GEAR } from '../shared/gear.js';
import { chatTarget, running } from '../shared/twists.js';
import { arcY, catches, flight, tossSpot } from '../shared/toss.js';
import { BOT } from '../shared/robot.js';
import { ASH } from '../shared/rides.js';
import { SAYS } from '../shared/rooster.js';
import { inside } from '../shared/world.js';
import { loadModels } from './models.js';
import { fallen, makeSurfaces, part, merge, uber } from './surfaces.js';
import { Puppet, carve, poseChef, poseCop, poseGuest, poseHang, poseInspector, poseOut, poseRaccoon } from './puppet.js';
import { Larder } from './larder.js';
import { Pictures } from './cards.js';
import { BUILT, CHEFS_AT, Diner, makeEnvironment } from './diner.js';
import { Particles, Post, GLOW, STAR, BUBBLE } from './fx.js';
import { Party } from './twists.js';
import { pointedKnife } from './castle.js';
import { chefBot, poseBot, rockets } from './machines.js';
import { FILL, GOO, Gore, Guts, Lens, backdrop, gore, hookLight, hookShot, murk, splashes } from './butcher.js';
import { Rides } from './rides.js';
import { clownCar } from './fair.js';
import { ashes } from './zap.js';

/** One colour per chef: blue, coral, amber, green, and violet for the robot. The lighter ones are for name tags. */
export const ACCENT = ['#3B7DD8', '#F26D5B', '#F2B735', '#4CB963', '#8A63E8'];
const TAG = ['#8fc3ff', '#ff9d8c', '#ffd873', '#9be89a'];
/** What the robot says it is doing, see doing() in shared/robot.js. */
const BUSY = { idle: 'Standing by', watch: 'Learning from you', cook: 'Cooking', serve: 'Serving', hunt: 'Hunting', haul: 'Moving a body', gut: 'Gutting', clean: 'Cleaning up' };
const HEADS = ['Head_A', 'Head_B', 'Head_C', 'Head_D'];
const PRIVACY = 0.55; // no chef is drawn closer than this to somebody who is shown a moment late, see sync()
const CONE_SEGS = 40;
const BEADS = 13; // on the line of a throw
const PALM = { ArmL: [0.17, -0.22, 0.06], ArmR: [-0.17, -0.22, 0.06] }; // where the hands of a chef are, seen from the shoulder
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
    this.lines = new Map(); // what the chicken shouts into his phone, by guest
    this.swings = new Map();
    this.mess = []; // what is on the floor below each hook, for the rest of the shift: { sp, k 0..1 }
    this.thuds = new Map(); // when a chef last ran into another one
    this.time = 0;
    this.shake = 0;
    this.punch = 0;
    this.freeze = 0; // hit-stop, seconds
    this.menu = 1; // 1 = street camera behind the menus, 0 = play camera
    this.danger = 0;
    this.drain = 0; // 1: one of the rides takes all the power of the fair, see rides.js
    this.falling = null; // the set on its way down: { t, speed, list, at }, see fall()
    this.peek = 0; // how far the camera stands back to watch that
    this.stage = '';
    this.shown = new Set(); // what was already built once: the second time goes faster
    this.sound = () => {}; // set by main.js
    this.tag = () => ['', '']; // text and style of the price tag of a ware, set by main.js
    this.keyNames = [['E', 'Space', 'Q', 'F', 'R']]; // use, knife, toss, item and switch, per chef. Online there is only one list.
    this.quality = quality;
    this.sharp = 1; // resolution scale, lowered before quality is
    this.slow = this.frames = this.spent = this.futile = 0;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 0, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // redrawn every second frame, see render()
    this.scene = new THREE.Scene();
    this.env = this.scene.environment = makeEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.42;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 90);
    this.focus = new THREE.Vector2();
    this.fx = new Particles(this.scene);
    const { fx } = this, emit = fx.emit;
    fx.emit = (o) => emit.call(fx, { low: this.level0(o.x, o.z), ...o }); // sparks fly where things are, the cellar lies lower
    this.post = new Post(this.renderer, this.scene, this.camera);
    this.tmp = new THREE.Vector3();
    addEventListener('resize', () => this.resize());
  }

  /** Height of the floor at a point. The rules know no height, so everything is lowered here. */
  level0(x, z) { return this.map?.pit ? this.map.level(x, z) : 0; }

  /** 2: everything, sharper on high-density screens. 1: fewer pixels, smaller shadows. 0: no post effects. */
  setQuality(q) {
    this.quality = q;
    const post = q > 0;
    this.renderer.toneMapping = post ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    for (const l of this.diner.extra) l.visible = q === 2;
    this.scene.environment = q ? this.env : null;
    this.setTone();
    const size = q === 2 ? 1536 : 1024, sh = this.diner.key.shadow;
    if (sh.mapSize.x !== size) { sh.mapSize.set(size, size); sh.map?.dispose(); sh.map = null; }
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    this.resize();
  }

  /** How bright the diner is. Blackouts and the disco turn it down, see twists.js. */
  setTone() {
    const { hemi, key, env } = this.party?.light || { hemi: 1, key: 1, env: 1 }, dim = 1 - 0.6 * this.drain;
    this.diner.hemi.intensity = [1.25, 1.35, 1.2][this.quality] * this.diner.tone.hemi * hemi * dim;
    this.diner.key.intensity = (this.quality ? 2.3 : 1.85) * this.diner.tone.key * key * dim;
    this.scene.environmentIntensity = 0.42 * env * dim;
  }

  /** Swap the whole set when another level needs another map. `s`: a snapshot, or just { level, gear }. */
  setLevel(s) {
    const map = mapFor(s);
    if (this.level === s.level && this.map === map) return;
    this.level = s.level;
    this.cfg = levelConfig(s.level);
    if (this.map === map) return;
    this.map = map;
    this.diner.build(map);
    this.party.setMap(map);
    this.setTone();
    for (const b of this.bars || []) this.scene.remove(b.g);
    this.bars = map.stations.map((s) => this.makeBar(s));
    this.resize();
    // Measure everybody for the hooks and the rides while the opening card is up, a bit at a time.
    const jobs = this.rides.jobs(map), next = () => { jobs.shift()(); if (jobs.length) setTimeout(next, 30); };
    if (map.pit && !this.sharpened) {
      this.sharpened = true;
      jobs.push(...this.kinds.body.flatMap((kind, sp) => (sp === CHICK && !this.cfg.mix.includes(sp) ? [] : [() => gore(kind, sp), () => this.stains(0, sp)])), ...[1, -1].map((side) => () => this.hookRoom(side)));
    }
    if (this.cfg.twists?.includes('parade')) jobs.push(() => clownCar());
    if (jobs.length) setTimeout(next, 400);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.dpr = [Math.min(devicePixelRatio, 1) * 0.85, Math.min(devicePixelRatio, 1.5) * 0.8, Math.min(devicePixelRatio, 1.5)][this.quality] * this.sharp;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.post.resize(w, h, this.dpr);
    this.camera.aspect = w / h;
    // Keep the whole diner in frame on narrow screens; a smaller diner lets the camera come closer.
    const [x0, x1] = this.map?.span || [-6.7, 6.7], share = (x1 - x0) / 13.4;
    this.deep = (this.map?.rim.z1 ?? 5.25) - 4.25; // the camera was set up for a room that ended there
    this.mid = (x0 + x1) / 2 + 0.1;
    this.lift = this.camera.aspect < 0.7 ? h * 0.055 : 0;
    // On a phone held sideways the tickets take the left edge and the buttons the right one: the diner goes in between.
    const flat = h <= 480 && w > h, left = flat ? (parseFloat(getComputedStyle(document.getElementById('orders')).left) || 12) + 106 : 0, right = flat ? 52 : 0;
    this.tiny = flat || w <= 500;
    this.slide = (left - right) / 2;
    this.lean = 1;
    this.half = Math.tan((FOV / 2) * (Math.PI / 180)) * Math.max((share < 0.9 ? 0.9 : 1) + 0.05 * this.deep, (1.74 * share * h) / (w - left - right));
    if (this.map && !this.map.stands && !flat && w > 820 && w > h * 1.15) this.frame(w, h);
    this.labelPx = Math.max(10, (h / (2 * this.half * 17.3)) * 0.19);
    this.labelRoot.style.fontSize = `${this.labelPx}px`;
    for (const l of this.labels.values()) l.w = l.h = 0;
    this.top = 0;
  }

  /**
   * On a computer the tickets stand on the left, the money in the top right corner and the hints at the bottom.
   * Make the room as large as it can be without going under any of them, and move it to where that works.
   * style.css says how much each panel takes: left, right, where the right one ends, top, bottom (`--fit`).
   */
  frame(w, h) {
    const [left, right, under, top, foot] = getComputedStyle(document.getElementById('hud')).getPropertyValue('--fit').trim().split(/\s+/).map(Number);
    if (!(left > 0)) return;
    const { x0, x1, z1 } = this.map.rim, far = Math.hypot(12.1, 11.98), cz = 12.4 + this.deep / 2, most = h / 2 / this.half;
    const see = (x, y, z) => { const b = y - 12.1, c = z - cz, d = (-12.1 * b - 11.98 * c) / far; return [(x - this.mid) / d, (12.1 * c - 11.98 * b) / far / d]; }; // to the right and down, for a room of size 1
    const back = see(0, 1, -4.75)[1], front = see(0, 0, z1 + 0.15)[1], sides = [];
    for (let i = 0; i <= 10; i++) { const z = -4.6 + ((z1 + 4.6) * i) / 10; sides.push([see(x0, 0.95, z), see(x1, 0.95, z)]); }
    for (let k = most; k > most * 0.62; k *= 0.99) {
      const lo = top - h / 2 - back * k, hi = h / 2 - foot - front * k, down = [];
      for (let y = lo; y <= hi; y += 4) down.push(y);
      for (const y of down.sort((a, b) => Math.abs(a) - Math.abs(b))) {
        let min = -Infinity, max = Infinity;
        for (const [l, r] of sides) {
          min = Math.max(min, left - w / 2 - l[0] * k);
          max = Math.min(max, (h / 2 + y + r[1] * k < under ? w - right : w - 10) - w / 2 - r[0] * k);
        }
        if (min > max) continue;
        this.half = h / 2 / k;
        this.slide = clamp(0, min, max);
        this.lift = -y;
        this.lean = 0.5;
        return;
      }
    }
  }

  /**
   * When the machine cannot keep up, first draw fewer pixels, then step quality down (never back up,
   * to avoid flicker). If fewer pixels do not help, the frame rate is capped elsewhere (battery
   * saver, a 30 Hz screen), so put the sharpness back and stop trying.
   */
  watchSpeed(dt) {
    if (dt > 0.2 || document.hidden || this.time < 3 || this.lockQuality) return;
    this.frames++;
    this.spent += dt;
    if (dt > 1 / 48) this.slow++;
    if (this.frames < 60) return;
    const avg = this.spent / this.frames, slow = this.slow > 24;
    this.frames = this.slow = this.spent = 0;
    if (this.before) this.futile = avg > this.before * 0.94 ? this.futile + 1 : 0;
    this.before = 0;
    if (!slow) return;
    if (this.futile >= 3) {
      this.lockQuality = true;
      this.sharp = 1;
      this.setQuality(this.first);
      return;
    }
    if (this.sharp <= 0.7 && !this.quality) return;
    this.first ??= this.quality;
    this.before = avg;
    if (this.sharp > 0.7) { this.sharp -= 0.15; this.resize(); }
    else { this.sharp = 1; this.setQuality(this.quality - 1); }
  }

  async load(onProgress, level) {
    const file = loadModels(onProgress);
    await new Promise((r) => setTimeout(r, 0)); // let the request go out, then paint textures while it arrives
    const surfaces = makeSurfaces();
    this.models = await file;
    this.larder = new Larder(this.models);
    this.diner = new Diner(this.scene, this.models, surfaces, this.larder);
    this.buildShared();
    this.party = new Party(this);
    this.lens = new Lens(this.scene, this.itemMat);
    this.rides = new Rides(this);
    this.setLevel({ level, gear: [] });
    this.setQuality(this.quality);
    // Compile shaders while the loading text is up, not on the first frame. One of each moving thing is enough.
    const warm = [this.makeChef(0), this.makeGuest(0), this.makeBody(0), this.makeHung(0), this.makeItem(K.SODA), this.makeGoo(0), this.makeSplat(), this.makeArc(), new THREE.Mesh(this.heartGeo, this.heartMat)];
    this.scene.add(...warm);
    this.party.warm(true);
    this.renderer.setRenderTarget(this.quality ? this.post.rt : null);
    await this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.scene.remove(...warm);
    this.party.warm(false);
    this.keep = warm; // holding on to these keeps their shader programs alive between customers
    this.pictures = new Pictures(this);
    if (!this.lockQuality) this.calibrate();
  }

  /** Time a few real frames while the loading text is still up, so the first shift already runs smoothly. */
  calibrate() {
    this.camera.position.set(this.mid, 12.1, 12.4 + this.deep / 2); // the play camera
    this.camera.lookAt(this.mid, 0, 0.42 + this.deep / 2);
    this.camera.updateMatrixWorld();
    const gl = this.renderer.getContext(), px = new Uint8Array(4), BUDGET = 13; // ms, out of 16.7
    // Reading a pixel back waits for the GPU. Several frames per reading: a single one is mostly waiting.
    const batch = (n) => {
      const s = performance.now();
      for (let i = 0; i < n; i++) {
        this.renderer.shadowMap.needsUpdate = i % 2 === 0;
        if (this.quality) this.post.render(0, 0); else this.renderer.render(this.scene, this.camera);
      }
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return (performance.now() - s) / n;
    };
    const cost = () => { batch(2); return Math.min(batch(6), batch(6)); }; // the first also uploads textures and wakes the GPU
    for (let i = 0; i < 6 && cost() > BUDGET; i++) {
      if (this.sharp > 0.8) { this.sharp -= 0.15; this.resize(); }
      else if (this.quality) { this.sharp = 1; this.setQuality(this.quality - 1); }
      else break;
    }
  }

  buildShared() {
    const M = this.models, accent = (hex) => (name, c) => { if (name === 'Accent') c.set(hex); };
    this.kinds = {
      chef: HEADS.map((_, i) => carve(M.chef, { skip: HEADS.filter((_, j) => j !== i), recolor: accent(ACCENT[i]) })),
      guest: [M.boar, M.deer, M.octo, null, M.chick].map((m) => m && carve(m)), // by species, and officers are no guests
      cop: ['Top_B', 'Top_A'].map((skip) => carve(M.officer, { skip: [skip] })),
    };
    this.kinds.chef.push(chefBot(this.kinds.chef[0]));
    this.kinds.body = this.kinds.guest.map((k) => k || this.kinds.cop[0]);
    this.itemMat = uber({ rim: '#ffe2b0', rimPower: 0.35, ground: 0 });
    this.gooMat = GOO.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.12, emissive: c, emissiveIntensity: 0.3, envMapIntensity: 0.7 }));
    this.murkMat = GOO.map((_, i) => new THREE.MeshStandardMaterial({ color: murk(i, 0.4), roughness: 0.06, envMapIntensity: 1.1 }));
    this.gooGeo = this.goo();
    this.spitMat = new THREE.MeshStandardMaterial({ color: '#c9e34a', roughness: 0.1, emissive: '#9bbf1e', emissiveIntensity: 0.25, envMapIntensity: 0.7 });
    this.angerGeo = this.anger();
    this.angerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2a1c').multiplyScalar(1.5) });
    this.heartGeo = this.heart();
    this.heartMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5fa2').multiplyScalar(1.35) });
    this.starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(GOLD).multiplyScalar(1.7) });
    this.alarmMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2a1c').multiplyScalar(2) }); // stars of a body that is about to wake

    const ring = (r0, r1, color, k = 1) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, opacity: 0.9, depthWrite: false }));
      m.renderOrder = 1;
      return m;
    };
    this.makeRing = ring;
    this.spots = HEADS.map(() => ring(0.5, 0.6, GOLD, 1.2));
    // Tutorial pointer
    this.guide = ring(0.42, 0.52, GOLD, 1.5);
    this.arrow = document.createElement('div');
    this.arrow.className = 'arrow';
    this.arrow.innerHTML = '<svg viewBox="0 0 40 44"><path d="M13 5h14v15h9L20 39 4 20h9z"/></svg>';
    for (const o of [...this.spots, this.guide]) { o.visible = false; this.scene.add(o); }
  }
  /** Cooking progress above a station. */
  makeBar(s) {
    const g = new THREE.Group(), box = this.barGeo ??= new THREE.BoxGeometry(1, 1, 1);
    const back = new THREE.Mesh(box, this.barMat ??= new THREE.MeshBasicMaterial({ color: '#14110f' }));
    back.scale.set(0.8, 0.13, 0.05);
    const fill = new THREE.Mesh(box, new THREE.MeshBasicMaterial());
    g.add(back, fill);
    g.position.set(s.x, s.itemY + (s.kind === 'hook' ? 0.85 : 0.5) + this.level0(s.x, s.z), s.z + (s.kind === 'hook' ? 0.5 : 0.1));
    g.rotation.x = -0.75;
    g.visible = false;
    this.scene.add(g);
    return { g, fill };
  }

  // ---------------------------------------------------------------- small models
  /** The red "steaming mad" mark above rude guests: four hooked strokes. */
  anger() {
    const g = [];
    for (let i = 0; i < 4; i++) g.push(part(new THREE.TorusGeometry(0.1, 0.032, 8, 12, Math.PI / 2).translate(-0.15, -0.15, 0).rotateZ((i * Math.PI) / 2), '#ffffff'));
    return merge(g);
  }
  heart() {
    const s = new THREE.Shape();
    s.moveTo(0, -0.17);
    s.bezierCurveTo(-0.3, 0.03, -0.2, 0.24, 0, 0.1);
    s.bezierCurveTo(0.2, 0.24, 0.3, 0.03, 0, -0.17);
    return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 }).translate(0, 0, -0.025);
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
  makeChef(slot) {
    const g = new THREE.Group(), pup = new Puppet(this.kinds.chef[slot], { rim: ACCENT[slot] });
    g.add(pup.mesh, this.makeRing(0.4, 0.5, ACCENT[slot], 1.4).translateY(0.03));
    g.userData = { pup, own: [pup], phase: 0 };
    return g;
  }

  /** The line of a throw: a row of beads that runs along the arc, and the ring where it comes down. */
  makeArc() {
    const g = new THREE.Group(), bead = new THREE.IcosahedronGeometry(1, 0).attributes.position.array, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bead.length * BEADS * 2), 3).setUsage(THREE.DynamicDrawUsage));
    const col = new Float32Array(bead.length * BEADS * 2).fill(1);
    col.fill(0.1, 0, bead.length * BEADS); // the first half is a dark rim behind the beads
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const line = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true }));
    line.frustumCulled = false;
    line.renderOrder = 3;
    const ring = this.makeRing(0.33, 0.45, '#ffffff', 1.4), rim = this.makeRing(0.29, 0.49, '#3b1f3f'), dot = this.makeRing(0, 0.1, '#ffffff', 1.4);
    ring.position.y = dot.position.y = 0.012;
    ring.renderOrder = dot.renderOrder = 2;
    const mark = new THREE.Group();
    mark.add(rim, ring, dot);
    g.add(line, mark);
    g.userData = { bead, line, ring, dot, mark, own: [geo, line.material, ...[ring, rim, dot].flatMap((r) => [r.geometry, r.material])] };
    return g;
  }
  /** Lay it from the hands of `p` to where the throw would end (see tossSpot). */
  drawArc(o, p, to, color, T) {
    const { bead, line, ring, dot, mark } = o.userData, { h } = flight(to.d), up = this.level0(p.x, p.z), down = this.level0(to.x, to.z), pos = line.geometry.attributes.position, half = bead.length * BEADS, run = (T * 1.6) % 1;
    for (let i = 0; i < BEADS; i++) {
      const t = (i + run) / BEADS, x = lerp(p.x, to.x, t), y = arcY(1.5, to.y, h, t) + lerp(up, down, t), z = lerp(p.z, to.z, t), r = 0.078 * Math.min(1, t * 6, (1 - t) * 9);
      for (let j = 0; j < bead.length; j += 3) {
        const a = i * bead.length + j;
        for (const [at, s, back] of [[a, r * 1.55, 0.05], [a + half, r, 0]]) {
          pos.array[at] = x + bead[j] * s;
          pos.array[at + 1] = y + bead[j + 1] * s - back;
          pos.array[at + 2] = z + bead[j + 2] * s - back;
        }
      }
    }
    pos.needsUpdate = true;
    line.material.color.set(color).multiplyScalar(1.25);
    mark.position.set(to.x, to.y - 0.02 + down, to.z);
    mark.scale.setScalar((to.chef || to.foe ? 1.35 : 1) * (1 + 0.07 * Math.sin(T * 11)));
    for (const r of [ring, dot]) r.material.color.set(color).multiplyScalar(1.4);
  }

  makeGuest(sp, id = 0) {
    const g = new THREE.Group(), pup = new Puppet(this.kinds.guest[sp], { scale: 0.96 + ((id * 7) % 5) * 0.02 }), fan = this.makeFan(SPECIES[sp].vision);
    g.add(pup.mesh, fan);
    g.userData = { pup, fan, own: [pup, fan.material, fan.geometry], phase: id };
    return g;
  }
  makeCop(helmet) {
    const g = new THREE.Group(), pup = new Puppet(this.kinds.cop[helmet ? 1 : 0], { rim: '#9fd0ff' }), fan = this.makeFan(COP_VISION), stars = this.makeStars();
    g.add(pup.mesh, fan, stars);
    g.userData = { pup, fan, stars, own: [pup, fan.material, fan.geometry], phase: 0 };
    return g;
  }

  makeInspector() {
    const g = new THREE.Group(), pup = new Puppet(this.party.kinds.inspector, { rim: '#c8fff0' }), fan = this.makeFan(INSPECT_VISION);
    g.add(pup.mesh, fan);
    g.userData = { pup, fan, own: [pup, fan.material, fan.geometry], phase: 0 };
    return g;
  }

  /** What somebody can see, drawn on the floor. */
  makeFan(reach) {
    const geo = new THREE.BufferGeometry(); // filled in every frame by shapeCone()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((CONE_SEGS + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('edge', new THREE.BufferAttribute(new Float32Array((CONE_SEGS + 1) * 2), 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < CONE_SEGS; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uCol: { value: new THREE.Color() }, uT: { value: 0 }, uR: { value: reach }, uA: { value: 1 } },
      vertexShader: 'attribute float edge; varying vec3 vP; varying float vE; void main() { vP = position; vE = edge; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; varying float vE; uniform vec3 uCol; uniform float uT, uR, uA;
        void main() {
          float r = length(vP.xz), k = r / uR;
          float sweep = smoothstep(0.82, 1.0, fract(k * 2.5 - uT));
          float a = 0.42 - 0.12 * k + sweep * 0.14;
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
    return fan;
  }

  /** Cut the vision cone where walls block it, so it shows exactly what the alien can see. */
  shapeCone(fan, x, z, r) {
    const f = fan.geometry.attributes.position, e = fan.geometry.attributes.edge, far = fan.material.uniforms.uR.value;
    for (let i = 0; i <= CONE_SEGS; i++) {
      const q = (2 * i) / CONE_SEGS - 1, a = VISION_HALF_ANGLE * q;
      const len = far * this.map.clearFraction(x, z, x + Math.sin(a + r) * far, z + Math.cos(a + r) * far);
      f.setXYZ(i * 2, 0, 0, 0);
      f.setXYZ(i * 2 + 1, Math.sin(a) * len, 0, Math.cos(a) * len);
      e.setX(i * 2, q);
      e.setX(i * 2 + 1, q);
    }
    f.needsUpdate = e.needsUpdate = true;
  }

  makeStars() {
    const stars = new THREE.Group(), s = this.starGeo ??= (() => {
      const sh = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, r = i % 2 ? 0.045 : 0.1; sh[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
      return new THREE.ExtrudeGeometry(sh, { depth: 0.025, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 });
    })();
    for (let i = 0; i < 4; i++) {
      const o = new THREE.Mesh(s, this.starMat), a = (i * Math.PI) / 2;
      o.position.set(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4);
      o.scale.setScalar(1.35);
      stars.add(o);
    }
    return stars;
  }
  makeBody(sp) {
    const g = new THREE.Group(), pup = new Puppet(this.kinds.body[sp]), stars = this.makeStars(), lie = new THREE.Group();
    lie.add(pup.mesh);
    lie.rotation.x = -Math.PI / 2;
    lie.position.set(0, 0.32, 0.62);
    g.add(lie, stars);
    g.userData = { pup, lie, stars, own: [pup] };
    return g;
  }

  /** Somebody on a hook, with everything that is going to come out of them. */
  makeHung(sp) {
    const g = new THREE.Group(), pup = new Puppet(this.kinds.body[sp], { rim: '#ff6a6a' }), gore = new Gore(pup, sp, this.itemMat), guts = new Guts(sp, gore.kit.link, this.itemMat);
    g.add(pup.mesh, guts.group);
    g.userData = { pup, gore, guts, own: [pup], grip: new THREE.Vector3(0, 0.6, 0.5) };
    return g;
  }
  /** The goo of one kind of guest on one chef: models for body and head, made once. */
  stains(slot, sp) { return (this.soiled ??= {})[slot * 8 + sp] ??= splashes(this.kinds.chef[slot], sp); }
  /** What sticks to a chef after the work at a hook. `dirty`: seconds until it is gone. */
  soil(u, slot, dt) {
    u.dirty -= dt;
    const { body, head } = this.stains(slot, u.goo);
    u.spots ??= ['Body', 'Head'].map((n) => { const m = new THREE.Mesh(body, this.itemMat); u.pup.bones[u.pup.index[n] / 7].add(m); return m; });
    [u.spots[0].geometry, u.spots[1].geometry] = [body, head];
    for (const m of u.spots) { m.visible = u.dirty > 0; m.scale.setScalar(Math.min(1, 0.97 + u.dirty * 0.01)); }
  }

  makeItem(k) {
    const m = new THREE.Mesh(this.larder.item(k), this.itemMat);
    m.castShadow = m.receiveShadow = true;
    return m;
  }
  makeSplat() {
    const m = new THREE.Mesh(this.gooGeo, this.spitMat);
    m.receiveShadow = true;
    return m;
  }
  makeGoo(sp) {
    const m = sp === ASH ? new THREE.Mesh(this.ashGeo ??= ashes(), this.itemMat) : new THREE.Mesh(this.gooGeo, this.gooMat[sp]);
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
  /** Write `text` into `el`, drawing `[E]` and the like as key caps. */
  write(el, text) {
    el.replaceChildren(...text.split(/(\[[^\]]+\])/).filter(Boolean).map((t) => {
      if (t[0] !== '[') return document.createTextNode(t.trim());
      const kbd = document.createElement('kbd');
      kbd.textContent = t.slice(1, -1);
      return kbd;
    }));
  }
  /** Name the keys of whichever chef is closest to (x, z). */
  keyed(text, x, z) {
    const people = text.includes('[') ? this.chefs?.filter((q) => !q.bot) : null;
    if (!people?.length) return text;
    const c = people.reduce((m, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(m.x - x, m.z - z) ? q : m)), k = this.keyNames[c.slot] || this.keyNames[0];
    return text.replace('[E]', `[${k[0]}]`).replace('[Space]', `[${k[1]}]`).replace('[Q]', `[${k[2]}]`).replace('[F]', `[${k[3]}]`).replace('[R]', `[${k[4]}]`)
      .replace(/\[(\w+)\] \1\b/, '[$1]'); // on a phone the button already says Bonk
  }
  /** `[E]` in the text is drawn as a key cap. cls: '' plain tag, 'act' prompt, 'bad' danger, 'good', 'room', 'says' a speech bubble. `up`: lines of text above that point. */
  label(key, text, x, y, z, { cls = '', size = 1, color = '', up = 0 } = {}) {
    if (this.quiet || this.hush) return;
    text = this.keyed(text, x, z);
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
      this.write(l.el, text);
    }
    if (l.cls !== cls) { l.el.className = l.cls = cls; l.w = 0; }
    if (l.color !== color) l.el.style.color = l.color = color;
    this.place(l, x, y + this.level0(x, z), z, size);
    l.y -= up * this.labelPx;
  }

  /** A round picture inside a ring that runs down: a diner's order, or how soon a hidden body wakes. */
  bubble(key, picture, share, x, y, z, cls = '', hot = false) {
    if (this.quiet || this.hush) return;
    y += this.level0(x, z);
    let l = this.labels.get(key);
    if (!l) {
      l = { el: document.createElement('div') };
      l.el.className = `bubble ${cls}`;
      l.el.innerHTML = picture; // our own markup, never user text
      this.labelRoot.append(l.el);
      this.labels.set(key, l);
    }
    l.seen = this.time;
    if (l.hot !== hot) l.el.classList.toggle('hot', l.hot = hot);
    const p = Math.round(clamp(share) * 100);
    if (l.p !== p) {
      l.p = p;
      l.el.style.setProperty('--p', p);
      l.el.style.setProperty('--c', p > 40 ? '#3dc25e' : p > 20 ? '#ffb31f' : '#ff3d2e');
    }
    this.place(l, x, y, z, p <= 20 && !calm.matches ? 1 + 0.1 * Math.sin(this.time * 12) : 1);
  }

  place(l, x, y, z, size) {
    const v = this.tmp.set(x, y, z).project(this.camera);
    l.x = ((v.x + 1) / 2) * innerWidth;
    l.y = ((1 - v.y) / 2) * innerHeight;
    l.size = size;
  }

  /** Slide labels up until none overlap. Name tags and order bubbles stay put, then prompts, then the rest. */
  layoutLabels(goal) {
    if (!this.top) { // 0 while the HUD is hidden
      this.top = document.getElementById('police').getBoundingClientRect().bottom;
      this.corner = document.getElementById('stats').getBoundingClientRect();
    }
    const rank = { who: 0, bubble: 0, act: 1, bad: 2, says: 2.5 }, done = [];
    const list = [...this.labels.values()].map((l) => {
      l.w ||= l.el.offsetWidth;
      l.h ||= l.el.offsetHeight;
      return { l, r: l.cls === 'room' ? 9 : l.cls?.startsWith('tag') ? 0 : rank[l.p !== undefined ? 'bubble' : l.cls] ?? 3 };
    }).sort((a, b) => a.r - b.r || b.l.y - a.l.y);
    const place = ({ l, r }) => {
      const w = (l.w * l.size) / 2, h = (l.h * l.size) / 2 + 1, words = r > 0 && r < 3;
      let y = l.y;
      if (r > 0 && r < 9 && l.x > 0 && l.x < innerWidth) l.x = Math.max(w + 4, Math.min((l.y - h < this.corner.bottom && this.corner.width ? this.corner.left : innerWidth) - w - 4, l.x)); // words stay readable at the edge of a narrow screen, and beside the money
      if (r > 0 && r < 9) for (let i = 0; i < 8; i++) {
        const hit = done.find((d) => Math.abs(d.x - l.x) < d.w + w && Math.abs(d.y - y) < d.h + h);
        if (!hit) break;
        y = hit.y - hit.h - h - 1;
      }
      if (words) y = Math.max(y, this.top + 5 + h); // keep prompts out from under the suspicion meter
      if (r < 9) done.push({ x: l.x, y, w, h });
      l.off = l.off === undefined ? y - l.y : l.off + (y - l.y - l.off) * 0.25;
      l.el.style.transform = `translate(${l.x.toFixed(1)}px,${(l.y + l.off).toFixed(1)}px) translate(-50%,-50%) scale(${l.size.toFixed(2)})`;
    };
    // Order bubbles never move. Then the lesson arrow, unless a prompt already names the key right there. The rest makes room.
    const from = list.findIndex((q) => q.r > 0), rest = from < 0 ? [] : list.splice(from), prompts = rest.filter((q) => q.r === 1);
    list.forEach(place);
    const arrow = goal && this.placeArrow(goal, done), n = done.length;
    prompts.forEach(place);
    const covered = !arrow || done.slice(n).some((d) => Math.abs(d.x - arrow.x) < d.w + arrow.w && Math.abs(d.y - arrow.y) < d.h + arrow.h);
    this.arrow.classList.toggle('off', covered);
    if (!covered) done.push(arrow);
    for (const q of rest) if (q.r > 1) place(q);
  }

  project(el, x, y, z, size = 1, half = 0) {
    const v = this.tmp.set(x, y, z).project(this.camera), py = ((1 - v.y) / 2) * innerHeight;
    let px = ((v.x + 1) / 2) * innerWidth;
    if (half) px = Math.max(half + 4, Math.min(innerWidth - half - 4, px)); // words stay on the screen
    el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-50%) scale(${size.toFixed(2)})`;
  }

  // ---------------------------------------------------------------- effects
  /** Visual part of a sim event. The popup wording tells us which moment it was. */
  event(e) {
    const fx = this.fx;
    if (e.t === 'w') {
      this.swings.set(e.id, { k: e.k, at: this.time });
      const p = this.chefs?.find((c) => c.id === e.id);
      if (p && e.k === 'strike') fx.emit({ n: 1, x: p.x + Math.sin(p.r) * 0.7, y: 0.9, z: p.z + Math.cos(p.r) * 0.7, kind: GLOW, size: 1.3, life: 0.12, color: '#ffffff', alpha: 0.5 });
      return;
    }
    if (e.t === 'f') {
      this.shake = 0.34;
      this.punch = 1;
      this.hit = { x: e.x, z: e.z };
      this.freeze = calm.matches ? 0 : 0.075;
      fx.emit({ n: 1, x: e.x, y: 0.95, z: e.z, kind: GLOW, size: 2.6, life: 0.16, color: '#fff3c8' });
      fx.emit({ n: 14, x: e.x, y: 0.5, z: e.z, spread: 0.2, vel: 3.4, up: 0.8, drag: 4.5, life: 0.6, size: 0.5, grow: 0.9, color: ['#fff6e2', '#e8dcc8'], alpha: 0.85 });
      fx.emit({ n: 16, x: e.x, y: 1.1, z: e.z, vel: 2.8, up: 3.4, g: 6, drag: 1, life: 0.9, size: 0.3, kind: STAR, color: [GOLD, '#fff1a8', '#ffffff'] });
      return;
    }
    if (e.t === 'k') { // two chefs ran into each other
      const [p, q] = [e.a, e.b].map((id) => this.chefs?.find((c) => c.id === id));
      if (!p || !q) return;
      this.thuds.set(e.a, this.time).set(e.b, this.time);
      this.shake = Math.max(this.shake, 0.09);
      const at = { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
      fx.emit({ ...at, y: 0.75, n: 7, vel: 1.9, up: 0.9, drag: 4, life: 0.45, size: 0.3, grow: 0.7, color: '#fff6e2', alpha: 0.85 });
      fx.emit({ ...at, y: 1.35, n: 5, vel: 1.7, up: 1.9, g: 6, life: 0.6, size: 0.22, kind: STAR, color: [GOLD, '#ffffff'] });
      return;
    }
    if (e.t === 'i') { // another thing is on top in somebody's pocket
      const p = this.chefs?.find((c) => c.id === e.id);
      if (!p) return;
      for (const o of this.pops) if (o.who === e.id) o.age = 9;
      const el = document.createElement('div');
      el.className = 'pop ware';
      el.innerHTML = e.k ? `${this.pictures.img(`ware:${e.k}`)}<span>${GEAR[e.k].name}</span>` : '<span>Pocket empty</span>';
      this.labelRoot.append(el);
      this.pops.push({ x: p.x, y: 2, z: p.z, el, age: 0, who: e.id });
      return;
    }
    if (e.t === 'z') { // spit flies in a low arc
      for (let i = 0; i < 9; i++) {
        const k = i / 8;
        fx.emit({ n: 1, x: lerp(e.x0, e.x, k), y: 1.1 * (1 - k) + 1.6 * k * (1 - k) + 0.1, z: lerp(e.z0, e.z, k), vel: 0.15, life: 0.18 + k * 0.3, size: 0.2, color: '#c9e34a', alpha: 0.95 });
      }
      fx.emit({ n: 8, x: e.x, y: 0.15, z: e.z, vel: 1, up: 1.4, g: 7, life: 0.5, size: 0.12, color: '#d9ee6a' });
      return;
    }
    if (e.t !== 'p') return;
    if (/SAW A BODY|WOKE UP/.test(e.text)) {
      this.shake = Math.max(this.shake, 0.22);
      if (/WOKE/.test(e.text)) fx.emit({ n: 12, x: e.x, y: 0.6, z: e.z, spread: 0.2, vel: 2.6, up: 1, drag: 4, life: 0.6, size: 0.45, grow: 0.8, color: '#fff6e2', alpha: 0.85 });
      return; // the alien's own label says it
    }
    if (SAYS.includes(e.text)) { this.lines.set(e.who, { text: e.text, until: this.time + 2.3 }); return; }
    const el = document.createElement('div');
    el.className = 'pop';
    this.write(el, e.text.startsWith('KNOCKED OUT') ? 'BONK!' : this.keyed(e.text, e.x, e.z)); // the tutorial already says what to do next
    el.style.color = e.c;
    this.labelRoot.append(el);
    this.pops.push({ ...e, el, age: 0 });

    const at = { x: e.x, y: e.y - 0.5, z: e.z }, T = e.text;
    if (this.map.stands) { // in the shop: something went into the bag
      if (e.y === 2.1) fx.emit({ ...at, n: 22, spread: 0.3, vel: 2.2, up: 3.4, g: 6, life: 1.1, size: 0.26, kind: STAR, color: [e.c, '#ffffff', GOLD] });
      return;
    }
    if (/^NO! /.test(T)) return; // not what they ordered
    if (/POOF/.test(T)) {
      this.shake = Math.max(this.shake, 0.12);
      fx.emit({ x: e.x, y: 0.5, z: e.z, n: 34, spread: 0.5, vel: 3.2, up: 1.1, drag: 3.2, life: 1.5, size: 0.9, grow: 1.4, color: ['#f4f1ff', '#cfd6ee', '#b9c2e0'], alpha: 0.8 });
    } else if (/SPOTLESS|SHINY/.test(T)) {
      fx.emit({ x: e.x, y: 0.4, z: e.z, n: 1, kind: GLOW, size: 5, life: 0.4, color: '#dff6ff', alpha: 0.8 });
      fx.emit({ x: e.x, y: 0.3, z: e.z, n: 40, spread: 1.6, vel: 1.2, up: 2.4, drag: 1.2, life: 1.2, size: 0.28, kind: STAR, color: ['#ffffff', '#aeefff', GOLD] });
      fx.emit({ x: e.x, y: 0.2, z: e.z, n: 20, spread: 1.6, up: 1.4, drag: 1.5, life: 1.1, size: 0.24, kind: BUBBLE, color: ['#eafcff', '#bfeaff'] });
    } else if (/^CAKE!|TIRED GUEST/.test(T)) fx.emit({ ...at, n: 18, spread: 0.3, vel: 1.8, up: 2.8, g: 5, drag: 1, life: 1, size: 0.26, kind: STAR, color: ['#ff8fc4', '#ffffff', GOLD] });
    else if (/OBJECTION/.test(T)) {
      this.shake = Math.max(this.shake, 0.3);
      fx.emit({ ...at, n: 40, spread: 0.6, vel: 3.4, up: 3.6, g: 6, life: 1.4, size: 0.32, kind: STAR, color: [GOLD, '#ffffff', '#8ef567'] });
    } else if (/DONUT!/.test(T)) fx.emit({ ...at, n: 10, spread: 0.2, vel: 1, up: 2, g: 4, life: 0.8, size: 0.24, kind: STAR, color: ['#ff8fc4', '#ffffff'] });
    else if (/^\+\$/.test(T)) {
      fx.emit({ ...at, n: 12, vel: 1.5, up: 3.6, g: 8, drag: 0.6, life: 0.9, size: 0.2, kind: STAR, color: ['#8ef567', GOLD] });
      fx.emit({ ...at, n: 1, kind: GLOW, size: 1.8, life: 0.3, color: '#ffe9a0', alpha: 0.6 });
    } else if (/CLOTH CAME OFF/.test(T)) {
      this.shake = Math.max(this.shake, 0.26);
      fx.emit({ ...at, n: 16, spread: 0.3, vel: 2.4, up: 1.6, g: 3, drag: 2, life: 0.8, size: 0.5, grow: 0.7, color: ['#fff6e2', '#ffe6bd', '#ee4f42'], alpha: 0.95 });
      fx.emit({ ...at, n: 8, vel: 2.2, up: 3, g: 8, life: 0.7, size: 0.22, kind: STAR, color: ['#dfe8f0', GOLD] });
    } else if (/TAKEOVER/.test(T)) { // bank notes everywhere
      this.shake = Math.max(this.shake, calm.matches ? 0 : 0.1);
      fx.emit({ ...at, n: 34, spread: 0.3, vel: 2.1, up: 3.8, g: 5, drag: 0.9, life: 1.3, size: 0.24, kind: STAR, color: ['#8ef567', '#5ce66e', GOLD, '#ffffff'] });
      fx.emit({ ...at, n: 1, kind: GLOW, size: 2, life: 0.3, color: '#d8ffb0', alpha: 0.6 });
    } else if (/KEEP THE CHANGE/.test(T)) fx.emit({ ...at, n: 10, vel: 1.2, up: 2.6, g: 6, life: 0.9, size: 0.22, kind: STAR, color: [GOLD, '#fff1a8'] });
    else if (/^SPLORCH!/.test(T)) {
      const c = GOO[/DONUTS/.test(T) ? 3 : /NOODLES/.test(T) ? 2 : this.map.stations.reduce((m, q, i) => (q.kind === 'hook' && Math.hypot(q.x - e.x, q.z - e.z) < 0.1 && this.mess[i] ? this.mess[i].sp : m), 0)], dark = `#${new THREE.Color(c).multiplyScalar(0.4).getHexString()}`;
      this.shake = Math.max(this.shake, calm.matches ? 0 : 0.2);
      fx.emit({ ...at, y: 1, z: e.z + 0.5, n: 26, spread: 0.2, vel: 2.6, up: 2.6, g: 9, drag: 0.8, life: 0.9, size: 0.2, color: [c, dark, dark] });
      fx.emit({ ...at, y: 1, z: e.z + 0.5, n: 9, spread: 0.3, vel: 1.2, up: 0.5, drag: 3, life: 0.8, size: 0.6, grow: 1, color: dark, alpha: 0.5 });
      if (/EGGS/.test(T)) fx.emit({ ...at, y: 1, z: e.z + 0.5, n: 14, spread: 0.3, vel: 2.4, up: 3.4, g: 6, life: 0.8, size: 0.13, kind: STAR, color: [GOLD, '#fff1a8', '#ffffff'] });
    } else if (/^BOO!/.test(T)) {
      this.shake = Math.max(this.shake, calm.matches ? 0 : 0.14);
      fx.emit({ ...at, n: 16, spread: 0.3, vel: 2, up: 0.8, drag: 3, life: 0.9, size: 0.4, grow: 1.2, color: ['#efe6ff', '#bfffe6'], alpha: 0.7 });
    } else if (/THIS HOOK!$|HOOK!$/.test(T)) fx.emit({ ...at, n: 8, spread: 0.2, vel: 1.2, up: 1.8, g: 5, life: 0.6, size: 0.2, kind: STAR, color: [GOLD, '#ffffff'] });
    else if (/VROOM/.test(T)) {
      this.shake = Math.max(this.shake, 0.12);
      fx.emit({ ...at, n: 14, spread: 0.15, vel: 0.8, up: 2.4, drag: 1.2, life: 0.6, size: 0.34, kind: GLOW, color: ['#ff7a1e', '#ffd23f'] });
    } else if (/CHOPPED/.test(T)) {
      this.shake = Math.max(this.shake, 0.1);
      fx.emit({ ...at, n: 10, vel: 1.5, up: 2.2, g: 9, life: 0.5, size: 0.1, color: ['#e05a6a', '#ffc9b8'] });
    } else if (/SCRUB|SPARKLING/.test(T)) {
      const done = /SPARKLING/.test(T);
      fx.emit({ x: e.x, y: 0.15, z: e.z, n: done ? 16 : 10, spread: 0.45, vel: 0.5, up: 1.3, drag: 1.5, life: 0.95, size: 0.22, kind: BUBBLE, color: ['#eafcff', '#bfeaff'] });
      if (done) fx.emit({ x: e.x, y: 0.2, z: e.z, n: 7, spread: 0.5, up: 1.4, life: 0.8, size: 0.24, kind: STAR, color: '#ffffff' });
    } else if (/DESTROYED|BURNT TRASH|THROWN AWAY|SILENCED/.test(T)) {
      fx.emit({ x: e.x, y: 1, z: e.z, n: 20, spread: 0.2, vel: 0.5, up: 3, drag: 1.4, life: 0.75, size: 0.42, kind: GLOW, color: ['#ff7a1e', '#ffb52e', '#ff3d1e'] });
      fx.emit({ x: e.x, y: 1.2, z: e.z, n: 6, spread: 0.15, up: 1.6, life: 1.3, size: 0.5, grow: 1.3, color: '#3a3436', alpha: 0.5 });
      this.shake = Math.max(this.shake, 0.08);
    } else if (/MEAT READY/.test(T)) fx.emit({ ...at, n: 8, vel: 1.1, up: 2.6, g: 5, life: 0.8, size: 0.2, kind: STAR, color: ['#8ef567', '#ffffff'] });
    else if (/SODA/.test(T)) fx.emit({ ...at, n: 8, spread: 0.2, up: 1.6, life: 0.8, size: 0.14, kind: BUBBLE, color: ['#ffb9c4', '#ffffff'] });
    else if (/CLANG/.test(T)) {
      this.shake = Math.max(this.shake, 0.3);
      fx.emit({ ...at, n: 14, vel: 3, up: 2.4, g: 8, drag: 1, life: 0.5, size: 0.16, kind: GLOW, color: ['#ffe9a0', '#ffffff'] });
    } else if (/OPEN!$/.test(T)) fx.emit({ x: e.x, y: 1.2, z: e.z, n: 22, spread: 0.4, vel: 2.4, up: 3.4, g: 6, life: 1.1, size: 0.26, kind: STAR, color: [GOLD, '#ffffff', '#5ce66e', '#ff8fb0'] });
    else if (/^(NICE|CAUGHT)/.test(T)) {
      fx.emit({ ...at, n: /^NICE/.test(T) ? 16 : 8, spread: 0.2, vel: 2.1, up: 2.4, g: 5, drag: 1.2, life: 0.8, size: 0.25, kind: STAR, color: [GOLD, '#ffffff', '#8ef567'] });
      fx.emit({ ...at, n: 1, kind: GLOW, size: 1.7, life: 0.2, color: '#fff3c8', alpha: 0.7 });
    } else if (/^OUCH/.test(T)) {
      this.shake = Math.max(this.shake, 0.2);
      fx.emit({ ...at, n: 14, vel: 2.6, up: 2.6, g: 7, life: 0.8, size: 0.3, kind: STAR, color: [GOLD, '#ffffff', '#ff8a5c'] });
      fx.emit({ ...at, n: 8, vel: 2, up: 0.8, drag: 4, life: 0.45, size: 0.4, grow: 0.8, color: '#fff6e2', alpha: 0.85 });
    } else if (/(SALAD|BURGER|PLATE|SPECIAL)!?$/.test(T)) fx.emit({ ...at, n: 8, vel: 1.2, up: 2.4, g: 5, life: 0.7, size: 0.2, kind: STAR, color: ['#ffffff', GOLD] });
    else if (/STUNNED|DAZED|SNOOZE!/.test(T)) {
      this.shake = Math.max(this.shake, 0.18);
      fx.emit({ ...at, n: 9, vel: 2, up: 2.6, g: 6, drag: 1, life: 0.8, size: 0.24, kind: STAR, color: [GOLD, '#fff1a8'] });
    } else if (/WITNESSED|ESCAPED/.test(T)) this.shake = Math.max(this.shake, 0.22);
    else if (/IN LOVE/.test(T)) {
      fx.emit({ ...at, n: 16, spread: 0.2, vel: 1.8, up: 2.6, g: 4, drag: 1, life: 1, size: 0.28, kind: STAR, color: ['#ff5fa2', '#ffc4e0', '#ffffff'] });
      fx.emit({ ...at, n: 1, kind: GLOW, size: 2.2, life: 0.35, color: '#ff8fc4', alpha: 0.7 });
    } else if (/AWOO|HOWLER!$/.test(T)) {
      this.shake = Math.max(this.shake, calm.matches ? 0 : 0.3);
      fx.emit({ ...at, n: 18, spread: 0.3, vel: 3.2, up: 0.6, drag: 2.5, life: 0.8, size: 0.5, grow: 1.6, kind: BUBBLE, color: ['#c9bdf2', '#ffffff'], alpha: 0.7 });
    } else if (/FEELS STRANGE/.test(T)) fx.emit({ ...at, n: 14, spread: 0.3, vel: 0.6, up: 1.6, life: 1, size: 0.4, grow: 0.8, color: ['#7d6cb8', '#c9bdf2'], alpha: 0.8 });
    else if (/WASHED|HIGH TIDE/.test(T)) fx.emit({ x: e.x, y: 0.2, z: e.z, n: 14, spread: 0.4, vel: 1.4, up: 2.4, g: 7, life: 0.7, size: 0.18, color: ['#ffffff', '#9be8ff'], alpha: 0.9 });
    else if (/QUACK|FIVE STARS|IS FULL|DISCO FEVER|HAPPY HOUR!/.test(T)) fx.emit({ ...at, n: 26, spread: 0.4, vel: 2.4, up: 3.6, g: 6, life: 1.2, size: 0.26, kind: STAR, color: [GOLD, '#ffffff', '#5ce66e', '#ff8fb0', '#7ae0ff'] });
    else if (/SHOO|YOINK|MINE NOW/.test(T)) fx.emit({ x: e.x, y: 0.4, z: e.z, n: 8, spread: 0.2, vel: 1.6, up: 0.8, drag: 4, life: 0.5, size: 0.34, grow: 0.8, color: '#fff6e2', alpha: 0.8 });
    else if (/LOVELY/.test(T)) fx.emit({ ...at, n: 12, spread: 0.2, vel: 1.2, up: 2, g: 4, life: 0.9, size: 0.22, kind: STAR, color: ['#ff9ae0', '#fff1a8', '#ffffff'] });
    else if (/TEAMWORK/.test(T)) fx.emit({ ...at, n: 10, spread: 0.2, vel: 1.4, up: 2, g: 5, life: 0.7, size: 0.2, kind: STAR, color: ['#8fc3ff', '#ff9d8c'] });
    else if (/SHOVED/.test(T)) {
      this.shake = Math.max(this.shake, 0.2);
      fx.emit({ x: e.x, y: 0.4, z: e.z, n: 10, spread: 0.2, vel: 2.4, up: 0.8, drag: 4.5, life: 0.5, size: 0.4, grow: 0.8, color: '#fff6e2', alpha: 0.8 });
    } else if (/WHEEE|DELIVERY/.test(T)) fx.emit({ x: e.x, y: 0.6, z: e.z, n: 9, spread: 0.25, vel: 1.2, up: 1.6, drag: 2, life: 0.6, size: 0.34, grow: 0.9, color: ['#fff6e2', '#cfe8ff'], alpha: 0.8 });
    else if (/WIPED/.test(T)) fx.emit({ x: e.x, y: 0.15, z: e.z, n: 10, spread: 0.4, vel: 0.5, up: 1.3, drag: 1.5, life: 0.8, size: 0.2, kind: BUBBLE, color: ['#f3ffc4', '#ffffff'] });
  }

  /** Remove everything that belongs to a finished game. */
  clear() {
    for (const [k, e] of this.ents) this.drop(k, e);
    for (const l of this.labels.values()) l.el.remove();
    this.labels.clear();
    for (const p of this.pops) p.el.remove();
    this.arrow.remove();
    this.pops = [];
    this.lines.clear();
    this.thuds.clear();
    this.swings.clear();
    this.mess = [];
    this.lens.shut();
    this.rides.clear();
    this.drain = 0;
    this.party.reset();
    this.land();
    this.stage = '';
    this.peek = 0;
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
    this.setLevel(b);
    this.watchStage(b, attract);
    if (this.falling) this.come(Math.min(dt, 0.05));
    this.hush = !!this.falling || !['active', 'prep', 'shop'].includes(b.state); // no labels behind a card
    if (this.hush) this.openedAt = this.time; // station names show for a while after the doors open
    if (this.quiet !== attract) { this.quiet = attract; if (attract) for (const s of this.spots) s.visible = false; }
    this.watchSpeed(dt);
    if (this.freeze > 0) { this.freeze -= dt; dt = 0.0001; }
    this.time += dt;
    this.moveCamera(dt, b, attract);
    this.sync(a || b, b, t, own, dt);
    this.diner.update(this.time, dt, { busy: b.stations.some((s) => s.proc >= 0), turbo: b.gear.includes('turbo'), smart: b.gear.includes('grill'), chute: b.chute, well: !!b.well, motion: !calm.matches, open: b.state !== 'prep' && b.state !== 'ready', siren: b.siren > 0 || !!b.cop, gutting: this.gutting });
    this.party.update(b, this.time, dt, calm.matches);
    this.setTone();
    this.updatePops(dt);
    this.fx.update(dt, innerHeight * this.dpr, this.camera.fov);
    const want = attract || b.state !== 'active' ? 0 : clamp((b.susp - 60) / 40);
    this.danger += (want - this.danger) * Math.min(1, dt * 3);
    this.tick = (this.tick + 1) % 2 || 0;
    if (!this.tick) this.renderer.shadowMap.needsUpdate = true;
    const { lens } = this, close = lens.on && this.near && ((rt) => lens.draw(this, rt, this.near, this.diner));
    if (this.quality) this.post.render(calm.matches ? 0 : this.time, this.danger, close || null);
    else {
      this.renderer.render(this.scene, this.camera);
      if (close) close(null);
    }
  }

  /** The floor that the close look at station `n` may cover: the cellar, or the half of the midway where that ride does not stand. */
  lensRoom(n) {
    const { rooms: { cellar, alley }, rim: { x1, z1 }, stations } = this.map, def = stations[n];
    if (!def?.ride) return cellar && { x0: cellar.x0, x1, z0: cellar.z0, z1 };
    return def.z < 0 ? { x0: alley.x0, x1, z0: 0.2, z1 } : { x0: alley.x0, x1, z0: -4.6, z1: 0.3 };
  }
  /** Where on the screen that is. */
  lensSpot() {
    const { x0, x1, z0, z1 } = this.lensRoom(this.lens.n), low = this.level0(x1 - 0.5, z1 - 0.5), end = this.map.rim.z1;
    const see = (x, z) => { const v = this.tmp.set(x, low, z).project(this.camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; };
    const mid = (z0 + z1) / 2, [left] = see(x0, mid), [right] = see(x1, mid), top = see(x1, z0)[1], bottom = see(x1, z1)[1], under = see(x1, end)[1];
    const r = Math.min(Math.max((right - left) * 0.53, innerHeight * 0.2, 80), 240, innerWidth * 0.22, innerHeight * 0.36);
    const foot = this.tiny ? 8 : +getComputedStyle(document.getElementById('hud')).getPropertyValue('--fit').trim().split(/\s+/)[4] || 30; // the line with the keys
    if (innerHeight > innerWidth * 1.2) return { x: innerWidth - r - 8, y: under + r + 14, r }; // a phone held upright has room below the diner
    return { x: Math.min(Math.max((left + right) / 2, left + r - 12), innerWidth - r - 8), y: clamp((top + bottom) / 2, r + 8, innerHeight - r - foot - 12), r };
  }
  /** The close look opens while a chef of this screen works at a hook or at a ride, stays for a last look, and closes as soon as they walk off. */
  watchWork(b, own, dt) {
    const { lens, map } = this, hook = (p) => map.stations[p.work]?.kind === 'hook', at = (p) => hook(p) || !!map.stations[p.work]?.ride;
    this.gutting = !this.quiet && b.players.some(hook);
    const mine = b.players.filter((q) => !q.bot && (!own || own.id === q.id)), bot = b.players.find((q) => q.bot && at(q)), under = (p) => mine.some((q) => q !== p && inside(this.lensRoom(p.work), q));
    const p = this.quiet || this.hush ? null : mine.find(at) || (bot && !under(bot) ? bot : null); // the robot is only worth a look while nobody works there
    const crowd = p && under(p); // somebody else on this screen needs to see what is behind it
    if (p && !crowd) Object.assign(lens, { n: p.work, who: p.id, slot: p.slot, left: hook(p) ? 1.7 : 3.6 });
    else if (lens.left > 0) {
      const q = own?.id === lens.who ? own : b.players.find((c) => c.id === lens.who);
      lens.left = !q || q.mv || crowd || this.hush || this.quiet || !b.stations[lens.n]?.body?.flat ? 0 : lens.left - dt;
    }
    const open = lens.left > 0;
    if (open !== this.closeUp) document.body.classList.toggle('closeup', this.closeUp = open);
    if (open && !lens.on) { this.near = null; lens.splat = 0; lens.zoom = 0; }
    lens.size += ((open ? 1 : 0) - lens.size) * Math.min(1, dt * (calm.matches ? 60 : open ? 13 : 20));
    const cook = this.ents.get(`p${lens.who}:${lens.slot}`)?.obj.userData, chef = cook?.pup.mesh, look = lens.on && (map.stations[lens.n]?.ride ? this.rides.close(lens.n, cook?.step > 0.5 && chef) : this.closeHook(b, lens.n, chef, dt));
    if (!look) { if (lens.near.length) lens.show([]); return; }
    this.near ??= this.lensSpot();
    lens.show(look.list, look.key, look.at);
    lens.aim(look.shot);
    lens.light = look.light;
    lens.splat = Math.max(lens.splat, look.splat);
    const g = lens.glass.material.uniforms;
    g.uP.value = look.share;
    g.uT.value = this.time;
    g.uSplat.value = lens.splat;
    g.uGoo.value.copy(look.goo).multiplyScalar(1.15);
  }
  hookRoom(side) { return this.lens.room(`hook${side}`, () => backdrop(side)); }
  /** What the close look shows of the hook at station `n`: whoever hangs there, the chef, and everything that comes out. */
  closeHook(b, n, chef, dt) {
    const { lens, map, time: T } = this, st = b.stations[n], def = map.stations[n], pick = (k) => this.ents.get(k)?.obj, hung = st?.body && pick(`u${st.body.id}`), { side } = def || {};
    if (!hung) return null;
    const u = hung.userData;
    this.hookRoom(side);
    lens.zoom += ((u.gone ? 1 : 0) - lens.zoom) * Math.min(1, dt * 2.6);
    return {
      key: `hook${side}`, at: { x: def.x + def.bodyX, y: this.level0(def.x, def.z), z: def.z + 0.16 },
      list: [hung, !u.gone && chef, st.item && pick(`i${st.item[0]}:${st.item[1]}`), pick(`j${n}`), pick(`q${n}:${st.body.sp}`), this.fx.points],
      shot: hookShot(side, T, { face: lens.zoom, jerk: u.jerk, calm: calm.matches }), light: hookLight(side, T, { busy: this.gutting, calm: calm.matches, rich: this.diner.lamp.visible }),
      share: u.share, splat: u.pull, goo: this.murkMat[st.body.sp].color,
    };
  }

  // ---------------------------------------------------------------- the set falls from the sky
  /** A level, or the shop, is built in front of the player when they get there. */
  watchStage(s, attract) {
    const stage = attract ? '' : s.state === 'ready' ? `level ${s.level}` : s.state === 'shop' ? 'shop' : '';
    if (stage === this.stage) return;
    this.stage = stage;
    if (stage) this.mess = [];
    this.land();
    if (stage && !calm.matches) this.fall(s, this.shown.has(stage) ? 2.3 : stage === 'shop' ? 1.5 : 1);
    this.shown.add(stage);
  }
  fall(s, speed) {
    const { landings, slam } = this.diner, chefs = s.players.map((p) => ({ at: CHEFS_AT + 0.15 * p.slot + 0.5, x: p.x, z: p.z, size: 0.8, chef: true }));
    this.falling = { t: 0, speed, at: -1, list: [...landings, ...chefs, ...(this.map.stands ? [] : [{ ...slam, size: 2.2, sign: true }])].sort((a, b) => a.at - b.at) };
    this.peek = 0.5;
    this.diner.raise(0);
    this.sound('fall');
  }
  /** The next moment of it: dust and a thud wherever something comes down. */
  come(dt) {
    const f = this.falling;
    f.t += dt * f.speed;
    this.diner.raise(f.t);
    while (f.list.length && f.list[0].at <= f.t) {
      const l = f.list.shift(), k = l.size;
      this.fx.emit({ x: l.x, y: 0.12, z: l.z, n: l.sign ? 26 : 5, spread: 0.45 * k, vel: 2.1 * k, up: 0.5, drag: 4.2, life: 0.6, size: 0.42, grow: 1, color: ['#fff6e2', '#e8dcc8'], alpha: 0.7 });
      if (l.sign) this.shake = 0.3;
      if (l.sign || l.chef || f.t - f.at > 0.07 * f.speed) { f.at = f.t; this.sound(l.sign ? 'slam' : 'land'); }
    }
    if (f.t >= BUILT) this.land();
  }
  /** Everything stands, at once. */
  land() {
    if (!this.falling) return;
    this.falling = null;
    this.diner.raise(Infinity);
  }

  moveCamera(dt, s, attract) {
    const c = this.camera, still = calm.matches;
    this.menu += ((attract ? 1 : 0) - this.menu) * (still ? 1 : 1 - Math.exp(-dt * 3.2));
    if (Math.abs(this.menu - (attract ? 1 : 0)) < 0.0005) this.menu = attract ? 1 : 0;
    const back = this.falling ? 0.5 * (1 - ease(clamp(this.falling.t / (BUILT - 0.5)))) : 0; // from the street to the play camera while the set comes down
    this.peek = this.falling ? back : this.peek * Math.exp(-dt * 6);
    const m = ease(Math.max(this.menu, this.peek)), T = this.time, wide = c.aspect > 1.15, { deep } = this;
    // Lean a little towards the chefs, and into a bonk.
    let fx = 0, fz = 0;
    const crew = attract ? [] : s.players.filter((p) => !p.bot);
    for (const p of crew) { fx += (p.x - this.mid) / crew.length; fz += p.z / crew.length; }
    const k = 1 - Math.exp(-dt * 2.2);
    this.focus.x += (fx * 0.07 * this.lean - this.focus.x) * k;
    this.focus.y += (fz * 0.05 * this.lean - this.focus.y) * k;
    this.punch *= Math.exp(-dt * 9);
    this.shake *= Math.exp(-dt * 7);
    const sway = still ? 0 : Math.sin(T * 0.16) * m;
    const px = lerp(this.mid + this.focus.x, wide ? 2.2 + sway * 0.9 : 3.6 + sway * 0.5, m);
    const py = lerp(12.1, wide ? 3.1 : 3.4, m), pz = lerp(12.4 + deep / 2 + this.focus.y, (wide ? 14.2 : 17.5) + deep, m);
    const lx = lerp(this.mid + this.focus.x, wide ? 0.75 + sway * 0.3 : 3.6, m), ly = lerp(0, wide ? 0.35 : -1.3, m), lz = lerp(0.42 + deep / 2 + this.focus.y, 0, m);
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
    if (this.lift || this.slide) c.setViewOffset(innerWidth, innerHeight, -this.slide * (1 - m), this.lift * (1 - m), innerWidth, innerHeight); // room for the controls
    else if (c.view) c.clearViewOffset();
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  sync(a, b, t, own, dt) {
    const T = this.time, fx = this.fx, { map, party } = this, event = running(b.twist);
    const chance = (perSecond) => Math.random() < perSecond * dt;
    /** The others are shown a tenth of a second late, our own chef is not. So make room between them, or they would melt into each other. */
    const mine = own && !(own.down > 0) && !(own.slip > 0) ? own : null;
    const apart = (m, o) => {
      if (!mine || o.slip > 0 || o.down > 0) return m;
      const dx = m.x - mine.x, dz = m.z - mine.z, d = Math.hypot(dx, dz), late = PRIVACY - d;
      if (late <= 0 || d < 0.01) return m;
      m.x += (dx / d) * late;
      m.z += (dz / d) * late;
      return m;
    };
    const mix = (list, o) => {
      const p = list.find((q) => q.id === o.id) || o;
      return { x: lerp(p.x, o.x, t), y: lerp(p.y ?? 0, o.y ?? 0, t), z: lerp(p.z, o.z, t), r: lerpAngle(p.r ?? 0, o.r ?? 0, t) };
    };
    const drawItem = (id, k, x, y, z, r, tag = true, size = 1) => {
      const o = this.ent(`i${id}:${k}`, () => this.makeItem(k)), pop = clamp(o.userData.age / 0.22);
      o.position.set(x, y, z);
      o.rotation.y = r;
      o.scale.setScalar(size * (isPlate(k) ? 1.22 : 1.3) * (1 + Math.sin(pop * Math.PI) * 0.35));
      if (tag && isEvidence(k)) this.label(`i${id}`, `Evidence: ${itemName(k)}`, x, y + 0.5, z, { cls: 'bad', size: 0.95 + 0.06 * Math.sin(T * 9) });
      return o;
    };

    // ---- chefs
    const crew = this.chefs = [], byId = {}, done = b.state === 'win' || b.state === 'busted', shop = b.state === 'shop', { falling } = this, people = b.players.filter((p) => !p.bot);
    for (const p of b.players) {
      const m = own && own.id === p.id ? own : { ...apart(mix(a.players, p), p), mv: p.mv }, charge = m.charge ?? p.charge;
      const aim = m.aim ?? p.aim ?? 0, daze = m.daze ?? p.daze ?? 0;
      crew.push({ ...m, id: p.id, slot: p.slot, bot: p.bot, fx: m.fx ?? p.fx, fz: m.fz ?? p.fz, held: p.held, drag: p.drag, lift: p.lift, down: p.down, charge, aim: p.held && !daze ? aim : 0 });
      byId[p.id] = m;
      const o = this.ent(`p${p.id}:${p.slot}`, () => this.makeChef(p.slot)), u = o.userData, sw = this.swings.get(p.id);
      const cart = (!!p.drag && b.bodies.some((k) => k.id === p.drag && k.cart)) || !!p.lift; // the second chef on a body walks behind it
      u.phase += dt * (p.drag && !cart ? 10 : charge > 0 || aim > 0 ? 11 : 15);
      u.go = lerp(u.go || 0, m.mv && !done ? 1 : 0, Math.min(1, dt * 12));
      o.position.set(m.x, falling ? fallen(falling.t - CHEFS_AT - 0.15 * p.slot) : 0, m.z);
      o.rotation.set(0, m.r, 0);
      const job = map.stations[p.work]?.kind === 'hook' ? map.stations[p.work] : null, hung = job && b.stations[p.work].body, lever = this.rides.hands(u.lever = p.work >= 0 ? p.work : m.mv || p.held || p.drag || charge > 0 ? -1 : u.lever ?? -1);
      u.step = lerp(u.step || 0, hung || lever ? 1 : 0, Math.min(1, dt * 13));
      if (lever) u.by = lever;
      if (hung) { // drawn beside the belly, so that everybody can see what goes on. A second one stands across
        const s = job.side * (b.players.find((q) => q.work === p.work) === p ? 1 : -0.98), x = job.x + job.bodyX, z = job.z + 0.16;
        u.by = { x: x + s * 0.92, z: z + 0.06, r: Math.atan2(-s, 0.38), ...this.progress(a, b, t, p.work) };
      }
      if (u.step > 0.01) {
        o.position.x = lerp(m.x, u.by.x, u.step);
        o.position.z = lerp(m.z, u.by.z, u.step);
        o.rotation.y = lerpAngle(m.r, u.by.r, u.step);
      }
      party.hover(o, p.slot, T);
      const rate = poseChef(u.pup, {
        T, phase: u.phase, go: u.go, aim: p.held ? aim : 0, daze, held: !!p.held, drag: !!p.drag && !cart, push: cart, charge, work: p.work >= 0 && !job && !map.stations[p.work].ride, hook: hung ? u.by : null, lever, down: p.down,
        act: sw && { k: sw.k, t: T - sw.at }, happy: (done && b.won) || (shop && p.ready && !m.mv), sad: done && !b.won,
      });
      if (p.bot) {
        const q = people.reduce((n, c) => (!n || Math.hypot(c.x - m.x, c.z - m.z) < Math.hypot(n.x - m.x, n.z - m.z) ? c : n), null), a = q ? Math.atan2(q.x - m.x, q.z - m.z) - m.r : 0;
        poseBot(u.pup, { T, go: u.go, task: p.task, look: clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.2, 1.2) });
      }
      if (sw?.k === 'mop' && b.gear.includes('mop')) { // with rockets
        if (!u.jets) { u.jets = new THREE.Mesh(this.jetGeo ??= rockets(), this.itemMat); u.pup.bones[u.pup.index.Mop / 7].add(u.jets); }
        if (T - sw.at < 0.35 && chance(40)) fx.emit({ x: m.x + Math.sin(m.r) * 0.55, y: 0.3, z: m.z + Math.cos(m.r) * 0.55, spread: 0.12, vel: 1.4, up: 0.5, drag: 2, life: 0.4, size: 0.3, kind: GLOW, color: ['#ff7a1e', '#ffd23f'] });
      }
      if (hung || u.tip) { // the pointed knife is only out while it is needed
        if (!u.tip) { u.tip = new THREE.Mesh(this.tipGeo ??= pointedKnife(), this.itemMat); u.tip.castShadow = true; const hand = u.pup.bones[u.pup.index.Knife / 7]; u.tip.position.copy(hand.userData.rest); u.tip.rotation.set(-0.5, 0, 0.35); u.pup.bones[u.pup.index.ArmR / 7].add(u.tip); }
        u.tip.visible = !!hung && !(u.by.pull > 0);
      }
      if (hung && u.by.pull > 0.12) { u.dirty = 9; u.goo = hung.sp; }
      if (u.dirty > 0) this.soil(u, p.slot, dt);
      const thud = (T - (this.thuds.get(p.id) ?? -9)) / 0.32;
      if (thud < 1) u.pup.squash += Math.sin(thud * Math.PI) * 0.17;
      u.pup.settle(dt, rate);
      u.flat = lerp(u.flat || 0, p.down > 0.15 ? 1 : 0, Math.min(1, dt * (p.down > 0.15 ? 16 : 9))); // knocked over
      u.pup.mesh.rotation.x = -u.flat * 1.4;
      u.pup.mesh.position.y = u.flat * 0.3;
      if (u.flat > 0.3 && chance(9)) fx.emit({ x: m.x, y: 0.9, z: m.z, spread: 0.3, vel: 0.4, up: 0.5, life: 0.6, size: 0.22, kind: STAR, color: [GOLD, '#fff1a8'] });
      // The knife is up: a glint, and a ring on the floor that closes while it is being raised.
      if (charge >= 1 && (u.was || 0) < 1) {
        const k = this.tmp.setFromMatrixPosition(u.pup.bones[u.pup.index.Knife / 7].matrixWorld);
        fx.emit({ n: 1, low: 0, x: k.x, y: k.y + 0.15, z: k.z, kind: STAR, size: 0.9, life: 0.32, color: '#ffffff' });
        fx.emit({ n: 1, low: 0, x: k.x, y: k.y + 0.15, z: k.z, kind: GLOW, size: 1.1, life: 0.2, color: '#fff6d0' });
      }
      u.was = charge;
      u.aim ??= (() => { const r = this.makeRing(0.86, 1, '#ff4a3d', 1.4); o.add(r); r.position.y = 0.032; return r; })();
      u.aim.visible = charge > 0 && !this.quiet;
      if (u.aim.visible) {
        const c = ease(charge);
        u.aim.scale.setScalar(lerp(0.75, 1.72, c) * (charge >= 1 ? 1 + Math.sin(T * 22) * 0.02 : 1));
        u.aim.material.opacity = 0.25 + c * 0.6;
        u.aim.material.color.set(charge >= 1 ? '#ff2a1c' : GOLD).multiplyScalar(1.4);
      }
      if (m.mv && event === 'tide' && chance(12)) fx.emit({ x: m.x, y: 0.2, z: m.z, spread: 0.2, vel: 0.8, up: 1.2, g: 6, life: 0.4, size: 0.14, color: ['#ffffff', '#9be8ff'], alpha: 0.9 });
      else if (m.mv && chance(9)) fx.emit({ x: m.x - Math.sin(m.r) * 0.2, y: 0.07, z: m.z - Math.cos(m.r) * 0.2, vel: 0.25, up: 0.35, life: 0.4, size: 0.2, grow: 0.8, color: '#e9dcc6', alpha: 0.35 });
      if (p.bot) {
        if (u.task !== p.task) { u.task = p.task; u.told = T; }
        if (!done && (!this.tiny || T - u.told < 2.2)) this.label('bot', BUSY[p.task] || 'Chef Bot', o.position.x, 2.3, o.position.z, { cls: 'bot', size: 0.92 }); // on a phone only when it starts something else
      } else if (people.length > 1) this.label(`p${p.id}`, own && own.id === p.id ? 'You' : `P${p.slot + 1}`, o.position.x, 2.05, o.position.z, { cls: 'who', color: TAG[p.slot] });
      u.wind = lerp(u.wind || 0, p.held && aim > 0.08 && !daze ? 1 : 0, Math.min(1, dt * 15)); // aiming: the thing goes up beside the head
      if (p.held) {
        const f = lerp(0.6, -0.12, u.wind), s = 0.42 * u.wind, full = aim >= 1 ? Math.sin(T * 50) * 0.02 : 0;
        drawItem(p.held[0], p.held[1], m.x + Math.sin(m.r) * f - Math.cos(m.r) * s, lerp(0.66, 1.42, u.wind) + full + Math.abs(Math.cos(u.phase)) * u.go * 0.05 + party.lift(p.slot, T), m.z + Math.cos(m.r) * f + Math.sin(m.r) * s, m.r, false);
      }
      if (daze > 0 && chance(16)) fx.emit({ x: m.x, y: 1.85, z: m.z, spread: 0.35, vel: 0.5, up: 0.5, life: 0.6, size: 0.26, kind: STAR, color: [GOLD, '#fff1a8'] });
      if (p.held && gadgetOf(p.held[1])) this.label(`t${p.id}`, '[Q] Toss the donut', m.x, 0.05, m.z + 0.85, { cls: 'act', size: 0.9 });
      if (p.work >= 0 && !job && !map.stations[p.work].ride && chance(16)) {
        const st = map.stations[p.work], k = b.stations[p.work].item?.[1];
        fx.emit({ x: st.x, y: st.itemY + 0.15, z: st.z, n: 2, spread: 0.1, vel: 1.1, up: 1.7, g: 9, life: 0.45, size: 0.09, color: { [K.LETTUCE]: '#8fe05a', [K.TOMATO]: '#ff5a48', [K.CARROT]: '#ff9d3a', [K.RAW_BOAR]: '#ff9db4', [K.RAW_DEER]: '#c8304c', [K.RAW_OCTO]: '#ff8a4e', [K.RAW_COP]: '#5fb0ff', [K.RAW_CHICK]: '#ffdcc8', [K.CASE]: ['#8ef567', '#a8733f'] }[k] || '#ffffff' });
      }
    }
    const chefs = crew.filter((c) => !c.bot); // whoever needs to be told which key does what
    const near = (o, r) => chefs.some((c) => Math.hypot(c.x - o.x, c.z - o.z) <= r);
    // Whoever aims shows everybody where it goes: green for a catch or a free place, red for a chef with full hands.
    for (const c of crew) {
      if (!(c.aim > 0.1) || this.quiet) continue;
      const { menu } = this.cfg, foes = [...b.customers.filter((q) => q.st === S.PANIC && !q.stun), ...(b.cop?.helmet && !b.cop.stun ? [b.cop] : [])];
      const to = tossSpot(c, c.held[1], c.aim, { map, chefs: crew, foes, stations: b.stations, menu, light: event === 'zero' });
      const color = to.chef ? (catches(to.chef, c.held[1], menu) ? '#4dff7c' : '#ff3b2a') : to.station >= 0 ? '#4dff7c' : GOLD;
      this.drawArc(this.ent(`a${c.id}`, () => this.makeArc()), c, to, color, T);
    }
    /** Is this on top in the pocket of somebody close by? */
    const offers = (o, id, r) => chefs.some((c, i) => b.players[i].pick === id && !(c.down > 0) && Math.hypot(c.x - o.x, c.z - o.z) < r);

    // What each chef would use if they pressed E now, by the same rules as the sim.
    /** What to do with the knife near `m`. */
    const hold = (m, text = 'Hold [Space]') => (chefs.some((q) => q.charge >= 1 && Math.hypot(q.x - m.x, q.z - m.z) < 2.3) ? 'Let go!' : text);
    const wares = shop ? chefs.map((c) => shopTarget(c, map)) : [];
    const aims = chefs.map((c) => reachFor(c, map, b)), targets = shop ? wares.map((w) => w?.o) : aims.map((a) => map.stations[a.station]);
    const picks = chefs.map((c, i) => {
      if (c.held || b.players[i].lift) return null;
      if (c.drag) { // where the body would go
        const { put } = aims[i];
        return put && { kind: 'put', o: put.o };
      }
      return aims[i].hand;
    });
    const chats = chefs.map((c, i) => (c.held || c.drag || b.players[i].lift || targets[i] || picks[i] || c.charge > 0 ? null : chatTarget(c, map, b)));
    const picked = (kind, o) => picks.some((p) => p && p.kind === kind && p.o === o);
    this.spots.forEach((r, i) => {
      const q = !this.quiet && !this.hush && targets[i];
      r.visible = !!q;
      if (!q) return;
      r.position.set(q.x, 0.035 + this.level0(q.x, q.z), q.z);
      r.scale.setScalar(1.12 + Math.sin(T * 5) * 0.04);
      const c = chefs.length > 1 ? chefs[i].slot : -1;
      if (r.userData.of !== c) r.material.color.set(c < 0 ? GOLD : ACCENT[r.userData.of = c]).multiplyScalar(1.3);
    });
    if (shop) this.market(b, wares, dt);

    // ---- customers
    for (const c of b.customers) {
      const panic = c.st === S.PANIC, seated = c.st === S.SEATED, m = seated || c.on ? mix(a.customers, c) : apart(mix(a.customers, c), c), o = this.ent(`c${c.id}`, () => this.makeGuest(c.sp, c.id)), u = o.userData;
      o.position.set(m.x, m.y, m.z);
      o.rotation.set(0, m.r, 0);
      u.phase += dt * (panic ? 21 : c.blank ? 8.5 : c.sp === CHICK ? 13.5 : c.sp === 1 ? 12.5 : 10.5);
      u.go = lerp(u.go || 0, c.mv ? 1 : 0, Math.min(1, dt * 10));
      const shocked = panic && !c.mv && !c.stun, still = u.go < 0.35;
      if (c.vip && !u.hat) party.dressCritic(u, c.sp);
      if (c.wolf && !u.fur) party.dressWolf(u, c.sp);
      party.hover(o, c.id, T);
      const spot = map.restroom.spots[c.at] || map.restroom.mid, facing = Math.sin(m.r) * spot.fx + Math.cos(m.r) * spot.fz > 0.6; // some look over their shoulder while they wash
      const inside = c.mv ? 'walk' : c.at === 0 ? 'pee' : facing ? 'wash' : 'look';
      const pose = c.on ? 'ride' : c.blank && !c.eat ? 'blank' : c.stun ? 'stun' : c.scared ? 'fright' : b.twist?.boom > 0 && !panic ? 'cover' : event === 'disco' && !panic ? 'dance' : event === 'fireworks' && !panic && still && !(c.eat || c.wolf) ? 'gaze' : event === 'parade' && still && !c.wolf && !panic && c.st !== S.LEAVING ? 'stare' : c.wolf && c.howl > 12.8 && !c.served && c.more ? 'howl' : shocked ? 'shock' : panic ? 'panic' : c.spell || (event === 'trance' && seated && !c.eat && !c.wolf) ? 'spell' : seated ? (c.eat ? 'eat' : 'sit') : c.st === S.IN_RESTROOM ? inside : c.st === S.IN_SMOKING ? 'smoke' : (c.st === S.LOOKING || c.st === S.CHECKING) && still ? 'look' : c.st === S.LEAVING && c.served ? 'happy' : 'walk';
      const rate = c.on ? this.rides.enjoy(u.pup, c.on, c, T) : poseGuest(u.pup, { sp: c.sp, phase: u.phase, go: u.go, T, pose, seated, hurry: seated && !c.served ? 1 - c.left / c.max : 0, huh: c.huh, no: c.no, urge: c.urge && !c.eat, mad: !!c.rude || (c.wolf && !c.served), phone: c.phone });
      if (u.hat || u.fur) u.pup.show('Top', 0); // their own hat makes room
      if (c.blank) for (const n of ['Eyes', 'KO', 'Open']) u.pup.show(n, 0); // a ride gave them another face
      party.entrance(u, c.sp, !c.blank && !c.stun && !panic && (c.spell || (event === 'trance' && seated && !c.wolf)), T, calm.matches);
      if (c.wolf) {
        u.grow = Math.min(1, (u.grow || 0) + dt * 2);
        o.scale.setScalar(1 + 0.2 * ease(u.grow) + 0.12 * Math.sin(u.grow * Math.PI));
        u.pup.flash.set(0.28, 0.2, 0.5, 0.42 * u.grow);
        if (!c.served && chance(4)) fx.emit({ x: m.x, y: m.y + 1.5, z: m.z, spread: 0.45, up: 0.5, life: 0.9, size: 0.22, grow: 0.6, color: ['#7d6cb8', '#c9bdf2'], alpha: 0.6 });
      }
      u.pup.settle(dt, rate);
      if (c.cut) { // what it did to them is there to stay. Somebody who still sits on it gets it right now
        if (!u.scars) { u.own.push(...(u.scars = this.rides.scars(u.pup, c.sp, c.cut))); u.shut = c.on && c.on === c.cut.at(-1) ? 0 : 9; }
        this.rides.wear(u.scars, T, dt, { alive: true, fresh: u.shut += dt, go: u.go, phase: u.phase });
      }
      // At a table the body turns half towards the camera so the face shows; the vision cone stays true.
      u.turn = lerp(u.turn || 0, seated && event !== 'parade' ? -Math.sign(Math.sin(m.r)) * 0.85 : 0, Math.min(1, dt * 8)); // the parade is where the camera is
      u.pup.mesh.rotation.y = u.turn;
      const see = c.st !== S.LEAVING && !c.stun && c.see > 0;
      u.fan.visible = see && !this.quiet;
      if (u.fan.visible) {
        const f = u.fan.material.uniforms;
        f.uCol.value.set(panic ? '#ff1c10' : c.love > 0 ? '#ff5fa2' : c.chat ? '#4fc3ff' : '#ff8a00');
        u.reach = lerp(u.reach ?? c.see, c.see, Math.min(1, dt * 10));
        f.uR.value = SPECIES[c.sp].vision * u.reach;
        f.uT.value = T * (panic ? 2.4 : 0.55);
        f.uA.value = c.served ? 0.55 : 1;
        this.shapeCone(u.fan, m.x, m.z, m.r);
      }
      if (c.phone && !c.stun && chance(c.phone > 1 ? 7 : 2)) fx.emit({ x: m.x - Math.cos(m.r + u.turn) * 0.32, y: m.y + 1.55, z: m.z + Math.sin(m.r + u.turn) * 0.32, spread: 0.08, up: 0.7, vel: 0.2, life: 0.8, size: 0.2, kind: STAR, color: c.phone > 1 ? ['#ff5a48', '#6fb2ff'] : ['#8ef567', GOLD] });
      if (c.scared && chance(7)) fx.emit({ x: m.x, y: m.y + 1.6, z: m.z, vel: 1, up: 1.2, g: 6, life: 0.5, size: 0.12, color: '#d9d0ff', alpha: 0.9 });
      if (c.stun && chance(12)) fx.emit({ x: m.x, y: 1.75, z: m.z, spread: 0.35, vel: 0.4, up: 0.5, life: 0.6, size: 0.24, kind: STAR, color: [GOLD, '#fff1a8'] });
      else if (panic && chance(14)) fx.emit({ x: m.x, y: 1.5, z: m.z, vel: 1.4, up: 1.6, g: 7, life: 0.5, size: 0.14, color: '#bfe8ff', alpha: 0.9 });
      else if (pose === 'smoke' && chance(1.6)) fx.emit({ x: m.x + Math.sin(m.r) * 0.35, y: 1.25, z: m.z + Math.cos(m.r) * 0.35, up: 0.5, vel: 0.15, drag: 0.6, life: 1.3, size: 0.24, grow: 1.4, color: '#f4efe6', alpha: 0.5 });
      else if (pose === 'wash') {
        const f = { x: m.x + spot.fx * 0.36, z: m.z + spot.fz * 0.36 };
        if (chance(5)) fx.emit({ ...f, y: 1.15, spread: 0.18, up: 0.7, vel: 0.2, life: 1, size: 0.15, kind: BUBBLE, color: ['#eafcff', '#bfeaff'] });
        if (chance(9)) fx.emit({ ...f, y: 1.05, spread: 0.12, vel: 0.9, up: 1.2, g: 7, life: 0.45, size: 0.09, color: ['#bfeaff', '#ffffff'], alpha: 0.9 });
      } else if (pose === 'pee' && chance(1.3)) fx.emit({ x: m.x - spot.fz * 0.3, y: 1.75, z: m.z + spot.fx * 0.3, up: 0.45, vel: 0.12, life: 1.1, size: 0.2, kind: STAR, color: ['#ffffff', '#ffe9a0'] }); // whistles
      if (c.eat && c.table >= 0) { // the meal in front of them gets smaller with every bite
        const t = map.tables[c.table], q = this.ent(`d${c.id}`, () => this.makeItem(PLATE + RECIPES[c.dish].parts)), left = clamp(1 - q.userData.age / 7), side = Math.sign(m.x - t.x), looks = c.dish === 'crispy'; // a face stands across the table and looks at them
        q.position.set(t.x + side * (looks ? -0.2 : 0.16), 0.6, t.z + (looks ? 0.1 : 0.04));
        if (looks) q.rotation.y = side * 0.85;
        q.scale.setScalar(0.75 + 0.35 * left);
        if (chance(5)) fx.emit({ x: q.position.x, y: 0.85, z: t.z, spread: 0.1, vel: 0.7, up: 1.3, g: 6, life: 0.4, size: 0.08, color: ['#ffd9a0', '#8fe05a', '#ffb26b'] });
      }
      else if (seated && c.urge && chance(5)) fx.emit({ x: m.x, y: m.y + 1.6, z: m.z, vel: 1, up: 1.3, g: 7, life: 0.45, size: 0.12, color: '#bfe8ff', alpha: 0.9 });
      const y = m.y + 2.05;
      if (c.rude) {
        const q = this.ent(`x${c.id}`, () => new THREE.Mesh(this.angerGeo, this.angerMat));
        q.position.set(m.x + 0.46, m.y + 1.72, m.z + 0.2);
        q.rotation.x = -0.6;
        q.scale.setScalar(1 + 0.16 * Math.sin(T * 8));
      }
      const mate = c.pair && b.customers.find((q) => q.id === c.pair);
      if (mate && c.id < mate.id && !panic && mate.st !== S.PANIC && Math.hypot(mate.x - c.x, mate.z - c.z) < 1.6) {
        const q = this.ent(`v${c.id}`, () => new THREE.Mesh(this.heartGeo, this.heartMat));
        q.position.set((m.x + mate.x) / 2, (seated ? 2.85 : 2.2) + Math.sin(T * 2.4) * 0.06, m.z + 0.1);
        q.rotation.set(-0.5, Math.sin(T * 1.6) * 0.5, 0);
        q.scale.setScalar(1.15 + 0.12 * Math.max(0, Math.sin(T * 6)));
      }
      if (c.love > 0) {
        for (const i of [0, 1, 2]) {
          const q = this.ent(`l${c.id}:${i}`, () => new THREE.Mesh(this.heartGeo, this.heartMat)), k = (T * 0.6 + i / 3) % 1;
          q.position.set(m.x + Math.sin(T * 2 + i * 2.1) * 0.35, m.y + 1.7 + k * 1.1, m.z + 0.25);
          q.rotation.set(-0.5, Math.sin(T * 2 + i) * 0.4, 0);
          q.scale.setScalar(Math.sin(k * Math.PI) * 1.1 + 0.01);
        }
      }
      const talk = chats.includes(c);
      const wanted = chefs.some((q) => !q.held && !q.drag && Math.hypot(q.x - m.x, q.z - m.z) < 2.3);
      if (c.huh > 0 && !panic) this.label(`q${c.id}`, '?', m.x + 0.5, y - 0.1, m.z, { cls: 'pop', size: 0.9 + c.huh * 0.9, color: c.huh > 0.5 ? '#ff5a48' : GOLD });
      else if (c.wary && !panic && !c.stun) this.label(`q${c.id}`, '?', m.x + 0.5, y - 0.1, m.z, { cls: 'pop', size: 0.7, color: '#e8e0f0' });
      const line = this.lines.get(c.id);
      if (line && this.time < line.until && (panic ? line.text === SAYS.at(-1) : c.phone)) this.label(`say${c.id}`, line.text, m.x, y, m.z, { cls: 'says', up: 2.7 });
      if (c.stun) this.label(`c${c.id}`, hold(m), m.x, y, m.z, { cls: 'act', size: 1.12 });
      else if (panic) this.label(`c${c.id}`, c.label.replace(/^! /, ''), m.x, y, m.z, { cls: 'bad', size: 1.12 });
      else if (seated && !c.served) {
        const table = map.tables[c.table], high = table.z < -2, side = Math.sign(m.x - table.x); // along the back wall the suspicion meter would cover it
        const plates = chefs.filter((q) => q.held && dishOf(q.held[1])), fits = (q) => c.wolf || c.blank || c.dish === dishOf(q.held[1]) || dishOf(q.held[1]) === 'special';
        const waiter = plates.find((q) => Math.hypot(q.x - m.x, q.z - m.z) < 2.05), cake = !c.wolf && c.left < c.max * 0.7 && offers(m, 'cake', GIVE_REACH);
        this.bubble(`o${c.id}${c.wolf ? `w${c.more}` : c.blank ? 'b' : ''}`, c.wolf ? `<b>x${c.more}</b>` : c.blank ? '<b>ANY</b>' : this.pictures.img(`dish:${c.dish}`), c.wolf ? c.more / 3 : c.left / c.max, high ? m.x + side * 0.85 : m.x + side * 0.16, (high ? m.y + 0.95 : y + 0.14) + (c.wolf || c.vip ? 0.35 : 0), m.z, c.wolf ? 'wolf' : c.blank ? 'any' : c.sp === CHICK ? 'boss' : '', plates.some(fits));
        const tag = waiter ? (fits(waiter) ? '[E] Serve' : 'Not their order') : cake ? '[F] Give them cake' : talk ? '[E] Small talk' : c.wolf ? `The Howler, ${c.more} more` : c.blank ? 'Eats anything' : c.urge ? 'Waits for the restroom' : c.vip ? 'Food critic' : c.love > 0 ? `In love! ${Math.ceil(c.love)}s` : c.chat ? 'Listening to you' : '';
        if (tag) this.label(`c${c.id}`, tag, m.x + side * 0.3, m.y + 0.5, m.z + 0.35, { cls: waiter ? (fits(waiter) ? 'act' : 'bad') : (talk && !c.blank) || cake ? 'act' : c.wolf || c.urge ? 'bad' : 'good', size: 0.92 });
      }
      else if (c.on) { if (!near(map[c.on].mid, 1.6)) this.label(`c${c.id}`, c.label, m.x, 2.5, m.z, { cls: 'act' }); } // from close by the ride says what to do
      else if (c.st === S.IN_RESTROOM || c.st === S.IN_SMOKING) {
        const wall = c.st === S.IN_RESTROOM && m.z < -2.6; // the suspicion meter would push the words down over their head, so they go beside it
        this.label(`c${c.id}`, wanted ? hold(m) : c.label, wall ? m.x + (c.at ? -1.1 : 1.1) : m.x, wall ? m.y + 0.9 : y, m.z, { cls: 'act' });
      }
      else if (c.rude && c.st === S.ENTERING && !c.served) this.label(`c${c.id}`, c.rude === 'spit' ? 'Spitter' : 'Shover', m.x, y, m.z, { cls: 'bad', size: 0.95 });
      else if (c.vip && c.st === S.ENTERING && !c.served) this.label(`c${c.id}`, 'Food critic', m.x, y + 0.3, m.z, { cls: 'good' });
      else if (c.st === S.CHECKING) this.label(`c${c.id}`, c.label, m.x, y, m.z, { cls: 'bad', size: 1 + 0.05 * Math.sin(T * 9) });
      else if (c.st !== S.ENTERING || c.served) this.label(`c${c.id}`, c.label.replace(' ★', ''), m.x, y, m.z, { cls: c.served ? 'good' : '', size: 0.95 });
    }

    // ---- the officer
    if (b.cop) {
      const c = b.cop, p = a.cop && a.cop.id === c.id ? a.cop : c, m = apart({ x: lerp(p.x, c.x, t), z: lerp(p.z, c.z, t), r: lerpAngle(p.r, c.r, t) }, {});
      const o = this.ent(`o${c.id}`, () => this.makeCop(c.helmet)), u = o.userData, stun = c.stun > 0, eat = c.eat > 0 && !stun, y = 2.2;
      o.position.set(m.x, 0, m.z);
      o.rotation.set(0, m.r, 0);
      u.phase += dt * 11;
      u.go = lerp(u.go || 0, c.mv ? 1 : 0, Math.min(1, dt * 10));
      party.hover(o, c.id, T);
      u.pup.settle(dt, poseCop(u.pup, { phase: u.phase, go: u.go, T, call: stun ? 0 : c.call, stun, eat, dance: event === 'disco' }));
      if (eat) {
        drawItem(`e${c.id}`, K.DONUT, m.x + Math.sin(m.r + 0.35) * 0.42, 1.12 + Math.abs(Math.sin(T * 4)) * 0.12, m.z + Math.cos(m.r + 0.35) * 0.42, m.r, false, 0.8);
        if (chance(7)) fx.emit({ x: m.x, y: 1.2, z: m.z + 0.3, spread: 0.12, vel: 0.7, up: 1.1, g: 6, life: 0.5, size: 0.09, color: ['#ff8fc4', '#ffd9a0', '#ffffff'] });
      }
      u.stars.visible = stun;
      u.stars.position.set(0, 1.95 + Math.sin(T * 5) * 0.05, 0);
      u.stars.rotation.y = T * 5;
      u.fan.visible = !stun && !eat && c.st !== 'leave' && event !== 'disco' && !this.quiet;
      if (u.fan.visible) {
        const f = u.fan.material.uniforms;
        f.uCol.value.set(c.call > 0 ? '#ff1c10' : Math.sin(T * 7) > 0 ? '#2f7bff' : '#ff3b5a');
        f.uT.value = T * (c.call > 0 ? 2.4 : 0.9);
        this.shapeCone(u.fan, m.x, m.z, m.r);
      }
      const at = chefs.some((q) => !q.held && !q.drag && Math.hypot(q.x - m.x, q.z - m.z) < 2.3);
      if (stun) this.label('cop', `Dizzy, ${Math.ceil(c.stun)}s`, m.x, y, m.z, { cls: 'good' });
      else if (eat) this.label('cop', `Yum, a donut! ${Math.ceil(c.eat)}s`, m.x, y, m.z, { cls: 'good' });
      else if (c.call > 0) this.label('cop', `Calling it in: ${Math.max(1, Math.ceil(3 - c.call))}`, m.x, y, m.z, { cls: 'bad', size: 1.15 + 0.08 * Math.sin(T * 14) });
      else if (c.st !== 'leave' && offers(m, 'donut', 4.5) && !b.items.some((i) => i.k === K.DONUT)) this.label('cop', '[F] Toss a donut', m.x, y, m.z, { cls: 'act', size: 0.95 });
      else if (c.st === 'leave') this.label('cop', 'All clear, bye!', m.x, y, m.z, { cls: 'good', size: 0.95 });
      else this.label('cop', at && !c.helmet && !c.used ? hold(m, 'Hold [Space] from behind') : c.helmet ? 'Officer with helmet' : 'Officer', m.x, y, m.z, { cls: at && !c.helmet && !c.used ? 'act' : 'bad', size: 0.95 });
    }

    // ---- the health inspector
    if (b.inspect?.who) {
      const c = b.inspect.who, q = a.inspect?.who, p = q?.id === c.id ? q : c, m = apart({ x: lerp(p.x, c.x, t), z: lerp(p.z, c.z, t), r: lerpAngle(p.r, c.r, t) }, {});
      const o = this.ent(`h${c.id}`, () => this.makeInspector()), u = o.userData, run = c.st === 'run', y = 2.35;
      o.position.set(m.x, 0, m.z);
      o.rotation.set(0, m.r, 0);
      u.phase += dt * (run ? 17 : 10);
      u.go = lerp(u.go || 0, c.mv ? 1 : 0, Math.min(1, dt * 10));
      party.hover(o, c.id, T);
      u.pup.settle(dt, poseInspector(u.pup, { phase: u.phase, go: u.go, T, write: c.sees, shock: run ? 0 : c.horror, run, dance: event === 'disco' }));
      u.fan.visible = c.st === 'walk' && event !== 'disco' && !this.quiet;
      if (u.fan.visible) {
        const f = u.fan.material.uniforms, hot = c.sees || c.horror > 0;
        f.uCol.value.set(c.horror > 0 ? '#ff1c10' : c.sees ? (Math.sin(T * 12) > 0 ? '#ff5a2a' : '#ffb02e') : '#2fe0b0');
        f.uT.value = T * (hot ? 2.2 : 0.8);
        this.shapeCone(u.fan, m.x, m.z, m.r);
      }
      if (c.sees && chance(5)) fx.emit({ x: m.x + Math.sin(m.r) * 0.4, y: 1.15, z: m.z + Math.cos(m.r) * 0.4, spread: 0.12, vel: 0.5, up: 0.9, g: 2, life: 0.6, size: 0.1, color: ['#ffffff', '#ffcf3a'] });
      if (run) this.label('clerk', 'Police! Police!', m.x, y, m.z, { cls: 'bad', size: 1.05 });
      else if (c.horror > 0) ; // their cry says it all
      else if (c.sees) this.label('clerk', 'Writing it down...', m.x, y, m.z, { cls: 'bad', size: 1 + 0.04 * Math.sin(T * 12) });
      else this.label('clerk', c.st === 'leave' ? 'Goodbye!' : 'Health inspector', m.x, y, m.z, { cls: c.st === 'leave' && b.inspect.taken < 0.01 ? 'good' : '', size: 0.95 });
    }

    // ---- knocked-out bodies
    for (const k of b.bodies) {
      if (k.stuck) continue; // on a ride, see below
      let m = mix(a.bodies, k);
      const by = k.by && byId[k.by], help = by && k.help && byId[k.help], waking = k.wake !== null && k.wake <= WAKE_WARNING, beat = Math.sin(T * 15) > 0;
      if (by) m = { ...(k.cart ? cartSpot(by, map) : { x: by.x - Math.sin(by.r) * 0.78, z: by.z - Math.cos(by.r) * 0.78 }), r: by.r };
      if (help) { // between the two
        const dx = help.x - by.x, dz = help.z - by.z, d = Math.hypot(dx, dz) || 1, half = Math.min(0.78, d / 2);
        m = { x: by.x + (dx / d) * half, z: by.z + (dz / d) * half, r: Math.atan2(-dx, -dz) };
      }
      const o = this.ent(`b${k.id}`, () => this.makeBody(k.sp)), u = o.userData, land = clamp(u.age / 0.35);
      const wet = event === 'tide' && !k.cart && m.z > map.rooms.dining.z0;
      o.position.set(m.x, help ? 0.32 : wet ? 0.12 + Math.sin(T * 2.6 + k.id) * 0.04 : 0, m.z);
      o.rotation.set(0, m.r, 0);
      if (!k.cart) party.hover(o, k.id, T);
      u.pup.settle(dt, poseOut(u.pup, { T, dragged: !!by, waking, gone: k.flat }));
      u.lie.rotation.x = -Math.PI / 2 * ease(clamp(u.age / 0.2)); // topples over backwards
      u.lie.position.y = 0.3 + Math.sin(land * Math.PI) * 0.35 * (1 - land) + (waking ? Math.abs(Math.sin(T * 30)) * 0.05 : 0);
      u.lie.rotation.y = by ? Math.sin(T * 9) * 0.05 : 0;
      u.lie.visible = !k.cart; // under the cloth
      if (k.flat) { // only the skin is left
        u.gore ??= new Gore(u.pup, k.sp, this.itemMat);
        u.gore.set({ T, cut: 1, pull: 1, gone: true, flies: !k.cart });
        u.lie.position.y -= 0.14;
        if (by && by.mv && chance(5)) fx.emit({ x: m.x, y: 0.3, z: m.z, spread: 0.12, vel: 0.3, up: 0.3, g: 8, life: 0.5, size: 0.1, color: `#${this.murkMat[k.sp].color.getHexString()}` });
      }
      if (k.cut) { // what a ride did to them is there to stay
        if (!u.scars) u.own.push(...(u.scars = this.rides.scars(u.pup, k.sp, k.cut)));
        this.rides.wear(u.scars, T, dt);
      }
      const dressed = k.fancy > 0 && !k.cart;
      if (dressed && !u.mask) party.dressBody(u, k.sp);
      if (u.mask) u.mask.visible = dressed;
      u.stars.visible = (!dressed && !k.flat && !k.cut) || waking;
      u.stars.position.set(0, (k.cart ? 1.3 : 0.95) + Math.sin(T * 5) * 0.05, k.cart ? 0 : -0.55);
      u.stars.rotation.y = T * (waking ? 9 : 4);
      for (const q of u.stars.children) { q.material = waking && beat ? this.alarmMat : this.starMat; q.scale.setScalar(waking ? 1.9 + (beat ? 0.35 : 0) : 1.35); }
      u.pup.flash.set(1, 0.16, 0.1, waking && beat ? 0.32 : 0);
      if (waking && chance(10)) fx.emit({ x: m.x, y: 0.9, z: m.z, spread: 0.3, vel: 1.2, up: 1.6, g: 5, life: 0.5, size: 0.2, kind: STAR, color: ['#ff4a3d', '#ff8a5c'] });
      if (by && by.mv && chance(10)) fx.emit({ x: m.x, y: 0.08, z: m.z, spread: 0.2, vel: 0.2, up: 0.3, life: 0.5, size: 0.24, grow: 1, color: '#e9dcc6', alpha: 0.4 });
      const grab = picked('body', k), left = k.wake === null ? 0 : Math.max(1, Math.ceil(k.wake));
      if (k.cart) {
        const { cart } = this.diner, roll = by && by.mv && !calm.matches ? Math.sin(T * 21) * 0.014 : 0;
        cart.position.set(m.x, 0, m.z);
        cart.rotation.set(0, m.r, waking && !calm.matches ? Math.sin(T * 44) * 0.07 : roll, 'YXZ');
        if (!waking) {
          if (k.by !== BOT) this.label(`b${k.id}`, k.by ? 'Room service! Mind the tables' : grab ? '[E] Push the cart' : 'Somebody is in there', m.x, 1.55, m.z, { cls: k.by || grab ? 'act' : 'good' });
          continue;
        }
      }
      if (waking) this.label(`b${k.id}`, k.by ? `Wakes up in ${left}!` : k.snoozed ? `Wakes up in ${left}! [E] Drag` : `[Space] Snooze, ${left}s`, m.x, 1.35, m.z, { cls: 'bad', size: 1.1 + (beat ? 0.1 : 0) });
      else if (!dressed && !help && offers(m, 'disguise', DRESS_REACH) && !(k.by && targets.some((q) => q?.kind === 'processor'))) this.label(`b${k.id}`, k.by || !grab ? '[F] Party disguise' : '[E] Drag, or [F] disguise', m.x, 1.25, m.z, { cls: 'act' });
      else if (dressed && !k.by && !grab) this.label(`b${k.id}`, `Just a tired guest, ${Math.ceil(k.fancy)}s`, m.x, 0.05, m.z + 0.85, { cls: 'good', size: 0.9 });
      else if (k.by !== BOT || grab || help) this.label(`b${k.id}`, help ? 'Teamwork! Full speed' : k.by ? (grab ? '[E] Take the other end' : k.flat ? 'Nothing but skin' : map.station('hook') >= 0 ? 'Hang it up or grind it' : map.rides.length && !k.cut ? 'Strap it in or grind it' : 'Hide it or feed the processor') : grab ? '[E] Drag' : k.flat ? 'Empty skin' : 'Body!', m.x, 1.25, m.z, { cls: k.by || grab ? 'act' : 'bad' });
    }

    // ---- goo and loose items
    for (const g of b.goos) {
      const o = this.ent(`g${g.id}`, () => this.makeGoo(g.sp)), grow = ease(clamp(o.userData.age / 0.35)), k = Math.max(0.2, 1 - g.scrub * 0.82) * grow;
      const ash = g.sp === ASH, w = ash ? 0 : Math.sin(T * 2.4 + g.id) * 0.018;
      o.position.set(g.x, 0, g.z);
      o.rotation.y = ash ? 0 : g.id * 1.7;
      o.scale.set(k * (1 + w), ash ? k : 1, k * (1 - w));
      if (near(g, 2)) this.label(`g${g.id}`, ash ? '[Space] Sweep' : '[Space] Mop', g.x, 0.05, g.z + 0.72, { cls: 'act', size: 0.92 });
    }
    for (const g of b.splats) {
      const o = this.ent(`z${g.id}`, () => this.makeSplat()), k = 0.8 * ease(clamp((o.userData.age - 0.15) / 0.3));
      o.position.set(g.x, 0, g.z);
      o.rotation.y = g.id * 2.3;
      o.scale.set(Math.max(0.01, k), 1, Math.max(0.01, k));
      if (near(g, 1.6)) this.label(`z${g.id}`, '[Space] Wipe', g.x, 0.05, g.z + 0.6, { cls: 'act', size: 0.9 });
    }
    for (const i of b.items) {
      const m = mix(a.items, i), o = drawItem(i.id, i.k, m.x, m.y, m.z, i.fly ? T * 9 : i.id);
      o.rotation.x = i.fly ? T * 7 : 0;
      if (!i.fly) { o.rotation.z = 0; party.hover(o, i.id, T); if (event === 'tide' && m.z > map.rooms.dining.z0) o.position.y += 0.12 + Math.sin(T * 3 + i.id) * 0.03; }
      if (i.k === K.RADIO && !i.fly) { // it keeps calling
        o.position.y += Math.abs(Math.sin(T * 12)) * 0.06;
        if (chance(5)) fx.emit({ x: m.x, y: 0.5, z: m.z, vel: 0.5, up: 0.6, life: 0.7, size: 0.3, grow: 1.8, kind: BUBBLE, color: '#ff5a48' });
      }
      if (b.inspect && b.inspect.who?.st !== 'leave' && !i.fly && isFood(i.k) && !map.onBelt(i)) { // tidy up before they come!
        const r = this.ent(`d${i.id}`, () => { const g = this.makeRing(0.3, 0.4, '#ff6a2a', 1.5); g.userData.own = [g.geometry, g.material]; return g; });
        r.position.set(m.x, 0.04, m.z);
        r.scale.setScalar(1 + 0.16 * Math.sin(T * 9));
      }
      if (picked('item', i) && !isEvidence(i.k)) this.label(`i${i.id}`, '[E] Pick up', m.x, m.y + 0.45, m.z, { cls: 'act', size: 0.9 });
    }

    for (const c of b.clouds) { // nobody sees through these
      const o = this.ent(`k${c.id}`, () => { const r = this.makeRing(SMOKE_R - 0.09, SMOKE_R, '#cfd6ee', 1.1); r.userData.own = [r.geometry, r.material]; return r; }), left = clamp(c.left / 1.2);
      o.position.set(c.x, 0.04, c.z);
      o.material.opacity = 0.7 * left;
      if (chance(46 * left)) fx.emit({ x: c.x, y: 0.7, z: c.z, spread: SMOKE_R * 0.62, vel: 0.25, up: 0.15, drag: 0.8, life: 1.5, size: 1.6, grow: 0.7, color: ['#f4f1ff', '#d5dbf0', '#b4bedf'], alpha: 0.8 });
      this.label(`k${c.id}`, `Smoke, ${Math.ceil(c.left)}s`, c.x, 1.7, c.z, { cls: 'good', size: 0.9 });
    }
    for (const c of b.toys) {
      const o = this.ent(`y${c.id}`, () => this.makeItem(K.TOY)), hop = Math.abs(Math.sin(T * 9));
      o.position.set(c.x, hop * 0.14, c.z);
      o.rotation.y = T * 2.6;
      o.scale.set(1.3 + hop * 0.12, 1.45 - hop * 0.16, 1.3 + hop * 0.12);
      if (chance(5)) fx.emit({ x: c.x, y: 0.4, z: c.z, vel: 0.4, up: 0.6, life: 0.8, size: 0.4, grow: 2.4, kind: BUBBLE, color: [GOLD, '#ffffff'], alpha: 0.9 });
      this.label(`y${c.id}`, `Everybody looks here, ${Math.ceil(Math.min(c.left, TOY_TIME))}s`, c.x, 1, c.z, { cls: 'good', size: 0.9 });
    }
    if (b.extras.includes('candles')) map.tables.forEach((q, i) => {
      const o = this.ent(`f${i}`, () => { const g = new THREE.Mesh(this.larder.ware('candles'), this.itemMat); g.castShadow = true; g.scale.setScalar(0.62); return g; });
      o.position.set(q.x, 0.6, q.z - 0.26);
      if (chance(2.5)) fx.emit({ x: q.x, y: 1, z: q.z - 0.24, spread: 0.1, up: 0.35, life: 0.9, size: 0.45, kind: GLOW, color: '#ffb35c', alpha: 0.55 });
    });

    party.visitors(a, b, t, dt, { ent: (k, f) => this.ent(k, f), label: (...q) => this.label(...q), chance, near, drawItem });
    if (b.duck && near(b.duck, 1.6)) this.label('duck', picks.some((p) => p?.kind === 'duck') ? '[E] Take the golden duck' : 'Quack?', b.duck.x, 1.05, b.duck.z, { cls: 'act' });

    // ---- stations. Names show for the first seconds of a shift, then only when you are close.
    const prep = b.state === 'prep', intro = !done && !shop && T - this.openedAt < 9, names = (o) => intro && (!this.tiny || near(o, 2.4)); // on a phone all the names at once would hide the kitchen
    this.rides.sync(a, b, t, dt, chance);
    map.stations.forEach((def, n) => {
      const st = b.stations[n], item = st.item ? st.item[1] : -1, chopping = def.kind === 'chop' && isChoppable(item);
      let ratio = 0, col = '#ffc02e';
      if (st.proc >= 0) ratio = st.prog / processTime(b.gear);
      else if (def.kind === 'hook') { this.hook(a, b, t, n, dt, chance); ratio = st.body && !st.body.flat && !(this.lens.on && this.lens.n === n) ? st.prog / gutTime(b.gear) : 0; }
      else if (chopping) ratio = st.prog / chopTime(item, b.gear);
      else if (def.kind === 'grill' && isCutMeat(item)) ratio = st.prog / cookTime(b.gear);
      else if (def.kind === 'grill' && isGrilled(item) && !b.gear.includes('grill')) { ratio = 1 - st.prog / BURN_TIME; col = ratio > 0.35 ? '#49c764' : '#ff3d2e'; }
      ratio = clamp(ratio);
      const { g, fill } = this.bars[n];
      g.visible = ratio > 0.01 && !this.quiet;
      fill.scale.set(0.74 * Math.max(0.03, ratio), 0.08, 0.06);
      fill.position.x = -0.37 * (1 - ratio);
      fill.material.color.set(col);
      if (st.item && !falling && !def.ride) drawItem(st.item[0], item, def.x + (def.itemX || 0), def.itemY, def.z + (def.itemZ || 0), 0, false);

      // Heat, steam and smoke
      if (def.kind === 'grill' && item >= 0) {
        const burning = (isGrilled(item) && st.prog > BURN_TIME * 0.65 && !b.gear.includes('grill')) || item === K.BURNT;
        if (isCutMeat(item) && chance(9)) fx.emit({ x: def.x, y: 0.98, z: def.z, spread: 0.18, vel: 0.12, up: 0.9, drag: 0.8, life: 1.1, size: 0.26, grow: 1.6, color: '#f4efe6', alpha: 0.34 });
        if (isCutMeat(item) && chance(7)) fx.emit({ x: def.x, y: 0.95, z: def.z, spread: 0.2, vel: 0.7, up: 1.3, g: 5, life: 0.4, size: 0.09, kind: GLOW, color: '#ffb04a' });
        if (burning && chance(13)) fx.emit({ x: def.x, y: 1, z: def.z, spread: 0.16, up: 1.2, drag: 0.7, life: 1.2, size: 0.34, grow: 1.8, color: '#2b2726', alpha: 0.55 });
        else if (isGrilled(item) && chance(3)) fx.emit({ x: def.x, y: 1.05, z: def.z, spread: 0.1, up: 0.6, drag: 0.6, life: 1.1, size: 0.2, grow: 1.4, color: '#ffffff', alpha: 0.26 });
      }
      if (def.kind === 'incinerator' && chance(2.4)) fx.emit({ x: def.x + 0.22, y: 1.35, z: def.z, spread: 0.06, vel: 0.15, up: 0.9, drag: 0.5, life: 1.2, size: 0.07, kind: GLOW, color: '#ff8a2e' });
      if (st.proc >= 0 && chance(16)) fx.emit({ x: def.x, y: 1.05, z: def.z, spread: 0.15, vel: 0.9, up: 1.6, g: 6, life: 0.5, size: 0.13, color: [GOO[st.proc], '#ffffff'], alpha: 0.9 });

      const who = chefs.filter((c, i) => targets[i] === def), close = who.length > 0;
      if (!close && !names(def) && !(def.kind === 'plate' && item >= 0 && !dishOf(item))) return;
      const free = who.some((c) => !c.held && !c.drag), held = who.find((c) => c.held)?.held[1] ?? -1, part = partOf(held), bin = { lettuce: K.LETTUCE, tomato: K.TOMATO, carrot: K.CARROT, bun: K.BUN }[def.kind];
      let text = def.title, act = close;
      if (!close && def.kind === 'plate' && item >= 0) { text = this.missing(b, item); act = false; }
      else if (def.ride) [text, act] = this.rides.says(n, st, { close, free, drags: who.some((c) => c.drag), name: itemName(item) });
      else if (def.kind === 'soda') text = !b.soda ? 'Soda machine is empty' : free ? `[E] Chili soda, ${b.soda} of ${sodaMax(b.gear)} left` : def.title;
      else if (st.proc >= 0) text = 'Processing';
      else if (def.kind === 'hook') {
        const { body } = st, drags = who.some((c) => c.drag);
        text = !close ? def.title : item >= 0 ? (free ? `[E] Take ${itemName(item)}` : `Full of ${itemName(item)}`) : !body ? (drags ? '[E] Hang them up' : 'Drag a body here')
          : drags ? 'This hook is taken' : body.flat ? (free ? '[E] Take the skin down' : def.title) : who.some((c) => b.players.find((p) => p.id === c.id)?.work === n) ? (st.prog < CUT * gutTime(b.gear) ? 'Cutting them open...' : 'Out with it!') : free ? (st.prog ? '[E] Go on' : '[E] Cut them open') : 'Hangs very still';
      }
      else if (!close) act = false;
      else if (bin !== undefined) text = free ? `[E] ${def.title}` : held === bin ? '[E] Put it back' : def.title;
      else if (isPlate(held) && item >= 0 && partOf(item)) text = `[E] Add ${itemName(item)}`;
      else if (def.kind === 'plate') {
        text = item < 0 ? (part || isPlate(held) ? '[E] Put it down' : 'Build dishes here')
          : part ? ((item - PLATE) & part ? 'Already on the plate' : `[E] Add ${itemName(held)}`) : dishOf(item) && free ? `[E] Take ${itemName(item).toLowerCase()}` : this.missing(b, item);
      } else if (def.kind === 'chop' && chopping) text = who.some((c) => b.players.find((p) => p.id === c.id)?.work === n) ? (item === K.CASE ? 'Opening it' : 'Chopping') : free ? (item === K.CASE ? '[E] Cut it open' : '[E] Chop') : def.title;
      else if (item >= 0) text = def.kind === 'grill' && isCutMeat(item) ? 'Grilling' : !free ? def.title : `[E] Take ${itemName(item)}${st.more ? `, ${st.more} more` : ''}`;
      else if (def.kind === 'processor' && who.some((c) => c.drag)) text = '[E] Feed the processor';
      else if (def.kind === 'chop' && isChoppable(held)) text = held === K.CASE ? '[E] Cut it open' : '[E] Chop it';
      else if (def.kind === 'grill' && isCutMeat(held)) text = '[E] Grill it';
      else if (def.kind === 'incinerator' && (isEvidence(held) || held === K.BURNT)) text = '[E] Burn it';
      else if (def.kind === 'incinerator' && held >= 0 && held !== K.SODA) text = '[E] Throw it away';
      else if (!(b.lesson && !b.players.some((p) => p.held || p.drag))) text = { processor: 'Drag a body here', chop: 'Chop meat or vegetables', grill: 'Bring chopped meat here', incinerator: 'Burn evidence here' }[def.kind] || def.title;
      this.label(`s${n}`, text, def.x, def.itemY + (def.ride ? 1.95 : def.kind === 'hook' ? (st.body && close ? 0.25 : 1.1) : close || def.z > -3 ? 0.72 : 0.2), def.z + (def.kind === 'hook' ? 0.55 : 0), // names along the back wall hang lower, clear of the suspicion meter
        { cls: act && text !== def.title ? 'act' : '', size: close ? 1 : 0.88 });
    });

    // ---- the sign at the door
    if (prep) {
      const sign = map.openSign, here = picked('open', sign);
      this.label('open', here ? '[E] Open the diner' : 'Open sign', sign.x, 1.75, sign.z, { cls: 'act', size: here ? 1.15 : 1 });
    }

    // ---- hiding spots
    map.hides.forEach((def, n) => {
      const full = b.hides[n], close = picked(full ? 'hide' : 'put', def), lid = this.diner.lids[n];
      const waking = full && full.max > 0 && full.left <= WAKE_WARNING;
      if (lid) lid.rotation.z = !full || calm.matches ? 0 : waking ? Math.sin(T * 46) * 0.2 : Math.sin(T * 28) * 0.1 * Math.max(0, Math.sin(T * 2.4));
      const name = def.name, drags = people.some((p) => p.drag);
      if (waking && chance(12)) fx.emit({ x: def.x, y: 1.2, z: def.z + 0.3, spread: 0.3, vel: 1, up: 1.4, g: 5, life: 0.5, size: 0.18, kind: STAR, color: ['#ff6a4e', GOLD] });
      if (full && full.max && !b.lesson) this.bubble(`w${n}`, waking ? '<b>!</b>' : '<b>Zz</b>', full.left / full.max, def.x, 2.3, def.z, 'wake');
      if (full) this.label(`h${n}`, waking && !full.snoozed ? '[Space] Snooze' : close ? '[E] Take body out' : waking ? 'Waking up!' : 'Body hidden', def.x, 1.55, def.z, { cls: waking && !close ? 'bad' : close ? 'act' : 'good' });
      else if (drags) this.label(`h${n}`, close ? `[E] Hide in ${name.toLowerCase()}` : name, def.x, 1.6, def.z, { cls: 'act' });
      else if (near(def, 1.7) || names(def)) this.label(`h${n}`, name, def.x, 1.6, def.z, { size: 0.88 });
    });

    if (map.cart) { // from the shop: parked, away, or with somebody under the cloth (drawn above)
      const { cart } = this.diner, dock = map.cart, back = b.cart === 0, here = picked('put', dock), drags = people.some((p) => p.drag) && back;
      cart.visible = b.cart <= 0;
      if (back) {
        cart.position.set(dock.x, 0, dock.z);
        cart.rotation.set(0, 0, 0);
        if (this.cartWas) fx.emit({ n: 10, x: dock.x, y: 0.4, z: dock.z, spread: 0.3, vel: 1.6, up: 0.6, drag: 4, life: 0.5, size: 0.4, grow: 0.8, color: '#fff6e2', alpha: 0.8 });
        if (here || drags || names(dock) || near(dock, 1.3)) this.label('cart', here ? '[E] Under the cloth' : 'Room service cart', dock.x, 1.5, dock.z, { cls: here || drags ? 'act' : '', size: here ? 1 : 0.88 });
      }
      this.cartWas = b.cart > 0;
    }
    for (const [key, o, name, high] of [['chute', map.chute, 'Laundry chute', 1.6], ['well', map.well, 'Old well', 2.2]]) if (o) {
      const here = picked('put', o), drags = people.some((p) => p.drag);
      if (b.chute > 0 && (key === 'well') === !!b.well) this.label(key, 'Whee!', o.x, high, o.z, { cls: 'good' });
      else if (here || drags || names(o) || near(o, 1.5)) this.label(key, here ? (map.rooms.cellar ? '[E] Down to the cellar' : '[E] Send to prep') : name, o.x, high, o.z, { cls: here || drags ? 'act' : '', size: here ? 1 : 0.88 });
    }

    if (b.customers.some((c) => c.urge) && !(b.wet > 0)) { const { door } = map.restroom; this.label('wc', 'Occupied!', door.x, 1.5, door.z, { cls: 'bad', size: 0.95 }); }

    // ---- wet floor sign, radio and belt
    if (map.sign) {
      const sp = b.wet > 0 ? map.sign.deploy : map.sign.dock, sn = picked('sign', map.sign.dock);
      this.diner.wetSign.position.set(sp.x, 0, sp.z);
      if (b.wet > 0) this.label('wet', `Restroom blocked, ${Math.ceil(b.wet)}s`, sp.x, 1.05, sp.z, { cls: 'good' });
      else if (sn || names(sp)) this.label('wet', sn ? '[E] Block the restroom' : 'Wet floor sign', sp.x, 1.05, sp.z, sn ? { cls: 'act' } : { size: 0.88 });
    }
    if (map.radio) {
      const { radio } = map, on = b.radio > 0, rn = picked('radio', radio), beat = on ? Math.abs(Math.sin(T * 9)) * 0.08 : 0;
      this.diner.radio.scale.set(1 + beat * 0.6, 1 - beat * 0.4, 1 + beat * 0.6);
      if (on && chance(5)) fx.emit({ x: radio.x, y: 1, z: radio.z, up: 0.7, vel: 0.5, life: 0.9, size: 0.3, grow: 1.6, kind: BUBBLE, color: ['#ffd23f', '#7fe6dc'], alpha: 0.8 });
      if (on) this.label('radio', `Luring boars, ${Math.ceil(b.radio)}s`, radio.x, 1.4, radio.z, { cls: 'good' });
      else if (rn || names(radio)) this.label('radio', rn ? '[E] Lure boars outside' : 'Radio', radio.x, 1.4, radio.z, rn ? { cls: 'act' } : { size: 0.88 });
    }

    if (intro) for (const [id, r] of Object.entries(map.rooms)) this.label(`r${id}`, r.name, r.at[0], 0.05, r.at[1], { cls: 'room' });

    const goal = !this.quiet && !this.hush ? this.goal(b) : null;
    this.guide.visible = !!goal;
    if (goal) {
      this.guide.position.set(goal.x, 0.03 + this.level0(goal.x, goal.z), goal.z);
      this.guide.scale.setScalar(1 + 0.18 * Math.sin(T * 5));
    }

    // Drop whatever was not drawn this frame.
    for (const [k, e] of this.ents) if (e.seen !== T) this.drop(k, e);
    if (map.pit) for (const [k, { obj: o }] of this.ents) { // down in the cellar everything stands lower. Things that fly there sink on the way
      const low = map.level(o.position.x, o.position.z), u = o.userData;
      if (k[0] === 'a') continue; // the line of a throw does that itself
      u.low = k[0] === 'i' && u.low !== undefined ? lerp(u.low, low, Math.min(1, dt * 12)) : low;
      o.position.y += u.low;
    }
    for (const [k, l] of this.labels) if (l.seen !== T) { l.el.remove(); this.labels.delete(k); }
    this.watchWork(b, own, dt);
    const { lens, near: spot } = this, covers = lens.on && spot;
    for (const [k, l] of this.labels) {
      const mine = covers && k === `s${lens.n}`, under = covers && !mine && Math.hypot(l.x - spot.x, l.y - spot.y) < spot.r + 6;
      if (mine) { l.x = spot.x; l.y = spot.y - spot.r * lens.size - this.labelPx * 0.9; l.off = 0; }
      if (!!l.under !== !!under) l.el.style.visibility = (l.under = under) ? 'hidden' : '';
    }
    this.layoutLabels(goal);
  }

  /** How far the work at hook `n` is, between two snapshots: all of it, the cut, the pulling, which pull it is and how far that one got. */
  progress(a, b, t, n) {
    const st = b.stations[n], was = a.stations[n], all = gutTime(b.gear);
    if (!st.body || st.body.flat) return { share: 1, cut: 1, pull: 1, turn: 0, beat: 1 };
    const prog = was?.body?.id === st.body.id && was.prog <= st.prog ? lerp(was.prog, st.prog, t) : st.prog, late = prog - CUT * all;
    return { share: clamp(prog / all), cut: clamp(prog / (CUT * all)), pull: clamp(late / (all - CUT * all)), turn: Math.max(0, Math.floor(late / TUG)), beat: late > 0 ? (late / TUG) % 1 : 0 };
  }

  /** Whoever hangs on a hook, and what the chefs do to them there. See butcher.js. */
  hook(a, b, t, n, dt, chance) {
    if (this.falling) return;
    const { map, fx, time: T } = this, def = map.stations[n], st = b.stations[n], { body } = st, { side } = def, still = calm.matches, x = def.x + def.bodyX, z = def.z + 0.16;
    if (this.mess[n]) { // stays there until the shift is over
      const { sp, k } = this.mess[n], o = this.ent(`j${n}`, () => { const m = new THREE.Mesh(this.gooGeo, this.murkMat[0]); m.receiveShadow = true; return m; });
      o.material = this.murkMat[sp];
      o.position.set(x + side * 0.06, 0.085, z + 0.12);
      o.rotation.y = n * 2.2;
      o.scale.set(0.25 + 0.42 * k, 0.7, 0.2 + 0.36 * k);
    }
    if (!body) return;
    const o = this.ent(`u${body.id}`, () => this.makeHung(body.sp)), u = o.userData, at = this.progress(a, b, t, n), hands = b.players.filter((p) => p.work === n), busy = hands.length > 0 && !body.flat;
    const { pup, gore, guts, grip } = u, dark = `#${this.murkMat[body.sp].color.getHexString()}`, both = [GOO[body.sp], dark, dark];
    if ((at.cut > 0 && u.cut === 0) || (body.flat && u.gone === false)) u.hit = T; // the knife goes in, and later: that was the last of it
    Object.assign(u, { cut: at.cut, pull: at.pull, share: at.share, gone: body.flat, jerk: busy && at.pull > 0 && !still ? (1 - at.beat) ** 2 * Math.min(1, at.beat * 8) : 0 });
    const shock = Math.exp((u.hit ?? -9) * 3.4 - T * 3.4), land = Math.min(1, u.age / 0.45), nod = u.jerk * 0.06;
    const swing = still ? 0 : Math.sin(T * 1.7 + n) * 0.03 + Math.sin(land * 14) * 0.25 * (1 - land) + side * (u.jerk * 0.08 + shock * Math.sin(T * 34) * 0.03);
    o.position.set(x + swing * 1.5, 0.46 + 0.4 * (1 - ease(land)), z - nod * 1.5); // swings below the chain
    o.rotation.set(nod, Math.sin(T * 0.8 + n * 2) * 0.1, swing);
    pup.settle(dt, poseHang(pup, { T, shock: shock > 0.01 ? shock : 0, jerk: u.jerk, gone: body.flat }));
    gore.set({ T, cut: at.cut, pull: at.pull, gone: body.flat, jerk: u.jerk });

    const [from, to, want, q] = this.spare ??= [0, 1, 2, 3].map(() => new THREE.Vector3()), out = at.pull > 0 && !body.flat;
    guts.group.visible = out;
    if (out) { // from the belly through the hands of the chef into the bucket. Without a chef it dangles in between
      o.updateMatrixWorld(true);
      gore.mouthOf(o, from);
      o.worldToLocal(to.set(def.x + def.itemX, def.itemY - 0.02, def.z + def.itemZ));
      want.lerpVectors(from, to, 0.55).y -= 0.12;
      const who = busy && this.ents.get(`p${hands[0].id}:${hands[0].slot}`)?.obj;
      if (who) {
        who.updateMatrixWorld(true);
        const p = who.userData.pup, k = at.turn % 2 ? 0.75 : 0.25; // mostly in the hand that pulls
        want.set(0, 0, 0);
        for (const [arm, w] of [['ArmL', k], ['ArmR', 1 - k]]) want.addScaledVector(q.set(...PALM[arm]).applyMatrix4(p.bones[p.index[arm] / 7].matrixWorld), w);
        o.worldToLocal(want);
      }
      grip.lerp(want, u.tied ? Math.min(1, dt * (who ? 24 : 7)) : 1);
      const full = guts.lay(from, grip, to, at.pull, u.jerk);
      if (full > 0.02) { // it piles up
        const pile = this.ent(`q${n}:${body.sp}`, () => (gore.kit.pile ? new THREE.Mesh(gore.kit.pile, this.itemMat) : this.makeItem(FILL[body.sp])));
        pile.position.set(def.x + def.itemX, def.itemY - 0.14 * (1 - full), def.z + def.itemZ);
        pile.scale.setScalar(0.55 + 0.75 * full);
      }
      const m = this.mess[n] ??= { sp: body.sp, k: 0 };
      m.sp = body.sp;
      m.k = Math.max(m.k, at.pull);
    }
    u.tied = out;
    if (busy && at.pull > 0 && at.turn !== u.turn) fx.emit({ x: x + side * 0.12, y: 1.02, z: z + 0.48, n: 7, spread: 0.08, vel: 1.3, up: 1.7, g: 9, drag: 0.8, life: 0.6, size: 0.12, color: both });
    else if (busy && at.pull <= 0 && chance(26)) fx.emit({ x, y: 1.4 - 0.62 * at.cut, z: z + 0.46, n: 2, spread: 0.04, vel: 0.9, up: 1, g: 9, drag: 0.8, life: 0.5, size: 0.085, color: both });
    u.turn = at.turn;
    if (at.cut > 0.3 && chance(busy ? 12 : body.flat ? 1.1 : 3)) fx.emit({ x: x + (Math.random() - 0.5) * 0.3, y: 0.62, z: z + 0.4, vel: 0.03, g: 7, drag: 0.1, life: 0.55, size: 0.085, color: dark }); // drip, drip
  }

  /** The night shop: a tag on every stand, the ware somebody looks at floats up, the keeper waves, and the way out. */
  market(b, wares, dt) {
    const { map, diner, fx, falling } = this, T = this.time, still = calm.matches, at = (kind, o) => wares.some((w) => w && w.kind === kind && (!o || w.o === o));
    const tight = innerHeight / (2 * this.half * 17.3) < 4.2 * this.labelPx; // a phone held upright: no room for eleven prices side by side
    for (const s of map.stands) {
      const mesh = diner.wares[s.id] || this.showBot(s, dt, at('stand', s)), u = mesh.userData, look = at('stand', s), { short } = GEAR[s.id], [price, cls] = this.tag(s.id), text = short ? `${short}\n${price}` : price;
      u.up = lerp(u.up || 0, look ? 1 : 0, Math.min(1, dt * 10));
      u.turn = still ? 0 : (u.turn || 0) + dt * 2.4 * u.up;
      if (!look && !still) u.turn = lerp(u.turn, Math.round(u.turn / (Math.PI * 2)) * Math.PI * 2, Math.min(1, dt * 6));
      if (s.id !== 'robot') {
        mesh.position.y = u.top + u.up * ((short ? 0.12 : 0.2) + (still ? 0 : Math.sin(T * 3.4) * 0.03));
        mesh.rotation.y = (short ? 0.35 : 0) + (u.turn || 0) + (still ? 0 : Math.sin(T * 0.8 + s.x * 2) * 0.14 * (1 - u.up));
        mesh.scale.setScalar(1 + (short ? 0.1 : 0.28) * u.up);
      }
      if (look && Math.random() < dt * 6) fx.emit({ x: s.x, y: u.top + 0.4, z: s.z, spread: 0.3, up: 0.5, life: 0.8, size: 0.18, kind: STAR, color: '#fff1a8' });
      this.label(`w${s.id}`, tight && !look ? (cls === 'tag got' ? '+' : '$') : text, s.x, short ? 0.1 : u.top - 0.36, s.z + (short ? 0.78 : 0.44), { cls, size: look ? 1.12 : 0.95 });
    }
    { // the keeper
      const { keeper } = map, o = this.ent('keeper', () => this.party.puppet('raccoon', '#ffd9a0')), u = o.userData, chat = at('keeper');
      o.position.set(keeper.x, 0.42 + (falling ? fallen(falling.t - CHEFS_AT) : 0), keeper.z);
      const c = this.chefs.reduce((m, q) => (!m || Math.hypot(q.x - keeper.x, q.z - keeper.z) < Math.hypot(m.x - keeper.x, m.z - keeper.z) ? q : m), null);
      o.rotation.y = c ? clamp(Math.atan2(c.x - keeper.x, c.z - keeper.z), -1, 1) * 0.7 : 0;
      o.scale.setScalar(1.2);
      u.pup.settle(dt, poseRaccoon(u.pup, { T, phase: 0, go: 0, held: false, beg: chat }));
      if (chat) this.label('keeper', '[E] Chat', map.till.x, 1.75, map.till.z, { cls: 'act' });
    }
    const { exit } = map, out = at('exit'), ready = b.players.filter((p) => p.ready).length, to = b.goTo ? `To level ${b.goTo}` : 'Back to the levels';
    this.label('exit', ready ? `Ready: ${ready} of ${b.players.length}` : out ? `[E] ${to}` : to, exit.x - 0.1, 1.5, exit.z, { cls: ready ? 'good' : 'act', size: out ? 1.15 : 1 });
    const row = (kind, big) => map.stands.filter((s) => GEAR[s.id].kind === kind && !!GEAR[s.id].big === !!big), mid = (list, k) => (Math.min(...list.map((s) => s[k])) + Math.max(...list.map((s) => s[k]))) / 2;
    for (const [kind, text, dz, big] of [['tool', 'Yours for good', 0.92], ['treat', 'For the next shift', 1.05], ['gadget', 'For your pocket, one use each', 1.05], ['tool', 'Big machines', 0, true]]) {
      const list = row(kind, big);
      this.label(`m${kind}${big ? 'big' : ''}`, text, mid(list, 'x'), 0.05, mid(list, 'z') + dz, { cls: 'room', size: 0.75 });
    }
  }
  /** The robot on its stage in the shop: waves at everybody, is over the moon when somebody comes close, and sleeps once it was put away. */
  showBot(s, dt, look) {
    const { falling } = this, T = this.time, o = this.ent('shopbot', () => this.makeChef(4)), u = o.userData, { pup } = u, off = this.tag('robot')[1] === 'tag off' && this.tag('robot')[0] === 'Off', wave = !look && Math.sin(T * 0.9) > 0.1;
    u.top = 0.21;
    o.children[1].visible = false; // no ring on the stage
    o.position.set(s.x, u.top + (falling ? fallen(falling.t - CHEFS_AT + 0.3) : 0), s.z - 0.04);
    o.rotation.y = off ? 0 : 0.12 * Math.sin(T * 0.8);
    const rate = poseChef(pup, { T, phase: 0, go: 0, charge: 0, down: 0, happy: look && !off });
    if (wave && !off) { pup.turn('ArmL', -2.5, 0, 0.35 + Math.sin(T * 9) * 0.3); pup.show('Open', 0.8); }
    poseBot(pup, { T, off });
    pup.settle(dt, rate);
    return o;
  }

  /**
   * Put the lesson arrow just above its target: over the order bubble if there is one, and never under the
   * suspicion meter. Returns the box that labels have to keep clear of.
   */
  placeArrow(goal, done) {
    const v = this.tmp.set(goal.x, goal.h - 0.15, goal.z).project(this.camera), em = this.labelPx, w = em * 1.25, h = em * 1.4;
    const x = ((v.x + 1) / 2) * innerWidth;
    let y = ((1 - v.y) / 2) * innerHeight - h;
    const hit = done.find((d) => Math.abs(d.x - x) < d.w + w && Math.abs(d.y - y) < d.h + h);
    if (hit) y = hit.y - hit.h - h - 2;
    y = Math.max(y, this.top + h + em * 0.6);
    if (!this.arrow.isConnected) this.labelRoot.append(this.arrow);
    this.arrow.style.transform = `translate(${x.toFixed(1)}px,${(y - Math.abs(Math.sin(this.time * 4)) * em * 0.5).toFixed(1)}px) translate(-50%,-50%)`;
    return { x, y, w, h: h + em * 0.25 };
  }

  /** What a half-made plate still needs, for the most urgent order that it fits. */
  missing(s, k) {
    const mask = k - PLATE, fit = (id) => (RECIPES[id].parts & mask) === mask && RECIPES[id].parts !== mask;
    const order = s.customers.filter((c) => !c.served && c.dish && fit(c.dish)).sort((a, b) => a.left - b.left)[0], id = order ? order.dish : this.cfg.menu.find(fit);
    return id ? `Needs ${partsOf(RECIPES[id].parts & ~mask).map((p) => PART_NAMES[p].toLowerCase()).join(' and ')}` : itemName(k);
  }

  /** Where the arrow should point for the current lesson. */
  goal(s) {
    const { map } = this, pt = (o, h = 1.5) => o && { x: o.x, z: o.z, h };
    const at = (kind, h) => pt(map.stations[map.station(kind)], h), all = (kind) => map.stations.map((q, i) => ({ q, i, k: s.stations[i].item ? s.stations[i].item[1] : -1 })).filter((o) => o.q.kind === kind);
    const crew = s.players.filter((p) => !p.bot), held = crew.map((p) => p.held && p.held[1]).filter((k) => k !== null);
    const loose = (ok) => pt(s.items.find((q) => ok(q.k)), 0.95), star = s.customers.find((c) => c.id === s.star);
    const body = s.bodies.find((b) => !b.by), dragging = crew.some((p) => p.drag), stash = map.hides[s.hides.findIndex(Boolean)];
    /** Knock the guest out, then take the body to `to`. */
    const bring = (to) => (dragging ? to : body ? pt(body) : pt(star, 2.1));
    /** The next step towards one plate of `dish`, brought to `guest` if there is one. */
    const make = (dish, guest) => {
      const { parts } = RECIPES[dish], plates = all('plate'), plate = plates.find((o) => o.k >= 0 && ((o.k - PLATE) & parts) === o.k - PLATE), have = plate ? plate.k - PLATE : 0;
      if (held.some((k) => dishOf(k) === dish)) return pt(guest, 2.1) || pt(plates.find((o) => o.k < 0)?.q);
      if (have === parts) return pt(plate.q);
      const k = held[0];
      if (k !== undefined) {
        if (partOf(k)) return pt((plate || plates[0]).q);
        if (isCutMeat(k)) return pt((all('grill').find((o) => o.k < 0) || all('grill')[0]).q);
        if (isChoppable(k)) return pt((all('chop').find((o) => o.k < 0) || all('chop')[0]).q);
        if (isEvidence(k) || k === K.BURNT) return at('incinerator', 1.75);
      }
      for (const part of partsOf(parts & ~have)) {
        const from = sourceOf(part), sp = from ? from.sp : -1, raw = from ? (from.ride ? from.raw : from.fill ? SPECIES[sp].fill : rawOf(sp)) : { 1: K.LETTUCE, 2: K.TOMATO, 4: K.CARROT }[part], halfway = (k) => k === raw || (from && !from.fill && !from.ride && k === cutOf(sp));
        const on = [...all('chop'), ...all('grill'), ...all('processor'), ...all('hook'), ...map.rides.flatMap(all)].find((o) => o.k >= 0 && (partOf(o.k) === part || halfway(o.k)));
        if (on) return pt(on.q);
        const lies = loose((q) => partOf(q) === part || halfway(q));
        if (lies) return lies;
        if (from?.ride) return at(from.ride, 2.3);
        if (sp < 0) return at(part === 8 ? 'bun' : { 1: 'lettuce', 2: 'tomato', 4: 'carrot' }[part], 1.65);
      }
      return null;
    };
    switch (s.lesson) {
      case 'chop': case 'salad': return make('garden');
      case 'toss': return held.some(isChoppable) ? pt((all('chop').find((o) => o.k < 0) || all('chop')[0]).q) : at('lettuce', 1.65);
      case 'open': return pt(map.openSign, 1.7);
      case 'serve': return make('garden', star);
      case 'burger': return make('boar', star);
      case 'knife': return pt(star, 2.1);
      case 'grind': case 'fetch': return dragging ? at('processor') : body ? pt(body) : pt(stash, 2);
      case 'clean': return held.some(isEvidence) ? at('incinerator', 1.75) : s.goos.length ? pt(s.goos[0], 0.95) : loose(isEvidence);
      case 'hide': return bring(pt(map.hides.find((h) => h.kind === 'stall'), 2));
      case 'alley': return bring(pt(map.hides.find((h) => h.kind === 'dumpster'), 1.7));
      case 'chute': return bring(pt(map.chute));
      case 'hang': return bring(dragging && !crew.some((p) => p.drag && p.x > map.rooms.cellar.x0) ? pt(map.chute) : at('hook', 1.3));
      case 'unzip': return held.length ? null : at('hook', 1.3);
      case 'zap': return dragging || star?.on ? at('chair', 2.3) : body ? pt(body) : pt(star, 2.1);
      case 'legs': return held.some(partOf) ? at('plate') : loose(partOf) || at('chair', 2.3);
      case 'peel': return dragging || star?.on ? at('facial', 2.3) : body ? pt(body) : pt(star, 2.1);
      case 'skin': return held.includes(K.FACE) || all('grill').some((o) => o.k === K.FACE) ? pt((all('grill').find((o) => o.k === K.FACE) || all('grill').find((o) => o.k < 0) || all('grill')[0]).q) : loose((k) => k === K.FACE) || at('facial', 2.3);
      case 'saw': return dragging || star?.on ? at('mind', star?.on ? 3.1 : 2.3) : body ? pt(body) : pt(star, 2.1);
      case 'scoop': return held.includes(K.BRAIN) ? pt((all('grill').find((o) => o.k < 0) || all('grill')[0]).q) : loose((k) => k === K.BRAIN) || (this.lens.on && map.stations[this.lens.n]?.kind === 'mind' ? null : at('mind', 2.3)); // no arrow across the face in the close look, the prompt names the key
      case 'belt': return body && map.onBelt(body) ? null : bring({ x: map.belt.x0 + 1.6, z: (map.belt.z0 + map.belt.z1) / 2, h: 0.9 });
      case 'soda': return held.includes(K.SODA) ? pt(star, 2.1) : at('soda');
      case 'radio': return pt(map.radio, 1.3);
      case 'sign': return pt(map.sign.dock, 1.1);
      case 'spit': return pt(s.splats[0], 0.8);
      default: return null;
    }
  }

  updatePops(dt) {
    this.pops = this.pops.filter((p) => {
      p.age += dt;
      if (p.age > 1.35) { p.el.remove(); return false; }
      const c = p.who && this.chefs?.find((q) => q.id === p.who);
      if (c) [p.x, p.z] = [c.x, c.z]; // stays with the chef
      p.el.style.opacity = Math.min(1, (1.35 - p.age) / 0.45);
      const s = p.age < 0.12 ? 0.5 + (p.age / 0.12) * 0.75 : Math.max(1, 1.25 - (p.age - 0.12) * 2.2);
      p.half ||= Math.min(p.el.offsetWidth, innerWidth - 12) / 2;
      this.project(p.el, p.x, p.y + this.level0(p.x, p.z) + 0.25 + ease(clamp(p.age / 1.2)) * 0.7, p.z, s, p.half);
      return true;
    });
  }
}
