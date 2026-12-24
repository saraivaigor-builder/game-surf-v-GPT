'use strict';
// Ponta a ponta do motor de áudio num AudioContext de verdade (Chromium headless):
//   node --test tests/e2e/audio-e2e.cjs        (ou: node tests/e2e/audio-all.cjs)
// Cobre: a bancada carrega sem erro; destravar só depois de um gesto; eventos e estados absurdos não
// derrubam nada; suspend()/resume() e aba oculta; o vigia que solta o tubo; o contrato que o jogo usa.
// O que este teste NÃO prova: como soa. E não roda em Safari, iOS ou aparelho físico.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ensureBench, stopBench, openBench } = require('./audio-_lib.cjs');

test.before(ensureBench);
test.after(stopBench);

const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const estado = (page) => page.evaluate(() => window.audio.getState());

/** Nível da saída do motor (depois do limitador), medido por um AnalyserNode durante ~190 ms. */
async function nivel(page, esperaMs = 260) {
  await page.evaluate(() => {
    const g = window.audio.debug.grafo, c = window.audio.debug.ctx;
    if (!window.__an) { window.__an = c.createAnalyser(); window.__an.fftSize = 8192; g.saida.connect(window.__an); }
  });
  await dorme(esperaMs);
  return page.evaluate(() => {
    const an = window.__an, x = new Float32Array(an.fftSize); an.getFloatTimeDomainData(x);
    let q = 0, p = 0, ruim = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i]; if (!Number.isFinite(v)) ruim++; else { q += v * v; if (Math.abs(v) > p) p = Math.abs(v); } }
    const rms = Math.sqrt(q / x.length);
    return { rmsDb: rms > 0 ? 20 * Math.log10(rms) : -Infinity, pico: p, naoFinitos: ruim };
  });
}
/** Nível médio (energia) de várias janelas seguidas do analisador: ruído grave medido em 186 ms só oscila vários dB. */
async function nivelMedio(page, ms = 900) {
  await nivel(page, 0);
  return page.evaluate(async (ms) => {
    const an = window.__an, x = new Float32Array(an.fftSize); let q = 0, n = 0;
    const fim = performance.now() + ms;
    while (performance.now() < fim) {
      await new Promise((r) => setTimeout(r, 190));
      an.getFloatTimeDomainData(x); for (let i = 0; i < x.length; i++) q += x[i] * x[i]; n += x.length;
    }
    return { rmsDb: q > 0 ? 10 * Math.log10(q / n) : -Infinity };
  }, ms);
}
async function ateRodar(page, ms = 4000) {
  await page.waitForFunction(() => window.audio.getState().contexto === 'running', null, { timeout: ms });
}
const semErros = async (page, erros, onde) => {
  assert.deepEqual(erros, [], `erros de página ${onde}`);
  assert.deepEqual((await estado(page)).erros, {}, `erros internos do motor ${onde}`);
};

test('a bancada carrega sem erro e expõe a API pública inteira', async () => {
  const { browser, page, erros } = await openBench();
  try {
    const api = await page.evaluate(() => {
      const a = window.audio, f = (o, ks) => ks.filter((k) => typeof o[k] !== 'function');
      return {
        faltam: f(a, ['unlock', 'setVolumes', 'setScene', 'startRide', 'endRide', 'frame', 'onEvent', 'ui', 'suspend', 'resume', 'getState', 'setStereo', 'dispose']),
        faltamMusica: f(a.music, ['play', 'next', 'stop', 'list', 'current', 'pick']),
        cenas: a.scenes, contexto: a.getState().contexto,
      };
    });
    assert.deepEqual(api.faltam, []);
    assert.deepEqual(api.faltamMusica, []);
    assert.deepEqual(api.cenas, ['menu', 'onda', 'replay', 'resultado', 'pausa']);
    assert.equal(api.contexto, 'nenhum', 'nenhum AudioContext pode existir antes do primeiro gesto');
    // antes de destravar, tudo tem de ser chamável e inofensivo
    await page.evaluate(() => {
      const a = window.audio, st = window.__lab.estadoBase({ speed: 9, covered: true, tubeDepth: 0.5 });
      a.setVolumes({ music: 0.5, sfx: 0.5, ambience: 0.5 }); a.setScene('onda'); a.startRide({ side: -1, wave: { height: 1.5 } });
      a.frame(st, 0.016); a.onEvent({ type: 'turn', power: 1 }); a.ui('confirmar'); a.music.play('mare-mansa'); a.music.next();
      a.suspend(); a.resume(); a.endRide(); a.setStereo(1);
    });
    assert.equal((await estado(page)).contexto, 'nenhum', 'chamar a API antes do gesto não pode criar contexto');
    await semErros(page, erros, 'antes de destravar');
  } finally { await browser.close(); }
});

// O Chromium headless deste ambiente não bloqueia áudio sem gesto: ignora --autoplay-policy e
// navigator.userActivation.isActive já nasce true. Por isso a regra do iOS é EMULADA na página, na forma
// mais estrita: o contexto nasce suspenso e resume() só é atendido se for chamado de dentro de um evento
// de entrada CONFIÁVEL (isTrusted, gerado pelo toque/clique do Playwright via CDP) dos tipos que o Safari
// aceita (touchend, click, mouseup, pointerup, keydown). Fora disso a promessa fica pendente ou é rejeitada.
const politica = (modo) => `(() => {
  let gesto = 0;
  for (const tipo of ['touchend', 'click', 'mouseup', 'pointerup', 'keydown']) {
    window.addEventListener(tipo, (e) => { if (e.isTrusted) { gesto++; setTimeout(() => { gesto--; }, 0); } }, { capture: true });
  }
  const Real = window.AudioContext;
  class Travado extends Real {
    constructor(o) { super(o); this.__livre = false; this.__negados = 0; super.suspend().catch(() => {}); }
    get state() { return this.__livre ? super.state : 'suspended'; }
    resume() {
      if (!this.__livre && gesto <= 0) {
        this.__negados++;
        return ${modo === 'rejeita' ? "Promise.reject(new DOMException('precisa de gesto', 'NotAllowedError'))" : 'new Promise(() => {})'};
      }
      this.__livre = true; return super.resume();
    }
  }
  window.AudioContext = Travado; window.webkitAudioContext = Travado;
})();`;

for (const modo of ['pendente', 'rejeita']) {
  test(`destravar: sem gesto fica suspenso e mudo, sem erro; um toque em qualquer lugar põe para rodar (resume ${modo})`, async () => {
    const { browser, page, erros } = await openBench({ init: politica(modo) });
    try {
      const r = await page.evaluate(() => {
        const a = window.audio, ok = a.unlock();
        a.setScene('menu'); a.music.play('sol-na-varanda'); a.frame(null, 0.016); a.onEvent({ type: 'ui:tap' });
        return { ok, contexto: a.getState().contexto, negados: a.debug.ctx.__negados };
      });
      assert.equal(r.ok, true, 'unlock() devolve true: o contexto existe, só não roda ainda');
      assert.equal(r.contexto, 'suspended');
      assert.ok(r.negados >= 1, 'o resume() fora do gesto foi de fato negado pela política emulada');
      await dorme(400);
      assert.equal((await estado(page)).contexto, 'suspended', 'continua suspenso enquanto não houver gesto');
      await semErros(page, erros, 'com o contexto bloqueado');
      await page.mouse.click(3, 3);                       // gesto de verdade, fora de qualquer botão
      await ateRodar(page);
      const t0 = await page.evaluate(() => window.audio.debug.ctx.currentTime);
      await dorme(300);
      const t1 = await page.evaluate(() => window.audio.debug.ctx.currentTime);
      assert.ok(t1 > t0 + 0.1, `o relógio do contexto anda depois do gesto (${t0} → ${t1})`);
      const n = await nivel(page, 900);
      assert.ok(n.rmsDb > -60, `há som depois do gesto (${n.rmsDb.toFixed(1)} dBFS)`);
      await semErros(page, erros, 'depois do gesto');
    } finally { await browser.close(); }
  });
}

test('destravar pelo botão com toque (iPhone emulado): unlock() dentro do gesto → running', async () => {
  const { browser, page, erros } = await openBench({ init: politica('pendente'), context: { viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 } });
  try {
    assert.equal((await estado(page)).contexto, 'nenhum');
    await page.tap('#ativar');
    await ateRodar(page);
    const s = await estado(page);
    assert.equal(s.desbloqueado, true);
    assert.equal(await page.evaluate(() => window.audio.unlock()), true, 'unlock() é idempotente');
    assert.equal(await page.evaluate(() => window.audio.debug.ctx.__negados), 0, 'nenhum resume() foi tentado fora do gesto');
    await semErros(page, erros, 'no toque');
  } finally { await browser.close(); }
});

test('interrupção do sistema (contexto suspenso por fora): o próximo gesto retoma, com som', async () => {
  const { browser, page, erros } = await openBench();
  try {
    await page.click('#ativar'); await ateRodar(page);
    await page.evaluate(() => { const a = window.audio; a.setVolumes({ music: 1, sfx: 1, ambience: 1 }); a.setScene('menu'); a.music.play('batuque-do-farol'); });
    await page.waitForFunction(() => window.audio.getState().pendentes === 0, null, { timeout: 20000 });
    assert.ok((await nivel(page, 1500)).rmsDb > -45, 'tocando antes da interrupção');
    // agendador em tempo real: com o jogo mandando quadros, nenhuma nota atrasada nem renderizada em cima da hora
    const ag1 = await page.evaluate(() => { const m = window.audio.debug.grafo.mus; return { reancoras: m.reancoras, tardios: m.rendersTardios }; });
    assert.deepEqual(ag1, { reancoras: 0, tardios: 0 }, 'trilha em dia no tempo real');
    // engasgo de 700 ms na thread principal (maior que a antecipação do agendador): reancora e segue, sem despejar notas
    const ag2 = await page.evaluate(async () => {
      const fim = performance.now() + 700; while (performance.now() < fim) { /* trava */ }
      await new Promise((r) => setTimeout(r, 400));
      const m = window.audio.debug.grafo.mus; return { reancoras: m.reancoras, vozes: m.vozes, max: m.maxVozes };
    });
    assert.ok(ag2.reancoras >= 1, 'depois do engasgo a trilha reancora o relógio');
    assert.ok(ag2.max <= 72, `sem rajada de notas atrasadas (${ag2.max} vozes no pico)`);
    assert.ok((await nivel(page, 800)).rmsDb > -45, 'a música segue depois do engasgo');
    await page.evaluate(() => window.audio.debug.ctx.suspend());      // ligação, Siri, outro app: o sistema para o contexto
    await page.waitForFunction(() => window.audio.getState().contexto === 'suspended', null, { timeout: 3000 });
    await page.mouse.click(3, 3);
    await ateRodar(page);
    const n = await nivel(page, 900);
    assert.ok(n.rmsDb > -45, `voltou a tocar (${n.rmsDb.toFixed(1)} dBFS)`);
    await semErros(page, erros, 'na interrupção');
  } finally { await browser.close(); }
});

test('eventos e estados absurdos não derrubam o motor nem sujam a saída', async () => {
  const { browser, page, erros } = await openBench();
  try {
    await page.click('#ativar'); await ateRodar(page);
    const r = await page.evaluate(async () => {
      const a = window.audio, E = window.__lab.estadoBase;
      window.__lab.congelado = true;
      a.setVolumes({ music: 1, sfx: 1, ambience: 1 }); a.setScene('onda'); a.startRide({ side: -1, wave: { height: 2 } }); a.music.play('arrebentacao');
      const lixo = [undefined, null, NaN, Infinity, -Infinity, 1e300, -1e300, 0, -1, 2, '', 'x', {}, [], true, () => 1];
      const tipos = ['takeoff', 'turn', 'turnEnd', 'pump', 'lip', 'launch', 'flipStart', 'grab', 'land', 'revert', 'tubeIn', 'tubeOut', 'floaterIn', 'floaterOut', 'wipeout',
        'end', 'error', 'trick', 'combo', 'ui:tap', 'ui:open', 'ui:back', 'ui:confirm', 'ui:error', 'ui:level', 'ui:record', 'ui:countdown', 'nao-existe', '', null, undefined, 42];
      let chamadas = 0;
      // 1) todo tipo de evento com todo tipo de lixo em todo campo
      for (const type of tipos) for (const v of lixo) {
        a.onEvent({ type, power: v, quality: v, time: v, clean: v, dir: v, cause: v, reason: v, points: v, mult: v, count: v, banked: v, n: v, speed: v, airTime: v, airHeight: v, gain: v, late: v, name: v, family: v });
        chamadas++;
      }
      for (const v of lixo) { a.onEvent(v); a.ui(v); a.ui('contagem', v); a.setScene(v); a.startRide(v); a.startRide({ side: v, wave: v }); a.startRide({ side: v, wave: { height: v } }); a.setStereo(v); a.music.play(v); a.music.pick(v, v); a.setVolumes(v, v, v); a.setVolumes({ music: v, sfx: v, ambience: v }); a.suspend(v); a.resume(v); chamadas += 14; }
      a.resume(); a.setVolumes({ music: 1, sfx: 1, ambience: 1 }); a.setScene('onda'); a.startRide({ side: 1, wave: { height: 3 } }); a.setStereo(null); a.music.play('arrebentacao');
      // 2) estados: lixo em cada campo, objetos vazios, tipos errados, e dt absurdo
      const campos = ['phase', 'speed', 'rail', 'gforce', 'slide', 'curlDist', 'phi', 'sig', 'covered', 'tubeDepth', 'inFoam', 'side', 'u', 's'];
      for (const k of campos) for (const v of lixo) { a.frame({ ...E({ speed: 9 }), [k]: v }, 0.016); chamadas++; }
      for (const v of lixo) { a.frame(v, 0.016); a.frame(E({ speed: 9 }), v); a.frame(v, v); chamadas += 3; }
      // 3) extremos físicos e 3000 quadros aleatórios, com rajadas de eventos (mais do que o limite de vozes)
      const fases = ['face', 'drop', 'air', 'floater', 'wipeout', 'out', 'paddle', 'xyz'];
      let s = 12345; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < 3000; i++) {
        a.frame(E({ phase: fases[Math.floor(R() * fases.length)], speed: R() * 60 - 5, rail: R() * 8 - 4, gforce: R() * 30 - 5, slide: R() * 4 - 1, curlDist: R() * 400 - 100,
          phi: R() * 20 - 10, sig: R() * 4 - 1, covered: R() < 0.5, tubeDepth: R() * 4 - 1, inFoam: R() < 0.5, side: R() < 0.5 ? -1 : 1 }), R() < 0.02 ? 5 : R() * 0.05);
        if (i % 3 === 0) a.onEvent({ type: tipos[Math.floor(R() * 27)], power: R(), quality: R(), time: R() * 8, clean: R() < 0.5, points: R() * 5000, mult: 1 + Math.floor(R() * 9), banked: R() < 0.5, count: Math.floor(R() * 9), speed: R() * 15 });
        chamadas++;
      }
      const cheio = a.getState().vozesEfeitos;
      await new Promise((r) => setTimeout(r, 700));
      a.endRide();
      return { chamadas, cheio, estado: a.getState() };
    });
    assert.ok(r.chamadas > 3500);
    assert.ok(r.cheio <= 38, `o teto de vozes segura a rajada (${r.cheio} vozes de efeito ativas; teto 38)`);
    assert.deepEqual(r.estado.erros, {}, 'nenhum método público lançou (os erros ficam registrados aqui)');
    assert.equal(r.estado.contexto, 'running');
    for (let i = 0; i < 4; i++) {
      const n = await nivel(page, 300);
      assert.equal(n.naoFinitos, 0, 'nenhuma amostra NaN/Infinity na saída');
      assert.ok(n.pico <= 0.84, `a saída respeita o teto do limitador (pico ${n.pico.toFixed(3)})`);
    }
    const depois = await nivel(page, 2500);
    assert.ok(depois.rmsDb > -60 && depois.naoFinitos === 0, `o motor segue vivo depois do abuso (${depois.rmsDb.toFixed(1)} dBFS)`);
    await semErros(page, erros, 'no teste de abuso');
  } finally { await browser.close(); }
});

test('suspend() cala tudo na hora e para o contexto; resume() volta; motivos se acumulam; aba oculta também cala', async () => {
  const { browser, page, erros } = await openBench();
  try {
    await page.click('#ativar'); await ateRodar(page);
    await page.evaluate(() => { const a = window.audio; a.setVolumes({ music: 1, sfx: 1, ambience: 1 }); a.setScene('menu'); a.music.play('mare-mansa'); });
    await page.waitForFunction(() => window.audio.getState().pendentes === 0, null, { timeout: 20000 });
    const antes = await nivel(page, 1500);
    assert.ok(antes.rmsDb > -45, `tocando antes (${antes.rmsDb.toFixed(1)} dBFS)`);

    await page.evaluate(() => window.audio.suspend());
    await dorme(40);                                               // a rampa de saída dura 14 ms
    assert.equal((await estado(page)).suspenso, true);
    await page.waitForFunction(() => window.audio.getState().contexto === 'suspended', null, { timeout: 3000 });
    const t0 = await page.evaluate(() => window.audio.debug.ctx.currentTime);
    await dorme(300);
    assert.equal(await page.evaluate(() => window.audio.debug.ctx.currentTime), t0, 'contexto parado: nada é processado em segundo plano');

    await page.evaluate(() => window.audio.resume());
    await ateRodar(page);
    const volta = await nivel(page, 1200);
    assert.ok(volta.rmsDb > -45, `voltou depois do resume (${volta.rmsDb.toFixed(1)} dBFS)`);

    // dois motivos: o jogo pausou E a aba ficou oculta; só volta quando os dois liberarem
    await page.evaluate(() => {
      window.audio.suspend();
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      window.audio.resume();                                        // o jogo liberou, mas a aba segue oculta
    });
    await dorme(500);
    const oculto = await estado(page);
    assert.equal(oculto.suspenso, true, 'aba oculta mantém o silêncio mesmo depois do resume() do jogo');
    assert.equal(oculto.contexto, 'suspended');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await ateRodar(page);
    assert.equal((await estado(page)).suspenso, false);
    assert.ok((await nivel(page, 1200)).rmsDb > -45, 'som de volta quando a aba reaparece');

    // suspend/resume em rajada (inclusive com o ctx.suspend() ainda pendente): tem de terminar tocando
    await page.evaluate(async () => {
      const a = window.audio;
      for (const ms of [0, 5, 20, 44, 46, 50, 60, 90, 130, 47, 45, 1]) { a.suspend(); await new Promise((r) => setTimeout(r, ms)); a.resume(); await new Promise((r) => setTimeout(r, ms % 7)); }
    });
    await ateRodar(page, 5000);
    const fim = await nivel(page, 1500);
    assert.ok(fim.rmsDb > -45, `depois da rajada de suspend/resume o som está de pé (${fim.rmsDb.toFixed(1)} dBFS)`);
    assert.equal((await estado(page)).suspenso, false);
    await semErros(page, erros, 'no suspend/resume');
  } finally { await browser.close(); }
});

test('o vigia solta tubo e borda quando o jogo para de mandar quadros; endRide() ignora estado atrasado', async () => {
  const { browser, page, erros } = await openBench();
  try {
    await page.click('#ativar'); await ateRodar(page);
    const tubo = (extra) => page.evaluate(async (o) => {
      const a = window.audio, E = window.__lab.estadoBase;
      window.__lab.congelado = true;                                 // a bancada para de mandar quadros por conta própria
      a.setVolumes({ music: 0, sfx: 1, ambience: 1 }); a.setScene('onda'); a.startRide({ side: -1, wave: { height: 1.8 } });
      const st = E({ speed: 10, rail: 0.9, gforce: 2.5, covered: true, tubeDepth: 0.8, curlDist: 2, phi: 0.4, sig: 1 });
      // o nível "dentro" é a média de janelas colhidas com o tubo já assentado e os quadros ainda chegando
      const an = window.__an, x = new Float32Array(an.fftSize); let q = 0, n = 0, prox = performance.now() + 1100;
      const fim = performance.now() + 2100;
      while (performance.now() < fim) {
        a.frame(st, 0.016); await new Promise((r) => setTimeout(r, 16));
        if (performance.now() >= prox) { prox += 190; an.getFloatTimeDomainData(x); for (let i = 0; i < x.length; i++) q += x[i] * x[i]; n += x.length; }
      }
      const cover = a.debug.grafo.cam.mem.cover;
      if (o === 'endRide') { a.endRide(); const f2 = performance.now() + 900; while (performance.now() < f2) { a.frame(st, 0.016); await new Promise((r) => setTimeout(r, 16)); } }
      return { cover, rmsDb: 10 * Math.log10(q / n + 1e-12) };
    }, extra);
    // (a) os quadros simplesmente param (aba travada, replay interrompido, exceção no laço do jogo)
    await nivel(page, 0);                                             // liga o analisador
    const dentro = await tubo();
    assert.ok(dentro.cover > 0.9, `dentro do tubo a cobertura chega perto de 1 (${dentro.cover.toFixed(2)})`);
    await dorme(1300);
    const solto = await nivelMedio(page, 900);
    const s1 = await page.evaluate(() => ({ cover: window.audio.debug.grafo.cam.mem.cover, alvos: window.audio.debug.grafo.cam.mem.a }));
    assert.equal(s1.cover, 0, 'cobertura do tubo zerada pelo vigia');
    assert.ok(dentro.rmsDb - solto.rmsDb > 5, `o nível cai para a cama de mar (${dentro.rmsDb.toFixed(1)} → ${solto.rmsDb.toFixed(1)} dBFS)`);
    // (b) endRide() no meio do tubo, com o jogo ainda mandando o mesmo estado por mais 0,9 s
    await tubo('endRide');
    const s2 = await page.evaluate(() => ({ cover: window.audio.debug.grafo.cam.mem.cover, st: window.audio.getState() }));
    assert.equal(s2.cover, 0, 'depois do endRide() o estado atrasado é ignorado');
    assert.equal(s2.st.onda, 'fechada'); assert.equal(s2.st.surfando, false);
    await dorme(400);
    const fim = await nivelMedio(page, 900);
    assert.ok(dentro.rmsDb - fim.rmsDb > 5, `sem tubo/borda preso depois do endRide (${fim.rmsDb.toFixed(1)} dBFS)`);
    console.log(`vigia (tempo real): no tubo ${dentro.rmsDb.toFixed(1)} dBFS → quadros param ${solto.rmsDb.toFixed(1)} dBFS → depois de endRide() ${fim.rmsDb.toFixed(1)} dBFS`);
    await semErros(page, erros, 'no vigia');
  } finally { await browser.close(); }
});

test('contrato usado pelo jogo: volumes, cenas, onda, interface e trilha', async () => {
  const { browser, page, erros } = await openBench();
  try {
    await page.click('#ativar'); await ateRodar(page);
    const r = await page.evaluate(async () => {
      const a = window.audio, o = {};
      const vol = () => a.getState().volumes;
      a.setVolumes(0.3, 0.5, 0.7); o.posicional3 = vol();                 // é assim que o adaptador do jogo chama
      a.setVolumes({ music: 0.9 }); o.parcial = vol();                    // chave ausente não muda
      a.setVolumes({ sfx: 0.1, ambience: 0.2 }); o.parcial2 = vol();
      a.setVolumes(0.2, 0.4); o.posicional2 = vol();                      // forma antiga: "efeitos" vale para efeitos e ambiente
      a.setVolumes({ music: 7, sfx: -3, ambience: NaN }); o.limites = vol();
      a.setScene('replay'); o.replay = a.getState().cena;
      a.setScene('nao-existe'); o.cenaInvalida = a.getState().cena;
      a.startRide({ side: 1, wave: { height: 2.2 } }); a.setStereo(-1);   // adaptador: startRide(ride) + setStereo(-ride.side)
      o.naOnda = { onda: a.getState().onda, surfando: a.getState().surfando };
      a.endRide(); o.fora = { onda: a.getState().onda, surfando: a.getState().surfando };
      a.setScene('menu'); o.noMenu = a.getState().surfando;
      for (const n of ['toque', 'abrir', 'voltar', 'confirmar', 'erro', 'nivel', 'recorde', 'contagem', 'nome-que-nao-existe']) a.ui(n);
      o.lista = a.music.list();
      const praias = window.__lab.praias;
      o.pick = praias.map((p) => ({ ...p, menu: a.music.pick('menu', p.id), surf: a.music.pick('surf', p.id), resultado: a.music.pick('resultado', p.id), surf2: a.music.pick('surf', p.id) }));
      o.pickDesconhecida = [a.music.pick('surf', 'praia-inventada'), a.music.pick('surf', 'praia-inventada'), a.music.pick('menu'), a.music.pick('xyz', null)];
      // tocar a mesma faixa de novo não pode recomeçar
      a.setVolumes({ music: 1 }); a.music.play('mare-mansa');
      await new Promise((res) => setTimeout(res, 900));
      const m = a.debug.grafo.mus; const at = m.atual; at.__marca = 1;
      const antes = { ancora: at.ancora, idx: at.idx };
      a.music.play('mare-mansa');
      o.mesma = { mesmoObjeto: m.atual === at && m.atual.__marca === 1, ancoraIgual: m.atual.ancora === antes.ancora, idxNaoVoltou: m.atual.idx >= antes.idx, atual: a.music.current() };
      a.music.play('areia-morna'); o.trocou = { outroObjeto: m.atual !== at, atual: a.music.current() };
      a.music.next(); o.proxima = a.music.current();
      a.music.stop(); o.parou = a.getState().tocando;
      return o;
    });
    assert.deepEqual(r.posicional3, { music: 0.3, sfx: 0.5, ambience: 0.7 });
    assert.deepEqual(r.parcial, { music: 0.9, sfx: 0.5, ambience: 0.7 });
    assert.deepEqual(r.parcial2, { music: 0.9, sfx: 0.1, ambience: 0.2 });
    assert.deepEqual(r.posicional2, { music: 0.2, sfx: 0.4, ambience: 0.4 });
    assert.equal(r.limites.music, 1); assert.equal(r.limites.sfx, 0); assert.equal(r.limites.ambience, 0.4, 'NaN não mexe no volume');
    assert.equal(r.replay, 'replay'); assert.equal(r.cenaInvalida, 'replay', 'cena desconhecida é ignorada');
    assert.deepEqual(r.naOnda, { onda: 'onda', surfando: true });
    assert.deepEqual(r.fora, { onda: 'fechada', surfando: false });
    assert.equal(r.noMenu, false);
    assert.deepEqual(r.lista.map((f) => f.id), ['arrebentacao', 'mare-mansa', 'sol-na-varanda', 'areia-morna', 'batuque-do-farol']);
    for (const f of r.lista) {
      assert.ok(f.name && f.name === f.nome && f.style && f.style === f.estilo, `faixa ${f.id} tem name/style`);
      assert.ok(f.duracao >= 60, `faixa ${f.id} tem pelo menos 1 min (${f.duracao.toFixed(1)} s)`);
    }
    const ids = new Set(r.lista.map((f) => f.id));
    const PARES = { noronha: ['batuque-do-farol', 'mare-mansa'], rj: ['arrebentacao', 'sol-na-varanda'], sp: ['mare-mansa', 'areia-morna'] };
    assert.ok(r.pick.length >= 10, 'há praias para testar');
    const usadas = { noronha: new Set(), rj: new Set(), sp: new Set() };
    for (const p of r.pick) {
      for (const k of ['menu', 'surf', 'resultado']) assert.ok(ids.has(p[k]), `${p.id}/${k} → ${p[k]} é uma faixa que existe`);
      assert.equal(p.surf, p.surf2, `${p.id}: a sugestão é determinística`);
      assert.ok(PARES[p.region].includes(p.surf), `${p.id} (${p.region}) surfa com ${p.surf}`);
      assert.ok(PARES[p.region].includes(p.resultado) && p.resultado !== p.surf, `${p.id}: resultado troca de faixa dentro da região`);
      usadas[p.region].add(p.surf);
    }
    for (const reg in usadas) assert.equal(usadas[reg].size, 2, `as praias de ${reg} alternam entre as duas faixas da região`);
    assert.equal(r.pickDesconhecida[0], r.pickDesconhecida[1]);
    for (const id of r.pickDesconhecida) assert.ok(ids.has(id), `praia desconhecida ainda recebe uma faixa válida (${id})`);
    assert.deepEqual(r.mesma, { mesmoObjeto: true, ancoraIgual: true, idxNaoVoltou: true, atual: 'mare-mansa' }, 'play() da faixa que já toca não recomeça');
    assert.deepEqual(r.trocou, { outroObjeto: true, atual: 'areia-morna' });
    assert.equal(r.proxima, 'batuque-do-farol'); assert.equal(r.parou, false);
    await semErros(page, erros, 'no contrato');
    // dispose(): fecha tudo e continua inofensivo
    const d = await page.evaluate(async () => {
      const a = window.audio, c = a.debug.ctx; a.dispose();
      a.frame(window.__lab.estadoBase({}), 0.016); a.onEvent({ type: 'turn', power: 1 }); a.ui('toque'); a.setScene('onda'); a.suspend(); a.resume();
      await new Promise((res) => setTimeout(res, 200));
      return { fechado: c.state, estado: a.getState() };
    });
    assert.equal(d.fechado, 'closed'); assert.equal(d.estado.contexto, 'nenhum'); assert.deepEqual(d.estado.erros, {});
    assert.deepEqual(erros, []);
  } finally { await browser.close(); }
});
