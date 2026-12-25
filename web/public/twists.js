// How the surprises look: darkness, disco lights, the tide, floating, and the visitors. The rules are in shared/twists.js.
import * as THREE from 'three';
import { HONK_EVERY, ROCKET_EVERY, TWISTS, paradeAt } from '../shared/twists.js';
import { S } from '../shared/util.js';
import { Puppet, carve, poseCupid, poseRaccoon } from './puppet.js';
import { BUBBLE, GLOW, STAR } from './fx.js';
import { disguise } from './wares.js';
import { ghostShape, kit } from './castle.js';
import { clownCar } from './fair.js';
import { eyes } from './butcher.js';
import { at as put, ball, tube } from './shapes.js';
import { uber } from './surfaces.js';

const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
/** Where a hat sits on each species, seen from the pivot of its head bone, and where the neck is, seen from the body. */
const CROWN = [[0, 0.52, 0.0], [0, 0.505, -0.01], [0, 0.70, -0.05], null, [0, 0.5, -0.02]], NECK = [[0, 0.44, 0], [0, 0.44, 0], [0, 0.35, 0], null, [0, 0.42, 0]];
/** Where glasses sit: height and distance in front of the head bone, and how wide the face is. */
const FACE = [[0.27, 0.36, 1.05], [0.29, 0.33, 0.95], [0.34, 0.37, 1.2], [0.27, 0.32, 1], [0.3, 0.36, 0.95]];
const PARTY = ['#ff4f9a', '#4fd6ff', '#ffd23f', '#8a6bff', '#5ce66e'];
/** The colours of the rockets, in this order, and how long they fly before they burst. */
const FIRE = ['#ff5a8a', '#ffc23a', '#4fc8ff', '#7dff8a', '#c48aff'], RISE = 0.36;

const FLOOR_VERT = 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const END = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

/** Eyes that have looked at the spiral for too long. Radius 1, looks to +z. */
function spiralEye() {
  const [add, done] = kit(), dome = (r) => 0.52 * Math.sqrt(Math.max(0, 1 - r * r));
  add(put(ball(1, 26, 18).scale(1, 1, 0.5), 0, 0, 0), '#fff6ff', 0.15, 0, 0.1);
  for (const s of [0, Math.PI]) add(tube(Array.from({ length: 22 }, (_, i) => { const r = 0.05 + (i / 21) * 0.86, a = s + r * 7.4; return [Math.cos(a) * r, Math.sin(a) * r, dome(r) - 0.02]; }), 0.095, { n: 60, sides: 6 }).scale(1, 1, 0.9), '#6b2fc0', 0.25, 0, 0.12);
  add(new THREE.TorusGeometry(0.97, 0.07, 7, 34), '#241019', 0.4);
  return done();
}

export class Party {
  constructor(view) {
    const { models, scene } = view;
    this.view = view;
    this.kinds = { raccoon: carve(models.raccoon), cupid: carve(models.cupid), inspector: carve(models.inspector) };
    this.light = { hemi: 1, key: 1, env: 1 };
    this.dark = this.glitz = this.float = this.cheer = this.gloom = this.gold = this.night = this.haze = 0;
    this.shots = []; // rockets on their way, and those that burst a moment ago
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
    // What the rockets throw on the ground. Of each one: x, z, seconds since it burst, and how far its rays are turned.
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: FLOOR_VERT,
      uniforms: { uAt: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 9, 0)) }, uCol: { value: [0, 1, 2].map(() => new THREE.Color()) }, uA: { value: 0 } },
      fragmentShader: `varying vec3 vW; uniform vec4 uAt[3]; uniform vec3 uCol[3]; uniform float uA;
        void main() {
          vec3 c = vec3(0.0);
          for (int i = 0; i < 3; i++) {
            float t = uAt[i].z;
            if (t < 0.0 || t > 2.5) continue;
            vec2 q = vW.xz - uAt[i].xy;
            float r = length(q), k = smoothstep(0.0, 0.14, t) * exp(-t * 2.3), far = 1.0 + 6.0 * (1.0 - exp(-t * 2.2));
            float ray = pow(0.5 + 0.5 * cos((atan(q.y, q.x) + uAt[i].w) * 14.0), 5.0) * smoothstep(far, far * 0.7, r) * smoothstep(far * 0.25, far * 0.65, r);
            c += uCol[i] * k * (0.34 * exp(-r * r * 0.03) + 0.62 * ray);
          }
          gl_FragColor = vec4(c * uA, 1.0);${END}
        }`,
    }));
    this.sky.position.y = 0.046;
    this.sky.renderOrder = 1;
    // The hypnotist's spiral grows out of the middle of the ring and turns slowly, one round in twelve seconds.
    this.whirl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexShader: FLOOR_VERT, uniforms: { uT: { value: 0 }, uA: { value: 0 }, uAt: { value: new THREE.Vector3(0, 0, 2) } },
      fragmentShader: `varying vec3 vW; uniform float uT, uA; uniform vec3 uAt;
        void main() {
          vec2 q = vW.xz - uAt.xy; float r = length(q) / uAt.z;
          if (r > uA) discard;
          float s = sin(atan(q.y, q.x) * 2.0 + 13.0 * sqrt(r + 0.02) - uT), w = 0.1 + 0.28 * smoothstep(0.35, 0.0, r);
          vec3 c = mix(vec3(0.17, 0.045, 0.42), vec3(0.93, 0.72, 1.0), smoothstep(-w, w, s));
          c = mix(c, vec3(1.0, 0.8, 0.35), smoothstep(0.09, 0.05, r));
          gl_FragColor = vec4(c, smoothstep(uA, uA - 0.07, r) * 0.9);${END}
        }`,
    }));
    this.whirl.position.y = 0.047;
    this.whirl.renderOrder = 1;
    this.ball = new THREE.Mesh(view.larder.thing('disco_ball').clone(), view.itemMat);
    this.ball.castShadow = true;
    this.duck = new THREE.Mesh(view.larder.thing('duck').clone(), view.itemMat);
    this.duck.castShadow = true;
    this.ghostGeo = ghostShape();
    this.ghostMat = Object.assign(uber({ rim: '#a98cff', rimPower: 1.1, ground: 0 }), { transparent: true, opacity: 0.9 });
    for (const o of [this.sea, this.dance, this.sky, this.whirl, this.ball, this.duck]) { o.visible = false; scene.add(o); }
  }
  /** Shown once while the game loads, so that their shaders are ready when they are needed. */
  warm(on) { for (const o of [this.sea, this.dance, this.sky, this.whirl, this.ball, this.duck]) o.visible = on; }

  /** Fit the sheets to the rooms of a new map. */
  setMap(map) {
    if (map.stands) return;
    const { dining: d, alley } = map.rooms, x1 = alley ? Math.max(d.x1, alley.x1) : d.x1;
    this.sea.scale.set(x1 - d.x0, 1, d.z1 - d.z0 + 0.7);
    this.sea.position.x = (x1 + d.x0) / 2;
    this.sea.position.z = (d.z0 + d.z1 + 0.7) / 2;
    this.dance.scale.set(d.x1 - d.x0, 1, d.z1 - d.z0);
    this.sky.scale.set(map.rim.x1 - map.rim.x0, 1, map.rim.z1 + 4.6);
    this.sky.position.x = (map.rim.x0 + map.rim.x1) / 2;
    this.sky.position.z = (map.rim.z1 - 4.6) / 2;
    this.dance.position.x = (d.x0 + d.x1) / 2;
    this.dance.position.z = (d.z0 + d.z1) / 2;
    this.mid = { x: map.tables[1].x, z: (d.z0 + d.z1) / 2 };
    this.dance.material.uniforms.uMid.value.set(this.mid.x, this.mid.z);
    const { x, z, r } = map.ring || { ...this.mid, r: 2 };
    this.whirl.position.set(x, 0.047, z);
    this.whirl.scale.set(2 * r, 1, 2 * r);
    this.whirl.material.uniforms.uAt.value.set(x, z, r);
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

  /** Somebody who cannot look away any more. on: right now. */
  entrance(u, sp, on, T, still) {
    if (on && !u.spiral) {
      const e = (this.stare ??= {})[sp] ??= eyes(u.pup.kind);
      u.spiral = [1, -1].map((s) => { const m = this.wear(u.pup, this.spiralGeo ??= spiralEye(), 'Head', [s * e.x, e.y, e.z - e.r * 0.2]); m.scale.setScalar(e.r * 1.14); m.castShadow = false; m.rotation.set(0, s * e.turn * 0.8, 0, 'YXZ'); return m; });
    }
    if (!u.spiral) return;
    if (on) u.pup.show('Eyes', 0);
    for (const [i, m] of u.spiral.entries()) { m.visible = on; m.rotation.z = still ? i : (i ? 1 : -1) * T * 1.6; }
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
    to('haze', id === 'trance' ? 1 : 0, 2.2);
    to('night', id === 'fireworks' ? 1 : soon === 'fireworks' ? 0.5 : 0, 3);
    const { dark, glitz, gloom, gold, night } = this, L = this.light, lit = flash * (still ? 0.25 : 1), fire = this.rockets(s, id === 'fireworks' ? tw.max - tw.left : -1, T, dt, still);
    L.hemi = (1 - 0.84 * dark) * (1 - 0.55 * glitz) * (1 - 0.5 * gloom) + lit * 1.1;
    L.key = (1 - 0.95 * dark) * (1 - 0.72 * glitz) * (1 - 0.74 * gloom) + lit * 0.9;
    L.env = (1 - 0.72 * dark) * (1 - 0.4 * glitz) * (1 - 0.25 * night);
    if (night > 0.01) { L.hemi *= 1 - 0.4 * night + 0.45 * fire; L.key *= 1 - 0.62 * night + 0.3 * fire; }

    const { haze } = this;
    this.whirl.visible = haze > 0.01;
    if (this.whirl.visible) { // half as bright, and violet. Nothing blinks
      const u = this.whirl.material.uniforms, { x, z, r } = { x: u.uAt.value.x, z: u.uAt.value.y, r: u.uAt.value.z };
      L.hemi *= 1 - 0.36 * haze;
      L.key *= 1 - 0.42 * haze;
      u.uA.value = ease(haze) * 1.02;
      u.uT.value = still ? 0 : T * 1.05;
      if (!this.view.drain) { diner.siren = true; diner.rim.color.set('#b07bff'); diner.rim.intensity = 0.8 + 1.4 * haze; }
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r;
      if (haze > 0.5 && Math.random() < dt * (still ? 2 : 7)) fx.emit({ x: x + Math.cos(a) * d, y: 0.15, z: z + Math.sin(a) * d, up: 0.75, vel: 0.08, drag: 0.2, life: 1.9, size: 0.2, kind: STAR, color: ['#d9b8ff', '#ffe9a0', '#ff9ad5'], alpha: 0.85 });
    }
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
    this.parade(id === 'parade' && !this.view.quiet && !this.view.falling ? paradeAt(map, tw) : null, tw, T, dt, still);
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

  /**
   * A rocket every ROCKET_EVERY seconds, in step with its sound. Everything about it follows from its number, so that all screens
   * show the same sky. `since`: seconds since the first one, -1 when there are none. Returns how bright it is right now.
   */
  rockets(s, since, T, dt, still) {
    const { fx, diner, map, quiet, falling } = this.view, n = since < 0 ? -1 : Math.floor(since / ROCKET_EVERY), any = (k) => Math.abs(Math.sin((n + 1) * 78.23 + k * 37.7) * 4375.85) % 1;
    if (n >= 0 && this.shots.at(-1)?.n !== n) this.shots.push({ n, at: T, x: lerp(map.rim.x0 + 1.4, map.rim.x1 - 1.4, (n * 0.618 + 0.35) % 1), y: 3.0 + any(1) * 0.9, z: -1.9 + any(2) * 1.7, c: FIRE[n % FIRE.length], turn: any(3) * 6.28, burst: false });
    this.shots = this.shots.filter((o) => T - o.at < RISE + 2.5).slice(-3);
    this.sky.visible = this.shots.length > 0;
    let best = 0;
    this.shots.forEach((o, i) => {
      const age = T - o.at - RISE, u = this.sky.material.uniforms, { x, y, z, c } = o;
      u.uAt.value[i].set(x, z, age, o.turn);
      u.uCol.value[i].set(c);
      if (age < 0) { // a streak of sparks from behind the tents
        const k = 1 - (age / RISE) ** 2;
        if (!quiet && !falling) fx.emit({ x: x + (1 - k) * 0.5, y: lerp(0.4, y, k), z: lerp(-5.6, z, k), n: 2, spread: 0.05, up: -0.7, life: 0.4, size: 0.16, kind: GLOW, color: ['#ffe2a0', c] });
        return;
      }
      if (!o.burst) {
        o.burst = true;
        if (!quiet && !falling) {
          for (const [h, m] of [[-0.8, 6], [-0.35, 11], [0.15, 12], [0.6, 9], [0.93, 4]]) fx.emit({ x, y, z, n: still ? m >> 1 : m, vel: 5.2 * Math.sqrt(1 - h * h), up: 4.8 * h, drag: 2.7, g: 1, life: 1.15, size: 0.34, grow: -0.55, kind: GLOW, color: [c, c, '#fff4d0'] });
          fx.emit({ n: 1, x, y, z, kind: GLOW, size: 2.4, life: 0.22, color: c, alpha: still ? 0.3 : 0.7 });
          fx.emit({ x, y, z, n: still ? 3 : 8, spread: 0.4, vel: 1.7, up: 0.9, drag: 1.1, g: 1.5, life: 2.1, size: 0.14, kind: STAR, color: [c, '#fff1a8'] });
          const fans = s.customers.filter((q) => q.st === S.SEATED && !q.on), fan = fans[o.n % (fans.length || 1)];
          if (fan) this.view.event({ t: 'p', x: fan.x, y: 2.0, z: fan.z, text: o.n % 2 ? 'AAAH!' : 'OOOH!', c });
        }
      }
      const k = clamp(age / 0.14) * Math.exp(-age * 2.3);
      if (k > best) { best = k; if (!this.view.drain) { diner.siren = true; diner.rim.color.set(c); diner.rim.intensity = 0.8 + (still ? 0.8 : 2.4) * k; } }
    });
    for (let i = this.shots.length; i < 3; i++) this.sky.material.uniforms.uAt.value[i].z = 9;
    this.sky.material.uniforms.uA.value = still ? 0.45 : 1;
    return best * (still ? 0.3 : 1);
  }

  /** The clowns drive by. `at`: where the car is right now, null while there is none. */
  parade(at, tw, T, dt, still) {
    if (!at) { if (this.clowns) this.clowns.visible = false; return; }
    const { fx, itemMat, scene } = this.view, w = still ? 0.3 : 1;
    if (!this.clowns) {
      const g = this.clowns = new THREE.Group(), { car, wheels, at: x, gangs } = clownCar(), put = (geo, dx = 0, y = 0) => { const m = new THREE.Mesh(geo, itemMat); m.position.set(dx, y, 0); m.castShadow = true; g.add(m); return m; };
      Object.assign(g.userData, { car: put(car), wheels: wheels.map((q, i) => put(q, x[i], 0.175)), gangs: gangs.map((q) => put(q)) });
      g.scale.setScalar(1.1);
      g.visible = false;
      scene.add(g);
    }
    const g = this.clowns, { car, wheels, gangs } = g.userData, x = g.visible ? lerp(g.position.x, at.x, 1 - Math.exp(-dt * 14)) : at.x, hop = Math.abs(Math.sin(T * 7.4)) * w;
    for (const q of wheels) q.rotation.z -= (x - g.position.x) / 0.2;
    g.visible = true;
    g.position.set(x, 0.045 * hop, at.z);
    g.rotation.set(0, 0.06 * Math.sin(T * 1.7), 0.035 * Math.sin(T * 7.4) * w);
    car.scale.set(1 + 0.03 * hop, 1 - 0.05 * hop, 1 + 0.03 * hop);
    gangs.forEach((q, i) => { const a = T * (6.1 + i * 0.9) + i * 2.1; q.position.y = (0.05 + 0.05 * Math.sin(a)) * w; q.rotation.set(0.05 * Math.sin(a * 0.7) * w, 0, 0.06 * Math.sin(a * 0.5 + i) * w); });
    if (Math.random() < dt * 16) fx.emit({ x: x - 0.4 + Math.random() * 0.8, y: 1.9, z: at.z, vel: 1.1, up: 1.6, g: 3.4, drag: 0.8, life: 1.3, size: 0.17, kind: STAR, color: PARTY });
    if (Math.random() < dt * 7) fx.emit({ x: x - 1.0, y: 0.25, z: at.z, vel: 0.2, up: 0.5, life: 0.8, size: 0.26, grow: 1, color: ['#ffffff', '#ffd1e6'], alpha: 0.6 });
    const n = Math.floor((tw.max - tw.left) / HONK_EVERY);
    if (n !== this.honks) { this.honks = n; if (n % 2 === 0) this.view.event({ t: 'p', x: x + 0.6, y: 2.0, z: at.z - 0.3, text: n % 4 ? 'HONK!' : 'HONK HONK!', c: '#ffd23f' }); }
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
    this.dark = this.glitz = this.float = this.cheer = this.gloom = this.gold = this.night = this.haze = 0;
    this.shots = [];
    if (this.clowns) this.clowns.visible = false;
    this.warm(false);
  }
}
