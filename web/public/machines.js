// The big machines from the night shop: the chef of steel, what makes a grill smart, and the engines of the turbo mop.
import * as THREE from 'three';
import { merge, part } from './surfaces.js';
import { at, ball, cyl, lathe, slab } from './shapes.js';
import { rigid } from './puppet.js';

const [STEEL, PALE, VIOLET, DEEP, DARK, SCREEN, LED, GOLD, RED, WHITE] = ['#aebbe0', '#e6ecfa', '#8a63e8', '#5b3fb0', '#3a3357', '#1b1535', '#7ff3ff', '#ffc933', '#ff4a3d', '#fffdf6'];
const ring = (r, t, arc = Math.PI * 2, n = 26) => new THREE.TorusGeometry(r, t, 8, n, arc);
const UP = new THREE.Vector3(0, 1, 0);
/** Turn a shape that points up so that it points from a to b, and put it `t` of the way along. */
const along = (g, a, b, t) => {
  const d = b.clone().sub(a);
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize())).translate(a.x + d.x * t, a.y + d.y * t, a.z + d.z * t);
};
const kit = () => { const list = []; return [(g, ...look) => list.push(part(g, ...look)), () => merge(list)]; };

/** Everything in `geo` that is tied to one bone. */
function cut(geo, id) {
  const { index, attributes: { skinIndex } } = geo, keep = [], now = new Map();
  for (let i = 0; i < index.count; i++) { const v = index.getX(i); if (skinIndex.getX(v) === id) { if (!now.has(v)) now.set(v, now.size); keep.push(now.get(v)); } }
  const out = new THREE.BufferGeometry(), from = [...now.keys()];
  for (const n of ['position', 'normal', 'color', 'aMat']) {
    const a = geo.attributes[n], k = a.itemSize, v = new Float32Array(from.length * k);
    from.forEach((q, i) => { for (let j = 0; j < k; j++) v[i * k + j] = a.getComponent(q, j); });
    out.setAttribute(n, new THREE.BufferAttribute(v, k));
  }
  out.setIndex(keep);
  return rigid(out, id);
}

/**
 * The robot, for Puppet. It has the bones of a chef and so knows every pose of theirs, with their knife and their mop in its claws.
 * One bone is new: the key on its back, see poseBot.
 */
export function chefBot(chef) {
  const bones = [...chef.bones, { name: 'Key', up: 0, p: new THREE.Vector3(0, 0.47, -0.27) }], list = [], id = (name) => bones.findIndex((b) => b.name === name);
  const on = (name, make) => make((g, ...look) => list.push(rigid(part(g, ...look), id(name))));

  on('Body', (add) => { // a round boiler with an oven in its belly
    add(lathe([[0, 0.2], [0.17, 0.2], [0.245, 0.25], [0.282, 0.37], [0.28, 0.5], [0.235, 0.62], [0.13, 0.69], [0, 0.7]], 32), STEEL, 0.34, 0.35);
    add(at(ring(0.263, 0.026), 0, 0.295, 0, Math.PI / 2), VIOLET, 0.45);
    add(at(ring(0.105, 0.028), 0, 0.455, 0.258, -0.03), PALE, 0.25, 0.5);
    add(at(cyl(0.1, 0.1, 0.03, 24), 0, 0.455, 0.255, Math.PI / 2 - 0.03), '#ff6a1e', 0.5, 0, 1.1);
    for (const [x, h] of [[-0.05, 0.06], [0, 0.095], [0.05, 0.065]]) add(at(new THREE.ConeGeometry(0.026, h, 10), x, 0.4 + h / 2, 0.275), '#ffd23f', 0.5, 0, 1.9);
    for (const x of [-0.052, 0, 0.052]) add(at(slab(0.013, 0.19, 0.014, 0.006), x, 0.455, 0.288), DARK, 0.5);
    for (const s of [-1, 1]) {
      add(at(ball(0.024, 10, 8), s * 0.155, 0.595, 0.198), GOLD, 0.25, 0.8);
      add(at(ball(0.02, 10, 8), s * 0.215, 0.345, 0.182), GOLD, 0.25, 0.8);
    }
    add(at(ring(0.125, 0.04), 0, 0.685, 0.005, Math.PI / 2), VIOLET, 0.75, 0, 0, 'cloth'); // the scarf of a chef
    add(at(ball(0.042, 12, 8), 0, 0.655, 0.158), VIOLET, 0.75, 0, 0, 'cloth');
    for (const s of [-1, 1]) add(at(slab(0.05, 0.1, 0.025, 0.012), s * 0.035, 0.6, 0.195, 0.3, 0, s * 0.35), VIOLET, 0.75, 0, 0, 'cloth');
  });
  on('Key', (add) => {
    add(at(cyl(0.026, 0.026, 0.15, 12), 0, 0.47, -0.32, Math.PI / 2), GOLD, 0.25, 0.8);
    for (const s of [-1, 1]) add(at(ring(0.068, 0.024), s * 0.074, 0.47, -0.41), GOLD, 0.25, 0.8);
    add(at(slab(0.07, 0.06, 0.05, 0.015), 0, 0.47, -0.41), GOLD, 0.25, 0.8);
  });
  for (const [name, s] of [['ArmL', 1], ['ArmR', -1]]) on(name, (add) => { // hoses with claws
    const a = new THREE.Vector3(s * 0.22, 0.59, 0), b = new THREE.Vector3(s * 0.345, 0.415, 0.05), len = a.distanceTo(b);
    add(at(ball(0.084), s * 0.215, 0.598, 0), VIOLET, 0.42);
    add(at(ball(0.03, 10, 8), s * 0.288, 0.62, 0), GOLD, 0.25, 0.8);
    add(along(cyl(0.036, 0.036, len, 12), a, b, 0.5), DARK, 0.6);
    for (let i = 0; i < 5; i++) add(along(ring(0.036, 0.018, Math.PI * 2, 18).rotateX(Math.PI / 2), a, b, 0.28 + i * 0.155), '#6d6a94', 0.55);
    add(along(cyl(0.05, 0.062, 0.055, 18), a, b, 1.02), PALE, 0.28, 0.45);
    add(at(ball(0.04, 12, 10), s * 0.352, 0.4, 0.06), DARK, 0.5);
    for (const z of [0.032, 0.09]) add(at(ring(0.053, 0.019, 4.4, 18).rotateZ(-0.63), s * 0.357, 0.352, z), PALE, 0.28, 0.5);
  });
  on('Head', (add) => { // a box with a screen for a face
    add(at(cyl(0.1, 0.11, 0.09, 18), 0, 0.7, 0), DARK, 0.5, 0.2);
    add(at(slab(0.66, 0.5, 0.52, 0.15), 0, 0.95, 0), STEEL, 0.32, 0.35);
    add(at(slab(0.6, 0.41, 0.06, 0.13), 0, 0.95, 0.242), PALE, 0.35, 0.2);
    add(at(slab(0.53, 0.345, 0.06, 0.11), 0, 0.95, 0.256), SCREEN, 0.14);
    add(at(ring(0.062, 0.014, Math.PI, 16).rotateZ(Math.PI), 0, 0.882, 0.29), LED, 0.4, 0, 1.5);
    for (const s of [-1, 1]) {
      add(at(cyl(0.028, 0.028, 0.012, 14), s * 0.185, 0.875, 0.287, Math.PI / 2), '#ff7fb5', 0.5, 0, 0.9); // it blushes
      add(at(cyl(0.092, 0.092, 0.075, 22), s * 0.345, 0.95, 0, 0, 0, Math.PI / 2), VIOLET, 0.42);
      add(at(cyl(0.045, 0.05, 0.05, 16), s * 0.395, 0.95, 0, 0, 0, Math.PI / 2), GOLD, 0.25, 0.8);
      add(at(ball(0.018, 8, 6), s * 0.27, 1.12, 0.215), DARK, 0.4);
    }
  });
  on('Eyes', (add) => { for (const s of [-1, 1]) add(at(slab(0.082, 0.13, 0.022, 0.01), s * 0.112, 0.985, 0.285), LED, 0.4, 0, 1.9); });
  on('KO', (add) => { for (const s of [-1, 1]) for (const r of [-1, 1]) add(at(slab(0.15, 0.03, 0.02, 0.008), s * 0.112, 0.985, 0.285, 0, 0, r * 0.785), RED, 0.4, 0, 1.6); });
  on('Open', (add) => add(at(ball(0.062, 18, 12).scale(1.1, 0.72, 0.22), 0, 0.858, 0.287), LED, 0.4, 0, 1.4));
  for (const [name, s] of [['BrowL', 1], ['BrowR', -1]]) on(name, (add) => add(at(slab(0.11, 0.024, 0.02, 0.008), s * 0.112, 1.082, 0.284), LED, 0.4, 0, 1.3));
  on('Top', (add) => { // a tall hat, and something sticks out of it
    add(at(cyl(0.225, 0.212, 0.1, 28), 0, 1.232, -0.02), VIOLET, 0.6, 0, 0, 'cloth');
    for (let i = 0; i < 6; i++) add(at(ball(0.125, 14, 10).scale(1, 0.82, 1), Math.cos(i * 1.047) * 0.15, 1.345, -0.02 + Math.sin(i * 1.047) * 0.15), WHITE, 0.85, 0, 0, 'cloth');
    add(at(ball(0.17, 18, 12).scale(1, 0.72, 1), 0, 1.39, -0.02), WHITE, 0.85, 0, 0, 'cloth');
    add(at(cyl(0.013, 0.013, 0.16, 8), 0, 1.56, -0.02), DARK, 0.4, 0.4);
    add(at(ball(0.042, 14, 10), 0, 1.65, -0.02), RED, 0.3, 0, 1.6);
  });
  for (const [name, s] of [['LegL', 1], ['LegR', -1]]) on(name, (add) => {
    add(at(cyl(0.052, 0.052, 0.17, 14), s * 0.112, 0.19, 0), DARK, 0.5);
    add(at(ring(0.053, 0.017, Math.PI * 2, 18), s * 0.112, 0.185, 0, Math.PI / 2), '#6d6a94', 0.55);
    add(at(slab(0.17, 0.12, 0.27, 0.05), s * 0.112, 0.072, 0.028), DEEP, 0.45);
    add(at(slab(0.18, 0.035, 0.285, 0.014), s * 0.112, 0.018, 0.03), DARK, 0.7);
  });
  for (const name of ['Knife', 'Mop']) list.push(cut(chef.geo, id(name)));
  return { bones, geo: merge(list), inverse: bones.map((b) => new THREE.Matrix4().makeTranslation(-b.p.x, -b.p.y, -b.p.z)) };
}

/**
 * What only the robot does, on top of the pose of a chef: the key turns, and with nothing to do it looks at whoever is close.
 * o: T, go, task, look (where they are, seen from its nose), off (nobody wound it up)
 */
export function poseBot(p, { T, go = 0, task = '', look = 0, off = false }) {
  if (off) {
    p.turn('Head', 0.42);
    p.arms(0.12, -0.1);
    p.show('Eyes', 0.12);
    p.show('BrowL', 0);
    p.show('BrowR', 0);
    return;
  }
  p.spin = (p.spin ?? 0) + Math.max(0, T - (p.wound ?? T)) * (go > 0.2 ? 7 : 2.6);
  p.wound = T;
  p.turn('Key', 0, 0, p.spin);
  if (go > 0.2 || !['idle', 'watch'].includes(task)) return;
  p.turn('Head', task === 'watch' ? Math.sin(T * 3.2) * 0.09 : 0, look * 0.75, Math.sin(T * 1.4) * 0.07);
  p.move('Top', 0, Math.max(0, Math.sin(T * 1.4)) * 0.012, 0);
}

/** What makes a grill smart: a face on its door, an aerial, and blue fire between the bars. Fits on prop_grill_station. */
export function smartKit() {
  const [add, done] = kit();
  add(at(slab(0.6, 0.36, 0.05, 0.1), 0, 0.31, 0.392), PALE, 0.35, 0.2);
  add(at(slab(0.52, 0.28, 0.05, 0.08), 0, 0.31, 0.405), SCREEN, 0.14);
  for (const s of [-1, 1]) {
    add(at(slab(0.068, 0.1, 0.02, 0.009), s * 0.115, 0.345, 0.432), LED, 0.4, 0, 1.8);
    add(at(cyl(0.022, 0.022, 0.012, 12), s * 0.19, 0.275, 0.43, Math.PI / 2), '#ff7fb5', 0.5, 0, 0.9);
  }
  add(at(ring(0.052, 0.012, Math.PI, 14).rotateZ(Math.PI), 0, 0.29, 0.432), LED, 0.4, 0, 1.5);
  for (let i = -2; i <= 2; i++) add(at(slab(0.058, 0.014, 0.46, 0.006), i * 0.12, 0.822, 0.02), '#3fc8ff', 0.4, 0, 1.6);
  add(at(slab(0.8, 0.028, 0.02, 0.009), 0, 0.775, 0.448), LED, 0.4, 0, 1.3);
  add(at(cyl(0.013, 0.013, 0.3, 8), 0.36, 1.18, -0.33), DARK, 0.4, 0.4);
  add(at(ball(0.045, 14, 10), 0.36, 1.35, -0.33), RED, 0.3, 0, 1.6);
  add(at(lathe([[0, 0], [0.05, 0.012], [0.095, 0.05], [0.09, 0.056], [0.045, 0.022], [0, 0.014]], 20), -0.33, 1.1, -0.33, 0.7, 0, 0.2), PALE, 0.3, 0.4);
  return done();
}

/** Two rockets for the handle of a mop, seen from the hand that holds it. */
export function rockets() {
  const [add, done] = kit();
  for (const s of [-1, 1]) {
    const x = s * 0.062;
    add(at(lathe([[0, 0.115], [0.02, 0.085], [0.034, 0.03], [0.036, -0.045], [0.028, -0.07], [0, -0.07]], 16), x, 0, 0), RED, 0.35);
    add(at(ring(0.037, 0.008, Math.PI * 2, 16), x, 0.005, 0, Math.PI / 2), GOLD, 0.25, 0.8);
    add(at(slab(0.045, 0.06, 0.012, 0.005), s * 0.112, -0.04, 0, 0, 0, s * 0.4), GOLD, 0.35);
    add(at(cyl(0.02, 0.032, 0.03, 12), x, -0.085, 0), DARK, 0.5);
    add(at(new THREE.ConeGeometry(0.024, 0.1, 10).rotateX(Math.PI), x, -0.145, 0), '#ffb52e', 0.5, 0, 2.2);
  }
  add(at(slab(0.1, 0.03, 0.04, 0.012), 0, 0.005, 0), GOLD, 0.25, 0.8);
  return done().rotateX(-0.5236).translate(0, -0.15, 0.085);
}
