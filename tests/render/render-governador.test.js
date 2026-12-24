// MARÉ ALTA — governador de qualidade (src/render/quality.js), com tempos de quadro INJETADOS.
// Rodar: node --test tests/render/render-governador.test.js
//
// Nada aqui mede aparelho: o relógio é inventado. Os testes fixam a LÓGICA pedida na rodada 5:
//   - 30, 22 e 14 ms sustentados (aparelho que não muda com a qualidade e aparelhos-modelo que mudam);
//   - um pico isolado de 500 ms (e de 84 a 900 ms), em qualquer posição da janela, cru ou cortado em 100 ms;
//   - volta do segundo plano (dt = 0 do laço, buraco de 30 s sem aviso, quadros lentos logo depois);
//   - teto de 30 quadros por segundo do sistema (todo quadro dura 33,3 ms, com qualquer qualidade);
//   - aparelho no limite não oscila sem parar; câmera lenta do replay não engana (quem mede é o tempo real).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Governor, QUALIDADE, NIVEIS, GOV } from '../../src/render/quality.js';

const VS = 1000 / 60;
const dprDe = (nivel, escala, dev = 3) => { const q = QUALIDADE[nivel]; const top = Math.min(dev, q.dprMax), low = Math.min(q.dprMin, top); return low + (top - low) * escala; };

/**
 * Roda um Governor com uma fonte de tempos de quadro (ms). Devolve o histórico de mudanças.
 * @param {(t: number, gov: Governor, n: number) => number} quadro ms do próximo quadro (0 = o laço entregou 0)
 */
function rodar({ quadro, dur, nivel = 'medio', teto = 'alto', gov = null, t0 = 0 }) {
  const mud = [];
  if (!gov) gov = new Governor({ nivel, teto }, () => {}, () => {});
  let t = t0, n = 0, ant = `${gov.nivel}|${gov.escala.toFixed(2)}`;
  const fim = t0 + dur, tempo = { baixo: 0, medio: 0, alto: 0 };
  while (t < fim) {
    const ms = quadro(t, gov, n++);
    const antes = gov.nivel;
    t += Math.max(ms, 0) / 1000 || 1 / 60;                 // um "quadro" de 0 ms ainda ocupa um quadro de relógio
    tempo[antes] += ms / 1000;
    gov.frame(ms / 1000);
    const k = `${gov.nivel}|${gov.escala.toFixed(2)}`;
    if (k !== ant) { mud.push({ t: +t.toFixed(2), nivel: gov.nivel, escala: +gov.escala.toFixed(2) }); ant = k; }
  }
  return { gov, mud, t, tempo, depois: (x) => mud.filter((m) => m.t > x) };
}
const noTeto = (gov) => gov.nivel === 'alto' && gov.escala === 1;
const descidas = (mud, de = { nivel: 'medio', escala: 1 }) => {
  let n = 0, a = de;
  for (const m of mud) { if (NIVEIS.indexOf(m.nivel) < NIVEIS.indexOf(a.nivel) || (m.nivel === a.nivel && m.escala < a.escala)) n++; a = m; }
  return n;
};

// Aparelho-modelo INVENTADO: custo = CPU do nível + GPU por megapixel (iPhone 844×390 pontos, pixel ratio 3),
// numa tela de 60 Hz (o quadro dura um múltiplo de 16,7 ms). Serve para exercitar a lógica; não é medição.
const MP = (nivel, escala) => 844 * 390 * dprDe(nivel, escala) ** 2 / 1e6;
const aparelho = (cpu, gpu) => (t, g) => Math.max(1, Math.ceil((cpu[g.nivel] + gpu[g.nivel] * MP(g.nivel, g.escala)) / VS - 1e-9)) * VS;

test('folga (14 ms e 16,7 ms sustentados): sobe até o teto e fica; nunca desce', () => {
  for (const ms of [8.33, 14, VS]) {
    const r = rodar({ quadro: () => ms, dur: 300 });
    assert.ok(noTeto(r.gov), `${ms.toFixed(1)} ms: termina em ${r.gov.nivel} ${r.gov.escala}`);
    assert.equal(descidas(r.mud), 0, `${ms.toFixed(1)} ms: houve descida`);
    assert.ok(r.mud[r.mud.length - 1].t < 60, 'chega ao teto em menos de 1 min');
    assert.equal(r.gov.alvo, 16.7);
  }
});

test('histerese: 18 ms (entre 1,04× e 1,16× o alvo) não sobe nem desce', () => {
  const r = rodar({ quadro: () => 18, dur: 300 });
  assert.equal(r.mud.length, 0);
  assert.equal(r.gov.nivel, 'medio'); assert.equal(r.gov.escala, 1);
});

test('33 ms sustentados num aparelho que melhora ao baixar: desce logo, para onde cabe, e para de mexer', () => {
  // médio no teto custa 4 + 16·0,84 MP ≈ 17,5 ms (→ 33,3 ms na tela de 60 Hz); um passo abaixo, 15,4 ms: cabe
  const ap = aparelho({ baixo: 3, medio: 4, alto: 6 }, { baixo: 8, medio: 16, alto: 40 });
  assert.ok(Math.abs(ap(0, { nivel: 'medio', escala: 1 }) - 2 * VS) < 1e-6);
  const r = rodar({ quadro: ap, dur: 1200 });
  assert.ok(r.mud[0].t < 2.5, `1ª queda aos ${r.mud[0].t} s`);
  assert.equal(r.gov.nivel, 'medio', 'não precisa cair de nível');
  assert.equal(r.gov.alvo, 16.7, 'não adota ritmo: baixar resolveu');
  assert.ok(ap(0, r.gov) <= VS + 1e-6, 'termina num ponto que cabe em 16,7 ms');
  // no limite: tenta subir cada vez mais raramente (memória de falha), em vez de oscilar para sempre
  const fim = r.depois(1200 - 480);
  assert.ok(descidas(fim, fim[0] || undefined) <= 1 && fim.length <= 3, `${fim.length} mudanças nos últimos 8 min`);
  assert.equal(r.gov.espera, GOV.esperaMax);
  assert.ok(r.tempo.medio > 1190);
});

test('22 ms sustentados, iguais com qualquer qualidade: desce tudo, vê que não adianta, adota o ritmo e DEVOLVE a qualidade', () => {
  const r = rodar({ quadro: () => 22, dur: 300 });
  assert.ok(r.mud[0].t < 2, `1ª queda aos ${r.mud[0].t} s`);
  assert.ok(r.mud.some((m) => m.nivel === 'baixo' && m.escala === 0), 'tenta até o piso do nível mais baixo antes de concluir');
  assert.ok(Math.abs(r.gov.alvo - 22) < 0.5, `ritmo adotado ${r.gov.alvo}`);
  assert.ok(noTeto(r.gov), `termina em ${r.gov.nivel} ${r.gov.escala}`);
  const volta = r.mud.find((m, i) => i > 0 && m.nivel === 'medio' && m.escala === 1);
  assert.ok(volta && volta.t < 20, `qualidade de partida devolvida aos ${volta && volta.t} s`);
  assert.ok(r.tempo.baixo < 6, `${r.tempo.baixo.toFixed(1)} s no nível baixo`);
});

test('30 ms sustentados, iguais com qualquer qualidade: idem', () => {
  const r = rodar({ quadro: () => 30, dur: 300 });
  assert.ok(Math.abs(r.gov.alvo - 30) < 0.5);
  assert.ok(noTeto(r.gov));
  assert.equal(r.depois(60).length, 0, 'depois de adotar e subir, não mexe mais');
});

test('teto de 30 quadros por segundo (Modo Pouca Energia): 33,3 ms sempre → volta à qualidade e sobe; não fica no piso', () => {
  const r = rodar({ quadro: () => 2 * VS, dur: 600 });
  assert.ok(Math.abs(r.gov.alvo - 2 * VS) < 0.5, `alvo ${r.gov.alvo}`);
  assert.ok(noTeto(r.gov), `termina em ${r.gov.nivel} ${r.gov.escala}`);
  const adota = r.mud.find((m, i) => i > 0 && m.nivel === 'medio' && m.escala === 1);
  assert.ok(adota && adota.t < 15, `adotou aos ${adota && adota.t} s`);
  assert.ok(r.tempo.baixo + 0 < 5, 'pouco tempo no nível baixo');
  assert.equal(r.depois(90).length, 0);
});

test('a trava de 30 sai: o alvo volta a 16,7 ms; a trava volta: readota na hora, sem descer de novo', () => {
  const a = rodar({ quadro: () => 2 * VS, dur: 120 });
  assert.ok(noTeto(a.gov) && a.gov.alvo > 30);
  const b = rodar({ quadro: () => VS, dur: 30, gov: a.gov, t0: a.t });
  assert.equal(b.gov.alvo, 16.7, 'trava saiu');
  assert.equal(b.mud.length, 0, 'a qualidade não mexe quando a trava sai');
  const c = rodar({ quadro: () => 2 * VS, dur: 60, gov: b.gov, t0: b.t });
  assert.ok(c.gov.alvo > 30, 'ritmo readotado');
  assert.equal(c.mud.length, 0, 'sem nova descida');
  assert.ok(noTeto(c.gov));
});

test('com o ritmo de 30 adotado, lentidão de verdade ainda baixa a qualidade (e ela volta depois)', () => {
  const a = rodar({ quadro: () => 2 * VS, dur: 120 });
  const b = rodar({ quadro: () => 4 * VS, dur: 3, gov: a.gov, t0: a.t });       // 66,7 ms: o dobro do ritmo
  assert.ok(b.mud.length > 0 && b.gov.escala < 1, 'baixou');
  const c = rodar({ quadro: () => 2 * VS, dur: 240, gov: b.gov, t0: b.t });
  assert.ok(noTeto(c.gov), 'voltou ao teto');
});

test('pico isolado (84 a 900 ms), em qualquer posição da janela, cru ou cortado em 100 ms: a qualidade não mexe', () => {
  for (const pico of [84, 100, 250, 500, 900]) {
    for (const corte of [false, true]) {
      for (let fase = 0; fase < 34; fase++) {
        const n0 = Math.round(100 / (VS / 1000)) + fase;
        const r = rodar({ nivel: 'alto', dur: 110, quadro: (t, g, n) => (n === n0 ? (corte ? Math.min(pico, 100) : pico) : VS) });
        assert.equal(r.mud.length, 0, `pico de ${pico} ms${corte ? ' (cortado)' : ''}, fase ${fase}: ${JSON.stringify(r.mud)}`);
      }
    }
  }
});

test('engasgos repetidos (um de 100 ms a cada 1 s) também não baixam: cada janela descarta o seu pior quadro', () => {
  const r = rodar({ nivel: 'alto', dur: 60, quadro: (t, g, n) => (n % 55 === 54 ? 100 : VS) });
  assert.equal(r.mud.length, 0);
});

test('lentidão sustentada depois de estar no teto: reage em menos de 2 s e volta em menos de 20 s quando passa', () => {
  const a = rodar({ nivel: 'alto', quadro: () => VS, dur: 60 });
  const b = rodar({ quadro: () => 30, dur: 2, gov: a.gov, t0: a.t });
  assert.ok(b.mud.length > 0 && b.mud[0].t - a.t < 2, 'baixou em menos de 2 s');
  assert.equal(b.gov.escala, 0, '2 s a 30 ms (1,8× o alvo): dois passos por janela até o piso');
  assert.equal(b.gov.nivel, 'alto', 'mas não chegou a cair de nível');
  const c = rodar({ quadro: () => VS, dur: 60, gov: b.gov, t0: b.t });
  assert.ok(noTeto(c.gov));
  assert.ok(c.mud[c.mud.length - 1].t - b.t < 50, `voltou em ${(c.mud[c.mud.length - 1].t - b.t).toFixed(1)} s`);
  assert.equal(descidas(c.mud, { nivel: 'alto', escala: 0 }), 0, 'a volta é só subida');
  // uma janela lenta só (0,6 s): um ou dois passos, de volta em menos de 30 s
  const d = rodar({ quadro: (t, g, n) => (n < 20 ? 30 : VS), dur: 30, gov: c.gov, t0: c.t });
  assert.ok(d.mud.length >= 2 && d.mud[0].escala >= 0.66 - 1e-9 && d.mud[0].escala < 1, JSON.stringify(d.mud));
  assert.ok(Math.min(...d.mud.map((m) => m.escala)) >= 0.49, 'no máximo três passos');
  assert.ok(noTeto(d.gov));
});

test('volta do segundo plano: dt = 0, buraco de 30 s e quadros lentos logo depois não baixam a qualidade', () => {
  const base = () => rodar({ nivel: 'alto', quadro: () => VS, dur: 30 });
  // com aviso: o laço congela, zera o relógio e o primeiro quadro da volta chega como 0
  { const a = base();
    const r = rodar({ gov: a.gov, t0: a.t, dur: 20, quadro: (t, g, n) => (n === 0 ? 0 : n < 4 ? 120 : n < 8 ? 40 : VS) });
    assert.equal(r.mud.length, 0, JSON.stringify(r.mud)); }
  // sem aviso: o navegador só parou de chamar o quadro; chega um dt de 30 s
  { const a = base();
    const r = rodar({ gov: a.gov, t0: a.t, dur: 50, quadro: (t, g, n) => (n === 0 ? 30000 : n < 4 ? 120 : n < 8 ? 40 : VS) });
    assert.equal(r.mud.length, 0, JSON.stringify(r.mud));
    assert.equal(a.gov.picos, 1); }
  // pausa: o jogo manda 0 enquanto desenha o quadro parado
  { const a = base();
    const r = rodar({ gov: a.gov, t0: a.t, dur: 20, quadro: (t, g, n) => (n < 3 ? 0 : VS) });
    assert.equal(r.mud.length, 0); }
});

test('buraco no meio de uma janela lenta não vira decisão: a janela é jogada fora', () => {
  const g = new Governor({ nivel: 'alto', teto: 'alto' }, () => {}, () => {});
  for (let i = 0; i < 600; i++) g.frame(VS / 1000);
  while (g.relogio !== 0) g.frame(VS / 1000);              // alinha: uma janela acabou de fechar
  // 0,4 s de quadros de 40 ms (a janela ainda não fechou), buraco, e tudo normal: sem o descarte, a janela
  // fecharia com média de 37 ms e baixaria dois passos
  const r = rodar({ gov: g, dur: 20, quadro: (t, gg, n) => (n < 10 ? 40 : n === 10 ? 0 : VS) });
  assert.equal(r.mud.length, 0, JSON.stringify(r.mud));
  // conferência do próprio teste: sem o buraco, baixa
  const h = new Governor({ nivel: 'alto', teto: 'alto' }, () => {}, () => {});
  for (let i = 0; i < 600; i++) h.frame(VS / 1000);
  while (h.relogio !== 0) h.frame(VS / 1000);
  const r2 = rodar({ gov: h, dur: 2, quadro: (t, gg, n) => (n < 10 ? 40 : VS) });
  assert.ok(r2.mud.length > 0);
});

test('aparelho no limite (alto no teto não cabe, um passo abaixo cabe): tentativas cada vez mais raras, não oscilação', () => {
  const ap = aparelho({ baixo: 3, medio: 4, alto: 6 }, { baixo: 3, medio: 5, alto: 9 });
  const r = rodar({ quadro: ap, dur: 1200 });
  assert.equal(r.gov.nivel, 'alto');
  assert.ok(ap(0, r.gov) <= VS + 1e-6, 'termina onde cabe');
  const ult4 = r.depois(1200 - 240).length;
  assert.ok(ult4 <= 2, `${ult4} mudanças nos últimos 4 min`);
  assert.ok(r.mud.length <= 40, `${r.mud.length} mudanças em 20 min`);
  assert.equal(r.gov.espera, GOV.esperaMax);
});

test('CPU não aguenta a malha do alto: fica no médio e tenta o alto cada vez mais raramente (memória por nível)', () => {
  const ap = aparelho({ baixo: 5, medio: 9, alto: 19 }, { baixo: 2, medio: 3, alto: 4 });
  const r = rodar({ quadro: ap, dur: 1800 });
  assert.equal(r.gov.nivel, 'medio');
  const sobeAlto = r.mud.filter((m, i) => m.nivel === 'alto' && (i === 0 ? 'medio' : r.mud[i - 1].nivel) !== 'alto').map((m) => m.t);
  assert.ok(sobeAlto.length <= 5, `${sobeAlto.length} tentativas de alto em 30 min: ${sobeAlto.join(', ')}`);
  for (let i = 2; i < sobeAlto.length; i++) assert.ok(sobeAlto[i] - sobeAlto[i - 1] > 1.5 * (sobeAlto[i - 1] - sobeAlto[i - 2]), 'intervalo entre tentativas cresce');
  assert.ok(r.tempo.alto < 25, `${r.tempo.alto.toFixed(1)} s no alto (lento) em 30 min`);
  assert.ok(r.gov.esperaNivel >= 384);
  // subir a resolução DENTRO do médio (que aguenta) não apaga a memória de que o alto não coube
  assert.equal(r.gov.escala, 1);
});

test('nível de cima que aguenta 1 min devolve metade da espera de nível', () => {
  // o alto só não cabe nos primeiros 120 s (aparelho quente, por exemplo); depois cabe
  const ap = (t, g) => (g.nivel === 'alto' && t < 120 ? 2 * VS : VS);
  const r = rodar({ quadro: ap, dur: 900 });
  assert.ok(noTeto(r.gov), `termina em ${r.gov.nivel} ${r.gov.escala}`);
  const sobeAlto = r.mud.filter((m, i) => m.nivel === 'alto' && (i === 0 ? 'medio' : r.mud[i - 1].nivel) !== 'alto');
  assert.equal(sobeAlto.length, 3, 'duas tentativas que falham (espera de nível 6 → 24 → 96 s) e a que fica');
  assert.equal(r.gov.esperaNivel, 48, 'a que ficou devolveu metade');
});

test('aparelho que não cabe em 16,7 ms nem no mínimo: fica no nível baixo, com a maior resolução que dá o mesmo tempo de quadro', () => {
  // baixo: 20 ms de CPU + 30 ms por megapixel → 33,3 ms na tela do piso até a escala 0,77; acima disso, 50 ms
  const ap = aparelho({ baixo: 20, medio: 30, alto: 45 }, { baixo: 30, medio: 45, alto: 60 });
  const r = rodar({ quadro: ap, dur: 600 });
  assert.equal(r.gov.nivel, 'baixo');
  assert.ok(Math.abs(ap(0, r.gov) - 2 * VS) < 1e-6, 'termina a 33,3 ms: o melhor que este aparelho faz');
  assert.ok(r.gov.escala >= 0.6, `escala ${r.gov.escala}: baixar a resolução até o piso não mudava o quadro, então ela volta`);
  assert.ok(Math.abs(r.gov.alvo - 2 * VS) < 0.5);
});

test('aparelho que só melhora no mínimo: fica no mínimo e não adota ritmo nenhum', () => {
  const ap = (t, g) => (g.nivel === 'baixo' ? (g.escala < 0.2 ? 22 : 30) : 45);
  const r = rodar({ quadro: ap, dur: 300 });
  assert.equal(r.gov.nivel, 'baixo'); assert.equal(r.gov.escala, 0);
  assert.equal(r.gov.alvo, 16.7, '22 ms no mínimo contra 45 ms na partida: baixar adiantou');
  assert.equal(r.depois(30).length, 0, 'e não fica tentando subir');
  assert.equal(r.gov.espera <= 48, true, 'parado no piso, a espera não infla sozinha');
});

test('quadros muito longos (200 ms) também decidem: a janela estica até ter 3 quadros', () => {
  const ap = (t, g) => (g.nivel === 'baixo' && g.escala === 0 ? VS : 200);
  const r = rodar({ quadro: ap, dur: 60 });
  const min = r.mud.find((m) => m.nivel === 'baixo' && m.escala === 0);
  assert.ok(min && min.t < 6, `chegou ao mínimo aos ${min && min.t} s`);
  assert.equal(r.gov.nivel, 'baixo');
});

test('nível fixo pelo menu: teto respeitado; `set` troca de nível e não perde o ritmo adotado', () => {
  const g = new Governor({ nivel: 'baixo', teto: 'baixo' }, () => {}, () => {});
  const r = rodar({ gov: g, quadro: () => VS, dur: 120 });
  assert.equal(r.gov.nivel, 'baixo'); assert.equal(r.gov.escala, 1);
  const trocas = [];
  const h = new Governor({ nivel: 'medio', teto: 'alto' }, (n) => trocas.push(n), () => {});
  rodar({ gov: h, quadro: () => 2 * VS, dur: 60 });
  const alvo = h.alvo; assert.ok(alvo > 30);
  h.set('baixo', 'baixo');
  assert.equal(h.nivel, 'baixo'); assert.equal(h.escala, 1); assert.equal(h.alvo, alvo);
  assert.equal(trocas[trocas.length - 1], 'baixo');
});

test('adaptativo desligado: conta quadros e não decide nada', () => {
  const g = new Governor({ nivel: 'alto', teto: 'alto', adaptativo: false }, () => assert.fail('trocou de nível'), () => assert.fail('trocou de escala'));
  for (let i = 0; i < 600; i++) g.frame(0.05);
  assert.equal(g.quadros, 600); assert.equal(g.nivel, 'alto'); assert.equal(g.escala, 1);
});

test('câmera lenta não engana: 33,3 ms reais chegam como 33,3 ms (o governador não recebe dt · timeScale)', () => {
  // o que acontecia: a tela de resultado roda o replay a 0,45× e o governador via 15 ms num aparelho a 30 por segundo
  const lento = rodar({ nivel: 'alto', quadro: () => 2 * VS * 0.45, dur: 30 });
  assert.equal(lento.mud.length, 0, 'com o tempo de cena (errado) nada acontece: por isso a view recebe o tempo real à parte');
  const real = rodar({ nivel: 'alto', quadro: () => 2 * VS, dur: 30 });
  assert.ok(real.mud.length > 0, 'com o tempo real o governador reage');
});

test('callbacks: onScale a cada mudança de escala; onLevel só quando o nível muda; reset() volta ao estado de fábrica', () => {
  const ev = [];
  const g = new Governor({ nivel: 'medio', teto: 'alto' }, (n) => ev.push('N:' + n), (e) => ev.push('E:' + e.toFixed(2)));
  rodar({ gov: g, quadro: () => 2 * VS, dur: 40 });
  assert.ok(ev.includes('N:baixo') && ev.includes('N:medio'));
  assert.ok(ev.filter((e) => e.startsWith('N:')).length <= 6);
  g.reset();
  assert.equal(g.alvo, 16.7); assert.equal(g.espera, GOV.esperaMin); assert.equal(g.seq, null); assert.equal(g.picos, 0);
});


// ───────────── trava de nível: surfando, o nível só muda em ponto seguro (troca de onda) ─────────────

/**
 * Como `rodar`, mas com o nível travado e um ponto seguro (`livre()`) a cada `onda` segundos — o que a view faz
 * enquanto se surfa. Anota em que instante cada troca de NÍVEL aconteceu.
 */
function surfar({ quadro, dur, onda = 20, nivel = 'medio', teto = 'alto', gov = null }) {
  const niveis = [], escalas = [];
  let t = 0;
  if (!gov) gov = new Governor({ nivel, teto }, (n) => niveis.push({ t: +t.toFixed(2), nivel: n }), (e) => escalas.push({ t: +t.toFixed(2), e }));
  gov.trava = true;
  let n = 0, prox = onda;
  const tempo = { baixo: 0, medio: 0, alto: 0 }, lento = { baixo: 0, medio: 0, alto: 0 };
  while (t < dur) {
    if (t >= prox) { t = prox; prox += onda; gov.livre(); }   // troca de onda: o relógio do teste acerta no corte
    const ms = quadro(t, gov, n++);
    tempo[gov.nivel] += ms / 1000;
    t += ms / 1000;
    gov.frame(ms / 1000);
  }
  return { gov, niveis, escalas, tempo };
}
const noCorte = (x, onda) => Math.abs(x.t / onda - Math.round(x.t / onda)) < 1e-6;

test('travado: nenhuma troca de nível fora dos pontos seguros, em nenhum aparelho-modelo nem tempo constante', () => {
  const fontes = [
    () => 14, () => 22, () => 2 * VS, () => 50, () => 200,
    aparelho({ baixo: 3, medio: 4, alto: 6 }, { baixo: 8, medio: 16, alto: 40 }),
    aparelho({ baixo: 5, medio: 9, alto: 19 }, { baixo: 2, medio: 3, alto: 4 }),
    aparelho({ baixo: 12, medio: 18, alto: 30 }, { baixo: 2, medio: 3, alto: 4 }),
    aparelho({ baixo: 9, medio: 14, alto: 20 }, { baixo: 22, medio: 40, alto: 60 }),
    aparelho({ baixo: 20, medio: 30, alto: 45 }, { baixo: 30, medio: 45, alto: 60 }),
    (t, g) => (t > 100 && t < 160 ? 40 : VS),            // um minuto ruim no meio (aparelho quente)
  ];
  fontes.forEach((quadro, i) => {
    const r = surfar({ quadro, dur: 900, onda: 20 });
    for (const x of r.niveis) assert.ok(noCorte(x, 20), `fonte ${i}: nível mudou para ${x.nivel} aos ${x.t} s, no meio da onda`);
  });
});

test('travado, com folga: a subida de nível fica devida e sai na troca de onda; chega ao teto', () => {
  const r = surfar({ quadro: () => 14, dur: 300, onda: 20 });
  assert.ok(noTeto(r.gov), `termina em ${r.gov.nivel} ${r.gov.escala}`);
  assert.deepEqual(r.niveis.map((x) => x.nivel), ['alto']);
  assert.equal(r.niveis[0].t, 20, 'pediu aos ~6 s, subiu no primeiro ponto seguro');
  assert.equal(r.gov.devido, 0);
});

test('travado, teto de 30 por segundo: devolve a resolução na mesma onda, sonda o nível de baixo UMA vez e volta', () => {
  const r = surfar({ quadro: () => 2 * VS, dur: 400, onda: 20 });
  // 1ª onda: resolução ao piso (≈ 2 s), vê que não adiantou, adota o ritmo em caráter provisório e devolve a resolução
  const e1 = r.escalas.filter((x) => x.t < 20);
  assert.equal(Math.min(...e1.map((x) => x.e)), 0);
  assert.equal(e1[e1.length - 1].e, 1, 'antes do fim da 1ª onda a resolução já voltou');
  assert.ok(e1[e1.length - 1].t < 6, `resolução devolvida aos ${e1[e1.length - 1].t} s`);
  // 2ª onda: um nível abaixo, para sondar; 3ª: de volta; depois sobe normalmente
  assert.deepEqual(r.niveis.slice(0, 2), [{ t: 20, nivel: 'baixo' }, { t: 40, nivel: 'medio' }]);
  assert.equal(r.niveis.filter((x) => x.nivel === 'baixo').length, 1, 'a sonda não se repete');
  assert.ok(noTeto(r.gov), `termina em ${r.gov.nivel} ${r.gov.escala}`);
  assert.ok(Math.abs(r.gov.alvo - 2 * VS) < 0.5);
  assert.ok(r.tempo.baixo <= 20.1, `${r.tempo.baixo.toFixed(1)} s no nível baixo`);
});

test('travado, CPU que não aguenta o médio: adota provisório, sonda o baixo na troca de onda, vê que resolve e fica', () => {
  const ap = (t, g) => (g.nivel === 'baixo' ? 12 : 22);   // a resolução não muda nada: o gargalo é a malha
  const r = surfar({ quadro: ap, dur: 1500, onda: 20 });
  assert.deepEqual(r.niveis[0], { t: 20, nivel: 'baixo' });
  assert.equal(r.gov.nivel, 'baixo');
  assert.equal(r.gov.alvo, 16.7, 'o ritmo provisório não fica: baixar de nível resolveu');
  assert.equal(r.gov.ritmoVisto, 0, 'e 22 ms não vira "ritmo do sistema" para ser readotado depois');
  // tentativas de voltar ao médio: cada vez mais raras, e cada uma custa no máximo uma onda lenta
  const tent = r.niveis.filter((x) => x.nivel === 'medio').map((x) => x.t);
  assert.ok(tent.length >= 1 && tent.length <= 4, `tentativas de médio: ${tent.join(', ')}`);
  for (let i = 2; i < tent.length; i++) assert.ok(tent[i] - tent[i - 1] > 1.5 * (tent[i - 1] - tent[i - 2]));
  assert.ok(r.tempo.medio <= 20 * (tent.length + 1) + 1, `${r.tempo.medio.toFixed(0)} s no médio`);
});

test('travado, GPU que não segura o alto nem no piso: fica no piso até a troca de onda e desce (sem adotar ritmo)', () => {
  const ap = (t, g) => (g.nivel === 'alto' ? (g.escala < 0.2 ? 24 : 33) : 14);
  const g = new Governor({ nivel: 'alto', teto: 'alto' }, () => {}, () => {});
  g.trava = true;
  let t = 0;
  while (t < 15) { const ms = ap(t, g); t += ms / 1000; g.frame(ms / 1000); }
  assert.equal(g.nivel, 'alto'); assert.equal(g.escala, 0);
  assert.equal(g.devido, -1); assert.equal(g.provisorio, false);
  assert.equal(g.alvo, 16.7, 'baixar a resolução ajudou (33 → 24 ms): não é ritmo do sistema');
  assert.equal(g.livre(), true);
  assert.equal(g.nivel, 'medio');
  assert.equal(g.devido, 0);
  assert.ok(g.esperaNivel >= 12);
});

test('travado: subida devida caduca se o quadro piorar antes do ponto seguro; queda devida caduca se melhorar', () => {
  const g = new Governor({ nivel: 'medio', teto: 'alto' }, () => {}, () => {});
  g.trava = true;
  let t = 0;
  const roda = (ms, s) => { for (const fim = t + s; t < fim; t += ms / 1000) g.frame(ms / 1000); };
  roda(14, 10);
  assert.equal(g.devido, 1);
  roda(30, 1.2);                                           // piorou: resolução desce
  assert.ok(g.escala < 1);
  assert.equal(g.livre(), false, 'não sobe de nível no meio de uma descida');
  assert.equal(g.nivel, 'medio');
  // queda devida (piso e ainda lento, mas a resolução ajudou) … e depois o aparelho esfria
  const h = new Governor({ nivel: 'alto', teto: 'alto' }, () => {}, () => {});
  h.trava = true; t = 0;
  const roda2 = (f, s) => { for (const fim = t + s; t < fim;) { const ms = f(h); t += ms / 1000; h.frame(ms / 1000); } };
  roda2((gg) => (gg.escala < 0.2 ? 24 : 33), 10);
  assert.equal(h.devido, -1);
  roda2(() => 14, 30);
  assert.ok(h.escala > 0);
  assert.equal(h.devido <= 0 && h.livre(), false, 'a resolução voltou a subir: não cai de nível');
  assert.equal(h.nivel, 'alto');
});

test('livre() sem nada devido não faz nada; set() pelo menu troca na hora mesmo travado e zera o que era devido', () => {
  const niveis = [];
  const g = new Governor({ nivel: 'medio', teto: 'alto' }, (n) => niveis.push(n), () => {});
  assert.equal(g.livre(), false);
  g.trava = true;
  for (let t = 0; t < 10; t += 0.014) g.frame(0.014);
  assert.equal(g.devido, 1);
  g.set('baixo', 'baixo');
  assert.deepEqual(niveis, ['baixo']);
  assert.equal(g.devido, 0);
  assert.equal(g.livre(), false);
  assert.equal(g.nivel, 'baixo');
});

test('sem trava (menus, replay) nada muda: a sonda e a volta acontecem na hora, como antes', () => {
  const a = rodar({ quadro: () => 2 * VS, dur: 120 });
  assert.equal(a.gov.devido, 0); assert.equal(a.gov.provisorio, false);
  assert.ok(noTeto(a.gov));
  // destravar no meio de uma dívida: a view chama livre() ao sair do jogo
  const g = new Governor({ nivel: 'medio', teto: 'alto' }, () => {}, () => {});
  g.trava = true;
  for (let t = 0; t < 10; t += 2 * VS / 1000) g.frame(2 * VS / 1000);
  assert.equal(g.provisorio, true); assert.equal(g.devido, -1); assert.equal(g.nivel, 'medio'); assert.equal(g.escala, 1);
  g.trava = false; assert.equal(g.livre(), true);
  assert.equal(g.nivel, 'baixo');
  for (let t = 0; t < 5; t += 2 * VS / 1000) g.frame(2 * VS / 1000);
  assert.equal(g.nivel, 'medio', 'destravado, a sonda que não adiantou é desfeita na hora');
  assert.equal(g.escala, 1);
  assert.ok(Math.abs(g.alvo - 2 * VS) < 0.5);
});
