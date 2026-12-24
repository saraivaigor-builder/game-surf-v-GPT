// MARÉ ALTA — GameView: a janela do jogo. Contrato em docs/ARQUITETURA.md, seção 9.
//
//   const view = new GameView(canvas, { quality: 'alto' | 'medio' | 'baixo' | 'auto', adaptive: true });
//   view.setBeach(beach, conditions);   // céu, luz, cenário, cor da água, vento
//        conditions = { hour: 'amanhecer'|'manha'|'meio-dia'|'tarde'|'por-do-sol'|'noite' (extra: 'nublado'; `hora` é sinônimo),
//                       wind: 'terral'|'sem-vento'|'lateral'|'maral', size, tide, side }
//        beach.scenery = { water: {shallow:'#hex', deep:'#hex', clarity:0..1}, sand:'#hex' };  beach.cenario = lista de elementos (opcional)
//   view.setRide(ride);                 // liga onda + estado; ride.side define o espelhamento
//   view.update(dt, dtQuadro = dt);     // por quadro: malha da onda, surfista, partículas, câmera, desenho.
//        dt anima a cena (pode vir com câmera lenta e corte); dtQuadro é o tempo REAL do quadro, sem corte: é o que o
//        governador de qualidade mede (ver quality.js). Pausa ou volta do segundo plano: 0.
//   view.onEvent(ev);                   // spray, respingo, tremor de câmera
//   view.resize(); view.setCamera('jogo' | 'tubo' | 'replay' | 'menu' | 'praia'); view.nextReplayCamera() → nome
//   view.setCamera('jogo', { intro: segundos });   // plano de abertura: do marco da praia ao enquadramento de jogo, sem corte
//   view.setOptions({ quality?: 'auto'|'baixo'|'medio'|'alto', shake?: boolean });
// Extras: setSurfer(obj), setQuality(nivel), advance(dt) + render() (update = os dois), faceAxesOnScreen(), stats(), dispose().
//
// Espelhamento: a simulação é canônica (descasca para +s); aqui X_mundo = side · s, vetores (x,y,z) → (side·x, y, z).
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math.js';
import { Environment, HORAS, horaKey } from './env.js';
import { startNoiseTextures } from './textures.js';
import { Sky } from './sky.js';
import { WaveMesh } from './waveMesh.js';
import { makeWaterMaterial } from './waterMaterial.js';
import { CameraRig } from './camera.js';
import { Particles } from './particles.js';
import { Effects } from './effects.js';
import { Trail } from './trail.js';
import { buildScenery } from './scenery.js';
import { Governor, QUALIDADE, NIVEIS } from './quality.js';
import { makePlaceholderSurfer } from './placeholderSurfer.js';

const _r = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4();
const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color();
const _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _fr = {};
const _v = new THREE.Vector3(), _colV = {};

/**
 * Vento → o que muda na imagem.
 *   offshore: m/s soprando da terra para o mar (negativo = maral);  lateral: m/s ao longo da praia
 *   plume: quanto a crista solta pluma;  ripple: marolas na superfície (0,24 espelho … 0,7 picado)
 *   foam: espuma solta boiando no mar
 */
export const VENTOS = {
  terral: { veins: 1.0, offshore: 4.2, lateral: 0, plume: 1.0, ripple: 0.30, foam: 0.22 },
  'sem-vento': { veins: 1.0, offshore: 0.6, lateral: 0, plume: 0.3, ripple: 0.24, foam: 0.12 },
  lateral: { veins: 0.8, offshore: 0.8, lateral: 4.5, plume: 0.6, ripple: 0.52, foam: 0.4 },
  maral: { veins: 0.6, offshore: -3.0, lateral: 0, plume: 0, ripple: 0.70, foam: 0.55 },
};

export class GameView {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{quality?: 'baixo'|'medio'|'alto'|'auto', adaptive?: boolean, antialias?: boolean, surfer?: {group: THREE.Object3D, update: Function}}} [opts]
   */
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    const auto = !opts.quality || opts.quality === 'auto';
    const nivel = auto ? 'medio' : (NIVEIS.includes(opts.quality) ? opts.quality : 'alto');
    const renderer = this.renderer = new THREE.WebGLRenderer({
      canvas, antialias: opts.antialias ?? nivel !== 'baixo', alpha: false, stencil: false, depth: true, powerPreference: 'high-performance',
    });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x6f9bc4, 1);
    renderer.info.autoReset = true;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.25, 20000);
    this.rig = new CameraRig(this.camera);

    this.env = new Environment();
    // Texturas de ruído: os objetos existem já (os materiais os referenciam), os dados chegam em fatias de poucos
    // milissegundos fora da tarefa de arranque. Nenhum quadro é desenhado antes de estarem prontas (ver update/render).
    const tex = startNoiseTextures();
    this.env.uniforms.uNoise.value = tex.detail;
    this.env.uniforms.uFoamTex.value = tex.foam;
    this.textures = tex;
    this._noiseT0 = performance.now(); this._noiseTimer = 0; this._veil = null;
    this._scheduleNoise();

    this.sky = new Sky(this.env, true);
    this.scene.add(this.sky.mesh);

    this.mesh = new WaveMesh(QUALIDADE[nivel].malha);
    this.water = makeWaterMaterial(this.env, { relief: QUALIDADE[nivel].relevo, quality: QUALIDADE[nivel].agua });
    this.waveObj = new THREE.Mesh(this.mesh.geometry, this.water);
    this.waveObj.frustumCulled = false;
    this.waveObj.matrixAutoUpdate = false;
    this.scene.add(this.waveObj);

    this.particles = new Particles(this.env, QUALIDADE[nivel].particulas);
    this.particles.scale = QUALIDADE[nivel].taxa;
    this.scene.add(this.particles.mesh);
    this.effects = new Effects(this.particles);
    this.effects.fadeAt = (s) => this.mesh.fadeAt(s);
    this.trail = new Trail(this.env);
    this.scene.add(this.trail.mesh);

    // luzes só para materiais padrão do three (o surfista); os shaders do render usam env.uniforms
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x1d5a55, 1.2);
    // contorno e preenchimento: o surfista tem de ser legível mesmo em contraluz (pôr do sol, amanhecer)
    this.rim = new THREE.DirectionalLight(0xffffff, 1.2);
    this.fill = new THREE.DirectionalLight(0xffffff, 0.5);
    this.scene.add(this.sun, this.sun.target, this.hemi, this.rim, this.rim.target, this.fill, this.fill.target);

    this.scenery = null; this._fillI = 0.8;
    this.beach = null; this.conditions = null;
    this.ride = null; this.wave = null; this.side = 1;
    this.time = 0; this._lastT = 0; this._idle = 0;
    this.shore0 = 400;
    this.surfer = null;
    this.setSurfer(opts.surfer || makePlaceholderSurfer());

    this.governor = new Governor(
      { nivel, teto: auto ? 'alto' : nivel, adaptativo: opts.adaptive !== false },
      (n) => this._applyLevel(n), () => this._applyScale(),
    );
    this._meshMs = 0; this._w = 0; this._h = 0;
    this._ctx = { wave: null, state: null, side: 1, t: 0, aspect: 1, shoreZ: 160, lineup: null, landmark: null };
    this._lm = { x: 0, y: 0, z: 0 };
    this._sctx = { time: 0, hour: 'manha', wind: { offshore: 0, lateral: 0 }, camera: this.camera };
    this._hour = 'manha'; this._sand = null; this._shoreZ = 160;
    this.setBeach(null, { hour: 'manha' });
    this._applyLevel(nivel, true);
    this.resize();
  }

  // ───────────────────────────── configuração ─────────────────────────────

  /**
   * @param {object|null} beach dados da praia (src/data/beaches.js). Lidos aqui:
   *   scenery.water {shallow:'#hex', deep:'#hex', clarity:0..1}, scenery.sand '#hex' (cores sRGB),
   *   cenario (lista de elementos de scenery.js; opcional), sol {az, el} (opcional), distanciaPraia (m; opcional).
   * @param {{hour?: string, hora?: string, wind?: string, terral?: number}} [conditions]
   */
  setBeach(beach, conditions = {}) {
    this.beach = beach; this.conditions = conditions || {};
    const c = this.conditions;
    const hora = horaKey(c.hour ?? c.hora ?? (beach && (beach.bestHour || beach.hora)));
    let p = this.env.apply(hora, beach && beach.sol ? beach.sol : undefined);
    this._hour = hora;
    // luz principal (surfista, espuma, parede iluminada de frente): a direção do preset…
    const key = this.water.uniforms.uKeyDir.value.copy(this.env.sunDir);
    const sc0 = beach && beach.scenery;
    let sand = null;
    if (sc0 && sc0.sand) { _c3.set(sc0.sand); sand = [_c3.r, _c3.g, _c3.b]; }
    this._sand = sand;
    this._buildScenery();
    // sol do cenário (docs/CENARIO-CONTRATO.md, `userData.sun[hora] = {az, el}`): quando existe, manda no lugar do
    // preset — disco, brilho do céu, reflexo na água e luz direcional saem todos de env.sunDir
    const ss = this._scenerySun(hora);
    if (ss) {
      p = this.env.apply(hora, beach && beach.sol ? { ...beach.sol, ...ss } : ss);
      // …ou a do sol do cenário. À noite não: o que o cenário posiciona é a lua (disco, céu e reflexo na água),
      // e quem ilumina o surfista continuam sendo os refletores da areia.
      if (!(HORAS[hora] && HORAS[hora].disc === 0)) key.copy(this.env.sunDir);
    }
    this._preset = p;
    const w = this.water.uniforms, sc = beach && beach.scenery, wc = sc && sc.water;
    w.uDeep.value.copy(p.deep); w.uScatter.value.copy(p.scatter); w.uSss.value.copy(p.sss);
    w.uSssI.value = p.sssI; w.uAbsorb.value = 0.62; w.uShallow.value.setRGB(0.03, 0.20, 0.19);
    if (wc && wc.shallow && wc.deep) {
      // cor da água da praia: `shallow` tinge a parede e o brilho do lábio, `deep` a base escura,
      // `clarity` regula quanto a luz atravessa (Noronha clara e turquesa; Saquarema verde e densa)
      const sh = _c1.set(wc.shallow), dp = _c2.set(wc.deep), cl = clamp(wc.clarity ?? 0.6, 0, 1), k = p.agua ?? 1;
      w.uScatter.value.copy(sh).lerp(dp, 0.22).multiplyScalar(0.36 * k);
      w.uDeep.value.copy(dp).multiplyScalar(0.24 * k);
      const m = Math.max(sh.r, sh.g, sh.b) || 1;
      w.uSss.value.copy(sh).multiplyScalar(0.95 / m).lerp(p.sss, 0.45);
      w.uSssI.value = p.sssI * (0.8 + 0.45 * cl);
      w.uAbsorb.value = lerp(0.92, 0.44, cl);
      w.uShallow.value.copy(sh).multiplyScalar(0.34 * k);
      if (sand) w.uShallow.value.lerp(_c3.setRGB(sand[0], sand[1], sand[2]).multiplyScalar(0.22 * k), 0.35 * cl);
    }
    w.uFoamColor.value.copy(p.foam); w.uFrontLit.value = p.front ?? 0; w.uWall.value = p.wall ?? 0; w.uSpec.value = 1 - smooth(0.7, 1, p.cloud ?? 0);       // céu fechado: sem reflexo duro do sol
     if (p.wallColor) w.uWallColor.value.copy(p.wallColor);
    this.particles.uniforms.uFoamColor.value.copy(p.foam);
    this.trail.uniforms.uFoamColor.value.copy(p.foam);
    this.sky.applyPreset(p);
    this.renderer.toneMappingExposure = p.exposure;
    this.sun.color.copy(p.sun); this.sun.intensity = p.sunI * 0.95;
    this.hemi.color.copy(p.ambient).multiplyScalar(1.6); this.hemi.groundColor.copy(w.uScatter.value).multiplyScalar(1.4); this.hemi.intensity = 1.5;
    // contorno com a cor do sol (clareada); preenchimento com a cor do céu. Mais fortes com sol baixo ou à noite.
    const low = 1 - smooth(0.12, 0.5, Math.sin((p.el || 20) * Math.PI / 180));
    this.rim.color.copy(p.sun).lerp(_c1.set(1, 1, 1), 0.35); this.rim.intensity = 0.9 + 1.5 * low;
    this.fill.color.copy(p.ambient).lerp(_c1.set(1, 1, 1), 0.3); this._fillI = 0.7 + 1.0 * low;
    // vento
    const v = VENTOS[c.wind] || VENTOS.terral;
    this.wind = v;
    this.effects.offshore = typeof c.terral === 'number' ? c.terral : v.offshore;
    this.effects.lateral = v.lateral; this.effects.plume = v.plume;
    w.uRipple.value = v.ripple; w.uSeaFoam.value = v.foam; w.uVeins.value = v.veins ?? 1;
    this._placeShore();
  }

  /**
   * Posição do sol dada pelo cenário para esta hora, ou null. A elevação é presa a 2°–89°: abaixo disso a água
   * ficaria sem luz nenhuma. Numa hora sem disco no preset (noite) o cenário está dizendo onde fica a lua: ela
   * ganha um disco fraco.
   * @returns {{az:number, el:number, disc?:number}|null}
   */
  _scenerySun(hora) {
    const ud = this.scenery && this.scenery.userData, v = ud && ud.sun && ud.sun[hora];
    if (!v || !Number.isFinite(+v.az) || !Number.isFinite(+v.el)) return null;
    const o = { az: +v.az, el: clamp(+v.el, 2, 89) };
    if (HORAS[hora] && HORAS[hora].disc === 0) o.disc = 0.6;
    return o;
  }

  /**
   * (Re)constrói o cenário da praia atual. Só em setBeach e quando o nível de qualidade muda — nunca por quadro.
   * Contrato em docs/CENARIO-CONTRATO.md: o grupo pode ter qualquer número de filhos; `userData.geographic`
   * desliga o espelhamento; `userData.update/dispose/lineup/landmarks` são opcionais.
   */
  _buildScenery() {
    this._disposeScenery();
    const nivel = this.governor ? this.governor.nivel : 'alto';
    this.scenery = buildScenery(this.beach, this.env, { res: QUALIDADE[nivel].cenario, sand: this._sand, nivel, hour: this._hour });
    if (this.scenery) {
      this.scenery.scale.x = this.scenery.userData && this.scenery.userData.geographic ? 1 : this.side;
      this.scenery.position.z = this._shoreZ;
      this.scene.add(this.scenery);
    }
    this._syncCorridor();
  }

  /**
   * Fim da onda: além do corredor de surfe do cenário (`userData.corridor.halfWidth`, docs/CENARIO-CONTRATO.md 4.2)
   * ficam os costões; a malha e o shader da água encerram a onda antes de chegar lá (ver WaveMesh, "Fim da onda").
   * Chamado quando muda o cenário, a onda ou o nível — nunca por quadro.
   */
  _syncCorridor() {
    const c = this.scenery && this.scenery.userData && this.scenery.userData.corridor;
    this.mesh.setCorridor(c ? +c.halfWidth : Infinity);
    this.mesh.fadeX(this.water.uniforms.uWaveX.value);
  }

  _disposeScenery() {
    const g = this.scenery;
    if (!g) return;
    this.scene.remove(g);
    this.scenery = null;
    if (g.userData && typeof g.userData.dispose === 'function') { g.userData.dispose(); return; }
    // sem dispose próprio: percorre o grupo. As texturas compartilhadas do render (ruído, espuma) não são do cenário.
    const shared = this.textures, seen = new Set();
    const tex = (t) => { if (t && t.isTexture && t !== shared.detail && t !== shared.foam && !seen.has(t)) { seen.add(t); t.dispose(); } };
    g.traverse((o) => {
      if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) {
        if (seen.has(m)) continue;
        seen.add(m);
        for (const k in m) tex(m[k]);
        if (m.uniforms) for (const k in m.uniforms) { const u = m.uniforms[k]; if (u && u !== this.env.uniforms[k]) tex(u.value); }
        m.dispose();
      }
    });
  }

  /** @param {{wave:any, state?:any, side?:number}|null} ride */
  setRide(ride) {
    this.ride = ride;
    this.wave = ride ? ride.wave : null;
    const side = ride ? (ride.side ?? (ride.state && ride.state.side) ?? 1) : 1;
    this.side = side < 0 ? -1 : 1;
    // troca de onda = corte de cena: é aqui que o governador troca de nível, se estava devendo (malha, cenário e
    // shader são refeitos fora da vista). Surfando, o nível fica travado; ver quality.js, "TRAVA DE NÍVEL".
    this.governor.livre();
    if (this.wave) {
      this.mesh.setWave(this.wave, this.side);
      this.effects.setWave(this.wave, this.side);
      this.mesh.fadeX(this.water.uniforms.uWaveX.value);
    }
    if (this.scenery) this.scenery.scale.x = this.scenery.userData && this.scenery.userData.geographic ? 1 : this.side;
    if (this.wave) this.water.uniforms.uFoamRelief.value = clamp(0.3 + 0.14 * this.wave.H0, 0.4, 0.8);
    this.particles.clear(); this.trail.reset(); this.rig.snap();
    this._lastT = ride && ride.state ? ride.state.t : 0; this._idle = 0;
    this._placeShore();
  }

  /** Troca o surfista (o definitivo entra aqui). Interface: { group, update(state, dt) }. */
  setSurfer(surfer) {
    if (this.surfer) this.scene.remove(this.surfer.group);
    this.surfer = surfer;
    if (surfer) { surfer.group.matrixAutoUpdate = true; this.scene.add(surfer.group); }
  }

  /**
   * 'praia' é a vista do line-up, da água para a areia (fundo da seleção de praias); usa `userData.lineup` do cenário
   * quando houver. Entrar ou sair dela é corte seco; entre os outros modos a câmera viaja.
   * `{ intro: segundos }` (só em 'jogo'): plano de abertura — começa enquadrando o marco da praia
   * (`userData.landmarks[0]`, ou o alvo do `lineup`; sem nenhum, a areia) com o surfista em primeiro plano e chega
   * ao enquadramento de jogo em `segundos`, sem corte. Sem `intro`, o comportamento de sempre.
   * @param {'jogo'|'tubo'|'replay'|'menu'|'praia'} mode
   * @param {{intro?: number}} [opts]
   */
  setCamera(mode, opts) {
    if (mode !== this.rig.mode && (mode === 'praia' || this.rig.mode === 'praia')) this.rig.snap();
    this.rig.setMode(mode);
    // surfando ('jogo', 'tubo') o nível de qualidade não muda: nada é reconstruído nem compilado no meio da onda.
    // Fora do jogo (menu, praia, replay) o governador fica livre e paga na hora o que estiver devendo.
    const surfando = mode === 'jogo' || mode === 'tubo';
    this.governor.trava = surfando;
    if (!surfando) this.governor.livre();
    if (mode === 'jogo' && opts && typeof opts.intro === 'number') this.rig.startIntro(opts.intro);
    this.water.uniforms.uFoamNear.value = mode === 'praia' ? 1 : 0;      // de perto a esteira de espuma é feia: some junto à lente
  }
  /** Alterna os enquadramentos do replay ('lateral' → 'perseguicao' → 'drone' → 'tubo') e devolve o nome do novo. */
  nextReplayCamera() { return this.rig.nextReplay(); }
  /** @param {{quality?: 'auto'|'baixo'|'medio'|'alto', shake?: boolean}} o */
  setOptions(o = {}) {
    if (o.quality) this.setQuality(o.quality);
    if (typeof o.shake === 'boolean') { this.rig.shakeOn = o.shake; if (!o.shake) this.rig.trauma = 0; }
  }
  setQuality(nivel) { if (nivel === 'auto') { this.governor.teto = 'alto'; this.governor.adaptativo = true; } else this.governor.set(nivel, nivel); }

  resize() {
    const c = this.canvas;
    const w = Math.max(1, c.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1));
    const h = Math.max(1, c.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 1));
    this._w = w; this._h = h;
    this._applyScale();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _applyScale() {
    const q = QUALIDADE[this.governor.nivel];
    const dev = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const top = Math.min(dev, q.dprMax), low = Math.min(q.dprMin, top);
    const dpr = low + (top - low) * this.governor.escala;
    this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this._w || 1, this._h || 1, false);
    this.env.uniforms.uResolution.value.set(this.renderer.domElement.width, this.renderer.domElement.height);
  }

  _applyLevel(nivel, first = false) {
    const q = QUALIDADE[nivel];
    if (!first || this.mesh.level !== q.malha) {
      this.mesh.setLevel(q.malha);
      if (this.wave) this.mesh.setWave(this.wave, this.side);
    }
    if (this.particles.capacity !== q.particulas) this.particles.setCapacity(q.particulas);
    this.particles.scale = q.taxa;
    const hasRelief = !!this.water.defines.FOAM_RELIEF;
    if (hasRelief !== q.relevo) { if (q.relevo) this.water.defines.FOAM_RELIEF = 1; else delete this.water.defines.FOAM_RELIEF; this.water.needsUpdate = true; }
    if (this.water.defines.QUALITY !== q.agua) { this.water.defines.QUALITY = q.agua; this.water.needsUpdate = true; }
    this.env.uniforms.uVignette.value = q.vinheta;
    if (!first && this.scenery) this._buildScenery();          // o cenário tem orçamento por nível
  }

  _placeShore() {
    const b = this.beach, w = this.wave;
    // a praia começa longe o bastante para a onda inteira caber antes de chegar na areia
    this.shore0 = (b && b.distanciaPraia) || (w ? 85 + w.c * (w.duration + 4) : 400);
  }

  // ───────────────────────────── por quadro ─────────────────────────────

  /** Avança o estado visual (sem desenhar). */
  advance(dtReal) {
    const ride = this.ride, wave = this.wave;
    if (!wave) {
      // sem onda (ex.: seleção de praias antes de qualquer sessão): só céu, cenário e câmera 'praia'
      this._idle += dtReal; this.time = this._idle; this.env.uniforms.uTime.value = this._idle;
      this._shoreZ = 160;
      this._tickScenery(dtReal);
      if (this.rig.mode === 'praia') {
        const cx = this._ctx; cx.wave = null; cx.state = null; cx.side = this.side; cx.t = this._idle; cx.aspect = this.camera.aspect;
        cx.shoreZ = this._shoreZ; cx.lineup = this.scenery && this.scenery.userData ? this.scenery.userData.lineup || null : null; cx.shore0 = 200;
        this.rig.update(dtReal, cx);
      }
      return;
    }
    const st = ride && ride.state ? ride.state : null;
    let t;
    if (st) t = st.t;
    else { this._idle += dtReal; t = this._idle % (wave.duration + 5); }      // sem surfista (menu): a onda roda em laço
    if (t < this._lastT - 0.25) { this.particles.clear(); this.trail.reset(); this.rig.snap(); this.effects.hasPrev = false; this._lastT = t; }
    const dtSim = clamp(t - this._lastT, 0, 0.1);
    this._lastT = t; this.time = t;
    const side = this.side, U = this.env.uniforms;
    U.uTime.value = t;

    // cenário: o mundo anda −c·t no referencial da onda (a praia chega)
    const shoreZ = Math.max(48, this.shore0 - wave.c * t);
    this._shoreZ = shoreZ;
    this._tickScenery(dtReal);
    this.water.uniforms.uShoreZ.value = shoreZ;
    this.particles.uniforms.uWind.value.set(this.effects.lateral, 0, -(wave.c + this.effects.offshore));

    const cx = this._ctx; cx.wave = wave; cx.state = st; cx.side = side; cx.t = t; cx.aspect = this.camera.aspect;
    cx.shoreZ = shoreZ; cx.lineup = this.scenery && this.scenery.userData ? this.scenery.userData.lineup || null : null; cx.shore0 = this.shore0;
    cx.landmark = this._landmark(shoreZ);                    // plano de abertura e rumo do retrato (camera.js)
    this.rig.update(dtReal, cx);

    const curl = wave.curlS(t);
    const active = st && st.phase !== 'out';
    const sFocus = active ? st.pos.x : this.rig.simTgt.x;
    const t0 = performance.now();
    this.mesh.update(t, sFocus, clamp(curl, sFocus - 60, sFocus + 60));
    this._meshMs += (performance.now() - t0 - this._meshMs) * 0.05;
    // base e altura locais: o plano em frente espelha a parede até onde a altura dela alcança
    const oc = wave.column(sFocus, t, _colV);
    this.water.uniforms.uBaseZ.value = oc.zc; this.water.uniforms.uWaveH.value = Math.max(0.5, oc.Hc || wave.H0);

    // surfista
    const w = this.water.uniforms;
    if (this.surfer) {
      if (active) {
        this._placeSurfer(st);
        this.surfer.group.visible = true;
        this.surfer.update(st, dtSim);
        w.uSurfer.value.copy(this.surfer.group.position).addScaledVector(_u, 0.12);
        w.uSurferUp.value.copy(_u); w.uSurferFwd.value.copy(_f);
        w.uShadow.value = st.phase === 'wipeout' ? 0.4 : 0.85;
        // espuma de contato do casco: cresce com velocidade, borda cravada e força da curva; some no ar
        const wet = st.phase === 'face' || st.phase === 'drop' || st.phase === 'floater';
        const ct = wet ? clamp(0.22 + 0.4 * smooth(2, 9, st.speed || 0) + 0.45 * Math.abs(st.rail || 0) * clamp((st.gforce || 1) - 0.6, 0, 1.6), 0, 1) : 0;
        w.uContact.value += (ct - w.uContact.value) * Math.min(1, dtReal * 10);
        const gp = this.surfer.group.position;
        this.sun.target.position.copy(gp);
        const key = w.uKeyDir.value;
        this.sun.position.copy(gp).addScaledVector(key, 40);
        // contorno: de trás e de cima em relação à câmera; preenchimento: da câmera, mais forte quanto mais contraluz
        _v.copy(gp).sub(this.camera.position); _v.y = 0;
        const dl = _v.length() || 1; _v.multiplyScalar(1 / dl);
        const backlit = clamp(-(_v.x * key.x + _v.z * key.z), 0, 1);     // sol de frente para a câmera
        this.rim.target.position.copy(gp); this.fill.target.position.copy(gp);
        this.rim.position.set(gp.x + _v.x * 8 - _v.z * 5, gp.y + 7, gp.z + _v.z * 8 + _v.x * 5);
        this.fill.position.copy(this.camera.position); this.fill.position.y += 1.5;
        this.fill.intensity = this._fillI * (0.45 + 1.1 * backlit);
      } else { this.surfer.group.visible = false; w.uShadow.value = 0; w.uContact.value = 0; }
    }

    this.effects.updateWave(t, dtSim, sFocus);
    this.effects.updateSurfer(active ? st : null, t, dtSim);
    this.trail.update(wave, active ? st : null, t, dtSim, side);
    this.particles.flush();
  }

  /**
   * Marco da praia para o plano de abertura, em coordenadas da simulação (x espelhado): `userData.landmarks[0]`,
   * senão o ponto para onde o `lineup` olha, senão null. Coordenadas do cenário: z relativo à linha d'água.
   */
  _landmark(shoreZ) {
    const ud = this.scenery && this.scenery.userData;
    if (!ud) return null;
    const m = Array.isArray(ud.landmarks) && ud.landmarks[0], L = ud.lineup, o = this._lm;
    let x, y, z;
    if (m && Number.isFinite(m.x) && Number.isFinite(m.z)) { x = m.x; y = m.y || 0; z = m.z; }
    else if (L && Number.isFinite(L.lookX) && Number.isFinite(L.lookZ)) { x = L.lookX; y = L.lookY || 0; z = L.lookZ; }
    else return null;
    // cenário geográfico não é espelhado: x do mundo = x do cenário; no referencial da simulação, x_sim = side · x_mundo
    o.x = ud.geographic ? this.side * x : x; o.y = y; o.z = shoreZ + z;
    return o;
  }

  /** Posiciona o cenário e chama o `userData.update(dt, ctx)` dele, se existir. */
  _tickScenery(dt) {
    const g = this.scenery;
    if (!g) return;
    g.position.z = this._shoreZ;
    const up = g.userData && g.userData.update;
    if (typeof up !== 'function') return;
    const c = this._sctx;
    c.time = this.time; c.hour = this._hour; c.wind.offshore = this.effects.offshore; c.wind.lateral = this.effects.lateral; c.camera = this.camera;
    up(dt, c);
  }

  _placeSurfer(st) {
    const s = this.side, g = this.surfer.group;
    g.position.set(s * st.pos.x, st.pos.y, st.pos.z);
    _f.set(s * st.fwd.x, st.fwd.y, st.fwd.z);
    _u.set(s * st.up.x, st.up.y, st.up.z).normalize();
    _r.crossVectors(_u, _f);
    if (_r.lengthSq() < 1e-8) _r.set(1, 0, 0);
    _r.normalize();
    _f.crossVectors(_r, _u).normalize();
    _m.makeBasis(_r, _u, _f);
    g.quaternion.setFromRotationMatrix(_m);
  }

  render() {
    if (!this.textures.done) this.textures.finish();       // quem pede um quadro agora recebe: termina o ruído na hora
    if (this._veil !== null) { this.canvas.style.visibility = this._veil; this._veil = null; }
    this.renderer.render(this.scene, this.camera);
  }

  // ── texturas de ruído fora do arranque ──
  // Fatias de 8 ms entre um quadro e outro, mais uma fatia por quadro segurado. Até 0,4 s depois da criação o
  // `update()` não desenha enquanto elas não terminam (o canvas fica invisível: atrás dele está o fundo da página, o
  // mesmo da marca de abertura, em vez de um retângulo preto); passado o prazo, termina de uma vez e desenha.
  _scheduleNoise() {
    const job = this.textures;
    if (job.done || typeof setTimeout !== 'function') return;
    const tick = () => {
      this._noiseTimer = 0;
      if (job.done) return;
      job.step(8);
      if (!job.done) this._noiseTimer = setTimeout(tick, 0);
    };
    this._noiseTimer = setTimeout(tick, 0);
  }

  /** @returns {boolean} true enquanto o desenho deve esperar o ruído. */
  _holdForNoise() {
    const job = this.textures;
    if (job.done) return false;
    if (performance.now() - this._noiseT0 < 400 && !job.step(6)) {
      if (this._veil === null && this.canvas.style) { this._veil = this.canvas.style.visibility || ''; this.canvas.style.visibility = 'hidden'; }
      return true;
    }
    return false;                                          // pronto, ou prazo vencido: `render()` termina o que faltar
  }

  /**
   * Para o módulo de input: direção na TELA (x para a direita, y para cima, normalizados) de "descer a linha"
   * (line) e de "subir a face" (up) no ponto do surfista, com a câmera atual. Em paisagem dá ≈ (±1,0) e (0,1);
   * em retrato a câmera é diagonal e os eixos giram.
   * @param {{line:{x:number,y:number}, up:{x:number,y:number}}} [out]
   */
  faceAxesOnScreen(out = { line: { x: 1, y: 0 }, up: { x: 0, y: 1 } }) {
    const st = this.ride && this.ride.state, wave = this.wave;
    if (!st || !wave) return out;
    const f = wave.frame(st.s, clamp(st.u, 0.05, 0.95), st.t, _fr), s = this.side, cam = this.camera;
    cam.updateMatrixWorld();
    _p0.set(s * f.x, f.y, f.z).project(cam);
    const ty = f.tu.y, tz = f.tu.z, m = Math.sqrt(tz * tz + ty * ty) || 1, a = cam.aspect;
    _p1.set(s * (f.x + 1), f.y, f.z).project(cam);
    let dx = (_p1.x - _p0.x) * a, dy = _p1.y - _p0.y, l = Math.sqrt(dx * dx + dy * dy) || 1;
    out.line.x = dx / l; out.line.y = dy / l;
    _p1.set(s * f.x, f.y + ty / m, f.z + tz / m).project(cam);
    dx = (_p1.x - _p0.x) * a; dy = _p1.y - _p0.y; l = Math.sqrt(dx * dx + dy * dy) || 1;
    out.up.x = dx / l; out.up.y = dy / l;
    return out;
  }

  /**
   * @param {number} dtReal segundos de cena desde o quadro anterior (o laço pode cortar buracos e aplicar câmera lenta)
   * @param {number} [dtQuadro] segundos REAIS desde o quadro anterior, sem corte nem câmera lenta: o que o governador
   *   de qualidade mede. Pausa, primeiro quadro e volta do segundo plano: 0. Sem ele, vale `dtReal`.
   */
  update(dtReal, dtQuadro = dtReal) {
    if (!this.textures.done && this._holdForNoise()) return;
    this.governor.frame(dtQuadro);
    this.advance(dtReal);
    this.render();
  }

  /** @param {{type:string}} ev evento da simulação */
  onEvent(ev) {
    const st = this.ride && this.ride.state ? this.ride.state : null;
    this.effects.onEvent(ev, st, this.time);
    if (ev.type === 'land') this.rig.shake(0.22 + 0.35 * (1 - (ev.quality ?? 0.5)));
    else if (ev.type === 'wipeout') this.rig.shake(0.75);
    else if (ev.type === 'turn') this.rig.shake(0.06 * Math.min(1, ev.power ?? 0));
    else if (ev.type === 'takeoff') { if (!this.rig._intro) this.rig.snap(); }      // no plano de abertura a câmera já está a caminho: sem corte
  }

  /** Números para o HUD de depuração e para o relatório. */
  stats() {
    const i = this.renderer.info;
    return {
      nivel: this.governor.nivel, dpr: +this.dpr.toFixed(2), escala: +this.governor.escala.toFixed(2),
      vertices: this.mesh.vertexCount | 0, verticesMax: this.mesh.maxVertices, colunas: this.mesh.cols, faixas: this.mesh.rows,
      triangulos: i.render.triangles, drawCalls: i.render.calls, malhaMs: +this._meshMs.toFixed(2),
      particulas: this.particles.capacity, emaMs: +this.governor.ema.toFixed(1), alvoMs: +this.governor.alvo.toFixed(1), nivelDevido: this.governor.devido,
    };
  }

  dispose() {
    if (this._noiseTimer) { clearTimeout(this._noiseTimer); this._noiseTimer = 0; }
    this._disposeScenery();
    this.renderer.dispose();
    this.textures.detail.dispose(); this.textures.foam.dispose();
    this.mesh.geometry.dispose(); this.water.dispose();
  }
}

export { HORAS, QUALIDADE };
