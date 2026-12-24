// MARÉ ALTA — partículas: pool em GPU, sem estado na CPU depois do nascimento.
// Cada partícula é um quad instanciado com (posição, velocidade, nascimento, vida, arrasto, gravidade):
// o vertex shader integra a trajetória em forma fechada (arrasto linear + gravidade + vento aparente).
// A CPU só escreve quando nasce uma partícula (buffer circular, envio parcial). Um draw call.
// Tipos: 0 = gota (pequena, brilhante, estica com a velocidade); 1 = névoa (grande, macia);
//        2 = floco de espuma (massa branca com volume, borda irregular).
import * as THREE from 'three';
import { GLSL_ENV, GLSL_OUT } from './env.js';

const STRIDE = 16;

const vertex = /* glsl */`
attribute vec4 iP;   // xyz nascimento, w = instante
attribute vec4 iV;   // xyz velocidade, w = vida
attribute vec4 iS;   // tamanho inicial, tamanho final, arrasto, gravidade
attribute vec4 iK;   // tipo, semente, opacidade, esticamento
uniform float uTime;
uniform vec3 uWind;
varying vec2 vUv;
varying vec4 vK;     // tipo, semente, opacidade, idade 0..1
varying vec3 vDir;   // câmera → partícula
varying float vDist;
void main() {
  float age = uTime - iP.w;
  float a = age / iV.w;
  if (age < 0.0 || a >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float k = iS.z;
  vec3 vt = uWind + vec3(0.0, -9.81 * iS.w / k, 0.0);
  float ex = exp(-k * age);
  vec3 p = iP.xyz + (iV.xyz - vt) * ((1.0 - ex) / k) + vt * age;
  vec3 vel = (iV.xyz - vt) * ex + vt;
  float size = mix(iS.x, iS.y, sqrt(a));
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vec3 vv = (viewMatrix * vec4(vel, 0.0)).xyz;
  float sp = length(vv.xy);
  vec2 dir = sp > 1e-3 ? vv.xy / sp : vec2(0.0, 1.0);
  float st = 1.0 + iK.w * sp;
  mv.xy += (dir * (position.y * st) + vec2(dir.y, -dir.x) * position.x) * (size * 0.5);
  vUv = position.xy;
  vDist = -mv.z;
  // perto da lente a partícula vira um borrão enorme: some antes
  vK = vec4(iK.x, iK.y, iK.z * smoothstep(0.6, 2.6, vDist), a);
  vDir = normalize(p - cameraPosition);
  gl_Position = projectionMatrix * mv;
}
`;

const fragment = /* glsl */`
${GLSL_ENV}
uniform sampler2D uFoamTex;
uniform vec3 uFoamColor;
varying vec2 vUv;
varying vec4 vK;
varying vec3 vDir;
varying float vDist;
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  float type = vK.x, a = vK.w;
  float alpha, shade = 1.0;
  float fade = smoothstep(0.0, 0.07, a) * (1.0 - smoothstep(0.55, 1.0, a));
  float back = max(dot(vDir, uSunDir), 0.0);                 // olhando para o sol: a água em suspensão acende
  float sunUp = clamp(uSunDir.y * 5.0, 0.0, 1.0);
  vec3 light = uAmbient * 0.9 + uSunColor * (0.10 + 0.32 * back * back) * sunUp;
  if (type < 0.5) {
    alpha = (1.0 - r2) * (1.0 - r2);
    light += uSunColor * (0.30 * back * back) * sunUp;
  } else {
    vec2 nuv = vUv * (type > 1.5 ? 0.21 : 0.15) + vK.y * vec2(7.31, 3.17) + vec2(0.0, a * 0.12);
    vec4 n = texture2D(uFoamTex, nuv);
    float r = sqrt(r2);
    if (type > 1.5) {
      // floco de espuma: miolo denso, borda roída pelo relevo, luz de cima
      float edge = r + (0.55 - n.g) * 0.75;
      alpha = 1.0 - smoothstep(0.12, 1.0, edge);
      vec2 g = n.ba - 0.5;
      float top = clamp(0.60 + vUv.y * 0.30 + g.y * 1.6 + g.x * uSunDir.x * 1.2, 0.0, 1.0);
      shade = mix(0.70, 1.04, top) * mix(0.84, 1.0, n.g);
    } else {
      alpha = (1.0 - smoothstep(0.0, 1.0, r)) * (0.45 + 0.75 * n.g);
      shade = 0.94 + 0.06 * vUv.y;
    }
  }
  alpha *= fade * vK.z;
  if (alpha < 0.004) discard;
  vec3 col = uFoamColor * light * shade;
  col = applyFog(col, vDir, vDist);
  gl_FragColor = vec4(col, 1.0);
  ${GLSL_OUT}
  gl_FragColor = vec4(gl_FragColor.rgb * alpha, alpha);
}
`;

export class Particles {
  /** @param {import('./env.js').Environment} env  @param {number} capacity */
  constructor(env, capacity = 4000) {
    this.env = env;
    this.uniforms = { ...env.uniforms, uWind: { value: new THREE.Vector3(0, 0, -4) }, uFoamColor: { value: new THREE.Color(1, 1, 1) } };
    this.material = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, uniforms: this.uniforms,
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.InstancedBufferGeometry(), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this._r0 = { start: 0, count: 0 }; this._r1 = { start: 0, count: 0 };
    this._seed = 0x9e3779b9;
    this.scale = 1;                       // multiplicador de taxa (qualidade)
    this.setCapacity(capacity);
  }

  setCapacity(n) {
    this.capacity = n;
    this.data = new Float32Array(n * STRIDE);
    for (let i = 0; i < n; i++) { this.data[i * STRIDE + 3] = -1e6; this.data[i * STRIDE + 7] = 1; this.data[i * STRIDE + 10] = 1; }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const ib = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1);
    ib.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iP', new THREE.InterleavedBufferAttribute(ib, 4, 0));
    g.setAttribute('iV', new THREE.InterleavedBufferAttribute(ib, 4, 4));
    g.setAttribute('iS', new THREE.InterleavedBufferAttribute(ib, 4, 8));
    g.setAttribute('iK', new THREE.InterleavedBufferAttribute(ib, 4, 12));
    g.instanceCount = n;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.buffer = ib;
    this.head = 0; this._first = -1; this._written = 0; this.spawned = 0;
  }

  /** Aleatório rápido próprio (0..1). Não usa o RNG da simulação: partículas não afetam o jogo. */
  rnd() {
    let x = this._seed; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this._seed = x;
    return (x >>> 0) / 4294967296;
  }
  reseed(s) { this._seed = (s | 0) || 0x9e3779b9; }

  /**
   * Nasce uma partícula (coordenadas de mundo).
   * @param {number} type 0 gota, 1 névoa, 2 floco
   */
  spawn(t, x, y, z, vx, vy, vz, life, size0, size1, drag, grav, type, alpha, stretch) {
    const i = this.head, b = i * STRIDE, D = this.data;
    D[b] = x; D[b + 1] = y; D[b + 2] = z; D[b + 3] = t;
    D[b + 4] = vx; D[b + 5] = vy; D[b + 6] = vz; D[b + 7] = life;
    D[b + 8] = size0; D[b + 9] = size1; D[b + 10] = drag; D[b + 11] = grav;
    D[b + 12] = type; D[b + 13] = this.rnd(); D[b + 14] = alpha; D[b + 15] = stretch;
    if (this._first < 0) this._first = i;
    this._written++;
    this.head = (i + 1) % this.capacity;
    this.spawned++;
  }

  /** Envia para a GPU só o trecho escrito desde o último quadro. */
  flush() {
    if (this._written === 0) return;
    const ur = this.buffer.updateRanges; ur.length = 0;
    if (this._written >= this.capacity) {
      this._r0.start = 0; this._r0.count = this.capacity * STRIDE; ur.push(this._r0);
    } else {
      const first = this._first, end = first + this._written;
      if (end <= this.capacity) { this._r0.start = first * STRIDE; this._r0.count = this._written * STRIDE; ur.push(this._r0); }
      else {
        this._r0.start = first * STRIDE; this._r0.count = (this.capacity - first) * STRIDE; ur.push(this._r0);
        this._r1.start = 0; this._r1.count = (end - this.capacity) * STRIDE; ur.push(this._r1);
      }
    }
    this.buffer.needsUpdate = true;
    this._first = -1; this._written = 0;
  }

  clear() {
    for (let i = 0; i < this.capacity; i++) this.data[i * STRIDE + 3] = -1e6;
    this._first = 0; this._written = this.capacity; this.head = 0;
  }
}
