// Sequenciador e mesa de som da trilha. Agenda pelo relógio do AudioContext com antecipação
// (lookahead): um temporizador impreciso só precisa acordar de vez em quando; quem marca o tempo
// é o áudio. Se o temporizador atrasar demais ou o app dormir, a partitura inteira é re-ancorada,
// então nada dessincroniza nem dispara em rajada.
import { FAIXAS, faixa, partitura } from './faixas.js';
import { renderNote, noteKey, timbreInfo } from './timbres.js';
import { irSpring, irRoom } from './dsp.js';
import { acorde } from './teoria.js';

const agora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Soltura (s) aplicada no fim da nota para timbres de decaimento natural. 0 = deixa soar. */
const SOLTURA = { gtrSurf: 0.03, gtrMute: 0, gtrLimpa: 0.035, violao: 0.07, baixo: 0.03, baixoSub: 0.035, epiano: 0.14, gtrMergulho: 0 };

const irCache = new Map();

export class Musica {
  /**
   * @param {BaseAudioContext} ctx
   * @param {AudioNode} destino entrada do barramento de música do motor
   * @param {{sync?:boolean, lookahead?:number, log?:boolean, makePan?:Function}} o
   */
  constructor(ctx, destino, o = {}) {
    this.ctx = ctx; this.destino = destino;
    this.sync = !!o.sync;
    this.lookahead = o.lookahead || 0.28;
    this.makePan = o.makePan;
    this.banco = new Map();          // chave → AudioBuffer (faixa atual)
    this.fila = [];                  // trabalhos de pré-render
    this.atual = null;
    this.tocando = false;
    this.cena = 'menu';
    this.vozes = 0;
    this.maxVozes = 0;
    this.reancoras = 0;
    this.rendersTardios = 0;
    this.log = o.log ? [] : null;
  }

  list() { return FAIXAS.map((f) => ({ id: f.id, nome: f.nome, estilo: f.estilo, bpm: f.bpm, tom: f.tom, duracao: partitura(f.id).dur })); }
  current() { return this.atual ? this.atual.meta.id : null; }

  /** Começa (ou troca para) uma faixa. Sem id: retoma a atual ou toca a primeira. */
  play(id) {
    const meta = id ? faixa(id) : (this.atual ? this.atual.meta : FAIXAS[0]);
    if (!meta) return false;
    if (this.atual && this.atual.meta.id === meta.id) { this.tocando = true; return true; }
    const troca = !!this.atual;
    this._descarta(0.25);
    const ctx = this.ctx, part = partitura(meta.id);
    const g = this._grafo(meta);
    let loopIdx = part.eventos.findIndex((e) => e.t >= part.loopT - 1e-9);
    if (loopIdx < 0) loopIdx = 0;
    this.atual = { meta, part, ...g, ancora: ctx.currentTime + (troca ? 0.4 : 0.12), idx: 0, loopIdx, voltas: 0 };
    this.banco = new Map();
    this._enfileira(meta, part);
    this._prepara(this.sync ? Infinity : 10);   // só o começo já; o resto vem aos poucos em tick() (e sob demanda, se faltar)
    this.tocando = true;
    this.setCena(this.cena, 0.01);
    return true;
  }
  next() {
    const i = this.atual ? FAIXAS.findIndex((f) => f.id === this.atual.meta.id) : -1;
    return this.play(FAIXAS[(i + 1) % FAIXAS.length].id);
  }
  stop() { this._descarta(0.3); this.atual = null; this.tocando = false; }
  /** Para de agendar sem perder a posição (volume zero, app em segundo plano). */
  pausar() { this.tocando = false; }
  retomar() { if (this.atual) this.tocando = true; }

  /** Arranjo por cena: na onda alguns canais recuam para dar espaço ao mar. */
  setCena(cena, tc = 0.5) {
    this.cena = cena;
    const a = this.atual; if (!a) return;
    const t = this.ctx.currentTime;
    for (const k in a.canais) {
      const c = a.canais[k];
      const alvo = c.cfg.vol * (cena === 'onda' || cena === 'pausa' ? (c.cfg.onda == null ? 1 : c.cfg.onda) : 1);
      c.nivel.gain.setTargetAtTime(alvo, t, tc);
    }
  }

  /** Harmonia no instante atual, para afinar os efeitos musicais com a trilha. */
  harmonia() {
    const a = this.atual;
    if (!a) return { tom: 'C', stepSeg: 0.11, sym: 'C', classes: [0, 4, 7], ativo: false };
    const part = a.part;
    let pos = this.ctx.currentTime - a.ancora;
    if (pos < 0) pos = 0;
    if (pos > part.dur) pos = part.loopT + ((pos - part.loopT) % (part.dur - part.loopT));
    const h = part.harmonia; let sym = h.length ? h[0].sym : 'C';
    for (let i = 0; i < h.length && h[i].t <= pos + 0.02; i++) sym = h[i].sym;
    return { tom: a.meta.tom, stepSeg: part.stepSeg, sym, classes: acorde(sym).classes, ativo: this.tocando, pos };
  }

  // ------------------------------------------------------------ grafo da faixa
  _grafo(meta) {
    const ctx = this.ctx, t = ctx.currentTime;
    const saida = ctx.createGain(); saida.gain.value = 0;
    saida.gain.setValueAtTime(0, t); saida.gain.linearRampToValueAtTime(meta.nivel || 1, t + 0.12);
    const barra = ctx.createGain();
    let fimCadeia = barra;
    if (meta.fx.lp) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = meta.fx.lp; lp.Q.value = 0.6; barra.connect(lp); fimCadeia = lp; }
    fimCadeia.connect(saida); saida.connect(this.destino);
    const nos = [saida, barra];

    // reverberação (convolução com resposta sintetizada; o buffer entra quando ficar pronto)
    const conv = ctx.createConvolver(); const revOut = ctx.createGain(); revOut.gain.value = meta.fx.revNivel == null ? 0.5 : meta.fx.revNivel;
    conv.connect(revOut); revOut.connect(barra); nos.push(conv, revOut);

    // eco com realimentação filtrada
    let ecoIn = null;
    if (meta.fx.eco) {
      const e = meta.fx.eco;
      ecoIn = ctx.createGain();
      const d = ctx.createDelay(1.5); d.delayTime.value = Math.min(1.4, (60 / meta.bpm) * e.tempos);
      const fb = ctx.createGain(); fb.gain.value = e.fb;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = e.lp || 3000;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280;
      ecoIn.connect(d); d.connect(lp); lp.connect(hp); hp.connect(fb); fb.connect(d); hp.connect(barra);
      nos.push(ecoIn, d, fb, lp, hp);
    }

    // trêmulo (um LFO para a faixa)
    let lfo = null, lfoG = null;
    if (meta.fx.tremolo) {
      lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = meta.fx.tremolo.hz;
      lfoG = ctx.createGain(); lfoG.gain.value = meta.fx.tremolo.prof / 2;
      lfo.connect(lfoG); lfo.start();
      nos.push(lfoG);
    }

    const canais = {};
    for (const nome in meta.canais) {
      const cfg = meta.canais[nome];
      const ent = ctx.createGain();
      const nivel = ctx.createGain(); nivel.gain.value = cfg.vol;
      let ult = ent;
      if (cfg.trem && lfoG) {
        const tr = ctx.createGain(); tr.gain.value = 1 - meta.fx.tremolo.prof / 2;
        lfoG.connect(tr.gain); ult.connect(tr); ult = tr; nos.push(tr);
      }
      ult.connect(nivel);
      let seco = nivel;
      if (cfg.pan && this.makePan) { const p = this.makePan(cfg.pan); nivel.connect(p); seco = p; nos.push(p); }
      seco.connect(barra);
      if (cfg.rev) { const s = ctx.createGain(); s.gain.value = cfg.rev; nivel.connect(s); s.connect(conv); nos.push(s); }
      if (cfg.eco && ecoIn) { const s = ctx.createGain(); s.gain.value = cfg.eco; nivel.connect(s); s.connect(ecoIn); nos.push(s); }
      nos.push(ent, nivel);
      canais[nome] = { cfg, ent, nivel, ult: null };
    }
    return { saida, canais, conv, lfo, nos };
  }

  _descarta(fade) {
    const a = this.atual; if (!a) return;
    const ctx = this.ctx, t = ctx.currentTime;
    try {
      a.saida.gain.cancelScheduledValues(t);
      a.saida.gain.setTargetAtTime(0, t, fade / 4);
    } catch (e) { /* segue */ }
    const limpa = () => {
      try { if (a.lfo) a.lfo.stop(); } catch (e) { /* já parado */ }
      for (const n of a.nos) { try { n.disconnect(); } catch (e) { /* já solto */ } }
    };
    if (this.sync || typeof setTimeout === 'undefined') { /* offline: o silêncio do ganho basta */ } else setTimeout(limpa, (fade + 0.4) * 1000);
    this.fila.length = 0;
  }

  // ------------------------------------------------------------ banco de timbres
  _enfileira(meta, part) {
    const vistos = new Set();
    this.fila.length = 0;
    this.fila.push({ ir: meta.fx.reverb || { tipo: 'sala' } });
    for (const e of part.eventos) {
      const k = noteKey(e.inst, e.m, e.dur);
      if (!k || vistos.has(k)) continue;
      vistos.add(k);
      this.fila.push({ k, inst: e.inst, m: e.m, dur: e.dur });
    }
    this.totalFila = this.fila.length;
  }

  /** Renderiza itens da fila até estourar o orçamento (ms). */
  _prepara(orcamento) {
    if (!this.fila.length) return;
    const t0 = agora();
    while (this.fila.length) {
      const j = this.fila.shift();
      if (j.ir) this._fazIR(j.ir);
      else if (!this.banco.has(j.k)) this._render(j.k, j.inst, j.m, j.dur);
      if (agora() - t0 >= orcamento) break;
    }
  }
  pendentes() { return this.fila.length; }

  _fazIR(cfg) {
    const a = this.atual; if (!a) return;
    const ctx = this.ctx, key = JSON.stringify(cfg) + '@' + ctx.sampleRate;
    let buf = irCache.get(key);
    if (!buf || buf.__ctx !== ctx) {
      const ch = cfg.tipo === 'mola' ? irSpring(ctx.sampleRate, cfg) : irRoom(ctx.sampleRate, cfg);
      buf = ctx.createBuffer(2, ch[0].length, ctx.sampleRate);
      buf.getChannelData(0).set(ch[0]); buf.getChannelData(1).set(ch[1]);
      buf.__ctx = ctx;
      irCache.set(key, buf);
    }
    try { a.conv.buffer = buf; } catch (e) { /* sem reverberação */ }
  }

  _render(k, inst, m, dur) {
    const ctx = this.ctx;
    const x = renderNote(inst, m, dur, ctx.sampleRate);
    const buf = ctx.createBuffer(1, x.length, ctx.sampleRate);
    buf.getChannelData(0).set(x);
    this.banco.set(k, buf);
    return buf;
  }

  // ------------------------------------------------------------ agendamento
  /** Bombeia o agendador. Chamado pelo motor a cada quadro e por um temporizador. */
  tick() {
    const a = this.atual;
    if (!a) return;
    this._prepara(this.cena === 'onda' ? 1.5 : 5);
    if (!this.tocando) return;
    const now = this.ctx.currentTime, evs = a.part.eventos;
    let t = a.ancora + evs[a.idx].t;
    if (t < now - 0.03) { a.ancora += now + 0.05 - t; this.reancoras++; }
    const lim = now + this.lookahead;
    for (let n = 0; n < 500; n++) {
      const ev = evs[a.idx];
      t = a.ancora + ev.t;
      if (t > lim) break;
      this._toca(a, ev, t < now + 0.003 ? now + 0.003 : t);
      if (++a.idx >= evs.length) { a.idx = a.loopIdx; a.ancora += a.part.dur - a.part.loopT; a.voltas++; }
    }
  }

  _toca(a, ev, t) {
    const can = a.canais[ev.ch];
    if (!can || this.vozes > 72) return;
    const k = noteKey(ev.inst, ev.m, ev.dur);
    let buf = this.banco.get(k);
    if (!buf) { buf = this._render(k, ev.inst, ev.m, ev.dur); this.rendersTardios++; }
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = buf;
    // nível da nota = dinâmica do evento × equilíbrio do timbre na mixagem da faixa
    const mx = a.meta.mix, nv = ev.v * (mx ? (mx[ev.ch + '/' + ev.inst] ?? 1) : 1);
    const g = ctx.createGain(); g.gain.value = nv;
    src.connect(g); g.connect(can.ent);
    if (can.cfg.mono && can.ult) {
      const u = can.ult;
      try { u.g.gain.cancelScheduledValues(t); u.g.gain.setTargetAtTime(0, t, 0.006); u.src.stop(t + 0.05); } catch (e) { /* já terminou */ }
    }
    src.start(t);
    const info = timbreInfo(ev.inst), rel = info.nat && !info.perc ? SOLTURA[ev.inst] : 0;
    if (rel && ev.dur + 0.03 < buf.duration) {
      const off = t + ev.dur;
      g.gain.setValueAtTime(nv, off); g.gain.setTargetAtTime(0, off, rel);
      src.stop(off + rel * 7);
    }
    const voz = { src, g };
    if (can.cfg.mono) can.ult = voz;
    if (++this.vozes > this.maxVozes) this.maxVozes = this.vozes;
    src.onended = () => {
      this.vozes--;
      try { src.disconnect(); g.disconnect(); } catch (e) { /* já solto */ }
      if (can.ult === voz) can.ult = null;
    };
    if (this.log) this.log.push({ t, s: ev.s, inst: ev.inst, volta: a.voltas });
  }
}
