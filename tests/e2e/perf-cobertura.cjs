// Quanto da tela cada coisa cobre durante uma onda — insumo da ANÁLISE de carga de GPU (não é medição de GPU).
//   node tests/e2e/perf-cobertura.cjs [--praias arpoador,cacimba,itauna] [--nivel medio] [--quadros 900] [--cada 45] [--porta 5193]
// Método: a cada N quadros de uma onda de robô, o mesmo quadro é desenhado de novo com UM objeto escondido
// (`visible = false`) e os pixels são comparados com o desenho completo (readPixels). Pixel diferente = pixel
// cuja cor final depende daquele objeto. É uma contagem de pixels VISÍVEIS: não conta o que foi desenhado e
// depois coberto (sobreposição escondida), então é um piso do número de pixels sombreados por aquele shader.
// A fração não depende da resolução (o desenho é por software aqui; isto conta pixels, não mede tempo).
const L = require('./perf-_lib.cjs');

(async () => {
  const praias = L.arg('praias', 'arpoador,cacimba,itauna').split(','), nivel = L.arg('nivel', 'medio');
  const quadros = +L.arg('quadros', 900), cada = +L.arg('cada', 45);
  const build = L.idDoBuild();
  console.log(`# perf-cobertura  ${L.utc()}  commit ${build && build.commit}  pacote ${build && build.sha1}  nível ${nivel}, janela 844×390, uma amostra a cada ${cada} quadros`);
  const { browser, page, erros } = await L.abrir();
  const out = { build, geradoEm: L.utc(), nivel, praias: {} };
  try {
    console.log('praia      | amostras | água: mediana (mín–máx) | céu e fundo | cenário | spray (partículas) | rastro | surfista e prancha');
    for (const praia of praias) {
      const info = await L.entrarNaOnda(page, { praia, nivel, bot: 'variado', semente: 12345 });
      const r = await page.evaluate(({ quadros, cada }) => {
        const g = window.__game, v = g.view.raw, gl = v.renderer.getContext();
        const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, n = w * h;
        const ler = () => { v.render(); const b = new Uint8Array(n * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
        const dif = (a, b) => { let c = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 2 || Math.abs(a[i + 1] - b[i + 1]) > 2 || Math.abs(a[i + 2] - b[i + 2]) > 2) c++; return c / n; };
        const alvos = {
          agua: () => [v.waveObj], cenario: () => (v.scenery ? [v.scenery] : []), spray: () => [v.particles.mesh],
          rastro: () => [v.trail.mesh], surfista: () => (v.surfer ? [v.surfer.group] : []),
        };
        const am = [];
        for (let q = 1; q <= quadros && g.state === 'surf'; q++) {
          g.manualFrame(1 / 60);
          if (q % cada) continue;
          const cheio = ler(), linha = { q };
          let coberto = null;
          for (const k of Object.keys(alvos)) {
            const objs = alvos[k]().filter((o) => o && o.visible);
            for (const o of objs) o.visible = false;
            const sem = objs.length ? ler() : cheio;
            for (const o of objs) o.visible = true;
            linha[k] = objs.length ? dif(cheio, sem) : 0;
          }
          // céu e fundo: o que sobra quando tudo o mais some = pixels em que só o céu aparece
          const todos = Object.keys(alvos).flatMap((k) => alvos[k]()).filter((o) => o && o.visible);
          for (const o of todos) o.visible = false;
          const soCeu = ler();
          for (const o of todos) o.visible = true;
          linha.ceu = 1 - dif(cheio, soCeu);
          am.push(linha);
        }
        v.render();
        return { w, h, am, estado: g.state };
      }, { quadros, cada });
      const col = (k) => { const s = L.resumo(r.am.map((a) => a[k] * 100)); return `${L.f(s.med, 1)} % (${L.f(Math.min(...r.am.map((a) => a[k] * 100)), 1)}–${L.f(s.max, 1)})`; };
      out.praias[praia] = { onda: info, canvas: [r.w, r.h], amostras: r.am };
      console.log(`${praia.padEnd(10)} | ${String(r.am.length).padStart(3)} | ${col('agua')} | ${col('ceu')} | ${col('cenario')} | ${col('spray')} | ${col('rastro')} | ${col('surfista')}`);
    }
    if (erros.length) console.log('erros de página:', erros.slice(0, 3));
  } finally { await browser.close(); }
  console.log('\n(pixels cuja cor final depende de cada objeto; as colunas somam mais de 100 % onde há transparência por cima da água)');
  console.log('salvo em', L.salvar(L.arg('saida', 'cobertura.json'), out));
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
