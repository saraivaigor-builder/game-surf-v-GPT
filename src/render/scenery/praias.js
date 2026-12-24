// MARÉ ALTA — cenário: a composição de cada uma das 14 praias.
//
// Duas regras do contrato (docs/CENARIO-CONTRATO.md) mandam em tudo aqui:
//
// 1. CORREDOR DE SURFE (seção 4.2, regra dura). A onda fica em z = 0 do mundo e a praia chega: no referencial do
//    cenário a linha da onda varre z de −260 a −15 e o surfista percorre |x| ≤ halfWidth. Dentro desse retângulo
//    nada pode ficar acima da água. Então toda praia é uma BAÍA: areia quase reta no meio (costaBaia), costões
//    colados na borda de fora do corredor (braco) e marcos no mar além de z = −260.
//
// 2. O MARCO VENCE A GEOGRAFIA ANGULAR (seção 4.1). A câmera de jogo olha para o MAR, girada ~13° para o lado em
//    que a onda corre: numa esquerda (+x) cabem os rumos de −28° a +54° (contados do mar aberto), numa direita o
//    espelho disso. O que identifica a praia é posto por rumo e distância a partir do pico (R), de preferência
//    entre −20° e +20° (aparece nos dois lados), longe e grande, e a névoa faz a distância.
//
// Toda liberdade tomada (baía mais fechada e mais larga que a real, marco levado para o mar, ilha aproximada, sol
// puxado para dentro do quadro) está declarada em docs/relatorios/cenario.md, praia por praia. Nenhuma imagem de
// referência foi consultada: posições e orientações vêm de memória e da pesquisa em texto da fase 1.
import {
  PAL, DEG, smooth, costaBaia, rumo, praia, serra, morro, ilha, pedras, predios, casas, quiosque, posto, igreja,
  refletor, postes, luzesEncosta, coqueiros, arvores, banhistas, plateia, bandeira,
} from './formas.js';
import { TIPO } from './malha.js';

/** Distância nominal da câmera de jogo à areia na remada (view.js: a praia começa a ~200 m e chega a 48 m). */
const LINHA = 200;
/** Ponto no rumo `graus` (0 = mar aberto, + = direita) a `dist` metros de quem está no pico. */
const R = (graus, dist) => rumo(graus, dist, LINHA);

/** Morro alongado entre dois pontos (espigão, costão, trecho de costa distante). */
function cordao(K, a, b, o) {
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
  return morro(K, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, rx: L * 0.56, rz: o.larg ?? 200, rot: Math.atan2(dz, dx) / DEG, ond: 0.26, ...o });
}

/**
 * Costão que fecha a baía: nasce atrás da areia, com a aresta de dentro colada na borda do corredor de surfe
 * (ou em `raizX`), e avança `comp` m mar adentro no rumo dado (graus; + = para a direita). O corredor empurra de
 * lado o que sobrar para dentro. Devolve { alt(x, z), tip, raiz }.
 */
function braco(K, costa, lado, o = {}) {
  const b = (o.rumo ?? 0) * DEG, comp = o.comp ?? 700, dentro = o.dentro ?? 200, larg = o.larg ?? 180;
  const xr = o.raizX ?? lado * (K.cor.hw + 14 + larg * 1.05);
  const a = { x: xr - Math.sin(b) * dentro, z: costa(xr) + Math.cos(b) * dentro };
  const t = { x: a.x + Math.sin(b) * (comp + dentro), z: a.z - Math.cos(b) * (comp + dentro) };
  const h = o.h ?? 120;
  // espigão: mais alto do lado de terra, descendo em dois ombros até a ponta, onde a rocha aparece
  const cumes = o.cumes ?? [{ ang: 180, r: 0.52, larg: 0.46, h: h * 1.16, p: 0.8 }, { ang: 0, r: 0.22, larg: 0.30, h: h * 0.90, p: 0.8 }, { ang: 0, r: 0.66, larg: 0.22, h: h * 0.50, p: 0.8 }];
  const alt = cordao(K, a, t, { mar: 1, lado, livre: 'x', perfil: 'domo', p: 0.62, larg, h: 120, ns: 34, nr: 10, sulcos: 0.34, nsulcos: 9, lobos: 0.22, rug: 0.24, incl: 0.42, faixa: 9, mata: 18, ...o, cumes });
  const dx = alt.x - (a.x + t.x) / 2;
  return { alt, tip: { x: t.x + dx, z: t.z }, raiz: { x: a.x + dx, z: a.z } };
}

/**
 * Posição do sol por hora, na convenção de env.js (az: 0 = sobre o mar, + = para a direita de quem olha o mar,
 * 180 = sobre a terra; el em graus). A view aplica em setBeach (userData.sun[hora]). À noite o preset não tem
 * disco: a posição dada é a da LUA (a view lhe dá um disco fraco) — fica sobre o mar, dentro do quadro de jogo.
 * Regra: o sol das horas douradas é ancorado ao marco. Onde o marco foi trazido para dentro do quadro, o sol vem
 * junto e mantém a relação real entre os dois (põe-se ao lado dos Dois Irmãos, atrás da igreja, nasce no mar).
 */
function sol(amanhecer, manha, meioDia, tarde, porDoSol, o = {}) {
  return {
    amanhecer: { az: amanhecer, el: o.elAmanhecer ?? 5 }, manha: { az: manha, el: 16 }, 'meio-dia': { az: meioDia, el: o.elMeioDia ?? 76 },
    tarde: { az: tarde, el: o.elTarde ?? 11 }, 'por-do-sol': { az: porDoSol, el: o.elPor ?? 6 }, noite: o.lua ?? { az: -13, el: 19 },
  };
}

const LUZ = (K, x, y, z, cor = PAL.luzQuente, tam = 2) => K.M.luz(x, y, z, cor, tam);

/**
 * Rumo (graus no mundo: 0 = +x, 90 = terra, −90 = mar) do ponto p para quem surfa. Os setores de um marco são dados
 * em relação a ele: FRENTE(p) é a face virada para o surfista; +90 é o flanco que ele vê à ESQUERDA, −90 à direita.
 */
const FRENTE = (p) => Math.atan2(-LINHA - p.z, -p.x) / DEG;

/**
 * Pontas de costa em planos sucessivos (a serra caindo no oceano): cada plano mais longe, mais alto e mais dentro da
 * bruma (`ar`). planos = [[rumoA, distA, rumoB, distB, h, larg, ar], ...].
 */
function pontas(K, planos, o = {}) {
  planos.forEach((q, i) => cordao(K, R(q[0], q[1]), R(q[2], q[3]), {
    h: q[4], larg: q[5], ar: q[6] ?? 0, mar: 1, livre: 'z', perfil: 'domo', p: 0.66, seed: (o.seed ?? 200) + i * 7, ns: 26, nr: 7, lobos: 0.24, rug: 0.22, sulcos: 0.34, nsulcos: 9,
    incl: 0.44, faixa: 10, mata: 30, cumes: [{ ang: 180, r: 0.45, larg: 0.5, h: q[4] * 1.12, p: 1.3 }, { ang: 0, r: 0.5, larg: 0.36, h: q[4] * 0.62, p: 1.2 }], ...o,
  }));
}

// ═════════════════════════════ FERNANDO DE NORONHA ═════════════════════════════

/**
 * Morro do Pico: um DENTE de fonólito, não um cone. Torre de paredes quase a prumo e topo rombudo (um terço da
 * largura do morro), mais a prumo de um lado, com o dente secundário encostado no ombro; embaixo, talude côncavo de mata.
 */
function morroDoPico(K, x, z, h, o = {}) {
  const e = h / 323, fr = FRENTE({ x, z });
  const alt = morro(K, {
    x, z, rx: 330 * e, rz: 300 * e, h, perfil: 'agulha', p: 0.30, q: 0.40, torre: 0.60, talude: 1.5, aneis: 1.7, seed: 61, lobos: 0.12, rug: 0.06, sulcos: 0.14, nsulcos: 9,
    cumes: [{ ang: o.dente ?? 200, r: 0.27, larg: 0.11, h: h * 0.66, p: 0.55 }],
    setores: [{ ang: fr + 90, larg: 80, k: 0.78 }, { ang: fr - 90, larg: 70, k: 1.14 }],
    ns: 40, nr: 15, pal: PAL.fonolito, veg: 0.92, incl: 0.60, cumeNu: 0.30, base: 3, y0: o.y0 ?? 0, mar: o.mar ?? 0, mata: 22, ...o,
  });
  K.marco('morro-do-pico', 'Morro do Pico', x, h, z);
  if (K.M.cabe(12)) LUZ(K, x, h + 4, z, [1, 0.2, 0.1], 5);            // farol/antena no cume
  return alt;
}

/**
 * Morros Dois Irmãos de Noronha: dois rochedos gêmeos de basalto saindo direto da água, mais altos que largos, de
 * topo arredondado e estreito, encostados um no outro (o vão quase chega ao mar). Costão nu embaixo, mata rala em cima.
 * `vista` = rumo de quem olha (graus): os dois ficam lado a lado para esse olhar.
 */
function doisIrmaosNoronha(K, x, z, h, o = {}) {
  const e = h / 90, b = (o.vista ?? 0) * DEG, sep = 148 * e, dx = Math.cos(b) * sep / 2, dz = Math.sin(b) * sep / 2, fr = FRENTE({ x, z });
  const um = (cx, cz, hh, seed, lado) => ilha(K, {
    x: cx, z: cz, rx: 80 * e, rz: 86 * e, h: hh, perfil: 'pao', p: 1.75, q: 0.92, seed, lobos: 0.10, rug: 0.12, sulcos: 0.22, nsulcos: 8, aneis: 1.2,
    ns: o.ns ?? 34, nr: o.nr ?? 12, veg: 0.9, incl: 0.52, cumeNu: 0.08, faixa: 15 * e, pal: PAL.noronha, livre: 'z', mata: 14, mataEsc: 0.7,
    // cada um cai mais a prumo do lado de fora e desce mais manso para o vão
    setores: [{ ang: fr + 90 * lado, larg: 80, k: 0.84, p: 2.2 }, { ang: fr - 90 * lado, larg: 70, k: 1.06, p: 1.5, q: 1.05 }, { ang: fr, larg: 50, nu: 0.8, v0: 0.45, v1: 1 }],
  });
  um(x + dx, z + dz, h * 0.94, 21, -1); um(x - dx, z - dz, h, 23, 1);
  K.marco('dois-irmaos', 'Morro Dois Irmãos', x, h, z);
}

// Sol em Noronha: as praias do Mar de Dentro olham para NO. Nasce atrás da ilha; põe-se no mar, à esquerda.
const SOL_NORONHA = (por) => sol(130, 122, 40, por - 8, por, { elTarde: 13 });

function cacimba(K) {
  // Baía voltada para NO. A ponta da Baía dos Porcos fecha a esquerda (SO) e os Dois Irmãos ficam ao largo dela,
  // no mar, à esquerda de quem rema; à direita a costa escarpada avança até o Morro do Pico.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 60, f: 6, rd: 420, ad: 40, re: 300, ae: 52 });
  const B = praia(K, { x0: -(hw + 150), x1: hw + 330, costa, larg: (x) => 58 - 0.02 * Math.abs(x), fundo: 'jundu', prof: 150 });
  serra(K, { x0: -(hw + 420), x1: hw + 380, costa, d0: 95, d1: 520, base: 9, alt: 78, seed: 4, esp: 260, nx: 40, nz: 6, nu: 0.06, mata: true, mataEsc: 0.7 });
  const pe = braco(K, costa, -1, { rumo: 10, comp: 600, h: 76, larg: 120, veg: 0.7, seed: 31, pal: PAL.noronha, mata: 30, mataEsc: 0.6 });
  K.marco('baia-dos-porcos', 'Ponta da Baía dos Porcos', pe.tip.x, 40, pe.tip.z);
  pedras(K, { x: pe.tip.x + 40, z: pe.tip.z - 70, raio: 60, n: 10, tam: [4, 11], seed: 40, livre: 'z' });
  const di = R(-13, 860);
  doisIrmaosNoronha(K, di.x, di.z, 168, { vista: -13 });
  // direita: costa escarpada que avança no mar até o Pico
  const pk = R(44, 1500);
  cordao(K, { x: hw + 260, z: costa(hw + 260) + 110 }, { x: pk.x + 90, z: pk.z - 220 }, { h: 84, larg: 170, mar: 1, lado: 1, livre: 'x', seed: 9, perfil: 'domo', p: 0.6, ns: 38, nr: 8, veg: 0.8, incl: 0.5, sulcos: 0.3, nsulcos: 9, pal: PAL.noronha });
  morroDoPico(K, pk.x, pk.z, 250, { mar: 1 });
  pedras(K, { x: hw + 190, z: costa(hw + 190) - 12, raio: 50, n: 10, tam: [3, 9], seed: 47 });
  coqueiros(K, B, { x0: -120, x1: 420, n: 10, d: 9 });
  banhistas(K, B, { x0: -hw, x1: hw + 200, crowd: K.crowd, n: 110, sois: 0.12 });
  return {
    marco: 'dois-irmaos', lineup: { x: 150, y: 2.6, z: -34, lookX: -230, lookY: 60, lookZ: -900, fov: 52 }, nevoa: 0.92,
    sol: SOL_NORONHA(-13),                                  // pôr do sol no vão entre os dois morros
  };
}

function boldro(K) {
  // Areia estreita ao pé da falésia, laje escura à mostra nos cantos, ruína do forte no alto. O Pico fecha a
  // direita (NE), na ponta da costa; os Dois Irmãos ficam pequenos no fim da costa à esquerda (SO).
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 60, f: 5, rd: 380, ad: 46, re: 600, ae: 32 });
  const B = praia(K, { x0: -(hw + 420), x1: hw + 210, costa, larg: 22, fundo: 'falesia', altura: 38, prof: 240 });
  // a laje: bancadas rasas de pedra vulcânica, fora do corredor
  morro(K, { x: hw + 120, z: costa(hw + 120) - 46, rx: 96, rz: 40, h: 1.7, perfil: 'mesa', p: 0.82, seed: 13, lobos: 0.3, rug: 0.5, sulcos: 0, ns: 22, nr: 4, veg: 0, mar: 1, base: 1.4, faixa: 3, pal: PAL.noronha, lado: 1, livre: 'x' });
  morro(K, { x: -(hw + 140), z: costa(-(hw + 140)) - 44, rx: 110, rz: 36, h: 1.4, perfil: 'mesa', p: 0.8, seed: 14, lobos: 0.35, rug: 0.5, sulcos: 0, ns: 20, nr: 3, veg: 0, mar: 1, base: 1.2, faixa: 3, pal: PAL.noronha, lado: -1, livre: 'x' });
  pedras(K, { x: hw + 70, z: costa(hw + 70) - 4, raio: 26, n: 8, tam: [2, 6], seed: 15, livre: 'x' });
  // Forte de São Pedro do Boldró: muralha baixa de pedra e o mirante, na borda da falésia
  const fx = 95, fz = costa(95) + 52, fy = B.ySolo(95, 52);
  K.M.caixa(fx, fy, fz, 34, 3.2, 20, 0.1, [0.30, 0.27, 0.23]);
  K.M.caixa(fx - 12, fy + 3.2, fz + 3, 6, 2.4, 6, 0.1, [0.36, 0.33, 0.28]);
  K.M.caixa(fx + 28, fy, fz + 4, 12, 3, 9, 0, [0.55, 0.50, 0.40], { teto: PAL.palha });
  LUZ(K, fx + 28, fy + 3, fz, PAL.luzQuente, 2.5);
  K.marco('forte-boldro', 'Forte de São Pedro do Boldró', fx, fy + 4, fz);
  // direita: a falésia segue e avança no mar até o Pico
  const pk = R(37, 1000);
  cordao(K, { x: hw + 190, z: costa(hw + 190) + 90 }, { x: pk.x + 60, z: pk.z - 120 }, { h: 58, larg: 135, mar: 1, lado: 1, livre: 'x', seed: 6, perfil: 'mesa', p: 0.7, ns: 34, nr: 7, veg: 0.7, incl: 0.6, lobos: 0.22, pal: PAL.noronha });
  morroDoPico(K, pk.x, pk.z, 323, { mar: 1 });
  // esquerda: a costa some ao longe e termina nos Dois Irmãos
  serra(K, { x0: -1750, x1: -(hw + 420), costa, d0: -6, d1: 320, alt: 66, seed: 7, esp: 300, nx: 28, nz: 5, base: -2, nu: 0.35 });
  const di = R(-20, 1700);
  cordao(K, R(-50, 1500), R(-27, 1720), { h: 62, larg: 150, mar: 1, seed: 8, ns: 22, nr: 6, veg: 0.8, pal: PAL.noronha, livre: 'z' });
  doisIrmaosNoronha(K, di.x, di.z, 190, { vista: -20, ns: 26, nr: 9 });
  arvores(K, B, { x0: -400, x1: 300, d0: 60, d1: 120, n: 22, h: [5, 8], cor: PAL.noronha.mata2 });
  banhistas(K, B, { x0: -200, x1: 250, crowd: K.crowd, n: 60, sois: 0.05, d0: 0.2, d1: 0.9 });
  return {
    marco: 'morro-do-pico', lineup: { x: -160, y: 2.6, z: -34, lookX: 27, lookY: 90, lookZ: -914, fov: 60 }, nevoa: 0.92,
    sol: SOL_NORONHA(-11),                                  // pôr do sol no mar, logo à direita dos Dois Irmãos
  };
}

function bode(K) {
  // Faixa curta de areia entre pedras, colada na Cacimba (cuja areia continua à esquerda). As pedras ficam na
  // beira (fora do corredor); os Dois Irmãos, no mar à frente e à esquerda; o Pico, longe, à direita.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 60, f: 5, rd: 460, ad: 42, re: 380, ae: 48 });
  const B = praia(K, { x0: -150, x1: 165, costa, larg: 32, fundo: 'jundu', prof: 110 });
  const Bc = praia(K, { x0: -(hw + 330), x1: -220, costa, larg: 46, fundo: 'jundu', prof: 110, passo: 12 });          // a areia da Cacimba, depois das pedras
  const Bd = praia(K, { x0: 230, x1: hw + 170, costa, larg: 14, fundo: 'falesia', altura: 22, prof: 110, passo: 12 });  // beira de pedra até a ponta
  serra(K, { x0: -(hw + 520), x1: hw + 260, costa, d0: 70, d1: 460, base: 9, alt: 74, seed: 12, esp: 250, nx: 40, nz: 5, nu: 0.08, mata: true, mataEsc: 0.7 });
  // Pedra do Bode e as pedras que separam as praias: na beira d'água, do lado de fora da linha da onda
  ilha(K, { x: 197, z: costa(197) + 4, rx: 30, rz: 13, h: 15, perfil: 'pao', p: 2.2, seed: 51, ns: 14, nr: 5, veg: 0.1, faixa: 5, pal: PAL.noronha, livre: 'praia' });
  K.marco('pedra-do-bode', 'Pedra do Bode', 197, 15, costa(197) + 4);
  pedras(K, { x: -186, z: costa(-186) + 12, raio: 22, n: 12, tam: [3, 8], seed: 52, livre: 'praia' });
  pedras(K, { x: 205, z: costa(205) + 16, raio: 20, n: 8, tam: [2, 6], seed: 53, livre: 'praia' });
  pedras(K, { x: hw + 200, z: costa(hw + 200) - 14, raio: 50, n: 10, tam: [3, 8], seed: 54 });
  const pe = braco(K, costa, -1, { raizX: -(hw + 380), rumo: 14, comp: 520, h: 70, larg: 120, veg: 0.7, seed: 33, pal: PAL.noronha, mata: 30, mataEsc: 0.6 });
  const di = R(-15, 980);
  doisIrmaosNoronha(K, di.x, di.z, 180, { vista: -15 });
  // direita: costa até o Pico
  const pk = R(46, 1900);
  cordao(K, { x: hw + 230, z: costa(hw + 230) + 100 }, { x: pk.x + 110, z: pk.z - 240 }, { h: 80, larg: 170, mar: 1, lado: 1, livre: 'x', seed: 9, perfil: 'domo', p: 0.6, ns: 38, nr: 8, veg: 0.8, incl: 0.5, sulcos: 0.3, nsulcos: 9, pal: PAL.noronha });
  morroDoPico(K, pk.x, pk.z, 290, { mar: 1 });
  banhistas(K, B, { x0: -120, x1: 130, crowd: K.crowd, n: 50, sois: 0.05 });
  banhistas(K, Bc, { x0: -(hw + 280), x1: -250, crowd: K.crowd, n: 50, sois: 0.05 });
  return {
    marco: 'dois-irmaos', lineup: { x: 60, y: 2.4, z: -30, lookX: -254, lookY: 70, lookZ: -1147, fov: 52 }, nevoa: 0.92,
    sol: SOL_NORONHA(-15),
  };
}

function conceicao(K) {
  // Baía ao pé do Morro do Pico. O Pico fica sobre o braço esquerdo (O), que avança no mar, e domina o quadro;
  // ilhota (Morro de Fora) diante da ponta direita.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 60, f: 6, rd: 420, ad: 42, re: 320, ae: 52 });
  const B = praia(K, { x0: -(hw + 200), x1: hw + 180, costa, larg: 52, fundo: 'restinga', prof: 210 });
  serra(K, { x0: -(hw + 300), x1: hw + 420, costa, d0: 130, d1: 520, alt: 70, seed: 17, esp: 260, nx: 30, nz: 5, nu: 0.05, mata: true, mataEsc: 0.7 });
  const pk = { x: -300, z: -1100 };
  cordao(K, { x: -(hw + 170), z: 90 }, { x: pk.x - 10, z: pk.z + 180 }, { h: 72, larg: 150, mar: 1, lado: -1, livre: 'x', seed: 70, perfil: 'domo', p: 0.6, ns: 36, nr: 8, veg: 0.8, incl: 0.5, pal: PAL.noronha, mata: 30, mataEsc: 0.6 });
  morroDoPico(K, pk.x, pk.z, 323, { mar: 1, dente: 330 });
  pedras(K, { x: pk.x + 250, z: pk.z + 250, raio: 60, n: 10, tam: [3, 9], seed: 71, livre: 'z' });
  // ponta direita e a ilhota
  const pd = braco(K, costa, 1, { rumo: 12, comp: 330, h: 40, larg: 90, veg: 0.5, seed: 72, pal: PAL.noronha, ns: 22, nr: 6, mata: 0 });
  const mf = R(33, 640);
  ilha(K, { x: mf.x, z: mf.z, rx: 92, rz: 70, h: 66, perfil: 'pao', p: 2.4, seed: 73, ns: 22, nr: 8, veg: 0.5, faixa: 7, pal: PAL.noronha });
  K.marco('morro-de-fora', 'Morro de Fora', mf.x, 66, mf.z);
  pedras(K, { x: (pd.tip.x + mf.x) / 2, z: (pd.tip.z + mf.z) / 2, raio: 50, n: 6, tam: [3, 7], seed: 74 });
  // bares de praia, guarda-sóis
  for (const x of [-210, -60, 120]) quiosque(K, x, B.ySolo(x, B.r(x, 6)), costa(x) + B.r(x, 6), 0, { palha: true });
  coqueiros(K, B, { x0: -380, x1: 380, n: 16, d: 4 });
  arvores(K, B, { x0: -450, x1: 420, d0: 70, d1: 180, n: 26, h: [5, 9], cor: PAL.noronha.mata2 });
  banhistas(K, B, { x0: -420, x1: 400, crowd: K.crowd, n: 200, sois: 0.34 });
  return {
    marco: 'morro-do-pico', lineup: { x: 140, y: 2.6, z: -34, lookX: -250, lookY: 120, lookZ: -1100, fov: 54 }, nevoa: 0.92,
    sol: sol(125, 115, 20, -1, -5, { elTarde: 13 }),         // o sol cai no mar, rente ao flanco direito do Pico
  };
}

// ═════════════════════════════ LITORAL NORTE DE SÃO PAULO ═════════════════════════════

/** Serra do Mar em dois planos: espigões de mata que chegam à planície e a crista alta, mais azulada, atrás. */
function serraDoMar(K, costa, x0, x1, o = {}) {
  serra(K, { x0, x1, costa, d0: o.d0 ?? 230, d1: (o.d0 ?? 230) + 760, alt: o.alt ?? 290, seed: o.seed ?? 3, esp: 520, nx: o.nx ?? 60, nz: 8, curva: 1.2, base: o.base ?? 2, mata: true });
  serra(K, { x0: x0 - 200, x1: x1 + 200, costa, d0: (o.d0 ?? 230) + 620, d1: (o.d0 ?? 230) + 1900, alt: (o.alt ?? 290) * 1.75, seed: (o.seed ?? 3) + 20, esp: 900, nx: (o.nx ?? 60) * 0.7, nz: 6 });
}

/** Ilha de horizonte (aproximada e ampliada em relação à real; ver relatório). */
function ilhaLonge(K, id, nome, graus, dist, o) {
  const p = R(graus, dist);
  ilha(K, { x: p.x, z: p.z, ns: 24, nr: 7, veg: 0.9, faixa: 8, base: 4, livre: 'z', ...o });
  K.marco(id, nome, p.x, o.h, p.z);
  return p;
}

/** Ilha Montão de Trigo: cone de mata de cume arredondado e base côncava, com um ombro e grotas — cone de morro, não de régua. */
const montao = (K, graus, dist, h) => ilhaLonge(K, 'montao-de-trigo', 'Ilha Montão de Trigo', graus, dist, {
  rx: h * 1.35, rz: h * 1.2, h, perfil: 'pao', p: 1.5, q: 1.25, seed: 82, lobos: 0.16, rug: 0.16, sulcos: 0.34, nsulcos: 9, ns: 32, nr: 10, aneis: 1.15, incl: 0.5, faixa: 14, cumeNu: 0.03, mata: 18, pal: PAL.costao,
  cumes: [{ ang: 205, r: 0.42, larg: 0.30, h: h * 0.52, p: 0.9 }], setores: [{ ang: 20, larg: 80, k: 1.16, p: 1.35 }],
});
/** Alcatrazes: crista de granito nu em dentes — o pico principal pontudo, um segundo dente, e a crista descendo para as pontas. */
const alcatrazes = (K, graus, dist, h) => ilhaLonge(K, 'alcatrazes', 'Arquipélago de Alcatrazes', graus, dist, {
  rx: h * 1.7, rz: h * 0.7, h, perfil: 'pao', p: 1.25, q: 1.35, seed: 81, lobos: 0.20, rug: 0.34, sulcos: 0.4, nsulcos: 11, veg: 0.5, incl: 0.66, faixa: 26, ns: 32, nr: 9, aneis: 1.2, ar: 0.15, pal: PAL.costao,
  cumes: [{ ang: 0, r: 0.40, larg: 0.20, h: h * 0.66, p: 0.5 }, { ang: 0, r: 0.74, larg: 0.16, h: h * 0.36, p: 0.5 }, { ang: 180, r: 0.48, larg: 0.19, h: h * 0.46, p: 0.5 }, { ang: 180, r: 0.80, larg: 0.13, h: h * 0.22, p: 0.5 }],
});

/**
 * Pedra da Gávea: maciço de mata com o BLOCO de topo chato e paredes a prumo em cima, a Pedra Bonita como ombro do lado
 * de terra, caindo direto no mar do outro. mar: +1 se quem surfa vê o mar à ESQUERDA dela (Arpoador), -1 à direita (Macumba).
 */
function pedraDaGavea(K, pg, o) {
  const fr = FRENTE(pg), e = o.h / 480;
  return morro(K, {
    x: pg.x, z: pg.z, rx: 1000 * e, rz: 760 * e, rot: o.rot, h: o.h, perfil: 'agulha', p: 0.21, q: 0.80, torre: 0.30, talude: 1.35, aneis: 1.6, seed: 96, lobos: 0.10, rug: 0.06, sulcos: 0.22, nsulcos: 8,
    ns: 36, nr: 12, veg: 0.92, incl: 0.5, cumeNu: 0.20, mar: 1, faixa: 14, pal: PAL.gnaisse, ar: o.ar,
    cumes: [{ ang: fr - 90 * o.mar - o.rot, r: 0.42, larg: 0.26, h: 285 * e, p: 0.8 }],
    setores: [{ ang: fr + 90 * o.mar, larg: 70, k: 0.72 }],
  });
}

function maresias(K) {
  // Praia longa voltada para SSE, sob a muralha da Serra do Mar. O Canto do Moreira (direita) fecha a baía com um
  // costão comprido; à esquerda a areia some na distância. No mar: o cone do Montão de Trigo, Alcatrazes recortado
  // ao fundo e Toque-Toque à esquerda.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 60, f: 6, rd: 380, ad: 48, re: 2600, ae: 18 });
  const B = praia(K, { x0: -2300, x1: hw + 160, costa, larg: 62, fundo: 'vila', prof: 330, cresc: 300 });
  serraDoMar(K, costa, -2700, 1500, { d0: 240, alt: 300, seed: 3 });
  const pd = braco(K, costa, 1, { rumo: 8, comp: 800, h: 165, larg: 190, seed: 5, pal: PAL.costao, dentro: 260 });
  K.marco('canto-do-moreira', 'Canto do Moreira', pd.tip.x, 60, pd.tip.z);
  pedras(K, { x: pd.tip.x - 40, z: pd.tip.z - 90, raio: 60, n: 10, tam: [3, 9], seed: 6, pal: PAL.costao, livre: 'z' });
  // a serra caindo no oceano, em planos: as pontas seguintes depois do Canto do Moreira (direita) e, à esquerda, a costa
  // de Paúba e Toque-Toque com o maciço de Ilhabela ao fundo
  pontas(K, [[52, 1750, 43, 2450, 230, 250, 0.1], [60, 3000, 49, 4100, 400, 380, 0.35]], { pal: PAL.costao, seed: 210 });
  pontas(K, [[-56, 2300, -46, 3200, 220, 280, 0.1]], { pal: PAL.costao, seed: 230 });
  pontas(K, [[-66, 4200, -46, 5700, 520, 700, 0.5]], { pal: PAL.costao, seed: 237, mata: 0, cumes: [{ ang: 180, r: 0.3, larg: 0.7, h: 640, p: 1.6 }, { ang: 0, r: 0.45, larg: 0.5, h: 470, p: 1.5 }] });
  K.marco('ilhabela', 'Ilhabela (ao fundo)', R(-55, 4900).x, 600, R(-55, 4900).z);
  montao(K, 21, 2300, 340);
  alcatrazes(K, -7, 3100, 330);
  ilhaLonge(K, 'toque-toque', 'Ilha de Toque-Toque', -32, 2000, { rx: 380, rz: 160, h: 205, perfil: 'domo', p: 0.7, seed: 83, lobos: 0.25, sulcos: 0.3, incl: 0.48, faixa: 12, mata: 28, pal: PAL.costao, cumes: [{ ang: 180, r: 0.5, larg: 0.4, h: 140 }] });
  casas(K, B, { x0: -1500, x1: hw + 120, d0: 95, d1: 300, n: 70, sobrado: 0.4 });
  for (const x of [-420, -180, 40, 250]) quiosque(K, x, B.ySolo(x, B.r(x, 8)), costa(x) + B.r(x, 8), 0);
  coqueiros(K, B, { x0: -900, x1: hw + 130, n: 44, d: 6, jit: 5 });
  arvores(K, B, { x0: -1200, x1: hw + 140, d0: 80, d1: 300, n: 50, h: [7, 13], cor: PAL.atlantica.mata2 });
  postes(K, B, { x0: -1500, x1: hw + 140, d: 100 });
  banhistas(K, B, { x0: -600, x1: hw + 130, crowd: K.crowd, n: 260, sois: 0.3 });
  return {
    marco: 'montao-de-trigo', lineup: { x: -80, y: 2.2, z: -160, lookX: 230, lookY: 85, lookZ: 250, fov: 54 }, nevoa: 1.01,
    sol: sol(-36, -58, -170, 84, 94),                       // nasce no mar, à esquerda; põe-se atrás da serra
  };
}

function itamambuca(K) {
  // Foz do rio no canto direito, jundu, mata fechada, nenhuma construção. Dois costões de mata fecham a baía — o
  // esquerdo, comprido e alto, é para onde a direita corre — e no mar ficam a ilha redonda perto e as ilhas ao largo.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 60, f: 6, rd: 320, ad: 48, re: 520, ae: 46 });
  const B = praia(K, { x0: -(hw + 330), x1: hw + 160, costa, larg: (x) => 46 + 14 * smooth(hw - 100, hw + 80, x), fundo: 'jundu', prof: 300, rios: [{ x: hw + 80, larg: 46, desvio: -0.35, comp: 280 }] });
  K.marco('foz-itamambuca', 'Foz do rio Itamambuca', hw + 80, 0, costa(hw + 80));
  serraDoMar(K, costa, -1900, 1300, { d0: 200, alt: 330, seed: 31, base: 9 });
  const pd = braco(K, costa, 1, { raizX: hw + 330, rumo: 6, comp: 620, h: 135, larg: 150, seed: 32, pal: PAL.costao });
  pedras(K, { x: hw + 170, z: costa(hw + 170) - 16, raio: 40, n: 10, tam: [3, 9], seed: 33, pal: PAL.costao });
  const pe = braco(K, costa, -1, { raizX: -(hw + 520), rumo: 12, comp: 900, h: 235, larg: 250, seed: 34, pal: PAL.costao, dentro: 320, ns: 38, nr: 11 });
  K.marco('ponta-esquerda', 'Costão do canto esquerdo', pe.tip.x, 80, pe.tip.z);
  ilhaLonge(K, 'ilha-prumirim', 'Ilha do Prumirim (posição incerta)', -11, 1150, { rx: 250, rz: 180, h: 150, perfil: 'domo', p: 0.7, seed: 35, cumes: [{ ang: 20, r: 0.55, larg: 0.4, h: 70 }], mata: 26 });
  ilhaLonge(K, 'ilha-comprida', 'Ilhas ao largo (posição incerta)', 14, 2800, { rx: 860, rz: 230, h: 285, perfil: 'domo', seed: 36, lobos: 0.3, cumes: [{ ang: 180, r: 0.5, larg: 0.35, h: 190 }] });
  arvores(K, B, { x0: -(hw + 300), x1: hw + 40, d0: 58, d1: 90, n: 60, h: [8, 14], cor: PAL.atlantica.mata2 });
  arvores(K, B, { x0: -300, x1: hw + 30, d0: 52, d1: 70, n: 14, h: [6, 9], cor: PAL.amendoeira });
  banhistas(K, B, { x0: -500, x1: hw + 60, crowd: K.crowd, n: 150, sois: 0.12 });
  return {
    marco: 'ilha-prumirim', lineup: { x: -80, y: 2.2, z: -150, lookX: 260, lookY: 50, lookZ: 200, fov: 56 }, nevoa: 1.01,
    sol: sol(-32, -46, -140, 116, 110),                     // a praia olha para SE: o sol nasce no mar, à esquerda
  };
}

function camburi(K) {
  // Baía com a foz do rio e a ilhota de pedra que separam Camburi de Camburizinho (aqui à direita, como em
  // beaches.js; o lado é uma dúvida registrada no relatório). Costões nas duas pontas; no mar, o cone do Montão
  // de Trigo com As Ilhas na frente e a Ilha dos Gatos à esquerda.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 60, f: 6, rd: 520, ad: 44, re: 480, ae: 46 });
  const xi = hw + 175;
  const B = praia(K, { x0: -(hw + 300), x1: xi, costa, larg: 50, fundo: 'jundu', prof: 280, rios: [{ x: hw + 100, larg: 42, desvio: -0.3, comp: 260 }] });
  const B2 = praia(K, { x0: xi, x1: xi + 360, costa, larg: 36, fundo: 'jundu', prof: 280, passo: 12 });
  serraDoMar(K, costa, -1700, 1900, { d0: 190, alt: 320, seed: 41, base: 9 });
  // ilhota de pedra com mata na foz
  ilha(K, { x: xi, z: costa(xi) - 8, rx: 44, rz: 60, h: 26, perfil: 'pao', p: 2.2, seed: 42, ns: 18, nr: 6, veg: 0.9, faixa: 5, pal: PAL.costao, lado: 1, livre: 'x', mata: 14, mataMin: 12, mataEsc: 0.6 });
  K.marco('ilhota-camburi', 'Ilhota entre Camburi e Camburizinho', xi, 26, costa(xi) - 8);
  pedras(K, { x: xi + 10, z: costa(xi) - 60, raio: 36, n: 8, tam: [3, 8], seed: 43, pal: PAL.costao });
  braco(K, costa, 1, { raizX: xi + 500, rumo: 10, comp: 640, h: 155, larg: 200, seed: 44, pal: PAL.costao, dentro: 240 });
  const pe = braco(K, costa, -1, { raizX: -(hw + 470), rumo: -4, comp: 720, h: 150, larg: 190, seed: 45, pal: PAL.costao, dentro: 240 });
  K.marco('costao-esquerdo', 'Costão do canto esquerdo', pe.tip.x, 60, pe.tip.z);
  montao(K, 14, 2100, 350);
  const ai = R(30, 1350);
  ilha(K, { x: ai.x, z: ai.z, rx: 220, rz: 120, h: 135, perfil: 'domo', seed: 48, lobos: 0.3, ns: 22, nr: 7, veg: 0.9, livre: 'z' });
  ilha(K, { x: ai.x + 330, z: ai.z - 120, rx: 150, rz: 90, h: 92, perfil: 'domo', seed: 49, lobos: 0.3, ns: 18, nr: 6, veg: 0.9, livre: 'z' });
  K.marco('as-ilhas', 'As Ilhas', ai.x, 135, ai.z);
  ilhaLonge(K, 'ilha-dos-gatos', 'Ilha dos Gatos', -26, 1150, { rx: 210, rz: 140, h: 125, perfil: 'domo', seed: 47, mata: 26 });
  alcatrazes(K, -8, 3700, 340);
  casas(K, B, { x0: -520, x1: hw + 40, d0: 95, d1: 260, n: 34, sobrado: 0.3 });
  arvores(K, B, { x0: -(hw + 280), x1: hw + 70, d0: 62, d1: 240, n: 60, h: [8, 14], cor: PAL.atlantica.mata2 });
  coqueiros(K, B, { x0: -400, x1: hw + 40, n: 14, d: 8 });
  banhistas(K, B, { x0: -450, x1: hw + 80, crowd: K.crowd, n: 190, sois: 0.25 });
  return {
    marco: 'montao-de-trigo', lineup: { x: 80, y: 2.2, z: -180, lookX: 420, lookY: 45, lookZ: 120, fov: 54 }, nevoa: 1.01,
    sol: sol(-50, -62, -175, 42, 47),                       // praia para S: de tarde o sol baixa sobre o mar, à direita
  };
}

function felix(K) {
  // Baía pequena fechada por dois costões de mata; a mata chega na areia, amendoeiras na borda, dois quiosques
  // rústicos no canto direito, nenhum prédio.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 50, f: 6, rd: 260, ad: 55, re: 240, ae: 50 });
  const B = praia(K, { x0: -(hw + 130), x1: hw + 140, costa, larg: 34, fundo: 'mata', prof: 200 });
  serra(K, { x0: -1000, x1: 1150, costa, d0: 40, d1: 760, base: 10, alt: 340, seed: 51, esp: 420, nx: 50, nz: 9, curva: 1.15, mata: true });
  const pd = braco(K, costa, 1, { rumo: 4, comp: 780, h: 185, larg: 220, seed: 52, pal: PAL.costao, dentro: 220, ns: 36, nr: 11 });
  const pe = braco(K, costa, -1, { rumo: -8, comp: 560, h: 150, larg: 190, seed: 53, pal: PAL.costao, dentro: 200, ns: 32, nr: 10 });
  K.marco('costao-direito', 'Costão direito do Félix', pd.tip.x, 70, pd.tip.z);
  K.marco('costao-esquerdo', 'Costão esquerdo do Félix', pe.tip.x, 60, pe.tip.z);
  pedras(K, { x: -(hw + 60), z: costa(-(hw + 60)) - 20, raio: 36, n: 12, tam: [3, 10], seed: 54, pal: PAL.costao });
  pedras(K, { x: hw + 70, z: costa(hw + 70) - 16, raio: 34, n: 8, tam: [3, 8], seed: 55, pal: PAL.costao });
  ilhaLonge(K, 'ilhas-ubatuba', 'Ilhas ao largo de Ubatuba (posição incerta)', 9, 2300, { rx: 740, rz: 220, h: 255, perfil: 'domo', seed: 56, lobos: 0.35, cumes: [{ ang: 0, r: 0.5, larg: 0.35, h: 180 }] });
  arvores(K, B, { x0: -(hw + 100), x1: hw + 110, d0: 36, d1: 46, n: 26, h: [7, 11], cor: PAL.amendoeira });
  for (const x of [hw + 30, hw + 75]) quiosque(K, x, B.ySolo(x, B.r(x, 3)), costa(x) + B.r(x, 3), -0.6, { palha: true, larg: 5 });
  banhistas(K, B, { x0: -(hw + 80), x1: hw + 100, crowd: K.crowd, n: 150, sois: 0.2 });
  return {
    marco: 'costao-direito', lineup: { x: 60, y: 2.2, z: -210, lookX: 60, lookY: 62, lookZ: 150, fov: 60 }, nevoa: 0.97,
    sol: sol(-26, -40, -150, 104, 96),
  };
}

function praiaGrande(K) {
  // Praia urbana de Ubatuba: quiosques em fila, guarda-sóis, prédios baixos, a serra ao fundo; Ilha Anchieta,
  // comprida e alta, ocupa o horizonte à direita do centro.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 60, f: 6, rd: 480, ad: 42, re: 600, ae: 40 });
  const B = praia(K, { x0: -(hw + 480), x1: hw + 340, costa, larg: 58, fundo: 'urbana', prof: 360 });
  serraDoMar(K, costa, -2000, 1900, { d0: 300, alt: 300, seed: 61 });
  braco(K, costa, 1, { raizX: B.x1 + 120, rumo: 14, comp: 600, h: 105, larg: 170, seed: 62, pal: PAL.costao });           // para as Toninhas
  braco(K, costa, -1, { raizX: B.x0 - 130, rumo: -16, comp: 640, h: 120, larg: 190, seed: 63, pal: PAL.costao });         // para o Tenório / Ponta Grossa
  const a = R(-5, 1900), b = R(26, 2300);
  // Ilha Anchieta: comprida, de mata, com a crista em vários morros (o mais alto perto do meio) e pontas de pedra
  cordao(K, a, b, { h: 230, larg: 360, mar: 1, seed: 64, perfil: 'domo', p: 0.62, ns: 44, nr: 10, sulcos: 0.30, nsulcos: 11, lobos: 0.24, rug: 0.16, ond: 0.14, incl: 0.46, faixa: 12, mata: 20, pal: PAL.costao, livre: 'z',
    cumes: [{ ang: 180, r: 0.15, larg: 0.58, h: 290, p: 0.9 }, { ang: 180, r: 0.64, larg: 0.42, h: 200, p: 0.9 }, { ang: 0, r: 0.44, larg: 0.52, h: 235, p: 0.9 }, { ang: 0, r: 0.80, larg: 0.30, h: 130, p: 0.9 }] });
  K.marco('ilha-anchieta', 'Ilha Anchieta', (a.x + b.x) / 2, 310, (a.z + b.z) / 2);
  predios(K, B, { x0: B.x0 + 60, x1: B.x1 - 20, alt: [12, 24], larg: [16, 28], vago: [4, 12], prof: 16 });
  predios(K, B, { x0: B.x0 + 110, x1: B.x1 - 60, d: 130, alt: [9, 21], larg: [14, 24], vago: [6, 16], prof: 14 });
  for (let x = B.x0 + 160; x <= B.x1 - 100; x += 80) quiosque(K, x, B.ySolo(x, B.r(x, 6)), costa(x) + B.r(x, 6), Math.atan((costa(x + 6) - costa(x - 6)) / 12), { cor: PAL.azulejo });
  coqueiros(K, B, { x0: B.x0 + 60, x1: B.x1 - 20, n: 40, d: 9, jit: 1.5 });
  postes(K, B, { x0: B.x0 + 20, x1: B.x1 - 10 });
  banhistas(K, B, { x0: B.x0 + 110, x1: B.x1 - 40, crowd: K.crowd, n: 380, sois: 0.42 });
  return {
    marco: 'ilha-anchieta', lineup: { x: -60, y: 2.2, z: -150, lookX: 150, lookY: 34, lookZ: 200, fov: 50 }, nevoa: 1.01,
    sol: sol(-12, -24, -110, 140, 134),                        // praia para L-SE: nasce no mar, de frente; põe-se atrás da cidade
  };
}

// ═════════════════════════════ RIO DE JANEIRO ═════════════════════════════

function arpoador(K) {
  // Referencial: a normal local da baía junto à pedra (≈ SO). A Pedra do Arpoador fecha a esquerda (L), fora do
  // corredor; a esquerda corre para Ipanema, cuja orla de prédios faz o arco da baía e termina no Dois Irmãos,
  // com a Pedra da Gávea por trás. Cagarras ao largo. Refletores na areia para o surfe noturno.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 30, f: 6, rd: 260, ad: 72, re: 240, ae: 30 });
  const X1 = hw + 520;                                             // fim da orla, ao pé do Dois Irmãos
  const B = praia(K, { x0: -(hw + 110), x1: X1, costa, larg: (x) => 46 + 20 * smooth(150, 420, x), fundo: 'urbana', prof: 300, cresc: 300 });
  // Pedra do Arpoador: laje lisa de gnaisse, comprida, mais alta na ponta do mar
  const xp = -(hw + 108);
  const pedra = cordao(K, { x: xp + 30, z: 80 }, { x: xp - 40, z: -540 }, { h: 26, larg: 92, mar: 1, lado: -1, livre: 'x', perfil: 'laje', p: 0.55, ond: 0.12, seed: 91, lobos: 0.22, rug: 0.10, sulcos: 0.10, nsulcos: 5, ns: 38, nr: 9, veg: 0.12, incl: 0.9, faixa: 6, pal: PAL.gnaisse, cumes: [{ ang: 0, r: 0.5, larg: 0.42, h: 36, p: 0.7 }] });
  K.marco('pedra-do-arpoador', 'Pedra do Arpoador', pedra.x, 30, pedra.z - 120);
  pedras(K, { x: pedra.x + 60, z: -330, raio: 50, n: 8, tam: [3, 9], seed: 92, pal: PAL.gnaisse, lado: -1, livre: 'x' });
  plateia(K, pedra, { x: pedra.x, z: pedra.z - 60, rx: 50, rz: 220, n: 170, ymin: 9 });
  arvores(K, B, { x0: -(hw + 90), x1: -(hw - 110), d0: 66, d1: 130, n: 16, h: [6, 10] });                    // parque atrás da areia
  predios(K, B, { x0: -(hw + 100), x1: -(hw - 120), d: 150, alt: [30, 45], larg: [18, 28], vago: [3, 9], prof: 20 });
  predios(K, B, { x0: -(hw + 260), x1: -(hw - 60), d: 235, alt: [33, 51], larg: [20, 30], vago: [5, 14], prof: 22, y: 4 });
  // paredão de Ipanema e Leblon
  predios(K, B, { x0: -(hw - 130), x1: X1 - 20, alt: [36, 48], larg: [18, 30], vago: [1.5, 5], prof: 20 });
  predios(K, B, { x0: -(hw - 90), x1: X1 - 40, d: 150, alt: [30, 54], larg: [20, 34], vago: [6, 18], prof: 22 });
  // Morro do Cantagalo atrás de Ipanema
  const cg = morro(K, { x: 330, z: costa(330) + 620, rx: 360, rz: 270, h: 190, perfil: 'domo', p: 0.7, seed: 93, ns: 26, nr: 8, veg: 0.75, y0: 4, pal: PAL.gnaisse });
  luzesEncosta(K, { x: 330, z: costa(330) + 520, rx: 240, rz: 150, alt: cg, n: 70, ymin: 30, ymax: 140, tam: 2.4 });
  // Morro Dois Irmãos visto de Ipanema: o Irmão Maior do lado do mar, pontudo, mais alto que largo, com a LAJE nua e
  // inclinada virada para a praia e o flanco do mar a prumo (Vidigal no pé); o Menor do lado de terra, mais baixo e
  // redondo, descendo comprido; a sela entre os dois fica a meia altura.
  const di = { x: X1 + 60, z: costa(X1) - 60 };
  const pM = { x: di.x - 140, z: di.z - 330 }, pm = { x: di.x + 40, z: di.z - 90 }, fr = FRENTE(pM), hM = 290, hm = 232;
  const irm = morro(K, {
    x: pM.x, z: pM.z, rx: 0.74 * hM, rz: 0.76 * hM, h: hM, perfil: 'pao', p: 1.7, q: 1.15, seed: 94, lobos: 0.10, rug: 0.10, sulcos: 0.16, nsulcos: 7, ns: 38, nr: 13, aneis: 1.25,
    veg: 0.95, incl: 0.50, cumeNu: 0.08, mar: 1, faixa: 8, pal: PAL.gnaisse, mata: 13,
    setores: [
      { ang: fr - 8, larg: 60, nu: 1, v0: 0, v1: 0.55, p: 2.1, q: 1.12 },         // a laje: convexa, lisa, nua até pouco mais da metade
      { ang: fr + 90, larg: 70, k: 0.84, p: 1.5, q: 1.05 },                       // flanco do mar, reto e a prumo
      { ang: fr + 62, larg: 46, casas: 0.9, v0: 0.50, v1: 0.97 },                 // Vidigal
      { ang: fr - 90, larg: 60, k: 1.10, p: 1.3, q: 1.3 },                        // desce côncavo para a sela
    ],
  });
  morro(K, {
    x: pm.x, z: pm.z, rx: 0.80 * hm, rz: 0.84 * hm, h: hm, perfil: 'pao', p: 1.8, q: 1.15, seed: 95, lobos: 0.10, rug: 0.10, sulcos: 0.18, nsulcos: 7, ns: 34, nr: 11, aneis: 1.2,
    veg: 0.97, incl: 0.48, cumeNu: 0.10, y0: 2, pal: PAL.gnaisse, mata: 13,
    setores: [{ ang: fr - 90, larg: 75, k: 1.55, p: 1.4, q: 1.3 }, { ang: fr + 90, larg: 60, k: 0.9, p: 2.0 }, { ang: fr, larg: 46, nu: 0.8, v0: 0, v1: 0.30 }],
  });
  K.marco('dois-irmaos-rio', 'Morro Dois Irmãos', irm.x, hM - 10, irm.z);
  luzesEncosta(K, { x: irm.x - 120, z: irm.z + 20, rx: 150, rz: 130, alt: irm, n: 150, ymin: 30, ymax: 190, tam: 7, longe: true });    // Vidigal, na encosta do mar
  // Pedra da Gávea, atrás e à esquerda: maciço de mata com o BLOCO de topo chato e paredes a prumo em cima, a Pedra
  // Bonita como ombro do lado de terra, caindo direto no mar do outro
  const pg = R(17.5, 4000);
  pedraDaGavea(K, pg, { mar: 1, rot: -25, h: 480, ar: 0.12 });
  K.marco('pedra-da-gavea', 'Pedra da Gávea', pg.x, 475, pg.z);
  pontas(K, [[24, 3900, 30, 5200, 170, 420, 0.3]], { pal: PAL.gnaisse, seed: 97, mata: 0 });       // costa de São Conrado/Joá descendo para o mar
  // Ilhas Cagarras (aproximadas e trazidas para dentro do quadro; ver relatório): ilhotas de pedra de costão a prumo e
  // topo arredondado com mata rala; a Ilha Redonda mais longe
  const c0 = R(-15, 2000);
  const cag = (dx, dz, rx, rz, h, seed) => ilha(K, { x: c0.x + dx, z: c0.z + dz, rx, rz, h, perfil: 'pao', p: 3.0, q: 0.55, seed, ns: 22, nr: 7, lobos: 0.28, rug: 0.26, sulcos: 0.2, veg: 0.6, incl: 0.62, faixa: 24, ar: 0.2, pal: PAL.gnaisse });
  cag(0, 0, 250, 130, 165, 98); cag(-420, 50, 160, 110, 112, 99); cag(480, -80, 300, 110, 98, 100);
  K.marco('cagarras', 'Ilhas Cagarras', c0.x, 165, c0.z);
  ilhaLonge(K, 'ilha-redonda', 'Ilha Redonda', -34, 3300, { rx: 300, rz: 280, h: 270, perfil: 'pao', p: 2.6, q: 0.7, seed: 101, veg: 0.6, incl: 0.6, faixa: 24, ar: 0.2, pal: PAL.gnaisse });
  // orla: postos, quiosques, coqueiros, postes, refletores
  for (const x of [-250, 120, 520]) posto(K, x, B.ySolo(x, B.W(x) - 3), costa(x) + B.W(x) - 4 * B.S(x), Math.atan((costa(x + 6) - costa(x - 6)) / 12));
  for (let x = -230; x <= X1 - 60;) { quiosque(K, x, B.ySolo(x, B.r(x, 5)), costa(x) + B.r(x, 5), Math.atan((costa(x + 6) - costa(x - 6)) / 12), { larg: 4.5 }); x += 95 / B.S(x); }
  coqueiros(K, B, { x0: -(hw + 60), x1: X1 - 40, n: 60, d: 7, jit: 1.5 });
  postes(K, B, { x0: -(hw + 90), x1: X1 - 10, alt: 10, tam: 2.2 });
  const m1 = -(hw + 20), m2 = -(hw - 90);
  refletor(K, m1, B.ySolo(m1, 44), costa(m1) + 44, 27, 5);
  refletor(K, m2, B.ySolo(m2, 50), costa(m2) + 50, 27, 5);
  refletor(K, -70, B.ySolo(-70, 54), costa(-70) + 54, 27, 5);
  refletor(K, 60, B.ySolo(60, 54), costa(60) + 54, 27, 5);
  K.marco('refletores', 'Refletores do surfe noturno', m1, 30, costa(m1) + 44);
  banhistas(K, B, { x0: -(hw + 80), x1: X1 - 100, crowd: K.crowd, n: 480, sois: 0.4, foco: [{ x: -(hw - 40), raio: 110 }, { x: 0, raio: 140 }] });
  return {
    marco: 'dois-irmaos-rio', lineup: { x: -(hw - 73), y: 2.5, z: -300, lookX: -(hw + 45), lookY: 25, lookZ: 60, fov: 50 }, nevoa: 0.79,
    foco: { x: -(hw - 20), y: 30, z: -60, alcance: 210, cor: [1.5, 1.65, 1.8] },
    // nasce atrás da pedra; de tarde desce sobre o Dois Irmãos e se põe no flanco dele, do lado do mar; à noite, a lua sobre as Cagarras
    sol: sol(-100, -118, 140, 30, 24, { elTarde: 12, lua: { az: -11, el: 18 } }),            // 24°: entre a Gávea e o Irmão Maior
  };
}

function prainha(K) {
  // Meia-lua dentro de reserva: dois costões de mata, anfiteatro de morro atrás, nenhum prédio.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 40, f: 7, rd: 260, ad: 55, re: 260, ae: 55 });
  const B = praia(K, { x0: -(hw + 130), x1: hw + 130, costa, larg: 40, fundo: 'restinga', prof: 130 });
  serra(K, { x0: -1150, x1: 1150, costa, d0: 80, d1: 700, base: 4, alt: 270, seed: 71, esp: 380, nx: 50, nz: 9, curva: 1.15, nu: 0.12, pal: PAL.gnaisse, mata: true });
  const pd = braco(K, costa, 1, { rumo: 5, comp: 780, h: 190, larg: 230, seed: 72, dentro: 220, ns: 36, nr: 11, pal: PAL.gnaisse });
  const pe = braco(K, costa, -1, { rumo: -3, comp: 720, h: 165, larg: 210, seed: 73, dentro: 220, ns: 36, nr: 11, pal: PAL.gnaisse });
  K.marco('costao-direito', 'Costão direito da Prainha', pd.tip.x, 70, pd.tip.z);
  K.marco('costao-esquerdo', 'Costão esquerdo da Prainha', pe.tip.x, 60, pe.tip.z);
  pedras(K, { x: -(hw + 60), z: costa(-(hw + 60)) - 20, raio: 40, n: 12, tam: [3, 10], seed: 74, pal: PAL.gnaisse });
  pedras(K, { x: hw + 60, z: costa(hw + 60) - 20, raio: 40, n: 12, tam: [3, 10], seed: 75, pal: PAL.gnaisse });
  // no mar: uma ilha rochosa perto (laje com mata no topo) e a restinga da Marambaia fechando o horizonte à direita
  ilhaLonge(K, 'ilha-das-palmas', 'Ilha das Palmas (posição incerta)', 17, 1250, { rx: 240, rz: 160, h: 145, perfil: 'domo', p: 0.7, seed: 86, pal: PAL.gnaisse, veg: 0.7, mata: 26 });
  cordao(K, R(42, 4200), R(30, 5600), { h: 250, larg: 320, mar: 1, seed: 85, ns: 22, nr: 6, pal: PAL.gnaisse, livre: 'z' });
  for (const x of [-60, 20, 100]) quiosque(K, x, B.ySolo(x, B.r(x, 8)), costa(x) + B.r(x, 8), 0, { palha: true });
  coqueiros(K, B, { x0: -hw, x1: hw, n: 14, d: 5 });
  arvores(K, B, { x0: -(hw + 80), x1: hw + 80, d0: 46, d1: 110, n: 34, h: [6, 10] });
  postes(K, B, { x0: -200, x1: 200, d: 70, passo: 60 });
  banhistas(K, B, { x0: -(hw + 60), x1: hw + 60, crowd: K.crowd, n: 240, sois: 0.3 });
  return {
    marco: 'costao-direito', lineup: { x: 40, y: 2.2, z: -230, lookX: 0, lookY: 55, lookZ: 160, fov: 60 }, nevoa: 0.88,
    sol: sol(-34, -52, -165, 26, 31),                       // nasce no mar, à esquerda; põe-se no mar, rente à ponta do costão direito
  };
}

function grumari(K) {
  // Praia longa de areia avermelhada, restinga larga, morros atrás, nenhuma construção. O costão do lado da
  // Prainha fecha a esquerda; duas ilhas perto, no mar; a costa segue à direita até Guaratiba.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 60, f: 6, rd: 2200, ad: 22, re: 320, ae: 50 });
  const B = praia(K, { x0: -(hw + 150), x1: 2100, costa, larg: 56, fundo: 'restinga', prof: 420, cresc: 300 });
  serra(K, { x0: -1100, x1: 2700, costa, d0: 300, d1: 1200, base: 4, alt: 300, seed: 81, esp: 520, nx: 60, nz: 8, curva: 1.2, nu: 0.1, pal: PAL.gnaisse, mata: true });
  const pe = braco(K, costa, -1, { rumo: -5, comp: 780, h: 175, larg: 230, seed: 82, dentro: 260, ns: 36, nr: 11, pal: PAL.gnaisse });
  K.marco('costao-esquerdo', 'Costão entre Grumari e Prainha', pe.tip.x, 70, pe.tip.z);
  pedras(K, { x: -(hw + 70), z: costa(-(hw + 70)) - 20, raio: 40, n: 12, tam: [3, 10], seed: 83, pal: PAL.gnaisse });
  braco(K, costa, 1, { raizX: 2250, rumo: 30, comp: 700, h: 130, larg: 260, seed: 84, dentro: 300, pal: PAL.gnaisse, mata: 0 });
  cordao(K, R(46, 3300), R(36, 4700), { h: 240, larg: 320, mar: 1, seed: 85, ns: 22, nr: 6, pal: PAL.gnaisse, livre: 'z' });      // Guaratiba / Marambaia ao longe
  ilhaLonge(K, 'ilha-das-palmas', 'Ilha das Palmas (posição incerta)', -12, 820, { rx: 190, rz: 140, h: 104, perfil: 'domo', p: 0.7, seed: 86, pal: PAL.gnaisse, veg: 0.75, mata: 24 });
  ilhaLonge(K, 'ilha-das-pecas', 'Ilha das Peças (posição incerta)', 17, 1250, { rx: 250, rz: 140, h: 135, perfil: 'domo', seed: 87, pal: PAL.gnaisse, veg: 0.6, cumes: [{ ang: 180, r: 0.5, larg: 0.4, h: 70 }] });
  for (const x of [-150, 120]) quiosque(K, x, B.ySolo(x, B.r(x, 8)), costa(x) + B.r(x, 8), 0, { palha: true });
  arvores(K, B, { x0: -(hw + 120), x1: 1400, d0: 80, d1: 380, n: 60, h: [4, 7], cor: PAL.restinga });
  banhistas(K, B, { x0: -(hw + 100), x1: 600, crowd: K.crowd, n: 200, sois: 0.25 });
  return {
    marco: 'ilha-das-palmas', lineup: { x: 160, y: 2.2, z: -190, lookX: -230, lookY: 50, lookZ: 160, fov: 56 }, nevoa: 0.88,
    sol: sol(-32, -50, -172, 40, 46),                       // de tarde o sol baixa sobre o mar, à direita
  };
}

function macumba(K) {
  // Praia aberta do Recreio: a Pedra do Pontal fica no mar, à esquerda do pico (liberdade declarada no relatório); calçadão,
  // quiosques e prédios baixos; à direita os morros da Prainha. Ao longe, à esquerda, a Pedra da Gávea.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 60, f: 6, rd: 520, ad: 44, re: 700, ae: 14 });
  // Pedra do Pontal: na maré alta é ilha. Fica ao largo, um pouco à esquerda do pico (aparece nos dois lados); a
  // língua de areia do tômbolo sai do canto esquerdo da praia na direção dela e some na água.
  const xt = -(hw + 170), pp = R(-12, 760);
  const B = praia(K, { x0: -(hw + 620), x1: hw + 460, costa, larg: (x) => 58 + 50 * smooth(100, 0, Math.abs(x - xt)), fundo: 'urbana', prof: 320 });
  ilha(K, { x: pp.x, z: pp.z, rx: 150, rz: 200, h: 100, perfil: 'pao', p: 2.2, q: 0.8, seed: 101, lobos: 0.2, rug: 0.14, sulcos: 0.2, ns: 32, nr: 10, veg: 0.6, incl: 0.74, faixa: 6, pal: PAL.gnaisse, livre: 'z', mata: 16, mataEsc: 0.8 });
  K.marco('pedra-do-pontal', 'Pedra do Pontal', pp.x, 100, pp.z);
  cordao(K, { x: xt - 10, z: costa(xt) + 20 }, { x: xt + 60, z: costa(xt) - 330 }, { h: 2.2, larg: 46, perfil: 'laje', p: 0.5, seed: 102, lobos: 0.1, rug: 0.1, sulcos: 0, ns: 18, nr: 4, veg: 0, base: 2.2, corte: -0.3, lado: -1, livre: 'x', mata: 0, ond: 0, chao: 'areia', pal: { mata: K.areia, mata2: K.areia, rocha: K.areia, rocha2: K.areia } });
  pedras(K, { x: pp.x - 150, z: pp.z + 190, raio: 50, n: 8, tam: [3, 8], seed: 103, pal: PAL.gnaisse, livre: 'z' });
  // direita: morros da Prainha e a costa adiante
  const pd = braco(K, costa, 1, { raizX: B.x1 + 150, rumo: 6, comp: 860, h: 210, larg: 280, seed: 104, dentro: 320, ns: 36, nr: 11, pal: PAL.gnaisse });
  K.marco('morros-da-prainha', 'Morros da Prainha', pd.tip.x, 90, pd.tip.z);
  cordao(K, R(52, 2700), R(44, 3900), { h: 220, larg: 300, mar: 1, seed: 105, ns: 24, nr: 7, pal: PAL.gnaisse, livre: 'z' });
  // esquerda, ao longe: a costa da Barra termina na Pedra da Gávea (trazida ~45° para dentro do quadro; ver relatório)
  const pg = R(-37, 5200);
  pedraDaGavea(K, pg, { mar: -1, rot: 25, h: 560, ar: 0.3 });              // vista do oeste: o mar fica à direita dela, a Pedra Bonita à esquerda
  K.marco('pedra-da-gavea', 'Pedra da Gávea (ao longe)', pg.x, 555, pg.z);
  cordao(K, R(-56, 3600), R(-43, 5000), { h: 120, larg: 300, mar: 1, seed: 107, ns: 18, nr: 5, pal: PAL.gnaisse, livre: 'z' });
  serra(K, { x0: -1800, x1: 1500, costa, d0: 900, d1: 2600, alt: 520, seed: 108, esp: 800, nx: 44, nz: 6, pal: PAL.gnaisse });      // Maciço da Pedra Branca
  predios(K, B, { x0: B.x0 + 20, x1: B.x1 - 120, alt: [9, 18], larg: [16, 30], vago: [5, 14], prof: 16 });
  predios(K, B, { x0: B.x0 + 60, x1: B.x1 - 180, d: 150, alt: [12, 30], larg: [18, 30], vago: [8, 22], prof: 18 });
  for (let x = B.x0 + 100; x <= B.x1 - 180; x += 110) quiosque(K, x, B.ySolo(x, B.r(x, 5)), costa(x) + B.r(x, 5), Math.atan((costa(x + 6) - costa(x - 6)) / 12), { larg: 5 });
  posto(K, 60, B.ySolo(60, B.W(60) - 3), costa(60) + B.W(60) - 3, 0.1);
  coqueiros(K, B, { x0: B.x0 + 40, x1: B.x1 - 80, n: 50, d: 8, jit: 1.5 });
  postes(K, B, { x0: B.x0 + 20, x1: B.x1 - 20 });
  banhistas(K, B, { x0: B.x0 + 60, x1: B.x1 - 100, crowd: K.crowd, n: 340, sois: 0.35 });
  return {
    marco: 'pedra-do-pontal', lineup: { x: 120, y: 2.4, z: -34, lookX: -158, lookY: 55, lookZ: -943, fov: 50 }, nevoa: 0.88,
    sol: sol(-48, -60, -175, 34, 39),                       // põe-se no mar, ao lado dos morros da Prainha
  };
}

function itauna(K) {
  // O Point: costão e laje no canto esquerdo; a esquerda corre pela baía na direção do promontório da igreja de
  // Nossa Senhora de Nazareth, branca, que avança no mar à direita, com o canal da barra e a lagoa atrás.
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 40, f: 7, rd: 300, ad: 48, re: 260, ae: 34 });
  const B = praia(K, { x0: -(hw + 120), x1: hw + 100, costa, larg: 64, fundo: 'vila', prof: 240 });
  // costão do Point e a laje
  const pe = braco(K, costa, -1, { rumo: -2, comp: 760, h: 50, larg: 110, seed: 111, dentro: 120, veg: 0.5, incl: 0.8, ns: 30, nr: 8, pal: PAL.gnaisse, mata: 0 });
  K.marco('point-de-itauna', 'Costão do Point', pe.tip.x, 20, pe.tip.z);
  morro(K, { x: pe.tip.x + 150, z: pe.tip.z + 120, rx: 60, rz: 38, h: 1.8, perfil: 'mesa', p: 0.8, seed: 112, veg: 0, mar: 1, base: 1.4, lobos: 0.3, rug: 0.5, sulcos: 0, ns: 16, nr: 3, pal: PAL.gnaisse, lado: -1, livre: 'z' });
  pedras(K, { x: pe.tip.x + 60, z: pe.tip.z - 40, raio: 50, n: 10, tam: [3, 8], seed: 113, pal: PAL.gnaisse, livre: 'z' });
  // promontório da igreja: avança no mar, inclinado para dentro da baía
  const pr = cordao(K, { x: hw + 190, z: 90 }, { x: hw + 40, z: -790 }, { h: 46, larg: 120, mar: 1, lado: 1, livre: 'x', perfil: 'mesa', p: 0.55, seed: 114, lobos: 0.18, rug: 0.1, sulcos: 0.12, ns: 36, nr: 9, veg: 0.55, incl: 0.8, faixa: 7, pal: PAL.gnaisse });
  const ix = pr.x - 62, iz = pr.z - 210;                    // a meio caminho da ponta: cabe no quadro deitado e no em pé
  igreja(K, ix, (pr(ix, iz) ?? 38) - 0.5, iz, Math.PI * 0.62, { escala: 2.3, torre: 1 });
  K.marco('igreja-nazareth', 'Igreja de Nossa Senhora de Nazareth', ix, 75, iz);
  // canal da barra, a lagoa atrás da vila
  const xc = hw + 60;
  K.M.placa([xc, 0.08, costa(xc) + 10], [xc + 40, 0.08, costa(xc + 40) + 10], [xc + 95, 0.08, costa(xc + 40) + 420], [xc + 15, 0.08, costa(xc) + 420], [0, 1, 0], [0.1, 0.2, 0.2], TIPO.AGUA);
  for (let x = -900; x < 900; x += 200) K.M.placa([x, 4.6, costa(x) + 330], [x + 200, 4.6, costa(x + 200) + 330], [x + 200, 4.6, costa(x + 200) + 1300], [x, 4.6, costa(x) + 1300], [0, 1, 0], [0.1, 0.2, 0.2], TIPO.AGUA);
  K.marco('lagoa', 'Lagoa de Saquarema', 300, 0, 600);
  serra(K, { x0: -1600, x1: 2200, costa, d0: 1300, d1: 2600, alt: 240, seed: 115, esp: 700, nx: 40, nz: 5, pal: PAL.gnaisse, ar: 0.3 });
  // para oeste, atrás da igreja, a costa segue em planos: a ponta baixa de Ponta Negra (farol) e, ao fundo, os morros de Maricá
  pontas(K, [[35, 3000, 52, 3500, 115, 300, 0.25], [40, 4700, 62, 5700, 340, 520, 0.6]], { pal: PAL.gnaisse, seed: 250, mata: 0 });
  K.marco('ponta-negra', 'Ponta Negra (ao longe)', R(36, 3000).x, 110, R(36, 3000).z);
  // palanque do campeonato, bandeiras, vila
  const px = 150, pz = costa(px) + B.W(px) - 14, py = B.ySolo(px, B.W(px) - 14);
  K.M.caixa(px, py, pz, 34, 5, 12, 0, [0.05, 0.09, 0.2], { tipo: TIPO.FACHADA, par: 0.4, vao: 4, andar: 2.5, teto: [0.8, 0.8, 0.8] });
  K.M.caixa(px, py + 5, pz + 2, 22, 4, 8, 0, [0.8, 0.8, 0.82], { tipo: TIPO.FACHADA, par: 0.7, vao: 3.6, andar: 4, teto: [0.1, 0.1, 0.12] });
  for (let i = 0; i < 12; i++) bandeira(K, px - 60 + i * 11, B.ySolo(px, 40), costa(px - 60 + i * 11) + B.W(px) - 22, PAL.roupas[i % PAL.roupas.length], 7);
  LUZ(K, px, py + 9, pz - 5, PAL.luzFria, 5);
  K.marco('palanque', 'Palanque do campeonato', px, py + 9, pz);
  casas(K, B, { x0: -(hw + 60), x1: hw + 40, d0: 90, d1: 230, n: 60, sobrado: 0.45 });
  predios(K, B, { x0: -200, x1: hw, d: 110, alt: [9, 15], larg: [14, 22], vago: [14, 40], prof: 14 });
  coqueiros(K, B, { x0: -(hw + 60), x1: hw + 60, n: 30, d: 8 });
  arvores(K, B, { x0: -(hw + 90), x1: hw + 70, d0: 74, d1: 90, n: 26, h: [5, 8], cor: PAL.amendoeira });
  postes(K, B, { x0: -(hw + 80), x1: hw + 80, d: 84 });
  banhistas(K, B, { x0: -(hw + 90), x1: hw + 70, crowd: K.crowd, n: 520, sois: 0.3, foco: [{ x: px, raio: 130 }, { x: -40, raio: 90 }] });
  return {
    marco: 'igreja-nazareth', lineup: { x: 120, y: 2.2, z: -420, lookX: ix, lookY: 30, lookZ: iz - 40, fov: 44 }, nevoa: 0.88,
    sol: sol(-50, -62, -165, 46, 38),                       // põe-se no mar, na ponta do promontório, ao lado da igreja
  };
}

/** Litoral sem composição própria: baía com restinga, serra, dois costões e ilhas. */
export function generico(K) {
  const hw = K.cor.hw;
  const costa = costaBaia({ c: hw + 60, f: 6, rd: 600, ad: 40, re: 600, ae: 40 });
  const B = praia(K, { x0: -(hw + 500), x1: hw + 500, costa, larg: 46, fundo: 'restinga', prof: 300 });
  serra(K, { x0: -1900, x1: 1900, costa, d0: 200, d1: 900, alt: 210, seed: 3, nx: 50, nz: 7, mata: true });
  braco(K, costa, -1, { raizX: B.x0 - 120, rumo: -10, comp: 600, h: 150, larg: 220, seed: 11 });
  braco(K, costa, 1, { raizX: B.x1 + 120, rumo: 10, comp: 600, h: 130, larg: 220, seed: 5 });
  ilhaLonge(K, 'ilha-1', 'Ilha', 20, 2200, { rx: 430, rz: 220, h: 190, perfil: 'domo', seed: 8 });
  ilhaLonge(K, 'ilha-2', 'Ilha', -14, 3000, { rx: 520, rz: 260, h: 230, perfil: 'domo', seed: 2 });
  coqueiros(K, B, { x0: -500, x1: 500, n: 20 });
  banhistas(K, B, { x0: -400, x1: 400, crowd: K.crowd, n: 120, sois: 0.2 });
  return { lineup: { x: 0, y: 1.7, z: -260, lookX: 0, lookY: 40, lookZ: 200, fov: 52 } };
}

export const PRAIAS = {
  cacimba, boldro, bode, conceicao,
  maresias, itamambuca, camburi, felix, 'praia-grande': praiaGrande,
  arpoador, prainha, grumari, macumba, itauna,
};
