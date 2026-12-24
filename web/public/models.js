// Reads the model file that build.mjs packs from ../assets/models/*.glb and models/*.glb.
import * as THREE from 'three';
import url from 'models:pack';

/** @returns {Promise<Record<string, THREE.Object3D>>} one object per .glb, keyed by file name */
export async function loadModels(onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`models: HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  let got = 0;
  const count = new TransformStream({ transform(chunk, out) { got += chunk.length; if (total) onProgress(Math.min(1, got / total)); out.enqueue(chunk); } });
  const buf = await new Response(res.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

  const len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  const base = 4 + len + ((4 - (len % 4)) % 4), out = {}, meshes = new Map();
  /** Undo the difference coding of build.mjs: each value adds to the one `step` places earlier. */
  const sum = (a, step) => { for (let i = step; i < a.length; i++) a[i] += a[i - step]; return a; };
  const linear = new Float32Array(256).map((_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const geometry = (p, scale) => {
    if (meshes.has(p.pos[0])) return meshes.get(p.pos[0]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(sum(new Int16Array(buf, base + p.pos[0], p.pos[1]), 3), (v) => v * scale), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(buf, base + p.nor[0], p.nor[1]), (v) => v / 127), 3));
    if (p.col) g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(sum(new Uint8Array(buf, base + p.col[0], p.col[1]), 3), (v) => linear[v]), 3));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(sum(new Int16Array(buf, base + p.idx[0], p.idx[1]), 1)), 1));
    meshes.set(p.pos[0], g);
    return g;
  };
  for (const [name, nodes] of Object.entries(head)) {
    const root = new THREE.Group();
    const objs = nodes.map((n) => {
      const o = new THREE.Group();
      o.name = n.name.split('.').pop(); // 'Boar.Head' is the head of the boar
      if (n.t) o.position.fromArray(n.t);
      if (n.r) o.quaternion.fromArray(n.r);
      if (n.s) o.scale.fromArray(n.s);
      for (const p of n.prims) {
        const m = new THREE.MeshStandardMaterial({ name: p.mat, roughness: p.rough, metalness: p.metal });
        m.color.fromArray(p.color);
        o.add(new THREE.Mesh(geometry(p, n.scale), m));
      }
      return o;
    });
    nodes.forEach((n, i) => (objs[n.parent] || root).add(objs[i]));
    out[name] = root;
  }
  return out;
}
