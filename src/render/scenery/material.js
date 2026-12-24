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
//   6 MACICO   morro, ilha, costão, serra: a COR DO VÉRTICE É A DA ROCHA; a mata vem de uMata1/uMata2 e a fronteira
//              entre as duas é decidida no PIXEL (borda recortada, sem degradê de vértice). tipo = 6 + 0,9·ao
//              (ao: 0 fundo de grota … 1 espigão), par = mata 0..1 (acima de 1: casario na encosta, par − 1 =
//              densidade), u = "ar" (distância atmosférica extra do plano de fundo), v = exposição ao mar.
//
// Luz: difusa com meia-volta, ambiente de céu mais o clarão do horizonte do lado do sol, e CONTORNO ACESO contra o
// sol (a borda da silhueta pega luz rasante). Perspectiva aérea: atmosfera exponencial em altura (densa junto ao mar,
// limpa nos cumes) com a MESMA densidade da água ao nível do mar — a base do morro some na bruma da água e o topo
// fica escuro contra o céu; a cor da bruma sobe pelo céu com o olhar, então nunca clareia mais que o céu atrás.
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
uniform float uNevoa;     // densidade da bruma ao nível do mar, relativa à da água (1 = igual)
uniform vec3 uMata1;      // paleta da mata da praia (maciços)
uniform vec3 uMata2;
varying vec3 vPos;
varying vec3 vL;
varying vec3 vN;
varying vec3 vC;
varying vec4 vM;

float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

void main() {
  float tipo = vM.x;
  vec3 N = normalize(vN), Ng = N;
  vec3 dv = vPos - cameraPosition;
  float dist = length(dv);
  vec3 V = dv / dist;
  vec4 n1 = texture2D(uNoise, vL.xz * 0.011 + vL.y * 0.004);
  vec4 n2 = texture2D(uNoise, vL.xz * 0.047 + 0.3);
  vec3 alb = vC, emis = vec3(0.0);
  float trans = 0.0, espelho = 0.0, urb = 0.0, dif = 0.30, ar = 0.0, borda = 0.0, sala = 0.0;
  float contra = max(dot(V, uSunDir), 0.0);                 // 1 = olhando direto contra o sol

  if (tipo > 5.5) {
    // ── maciço: rocha (cor do vértice) e mata (paleta da praia) separadas no pixel ──
    float cas = clamp(vM.y - 1.0, 0.0, 1.0), mata = min(vM.y, 1.0), ao = clamp((tipo - 6.0) / 0.9, 0.0, 1.0);
    ar = vM.z; borda = 1.0;
    float perto = exp(-dist / 650.0);
    vec4 m1 = texture2D(uNoise, mat2(0.8, -0.6, 0.6, 0.8) * vL.xz * 0.0029 + vL.y * 0.0012);     // manchas (350 m)
    vec4 m2 = texture2D(uNoise, mat2(0.6, 0.8, -0.8, 0.6) * vL.xz * 0.0137 + vL.y * 0.004);      // grupos de copas (70 m)
    vec4 n3 = texture2D(uNoise, vL.xz * 0.11 + vL.y * 0.05);                                     // copas (9 m)
    // fronteira no pixel: a mata sobe pelas fendas e a rocha aparece em placas
    float mk = smoothstep(0.42, 0.56, mata + (m2.a - 0.5) * 0.66 + (m1.b - 0.5) * 0.34);
    // rocha: estrias de escorrimento (compridas na vertical), manchas de umidade, placas claras
    float e1 = texture2D(uNoise, vec2((vL.x + vL.z) * 0.019, vL.y * 0.0017 + (vL.x - vL.z) * 0.0011)).a;
    float e2 = texture2D(uNoise, vec2((vL.x - vL.z) * 0.052 + 0.37, vL.y * 0.0045)).b;
    vec3 rocha = vC * (0.50 + 0.86 * e1) * (0.80 + 0.40 * e2);
    rocha *= 1.0 - 0.42 * smoothstep(0.52, 0.74, m2.b) * smoothstep(0.35, 0.65, e1);
    rocha = mix(rocha, rocha * vec3(1.22, 1.16, 1.04), smoothstep(0.60, 0.82, m1.a) * 0.6);
    rocha *= 0.74 + 0.26 * ao;
    // mata: dois verdes em manchas largas, copas em duas escalas, copa nova amarelada, grota escura
    vec3 verde = mix(uMata1, uMata2, smoothstep(0.28, 0.72, m1.a * 0.55 + m2.b * 0.45));
    verde *= (0.60 + 0.80 * m2.b) * mix(1.0, 0.55 + 0.9 * n3.b, perto);
    verde = mix(verde, verde * vec3(1.55, 1.40, 0.82), smoothstep(0.62, 0.82, m2.a) * 0.45);
    verde *= 0.50 + 0.62 * ao;
    if (cas > 0.01) {
      // casario na encosta: de perto, casas em grão; de longe, a mata clareia para o tom médio do casario
      vec2 q = vL.xz / 7.5 + vec2(0.0, vL.y / 5.0), id = floor(q), f = fract(q);
      float aa = clamp(1.3 - max(fwidth(q.x), fwidth(q.y)) * 1.6, 0.0, 1.0), h = hash21(id);
      float casa = step(1.0 - 0.72 * cas, h) * smoothstep(0.08, 0.16, f.x) * smoothstep(0.92, 0.84, f.x) * smoothstep(0.10, 0.20, f.y) * smoothstep(0.90, 0.80, f.y);
      vec3 parede = mix(vec3(0.34, 0.19, 0.12), vec3(0.52, 0.50, 0.46), step(0.55, fract(h * 13.7)));
      float k = mix(0.72 * cas * 0.62, casa, aa) * mk;
      verde = mix(verde, parede, k);
      emis = vec3(1.0, 0.66, 0.32) * (mix(0.10 * cas, casa * step(0.62, fract(h * 5.3)), aa) * mk * uLuzes * 0.5);
    }
    alb = mix(rocha, verde, mk);
    N = normalize(N + vec3(m2.x - 0.5, 0.0, m2.y - 0.5) * (1.1 * mk + 0.45 * (1.0 - mk)) + vec3(n3.x - 0.5, 0.0, n3.y - 0.5) * (1.2 * mk * perto));
    trans = 0.06 * mk; dif = 0.62;
    float mar = vM.w;
    if (mar > 0.01) {
      // faixa lavada e linha de espuma no pé: crescem com a distância para continuarem sendo uma linha na tela
      float hb = 0.8 + dist * 0.0030;
      float onda = 0.5 + 0.5 * sin(uTime * 0.85 + vL.x * 0.045 + vL.z * 0.06 + n1.a * 6.0);
      alb *= 1.0 - 0.55 * mar * smoothstep(3.6 * hb, 0.9 * hb, vL.y);
      float esp = mar * smoothstep(hb * (0.8 + 0.9 * onda), 0.12 * hb, vL.y) * smoothstep(0.20, 0.52, n2.b + 0.30 * onda);
      alb = mix(alb, vec3(0.80, 0.84, 0.86), esp);
    }
  } else if (tipo < 0.5) {
    // ── terreno baixo (restinga, jundu, mata de planície, falésia): cor do vértice com relevo de copa ──
    float mata = vM.y, rocha = 1.0 - mata;
    ar = vM.z; borda = 0.6;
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
    // ── fachada: varandas em faixa (sombra e vidro por andar), pilares só de perto; longe vira tom médio, sem grade ──
    vec2 w = vM.zw, f = fract(w), id = floor(w);
    float aaY = clamp(1.25 - fwidth(w.y) * 2.4, 0.0, 1.0), aaX = clamp(1.25 - fwidth(w.x) * 2.4, 0.0, 1.0);
    float banda = smoothstep(0.24, 0.32, f.y) * smoothstep(0.90, 0.82, f.y);
    float pilar = smoothstep(0.05, 0.11, f.x) * smoothstep(0.95, 0.89, f.x);
    float jan = banda * mix(1.0, pilar, aaX);
    float h = hash21(id + vM.y * 91.7);
    alb *= 1.02 + 0.26 * hash21(vec2(vM.y * 37.3, 1.7));
    vec3 vidro = vec3(0.030, 0.042, 0.055) + 0.14 * uSkyMid;
    alb = mix(alb, vidro, mix(0.26, jan * 0.78, aaY));
    // janelas acesas: poucas ao pôr do sol, mais à noite; sem resolução de janela, só o brilho médio
    float fr = (0.09 + 0.40 * smoothstep(0.5, 1.0, uLuzes)) * step(0.004, uLuzes), aa = aaY * aaX;
    vec3 luz = mix(vec3(1.0, 0.70, 0.38), vec3(0.82, 0.90, 1.0), step(0.82, fract(h * 7.31)));
    emis = luz * (mix(fr * 0.30, jan * step(1.0 - fr, h), aa) * (0.45 + 0.9 * uLuzes));
    urb = 0.35; sala = 0.22;
  } else if (tipo < 3.5) {
    emis = vC * vM.y * uLuzes * 3.0;
    urb = 0.2;
  } else if (tipo < 4.5) {
    // ── copa e folha: relevo fino e luz atravessando contra o sol ──
    N = normalize(N + vec3(n2.x - 0.5, n2.b - 0.5, n2.y - 0.5) * 0.9);
    alb *= 0.72 + 0.56 * n2.b;
    trans = 0.10 + 0.25 * vM.w; dif = 0.45;
    urb = 0.25; ar = vM.z; borda = 0.5 + vM.w;
  } else {
    // ── água parada: espelho do céu tingido ──
    N = normalize(vec3((n2.x - 0.5) * 0.08, 1.0, (n2.y - 0.5) * 0.08));
    alb = uAgua * 0.22;
    espelho = 0.08 + 0.80 * pow(1.0 - max(dot(-V, N), 0.0), 3.0);
  }

  float ndl = dot(N, uSunDir);
  float sunUp = clamp(uSunDir.y * 5.0, 0.0, 1.0) * (1.0 - uNoite);
  float dl = max((ndl + 0.22) / 1.22, 0.0);                 // meia-volta: a face de lado não cai direto no preto
  vec3 solH = normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + vec3(1e-4, 0.0, 0.0));
  // ambiente: céu por cima e, do lado do sol, o clarão do horizonte (face de sombra fria, face de luz quente)
  // (a face a prumo ainda recebe a faixa clara do horizonte e o rebatido do mar)
  vec3 amb = uAmbient * (0.40 + 0.24 * N.y) + uSkyHorizon * ((0.08 * (0.5 + 0.5 * dot(N, solH)) + 0.09 * (1.0 - abs(N.y))) * (1.0 - uNoite));
  amb += uSkyHorizon * (sala * (1.0 - uNoite));            // fachada: de frente para o mar, recebe o céu baixo e o rebatido da água
  vec3 col = alb * (uSunColor * ((dl * dif + trans * max(-ndl, 0.0)) * sunUp) + amb);
  // contorno aceso: contra o sol, a borda da silhueta (normal de perfil) pega a luz rasante
  // (com a normal da malha, sem o relevo de ruído: senão a borda vira sal grosso espalhado pela encosta)
  float fres = 1.0 - max(dot(Ng, -V), 0.0), f2 = fres * fres;
  col += uSunColor * (borda * f2 * fres * contra * contra * contra * smoothstep(-0.40, 0.12, ndl) * 0.80 * sunUp);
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
  // perspectiva aérea em camadas: atmosfera exponencial em altura. Ao nível do mar a densidade é a da água (a base do
  // morro some na mesma bruma); o raio que sobe atravessa ar cada vez mais limpo e o cume fica escuro contra o céu
  float qy = max(vPos.y, 0.0) / 75.0;
  float hk = (1.0 - exp(-qy)) / max(qy, 0.001);
  float T = exp(-uFogDensity * uNevoa * dist * (1.0 + ar) * mix(0.14, 1.0, hk));
  vec3 bruma = skyBase(normalize(vec3(V.x, 0.035 + 1.5 * max(V.y, 0.0), V.z)));
  col = col * T + bruma * (1.0 - T);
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
    uLuzes: { value: 0 }, uNoite: { value: 0 }, uNevoa: { value: 0.9 },
    uFoco: { value: new THREE.Vector4(0, 0, 0, 0) }, uFocoCor: { value: new THREE.Color(0, 0, 0) },
    uAgua: { value: new THREE.Color(0.1, 0.4, 0.4) },
    uMata1: { value: new THREE.Color(0.016, 0.062, 0.028) }, uMata2: { value: new THREE.Color(0.046, 0.118, 0.030) },
  };
  const solido = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, side: THREE.DoubleSide });
  const luzes = new THREE.ShaderMaterial({
    vertexShader: vertexLuz, fragmentShader: fragmentLuz, uniforms,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, transparent: true,
  });
  return { solido, luzes, uniforms };
}
