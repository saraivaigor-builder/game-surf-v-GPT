// Sons de evento: jatos de spray, pancadas, respingos, o "cuspe" do tubo, e o retorno musical das
// manobras e da interface, afinado com a faixa que estiver tocando.
//
// Eventos da simulação tratados: takeoff, turn, pump, lip, launch, grab, flipStart, land, revert,
// tubeIn, tubeOut, floaterIn, floaterOut, wipeout, end. (turnEnd e error não têm som próprio.)
// Pontuação: trick{name,family,points,quality} e combo{banked,points,mult,count}.
// Interface: ui:tap, ui:open, ui:back, ui:confirm, ui:error, ui:level, ui:record, ui:countdown.
import { clamp } from '../core/math.js';
import { renderNote } from './timbres.js';
import { partials, normPeak, fadeEdges } from './dsp.js';
import { escada, classe } from './teoria.js';

const MAX_VOZES = 26;      // vozes de efeito simultâneas
const TETO_VOZES = 38;     // teto absoluto, mesmo para os sons prioritários (queda, cuspe do tubo, pouso)
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

/** Qualidade em qualquer formato (0..1, 0..10, 0..100 ou palavra) → 0..1. */
export function qualidade(q, padrao = 0.6) {
  if (typeof q === 'number' && isFinite(q)) return clamp(q <= 1.0001 ? q : q <= 10 ? q / 10 : q / 100, 0, 1);
  if (typeof q === 'string') {
    if (/perfe|excel|insan|[ée]pic|limp|clean|great|incr/i.test(q)) return 1;
    if (/bo[am]|good|ok|firme/i.test(q)) return 0.7;
    if (/regular|m[ée]di|fair|razo/i.test(q)) return 0.5;
    if (/ruim|frac|bad|suj|sketch|quase/i.test(q)) return 0.2;
  }
  if (q === true) return 1;
  if (q === false) return 0.2;
  return padrao;
}
const forca = (p, d = 0.6) => (typeof p === 'number' && isFinite(p) ? clamp(p <= 1.5 ? p : p / 10, 0, 1) : d);

export class Eventos {
  /**
   * @param {BaseAudioContext} ctx
   * @param {object} ruidos {brancoM, rosaM, marromM}
   * @param {{mundo:AudioNode, direto:AudioNode, ui:AudioNode}} nos mundo passa pelo filtro do tubo/água; direto não
   * @param {(pan:number)=>AudioNode} makePan
   * @param {()=>object} harmonia consulta à trilha (tom, acorde, passo)
   * @param {()=>number} rnd
   */
  constructor(ctx, ruidos, nos, makePan, harmonia, rnd) {
    this.ctx = ctx; this.ruidos = ruidos; this.nos = nos; this.makePan = makePan; this.harmonia = harmonia; this.rnd = rnd;
    this.ativos = 0; this.maxAtivos = 0;
    this.combo = 1;            // multiplicador corrente (forma antiga de combo, sem `banked`)
    this.cadeia = 0;           // manobras desde o último combo fechado: sobe o grau do retorno musical
    this.lado = -1;            // lado da onda (−1 direita, +1 esquerda): espelha o estéreo
    this.semRetorno = false;   // replay: o mundo soa, o retorno de manobra/combo não
    this.ultimo = {};
    this.contagem = {};
    this.retorno = [];         // vozes do retorno de manobra/combo em curso (a próxima manobra cala a cauda)
    this.tocados = { trick: 0, apoio: 0, combo: 0, perdido: 0 };
    const sr = ctx.sampleRate;
    const mk = (x) => { const b = ctx.createBuffer(1, x.length, sr); b.getChannelData(0).set(x); return b; };
    this.malhos = {
      marimba: [60, 72, 84].map((m) => ({ m, buf: mk(renderNote('marimba', m, 0.7, sr)) })),
      sino: [72, 84].map((m) => ({ m, buf: mk(renderNote('sino', m, 1.4, sr)) })),
    };
    const cl = partials(sr, 1, 0.06, [{ r: 1180, a: 1, tau: 0.009 }, { r: 2130, a: 0.5, tau: 0.006 }, { r: 3400, a: 0.25, tau: 0.004 }], { attack: 0.0004 });
    this.clique = mk(fadeEdges(normPeak(cl, 0.8), 2, 200));
  }

  /** Onda nova: zera o que é por onda. */
  novaOnda(lado) { this.combo = 1; this.cadeia = 0; this.ultimo.trick = null; if (lado != null) this.lado = lado > 0 ? 1 : -1; }

  // ------------------------------------------------------------ vozes
  _fim(src, nos) {
    this.ativos++; if (this.ativos > this.maxAtivos) this.maxAtivos = this.ativos;
    src.onended = () => { this.ativos--; for (const n of nos) { try { n.disconnect(); } catch (e) { /* já solto */ } } };
  }
  _dest(nome) { return this.nos[nome || 'mundo']; }

  /** Rajada de ruído filtrado com envelope. */
  _ruido(o) {
    if (this.ativos >= (o.prio ? TETO_VOZES : MAX_VOZES)) return;
    const ctx = this.ctx, t = o.t, a = o.a || 0.005, h = o.h || 0, d = o.d || 0.2;
    const buf = this.ruidos[o.buf || 'brancoM'];
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = o.rate || 1;
    const f = ctx.createBiquadFilter(); f.type = o.tipo || 'bandpass'; f.Q.value = o.q || 0.8;
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1 && o.f1 !== o.f0) f.frequency.exponentialRampToValueAtTime(o.f1, t + a + h + d * 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.g, t + a);
    g.gain.setTargetAtTime(0, t + a + h, d / 4);
    src.connect(f); f.connect(g);
    const nos = [src, f, g];
    if (o.pan) { const p = this.makePan(clamp(o.pan, -1, 1)); g.connect(p); p.connect(this._dest(o.dest)); nos.push(p); } else g.connect(this._dest(o.dest));
    src.start(t, this.rnd() * (buf.duration - 0.05));
    src.stop(t + a + h + d * 1.6);
    this._fim(src, nos);
  }

  /** Tom com queda de afinação (pancadas, pressão). */
  _tom(o) {
    if (this.ativos >= (o.prio ? TETO_VOZES : MAX_VOZES)) return;
    const ctx = this.ctx, t = o.t, a = o.a || 0.003, dur = o.dur || 0.2;
    const osc = ctx.createOscillator(); osc.type = o.onda || 'sine';
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1 && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(o.f1, t + dur * 0.7);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.g, t + a);
    g.gain.setTargetAtTime(0, t + a, dur / 4);
    osc.connect(g); g.connect(this._dest(o.dest));
    osc.start(t); osc.stop(t + a + dur * 1.6);
    this._fim(osc, [osc, g]);
  }

  /** Nota de malho/sino afinada (amostra sintetizada, transposta pela velocidade de leitura). */
  _malho(timbre, midi, t, g, pan = 0, retorno = false) {
    if (this.ativos >= TETO_VOZES) return;
    const ctx = this.ctx, lista = this.malhos[timbre];
    let b = lista[0];
    for (const x of lista) if (Math.abs(x.m - midi) < Math.abs(b.m - midi)) b = x;
    const src = ctx.createBufferSource(); src.buffer = b.buf; src.playbackRate.value = Math.pow(2, (midi - b.m) / 12);
    const gn = ctx.createGain(); gn.gain.value = g;
    src.connect(gn);
    const nos = [src, gn];
    if (pan) { const p = this.makePan(pan); gn.connect(p); p.connect(this.nos.ui); nos.push(p); } else gn.connect(this.nos.ui);
    src.start(t);
    this._fim(src, nos);
    if (retorno) this.retorno.push({ src, g: gn });
  }

  /** Cala (em ~0,1 s, sem estalo) o retorno musical que ainda estiver soando: manobras seguidas não empilham. */
  _calaRetorno(t) {
    for (const v of this.retorno) {
      try { v.g.gain.setTargetAtTime(0, t, 0.03); v.src.stop(t + 0.25); } catch (e) { /* já acabou */ }
    }
    this.retorno.length = 0;
  }

  _limite(tipo, min) {
    const t = this.ctx.currentTime;
    if (this.ultimo[tipo] != null && t - this.ultimo[tipo] < min) return true;
    this.ultimo[tipo] = t; return false;
  }

  // ------------------------------------------------------------ música dos efeitos
  /** Grau n da pentatônica do tom da faixa, ajustado para não bater de semitom com o acorde. */
  _grau(n, h) {
    // tônica entre dó5 (523 Hz) e si5: num alto-falante de celular nada abaixo de ~450 Hz aparece
    let m = escada(h.tom, clamp(n, -2, 9), 78);
    const pc = ((m % 12) + 12) % 12, cs = h.classes || [];
    if (!cs.includes(pc)) {
      if (cs.includes((pc + 1) % 12)) m += 1;
      else if (cs.includes((pc + 11) % 12)) m -= 1;
    }
    return m;
  }
  _passo(h) { let p = h.stepSeg || 0.1; while (p > 0.13) p /= 2; while (p < 0.065) p *= 2; return p; }
  /** Tônica do tom da faixa mais próxima de `base` (padrão: entre dó5 e si5, audível em alto-falante pequeno). */
  _tonica(h, base = 78) { const t = classe(h.tom); let b = base - (((base - t) % 12) + 12) % 12; if (base - b > 6) b += 12; return b; }

  // ------------------------------------------------------------ eventos
  onEvent(ev) {
    if (!ev || !ev.type) return;
    const tipo = ev.type;
    this.contagem[tipo] = (this.contagem[tipo] || 0) + 1;
    // o mesmo evento duas vezes no mesmo quadro (ou em rajada) soaria +6 dB e gastaria vozes: toca uma vez só.
    // Manobra é por identidade: a cavada e a manobra que ela prepara saem com dezenas de ms de diferença e podem
    // cair no mesmo quadro — são dois `trick` diferentes e os dois têm de passar (quem evita a pilha é _manobra).
    if (typeof tipo !== 'string') return;
    const chave = tipo === 'trick' ? '=trick:' + (ev.id || ev.family || '') : tipo === 'combo' ? '=combo:' + ev.banked : '=' + tipo;
    if (this._limite(chave, tipo === 'wipeout' || tipo === 'tubeOut' || tipo === 'land' ? 0.12 : 0.025)) return;
    const t = this.ctx.currentTime + 0.004;
    const R = this.rnd;
    switch (tipo) {
      case 'takeoff': {
        this.combo = 1; this.cadeia = 0;
        this._ruido({ t, buf: 'rosaM', f0: 460, f1: 1900, q: 0.8, a: 0.16, h: 0.05, d: 0.4, g: 0.75 });
        this._tom({ t: t + 0.02, f0: 150, f1: 72, dur: 0.12, g: 0.3 });
        this._ruido({ t: t + 0.02, f0: 2600, q: 1.2, a: 0.002, d: 0.05, g: 0.25 });
        break;
      }
      case 'turn': {
        if (this._limite('turn', 0.07)) break;
        const p = forca(ev.power), d = typeof ev.dir === 'number' ? ev.dir : ev.dir && typeof ev.dir.x === 'number' ? ev.dir.x : 0;
        const pan = clamp(Math.sign(d) * this.lado * 0.32 + (R() - 0.5) * 0.15, -0.6, 0.6);
        // jato de spray: leque de agudos que abre; quanto mais forte, mais longo e mais alto
        this._ruido({ t, f0: 1500 + 700 * p, f1: 3000 + 1700 * p, q: 0.5, a: 0.012, h: 0.03 + 0.05 * p, d: 0.2 + 0.42 * p, g: 0.34 + 0.95 * p, pan, rate: 0.9 + R() * 0.2 });
        this._ruido({ t, buf: 'rosaM', f0: 330 + 200 * p, q: 0.9, a: 0.01, d: 0.14 + 0.16 * p, g: 0.14 + 0.36 * p, pan: pan * 0.5 });
        if (p > 0.72) this._ruido({ t: t + 0.11, f0: 5600, q: 1.8, a: 0.08, h: 0.1, d: 0.5, g: 0.16, pan: -pan });   // chuva de gotas caindo
        break;
      }
      case 'pump': {
        // bombada: a prancha comprime a água — um "vush" curto, discreto (acontece o tempo todo)
        if (this._limite('pump', 0.14)) break;
        const q = forca(ev.quality, 0.5);
        if (q < 0.08) break;
        this._ruido({ t, buf: 'rosaM', f0: 380 + 200 * q, f1: 900 + 500 * q, q: 0.9, a: 0.05, d: 0.16, g: 0.3 + 0.5 * q });
        break;
      }
      case 'lip': {
        // batida no lábio: estalo da rabeta + leque de spray jogado para cima
        if (this._limite('lip', 0.15)) break;
        const q = forca(ev.quality, 0.6), tarde = forca(ev.late, 0);
        const pan = (R() - 0.5) * 0.3;
        this._tom({ t, f0: 190, f1: 95, dur: 0.07, g: 0.2 + 0.2 * q });
        this._ruido({ t, tipo: 'highpass', f0: 2200 + 1000 * q, f1: 5200 + 1500 * q, q: 0.7, a: 0.006, h: 0.03, d: 0.22 + 0.3 * q, g: 0.2 + 0.4 * q, pan });
        if (tarde > 0.4) this._ruido({ t: t + 0.02, buf: 'rosaM', f0: 300, q: 0.8, a: 0.02, d: 0.3, g: 0.22 * tarde });   // o lábio caindo junto
        break;
      }
      case 'launch': {
        this._ruido({ t, tipo: 'highpass', f0: 3200, f1: 7000, q: 0.7, a: 0.004, d: 0.1, g: 0.42 });
        this._tom({ t, f0: 1700, f1: 850, dur: 0.03, g: 0.12 });
        this._ruido({ t: t + 0.01, buf: 'rosaM', f0: 480, f1: 1700, q: 1, a: 0.09, d: 0.26, g: 0.34 });
        break;
      }
      case 'grab': {
        this._tom({ t, f0: 900, f1: 520, dur: 0.035, g: 0.1, dest: 'direto' });
        this._ruido({ t, f0: 1800, q: 1.5, a: 0.002, d: 0.03, g: 0.1, dest: 'direto' });
        break;
      }
      case 'flipStart': {
        this._ruido({ t, buf: 'rosaM', f0: 500, f1: 1500, q: 1.2, a: 0.08, d: 0.2, g: 0.16, dest: 'direto' });
        break;
      }
      case 'land': {
        const q = qualidade(ev.quality, 0.6), ruim = 1 - q;
        const alt = clamp(num(ev.airHeight, 1) / 2.5, 0, 1), peso = 0.75 + 0.45 * alt;
        if (q <= 0.01) {   // pouso perdido: só o tapa; a pancada grande vem no evento de queda
          this._ruido({ t, f0: 1100, q: 0.9, a: 0.002, d: 0.07, g: 0.4 });
          break;
        }
        this._tom({ t, f0: 112 - 24 * ruim, f1: 50 - 12 * ruim, dur: 0.2 + 0.12 * ruim, g: (0.55 + 0.25 * ruim) * peso, prio: true });
        // o corpo da pancada em 500–900 Hz: é o que um alto-falante de celular mostra do pouso (o grave some nele)
        this._ruido({ t, f0: 1500 - 300 * ruim, f1: 760 - 120 * ruim, q: 0.55, a: 0.004, h: 0.02, d: 0.2 + 0.12 * ruim, g: (1.25 + 0.25 * ruim) * peso, prio: true });
        this._tom({ t, f0: 720 - 120 * ruim, f1: 470, dur: 0.08, g: 0.3 * peso, onda: 'triangle' });
        this._ruido({ t, f0: 1300 + 900 * q, q: 1, a: 0.002, d: 0.05, g: 0.42 * peso });
        this._ruido({ t: t + 0.008, tipo: 'highpass', f0: 2100, f1: 3200 + 2400 * q, q: 0.7, a: 0.01, h: 0.02, d: 0.24 + 0.5 * ruim, g: (0.3 + 0.3 * ruim) * peso, pan: (R() - 0.5) * 0.4 });
        if (q < 0.35) this._ruido({ t: t + 0.03, buf: 'rosaM', f0: 640, q: 0.7, a: 0.03, d: 0.5, g: 0.34 });
        else if (q > 0.8) this._ruido({ t: t + 0.03, f0: 8200, q: 2, a: 0.02, d: 0.22, g: 0.12 });
        break;
      }
      case 'revert': {
        this._ruido({ t, f0: 1100, f1: 700, q: 1.4, a: 0.01, d: 0.16, g: 0.26 });
        break;
      }
      case 'tubeIn': {
        // a boca do tubo fecha por cima: o ar "puxa" (ruído que desce) e a pressão aparece no grave-médio
        this._tom({ t, f0: 120, f1: 68, a: 0.1, dur: 0.45, g: 0.3, dest: 'direto' });
        this._ruido({ t, buf: 'rosaM', f0: 520, f1: 230, q: 0.9, a: 0.08, h: 0.05, d: 0.36, g: 0.42, dest: 'direto' });
        // a boca fechando: varredura ressonante que desce até a "nota" do tubo (~1 kHz) — audível sem grave nenhum
        this._ruido({ t, buf: 'rosaM', f0: 2600, f1: 980, q: 3.2, a: 0.06, h: 0.08, d: 0.42, g: 1.15, dest: 'direto' });
        this._ruido({ t, f0: 3000, f1: 850, q: 0.8, a: 0.05, h: 0.05, d: 0.3, g: 0.4 });
        break;
      }
      case 'tubeOut': {
        const tm = clamp(num(ev.time, 1.5), 0, 8), limpo = ev.clean !== false;
        const g = limpo ? 0.62 : 0.36, h = 0.1 + Math.min(0.25, tm * 0.04), d = 0.42 + Math.min(0.6, tm * 0.09);
        // o cuspe: jato de ar e spray saindo pela boca do tubo
        this._ruido({ t, f0: 650, f1: 3900, q: 0.75, a: 0.045, h, d, g, pan: -0.45, rate: 0.93, prio: true, dest: 'direto' });
        this._ruido({ t: t + 0.012, f0: 800, f1: 4400, q: 0.75, a: 0.05, h, d, g, pan: 0.45, rate: 1.08, prio: true, dest: 'direto' });
        this._tom({ t, f0: 96, f1: 54, dur: 0.24, g: 0.4, dest: 'direto' });
        this._ruido({ t: t + 0.15, tipo: 'highpass', f0: 5200, q: 0.7, a: 0.2, h: 0.2, d: 0.8, g: limpo ? 0.16 : 0.08, dest: 'direto' });
        break;
      }
      case 'floaterIn': {
        this._ruido({ t, f0: 2500, f1: 3600, q: 0.6, a: 0.1, h: 0.1, d: 0.3, g: 0.34 });
        this._tom({ t, f0: 150, f1: 108, dur: 0.07, g: 0.18 });
        break;
      }
      case 'floaterOut': {
        const limpo = ev.clean !== false;
        this._tom({ t, f0: limpo ? 102 : 88, f1: limpo ? 54 : 44, dur: limpo ? 0.18 : 0.26, g: limpo ? 0.45 : 0.55 });
        this._ruido({ t, f0: limpo ? 1300 : 1100, f1: 700, q: 0.6, a: 0.005, h: 0.015, d: limpo ? 0.16 : 0.24, g: limpo ? 0.85 : 0.95 });   // a rabeta batendo de volta na face
        this._ruido({ t: t + 0.01, tipo: 'highpass', f0: 2400, f1: limpo ? 3800 : 3000, q: 0.7, a: 0.01, d: limpo ? 0.3 : 0.5, g: limpo ? 0.3 : 0.4 });
        break;
      }
      case 'wipeout': {
        this.combo = 1; this.cadeia = 0;
        const v = 0.8 + 0.2 * clamp(num(ev.speed, 8) / 10, 0, 1);
        this._ruido({ t, tipo: 'lowpass', f0: 5200, f1: 380, q: 0.8, a: 0.003, h: 0.05, d: 0.55, g: 0.8 * v, prio: true, dest: 'direto' });
        this._tom({ t, f0: 86, f1: 36, dur: 0.4, g: 0.75 * v, prio: true, dest: 'direto' });
        this._ruido({ t: t + 0.01, tipo: 'highpass', f0: 2800, q: 0.7, a: 0.02, d: 0.45, g: 0.34 * v, dest: 'direto' });
        this._tom({ t: t + 0.05, f0: 310, f1: 80, dur: 0.34, g: 0.2, dest: 'direto' });
        // a massa d'água fechando por cima, em 450–1000 Hz: o impacto que um alto-falante pequeno consegue tocar
        this._ruido({ t, buf: 'rosaM', f0: 1000, f1: 470, q: 0.9, a: 0.004, h: 0.06, d: 0.5, g: 0.7 * v, prio: true, dest: 'direto' });
        break;
      }
      case 'trick': if (!this.semRetorno) this._manobra(ev, t); break;
      case 'combo': if (!this.semRetorno) this._combo(ev, t); break;
      case 'end': {
        this.combo = 1; this.cadeia = 0;
        const motivo = String(ev.reason || '');
        if (/wipe|queda|caiu|fall/i.test(motivo)) break;
        // a água assentando; só a saída limpa (kickout) ganha a assinatura musical
        this._ruido({ t, buf: 'rosaM', f0: 1500, f1: 420, q: 0.7, a: 0.2, h: 0.1, d: 0.6, g: 0.22 });
        const fechouAgora = this.ultimo.fechado != null && this.ctx.currentTime - this.ultimo.fechado < 0.25;
        if (!this.semRetorno && !fechouAgora && (motivo === 'kickout' || motivo === 'saida' || motivo === '')) {
          const h = this.harmonia(), to = this._tonica(h), p = this._passo(h);
          this._malho('marimba', to + 7, t + 0.05, 0.2); this._malho('marimba', to + 12, t + 0.05 + p * 2, 0.24);
        }
        break;
      }
      // ------------------------------------------------------ interface
      case 'ui:tap': {
        if (this._limite('tap', 0.03) || this.ativos >= TETO_VOZES) break;
        const src = this.ctx.createBufferSource(); src.buffer = this.clique; src.playbackRate.value = 0.95 + R() * 0.1;
        const g = this.ctx.createGain(); g.gain.value = 0.3;
        src.connect(g); g.connect(this.nos.ui); src.start(t); this._fim(src, [src, g]);
        break;
      }
      case 'ui:open': {
        const h = this.harmonia(), to = this._tonica(h);
        this._ruido({ t, buf: 'rosaM', f0: 900, f1: 2600, q: 1.1, a: 0.06, d: 0.12, g: 0.06, dest: 'ui' });
        this._malho('marimba', to + 7, t + 0.02, 0.26);
        break;
      }
      case 'ui:confirm': {
        const h = this.harmonia(), to = this._tonica(h);
        this._malho('marimba', to, t, 0.3); this._malho('marimba', to + 7, t + 0.075, 0.32);
        break;
      }
      case 'ui:back': {
        const h = this.harmonia(), to = this._tonica(h);
        this._malho('marimba', to + 7, t, 0.24); this._malho('marimba', to, t + 0.075, 0.22);
        break;
      }
      case 'ui:error': {
        // seco, grave e sem melodia: dois toques iguais
        for (const dt of [0, 0.095]) {
          // três parciais ímpares somadas (um "oco" de onda quadrada, mas sem as quinas que estalam): o fundamental
          // (311 Hz) fica para o fone; 622 e 933 Hz são o que um alto-falante de celular toca
          this._tom({ t: t + dt, f0: 311, f1: 277, dur: 0.05, g: 0.22, onda: 'triangle', dest: 'ui' });
          this._tom({ t: t + dt, f0: 622, f1: 554, dur: 0.05, g: 0.2, onda: 'triangle', dest: 'ui' });
          this._tom({ t: t + dt, f0: 933, f1: 831, dur: 0.05, g: 0.12, dest: 'ui' });
          this._ruido({ t: t + dt, f0: 900, q: 0.9, a: 0.002, d: 0.04, g: 0.16, dest: 'ui' });
        }
        break;
      }
      case 'ui:level': {
        // subiu de nível: arpejo curto de marimba e sino fechando na oitava
        const h = this.harmonia(), p = this._passo(h);
        [0, 2, 4].forEach((n, i) => this._malho('marimba', this._grau(n, h), t + i * p, 0.26 + i * 0.02));
        this._malho('sino', this._grau(5, h), t + 3 * p, 0.3);
        this._malho('marimba', this._tonica(h, 60), t + 3 * p, 0.3);
        break;
      }
      case 'ui:record': {
        // fanfarra de recorde: arpejo subindo, acorde final e brilho
        const h = this.harmonia(), p = this._passo(h);
        [0, 2, 3, 5, 7].forEach((n, i) => this._malho('sino', this._grau(n, h), t + i * p, 0.26 + i * 0.02, (i - 2) * 0.15));
        const tf = t + 5 * p + p;
        [5, 7, 8].forEach((n) => this._malho('sino', this._grau(n, h), tf, 0.26));
        this._malho('marimba', this._tonica(h, 60), tf, 0.4);
        this._ruido({ t: tf, f0: 9000, q: 2, a: 0.03, d: 0.7, g: 0.1, dest: 'ui' });
        break;
      }
      case 'ui:countdown': {
        const n = ev.n != null ? ev.n : ev.value != null ? ev.value : ev.count;
        const fim = ev.go || ev.final || n === 0 || n === 'go' || n === 'já' || n === 'ja';
        const h = this.harmonia(), to = this._tonica(h);
        if (fim) { this._malho('sino', to + 12, t, 0.36); this._malho('marimba', to, t, 0.3); } else this._malho('marimba', to, t, 0.32);
        break;
      }
      default: break;
    }
  }

  /**
   * Retorno de manobra, afinado com a faixa. Evento real do placar:
   *   { type:'trick', id, name, family, points, quality, crit, repeat, count, dirty? }
   * - O tamanho do retorno segue o que o placar pagou (`points`, que já cai quando a manobra se repete) e a
   *   limpeza (`quality`): comum = uma nota; boa (≥ 250 pts e q ≥ 0,45) = duas; excelente (≥ 700 pts e q ≥ 0,65) =
   *   arpejo de sinos. Manobra suja = nota única, baixa. Os cortes vêm da distribuição real: em 360 ondas de robô
   *   (2524 manobras) dão cerca de 57% / 32% / 11% — o arpejo fica para aéreo, tubo e floater bem feitos, e repetir a mesma
   *   manobra (que o placar paga cada vez menos) encolhe o som junto.
   * - `family: 'cavada'` é a preparação: sai colada na manobra seguinte (0 a 260 ms antes) e não conta no combo.
   *   Vira só uma nota de apoio, baixinha, um grau abaixo da nota que a manobra vai tocar (uma apojatura subindo
   *   para ela); não sobe o grau. Fica na mesma oitava do resto para existir num alto-falante de celular.
   * - Manobras seguidas não empilham: a nova cala a cauda da anterior, e se veio colada (< 0,45 s) desce um nível.
   * - O grau sobe a cada manobra do combo (0..5) e depois gira entre os três de cima.
   */
  _manobra(ev, t) {
    const h = this.harmonia(), p = this._passo(h), agora = this.ctx.currentTime;
    const q = qualidade(ev.quality, 0.6);
    const temPts = typeof ev.points === 'number' && isFinite(ev.points);
    const pts = temPts ? Math.max(0, ev.points) : 600;
    const c = this.cadeia;
    let d = c <= 5 ? c : 3 + ((c - 3) % 3);
    if (num(ev.mult, 0) > 1) d = clamp(Math.round(ev.mult - 1), 0, 5);       // forma antiga: o evento traz o multiplicador
    if (ev.family === 'cavada' || ev.solo === true) {
      if (this._limite('apoio', 0.3)) return;
      this.tocados.apoio++;
      this._malho('marimba', this._grau(d - 1, h), t, 0.06 + 0.04 * clamp(pts / 150, 0, 1));
      return;
    }
    this.cadeia = c + 1;
    let nivel = temPts ? (pts >= 700 && q >= 0.65 ? 2 : pts >= 250 && q >= 0.45 ? 1 : 0) : (q >= 0.85 ? 2 : q >= 0.6 ? 1 : 0);
    if (ev.dirty) nivel = 0;
    if (nivel > 0 && this.ultimo.trick != null && agora - this.ultimo.trick < 0.45) nivel--;
    this._calaRetorno(t);
    this.ultimo.trick = agora;
    this.tocados.trick++;
    const v = clamp(pts / 1400, 0, 1);
    const g = (0.16 + 0.1 * v + 0.07 * q) * (ev.dirty ? 0.7 : 1) * (temPts && pts < 100 ? 0.6 : 1);
    if (nivel === 2) {
      // excelente: sino, arpejo de três notas subindo, oitava brilhando por cima
      [0, 2, 4].forEach((k, i) => this._malho('sino', this._grau(d + k, h), t + i * p, g + 0.04 + i * 0.02, (i - 1) * 0.2, true));
      this._malho('sino', this._grau(Math.min(d + 5, 9), h), t + 3 * p, g + 0.08, 0, true);
      this._malho('marimba', this._grau(d, h) - 12, t, g + 0.04, 0, true);
      this._ruido({ t: t + 2 * p, f0: 9500, q: 2.5, a: 0.03, d: 0.45, g: 0.07, dest: 'ui' });
    } else if (nivel === 1) {
      // boa: marimba, duas notas subindo
      this._malho('marimba', this._grau(d, h), t, g + 0.02, 0, true);
      this._malho('marimba', this._grau(d + 2, h), t + p, g + 0.04, 0, true);
    } else {
      // comum: uma nota de marimba, seca
      this._malho('marimba', this._grau(d, h), t, g, 0, true);
    }
  }

  /**
   * Combo. `banked: true` = combo fechado e pontos garantidos: recompensa clara, maior com o multiplicador.
   * `banked: false` = combo perdido: seco e curto. Sem `banked` (forma antiga) = degrau do multiplicador subindo.
   */
  _combo(ev, t) {
    const h = this.harmonia(), p = this._passo(h);
    const junto = this.ultimo.trick != null && this.ctx.currentTime - this.ultimo.trick < 0.05;
    let m = null;
    for (const k of ['mult', 'multiplier', 'x', 'level']) if (typeof ev[k] === 'number' && isFinite(ev[k])) { m = ev[k]; break; }

    if (ev.banked === false || ev.lost === true) {
      this.combo = 1; this.cadeia = 0;
      this._calaRetorno(t); this.tocados.perdido++;
      // a queda do combo: um tom que despenca pelos médios (o celular toca) até o grave (o fone toca), seco.
      // Na simulação o combo só se perde na queda, no mesmo instante do impacto (que é ~10 dB mais forte e o
      // encobriria): por isso sai 0,3 s depois, já por cima do mundo submerso.
      const tp = t + 0.3;
      this._tom({ t: tp, f0: 830, f1: 300, dur: 0.18, g: 0.34, onda: 'triangle', dest: 'ui' });
      this._tom({ t: tp, f0: 311, f1: 196, dur: 0.07, g: 0.24, onda: 'triangle', dest: 'ui' });
      this._ruido({ t: tp, f0: 1100, q: 0.9, a: 0.002, d: 0.05, g: 0.24, dest: 'ui' });
      return;
    }
    if (ev.banked === true) {
      const cont = num(ev.count, 1), mult = m == null ? 1 : m;
      const tam = Math.round(clamp(Math.max(mult - 1, (cont - 1) * 0.7), 0, 4));        // 0 = combo de uma manobra só
      const pts = clamp(num(ev.points, 1500) / 6000, 0, 1), g = 0.22 + 0.08 * pts;
      const t0 = t + (junto ? p * 4 : 0), n = 2 + tam;
      this.combo = 1; this.cadeia = 0;
      if (!junto) this._calaRetorno(t);                   // a última manobra não fica soando por baixo do arpejo
      this.ultimo.fechado = this.ctx.currentTime; this.tocados.combo++;
      // arpejo subindo (mais notas com o multiplicador) e acorde final com grave e brilho
      for (let i = 0; i < n; i++) this._malho('sino', this._grau(Math.min(i, 5), h), t0 + i * p, g + i * 0.012, (i / (n - 1) - 0.5) * 0.5, true);
      const tf = t0 + n * p;
      this._malho('sino', this._grau(5, h), tf, g + 0.06, 0, true); this._malho('sino', this._grau(7, h), tf, g + 0.04, 0, true);
      this._malho('marimba', this._tonica(h, 60), tf, g + 0.14, 0, true);
      if (tam >= 1) this._ruido({ t: tf, f0: 9000, q: 2, a: 0.03, d: 0.4 + 0.12 * tam, g: 0.05 + 0.015 * tam, dest: 'ui' });
      return;
    }
    // forma antiga: o multiplicador subiu
    if (m == null) m = num(ev.combo, num(ev.count, this.combo + 1));
    const subiu = m > this.combo;
    this.combo = Math.max(1, Math.round(m));
    if (!subiu || this.combo <= 1) return;
    const t0 = t + (junto ? p * 4 : 0), n = clamp(this.combo - 1, 0, 9);
    this._malho('sino', this._grau(n, h), t0, 0.16);
    this._malho('sino', this._grau(n, h) + 12, t0 + 0.05, 0.2 + Math.min(0.1, n * 0.012));
  }
}

/** Nomes aceitos por audio.ui(nome) → evento de interface. */
export const UI_NOMES = {
  toque: 'ui:tap', tap: 'ui:tap', abrir: 'ui:open', open: 'ui:open', voltar: 'ui:back', back: 'ui:back',
  confirmar: 'ui:confirm', confirm: 'ui:confirm', erro: 'ui:error', error: 'ui:error',
  nivel: 'ui:level', 'nível': 'ui:level', level: 'ui:level', recorde: 'ui:record', record: 'ui:record',
  contagem: 'ui:countdown', countdown: 'ui:countdown',
};
