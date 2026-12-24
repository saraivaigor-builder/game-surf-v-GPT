// MARÉ ALTA — céu procedural: gradiente atmosférico, sol com halo e nuvens suaves.
// Usa a mesma função skyBase() que a água reflete e que a névoa mistura: horizonte sem emenda.
import * as THREE from 'three';
import { GLSL_ENV, GLSL_OUT } from './env.js';

const vertex = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * viewMatrix * vec4(position * 100.0 + cameraPosition, 1.0);
  gl_Position = p.xyww;       // sempre no plano distante
}
`;

const fragment = /* glsl */`
${GLSL_ENV}
uniform sampler2D uNoise;
uniform float uCloud;
uniform vec3 uCloudLit;
uniform vec3 uCloudDark;
uniform float uDisc;
uniform float uStars;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyBase(d);
  float sd = max(dot(d, uSunDir), 0.0);
  // disco e coroa
  float disc = smoothstep(0.99972, 0.99990, sd) * uDisc;
  float corona = (pow(sd, 420.0) * 1.3 + pow(sd, 60.0) * 0.22) * uDisc;
  if (uStars > 0.0) {
    // estrelas: uma por célula sorteada de uma grade na abóbada, ponto pequeno e nítido
    vec2 suv = d.xz / (abs(d.y) + 0.4) * 70.0;
    vec2 g = floor(suv), q = fract(suv) - 0.5;
    float h = fract(sin(dot(g, vec2(127.1, 311.7))) * 43758.5453);
    float pt = (1.0 - smoothstep(0.02, 0.22, length(q))) * step(0.90, h) * (0.3 + 0.7 * fract(h * 37.0));
    col += vec3(0.75, 0.85, 1.0) * (uStars * pt * smoothstep(0.03, 0.3, d.y) * 0.9);
  }
  #ifdef CLOUDS
  float up = max(d.y, 0.0);
  vec2 cuv = d.xz / (d.y + 0.16) * 0.085 + uTime * vec2(0.0007, 0.00025);
  float n = texture2D(uNoise, cuv).a * 0.62 + texture2D(uNoise, cuv * 2.9 + 0.31).b * 0.27 + texture2D(uNoise, cuv * 7.3).a * 0.11;
  float lo = 0.76 - 0.5 * uCloud;
  float cov = smoothstep(lo, lo + 0.2, n) * smoothstep(0.015, 0.16, d.y);
  // iluminação barata: o lado voltado para o sol clareia, a base escurece
  float n2 = texture2D(uNoise, cuv + uSunDir.xz * 0.012).a * 0.62 + texture2D(uNoise, cuv * 2.9 + 0.31 + uSunDir.xz * 0.03).b * 0.27;
  float lit = clamp(0.55 + (n - n2) * 4.5, 0.0, 1.0);
  vec3 ccol = mix(uCloudDark, uCloudLit, lit) * (0.75 + 0.25 * up);
  ccol += uSunColor * (0.10 * pow(sd, 5.0) * (1.0 - cov * 0.5));     // borda prateada perto do sol
  ccol = mix(skyBase(normalize(vec3(d.x, 0.03, d.z))), ccol, smoothstep(0.0, 0.22, d.y) * 0.9 + 0.1);
  col = mix(col, ccol, cov * 0.88);
  disc *= 1.0 - cov * 0.85; corona *= 1.0 - cov * 0.6;
  #endif
  col += uSunColor * (disc * 5.0 + corona);
  gl_FragColor = vec4(col, 1.0);
  ${GLSL_OUT}
}
`;

export class Sky {
  /** @param {import('./env.js').Environment} env */
  constructor(env, clouds = true) {
    this.uniforms = {
      ...env.uniforms,
      uCloud: { value: 0.4 }, uCloudLit: { value: new THREE.Color(1, 1, 1) }, uCloudDark: { value: new THREE.Color(0.6, 0.6, 0.7) },
      uDisc: { value: 1 }, uStars: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, uniforms: this.uniforms,
      defines: clouds ? { CLOUDS: 1 } : {},
      side: THREE.BackSide, depthWrite: false, depthTest: false,
    });
    this.mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -100;
  }
  applyPreset(p) {
    this.uniforms.uCloud.value = p.cloud;
    this.uniforms.uCloudLit.value.copy(p.cloudLit);
    this.uniforms.uCloudDark.value.copy(p.cloudDark);
    this.uniforms.uDisc.value = p.disc ?? 1;
    this.uniforms.uStars.value = p.stars ?? 0;
  }
}
