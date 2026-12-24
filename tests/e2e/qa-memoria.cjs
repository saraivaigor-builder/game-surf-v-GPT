// QA 8 — memória e estabilidade: 70 ondas seguidas trocando de praia, tamanho e hora (5 voltas pelas 14
// praias), com pausa, replay, resultado e volta ao menu no meio. Mede o heap de JS (CDP Performance.getMetrics,
// depois de coleta de lixo forçada), nós de DOM, ouvintes de evento e os contadores do WebGL
// (renderer.info.memory e programas, via __game.view.raw). A última volta não pode passar das anteriores
// (as duas primeiras voltas são aquecimento: é quando os recordes das 14 praias entram nas telas).
//   node tests/e2e/qa-memoria.cjs [porta=5192] [--verboso] [--ondas=N]
// Chromium headless com GL por software. Não é aparelho físico: memória de GPU de verdade, pressão de memória do
// iOS e aquecimento NÃO são medidos. A onda é adiantada pela simulação e desenhada em 6 quadros (não 30 s a 60 qps).
const qa = require('./qa-_lib.cjs');
const t = qa.suite('qa-memoria');
const N = +(process.argv.slice(2).find((a) => a.startsWith('--ondas=')) || '--ondas=70').split('=')[1];
const HOURS = ['manha', 'meio-dia', 'tarde', 'por-do-sol', 'amanhecer', 'crepusculo', 'noite'];
const SIZES = ['medio', 'grande', 'pequeno'];

(async () => {
  const s = await qa.open({ coach: false, viewport: { width: 667, height: 375 } });
  await s.cdp.send('Performance.enable');
  await s.cdp.send('HeapProfiler.enable');
  const metrics = async () => {
    await s.cdp.send('HeapProfiler.collectGarbage');
    const m = Object.fromEntries((await s.cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    const gl = await s.ev(() => { const R = window.__game.view.raw.renderer; return { geo: R.info.memory.geometries, tex: R.info.memory.textures, prog: R.info.programs ? R.info.programs.length : -1, scene: (() => { let n = 0; window.__game.view.raw.scene.traverse(() => n++); return n; })(), best: window.__game.profile.bestWaves.length, store: (localStorage.getItem('mare-alta:v3') || '').length, attached: document.getElementsByTagName('*').length }; });
    return { heap: +(m.JSHeapUsedSize / 1048576).toFixed(2), nodes: m.Nodes, listeners: m.JSEventListeners, docs: m.Documents, ...gl };
  };
  await s.ev(() => { window.__game.manualFrame(1 / 60); });
  const rows = [await metrics()];
  const bad = [];
  for (let i = 0; i < N; i++) {
    const beach = qa.BEACH_IDS[i % 14], size = SIZES[i % 3], hour = HOURS[i % 7];
    const r = await s.ev(([beach, size, hour, i]) => {
      const g = window.__game, out = { errs: [] };
      const guard = (label, fn) => { try { fn(); } catch (e) { out.errs.push(`${label}: ${e.message}`); } };
      guard('entrar', () => { g.goHome(); g.action('ir', { to: 'praias' }); g.action('praia', { id: beach }); g.action('condicao', { key: 'size', value: size }); g.action('condicao', { key: 'hour', value: hour }); g.action('surfar'); });
      if (g.state !== 'surf') { out.errs.push(`não entrou na água (${g.state})`); return out; }
      const f = g.bots(i % 4 === 3 ? 'random' : i % 2 ? 'excelente' : 'variado', { seed: i + 1 }); g.autopilot = (st) => f(st);
      guard('onda', () => {
        for (let k = 0; k < 6 && g.state === 'surf'; k++) { g.advance(480); if (g.state === 'surf') g.manualFrame(1 / 60); }
        if (i % 5 === 2 && g.state === 'surf') { g.pause(); g.manualFrame(1 / 60); g.action('continuar'); for (let k = 0; k < 6 && g.count; k++) g.manualFrame(0.5); }
        for (let k = 0; k < 400 && g.state === 'surf'; k++) g.advance(60);
      });
      g.autopilot = null;
      if (g.state !== 'resultado') out.errs.push(`não chegou ao resultado (${g.state})`);
      guard('resultado', () => { g.manualFrame(1 / 60); g.manualFrame(0.3); });
      if (i % 4 === 1) guard('replay', () => { g.action('replay'); g.manualFrame(1 / 60); g.advance(240); g.manualFrame(1 / 60); g.action('replay-sair'); g.manualFrame(1 / 60); });
      if (i % 6 === 4) guard('mais uma onda', () => { g.action('outra-onda'); g.advance(600); g.manualFrame(1 / 60); g.pause(); g.action('sair'); });
      guard('sair', () => { if (g.state !== 'inicio') g.action('sair'); if (g.state !== 'inicio') g.goHome(); g.manualFrame(1 / 60); });
      if (i % 7 === 6) guard('telas', () => { for (const to of ['recordes', 'quiver', 'treino', 'campeonato', 'desafio', 'ajustes']) { g.action('ir', { to }); g.action('voltar'); } g.manualFrame(1 / 60); });
      out.pts = g._resultData ? g._resultData.wave.points : null;
      return out;
    }, [beach, size, hour, i]);
    if (r.errs.length) bad.push(`onda ${i + 1} (${beach}/${size}/${hour}): ${r.errs.join('; ')}`);
    rows.push({ i: i + 1, beach, ...(await metrics()) });
  }
  t.check(bad.length === 0, `${N} ondas seguidas com troca de praia, tamanho e hora: todas entram, terminam e voltam ao menu`, { detail: bad.slice(0, 4).join('\n') });

  const lap = (k) => rows.slice(1 + k * 14, 1 + (k + 1) * 14);
  const nLaps = Math.floor(N / 14);
  let laps = []; for (let k = 0; k < nLaps; k++) laps.push(lap(k));
  const max = (l, key) => Math.max(...l.map((x) => x[key])), avg = (l, key) => l.reduce((a, x) => a + x[key], 0) / l.length;
  console.log('  volta   heap médio / máx (MB)   geometrias   texturas   programas   objetos na cena   nós DOM   ouvintes');
  laps.forEach((l, k) => console.log(`  ${k + 1}ª      ${avg(l, 'heap').toFixed(1).padStart(6)} / ${max(l, 'heap').toFixed(1).padStart(6)}        ${String(max(l, 'geo')).padStart(6)}     ${String(max(l, 'tex')).padStart(6)}     ${String(max(l, 'prog')).padStart(6)}        ${String(max(l, 'scene')).padStart(8)}    ${String(max(l, 'nodes')).padStart(6)}    ${String(max(l, 'listeners')).padStart(6)}`));
  if (laps.length >= 4) {
    const last = laps[laps.length - 1], prev = laps.slice(0, -1);
    for (const [key, label, tol] of [['geo', 'geometrias do WebGL', 2], ['tex', 'texturas do WebGL', 2], ['prog', 'programas (shaders) do WebGL', 2], ['scene', 'objetos na cena 3D', 6], ['nodes', 'nós de DOM', 60], ['listeners', 'ouvintes de evento', 12]]) {
      const top = Math.max(...prev.map((l) => max(l, key)));
      t.check(max(last, key) <= top + tol, `${label}: a última volta pelas 14 praias não passa do máximo das anteriores`, { bug: 'QA-40', detail: `máximo por volta: ${laps.map((l) => max(l, key)).join(' → ')}` });
    }
    const b = laps[laps.length - 2], grow = avg(last, 'heap') - avg(b, 'heap');
    t.check(grow < Math.max(4, avg(b, 'heap') * 0.12), 'heap de JS: sem salto — a média da última volta não passa da penúltima em mais de 12% (ou 4 MB)', { bug: 'QA-40', detail: `média por volta: ${laps.map((l) => avg(l, 'heap').toFixed(1)).join(' → ')} MB` });
    // estabiliza? depois do aquecimento, duas voltas (28 ondas) não deveriam somar mais que 0,25 MB
    const two = avg(last, 'heap') - avg(laps[laps.length - 3], 'heap');
    t.check(two <= 0.25, 'heap de JS: estabiliza — as duas últimas voltas (28 ondas) não somam mais que 0,25 MB', { bug: 'QA-41', detail: `média por volta, depois de coleta de lixo forçada: ${laps.map((l) => avg(l, 'heap').toFixed(2)).join(' → ')} MB (+${two.toFixed(2)} MB nas duas últimas voltas, ≈ ${Math.round(two * 1024 / 28)} kB por onda)` });
    t.note(`heap por onda (MB): ${rows.slice(1).map((x) => x.heap.toFixed(0)).join(' ')}`);
    t.note(`nós de DOM vivos, máximo por volta: ${laps.map((l) => max(l, 'nodes')).join(' → ')}; elementos presos na página, máximo por volta: ${laps.map((l) => max(l, 'attached')).join(' → ')}`);
    t.note(`perfil gravado: ${rows[rows.length - 1].store} bytes, ${rows[rows.length - 1].best} melhores ondas guardadas`);
  } else t.note('menos de 56 ondas (4 voltas): comparação entre voltas não feita');

  const glErr = await s.ev(() => { const gl = window.__game.view.raw.renderer.getContext(); return { err: gl.getError(), lost: gl.isContextLost() }; });
  t.check(glErr.err === 0 && !glErr.lost, 'WebGL: sem erro pendente e sem perda de contexto no fim', { detail: JSON.stringify(glErr) });
  const { errors, warnings } = s.drain();
  t.check(errors.length === 0, 'maratona de ondas: sem erro de página/console', { detail: errors.slice(0, 4).join('\n') });
  t.check(warnings.length === 0, 'maratona de ondas: sem aviso de console (fora o ruído do GL por software)', { bug: 'QA-42', detail: `${warnings.length} avisos; primeiros: ${[...new Set(warnings)].slice(0, 3).join(' | ')}` });
  t.note(`avisos de ruído do GL por software ignorados: ${s.noise}`);

  // perda de contexto WebGL (o iOS tira o contexto de abas em segundo plano): o jogo se recupera?
  await t.step('perda de contexto', async () => {
    const r = await s.ev(async () => {
      const g = window.__game, R = g.view.raw.renderer, gl = R.getContext();
      const ext = gl.getExtension('WEBGL_lose_context');
      if (!ext) return { skip: true };
      g.goHome(); g.action('surfar'); g.advance(300); g.manualFrame(1 / 60);
      ext.loseContext();
      await new Promise((r) => setTimeout(r, 300));
      const out = { lost: gl.isContextLost(), errs: [] };
      try { g.manualFrame(1 / 60); g.advance(120); } catch (e) { out.errs.push(`com o contexto perdido: ${e.message}`); }
      ext.restoreContext();
      await new Promise((r) => setTimeout(r, 600));
      out.restored = !gl.isContextLost();
      try { g.manualFrame(1 / 60); g.advance(120); g.manualFrame(1 / 60); } catch (e) { out.errs.push(`depois de restaurar: ${e.message}`); }
      const px = new Uint8Array(4); let lum = 0;
      try { R.setRenderTarget(null); for (let k = 0; k < 12; k++) { gl.readPixels(Math.floor((k + 0.5) * gl.drawingBufferWidth / 12), Math.floor(gl.drawingBufferHeight * (0.25 + 0.5 * (k % 2))), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); lum += px[0] + px[1] + px[2]; } } catch (e) { out.errs.push(e.message); }
      out.lum = Math.round(lum / 36); out.state = g.state; out.glErr = gl.getError();
      return out;
    });
    if (r.skip) { t.note('WEBGL_lose_context indisponível: perda de contexto não testada'); return; }
    t.check(r.lost && r.errs.length === 0, 'contexto WebGL perdido no meio da onda: o jogo não lança erro', { bug: 'QA-43', detail: JSON.stringify(r) });
    t.check(r.restored && r.lum > 6, 'contexto WebGL restaurado: a cena volta a ser desenhada (não fica tela preta)', { bug: 'QA-43', detail: JSON.stringify(r) });
    if (!(r.restored && r.lum > 6)) await s.shot('43-tela-preta-depois-de-perder-contexto');
    const e2 = s.drain();
    if (e2.errors.length) t.note(`erros durante a perda de contexto: ${e2.errors.slice(0, 2).join(' | ')}`);
  });

  await s.close();
  t.finish();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
