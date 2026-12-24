# Manobras e pontuação — relatório da Fase 4

Contrato: `docs/MANOBRAS-E-PONTUACAO.md`. Código: `src/sim/tricks.js`, `src/sim/scoring.js`, ligados em
`src/sim/ride.js`. Testes: `tests/sim/tricks.test.js` (20) e `tests/sim/scoring.test.js` (13).

**Rodada 3 (jogador casual): seção 15.** As seções 1 a 14 descrevem a Fase 4 como entregue na rodada 2; onde a
rodada 3 mudou uma regra (flip com o segundo dedo, teto da nota por número de manobras, carve de topo, teto de
30 s), vale a seção 15.

**Como ler os números.** Tudo aqui foi medido com robôs roteirizados dentro da simulação (`node`, passo fixo de
1/120 s), nas ondas reais de `src/data/beaches.js` como estavam no fim desta rodada. Nenhum número veio de aparelho
físico nem de gente jogando: os robôs provam que as regras fecham e dão a ordem de grandeza; a sensação na mão
continua precisando de teste com pessoas. "Mãos humanas" quer dizer o robô passado por `humanize` (atraso de 160 ms,
ruído de 15° na direção, 15% na força, 15% de comandos perdidos).

## 1. O que entrou

- **Reconhecimento** (`TrickRecognizer`): lê os eventos da física (`turnEnd`, `lip`, `land`, `tubeOut`,
  `floaterOut`...) e confirma manobras com qualidade, criticidade (`crit`) e ganho de preparação (`setup`).
- **Pontuação** (`Scoring`): pontos arcade (`base·Q·T·C·R`), combo com janela de 3,4 s (congelada no ar, no tubo
  e no floater), multiplicador por família diferente, perda do combo aberto na queda (o Iniciante salva metade),
  bônus de saída por cima (+10%), nota dos juízes (cinco notas, descarta a maior e a menor) semeada por `ride.seed`.
- **`ride.score`** no formato do §7 do contrato; eventos `trick`, `combo` e `bonus` na mesma fila de
  `drainEvents()`; `end` é sempre o último evento, já com a pontuação fechada.
- **Robôs** para a vitrine e para os testes: `variado`, `excelente`, `zigzag`, `humanize(bot, opções)`; o robô de
  tubo ganhou um piloto que prevê a posição dentro do tubo; o `beginner` segura a linha baixa quando a onda joga o lábio.
- **Afinação de sensação** (detalhe em `docs/relatorios/fisica.md`, seção 11): freio do lábio em 100 ms, bola de
  espuma com relógio de profundidade, avisos `warn`, saída digna quando a onda fecha, backflip refeito, velocidade
  do surfista acoplada à velocidade da onda.

## 2. Catálogo final

| Família | Ids |
|---|---|
| `cavada` | `cavada` |
| `batida` | `batida`, `reentry` |
| `rasgada` | `rasgada`, `layback` |
| `snap` | `snap`, `tailslide` |
| `carve` | `carve` |
| `cutback` | `cutback`, `roundhouse` |
| `floater` | `floater` |
| `tubo` | `tubo`, `tubo-profundo` |
| `aereo` | `aereo`, `air-reverse`, `aereo-360`, `aereo-540`, `aereo-720`, `backflip`, e cada um com `-grab` |

A família de cada id é a que está em `TRICKS` (`src/sim/tricks.js`); a tabela acima é um resumo — em caso de
dúvida vale o arquivo.

- `wipeout.cause`: `lip`, `foam`, `landing`, `slide`, `tube`, `nose`.
- `end.reason`: `wipeout`, `kickout`, `closed`, `behind`, `foam`.
- `warn.kind`: `fechando` (seção fechando à frente), `espuma` (a espuma vem alcançando), `tubo` (seção de tubo à
  frente), `flip` (sem altura para o flip). Cada um sai no máximo uma vez por seção (ou por voo, no `flip`).

## 3. Regras contra abuso

- **Parado e reto não pontuam.** Sem comando não há manobra; o tubo que cobre quem está parado não paga
  (`tubeOut.active` = 0).
- **Tubo** só paga na saída limpa, por tempo × profundidade, com piso de 1,2 s, pesado pela fração do tubo em que
  o jogador de fato pilotou (`active`). Vaivém nervoso dentro do tubo não conta como pilotar.
- **Cavada** só paga quando preparou uma manobra reconhecida logo depois; sozinha vale zero.
- **Manobra de topo** exige subida: a face percorrida de baixo até em cima (`CLIMB` 0,42 da face, topo ≥ 0,72).
  Vaivém no meio da face não é manobra.
- **Repetição**: a mesma manobra na mesma onda vale ×1 · 0,7 · 0,45 · 0,25 · 0,1 (`tubo` e `tubo-profundo` dividem
  a mesma conta). Oito aéreos iguais valem menos que três manobras diferentes da mesma qualidade (teste P3).
- **Manobra em que se caiu não conta**; a queda perde o combo aberto e multiplica a nota por 0,9.
- **Flip** não sai por acidente (seção 10).

## 4. Faixas do contrato — onda de teste de 2 m (`PEAKS.dev`), 30 sementes

| Bot (assistência) | Pontos: média | p10 | p90 | Nota: média | p10 | p90 | Ondas com queda |
|---|---:|---:|---:|---:|---:|---:|---:|
| parado (1) | 0 | 0 | 0 | 0.07 | 0.0 | 0.1 | 0% |
| reto (1) | 0 | 0 | 0 | 0.07 | 0.0 | 0.1 | 0% |
| aleatório (1) | 26 | 0 | 0 | 0.18 | 0.0 | 0.2 | 0% |
| aleatório (0,65) | 15 | 0 | 0 | 0.14 | 0.0 | 0.2 | 0% |
| iniciante (1) | 1804 | 0 | 2610 | 3.86 | 0.2 | 5.3 | 0% |
| iniciante, mãos humanas (1) | 1744 | 660 | 2350 | 4.01 | 2.0 | 4.9 | 0% |
| pump (0,65) | 1439 | 180 | 3015 | 2.94 | 1.0 | 4.7 | 0% |
| cavada+batida (0,65) | 3813 | 2030 | 5325 | 5.48 | 4.9 | 6.0 | 0% |
| cavada+batida, mãos humanas (0,65) | 5009 | 2330 | 8180 | 5.84 | 5.0 | 6.5 | 0% |
| aéreo (0,65) | 3515 | 2390 | 5430 | 5.33 | 4.7 | 5.9 | 0% |
| tubo (0,65) | 1020 | 0 | 2110 | 2.73 | 0.0 | 5.4 | 0% |
| variado (0,65) | 9476 | 3915 | 14525 | 7.16 | 6.1 | 8.0 | 0% |
| variado, mãos humanas (0,65) | 8322 | 2180 | 13450 | 6.91 | 4.4 | 8.3 | 0% |
| excelente (0,65) | 14116 | 5040 | 22820 | 8.48 | 7.2 | 9.4 | 0% |
| excelente (0,3) | 15650 | 8740 | 25625 | 8.95 | 8.3 | 9.5 | 0% |
| excelente (0) | 13068 | 4545 | 20365 | 8.64 | 7.7 | 9.2 | 0% |

Contra as faixas do §9 do contrato:

| Perfil | Contrato (pontos / nota) | Medido | Situação |
|---|---|---|---|
| parado, reto | 0 / ≤ 0,5 | 0 / 0,07 | dentro |
| aleatório | < metade do iniciante / < 2,0 | 26 / 0,18 | dentro |
| iniciante (1,0) | 800–2 500 / 2,0–4,5 | 1 804 / 3,86 | dentro |
| cavada+batida (0,65) | 3 000–7 000 / 4,5–6,5 | 3 813 / 5,48 | dentro |
| variado (0,65) | 10 000–25 000 / 7,0–9,0 | 9 476 / 7,16 | nota dentro; **pontos 5% abaixo do piso** |
| excelente (0,65 · 0,3 · 0) | 30 000+ / 9,0+ | 14 116 / 8,48 · 15 650 / 8,95 · 13 068 / 8,64 | **abaixo**: pontos pela metade, nota 0,05 a 0,5 abaixo |

O que falta para o `excelente` chegar a 30 000+ / 9,0+ não é regra de pontuação, é o robô: ele encadeia três ou
quatro famílias por onda e raramente fecha combos de ×3 ou mais. Não inflei os pontos-base para "bater a faixa":
com os números do contrato, uma onda de 9,5 (p90 do robô) já passa de 20 000 pontos. Proposta: manter os pontos-base
e baixar a faixa de pontos do `excelente` para 12 000+ até haver dados de gente jogando.

## 5. Por robô nas 14 praias reais (condição padrão, 10 sementes por praia = 140 ondas por linha)

| Bot (assistência) | Pontos: média | p10 | p90 | Nota: média | p10 | p90 | Ondas com queda | Duração |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| parado (1,0) | 0 | 0 | 0 | 0.07 | 0.0 | 0.1 | 1% | 24 s |
| reto (1,0) | 0 | 0 | 0 | 0.07 | 0.0 | 0.1 | 0% | 9 s |
| aleatório (1,0) | 26 | 0 | 0 | 0.19 | 0.0 | 0.2 | 0% | 5 s |
| aleatório (0,65) | 11 | 0 | 0 | 0.12 | 0.0 | 0.2 | 1% | 5 s |
| zigue-zague 40 ms (1,0) | 0 | 0 | 0 | 0.07 | 0.0 | 0.1 | 1% | 21 s |
| pump (0,65) | 2071 | 310 | 3825 | 3.96 | 1.4 | 6.1 | 4% | 25 s |
| iniciante (1,0) | 1802 | 0 | 3510 | 3.64 | 0.2 | 6.4 | 1% | 24 s |
| iniciante, mãos humanas (1,0) | 1678 | 0 | 2640 | 3.45 | 0.2 | 5.6 | 1% | 24 s |
| cavada+batida (0,65) | 2375 | 880 | 4235 | 4.81 | 3.8 | 5.6 | 16% | 21 s |
| cavada+batida, mãos humanas (0,65) | 3236 | 800 | 5980 | 5.13 | 3.4 | 6.3 | 9% | 23 s |
| aéreo (0,65) | 2668 | 1150 | 4650 | 5.06 | 3.2 | 6.4 | 2% | 23 s |
| tubo (0,65) | 2646 | 0 | 5780 | 4.84 | 0.0 | 8.9 | 3% | 22 s |
| variado (0,65) | 7365 | 2490 | 14360 | 7.26 | 5.4 | 9.0 | 2% | 25 s |
| variado, mãos humanas (0,65) | 4482 | 0 | 8605 | 5.86 | 0.1 | 8.9 | 25% | 20 s |
| excelente (0,65) | 8962 | 2520 | 18790 | 7.75 | 5.6 | 9.5 | 4% | 24 s |
| excelente (0,3) | 9128 | 0 | 20250 | 7.85 | 5.4 | 9.5 | 16% | 24 s |
| excelente (0) | 7307 | 0 | 15100 | 7.61 | 5.1 | 9.4 | 23% | 22 s |

Nas praias reais as médias caem em relação à onda de teste porque metade das praias dá ondas de 15–20 s
(a onda de teste dura mais). A ordem das faixas se mantém.

## 6. Por praia

Colunas: altura da onda no jogo; seções por onda (média); o que acontece com quem fica parado; iniciante de mãos
humanas na assistência 1,0 (duração média, p10 entre parênteses, quedas em 10, nota); `variado` na 0,65 (pontos,
nota, quedas em 10, como as ondas terminaram); `excelente` na 0,3 (nota, quedas em 10).

| Praia | H (m) | Seções por onda | Parado: dura / fim | Iniciante humano (1,0): dura (p10) / quedas / nota | Variado (0,65): pontos / nota / quedas / fim | Excelente (0,3): nota / quedas |
|---|---:|---|---|---|---|---|
| cacimba | 2.8 | tubo 2.0, parede 1.8, fechada 0.7, corrida 0.3 | 16 s / closed 7, behind 2, wipeout 1 | 16 s (12) / 0 / 2.2 | 3982 / 6.7 / 1 / closed 7, behind 2, wipeout 1 | 7.2 / 4 |
| boldro | 2.2 | tubo 2.7, parede 1.7, corrida 0.4, fechada 0.3, cheia 0.2 | 18 s / closed 7, behind 3 | 19 s (18) / 1 / 2.8 | 5132 / 7.2 / 0 / closed 7, behind 3 | 7.8 / 2 |
| bode | 2.1 | tubo 3.3, parede 2.0, fechada 0.5, cheia 0.5, corrida 0.4 | 29 s / closed 10 | 30 s (21) / 0 / 4.3 | 9514 / 8.0 / 0 / closed 10 | 9.0 / 0 |
| conceicao | 1.7 | parede 2.2, tubo 1.2, fechada 0.9, cheia 0.8, corrida 0.7 | 24 s / closed 8, foam 1, behind 1 | 27 s (22) / 0 / 3.2 | 6614 / 6.2 / 0 / closed 4, behind 3, foam 3 | 8.6 / 0 |
| maresias | 2.2 | tubo 1.9, parede 1.8, fechada 0.5, corrida 0.2 | 16 s / closed 7, behind 3 | 16 s (14) / 1 / 2.7 | 5138 / 6.9 / 0 / closed 7, behind 3 | 6.8 / 2 |
| itamambuca | 1.7 | parede 2.9, corrida 1.3, tubo 0.8, cheia 0.8, fechada 0.4 | 32 s / closed 10 | 32 s (24) / 0 / 5.0 | 10302 / 7.8 / 1 / closed 8, wipeout 1, foam 1 | 8.8 / 1 |
| camburi | 2.3 | parede 2.0, tubo 0.7, cheia 0.7, fechada 0.6, corrida 0.5 | 16 s / closed 5, behind 4, wipeout 1 | 16 s (13) / 0 / 2.9 | 6806 / 7.4 / 0 / closed 5, behind 4, foam 1 | 7.7 / 1 |
| felix | 1.8 | parede 1.7, tubo 0.6, cheia 0.5, fechada 0.4, corrida 0.4 | 17 s / closed 7, behind 3 | 17 s (12) / 0 / 3.8 | 6004 / 7.5 / 0 / closed 6, behind 4 | 7.2 / 0 |
| praia-grande | 1.4 | parede 2.2, cheia 1.4, fechada 0.5, corrida 0.3 | 29 s / closed 7, behind 3 | 31 s (22) / 0 / 2.5 | 8398 / 7.0 / 0 / closed 6, behind 4 | 7.9 / 0 |
| arpoador | 1.7 | parede 2.5, cheia 1.2, corrida 1.1, tubo 1.0, fechada 0.1 | 37 s / closed 10 | 38 s (36) / 0 / 4.4 | 7562 / 7.1 / 1 / closed 5, foam 4, wipeout 1 | 8.7 / 0 |
| prainha | 2.0 | parede 2.2, tubo 1.2, fechada 0.9, cheia 0.8, corrida 0.7 | 21 s / closed 5, behind 5 | 21 s (18) / 0 / 3.7 | 8796 / 7.9 / 0 / behind 6, closed 4 | 7.9 / 3 |
| grumari | 2.0 | parede 1.9, tubo 1.0, fechada 0.9, cheia 0.5, corrida 0.3 | 18 s / closed 8, behind 2 | 17 s (7) / 0 / 3.5 | 6889 / 7.3 / 0 / closed 5, behind 4, foam 1 | 6.9 / 5 |
| macumba | 1.5 | parede 2.0, cheia 1.4, corrida 0.3, fechada 0.1, tubo 0.1 | 32 s / closed 6, behind 4 | 31 s (25) / 0 / 1.6 | 5962 / 6.6 / 0 / behind 5, closed 5 | 7.8 / 0 |
| itauna | 2.4 | parede 4.0, corrida 1.6, tubo 0.9, cheia 0.9, fechada 0.7 | 33 s / closed 10 | 29 s (10) / 0 / 5.7 | 12019 / 8.1 / 0 / closed 9, foam 1 | 7.6 / 5 |

### Robô × praia (tamanho padrão, assistência 0,6, 6 sementes)

Cada célula: pontos médios / nota média / quedas em 6 (causas) / duração mínima–média. Na coluna do tubo, também
tubos pagos / tubos tentados (duração média e máxima do tubo).

| Praia | idle | straight | random | beginner | pump | bottomLip | floater | tube | variado | excelente |
|---|---|---|---|---|---|---|---|---|---|---|
| cacimba | 0 / 0.1 / 1 (nose 1) / 13–16 s | 0 / 0.1 / 0 / 4–5 s | 0 / 0.1 / 0 / 3–5 s | 2374 / 3.6 / 0 / 7–16 s | 3594 / 5.0 / 0 / 14–17 s | 1557 / 3.8 / 2 (nose 1, lip 1) / 7–13 s | 262 / 1.6 / 1 (nose 1) / 14–16 s | 2815 / 6.0 / 2 (nose 2) / 7–16 s tubos 10/13 (4.4 s, máx 6.3) | 5631 / 6.8 / 0 / 7–18 s | 7362 / 6.8 / 1 (nose 1) / 7–17 s |
| boldro | 0 / 0.1 / 0 / 7–18 s | 0 / 0.1 / 0 / 4–5 s | 0 / 0.1 / 0 / 3–5 s | 4163 / 5.1 / 1 (nose 1) / 4–17 s | 2185 / 3.7 / 1 (lip 1) / 6–15 s | 1412 / 3.9 / 2 (nose 2) / 5–13 s | 1627 / 2.9 / 0 / 20–21 s | 4750 / 7.1 / 0 / 7–20 s tubos 13/15 (5.2 s, máx 7.3) | 5068 / 7.0 / 0 / 7–20 s | 7183 / 7.2 / 0 / 7–20 s |
| bode | 0 / 0.1 / 0 / 20–29 s | 0 / 0.1 / 0 / 5–6 s | 0 / 0.1 / 0 / 4–6 s | 6950 / 6.4 / 0 / 29–31 s | 2458 / 4.0 / 0 / 28–30 s | 2907 / 5.3 / 0 / 6–24 s | 542 / 1.9 / 0 / 29–31 s | 4910 / 7.9 / 0 / 20–31 s tubos 22/25 (4.4 s, máx 8.0) | 9511 / 7.9 / 0 / 19–31 s | 15858 / 8.9 / 0 / 31–34 s |
| conceicao | 0 / 0.1 / 0 / 7–24 s | 0 / 0.1 / 0 / 5–6 s | 0 / 0.1 / 0 / 4–6 s | 1097 / 3.1 / 0 / 7–23 s | 1006 / 2.4 / 0 / 10–27 s | 3380 / 5.3 / 0 / 7–22 s | 768 / 3.2 / 0 / 9–26 s | 1008 / 2.8 / 0 / 6–18 s tubos 5/6 (3.1 s, máx 3.6) | 6022 / 6.0 / 1 (nose 1) / 7–22 s | 7069 / 7.4 / 0 / 7–17 s |
| maresias | 0 / 0.1 / 0 / 7–15 s | 0 / 0.1 / 0 / 4–6 s | 0 / 0.1 / 0 / 3–5 s | 1938 / 4.0 / 0 / 8–16 s | 1728 / 4.1 / 2 (landing 1, nose 1) / 10–16 s | 1894 / 4.3 / 0 / 5–15 s | 528 / 2.1 / 0 / 15–18 s | 3737 / 6.4 / 0 / 8–17 s tubos 12/14 (4.4 s, máx 6.8) | 3811 / 6.3 / 0 / 8–17 s | 5623 / 6.6 / 0 / 8–17 s |
| itamambuca | 0 / 0.1 / 0 / 6–28 s | 0 / 0.1 / 0 / 6–6 s | 0 / 0.1 / 1 (tube 1) / 4–6 s | 2685 / 5.0 / 0 / 6–25 s | 2200 / 4.1 / 0 / 27–35 s | 2923 / 5.3 / 1 (lip 1) / 6–26 s | 115 / 0.7 / 0 / 35–37 s | 2240 / 3.9 / 0 / 11–27 s tubos 6/10 (4.3 s, máx 7.1) | 10171 / 7.6 / 0 / 23–36 s | 11800 / 8.6 / 0 / 14–31 s |
| camburi | 0 / 0.1 / 0 / 6–16 s | 0 / 0.1 / 0 / 4–5 s | 0 / 0.1 / 0 / 4–5 s | 2346 / 3.7 / 0 / 6–14 s | 1393 / 3.0 / 0 / 5–15 s | 2208 / 4.5 / 0 / 5–13 s | 976 / 2.0 / 0 / 15–18 s | 3727 / 7.0 / 0 / 12–20 s tubos 9/11 (4.5 s, máx 6.8) | 8875 / 8.5 / 0 / 13–20 s | 8785 / 8.5 / 0 / 12–21 s |
| felix | 0 / 0.1 / 0 / 5–16 s | 0 / 0.1 / 0 / 4–6 s | 0 / 0.1 / 0 / 4–6 s | 2545 / 3.9 / 0 / 7–13 s | 2038 / 3.9 / 0 / 6–15 s | 1962 / 4.7 / 0 / 6–14 s | 393 / 2.1 / 0 / 9–17 s | 3005 / 6.0 / 0 / 14–18 s tubos 10/16 (3.6 s, máx 5.4) | 5525 / 7.5 / 0 / 14–19 s | 5782 / 7.5 / 0 / 15–19 s |
| praia-grande | 0 / 0.1 / 0 / 8–27 s | 0 / 0.1 / 0 / 7–7 s | 132 / 0.7 / 0 / 4–6 s | 1334 / 3.2 / 0 / 8–26 s | 1333 / 3.2 / 0 / 23–34 s | 3300 / 5.2 / 0 / 8–28 s | 365 / 1.9 / 0 / 11–28 s | 0 / 0.1 / 0 / 7–27 s tubos 0/0 | 7516 / 6.5 / 0 / 14–31 s | 10249 / 7.9 / 0 / 22–32 s |
| arpoador | 0 / 0.1 / 0 / 28–36 s | 0 / 0.1 / 0 / 6–6 s | 0 / 0.1 / 0 / 4–6 s | 2133 / 5.1 / 0 / 28–36 s | 1472 / 3.6 / 0 / 36–37 s | 4707 / 5.9 / 0 / 29–37 s | 115 / 0.6 / 0 / 36–37 s | 825 / 1.5 / 0 / 15–18 s tubos 2/4 (3.8 s, máx 4.0) | 8813 / 7.1 / 0 / 15–35 s | 9258 / 8.5 / 0 / 13–23 s |
| prainha | 0 / 0.1 / 0 / 5–21 s | 0 / 0.1 / 0 / 4–6 s | 0 / 0.1 / 0 / 4–6 s | 4953 / 5.3 / 0 / 7–19 s | 2303 / 4.7 / 0 / 8–22 s | 2763 / 5.2 / 0 / 6–19 s | 665 / 3.0 / 0 / 9–23 s | 3648 / 7.0 / 0 / 16–23 s tubos 13/20 (4.1 s, máx 6.1) | 7680 / 7.5 / 0 / 18–25 s | 14191 / 8.3 / 0 / 8–23 s |
| grumari | 0 / 0.1 / 0 / 5–18 s | 0 / 0.1 / 0 / 4–6 s | 0 / 0.1 / 0 / 4–5 s | 1828 / 4.5 / 0 / 7–16 s | 1546 / 3.8 / 0 / 9–18 s | 3153 / 5.2 / 0 / 6–20 s | 433 / 2.2 / 0 / 9–19 s | 2385 / 5.2 / 0 / 13–18 s tubos 6/9 (3.9 s, máx 6.0) | 8635 / 7.5 / 0 / 13–21 s | 9443 / 7.4 / 0 / 12–19 s |
| macumba | 0 / 0.1 / 0 / 9–30 s | 0 / 0.1 / 0 / 7–7 s | 115 / 0.7 / 0 / 5–6 s | 1137 / 3.1 / 0 / 9–29 s | 502 / 1.8 / 0 / 25–33 s | 3202 / 5.0 / 0 / 9–31 s | 228 / 1.2 / 0 / 12–30 s | 0 / 0.1 / 0 / 9–27 s tubos 0/0 | 6815 / 6.4 / 0 / 25–35 s | 7920 / 7.0 / 0 / 25–33 s |
| itauna | 0 / 0.1 / 0 / 30–34 s | 0 / 0.1 / 0 / 4–5 s | 0 / 0.1 / 0 / 4–5 s | 2572 / 4.0 / 0 / 9–19 s | 3966 / 5.0 / 0 / 28–33 s | 2208 / 4.6 / 1 (lip 1) / 5–19 s | 332 / 1.4 / 0 / 15–31 s | 5465 / 6.9 / 0 / 9–32 s tubos 24/27 (3.9 s, máx 5.9) | 12933 / 8.9 / 0 / 19–35 s | 17381 / 7.6 / 0 / 9–30 s |

Leitura:

- **Regras de ouro**: parado, reto e aleatório ficam em zero (ou perto de zero) em todas as praias.
- **Tubo surfável**: o robô de tubo sai limpo da maioria dos tubos em Maresias, Cacimba e Boldró, com tubos de
  4–5 s em média (teste M14). Ninguém que não entrou no tubo de propósito morre com causa `tube` (teste M13).
- **Arpoador e Macumba quase não têm floater nem tubo**: é intencional. Onda cheia não joga lábio para passar por
  cima; o que essas praias oferecem é cavada, rasgada e cutback.
- **Itaúna, `excelente` com muitos pontos e nota mediana**: é efeito de média. Os pontos não têm teto e a nota
  satura em 10; a praia mistura ondas de 30 s (nota 9+, 30 000 pontos) com ondas de 9 s que fecham cedo (nota 4–5).
  A média de pontos é puxada pelas longas e a de nota pelas curtas. Onda a onda, pontos e nota andam juntos.

### Praias a ajustar (quem edita `beaches.js` é a direção)

1. **Seção fechada cedo demais.** Em qualquer praia sem `script`, a segunda ou a terceira seção pode sair `fechada`:
   a onda acaba aos 5–8 s e não há o que o jogador possa fazer. É a causa de quase todas as ondas curtas da tabela
   ("closed" com duração mínima de 5–7 s). Proposta, medida na tabela abaixo: dar `script` às praias para que as três
   primeiras seções nunca sejam `fechada` —
   tubo e laje (Cacimba, Maresias, Boldró, Bode): `['parede', 'tubo', 'parede']`;
   point breaks sem script (Itamambuca, Itaúna): `['parede', 'parede', 'parede']`;
   escola (Praia Grande, Macumba): `['parede', 'cheia', 'parede']`;
   beach breaks (Conceição, Camburi, Félix, Prainha, Grumari): `['parede', 'parede', 'parede']` — ou
   `['parede', 'cheia', 'parede']` se a prioridade for o iniciante na assistência 0,65 (ver item 3).
   Alternativa mais limpa, de uma linha, em `makeWaveSpec` (`src/sim/wave.js`, que não mexi nesta rodada): nunca
   sortear `fechada` entre as três primeiras seções.
2. **`PEEL_K` não precisa mais mudar.** A proposta antiga de baixar `PEEL_K` para `[0, 1.00, 1.10, 1.20, 1.30, 1.40]`
   caiu: a física agora acopla a velocidade do surfista à velocidade da onda (`PEEL_REF`/`PEEL_EXP`), e as praias
   de velocidade 4 e 5 ficaram surfáveis com os números atuais.
3. **Iniciante sobrevive 10 s em 3 de 4 ondas?** Na assistência 1,0, com o `beaches.js` de hoje: sim em 27 das 28
   combinações praia × tamanho (pequeno e médio); a exceção é Itaúna pequena (8 de 12), por seção `fechada` ou
   `corrida` logo no começo. Com os scripts acima: 28 de 28. Na assistência 0,65 o mesmo robô (S suaves, sem bombar)
   fica abaixo de 3 em 4 em 13 das 28 combinações hoje e em 1 com os scripts (Boldró pequeno, 8 de 12). Tabela
   completa no fim desta seção.
4. **Alturas novas**: nenhuma praia ficou injogável nem trivial por causa da altura. No tamanho grande a queda
   típica passa a ser pelo bico (`nose`), inclusive para quem fica parado (4 de 70 ondas, mesmo no Iniciante); no
   pequeno, o tubo fica apertado e derruba os robôs que insistem nele. Está nas seções 8 e 9.

Mesma tabela com os scripts propostos (simulados fora do arquivo, `beaches.js` não foi tocado; beach breaks com
`['parede', 'cheia', 'parede']`):

| Praia | H (m) | Seções por onda | Parado: dura / fim | Iniciante humano (1,0): dura (p10) / quedas / nota | Variado (0,65): pontos / nota / quedas / fim | Excelente (0,3): nota / quedas |
|---|---:|---|---|---|---|---|
| cacimba | 2.8 | parede 2.2, tubo 1.5, corrida 0.4, fechada 0.4 | 16 s / closed 6, behind 4 | 16 s (13) / 0 / 1.7 | 5360 / 7.5 / 1 / closed 5, behind 4, wipeout 1 | 8.7 / 1 |
| boldro | 2.2 | parede 2.3, tubo 2.0, corrida 0.5, fechada 0.2, cheia 0.1 | 19 s / closed 7, behind 3 | 21 s (18) / 1 / 4.1 | 8744 / 8.3 / 0 / closed 7, behind 2, foam 1 | 8.8 / 3 |
| bode | 2.1 | tubo 2.7, parede 2.6, corrida 0.6, fechada 0.4, cheia 0.3 | 30 s / closed 10 | 30 s (25) / 1 / 4.7 | 10150 / 8.3 / 1 / closed 8, foam 1, wipeout 1 | 8.7 / 4 |
| conceicao | 1.7 | parede 2.5, cheia 1.2, corrida 0.9, tubo 0.4, fechada 0.4 | 30 s / closed 7, behind 2, foam 1 | 31 s (25) / 0 / 3.9 | 6741 / 6.9 / 0 / closed 6, behind 2, foam 2 | 8.6 / 1 |
| maresias | 2.2 | parede 2.2, tubo 1.4, corrida 0.4, fechada 0.2 | 16 s / closed 6, behind 4 | 17 s (14) / 0 / 3.0 | 6963 / 7.6 / 0 / closed 6, behind 4 | 8.2 / 1 |
| itamambuca | 1.7 | parede 4.0, tubo 0.5, corrida 0.4, fechada 0.4, cheia 0.2 | 32 s / closed 10 | 32 s (23) / 0 / 4.6 | 6180 / 7.1 / 0 / closed 10 | 9.3 / 0 |
| camburi | 2.3 | parede 2.2, cheia 1.2, corrida 0.5, tubo 0.3, fechada 0.3 | 18 s / behind 5, closed 4, wipeout 1 | 19 s (14) / 0 / 3.2 | 3821 / 5.7 / 0 / behind 6, closed 3, foam 1 | 6.8 / 2 |
| felix | 1.8 | parede 2.0, cheia 1.2, corrida 0.2, fechada 0.1 | 20 s / behind 6, closed 4 | 20 s (17) / 0 / 3.4 | 6013 / 6.9 / 0 / behind 6, closed 4 | 6.8 / 1 |
| praia-grande | 1.4 | parede 2.6, cheia 1.2, fechada 0.4, corrida 0.1 | 32 s / closed 6, behind 4 | 33 s (30) / 0 / 2.5 | 8721 / 7.2 / 0 / behind 5, closed 5 | 8.4 / 0 |
| arpoador | 1.7 | parede 2.5, cheia 1.2, corrida 1.1, tubo 1.0, fechada 0.1 | 37 s / closed 10 | 38 s (36) / 0 / 4.4 | 7562 / 7.1 / 1 / closed 5, foam 4, wipeout 1 | 8.7 / 0 |
| prainha | 2.0 | parede 2.5, cheia 1.2, corrida 0.9, fechada 0.5, tubo 0.4 | 24 s / closed 7, behind 3 | 26 s (20) / 0 / 3.8 | 8665 / 7.6 / 0 / closed 5, behind 5 | 8.2 / 2 |
| grumari | 2.0 | parede 2.1, cheia 1.2, corrida 0.5, fechada 0.3, tubo 0.2 | 21 s / behind 5, closed 4, wipeout 1 | 21 s (17) / 0 / 2.7 | 7672 / 6.8 / 0 / behind 4, foam 3, closed 3 | 8.1 / 1 |
| macumba | 1.5 | parede 2.6, cheia 1.2, corrida 0.2, fechada 0.1 | 36 s / behind 5, closed 5 | 36 s (32) / 0 / 1.2 | 6479 / 7.0 / 0 / behind 6, closed 4 | 8.1 / 0 |
| itauna | 2.4 | parede 4.9, corrida 0.7, tubo 0.7, fechada 0.7, cheia 0.5 | 32 s / closed 10 | 32 s (31) / 0 / 5.8 | 11183 / 8.1 / 1 / closed 8, foam 1, wipeout 1 | 9.2 / 4 |

### Iniciante sobrevive 10 s? (mãos humanas, 12 sementes por praia e tamanho)

Ondas (de 12) em que o iniciante passa dos 10 s; **<** marca abaixo de 3 em 4.

| Praia | 1,0 pequeno | 1,0 médio | 0,65 pequeno | 0,65 médio | scripts: 1,0 pequeno | 1,0 médio | 0,65 pequeno | 0,65 médio |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| cacimba | 11/12 | 11/12 | 9/12 | 10/12 | 12/12 | 12/12 | 12/12 | 12/12 |
| boldro | 10/12 | 11/12 | 5/12 **<** | 7/12 **<** | 12/12 | 12/12 | 8/12 **<** | 11/12 |
| bode | 12/12 | 12/12 | 8/12 **<** | 10/12 | 12/12 | 12/12 | 9/12 | 11/12 |
| conceicao | 10/12 | 11/12 | 10/12 | 8/12 **<** | 12/12 | 12/12 | 12/12 | 12/12 |
| maresias | 9/12 | 11/12 | 5/12 **<** | 9/12 | 12/12 | 12/12 | 9/12 | 12/12 |
| itamambuca | 11/12 | 12/12 | 10/12 | 8/12 **<** | 12/12 | 12/12 | 12/12 | 12/12 |
| camburi | 10/12 | 11/12 | 6/12 **<** | 10/12 | 12/12 | 12/12 | 12/12 | 11/12 |
| felix | 10/12 | 10/12 | 6/12 **<** | 5/12 **<** | 12/12 | 12/12 | 12/12 | 12/12 |
| praia-grande | 11/12 | 11/12 | 11/12 | 11/12 | 12/12 | 12/12 | 12/12 | 12/12 |
| arpoador | 12/12 | 12/12 | 12/12 | 12/12 | 12/12 | 12/12 | 12/12 | 12/12 |
| prainha | 10/12 | 11/12 | 7/12 **<** | 10/12 | 12/12 | 12/12 | 12/12 | 12/12 |
| grumari | 10/12 | 10/12 | 8/12 **<** | 9/12 | 12/12 | 12/12 | 12/12 | 12/12 |
| macumba | 12/12 | 11/12 | 11/12 | 11/12 | 12/12 | 12/12 | 12/12 | 12/12 |
| itauna | 8/12 **<** | 9/12 | 5/12 **<** | 6/12 **<** | 12/12 | 12/12 | 9/12 | 12/12 |

Combinações praia × tamanho abaixo de 3 em 4 (de 28): assistência 1,0 hoje **1**, com scripts **0**; assistência 0,65 hoje **13**, com scripts **1**.

## 7. Quedas por onda × assistência (mãos humanas, 14 praias × 6 sementes = 84 ondas por célula)

| Bot (mãos humanas) | 1,0 | 0,65 | 0,3 | 0 |
|---|---|---|---|---|
| iniciante | 0% (—) | 1% (landing 1) | 48% (lip 29, tube 6, foam 4, landing 1) | 69% (lip 37, foam 15, landing 4, tube 2) |
| cavada+batida | 4% (nose 3) | 8% (nose 4, lip 3) | 48% (lip 22, foam 8, landing 4, nose 4, tube 2) | 56% (lip 31, foam 11, landing 2, nose 2, tube 1) |
| aéreo | 1% (nose 1) | 2% (nose 1, lip 1) | 25% (lip 11, landing 4, foam 4, tube 1, nose 1) | 24% (lip 12, tube 3, foam 2, landing 2, nose 1) |
| tubo | 5% (nose 4) | 21% (tube 7, nose 5, lip 5, foam 1) | 51% (lip 25, tube 8, nose 6, foam 4) | 68% (lip 43, tube 8, nose 3, foam 3) |
| tubo fundo (0,7) | 1% (nose 1) | 42% (tube 18, lip 15, nose 2) | 57% (lip 29, tube 13, foam 6) | 62% (lip 39, tube 7, foam 5, nose 1) |
| variado | 0% (—) | 21% (lip 7, tube 7, nose 3, foam 1) | 45% (lip 24, tube 7, foam 4, nose 3) | 56% (lip 38, nose 3, foam 3, tube 3) |
| excelente | 2% (nose 2) | 24% (landing 7, lip 5, tube 5, nose 3) | 58% (lip 29, tube 8, foam 5, landing 4, nose 3) | 75% (lip 32, landing 18, foam 5, nose 4, tube 4) |

Contra as metas do pedido:

- **1,0, iniciante ≤ 10%**: dentro.
- **0,65, 15–25% tentando manobra de topo**: `variado`, `excelente` e tubo ficam em 20–24%; o `cavada+batida`
  ficou **abaixo** (ver tabela). Motivo: a regra da saída digna. Com assistência ≥ 0,5, quem é engolido sem ter
  entrado no tubo de propósito termina a onda em pé (`closed` ou `foam`) em vez de cair, e boa parte das quedas de
  `lip` desse robô era exatamente isso (ficar 7 m ou mais atrás da linha de quebra e subir). A onda termina do mesmo
  jeito, mas não conta como queda e não perde o combo. Antes dessa regra o mesmo robô caía em 18% das ondas. Se a
  direção preferir a queda nesse nível, o número é `ASSIST_EXIT` (hoje 0,5; em 0,9 só o Iniciante é poupado). O tubo
  fundo na 0,65 ficou **acima** (42%).
- **0, 35–50% tentando aéreo ou tubo fundo**: aéreo **abaixo** (24%), tubo e tubo fundo **acima** (62–68%). A causa
  dominante sem assistência é `lip`: o lábio que despenca derruba rápido (`PITCH_BAL`). Não fechei esta meta; o
  ajuste fino entre "aéreo fácil demais" e "tubo difícil demais" sem assistência precisa de gente jogando.

## 8. Parado, aleatório e zigue-zague

Parado, 14 praias × 5 sementes por linha:

| Tamanho | Assist. | Ondas | Pontos (máx.) | Nota (máx.) | Tubos pagos | Quedas | Fins |
|---|---|---:|---:|---:|---:|---:|---|
| pequeno | 1 | 70 | 0 | 0.23 | 0 | 0 ({}) | {"behind":5,"closed":63,"foam":2} |
| pequeno | 0.65 | 70 | 0 | 0.23 | 0 | 0 ({}) | {"behind":5,"closed":63,"foam":2} |
| pequeno | 0 | 70 | 0 | 0.23 | 0 | 17 ({"lip":14,"tube":3}) | {"behind":9,"closed":42,"wipeout":17,"foam":2} |
| medio | 1 | 70 | 0 | 0.23 | 0 | 0 ({}) | {"closed":53,"behind":16,"foam":1} |
| medio | 0.65 | 70 | 0 | 0.23 | 0 | 0 ({}) | {"closed":53,"behind":16,"foam":1} |
| medio | 0 | 70 | 0 | 0.23 | 0 | 7 ({"tube":1,"lip":6}) | {"closed":45,"behind":17,"foam":1,"wipeout":7} |
| grande | 1 | 70 | 0 | 0.23 | 0 | 4 ({"nose":4}) | {"closed":48,"wipeout":4,"behind":18} |
| grande | 0.65 | 70 | 0 | 0.23 | 0 | 4 ({"nose":4}) | {"closed":48,"wipeout":4,"behind":18} |
| grande | 0 | 70 | 0 | 0.23 | 0 | 5 ({"nose":4,"lip":1}) | {"closed":46,"wipeout":5,"behind":18,"foam":1} |

Parado vale zero ponto em qualquer praia, tamanho e assistência. Sem assistência, quem fica parado numa onda cavada
pequena cai (o lábio acerta); com assistência a onda termina em pé.

Zigue-zague (dedo alternando para cima e para baixo a cada N ms) e aleatório, 14 praias × 3 sementes:

| Robô | Assist. | Pontos | Nota | Ondas com queda (causas, em 42) | Duração | Manobras por onda (as mais frequentes) |
|---|---:|---:|---:|---|---:|---|
| zigue-zague 40 ms | 1 | 0 | 0.10 | 0% | 22 s | — |
| zigue-zague 320 ms | 1 | 4 | 0.12 | 0% | 20 s | snap 0.0 |
| zigue-zague 1000 ms | 1 | 7138 | 6.81 | 7% (landing 2, nose 1) | 25 s | cavada 3.9 tailslide 2.0 snap 1.4 aereo 1.1 batida 0.8 backflip 0.6 rasgada 0.2 |
| aleatório | 1 | 19 | 0.21 | 0% | 6 s | cutback 0.0 |
| cavada+batida | 1 | 2691 | 4.27 | 5% (nose 2) | 26 s | cavada 8.0 batida 4.8 snap 2.6 cutback 0.1 rasgada 0.1 reentry 0.0 tailslide 0.0 |
| variado | 1 | 6318 | 7.26 | 2% (nose 1) | 28 s | cavada 2.2 snap 1.7 tubo 1.5 aereo 0.6 cutback 0.5 batida 0.4 floater 0.3 |
| excelente | 1 | 6459 | 7.50 | 5% (nose 2) | 26 s | cavada 1.5 tubo 1.3 snap 0.8 floater 0.5 aereo-grab 0.4 air-reverse 0.3 cutback 0.3 |
| zigue-zague 40 ms | 0,5 | 0 | 0.10 | 0% | 8 s | — |
| zigue-zague 320 ms | 0,5 | 0 | 0.10 | 0% | 8 s | — |
| zigue-zague 1000 ms | 0,5 | 3183 | 5.09 | 17% (lip 5, nose 2) | 17 s | cavada 4.6 tailslide 2.1 batida 1.7 snap 0.6 aereo 0.4 rasgada 0.2 reentry 0.0 |
| aleatório | 0,5 | 19 | 0.21 | 2% (tube 1) | 6 s | cutback 0.0 |
| cavada+batida | 0,5 | 2890 | 4.82 | 7% (nose 1, lip 2) | 21 s | cavada 8.1 batida 6.0 snap 1.5 tailslide 0.1 cutback 0.1 tubo 0.0 tubo-profundo 0.0 |
| variado | 0,5 | 8684 | 7.30 | 0% | 26 s | cavada 2.9 batida 1.7 tubo 1.4 snap 1.4 aereo 0.8 floater 0.6 cutback 0.3 |
| excelente | 0,5 | 10250 | 7.69 | 0% | 26 s | cavada 2.6 batida 1.2 tubo 1.1 snap 0.9 floater 0.8 aereo-grab 0.5 aereo 0.3 |
| zigue-zague 40 ms | 0 | 0 | 0.10 | 0% | 5 s | — |
| zigue-zague 320 ms | 0 | 0 | 0.10 | 0% | 6 s | — |
| zigue-zague 1000 ms | 0 | 651 | 2.70 | 5% (foam 2) | 5 s | tailslide 0.8 cavada 0.4 aereo 0.0 snap 0.0 rasgada 0.0 |
| aleatório | 0 | 33 | 0.28 | 7% (tube 1, foam 2) | 5 s | snap 0.0 cutback 0.0 |
| cavada+batida | 0 | 997 | 4.39 | 69% (tube 2, lip 23, nose 2, foam 2) | 14 s | cavada 5.5 batida 5.1 rasgada 0.2 tailslide 0.0 carve 0.0 reentry 0.0 snap 0.0 |
| variado | 0 | 7459 | 7.32 | 10% (nose 2, foam 1, lip 1) | 26 s | cavada 3.1 batida 2.4 tubo 1.4 aereo 0.7 floater 0.6 snap 0.5 tailslide 0.2 |
| excelente | 0 | 8323 | 7.67 | 14% (tube 2, nose 1, lip 2, foam 1) | 24 s | cavada 2.3 batida 1.6 tubo 1.2 floater 0.5 aereo-360 0.5 air-reverse 0.4 aereo-grab 0.4 |

- **40 ms a 160 ms**: zero ponto, zero manobra, e com assistência 1,0 e 0,5 **não derruba**: vira uma linha lenta e
  feia, que é alcançada pela espuma mais cedo. Sem assistência a onda dura pouco (a linha lenta é engolida), mas a
  causa não é o vaivém em si.
- **320 ms**: praticamente zero (um snap de vez em quando).
- **1000 ms (um vaivém completo a cada 2 s)**: aqui o metrônomo já **é** o ritmo básico do surfe (cavada, topo,
  cavada, topo) e com assistência 1,0 rende nota perto de 7 — parecido com o robô `variado` nesse nível. É a
  limitação honesta do Iniciante: a assistência cheia transforma ritmo cego em surfe razoável. Na 0,5 cai para
  nota ≈ 5 com um quarto das ondas terminando em queda; sem assistência, ≈ 2,7. Parte dos pontos vem de flips que o
  metrônomo comanda por coincidência (o gesto para baixo cai dentro da janela do flip em parte dos voos); para a
  simulação é o gesto completo e ela não tem como distinguir.

## 9. Tamanhos (14 praias × 5 sementes por linha)

Colunas: pontos e nota médios, ondas com queda (causas), duração média (p10).

| Tamanho | Bot | Pontos | Nota | Quedas | Duração (p10) |
|---|---|---:|---:|---:|---:|
| pequeno | iniciante humano (1,0) | 1302 | 2.90 | 0% {} | 25 s (7) |
| pequeno | cavada+batida (0,65) | 2421 | 4.92 | 7% {"nose":1,"lip":4} | 23 s (7) |
| pequeno | variado (0,65) | 5736 | 6.78 | 17% {"tube":12} | 26 s (11) |
| pequeno | excelente (0,3) | 5574 | 6.91 | 36% {"lip":6,"tube":17,"foam":2} | 21 s (9) |
| grande | iniciante humano (1,0) | 1498 | 2.74 | 1% {"nose":1} | 21 s (13) |
| grande | cavada+batida (0,65) | 2930 | 4.86 | 19% {"nose":11,"lip":2} | 20 s (7) |
| grande | variado (0,65) | 5941 | 6.48 | 13% {"nose":8,"landing":1} | 20 s (10) |
| grande | excelente (0,3) | 7773 | 7.19 | 26% {"nose":6,"foam":6,"tube":5,"lip":1} | 19 s (10) |

## 10. Backflip

**Rodada 3:** o flip passou a exigir o segundo dedo (`action` apertado no gesto, ou salto carregado) — seção 15.5 e
tabela 11.4 de `fisica.md`. O texto e a calibração abaixo são da rodada 2, com o gesto de um dedo. Refeita com o
botão apertado junto do puxão: o flip sai em 100% dos voos de 1 s ou mais em todas as assistências e o pouso limpo
fica em 58–66%; sem o botão, 0 flip em 697 aéreos.

O que mudou (constantes na tabela do vocabulário do ar, em `docs/relatorios/fisica.md`, seção 11.4):

1. **Janela de comando**: os primeiros 0,45 s do voo ou 40% do voo previsto, o que for maior.
2. **Rotação adaptativa**: a volta dura de 0,65 s a 1,05 s, encaixada no voo que resta (com grab, mínimo de 0,60 s).
   Se o voo que resta não comporta a volta mínima, o flip não começa e sai `warn` de `kind: 'flip'`
   ("Sem altura para o flip"), uma vez por voo.
3. **Risco proporcional**: `flipFast` (0 = volta folgada, 1 = a mais apertada possível) estreita a tolerância do
   pouso em até 35%, cobra equilíbrio no pouso e sobe a criticidade da manobra até ×1,35. A assistência não alarga a
   janela de pouso de quem virou de cabeça para baixo.
4. **Nunca por acidente**: o gesto tem de nascer no ar. Dedo que já estava para baixo na decolagem não comanda;
   precisa voltar acima de −0,3 e descer de novo até −0,7, com menos de 0,5 de componente lateral, e ficar 50 ms
   (testes M11 e M12).

Calibração com jogador roteirizado que comanda o flip 0,25 s depois de decolar — Maresias, Itaúna e Prainha, médio
e grande, 6 sementes:

| Assist. | Aéreos | Voo previsto (mediana) | Flip saiu, nos voos ≥ 1,0 s | Avisos "sem altura" | Volta média | Pousou em pé | Pouso limpo (q ≥ 0,7) | Qualidade média | Queda no pouso |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 140 | 1.46 s | 120/120 = 100% | 20 | 1.02 s | 118/120 | 75/120 = 62% | 0.72 | 1/120 = 1% |
| 0,65 | 139 | 1.42 s | 129/130 = 99% | 10 | 0.97 s | 127/129 | 85/129 = 66% | 0.75 | 7/129 = 5% |
| 0,3 | 110 | 1.46 s | 105/106 = 99% | 5 | 0.99 s | 103/105 | 65/105 = 62% | 0.73 | 6/105 = 6% |
| 0 | 84 | 1.46 s | 81/83 = 98% | 3 | 1.01 s | 80/81 | 41/81 = 51% | 0.67 | 11/81 = 14% |

A meta (flip em ≥ 70% dos voos de 1 s ou mais) fecha com folga. "Pouso limpo difícil mas possível": o pouso limpo
(qualidade ≥ 0,7) sai em cerca de 60% dos flips com assistência e em metade sem assistência, e sem assistência um em
cada sete flips termina em queda no pouso. Limitação: nessas praias o voo típico é de 1,4 s, então quase todo flip
sai com a volta folgada (1,0 s); a volta apertada, que é a difícil, só aparece em onda pequena.

## 11. Pranchas (onda de teste, assistência 0,65; aéreo na 0,3)

| Prancha | speed · turn · air · stability · grip | Trim parado (m/s) | Máx. bombando (m/s) | Raio da cavada (m) | Voo: tempo médio / altura (s / m) | Aéreos por onda | Quedas em 12 ondas (0,3) | Pontos / nota (cavada+batida, 0,65) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Pranchinha | 1.02 · 1.10 · 1.11 · 0.98 · 1.11 | 6.1 | 12.3 | 3.7 | 1.22 / 1.09 | 13.3 | 0 | 4396 / 5.55 |
| Fish | 1.04 · 1.14 · 1.04 · 1.02 · 1.00 | 6.2 | 12.4 | 3.6 | 1.17 / 0.96 | 14.4 | 0 | 4667 / 5.59 |
| Funboard | 1.01 · 0.96 · 0.93 · 1.14 · 1.04 | 6.1 | 12.0 | 4.0 | 1.15 / 0.92 | 13.8 | 0 | 3589 / 5.47 |
| Longboard | 1.03 · 0.89 · 0.86 · 1.16 · 1.02 | 6.1 | 11.9 | 4.3 | 1.10 / 0.80 | 13.5 | 0 | 3873 / 5.32 |
| Gun | 1.05 · 0.98 · 1.00 · 1.07 · 1.18 | 6.2 | 12.2 | 4.1 | 1.13 / 0.87 | 13.8 | 0 | 3853 / 5.27 |
| Modelo Aéreo | 1.02 · 1.16 · 1.18 · 0.95 · 1.04 | 6.1 | 12.4 | 3.5 | 1.26 / 1.19 | 13.1 | 1 | 4503 / 5.61 |

As seis pranchas são diferentes, mas pouco: o raio de curva varia 23% entre a mais solta e a mais presa, a altura do
aéreo 47%, a velocidade só 2–4%. A faixa vem de `boardPhysics` em `src/app/setup.js` (`mulBoard` 0,82–1,18,
`speedBoard` 0,94–1,06), que não é arquivo meu. Se a direção quiser pranchas que se sintam mais diferentes na mão,
o número é `mulBoard = 0.70 + 0.60·v` (raio de curva e tempo de voo com ±30%); a velocidade eu deixaria como está,
porque prancha 10% mais rápida passa seções que as outras perdem.

## 12. Interpretações e desvios do contrato

- **Multiplicador do combo**: `1 + 0,5 × (famílias diferentes − 1)`, teto ×5. Manobra "Suja" (qualidade < 0,35)
  paga, mas não sobe o multiplicador.
- **Cavada**: só entra quando preparou a manobra seguinte (o contrato diz "vale pouco"; sozinha, aqui, vale zero —
  era a porta do zigue-zague lento).
- **Roundhouse**: o `cutback` é pago quando acontece; se o rebote na espuma completa o roundhouse, sai um segundo
  evento `trick` só com a diferença de pontos.
- **Evento `bonus`** (fora do contrato): saída por cima (+10%) e metade salva no Iniciante.
- **Faixa de pontos** do `variado` e do `excelente`: abaixo do contrato (seção 4).
- **Saída digna** a partir da assistência 0,5 (`ASSIST_EXIT`), não 0,65: assim o nível intermediário inteiro fica
  do mesmo lado da regra.

## 13. O que ficou de fora

- Faixa de 30 000+ / 9,0+ para o robô `excelente` (seção 4).
- Metas de queda sem assistência (seção 7).
- Volta apertada do flip pouco exercitada nas praias de aéreo (seção 10).
- Diferença entre pranchas maior do que a faixa atual permite (seção 11).
- Nada foi testado em aparelho nem com pessoas.

## 14. Recados para quem consome os eventos

- `END_TEXT` em `src/app/tracker.js` não tem a chave `foam` (hoje cai em "Onda completa"). Sugestão:
  `foam: 'A espuma te alcançou'`.
- `warn` novo de `kind: 'tubo'` (`text: 'Tubo à frente'`, com `in`, `dist`, `len`) e de `kind: 'flip'`
  (`text: 'Sem altura para o flip'`, com `airLeft`, `need`).
- `flipStart` (`time`, `fast`, `airLeft`) e `land` (`flipTime`, `flipFast`) carregam a rapidez da volta, para
  animação e som.
- Robôs de vitrine: `makeBot('variado')` e `makeBot('excelente')`, assistência 0,65. Para o vídeo, as praias onde a
  nota do `variado` sai mais alta são Itaúna, Camburi, Bode e Itamambuca; as mais baixas, Conceição e Maresias.
  Escolha a semente olhando a onda: o robô é determinístico, mas eu não assisti às ondas renderizadas — "parecer
  surf de gente boa" foi julgado só pelos números (quedas, manobras por onda, ausência de tremedeira no comando).

## 15. Rodada 3 — jogador casual

### 15.1 O teste

`tests/e2e/jogo-casual.cjs` (da direção) joga na página real, pelo caminho real: toque emulado por CDP →
`InputManager` → `Intent` → simulação. O jogador arrasta um dedo só para a crista até u > 0,8 e para a base até
u < 0,38, com 0,2 s de reação, e nunca usa o segundo dedo. Quatro praias × 3 ondas por nível:

```
node tools/build.mjs --dev --out dist-fisica --serve --port 5187
node tests/e2e/jogo-casual.cjs 5187 arpoador,maresias,macumba,itauna iniciante 3 --verboso
node tests/e2e/jogo-casual.cjs 5187 arpoador,maresias,macumba,itauna intermediario 3 --verboso
node tests/e2e/jogo-pontuacao.cjs 5187 4
```

No teste, "manobras" é o número de eventos `trick` (a cavada conta), "pego pela espuma" é a onda que termina em
`foam` ou `behind`, "queda" é a que termina em `wipeout`. As saídas abaixo são as do teste, sem as linhas de eventos
do `--verboso`. **É Chromium sem tela com toque emulado: nenhum aparelho, ninguém jogando.**

### 15.2 Antes — simulação da rodada 2, controles do começo da rodada 3

Iniciante:

```
arpoador      4.5 s       0 pts  nota 0.2  manobras 0  fim wipeout=landing
arpoador      6.5 s    3250 pts  nota 8.4  manobras 2  fim end=behind
arpoador      6.5 s    2000 pts  nota 7.3  manobras 1  fim end=foam
maresias      5.9 s    2770 pts  nota 8.2  manobras 1  fim end=behind
maresias      6.2 s    2740 pts  nota 7.9  manobras 1  fim end=behind
maresias        7 s    3380 pts  nota 8.8  manobras 2  fim end=behind
macumba        38 s       0 pts  nota 0.0  manobras 0  fim end=closed
macumba        46 s       0 pts  nota 0.2  manobras 0  fim end=closed
macumba      41.2 s       0 pts  nota 0.1  manobras 0  fim end=closed
itauna        7.3 s     600 pts  nota 3.0  manobras 1  fim end=foam
itauna        6.8 s    1070 pts  nota 4.4  manobras 1  fim end=foam
itauna        6.4 s    2260 pts  nota 7.0  manobras 1  fim end=foam

iniciante: duração mediana 6.8 s | pontos médios 1506 | manobras por onda 0.8 | pego pela espuma 67% | quedas 8%
 FALHA duração mediana ≥ 16 s
 FALHA pelo menos 3 manobras por onda, em média
  ok   pelo menos 1.200 pontos por onda, em média
 FALHA pego pela espuma em no máximo 15% das ondas
  ok   quedas em no máximo 10% das ondas
 FALHA nenhum backflip por acidente (o casual nunca usa o segundo dedo)
 FALHA nenhuma onda com nota acima de 7 com menos de 3 manobras
  ok   nenhum toque abriu a pausa
  ok   sem erros de página
```

Intermediário:

```
arpoador      6.4 s    2240 pts  nota 7.7  manobras 1  fim end=foam
arpoador      6.3 s    2110 pts  nota 7.6  manobras 1  fim end=foam
arpoador      6.5 s    2420 pts  nota 8.1  manobras 1  fim end=foam
maresias      6.2 s    1580 pts  nota 6.0  manobras 1  fim end=behind
maresias      6.6 s    2410 pts  nota 7.4  manobras 1  fim end=foam
maresias      6.6 s    2980 pts  nota 8.2  manobras 1  fim end=foam
macumba      36.7 s       0 pts  nota 0.0  manobras 0  fim end=closed
macumba      38.7 s       0 pts  nota 0.0  manobras 0  fim end=closed
macumba      32.1 s       0 pts  nota 0.0  manobras 0  fim end=closed
itauna        7.2 s    1850 pts  nota 6.1  manobras 2  fim end=behind
itauna        7.2 s    1860 pts  nota 5.9  manobras 2  fim end=behind
itauna        6.6 s     730 pts  nota 3.2  manobras 1  fim end=foam

intermediario: duração mediana 6.6 s | pontos médios 1515 | manobras por onda 0.9 | pego pela espuma 75% | quedas 0%
 FALHA duração mediana ≥ 13 s
 FALHA pelo menos 3 manobras por onda, em média
  ok   pelo menos 1.200 pontos por onda, em média
 FALHA pego pela espuma em no máximo 25% das ondas
  ok   quedas em no máximo 30% das ondas
 FALHA nenhum backflip por acidente (o casual nunca usa o segundo dedo)
 FALHA nenhuma onda com nota acima de 7 com menos de 3 manobras
  ok   nenhum toque abriu a pausa
  ok   sem erros de página
```

### 15.3 Controle — simulação da rodada 2 com os controles de agora

O resto da página mudou durante a rodada (a direção avisou que o mapeamento do esquema Direção estava passando
para os eixos reais da tela), então comparar 15.2 com 15.4 mistura dois efeitos. Para separar, montei fora do
repositório uma cópia da página com os cinco arquivos de `src/sim/` que eu mudei (`surfer`, `ride`, `tricks`,
`scoring`, `constants`) na versão da rodada 2 e todo o resto como estava no fim desta rodada, e rodei o mesmo teste:

Iniciante:

```
arpoador     41.8 s    5980 pts  nota 9.8  manobras 5  fim end=closed
arpoador     41.1 s    6180 pts  nota 9.8  manobras 4  fim end=closed
arpoador     38.9 s    5800 pts  nota 9.7  manobras 5  fim end=closed
maresias     17.4 s    7480 pts  nota 9.7  manobras 6  fim end=behind
maresias     19.6 s    7360 pts  nota 9.7  manobras 6  fim end=closed
maresias     18.9 s    7950 pts  nota 9.6  manobras 7  fim end=behind
macumba      28.8 s    2580 pts  nota 7.8  manobras 2  fim end=behind
macumba      40.8 s    2620 pts  nota 8.0  manobras 2  fim end=behind
macumba      38.3 s       0 pts  nota 0.1  manobras 0  fim end=closed
itauna       18.6 s   16260 pts  nota 9.7  manobras 8  fim end=foam
itauna       24.1 s    3965 pts  nota 9.2  manobras 7  fim wipeout=landing
itauna        8.5 s    3200 pts  nota 8.4  manobras 2  fim end=foam

iniciante: duração mediana 28.8 s | pontos médios 5781 | manobras por onda 4.5 | pego pela espuma 50% | quedas 8%
  ok   duração mediana ≥ 16 s
  ok   pelo menos 3 manobras por onda, em média
  ok   pelo menos 1.200 pontos por onda, em média
 FALHA pego pela espuma em no máximo 15% das ondas
  ok   quedas em no máximo 10% das ondas
 FALHA nenhum backflip por acidente (o casual nunca usa o segundo dedo)
 FALHA nenhuma onda com nota acima de 7 com menos de 3 manobras
  ok   nenhum toque abriu a pausa
  ok   sem erros de página
(código de saída 1)
```

Intermediário:

```
arpoador     40.5 s    6460 pts  nota 9.8  manobras 5  fim end=closed
arpoador     38.4 s    6450 pts  nota 9.8  manobras 6  fim end=closed
arpoador     41.4 s    6410 pts  nota 9.8  manobras 6  fim end=closed
maresias     15.4 s       0 pts  nota 9.5  manobras 4  fim wipeout=landing
maresias     12.9 s       0 pts  nota 9.1  manobras 3  fim wipeout=landing
maresias     12.9 s       0 pts  nota 8.9  manobras 3  fim wipeout=landing
macumba      34.7 s   11265 pts  nota 9.6  manobras 23  fim end=behind
macumba      35.5 s    2210 pts  nota 6.7  manobras 2  fim end=closed
macumba      43.6 s    2110 pts  nota 6.6  manobras 2  fim end=closed
itauna       10.9 s       0 pts  nota 8.5  manobras 2  fim wipeout=landing
itauna       35.1 s    2440 pts  nota 7.5  manobras 1  fim end=closed
itauna       34.9 s    6250 pts  nota 9.7  manobras 4  fim end=closed

intermediario: duração mediana 35.1 s | pontos médios 3633 | manobras por onda 5.1 | pego pela espuma 8% | quedas 33%
  ok   duração mediana ≥ 13 s
  ok   pelo menos 3 manobras por onda, em média
  ok   pelo menos 1.200 pontos por onda, em média
  ok   pego pela espuma em no máximo 25% das ondas
 FALHA quedas em no máximo 30% das ondas
 FALHA nenhum backflip por acidente (o casual nunca usa o segundo dedo)
 FALHA nenhuma onda com nota acima de 7 com menos de 3 manobras
  ok   nenhum toque abriu a pausa
  ok   sem erros de página
(código de saída 1)
```

Leitura: com os controles de agora o casual já durava mais do que em 15.2 (não investiguei por quê; a diferença
está fora de `src/sim/`), mas os defeitos continuavam: espuma em metade das ondas do Iniciante, um terço de quedas
no Intermediário (pouso), backflip por acidente com notas de 9,2 a 9,8 em ondas de 4 a 8 manobras, nota acima de 7
com uma ou duas manobras, Macumba com 0 a 2 manobras em cinco das seis ondas, e ondas de 35 a 44 s.

### 15.4 Depois — simulação da rodada 3, controles de agora

Iniciante:

```
arpoador     30.4 s    2840 pts  nota 5.7  manobras 17  fim end=time
arpoador     30.2 s    4155 pts  nota 5.5  manobras 16  fim end=time
arpoador       30 s    2370 pts  nota 5.6  manobras 13  fim end=time
maresias     18.7 s    5420 pts  nota 5.7  manobras 7  fim end=closed
maresias     15.4 s    1900 pts  nota 4.6  manobras 5  fim end=closed
maresias     20.1 s    2010 pts  nota 4.7  manobras 7  fim end=closed
macumba        30 s    1000 pts  nota 2.7  manobras 14  fim end=time
macumba        30 s     960 pts  nota 3.1  manobras 16  fim end=time
macumba        30 s     980 pts  nota 3.0  manobras 16  fim end=time
itauna         30 s    4515 pts  nota 5.7  manobras 13  fim end=time
itauna         30 s    2170 pts  nota 4.6  manobras 10  fim end=time
itauna         30 s    3480 pts  nota 5.1  manobras 7  fim end=time

iniciante: duração mediana 30 s | pontos médios 2650 | manobras por onda 11.8 | pego pela espuma 0% | quedas 0%
  ok   duração mediana ≥ 16 s
  ok   pelo menos 3 manobras por onda, em média
  ok   pelo menos 1.200 pontos por onda, em média
  ok   pego pela espuma em no máximo 15% das ondas
  ok   quedas em no máximo 10% das ondas
  ok   nenhum backflip por acidente (o casual nunca usa o segundo dedo)
  ok   nenhuma onda com nota acima de 7 com menos de 3 manobras
  ok   nenhum toque abriu a pausa
  ok   sem erros de página
(código de saída 0)
```

Intermediário:

```
arpoador       30 s    4260 pts  nota 5.8  manobras 16  fim end=time
arpoador     13.6 s    1460 pts  nota 4.0  manobras 3  fim end=foam
arpoador       30 s    2380 pts  nota 5.5  manobras 14  fim end=time
maresias     20.8 s    1850 pts  nota 5.2  manobras 5  fim end=closed
maresias     24.9 s    3675 pts  nota 5.3  manobras 8  fim end=closed
maresias     22.1 s    3390 pts  nota 5.6  manobras 6  fim end=closed
macumba        30 s    3405 pts  nota 4.7  manobras 20  fim end=time
macumba        30 s    2865 pts  nota 5.6  manobras 11  fim end=time
macumba        30 s    4880 pts  nota 4.6  manobras 20  fim end=time
itauna         22 s    1740 pts  nota 4.4  manobras 5  fim end=closed
itauna       30.5 s    2120 pts  nota 4.7  manobras 9  fim end=time
itauna         30 s    1930 pts  nota 4.5  manobras 7  fim end=time

intermediario: duração mediana 30 s | pontos médios 2830 | manobras por onda 10.3 | pego pela espuma 8% | quedas 0%
  ok   duração mediana ≥ 13 s
  ok   pelo menos 3 manobras por onda, em média
  ok   pelo menos 1.200 pontos por onda, em média
  ok   pego pela espuma em no máximo 25% das ondas
  ok   quedas em no máximo 30% das ondas
  ok   nenhum backflip por acidente (o casual nunca usa o segundo dedo)
  ok   nenhuma onda com nota acima de 7 com menos de 3 manobras
  ok   nenhum toque abriu a pausa
  ok   sem erros de página
(código de saída 0)
```

Regras de ouro na página real (`jogo-pontuacao.cjs 5187 4`; cada célula é pontos (nota) de uma onda):

```
parado    0 (0.17)  0 (0.13)  0 (0)  0 (0.07)  | média 0 nota 0.09
batucada  0 (0.07)  0 (0)  430 (2.47)  0 (0)  | média 108 nota 0.64
ritmo     7620 (7.07)  2535 (4.4)  15570 (6.47)  5570 (5.97)  | média 7824 nota 5.98
  ok   parado: zero ponto em todas as ondas
  ok   parado: nota ≤ 0,5 em todas as ondas
  ok   batucada: média de pontos abaixo da metade de quem surfa no ritmo
  ok   batucada: nota média abaixo de 2,0
  ok   quem surfa no ritmo pontua em pelo menos metade das ondas
  ok   nenhum toque abriu a pausa
  ok   sem erros de página
(código de saída 0)
```

Variação entre execuções. A primeira medição do Iniciante nesta rodada reprovou em quedas (33%: o casual segura o
dedo para baixo no ar e pousava no plano), o que levou ao corte da deriva da seção 12.4 de `fisica.md`. Depois dele
rodei o teste completo três vezes, em versões sucessivas da simulação, e as metas fecharam nas três:

| Execução | Iniciante: espuma | quedas | Intermediário: espuma | quedas | Batucada (pontos / nota) |
|---|---:|---:|---:|---:|---:|
| 1ª | 0% | 0% | 17% | 8% | 158 / 0,89 |
| 2ª | 0% | 8% | 0% | 17% | 0 / 0,04 |
| 3ª (a de cima, simulação final) | 0% | 0% | 8% | 0% | 108 / 0,64 |

A queda de 8% do Iniciante na 2ª era um pouso com o equilíbrio já gasto, que o "pouso poupado" (12.4) passou a
perdoar. Doze ondas por nível é amostra pequena: uma onda vale 8 pontos percentuais, e a meta de quedas do Iniciante
(10%) só comporta uma.

### 15.5 O que mudou nas regras

**A. A espuma.** Física (`fisica.md`, seção 12): a onda espera quem ficou para trás, a espuma empurra e dá de 2 a
3 s para voltar, e a cavada fecha sozinha no pé da onda — tudo proporcional à assistência (cheio no Iniciante,
metade no Intermediário, nada de 0,3 para baixo). Na pontuação: tubo fechado por um empurrão não paga, nenhum tubo
abre durante a janela, e a curva que a assistência faz sozinha não conta como guiar o tubo.

**B. Backflip e coerência dos juízes.**
- O flip exige o segundo dedo (tabela 11.4 de `fisica.md`). Sem ele, puxar para baixo no ar só ajusta a descida.
  O aéreo de um dedo continua: empurrar para cima através do lábio decola e paga como `aereo`.
- **Teto da nota pelo número de manobras** (`SC.NOTA_CAP [0; 5,5; 7,0]`): com uma manobra pontuada a nota não passa
  de 5,5; com duas, de 7,0; de três em diante vale a fórmula inteira. Vale também para cada juiz. A cavada conta
  como manobra, igual ao teste. Os pontos não têm teto: só a nota. (Teste P13.)

**C. Onda de escola paga.**
- **Carve de topo** (`TR.TOPTURN_*`): em face sem lábio para bater, a troca de direção no terço de cima (já depois
  do filtro que exige ter subido a face) vale `carve` (base 360) quando a trajetória vira ≥ 75°, dura ≥ 0,3 s,
  carrega ≥ 1,1 g, entra a ≥ 5 m/s e o dedo não está tremendo (`turnEnd.jitter < 2,0`). Qualidade
  `0,2 + 0,8 × (0,4·ângulo 75→110° + 0,3·g 1,1→2,4 + 0,3·velocidade 5→9 m/s)`.
- Na Macumba, pela página real, o casual do Iniciante recebe na primeira subida `cavada` 100 + `carve` 320–340; na
  segunda, 50–60 + 180–210; na terceira, 30 + 90; daí para baixo (10–20 + 20–60) pela punição de repetição. Total
  de 960 a 1.000 pontos em 30 s para quem só repete a mesma curva. No Intermediário o mesmo jogador chega ao topo
  com mais velocidade, decola e mistura aéreo, rasgada, snap e batida: 2.865 a 4.880 pontos. A cavada sozinha
  continua valendo pouco (≤ 150; teste M16).
- **Teto de 30 s**: a onda termina em pé com `end.reason: 'time'` (aviso "Última seção" 2,5 s antes). Macumba tinha
  38,8 s de onda.
- O zigue-zague nervoso continua em zero (tabela 15.8).

### 15.6 O casual dentro da simulação

Robô `casual` (`src/sim/bots.js`: lê a cada 0,1 s, reage 0,2 s depois, nunca aperta o botão), Arpoador, Maresias,
Macumba e Itaúna × 6 sementes = 24 ondas por linha:

| Assist. | Duração mediana | Pontos (média) | Manobras por onda | Pego pela espuma | Quedas | Backflips | Nota > 7 com < 3 manobras |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 30,0 s | 3030 | 14,4 | 0% | 0% | 0 | 0 |
| 0,65 | 30,0 s | 3000 | 12,5 | 0% | 0% | 0 | 0 |
| 0,3 | 11,3 s | 1283 | 6,6 | 25% | 58% | 0 | 0 |
| 0 | 9,5 s | 836 | 4,8 | 54% | 58% | 0 | 0 |

Com assistência 0,3 e 0 (sem perdão) o mesmo jogador dura 10–11 s e cai em mais da metade das ondas: o perdão é da
assistência, não da onda.

### 15.7 Escada dos robôs depois da rodada 3 — onda de teste de 2 m, 30 sementes

| Bot (assistência) | Pontos: média | p10 | p90 | Nota: média | p10 | p90 | Ondas com queda |
|---|---:|---:|---:|---:|---:|---:|---:|
| parado (1) | 0 | 0 | 0 | 0.07 | 0.0 | 0.1 | 0% |
| reto (1) | 0 | 0 | 0 | 0.07 | 0.0 | 0.1 | 0% |
| aleatório (1) | 563 | 0 | 1620 | 1.83 | 0.1 | 3.8 | 0% |
| aleatório (0,65) | 14 | 0 | 0 | 0.12 | 0.0 | 0.2 | 7% |
| iniciante (1) | 1992 | 1550 | 2390 | 4.38 | 3.8 | 5.2 | 0% |
| iniciante, mãos humanas (1) | 1923 | 1120 | 2805 | 4.37 | 3.2 | 5.3 | 0% |
| pump (0,65) | 2084 | 1440 | 2805 | 4.00 | 3.3 | 4.9 | 0% |
| cavada+batida (0,65) | 4100 | 2460 | 5115 | 5.69 | 5.2 | 6.0 | 0% |
| cavada+batida, mãos humanas (0,65) | 4718 | 2720 | 6100 | 6.01 | 5.4 | 6.7 | 0% |
| aéreo (0,65) | 3076 | 2580 | 3220 | 5.28 | 4.8 | 5.6 | 0% |
| tubo (0,65) | 1111 | 0 | 2320 | 2.93 | 0.0 | 5.7 | 0% |
| variado (0,65) | 10615 | 6990 | 13625 | 7.29 | 6.6 | 7.9 | 0% |
| variado, mãos humanas (0,65) | 8599 | 5470 | 12875 | 6.87 | 5.8 | 8.0 | 0% |
| excelente (0,65) | 17353 | 10680 | 24050 | 9.00 | 8.4 | 9.5 | 0% |
| excelente (0,3) | 16110 | 9360 | 23025 | 9.16 | 8.7 | 9.6 | 0% |
| excelente (0) | 14062 | 8220 | 20365 | 8.85 | 8.1 | 9.3 | 0% |

A ordem pedida se mantém: iniciante 1.992 < cavada+batida 4.100 < variado 10.615 < excelente 17.353 (notas 4,4 <
5,7 < 7,3 < 9,0). Em relação à rodada 2 (seção 4) os valores subiram um pouco (iniciante 1.804 → 1.992,
cavada+batida 3.813 → 4.100, variado 9.476 → 10.615, excelente 14.116 → 17.353) porque com assistência as ondas
duram mais. **Atenção: o aleatório no Iniciante subiu.** Na onda de teste foi de 26 pontos / nota 0,18 para 563 / 1,83; nas
14 praias reais (tabela 15.8), de 19 / 0,21 para **532 / 2,06 — acima do 2,0 que eu usava como régua**. Ele agora
sobrevive 27 s em vez de 6 s (a espuma empurra em vez de encerrar: 1,5 empurrão por onda) e em 27 s de comandos ao
acaso algum acerta: 1,3 manobra por onda, sobretudo floater (18 em 42 ondas, 38% dos pontos) e carve. Nas mesmas
14 praias, no Iniciante, o robô iniciante faz 1.474 / 3,51 e o casual 3.275 / 5,06, então quem surfa continua bem à
frente de quem batuca; mas a folga diminuiu e eu não a recuperei. No Intermediário o aleatório faz 14–35 pontos
(nota 0,1–0,3), e na página real, que roda no nível padrão, a batucada ficou em 0 a 158 pontos de média nas três
execuções (nota 0,04 a 0,89; tabela em 15.4).

As tabelas das seções 4 a 11 são da rodada 2 e não foram regeradas uma a uma.

### 15.8 Zigue-zague e aleatório (14 praias × 3 sementes por linha)

| Robô | Assist. | Pontos | Nota | Ondas com queda | Duração | Manobras por onda |
|---|---:|---:|---:|---:|---:|---|
| zigue-zague 40 ms | 1 | 15 | 0.16 | 0% | 25 s | tailslide 0.0 |
| zigue-zague 320 ms | 1 | 10 | 0.15 | 0% | 25 s | snap 0.0 tailslide 0.0 |
| zigue-zague 500 ms | 1 | 266 | 1.19 | 0% | 26 s | tailslide 0.4 batida 0.1 snap 0.1 carve 0.0 |
| zigue-zague 750 ms | 1 | 2708 | 4.48 | 0% | 25 s | cavada 4.6 carve 2.8 tailslide 2.0 snap 0.4 batida 0.2 aereo 0.2 |
| zigue-zague 1000 ms | 1 | 6094 | 5.90 | 0% | 25 s | cavada 5.0 aereo 2.4 snap 1.6 tailslide 1.4 batida 1.1 carve 1.1 rasgada 0.2 |
| aleatório | 1 | 532 | 2.06 | 0% | 27 s | floater 0.4 carve 0.3 cavada 0.2 rasgada 0.1 tailslide 0.1 aereo 0.1 air-reverse 0.0 |
| cavada+batida | 1 | 3656 | 4.73 | 0% | 25 s | cavada 9.8 batida 5.4 snap 3.2 carve 0.8 tailslide 0.1 rasgada 0.0 |
| variado | 1 | 7092 | 7.47 | 0% | 26 s | cavada 3.0 snap 1.6 aereo 1.0 tubo 0.8 carve 0.5 batida 0.5 roundhouse 0.3 |
| excelente | 1 | 10562 | 8.34 | 0% | 26 s | cavada 2.1 snap 1.1 tubo 0.9 aereo-grab 0.7 air-reverse 0.5 batida 0.5 aereo-360 0.4 |
| zigue-zague 40 ms | 0,65 | 0 | 0.10 | 0% | 24 s | — |
| zigue-zague 320 ms | 0,65 | 7 | 0.14 | 0% | 25 s | tailslide 0.0 |
| zigue-zague 500 ms | 0,65 | 612 | 1.91 | 0% | 25 s | tailslide 0.7 snap 0.4 batida 0.2 tubo 0.0 tubo-profundo 0.0 cavada 0.0 |
| zigue-zague 750 ms | 0,65 | 3125 | 5.32 | 7% | 25 s | cavada 6.4 tailslide 3.9 carve 1.5 batida 0.4 snap 0.3 aereo 0.1 tubo 0.1 |
| zigue-zague 1000 ms | 0,65 | 7114 | 6.34 | 5% | 25 s | cavada 5.7 tailslide 3.0 aereo 2.1 batida 1.9 snap 0.8 carve 0.4 floater 0.2 |
| aleatório | 0,65 | 35 | 0.27 | 43% | 9 s | cutback 0.0 cavada 0.0 rasgada 0.0 carve 0.0 |
| cavada+batida | 0,65 | 3295 | 5.28 | 0% | 26 s | cavada 11.2 batida 8.5 snap 1.6 carve 0.3 tailslide 0.1 |
| variado | 0,65 | 8217 | 7.54 | 0% | 25 s | cavada 3.3 batida 1.6 snap 1.3 tubo 1.0 aereo 0.9 carve 0.3 floater 0.2 |
| excelente | 0,65 | 11209 | 8.54 | 0% | 25 s | cavada 2.2 batida 1.1 tubo 1.0 snap 0.8 aereo-grab 0.7 aereo-360 0.5 air-reverse 0.5 |
| zigue-zague 40 ms | 0 | 0 | 0.10 | 0% | 6 s | — |
| zigue-zague 320 ms | 0 | 0 | 0.10 | 0% | 7 s | — |
| zigue-zague 500 ms | 0 | 104 | 0.73 | 17% | 7 s | tailslide 0.1 cutback 0.1 carve 0.0 |
| zigue-zague 750 ms | 0 | 0 | 0.25 | 55% | 5 s | cavada 0.1 tailslide 0.1 |
| zigue-zague 1000 ms | 0 | 643 | 2.73 | 10% | 5 s | tailslide 0.8 cavada 0.4 carve 0.0 snap 0.0 aereo 0.0 |
| aleatório | 0 | 33 | 0.28 | 7% | 6 s | snap 0.0 cutback 0.0 |
| cavada+batida | 0 | 1095 | 4.79 | 64% | 17 s | cavada 7.2 batida 6.9 tailslide 0.1 snap 0.0 carve 0.0 reentry 0.0 |
| variado | 0 | 7958 | 7.47 | 14% | 24 s | cavada 3.2 batida 2.5 tubo 1.5 aereo 1.0 snap 0.4 tailslide 0.3 floater 0.3 |
| excelente | 0 | 9358 | 8.45 | 17% | 23 s | cavada 2.5 batida 1.7 tubo 1.4 air-reverse 0.7 aereo-360 0.6 aereo-grab 0.5 snap 0.4 |

O zigue-zague de 40 ms e o de 320 ms ficam em 0–15 pontos em todas as assistências. O de 1.000 ms no Iniciante, que
na rodada 2 fazia 0,6 backflip por onda sem querer, não faz mais nenhum.

### 15.9 O que não fechou

- **Teto de 30 s com folga de até ≈ 1 s**: quem está no ar aos 30 s pousa antes de a onda encerrar (na página saíram
  ondas de 30,2 a 30,5 s).
- **O reto para a praia ainda encosta no pé da onda** com assistência (u até −0,03 por 1 a 3 s somados); não vai
  mais para o flat (`fisica.md`, 12.3).
- **Macumba para quem só repete**: 960–1.000 pontos em 30 s no Iniciante, abaixo da média pedida de 1.200 (a média
  das quatro praias fecha com folga). A punição de repetição é a regra existente; mexer nela muda a escada.
- **Aleatório no Iniciante com menos folga**: 532 pontos / nota 2,06 nas 14 praias (era 19 / 0,21), porque agora
  sobrevive a onda inteira (15.7). A regra de ouro da página (batucada no nível padrão) continua fechando.
- **Casual que só faz aéreo**: em Maresias, Arpoador e Itaúna o sobe-e-desce vira uma sequência de aéreos simples
  (740, 520, 340, 200, 80…). Zero backflip, nota 4,6–5,8, mas pouca variedade: falta o jogo ensinar a variar.
- Nada foi testado em aparelho nem com pessoas.

## 16. Rodada 4 — aleatório × habilidade

Pedido da direção: a rodada 3 fez a onda perdoar o casual e com isso afrouxou a regra de ouro — **comando
aleatório não pode superar habilidade**. Meta, por praia e por nível: p95 dos pontos do aleatório abaixo da
**mediana** do casual; média do aleatório ≤ 25 % da média do casual; nota dos juízes do aleatório ≤ 2,0 no p95;
parado e reto para a praia em zero. E, para o casual: variedade (batida, rasgada, cutback, de vez em quando um
aéreo) em vez de fila de aéreos.

As regras estão em `docs/MANOBRAS-E-PONTUACAO.md` §8 e a física em `docs/relatorios/fisica.md` §13.

**Leia 16.12 antes das tabelas.** No fechamento da rodada medi os mesmos robôs com "mãos humanas" (160 ms a mais de
atraso, ruído e erro) e as regras de intenção, do jeito que estavam, tiravam do casual a maior parte das manobras
de topo. Corrigi; as tabelas abaixo são do estado final, já com a correção — que devolveu ao zigue-zague de 1 s por
lado parte do que ele tinha perdido.

### 16.1 Como foi medido

**Tudo aqui é robô na simulação e toque emulado em Chromium sem tela. Ninguém jogou; não há aparelho.**

- Simulação pura, 14 praias, tamanho e condição padrão de cada uma, três níveis (assistência 1 / 0,65 / 0,3).
  "Antes" = `src/sim` da rodada 3 com os robôs novos; "depois" = `src/sim` no fim desta rodada. Mesmas sementes.
- **batucada** — toques, arrastos curtos e o segundo dedo ao acaso a cada 17–200 ms (o roteiro de
  `tests/e2e/jogo-pontuacao.cjs` do lado da simulação). 24 sementes por praia.
- **aleatório** — direção nova a cada 100–300 ms (o robô `random` das rodadas anteriores). 24 sementes.
- **lento** — arrastos longos: o dedo rola devagar de uma direção qualquer para outra a cada 0,6–2,5 s. 24 sementes.
- **dois dedos** — direção ao acaso a cada 0,1–0,6 s e o botão apertado e solto ao acaso. 24 sementes.
- **zigue-zague** — sobe e desce no relógio, sem olhar a onda: 9 cadências (40, 160, 320, 500, 750, 1.000, 1.250,
  1.500 e 2.000 ms por lado) × 2 inclinações para a frente (0 e 0,27) × 3 sementes = 54 ondas por praia.
- **casual** — o robô da rodada 3 (um dedo, sobe até u > 0,8, desce até u < 0,38, 0,2 s de reação), três
  inclinações para a frente (0,05 / 0,27 / 0,4). 24 sementes.
- parado e reto: 2 sementes por praia (não dependem de semente). iniciante, cavada+batida, variado, excelente:
  6 sementes por praia.
- p95 com 24 amostras é o segundo maior valor; com 54, o terceiro.

### 16.2 Resumo por nível — antes → depois

#### Iniciante (assistência 1) — média das 14 praias

| estilo | pontos (antes → depois) | p95, pior praia (antes → depois) | nota p95, pior praia (antes → depois) | praias que fecham: p95 < mediana do casual · média ≤ 25 % · nota p95 ≤ 2,0 (antes → depois) |
|---|---|---|---|---|
| parado | 0 → 0 | 0 → 0 | 0,2 → 0,2 | — |
| reto para a praia | 0 → 0 | 0 → 0 | 0,2 → 0,2 | — |
| batucada | 354 → 63 | 1.845 → 650 | 4,7 → 0,6 | 14 · 14 · 0 → 14 · 14 · 14 |
| aleatório | 701 → 78 | 3.330 → 400 | 7,0 → 0,3 | 10 · 9 · 0 → 14 · 14 · 14 |
| lento | 1.610 → 380 | 8.420 → 2.210 | 8,8 → 5,2 | 2 · 0 · 0 → 14 · 14 · 5 |
| dois dedos | 1.011 → 211 | 4.930 → 1.040 | 8,0 → 0,7 | 3 · 2 · 0 → 14 · 14 · 14 |
| zigue-zague | 1.989 → 987 | 11.725 → 6.380 | 6,7 → 6,0 | 1 · 1 · 0 → 2 · 9 · 0 |
| casual | 3.055 → 4.078 | 12.300 → 9.660 | 8,8 → 6,3 | — |
| iniciante | 1.489 → 1.381 | 4.110 → 5.510 | 5,8 → 6,2 | — |
| cavada+batida | 3.605 → 4.501 | 6.880 → 8.180 | 5,8 → 5,8 | — |
| variado | 7.758 → 9.452 | 22.930 → 22.140 | 9,7 → 9,7 | — |
| excelente | 10.689 → 10.969 | 30.000 → 24.140 | 9,8 → 9,9 | — |

#### Intermediário (0,65) — média das 14 praias

| estilo | pontos (antes → depois) | p95, pior praia (antes → depois) | nota p95, pior praia (antes → depois) | praias que fecham: p95 < mediana do casual · média ≤ 25 % · nota p95 ≤ 2,0 (antes → depois) |
|---|---|---|---|---|
| parado | 0 → 0 | 0 → 0 | 0,2 → 0,2 | — |
| reto para a praia | 0 → 0 | 0 → 0 | 0,2 → 0,2 | — |
| batucada | 100 → 31 | 1.805 → 240 | 4,6 → 0,2 | 14 · 14 · 3 → 14 · 14 · 14 |
| aleatório | 62 → 23 | 900 → 420 | 2,9 → 0,3 | 14 · 14 · 4 → 14 · 14 · 14 |
| lento | 488 → 238 | 3.040 → 1.970 | 6,3 → 4,7 | 11 · 12 · 0 → 14 · 14 · 3 |
| dois dedos | 82 → 61 | 740 → 730 | 3,4 → 1,8 | 14 · 14 · 3 → 14 · 14 · 14 |
| zigue-zague | 2.510 → 1.249 | 11.800 → 9.330 | 7,1 → 6,8 | 0 · 0 · 0 → 0 · 0 · 0 |
| casual | 2.467 → 3.565 | 4.900 → 9.725 | 6,2 → 6,7 | — |
| iniciante | 2.135 → 1.664 | 8.675 → 6.470 | 9,6 → 8,8 | — |
| cavada+batida | 3.129 → 4.427 | 6.495 → 8.675 | 6,7 → 6,3 | — |
| variado | 8.366 → 9.053 | 20.730 → 27.090 | 9,6 → 9,6 | — |
| excelente | 11.491 → 11.979 | 30.700 → 31.975 | 9,9 → 9,9 | — |

#### Avançado (0,3) — média das 14 praias

| estilo | pontos (antes → depois) | p95, pior praia (antes → depois) | nota p95, pior praia (antes → depois) | praias que fecham: p95 < mediana do casual · média ≤ 25 % · nota p95 ≤ 2,0 (antes → depois) |
|---|---|---|---|---|
| parado | 0 → 0 | 0 → 0 | 0,2 → 0,2 | — |
| reto para a praia | 0 → 0 | 0 → 0 | 0,2 → 0,2 | — |
| batucada | 39 → 13 | 530 → 0 | 2,9 → 0,2 | 4 · 11 · 10 → 7 · 14 · 14 |
| aleatório | 36 → 6 | 420 → 50 | 2,5 → 0,2 | 4 · 13 · 11 → 7 · 14 · 14 |
| lento | 365 → 117 | 3.340 → 1.455 | 7,0 → 3,5 | 2 · 2 · 0 → 7 · 13 · 3 |
| dois dedos | 110 → 86 | 1.340 → 1.040 | 5,1 → 3,6 | 4 · 6 · 8 → 7 · 14 · 9 |
| zigue-zague | 564 → 385 | 7.000 → 6.900 | 6,4 → 6,3 | 0 · 1 · 0 → 1 · 11 · 0 |
| casual | 869 → 2.066 | 5.840 → 7.700 | 6,0 → 6,7 | — |
| iniciante | 1.990 → 2.170 | 12.860 → 13.020 | 9,9 → 9,6 | — |
| cavada+batida | 1.670 → 2.745 | 6.200 → 9.700 | 6,2 → 6,9 | — |
| variado | 8.622 → 8.903 | 25.270 → 21.875 | 9,7 → 9,6 | — |
| excelente | 10.778 → 9.349 | 27.840 → 31.120 | 9,9 → 9,8 | — |

Leitura:

- **Batucada, aleatório e dois dedos fecham as três metas nas 14 praias no Iniciante e no Intermediário**
  (antes, no Iniciante, nenhuma praia fechava a da nota). No Avançado os três fecham a média nas 14; batucada e
  aleatório fecham a nota nas 14 e dois dedos em 9; o p95 fecha em 7 — nas outras 7 a mediana do próprio casual é
  zero (ele cai em 54 % das ondas — 16.9) e não há p95 que fique abaixo de zero.
- **Lento** fecha pontos (p95 e média) nas 14 praias nos dois níveis com assistência forte; a **nota p95 não
  fecha** em 9 praias no Iniciante e 11 no Intermediário (16.9).
- **Zigue-zague não fecha.** No agregado das nove cadências: no Iniciante o p95 fecha em 2 praias e a média em 9;
  no Intermediário, em nenhuma. A nota p95 não fecha em nenhuma praia. São as cadências de 0,75 a 1,5 s por lado
  — 16.4 e 16.9.
- Parado e reto: 0 ponto em todas as praias e níveis, antes e depois.
- O casual subiu de 3.055 para 4.078 (Iniciante) e de 2.467 para 3.565 (Intermediário) trocando a fila de aéreos
  por curvas (16.5).

### 16.3 Por praia

Em negrito, o que não fecha a meta (p95 ≥ mediana do casual; nota p95 > 2,0).

#### Iniciante (assistência 1) — por praia (pontos médios por onda, antes → depois; 24 sementes; zigue-zague = 9 cadências × 6 sementes)

| praia | casual (média) | casual (mediana) | batucada | aleatório | lento | dois dedos | zigue-zague | iniciante | cavada+batida | variado | excelente |
|---|---|---|---|---|---|---|---|---|---|---|---|
| cacimba | 2.620 → 4.385 | 2.230 → 3.525 | 389 → 55 | 932 → 100 | 1.764 → 635 | 890 → 224 | 1.766 → 913 | 317 → 345 | 4.031 → 2.928 | 5.462 → 12.038 | 12.932 → 12.628 |
| boldro | 3.680 → 4.802 | 2.520 → 4.100 | 448 → 95 | 684 → 98 | 1.753 → 387 | 1.191 → 229 | 2.357 → 906 | 1.590 → 1.003 | 4.454 → 4.013 | 9.867 → 12.144 | 15.962 → 14.093 |
| bode | 3.511 → 5.800 | 2.780 → 4.950 | 430 → 130 | 745 → 86 | 1.387 → 380 | 907 → 256 | 2.936 → 1.345 | 2.250 → 1.855 | 4.674 → 5.953 | 10.934 → 12.305 | 11.823 → 11.018 |
| conceicao | 3.339 → 4.593 | 2.840 → 4.080 | 417 → 46 | 891 → 69 | 1.598 → 198 | 971 → 178 | 2.180 → 1.327 | 1.785 → 1.616 | 3.882 → 6.089 | 8.713 → 10.763 | 14.434 → 13.823 |
| maresias | 2.750 → 4.256 | 2.330 → 3.525 | 278 → 18 | 565 → 88 | 1.905 → 387 | 1.710 → 289 | 1.925 → 759 | 1.606 → 1.324 | 3.129 → 4.053 | 6.870 → 7.587 | 8.635 → 10.748 |
| itamambuca | 3.014 → 4.489 | 2.530 → 3.810 | 566 → 66 | 934 → 108 | 1.767 → 366 | 874 → 244 | 2.345 → 1.309 | 1.828 → 1.465 | 4.460 → 5.634 | 8.198 → 7.579 | 11.513 → 16.768 |
| camburi | 2.753 → 3.614 | 2.230 → 3.135 | 377 → 81 | 405 → 80 | 1.379 → 436 | 1.399 → 213 | 1.982 → 971 | 1.715 → 1.611 | 3.551 → 3.185 | 7.866 → 9.198 | 15.466 → 11.729 |
| felix | 2.436 → 3.431 | 2.090 → 2.850 | 186 → 73 | 395 → 45 | 1.974 → 544 | 853 → 211 | 1.636 → 745 | 1.472 → 827 | 2.646 → 3.181 | 5.696 → 4.423 | 4.971 → 4.024 |
| praia-grande | 3.219 → 2.426 | 3.050 → 2.245 | 164 → 13 | 420 → 31 | 1.110 → 159 | 478 → 158 | 1.339 → 489 | 540 → 682 | 1.673 → 4.873 | 5.109 → 12.122 | 5.993 → 10.065 |
| arpoador | 3.306 → 3.523 | 3.410 → 3.360 | 358 → 28 | 773 → 65 | 2.039 → 412 | 1.098 → 170 | 2.191 → 1.180 | 1.483 → 723 | 5.064 → 5.882 | 12.085 → 7.692 | 10.308 → 12.518 |
| prainha | 2.900 → 4.612 | 2.480 → 3.960 | 275 → 119 | 1.029 → 95 | 1.582 → 489 | 1.098 → 223 | 2.542 → 1.258 | 2.140 → 2.948 | 4.172 → 4.812 | 8.871 → 11.634 | 11.248 → 12.345 |
| grumari | 2.421 → 4.097 | 2.310 → 3.390 | 411 → 20 | 1.016 → 97 | 1.371 → 276 | 1.079 → 260 | 1.815 → 913 | 1.483 → 1.910 | 3.688 → 3.043 | 7.191 → 5.276 | 9.189 → 8.289 |
| macumba | 2.592 → 1.490 | 2.445 → 1.360 | 231 → 43 | 228 → 36 | 1.079 → 145 | 343 → 93 | 485 → 348 | 292 → 347 | 1.035 → 4.091 | 3.573 → 10.763 | 2.820 → 4.970 |
| itauna | 4.233 → 5.569 | 2.840 → 4.920 | 426 → 88 | 803 → 98 | 1.827 → 500 | 1.264 → 200 | 2.351 → 1.355 | 2.344 → 2.672 | 4.013 → 5.273 | 8.173 → 8.803 | 14.353 → 10.548 |

#### Iniciante (assistência 1) — por praia, depois: p95 dos pontos de cada aleatório × mediana do casual, e nota p95

| praia | mediana do casual | batucada p95 · nota | aleatório p95 · nota | lento p95 · nota | dois dedos p95 · nota | zigue-zague p95 · nota |
|---|---|---|---|---|---|---|
| cacimba | 3.525 | 180 · 0,3 | 150 · 0,3 | 2.210 · **5,2** | 830 · 0,6 | **3.885** · **5,3** |
| boldro | 4.100 | 650 · 0,5 | 180 · 0,2 | 1.020 · **2,7** | 780 · 0,6 | 3.525 · **5,0** |
| bode | 4.950 | 590 · 0,6 | 200 · 0,3 | 890 · **2,1** | 1.005 · 0,6 | **5.940** · **6,0** |
| conceicao | 4.080 | 150 · 0,2 | 180 · 0,2 | 730 · 0,8 | 610 · 0,6 | **5.280** · **6,0** |
| maresias | 3.525 | 70 · 0,2 | 170 · 0,3 | 1.110 · **3,0** | 850 · 0,7 | 2.985 · **4,8** |
| itamambuca | 3.810 | 260 · 0,3 | 230 · 0,2 | 1.530 · **2,9** | 1.020 · 0,6 | **5.240** · **5,7** |
| camburi | 3.135 | 520 · 0,5 | 130 · 0,2 | 2.190 · **2,6** | 820 · 0,6 | **3.530** · **5,7** |
| felix | 2.850 | 460 · 0,4 | 110 · 0,2 | 2.185 · **4,2** | 630 · 0,6 | **3.390** · **5,0** |
| praia-grande | 2.245 | 50 · 0,1 | 110 · 0,2 | 610 · 0,7 | 720 · 0,6 | **2.640** · **4,6** |
| arpoador | 3.360 | 100 · 0,2 | 120 · 0,2 | 1.385 · 1,3 | 750 · 0,5 | **6.140** · **5,8** |
| prainha | 3.960 | 600 · 0,5 | 170 · 0,2 | 2.025 · **3,9** | 710 · 0,6 | **5.580** · **6,0** |
| grumari | 3.390 | 60 · 0,2 | 400 · 0,2 | 1.310 · 1,5 | 1.040 · 0,6 | **3.980** · **5,6** |
| macumba | 1.360 | 160 · 0,2 | 130 · 0,2 | 480 · 0,7 | 420 · 0,6 | **1.995** · **3,8** |
| itauna | 4.920 | 390 · 0,5 | 170 · 0,3 | 2.010 · **2,3** | 820 · 0,6 | **6.380** · **5,8** |

#### Intermediário (0,65) — por praia (pontos médios por onda, antes → depois; 24 sementes; zigue-zague = 9 cadências × 6 sementes)

| praia | casual (média) | casual (mediana) | batucada | aleatório | lento | dois dedos | zigue-zague | iniciante | cavada+batida | variado | excelente |
|---|---|---|---|---|---|---|---|---|---|---|---|
| cacimba | 2.565 → 4.296 | 1.990 → 3.375 | 39 → 30 | 0 → 7 | 677 → 287 | 30 → 13 | 2.805 → 1.214 | 582 → 463 | 3.653 → 2.851 | 8.581 → 6.993 | 10.788 → 10.704 |
| boldro | 2.168 → 3.870 | 2.070 → 3.220 | 26 → 73 | 0 → 10 | 513 → 322 | 0 → 0 | 3.326 → 1.128 | 2.743 → 1.148 | 2.758 → 3.673 | 9.186 → 9.668 | 9.738 → 11.673 |
| bode | 2.802 → 4.570 | 2.290 → 3.745 | 9 → 27 | 31 → 18 | 394 → 256 | 28 → 27 | 3.068 → 1.549 | 3.928 → 2.178 | 3.462 → 5.053 | 10.989 → 8.767 | 10.213 → 11.442 |
| conceicao | 2.617 → 3.380 | 2.500 → 3.040 | 47 → 3 | 58 → 26 | 554 → 142 | 142 → 68 | 2.726 → 1.512 | 2.144 → 2.071 | 3.611 → 4.309 | 9.412 → 10.795 | 16.650 → 18.096 |
| maresias | 2.220 → 3.808 | 2.170 → 3.170 | 115 → 55 | 23 → 11 | 395 → 232 | 0 → 15 | 2.410 → 1.027 | 1.483 → 940 | 2.704 → 5.150 | 7.459 → 8.481 | 9.631 → 8.530 |
| itamambuca | 2.517 → 3.892 | 2.320 → 2.660 | 181 → 28 | 130 → 62 | 515 → 217 | 106 → 65 | 2.444 → 1.375 | 3.969 → 2.860 | 3.338 → 5.443 | 9.068 → 8.809 | 15.490 → 16.912 |
| camburi | 2.100 → 3.564 | 1.910 → 3.510 | 145 → 30 | 79 → 4 | 476 → 268 | 132 → 117 | 2.517 → 1.091 | 2.003 → 2.296 | 2.275 → 4.293 | 7.503 → 6.983 | 9.451 → 11.672 |
| felix | 1.935 → 2.656 | 1.970 → 2.265 | 99 → 30 | 52 → 33 | 530 → 364 | 146 → 103 | 2.136 → 802 | 2.146 → 1.126 | 2.868 → 4.158 | 3.840 → 5.813 | 6.574 → 6.386 |
| praia-grande | 3.097 → 2.461 | 3.075 → 2.115 | 123 → 4 | 86 → 29 | 354 → 114 | 98 → 110 | 1.621 → 869 | 848 → 652 | 3.278 → 3.875 | 8.423 → 11.687 | 10.704 → 14.419 |
| arpoador | 2.648 → 4.246 | 2.450 → 3.465 | 282 → 33 | 121 → 57 | 568 → 217 | 123 → 83 | 2.962 → 1.592 | 2.013 → 1.394 | 3.471 → 5.218 | 8.163 → 11.758 | 19.223 → 18.033 |
| prainha | 1.978 → 3.406 | 2.160 → 3.080 | 103 → 29 | 56 → 8 | 407 → 233 | 67 → 70 | 2.694 → 1.869 | 2.143 → 2.639 | 3.007 → 5.168 | 10.469 → 13.816 | 11.251 → 9.858 |
| grumari | 2.596 → 3.208 | 2.220 → 2.890 | 41 → 3 | 26 → 5 | 457 → 302 | 92 → 100 | 2.363 → 1.193 | 1.749 → 2.102 | 3.368 → 3.895 | 8.254 → 7.283 | 9.761 → 9.563 |
| macumba | 2.841 → 2.252 | 2.570 → 2.020 | 145 → 37 | 65 → 17 | 406 → 180 | 132 → 70 | 1.034 → 739 | 480 → 653 | 2.483 → 2.925 | 5.397 → 8.649 | 5.573 → 5.976 |
| itauna | 2.458 → 4.299 | 2.350 → 3.490 | 48 → 46 | 146 → 34 | 592 → 191 | 50 → 18 | 3.029 → 1.525 | 3.661 → 2.775 | 3.531 → 5.964 | 10.373 → 7.243 | 15.828 → 14.446 |

#### Intermediário (0,65) — por praia, depois: p95 dos pontos de cada aleatório × mediana do casual, e nota p95

| praia | mediana do casual | batucada p95 · nota | aleatório p95 · nota | lento p95 · nota | dois dedos p95 · nota | zigue-zague p95 · nota |
|---|---|---|---|---|---|---|
| cacimba | 3.375 | 240 · 0,2 | 30 · 0,2 | 1.480 · **4,0** | 0 · 0,4 | **4.875** · **5,8** |
| boldro | 3.220 | 90 · 0,2 | 80 · 0,2 | 1.970 · **4,2** | 0 · 1,1 | **4.960** · **6,1** |
| bode | 3.745 | 90 · 0,2 | 60 · 0,2 | 1.410 · **4,3** | 250 · 1,7 | **8.690** · **6,6** |
| conceicao | 3.040 | 20 · 0,1 | 130 · 0,2 | 540 · 1,8 | 670 · 0,5 | **7.825** · **6,2** |
| maresias | 3.170 | 150 · 0,2 | 90 · 0,2 | 1.050 · **3,9** | 0 · 1,8 | **3.995** · **5,6** |
| itamambuca | 2.660 | 20 · 0,2 | 420 · 0,3 | 670 · **2,7** | 690 · 0,5 | **5.620** · **6,4** |
| camburi | 3.510 | 220 · 0,2 | 40 · 0,2 | 1.190 · **4,7** | 400 · 0,5 | **4.380** · **5,9** |
| felix | 2.265 | 180 · 0,2 | 50 · 0,2 | 1.470 · **4,6** | 690 · 1,1 | **3.795** · **5,7** |
| praia-grande | 2.115 | 30 · 0,1 | 260 · 0,2 | 550 · 1,4 | 730 · 0,7 | **4.460** · **5,5** |
| arpoador | 3.465 | 70 · 0,2 | 400 · 0,3 | 770 · **2,7** | 590 · 0,6 | **6.755** · **6,3** |
| prainha | 3.080 | 120 · 0,2 | 50 · 0,2 | 810 · **3,1** | 490 · 1,0 | **9.330** · **6,8** |
| grumari | 2.890 | 20 · 0,2 | 30 · 0,2 | 910 · **3,6** | 710 · 0,6 | **5.880** · **6,1** |
| macumba | 2.020 | 40 · 0,2 | 100 · 0,2 | 870 · 1,7 | 520 · 0,7 | **2.675** · **4,8** |
| itauna | 3.490 | 70 · 0,2 | 70 · 0,2 | 950 · **3,1** | 0 · 0,4 | **6.030** · **6,3** |

#### Avançado (0,3) — por praia (pontos médios por onda, antes → depois; 24 sementes; zigue-zague = 9 cadências × 6 sementes)

| praia | casual (média) | casual (mediana) | batucada | aleatório | lento | dois dedos | zigue-zague | iniciante | cavada+batida | variado | excelente |
|---|---|---|---|---|---|---|---|---|---|---|---|
| cacimba | 0 → 1.293 | 0 → 0 | 0 → 0 | 0 → 2 | 482 → 154 | 60 → 60 | 93 → 18 | 1.029 → 1.305 | 0 → 1.154 | 5.428 → 5.430 | 12.113 → 8.821 |
| boldro | 69 → 457 | 0 → 0 | 29 → 0 | 0 → 1 | 349 → 133 | 50 → 50 | 16 → 0 | 700 → 998 | 0 → 372 | 8.697 → 5.828 | 7.583 → 8.009 |
| bode | 265 → 920 | 0 → 0 | 0 → 23 | 31 → 12 | 379 → 138 | 53 → 53 | 202 → 51 | 4.248 → 968 | 0 → 0 | 15.113 → 6.817 | 7.601 → 6.092 |
| conceicao | 1.193 → 2.367 | 1.390 → 2.700 | 21 → 0 | 73 → 6 | 303 → 49 | 180 → 105 | 829 → 712 | 1.717 → 3.295 | 1.973 → 2.622 | 6.769 → 12.105 | 15.131 → 13.669 |
| maresias | 51 → 2.372 | 0 → 2.780 | 23 → 0 | 10 → 2 | 343 → 133 | 57 → 57 | 98 → 0 | 1.044 → 1.336 | 0 → 2.142 | 6.408 → 7.022 | 6.508 → 4.593 |
| itamambuca | 610 → 1.835 | 0 → 0 | 22 → 26 | 35 → 3 | 385 → 156 | 177 → 105 | 423 → 371 | 2.463 → 4.625 | 998 → 1.153 | 10.296 → 10.458 | 17.251 → 10.020 |
| camburi | 67 → 957 | 0 → 0 | 112 → 22 | 0 → 11 | 235 → 109 | 75 → 74 | 195 → 122 | 2.390 → 2.628 | 1.735 → 2.938 | 8.178 → 8.971 | 11.098 → 6.948 |
| felix | 425 → 2.371 | 0 → 2.740 | 21 → 22 | 31 → 10 | 264 → 129 | 123 → 121 | 540 → 521 | 4.154 → 622 | 1.848 → 3.366 | 6.139 → 9.014 | 5.953 → 5.856 |
| praia-grande | 3.559 → 3.481 | 3.295 → 3.375 | 90 → 0 | 83 → 1 | 316 → 75 | 162 → 99 | 1.635 → 985 | 1.590 → 2.108 | 4.903 → 4.883 | 12.624 → 12.095 | 10.839 → 14.213 |
| arpoador | 1.044 → 2.789 | 1.030 → 3.360 | 104 → 24 | 37 → 3 | 533 → 116 | 158 → 95 | 1.067 → 782 | 2.154 → 4.522 | 1.847 → 4.067 | 5.923 → 8.470 | 10.587 → 8.583 |
| prainha | 393 → 1.569 | 0 → 0 | 0 → 24 | 24 → 10 | 366 → 151 | 127 → 126 | 381 → 383 | 1.869 → 1.763 | 1.562 → 2.570 | 9.591 → 8.869 | 15.057 → 11.289 |
| grumari | 557 → 2.277 | 0 → 2.115 | 0 → 11 | 34 → 3 | 383 → 112 | 130 → 111 | 922 → 368 | 1.035 → 2.440 | 2.741 → 4.663 | 9.997 → 11.090 | 8.666 → 9.244 |
| macumba | 3.767 → 4.515 | 4.140 → 4.050 | 93 → 1 | 101 → 5 | 295 → 58 | 127 → 92 | 1.351 → 1.010 | 793 → 1.599 | 3.998 → 4.485 | 6.348 → 7.295 | 11.953 → 11.826 |
| itauna | 170 → 1.715 | 0 → 0 | 27 → 35 | 48 → 14 | 479 → 125 | 60 → 60 | 148 → 62 | 2.668 → 2.174 | 1.775 → 4.010 | 9.199 → 11.184 | 10.548 → 11.718 |

#### Avançado (0,3) — por praia, depois: p95 dos pontos de cada aleatório × mediana do casual, e nota p95

| praia | mediana do casual | batucada p95 · nota | aleatório p95 · nota | lento p95 · nota | dois dedos p95 · nota | zigue-zague p95 · nota |
|---|---|---|---|---|---|---|
| cacimba | 0 | **0** · 0,2 | **0** · 0,1 | **800** · **3,5** | **0** · 0,2 | **0** · **5,2** |
| boldro | 0 | **0** · 0,2 | **0** · 0,1 | **700** · **3,3** | **0** · 0,2 | **0** · **4,7** |
| bode | 0 | **0** · 0,2 | **50** · 0,2 | **750** · **2,8** | **0** · 0,2 | **530** · **4,7** |
| conceicao | 2.700 | 0 · 0,1 | 40 · 0,1 | 300 · 1,2 | 1.040 · **2,2** | **4.200** · **6,3** |
| maresias | 2.780 | 0 · 0,2 | 0 · 0,1 | 650 · **3,0** | 0 · 0,2 | 0 · **4,9** |
| itamambuca | 0 | **0** · 0,2 | **20** · 0,1 | **1.455** · **3,1** | **310** · 1,8 | **3.840** · **5,9** |
| camburi | 0 | **0** · 0,2 | **30** · 0,2 | **640** · **2,2** | **150** · 0,5 | **0** · **5,2** |
| felix | 2.740 | 0 · 0,2 | 40 · 0,2 | 730 · **3,0** | 330 · 1,9 | **4.745** · **5,9** |
| praia-grande | 3.375 | 0 · 0,1 | 0 · 0,1 | 420 · 2,0 | 680 · **3,6** | **6.900** · **6,2** |
| arpoador | 3.360 | 0 · 0,2 | 20 · 0,1 | 1.275 · **2,8** | 370 · **2,1** | **5.350** · **6,3** |
| prainha | 0 | **0** · 0,2 | **20** · 0,2 | **760** · **3,0** | **360** · 2,0 | **3.525** · **5,7** |
| grumari | 2.115 | 0 · 0,2 | 20 · 0,1 | 770 · **3,0** | 650 · **2,9** | **3.535** · **5,9** |
| macumba | 4.050 | 0 · 0,1 | 40 · 0,1 | 320 · 1,9 | 530 · **3,0** | **5.280** · **5,6** |
| itauna | 0 | **0** · 0,2 | **50** · 0,2 | **640** · **2,9** | **0** · 0,2 | **0** · **5,3** |

### 16.4 Zigue-zague por cadência

| cadência | Iniciante | Intermediário | Avançado |
|---|---|---|---|
| 40 ms | 7 → 7 (0,1) | 8 → 8 (0,1) | 0 → 0 (0,1) |
| 160 ms | 0 → 0 (0,1) | 17 → 17 (0,2) | 0 → 0 (0,1) |
| 320 ms | 5 → 5 (0,1) | 3 → 1 (0,1) | 0 → 0 (0,1) |
| 500 ms | 197 → 77 (0,2) | 477 → 141 (0,3) | 28 → 11 (0,1) |
| 750 ms | 1.857 → 602 (2,3) | 2.998 → 821 (2,7) | 554 → 64 (0,5) |
| 1000 ms | 5.701 → 2.976 (4,4) | 7.007 → 3.942 (5,3) | 2.077 → 1.853 (3,3) |
| 1250 ms | 4.830 → 3.271 (4,4) | 5.584 → 3.658 (5,1) | 908 → 1.229 (4,9) |
| 1500 ms | 3.242 → 1.269 (3,0) | 3.712 → 2.166 (4,2) | 829 → 283 (2,6) |
| 2000 ms | 2.065 → 676 (2,5) | 2.781 → 486 (1,7) | 681 → 23 (0,2) |

Até 0,32 s por lado o zigue-zague não é nada (≤ 17 pontos); em 0,5 s faz 77 / 141. Em 2 s por lado caiu 67–83 %;
em 1,5 s, 61 % no Iniciante e 42 % no Intermediário. **Em 1 e 1,25 s por lado continua pontuando**: 2.976 e 3.271
no Iniciante (eram 5.701 e 4.830; o casual faz 4.078), 3.942 e 3.658 no Intermediário (eram 7.007 e 5.584; o casual
faz 3.565 — **o zigue-zague fica acima dele**). Medido nessa cadência: `turnEnd.own` ≈ 1 e `state.control` ≈ 1 — o
dedo segura cada direção por 1 s e a prancha faz o que ele pede; a assistência só acerta a fase. São os mesmos
comandos de quem faz cavada+batida olhando a onda. O teste I3b trava o que dá para travar: fica abaixo do robô de
cavada+batida e abaixo da metade do variado.

Antes do ajuste das mãos humanas (16.12) essas cadências estavam mais baixas — 1 s: 2.843 / 3.611; 1,25 s: 1.758 /
1.884; 1,5 s: 520 / 973 — e a meta da média fechava em 13 praias no Iniciante e 4 no Intermediário (agora 9 e 0).
A folga de reação que devolve as curvas a quem tem mão lenta devolve também ao metrônomo lento: os dois chegam
atrasados ao lábio do mesmo jeito.

### 16.5 Variedade do casual

| nível | cavada | batida | rasgada | carve | snap | aéreo | manobras/onda | quedas | pego pela espuma |
|---|---|---|---|---|---|---|---|---|---|
| Iniciante (assistência 1) | 4,6 → 7,7 | 0,1 → 2,1 | 0,1 → 1,7 | 1,0 → 3,0 | 0,0 → 0,6 | 7,1 → 0,8 | 13,0 → 16,0 | 1 % → 1 % | 0 % → 0 % |
| Intermediário (0,65) | 3,1 → 6,7 | 0,1 → 2,6 | 0,1 → 0,8 | 0,4 → 1,6 | 0,0 → 1,2 | 6,3 → 1,0 | 10,1 → 13,9 | 4 % → 1 % | 3 % → 0 % |
| Avançado (0,3) | 1,5 → 5,5 | 0,0 → 3,8 | 0,1 → 1,0 | 0,0 → 0,3 | 0,0 → 0,6 | 3,4 → 0,6 | 5,2 → 11,7 | 69 % → 54 % | 18 % → 6 % |

No teste de página (toque emulado, 12 ondas por nível em Arpoador, Maresias, Macumba e Itaúna), por onda:
Iniciante — cavada 7,0 · carve 2,2 · rasgada 2,2 · batida 1,4 · snap 0,9 · aéreo 0,7 · tail slide 0,1;
Intermediário — cavada 8,2 · batida 3,2 · snap 2,8 · rasgada 0,8 · carve 0,8 · aéreo 0,4 · tail slide 0,1. Nenhum
backflip.
O carve aqui é a virada de topo pequena (38–75° no Iniciante) de quem chega atrasado ao lábio (16.12).

**Cutback: o casual não tira nenhum**, nem antes nem depois. Cutback pede sair do ombro em direção ao curl e voltar;
quem só sobe e desce na mesma linha não faz essa trajetória, e o reconhecedor não inventa. O robô de cutback
continua tirando o dele em todos os níveis (teste I7).

### 16.6 Escada dos robôs — onda de teste de 2 m (`PEAKS.dev`), 30 sementes, pontos médios

| assistência | iniciante | cavada+batida | variado | excelente |
|---|---|---|---|---|
| 1 (antes → depois) | 1.992 → 2.202 | 2.874 → 6.325 | 7.804 → 11.092 | 12.635 → 14.687 |
| 0,65 | 2.151 → 2.881 | 4.100 → 4.917 | 10.615 → 12.176 | 17.353 → 21.367 |
| 0,3 | 1.622 → 2.995 | 2.841 → 3.831 | 8.422 → 10.452 | 16.110 → 17.835 |
| 0 (Profissional) | 491 → 491 | 2.458 → 2.458 | 7.917 → 7.917 | 14.062 → 14.062 |

Na definição do teste M9 (iniciante com assistência 1, os outros com 0,65): **2.202 < 4.917 < 12.176 < 21.367**
(rodada 3: 1.992 < 4.100 < 10.615 < 17.353). Razões entre degraus: 2,2 · 2,5 · 1,8 (eram 2,1 · 2,6 · 1,6).
O degrau de cavada+batida no Iniciante mais que dobrou (2.874 → 6.325). Isolei as duas causas: sem o piso da
curva repetida a mesma escada dá 2.198 < 5.230 < 10.596 < 14.421 no Iniciante e 2.880 < 4.468 < 11.995 < 21.302
no Intermediário — ou seja, +2.356 vêm da física (subir reto agora bate no lábio em vez de decolar) e +1.095 do
piso. O Profissional é idêntico à rodada 3 (mesmo hash dos pontos em 546 ondas).

### 16.7 Macumba no Iniciante

A queixa: quem repete a mesma virada fazia 960–1.000 pontos em 30 s, abaixo da meta de 1.200. A tabela de
repetição (×1 · 0,7 · 0,45 · 0,25 · 0,1) derrubava a sexta rasgada a 10 % numa onda que só deixa fazer rasgada.
Regra nova: **piso de repetição para a curva** (cavada, carve, rasgada, snap, batida) de 0,40 no Iniciante e 0,16
no Intermediário; do Avançado para baixo, e para aéreo, tubo, floater e cutback em todos os níveis, a tabela
continua inteira (P1 segue passando).

| Macumba, casual | antes do piso | com o piso | estado final (com 16.12) |
|---|---|---|---|
| página, Iniciante, 3 ondas | 1.000 · 840 · 820 | 2.140 · 1.170 · 2.190 e 1.390 · 1.160 · 1.450 (duas rodadas) | 1.280 · 1.880 · 1.410 |
| página, Intermediário, 3 ondas | — (não rodei antes do piso) | 1.310 · 1.190 · 2.910 e 1.150 · 1.490 · 1.170 | 2.275 · 2.275 · 1.180 |
| simulação, Iniciante, 18 ondas (3 inclinações × 6 sementes) | média 1.401, mínimo 1.000 | média 1.687, mínimo 1.100 | média 1.727, mínimo 1.100 |
| simulação, Intermediário, 18 ondas | média 2.509, mínimo 970 | média 2.622, mínimo 1.060 | média 2.635, mínimo 1.060 |

A média passa de 1.200 em todas as rodadas; **onda a onda, não**: somando as quatro rodadas de página que fiz
depois do piso, 3 de 12 ondas no Iniciante e 6 de 12 no Intermediário ficaram entre 1.110 e 1.190 (na última
rodada: nenhuma no Iniciante, uma no Intermediário). Na tabela de 24 sementes (16.3) o casual de Macumba no
Iniciante caiu de 2.592 para 1.490: os 2.592 eram a fila de aéreos.
A escada não se desmontou: no Iniciante cavada+batida 6.325 < variado 11.092 < excelente 14.687.

### 16.8 Floater (QA-06) e as lições

O que travava: (a) a onda da lição não tinha seção fechando — a frente do app já pôs o roteiro
`['parede','fechada', …]` em Conceição, vento lateral, semente 1505, e **isso sozinho já deixa o robô `floater`
concluir, mesmo com a física da rodada 3** (floater pago aos 9 s nos quatro níveis); (b) com assistência, quem
apontava para a crista com o dedo mais em pé que uns 40° não entrava no floater (a diagonal exigida era a do
Profissional). Agora a diagonal aceita vai de 35° (Profissional) a 50° (Iniciante), e só entra quem aponta para a
crista.

Onda da lição montada como o app monta, robôs:

- Seções: parede 31 m · fechada 13 m · parede 38 m · fechada 14 m · parede 43 m · fechada 11 m; avisos "Seção
  fechando" aos 2,6 · 8,7 · 16 · 24 s.
- Robô `floater`: floater pago aos 9 s nos quatro níveis (1.040 / 630 / 660 / 660 pontos).
- Quem segue a dica (dedo a um ângulo fixo acima da linha, começando 0–2 s depois do aviso; 6 sementes × 5
  atrasos = 30 por ângulo), floaters pagos, rodada 3 → agora. Iniciante: 10–30° 28–30 → 28–30; 40° 18 → 27;
  50° 2 → 28; 60° 2 → 28; 75° 7 → 28; 90° 1 → 27. Intermediário: 10° 30 → 30; 20° 24 → 24; 30° 20 → 20;
  **40° 24 → 17 (piorou)**; 50° 0 → 27; 60° 1 → 28; 75° 1 → 28; 90° 0 → 28.
- Parado, com o dedo para baixo ou reto para a frente: nenhum `floaterIn` nessa onda, antes e agora.
- **No Avançado e no Profissional a onda da lição acaba por volta dos 11 s**: dá uma tentativa, talvez duas.

Roteiro que a lição deve pedir: o que já está em `src/app/lessons.js` serve. Se a frente do app quiser mais
tentativas nos níveis sem assistência, o caminho é alongar a primeira parede (mais tempo para pegar velocidade),
não acrescentar seções.

As outras lições, com os robôs de cada uma: aéreo (Maresias) — 7 aéreos, o primeiro aos 4 s, em todos os níveis;
cutback, tubo e cavada — concluídas pelos robôs em todos os níveis. Na lição da cavada o **casual** tira a
primeira cavada aos 4 s no Iniciante, no Intermediário e no Avançado (antes do ajuste de 16.12, no Intermediário
ela só saía aos 19 s).

### 16.9 O que não fechou

1. **Zigue-zague de 0,75–1,5 s por lado.** No agregado das nove cadências, o p95 fica abaixo da mediana do casual
   em 2 de 14 praias no Iniciante e em 0 de 14 no Intermediário; a média ≤ 25 % fecha em 9 e em 0; a nota p95 não
   fecha em nenhuma. Em 1 s por lado faz 2.976 / 3.942 pontos (nota média 4,4 / 5,3) — abaixo do casual no
   Iniciante (4.078), **acima** dele no Intermediário (3.565). Não inventei detector de metrônomo: puniria também
   quem surfa cadenciado, e eu não teria como testar isso sem gente jogando. **Esta meta piorou com o ajuste de
   16.12** (antes dele a média fechava em 13 e 4 praias): escolhi a mão humana lenta contra o metrônomo lento, e a
   direção pode preferir o contrário — a troca está em três constantes (`OWN_GRACE1`, `OWN_HOLD`, `TURN_MIN_EASY`).
2. **Nota do dedo lento.** Pontos fecham (380 e 238 por onda; p95 abaixo da mediana do casual nas 14 praias). A
   nota p95 chega a 5,2 (Iniciante) e 4,7 (Intermediário): em 1 onda de 24 o dedo lento calha de fazer 5–8 s de
   surfe de verdade (cavada, batida, rasgada em sequência, com o dedo no lugar certo). A nota média é 0,6.
3. **Avançado (0,3).** O controle quase não age ali (há pouca assistência para medir). O casual cai em 54 % das
   ondas (era 69 %), com mediana zero em 7 das 14 praias; dois dedos e lento têm nota p95 de 3,6 e 3,5.
4. **Cutback para o casual**: não acontece (16.5).
5. **Mãos humanas, o que ficou abaixo da rodada 3** (16.12): no Intermediário o casual ainda tem buraco de 8 s ou
   mais sem manobra em 21 de 64 ondas (rodada 3: 8); o excelente com mãos humanas faz 5.927 no Iniciante (rodada 3:
   7.738) e 5.212 no Intermediário (5.726); o robô iniciante, 1.052 e 1.490 (1.790 e 1.737).
6. **Depois de um empurrão da espuma** o controle leva 5–7 s para voltar (p90 até 9,7 s). Com mãos humanas
   simuladas, o variado é empurrado em 12 de 84 ondas no Iniciante e as manobras dos 8 s seguintes saem com
   controle médio 0,37. Testei contar o empurrão pela metade ou não contar (medido antes do ajuste de 16.12): o
   variado ganha 3 pontos por onda e o dedo lento sobe de 359 para 392 / 481 (dois dedos: 191 → 233 / 381).
   Fiquei com o empurrão contando cheio.
7. **Macumba**: a média passa, mas nem toda onda chega a 1.200 (16.7).
8. **Custo para quem pilota.** O fator de comando da nota tira 25 % da nota do excelente com mãos humanas
   simuladas na pior de vinte ondas (8 % do variado); na mediana, nada (`fisica.md` 13.3).
9. **Robô `pump`** (sobe e desce em arcos entre 30 % e 75 % da face, lendo a onda) sempre pontuou nas praias
   reais, apesar do princípio "bombando: zero ponto": 2.835 / 3.437 / 3.369 por onda na rodada 3 e 3.493 no
   Profissional (igual hoje). Com as regras novas subiu para 4.413 / 4.418 / 4.135. Ele faz cavada e batida de
   verdade; fica registrado porque não estava na lista de metas e subiu.
10. **O casual da página pontua bem mais que na rodada 3**: 4.415 no Iniciante e 4.485 no Intermediário (rodada
    3: 2.650 e 2.830; antes do ajuste de 16.12, nesta rodada: 2.925–3.185 e 2.421–2.889). O robô da página reage
    devagar, como mão humana; agora cada subida dele vira cavada + manobra de topo dentro da janela do combo, o
    combo quase não fecha e o multiplicador sobe: o total da rodada é 1,7 × a soma dos pontos das manobras (era
    1,2–1,3 ×). A nota foi de 3,0 a 6,5. Não mexi no combo. Efeito colateral que vi uma vez, numa rodada anterior
    (16.12, item 5): uma onda do Intermediário com 17 manobras num combo só caiu no lábio aos 18 s e ficou com
    0 ponto — a regra de perder o combo aberto na queda é antiga, mas agora o combo aberto pode ser a onda inteira.
11. **Avançado, robô de cavada+batida: duas batidas seguidas sem cavada no meio**, a menos de 1,5 s uma da outra,
    0,28 vez por onda (era 0,03 antes do ajuste de 16.12 e 0 na rodada 3). Pela regra a segunda só paga depois de
    uma subida de 42 % da face contada do fim da primeira; não investiguei por que ficou mais frequente, nem
    corrigi.

### 16.10 Testes

`npm test`: ver o número no relato final (outras frentes acrescentaram testes ao mesmo diretório durante a
rodada). Desta frente: `tests/sim/intencao.test.js`, 11 testes novos (I1–I10 e I3b), todos passando.

Testes de página no estado final (porta 5187, Chromium sem tela, GL por software, toque emulado):

| teste | saída | números |
|---|---|---|
| `jogo-casual.cjs … iniciante 3` | código 0, 9 de 9 | duração mediana 30 s · 4.415 pontos · 14,5 manobras por onda · espuma 0 % · quedas 0 % |
| `jogo-casual.cjs … intermediario 3` | código 0, 9 de 9 | duração mediana 30 s · 4.485 pontos · 16,3 manobras por onda · espuma 0 % · quedas 0 % |
| `jogo-pontuacao.cjs 5187 4` | código 0, 7 de 7 | parado 0 (nota 0,04) · batucada 8 (nota 0,03) · ritmo 9.279 (nota 6,30) |

Rodadas anteriores desta frente (todas com código 0). Antes do ajuste de 16.12: casual Iniciante 3.185 pontos /
12,5 manobras e 2.925 / 13,3; Intermediário 2.889 / 12,3 e 2.421 / 11,0; pontuação — batucada 8, ritmo 10.510 e
6.856. Com o ajuste mas ainda com o defeito da manobra em dobro (16.12, item 5): Iniciante 6.166 / 18,4;
Intermediário 5.264 / 21,3 — **o teste de página passou com o defeito**; quem o mostrou foi a lista de manobras
do modo `--verboso`.

### 16.11 Recados para quem consome

- **`SIM_VERSION` precisa subir** (`src/app/setup.js`): com assistência os resultados mudaram; e a troca do
  `Math.hypot` em `src/sim/wave.js` muda o último bit da posição mesmo no Profissional (pontos, nota e manobras
  iguais em 1.260 ondas comparadas — `fisica.md` 13.7).
- Campos novos, todos opcionais: `state.control`, `turnEnd.own`, `trick.control` (só quando < 1),
  `score.tricks[].control`, `scoring.parts.command`. Nenhum evento mudou de nome nem perdeu campo.
- `trick.repeat` pode valer 0,4 (Iniciante) ou 0,16 (Intermediário) onde valia 0,25 / 0,1.
- `trick.dirty` passa a aparecer também por controle baixo (< 0,4), não só por qualidade baixa.
- O `trick` do cutback sai depois da volta para a linha (até 2,6 s mais tarde), com assistência.
- A nota corrente (`score.nota`) pode **cair** durante a onda se o jogador largar o comando (fator de comando da
  onda inteira); antes só subia.
- `new TrickRecognizer(wave, state, assist)`: terceiro parâmetro. Quem instancia por fora do `Ride` precisa passar.
- Robôs novos em `src/sim/bots.js`: `batucada`, `lento`, `doisDedos`. O `aerial` desce e tenta de novo quando não
  decola.
- Com assistência, o `turnEnd` de uma virada no lábio pode sair até 0,9 s depois do contato (espera o comando do
  jogador) e passa a existir para viradas de topo de 38° (Iniciante) ou 41° (Intermediário) para cima; do Avançado
  para baixo continua em 50°. O `trick` correspondente atrasa junto. Nenhum consumidor fora da simulação lê
  `turnEnd` hoje (`src/audio/eventos.js` só o cita num comentário).

### 16.12 Mãos humanas — achado no fechamento da rodada

Os robôs reagem em 0,2 s e não erram. `humanize` (`src/sim/bots.js`) acrescenta 160 ms de atraso, 15° de ruído na
direção e 15 % de comandos perdidos. **Isto continua sendo robô; ninguém jogou.** Medida: 8 praias × 8 sementes,
pontos médios / manobras por onda / ondas (de 64) com 8 s ou mais sem nenhuma manobra.

| casual com mãos humanas | rodada 3 | rodada 4 antes do ajuste | estado final |
|---|---|---|---|
| Iniciante | 3.018 / 11,3 / 5 | 1.880 / 6,7 / 47 | 3.676 / 12,6 / 8 |
| Intermediário | 2.979 / 8,9 / 8 | 1.924 / 5,6 / 51 | 3.206 / 10,3 / 21 |

Os outros robôs com as mesmas mãos, pontos médios (rodada 3 → antes do ajuste → final):

| | iniciante | cavada+batida | variado | excelente |
|---|---|---|---|---|
| Iniciante | 1.790 → 816 → 1.052 | 3.013 → 3.692 → 4.338 | 5.257 → 4.466 → 5.237 | 7.738 → 5.325 → 5.927 |
| Intermediário | 1.737 → 1.283 → 1.490 | 2.628 → 3.236 → 3.806 | 5.573 → 4.718 → 5.137 | 5.726 → 4.926 → 5.212 |

O que acontecia: o lábio vira a prancha sozinho; a regra de dono da curva (16 → `MANOBRAS` §8) dava 0,28 s para o
comando do jogador chegar e assumir a virada. Com 0,36 s de reação o comando chegava tarde, a virada ficava sem
dono (dono médio 0,34 nas viradas no lábio, contra 0,98 agora) e não pagava. E, com o dedo atrasado, o começo da
virada é da crista: o que sobra para medir é pequeno (menos de 50°) e já começa na horizontal.

O que mudou (tudo só com assistência; Profissional idêntico):

1. Folga de reação: 0,15 s + 0,35 s × assistência (0,5 s no Iniciante, 0,38 s no Intermediário; era 0,28 / 0,23),
   e a virada no lábio espera o comando até 0,9 s antes de fechar sem dono.
2. Virada que começa no terço de cima e sai descendo conta como manobra de topo mesmo começando na horizontal, e
   o carve de topo aceita ângulo menor: 43° no Iniciante, 50° no Intermediário, 75° do Avançado para baixo
   (qualidade base menor abaixo de 75°).
3. A virada de topo pequena vira evento a partir de 38° (Iniciante) / 41° (Intermediário) — só a que está no terço
   de cima e sai descendo; as outras continuam em 50° (o parado não emite curva nenhuma: teste 3 da física).
4. Defeito corrigido: um segundo toque no lábio sem virar nada fechava, sem dono, a virada que ainda esperava o
   comando.
5. Defeito que os itens 2 e 3 criaram, e que corrigi em seguida: **uma subida só pagava duas manobras de topo**
   (batida no lábio e, 0,7 s depois, um carve de topo pela continuação da mesma descida) — 0,97 vez por onda no
   casual do Intermediário na simulação e 2,3 por onda no teste de página. A subida que justifica uma manobra de
   topo era medida até o fim da curva; como a curva agora pode começar lá em cima, o que ela mesma descia contava
   como subida. Passou a ser medida até o começo da curva (só com assistência). Depois disso: 0 em dobro no
   Iniciante e no Intermediário, na simulação e na página.

Teste novo: I9 (casual com mãos humanas, 4 praias × 6 sementes, nos dois níveis: manobras, pontos, buracos e dono
das viradas no lábio). Na amostra do teste: Iniciante 13,2 manobras / 3.974 pontos / 2 de 24 com buraco / dono 0,98
(antes do ajuste 6,7 / 2.065 / 15 de 24 / 0,34; rodada 3: 12,2 / 3.424 / 0 de 24); Intermediário 12,0 / 3.894 /
7 de 24 / 0,88 (antes 6,2 / 2.159 / 18 de 24 / 0,24; rodada 3: 9,8 / 3.521 / 2 de 24). E I10: uma subida, uma
manobra de topo.

O preço, medido: o zigue-zague de 1–1,5 s por lado recuperou parte do que tinha perdido (16.4) e o limite do
zigue-zague de 0,5 s no teste I3 passou de 20 % para 30 % do casual (Maresias no Intermediário: 762 × 2.795).

**Suposição, não medida:** que 160 ms de atraso, 15° e 15 % representem uma pessoa. Os robôs de 0,2 s esconderam
esta regressão durante a rodada inteira; recomendo um teste com gente antes de fechar as constantes.
