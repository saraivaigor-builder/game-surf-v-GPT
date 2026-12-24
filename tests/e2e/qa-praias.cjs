// QA 3 — 14 praias × 3 tamanhos × lados: toda combinação entra na água e chega ao resultado sem erro de página?
// As condições (vento, maré, hora) chegam à onda e à cena? Alguma praia acaba a onda em menos de 8 s para um
// robô competente, ou passa de 35 s?
//   node tests/e2e/qa-praias.cjs [porta=5192] [--verboso] [--tabela]
// Chromium headless com GL por software; não é aparelho físico. As ondas são surfadas pelos robôs "variado" e
// "excelente" da simulação (game.bots), adiantadas por game.advance(); um quadro é desenhado por praia × hora.
const qa = require('./qa-_lib.cjs');
const t = qa.suite('qa-praias');
const SIZES = ['pequeno', 'medio', 'grande'];

(async () => {
  const s = await qa.open({ coach: false, viewport: { width: 667, height: 375 } });
  await s.ev(() => { window.__game.manualFrame(1 / 60); });      // para o laço de desenho: o teste desenha quando quer

  const rows = [];
  for (const id of qa.BEACH_IDS) {
    // ── parte 1: tamanhos × lados, duas ondas por combinação (dois robôs competentes)
    const r = await s.ev(([id, SIZES]) => {
      const g = window.__game, out = { id, combos: [], errs: [], info: null };
      const guard = (label, fn) => { try { return fn(); } catch (e) { out.errs.push(`${label}: ${e.message}`); return null; } };
      guard('praia', () => { g.action('ir', { to: 'praias' }); g.action('praia', { id }); });
      const b = g.profile.beach;
      out.info = { leftShare: b.leftShare, tides: b.tides, hours: b.hours, name: b.name };
      for (const size of SIZES) for (const side of ['auto', 'esquerda', 'direita']) {
        const c = { size, side, runs: [] };
        for (const bot of ['variado', 'excelente']) {
          guard(`${size}/${side}/${bot}`, () => {
            if (g.state !== 'praias') g.action('ir', { to: 'praias' });
            g.action('condicao', { key: 'size', value: size }); g.action('condicao', { key: 'side', value: side });
            g.action('surfar');
            if (g.state !== 'surf') throw new Error(`não entrou na água (estado ${g.state})`);
            const m = g.run.meta; c.metaSide = m.side; c.condSide = m.cond.side; c.condSize = m.cond.size; c.beach = m.beachId; c.height = +g.run.ride.wave.spec.height.toFixed(2);
            const f = g.bots(bot, { seed: 7 }); g.autopilot = (st) => f(st);
            for (let i = 0; i < 300 && g.state === 'surf'; i++) g.advance(60);
            g.autopilot = null;
            const d = g._resultData;
            if (g.state !== 'resultado' || !d) throw new Error(`não chegou ao resultado (estado ${g.state}, t=${g.run && g.run.ride.state.t.toFixed(1)})`);
            c.runs.push({ bot, dur: d.wave.duration, end: d.wave.endReason, wipe: !!d.wave.wipeout, pts: d.wave.points, nota: d.wave.nota });
            g.action('sair');
          });
          g.autopilot = null;
          if (g.state === 'surf' || g.state === 'resultado') guard('sair', () => g.action('sair'));
        }
        out.combos.push(c);
      }
      return out;
    }, [id, SIZES]);

    t.check(r.errs.length === 0, `${id}: todas as combinações de tamanho × lado entram na água e chegam ao resultado`, { bug: 'QA-P1', detail: r.errs.slice(0, 4).join('\n') });
    const ok = r.combos.filter((c) => c.runs.length === 2);
    t.check(ok.every((c) => c.beach === id && c.condSize === c.size), `${id}: a onda é da praia e do tamanho escolhidos`);
    // tamanho → altura da onda cresce
    const h = SIZES.map((sz) => (ok.find((c) => c.size === sz && c.side === 'auto') || {}).height);
    t.check(h[0] < h[1] && h[1] < h[2], `${id}: pequeno < médio < grande na altura da onda`, { detail: `alturas ${h.join(' / ')} m` });
    // lados: quando a praia tem os dois, esquerda e direita dão lados opostos; quando não tem, o pedido cai em "auto"
    const both = r.info.leftShare >= 0.06 && r.info.leftShare <= 0.94;
    const L = ok.filter((c) => c.side === 'esquerda'), R = ok.filter((c) => c.side === 'direita');
    if (both) t.check(L.length && R.length && L.every((c) => c.condSide === 'esquerda' && c.metaSide === L[0].metaSide) && R.every((c) => c.condSide === 'direita' && c.metaSide === -L[0].metaSide), `${id}: "esquerda" e "direita" entram em lados opostos`, { detail: JSON.stringify({ L: L.map((c) => c.metaSide), R: R.map((c) => c.metaSide) }) });
    else {
      const blocked = r.info.leftShare < 0.06 ? L : R;
      t.check(blocked.every((c) => c.condSide === 'auto'), `${id}: o lado que a praia não tem cai em "automático"`, { detail: JSON.stringify(blocked.map((c) => [c.condSide, c.metaSide])) });
    }
    // durações
    const durs = ok.flatMap((c) => c.runs.map((x) => x.dur));
    const bestPer = ok.map((c) => ({ c, best: Math.max(...c.runs.map((x) => x.dur)) }));
    const short = bestPer.filter((x) => x.best < 8);
    const long = ok.flatMap((c) => c.runs.filter((x) => x.dur > 35).map((x) => `${c.size}/${c.side}/${x.bot}: ${x.dur} s (${x.end})`));
    t.check(short.length === 0, `${id}: nenhuma combinação acaba em menos de 8 s para os dois robôs competentes`, { bug: 'QA-20', detail: short.map((x) => `${x.c.size}/${x.c.side}: ${x.c.runs.map((y) => `${y.bot} ${y.dur} s (${y.end})`).join(', ')}`).slice(0, 5).join('\n') });
    t.check(long.length === 0, `${id}: nenhuma onda passa de 35 s`, { bug: 'QA-21', detail: long.slice(0, 5).join('\n') });
    const wipes = ok.flatMap((c) => c.runs).filter((x) => x.wipe).length, n = ok.length * 2;
    const under12 = ok.flatMap((c) => c.runs).filter((x) => x.dur < 12).length;
    rows.push({ id, min: Math.min(...durs), med: durs.slice().sort((a, b) => a - b)[durs.length >> 1], max: Math.max(...durs), wipes, n, under12, zero: ok.flatMap((c) => c.runs).filter((x) => x.pts === 0).length });

    // ── parte 2: vento × maré mudam a onda; cada hora é desenhada uma vez
    const c2 = await s.ev(([id]) => {
      const g = window.__game, out = { errs: [], specs: {}, hours: [] };
      const guard = (label, fn) => { try { return fn(); } catch (e) { out.errs.push(`${label}: ${e.message}`); return null; } };
      const b = g.profile.beach;
      const enter = (patch) => {
        if (g.state !== 'praias') g.action('ir', { to: 'praias' });
        g.action('condicao', { key: 'size', value: 'medio' }); g.action('condicao', { key: 'side', value: 'auto' });
        for (const k of Object.keys(patch)) g.action('condicao', { key: k, value: patch[k] });
        g.action('surfar');
        if (g.state !== 'surf') throw new Error(`não entrou na água (estado ${g.state})`);
      };
      for (const wind of ['terral', 'sem-vento', 'lateral', 'maral']) for (const tide of b.tides) {
        guard(`${wind}/${tide}`, () => {
          enter({ wind, tide, hour: b.bestHour });
          const sp = g.run.ride.wave.spec, m = g.run.meta.cond;
          out.specs[`${wind}/${tide}`] = { hollow: +sp.hollow.toFixed(3), power: +sp.power.toFixed(3), wind: m.wind, tide: m.tide, vw: g.view.raw.conditions && g.view.raw.conditions.wind, vt: g.view.raw.conditions && g.view.raw.conditions.tide };
          g.advance(90); g.action('sair');
        });
      }
      for (const hour of ['amanhecer', 'manha', 'meio-dia', 'tarde', 'por-do-sol', 'crepusculo', 'noite']) {
        guard(`hora ${hour}`, () => {
          enter({ wind: b.bestWind, tide: b.bestTide, hour });
          const applied = g.run.meta.cond.hour;
          g.advance(240);
          g.manualFrame(1 / 60);
          const V = g.view.raw, R = V.renderer, gl = R.getContext();
          R.setRenderTarget(null);
          const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4);
          let lum = 0, n = 0, top = 0;
          for (let iy = 0; iy < 6; iy++) for (let ix = 0; ix < 10; ix++) {
            gl.readPixels(Math.floor((ix + 0.5) * w / 10), Math.floor((iy + 0.5) * h / 6), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            const l = 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]; lum += l; n++; if (iy >= 4) top += l;
          }
          out.hours.push({ asked: hour, applied, allowed: b.hours.includes(hour), viewHour: V._hour, lum: Math.round(lum / n), sky: Math.round(top / 20), glErr: gl.getError() });
          g.action('sair');
        });
      }
      return out;
    }, [id]);
    t.check(c2.errs.length === 0, `${id}: todos os ventos × marés × horas entram na água`, { bug: 'QA-P1', detail: c2.errs.slice(0, 4).join('\n') });
    const sp = c2.specs, keys = Object.keys(sp);
    t.check(keys.every((k) => `${sp[k].wind}/${sp[k].tide}` === k && sp[k].vw === sp[k].wind && sp[k].vt === sp[k].tide), `${id}: vento e maré escolhidos chegam à onda e à cena`, { detail: JSON.stringify(sp).slice(0, 300) });
    const tide0 = r.info.tides[0];
    t.check(sp[`terral/${tide0}`] && sp[`maral/${tide0}`] && sp[`terral/${tide0}`].hollow > sp[`maral/${tide0}`].hollow, `${id}: terral deixa a onda mais cavada que maral`, { detail: JSON.stringify([sp[`terral/${tide0}`], sp[`maral/${tide0}`]]) });
    if (r.info.tides.includes('seca') && r.info.tides.includes('cheia')) t.check(sp['terral/seca'].hollow > sp['terral/cheia'].hollow, `${id}: maré seca mais cavada que maré cheia`);
    const hrs = c2.hours;
    t.check(hrs.every((x) => (x.allowed ? x.applied === x.asked && x.viewHour === x.asked : x.applied !== x.asked)), `${id}: a hora escolhida chega à cena (e hora não oferecida pela praia não entra)`, { detail: JSON.stringify(hrs.map((x) => [x.asked, x.applied, x.viewHour])) });
    t.check(hrs.every((x) => x.glErr === 0 && x.lum > 4), `${id}: cada hora desenha um quadro sem erro de GL e sem tela preta`, { bug: 'QA-P2', detail: JSON.stringify(hrs.map((x) => [x.applied, x.lum, x.glErr])) });
    const noon = hrs.find((x) => x.applied === 'meio-dia'), night = hrs.find((x) => x.applied === 'noite'), dusk = hrs.find((x) => x.applied === 'crepusculo');
    const dark = night || dusk;
    if (noon && dark) t.check(dark.lum < noon.lum, `${id}: ${dark.applied} sai mais escuro que meio-dia no quadro desenhado`, { detail: `luminância média ${dark.lum} × ${noon.lum}` });
    const { errors, warnings } = s.drain();
    t.check(errors.length === 0, `${id}: sem erro de página/console`, { detail: errors.slice(0, 3).join('\n') });
    if (warnings.length) t.note(`${id}: avisos de console: ${warnings.slice(0, 2).join(' | ')}`);
  }

  console.log('  praia          mín   med   máx  (s)   quedas  <12 s  0 pts   — 2 robôs × 3 tamanhos × 3 lados');
  for (const x of rows) console.log(`  ${x.id.padEnd(13)} ${String(x.min).padStart(5)} ${String(x.med).padStart(5)} ${String(x.max).padStart(5)}        ${String(x.wipes).padStart(2)}/${x.n}   ${String(x.under12).padStart(2)}     ${String(x.zero).padStart(2)}`);

  await s.close();
  t.finish();
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
