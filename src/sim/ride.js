// MARÉ ALTA — uma onda surfada: junta a onda, o surfista e a fila de eventos.
// Contrato em docs/ARQUITETURA.md §7. Puro e determinístico: mesma semente + mesmos Intents = mesmo resultado.

import { Wave } from './wave.js';
import { Surfer } from './surfer.js';
import { DT, K } from './constants.js';
import { TrickRecognizer } from './tricks.js';
import { Scoring } from './scoring.js';

export { DT };

const NEUTRAL = Object.freeze({ steerX: 0, steerY: 0, action: false });
const NO_EVENTS = Object.freeze([]);

export class Ride {
  /**
   * @param {object} o
   * @param {object} o.wave      especificação da onda (makeWaveSpec) ou uma instância de Wave
   * @param {number} [o.seed]    semente da turbulência (padrão: a da onda)
   * @param {number} [o.side]    −1 direita, +1 esquerda (só espelhamento do render e frontside/backside)
   * @param {object} [o.board]   multiplicadores em torno de 1: {speed, turn, air, stability, grip}
   * @param {object} [o.surfer]  idem, mais {stance: 'regular'|'goofy'}
   * @param {'arcade'|'competitivo'} [o.rules]
   * @param {number} [o.assist]  0..1
   * @param {number} [o.startTime] instante da onda em que o surfista fica de pé (padrão K.SPAWN_T)
   * @param {object} [o.K]       constantes alternativas (afinação)
   */
  constructor(o) {
    this.wave = elastic(o.wave instanceof Wave ? o.wave : new Wave(o.wave));
    this.seed = (o.seed ?? this.wave.spec.seed ?? 1) >>> 0;
    this.side = o.side ?? 1;
    this.rules = o.rules ?? 'arcade';
    this.assist = Math.min(1, Math.max(0, o.assist ?? 0.5));
    this.board = o.board || null;
    this.surferDef = o.surfer || null;
    this._events = [];
    this.stats = {
      time: 0, dist: 0, distLine: 0, maxSpeed: 0, speedSum: 0, speedN: 0,
      airs: 0, airTime: 0, maxAir: 0, tubes: 0, tubeTime: 0, floaters: 0, turns: 0, pumps: 0, lipHits: 0,
      wipeout: null, end: null,
    };
    this.done = false;
    this.steps = 0;
    this.surfer = new Surfer(this.wave, {
      seed: this.seed, side: this.side, stance: o.surfer?.stance ?? 'regular',
      board: o.board, surfer: o.surfer, assist: this.assist, startTime: o.startTime, K: o.K || K,
      emit: (ev) => this._onEvent(ev),
    });
    /** @type {ReturnType<typeof import('./surfer.js').makeSurferState>} */
    this.state = this.surfer.state;
    this._s0 = this.state.s;
    // Manobras e placar (docs/MANOBRAS-E-PONTUACAO.md): o reconhecedor lê os eventos e o estado; o placar soma.
    this.tricks = new TrickRecognizer(this.wave.base, this.state, this.assist);
    this.scoring = new Scoring({ seed: this.seed, assist: this.assist, c: this.wave.c, emit: (ev) => this._events.push(ev) });
    /** Placar no formato do contrato: { points, pending, mult, chain, comboTime, nota, judges, tricks }. */
    this.score = this.scoring.score;
    this._wiped = false; this._end = null; this._endEv = null; this._airExit = false;
  }

  /** Avança exatamente DT. */
  step(intent) {
    if (this.done) return;
    this.surfer.step(intent || NEUTRAL);
    const st = this.state, S = this.stats;
    this.steps++;
    S.time += DT;
    if (st.phase !== 'wipeout' && st.phase !== 'out') {
      S.dist += st.speed * DT;
      S.speedSum += st.speed; S.speedN++;
      if (st.speed > S.maxSpeed) S.maxSpeed = st.speed;
      S.distLine = st.s - this._s0;
    }
    // manobras confirmadas neste passo → placar (eventos `trick` e `combo` saem na mesma fila)
    const sc = this.scoring, rec = this.tricks;
    if (this._wiped) { this._wiped = false; sc.wipeout(st.t); }
    const found = rec.step();
    for (let i = 0; i < found.length; i++) sc.add(found[i], st.t);
    sc.step(st, DT);
    if (this.surfer.done) {
      this.done = true;
      if (this._end !== 'wipeout') { const rest = rec.flush(); for (let i = 0; i < rest.length; i++) sc.add(rest[i], st.t); }
      sc.finish(st.t, this._end || 'closed', !this._airExit);
      // `end` é sempre o último evento da onda: o placar fecha (combo, bônus) antes dele
      if (this._endEv) { this._events.push(this._endEv); this._endEv = null; }
    }
  }

  _onEvent(ev) {
    const S = this.stats;
    switch (ev.type) {
      case 'land': if (ev.quality > 0) { S.airs++; S.airTime += ev.airTime; if (ev.airHeight > S.maxAir) S.maxAir = ev.airHeight; } break;
      case 'tubeOut': if (ev.clean) S.tubes++; S.tubeTime += ev.time; break;
      case 'floaterOut': if (ev.clean) S.floaters++; break;
      case 'turnEnd': S.turns++; break;
      case 'pump': S.pumps++; break;
      case 'lip': S.lipHits++; break;
      case 'wipeout': S.wipeout = ev.cause; this._wiped = true; break;
      case 'end': S.end = ev.reason; this._end = ev.reason; break;
    }
    if (ev.type === 'land') this._airExit = ev.zone === 'back';
    if (ev.type === 'end') this._endEv = ev; else this._events.push(ev);
    if (this.tricks) { this.tricks.onEvent(ev); this.scoring.onEvent(ev); }     // o `takeoff` sai antes de o placar existir
  }

  /** Eventos desde a última chamada (o array devolvido é do chamador). */
  drainEvents() {
    if (this._events.length === 0) return NO_EVENTS;
    const e = this._events; this._events = [];
    return e;
  }

  get avgSpeed() { return this.stats.speedN ? this.stats.speedSum / this.stats.speedN : 0; }
}

/**
 * Onda "elástica": a mesma onda com o relógio atrasado em `lag` segundos. A simulação soma `lag` enquanto a onda
 * espera o surfista (perdão proporcional à assistência) e consulta a onda crua (`base`) no relógio da onda;
 * quem desenha usa `ride.wave` com o tempo da partida e enxerga a mesma onda, atrasada.
 * `kt`, `ks`, `duration` e `breakTime` continuam no relógio da onda (compare com `t - lag`).
 */
class ElasticWave extends Wave {
  constructor(base) { super(base.spec); this.base = base; this.lag = 0; }
  curlS(t) { return super.curlS(t - this.lag); }
  column(s, t, o) { return super.column(s, t - this.lag, o); }     // `frame` passa por aqui: atrasa uma vez só
}

function elastic(wave) { return new ElasticWave(wave.base || wave); }
