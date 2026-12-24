// Bancada do personagem. Parâmetros de URL:
//   body=m|f   stance=regular|goofy   side=dir|esq (−1|1)   board=shortboard|fish|gun|funboard|longboard
//   sit=bind|trim|cavada|...  (situação sintética; ver src/render/surfer/synth.js)   t=1.2 (instante)
//   cam=jogo|perto|retrato|frente|tras|lado|cima|prancha   look=livre|bateria|neoprene   hud=0|1   auto=0|1
//   sit=sim roda a simulação de verdade (src/sim) com um roteiro de comandos: intent=curvas|linha|aereo|tubo  seed=7
//   skin=#a8714a  lycra=#e53935  shorts=#f2c230  hair=#1c1410  hairStyle=curto|raspado|medio|preso|...
// Funções globais (determinísticas, para capturas):
//   __goto(t)      recomeça a situação e simula até o instante t em passos de 1/120 s
//   __step(n)      avança n passos de 1/120 s            __render()      __info()
import * as THREE from 'three';
import { loadSurferAssets, createSurfer } from '../src/render/surfer/index.js';
import { makeSituation, SITUATIONS } from '../src/render/surfer/synth.js';
import { Ride } from '../src/sim/ride.js';
import { makeWaveSpec } from '../src/sim/wave.js';
import { BEACHES, defaultConditions, waveParams } from '../src/data/beaches.js';

const Q = new URLSearchParams(location.search);
const str = (k, d) => Q.get(k) || d;
const num = (k, d) => (Q.has(k) && Q.get(k) !== '' && isFinite(+Q.get(k)) ? +Q.get(k) : d);
const DT = 1 / 120;

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 200);

// fundo neutro: degradê cinza
{
  const g = new THREE.SphereGeometry(90, 24, 12);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vP; void main(){ float h = normalize(vP).y; vec3 c = mix(vec3(0.42,0.45,0.47), vec3(0.62,0.66,0.69), smoothstep(-0.2, 0.6, h)); gl_FragColor = vec4(c, 1.0); }',
  });
  scene.add(new THREE.Mesh(g, m));
}
// ambiente de praia para reflexos: céu em degradê, sol e mar escuro embaixo
{
  const envScene = new THREE.Scene();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { sun: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vP; uniform vec3 sun;
      void main(){ vec3 d = normalize(vP); float h = d.y;
        vec3 sky = mix(vec3(0.72,0.84,0.95), vec3(0.16,0.42,0.86), pow(clamp(h,0.0,1.0), 0.55));
        vec3 sea = mix(vec3(0.05,0.2,0.24), vec3(0.03,0.1,0.14), clamp(-h*2.0,0.0,1.0));
        vec3 c = mix(sea, sky, smoothstep(-0.02, 0.02, h));
        float s = max(dot(d, sun), 0.0);
        c += vec3(1.0,0.92,0.78) * (pow(s, 600.0) * 40.0 + pow(s, 12.0) * 0.5);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m));
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.55;
  pm.dispose();
}
const sun = new THREE.DirectionalLight(0xfff1dc, 3.1);
sun.position.set(2.6, 4.2, 3.0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.6, bottom: -1.2, near: 0.5, far: 14 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xbcd9ff, 0x3a5a5c, 0.85));

// plano de água de referência (discreto) para ver contato e sombra
const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: 0x4f7f8a, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.82 }));
ground.receiveShadow = true;
const _gz = new THREE.Vector3(0, 0, 1), _gn = new THREE.Vector3();
scene.add(ground);

const hud = document.getElementById('hud');
const sideP = str('side', 'dir');
const side = sideP === 'esq' || sideP === '1' ? 1 : -1;
const LOOKS = {
  livre: {},
  bateria: { lycra: str('lycra', '#e53935') },
  neoprene: { suit: 'shortjohn' },
};

let surfer = null, sit = null, simT = 0;
const camTarget = new THREE.Vector3();

/** Situação dirigida pela física real: Ride + roteiro de Intents (só leitura do SurferState). */
function makeSimSituation() {
  const beach = BEACHES[num('beach', 0)] || BEACHES[0];
  const ride = new Ride({ wave: makeWaveSpec(waveParams(beach, defaultConditions(beach)), num('seed', 7)), side, surfer: { stance: str('stance', 'regular') } });
  const mode = str('intent', 'curvas'); let t = 0, flatY = 0;
  return {
    duration: 40, ride,
    surface() { const st = ride.state, face = st.phase === 'face' || st.phase === 'drop' || st.phase === 'floater'; if (face) flatY = st.pos.y; return face ? { y: st.pos.y, n: st.nrm || { x: 0, y: 1, z: 0 }, flat: false } : { y: st.phase === 'wipeout' ? st.pos.y + 0.15 : flatY - 0.5, n: { x: 0, y: 1, z: 0 }, flat: true }; },
    step() {
      t += DT; const st = ride.state;
      const it = { steerX: 1, steerY: 0, action: false };
      if (mode === 'curvas') it.steerY = Math.sin(t * 2.1) * 0.95;
      else if (mode === 'aereo') { it.steerY = st.phase === 'air' ? 0 : 0.9; it.steerX = st.phase === 'air' ? 0.4 : 0.5; it.action = st.phase === 'air' ? st.airTime > 0.12 && st.airTime < 0.6 : (t % 3) > 1.2 && (t % 3) < 1.9; }
      else if (mode === 'tubo') { it.steerY = 0.1 * Math.sin(t * 1.3); it.action = (t % 5) > 2; }
      ride.step(it);
      return { state: st, events: ride.drainEvents() };
    },
  };
}

function buildLook() {
  const body = str('body', 'm');
  const o = { body, stance: str('stance', 'regular'), ...LOOKS[str('look', 'livre')] };
  for (const k of ['skin', 'lycra', 'shorts', 'hair', 'hairStyle', 'top', 'bottomStyle', 'suit', 'eyes']) if (Q.has(k)) o[k] = Q.get(k) === 'null' ? null : Q.get(k);
  o.board = { model: str('board', 'shortboard'), colors: { deck: str('deck', '#f4f1ea'), rail: str('rail', '#f4f1ea'), accent: str('accent', '#ff5a36') } };
  return o;
}

function placeCamera() {
  const cam = str('cam', 'jogo');
  const g = surfer.group;
  const head = surfer.debug.point('head'), hips = surfer.debug.point('hips');
  const mid = hips.clone().lerp(head, 0.35);
  const fov = { jogo: 32, perto: 30, retrato: 22, frente: 30, tras: 30, lado: 30, cima: 30, prancha: 28, corpo: 26 }[cam] ?? 30;
  camera.fov = fov;
  const dist = (h) => h / (2 * Math.tan((fov * Math.PI / 180) / 2));
  // direções em relação ao surfista: o peito aponta para `chest`
  const chest = surfer.debug.chestDir(); chest.y = 0; if (chest.lengthSq() < 1e-4) chest.set(0, 0, 1); chest.normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up, chest).normalize();
  const P = (tgt, dir, d) => { camera.position.copy(tgt).addScaledVector(dir.normalize(), d); camTarget.copy(tgt); };
  if (cam === 'jogo') {            // surfista ≈ 12% da altura da tela, câmera alta atrás e de lado
    const tgt = g.position.clone().add(new THREE.Vector3(0, 0.75, 0));
    P(tgt, new THREE.Vector3(num('cx', 0.55), 0.42, 1).applyAxisAngle(up, num('yaw', 0) * Math.PI / 180), dist(1.75 / 0.12));
  } else if (cam === 'retrato') P(head.clone().add(new THREE.Vector3(0, -0.06, 0)), chest.clone().addScaledVector(right, 0.35).add(new THREE.Vector3(0, 0.05, 0)), dist(0.62));
  else if (cam === 'perto') P(mid, chest.clone().addScaledVector(right, 0.5).add(new THREE.Vector3(0, 0.18, 0)), dist(2.5));
  else if (cam === 'frente') P(mid, chest.clone().add(new THREE.Vector3(0, 0.1, 0)), dist(2.5));
  else if (cam === 'tras') P(mid, chest.clone().multiplyScalar(-1).add(new THREE.Vector3(0, 0.15, 0)), dist(2.5));
  else if (cam === 'lado') P(mid, right.clone().add(new THREE.Vector3(0, 0.1, 0)), dist(2.5));
  else if (cam === 'tv') P(g.position.clone().add(new THREE.Vector3(0, 0.75, 0)), new THREE.Vector3(num('cx', -0.45) * side, 0.3, 1), dist(2.9));
  else if (cam === 'cima') P(mid, new THREE.Vector3(0.05, 1, 0.3), dist(3.2));
  else if (cam === 'corpo') P(g.position.clone().add(new THREE.Vector3(0, surfer.debug.height * 0.52, 0)), chest.clone().addScaledVector(right, num('cx', 0.25)), dist(surfer.debug.height * 1.12));
  else if (cam === 'prancha') P(g.position.clone().add(new THREE.Vector3(0, 0.1, 0)), new THREE.Vector3(0.8, 0.9, 0.9), dist(2.9));
  if (Q.has('yaw') && cam !== 'jogo') { const off = camera.position.clone().sub(camTarget).applyAxisAngle(up, num('yaw', 0) * Math.PI / 180); camera.position.copy(camTarget).add(off); }
  camera.lookAt(camTarget);
  camera.updateProjectionMatrix();
  sun.target.position.copy(g.position); sun.position.copy(g.position).add(new THREE.Vector3(2.6, 4.2, 3.0));
  const sf = sit.surface();
  if (sf.flat) { ground.position.set(g.position.x, sf.y, g.position.z); ground.quaternion.setFromUnitVectors(_gz, _gn.set(0, 1, 0)); }
  else { ground.position.copy(g.position); ground.quaternion.setFromUnitVectors(_gz, _gn.set(side * sf.n.x, sf.n.y, sf.n.z)); }
  ground.visible = str('water', '1') !== '0';
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

function start() {
  if (surfer) { scene.remove(surfer.group); surfer.dispose(); }
  surfer = createSurfer(buildLook());
  scene.add(surfer.group);
  sit = str('sit', 'trim') === 'sim' ? makeSimSituation() : makeSituation(str('sit', 'trim'), { side, stance: str('stance', 'regular') });
  simT = 0;
  surfer.reset();
}
function stepOnce() {
  const { state, events } = sit.step(DT);
  simT += DT;
  surfer.update(state, DT, events);
}
function render() {
  placeCamera();
  renderer.render(scene, camera);
  if (str('hud', '0') === '1') hud.textContent = `${str('sit', 'trim')}  t=${simT.toFixed(2)}  ${surfer.debug.info()}`;
}

window.__goto = (t) => { start(); const n = Math.max(1, Math.round(t / DT)); for (let i = 0; i < n; i++) stepOnce(); render(); return simT; };
window.__step = (n = 1) => { for (let i = 0; i < n; i++) stepOnce(); render(); return simT; };
window.__render = render;
window.__surfer = () => surfer;
window.__info = () => ({ t: simT, phase: surfer.animator.phase, situations: Object.keys(SITUATIONS), triangles: surfer.debug.triangles(), ...surfer.debug.stats() });

loadSurferAssets({ baseUrl: '../assets/character/' }).then(() => {
  resize();
  start();
  window.__goto(num('t', 1.2));
  window.__ready = true;
  if (str('auto', '0') === '1') {
    let last = performance.now(), acc = 0;
    const loop = (now) => {
      acc += Math.min(0.1, (now - last) / 1000); last = now;
      let n = 0; while (acc >= DT && n < 12) { stepOnce(); acc -= DT; n++; }
      if (simT > sit.duration) { start(); }
      render(); requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}).catch((e) => { hud.textContent = 'erro: ' + e.message; console.error(e); window.__error = String(e && e.stack || e); });
