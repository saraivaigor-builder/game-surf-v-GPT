'use strict';
// Os três esquemas produzindo o mesmo Intent a partir de toques reais (CDP), com o surfista de
// bancada parado (static=1: o teste escreve fase, rumo e u) ou andando (laço fechado).
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { openBench, closeBrowser, checkIntent, isNeutral, expectedMagnitude, quant } = require('./input-_lib.cjs');

after(closeBrowser);
const DEG = Math.PI / 180;
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg || ''} esperado ${b}, veio ${a}`);
const angle = (it) => Math.atan2(it.steerY, it.steerX) / DEG;
const mag = (it) => Math.hypot(it.steerX, it.steerY);

for (const side of [-1, 1]) {
  test(`Direção: vetor de tela → espaço da face, lado ${side > 0 ? 'esquerda (+1)' : 'direita (−1)'}`, async () => {
    const b = await openBench('iPhone 15 retrato', { scheme: 'direcao', side, static: 1 });
    try {
      const { w, h } = await b.size();
      const t = b.touch;
      const R = (await b.snap()).debug.radius;
      const cx = w * 0.5, cy = h * 0.6;
      const at = async (dx, dy) => { await t.down(1, cx, cy); await t.move(1, cx + dx, cy + dy); const s = await b.snap(); await t.up(1); return s.intent; };

      // toque sem arrasto é neutro; dentro da zona morta também
      await t.down(1, cx, cy);
      assert.ok(isNeutral((await b.snap()).intent)); await t.up(1);
      assert.ok(isNeutral(await at(4, -3)), 'zona morta');

      // horizontal = ao longo da onda, respeitando o lado; para cima = subir a face
      const right = await at(50, 0), left = await at(-50, 0), up = await at(0, -50), dn = await at(0, 50);
      assert.equal(Math.sign(right.steerX), side); assert.equal(right.steerY, 0);
      assert.equal(Math.sign(left.steerX), -side);
      assert.ok(up.steerY > 0 && up.steerX === 0); assert.ok(dn.steerY < 0);
      // valor exato: zona morta radial de 10% e curva 1,35
      assert.equal(Math.abs(right.steerX), quant(expectedMagnitude(50, R)));
      // intensidade cresce com a distância e satura em 1 no raio
      const m20 = mag(await at(20, 0)), m40 = mag(await at(40, 0)), mR = mag(await at(R + 2, 0));
      assert.ok(m20 > 0 && m20 < m40 && m40 < mR); assert.equal(mR, 1);
      // diagonal: direção preservada, módulo ≤ 1
      const diag = await at(side * 200, -200);
      near(angle(diag), 45, 1.5, 'diagonal'); assert.ok(mag(diag) <= 1 && mag(diag) > 0.985);

      // centro flutuante acompanha o dedo: depois de um arrasto longo, 40 px de volta já invertem
      await t.down(1, cx - 120, cy);
      await t.drag(1, cx - 120, cy, cx + 120, cy, 12);
      let s = await b.snap();
      assert.equal(s.intent.steerX, side);
      near(s.debug.fingers[0].x - s.debug.fingers[0].x0, R * 1.15, 0.5, 'o centro não acompanhou o dedo:');
      await t.move(1, cx + 120 - (R * 1.15 + 40), cy);
      s = await b.snap();
      assert.equal(Math.sign(s.intent.steerX), -side, 'inverter exigiu desfazer o arrasto inteiro');
      await t.up(1);
      assert.ok(isNeutral((await b.snap()).intent));
      assert.deepEqual(b.errors, []);
    } finally { await b.close(); }
  });
}

test('Direção: sensibilidade, inversão vertical e troca de esquema em tempo de execução', async () => {
  const b = await openBench('iPad (gen 7) paisagem', { scheme: 'direcao', static: 1 });
  try {
    const { w, h } = await b.size();
    const t = b.touch;
    const cx = w * 0.5, cy = h * 0.6;
    const R1 = (await b.snap()).debug.radius;
    await t.down(1, cx, cy); await t.move(1, cx, cy - 30);
    const a = (await b.snap()).intent.steerY;
    await b.page.evaluate(() => window.__input.manager.updateSettings({ sensitivity: 2 }));
    let s = await b.snap();
    near(s.debug.radius, R1 / 2, 0.01, 'raio com sensibilidade 2:');
    assert.ok(s.intent.steerY > a, 'mais sensibilidade deveria dar mais comando para o mesmo arrasto');
    await b.page.evaluate(() => window.__input.manager.updateSettings({ invertY: true }));
    assert.ok((await b.snap()).intent.steerY < 0);
    // valores inválidos são ignorados
    await b.page.evaluate(() => window.__input.manager.updateSettings({ sensitivity: 'x', curve: NaN, scheme: 'nada', invertY: false }));
    s = await b.snap();
    near(s.debug.radius, R1 / 2, 0.01); assert.equal(s.debug.scheme, 'direcao'); assert.ok(s.intent.steerY > 0);
    // trocar de esquema com o dedo na tela: recomeça do ponto onde o dedo está
    await b.page.evaluate(() => window.__input.manager.setScheme('borda'));
    s = await b.snap();
    assert.equal(s.debug.scheme, 'borda'); assert.equal(s.intent.steerX, 0); assert.equal(s.intent.steerY, 0);
    await t.up(1);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('Latência: o Intent lido dentro do próprio evento de toque já reflete aquele evento', async () => {
  const b = await openBench('iPhone 15 paisagem', { scheme: 'direcao', static: 1, trace: 1, side: 1 });
  try {
    const { w, h } = await b.size();
    const t = b.touch;
    const R = (await b.snap()).debug.radius;
    const cx = w * 0.5, cy = h * 0.6;
    await t.down(1, cx, cy);
    const xs = [3, 9, 16, 24, 33, 41, 50, 38, 20, 6, -15, -44];
    for (const dx of xs) await t.move(1, cx + dx, cy);
    await t.up(1);
    const trace = await b.page.evaluate(() => window.__input.trace);
    assert.equal(trace.length, xs.length + 2);
    assert.equal(trace[0].type, 'touchstart'); assert.equal(trace[0].steerX, 0);
    xs.forEach((dx, i) => {
      const e = trace[i + 1];
      assert.equal(e.type, 'touchmove');
      assert.equal(e.steerX, quant(Math.sign(dx) * expectedMagnitude(Math.abs(dx), R)), `evento ${i}: Intent atrasado ou filtrado`);
      assert.equal(e.steerY, 0);
    });
    const end = trace[trace.length - 1];
    assert.equal(end.type, 'touchend'); assert.equal(end.steerX, 0, 'o neutro tem de valer no próprio touchend');
  } finally { await b.close(); }
});

test('Borda: arrasto horizontal gira em relação ao rumo da prancha (horário na tela para a direita)', async () => {
  for (const params of [{ side: -1 }, { side: 1 }, { side: -1, heading: 1 }]) {
    const b = await openBench('iPhone 15 paisagem', { scheme: 'borda', static: 1, ...params });
    try {
      const { w, h } = await b.size();
      const t = b.touch;
      const side = params.side;
      const cx = w * 0.5, cy = h * 0.6;
      const at = async (dx, dy = 0) => { await t.down(1, cx, cy); await t.move(1, cx + dx, cy + dy); const s = await b.snap(); await t.up(1); return s.intent; };
      const label = JSON.stringify(params);

      for (const [headingDeg, u] of [[0, 0.5], [60, 0.8], [-45, 0.3], [150, 0.6], [-120, 0.1], [90, 1], [0, -0.3]]) {
        await b.setMock({ _heading: headingDeg * DEG, u, phase: 'face' });
        const r = await at(70), l = await at(-70);
        // horário na tela = ângulo decrescente no espaço da face quando side = +1; espelhado na direita
        const wantR = headingDeg - side * 90, wantL = headingDeg + side * 90;
        const diff = (a, bb) => Math.abs(((a - bb + 540) % 360) - 180);
        assert.ok(diff(angle(r), wantR) < 2, `${label} rumo ${headingDeg}° u ${u}: direita deu ${angle(r).toFixed(1)}°, esperado ${wantR}°`);
        assert.ok(diff(angle(l), wantL) < 2, `${label} rumo ${headingDeg}°: esquerda deu ${angle(l).toFixed(1)}°`);
        assert.equal(mag(r) > 0.99, true);
        // meia força: mesmo rumo-alvo, intensidade menor
        const half = await at(30);
        assert.ok(mag(half) > 0.1 && mag(half) < 0.6 && diff(angle(half), wantR) < 4);
        // arrasto vertical não comanda nada na água
        assert.ok(isNeutral(await at(0, -90)), `${label}: vertical deveria ser neutro`);
        assert.ok(isNeutral(await at(5, 80)));
      }

      // no ar vale o vetor de tela (giro e flip), como no Direção
      await b.setMock({ phase: 'air', _heading: 1 });
      const up = await at(0, -60), right = await at(60, 0);
      assert.ok(up.steerY > 0 && up.steerX === 0); assert.equal(Math.sign(right.steerX), side); assert.equal(right.steerY, 0);
      assert.deepEqual(b.errors, []);
    } finally { await b.close(); }
  }
});

test('Borda em laço fechado: segurar o arrasto gira sem parar; voltar ao centro mantém a linha', async () => {
  const b = await openBench('iPhone 15 paisagem', { scheme: 'borda', side: 1 });
  try {
    const { w, h } = await b.size();
    const t = b.touch;
    await b.setMock({ u: 0.5, _heading: 0, phase: 'face' });
    await t.down(1, w * 0.5, h * 0.6); await t.move(1, w * 0.5 - 80, h * 0.6);   // esquerda = anti-horário = subir (side +1)
    await b.wait(140);
    const a = (await b.snap()).mock.heading;
    await b.wait(140);
    const c = (await b.snap()).mock.heading;
    assert.ok(a > 0.1, `não começou a girar para cima (rumo ${a})`);
    assert.ok(c > a || c < -1, 'parou de girar com o dedo segurando');
    await t.move(1, w * 0.5, h * 0.6);                       // dedo de volta ao centro (o centro acompanhou até o limite)
    const center = (await b.snap()).debug.fingers[0];
    await t.move(1, center.x0, center.y0);
    assert.ok(isNeutral((await b.snap()).intent));
    await b.wait(300);                                       // a taxa de giro da bancada amortece
    await b.setMock({ phase: 'face', u: 0.4, _heading: 0.15 });
    await b.wait(60);
    const h1 = (await b.snap()).mock;
    await b.wait(220);
    const h2 = (await b.snap()).mock;
    assert.equal(h2.phase, 'face');
    assert.ok(h2.s > h1.s + 0.5, 'a bancada parou');
    assert.ok(Math.abs(h2.heading - h1.heading) < 0.02, `neutro deveria manter a linha (${h1.heading} → ${h2.heading})`);
    await t.up(1);
  } finally { await b.close(); }
});

test('Um toque: segurar sobe, soltar desce, direção automática, piso no pé da onda, linha de descanso', async () => {
  const b = await openBench('iPhone 15 retrato', { scheme: 'umtoque', static: 1 });
  try {
    const { w, h } = await b.size();
    const t = b.touch;
    const set = (patch) => b.page.evaluate((p) => window.__input.manager.updateSettings(p), patch);
    await b.setMock({ phase: 'face', u: 0.6, _heading: 0 });
    // começo da onda, ninguém tocou ainda: linha de descanso = neutro (o simulador mantém a linha)
    let s = await b.snap();
    assert.ok(isNeutral(s.intent), 'antes do primeiro toque o Um toque deve ficar na linha de descanso');
    await set({ toqueRestAfter: 10 });                      // tira o descanso do caminho nas medidas abaixo
    // no instante do toque a intensidade já é ≥ 60% (resposta no mesmo quadro) e chega a 1 segurando
    await t.down(1, w * 0.5, h * 0.7);
    s = await b.snap();
    near(angle(s.intent), 58, 1.5, 'subida:'); assert.ok(mag(s.intent) >= 0.59 && mag(s.intent) <= 1.0);
    await b.wait(260);
    s = await b.snap();
    near(mag(s.intent), 1, 0.01, 'rampa:'); assert.ok(s.intent.steerX > 0, 'a direção ao longo da onda deve ser automática (+s)');
    // arrastar o dedo não muda nada: é um botão
    const held = s.intent;
    await t.move(1, w * 0.2, h * 0.4); await t.move(1, w * 0.8, h * 0.9);
    assert.deepEqual((await b.snap()).intent, held);
    // segundo dedo = ação, sem afetar a subida
    await t.down(2, w * 0.2, h * 0.8);
    s = await b.snap();
    assert.equal(s.intent.action, true); assert.equal(s.intent.steerY, held.steerY);
    await t.up(2);
    await t.up(1);
    s = await b.snap();
    assert.ok(s.intent.steerX > 0 && s.intent.steerY < 0, 'soltar deve descer a linha');
    near(angle(s.intent), -48, 1.5, 'descida:');
    await b.wait(300);
    near(mag((await b.snap()).intent), 1, 0.01, 'a descida também ganha força com o tempo:');

    // piso: no pé da onda a descida vira linha (não empurra para o flat)
    await b.setMock({ u: 0.45 }); const mid = (await b.snap()).intent;
    await b.setMock({ u: 0.3 }); const low = (await b.snap()).intent;
    await b.setMock({ u: 0.1 }); const foot = (await b.snap()).intent;
    await b.setMock({ u: -0.3 }); const flat = (await b.snap()).intent;
    assert.ok(angle(mid) < angle(low) && angle(low) < angle(foot), 'a descida não amaciou perto do pé');
    assert.ok(foot.steerY >= 0 && flat.steerY >= 0 && foot.steerX > 0, 'no pé da onda não pode continuar descendo');
    near(mag(foot), 0.5, 0.02);

    // linha de descanso: um tempo sem toque e ele volta sozinho para o meio da face e fica neutro
    await set({ toqueRestAfter: 0.4 });
    await b.setMock({ u: 0.2 });
    await t.down(1, w * 0.5, h * 0.7); await b.wait(60); await t.up(1);
    assert.ok((await b.snap()).intent.steerY >= 0 && (await b.snap()).intent.steerX > 0, 'logo depois de soltar no pé: linha');
    await b.wait(1100);                                     // 0,4 s de espera + 0,6 s para a subida ganhar força
    s = await b.snap();
    near(angle(s.intent), 30, 2, 'subida de descanso:'); near(mag(s.intent), 0.7, 0.02);
    await b.setMock({ u: 0.46 });
    assert.ok(isNeutral((await b.snap()).intent), 'chegou à linha de descanso: neutro');
    await b.setMock({ u: 0.34 });
    assert.ok(isNeutral((await b.snap()).intent), 'oscilar um pouco abaixo da linha não religa a subida');
    await b.setMock({ u: 0.22 });
    assert.ok((await b.snap()).intent.steerY > 0, 'caiu bem abaixo da linha: sobe de novo');
    await b.setMock({ u: 0.9 });
    assert.ok(isNeutral((await b.snap()).intent), 'acima da linha de descanso não desce sozinho');
    // um toque novo tira do descanso na hora
    await t.down(1, w * 0.5, h * 0.7);
    assert.ok((await b.snap()).intent.steerY > 0.4);
    await t.up(1);
    assert.ok((await b.snap()).intent.steerY < 0, 'depois de um toque, soltar volta a descer');

    // fora da água: neutro
    await b.setMock({ phase: 'wipeout' });
    assert.ok(isNeutral((await b.snap()).intent));
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('Um toque: toque duplo e segura = cutback; no ar, segurar gira, puxar para baixo dá flip, arrastar de lado escolhe o sentido', async () => {
  const b = await openBench('iPhone 15 retrato', { scheme: 'umtoque', static: 1 });
  try {
    const { w, h } = await b.size();
    const t = b.touch;
    const x = w * 0.5, y = h * 0.7;
    const doubleHold = async () => { await t.down(1, x, y); await b.wait(40); await t.up(1); await b.wait(70); await t.down(1, x, y); await b.wait(220); };

    await b.setMock({ phase: 'face', u: 0.7, _heading: 10 * DEG });
    await doubleHold();
    let s = await b.snap();
    assert.equal(s.debug.fingers[0].mode, 'duplo');
    // gira no sentido do top turn (ângulo decrescente), 100° à frente do bico
    near(angle(s.intent), 10 - 100, 2, 'início do cutback:'); near(mag(s.intent), 1, 0.01);
    await b.setMock({ _heading: -40 * DEG }); near(angle((await b.snap()).intent), -140, 2, 'meio do cutback:');
    await b.setMock({ _heading: -150 * DEG }); near(angle((await b.snap()).intent), -168, 2, 'fim do cutback (para a espuma, levemente para baixo):');
    await b.setMock({ _heading: -175 * DEG }); near(angle((await b.snap()).intent), -168, 2, 'passou do alvo:');
    await t.up(1);
    // soltou: retoma a linha (+s, descendo)
    s = await b.snap();
    assert.ok(s.intent.steerX > 0 && s.intent.steerY < 0);

    // toque lento seguido de toque não é toque duplo
    await b.wait(400);
    await t.down(1, x, y); await b.wait(320); await t.up(1); await b.wait(60); await t.down(1, x, y);
    assert.equal((await b.snap()).debug.fingers[0].mode, '', 'toque longo armou o toque duplo');
    await t.up(1); await b.wait(400);
    // dois toques separados por mais de 300 ms também não
    await t.down(1, x, y); await b.wait(40); await t.up(1); await b.wait(380); await t.down(1, x, y);
    assert.equal((await b.snap()).debug.fingers[0].mode, '');
    await t.up(1); await b.wait(400);

    // no ar
    await b.setMock({ phase: 'air' });
    assert.ok(isNeutral((await b.snap()).intent));
    await t.down(1, x, y);
    s = await b.snap();
    assert.equal(s.intent.steerX, 1); assert.equal(s.intent.steerY, 0);
    await t.up(1);
    assert.ok(isNeutral((await b.snap()).intent), 'soltar no ar deve parar a rotação');
    // puxar o dedo para baixo = comando de flip: steerY −1 sem giro (a física pede steerY ≤ −0,7 e |steerX| < 0,5,
    // mais o segundo dedo ou o salto carregado). O puxão nascido no ar só segue depois de 0,12 s de voo.
    await b.wait(150);
    await t.down(1, x, y); await t.move(1, x + 6, y + 40);
    assert.deepEqual((await b.snap()).intent, { steerX: 0, steerY: -1, action: false });
    // arrastar para o lado escolhe o sentido do giro pela tela (a bancada abre numa direita: side −1)
    await t.move(1, x + 45, y + 6);
    assert.deepEqual((await b.snap()).intent, { steerX: -1, steerY: 0, action: false });
    await t.move(1, x - 45, y);
    assert.deepEqual((await b.snap()).intent, { steerX: 1, steerY: 0, action: false });
    await t.up(1);
    assert.ok(isNeutral((await b.snap()).intent));
    // toque duplo no ar não tem significado especial: é só um toque (giro padrão)
    await b.wait(400);
    await doubleHold();
    assert.deepEqual((await b.snap()).intent, { steerX: 1, steerY: 0, action: false });
    await t.up(1);
    assert.deepEqual(b.errors, []);
  } finally { await b.close(); }
});

test('Um toque em laço fechado: solto não afunda no flat; segurando sobe até decolar', async () => {
  const b = await openBench('iPhone 15 retrato', { scheme: 'umtoque' });
  try {
    const { w, h } = await b.size();
    const t = b.touch;
    await b.setMock({ phase: 'face', u: 0.8, _heading: 0, speed: 7.5 });
    await t.down(1, w * 0.5, h * 0.7); await b.wait(50); await t.up(1);   // um toque curto e solta: desce
    await b.wait(1300);
    let s = await b.snap();
    assert.equal(s.mock.phase, 'face');
    assert.ok(s.mock.u < 0.5 && s.mock.u > -0.2, `solto, o surfista deveria descer e se acomodar no terço de baixo (u = ${s.mock.u.toFixed(2)})`);
    assert.ok(Math.cos(s.mock.heading) > 0.8, 'deveria seguir descendo a linha');
    const s0 = s.mock.s;
    await t.down(1, w * 0.5, h * 0.7);
    let flew = false, top = s.mock.u;
    for (let i = 0; i < 30 && !flew; i++) { await b.wait(60); s = await b.snap(); top = Math.max(top, s.mock.u); flew = s.mock.phase === 'air'; }
    assert.ok(flew, `segurar deveria levar ao lábio e decolar (u máximo ${top.toFixed(2)})`);
    assert.ok(s.mock.s > s0, 'andou para trás');
    // o dedo segurado através da decolagem não vira giro
    assert.ok(isNeutral(s.intent), 'o toque que levou ao lábio não pode virar rotação no ar');
    assert.equal(s.debug.fingers[0].stale, true);
    // ...mas esse mesmo dedo, puxado para baixo logo depois de decolar, dá o comando de flip (que segue para a
    // física passados 0,12 s de voo: antes disso ela o recusaria pelo voo inteiro)
    await t.move(1, w * 0.5, h * 0.7 + 40);
    await b.wait(150);
    s = await b.snap();
    assert.equal(s.mock.phase, 'air', 'o voo da bancada acabou antes da leitura: o teste não verificou o puxão');
    assert.deepEqual(s.intent, { steerX: 0, steerY: -1, action: false });
    await t.up(1);
    await t.down(1, w * 0.5, h * 0.7);                     // tocar de novo no ar: aí sim gira
    s = await b.snap();
    if (s.mock.phase === 'air') assert.equal(s.intent.steerX, 1);
    await t.up(1);
  } finally { await b.close(); }
});

test('Decolagem e pouso recentram o gesto (airRecenter) — e dá para desligar', async () => {
  for (const scheme of ['direcao', 'borda']) {
    const b = await openBench('iPhone 15 paisagem', { scheme, static: 1, side: 1 });
    try {
      const { w, h } = await b.size();
      const t = b.touch;
      const cx = w * 0.5, cy = h * 0.6;
      await b.setMock({ phase: 'face', _heading: 0.9, u: 0.9 });
      await t.down(1, cx, cy); await t.move(1, cx + (scheme === 'borda' ? -60 : 10), cy - 60);
      let s = await b.snap();
      assert.ok(s.intent.steerY > 0, 'subindo para o lábio');
      await b.setMock({ phase: 'air' });
      s = await b.snap();
      assert.equal(s.intent.steerX, 0); assert.equal(s.intent.steerY, 0, 'o comando de subir virou flip na decolagem');
      await t.move(1, cx + (scheme === 'borda' ? -60 : 10) + 55, cy - 60);    // gesto novo, já no ar: giro
      s = await b.snap();
      assert.ok(s.intent.steerX > 0.5 && s.intent.steerY === 0, 'giro no ar');
      await b.setMock({ phase: 'face' });
      s = await b.snap();
      assert.equal(s.intent.steerX, 0); assert.equal(s.intent.steerY, 0, 'o giro do ar virou curva no pouso');
      await t.up(1);
      checkIntent(assert, (await b.snap()).intent);
    } finally { await b.close(); }
  }
  const b = await openBench('iPhone 15 paisagem', { scheme: 'direcao', static: 1, recenter: 0 });
  try {
    const { w, h } = await b.size();
    await b.touch.down(1, w * 0.5, h * 0.6); await b.touch.move(1, w * 0.5, h * 0.6 - 60);
    const before = (await b.snap()).intent;
    await b.setMock({ phase: 'air' });
    assert.deepEqual((await b.snap()).intent, before, 'com airRecenter desligado o vetor deve atravessar a decolagem');
    await b.touch.up(1);
  } finally { await b.close(); }
});

test('Retorno visual: camada própria com pointer-events none, acompanha o dedo e pode ser desligada', async () => {
  const b = await openBench('iPhone 15 retrato', { scheme: 'direcao', static: 1 });
  try {
    const { w, h } = await b.size();
    const info = () => b.page.evaluate(() => {
      const layer = document.querySelector('[data-input-feedback]');
      const cs = getComputedStyle(layer);
      const kids = [...layer.children].map((k) => ({ opacity: k.style.opacity, transform: k.style.transform }));
      return { pe: cs.pointerEvents, display: cs.display, position: cs.position, kids };
    });
    let i = await info();
    assert.equal(i.pe, 'none'); assert.equal(i.position, 'fixed');
    assert.ok(i.kids.every((k) => k.opacity === '' || k.opacity === '0'), 'visível sem toque');
    await b.touch.down(1, w * 0.5, h * 0.6); await b.touch.move(1, w * 0.5 + 30, h * 0.6);
    await b.touch.down(2, w * 0.2, h * 0.8);
    i = await info();
    assert.equal(i.kids[0].opacity, '1'); assert.ok(i.kids[0].transform.includes(`${w * 0.5}px`), 'anel fora do centro flutuante');
    assert.equal(i.kids[1].opacity, '1'); assert.ok(i.kids[1].transform.includes(`${w * 0.5 + 30}px`), 'ponto fora do dedo');
    assert.equal(i.kids[2].opacity, '1');
    // a camada não intercepta o toque: o alvo no ponto do dedo continua sendo a superfície
    assert.equal(await b.page.evaluate(([x, y]) => document.elementFromPoint(x, y).id, [w * 0.5 + 30, h * 0.6]), 'surface');
    await b.page.evaluate(() => window.__input.manager.updateSettings({ feedback: false }));
    assert.equal((await info()).display, 'none');
    await b.touch.upAll();
    await b.page.evaluate(() => window.__input.manager.updateSettings({ feedback: true }));
    i = await info();
    assert.equal(i.display, 'block'); assert.ok(i.kids.every((k) => k.opacity === '0'));
  } finally { await b.close(); }
});
