// The BITE & HIDE lettering, drawn once as single strokes (y down, 10 units tall) and used twice:
// as bent glass tubes on the roadside sign and as the printed wordmark on menus.
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';

const GLYPH = {
  B: [6.4, 'M0 10V0H3.4A2.45 2.45 0 0 1 3.4 4.9H0.2M3.6 4.9A2.55 2.55 0 0 1 3.6 10H0'],
  I: [0.6, 'M0.3 0V10'],
  T: [6.2, 'M0 0H6.2M3.1 0V10'],
  E: [5, 'M5 0H0V10H5M0 4.9H4'],
  H: [6, 'M0 0V10M6 0V10M0 4.9H6'],
  D: [6.4, 'M0 0V10H2.2A4.2 5 0 0 0 2.2 0H0'],
  '&': [6.6, 'M6.6 10L1.7 3.6A2.05 2.05 0 1 1 4.7 3.2L1.3 5.6A2.5 2.5 0 1 0 5 8.9L6.4 6.4'],
};
const GAP = 2.7;

/** @returns {{ w: number, strokes: { d: string, x: number, word: number }[] }} word: 0 BITE, 1 &, 2 HIDE */
function layout() {
  const strokes = [];
  let x = 0, word = 0;
  for (const ch of 'BITE & HIDE') {
    if (ch === ' ') { word++; x += 1.2; continue; }
    const [w, d] = GLYPH[ch];
    strokes.push({ d, x, word });
    x += w + GAP;
  }
  return { w: x - GAP, strokes };
}

/** Inline SVG logo for the menu: every letter is stroked three times, dark edge, white rim, colour. */
export function wordmark(colors) {
  const { w, strokes } = layout();
  const layer = (width, color) => `<g stroke-width="${width}">${strokes.map((s) => `<path transform="translate(${s.x} 0)" d="${s.d}" stroke="${color(s.word)}"/>`).join('')}</g>`;
  return `<svg viewBox="-3 -3 ${w + 6} 16" role="img" aria-label="Bite &amp; Hide" fill="none" stroke-linecap="round" stroke-linejoin="round">${
    layer(5.4, () => '#3b1f3f')}${layer(3.7, () => '#ffffff')}${layer(2.3, (i) => colors[i])}</svg>`;
}

/** Glass tubes. Returns one mesh per word so each can flicker on its own. */
export function neonLetters(width, colors) {
  const { w, strokes } = layout(), k = width / w, loader = new SVGLoader();
  return [0, 1, 2].map((word) => {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: colors[word], fog: false });
    for (const s of strokes.filter((q) => q.word === word)) {
      for (const p of loader.parse(`<svg><path d="${s.d}"/></svg>`).paths) for (const sub of p.subPaths) {
        const pts = sub.getSpacedPoints(Math.ceil(sub.getLength() * 1.6)).map((q) => new THREE.Vector3((q.x + s.x - w / 2) * k, (5 - q.y) * k, 0));
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.62 * k, 8), mat));
      }
    }
    g.userData = { mat, base: mat.color.clone() };
    return g;
  });
}
