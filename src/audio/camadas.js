// Camadas contínuas dirigidas pelo SurferState: oceano, onda quebrando, prancha na água (planeio,
// borda, derrapagem), vento, tubo, ar e queda (subaquático). Os nós são criados uma vez e ficam
// tocando; por quadro só mudam ganhos e frequências, sempre com rampa.
import { clamp, smooth, damp } from '../core/math.js';

const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);

/**
 * Função pura: do estado do surfista para os alvos de cada camada (ganhos 0..~1 e frequências em Hz).
 * `m` é a memória de suavização entre quadros. Testável em Node.
 * @param {object|null} st SurferState ou null (fora da onda)
 * @param {{cover:number, a:object, lado:(number|null), porte:number}} m
 *   lado: lado da onda fixado por startRide/setStereo (null = lê st.side); porte: 0 = onda pequena, 1 = grande
 * @param {number} dt segundos reais
 * @param {number} topo frequência de filtro "aberto" (Hz)
 */
export function calcAlvos(st, m, dt, topo = 19000) {
  const a = m.a;
  const fase = st ? st.phase : null;
  const naAgua = fase === 'drop' || fase === 'face' || fase === 'floater';
  const noAr = fase === 'air', sub = fase === 'wipeout', floater = fase === 'floater';
  const speed = st ? Math.max(0, num(st.speed)) : 0;
  const sp = clamp(speed / 13, 0, 1);
  const rail = st ? clamp(Math.abs(num(st.rail)), 0, 1) : 0;
  const g = st ? num(st.gforce, 1) : 1;
  const slide = st ? clamp(num(st.slide), 0, 1) : 0;
  const cd = st ? num(st.curlDist, 30) : 30;
  const prox = !st ? 0 : cd <= 0 ? 1 : Math.exp(-cd / 10);
  const phi = st ? num(st.phi, -1) : -1;
  const quebra = phi < 0 ? 0.35 * smooth(-1.2, 0, phi) : phi < 1 ? 0.6 + 0.4 * phi : Math.max(0.4, 1 - 0.25 * (phi - 1));
  const sig = st ? clamp(num(st.sig, 0.5), 0, 1) : 0;
  const side = m.lado != null ? m.lado : st && st.side > 0 ? 1 : -1;
  const porte = m.porte == null ? 0.5 : m.porte;

  m.cover = damp(m.cover, st && st.covered && !sub ? 1 : 0, 10, dt);
  const cover = m.cover < 0.002 ? 0 : m.cover;
  const depth = st ? clamp(num(st.tubeDepth), 0, 1) : 0;

  a.ativo = st ? 1 : 0;
  a.sub = sub ? 1 : 0;
  a.ar = noAr ? 1 : 0;
  a.agua = naAgua ? 1 : 0;

  // prancha
  a.planeio = naAgua ? 0.1 + 0.9 * Math.pow(sp, 1.4) : 0;
  a.planeioF = 900 + 2600 * sp + (floater ? 900 : 0);
  const carga = 0.3 + 0.7 * clamp((g - 0.7) / 1.9, 0, 1);
  const carve = clamp(Math.pow(rail, 1.25) * carga * smooth(1.5, 5, speed) * 1.25, 0, 1.15);
  a.borda = naAgua ? carve : 0;
  a.bordaF = 1500 + 1500 * Math.min(1, carve);
  a.bordaRug = 0.2 + 0.6 * Math.min(1, carve);
  a.bordaPan = st ? clamp(num(st.rail), -1, 1) * 0.25 * side : 0;
  a.derrapa = naAgua ? Math.pow(slide, 1.1) : 0;
  a.derrapaF = 650 + 950 * slide;

  // vento: cresce com a velocidade; no ar é o som principal; no tubo e debaixo d'água some
  a.vento = !st || sub ? 0 : (noAr ? 0.27 + 0.36 * sp : 0.05 + 0.6 * Math.pow(sp, 1.7)) * (1 - 0.5 * cover);
  a.ventoF = 380 + 950 * sp + (noAr ? 350 : 0);

  // a onda quebrando: perto do curl e com a seção estourando
  const duckAr = noAr ? 0.35 : 1;
  // dentro do tubo o ronco do lábio assume; debaixo d'água a onda vira um fundo distante
  a.estrondo = st ? (0.08 + 0.92 * prox * (0.55 + 0.45 * sig)) * duckAr * (0.75 + 0.5 * porte) * (1 - 0.45 * cover) * (sub ? 0.45 : 1) : 0;
  a.estrondoF = (150 + 170 * prox) * (1.15 - 0.3 * porte);
  a.espuma = st ? clamp(prox * (0.3 + 0.7 * quebra) + (st.inFoam ? 0.45 : 0) + (floater ? 0.35 : 0), 0, 1.3) * duckAr * (0.85 + 0.3 * porte) : 0;
  a.espumaF = 1700 + 2300 * quebra;
  a.ondaPan = st ? -side * clamp(cd / 14, 0, 1) * 0.6 : 0;
  a.oceano = noAr ? 0.5 : 1;

  // tubo: mundo abafado e ressonante, mais fechado quanto mais fundo. "Abafado" que sobrevive a um alto-falante
  // de celular não é grave puro: é passa-baixas em ~900–1250 Hz com pico de ressonância, rugido de médios e o eco
  // curto das paredes. Quem está de fone continua ouvindo o grave por baixo.
  const tuboF = 1250 * Math.pow(2, -0.45 * depth);
  a.tubo = cover;
  a.corte = Math.exp(Math.log(topo) + (Math.log(tuboF) - Math.log(topo)) * cover);
  a.corteQ = 0.707 + cover * (0.9 + 1.5 * depth);
  a.res = cover * (0.3 + 0.7 * depth);
  a.eco = cover * (0.5 + 0.5 * depth);
  a.ronco = cover * (0.45 + 0.55 * depth) * (0.8 + 0.4 * porte);

  // queda: tudo debaixo d'água — corpo grave para o fone, "caixa" em 700 Hz e bolhas em 1–3 kHz para o celular
  if (sub) { a.corte = 700; a.corteQ = 1.7; a.eco = 0; a.agua = 0; a.planeio = 0; a.borda = 0; a.derrapa = 0; }
  a.rumor = sub ? 1 : 0;
  a.bolhas = sub ? 1 : 0;
  return a;
}

export function novaMemoria() { return { cover: 0, a: {}, lado: null, porte: 0.5 }; }

/** Parâmetro com alvo: só agenda rampa quando o valor muda de verdade. */
class Alvo {
  constructor(param, v) { this.p = param; this.v = v; param.value = v; }
  set(v, t, tc) {
    if (!(v === v)) return;                                    // NaN nunca chega ao grafo
    if (Math.abs(v - this.v) <= 0.004 * Math.max(0.05, Math.abs(this.v))) return;
    this.v = v;
    this.p.setTargetAtTime(v, t, tc);
  }
}

export class Camadas {
  /**
   * @param {BaseAudioContext} ctx
   * @param {object} ruidos buffers {brancoM, rosaM, marromM, rosaS, marromS, bolhas}
   * @param {object} nos barras: amb/ambDireto (volume de ambiente), sfx (volume de efeitos), direto (sem volume),
   *   pos (saída do filtro do mundo, alimenta a ressonância do tubo), lp1/lp2 (filtro do mundo)
   * @param {(pan:number)=>AudioNode} makePan
   */
  constructor(ctx, ruidos, nos, makePan) {
    this.ctx = ctx; this.nos = nos;
    this.topo = Math.min(19000, ctx.sampleRate * 0.43);
    this.mem = novaMemoria();
    this.trims = {};
    this.fontes = [];
    const G = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const F = (type, f, q = 0.707) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    let k = 0;
    const fonte = (buf, rate = 1) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate;
      s.start(0, (buf.duration * ((k++ * 0.381966) % 1)));
      this.fontes.push(s); return s;
    };
    const lfo = (hz, tipo = 'sine') => { const o = ctx.createOscillator(); o.type = tipo; o.frequency.value = hz; o.start(); this.fontes.push(o); return o; };
    const trim = (nome, v, dest) => { const g = G(v); g.connect(dest); (this.trims[nome] = this.trims[nome] || []).push({ g, base: v }); return g; };
    const cadeia = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };

    // ---------------- oceano: cama grave + chiado de arrebentação distante, respirando devagar
    const tOce = trim('oceano', 0.17, nos.amb);
    const ocG = G(1); this.oceano = new Alvo(ocG.gain, 1); ocG.connect(tOce);
    const sw1 = G(1), sw2 = G(1);
    cadeia(fonte(ruidos.marromS, 0.9), F('highpass', 70, 0.6), F('lowpass', 480, 0.5), sw1, G(0.8), ocG);
    const ocBP = F('bandpass', 1500, 0.45);
    cadeia(fonte(ruidos.rosaS, 1.0), ocBP, sw2, G(1.4), ocG);
    const l1 = lfo(0.083), l2 = lfo(0.137), l3 = lfo(0.049);
    const d1 = G(0.32), d2 = G(0.42), d3 = G(420), d4 = G(0.18);
    l1.connect(d1); d1.connect(sw1.gain); l2.connect(d2); d2.connect(sw2.gain);
    l3.connect(d3); d3.connect(ocBP.frequency); l3.connect(d4); d4.connect(sw2.gain);

    // ---------------- a onda quebrando: estrondo grave + chiado de espuma, com posição estéreo
    const tOnda = trim('onda', 0.36, nos.amb);
    this.ondaPan = makePan(0); this.ondaPan.connect(tOnda);
    this.ondaPanAlvo = this.ondaPan.pan ? new Alvo(this.ondaPan.pan, 0) : null;
    // o estrondo tem um braço em 400–800 Hz para existir em alto-falante de celular (abaixo de ~450 Hz ele não toca)
    const esSrc = fonte(ruidos.marromM, 1.0);
    const esF = F('lowpass', 200, 0.8), esF2 = F('bandpass', 560, 0.7), esMid = G(2.4), esSoma = G(1), esSw = G(1), esG = G(0);
    esSrc.connect(esF); esF.connect(esSoma); esSrc.connect(esF2); esF2.connect(esMid); esMid.connect(esSoma);
    cadeia(esSoma, esSw, esG, G(1.3), this.ondaPan);
    const epHP = F('highpass', 700, 0.6), epLP = F('lowpass', 3000, 0.6), epG = G(0);
    cadeia(fonte(ruidos.brancoM, 0.82), epHP, epLP, epG, G(1.5), this.ondaPan);
    const lEs = lfo(0.31), dEs = G(0.14); lEs.connect(dEs); dEs.connect(esSw.gain);
    this.estrondo = new Alvo(esG.gain, 0); this.estrondoF = new Alvo(esF.frequency, 200);
    this.espuma = new Alvo(epG.gain, 0); this.espumaF = new Alvo(epLP.frequency, 3000);

    // ---------------- prancha na água
    const tPr = trim('prancha', 0.6, nos.sfx);
    const agua = G(0); agua.connect(tPr); this.agua = new Alvo(agua.gain, 0);
    const plF = F('bandpass', 1500, 0.8), plG = G(0);
    cadeia(fonte(ruidos.rosaM, 1.07), plF, plG, G(1.6), agua);
    this.planeio = new Alvo(plG.gain, 0); this.planeioF = new Alvo(plF.frequency, 1500);
    // borda: ruído branco passa-alta com pico ressonante, amplitude "rasgada" por ruído lento
    const boHP = F('highpass', 1500, 0.9), boPk = F('peaking', 3000, 1.2), boLP = F('lowpass', 9000, 0.6), boG = G(0);
    boPk.gain.value = 8;
    this.bordaPan = makePan(0); this.bordaPan.connect(agua);
    this.bordaPanAlvo = this.bordaPan.pan ? new Alvo(this.bordaPan.pan, 0) : null;
    cadeia(fonte(ruidos.brancoM, 1.0), boHP, boPk, boLP, boG, G(0.9), this.bordaPan);
    const rugF = F('lowpass', 55, 0.5), rugG = G(0);
    cadeia(fonte(ruidos.brancoM, 0.37), rugF, rugG); rugG.connect(boG.gain);
    this.borda = new Alvo(boG.gain, 0); this.bordaF = new Alvo(boHP.frequency, 1500);
    this.bordaPk = new Alvo(boPk.frequency, 3000); this.bordaRug = new Alvo(rugG.gain, 0);
    // derrapagem: faixa média borbulhante
    const deF = F('bandpass', 900, 1.6), deG = G(0), deAM = G(1);
    cadeia(fonte(ruidos.brancoM, 0.61), deF, deAM, deG, G(1.4), agua);
    const lDe = lfo(27, 'triangle'), dDe = G(0.45); lDe.connect(dDe); dDe.connect(deAM.gain);
    this.derrapa = new Alvo(deG.gain, 0); this.derrapaF = new Alvo(deF.frequency, 900);

    // ---------------- vento
    const tVe = trim('vento', 0.52, nos.amb);
    const veF = F('bandpass', 600, 1.0), veG = G(0);
    cadeia(fonte(ruidos.rosaM, 1.31), veF, veG, G(1.5), tVe);
    const lVe = lfo(0.41), dVe = G(70); lVe.connect(dVe); dVe.connect(veF.frequency);
    this.vento = new Alvo(veG.gain, 0); this.ventoF = new Alvo(veF.frequency, 600);

    // ---------------- tubo: ronco do lábio (fora do filtro do mundo) + ressonância de canudo
    const tTu = trim('tubo', 0.18, nos.ambDireto);
    const roG = G(0), roSw = G(1);
    const roSrc = cadeia(fonte(ruidos.marromM, 0.71), F('highpass', 70, 0.7)), roGrave = G(0.6), roMid = G(2.8);
    cadeia(roSrc, F('lowpass', 260, 0.9), roGrave, roSw);
    cadeia(roSrc, F('bandpass', 430, 0.9), roMid, roSw);
    // rugido de médios (700–1100 Hz), trêmulo: é a parte do ronco que um alto-falante de celular reproduz
    const roAlto = G(1.5);
    cadeia(fonte(ruidos.rosaM, 0.83), F('bandpass', 880, 1.1), roAlto, roSw);
    for (const [hz, prof] of [[5.3, 0.3], [8.1, 0.22]]) { const d = G(prof * 1.5); lfo(hz).connect(d); d.connect(roAlto.gain); }
    cadeia(roSw, roG, G(2.2), tTu);
    const lRo = lfo(0.67), dRo = G(0.22); lRo.connect(dRo); dRo.connect(roSw.gain);
    this.ronco = new Alvo(roG.gain, 0);
    // a ressonância já chega com os volumes aplicados (vem do mundo filtrado): sai sem volume
    const send = G(0), resOut = G(0.5); resOut.connect(trim('tubo', 0.45, nos.direto));
    nos.pos.connect(send);
    for (const [ms, fb] of [[7.3, 0.6], [11.9, 0.58], [17.1, 0.55]]) {
      const d = ctx.createDelay(0.05); d.delayTime.value = Math.max(ms / 1000, 140 / ctx.sampleRate);
      const lp = F('lowpass', 2300, 0.5), g = G(fb);
      send.connect(d); d.connect(lp); lp.connect(g); g.connect(d); lp.connect(resOut);
    }
    this.res = new Alvo(send.gain, 0);
    // eco curto da cavidade: o que soa lá dentro (prancha, spray, a própria onda) volta das paredes em 40–80 ms
    const ecoIn = G(0), ecoOut = G(1); ecoOut.connect(trim('tubo', 0.55, nos.direto));
    nos.pos.connect(ecoIn);
    const eA = ctx.createDelay(0.2), eB = ctx.createDelay(0.2); eA.delayTime.value = 0.043; eB.delayTime.value = 0.079;
    const fA = F('bandpass', 1150, 0.8), fB = F('bandpass', 900, 0.8), gA = G(0.3), gB = G(0.26);
    ecoIn.connect(eA); eA.connect(fA); fA.connect(ecoOut); fA.connect(gA); gA.connect(eB);
    ecoIn.connect(eB); eB.connect(fB); fB.connect(ecoOut); fB.connect(gB); gB.connect(eA);
    this.eco = new Alvo(ecoIn.gain, 0);

    // ---------------- debaixo d'água: rumor grave e bolhas
    const tSub = trim('submerso', 0.075, nos.ambDireto);
    const ruG = G(0);
    const ruSrc = cadeia(fonte(ruidos.marromM, 0.52), F('highpass', 50, 0.7)), ruGrave = G(0.5), ruMid = G(3.0);
    cadeia(ruSrc, F('lowpass', 140, 0.8), ruGrave, ruG);
    cadeia(ruSrc, F('bandpass', 310, 1.1), ruMid, ruG);
    cadeia(ruSrc, F('bandpass', 660, 1.0), G(3.4), ruG);          // o corpo que chega a um alto-falante pequeno
    cadeia(ruG, G(3.2), tSub);
    const buG = G(0);
    cadeia(buG, G(5.5), tSub);
    this._buG = buG; this._ctxBolhas = ctx; this._temBolhas = false;
    if (ruidos.bolhas) this.poeBolhas(ruidos.bolhas);
    this.rumor = new Alvo(ruG.gain, 0); this.bolhas = new Alvo(buG.gain, 0);

    // ---------------- filtro do mundo (tubo e água)
    this.corte1 = new Alvo(nos.lp1.frequency, this.topo); this.corte2 = new Alvo(nos.lp2.frequency, this.topo);
    this.corteQ = new Alvo(nos.lp2.Q, 0.707);
    nos.lp1.Q.value = 0.707;
    this.ult = calcAlvos(null, this.mem, 0, this.topo);
  }

  /** Ganho de uma camada para a bancada (solo/mudo). */
  trim(nome, v) {
    for (const tr of this.trims[nome] || []) tr.g.gain.setTargetAtTime(tr.base * v, this.ctx.currentTime, 0.03);
  }

  /** Onda nova: zera o que é por onda (tubo) e fixa lado e porte. */
  novaOnda(lado, porte, t) {
    this.mem.lado = lado == null ? null : lado > 0 ? 1 : -1;
    this.mem.porte = porte == null ? 0.5 : clamp(porte, 0, 1);
    return this.soltar(t);
  }

  /** Solta tudo o que depende do surfista, de uma vez: nada fica preso se os quadros pararem de chegar. */
  soltar(t) {
    this.mem.cover = 0;
    return this.frame(null, 0.05, t);
  }

  /** Aplica o estado do quadro. t = ctx.currentTime. */
  frame(st, dt, t) {
    const a = calcAlvos(st, this.mem, dt, this.topo);
    this.ult = a;
    const sub = a.sub;
    this.oceano.set(a.oceano, t, 0.12);
    this.agua.set(a.agua, t, a.agua ? 0.03 : 0.02);
    this.planeio.set(a.planeio, t, 0.07); this.planeioF.set(a.planeioF, t, 0.1);
    this.borda.set(a.borda, t, 0.035); this.bordaF.set(a.bordaF, t, 0.05);
    this.bordaPk.set(a.bordaF * 1.85, t, 0.05); this.bordaRug.set(a.borda * a.bordaRug, t, 0.05);
    if (this.bordaPanAlvo) this.bordaPanAlvo.set(a.bordaPan, t, 0.08);
    this.derrapa.set(a.derrapa, t, 0.04); this.derrapaF.set(a.derrapaF, t, 0.06);
    this.vento.set(a.vento, t, a.ar ? 0.05 : 0.12); this.ventoF.set(a.ventoF, t, 0.12);
    this.estrondo.set(a.estrondo, t, 0.15); this.estrondoF.set(a.estrondoF, t, 0.2);
    this.espuma.set(a.espuma, t, 0.1); this.espumaF.set(a.espumaF, t, 0.15);
    if (this.ondaPanAlvo) this.ondaPanAlvo.set(a.ondaPan, t, 0.25);
    const tcCorte = sub ? 0.045 : this.subAntes ? 0.28 : 0.085;
    this.corte1.set(a.corte, t, tcCorte); this.corte2.set(a.corte, t, tcCorte); this.corteQ.set(a.corteQ, t, 0.1);
    this.res.set(a.res, t, 0.1); this.eco.set(a.eco || 0, t, 0.1); this.ronco.set(a.ronco, t, 0.12);
    this.rumor.set(a.rumor, t, sub ? 0.06 : 0.25); this.bolhas.set(a.bolhas, t, sub ? 0.1 : 0.3);
    this.subAntes = sub;
    return a;
  }

  /** Liga o laço de bolhas. Pode vir depois: é o buffer mais caro de sintetizar e só faz falta na primeira queda. */
  poeBolhas(buf) {
    if (this._temBolhas || !buf) return;
    this._temBolhas = true;
    const s = this._ctxBolhas.createBufferSource(); s.buffer = buf; s.loop = true;
    s.connect(this._buG); s.start(0);
    this.fontes.push(s);
  }

  parar() { for (const f of this.fontes) { try { f.stop(); } catch (e) { /* já parado */ } } }
}
