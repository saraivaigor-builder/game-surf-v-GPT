// MARÉ ALTA — medidor de quadros para rodar NO APARELHO (iPhone/iPad), dentro da própria página do jogo.
// Não faz parte do jogo: é colado no console do Web Inspector do Safari (Mac + cabo) ou aberto como favorito
// "javascript:" (ver docs/relatorios/desempenho.md, roteiro de 10 minutos). `node tools/perf/medidor-favorito.mjs`
// gera a versão de uma linha.
//
// O que mostra (painel pequeno no alto da tela, atualizado uma vez por segundo):
//   - intervalo entre quadros do requestAnimationFrame: quadros por segundo, mediana, p95, p99 e pior (últimos 10 s);
//   - quadros longos desde o início: acima de 25 ms (perdeu um quadro de 60 Hz) e acima de 50 ms (engasgo);
//   - o que o governador de qualidade está fazendo: nível, escala, pixel ratio, tamanho real do canvas, média dele;
//   - tempo que o jogo diz gastar refazendo a malha da onda (stats().malhaMs).
// Guarda, por estado do jogo (menu, surf, pausa, resultado…), a distribuição dos quadros, e toda mudança de
// nível ou de resolução com a hora. O botão "copiar" põe o resumo (JSON) na área de transferência.
(() => {
  if (window.__medidor) { window.__medidor.painel.remove(); cancelAnimationFrame(window.__medidor.raf); }
  const g = window.__game;
  if (!g) { alert('Maré Alta: window.__game não existe nesta página'); return; }
  const M = window.__medidor = { inicio: performance.now(), janela: [], estados: {}, mudancas: [], longos25: 0, longos50: 0, total: 0, raf: 0 };
  const painel = M.painel = document.createElement('div');
  painel.setAttribute('data-input-allow-click', '');
  painel.style.cssText = 'position:fixed;left:calc(env(safe-area-inset-left,0px) + 6px);top:calc(env(safe-area-inset-top,0px) + 4px);z-index:99999;font:11px/1.25 ui-monospace,Menlo,monospace;color:#fff;background:rgba(0,0,0,.62);padding:4px 6px;border-radius:6px;white-space:pre;pointer-events:none;max-width:96vw';
  const texto = document.createElement('div');
  const botao = document.createElement('button');
  botao.textContent = 'copiar'; botao.setAttribute('data-input-allow-click', '');
  botao.style.cssText = 'pointer-events:auto;font:inherit;margin-top:3px;padding:2px 8px;border:1px solid #fff;border-radius:4px;background:transparent;color:#fff';
  painel.append(texto, botao); document.body.appendChild(painel);

  const pct = (a, p) => { if (!a.length) return 0; const s = Float64Array.from(a).sort(); const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
  const stats = () => { try { return g.view.raw.stats(); } catch (e) { return null; } };
  const canvas = () => { const c = document.querySelector('#gl'); return c ? c.width + '×' + c.height : '?'; };
  let ult = 0, ultSeg = 0, ultNivel = null, ultEscala = null;

  const resumo = () => {
    const porEstado = {};
    for (const [k, e] of Object.entries(M.estados)) porEstado[k] = { quadros: e.n, segundos: +(e.soma / 1000).toFixed(1), fpsMedio: +(1000 * e.n / e.soma).toFixed(1), msMediana: +pct(e.amostra, 0.5).toFixed(1), msP95: +pct(e.amostra, 0.95).toFixed(1), msP99: +pct(e.amostra, 0.99).toFixed(1), msPior: +e.pior.toFixed(1), acimaDe25ms: e.l25, acimaDe50ms: e.l50 };
    return { quando: new Date().toISOString(), aparelho: navigator.userAgent, tela: `${screen.width}×${screen.height} @${devicePixelRatio}`, janela: `${innerWidth}×${innerHeight}`, segundos: +((performance.now() - M.inicio) / 1000).toFixed(0), porEstado, mudancasDoGovernador: M.mudancas, agora: stats(), canvas: canvas() };
  };
  M.resumo = resumo;
  botao.addEventListener('click', () => {
    const t = JSON.stringify(resumo(), null, 1);
    const ok = () => { botao.textContent = 'copiado'; setTimeout(() => { botao.textContent = 'copiar'; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, () => prompt('Copie o resultado:', t));
    else prompt('Copie o resultado:', t);
  });

  const quadro = (agora) => {
    M.raf = requestAnimationFrame(quadro);
    if (ult) {
      const dt = agora - ult;
      if (dt < 1000) {                                     // buraco (aba escondida, bloqueio de tela) não é quadro
        M.total++; M.janela.push(dt); if (M.janela.length > 600) M.janela.shift();
        if (dt > 25) M.longos25++; if (dt > 50) M.longos50++;
        const k = g.state || '?', e = M.estados[k] || (M.estados[k] = { n: 0, soma: 0, pior: 0, l25: 0, l50: 0, amostra: [] });
        e.n++; e.soma += dt; if (dt > e.pior) e.pior = dt; if (dt > 25) e.l25++; if (dt > 50) e.l50++;
        if (e.amostra.length < 20000) e.amostra.push(dt); else e.amostra[(Math.random() * 20000) | 0] = dt;
      }
    }
    ult = agora;
    if (agora - ultSeg < 1000) return;
    ultSeg = agora;
    const s = stats();
    if (s) {
      const t = +((agora - M.inicio) / 1000).toFixed(1);
      if (ultNivel !== null && s.nivel !== ultNivel) M.mudancas.push({ t, estado: g.state, nivel: ultNivel + '→' + s.nivel, pixelRatio: s.dpr });
      else if (ultEscala !== null && s.escala !== ultEscala) M.mudancas.push({ t, estado: g.state, nivel: s.nivel, escala: ultEscala + '→' + s.escala, pixelRatio: s.dpr });
      ultNivel = s.nivel; ultEscala = s.escala;
    }
    const j = M.janela, ult60 = j.slice(-60), fps = ult60.length ? 1000 * ult60.length / ult60.reduce((a, b) => a + b, 0) : 0;
    texto.textContent =
      `${fps.toFixed(0)} q/s · ms ${pct(j, 0.5).toFixed(1)} med · ${pct(j, 0.95).toFixed(1)} p95 · ${pct(j, 0.99).toFixed(1)} p99 · ${Math.max(0, ...j).toFixed(0)} pior\n` +
      `longos: ${M.longos25} >25 ms · ${M.longos50} >50 ms de ${M.total}\n` +
      (s ? `${s.nivel} · escala ${s.escala} · pr ${s.dpr} · ${canvas()} · gov ${s.emaMs} ms\nmalha ${s.malhaMs} ms · ${s.triangulos} tri · ${s.drawCalls} des · ${g.state} · ${M.mudancas.length} mud.` : g.state);
  };
  M.raf = requestAnimationFrame(quadro);
})();
