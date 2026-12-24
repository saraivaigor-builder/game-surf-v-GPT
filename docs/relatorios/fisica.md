# Física do surfista — relatório

Estado: protótipo de uma onda completo (surfar, ganhar e perder velocidade, virar, decolar, voar, pousar,
tubo, floater, cair, terminar). 20 testes passando. Tudo o que está aqui foi medido com bots dentro da
simulação; **ninguém jogou isto com as mãos ainda** — a seção 9 lista o que só gente jogando resolve.

Arquivos: `src/sim/surfer.js` (simulação), `src/sim/ride.js` (fachada do contrato), `src/sim/constants.js`
(tudo que se afina), `src/sim/bots.js` (jogadores roteirizados), `tools/simrun.mjs` (bancada),
`tests/sim/surfer.test.js`.

## 1. Modelo implementado

Referencial da onda, passo fixo `DT = 1/120 s`, determinístico (única fonte de acaso: `core/rng.js`, usada
na turbulência da espuma).

**Na face.** Posição e velocidade 3D, com a velocidade sempre tangente à superfície. A cada passo: base
ortonormal local (`e_s`, `e_u = tu`, `n`), decomposição `V = (vx, vy)`, forças, integração, reprojeção em
`(s, u)` na coluna do instante seguinte. A reprojeção preserva `|V|` (a superfície desvia, não freia) e é
ela que faz a onda carregar o surfista.

- **Esteira**: a água sobe a face com `W = wave.flow · e_u` (menor na espuma). A prancha é uma lâmina: o que
  importa é `R = V − W`.
- **Sustentação lateral** perpendicular a `R`, limitada por `A_GRIP` (18 m/s² ≈ 1,8 g; proporcional a `|R|`
  abaixo de 5,5 m/s) e pela pressão do dedo; passa por um atraso de borda de 70 ms.
- **Arrasto** em `R`: linear + quadrático + induzido (`∝ L²`) + extras (travar, rabeta solta, espuma,
  raspar a crista), integrado de forma semi-implícita.
- **Gravidade** projetada no plano tangente.

O que emerge sem regra específica: reto para a praia a velocidade morre no flat; angulado o surfista
corre mais que a onda e se estabiliza alguns metros à frente do curl (onde a velocidade de trim iguala a
de quebra); perto do curl a face rende mais; no ombro a velocidade cai; subir e descer na parte íngreme
gera velocidade (a subida é a favor da esteira, a descida a favor da gravidade).

**Direção.** O jogador aponta para onde quer IR (`steer` = direção do deslocamento na face; módulo =
pressão na borda). O controlador calcula para onde a prancha precisa apontar para que `V` saia naquela
direção, dada a esteira, e aplica a força lateral necessária com *feed-forward* da gravidade. Dedo solto
= manter a linha (altura e sentido). O bico visual segue `R` com um pequeno ângulo de ataque.

**Snap.** Só com gesto brusco: direção do dedo mudando mais de ~63° em 90 ms, pressão cheia, na metade de
cima da face, pedindo inversão. Solta a rabeta (`slide`), gira mais rápido (pico medido 4,4–6,7 rad/s) e
cobra velocidade; segurar o slide mais de 0,42 s cobra equilíbrio. Rolar o dedo devagar dá carve, não snap.

**Bombada.** Além do ganho emergente, a transição no fundo do arco dá um impulso curto (até 1,6 m/s em
0,16 s) proporcional à descida, à carga na borda, ao ritmo e à força da onda no ponto. Evento `pump`.

**Lábio.** Chegando ao topo subindo:
- seção quebrando + ângulo raso (< 35°) → **floater**;
- lábio sem teto + ângulo ≥ 25° + velocidade vertical ≥ 2,3 m/s + jogador segurando para cima (ou soltando
  o botão de salto) → **decola**;
- senão a prancha vira: a crista funciona como uma parede inclinada que gira `V` (cobra velocidade por
  radiano e devolve parte como rebote para baixo); se ainda assim chegar ao teto, pivô imediato;
- subida ≥ 55° perto do curl → evento `lip` (batida) com qualidade pelo *timing* (`phi`) e rebote extra;
  atrasada em lábio lançando cobra equilíbrio;
- **sair por trás** só segurando para cima (> 0,7) no lábio, devagar, por 0,6 s (1,5 s com assistência
  total; `state.kick` mostra o progresso). Com assistência ≥ 1/3, quem para na crista é devolvido à face.

**Ar.** Balístico a 0,9 g. `steerX` gira (herda 60% do giro da curva de entrada), `steerY` para baixo dentro da
janela de comando compromete um backflip com a volta encaixada no voo que resta (regras e constantes na seção 11.4),
botão ≥ 0,2 s = grab. Pouso por `wave.heightAt`.

**Pouso.** Qualidade contínua 0..1 a partir de: desalinhamento entre prancha e deslocamento (limpo < 25°,
sujo até 60°, perto de 180° = *air reverse* com `revert`), zona (face, flat, espuma, lábio, atrás da onda)
e impacto normal (sem custo até 6 m/s, derruba a 11,5). Grab ainda segurado no pouso estraga. Pouso
limpo devolve um pouco de velocidade.

**Tubo.** Coberto = `wave.roofAt` acima dos pés. Profundidade = `phi`. A cabeça é testada contra o teto
(corpo quase vertical, 1,7 m em pé e 0,9 m agachado). Acima de `phi = 0,78` a bola de espuma cobra
equilíbrio e empurra; acima de 1,16 engole. Botão = travar + agachar de vez; linha mais alta = mais rápido.
`tubeOut` traz tempo, profundidade, saída limpa e quanto do tubo teve comando.

**Espuma.** Mais arrasto, 55% da aderência, empurrões turbulentos determinísticos, equilíbrio cobrado em
proporção à carga na borda. Reto e devagar na espuma a prancha aponta para a praia e a onda acaba (`foam`).

**Equilíbrio** 1 → 0 com causa nomeada (`lip`, `foam`, `landing`, `slide`, `tube`, `nose`); recupera sozinho
a 0,42/s. Fim da onda: `wipeout`, `kickout`, `closed`, `behind`, `foam`.

**Assistência (0..1).** Viés descendo a linha para quem só arrasta na vertical; redirecionamento
automático no topo e na base; rebate automático ao voltar para a espuma com o dedo solto; zona morta de
giro no ar e alinhamento no pouso; não deixa derivar para trás da onda no ar; perde menos velocidade ao
raspar a crista. Com 0 nada disso atua (exceção: abaixar sob o teto do tubo, ver seção 7).

**Multiplicadores** `{speed, turn, air, stability, grip}` de prancha × surfista (0,5 a 1,6): arrasto,
aderência e resposta da borda, impulso do aéreo, custo de equilíbrio, velocidade em que a borda pega.

## 2. Constantes finais (as que mais pesam; o arquivo `constants.js` é a fonte)

| grupo | valores |
|---|---|
| arrasto | `DRAG_LIN 0.05`, `DRAG_QUAD 0.024`, `DRAG_IND 0.030`, teto suave `V_SOFT 14.5` |
| borda | `A_GRIP 18`, `R_FULL 5.5`, `KP 7`, `RAIL_TAU 0.07`, `PRESS_MIN 0.30`, `NEUTRAL_PRESS 0.55` |
| snap | `SNAP_ANGLE 1.15`, `SNAP_FLICK_COS 0.45`, `SNAP_BOOST 0.55`, `SNAP_DRAG 0.85`, `SLIDE_BAL_T 0.42` |
| bombada | `PUMP_GAIN 1.6`, `PUMP_T 0.16`, `PUMP_MIN_DROP 0.16`, `PUMP_VMAX 12.5` |
| lábio | `U_TOP 0.988`, `LIP_BANK_ON 9`, `LIP_BANK_MAX 70`, `LIP_BANK_LOSS 0.24`, `LIP_REBOUND 0.38`, `LIPHIT_BETA 55°`, `LIPHIT_GAIN 1.5`, `KICK_SPEED 3.6`, `KICK_TIME 0.6` |
| floater | `FLOAT_BETA 35°`, `FLOAT_FRIC 0.18`, `FLOAT_MAX_T 2.4` |
| aéreo | `G_AIR 0.90`, `AIR_BETA_MIN 25°`, `AIR_VUP_MIN 2.3`, `AIR_VUP_CAP 5.0`, `SPIN_MAX 7.4`, `SPIN_INHERIT 0.6`, `GRAB_T 0.2`; flip: ver 11.4 |
| pouso | `LAND_CLEAN 25°`, `LAND_SLOPPY 60°`, `LAND_REV 50°`, `LAND_VN_SOFT 6.0`, `LAND_VN_HARD 11.5` |
| tubo | `BODY_STAND 1.7`, `BODY_CROUCH 0.9`, `BODY_LEAN 0.25`, `TUBE_HEAD_CLEAR 0.25`, `TUBE_DUCK 0.7`, `FOAMBALL_PHI 0.78`, `FOAMBALL_EAT 1.16`, `FOAMBALL_PUSH 3.5` |
| espuma | `FOAM_DRAG 1.1`, `FOAM_GRIP 0.55`, `FOAM_PUSH 3.6`, `FOAM_END_T 3.2` |
| equilíbrio | `BAL_RECOVER 0.42`, `G_BUCKLE 4.0` |
| assistência | `ASSIST_LINE 0.75`, `ASSIST_SPIN_DEAD 0.35`, `REDIRECT_T 0.38` |
| decolagem | 5 m à frente do curl, `u = 0.75`, 4,6 m/s, `SPAWN_T 1.1` |

## 3. Medições com os bots

Onda de 2 m, 12 sementes por linha, assistência 1 salvo indicação. `|V|` é `state.speed` (referencial da
onda). Picos: `parede` = só seção parede; `cheia` = fraca; `cavada` = hollow 0,9; `dev` = mistura.

| bot | pico | \|V\| médio | \|V\| máx | duração | quedas | fim |
|---|---|---|---|---|---|---|
| parado | parede | 5,95 | 7,9 | 47 s / 276 m | 0/12 | onda inteira |
| reto | parede | 3,12 (1,79 sem assist) | 8,3 | 10 s (5 s) | 0/12 | espuma |
| pump | parede | 7,64 | 11,7 | 46 s | 0/12 | onda inteira |
| cavada + batida | parede | 7,58 | 11,6 | 47 s | 0/12 | onda inteira (sem assist: 6/12 pegos pela espuma) |
| aéreo | parede | 7,76 | 11,7 | 45 s | 0/12 | onda inteira |
| cutback | cheia | 4,61 | 8,5 | 60 s+ | 0/12 | — |
| tubo | cavada | 5,72 | 9,1 | 44 s | 0/12 | onda inteira |
| iniciante | parede | 7,20 | 10,7 | 45 s | 0/12 | onda inteira |
| iniciante | dev | 7,05 | 11,4 | 37 s | 0/12 | 10 inteiras, 2 espuma |
| aleatório | dev | 3,00 | 8,4 | 6 s | 0/12 | espuma |

Velocidade em outros referenciais (parede, 6 sementes): parado **7,4 m/s na água, 8,1 m/s no fundo
(29 km/h)**; pump 9,0 na água, pico 11,7 na água e 12,3 no fundo (44 km/h). Em 3,5 m o pico de `|V|` chega
a 13,1; em 1 m, 10,4. Maior valor visto em qualquer bot, pico e altura: 14,3 m/s (prancha `speed 1.15`,
onda de 3 m que fecha); o arrasto de segurança entra em 14,5.

Curvas (mediana):

| manobra | giro da prancha | tempo | pico de giro | carga lateral | velocidade |
|---|---|---|---|---|---|
| cavada (com assist) | 86–89° | 0,86–0,90 s | 2,2–2,4 rad/s | 1,83 g | 6,0 → 10,9 m/s |
| cavada vertical (sem assist) | 113° | 1,12 s | 2,4 rad/s | 1,83 g | 5,6 → 10,4 m/s |
| curva de topo | 67–107° | 0,32–0,63 s | 3,6–4,7 (máx 6,0) rad/s | — | — |
| cutback em arco | ~100° de prancha, ~165° de trajetória | 0,75–1,0 s (0,44–1,12) | 2,9 rad/s | 1,8 g | — |

Raio mínimo a 8 m/s: `v²/a = 64/18` ≈ 3,6 m. Do takeoff ao lábio (cavada + batida): 1,87–1,94 s.

Aéreos: bot aéreo 140/140 pousados com assistência 1 (0,78–1,00–1,29 s no ar, qualidade mediana 1,00) e
197/197 sem assistência (0,77–1,32–1,36 s, qualidade 0,92) — o bot não gira, então pousa alinhado. Girar e
soltar no ângulo errado derruba (teste 7b: de 16 durações de giro, as tortas caem com causa `landing`,
as de costas completam como *air reverse*). Em 1 m os voos ficam em 0,8–0,97 s; em 3,5 m, 0,88–1,29 s.

Tubos (cavada, 12 sementes): bot com profundidade-alvo 0,55 → 101/101 limpos (mediana 3,9 s); alvo 0,7 e
0,8 → 79/79; alvo 0,9 → 21/33 e todas as ondas terminam engolidas; alvo 1,0 e "travar sempre" → sempre
engolido em ~2 s. Em 1 m não cabe tubo (nem agachado); em 1,5 m cabe agachado.

Aleatório (300 ondas, 1–3,5 m, assistência 0/0,5/1): dura 6 s em média; fim por espuma 251, queda 45
(tubo 40, lábio 4, espuma 1), para trás 4; 2 aéreos em 300 ondas. Nenhum NaN.

Custo: 2,6–7,5 µs por `ride.step` nesta máquina (orçamento: 30).

## 4. Testes

`node --test "tests/sim/*.test.js"` (é o que o `npm test` roda; `node --test tests/sim/` não funciona no
Node 22, que trata o argumento como arquivo):

```
ok 1 - 1. determinismo: mesma semente + mesmos Intents = mesmo estado final (hash)
ok 2 - 1b. determinismo dos bots roteirizados em todas as fases (ar, tubo, floater, queda)
ok 3 - 2. sem NaN e sem exceção em 300 ondas com o bot aleatório (1 m a 3,5 m, cheias e cavadas)
ok 4 - 2b. eventos emparelhados: launch→land|wipeout, tubeIn→tubeOut, floaterIn→floaterOut, end é o último
ok 5 - 3. bot parado: surfa em linha ≥ 4 s sem cair e sem launch/tubeOut
ok 6 - 4. bot reto: perde velocidade no flat e é alcançado pela espuma
ok 7 - 5. bot de pump: velocidade média ≥ 1,25× a do bot parado na mesma onda
ok 8 - 5b. o pump serve para alguma coisa: na seção corrida o parado fica para trás e quem bombeia passa
ok 9 - 6. cavada + batida: u ≥ 0,95 em até 2,5 s do takeoff, a menos de 30° da vertical
ok 10 - 7. aéreo: decola, 0,5–1,4 s no ar em onda de 2 m, pousa em pé em ≥ 80% das sementes (assist 1)
ok 11 - 7b. pouso com janela legível: alinhado limpa, torto cai, de costas vira air reverse; grab segurado estraga
ok 12 - 8. cutback: inverte a direção, volta até a espuma, sai de novo sem cair
ok 13 - 9. tubo: em seção cavada (hollow 0,9) fica coberto ≥ 1,5 s e sai em pé
ok 14 - 9b. tubo tem risco: travar sem parar é engolido; parado na linha não ganha tubo de graça
ok 15 - 10. a velocidade nunca passa de um teto são (18 m/s) com nenhum bot
ok 16 - 11. custo médio de ride.step abaixo de 30 µs
ok 17 - 12. iniciante com assist 1 (só arrasta para cima e para baixo) surfa a onda e faz a primeira manobra
ok 18 - 13. resposta do controle: percebe no mesmo passo, raio mínimo, inversão e snap
ok 19 - 14. multiplicadores de prancha mudam o que dizem mudar
ok 20 - 15. sair por trás só com intenção clara e sem assistência; espuma por muito tempo encerra
# tests 20
# pass 20
# fail 0
```

Os 11 do briefing são os de número 1 a 11; os demais (1b, 2b, 5b, 7b, 9b, 12–15) são meus.

## 5. O que mudou em `wave.js`

Uma correção, nada renomeado nem removido. `roofAt` devolvia teto para `z ≤ zc` mesmo onde o lábio ainda
não tinha chegado (o arco superior naquele `z` corresponde ao ângulo `π − asin(sn)`, que precisa ser
≤ `thTop`). O efeito era "coberto" cedo demais. Agora devolve `Infinity` nesse caso.

## 6. Campos e eventos acrescentados

**`SurferState`** (além do contrato): `nrm`, `speedGround`, `speedWater`, `vs`, `vu`, `heading`,
`boardHeading`, `faceLen`, `slope`, `flow`, `foam`, `foamLine`, `hollow`, `lam`, `feather`, `lipArc`,
`section`, `roofClear`, `tubeTime`, `floatTime`, `stall`, `lineDir`, `lipIn`, `armed`, `impact`,
`grabTime`, `flipping`, `kick`, `airKind`.

Os mais úteis para os outros: `speedGround` (HUD em km/h), `speedWater` (spray e som), `armed` (1 = vai
decolar, 2 = vai entrar em floater: dá para avisar antes), `kick` (0..1: aviso de saída por trás),
`roofClear` (folga da cabeça no tubo), `lipIn` (segundos até o lábio).

**Eventos novos**: `turnEnd` (`kind` bottom/top/cutback/carve, `angle`, `pathAngle`, `reverse`, `duration`,
`peakRate`, `gPeak`, `pivot`, `slide`, `u0/u1/uMin/uMax`, `speedIn/Out`, `lip`, `foam`, contexto), `lip`
(`quality`, `late`, `phi`, `beta`, `bank`), `pump` (`quality`, `gain`), `grab`, `flipStart`, `revert`,
`error`.

**Campos nos eventos do contrato**: `turn` + `rot`, `u`, `speed`, `slide`; `launch` + `speed`, `vUp`,
`beta`, `ramp`, `charge`, `phi`, `sig`, `pred` (voo previsto), `preSpin`, `pos`; `land` + `zone`, `airTime`,
`airHeight`, `spin`, `flip`, `flips`, `grab`, `grabTime`, `dist`, `misalign`, `impact`, `reverse`;
`tubeIn` + `depth`; `tubeOut` + `depthMax`, `depthAvg`, `active` (fração do tubo com comando do jogador);
`floaterOut` + `time`, `dist`, `clean`, `quality`, `zone`, `impact`; `wipeout` + `pos`, `speed`.

`ride.score` é só um marcador (`{total, wave, combo, multiplier, tricks}` zerados) e `ride.stats` junta
contagens brutas; nomes de manobra e pontos ficam para a fase seguinte.

## 7. Desvios em relação ao briefing

1. **Velocidade "de trim 6–9, pico 11–14"**: bate na água e no fundo (7,4 / 8,1 de trim; 11,7 / 12,3 de
   pico), não em `state.speed`, que é no referencial da onda (5,95 de trim). No referencial da onda quem
   sobe a face ganha a esteira e quem desce perde, então o número oscila com a direção. **O HUD deve usar
   `speedGround`**; spray e som, `speedWater`.
2. **Pump ≥ 1,25× o parado**: passa (1,26 a 1,30), mas com pouca folga e por um motivo que vale saber: numa
   parede de quebra constante ninguém anda mais rápido que a onda em média — quem bombeia dispara na
   frente e tem que esperar o curl. A razão mede quase só o vai-e-vem vertical. O ganho que importa é o do
   teste 5b: numa seção corrida o parado fica para trás em 15 s e quem bombeia passa a onda inteira.
3. **Snap só com gesto brusco.** O briefing pedia inversão em pressão cheia; assim toda inversão virava
   snap e o cutback em arco não existia.
4. **Cutback** em 0,75–1,0 s em arco (briefing: 0,9–1,4) e 0,45–0,6 s no tranco. Deixei mais rápido
   porque com 1,4 s o surfista chegava à espuma sem velocidade.
5. **Assistência 0 ainda abaixa sob o teto do tubo** (70% do agachamento) enquanto o jogador está com o
   dedo na tela. Motivo: o botão agacha *e trava*; se abaixar dependesse dele, ficar no tubo pequeno
   obrigava a travar e a bola de espuma engolia sempre. Quem solta a tela fica em pé e, em tubo de 2 m,
   bate a cabeça — é isso que impede o tubo de graça para quem não joga.
6. **Teste 4** aceita fim `foam` ou `behind`: sem assistência o surfista para no flat *na frente* da
   espuma em 1 de 12 sementes e a onda o deixa para trás antes de a espuma cobri-lo por tempo suficiente.
7. **Teste 6**, "a menos de 30° da vertical", foi medido como ângulo de subida ≥ 60° no trecho `u > 0,7`.
8. **A crista vira a prancha** (não estava no briefing): sem isso, quem segurava para cima grudava no
   lábio. Com assistência 0 e comando invertido no último instante o giro ainda é um pivô de um passo
   (ver limitações).

## 8. Limitações conhecidas

- **Pivô no lábio sem assistência**: `|V|` cai de ~11 para ~6 m/s num único passo quando o jogador sobe
  vertical e só inverte em cima do lábio. A trajetória fica boa; o número da velocidade dá um degrau. A
  câmera e os efeitos devem tratar o evento `lip`/`turn` como impacto, e o HUD deve suavizar a leitura.
- **Seções `fechada`** (fator de quebra 4,5) encerram a onda de quem vem no trim: o curl salta 9–15 m.
  Só passa quem chega rápido e à frente, ou por floater (o bot de floater faz de 1 a 6 por onda na
  `fechadeira`, todos limpos, muitos no teto de 2,4 s, e mesmo assim nenhuma das 12 ondas vai até o fim:
  7 ficam para trás, 5 na espuma). É decisão de desenho de onda: do jeito que está, fechada = fim de onda
  para iniciante.
- **Tubo de graça em onda grande**: em 3 m com hollow 0,8 cabe em pé, e o bot parado ganhou tubos de até
  3 s sem tocar na tela. A pontuação precisa usar `tubeOut.active` (0 nesses casos) para não pagar.
- **Tubo curto repetido**: entrar e soltar dá tubos limpos de 1,4 s a profundidade 0,40, vários por onda.
  Sugestão para a pontuação: pagar por profundidade × tempo, com piso de ~1,5 s e só na saída limpa.
- **Linha muito baixa no tubo** segura o surfista coberto por 8–12 s antes de ser engolido. Não paga
  (não sai limpo), mas é longo demais para ser crível.
- **Quase não se cai surfando "certo"**: todos os bots roteirizados têm 0 quedas em 12 ondas. O risco
  existe (pouso torto, tubo fundo, batida atrasada, slide longo, espuma com borda carregada) mas só
  aparece com escolhas que esses bots não fazem. Sem gente jogando não sei se o jogo está fácil demais.
- **Sair por trás sem assistência**: o bot de aéreo, quando não consegue decolar e segura para cima
  parado no lábio, sai da onda em 2 de 12. É o comportamento pedido, mas 0,6 s pode ser curto.
- **Prancha rápida pesa muito**: `speed 1.12` faz o bot parado passar seções corridas que com 1.0 ele
  perde. Os multiplicadores de velocidade das pranchas devem ficar numa faixa estreita (±6%?).
- A carga total numa cavada funda passa um pouco de 2 g (1,83 g lateral + componente normal).
- Não há colisão com o fundo, outros surfistas nem vento.

## 9. O que afinar com gente jogando

Nada disto se resolve com bot:

1. `RAIL_TAU` (70 ms) e `KP`: a curva responde na hora sem ficar nervosa? É o primeiro número a sentir.
2. Janela do snap (`SNAP_FLICK_COS`, 90 ms): dispara quando o jogador quer e só então?
3. Assistência: o viés de linha (`ASSIST_LINE`) e o redirecionamento no topo (`REDIRECT_T`) parecem
   ajuda ou parecem o jogo jogando sozinho? Qual valor é o padrão (hoje `0,5` se ninguém passar)?
4. Decolar: segurar para cima até o lábio é legível? `state.armed` dá para avisar antes.
5. Pouso: as janelas de 25°/60° são justas no dedo? `ASSIST_SPIN_DEAD` segura o giro sem querer?
6. Tubo: a faixa segura (até `phi` 0,8) é larga demais? O risco precisa ser sentido antes de punir.
7. Tempo de sair por trás (`KICK_TIME`) e o aviso `kick`.
8. Altura do aéreo (`AIR_VUP_CAP 5.0`): 1,0–1,3 s de voo em 2 m é bastante; pode ser demais para o estilo.
9. Custo de velocidade na curva de topo e no snap: dá vontade de emendar a próxima manobra?

## 10. Ferramentas

```
node tools/simrun.mjs --all --peak parede --seed 2          # todos os bots, uma linha cada
node tools/simrun.mjs --bot aereo --events --trace 12        # eventos e tabela de traço
node tools/simrun.mjs --bot cutback --peak cheia --svg /caminho/cutback.svg
node tools/simrun.mjs --bot pump --set PUMP_GAIN=2 --height 3   # varrer constantes e a onda
```

O SVG mostra a trajetória em `(s, u)` colorida pela velocidade, os eventos, e as curvas de `|V|`, `u`,
`curlDist` e equilíbrio. Abre em qualquer navegador; para PNG, um `.cjs` de dez linhas com
`require('playwright')` (`chromium.launch` → `page.setContent(svg)` → `page.screenshot`), sem instalar nada.

## 11. Rodada 2 — afinação de sensação e o que a Fase 4 mudou na física

Tudo abaixo foi medido com robôs na simulação (tabelas em `docs/relatorios/pontuacao.md`); nada em aparelho, nada
com pessoas. Suíte: `node --test "tests/sim/*.test.js"` → 46 testes, 46 passam (20 de física, 12 de pontuação,
14 de manobras). As seções 1 a 10 descrevem a rodada 1; onde esta seção contradiz, vale esta.

### 11.1 Lábio, tubo e quem a onda engole

- **Pivô no lábio**: a velocidade perdida na batida sai ao longo de 100 ms (`LIP_BRAKE_T`), não num passo só.
- **Lábio que despenca** (`PITCH_BAL 1.25`, aliviado linearmente pela assistência, `ASSIST_PITCH 0.75`): é a
  principal causa de queda sem assistência.
- **Bola de espuma com relógio de profundidade**: o relógio só anda com o surfista mais fundo que `TUBE_DEEP_PHI`
  0,6; a bola avança `TUBE_CLOSE` 0,50 entre 2,0 s e 4,5 s desse tempo. Resultado com o robô de tubo: tubos de
  4–5 s em média, máximo de 8,0 s (Bode). O tubo de linha baixa que durava 8–12 s acabou.
- **Vaivém não é pilotar**: o tremor do comando é pesado pela amplitude (`TUBE_JITTER 1.2`); acima disso o tubo
  não conta como guiado e não paga.
- **Causa da queda dentro da onda**: é `tube` só para quem entrou de propósito (ação segurada ≥ 0,25 s lá dentro)
  ou está numa seção `tubo`. Fora disso, a cabeça no teto é `lip` e a bola de espuma é `foam`.
- **Saída digna** (`ASSIST_EXIT 0.5`): com assistência ≥ 0,9 sempre, e com assistência ≥ 0,5 para quem não entrou
  no tubo de propósito, quem é engolido (coberto, ou mais de `CAUGHT_DIST` 7 m atrás da linha de quebra) termina a
  onda em pé: endireita na espuma por `EXIT_T` 1,1 s e a onda encerra com `end.reason` `closed` (a seção fechou nos
  últimos 8 s, ou a onda acabou) ou `foam` (a espuma alcançou). Os pontos já fechados ficam.
- **Alcançado**: na espuma, a mais de 7 m atrás do curl e sem ganhar terreno por `CAUGHT_T` 0,8 s, a onda acaba.

### 11.2 Avisos (`warn`)

| `kind` | Texto | Quando | Campos |
|---|---|---|---|
| `fechando` | "Seção fechando" / "A onda vai fechar" | 2,5 s antes (`WARN_T`) de a seção fechada à frente quebrar, se estiver a menos de 70 m (`WARN_DIST`); uma vez por seção | `in`, `dist`, `len`, `last` |
| `tubo` | "Tubo à frente" | 2,5 s antes de a seção de tubo à frente começar a quebrar; uma vez por seção | `in`, `dist`, `len` |
| `espuma` | "A espuma vem vindo" | o surfista ficou para trás do curl numa seção que não é fechada; uma vez por seção | `dist` |
| `flip` | "Sem altura para o flip" | gesto de flip feito sem voo para a volta mínima; uma vez por voo | `airLeft`, `need` |

### 11.3 Velocidade acompanha a onda

- **Altura** (`DRAG_H_EXP 2.5`): o arrasto cai com a altura e a velocidade de trim acompanha √H.
- **Peel** (`PEEL_REF 1.24`, `PEEL_EXP 0.6`): em onda que corre mais que 1,24 × a celeridade, o surfista ganha
  velocidade na proporção `(peel/c ÷ 1,24)^0,6` (arrasto, teto do pump e joelho do arrasto escalam juntos). Antes,
  parede acima de ≈ 1,6–1,7 × c e tubo acima de ≈ 1,5–1,6 × c eram impossíveis de acompanhar; agora o robô parado
  e o de pump acompanham até 1,9–2,0 × c em todas as alturas. Foi isto que tornou Maresias, Cacimba e Boldró
  surfáveis sem mexer em `PEEL_K`.

### 11.4 Vocabulário do Intent no ar — constantes finais

Convenção: `steerY` negativo = dedo para baixo; `steerX` = giro; `action` = botão (o segundo dedo). Qualquer mudança
futura no ar tem de ser registrada nesta tabela (os testes dos controles leem daqui).

**Atualizada na rodada 3.** O que mudou: o flip passou a exigir o segundo dedo (linha "Backflip — segundo dedo");
sem ele, puxar para baixo no ar só ajusta a descida; e, com assistência, essa descida não leva mais ao flat (linha
"Deriva"). O aéreo de um dedo continua igual: empurrar para cima através do lábio decola e paga como aéreo simples.

| Gesto | Regra | Constantes (`src/sim/constants.js`) |
|---|---|---|
| **Backflip — gesto** | `steerY ≤ −0,70` com `|steerX| < 0,50`, mantido por 50 ms **com o segundo dedo armado** (linha seguinte) | `FLIP_Y −0.7`, `FLIP_X 0.5`, `FLIP_HOLD 0.05` |
| **Backflip — segundo dedo** (rodada 3) | os 50 ms do gesto só contam enquanto `action` está apertado **no ar**, ou se o salto saiu carregado: `action` segurado antes do lábio até carga ≥ 0,30 (≈ 0,14 s de botão; vale ainda apertado ou solto há menos de 0,35 s na decolagem). Sem uma das duas coisas não há flip nem aviso de flip: o puxão para baixo é só deriva | `FLIP_CHARGE 0.3` (carga = tempo de botão ÷ `JUMP_CHARGE_T 0.45`) |
| **Backflip — trava** | nos primeiros 0,10 s do voo o gesto não conta; se o dedo já estava abaixo de −0,30 na decolagem ou nesses 0,10 s, só volta a valer depois de subir acima de −0,30 (o gesto tem de nascer no ar) | `FLIP_ARM 0.10`, `FLIP_REARM −0.3` |
| **Backflip — janela** | de 0,10 s até `max(0,45 s; 0,40 × voo previsto)` depois da decolagem; um flip por voo | `FLIP_WINDOW 0.45`, `FLIP_WINDOW_FRAC 0.40` |
| **Backflip — rotação** | a volta dura o voo que resta menos 0,05 s, limitada a 0,65–1,05 s (÷ multiplicador de aéreo da prancha e do surfista); com `action` apertado no momento do gesto (o caso comum desde a rodada 3) o mínimo é 0,60 s; pelo salto carregado, sem botão no ar, 0,65 s | `FLIP_T_MIN 0.65`, `FLIP_T_MAX 1.05`, `FLIP_GRAB_MUL 0.92`, `FLIP_MARGIN 0.05` |
| **Backflip — sem altura** | se o voo que resta é menor que a volta mínima + 0,05 s: não começa, `warn` `flip` | as mesmas |
| **Backflip — risco** | `flipFast` = 0 (volta de 1,05 s) a 1 (volta de 0,60 s; a mínima sem grab, 0,65 s, dá 0,88); tolerância de pouso × `(1 − 0,35·flipFast)`; equilíbrio cobrado no pouso `0,92 × (0,3 + 0,7·flipFast) × (1 − 0,35·assist)`; criticidade até ×1,35; a assistência não alarga a janela de pouso do flip | `FLIP_RISK 0.35`, `FLIP_LAND_BAL 0.92`, `FLIP_ASSIST 0.35`, `FLIP_CLEAN 35°`, `FLIP_SLOPPY 72°` |
| **Giro** | `|steerX|` acima da zona morta `0,15 + 0,35 × assist`, e só depois de o comando andar 0,35 de lado desde a decolagem ou de o dedo soltar (< 0,10): dedo parado onde estava não é pedido de giro | `ASSIST_SPIN_DEAD 0.35`, `SPIN_LATCH 0.35` |
| **Giro — taxa** | até 7,4 rad/s, aceleração 19 rad/s², amortece com o dedo solto; herda 60% do giro da curva de entrada | `SPIN_MAX 7.4`, `SPIN_ACC 19`, `SPIN_DAMP 4.5`, `SPIN_INHERIT 0.6` |
| **Grab** | `action` segurado ≥ 0,20 s no ar. Atenção ao flip de dois dedos: botão segurado por 0,20 s ou mais vira grab (o backflip passa a `backflip-grab`, +25%), e pousar com o grab preso custa qualidade — soltar pelo menos 0,07 s antes do pouso. Toque curto no botão durante o puxão dá o flip sem grab | `GRAB_T 0.2` |
| **Deriva** | `steerY` para baixo cai mais à frente, para cima segura perto do lábio (fora do flip). Com assistência (rodada 3) a deriva para a base é multiplicada por `1 − min(1, assist ÷ 0,65) × (1 − smooth(0,30; 0,60; u do chão embaixo))`: no Iniciante e no Intermediário, quem segura o dedo para baixo o voo inteiro pousa na transição (u ≈ 0,15–0,3) em vez do flat; sem assistência nada muda | `AIR_DRIFT 3.0`, `AIR_DRIFT_MAX 2.2`, `AIR_SAFE_A 0.65`, `AIR_SAFE_U0 0.30`, `AIR_SAFE_U1 0.60` |
| **Impulso na decolagem** | `action` segurado antes do lábio carrega o pulo (cheio em 0,45 s); carga ≥ 0,30 também arma o flip daquele voo | `JUMP_CHARGE_T 0.45`, `JUMP_POP 1.1`, `FLIP_CHARGE 0.3` |
| **Aéreo de um dedo** | `steerY > 0,3` (ou botão recém-solto) ao cruzar o lábio com velocidade decola; não precisa de `action`. Inalterado | — |
| **Pouso** | limpo até 25°, sujo até 60° (do alinhamento com a linha de descida); pouso de costas (air reverse) com tolerância de 50°; batida vertical suave até 6,0 m/s, dura a partir de 11,5 m/s | `LAND_CLEAN 25°`, `LAND_SLOPPY 60°`, `LAND_REV 50°`, `LAND_VN_SOFT 6.0`, `LAND_VN_HARD 11.5`, `LAND_BAL 0.8` |

Eventos do flip: `flipStart { time, fast, airLeft }`; `land` ganhou `flipTime` e `flipFast`.

### 11.5 Robôs

- `humanize(bot, { delayMs, noiseDeg, magNoise, missRate, seed })`: mãos humanas, determinístico pela semente.
- `zigzag({ periodMs })`: alterna o dedo para cima e para baixo a cada `periodMs` (meio ciclo).
- `tube`: piloto que prevê a posição dentro do tubo (freia quando está raso, acelera quando a bola chega, sai
  quando a seção vai fechar).
- `beginner`: S lentos; quando a onda joga o lábio, segura a linha do meio para baixo (o que o aviso ensina).
- `variado` e `excelente`: os robôs da vitrine.

### 11.6 Pranchas

Tabela das seis pranchas (trim, velocidade máxima, raio da cavada, tempo e altura de voo) em
`docs/relatorios/pontuacao.md`, seção 11.

### 11.7 Limitações desta rodada

- Metas de queda sem assistência não fechadas: aéreo fácil demais (24%), tubo difícil demais (62–68%).
- A volta apertada do flip quase não aparece nas praias de aéreo (o voo típico é de 1,4 s).
- Seção `fechada` sorteada entre as três primeiras encerra a onda aos 5–8 s; a correção proposta está em
  `beaches.js` ou em `makeWaveSpec`, que não foram tocados.
- `src/sim/wave.js` não mudou nesta rodada.


## 12. Rodada 3 — o jogador casual: perdão proporcional à assistência

Pedido da direção: o casual de verdade (um dedo, sobe até u > 0,8, desce até u < 0,38, 0,2 s de reação) era pego
pela espuma aos 6,5 s em toda onda, virava backflip sem querer e não ganhava nada em onda de escola. Saída do teste
de aceitação antes e depois: `docs/relatorios/pontuacao.md`, seção 15.

Tudo abaixo é pesado por um mesmo fator, **`eA = smooth(0,3; 1; assistência)`**: 1 no Iniciante (assistência 1,0),
0,5 no Intermediário (0,65), 0 de 0,3 para baixo. Sem assistência a física é a da rodada 2.

### 12.1 A onda espera (elástico)

- O relógio da onda passou a ser `t − atraso`. O atraso cresce `ELASTIC 0.7 × eA × falta` por segundo, onde
  `falta = 1 − smooth(−8 m; +1 m; curlDist)` (`ELASTIC_D 8`): zero para quem está 1 m ou mais à frente da linha de
  quebra, cheio para quem ficou 8 m ou mais para trás. No limite o peel anda a 30% da velocidade no Iniciante e a
  65% no Intermediário. Quem está coberto (no tubo) não é esperado: tubo se faz por conta própria.
- `ride.wave` é uma `ElasticWave` (subclasse de `Wave`, campos `base` e `lag`): `column`, `curlS` e `frame` já
  devolvem a onda atrasada, então quem desenha não precisa mudar nada. `state.waveLag` espelha o atraso.
- Medido (4 praias × 3 sementes): o casual acumula 0,4 s de atraso por onda em média (máximo 1,2–1,4 s); o robô
  `variado` no Iniciante, 1,5 s (máximo 3,5 s); com assistência 0,3 ou menos, zero.

### 12.2 A espuma empurra em vez de encerrar

- Quando a onda ia encerrar por espuma (alcançado por `CAUGHT_T`, engolido e poupado, comido pela bola de espuma),
  abre-se uma janela de `PUSH_T0 2.0 … PUSH_T1 3.0` s (3,0 s no Iniciante, 2,5 s no Intermediário): empurrão ao
  longo da linha de `PUSH_ACC 9 × eA` m/s² até `peel + PUSH_V 3` m/s, equilíbrio reposto até `PUSH_BAL 0.5`, drenos
  de espuma/lábio/tubo suspensos, a onda esperando no máximo. Evento: `warn` de `kind: 'espuma'` com `push: true`,
  `window` (s) e `left` (empurrões que restam), texto "A espuma te empurra: volte para a face". `state.rescue` são
  os segundos que restam.
- Voltou = `curlDist > −PUSH_BACK 2.5` m com espuma < 0,3. Se a janela acaba e ele continua lá dentro
  (`curlDist < −7 m` descoberto, ou espuma > 0,5), a onda encerra com `end.reason: 'foam'`.
- Empurrões por onda: `round(PUSH_MAX 3 × eA)` — 3 no Iniciante, 2 no Intermediário, nenhum de 0,3 para baixo.
- Durante a janela nenhum tubo abre, e o tubo que estava aberto fecha sem pagar (era o furo que deixava o robô que
  aponta reto para a praia ganhar tubo de graça).
- **Rebote**: com assistência, comando que aponta para trás do bolso (`dx < 0`) a mais de `REBOUND_D0 1 …
  REBOUND_D1 5` m atrás da linha, ou dentro da espuma, é espelhado para a frente (peso `eA`).

### 12.3 A cavada fecha sozinha no pé da onda

- Quem aponta para a base abaixo de `BOTTOM_U 0.32` tem o comando misturado para (linha da onda, `BOTTOM_UP 0.12`
  para cima): proporcional à assistência na face baixa, como na rodada 1, e cheio a partir de `BOTTOM_A 0.65` bem
  no pé (abaixo de `BOTTOM_FOOT 0.08`). A velocidade da descida fica na linha (é a cavada que a devolve).
- Essa curva é da assistência, não do jogador: não conta como "guiar o tubo" e sozinha não rende manobra.
- Medido com o robô que aponta reto para a praia (semente 2; mínimo de u depois de 2,5 s; tempo somado abaixo de 0):

| Onda | Assist. 1,0 | 0,65 | 0,3 | 0 |
|---|---:|---:|---:|---:|
| `parede` | 0,03 (0 s) | −0,01 (1,6 s) | −0,32 | −0,37 |
| `cavada` | −0,01 (1,2 s) | −0,02 (3,1 s) | −0,45 | −0,48 |
| Maresias | 0,07 (0 s) | −0,02 (1,7 s) | −0,57 | −0,53 |
| Macumba | 0,04 (0 s) | −0,01 (1,5 s) | −0,34 | −0,42 |
| Arpoador | 0,02 (0 s) | −0,01 (2,1 s) | −0,45 | −0,44 |
| Itaúna | −0,03 (2,2 s) | −0,02 (3,1 s) | −0,52 | −0,47 |

  Não fechou por completo: com assistência o reto ainda encosta no pé da onda (até 3% da altura da face abaixo de
  zero, por 1 a 3 s somados numa onda inteira); não vai mais parar no flat. Em todas as células o reto faz zero ponto.

### 12.4 No ar

Tabela 11.4 atualizada. Resumo: (a) **flip só com o segundo dedo** (`action` apertado no gesto, ou salto carregado
até `FLIP_CHARGE 0.3`); sem isso, puxar para baixo só ajusta a descida e não sai nem aviso de flip; (b) com
assistência a deriva para a base é cortada conforme o chão embaixo se aproxima do flat (`AIR_SAFE_*`), porque o
casual segurava o dedo para baixo o voo inteiro e pousava no plano (33% de quedas no Iniciante na primeira medição);
(c) **pouso poupado**: com assistência, pouso de qualidade ≥ `LAND_SPARE_Q1 0.45` no Iniciante (≈ 0,68 no
Intermediário; sem perdão de 0,3 para baixo; nunca em flip) não derruba quem já vinha sem equilíbrio — sobra
`LAND_SPARE_BAL 0.1`. Pouso ruim derruba como antes.

Com o jogador roteirizado da rodada 2 (comanda o flip 0,25 s depois de decolar; Maresias, Itaúna e Prainha, médio e
grande, 6 sementes): **sem o botão, 0 flip em 697 aéreos** (e nenhum aviso); com o botão apertado junto do puxão, o
flip sai em 100% dos voos de 1 s ou mais em todas as assistências (203/203, 198/198, 159/159, 112/112), com pouso
limpo em 58–66% deles. Os robôs `variado` e `excelente` não fazem backflip (nunca fizeram): continuam pagando por
aéreo, air reverse e 360.

### 12.5 Teto de 30 s

`RIDE_MAX 30`: aos 27,5 s sai `warn` `fechando` com `last: true` e texto "Última seção"; aos 30 s a onda termina em
pé com **`end.reason: 'time'`** (com assistência ≥ 0,5 o surfista endireita antes, dentro dos 30 s). Quem está no ar
na hora pousa e sai logo: nesses casos a onda pode passar de 30 s em até ≈ 1 s (teste M19: nunca mais de 31 s).

### 12.6 Reconhecimento que a física passou a informar

`turnEnd` ganhou `jitter` (o maior tremor do comando durante a curva, na mesma medida de `TUBE_JITTER`): o carve de
topo da onda cheia (pontuacao.md, seção 15) só vale com `jitter < 2,0`. Um casual que sobe e desce tem ≈ 1,0–1,1; o
zigue-zague de 40 ms, 16.

### 12.7 Campos e eventos novos (para quem consome)

- `end.reason: 'time'` (o app já traduz como "Onda completa").
- `warn` `espuma` com `push`, `window`, `left`; `warn` `fechando` com `last: true` no teto de 30 s.
- `state.waveLag` (s), `state.rescue` (s), `turnEnd.jitter`.
- `ride.wave` é `ElasticWave`: `ride.wave.base` é a onda original, `ride.wave.lag` o atraso.

### 12.8 Testes

`node --test "tests/sim/*.test.js"`: **53 testes, 53 passam** (eram 46). Novos: M15 (casual na simulação contra as
metas do teste de aceitação, três aberturas de dedo), M16 (Macumba paga), M17 (a onda espera e empurra conforme a
assistência), M18 (o reto não vai para o flat com assistência), M19 (teto de 30 s), M20 (pouso poupado), P13 (teto
da nota por número de manobras).

Testes meus que mudei, e por quê:
- 2, 3, 5b e 14 (física): aceitam `end.reason: 'time'`, ignoram os passos de saída, e as corridas contra o peel
  (5b, 14) rodam com assistência 0,3 — com mais do que isso a onda espera e a corrida deixa de medir o pump.
- 11 (custo do passo): passou a tomar a melhor de três passadas. A máquina estava com carga 12–15 durante a rodada
  e a primeira passada (JIT frio) estourava os 30 µs; o limite não mudou. Medido lado a lado, o passo novo custa o
  mesmo que o da rodada 2 (≈ 2–3 µs em regime).
- M11 e M12 (flip): os jogadores roteirizados passaram a apertar o botão; M12 ganhou o caso "sem botão não há flip".
- M18 (novo) mede os primeiros 10 s e aceita mínimo de u > −0,03 com assistência (ver 12.3).

### 12.9 Limitações desta rodada

- O casual que só sobe e desce repete o mesmo aéreo: a punição de repetição leva o sexto aéreo a 80 pontos. É a
  regra funcionando, mas o jogo ainda não ensina a variar; isso é assunto de tutorial e HUD.
- No Intermediário o casual ainda cai em 1–2 ondas de 12 (lábio, bico) e o reto para a praia termina na espuma aos
  11–15 s depois de gastar os dois empurrões.
- O elástico muda o tempo da onda: replays e fantasmas precisam gravar `waveLag` (ou os comandos) para reproduzir.
- Nada disto foi sentido na mão: os números vêm de robôs na simulação e de toque emulado em Chromium sem tela.

## 13. Rodada 4 — intenção: o perdão cobra evidência antes de pagar

Pedido da direção: a rodada 3 fez a onda perdoar o casual, e com isso o aleatório passou a pontuar (QA viu uma
onda aleatória de 5.190 pontos) e o casual que só sobe e desce recebia uma fila de aéreos. Regra de ouro:
**comando aleatório não pode superar habilidade.** Tabelas antes × depois: `docs/relatorios/pontuacao.md`, seção 16.
Contrato: `docs/MANOBRAS-E-PONTUACAO.md`, §8.

Nada aqui foi sentido na mão: tudo é robô na simulação e toque emulado em Chromium sem tela.

**Profissional (assistência 0) não muda.** Antes da troca do `Math.hypot` (13.7), 546 ondas (14 praias × 13 robôs
× 3 sementes) deram o mesmo resumo (pontos, nota, manobras, posição final com 6 casas) na simulação da rodada 3
e na desta rodada — mesmo `sha1`. Todas as regras abaixo têm `assistência > 0` (ou `≥ 0,25`) na condição.

### 13.1 Bater no lábio × decolar (`_airOK`, `commit`)

- **Trava de decolagem** (assistência ≥ `AIR_GATE_A 0.25`): com um dedo só, o lábio só lança quem vinha com o dedo
  para a crista havia `AIR_GATE_T 0.35 s`, sem tremer (`AIR_GATE_JIT`), com a parte do dedo para a frente
  `diag ≥ AIR_DIAG0 0.3` e velocidade no lábio ≥ `AIR_GATE_V1 10.6` (diag 0,3) → `AIR_GATE_V0 8.0` m/s (diag ≥ 0,5),
  escalada por √(H/2). Botão segurado ou pulo carregado decolam sempre.
- **Compromisso com o lábio** (`commit`): dedo acima de `HIT_Y 0.5` por `HIT_T 0.25 s` → a assistência não
  redireciona cedo; na subida em pé (≥ `HIT_BETA` 50°) a crista só começa a virar a prancha acima de `HIT_U 0.94`;
  a cavada fecha quando a virada começa. Resultado: subida reta e virada no lábio = batida. (Com `HIT_U` em 0,86 o
  robô de cavada+batida, no Intermediário, passou a tirar snaps de 77–85° no lugar das batidas de 97–100°; em 0,94
  as batidas voltaram. E sem a condição de subida em pé o casual, que sobe em diagonal, ficava com viradas de
  ~64° que não são manobra nenhuma.)
- A virada que o lábio dá na prancha, quando menor que 0,3 rad (17°) e no mesmo sentido da curva em curso, soma-se
  a essa curva em vez de fechá-la e abrir outra (só com assistência): o contato com o lábio fica registrado na
  curva do jogador.

### 13.2 De quem é a curva (`turnEnd.own`)

`_owns(dir, psiV)`: o giro é do jogador se o dedo pede rotação naquele sentido, ou a prancha já aponta para onde o
dedo aponta (`OWN_ALIGN` 25°), ou o dedo pede o oposto (`OWN_FLIP` 150°: qualquer sentido serve). O giro sem dono
fica pendente e é adotado se o comando chegar em `ownGrace = 0,15 + 0,35 × assistência` s (0,5 s no Iniciante,
0,38 s no Intermediário, 0,26 s no Avançado; some até 1,7 × isso). Enquanto há giro pendente, a curva não fecha
antes de `OWN_HOLD` 0,9 s (nem de 1,7 × a folga): espera o comando. `turnEnd.own` = fração do giro que foi do
jogador. Sem assistência é sempre 1.

A folga era `0,15 + 0,13 × assistência` (0,28 s no Iniciante) até o fim da rodada; com ela só um robô de 0,2 s de
reação era dono das próprias batidas (13.10).

Curva mínima que vira `turnEnd`: 50°, como sempre — salvo, com assistência, a virada que aconteceu no terço de
cima (`uMax ≥ 0,85`) e saiu descendo (seno da saída < −0,5), que vira evento a partir de 38° no Iniciante e 41° no
Intermediário (`TURN_MIN_EASY` 12° × suave(0,3; 0,8; assistência)). Do Avançado para baixo, 50°.

Defeito corrigido em `_pivotTurn`: um segundo contato com o lábio sem giro nenhum (≤ 0,02 rad) fechava a curva em
curso, e com ela a espera pelo comando; agora a curva em curso continua.

### 13.3 Controle (`state.control`)

`control = (1 − suave(0,06; 0,22; ovr)) × (1 − suave(0,40; 0,60; fid))`, 1 sem assistência.

- `ovr`: média móvel (4 s) de "a assistência está guiando": o comando final difere do pedido do dedo (cosseno de
  0,82 a 0,17) por mais de `CTL_GRACE 0.3 s` seguidos; ou a espuma está empurrando (`pushT`); ou a onda está
  esperando (`need` do elástico > 0,75 por mais de 1,2 s). A regra "na crista não há mais para onde subir" não
  conta (é física, não assistência).
- `fid`: média móvel (1,5 s) de "dedo inquieto": o comando mudou mais de 0,6 em 0,25 s.

Medido — média do controle no tempo de face, 8 praias × 8 sementes, Iniciante / Intermediário:

| quem | p05 | p50 |
|---|---|---|
| casual, iniciante, cutback, floater, pump | 0,99–1,00 / 0,99–1,00 | 1,00 / 1,00 |
| cavada+batida | 1,00 / 0,89 | 1,00 / 1,00 |
| variado | 0,88 / 0,76 | 1,00 / 1,00 |
| excelente | 0,81 / 0,74 | 1,00 / 1,00 |
| tubo | 0,79 / 0,76 | 1,00 / 1,00 |
| variado com mãos humanas (160 ms de atraso, 15° de ruído, 15 % de erro) | 0,73 / 0,74 | 0,99 / 0,99 |
| excelente com mãos humanas | 0,67 / 0,71 | 0,99 / 0,97 |
| zigue-zague de 1 s por lado | 1,00 / 0,64 | 1,00 / 1,00 |
| lento | 0,11 / 0,33 | 0,35 / 0,45 |
| batucada | 0,08 / 0,14 | 0,22 / 0,37 |
| dois dedos | 0,07 / 0,25 | 0,15 / 0,42 |
| aleatório | 0,03 / 0,08 | 0,05 / 0,17 |

O fator de comando da nota (`scoring.js`, de 0,45 a 0,8) tem custo para quem pilota: na pior de vinte ondas o
excelente com mãos humanas (controle médio 0,67) perde 25 % da nota e o variado (0,73) perde 8 %; na mediana,
nada. No Avançado (0,3) todos os que pilotam ficam em 0,82–1,00 e os aleatórios sobem (lento p50 1,00, dois dedos
0,76): ali o controle quase não separa.

### 13.4 Floater (`_floatOK`, `floatBeta`)

Com assistência, só entra no floater quem tinha o dedo para a crista (> `FLOAT_UP_Y 0.12`) havia `FLOAT_UP_T 0.25 s`;
a diagonal de entrada aceita passa de `FLOAT_BETA` 35° para 35° + 15° × assistência. Na onda da lição (Conceição,
roteiro parede/fechada), dedo a um ângulo fixo acima da linha depois do aviso "Seção fechando" (6 sementes × 5
atrasos = 30 tentativas por ângulo), floaters pagos, rodada 3 → agora:

| ângulo | Iniciante | Intermediário |
|---|---|---|
| 10° | 30 → 30 | 30 → 30 |
| 20° | 29 → 29 | 24 → 24 |
| 30° | 28 → 28 | 20 → 20 |
| 40° | 18 → 27 | 24 → **17** |
| 50° | 2 → 28 | 0 → 27 |
| 60° | 2 → 28 | 1 → 28 |
| 75° | 7 → 28 | 1 → 28 |
| 90° | 1 → 27 | 0 → 28 |

Os 40° no Intermediário pioraram (24 → 17) e não investiguei por quê. Parado, com o dedo para baixo ou reto para
a frente, ninguém entra no floater nessa onda — nem antes, nem agora (6 sementes, quatro níveis).

### 13.5 Reconhecimento (tricks.js)

`TrickRecognizer(wave, state, assist)` — terceiro parâmetro novo. Curva de topo com `own < 0,15` não é manobra;
qualidade × 0,3..1 até `own` 0,6; cavada pede `own ≥ 0,5`. Com assistência: batida pelo toque no lábio sem evento
`lip` pede parede em pé (`sigMax ≥ 0,45`); rasgada que chegou a u ≥ 0,95 pede 88° em vez de 100°; cutback só é
confirmado pela volta do jogador (`own ≥ 0,4`, até 2,6 s). Aéreo, floater e tubo levam o menor controle entre a
entrada e a saída.

Curva de topo de quem chega atrasado (13.10), com `e = suave(0,3; 0,8; assistência)` (1 no Iniciante, 0,78 no
Intermediário, 0 do Avançado para baixo): a curva que começa na horizontal (`kind: 'carve'`) vale como curva de
topo se chegou a `uMax ≥ 0,85` e saiu descendo (`upOut < −0,5`); o carve de topo pede 75° − 32° × e (43° / 50°),
com qualidade base 0,1 em vez de 0,2 abaixo de 75°.

A subida que justifica uma manobra de topo (`CLIMB` 42 % da face desde a última) passou a ser medida, com
assistência, **até o começo da curva** (`_lowAt(t0)`), não até o fim dela: como a curva agora pode começar lá em
cima, o que ela mesma descia contava como subida, e a continuação da descida depois de uma batida pagava um carve
de topo (0,97 vez por onda no casual do Intermediário; 0 depois da correção). Sem assistência nada muda.

### 13.6 Campos novos (para quem consome)

- `state.control` (0..1) — novo. `turnEnd.own` (0..1) — novo.
- `trick.control` — só quando < 1; abaixo de 0,4 vem com `dirty: true`. `score.tricks[].control` — sempre.
- Nenhum evento mudou de nome nem perdeu campo. O `trick` do cutback sai mais tarde com assistência (depois da volta).
- **`SIM_VERSION` precisa subir** (`src/app/setup.js`, fora do meu escopo): com assistência o resultado numérico
  mudou; replays e desafios diários gravados na versão 1 não repetem.

### 13.7 `Math.hypot` fora de `src/sim/wave.js` (item 5)

As 7 chamadas saíram (`front`, `back`, `frame`); `back()` deixou de criar uma função por chamada. Melhor de 12
passadas no Node, máquina dividida com as outras frentes: `front` 49–78 → 22–24 ns; `back` 120–133 → 43 ns;
`frame` 1.255–1.967 → 1.105–1.193 ns; `ride.step` sem diferença mensurável (2,3–3,4 µs). O ganho de quadro é da
malha (`src/render/waveMesh.js`, que não é meu) e não foi medido aqui.

**Muda o último bit**: `sqrt(a² + b²)` ≠ `hypot(a, b)`. Em 1.260 ondas (14 praias × 10 robôs × 3 sementes × 3
níveis) o estado final ficou idêntico bit a bit em só 132; **pontos, nota e manobras ficaram iguais nas 1.260**, e
o resumo de 6 casas do Profissional manteve o mesmo `sha1`. `back()` só é chamado pela malha e não muda a
simulação. É mais um motivo para o `SIM_VERSION` subir — uma subida só cobre as duas coisas.

### 13.8 Robôs e testes

- `aerial`: desce e tenta de novo quando não decola (antes ficava com o dedo para cima para sempre, porque contava
  com o voo). `batucada`, `lento`, `doisDedos`: os estilos aleatórios pedidos, com semente.
- `tests/sim/intencao.test.js` (novo, 11 testes): I1 subir reto não decola e o casual varia; I2 quem quer voar voa
  (diagonal + velocidade, segundo dedo, Profissional igual); I3 aleatório × casual por praia e nível; I3b o limite
  do zigue-zague de 1 s; I4 `control` e `own`; I5 placar (controle, comando da onda, piso da curva repetida);
  I6 Macumba e escada; I7 cutback; I8 floater na onda da lição; I9 o casual com mãos humanas continua dono das
  curvas; I10 uma subida, uma manobra de topo.
- M17 (meu, da rodada 3) trocou o casual pelo `lento` como quem fica para trás: o casual deixou de se atrasar no
  Iniciante nessas ondas (não decola mais), então o elástico não era exercitado e o teste media zero.
- `npm test`: verde no fechamento; o número está no relato final (outras frentes acrescentaram testes ao mesmo
  diretório durante a rodada).

### 13.9 Limitações desta rodada

- Zigue-zague em ressonância (0,75–1,5 s por lado) e dedo lento de arrastos longos: ver "O que não fechou" na
  seção 16 do relatório de pontuação.
- Depois de um empurrão da espuma o controle leva 5–7 s para voltar a 0,9 (p90 7–10 s; a memória é de 4 s). É de
  propósito (quem foi salvo pela onda não estava pilotando), mas quem é salvo e logo acerta uma manobra recebe
  pouco por ela. Na simulação (14 praias × 6 sementes, mãos humanas): o casual não é empurrado nenhuma vez no
  Iniciante e 1 vez em 84 ondas no Intermediário; o variado é empurrado em 12 de 84 (Iniciante) e 10 de 84
  (Intermediário), e as manobras dos 8 s seguintes saem com controle médio 0,37 e 0,07. Testei o empurrão contando
  pela metade ou nada (`CTL_PUSH`; medido antes do ajuste de 13.10): o variado ganha 3 pontos por onda e o dedo lento sobe de 359 para 392 / 481
  (dois dedos 191 → 233 / 381; nota p95 do lento fecha em 5 → 3 → 0 praias). Ficou contando cheio. Num jogador de
  verdade isso pode pesar mais do que nos robôs.
- O iniciante de senoide lenta (robô `beginner`) faz 1.381 pontos por onda no Iniciante (rodada 3: 1.489). Antes
  do ajuste de 13.10 fazia 923: tinha perdido a fila de aéreos (2,5 → 0,9 por onda, medido então) e metade das
  curvas dele era feita pela assistência com o dedo ainda para cima. Continua acima de todo aleatório e abaixo do
  casual.
- No Avançado (0,3) o casual ainda cai em 54 % das ondas (era 69 %): a mediana dele é zero em 7 das 14 praias e a
  meta "p95 do aleatório < mediana do casual" perde o sentido ali.
- No Avançado, o robô de cavada+batida tira duas batidas seguidas sem cavada no meio (a menos de 1,5 s) 0,28 vez
  por onda; era 0,03 antes do ajuste de 13.10 e 0 na rodada 3. Não investiguei.

### 13.10 Mãos humanas — a regressão que os robôs rápidos escondiam

**Robô, não gente.** `humanize` acrescenta 160 ms de atraso, 15° de ruído e 15 % de comandos perdidos aos mesmos
robôs. Medi isso só no fechamento da rodada. Com a folga de reação de 0,28 s o casual com essas mãos fazia, no
Iniciante, 1.880 pontos e 6,7 manobras por onda, com 8 s ou mais sem nenhuma manobra em 47 de 64 ondas (rodada 3:
3.018 / 11,3 / 5 de 64); no Intermediário, 1.924 / 5,6 / 51 de 64 (rodada 3: 2.979 / 8,9 / 8 de 64).

Três causas, medidas em 8 praias × 8 sementes:

1. O lábio vira a prancha antes do dedo descer; com 0,36 s de reação o comando chegava depois da folga e a virada
   ficava sem dono (dono médio das viradas no lábio 0,34 no Iniciante e 0,24 no Intermediário; agora 0,98 e 0,88).
2. Com o dedo atrasado o começo da virada é da crista: o que sobra para medir tem menos de 50° e começa na
   horizontal — não virava evento ou não era curva de topo.
3. O defeito do segundo contato com o lábio (13.2).

Correções: 13.2 (folga, espera, curva mínima, defeito) e 13.5 (curva de topo atrasada; subida medida até o começo
da curva). Estado final, mesma medida: Iniciante 3.676 / 12,6 / 8 de 64; Intermediário 3.206 / 10,3 / 21 de 64.
Subidas do casual que não deram nem voo nem manobra (`bench topo`, 8 × 8): Iniciante 30 de 418 com mãos rápidas e
95 de 397 com mãos humanas (rodada 3: 30 de 434 e 42 de 404); Intermediário 101 de 456 e 131 de 415 (rodada 3:
97 de 433 e 77 de 401). **Com mãos humanas ainda se perde mais subida do que na rodada 3**; leitura minha: o que compensou nos
pontos foram as manobras de topo no lugar dos aéreos.

O preço: o zigue-zague de 1–1,5 s por lado recuperou parte do que tinha perdido (pontuação, 16.4). O Profissional
continua idêntico (hash dos pontos de 546 ondas igual ao da rodada 3).

Suposição, não medida: que esses três números representem uma pessoa.
