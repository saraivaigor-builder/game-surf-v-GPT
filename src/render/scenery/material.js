// MARÉ ALTA — cenário: materiais. Um material opaco para o litoral inteiro (terreno, areia, prédios, adereços)
// e um de pontos aditivos para as luzes da noite. Os dois usam GLSL_ENV/GLSL_OUT: sol, céu, névoa, tom e
// vinheta saem dos MESMOS uniformes do céu e da água, então o cenário acompanha a hora do dia sem recompilar.
//
// aM = (tipo, par, u, v):
//   0 TERRENO  par = mata (0 rocha nua … 1 copa fechada), v = exposição ao mar (faixa molhada + espuma na base)
//   1 AREIA    par = molhada (1 na linha d'água … 0 seca),  v = luz urbana (calçadão aceso à noite)
//   2 FACHADA  par = semente do prédio, (u, v) = vão e andar (malha de janelas; emissivas quando uLuzes > 0)
//   3 LISO     par = emissivo (lâmpada, refletor)
//   4 COPA     par = balanço com o vento (0 pé … 1 ponta), v = translucidez (folha contra o sol)
//   5 AGUA     água parada (rio, lagoa): espelho do céu tingido por uAgua
import * as THREE from 'three';
import { GLSL_ENV, GLSL_OUT } from '../env.js';

const vertex = /* glsl */`
attribute vec3 color;
attribute vec4 aM;
uniform float uTime;
varying vec3 vPos;
varying vec3 vL;
varying vec3 vN;
varying vec3 vC;
varying vec4 vM;
void main() {
  vec3 p = position;
  // copas e folhas de coqueiro balançam (o resto do litoral não se mexe)
  float bal = step(3.5, aM.x) * step(aM.x, 4.5) * aM.y;
  float ph = position.x * 0.21 + position.z * 0.17;
  p.x += sin(uTime * 1.25 + ph) * 0.28 * bal;
  p.y += sin(uTime * 1.9 + ph * 1.7) * 0.10 * bal;
  p.z += cos(uTime * 1.05 + ph * 1.3) * 0.20 * bal;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vPos = wp.xyz; vL = position; vN = normalize(mat3(modelMatrix) * normal); vC = color; vM = aM;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const fragment = /* glsl */`
${GLSL_ENV}
uniform sampler2D uNoise;
uniform float uLuzes;     // 0 dia … 1 noite: janelas, postes, calçadão
uniform float uNoite;     // 1 quando o "sol" do ambiente são os refletores da praia (não ilumina morro a 2 km)
uniform vec4 uFoco;       // refletor da praia: xyz no espaço do cenário, w = alcance (m); w = 0 desliga
uniform vec3 uFocoCor;
uniform vec3 uAgua;       // cor da água rasa da praia (rio, lagoa)
uniform float uNevoa;     // quanto da névoa do ambiente o cenário recebe
varying vec3 vPos;
varying vec3 vL;
varying vec3 vN;
varying vec3 vC;
varying vec4 vM;

float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

void main() {
  float tipo = vM.x;
  vec3 N = normalize(vN);
  vec3 dv = vPos - cameraPosition;
  float dist = length(dv);
  vec3 V = dv / dist;
  vec4 n1 = texture2D(uNoise, vL.xz * 0.011 + vL.y * 0.004);
  vec4 n2 = texture2D(uNoise, vL.xz * 0.047 + 0.3);
  vec3 alb = vC, emis = vec3(0.0), refl = vec3(0.0);
  float trans = 0.0, espelho = 0.0, urb = 0.0, dif = 0.30;

  if (tipo < 0.5) {
    // ── terreno: mata com relevo de copa, rocha com estrias de escorrimento, base molhada com espuma ──
    float mata = vM.y, rocha = 1.0 - mata;
    float perto = exp(-dist / 650.0);                       // copas individuais só de perto (longe viram mancha)
    // três escalas giradas entre si (a textura de ruído é pequena e ladrilha: sem o giro o morro vira xadrez)
    vec4 m1 = texture2D(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * vL.xz * 0.0029 + vL.y * 0.0012);     // manchas de mata (350 m)
    vec4 m2 = texture2D(uNoise, mat2(0.6, 0.8, -0.8, 0.6) * vL.xz * 0.0137 + vL.y * 0.004);      // grupos de copas (70 m)
    vec4 n3 = texture2D(uNoise, vL.xz * 0.11 + vL.y * 0.05);                                     // copas (9 m)
    N = normalize(N + vec3(m2.x - 0.5, 0.0, m2.y - 0.5) * (1.1 * mata + 0.35 * rocha) + vec3(n3.x - 0.5, 0.0, n3.y - 0.5) * (1.2 * mata * perto));
    float estria = texture2D(uNoise, vec2(vL.x + vL.z, vL.x - vL.z) * 0.017 + vec2(0.0, vL.y * 0.004)).a;
    float copas = (0.56 + 0.84 * m1.a) * (0.66 + 0.68 * m2.b) * mix(1.0, 0.55 + 0.9 * n3.b, perto);
    alb *= mix((0.72 + 0.56 * estria) * (0.86 + 0.28 * m2.b), copas, mata);
    alb = mix(alb, alb * vec3(1.5, 1.42, 0.85), mata * smoothstep(0.60, 0.80, m2.a) * 0.5);       // copas novas, verde-amareladas
    trans = 0.05 * mata; dif = 0.50;
    float mar = vM.w;
    if (mar > 0.01) {
      float onda = 0.5 + 0.5 * sin(uTime * 0.85 + vL.x * 0.045 + vL.z * 0.06 + n1.a * 6.0);
      alb *= 1.0 - 0.5 * mar * smoothstep(4.0, 0.4, vL.y);
      float esp = mar * smoothstep(0.7 + 1.5 * onda, 0.05, vL.y) * smoothstep(0.30, 0.62, n2.b + 0.28 * onda);
      alb = mix(alb, vec3(0.80, 0.84, 0.86), esp);
    }
  } else if (tipo < 1.5) {
    // ── areia: grão, faixa molhada que espelha o céu, renda de espuma na beira ──
    float molhada = vM.y;
    alb *= 0.90 + 0.20 * n2.b;
    alb *= mix(1.0, 0.50, molhada);
    N = normalize(N + vec3(n2.x - 0.5, 0.0, n2.y - 0.5) * 0.12);
    espelho = molhada * (0.05 + 0.55 * pow(1.0 - max(dot(-V, N), 0.0), 4.0));
    float vai = 0.5 + 0.5 * sin(uTime * 0.6 + vL.x * 0.035 + n1.a * 5.0);
    float esp = smoothstep(0.16 + 0.30 * vai, 0.0, vL.y) * step(0.4, molhada) * smoothstep(0.30, 0.55, n2.b + 0.25 * vai);
    alb = mix(alb, vec3(0.86, 0.88, 0.88), esp * 0.9);
    espelho *= 1.0 - esp;
    urb = vM.w;
  } else if (tipo < 2.5) {
    // ── fachada: malha de janelas; de dia vidro escuro, do pôr do sol em diante uma parte acende ──
    vec2 w = vM.zw, f = fract(w), id = floor(w);
    float px = max(fwidth(w.x), fwidth(w.y));
    float aa = clamp(1.45 - px * 1.5, 0.0, 1.0);
    float jan = smoothstep(0.13, 0.20, f.x) * smoothstep(0.87, 0.80, f.x) * smoothstep(0.22, 0.30, f.y) * smoothstep(0.84, 0.76, f.y);
    float h = hash21(id + vM.y * 91.7);
    float acesa = step(1.0 - 0.60 * uLuzes, h) * step(0.004, uLuzes);
    vec3 vidro = vec3(0.030, 0.042, 0.055) + 0.10 * uSkyMid;
    alb = mix(alb, vidro, jan * 0.85 * aa + 0.34 * (1.0 - aa));
    vec3 luz = mix(vec3(1.0, 0.70, 0.38), vec3(0.82, 0.90, 1.0), step(0.82, fract(h * 7.31)));
    emis = luz * (jan * acesa * aa + 0.26 * uLuzes * (1.0 - aa)) * (0.55 + 0.9 * uLuzes);
    urb = 0.35;
  } else if (tipo < 3.5) {
    emis = vC * vM.y * uLuzes * 3.0;
    urb = 0.2;
  } else if (tipo < 4.5) {
    // ── copa e folha: relevo fino e luz atravessando contra o sol ──
    N = normalize(N + vec3(n2.x - 0.5, n2.b - 0.5, n2.y - 0.5) * 0.9);
    alb *= 0.72 + 0.56 * n2.b;
    trans = 0.10 + 0.25 * vM.w; dif = 0.45;
    urb = 0.25;
  } else {
    // ── água parada: espelho do céu tingido ──
    N = normalize(vec3((n2.x - 0.5) * 0.08, 1.0, (n2.y - 0.5) * 0.08));
    alb = uAgua * 0.22;
    espelho = 0.08 + 0.80 * pow(1.0 - max(dot(-V, N), 0.0), 3.0);
  }

  float ndl = dot(N, uSunDir);
  float sunUp = clamp(uSunDir.y * 5.0, 0.0, 1.0) * (1.0 - uNoite);
  vec3 col = alb * (uSunColor * ((max(ndl, 0.0) * dif + trans * max(-ndl, 0.0)) * sunUp) + uAmbient * (0.42 + 0.22 * N.y));
  if (uFoco.w > 0.0) {
    // refletor de surfe noturno: clareia areia, pedra e gente perto do poste
    vec3 Lf = uFoco.xyz - vL;
    float d2 = dot(Lf, Lf), at = 1.0 / (1.0 + d2 / (uFoco.w * uFoco.w));
    col += alb * uFocoCor * (at * at * (0.25 + 0.75 * max(dot(N, Lf * inversesqrt(d2)), 0.0)));
  }
  col += alb * vec3(1.0, 0.60, 0.28) * (urb * uLuzes * 0.34);
  if (espelho > 0.0) {
    vec3 R = reflect(V, N); R.y = abs(R.y) + 0.02;
    col = mix(col, skyBase(normalize(R)), espelho);
  }
  col += emis;
  // névoa: mais densa junto ao mar e no fundo dos vales, mais limpa nos cumes (camadas de serra)
  float fk = uNevoa * (0.50 + 0.80 * exp(-max(vPos.y, 0.0) / 150.0));
  col = applyFog(col, V, dist * fk);
  gl_FragColor = vec4(col, 1.0);
  ${GLSL_OUT}
}
`;

const vertexLuz = /* glsl */`
attribute vec3 color;
attribute vec2 aS;
uniform float uTime;
uniform vec2 uResolution;
uniform float uLuzes;
varying vec3 vC;
varying float vK;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 mv = viewMatrix * wp;
  gl_Position = projectionMatrix * mv;
  float px = abs(aS.x) * projectionMatrix[1][1] * uResolution.y * 0.5 / max(gl_Position.w, 0.1);
  // longe, a lâmpada não some: vira um ponto de 1,6 px com a energia que teria
  float mn = 1.6;
  vK = min(1.0, (px * px) / (mn * mn));
  gl_PointSize = clamp(px, mn, 56.0);
  float pisca = 0.86 + 0.14 * sin(uTime * 2.3 + aS.y * 7.0) * sin(uTime * 0.71 + aS.y * 3.0);
  vC = color * pisca;
  // tamanho negativo = luz de longe (casario na encosta a mais de um quilômetro): só aparece com o céu escuro;
  // ao pôr do sol, contra o morro ainda iluminado, viraria sal grosso na silhueta
  float liga = aS.x < 0.0 ? smoothstep(0.70, 0.98, uLuzes) : smoothstep(0.02, 0.5, uLuzes);
  vK = mix(vK, 1.0, 0.35) * liga;
}
`;
const fragmentLuz = /* glsl */`
${GLSL_ENV}
uniform float uNevoa;
varying vec3 vC;
varying float vK;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float r2 = dot(q, q) * 4.0;
  float a = exp(-r2 * 5.5) + 0.22 * max(0.0, 1.0 - r2);
  gl_FragColor = vec4(vC * (a * vK), 1.0);
  ${GLSL_OUT}
}
`;

/** Intensidade das luzes artificiais por hora (0 apagadas … 1 noite). */
export const LUZES_HORA = { amanhecer: 0.30, manha: 0, 'meio-dia': 0, tarde: 0.06, 'por-do-sol': 0.62, noite: 1, nublado: 0.05 };

/** @param {import('../env.js').Environment} env */
export function criaMateriais(env) {
  const uniforms = {
    ...env.uniforms,
    uLuzes: { value: 0 }, uNoite: { value: 0 }, uNevoa: { value: 0.42 },
    uFoco: { value: new THREE.Vector4(0, 0, 0, 0) }, uFocoCor: { value: new THREE.Color(0, 0, 0) },
    uAgua: { value: new THREE.Color(0.1, 0.4, 0.4) },
  };
  const solido = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, side: THREE.DoubleSide });
  const luzes = new THREE.ShaderMaterial({
    vertexShader: vertexLuz, fragmentShader: fragmentLuz, uniforms,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, transparent: true,
  });
  return { solido, luzes, uniforms };
}
