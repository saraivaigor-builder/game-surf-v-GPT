// QA 5 — aparelhos por EMULAÇÃO: descritores do Playwright (iPhone SE, 12/13/14/15 normal, Mini, Pro Max,
// iPad Mini, iPad Pro 11) nas duas orientações, tela cheia com entalhe simulado (variáveis --st/--sr/--sb/--sl,
// porque o Chromium não tem safe-area), agentes de usuário de navegador interno (Instagram, WhatsApp, Facebook)
// e rotação no meio da onda. Em cada tela: texto cortado, botão escondido/coberto/fora da tela, alvo de toque
// pequeno, coisa embaixo do entalhe, página rolando.
//   node tests/e2e/qa-aparelhos.cjs [porta=5192] [--verboso] [--rapido]
// NÃO é aparelho físico, NÃO é Safari/WebKit: é Chromium headless com tamanho de tela, toque e agente de usuário
// dos descritores, e densidade 1 (o GL por software não aguenta 3×). Barras do Safari, 100dvh de verdade,
// env(safe-area-inset-*) de verdade e a fonte do sistema do iOS não são exercitados.
const qa = require('./qa-_lib.cjs');
const t = qa.suite('qa-aparelhos');
const FAST = qa.FLAGS.has('--rapido');

/** Auditoria da tela atual (roda na página). safe = margens inseguras simuladas, em px. */
const audit = (s, safe) => s.ev((safe) => {
  const W = innerWidth, H = innerHeight, out = [];
  const ui = document.getElementById('ui');
  const shown = (e) => {
    if (!e.getClientRects().length) return false;
    for (let p = e; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < 0.05) return false; if (p.hasAttribute('inert') || p.hidden) return false; }
    return true;
  };
  // texto só para leitor de tela (.sr: 1×1 px recortado) não é texto cortado
  const srOnly = (e) => { for (let p = e; p && p !== ui; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.position === 'absolute' && cs.overflow !== 'visible') { const r = p.getBoundingClientRect(); if (r.width <= 2 && r.height <= 2) return true; } } return false; };
  const scroller = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) return p; } return null; };
  const desc = (e) => `${e.dataset && e.dataset.k ? `[${e.dataset.k}]` : (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : e.tagName.toLowerCase())} "${(e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 26)}"`;
  const box = (r) => `${Math.round(r.left)},${Math.round(r.top)}→${Math.round(r.right)},${Math.round(r.bottom)}`;
  const unsafe = (r) => safe && (r.left < safe.l - 1 || r.top < safe.t - 1 || r.right > W - safe.r + 1 || r.bottom > H - safe.b + 1);
  for (const b of ui.querySelectorAll('[data-k], button')) {
    if (!shown(b)) continue;
    const r = b.getBoundingClientRect(), sc = scroller(b);
    const outside = r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1;
    if (outside && !sc) out.push(['botão fora da tela', `${desc(b)} ${box(r)}`]);
    if (Math.min(r.width, r.height) < 39.5) out.push(['alvo de toque menor que 40 px', `${desc(b)} ${Math.round(r.width)}×${Math.round(r.height)}`]);
    if (sc) {
      // dentro de lista que rola: o botão precisa poder ser trazido para um ponto em que o dedo o alcança
      const keep = [sc.scrollTop, sc.scrollLeft];
      b.scrollIntoView({ block: 'center', inline: 'center' });
      const r2 = b.getBoundingClientRect(), el = document.elementFromPoint(r2.left + r2.width / 2, r2.top + r2.height / 2);
      if (!el || (el !== b && !b.contains(el) && !el.contains(b))) out.push(['botão coberto por outro elemento', `${desc(b)} ← ${el ? desc(el) : 'fora da tela'} (mesmo rolando a lista até ele)`]);
      sc.scrollTop = keep[0]; sc.scrollLeft = keep[1];
    } else if (!outside) {
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (el && el !== b && !b.contains(el) && !el.contains(b)) out.push(['botão coberto por outro elemento', `${desc(b)} ← ${desc(el)}`]);
      if (unsafe(r)) out.push(['botão na área do entalhe/barra', `${desc(b)} ${box(r)}`]);
    }
  }
  // caixa da TINTA de um texto (não a caixa da linha, que tem folga em cima e embaixo): mede a fonte num canvas
  const cvx = document.createElement("canvas").getContext("2d");
  const ink = (node, e) => {
    const cs = getComputedStyle(e);
    cvx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    let str = node.nodeValue.trim(); if (cs.textTransform === 'uppercase') str = str.toUpperCase();
    const m = cvx.measureText(str), fa = m.fontBoundingBoxAscent, fd = m.fontBoundingBoxDescent;
    if (!(fa > 0)) return [];
    const range = document.createRange(); range.selectNodeContents(node);
    return [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2).map((r) => { const base = r.top + (r.height - (fa + fd)) / 2 + fa; return { left: r.left, right: r.right, top: base - m.actualBoundingBoxAscent, bottom: base + m.actualBoundingBoxDescent }; });
  };
  // o trecho está mesmo à vista? (dentro da tela e de toda caixa que recorta: gaveta fechada, lista rolada…)
  const inView = (e, b) => {
    let l = Math.max(0, b.left), t = Math.max(0, b.top), r = Math.min(W, b.right), bt = Math.min(H, b.bottom);
    for (let p = e; p && p !== document.body; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const pr = p.getBoundingClientRect(); l = Math.max(l, pr.left); t = Math.max(t, pr.top); r = Math.min(r, pr.right); bt = Math.min(bt, pr.bottom); } }
    return r - l > 0.6 * (b.right - b.left) && bt - t > 0.6 * (b.bottom - b.top);
  };
  const walker = document.createTreeWalker(ui, NodeFilter.SHOW_TEXT), seen = new Set(), texts = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.nodeValue.trim()) continue;
    const e = n.parentElement;
    if (!e || seen.has(e) || !shown(e) || e.closest('[aria-hidden="true"]') || srOnly(e)) continue;
    seen.add(e);
    const range = document.createRange(); range.selectNodeContents(n);
    const r = range.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    const sc = scroller(e);
    for (const ib of ink(n, e)) if (inView(e, ib)) texts.push({ e, r: ib, sc, txt: n.nodeValue.trim() });
    for (let p = e; p && p !== ui; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const pr = p.getBoundingClientRect(), scrollable = /(auto|scroll)/.test(cs.overflowY + cs.overflowX);
        if (!scrollable && (r.right > pr.right + 2 || r.left < pr.left - 2 || r.bottom > pr.bottom + 3 || r.top < pr.top - 3)) out.push(['texto cortado pela caixa', `${desc(e)} dentro de ${desc(p).split(' ')[0]}`]);
        if (!scrollable && cs.textOverflow === 'ellipsis' && p.scrollWidth > p.clientWidth + 1) out.push(['texto encurtado com reticências', desc(p)]);
        break;
      }
    }
    if (!sc && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) out.push(['texto fora da tela', `${desc(e)} ${box(r)}`]);
    else if (!sc && unsafe(r)) out.push(['texto na área do entalhe/barra', `${desc(e)} ${box(r)}`]);
  }
  // texto por cima de outro texto: a tinta de dois trechos de elementos diferentes ocupa o mesmo lugar
  const dup = new Set();
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j];
    if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e) || a.sc !== b.sc) continue;
    const ix = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), iy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (ix < 4 || iy < 3) continue;
    const key = `${a.txt}|${b.txt}`; if (dup.has(key)) continue; dup.add(key);
    out.push(['texto por cima de outro texto', `"${a.txt.slice(0, 18)}" (${desc(a.e).split(' ')[0]}) × "${b.txt.slice(0, 18)}" (${desc(b.e).split(' ')[0]}), ${Math.round(ix)}×${Math.round(iy)} px de tinta em comum`]);
  }
  // listas que rolam: o último botão precisa parar acima da barra de baixo
  for (const sc of ui.querySelectorAll('*')) {
    if (!shown(sc)) continue; const cs = getComputedStyle(sc);
    // painel que rola na vertical e ainda sobra para o lado: o que passa da largura fica cortado
    if (/(auto|scroll|hidden|clip)/.test(cs.overflowY) && sc.scrollWidth > sc.clientWidth + 3 && !(/(auto|scroll)/.test(cs.overflowX) && sc.scrollHeight <= sc.clientHeight + 1)) {
      const pr = sc.getBoundingClientRect();
      const over = [...sc.querySelectorAll('*')].filter((c) => shown(c) && !c.children.length).map((c) => ({ c, r: c.getBoundingClientRect() })).filter((x) => x.r.width > 0 && x.r.right > pr.right + 2 && x.r.left < pr.right && x.r.bottom > pr.top && x.r.top < pr.bottom && x.r.bottom > 0 && x.r.top < H);
      if (over.length) out.push(['conteúdo cortado na lateral do painel', `${desc(sc).split(' ')[0]} tem ${sc.scrollWidth} px de conteúdo em ${sc.clientWidth} px; cortado: ${[...new Set(over.map((x) => desc(x.c)))].slice(0, 3).join(', ')}`]);
    }
    if (!/(auto|scroll)/.test(cs.overflowY) || sc.scrollHeight <= sc.clientHeight + 1) continue;
    const keep = sc.scrollTop; sc.scrollTop = sc.scrollHeight;
    // o último botão é o que fica mais embaixo com a lista rolada até o fim (não o último do código)
    const bs = [...sc.querySelectorAll('[data-k]')].filter(shown).filter((b) => scroller(b) === sc); const last = bs.sort((a, b) => a.getBoundingClientRect().bottom - b.getBoundingClientRect().bottom)[bs.length - 1];
    if (last) {
      const r = last.getBoundingClientRect();
      const el = document.elementFromPoint(r.left + r.width / 2, Math.min(H - 1, r.bottom - 4));
      if (r.bottom > H - (safe ? safe.b : 0) + 1) out.push(['fim da lista: último botão fica embaixo da borda/barra', `${desc(last)} termina em ${Math.round(r.bottom)} de ${H}${safe ? ` (barra ${safe.b})` : ''}`]);
      else if (r.top > H * 0.4 && el && el !== last && !last.contains(el) && !el.contains(last)) out.push(['fim da lista: último botão fica embaixo da borda/barra', `${desc(last)} fica debaixo de ${desc(el)} no fim da rolagem`]);
    }
    sc.scrollTop = keep;
  }
  const de = document.documentElement;
  if (de.scrollWidth > W + 1 || de.scrollHeight > H + 1 || scrollX || scrollY) out.push(['a página rola', `${de.scrollWidth}×${de.scrollHeight} em ${W}×${H}`]);
  const cv = document.querySelector('canvas');
  if (cv) { const r = cv.getBoundingClientRect(); if (Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1) out.push(['a cena não ocupa a tela inteira', `canvas ${Math.round(r.width)}×${Math.round(r.height)} em ${W}×${H}`]); }
  return out;
}, safe || null);

/** Passeia por todas as telas chamando `each(nome)`; a onda é surfada por robô. */
async function tour(s, each) {
  const act = (name, payload) => s.ev(([name, payload]) => window.__game.action(name, payload || undefined), [name, payload || null]);
  const settle = () => s.sleep(330);
  await settle(); await each('início');
  for (const to of ['praias', 'quiver', 'ajustes', 'treino', 'campeonato', 'desafio']) { await act('ir', { to }); await settle(); await each(to); await act('voltar'); }
  // bateria: tela antes da onda, HUD, pausa, resultado, replay
  await act('ir', { to: 'bateria' }); await act('surfar'); await settle(); await each('bateria (antes da onda)');
  await act('proxima-onda');
  await s.ev(() => { const g = window.__game; const f = g.bots('excelente'); g.autopilot = (st) => f(st); g.advance(120 * 7); g.manualFrame(1 / 60); });
  await settle(); await each('onda (HUD)');
  await s.ev(() => { window.__game.pause(); }); await settle(); await each('pausa');
  await act('ir', { to: 'ajustes' }); await settle(); await each('ajustes por cima da pausa'); await act('voltar'); await settle();
  await s.ev(() => { const g = window.__game; g.action('continuar'); for (let i = 0; i < 6 && g.count; i++) g.manualFrame(0.5); for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); g.autopilot = null; g.manualFrame(1 / 60); });
  await settle(); await s.sleep(400); await each('resultado (bateria)');
  await act('replay'); await settle(); await each('replay'); await act('replay-sair'); await settle();
  await act('sair'); await settle();
  await act('ir', { to: 'recordes' }); await settle(); await each('recordes'); await act('voltar');
  // surfe livre: resultado com recorde
  await act('surfar');
  await s.ev(() => { const g = window.__game; const f = g.bots('excelente'); g.autopilot = (st) => f(st); for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); g.autopilot = null; g.manualFrame(1 / 60); });
  await settle(); await s.sleep(400); await each('resultado (livre)');
  // a mesma tela com uma onda muito boa: números de 5 dígitos (valores postos pelo teste, não surfados)
  await s.ev(() => { const g = window.__game, d = g._resultData; g.ui.show('resultado', { ...d, wave: { ...d.wave, points: 38450, bestCombo: { points: 24680, mult: 4.5, count: 9 }, tubeTime: 11.4, maxSpeed: 58, airMax: 3.2 } }); });
  await settle(); await s.sleep(400); await each('resultado (onda de 38.450 pontos, valores postos pelo teste)');
  await act('sair'); await settle();
}

const NOTCH = {
  'deitado': (n) => ({ t: 0, r: n, b: 21, l: n }),
  'em pé': (n) => ({ t: n, r: 0, b: 34, l: 0 }),
};

(async () => {
  const browser = await qa.chromium.launch();
  const MODELS = ['iPhone SE', 'iPhone SE (3rd gen)', 'iPhone 12 Mini', 'iPhone 12', 'iPhone 12 Pro Max', 'iPhone 13 Mini', 'iPhone 13', 'iPhone 13 Pro Max', 'iPhone 14', 'iPhone 14 Pro Max', 'iPhone 15', 'iPhone 15 Pro Max', 'iPad Mini', 'iPad Pro 11'];
  const runs = [];
  for (const m of MODELS) for (const land of [true, false]) runs.push({ name: `${m} ${land ? 'deitado' : 'em pé'}`, device: land ? `${m} landscape` : m });
  // tela cheia (viewport-fit=cover) com entalhe/ilha simulados
  for (const [label, w, h, n] of [['iPhone 13 tela cheia', 844, 390, 47], ['iPhone 15 Pro Max tela cheia', 932, 430, 59], ['iPhone 12 Mini tela cheia', 812, 375, 50]]) {
    runs.push({ name: `${label} deitado, entalhe ${n} px`, viewport: { width: w, height: h }, safe: NOTCH.deitado(n) });
    runs.push({ name: `${label} em pé, entalhe ${n} px`, viewport: { width: h, height: w }, safe: NOTCH['em pé'](n) });
  }
  // navegadores internos: agente de usuário + a faixa de tela que sobra com as barras do app
  const UA = {
    Instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 324.0.3.25.84 (iPhone14,5; iOS 17_4; pt_BR; pt-BR; scale=3.00; 1170x2532; 584334524)',
    WhatsApp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WhatsApp/2.24.6.77',
    Facebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/455.0.0.36.103;FBBV/580238362;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.4;FBSS/3;FBID/phone;FBLC/pt_BR;FBOP/5;FBRV/582311873]',
  };
  for (const [app, ua] of Object.entries(UA)) {
    runs.push({ name: `navegador interno do ${app}, em pé 390×690`, viewport: { width: 390, height: 690 }, userAgent: ua });
    runs.push({ name: `navegador interno do ${app}, deitado 844×300`, viewport: { width: 844, height: 300 }, userAgent: ua });
  }
  const list = FAST ? runs.filter((_, i) => i % 5 === 0) : runs;

  const summary = {}, shots = new Set(), shotNames = [];
  for (const run of list) {
    let s = null;
    try {
      s = await qa.open({ browser, device: run.device, viewport: run.viewport, userAgent: run.userAgent, coach: false });
      const vp = s.page.viewportSize();
      if (run.safe) await s.ev((sf) => { const st = document.documentElement.style; st.setProperty('--st', sf.t + 'px'); st.setProperty('--sr', sf.r + 'px'); st.setProperty('--sb', sf.b + 'px'); st.setProperty('--sl', sf.l + 'px'); window.dispatchEvent(new Event('resize')); }, run.safe);
      if (run.userAgent) t.check((await s.ev(() => navigator.userAgent)) === run.userAgent, `${run.name}: o agente de usuário do app chegou à página`);
      await s.ev(() => { window.__game.manualFrame(1 / 60); });
      const problems = [];
      await tour(s, async (screen) => {
        const found = await audit(s, run.safe);
        for (const [kind, what] of found) problems.push({ screen, kind, what });
        // prova: uma captura por tipo de problema de layout (no máximo 5 no total), na primeira vez que aparece
        const hit = found.find(([kind]) => /fora da tela|coberto|cortado|por cima|entalhe|rola|fim da lista/.test(kind));
        if (hit && shots.size < 5 && !shots.has(`${hit[0]}|${screen}`)) { shots.add(`${hit[0]}|${screen}`); const slug = `24-${screen}-${run.name}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70); await s.shot(slug); shotNames.push(`qa-${slug}.png (${hit[0]}: ${hit[1]})`); }
      });
      const { errors } = s.drain();
      t.check(errors.length === 0, `${run.name} (${vp.width}×${vp.height}): passeio por todas as telas sem erro de página`, { detail: errors.slice(0, 3).join('\n') });
      const byKind = {};
      for (const p of problems) { (byKind[p.kind] = byKind[p.kind] || []).push(p); const key = `${p.kind} — ${p.screen} — ${p.what.replace(/\d+,\d+→\d+,\d+|\d+×\d+/g, '').trim()}`; (summary[key] = summary[key] || new Set()).add(run.name); }
      for (const kind of ['botão fora da tela', 'botão coberto por outro elemento', 'texto cortado pela caixa', 'texto fora da tela', 'texto por cima de outro texto', 'conteúdo cortado na lateral do painel', 'a página rola', 'a cena não ocupa a tela inteira', 'fim da lista: último botão fica embaixo da borda/barra']) {
        const hits = byKind[kind] || [];
        t.check(hits.length === 0, `${run.name}: sem "${kind}"`, { bug: 'QA-24', detail: hits.slice(0, 4).map((p) => `${p.screen}: ${p.what}`).join('\n') });
      }
      if (run.safe) for (const kind of ['botão na área do entalhe/barra', 'texto na área do entalhe/barra']) {
        const hits = byKind[kind] || [];
        t.check(hits.length === 0, `${run.name}: sem "${kind}"`, { bug: 'QA-25', detail: hits.slice(0, 4).map((p) => `${p.screen}: ${p.what}`).join('\n') });
      }
      const small = byKind['alvo de toque menor que 40 px'] || [];
      t.check(small.length === 0, `${run.name}: todo botão tem pelo menos 40 px no menor lado`, { bug: 'QA-26', detail: small.slice(0, 4).map((p) => `${p.screen}: ${p.what}`).join('\n') });
      const ell = byKind['texto encurtado com reticências'] || [];
      if (ell.length) t.note(`${run.name}: texto encurtado com reticências em ${[...new Set(ell.map((p) => `${p.screen}: ${p.what}`))].slice(0, 3).join(' | ')}`);
      if ((problems.some((p) => /fora da tela|coberto|cortado|entalhe/.test(p.kind))) && /iPhone SE deitado|entalhe 47 px|Instagram, deitado/.test(run.name) && run.name.includes('deitado')) {
        const first = problems.find((p) => /fora da tela|coberto|cortado|entalhe/.test(p.kind));
        t.note(`${run.name}: primeiro problema em "${first.screen}"`);
      }
    } catch (e) { t.check(false, `${run.name}: exceção do teste`, { detail: String(e.message).split('\n')[0] }); }
    if (s) await s.close();
  }

  // resumo: cada problema uma vez, com os aparelhos em que apareceu
  const lines = Object.entries(summary).filter(([k]) => !k.startsWith('texto encurtado')).sort((a, b) => b[1].size - a[1].size);
  if (shotNames.length) console.log(`  capturas: ${shotNames.join(' · ')}`);
  console.log(`  problemas distintos de layout: ${lines.length}`);
  for (const [k, set] of lines.slice(0, 30)) console.log(`   · ${k}  [${set.size} aparelho(s): ${[...set].slice(0, 3).join('; ')}${set.size > 3 ? '…' : ''}]`);

  // ───────────── rotação no meio da onda ─────────────
  for (const dev of ['iPhone 13 landscape', 'iPhone SE landscape', 'iPad Mini']) {
    await t.step(`rotação — ${dev}`, async () => {
      const s = await qa.open({ browser, device: dev, coach: false });
      const vp = s.page.viewportSize();
      await s.go('surfar', (g) => g.state === 'surf');
      await s.ev(() => { const g = window.__game; g.loop.timeScale = 0.02; const f = g.bots('excelente'); g.autopilot = (st) => f(st); g.advance(120 * 8); });
      const a = { w: await s.wave(), d: await s.dbg() };
      await s.page.setViewportSize({ width: vp.height, height: vp.width });
      await s.ev(() => window.dispatchEvent(new Event('orientationchange')));
      await s.sleep(900);
      const b = { w: await s.wave(), d: await s.dbg() };
      t.check(b.d.state === 'surf' && b.d.pauses === a.d.pauses && !b.d.frozen && !b.d.counting, `${dev}: girar no meio da onda não pausa, não congela, não abre contagem`, { bug: 'QA-PAUSA', detail: JSON.stringify(b.d) });
      t.check(b.w.seed === a.w.seed && b.w.points >= a.w.points && b.w.t >= a.w.t && b.w.phase !== 'wipeout', `${dev}: a onda é a mesma depois de girar (semente, pontos e tempo preservados)`, { detail: JSON.stringify([[a.w.seed, a.w.points, a.w.t.toFixed(2)], [b.w.seed, b.w.points, b.w.t.toFixed(2)]]) });
      const lay = await s.ev(() => { const c = document.querySelector('canvas'), r = c.getBoundingClientRect(), p = document.querySelector('.hud__pausa').getBoundingClientRect(); return { cw: Math.round(r.width), ch: Math.round(r.height), W: innerWidth, H: innerHeight, pr: Math.round(p.right), pt: Math.round(p.top), bw: c.width, bh: c.height }; });
      t.check(lay.cw === lay.W && lay.ch === lay.H && lay.pr <= lay.W && lay.pr > lay.W - 90, `${dev}: depois de girar, a cena ocupa a tela nova e o botão de pausa está no canto`, { bug: 'QA-27', detail: JSON.stringify(lay) });
      t.check(Math.abs(lay.bw / lay.bh - lay.W / lay.H) < 0.03, `${dev}: depois de girar, a imagem não fica esticada (proporção do desenho = proporção da tela)`, { bug: 'QA-27', detail: JSON.stringify(lay) });
      const probs = (await audit(s, null)).filter(([k]) => /fora da tela|coberto|cortado|rola|cena/.test(k));
      t.check(probs.length === 0, `${dev}: HUD inteiro na tela depois de girar`, { bug: 'QA-27', detail: probs.slice(0, 3).map((p) => p.join(': ')).join('\n') });
      // o dedo continua mandando depois de girar
      await s.ev(() => { window.__game.autopilot = null; });
      await s.touch('touchStart', [[lay.W / 2, lay.H * 0.7, 1]]); await s.touch('touchMove', [[lay.W / 2, lay.H * 0.7 - 90, 1]]);
      const it = await s.ev(() => { const i = window.__game.input.intent(); return Math.hypot(i.steerX, i.steerY); });
      await s.touch('touchEnd', []);
      t.check(it > 0.3, `${dev}: depois de girar, o toque continua comandando`, { detail: `|comando| = ${it.toFixed(2)}` });
      // gira de volta e termina a onda
      await s.page.setViewportSize(vp); await s.ev(() => window.dispatchEvent(new Event('orientationchange'))); await s.sleep(700);
      const end = await s.ev(() => { const g = window.__game; g.loop.timeScale = 1; const f = g.bots('excelente'); g.autopilot = (st) => f(st); for (let i = 0; i < 400 && g.state === 'surf'; i++) g.advance(60); g.autopilot = null; return { state: g.state, pts: g._resultData && g._resultData.wave.points }; });
      t.check(end.state === 'resultado' && end.pts >= a.w.points, `${dev}: a onda girada duas vezes termina no resultado com os pontos`, { detail: JSON.stringify(end) });
      const { errors } = s.drain();
      t.check(errors.length === 0, `${dev}: rotação sem erro de página`, { detail: errors.slice(0, 3).join('\n') });
      await s.close();
    });
  }

  await browser.close();
  t.finish();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
