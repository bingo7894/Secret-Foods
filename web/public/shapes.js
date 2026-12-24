// Small helpers for things that are built from simple shapes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const slab = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 2, r);
export const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
export const ball = (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
export const lathe = (points, n = 24) => new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), n);
/** A tube through points [x, y, z]. */
export const tube = (points, r, { n = 16, sides = 8, closed = false } = {}) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), n, r, sides, closed);
/** A number between 0 and 1 that is always the same for the same i and s. */
export const rnd = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
