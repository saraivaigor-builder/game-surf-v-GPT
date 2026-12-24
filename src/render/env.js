// MARÉ ALTA — ambiente: presets de horário, uniformes compartilhados e trechos GLSL comuns.
// Todos os materiais do render referenciam os MESMOS objetos de uniforme (env.uniforms), então
// trocar o horário muda céu, água, espuma, cenário e partículas de uma vez, sem recompilar nada.
import * as THREE from 'three';
import { DEG } from '../core/math.js';

const c3 = (r, g, b) => new THREE.Color(r, g, b);

/**
 * Presets de horário. Cores em espaço linear (o tom final é ACES no renderer).
 * az: azimute do sol em graus, 0 = em cima do mar atrás da onda (contraluz total), 90 = lado +X, 180 = sobre a terra.
 */
export const HORAS = {
  amanhecer: {
    nome: 'Amanhecer', wall: 0.8, wallColor: c3(1.0, 0.42, 0.40), el: 4, az: -34, sun: c3(1.0, 0.56, 0.42), sunI: 2.6,
    zenith: c3(0.09, 0.15, 0.40), mid: c3(0.44, 0.40, 0.62), horizon: c3(1.0, 0.60, 0.50), glow: c3(1.0, 0.40, 0.30), ambient: c3(0.40, 0.38, 0.54),
    deep: c3(0.008, 0.035, 0.065), scatter: c3(0.014, 0.15, 0.17), sss: c3(0.34, 0.88, 0.58), sssI: 0.42,
    foam: c3(1.0, 0.92, 0.92), fog: 0.0011, exposure: 1.02, cloud: 0.44, cloudLit: c3(1.0, 0.60, 0.54), cloudDark: c3(0.34, 0.32, 0.50),
  },
  manha: {
    nome: 'Manhã dourada', wall: 0.3, wallColor: c3(1.0, 0.62, 0.22), el: 15, az: -24, sun: c3(1.0, 0.74, 0.46), sunI: 3.3,
    zenith: c3(0.07, 0.22, 0.60), mid: c3(0.34, 0.52, 0.80), horizon: c3(0.90, 0.74, 0.58), glow: c3(1.0, 0.50, 0.18), ambient: c3(0.42, 0.50, 0.64),
    deep: c3(0.004, 0.040, 0.070), scatter: c3(0.010, 0.20, 0.19), sss: c3(0.16, 0.95, 0.50), sssI: 0.30,
    foam: c3(1.0, 0.97, 0.93), fog: 0.00075, exposure: 0.94, cloud: 0.34, cloudLit: c3(1.0, 0.86, 0.72), cloudDark: c3(0.55, 0.52, 0.62),
  },
  'meio-dia': {
    nome: 'Meio-dia tropical', el: 58, az: 28, sun: c3(1.0, 0.97, 0.90), sunI: 3.4,
    zenith: c3(0.05, 0.20, 0.66), mid: c3(0.22, 0.48, 0.88), horizon: c3(0.60, 0.78, 0.94), glow: c3(0.9, 0.9, 0.85), ambient: c3(0.42, 0.56, 0.78),
    deep: c3(0.0, 0.06, 0.13), scatter: c3(0.0, 0.30, 0.31), sss: c3(0.10, 0.95, 0.70), sssI: 0.24,
    foam: c3(1.0, 1.0, 1.0), fog: 0.00045, exposure: 0.92, cloud: 0.3, cloudLit: c3(1.0, 1.0, 1.0), cloudDark: c3(0.62, 0.68, 0.78),
  },
  tarde: {
    nome: 'Fim de tarde', wall: 0.7, wallColor: c3(1.0, 0.42, 0.06), el: 8.5, az: 38, sun: c3(1.0, 0.55, 0.26), sunI: 3.1,
    zenith: c3(0.10, 0.17, 0.44), mid: c3(0.42, 0.40, 0.62), horizon: c3(1.0, 0.58, 0.32), glow: c3(1.0, 0.42, 0.14), ambient: c3(0.36, 0.36, 0.52),
    deep: c3(0.012, 0.045, 0.075), scatter: c3(0.02, 0.17, 0.17), sss: c3(0.34, 0.92, 0.40), sssI: 0.34,
    foam: c3(1.0, 0.93, 0.88), fog: 0.0009, exposure: 0.96, cloud: 0.5, cloudLit: c3(1.0, 0.66, 0.46), cloudDark: c3(0.42, 0.36, 0.5),
  },
  'por-do-sol': {
    nome: 'Pôr do sol', wall: 1.0, wallColor: c3(1.0, 0.36, 0.035), el: 6, az: 11, sun: c3(1.0, 0.50, 0.19), sunI: 3.8,
    zenith: c3(0.07, 0.12, 0.36), mid: c3(0.52, 0.36, 0.48), horizon: c3(1.0, 0.50, 0.20), glow: c3(1.0, 0.38, 0.09), ambient: c3(0.36, 0.33, 0.46),
    deep: c3(0.010, 0.036, 0.060), scatter: c3(0.02, 0.15, 0.15), sss: c3(0.62, 0.95, 0.28), sssI: 0.62,
    foam: c3(1.0, 0.90, 0.80), fog: 0.001, exposure: 1.0, cloud: 0.55, cloudLit: c3(1.0, 0.56, 0.30), cloudDark: c3(0.34, 0.27, 0.42),
  },
  // noite: o "sol" são os refletores da praia (vêm da terra, por cima da areia); sem disco, com estrelas
  noite: {
    nome: 'Noite com refletores', el: 21, az: 198, sun: c3(0.80, 0.90, 1.0), sunI: 1.7,
    zenith: c3(0.004, 0.008, 0.030), mid: c3(0.008, 0.016, 0.050), horizon: c3(0.018, 0.032, 0.080), glow: c3(0, 0, 0), ambient: c3(0.055, 0.08, 0.14),
    deep: c3(0.001, 0.006, 0.012), scatter: c3(0.006, 0.075, 0.085), sss: c3(0.2, 0.9, 0.8), sssI: 0.10,
    foam: c3(0.92, 0.97, 1.0), fog: 0.0012, exposure: 1.18, cloud: 0.25, cloudLit: c3(0.05, 0.065, 0.11), cloudDark: c3(0.012, 0.018, 0.04),
    disc: 0, stars: 1, front: 0.36, agua: 0.5,
  },
  nublado: {
    nome: 'Nublado', el: 48, az: -40, sun: c3(0.9, 0.92, 0.95), sunI: 0.55,
    zenith: c3(0.38, 0.42, 0.47), mid: c3(0.54, 0.58, 0.62), horizon: c3(0.68, 0.71, 0.73), glow: c3(0.3, 0.3, 0.3), ambient: c3(0.62, 0.66, 0.70),
    deep: c3(0.012, 0.06, 0.07), scatter: c3(0.03, 0.20, 0.18), sss: c3(0.16, 0.62, 0.48), sssI: 0.5,
    foam: c3(0.95, 0.97, 0.98), fog: 0.0016, exposure: 0.98, cloud: 1.0, cloudLit: c3(0.78, 0.80, 0.82), cloudDark: c3(0.48, 0.51, 0.55),
  },
};

/** Apelidos aceitos em conditions.hour / conditions.hora. */
export const HORA_ALIAS = { 'meio_dia': 'meio-dia', meiodia: 'meio-dia', 'por_do_sol': 'por-do-sol', entardecer: 'por-do-sol', manhã: 'manha' };
/** @returns {string} chave válida de HORAS (padrão: 'manha') */
export function horaKey(h) {
  if (h && HORAS[h]) return h;
  if (h && HORA_ALIAS[h]) return HORA_ALIAS[h];
  return 'manha';
}

export class Environment {
  constructor() {
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.uniforms = {
      uTime: { value: 0 },                       // tempo visual (s)
      uSunDir: { value: this.sunDir },
      uSunColor: { value: new THREE.Color() },   // já multiplicada pela intensidade
      uSkyZenith: { value: new THREE.Color() },
      uSkyHorizon: { value: new THREE.Color() },
      uSkyMid: { value: new THREE.Color() },
      uSunGlow: { value: new THREE.Color() },
      uAmbient: { value: new THREE.Color() },
      uFogDensity: { value: 0.0008 },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uVignette: { value: 0 },
      uNoise: { value: null },
      uFoamTex: { value: null },
    };
    this.preset = HORAS.manha;
    this.hora = 'manha';
  }

  /** @param {string} hora chave de HORAS  @param {object} [over] substituições pontuais (ex.: {az: 10}) */
  apply(hora, over) {
    const key = horaKey(hora), base = HORAS[key];
    const p = over ? { ...base, ...over } : base;
    this.preset = p; this.hora = key;
    const el = p.el * DEG, az = p.az * DEG;
    this.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    const u = this.uniforms;
    u.uSunColor.value.copy(p.sun).multiplyScalar(p.sunI);
    u.uSkyZenith.value.copy(p.zenith);
    u.uSkyHorizon.value.copy(p.horizon);
    u.uSkyMid.value.copy(p.mid);
    u.uSunGlow.value.copy(p.glow);
    u.uAmbient.value.copy(p.ambient);
    u.uFogDensity.value = p.fog;
    return p;
  }
}

/** Declarações + funções comuns a todos os fragment shaders do render. */
export const GLSL_ENV = /* glsl */`
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSkyMid;
uniform vec3 uSunGlow;
uniform vec3 uAmbient;
uniform float uFogDensity;
uniform vec2 uResolution;
uniform float uVignette;

// Céu sem nuvens nem disco: é o que a água reflete e o que a névoa mistura.
vec3 skyBase(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.2, h));
  c = mix(c, uSkyZenith, smoothstep(0.08, 0.85, h));
  float sd = max(dot(d, uSunDir), 0.0);
  float sd2 = sd * sd, sd8 = sd2 * sd2 * sd2 * sd2;
  c += uSunGlow * (0.16 * sd2 * sd + 0.30 * sd8 * sd8) * (1.0 - 0.5 * h);
  return c;
}

// Névoa atmosférica: mistura para a cor do céu no horizonte daquela direção.
vec3 applyFog(vec3 col, vec3 dir, float dist) {
  float f = 1.0 - exp(-dist * uFogDensity);
  vec3 fc = skyBase(normalize(vec3(dir.x, 0.035, dir.z)));
  return mix(col, fc, f);
}

// Vinheta leve (só nos níveis altos; uVignette = 0 desliga).
vec3 vignette(vec3 col) {
  vec2 q = gl_FragCoord.xy / uResolution - 0.5;
  float v = dot(q, q);
  return col * (1.0 - uVignette * v * (0.9 + 1.6 * v));
}
`;

/** Fecho comum: vinheta + tom + espaço de cor do renderer. */
export const GLSL_OUT = /* glsl */`
  gl_FragColor.rgb = vignette(gl_FragColor.rgb);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
