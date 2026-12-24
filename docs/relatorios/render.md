# MARÉ ALTA — camada de render (relatório)

Área: `src/render/**` (exceto `src/render/surfer/**`), `dev/render.html`, `dev/render.entry.js`, `docs/capturas/render-*.png`.
Tudo o que está medido aqui foi medido em **Chromium headless com rasterização por software** (SwiftShader), DPR 1.
Não houve teste em aparelho físico: não há número de FPS de iPhone/iPad neste relatório.

## Rodada 5 — desempenho (malha, surfista, vazamento, governador, arranque) e fim da onda no corredor

Escopo: `src/render/**` menos o cenário; testes novos em `tests/render/render-*.test.js`; folhas em `docs/capturas/render5-*`.
Ponto de partida: os rascunhos de `tools/perf/remendos/` e o relatório `docs/relatorios/desempenho.md`.

**Como foi medido.** Dois pacotes de produção servidos lado a lado: *antes* = commit `c7afdb6` inteiro; *depois* = o mesmo
commit com só os arquivos desta frente trocados (isola o render: o `src/sim` e o `src/app` são os do commit nos dois lados).
Scripts `tests/e2e/perf-*.cjs` e `tools/perf/*`, sem alteração, rodados intercalados (antes, depois, antes, …) em Chromium
headless com WebGL por software. A máquina estava carregada pelas outras frentes (carga 4,5–12 durante as séries): as medianas
são firmes, p95/p99 oscilam. **Nada aqui é tempo de GPU nem taxa de quadros de aparelho.**

### Tabela antes → depois (medido)

CPU do fio principal por quadro, ms, 600 quadros sem robô — mediana / p95 / p99 (entre parênteses, só a malha, mediana):

| praia · nível | antes | depois |
|---|---|---|
| Arpoador · baixo | 1,25 / 1,39 / 1,59 (0,88) | 1,07 / 1,31 / 1,56 (0,72) |
| Arpoador · médio | 2,18 / 2,39 / 2,56 (1,76) | 1,92 / 2,11 / 2,36 (1,49) |
| Arpoador · alto | 5,15 / 5,75 / 6,17 (4,54) | 3,80 / 5,44 / 5,98 (3,16) |
| Cacimba · baixo | 1,22 / 1,34 / 1,53 (0,87) | 1,15 / 1,44 / 1,71 (0,77) |
| Cacimba · médio | 2,18 / 2,43 / 2,59 (1,76) | 1,87 / 2,03 / 2,35 (1,46) |
| Cacimba · alto | 4,09 / 4,57 / 4,73 (3,54) | 3,57 / 3,97 / 4,12 (2,96) |
| Itaúna · baixo | 1,31 / 1,51 / 1,74 (0,93) | 1,09 / 1,17 / 1,42 (0,75) |
| Itaúna · médio | 2,31 / 2,71 / 3,23 (1,84) | 2,02 / 2,16 / 2,34 (1,62) |
| Itaúna · alto | 4,34 / 5,78 / 6,93 (3,72) | 3,62 / 4,03 / 5,07 (3,07) |

Com o robô surfando (Arpoador, 1 passada): baixo 1,39 / 2,02 / 2,30 → 1,15 / 1,85 / 2,27; médio 2,79 / 3,91 / 4,37 →
2,16 / 3,35 / 3,75; alto 5,52 / 8,50 / 9,08 → 4,19 / 6,36 / 6,65.

| medida | antes | depois |
|---|---|---|
| lixo por quadro, Arpoador (perfil por amostragem) — baixo / médio / alto | 945 / 1812 / 3721 kB | 452 / 838 / 1646 kB |
| coletas menores em 600 quadros — baixo / médio / alto | 282 / 540 / 1099 | 134 / 249 / 489 |
| o mesmo na **árvore viva** (todas as frentes, sem commit; a simulação já sem `Math.hypot`) | — | 167 / 268 / 478 kB · 50 / 80 / 143 coletas |
| 40 ondas: programas de shader criados | 716 | 88 |
| 40 ondas: buffers WebGL criados | 2790 | 510 |
| 40 ondas: texturas WebGL criadas · canvases criados | 190 · 458 | 10 · 4 |
| buffers WebGL vivos, ondas 11 → 40 | 87 → 131 (+0,72 por onda) | 71 → 71 |
| sobra por troca de lado da onda | 8 buffers de índice de 220 968 B | nenhuma |
| reenvio de textura por troca de praia (com replay) | 4,1 MB (6,2 MB) | 0 |
| programas compilados por "outra onda" · por troca de praia | 14,0 · 15,7 | 0 · 1,8 (os do cenário novo) |
| 1º quadro da 1ª onda (CPU; programas compilados nele) | 32,6 ms (7) | 11,5 ms (0) |
| 1º quadro das ondas seguintes · de "outra onda" · do resultado | 28,1 · 23,4 · 25,3 ms | 7,3 · 4,5 · 4,8 ms |
| programas compilados no meio da onda (quadros 2..600) | 0 | 0 |
| partida: avaliar o módulo `game.js` | 219 ms | 99 ms |
| partida: até `window.__game` existir (abertura interativa) | 303 ms | 128 ms |
| partida: maior tarefa do fio principal (3 cargas a frio) | 216 / 234 / 220 ms | 123 / 106 / 96 ms |
| partida: até os modelos do surfista prontos | 415 ms | 212 ms |
| partida: até a 1ª chamada de desenho 3D | 282 ms | 288 ms |
| texturas de ruído inteiras, Node, 1ª chamada (mediana de 7 processos) | 166 ms | 116 ms |

Leitura honesta da tabela:
- **A malha continua sendo refeita na CPU todo quadro.** O que saiu foi o custo evitável (`Math.hypot`, que no V8 aloca e é
  lento): −12 a −26 % na mediana do quadro. O que resta na malha é quase todo `wave.column/front/back` de `src/sim`, que é da
  frente de física; no commit medido eles ainda têm 7 `Math.hypot`, e é deles a maior parte do lixo que sobrou.
- Lixo por quadro: além do `Math.hypot`, a malha passava a `wave.front/back` um double lido de `Float32Array`, e o V8
  alocava um número de heap por chamada (um por vértice). Passar o mesmo valor já encaixotado tirou mais ~250 kB por quadro
  no médio (1092 → 838 kB no commit medido; 340 → 268 kB na árvore viva), com a malha idêntica byte a byte (144 malhas
  comparadas). O que sobra no commit medido é quase todo `wave.back()` e o `Math.hypot` de `src/sim`; na árvore viva sobram
  ~129 kB por quadro atribuídos a `waveMesh.update` e ~64 kB a `wave.front` (médio), que **não localizei**: a hipótese (não
  confirmada) é o custo dos primeiros quadros de cada série, antes de o motor otimizar o laço, diluído nos 600 quadros.
- A tabela de CPU foi medida antes dessa última mudança (que só tira alocação); não a medi de novo.
- "Até a 1ª chamada de desenho 3D" não mudou de propósito: a tela 3D fica escondida até o ruído ficar pronto (no máximo
  400 ms) para o primeiro quadro de jogo ser idêntico ao de antes. O que mudou é que a interface responde antes.

### O que mudou, por arquivo

- `waveMesh.js` — os 6 `Math.hypot` viraram `Math.sqrt` (é o rascunho `malha-sem-hypot.mjs`, sem tirar nem pôr); o
  parâmetro de cada fileira vai a `wave.front/back` já encaixotado (`rowParamBox`), sem lixo por vértice;
  `_buildIndex()` reaproveita o atributo de índice em vez de criar outro a cada troca de lado (era o vazamento de GPU);
  fim da onda: `setCorridor()`, `fadeAt(s)`, `fadeX()` — a coluna perde altura num trecho de 70 m que termina dentro de
  `corridor.halfWidth` (sobra de 12 m; nunca começa a menos de 25 m do surfista), e o calombo de trás some junto.
- `waterMaterial.js` — `uWaveX`/`vK`: onde a onda acabou, o plano em frente dela volta a ser mar aberto, sem costura.
- `effects.js`, `trail.js` — espuma, spray e rastro respeitam o mesmo fim (`fadeAt`).
- `surfer/index.js`, `surfer/board.js`, `surfer/body.js` — surfista e prancha são construídos uma vez e só refeitos quando
  muda o surfista, a prancha ou a aparência; texturas de pele/prancha em cache.
- `textures.js` — ruído por tabelas, em fatias retomáveis (`startNoiseTextures()`); saída bit a bit igual à de antes
  (`render-ruido.test.js` compara os bytes).
- `quality.js` — governador novo (abaixo).
- `view.js` — `update(dtCena, dtQuadro)`; agenda o ruído e segura a tela 3D até ele chegar; `_syncCorridor()`; trava do nível
  nas câmeras `jogo`/`tubo` e ponto seguro em `setRide()`; entrega o marco da praia à câmera em todo quadro;
  `stats()` ganhou `alvoMs` e `nivelDevido`.
- `camera.js` — `Math.hypot` → `Math.sqrt`; parâmetros `liftBig` (ligado) e `yawLandmark` (desligado), ver "pedidos do cenário".
- Testes novos (`node --test "tests/render/*.test.js"`, 81 passam): `render-governador` (31), `render-malha` (8),
  `render-ruido` (5), `render-camera` (5), além dos que já existiam.

### Governador de qualidade

Os quatro defeitos medidos, antes → depois (simulação com tempos injetados do `perf-governador`, e a página de verdade com
relógio falso):

| defeito | antes | depois |
|---|---|---|
| um engasgo isolado de 84–900 ms com o jogo em 16,7 ms | baixa a resolução em 30 de 30 posições; 19–114 s para voltar | nenhuma mudança (30 de 30), de 34 a 1500 ms; dois engasgos de 100 ms a 1 s um do outro: nenhuma |
| todo quadro em 33,3 ms (taxa travada pelo sistema) | piso do nível baixo em 6,3 s e nunca mais sobe | prova resolução e nível, vê que nada melhora, adota 33,3 ms como ritmo e volta ao teto (última mudança aos 48 s) |
| aparelho no limite (modelos inventados, 10 min) | 9–10 mudanças nos últimos 4 min | "GPU no limite do alto" 3; "CPU não aguenta a malha do alto" 0; "só o baixo no piso cabe" 1; "CPU não aguenta nem o médio" ainda 6 |
| resultado com replay lento: quadro real de 33,3 ms visto como 15 ms | (do laço) | a view já recebe o tempo real; com o laço da árvore viva o governador vê 33,3 ms |

Como funciona: janelas de 0,5 s; cair exige janela ruim de verdade (1,16× o alvo) e subir exige folga (1,04×); cada queda
guarda memória (a próxima subida espera mais, dobrando até um teto); quadro acima de 1 s não é quadro (volta de segundo
plano); pico isolado não derruba uma janela; se baixar tudo não muda o tempo de quadro, o tempo é do sistema e vira o alvo.

**Troca de nível só em ponto seguro** (pedido antigo do cenário): com a câmera em `jogo` ou `tubo` o governador só mexe
na resolução; a troca de nível (que refaz malha, partículas e cenário: 15–30 ms de CPU e 1–3 programas) fica devida e é
aplicada em `setRide()` (onda nova) ou ao sair para resultado/replay/menu. O ajuste manual do menu continua imediato.
Consequência no `perf-governador`: a seção B2 passa a dizer "página e simulação DIVERGEM" — é a trava (na página a onda
está rolando; a simulação do script não conhece a trava).

**O que o laço precisa informar** (interface mantida, nada novo a criar): o 2º argumento de `view.update(dtCena, dtQuadro)`
= segundos reais desde o quadro anterior, **sem** o corte de 0,1 s e **sem** `timeScale`; 0 no primeiro quadro, na pausa e
no quadro seguinte a um `thaw`. A árvore viva já faz isso (`game.js`: `view.update(dt * timeScale, raw)`, `update(0, 0)`
na pausa). Os pontos seguros a view tira sozinha de `setCamera()` e `setRide()`.

### Onda além do corredor

A onda perde altura e some na névoa antes de `scenery.userData.corridor.halfWidth` em todas as câmeras; malha, material,
espuma e rastro usam a mesma curva. Folhas: `render5-<praia>-<paisagem|retrato>-<jogo|cameras>.jpg` (antes em cima ou à
esquerda, depois embaixo ou à direita). Conferência quadro a quadro em 14 configurações × 14 imagens (Arpoador, Cacimba,
Itaúna; retrato e paisagem; manhã, tarde, amanhecer, noite, nublado; esquerda e direita; onda grande):
`faceAxesOnScreen()` inválido em 0 de 1664 conferências por configuração; programas no 1º quadro = máximo da sessão
(15, Itaúna 14) em todas; diferença de pixels abaixo de 1,8 % em todo quadro de jogo (só o tufo de spray da remada, que é
aleatório), com duas exceções esperadas: a câmera `praia` no Arpoador (9–15 %: é o fim da onda) e a lente mais alta onde a
face passa de 2,3 m, em paisagem (Cacimba média 3–5 % nos primeiros quadros; Cacimba e Itaúna grandes 19–33 %).

### Pedidos do cenário (rodada 3 deles)

1. **Névoa em dobro** — conferido por leitura: a view não aplica névoa sobre o cenário (`applyFog` só existe em
   `waterMaterial.js`, `particles.js` e `trail.js`; não há `scene.fog` nem pós-processo). Nada a mudar.
2. **Retrato, marco fora do quadro** — avaliado, **não ligado**. Medido com a câmera real: a crista visível à frente do
   surfista cai de 20–24 m (rumo de hoje, 60°) para 12–14 m (50°) e 9–11 m (40°, ou cedendo até 22° para o marco); a
   paisagem mostra 16–17 m. A 50° só um dos Dois Irmãos entra inteiro; os dois só a ~40°. Na Cacimba o marco fica do outro
   lado (esquerdas) ou a 4–12° do eixo da praia (direitas): nenhum rumo que ainda olhe a linha da onda o alcança; ele
   aparece no plano de abertura, na paisagem e pela boca do tubo. Ficou pronto e testado o parâmetro
   `rig.params.yawLandmark` (graus que o rumo pode ceder; 0 = desligado) para a direção decidir com o jogo na mão;
   comparação em `render5-rumo-retrato-arpoador.jpg`.
3. **Onda grande, crista cobrindo o marco** — **feito**: `liftBig: 0.5` (a lente sobe até 0,5 m quando a face local passa
   de 2,3 → 3,2 m, só em paisagem). Fração do morro coberta pela crista: Cacimba grande 59–70 % → 36–49 %; Itaúna grande
   35–46 % → 20–29 %. O surfista, o lábio e a boca do tubo ficam no mesmo lugar (`render5-lente-*.jpg`).
4. **Troca de nível no meio da onda refaz o cenário** — resolvido pela trava acima (só entre ondas).

### Não verificável aqui

Tempo de GPU e de quadro em aparelho; se os limiares do governador servem a iPhone/iPad de verdade (os "aparelhos" da
simulação são inventados); tempo de compilar shader no driver do iPhone; aquecimento; Modo Pouca Energia e telas de
120 Hz reais; se o intervalo de até 400 ms com a tela 3D escondida na partida é percebido; pressão de memória no iOS.

### Fraquezas visuais vistas e não tratadas

- Câmera `praia` no Arpoador: além das pontas da onda, a faixa junto à areia perdeu o reflexo quente do sol baixo e ficou
  da cor do mar aberto (`render5-praia-arpoador.jpg`). É coerente (ali não há mais parede), mas a imagem mudou.
- No trecho de 70 m em que a onda some há uma mudança suave de tom na face; a faixa de reflexo da parede (`hit`) termina
  num degrau discreto.
- Na câmera de perseguição sobra um pequeno entalhe escuro na ponta da crista (já existia, maior).
- A partida aparece em dois tempos: interface primeiro, cena 3D até 400 ms depois.
- Paisagem, Cacimba grande: mesmo com a lente mais alta a crista ainda cobre 36–49 % do morro.
- Retrato: no Arpoador o marco continua cortado na borda (esquerdas) ou fora do quadro (direitas), e fora na Cacimba (item 2).

### Para a direção (fora do meu escopo)

- `npm test` não roda `tests/render/*` (o glob do `package.json` só cobre `tests/sim` e `tests/app`).
- `tests/e2e/perf-governador.cjs`: o `__zerar` precisa de `if (gov.reset) gov.reset();` para limpar a memória nova entre
  casos (rodei uma cópia com essa linha; os números acima são dela), e a seção B2 precisa conhecer a trava.
- `tools/filmstrip.cjs` não é determinístico (semente aleatória, relógio real da câmera): para comparar antes/depois usei
  semente fixa, laço parado e `rig._time = 0`.

## Rodada 4 — lábio íntegro de qualquer câmera, sol do cenário, plano de abertura, cor, custo

Visto em **Chromium headless por software**, DPR 1 (bancada `dev/render.html` e página real do jogo, build próprio
`dist-render`). Nenhum aparelho físico. "Antes" = build da rodada 3 guardado à parte; "depois" = build final desta rodada.
O item R3.1 (toldo, recuo perto do surfista, `wave.hollowAt`) está **substituído** pelo R4.1.

### R4.1 Lábio (`waveMesh.js`, `waterMaterial.js`, `camera.js`)

Reproduzi o defeito com o comando do diretor no build da rodada 3 (`render4-labio-retrato-antes.png`). Pelo que consegui
isolar, eram três coisas (a borda preta do quadro 1 eu atribuo à segunda, não ao fim da malha: sumiu sem mexer no alcance da malha):

1. **O recuo perto do surfista** (truque da rodada 3 para o toldo não cobri-lo): de lado quase não aparecia; com a câmera
   de retrato olhando ao longo da linha virava um rasgo no lábio, e mudava de lugar com o surfista.
2. **O `discard` na ponta do lábio.** Com a lâmina grossa, cada dente recortado deixava ver a água escura do tubo por
   trás: era a "borda serrilhada preta" e o "dente de serra" na faixa branca.
3. **A emenda toldo → forma da simulação.** A borda descia no toldo e subia de novo ao entrar no tubo; vista ao longo da
   linha, o trecho do meio lia como casca solta à frente da onda.

O que mudou:

- **Gancho no lugar do toldo.** A ponta do lábio fica pelo menos 0,34 × H à frente da crista e 0,16 × H abaixo do topo
  (o toldo era 0,50 / 0,34). Onde a lâmina da simulação já vai mais longe, vale a da simulação; a passagem de um para o
  outro é um máximo suave, com derivada contínua, então a borda **nunca sobe de novo** e não há emenda. Depende só da
  onda: nada de surfista nem de câmera na forma.
- **Nenhum `discard` no shader da água.** A borda do lábio é inteira; os dedos de espuma são pintados.
- **Sombra debaixo do gancho** virou espessura de água (mais escura sob a borda), sem bloco de oclusão separado.
- **Câmera de tubo em retrato.** A pose de jogo fica atrás do surfista e a de tubo à frente, na boca; a passagem era
  uma reta que cruzava a cortina e chegava a 2 m dele. Agora a câmera **gira em torno do surfista** (ângulo e raio) pelo
  lado da praia, e em retrato começa a entrar mais cedo. Medido na bancada (robô `tubo`, 2,2 m, 1,2 s depois de cada
  entrada/saída de tubo, quatro tubos seguidos):

  | | distância mínima câmera–surfista | altura máx. do surfista na tela | maior desvio lateral (1 = borda) |
  |---|---|---|---|
  | retrato, antes | 3,4–3,6 m | 38–42% | 0,88–1,02 (saía do quadro) |
  | retrato, depois | 4,8–5,2 m | 23–24% | 0,37–0,39 |
  | paisagem, antes | 4,6–4,8 m | 33–35% | 0,11–0,24 |
  | paisagem, depois | 4,8–5,4 m | 29–31% | 0,16–0,24 |

O que conferi no build final (olhando as folhas, quadro a quadro):

- Comando do diretor, retrato 390×844, Maresias, médio, meio-dia, `variado`: `render4-labio-retrato-depois.png`.
  Oito quadros, lábio inteiro em todos, sem serrilhado, sem casca solta, sem borda preta no canto.
- A mesma partida, **seis câmeras por instante** (jogo, tubo, lateral, perseguição, drone, tubo de replay), oito
  instantes, incluindo quatro dentro do tubo, saída, snap e aéreo: `render4-labio-retrato-6cameras.png`.
- Paisagem 844×390, mesmo robô: `render4-labio-paisagem.png`.
- Aéreo e floater atravessando a região do gancho, bancada com a simulação de verdade, cinco câmeras × três instantes:
  `render4-aereo-5cameras.png`, `render4-floater-5cameras.png` (floater numa seção que fecha).
- Tubo da Cacimba, jogo real, paisagem, robô `tube`: manhã (`render4-tubo-cacimba-manha.png`, a imagem aceita na
  rodada 3 não piorou) e pôr do sol (`render4-tubo-cacimba-por-do-sol.png`).

### R4.2 Sol do cenário (`view.js`, `waterMaterial.js`)

- Em `setBeach` (a troca de hora também passa por ele), depois de montar o cenário: se existe
  `userData.sun[hora] = {az, el}`, ele manda no lugar do preset. Disco, brilho do céu e reflexo na água usam o mesmo
  vetor (`env.sunDir`); a luz direcional e a luz do surfista apontam para ele. `el` é limitado a 2°–89°.
- **Teste com valor fixo meu** (bancada, `sunaz`/`sunel`): com −28°/9° e 24°/20° o vetor do sol volta exatamente esses
  ângulos, a direção da luz direcional bate com ele em três casas, e o uniforme da água é o mesmo objeto. O disco no
  céu conferi só no olho. Com a tabela real do agente de cenário (Cacimba à tarde: −21°/13°) idem.
  `render4-sol-cenario.png`: os dois valores fixos, a tabela real, e a noite.
- **Noite.** O contrato diz que à noite `sun` é a posição da **lua**. Disco, céu e reflexo na água seguem a lua; a luz
  que acende o surfista e a frente da onda continua vindo dos refletores da areia (uniforme novo `uKeyDir`). Se eu
  apontasse a luz para a lua, que fica atrás da onda, o surfista viraria silhueta.

### R4.3 Plano de abertura (`camera.js`, `view.js`)

`view.setCamera('jogo', { intro: segundos })`. Sem `intro` (ou `intro: 0`), comportamento de antes.

- Começa numa órbita em torno do surfista, do lado oposto ao marco (`userData.landmarks[0]`; se não houver, o ponto
  para onde o `lineup` olha; se não houver cenário, a praia), mais alta e mais longe (em paisagem também com o campo
  um pouco mais aberto): o surfista fica embaixo no quadro e o marco atrás dele. Chega ao enquadramento de jogo girando, com curva suave, em 85% do tempo
  pedido; os 15% finais já são o enquadramento normal. Não há corte, e o evento `takeoff` não dá mais salto de câmera
  enquanto a abertura corre. Trocar de modo cancela a abertura.
- **Medido** (bancada, simulação parada como na contagem, 2,4 s, 165 quadros de 1/60 s, build final):

  | praia (marco) | formato | quadros inválidos de `faceAxesOnScreen` | surfista fora do quadro | menor altura do surfista | maior passo de câmera | maior giro | maior mudança dos eixos |
  |---|---|---|---|---|---|---|---|
  | Maresias (`montao-de-trigo`) | paisagem | 0 | 0 | 15,4% | 0,09 m/quadro | 0,55°/quadro | 0,25°/quadro |
  | Maresias | retrato | 0 | 0 | 11,2% | 0,29 m | 1,28° | 1,04° |
  | Arpoador (`dois-irmaos-rio`) | paisagem | 0 | 0 | 14,9% | 0,12 m | 0,33° | 0,57° |
  | Arpoador | retrato | 0 | 0 | 11,9% | 0,09 m | 0,43° | 0,32° |
  | Cacimba (`dois-irmaos`) | paisagem | 0 | 0 | 13,5% | 0,09 m | 0,06° | 0,21° |
  | Cacimba | retrato | 0 | 0 | 11,1% | 0,17 m | 0,74° | 0,44° |

  Em todos: a abertura termina em 2,03 s e a pose final é igual à de jogo (0 m de diferença). Sem cenário e com um
  marco inventado (`marco=-300,40,-500`) também: 0 inválidos, 0 fora do quadro.
- **No jogo real, com a simulação andando** (chamando `__game.view.raw.setCamera('jogo', { intro: 2.4 })` logo depois
  de "surfar"): `render4-abertura-arpoador-retrato.png` (Dois Irmãos e o sol atrás, surfista remando → em pé → batida)
  e `render4-abertura-cacimba-paisagem.png`. Quadros a cada 0,4 s.

### R4.4 Cor (`waterMaterial.js`, `env.js`)

- **(a) Meio-dia, ombro.** O brilho do sol agora é contido em toda a onda (da base ao dorso), não só na parede
  empinada; fora da onda o reflexo do mar continua. `render4-meio-dia-ombro-antes-depois.png` (e `-retrato-`):
  a mancha branca ao lado do surfista virou um brilho pálido.
- **(b) Pôr do sol.** Âmbar mais fundo (`wallColor` 1,0 / 0,24 / 0,02) e preso à faixa da crista e à lâmina do lábio;
  o verde-garrafa segura o corpo da parede até ~85% da altura, estimado na captura (antes o amarelo tomava o terço
  de cima). A lâmina fina
  do lábio acende para qualquer lado, e a sombra debaixo do lábio não apaga mais a luz que atravessa.
  `render4-por-do-sol-antes-depois.png` (e `-retrato-`), Arpoador, 2,2 m.
- A parede só fica âmbar onde o sol do cenário está atrás ou ao lado da onda (Arpoador, Noronha). Em Maresias o sol
  do cenário se põe atrás da serra (az 94°): parede verde-escura, pouco âmbar. É coerente com o sol, não um defeito.

### R4.5 Custo (CPU, `view.advance`)

Método: 600 quadros depois de 120 de aquecimento, nível médio, onda de 2,2 m, builds "antes" e "depois" **alternados**
na mesma hora, Chromium headless por software.

| medição | antes (rodada 3) | depois (rodada 4) |
|---|---|---|
| bancada, só `view.advance` (14 570 vértices), 6 pares | mediana 2,0 ms em todos; p95 2,2–3,7 ms | mediana 2,0 ms em todos; p95 2,1–2,6 ms |
| idem, só a malha (`mesh.update`) | mediana 1,9–2,0 ms | mediana 1,9–2,0 ms |
| jogo real, Maresias, `variado`, 844×390, 3 pares | mediana 2,1 / 2,1 / 2,1 ms; p95 2,7 / 4,0 / 3,4 ms | mediana 2,2 / 2,3 / 2,1 ms; p95 4,2 / 4,0 / 3,7 ms |

- Não há diferença que eu consiga separar do ruído: o gancho não acrescentou faixas nem vértices, e a conta por
  vértice é do mesmo tamanho da do toldo. No jogo real cada partida tem uma onda diferente (13,7–15,1 mil vértices).
- A referência do diretor (3,2 ms / 7,8 ms) cabe no que medi **com a máquina ocupada por outros agentes**
  (carga 6–8): antes 2,9–6,2 ms / p95 13,6–15,7 ms; depois 4,1–4,8 ms / p95 13,5–15,9 ms. Com a máquina calma
  (carga ~2) os dois builds dão os números da tabela. Leio o p95 alto como disputa de CPU: some nos dois builds
  quando a máquina está calma.
- Não tenho build da rodada 2 para dizer quanto o lábio da rodada 3 custou a mais; só comparei rodada 3 × rodada 4.

### R4.6 O que continua fraco

- **Lábio modesto.** Foi a troca pedida: íntegro em vez de grande. De frente, no ombro, lê como faixa clara espessa
  com sombra embaixo, não como cortina lançada. O volume de verdade só aparece onde a simulação já fez o tubo.
- **Cortina da seção que fecha** (floater): a queda tem um marmorizado branco/verde na base que parece estampa.
- **Câmera lateral de replay durante o tubo**: vê a cortina por fora, inteira, e o surfista some atrás dela. Em retrato
  isso ocupa quase o quadro todo.
- **Batida e saída de aéreo**: pernas e prancha atravessam um pouco a borda do gancho nos ~10% de cima da parede.
- **Abertura**: no primeiro quadro o surfista é pequeno (11–15% da altura da tela), preço de mostrar o marco. Quando o
  marco fica para trás do pico, a câmera olha ao longo da linha e mostra a parte já quebrada da onda. No jogo real o
  cartão do tutorial cai em cima dessa região (assunto da interface).
- **Meio-dia**: sobrou um brilho pálido no ombro ao lado do surfista.
- **Pôr do sol**: o teto do tubo na Cacimba puxa para dourado/cáqui, não âmbar fundo; a água plana à frente é escura.
- **Noite**: o rastro da lua na água e o lado iluminado do surfista não combinam (lua atrás, refletores na frente).
  Foi escolha, por legibilidade.
- **Entrada do tubo em retrato**: conferi por métrica e por quadros parados, não em vídeo.
- Não testei: `intro` menor que 1 s; `intro` chamado no meio de uma onda vindo de uma câmera de replay; sessão longa.

### R4.7 Para a integração

- **`adaptView.setCamera(mode)` em `src/app/adapters.js` só repassa `mode`.** Para a abertura chegar à vista, o app
  precisa repassar o segundo argumento, ou chamar `view.raw.setCamera('jogo', { intro: 2.4 })`. Testei pela `raw`.
- `faceAxesOnScreen()` vale durante toda a abertura (tabela acima).
- A malha não usa mais `wave.hollowAt`: lê `ho`/`hl` da própria coluna. Nenhum pedido de mudança de contrato.
- Bancada: parâmetros novos `sunaz`, `sunel`, `marco=x,y,z`, `intro=s`; globais `__intro(s)`, `__viewStep(n, draw)`.

## Rodada 3 — lábio, pôr do sol, veios, vista `praia`, menu em retrato

Visto em **Chromium headless por software** (bancada `dev/render.html` e página real do jogo). Nenhum aparelho físico.
A seção 0 (rodada 2) continua valendo, salvo o que está dito aqui.

### R3.1 Lábio (`waveMesh.js`, `waterMaterial.js`)

O que descobri medindo a simulação (onda de 2,2 m, `hollow` 0,85, descascando a 11 m/s): o arco do lábio só passa de
55° (coberto) uns 6 m atrás do ponto de quebra e só vira cortina caindo a ~12 m. A câmera de jogo mostra ~8 m atrás do
surfista. Além disso, enquanto é jovem, a lâmina da simulação **sobe** (meia elipse de cima do tubo) — de frente lê
como parede mais alta, não como lábio. Por isso a rodada 2 só tinha "uma faixa no canto".

O que fiz, só no desenho (a superfície onde se surfa e o teste de `covered` não mudam):

- **Toldo lançado.** Entre o ponto de quebra e o trecho em que a simulação passa a considerar tubo (arco de 38° a 62°),
  as faixas da lâmina são desenhadas como um arco que sai do topo da parede, avança 0,5 × H e termina 0,34 × H abaixo
  do topo da onda. Nasce cheio a ~2 m do ponto de quebra. Depois de 62° a forma é exatamente a da simulação.
- **Espessura.** A pele de fora acompanha a lâmina e se afasta dela: +0,09 × H na borda de ataque, +0,14 × H na base.
  O atributo de espessura (translucidez) vai de fino na borda a grosso na base.
- **Sombra.** O lado de baixo da lâmina e a faixa da parede logo abaixo da borda escurecem.
- **Recuo perto do surfista.** A menos de 1 m dele (em s) o toldo não existe; volta inteiro a 3,5 m. Sem isso a
  cortina desenhada cobria o surfista num trecho em que a simulação não o considera coberto (vi acontecer).
- **Listras.** A cortina madura voltava a ter listras brancas verticais (vi no robô `tube` no jogo real): vinham do
  padrão de espuma esticado na lâmina. Tirei o esticamento ali e prendi os "dedos" brancos aos últimos ~15% da borda.
- **Custo.** Nenhuma faixa nova: +0% de vértices (médio: 13 442 de 18 706 no quadro medido, 94 faixas como antes).
  Há mais conta por vértice da lâmina e do dorso; **não remedi o tempo de malha**.

Critério pedido (2,2 m, surfista a 3 m do ponto de quebra; `path=parado`, posição exata; larguras estimadas a olho
na captura, não medidas):
- 3 m **atrás** do ponto de quebra (`render3-bolso-2m2-3m-atras.png`): o lábio vai de logo atrás do surfista até a
  borda do quadro, ~35% da largura, com borda clara e sombra por baixo.
- 3 m **adiante** (`render3-bolso-2m2-3m-adiante.png`): ~15% da largura, no canto.
- Dentro do tubo (`render3-tubo-dentro.png`): teto e cortina visíveis, saída ao fundo.

O que continua fraco, sem enfeite:
- Lê como **toldo grosso**, não como cortina pesada caindo. De frente e de baixo, um lábio lançado mostra pouco.
- A emenda entre o toldo e a forma da simulação (4–6,5 m atrás da quebra) faz a borda **subir de novo** ao entrar no
  tubo. Vista de lado ou de drone isso deve parecer estranho; não capturei esses ângulos.
- O recuo em volta do surfista é um truque: o lábio "abre" onde ele está.
- A lâmina madura ficou verde-clara com manchas macias (camuflagem leve) no lugar das listras.
- Uma batida no topo, perto do ponto de quebra, pode atravessar o toldo desenhado. Não testei aéreo nem floater.
- **Pedido ao diretor (física, fora do meu escopo):** se o lábio da simulação lançasse mais cedo (tubo formado a
  3–4 m do ponto de quebra), o toldo desenhado poderia sair e a cortina seria a de verdade. Uso `wave.hollowAt(s)`,
  que não está na lista de métodos congelados; se sumir, o código cai num valor fixo.

### R3.2 Sol baixo (`env.js`, `waterMaterial.js`, `view.js`)

Campo novo `wallColor` nos presets (âmbar no pôr do sol, rosado no amanhecer). Com sol baixo a parede soma essa cor
onde a água é fina (crista) e um verde-garrafa do meio para a base; o azul do corpo recua; o plano à frente espelha a
faixa quente do céu em vez do zênite roxo. Lado a lado com a captura anterior a diferença é óbvia
(`render3-por-do-sol-antes.png` × `-depois.png`).
- *Fraco:* o dourado puxa para amarelo-limão, não âmbar profundo. No jogo real, com a câmera mais alta, o dourado
  toma boa parte da parede e o verde-garrafa só aparece perto da base (`render3-jogo-por-do-sol-folha.png`).
- Amanhecer: crista rosada, corpo verde frio (`render3-amanhecer.png`). Aceitável; o rosa é pálido.

### R3.3 Veios

Um deslocamento lateral lento (reaproveita a busca da marola, sem busca nova) faz os veios curvarem e se juntarem; a
intensidade varia por manchas; pesam pelo atributo de parede prestes a quebrar (fortes no bolso, ~8% no ombro).
- *Fraco:* ainda são veios de textura esticada; em onda grande e de perto dá para ver o padrão.

### R3.4 Vista `praia` e marola

A segunda marola é amostrada girada ~37° e em escala sem razão simples com a primeira; a amplitude cai com a distância.
A grade até o horizonte sumiu nas duas capturas (`render3-praia.png`, `render3-praia-onda-passada.png`). No modo
`praia` a espuma some a menos de 12 m da lente e volta inteira a 55 m: o primeiro plano não mostra mais a esteira.
- *Fraco:* no `baixo` só há uma marola; a repetição deve continuar visível lá (não capturei). A esteira ao longe
  aparece como faixas claras perto da areia.

### R3.5 Câmera `menu` em retrato (`camera.js`)

A mira passa a ser o próprio surfista, com compensação do atraso do amortecimento. Em 390×844 ele fica perto do centro
(estimado a olho: ~50% da largura, ~47% da altura), com a parede e o bolso atrás (`render3-menu-retrato.png`). Paisagem não mudou.
Verifiquei na bancada com robô, **não na tela inicial do jogo real**.

### R3.6 Recapturas pedidas (uma olhada em cada)

| Captura | Onde | Veredito |
|---|---|---|
| `render3-jogo-retrato.png` (390×844, pôr do sol) | jogo real | Aceitável: surfista no meio, parede dourada/verde, cenário novo no topo. |
| `render3-jogo-ipad.png` (1180×820, manhã) | jogo real | Aceitável. |
| `render3-jogo-noite.png` | jogo real | Aceitável: surfista iluminado, onda legível. |
| `render3-jogo-meio-dia.png` | jogo real | **Fraco:** o reflexo do sol na parede vira uma mancha branca rabiscada ao lado do surfista. Contive na parte empinada; no ombro continua. |
| `render3-nublado.png` | **bancada** | Aceitável depois de tirar o brilho duro do sol com céu fechado. No jogo real `--hour nublado` não é aceito como hora (saiu pôr do sol), então não há captura do jogo. |
| `render3-jogo-tubo-folha.png` | jogo real, robô `tube`, onda grande | Cortina sem listras; manchada. Não vi o surfista coberto nos 4 quadros. |

O cenário novo das praias já aparece no jogo real (prédios e morros no Arpoador) e funcionou com o lado da view do
contrato sem ajuste.

As capturas `render3-*`, menos a do meio-dia, são de antes da última mudança de uma linha (brilho do sol contido na
parede empinada); a diferença nelas deve ser pequena, mas não as refiz.

### R3.7 Custo por pixel

Continua 3 / 6 / 8 buscas de textura no fragmento (baixo / médio / alto), sem laço. Entraram dois `pow` a mais
(rampa do sol baixo) e três uniformes (`uWallColor`, `uFoamNear`, `uSpec`).

### R3.8 Capturas da rodada 3 (`docs/capturas/render3-*`)

`bolso-2m2-antes`, `bolso-2m2-depois` (mesmos parâmetros da rodada 2), `bolso-2m2-3m-atras`, `bolso-2m2-3m-adiante`,
`tubo-dentro`, `por-do-sol-antes`, `por-do-sol-depois`, `amanhecer`, `nublado`, `praia`, `praia-onda-passada`,
`menu-retrato`, `jogo-retrato`, `jogo-ipad`, `jogo-noite`, `jogo-meio-dia`, `jogo-por-do-sol-folha`, `jogo-tubo-folha`.

## 0. Rodada 2 — drama da onda, contrato de cenário, governador

Tudo abaixo foi medido ou visto em **Chromium headless com rasterização por software** (844×390, DPR 1), na bancada
`dev/render.html` e na página real do jogo. Não há número de aparelho físico neste relatório.

### 0.1 O que mudou

| Área | Arquivo | Mudança |
|---|---|---|
| Contrato de cenário | `view.js`, `camera.js` | Lado da view de `docs/CENARIO-CONTRATO.md` (0.2). |
| Governador | `quality.js` | Quadro lento sustentado agora derruba resolução e nível (0.3). |
| Água | `waterMaterial.js` | Fragmento reescrito em três níveis de custo (`#define QUALITY 0/1/2`), veios subindo a face, base legível, lábio sem listras, espuma com volume, espuma de contato da prancha (0.4, 0.5). |
| Luz | `env.js`, `view.js` | Campo `wall` nos presets de sol baixo (luz quente atravessando a parede); duas luzes novas para o surfista: contorno (`rim`) e preenchimento (`fill`). |
| Spray | `effects.js` | Leque passa a responder a `state.rail × state.gforce × velocidade`, além da aceleração lateral; respingo contínuo na rabeta. |

### 0.2 Contrato de cenário (lado da view)

- **Sem `children[0]`.** `_disposeScenery()` chama `userData.dispose()` se existir; senão percorre o grupo e descarta
  geometrias, materiais e as texturas deles, sem tocar nas texturas compartilhadas do render nem nos uniformes de `env`.
- **Espelhamento.** `scale.x = 1` quando `userData.geographic`; senão `scale.x = side` (cenário antigo). Aplicado em
  `setBeach` e em `setRide`. `position.z = shoreZ` nos dois casos.
- **Opções.** `buildScenery(beach, env, { res, sand, nivel, hour })`.
- **Por quadro.** `userData.update(dt, ctx)` com `ctx = { time, hour, wind: { offshore, lateral }, camera }`; o objeto
  `ctx` é reutilizado (nada alocado por quadro).
- **Reconstrução.** Só em `setBeach` e quando o nível de qualidade muda (`_applyLevel`).
- **`setCamera('praia')`.** Vista do line-up para a areia, lenta (deriva lateral de ±5 m, balanço de quem está sentado
  na prancha, a lente sobe quando a ondulação passa por baixo). Usa `userData.lineup { x, z, lookX, lookY, lookZ, fov }`
  em coordenadas geográficas; aceito também `lineup.y` (altura do olho, padrão 1,5 m) — é extra, fora do contrato.
  Sem `lineup`: x = 0, a `min(260 m, 0,8 × distância inicial da praia)` da linha d'água, olhando 25 m areia adentro a
  5 m de altura, fov 44° (paisagem) ou 62° (retrato). Entrar e sair do modo é corte seco.
- `advance()` não aborta mais quando não há onda: céu, cenário e a câmera `praia` continuam rodando.

Verificado na bancada com grupos de teste (onda para a direita, `side = −1`): geográfico → `scale.x = 1`, 5 chamadas de
`update` em 5 quadros, `ctx` completo; `praia` com `lineup` → fov 50, x ≈ 30, z = −120 m da linha d'água; `dispose()`
chamado uma vez; grupo sem `dispose` e não geográfico → `scale.x = −1`, 2 geometrias e 2 materiais descartados; troca de
nível reconstrói o cenário. **Não testei com o cenário novo de verdade** (ele ainda não existia quando terminei).

### 0.3 Governador (lógica final)

`Governor.frame(dt)`, alvo 16,7 ms:

1. **Pico isolado não conta.** Um quadro acima de 400 ms é ignorado (aba voltando do segundo plano). Dois seguidos já
   são desempenho: entram na média limitados a 400 ms.
2. Depois de trocar de nível ignora **0,8 s ou 30 quadros, o que acabar primeiro** (antes eram só quadros: a 5 qps
   seriam 6 s de cegueira).
3. Média móvel **ponderada pelo tempo do quadro** (`alpha = min(0,5; 0,06 × ms/16,7)`).
4. A cada 0,5 s compara a média com o alvo:
   - acima de 2,0× → resolução direto para o piso do nível; já no piso, cai de nível na 2ª janela seguida;
   - acima de 1,5× → desce dois passos de resolução; acima de 1,16× → um passo; no piso, cai de nível na 4ª janela;
   - abaixo de 1,04× por `espera` segundos → sobe um passo de resolução e, no teto, um nível (a espera cresce a cada
     tentativa frustrada).
5. Piso de resolução por nível (`dprMin`): baixo 0,7, médio 0,85, alto 1,0. Em `baixo` no piso não há mais o que cortar.

Simulação em Node com tempos de quadro sintéticos (não é aparelho):

| Cenário | Resultado |
|---|---|
| 150 ms/quadro sustentado, partindo de `medio` | piso de resolução em 1,3 s; `baixo` em 2,5 s; piso do `baixo` em 3,9 s |
| 100 ms/quadro, partindo de `alto` | `medio` em 2,3 s; `baixo` em 4,6 s; piso em 5,9 s |
| 500 ms/quadro sustentado, partindo de `medio` | piso em 2,0 s; `baixo` em 4,0 s |
| 40 ms/quadro, partindo de `alto` | `medio` em 2,3 s; `baixo` em 4,6 s |
| 20 ms/quadro (1,2×), partindo de `medio` | um passo de resolução a cada 0,5 s; piso em 3,4 s; `baixo` em 5,4 s |
| 60 qps com um único pico de 2 s | nada muda |
| 60 qps com pico de 450 ms a cada 2 s | picos ignorados; não derruba nada |
| 60 qps estável por 40 s, partindo de `medio` | sobe para `alto` em 6,5 s e depois a resolução, devagar |

Antes da correção, qualquer quadro acima de 120 ms era descartado: nos quatro primeiros cenários o nível nunca caía.

### 0.4 Custo de fragmento por pixel de água

Contado no código-fonte do shader (`waterMaterial.js`), não medido em GPU.

| | `baixo` | `medio` | `alto` |
|---|---|---|---|
| Buscas de textura no fragmento | **3** (veios, marola, espuma) | **6** (+ veios largos, 2ª marola, 2ª espuma) | **8** (+ espuma que ferve, manchas de espuma solta) |
| Buscas no vértice (relevo da espuma) | 0 | 2 | 2 |
| Oitavas de ruído procedural por pixel | 0 | 0 | 0 |
| Laços no fragmento | nenhum | nenhum | nenhum |
| Avaliações de céu (`skyBase`, gradiente sem textura) | 2 (reflexo, névoa) | 2 | 2 |
| Manchas da sombra do surfista | 2 | 5 | 5 |
| `pow` / `exp` | 3 / 4 | 3 / 4 | 3 / 4 |
| Espuma solta no mar | não | sim (sem busca própria) | sim |

Todo o ruído vem de duas texturas 256² geradas na carga (cinco oitavas cada, pagas uma vez). Na rodada 1 eram 7 buscas
fixas + 2 condicionais em todos os níveis. O recorte da ponta do lábio reaproveita as buscas dos veios.
O que não sei: o peso real disso em GPU de celular. A malha continua sendo refeita na CPU a cada quadro (1–10 ms
medidos aqui por software), e isso não mudou nesta rodada.

### 0.5 Leitura da onda — o que foi feito e o que ainda não está bom

Olhei cada captura `render2-*` antes de entregar.

- **Veios subindo a face (1c).** Ruído esticado ~13× no sentido do fluxo, amostrado na coordenada presa à água: os
  veios sobem com a velocidade da própria onda. Modulam o corpo da água e inclinam a normal. Visíveis a 844×390 nos
  três níveis (`render2-bolso-2m2.png`, `render2-bolso-2m2-baixo.png`, folha do jogo real).
  *Fraco:* são retos e regulares demais — em alguns quadros leem como cortina plissada, não como água. Falta deriva
  lateral e variação de largura. Não aumentam perto do bolso tanto quanto deveriam (a força depende só da inclinação).
- **Base da onda (1d).** O plano em frente passa a espelhar a parede em vez do céu, até onde a altura local dela
  alcança, mais um vinco escuro em `u ≈ 0`. Lê bem de dia (`render2-bolso-3m.png`); no pôr do sol a faixa existe mas
  é sutil contra o plano já escuro.
- **Lábio (1a).** As listras saíram (vinham de um padrão esticado com limiar duro). A lâmina agora é água translúcida,
  mais clara que a parede, com dedos brancos só na borda que cai.
  *Fraco:* ainda é fino e tímido — em `render2-bolso-2m2.png` é uma faixa no canto, não uma cortina grossa caindo.
  Parte é geometria e câmera: a câmera de jogo deixa ~40% da largura atrás do surfista, então o lábio só entra em
  quadro com o surfista fundo no bolso (as duas capturas de bolso usam o surfista 3–4,5 m atrás do ponto de quebra).
  Engrossar a lâmina de verdade pede mexer na malha, o que não fiz nesta rodada.
- **Espuma (1b).** Silhueta irregular por relevo no vértice (escala com a altura da onda), terceira camada que ferve
  no `alto`, vãos azul-esverdeados entre os lóbulos, borra de espuma arrastada face acima onde a água está aerada,
  renda (não massa) atrás da onda (`render2-espuma.png`).
  *Fraco:* de perto os lóbulos parecem algodão/neve — falta granulação fina e borrifo saindo do topo da pilha. No pôr
  do sol a espuma fica lilás (cor do ambiente) e perde o branco. No `baixo` não há relevo: a pilha volta a ser lisa.
- **Luz (2).** Parede com luz quente atravessando ao amanhecer, manhã, tarde e pôr do sol; surfista com contorno e
  preenchimento que crescem em contraluz (`render2-face-por-do-sol.png`, `render2-face-amanhecer.png`, folha).
  *Fraco:* no pôr do sol a face ficou verde-menta luminosa, não dourada; o calor está mais no topo do que na parede
  inteira. No amanhecer ela é legível mas fria (verde-azulada): o brilho quente quase não aparece.
- **Prancha na água (3).** Espuma de contato analítica em volta do casco (cresce com velocidade, borda e carga; some
  no ar), leque proporcional a `rail`, `gforce` e velocidade — agora aparece spray na cavada, que antes não tinha.
  Conferido no jogo real com o personagem definitivo em 14 quadros de dois filmstrips (a maioria em folha de contato,
  escala 0,6): a prancha encosta na água, sem vão visível. Na bancada a espuma de contato ainda lê como uma mancha
  cinza macia ao lado da rabeta, não como água batida. *Não validei numericamente* a linha d'água, e não conferi aéreo, tubo nem floater no jogo real.
- **Vista `praia`.** Funciona (`render2-praia.png`), mas a marola repete em grade visível até o horizonte e, com a
  onda já passada, o primeiro plano pode cair sobre a esteira de espuma, que de tão perto é feia. O morro ao fundo é
  o cenário genérico atual.
- Corrigido no caminho: tracinhos azuis flutuando sobre a crista (a pele de cima do lábio refletia o zênite em ângulo
  rasante).

## 1. O que existe

| Arquivo | Papel |
|---|---|
| `view.js` | `GameView`: monta cena, liga onda → malha → materiais → câmera → efeitos. É a única porta de entrada do jogo. |
| `waveMesh.js` | Lençol único e contínuo (praia → raso → face → lábio → pele das costas → costas → mar aberto) reconstruído na CPU a cada quadro a partir de `wave.column/front/back`. Colunas num reticulado 1D tipo *clipmap* (denso perto do surfista). Vértice intercalado de 14 floats: posição, normal, `aA(qf,u,foam,thick)`, `aB(occ,aer,sheet,sig)`. |
| `waterMaterial.js` | Shader próprio da água: cor por profundidade/espessura, SSS no lábio, Fresnel com céu procedural, especular do sol, normais de detalhe que escorrem com a face (`qf`), interior de tubo escuro, sombra analítica do surfista, espuma (renda, lençol do lábio, pilha de espuma, espuma solta), franja rasgada na ponta do lábio (descarte), névoa, tonemapping ACES. |
| `particles.js` + `effects.js` | Partículas instanciadas na GPU, sem estado na CPU (buffer circular): gota, névoa, pedaço de espuma. Leque de curva, pluma da crista (vento), gotas do lábio, bola de espuma no tubo, impacto, respingo de pouso, leque de batida/decolagem. |
| `trail.js` | Rastro da prancha na face. |
| `sky.js` + `env.js` | Céu procedural (3 paradas de cor, disco/corona do sol, nuvens, estrelas), presets de hora, névoa, uniformes compartilhados por todos os materiais. |
| `scenery.js` | Cenário genérico por lista de elementos (`buildScenery`). |
| `camera.js` | `CameraRig`: jogo (paisagem/retrato), tubo, aéreo, replay (4), menu, tremor. |
| `quality.js` | Níveis `baixo`/`medio`/`alto` e governador adaptativo. |
| `placeholderSurfer.js` | Boneco provisório atrás da interface `{ group, update(state, dt) }`. |
| `textures.js` | Texturas de ruído/espuma geradas em tempo de carga (nenhuma requisição de rede). |

## 2. Assinatura pública final do `GameView`

```js
import { GameView, HORAS, QUALIDADE, VENTOS } from './render/view.js';

const view = new GameView(canvas, {
  quality?: 'auto' | 'baixo' | 'medio' | 'alto',   // padrão 'auto' (começa em 'medio' e o governador ajusta)
  adaptive?: boolean,
  antialias?: boolean,
  surfer?: { group: THREE.Object3D, update(state, dt): void },   // senão usa o boneco provisório
});

view.setBeach(beach, conditions)   // beach: item de src/data/beaches.js; conditions: { size, wind, tide, hour, side }
view.setRide(ride)                 // objeto com { wave, state, side } (o Ride da simulação); define o lado e reinicia rastro/partículas/câmera
view.setSurfer(surfer)             // troca o modelo: { group, update(state, dt) }
view.setCamera('jogo' | 'tubo' | 'replay' | 'menu' | 'praia')
view.nextReplayCamera()            // → 'lateral' | 'perseguicao' | 'drone' | 'tubo' (cicla nessa ordem; corta seco)
view.setOptions({ quality?: 'auto'|'baixo'|'medio'|'alto', shake?: boolean })   // shake:false zera e desliga o tremor
view.setQuality(nivel)             // o mesmo que setOptions({quality})
view.onEvent(ev)                   // eventos de ride.drainEvents(): efeitos + tremor
view.update(dtReal)                // advance + render (um quadro)
view.advance(dtReal); view.render()   // as duas metades, para quem quer separar
view.resize()                      // chamar em resize/orientationchange
view.faceAxesOnScreen(out?)        // → { line:{x,y}, up:{x,y} } direções na tela (pixels, y para cima) de "descer a linha" e "subir a face"
view.stats()                       // { nivel, dpr, escala, vertices, verticesMax, colunas, faixas, triangulos, drawCalls, malhaMs, particulas, emaMs }
view.dispose()
// campos úteis: view.rig (CameraRig; view.rig.params afina o enquadramento), view.camera, view.scene, view.side, view.time
```

`setBeach` lê:
- `conditions.hour` (sinônimo `hora`) ∈ `amanhecer | manha | meio-dia | tarde | por-do-sol | noite` (+ `nublado` como extra). Valor desconhecido cai em `manha`. Sem hora, usa `beach.bestHour`.
- `conditions.wind` ∈ `terral | sem-vento | lateral | maral` (tabela `VENTOS`). `conditions.terral` numérico ainda sobrepõe o vento de terra, se vier.
- O lado da onda **não** vem de `conditions.side`: vem de `setRide(ride)` (`ride.side` ou `ride.state.side`, ±1) e espelha a cena (`X_mundo = side·s`). `conditions.size` e `conditions.tide` também não são lidos pelo render.
- `beach.scenery.water = { shallow:'#hex', deep:'#hex', clarity:0..1 }` e `beach.scenery.sand = '#hex'` (sRGB → linear). `beach.agua` não é mais lido.
- `beach.cenario` (lista de elementos) se existir e não for vazia; senão o cenário genérico. Elemento nulo ou de tipo desconhecido é ignorado.

Eventos tratados em `onEvent`: `takeoff` (respingo + câmera salta para o enquadramento), `turn` (leque proporcional a `power`, tremor leve), `lip`/`launch` (leque grande jogado para trás), `land` (respingo + tremor conforme `quality`), `wipeout` (impacto + tremor forte), `tubeOut` (cuspida). `pump`, `turnEnd`, `floaterIn/Out`, `tubeIn`, `end` não têm efeito próprio.

### O que cada preset de hora muda

Todos mudam: elevação/azimute/cor/intensidade do sol, três cores do céu (horizonte, meio, zênite), brilho em volta do sol, luz ambiente, cor de fundo e de espalhamento da água (multiplicadas pela cor da praia), cor e força do SSS do lábio, cor da espuma, cor da névoa, exposição e nuvens.

| Preset | Sol (elevação, intensidade) | Céu / clima | Água e lábio |
|---|---|---|---|
| `amanhecer` | 4°, rosa, fraco (2,6) | rosado, nuvens 0,44, névoa média | SSS moderado (0,42) |
| `manha` | 15°, dourado claro (3,3) | nuvens 0,34; é o padrão quando a hora é desconhecida | referência de cor da água |
| `meio-dia` | 58°, quase branco (3,4) | menos nuvens (0,30) e menos névoa de todos | especular mais curto (sol alto) |
| `tarde` | 8,5°, alaranjado (3,1) | nuvens 0,50 acesas de laranja | lábio aceso contra o sol |
| `por-do-sol` | 6°, laranja, o mais forte (3,8), quase de frente para a câmera | nuvens 0,55, laranja/magenta | contraluz: SSS mais forte de todos (0,62, verde-dourado); a face fora do lábio fica escura |
| `noite` | "sol" = refletores da praia, vindo de terra (azimute 198°, 21°), frio (1,7) | quase preto, estrelas, sem disco solar | água escurecida (×0,5) com brilhos frios; termo extra de luz frontal (0,36) para a parede continuar legível; exposição 1,18 |
| `nublado` (extra) | 48°, difuso e fraco (0,55) | céu fechado (nuvens 1,0), névoa mais densa de todos | mar leitoso, pouco especular |

### Vento (`VENTOS`)

| Vento | Pluma da crista | Superfície | Espuma solta |
|---|---|---|---|
| `terral` | forte, soprada para trás (4,2 m/s contra a onda) | lisa (ondulação fina 0,30) | pouca |
| `sem-vento` | fraca | espelho (0,24) | mínima |
| `lateral` | média, deitada de lado (4,5 m/s ao longo da onda) | mexida (0,52) | média |
| `maral` | nenhuma (crista esfarelada) | picada (0,70) | mais |

### Ponto de extensão do cenário

`src/render/scenery.js` e `src/render/scenery/**` passaram a ser de outro agente na rodada 2. O que a view espera e
oferece está em `docs/CENARIO-CONTRATO.md`; o lado da view está descrito na seção 0.2.

## 3. Câmera de jogo (resposta à crítica de enquadramento)

O enquadramento antigo era aberto e de frente (surfista ~15%, onda ~12% da altura). Foi refeito e agora é resolvido por **frações de tela**: escolhe-se quanto da altura o surfista ocupa, a distância sai daí.

- Lente **baixa e perto**: 0,55 m + 0,45·H_local acima da base da onda (1,0 m numa onda de 1 m; 1,7 m numa de 2,5 m), a ~9–10 m do surfista em paisagem. A crista passa do horizonte.
- Base da onda no terço inferior (≈ 74% da altura quando o surfista está na base).
- Surfista a ~40% da largura contados do lado da espuma; ~60% da tela é a seção à frente.
- A distância escala com a altura local da face (suavizada), com piso e teto no tamanho do surfista.
- Velocidade alta: +10% de recuo, +3° de FOV, 4° a mais de giro para a frente. Aéreo: abre até +30% e sobe com o surfista. Tubo: só entra depois de ~0,2 s coberto.
- Retrato: FOV vertical 56°, câmera atrás e do lado da praia olhando a linha (60°), 10° de inclinação.
- iPad deitado (proporção 1,44) cai numa mistura contínua entre os dois.

### Medições (capturas `docs/capturas/render-camera-*.png`)

Medido por projeção na tela (`window.__measure()` na bancada). "Surfista" = silhueta real do boneco provisório com prancha. "Face" = base → lábio na coluna do surfista. "Parede" = faixa de onda visível no quadro. "À frente" = metros de crista visíveis adiante do surfista.

| Captura | H local | Surfista | Face | Parede | Surfista em x (do lado da espuma) | Base em y | À frente |
|---|---|---|---|---|---|---|---|
| paisagem-1m (844×390) | 1,01 m | 22,4% | 16,2% | 17,9% | 40% | 76% | 15 m |
| paisagem-2m5 | 2,52 m | 22,1% | 51,1% | 59,3% | 40% | 93% | 16 m |
| paisagem-cavada-1m4 (bot, Arpoador) | 1,46 m | 26,6% | 21,4% | 22,8% | 39% | 74% | 14,5 m |
| paisagem-aereo (bot) | 2,06 m | 20,4% | 32,5% | 32,9% | 37% | 89% | 15 m |
| retrato-1m (390×844) | 1,01 m | 12,5% | 8,2% | 42,0% | centro | 69% | 18 m |
| retrato-2m5 | 2,52 m | 12,7% | 21,7% | 55,0% | centro | 78% | 19,5 m |
| retrato-cavada-1m4 (bot) | 1,46 m | 14,6% | 11,6% | 31,1% | 58% | 65% | 17 m |
| retrato-aereo (bot) | 2,06 m | 8,7% | 15,6% | 45,9% | centro | 87% | 15,5 m |
| ipad-1m (1180×820) | 1,01 m | 19,2% | 14,8% | 25,5% | 44% | 77% | 16,5 m |
| ipad-2m5 | 2,52 m | 18,9% | 43,4% | 50,1% | 43% | 93% | 17 m |

As quatro linhas "1m/2m5" usam o surfista roteirizado no meio da face, 5 m à frente do curl. As linhas "bot" são ondas simuladas de verdade.

Ao longo de ondas inteiras com bots (amostra a cada 0,1 s, quadros de tubo fora):

| Onda | Surfista mín–máx (média) | Face mín–máx (média) | À frente (mínimo) | Quadros com surfista cortado |
|---|---|---|---|---|
| cutback, 2,0 m, paisagem | 23,6–27,1% (24,7%) | 31,9–37,2% (36,2%) | 12,5 m | 0 |
| cavada+batida, 1,4 m, paisagem | 18,0–34,0% (27,7%) | 10,7–24,4% (17,1%) | 13 m | 0 |
| aéreo, 2,0 m, paisagem | 16,9–30,6% (22,6%) | 16,0–34,8% (23,1%) | 13 m | 0 |
| cutback, 2,0 m, retrato | 10,1–11,3% (10,6%) | 15,6–18,2% (17,7%) | 12,5 m | 0 |
| cavada+batida, 1,4 m, retrato | 8,0–15,7% (13,1%) | 5,9–12,5% (9,2%) | 13 m | 0 |
| cutback, 2,0 m, iPad | 18,5–21,2% (19,5%) | 27,9–32,7% (31,7%) | 13 m | 0 |

Suavidade: aceleração máxima da câmera (absoluta, a 60 quadros/s simulados) de ~21 m/s² em manobras e ~50 m/s² durante o travelling de entrada no tubo (≈ 0,8 s, sem corte). Não há corte seco no modo jogo, exceto no `takeoff` (início da onda) e em `nextReplayCamera()`.

### O que não fecha com as metas pedidas

1. **Face 45–55% com surfista 18–24% não é geometricamente possível em onda pequena.** Na mesma profundidade, `face% ≈ surfista% × H_local / 1,7 m`. Com o surfista em 24%, uma face de 1 m dá ~14–16% e uma de 1,35 m dá ~19–21%. A meta de face só fecha a partir de ~2,5 m, e mesmo assim só quando o surfista está na face (a câmera o acompanha em profundidade e a base fica mais perto da lente): 51% no meio da face, 32–37% quando ele está na base. Mantive o teto do surfista (24% nominal) e deixei a onda pequena do tamanho que ela é. Se a direção preferir onda maior com surfista maior, o botão é `view.rig.params.surferMax` (ex.: 0,30 → por estimativa, face de 1,35 m ≈ 26% e ~3 m a menos de leitura à frente; não testei).
2. **Retrato: face ≥ 30% na coluna do surfista não foi atingida** (8–22%); pela mesma conta exigiria H ≥ 4 m. O que enche a tela em retrato é a parede em perspectiva (31–55% da altura).
3. **Leitura de 2–3 s à frente fica em ~1,7–2,3 s.** Com o surfista em 22–24% da altura cabem 15–16 m de crista à frente em paisagem; a 7–9 m/s isso é ~1,7–2,3 s. No pior quadro medido nas ondas simuladas couberam 12,5 m (~1,4 s a 9 m/s). Para chegar a isso girei o eixo da câmera 13° para a frente em vez de "olhando de volta": a câmera continua do lado da praia e ~1 m à frente do surfista, mas com o eixo voltado para trás (testei +22°) só cabiam 8,5 m. É `params.yaw`. Medido: +22° → 8,5 m; −13° → 15–16 m. Estimado por conta, não medido: +12° ≈ 10 m, 0° ≈ 12 m, −20° ≈ 19 m.
4. **O tamanho do surfista oscila em manobra radical em onda pequena** (18–34% na silhueta): na cavada ele vem para perto da lente e a prancha em pé aumenta a silhueta. A média fica em 23–28%.
5. Com o surfista no meio de uma face de 2,5 m a base da onda desce para ~93% da altura; quando ele desce, a câmera recua junto (seguimento de 75% em profundidade, mais lento que o resto) e a base volta para ~74%. Esse "respiro" não foi avaliado por uma pessoa jogando.

Afinação em `view.rig.params` (pares `[retrato, paisagem]`): `surferMax`, `surferMin`, `faceGoal`, `fov`, `yaw`, `yawSpeed`, `surferX`, `baseY`, `camHeight0`, `camHeightH`, `pitchPortrait`, `surferYPortrait`, `aspect0`, `aspect1`. Na bancada: `?yaw=&fov=&surfer=&camh=&yawp=&fovp=&pitchp=`.

### Outros modos

- `tubo` (automático no modo jogo ou forçado): lente na boca do canudo, ~5 m à frente, olhando para dentro; FOV 60° (74° em retrato).
- `replay`: `lateral` (baixa, na água), `perseguicao` (por trás), `drone` (alto), `tubo` (lateral + entrada no canudo quando coberto).
- `menu`: plano aberto e lento; na captura em paisagem o surfista fica a ~59% da largura e ~40% da altura, com os dois terços de baixo e o lado esquerdo calmos para a interface. Em retrato não conferi a imagem.

## 4. Orçamento (medido; Chromium headless por software, 844×390, DPR 1)

| Nível | Vértices da malha (uso / teto do buffer) | Colunas × faixas | Triângulos na cena | Reconstrução da malha na CPU | Partículas (capacidade) | DPR máx. |
|---|---|---|---|---|---|---|
| `alto` | 28,6–31,6 mil / 37 935 | 212–234 × 135 | 98–104 mil | 3,2–10,4 ms | 5000 | 2,0 |
| `medio` | 13,7–14,5 mil / 18 706 | 146–154 × 94 | 54–55 mil | 1,8–3,0 ms | 3000 | 1,6 |
| `baixo` | 6,9 mil / 9 045 | 103 × 67 | 29 mil | 1,1–1,8 ms | 1500 | 1,25 |

- **Draw calls: 14 no total**, sendo 5 da camada de render (céu, lençol de água, cenário, partículas, rastro) e 9 do boneco provisório. 6 programas de shader, 3 texturas, nenhum render target, nenhuma passada de pós-processamento (vinheta e tonemapping dentro dos materiais).
- O tempo de reconstrução da malha é uma média móvel medida numa máquina compartilhada; variou até 3× entre execuções com a mesma cena. Vale como ordem de grandeza.
- Os caminhos quentes (malha, câmera, partículas) foram escritos sem alocação por quadro; eventos alocam objetos pequenos. Não fiz perfil de memória para confirmar.
- O custo de fragmento do shader da água (tela cheia de água com a câmera nova) **não foi medido em GPU real**. É o maior risco de desempenho em aparelho; o nível `baixo` desliga o relevo de espuma e reduz o DPR.

## 5. Limitações e o que está feio (e por quê)

- **Pilha de espuma** parece uma plataforma lisa de neve vista de cima (replay `drone`): é o mesmo lençol com máscara branca, sem volume nem borbulha. Falta relevo turbulento e borda quebrada.
- **Lençol do lábio**: ainda tem listras de "cortina" e a franja da ponta é serrilhada em alguns ângulos. Tentei deixá-lo vítreo (menos branco); piorou a leitura do tubo e foi revertido.
- **Espuma solta** virava mancha de camuflagem na face com a câmera próxima; agora só aparece no raso e no mar aberto, onde ainda se veem manchas difusas de cima.
- **Pôr do sol**: céu e contraluz bonitos, mas a face fora do lábio fica verde-oliva escura. **Nublado**: mar leitoso.
- **Cenário**: morros genéricos, pouco detalhe, mesma silhueta em todas as praias.
- **Boneco provisório** é um manequim de 9 malhas; o modelo de `src/render/surfer/` não foi integrado (estava marcado como provisório). Entra por `new GameView(canvas, { surfer })` ou `view.setSurfer()`.
- **Retrato** lê como rampa vista de cima mais do que como parede: é o preço de caber a seção à frente numa tela estreita.
- Costuras, normais invertidas e z-fighting foram verificados nas primeiras rodadas (malha única, sem emendas); não refiz essa varredura depois das últimas mudanças de câmera.
- Captura `render-espuma-*` mostra o lábio desabando ao lado do surfista, não um close da pilha de espuma.

## 6. Notas para a integração

- A simulação mudou por baixo durante o trabalho (linhas do tempo dos bots mudaram entre execuções); as capturas com bot valem para a versão do dia.
- `sim/wave.js` não foi tocado. Nenhum pedido de mudança de contrato.
- A bancada (`dev/render.html`) aceita `bot=`, `praia=`, `hora=`/`hour=`, `wind=`, `cam=`, `replay=`, `q=`, `t=`, `side=`, e expõe `__step(n)`, `__goto(t)`, `__measure()`, `__stats()`, `__nextReplay()`.
- O servidor da bancada que eu mantinha em segundo plano (porta 5181) foi encerrado pelo limite de tempo da tarefa; as últimas capturas usaram um servidor estático temporário sobre `dist-render/`.

## 7. Capturas (`docs/capturas/`)

Paisagem 844×390: `render-ombro-paisagem`, `render-parede-paisagem`, `render-spray-paisagem`, `render-tubo-paisagem`, `render-espuma-paisagem`, `render-por-do-sol-paisagem`, `render-noite-arpoador-paisagem`, `render-amanhecer-paisagem`, `render-maral-macumba-paisagem`, `render-lateral-nublado-paisagem`, `render-menu-paisagem`, `render-replay-lateral`, `render-replay-perseguicao`, `render-replay-drone`, `render-replay-tubo`, `render-qualidade-medio`, `render-qualidade-baixo`.

Retrato 390×844: `render-ombro-retrato`, `render-parede-retrato`, `render-spray-retrato`, `render-tubo-retrato`, `render-espuma-retrato`, `render-por-do-sol-retrato`, `render-menu-retrato`.

Câmera: `render-camera-{paisagem,retrato,ipad}-{1m,2m5}`, `render-camera-{paisagem,retrato}-cavada-1m4`, `render-camera-{paisagem,retrato}-aereo`.

Nem todas as 34 foram inspecionadas uma a uma depois da última mudança de câmera; as que conferi visualmente nesta rodada final: câmera paisagem-2m5, paisagem-cavada-1m4, retrato-2m5, retrato-cavada-1m4, ipad-2m5, tubo-paisagem, espuma-paisagem, menu-paisagem.

### Rodada 2 (`render2-*`, 844×390)

| Arquivo | O que mostra |
|---|---|
| `render2-bolso-2m2.png` | Bolso com lábio, onda de 2,2 m, nível `alto` (bancada, boneco provisório). |
| `render2-bolso-2m2-baixo.png` | O mesmo quadro no nível `baixo` (3 buscas por pixel). |
| `render2-bolso-3m.png` | Bolso com lábio, onda de 3 m. |
| `render2-espuma.png` | Pilha de espuma de perto. |
| `render2-face-por-do-sol.png` | Face no pôr do sol (Arpoador), cavada → batida. |
| `render2-face-amanhecer.png` | Face ao amanhecer. |
| `render2-praia.png` | Vista `praia`, sem `lineup` (enquadramento padrão). |
| `render2-jogo-cavada-batida-folha.png` | Folha de contato do jogo real, personagem definitivo, robô `bottomLip`, Arpoador, pôr do sol. |
