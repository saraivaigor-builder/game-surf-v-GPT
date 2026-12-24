// Bancada de áudio: botões para cada camada, evento e faixa; controles simulando o SurferState;
// e o laboratório de medição offline usado pelos testes (window.__lab).
import { createAudio } from '../src/audio/engine.js';
import { estadoBase, validarDetector } from '../src/audio/medicao.js';
import { ROTEIROS, CAMADAS, medir } from '../src/audio/roteiros.js';
import { FAIXAS, partitura } from '../src/audio/faixas.js';
import { BEACHES } from '../src/data/beaches.js';
// simulação real (só leitura): a bancada roda ondas de robô para alimentar o motor com os eventos de verdade
import { Ride, DT } from '../src/sim/ride.js';
import { makeWaveSpec } from '../src/sim/wave.js';
import { makeBot } from '../src/sim/bots.js';
import { PEAKS } from '../src/sim/constants.js';

const $ = (id) => document.getElementById(id);
const audio = createAudio();
window.audio = audio;
window.__lab = { medir, roteiros: () => Object.keys(ROTEIROS), ROTEIROS, FAIXAS, partitura, estadoBase, validarDetector, praias: BEACHES.map((b) => ({ id: b.id, region: b.region })) };

/**
 * Onda de robô com a SIMULAÇÃO REAL alimentando o motor de áudio, do jeito que o jogo faz (src/app/game.js):
 * a cada quadro de 1/60 s a simulação anda dois passos de 1/120 s, os eventos de `drainEvents()` vão para
 * `audio.onEvent` e o estado do surfista para `audio.frame`. No fim: `endRide()` e cena de resultado.
 *   modo 'cheio'   — tudo, nos volumes padrão do jogo, com música: é o que o jogador ouve.
 *   modo 'retorno' — só o retorno musical: camadas mudas, música inaudível (só para dar o tom) e apenas os eventos
 *                    `trick`/`combo` repassados. O que sobra no áudio é exatamente o que cada manobra/combo real tocou.
 */
function ondaDeRobo(o = {}) {
  const pico = o.pico || 'cheia', robo = o.robo || 'variado', seed = o.seed == null ? 5 : o.seed, modo = o.modo || 'cheio';
  const nova = () => new Ride({ wave: makeWaveSpec(PEAKS[pico], seed), seed, assist: o.assist == null ? 0.65 : o.assist, side: o.lado || 1 });
  // `larga: n` — o robô surfa direito até a n-ésima manobra que conta e aí aponta para o lábio e não corrige mais:
  // é o jeito de a simulação emitir, sozinha, a queda com combo aberto (`combo` com `banked: false`). Em 360 ondas
  // de robô sem isso, nenhuma perdeu combo.
  const piloto = () => {
    const b = makeBot(robo); let k = 0, tLarga = null;
    return {
      intent: (st) => (tLarga != null && st.t > tLarga ? { steerX: 0.2, steerY: 1, action: false } : b(st)),
      viu: (ev) => { if (o.larga && tLarga == null && ev.type === 'trick' && ev.family !== 'cavada' && ++k === o.larga) tLarga = ev.t + 0.15; },
    };
  };
  // primeira passada, sem áudio: só para saber quanto dura a onda (a simulação é determinística)
  let passos = 0;
  { const r = nova(), b = piloto(); while (!r.done && passos < 80 / DT) { r.step(b.intent(r.state)); for (const ev of r.drainEvents()) b.viu(ev); passos++; } }
  const durOnda = passos * DT, dur = Math.min(o.dur || durOnda + 3.5, 90);
  let ride = null;
  const roteiro = {
    desc: `onda de robô (${robo}, pico ${pico}, semente ${seed}${o.larga ? ', larga a mão depois da ' + o.larga + 'ª manobra' : ''}) — ${modo === 'retorno' ? 'só o retorno de manobra e combo' : 'mix completo nos volumes padrão'}`,
    dur, fabrica: true,
    prepara: (a) => {
      a.setScene('onda');
      if (modo === 'retorno') { a.setVolumes({ music: 0.0001, sfx: 1, ambience: 1 }); for (const c of CAMADAS) a.debug.trim(c, 0); }
      else a.setVolumes({ music: 0.6, sfx: 0.9, ambience: 0.8 });
      a.startRide(ride);
      a.music.play(o.faixa || 'arrebentacao');
    },
    quadro: () => {
      ride = nova();
      const bot = piloto(), evs = [], cont = {}, vozes = [];
      let acabou = false, fimAudio = null, quedaAudio = null;
      // `lote: n` imita um aparelho lento: a simulação só anda (e só entrega eventos) a cada n quadros de áudio, 2·n
      // passos de uma vez — com lote 4 é um jogo a 15 quadros/s, e vários eventos chegam no mesmo quadro.
      const lote = Math.max(1, o.lote || 1); let q = 0;
      const f = (a, t) => {
        vozes.push(a.debug.grafo.evs.ativos);
        if (acabou) return null;
        if (q++ % lote) return ride.state;
        for (let k = 0; k < 2 * lote && !ride.done; k++) ride.step(bot.intent(ride.state));
        for (const ev of ride.drainEvents()) {
          bot.viu(ev);
          cont[ev.type] = (cont[ev.type] || 0) + 1;
          if (ev.type === 'wipeout') quedaAudio = t;
          const musical = ev.type === 'trick' || ev.type === 'combo';
          if (musical) evs.push({ tipo: ev.type, tA: t, t: ev.t, id: ev.id, familia: ev.family, pontos: ev.points, q: ev.quality, repete: ev.repeat, suja: !!ev.dirty, fechou: ev.banked, mult: ev.mult, n: ev.count });
          if (modo !== 'retorno' || musical) a.onEvent(ev);
        }
        if (ride.done) { acabou = true; fimAudio = t; a.endRide(); a.setScene('resultado'); return null; }
        return ride.state;
      };
      f.relato = ({ nivel, audio: a }) => {
        const r1 = (x) => (x == null ? null : Math.round(x * 100) / 100);
        const tr = evs.filter((e) => e.tipo === 'trick'), man = tr.filter((e) => e.familia !== 'cavada'), cav = tr.filter((e) => e.familia === 'cavada');
        const fechados = evs.filter((e) => e.tipo === 'combo' && e.fechou === true), perdidos = evs.filter((e) => e.tipo === 'combo' && e.fechou === false);
        // o que cada evento real tocou: nível nos 300 ms seguintes (só faz sentido no modo 'retorno')
        const som = (e, d = 0.3) => { const s = nivel(e.tA + 0.004, e.tA + d); return { ...e, tA: r1(e.tA), t: r1(e.t), q: r1(e.q), rmsDb: s.rmsDb, picoDb: s.picoDb }; };
        // a janela de 2 s com mais manobras (cavadas incluídas) e a com mais manobras que contam
        const densa = (l) => { let m = { n: 0, t0: 0 }; for (let i = 0; i < l.length; i++) { let k = 0; for (let j = i; j < l.length && l[j].tA - l[i].tA <= 2; j++) k++; if (k > m.n) m = { n: k, t0: l[i].tA }; } return m; };
        const janela = (l) => {
          const d = densa(l); if (!d.n) return null;
          const s = nivel(d.t0, d.t0 + 2.6), i0 = Math.floor(d.t0 * 60), i1 = Math.min(vozes.length, Math.ceil((d.t0 + 2.6) * 60));
          let vz = 0; for (let i = i0; i < i1; i++) if (vozes[i] > vz) vz = vozes[i];
          return { t0: r1(d.t0), eventos: d.n, ids: l.filter((e) => e.tA >= d.t0 && e.tA - d.t0 <= 2).map((e) => e.id), rmsDb: s.rmsDb, picoDb: s.picoDb, estalos: s.estalos.cont, vozesMax: vz };
        };
        let vzMax = 0; for (const v of vozes) if (v > vzMax) vzMax = v;
        return {
          pico, robo, seed, modo, lote, duracaoOnda: r1(durOnda), fimAudio: r1(fimAudio), quedaAudio: r1(quedaAudio), fim: ride.stats.end, pontos: ride.score.points,
          eventos: cont, manobras: man.length, cavadas: cav.length, combosFechados: fechados.length, combosPerdidos: perdidos.length,
          tocados: { ...a.debug.grafo.evs.tocados }, vozesMax: vzMax,
          somManobras: man.map((e) => som(e)), somCavadas: cav.map((e) => som(e, 0.2)), somCombos: fechados.concat(perdidos).map((e) => som(e, e.fechou ? 0.6 : 0.9)),
          janelaTodas: janela(tr), janelaManobras: janela(man),
        };
      };
      return f;
    },
    trechos: { onda: [0.5, Math.min(durOnda, dur)], tudo: [0.5, dur] },
  };
  return roteiro;
}
// dois roteiros fixos (aparecem na lista da bancada) e a porta para os testes pedirem outras ondas
ROTEIROS['robo:retorno'] = ondaDeRobo({ modo: 'retorno' });
ROTEIROS['robo:cheio'] = ondaDeRobo({ modo: 'cheio' });
ROTEIROS['robo:queda'] = ondaDeRobo({ modo: 'cheio', pico: 'cavada', seed: 1, larga: 3 });
window.__lab.robo = (o = {}, m = {}) => {
  const nome = `robo:${o.modo || 'cheio'}:${o.pico || 'cheia'}:${o.robo || 'variado'}:${o.seed == null ? 5 : o.seed}:${o.larga || 0}:${o.lote || 1}`;
  if (!ROTEIROS[nome]) ROTEIROS[nome] = ondaDeRobo(o);
  return medir(nome, m);
};
window.__erros = [];
window.addEventListener('error', (e) => window.__erros.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => window.__erros.push(String(e.reason)));

function botao(pai, texto, fn) {
  const b = document.createElement('button'); b.textContent = texto; b.addEventListener('click', () => { audio.unlock(); fn(b); });
  pai.appendChild(b); return b;
}

// ------------------------------------------------------------ motor
let analisador = null, amostras = null, picoSeg = 0;
$('ativar').addEventListener('click', () => {
  const ok = audio.unlock();
  $('ativar').textContent = ok ? 'Áudio ativo' : 'Sem áudio neste aparelho';
  const g = audio.debug.grafo;
  if (g && !analisador) {
    analisador = audio.debug.ctx.createAnalyser(); analisador.fftSize = 2048;
    g.saida.connect(analisador); amostras = new Float32Array(analisador.fftSize);
  }
});
$('suspender').addEventListener('click', () => audio.suspend());
$('retomar').addEventListener('click', () => audio.resume());
// três volumes independentes: música, efeitos (manobras, pouso, queda, interface) e ambiente (mar, onda, vento, tubo)
const VOL = { volM: 'music', volE: 'sfx', volA: 'ambience' };
function aplicaVolumes() {
  const v = {};
  for (const id in VOL) { v[VOL[id]] = Number($(id).value); $(id).parentElement.querySelector('output').textContent = Number($(id).value).toFixed(2); }
  audio.setVolumes(v);
}
for (const id in VOL) $(id).addEventListener('input', aplicaVolumes);
function poeVolumes(m, e, a) { $('volM').value = m; $('volE').value = e; $('volA').value = a; aplicaVolumes(); }
$('volJogo').addEventListener('click', () => poeVolumes(0.6, 0.9, 0.8));
$('volCheio').addEventListener('click', () => poeVolumes(1, 1, 1));
aplicaVolumes();
// Modelo de alto-falante de celular AO VIVO, para um humano ouvir em fone o que o modelo das medições deixa passar:
// a saída do motor passa por soma mono e passa-altas Butterworth de 4ª ordem em 450 Hz (duas seções de 2ª ordem,
// Q 0,5412 e 1,3066 — no BiquadFilterNode o Q de passa-altas é em dB). É um modelo; não substitui o aparelho.
let celNos = null;
function modeloAoVivo(liga) {
  const g = audio.debug.grafo, ctx = audio.debug.ctx;
  if (!g || !ctx) return false;
  if (!celNos || celNos.ctx !== ctx) {
    const mono = ctx.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
    const a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter();
    a.type = b.type = 'highpass'; a.frequency.value = b.frequency.value = 450;
    a.Q.value = 20 * Math.log10(0.54119610); b.Q.value = 20 * Math.log10(1.30656296);
    mono.connect(a); a.connect(b);
    celNos = { ctx, mono, fim: b };
  }
  try { g.saida.disconnect(); celNos.fim.disconnect(); } catch (e) { /* nada ligado ainda */ }
  if (liga) { g.saida.connect(celNos.mono); celNos.fim.connect(ctx.destination); } else g.saida.connect(ctx.destination);
  return true;
}
window.__lab.modeloAoVivo = modeloAoVivo;
$('celular').addEventListener('change', () => { audio.unlock(); if (!modeloAoVivo($('celular').checked)) $('celular').checked = false; });
const cenas = {};
for (const c of audio.scenes) cenas[c] = botao($('cenas'), c, () => { audio.setScene(c); marcaCena(c); });
function marcaCena(c) { for (const k in cenas) cenas[k].classList.toggle('on', k === c); }
marcaCena('menu');

// ------------------------------------------------------------ trilha
const btFaixa = {};
for (const f of audio.music.list()) {
  btFaixa[f.id] = botao($('faixas'), f.nome, () => { audio.music.play(f.id); });
  btFaixa[f.id].title = `${f.estilo} · ${f.bpm} bpm · ${f.tom}`;
}
$('proxima').addEventListener('click', () => { audio.unlock(); audio.music.next(); });
$('pararMusica').addEventListener('click', () => audio.music.stop());
for (const b of BEACHES) { const o = document.createElement('option'); o.value = b.id; o.textContent = `${b.name || b.id} (${b.region})`; $('praia').appendChild(o); }
function mostraPick() {
  const linhas = ['menu', 'surf', 'resultado'].map((m) => `${m}: ${audio.music.pick(m, $('praia').value)}`);
  $('infoPick').textContent = linhas.join(' · ');
}
$('praia').addEventListener('change', mostraPick); mostraPick();
$('sugerir').addEventListener('click', () => { audio.unlock(); audio.music.play(audio.music.pick($('momento').value, $('praia').value)); });

// ------------------------------------------------------------ estado simulado
const CTRL = [
  ['speed', 'speed (m/s)', 0, 16, 0.1, 8], ['rail', 'rail', -1, 1, 0.01, 0.05], ['gforce', 'gforce (g)', 0, 4, 0.05, 1],
  ['slide', 'slide', 0, 1, 0.01, 0], ['curlDist', 'curlDist (m)', -5, 40, 0.5, 8], ['phi', 'phi', -2, 3, 0.05, -0.5],
  ['sig', 'sig', 0, 1, 0.01, 0.6], ['tubeDepth', 'tubeDepth', 0, 1, 0.01, 0],
];
const inp = {};
for (const [k, nome, min, max, step, v] of CTRL) {
  const l = document.createElement('label');
  l.innerHTML = `${nome} <input type="range" min="${min}" max="${max}" step="${step}" value="${v}"><output>${v}</output>`;
  inp[k] = l.querySelector('input'); const out = l.querySelector('output');
  inp[k].addEventListener('input', () => { out.textContent = inp[k].value; });
  $('sliders').appendChild(l);
}
function poe(o) {
  for (const k in o) {
    if (inp[k]) { inp[k].value = o[k]; inp[k].dispatchEvent(new Event('input')); } else if (k === 'phase') $('phase').value = o[k];
    else if (k === 'covered' || k === 'inFoam') $(k).checked = !!o[k];
  }
  $('enviar').checked = true;
}
const PRESETS = {
  'planeio': { phase: 'face', speed: 9, rail: 0.04, gforce: 1, slide: 0, curlDist: 12, phi: -0.5, covered: false, tubeDepth: 0, inFoam: false },
  'curva forte': { phase: 'face', speed: 10, rail: 0.95, gforce: 3, slide: 0.1, curlDist: 6, phi: -0.2, covered: false, tubeDepth: 0 },
  'derrapagem': { phase: 'face', speed: 8, rail: 0.5, gforce: 1.6, slide: 0.9, curlDist: 8, covered: false },
  'curl em cima': { phase: 'face', speed: 9, rail: 0.2, curlDist: 1, phi: 0.6, sig: 1, covered: false },
  'tubo raso': { phase: 'face', speed: 10, rail: 0.15, curlDist: 3, phi: 0.4, sig: 1, covered: true, tubeDepth: 0.2 },
  'tubo fundo': { phase: 'face', speed: 10, rail: 0.15, curlDist: 2, phi: 0.4, sig: 1, covered: true, tubeDepth: 0.85 },
  'aéreo': { phase: 'air', speed: 9, rail: 0, gforce: 0, covered: false, slide: 0 },
  'floater': { phase: 'floater', speed: 7, rail: 0.1, curlDist: 2, phi: 1.2, covered: false },
  'queda': { phase: 'wipeout', speed: 2, curlDist: -1, inFoam: true, covered: false },
};
for (const k in PRESETS) botao($('presets'), k, () => poe(PRESETS[k]));
botao($('presets'), 'fora da onda', () => { $('enviar').checked = false; });
// por onda: startRide zera o que é da onda (tubo, vento, borda, combo) e fixa lado e porte; endRide solta tudo
$('startRide').addEventListener('click', () => {
  audio.unlock();
  audio.startRide({ side: Number($('side').value), wave: { height: Number($('altura').value) } });
  audio.setScene('onda'); marcaCena('onda');
});
$('endRide').addEventListener('click', () => audio.endRide());
// setStereo(v): lado da TELA em que o curl aparece (+1 direita, −1 esquerda); vazio = deduzido do lado da onda
$('estereo').addEventListener('change', () => audio.setStereo($('estereo').value === '' ? null : Number($('estereo').value)));

function estadoDaTela() {
  if (!$('enviar').checked) return null;
  const o = {};
  for (const k in inp) o[k] = Number(inp[k].value);
  return estadoBase({ ...o, phase: $('phase').value, covered: $('covered').checked, inFoam: $('inFoam').checked, side: Number($('side').value) });
}

// ------------------------------------------------------------ camadas
botao($('camadas'), 'todas', () => { for (const c of CAMADAS) audio.debug.trim(c, 1); });
for (const c of CAMADAS) {
  botao($('camadas'), 'solo ' + c, () => { for (const k of CAMADAS) audio.debug.trim(k, k === c ? 1 : 0); });
  botao($('camadas'), 'mudo ' + c, () => audio.debug.trim(c, 0));
}

// ------------------------------------------------------------ eventos
const EV = [
  ['takeoff', { type: 'takeoff' }], ['turn fraca', { type: 'turn', power: 0.25, dir: 1 }], ['turn média', { type: 'turn', power: 0.6, dir: -1 }],
  ['turn forte', { type: 'turn', power: 1, dir: 1 }], ['pump', { type: 'pump', quality: 0.8, gain: 1 }], ['lip', { type: 'lip', quality: 0.9, late: 0.2 }],
  ['launch', { type: 'launch' }], ['grab', { type: 'grab' }], ['land limpo', { type: 'land', quality: 0.95, airTime: 0.9, airHeight: 1.6 }],
  ['land ruim', { type: 'land', quality: 0.15, airTime: 0.7, airHeight: 1.2 }], ['land perdido', { type: 'land', quality: 0, airHeight: 1.2 }],
  ['tubeIn', { type: 'tubeIn' }], ['tubeOut limpo', { type: 'tubeOut', time: 3.5, clean: true }],
  ['tubeOut sujo', { type: 'tubeOut', time: 1, clean: false }], ['floaterIn', { type: 'floaterIn' }], ['floaterOut limpo', { type: 'floaterOut', clean: true }],
  ['floaterOut sujo', { type: 'floaterOut', clean: false }], ['wipeout', { type: 'wipeout', cause: 'labio', speed: 9 }],
  ['end (kickout)', { type: 'end', reason: 'kickout' }], ['end (wipeout)', { type: 'end', reason: 'wipeout' }], ['turnEnd (mudo)', { type: 'turnEnd', kind: 'carve' }],
];
for (const [nome, ev] of EV) botao($('eventos'), nome, () => audio.onEvent({ ...ev, t: 0 }));
// manobras: o grau da nota sobe a cada manobra do mesmo combo; fechar o combo premia, perder soa seco
let serie = 0;
const MAN = [
  ['trick comum', { name: 'cutback', family: 'carve', quality: 0.4, points: 300 }], ['trick boa', { name: 'snap', family: 'top', quality: 0.7, points: 700 }],
  ['trick excelente', { name: 'aéreo 360', family: 'air', quality: 0.95, points: 1500 }],
];
for (const [nome, ev] of MAN) botao($('manobras'), nome, () => { serie++; audio.onEvent({ type: 'trick', ...ev }); });
botao($('manobras'), 'combo fechado', () => { audio.onEvent({ type: 'combo', banked: true, mult: Math.max(1, serie), count: Math.max(1, serie), points: 900 * Math.max(1, serie) }); serie = 0; });
botao($('manobras'), 'combo perdido', () => { audio.onEvent({ type: 'combo', banked: false, mult: Math.max(1, serie), count: serie, points: 0 }); serie = 0; });
for (const n of ['toque', 'abrir', 'voltar', 'confirmar', 'erro', 'nivel', 'recorde']) botao($('ui'), n, () => audio.ui(n));
botao($('ui'), 'contagem 3', () => audio.ui('contagem', 3));
botao($('ui'), 'contagem já', () => audio.ui('contagem', 0));

// demonstração em tempo real: o mesmo roteiro da medição "demo-onda"
let demo = null;
$('demo').addEventListener('click', () => {
  audio.unlock();
  const r = ROTEIROS['demo-onda'];
  r.prepara(audio); marcaCena('onda');
  demo = { q: r.quadro(), t0: performance.now(), dur: r.dur };
});

// ------------------------------------------------------------ laço
let ant = performance.now();
function laco(agora) {
  const dt = Math.min(0.1, (agora - ant) / 1000); ant = agora;
  let st;
  if (demo) {
    const t = (agora - demo.t0) / 1000;
    st = demo.q(audio, t, 0);
    if (t > demo.dur) { demo = null; marcaCena('resultado'); }
  } else st = estadoDaTela();
  if (!window.__lab.congelado) audio.frame(st, dt);   // os testes congelam o laço para simular um jogo que parou de mandar quadros
  const s = audio.getState();
  for (const id in btFaixa) btFaixa[id].classList.toggle('on', s.faixa === id && s.tocando);
  let nivel = '';
  if (analisador) {
    analisador.getFloatTimeDomainData(amostras);
    let p = 0, q = 0; for (let i = 0; i < amostras.length; i++) { const v = Math.abs(amostras[i]); if (v > p) p = v; q += v * v; }
    picoSeg = Math.max(p, picoSeg * 0.985);
    const rms = Math.sqrt(q / amostras.length);
    $('medidor').firstElementChild.style.width = Math.min(100, rms * 250) + '%';
    $('medidor').lastElementChild.style.left = Math.min(100, picoSeg * 100) + '%';
    nivel = `\nRMS ${(20 * Math.log10(rms + 1e-9)).toFixed(1)} dBFS · pico ${(20 * Math.log10(picoSeg + 1e-9)).toFixed(1)} dBFS`;
  }
  $('estado').textContent = `contexto: ${s.contexto} · ${s.taxa} Hz · cena: ${s.cena} · onda: ${s.onda}${s.surfando ? ' (ouvindo o estado)' : ''}${s.suspenso ? ' · SUSPENSO' : ''}\nfaixa: ${s.faixa || '—'}${s.tocando ? ' (tocando)' : ''} · vozes: música ${s.vozesMusica}, efeitos ${s.vozesEfeitos} · timbres na fila: ${s.pendentes}${nivel}${Object.keys(s.erros).length ? '\nERROS: ' + JSON.stringify(s.erros) : ''}`;
  requestAnimationFrame(laco);
}
requestAnimationFrame(laco);

// ------------------------------------------------------------ laboratório offline
for (const k of Object.keys(ROTEIROS)) { const o = document.createElement('option'); o.textContent = k; $('roteiro').appendChild(o); }
$('medir').addEventListener('click', async () => {
  $('saidaLab').textContent = 'renderizando…';
  try { const r = await medir($('roteiro').value); delete r.log; $('saidaLab').textContent = JSON.stringify(r, null, 1); } catch (e) { $('saidaLab').textContent = 'erro: ' + e; }
});
$('ouvir').addEventListener('click', async () => {
  $('saidaLab').textContent = 'renderizando…';
  try {
    const r = await medir($('roteiro').value, { wav: true });
    const a = new Audio('data:audio/wav;base64,' + r.wav); a.controls = true;
    $('saidaLab').textContent = `${r.desc} — RMS ${r.total.rmsDb} dBFS, pico ${r.total.picoDb} dBFS\n`;
    $('saidaLab').appendChild(a); a.play().catch(() => {});
  } catch (e) { $('saidaLab').textContent = 'erro: ' + e; }
});
$('detector').addEventListener('click', () => { $('saidaLab').textContent = JSON.stringify(validarDetector(44100), null, 1); });
window.__pronto = true;
