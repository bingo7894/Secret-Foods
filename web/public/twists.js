// How the surprises look: darkness, disco lights, the tide, floating, and the visitors. The rules are in shared/twists.js.
import * as THREE from 'three';
import { TWISTS } from '../shared/twists.js';
import { Puppet, carve, poseCupid, poseRaccoon } from './puppet.js';
import { BUBBLE, GLOW, STAR } from './fx.js';
import { disguise } from './wares.js';
import { ghostShape } from './castle.js';
import { uber } from './surfaces.js';

const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
/** Where a hat sits on each species, seen from the pivot of its head bone, and where the neck is, seen from the body. */
const CROWN = [[0, 0.52, 0.0], [0, 0.505, -0.01], [0, 0.70, -0.05]], NECK = [[0, 0.44, 0], [0, 0.44, 0], [0, 0.35, 0]];
/** Where glasses sit: height and distance in front of the head bone, and how wide the face is. */
const FACE = [[0.27, 0.36, 1.05], [0.29, 0.33, 0.95], [0.34, 0.37, 1.2], [0.27, 0.32, 1]];
const PARTY = ['#ff4f9a', '#4fd6ff', '#ffd23f', '#8a6bff', '#5ce66e'];

const FLOOR_VERT = 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const END = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

export class Party {
  constructor(view) {
    const { models, scene } = view;
    this.view = view;
    this.kinds = { raccoon: carve(models.raccoon), cupid: carve(models.cupid), inspector: carve(models.inspector) };
    this.light = { hemi: 1, key: 1, env: 1 };
    this.dark = this.glitz = this.float = this.cheer = this.gloom = this.gold = 0;
    this.lampColor = new THREE.Color();

    // The sea: a sheet that rolls in from the front of the diner, with foam along its edge.
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uFront: { value: 9 } }, vertexShader: FLOOR_VERT,
      fragmentShader: `varying vec3 vW; uniform float uT, uFront;
        float wave(vec2 p) { return sin(p.x * 2.1 + uT * 1.3) * 0.5 + sin(p.y * 2.7 - uT * 1.7 + p.x) * 0.5; }
        void main() {
          float edge = uFront + 0.16 * sin(vW.x * 1.9 + uT * 1.1) + 0.09 * sin(vW.x * 4.7 - uT * 1.9), d = vW.z - edge;
          if (d < 0.0) discard;
          vec2 p = vW.xz * 1.35 + vec2(wave(vW.xz * 0.6), wave(vW.zx * 0.7)) * 0.35;
          vec2 c = abs(fract(p + vec2(uT * 0.12, uT * 0.17)) - 0.5);
          float net = smoothstep(0.40, 0.49, max(c.x, c.y) + 0.05 * wave(p * 1.7));
          vec3 col = mix(vec3(0.05, 0.42, 0.62), vec3(0.10, 0.68, 0.78), smoothstep(-1.0, 1.0, wave(vW.xz)));
          col = mix(col, vec3(0.75, 1.0, 1.0), net * 0.5);
          float foam = 1.0 - smoothstep(0.10, 0.42, d + 0.10 * wave(vW.xz * 4.0));
          float line = smoothstep(0.10, 0.0, abs(d - 0.75 - 0.1 * wave(vW.xz * 3.0))) * 0.6;
          col = mix(col, vec3(1.0), max(foam, line));
          gl_FragColor = vec4(col, mix(0.62, 0.95, max(foam, line)));${END}
        }`,
    }));
    this.sea.position.y = 0.13;
    this.sea.renderOrder = 2;

    // Coloured spots that wander over the dining room floor.
    this.dance = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uA: { value: 0 }, uMid: { value: new THREE.Vector2() } }, vertexShader: FLOOR_VERT,
      fragmentShader: `varying vec3 vW; uniform float uT, uA; uniform vec2 uMid;
        vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
        void main() {
          vec2 q = vW.xz - uMid; float r = length(q), a = atan(q.y, q.x) + uT * 0.35;
          vec2 g = vec2(a * 11.0 / 6.2832 * 2.0, r * 1.25 - uT * 0.22), i = floor(g), f = fract(g) - 0.5;
          float s = smoothstep(0.36, 0.12, length(f * vec2(0.9, 1.0)));
          vec3 c = hue(fract(sin(dot(i, vec2(12.99, 78.23))) * 437.5) + uT * 0.08);
          gl_FragColor = vec4(c * s * uA * 0.62, 1.0);${END}
        }`,
    }));
    this.dance.position.y = 0.045;
    this.dance.renderOrder = 1;
    this.ball = new THREE.Mesh(view.larder.thing('disco_ball').clone(), view.itemMat);
    this.ball.castShadow = true;
    this.duck = new THREE.Mesh(view.larder.thing('duck').clone(), view.itemMat);
    this.duck.castShadow = true;
    this.ghostGeo = ghostShape();
    this.ghostMat = Object.assign(uber({ rim: '#a98cff', rimPower: 1.1, ground: 0 }), { transparent: true, opacity: 0.9 });
    for (const o of [this.sea, this.dance, this.ball, this.duck]) { o.visible = false; scene.add(o); }
  }
  /** Shown once while the game loads, so that their shaders are ready when they are needed. */
  warm(on) { for (const o of [this.sea, this.dance, this.ball, this.duck]) o.visible = on; }

  /** Fit the sheets to the rooms of a new map. */
  setMap(map) {
    if (map.stands) return;
    const { dining: d, alley } = map.rooms, x1 = alley ? Math.max(d.x1, alley.x1) : d.x1;
    this.sea.scale.set(x1 - d.x0, 1, d.z1 - d.z0 + 0.7);
    this.sea.position.x = (x1 + d.x0) / 2;
    this.sea.position.z = (d.z0 + d.z1 + 0.7) / 2;
    this.dance.scale.set(d.x1 - d.x0, 1, d.z1 - d.z0);
    this.dance.position.x = (d.x0 + d.x1) / 2;
    this.dance.position.z = (d.z0 + d.z1) / 2;
    this.mid = { x: map.tables[1].x, z: (d.z0 + d.z1) / 2 };
    this.dance.material.uniforms.uMid.value.set(this.mid.x, this.mid.z);
  }

  /** Something to wear, fixed to a bone: the name of a model, or a geometry. */
  wear(pup, name, bone, at) {
    const m = new THREE.Mesh(name.isBufferGeometry ? name : this.view.larder.thing(name), this.view.itemMat);
    m.position.fromArray(at);
    m.castShadow = true;
    pup.bones[pup.index[bone] / 7].add(m);
    return m;
  }
  dressBody(u, sp) { const [y, z, w] = FACE[sp]; u.mask = this.wear(u.pup, this.glasses ??= disguise(), 'Head', [0, y, z]); u.mask.scale.setScalar(w); }
  dressCritic(u, sp) { u.hat = this.wear(u.pup, 'critic_hat', 'Head', CROWN[sp]); }
  dressWolf(u, sp) {
    u.fur = this.wear(u.pup, 'wolf_head', 'Head', CROWN[sp]);
    this.wear(u.pup, 'wolf_fur', 'Body', NECK[sp]);
  }

  /** How high something floats right now. `seed` keeps everybody out of step. */
  lift(seed, T) { return this.float * (0.42 + 0.13 * Math.sin(T * 1.5 + seed * 1.7)); }
  hover(o, seed, T) {
    if (this.float < 0.01) return;
    o.position.y += this.lift(seed, T);
    o.rotation.z = this.float * 0.13 * Math.sin(T * 1.1 + seed * 2.3);
  }

  /** Everything that is not a character. `s` is the current snapshot, `still` means the player asked for less motion. */
  update(s, T, dt, still) {
    const tw = s.twist, id = tw && tw.soon <= 0 ? tw.id : '', soon = tw && tw.soon > 0 ? tw.id : '', { fx, diner, map } = this.view;
    const to = (key, want, rate) => { this[key] += (want - this[key]) * (dt > 0.2 ? 1 : 1 - Math.exp(-dt * rate)); if (Math.abs(this[key] - want) < 0.002) this[key] = want; };
    // Two slow dips a second at most: a warning, not a strobe.
    const dip = soon === 'blackout' ? (still ? 0.35 : 0.75 * Math.max(0, Math.sin(tw.soon * 9)) ** 3) : 0;
    to('dark', id === 'blackout' ? 1 : dip, 14);
    to('glitz', id === 'disco' ? 1 : 0, 6);
    to('float', id === 'zero' ? 1 : soon === 'zero' && !still ? 0.18 * Math.max(0, Math.sin(tw.soon * 6)) : 0, id === 'zero' ? 2.2 : 7);
    to('cheer', id === 'happy' ? 1 : 0, 3);
    // The sky is dark while the storm lasts, and every clap lights it up once. With less motion asked for, it only gets a little brighter.
    const boom = id === 'thunder' ? tw.boom : 0, flash = boom > 2.05 ? (boom - 2.05) / 0.35 : 0;
    to('gloom', id === 'thunder' ? 1 : id === 'ghost' ? 0.75 : soon === 'thunder' || soon === 'ghost' ? 0.4 : 0, 3);
    to('gold', id === 'feast' ? 1 : 0, 4);
    const { dark, glitz, gloom, gold } = this, L = this.light, lit = flash * (still ? 0.25 : 1);
    L.hemi = (1 - 0.84 * dark) * (1 - 0.55 * glitz) * (1 - 0.36 * gloom) + lit * 1.1;
    L.key = (1 - 0.95 * dark) * (1 - 0.72 * glitz) * (1 - 0.55 * gloom) + lit * 0.9;
    L.env = (1 - 0.72 * dark) * (1 - 0.4 * glitz);

    if (gloom > 0.02 && dark < 0.02 && glitz < 0.02) {
      diner.siren = true;
      diner.rim.color.set(id === 'ghost' ? '#8affd8' : '#9fb4ff');
      diner.rim.intensity = 0.8 + 0.8 * gloom + 3 * lit;
    }
    if (gold > 0.3 && Math.random() < dt * 12) { // confetti from the king's table
      const t = map.tables[Math.floor(Math.random() * map.tables.length)];
      fx.emit({ x: t.x, y: 2.4, z: t.z, spread: 0.9, vel: 0.3, up: 0.2, g: 1, life: 1.6, size: 0.15, kind: STAR, color: ['#ffd23f', '#ff8fb8', '#8a6bff', '#5ce66e'] });
    }
    if (dark > 0.02 || glitz > 0.02) {
      diner.siren = true; // the diner puts its own colour back once this is over
      if (glitz > dark) { this.lampColor.setHSL((T * (still ? 0.03 : 0.12)) % 1, 0.9, 0.6); diner.rim.color.copy(this.lampColor); diner.rim.intensity = 0.8 + 2.4 * glitz; } else { diner.rim.color.set('#7f9bff'); diner.rim.intensity = 0.8 + 0.9 * dark; }
    }

    this.dance.visible = this.ball.visible = glitz > 0.01;
    if (glitz > 0.01) {
      const u = this.dance.material.uniforms;
      u.uT.value = T * (still ? 0.3 : 1);
      u.uA.value = glitz;
      this.ball.position.set(this.mid.x, lerp(5.2, 3.05, ease(glitz)), this.mid.z - 0.9);
      this.ball.rotation.y = T * (still ? 0.2 : 0.9);
      if (Math.random() < dt * 14) fx.emit({ x: this.mid.x + (Math.random() - 0.5) * 7, y: 1.4 + Math.random(), z: this.mid.z + (Math.random() - 0.5) * 3, up: 0.3, life: 0.8, size: 0.22, kind: STAR, color: PARTY });
    }
    if (this.cheer > 0.3 && Math.random() < dt * 9) { // bubbles out of the soda machine, gold over the tables
      const m = map.stations[map.station('soda')], t = map.tables[Math.floor(Math.random() * map.tables.length)];
      if (m) fx.emit({ x: m.x, y: 1.3, z: m.z, n: 2, spread: 0.2, up: 1.5, life: 1.1, size: 0.17, kind: BUBBLE, color: ['#ffb9c4', '#ffffff'] });
      fx.emit({ x: t.x, y: 1.9, z: t.z, spread: 0.7, vel: 0.2, up: -0.2, g: 0.6, life: 1.3, size: 0.17, kind: STAR, color: ['#ffd23f', '#fff1a8'] });
    }

    this.sea.visible = this.duck.visible = false;
    if (map.stands) return;
    // The sea licks at the door first, then rolls in, and is gone a second before the end.
    const { z0, z1 } = map.rooms.dining, wave = id === 'tide' ? Math.min(clamp((tw.max - tw.left) / 1.6), clamp(tw.left / 1.4)) : 0;
    this.sea.visible = id === 'tide' || soon === 'tide';
    if (this.sea.visible) {
      const u = this.sea.material.uniforms;
      u.uT.value = T * (still ? 0.4 : 1);
      u.uFront.value = id ? lerp(z1 - 0.2, z0 - 0.3, ease(wave)) : z1 - 0.15 - 0.3 * Math.max(0, Math.sin(tw.soon * 2.4));
      if (id && wave > 0.02 && Math.random() < dt * 16) fx.emit({ x: lerp(-6, 6, Math.random()), y: 0.2, z: Math.max(u.uFront.value, z0) + 0.2 + Math.random() * 0.4, n: 2, spread: 0.2, vel: 0.5, up: 1.1, g: 5, life: 0.5, size: 0.15, color: ['#ffffff', '#cfF6ff'], alpha: 0.9 });
    }

    const { duck } = s;
    this.duck.visible = !!duck && !this.view.quiet && !this.view.falling;
    if (this.duck.visible) {
      const beat = still ? 0 : Math.max(0, Math.sin(T * 1.3)) ** 8;
      this.duck.position.set(duck.x, this.lift(3, T), duck.z);
      this.duck.rotation.set(0, Math.sin(T * 0.7) * 0.5, 0);
      this.duck.scale.set(1.15 + beat * 0.12, 1.15 - beat * 0.14, 1.15 + beat * 0.12);
      if (Math.random() < dt * 1.1) fx.emit({ x: duck.x, y: 0.5, z: duck.z, spread: 0.16, up: 0.4, life: 0.7, size: 0.2, kind: STAR, color: '#fff1a8' });
    }
  }

  /** The visitors that walk and fly: raccoon and cupid. Called while the characters are drawn. */
  visitors(a, b, t, dt, { ent, label, chance, near, drawItem }) {
    const { view } = this, T = view.time, { fx } = view;
    if (b.raccoon) {
      const c = b.raccoon, p = a.raccoon?.id === c.id ? a.raccoon : c, o = ent(`n${c.id}`, () => this.puppet('raccoon', '#ffd9a0')), u = o.userData, turn = ((c.r - p.r + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      const x = lerp(p.x, c.x, t), z = lerp(p.z, c.z, t), born = clamp(u.age / 0.35), run = c.st === 'run';
      o.position.set(x, -0.5 * (1 - ease(born)), z);
      o.rotation.y = p.r + turn * t;
      u.phase += dt * (run ? 21 : 13);
      u.go = lerp(u.go || 0, c.mv ? 1 : 0, Math.min(1, dt * 12));
      u.pup.settle(dt, poseRaccoon(u.pup, { T, phase: u.phase, go: u.go, held: !!c.held, beg: c.st === 'beg' }));
      this.hover(o, c.id, T);
      if (c.held) drawItem(...c.held, x + Math.sin(o.rotation.y) * 0.34, 0.4 + o.position.y, z + Math.cos(o.rotation.y) * 0.34, o.rotation.y, false, 0.85);
      if (c.mv && chance(run ? 14 : 5)) fx.emit({ x, y: 0.07, z, vel: 0.3, up: 0.4, life: 0.4, size: 0.18, grow: 0.8, color: '#e9dcc6', alpha: 0.4 });
      const by = near({ x, z }, 1.5);
      if (by && (c.held || !run)) label(`n${c.id}`, c.held ? '[Space] Shoo! It drops that' : '[Space] Shoo!', x, 1.25, z, { cls: 'act', size: 0.95 });
      else if (c.st === 'beg') label(`n${c.id}`, 'Everybody looks at it', x, 1.25, z, { cls: 'good', size: 0.95 });
      else label(`n${c.id}`, c.held ? 'Raccoon with loot' : 'Raccoon', x, 1.25, z, { size: 0.9 });
    }

    if (b.twist?.id === 'ghost' && b.twist.soon <= 0) this.ghost(a, b, t, dt, { ent, label, chance });
    const tw = b.twist, c = tw?.id === 'cupid' && b.customers.find((q) => q.id === tw.who);
    if (c) {
      const o = ent('cupid', () => this.puppet('cupid', '#ffc4e0')), u = o.userData, soon = tw.soon > 0, max = TWISTS.cupid.soon;
      const inn = soon ? ease(clamp((max - tw.soon) / 1.4)) : 1, out = soon ? 0 : ease(clamp((tw.max - tw.left - 1) / 1.5)), side = c.x > 0 ? -1 : 1;
      const x = c.x + side * (1.15 + (1 - inn) * 7) + side * out * 6, y = 2.35 + (1 - inn) * 2.5 + out * 4 + Math.sin(T * 3) * 0.08, z = c.z + 0.5;
      o.visible = out < 1;
      o.position.set(x, y, z);
      o.rotation.y = out > 0.02 ? (side * Math.PI) / 2 : Math.atan2(c.x - x, c.z - z) * 0.55;
      u.pup.settle(dt, poseCupid(u.pup, { T, aim: soon ? clamp((max - tw.soon - 1.2) / 1.2) : 0 }));
      if (chance(6) && out < 0.6) fx.emit({ x, y: y - 0.1, z, spread: 0.2, up: -0.3, life: 0.8, size: 0.16, kind: GLOW, color: '#ff8fc4', alpha: 0.6 });
    }
  }

  /** The castle ghost drifts through walls and rises up in front of whoever it wants to scare. */
  ghost(a, b, t, dt, { ent, label, chance }) {
    const c = b.twist, p = a.twist?.x !== undefined ? a.twist : c, { fx, time: T } = this.view, o = ent('ghost', () => { const g = new THREE.Group(), m = new THREE.Mesh(this.ghostGeo, this.ghostMat); m.castShadow = true; g.add(m); g.userData = { body: m }; return g; }), u = o.userData;
    const victim = b.customers.find((q) => q.scared && Math.hypot(q.x - c.x, q.z - c.z) < 1.4), x = lerp(p.x, c.x, t), z = lerp(p.z, c.z, t), turn = ((c.r - p.r + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    u.boo = lerp(u.boo || 0, victim ? 1 : 0, Math.min(1, dt * 9));
    const age = Math.min(1, u.age / 0.8), gone = Math.min(1, c.left / 0.8), size = ease(age) * ease(Math.max(0, gone)) * (1.12 + 0.3 * u.boo);
    o.position.set(x, 0.32 + Math.sin(T * 2.3) * 0.1 + u.boo * 0.12, z);
    o.rotation.set(0.12 * (1 - u.boo) - 0.18 * u.boo, p.r + turn * t, Math.sin(T * 1.9) * 0.09);
    o.scale.set(size * (1 + 0.04 * Math.sin(T * 5.1)), size * (1 - 0.04 * Math.sin(T * 5.1)), size);
    if (chance(9)) fx.emit({ x, y: 0.35, z, spread: 0.3, vel: 0.2, up: -0.1, life: 1, size: 0.34, grow: 0.7, color: ['#e9dfff', '#bfffe6'], alpha: 0.45 });
    label('ghost', 'The castle ghost', x, 2.2, z, { cls: 'good', size: 0.92 });
  }

  puppet(kind, rim) {
    const g = new THREE.Group(), pup = new Puppet(this.kinds[kind], { rim });
    g.add(pup.mesh);
    g.userData = { pup, own: [pup], phase: 0 };
    return g;
  }

  /** Back to an ordinary night, at once. */
  reset() {
    this.dark = this.glitz = this.float = this.cheer = this.gloom = this.gold = 0;
    this.warm(false);
  }
}
