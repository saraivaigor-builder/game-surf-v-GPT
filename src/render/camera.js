// MARÉ ALTA — câmera no referencial da onda.
// 'jogo': do lado da praia, BAIXA (lente ≈ 0,55 m + 0,45·H acima da base: a crista passa do horizonte) e perto.
//   O enquadramento é resolvido por frações de tela (ver params): o surfista ocupa ~22–24% da altura em paisagem
//   e ~12–13% em retrato; a base da onda fica no terço de baixo; o surfista fica a ~40% da largura contados do
//   lado da espuma e o resto da tela mostra a seção que ele ainda vai surfar (≈ 15–19 m de crista).
//   Paisagem: câmera ao lado do surfista, eixo girado ~13° para a frente: a parede foge em perspectiva.
//   Retrato: a tela é estreita, então a câmera vai para trás/praia e olha a linha (≈ 60°): a parede à frente corre
//            para o alto da tela e o terço inferior sobra para os polegares.
//   Tubo (automático, após ~0,2 s coberto): desce para a boca do canudo e olha para dentro.
//   Aéreo (automático): abre e sobe para manter surfista e ponto de pouso em quadro.
// 'praia': vista do line-up para a areia (fundo da seleção de praias); ver _praia.
// Plano de abertura (startIntro): por cima do enquadramento de jogo, uma órbita em torno do surfista que começa
//   do lado oposto ao marco da praia (surfista em primeiro plano, marco ao fundo) e termina exatamente no
//   enquadramento de jogo, sem corte; ver _introPose.
// 'tubo' força o enquadramento de tubo; 'replay' tem quatro enquadramentos (nextReplay); 'menu' é um plano
// lento e aberto, com a ação no quadrante superior direito (terço de baixo e lateral esquerda calmos para a interface).
// Tudo calculado em coordenadas da simulação (s, y, z) e espelhado no fim: X_mundo = side · s.
import * as THREE from 'three';
import { DEG, clamp, damp, lerp, smooth } from '../core/math.js';

const _col = {}, _col2 = {}, _f = {};

/** Enquadramentos do replay, na ordem em que nextReplay() alterna. */
export const REPLAYS = ['lateral', 'perseguicao', 'drone', 'tubo'];

export class CameraRig {
  /** @param {THREE.PerspectiveCamera} camera */
  constructor(camera) {
    this.camera = camera;
    this.mode = 'jogo';
    this.replayIdx = 0;
    this.shakeOn = true;
    this.tgt = new THREE.Vector3(); this.off = new THREE.Vector3(0, 4, 16);
    this.fov = 38; this.lead = 0; this.tube = 0; this.air = 0; this.trauma = 0; this.roll = 0;
    this._snap = true; this._time = 0; this._cov = 0;
    this._intro = null;            // plano de abertura em andamento: { t, T }
    /** 0..1: quanto do plano de abertura ainda pesa (0 = enquadramento de jogo puro). Para depuração e testes. */
    this.introK = 0;
    this._dt = new THREE.Vector3(); this._do = new THREE.Vector3();
    /**
     * Afinação do enquadramento de jogo. O enquadramento é resolvido por FRAÇÕES DE TELA, não por metros:
     * escolhe-se quanto da altura da tela o surfista ocupa e a distância sai daí (e da altura local da onda).
     * Cada par é [retrato, paisagem]; a mistura entre os dois vai de aspect0 a aspect1 (o iPad deitado cai no meio).
     * Limite geométrico: face% ≈ surfista% × H_local / 1,7 m. Onda pequena nunca enche a tela sem o surfista
     * virar um gigante; por isso o surfista tem teto (surferMax) e a onda pequena fica do tamanho que é.
     */
    this.params = {
      surferMax: [0.128, 0.24],    // teto da fração da altura da tela ocupada por 1,7 m de surfista (ondas até ~3 m)
      surferMin: [0.11, 0.185],    // piso (onda grande: a câmera recua até aqui para caber a face)
      faceGoal: [0.30, 0.46],      // H_local / altura visível desejado; só é atingido quando surferMax deixa
      fov: [56, 44],               // graus, vertical
      yaw: [-60, -13],             // graus em torno de y: 0 = de frente para a parede; − = olha a linha à frente (mais segundos de leitura)
      yawSpeed: -4,                // graus a mais em alta velocidade
      surferX: [0.08, 0.28],       // surfista na tela, em meias-larguras a partir do centro, para o lado da espuma
      baseY: 0.24,                 // paisagem: base da onda essa fração da altura visível abaixo do centro (≈ 74% da tela)
      camHeight0: 0.55, camHeightH: 0.45,   // paisagem: lente acima da base = camHeight0 + camHeightH·H_local (crista acima do horizonte)
      pitchPortrait: 10,           // retrato: inclinação da câmera (graus)
      surferYPortrait: 0.09,       // retrato: surfista essa fração da altura visível abaixo do centro
      aspect0: 0.7, aspect1: 1.9,
      // retrato: o rumo cede até `yawLandmark` graus na direção do marco da praia (`c.landmark`) quando isso o põe
      // `yawLandmarkIn` graus dentro do quadro; marco fora de alcance (ou do outro lado) não mexe em nada. 0 = desligado.
      // DESLIGADO de propósito (rodada 5): pôr o marco do Arpoador no quadro custa a leitura da linha — crista visível
      // à frente do surfista 20–24 m (hoje) → 12–14 m (rumo 50°) → 9–11 m (40° ou ceder 22°); na Cacimba o marco fica
      // atrás ou do outro lado e nenhum rumo que olhe a onda o alcança. Números em docs/relatorios/render.md.
      yawLandmark: 0, yawLandmarkIn: 3,
      // onda grande, paisagem: a lente sobe até `liftBig` m quando a face local passa de liftH0 → liftH1, para a crista
      // cobrir menos o marco do fundo (Cacimba grande: 59–70 % do morro coberto → 36–49 %; Itaúna grande: 35–46 → 20–29 %).
      // O enquadramento do surfista, do lábio e da boca do tubo não muda (folhas docs/capturas/render5-lente-*).
      liftBig: 0.5, liftH0: 2.3, liftH1: 3.2,
    };
    this.pull = 0;                 // graus cedidos ao marco neste quadro (amortecido)
    this.hLoc = 1.6; this.yBase = 0;
    /** Posição e alvo finais em coordenadas da simulação (para depuração e para o áudio). */
    this.simPos = new THREE.Vector3(); this.simTgt = new THREE.Vector3();
  }

  setMode(mode) { if (mode !== this.mode) { this.mode = mode; this._blend = 0; } if (mode !== 'jogo') { this._intro = null; this.introK = 0; } }
  /**
   * Plano de abertura do modo 'jogo': começa mostrando o marco da praia (`c.landmark` no update; sem marco, a
   * areia) com o surfista em primeiro plano e chega ao enquadramento de jogo em `seconds`, sem corte. O movimento
   * termina a 85% do tempo: o resto já é o enquadramento normal. `seconds` ≤ 0 cancela.
   */
  startIntro(seconds) {
    if (!(seconds > 0)) { this._intro = null; this.introK = 0; return; }
    this._intro = { t: 0, T: seconds }; this.introK = 1; this._snap = true;
  }
  /** Nome do enquadramento de replay atual. */
  get replayCam() { return REPLAYS[this.replayIdx]; }
  /** Passa para o próximo enquadramento de replay e devolve o nome. */
  nextReplay() { this.replayIdx = (this.replayIdx + 1) % REPLAYS.length; this._snap = true; return REPLAYS[this.replayIdx]; }
  /** Próximo update salta direto para o enquadramento (início de onda, troca de praia). */
  snap() { this._snap = true; }
  /** Tremor: 0..1 (pouso forte ≈ 0.5, vaca ≈ 0.8). Desligado por setOptions({shake:false}). */
  shake(a) { if (this.shakeOn) this.trauma = Math.min(1, this.trauma + a); }

  /**
   * 'praia': vista do line-up, da água para a areia, lenta. Coordenadas do cenário (docs/CENARIO-CONTRATO.md):
   * x ao longo da praia sem espelhamento, z relativo à linha d'água (z < 0 = mar afora). Usa `c.lineup`
   * ({ x, z, lookX, lookY, lookZ, fov }) quando o cenário fornece; senão, um enquadramento padrão a ~150 m da areia.
   * A lente fica à altura de quem espera a série sentado na prancha e sobe quando a ondulação passa por baixo.
   */
  _praia(dt, c) {
    const cam = this.camera, L = c.lineup, sz = c.shoreZ != null ? c.shoreZ : 160, a = this._time * 0.05;
    const px = (L ? L.x : 0) + 5 * Math.sin(a), pz = sz + (L ? L.z : -Math.min(260, (c.shore0 || 200) * 0.8));     // padrão: perto do pico; a onda passa por baixo e segue para a areia
    let py = (L && L.y != null ? L.y : 1.5) + 0.12 * Math.sin(this._time * 0.9) + 0.06 * Math.sin(this._time * 1.7);
    const tx = (L ? L.lookX : 0) + 12 * Math.sin(a * 0.7 + 1), ty = L ? L.lookY : 5, tz = sz + (L ? L.lookZ : 25);
    const fov = (L && L.fov) || (c.aspect < 1 ? 62 : 44);
    if (c.wave) {
      const o = c.wave.column(c.side * px, c.t, _col), hs = c.wave.heightAt(o, pz, _f).y;
      if (py < hs + 0.9) py = hs + 0.9;
    }
    if (this._snap) { this.simPos.set(c.side * px, py, pz); this.simTgt.set(c.side * tx, ty, tz); this.fov = fov; this._snap = false; }
    else {
      const k = 1 - Math.exp(-1.5 * dt), ky = 1 - Math.exp(-4 * dt);
      this.simPos.x += (c.side * px - this.simPos.x) * k; this.simPos.z += (pz - this.simPos.z) * k; this.simPos.y += (py - this.simPos.y) * ky;
      this.simTgt.x += (c.side * tx - this.simTgt.x) * k; this.simTgt.y += (ty - this.simTgt.y) * k; this.simTgt.z += (tz - this.simTgt.z) * k;
      this.fov = damp(this.fov, fov, 2, dt);
    }
    cam.position.set(c.side * this.simPos.x, this.simPos.y, this.simPos.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(c.side * this.simTgt.x, this.simTgt.y, this.simTgt.z);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }

  /**
   * @param {number} dt segundos reais
   * @param {{wave:any, state:any, side:number, t:number, aspect:number, shoreZ?:number, lineup?:object, landmark?:{x:number,y:number,z:number}|null}} c
   *   landmark: marco da praia em coordenadas da simulação (x já espelhado), para o plano de abertura
   */
  update(dt, c) {
    const wave = c.wave, st = c.state, side = c.side, t = c.t, aspect = c.aspect;
    const cam = this.camera;
    this._time += dt;
    if (this.mode === 'praia') { this._praia(dt, c); return; }
    if (!wave) return;
    const H = wave.H0, portrait = aspect < 1, mode = this.mode;
    const curl = wave.curlS(t);
    const has = !!st && st.phase !== 'out';
    const ps = has ? st.pos.x : curl + 8, py = has ? st.pos.y : 0.5 * H, pz = has ? st.pos.z : 0;
    const vs = has ? st.vel.x : wave.peelSpeed(curl), speed = has ? st.speed : 8;
    const dT = this._dt, dO = this._do;
    let fov, kT = 7, kO = 3.2, kZ = 0;

    const rep = mode === 'replay' ? REPLAYS[this.replayIdx] : '';
    const tubeOk = mode === 'jogo' || rep === 'tubo';
    // só entra no tubo depois de ~0,2 s coberto: uma raspada no lábio não dispara o travelling. Em retrato a câmera
    // olha ao longo da linha e, de fora, a cortina fica ENTRE a lente e o surfista: lá ela entra mais cedo e mais rápido.
    this._cov = has && st.covered && st.phase !== 'air' ? (this._snap ? 1 : this._cov + dt) : 0;
    const inTube = has && (mode === 'tubo' || (tubeOk && this._cov > (portrait ? 0.12 : 0.22)));
    const inAir = has && st.phase === 'air';
    this.tube = this._snap ? (inTube ? 1 : 0) : damp(this.tube, inTube ? 1 : 0, inTube ? (portrait ? 3.8 : 2.6) : 2.2, dt);
    this.air = this._snap ? (inAir ? 1 : 0) : damp(this.air, inAir ? 1 : 0, 4, dt);
    this.lead = this._snap ? clamp(vs * 0.3, -1.5, 3.6) : damp(this.lead, clamp(vs * 0.3, -1.5, 3.6), 2.2, dt);
    const air = this.air, ah = has ? (st.airHeight || 0) : 0;
    let tubeBlend = mode === 'jogo' || mode === 'tubo' || rep === 'tubo';

    if (mode === 'menu') {
      // plano lento e aberto; mira à esquerda e abaixo da ação para ela cair no quadrante superior direito
      const a = this._time * 0.06;
      const focus = has ? lerp(ps, curl, 0.3) : curl + 5;
      tubeBlend = false; kT = 1.6; kO = 0.9;
      if (!portrait) {
        fov = 34;
        const W = 30 + 6 * H, th = Math.tan(fov * 0.5 * DEG), D = W / (2 * th * aspect);
        dT.set(focus - side * 0.17 * W, 0.5 * H - 0.26 * D * th, 0);
        dO.set(side * (-3 + 5 * Math.sin(a)), 2.6 + 0.9 * H + 0.5 * Math.sin(a * 1.7), D);
      } else {
        // retrato: a interface ocupa o topo e o terço de baixo, então a ação fica no terço do meio — a mira é o
        // próprio surfista (centro do quadro), visto de frente e um pouco adiante, com a parede abrindo atrás dele
        fov = 46;
        const Vp = 1.7 / 0.115, Dp = Vp / (2 * Math.tan(fov * 0.5 * DEG)), yw = (38 + 6 * Math.sin(a)) * DEG;
        kT = 6;
        dT.set(has ? ps + 0.9 * vs / kT : focus, (has ? py : 0.4 * H) + 0.7, has ? pz * 0.7 : 0);   // compensa o atraso do amortecimento
        dO.set(Dp * Math.sin(yw), 2.2 + 0.5 * H + 0.4 * Math.sin(a * 1.7), Dp * Math.cos(yw));
      }
    } else if (mode === 'replay' && rep === 'perseguicao') {
      // por trás, acompanhando: o surfista de costas, a parede abrindo à frente
      dT.set(ps + 3.2, py + 0.9 + 0.3 * air * ah, pz * 0.6 - 0.6);
      dO.set(-(7.5 + 1.6 * H), 1.5 + 0.55 * H + 0.4 * air * ah, 3.6 + 1.1 * H);
      fov = portrait ? 58 : 46; kT = 8; kO = 2.6;
    } else if (mode === 'replay' && rep === 'drone') {
      // drone alto: a onda inteira desenhada na água, a linha do surfista por cima
      const a = this._time * 0.12;
      dT.set(ps + 2, 0.4 * H, pz * 0.5 - 1);
      dO.set(-5 + 2.5 * Math.sin(a), 13 + 5 * H, 11 + 4 * H);
      fov = portrait ? 52 : 40; kT = 5; kO = 1.6;
    } else if (mode === 'replay') {
      // lateral baixa, na água, um pouco à frente (também é a base do enquadramento 'tubo' quando não está coberto)
      const a = this._time * 0.23;
      dT.set(ps + 0.4, py + 0.75, pz);
      dO.set(7.5 + 1.5 * Math.sin(a), 0.75 + 0.3 * H - py * 0.6 + 0.4 * Math.sin(a * 0.7), 5.5 + 1.2 * H + 1.5 * Math.cos(a));
      fov = portrait ? 62 : 44; kT = 9; kO = 2;
    } else {
      // ── enquadramento de jogo ──
      const P = this.params, kA = smooth(P.aspect0, P.aspect1, aspect), hS = 1.7;      // kA: 0 retrato … 1 paisagem
      // altura local da face (base → lábio) no ponto do surfista, suavizada: é ela que manda na escala
      const oc = wave.column(ps, t, _col2);
      const y0 = wave.front(oc, 0, _f).y;
      const Hl = clamp(wave.front(oc, 1, _f).y - y0, 0.5, 5);
      if (this._snap) { this.hLoc = Hl; this.yBase = y0; }
      else { this.hLoc = damp(this.hLoc, Hl, 1.2, dt); this.yBase = damp(this.yBase, y0, 1.2, dt); }
      const hl = this.hLoc, yb = this.yBase, fast = smooth(8, 14, speed);
      // altura visível (m) na profundidade do surfista: a face quer encher a tela, o surfista limita dos dois lados
      let V = clamp(hl / lerp(P.faceGoal[0], P.faceGoal[1], kA), hS / lerp(P.surferMax[0], P.surferMax[1], kA), hS / lerp(P.surferMin[0], P.surferMin[1], kA));
      V *= 1 + 0.10 * fast + air * (0.10 + 0.10 * ah);
      fov = lerp(P.fov[0], P.fov[1], kA) + 3 * fast + 3 * air;
      const th = Math.tan(fov * 0.5 * DEG);
      let psiDeg = lerp(P.yaw[0], P.yaw[1], kA) + P.yawSpeed * fast;
      {
        // marco da praia: rumo visto do surfista (0 = mar afora, + = para onde a onda descasca) e quanto falta girar
        const L = c.landmark, max = P.yawLandmark * (1 - kA);
        let want = 0;
        if (L && max > 0.01) {
          const beta = Math.atan2(L.x - ps, pz - L.z) / DEG, half = Math.atan(th * aspect) / DEG;
          const falta = -psiDeg - (beta + half - P.yawLandmarkIn);
          want = clamp(falta, 0, max) * (1 - smooth(max + 3, max + 12, falta));
        }
        this.pull = this._snap ? want : damp(this.pull, want, 0.9, dt);
        psiDeg += this.pull;
      }
      const psi = psiDeg * DEG;
      const xs = lerp(P.surferX[0], P.surferX[1], kA);
      const ths = psi + Math.atan(xs * th * aspect);                       // direção câmera → surfista, medida a partir de −z
      const dh = V / (2 * th * Math.cos(ths - psi));                       // distância horizontal câmera–surfista
      const cs = Math.cos(ths), sn = Math.sin(ths), tp = Math.tan(psi);
      // âncora: o surfista (com um pouco de antecipação ao longo da onda); em z segue quase tudo, para o tamanho não variar
      const aS = ps + 0.3 * this.lead, aZ = lerp(0.85, 0.75, kA) * pz;
      kZ = 4.5;                                                            // o travelling em z é mais lento que o resto: a onda não "respira" a cada cavada
      const yMid = py + 0.85 - yb;                                         // meio do corpo acima da base
      const yT = yb + lerp(yMid + P.surferYPortrait * V, P.baseY * V + 0.12 * (py - yb - 0.5 * hl), kA) + 0.4 * air * ah;
      const lift = P.liftBig * smooth(P.liftH0, P.liftH1, hl);
      const yC = yb + lerp(yT - yb + dh * Math.tan(P.pitchPortrait * DEG), P.camHeight0 + P.camHeightH * hl + lift, kA) + 0.3 * air * ah;
      dT.set(aS + dh * (sn - cs * tp), yT, aZ);
      dO.set(dh * cs * tp, yC - yT, dh * cs);
    }
    // ── tubo: boca do canudo, baixa, olhando para dentro ──
    if (tubeBlend && this.tube > 0.001 && has) {
      const k = this.tube * this.tube * (3 - 2 * this.tube);
      const sc = ps + 3.2 + 0.9 * H;
      const o = wave.column(sc, t, _col), os = wave.column(ps, t, _col2);
      const ty = py + 0.75, tz = pz;
      const cy = Math.max(0.6, 0.36 * os.Hc), cz = o.zc - 0.05 * o.A + 0.1;
      dT.x = lerp(dT.x, ps - 0.6, k); dT.y = lerp(dT.y, ty, k); dT.z = lerp(dT.z, tz, k);
      // a câmera GIRA em torno do surfista até a boca do tubo (ângulo e raio), pelo lado da praia. Em retrato a pose de
      // jogo fica atrás dele e a de tubo à frente: a reta entre as duas passava a 2 m do surfista (ele estourava o quadro).
      const ag = Math.atan2(dO.x, dO.z), tx = sc - (ps - 0.6), tzo = cz - tz;
      let da = Math.atan2(tx, tzo) - ag;
      if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
      const a = ag + da * k, r = lerp(Math.sqrt(dO.x * dO.x + dO.z * dO.z), Math.sqrt(tx * tx + tzo * tzo), k);
      dO.x = r * Math.sin(a); dO.z = r * Math.cos(a); dO.y = lerp(dO.y, cy - ty, k);
      fov = lerp(fov, portrait ? 74 : 60, k);
      kT = lerp(kT, 10, k); kO = lerp(kO, 4.5, k); if (k > 0.5) kZ = 0;
    }

    if (this._snap) { this.tgt.copy(dT); this.off.copy(dO); this.fov = fov; this._snap = false; }
    else {
      const aT = 1 - Math.exp(-kT * dt), aO = 1 - Math.exp(-kO * dt);
      this.tgt.x += (dT.x - this.tgt.x) * aT; this.tgt.z += (dT.z - this.tgt.z) * (kZ > 0 ? 1 - Math.exp(-kZ * dt) : aT);
      this.tgt.y += (dT.y - this.tgt.y) * (1 - Math.exp(-kT * 0.6 * dt));
      // o deslocamento também persegue o alvo girando (quando os dois têm raio horizontal que se preste a isso)
      const of = this.off, r0 = Math.sqrt(of.x * of.x + of.z * of.z), r1 = Math.sqrt(dO.x * dO.x + dO.z * dO.z);
      if (r0 > 1 && r1 > 1) {
        const a0 = Math.atan2(of.x, of.z);
        let da = Math.atan2(dO.x, dO.z) - a0;
        if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
        const a = a0 + da * aO, r = r0 + (r1 - r0) * aO;
        of.x = r * Math.sin(a); of.z = r * Math.cos(a); of.y += (dO.y - of.y) * aO;
      } else of.lerp(dO, aO);
      this.fov = damp(this.fov, fov, 3, dt);
    }

    // tremor (decai rápido; nunca desloca mais que ~20 cm)
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const tr = this.trauma * this.trauma, w = this._time * 37;
    const sx = Math.sin(w * 1.13) * Math.sin(w * 0.71 + 1.3) * tr * 0.22;
    const sy = Math.sin(w * 0.93 + 2.1) * Math.sin(w * 1.37) * tr * 0.2;

    const sp = this.simPos.set(this.tgt.x + this.off.x, this.tgt.y + this.off.y, this.tgt.z + this.off.z);
    const lt = this.simTgt.copy(this.tgt);
    let fovOut = this.fov, clear = 0.3;
    if (this._intro && mode === 'jogo') {
      fovOut = this._introPose(dt, c, sp, lt, has ? ps : this.tgt.x, has ? py : this.tgt.y, has ? pz : this.tgt.z, H, portrait);
      clear = 0.3 + 0.5 * this.introK;
    } else this.introK = 0;
    // nunca debaixo d'água: mantém a lente acima da superfície sob a câmera
    const o = wave.column(sp.x, t, _col);
    const hs = wave.heightAt(o, sp.z, _f).y;
    if (sp.y < hs + clear) sp.y = hs + clear;
    cam.position.set(side * sp.x + sx, sp.y + sy, sp.z);
    cam.up.set(0, 1, 0);
    cam.lookAt(side * lt.x, lt.y + sy * 0.5, lt.z);
    if (tr > 0) cam.rotateZ(Math.sin(w * 0.57) * tr * 0.025);
    if (Math.abs(cam.fov - fovOut) > 0.01) { cam.fov = fovOut; cam.updateProjectionMatrix(); }
  }

  /**
   * Plano de abertura: mistura a pose de jogo já resolvida (sp = posição, lt = alvo; coordenadas da simulação) com a
   * pose inicial, em coordenadas cilíndricas em torno do surfista (ângulo, raio, altura): a câmera ORBITA, não
   * atravessa a onda, e o surfista fica à frente da lente o tempo todo (faceAxesOnScreen continua valendo).
   * Pose inicial: do lado oposto ao marco, acima da crista; o olhar divide o quadro entre o surfista (embaixo) e o
   * marco (em cima), e o campo de visão abre o quanto for preciso para caber os dois.
   * @returns {number} campo de visão do quadro
   */
  _introPose(dt, c, sp, lt, cx, cy, cz, H, portrait) {
    const I = this._intro;
    I.t += dt;
    const k = clamp(I.t / (0.85 * I.T), 0, 1), e = k * k * k * (k * (6 * k - 15) + 10);      // parte e chega com velocidade zero
    if (I.t >= I.T) this._intro = null;
    this.introK = 1 - e;
    if (e >= 1) return this.fov;
    // direção horizontal surfista → marco (sem marco: a praia, em +z)
    const L = c.landmark;
    let dx = L ? L.x - cx : 0, dz = L ? L.z - cz : 1;
    const dl = Math.sqrt(dx * dx + dz * dz) || 1; dx /= dl; dz /= dl;
    const ly = L ? L.y : 8, ldist = L ? dl : 300;
    const r0 = (portrait ? 11 : 9.5) + 1.6 * H, h0 = 2.2 + 0.55 * H;
    // pose de jogo em cilíndricas
    const gx = sp.x - cx, gz = sp.z - cz, r1 = Math.sqrt(gx * gx + gz * gz) || 1, h1 = sp.y - cy;
    const a0 = Math.atan2(-dx, -dz), a1 = Math.atan2(gx, gz);
    let da = a1 - a0;
    if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
    const a = a0 + da * e, r = lerp(r0, r1, e), h = lerp(h0, h1, e) + 0.7 * Math.sin(Math.PI * e) * Math.min(1, Math.abs(da));
    // olhar inicial: a meio caminho (na vertical) entre o surfista e o marco
    const pS = -Math.atan2(h0 - 0.9, r0), pL = Math.atan2(ly - (cy + h0), ldist + r0);          // inclinações (rad)
    const pm = 0.5 * (pS + pL), D = r0 + 2;
    const t0x = cx - dx * r0 + dx * D * Math.cos(pm), t0y = cy + h0 + D * Math.sin(pm), t0z = cz - dz * r0 + dz * D * Math.cos(pm);
    const fov0 = clamp((pL - pS) / DEG * 1.6 + 16, portrait ? 56 : 44, portrait ? 74 : 66);
    sp.set(cx + r * Math.sin(a), cy + h, cz + r * Math.cos(a));
    lt.set(lerp(t0x, lt.x, e), lerp(t0y, lt.y, e), lerp(t0z, lt.z, e));
    return lerp(fov0, this.fov, e);
  }
}
