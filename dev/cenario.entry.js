// Bancada do cenário: monta a GameView de verdade com a praia pedida e olha o litoral pelos enquadramentos do jogo.
// Parâmetros de URL:
//   praia=cacimba|boldro|bode|conceicao|maresias|itamambuca|camburi|felix|praia-grande|arpoador|prainha|grumari|macumba|itauna
//   hora=amanhecer|manha|meio-dia|tarde|por-do-sol|noite|nublado   (padrão: bestHour da praia)
//   q=alto|medio|baixo        nível de qualidade (orçamento do cenário)
//   cam=praia|jogo|menu|replay|topo|livre
//        praia  vista do line-up (userData.lineup do cenário): o fundo da seleção de praias do jogo
//        jogo   enquadramento de jogo, olhando para o mar (surfista substituto roteirizado)
//        topo   planta: câmera a `alt` m de altura (padrão 3200), mar para cima
//        livre  px,py,pz,lx,ly,lz,fov em coordenadas do cenário
//   side=esq|dir              lado da onda (padrão: o dominante da praia, por leftShare)
//   onda=0                    tira a onda nas vistas praia, livre e topo (só o terreno; o jogo nunca mostra assim)
//   t=6                       instante da onda (a praia chega com o tempo)        replay=0..3
//   height=1.6 peel=8.5 length=220   parâmetros do pico        hud=0|1        auto=0|1 (anima sozinho)
// Globais (determinísticos, para captura):
//   __goto(t)   __render()   __cam(modo)   __livre(px,py,pz,lx,ly,lz,fov)   __hora(h)   __q(nivel)
//   __stats()   números do cenário (triângulos, draw calls, luzes, montagem) e do quadro inteiro
//   __orcamento(n=5)   monta a praia atual n vezes em cada nível e devolve triângulos/draw calls/ms
//   __marcos()  marcos da praia com o rumo (graus a partir do mar aberto) vistos do pico
import * as THREE from 'three';
import { Wave, makeWaveSpec } from '../src/sim/wave.js';
import { BEACHES } from '../src/data/beaches.js';
import { GameView } from '../src/render/view.js';
import { buildScenery, ORCAMENTO } from '../src/render/scenery.js';

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) && Q.get(k) !== '' && isFinite(+Q.get(k)) ? +Q.get(k) : d);
const str = (k, d) => Q.get(k) || d;
const DT = 1 / 120;

const beach = BEACHES.find((b) => b.id === str('praia', 'arpoador')) || null;
const sideP = Q.get('side');
const side = sideP ? (sideP === 'esq' || sideP === '1' ? 1 : -1) : (beach && beach.leftShare < 0.5 ? -1 : 1);
const spec = makeWaveSpec({
  height: num('height', 1.6), hollow: num('hollow', 0.6), peel: num('peel', 8.5), length: num('length', 220),
  steepTime: 2.2, power: 1, ending: 'ombro', otherSide: 'quebrada', heightVar: 0,
}, num('seed', 7));
const wave = new Wave(spec);

// surfista substituto: segue a linha da onda à frente do curl, subindo e descendo a face
const state = {
  t: 0, phase: 'face', s: 0, u: 0.5, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, speed: 0,
  fwd: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, rail: 0, gforce: 1, crouch: 0, slide: 0, turnRate: 0,
  phi: 0, sig: 0, inFoam: false, covered: false, tubeDepth: 0, curlDist: 0,
  airTime: 0, airHeight: 0, spin: 0, flip: 0, grab: false, balance: 1, side, stance: 'regular', frontside: side < 0,
};
const ride = { wave, state, side, drainEvents: () => [], done: false };
const fr = {}, fa = {}, fb = {};
const su = (t) => ({ s: wave.curlS(t) + 8 + 3 * Math.sin(t * 0.9), u: 0.55 + 0.3 * Math.sin(t * 1.7) });
function setState(t) {
  const e = 0.02, a = su(t), a1 = su(t + e), a0 = su(t - e);
  const f = wave.frame(a.s, a.u, t, fr), p1 = wave.frame(a1.s, a1.u, t + e, fa);
  const x1 = p1.x, y1 = p1.y, z1 = p1.z;
  const p0 = wave.frame(a0.s, a0.u, t - e, fb), st = state;
  st.t = t; st.s = a.s; st.u = a.u;
  st.pos.x = f.x; st.pos.y = f.y; st.pos.z = f.z;
  st.vel.x = (x1 - p0.x) / (2 * e); st.vel.y = (y1 - p0.y) / (2 * e); st.vel.z = (z1 - p0.z) / (2 * e);
  const ux = f.n.x * 0.5, uy = f.n.y * 0.5 + 0.5, uz = f.n.z * 0.5, um = Math.hypot(ux, uy, uz) || 1;
  st.up.x = ux / um; st.up.y = uy / um; st.up.z = uz / um;
  st.speed = Math.hypot(st.vel.x, st.vel.y, st.vel.z);
  const d = st.vel.x * st.up.x + st.vel.y * st.up.y + st.vel.z * st.up.z;
  const fx = st.vel.x - d * st.up.x, fy = st.vel.y - d * st.up.y, fz = st.vel.z - d * st.up.z, m = Math.hypot(fx, fy, fz) || 1;
  st.fwd.x = fx / m; st.fwd.y = fy / m; st.fwd.z = fz / m;
  st.phi = f.col.phi; st.sig = f.col.sig; st.covered = false; st.curlDist = a.s - wave.curlS(t); st.inFoam = a.u > f.col.foamLine;
}

const canvas = document.getElementById('c');
const view = new GameView(canvas, { quality: str('q', 'alto'), adaptive: false });
const cond = { hour: str('hora', beach ? beach.bestHour : 'manha'), wind: str('wind', 'terral') };
/**
 * Sol por praia e hora: o cenário publica userData.sun[hora] = { az, el } (contrato) e a view o aplica em setBeach
 * (à noite a posição é a da lua). `__sol` guarda a hora, a linha da tabela e se a view aplicou mesmo; se um dia a
 * view deixar de aplicar, a bancada repete setBeach com `beach.sol` preenchido pela tabela para a captura não mentir.
 */
function setBeachComSol() {
  view.setBeach(beach, cond);
  const ud = view.scenery && view.scenery.userData, hora = view._hour;
  const s = ud && ud.sun && ud.sun[hora];
  window.__sol = { hora, tabela: s || null, aplicadoPelaView: !!(s && view._preset && Math.abs(view._preset.az - s.az) < 0.01 && Math.abs(view._preset.el - s.el) < 0.01) };
  if (s && !window.__sol.aplicadoPelaView && beach) view.setBeach({ ...beach, sol: s }, cond);
}
setBeachComSol();
view.setRide(ride);
let modo = str('cam', 'praia');
const livre = { px: num('px', 0), py: num('py', 2), pz: num('pz', -260), lx: num('lx', 0), ly: num('ly', 30), lz: num('lz', 100), fov: num('fov', 46) };
function aplicaModo() {
  view.setCamera(modo === 'topo' || modo === 'livre' ? 'praia' : modo);
  if (modo === 'replay') for (let i = 0; i < num('replay', 0); i++) view.nextReplayCamera();
  view.rig.snap();
}
aplicaModo();
addEventListener('resize', () => view.resize());

/** Câmeras da bancada que o jogo não tem (planta e livre): sobrepõem a câmera depois do advance. */
function sobrepoe() {
  const cam = view.camera, sz = view.scenery ? view.scenery.position.z : 160;
  if (modo === 'topo') {
    const alt = num('alt', 3200);
    cam.position.set(num('cx', 0), alt, sz + num('cz', -600));
    cam.up.set(0, 0, -1); cam.lookAt(num('cx', 0), 0, sz + num('cz', -600));
    cam.fov = 38; cam.far = 30000; cam.updateProjectionMatrix();
    if (view.scenery) view.scenery.children[0].material.uniforms.uNevoa.value = 0;       // planta sem névoa
  } else if (modo === 'livre') {
    cam.position.set(livre.px, livre.py, sz + livre.pz);
    cam.up.set(0, 1, 0); cam.lookAt(livre.lx, livre.ly, sz + livre.lz);
    cam.fov = livre.fov; cam.updateProjectionMatrix();
  }
}

let simT = num('t', 4);
function passo() { simT += DT; setState(simT); }
/**
 * `onda=0` tira a onda nas vistas praia, livre e topo, para olhar só o terreno. Não é uma situação do jogo: a
 * seleção de praias roda a câmera 'praia' com a onda de vitrine em cena, e sem onda a view não desenha o mar.
 */
const semOnda = () => (modo === 'praia' || modo === 'livre' || modo === 'topo') && Q.get('onda') === '0';
window.__goto = (t, warm = 2) => {
  if (semOnda()) {
    view.setRide(null); if (view.surfer && view.surfer.group) view.surfer.group.visible = false;
    view.rig.snap(); for (let i = 0; i < 20; i++) view.advance(1 / 60);
    view.rig.snap(); view.advance(0); sobrepoe(); view.render();
    return simT;
  }
  if (view.surfer && view.surfer.group) view.surfer.group.visible = true;
  simT = Math.max(0, t - warm); setState(simT); view.setRide(ride); view.rig.snap();
  const n = Math.round((t - simT) / DT);
  for (let i = 0; i < n; i++) { passo(); if (i % 2 === 1) view.advance(1 / 60); }
  view.advance(0); sobrepoe(); view.render();
  return simT;
};
window.__render = () => { view.advance(0); sobrepoe(); view.render(); };
window.__cam = (m) => { modo = m; aplicaModo(); return window.__goto(simT); };
window.__livre = (px, py, pz, lx, ly, lz, fov = 46) => { Object.assign(livre, { px, py, pz, lx, ly, lz, fov }); modo = 'livre'; aplicaModo(); return window.__goto(simT, 0.2); };
window.__hora = (h) => { cond.hour = h; setBeachComSol(); return window.__goto(simT, 0.2); };
window.__q = (nivel) => { view.setQuality(nivel); return window.__goto(simT, 0.2); };
window.__stats = () => {
  const g = view.scenery, s = g && g.userData.stats ? { ...g.userData.stats } : {};
  let dc = 0;
  if (g) g.traverse((o) => { if ((o.isMesh || o.isPoints) && o.visible) dc++; });
  return { cenario: { ...s, drawCallsAgora: dc }, quadro: view.stats(), shoreZ: +(g ? g.position.z : 0).toFixed(1), lado: side > 0 ? 'esquerda' : 'direita', hora: cond.hour };
};
window.__orcamento = (n = 5) => {
  const out = {};
  for (const nivel of Object.keys(ORCAMENTO)) {
    let ms = 0, pior = 0, st = null;
    for (let i = 0; i < n; i++) {
      const g = buildScenery(beach, view.env, { nivel, hour: cond.hour });
      st = g.userData.stats; ms += st.montagemMs; pior = Math.max(pior, st.montagemMs); g.userData.dispose();
    }
    out[nivel] = { triangulos: st.triangulos, teto: ORCAMENTO[nivel].tris, drawCalls: st.drawCalls, luzes: st.luzes, texturas: 0, recusados: st.recusados, msMedio: +(ms / n).toFixed(1), msPior: +pior.toFixed(1) };
  }
  return out;
};
window.__marcos = () => (view.scenery.userData.landmarks || []).map((m) => ({
  id: m.id, nome: m.name, x: Math.round(m.x), y: Math.round(m.y), z: Math.round(m.z),
  rumo: +(Math.atan2(m.x, -m.z - 230) * 180 / Math.PI).toFixed(1), dist: Math.round(Math.hypot(m.x, m.z + 230)),
}));
window.__view = view; window.THREE = THREE;

window.__goto(simT);
window.__pronto = true;

const hud = document.getElementById('hud');
if (str('hud', '0') === '0') hud.style.display = 'none';
if (str('auto', '0') === '1') {
  let last = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    const real = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    for (let n = Math.round(real / DT), i = 0; i < n; i++) passo();
    if (simT > wave.duration) simT = 0;
    view.advance(real); sobrepoe(); view.render();
    const s = window.__stats();
    hud.textContent = `${beach ? beach.id : 'generico'} · ${cond.hour} · ${s.cenario.nivel} · cenário ${s.cenario.triangulos} tri, ${s.cenario.drawCallsAgora} dc, ${s.cenario.montagemMs} ms · quadro ${s.quadro.triangulos} tri, ${s.quadro.drawCalls} dc · t=${simT.toFixed(1)}`;
  };
  requestAnimationFrame(loop);
}
