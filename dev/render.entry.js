// Bancada do render. Parâmetros de URL:
//   height=1.6 hollow=0.6 peel=8.5 length=220 seed=7      parâmetros do pico (makeWaveSpec)
//   side=dir|esq (ou −1|1)      cam=jogo|tubo|replay|menu      replay=0..3 (lateral|perseguicao|drone|tubo)
//   hora=amanhecer|manha|meio-dia|tarde|por-do-sol|noite|nublado      wind=terral|sem-vento|lateral|maral
//   praia=cacimba|…             usa cor da água e areia de src/data/beaches.js (só a parte visual; a onda segue os parâmetros)
//   q=alto|medio|baixo|auto     adapt=0|1      hud=0|1      auto=0 (não anima sozinho; use __step)
//   t=12.5                      instante inicial
//   path=linha|tubo|aereo|parado   caminho roteirizado do substituto      ds=8 (distância ao curl)  u=0.5
//   mix=tubo|cheia|parede…      força um tipo de seção em toda a onda
//   bot=pump|cavadaBatida|aereo|cutback|tubo|floater|iniciante|aleatorio|parado|reto
//                               usa a simulação de verdade (sim/ride.js) guiada por um bot (sim/bots.js)
//   yaw=-13 fov=44 surfer=0.24 camh=0.55 | yawp=-60 fovp=56 pitchp=10   afinação da câmera de jogo (ver CameraRig.params)
//   sunaz=-11 sunel=6           sol "do cenário" fixo (testa o caminho userData.sun[hora] sem depender do cenário)
//   marco=-120,60,90            marco "do cenário" fixo (x, y, z no referencial do cenário) para o plano de abertura
//   intro=2.4                   começa com o plano de abertura: view.setCamera('jogo', { intro })
//   __measure()                 frações de tela medidas: surfista, face (base→lábio), metros de onda à frente
// Funções globais (determinísticas, para capturas):
//   __goto(t, aquecimento=2.5)  salta para o instante t, simulando `aquecimento` s antes (partículas, rastro, câmera)
//   __step(n, desenhar=true)    avança n passos de 1/120 s        __render()        __stats()
//   __intro(s)                  dispara o plano de abertura           __viewStep(n)     n quadros de 1/60 s só da vista
//                               (simulação parada, como na contagem 3-2-1 do jogo)
import { Wave, makeWaveSpec } from '../src/sim/wave.js';
import { Ride } from '../src/sim/ride.js';
import { makeBot } from '../src/sim/bots.js';
import { BEACHES } from '../src/data/beaches.js';
import { GameView } from '../src/render/view.js';

const Q = new URLSearchParams(location.search);
const num = (k, d) => (Q.has(k) && Q.get(k) !== '' && isFinite(+Q.get(k)) ? +Q.get(k) : d);
const str = (k, d) => Q.get(k) || d;
const DT = 1 / 120;

const sideP = str('side', 'dir');
const side = sideP === 'esq' || sideP === '1' ? 1 : -1;
const mixP = Q.get('mix');
const peak = {
  height: num('height', 1.6), hollow: num('hollow', 0.6), peel: num('peel', 8.5), length: num('length', 220),
  steepTime: num('steep', 2.2), power: 1, ending: str('ending', 'ombro'), otherSide: 'quebrada', heightVar: 0,
  mix: mixP ? { [mixP]: 1 } : undefined,
};
const spec = makeWaveSpec(peak, num('seed', 7));
const wave = new Wave(spec);

const state = {
  t: 0, phase: 'face', s: 0, u: 0.5, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, speed: 0,
  fwd: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 }, rail: 0, gforce: 1, crouch: 0, slide: 0, turnRate: 0,
  phi: 0, sig: 0, inFoam: false, covered: false, tubeDepth: 0, curlDist: 0,
  airTime: 0, airHeight: 0, spin: 0, flip: 0, grab: false, balance: 1, side, stance: 'regular', frontside: side < 0,
};
const fake = { wave, state, side, drainEvents: () => [], done: false };
const botName = Q.get('bot');
let ride = fake, bot = null;
function newRide() {
  ride = new Ride({ wave, side, startTime: Q.has('start') ? num('start', 1.1) : undefined, assist: num('assist', 0.5) });
  bot = makeBot(botName);
  window.__ride = ride; window.__state = ride.state;
}
if (botName) newRide();

const canvas = document.getElementById('c');
const view = new GameView(canvas, { quality: str('q', 'alto'), adaptive: str('adapt', '0') === '1' });
const beach = Q.has('praia') ? BEACHES.find((b) => b.id === Q.get('praia')) || null : null;
const cond = { hour: str('hora', str('hour', beach ? beach.bestHour : 'manha')), wind: str('wind', 'terral') };
if (Q.has('sunaz') || Q.has('sunel') || Q.has('marco')) {
  // valores fixos "do cenário": entram em userData logo depois de o cenário ser construído, como se ele os expusesse
  const build = view._buildScenery.bind(view);
  view._buildScenery = () => {
    build();
    const ud = view.scenery && view.scenery.userData;
    if (!ud) return;
    if (Q.has('sunaz') || Q.has('sunel')) ud.sun = { [view._hour]: { az: num('sunaz', 0), el: num('sunel', 10) } };
    if (Q.has('marco')) {
      const m = Q.get('marco').split(',').map(Number);
      ud.landmarks = [{ id: 'teste', name: 'Marco de teste', x: m[0] || 0, y: m[1] || 0, z: m[2] || 0 }];
    }
  };
}
view.setBeach(beach, cond);
view.setRide(ride);
view.setCamera(str('cam', 'jogo'));
for (let i = 0; i < num('replay', 0); i++) view.nextReplayCamera();
if (Q.has('shake')) view.setOptions({ shake: str('shake', '1') !== '0' });
{
  const P = view.rig.params;
  if (Q.has('yaw')) P.yaw[1] = num('yaw', -13);
  if (Q.has('yawp')) P.yaw[0] = num('yawp', -60);
  if (Q.has('fov')) P.fov[1] = num('fov', 44);
  if (Q.has('fovp')) P.fov[0] = num('fovp', 56);
  if (Q.has('surfer')) P.surferMax[1] = num('surfer', 0.24);
  if (Q.has('camh')) P.camHeight0 = num('camh', 0.55);
  if (Q.has('pitchp')) P.pitchPortrait = num('pitchp', 10);
}
addEventListener('resize', () => view.resize());

// ───────────── caminho roteirizado sobre a superfície ─────────────
const path = str('path', 'linha'), dsP = num('ds', 8), uP = num('u', 0.5);
const fr = {}, fa = {}, fb = {};
function pathSU(t, out) {
  const curl = wave.curlS(t);
  if (path === 'tubo') { out.s = curl - dsP * 0.4 + 0.5 * Math.sin(t * 0.8); out.u = 0.3 + 0.06 * Math.sin(t * 1.3); }
  else if (path === 'parado') { out.s = curl + dsP; out.u = uP; }
  else { out.s = curl + dsP + 3 * Math.sin(t * 0.9); out.u = 0.55 + 0.35 * Math.sin(t * 1.7); }
  return out;
}
const su = {}, su1 = {}, su0 = {};
let lastDu = 0;
function setState(t) {
  const e = 0.02;
  pathSU(t, su); pathSU(t + e, su1); pathSU(t - e, su0);
  let air = 0;
  if (path === 'aereo') {
    // a cada 5 s: sobe a face, decola do lábio, voa 1,1 s
    const ph = t % 5;
    if (ph > 3.2 && ph < 4.3) { air = (ph - 3.2) / 1.1; su.u = su1.u = su0.u = 1; }
    else { const k = ph <= 3.2 ? ph / 3.2 : 0; su.u = 0.25 + 0.75 * k * k; su1.u = su.u + 0.01; su0.u = su.u - 0.01; }
  }
  const f = wave.frame(su.s, su.u, t, fr), a = wave.frame(su1.s, su1.u, t + e, fa);
  const ax = a.x, ay = a.y, az = a.z;
  const b = wave.frame(su0.s, su0.u, t - e, fb);
  const st = state;
  st.t = t; st.s = su.s; st.u = su.u;
  st.pos.x = f.x; st.pos.y = f.y; st.pos.z = f.z;
  st.vel.x = (ax - b.x) / (2 * e); st.vel.y = (ay - b.y) / (2 * e); st.vel.z = (az - b.z) / (2 * e);
  // em pé na prancha: o corpo fica entre a vertical e a normal da face (a simulação de verdade faz melhor)
  { const ux = f.n.x * 0.5, uy = f.n.y * 0.5 + 0.5, uz = f.n.z * 0.5, um = Math.hypot(ux, uy, uz) || 1;
    st.up.x = ux / um; st.up.y = uy / um; st.up.z = uz / um; }
  if (air > 0) {
    const h = 4 * air * (1 - air) * (1.2 + 0.5 * wave.H0);
    st.phase = 'air'; st.airHeight = h; st.airTime = air * 1.1;
    st.pos.y += h; st.pos.z -= 0.6 * Math.sin(air * Math.PI); st.vel.y = (1 - 2 * air) * 6;
    st.up.x = 0; st.up.y = Math.cos(air * 3) * 0.8 + 0.2; st.up.z = Math.sin(air * 3) * 0.6;
  } else { st.phase = 'face'; st.airHeight = 0; st.airTime = 0; }
  st.speed = Math.hypot(st.vel.x, st.vel.y, st.vel.z);
  // bico: velocidade projetada no plano da prancha
  const d = st.vel.x * st.up.x + st.vel.y * st.up.y + st.vel.z * st.up.z;
  let fx = st.vel.x - d * st.up.x, fy = st.vel.y - d * st.up.y, fz = st.vel.z - d * st.up.z;
  const m = Math.hypot(fx, fy, fz) || 1;
  st.fwd.x = fx / m; st.fwd.y = fy / m; st.fwd.z = fz / m;
  const du = (su1.u - su0.u) / (2 * e);
  st.turnRate = -1.7 * 1.7 * 0.35 * Math.sin(t * 1.7) * 4;
  st.rail = Math.max(-1, Math.min(1, st.turnRate / 3));
  st.phi = f.col.phi; st.sig = f.col.sig; st.covered = !!f.col.covered && air === 0;
  st.tubeDepth = st.covered ? Math.max(0, wave.curlS(t) - su.s) : 0;
  st.curlDist = su.s - wave.curlS(t);
  st.inFoam = su.u > f.col.foamLine;
  // curva forte: troca de sentido em u → evento `turn`
  if (path === 'linha' && lastDu !== 0 && Math.sign(du) !== Math.sign(lastDu)) {
    view.onEvent({ type: 'turn', t, power: 0.9, pos: { x: st.pos.x, y: st.pos.y, z: st.pos.z } });
  }
  if (path === 'aereo' && air === 0 && st._air > 0) view.onEvent({ type: 'land', t, quality: 0.6 });
  st._air = air;
  lastDu = du;
}

let simT = num('t', 6);
function stepOnce() {
  if (bot) {
    // simulação de verdade: o bot lê o estado e devolve o Intent; os eventos vão para a vista
    if (ride.done) return;
    ride.step(bot(ride.state));
    simT = ride.state.t;
    const evs = ride.drainEvents();
    for (let i = 0; i < evs.length; i++) view.onEvent(evs[i]);
    return;
  }
  simT += DT; setState(simT);
}
window.__step = (n = 1, draw = true) => {
  for (let i = 0; i < n; i++) { stepOnce(); if (i % 2 === 1) view.advance(1 / 60); }
  if (draw) view.render();
  return simT;
};
window.__goto = (t, warm = 2.5) => {
  if (bot) {
    // recomeça a onda e simula até t; a vista só acompanha os últimos `warm` segundos
    newRide();
    let guard = 0;
    while (!ride.done && ride.state.t < t - warm && guard++ < 120 * 120) { ride.step(bot(ride.state)); ride.drainEvents(); }
    simT = ride.state.t; view.setRide(ride);
    guard = 0;
    while (!ride.done && ride.state.t < t && guard++ < 120 * 120) window.__step(2, false);
    view.advance(0); view.render();
    return simT;
  }
  simT = Math.max(0, t - warm); lastDu = 0;
  setState(simT); view.setRide(ride);
  const n = Math.round((t - simT) / DT);
  window.__step(n, false);
  view.advance(0); view.render();
  return simT;
};
// Medição do enquadramento: projeta pontos do mundo na tela e devolve frações da altura/largura.
window.__measure = () => {
  const st = ride.state, cam = view.camera, sd = view.side, T = view.time;
  cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const P = view.surfer.group.position.clone().project(cam);
  const ndc = (x, y, z) => { const v = P.clone().set(sd * x, y, z).project(cam); return v; };
  const o = wave.column(st.pos.x, T, {}), b = wave.front(o, 0, {}), by = b.y, bz = b.z, l = wave.front(o, 1, {});
  const pb = ndc(st.pos.x, by, bz), pl = ndc(st.pos.x, l.y, l.z);
  // surfista: silhueta real (todos os vértices das malhas) projetada
  view.surfer.group.updateMatrixWorld(true);
  let lo = 9, hi = -9;
  const v = P.clone();
  view.surfer.group.traverse((m) => {
    if (!m.isMesh) return;
    const pa = m.geometry.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld).project(cam);
      if (v.y < lo) lo = v.y; if (v.y > hi) hi = v.y;
    }
  });
  // faixa da parede em quadro: do ponto de base mais baixo ao lábio mais alto visíveis
  let wLo = 9, wHi = -9;
  for (let d = -30; d <= 60; d += 1) {
    const oo = wave.column(st.pos.x + d, T, {});
    const fb = wave.front(oo, 0, {}), q0 = ndc(st.pos.x + d, fb.y, fb.z);
    const fl = wave.front(oo, 1, {}), q1 = ndc(st.pos.x + d, fl.y, fl.z);
    if (Math.abs(q0.x) <= 1 && q0.z < 1) wLo = Math.min(wLo, Math.max(q0.y, -1));
    if (Math.abs(q1.x) <= 1 && q1.z < 1) wHi = Math.max(wHi, Math.min(q1.y, 1));
  }
  // metros de crista visíveis à frente e atrás do surfista
  const vis = (dir) => { let d = 0; for (; d < 80; d += 0.5) { const oo = wave.column(st.pos.x + dir * d, T, {}), f = wave.front(oo, 1, {}); const v = ndc(st.pos.x + dir * d, f.y, f.z); if (Math.abs(v.x) > 1 || v.z > 1 || Math.abs(v.y) > 1.2) break; } return d; };
  const r = (v) => Math.round(v * 1000) / 10;
  return {
    H: +(l.y - by).toFixed(2), surfistaPct: r((hi - lo) / 2), facePct: r((pl.y - pb.y) / 2), paredePct: r(Math.max(0, wHi - wLo) / 2),
    surfistaX: r((P.x + 1) / 2), baseY: r((1 - pb.y) / 2), labioY: r((1 - pl.y) / 2),
    frenteM: vis(1), atrasM: vis(-1), topoY: r((1 - hi) / 2), peY: r((1 - lo) / 2), fov: +cam.fov.toFixed(1), camY: +(cam.position.y - by).toFixed(2),
    dist: +cam.position.distanceTo(view.surfer.group.position).toFixed(1),
  };
};
window.__render = () => view.render();
window.__stats = () => view.stats();
window.__view = view; window.__wave = wave; window.__state = state;
window.__setCamera = (m) => { view.setCamera(m); view.rig.snap(); };
window.__setHora = (h) => { cond.hour = h; view.setBeach(beach, cond); };
window.__setWind = (w) => { cond.wind = w; view.setBeach(beach, cond); };
window.__nextReplay = () => view.nextReplayCamera();
window.__intro = (s = 2.4) => view.setCamera('jogo', { intro: s });
window.__viewStep = (n = 1, draw = true) => { for (let i = 0; i < n; i++) view.advance(1 / 60); if (draw) view.render(); };

if (!bot) setState(simT);
window.__goto(simT, num('warm', 2.5));
if (Q.has('intro')) { window.__intro(num('intro', 2.4)); view.advance(0); view.render(); }

const hud = document.getElementById('hud');
const showHud = str('hud', '1') !== '0';
if (!showHud) hud.style.display = 'none';
let last = 0, acc = 0, hudT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const real = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
  acc += real; let n = 0;
  while (acc >= DT && n < 6) { stepOnce(); acc -= DT; n++; }
  if (n === 6) acc = 0;
  view.update(real);
  if (showHud && (hudT += real) > 0.4) {
    hudT = 0; const s = view.stats();
    hud.textContent = `t ${simT.toFixed(1)}s  ${s.nivel} dpr ${s.dpr}  ${s.emaMs} ms\nvért ${s.vertices} (${s.colunas}×${s.faixas})  tri ${s.triangulos}  draws ${s.drawCalls}\nmalha ${s.malhaMs} ms  fase ${ride.state.phase}${ride.state.covered ? ' (tubo)' : ''}${bot ? '  bot ' + botName : ''}`;
  }
}
if (str('auto', '1') !== '0') requestAnimationFrame(loop);
window.__ready = true;
