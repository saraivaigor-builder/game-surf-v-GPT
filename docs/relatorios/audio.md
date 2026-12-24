# Áudio do MARÉ ALTA — relatório do motor de som e da trilha

Tudo é sintetizado em tempo real com a Web Audio API. Não há arquivo de áudio, amostra externa nem acesso à rede.

## 0. Leia isto primeiro: o que foi e o que não foi verificado

- **Ninguém ouviu este áudio.** Eu não tenho ouvidos: a qualidade musical, os timbres e a mixagem foram verificados **por medição** (nível, pico, centroide espectral, energia por compasso, detector de estalos, afinação por pico espectral), não por escuta. As medições provam que o som existe, responde ao estado do jogo, não estoura, não estala e não fica preso. Elas **não provam que é bonito**. Um humano precisa ouvir e ajustar (seção 9).
- **Só Chromium headless** (Playwright, neste contêiner Linux). Não rodei Safari, WebKit, iOS, Android, webview de aplicativo nem aparelho físico. "iPhone" nos testes significa um contexto Chromium com tela, toque e user-agent de iPhone.
- **A regra de gesto do iOS foi emulada.** Este Chromium headless não aplica a política de autoplay (ignora `--autoplay-policy` e já nasce com `navigator.userActivation.isActive === true`). O teste injeta um `AudioContext` que nasce suspenso e só aceita `resume()` dentro de um evento de entrada confiável, nas variantes "promessa pendente" e "promessa rejeitada". É uma imitação da regra, não o Safari.
- **O estado `'interrupted'` do iOS não existe no Chromium.** O teste simula a interrupção suspendendo o contexto por fora. O motor não distingue os casos: qualquer estado diferente de `'running'` é retomado no próximo gesto, em `resume()` e quando a aba volta. Esse caminho nunca rodou com o estado `'interrupted'` de verdade.
- A chave de silencioso do iPhone e alguns webviews podem calar a Web Audio. O motor não tem como contornar isso; o que foi garantido (e testado) é que o jogo segue sem erro quando o som não sai.
- **"Alto-falante de celular" neste relatório é um modelo matemático, não um aparelho.** Na rodada 2 as medições ganharam um filtro que imita um alto-falante pequeno (seção R2.2). Nenhum telefone foi medido nem ouvido; o modelo diz o que sobra quando o grave é cortado, e só isso.

## R2. Rodada 2 — alto-falante de celular e eventos reais da Fase 4

### R2.1 O que mudou

1. **Medição com modelo de alto-falante.** Toda pista crítica é medida duas vezes sobre a mesma renderização: como sai (fone) e pelo modelo de alto-falante pequeno. Critério do teste: nenhuma perde mais de 12 dB de nível percebido e nenhuma some.
2. **Redesenho do que não passava ou perdia a identidade:** tubo, queda/submerso, pouso, entrada no tubo, saída do floater, drop, combo perdido, erro de interface, grab, onda ao longe e o registro do retorno de manobra.
3. **Retorno de manobra e combo adaptado aos eventos reais do placar** e verificado com ondas de robô rodando a simulação de verdade.
4. **Bancada:** caixa "ouvir pelo modelo de alto-falante de celular" (o mesmo filtro, ao vivo na saída do motor), roteiros de onda de robô e `window.__lab.robo(...)`.
5. **Testes:** de 22 para 27, todos passando. **Amostras:** duas novas, curtas (seção 8.4).

Arquivos tocados nesta rodada: `src/audio/camadas.js`, `eventos.js`, `timbres.js`, `medicao.js`, `roteiros.js`, `dev/audio.html`, `dev/audio.entry.js`, `tests/e2e/audio-_lib.cjs`, `audio-medicao.cjs`, `audio-amostras.cjs` e este relatório. Nada fora da área de áudio; sem `git commit`.

### R2.2 O modelo de alto-falante (e o que ele não é)

- **Filtro:** soma mono dos dois canais e passa-altas Butterworth de 4ª ordem em **450 Hz**. Cada medição também é repetida com o corte em **700 Hz**, como caso ruim (aparelho pior).
- **Nível percebido:** ITU-R BS.1770 (ponderação K). Nas camadas contínuas, nível integrado sem portão (LKFS). Nos eventos, o máximo momentâneo em janelas de 400 ms ("M máx"). **Perda = nível em fone − nível pelo modelo.**
- **Conferido numericamente** antes de usar: seno de 997 Hz a 0 dBFS num canal dá −3,01 LKFS (o valor de referência da norma); o passa-altas bate com a teoria (−24,11 dB em 225 Hz, −3,01 dB em 450 Hz); ruído estéreo descorrelacionado perde 3,01 dB na soma mono. Para o filtro ao vivo da bancada, a resposta em frequência que o navegador informa para os dois filtros dá os mesmos −3,01 e −24,11 dB.
- **O que o modelo não tem:** as ressonâncias próprias de um alto-falante real, a proteção do aparelho (compressor e limitador do sistema), distorção, o estéreo de muitos telefones e a variação entre aparelhos. O corte de 450 Hz veio do pedido da direção; eu não pesquisei nem medi a resposta de nenhum telefone. Ponderação K mede volume percebido, não mascaramento nem timbre. **Passar no modelo significa "sobra energia onde um alto-falante pequeno toca"; não significa "soa bem num iPhone".**
- **Limites do "não some":** camadas acima de −46 LKFS e eventos acima de −40 no pico de 400 ms, pelo modelo. São limites escolhidos por mim.

### R2.3 Tabela com e sem alto-falante, por pista

Valores finais (saída do teste, seção 8.2). A última coluna é a perda **antes** do redesenho, medida com o mesmo modelo no começo da rodada; "=" quer dizer que a pista não foi mexida.

| Pista | Medida | Fone | Modelo | Perda (dB) | Perda com corte em 700 Hz | Antes: perda (700 Hz) |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| mar / ambiente (menu) | LKFS | −23,46 | −28,63 | 5,17 | 5,59 | = |
| onda ao longe | LKFS | −36,25 | −41,31 | 5,06 | 8,19 | 9,43 (13,60) |
| onda perto | LKFS | −15,89 | −18,81 | 2,92 | 3,85 | 4,44 |
| vento | LKFS | −21,36 | −21,52 | 0,16 | 0,45 | = |
| prancha planando (devagar) | LKFS | −28,20 | −28,35 | 0,15 | 0,39 | = |
| prancha planando | LKFS | −17,97 | −18,00 | 0,03 | 0,09 | = |
| borda cortando (média) | LKFS | −16,01 | −16,05 | 0,04 | 0,07 | = |
| borda cortando (forte) | LKFS | −8,93 | −9,07 | 0,14 | 0,15 | = |
| derrapagem | LKFS | −15,48 | −15,51 | 0,03 | 0,09 | = |
| face (tudo junto) | LKFS | −15,02 | −16,33 | 1,31 | 1,55 | 1,44 |
| no ar | LKFS | −21,30 | −22,63 | 1,33 | 1,68 | 1,45 |
| tubo raso | LKFS | −15,03 | −18,14 | 3,11 | 4,61 | 3,21 (4,07) |
| **tubo: permanência** | LKFS | −12,99 | −16,45 | **3,46** | 5,53 | 5,90 (9,61) |
| tubo: só a camada | LKFS | −15,18 | −19,28 | 4,10 | 6,52 | 6,12 (10,88) |
| **queda / submerso** | LKFS | −13,40 | −18,02 | **4,62** | 6,92 | 8,90 (14,17) |
| submerso: só a camada | LKFS | −14,34 | −18,62 | 4,28 | 6,22 | 8,11 (13,03) |
| drop (takeoff) | M máx | −19,67 | −23,56 | 3,89 | 5,15 | 6,79 (8,55) |
| bombada (pump) | M máx | −29,86 | −30,71 | 0,85 | 1,98 | = |
| curva forte (spray) | M máx | −15,84 | −16,03 | 0,19 | 0,22 | = |
| batida no lábio | M máx | −19,52 | −22,04 | 2,52 | 2,53 | = |
| decolagem (launch) | M máx | −27,12 | −27,26 | 0,14 | 0,38 | = |
| grab | M máx | −36,20 | −36,29 | 0,09 | 1,64 | 2,98 (12,68) |
| **pouso limpo** | M máx | −17,32 | −23,05 | **5,73** | 6,41 | 11,88 |
| pouso ruim | M máx | −14,08 | −20,04 | 5,96 | 6,36 | 8,25 |
| **entrada no tubo** | M máx | −14,31 | −20,73 | **6,42** | 6,56 | 11,61 (12,12) |
| saída do tubo (cuspe) | M máx | −16,24 | −21,18 | 4,94 | 5,05 | = |
| floater: entrada | M máx | −23,29 | −24,63 | 1,34 | 1,35 | = |
| **floater: saída** | M máx | −18,03 | −25,48 | **7,45** | 7,52 | 10,22 |
| queda (impacto) | M máx | −12,87 | −20,99 | 8,12 | 8,36 | 8,77 |
| manobra: cavada (nota de apoio) | M máx | −27,79 | −30,95 | 3,16 | 11,31 | nova |
| manobra comum | M máx | −21,19 | −22,26 | 1,07 | 8,56 | = |
| manobra boa | M máx | −16,41 | −17,04 | 0,63 | 5,62 | = |
| manobra excelente | M máx | −10,67 | −11,77 | 1,10 | 2,34 | = |
| manobra repetida (10 pts) | M máx | −25,53 | −26,60 | 1,07 | 8,56 | nova |
| combo fechado (1 manobra) | M máx | −12,08 | −14,42 | 2,34 | 2,98 | = |
| combo fechado x3 | M máx | −10,78 | −12,66 | 1,88 | 2,61 | = |
| **combo perdido** | M máx | −21,14 | −22,21 | **1,07** | 3,77 | **12,39 (16,83) — reprovava** |
| fim de onda | M máx | −18,48 | −18,53 | 0,05 | 0,69 | = |
| interface: toque | M máx | −30,42 | −30,42 | 0,00 | 0,04 | = |
| interface: abrir | M máx | −19,13 | −19,18 | 0,05 | 1,38 | = |
| interface: voltar | M máx | −17,31 | −17,78 | 0,47 | 3,25 | = |
| interface: confirmar | M máx | −14,77 | −15,27 | 0,50 | 3,44 | = |
| **interface: erro** | M máx | −24,34 | −26,83 | **2,49** | 5,57 | **14,53 (18,53) — reprovava** |
| interface: nível | M máx | −12,62 | −13,83 | 1,21 | 2,43 | = |
| interface: recorde | M máx | −11,08 | −12,53 | 1,45 | 1,86 | = |
| interface: contagem | M máx | −17,50 | −18,58 | 1,08 | 8,57 | = |
| interface: já! | M máx | −13,54 | −13,89 | 0,35 | 1,66 | = |

Leitura:

- **Pior caso depois do redesenho: 8,12 dB (impacto da queda)**, dentro do critério de 12. Com o corte em 700 Hz o pior é a nota de apoio da cavada (11,31 dB), seguida de manobra comum e contagem (8,6 dB): são notas cuja fundamental fica entre 470 e 560 Hz.
- **Reprovavam no começo da rodada:** combo perdido (12,39) e erro de interface (14,53). Estavam no limite, com o corpo sumindo e sobrando só chiado: pouso limpo (11,88; pelo modelo só restava o respingo, centroide 9,2 kHz), entrada no tubo (11,61) e saída do floater (10,22).
- **Tubo e queda** passavam no número (5,9 e 8,9 dB) mas perdiam a identidade: pelo modelo o tubo ficava em −19,4 LKFS, só um ruído abafado, sem eco nem rugido; e a queda em −23,0 LKFS, perdendo 14 dB com o corte em 700 Hz.
- **Mix completo** (onda encenada com música, volumes padrão): −13,94 LKFS em fone, −15,73 pelo modelo, perda de 1,79 dB. Onda de robô inteira: perda de 0,91 dB.

### R2.4 O que foi redesenhado

**Tubo** (`camadas.js`). A ideia continua (o mundo fecha), mas deixou de depender do grave:

- o passa-baixas do mundo fecha em 1250 Hz (tubo raso) até 915 Hz (fundo), com ressonância que cresce com a profundidade (Q até 3,1); antes ia de 2100 a 690 Hz, com menos ressonância (Q até 1,8);
- o ronco ganhou uma banda trêmula em 700–1100 Hz (rugido de médios) por cima do corpo grave, que continua lá;
- eco curto da cavidade: dois atrasos cruzados de 43 e 79 ms, filtrados em torno de 900–1150 Hz, alimentados pelo mundo já filtrado (prancha, spray e a própria onda voltam das paredes).

Medido pelo modelo: −16,45 LKFS (a face aberta dá −16,33, ou seja, o tubo não fica mais baixo), centroide 831 Hz contra 2692 Hz da face, 85% da energia entre 500 Hz e 2 kHz, 1,8% acima de 2 kHz (a face tem 55%), e eco detectável por autocorrelação (0,157 em 43 ms e 0,146 em 79 ms; fora do tubo, 0,012). Em fone, 62% da energia do tubo continua abaixo de 500 Hz (face: 31%).

**Queda / submerso** (`camadas.js`, `timbres.js`):

- as bolhas foram refeitas: bolhões graves (o corpo, para o fone), bolhas médias, bolhinhas de 7 a 25 ms entre 1 e 3 kHz e rajadas de 4 a 8 bolhinhas subindo de afinação (o "borbulhar");
- o rumor ganhou uma banda em 660 Hz; o passa-baixas do mundo passou de 480 para 700 Hz, com ressonância;
- o impacto (`wipeout`) ganhou a massa d'água em 450–1000 Hz.

Medido pelo modelo: −18,02 LKFS (antes −22,97), centroide 943 Hz, 23% da energia entre 1 e 3 kHz (as bolhas), sem eco (0,013), o que o separa do tubo. Em fone, 76% da energia continua abaixo de 500 Hz e o centroide (436 Hz) segue muito abaixo do da face (1945 Hz).

**Eventos** (`eventos.js`):

| Evento | O que entrou |
| --- | --- |
| pouso (`land`) | rajada de ruído varrendo de 1,5 kHz para 760 Hz e um tom curto de 720 para 470 Hz; o baque grave continua |
| entrada no tubo (`tubeIn`) | varredura ressonante de 2,6 kHz até ~1 kHz (a boca fechando) |
| saída do floater | a rabeta batendo de volta, em 700–1300 Hz |
| drop (`takeoff`) | a água abrindo começa em 460 Hz em vez de 320, um pouco mais forte |
| queda (`wipeout`) | massa d'água em 450–1000 Hz por cima do impacto grave |
| combo perdido | tom que despenca de 830 para 300 Hz (antes era só 311 → 196 Hz); sai 0,3 s depois do evento, porque na simulação o combo só se perde na queda, no mesmo instante do impacto, que é 8 a 9 dB mais forte e o encobria |
| erro de interface | três parciais (311, 622 e 933 Hz) em vez de uma só em 262 Hz |
| grab | 900 → 520 Hz (era 520 → 300 Hz) |
| onda quebrando (camada) | o braço de médios do estrondo subiu de 330 para 560 Hz |
| retorno de manobra | a tônica fica sempre entre dó5 e si5: "Maré Mansa" subiu de 392 para 784 Hz e "Batuque do Farol" de 440 para 880 Hz |

Efeito colateral conferido: nada disso estala (detector em zero em todos os roteiros). O pico dos pousos subiu de 0,5 a 0,9 dB (−2,5 e −2,1 dBFS isolados, com efeitos em 100%) e o do erro de interface subiu 4 dB (−5,0 dBFS).

### R2.5 Eventos reais da Fase 4

**Como foi rodado.** A bancada importa a simulação (só leitura): `Ride`, `makeWaveSpec`, `PEAKS` e `makeBot` de `src/sim`. A cada quadro de 1/60 s a simulação anda dois passos de 1/120 s, os eventos de `drainEvents()` vão para `audio.onEvent` e o estado para `audio.frame`, com `startRide`, `endRide` e a cena de resultado, do jeito que `src/app/game.js` faz. A saída do motor é renderizada offline e medida. Dois modos: **retorno** (camadas mudas e só `trick`/`combo` repassados: o que sobra no áudio é exatamente o que cada evento tocou) e **cheio** (tudo, com música, nos volumes padrão).

**O que os eventos reais mostraram e o que foi corrigido no motor:**

1. **A cavada empilhava e inflava o retorno.** O placar emite a cavada (`family: 'cavada'`, 10 a 150 pts, qualidade 0,84 a 0,95) de 0 a 260 ms antes de quase toda manobra. O motor graduava só pela qualidade, então uma cavada de 10 pontos disparava o arpejo de "excelente" e a manobra de verdade entrava por cima. Agora a cavada é uma nota de apoio baixinha, um grau abaixo da nota que a manobra vai tocar, e não sobe o grau do combo.
2. **Manobra podia ficar muda.** Cavada e manobra chegam a sair no mesmo passo da simulação (intervalo mínimo medido: 0 ms). O filtro contra evento repetido tratava as duas como o mesmo `trick` e descartava a segunda. O filtro passou a ser por identidade da manobra: o mesmo evento duas vezes no quadro continua tocando uma vez só.
3. **O tamanho do retorno segue o que o placar pagou.** Comum = uma nota; boa (≥ 250 pts e qualidade ≥ 0,45) = duas; excelente (≥ 700 pts e qualidade ≥ 0,65) = arpejo de sinos; manobra suja (`dirty`) nunca ganha arpejo. Os cortes vieram da distribuição real de 2524 manobras em 360 ondas de robô: 57% / 32% / 11%; o arpejo fica para aéreo, tubo e floater bem feitos. Como o placar paga cada vez menos pela manobra repetida, repetir encolhe o som junto.
4. **Sem pilha.** Uma manobra nova cala em ~0,1 s a cauda do retorno anterior, e se veio a menos de 0,45 s desce um nível. O combo fechado cala a última manobra antes do arpejo. O `end` não repete a assinatura quando o combo acabou de fechar.
5. **O grau do combo** sobe até o 6º e depois gira nos três de cima (combos reais chegam a 18 manobras).

**Resultado medido** (onda de robô "variado", pico "cheia", semente 5: 67,9 s, 15 110 pts, 39 `trick` e 6 `combo` reais):

| Verificação | Resultado |
| --- | --- |
| manobras que contam / tocadas | 24 / 24, cada uma medida nos 300 ms seguintes (a mais forte, um aéreo de 810 pts, −14,7 dBFS; a mais fraca, um snap repetido de 90 pts, −29,0 dBFS) |
| cavadas / notas de apoio | 15 / 15 |
| combos fechados / tocados | 6 / 6 (−15,1 a −17,4 dBFS) |
| o som segue o placar | manobras ≥ 400 pts: −18,5 dBFS em média; < 100 pts: −27,8 |
| pilha | máximo momentâneo da onda inteira −10,33 LKFS; um retorno isolado dá −10,67 (diferença de 0,3 dB) |
| mix completo, volumes padrão | pico −2,27 dBFS, 0 estalos, 15 vozes de efeito (teto 38), nenhum erro interno |
| mesma onda a 15 quadros/s (eventos em lotes) | 24/24, 15/15, 6/6 |
| outra onda a 15 quadros/s ("excelente", pico "parede", 30 465 pts) | 19/19 manobras, 15/15 cavadas, 2/2 combos; máximo momentâneo −9,76 LKFS |
| queda com combo aberto (pico "cavada") | a simulação emitiu `combo` com `banked: false` (5730 pts) junto com o `wipeout`; o combo perdido tocou; mix completo com pico −1,63 dBFS, 0 estalos, 22 vozes |

**"Três manobras em 2 s".** Em 250 ondas de robô (5 picos × 10 robôs × 5 sementes), a janela de 2 s mais cheia tem 2 manobras que contam; contando as cavadas, chega a 3 ou 4 eventos `trick` (na onda acima: cavada, rasgada e cutback aos 15,2 s, com pico de −7,75 dBFS e 3 vozes no modo retorno). Como a simulação não chega a três manobras que contam em 2 s, o pior caso foi montado com eventos no formato real do placar: três manobras excelentes de famílias diferentes, cada uma com a sua cavada 70 ms antes, e o combo fechando em seguida. Em 2 s: máximo momentâneo −9,99 LKFS (0,7 dB acima de um retorno isolado), pico −2,38 dBFS, 15 vozes, 0 estalos. As mesmas três em 0,3 s: −10,44 LKFS, 11 vozes.

**Dois limites desta verificação:**

- **O combo perdido precisou de um empurrão.** Nenhuma das 360 ondas de robô da amostra perdeu combo (os robôs não caem com combo aberto). Para a simulação emitir o evento sozinha, o robô da bancada "larga a mão" depois da terceira manobra e aponta para o lábio. O evento é real; a situação foi provocada.
- **Não é o jogo integrado com um jogador.** É a simulação real ligada ao motor real pela bancada, com o mesmo ciclo de chamadas do jogo. No jogo de verdade (`dist-audio/index.html`, sem ninguém tocando na tela) conferi só que o motor novo roda sem erro: contexto `running`, cena `onda`, `takeoff`/`pump`/`turn` entregues, `erros: {}`; nenhuma manobra aconteceu ali porque ninguém pilotava.

Os eventos `warn` (espuma chegando, onda fechando) e `bonus` (saída no controle) existem na simulação e hoje não têm som. Não mexi: um aviso sonoro de "fechando" é decisão de jogo, não de mixagem.

### R2.6 O que continua incerto

1. **Nenhum aparelho foi ouvido ou medido, e ninguém ouviu nada.** Tudo acima é número sobre um modelo declarado. O que um humano precisa fazer está na seção 9, e a forma mais rápida é ouvir os dois WAVs novos e depois a bancada com a caixa do modelo ligada, em fone, e por fim o jogo num telefone de verdade.
2. **O tubo e a queda foram desenhados por descrição e por medida.** Passa-baixas ressonante, rugido de médios, eco curto e bolhas estão presentes e são mensuráveis; se o conjunto soa como "dentro do tubo" ou como rádio mal sintonizado, só o ouvido diz. O risco que eu apontaria primeiro é a ressonância do passa-baixas no tubo fundo (Q 3,1) soar como apito em 900 Hz.
3. **Os cortes de "boa" e "excelente" saíram de robôs.** Jogadores humanos pontuam diferente; se o arpejo ficar raro ou frequente demais, são dois números em `_manobra` (`eventos.js`).
4. **A nota de apoio da cavada** é uma escolha minha. Se incomodar, some com uma linha.
5. **A linha de baixo das músicas não existe num alto-falante pequeno** (21% a 37% da energia das faixas está abaixo de 120 Hz). O nível geral quase não cai (perda de 0,9 a 1,8 dB no mix), mas o baixo como instrumento desaparece. Não foi tratado nesta rodada.
6. **Com o corte em 700 Hz** as notas mais graves do retorno (cavada, manobra comum, contagem) perdem de 8,6 a 11,3 dB. Num aparelho muito fraco elas ficam discretas.
7. **Manobra repetida quase muda.** O retorno encolhe com os pontos; a 4ª repetição da mesma manobra (10 a 90 pts) toca a −27 a −29 dBFS, contra um mix em torno de −17. É coerente com o placar, mas pode parecer falha de som.

## 1. Estado

Entregue e funcionando: motor, camadas contínuas, eventos, cinco faixas, bancada, testes (27 de 27 passando depois da rodada 2), 18 amostras WAV (16 da rodada 1 e 2 curtas da rodada 2). Nada fora da minha área foi editado e não houve `git commit`.

Na rodada 1 conferi também, só lendo, o jogo de verdade (`dist-audio/index.html`, viewport de iPhone): sem contexto antes do toque; depois do primeiro toque `running`, "Sol na Varanda" tocando no menu (cerca de −24 dBFS com os volumes padrão, numa única janela de 186 ms); ao tocar em SURFAR, cena `onda`, `surfando: true`, "Arrebentação" escolhida para o Arpoador, e o jogo entregou `takeoff`, `pump`, `turn`, `turnEnd` e quadros com estado ao motor, com `erros: {}` e nenhum erro de página.

## 2. Arquivos

| Arquivo | Papel |
| --- | --- |
| `src/audio/engine.js` | API pública, grafo, master, cenas, volumes, vigia, suspend/resume |
| `src/audio/camadas.js` | camadas contínuas (mar, onda, prancha, vento, tubo, debaixo d'água) |
| `src/audio/eventos.js` | sons de evento, retorno musical de manobra/combo, interface |
| `src/audio/musica.js` | sequenciador com antecipação no relógio do AudioContext |
| `src/audio/faixas.js` | as cinco partituras, canais, efeitos e tabelas de mixagem |
| `src/audio/compositor.js`, `teoria.js` | linguagem de composição (acordes, graus, seções) |
| `src/audio/timbres.js`, `dsp.js` | instrumentos e ruídos sintetizados em JS puro |
| `src/audio/medicao.js`, `roteiros.js` | medição offline e roteiros de teste (só entram na bancada) |
| `dev/audio.html`, `dev/audio.entry.js` | bancada manual; roteiros de onda de robô com a simulação real |
| `tests/e2e/audio-e2e.cjs` | 9 testes em tempo real |
| `tests/e2e/audio-medicao.cjs` | 18 testes por medição offline (5 novos na rodada 2) |
| `tests/e2e/audio-_lib.cjs` | constrói e serve a bancada para os testes |
| `tests/e2e/audio-all.cjs` | roda os dois (reconstrói e serve a bancada se preciso) |
| `tests/e2e/audio-amostras.cjs` | exporta os WAVs (`--rodada2` grava só as duas amostras novas) |
| `docs/relatorios/audio-amostras/` | 18 WAVs (42 MB; dá para regenerar, não precisa ir para a publicação) |

Dependências fora de `src/audio`: `clamp` de `src/core/math.js` e `BEACHES` de `src/data/beaches.js` (para `music.pick`). A bancada (`dev/audio.entry.js`), e só ela, importa também `Ride`, `makeWaveSpec`, `PEAKS` e `makeBot` de `src/sim` para as ondas de robô; o motor que vai para o jogo não depende da simulação.

## 3. Assinatura pública final

```js
import { createAudio, pickTrack, CENAS_AUDIO } from './audio/engine.js';

const audio = createAudio(opts?);   // opts: { context?, seed?, autoGestos?, log? } — nenhum é necessário no jogo

audio.scenes                         // ['menu','onda','replay','resultado','pausa']
audio.unlock()                       // dentro de um gesto; idempotente; devolve boolean
audio.setVolumes({ music, sfx, ambience })   // 0..1 cada; chave ausente não muda
audio.setVolumes(musica, efeitos, ambiente)  // posicional; sem o 3º, "efeitos" vale para sfx e ambience
audio.setScene('menu' | 'onda' | 'replay' | 'resultado' | 'pausa')
audio.startRide(ride)                // lê ride.side e ride.wave.height
audio.endRide()                      // solta tudo o que é por onda
audio.frame(state, dtReal)           // por quadro; state = SurferState ou null
audio.onEvent(ev)                    // eventos da simulação, de pontuação e 'ui:*'
audio.ui(nome, dados?)               // 'toque'|'abrir'|'voltar'|'confirmar'|'erro'|'nivel'|'recorde'|'contagem'
audio.music.play(id)                 // a mesma faixa não recomeça
audio.music.next()
audio.music.stop()
audio.music.list()                   // [{ id, name, nome, style, estilo, bpm, tom, duracao }]
audio.music.current()                // id ou null
audio.music.pick(momento, beachId)   // 'menu'|'surf'|'resultado' → id; determinístico por praia
audio.suspend(motivo?)               // silêncio imediato; motivos se acumulam
audio.resume(motivo?)
audio.setStereo(v)                   // lado da TELA em que o curl aparece: +1 direita, −1 esquerda, null = automático
audio.getState()                     // { contexto, desbloqueado, falhou, cena, suspenso, mudo, onda, surfando,
                                     //   volumes, faixa, tocando, taxa, vozesMusica, vozesEfeitos, pendentes, erros }
audio.dispose()
audio.debug                          // { ctx, grafo, trim(nome, v), erros } — para a bancada e os testes
```

Detalhes que o resto do jogo precisa saber:

- **Volumes.** `music` = trilha. `sfx` = prancha (planeio, borda, derrapagem), eventos, retorno de manobra e interface. `ambience` = mar, onda quebrando, vento, tubo e debaixo d'água. A curva é linear em amplitude (60% = −4,4 dB). Os padrões do motor são os do perfil do jogo (0,6 / 0,9 / 0,8).
- **Cenas.** `menu` e `resultado`: só mar de fundo e música; estado e eventos de mundo são ignorados. `onda`: mundo cheio, música a 60% com os canais de apoio recuados. `replay`: mundo presente, música um pouco mais alta que na onda, e `trick`/`combo` não soam. `pausa`: música a 30% e abafada, mundo quase mudo.
- **Por onda.** Depois de `endRide()` todo estado e evento de mundo é ignorado até o próximo `startRide()`. `trick`, `combo` e `ui:*` passam sempre (menos `trick`/`combo` no replay).
- **Estéreo.** O curl soa no lado `−side` da tela; `setStereo(-ride.side)` do adaptador do jogo dá o mesmo resultado.
- **`music.pick`.** Noronha → "Batuque do Farol" / "Maré Mansa"; RJ → "Arrebentação" / "Sol na Varanda"; SP → "Maré Mansa" / "Areia Morna". Dentro da região as praias alternam as duas faixas; `resultado` devolve a outra do par; `menu` é fixo por região.
- **Campos lidos de `state`:** `phase` ('drop', 'face', 'floater', 'air', 'wipeout'), `speed`, `rail`, `gforce`, `slide`, `curlDist`, `phi`, `sig`, `inFoam`, `covered`, `tubeDepth`, `side`. Valor ausente, `NaN` ou absurdo é saneado.
- **Áudio nunca derruba o jogo.** Todo método público é protegido; o erro fica em `getState().erros`.

## 4. Arquitetura

```
camadas contínuas ─┐
eventos do mundo ──┼─ volumes (ambience / sfx) ─ filtro do mundo (tubo, água) ─ cena ─┐
eventos diretos ───┘                                                                  │
interface ─ volume sfx ───────────────────────────────────────────────────────────────┼─ soma
música: canais → reverb/eco/tremolo → filtro e nível da cena → volume music ──────────┘
soma → compressor (−12 dB, 4:1, 4 ms / 200 ms) → ganho → ceifador suave (teto 0,83 = −1,6 dBFS) → saída (rampa de 14 ms) → destino
```

- **Sem `AudioWorklet`.** Só nós nativos (ganho, biquad, panner, convolver, delay, compressor, waveshaper) e buffers de ruído em laço.
- **Rampas em todo ganho** (`setTargetAtTime`); um parâmetro só é reagendado quando o alvo muda de verdade, e `NaN` nunca chega ao grafo.
- **Camadas ligadas uma vez e reutilizadas.** Os ruídos-base (branco, rosa, marrom) são gerados uma vez; cada camada é um laço filtrado cujo ganho e filtro seguem o estado.
- **Limite de vozes.** Efeitos: 26 normais, teto absoluto 38 (inclui os sons prioritários). Música: cerca de 72 (o máximo medido numa faixa foi 35). Eventos repetidos do mesmo tipo em menos de 25 ms (120 ms para queda, saída do tubo e pouso) são descartados; para `trick` a repetição é por manobra (`id`), porque a cavada e a manobra que ela prepara podem chegar no mesmo quadro e as duas têm de soar.
- **Música.** As notas de cada instrumento são pré-renderizadas em JS puro para buffers e tocadas por um sequenciador que agenda 0,28 s à frente no relógio do `AudioContext`, acordado a cada 40 ms. Como o relógio do contexto para junto com o contexto, a posição sobrevive a `suspend()`/`resume()`. Depois de um engasgo maior que a antecipação, o sequenciador reancora em vez de despejar notas atrasadas (testado com uma trava de 700 ms).
- **Desbloqueio.** Nenhum contexto existe antes do primeiro `unlock()`. Qualquer gesto posterior tenta retomar um contexto parado (ligação, Siri, troca de app). Aba oculta, `pagehide` e `suspend()` silenciam com rampa de 14 ms e depois param o contexto.
- **Vigia.** Se o jogo para de mandar quadros por 320 ms (aba travada, exceção no laço, replay interrompido), tubo, borda e vento são soltos sozinhos.

## 5. Camadas contínuas

| Camada | Guiada por | Volume |
| --- | --- | --- |
| Mar aberto (duas bandas com ondulação lenta) | sempre; recua no ar | ambience |
| Onda quebrando: estrondo grave e espuma | `curlDist`, `phi`, `sig`, `inFoam`, porte da onda; panorama pelo lado | ambience |
| Planeio da prancha | `speed` (nível e brilho) | sfx |
| Borda cortando a água | `|rail|` × `gforce` × velocidade; mais aguda e áspera com a pressão | sfx |
| Derrapagem | `slide` | sfx |
| Vento | `speed`; no ar vira o som principal | ambience |
| Tubo | `covered`, `tubeDepth`: o mundo inteiro passa por um passa-baixas ressonante (1250 → 915 Hz com a profundidade), mais o ronco do lábio (corpo grave e rugido em 700–1100 Hz) e o eco curto da cavidade (43 e 79 ms) | ambience |
| Ar | `phase: 'air'`: água some, sobra vento e o mar ao longe | — |
| Queda | `phase: 'wipeout'`: passa-baixas ressonante em 700 Hz, rumor (grave e uma banda em 660 Hz) e bolhas (bolhões graves, bolhinhas e borbulhas em 1–3 kHz) | ambience |

## 6. Eventos

| Evento | Som |
| --- | --- |
| `takeoff` | empurrão grave e água abrindo |
| `turn {power, dir}` | jato de spray; nível, brilho e duração crescem com a força |
| `pump {quality}` | sopro curto de aceleração |
| `lip {quality}` | batida no lábio com spray |
| `launch` | a água larga a prancha |
| `land {quality, airHeight}` | impacto com corpo grave e de médios; limpo = seco, ruim = espalhado e sujo; perdido = quase nada (a queda vem em seguida) |
| `tubeIn` | o mundo fecha: baque grave e varredura ressonante descendo até ~1 kHz |
| `tubeOut {time, clean}` | o cuspe do tubo, maior quanto mais tempo lá dentro |
| `floaterIn` / `floaterOut {clean}` | espuma sob a prancha / descida |
| `wipeout {cause}` | impacto e mergulho |
| `trick {family, points, quality, dirty}` | nota afinada com a faixa, tônica entre dó5 e si5; cada manobra do combo sobe um grau da pentatônica. Comum = uma nota; boa (≥ 250 pts, q ≥ 0,45) = duas; excelente (≥ 700 pts, q ≥ 0,65) = arpejo de sinos; suja = uma nota baixa. `family: 'cavada'` = nota de apoio, sem subir o grau. A manobra nova cala a cauda da anterior |
| `combo {banked, mult, count, points}` | fechado = arpejo ascendente no acorde do momento, maior com o multiplicador; perdido = tom curto que despenca de 830 para 300 Hz, 0,3 s depois (para não sumir sob o impacto da queda) |
| `warn`, `bonus` | silêncio por enquanto (seção R2.5) |
| `end` | fecho curto |
| `grab`, `flipStart`, `revert` | toques discretos |
| `turnEnd` e tipos desconhecidos | silêncio, sem erro |
| `ui:*` / `audio.ui(nome)` | toque, abrir, voltar, confirmar, erro, nível, recorde, contagem |

Na rodada 1 `trick` e `combo` foram testados só com eventos sintéticos. Na rodada 2 passaram a ser testados com os eventos reais do placar, em ondas de robô com a simulação de verdade (seção R2.5).

## 7. Trilha

| Faixa | Estilo | Tom | BPM | Compassos | Duração | Forma |
| --- | --- | --- | --- | --- | --- | --- |
| **Arrebentação** (`arrebentacao`) | surf rock | Mi menor | 164 | 68 | 99,5 s | intro, A1, A2, B1, A3, ponte, quebra, B2, A4, final |
| **Maré Mansa** (`mare-mansa`) | reggae brasileiro | Sol maior | 146 | 64 | 105,2 s | intro, A1, A2, B1, A3, dub, B2, A4, final |
| **Sol na Varanda** (`sol-na-varanda`) | indie ensolarado | Ré maior | 118 | 64 | 130,2 s | intro, verso 1, pré 1, refrão 1, verso 2, pré 2, refrão 2, ponte, refrão 3, final |
| **Areia Morna** (`areia-morna`) | hip-hop instrumental / lo-fi | Dó maior | 82 (suingado) | 40 | 117,1 s | intro, A1, A2, B1, respiro, A3 |
| **Batuque do Farol** (`batuque-do-farol`) | samba-reggae | Lá maior | 98 | 52 | 127,3 s | intro, A1, A2, B1, breque, A3, B2, final |

Instrumentação: guitarra com tremolo e reverb de mola, guitarra dobrada, órgão, baixo e bateria (Arrebentação); skank, bolha de órgão, violão, eco de dub (Maré Mansa); arpejo, assobio, sinos (Sol na Varanda); teclas, violão, vibrafone e chiado de vinil (Areia Morna); surdos, caixa, percussão, metais e marimba (Batuque do Farol). Todas voltam para o compasso 4, pulando a introdução.

Reação ao jogo: nível e filtro por cena, canais de apoio recuam na onda, a música abafa junto com o mundo no tubo e debaixo d'água, e o retorno de manobra/combo usa o tom e o acorde da faixa que está tocando.

## 8. Medições

### 8.1 Saída real dos testes

Comando: `node tests/e2e/audio-all.cjs` (Chromium headless, 44,1 kHz). Saída da última execução da rodada 2, colada sem edição.

```
✔ a bancada carrega sem erro e expõe a API pública inteira (609.748204ms)
✔ destravar: sem gesto fica suspenso e mudo, sem erro; um toque em qualquer lugar põe para rodar (resume pendente) (2311.854206ms)
✔ destravar: sem gesto fica suspenso e mudo, sem erro; um toque em qualquer lugar põe para rodar (resume rejeita) (2403.544037ms)
✔ destravar pelo botão com toque (iPhone emulado): unlock() dentro do gesto → running (830.16479ms)
✔ interrupção do sistema (contexto suspenso por fora): o próximo gesto retoma, com som (5499.725843ms)
✔ eventos e estados absurdos não derrubam o motor nem sujam a saída (5631.376472ms)
✔ suspend() cala tudo na hora e para o contexto; resume() volta; motivos se acumulam; aba oculta também cala (8090.529488ms)
vigia (tempo real): no tubo -15.4 dBFS → quadros param -26.9 dBFS → depois de endRide() -28.2 dBFS
✔ o vigia solta tubo e borda quando o jogo para de mandar quadros; endRide() ignora estado atrasado (9491.954282ms)
✔ contrato usado pelo jogo: volumes, cenas, onda, interface e trilha (1959.416786ms)
✔ o detector de estalos acerta os 10 casos sintéticos (5 limpos, 5 com estalo) (553.902195ms)
✔ camadas contínuas: níveis, brilho e resposta ao estado (8968.00802ms)
✔ estéreo e porte da onda: o curl soa do lado certo da tela e onda grande pesa mais (2813.909256ms)
✔ transições sem estalo: tubo, aéreo, queda e troca de cenas (3020.836279ms)
✔ suspend(): silêncio digital total, sem estalo na saída nem na volta (1562.725978ms)
✔ por onda: endRide(), reinício no meio da queda e cena de resultado não deixam som preso (2768.837236ms)
✔ replay: o mundo soa, o retorno de manobra/combo fica mudo (421.58266ms)
✔ três volumes independentes: música, efeitos e ambiente (2311.927738ms)
✔ eventos: todos soam, nenhum estala ou estoura, e a intensidade segue os dados do evento (10070.035748ms)
✔ retorno musical afinado com a faixa que está tocando, subindo de grau a cada manobra (3104.454797ms)
✔ trilha: as cinco faixas inteiras — forma, energia por compasso, repetição, nível e agendador (77589.62764ms)
✔ a música reage à cena e ao tubo; e o pior caso de mixagem não estoura (8972.764613ms)
✔ alto-falante de celular: nenhuma pista crítica perde mais de 12 dB de nível percebido, e nenhuma some (20190.756256ms)
✔ alto-falante de celular: tubo e queda mudam o mundo sem depender do grave (e o grave continua lá para o fone) (3781.563214ms)
✔ eventos reais: numa onda de robô, toda manobra e todo combo do placar toca, sem empilhar (23350.675412ms)
✔ eventos reais: o mix completo da onda de robô não estoura nem estala, e a queda com combo aberto toca o combo perdido (18829.847033ms)
✔ pior caso do retorno: três manobras excelentes em 2 s (e em 0,3 s) mais o combo não empilham nem estouram (2356.552873ms)
✔ nenhum erro de página durante as medições (0.617415ms)
ℹ tests 27
ℹ suites 0
ℹ pass 27
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 227888.502593
```

### 8.2 Tabela impressa pelo teste de medição

Níveis em dBFS depois do limitador, com os três volumes em 100% salvo indicação. A segunda metade (a partir de "COM E SEM ALTO-FALANTE DE CELULAR") é da rodada 2 e está explicada na seção R2.

```
--- medições (dBFS depois do limitador; volumes em 100% salvo indicação) ---
oceano         rms  -26.52 pico  -11.26 centroide  1049 Hz
planeio        rms  -23.51 pico  -11.61 centroide  3007 Hz
planeio-lento  rms   -32.7 pico  -20.46 centroide  1802 Hz
borda          rms  -15.17 pico   -2.91 centroide  5799 Hz
borda-media    rms  -21.79 pico   -8.98 centroide  3709 Hz
derrapagem     rms  -20.65 pico   -7.23 centroide  2466 Hz
vento          rms  -25.59 pico  -12.79 centroide  1588 Hz
vento-lento    rms  -41.83 pico  -28.54 centroide   745 Hz
onda-longe     rms  -37.74 pico  -22.29 centroide   335 Hz
onda-perto     rms  -18.31 pico   -5.25 centroide   672 Hz
face           rms   -19.1 pico   -6.12 centroide  1945 Hz
tubo-raso      rms  -17.29 pico   -4.58 centroide   530 Hz
tubo           rms  -15.17 pico   -3.16 centroide   470 Hz
queda          rms  -15.59 pico   -3.41 centroide   436 Hz
ar             rms  -24.94 pico  -11.65 centroide  1339 Hz
estéreo        direita -7.93 dB · esquerda 7.93 dB · onda 0,6 m -20.32 · 3 m -16.85
suspend        antes -15.48 · silêncio -240 · depois -15.25 dBFS
endRide        tubo -15.01 → solto -25.39 (mar sozinho -25.39) · centroide 479 → 782 Hz
volumes        tudo -15.33 · só ambiente -18.8 · só efeitos -17.04 · soma das partes -14.82 dBFS
ev:takeoff                 rms  -29.47 pico   -6.25 centroide   449 Hz
ev:turn-fraca              rms  -40.77 pico   -15.1 centroide  3823 Hz
ev:turn-forte              rms  -29.18 pico   -6.62 centroide  4638 Hz
ev:launch                  rms   -39.6 pico  -10.72 centroide  3875 Hz
ev:land-limpo              rms  -26.46 pico   -2.49 centroide   530 Hz
ev:land-ruim               rms  -22.68 pico   -2.13 centroide   651 Hz
ev:tubeIn                  rms  -23.52 pico   -4.88 centroide   317 Hz
ev:tubeOut                 rms  -26.21 pico   -4.85 centroide  1015 Hz
ev:floaterIn               rms  -35.15 pico  -12.01 centroide  3353 Hz
ev:floaterOut              rms  -26.93 pico   -3.24 centroide   516 Hz
ev:wipeout                 rms  -21.03 pico   -2.25 centroide   248 Hz
ev:trick-comum             rms  -30.99 pico  -12.99 centroide   555 Hz
ev:trick-boa               rms  -26.24 pico    -7.5 centroide   636 Hz
ev:trick-excelente         rms  -19.47 pico   -3.19 centroide   777 Hz
ev:trick-cavada            rms  -34.83 pico  -20.11 centroide   468 Hz
ev:trick-repetida          rms  -32.77 pico  -17.33 centroide   555 Hz
ev:trick-suja              rms  -28.79 pico  -13.34 centroide   555 Hz
ev:cavada-e-manobra        rms  -24.01 pico   -8.03 centroide   624 Hz
ev:manobra-duplicada       rms  -24.33 pico    -7.5 centroide   636 Hz
ev:combo-2                 rms  -28.07 pico  -10.32 centroide  1073 Hz
ev:combo-5                 rms   -28.1 pico   -9.16 centroide  1393 Hz
ev:end                     rms  -28.18 pico   -9.89 centroide   999 Hz
ev:ui-tap                  rms  -36.54 pico  -10.08 centroide  1354 Hz
ev:ui-confirm              rms  -22.07 pico    -6.4 centroide   716 Hz
ev:ui-back                 rms  -24.63 pico   -9.23 centroide   703 Hz
ev:ui-record               rms  -20.16 pico   -2.96 centroide   923 Hz
ev:ui-countdown            rms  -24.75 pico   -9.31 centroide   555 Hz
ev:ui-countdown-ja         rms  -22.76 pico   -5.38 centroide   974 Hz
ev:pump                    rms  -37.18 pico  -15.91 centroide   924 Hz
ev:lip                     rms  -29.49 pico   -4.51 centroide  4547 Hz
ev:grab                    rms  -40.97 pico  -17.44 centroide   730 Hz
ev:land-perdido            rms  -51.18 pico  -24.61 centroide  2335 Hz
ev:floaterOut-sujo         rms  -24.03 pico   -2.77 centroide   525 Hz
ev:combo-fechado           rms  -20.32 pico   -2.68 centroide   774 Hz
ev:combo-fechado-simples   rms  -20.99 pico   -3.02 centroide   739 Hz
ev:combo-perdido           rms  -26.94 pico   -5.36 centroide   643 Hz
ev:ui-open                 rms  -25.86 pico  -11.12 centroide   848 Hz
ev:ui-error                rms  -30.06 pico   -4.99 centroide   541 Hz
ev:ui-level                rms  -21.06 pico   -3.38 centroide   726 Hz
ev:tres-em-2s              rms  -17.23 pico   -2.38 centroide  1073 Hz
ev:tres-em-rajada          rms  -20.76 pico   -2.38 centroide   947 Hz
tom arrebentacao           659.4 Hz (tônica 659.26)
tom mare-mansa             783.9 Hz (tônica 783.99)
tom sol-na-varanda         587.3 Hz (tônica 587.33)
tom areia-morna            523.1 Hz (tônica 523.25)
tom batuque-do-farol       879.8 Hz (tônica 880)
manobras em série          659.4 → 783.8 → 879.8 → 987.6 → 1174.7 Hz
faixa arrebentacao         rms  -15.35 pico  -1.75 · partes intro -17.38, A1 -16.22, A2 -15.97, B1 -14.8, A3 -16.04, ponte -14.1, quebra -13.53, B2 -14.8, A4 -15.86, final -15.42
                           compassos 68 (mín -22.1, máx -13.3) · volta -16.41 · bandas sub 37.2% grave 23.5% médio 18.5% agudo 16.7% ar 4.1% · vozes 35 · notas 3162, desvio do agendador 0 ms
faixa mare-mansa           rms  -15.14 pico  -1.57 · partes intro -17.81, A1 -16.43, A2 -15.07, B1 -14.57, A3 -14.78, dub -15.73, B2 -14.54, A4 -14.21, final -14.25
                           compassos 64 (mín -19.6, máx -13.2) · volta -16.7 · bandas sub 32.8% grave 37.6% médio 20% agudo 7.5% ar 2.1% · vozes 27 · notas 3023, desvio do agendador 0 ms
faixa sol-na-varanda       rms  -15.15 pico  -1.57 · partes intro -19.2, verso1 -17.22, pre1 -14.57, refrao1 -13.56, verso2 -16.07, pre2 -14.54, refrao2 -13.46, ponte -17.41, refrao3 -13.38, final -16.76
                           compassos 64 (mín -23.2, máx -12.8) · volta -17.25 · bandas sub 21.5% grave 16.3% médio 46.5% agudo 11.9% ar 3.8% · vozes 34 · notas 2679, desvio do agendador 0 ms
faixa areia-morna          rms  -14.96 pico   -1.7 · partes intro -20.94, A1 -15.15, A2 -14.66, B1 -13.47, respiro -17.17, A3 -14.35
                           compassos 40 (mín -24.1, máx -12.9) · volta -15.7 · bandas sub 36.1% grave 39.3% médio 17.9% agudo 5.8% ar 0.9% · vozes 20 · notas 1246, desvio do agendador 0 ms
faixa batuque-do-farol     rms  -15.25 pico   -1.6 · partes intro -17.92, A1 -15.95, A2 -14.58, B1 -14.71, breque -18.67, A3 -14.62, B2 -14.74, final -14.29
                           compassos 52 (mín -23.5, máx -14.1) · volta -15.86 · bandas sub 33.7% grave 30.8% médio 28.3% agudo 5% ar 2.2% · vozes 35 · notas 3920, desvio do agendador 0 ms
areia-morna: estalos em 40 s com chiado 86 · sem chiado 0
música por cena            menu -17.22 dBFS/1296 Hz · onda -21.28 dBFS/1260 Hz · tubo -20.8 dBFS/448 Hz · pausa -24.55 dBFS/569 Hz · resultado -14.14 dBFS/1239 Hz
mix-cheio                  rms -13.82 pico -1.57 dBFS · vozes de efeito 38 · música 16
demo-onda (volumes padrão) rms -17.31 pico -2.01 dBFS

COM E SEM ALTO-FALANTE DE CELULAR (nível percebido BS.1770; perda = fone − modelo; entre parênteses, corte em 700 Hz)
pista                        medida     fone  celular   perda  (700 Hz)   centroide fone → celular   no celular: médio/agudo
mar / ambiente (menu)        LKFS     -23.46   -28.63    5.17    (5.59)    1049 →  2264 Hz    54.4% / 39.8%
onda ao longe                LKFS     -36.25   -41.31    5.06    (8.19)     335 →   735 Hz    78% / 1.2%
onda perto                   LKFS     -15.89   -18.81    2.92    (3.85)     672 →  1676 Hz    59.9% / 30.9%
vento                        LKFS     -21.36   -21.52    0.16    (0.45)    1588 →  1666 Hz    76.5% / 22.0%
prancha planando (devagar)   LKFS      -28.2   -28.35    0.15    (0.39)    1802 →  1893 Hz    66.9% / 31.6%
prancha planando             LKFS     -17.97      -18    0.03    (0.09)    3007 →  3057 Hz    30.3% / 69.3%
borda cortando (média)       LKFS     -16.01   -16.05    0.04    (0.07)    3709 →  3752 Hz    21.1% / 78.7%
borda cortando (forte)       LKFS      -8.93    -9.07    0.14    (0.15)    5799 →  5811 Hz    3.8% / 96.1%
derrapagem                   LKFS     -15.48   -15.51    0.03    (0.09)    2466 →  2492 Hz    50.9% / 48.8%
face (tudo junto)            LKFS     -15.02   -16.33    1.31    (1.55)    1945 →  2692 Hz    41.9% / 55.3%
no ar                        LKFS      -21.3   -22.63    1.33    (1.68)    1339 →  1738 Hz    72.7% / 24.6%
tubo raso                    LKFS     -15.03   -18.14    3.11    (4.61)     530 →   906 Hz    88.7% / 1.4%
tubo: permanência            LKFS     -12.99   -16.45    3.46    (5.53)     470 →   831 Hz    85.3% / 1.8%
tubo: só a camada            LKFS     -15.18   -19.28     4.1    (6.52)     419 →   853 Hz    74.6% / 3.8%
queda / submerso             LKFS      -13.4   -18.02    4.62    (6.92)     436 →   943 Hz    67.5% / 10.1%
submerso: só a camada        LKFS     -14.34   -18.62    4.28    (6.22)     467 →  1024 Hz    64.6% / 12.7%
drop (takeoff)               M máx    -19.67   -23.56    3.89    (5.15)     449 →  1155 Hz    83.4% / 10.3%
bombada (pump)               M máx    -29.86   -30.71    0.85    (1.98)     924 →  1079 Hz    85.9% / 7.4%
curva forte (spray)          M máx    -15.84   -16.03    0.19    (0.22)    4638 →  4695 Hz    16.4% / 83.2%
batida no lábio              M máx    -19.52   -22.04    2.52    (2.53)    4547 →  8497 Hz    0.4% / 99.5%
decolagem (launch)           M máx    -27.12   -27.26    0.14    (0.38)    3875 →  4292 Hz    51.5% / 45.6%
grab                         M máx     -36.2   -36.29    0.09    (1.64)     730 →   736 Hz    99.6% / 0.2%
pouso limpo                  M máx    -17.32   -23.05    5.73    (6.41)     530 →  3734 Hz    47.2% / 51.5%
pouso ruim                   M máx    -14.08   -20.04    5.96    (6.36)     651 →  6007 Hz    30.4% / 68.1%
entrada no tubo              M máx    -14.31   -20.73    6.42    (6.56)     317 →  2280 Hz    40.7% / 56.8%
saída do tubo (cuspe)        M máx    -16.24   -21.18    4.94    (5.05)    1015 →  4477 Hz    37.6% / 61.5%
floater: entrada             M máx    -23.29   -24.63    1.34    (1.35)    3353 →  4547 Hz    14.3% / 85.6%
floater: saída               M máx    -18.03   -25.48    7.45    (7.52)     516 →  5480 Hz    24% / 75.3%
queda (impacto)              M máx    -12.87   -20.99    8.12    (8.36)     248 →  3068 Hz    43.8% / 52.7%
manobra: cavada (apoio)      M máx    -27.79   -30.95    3.16   (11.31)     468 →   501 Hz    4.4% / 0.1%
manobra comum                M máx    -21.19   -22.26    1.07    (8.56)     555 →   564 Hz    97.4% / 2.5%
manobra boa                  M máx    -16.41   -17.04    0.63    (5.62)     636 →   650 Hz    97.2% / 2.7%
manobra excelente            M máx    -10.67   -11.77     1.1    (2.34)     777 →   948 Hz    95% / 4.5%
manobra repetida (10 pts)    M máx    -25.53    -26.6    1.07    (8.56)     555 →   564 Hz    97.4% / 2.5%
combo fechado (1 manobra)    M máx    -12.08   -14.42    2.34    (2.98)     739 →  1119 Hz    93.5% / 5.5%
combo fechado x3             M máx    -10.78   -12.66    1.88    (2.61)     774 →  1033 Hz    94.2% / 5.2%
combo perdido                M máx    -21.14   -22.21    1.07    (3.77)     643 →   735 Hz    95.2% / 1.1%
fim de onda                  M máx    -18.48   -18.53    0.05    (0.69)     999 →  1005 Hz    96.9% / 3.0%
interface: toque             M máx    -30.42   -30.42       0    (0.04)    1354 →  1353 Hz    89.6% / 10.4%
interface: abrir             M máx    -19.13   -19.18    0.05    (1.38)     848 →   849 Hz    97.4% / 2.7%
interface: voltar            M máx    -17.31   -17.78    0.47    (3.25)     703 →   725 Hz    97.1% / 2.6%
interface: confirmar         M máx    -14.77   -15.27     0.5    (3.44)     716 →   737 Hz    97.4% / 2.5%
interface: erro              M máx    -24.34   -26.83    2.49    (5.57)     541 →   716 Hz    95.5% / 0.2%
interface: nível             M máx    -12.62   -13.83    1.21    (2.43)     726 →   927 Hz    95% / 4.4%
interface: recorde           M máx    -11.08   -12.53    1.45    (1.86)     923 →  1173 Hz    92.9% / 6.6%
interface: contagem          M máx     -17.5   -18.58    1.08    (8.57)     555 →   564 Hz    97.4% / 2.5%
interface: já!               M máx    -13.54   -13.89    0.35    (1.66)     974 →  1012 Hz    93.8% / 6.1%
pior caso: queda (impacto) 8.12 dB
tubo no celular   -16.45 LKFS · centroide 831 Hz · médio 85.3% · acima de 2 kHz 1.8% · eco 0.1569 / -0.1461 · no fone: grave 61.8%
queda no celular  -18.02 LKFS · centroide 943 Hz · 1–3 kHz 23.4% · eco 0.0125 · no fone: grave 76.1%
face no celular   -16.33 LKFS · centroide 2692 Hz · acima de 2 kHz 55.3% · eco -0.0122 / -0.0123 · no fone: grave 30.8%
demo-onda (mix completo)  -13.94 → -15.73 LKFS · perda 1.79 dB

EVENTOS REAIS (onda de robô "variado", pico "cheia", semente 5 — 67.91 s, 15110 pts, fim: closed)
eventos da simulação       takeoff 1 · pump 26 · turn 46 · turnEnd 45 · trick 39 · combo 6 · warn 3 · launch 3 · land 3 · end 1
retorno tocado             manobras 24/24 · cavadas 15/15 · combos 6/6
nível do retorno           manobras ≥ 400 pts -18.5 dBFS · < 100 pts -27.8 dBFS · combos -16.1 dBFS
pilha?                     máx. momentâneo na onda -10.33 LKFS (isolado: -10.67) · pico -2.39 dBFS · vozes 11
janela mais cheia (2 s)    3 eventos trick [cavada, rasgada, cutback] aos 15.2 s · pico -7.75 dBFS · vozes 3
a 15 quadros/s (variado/cheia) manobras 24/24 · cavadas 15/15 · combos 6/6 · 15110 pts · máx. momentâneo -10.38 LKFS · pico -2.39 dBFS
a 15 quadros/s (excelente/parede) manobras 19/19 · cavadas 15/15 · combos 2/2 · 30465 pts · máx. momentâneo -9.76 LKFS · pico -2.65 dBFS
mix completo (padrão)      rms -17.01 pico -2.27 dBFS · estalos 0 · vozes de efeito 15 · música 35 · no celular -13.43 LKFS (perda 0.91 dB)
queda com combo aberto     onda "cavada": 4 manobras (tubos e floater), queda aos 19.4 s · combo perdido 5730 pts → -27.17 dBFS · mix completo: pico -1.63 dBFS, estalos 0, vozes 22
três em 2 s + combo        máx. momentâneo -9.99 LKFS (isolado -10.67) · pico -2.38 dBFS · vozes 15 · no celular -10.57
três em 0,3 s + combo      máx. momentâneo -10.44 LKFS (isolado -10.67) · pico -2.38 dBFS · vozes 11 · no celular -11.7
```

### 8.3 Leitura dos números

- **Tubo e queda continuam claramente mais fechados que a face aberta:** centroide 470 Hz (tubo fundo) e 436 Hz (queda) contra 1945 Hz (face). Na rodada 1 eram 312 e 252 Hz; subiram de propósito, para existirem num alto-falante pequeno (seção R2.4), e o corpo grave foi mantido.
- **A borda em curva forte é mais aguda que o planeio:** 5799 Hz contra 3007 Hz, e 8 dB mais forte.
- **Ar:** o nível cai de −19,1 (face) para −24,9 dBFS e a água some.
- **`suspend()`:** zero digital (−240 dBFS é o piso da medição), sem estalo na saída nem na volta.
- **Sem som preso:** depois de `endRide()` no meio do tubo, o nível e o timbre voltam aos do mar sozinho (−25,39 dBFS e 782 Hz nos dois casos). Em tempo real: −15,4 no tubo → −26,9 quando os quadros param → −28,2 depois de `endRide()`.
- **Estéreo:** ±7,93 dB entre canais, espelhado conforme o lado.
- **Volumes:** só ambiente e só efeitos somam o mesmo que tudo junto (−14,82 contra −15,33, diferença do compressor); tudo em zero dá silêncio digital.
- **Afinação do retorno:** a tônica medida bate com a de cada faixa (erro ≤ 0,2 Hz) e a série de manobras sobe pela pentatônica.
- **Alto-falante de celular e eventos reais:** seção R2.
- **Faixas:** nenhum compasso mudo (mínimo −24,1 dBFS), partes com níveis diferentes, volta do laço sem buraco, todas as notas da partitura agendadas com desvio de 0 ms na renderização offline.
- **Pior caso de mixagem** (tudo a 100%, com todos os eventos disparados): pico −1,57 dBFS, encostado no teto do ceifador (−1,6 dBFS). Com os volumes padrão, a onda encenada dá −17,3 dBFS RMS e pico −2,0.
- **Quanto o ceifador altera o sinal** (medido à parte, comparando com o ceifador desligado): −45 a −57 dB em relação ao sinal; no máximo 0,7% das amostras passam do joelho mesmo com a música em 100%.
- **Detector de estalos:** validado em 10 casos sintéticos antes de ser usado. Em "Areia Morna" ele dispara de propósito: é o canal de chiado de vinil (86 estalos em 40 s com o chiado, 0 sem).
- **Nenhum `NaN`** em nenhuma medição.

### 8.4 Amostras WAV

Em `docs/relatorios/audio-amostras/` (44,1 kHz, 16 bits, estéreo, saída real do motor renderizada offline):

- `faixa-arrebentacao.wav`, `faixa-mare-mansa.wav`, `faixa-sol-na-varanda.wav`, `faixa-areia-morna.wav`, `faixa-batuque-do-farol.wav` — 20 s cada, a partir da primeira parte depois da introdução.
- `camada-oceano.wav` (12 s), `camada-face-aberta.wav`, `camada-borda-curva-forte.wav`, `camada-tubo-fundo.wav`, `camada-queda-submerso.wav` (10 s cada).
- `transicao-face-tubo-saida.wav`, `transicao-face-aereo-pouso.wav`, `transicao-face-queda-superficie.wav`.
- `eventos-em-fila.wav` (19,5 s: os eventos da simulação, um por segundo) e `interface-audio-ui.wav`.
- `onda-inteira-volumes-padrao.wav` (20 s: drop, curvas, tubo, cuspe, aéreo, pouso e queda, com música nos volumes padrão).

**Novas na rodada 2** (14 s cada, 2,4 MB): a mesma passagem, sem música e nos volumes padrão, com face, entrada no tubo, 4 s de tubo, cuspe com o retorno de uma manobra de tubo, face, queda com combo perdido e 3,5 s debaixo d'água.

- `rodada2-tubo-queda-fone.wav` — a saída do motor como ela é.
- `rodada2-tubo-queda-modelo-celular.wav` — a mesma renderização passada pelo modelo de alto-falante (mono, sem nada abaixo de ~450 Hz). Serve para ouvir **em fone** o que o modelo deixa passar. Não é gravação de aparelho. Trecho a trecho, pelo modelo: face −15,83 LKFS, tubo −17,83, saída −12,94, impacto −17,87, submerso −19,40.

**Os WAVs da rodada 1 não foram regenerados** (pedido da direção). Continuam valendo as cinco faixas, `camada-oceano.wav` e `camada-borda-curva-forte.wav`. Ficaram **desatualizados**, porque o som mudou nesta rodada: `camada-tubo-fundo.wav`, `camada-queda-submerso.wav`, as três `transicao-*.wav`, `eventos-em-fila.wav`, `interface-audio-ui.wav` (o erro), `onda-inteira-volumes-padrao.wav` e, de leve, `camada-face-aberta.wav` (o estrondo da onda ganhou médios).

Para regenerar tudo: `node tests/e2e/audio-amostras.cjs`. Só as duas novas: `node tests/e2e/audio-amostras.cjs --rodada2`.

## 9. O que um humano deve ouvir e ajustar

Comece pelos WAVs e depois pela bancada (`dev/audio.html`), que tem controle de estado, botões de evento e `audio.debug.trim(nome, v)` para cada camada. Desde a rodada 2 a bancada tem a caixa **"ouvir pelo modelo de alto-falante de celular"**, que põe o mesmo filtro das medições na saída do motor: dá para comparar com e sem, em fone, qualquer camada, evento ou faixa. Depois disso, o teste que nada substitui: o jogo num telefone, sem fone.

1. **As cinco faixas são agradáveis?** Melodia, groove e timbres foram compostos e conferidos só por estrutura e energia. Os instrumentos são sintéticos e simples (cordas dedilhadas, aditivos, bateria de ruído); espere som de sintetizador, não de banda gravada. Se uma faixa incomodar, o mais barato é tirá-la de `music.pick`.
2. **A borda cortando a água convence?** É a camada contínua mais forte (−15,2 dBFS, centroide 5,8 kHz). Pode soar áspera ou sibilante em alto-falante de celular.
3. **Tubo e queda no alto-falante do celular.** Foram redesenhados na rodada 2 para não dependerem do grave (seção R2.4) e passam no modelo. O que falta é ouvido: o tubo soa como "dentro da onda" (abafado, roncando, com eco) ou como rádio mal sintonizado? A ressonância em ~900 Hz do tubo fundo apita? As bolhas da queda soam como água ou como bipes? Ouça `rodada2-tubo-queda-fone.wav` e `rodada2-tubo-queda-modelo-celular.wav`, e depois o jogo num telefone.
4. **O ar dá a sensação de silêncio?** A queda medida é de 6 dB; talvez precise de mais contraste.
5. **Equilíbrio música × mundo** nos volumes padrão (tabela `CENAS` em `engine.js`; na onda a música fica a 60%).
6. **Retorno de manobra e combo:** os mais fortes chegam a −19,4 dBFS RMS, com picos de até −2,4. Numa onda real de robô são 24 manobras e 6 combos em 68 s; o arpejo de "excelente" sai em cerca de 11% das manobras. Podem cansar. A nota de apoio da cavada (antes de cerca de 60% das manobras nessa onda) e o combo perdido 0,3 s depois da queda são escolhas que só o ouvido valida. As manobras repetidas, que o placar paga com 10 a 90 pontos, soam 4 a 6 dB abaixo de uma manobra comum e ficam 10 a 12 dB abaixo do nível médio do mix: o jogador pode ter a impressão de que "essa não fez som".
7. **Toque de interface** (−36,5 dBFS RMS): pode estar baixo demais ou certo; depende do aparelho.
8. **Emendas dos laços** das faixas e o chiado de vinil de "Areia Morna" (pode parecer defeito).
9. **Graves da música:** 21% a 37% da energia abaixo de 120 Hz; no celular isso não se ouve e ainda ocupa o limitador.

## 10. Custo estimado

Medido neste contêiner (Xeon 2,3 GHz, Chromium headless). **Não é medição em celular.**

- `audio.frame()`: 9 a 13 µs por chamada. `onEvent` repetido: cerca de 1 µs.
- Primeiro `unlock()`: 84 a 120 ms na thread principal (monta o grafo, sintetiza os ruídos e começa a faixa). É um engasgo único no primeiro toque; num celular pode ser algumas vezes maior. Eram 180 a 240 ms antes de eu adiar a síntese das bolhas da queda para 350 ms depois do toque e reduzir o pré-render inicial da faixa.
- `music.play()`: 11 a 16 ms síncronos (75 ms na primeiríssima vez); o resto dos timbres é pré-renderizado em fatias, pronto em 0,3 a 0,6 s.
- Processamento de áudio: renderização offline do pior caso em 13,5% do tempo real, incluindo montar o grafo e medir.
- Memória de buffers: ruídos 5,8 MB, mais 9,8 a 13,4 MB da faixa em uso (o banco é trocado quando a faixa muda).
- Rodada 2: o grafo ganhou uma fonte de ruído, quatro filtros, dois atrasos e dois osciladores lentos (tubo e submerso), ligados uma vez e reutilizados. `audio.frame()` não mudou de custo. A síntese das bolhas novas leva 22 a 40 ms em Node neste contêiner e continua adiada para 350 ms depois do primeiro toque. Renderização offline da onda de robô completa (71 s, com música): 9 a 10 s, cerca de 13% do tempo real. Nada disso foi medido em celular.

## 11. Limitações conhecidas

- Tudo o que está na seção 0.
- Trocar de faixa no meio da reprodução pode exigir renderizar na hora uma nota que ainda não estava pronta (0 a 4 ocorrências por troca nos testes): alguns milissegundos na thread principal.
- Neste ambiente o jogo roda a cerca de 18 quadros por segundo (renderização por software). O áudio suaviza por tempo, mas a resposta ao estado não foi avaliada a 60 quadros por segundo dentro do jogo.
- O limitador é um compressor nativo mais um ceifador suave, não um limitador com antecipação. Com tudo em 100% os picos encostam no teto.
- Os WAVs ocupam 42 MB dentro de `docs/`, e nove dos dezesseis da rodada 1 estão desatualizados, um deles só de leve (seção 8.4).
- O "alto-falante de celular" é um modelo (seção R2.2). As incertezas da rodada 2 estão na seção R2.6.

## 12. Ocorrências durante o trabalho

- O servidor de desenvolvimento da bancada (porta 5184) foi encerrado uma vez pelo limite de tempo de tarefas em segundo plano, no meio de uma rodada de testes. Reiniciei e os testes passaram a fechar o navegador quando a página não abre.
- Os testes acharam problemas reais, já corrigidos: 288 vozes de efeito simultâneas sob abuso (agora teto de 38), uma corrida entre `suspend()` e `resume()` muito próximos, música dominada por subgrave, e um teste meu instável por medir ruído grave numa janela de 186 ms (passou a usar média de várias janelas).
- Rodada 2: durante parte do trabalho o build completo do projeto (`node tools/build.mjs`) falhou com `Could not resolve "./scenery/praias.js"` em `src/render/scenery.js`, arquivo de outra área que estava sendo editado. Um encadeamento meu de comandos escondeu a falha e a bancada serviu um pacote velho por uma medição, que descartei. `tests/e2e/audio-_lib.cjs` passou a detectar a falha e, nesse caso, empacotar só a bancada de áudio com o esbuild e avisar. O build completo voltou a funcionar antes do fim da rodada e é o que os resultados colados aqui usaram.
- Rodada 2: os testes novos acharam dois defeitos meus antes de fechar: uma onda quadrada no som de erro, que o detector de estalos acusou (trocada por três parciais sem quinas), e a segunda manobra engolida quando cavada e manobra chegam no mesmo quadro.
