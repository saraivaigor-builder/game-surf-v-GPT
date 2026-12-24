# Desempenho do MARÉ ALTA — medições, gargalos e correções

Commit medido: `ec2131c` (o `HEAD` do repositório durante todas as baterias; `src/`, `public/` e `tools/build.mjs` sem alteração local).
Pacote medido: `dist-perf/assets/game.js`, 1.109.071 bytes, sha1 `6f35d84fdd`, construído em 2026-12-24T02:50Z com `node tools/build.mjs --out dist-perf`.
Baterias rodadas entre 2026-12-24T03:03Z e 04:56Z; a hora de cada uma está ao lado da tabela.

## 0. Leia isto primeiro: o que foi e o que não foi medido

- **Nenhum aparelho físico foi usado. Nenhum simulador de iPhone também.** Não há iPhone, iPad, Safari, WebKit nem GPU neste ambiente. Tudo rodou em Chromium sem tela (Playwright), com WebGL desenhado **por software** (SwiftShader), numa máquina virtual Linux de 4 núcleos Xeon de 2,30 GHz dividida com outros processos.
- **Não há número de quadros por segundo neste relatório.** O ritmo de desenho por software não diz nada sobre aparelho nenhum.
- Onde o texto diz "num iPhone" ou "num iPad" ao falar de resolução, é o Chromium com a janela e o `devicePixelRatio` daquele aparelho (844×390 pontos × 3; 1180×820 pontos × 2): emulação do tamanho da tela, não do aparelho.
- Cada afirmação leva um de três rótulos:
  - **MEDIDO** — medido aqui, com o método descrito na seção 2. Vale para esta máquina; serve para comparar partes do jogo entre si e antes/depois de uma correção.
  - **ESTIMADO** — conta ou leitura de código. A conta está escrita.
  - **NÃO VERIFICÁVEL AQUI** — só um aparelho responde. A seção 6 diz como responder em 10 minutos.
- Não editei `src/`, `public/` nem testes de outras pessoas. As correções foram provadas em **rascunhos** aplicados em memória ao pacote (`tools/perf/remendos/`), nunca no código do jogo.

## 1. Resumo de uma página

**Cabe em 60 quadros por segundo num iPhone recente?** O lado que dá para medir aqui cabe com folga; o lado que decide (a GPU) não dá para medir aqui.

- **CPU (MEDIDO):** o JavaScript de um quadro de onda custa, num núcleo Xeon de 2,3 GHz, **1,3 ms no nível baixo, 2,3 ms no médio e 4,3–4,5 ms no alto** (mediana; p99 de 1,6 / 3,1 / 6,4 ms). O orçamento é 16,6 ms. Simulação, entrada, HUD e áudio somados não chegam a 0,05 ms. **De 70 % a 86 % do quadro é uma coisa só: refazer a malha da onda na CPU.**
- **GPU (ESTIMADO, por análise):** 17–18 chamadas de desenho, 38 a 110 mil triângulos, nenhum passe extra. O peso está nos pixels: no nível alto um iPhone desenha 1688×780 (1,32 MP) com antisserrilhado 4× e um shader de água com 8 buscas de textura anisotrópicas por pixel, e a água ocupa de 48 % a 64 % da tela, até 80 % no tubo (isto MEDIDO, por contagem de pixels); um iPad desenha 3,87 MP, quase o triplo. Risco **baixo a médio em iPhone A15 ou mais novo, médio em A13/A14, alto em iPad no nível alto** — e é o governador de qualidade que tem de segurar.
- **Veredicto:** provavelmente cabe no automático em iPhone recente; **não está provado**, e os defeitos do governador (abaixo) podem derrubar a imagem mesmo num aparelho que aguentaria.

**Os cinco piores gargalos, em ordem**

1. **Malha da onda refeita na CPU a cada quadro** — 1,8 ms de 2,3 (médio) e 3,7 de 4,3 (alto), e **1,7 a 3,5 MB de lixo por quadro** (100 a 206 MB por segundo; uma coleta de lixo a cada 2 a 5 quadros), quase tudo por causa de `Math.hypot`. Rascunho de 10 linhas que não toca na física: malha **−21 % (médio) e −29 % (alto)**, lixo **−75 %**; com mais 2 linhas na física, malha **−33 %** e lixo **−92 % a −95 %** (MEDIDO).
2. **Surfista e prancha reconstruídos a cada troca de onda** — 7 programas de shader recompilados e 2,1 MB de textura reenviados a cada vez: no primeiro quadro de toda onda, de todo "outra onda" e de cada volta do replay atrás da tela de resultado. Por onda jogada são 14 a 16 programas e 4,1 MB; em 40 ondas, 716 programas compilados. Rascunho de 3 linhas: **86 programas**, zero textura reenviada, primeiro quadro de 22,7 ms → 5,6 ms de JavaScript (MEDIDO). O tempo do compilador de shader do iPhone vem por cima e é NÃO VERIFICÁVEL AQUI.
3. **Governador de qualidade com quatro defeitos** — (a) um único engasgo de 84 a 900 ms **sempre** baixa a resolução, que leva de 19 a 114 s para voltar; (b) com a tela travada em 30 quadros por segundo (o que o Modo Pouca Energia do iOS faz, segundo a documentação — não verifiquei) ele desce em 6,3 s ao nível baixo no piso, **590×273 num iPhone, e não sobe nunca mais**; (c) aparelho no limite oscila para sempre; (d) na tela de resultado ele enxerga quadros de 33 ms como 15 ms. Rascunho do governador corrige os quatro em simulação.
4. **Carga sem compressão e fora de ordem** — 2,59 MB na rede; no 4G lento a abertura fica interativa aos **9,4 s** e o surfista só existe aos **16,0 s**. Com brotli: 0,91 MB, **4,2 s e 8,1 s**. As três fontes pré-carregadas disputam banda com o `game.js`: sem a pré-carga a abertura chega 0,84 s antes (MEDIDO, rede emulada).
5. **Vazamento de memória de GPU** — cada troca de lado da onda (esquerda ↔ direita) deixa para trás o buffer de índices da malha: 221 kB no médio (MEDIDO), 450 kB no alto (calculado com a classe do jogo). Em 120 ondas seguidas, 74 buffers a mais e sem sinal de parar: de 8 a 33 MB de GPU conforme o nível (conta). Rascunho de 3 linhas: zero (MEDIDO).

**O que está bom (MEDIDO):** nenhum programa de shader é compilado no meio da onda (0 em 7 ondas de 600 quadros); o toque custa 0,06–0,17 ms por evento, sem layout forçado (0 de 780), e o comando chega à simulação no mesmo quadro (0,16 ms na mediana); aba escondida para o desenho, a simulação e o áudio; replays limitados a 6; texturas, geometrias e programas não crescem em 120 ondas; o heap de JavaScript cresce 43 a 45 kB por onda até a onda 40 e depois assenta em 6 a 8 kB por onda (13,9 MB na onda 120); o HUD em DOM custa 0,09 ms por quadro.

**O que falta medir num aparelho (NÃO VERIFICÁVEL AQUI):** tempo de GPU por quadro e taxa de quadros real em cada nível; engasgo de compilação de shader no Safari; aquecimento e queda de desempenho depois de minutos; o que o Modo Pouca Energia faz de fato; pausas de coleta de lixo do JavaScriptCore; atraso do toque de ponta a ponta; memória total da aba; comportamento real em segundo plano e com a tela bloqueada. O roteiro da seção 6 cobre tudo isso em 10 minutos, com um medidor pronto (`tools/perf/medidor-no-aparelho.js`).

## 2. Método

- **Relógio.** A máquina é dividida (carga média entre 5 e 25 durante as baterias): o tempo de parede chegou a 3,6 vezes o tempo de CPU do fio. Todos os tempos de CPU deste relatório são do **relógio de CPU do fio principal** no rastro do Chromium (`tts`/`tdur`), marcados com `console.timeStamp` em volta de cada subsistema. Onde o número é de parede, está escrito "parede".
- **Repetição.** O relógio de fio também infla quando a máquina está disputada: entre repetições da mesma onda a mediana variou até 75 %. A mesma onda determinística (mesma semente, mesmo robô `variado`) é repetida 5 vezes depois de um aquecimento longo do compilador, e vale **o menor valor de cada quadro**. Uma "régua" de trabalho fixo (≈ 3,2 ms) roda em cada passada para denunciar deriva.
- **Nível fixo de verdade.** No jogo, escolher um nível no menu só põe um teto (ver 3.6). Para medir um nível, o governador é desligado.
- **Regulador de CPU do DevTools (4× e 6×).** É uma aproximação grosseira: ele intercala esperas ocupadas, não muda memória, cache nem compilador. O fator efetivo, medido pela régua, variou de 2,1× a 7,0× quando o pedido era 4× ou 6×. As tabelas trazem o medido com o regulador **e** a conta nominal (1× medido × 4 ou × 6), que é só aritmética.
- **Rascunhos de correção.** `tools/perf/pacote-legivel.mjs --remendo arquivo.mjs` monta o pacote com as opções de produção e troca trechos do código em memória. `src/` não muda. Cada rascunho falha se o trecho que ele espera não existir mais.
- **Limite do método.** JavaScript de V8 (Chromium), não de JavaScriptCore (Safari). Tempos de transição incluem só o lado JavaScript; o tempo que o processo de GPU leva compilando shader aqui é do SwiftShader e foi deixado de fora.

## 3. Medições

### 3.1 CPU por quadro (item 1)

`node tests/e2e/perf-cpu.cjs` · 2026-12-24T03:03Z–03:22Z; Itaúna alto refeito sozinho às 04:01Z (a primeira passada foi contaminada por outra bateria minha) · 900 quadros por caso · saída em `tools/perf/out/cpu.txt` e `cpu-itauna-alto.txt`.

**MEDIDO — ms de CPU do fio principal por quadro de onda (JavaScript: 2 passos de simulação + entrada + HUD + áudio + cena + lado JavaScript do desenho)**

| praia · nível | vértices da malha | triângulos na cena | quadro: mediana / p95 / p99 / máx | só a malha | desenho (JS) |
|---|---|---|---|---|---|
| Arpoador · baixo | 7.303 | 42.122 | 1,29 / 1,40 / 1,63 / 2,00 | 0,91 | 0,18 |
| Arpoador · médio | 15.040 | 66.522 | 2,28 / 2,57 / 2,76 / 3,03 | 1,82 | 0,25 |
| Arpoador · alto | 30.915 | 110.042 | 4,34 / 4,83 / 5,04 / 5,30 | 3,74 | 0,35 |
| Cacimba (tubo) · baixo | 6.901 | 38.490 | 1,34 / 1,49 / 1,73 / 2,13 | 0,94 | 0,20 |
| Cacimba · médio | 13.912 | 59.859 | 2,29 / 2,53 / 2,62 / 2,92 | 1,80 | 0,23 |
| Cacimba · alto | 28.620 | 99.102 | 4,45 / 4,88 / 5,02 / 5,27 | 3,73 | 0,38 |
| Itaúna · baixo | 6.566 | 37.931 | 1,36 / 1,54 / 1,78 / 2,00 | 0,94 | 0,20 |
| Itaúna · médio | 13.818 | 59.194 | 2,38 / 2,66 / 3,08 / 4,01 | 1,92 | 0,25 |
| Itaúna · alto | 28.350 | 97.291 | 4,53 / 5,32 / 6,42 / 7,16 | 3,93 | 0,38 |

Por subsistema, no Arpoador médio (mediana / p99, ms): simulação (2 passos) 0,013 / 0,042 · entrada 0,013 / 0,020 · eventos da onda 0,000 / 0,263 · HUD 0,006 / 0,019 · áudio 0,007 / 0,022 · governador 0,000 · **cena (`view.advance`) 1,95 / 2,25**, da qual **malha da onda 1,82**, surfista e esqueleto 0,05, rastro 0,03, câmera 0,006, emissores de partículas 0,007, cenário 0,000 · lado JavaScript do desenho 0,25 / 0,32.

- A referência da direção (`view.advance` 3,2 ms de mediana e 7,8 de p95) era tempo de parede numa máquina disputada. No relógio de fio: 1,95 e 2,15 ms no médio.
- As três praias custam o mesmo. O tubo da Cacimba não é mais caro que as outras.
- "Desenho (JS)" é o three.js percorrendo a cena e enfileirando comandos. O trabalho da GPU não está aí.
- A malha inteira é reenviada à GPU todo quadro: 14 números por vértice = **409 kB (baixo), 842 kB (médio), 1,73 MB (alto) por quadro** (ESTIMADO pela conta vértices × 56 bytes).

**MEDIDO com o regulador de CPU do DevTools (aproximação grosseira) e conta nominal**

| praia · nível | 4× medido: mediana / p99 (fator efetivo) | 4× nominal: mediana | 6× medido: mediana / p99 (fator efetivo) | 6× nominal: mediana |
|---|---|---|---|---|
| Arpoador · baixo | 6,1 / 12,4 (3,9×) | 5,2 | 9,2 / 21,4 (5,9×) | 7,7 |
| Arpoador · médio | 12,2 / 16,9 (4,4×) | 9,1 | 18,2 / 36,2 (5,2×) | 13,7 |
| Arpoador · alto | 24,1 / 42,5 (5,4×) | 17,4 | 31,9 / 65,8 (5,6×) | 26,1 |
| Cacimba · baixo | 8,7 / 20,8 (5,3×) | 5,4 | 10,0 / 28,7 (5,1×) | 8,0 |
| Cacimba · médio | 11,7 / 19,8 (3,9×) | 9,2 | 15,9 / 41,9 (7,0×) | 13,7 |
| Cacimba · alto | 23,2 / 42,6 (4,5×) | 17,8 | 37,6 / 76,2 (4,2×) | 26,7 |
| Itaúna · baixo | 9,7 / 23,3 (2,1×) | 5,5 | 11,2 / 31,2 (6,7×) | 8,2 |
| Itaúna · médio | 16,6 / 30,9 (5,2×) | 9,5 | 23,9 / 47,8 (6,0×) | 14,3 |
| Itaúna · alto | 22,8 / 43,3 (5,3×) | 18,1 | 43,1 / 65,0 (6,1×) | 27,2 |

Leitura: num processador 4 vezes mais lento por fio que este Xeon, o nível alto já gasta o quadro inteiro só em JavaScript (17–18 ms) e o médio deixa 7 ms para o resto; 6 vezes mais lento, só o baixo cabe. Com o regulador ligado, as pausas de coleta de lixo passam de 0,2 ms para 1,4–3,7 ms (mediana) e chegam a 24,9 ms: é o que alonga o p99.

**Cabe em 16,6 ms com folga para a GPU?** No Xeon, sim: sobram 12 ms no alto e 14 ms no médio. **ESTIMADO:** os núcleos de desempenho dos iPhones do A13 ao A17 são mais rápidos por fio que este Xeon de 2,3 GHz (ordem de grandeza de 1,5 a 3 vezes em benchmarks públicos de um fio; não medi, e o motor de JavaScript do Safari é outro), então o JavaScript do quadro deve ficar abaixo de 3 ms mesmo no alto. **NÃO VERIFICÁVEL AQUI:** o número no aparelho, e o quanto ele piora com o aparelho quente.

**MEDIDO — fora do JavaScript do quadro: o que o navegador faz com o HUD em DOM** (`node tests/e2e/perf-hud.cjs`, 04:17Z, `tools/perf/out/hud.txt`): estilo + layout + pintura + camadas custam **0,154 ms por quadro em média** com o HUD (mediana 0,06; p95 0,55) contra 0,064 ms sem ele. O layout roda em 19 % dos quadros. O HUD só mexe no DOM quando o valor mostrado muda e as barras usam `transform`: está bem feito. A rasterização e a composição do HUD por cima do canvas são trabalho de GPU: NÃO VERIFICÁVEL AQUI.

### 3.2 Alocação e coleta de lixo no laço (item 2)

`node tests/e2e/perf-alocacao.cjs` · 03:47Z–03:58Z · Arpoador, 600 quadros em regime · perfil de alocação por amostragem, conferido com o volume das coletas no rastro · `tools/perf/out/alocacao*.txt`.

**MEDIDO**

| nível | bytes alocados por quadro | por segundo a 60 quadros | coletas menores no pacote de produção (bateria 3.1) | pausa de cada coleta (1×) |
|---|---|---|---|---|
| baixo | 895 kB | 52 MB | 100–107 em 900 quadros (uma a cada 9 quadros) | 0,13–0,21 ms mediana; 0,43 máx |
| médio | 1.711 kB | 100 MB | 177–208 em 900 quadros (uma a cada 4,5) | 0,19–0,22 ms mediana; 1,55 máx |
| alto | 3.512 kB | 206 MB | 427–435 em 900 quadros (uma a cada 2,1) | 0,17–0,24 ms mediana; 1,28 máx |

Nenhuma coleta maior em nenhuma onda.

Quem aloca (nível médio; baixo e alto têm as mesmas proporções):

| função | bytes por quadro | parte |
|---|---|---|
| `WaveMesh.update` — `src/render/waveMesh.js` (números em ponto flutuante encaixotados no laço por vértice) | 895.355 | 51 % |
| `Math.hypot` chamado por `WaveMesh.update` | 399.612 | 23 % |
| `Wave.back` — `src/sim/wave.js` (chamado só pela malha; `Math.hypot` e uma função criada a cada chamada) | 368.424 | 21 % |
| `Trail.update` — `src/render/trail.js` | 10.766 | 0,6 % |
| `computeVertexNormals` em `updateLeash` — `src/render/surfer/index.js` | 9.824 | 0,6 % |
| `Wave._blend`, `Surfer._stepFace`, `Wave.front`, `rig.apply`, uniforms do three.js | ≈ 26.000 | 1,5 % |

- **95 % do lixo do jogo nasce na malha da onda.** A física (`Surfer._stepFace`) aloca ≈ 5 kB por quadro.
- **Pausas visíveis?** Nesta máquina a 1×, no pacote de produção, cada coleta dura 0,2 ms e o pior quadro perde 1,6 ms: não aparece. Com o regulador 6× chegam a 24,9 ms. **NÃO VERIFICÁVEL AQUI:** o JavaScriptCore do Safari guarda números de outro jeito e é provável que esse lixo nem exista no iPhone (ESTIMADO, pela arquitetura do motor); o custo de CPU de `Math.hypot` deve existir nos dois.

**MEDIDO — rascunhos de correção** (`tools/perf/remendos/`; CPU: menor de 5 repetições, Arpoador, `tools/perf/out/cpu-*.txt`, 03:49Z–04:01Z)

| variante | lixo por quadro: médio / alto | coletas em 600 quadros: médio / alto | malha, ms: médio / alto | quadro, ms: médio / alto |
|---|---|---|---|---|
| como está (três passadas) | 1.711 kB / 3.512 kB | 509 / 1.037 | 1,82–1,97 / 3,74–3,82 | 2,28–2,48 / 4,34–4,48 |
| A — `malha-sem-hypot.mjs`: 6 linhas em `waveMesh.js` | 820 kB / 1.606 kB | 245 / 479 | 1,43 / 3,14 ¹ | 1,90 / 3,85 ¹ |
| B1 — `malha-e-dorso-sem-hypot.mjs`: A + 4 linhas em `Wave.back()` | 436 kB / 813 kB | 130 / 242 | 1,44 ² / 2,69 | 1,98 ² / 3,26 |
| B2 — `onda-toda-sem-hypot.mjs`: B1 + 2 linhas em `Wave.front()` | 141 kB / 192 kB | 42 / 57 | 1,23 / 2,54 ¹ | 1,68 / 3,16 ¹ |

¹ repetições dispersas (máquina disputada nessa passada). ² régua 22 % acima do normal nessa passada (16 % na do alto): o valor real é menor.

- A e B1 só mudam o desenho: comprimentos e normais da malha no último bit. **A simulação e os replays não mudam.**
- B2 mexe em `Wave.front()`, que a física usa: `sqrt(a² + b²)` pode diferir de `hypot(a, b)` no último bit e replays gravados podem deixar de repetir. Só com subida de `SIM_VERSION`.
- Recomendo **B1 agora** (lixo −75 % a −77 %, malha −21 % no médio e −29 % no alto) e B2 na próxima subida de `SIM_VERSION` (lixo −92 % a −95 %, malha −33 %). O rascunho A sozinho dá lixo −52 % a −54 % e malha −22 % no médio.

### 3.3 Memória ao longo de 40 e de 120 ondas (item 3)

`node tests/e2e/perf-memoria.cjs` · 04:08Z–04:11Z · 40 ondas seguidas passando por 14 praias, 6 horas, 3 tamanhos, 4 opções de qualidade e 6 robôs; "outra onda" a cada 5 e replay aberto a cada 4 · heap medido depois de coleta forçada · contadores próprios em volta do WebGL (criar/apagar textura, buffer, programa, VAO) · `tools/perf/out/memoria.txt`. A mesma bateria com 120 ondas (`--ondas 120`, 04:35Z–04:44Z, `memoria-120.txt`) vem logo depois da tabela.

**MEDIDO — tendência da onda 11 à 40**

| série | onda 11 | onda 40 | inclinação por onda | cresce? |
|---|---|---|---|---|
| heap de JavaScript depois de coleta forçada | 11,90 MB | 13,36 MB | +44,8 kB (r² 0,91) | sim, desacelerando: 59 kB por onda até a 26, 41 kB depois |
| `renderer.info.memory.geometries` | 20 | 26 | 0,02 | não (19–26 conforme a tela) |
| `renderer.info.memory.textures` | 4 | 6 | 0,00 | não |
| `renderer.info.programs` | 11 | 18 | 0,02 | não (10–18) |
| texturas WebGL vivas | 8 | 10 | 0,00 | não |
| **buffers WebGL vivos** | 88 | 128 | **+0,57** (r² 0,17: o número cai nas telas de replay; só nas ondas sem replay vai de 105 na onda 1 a 128 na 40) | **sim — vazamento** |
| objetos na cena | 69 | 69 | 0,00 | não |
| nós de DOM | 1.637 | 1.972 | −5,7 (r² 0,04) | não (1.470–2.334 conforme a tela) |
| ouvintes de evento | 144 | 141 | 0,08 | não |
| replays guardados | 6 | 6 | 0,00 | não: limite de 6, no máximo 1 por praia |
| perfil em `localStorage` (mil caracteres) | 19,1 | 20,1 | – | não (15,8–20,1; pico de 30,5 kB na onda 7, antes de o limite de replays agir; maior replay 3,9) |

**MEDIDO — a mesma bateria com 120 ondas (04:35Z)**

| série | onda 11 | onda 40 | onda 80 | onda 120 | inclinação por onda |
|---|---|---|---|---|---|
| heap de JavaScript depois de coleta forçada | 11,90 MB | 13,28 MB | 13,70 MB | 13,89 MB | 43 kB (ondas 11–40) · 7,7 kB (41–80) · 6,0 kB (81–120) |
| **buffers WebGL vivos** | 86 | – | – | 160 (máx 163) | **+0,47 (r² 0,65): não para** |
| geometrias · texturas · programas do three.js | 20 · 4 · 11 | – | – | 25 · 6 · 17 | 0,00 (faixas 19–26 · 4–6 · 10–18, conforme a tela) |
| nós de DOM · ouvintes | 1.637 · 144 | – | – | 1.603 · 137 | −0,10 · −0,01 |
| replays · perfil em `localStorage` (mil caracteres) | 6 · 35,9 | – | – | 6 · 18,2 | limite respeitado; o perfil ficou entre 17,2 e 36,1 |

- **O heap de JavaScript assenta.** Da onda 41 à 120 cresce 7,5 kB por onda, um sexto do ritmo das primeiras 40.
- **O vazamento de buffers de GPU continua em linha reta:** 74 buffers a mais entre a onda 11 e a 120. Cada um tem de 106 a 450 kB conforme o nível em uso: de 8 a 33 MB de GPU em 120 ondas (ESTIMADO pela conta 74 × tamanho; a memória de GPU em si não é medida aqui).
- Criados e descartados em 120 ondas: 2.108 programas de shader, 550 texturas, 8.118 buffers, 1.370 canvases 2D.

**Quem vaza: o buffer de índices da malha da onda.** Isolamento (cada operação repetida 12 vezes, olhando os buffers que sobram vivos):

| operação | buffers a mais | o que sobrou |
|---|---|---|
| troca de nível médio ↔ alto no meio da onda | 0 | nada |
| nova onda, mesma praia e nível | +3 a +10 | 3 a 8 índices `Uint16Array` de 220.968 bytes |
| troca de praia | +8 a +12 | 7 × o mesmo índice = 1,5 MB de GPU |
| troca de hora | +4 a +5 | 2 a 4 × o mesmo índice |
| troca de tamanho | +5 a +6 | 4 a 6 × o mesmo índice |

(faixas de três passadas: 04:03Z, 04:11Z e 04:44Z)

Causa: `WaveMesh.setWave()` chama `_buildIndex()` quando o lado da onda muda, e `_buildIndex()` faz `geometry.setIndex(new THREE.BufferAttribute(...))`. O three.js só apaga buffers no `dispose()` da geometria: o índice antigo fica vivo. Cada sobra tem 221 kB no médio (MEDIDO). Nos outros níveis, calculado instanciando a classe `WaveMesh` do jogo em Node: 106 kB no baixo e 450 kB no alto (225.120 índices × 2 bytes). A onda de vitrine dos menus e os replays também trocam de lado, por isso sobram mais buffers do que trocas de lado entre ondas jogadas (em 24 ondas seguidas: +5 e +10 buffers com 2 e 4 trocas). `setLevel()` não vaza porque chama `dispose()`.
**Com o rascunho `indice-da-onda-sem-vazar.mjs` (reescreve o índice no lugar): 0 buffers a mais nas cinco operações e em 24 ondas seguidas** (MEDIDO, 04:03Z, `memoria-vazamento-remendo.txt`).

**O heap de JavaScript: não achei vazamento do jogo.** Comparação de instantâneos do heap: da onda 10 à 40 crescem código compilado e metadados de função do V8 (+1,04 MB) e texto (+183 kB em 667 strings); da onda 10 à 120, +1,41 MB de código e +257 kB de texto — ou seja, nas 80 ondas seguintes só mais 0,36 MB e 74 kB. É o compilador promovendo código e caches enchendo, não acúmulo por onda. O perfil de alocação aponta como maior retenção do jogo as strings de `postcardSvg` (`src/ui/postal.js` ← `pecas.js` ← `telas/praias.js`): 171 kB vivos depois de 40 ondas, 244 kB depois de 120. É o cache de modelos de cartão-postal (`postal.js:65`), com chave praia × hora × formato: no máximo 252 modelos e 2,2 milhões de caracteres (calculado em Node chamando `postcardSvg` nas 14 × 6 × 3 combinações). Tem teto; não é vazamento. O resto são caches do three.js para os programas em uso. Um `ArrayBuffer` de ≈ 1 MB aparece ora a mais, ora a menos entre instantâneos: é a malha da onda, que muda de tamanho com o nível.

**MEDIDO — recursos de GPU criados e jogados fora por onda jogada, do menu ao resultado (média em 40 ondas)**

| transição | programas compilados | texturas criadas | buffers criados | textura enviada |
|---|---|---|---|---|
| troca de praia (23×) | 15,7 | 4,0 | 61 | 4,1 MB |
| troca de praia + replay (8×) | 24,4 | 6,0 | 93 | 6,2 MB |
| "outra onda", mesma praia (6×) | 14,0 | 4,0 | 50 | 4,1 MB |

Total em 40 ondas: **716 programas, 190 texturas, 2.788 buffers e 458 canvases 2D** criados. A textura reenviada 91 vezes é a pintura da prancha (512×1024, sRGB com alfa, 11 níveis de mipmap: 2,1 MB por envio) e a do deck (128×128). Cada onda jogada reconstrói surfista e prancha duas vezes (ao entrar na onda e ao abrir o replay de fundo do resultado): 2 × 7 programas e 2 × 2,1 MB.

**Com o rascunho `conjunto-recomendado.mjs` (B1 + índice + aparência; 04:14Z, `memoria-conjunto.txt`):** 86 programas, 10 texturas, 528 buffers e 4 canvases em 40 ondas; troca de praia = 1,6 programa (o cenário) e 0 MB de textura; buffers WebGL vivos parados em 104–107; heap +30,6 kB por onda.

### 3.4 Carga (item 4)

`node tests/e2e/perf-carga.cjs` · 04:06Z–04:08Z (ordem de carga: 04:11Z; rascunho de transições: 04:04Z) · servidor próprio do teste sobre `dist-perf`, com e sem compressão · `tools/perf/out/carga.txt`, `carga-precarga.txt`, `carga-remendo.txt`.

**MEDIDO — tamanhos (bytes)**

| recurso | cru | gzip -9 | brotli 11 |
|---|---|---|---|
| `assets/game.js` | 1.109.071 | 338.692 | 284.816 |
| `assets/character/surfer-m.bin` | 647.920 | 381.798 | 247.474 |
| `assets/character/surfer-f.bin` | 634.536 | 371.258 | 245.829 |
| `css/mare-alta.css` | 74.572 | 14.608 | 12.516 |
| 3 fontes `.woff2` (já comprimidas) | 121.540 | 121.639 | 121.552 |
| `index.html` | 4.481 | 1.965 | 1.577 |
| **tudo em `dist-perf`** | **2.648.449** | **1.280.966** | **963.568** |
| caminho crítico: HTML + CSS + `game.js` | 1.188.124 | 355.265 | 298.909 |
| os dois modelos do surfista | 1.282.456 | 753.056 | 493.303 |

O servidor de `tools/build.mjs --serve` não comprime nada. Se a hospedagem de publicação também não comprimir, o jogador baixa 2,59 MB em vez de 0,91 MB.

**MEDIDO — carga a frio, tempos de parede em ms desde o início da navegação** (rede "4G lento" do DevTools: 1,44 Mbit/s de descida, 562 ms de latência por requisição)

| rede | compressão | marca visível | `game.js` chegou | abertura interativa | modelos do surfista prontos | bytes na rede |
|---|---|---|---|---|---|---|
| sem limite | nenhuma | 116 | 103 | 1.288 | 1.963 | 2.589.739 |
| sem limite | brotli | 122 | 90 | 1.387 | 2.078 | 914.275 |
| 4G lento | nenhuma | 2.641 | 8.123 | **9.359** | **16.029** | 2.589.739 |
| 4G lento | gzip | 1.603 | 3.717 | 4.782 | 9.932 | 1.229.996 |
| 4G lento | brotli | 1.523 | 3.416 | **4.239** | **8.089** | 914.275 |

O que vem depois de o `game.js` chegar (0,8 s aqui) inclui o SwiftShader compilando shader; no iPhone esse trecho é outro (NÃO VERIFICÁVEL AQUI). A parte de rede vale.

Cascata no 4G lento com brotli: as 3 fontes (601 → 2.113 ms), o CSS (602 → 1.509, bloqueia a pintura) e o `game.js` (603 → 3.416) descem juntos; os dois `.bin` só são pedidos aos 3.591 ms, **depois de o JavaScript rodar**, e terminam aos 6.786 ms.

**MEDIDO — ordem de carga: variantes do `index.html` servidas de memória, 4G lento, brotli, menor de 2 cargas**

| variante | marca visível | `game.js` chegou | abertura interativa | modelos prontos |
|---|---|---|---|---|
| como está | 1.529 | 3.430 | 4.387 | 8.530 |
| sem pré-carga das fontes (o CSS já tem `font-display: swap`) | 1.312 | 2.756 | **3.545** | 8.101 |
| pré-carga dos 2 modelos no HTML | 1.572 | 6.047 | **6.940** | 7.916 |
| pré-carga dos 2 modelos, só a fonte do título | 1.509 | 5.602 | 6.384 | 6.696 |
| pré-carga dos 2 modelos, nenhuma fonte | 1.435 | 5.371 | 6.114 | 6.391 |

- As fontes são 121 kB num caminho crítico de 299 kB: tirá-las da frente adianta a abertura em 0,84 s. O preço é o texto aparecer primeiro na fonte do sistema e trocar quando a fonte chega (aos 4,4 s): decisão de quem cuida da interface.
- **Pré-carregar os modelos no HTML piora** a abertura em 2,5 s: eles disputam banda com o `game.js`. Não fazer.
- O jogo baixa os dois corpos (`m` e `f`) e usa um. Baixar só o escolhido tira 246 kB: **ESTIMADO** 1,4 s a menos até o surfista existir no 4G lento (246 kB × 8 ÷ 1,44 Mbit/s).

**MEDIDO — CPU da partida, sem limite de rede (mediana de 3 cargas a frio; ms de CPU do fio principal)**

| até | ms |
|---|---|
| o módulo terminar de rodar = abertura interativa | 196 (194–198) |
| a 1ª chamada de desenho 3D | 184 |
| os modelos do surfista prontos | 256 (249–297) |

- Uma tarefa longa, de 142–146 ms: a avaliação do módulo (todo o arranque síncrono). Nenhuma outra passa de 50 ms.
- **15 programas de shader (30 shaders) são compilados até os modelos ficarem prontos, 7 deles antes de a abertura ficar interativa.** O three.js liga cada programa de forma bloqueante no primeiro uso. O tempo disso no iPhone é NÃO VERIFICÁVEL AQUI.
- Perfil por amostragem: **as texturas de ruído (`makeNoiseTextures`, `src/render/textures.js`) são 10,7 % do tempo amostrado**. Medida à parte em Node 22 (mesmo motor V8), primeira chamada em processo novo, 7 processos, máquina quieta, 04:44Z (`node tools/perf/ruido-no-arranque.mjs`): **97 a 108 ms, mediana 102** neste Xeon — cerca de metade dos 196 ms de JavaScript até a abertura. Metade do tempo amostrado é o three.js esperando o SwiftShader ligar programas (não vale para o iPhone).

**MEDIDO — transições, ms de CPU do fio principal (só JavaScript)**

| transição | n | mediana | máx | programas compilados | com o rascunho `aparencia-so-quando-muda.mjs` |
|---|---|---|---|---|---|
| primeiro toque: `audio.unlock()` (cria o contexto e o grafo) | 1 | 42,3 | – | 0 | – |
| primeiro toque: maior tarefa no 1º segundo | 1 | 70,5 | – | 0 | – |
| escolher a praia pela 1ª vez | 1 | 37,2 | – | 0 (5 a 11 no quadro seguinte) | 26,8 (1 a 3 no quadro seguinte) |
| tocar em Surfar (1ª onda) | 1 | 60,4 | – | 0 | 61,8 |
| **1º quadro da 1ª onda** | 1 | 30,1 | – | **7** | 17,4 (0 programas) |
| quadros 2 a 600 de cada onda | 7 | – | – | **0** | 0 |
| troca de nível no meio da onda: `governor.set()` | 4 | 8,6 | 13,1 | 0 | 10,1 / 20,4 |
| 1º quadro depois da troca de nível | 4 | 6,0 | 17,4 | 1–3 | 6,5 / 12,8 |
| fim da onda: `_finishWave()` inteiro | 7 | 13,4 | 29,2 | 0 | 11,8 / 27,9 |
| · gravar o perfil (`localStorage`) | 7 | 0,1 | 0,3 | | |
| · montar a tela de resultado | 7 | 3,0 | 4,6 | | |
| · **replay de fundo: reexecutar 646 a 3.218 passos de simulação sem desenhar** | 7 | 9,6 | 23,6 | | 8,2 / 21,9 |
| **1º quadro da tela de resultado** | 7 | 22,4 | 27,8 | **7** | 6,4 / 10,6 (0 programas) |
| trocar de praia | 6 | 56,5 | 82,3 | 0 | 45,0 / 104,0 |
| tocar em Surfar (ondas seguintes) | 6 | 15,0 | 19,5 | 0 | 12,4 / 18,5 |
| **1º quadro das ondas seguintes** | 6 | 22,7 | 27,5 | **7** | 5,6 / 9,4 (0 programas) |
| tocar em "outra onda" | 3 | 3,4 | 4,4 | 0 | 1,4 |
| **1º quadro depois de "outra onda"** | 3 | 19,5 | 25,8 | **7** | 4,0 / 6,2 (0 programas) |

- **Engasgo de compilação no meio da primeira onda? Não:** 0 programas nos quadros 2 a 600 das 7 ondas medidas. Os engasgos estão nas bordas.
- **Quem recompila:** casco, deck e quilha da prancha, corpo, olhos, bermuda e cabelo do surfista — 9 objetos, 7 programas — no primeiro quadro de toda onda, de todo "outra onda" e de **cada volta do replay** atrás da tela de resultado (`_replayEnded` chama `_backgroundReplay` de novo, que refaz tudo). `Game._setRide()` chama `rig.setLook()` em toda troca, e `setLook` sempre faz `board.rebuild()` e `body._applyLook()`: descarta materiais, geometria e a textura pintada da prancha; o three.js apaga os programas que ficaram sem uso e os compila de novo.
- Depois da troca de nível recompilam a água (os `defines` mudam) e os dois materiais do cenário.
- Nos toques longos (70,5 ms no primeiro toque, 60,4 ms em Surfar, 56,5 ms na troca de praia) a tela está em transição de menu: incomodam menos que um engasgo com a prancha na parede. O tempo de GPU e de compilação no aparelho soma a todos estes: NÃO VERIFICÁVEL AQUI.

### 3.5 Carga de GPU — análise, não medição (item 5)

Fontes: `view.raw.stats()`, `renderer.info`, leitura de `src/render/*.js` e resoluções reais do canvas medidas com `devicePixelRatio` 3 e 2 (3.6).

**MEDIDO (contagens)**

| | baixo | médio | alto |
|---|---|---|---|
| chamadas de desenho por quadro | 17–18 | 17–18 | 17–18 |
| triângulos por quadro | 38–42 mil | 59–67 mil | 97–110 mil |
| vértices da malha refeitos e reenviados | 6,6–7,3 mil | 13,8–15,0 mil | 28,4–30,9 mil |
| resolução interna num iPhone de 844×390 pontos (teto do nível) | 1055×487 = 0,51 MP | 1350×624 = 0,84 MP | 1688×780 = 1,32 MP |
| resolução interna no piso do nível | 590×273 = 0,16 MP | 717×331 = 0,24 MP | 844×390 = 0,33 MP |
| num iPad de 1180×820 pontos (teto) | 1,51 MP | 2,48 MP | 3,87 MP |
| partículas (instâncias enviadas, vivas ou não) | 1.500 | 3.000 | 5.000 |
| buscas de textura por pixel de água | 3 | 6 (+2 por vértice) | 8 (+2 por vértice) |
| programas vivos · texturas vivas | 14–16 · 6 | 14–16 · 6 | 14–16 · 6 |

O pixel ratio efetivo num iPhone (aparelho 3) é 1,25 / 1,6 / 2,0 no teto de cada nível e 0,7 / 0,85 / 1,0 no piso.

**MEDIDO — quanto da tela cada coisa ocupa durante a onda** (`node tests/e2e/perf-cobertura.cjs` · 04:46Z–04:56Z · nível médio, janela de 844×390, 20 amostras por praia ao longo de 900 quadros · `tools/perf/out/cobertura.txt`). É contagem de pixels, não tempo: o mesmo quadro é desenhado de novo com um objeto escondido e os pixels que mudam são os que dependem dele. Conta só o que fica visível no fim, então é um piso do que cada shader sombreia.

| praia | água: mediana (mín–máx) | só céu | cenário | spray | rastro | surfista e prancha |
|---|---|---|---|---|---|---|
| Arpoador | 47,5 % (38,7–49,3) | 44,5 % (42,0–51,0) | 7,5 % (6,7–10,0) | 1,3 % (0,3–8,0) | 0,2 % (0,0–1,3) | 0,7 % (0,4–0,8) |
| Cacimba do Padre | 63,5 % (45,0–80,3) | 32,8 % (14,3–47,2) | 3,8 % (0,1–7,6) | 1,5 % (0,4–6,5) | 0,3 % (0,0–1,3) | 0,8 % (0,4–1,2) |
| Itaúna | 55,8 % (41,1–78,5) | 42,3 % (18,3–56,0) | 1,3 % (0,0–2,2) | 1,0 % (0,2–7,9) | 0,3 % (0,0–0,9) | 0,7 % (0,6–1,3) |

- **A água é de 48 % a 64 % da tela na mediana e chega a 80 % dentro do tubo.** No nível alto, na resolução de um iPhone, isso dá de 0,63 a 0,84 MP de água por quadro; a 8 buscas de textura por pixel, de 5 a 7 milhões de buscas por quadro (ESTIMADO: 1,32 MP × fração × 8).
- O céu aparece em 33 % a 45 % da tela, mas é desenhado na tela inteira: de 55 % a 67 % dele é sombreado e depois coberto, a não ser que a GPU descarte pixel escondido.
- Spray, rastro e surfista somados ficam abaixo de 3 % na mediana; o spray chega a 8 % em momentos.

**O que o código faz bem (ESTIMADO pela leitura):** não há passe extra, alvo de renderização, sombra por mapa nem pós-processamento — tom, sRGB e vinheta saem dentro de cada shader; a água não usa mais `discard` (as GPUs da Apple conseguem descartar pixels escondidos antes de sombrear); o céu é opaco; só duas texturas de 256×256 alimentam todos os shaders; `stencil` e `alpha` do contexto estão desligados.

**O que é caro em GPU de celular e o risco (ESTIMADO; nada disto foi medido)**

| ponto | onde | por que pesa | risco em A13–A17 |
|---|---|---|---|
| Shader da água cobre de 48 % a 64 % da tela, até 80 % no tubo (MEDIDO acima): 3 / 6 / 8 buscas, as duas texturas com **anisotropia 4** e a água vista em ângulo rasante (pior caso do filtro), mais `pow(…, 420)` e `pow(…, 90)`, 3 `exp`, 8 `normalize` e a sombra do surfista em 2 manchas (baixo) ou 5 (médio e alto) | `src/render/waterMaterial.js`, `src/render/textures.js:59` | custo por pixel × 1,32 MP no alto | **médio** no alto em A13/A14; baixo em A15 ou mais novo |
| Antisserrilhado 4× decidido na criação do contexto (`antialias: nivel !== 'baixo'`): no automático nasce ligado e **continua ligado quando o governador desce ao baixo** | `src/render/view.js:60` | memória e banda: 1,32 MP × 4 amostras × 8 bytes ≈ 42 MB de cor e profundidade no iPhone, ≈ 124 MB no iPad no alto (conta) | **médio** no iPhone, **alto** no iPad |
| Teto de resolução definido só por pixel ratio: iPad no alto = 3,87 MP, 2,9 vezes um iPhone | `src/render/quality.js` (`dprMax`), `view.js` `_applyScale` | o mesmo shader em três vezes mais pixels | **alto** em iPad; o governador vai derrubar a resolução |
| Céu desenhado primeiro, tela inteira, sem teste de profundidade, com 5 buscas de nuvem por pixel | `src/render/sky.js` | em GPU que não descarta pixel escondido, o resto da cena redesenha por cima de 55 % a 67 % dele (MEDIDO acima) | baixo em Apple; médio em outras GPUs |
| Spray: um desenho instanciado com mistura e dois `discard`; todas as instâncias da capacidade passam pelo vertex shader, vivas ou não | `src/render/particles.js` | sobreposição de transparentes perto da câmera (dentro do tubo, na espuma) | baixo a médio; depende da cena |
| Rastro da prancha: transparente, dupla face, `discard` | `src/render/trail.js` | pequeno na tela | baixo |
| Surfista: 4 malhas com esqueleto e `MeshStandardMaterial`; prancha com `MeshPhysicalMaterial` | `src/render/surfer/` | shaders pesados, poucos pixels | baixo |
| Malha reenviada inteira todo quadro (até 1,73 MB) | `waveMesh.js` | cópia para a GPU | baixo |
| Precisão `highp` em tudo (padrão do three.js) | – | coordenadas de mundo de centenas de metros precisam dela; em GPU da Apple o ganho de `mediump` é pequeno | baixo — não mexer |
| Textura da prancha 512×1024 com 11 mipmaps, anisotropia 8, recriada duas vezes por onda | `src/render/surfer/board.js:190` | 2,1 MB por envio, 4,1 MB por onda (MEDIDO, 3.3), mais os mipmaps gerados na GPU | médio como engasgo; some com a correção F2 |

### 3.6 Qualidade adaptativa (item 6)

`node tests/e2e/perf-governador.cjs` · 03:10Z · `tools/perf/out/governador.txt`. Parte A: a classe `Governor` de verdade, alimentada com tempos de quadro inventados, passando pelo mesmo corte do laço (tempo simulado: não depende desta máquina). Parte B: a página, com relógio falso no laço, para conferir que a página decide igual à simulação e medir resoluções. Os "aparelhos" são modelos inventados para exercitar a lógica; não são aparelho nenhum.

**MEDIDO (simulação) — tempo de quadro sustentado, partindo do automático (nível médio, resolução no teto)**

| quadro sustentado | 1ª queda de resolução | 1ª queda de nível | estado final | quando para de mudar |
|---|---|---|---|---|
| 8,3 a 16,7 ms | – | – | alto, pixel ratio 2 | 67–69 s (sobe a alto aos 6,3–6,5 s e depois um passo a cada 12 s) |
| 18 ms | – | – | médio, 1,6 | nunca muda (zona morta entre 1,04× e 1,16× o alvo) |
| 20–22 ms | 0,9 s | 5,4–5,5 s | baixo no piso, 0,7 | 8 s |
| 30–33 ms | 1,1–1,2 s | 4,2–4,4 s | baixo no piso, 0,7 | 6,0–6,3 s |
| 50–100 ms | 1,3 s | 2,3–2,4 s | baixo no piso, 0,7 | 3,6–3,7 s |

- **Baixa resolução antes de efeitos? Sim:** desce o pixel ratio até o piso do nível antes de trocar de nível.
- **Tempo para estabilizar num aparelho lento:** 4 a 8 s. Bom.
- **Sobe de volta? Sim**, um passo de resolução por espera (6 s, crescendo 1,5× a cada queda).

**Defeitos (MEDIDO em simulação, conferidos na página)**

1. **Um engasgo isolado derruba a qualidade.** Com o jogo parado em alto no teto, um único quadro longo:

   | quadro isolado | o governador vê | sem queda | 1 passo | 2 passos | direto ao piso | tempo até voltar ao teto |
   |---|---|---|---|---|---|---|
   | 34 ms | 34 ms | 30 de 30 | 0 | 0 | 0 | – |
   | 50 ms | 50 ms | 16 | 14 | 0 | 0 | 19–20 s |
   | 67 ms | 67 ms | 2 | 19 | 9 | 0 | 19–38 s |
   | 84 ms | 84 ms | 0 | 11 | 11 | 8 | 19–113 s |
   | 100 a 900 ms | **100 ms** | 0 | 5 | 11 | 14 | 20–113 s |
   | 1.500 ms | 0 ms | 30 | 0 | 0 | 0 | – |

   O laço (`src/app/loop.js`) corta todo quadro em 0,1 s antes de entregar: a regra do governador "um pico isolado acima de 400 ms não conta" **nunca dispara no jogo**. E um quadro de 100 ms pesa tanto na média que basta um. Na página: um engasgo de 500 ms levou a média de 16,7 para 46,6 ms e a tela de 1688×780 para 1401×647 em 0,25 s. Dois engasgos de 100 ms a 1 s um do outro: queda em 30 de 30, com troca de nível em 12. As transições da seção 3.4 produzem exatamente esse tipo de quadro.
2. **Taxa travada pelo sistema vira qualidade mínima para sempre.** Se todo quadro dura 33,3 ms e baixar a qualidade não muda isso (tela travada em 30 por segundo: é o que a documentação da Apple descreve para o Modo Pouca Energia — NÃO VERIFICÁVEL AQUI), o governador chega ao nível baixo no piso em 6,3 s e fica: **590×273 num iPhone**, sem nunca tentar subir, porque 33 ms nunca é "folga".
3. **Aparelho no limite oscila sem parar.** Modelo "GPU no limite do alto": a resolução vai e volta entre 0,64 e 0,98 para sempre, 9 mudanças nos últimos 4 minutos (a espera para tentar de novo tem teto de 40 s). Modelo "CPU não aguenta a malha do alto": 10 trocas de nível em 10 minutos, 17,3 s em quadro lento — e cada troca de nível custa o que a tabela de 3.4 mostra.
4. **Na tela de resultado o governador recebe o tempo multiplicado por 0,45.** `Game._frame` chama `view.update(dt * loop.timeScale)`: quadros reais de 33,3 ms chegam como 15,0 ms e ele **sobe** a qualidade num aparelho que está lento.
5. **O nível escolhido no menu é um teto, não um nível fixo.** "Alta" + 30 s a 33 ms termina em baixo no piso (590×273). Pode ser a intenção; o nome da opção não diz isso.
6. **Volta do segundo plano:** com aviso (`freeze`/`thaw`) nenhuma mudança, correto; um buraco de 0,8 s sem aviso baixa a resolução (é o defeito 1).

**Rascunho de correção, MEDIDO em simulação** (`tools/perf/remendos/governador-proposto.mjs`, 04:22Z, `tools/perf/out/governador-proposto.txt`; a página não foi alterada):

| cenário | governador atual | rascunho |
|---|---|---|
| um quadro isolado de 50 ms a 1,5 s (jogo parado em alto no teto) | 50 ms: queda em 14 de 30; 67 ms: 28 de 30; 84 a 900 ms: 30 de 30 | **nenhuma queda em 30 de 30**, em todos os tamanhos |
| dois engasgos de 100 ms a 1 s um do outro | queda em 30 de 30 (12 com troca de nível) | nenhuma em 30 |
| 33,3 ms travados, qualquer que seja a qualidade | baixo no piso (0,7) para sempre | percebe aos 8,4 s que baixar não adianta, devolve a resolução e **volta a alto no teto (2,0) aos 240 s** |
| 20–22 ms sustentados que não mudam com a qualidade | baixo no piso aos 8 s | alto no teto aos 227–230 s |
| modelo "sobra em tudo" | alto no teto aos 69 s | igual |
| modelo "GPU no limite do alto" | 9 mudanças nos últimos 4 min; 4,3 s em quadro lento | 5 mudanças; 3,2 s |
| modelo "GPU só aguenta o médio em resolução baixa" | 9 mudanças nos últimos 4 min; 6,0 s lentos | 3 mudanças; 4,4 s |
| modelo "CPU não aguenta a malha do alto" | 10 trocas de nível em 10 min; 17,3 s lentos | 6 trocas; 10,4 s |
| modelo "CPU não aguenta nem o médio" | 8 trocas de nível; 15,2 s lentos | 5 trocas; 11,3 s |
| modelo "só o baixo no piso cabe" | 9 mudanças nos últimos 4 min; 8 s lentos | 5 mudanças; 8 s |
| modelo "não cabe em nada" (30 por segundo em qualquer nível) | baixo no piso (0,7) | baixo entre 1,03 e 1,22, nos mesmos 30 por segundo |

O rascunho reduz a oscilação mas não a elimina (a espera cresce até 4 min em vez de 40 s), e o limiar de 8 % para "baixar não adiantou" foi escolhido para estes modelos: num aparelho o tempo de quadro tem ruído, e o limiar precisa ser conferido lá.

**MEDIDO na página — resolução interna real**

| | iPhone 844×390 pontos, aparelho 3 | iPad 1180×820 pontos, aparelho 2 |
|---|---|---|
| baixo: teto / piso | 1055×487 / 590×273 | 1475×1025 / 826×574 |
| médio: teto / piso | 1350×624 / 717×331 | 1888×1312 / 1003×697 |
| alto: teto / piso | 1688×780 / 844×390 | 2360×1640 / 1180×820 |

### 3.7 Segundo plano (item 7)

`node tests/e2e/perf-segundo-plano.cjs` · 04:05Z · janelas de 4 s por estado, contadores em volta de `requestAnimationFrame`, timers, chamadas de desenho e `AudioContext` · `tools/perf/out/segundo-plano.txt`.

**MEDIDO**

| estado | laço | desenha | simulação anda | áudio | timers por segundo |
|---|---|---|---|---|---|
| abertura, antes do toque | roda | sim | sim (onda de vitrine) | sem contexto | 0 |
| menu (vitrine atrás) | roda | sim | sim | `running` | 5,6 |
| surfando | roda | sim | sim | `running` | 2,9–3,8 |
| **pausa** | **roda** | **sim, todo quadro** | não | **`running`** | 3,0 |
| escondida (`visibilitychange`), 0,3 s e 10 s depois | congelado | **não** | **não** | **`suspended`, relógio parado** | 25,0 |
| `freeze` / `pagehide` | congelado | não (0 desenhos em 1,5 s) | não | `suspended` | – |
| `blur` da janela | segue | sim | sim | `running` | – (não pausa: é a intenção do código) |

- **Aba escondida para de verdade?** Desenho, simulação e áudio: sim, em menos de 0,3 s, e voltam certo (contagem de retomada na tela, áudio `running`, nenhuma mudança do governador).
- **CPU ≈ 0?** Quase. Sobram duas coisas rodando com a página congelada:
  - o laço continua pedindo `requestAnimationFrame` e voltando na primeira linha: 60 chamadas vazias por segundo = 7,1 ms de CPU a cada 2 s;
  - o temporizador de 40 ms do áudio (`vigia`, `src/audio/engine.js`) nunca é desligado: 25 por segundo = 2,6 ms a cada 2 s.
  - Somando as tarefas do navegador em volta: **50 ms de CPU a cada 2 s, 2,5 % de um núcleo**.
- **NÃO VERIFICÁVEL AQUI:** o Chromium sem tela não esconde a aba de verdade (`visibilityState` continuou `visible` com outra aba na frente) nem congela a página (`Page.setWebLifecycleState` não teve efeito). Os eventos foram disparados à mão. Num aparelho o próprio sistema corta `requestAnimationFrame` e espaça os timers de aba escondida, então o custo real em segundo plano deve ser menor que o medido — mas só o aparelho confirma, inclusive com a tela bloqueada.
- **Achado fora do segundo plano:** o jogo **pausado continua desenhando a cena inteira a cada quadro** com o áudio ligado, e os menus desenham a onda de vitrine a cada quadro. Para bateria e aquecimento isso pesa mais que o segundo plano (ESTIMADO).

### 3.8 Entrada (item 8)

`node tests/e2e/perf-entrada.cjs` · 03:45Z · toques injetados por `Input.dispatchTouchEvent`, custo tirado dos eventos `EventDispatch` do rastro · `tools/perf/out/entrada.txt`.

**MEDIDO**

| evento | n | mediana | p95 | máx | com layout ou estilo forçado dentro |
|---|---|---|---|---|---|
| `touchstart` | 40 | 0,129 ms | 0,206 | 0,223 | 0 de 40 |
| `touchmove` | 310 | 0,076 ms | 0,121 | 0,220 | 0 de 310 |
| `touchend` | 40 | 0,165 ms | 0,227 | 0,251 | 0 de 40 |

(ms de CPU do fio principal, todos os ouvintes somados, com um quadro do jogo entre os eventos; em rajada os valores são 10–20 % menores. Controle do método: um ouvinte de teste que suja o estilo e lê `offsetWidth` foi detectado em 5 de 5.)

- **Ouvintes.** Ativos (com `preventDefault`), como têm de ser: `touchstart/move/end/cancel`, `pointerdown` e `wheel` na superfície `#touch`; `touchmove` e `gesture*` no `document`; os do botão de pausa. Na `window`, ativos mas fora do caminho do toque: `pointerup` e `pointercancel` (mouse) e o `click` em captura do guarda de cliques. Passivos: `pointermove` na `window` e os de gesto do áudio. A lista do navegador mostra ainda ouvintes ativos em captura na `window` (`touchstart`, `touchend`, `mousedown` e outros) que não encontrei em `src/`; não confirmei a origem (provável instrumentação do navegador de teste). `touch-action: none` em `html`, `body` e `#touch`.
- **Layout forçado no caminho do toque: nenhum** em 780 eventos. Existe um `getBoundingClientRect()` por `touchstart` (`src/input/index.js`, `_measure()`), que só custa se o layout estiver sujo naquele instante; não estava em nenhum dos 80 casos.
- **Do toque ao Intent.** Do ouvinte até o primeiro passo de simulação que lê o comando: **0,16 ms na mediana, 2,37 ms no p95, 3,26 ms no máximo** — o mesmo quadro. O passo seguinte enxerga o valor novo em 100 % dos 128 eventos. A promessa do cabeçalho de `src/input/index.js` ("o Intent muda no mesmo quadro do evento de toque") confere.
- **Lixo:** ≈ 740 bytes por `touchmove`. Irrelevante.
- **NÃO VERIFICÁVEL AQUI:** o atraso de ponta a ponta (digitalizador → sistema → navegador → tela). Os 35 ms entre a injeção e o ouvinte que apareceram aqui são do navegador sem tela, não de aparelho.

## 4. Correções, por prioridade

Impacto e esforço são julgamento meu; o ganho traz o rótulo. Os rascunhos estão em `tools/perf/remendos/` e são aplicados só em memória pelos testes.

| # | dono | correção | impacto | esforço | ganho |
|---|---|---|---|---|---|
| F1 | render (e quem cuida de `src/sim/wave.js`) | malha da onda sem `Math.hypot` | alto | 10 linhas (+2 na física, com `SIM_VERSION`) | MEDIDO: malha −21 % a −29 % e lixo −75 %; com as 2 da física, −33 % e −92 % a −95 % |
| F2 | personagem | não reconstruir surfista e prancha quando a aparência é a mesma | alto | 3 linhas | MEDIDO: 716 → 86 programas em 40 ondas; 1º quadro 22,7 → 5,6 ms |
| F3 | render (`quality.js`, `view.js`), app (`loop.js`, `game.js`, `adapters.js`) | governador: engasgo isolado, taxa travada, oscilação, tempo real | alto | ≈ 60 linhas | MEDIDO em simulação (tabela de 3.6) |
| F4 | app / publicação | servir com brotli (ou gzip) e cache longo | alto | configuração | MEDIDO: 4G lento 9,4 → 4,2 s até a abertura |
| F5 | render | índice da malha reescrito no lugar | alto em sessão longa | 3 linhas | MEDIDO: vazamento de GPU zerado |
| F6 | interface (`public/index.html`) | não pré-carregar as 3 fontes; não pré-carregar os modelos | médio | 3 linhas | MEDIDO: −0,84 s até a abertura no 4G lento |
| F7 | personagem, app | baixar só o corpo escolhido | médio | pequeno | ESTIMADO: −246 kB, −1,4 s no 4G lento |
| F8 | app | replay de fundo: avanço em fatias, sem recomeçar do zero a cada volta | médio | médio | MEDIDO o custo: 9,6 ms mediana, 23,6 máx por vez |
| F9 | render | troca de nível sem engasgo; nível só muda entre ondas | médio | médio | MEDIDO o custo: 8,6–13,1 ms + 6,0–17,4 ms + 1–3 programas |
| F10 | render | teto de resolução por megapixels; antisserrilhado coerente com o nível | médio (alto em iPad) | pequeno | ESTIMADO |
| F11 | render | texturas de ruído fora do arranque síncrono | médio | médio | MEDIDO: 97 a 108 ms de uma tarefa de 145 ms |
| F12 | app, áudio | pausa e segundo plano de verdade | médio (bateria) | pequeno | MEDIDO o que sobra rodando; ganho de bateria NÃO VERIFICÁVEL AQUI |
| F13 | render | anisotropia das texturas de ruído | a medir | 1 linha | NÃO VERIFICÁVEL AQUI |
| F14 | áudio | `unlock()` mais leve no primeiro toque | baixo | médio | MEDIDO o custo: 42 ms, uma vez |
| F15 | interface | cache de cartões-postais SVG: nada a corrigir | – | – | MEDIDO: 244 kB depois de 120 ondas; teto de 2,2 milhões de caracteres |
| F16 | entrada | guardar o retângulo da superfície | baixo | pequeno | nenhum medido: é prevenção |
| F17 | cenário | um material de cenário compartilhado entre praias | baixo | pequeno | MEDIDO: 2 programas por troca de praia |

### F1 — malha da onda sem `Math.hypot` (render)

`src/render/waveMesh.js`, laço por vértice de `update()`, 6 linhas; `src/sim/wave.js`, `back()`, 4 linhas (3 `Math.hypot` e a função `thick`, criada de novo a cada chamada). `Wave.back()` só é chamado pela malha (`waveMesh.js:249`).

```diff
 // src/render/waveMesh.js — update(); as outras 3 linhas seguem o mesmo molde
-const m = Math.hypot(Tz, Ty) || 1;
+const m = Math.sqrt(Tz * Tz + Ty * Ty) || 1;
-lipLen += Math.hypot(z - pz, y - py);
+{ const ez = z - pz, ey = y - py; lipLen += Math.sqrt(ez * ez + ey * ey); }
-const m = Math.hypot(nx, ny, nz);
+const m = Math.sqrt(nx * nx + ny * ny + nz * nz);
 // src/sim/wave.js — back(); as outras 2 linhas seguem o mesmo molde
-const thick = (th) => (0.03 + 0.2 * smooth(o.thTop, o.thF, th)) * o.Hc * tl;
+const thickK = o.Hc * tl;
-const m = Math.hypot(_v.tz, _v.ty) || 1, d = thick(th);
+const m = Math.sqrt(_v.tz * _v.tz + _v.ty * _v.ty) || 1, d = (0.03 + 0.2 * smooth(o.thTop, o.thF, th)) * thickK;
```

As 10 linhas, com o texto exato de antes e depois: `tools/perf/remendos/malha-sem-hypot.mjs` e `malha-e-dorso-sem-hypot.mjs`. Ganho MEDIDO: tabela de 3.2. `Wave.front()` (mais 2 linhas, `onda-toda-sem-hypot.mjs`) fica para a próxima subida de `SIM_VERSION`. O que não conferi: a imagem. A conta muda só o último bit de comprimentos e normais, mas não comparei capturas de antes e depois; quem cuida do render deve olhar.

Depois disso a malha ainda é de 73 % a 83 % do quadro. Dois caminhos maiores, não provados: (a) o governador olhar também o tempo de CPU da malha (`stats().malhaMs` já existe) e reduzir a densidade da malha sem mexer na resolução quando o gargalo for CPU; (b) refazer só as colunas da zona fina a cada quadro e as distantes a cada dois.

### F2 — surfista e prancha só são refeitos quando a aparência muda (personagem)

`src/render/surfer/index.js`, `setLook()`:

```diff
     setLook(o = {}) {
+      const chave = JSON.stringify(o);
+      if (chave === this._chaveLook) return;          // nada mudou: mantém malhas, materiais, textura e programas
+      this._chaveLook = chave;
       if (o.stance) { stance = o.stance === 'goofy' ? 'goofy' : 'regular'; anim.stance = stance; }
```

É o texto exato do rascunho (uma variável do fechamento, ao lado de `stance`, serve igual). Conferi dois riscos: o único chamador em `src/app` é `Game._setRide()` (`game.js:601`), que chama `rig.reset()` logo depois, então a animação continua sendo zerada a cada onda; e o surfista só existe depois de os modelos carregarem (`boot.js:62`), então não há uma primeira aparência provisória que a guarda impediria de trocar. O que não conferi: a tela de personagem, se ela mexer em `board.opts` por fora de `setLook`.

Rascunho: `tools/perf/remendos/aparencia-so-quando-muda.mjs`. Ganho MEDIDO: coluna da direita da tabela de transições (3.4) e os totais de 3.3 (em 40 ondas a prancha foi pintada e enviada 1 vez em lugar de 91). Passo seguinte, não provado: quando a aparência muda de fato, trocar cores e a textura da prancha nos materiais existentes em vez de criar materiais novos, para nem a troca de roupa recompilar.

### F3 — governador de qualidade (render e app)

Quatro mudanças, todas em `tools/perf/remendos/governador-proposto.mjs` (classe que estende a do jogo e reescreve `frame()`):

1. **Decidir pela média da janela de 0,5 s sem o pior quadro**, em vez da média móvel no instante em que a janela fecha. Um engasgo isolado deixa de baixar a qualidade; dois na mesma janela ou lentidão sustentada baixam como hoje.
2. **Entregar ao governador o tempo real do quadro**, antes do corte de 0,1 s e sem `timeScale`:

   ```diff
    // src/app/loop.js — _tick()
        let real = this.last ? (now - this.last) / 1000 : 0;
   +    const bruto = real;                    // tempo real do quadro, sem corte: só para o governador
        this.last = now;
        if (real > 1) real = 0; else if (real > 0.1) real = 0.1;
        …
   -    this.frame(real, this.acc / this.dt);
   +    this.frame(real, this.acc / this.dt, bruto);
    // src/app/game.js
   -    this.loop = new Loop({ dt: DT, step: () => this._step(), frame: (dt) => this._frame(dt) });
   +    this.loop = new Loop({ dt: DT, step: () => this._step(), frame: (dt, alpha, bruto) => this._frame(dt, bruto) });
   -  _frame(dt) {
   +  _frame(dt, bruto = dt) {
   -    this.view.update(this.state === 'pausa' ? 0 : dt * this.loop.timeScale);
   +    this.view.update(this.state === 'pausa' ? 0 : dt * this.loop.timeScale, this.state === 'pausa' ? 0 : bruto);
    // src/app/adapters.js
   -    update(dt) { view.update(dt); },
   +    update(dt, dtGov) { view.update(dt, dtGov); },
    // src/render/view.js
   -  update(dtReal) {
   -    this.governor.frame(dtReal);
   +  update(dtReal, dtGov = dtReal) {
   +    this.governor.frame(dtGov);
   ```

   Esta parte não foi aplicada em rascunho na página: a simulação a reproduz entregando o tempo sem corte (`--sem-corte`).
3. **"Baixar não adiantou":** se a resolução foi ao piso e o tempo de quadro mudou menos de 8 %, os pixels não são o gargalo — tenta um nível abaixo, uma vez; se também não mudar, adota esse tempo como alvo, devolve a resolução e volta a subir até onde o aparelho aguenta nesse ritmo. Quando a trava sai (média abaixo de 75 % do alvo adotado), o alvo volta a 16,7 ms.
4. **Teto da espera para tentar de novo: 40 s → 4 min** (resolução) e 60 s → 4 min (nível).

Ganho MEDIDO em simulação: tabela de 3.6. Antes de adotar, quem cuida do render deve rodar o rascunho na página (parte B do teste, que hoje só roda com o governador do jogo) e num aparelho.

### F4 — compressão e cache na publicação (app / publicação)

Servir `.js`, `.css`, `.html`, `.bin`, `.json` e `.svg` com brotli (gzip como reserva); `cache-control` longo para `assets/` e `fonts/` com nome versionado. `tools/build.mjs --serve` é servidor de desenvolvimento e não comprime: não usar para medir carga nem para publicar. Ganho MEDIDO: 2,59 MB → 0,91 MB; no 4G lento, abertura 9,4 s → 4,2 s e surfista 16,0 s → 8,1 s. Posso gerar `.br` e `.gz` no build sem mudar a linha de comando, se a hospedagem escolhida servir arquivos pré-comprimidos; não fiz porque depende de onde o jogo vai ser publicado.

### F5 — índice da malha reescrito no lugar (render)

`src/render/waveMesh.js`, fim de `_buildIndex()`:

```diff
-    this.geometry.setIndex(new THREE.BufferAttribute(idx, 1));
+    const velho = this.geometry.index;
+    if (velho && velho.array.length === idx.length && velho.array.constructor === idx.constructor) { velho.array.set(idx); velho.needsUpdate = true; }
+    else this.geometry.setIndex(new THREE.BufferAttribute(idx, 1));
```

Rascunho: `indice-da-onda-sem-vazar.mjs`. Ganho MEDIDO: 0 buffers a mais em todas as operações (3.3). Cada buffer que deixa de vazar tem 106 kB (baixo), 221 kB (médio) ou 450 kB (alto).

### F6 — ordem de carga (interface, `public/index.html`)

Tirar os três `<link rel="preload" … as="font">` (ou deixar só o da fonte do título): −0,84 s até a abertura no 4G lento (MEDIDO), ao preço de o texto trocar de fonte depois de aparecer. **Não** pré-carregar os `.bin` no HTML: +2,5 s até a abertura (MEDIDO).

### F7 — baixar só o corpo escolhido (personagem, app)

`src/render/surfer/assets.js:74`: `const bodies = opts.bodies || ['m', 'f'];` — o arranque baixa os dois. Passar o corpo do perfil e baixar o outro quando o jogador abrir a tela de personagem. ESTIMADO: −246 kB com brotli, −1,4 s até o surfista existir no 4G lento.

### F8 — replay de fundo sem travar o fim da onda (app)

`src/app/game.js:543`: `for (let i = 0; i < skip; i++) { ride.step(player.next(this._it)); ride.drainEvents(); }` roda de 646 a 3.218 passos de simulação de uma vez, no mesmo quadro em que a tela de resultado aparece, e de novo a cada volta do replay (`_replayEnded` → `_backgroundReplay`). Proposta: avançar no máximo ≈ 300 passos por quadro até chegar ao ponto (a tela de resultado já está por cima), e na volta do laço guardar o estado da onda no ponto de início em vez de reexecutar. MEDIDO o custo atual: 9,6 ms de mediana, 23,6 ms no pior caso, neste Xeon.

### F9 — troca de nível sem engasgo (render)

`GameView._applyLevel` muda os `defines` da água (`needsUpdate` → programa novo), refaz o cenário e a malha: 8,6–13,1 ms, mais 6,0–17,4 ms no quadro seguinte com 1 a 3 programas compilados (MEDIDO). Proposta: manter as três variantes da água vivas e pré-compiladas (um material por nível, criado no arranque e aquecido com `renderer.compileAsync`), não refazer o cenário quando só muda o nível da água, e **no meio de uma onda mexer só na resolução** — nível muda entre ondas.

### F10 — teto de resolução por megapixels e antisserrilhado (render)

`src/render/view.js`, `_applyScale()`: `top = Math.min(dev, q.dprMax)`. Acrescentar um orçamento de pixels por nível, por exemplo `Math.sqrt(orcamentoMP * 1e6 / (larguraCss * alturaCss))`, com o orçamento do alto perto do que um iPhone já desenha (1,3 a 1,6 MP): o iPad deixa de começar em 3,87 MP. E decidir o antisserrilhado de forma coerente: hoje quem nasce no automático fica com 4× mesmo depois de cair para o baixo. ESTIMADO; o valor certo do orçamento sai do roteiro da seção 6 rodado num iPad.

### F11 — texturas de ruído fora do arranque (render)

`makeNoiseTextures()` (`src/render/textures.js`) calcula 2 × 256×256 texels com várias oitavas de ruído, em JavaScript, dentro da tarefa de 145 ms do arranque: 97 a 108 ms neste Xeon (MEDIDO à parte em Node, ver 3.4). Opções: calcular num Worker enquanto a marca está na tela; ou guardar as duas texturas prontas (262 kB cada, cruas) e só enviá-las — troca 100 ms de CPU por bytes de rede, então só vale com F4 feito.

### F12 — pausa e segundo plano de verdade (app, áudio)

```diff
 // src/app/loop.js
-  freeze() { this.frozen = true; }
-  thaw() { this.frozen = false; this.last = 0; this.acc = 0; }
+  freeze() { this.frozen = true; cancelAnimationFrame(this.raf); }
+  thaw() { const estava = this.frozen; this.frozen = false; this.last = 0; this.acc = 0; if (estava && this.running) this.raf = requestAnimationFrame(this._tick); }
 // src/audio/engine.js — suspend(), depois de `if (!G) return;`
+    if (timer) { clearInterval(timer); timer = 0; }
 // src/audio/engine.js — resume(), depois de `if (suspensos.size || !G) return;`
+    if (!timer && typeof setInterval !== 'undefined') timer = setInterval(vigia, 40);
```

O `vigia` já volta na primeira linha enquanto há um motivo de suspensão, então pará-lo nesse intervalo não muda o que ele faz. E na pausa: desenhar um quadro e parar de chamar `view.update` até sair dela (ou até a tela mudar de tamanho), suspendendo o áudio depois de alguns segundos. **Estas três mudanças são propostas: não as apliquei em rascunho.** MEDIDO: o que sobra rodando hoje (3.7). O ganho em bateria e temperatura é NÃO VERIFICÁVEL AQUI.

### F13 a F17

- **F13 (render):** `tex.anisotropy = 4` em `src/render/textures.js:59`. Testar 2 e 1 no aparelho olhando a água ao longe; se não se nota, fica o menor. Custo e ganho NÃO VERIFICÁVEIS AQUI. No mesmo shader, `src/render/waterMaterial.js:302` calcula a sombra de 2 manchas e, quando `QUALITY >= 1`, as linhas 304–305 a sobrescrevem com a de 5: pôr a linha 302 num `#else` (o compilador de shader provavelmente já elimina a conta morta; é limpeza, sem ganho medido).
- **F14 (áudio):** `unlock()` gasta 42 ms no primeiro toque criando o contexto e o grafo inteiro (`monta()`). O contexto tem de nascer dentro do gesto; o grafo pode ser montado em duas ou três fatias nos quadros seguintes. Acontece uma vez.
- **F15 (interface):** nada a corrigir. O cache de `postcardSvg` (`src/ui/postal.js:65`) tem teto pelo conteúdo: 252 modelos, 2,2 milhões de caracteres. Se a memória apertar num aparelho, um limite de 40 a 60 entradas resolve.
- **F16 (entrada):** nada a corrigir. Prevenção: guardar o retângulo de `_measure()` e invalidar em `resize` e mudança de orientação, para o `touchstart` nunca forçar layout.
- **F17 (cenário):** cada praia cria seus dois materiais (malha e pontos) e os descarta ao sair; um par compartilhado, com uniforms por praia, evita 2 programas por troca de praia.

## 5. O que não deu para verificar aqui, de uma vez

| pergunta | por que não | como responder |
|---|---|---|
| Quantos quadros por segundo em cada nível, em cada aparelho? | sem GPU, sem aparelho | seção 6, passos 3 a 5 |
| Quanto custa a GPU por quadro (água, antisserrilhado, partículas)? | idem | passo 4, comparando Alta e Baixa; Web Inspector do Safari, aba Timelines |
| Quanto dura a compilação de shader no Safari, e ela aparece como engasgo? | o compilador aqui é o do SwiftShader | passo 3: quadros acima de 50 ms no primeiro segundo de cada onda |
| O aparelho esquenta e perde desempenho depois de minutos? | sem aparelho | repetir o passo 3 por 10 minutos seguidos |
| O Modo Pouca Energia trava em 30 por segundo, e o governador faz o que a simulação diz? | só documentação | passo 6 |
| As pausas de coleta de lixo do Safari aparecem? O lixo de `Math.hypot` existe lá? | motor de JavaScript diferente | passo 3, p99 e "pior"; Timelines do Safari |
| Atraso do toque de ponta a ponta | sem tela nem digitalizador | câmera em câmera lenta filmando dedo e tela |
| Aba escondida, tela bloqueada, ligação recebida | o Chromium sem tela não esconde nem congela | passo 7 |
| Memória total da aba e limite do Safari | só o heap do V8 e contadores de WebGL foram medidos | Web Inspector, aba Memory, depois de 40 ondas |
| Tela de 120 Hz (iPhone Pro, iPad Pro) | sem aparelho | anotar o "q/s" do medidor nesses aparelhos |
| Rede móvel de verdade | rede emulada | passo 2 no 4G, com o jogo publicado e comprimido |

## 6. Roteiro de 10 minutos para quem tem um iPhone

**Antes (não conta nos 10 minutos).** Publicar o pacote de produção num endereço que o iPhone alcance — de preferência a hospedagem definitiva, com compressão; ou, na mesma rede Wi-Fi, `node tools/build.mjs --out dist-perf --serve --port 5193` e abrir `http://<IP do computador>:5193/`. Rodar `node tools/perf/medidor-favorito.mjs`, copiar o conteúdo de `tools/perf/out/medidor-favorito.txt` (uma linha de 5.022 caracteres que começa com `javascript:`) e salvar como endereço de um favorito no Safari do iPhone. Quem tem Mac e cabo pode, em vez disso, colar `tools/perf/medidor-no-aparelho.js` no console do Web Inspector.

O medidor mostra no alto da tela: quadros por segundo; mediana, p95, p99 e pior intervalo dos últimos 10 s; quadros acima de 25 ms e de 50 ms; nível, escala, pixel ratio e tamanho real do canvas; tempo da malha. O botão **copiar** entrega tudo em JSON, separado por estado do jogo, com a lista de mudanças do governador; num endereço sem HTTPS (o `http://<IP>:5193/` da rede local) ele abre uma caixa com o texto para copiar à mão. O painel não rouba toque do jogo. `tests/e2e/perf-medidor.cjs` confere, no Chromium, que o painel monta, conta, registra as mudanças do governador e copia (10 verificações, todas certas às 04:04Z); **o medidor nunca rodou num iPhone**.

| min | o que fazer | o que anotar |
|---|---|---|
| 0–1 | Anotar modelo, versão do iOS, bateria. Modo Pouca Energia **desligado**. Fechar outros apps. Aparelho deitado. | – |
| 1–2 | Abrir o endereço com o cronômetro na mão (aba privada, para ser carga a frio). | segundos até a tela de abertura responder; segundos até o surfista aparecer |
| 2–5 | Tocar no favorito do medidor. Ajustes → Qualidade → **Automática**. Surfar 3 ondas no Arpoador. | q/s; ms mediana, p95, p99; quadros > 50 ms; nível e pixel ratio em que parou; **trava visível no primeiro segundo de cada onda e na entrada da tela de resultado?** |
| 5–6:30 | Ajustes → Qualidade → **Alta**. Uma onda na Cacimba do Padre, dentro do tubo. | os mesmos números; o governador baixou a resolução (o campo `pr` mudou)? |
| 6:30–7:30 | Ajustes → Qualidade → **Baixa**. Uma onda em Itaúna. | os mesmos números |
| 7:30–8:30 | Voltar para Automática. Ligar o **Modo Pouca Energia**. Uma onda. | q/s (30 ou 60?); em quantos segundos o tamanho do canvas cai e até onde; ele volta a subir? |
| 8:30–9:30 | Desligar o Modo Pouca Energia. No meio de uma onda: ir para a tela inicial por 10 s e voltar; depois bloquear a tela por 10 s e desbloquear. | o som parou? voltou com contagem? o tamanho do canvas mudou depois de voltar? |
| 9:30–10 | Tocar em **copiar** e colar numa nota. Anotar bateria e se o aparelho esquentou. | o JSON |

**Como ler.** Passa se, surfando: mediana até 16,9 ms; p95 até 18 ms; p99 até 25 ms; no máximo 1 quadro acima de 50 ms por onda depois do primeiro segundo; e no máximo 2 mudanças do governador por onda depois dos primeiros 70 s. Se o p99 estoura com mediana boa, é engasgo (F2, F8, F9, coleta de lixo). Se a mediana estoura na Alta e não na Baixa, é GPU (F10, F13). Se a mediana estoura igual nos três níveis, é CPU (F1). Se o canvas encolhe no Modo Pouca Energia e não volta, é o defeito 2 do governador (F3). O mesmo roteiro num iPad responde F10.

## 7. Como repetir

Servidor: `node tools/build.mjs --out dist-perf --serve --port 5193` (os testes usam a porta 5193; `--porta` muda). Rodar uma bateria de cada vez: duas juntas contaminam os tempos.

| comando | mede | saída em `tools/perf/out/` |
|---|---|---|
| `node tests/e2e/perf-cpu.cjs [--praias a,b] [--niveis baixo,medio,alto] [--taxas 1,4,6] [--remendo arquivo.mjs]` | 3.1 | `cpu.json` |
| `node tests/e2e/perf-hud.cjs` | 3.1, HUD | `hud.json` |
| `node tests/e2e/perf-alocacao.cjs [--niveis …] [--remendo …]` | 3.2 | `alocacao.json` |
| `node tests/e2e/perf-memoria.cjs [--ondas 40] [--so vazamento] [--remendo …] [--saida nome.json]` | 3.3 (40 ondas ≈ 3 min; 120 ≈ 10 min) | `memoria.json` |
| `node tests/e2e/perf-carga.cjs [--so tamanhos\|rede\|cpu\|transicoes\|precarga] [--remendo …]` | 3.4 | `carga.json` |
| `node tests/e2e/perf-governador.cjs [--sem-pagina] [--governador arquivo.mjs --sem-corte]` | 3.6 | `governador.json` |
| `node tests/e2e/perf-segundo-plano.cjs` | 3.7 | `segundo-plano.json` |
| `node tests/e2e/perf-entrada.cjs` | 3.8 | `entrada.json` |
| `node tests/e2e/perf-cobertura.cjs [--praias a,b] [--nivel medio] [--cada 45]` | 3.5: fração da tela de cada objeto (≈ 4 min por praia) | `cobertura.json` |
| `node tests/e2e/perf-medidor.cjs` | confere que o medidor de aparelho funciona | – |
| `node tools/perf/ruido-no-arranque.mjs [--rep 5]` | 3.4: texturas de ruído, primeira chamada a frio (não precisa do servidor) | – |
| `node tools/perf/tamanho-do-indice.mjs` | 3.3: tamanho do índice da malha por nível (não precisa do servidor) | – |

Os scripts imprimem o relatório na saída padrão; os `.txt` citados acima são essa saída guardada (`> tools/perf/out/nome.txt`). `tests/e2e/perf-_lib.cjs` é a biblioteca comum. `tools/perf/out/` é saída regenerável e não precisa entrar no repositório. `tools/perf/remendos/` são os rascunhos de correção; nenhum deles é carregado pelo jogo.
