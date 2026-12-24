'use strict';
// Exporta as amostras em WAV (44,1 kHz, 16 bits, estéreo) para um humano ouvir:
//   node tests/e2e/audio-amostras.cjs              (tudo: 16 arquivos, ~38 MB)
//   node tests/e2e/audio-amostras.cjs --rodada2    (só as duas amostras curtas da rodada 2: a mesma passagem
//                                                   em faixa inteira e pelo MODELO de alto-falante de celular)
// Cada arquivo é a saída do motor de verdade renderizada offline no Chromium headless (o mesmo caminho
// das medições). Grava em docs/relatorios/audio-amostras/ e imprime nível e pico de cada trecho.
const fs = require('node:fs');
const path = require('node:path');
const { ensureBench, stopBench, openBench, ROOT } = require('./audio-_lib.cjs');

if (process.env.NODE_TEST_CONTEXT) process.exit(0);   // não é um teste

const DEST = path.join(ROOT, 'docs/relatorios/audio-amostras');
// [arquivo, roteiro, início (s), fim (s), duração do render (s) ou null para a do roteiro]
const CAMADAS = [
  ['camada-oceano.wav', 'oceano', 2, 14, 14],
  ['camada-face-aberta.wav', 'face', 1, 11, 11],
  ['camada-borda-curva-forte.wav', 'borda', 1, 11, 11],
  ['camada-tubo-fundo.wav', 'tubo', 1, 11, 11],
  ['camada-queda-submerso.wav', 'queda', 1, 11, 11],
  ['transicao-face-tubo-saida.wav', 'trans-tubo', 0.2, 9, null],
  ['transicao-face-aereo-pouso.wav', 'trans-ar', 0.2, 7, null],
  ['transicao-face-queda-superficie.wav', 'trans-queda', 0.2, 9, null],
  ['eventos-em-fila.wav', 'amostra-eventos', 0.5, 20, null],
  ['interface-audio-ui.wav', 'ui-nomes', 0, 7, null],
  ['onda-inteira-volumes-padrao.wav', 'demo-onda', 0.5, 20.5, null],
];

(async () => {
  await ensureBench();
  const { browser, page, erros } = await openBench();
  fs.mkdirSync(DEST, { recursive: true });
  const grava = async (arquivo, roteiro, t0, t1, dur) => {
    const r = await page.evaluate(async ([n, a, b, d]) => {
      const o = { wav: { t0: a, t1: b } }; if (d) o.dur = d;
      const m = await window.__lab.medir(n, o);
      return { wav: m.wav, total: m.total, desc: m.desc };
    }, [roteiro, t0, t1, dur]);
    const bytes = Buffer.from(r.wav, 'base64');
    fs.writeFileSync(path.join(DEST, arquivo), bytes);
    console.log(`${arquivo.padEnd(40)} ${(t1 - t0).toFixed(1).padStart(5)} s  ${(bytes.length / 1048576).toFixed(2).padStart(5)} MB  render inteiro: rms ${String(r.total.rmsDb).padStart(7)} pico ${String(r.total.picoDb).padStart(6)} dBFS  — ${r.desc}`);
  };
  // rodada 2: face → tubo → saída → queda/submerso, a mesma renderização gravada duas vezes. O arquivo "celular" é a
  // saída passada pelo modelo (soma mono + passa-altas de 4ª ordem em 450 Hz): serve para ouvir EM FONE o que o modelo
  // deixa passar; não é gravação de aparelho nenhum.
  const rodada2 = async () => {
    const r = await page.evaluate(async () => {
      const m = await window.__lab.medir('amostra-celular', { celular: true, wav: { t0: 0.3, t1: 14.3, celular: true } });
      return { wav: m.wav, cel: m.wavCelular, tr: m.trechos };
    });
    for (const [arq, b64] of [['rodada2-tubo-queda-fone.wav', r.wav], ['rodada2-tubo-queda-modelo-celular.wav', r.cel]]) {
      const bytes = Buffer.from(b64, 'base64'); fs.writeFileSync(path.join(DEST, arq), bytes);
      console.log(`${arq.padEnd(40)}  14.0 s  ${(bytes.length / 1048576).toFixed(2).padStart(5)} MB`);
    }
    for (const k of ['face', 'tubo', 'saida', 'impacto', 'submerso']) { const v = r.tr[k].voz; console.log(`  ${k.padEnd(9)} fone ${String(v.fone.lk).padStart(7)} LKFS → modelo ${String(v.celular.lk).padStart(7)} LKFS (perda ${v.perda.lk} dB) · centroide ${r.tr[k].centroide} → ${v.celular.centroide} Hz`); }
  };
  if (process.argv.includes('--rodada2')) { await rodada2(); await browser.close(); stopBench(); return; }
  // faixas: 20 s a partir da primeira parte depois da introdução (o tema com o arranjo completo)
  const faixas = await page.evaluate(() => window.__lab.FAIXAS.map((f) => { const p = window.__lab.partitura(f.id); return { id: f.id, t0: 0.12 + p.secoes[1].c0 * p.compassoSeg, parte: p.secoes[1].nome }; }));
  for (const f of faixas) await grava(`faixa-${f.id}.wav`, 'faixa:' + f.id, f.t0, f.t0 + 20, Math.ceil(f.t0 + 21));
  for (const [arq, rot, a, b, d] of CAMADAS) await grava(arq, rot, a, b, d);
  if (erros.length) { console.error('ERROS DE PÁGINA:\n' + erros.join('\n')); process.exitCode = 1; }
  await browser.close(); stopBench();
})().catch((e) => { console.error(e); stopBench(); process.exit(1); });
