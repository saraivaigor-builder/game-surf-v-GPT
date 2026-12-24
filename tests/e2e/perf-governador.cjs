// Qualidade adaptativa: o governador (src/render/quality.js) reage direito?
//   node tests/e2e/perf-governador.cjs [--porta 5193] [--sem-pagina] [--governador tools/perf/remendos/governador-proposto.mjs] [--sem-corte]
//   --governador: a parte A roda com OUTRA classe Governor (rascunho de correção fora de src/), para comparar;
//   --sem-corte:  o governador recebe o tempo real do quadro, sem o corte do laço (parte da mesma proposta).
//   Com --governador a parte B (página) não roda: a página usa o governador do jogo.
//
// Duas partes:
//  A. SIMULAÇÃO: a classe Governor de verdade (importada de src/render/quality.js), alimentada com tempos de
//     quadro inventados, passando pelo mesmo corte que o laço do jogo aplica (src/app/loop.js: quadro > 1 s
//     vira 0; > 0,1 s vira 0,1 s). Tempo simulado: não depende da velocidade desta máquina.
//     Os "aparelhos" da parte A3 são modelos inventados (custo = CPU do nível + GPU por megapixel, arredondado
//     para cima em múltiplos de 16,7 ms como faz a tela de 60 Hz). Servem para ver a LÓGICA; não são medição
//     de aparelho nenhum.
//  B. PÁGINA: o jogo de verdade, com `requestAnimationFrame` neutralizado e `loop._tick(agora)` chamado com
//     um relógio falso. Passa por Loop → Game._frame → GameView.update → Governor → troca de resolução e de
//     nível de verdade. Confere que a página se comporta como a simulação, mede a resolução interna com
//     devicePixelRatio 3 (iPhone) e 2 (iPad) e testa: volta do segundo plano, replay em câmera lenta e nível
//     fixo escolhido no menu.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const L = require('./perf-_lib.cjs');

const VS = 1000 / 60;
const GOV = L.arg('governador', null), SEM_CORTE = L.flag('sem-corte');
const corteDoLaco = (s) => (SEM_CORTE ? s : s > 1 ? 0 : s > 0.1 ? 0.1 : s);
const dprDe = (Q, nivel, escala, dev) => { const q = Q[nivel]; const top = Math.min(dev, q.dprMax), low = Math.min(q.dprMin, top); return low + (top - low) * escala; };

/**
 * Roda o Governor com uma fonte de tempos de quadro.
 * @param {(t:number, gov:object, n:number) => number} quadro ms do próximo quadro
 */
function simular(Governor, Q, { quadro, dur = 300, nivel = 'medio', teto = 'alto', dev = 3, viaLaco = true }) {
  const gov = new Governor({ nivel, teto }, () => {}, () => {});
  let t = 0, n = 0, ant = `${gov.nivel}|${gov.escala.toFixed(2)}`;
  const mud = [], tempo = { baixo: 0, medio: 0, alto: 0 };
  let lento = 0, tLentoFim = 0;
  while (t < dur) {
    const ms = quadro(t, gov, n++);
    const s = ms / 1000;
    tempo[gov.nivel] += s; if (ms > VS * 1.5) { lento += s; tLentoFim = t + s; }
    t += s;
    gov.frame(viaLaco ? corteDoLaco(s) : s);
    const k = `${gov.nivel}|${gov.escala.toFixed(2)}`;
    if (k !== ant) { mud.push({ t: +t.toFixed(2), nivel: gov.nivel, escala: +gov.escala.toFixed(2), dpr: +dprDe(Q, gov.nivel, gov.escala, dev).toFixed(2), ema: +gov.ema.toFixed(1) }); ant = k; }
  }
  const queda = mud.find((m, i) => { const a = i ? mud[i - 1] : { nivel, escala: 1 }; return m.nivel === a.nivel && m.escala < a.escala; });
  const quedaNivel = mud.find((m, i) => { const a = i ? mud[i - 1] : { nivel }; return ['baixo', 'medio', 'alto'].indexOf(m.nivel) < ['baixo', 'medio', 'alto'].indexOf(a.nivel); });
  return {
    mud, final: { nivel: gov.nivel, escala: +gov.escala.toFixed(2), dpr: +dprDe(Q, gov.nivel, gov.escala, dev).toFixed(2), ema: +gov.ema.toFixed(1), espera: +gov.espera.toFixed(1) },
    tPrimeiraQuedaRes: queda ? queda.t : null, tPrimeiraQuedaNivel: quedaNivel ? quedaNivel.t : null,
    tUltimaMudanca: mud.length ? mud[mud.length - 1].t : 0, mudancas: mud.length,
    mudancasUltimos4min: mud.filter((m) => m.t > dur - 240).length,
    trocasDeNivel: mud.filter((m, i) => m.nivel !== (i ? mud[i - 1].nivel : nivel)).length,
    tempo, segLentos: +lento.toFixed(1), tUltimoQuadroLento: +tLentoFim.toFixed(1),
  };
}
const resumoMud = (mud, max = 14) => mud.slice(0, max).map((m) => `${m.t}s→${m.nivel[0].toUpperCase()}${m.escala}(${m.dpr})`).join(' ') + (mud.length > max ? ` … +${mud.length - max}` : '');

async function parteA(out) {
  const real = await import(pathToFileURL(path.join(L.RAIZ, 'src', 'render', 'quality.js')).href);
  const Q = real.QUALIDADE;
  const Governor = GOV ? (await import(pathToFileURL(path.resolve(GOV)).href)).Governor : real.Governor;
  if (GOV) console.log(`\n*** Governor de RASCUNHO: ${GOV}${SEM_CORTE ? ' · recebendo o tempo real do quadro (sem o corte do laço)' : ''} — proposta, não é o código do jogo ***`);
  out.qualidade = Q;
  console.log('\n# A1. Tempo de quadro constante (aparelho que não melhora ao baixar a qualidade, ou taxa travada), início em automático = médio no teto, 5 min');
  console.log('ms/quadro | 1ª queda de resolução | 1ª queda de nível | última mudança | estado final (nível, escala, pixel ratio) | mudanças');
  out.constante = {};
  for (const ms of [8.33, 14, VS, 18, 20, 22, 30, 33.33, 50, 100, 200]) {
    const r = simular(Governor, Q, { quadro: () => ms });
    out.constante[ms.toFixed(2)] = r;
    console.log(`${L.f(ms, 1).padStart(6)} | ${String(r.tPrimeiraQuedaRes ?? '–').padStart(6)} s | ${String(r.tPrimeiraQuedaNivel ?? '–').padStart(6)} s | ${String(r.tUltimaMudanca).padStart(6)} s | ${r.final.nivel} ${r.final.escala} (${r.final.dpr}) | ${r.mudancas}: ${resumoMud(r.mud, 9)}`);
  }

  console.log('\n# A2. Um pico isolado num jogo a 16,7 ms, aos 100 s (o governador já está parado em alto, escala 1). 30 posições do pico dentro da janela de 0,5 s');
  console.log('pico | o governador vê | sem queda | −1 passo | −2 passos | direto ao piso | caiu de nível | tempo para voltar à escala 1 (mín–máx)');
  out.pico = {};
  const T0 = 100;
  const umPico = (pico, fase, viaLaco = true) => {
    let feito = false; const n0 = Math.round(T0 / (VS / 1000)) + fase;
    const r = simular(Governor, Q, { dur: 400, viaLaco, quadro: (t, g, n) => (n === n0 && !feito ? (feito = true, pico) : VS) });
    const antes = [...r.mud].reverse().find((m) => m.t < T0);
    if (!antes || antes.nivel !== 'alto' || antes.escala !== 1) throw new Error('o governador não estava parado em alto 1 antes do pico');
    const depois = r.mud.filter((m) => m.t >= T0);
    if (!depois.length) return { tipo: 'nada' };
    const d = depois[0];
    const tipo = d.nivel !== 'alto' ? 'nivel' : d.escala <= 0.001 ? 'piso' : 1 - d.escala > 0.25 ? 'dois' : 'um';
    const rec = depois.find((m) => m.nivel === 'alto' && m.escala >= 1 - 1e-6 && m.t > d.t);
    return { tipo, volta: rec ? rec.t - T0 : Infinity, mud: depois };
  };
  for (const pico of [34, 50, 67, 84, 100, 250, 500, 900, 1500]) {
    const c = { nada: 0, um: 0, dois: 0, piso: 0, nivel: 0 }; const volta = [];
    for (let fase = 0; fase < 30; fase++) { const x = umPico(pico, fase); c[x.tipo]++; if (x.tipo !== 'nada') volta.push(x.volta); }
    const ve = corteDoLaco(pico / 1000) * 1000;
    out.pico[pico] = { ve, ...c, voltaMin: volta.length ? Math.min(...volta) : null, voltaMax: volta.length ? Math.max(...volta) : null };
    const fv = (x) => (x == null ? '–' : Number.isFinite(x) ? L.f(x, 0) + ' s' : '>300 s');
    console.log(`${String(pico).padStart(5)} ms | ${String(ve).padStart(4)} ms | ${String(c.nada).padStart(2)}/30 | ${String(c.um).padStart(2)}/30 | ${String(c.dois).padStart(2)}/30 | ${String(c.piso).padStart(2)}/30 | ${String(c.nivel).padStart(2)}/30 | ${fv(out.pico[pico].voltaMin)} – ${fv(out.pico[pico].voltaMax)}`);
  }
  // dois engasgos de 100 ms a 1 s um do outro (troca de nível + coleta de lixo, por exemplo)
  { const c = { nada: 0, um: 0, dois: 0, piso: 0, nivel: 0 };
    for (let fase = 0; fase < 30; fase++) {
      const n0 = Math.round(T0 / (VS / 1000)) + fase;
      const r = simular(Governor, Q, { dur: 400, quadro: (t, g, n) => (n === n0 || n === n0 + 60 ? 100 : VS) });
      const depois = r.mud.filter((m) => m.t >= T0); const pior = depois.reduce((a, m) => (m.nivel !== 'alto' ? 'nivel' : a === 'nivel' ? a : m.escala <= 0.001 ? 'piso' : a), depois.length ? 'um' : 'nada');
      c[pior]++;
    }
    out.doisPicos = c;
    console.log(`  dois engasgos de 100 ms com 1 s de intervalo: sem queda ${c.nada}/30 · só resolução ${c.um}/30 · resolução no piso ${c.piso}/30 · caiu de nível ${c.nivel}/30`); }
  // o mesmo pico de 500 ms entregue direto ao governador (sem o corte do laço): a regra "pico isolado não conta"
  { const c = { nada: 0, um: 0, dois: 0, piso: 0, nivel: 0 };
    for (let fase = 0; fase < 30; fase++) c[umPico(500, fase, false).tipo]++;
    out.picoSemLaco = c;
    console.log(GOV ? `  500 ms entregue direto ao governador: sem queda ${c.nada}/30` : `  500 ms entregue DIRETO ao governador (sem o corte do laço): sem queda ${c.nada}/30 — a regra "um pico isolado > 400 ms não conta" funciona, mas no jogo nunca dispara: o laço entrega no máximo 100 ms`); }

  console.log('\n# A3. Aparelhos-modelo INVENTADOS (custo = CPU do nível + GPU por megapixel; tela de 60 Hz: quadro = múltiplo de 16,7 ms), iPhone 844×390 pontos, 10 min');
  const MP = (nivel, escala) => 844 * 390 * dprDe(Q, nivel, escala, 3) ** 2 / 1e6;
  const aparelho = (cpu, gpu) => (t, g) => Math.max(1, Math.ceil((cpu[g.nivel] + gpu[g.nivel] * MP(g.nivel, g.escala)) / VS - 1e-9)) * VS;
  const modelos = {
    'sobra em tudo (alto no teto custa 15 ms)': [{ baixo: 3, medio: 4, alto: 6 }, { baixo: 3, medio: 5, alto: 7 }],
    'GPU no limite do alto (teto 18 ms; um passo abaixo cabe)': [{ baixo: 3, medio: 4, alto: 6 }, { baixo: 3, medio: 5, alto: 9 }],
    'GPU só aguenta o médio em resolução baixa': [{ baixo: 3, medio: 4, alto: 6 }, { baixo: 8, medio: 16, alto: 40 }],
    'CPU não aguenta a malha do alto (19 ms), resto sobra': [{ baixo: 5, medio: 9, alto: 19 }, { baixo: 2, medio: 3, alto: 4 }],
    'CPU não aguenta nem o médio (baixo 12, médio 18)': [{ baixo: 12, medio: 18, alto: 30 }, { baixo: 2, medio: 3, alto: 4 }],
    'lento: só o baixo no piso cabe (CPU 9, GPU cara)': [{ baixo: 9, medio: 14, alto: 22 }, { baixo: 30, medio: 45, alto: 60 }],
    'não cabe em nada (baixo no piso = 25 ms)': [{ baixo: 20, medio: 30, alto: 45 }, { baixo: 30, medio: 45, alto: 60 }],
  };
  out.modelos = {};
  console.log('modelo | 1ª queda de res. | 1ª queda de nível | último quadro lento (>25 ms) | estado final | trocas de nível em 10 min | mudanças nos últimos 4 min | s em quadro lento');
  for (const [nome, [cpu, gpu]] of Object.entries(modelos)) {
    const r = simular(Governor, Q, { dur: 600, quadro: aparelho(cpu, gpu) });
    out.modelos[nome] = { cpu, gpu, ...r };
    console.log(`${nome}\n   ${r.tPrimeiraQuedaRes ?? '–'} s | ${r.tPrimeiraQuedaNivel ?? '–'} s | ${r.tUltimoQuadroLento} s | ${r.final.nivel} ${r.final.escala} (${r.final.dpr}), espera ${r.final.espera} s | ${r.trocasDeNivel} | ${r.mudancasUltimos4min} | ${r.segLentos} s de 600\n   ${resumoMud(r.mud, 16)}`);
  }

  console.log('\n# A4. Taxa travada pelo sistema (Modo Pouca Energia do iOS limita o rAF a 30 por segundo): o aparelho tem folga, mas todo quadro dura 33,3 ms');
  { const r = simular(Governor, Q, { dur: 600, quadro: () => 2 * VS });
    out.travado30 = r;
    console.log(`   1ª queda de resolução ${r.tPrimeiraQuedaRes} s · piso do médio … nível baixo aos ${r.mud.find((m) => m.nivel === 'baixo')?.t ?? '–'} s · estado final ${r.final.nivel} ${r.final.escala} (pixel ratio ${r.final.dpr}) · ${r.final.nivel === 'baixo' && r.final.escala === 0 ? 'nunca mais sobe' : 'última mudança aos ' + r.tUltimaMudanca + ' s'} (${r.mudancasUltimos4min} mudanças nos últimos 4 min)\n   ${resumoMud(r.mud, 30)}`); }
  return { Governor, Q };
}

async function parteB(out, { Governor, Q }) {
  console.log('\n# B. Página de verdade (relógio falso no laço do jogo)');
  const { browser, page, erros } = await L.abrir({ dpr: 3, viewport: { width: 844, height: 390 } });
  try {
    const info = await L.entrarNaOnda(page, { praia: 'arpoador', nivel: 'auto', semente: 20261224 });
    await page.evaluate(() => {
      const g = window.__game, v = g.view.raw;
      window.requestAnimationFrame = () => 0;           // o laço não anda sozinho: quem dá o tempo é o teste
      v.render = () => {};                              // sem rasterizador por software no caminho
      g.loop.running = true; g.loop.frozen = false;
      window.__agora = 5000;
      // parado = true: sem subidas programadas (espera infinita) — qualquer mudança depois disso é QUEDA
      window.__zerar = (nivel = 'medio', teto = 'alto', parado = false) => {
        const gov = v.governor;
        gov.adaptativo = true; gov.teto = teto;
        if (gov.reset) gov.reset();   // o governador da rodada 5 guarda histerese e memória de queda: zera tudo
        if (gov.nivel !== nivel) { gov.nivel = nivel; gov.onLevel(nivel); }
        Object.assign(gov, { escala: 1, ema: gov.alvo, pior: 0, relogio: 0, estavel: 0, noPiso: 0, ignora: 20, ignoraT: 0.8, espera: 6, picos: 0 });
        if (parado) gov.espera = 1e9;
        gov.onScale(1);
        g.loop.last = 0; g.loop.acc = 0;
      };
      window.__ticks = (seq) => {                       // seq: [[ms, n], ...]
        const gov = v.governor, mud = []; let t = 0, ant = gov.nivel + '|' + gov.escala.toFixed(2);
        for (const [ms, n] of seq) for (let i = 0; i < n; i++) {
          window.__agora += ms; t += ms / 1000;
          g.loop._tick(window.__agora);
          const k = gov.nivel + '|' + gov.escala.toFixed(2);
          if (k !== ant) { ant = k; const c = v.renderer.domElement; mud.push({ t: +t.toFixed(2), nivel: gov.nivel, escala: +gov.escala.toFixed(2), dpr: +v.dpr.toFixed(2), tela: c.width + '×' + c.height }); }
        }
        const c = v.renderer.domElement;
        return { mud, final: { nivel: gov.nivel, escala: +gov.escala.toFixed(2), dpr: +v.dpr.toFixed(3), ema: +gov.ema.toFixed(1), tela: c.width + '×' + c.height, estado: g.state } };
      };
    });

    // B1. resolução interna por nível, no teto e no piso, com devicePixelRatio 3 (medido no canvas)
    const res = await page.evaluate(() => {
      const g = window.__game, v = g.view.raw, o = {};
      for (const n of ['baixo', 'medio', 'alto']) {
        window.__zerar(n, n); const c = v.renderer.domElement;
        const a = { dpr: +v.dpr.toFixed(3), w: c.width, h: c.height };
        v.governor.escala = 0; v.governor.onScale(0);
        o[n] = { teto: a, piso: { dpr: +v.dpr.toFixed(3), w: c.width, h: c.height }, antialias: v.renderer.getContext().getContextAttributes().antialias, amostras: v.renderer.getContext().getParameter(v.renderer.getContext().SAMPLES) };
      }
      window.__zerar();
      return { dev: window.devicePixelRatio, css: [v._w, v._h], niveis: o };
    });
    out.resolucao = res;
    console.log(`B1. devicePixelRatio ${res.dev}, área ${res.css.join('×')} pontos (iPhone 14 deitado). Antisserrilhado (MSAA) do contexto: ${res.niveis.medio.antialias ? 'ligado' : 'desligado'} (${res.niveis.medio.amostras} amostras) — fixo desde a criação`);
    for (const n of ['baixo', 'medio', 'alto']) { const x = res.niveis[n]; console.log(`   ${n.padEnd(5)}  teto ${x.teto.dpr} → ${x.teto.w}×${x.teto.h} = ${L.f(x.teto.w * x.teto.h / 1e6)} MP   piso ${x.piso.dpr} → ${x.piso.w}×${x.piso.h} = ${L.f(x.piso.w * x.piso.h / 1e6)} MP`); }

    // B2. página × simulação: mesma sequência, mesmas decisões?
    const cmp = {};
    for (const ms of [22, 2 * VS]) {
      await page.evaluate(() => { window.__zerar(); window.__game.loop.simulating = false; });
      const n = Math.round(30000 / ms);
      const pg = await page.evaluate(([ms, n]) => window.__ticks([[ms, n]]), [ms, n]);
      let k = 0; const sim = simular(Governor, Q, { dur: 30 - 1e-6, quadro: () => (k++ === 0 ? 0 : ms) });   // 1º tick do laço entrega 0 (relógio zerado)
      const igual = JSON.stringify(pg.mud.map((m) => [m.nivel, m.escala])) === JSON.stringify(sim.mud.map((m) => [m.nivel, m.escala]));
      cmp[ms.toFixed(1)] = { igual, pagina: pg, sim: sim.mud };
      console.log(`B2. ${L.f(ms, 1)} ms sustentados por 30 s — página e simulação ${igual ? 'tomam AS MESMAS decisões' : 'DIVERGEM'}: ${resumoMud(pg.mud, 12)} (tela final ${pg.final.tela})`);
      if (!igual) console.log('    simulação:', resumoMud(sim.mud, 12));
    }
    out.paginaVsSim = cmp;

    // B3. pico de 500 ms pelo laço de verdade: o que o governador enxerga
    await page.evaluate(() => { window.__zerar('alto', 'alto', true); });
    const pico = await page.evaluate((VS) => {
      const v = window.__game.view.raw; window.__ticks([[VS, 240]]);
      const antes = { ema: +v.governor.ema.toFixed(1), escala: v.governor.escala, nivel: v.governor.nivel };
      window.__ticks([[500, 1]]);
      const logo = { ema: +v.governor.ema.toFixed(1), picos: v.governor.picos };
      const r = window.__ticks([[VS, 120]]);
      return { antes, logo, depois: r };
    }, VS);
    out.picoPagina = pico;
    console.log(`B3. pico de 500 ms no laço, governador parado em alto 1 (${res.niveis.alto.teto.w}×${res.niveis.alto.teto.h}): média do governador ${pico.antes.ema} → ${pico.logo.ema} ms (contador de "pico isolado" = ${pico.logo.picos}: a regra dos 400 ms não disparou); nos 2 s seguintes: ${pico.depois.mud.length ? resumoMud(pico.depois.mud) + ' → tela ' + pico.depois.final.tela : 'sem mudança'}`);

    // B4. volta do segundo plano: congela (visibilitychange), 30 s de buraco, descongela
    await page.evaluate(() => { window.__zerar('alto', 'alto', true); });
    const bg = await page.evaluate((VS) => {
      const g = window.__game, v = g.view.raw; window.__ticks([[VS, 240]]);
      const a = { ema: +v.governor.ema.toFixed(2), escala: v.governor.escala, nivel: v.governor.nivel };
      g._freeze(); window.__ticks([[VS, 5]]); window.__agora += 30000; g._thaw();
      const r1 = window.__ticks([[VS, 90]]);
      // buraco SEM aviso de congelamento (o navegador só parou de chamar o rAF): 30 s e 0,8 s
      window.__agora += 30000; const r2 = window.__ticks([[VS, 90]]);
      const e0 = +v.governor.ema.toFixed(2);
      const r3 = window.__ticks([[800, 1], [VS, 90]]);
      window.__zerar('alto', 'alto', true); window.__ticks([[VS, 240]]);
      return { a, comAviso: r1, semAviso30s: r2, emaAntes08: e0, semAviso08s: r3 };
    }, VS);
    out.segundoPlano = bg;
    console.log(`B4. volta do segundo plano (governador parado em alto 1): com aviso (freeze, 30 s, thaw) → ${bg.comAviso.mud.length} mudança(s), média ${bg.comAviso.final.ema} ms · buraco de 30 s sem aviso → ${bg.semAviso30s.mud.length} mudança(s) · engasgo de 0,8 s sem aviso → ${bg.semAviso08s.mud.length ? resumoMud(bg.semAviso08s.mud) + ' (tela ' + bg.semAviso08s.final.tela + ')' : 'sem mudança'}`);

    // B5. nível fixo no menu ("Alta"): o governador ainda mexe?
    const fixo = await page.evaluate((VS) => {
      const g = window.__game, v = g.view.raw; window.__zerar();
      v.setOptions({ quality: 'alto' });
      const a = { nivel: v.governor.nivel, teto: v.governor.teto, adaptativo: v.governor.adaptativo };
      const r = window.__ticks([[2 * VS, 900]]);
      v.setOptions({ quality: 'baixo' });
      const b = { nivel: v.governor.nivel, teto: v.governor.teto, adaptativo: v.governor.adaptativo };
      const r2 = window.__ticks([[VS, 3600]]);
      return { a, lento30s: r, b, folga60s: r2 };
    }, VS);
    out.nivelFixo = fixo;
    console.log(`B5. menu em "Alta" (nível ${fixo.a.nivel}, teto ${fixo.a.teto}, adaptativo ${fixo.a.adaptativo}) + 30 s a 33 ms → termina em ${fixo.lento30s.final.nivel} ${fixo.lento30s.final.escala} (${fixo.lento30s.final.tela}): ${resumoMud(fixo.lento30s.mud, 10)}`);
    console.log(`    menu em "Baixa" (teto ${fixo.b.teto}) + 60 s a 16,7 ms → termina em ${fixo.folga60s.final.nivel} ${fixo.folga60s.final.escala} (${fixo.folga60s.final.tela})`);

    // B6. replay em câmera lenta atrás do resultado (timeScale 0,45) e replay acelerado: o que o governador enxerga
    const rep = await page.evaluate((VS) => {
      const g = window.__game, v = g.view.raw; window.__zerar();
      g.loop.simulating = true;
      let guard = 0; while (g.state === 'surf' && guard++ < 400) g.advance(120);
      const estado = g.state, ts = g.loop.timeScale;
      window.__zerar();
      const visto = []; const orig = v.governor.frame.bind(v.governor);
      v.governor.frame = (dt) => { visto.push(dt); return orig(dt); };
      const r = window.__ticks([[2 * VS, 600]]);                      // aparelho a 30 quadros por segundo durante 20 s
      const dtVisto = visto.length ? visto[visto.length - 1] * 1000 : null;
      delete v.governor.frame;
      return { estado, timeScale: ts, dtVistoMs: dtVisto, r, velocidades: [...document.querySelectorAll('[data-k^="replay-velocidade"]')].map((b) => b.getAttribute('data-k').split(':')[1]) };
    }, VS);
    out.replay = rep;
    console.log(`B6. tela "${rep.estado}" com replay de fundo (timeScale ${rep.timeScale}): quadros reais de 33,3 ms chegam ao governador como ${L.f(rep.dtVistoMs, 1)} ms → em 20 s ele ${rep.r.mud.length ? 'faz: ' + resumoMud(rep.r.mud, 8) : 'não muda nada'} (final ${rep.r.final.nivel} ${rep.r.final.escala}, média ${rep.r.final.ema} ms)`);
    out.info = info;
  } finally { out.errosDePagina = erros; await browser.close(); }

  // B7. iPad: resolução interna
  const ipad = await L.abrir({ dpr: 2, viewport: { width: 1180, height: 820 } });
  try {
    await L.entrarNaOnda(ipad.page, { praia: 'arpoador', nivel: 'auto' });
    const r = await ipad.page.evaluate(() => {
      const v = window.__game.view.raw, o = {};
      window.requestAnimationFrame = () => 0;
      for (const n of ['baixo', 'medio', 'alto']) {
        v.governor.adaptativo = false; if (v.governor.nivel !== n) v.governor.set(n, n);
        v.governor.escala = 1; v._applyScale(); const c = v.renderer.domElement;
        const a = { dpr: +v.dpr.toFixed(3), w: c.width, h: c.height };
        v.governor.escala = 0; v._applyScale();
        o[n] = { teto: a, piso: { dpr: +v.dpr.toFixed(3), w: c.width, h: c.height } };
      }
      return { dev: window.devicePixelRatio, css: [v._w, v._h], niveis: o };
    });
    out.resolucaoIpad = r;
    console.log(`B7. iPad Air deitado: devicePixelRatio ${r.dev}, área ${r.css.join('×')} pontos`);
    for (const n of ['baixo', 'medio', 'alto']) { const x = r.niveis[n]; console.log(`   ${n.padEnd(5)}  teto ${x.teto.dpr} → ${x.teto.w}×${x.teto.h} = ${L.f(x.teto.w * x.teto.h / 1e6)} MP   piso ${x.piso.dpr} → ${x.piso.w}×${x.piso.h} = ${L.f(x.piso.w * x.piso.h / 1e6)} MP`); }
  } finally { await ipad.browser.close(); }
}

(async () => {
  const build = L.idDoBuild();
  console.log(`# perf-governador  ${L.utc()}  commit ${build && build.commit}${build && build.arquivosForaDoCommit ? ' +' + build.arquivosForaDoCommit : ''}  pacote ${build && build.sha1}`);
  const out = { build, geradoEm: L.utc() };
  const ctx = await parteA(out);
  if (!L.flag('sem-pagina') && !GOV) await parteB(out, ctx);
  console.log('\nsalvo em', L.salvar(L.arg('saida', GOV ? 'governador-proposto.json' : 'governador.json'), out));
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
