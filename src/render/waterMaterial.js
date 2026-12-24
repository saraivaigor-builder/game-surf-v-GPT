// MARÉ ALTA — shader da água (onda + oceano, a mesma folha).
// Modelo: corpo da água por espessura (transmitância) + espalhamento subsuperficial contra o sol,
// reflexo do céu por Fresnel, brilho especular, marolas e veios que sobem a face com o fluxo, espuma com
// relevo iluminado, interior do tubo ocluso com luz vazando pelo lábio fino, sombra analítica do surfista,
// espuma de contato da prancha, e o plano em frente espelhando a parede (a faixa escura que marca a base).
//
// Custo por pixel, por nível (define QUALITY; nenhum laço e nenhum ruído procedural no fragmento — todo o
// ruído vem de duas texturas 256² pré-calculadas):
//   0 'baixo': 3 buscas — veios (s1), marola (n1), espuma (f1). Sombra do surfista com 2 manchas.
//   1 'medio': 6 buscas — + veios largos (s2), 2ª marola (n2), 2ª camada de espuma (f2).
//   2 'alto' : 8 buscas — + 3ª camada de espuma que "ferve" (f3) e manchas de espuma solta (cl).
// Não há `discard`: a ponta do lábio é uma borda inteira com dedos de espuma pintados (s1/s2, nenhuma busca própria).
//
// Fim da onda (rodada 5): `vK` é a presença da onda naquele x (1 onde se surfa, 0 além do corredor de surfe ou
// depois que a onda acabou — trapézio `uWaveX`, o mesmo de WaveMesh.fadeAt, calculado por vértice). Com vK = 0 a
// folha é só mar: tudo que desenhava a "linha" da onda (vinco e reflexo da parede na base, água fina atrás da crista,
// pele do lábio, diferença entre o plano em frente e o mar atrás) sai de cena. Com vK = 1 nada muda.
import * as THREE from 'three';
import { GLSL_ENV, GLSL_OUT } from './env.js';

const vertex = /* glsl */`
attribute vec4 aA;   // qf (coordenada de fluxo, m), u (−1..3), espuma, espessura (m)
attribute vec4 aB;   // oclusão do tubo, aeração, lençol do lábio, face lisa (sig)
uniform float uTime;
uniform sampler2D uFoamTex;
uniform float uFoamRelief;
uniform vec4 uWaveX;   // presença da onda em x: sobe em [x, y], cai em [z, w] (m)
varying vec3 vPos;
varying vec3 vN;
varying vec4 vA;
varying vec4 vB;
varying float vK;
void main() {
  vec3 p = position;
  vK = smoothstep(uWaveX.x, uWaveX.y, p.x) * (1.0 - smoothstep(uWaveX.z, uWaveX.w, p.x));
  #ifdef FOAM_RELIEF
  // pilha de espuma com volume: desloca ao longo da normal onde a espuma é espessa
  float body = smoothstep(0.55, 1.15, aA.z * vK) * (1.0 - aB.z);
  if (body > 0.001) {
    vec2 fuv = vec2(p.x, aA.x) * 0.13;
    float h = textureLod(uFoamTex, fuv + uTime * vec2(0.075, 0.03), 0.0).g;
    float h2 = textureLod(uFoamTex, fuv * 0.37 + vec2(0.4, 0.1) - uTime * vec2(0.02, 0.045), 0.0).g;
    p += normal * (body * (h * 0.55 + h2 * 0.75 - 0.3) * uFoamRelief);
  }
  #endif
  vPos = p; vN = normal; vA = aA; vB = aB;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const fragment = /* glsl */`
${GLSL_ENV}
uniform sampler2D uNoise;
uniform sampler2D uFoamTex;
uniform vec3 uDeep;
uniform vec3 uScatter;
uniform vec3 uSss;
uniform float uSssI;
uniform vec3 uFoamColor;
uniform float uAbsorb;
uniform float uRipple;
uniform float uSeaFoam;
uniform float uFrontLit;
uniform vec3 uKeyDir;      // luz principal: o sol; à noite, os refletores da areia (não a lua que o cenário põe no céu)
uniform float uWall;       // luz quente atravessando a parede com sol baixo (preset de hora)
uniform vec3 uWallColor;   // cor dessa luz: âmbar no pôr do sol, rosada no amanhecer
uniform float uSpec;       // brilho especular do sol (0 com céu fechado)
uniform float uFoamNear;   // 1 na vista 'praia': a espuma some a poucos metros da lente
uniform float uVeins;      // força dos veios que sobem a face
uniform float uBaseZ;      // z da base da onda (m): distância do plano em frente até a parede
uniform float uWaveH;      // altura da onda (m)
uniform vec3 uSurfer;      // centro da prancha (mundo)
uniform vec3 uSurferUp;
uniform vec3 uSurferFwd;
uniform float uShadow;
uniform float uContact;    // espuma de contato em volta da prancha (0..1)
uniform float uShoreZ;
uniform vec3 uShallow;
varying vec3 vPos;
varying vec3 vN;
varying vec4 vA;
varying vec4 vB;
varying float vK;

float blob(vec3 c, float r) {
  vec3 d = c - vPos;
  float along = dot(d, uSunDir);
  vec3 pr = d - uSunDir * along;
  float rr = r * (1.0 + max(along, 0.0) * 0.10);
  return smoothstep(rr * 1.55, rr * 0.45, length(pr)) * step(0.0, along) / (1.0 + along * along * 0.06);
}

void main() {
  vec3 toCam = cameraPosition - vPos;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec3 Ng = normalize(vN);
  float K = vK;                                              // presença da onda aqui (ver cabeçalho)
  float qf = vA.x, u = vA.y, foamAmt = vA.z * K, thick = mix(9.0, vA.w, K);
  float occ = vB.x * K, aer = vB.y * K, sheet = vB.z * K, glass = vB.w * K;
  vec2 uv = vec2(vPos.x, qf);

  // ── marola presa à água (busca 1). Os canais lentos (b, a) também dobram e modulam os veios ──
  vec4 n1 = texture2D(uNoise, uv * 0.11 + uTime * vec2(0.011, -0.017));                            // busca 1
  // ── veios: ruído esticado ~13× no sentido do fluxo. qf anda com a água, então eles SOBEM a face.
  // O deslocamento lateral lento faz os veios curvarem e se juntarem; a largura varia de uma mancha para outra.
  float bend = (n1.b - 0.5) * 1.7 + (n1.a - 0.5) * 0.9;
  vec4 s1 = texture2D(uNoise, vec2((uv.x + bend) * 0.8, uv.y * 0.06) + vec2(0.23, 0.0));   // busca 2
  #if QUALITY >= 1
  vec4 s2 = texture2D(uNoise, vec2((uv.x - bend * 0.7) * 0.23, uv.y * 0.021) + vec2(0.61, 0.37));          // busca 4
  float vein = (s1.b - 0.5) * 0.55 + (s2.b - 0.5) * 0.9;
  float frayN = s1.a * 0.7 + s2.a * 0.45;
  #else
  float vein = (s1.b - 0.5) * 1.2;
  float frayN = s1.a * 1.1;
  #endif
  vein *= 0.4 + 0.8 * smoothstep(0.25, 0.75, n1.a * 0.6 + s1.a * 0.5);      // trechos com veios fortes, trechos quase lisos

  // A ponta do lábio não é mais recortada com discard: a lâmina tem espessura, e cada dente recortado virava um
  // buraco escuro (papel rasgado) visto de trás, de cima ou de dentro do tubo. A borda irregular fica por conta
  // dos dedos de espuma pintados na ponta (ver mask) e do spray.

  float sea = mix(1.0, smoothstep(2.55, 3.0, u), K);
  float onFace = smoothstep(-0.05, 0.3, u) * (1.0 - smoothstep(2.25, 2.5, u)) * K;    // face, lençol e pele do lábio, não as costas
  float steep = smoothstep(0.10, 0.7, 1.0 - Ng.y);
  // fortes no bolso (parede empinada prestes a quebrar: glass alto) e na lâmina do lábio; quase nada no ombro
  float pocket = mix(0.08, 1.0, smoothstep(0.3, 0.9, glass));
  float veinK = uVeins * onFace * max((0.3 + 0.7 * steep) * pocket, sheet * 0.45) * (1.0 - 0.5 * occ);

  // base tangente: Ts ao longo da crista, Tq no sentido do fluxo (subindo a face)
  vec3 Ts = normalize(vec3(1.0, 0.0, 0.0) - Ng * Ng.x);
  vec3 Tq = cross(Ng, Ts);

  // ── marolas presas à água ──
  vec2 dn = (n1.xy - 0.5) * 1.1;
  #if QUALITY >= 1
  // segunda marola girada ~37° e em escala sem razão simples com a primeira: juntas não repetem em grade
  vec2 ruv = vec2(uv.x * 0.8 - uv.y * 0.6, uv.x * 0.6 + uv.y * 0.8);
  vec4 n2 = texture2D(uNoise, ruv * 0.373 + vec2(0.37, 0.11) + uTime * vec2(-0.027, 0.04));        // busca 5
  vec2 d2 = (n2.xy - 0.5) * 0.8;
  dn += vec2(d2.x * 0.8 + d2.y * 0.6, -d2.x * 0.6 + d2.y * 0.8);
  #else
  dn *= 1.45;
  #endif
  float dfade = 1.0 / (1.0 + dist * 0.010);
  // longe a marola some (lá ela é menor que um pixel e só sobra a repetição da textura)
  float rip = uRipple * mix(1.0, 0.7, glass) * (0.12 + 0.88 * dfade * dfade) * (1.0 - 0.75 * smoothstep(60.0, 260.0, dist));
  // os veios inclinam a normal de lado: aparecem no reflexo e no brilho, não só na cor
  float dvx = (s1.x - 0.5) * 1.1 * veinK;
  vec3 N = normalize(Ng + Ts * (dn.x * rip + dvx) + Tq * (dn.y * rip));
  // linhas de ondulação chegando ao fundo (só no mar atrás da onda)
  float ph = vPos.z * 0.145 + (n1.b - 0.5) * 2.4 + sin(vPos.x * 0.013) * 1.3;
  float swell = sin(ph);
  N = normalize(N + vec3(0.0, 0.0, 1.0) * (cos(ph) * 0.10 * sea * (0.3 + 0.7 * dfade)));

  float NoV = max(dot(N, V), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - NoV, 5.0);
  vec3 R = reflect(-V, N);
  // longe, as marolas que a malha não resolve inclinam o reflexo para cima: mar mais azul que o horizonte
  R.y = abs(R.y) + 0.03 + 0.16 * (1.0 - dfade);
  // sol baixo: o plano espelha a faixa quente perto do horizonte, não o zênite roxo
  float lowSun = 1.0 - smoothstep(0.12, 0.45, uSunDir.y);
  float warmK = uWall * lowSun;
  R.y *= 1.0 - 0.6 * warmK * (1.0 - sea * 0.5);
  // pele de cima do lábio, vista rasante: reflete o horizonte, não o zênite (senão viram tracinhos azuis sobre a crista)
  float topSkin = smoothstep(1.0, 1.3, u) * (1.0 - smoothstep(2.5, 2.9, u)) * K;
  R.y = mix(R.y, min(R.y, 0.05), topSkin);
  vec3 refl = skyBase(normalize(R));

  // ── corpo: escuro e profundo na base, turquesa subindo a parede, esmeralda aceso onde a água é fina ──
  float tk = max(thick, 0.0);
  float T1 = exp(-tk * uAbsorb);            // gradiente largo: a parede clareia de baixo para cima
  float T2 = exp(-tk * uAbsorb * 3.4);      // estreito: só a crista e o lábio deixam o sol atravessar
  float sunUp = clamp(uSunDir.y * 5.0, 0.0, 1.0);
  vec3 illum = uAmbient * 0.62 + uSunColor * (0.16 * sunUp);
  float shallow = smoothstep(uShoreZ - 70.0, uShoreZ - 4.0, vPos.z);
  vec3 deep = mix(uDeep, uShallow, shallow);
  float streak = 1.0 + vein * 1.0 * veinK;                    // veios de água mais clara e mais escura
  vec3 body = deep * (0.45 + 0.8 * dot(illum, vec3(0.33))) + uScatter * illum * ((0.16 + 1.25 * T1) * streak * (1.0 + shallow));
  body *= 1.0 - 0.10 * swell * sea;
  // vinco da base: a água sugada para a parede escurece (onde fica o "chão" da cavada)
  body *= 1.0 - 0.24 * exp(-u * u * 70.0) * K;
  // luz de frente (refletores à noite): a parede virada para a praia acende, o mar plano fica escuro
  body += uScatter * uSunColor * (uFrontLit * max(dot(Ng, uKeyDir), 0.0) * (0.35 + T1));
  vec3 Lh = normalize(vec3(uSunDir.x, uSunDir.y * 0.4, uSunDir.z));
  float back = max(dot(V, -Lh), 0.0);
  float phase = 0.38 + 0.62 * back * back;
  vec3 sss = uSss * uSunColor * (uSssI * (T2 + 0.10 * T1) * phase * (0.3 + 0.7 * sunUp));
  sss *= max(1.0 + vein * 0.5 * sheet * uVeins, 0.0) * (1.0 + 0.6 * sheet);                    // lâmina do lábio: veios translúcidos, não listras brancas
  // água aerada: leitosa
  vec3 milky = (uScatter * 1.7 + uFoamColor * 0.12) * illum;
  body += uScatter * illum * (0.35 * sheet * (1.0 - occ));     // lâmina fina: mais clara que a parede atrás dela
  body = mix(body, milky, aer * 0.55);
  body *= 1.0 - 0.6 * occ;
  // sol baixo atrás da onda. O corpo da parede é verde-garrafa quase até em cima; só onde a água é fina de verdade
  // (os últimos palmos antes da crista e a lâmina do lábio) a luz atravessa quente: âmbar no pôr do sol, rosada no
  // amanhecer. O âmbar SUBSTITUI o verde em vez de somar — somado, dava amarelo-limão — e fica abaixo do ponto em
  // que o tom do renderer lava a cor para creme.
  float thru = clamp(0.45 - dot(Ng, Lh) * 1.1, 0.0, 1.0);
  thru = max(thru, 0.85 * sheet);          // a lâmina do lábio é fina: acende para qualquer lado que esteja virada
  float sunL = dot(uSunColor, vec3(0.333));
  vec3 warm = uWallColor * (sunL * warmK);
  vec3 bottle = uScatter * vec3(0.80, 0.80, 0.40) * (sunL * warmK);
  // Vem depois da sombra do lábio de propósito: essa luz chega por dentro da água, por trás, e o lábio não a tapa
  // (dentro do tubo a parede continua acesa em verde e o teto em âmbar); só a espuma no caminho a apaga.
  float lit = thru * onFace * mix(1.0, streak, 0.6) * (1.0 - 0.3 * occ) * (1.0 - 0.6 * aer);
  body += bottle * (1.05 * pow(T1, 0.5) * (1.0 - 0.55 * T1)) * lit;
  body = mix(body, body * vec3(0.92, 1.0, 0.58), warmK * onFace);               // menos azul: verde-garrafa, não turquesa
  float amber = clamp(0.20 * T1 * T1 * T1 * T1 + 0.95 * T2, 0.0, 1.0) * warmK * lit;
  body = mix(body, warm * (0.22 + 0.12 * T2), clamp(amber, 0.0, 1.0));
  sss = mix(sss, uWallColor * dot(sss, vec3(0.36)), 0.95 * warmK);
  sss *= 1.0 - 0.4 * aer;

  // dentro do tubo o reflexo é a própria água, escura — menos na direção da boca (+z), por onde entra o dia
  vec3 tubeRefl = uDeep * 1.2 + uScatter * 0.10;
  float mouth = smoothstep(-0.15, 0.75, R.z) * (1.0 - smoothstep(0.35, 0.9, R.y));
  refl = mix(refl, mix(tubeRefl, refl * 0.85, mouth), occ);
  // base da onda: o plano em frente espelha a PAREDE, não o céu. É a faixa escura que mostra onde a face começa
  // (quanto mais alta a onda, mais larga a faixa).
  float flat0 = (1.0 - smoothstep(-0.03, 0.05, u)) * K;
  float dz = max(vPos.z - uBaseZ, 0.0) + 0.3;
  float hit = (1.0 - smoothstep(0.4, 1.0, R.y / max(-R.z, 0.03) * dz / uWaveH)) * step(R.z, 0.0) * flat0;
  vec3 wallCol = uScatter * illum * 0.8 + deep * 0.45 + warm * 0.07;
  refl = mix(refl, wallCol, hit * 0.82);

  vec3 col = mix(body + sss, refl, fres);

  // brilho do sol
  vec3 Hh = normalize(V + uSunDir);
  float nh = max(dot(N, Hh), 0.0);
  // na onda (parede e ombro) as marolas e os veios picotam o reflexo do sol num rabisco branco ao lado do surfista:
  // ali fica só um brilho largo e fraco. O rastro de sol inteiro é do plano em frente e do mar atrás.
  float onWave = smoothstep(-0.25, 0.1, u) * (1.0 - smoothstep(2.3, 2.7, u)) * K;
  float spec = pow(nh, 420.0) * 4.5 * (1.0 - 0.94 * onWave) + pow(nh, 90.0) * 0.10 * (1.0 - 0.5 * onWave);
  vec3 specCol = uSunColor * spec * (1.0 - occ) * (0.2 + 0.8 * fres) * sunUp * uSpec;

  // ── espuma: renda nas bordas e no rastro, massa com relevo onde é espessa ──
  vec2 fuv = uv * 0.19;
  vec4 f1 = texture2D(uFoamTex, fuv + uTime * vec2(0.05, 0.016));                                  // busca 3
  // no lençol do lábio a espuma só cresce em direção à ponta: a raiz é água translúcida
  foamAmt *= 1.0 - 0.62 * sheet * (1.0 - smoothstep(1.3, 2.0, u));
  float thickFoam = smoothstep(0.55, 1.1, foamAmt);
  thickFoam *= 1.0 - 0.9 * smoothstep(2.2, 2.7, u);           // atrás da onda a espuma é renda, não massa
  float front = 1.0 - smoothstep(-0.04, 0.04, u);              // frente da pilha no flat: borda em lóbulos, não em fios
  #if QUALITY >= 1
  // segunda camada, noutra direção; na parede empinada e no lençol ela estica no sentido do fluxo (espuma arrastada)
  float stretch = steep * onFace * 0.8 * (1.0 - sheet);         // na lâmina do lábio nada de padrão esticado: vira listra
  vec2 fuv2 = mix(uv * 0.083, vec2(uv.x * 0.42, uv.y * 0.07), stretch) + vec2(0.31, 0.17);
  vec4 f2 = texture2D(uFoamTex, fuv2 - uTime * vec2(0.012, 0.04));                                 // busca 6
  float lace = max(f1.r, f2.r * 0.85) * (0.5 + 0.95 * f2.g);
  float bil = f1.g * 0.5 + f2.g * 0.62;
  vec2 fg = (f1.ba - 0.5) * 0.55 + (f2.ba - 0.5) * 0.7;
  #else
  float lace = f1.r * (0.55 + 0.9 * f1.g);
  float bil = f1.g * 1.05;
  vec2 fg = (f1.ba - 0.5) * 1.1;
  #endif
  #if QUALITY >= 2
  // terceira camada, rápida: a pilha de espuma ferve em vez de deslizar como um tapete
  vec4 f3 = texture2D(uFoamTex, uv * 0.31 + vec2(0.7, 0.2) + uTime * vec2(-0.11, 0.07));           // busca 7
  bil = mix(bil, bil * 0.55 + f3.g * 0.6, thickFoam);
  fg += (f3.ba - 0.5) * 0.7 * thickFoam;
  #endif
  float pattern = mix(lace, bil * 0.9 + 0.1, max(thickFoam, front));
  // lençol do lábio: manchas macias de espuma sobre água (as listras antigas vinham de um padrão esticado com limiar duro)
  #if QUALITY >= 1
  pattern = mix(pattern, bil * 0.8 + 0.12, sheet * (1.0 - thickFoam));            // manchas macias, sem padrão esticado
  #else
  pattern = mix(pattern, bil * 0.75 + 0.18, sheet * (1.0 - thickFoam));
  #endif
  float th = 1.0 - foamAmt;
  float mask = smoothstep(th - 0.14, th + 0.2, pattern) * smoothstep(0.02, 0.16, foamAmt);
  mask *= 1.0 - 0.55 * sheet * (1.0 - thickFoam);              // o lençol é mais água que espuma
  // ponta da lâmina: dedos brancos de água se desfazendo, só perto da borda que cai
  mask = max(mask, sheet * smoothstep(1.84, 1.99, u) * smoothstep(0.3, 0.75, frayN) * 0.8);
  // borra de espuma arrastada face acima onde a água está aerada (bolso, pé da espuma)
  float smear = aer * onFace * smoothstep(0.40, 0.78, s1.b * 0.75 + bil * 0.4) * (1.0 - thickFoam);
  mask = max(mask, smear * 0.6);
  #if QUALITY >= 1
  // espuma solta no mar (resto de ondas anteriores), só no raso em frente e no mar aberto
  #if QUALITY >= 2
  float cl = n1.a * 0.55 + texture2D(uNoise, uv * 0.021 + 0.61).a * 0.6;                           // busca 8
  #else
  float cl = n1.a * 0.55 + s2.a * 0.6;
  #endif
  float loose = smoothstep(0.56, 0.86, cl) * uSeaFoam * smoothstep(0.5, 1.0, (f1.g * 0.55 + 0.35) * (0.5 + 0.9 * f2.g));
  loose *= (1.0 - smoothstep(-0.15, 0.35, u) * (1.0 - sea)) * (1.0 - occ) * (0.25 + 0.75 * dfade);
  mask = max(mask, loose * 0.22);
  #endif
  // espuma de contato: a água que o casco empurra, mais larga e mais forte na rabeta
  if (uContact > 0.0) {
    vec3 dS = vPos - uSurfer;
    float al = clamp(dot(dS, uSurferFwd), -1.05, 0.85);
    float rr = length(dS - uSurferFwd * al);
    float wd = mix(0.40, 0.22, smoothstep(-1.05, 0.85, al));
    float ct = smoothstep(wd, wd * 0.6, rr) * (0.3 + 0.7 * smoothstep(0.85, -0.7, al)) * uContact;
    mask = max(mask, ct * smoothstep(0.35, 0.62, f1.g * 0.8 + ct * 0.45) * 0.8);
  }
  mask *= mix(1.0, smoothstep(12.0, 55.0, dist), uFoamNear);
  vec3 Nf = normalize(Ng + (Ts * fg.x + Tq * fg.y) * (0.7 + 2.0 * thickFoam));
  float dif = clamp(dot(Nf, uKeyDir) * 0.7 + 0.3, 0.0, 1.0);
  float cav = smoothstep(0.12, 0.8, bil);                      // 0 nos vãos entre os lóbulos
  float ao = mix(1.0, mix(0.42, 1.0, cav), thickFoam);
  vec3 foamLit = uFoamColor * (uSunColor * (dif * 0.42 * sunUp) + uAmbient * 0.72) * ao;
  // nos vãos a pilha é água aerada azul-esverdeada, não cinza: é o que dá volume
  foamLit = mix(foamLit, (uScatter * 2.4 + uFoamColor * 0.22) * illum, thickFoam * (1.0 - cav) * 0.6);
  // contraluz: a espuma fina e o lençol do lábio deixam o sol passar
  foamLit += uFoamColor * uSunColor * ((0.08 + 0.30 * sheet) * back * back * sunUp);
  foamLit += uSss * uSunColor * (0.10 * sheet * T2 * sunUp);
  foamLit *= 1.0 - 0.5 * occ;

  // ── sombra do surfista ──
  float sh = 0.0;
  if (uShadow > 0.0) {
    sh = blob(uSurfer, 0.42) + blob(uSurfer + uSurferUp * 0.8, 0.30);
    #if QUALITY >= 1
    sh = blob(uSurfer + uSurferFwd * 0.5, 0.30) + blob(uSurfer - uSurferFwd * 0.5, 0.30) + blob(uSurfer, 0.34);
    sh += blob(uSurfer + uSurferUp * 0.55, 0.27) + blob(uSurfer + uSurferUp * 1.1, 0.25);
    #endif
    sh = clamp(sh, 0.0, 1.0) * uShadow;
  }
  col += specCol * (1.0 - mask) * (1.0 - sh);
  col = mix(col, foamLit, mask * mix(0.8, 1.0, thickFoam));
  col *= 1.0 - 0.5 * sh;

  col = applyFog(col, -V, dist);
  gl_FragColor = vec4(col, 1.0);
  ${GLSL_OUT}
}
`;

/** @param {import('./env.js').Environment} env */
export function makeWaterMaterial(env, { relief = true, quality = 2 } = {}) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment,
    uniforms: {
      ...env.uniforms,
      uDeep: { value: new THREE.Color() }, uScatter: { value: new THREE.Color() }, uSss: { value: new THREE.Color() },
      uSssI: { value: 1 }, uFoamColor: { value: new THREE.Color(1, 1, 1) }, uAbsorb: { value: 0.62 }, uRipple: { value: 0.36 },
      uFoamRelief: { value: 0.35 },
      uSurfer: { value: new THREE.Vector3(0, -100, 0) }, uSurferUp: { value: new THREE.Vector3(0, 1, 0) },
      uSurferFwd: { value: new THREE.Vector3(1, 0, 0) }, uShadow: { value: 0 }, uContact: { value: 0 },
      uSeaFoam: { value: 0.5 }, uFrontLit: { value: 0 }, uKeyDir: { value: new THREE.Vector3(0, 1, 0) }, uShoreZ: { value: 400 }, uShallow: { value: new THREE.Color(0.03, 0.20, 0.19) },
      uWall: { value: 0 }, uWallColor: { value: new THREE.Color(1, 0.62, 0.2) }, uFoamNear: { value: 0 }, uSpec: { value: 1 }, uVeins: { value: 1 }, uBaseZ: { value: 0 }, uWaveH: { value: 2 },
      uWaveX: { value: new THREE.Vector4(-1e6, -1e6 + 1, 1e6 - 1, 1e6) },
    },
    defines: relief ? { FOAM_RELIEF: 1, QUALITY: quality } : { QUALITY: quality },
    side: THREE.FrontSide,
  });
  return mat;
}
