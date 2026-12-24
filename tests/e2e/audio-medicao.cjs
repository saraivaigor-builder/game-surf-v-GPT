'use strict';
// Verificação do som POR MEDIÇÃO (ninguém ouviu nada aqui):
//   node --test tests/e2e/audio-medicao.cjs        (ou: node tests/e2e/audio-all.cjs)
// Cada roteiro de src/audio/roteiros.js é renderizado pelo motor de verdade num OfflineAudioContext,
// dentro do Chromium headless, e a saída final (depois do limitador) é medida: RMS, pico, centroide
// espectral, parcial dominante, balanço estéreo, NaN e estalos. As faixas são renderizadas inteiras.
// Os limites abaixo protegem as PROPRIEDADES pedidas (tubo mais grave que a face, borda mais aguda que o
// planeio, silêncio no suspend, nada preso depois da onda…), com folga em torno dos valores calibrados.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ensureBench, stopBench, openBench, medir } = require('./audio-_lib.cjs');

let browser, page, erros;
const cache = new Map();
const M = (nome) => { if (!cache.has(nome)) cache.set(nome, medir(page, nome)); return cache.get(nome); };
const T = async (nome, trecho) => { const r = await M(nome); const s = trecho ? r.trechos[trecho] : r.total; assert.ok(s, `${nome}/${trecho} existe`); return s; };

test.before(async () => { await ensureBench(); ({ browser, page, erros } = await openBench()); });
test.after(async () => { if (browser) await browser.close(); stopBench(); });

const limpo = (s, onde, picoMax = -1) => {
  assert.equal(s.nan, 0, `${onde}: sem NaN`);
  assert.equal(s.estalos.cont, 0, `${onde}: sem estalos (achou ${s.estalos.cont} em ${s.estalos.t} s, ${s.estalos.pior}×)`);
  assert.ok(s.picoDb <= picoMax, `${onde}: pico ${s.picoDb} dBFS ≤ ${picoMax}`);
};
const entre = (v, a, b, onde) => assert.ok(v >= a && v <= b, `${onde}: ${v} fora de [${a}, ${b}]`);
const energia = (s, dur) => s.rmsDb + 10 * Math.log10(dur);
const linhas = [];
const anota = (...a) => linhas.push(a.join(' '));

test('o detector de estalos acerta os 10 casos sintéticos (5 limpos, 5 com estalo)', async () => {
  const casos = await page.evaluate(() => window.__lab.validarDetector(44100));
  assert.equal(casos.length, 10);
  for (const c of casos) assert.ok(c.ok, `${c.caso}: esperava ${c.espera}, achou ${c.achou}`);
});

test('camadas contínuas: níveis, brilho e resposta ao estado', async () => {
  const oceano = await T('oceano', 'estavel'), planeio = await T('planeio', 'estavel'), lento = await T('planeio-lento', 'estavel');
  const borda = await T('borda', 'estavel'), bordaM = await T('borda-media', 'estavel'), derr = await T('derrapagem', 'estavel');
  const vento = await T('vento', 'estavel'), ventoL = await T('vento-lento', 'estavel');
  const longe = await T('onda-longe', 'estavel'), perto = await T('onda-perto', 'estavel');
  const face = await T('face', 'estavel'), tubo = await T('tubo', 'estavel'), raso = await T('tubo-raso', 'estavel');
  const queda = await T('queda', 'estavel'), ar = await T('ar', 'estavel');
  const todos = { oceano, planeio, 'planeio-lento': lento, borda, 'borda-media': bordaM, derrapagem: derr, vento, 'vento-lento': ventoL, 'onda-longe': longe, 'onda-perto': perto, face, 'tubo-raso': raso, tubo, queda, ar };
  for (const k in todos) { limpo(todos[k], k); anota(k.padEnd(14), 'rms', String(todos[k].rmsDb).padStart(7), 'pico', String(todos[k].picoDb).padStart(7), 'centroide', String(todos[k].centroide).padStart(5), 'Hz'); }
  entre(oceano.rmsDb, -34, -22, 'cama de mar');
  entre(face.rmsDb, -26, -15, 'face aberta');
  entre(tubo.rmsDb, -23, -12, 'tubo');
  entre(queda.rmsDb, -23, -12, 'debaixo d\'água');
  // prancha: planeio ∝ velocidade; a borda cortando é mais forte e MAIS AGUDA que o planeio
  assert.ok(planeio.rmsDb > lento.rmsDb + 4, `planeio cresce com a velocidade (${lento.rmsDb} → ${planeio.rmsDb})`);
  assert.ok(borda.rmsDb > planeio.rmsDb + 3, `curva forte soa acima do planeio (${planeio.rmsDb} → ${borda.rmsDb})`);
  assert.ok(borda.centroide > planeio.centroide * 1.4, `borda mais aguda que o planeio (${planeio.centroide} → ${borda.centroide} Hz)`);
  assert.ok(bordaM.centroide > planeio.centroide && bordaM.centroide < borda.centroide, `curva média fica entre os dois (${bordaM.centroide} Hz)`);
  assert.ok(bordaM.rmsDb > planeio.rmsDb && bordaM.rmsDb < borda.rmsDb, 'curva média fica entre os dois em nível');
  assert.ok(derr.centroide < borda.centroide, 'derrapagem é mais rouca que a borda limpa');
  // vento ∝ velocidade; onda ∝ proximidade do curl
  assert.ok(vento.rmsDb > ventoL.rmsDb + 8, `vento cresce com a velocidade (${ventoL.rmsDb} → ${vento.rmsDb})`);
  assert.ok(perto.rmsDb > longe.rmsDb + 10, `a onda cresce quando o curl chega (${longe.rmsDb} → ${perto.rmsDb})`);
  // tubo e queda claramente mais graves que a face aberta
  assert.ok(tubo.centroide < face.centroide * 0.35, `tubo abafado (${face.centroide} → ${tubo.centroide} Hz)`);
  assert.ok(raso.centroide > tubo.centroide && raso.centroide < face.centroide, `tubo raso fica no meio (${raso.centroide} Hz)`);
  assert.ok(queda.centroide < face.centroide * 0.35, `debaixo d'água abafado (${face.centroide} → ${queda.centroide} Hz)`);
  // no ar a água some: mais baixo que a face
  assert.ok(ar.rmsDb < face.rmsDb - 3, `silêncio relativo no aéreo (${face.rmsDb} → ${ar.rmsDb})`);
});

test('estéreo e porte da onda: o curl soa do lado certo da tela e onda grande pesa mais', async () => {
  const d = await T('lado-direita', 'estavel'), e = await T('lado-esquerda', 'estavel');
  const d0 = await T('onda-direita', 'estavel'), e0 = await T('onda-esquerda', 'estavel');
  // balanço = dB(esquerdo) − dB(direito); direita (side −1) quebra com o curl à DIREITA da tela
  assert.ok(d.balanco < -4, `direita: canal direito mais forte (${d.balanco} dB)`);
  assert.ok(e.balanco > 4, `esquerda: canal esquerdo mais forte (${e.balanco} dB)`);
  assert.ok(Math.abs(d.balanco + e.balanco) < 0.5, 'as duas ondas são espelhadas');
  assert.ok(d0.balanco < -4 && e0.balanco > 4, 'sem startRide o lado vem do próprio estado');
  const p = await T('onda-pequena', 'estavel'), g = await T('onda-grande', 'estavel');
  assert.ok(g.rmsDb > p.rmsDb + 1.5, `onda de 3 m pesa mais que a de 0,6 m (${p.rmsDb} → ${g.rmsDb})`);
  anota('estéreo        direita', d.balanco, 'dB · esquerda', e.balanco, 'dB · onda 0,6 m', p.rmsDb, '· 3 m', g.rmsDb);
});

test('transições sem estalo: tubo, aéreo, queda e troca de cenas', async () => {
  for (const nome of ['trans-tubo', 'trans-ar', 'trans-queda', 'trans-cenas']) {
    const r = await M(nome);
    limpo(r.total, nome);
    for (const k in r.trechos) assert.equal(r.trechos[k].estalos.cont, 0, `${nome}/${k}: sem estalos`);
    assert.deepEqual(r.motor.erros, {});
  }
  const tt = (await M('trans-tubo')).trechos;
  assert.ok(tt.tubo.centroide < tt.face.centroide * 0.4 && tt.depois.centroide > tt.face.centroide * 0.7, 'entra abafado no tubo e volta a abrir na saída');
  const ta = (await M('trans-ar')).trechos;
  assert.ok(ta.ar.rmsDb < ta.face.rmsDb - 3 && ta.depois.rmsDb > ta.ar.rmsDb + 3, 'a água some no ar e volta no pouso');
  const tq = (await M('trans-queda')).trechos;
  assert.ok(tq.submerso.centroide < tq.face.centroide * 0.4, 'a queda afunda o som');
  const tc = (await M('trans-cenas')).trechos;
  assert.ok(tc.pausa.rmsDb < tc.onda.rmsDb - 12 && tc.onda2.rmsDb > tc.pausa.rmsDb + 12, 'a pausa abaixa o mundo e a volta devolve');
});

test('suspend(): silêncio digital total, sem estalo na saída nem na volta', async () => {
  const r = await M('suspend'), t = r.trechos;
  assert.ok(t.silencio.rmsDb <= -200 && t.silencio.pico === 0, `silêncio absoluto durante a suspensão (${t.silencio.rmsDb} dBFS)`);
  assert.equal(t.queda.estalos.cont, 0, 'a rampa de saída não estala');
  assert.equal(t.volta.estalos.cont, 0, 'a rampa de volta não estala');
  assert.equal(r.total.estalos.cont, 0); assert.equal(r.total.nan, 0);
  assert.ok(Math.abs(t.depois.rmsDb - t.antes.rmsDb) < 3, `depois do resume o nível volta (${t.antes.rmsDb} → ${t.depois.rmsDb})`);
  assert.ok(r.motor.reancoras >= 1, 'a trilha reancora o relógio em vez de despejar as notas atrasadas');
  anota('suspend        antes', t.antes.rmsDb, '· silêncio', t.silencio.rmsDb, '· depois', t.depois.rmsDb, 'dBFS');
});

test('por onda: endRide(), reinício no meio da queda e cena de resultado não deixam som preso', async () => {
  const er = (await M('endRide')).trechos, mar = await T('oceano-onda', 'solto');
  limpo((await M('endRide')).total, 'endRide');
  assert.ok(Math.abs(er.solto.rmsDb - mar.rmsDb) < 1.5, `depois do endRide sobra só a cama de mar (${er.solto.rmsDb} vs ${mar.rmsDb} dBFS no mesmo trecho)`);
  assert.ok(er.solto.centroide > er.tubo.centroide * 1.3 && Math.abs(er.solto.centroide - mar.centroide) / mar.centroide < 0.12,
    `o abafado do tubo foi embora: sobra o timbre do mar sozinho (${er.tubo.centroide} → ${er.solto.centroide} Hz; mar sozinho ${mar.centroide} Hz)`);
  assert.ok(er.tubo.rmsDb - er.solto.rmsDb > 6, 'ronco do tubo e borda calados, mesmo com o jogo ainda mandando o estado');
  assert.ok(Math.abs(er.volta.rmsDb - er.tubo.rmsDb) < 2, 'startRide() volta a ouvir o estado');
  const re = (await M('reinicio-na-queda')).trechos;
  limpo((await M('reinicio-na-queda')).total, 'reinicio-na-queda');
  assert.ok(re.face.centroide > re.submerso.centroide * 4, `reiniciar debaixo d'água volta à face aberta (${re.submerso.centroide} → ${re.face.centroide} Hz)`);
  const face = await T('face', 'estavel');
  assert.ok(Math.abs(re.face.centroide - face.centroide) / face.centroide < 0.25, 'a face depois do reinício soa como a face normal');
  // resultado: o jogo segue mandando estado de tubo e eventos, e a saída é idêntica à do mar sozinho
  const a = (await M('resultado-com-estado')).trechos, b = (await M('oceano-resultado')).trechos;
  for (const k of ['estavel', 'evento']) {
    assert.ok(Math.abs(a[k].rmsDb - b[k].rmsDb) < 0.05 && Math.abs(a[k].centroide - b[k].centroide) < 2, `resultado/${k}: estado e eventos do mundo ignorados (${a[k].rmsDb} vs ${b[k].rmsDb})`);
  }
  anota('endRide        tubo', er.tubo.rmsDb, '→ solto', er.solto.rmsDb, '(mar sozinho', mar.rmsDb + ') · centroide', er.tubo.centroide, '→', er.solto.centroide, 'Hz');
});

test('replay: o mundo soa, o retorno de manobra/combo fica mudo', async () => {
  const m = await T('replay-manobra', 'som'), c = await T('replay-curva', 'som');
  assert.ok(m.rmsDb < -90, `trick/combo calados no replay (${m.rmsDb} dBFS)`);
  assert.ok(c.rmsDb > -50, `a curva continua soando no replay (${c.rmsDb} dBFS)`);
});

test('três volumes independentes: música, efeitos e ambiente', async () => {
  const tudo = (await M('vol-tudo')).trechos, amb = (await M('vol-so-ambiente')).trechos, sfx = (await M('vol-so-efeitos')).trechos, nada = (await M('vol-nada')).trechos;
  const pos = await T('vol-posicional', 'estavel');
  for (const k of ['estavel', 'evento']) assert.ok(nada[k].rmsDb <= -200, `tudo em zero = silêncio digital (${k})`);
  assert.ok(pos.rmsDb <= -200, 'setVolumes(0, 0) posicional cala efeitos e ambiente');
  assert.ok(amb.estavel.rmsDb < tudo.estavel.rmsDb - 1 && sfx.estavel.rmsDb < tudo.estavel.rmsDb - 1, 'cada volume sozinho soa menos que os dois');
  assert.ok(sfx.estavel.centroide > amb.estavel.centroide * 2, `efeitos = prancha/borda (agudo), ambiente = onda/mar (grave): ${sfx.estavel.centroide} vs ${amb.estavel.centroide} Hz`);
  const soma = 10 * Math.log10(10 ** (amb.estavel.rmsDb / 10) + 10 ** (sfx.estavel.rmsDb / 10));
  assert.ok(Math.abs(soma - tudo.estavel.rmsDb) < 2, `as duas partes somadas dão o todo (${soma.toFixed(2)} vs ${tudo.estavel.rmsDb} dBFS)`);
  assert.ok(sfx.evento.rmsDb > sfx.estavel.rmsDb + 0.5, 'curva e som de interface saem pelo volume de efeitos');
  assert.ok(Math.abs(amb.evento.rmsDb - amb.estavel.rmsDb) < 1.5, 'com efeitos em zero o evento não aparece');
  anota('volumes        tudo', tudo.estavel.rmsDb, '· só ambiente', amb.estavel.rmsDb, '· só efeitos', sfx.estavel.rmsDb, '· soma das partes', soma.toFixed(2), 'dBFS');
});

test('eventos: todos soam, nenhum estala ou estoura, e a intensidade segue os dados do evento', async () => {
  const nomes = (await page.evaluate(() => window.__lab.roteiros())).filter((n) => n.startsWith('ev:'));
  assert.ok(nomes.length >= 30, `há ${nomes.length} roteiros de evento`);
  const som = {}, dur = {};
  for (const n of nomes) {
    const r = await M(n);
    limpo(r.total, n);
    assert.deepEqual(r.motor.erros, {}, `${n}: sem erro interno`);
    som[n] = r.trechos.som; dur[n] = r.dur - 0.35;
    assert.ok(r.trechos.antes.rmsDb < -45, `${n}: nada toca antes do evento (${r.trechos.antes.rmsDb} dBFS)`);
    assert.ok(som[n].rmsDb > -56, `${n}: audível (${som[n].rmsDb} dBFS)`);
    anota(n.padEnd(26), 'rms', String(som[n].rmsDb).padStart(7), 'pico', String(som[n].picoDb).padStart(7), 'centroide', String(som[n].centroide).padStart(5), 'Hz');
  }
  const E = (n) => energia(som[n], dur[n]);
  assert.ok(som['ev:turn-forte'].rmsDb > som['ev:turn-fraca'].rmsDb + 6, 'turn: mais potência, mais spray');
  assert.ok(som['ev:land-ruim'].rmsDb > som['ev:land-limpo'].rmsDb && som['ev:land-limpo'].rmsDb > som['ev:land-perdido'].rmsDb + 15, 'land: pouso ruim pesa mais; pouso perdido é só um tapa');
  assert.ok(som['ev:trick-excelente'].rmsDb > som['ev:trick-boa'].rmsDb + 2 && som['ev:trick-boa'].rmsDb > som['ev:trick-comum'].rmsDb + 2, 'trick: proporcional à qualidade');
  assert.ok(E('ev:combo-fechado') > E('ev:combo-fechado-simples') + 1, 'combo fechado maior = recompensa maior');
  assert.ok(E('ev:combo-fechado-simples') > E('ev:trick-comum') + 4, 'fechar combo é recompensa clara, acima de uma manobra comum');
  assert.ok(E('ev:combo-perdido') < E('ev:combo-fechado-simples') - 8 && som['ev:combo-perdido'].centroide < som['ev:combo-fechado-simples'].centroide, 'combo perdido: curto, seco e mais escuro que o combo fechado');
  assert.ok(som['ev:tubeOut'].centroide > som['ev:tubeIn'].centroide * 2, 'o cuspe do tubo é mais claro que a entrada');
  assert.ok(som['ev:wipeout'].picoDb > -8, 'a queda é uma pancada');
  assert.ok(E('ev:ui-record') > E('ev:ui-confirm') && E('ev:ui-confirm') > E('ev:ui-tap'), 'interface: recorde > confirmar > toque');
  assert.ok(som['ev:floaterOut-sujo'].rmsDb > som['ev:floaterOut'].rmsDb, 'floater sem controle sai mais pesado');
});

test('retorno musical afinado com a faixa que está tocando, subindo de grau a cada manobra', async () => {
  // a tônica fica sempre entre dó5 (523 Hz) e si5 (988 Hz): abaixo de ~450 Hz um alto-falante de celular não toca
  const TONICA = { 'arrebentacao': 659.26, 'mare-mansa': 783.99, 'sol-na-varanda': 587.33, 'areia-morna': 523.25, 'batuque-do-farol': 880.0 };
  for (const id in TONICA) {
    const s = await T('tom:' + id, 'som');
    assert.ok(Math.abs(s.picoHz / TONICA[id] - 1) < 0.015, `${id}: a manobra soa na tônica (${s.picoHz} Hz, esperado ${TONICA[id]})`);
    anota(('tom ' + id).padEnd(26), s.picoHz, 'Hz (tônica', TONICA[id] + ')');
  }
  const serie = (await M('manobras-em-serie')).trechos, hz = ['n1', 'n2', 'n3', 'n4', 'n5'].map((k) => serie[k].picoHz);
  const pentaMi = [659.26, 783.99, 880.0, 987.77, 1174.66];        // mi menor pentatônica: E G A B D
  for (let i = 0; i < 5; i++) assert.ok(Math.abs(hz[i] / pentaMi[i] - 1) < 0.015, `manobra ${i + 1} do combo: ${hz[i]} Hz ≈ ${pentaMi[i]} Hz`);
  for (let i = 1; i < 5; i++) assert.ok(hz[i] > hz[i - 1], 'cada manobra sobe um grau');
  anota('manobras em série         ', hz.join(' → '), 'Hz');
  const ui = (await M('ui-nomes')).trechos;
  for (const k in ui) { assert.ok(ui[k].rmsDb > -45 && ui[k].nan === 0, `audio.ui('${k}') soa (${ui[k].rmsDb} dBFS)`); assert.equal(ui[k].estalos.cont, 0, `audio.ui('${k}') sem estalo`); }
});

test('trilha: as cinco faixas inteiras — forma, energia por compasso, repetição, nível e agendador', async () => {
  const faixas = await page.evaluate(() => window.audio.music.list());
  assert.equal(faixas.length, 5);
  const niveis = [];
  for (const f of faixas) {
    const r = await M('faixa:' + f.id), s = r.total;
    assert.equal(s.nan, 0, `${f.id}: sem NaN`);
    assert.ok(s.picoDb <= -1, `${f.id}: pico ${s.picoDb} dBFS ≤ −1`);
    entre(s.rmsDb, -19, -14.5, `${f.id}: RMS com a música em 100%`);
    niveis.push(s.rmsDb);
    if (f.id !== 'areia-morna') assert.equal(s.estalos.cont, 0, `${f.id}: sem estalos (achou ${s.estalos.cont} em ${s.estalos.t} s)`);
    // forma: todos os compassos planejados foram tocados, nenhum mudo, e as partes têm energias diferentes
    const planejados = await page.evaluate((id) => { const p = window.__lab.partitura(id); return { compassos: p.compassos, secoes: p.secoes.length, dur: p.dur }; }, f.id);
    assert.ok(planejados.dur >= 60, `${f.id}: ${planejados.dur.toFixed(1)} s ≥ 1 min`);
    assert.equal(r.compassos.length, planejados.compassos, `${f.id}: todos os ${planejados.compassos} compassos renderizados`);
    assert.equal(r.secoes.length, planejados.secoes);
    const maisBaixo = Math.min(...r.compassos);
    assert.ok(maisBaixo > -40, `${f.id}: nenhum compasso mudo (o mais baixo tem ${maisBaixo} dBFS)`);
    const rs = r.secoes.map((x) => x.rmsDb);
    for (const x of r.secoes) assert.ok(x.rmsDb > -30, `${f.id}/${x.nome}: a parte existe (${x.rmsDb} dBFS)`);
    assert.ok(Math.max(...rs) - Math.min(...rs) >= 2, `${f.id}: há dinâmica entre as partes (${Math.min(...rs)} a ${Math.max(...rs)} dBFS)`);
    assert.ok(r.repeticao && r.repeticao.rmsDb > -30, `${f.id}: a faixa repete depois do fim (${r.repeticao && r.repeticao.rmsDb} dBFS)`);
    // espectro: não pode ser só subgrave (alto-falante de celular) e precisa de médios/agudos
    assert.ok(s.bandas.sub < 50, `${f.id}: subgrave ${s.bandas.sub}% < 50%`);
    assert.ok(s.bandas.medio + s.bandas.agudo + s.bandas.ar > 20, `${f.id}: médios e agudos presentes`);
    // agendador: nenhuma nota renderizada em cima da hora, nenhum atraso, vozes dentro do teto
    assert.equal(r.motor.rendersTardios, 0, `${f.id}: todos os timbres prontos antes de tocar`);
    assert.equal(r.motor.reancoras, 0, `${f.id}: o agendador não se atrasou`);
    assert.ok(r.motor.vozesMusicaMax <= 72, `${f.id}: ${r.motor.vozesMusicaMax} vozes ≤ 72`);
    assert.equal(r.agenda.notas, r.agenda.notasNaPartitura, `${f.id}: todas as ${r.agenda.notasNaPartitura} notas da partitura foram agendadas`);
    assert.ok(r.agenda.desvioMaxMs < 0.01, `${f.id}: cada nota sai na hora exata da partitura (desvio máximo ${r.agenda.desvioMaxMs} ms)`);
    assert.deepEqual(r.motor.erros, {});
    anota(('faixa ' + f.id).padEnd(26), 'rms', String(s.rmsDb).padStart(7), 'pico', String(s.picoDb).padStart(6), '· partes', r.secoes.map((x) => `${x.nome} ${x.rmsDb}`).join(', '));
    anota(''.padEnd(26), `compassos ${r.compassos.length} (mín ${maisBaixo}, máx ${Math.max(...r.compassos)}) · volta ${r.repeticao.rmsDb} · bandas sub ${s.bandas.sub}% grave ${s.bandas.grave}% médio ${s.bandas.medio}% agudo ${s.bandas.agudo}% ar ${s.bandas.ar}% · vozes ${r.motor.vozesMusicaMax} · notas ${r.agenda.notas}, desvio do agendador ${r.agenda.desvioMaxMs} ms`);
  }
  assert.ok(Math.max(...niveis) - Math.min(...niveis) < 1.5, `as cinco faixas têm o mesmo volume (${niveis.join(', ')} dBFS)`);
  // "Areia Morna": o chiado de vinil é feito de estalos de propósito; calando só ele, sobram zero
  const com = await T('areia-morna-com-chiado'), sem = await T('areia-morna-sem-chiado');
  assert.ok(com.estalos.cont > 0, 'o chiado de vinil aparece no detector (é o esperado)');
  assert.equal(sem.estalos.cont, 0, 'sem o chiado, Areia Morna não tem nenhum estalo');
  anota('areia-morna: estalos em 40 s com chiado', com.estalos.cont, '· sem chiado', sem.estalos.cont);
});

test('a música reage à cena e ao tubo; e o pior caso de mixagem não estoura', async () => {
  const c = (await M('musica-cenas')).trechos;
  assert.ok(c.onda.rmsDb < c.menu.rmsDb - 2.5, `na onda a música dá espaço (${c.menu.rmsDb} → ${c.onda.rmsDb} dBFS)`);
  assert.ok(c.tubo.centroide < c.onda.centroide * 0.5, `no tubo a música abafa (${c.onda.centroide} → ${c.tubo.centroide} Hz)`);
  // (o trecho da pausa cai no pré-refrão, ~2,7 dB mais forte que o verso do trecho de menu: por isso a folga)
  assert.ok(c.pausa.rmsDb < c.menu.rmsDb - 6, `na pausa a música abaixa (${c.menu.rmsDb} → ${c.pausa.rmsDb} dBFS)`);
  assert.ok(c.resultado.rmsDb > c.onda.rmsDb + 2, `no resultado ela volta (${c.resultado.rmsDb} dBFS)`);
  assert.equal((await M('musica-cenas')).total.estalos.cont, 0, 'as trocas de cena não estalam a música');
  anota('música por cena           ', Object.keys(c).map((k) => `${k} ${c[k].rmsDb} dBFS/${c[k].centroide} Hz`).join(' · '));
  const mix = await M('mix-cheio');
  assert.equal(mix.total.nan, 0);
  assert.ok(mix.total.picoDb <= -1.5, `tudo ao mesmo tempo em 100%: pico ${mix.total.picoDb} dBFS (teto do limitador −1,6)`);
  assert.ok(mix.total.pico <= 0.835, 'nenhuma amostra passa do teto 0,83');
  assert.ok(mix.motor.vozesEfeitosMax <= 38, `vozes de efeito ${mix.motor.vozesEfeitosMax} ≤ 38`);
  anota('mix-cheio                 ', 'rms', mix.total.rmsDb, 'pico', mix.total.picoDb, 'dBFS · vozes de efeito', mix.motor.vozesEfeitosMax, '· música', mix.motor.vozesMusicaMax);
  const demo = await M('demo-onda');
  limpo(demo.total, 'demo-onda (uma onda inteira com os volumes padrão do jogo)');
  anota('demo-onda (volumes padrão)', 'rms', demo.total.rmsDb, 'pico', demo.total.picoDb, 'dBFS');
});

// ---------------------------------------------------------------------------------------------------------------
// RODADA 2 — o jogo é para celular. Cada pista crítica é medida duas vezes sobre a MESMA renderização:
//   fone    = a saída estéreo inteira;
//   celular = modelo de alto-falante pequeno (soma mono + passa-altas Butterworth de 4ª ordem em 450 Hz; 700 Hz
//             como caso ruim). É um modelo declarado, não um aparelho medido.
// Nível percebido = ITU-R BS.1770 (ponderação K): integrado (lk) nas camadas contínuas, máximo momentâneo de
// 400 ms (m) nos eventos. Perda = nível(fone) − nível(celular).
const PISTAS = [
  // [rótulo, roteiro, trecho, medida]
  ['mar / ambiente (menu)', 'oceano', 'estavel', 'lk'], ['onda ao longe', 'onda-longe', 'estavel', 'lk'], ['onda perto', 'onda-perto', 'estavel', 'lk'],
  ['vento', 'vento', 'estavel', 'lk'], ['prancha planando (devagar)', 'planeio-lento', 'estavel', 'lk'], ['prancha planando', 'planeio', 'estavel', 'lk'],
  ['borda cortando (média)', 'borda-media', 'estavel', 'lk'], ['borda cortando (forte)', 'borda', 'estavel', 'lk'], ['derrapagem', 'derrapagem', 'estavel', 'lk'],
  ['face (tudo junto)', 'face', 'estavel', 'lk'], ['no ar', 'ar', 'estavel', 'lk'],
  ['tubo raso', 'tubo-raso', 'estavel', 'lk'], ['tubo: permanência', 'tubo', 'estavel', 'lk'], ['tubo: só a camada', 'tubo-so-camada', 'estavel', 'lk'],
  ['queda / submerso', 'queda', 'estavel', 'lk'], ['submerso: só a camada', 'queda-so-camada', 'estavel', 'lk'],
  ['drop (takeoff)', 'ev:takeoff', 'som', 'm'], ['bombada (pump)', 'ev:pump', 'som', 'm'], ['curva forte (spray)', 'ev:turn-forte', 'som', 'm'],
  ['batida no lábio', 'ev:lip', 'som', 'm'], ['decolagem (launch)', 'ev:launch', 'som', 'm'], ['grab', 'ev:grab', 'som', 'm'],
  ['pouso limpo', 'ev:land-limpo', 'som', 'm'], ['pouso ruim', 'ev:land-ruim', 'som', 'm'],
  ['entrada no tubo', 'ev:tubeIn', 'som', 'm'], ['saída do tubo (cuspe)', 'ev:tubeOut', 'som', 'm'],
  ['floater: entrada', 'ev:floaterIn', 'som', 'm'], ['floater: saída', 'ev:floaterOut', 'som', 'm'], ['queda (impacto)', 'ev:wipeout', 'som', 'm'],
  ['manobra: cavada (apoio)', 'ev:trick-cavada', 'som', 'm'], ['manobra comum', 'ev:trick-comum', 'som', 'm'], ['manobra boa', 'ev:trick-boa', 'som', 'm'],
  ['manobra excelente', 'ev:trick-excelente', 'som', 'm'], ['manobra repetida (10 pts)', 'ev:trick-repetida', 'som', 'm'],
  ['combo fechado (1 manobra)', 'ev:combo-fechado-simples', 'som', 'm'], ['combo fechado x3', 'ev:combo-fechado', 'som', 'm'], ['combo perdido', 'ev:combo-perdido', 'som', 'm'],
  ['fim de onda', 'ev:end', 'som', 'm'],
  ['interface: toque', 'ev:ui-tap', 'som', 'm'], ['interface: abrir', 'ev:ui-open', 'som', 'm'], ['interface: voltar', 'ev:ui-back', 'som', 'm'],
  ['interface: confirmar', 'ev:ui-confirm', 'som', 'm'], ['interface: erro', 'ev:ui-error', 'som', 'm'], ['interface: nível', 'ev:ui-level', 'som', 'm'],
  ['interface: recorde', 'ev:ui-record', 'som', 'm'], ['interface: contagem', 'ev:ui-countdown', 'som', 'm'], ['interface: já!', 'ev:ui-countdown-ja', 'som', 'm'],
];
const celCache = new Map();
const C = (nome) => { if (!celCache.has(nome)) celCache.set(nome, medir(page, nome, { celular: true, eco: true })); return celCache.get(nome); };

test('alto-falante de celular: nenhuma pista crítica perde mais de 12 dB de nível percebido, e nenhuma some', async () => {
  anota(''); anota('COM E SEM ALTO-FALANTE DE CELULAR (nível percebido BS.1770; perda = fone − modelo; entre parênteses, corte em 700 Hz)');
  anota('pista'.padEnd(28), 'medida', ' fone'.padStart(8), 'celular'.padStart(8), ' perda'.padStart(7), '(700 Hz)'.padStart(9), '  centroide fone → celular', '  no celular: médio/agudo');
  let pior = { perda: -1 };
  for (const [rotulo, nome, trecho, med] of PISTAS) {
    const r = await C(nome), s = r.trechos[trecho], v = s.voz;
    assert.ok(v, `${nome}: medição com o modelo de alto-falante`);
    const fone = v.fone[med], cel = v.celular[med], perda = v.perda[med], perda7 = v.perda700[med];
    anota(rotulo.padEnd(28), (med === 'lk' ? 'LKFS' : 'M máx').padEnd(6), String(fone).padStart(8), String(cel).padStart(8), String(perda).padStart(7), ('(' + perda7 + ')').padStart(9),
      ' ', String(s.centroide).padStart(5), '→', String(v.celular.centroide).padStart(5), 'Hz', '  ', v.celular.bandas.medio + '% / ' + (v.celular.bandas.agudo + v.celular.bandas.ar).toFixed(1) + '%');
    assert.ok(perda <= 12, `${rotulo}: perde ${perda} dB no alto-falante (limite 12)`);
    assert.ok(perda7 <= 15, `${rotulo}: mesmo com o corte em 700 Hz perde ${perda7} dB (limite 15)`);
    // "não some": continua bem acima do chão — as camadas a mais de −46 LKFS, os eventos a mais de −40 no pico de 400 ms
    assert.ok(cel > (med === 'lk' ? -46 : -40), `${rotulo}: não some no alto-falante (${cel})`);
    if (perda > pior.perda) pior = { rotulo, perda };
  }
  anota('pior caso:', pior.rotulo, pior.perda, 'dB');
});

test('alto-falante de celular: tubo e queda mudam o mundo sem depender do grave (e o grave continua lá para o fone)', async () => {
  const face = (await C('face')).trechos.estavel, tubo = (await C('tubo')).trechos.estavel, queda = (await C('queda')).trechos.estavel;
  const fc = face.voz.celular, tc = tubo.voz.celular, qc = queda.voz.celular;
  const brilho = (c) => +(c.bandas.agudo + c.bandas.ar).toFixed(1);
  // TUBO, ouvido pelo modelo: não fica mais baixo que a face, mas fecha (sem agudo), ronca nos médios e ganha eco curto
  assert.ok(Math.abs(tc.lk - fc.lk) < 6, `tubo não some: ${tc.lk} LKFS no celular (face ${fc.lk})`);
  assert.ok(tc.centroide < fc.centroide * 0.5, `tubo fecha o som também no celular (${fc.centroide} → ${tc.centroide} Hz)`);
  assert.ok(brilho(tc) < 8 && brilho(fc) > 30, `o agudo vai embora (${brilho(fc)}% → ${brilho(tc)}% acima de 2 kHz)`);
  assert.ok(tc.bandas.medio > 70, `rugido de médios: ${tc.bandas.medio}% da energia entre 500 Hz e 2 kHz`);
  assert.ok(Math.abs(tc.eco43) > 0.08 && Math.abs(tc.eco79) > 0.08, `eco curto da cavidade presente (autocorrelação ${tc.eco43} em 43 ms, ${tc.eco79} em 79 ms)`);
  assert.ok(Math.abs(fc.eco43) < 0.05 && Math.abs(fc.eco79) < 0.05, `fora do tubo não há eco (${fc.eco43}, ${fc.eco79})`);
  // QUEDA, ouvida pelo modelo: abafa, e as bolhas aparecem em 1–3 kHz; sem eco (é outro mundo, não o tubo)
  assert.ok(Math.abs(qc.lk - fc.lk) < 6, `debaixo d'água não some: ${qc.lk} LKFS no celular (face ${fc.lk})`);
  assert.ok(qc.centroide < fc.centroide * 0.5, `submerso abafa também no celular (${fc.centroide} → ${qc.centroide} Hz)`);
  assert.ok(qc.f13 > 15, `bolhas: ${qc.f13}% da energia entre 1 e 3 kHz`);
  assert.ok(Math.abs(qc.eco43) < 0.05, `submerso não tem o eco do tubo (${qc.eco43})`);
  const bolhas = (await C('queda-so-camada')).trechos.estavel.voz.celular;
  assert.ok(bolhas.crista > (await C('tubo-so-camada')).trechos.estavel.voz.celular.crista - 1.5, 'as bolhas são pontuais (fator de crista não cai)');
  // FONE: o corpo grave continua. Mais da metade da energia abaixo de 500 Hz nos dois, bem mais que na face aberta
  const grave = (s) => +(s.bandas.sub + s.bandas.grave).toFixed(1);
  assert.ok(grave(tubo) > 50 && grave(queda) > 50 && grave(tubo) > grave(face) + 20 && grave(queda) > grave(face) + 20, `grave no fone: tubo ${grave(tubo)}%, queda ${grave(queda)}%, face ${grave(face)}%`);
  anota('tubo no celular  ', tc.lk, 'LKFS · centroide', tc.centroide, 'Hz · médio', tc.bandas.medio + '% · acima de 2 kHz', brilho(tc) + '% · eco', tc.eco43, '/', tc.eco79, '· no fone: grave', grave(tubo) + '%');
  anota('queda no celular ', qc.lk, 'LKFS · centroide', qc.centroide, 'Hz · 1–3 kHz', qc.f13 + '% · eco', qc.eco43, '· no fone: grave', grave(queda) + '%');
  anota('face no celular  ', fc.lk, 'LKFS · centroide', fc.centroide, 'Hz · acima de 2 kHz', brilho(fc) + '% · eco', fc.eco43, '/', fc.eco79, '· no fone: grave', grave(face) + '%');
  // a onda inteira encenada (com música, volumes padrão) também sobrevive
  const demo = (await C('demo-onda')).trechos.tudo.voz;
  assert.ok(demo.perda.lk < 6, `mix completo perde ${demo.perda.lk} dB no alto-falante`);
  anota('demo-onda (mix completo) ', demo.fone.lk, '→', demo.celular.lk, 'LKFS · perda', demo.perda.lk, 'dB');
});

// ---------------------------------------------------------------------------------------------------------------
// EVENTOS REAIS DA FASE 4: uma onda de robô (makeBot de src/sim/bots.js) com a simulação de verdade alimentando o
// motor como o jogo faz. 'retorno' = só o retorno musical (camadas mudas): o que sobra é o que cada evento tocou.
const robo = (o, m) => page.evaluate(([o, m]) => window.__lab.robo(o, m), [o, m || { celular: true }]);

test('eventos reais: numa onda de robô, toda manobra e todo combo do placar toca, sem empilhar', async () => {
  const r = await robo({ pico: 'cheia', robo: 'variado', seed: 5, modo: 'retorno' }), R = r.relato;
  assert.deepEqual(r.motor.erros, {}); limpo(r.total, 'robô/retorno');
  assert.ok(R.manobras >= 15 && R.combosFechados >= 3, `a onda tem material: ${R.manobras} manobras, ${R.cavadas} cavadas, ${R.combosFechados} combos`);
  assert.equal(R.tocados.trick, R.manobras, 'cada manobra que conta tocou uma vez');
  assert.equal(R.tocados.apoio, R.cavadas, 'cada cavada tocou a nota de apoio');
  assert.equal(R.tocados.combo, R.combosFechados, 'cada combo fechado tocou');
  for (const e of R.somManobras) assert.ok(e.rmsDb > -40, `manobra ${e.id} aos ${e.tA} s (${e.pontos} pts) soou: ${e.rmsDb} dBFS`);
  for (const e of R.somCombos) assert.ok(e.rmsDb > -30, `combo aos ${e.tA} s (${e.pontos} pts) soou: ${e.rmsDb} dBFS`);
  // o som segue o que o placar pagou: as manobras que valeram mais soam mais alto que as repetidas de 10–90 pts
  const med = (l) => l.reduce((a, e) => a + e.rmsDb, 0) / Math.max(1, l.length);
  const caras = R.somManobras.filter((e) => e.pontos >= 400), baratas = R.somManobras.filter((e) => e.pontos < 100);
  assert.ok(caras.length >= 3 && baratas.length >= 3 && med(caras) > med(baratas) + 5, `manobra que vale mais soa mais (${med(caras).toFixed(1)} vs ${med(baratas).toFixed(1)} dBFS)`);
  // sem pilha: o pico de 400 ms da onda inteira não passa do de UM retorno isolado (manobra excelente ou combo) + 3 dB
  const iso = Math.max((await C('ev:trick-excelente')).trechos.som.voz.fone.m, (await C('ev:combo-fechado')).trechos.som.voz.fone.m);
  assert.ok(r.total.voz.fone.m < iso + 3, `o retorno não empilha: máximo momentâneo ${r.total.voz.fone.m} LKFS na onda inteira; um retorno isolado dá ${iso}`);
  assert.ok(R.vozesMax <= 20, `vozes de efeito no pior momento: ${R.vozesMax}`);
  anota(''); anota('EVENTOS REAIS (onda de robô "variado", pico "cheia", semente 5 — ' + R.duracaoOnda + ' s, ' + R.pontos + ' pts, fim: ' + R.fim + ')');
  anota('eventos da simulação      ', Object.entries(R.eventos).map(([k, v]) => k + ' ' + v).join(' · '));
  anota('retorno tocado            ', `manobras ${R.tocados.trick}/${R.manobras} · cavadas ${R.tocados.apoio}/${R.cavadas} · combos ${R.tocados.combo}/${R.combosFechados}`);
  anota('nível do retorno          ', `manobras ≥ 400 pts ${med(caras).toFixed(1)} dBFS · < 100 pts ${med(baratas).toFixed(1)} dBFS · combos ${med(R.somCombos).toFixed(1)} dBFS`);
  anota('pilha?                    ', `máx. momentâneo na onda ${r.total.voz.fone.m} LKFS (isolado: ${iso}) · pico ${r.total.picoDb} dBFS · vozes ${R.vozesMax}`);
  anota('janela mais cheia (2 s)   ', R.janelaTodas.eventos, 'eventos trick [' + R.janelaTodas.ids.join(', ') + '] aos', R.janelaTodas.t0, 's · pico', R.janelaTodas.picoDb, 'dBFS · vozes', R.janelaTodas.vozesMax);
  // aparelho lento (15 quadros/s): a simulação entrega os eventos em lotes de 8 passos — cavada e manobra chegam
  // juntas no mesmo quadro — e mesmo assim nenhuma manobra fica sem som. Outra onda, outro robô, para não viciar.
  for (const o of [{ pico: 'cheia', robo: 'variado', seed: 5, lote: 4 }, { pico: 'parede', robo: 'excelente', seed: 1, lote: 4 }]) {
    const l = await robo({ ...o, modo: 'retorno' }), L = l.relato;
    assert.deepEqual(l.motor.erros, {}); limpo(l.total, 'robô a 15 quadros/s');
    assert.equal(L.tocados.trick, L.manobras, `a 15 quadros/s (${o.robo}/${o.pico}) cada manobra tocou`);
    assert.equal(L.tocados.combo, L.combosFechados, 'a 15 quadros/s cada combo tocou');
    assert.ok(L.tocados.apoio >= L.cavadas - 2, `cavadas: ${L.tocados.apoio}/${L.cavadas}`);
    for (const e of L.somManobras) assert.ok(e.rmsDb > -40, `a 15 quadros/s, manobra ${e.id} aos ${e.tA} s soou: ${e.rmsDb} dBFS`);
    assert.ok(l.total.voz.fone.m < iso + 3, `a 15 quadros/s o retorno não empilha (${l.total.voz.fone.m} LKFS)`);
    anota(`a 15 quadros/s (${o.robo}/${o.pico})`.padEnd(26), `manobras ${L.tocados.trick}/${L.manobras} · cavadas ${L.tocados.apoio}/${L.cavadas} · combos ${L.tocados.combo}/${L.combosFechados} · ${L.pontos} pts · máx. momentâneo ${l.total.voz.fone.m} LKFS · pico ${l.total.picoDb} dBFS`);
  }
});

test('eventos reais: o mix completo da onda de robô não estoura nem estala, e a queda com combo aberto toca o combo perdido', async () => {
  const r = await robo({ pico: 'cheia', robo: 'variado', seed: 5, modo: 'cheio' }), R = r.relato, o = r.trechos.onda;
  assert.deepEqual(r.motor.erros, {}); limpo(r.total, 'robô/cheio');
  assert.ok(r.motor.vozesEfeitosMax <= 38, `vozes de efeito ${r.motor.vozesEfeitosMax} ≤ 38`);
  assert.equal(R.tocados.trick, R.manobras); assert.equal(R.tocados.combo, R.combosFechados);
  assert.equal(R.janelaTodas.estalos, 0, 'a janela mais cheia não estala');
  assert.ok(o.voz.perda.lk < 6, `a onda inteira perde ${o.voz.perda.lk} dB no alto-falante`);
  anota('mix completo (padrão)     ', 'rms', o.rmsDb, 'pico', o.picoDb, 'dBFS · estalos', o.estalos.cont, '· vozes de efeito', r.motor.vozesEfeitosMax, '· música', r.motor.vozesMusicaMax, '· no celular', o.voz.celular.lk, 'LKFS (perda', o.voz.perda.lk + ' dB)');
  // a simulação só emite combo perdido se o surfista cai com combo aberto: o robô "larga a mão" depois da 3ª manobra
  const q = await robo({ pico: 'cavada', robo: 'variado', seed: 1, larga: 3, modo: 'retorno' }), Q = q.relato;
  assert.equal(Q.fim, 'wipeout'); assert.equal(Q.combosPerdidos, 1, 'a simulação emitiu combo com banked:false');
  assert.equal(Q.tocados.perdido, 1, 'o combo perdido tocou'); assert.equal(Q.tocados.combo, 0);
  const perdido = Q.somCombos[0];
  assert.ok(perdido.rmsDb > -35, `combo perdido real (${perdido.pontos} pts) soou: ${perdido.rmsDb} dBFS`);
  const qc = await robo({ pico: 'cavada', robo: 'variado', seed: 1, larga: 3, modo: 'cheio' });
  assert.deepEqual(qc.motor.erros, {}); limpo(qc.total, 'robô/queda');
  assert.ok(qc.motor.vozesEfeitosMax <= 38, `na queda: vozes de efeito ${qc.motor.vozesEfeitosMax} ≤ 38`);
  anota('queda com combo aberto    ', `onda "cavada": ${Q.manobras} manobras (tubos e floater), queda aos ${Q.quedaAudio} s · combo perdido ${perdido.pontos} pts → ${perdido.rmsDb} dBFS · mix completo: pico ${qc.total.picoDb} dBFS, estalos ${qc.total.estalos.cont}, vozes ${qc.motor.vozesEfeitosMax}`);
});

test('pior caso do retorno: três manobras excelentes em 2 s (e em 0,3 s) mais o combo não empilham nem estouram', async () => {
  const um = (await C('ev:trick-excelente')), tres = await C('ev:tres-em-2s'), raj = await C('ev:tres-em-rajada'), combo = await C('ev:combo-fechado');
  const iso = Math.max(um.trechos.som.voz.fone.m, combo.trechos.som.voz.fone.m);
  for (const [nome, r] of [['três em 2 s', tres], ['três em 0,3 s', raj]]) {
    limpo(r.total, nome); assert.deepEqual(r.motor.erros, {});
    assert.ok(r.trechos.som.voz.fone.m < iso + 3, `${nome}: máximo momentâneo ${r.trechos.som.voz.fone.m} LKFS; um retorno isolado dá ${iso}`);
    assert.ok(r.motor.vozesEfeitosMax <= 20, `${nome}: ${r.motor.vozesEfeitosMax} vozes`);
    anota((nome + ' + combo').padEnd(26), 'máx. momentâneo', r.trechos.som.voz.fone.m, 'LKFS (isolado ' + iso + ') · pico', r.total.picoDb, 'dBFS · vozes', r.motor.vozesEfeitosMax, '· no celular', r.trechos.som.voz.celular.m);
  }
  // cavada e manobra no mesmo quadro: as duas soam (antes a segunda era engolida pelo limitador de rajada)
  const cm = await C('ev:cavada-e-manobra'), so = await C('ev:trick-boa'), dup = await C('ev:manobra-duplicada');
  assert.ok(cm.trechos.som.voz.fone.m > so.trechos.som.voz.fone.m - 1.5, `a manobra não some quando a cavada cai no mesmo quadro (${cm.trechos.som.voz.fone.m} vs ${so.trechos.som.voz.fone.m} LKFS)`);
  assert.ok(Math.abs(dup.trechos.som.voz.fone.m - so.trechos.som.voz.fone.m) < 0.3 && dup.motor.vozesEfeitosMax === so.motor.vozesEfeitosMax,
    `o mesmo evento duas vezes no quadro toca uma vez só (${dup.trechos.som.voz.fone.m} vs ${so.trechos.som.voz.fone.m} LKFS, ${dup.motor.vozesEfeitosMax} vozes)`);
  // a cavada sozinha é só apoio: bem abaixo de uma manobra comum; e a manobra suja não ganha arpejo
  const cav = await C('ev:trick-cavada'), comum = await C('ev:trick-comum'), suja = await C('ev:trick-suja');
  assert.ok(cav.trechos.som.voz.fone.m < comum.trechos.som.voz.fone.m - 4, `cavada é nota de apoio (${cav.trechos.som.voz.fone.m} vs comum ${comum.trechos.som.voz.fone.m} LKFS)`);
  assert.ok(suja.trechos.som.voz.fone.m < um.trechos.som.voz.fone.m - 6, `manobra suja de 900 pts não ganha o arpejo (${suja.trechos.som.voz.fone.m} vs ${um.trechos.som.voz.fone.m} LKFS)`);
});

test('nenhum erro de página durante as medições', () => {
  assert.deepEqual(erros, []);
  console.log('\n--- medições (dBFS depois do limitador; volumes em 100% salvo indicação) ---\n' + linhas.join('\n') + '\n');
});
