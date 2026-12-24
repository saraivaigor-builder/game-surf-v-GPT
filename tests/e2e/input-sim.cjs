'use strict';
// Controles ↔ física de verdade, sem navegador (bancada em input-_sim.cjs): o InputManager real
// recebe eventos de toque de "jogadores" roteirizados e alimenta o simulador real (src/sim).
// Prova que os três esquemas falam a língua da física nos dois lados da onda — sinais, rumo,
// decolagem, flip, giro, grab —, que tocar sem critério não compensa e que, com a câmera diagonal
// de retrato, o Direção leva o surfista para onde o polegar aponta na tela.
// Nada aqui fixa número da física: as regras do flip são perguntadas ao próprio simulador (oráculo em
// input-_sim.cjs) e os limiares de gesto brusco e de espera do flip são lidos de K.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { surf, players, aerialist, flights, oracleDelay, masher, screenThumbTo, portraitAxes, swingAxes, eyePlayer, load, DEG } = require('./input-_sim.cjs');

const SCHEMES = ['direcao', 'borda', 'umtoque'];
const WAVES = [['parede', 7], ['parede', 21], ['dev', 7], ['cavada', 7], ['cavada', 21]];
// Ondas em que o roteiro decola alto. O backflip só começa se a física aceitar (cabe no voo, o gesto
// nasceu no ar…): o teste confere o gesto nas decolagens em que o comando ideal também teria dado flip.
const AIR_WAVES = [['cavada', 7], ['cavada', 21], ['dev', 7]];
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
    assert.ok(r.crossings <= 4 && r.stats.pumps < rhythm.stats.pumps / 3, `${peak}/${seed}: segurar rendeu tanto quanto surfar`);
  }
});

test('física real — tocar sem critério não compensa: perde a onda muito antes de quem surfa com ritmo', async () => {
  for (const scheme of SCHEMES) {
    const rhythm = await surf({ scheme, player: players[scheme] });
    for (const seed of [5, 9, 13, 31]) {
      const r = await surf({ scheme, player: masher(seed) });
      assert.ok(r.stats.distLine < rhythm.stats.distLine * 0.4, `${scheme}/${seed}: apertando ao acaso surfou ${r.stats.distLine.toFixed(0)} m de ${rhythm.stats.distLine.toFixed(0)} m`);
      assert.ok(r.time < rhythm.time * 0.5, `${scheme}/${seed}: apertando ao acaso ficou ${r.time.toFixed(1)} s na onda`);
    }
  }
});

/**
 * O gesto de flip do roteiro contra o oráculo: em toda decolagem em que a física aceita o comando ideal
 * (entregue direto ao simulador, no instante em que o polegar termina o puxão), o gesto na tela também
 * tem de disparar o flip, e o flip completo tem de pousar de pé.
 * @returns {{can:number, flips:number}}
 */
async function assertFlips(tag, o, K) {
  const r = await surf(o);
  let can = 0, flips = 0;
  for (const f of await flights(o, r, oracleDelay(K))) {
    if (f.flip) flips++;
    if (!f.can) continue;
    can++;
    assert.ok(f.flip, `${tag}: voo ${f.k + 1} (previsto ${f.pred.toFixed(2)} s): a física aceitava o flip e o gesto na tela não o disparou`);
    if (f.quality != null) assert.ok(f.quality > 0.6, `${tag}: flip completo pousou com qualidade ${f.quality.toFixed(2)}`);
  }
  assert.equal(r.stats.wipeout, null, `${tag}: o roteiro de flip caiu`);
  assert.ok(r.maxSpin < 0.6, `${tag}: o flip saiu girando (${r.maxSpin.toFixed(2)} rad)`);
  return { can, flips };
}

for (const scheme of SCHEMES) {
  test(`física real — ${scheme}: decola, e no ar o flip, o giro e o grab respondem ao gesto (dois lados)`, async () => {
    const run = (what, side, o = {}) => surf({ scheme, side, player: aerialist(scheme, what), maxTime: 14, ...o });

    // sem comando no ar: decola, não gira, não dá flip, pousa limpo
    const plain = await run('nada', 1);
    assert.ok(count(plain, 'launch') >= 1, 'subir reto para o lábio não decolou');
    assert.equal(count(plain, 'flipStart'), 0, 'flip sem comando');
    assert.ok(plain.maxSpin < 0.5, `girou ${plain.maxSpin.toFixed(2)} rad sem comando: o gesto da água vazou para o ar`);
    assert.ok(lands(plain)[0].quality > 0.9, 'pouso sem comando deveria ser limpo');
    assert.equal(plain.stats.wipeout, null);

    // puxar o dedo para baixo depois de decolar = backflip, sempre que a física aceita
    const { K } = await load();
    const flips = {};
    for (const side of [1, -1]) {
      let can = 0; flips[side] = 0;
      for (const [peak, seed] of AIR_WAVES) {
        const o = { scheme, side, peak, seed, maxTime: 24, player: aerialist(scheme, 'flip') };
        const got = await assertFlips(`lado ${side}, ${peak}/${seed}`, o, K);
        can += got.can; flips[side] += got.flips;
      }
      assert.ok(can >= 1, `lado ${side}: em nenhuma decolagem das ondas de teste a física aceitou o flip — ela mudou; rever AIR_WAVES e o roteiro`);
    }
    assert.equal(flips[1], flips[-1], 'o flip depende do lado da onda');

    for (const side of [1, -1]) {
      // arrastar de lado gira; soltar a tempo pousa de pé
      const spin = await run('giro-solta', side);
      assert.ok(spin.maxSpin > 2, `lado ${side}: arrastar de lado no ar girou só ${spin.maxSpin.toFixed(2)} rad`);
      assert.equal(spin.stats.wipeout, null, `lado ${side}: girar e soltar derrubou`);
      // segurar o giro até o chão gira mais (o comando continua valendo até o pouso)
      const over = await run('giro', side);
      assert.ok(over.maxSpin > spin.maxSpin, `lado ${side}: segurar o giro deveria girar mais`);
    }

    // segundo dedo no ar = grab
    const grab = await run('grab', 1);
    assert.ok(count(grab, 'grab') >= 1, 'segundo dedo no ar não agarrou a prancha');
  });
}

test('física real — por que airRecenter vem ligado: sem ele, o mesmo gesto do polegar não dá flip (Direção e Borda)', async () => {
  const { K } = await load();
  for (const scheme of ['direcao', 'borda']) {
    let on = 0, canOff = 0, off = 0;
    for (const [peak, seed] of AIR_WAVES) {
      const a = { scheme, peak, seed, player: aerialist(scheme, 'flip'), maxTime: 24 };
      const b = { ...a, player: aerialist(scheme, 'flip'), settings: { airRecenter: false } };
      const ra = await surf(a), rb = await surf(b);
      on += (await flights(a, ra, oracleDelay(K))).filter((x) => x.can && x.flip).length;
      for (const x of await flights(b, rb, oracleDelay(K))) if (x.can) { canOff++; if (x.flip) off++; }
    }
    assert.ok(on >= 1, `${scheme}: com airRecenter o flip deveria sair nos aéreos em que a física aceita`);
    assert.ok(canOff >= 1, `${scheme}: sem airRecenter não houve aéreo em que a física aceitasse o flip para comparar — rever AIR_WAVES`);
    // sem recentrar, o polegar parte de "para cima" (ou de lado, no Borda): descer um raio não chega ao comando de flip
    assert.equal(off, 0, `${scheme}: sem airRecenter o mesmo gesto deu ${off} flip(s) em ${canOff} aéreo(s) possíveis`);
  }
});

// ───────────────────────── câmera diagonal (retrato): Direção com getAxes ─────────────────────────

test('física real — retrato: arrastar para a crista vista na tela sobe a face; para a base, desce (com a leitura antiga não)', async () => {
  // Bomba 3 s e, a partir do pé (ou do alto) da face, segura o polegar parado apontando para onde a crista
  // (ou a base) aparece NA TELA. `dir` = +1 crista, −1 base. Mede até 1,2 s depois (a prancha leva ~0,5 s
  // para virar). Com `lateral`, no instante do gesto o módulo volta à leitura antiga (câmera lateral):
  // mesmo ponto de partida, mesmo polegar, outra leitura.
  const toward = (dir, lateral) => (ctx) => {
    const st = ctx.st, m = ctx.mem;
    if (st.phase !== 'face' && st.phase !== 'drop') { if (m.t0 != null && st.phase === 'air') m.flew = true; return; }
    const ready = ctx.t > 3 && (dir > 0 ? st.u < 0.45 : st.u > 0.6);
    if (m.t0 == null && !ready) return players.direcaoTela(ctx);
    if (m.t0 == null) {
      m.t0 = ctx.t; m.u0 = st.u; m.scr = null; ctx.hand.up(1);
      if (lateral) ctx.input.updateSettings({ screenAxes: false });
    }
    if (ctx.t - m.t0 <= 1.2 && !m.flew) { m.u1 = st.u; m.h1 = st.heading; }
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
        const seen = await run(false);
        assert.ok(seen.t0 != null, `${tag}: o roteiro não chegou ao ponto de partida`);
        const h = seen.h1 / DEG;
        if (dir > 0) {
          assert.ok(seen.u1 - seen.u0 > 0.25, `${tag}: arrastou para a crista e u foi de ${seen.u0.toFixed(2)} para ${seen.u1.toFixed(2)}`);
          assert.ok(h > 45 && h < 135, `${tag}: rumo ${h.toFixed(0)}° depois de apontar para a crista`);
        } else {
          assert.ok(seen.u0 - seen.u1 > 0.25, `${tag}: arrastou para a base e u foi de ${seen.u0.toFixed(2)} para ${seen.u1.toFixed(2)}`);
          assert.ok(h < -45 && h > -135, `${tag}: rumo ${h.toFixed(0)}° depois de apontar para a base`);
        }
        // O defeito de antes: o mesmo polegar, lido como câmera lateral, manda o surfista para outro lugar
        // (em retrato a crista aparece a ~35° da horizontal, do lado contrário ao da linha).
        const old = await run(true);
        assert.equal(old.u0, seen.u0, `${tag}: as duas leituras não partiram do mesmo ponto`);
        const off = Math.abs(old.h1 / DEG - dir * 90);
        assert.ok(off > 35, `${tag}: com a leitura antiga o rumo ficou a só ${off.toFixed(0)}° do pedido — o teste não distingue as duas leituras`);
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

test('física real — retrato: no ar os eixos são fixos — puxar para baixo na tela dá flip, arrastar de lado gira (dois lados)', async () => {
  const { K } = await load();
  const flips = {};
  for (const side of [-1, 1]) {
    let can = 0; flips[side] = 0;
    for (const [peak, seed] of AIR_WAVES) {
      const o = { scheme: 'direcao', side, peak, seed, maxTime: 24, axes: portraitAxes(side), player: aerialist('direcaoTela', 'flip') };
      const got = await assertFlips(`retrato, lado ${side}, ${peak}/${seed}`, o, K);
      can += got.can; flips[side] += got.flips;
    }
    assert.ok(can >= 1, `retrato, lado ${side}: em nenhuma decolagem a física aceitou o flip — rever AIR_WAVES e o roteiro`);
    const spin = await surf({ scheme: 'direcao', side, maxTime: 14, axes: portraitAxes(side), player: aerialist('direcaoTela', 'giro-solta') });
    assert.ok(spin.maxSpin > 2, `retrato, lado ${side}: arrastar de lado no ar girou só ${spin.maxSpin.toFixed(2)} rad`);
    assert.equal(spin.stats.wipeout, null);
    const plain = await surf({ scheme: 'direcao', side, maxTime: 14, axes: portraitAxes(side), player: aerialist('direcaoTela', 'nada') });
    assert.ok(count(plain, 'launch') >= 1, `retrato, lado ${side}: subir para a crista vista na tela não decolou`);
    assert.equal(count(plain, 'flipStart'), 0); assert.ok(plain.maxSpin < 0.5, `retrato, lado ${side}: girou ${plain.maxSpin.toFixed(2)} rad sem comando`);
  }
  assert.equal(flips[1], flips[-1], 'retrato: o flip depende do lado da onda');
});
