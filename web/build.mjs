// Builds dist/: one minified script, one stylesheet, fonts and one packed model file. All links are
// relative, so the folder can be uploaded as is to any static host (itch.io, GitHub Pages, Netlify).
//   node build.mjs                                   one to four chefs at one screen anywhere; online when server.js serves it
//   COOP_SERVER=https://my-host node build.mjs       online co-op from a static host, using that server.js
import { build as bundle } from 'esbuild';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODELS = path.join(HERE, '../assets/models'); // props shared with the Godot build
const OWN = path.join(HERE, 'models'); // the cast, food and kitchen of this version: see ../assets/blender/cast
const SKIP = /^(chef_|alien_|item_meat|item_plate|prop_starter)/; // replaced by files in models/
export const DIST = path.join(HERE, 'dist');
const ASIS = ['icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'app.webmanifest']; // for the browser tab and the home screen of a phone

/**
 * Positions as int16, normals as int8, painted colours as sRGB bytes, no UVs. Vertices are sorted by first use and
 * every array but the normals is stored as differences, which gzip packs far better. Nodes that share a mesh share its data.
 */
async function packModels() {
  const head = {}, chunks = [];
  let size = 0;
  const put = (arr) => {
    const at = size, b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - (b.length % 4)) % 4;
    chunks.push(b, Buffer.alloc(pad));
    size += b.length + pad;
    return [at, arr.length];
  };
  const list = async (dir, ok) => (await readdir(dir)).filter((f) => f.endsWith('.glb') && ok(f)).sort().map((f) => path.join(dir, f));
  const srgb = (v) => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  /** Differences between each value and the one `step` places earlier. */
  const delta = (list, step, Type) => Type.from(list, (v, i) => v - (i < step ? 0 : list[i - step]));
  for (const file of [...await list(MODELS, (f) => !SKIP.test(f)), ...await list(OWN, () => true)]) {
    const glb = await readFile(file), n = glb.readUInt32LE(12), done = new Map();
    const j = JSON.parse(glb.subarray(20, 20 + n)), bin = glb.subarray(28 + n);
    const read = (i, width) => {
      const a = j.accessors[i], v = j.bufferViews[a.bufferView], out = [];
      const [bytes, get, one] = { 5126: [4, 'readFloatLE', 1], 5125: [4, 'readUInt32LE', 1], 5123: [2, 'readUInt16LE', 65535], 5121: [1, 'readUInt8', 255] }[a.componentType];
      const start = (v.byteOffset || 0) + (a.byteOffset || 0), stride = v.byteStride || bytes * { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], unit = a.normalized ? one : 1;
      for (let k = 0; k < a.count; k++) for (let c = 0; c < width; c++) out.push(bin[get](start + k * stride + c * bytes) / unit);
      return out;
    };
    const packMesh = (mesh) => {
      if (done.has(mesh)) return done.get(mesh);
      const prims = j.meshes[mesh].primitives.map((p) => ({ p, pos: read(p.attributes.POSITION, 3), nor: read(p.attributes.NORMAL, 3), col: p.attributes.COLOR_0 === undefined ? null : read(p.attributes.COLOR_0, 3) }));
      const scale = prims.reduce((m, { pos }) => pos.reduce((q, v) => Math.max(q, Math.abs(v)), m), 1e-6) / 32767;
      const out = {
        scale,
        prims: prims.map(({ p, pos, nor, col }) => {
          const idx = p.indices === undefined ? pos.slice(0, pos.length / 3).map((_, i) => i) : read(p.indices, 1);
          const seen = new Map(), P = [], N = [], C = [];
          const order = idx.map((i) => {
            const at = (a, f) => [0, 1, 2].map((c) => f(a[i * 3 + c]));
            const v = at(pos, (x) => Math.round(x / scale)), m = at(nor, (x) => Math.round(x * 127)), c = col ? at(col, srgb) : [], key = `${v},${m},${c}`;
            if (!seen.has(key)) { seen.set(key, seen.size); P.push(...v); N.push(...m); C.push(...c); }
            return seen.get(key);
          });
          const mat = j.materials[p.material], pbr = mat.pbrMetallicRoughness || {};
          return {
            mat: mat.name, color: (pbr.baseColorFactor || [1, 1, 1]).slice(0, 3), rough: pbr.roughnessFactor ?? 1, metal: pbr.metallicFactor ?? 1,
            pos: put(delta(P, 3, Int16Array)), nor: put(Int8Array.from(N)), idx: put(delta(order, 1, Int16Array)), ...(col && { col: put(delta(C, 3, Uint8Array)) }),
          };
        }),
      };
      done.set(mesh, out);
      return out;
    };
    head[path.basename(file, '.glb')] = j.nodes.map((node, id) => ({
      name: node.name, parent: j.nodes.findIndex((o) => o.children?.includes(id)), t: node.translation, r: node.rotation, s: node.scale,
      ...(node.mesh === undefined ? { prims: [] } : packMesh(node.mesh)),
    }));
  }
  const json = Buffer.from(JSON.stringify(head)), len = Buffer.alloc(4);
  len.writeUInt32LE(json.length);
  return gzipSync(Buffer.concat([len, json, Buffer.alloc((4 - (json.length % 4)) % 4), ...chunks]), { level: 9 });
}

const modelPack = {
  name: 'model-pack',
  setup(b) {
    b.onResolve({ filter: /^models:pack$/ }, () => ({ path: 'models.bin', namespace: 'pack' }));
    b.onLoad({ filter: /.*/, namespace: 'pack' }, async () => ({ contents: await packModels(), loader: 'file' }));
  },
};

export async function build({ minify = true } = {}) {
  const { outputFiles, metafile } = await bundle({
    entryPoints: [path.join(HERE, 'public/main.js'), path.join(HERE, 'public/style.css')],
    outdir: DIST, bundle: true, write: false, metafile: true, minify, format: 'esm', target: ['es2022', 'safari16.4'],
    entryNames: '[name]-[hash]', assetNames: '[name]-[hash]', loader: { '.woff2': 'file' }, legalComments: 'none',
    define: { __COOP_SERVER__: JSON.stringify((process.env.COOP_SERVER || '').replace(/\/$/, '')) },
    plugins: [modelPack], absWorkingDir: HERE, logLevel: 'warning',
  });
  const names = Object.keys(metafile.outputs).map((f) => path.basename(f)), find = (re) => names.find((f) => re.test(f));
  const js = find(/^main-.*\.js$/), css = find(/^style-.*\.css$/);
  const preload = [
    `<link rel="preload" as="fetch" type="application/octet-stream" href="${find(/^models-/)}" crossorigin>`,
    ...names.filter((f) => f.endsWith('.woff2')).map((f) => `<link rel="preload" as="font" type="font/woff2" href="${f}" crossorigin>`),
  ].join('\n');
  const page = (await readFile(path.join(HERE, 'public/index.html'), 'utf8'))
    .replace('<link rel="stylesheet" href="style.css">', `${preload}\n<link rel="stylesheet" href="${css}">`)
    .replace('src="main.js"', `src="${js}"`);
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });
  await Promise.all([
    ...outputFiles.map((f) => writeFile(f.path, f.contents)),
    writeFile(path.join(DIST, 'index.html'), page),
    ...ASIS.map((f) => readFile(path.join(HERE, 'public', f)).then((b) => writeFile(path.join(DIST, f), b))),
  ]);
  return outputFiles.map((f) => [path.basename(f.path), f.contents]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = await build();
  let total = 0;
  for (const [name, data] of files) {
    const gz = /bin|woff2/.test(name) ? data.length : gzipSync(data).length;
    total += gz;
    console.log(`  ${name.padEnd(48)} ${(data.length / 1024).toFixed(0).padStart(5)} KB   ${(gz / 1024).toFixed(0).padStart(5)} KB over the wire`);
  }
  console.log(`dist/ ready: ${(total / 1024).toFixed(0)} KB to download`);
}
