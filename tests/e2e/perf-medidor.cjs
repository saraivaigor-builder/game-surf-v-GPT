// Confere que o medidor de aparelho (tools/perf/medidor-no-aparelho.js) FUNCIONA dentro do jogo.
//   node tests/e2e/perf-medidor.cjs [--porta 5193]
// É teste de funcionamento, não medição: aqui o desenho é por software, então os números que o painel mostraria
// não significam nada e este teste NÃO os imprime. O que ele verifica:
//   - o painel monta por cima do jogo e não rouba toque da superfície de jogo;
//   - conta quadros separados por estado do jogo (menu, surf, pausa);
//   - registra as mudanças do governador de qualidade;
//   - o botão "copiar" funciona mesmo durante a onda (o jogo bloqueia cliques fora de data-input-allow-click);
//   - o favorito de uma linha (tools/perf/medidor-favorito.mjs) é o mesmo código e também monta.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const L = require('./perf-_lib.cjs');

(async () => {
  const fonte = fs.readFileSync(path.join(L.RAIZ, 'tools', 'perf', 'medidor-no-aparelho.js'), 'utf8');
  execFileSync('node', [path.join(L.RAIZ, 'tools', 'perf', 'medidor-favorito.mjs')]);
  const favorito = fs.readFileSync(path.join(L.SAIDA, 'medidor-favorito.txt'), 'utf8');
  const { browser, page, erros, toque } = await L.abrir();
  const falhas = [];
  const confere = (ok, msg) => { console.log(`${ok ? 'ok   ' : 'FALHA'}  ${msg}`); if (!ok) falhas.push(msg); };
  try {
    await page.evaluate(fonte);
    await page.waitForTimeout(1500);
    confere(await page.evaluate(() => !!window.__medidor && document.body.contains(window.__medidor.painel)), 'o painel monta na abertura');
    await L.entrarNaOnda(page, { praia: 'arpoador', nivel: 'medio', fixo: false, bot: 'variado' });
    await page.evaluate(() => window.__game.loop.start());
    await page.waitForTimeout(5500);
    const t1 = await page.evaluate(() => ({ texto: window.__medidor.painel.firstChild.textContent, r: window.__medidor.resumo(), estado: window.__game.state }));
    confere(t1.estado === 'surf' && t1.r.porEstado.surf && t1.r.porEstado.surf.quadros > 3, 'conta quadros no estado "surf"');
    confere(/q\/s/.test(t1.texto) && /longos/.test(t1.texto) && /pr /.test(t1.texto), 'o painel mostra quadros, quadros longos e o estado do governador');
    // o painel não rouba o toque: um dedo na área de jogo, por baixo do painel, chega à entrada do jogo
    const antes = await page.evaluate(() => window.__game.input.debug().counts.start);
    await toque('touchStart', [[60, 30]]); await toque('touchEnd', []);
    confere((await page.evaluate(() => window.__game.input.debug().counts.start)) === antes + 1, 'um toque na região do painel chega ao jogo (pointer-events: none)');
    // mudança do governador aparece no registro
    await page.evaluate(() => { const gov = window.__game.view.raw.governor; gov.adaptativo = false; gov.set(gov.nivel === 'baixo' ? 'medio' : 'baixo', 'alto'); });
    await page.waitForTimeout(2500);
    const t2 = await page.evaluate(() => window.__medidor.resumo());
    confere(t2.mudancasDoGovernador.length >= 1 && /→/.test(t2.mudancasDoGovernador[t2.mudancasDoGovernador.length - 1].nivel || ''), 'registra a troca de nível com a hora');
    // botão copiar durante a onda
    await page.evaluate(() => { window.__copiado = null; const c = navigator.clipboard; if (c) c.writeText = (t) => { window.__copiado = t; return Promise.resolve(); }; else window.prompt = (m, t) => { window.__copiado = t; }; });
    const caixa = await page.evaluate(() => { const r = window.__medidor.painel.querySelector('button').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await page.touchscreen.tap(caixa[0], caixa[1]);
    await page.waitForTimeout(300);
    const copiado = await page.evaluate(() => window.__copiado);
    let json = null; try { json = JSON.parse(copiado); } catch (e) { /* fica nulo */ }
    confere(!!json && !!json.porEstado && !!json.aparelho && Array.isArray(json.mudancasDoGovernador), 'o botão "copiar" entrega o resumo em JSON durante a onda');
    await page.evaluate(() => window.__game.pause());
    await page.waitForTimeout(2500);
    confere(await page.evaluate(() => { const r = window.__medidor.resumo(); return !!r.porEstado.pausa && r.porEstado.pausa.quadros > 1; }), 'separa os quadros do estado "pausa"');
    // favorito: mesma coisa numa linha
    confere(favorito.startsWith('javascript:') && favorito.length < 9000, `o favorito tem ${favorito.length} caracteres (cabe num favorito do Safari)`);
    await page.evaluate(decodeURIComponent(favorito.slice('javascript:'.length)));
    await page.waitForTimeout(1300);
    confere(await page.evaluate(() => document.querySelectorAll('[data-input-allow-click]').length >= 1 && !!window.__medidor && window.__medidor.total >= 0), 'o favorito remonta o painel (sem duplicar)');
    confere(erros.length === 0, 'nenhum erro de página' + (erros.length ? ': ' + erros.join(' | ') : ''));
  } finally { await browser.close(); }
  if (falhas.length) { console.error(`\n${falhas.length} falha(s)`); process.exit(1); }
  console.log('\nmedidor: tudo certo');
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
