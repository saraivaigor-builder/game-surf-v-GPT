'use strict';
// Controles ↔ física de verdade, sem navegador (bancada em input-_sim.cjs): o InputManager real
// recebe eventos de toque de "jogadores" roteirizados e alimenta o simulador real (src/sim).
// Prova que os três esquemas falam a língua da física nos dois lados da onda — sinais, rumo,
// decolagem, flip, giro, grab —, que tocar sem critério não compensa e que, com a câmera diagonal
// de retrato, o Direção leva o surfista para onde o polegar aponta na tela.
// O FLIP (desde a rodada 3 da física) é do segundo dedo: só vira com a ação apertada durante o puxão para
// baixo, ou depois de um salto carregado. Os testes do ar conferem os dois caminhos nos três esquemas, nas
// duas pegadas e nas duas orientações, e conferem o contrário: com um dedo só, puxar, sacudir ou puxar para
// cima nunca vira flip nem aviso.
// Nada aqui fixa número da física: as regras do flip são perguntadas ao próprio simulador (oráculo em
// input-_sim.cjs) e os limiares de gesto brusco e de espera do flip são lidos de K.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { surf, players, aerialist, lateTopTurn, flights, oracleDelay, masher, screenThumbTo, portraitAxes, swingAxes, eyePlayer, load, DEG } = require('./input-_sim.cjs');

const SCHEMES = ['direcao', 'borda', 'umtoque'];
const WAVES = [['parede', 7], ['parede', 21], ['dev', 7], ['cavada', 7], ['cavada', 21]];
// Ondas em que o roteiro decola alto. O backflip só começa se a física aceitar (cabe no voo, o gesto
// nasceu no ar…): o teste confere o gesto nas decolagens em que o comando ideal também teria dado flip.
const AIR_WAVES = [['cavada', 7], ['cavada', 21], ['dev', 7]];
/**
 * Voo de um dedo só, sem carga nenhuma: é nele que se vê o que o segundo dedo faz no ar. Com assistência a
 * física só solta do lábio quem sobe em diagonal segurando o dedo; o comando do Borda aponta 90° à frente
 * do bico e nunca cumpre isso, então no Borda o voo de um dedo é medido sem assistência ("sem assistência,
 * nada muda"). Com o segundo dedo (salto carregado) os três esquemas decolam com qualquer assistência.
 */
const oneFinger = (scheme) => ({ takeoff: 'um', assist: scheme === 'borda' || scheme === 'bordaTela' ? 0 : undefined });
const count = (r, type) => r.counts[type] || 0;
const lands = (r) => r.events.filter((e) => e.type === 'land');

/** Critérios de "surfou a onda inteira com ritmo", contra o jogador parado na mesma onda. */
function assertRhythm(tag, a, idle) {
  assert.equal(a.stats.wipeout, null, `${tag}: caiu`);
  assert.ok(a.stats.distLine >= idle.stats.distLine * 0.97, `${tag}: surfou menos que o jogador parado (${a.stats.distLine.toFixed(0)} m contra ${idle.stats.distLine.toFixed(0)} m)`);
  assert.ok(a.crossings >= 12, `${tag}: só ${a.crossings} idas e vindas entre o pé e o topo`);
  assert.ok(a.stats.pumps >= 6, `${tag}: só ${a.stats.pumps} bombadas`);
  assert.ok(a.uMin < 0.32 && a.uMax > 0.82, `${tag}: não usou a face inteira (u ${a.uMin.toFixed(2)}..${a.uMax.toFixed(2)})`);
  assert.ok(a.stats.maxSpeed > idle.stats.maxSpeed, `${tag}: bombar não gerou velocidade`);
  assert.equal(a.flicks, 0, `${tag}: pelo critério da física, o comando de um jogador que só fez curvas redondas teve gesto brusco (snap)`);
}

/** O lado só espelha a tela: dedos espelhados, mesma onda, mesmo resultado. */
function assertMirror(tag, a, b) {
  assert.equal(b.time, a.time, `${tag}: os lados deram ondas diferentes`);
  assert.equal(b.stats.distLine, a.stats.distLine, `${tag}: distância diferente nos dois lados`);
  assert.equal(b.crossings, a.crossings); assert.equal(b.stats.pumps, a.stats.pumps);
}

for (const scheme of SCHEMES) {
  test(`física real — ${scheme}: com ritmo, surfa a onda inteira subindo e descendo, igual nos dois lados`, async () => {
    for (const [peak, seed] of WAVES) {
      const tag = `${scheme} ${peak}/${seed}`;
      const idle = await surf({ scheme, player: players.parado, peak, seed });
      const a = await surf({ scheme, side: 1, player: players[scheme], peak, seed });
      const b = await surf({ scheme, side: -1, player: players[scheme], peak, seed });
      assertRhythm(tag, a, idle);
      assertMirror(tag, a, b);
    }
  });
}

test('física real — sem tocar, os três esquemas dão a mesma onda, e ninguém faz manobra sozinho', async () => {
  for (const [peak, seed] of [...WAVES, ['dev', 21], ['cheia', 7], ['fechadeira', 7], ['fechadeira', 21]]) {
    const r = {};
    for (const scheme of SCHEMES) r[scheme] = await surf({ scheme, player: players.parado, peak, seed });
    const key = (x) => ({ end: x.stats.end, wipeout: x.stats.wipeout, pumps: x.stats.pumps, turns: x.stats.turns, airs: x.stats.airs });
    const d = r.direcao;
    assert.deepEqual(key(r.borda), key(d), `${peak}/${seed}: Borda parado ≠ Direção parado`);
    assert.equal(r.borda.time, d.time); assert.equal(r.borda.stats.distLine, d.stats.distLine);
    // O Um toque pode dar um empurrão de volta à linha de descanso se a onda o levar para baixo;
    // fora isso é o mesmo neutro do simulador.
    assert.deepEqual(key(r.umtoque), key(d), `${peak}/${seed}: Um toque parado ≠ Direção parado`);
    assert.ok(Math.abs(r.umtoque.time - d.time) < 0.6 && Math.abs(r.umtoque.stats.distLine - d.stats.distLine) < 0.02 * d.stats.distLine + 0.5,
      `${peak}/${seed}: Um toque parado surfou ${r.umtoque.stats.distLine.toFixed(1)} m em ${r.umtoque.time.toFixed(1)} s; Direção parado, ${d.stats.distLine.toFixed(1)} m em ${d.time.toFixed(1)} s`);
    assert.equal(count(r.umtoque, 'launch'), 0); assert.equal(r.umtoque.flicks, 0);
    // a câmera não comanda nada: com getAxes ligado e ninguém tocando, a onda é a mesma
    const cam = await surf({ scheme: 'direcao', side: -1, player: players.parado, peak, seed, axes: portraitAxes(-1) });
    assert.equal(cam.time, d.time, `${peak}/${seed}: getAxes mudou a onda de quem não toca`);
    assert.equal(cam.stats.distLine, d.stats.distLine);
  }
});

test('física real — Um toque: segurar para sempre dá um aéreo e depois a linha de descanso (não vira máquina de aéreos)', async () => {
  const hold = (ctx) => { if (!ctx.hand.has(1)) ctx.hand.down(1, ctx.cx, ctx.cy); };
  for (const [peak, seed] of WAVES) {
    const r = await surf({ scheme: 'umtoque', player: hold, peak, seed });
    const rhythm = await surf({ scheme: 'umtoque', player: players.umtoque, peak, seed });
    assert.equal(r.stats.wipeout, null, `${peak}/${seed}: segurar derrubou o surfista`);
    assert.ok(count(r, 'launch') <= 1, `${peak}/${seed}: ${count(r, 'launch')} decolagens só segurando o dedo`);
    assert.ok(r.crossings <= rhythm.crossings / 3 && r.stats.pumps < rhythm.stats.pumps / 3,
      `${peak}/${seed}: segurar rendeu tanto quanto surfar (${r.crossings} idas e vindas e ${r.stats.pumps} bombadas; com ritmo, ${rhythm.crossings} e ${rhythm.stats.pumps})`);
  }
});

test('física real — tocar sem critério não compensa: a onda acaba cedo na espuma, sem bombada que preste e sem flip nenhum', async () => {
  // A onda tem teto de duração e perdoa bastante: metros e segundos já não separam quem surfa de quem aperta
  // ao acaso. O que separa: quem surfa com ritmo leva a onda até o fim, de pé; quem aperta ao acaso (um e
  // dois dedos, em qualquer lugar) é engolido pela espuma ou cai antes, quase não bombeia — e nunca dá flip.
  for (const scheme of SCHEMES) {
    const rhythm = await surf({ scheme, player: players[scheme] });
    assert.equal(rhythm.stats.wipeout, null, `${scheme}: o jogador com ritmo caiu`);
    for (const seed of [5, 9, 13, 31, 47, 101]) {
      const r = await surf({ scheme, player: masher(seed) });
      const tag = `${scheme}/${seed}`;
      assert.ok(r.time < rhythm.time - 5, `${tag}: apertando ao acaso ficou ${r.time.toFixed(1)} s na onda; com ritmo, ${rhythm.time.toFixed(1)} s`);
      assert.ok(r.stats.distLine < rhythm.stats.distLine * 0.6, `${tag}: apertando ao acaso surfou ${r.stats.distLine.toFixed(0)} m de ${rhythm.stats.distLine.toFixed(0)} m`);
      assert.ok(r.stats.pumps <= rhythm.stats.pumps / 3, `${tag}: ${r.stats.pumps} bombadas apertando ao acaso; com ritmo, ${rhythm.stats.pumps}`);
      assert.equal(count(r, 'flipStart'), 0, `${tag}: apertar ao acaso deu flip`);
    }
  }
});

/**
 * Um gesto do ar contra o oráculo, nas ondas de teste e nos dois lados. `what` e `air` vão para o roteiro
 * (aerialist); `oracle` = o comando ideal do oráculo aperta o segundo dedo (true) ou só puxa (false).
 * Devolve os totais: voos, em quantos a física aceitava o flip com o comando ideal (`can`), quantos flips o
 * gesto na tela disparou e quantos ele perdeu, avisos de "sem altura", quedas, pior pouso de flip, giro
 * máximo, grabs e os flips de cada lado.
 */
async function airSweep(K, scheme, what, { air = {}, oracle = true, waves = AIR_WAVES, sides = [1, -1], ...o } = {}) {
  const T = { n: 0, can: 0, flips: 0, missed: [], warns: 0, wipeouts: [], qMin: 1, maxSpin: 0, grabs: 0, side: { 1: 0, [-1]: 0 }, canSide: { 1: 0, [-1]: 0 } };
  const camera = o.axes;
  for (const side of sides) {
    for (const [peak, seed] of waves) {
      const run = { scheme: scheme.replace('Tela', ''), side, peak, seed, maxTime: 24, ...o, axes: camera ? camera(side) : undefined, player: aerialist(scheme, what, air) };
      const r = await surf(run);
      const tag = `lado ${side}, ${peak}/${seed}`;
      if (r.stats.wipeout) T.wipeouts.push(`${tag}: ${r.stats.wipeout}`);
      if (r.maxSpin > T.maxSpin) T.maxSpin = r.maxSpin;
      T.grabs += count(r, 'grab');
      for (const f of await flights(run, r, oracleDelay(K, air.flip || {}), oracle)) {
        T.n++;
        if (f.warn) T.warns++;
        if (f.can) { T.can++; T.canSide[side]++; }
        if (f.flip) { T.flips++; T.side[side]++; if (f.quality != null && f.quality < T.qMin) T.qMin = f.quality; }
        else if (f.can) T.missed.push(`${tag}, voo ${f.k + 1} (previsto ${f.pred.toFixed(2)} s)`);
      }
    }
  }
  return T;
}

/** O gesto é um flip de verdade: sai em todo voo em que a física aceita, pousa de pé, não sai girando, igual nos dois lados. */
function assertFlips(tag, T) {
  assert.ok(T.canSide[1] >= 1 && T.canSide[-1] >= 1, `${tag}: em nenhuma decolagem das ondas de teste a física aceitou o flip (${T.n} voos) — ela mudou; rever AIR_WAVES e o roteiro`);
  assert.deepEqual(T.missed, [], `${tag}: a física aceitava o flip e o gesto na tela não o disparou`);
  assert.deepEqual(T.wipeouts, [], `${tag}: o roteiro de flip caiu`);
  assert.ok(T.qMin > 0.6, `${tag}: flip completo pousou com qualidade ${T.qMin.toFixed(2)}`);
  assert.ok(T.maxSpin < 0.6, `${tag}: o flip saiu girando (${T.maxSpin.toFixed(2)} rad)`);
  assert.equal(T.side[1], T.side[-1], `${tag}: o flip depende do lado da onda`);
}

/** O gesto NÃO é flip: nenhum flip e nenhum aviso de flip, em voos nos quais o segundo dedo teria dado flip. */
function assertNoFlip(tag, T) {
  assert.ok(T.can >= 1, `${tag}: não houve voo em que o flip fosse possível para comparar (${T.n} voos) — rever AIR_WAVES e o roteiro`);
  assert.equal(T.flips, 0, `${tag}: deu ${T.flips} flip(s) em ${T.n} voos`);
  assert.equal(T.warns, 0, `${tag}: ${T.warns} aviso(s) de flip para um gesto que não é flip`);
}

for (const scheme of SCHEMES) {
  test(`física real — ${scheme}: decola, e no ar o flip, o giro e o grab respondem ao gesto (dois lados)`, async () => {
    const { K } = await load();
    const run = (what, side, o = {}) => surf({ scheme, side, player: aerialist(scheme, what), maxTime: 14, ...o });

    // salto carregado (segundo dedo na subida, solta no lábio) e nenhum comando no ar: decola, não gira, não dá flip, pousa limpo
    const plain = await run('nada', 1);
    assert.ok(count(plain, 'launch') >= 1, 'o salto carregado não decolou');
    assert.equal(count(plain, 'flipStart'), 0, 'flip sem comando');
    assert.ok(plain.maxSpin < 0.5, `girou ${plain.maxSpin.toFixed(2)} rad sem comando: o gesto da água vazou para o ar`);
    assert.ok(lands(plain)[0].quality > 0.9, 'pouso sem comando deveria ser limpo');
    assert.equal(plain.stats.wipeout, null);

    // O FLIP, caminho 1: voo de um dedo; no ar, segundo dedo na tela + polegar para baixo. O segundo dedo pode
    // chegar junto com o puxão, antes dele ou logo depois: os três valem.
    for (const second of ['junto', 'antes', 'depois']) {
      const T = await airSweep(K, scheme, 'flip', { ...oneFinger(scheme), air: { takeoff: 'um', flip: { second } } });
      assertFlips(`2º dedo ${second} + polegar para baixo`, T);
    }
    // O FLIP, caminho 2: salto carregado; no ar, só o polegar para baixo
    assertFlips('salto carregado + polegar para baixo', await airSweep(K, scheme, 'puxa', { oracle: false }));
    // e o salto carregado sozinho não vira nada: sem o puxão não há flip (conferido acima, em `plain`)

    for (const side of [1, -1]) {
      // arrastar de lado gira; soltar a tempo pousa de pé
      const spin = await run('giro-solta', side);
      // (quanto gira depende do voo e do giro que a prancha já trazia do lábio: aqui só importa que o arrasto gira de verdade)
      assert.ok(spin.maxSpin > 1 && spin.maxSpin > 2 * plain.maxSpin, `lado ${side}: arrastar de lado no ar girou só ${spin.maxSpin.toFixed(2)} rad (sem comando: ${plain.maxSpin.toFixed(2)})`);
      assert.equal(spin.stats.wipeout, null, `lado ${side}: girar e soltar derrubou`);
      assert.equal(count(spin, 'flipStart'), 0, `lado ${side}: o giro virou flip`);
      // segurar o giro até o chão gira mais (o comando continua valendo até o pouso)
      const over = await run('giro', side);
      assert.ok(over.maxSpin > spin.maxSpin, `lado ${side}: segurar o giro deveria girar mais`);
    }

    // segundo dedo no ar, sem puxar = grab (e nunca flip)
    const grab = await airSweep(K, scheme, 'grab', { ...oneFinger(scheme), air: { takeoff: 'um' } });
    assert.ok(grab.grabs >= 1 && grab.grabs >= grab.n - 1, `segundo dedo no ar agarrou a prancha em ${grab.grabs} de ${grab.n} voos`);
    assertNoFlip('grab sem puxar', grab);
    // grab + arrasto de lado: os dois respondem juntos
    const both = await run('grab-giro', 1);
    assert.ok(count(both, 'grab') >= 1 && both.maxSpin > 1, `grab com giro: ${count(both, 'grab')} grab(s), giro de ${both.maxSpin.toFixed(2)} rad`);
    assert.equal(count(both, 'flipStart'), 0, 'grab com giro virou flip');
  });

  test(`física real — ${scheme}: o flip não sai sem querer — com um dedo só, puxar para baixo, puxar para cima ou sacudir o polegar no ar não vira flip nem aviso`, async () => {
    const { K } = await load();
    for (const what of ['puxa', 'puxa-cima', 'sacode']) {
      const T = await airSweep(K, scheme, what, { ...oneFinger(scheme), air: { takeoff: 'um' } });
      assertNoFlip(`um dedo, "${what}"`, T);
    }
    // o segundo dedo na face (agachar) solto bem antes de subir para o lábio não deixa o flip armado para o voo
    const early = await airSweep(K, scheme, 'puxa', { ...oneFinger(scheme), air: { takeoff: 'um', tapBefore: 1.2 } });
    assertNoFlip('aperto do segundo dedo na face, 1,2 s antes da subida, e depois só o polegar', early);
  });
}

test('física real — o puxão dado junto com a decolagem vale: polegar parado no lábio que desce 0 a 60 ms depois de a prancha sair dá flip, nos três esquemas', async (t) => {
  // A física recusa, pelo voo inteiro, o "para baixo" que aparece nos primeiros instantes do voo (trava contra
  // o resto do gesto da água). O módulo segura o puxão que NASCE no ar até a trava passar (settings.airPullGrace):
  // quem puxa junto com a decolagem não perde o flip.
  const { K } = await load();
  for (const scheme of SCHEMES) {
    const lost = [];
    for (const wait of [0, 0.03, 0.06]) {
      for (const pull of [0.06, 0.12]) {
        const flip = { wait, pull };
        assertFlips(`${scheme}: salto carregado, puxão de ${pull * 1000} ms começando ${wait * 1000} ms depois do lábio`, await airSweep(K, scheme, 'puxa', { air: { flip }, oracle: false, sides: [1, -1], waves: [['cavada', 7], ['dev', 7]] }));
        const off = await airSweep(K, scheme, 'puxa', { air: { flip }, oracle: false, sides: [1], waves: [['cavada', 7]], settings: { airPullGrace: 0 } });
        if (off.flips < off.can) lost.push(`${wait * 1000}/${pull * 1000} ms: ${off.can - off.flips} de ${off.can}`);
      }
    }
    // nota para o relatório, não é critério: quantos desses flips a física recusaria sem a espera do módulo
    t.diagnostic(`${scheme}: sem airPullGrace a física recusaria o flip em — ${lost.length ? lost.join('; ') : 'nenhum caso (a trava da física mudou?)'}`);
  }
});

test('física real — o resto do gesto da água não vira flip: no Direção, a batida que virou decolagem (polegar já descendo ao sair do lábio, com o segundo dedo) não dá flip', async () => {
  // Quem sobe agachado (segundo dedo) e vira o polegar para baixo chegando ao lábio queria bater e voltar. O
  // segundo dedo faz a prancha decolar assim mesmo; o polegar que JÁ VINHA descendo não pode virar flip.
  // Limite conhecido (medido, no relatório): o roteiro decide a 60 Hz e mexe o dedo no quadro seguinte. Quando a
  // virada começa 20–30 ms antes do lábio, o primeiro movimento do dedo já cai depois da decolagem: para o
  // módulo isso é um puxão nascido no ar, igual ao de quem puxa junto com a decolagem, e parte desses voos vira
  // flip (com settings.airPullGrace = 0, nenhum). Por isso o teste cobra de 40 ms para cima.
  for (const style of ['carregado', 'segurado']) {
    for (const lead of [0.07, 0.04]) {
      const log = { flicks: 0, flown: 0 };
      let flips = 0, flights = 0;
      for (const [peak, seed] of AIR_WAVES) {
        const r = await surf({ scheme: 'direcao', peak, seed, maxTime: 24, player: lateTopTurn(lead, style, log) });
        flips += count(r, 'flipStart'); flights += count(r, 'launch');
      }
      const tag = `segundo dedo ${style}, polegar virando ${lead * 1000} ms antes do lábio`;
      assert.ok(log.flown >= 3, `${tag}: o cenário não aconteceu (${log.flicks} viradas, ${log.flown} terminaram em voo) — a física mudou; rever o roteiro`);
      assert.equal(flips, 0, `${tag}: ${flips} flip(s) sem querer em ${flights} voos`);
    }
  }
});

test('física real — pegadas e orientação: o flip sai com o segundo dedo em qualquer pegada (livre, dois polegares, canhoto), em paisagem e em retrato; dedo extra na metade errada não é segundo dedo', async () => {
  const { K } = await load();
  const SCREENS = [['paisagem', [852, 393]], ['retrato', [393, 852]]];
  // onde os dedos encostam, em fração da tela: [polegar que dirige, segundo dedo]
  const GRIPS = [
    ['livre, segundo dedo do outro lado', { roles: 'livre' }, [0.72, 0.62], [0.2, 0.7]],
    ['livre, os dois dedos do mesmo lado', { roles: 'livre' }, [0.7, 0.6], [0.86, 0.75]],
    ['dois polegares (destro: direção à direita)', { roles: 'lados', leftHanded: false }, [0.75, 0.62], [0.22, 0.7]],
    ['dois polegares, canhoto (direção à esquerda)', { roles: 'lados', leftHanded: true }, [0.25, 0.62], [0.78, 0.7]],
  ];
  const one = [['cavada', 7]];
  for (const scheme of SCHEMES) {
    for (const [screenName, screen] of SCREENS) {
      for (const [gripName, settings, thumb, second] of GRIPS) {
        const tag = `${scheme}, ${screenName}, ${gripName}`;
        const o = { settings, thumb, second, screen, waves: one };
        const two = await airSweep(K, scheme, 'flip', { ...o, ...oneFinger(scheme), air: { takeoff: 'um' } });
        assertFlips(`${tag}: 2º dedo + polegar para baixo`, two);
        const charged = await airSweep(K, scheme, 'puxa', { ...o, oracle: false });
        assertFlips(`${tag}: salto carregado + polegar para baixo`, charged);
      }
      // Dois polegares: um segundo dedo na MESMA metade do polegar que dirige é dedo extra, não é o segundo dedo
      const wrong = await airSweep(K, scheme, 'flip', { settings: { roles: 'lados' }, thumb: [0.7, 0.6], second: [0.88, 0.75], screen, waves: one, ...oneFinger(scheme), air: { takeoff: 'um' } });
      assertNoFlip(`${scheme}, ${screenName}, dois polegares com os dois dedos na metade da direção`, wrong);
    }
  }
});

test('física real — inverter vertical não muda o flip: com a opção ligada o flip continua sendo polegar para BAIXO, nos três esquemas', async () => {
  const { K } = await load();
  const settings = { invertY: true }, one = [['cavada', 7], ['dev', 7]];
  for (const scheme of SCHEMES) {
    // a opção vale na água: no Direção o jogador dirige com o polegar espelhado na vertical (invert); o Borda e o
    // Um toque não têm arrasto vertical na água
    const o = { settings, waves: one, invert: scheme === 'direcao' };
    const down = await airSweep(K, scheme, 'flip', { ...o, ...oneFinger(scheme), air: { takeoff: 'um' } });
    assertFlips(`${scheme}, inverter ligado: 2º dedo + polegar para baixo`, down);
    assertFlips(`${scheme}, inverter ligado: salto carregado + polegar para baixo`, await airSweep(K, scheme, 'puxa', { ...o, oracle: false }));
    const up = await airSweep(K, scheme, 'puxa-cima', { ...o, oracle: false });
    assertNoFlip(`${scheme}, inverter ligado: salto carregado + polegar para CIMA`, up);
  }
});

test('física real — polegar apoiado perto da borda de baixo da tela: o puxão que cabe no vidro ainda dá flip (o curso do ar encolhe até a borda)', async () => {
  const { K } = await load();
  const one = [['cavada', 7], ['dev', 7]];
  // Borda e Um toque não mexem o polegar na vertical na água: quem apoia o polegar embaixo decola com ele lá.
  // Tela de 393 px de altura. Polegar a 0,87 × 393 = 342 px: sobram 51 px até a borda, menos que o raio (65 px):
  // sem encolher o curso, o puxão do Borda não chegaria ao comando de flip. A 0,92 × 393 = 362 px sobram 31 px:
  // nem o puxão do Um toque (45% do raio = 29 px, mais a margem da borda) caberia.
  for (const [scheme, y] of [['borda', 0.87], ['borda', 0.92], ['umtoque', 0.92]]) {
    const T = await airSweep(K, scheme, 'puxa', { thumb: [0.7, y], waves: one, oracle: false });
    assertFlips(`${scheme}, polegar a ${Math.round(393 * (1 - y))} px da borda de baixo`, T);
  }
});

test('física real — por que airRecenter vem ligado: sem ele, o mesmo gesto de dois dedos não dá flip no Direção (o polegar parte de "para cima")', async () => {
  const { K } = await load();
  const air = { takeoff: 'um', flip: { second: 'junto' } };
  const on = await airSweep(K, 'direcao', 'flip', { air });
  const off = await airSweep(K, 'direcao', 'flip', { air, settings: { airRecenter: false } });
  assertFlips('direcao com airRecenter', on);
  assert.ok(off.can >= 1, 'sem airRecenter não houve aéreo em que a física aceitasse o flip para comparar — rever AIR_WAVES');
  // sem recentrar, o polegar parte de "para cima": descer um raio não chega ao comando de flip
  assert.equal(off.flips, 0, `direcao: sem airRecenter o mesmo gesto deu ${off.flips} flip(s) em ${off.can} aéreo(s) possíveis`);
});

// ───────────────────────── câmera diagonal (retrato): Direção com getAxes ─────────────────────────

test('física real — retrato: arrastar para a crista vista na tela sobe a face; para a base, desce (com a leitura antiga não)', async () => {
  // Bomba 3 s e, a partir do pé (ou do alto) da face, segura o polegar parado apontando para onde a crista
  // (ou a base) aparece NA TELA. `dir` = +1 crista, −1 base. Mede por 1,2 s: até onde a prancha foi na face
  // (u mais alto e mais baixo) e para onde chegou a apontar (rumo mais alto e mais baixo). Quem segura o dedo
  // na crista chega ao lábio em menos de 1 s e a prancha vira ao longo dele: por isso o que se mede é o
  // extremo, não o fim. Com `lateral`, no instante do gesto o módulo volta à leitura antiga (câmera lateral):
  // mesmo ponto de partida, mesmo polegar, outra leitura.
  const toward = (dir, lateral) => (ctx) => {
    const st = ctx.st, m = ctx.mem;
    if (st.phase !== 'face' && st.phase !== 'drop') { if (m.t0 != null && st.phase === 'air') m.flew = true; return; }
    const ready = ctx.t > 3 && (dir > 0 ? st.u < 0.45 : st.u > 0.6);
    if (m.t0 == null && !ready) return players.direcaoTela(ctx);
    if (m.t0 == null) {
      m.t0 = ctx.t; m.u0 = st.u; m.uHi = st.u; m.uLo = st.u; m.hHi = -9; m.hLo = 9; m.scr = null; ctx.hand.up(1);
      if (lateral) ctx.input.updateSettings({ screenAxes: false });
    }
    if (ctx.t - m.t0 <= 1.2 && !m.flew) {
      if (st.u > m.uHi) m.uHi = st.u; if (st.u < m.uLo) m.uLo = st.u;
      if (st.heading > m.hHi) m.hHi = st.heading; if (st.heading < m.hLo) m.hLo = st.heading;
    }
    screenThumbTo(ctx, dir * 90 * DEG);      // exatamente para a crista / para a base, como aparecem na tela
  };
  for (const side of [-1, 1]) {
    for (const [peak, seed] of [['parede', 7], ['cavada', 7]]) {
      for (const dir of [1, -1]) {
        const tag = `lado ${side}, ${peak}/${seed}, ${dir > 0 ? 'crista' : 'base'}`;
        const run = async (lateral) => {
          let m = null;
          const p = toward(dir, lateral);
          await surf({ scheme: 'direcao', side, peak, seed, maxTime: 9, axes: portraitAxes(side), player: (ctx) => { m = ctx.mem; p(ctx); } });
          return m;
        };
        const seen = await run(false), old = await run(true);
        assert.ok(seen.t0 != null, `${tag}: o roteiro não chegou ao ponto de partida`);
        assert.equal(old.u0, seen.u0, `${tag}: as duas leituras não partiram do mesmo ponto`);
        if (dir > 0) {
          assert.ok(seen.uHi - seen.u0 > 0.25, `${tag}: arrastou para a crista e u foi de ${seen.u0.toFixed(2)} até ${seen.uHi.toFixed(2)}`);
          assert.ok(seen.hHi / DEG > 30 && seen.hHi / DEG < 135, `${tag}: o rumo chegou a ${(seen.hHi / DEG).toFixed(0)}° depois de apontar para a crista`);
          // O defeito de antes: o mesmo polegar, lido como câmera lateral, não sobe (em retrato a crista aparece
          // a ~35° da horizontal, do lado contrário ao da linha: a leitura antiga manda a prancha para trás).
          assert.ok(old.uHi - old.u0 < 0.15, `${tag}: com a leitura antiga a prancha também subiu (u de ${old.u0.toFixed(2)} até ${old.uHi.toFixed(2)}) — o teste não distingue as duas leituras`);
        } else {
          assert.ok(seen.u0 - seen.uLo > 0.25, `${tag}: arrastou para a base e u foi de ${seen.u0.toFixed(2)} até ${seen.uLo.toFixed(2)}`);
          assert.ok(seen.hLo / DEG < -45 && seen.hLo / DEG > -135, `${tag}: o rumo chegou a ${(seen.hLo / DEG).toFixed(0)}° depois de apontar para a base`);
          assert.ok((old.hLo - seen.hLo) / DEG > 20, `${tag}: com a leitura antiga o rumo chegou a ${(old.hLo / DEG).toFixed(0)}°, quase o mesmo que com a câmera (${(seen.hLo / DEG).toFixed(0)}°) — o teste não distingue as duas leituras`);
        }
      }
    }
  }
});

test('física real — retrato: alternando crista e base na tela, bombeia e surfa a onda inteira como em paisagem, igual nos dois lados', async () => {
  for (const [peak, seed] of WAVES) {
    const tag = `retrato ${peak}/${seed}`;
    const idle = await surf({ scheme: 'direcao', player: players.parado, peak, seed });
    const land = await surf({ scheme: 'direcao', side: -1, player: players.direcao, peak, seed });
    const a = await surf({ scheme: 'direcao', side: -1, player: players.direcaoTela, peak, seed, axes: portraitAxes(-1) });
    const b = await surf({ scheme: 'direcao', side: 1, player: players.direcaoTela, peak, seed, axes: portraitAxes(1) });
    assertRhythm(tag, a, idle);
    assertMirror(tag, a, b);
    // mesma onda, mesmo jogador, outra câmera: o resultado tem de ser o de paisagem
    assert.ok(Math.abs(a.stats.distLine - land.stats.distLine) < 0.03 * land.stats.distLine, `${tag}: ${a.stats.distLine.toFixed(0)} m em retrato, ${land.stats.distLine.toFixed(0)} m em paisagem`);
    assert.ok(Math.abs(a.stats.pumps - land.stats.pumps) <= 3, `${tag}: ${a.stats.pumps} bombadas em retrato, ${land.stats.pumps} em paisagem`);
    assert.ok(Math.abs(a.stats.maxSpeed - land.stats.maxSpeed) < 0.08 * land.stats.maxSpeed, `${tag}: velocidade máxima ${a.stats.maxSpeed.toFixed(1)} contra ${land.stats.maxSpeed.toFixed(1)} m/s`);
    // e o mesmo polegar sem getAxes (o defeito) não bombeia
    const old = await surf({ scheme: 'direcao', side: -1, player: players.direcaoTela, peak, seed, axes: portraitAxes(-1), blind: true });
    assert.ok(old.stats.pumps < a.stats.pumps / 2 && old.crossings < a.crossings / 2, `${tag}: sem getAxes o gesto de retrato rendeu ${old.stats.pumps} bombadas e ${old.crossings} idas e vindas — o teste não distingue as duas leituras`);
  }
});

// A câmera de verdade faz mais que respirar: em retrato, "subir a face" gira dezenas de graus na tela conforme
// o surfista está no pé ou no topo da onda (swingAxes, com as faixas medidas no jogo integrado).
test('física real — retrato com os eixos girando pela posição na face (câmera de verdade): o polegar que aponta sempre para as mesmas direções da tela bombeia como em paisagem', async () => {
  for (const [device, lo, hi] of [['iPhone', 12, 47], ['iPad', 20, 74]]) {
    for (const [peak, seed] of WAVES) {
      const tag = `retrato ${device} (subir ${lo}°→${hi}°) ${peak}/${seed}`;
      const idle = await surf({ scheme: 'direcao', player: players.parado, peak, seed });
      const land = await surf({ scheme: 'direcao', side: -1, player: players.direcao, peak, seed });
      const camA = swingAxes(-1, lo, hi), camB = swingAxes(1, lo, hi);
      // quem olha a onda e aponta para onde a crista e a base estão na tela, sem acompanhar a câmera
      const a = await surf({ scheme: 'direcao', side: -1, player: eyePlayer(camA), peak, seed, axes: camA });
      const b = await surf({ scheme: 'direcao', side: 1, player: eyePlayer(camB), peak, seed, axes: camB });
      assertRhythm(tag, a, idle);
      assertMirror(tag, a, b);
      assert.ok(Math.abs(a.stats.distLine - land.stats.distLine) < 0.03 * land.stats.distLine, `${tag}: ${a.stats.distLine.toFixed(0)} m contra ${land.stats.distLine.toFixed(0)} m em paisagem`);
      assert.ok(Math.abs(a.stats.pumps - land.stats.pumps) <= 4, `${tag}: ${a.stats.pumps} bombadas contra ${land.stats.pumps} em paisagem`);
      // e quem aponta exatamente pelos eixos do instante
      const exact = await surf({ scheme: 'direcao', side: -1, player: players.direcaoTela, peak, seed, axes: camA });
      assertRhythm(`${tag}, polegar exato`, exact, idle);
      // sem getAxes (o defeito), o mesmo polegar "de olho" rende bem menos
      const old = await surf({ scheme: 'direcao', side: -1, player: eyePlayer(camA), peak, seed, axes: camA, blind: true });
      assert.ok(old.stats.pumps < a.stats.pumps * 0.6, `${tag}: sem getAxes o mesmo polegar fez ${old.stats.pumps} bombadas (com: ${a.stats.pumps}) — o teste não distingue as duas leituras`);
    }
  }
});

test('física real — retrato: no ar os eixos são fixos — segundo dedo + puxar para baixo na tela dá flip, arrastar de lado gira (dois lados)', async () => {
  const { K } = await load();
  const axes = (side) => portraitAxes(side);
  // câmera diagonal de retrato, polegar olhando a tela (direcaoTela): voo de um dedo + segundo dedo no ar
  assertFlips('retrato, 2º dedo + polegar para baixo', await airSweep(K, 'direcaoTela', 'flip', { axes, air: { takeoff: 'um' } }));
  // salto carregado + polegar sozinho
  assertFlips('retrato, salto carregado + polegar para baixo', await airSweep(K, 'direcaoTela', 'puxa', { axes, oracle: false }));
  // um dedo só não é flip, com a câmera que for
  assertNoFlip('retrato, um dedo, puxar para baixo', await airSweep(K, 'direcaoTela', 'puxa', { axes, air: { takeoff: 'um' } }));
  for (const side of [-1, 1]) {
    const spin = await surf({ scheme: 'direcao', side, maxTime: 14, axes: portraitAxes(side), player: aerialist('direcaoTela', 'giro-solta') });
    assert.ok(spin.maxSpin > 2, `retrato, lado ${side}: arrastar de lado no ar girou só ${spin.maxSpin.toFixed(2)} rad`);
    assert.equal(spin.stats.wipeout, null);
    const plain = await surf({ scheme: 'direcao', side, peak: 'cavada', maxTime: 14, axes: portraitAxes(side), player: aerialist('direcaoTela', 'nada', { takeoff: 'um' }) });
    assert.ok(count(plain, 'launch') >= 1, `retrato, lado ${side}: subir em diagonal para a crista vista na tela não decolou`);
    assert.equal(count(plain, 'flipStart'), 0); assert.ok(plain.maxSpin < 0.5, `retrato, lado ${side}: girou ${plain.maxSpin.toFixed(2)} rad sem comando`);
  }
});
