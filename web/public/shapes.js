// Small helpers for things that are built from simple shapes.
import * as THREE from 'three';

export const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const moulds = {}; // by number of segments: which corner a vertex of a rounded box belongs to, and which way it looks
function mould(segments) {
  const n = segments * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position.array, side = Float32Array.from(p, Math.sign), look = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) {
    const [x, y, z] = [0, 1, 2].map((k) => p[i + k] - (side[i + k] * 0.5) / n), l = Math.sqrt(x * x + y * y + z * z);
    look.set([x / l, y / l, z / l], i);
  }
  return { side, look, index: g.index.array };
}
/** The same shape as three's own, but without UVs, which take most of its time, and with a quarter of the vertices. */
export class RoundedBoxGeometry extends THREE.BufferGeometry {
  constructor(w = 1, h = 1, d = 1, segments = 2, radius = 0.1) {
    super();
    const { side, look, index } = moulds[segments] ??= mould(segments), r = Math.min(w / 2, h / 2, d / 2, radius), flat = [w / 2 - r, h / 2 - r, d / 2 - r], pos = new Float32Array(look.length);
    for (let i = 0; i < pos.length; i++) pos[i] = flat[i % 3] * side[i] + look[i] * r;
    this.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.setAttribute('normal', new THREE.BufferAttribute(look.slice(), 3));
    this.setIndex(new THREE.BufferAttribute(index.slice(), 1));
  }
}
export const slab = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, r);
export const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
export const ball = (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
export const lathe = (points, n = 24) => new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), n);
/** A tube through points [x, y, z]. */
export const tube = (points, r, { n = 16, sides = 8, closed = false } = {}) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), n, r, sides, closed);
/** A number between 0 and 1 that is always the same for the same i and s. */
export const rnd = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
