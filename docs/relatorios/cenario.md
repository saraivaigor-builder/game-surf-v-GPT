# Cenário das 14 praias — relatório (rodadas 2 e 3)

Escopo desta rodada: `src/render/scenery.js`, `src/render/scenery/**`, `dev/cenario.*`,
`tests/render/cenario-corredor.test.js` (novo), `docs/capturas/cenario-*` e este arquivo.
Nada fora disso foi editado por mim. `view.js`, `camera.js` e `env.js` mudaram durante a rodada pelas mãos de
outros agentes (a view passou a aplicar `userData.sun`); o que eu precisaria fora do meu escopo está na seção 9.

## Rodada 3 — direção de arte (silhueta, matéria, luz, distância)

A rodada 2 acertou a geometria (nada cruza a onda), mas os marcos, afastados e ampliados, liam no quadro de jogo
como cones e domos de uma cor só. Esta rodada não mexe no contrato nem no corredor: muda **forma, material e ar**.
As seções 0 a 10 abaixo são da rodada 2 e continuam valendo, salvo onde esta seção diz o contrário
(orçamento, "o que continua fraco", perspectiva aérea).

Mesmas ressalvas de sempre: **nenhuma foto ou mapa foi consultado** (tudo de memória e da pesquisa em texto) e
**nada foi visto em aparelho** (Chromium com GL por software).

### R3.1 O que mudou, por arquivo

- **`scenery/material.js`**
  - Tipo novo de terreno, **MACIÇO (6)**: a cor do vértice é a da ROCHA; a mata vem de dois uniforms por praia
    (`uMata1`, `uMata2`) e a fronteira rocha/mata é decidida **por pixel** com ruído (não por vértice). Rocha com
    estrias verticais, manchas de umidade e placas claras; mata com copas mosqueadas e brotos amarelados; casario
    de encosta em células de 7,5 m que somem para o tom médio quando não cabem no pixel; faixa molhada e linha de
    espuma ao pé do costão, com altura que cresce com a distância. Custo: 5 amostras do ruído compartilhado por
    pixel de relevo (eram 4). Nenhuma textura nova.
  - Luz: difusa envolvente, ambiente com o brilho do horizonte do lado do sol e nas faces verticais, e **contorno
    aceso contra a luz** (calculado com a normal da malha, não a do relevo de ruído).
  - **Perspectiva aérea própria** no lugar do `applyFog`: densidade igual à da água ao nível do mar
    (`uNevoa` ≈ 0,8 a 1,0), caindo com a altura (escala de 75 m), cor tirada do céu um pouco acima do horizonte,
    e um termo `ar` por peça que afasta os planos de fundo. É o que dá o degradê base → topo e a série de planos.
  - Fachada: bandas de varanda e pilares só quando resolvidos; de longe vira tom médio por prédio (acabou a
    grade de janelas em retrato); janelas acesas esparsas.
- **`scenery/formas.js`**
  - `morro`/`campo`: **setores** por azimute (flanco mais curto ou mais longo, perfil, rocha nua numa faixa de
    altura, casario), perfil paramétrico (`agulha` com `torre`, `talude`), `aneis` (junta a grade no cume),
    `cumeNu`, `ond` (crista ondulada nos cordões), `chao: 'areia'`, `ar`.
  - `mataNoContorno`: copas (5 a 12 m, mais largas que altas) postas onde a silhueta aparece para quem está no
    corredor, **assentadas na malha** (antes flutuavam sobre o campo analítico).
  - `serra` emite MACIÇO; `igreja` de cal lisa com vão do sino; 22 % dos prédios mais baixos.
- **`scenery/praias.js`**
  - Ajudantes: `FRENTE(p)` (ângulo de um ponto para quem surfa), `pontas()` (pontas em planos, cada uma mais
    longe e com mais `ar`), `pedraDaGavea()`; `braco`, `morroDoPico`, `doisIrmaosNoronha`, `montao`,
    `alcatrazes` refeitos.
  - **Arpoador**: Dois Irmãos assimétrico (o Maior em ponta com a laje nua para o mar, Vidigal na encosta, o
    Menor mais redondo com a descida longa para terra); Pedra da Gávea como BLOCO de topo chato com a Pedra
    Bonita de ombro; costa de São Conrado em planos; Cagarras como ilhotas de costão a prumo.
  - **Noronha** (Cacimba, Boldró, Bode, Conceição): Pico em **dente** (torre de fonolito estriado sobre talude
    de mata); Dois Irmãos como dois rochedos mais altos que largos, a prumo por fora e mansos para o vão.
  - **Maresias**: Serra do Mar em planos dos dois lados, Ilhabela ao fundo, Montão de Trigo em cone de mata
    com ombro, Alcatrazes em crista de dentes.
  - **Itaúna**: igreja branca com torre mais para dentro do promontório (cabe deitado e em pé), costa de Ponta
    Negra e morros de Maricá ao fundo.
  - **Praia Grande**: Ilha Anchieta com morro principal e ombros (era um domo). **Macumba**: Gávea em bloco,
    tômbolo de areia. Todas: `nevoa` recalibrada para o modelo novo.
- **`scenery/malha.js`**: `TIPO.MACICO`. **`scenery.js`**: passa a paleta da praia aos uniforms da mata.
- **`tests/render/cenario-orcamento.test.js`** (novo, 14 testes): teto de triângulos, 2 draw calls, sem textura
  própria, `userData` do contrato, marco em `landmarks[0]`, atributos do maciço em faixa, sem NaN.

**Liberdades de geografia** (além das da rodada 2): a Gávea no rumo 17,5° do Arpoador (entre o sol do poente e
o Irmão Maior); Cagarras a 2 km; os Dois Irmãos de Noronha com 168 a 190 m (o real tem cerca de 90 m); a camada
de Ilhabela em Maresias e a costa a oeste de Itaúna postas de memória; igreja de Itaúna em escala 2,3.

### R3.2 Alguém que conhece o lugar reconheceria? (0 a 10, no quadro de jogo)

| Praia | Nota | Por quê |
|---|---|---|
| Arpoador | 7 | Deitado, ao pôr do sol: Dois Irmãos com a laje, a Gávea em bloco atrás e o sol entre os dois. Em pé a câmera olha ao longo da praia e o morro sai do quadro (vale 4). Os dois picos ficam com altura aparente parecida demais. |
| Cacimba do Padre | 6 | Gêmeos com o sol no vão e o Pico em dente: na bancada é o cartão-postal. No jogo a onda grande deixa só as pontas acima da crista e a câmera de tubo vira para a praia. |
| Boldró | 7 | O Pico em dente de rocha estriada, contra o sol. O resto é genérico. |
| Bode | 6 | Dois Irmãos de perto; os dois rochedos são parecidos demais entre si. |
| Conceição | 7 | O Pico enorme sobre a praia, como é lá. A melhor leitura de Noronha. |
| Maresias | 5 | Serra em planos e o Montão em cone: lê "litoral norte de São Paulo", não "Maresias". |
| Itamambuca | 4 | Costões e ilhas em planos; bonito ao amanhecer, genérico. |
| Camburi | 4 | Idem; o Montão ao fundo ajuda pouco. |
| Félix | 4 | Costão grande de mata com pedra na base; genérico. |
| Praia Grande | 4 | Anchieta virou ilha de mata com morro e ombros; não conferi o perfil real. |
| Prainha | 5 | Costão alto de mata com rocha: Zona Oeste do Rio, não especificamente a Prainha. |
| Grumari | 4 | A restinga não entra no quadro de jogo (a câmera olha para o mar); sobra costão e ilhas. |
| Macumba | 5 | Pedra do Pontal como ilhota redonda; a Gávea em bloco só aparece, pequena, nas direitas. |
| Itaúna | 6 | Igreja branca com torre no promontório de rocha. A onda grande corta a igreja pela metade em parte da onda; nas direitas não há marco (é mar aberto de verdade). |

Resumo sem enfeite: as cinco praias com marco de verdade (Arpoador e as quatro de Noronha) passaram de "cone
laranja" para "aquele lugar"; Itaúna ganhou a igreja legível; as outras oito ganharam matéria, luz e distância,
mas **não ganharam identidade** — leem como tipo de litoral.

### R3.3 Custo medido

Triângulos por nível (iguais no Node e na bancada), todos com `recusados = 0`:

| Praia | baixo (9 000) | médio (18 000) | alto (30 000) | draw calls | montagem a frio, alto (ms) |
|---|---|---|---|---|---|
| cacimba | 4 570 | 9 500 | 15 875 | 2 | 55,9 |
| boldro | 3 694 | 7 489 | 12 595 | 2 | 41,0 |
| bode | 4 514 | 9 254 | 15 623 | 2 | 45,5 |
| conceicao | 3 804 | 7 652 | 12 657 | 2 | 24,2 |
| maresias | 6 707 | 14 610 | 24 427 | 2 | 38,1 |
| itamambuca | 4 864 | 10 403 | 17 312 | 1 | 26,4 |
| camburi | 6 034 | 13 158 | 22 172 | 2 | 33,3 |
| felix | 3 396 | 6 988 | 11 497 | 2 | 25,9 |
| praia-grande | 6 599 | 12 337 | 19 569 | 2 | 25,3 |
| arpoador | 7 938 | 15 183 | 24 472 | 2 | 45,9 |
| prainha | 4 333 | 8 885 | 14 776 | 2 | 22,1 |
| grumari | 4 704 | 9 760 | 16 029 | 2 | 31,6 |
| macumba | 6 199 | 11 189 | 17 664 | 2 | 37,8 |
| itauna | 4 617 | 9 058 | 15 075 | 2 | 47,3 |

- Pior uso do teto: Arpoador, 88 % no baixo, 84 % no médio, 82 % no alto.
- Montagem no navegador (bancada, Chromium com GL por software, máquina dividida com outras frentes): a frio
  de 22 a 56 ms; repetida 5× por nível, médias de 4 a 27 ms e pior caso isolado 47,8 ms. No Node, pior 23 ms.
  Limite: 120 ms.
- 2 draw calls (malha opaca + pontos de luz), 0 texturas próprias. **Não adotei terceiro draw call nem textura.**
- O custo do shader por pixel **não é mensurável aqui** (sem GPU): cresceu 1 amostra de textura e duas
  exponenciais por pixel de relevo.

### R3.4 Capturas

`docs/capturas/cenario-r3-<praia>-{antes,depois}.jpg` (14 praias, deitado: melhor hora, meio-dia e pôr do sol;
colunas: lado dominante aos 3,1 s e 7,1 s, outro lado aos 5,1 s) e
`cenario-r3-{arpoador,cacimba,maresias,itauna}-retrato-{antes,depois}.jpg` (390 × 844, melhor hora e meio-dia).
São do **jogo real** (`window.__game`), nível `medio`, DPR 1. "Antes" e "depois" saíram de duas cópias da mesma
árvore, tiradas no mesmo instante, que só diferem nos cinco arquivos do cenário: o que as outras frentes mudaram
(surfista, HUD, onda) aparece igual dos dois lados.

### R3.5 O que continua fraco

- Oito praias sem identidade própria (tabela acima).
- Em **retrato** a câmera olha ao longo da praia: no Arpoador e na Cacimba o marco principal não entra no quadro.
- **Onda grande** (Cacimba, Itaúna, Maresias) esconde a base ou a metade do marco; na câmera de tubo ele some.
- Dois Irmãos do Rio: assimetria mais fraca que a real; copas de contorno ainda em degraus na teleobjetiva.
- Prédios: sem grade de janelas, mas de longe viram lajes cinzentas lisas, sem vida.
- Restinga, areia, quiosques: existem e não aparecem no quadro de jogo.
- Itaúna nas direitas e Boldró nas direitas continuam sem marco.

### R3.6 Pedidos para a frente de render (e interface)

1. **Câmera em retrato**: a guinada de 60° tira `landmarks[0]` do quadro. Limitar perto de 40° ou puxar a
   guinada para o rumo do marco (o cenário publica `landmarks[0]` e `__marcos()` dá o rumo).
2. **Névoa**: o cenário agora usa a mesma `uFogDensity` da água ao nível do mar. Se a densidade por hora mudar,
   ele acompanha sozinho; não aplicar `applyFog` de novo por cima do cenário.
3. **Contra a luz**: um brilho suave de pós-processo sobre a borda dos morros no poente venderia o contraluz
   que o material já desenha (contorno aceso). Opcional.
4. **Onda grande × marco**: com face acima de ~2,5 m a crista come o marco; subir a câmera 0,3 a 0,5 m nesse
   caso, ou aceitar.
5. **Interface**: em retrato o cartão da primeira onda fica em cima da faixa do horizonte, onde está o cenário.
6. Continua valendo o item 3 da seção 9 (troca de nível no meio da onda reconstrói o cenário).

### R3.7 O que não dá para julgar sem aparelho

- Cor e contraste do degradê de bruma em tela de celular (faixas no poente malva em painel de 8 bits);
- nitidez e serrilhado das copas de contorno (5 a 12 m) e das bandas de fachada com DPR 2 ou 3 — as capturas
  são DPR 1;
- se as estrias da rocha cintilam com a câmera em movimento;
- o custo real do shader na GPU do aparelho e o tempo de montagem em CPU de celular;
- leitura sob sol forte.

**Não verificado nesta rodada:** câmeras de replay e plano de abertura no jogo real (o contrato está coberto pelo
teste, não pelos olhos); noite só no Arpoador, na bancada; nublado uma vez; nível `baixo` com os olhos em quatro
quadros.


## 0. O que vale saber antes de ler o resto

- **Nenhuma imagem ou mapa de referência foi consultado** (rede restrita). Posição de morros e ilhas, orientação
  das praias e forma dos marcos vêm da minha memória e da pesquisa em texto da fase 1. Onde digo "real", leia
  "como eu me lembro". Os azimutes reais do sol foram calculados da latitude (amplitude de ±25,6° em torno de
  leste/oeste a 23° S; ±23,5° em Noronha), não medidos.
- **Não houve teste em aparelho físico.** Tudo saiu do Chromium com WebGL por software: serve para composição,
  não para desempenho.
- **O defeito da rodada 1 (o costão atravessando a onda) está corrigido e coberto por teste.** Para isso todas
  as 14 composições foram refeitas: a rodada 1 fechava as enseadas sobre o pico; agora o meio da baía é mar
  aberto e o marco está longe, no mar.
- O que eu olhei com os olhos e o que não olhei está dito em cada seção e resumido na seção 10.

## 1. O que mudou

1. **Corredor de surfe.** `scenery.js` importa `surfCorridor(beach)` de `src/data/beaches.js` e todas as formas
   de terreno passam por `livraCorredor` antes de irem para a malha. Toda praia virou uma baía: areia quase reta
   no meio (`costaBaia`), costões colados na borda de fora do corredor (`braco`), marcos no mar postos por rumo e
   distância a partir do pico (`R(graus, metros)`), longe e ampliados, com a névoa do cenário mais densa
   (0,36 a 0,46 da névoa do ambiente) para lerem como distância.
2. **`userData.sun`** com as seis horas por praia, na convenção de `env.js` (seção 3). `userData.corridor`
   repete o corredor usado. `userData.landmarks[0]` é agora o marco principal da praia (é dele que a câmera
   parte no plano de abertura).
3. **Teste automático** `tests/render/cenario-corredor.test.js` (`node --test`, sem DOM): 18 testes.
4. **Qualidade**: marco de mar no quadro de jogo para Itamambuca e as cinco medianas; copas recortadas na
   crista da serra, dos costões e das ilhas de mata (`tufo`, 7 triângulos por copa); line-ups refeitos.
5. **Luzes de longe**: as luzes do Vidigal subiram para a parte do Dois Irmãos que passa da crista da onda e só
   acendem à noite (tamanho negativo em `M.luz`, tratado no shader de pontos de `material.js`); ao pôr do sol
   elas salpicavam o morro de branco.
6. **Bancada**: aplica o sol do cenário, mostra a vista do line-up com a onda (como o jogo) e tem `onda=0`.

## 2. Corredor de surfe

### 2.1 Como o código garante

- `K.cor = { hw, zN, zF, folgaX: 12, folgaZ: 100 }`: o corredor do contrato mais **12 m de folga para os lados
  e 100 m mar afora**. O terreno fica fora de `|x| ≤ halfWidth + 12` entre z = −15 e z = −360.
- `livraCorredor` (em `formas.js`) recebe a pegada de cada morro, ilha, laje e pedra **antes** de gerar
  triângulos e desloca a forma inteira até a pegada sair do retângulo. Confere os vértices da pegada e amostras
  ao longo das arestas (um triângulo grande de baixa resolução cortava o canto do corredor em Itaúna com os três
  vértices do lado de fora; o teste pegou, a amostragem das arestas resolveu). Modos por forma: empurrar de lado
  (costões), mar afora (ilhas) ou para a areia (pedras de beira).
- O que foi empurrado fica em `userData.stats.empurrados`. Hoje são ajustes pequenos: Cacimba (ponta da Baía dos
  Porcos, 38 a 40 m para fora), Conceição (braço do Pico, 43 a 45 m), Arpoador (a pedra, 5 m; outra laje, 10 m,
  só no nível alto), Itaúna (promontório da igreja, 15 a 19 m), Bode (laje de beira, 1 a 3 m para a areia). As
  outras nove praias não precisam de empurrão.
- Pontos de luz também são conferidos (poste, janela, farol).

### 2.2 Achado: a onda começa mais longe que os −260 m do contrato

A view posiciona a praia em `shore0 = 85 + c·(duração + 4)` no começo da onda (`view.js`, linha 330) e ela chega
até 48 m. Calculei `shore0` para todos os tamanhos × ventos × marés × 8 sementes por praia. Pior caso, em metros:

| cacimba | boldró | bode | conceição | maresias | itamambuca | camburi | félix | praia-grande | arpoador | prainha | grumari | macumba | itaúna |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 227 | 228 | **268** | **271** | 225 | **303** | 240 | 216 | **300** | **313** | 256 | 233 | **301** | **337** |

Em 7 das 14 praias a linha da onda passa por z < −260, isto é, **fora do corredor declarado**. No jogo real vi o
Arpoador registrar `shoreZ` = 247 m em t = 3,1 s, caindo 4,8 m/s (uns 262 m no início). Por isso a folga de
100 m mar afora: o corredor que eu de fato respeito vai até z = −360. O primeiro terreno acima da água dentro de `|x| ≤ halfWidth`, mar afora, fica em:
Itaúna −478, Conceição −641, Cacimba −658, Macumba −773, Grumari −874, Boldró −903, Bode −951, as demais de
−1 150 para lá. De lado, o terreno mais próximo fica a 16 m (Prainha), 20 m (Arpoador) e 26 m (Félix) da borda do
corredor; nas outras, 31 m ou mais.
O comprimento máximo de onda que achei nas mesmas combinações (158 a 293 m) é menor que `halfWidth` em todas.
Pedido correspondente na seção 9.

### 2.3 Teste automático

`node --test tests/render/cenario-corredor.test.js` monta cada praia em Node (sem DOM) nos três níveis e falha se:

1. algum vértice com y > 0,3 m cair no corredor;
2. algum triângulo, recortado pelo retângulo do corredor, tiver ponto acima de 0,3 m (pega triângulo grande
   que atravessa o corredor com os vértices fora);
3. algum ponto de luz cair no corredor;
4. o mesmo com `zFar − 90 m` (a folga que o achado 2.2 exige);
5. `userData.corridor` diferir de `surfCorridor(beach)`; a montagem tiver recusado geometria por orçamento.

Mais três testes: o contrato de `userData` (marco principal no mar além do corredor, `sun` com as seis horas em
faixa válida e sol das horas douradas abaixo de 8°, câmera do line-up na água e a mais de 25 m de qualquer
terreno); um **controle negativo** (em Arpoador, Félix e Cacimba o corredor alargado em 500 m tem de acusar os
costões, e levado até z = −4 000 tem de acusar as ilhas — prova que o teste enxerga); e o litoral genérico.

Saída da última execução, sobre a compilação final (linhas de duração omitidas):

```
#   cacimba       |x| ≤ 288  baixo: 4180 tris · medio: 8671 tris · alto: 14708 tris
#   boldro        |x| ≤ 281  baixo: 3405 tris · medio: 6823 tris · alto: 11669 tris
#   bode          |x| ≤ 333  baixo: 4101 tris · medio: 8328 tris · alto: 14192 tris
#   conceicao     |x| ≤ 281  baixo: 3711 tris · medio: 7470 tris · alto: 12337 tris
#   maresias      |x| ≤ 275  baixo: 5711 tris · medio: 12277 tris · alto: 20142 tris
#   itamambuca    |x| ≤ 333  baixo: 4965 tris · medio: 10637 tris · alto: 17720 tris
#   camburi       |x| ≤ 267  baixo: 5714 tris · medio: 12467 tris · alto: 20855 tris
#   felix         |x| ≤ 227  baixo: 3579 tris · medio: 7388 tris · alto: 12227 tris
#   praia-grande  |x| ≤ 277  baixo: 6379 tris · medio: 12002 tris · alto: 18813 tris
#   arpoador      |x| ≤ 333  baixo: 7056 tris · medio: 13082 tris · alto: 21094 tris
#   prainha       |x| ≤ 281  baixo: 4398 tris · medio: 9093 tris · alto: 15227 tris
#   grumari       |x| ≤ 250  baixo: 4823 tris · medio: 10013 tris · alto: 16437 tris
#   macumba       |x| ≤ 261  baixo: 6060 tris · medio: 10875 tris · alto: 17072 tris
#   itauna        |x| ≤ 402  baixo: 4281 tris · medio: 8192 tris · alto: 13433 tris
ok 1 - surfCorridor: as 14 praias têm corredor
ok 2 - corredor de surfe livre — cacimba
ok 3 - corredor de surfe livre — boldro
ok 4 - corredor de surfe livre — bode
ok 5 - corredor de surfe livre — conceicao
ok 6 - corredor de surfe livre — maresias
ok 7 - corredor de surfe livre — itamambuca
ok 8 - corredor de surfe livre — camburi
ok 9 - corredor de surfe livre — felix
ok 10 - corredor de surfe livre — praia-grande
ok 11 - corredor de surfe livre — arpoador
ok 12 - corredor de surfe livre — prainha
ok 13 - corredor de surfe livre — grumari
ok 14 - corredor de surfe livre — macumba
ok 15 - corredor de surfe livre — itauna
ok 16 - contrato: marco principal no mar, sol por hora e câmera do line-up em água livre
ok 17 - controle: o teste tem dentes (corredor alargado em 500 m pega os costões)
ok 18 - litoral genérico (praia sem composição) também respeita o corredor padrão
# tests 18
# pass 18
# fail 0
```

### 2.4 Conferência no jogo real

Página real (`http://localhost:5186/`, servida pelo meu build), robô `variado`, 844×390.

**a) As 14 praias nos dois lados — 28 corridas, 274 quadros.** `tools/filmstrip.cjs` não tem como escolher o
lado (o jogo sorteia) e, nesta máquina, leva de 3 a 4 minutos por corrida e às vezes estoura o tempo do
screenshot (item b).
Para cobrir os dois lados usei uma cópia dela, fora do repositório, com três diferenças: força o lado com
`g.action('condicao', { key: 'side', … })`, só desenha os quadros que captura (simulação e câmera avançam igual,
60 passos por segundo) e esconde a interface. Quadros em t = 3,1 s e depois de 2 em 2 s até o fim da onda
(8 a 10 por corrida), condições padrão de cada praia, cenário no nível `medio`.
- **Resultado: em nenhum dos 274 quadros há terreno cortando a onda ou o surfista**; nenhuma corrida teve erro
  de página. Vi os 274 em folhas com 200 px por quadro (`cenario-jogo-real-todos-1..2.png`), 112 deles (começo,
  dois do meio e fim de cada corrida) a 422 px (`cenario-jogo-real-1..4.png`) e alguns em tamanho cheio: os
  quadros de tubo de Félix, Grumari, Maresias, Prainha e Itaúna, em que a terra aparece perto da onda.
- **Depois dessas 28 corridas fiz um último ajuste**: luzes do Vidigal (item 5 da seção 1) e lua mais baixa.
  Ele só toca o Arpoador, mas ali as luzes consomem a sequência pseudoaleatória da praia e alguns elementos
  espalhados mudaram de lugar (13 088 → 13 082 triângulos no nível médio). Por isso **repeti o Arpoador no build
  final**: esquerda e direita ao pôr do sol (20 quadros) e esquerda à noite (3 quadros), sem terreno na onda
  (`cenario-arpoador-build-final.png`), mais o teste do corredor (18/18, saída acima). Nas outras 13 praias a
  geometria é a mesma das 28 corridas (mesmas contagens de triângulos no teste).

**b) Ferramenta oficial, comando do pedido** (`--bot variado --every 2 --frames 8 --start 2`). Ela completa
quando a máquina deixa; três praias tentadas, duas completas.
- **Arpoador, build final: completa**, 8 quadros (t = 3,1 a 17,1 s, esquerda), 221 s, saída 0. Dois Irmãos e sol
  no quadro do começo ao fim, **sem terreno na onda nem no surfista**
  (`cenario-ferramenta-oficial-arpoador-build-final.png`). Foi a segunda tentativa no build final; a primeira
  parou no quadro 3 pelo estouro descrito abaixo (três quadros gravados, também sem terreno na onda).

No build anterior ao ajuste de luzes:
- **Macumba: completa**, 8 quadros (t = 3,1 a 17,1 s), 206 s. Sem terreno na onda.
- **Arpoador e Itamambuca: pararam no quadro 5** com `page.screenshot: Timeout 30000ms exceeded` (cinco quadros
  gravados em cada, t = 3,1 a 11,1 s, sem terreno na onda). Repeti o procedimento da ferramenta no Arpoador com
  240 s de espera no screenshot e registrando tempos: os 8 quadros saem (t = 3,1 a 17,1 s, esquerda, sem terreno
  na onda), cada captura depois da primeira leva de 24 a 42 s, e o governador de qualidade sobe de `medio` para
  `alto` entre t = 7 e 9 s (o passo manual informa 1/60 s por quadro). Ou seja: o estouro é da captura em GL
  por software, não um travamento. Mais cedo na rodada a ferramenta tinha completado o Arpoador (8 quadros, 3 min 2 s) num build
  intermediário; e uma tentativa com capturas minhas rodando em paralelo parou no quadro 1 ou 2 pelo mesmo
  estouro. Folha: `cenario-ferramenta-oficial.png`.
- **Não rodei a ferramenta oficial nas outras 11 praias**, e Itamambuca ficou só com os cinco primeiros quadros.

**c) Fora do corredor a onda encontra os costões.** A malha da onda é uma reta sem fim em x; além de
`halfWidth` ela cruza os costões que fecham a baía. Nos quadros de tubo (câmera olhando ao longo da linha) isso
aparece como espuma morrendo no pé do costão, a 200 m ou mais do surfista. Não é a onda nascendo de dentro da
pedra, mas também não é um encontro desenhado. Pedido na seção 9.

**d) Retrato** (390×844): três corridas no jogo real (Félix e Itaúna de dia, Arpoador à noite), 6 quadros cada,
sem terreno na onda (`cenario-retrato.png`). As outras 11 praias não foram vistas em retrato.

## 3. Sol por praia e hora

Convenção conferida em `env.js`: `az` em graus, 0 = sobre o mar atrás da onda, positivo = para a direita de quem
olha o mar, 180 = sobre a terra; direção = `(sin az·cos el, sin el, −cos az·cos el)`. A view lê
`userData.sun[hora]` em `setBeach`, limita a elevação a 2°–89° e reaplica o ambiente; conferi no jogo real que o
preset em uso é o da tabela (por exemplo Arpoador ao pôr do sol: `az 24, el 6`; Itamambuca ao amanhecer:
`az −32, el 5`). **À noite o preset não tem disco e a view trata a posição do cenário como a da lua** (disco
fraco e reflexo na água; os refletores continuam iluminando o surfista). Só o Arpoador aceita noite no jogo
(pedi noite na Cacimba e o jogo manteve o pôr do sol).

Elevações: amanhecer 5°, manhã 16°, meio-dia 76°, tarde 11° (13° em Noronha, 12° no Arpoador), pôr do sol 6°,
lua 19° (18° no Arpoador).

| Praia | amanhecer | manhã | meio-dia | tarde | pôr do sol | lua | Onde o sol dourado aparece no quadro de jogo |
|---|---|---|---|---|---|---|---|
| cacimba | 130 | 122 | 40 | −21 | **−13** | −13 | pôr do sol no vão dos Dois Irmãos, nos dois lados |
| boldró | 130 | 122 | 40 | −19 | **−11** | −13 | pôr do sol no mar, colado aos Dois Irmãos, nos dois lados |
| bode | 130 | 122 | 40 | −23 | **−15** | −13 | pôr do sol nos Dois Irmãos, nos dois lados |
| conceição | 125 | 115 | 20 | −1 | **−5** | −13 | pôr do sol no mar, rente ao flanco do Pico, nos dois lados |
| maresias | **−36** | −58 | −170 | 84 | 94 | −13 | amanhecer no mar (direitas); pôr do sol atrás da serra, fora do quadro |
| itamambuca | **−32** | −46 | −140 | 116 | 110 | −13 | amanhecer no mar (direitas); pôr do sol na serra |
| camburi | **−50** | −62 | −175 | 42 | **47** | −13 | amanhecer (direitas); tarde e pôr do sol sobre o mar à direita (esquerdas) |
| félix | **−26** | −40 | −150 | 104 | 96 | −13 | amanhecer no mar (direitas, borda das esquerdas); pôr do sol na serra |
| praia-grande | **−12** | −24 | −110 | 140 | 134 | −13 | amanhecer de frente, nos dois lados; pôr do sol atrás da cidade |
| arpoador | −100 | −118 | 140 | 30 | **24** | −11 | pôr do sol no flanco do Dois Irmãos, do lado do mar (esquerdas; borda das direitas) |
| prainha | **−34** | −52 | −165 | 26 | **31** | −13 | amanhecer (direitas); pôr do sol rente ao costão direito (esquerdas) |
| grumari | **−32** | −50 | −172 | 40 | **46** | −13 | amanhecer (direitas); tarde e pôr do sol sobre o mar (esquerdas) |
| macumba | **−48** | −60 | −175 | 34 | **39** | −13 | amanhecer (direitas); pôr do sol ao lado dos morros da Prainha (esquerdas) |
| itaúna | **−50** | −62 | −165 | 46 | **38** | −13 | amanhecer (direitas); pôr do sol na ponta do promontório, ao lado da igreja (esquerdas) |

Em negrito, o sol baixo que cai dentro do quadro de jogo. Vi isso na bancada (a `GameView` real com surfista
substituto), câmera de jogo, nos dois lados, ao amanhecer e ao pôr do sol: 56 capturas em
`cenario-sol-1..2.png`. No jogo real vi só a hora padrão de cada praia — pôr do sol em Arpoador, Cacimba e
Boldró; amanhecer em Itamambuca e Prainha; tarde em Camburi, Grumari, Macumba e Praia Grande; manhã ou meio-dia
nas outras cinco — e a noite do Arpoador.

**Regra que segui e as liberdades que ela custa.** O sol das horas douradas é ancorado ao marco: onde o marco
foi trazido para dentro do quadro, o sol vem junto e mantém a relação que tem com ele na vida.
- **Noronha** (Mar de Dentro, praias viradas para NO): o sol nasce atrás da ilha (fora do quadro, como deve) e se
  põe no mar. O pôr do sol real fica de 22° (junho) a 68° (dezembro) à esquerda da normal de uma praia virada
  para NO; puxei para −5° a −15°. É no mínimo 7° para dentro e, no verão, mais de 50°.
- **Litoral norte de SP**: nasce no mar e se põe atrás da serra, como pedido. Amanhecer dentro da faixa real em
  Itamambuca e Praia Grande; puxado no mínimo 18° para dentro em Maresias e 14° em Camburi. Para o Félix não fiz
  a conta (não sei a orientação da praia com precisão); usei valores vizinhos aos de Itamambuca. O sol baixo da
  tarde em Camburi (47°) está no mínimo 17° mais para o mar do que o real.
- **Arpoador**: referencial girado para a normal local junto à pedra (≈ SO). Pôr do sol a 24°, dentro da faixa
  real (19° a 71° nesse referencial): é o pôr do sol de verão, no mar, colado ao Dois Irmãos, que fica a 34°.
- **Prainha, Grumari, Macumba, Itaúna** (viradas para o sul): o sol real nasce e se põe mais sobre a costa do que
  aqui. Puxei, no mínimo: o amanhecer 4° (Itaúna), 26° (Macumba), 40° (Prainha) e 42° (Grumari) para dentro; o
  pôr do sol 8° (Grumari), 15° (Macumba), 23° (Prainha) e 36° (Itaúna). São as maiores liberdades de sol do
  conjunto.
- A orientação de cada praia vem da memória; pode haver erro de uns 20° nela, que entra inteiro nessas contas.

## 4. Praia por praia

Rumos em graus a partir do mar aberto visto do pico (negativo = esquerda), distâncias em metros a partir da
câmera de jogo na remada. A câmera de jogo cobre de −28° a +54° numa esquerda e o espelho numa direita, e a
crista da onda esconde o que tem menos de uns 4° de altura aparente.

**Liberdade comum a todas:** o meio da baía tem de 450 a 800 m de mar livre (duas vezes `halfWidth`), mais largo
que a praia real em Félix, Bode, Conceição e Prainha. Os costões ficam nas bordas disso.

### Fernando de Noronha

**Cacimba do Padre** — Dois Irmãos a −13°, 870 m, 168 m de altura (os reais têm uns 90 m e ficam colados ao
canto esquerdo da praia: trazidos uns 55° para o centro e ampliados 1,9×). Ponta da Baía dos Porcos fecha a
esquerda; costa escarpada até o Morro do Pico a +44°, 1 500 m.
- No jogo: nas direitas os dois morros aparecem inteiros, com o sol no vão; nas esquerdas, com a onda grande da
  Cacimba, só os topos passam da crista, mais o Pico à direita.

**Boldró** — falésia, lajes escuras nos cantos (fora do corredor), forte no alto. Pico a +37°, 1 000 m, 323 m
(o real fica a nordeste, quase ao longo da costa: trazido uns 40°). Dois Irmãos a −20°, 1 700 m, 190 m.
- No jogo: esquerdas com o Pico grande à direita e o sol; direitas com os Dois Irmãos e o sol (o Pico sai do quadro).

**Bode** — faixa curta entre pedras de beira (ficam na areia, fora da linha da onda), Dois Irmãos a −15°, 990 m,
180 m; Pico ao longe a +46°. Pedra do Bode na beira, à direita.
- No jogo: Dois Irmãos nos dois lados; Pico nas esquerdas.
- Dúvida da rodada 1 que continua: de que lado da Cacimba fica o Bode e o sentido da onda (segui `beaches.js`).

**Conceição** — **a maior liberdade de Noronha**: o Pico real fica em terra, atrás do canto esquerdo da praia;
aqui está sobre um braço que avança 1,1 km mar adentro, a −18°, com os 323 m reais. Ilhota (Morro de Fora) a +32°.
- No jogo: o Pico domina o quadro nos dois lados; é a silhueta mais forte do conjunto.

### Litoral norte de São Paulo

**Maresias** — Canto do Moreira (costão comprido) fecha a direita; areia longa com casas para a esquerda; Serra
do Mar em dois planos com copas na crista. No mar: Montão de Trigo (cone) a +21°, 2 300 m, 340 m; Alcatrazes a
−7°; Toque-Toque a −32°.
- Liberdade: ilhas muito ampliadas (o Montão real tem ~1,2° de altura aparente; aqui 8,3°. Alcatrazes ~12×).
- No jogo: esquerdas com Montão e Canto do Moreira; direitas com Toque-Toque, Alcatrazes e Montão.

**Itamambuca** (era a fraca) — foz do rio e jundu no canto direito, mata fechada, nenhuma construção. Costão
esquerdo comprido e alto (235 m), para onde a direita corre. No mar: ilha redonda com copas recortadas a −11°,
1 150 m, 150 m, e uma ilha comprida a +14°.
- No jogo: a ilha de mata e a ilha comprida nos dois lados; nas direitas (lado dominante) o costão esquerdo e o
  sol nascendo no mar. Passou de fraca a mediana.
- **Invenção declarada**: chamei a ilha de "Prumirim" e a outra de "ilhas ao largo", marcadas como posição
  incerta nos `landmarks`. Não sei o que se vê do line-up real.

**Camburi** — foz e ilhota de pedra com mata no canto direito (fora do corredor), costões nas duas pontas, vila.
No mar: Montão a +14°, 2 100 m, 350 m; As Ilhas a +30°; Ilha dos Gatos a −26°; Alcatrazes a −8°.
- No jogo: Montão nos dois lados; As Ilhas nas esquerdas, Gatos nas direitas.
- Continua valendo a divergência da rodada 1: pela minha memória Camburizinho fica à esquerda; `beaches.js` põe
  a foz à direita e eu segui `beaches.js`.

**Félix** — baía pequena, mata até a areia, amendoeiras, dois quiosques, serra em anfiteatro com copas na
crista. Costão direito alto (185 m) e esquerdo (150 m) nas bordas do corredor; ilha comprida a +9° (inventada).
- No jogo: costão direito e ilha nas esquerdas; costão esquerdo e ilha nas direitas. Sem marco único: lê como
  "enseada de mata de Ubatuba", não como "Félix".

**Praia Grande** — orla de prédios baixos, quiosques, serra. Ilha Anchieta de −5° a +26°, 2 000 m, 310 m
(ampliada ~3×; rumo real incerto).
- No jogo: a Anchieta nos dois lados, grande. É um domo só, sem recorte: funciona, mas é pobre.

### Rio de Janeiro

**Arpoador** — a Pedra do Arpoador é uma laje reta em x ≈ −440 (z de +80 a −540, 26 m, cume de 36 m), **a mais de
350 m à esquerda do pico**; na vida o pico é colado na pedra. É o preço direto da regra do corredor. A orla de
Ipanema e Leblon faz o arco da baía e termina no Dois Irmãos, a +34°, 1 400 m, 290 m (real: ~4,9 km; ampliado
1,8× em altura aparente), com a Gávea atrás (+29°). Cagarras a −15°, 1 500 m (ampliadas ~5,7× e trazidas uns 25°
para o centro); Ilha Redonda a −34°. Refletores, postos, quiosques, plateia na pedra; luzes do Vidigal na
encosta do Dois Irmãos, acima da crista da onda, acesas só à noite.
- No jogo, esquerdas (90 % das ondas): Dois Irmãos com a Gávea, o sol se pondo no flanco, Cagarras à esquerda,
  do começo ao fim da onda. À noite: lua com reflexo, silhueta do Dois Irmãos com as luzes do Vidigal.
- Direitas: Cagarras e Ilha Redonda; o Dois Irmãos só na borda, no começo.
- **A pedra não aparece no quadro de jogo em nenhum dos lados** (rumo −70°). Ela aparece na seleção de praias.

**Prainha** — meia-lua em reserva, dois costões de mata (190 e 165 m) nas bordas do corredor, anfiteatro com
copas na crista. Ilha rochosa com mata a +17°, 1 250 m (posição incerta); Marambaia ao longe.
- No jogo: costão direito e ilha nas esquerdas; costão esquerdo, ilha e sol nascendo nas direitas.

**Grumari** — praia longa, restinga, nenhuma construção; costão do lado da Prainha fecha a esquerda. Duas ilhas
perto: −12°, 830 m, com copas; +17°, 1 250 m (posições incertas).
- No jogo: as duas ilhas nos dois lados; o costão nas direitas (lado dominante); sol da tarde nas esquerdas.

**Macumba** — **liberdade grande**: a Pedra do Pontal real é um tômbolo preso ao canto esquerdo da praia, a mais
de um quilômetro do pico; aqui é uma ilha de pedra com mata a −12°, 770 m, 100 m, e do canto esquerdo sai só
uma língua de areia na direção dela. Morros da Prainha fecham a direita; a Pedra da Gávea aparece ao longe a
−37° (trazida uns 45°); prédios baixos, quiosques, Maciço da Pedra Branca ao fundo.
- No jogo: o Pontal nos dois lados; morros da Prainha e sol nas esquerdas; Gávea nas direitas.

**Itaúna** — costão baixo do Point na borda esquerda; a esquerda corre na direção do promontório da igreja de
Nazareth, que avança no mar inclinado para dentro da baía (igreja ampliada 2,3×, a +46°, 660 m; a real fica a
uns +80°). Vila, palanque de campeonato, canal e lagoa atrás.
- No jogo: a igreja nas esquerdas (75 % das ondas), do começo ao fim. **Nas direitas não há marco**: só o costão
  baixo do Point, no fim da onda.

### Resumo honesto

| | Praias |
|---|---|
| Fortes | Conceição, Arpoador (esquerdas), Cacimba, Boldró, Bode |
| Boas | Macumba, Maresias, Camburi, Praia Grande, Itaúna (esquerdas) |
| Medianas | Itamambuca, Félix, Prainha, Grumari — o marco é costão genérico ou ilha de posição incerta |
| Fraca | Itaúna nas direitas (sem marco) |

## 5. Marco visível no quadro de jogo

Do que vi nas 28 corridas no jogo real (seção 2.4 a), condições padrão.

| Praia | Lado dominante | Esquerda | Direita |
|---|---|---|---|
| cacimba | E | **sim**, parcial: topos dos Dois Irmãos sobre a crista + Pico | **sim**: Dois Irmãos inteiros, sol no vão |
| boldró | E/D | **sim**: Pico + sol | **sim**: Dois Irmãos + sol (Pico não) |
| bode | D | **sim**: Dois Irmãos + Pico | **sim**: Dois Irmãos |
| conceição | E/D | **sim**: Pico | **sim**: Pico |
| maresias | E/D | **sim**: Montão + Canto do Moreira | **sim**: Toque-Toque, Alcatrazes, Montão |
| itamambuca | D | **sim**: ilha de mata + ilha comprida | **sim**: as ilhas + costão esquerdo + sol |
| camburi | E/D | **sim**: Montão + As Ilhas | **sim**: Montão + Gatos |
| félix | E | **sim**: costão direito + ilha | **sim**: costão esquerdo + ilha |
| praia-grande | E | **sim**: Ilha Anchieta | **sim**: Ilha Anchieta |
| arpoador | E | **sim**: Dois Irmãos, Gávea, Cagarras (a pedra, **não**) | Dois Irmãos **não**; Cagarras e Ilha Redonda, sim |
| prainha | E/D | **sim**: costão direito + ilha | **sim**: costão esquerdo + ilha |
| grumari | D | **sim**: ilhas | **sim**: ilhas + costão |
| macumba | E | **sim**: Pontal + morros da Prainha | **sim**: Pontal + Gávea ao longe |
| itaúna | E | **sim**: igreja | **não** |

## 6. Line-up e plano de abertura

- A câmera `praia` só aparece no jogo atrás da **seleção de praias**, sempre com a onda de vitrine em cena.
  Capturei esse fundo no jogo real para as 14 praias (`cenario-<id>-lineup.png`, folhas `cenario-selecao-1..2.png`).
- **Desvio do contrato, declarado**: em Cacimba, Boldró, Bode, Conceição e Macumba o marco foi para o mar, então
  a câmera do line-up fica no raso, a ~30 m da areia, **olhando para o mar** (marco, sol, horizonte), e não "da
  água para a areia". Nas outras nove ela continua olhando a praia. Se a direção preferir a areia sempre, é
  trocar cinco linhas em `praias.js`; perde-se o marco nessas telas.
- Arpoador: a vista mostra a pedra, a orla acesa e os refletores (de dia, ao pôr do sol e à noite).
- **Plano de abertura** (`setCamera('jogo', { intro })` parte de `landmarks[0]`): pus o marco principal de cada
  praia em primeiro. Vi a abertura no jogo real em cinco praias (`cenario-abertura.png`): Arpoador abre no Dois
  Irmãos com o sol; Cacimba, Macumba, Itamambuca e Félix abrem no marco. As outras nove não vi.

## 7. Orçamento medido (seção 5 do contrato)

> Números da rodada 2. Os atuais estão na seção R3.3.

Montagem repetida 5× por nível na bancada (`__orcamento()`), Chromium com GL por software, duas rodadas; a
segunda já com a geometria final. Triângulos são os da tabela da seção 2.3 (iguais na bancada e no Node).

| | baixo | médio | alto |
|---|---|---|---|
| Triângulos (teto) | 3 405 a 7 056 (9 000) | 6 823 a 13 082 (18 000) | 11 669 a 21 094 (30 000) |
| Uso do teto | 38 % a 78 % | 38 % a 73 % | 39 % a 70 % |
| Draw calls (limite) | 2 (3) | 2 (5) | 2 (7) |

- Itamambuca tem 1 draw call (sem luz artificial). Texturas próprias: 0. Rede: nenhuma. Sombra dinâmica: nenhuma.
- **Montagem**: médias de 3,2 a 22,4 ms na primeira rodada e de 6,3 a 37,4 ms na segunda; pior montagem isolada
  33,0 ms (Boldró, médio) na primeira e 76,6 ms (Praia Grande, alto) na segunda. Limite: 120 ms. A máquina estava carregada por outros processos e os
  tempos oscilaram ~2× entre as rodadas. Nenhuma praia precisou reduzir densidade (`recusados` = 0).
- A sobra da rodada 1 foi gasta nas copas de crista e nos marcos de mar; ainda sobram 22 % ou mais no nível baixo.

## 8. O que continua fraco

> Lista da rodada 2. Perspectiva aérea, mata e Ilha Anchieta foram refeitas na rodada 3 (seção R3.5 tem a lista atual).

- **Itaúna nas direitas** não tem marco.
- **Arpoador**: a pedra que dá nome ao pico não aparece durante a onda; nas direitas o Dois Irmãos sai do quadro.
- **Boldró nas direitas** perde o Pico.
- **Onda grande esconde a base do marco**: nas esquerdas da Cacimba só os topos dos Dois Irmãos passam da crista.
- **Itamambuca, Félix, Prainha e Grumari** se apoiam em ilhas cuja existência naquele rumo eu não garanto e em
  costões genéricos. Leem como tipo de litoral, não como aquela praia.
- **Praia Grande**: a Ilha Anchieta é um domo só.
- **Cinco line-ups olham para o mar** e não mostram a areia (seção 6).
- **Fora do corredor a onda encontra os costões** (seção 2.4 c).
- **Perspectiva aérea**: é só a névoa do cenário, mais densa que na rodada 1. Não fiz dessaturação própria por
  distância no material; os marcos a 800–1 000 m (Dois Irmãos de Noronha, Pontal) ainda leem próximos.
- **Mata**: as copas recortam bem a crista dos morros próximos; a serra distante continua veludo.
- **Areia, quiosques, gente**: existem, mas no quadro de jogo não aparecem (a câmera olha para o mar) e no line-up
  viram pontos.

## 9. Pedidos para quem cuida de view, câmera, dados e ferramentas

1. **`surfCorridor().zFar` fixo em −260 está curto** em 7 praias (seção 2.2). Sugestão: derivar da onda
   (`−(85 + c·(duração + 4))` no pior caso de tamanho, vento e maré) ou limitar `shore0` a 260 na view. Hoje não
   há defeito porque deixei 100 m de folga, mas o número do contrato não protege ninguém além de mim.
2. **Onda além do corredor**: esmaecer onda e espuma para `|x| > userData.corridor.halfWidth` (o cenário já
   publica o número), ou limitar a malha. É o que falta para o encontro com os costões ficar limpo.
3. **Troca de nível no meio da onda reconstrói o cenário** (`_applyLevel` → `_buildScenery`): vi o governador
   passar de `medio` para `alto` em t ≈ 8 s. A montagem custa até ~77 ms no pior caso medido, fora a
   recompilação do material. Se der, adiar a troca para entre ondas; se preferirem, eu passo a reaproveitar o
   material entre reconstruções.
4. **`tools/filmstrip.cjs`**: falta `--side`, e o screenshot com 30 s estoura nesta máquina (seção 2.4 b).
   Minha cópia resolve os dois (força o lado, só desenha o quadro capturado); posso entregar o trecho.
5. **Noite**: a tabela `sun.noite` é a posição da lua, como a view passou a tratar. Só o Arpoador tem noite.
6. **`beaches.js`**: conferir o lado da foz de Camburi e de que lado da Cacimba fica o Bode.
7. **Tinta de água rasa (`uShoreZ`)** continua uma reta; a costa é curva nas bordas. Não vi defeito, não procurei.

## 10. Bancada, capturas e o que não foi verificado

`node tools/build.mjs --dev --out dist-cenario --serve --port 5186` → `http://localhost:5186/dev/cenario.html`

`?praia=<id>&hora=<hora>&q=alto|medio|baixo&cam=praia|jogo|menu|replay|topo|livre&side=esq|dir&t=9&onda=0`
Globais: `__goto(t)`, `__cam(m)`, `__livre(px,py,pz,lx,ly,lz,fov)`, `__hora(h)`, `__q(n)`, `__stats()`,
`__orcamento(n)`, `__marcos()`, `__sol` (hora, linha da tabela e se a view aplicou). Sem onda (`onda=0`) a view
não desenha o mar: serve só para olhar terreno.

Capturas em `docs/capturas/` (65 arquivos `cenario-*`):
- `cenario-<id>-lineup.png` — fundo real da seleção de praias, hora padrão da praia;
- `cenario-<id>-jogo.png` e `cenario-<id>-jogo-outro-lado.png` — jogo real, meio da onda, lado dominante e o outro;
- `cenario-arpoador-{lineup,jogo}-{por-do-sol,noite}.png` — jogo real;
- `cenario-cacimba-{lineup,jogo}-por-do-sol.png` — jogo real (o de jogo é uma direita);
  `cenario-cacimba-{lineup,jogo}-noite.png` — **bancada** (o jogo não oferece noite na Cacimba);
- folhas: `cenario-jogo-real-todos-1..2`, `cenario-jogo-real-1..4`, `cenario-sol-1..2` (bancada),
  `cenario-selecao-1..2`, `cenario-abertura`, `cenario-retrato`, `cenario-ferramenta-oficial`,
  `cenario-ferramenta-oficial-arpoador-build-final`, `cenario-arpoador-build-final` (Arpoador nos dois lados e à
  noite depois do último ajuste).

As capturas do Arpoador são do build final. As das outras 13 praias são das 28 corridas, feitas antes do ajuste
de luzes, que não mexe na geometria delas.

**Não verificado nesta rodada:**
- câmeras de replay; a câmera `menu` no build final (olhei só num build anterior);
- retrato em 11 praias; plano de abertura em 9;
- o nível `baixo` com os olhos (só pelo teste de geometria e pela medição de orçamento);
- horas que não a padrão de cada praia no jogo real, fora a noite do Arpoador (as horas douradas foram vistas
  na bancada);
- ferramenta oficial em 11 praias (completa em Arpoador e Macumba, cinco quadros em Itamambuca);
- tamanhos de onda e marés diferentes do padrão com os olhos (o pior caso de distância e de comprimento entrou
  só na conta da seção 2.2 e no teste).

Servidores parados ao terminar (rodada 3: portas 5186, 5286 e 5386); `dist-cenario/` apagado; nenhum commit.
