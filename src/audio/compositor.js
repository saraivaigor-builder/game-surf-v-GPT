// Compositor: mini-linguagem para escrever as faixas compasso a compasso e transformá-las numa lista
// de eventos com tempo em segundos. Grade de 16 semicolcheias por compasso (4/4).
//   bateria:  'x.....x.x.......'  (X forte, x normal, o fantasma, . pausa)
//   melodia:  'E3:2 G3:2 B3:4* _:8'  (nota:duração em semicolcheias; * trêmulo, ! acento, ? suave, . staccato)
//   graus:    'R:4 _:2 F:2 O:4'  (relativos ao acorde do momento: R T F S O, 2 b3 4 6 b7...; ' sobe e , desce oitava)
import { rngFn } from './dsp.js';
import { nota, acorde, vozes, grau } from './teoria.js';

const VEL = { X: 1, x: 0.76, o: 0.4 };
const RE_NOTA = /^([A-G][#b]?-?\d|_)(?::([\d.]+))?([*!?.]*)$/;
const RE_GRAU = /^(R|T|F|S|O|N|b?\d|_)([',]*)(?::([\d.]+))?([*!?.]*)$/;

export class Compositor {
  /** @param {{bpm:number, swing?:number, seed?:number, humano?:number}} o */
  constructor(o) {
    this.bpm = o.bpm; this.swing = o.swing || 0; this.humano = o.humano == null ? 4 : o.humano;
    this.rnd = rngFn(o.seed || 1);
    this.ev = []; this.secoes = []; this.harms = []; this.c = 0;
    this.atraso = o.atraso || {};          // ms por canal (tocar "para trás")
  }

  /** Abre uma seção de n compassos e devolve o compasso inicial. */
  secao(nome, n) { const c0 = this.c; this.secoes.push({ nome, c0, n }); this.c += n; return c0; }

  /** Harmonia do compasso c: um acorde ou vários dividindo o compasso por igual. */
  harm(c, syms) {
    const list = Array.isArray(syms) ? syms : [syms];
    list.forEach((s, i) => { acorde(s); this.harms.push({ step: c * 16 + (16 / list.length) * i, sym: s }); });
    return this;
  }
  harmSeq(c0, list) { list.forEach((s, i) => this.harm(c0 + i, s)); return this; }
  acordeEm(step) {
    const h = this.harms; let lo = 0, hi = h.length - 1, r = 0;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (h[mid].step <= step + 1e-6) { r = mid; lo = mid + 1; } else hi = mid - 1; }
    return h.length ? h[r].sym : 'C';
  }

  nota(c, step, ch, inst, m, d, v = 1, dt = 0) {
    this.ev.push({ s: c * 16 + step, ch, inst, m, d, v, dt });
    return this;
  }

  /** Padrão de bateria. pat pode cobrir vários compassos. o.vel, o.rep, o.cres [v0, v1] */
  bat(c, inst, pat, o = {}) {
    const ch = o.ch || 'bateria', vel = o.vel == null ? 1 : o.vel, rep = o.rep || 1;
    let hits = 0; for (const k of pat) if (VEL[k]) hits++;
    for (let r = 0; r < rep; r++) {
      let h = 0;
      for (let i = 0; i < pat.length; i++) {
        const k = VEL[pat[i]];
        if (!k) continue;
        const cres = o.cres ? o.cres[0] + (o.cres[1] - o.cres[0]) * (hits > 1 ? h / (hits - 1) : 1) : 1;
        this.nota(c, r * pat.length + i, ch, inst, 0, 1, k * vel * cres);
        h++;
      }
    }
    return this;
  }

  _toks(toks) { return Array.isArray(toks) ? toks : [toks]; }

  /** Melodia em notas absolutas. toks: string ou lista de strings (uma por compasso, conferida em 16 passos). */
  linha(c, ch, inst, toks, o = {}) {
    const vel = o.vel == null ? 1 : o.vel, oct = (o.oct || 0) * 12, leg = o.leg == null ? 0.96 : o.leg;
    const bars = this._toks(toks);
    bars.forEach((bar, bi) => {
      let step = 0;
      for (const tk of bar.trim().split(/\s+/)) {
        const m = RE_NOTA.exec(tk);
        if (!m) throw new Error(`token inválido "${tk}" em ${ch}`);
        const len = m[2] ? Number(m[2]) : 2, fl = m[3] || '';
        if (m[1] !== '_') this._emit(c + bi, step, ch, inst, nota(m[1]) + oct, len, vel, fl, leg);
        step += len;
      }
      if (Array.isArray(toks) && Math.abs(step - 16) > 1e-6) throw new Error(`compasso com ${step} passos em ${ch}: "${bar}"`);
    });
    return this;
  }

  /** Linha em graus relativos ao acorde do momento. o.base: midi a partir do qual a fundamental é colocada. */
  graus(c, ch, inst, toks, o = {}) {
    const vel = o.vel == null ? 1 : o.vel, base = o.base == null ? 36 : o.base, leg = o.leg == null ? 0.92 : o.leg;
    const bars = this._toks(toks), rep = o.rep || 1;
    for (let r = 0; r < rep; r++) bars.forEach((bar, bi) => {
      let step = 0; const cc = c + r * bars.length + bi;
      for (const tk of bar.trim().split(/\s+/)) {
        const m = RE_GRAU.exec(tk);
        if (!m) throw new Error(`grau inválido "${tk}" em ${ch}`);
        const len = m[3] ? Number(m[3]) : 2, fl = m[4] || '';
        if (m[1] !== '_') {
          const sym = this.acordeEm(cc * 16 + step), raiz = acorde(sym).raiz;
          let mm = base + (((raiz - base) % 12) + 12) % 12 + grau(m[1], sym);
          for (const k of m[2]) mm += k === "'" ? 12 : -12;
          this._emit(cc, step, ch, inst, mm, len, vel, fl, leg);
        }
        step += len;
      }
      if (Math.abs(step - 16) > 1e-6) throw new Error(`compasso com ${step} passos em ${ch}: "${bar}"`);
    });
    return this;
  }

  _emit(c, step, ch, inst, m, len, vel, fl, leg) {
    let v = vel; if (fl.includes('!')) v *= 1.22; if (fl.includes('?')) v *= 0.62;
    if (fl.includes('*')) {
      for (let k = 0; k < len; k++) this.nota(c, step + k, ch, inst, m, 1.05, v * (k === 0 ? 1.08 : k % 2 ? 0.74 : 0.92));
    } else this.nota(c, step, ch, inst, m, len * (fl.includes('.') ? 0.45 : leg), v);
  }

  /**
   * Ataques de acorde usando a harmonia do momento. pat: 16 caracteres por compasso.
   * o: centro (midi), n (vozes), dur (passos), rasg (ms entre cordas; negativo = de cima para baixo), vel, semRaiz, rep
   */
  toca(c, ch, inst, pat, o = {}) {
    const dur = o.dur == null ? 1.5 : o.dur, rasg = o.rasg || 0, vel = o.vel == null ? 1 : o.vel, rep = o.rep || 1;
    for (let r = 0; r < rep; r++) for (let i = 0; i < pat.length; i++) {
      const k = VEL[pat[i]];
      if (!k) continue;
      const step = r * pat.length + i;
      const vs = vozes(this.acordeEm(c * 16 + step), o.centro || 62, o.n || 3, o.semRaiz);
      const alt = o.alterna && (i % 4 === 2) ? -1 : 1;         // contratempo: palhetada para cima
      vs.forEach((m, vi) => {
        const ord = rasg * alt >= 0 ? vi : vs.length - 1 - vi;
        this.nota(c, step, ch, inst, m, dur, k * vel * (1 - 0.05 * vi), Math.abs(rasg) * ord);
      });
    }
    return this;
  }

  /** Arpejo sobre as vozes do acorde. idx: índices (passam da última voz subindo oitava). o.passo, centro, n, dur, vel, rep */
  arp(c, ch, inst, idx, o = {}) {
    const passo = o.passo || 2, dur = o.dur == null ? passo * 1.8 : o.dur, vel = o.vel == null ? 1 : o.vel, rep = o.rep || 1;
    const list = typeof idx === 'string' ? idx.trim().split(/\s+/) : idx;
    for (let r = 0; r < rep; r++) list.forEach((tk, i) => {
      if (tk === '_' ) return;
      const step = (r * list.length + i) * passo;
      const vs = vozes(this.acordeEm(c * 16 + step), o.centro || 60, o.n || 3);
      const k = Number(tk), n = vs.length;
      const m = vs[((k % n) + n) % n] + 12 * Math.floor(k / n);
      this.nota(c, step, ch, inst, m, dur, vel * (i % 4 === 0 ? 1 : 0.82));
    });
    return this;
  }

  /** Fecha a composição. loopC: compasso para onde a faixa volta ao terminar. */
  fim(loopC = 0) {
    const stepSeg = 60 / this.bpm / 4;
    const sw = this.swing;
    const loopStep = loopC * 16, loopT0 = loopStep * stepSeg;
    const eventos = this.ev.map((e) => {
      const whole = Math.floor(e.s + 1e-6);
      const shift = sw && (whole % 2 === 1) ? sw : 0;
      const hum = /bat|prato|surdo|caixa|perc|chiado/.test(e.ch) ? this.humano * 0.35 : this.humano;
      const jit = (this.rnd() - 0.5) * 2 * hum + (this.atraso[e.ch] || 0);
      let t = Math.max(0, (e.s + shift) * stepSeg + (e.dt + jit) / 1000);
      // o ponto de repetição não pode ser atravessado pela humanização
      if (e.s >= loopStep - 1e-6) t = Math.max(t, loopT0); else t = Math.min(t, loopT0 - 1e-4);
      const v = e.v * (1 + (this.rnd() - 0.5) * 0.1);
      return { t, ch: e.ch, inst: e.inst, m: e.m, dur: Math.max(0.03, e.d * stepSeg), v, s: e.s };
    }).sort((a, b) => a.t - b.t);
    const compassos = this.c;
    const harmonia = this.harms.slice().sort((a, b) => a.step - b.step).map((h) => ({ t: h.step * stepSeg, sym: h.sym }));
    return {
      eventos, harmonia, compassos, stepSeg, compassoSeg: stepSeg * 16,
      dur: compassos * 16 * stepSeg, loopT: loopC * 16 * stepSeg, loopC,
      secoes: this.secoes.map((s) => ({ ...s, t0: s.c0 * 16 * stepSeg, t1: (s.c0 + s.n) * 16 * stepSeg })),
    };
  }
}
