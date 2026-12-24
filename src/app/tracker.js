// Acompanha uma onda pelos eventos da simulação e monta o resultado que a interface mostra.
// Não decide pontuação: só organiza o que a simulação pontuou.

const KMH = 3.6;

// `time`: a onda chegou ao teto de 30 s com o surfista em pé (física, RIDE_MAX). É o melhor fim que existe.
const END_TEXT = {
  kickout: 'Saiu por cima, no controle', closed: 'A onda fechou', behind: 'A espuma te deixou para trás',
  shoulder: 'Saiu pelo ombro', beach: 'Foi até a areia', flat: 'Ficou sem onda', wipeout: 'Caiu', time: 'Onda completa: surfou até o fim',
  foam: 'A espuma te alcançou',
};
/** Texto do fim da onda para o motivo dado pela simulação (`end.reason`). */
export function endText(reason) { return END_TEXT[reason] || 'Onda completa'; }

export const NOTA_LABELS = [[8, 'Excelente'], [6.5, 'Muito bom'], [5, 'Bom'], [2, 'Regular'], [0, 'Fraco']];
export function notaLabel(n) { for (const [min, label] of NOTA_LABELS) if (n >= min) return label; return 'Fraco'; }

export function qualityLabel(q) { return q >= 0.9 ? 'Perfeita' : q >= 0.65 ? 'Limpa' : q >= 0.4 ? 'No limite' : 'Suja'; }

export class WaveTracker {
  constructor() { this.reset(); }

  reset() {
    this.tricks = new Map();        // nome → { name, points, quality, count }
    this.order = [];                // nomes na ordem em que saíram (para o replay e a lista de melhores ondas)
    this.bestCombo = null;
    this.tubeTime = 0; this.tubeClean = 0; this.tubeIn = -1;
    this.maxSpeed = 0; this.airMax = 0; this.maxSpin = 0;
    this.wipeout = null; this.endReason = null;
    this.bestMoment = { t: 0, points: 0 };
    this.duration = 0;
  }

  /** Chamado a cada passo com o estado do surfista. */
  sample(state) {
    if (state.speed > this.maxSpeed) this.maxSpeed = state.speed;
    if (state.phase === 'air' && state.airHeight > this.airMax) this.airMax = state.airHeight;
    this.duration = state.t;
  }

  /** Chamado para cada evento da simulação. */
  onEvent(ev) {
    switch (ev.type) {
      case 'trick': {
        const name = ev.name || ev.id;
        const t = this.tricks.get(name);
        const q = ev.quality ?? 1;
        if (t) { t.points += ev.points || 0; t.count++; if (q > t.quality) t.quality = q; }
        else this.tricks.set(name, { name, points: ev.points || 0, quality: q, count: 1 });
        this.order.push(name);
        if ((ev.points || 0) >= this.bestMoment.points) this.bestMoment = { t: ev.t, points: ev.points || 0 };
        if (ev.spin != null && Math.abs(ev.spin) > this.maxSpin) this.maxSpin = Math.abs(ev.spin);
        break;
      }
      case 'combo':
        if (ev.banked !== false && (!this.bestCombo || (ev.points || 0) > this.bestCombo.points)) {
          this.bestCombo = { points: ev.points || 0, mult: ev.mult || 1, count: ev.count || 0 };
        }
        break;
      case 'tubeIn': this.tubeIn = ev.t; break;
      case 'tubeOut': {
        const time = ev.time ?? (this.tubeIn >= 0 ? ev.t - this.tubeIn : 0);
        this.tubeTime += time;
        if (ev.clean && time > this.tubeClean) this.tubeClean = time;
        this.tubeIn = -1;
        break;
      }
      case 'land':
        if (ev.spin != null && (ev.quality ?? 1) > 0 && Math.abs(ev.spin) > this.maxSpin) this.maxSpin = Math.abs(ev.spin);
        break;
      case 'wipeout': this.wipeout = ev.cause || 'queda'; break;
      case 'end': this.endReason = ev.reason || 'fim'; break;
      default:
    }
  }

  /**
   * Resultado da onda no formato do contrato de interface (WaveResult), mais os campos que os modos usam.
   * @param {object} score placar da simulação
   */
  result(score, extra = {}) {
    const tricks = [...this.tricks.values()].sort((a, b) => b.points - a.points);
    const nota = score.nota != null ? Math.round(score.nota * 100) / 100 : null;
    return {
      points: Math.round(score.points || 0),
      nota, judges: score.judges || null, label: nota != null ? notaLabel(nota) : null,
      tricks: tricks.map((t) => ({ name: t.name, points: Math.round(t.points), quality: t.quality, count: t.count })),
      order: this.order.slice(0, 12),
      bestCombo: this.bestCombo,
      tubeTime: Math.round(this.tubeTime * 10) / 10, tubeClean: Math.round(this.tubeClean * 10) / 10,
      maxSpeed: Math.round(this.maxSpeed * KMH), airMax: Math.round(this.airMax * 10) / 10, maxSpin: Math.round(this.maxSpin),
      duration: Math.round(this.duration * 10) / 10,
      wipeout: this.wipeout,
      endReason: this.wipeout ? wipeoutText(this.wipeout) : endText(this.endReason),
      endCode: this.wipeout ? 'wipeout' : this.endReason || null,
      bestMomentT: this.bestMoment.t,
      newRecord: false,
      ...extra,
    };
  }
}

const WIPEOUT_TEXT = {
  landing: 'Pouso torto', nose: 'Enterrou o bico', lip: 'O lábio te acertou', tube: 'O tubo fechou em você',
  foam: 'A espuma te derrubou', balance: 'Perdeu o equilíbrio', rail: 'A borda escapou', roof: 'Bateu no teto do tubo',
  closeout: 'A onda fechou em cima', slow: 'Ficou sem velocidade', flat: 'Afundou no flat', slide: 'A rabeta escapou demais',
  gforce: 'As pernas não seguraram', pitch: 'O lábio te arremessou', foamball: 'A bola de espuma te engoliu',
};
export function wipeoutText(cause) { return WIPEOUT_TEXT[cause] || 'Caiu'; }
