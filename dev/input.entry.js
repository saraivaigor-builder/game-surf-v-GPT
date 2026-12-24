// Bancada de controles do MARÉ ALTA.
// Superfície de jogo em tela cheia, botão de pausa, leitura ao vivo do Intent e dos dedos, e um
// surfista DE MENTIRA (cinemática simples no espaço da face) só para sentir os três esquemas.
// A física daqui não é a do jogo: serve para ver direção, giro e resposta, não velocidade nem pontuação.
//
// Parâmetros de URL:
//   scheme=direcao|borda|umtoque   side=-1 (direita, padrão) | 1 (esquerda)
//   roles=livre|lados   canhoto=1   sens=0.4..2.5   feedback=0   recenter=0
//   static=1 (o surfista não anda: os testes escrevem o estado)   heading=1 (publica state.heading)
//   trace=1 (grava o Intent lido dentro de cada evento de toque)   tall=1   ctl=1
//   axes=linha,sobe  câmera diagonal: ângulos NA TELA (0° = direita, 90° = cima) de "descer a linha" e
//                    de "subir a face". Ex.: axes=150,35 (retrato, direita). axes=retrato escolhe pelo lado.
//                    axes=nulo liga getAxes devolvendo null. Sem o parâmetro, getAxes não é passado.
//   tau=0..60 (settings.axesTau)   telaeixos=0 (settings.screenAxes desligado)
//   botao=jogo|jogo60|jogo-canhoto|jogo60-canhoto  botão de pausa com as medidas e a forma do HUD do jogo
//                    (redondo, 52 px a 8/10 px do canto; 60 px a 16/20 px em telas grandes; canhoto = à esquerda)
import { InputManager, SCHEME_INFO, SCHEMES } from '../src/input/index.js';
import { DEG, TAU, angDiff, clamp, damp, wrapPi } from '../src/core/math.js';

const q = new URLSearchParams(location.search);
const flag = (k) => q.get(k) === '1';
const side = q.get('side') === '1' ? 1 : -1;
const scheme = SCHEMES.includes(q.get('scheme')) ? q.get('scheme') : 'direcao';
if (flag('tall')) document.documentElement.classList.add('tall');
if (flag('ctl')) document.documentElement.classList.add('ctl');
const botao = q.get('botao') || '';
if (botao.startsWith('jogo')) {
  document.documentElement.classList.add('botao-jogo');
  if (botao.includes('60')) document.documentElement.classList.add('botao-60');
  if (botao.includes('canhoto')) document.documentElement.classList.add('botao-canhoto');
}

const surface = document.getElementById('surface');
const pauseBtn = document.getElementById('pause');
const readout = document.getElementById('readout');
const hint = document.getElementById('hint');
const pausedEl = document.getElementById('paused');
const ctx = surface.getContext('2d');

// ───────────────────────── surfista de bancada ─────────────────────────
const DT = 1 / 120;
const FACE_H = 6;                      // metros de face entre u = 0 e u = 1
const surfer = {
  t: 0, phase: 'face', s: 0, u: 0.45, speed: 7.5, side,
  fwd: { x: 1, y: 0, z: 0 }, turnRate: 0, spin: 0, flip: 0, airTime: 0, crouch: 0,
  _heading: 0, _vu: 0, _vs: 0,
};
if (q.get('phase')) surfer.phase = q.get('phase');
const publishHeading = flag('heading');

function syncFwd(st) {
  // Inclinação da face cresce com u: plana no pé, quase vertical no lábio (tu.y ≥ 0, tu.z ≤ 0).
  const slope = clamp(st.u, 0, 1) * 80 * DEG;
  const c = Math.cos(st._heading), sn = Math.sin(st._heading);
  st.fwd.x = c; st.fwd.y = sn * Math.sin(slope); st.fwd.z = -sn * Math.cos(slope);
  if (publishHeading) st.heading = st._heading;
}

function stepSurfer(st, it, dt) {
  st.t += dt;
  st.crouch = damp(st.crouch, it.action ? 1 : 0, 14, dt);
  if (st.phase === 'air') {
    st.airTime += dt;
    st._vu -= (9.81 / FACE_H) * dt;
    st.u += st._vu * dt; st.s += st._vs * dt;
    st.spin += it.steerX * 7 * dt; st.flip += it.steerY * 6 * dt;
    if (st.u <= 1 && st._vu < 0) {
      st.phase = 'face'; st.u = 1;
      st._heading = Math.atan2(st._vu * FACE_H, st._vs);
      st.speed = clamp(Math.hypot(st._vs, st._vu * FACE_H), 4, 14);
      st.spin = 0; st.flip = 0; st.airTime = 0;
    }
  } else if (st.phase === 'face' || st.phase === 'drop' || st.phase === 'floater') {
    const m = Math.hypot(it.steerX, it.steerY);
    let want = 0;
    if (m > 0) want = clamp(angDiff(st._heading, Math.atan2(it.steerY, it.steerX)) * 5, -1, 1) * m * 3.6;
    st.turnRate = damp(st.turnRate, want, 20, dt);
    st._heading = wrapPi(st._heading + st.turnRate * dt);
    st.speed = clamp(damp(st.speed - 5 * Math.sin(st._heading) * dt, 7.5, 0.5, dt), 3, 14);
    st.s += Math.cos(st._heading) * st.speed * dt;
    st.u += Math.sin(st._heading) * st.speed * dt / FACE_H;
    if (st.u < -0.5) { st.u = -0.5; if (Math.sin(st._heading) < 0) st._heading = Math.cos(st._heading) >= 0 ? 0 : Math.PI; }
    if (st.u >= 1 && Math.sin(st._heading) > 0.15) {
      st.phase = 'air'; st.airTime = 0; st.spin = 0; st.flip = 0;
      st._vu = Math.sin(st._heading) * st.speed / FACE_H; st._vs = Math.cos(st._heading) * st.speed;
    } else if (st.u > 1) st.u = 1;
  }
  syncFwd(st);
}
syncFwd(surfer);

// ───────────────────────── câmera de bancada ─────────────────────────
// Só os dois eixos que o jogo entrega por view.faceAxesOnScreen(): x para a direita, y para CIMA.
const cam = { on: false, nul: false, line: { x: side, y: 0 }, up: { x: 0, y: 1 }, lineDeg: side < 0 ? 180 : 0, upDeg: 90 };
function setAxes(lineDeg, upDeg) {
  cam.on = true; cam.nul = false; cam.lineDeg = lineDeg; cam.upDeg = upDeg;
  cam.line.x = Math.cos(lineDeg * DEG); cam.line.y = Math.sin(lineDeg * DEG);
  cam.up.x = Math.cos(upDeg * DEG); cam.up.y = Math.sin(upDeg * DEG);
}
const axesQ = q.get('axes');
if (axesQ === 'retrato') setAxes(side < 0 ? 150 : 30, side < 0 ? 35 : 145);
else if (axesQ === 'nulo') cam.nul = true;
else if (axesQ) { const [l, u] = axesQ.split(',').map(Number); if (Number.isFinite(l) && Number.isFinite(u)) setAxes(l, u); }

// ───────────────────────── gerenciador ─────────────────────────
const settings = { scheme };
if (q.get('tau')) settings.axesTau = Number(q.get('tau'));
if (q.get('telaeixos') === '0') settings.screenAxes = false;
if (q.get('roles')) settings.roles = q.get('roles');
if (flag('canhoto')) settings.leftHanded = true;
if (q.get('feedback') === '0') settings.feedback = false;
if (q.get('recenter') === '0') settings.airRecenter = false;
if (q.get('sens')) settings.sensitivity = Number(q.get('sens'));

const input = new InputManager(surface, {
  getState: () => surfer,
  getSide: () => surfer.side,
  getAxes: axesQ ? () => (cam.nul ? null : cam) : undefined,
  settings,
  pauseButtonEl: pauseBtn,
});

const counters = {
  pause: 0, freeze: 0, thaw: 0, layout: 0, firstTouch: 0, gesture: 0,
  // eventos que CHEGARAM ao documento (a trava de cliques fica antes, na captura da janela)
  click: 0, clickCapture: 0, dblclick: 0, contextmenu: 0, contextmenuOpen: 0, selectstart: 0, mousedown: 0, scroll: 0,
};
const sim = { running: !flag('static'), paused: false, frozen: false, steps: 0 };
const pauseSources = [];

input.on('pause', (e) => {
  counters.pause++; pauseSources.push(e.source);
  sim.paused = !sim.paused;
  pausedEl.classList.toggle('on', sim.paused);
  input.setEnabled(!sim.paused);          // como no jogo: com o menu aberto os comandos param
});
input.on('freeze', () => { counters.freeze++; sim.frozen = true; });
input.on('thaw', () => { counters.thaw++; sim.frozen = false; last = 0; });
input.on('layout', () => { counters.layout++; resize(); });
input.on('firstTouch', () => { counters.firstTouch++; });
input.on('gesture', () => { counters.gesture++; });

document.addEventListener('click', () => { counters.click++; });
document.addEventListener('click', () => { counters.clickCapture++; }, true);
document.addEventListener('dblclick', () => { counters.dblclick++; });
document.addEventListener('contextmenu', (e) => { counters.contextmenu++; if (!e.defaultPrevented) counters.contextmenuOpen++; });
document.addEventListener('selectstart', () => { counters.selectstart++; });
document.addEventListener('mousedown', () => { counters.mousedown++; });
window.addEventListener('scroll', () => { counters.scroll++; }, true);

// Prova de latência zero: o Intent é lido DENTRO do evento de toque, depois dos listeners do input.
const trace = [];
if (flag('trace')) {
  const rec = (e) => {
    const t = e.changedTouches[0];
    const it = input.intent();
    trace.push({ type: e.type, x: t.clientX, y: t.clientY, steerX: it.steerX, steerY: it.steerY, action: it.action });
    if (trace.length > 4000) trace.shift();
  };
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) window.addEventListener(type, rec);
}

function snapshot() {
  const it = input.intent();
  const vv = window.visualViewport;
  return {
    intent: { steerX: it.steerX, steerY: it.steerY, action: it.action },
    debug: input.debug(),
    counters: { ...counters },
    pauseSources: pauseSources.slice(),
    scroll: { x: window.scrollX, y: window.scrollY, top: document.documentElement.scrollTop + document.body.scrollTop },
    scale: vv ? vv.scale : 1,
    pan: vv ? { left: vv.offsetLeft, top: vv.offsetTop, pageLeft: vv.pageLeft, pageTop: vv.pageTop } : { left: 0, top: 0, pageLeft: 0, pageTop: 0 },
    viewport: { w: window.innerWidth, h: window.innerHeight },
    paused: sim.paused, frozen: sim.frozen, steps: sim.steps,
    mock: { phase: surfer.phase, u: surfer.u, s: surfer.s, heading: surfer._heading, spin: surfer.spin, flip: surfer.flip },
  };
}

window.__input = { manager: input, counters, trace, surfer, sim, snapshot, syncFwd: () => syncFwd(surfer), cam, setAxes };

// ───────────────────────── tela ─────────────────────────
const nav = document.getElementById('schemes');
for (const id of SCHEMES) {
  const a = document.createElement('a');
  const p = new URLSearchParams(location.search); p.set('scheme', id);
  a.href = `?${p}`; a.textContent = SCHEME_INFO[id].label;
  if (id === scheme) a.setAttribute('aria-current', 'true');
  nav.appendChild(a);
}
hint.textContent = `${SCHEME_INFO[scheme].hint} · ${side < 0 ? 'direita (corre para a esquerda da tela)' : 'esquerda (corre para a direita da tela)'}${cam.on ? ' · câmera diagonal' : ''}`;

let W = 0, H = 0, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const r = surface.getBoundingClientRect();
  W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
  surface.width = Math.round(W * dpr); surface.height = Math.round(H * dpr);
}
resize();

const trail = [];

// Face vista na diagonal: um ponto (s, u) da face vai para o centro da tela + (s − s₀)·linha + (u − ½)·sobe.
function drawOblique() {
  const pxM = Math.min(W, H) * 0.62 / FACE_H, L = cam.line, U = cam.up;
  const P = (s, u) => {
    const a = (s - surfer.s) * pxM, b = (u - 0.5) * FACE_H * pxM;
    return [W * 0.5 + a * L.x + b * U.x, H * 0.52 - a * L.y - b * U.y];
  };
  const path = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); };
  const far = (W + H) / pxM;
  ctx.fillStyle = '#073544'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0d6f86'; path([P(surfer.s - far, 0), P(surfer.s + far, 0), P(surfer.s + far, 1), P(surfer.s - far, 1)]); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.28)'; path([P(surfer.s - far, 0), P(surfer.s - 9, 0), P(surfer.s - 9, 1), P(surfer.s - far, 1)]); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.10)'; ctx.lineWidth = 1;
  for (let s = Math.floor((surfer.s - far) / 5) * 5; s < surfer.s + far; s += 5) { path([P(s, 0), P(s, 1)]); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2; path([P(surfer.s - far, 1), P(surfer.s + far, 1)]); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.18)'; path([P(surfer.s - far, 0), P(surfer.s + far, 0)]); ctx.stroke();

  trail.push(surfer.s, surfer.u); if (trail.length > 360) trail.splice(0, 2);
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
  const pts = []; for (let i = 0; i < trail.length; i += 2) pts.push(P(trail[i], trail[i + 1]));
  path(pts); ctx.stroke();

  const [sx, sy] = P(surfer.s, surfer.u);
  const dir = (ang, len) => { const c = Math.cos(ang), n = Math.sin(ang); return [(c * L.x + n * U.x) * len, -(c * L.y + n * U.y) * len]; };
  const ang = surfer._heading + (surfer.phase === 'air' ? surfer.spin : 0);
  const len = 26 * (1 - 0.25 * surfer.crouch) * (surfer.phase === 'air' ? Math.abs(Math.cos(surfer.flip)) * 0.7 + 0.3 : 1);
  const [fx, fy] = dir(ang, len), [rx, ry] = dir(ang + Math.PI / 2, 8);
  ctx.fillStyle = surfer.phase === 'air' ? '#ffd666' : '#fff';
  path([[sx + fx, sy + fy], [sx - fx * 0.6 + rx, sy - fy * 0.6 + ry], [sx - fx * 0.6 - rx, sy - fy * 0.6 - ry]]); ctx.closePath(); ctx.fill();

  const it = input.intent();
  if (it.steerX || it.steerY) {
    ctx.strokeStyle = '#ffd666'; ctx.lineWidth = 3;
    path([[sx, sy], [sx + (it.steerX * L.x + it.steerY * U.x) * 70, sy - (it.steerX * L.y + it.steerY * U.y) * 70]]); ctx.stroke();
  }
  if (it.action) { ctx.strokeStyle = '#ffd666'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, TAU); ctx.stroke(); }
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (cam.on) { drawOblique(); return; }
  const yLip = H * 0.2, yFoot = H * 0.8, pxU = yFoot - yLip, pxM = pxU / FACE_H;
  const cx = W * 0.5 - surfer.side * W * 0.12;
  const X = (s) => cx + surfer.side * (s - surfer.s) * pxM;
  const Y = (u) => yFoot - u * pxU;

  const g = ctx.createLinearGradient(0, yLip, 0, H);
  g.addColorStop(0, '#0d6f86'); g.addColorStop(0.75, '#0a4a60'); g.addColorStop(1, '#073544');
  ctx.fillStyle = '#9fd6e4'; ctx.fillRect(0, 0, W, yLip);
  ctx.fillStyle = g; ctx.fillRect(0, yLip, W, H - yLip);

  // linhas de referência ao longo da onda (correm com o surfista)
  ctx.strokeStyle = 'rgba(255,255,255,.10)'; ctx.lineWidth = 1; ctx.beginPath();
  const first = Math.floor((surfer.s - W / pxM) / 5) * 5;
  for (let s = first; s < surfer.s + W / pxM; s += 5) { const x = X(s); ctx.moveTo(x, yLip); ctx.lineTo(x, H); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, yLip); ctx.lineTo(W, yLip); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.moveTo(0, yFoot); ctx.lineTo(W, yFoot); ctx.stroke();

  // espuma atrás (só para dar o sentido da onda)
  const foamX = X(surfer.s - 9);
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  if (surfer.side > 0) ctx.fillRect(0, yLip, Math.max(0, foamX), H - yLip); else ctx.fillRect(foamX, yLip, W - foamX, H - yLip);

  trail.push(surfer.s, surfer.u); if (trail.length > 360) trail.splice(0, 2);
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.beginPath();
  for (let i = 0; i < trail.length; i += 2) { const x = X(trail[i]), y = Y(trail[i + 1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
  ctx.stroke();

  const sx = X(surfer.s), sy = Y(surfer.u);
  const ang = surfer._heading + (surfer.phase === 'air' ? surfer.spin : 0);
  const dx = surfer.side * Math.cos(ang), dy = -Math.sin(ang);
  const len = 26 * (1 - 0.25 * surfer.crouch) * (surfer.phase === 'air' ? Math.abs(Math.cos(surfer.flip)) * 0.7 + 0.3 : 1);
  ctx.fillStyle = surfer.phase === 'air' ? '#ffd666' : '#fff';
  ctx.beginPath();
  ctx.moveTo(sx + dx * len, sy + dy * len);
  ctx.lineTo(sx - dx * len * 0.6 - dy * 8, sy - dy * len * 0.6 + dx * 8);
  ctx.lineTo(sx - dx * len * 0.6 + dy * 8, sy - dy * len * 0.6 - dx * 8);
  ctx.closePath(); ctx.fill();

  const it = input.intent();
  if (it.steerX || it.steerY) {
    ctx.strokeStyle = '#ffd666'; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(sx, sy); ctx.lineTo(sx + surfer.side * it.steerX * 70, sy - it.steerY * 70); ctx.stroke();
  }
  if (it.action) { ctx.strokeStyle = '#ffd666'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, TAU); ctx.stroke(); }
}

const f3 = (v) => (v >= 0 ? ' ' : '') + v.toFixed(3);
function hud() {
  const d = input.debug();
  const lines = [
    `esquema ${d.scheme}   lado ${d.side}   raio ${d.radius.toFixed(0)}px${axesQ ? `   eixos ${cam.nul ? 'nulos' : `linha ${cam.lineDeg}° sobe ${cam.upDeg}°`}` : ''}`,
    `steerX ${f3(d.intent.steerX)}  steerY ${f3(d.intent.steerY)}  ação ${d.intent.action ? 'SIM' : 'não'}`,
    `fase ${surfer.phase}  u ${surfer.u.toFixed(2)}  rumo ${(surfer._heading / DEG).toFixed(0)}°`,
    `pausa ${counters.pause}  freeze ${counters.freeze}  thaw ${counters.thaw}  layout ${counters.layout}  cliques ${counters.click}`,
    `toques ↓${d.counts.start} ↔${d.counts.move} ↑${d.counts.end} ✕${d.counts.cancel}  presos soltos ${d.counts.stale}`,
  ];
  for (const f of d.fingers) lines.push(`dedo ${f.id}: ${f.role}${f.mode ? ' ' + f.mode : ''}${f.dormant ? ' (dormindo)' : ''}  ${f.x.toFixed(0)},${f.y.toFixed(0)}`);
  readout.textContent = lines.join('\n');
}

let last = 0, acc = 0;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const real = last ? Math.min((nowMs - last) / 1000, 0.1) : 0;
  last = nowMs;
  if (sim.running && !sim.paused && !sim.frozen) {
    acc += real;
    let n = 0;
    while (acc >= DT && n < 6) { stepSurfer(surfer, input.intent(), DT); acc -= DT; n++; sim.steps++; }
    if (n === 6) acc = 0;
  } else if (!sim.running) surfer.t += real;       // surfista parado (?static): o relógio do estado anda assim mesmo, como no jogo
  draw(); hud();
}
requestAnimationFrame(frame);
