// Particles, bloom and the final colour grade.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const MAX = 420;
export const PUFF = 0, GLOW = 1, STAR = 2, BUBBLE = 3;

/** One draw call for every particle in the game. */
export class Particles {
  constructor(scene) {
    this.list = [];
    const g = this.geo = new THREE.BufferGeometry();
    for (const [n, k] of [['position', 3], ['aCol', 4], ['aInfo', 3]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(MAX * k), k).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uScale: { value: 500 } },
      vertexShader: `attribute vec4 aCol; attribute vec3 aInfo; varying vec4 vCol; varying vec2 vInfo; uniform float uScale;
        void main() { vCol = aCol; vInfo = aInfo.yz; vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * p; gl_PointSize = aInfo.x * uScale / -p.z; }`,
      fragmentShader: `varying vec4 vCol; varying vec2 vInfo;
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0; float c = cos(vInfo.y), s = sin(vInfo.y); p = mat2(c, -s, s, c) * p;
          float r = length(p), a, add = 0.0;
          if (vInfo.x < 0.5) { a = smoothstep(1.0, 0.1, r); a *= a; }
          else if (vInfo.x < 1.5) { a = pow(max(0.0, 1.0 - r), 1.6); add = 1.0; }
          else if (vInfo.x < 2.5) { float k = abs(fract(atan(p.y, p.x) / 1.2566) - 0.5) * 2.0; a = smoothstep(0.04, -0.04, r - mix(0.42, 0.95, k * k)); }
          else { a = smoothstep(1.0, 0.92, r) * (0.16 + 0.84 * smoothstep(0.62, 0.9, r)) + smoothstep(0.22, 0.1, length(p - vec2(-0.35, -0.4))); }
          a = clamp(a, 0.0, 1.0) * vCol.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vCol.rgb * a, a * (1.0 - add));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
  }

  /** `low` is the height of the floor there. o: { n, x, y, z, spread, vel, up, life, size, grow, g, drag, color, alpha, kind } */
  emit(o) {
    const { n = 1, spread = 0, vel = 0, up = 0, life = 0.6, size = 0.2, grow = 0, g = 0, drag = 2, color = '#fff', alpha = 1, kind = PUFF, low = 0 } = o;
    for (let i = 0; i < n && this.list.length < MAX; i++) {
      const a = Math.random() * 6.283, q = Math.sqrt(Math.random()), v = vel * (0.45 + Math.random() * 0.75);
      const c = new THREE.Color(Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color);
      if (kind === GLOW) c.multiplyScalar(2.2);
      this.list.push({
        x: o.x + Math.cos(a) * spread * q, low, y: o.y + low + (Math.random() - 0.5) * spread, z: o.z + Math.sin(a) * spread * q,
        vx: Math.cos(a) * v, vy: up * (0.6 + Math.random() * 0.7), vz: Math.sin(a) * v,
        age: 0, life: life * (0.7 + Math.random() * 0.6), size: size * (0.7 + Math.random() * 0.6), grow, g, drag,
        c, alpha, kind, rot: a, spin: (Math.random() - 0.5) * 8,
      });
    }
  }

  clear() { this.list.length = 0; }

  update(dt, height, fov) {
    const at = this.geo.attributes;
    this.mat.uniforms.uScale.value = height / Math.tan((fov * Math.PI) / 360) / 2;
    this.list = this.list.filter((p) => (p.age += dt) < p.life);
    this.list.forEach((p, i) => {
      const k = Math.exp(-p.drag * dt), t = p.age / p.life;
      p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.low + 0.04 && p.g > 0) { p.y = p.low + 0.04; p.vy *= -0.35; }
      at.position.setXYZ(i, p.x, p.y, p.z);
      at.aCol.setXYZW(i, p.c.r, p.c.g, p.c.b, p.alpha * Math.min(1, t * 8) * (1 - t * t));
      at.aInfo.setXYZ(i, p.size * (1 + p.grow * t), p.kind, p.rot + p.spin * p.age);
    });
    this.geo.setDrawRange(0, this.list.length);
    for (const n of ['position', 'aCol', 'aInfo']) at[n].needsUpdate = true;
  }
}

// ------------------------------------------------------------------ post
// Written for integrated graphics: a small mip-chain bloom and FXAA inside the final pass cost
// about a third of the stock multisampled composer.
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader, extra) => new FullScreenQuad(new THREE.ShaderMaterial({
  uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])),
  vertexShader: VS, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra,
}));

export class Post {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera });
    // 32-bit HDR: half the memory traffic of RGBA16F, and nothing here needs alpha.
    const hdr = renderer.extensions.has('EXT_color_buffer_float') ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType };
    this.rt = new THREE.WebGLRenderTarget(4, 4, hdr);
    this.mips = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: false }));
    this.down = pass({ t: null, px: new THREE.Vector2(), cut: 0 }, `uniform sampler2D t; uniform vec2 px; uniform float cut;
      void main() {
        vec3 c = min((texture2D(t, vUv + px * vec2(-1.0, -1.0)).rgb + texture2D(t, vUv + px * vec2(1.0, -1.0)).rgb
          + texture2D(t, vUv + px * vec2(-1.0, 1.0)).rgb + texture2D(t, vUv + px).rgb) * 0.25, vec3(6.0));
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(cut > 0.0 ? c * smoothstep(cut, cut * 1.9, l) : c, 1.0);
      }`);
    this.up = pass({ t: null, px: new THREE.Vector2() }, `uniform sampler2D t; uniform vec2 px;
      void main() {
        vec3 c = texture2D(t, vUv).rgb * 0.25;
        for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; c += texture2D(t, vUv + vec2(cos(a), sin(a)) * px * 1.4).rgb * 0.125; }
        gl_FragColor = vec4(c, 1.0);
      }`, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.final = pass({ t: null, b: null, uTime: 0, uDanger: 0, uPx: new THREE.Vector2() }, `
      uniform sampler2D t, b; uniform float uTime, uDanger; uniform vec2 uPx;
      // Khronos neutral tone curve: paint colours stay as saturated as they were mixed.
      vec3 tone(vec3 c) {
        float x = min(c.r, min(c.g, c.b)); c -= x < 0.08 ? x - 6.25 * x * x : 0.04;
        float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c;
        float n = 1.0 - 0.0576 / (p - 0.52); return mix(c * n / p, vec3(n), 1.0 - 1.0 / (0.15 * (p - n) + 1.0));
      }
      vec3 raw(vec2 o) { return texture2D(t, vUv + o * uPx).rgb; }
      // Edges are found on a cheap brightness estimate; only pixels on an edge pay for the blend.
      float lum(vec3 c) { float l = dot(c, vec3(0.299, 0.587, 0.114)); return sqrt(l / (l + 0.6)); }
      void main() {
        vec3 c = raw(vec2(0.0));
        float m = lum(c), a = lum(raw(vec2(-0.5, -0.5))), d = lum(raw(vec2(0.5, -0.5))), e = lum(raw(vec2(-0.5, 0.5))), f = lum(raw(vec2(0.5, 0.5)));
        float lo = min(m, min(min(a, d), min(e, f))), hi = max(m, max(max(a, d), max(e, f)));
        c = tone(c);
        if (hi - lo > max(0.02, hi * 0.07)) {
          vec2 dir = vec2(-((a + d) - (e + f)), (a + e) - (d + f));
          dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + d + e + f) * 0.03, 0.008)), -8.0, 8.0);
          vec3 r1 = 0.5 * (tone(raw(dir * -0.1667)) + tone(raw(dir * 0.1667))), r2 = r1 * 0.5 + 0.25 * (tone(raw(dir * -0.5)) + tone(raw(dir * 0.5)));
          float l = dot(r2, vec3(0.333)), x = dot(r1, vec3(0.333));
          c = abs(l - x) > 0.12 ? r1 : r2;
        }
        vec3 g = min(texture2D(b, vUv).rgb * 0.12, vec3(1.0));
        c = c + g - c * g;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = max(mix(vec3(l), c, 1.12), 0.0);
        c += vec3(0.012, 0.006, 0.030) * (1.0 - l);
        vec2 q = vUv - 0.5;
        c *= 1.0 - smoothstep(0.5, 0.95, length(q * vec2(1.0, 0.92))) * 0.35;
        // Police lights leak in from both sides as suspicion climbs.
        if (uDanger > 0.0) {
          float beat = 0.5 + 0.5 * sin(uTime * 7.0), k = smoothstep(0.3, 0.52, abs(q.x)) * uDanger * 0.55;
          c += k * (q.x < 0.0 ? vec3(0.75, 0.06, 0.05) * beat : vec3(0.05, 0.16, 0.85) * (1.0 - beat));
        }
        c = pow(c, vec3(1.0 / 2.2));
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0;
        gl_FragColor = vec4(c, 1.0);
      }`);
  }

  resize(w, h, dpr) {
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    this.rt.setSize(W, H);
    this.mips.forEach((m, i) => m.setSize(Math.max(2, W >> (i + 2)), Math.max(2, H >> (i + 2))));
    this.final.material.uniforms.uPx.value.set(1 / W, 1 / H);
  }

  /** `over` may draw something else on top of the scene, before the glow. */
  render(time, danger, over = null) {
    const r = this.renderer, d = this.down.material.uniforms, u = this.up.material.uniforms, f = this.final.material.uniforms, auto = r.autoClear;
    r.setRenderTarget(this.rt);
    r.render(this.scene, this.camera);
    over?.(this.rt);
    let src = this.rt;
    this.mips.forEach((m, i) => {
      d.t.value = src.texture;
      d.px.value.set(1 / src.width, 1 / src.height);
      d.cut.value = i ? 0 : 1.5;
      r.setRenderTarget(m);
      this.down.render(r);
      src = m;
    });
    r.autoClear = false; // each level adds to the one below it
    for (let i = this.mips.length - 1; i > 0; i--) {
      u.t.value = this.mips[i].texture;
      u.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
      r.setRenderTarget(this.mips[i - 1]);
      this.up.render(r);
    }
    r.autoClear = auto;
    f.t.value = this.rt.texture;
    f.b.value = this.mips[0].texture;
    f.uTime.value = time;
    f.uDanger.value = danger;
    r.setRenderTarget(null);
    this.final.render(r);
  }
}
