// MARÉ ALTA — reconhecimento de manobras. Contrato: docs/MANOBRAS-E-PONTUACAO.md.
// Nenhuma manobra nasce de botão: o reconhecedor lê o que a física fez (eventos do Surfer + estado por passo)
// e dá nome ao que aconteceu. Puro e determinístico; não sorteia nada.

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Catálogo. `base` = pontos de referência (onda de 2 m, qualidade 1); `diff` = dificuldade para os juízes.
 * `solo`: a manobra prepara a seguinte, mas não conta no combo (cavada).
 */
export const TRICKS = Object.freeze({
  cavada: { name: 'Cavada', family: 'cavada', base: 120, diff: 60, solo: true },
  batida: { name: 'Batida', family: 'batida', base: 520, diff: 520 },
  reentry: { name: 'Reentrada', family: 'batida', base: 640, diff: 640 },
  rasgada: { name: 'Rasgada', family: 'rasgada', base: 420, diff: 420 },
  snap: { name: 'Snap', family: 'snap', base: 460, diff: 460 },
  carve: { name: 'Carve', family: 'carve', base: 360, diff: 360 },
  cutback: { name: 'Cutback', family: 'cutback', base: 480, diff: 480 },
  roundhouse: { name: 'Roundhouse', family: 'cutback', base: 820, diff: 820 },
  layback: { name: 'Layback', family: 'rasgada', base: 700, diff: 700 },
  tailslide: { name: 'Tail slide', family: 'snap', base: 560, diff: 560 },
  floater: { name: 'Floater', family: 'floater', base: 500, diff: 500 },
  tubo: { name: 'Tubo', family: 'tubo', base: 600, diff: 600 },
  'tubo-profundo': { name: 'Tubo profundo', family: 'tubo', base: 600, diff: 600 },
  aereo: { name: 'Aéreo', family: 'aereo', base: 700, diff: 480 },
  'air-reverse': { name: 'Air reverse', family: 'aereo', base: 1100, diff: 1100 },
  'aereo-360': { name: 'Aéreo 360', family: 'aereo', base: 1500, diff: 1500 },
  'aereo-540': { name: 'Aéreo 540', family: 'aereo', base: 2200, diff: 2200 },
  'aereo-720': { name: 'Aéreo 720', family: 'aereo', base: 3200, diff: 3200 },
  backflip: { name: 'Backflip', family: 'aereo', base: 2600, diff: 2600 },
});

/** Limiares do reconhecimento (afináveis). Ângulos em graus, tempos em segundos, carga em g. */
export const TR = {
  // cavada
  CAVADA_U: 0.3, CAVADA_ANG: 60, CAVADA_G: 1.3, CAVADA_WAIT: 1.6,
  SETUP_T: 1.6, SETUP_GAIN: 0.25,
  // subida exigida antes de uma manobra de topo: a face percorrida de baixo até em cima
  CLIMB: 0.42, TOP_U: 0.72,
  // batida / reentrada
  LIP_ANG: 55, LIP_UP: 0.64, LIP_WAIT: 1.0, REENTRY_LATE: 0.3,
  // snap, rasgada, carve
  SNAP_ANG: 70, SNAP_T: 0.45, SNAP_RATE: 3.5, SNAP_LIP_ANG: 55, SNAP_LIP_T: 0.5,
  RASGADA_ANG: 100, RASGADA_G: 1.5, RASGADA_U: 0.7,
  TOPTURN_ANG: 75, TOPTURN_T: 0.3, TOPTURN_G: 1.1, TOPTURN_V: 5, TOPTURN_JIT: 2.0,   // carve de topo: troca de direção no terço de cima com velocidade
  // com assistência forte (Iniciante cheio, Intermediário pela metade): a curva de topo de quem reage devagar
  EASY_TOP_ANG: 32,             // com assistência o ângulo exigido do carve de topo cai até isto (43° no Iniciante, 50° no Intermediário)
  EASY_TOP_U: 0.85, EASY_TOP_OUT: -0.5,   // curva medida a partir da horizontal: vale como de topo se chegou aqui em cima e saiu descendo
  CARVE_ANG: 120, CARVE_T: 0.8, CARVE_SLIDE: 0.3,
  LAYBACK_ACT: 0.6, LAYBACK_G: 1.8, LAYBACK_ANG: 80,
  TAILSLIDE_T: 0.38, TAILSLIDE_ANG: 60,
  // cutback / roundhouse
  CUT_ANG: 120, CUT_FROM: 5, ROUND_T: 2.2, ROUND_FOAM: 1.5,
  // floater
  FLOAT_T: 0.35, FLOAT_DIST: 2,
  // tubo
  TUBE_MIN: 1.2, TUBE_PER_S: 520, TUBE_DIFF_PER_S: 300, TUBE_DEEP: 0.62, TUBE_DEEP_MUL: 1.5, TUBE_ACTIVE: 0.15,
  // aéreo
  AIR_T: 0.45, AIR_H: 0.2, GRAB_T: 0.2, GRAB_MUL: 1.25,
  // confirmação: a manobra só existe se o surfista continuou em pé depois dela
  HOLD_TURN: 0.06, HOLD_AIR: 0.25, HOLD_FLOAT: 0.2, HOLD_TUBE: 0.3,
  // intenção (rodada 4): de quem é a curva (`turnEnd.own`, 0..1) e há lábio para bater?
  OWN_NONE: 0.15, OWN_FULL: 0.6, OWN_Q: 0.3,   // abaixo de OWN_NONE a curva foi do lábio ou da assistência: não é manobra; até OWN_FULL a qualidade sobe de OWN_Q a 1
  OWN_CAVADA: 0.5,              // a cavada que a assistência fechou sozinha não é cavada (nem prepara a manobra seguinte)
  LIP_SIG: 0.45,                // batida pede parede em pé (sig do ponto mais íngreme da curva); no ombro mole a mesma volta é rasgada ou carve
  RASGADA_TOP_ANG: 88,          // rasgada que foi até a crista (u ≥ 0,95) pede um pouco menos de ângulo
  OWN_RETURN: 0.4, CUT_WAIT: 2.6,  // com assistência o cutback espera a volta à linha (até CUT_WAIT s) e só vale se ela foi do jogador
};

const NONE = Object.freeze([]);

/** Criticidade pela distância ao curl (m): 1,35 colado no curl; 0,8 no ombro; atrás do curl, na espuma, cai um pouco. */
export function critFromCurl(cd, H) {
  const k = Math.sqrt(Math.max(0.5, H) / 2);
  if (cd >= 0) return lerp(1.35, 0.8, smooth(1.5 * k, 14 * k, cd));
  return lerp(1.35, 0.95, smooth(-2.5 * k, -10 * k, cd));
}

export class TrickRecognizer {
  /**
   * @param {import('./wave.js').Wave} wave
   * @param {ReturnType<typeof import('./surfer.js').makeSurferState>} state estado vivo do surfista
   * @param {number} [assist] 0..1: com assistência, o reconhecedor confere de quem foi a manobra (ver `own` e o cutback)
   */
  constructor(wave, state, assist = 0) {
    this.wave = wave; this.st = state; this.assist = assist;
    this.easyTop = smooth(0.3, 0.8, assist);    // quanto a curva de topo é facilitada (0 do Avançado para baixo)
    this.turns = [];          // curvas fechadas neste passo
    this.cand = [];           // manobras à espera de confirmação: { trick, at }
    this.out = [];
    this.lowU = 1;            // ponto mais baixo da face desde a última manobra de topo
    this.lowLog = [];         // com assistência: por onde `lowU` passou e quando ({ t, u }), para saber quanto valia no começo de uma curva
    this.setup = null;        // última cavada: { t, q }
    this.lip = null;          // último evento `lip`
    this.cut = null;          // cutback à espera do rebote: { t, trick }
    this.air = null;          // dados da decolagem
    this.airCand = null;      // aéreo que pousou em cima do lábio (confirma na descida do floater)
    this.floatIn = null;
    this.tubeCtl = 1;
    this.dead = false;
  }

  _H(s) { const w = this.wave; return w.H0 * w.sectionAt(s).hm; }

  /** Multiplicador de preparação: a manobra começou até SETUP_T depois de uma cavada. */
  _setupMul(t0) {
    const s = this.setup;
    if (!s || t0 - s.t > TR.SETUP_T || t0 < s.t - 0.2) return 1;
    return 1 + TR.SETUP_GAIN * s.q;
  }

  _make(id, t, quality, crit, s, extra) {
    const d = TRICKS[id];
    return {
      id, key: id, name: d.name, family: d.family, base: d.base, diff: d.diff, solo: !!d.solo,
      t, quality: clamp(quality, 0, 1), crit: clamp(crit, 0.8, 1.35), H: this._H(s), setup: 1, ctl: clamp(this.st.control ?? 1, 0, 1), ...extra,
    };
  }

  /** Recebe cada evento do surfista, na ordem em que saem. */
  onEvent(ev) {
    const st = this.st;
    switch (ev.type) {
      case 'turnEnd': this.turns.push(ev); break;
      case 'lip': this.lip = ev; break;
      case 'launch':
        this.air = { t: ev.t, cd: st.curlDist, section: st.section, closeIn: st.closeIn, setup: this._setupMul(ev.t), s: ev.s ?? st.s, ctl: st.control ?? 1 };
        break;
      case 'tubeIn': this.tubeCtl = st.control ?? 1; break;
      case 'land': this._land(ev); break;
      case 'floaterIn': this.floatIn = { t: ev.t, phi: ev.phi, setup: this._setupMul(ev.t), fromAir: !!this.airCand, ctl: st.control ?? 1 }; break;
      case 'floaterOut': this._floater(ev); break;
      case 'tubeOut': this._tube(ev); break;
      case 'wipeout': this.dead = true; this.cand.length = 0; this.turns.length = 0; this.cut = null; this.airCand = null; break;
      default:
    }
  }

  /** Uma vez por passo, depois do surfista. Devolve as manobras confirmadas (o array é reaproveitado). */
  step() {
    const st = this.st;
    if (this.dead) return NONE;
    if (st.phase === 'face' || st.phase === 'drop') {
      if (st.u < this.lowU) {
        this.lowU = st.u;
        if (this.assist > 0) { const L = this.lowLog; if (L.length === 0 || L[L.length - 1].u - st.u >= 0.02) L.push({ t: st.t, u: st.u }); }
      }
    }
    if (this.turns.length) {
      for (const e of this.turns) this._turn(e);
      this.turns.length = 0;
    }
    if (this.cand.length === 0) return NONE;
    const out = this.out; out.length = 0;
    let k = 0;
    for (let i = 0; i < this.cand.length; i++) {
      const c = this.cand[i];
      if (c.until !== undefined) {
        // cavada: só vale se preparou uma manobra de verdade (a que veio logo depois dela)
        if (c.ok) out.push(c.trick);
        else if (st.t <= c.until) this.cand[k++] = c;
      } else if (c.at <= st.t) out.push(c.trick); else this.cand[k++] = c;
    }
    this.cand.length = k;
    return out.length ? out : NONE;
  }

  /** Fim da onda em pé: o que estava à espera de confirmação vale. */
  flush() {
    if (this.dead) return NONE;
    if (this.turns.length) { for (const e of this.turns) this._turn(e); this.turns.length = 0; }
    const out = this.out; out.length = 0;
    for (const c of this.cand) if (c.until === undefined || (c.cut && c.ok)) out.push(c.trick);      // cavada que não subiu fica de fora
    this.cand.length = 0;
    return out;
  }

  /** Uma manobra de topo fechou em `u`: a próxima precisa de outra subida a partir daqui. */
  _lowSet(u, t) {
    this.lowU = u;
    if (this.assist > 0) { this.lowLog.length = 0; this.lowLog.push({ t, u }); }
  }

  /**
   * O ponto mais baixo da face desde a última manobra de topo ATÉ o começo da curva (`t0`). Sem assistência é `lowU`, como
   * sempre. Com assistência a curva de topo pode ser medida a partir da horizontal, lá em cima, e o que ela desce não pode
   * contar como a subida que a justifica: sem isto, a continuação da descida depois de uma batida pagava um carve de topo
   * (medido: 0,97 por onda no casual do Intermediário, 2,3 por onda no teste de página).
   */
  _lowAt(t0) {
    if (!(this.assist > 0)) return this.lowU;
    const L = this.lowLog;
    if (L.length === 0) return this.lowU;
    let u = L[0].u;
    for (let i = 1; i < L.length && L[i].t <= t0; i++) u = L[i].u;
    return u;
  }

  _push(trick, hold) {
    // a manobra que saiu de uma cavada confirma a cavada (que entra no placar antes dela)
    if (trick.setup > 1) for (const c of this.cand) if (c.until !== undefined && !c.cut) c.ok = true;
    this.cand.push({ trick, at: trick.t + hold });
    return trick;
  }

  // ───────────────────────────── curvas ─────────────────────────────

  _turn(e) {
    const H = this._H(e.s);
    const pa = e.pathAngle > e.angle ? e.pathAngle : e.angle;      // o quanto a trajetória mudou de direção
    if (e.kind === 'bottom') {
      if (e.uMin < TR.CAVADA_U && e.angle >= TR.CAVADA_ANG && e.gPeak >= TR.CAVADA_G && (e.own ?? 1) >= TR.OWN_CAVADA) {
        const q = 0.45 * smooth(TR.CAVADA_ANG, 110, e.angle) + 0.35 * smooth(TR.CAVADA_G, 2.0, e.gPeak) + 0.2 * smooth(TR.CAVADA_U, 0.08, e.uMin);
        const cv = this._make('cavada', e.t, q, critFromCurl(e.curlDistMin, H), e.s);
        this.cand.push({ trick: cv, at: e.t, until: e.t + TR.SETUP_T + TR.CAVADA_WAIT });      // zigue-zague no pé da onda não é cavada
        this.setup = { t: e.t, q };
      }
      return;
    }
    // de quem é a curva: o que o lábio ou a assistência virou sozinho, com o dedo pedindo outra coisa, não é manobra
    const own = e.own ?? 1;
    if (own < TR.OWN_NONE) { if ((e.kind === 'top' || e.lip) && e.upOut < 0.1) this._lowSet(e.u1, e.t); return; }
    const ownQ = TR.OWN_Q + (1 - TR.OWN_Q) * smooth(TR.OWN_NONE, TR.OWN_FULL, own);
    if (e.kind === 'cutback') { this._cutback(e, H, pa, ownQ); return; }
    // curva de topo: começou subindo (ou pivotou no lábio) e terminou sem subir
    // Com assistência, quem reage devagar deixa a crista começar a virada e só depois comanda a descida: a curva medida
    // começa já na horizontal (não é 'top') e é menor. Vale como curva de topo se aconteceu lá em cima e saiu descendo.
    const eA = this.easyTop;
    const top = (e.kind === 'top' || e.lip || (eA > 0 && e.kind === 'carve' && e.uMax >= TR.EASY_TOP_U && e.upOut < TR.EASY_TOP_OUT)) && e.upOut < 0.1;
    const lowU = this._lowAt(e.t0);               // a subida que conta é a que veio antes da curva
    const climbed = e.uMax - lowU >= TR.CLIMB && e.uMax >= TR.TOP_U;
    if (top) this._lowSet(e.u1, e.t);             // a próxima manobra de topo precisa de outra subida
    if (!top || !climbed) {
      // arco longo no meio da face: carve (não é manobra de topo, mas também exige ter subido)
      if (e.kind !== 'bottom' && pa >= TR.CARVE_ANG && e.duration >= TR.CARVE_T && e.slide < TR.CARVE_SLIDE && e.upOut < 0.1 && e.uMax - lowU >= 0.3 && e.dirOut > 0) {
        const q = 0.5 * smooth(TR.CARVE_ANG, 175, pa) + 0.3 * smooth(1.2, 2.0, e.gPeak) + 0.2 * smooth(0.6, 0.9, e.speedOut / Math.max(1, e.speedIn));
        const tr = this._make('carve', e.t, q * ownQ, critFromCurl(e.curlDistMin, H), e.s);
        tr.setup = this._setupMul(e.t0);
        this._push(tr, TR.HOLD_TURN);
        this._lowSet(e.u1, e.t);
      }
      return;
    }
    const lipEv = this.lip && e.t - this.lip.t <= TR.LIP_WAIT && this.lip.t >= e.t0 - 0.7 ? this.lip : null;
    const easy = this.assist > 0;      // com assistência o nome sai do contexto (parede em pé = batida, ombro = rasgada); sem ela, as regras de sempre
    const crit = critFromCurl(e.curlDistMin, H);
    const sp = e.speedIn / Math.pow(Math.max(0.5, H) / 2, 0.25);
    let id = null, q = 0, c = crit;
    if (e.slideTime >= TR.TAILSLIDE_T && pa >= TR.TAILSLIDE_ANG) {
      id = 'tailslide';
      q = 0.4 * smooth(TR.TAILSLIDE_T, 0.6, e.slideTime) + 0.35 * smooth(TR.TAILSLIDE_ANG, 130, pa) + 0.25 * smooth(6, 10, sp);
      q = 0.25 + 0.75 * q;
    } else if (e.action >= TR.LAYBACK_ACT && e.gPeak >= TR.LAYBACK_G && pa >= TR.LAYBACK_ANG) {
      id = 'layback';
      q = 0.2 + 0.4 * smooth(TR.LAYBACK_ANG, 140, pa) + 0.4 * smooth(TR.LAYBACK_G, 2.6, e.gPeak);
    } else if ((e.lip || lipEv) && pa >= TR.LIP_ANG && (lipEv || (e.upIn >= TR.LIP_UP && (!easy || (e.sigMax ?? 1) >= TR.LIP_SIG)))) {
      // subiu de verdade e bateu no lábio (parede em pé: no ombro mole não há lábio para bater)
      const late = lipEv ? lipEv.late : 0;
      const timing = lipEv ? lipEv.quality : 0.35;
      id = late >= TR.REENTRY_LATE ? 'reentry' : 'batida';
      q = 0.30 * smooth(TR.LIP_ANG, 115, pa) + 0.30 * smooth(0.55, 0.92, e.upIn) + 0.15 * smooth(6, 10.5, sp)
        + 0.25 * (id === 'reentry' ? 0.6 + 0.4 * late : timing);
      if (lipEv && lipEv.phi > 0) c = Math.max(c, lerp(1.2, 1.35, smooth(0, 0.3, lipEv.phi)));
      this.lip = null;
    } else if (e.lip && pa >= TR.SNAP_LIP_ANG && e.duration <= TR.SNAP_LIP_T) {
      // encostou no lábio numa subida rasa e virou rápido: é um snap pequeno (a primeira manobra é fácil)
      id = 'snap';
      q = 0.5 * smooth(TR.SNAP_LIP_ANG, 115, pa) + 0.3 * smooth(TR.SNAP_RATE, 6, e.peakRate) + 0.2 * smooth(6, 10, sp);
    } else if (e.duration <= TR.SNAP_T && pa >= TR.SNAP_ANG && e.peakRate >= TR.SNAP_RATE) {
      id = 'snap';
      q = 0.5 * smooth(TR.SNAP_ANG, 120, pa) + 0.3 * smooth(TR.SNAP_RATE, 6, e.peakRate) + 0.2 * smooth(6, 10, sp);
    } else if (pa >= (easy && e.uMax >= 0.95 ? TR.RASGADA_TOP_ANG : TR.RASGADA_ANG) && e.gPeak >= TR.RASGADA_G && e.uMax >= TR.RASGADA_U) {
      id = 'rasgada';
      q = 0.45 * smooth(easy ? TR.RASGADA_TOP_ANG : TR.RASGADA_ANG, 150, pa) + 0.35 * smooth(TR.RASGADA_G, 2.2, e.gPeak) + 0.2 * smooth(0.55, 0.9, e.speedOut / Math.max(1, e.speedIn));
      q = 0.15 + 0.85 * q;
    } else if (pa >= TR.CARVE_ANG && e.duration >= TR.CARVE_T && e.slide < TR.CARVE_SLIDE) {
      id = 'carve';
      q = 0.5 * smooth(TR.CARVE_ANG, 175, pa) + 0.3 * smooth(1.2, 2.0, e.gPeak) + 0.2 * smooth(0.6, 0.9, e.speedOut / Math.max(1, e.speedIn));
    } else if (pa >= TR.TOPTURN_ANG - TR.EASY_TOP_ANG * eA && e.duration >= TR.TOPTURN_T && e.gPeak >= TR.TOPTURN_G && sp >= TR.TOPTURN_V && (e.jitter ?? 0) < TR.TOPTURN_JIT) {
      // face cheia, sem lábio para bater: a troca de direção de verdade no terço de cima, com velocidade, é um carve de topo
      // (já passou por `climbed`: subiu ≥ CLIMB da face e chegou ao terço de cima; e o dedo não pode estar tremendo:
      //  curva que a onda fez sozinha debaixo de um zigue-zague nervoso não é manobra)
      id = 'carve';
      q = (pa >= TR.TOPTURN_ANG ? 0.2 : 0.1) + 0.8 * (0.4 * smooth(TR.TOPTURN_ANG, 110, pa) + 0.3 * smooth(TR.TOPTURN_G, 2.4, e.gPeak) + 0.3 * smooth(TR.TOPTURN_V, 9, sp));
    }
    if (!id) return;
    const tr = this._make(id, e.t, q * ownQ, c, e.s);
    tr.setup = this._setupMul(e.t0);
    this._push(tr, TR.HOLD_TURN);
  }

  _cutback(e, H, pa, ownQ = 1) {
    const back = e.dirIn > 0 && e.dirOut < 0;     // vinha para o ombro e voltou para o curl
    if (back) {
      this.cut = null;
      if (pa < TR.CUT_ANG || e.curlDist0 < TR.CUT_FROM * Math.sqrt(H / 2)) return;
      const q = 0.4 * smooth(TR.CUT_ANG, 172, pa) + 0.3 * smooth(1.2, 2.0, e.gPeak) + 0.3 * smooth(0.5, 0.95, e.speedOut / Math.max(1, e.speedIn));
      // sai do ombro por definição: a criticidade é o quanto ele volta para perto da espuma
      const crit = lerp(1.25, 0.85, smooth(2, 12, e.curlDistMin));
      const tr = this._make('cutback', e.t, (0.15 + 0.85 * q) * ownQ, crit, e.s);
      tr.setup = this._setupMul(e.t0);
      // com assistência a espuma devolve para a linha quem aponta para trás: o cutback só vale quando a volta é do jogador
      if (this.assist > 0) {
        if (tr.setup > 1) for (const c of this.cand) if (c.until !== undefined && !c.cut) c.ok = true;
        this.cand.push({ trick: tr, at: e.t, until: e.t + TR.CUT_WAIT, cut: true });
      } else this._push(tr, TR.HOLD_TURN);
      this.cut = { t: e.t, trick: tr };
      this.lowU = e.u1;
      return;
    }
    // a volta à linha: se veio logo depois do cutback e rebateu na espuma, o conjunto é um roundhouse
    const cut = this.cut; this.cut = null;
    this.lowU = e.u1;
    if (cut && this.assist > 0) {
      // a volta à linha confirma o cutback se foi comandada (o dedo pediu a volta antes de a curva ir pela metade)
      const i = this.cand.findIndex((c) => c.trick === cut.trick);
      if (i >= 0) {
        if (e.dirIn < 0 && e.dirOut > 0 && (e.own ?? 1) >= TR.OWN_RETURN) this.cand[i].ok = true;
        else { this.cand.splice(i, 1); return; }
      }
    }
    if (!cut || e.t - cut.t > TR.ROUND_T || !(e.dirIn < 0 && e.dirOut > 0)) return;
    if (!(e.foam || e.curlDistMin <= TR.ROUND_FOAM)) return;
    const reb = 0.4 * smooth(100, 170, pa) + 0.3 * smooth(1.4, 2.6, e.gPeak) + 0.3 * smooth(TR.ROUND_FOAM + 1.5, -0.5, e.curlDistMin);
    const q = 0.55 * cut.trick.quality + 0.45 * (0.2 + 0.8 * reb);
    const tr = this._make('roundhouse', e.t, q, Math.max(cut.trick.crit, critFromCurl(Math.max(0, e.curlDistMin), H)), e.s);
    tr.setup = cut.trick.setup;
    tr.replaces = cut.trick;                      // o placar troca o cutback pelo roundhouse
    this._push(tr, TR.HOLD_TURN);
  }

  // ───────────────────────────── ar, lábio, tubo ─────────────────────────────

  _land(ev) {
    const air = this.air; this.air = null;
    this.lowU = this.st.u;
    if (!(ev.quality > 0) || ev.zone === 'back' || ev.airTime < TR.AIR_T || ev.airHeight < TR.AIR_H) return;
    const H = this._H(ev.s);
    const spin = Math.abs(ev.spin || 0);
    let id = 'aereo';
    if ((ev.flips || 0) >= 1) id = 'backflip';
    else if (spin >= 660) id = 'aereo-720';
    else if (spin >= 480) id = 'aereo-540';
    else if (spin >= 300) id = 'aereo-360';
    else if (spin >= 150) id = 'air-reverse';
    // qualidade: limpeza do pouso × tamanho do voo
    const amp = smooth(0.35, 1.4, ev.airHeight / Math.sqrt(H / 2));
    const q = ev.quality * (0.5 + 0.5 * amp);
    let crit = air ? critFromCurl(air.cd, H) : 1;
    if (air && (air.section === 'fechada' || air.closeIn < 0.6)) crit = Math.max(crit, 1.25);   // voou por cima da seção que fechava
    // backflip: a volta mais rápida é a mais arriscada (janela de pouso menor) e vale mais
    if (id === 'backflip' && ev.flipFast > 0) crit = Math.max(crit, lerp(1, 1.35, ev.flipFast));
    const grab = !!ev.grab && (ev.grabTime || 0) >= TR.GRAB_T;
    const tr = this._make(id, ev.t, q, crit, ev.s, { spin: Math.round(spin), time: ev.airTime, height: ev.airHeight });
    tr.setup = air ? air.setup : 1;
    if (air && air.ctl < tr.ctl) tr.ctl = air.ctl;             // a aproximação conta: vale o controle de quando decolou, se era menor
    if (grab) { tr.id = id + '-grab'; tr.name += ' com grab'; tr.base *= TR.GRAB_MUL; tr.diff *= TR.GRAB_MUL; tr.grab = true; }
    if (ev.zone === 'lip') { this.airCand = tr; return; }      // pousou em cima do lábio: vale se descer do floater
    this._push(tr, TR.HOLD_AIR);
  }

  _floater(ev) {
    const fi = this.floatIn; this.floatIn = null;
    this.lowU = this.st.u;
    const airTr = this.airCand; this.airCand = null;
    if (!ev.clean) return;
    if (airTr) {
      // aéreo que terminou em floater: é uma manobra só (a do ar), com a qualidade da descida
      airTr.quality = clamp(airTr.quality * (0.6 + 0.4 * (ev.quality || 0)), 0, 1); airTr.t = ev.t;
      this._push(airTr, TR.HOLD_FLOAT);
      return;
    }
    if (ev.time < TR.FLOAT_T || ev.dist < TR.FLOAT_DIST) return;
    const H = this._H(this.st.s);
    const q = (ev.quality || 0) * (0.65 + 0.35 * smooth(3, 11, ev.dist));
    const crit = 1.1 + 0.25 * smooth(0.1, 0.6, fi ? fi.phi : 0.3);
    const tr = this._make('floater', ev.t, q, crit, this.st.s, { time: ev.time, dist: ev.dist });
    tr.base = TRICKS.floater.base * (0.75 + 0.5 * smooth(3, 12, ev.dist));      // cresce com a distância percorrida
    tr.diff = tr.base;
    tr.setup = fi ? fi.setup : 1;
    if (fi && fi.ctl < tr.ctl) tr.ctl = fi.ctl;                // idem: quem subiu na espuma sem estar pilotando não leva o floater cheio
    this._push(tr, TR.HOLD_FLOAT);
  }

  _tube(ev) {
    this.lowU = this.st.u;
    // só paga na saída limpa, acima do piso de tempo, e na medida em que o jogador estava guiando lá dentro
    if (!ev.clean || ev.time < TR.TUBE_MIN) return;
    const active = smooth(TR.TUBE_ACTIVE, 0.6, ev.active ?? 1);
    if (active <= 0) return;
    const H = this._H(ev.s ?? this.st.s);
    const deep = ev.depthAvg >= TR.TUBE_DEEP;
    const id = deep ? 'tubo-profundo' : 'tubo';
    const q = 0.35 + 0.35 * smooth(TR.TUBE_MIN, 4.0, ev.time) + 0.30 * smooth(0.35, 0.75, ev.depthAvg);
    const crit = 1.0 + 0.35 * smooth(0.4, 0.8, ev.depthMax);
    const tr = this._make(id, ev.t, q, crit, ev.s ?? this.st.s, { time: ev.time, depth: ev.depthAvg });
    tr.key = 'tubo';                              // raso e profundo repetem juntos
    tr.base = (TRICKS.tubo.base + TR.TUBE_PER_S * (ev.time - TR.TUBE_MIN)) * (deep ? TR.TUBE_DEEP_MUL : 1) * active;
    // para os juízes o tempo de tubo pesa menos do que no placar arcade (senão um tubo longo sozinho já é nota 9)
    tr.diff = (TRICKS.tubo.diff + TR.TUBE_DIFF_PER_S * (ev.time - TR.TUBE_MIN)) * (deep ? TR.TUBE_DEEP_MUL : 1) * active;
    if (this.tubeCtl < tr.ctl) tr.ctl = this.tubeCtl;          // idem para a entrada no tubo
    this.tubeCtl = 1;
    this._push(tr, TR.HOLD_TUBE);
  }
}
