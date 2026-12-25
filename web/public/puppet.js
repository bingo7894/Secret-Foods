// Toy puppets: every character is one skinned mesh whose parts sit stiff on their own bone, posed in code.
// Models come from ../assets/blender/cast. They look along +z, their right hand is at -x and arms hang down at rest,
// so turning an arm by -90 degrees about x points it forward.
import * as THREE from 'three';
import { LEG, merge, paint, uber } from './surfaces.js';

/** Characters are drawn larger than their collision size: big heads and hands read better from the play camera. */
export const BODY_SCALE = 1.2;
const HIDDEN = new Set(['KO', 'Open', 'Mop', 'Sheath', 'Phone', 'Case']); // only shown by some poses
const FULL = Math.PI / 2;
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

/** Tie a whole geometry to one bone. */
export function rigid(g, id) {
  const n = g.attributes.position.count;
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 ? 0 : id)), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 ? 0 : 255)), 4, true));
  return g;
}

/** Turn a loaded character into what all its puppets share. `skip` names parts this variant does not have. */
export function carve(root, { skip = [], recolor } = {}) {
  const bones = [], geo = [], at = new Map();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.name || o.isMesh || skip.includes(o.name)) return;
    const p = o.getWorldPosition(new THREE.Vector3()), id = bones.length;
    at.set(o, id);
    bones.push({ name: o.name, up: at.get(o.parent) ?? -1, p });
    for (const m of o.children) {
      if (!m.isMesh) continue;
      const g = rigid(paint(m, m.matrixWorld, recolor), id);
      if (/^Leg/.test(o.name)) { const { array } = g.attributes.aMat; for (let i = 3; i < array.length; i += 4) array[i] += LEG; }
      geo.push(g);
    }
  });
  return { bones, geo: merge(geo), inverse: bones.map((b) => new THREE.Matrix4().makeTranslation(-b.p.x, -b.p.y, -b.p.z)) };
}

const N = 7; // per bone: turn x y z, move x y z, size

export class Puppet {
  constructor(kind, { rim = '#ffd9a0', rimPower = 0.8, scale = 1 } = {}) {
    this.kind = kind;
    this.bones = kind.bones.map((b) => {
      const o = new THREE.Bone(), up = kind.bones[b.up];
      o.position.copy(b.p);
      if (up) o.position.sub(up.p);
      o.userData.rest = o.position.clone();
      return o;
    });
    kind.bones.forEach((b, i) => { if (b.up >= 0) this.bones[b.up].add(this.bones[i]); });
    this.index = Object.fromEntries(kind.bones.map((b, i) => [b.name, i * N]));
    this.skeleton = new THREE.Skeleton(this.bones, kind.inverse);
    this.mesh = new THREE.SkinnedMesh(kind.geo, uber({ rim, rimPower, ground: 0.45 }));
    this.mesh.add(this.bones[0]);
    this.mesh.bind(this.skeleton, new THREE.Matrix4());
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.size = BODY_SCALE * scale;
    this.want = new Float32Array(this.bones.length * N);
    this.now = new Float32Array(this.bones.length * N);
    this.seed = Math.random() * 10;
    this.extra = []; // geometries that nobody else uses, see butcher.js
    this.rest();
    this.now.set(this.want);
    this.settle(1);
  }
  get flash() { return this.mesh.material.userData.u.uFlash.value; }
  /** Something more on the same bones, made for the rest position and tied to them with rigid(). It shares the skin's material unless it brings its own. */
  wear(geo, mat = this.mesh.material) {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.bind(this.skeleton, new THREE.Matrix4());
    m.frustumCulled = false;
    this.mesh.add(m);
    return m;
  }
  dispose() { this.skeleton.dispose(); this.mesh.material.dispose(); for (const g of this.extra) g.dispose(); }

  /** Start a pose from the rest position. The calls below add to it. */
  rest() {
    this.want.fill(0);
    this.lids = 0; // 1: the eyes are shut
    this.kind.bones.forEach((b, i) => { this.want[i * N + 6] = HIDDEN.has(b.name) ? 0 : 1; });
    this.squash = 0;
  }
  turn(name, x = 0, y = 0, z = 0) {
    const i = this.index[name];
    if (i === undefined) return;
    this.want[i] += x;
    this.want[i + 1] += y;
    this.want[i + 2] += z;
  }
  move(name, x = 0, y = 0, z = 0) {
    const i = this.index[name];
    if (i === undefined) return;
    this.want[i + 3] += x;
    this.want[i + 4] += y;
    this.want[i + 5] += z;
  }
  /** Turned exactly like this, whatever the pose wanted before. */
  hold(name, x = 0, y = 0, z = 0) { const i = this.index[name]; if (i !== undefined) this.want.set([x, y, z], i); }
  show(name, size = 1) { const i = this.index[name]; if (i !== undefined) this.want[i + 6] = size; }
  /** Both arms or both legs, mirrored: `out` swings them away from the body. */
  arms(x, out = 0) { this.turn('ArmL', x, 0, out); this.turn('ArmR', x, 0, -out); }
  legs(x, out = 0) { this.turn('LegL', x, 0, out); this.turn('LegR', x, 0, -out); this.turn('LegL2', x, 0, out); this.turn('LegR2', x, 0, -out); }
  /** 1 = furious, -1 = worried. */
  brows(mood) {
    this.turn('BrowL', 0, 0, mood * 0.45);
    this.turn('BrowR', 0, 0, -mood * 0.45);
    for (const b of ['BrowL', 'BrowR']) this.move(b, 0, mood > 0 ? -0.025 * mood : -0.05 * mood, 0);
  }
  dizzy() { this.show('KO'); this.show('Eyes', 0); this.show('Open'); }

  /** Walk, trot or waddle. `go` 0 to 1, `step` is how far the legs reach. */
  walk(phase, go, step = 0.85, roll = 0.07) {
    if (go < 0.01) return;
    const s = Math.sin(phase), c = Math.cos(phase);
    this.turn('LegL', s * step * go);
    this.turn('LegR', -s * step * go);
    this.turn('LegL2', Math.sin(phase + 2) * step * go);
    this.turn('LegR2', -Math.sin(phase + 2) * step * go);
    this.move('LegL', 0, Math.max(0, c) * 0.05 * go, s * 0.03 * go);
    this.move('LegR', 0, Math.max(0, -c) * 0.05 * go, -s * 0.03 * go);
    this.move('Body', 0, Math.abs(c) * 0.045 * go, 0);
    this.turn('Body', 0, -s * 0.12 * go, c * roll * go);
    this.turn('Head', 0, s * 0.08 * go, -c * roll * 0.7 * go);
    this.turn('Top', 0, 0, -c * 0.03 * go);
  }

  /** Glide towards the pose. `rate`: how quickly, per second. */
  settle(dt, rate = 20) {
    const k = dt >= 1 ? 1 : 1 - Math.exp(-dt * rate), q = dt >= 1 ? 1 : 1 - Math.exp(-dt * 45), { now, want } = this;
    const t = performance.now() / 1000 + this.seed, blink = t % 3.4 < 0.11 ? 0.12 : 1;
    this.bones.forEach((b, i) => {
      const a = i * N, { rest } = b.userData;
      for (let j = 0; j < 6; j++) now[a + j] += (want[a + j] - now[a + j]) * k;
      now[a + 6] += (want[a + 6] - now[a + 6]) * q;
      b.rotation.set(now[a], now[a + 1], now[a + 2]);
      b.position.set(rest.x + now[a + 3], rest.y + now[a + 4], rest.z + now[a + 5]);
      const s = Math.max(now[a + 6], 1e-4);
      b.scale.set(s, i * N === this.index.Eyes ? s * Math.min(blink, 1 - 0.87 * this.lids) : s, s);
    });
    this.flat = (this.flat || 0) + (this.squash - (this.flat || 0)) * q;
    this.mesh.scale.set(this.size * (1 + this.flat * 0.55), this.size * (1 - this.flat), this.size * (1 + this.flat * 0.55));
  }
}

// ------------------------------------------------------------------ chefs
/**
 * o: phase, go (0..1 walking), T (seconds), held (has something in hand), drag, push (the cart), charge 0..1, work (at the board),
 * hook: { cut 0..1, pull 0..1, turn (which pull it is), beat 0..1 (how far that one is) } while they gut somebody, see butcher.js,
 * lever: { t: seconds since they pulled it, done } at a ride, see rides.js,
 * act: { k: 'strike' | 'mop' | 'toss' | 'catch' | 'snooze' | 'clang' | 'serve', t: seconds since }, down 0..1, happy, sad,
 * aim 0..1 (about to throw), daze (seconds left with stars around the head)
 */
export function poseChef(p, o) {
  const { T, go } = o, act = o.act && o.act.t < 0.5 ? o.act : null;
  p.rest();
  const knife = !o.held && !o.drag && !o.push;
  p.show('Knife', knife ? 1 : 0);
  p.show('Sheath', knife ? 0 : 1);
  p.walk(o.phase, go);
  p.turn('Body', go * (o.drag ? 0.3 : 0.14));
  p.turn('Head', -go * 0.08);
  p.move('Body', 0, Math.sin(T * 2.6 + p.seed) * 0.006, 0);
  const swing = Math.sin(o.phase) * go;
  let rate = 20;

  if (o.down > 0.01) { // knocked over, legs in the air
    p.dizzy();
    p.arms(-0.4 + Math.sin(T * 9) * 0.3, 1.5);
    p.legs(-0.7, 0.2);
    p.turn('LegL', Math.sin(T * 14) * 0.4);
    p.turn('LegR', -Math.sin(T * 14) * 0.4);
  } else if (o.daze > 0) { // something hit them on the head: reels on the spot, whatever they carry stays in their hands
    p.dizzy();
    if (o.held) p.arms(-1.38, -0.22);
    else if (o.drag) p.arms(0.95, 0.05);
    else p.arms(-0.2, 0.7 + Math.sin(T * 8) * 0.25);
    p.turn('Body', Math.sin(T * 6) * 0.1, 0, Math.cos(T * 6) * 0.17);
    p.turn('Head', Math.cos(T * 6) * 0.24, 0, Math.sin(T * 6) * 0.3);
    p.squash = Math.max(0, o.daze - 0.75) * 0.9;
    rate = 30;
  } else if (o.happy) {
    const hop = Math.abs(Math.sin(T * 6 + p.seed));
    p.move('Body', 0, hop * 0.16, 0);
    p.arms(-2.7 + Math.sin(T * 12) * 0.25, 0.35);
    p.turn('Knife', -1.2);
    p.show('Open', 1);
    p.turn('Body', 0, Math.sin(T * 3) * 0.25);
    p.squash = (1 - hop) * 0.07;
  } else if (o.sad) {
    p.turn('Head', 0.45 + Math.sin(T * 2) * 0.04, Math.sin(T * 1.7) * 0.2);
    p.brows(-1);
    p.arms(0.1, 0.05);
  } else if (act?.k === 'mop') {
    const w = Math.sin(act.t * 26);
    p.show('Mop');
    p.show('Knife', 0);
    p.show('Sheath');
    p.turn('ArmR', -0.95, 0, 0.35);
    p.turn('ArmL', -1.05, 0, -0.35);
    p.turn('Body', 0.28, w * 0.45);
    p.turn('Head', 0.1, -w * 0.3);
    rate = 34;
  } else if (act?.k === 'toss') {
    const k = clamp(act.t / 0.13);
    p.arms(lerp(-2.5, -0.9, ease(k)), 0.1);
    p.turn('Body', lerp(-0.25, 0.4, k));
    rate = 45;
  } else if (act?.k === 'catch') { // hop, got it
    const k = Math.sin(clamp(act.t / 0.42) * Math.PI);
    p.arms(-1.38 - k * 0.9, -0.22);
    p.move('Body', 0, k * 0.13, 0);
    p.turn('Head', -k * 0.2);
    p.brows(-k);
    p.show('Open', k > 0.2 ? 1 : 0);
    p.squash = -k * 0.05;
    rate = 40;
  } else if (o.aim > 0.08) { // leaning back, both hands beside the ear
    const c = ease(clamp(o.aim * 2.2)), shake = o.aim >= 1 ? Math.sin(T * 50) * 0.03 : 0;
    p.turn('ArmR', lerp(-1.38, -2.75, c) + shake, 0, 0.35 * c);
    p.turn('ArmL', lerp(-1.38, -1.9, c), 0, -0.55 * c);
    p.turn('Body', -0.2 * c + go * 0.1, 0.45 * c + shake * 0.4);
    p.turn('Head', 0.12 * c, -0.42 * c);
    p.turn('LegL', -0.35 * c);
    p.turn('LegR', 0.35 * c);
    p.brows(0.6 * c);
    p.squash = o.aim >= 1 ? 0.03 + shake * 0.4 : 0.04 * c;
    rate = 26;
  } else if (act && !['toss', 'catch'].includes(act.k) && act.t < (act.k === 'clang' ? 0.5 : 0.36)) { // the blow: down fast, stay there a moment
    const k = ease(clamp(act.t / 0.085)), back = act.k === 'clang' ? Math.sin(clamp((act.t - 0.09) / 0.4) * Math.PI) : 0;
    p.turn('ArmR', lerp(-2.8, -0.72, k) - back * 1.3, 0, lerp(-0.3, 0.3, k));
    p.turn('ArmL', lerp(-0.9, 0.7, k), 0, 0.4);
    p.turn('Knife', 0.1, 0, FULL); // flat side first
    p.show('Knife', 1.65 - clamp((act.t - 0.2) / 0.16) * 0.65);
    p.turn('Body', lerp(-0.15, 0.42, k) - back * 0.4, lerp(-0.6, 0.55, k));
    p.turn('Head', -0.15, lerp(0.5, -0.35, k));
    p.turn('LegL', -0.55 * k);
    p.turn('LegR', 0.5 * k);
    p.brows(1);
    p.show('Open');
    p.squash = Math.sin(clamp(act.t / 0.3) * Math.PI) * 0.12;
    rate = 75;
  } else if (o.charge > 0) { // winding up: the blade goes up beside the hat and grows, so it reads from every side
    const c = ease(clamp(o.charge * 1.15)), full = o.charge >= 1, shake = full ? Math.sin(T * 58) * 0.035 : 0;
    p.turn('ArmR', lerp(-0.5, -2.7, c) + shake, 0, -0.75 * c);
    p.move('ArmR', -0.04 * c, 0.12 * c, 0);
    p.turn('Knife', lerp(-0.6, 1.45, c), 0, 0.75 * c);
    p.show('Knife', 1 + 0.65 * c);
    p.turn('ArmL', -1.15 * c, 0, 0.35 * c);
    p.turn('Body', -0.14 * c, -0.6 * c + shake * 0.4);
    p.turn('Head', 0.12 * c, 0.52 * c);
    p.turn('LegL', -0.35 * c);
    p.turn('LegR', 0.4 * c);
    p.move('Body', 0, -0.02 * c, -0.03 * c);
    p.brows(c);
    p.squash = full ? 0.03 + shake * 0.4 : 0.05 * c;
    rate = 30;
  } else if (o.hook) { // stands beside somebody on a hook: the pointed knife goes in at the chest and all the way down, then out it comes, hand over hand
    const { cut, pull, turn, beat } = o.hook;
    p.show('Knife', 0);
    p.show('Sheath');
    p.brows(1);
    if (pull <= 0) {
      const saw = Math.sin(T * 40) * 0.09;
      p.turn('ArmR', lerp(-2.25, -1.05, cut) + saw, 0, 0.55);
      p.turn('ArmL', -1.55, 0, -0.35);
      p.turn('Body', 0.1 + cut * 0.2, 0.12);
      p.turn('Head', 0.05 + cut * 0.16, -0.1, saw * 0.4);
      p.show('Open', 0.55);
      rate = 34;
    } else {
      const k = ease(clamp(beat * 1.5)), hands = turn % 2 ? ['ArmL', 'ArmR', -1] : ['ArmR', 'ArmL', 1], [a, b, s] = hands;
      p.turn(a, lerp(-1.75, -0.75, k), 0, s * 0.75); // this one pulls
      p.turn(b, lerp(-0.75, -1.75, k) - Math.sin(k * Math.PI) * 0.5, 0, s * -0.75); // that one reaches for the next piece
      p.turn('Body', lerp(0.2, -0.16, k), s * lerp(-0.3, 0.3, k));
      p.turn('Head', lerp(0.05, 0.16, k), -s * lerp(-0.3, 0.3, k) * 0.8, Math.sin(T * 21) * 0.04);
      p.turn('LegL', -0.3);
      p.turn('LegR', 0.35);
      p.show('Open', 0.7 + 0.5 * k); // enjoys this far too much
      p.squash = Math.sin(k * Math.PI) * 0.05;
      rate = 46;
    }
  } else if (o.lever) { // down with it! Then they watch, and enjoy this far too much
    const k = ease(clamp(o.lever.t / 0.18)), joy = ease(clamp((o.lever.t - 0.45) * 2.5)), w = Math.sin(T * 15);
    p.show('Knife', 0);
    p.show('Sheath');
    p.turn('ArmR', lerp(-2.45, -0.95, k), 0, lerp(-0.1, 0.35, k));
    p.turn('ArmL', lerp(-0.4, -2.55 + w * 0.22, joy), 0, 0.3 + joy * 0.25);
    p.turn('Body', lerp(-0.12, 0.34, k) * (1 - joy) - 0.1 * joy, 0, w * 0.035 * joy);
    p.turn('Head', -0.2 * joy + w * 0.05 * joy, 0, w * 0.06 * joy);
    p.show('Open', 0.5 + joy * 0.8);
    p.brows(1);
    p.squash = Math.abs(w) * 0.03 * joy;
    rate = o.lever.t < 0.3 ? 40 : 24;
  } else if (o.work) { // chopping, one stroke per beat of the sound
    const w = Math.abs(Math.sin(T * 14.28));
    p.turn('ArmR', -0.95 - w * 0.95, 0, 0.12);
    p.turn('Knife', 0.75 - w * 0.6);
    p.turn('ArmL', -1.0, 0, -0.3);
    p.turn('Body', 0.2 - w * 0.05);
    p.turn('Head', 0.28);
    p.move('Head', 0, w * 0.012, 0);
    p.brows(0.35);
    rate = 45;
  } else if (o.drag) { // both hands behind the back, leaning into it
    p.arms(0.95 + swing * 0.08, 0.05);
    p.turn('Body', 0.14, Math.sin(o.phase) * 0.06);
    p.brows(0.5);
  } else if (o.push) { // both hands on the handle of the cart
    p.arms(-1.12 + swing * 0.05, 0.08);
    p.turn('Body', 0.1 + go * 0.08);
  } else if (o.held) {
    p.arms(-1.38 + Math.abs(swing) * 0.06, -0.22);
  } else {
    p.turn('ArmL', -swing * 0.75, 0, 0.2);
    p.turn('ArmR', swing * 0.5 - 0.12, 0, -0.2);
    p.turn('Knife', 0.35);
    if (go < 0.1) p.turn('Head', 0, Math.sin(T * 0.7 + p.seed) * 0.16 * (1 - go));
  }
  return rate;
}

// ------------------------------------------------------------------ guests
const GAIT = [[0.7, 0.13], [0.95, 0.05], [0.5, 0.06], null, [0.85, 0.1]]; // boars waddle, deer trot, octo-folk ripple, the chicken is late for something
/**
 * o: sp, phase, go, T, pose: 'sit' | 'eat' | 'pee' | 'wash' | 'smoke' | 'look' | 'shock' | 'panic' | 'stun' | 'happy' | 'walk',
 * hurry 0..1 (patience running out), huh 0..1 (has noticed something), urge (has to go, but somebody is in there),
 * phone: 1 talks business, 2 calls the police
 */
export function poseGuest(p, o) {
  const rate = guestPose(p, o);
  if (o.sp === 4) boss(p, o);
  return o.phone ? 24 : rate;
}
function guestPose(p, o) {
  const { T, go, sp, pose } = o, [step, roll] = GAIT[sp] || GAIT[0], t = T + p.seed * 3;
  p.rest();
  p.walk(o.phase, go, pose === 'panic' ? 1.1 : pose === 'blank' ? step * 0.55 : step, roll);
  p.turn('Body', go * 0.09);
  p.move('Body', 0, Math.sin(t * 2.2) * 0.006, 0);
  if (sp === 2) for (const [i, n] of ['LegL', 'LegR2', 'LegR', 'LegL2'].entries()) p.turn(n, Math.sin(t * 2.6 + i * 1.6) * 0.12, 0, Math.cos(t * 2.6 + i * 1.6) * 0.08); // tentacles never rest
  if (sp === 1) p.turn('Head', 0, Math.sin(t * 1.3) * 0.12);
  if (sp === 4) { // looks around in jerks and nods with every step
    p.turn('Head', Math.sin(o.phase * 2) * 0.12 * go, Math.round(Math.sin(t * 1.9) * 1.6) * 0.15);
    p.move('Head', 0, 0, Math.sin(o.phase * 2) * 0.03 * go);
  }
  const swing = Math.sin(o.phase) * go;
  let rate = 16;

  switch (pose) {
    case 'sit': {
      const tap = o.hurry > 0.55 ? Math.abs(Math.sin(t * 9)) : 0;
      sit(p, sp);
      p.turn('ArmL', -1.05, 0, -0.12);
      p.turn('ArmR', -1.05 - tap * 0.3, 0, 0.12); // drums on the table when it takes too long
      p.turn('Head', 0.02 - tap * 0.03, Math.sin(t * 0.8) * 0.2, Math.sin(t * 1.1) * 0.05);
      p.brows(o.hurry > 0.55 ? (o.hurry - 0.4) * 1.5 : -0.2);
      if (o.urge) { // knees together, bobbing up and down
        const w = Math.sin(T * 13);
        p.turn('ArmL', 0.45, 0, -0.42);
        p.turn('ArmR', 0.45 + tap * 0.3, 0, 0.42);
        p.legs(Math.abs(w) * 0.12, -0.24);
        p.turn('LegL', w * 0.16);
        p.turn('LegR', -w * 0.16);
        p.turn('Body', 0.12, 0, w * 0.07);
        p.move('Body', 0, Math.abs(w) * 0.035, 0);
        p.brows(-1.3);
        return 30;
      }
      if (o.no) { // not what they ordered
        p.turn('Head', 0, Math.sin(T * 19) * 0.55);
        p.turn('ArmR', -0.9, 0, 0.2);
        p.brows(0.9);
        return 28;
      }
      break;
    }
    case 'eat': {
      const w = Math.sin(t * 9), bite = Math.max(0, w);
      sit(p, sp);
      p.turn('ArmR', -1.15 - bite * 1.1, 0, 0.3);
      p.turn('ArmL', -1.15 - Math.max(0, -w) * 1.1, 0, -0.3);
      p.turn('Head', 0.12 - Math.abs(w) * 0.1, 0, w * 0.06);
      p.show('Open', Math.abs(w) > 0.55 ? 1 : 0);
      p.squash = Math.abs(w) * 0.025;
      break;
    }
    case 'dance':
      if (o.seated) sit(p, sp);
      groove(p, T, o.seated);
      return 24;
    case 'howl': // chin up, arms out, a deep breath
      sit(p, sp);
      p.arms(-0.6, 0.9);
      p.turn('Head', -0.55 + Math.sin(T * 30) * 0.03);
      p.turn('Body', -0.12);
      p.show('Open', 1.35);
      p.show('Eyes', 0.6);
      p.squash = -0.06;
      return 18;
    case 'pee': // back to the room, legs apart, whistles at the ceiling
      p.arms(-0.62, -0.5);
      p.legs(0, 0.17);
      p.turn('Body', -0.05, 0, Math.sin(t * 1.9) * 0.035);
      p.turn('Head', -0.2 + Math.sin(t * 3.8) * 0.03, Math.sin(t * 1.9) * 0.24, Math.sin(t * 1.9) * 0.12);
      p.turn('Top', 0, 0, Math.sin(t * 3.8) * 0.03);
      p.brows(-0.6);
      break;
    case 'wash': { // bent over the sink: both hands full of water, up to the face, and down again
      const c = Math.sin(t * 3.1), up = clamp(c * 2.2 + 0.7), rub = up * Math.sin(T * 24) * 0.12;
      p.turn('ArmL', lerp(-1.0, -2.15, up) + rub, 0, -0.42);
      p.turn('ArmR', lerp(-1.0, -2.15, up) - rub, 0, 0.42);
      p.turn('Body', 0.26 - up * 0.06);
      p.turn('Head', 0.2 + up * 0.12, rub * 0.4);
      p.show('Eyes', up > 0.4 ? 0.12 : 1);
      p.brows(-0.3);
      p.squash = up * 0.02;
      rate = 20;
      break;
    }
    case 'smoke': { // a break outside: leans back, one hand up now and then
      const up = clamp(Math.sin(t * 1.2) * 2.4 - 0.6);
      p.turn('ArmR', -0.3 - up * 1.75, 0, 0.35 * up - 0.15);
      p.turn('ArmL', 0.25, 0, 0.35);
      p.turn('Body', -0.07, Math.sin(t * 0.7) * 0.15);
      p.turn('Head', -0.12 * (1 - up), Math.sin(t * 0.9) * 0.25);
      p.brows(-0.4);
      break;
    }
    case 'look': // hand above the eyes
      p.turn('ArmR', -2.25, 0, 0.35);
      p.turn('ArmL', 0, 0, 0.3);
      p.turn('Head', 0.05, Math.sin(t * 3) * 0.2);
      p.brows(-0.8);
      break;
    case 'cover': // hands over the eyes until the thunder is gone
      if (o.seated) sit(p, sp);
      p.arms(-2.32 + Math.sin(T * 34) * 0.03, -0.42);
      p.turn('Head', 0.3, 0, Math.sin(T * 30) * 0.03);
      p.turn('Body', 0.16);
      p.show('Eyes', 0.12);
      p.show('Open', 0.7);
      p.squash = 0.07 + Math.sin(T * 34) * 0.006;
      rate = 30;
      break;
    case 'gaze': // nobody has eyes for anything else
      if (o.seated) sit(p, sp);
      p.turn('ArmR', o.seated ? -1.05 : -2.5 + Math.sin(t * 2.1) * 0.12, 0, o.seated ? 0.12 : 0.25); // over there!
      p.turn('ArmL', o.seated ? -1.05 : -0.2, 0, o.seated ? -0.12 : 0.3);
      p.turn('Body', -0.1);
      p.turn('Head', -0.42, Math.sin(t * 0.9) * 0.3, Math.sin(t * 1.3) * 0.06);
      p.show('Eyes', 1.15);
      p.show('Open', 0.75);
      p.brows(-1.3);
      break;
    case 'stare': { // clowns! They cannot look away, and every now and then somebody points
      if (o.seated) sit(p, sp);
      const there = Math.max(0, Math.sin(t * 0.9 + 1)) ** 0.5, shiver = Math.sin(T * 31) * 0.03;
      p.turn('ArmR', o.seated ? -1.05 - 0.5 * there : -0.3 - 1.35 * there, 0, 0.18);
      p.turn('ArmL', o.seated ? -1.05 : -0.25, 0, -0.15);
      p.turn('Body', 0.08);
      p.turn('Head', -0.06, Math.sin(t * 0.7) * 0.08, shiver);
      p.show('Eyes', 1.22);
      p.show('Open', 1.15);
      p.brows(-1.7);
      break;
    }
    case 'fright': // petrified: stares, and shakes from head to toe
      if (o.seated) sit(p, sp);
      p.arms(-1.7 + Math.sin(T * 46) * 0.06, 0.62);
      p.turn('Head', -0.12, Math.sin(T * 50) * 0.04, Math.sin(T * 44) * 0.03);
      p.turn('Top', 0, 0, Math.sin(T * 48) * 0.09);
      p.show('Eyes', 1.35);
      p.show('Open', 1.3);
      p.brows(-1.7);
      p.squash = -0.05 + Math.sin(T * 50) * 0.008;
      rate = 40;
      break;
    case 'shock':
      p.arms(-2.9 + Math.sin(T * 40) * 0.08, 0.45);
      p.move('Body', 0, Math.abs(Math.sin(T * 16)) * 0.14, 0);
      p.turn('Head', -0.2);
      p.show('Open', 1.25);
      p.show('Eyes', 1.18);
      p.brows(-1.6);
      p.legs(0, 0.25);
      rate = 40;
      break;
    case 'panic':
      p.arms(-2.8 + Math.sin(T * 22) * 0.35, 0.4 + Math.cos(T * 22) * 0.2);
      p.turn('Body', 0.2);
      p.show('Open', 1.2);
      p.show('Eyes', 1.15);
      p.brows(-1.6);
      rate = 30;
      break;
    case 'stun':
      p.dizzy();
      p.arms(0.1, 0.5 + Math.sin(T * 7) * 0.2);
      p.turn('Body', Math.sin(T * 5) * 0.1, 0, Math.cos(T * 5) * 0.16);
      p.turn('Head', Math.cos(T * 5) * 0.2, 0, Math.sin(T * 5) * 0.25);
      break;
    case 'blank': { // nobody at home: the arms hang, the head rolls, the feet barely leave the floor. The face is in mind.js
      const s = Math.sin(t * 1.1);
      if (o.seated) sit(p, sp);
      p.arms(o.seated ? -0.12 : -0.3, 0.05);
      p.turn('ArmL', swing * 0.22 + s * 0.05);
      p.turn('ArmR', -swing * 0.22 - s * 0.05);
      p.turn('Body', o.seated ? 0 : 0.1, 0, s * 0.05);
      p.turn('Head', o.seated ? -0.2 : -0.04, s * 0.1, (o.seated ? 0 : 0.13) + s * 0.1); // chin up, so that everybody sees that smile
      p.brows(-0.9);
      rate = 9;
      break;
    }
    case 'spell': { // walks in their sleep, or sits there and lets the voice talk. The eyes are in twists.js
      const s = Math.sin(t * 0.3 + T * 1.3);
      if (o.seated) sit(p, sp);
      p.arms(o.seated ? -0.85 : -1.5 + s * 0.04, o.seated ? -0.08 : -0.06);
      p.turn('Body', -0.03, 0, s * 0.05);
      p.turn('Head', -0.08, 0, s * 0.13);
      p.show('Open', 0.5);
      p.brows(-1);
      rate = 8;
      break;
    }
    case 'happy':
      p.turn('ArmL', -swing * 0.6, 0, 0.3);
      p.turn('ArmR', -2.6 + Math.sin(T * 13) * 0.3, 0, -0.35); // waves goodbye
      p.move('Body', 0, Math.abs(Math.sin(o.phase * 0.5)) * 0.06 * go, 0);
      p.show('Open', 0.8);
      break;
    default:
      p.turn('ArmL', -swing * 0.7, 0, 0.22);
      p.turn('ArmR', swing * 0.7, 0, -0.22);
  }
  if (o.huh > 0 && pose !== 'panic' && pose !== 'shock') { // something is not right over there
    p.brows(-o.huh);
    p.move('Head', 0, 0.03 * o.huh, 0.02 * o.huh);
    p.turn('Top', 0, 0, Math.sin(T * 18) * 0.05 * o.huh);
  }
  if (o.mad && pose === 'sit') p.brows(1.1);
  return rate;
}
const HAND = new THREE.Vector3(0.186, -0.224, 0.049), hand = new THREE.Vector3(), bend = new THREE.Euler(); // the left hand of the chicken, seen from the shoulder
const PUT_DOWN = ['sit', 'eat', 'howl', 'pee', 'wash', 'cover', 'fright'], SITS = ['sit', 'eat', 'howl'];
/** The chicken: a briefcase hangs from his left hand, or stands beside him while he needs that hand. On the phone he shouts and listens in turns. */
function boss(p, { T, pose, phone, seated, loud }) {
  if (phone && pose !== 'stun') {
    const t = T + p.seed * 3, talks = loud || phone > 1 || Math.sin(t * 1.7) > -0.4, w = talks ? Math.sin(t * 8) : 0;
    p.show('Phone');
    p.hold('ArmR', -2.618, 0, 0.192);
    p.hold('Head', w * 0.06, 0.1 + w * 0.05, -0.08);
    p.show('Open', talks && Math.sin(T * 15) > -0.1 ? 1 : 0);
    p.brows(phone > 1 ? -0.8 : 0.9);
    if (seated || phone > 1) p.hold('ArmL', -1.5 + Math.sin(t * 5) * (talks ? 0.45 : 0.08), 0, 0.3); // the other hand talks as well
  }
  p.show('Case');
  if (PUT_DOWN.includes(pose)) {
    p.move('Case', 0.05, seated || SITS.includes(pose) ? -0.236 : -0.119, 0);
    p.turn('Case', 0, 0.3);
  } else {
    const i = p.index.ArmL, w = p.want;
    hand.copy(HAND).applyEuler(bend.set(w[i], w[i + 1], w[i + 2])).sub(HAND);
    p.move('Case', hand.x + w[i + 3], hand.y + w[i + 4], hand.z + w[i + 5]);
  }
}
/** On the dance floor, or on a chair beside it. Two beats a second. */
function groove(p, T, seated) {
  const t = T * 6.283 + (seated ? 0 : p.seed), s = Math.sin(t), up = Math.abs(Math.cos(t));
  p.turn('ArmL', -2.3 + s * 0.55, 0, 0.4);
  p.turn('ArmR', -2.3 - s * 0.55, 0, -0.4);
  p.turn('Head', 0.05 - up * 0.12, s * 0.22, s * 0.16);
  p.turn('Body', 0, s * 0.3, s * 0.09);
  p.move('Body', 0, up * (seated ? 0.05 : 0.11), 0);
  p.show('Open', 0.7);
  p.brows(-0.5);
  p.squash = (1 - up) * 0.05;
  if (!seated) { p.turn('LegL', Math.max(0, s) * -0.7); p.turn('LegR', Math.max(0, -s) * -0.7); }
}

function sit(p, sp) {
  if (sp === 2) return; // tentacles simply drape over the seat
  p.legs(-1.4, 0.1);
  p.move('Body', 0, -0.05, 0);
}

/** Lying on the back, out cold. `kick` makes the last seconds before waking visible. gone: only the skin is left. */
export function poseOut(p, { T, dragged, waking, gone }) {
  p.rest();
  p.dizzy();
  if (gone) p.show('KO', 0);
  const w = waking ? Math.sin(T * 40) * 0.25 : 0;
  p.turn('ArmL', dragged ? -2.9 : -0.2, 0, dragged ? 0.35 : 1.75 + Math.sin(T * 2.2) * 0.05);
  p.turn('ArmR', dragged ? -2.9 : -0.2, 0, dragged ? -0.35 : -1.75 - Math.sin(T * 2.2) * 0.05);
  p.legs(dragged ? -0.45 : -0.1 + w, 0.22);
  p.turn('Head', -0.1 + w * 0.5, 0, Math.sin(T * 2.6) * 0.14 + w);
  p.squash = -0.02;
  return 14;
}

/** Hangs on a hook, limp. shock 0..1: the knife goes in, or the last of it just came out. jerk 0..1: somebody pulls. gone: nothing left inside. Gore draws the rest, see butcher.js. */
export function poseHang(p, { T, shock = 0, jerk = 0, gone = false }) {
  p.rest();
  p.show('Eyes', 0);
  p.show('Open', gone ? 1.5 : 1.1);
  const t = T + p.seed * 7, twitch = !gone && Math.sin(t * 1.1) > 0.97 ? Math.sin(T * 55) * 0.3 : 0, shake = shock * Math.sin(T * 60) * 0.16;
  p.arms(0.06 - shock * 0.9 + jerk * 0.2, (gone ? -0.12 : 0.04) + shock * 0.55 + jerk * 0.16);
  p.turn('ArmR', twitch);
  p.legs(0.08 - shock * 0.5 - jerk * 0.3, 0.04 + shock * 0.2);
  p.turn('LegL', Math.sin(t * 0.9) * 0.07 + shake);
  p.turn('LegR', Math.sin(t * 0.9 + 1) * 0.07 - shake + twitch * 0.6);
  p.turn('Head', 0.24 - shock * 0.75 + jerk * 0.2, shake * 0.5, (gone ? 0.42 : 0.26) * (1 - shock) + shake);
  p.brows(-1.2);
  p.squash = (gone ? -0.05 : 0) - shock * 0.05;
  return shock > 0.05 || jerk > 0.05 ? 40 : 9;
}

/** o: phase, go, T, call 0..1 (reporting on the radio), stun, look (scanning a room), angry */
export function poseCop(p, o) {
  const { T, go } = o, swing = Math.sin(o.phase) * go;
  p.rest();
  p.walk(o.phase, go, 0.75, 0.1);
  if (o.dance) { groove(p, T, false); return 24; }
  if (o.eat) { // a donut, eyes closed
    const w = Math.max(0, Math.sin(T * 8));
    p.turn('ArmR', -1.5 - w * 0.75, 0, 0.42);
    p.turn('ArmL', -0.5, 0, -0.35); // rubs the belly
    p.turn('Head', 0.05 + w * 0.12, 0, Math.sin(T * 2) * 0.08);
    p.show('Open', w > 0.5 ? 1 : 0);
    p.show('Eyes', 0.25);
    p.brows(-0.7);
    p.squash = w * 0.03;
    return 18;
  }
  p.brows(0.55);
  if (o.stun) {
    p.dizzy();
    p.arms(0.1, 0.6 + Math.sin(T * 7) * 0.2);
    p.turn('Body', Math.sin(T * 5) * 0.12, 0, Math.cos(T * 5) * 0.18);
    p.turn('Head', Math.cos(T * 5) * 0.25, 0, Math.sin(T * 5) * 0.3);
    p.turn('Top', 0.1, 0, 0.18);
  } else if (o.call > 0) { // reports what they see: one hand points, the other holds the radio
    p.turn('ArmL', -2.15, 0, -0.5);
    p.turn('ArmR', -1.55 + Math.sin(T * 12) * 0.08, 0, 0.05);
    p.show('Open', Math.sin(T * 24) > 0 ? 1 : 0);
    p.turn('Body', 0.08, 0.15);
    p.brows(0.8);
  } else {
    p.turn('ArmL', go > 0.2 ? -swing * 0.8 : 0.55, 0, go > 0.2 ? 0.25 : -0.25); // hands behind the back while looking around
    p.turn('ArmR', go > 0.2 ? swing * 0.8 : 0.55, 0, go > 0.2 ? -0.25 : 0.25);
    if (go < 0.3) p.turn('Head', 0.05, Math.sin(T * 2.4) * 0.5);
  }
  return 18;
}

// ------------------------------------------------------------------ small visitors
/** The health inspector. The clipboard lies flat in front while the left arm is at -1.2, see inspector() in people.py. o: phase, go, T, write, shock 0..1, run, dance, look */
export function poseInspector(p, o) {
  const { T, go } = o, s = Math.sin(o.phase);
  p.rest();
  p.walk(o.phase, go, o.run ? 1.15 : 0.7, o.run ? 0.12 : 0.05);
  if (o.dance) { groove(p, T, false); return 24; }
  if (o.run) { // for the police!
    p.turn('ArmL', -2.5 + Math.sin(T * 21) * 0.3, 0, 0.25);
    p.turn('ArmR', -2.5 - Math.sin(T * 21) * 0.3, 0, -0.25);
    p.turn('Body', 0.16);
    p.turn('Head', -0.12, 0, Math.sin(T * 15) * 0.12);
    p.show('Eyes', 1.15);
    p.brows(-1);
    return 22;
  }
  p.turn('ArmL', -1.2, 0, -0.12);
  if (o.shock > 0) { // cannot believe what they see
    p.turn('ArmR', -2.2, 0, 0.7);
    p.turn('Body', -0.14);
    p.turn('Head', -0.1, 0, Math.sin(T * 30) * 0.05);
    p.show('Eyes', 1.22);
    p.show('Top', 1.06);
    p.move('Top', 0, 0.06, 0);
    p.brows(-1);
    return 24;
  }
  if (o.write) { // a glance at the floor, then down it goes
    const w = Math.sin(T * 2.6) > -0.35;
    p.turn('ArmR', -1.15 + Math.sin(T * 26) * 0.07 * w, 0, 0.42 + Math.sin(T * 13) * 0.1 * w);
    p.turn('Head', w ? 0.34 : 0.06, w ? 0.14 : 0, w ? 0 : Math.sin(T * 9) * 0.1);
    p.turn('Body', 0.07);
    p.brows(1);
    return 20;
  }
  p.turn('ArmR', go > 0.2 ? s * 0.6 : -0.9, 0, go > 0.2 ? -0.1 : 0.3);
  if (go < 0.3) p.turn('Head', 0.08, Math.sin(T * 1.9) * 0.28);
  p.brows(0.4);
  return 18;
}

/** o: phase, go, T, held (runs off with something), beg (sits up and looks hungry) */
export function poseRaccoon(p, o) {
  const { T, go } = o, s = Math.sin(o.phase);
  p.rest();
  p.walk(o.phase, go, 1.0, 0.16);
  p.turn('Tail', Math.sin(T * 5) * 0.12 - go * 0.2, Math.sin(T * 3.1) * 0.35 + s * 0.3 * go, 0);
  if (o.beg) {
    const w = Math.max(0, Math.sin(T * 2.6));
    p.turn('ArmL', -1.9 + Math.sin(T * 11) * 0.2 * w, 0, -0.25);
    p.turn('ArmR', -1.9 - Math.sin(T * 11) * 0.2 * w, 0, 0.25);
    p.turn('Head', -0.18, Math.sin(T * 1.3) * 0.4, Math.sin(T * 1.7) * 0.16);
    p.show('Eyes', 1.18);
    p.brows(-1);
  } else if (o.held) {
    p.arms(-1.35, -0.15);
    p.turn('Body', go * 0.16);
    p.brows(0.7);
  } else {
    p.turn('Body', go * 0.34); // sneaks bent over
    p.turn('Head', -go * 0.24, Math.sin(T * 3.4) * 0.35);
    p.arms(-0.9 + s * 0.35 * go, 0.05);
    p.brows(0.4);
  }
  return 20;
}

/** o: T, aim 0..1 (drawing the bow) */
export function poseCupid(p, { T, aim }) {
  p.rest();
  const flap = Math.sin(T * 26);
  p.turn('ArmL', 0, 0, flap * 0.5 + 0.1);
  p.turn('ArmR', 0, 0, -flap * 0.5 - 0.1);
  p.move('Body', 0, flap * 0.012, -aim * 0.1);
  p.turn('Body', 0.35 + aim * 0.15 + Math.sin(T * 2.2) * 0.06, 0, Math.sin(T * 1.8) * 0.08);
  p.move('Top', 0, Math.sin(T * 3.1) * 0.02, 0);
  p.turn('Top', Math.sin(T * 2.7) * 0.1);
  return 30;
}
