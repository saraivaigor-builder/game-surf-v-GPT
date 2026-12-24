// MARÉ ALTA — pontuação: combo do arcade e nota dos juízes. Contrato: docs/MANOBRAS-E-PONTUACAO.md.
// Os dois placares correm sempre, juntos; quem escolhe qual mostrar é o modo de jogo.
// Determinístico: o único sorteio é o ruído dos juízes, semeado pela semente da onda.

import { RNG, hashSeed } from '../core/rng.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Números da pontuação (afináveis). */
export const SC = {
  // arcade
  Q_MIN: 0.35, Q_EXP: 1.3,
  T_MIN: 0.75, T_MAX: 1.45,
  REPEAT: [1, 0.7, 0.45, 0.25, 0.1],
  // Onda de escola (rodada 4): com assistência, a CURVA repetida (cavada, carve, rasgada, snap, batida) tem piso —
  // quem só sabe uma curva e a repete a onda inteira não fica a zero. Piso = 0,1 + (REPEAT_EASY − 0,1) × s, com
  // s = suave(REPEAT_A0, 1, assistência): 0,40 no Iniciante, 0,16 no Intermediário, 0,10 (a tabela) do Avançado para baixo.
  // Aéreo, tubo, floater e cutback seguem a tabela em todos os níveis: repetir o golpe grande continua desabando.
  REPEAT_EASY: 0.4, REPEAT_A0: 0.5, REPEAT_TURNS: new Set(['cavada', 'carve', 'rasgada', 'snap', 'batida']),
  COMBO_WINDOW: 3.4, MULT_STEP: 0.5, MULT_MAX: 5,
  SOLO_WINDOW: 1.6,           // uma cavada sozinha espera este tempo pela manobra seguinte
  DIRTY_Q: 0.35,              // abaixo disto a manobra é "Suja": paga, mas não sobe o combo
  KICKOUT_BONUS: 0.10,
  SAVE_ASSIST: 0.9, SAVE_FRAC: 0.5,   // Iniciante: a queda salva metade do combo aberto
  SAVE_ASSIST_MID: 0.6, SAVE_FRAC_MID: 0.25,   // Intermediário: salva um quarto (uma queda não zera 30 s de onda)
  // controle (rodada 4): manobra feita com a assistência guiando ou com o dedo tremendo paga só uma fração,
  // nos pontos e para os juízes; abaixo de CTL_DIRTY é "Suja" (não sobe o combo nem conta como variedade)
  CTL_MIN: 0.08, CTL_DIRTY: 0.4,
  // juízes
  NOTA_K: 1700,
  NOTA_W: [1, 0.7, 0.45, 0.25],
  NOTA_REP: [1, 0.6, 0.4, 0.3],   // a mesma manobra de novo pesa menos entre as "maiores"
  VARIETY: [0, 0, 0.08, 0.16, 0.22], VARIETY_Q: 0.5,
  LINK: [0, 0, 0.05, 0.10, 0.14],
  VFF_MIN: -0.10, VFF_MAX: 0.12,
  NOTA_CAP: [0, 5.5, 7.0],     // teto da nota com 0, 1 e 2 manobras: nota alta pede onda surfada, não um golpe só
  // Comando da onda inteira (rodada 4): os juízes viram a onda toda. A nota é multiplicada por
  // CMD_MIN..1 conforme o controle médio (state.control) do tempo na face vai de CMD0 a CMD1.
  // Quem pilota fica em 0,9–1,0 (fator 1); dedo sem rumo com uma manobra de sorte fica em 0,1–0,6.
  CMD_MIN: 0.2, CMD0: 0.45, CMD1: 0.8,
  WIPE_MUL: 0.9,
  JUDGE_NOISE: 0.35,
};

const qFactor = (q) => SC.Q_MIN + (1 - SC.Q_MIN) * Math.pow(clamp(q, 0, 1), SC.Q_EXP);
const round10 = (x) => Math.max(10, Math.round(x / 10) * 10);

export class Scoring {
  /**
   * @param {object} o
   * @param {number} o.seed    semente da onda (o ruído dos juízes deriva dela)
   * @param {number} o.assist  0..1
   * @param {number} o.c       celeridade da onda (m/s), para a medida de velocidade
   * @param {(ev: object) => void} o.emit
   */
  constructor(o) {
    this.seed = o.seed >>> 0; this.assist = o.assist ?? 0.5; this.c = o.c || 5; this.emit = o.emit;
    /** Placar no formato do contrato (§7). O objeto é sempre o mesmo. */
    this.score = { points: 0, pending: 0, mult: 1, chain: 0, comboTime: 0, nota: 0, judges: null, tricks: [] };
    this.rep = new Map();        // chave de repetição → quantas vezes já saiu nesta onda
    this.fams = new Set();       // famílias do combo aberto
    this.left = 0;               // segundos de janela que restam
    this.win = SC.COMBO_WINDOW;  // tamanho da janela em curso
    this.open = [];              // manobras do combo aberto (referências das entradas de score.tricks)
    this.entryOf = new Map();    // manobra do reconhecedor → entrada no placar (para o roundhouse trocar o cutback)
    this.maxLink = 0;            // maior combo fechado
    this.bestCombo = 0;
    // velocidade, força e fluidez
    this.tRide = 0; this.tWork = 0; this.spSum = 0; this.spN = 0; this.gSum = 0; this.gN = 0;
    this.inTurn = 0;
    this.ctlSum = 0; this.ctlN = 0;   // controle médio da onda (só com assistência; sem ela é sempre 1)
    this.wiped = false; this.done = false;
    this._tick = 0;
  }

  /** Uma manobra reconhecida entra no placar. `tr` vem do TrickRecognizer. */
  add(tr, t) {
    if (this.done) return;
    const S = this.score;
    // o roundhouse troca o cutback que vinha antes dele: sai um, entra o outro, e o evento leva só a diferença
    let prior = 0, had = false;
    if (tr.replaces) {
      const old = this.entryOf.get(tr.replaces);
      if (old) {
        prior = old.points;
        let i = S.tricks.indexOf(old); if (i >= 0) S.tricks.splice(i, 1);
        i = this.open.indexOf(old);
        if (i >= 0) {
          this.open.splice(i, 1); had = true;
          S.pending -= old.points;
          if (old.counted) S.chain -= 1;
          const k = this.rep.get(old.key) || 0; if (k > 0) this.rep.set(old.key, k - 1);
        }
      }
    }
    const n = this.rep.get(tr.key) || 0;
    this.rep.set(tr.key, n + 1);
    let R = SC.REPEAT[n < SC.REPEAT.length ? n : SC.REPEAT.length - 1];
    if (this.assist > SC.REPEAT_A0 && SC.REPEAT_TURNS.has(tr.key)) {
      const last = SC.REPEAT[SC.REPEAT.length - 1], floor = last + (SC.REPEAT_EASY - last) * smooth(SC.REPEAT_A0, 1, this.assist);
      if (R < floor) R = Math.round(floor * 100) / 100;
    }
    const Q = qFactor(tr.quality);
    const T = clamp(Math.sqrt(tr.H / 2), SC.T_MIN, SC.T_MAX);
    const ctl = tr.ctl ?? 1, C = SC.CTL_MIN + (1 - SC.CTL_MIN) * ctl;
    let points = round10(tr.base * Q * T * tr.crit * R * (tr.setup || 1) * C);
    if (prior) points = Math.max(points, prior + 10);
    const dirty = tr.quality < SC.DIRTY_Q || ctl < SC.CTL_DIRTY;
    const counted = !tr.solo && !dirty;
    const entry = {
      id: tr.id, name: tr.name, family: tr.family, t: tr.t, points, quality: tr.quality, crit: tr.crit, repeat: R, count: n + 1,
      key: tr.key, value: tr.diff * Q * tr.crit * C, Q, solo: tr.solo, dirty, counted, control: ctl,
    };
    if (tr.spin != null) entry.spin = tr.spin;
    if (tr.time != null) entry.time = tr.time;
    if (tr.grab) entry.grab = true;
    S.tricks.push(entry);
    this.open.push(entry);
    this.entryOf.set(tr, entry);
    // se o cutback já tinha fechado num combo, os pontos dele ficam e o roundhouse entra pela diferença
    const gain = prior ? points - prior : points;
    S.pending += had ? points : gain;
    if (tr.solo) {
      // a cavada prepara: soma ao combo aberto, mas não conta como manobra nem renova a janela
      if (S.chain === 0 && this.left < SC.SOLO_WINDOW) { this.left = SC.SOLO_WINDOW; this.win = SC.COMBO_WINDOW; }
    } else {
      if (counted) { S.chain += 1; this.fams.add(tr.family); }
      S.mult = Math.min(SC.MULT_MAX, 1 + SC.MULT_STEP * Math.max(0, this.fams.size - 1));
      this.left = SC.COMBO_WINDOW; this.win = SC.COMBO_WINDOW;
    }
    S.comboTime = clamp(this.left / this.win, 0, 1);
    const ev = { type: 'trick', t, id: tr.id, name: tr.name, family: tr.family, points: gain, quality: tr.quality, crit: tr.crit, repeat: R, count: n + 1 };
    if (tr.spin != null) ev.spin = tr.spin;
    if (tr.time != null) ev.time = tr.time;
    if (tr.grab) ev.grab = true;
    if (prior) { ev.replaces = tr.replaces.id; ev.total = points; }
    if (dirty) ev.dirty = true;
    if (ctl < 1) ev.control = ctl;
    this.emit(ev);
    this._nota();
  }

  /** Eventos do surfista que interessam à nota (velocidade, força e fluidez) e ao combo. */
  onEvent(ev) {
    switch (ev.type) {
      case 'turnEnd': this.gSum += ev.gPeak; this.gN++; this.tWork += ev.duration; break;
      case 'land': if (ev.quality > 0) this.tWork += ev.airTime; break;
      case 'tubeOut': if (ev.clean) this.tWork += ev.time * (ev.active ?? 1); break;
      case 'floaterOut': if (ev.clean) this.tWork += ev.time; break;
      default:
    }
  }

  /** Uma vez por passo: relógio do combo e estimativa corrente da nota. */
  step(st, dt) {
    if (this.done) return;
    const S = this.score;
    if (st.phase !== 'wipeout' && st.phase !== 'out') {
      this.tRide += dt;
      if (st.phase === 'face' || st.phase === 'drop') { this.spSum += st.speed; this.spN++; }
      if (st.phase === 'face' && st.control < 1) this.ctlSum += 1 - st.control;
      if (st.phase === 'face') this.ctlN++;
    }
    if (this.left > 0) {
      // no ar, no tubo e no floater o relógio para: a manobra em curso não derruba o combo
      const frozen = st.phase === 'air' || st.phase === 'floater' || st.covered;
      if (!frozen) {
        this.left -= dt;
        if (this.left <= 0) this._bank(st.t);
      }
      S.comboTime = this.left > 0 ? clamp(this.left / this.win, 0, 1) : 0;
    }
    if (++this._tick >= 30) { this._tick = 0; if (S.tricks.length) this._nota(); }
  }

  _bank(t) {
    const S = this.score;
    this.left = 0; S.comboTime = 0;
    if (S.pending <= 0) { this._clear(); return; }
    const gain = Math.round(S.pending * S.mult);
    S.points += gain;
    // combo = pelo menos uma manobra que conta; cavadas e manobras sujas sozinhas fecham sem anúncio
    if (S.chain > 0) {
      if (S.chain > this.maxLink) this.maxLink = S.chain;
      this.emit({ type: 'combo', t, banked: true, points: gain, mult: S.mult, count: S.chain });
    }
    this._clear();
    this._nota();
  }

  _clear() {
    const S = this.score;
    S.pending = 0; S.mult = 1; S.chain = 0; S.comboTime = 0;
    this.fams.clear(); this.open.length = 0; this.left = 0;
  }

  /** Queda: o combo aberto se perde (o Iniciante salva metade, o Intermediário um quarto). O que já fechou fica. */
  wipeout(t) {
    if (this.done) return;
    const S = this.score;
    this.wiped = true;
    if (S.pending > 0) {
      const open = Math.round(S.pending * S.mult);
      const frac = this.assist >= SC.SAVE_ASSIST ? SC.SAVE_FRAC : this.assist >= SC.SAVE_ASSIST_MID ? SC.SAVE_FRAC_MID : 0;
      const saved = Math.round(open * frac);
      S.points += saved;
      if (S.chain > 0) {
        const ev = { type: 'combo', t, banked: false, points: open - saved, mult: S.mult, count: S.chain };
        if (saved) ev.saved = saved;
        this.emit(ev);
      }
    }
    this._clear();
  }

  /** Fim da onda: fecha o que estiver aberto (se terminou em pé), dá o bônus de saída e chama os juízes. */
  finish(t, reason, cleanKickout) {
    if (this.done) return;
    const S = this.score;
    if (reason === 'wipeout' || this.wiped) this.wiped = true;
    else if (this.left > 0 || S.pending > 0) this._bank(t);
    if (reason === 'kickout' && cleanKickout && S.points > 0) {
      const bonus = Math.round(S.points * SC.KICKOUT_BONUS);
      S.points += bonus;
      this.emit({ type: 'bonus', t, kind: 'kickout', points: bonus, text: 'Saída no controle' });
    }
    this._clear();
    this.done = true;
    const nota = this._nota(true);
    // cinco juízes: nota + ruído semeado, arredondado a 0,1; caem a maior e a menor
    const rng = new RNG(hashSeed(`juizes|${this.seed}`));
    const judges = [];
    for (let i = 0; i < 5; i++) judges.push(clamp(Math.round((nota + (rng.next() * 2 - 1) * SC.JUDGE_NOISE) * 10) / 10, 0, this.cap ?? 10));
    const sorted = [...judges].sort((a, b) => a - b);
    S.judges = judges;
    S.nota = Math.round(((sorted[1] + sorted[2] + sorted[3]) / 3) * 100) / 100;
  }

  /** Nota corrente (sem ruído). Com `final`, aplica o desconto de onda terminada em queda. */
  _nota(final) {
    const S = this.score, list = S.tricks;
    if (list.length === 0) { S.nota = 0; return 0; }
    // valor de cada manobra; a repetição do mesmo tipo pesa menos (a melhor de cada tipo vale cheia)
    const vals = [];
    const byKey = this._byKey || (this._byKey = new Map());
    byKey.clear();
    for (const e of list) { let a = byKey.get(e.key); if (!a) { a = []; byKey.set(e.key, a); } a.push(e.value); }
    for (const a of byKey.values()) {
      a.sort((x, y) => y - x);
      for (let i = 0; i < a.length; i++) vals.push(a[i] * SC.NOTA_REP[i < SC.NOTA_REP.length ? i : SC.NOTA_REP.length - 1]);
    }
    vals.sort((x, y) => y - x);
    let major = 0;
    for (let i = 0; i < SC.NOTA_W.length && i < vals.length; i++) major += vals[i] * SC.NOTA_W[i];
    // variedade: famílias distintas entre as manobras feitas com qualidade (a cavada é preparação, não conta)
    const fams = this._fams || (this._fams = new Set());
    fams.clear();
    for (const e of list) if (!e.solo && e.Q >= SC.VARIETY_Q && e.control >= SC.CTL_DIRTY) fams.add(e.family);
    const variety = SC.VARIETY[Math.min(fams.size, SC.VARIETY.length - 1)];
    const link = SC.LINK[Math.min(this.maxLink, SC.LINK.length - 1)];
    // velocidade, força e fluidez
    const speed = smooth(1.1, 1.6, this.spN ? this.spSum / this.spN / this.c : 0);
    const power = smooth(1.2, 2.0, this.gN ? this.gSum / this.gN : 0);
    const flow = smooth(0.12, 0.45, this.tRide > 0 ? this.tWork / this.tRide : 0);
    const vff = SC.VFF_MIN + (SC.VFF_MAX - SC.VFF_MIN) * (0.4 * speed + 0.3 * power + 0.3 * flow);
    let raw = major * (1 + variety + link + vff);
    if (final && this.wiped) raw *= SC.WIPE_MUL;
    const cap = this.cap = list.length < SC.NOTA_CAP.length ? SC.NOTA_CAP[list.length] : 10;
    // comando da onda inteira: quem passou a onda sem pilotar não leva nota de quem pilotou
    const command = this.ctlSum > 0 ? 1 - this.ctlSum / this.ctlN : 1;
    const W = command < SC.CMD1 ? SC.CMD_MIN + (1 - SC.CMD_MIN) * smooth(SC.CMD0, SC.CMD1, command) : 1;
    const nota = clamp(10 * (1 - Math.exp(-raw / SC.NOTA_K)), 0, cap) * W;
    S.nota = Math.round(nota * 100) / 100;
    this.raw = raw; this.parts = { major, variety, link, vff, command };
    return nota;
  }
}
