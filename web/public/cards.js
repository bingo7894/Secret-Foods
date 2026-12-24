// What the opening card of a level says about each new thing, and the pictures that go with it.
import * as THREE from 'three';
import { K, BOAR, DEER, OCTO } from '../shared/sim.js';
import { part, uber } from './surfaces.js';

export const NEWS = {
  job: ['The job', 'Serve every guest what they ordered. Guests who wander off alone are tomorrow’s menu.'],
  stall: ['Restroom stall', 'Hide a body here when somebody comes. It wakes up after about 25 seconds, so do not forget it.'],
  deer: ['Deer', 'They see further than boars and keep looking left and right at the sink. Wait for the right moment.'],
  soda: ['Chili soda', 'Three cans per shift. Serve one to a guest and they run to the restroom right away.'],
  alley: ['The alley is open', 'Guests now take smoke breaks outside too, and the dumpster is a second place to hide a body.'],
  throw: ['Good throw!', 'Hit a fleeing witness with anything you carry. They stop for two seconds, long enough for a bonk.'],
  radio: ['Radio', 'No boar can resist it. Turn it on and every boar at a table heads outside.'],
  chute: ['Laundry chute', 'No stall in this diner. Drop a body into the chute and it lands right beside the processor.'],
  octo: ['Octo-folk', 'They pay the most. They also leave two puddles instead of a hat.'],
  pair: ['Couples', 'If one stays away for about 20 seconds, the other one goes looking. Clean up before that.'],
  sign: ['Wet floor sign', 'Closes the restroom for 9 seconds. Guests on their way there turn back.'],
  spitter: ['Spitters', 'They spit on the floor from their seat. It is no evidence, but it slows you down until you wipe it up.'],
  shover: ['Shovers', 'They knock over any chef who stands in their way. Step aside or walk up from behind.'],
  belt: ['Conveyor belt', 'Everything on it rides to the east: bodies, food and chefs. Let it do the dragging.'],
  finale: ['Everything at once', 'Four guests, couples, rude guests and every tool you know. Good luck, chef.'],
};

const SIZE = 224;
/** Things in each picture: [geometry, x, y, z, turn, scale, tilt, colour of a glowing material]. */
function scenes(view) {
  const { geo } = view, d = view.diner, [boar, deer, octo] = [BOAR, DEER, OCTO].map((s) => geo.alien[s]), chef = geo.chef, item = geo.item;
  const heart = [view.heartGeo, 0, 1.95, 0.2, 0, 1.5, 0, '#ff5fa2'], mad = (x) => [view.angerGeo, x, 1.72, 0.3, 0, 1.4, 0, '#ff2a1c'];
  const spit = (x, z, s) => [view.gooGeo, x, 0, z, 0.6, s, 0, '#c9e34a'];
  return {
    job: () => [[chef[0], -0.5, 0, 0, 0.35, 1], [item[K.BOAR_STEAK], 0.42, 0.55, 0.45, 0, 2]],
    stall: () => [[d.model('prop_restroom_stall'), 0, 0, 0, 0.35, 1]],
    deer: () => [[deer, 0, 0, 0, 0.35, 1]],
    soda: () => [[d.model('prop_soda_machine'), -0.25, 0, -0.2, 0.3, 1], [item[K.SODA], 0.5, 0, 0.5, 0.2, 2.4]],
    alley: () => [[d.model('prop_dumpster'), 0.2, 0, -0.3, -0.3, 1], [boar, -0.75, 0, 0.35, 0.5, 0.8]],
    throw: () => [[chef[0], -0.75, 0, 0, 0.9, 0.9], [item[K.DEER_BURGER], 0.05, 1.15, 0.3, 0, 1.7, 0.6], [deer, 0.95, 0, -0.1, -0.7, 0.9]],
    radio: () => [[d.model('prop_radio'), 0.5, 0, 0.3, -0.3, 1.25], [boar, -0.5, 0, 0, 0.4, 0.85]],
    chute: () => [[d.chuteBox(), 0, 0, 0, 0.35, 1]],
    octo: () => [[octo, 0, 0, 0, 0.35, 1]],
    pair: () => [[boar, -0.48, 0, 0, 0.5, 0.95], [octo, 0.48, 0, 0, -0.5, 0.95], heart],
    sign: () => [[d.model('prop_wet_sign'), 0, 0, 0, 0.4, 1]],
    spitter: () => [[boar, -0.25, 0, -0.1, 0.45, 0.95], mad(0.4), spit(0.62, 0.65, 0.55)],
    shover: () => [[deer, -0.4, 0, 0, 0.9, 0.95], mad(0.1), [chef[0], 0.75, 0.25, 0.25, -0.5, 0.75, -0.9]],
    belt: () => [[part(new THREE.BoxGeometry(2.4, 0.12, 0.95), '#4a4668', 0.6), 0, 0, 0, 0.25, 1], [part(new THREE.BoxGeometry(2.4, 0.16, 0.08).translate(0, 0, 0.5), '#31d3c6', 0.4), 0, 0, 0, 0.25, 1], [octo, 0.55, 0.36, -0.15, 0.25 + Math.PI / 2, 0.9, Math.PI / 2]],
    finale: () => [[chef[0], -0.45, 0, 0, 0.35, 1], [chef[1], 0.45, 0, 0, -0.35, 1]],
  };
}

/** Renders the real models into small pictures, each one once. */
export class Pictures {
  constructor(view) { this.view = view; this.done = new Map(); }

  get(key) {
    if (this.done.has(key)) return this.done.get(key);
    const { view } = this, { renderer } = view, s = new THREE.Scene(), bounds = new THREE.Box3(), mat = uber({ rim: '#ffe2b0', rimPower: 0.6 });
    const all = this.scenes ??= scenes(view), extra = [];
    s.environment = view.env;
    s.environmentIntensity = 0.5;
    s.add(new THREE.HemisphereLight('#f2f4ff', '#d9a98a', 1.7));
    const sun = new THREE.DirectionalLight('#fff0d4', 2.4);
    sun.position.set(3, 6, 5);
    s.add(sun);
    for (const [g, x, y, z, turn, scale, tilt = 0, glow] of (all[key] || all.job)()) {
      const m = new THREE.Mesh(g, glow ? new THREE.MeshBasicMaterial({ color: glow }) : mat);
      if (glow) extra.push(m.material);
      m.position.set(x, y, z);
      m.rotation.set(tilt, turn, 0, 'YXZ');
      m.scale.setScalar(scale);
      s.add(m);
      bounds.expandByObject(m, true);
    }
    const c = bounds.getCenter(new THREE.Vector3()), size = bounds.getSize(new THREE.Vector3()), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
    const far = (Math.max(size.y * 1.06, size.x) * 0.55) / Math.tan((12 * Math.PI) / 180) + size.z / 2;
    cam.position.set(c.x, c.y + far * 0.24, c.z + far * 0.97);
    cam.lookAt(c);

    // Rendered in linear light by the game's own renderer, then converted here.
    const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, samples: 4 }), px = new Uint16Array(SIZE * SIZE * 4), old = renderer.getClearColor(new THREE.Color()).clone(), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(s, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, SIZE, SIZE, px);
    renderer.setRenderTarget(null);
    renderer.setClearColor(old, alpha);
    rt.dispose();
    mat.dispose();
    for (const m of extra) m.dispose();
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), img = ctx.createImageData(canvas.width = SIZE, canvas.height = SIZE);
    const half = THREE.DataUtils.fromHalfFloat;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const i = ((SIZE - 1 - y) * SIZE + x) * 4, o = (y * SIZE + x) * 4, a = Math.min(1, half(px[i + 3]));
      if (a < 0.004) continue;
      for (let k = 0; k < 3; k++) { const v = Math.min(1, half(px[i + k]) / a); img.data[o + k] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); }
      img.data[o + 3] = 255 * a;
    }
    ctx.putImageData(img, 0, 0);
    const url = canvas.toDataURL();
    this.done.set(key, url);
    return url;
  }
}
