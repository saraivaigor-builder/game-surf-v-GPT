// MARÉ ALTA — rastro da prancha na face.
// Cada ponto do rastro guarda (s, u) e é carregado pela água: sobe a face com wave.flow(), como a
// esteira de verdade. A fita é reconstruída a cada quadro sobre a superfície atual da onda.
import * as THREE from 'three';
import { GLSL_ENV, GLSL_OUT } from './env.js';
import { clamp } from '../core/math.js';

const N = 80, VS = 6;       // pontos; floats por vértice: pos(3) + (lado −1/1, alfa, comprimento)
const LIFE = 3.2;
const _o = {}, _f = {};

const vertex = /* glsl */`
attribute vec3 aT;
varying vec3 vT;
varying vec3 vPos;
void main() {
  vT = aT; vPos = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;
const fragment = /* glsl */`
${GLSL_ENV}
uniform sampler2D uFoamTex;
uniform vec3 uFoamColor;
varying vec3 vT;
varying vec3 vPos;
void main() {
  float across = 1.0 - vT.x * vT.x;
  vec2 uv = vec2(vT.z * 0.27, vT.x * 0.11 + vT.z * 0.03);
  vec4 f = texture2D(uFoamTex, uv);
  float pat = max(f.r, f.g * 0.85);
  float a = vT.y * across * smoothstep(0.85 - vT.y * 0.8, 1.05 - vT.y * 0.5, pat + across * across * 0.5);
  if (a < 0.01) discard;
  float sunUp = clamp(uSunDir.y * 5.0, 0.0, 1.0);
  vec3 col = uFoamColor * (uAmbient * 0.6 + uSunColor * 0.27 * sunUp);
  vec3 dv = vPos - cameraPosition;
  col = applyFog(col, normalize(dv), length(dv));
  gl_FragColor = vec4(col, 1.0);
  ${GLSL_OUT}
  gl_FragColor.a = a;
}
`;

export class Trail {
  /** @param {import('./env.js').Environment} env */
  constructor(env) {
    this.ps = new Float32Array(N); this.pu = new Float32Array(N); this.pt = new Float32Array(N);
    this.pw = new Float32Array(N); this.pa = new Float32Array(N); this.pl = new Float32Array(N);
    this.count = 0; this.head = 0; this.len = 0; this.lastS = 1e9; this.lastU = 0;
    this.data = new Float32Array(N * 2 * VS);
    const ib = new THREE.InterleavedBuffer(this.data, VS);
    ib.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    g.setAttribute('aT', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    const idx = new Uint16Array((N - 1) * 6);
    for (let i = 0, k = 0; i < N - 1; i++) { const a = i * 2; idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + 2; idx[k++] = a + 1; idx[k++] = a + 3; idx[k++] = a + 2; }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    g.setDrawRange(0, 0);
    this.buffer = ib;
    this.uniforms = { ...env.uniforms, uFoamColor: { value: new THREE.Color(1, 1, 1) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, uniforms: this.uniforms,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  reset() { this.count = 0; this.head = 0; this.lastS = 1e9; this.mesh.geometry.setDrawRange(0, 0); }

  /**
   * @param {any} wave @param {any} st SurferState ou null @param {number} t @param {number} dt @param {number} side
   */
  update(wave, st, t, dt, side) {
    const { ps, pu, pt, pw, pa, pl } = this;
    // ── novo ponto quando a prancha anda ≥ 0,3 m sobre a água ──
    const on = st && (st.phase === 'face' || st.phase === 'drop' || st.phase === 'floater') && st.u < 1.02;
    if (on) {
      const ds = st.s - this.lastS, du = (st.u - this.lastU) * 2.5;
      if (ds * ds + du * du > 0.09 || this.lastS > 1e8) {
        const i = this.head;
        this.len += Math.sqrt(Math.min(ds * ds + du * du, 4));
        ps[i] = st.s; pu[i] = st.u; pt[i] = t; pl[i] = this.len;
        pw[i] = 0.07 + 0.07 * Math.abs(st.rail || 0) + 0.2 * (st.slide || 0);
        pa[i] = this.lastS > 1e8 ? 0 : clamp(0.3 + 0.035 * (st.speed || 0) + 0.4 * Math.abs(st.rail || 0), 0, 0.95);
        this.head = (i + 1) % N; if (this.count < N) this.count++;
        this.lastS = st.s; this.lastU = st.u;
      }
    } else if (this.lastS < 1e8) {
      this.lastS = 1e9;                                    // saiu da água: a próxima fita começa do zero
    }
    // ── reconstrói a fita (do mais velho para o mais novo) ──
    const D = this.data, n = this.count;
    let k = 0, ppx = 0, ppy = 0, ppz = 0, m = 0;
    for (let j = 0; j < n; j++) {
      const i = (this.head - n + j + N) % N;
      const age = t - pt[i];
      const o = wave.column(ps[i], t, _o);
      let u = pu[i];
      wave.front(o, u, _f);
      // a água carrega o rastro face acima
      u += (wave.flow(o, _f.y) / Math.max(_f.J, 0.5)) * dt * 0.85;
      pu[i] = u;
      const fade = clamp(1 - age / LIFE, 0, 1) * (u > 1 ? Math.max(0, 1 - (u - 1) * 4) : 1) * (1 - o.kc);
      const alpha = pa[i] * fade * fade;
      const x = side * ps[i], y = _f.y, z = _f.z;
      // normal da superfície (ignora a inclinação ao longo de s) e direção da fita
      const ny = -_f.tz, nz = _f.ty;
      let dx = x - ppx, dy = y - ppy, dz = z - ppz;
      if (j === 0) { dx = side; dy = 0; dz = 0; }
      // lateral = n × dir
      let lx = ny * dz - nz * dy, ly = nz * dx, lz = -ny * dx;
      const lm = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1;
      const w = (pw[i] + age * 0.13) / lm;
      lx *= w; ly *= w; lz *= w;
      const ox = 0, oy = ny * 0.025, oz = nz * 0.025;
      D[k++] = x - lx + ox; D[k++] = y - ly + oy; D[k++] = z - lz + oz; D[k++] = -1; D[k++] = alpha; D[k++] = pl[i];
      D[k++] = x + lx + ox; D[k++] = y + ly + oy; D[k++] = z + lz + oz; D[k++] = 1; D[k++] = alpha; D[k++] = pl[i];
      ppx = x; ppy = y; ppz = z; m++;
    }
    // o primeiro ponto herda a direção do segundo (evita torção na ponta)
    if (m > 1) {
      const lx = D[VS * 3] - D[VS * 2], ly = D[VS * 3 + 1] - D[VS * 2 + 1], lz = D[VS * 3 + 2] - D[VS * 2 + 2];
      const cx = (D[0] + D[VS]) * 0.5, cy = (D[1] + D[VS + 1]) * 0.5, cz = (D[2] + D[VS + 2]) * 0.5;
      D[0] = cx - lx * 0.5; D[1] = cy - ly * 0.5; D[2] = cz - lz * 0.5; D[VS] = cx + lx * 0.5; D[VS + 1] = cy + ly * 0.5; D[VS + 2] = cz + lz * 0.5;
    }
    this.buffer.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, m > 1 ? (m - 1) * 6 : 0);
  }
}
