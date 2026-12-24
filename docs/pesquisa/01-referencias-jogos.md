# Pesquisa 01 — Jogos de referência (MARÉ ALTA)

Data da pesquisa: 23/12/2026 (UTC). Escopo: só pesquisa. Nenhum código de jogo foi escrito.

## 0. Como ler este documento (método e limites)

**O que foi feito.** Cerca de 75 buscas na web (inglês e português, modos padrão e estendido) sobre os seis jogos de referência e sobre oito jogos complementares.

**Limite importante de método.** A leitura direta de páginas (WebFetch) falhou para todos os hosts tentados neste ambiente: `secondreef.surf`, `siliconsnark.com`, `gamefaqs.gamespot.com`, `theinertia.com`, `neoseeker.com` e `en.wikipedia.org` (erro de rede: host fora da lista permitida da sessão). Portanto:

- Tudo o que está marcado como verificado veio de **resumos e trechos devolvidos pela ferramenta de busca**, não da leitura integral dos artigos. As frases entre aspas são como apareceram nesses trechos; podem estar levemente parafraseadas pela ferramenta.
- **Nenhum jogo foi jogado e nenhum vídeo de gameplay foi assistido.** Não há aqui nenhuma observação de "sensação" em primeira mão.
- Para Second Reef, que é a referência principal, isso é uma lacuna séria: o site oficial não pôde ser aberto. Para destravar, `secondreef.surf` precisa ser liberado nas configurações de rede da sessão.
- **Atribuição aproximada em alguns casos.** A ferramenta de busca às vezes resume vários resultados sem dizer de qual URL veio cada frase ("um guia diz", "uma review diz"). Nesses casos o código aponta para a URL mais provável dentro do conjunto devolvido, e a seção 7 marca essas entradas como "atribuição provável" ou "conjunto". O fato foi visto; a URL exata pode ser outra do mesmo conjunto.

**Marcação usada.**

| Marca | Significado |
|---|---|
| `[XX1]` | Achado vindo de resultado de busca realmente visto. O código aponta para a URL na seção 7. |
| `[memória — não verificado nesta pesquisa]` | Conhecimento de treinamento, não confirmado por nenhuma busca desta sessão. Tratar como hipótese. |
| `[inferência]` | Conclusão de design minha, derivada dos achados. Não é fato sobre o jogo. |

---

## 1. Fichas por jogo

### 1.1 Second Reef (navegador, primeira pessoa)

Só existem duas fontes: a página oficial (apenas o trecho indexado pela busca) e um único artigo de imprensa publicado no dia do lançamento. Tudo abaixo depende delas.

| Pergunta | Achado |
|---|---|
| O que é | Jogo de surfe gratuito em primeira pessoa, roda no navegador, "14 waves, free, no download", sem cadastro. Picos citados: Teahupoʻo, Uluwatu, Pipeline, Nazaré. Tem "spoken lessons" (lições faladas) e replays que podem ser salvos como vídeo. Menu no Esc. Autor listado: Dominik Sobe. [SR1] |
| Tecnologia | JavaScript puro, Three.js e WebGL 2, sem engine de jogo. Segundo o autor, a simulação calcula as forças sobre o surfista 120 vezes por segundo. [SR2] |
| Origem | O artigo relata que o autor diz ter construído o jogo com Claude Opus 5.6 em cerca de 20 prompts (demo de lançamento de 23 de dezembro). O próprio artigo observa que esse número não diz quanto de edição manual e teste houve. [SR2] |
| Entrada na onda | Teclado: virar para a praia, angular a prancha levemente na direção da linha, dar dois toques e segurar a seta para cima para remar forte; Espaço para ficar em pé quando a onda levanta. Ficar em pé cedo demais: a onda passa. Tarde demais: o jogador vai por cima do bico. [SR2] |
| Direção durante a onda | **Não verificado.** Nenhuma fonte descreve como se inclina ou se vira a prancha depois de em pé. |
| Velocidade | Depende da posição na onda: ir longe demais à frente da espuma leva a uma parte mais plana e fraca; o cutback devolve o surfista à parte íngreme, onde se ganha velocidade de novo. [SR2] |
| Tubos | A página oficial promete "get barreled". Mecânica de entrada, permanência e saída **não verificada**. [SR1] |
| Aéreos | **Não verificado.** Nenhuma menção encontrada. |
| Câmera | Primeira pessoa. Segurar Shift faz o surfista olhar por cima do ombro para o swell que vem atrás. [SR2] |
| Toque | **Não verificado.** Nenhuma fonte confirma suporte a toque ou celular. |
| Pontuação | **Não verificado.** |
| Satisfação imediata | Replays editáveis e exportáveis como vídeo; lições faladas. [SR1][SR2] |
| Reclamações | Nenhuma encontrada. O jogo é novo demais para haver reviews independentes. |

**Leitura crítica.** [inferência] O que se consegue confirmar de Second Reef é uma tese de simulação: a velocidade vem da onda e da linha escolhida, o take-off tem janela de timing com duas falhas distintas, e há um loop de 120 Hz. É a referência de "sentir que está surfando", não de pontuação ou combos. Ele foi descrito apenas com teclado; não há evidência de que resolva o problema de toque que o MARÉ ALTA precisa resolver.

---

### 1.2 True Surf (iOS/Android, True Axis, jogo oficial da WSL)

| Pergunta | Achado |
|---|---|
| Direção | Física baseada em toque: "realistic touch based physics enable complete control of your surfer in real time"; dá para surfar com um dedo, o polegar ou dois dedos. [TS8] Um review descreve um "stick" invisível que acompanha os movimentos do surfista. [TS7] O jogador "carve up and down the wave face" com toques. [TS6] Guias dizem que arrastar para cima ou para baixo controla o surfista e que deslizar para cima e para baixo gira a prancha; um deles afirma que bottom turns desaceleram e top turns aceleram. Confiança baixa: três frases de guias diferentes, sem atribuição individual. [TS10] |
| Entrada na onda | O jogador escolhe a onda e o ponto de take-off tocando no local na tela. [TS2] Depois toca numa barra no momento certo para o surfista ficar em pé. [TS7] Dá para mover a câmera ao longo do lineup para escolher o pico; recomenda-se pegar a onda de trás, não a mais próxima, para ter mais tempo de surfe. [TS3][TS4] |
| Velocidade | Pump: deslizar o polegar para cima e para baixo (polegar esquerdo ou direito, conforme a direção da onda). [TS1] O Stab chama esse gesto de "awkward pumping motion". [TS2] |
| Curvas | A descrição oficial fala em "massive turns in the pocket". [TS1] Uma queixa de usuário mostra o custo da física: "a bottom turn makes me stall, going too slow makes the surfer sit down, and a full cutback sends the surfer flying". [TS9] Não achei descrição do gesto que diferencia curva suave de snap. |
| Tubos | Stall com o outro polegar. [TS1] Dica da Surfline: mover o dedo para trás (direção oposta à da onda) para dar stall e, lá dentro, fazer movimentos minúsculos para cima e para baixo para dar pump; "tiny, subtle adjustments are the key". [TS3] Tubos são "your best bet" em pontuação, mas às vezes a onda não tem tamanho. [TS3] |
| Aéreos | Considerados difíceis: exigem a velocidade certa e acertar o lip na seção certa. [TS10] Tática recomendada: esperar a onda começar a quebrar (bolhas brancas), subir ao topo mantendo linha horizontal em vez de vertical, e no ar apontar de volta para baixo para ficar na onda. [TS5] Um 360 incompleto recebe crédito parcial (90, 180, 270). [TS5] Queixa: o surfista tende a "afundar por trás" perto do lip. [TS10] |
| Câmera | Muda sozinha para primeira pessoa dentro do tubo. [TS8] A câmera padrão fora do tubo **não foi verificada**. |
| Toque | Um ou dois dedos, sem botões virtuais descritos. Elogio: "the controls require actual finesse; you can't just mash buttons". [TS6] Crítica: "mostly bad but not IMPOSSIBLE"; "confusing controls" aparece entre as queixas comuns. [TS9][TS11] |
| Satisfação imediata | Escolher a onda vendo a série chegar; condições reais dos picos via Surfline; 21 picos. [TS1][TS3][TS12] |
| Pontuação | Nota de juízes: depende principalmente do comprimento e da suavidade da onda surfada; manobras são o fecho. [TS5] Há também XP chamado Shaka, ganho com aéreos e por surfar bem no topo da onda. [TS4][TS5] |
| Reclamações | Progressão lenta ("leveling up is extremely slow"), pranchas caras, preços "greedy", bugs (surfista lançado "30ft into the air out of nowhere"), jogo repetitivo, controles confusos. [TS9][TS11][TS13] Os maiores pontuadores fazem ondas quase idênticas, com um glitch no fim da onda. [TS14] Monetização: compras internas (pacotes de "clams") e duas assinaturas mensais, Frequent Flyer (viagens ilimitadas) e Perfect Storm (melhora as condições por 5 minutos). [TS8][TS13] Nota na Google Play por volta de 3,9 com cerca de 26 mil avaliações. [TS9] |
| Filosofia declarada | Luke Ryan (True Axis): se a física for baseada em modelos realistas o bastante, a diversão do surfe real se transfere naturalmente; ele queria uma onda que mudasse de forma, de deslizante a tubular, enquanto corre. [TS15] |

**Leitura crítica.** [inferência] True Surf prova que surfe por toque direto, sem botões, funciona e tem teto de habilidade alto. Prova também o custo: a física "honesta" sem assistência produz estol no bottom turn, queda no cutback e pump desajeitado, e isso vira a principal barreira. A nota de juízes baseada em comprimento e suavidade recompensa surfar bem, mas deixou brecha para ondas idênticas e glitch.

---

### 1.3 Kelly Slater's Pro Surfer (PS2/Xbox/GC/PC, 2002, Treyarch/Activision)

| Pergunta | Achado |
|---|---|
| Direção | Analógico/d-pad, com botões de face para manobras. A GameSpot descreve o jogo como o estilo Tony Hawk adaptado ao surfe: mecânica "unoriginal but smooth and responsive", a experiência de surfe mais profunda em console na época. [KS1] |
| Velocidade | Guia do PS2: "carve your way up and down the wave to get some speed", depois lançar. [KS5] Na versão GBA há botão de agachar que também dá pump. [KS8] |
| Curvas e manobras de face | Três botões fazem snaps, stalls e slides na face. [KS1] O conjunto de manobras depende da posição do direcional. [KS6] |
| Tubos | Segurar para baixo no d-pad faz o surfista deslizar para dentro do tubo; aparece um medidor vertical de equilíbrio, mantido no centro com esquerda/direita. [KS1][KS6] Os pontos-base sobem a cada segundo dentro do tubo; basta sair antes de cair para garantir pontos. [KS6][KS2] Há manobras de tubo (arrastar a mão no teto, deitar na prancha). [KS6] Segurar a borda ("grab rail") melhora o equilíbrio. [KS6] GameSpot: algumas das ações mais tensas do jogo acontecem no tubo. [KS1] |
| Aéreos | Um botão salta; no ar, um botão faz flips e outro faz grabs, combinados com direções. [KS6][KS7] Para altura é preciso velocidade e acertar o lip em ângulo, na área logo antes do tubo quebrando; pular da parte ainda não quebrada não dá altura. [KS9] Sair do tubo com velocidade e bater no lip gera aéreos grandes; girar enquanto segura um grab acelera o giro. [KS10] |
| Pouso | Há pousos "perfeitos" e "sloppy". Um pouso sloppy quebra o encadeamento. A diferença entre os dois "can feel microscopic", o que frustra. [KS4] A direção exata do direcional decide entre um bônus de 5000 pontos e um wipeout. [KS2] |
| Câmera | Atrás do surfista. Crítica da GameSpot: fica mais perto do que deveria e às vezes dificulta saber a posição na onda; uma câmera traseira alternativa resolve a maior parte. [KS1] |
| Toque | Não se aplica (console). |
| Satisfação imediata | Medidor de special: enche com manobras, passa de verde a amarelo e libera manobras avançadas (Superman, Darkslide). [KS2][KS3] Enquanto pisca, as manobras se encadeiam e contam como multiplicador; os pontos encadeados só são creditados quando o medidor acaba ou quando o jogador "cash in" (R3 no PS2). Manobras maiores mantêm o medidor cheio por mais tempo. [KS3][KS5] A imprensa comparou o medidor ao "revert" do Tony Hawk. [KS3] |
| Pontuação | Arcade, com combos e multiplicador. Mais variedade, maior o multiplicador. [KS6] "A wipeout at any time loses all points built up." [KS3] |
| Reclamações | Precisão exigida do analógico frustra. [KS2] Menos versátil e acessível que os jogos de esporte de ação em terra. [KS1] Menos expansivo porque o jogador precisa ficar na onda para manobrar. [KS4] |
| Recepção | Metacritic entre 77 e 82 conforme a plataforma. [KS11] Ainda citado como provavelmente o melhor jogo de surfe já feito. [KS12] |

**Leitura crítica.** [inferência] KSPS é a melhor referência de estrutura de pontuação para surfe: combo não creditado, medidor que sustenta a corrente, variedade premiada, tudo perdido na queda. O tubo como minijogo de equilíbrio com pontos por segundo é um modelo testado. Os dois defeitos documentados são diretamente evitáveis: janela de pouso ilegível e câmera perto demais.

---

### 1.4 Surf World Series (PS4/Xbox One/PC, 2017, Climax Studios)

| Pergunta | Achado |
|---|---|
| Posicionamento | "Pick up and play arcade surfing game" (produtor Jamie Fisher); a imprensa comparou a um OlliOlli do mar. [SW9] |
| Direção | O analógico controla a direção da prancha; gatilhos e botões de face fazem as manobras. [SW3] O surfista fica de frente para a câmera, e isso exige adaptação. [SW7, conjunto] |
| Entrada na onda | Remar segurando um botão; soltar faz o surfista ficar em pé. [SW8] |
| Velocidade | Não encontrei descrição de mecânica de pump ou geração de velocidade. |
| Curvas | Corte: segurar R2 e dar um toque para baixo no analógico esquerdo, "harder to accomplish than the commands suggest". [SW1] |
| Tubos e crista | Segurar L2 e soltar no momento certo para completar o tubo ou o floater. [SW1] |
| Aéreos | As manobras precisam ser "pré-carregadas": digita-se a sequência de botões antes de sair da onda. Manobras maiores pedem ao menos três botões. [SW1][SW2] Depois abre-se uma janela de tempo para executar e ganhar bônus de multiplicador. [SW2] |
| Pouso | Pouso perfeito: apertar L1 ou R1 no momento certo. [SW1] |
| Câmera | Surfista de frente para a câmera. Queixas de que o acompanhamento "feels wrong". [SW7, conjunto][SW8] |
| Toque | Não se aplica. |
| Pontuação | Arcade. Pontos por manobras aéreas, por andar na crista e por tubo. Encadear manobras sem repetir dá bônus; repetir manobra reduz o valor. [SW2] Uma barra de progresso enche com manobras pousadas e libera novos aéreos. [SW2] |
| Elogios | Cada onda parece diferente da anterior. [SW3] Controles bons depois de aprendidos. [SW7] |
| Reclamações | Controles "awkward", "counter intuitive", "fiddly", menos fluidos que SSX. [SW4][SW5][SW6] Tudo o que o jogo tem aparece em uma ou duas horas; repetitivo. [SW3][SW5] "It's all Air based and even then theres very little concern for balance and timing"; "everytime I go up the wave I end up doing an aeral". [SW10] O ciclo de cair e recomeçar é longo demais. [SW8] Arcade demais para quem queria simulação. [SW11] |
| Recepção | Metascore entre 59 e 65 conforme a plataforma. [SW7] Steam: 69% positivas de 53 avaliações. [SW12] |

**Leitura crítica.** [inferência] SWS é o contraexemplo útil. Separou o surfe das manobras: digitar uma sequência e depois apertar um botão no tempo certo é um QTE colado em cima de uma onda. O resultado foi um jogo fácil de entender e vazio depois de duas horas, onde subir a onda já vira aéreo. O que funcionou foi a variedade entre ondas e a regra de repetição valer menos.

---

### 1.5 Tony Hawk's Pro Skater (série) — só o que interessa

| Tema | Achado |
|---|---|
| Fórmula do combo | Pontuação do combo = pontos-base × multiplicador; cada manobra adicionada antes de tocar o chão aumenta o multiplicador. [TH3][TH4] Manobras somam 1 ao multiplicador, rotações somam meio. [TH1] Gaps do cenário contam como manobra. [TH3] |
| Risco | Se o skatista cai, a pontuação do combo é perdida por completo. [TH2] "It's so, so easy to blow a huge combo." [TH9] |
| Anti-repetição | Usar a mesma manobra repetidamente no combo faz o valor dela cair. [TH3][TH4] A desvalorização acontece mesmo quando a tentativa termina em queda. [TH1] |
| Special meter | Enche ao pousar manobras, mais rápido quanto maior a pontuação; esvazia com o tempo; zera na queda. Cheio, libera as manobras especiais. [TH1][TH2][TH8] |
| Manual (cola no plano) | Introduzido no Pro Skater 2; deixa o combo continuar em superfícies planas. [TH7] |
| Revert (cola na rampa) | Introduzido no Pro Skater 3; ao pousar numa rampa, um toque liga o combo de vert a um manual. Antes, o combo terminava no pouso. Permite combos muito mais longos. [TH5][TH6] |
| Equilíbrio | Manuals e grinds têm medidores de equilíbrio separados. O equilíbrio fica mais difícil quanto mais se insiste no mesmo corrimão ou quanto mais tempo se segura. [TH6][TH8][TH10] |
| Fluidez | O jogo é construído em torno de momentum; o level design recompensa a repetição. [TH11] |
| Alerta | Existe a crítica de que o manual estragou o sistema de pontuação: linhas repetíveis com revert e manual levaram a combos de bilhões de pontos. [TH7] |
| Sessões cronometradas | A série usa sessões com tempo limitado e objetivos. [TH11] A duração de dois minutos é `[memória — não verificado nesta pesquisa]`. |
| Pouso torto causa queda | `[memória — não verificado nesta pesquisa]` |

**Leitura crítica.** [inferência] O que torna o combo de THPS viciante é uma aposta crescente: o jogador decide a cada segundo se encerra e garante ou continua e arrisca tudo. A "cola" (manual, revert) existe para que a decisão de continuar esteja sempre disponível. O alerta da crítica ao manual vale para o surfe: a cola não pode ser infinita nem gratuita.

---

### 1.6 Alto's Odyssey (iOS/Android, Team Alto/Snowman) — só o que interessa

| Tema | Achado |
|---|---|
| Um toque | Tocar pula; manter o toque gira o backflip. É o "elegant one-touch trick system" da série. [AL1][AL3][AL6] |
| Camadas sobre um input | O wallride foi adicionado sem novo botão. [AL3] Um gancho foi prototipado e cortado porque complicava o toque único. [AL4][AL8] |
| Manobra alimenta velocidade | Pousar uma manobra dá impulso de velocidade e um escudo; encadear dá impulsos maiores. [AL1][AL2] O cachecol cresce com manobras em sequência; cachecol mais longo, mais velocidade. [AL5] |
| Combo | Multiplicadores passam de 20x encadeando balões e backflips. [AL5][AL7] |
| Pouso | É preciso pousar o flip com segurança para não cair. [AL1] Pedras são mais tolerantes: quicar nelas não exige preparar o pouso, desde que a prancha aponte para o chão, e não encerra a corrente. [AL3] Personagens diferem em velocidade de rotação e facilidade de pouso. [AL1][AL3] |
| Fluxo e calma | Princípios centrais: relaxamento e calma. O Zen Mode nasceu de jogadores que usavam o jogo para relaxar; nele, cair não encerra a sessão. [AL8][AL9] Atenção a detalhes como resposta háptica. [AL10] |
| Curva | "Simple to learn yet hard to master". [AL11] |
| Reclamações | Com um único toque é difícil distinguir wallride de backflip. [AL12] Pousar backflips com o personagem inicial é mais difícil e frustra; trocar de personagem alivia. [AL1] Perder o cachecol quando a corrente quebra incomoda alguns jogadores. [AL6] |

**Leitura crítica.** [inferência] As duas ideias mais transferíveis: o mesmo gesto muda de significado conforme o contexto (no chão, no ar, na parede), e manobra bem-sucedida devolve velocidade, que permite a próxima manobra. O defeito documentado é o limite dessa abordagem: quando um gesto tem significados demais, o jogador não sabe o que vai sair.

---

### 1.7 Jogos complementares (fichas curtas)

**SumbaSurf (navegador, primeira pessoa).** Não estava na lista pedida, mas é o análogo mais próximo do alvo do MARÉ ALTA que encontrei com toque documentado. Teclado: setas viram, Espaço rema e dá pump, Shift dá stall. Celular: aparelho na horizontal, polegar direito na direção, polegar esquerdo nos botões. Modos livre e campeonato, até seis jogadores, rankings por pico. Um jogador pede um botão para sair da onda. [OP1][OP2]

**YouRiding (iOS/Android/Steam).** No celular, o surfe usa setas direcionais, descritas como "very unresponsive", "jerky" e "laggy". [OP3] Um review no Steam diz que os controles são estranhos no começo e depois funcionam como o flick de um analógico. [OP4] Controles reconfiguráveis; seção de Treino ensina manobras, tubo e comemoração. [OP3] Queixas: ondas curtas demais, desafios irreais (tubo de 29 segundos), quedas de desempenho. [OP3]

**Barton Lynch Pro Surfing (PC/consoles, 2023, Bungarra).** Foco em física. O pump usa a força da onda para ganhar velocidade e é condição para liberar manobras. [OP5][OP6] Maior problema apontado: curva de aprendizado íngreme, pouco acolhedor para quem não conhece surfe a fundo; o tubo é das coisas mais difíceis de dominar; tutorial tedioso. [OP5] Também: controles inconsistentes, comandos que não registram na onda, câmera instável, gráficos muito criticados. [OP5][OP7] Exige controle; teclado e mouse não são suportados. [OP6]

**Virtual Surfing (Steam/PS, 2021).** Só dados de recepção: avaliações "Mixed" no Steam (148 avaliações) e 3,21 de 5 na PlayStation Store. Nenhum detalhe de controle encontrado. [OP8]

**Tiny Wings (iOS).** Um toque: tocar enquanto desce, soltar enquanto sobe. O pássaro fecha as asas e cai como pedra, ganhando velocidade; mergulhar na descida e soltar na subida lança para o alto. "Brilliantly simple… a little tough to pull off consistently, but incredibly satisfying when you do it." [OP9]

**Go Surf – The Endless Wave (iOS).** Um toque aplicado a uma onda: pressionar a tela faz subir a onda, soltar faz descer. Descrito como simples e intuitivo. [OP10]

**Endless Surf (iOS).** Runner de surfe sem direção: "you don't need to steer your surfer at all". Divertido, repetitivo depois de um tempo. [OP11]

**The Endless Summer Surfing Challenge.** Só encontrei um review de Xbox, nota 2 de 5: pouco empolgante, com bugs, cansa rápido. Sem detalhe de controle; versão mobile não confirmada. [OP12]

**TransWorld Surf (2001, Angel Studios/Rockstar San Diego).** Relevante pela arquitetura. A onda era animada de forma procedural e regulada por parâmetros (ponto de quebra, inclinação, velocidade de corrida, tamanho do tubo, frequência, tempo), mais próxima de um modelo paramétrico que de simulação de fluido. O movimento do surfista vinha de um modelo físico que respondia a ângulo da prancha, pressão de borda, gravidade, momentum, pump e aceleração descendo a face. O artigo aponta que a física deu pouco controle aos designers. [OP13] GameSpot: combos mais tolerantes que em outros jogos de prancha, curva de aprendizado íngreme. [OP14] Red Bull: pouca profundidade, poucas manobras por surfista. [OP15]

---

## 2. Tabela comparativa

Células com "n/v" = não verificado nesta pesquisa.

| Jogo | Direção | Velocidade | Tubos | Aéreos e pouso | Câmera | Toque | Pontuação | Principais elogios | Principais reclamações |
|---|---|---|---|---|---|---|---|---|---|
| **Second Reef** | Teclado no take-off; na onda n/v | Posição na onda; cutback devolve à parte íngreme | Existem; mecânica n/v | n/v | Primeira pessoa; Shift olha para trás | n/v | n/v | Replays em vídeo, lições faladas, 120 Hz | Nenhuma encontrada (jogo recém-lançado) |
| **True Surf** | Toque direto, um ou dois dedos, "stick" invisível | Pump: deslizar o polegar para cima e para baixo | Stall com dedo para trás; microajustes; primeira pessoa automática | Difíceis; velocidade e seção certa; apontar para baixo no ar; crédito parcial de giro | Primeira pessoa no tubo; padrão n/v | Sem botões descritos; exige finesse | Nota de juízes (comprimento e suavidade) mais XP | Física da onda, escolha da onda, condições reais | Grind, pranchas caras, bugs, pump desajeitado, estol no bottom turn |
| **Kelly Slater's Pro Surfer** | Analógico mais botões de face | Carvar para cima e para baixo na face | D-pad para baixo entra; medidor de equilíbrio; pontos por segundo | Salto, flips e grabs; lip perto do tubo dá altura; pouso perfeito ou sloppy | Atrás do surfista, perto demais; traseira alternativa | Não se aplica | Arcade; combo não creditado; multiplicador; variedade; queda zera | Controles suaves e responsivos, profundidade, tensão do tubo | Precisão do analógico, janela de pouso ilegível, câmera próxima |
| **Surf World Series** | Analógico; surfista de frente para a câmera | n/v | Segurar gatilho e soltar no tempo | Sequência pré-carregada; botão no tempo para pouso perfeito | De frente; acompanhamento criticado | Não se aplica | Arcade; multiplicador; repetição vale menos | Variedade entre ondas, pegar e jogar | Controles estranhos, raso, repetitivo, tudo é aéreo |
| **THPS** | Não se aplica ao surfe | Momentum | Não se aplica | Queda perde o combo inteiro | Não pesquisada | Não se aplica | Base × multiplicador; repetição decai; special meter | Fluidez, risco crescente, level design | Manual tornou combos infinitos |
| **Alto's Odyssey** | Automática (runner) | Manobra pousada dá impulso | Não se aplica | Tocar pula, segurar gira; pouso seguro obrigatório | Lateral 2D `[memória]` | Um toque; háptica | Pontos mais multiplicador; cachecol | Intuitivo, fluxo, calma, Zen Mode | Gesto ambíguo, pouso difícil no início |
| **SumbaSurf** | Polegar direito na direção | Botão de pump | Botão de stall | n/v | Primeira pessoa | Paisagem; direção à direita, botões à esquerda | Ranking por pico | Roda em navegador e celular | Falta botão para sair da onda |
| **YouRiding** | Setas direcionais | n/v | Há treino de tubo | n/v | n/v | Setas "unresponsive" e "jerky" | Pontos, campeonatos | Realismo, mais de 500 ondas | Controles travados, ondas curtas |
| **Barton Lynch** | Controle físico | Pump usa a força da onda | Dos mais difíceis de dominar | Manobras "meh" | Instável | Não se aplica | n/v | Física, sensação de surfe | Curva íngreme, tutorial tedioso, visual |
| **Tiny Wings / Go Surf** | Automática | Timing do toque na descida | Não se aplica | Não se aplica | Lateral 2D `[memória]` | Um toque | Distância e objetivos | Simples e satisfatório | Repetição |

---

## 3. Achados transversais sobre o gênero

1. **Por que jogos de surfe costumam falhar.** Diferente de skate e snowboard, em que o atleta já começa em pé e os obstáculos ficam parados, o surfe tem muita coisa antes de ficar em pé e depois a onda muda o tempo todo. Falta uma resposta clara para "o que eu faço para pontuar". Depois que a água está pronta, sobra pouco para o jogador que não surfa. [GN1]
2. **A onda precisa ser controlável pelo designer.** Simulação de fluido real era cara demais e não deixava ajustar como a onda quebra; a saída foi animação procedural com parâmetros. [GN2][OP13]
3. **O nicho é o problema comercial histórico**, não a falta de interesse por surfe. [GN3]
4. **Padrão que se repete nas reclamações.** Os jogos de simulação (True Surf, Barton Lynch, YouRiding) perdem jogadores na curva de aprendizado e nos controles. Os jogos arcade (Surf World Series, Endless Surf) perdem jogadores por falta de profundidade. KSPS é o único da amostra elogiado nos dois eixos. [inferência, a partir das fichas acima]

---

## 4. O que roubar

Cada item é uma decisão de design proposta [inferência], com o achado que a sustenta.

1. **Velocidade vem da onda e da linha, não de um botão.** A parte íngreme perto da espuma dá energia, o ombro plano tira, e o cutback é o caminho de volta. Sustentação: Second Reef [SR2], KSPS [KS5], TransWorld Surf [OP13], Tiny Wings [OP9].
2. **Pump como ritmo de subir e descer na face**, com recompensa por timing (mergulhar na descida, aliviar na subida). Sustentação: True Surf [TS1], Tiny Wings [OP9], Go Surf [OP10].
3. **Um polegar resolve o jogo inteiro; o segundo é opcional e só modifica.** Direção e pump no dedo principal; stall e grab no dedo secundário. Sustentação: True Surf [TS1][TS8], SumbaSurf [OP1], Alto's Odyssey [AL6].
4. **Stall com gesto físico coerente: puxar contra a direção da onda.** Sustentação: True Surf, dica da Surfline [TS3].
5. **Tubo como estado próprio:** entrada por stall, permanência por microajustes ou equilíbrio, pontos crescendo por segundo, pagamento só na saída limpa, câmera dedicada. Sustentação: KSPS [KS1][KS6], True Surf [TS3][TS8].
6. **Aéreo depende de velocidade e do ponto do lip.** A seção íngreme perto do bolso dá altura; o ombro não dá. No ar, o jogador precisa voltar a apontar para a face. Sustentação: KSPS [KS9][KS10], True Surf [TS4][TS5].
7. **Crédito parcial de rotação** (90, 180, 270) em vez de tudo ou nada. Sustentação: True Surf [TS5].
8. **Combo não creditado com risco total:** pontos-base × multiplicador, creditados quando o jogador encerra a corrente; a queda zera. Sustentação: THPS [TH2][TH3], KSPS [KS3][KS5].
9. **Variedade premiada, repetição desvalorizada.** Sustentação: THPS [TH3][TH4], KSPS [KS6], Surf World Series [SW2].
10. **Medidor de special** que enche com manobras limpas, esvazia com o tempo, zera na queda e libera manobras maiores. Sustentação: THPS [TH1][TH2], KSPS [KS2][KS3].
11. **Manobra bem-feita devolve velocidade.** A recompensa da manobra é poder fazer a próxima. Sustentação: Alto's Odyssey [AL1][AL2][AL5], Barton Lynch (pump libera manobras) [OP5].
12. **A "cola" do combo no surfe é a própria linha:** bottom turn e carve ligam uma manobra à outra, e o fim da onda limita o combo naturalmente. Sustentação: papel do manual e do revert em THPS [TH5][TH7], com o alerta de [TH7].
13. **Nota final que mede qualidade:** comprimento, fluidez e variedade, além da soma das manobras. Sustentação: True Surf [TS5].
14. **Onda paramétrica com seções que mudam,** controlada pelo designer, com surfista regido por física. Sustentação: TransWorld Surf [OP13], True Axis [TS15], elogio à variedade em Surf World Series [SW3].
15. **Take-off com janela de timing e duas falhas distintas** (cedo: perde a onda; tarde: cai de bico). Curto e legível. Sustentação: Second Reef [SR2], True Surf [TS7].
16. **Modo sem falha** para quem quer só surfar. Sustentação: Zen Mode de Alto's Odyssey [AL8][AL9].
17. **Replay exportável** como recompensa social. Sustentação: Second Reef [SR1]; pedido de jogadores de True Surf [TS14].
18. **Resposta háptica e polimento de detalhe.** Sustentação: Alto's Odyssey [AL10]. Observação: disponibilidade de vibração em navegador no iPhone não foi pesquisada aqui.

---

## 5. O que evitar

1. **Setas direcionais ou d-pad virtual para surfar.** Descritos como travados e sem resposta. [OP3]
2. **Manobra como sequência de botões descolada do surfe** (digitar antes, apertar no tempo depois). Leva a "tudo é aéreo" e a jogo raso. [SW1][SW2][SW10]
3. **Manobra automática ao subir a onda.** O jogador precisa escolher. [SW10]
4. **Janela de pouso ilegível.** A diferença entre perfeito e sloppy não pode parecer "microscópica". O jogador precisa ver por que caiu. [KS4][KS2]
5. **Física crua sem assistência nos fundamentos.** Estol no bottom turn, surfista sentando por falta de velocidade, cutback que ejeta. Os fundamentos têm de dar certo com facilidade; a dificuldade fica nas manobras. [TS9][TS2]
6. **Gesto de pump desajeitado.** Se o gesto básico de velocidade for estranho, o jogo inteiro fica estranho. [TS2]
7. **Um gesto com significados demais.** [AL12]
8. **Surfista de frente para a câmera** (inverte a leitura de direção) e câmera perto demais para ler a posição na onda. [SW3][KS1]
9. **Câmera que perde o surfista.** [SW8][OP5]
10. **Ciclo longo entre cair e voltar a surfar.** [SW8]
11. **Tutorial longo e curva íngreme antes da primeira diversão.** [OP5]
12. **Cola de combo infinita e gratuita.** [TH7]
13. **Brechas de pontuação no fim da onda** e uma única linha ótima que todos repetem. [TS14]
14. **Desafios irreais** (tubo de 29 segundos) e ondas curtas demais. [OP3]
15. **Progressão lenta, pranchas caras, assinatura para viajar ou para ter onda boa.** É a queixa mais frequente do líder mobile. [TS9][TS11][TS13]
16. **Conteúdo que se esgota em duas horas.** Variar a onda importa mais do que multiplicar picos iguais. [SW3][SW5]
17. **Falta de botão para sair da onda.** [OP1] True Surf tem opção de saída automática. [TS6]

---

## 6. Não foi possível verificar

**Second Reef (lacuna principal).**
- Como se controla a direção e a inclinação depois de em pé.
- Se existe pump ativo ou se a velocidade vem só da linha.
- Mecânica de entrada, permanência e saída do tubo.
- Se há aéreos e como é o pouso.
- Se há suporte a toque e como é o esquema no celular.
- Sistema de pontuação.
- Opinião de jogadores (não há reviews independentes ainda).
- Os números de 120 Hz e de 20 prompts dependem de uma única fonte secundária, que relata o que o autor disse.

**True Surf.**
- Gesto exato que diferencia bottom turn, top turn, cutback e snap.
- Gesto exato de decolagem e de giro no aéreo.
- Câmera padrão fora do tubo (posição e comportamento).
- Papel exato do segundo dedo fora do stall.
- Fórmula da nota de juízes.
- Nenhum tópico de Reddit foi encontrado; as opiniões vêm de lojas e agregadores, parte delas antigas.

**Kelly Slater's Pro Surfer.**
- Texto integral da seção "Meters and Scoring" dos FAQs e do manual.
- Câmera dentro do tubo.
- Regra exata de ângulo de pouso.
- Como o tubo termina.
- Review da IGN (só notas 80 e 89 apareceram em trechos).
- Os mapeamentos de botão vêm de guias de plataformas diferentes e podem não coincidir.

**Surf World Series.**
- Como se gera velocidade.
- Valores do multiplicador e lista de manobras.

**THPS.**
- Duração de dois minutos por sessão. `[memória — não verificado nesta pesquisa]`
- Pouso torto causando queda. `[memória — não verificado nesta pesquisa]`
- Há conflito entre fontes sobre o que exatamente se perde na queda; a versão mais direta é a do Giant Bomb. [TH2]
- A frase "built around momentum" veio de uma review que a busca não atribuiu a uma URL específica. [TH11]

**Alto's Odyssey.**
- Regra exata de tolerância angular no pouso.
- Valores de pontuação (duas fontes descrevem números diferentes).

**Geral.**
- Nenhum jogo foi jogado; nenhum vídeo foi assistido. Não há avaliação própria de sensação, latência ou legibilidade.
- Nada foi pesquisado sobre o comportamento de toque no Safari do iPhone (gestos do sistema, vibração, tela cheia).
- A tentativa anterior do MARÉ ALTA (mare-alta-surf.netlify.app) não foi analisada aqui; estava fora do escopo desta tarefa.
- Virtual Surfing e The Endless Summer Surfing Challenge: só dados de recepção.

---

## 7. Fontes

Todas as URLs abaixo apareceram em resultados de busca desta sessão. Nenhuma foi aberta diretamente (ver seção 0).

### Second Reef
- [SR1] https://secondreef.surf/
- [SR2] https://www.siliconsnark.com/what-is-second-reef-a-surfing-simulator-built-with-claude-in-about-20-prompts/

### True Surf
- [TS1] https://www.theinertia.com/surf/we-played-the-wsls-new-iphone-video-game-and-its-actually-super-fun/
- [TS2] https://stabmag.com/news/the-wsls-surfing-game-is-coming/
- [TS3] https://www.surfline.com/surf-news/true-surf-five-tips-surfings-best-ever-video-game/48810
- [TS4] https://www.touchtapplay.com/true-surf-tips-cheats-guide-how-to-play-this-game-like-a-pro-surfer/
- [TS5] https://writerparty.com/party/true-surf-top-tips-walkthrough-cheats-and-strategy-guide/
- [TS6] https://www.iofreeonline.com/IOS/game/True-Surf.html
- [TS7] https://en.androidsis.com/true-surfing/ (também https://www.androidsis.com/en/true-surfing/)
- [TS8] https://apps.apple.com/app/id1177819604 (variantes regionais: /gb, /nz, /au, /br)
- [TS9] https://play.google.com/store/apps/details?id=com.trueaxis.truesurf&hl=en_US
- [TS10] Conjunto: resultados agregados das buscas sobre tutoriais e aéreos de True Surf, sem atribuição individual. Inclui https://www.youtube.com/watch?v=H7x0OMEsH6s , https://www.youtube.com/watch?v=PhPU6NV4n8Y , https://www.youtube.com/watch?v=zNKzogAB2H0 , https://m.youtube.com/watch?v=J10l5kvDuxE e os guias [TS4], [TS5], [TS6], [TS7] (só títulos e trechos; vídeos não assistidos)
- [TS11] https://chrome-stats.com/d/com.trueaxis.truesurf
- [TS12] https://www.surfertoday.com/surfing/the-best-iphone-surf-games-and-apps
- [TS13] https://www.strikemission.app/blog/best-mobile-surf-games e https://justuseapp.com/en/app/1177819604/true-surf/reviews e https://gamebrain.co/game/true-surf
- [TS14] https://appcustomerservice.com/app/1177819604/true-surf e https://appsrankings.com/app/1177819604/true-surf
- [TS15] https://www.meta.com/blog/true-surf-launch/ e https://www.worldsurfleague.com/posts/350437/wsl-true-axis-and-surfline-launch-mobile-game-true-surf e https://toucharcade.com/2018/10/02/true-surf-release-date-announced-official-world-surf-league/

### Kelly Slater's Pro Surfer
- [KS1] https://www.gamespot.com/reviews/kelly-slaters-pro-surfer-review/1900-2880637/ (também /1900-2880635/, /1900-2880636/, /1900-6084647/)
- [KS2] http://www.nintendoworldreport.com/review/3969/kelly-slaters-pro-surfer-gamecube (para a frase sobre pontos por tempo no tubo, atribuição provável; pode ser um trecho de https://www.metacritic.com/game/kelly-slaters-pro-surfer/)
- [KS3] https://www.gamingnexus.com/Article/44/Kelly-Slaters-Pro-Surfer e https://www.gamingnexus.com/Article/44/Preview/
- [KS4] https://gamingrespawn.com/retro/45187/retro-respawn-kelly-slaters-pro-surfer/
- [KS5] https://gamefaqs.gamespot.com/ps2/470398-kelly-slaters-pro-surfer/faqs/35383
- [KS6] https://gamefaqs.gamespot.com/gamecube/540335-kelly-slaters-pro-surfer/faqs/29599 e https://www.neoseeker.com/ks-prosurfer/faqs/91325-kelly-slaters-pro-surfer-a.html
- [KS7] https://gamefaqs.gamespot.com/gamecube/540335-kelly-slaters-pro-surfer/faqs/19409
- [KS8] https://almarsguides.com/retro/walkthroughs/GBA/games/KellySlatersProSurfer/Misc/Controls/
- [KS9] https://forums.neoseeker.com/4186/t178985-jump-pier-sebastian/
- [KS10] https://www.absolutcheats.com/pc/kelly-slaters-pro-surfer-cheats
- [KS11] https://www.metacritic.com/game/kelly-slaters-pro-surfer/ e https://en.wikipedia.org/wiki/Kelly_Slater%27s_Pro_Surfer
- [KS12] https://www.surfertoday.com/surfing/kelly-slaters-pro-surfer-the-timeless-surfing-video-game/amp

### Surf World Series
- [SW1] https://worthplaying.com/article/2017/11/7/reviews/105982/
- [SW2] https://www.thumbculture.co.uk/surf-world-series-review-radical-or-wipeout
- [SW3] https://www.playstationcountry.com/surf-world-series-ps4-review/
- [SW4] https://www.cgmagonline.com/review/game/surf-world-series-playstation-4-review/
- [SW5] https://www.thexboxhub.com/surf-world-series-review/ e https://xboxaddict.com/Staff-Review/13997/Surf-World-Series-Review.html
- [SW6] https://cogconnected.com/review/surf-world-series-review/
- [SW7] https://www.metacritic.com/game/surf-world-series/ (quando marcado "conjunto": frase de uma das reviews listadas nessa página ou em https://waytoomany.games/2017/09/05/new-game-review-surf-world-series-xbox-one/ , https://psxextreme.com/reviews/ps4/ps4-reviews-161/ , https://bagogames.com/surf-world-series-review-hang-ten-new-kahuna/ , sem atribuição individual)
- [SW8] https://steemit.com/gaming/@lyra.roberge/surf-world-series-review-saves-piece-in-the-surf e https://steamcommunity.com/app/462640/reviews/?browsefilter=toprated
- [SW9] https://www.redbull.com/int-en/surf-world-series-interview e https://blog.playstation.com/2016/12/16/surf-world-series-announced-master-monster-waves-on-ps4/
- [SW10] https://steamcommunity.com/app/462640/discussions/0/2906376154311916733/
- [SW11] https://pplware.sapo.pt/analises-2/analise-surf-world-series-xbox-one/amp/ e https://vandal.elespanol.com/analisis/pc/surf-world-series/44668
- [SW12] https://store.steampowered.com/app/462640/

### Tony Hawk's Pro Skater
- [TH1] https://strategywiki.org/wiki/Tony_Hawk's_Pro_Skater/Gameplay
- [TH2] https://giantbomb.com/wiki/Games/Tony_Hawks_Pro_Skater
- [TH3] https://support.activision.com/tony-hawks-pro-skater-1-2/articles/tony-hawks-pro-skater-1-2-scoring-and-combos
- [TH4] https://www.pushsquare.com/guides/tony-hawks-pro-skater-1-plus-2-guide-tips-tricks-and-all-collectibles
- [TH5] https://www.gamespot.com/articles/tony-hawks-pro-skater-3-the-trick-system/1100-2810856/ e https://en.wikipedia.org/wiki/Tony_Hawk%27s_Pro_Skater_3
- [TH6] https://www.theclick.gg/tony-hawks-pro-skater-3-4-manual-and-revert/ e https://www.playstationtrophies.org/game/tony-hawks-pro-skater-hd/guide/
- [TH7] https://www.osftw.com/features/1547/how-the-manual-ruined-tony-hawks-pro-skater e https://tecnoblog.net/responde/todas-as-manobras-de-tony-hawks-pro-skater-12-tricks-list/
- [TH8] https://www.fandom.com/articles/level-up-tony-hawks-pro-skater e https://www.speedrun.com/thps1/guides/1wg8v
- [TH9] https://www.gamingbible.co.uk/features/games-tony-hawks-pro-skater-1-2-tips-and-tricks-for-beginners-20200904 (atribuição provável; a busca citou "one beginner guide")
- [TH10] https://kotaku.com/we-asked-a-tony-hawk-s-pro-skater-pro-how-to-combo-like-1845052154
- [TH11] Conjunto de reviews devolvido pela busca, sem atribuição individual: https://press-start.com.au/reviews/ps5-reviews/2025/07/14/tony-hawks-pro-skater-34-review-a-hawk-tour/ , https://www.gamesdontsuck.com/reviews/playstation-1/tony-hawk-pro-skater-1-ps1-review/ , https://www.comicsbeat.com/tony-hawk-pro-skater/

### Alto's Odyssey
- [AL1] https://toucharcade.com/2018/02/22/altos-odyssey-review-once-more-down-the-mountain/
- [AL2] https://www.148apps.com/altos-adventure/altos-odyssey-review/
- [AL3] https://www.imore.com/altos-odyssey-tips-and-tricks-help-you-escape-lemurs-ride-walls-over-chasms-and-more
- [AL4] https://en.wikipedia.org/wiki/Alto%27s_Odyssey
- [AL5] https://en.namu.wiki/w/Alto's%20Odyssey
- [AL6] https://apps.apple.com/us/app/altos-odyssey-remastered/id1538650027
- [AL7] https://medium.com/@odbol/altos-odyssey-tips-and-tricks-66ac3d18a4c7
- [AL8] https://ifanzine.com/interview-team-alto-talk-altos-odyssey-and-lots-more/ e https://www.cgmagonline.com/interviews/interview-with-the-team-behind-altos-odyssey/
- [AL9] https://www.gamedeveloper.com/business/road-to-the-igf-team-alto-s-i-alto-s-odyssey-i- e https://www.pocketgamer.com/altos-odyssey/altos-odyssey-cheats-and-tips-everything-you-need-to-level-up-and-get-high-score/
- [AL10] https://www.dice.com/career-advice/altos-odyssey-winning-mobile-game
- [AL11] https://deltacollegian.net/2018/04/16/altos-odyssey-an-adventure/
- [AL12] https://www.pleaseinsertcd.com/lepcismagna/altos-odyssey/ (atribuição provável; a busca citou "one review")

### Complementares
- [OP1] https://wavedash.com/games/sumbasurf
- [OP2] https://www.surfertoday.com/surfing/sumbasurf-first-person-surfing-game
- [OP3] https://apps.apple.com/us/app/youriding-surf-and-bodyboard/id1586421941 e https://play.google.com/store/apps/details?id=com.boardscore.youriding
- [OP4] https://steamcommunity.com/profiles/76561198040638662/recommended/1725680
- [OP5] https://opencritic.com/game/15875/barton-lynch-pro-surfing , https://waytoomany.games/2023/11/19/review-barton-lynch-pro-surfing/ , https://www.thexboxhub.com/barton-lynch-pro-surfing-review/ , https://steamcommunity.com/app/1776170/reviews/?browsefilter=toprated
- [OP6] https://www.theinertia.com/surf/australian-surfersdevelopers-believe-theyve-made-the-most-realistic-surf-video-game-to-date/ e https://store.epicgames.com/p/barton-lynch-pro-surfing-99f4ee
- [OP7] https://www.digitallydownloaded.net/2023/11/review-barton-lynch-pro-surfing-sony-playstation-5.html
- [OP8] https://store.steampowered.com/app/993340
- [OP9] https://www.pocketgamer.com/tiny-wings/touching-the-sky-tiny-wings-tips-and-hints/ , https://www.gamezebo.com/reviews/tiny-wings-review/ , https://www.videogamer.com/reviews/tiny-wings-review
- [OP10] https://appadvice.com/review/go-surf-the-endless-wave
- [OP11] https://toucharcade.com/2014/02/25/endless-surf-review/ e https://www.cultofmac.com/news/endless-surf-is-a-gnarly-kind-of-endless-runner-dude-review
- [OP12] https://www.thexboxhub.com/the-endless-summer-surfing-challenge-review/
- [OP13] https://www.surfertoday.com/surfing/the-story-of-the-transworld-surf-video-game
- [OP14] https://www.gamespot.com/reviews/transworld-surf-review/1900-2826733/
- [OP15] https://www.redbull.com/us-en/surfing-games

### Gênero
- [GN1] Artigos da The Inertia devolvidos pela busca, sem atribuição individual de cada frase: https://www.theinertia.com/surf/australian-surfersdevelopers-believe-theyve-made-the-most-realistic-surf-video-game-to-date/ , https://www.theinertia.com/?p=269137 , https://www.theinertia.com/?p=167874 , https://www.theinertia.com/business-media/a-brief-history-of-surfing-video-games/
- [GN2] https://www.surfertoday.com/surfing/ocean-wave-simulation-in-video-games
- [GN3] https://stabmag.com/news/the-sad-death-of-surf-video-games-with-chris-cote/
