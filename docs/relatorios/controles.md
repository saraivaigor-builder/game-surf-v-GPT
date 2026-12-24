# Controles — relatório do módulo de entrada

Área: `src/input/**`, `dev/input.html`, `dev/input.entry.js`, `tests/e2e/input-*.cjs`, `docs/GUIA-DE-CONTROLES.md` e este relatório.

## 1. Resumo

- **Rodada 3 (24/12, tarde).** O flip passou a pedir o segundo dedo (regra da física) e os gestos, os testes e o guia foram refeitos em volta disso; a pausa que abria com toque nascido fora do botão (QA-39) foi corrigida e varrida pixel a pixel; o jogo congelado sem evento de volta acorda com um toque (QA-14); `input.active` é público. Tudo na **seção 11**, que vale no lugar do que as seções 1 a 10 dizem sobre flip, pausa e números de teste.
- O módulo está pronto e já ligado ao jogo (`src/app/boot.js` e `src/app/game.js` usam a API abaixo).
- **Rodada 2 (24/12, 01:35–02:30 UTC).** O esquema Direção passou a ler o arrasto nos eixos da face **como aparecem na tela** (opção nova `getAxes`). Corrige o defeito de retrato: com a câmera final, arrastar para cima mandava o surfista quase de lado. **Falta a direção passar `getAxes` em `src/app/boot.js`** (seção 3); enquanto isso o jogo se comporta como antes.
- Suíte do módulo: **131 testes, 131 passam, 0 falham** na rodada 3 (seção 11.7). Na rodada 2 eram 106 (24/12, 02:24–02:26 UTC; seção 7). Eram 92; os 14 novos são dos eixos de tela.
- A física continua mudando (última alteração vista: 02:02 UTC). Catorze testes dependem dela. Desde esta rodada eles leem as constantes da física e usam um oráculo, em vez de números fixos (seção 7).
- O defeito da versão anterior (todo toque abria o menu de pausa) não tem caminho de código para acontecer: a pausa por toque só existe dentro do botão de pausa, e o módulo não usa `click` nem `setPointerCapture` (seção 2).
- Esquema padrão: **Direção**, com papéis de dedo livres. Confirmado pela direção na rodada 2 (seção 5).
- **Tudo foi testado em Chromium 159 sem tela, com emulação de toque. Nada foi testado em aparelho físico nem em Safari/WebKit.** A seção 9 lista o que só uma pessoa com um iPhone na mão pode validar.

## 2. O defeito da versão anterior e por que ele não pode voltar

Causas prováveis do defeito: `click` delegado no documento somado a `setPointerCapture` (webviews disparam um clique de compatibilidade em outro alvo), reação a `blur` da janela, e `resize` da barra de endereço no meio do gesto. A arquitetura remove cada uma delas, em vez de filtrar o sintoma.

| Causa | O que o módulo faz |
|---|---|
| Clique de compatibilidade cai no botão de pausa | O evento `pause` por toque sai de um único lugar: `src/input/pause.js`, com ouvintes de `touchstart/touchmove/touchend/touchcancel` presos **no próprio botão**. Em Touch Events, todos os eventos de um toque vão para o elemento onde o toque começou. Um dedo que começa na área de jogo nunca entrega evento ao botão, por onde quer que passe. |
| `click` em qualquer lugar | Não há nenhum ouvinte de `click` que faça algo. O único tratamento de `click` é o que o mata (`src/input/guard.js`): na fase de captura da janela, sempre sobre a superfície e o botão de pausa, e em toda a página enquanto a partida está ativa. |
| `setPointerCapture` | Não é usado. Pointer Events servem só ao mouse (`pointerType === 'mouse'`). |
| `blur` | Solta teclas e mouse (o `keyup` pode se perder). Não pausa, não congela, não mexe em dedos. |
| `resize` / `orientationchange` | Emitem `layout`. A partida segue. O centro flutuante só é reancorado em rotação de verdade. |
| Segundo plano | `visibilitychange` oculto, `pagehide` e `freeze` emitem `freeze`; a volta emite `thaw`. Nenhum deles emite `pause`. |

`emit('pause')` aparece uma vez no código (`InputManager._emitPause`) e tem três chamadores: o botão de pausa (toque ou mouse que começa e termina dentro dele), o teclado (Esc, P) e o gamepad (Start).

Outras garantias da camada de toque:

- Touch Events com `passive: false` e `preventDefault()` em todos os eventos da superfície: sem rolagem, sem puxar-para-atualizar, sem zoom de toque duplo, sem eventos de mouse de compatibilidade.
- Cada dedo é seguido pelo `identifier`. O papel (direção, ação) é fixado no contato e não muda quando os dedos se cruzam.
- `touchcancel` solta só o dedo cancelado.
- Um dedo que começa no botão de pausa nunca vira dedo de jogo.
- Pinça (`gesture*` do WebKit e `touchmove` com dois dedos), menu de contexto, seleção, arrastar imagem e roda do mouse são bloqueados sobre o jogo.

## 3. API final

```js
import { InputManager } from './input/index.js';

const input = new InputManager(surfaceEl, {
  getState,        // () => estado do surfista ou null
  getSide,         // () => +1 ou −1: lado da onda (sinal de +s na tela com a câmera lateral)
  getAxes,         // () => { line: {x, y}, up: {x, y} } ou null: eixos da face na tela (opcional; ver abaixo)
  settings,        // parcial; ver src/input/settings.js
  pauseButtonEl,   // opcional; pode vir depois por setPauseButton
  feedback, feedbackParent, feedbackZIndex,   // retorno visual
  win, doc,        // para testes
});

input.intent();            // { steerX, steerY, action } — quantizado em 1/127, |v| ≤ 1
input.on(type, cb);        // devolve a função que remove o ouvinte
input.setEnabled(bool);    // falso: Intent neutro e cliques dos menus liberados
input.reset(hard);         // nova onda; hard = ignora o que está pressionado
input.setScheme('direcao' | 'borda' | 'umtoque');
input.updateSettings({...});
input.setPauseButton(el);
input.debug();             // bancada e testes; aloca
input.destroy();
input.counts;              // { pause, freeze, thaw, layout }
```

| Evento | Dados | Quando |
|---|---|---|
| `pause` | `{ source: 'touch' \| 'mouse' \| 'keyboard' \| 'gamepad' }` | Só pelos três caminhos da seção 2 |
| `freeze` | `{ reason }` | Página oculta |
| `thaw` | `{ reason }` | Página visível de novo |
| `layout` | `{ width, height, landscape, rotated, reason }` | Tamanho ou orientação mudou |
| `firstTouch` | `{ device }` | Primeiro gesto do jogador (destravar áudio) |
| `gesture` | `{ device }` | Fim de cada gesto |

Convenção do Intent: `+steerX` segue a linha (para onde a onda corre), `+steerY` sobe a face.

No Direção (toque e mouse), o módulo converte tela → face com os eixos de `getAxes()`: resolve `arrasto = a·linha + b·sobe` (base não ortogonal, inversa 2 × 2); `a` vira `steerX` e `b` vira `steerY`. Sem eixos válidos vale a câmera lateral: `steerX = side · dx`, `steerY = −dy`.

### `getAxes`: os eixos da face na tela (rodada 2)

```js
getAxes: () => ({ line: { x: number, y: number }, up: { x: number, y: number } } | null)
```

- `line` é a direção, na tela, de "descer a linha" (+s). `up` é a de "subir a face". Coordenadas de tela com **x para a direita e y para cima**. É exatamente o que `view.faceAxesOnScreen()` devolve.
- O comprimento dos vetores não importa: o módulo normaliza.
- Pode devolver sempre o mesmo objeto. O módulo copia os números na hora e não guarda a referência.
- É chamada no começo de cada gesto de direção e uma vez por `intent()` enquanto um dedo (ou o mouse) dirige. Sem dedo dirigindo, nunca.
- Vale a câmera lateral de `getSide()` quando: a opção não foi passada; ela devolve `null`; algum vetor é nulo ou não é número; os dois eixos estão a menos de ~17° de paralelos (|seno| < 0,3); `getState()` devolve `null` (fora da onda); ou o ajuste `screenAxes` está desligado.
- `getSide()` continua obrigatório: serve ao teclado, ao gamepad, ao Um toque, aos gestos no ar e à reserva acima.

Ligação que testei numa cópia de rascunho do projeto (`src/app/boot.js` é da direção; não mexi no arquivo):

```js
const axesOut = { line: { x: 1, y: 0 }, up: { x: 0, y: 1 } };
const input = new InputManager(o.touch, {
  getState: () => (game && game.run && game.run.kind === 'live' ? game.run.ride.state : null),
  getSide: () => (game && game.run ? game.run.ride.side : 1),
  getAxes: () => (game && game.run && game.run.kind === 'live' ? raw.faceAxesOnScreen(axesOut) : null),
  feedbackParent: o.touch.parentElement || undefined,
});
```

Dois cuidados nessa ligação. Passar um objeto reaproveitado: sem argumento, `faceAxesOnScreen()` cria um objeto novo a cada chamada. E devolver `null` fora da onda ao vivo: sem onda, `faceAxesOnScreen()` devolve (1, 0) e (0, 1), que é a base de uma esquerda. (O módulo já ignora a câmera quando `getState()` devolve `null`, então a segunda é só cinto e suspensório.)

Acréscimos em relação ao pedido, todos aditivos: evento `gesture`, campo `rotated` em `layout`, `reset(hard)`, `setPauseButton`, `destroy`, `counts`, opções de retorno visual, `packIntent`/`unpackIntent`. `intent()` devolve sempre o mesmo objeto: quem guarda precisa copiar os campos (o `IntentLog` do app já copia).

Cada esquema é uma função pura `scheme.map(touches, surferState, settings, env?, out?)` e roda fora do gerenciador (testado em `input-unit.cjs`).

Ajustes principais (`src/input/settings.js`): `scheme`, `sensitivity` (0,4–2,5), `deadZone` (0,1), `curve` (1,35), `roles` (`'livre'` ou `'lados'`), `leftHanded`, `invertY`, `airRecenter`, `feedback`. A UI usa os nomes `grip` e `lefty`; o app já faz o mapeamento.

Ajustes novos da rodada 2, sem tela de opções (são para afinação): `screenAxes` (ligado; desligado = sempre câmera lateral, mesmo com `getAxes`) e `axesTau` (0,5 s: com que rapidez os eixos do gesto acompanham a câmera; 0 = colados na câmera; valor alto = congelados no começo do toque).

## 4. Os três esquemas

### Como cada um funciona

**Direção.** O ponto de contato vira o centro de um analógico flutuante. O polegar aponta, na tela, para onde o jogador quer ir: o arrasto é decomposto nos eixos da face vistos pela câmera (ver "Direção e a câmera", abaixo). Zona morta radial de 10% e curva de resposta de expoente 1,35. Raio automático: `clamp(0,165 · min(largura, altura), 52, 84) / sensibilidade` px. O centro acompanha o dedo além de 1,15 raio, então o polegar nunca "sai" do controle.

**Borda.** O arrasto horizontal gira a prancha em relação ao rumo atual: o comando aponta 90° à frente do bico, para o lado do arrasto. Voltar ao centro mantém a linha. No ar, comporta-se como o Direção. Só usa o eixo horizontal da tela, com qualquer câmera.

**Um toque.** Um dedo, sem arrasto. Segurar sobe a face (58° acima da linha, intensidade de 0,6 a 1 em 0,18 s); soltar desce (48° abaixo), com piso suave no pé da onda. Dois toques rápidos e segurar fazem o cutback. Depois de 1,6 s sem toque, a prancha volta à linha de descanso (u ≈ 0,44) e o comando fica neutro, entregando a linha ao simulador.

### Direção e a câmera: eixos da tela (rodada 2)

**O defeito.** A primeira versão do Direção supunha a câmera lateral: os lados da tela eram a linha, e "para cima" era a crista. A câmera final não é assim em retrato. Medidas da direção com `view.faceAxesOnScreen()` (ângulo na tela; 0° = direita, 90° = cima):

| Tela | Lado | "Descer a linha" | "Subir a face" |
|---|---|---|---|
| 844 × 390, paisagem | direita (−1) | 179° | 88° |
| 390 × 844, retrato | direita (−1) | 150° | 31–39° |
| 820 × 1180, retrato (iPad) | esquerda (+1) | 29° | 142–149° |

Em retrato, arrastar para cima mandava o surfista quase de lado (erro de ~55°). E os dois eixos nem são perpendiculares na tela: ficam a ~115° um do outro.

**A correção.** Com `getAxes`, o Direção (toque e mouse) resolve `arrasto = a·linha + b·sobe` e usa a direção de (a, b) como comando. A intensidade continua vindo do curso do polegar na tela, com a mesma zona morta, curva, raio e sensibilidade, igual em todas as direções. `invertY` troca o sinal de `b`. Com a base da câmera lateral a conta dá, bit a bit, o comando de antes (conferido com 8 000 arrastos ao acaso).

**Estabilidade.** A câmera respira e troca de modo (tubo). Para isso não dar tranco na prancha:

- A base é amostrada no começo de cada gesto: toque novo, dedo que volta a dirigir, recentragem. Nesses instantes o vetor do arrasto é zero, então trocar de base não muda o comando.
- Com o dedo na tela, a base segue a câmera devagar: filtro de primeira ordem com constante de 0,5 s (`axesTau`), cada eixo girando pelo arco mais curto. O passo usa o relógio real, limitado a 0,1 s por leitura.
- Se a câmera espelhar a face (o determinante da base troca de sinal), não há caminho suave: a base assume o valor novo de uma vez.
- No ar a base não segue a câmera.

Medido no gerenciador real, com relógio controlado, 60 leituras por segundo e o polegar parado apontando para a crista:

| Situação | Resultado |
|---|---|
| Corte de câmera que gira os dois eixos 30° | No quadro do corte o comando gira menos de 2,5°. Nenhum quadro gira mais de 1,8°. Em 0,5 s andou entre 50% e 75% do caminho; 4 s depois está a menos de 1,2° do alvo |
| Respiração: "subir" oscila ±4° a cada 2,6 s | O comando oscila 5,5° pico a pico. Colado na câmera (`axesTau: 0`) oscilaria 9,1°; congelado no toque (`axesTau: 60`), 0° |

O filtro tira trancos; não tira movimento lento. A respiração de 2,6 s passa com cerca de 60% da amplitude. Se em aparelho a prancha "nadar" com o polegar parado, as alavancas são um `axesTau` maior ou menos respiração na câmera.

**A câmera de verdade gira mais que a tabela.** Na sonda do jogo integrado (seção 7), amostrei `faceAxesOnScreen()` ao longo de uma onda, por posição do surfista na face. Em retrato, "subir a face" não fica numa faixa de 8°: gira dezenas de graus conforme o surfista está no pé ou no topo da onda (a tangente da face deita no pé e fica em pé perto do lábio).

| Tela (onda para a esquerda, +1) | "Linha" | "Subir", no pé (u < 0,2) | "Subir", no topo (u > 0,8) | "Subir", onda inteira |
|---|---|---|---|---|
| 390 × 844, retrato | 24–37° | 165–168° | 136–152° | 133–168° |
| 820 × 1180, retrato (iPad) | 14–36° | 139–160° | 106–114° | 106–160° |
| 844 × 390, paisagem | 0° ± 2° | 88–98° | 86–91° | 83–98° |

São poucas amostras (45, 16 e 34; o Chromium sem placa de vídeo desenha devagar), então as faixas valem como ordem de grandeza.

Pus esse comportamento no laço fechado: uma câmera de mentira em que "subir" gira com `u` nessas faixas, e um polegar "de olho", que aponta sempre para as mesmas duas direções da tela (onde a crista e a base aparecem com o surfista no meio da face) e não acompanha a câmera. Física das 02:02 UTC, 5 ondas:

| Câmera e polegar | `axesTau` | Bombadas | Idas e vindas | Gestos bruscos |
|---|---|---|---|---|
| Paisagem (referência) | — | 19,8 | 40,0 | 0 |
| Faixa do iPhone, polegar de olho | 0,5 s (padrão) | 19,0 | 38,4 | 0 |
| Faixa do iPhone, polegar de olho | 0 (colado na câmera) | 18,8 | 37,6 | **36** |
| Faixa do iPhone, polegar de olho | 60 s (congelado no toque) | 19,0 | 38,4 | 0 |
| Faixa do iPad, polegar de olho | 0,5 s (padrão) | 19,2 | 38,4 | 0 |
| Faixa do iPhone, polegar de olho, sem `getAxes` | — | 0,4 | 0,4 | 0 |

Duas conclusões. O mapeamento aguenta o giro real dos eixos: quem aponta "no olho" bombeia como em paisagem. E o filtro não é enfeite: colado na câmera, o comando de um polegar firme dá 36 gestos bruscos em 5 ondas pelo critério da física (a base gira depressa quando o surfista sobe e desce). Esse cenário virou teste (`input-sim.cjs`).

Sugestão para o render, que não depende de mim: avaliar "subir" num ponto fixo da face (por exemplo `u = 0,5`), ou como a corda do pé até o lábio, deixaria os eixos dependentes só da câmera e tiraria esse giro pela raiz.

**No ar: eixos fixos.** A direção pediu "o que for mais previsível para o polegar". Decidi que, no ar, flip e giro seguem os eixos do aparelho e não a câmera: puxar para a borda de baixo do aparelho é flip; arrastar para os lados é giro (o sentido vem de `getSide()`, como antes). Motivos:

1. O flip tem janela curta (os primeiros 0,45 s do voo) e a câmera se mexe justamente na decolagem. Não dá tempo de ler uma diagonal.
2. "Para baixo" no aparelho é a direção que o polegar acha sem olhar.
3. Giro e flip não são direções sobre a face da onda. Projetar os eixos da face não tem significado para eles.
4. É a mesma regra do Um toque, do teclado e do gamepad, e a mesma com o aparelho em pé ou deitado.

Com `airRecenter` (padrão), o gesto recomeça do zero na decolagem e no pouso, então a troca de base acontece com vetor nulo, sem salto. Com `airRecenter` desligado, o gesto que atravessa a decolagem mantém a base da câmera, congelada (trocar ali daria um salto lateral que a física leria como giro novo); um toque que nasce no ar usa a base fixa. Depois do pouso, a base volta a ser a da câmera daquele instante.

**Borda, Um toque, teclado e gamepad.** O sinal do Borda ("para a direita gira no sentido horário, como se vê na tela") dependia de `getSide()`. Agora, quando `getAxes` existe, vem do espelhamento da face na câmera (sinal do determinante da base). Nas três câmeras medidas os dois coincidem, então nada muda hoje. Um toque, teclado e gamepad não mudaram.

**O que a correção rende.** Laço fechado com a física real das 02:02 UTC: 5 ondas, lado direito, Direção, polegar roteirizado que aponta na tela para onde o rumo desejado aparece, câmera de retrato respirando.

| | Distância | Bombadas | Idas e vindas | Velocidade máxima | Quedas |
|---|---|---|---|---|---|
| Paisagem (câmera lateral) | 287,3 m | 19,8 | 40,0 | 11,1 m/s | 0 |
| Retrato, com `getAxes` | 287,9 m | 20,0 | 38,8 | 11,1 m/s | 0 |
| Retrato, sem `getAxes` (o defeito) | 214,7 m | 0,4 | 0,4 | 7,9 m/s | 0 |

Com `getAxes`, retrato rende o mesmo que paisagem e é idêntico nos dois lados da onda. Sem `getAxes`, o mesmo polegar não bombeia.

### Comandos no ar

A física (`src/sim/surfer.js` e `src/sim/constants.js`, como estavam às 02:02 UTC de 24/12) define o vocabulário:

- **Giro:** `steerX`. Tem de ser um gesto novo no ar: o comando precisa andar 0,35 de lado desde a decolagem, ou passar pelo neutro.
- **Backflip:** `steerY ≤ −0,7` com `|steerX| < 0,5`, mantido por 0,05 s, dentro da janela de comando (os primeiros 0,45 s do voo, ou 40% do voo previsto, o que for maior). A volta se ajusta ao voo que resta, de 0,65 a 1,05 s; se nem a mais rápida couber, a física emite um aviso. O gesto não vale nos primeiros 0,10 s do voo, e um comando que já esteja abaixo de −0,3 nesse intervalo fica travado até voltar acima de −0,3 (ver "O flip e o polegar rápido", nos riscos).
- **Grab:** ação segurada por 0,2 s. Segurada na hora do flip, encurta um pouco a volta mais rápida.

| | Direção | Borda | Um toque |
|---|---|---|---|
| Giro | Arrastar para o lado | Igual ao Direção | Arrastar para o lado, ou tocar de novo e segurar |
| Flip | Puxar para baixo na tela, no começo do voo (≥ 0,79 raio) | Igual ao Direção | Puxar o dedo para baixo (≥ 0,45 raio) |
| Grab | Segundo dedo | Segundo dedo | Segundo dedo |
| Parar o giro | Voltar ao centro ou soltar | Idem | Soltar |

`airRecenter` (ligado por padrão; aprovado pela direção na rodada 2): ao decolar e ao pousar, o ponto onde o dedo está vira o novo centro, e teclas e analógico só voltam a valer depois de soltos. Medido no simulador real, nas ondas em que o aéreo é alto: com `airRecenter`, o roteiro que puxa o polegar um raio para baixo faz o flip em todos os aéreos em que ele cabe; sem `airRecenter`, o mesmo movimento **não faz nenhum**, nem no Direção nem no Borda (o polegar parte de "para cima" e um raio não chega ao comando).

Consequência a aceitar: no Um toque, o dedo que decolou segurando não gira sozinho. O jogador arrasta esse dedo ou toca de novo. Depois do pouso também precisa tocar de novo para subir. Sem essa regra, segurar o dedo para sempre vira uma série de aéreos (medido: 5 decolagens em 16 s sem levantar o dedo).

### Comparação

Números do simulador real com **jogadores roteirizados** (5 ondas: parede/7, parede/21, dev/7, cavada/7, cavada/21; assistência 0,5). São médias de roteiros, não de pessoas: dizem que o esquema fala a língua da física, não que ele é gostoso de jogar.

**A tabela abaixo é da rodada 1, com a física das 01:21 UTC.** Não refiz todas as linhas. O que refiz com a física das 02:02 UTC está logo depois dela.

| | Direção | Borda | Um toque |
|---|---|---|---|
| Com ritmo: distância / bombadas / curvas | 283,7 m / 20,0 / 39,8 | 283,7 m / 19,2 / 37,4 | 283,7 m / 19,8 / 39,2 |
| Com ritmo: velocidade máxima / média | 11,1 / 7,2 m/s | 10,7 / 7,0 m/s | 11,4 / 7,8 m/s |
| Com ritmo: quedas em 5 ondas | 0 | 0 | 0 |
| Sem tocar: distância / bombadas / curvas | 283,7 m / 1,4 / 0,4 | igual | igual |
| Toques ao acaso: distância / tempo na onda | 29,7 m / 9,0 s | 34,6 m / 9,7 s | 33,1 m / 9,3 s |
| Roteiro de aéreos (24 s por onda): decolagens | 22 | 19 | 21 |
| Roteiro de aéreos: voo previsto médio (faixa) | 1,22 s (1,07–1,33) | 1,07 s (0,90–1,27) | 1,07 s (0,83–1,22) |
| Roteiro de aéreos: flips / quedas | 16 / 0 | 6 / 0 | 13 / 0 |
| Gesto brusco (rasgada) reconhecido pelo simulador | Sim | Sim | Nunca (de propósito) |

Roteiro de aéreos refeito com a física das 02:02 UTC (3 ondas de aéreo alto, 24 s cada, lado direito; o polegar espera 0,10 s depois de decolar e puxa um raio para baixo em 0,10 s):

| | Direção, paisagem | Direção, retrato com `getAxes` | Borda | Um toque |
|---|---|---|---|---|
| Decolagens | 14 | 14 | 12 | 13 |
| Voo previsto médio (faixa) | 1,28 s (1,11–1,33) | 1,27 s (1,12–1,33) | 1,12 s (0,88–1,21) | 1,18 s (1,07–1,27) |
| Decolagens em que a física aceitava o flip | 14 | 14 | 11 | 13 |
| Flips que o polegar fez | 14 | 14 | 11 | 13 |
| Pior pouso de flip (qualidade de 0 a 1) | 0,76 | 0,76 | 0,81 | 0,85 |
| Quedas | 0 | 0 | 0 | 0 |

Avaliação por critério. Onde digo "espero", é juízo de projeto, não medida.

| Critério | Direção | Borda | Um toque |
|---|---|---|---|
| Precisão | A maior: ângulo e intensidade diretos, em qualquer rumo | Boa para raio de curva; ruim para "ir para lá agora" | Baixa: dois rumos fixos, intensidade só pelo tempo |
| Curva de aprendizado | Curta, espero: é o analógico que todo jogador conhece | Longa, espero: o mesmo arrasto muda de efeito conforme o rumo da prancha | Mínima: segurar e soltar |
| Um dedo | Completo, menos ação e grab | Idem | Completo, menos ação e grab |
| Dois dedos | Segundo dedo = ação | Idem | Idem |
| Retrato | Bom com `getAxes`: polegar na metade de baixo, centro flutuante, aponta para a crista na diagonal. Sem `getAxes`, quebrado (seção acima) | Bom: só usa o eixo horizontal | O melhor: serve com uma mão |
| Paisagem | Bom: dois polegares, pegada "lados" disponível | Bom | Bom, mas desperdiça o segundo polegar |
| No ar | Completo e direto; os aéreos mais altos do roteiro | Igual ao Direção (troca de modelo mental ao decolar) | Completo, com gestos próprios para aprender; aéreos mais baixos (subida fixa a 58°) |
| Rasgada | Polegar de "sobe" a "desce" a ≥ 750 px/s (≥ 600 px/s com sensibilidade 1,5) | Inverter o arrasto no meio da curva a ≥ 1300 px/s (≥ 750 px/s com 1,5) | Não existe |

As velocidades da rasgada foram medidas no simulador em tela de 852 × 393 px CSS (raio de 65 px). Não sei se um polegar de verdade as alcança com conforto.

### Riscos de cada esquema

- **Direção.** O dedo cobre parte da tela (o centro flutuante atenua, não elimina).
- **Direção em retrato.** A crista aparece na diagonal, e o jogador precisa perceber isso. O roteiro "sabe" para onde apontar; uma pessoa lê a imagem. Não sei se a leitura é imediata. Além disso, com os eixos a ~115° na tela, o mesmo giro do polegar vale ângulos diferentes sobre a face conforme a direção: até 1,57 vez mais rápido. O "gesto brusco" que a física lê como rasgada pode então sair com um movimento do polegar até ~36% mais lento que em paisagem, em algumas direções. Nos roteiros de bombada não saiu nenhum por acidente (0 em 5 ondas, nas duas câmeras); com gente, não sei.
- **Direção: eixos sem perspectiva.** `faceAxesOnScreen()` entrega direções normalizadas. A conta é exata sobre cada eixo (para a crista, pela linha) e aproximada entre eles, porque ignora que um metro ao longo da linha e um metro face acima não ocupam o mesmo tanto de tela. Na prática o rumo pedido numa diagonal pode sair alguns graus diferente do que o polegar aponta. Para corrigir, a câmera teria de entregar os vetores com o comprimento de tela de um metro em cada eixo; o módulo hoje descarta o comprimento de propósito.
- **Borda.** É relativo à prancha: quando ela aponta para baixo, "direita" troca de sentido em relação à tela. Ao decolar, o esquema vira o Direção sem aviso. No topo da onda, manter o arrasto "para cima" sem velocidade deixa o comando perpendicular à prancha: uma versão anterior do meu roteiro ficou presa no lábio e caiu (cavada/21). Não testei o equivalente no Direção. O roteiro do Borda também decola mais baixo que o do Direção; não sei separar quanto é do esquema e quanto é do roteiro.
- **Um toque.** Sem rasgada e sem ajuste fino, o teto de habilidade é mais baixo. O toque duplo exige tempo certo (0,3 s). A regra "tocar de novo depois de decolar ou pousar" precisa ser ensinada. Com a subida fixa a 58°, os aéreos saem baixos e o flip cabe por pouco.
- **Todos: o flip e o polegar rápido.** Com a volta adaptável (0,65 a 1,05 s) o flip passou a caber em quase todos os aéreos altos do roteiro (tabela acima). O problema agora é outro: a trava dos primeiros 0,10 s do voo. Se o comando passar de −0,3 antes de 0,10 s de voo, o flip fica travado até o polegar **voltar** acima de −0,3. Um polegar rápido cai nisso. Medido com a física das 01:56–02:02 UTC, nas decolagens em que a física aceitava o comando ideal:

  | Quando o polegar começa a puxar | Duração do puxão (um raio) | Direção (paisagem e retrato) | Borda | Um toque |
  |---|---|---|---|---|
  | Na decolagem | 60, 100 ou 150 ms | 0 de 12–13 | 0 de 8 | 0 de 10 |
  | Na decolagem | 220 ms | 14 de 14 | 8 de 8 | 0 de 10 |
  | Na decolagem | 300 ms | 14 de 14 | 9 de 9 | 12 de 12 |
  | 50 ms depois | 60 ou 100 ms | 0 de 12–14 | 0 de 11 | 0 de 10 |
  | 50 ms depois | 150 ms ou mais | 14 de 14 | todas | todas |
  | 100 ms depois, ou mais | qualquer | todas | todas | todas |

  Ou seja: quem puxa junto com a decolagem, ou reage depressa, não faz o flip, e o jogo não avisa por quê (o aviso da física só existe para "sem altura"). Entendo o motivo da trava: o polegar que já vinha descendo na decolagem (batida atrasada, volta para a base) não deve virar flip por acidente, e o `airRecenter` zera o comando na decolagem mas não para o polegar. O custo é rejeitar também o flip deliberado de quem antecipa o gesto, que tende a ser o jogador mais habilidoso. É decisão da física e da direção; não contornei na camada de controles, porque seria esconder uma regra da física. Alternativas a pesar: encurtar `FLIP_ARM`; em vez de travar, aceitar o gesto que continuar mantido por mais tempo depois de `FLIP_ARM`; ou, no mínimo, dar retorno ao jogador quando o gesto é descartado.
- **Todos.** A sensação (raio, curva, zona morta) foi ajustada por conta e por roteiro. Ninguém jogou com o dedo.

## 5. Recomendação de esquema padrão

**Direção, com papéis livres** (primeiro dedo dirige, segundo é ação, em qualquer lugar da tela).

- É o único que dá ao jogador todos os graus de liberdade da física: rumo, intensidade, rasgada, flip e giro com o mesmo gesto, na água e no ar.
- É o modelo mental mais difundido em jogos de celular.
- Funciona com um polegar em retrato e com dois em paisagem, sem trocar nada.
- Nos roteiros, rendeu o mesmo que os outros com ritmo, não premiou toque ao acaso e fez os aéreos mais altos.

**Um toque** fica como opção acessível e para jogar com uma mão. **Borda** fica como opção avançada; eu não o mostraria no primeiro uso.

Esta recomendação se apoia em análise e em jogadores roteirizados. Ela precisa de confirmação com gente jogando em aparelho.

**Decisão da direção (rodada 2):** padrão confirmado — Direção com papéis livres; Um toque como opção acessível; Borda como avançado; `airRecenter` ligado.

## 6. Regras para a interface

### HTML e CSS

```html
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="format-detection" content="telephone=no">
```

```css
html, body {
  margin: 0; position: fixed; inset: 0; overflow: hidden;
  overscroll-behavior: none;
  touch-action: none;
  -webkit-user-select: none; user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  -webkit-text-size-adjust: 100%;
}
#app   { position: fixed; top: 0; left: 0; width: 100%; height: 100vh; height: 100dvh; }
#touch { position: absolute; inset: 0; touch-action: none; }          /* superfície de jogo */
#ui    { position: absolute; inset: 0; pointer-events: none; }        /* só os controles recebem toque */
.ui button { pointer-events: auto; touch-action: manipulation; }      /* sem zoom de toque duplo */
.lista-rolavel { overflow-y: auto; touch-action: pan-y; overscroll-behavior: contain; }
/* margens seguras: padding com env(safe-area-inset-*) no HUD e nos menus */
```

O módulo aplica sozinho na superfície e no botão de pausa: `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none`, realce de toque transparente. As regras de página acima continuam necessárias.

Conferi por leitura `public/index.html` e `public/css/mare-alta.css`: a página do jogo já segue essas regras. Falta apenas `minimum-scale=1` na meta de viewport (sugestão, não defeito).

### Integração

1. A superfície de jogo é um elemento dedicado (`#touch`), sem filhos interativos.
2. **Nenhum `click` no botão de pausa.** O módulo liga os toques nele. O estado pressionado vem em `data-pressed="true"` (o CSS do HUD já usa).
3. Durante a onda (`setEnabled(true)`), todo clique real é morto na captura da janela. Antes de abrir qualquer menu, chame `input.setEnabled(false)` (o app já faz). Um controle que precise de clique durante a onda leva o atributo `data-input-allow-click`.
4. Por 350 ms depois do fim de um toque de jogo ou no botão de pausa, cliques reais também morrem (clique atrasado de webview caindo no menu que acabou de abrir). Efeito colateral aceito: um botão de menu tocado nesse intervalo pede um segundo toque.
5. `freeze` congela simulação e áudio em silêncio; `thaw` retoma. Não abrir menu de pausa em `freeze`.
6. `getSide()` é o lado da onda: o sinal de +s na tela com a câmera lateral. `getAxes()` entrega ao Direção (toque e mouse) os eixos de verdade, com qualquer câmera (seção 3). Teclado, gamepad, Um toque e os gestos no ar usam só `getSide()`: se um dia existir uma câmera que mostre a linha correndo para o lado oposto ao de `getSide()`, esses quatro ficam invertidos e precisam de conversa.
7. O retorno visual (anel e ponto sob o dedo) é uma camada com `pointer-events: none`, desligável por `feedback: false`.

## 7. Testes

### Como rodar

```
node tests/e2e/input-all.cjs        # recompila dist-input, sobe a bancada em 5182 se preciso, roda tudo
node tools/build.mjs --dev --out dist-input --serve --port 5182   # bancada: http://localhost:5182/dev/input.html
```

Parâmetros da bancada: `scheme`, `side`, `roles`, `canhoto`, `sens`, `feedback`, `recenter`, `static`, `heading`, `trace`, `tall`, `ctl`.

Parâmetros novos da rodada 2: `axes=linha,sobe` liga uma câmera de mentira com os dois eixos em graus de tela (por exemplo `axes=150,35`); `axes=retrato` usa a câmera de retrato do lado escolhido; `axes=nulo` faz `getAxes` devolver `null`; `tau=` muda `axesTau`; `telaeixos=0` desliga `screenAxes`. Com `axes`, a bancada desenha os dois eixos na tela e `window.__input.setAxes(linha, sobe)` gira a câmera no meio do gesto.

### As nove verificações pedidas

| # | Verificação | Testes |
|---|---|---|
| 1 | Gestos de jogo nunca pausam, nos três esquemas, inclusive arrastando por cima do botão | `1.` × 5 aparelhos × 3 esquemas |
| 2 | Começar e terminar no botão = exatamente uma pausa | `2.` × 5 aparelhos |
| 3 | `blur`, `focus`, `resize`, `orientationchange` não pausam nem congelam | `3.` × 5 aparelhos, `3b` |
| 4 | Oculto → `freeze`; visível → `thaw`; sem pausa | `4.` × 2 aparelhos |
| 5 | Dois dedos independentes; `touchcancel` solta só aquele dedo | `5.` × 5, `5b` × 3, `5c` |
| 6 | Sem rolagem nem zoom depois da bateria de gestos | `6+7` × 5 × 3, mais a página de controle |
| 7 | Nenhum `click` chega ao documento | `6+7`, `7b` |
| 8 | Neutro quando os dedos saem; valores em [−1, 1] na grade de 1/127 | `8`, `8b` × 3, `quantize` |
| 9 | Mudança de viewport no meio do arrasto não trava o dedo | `9` × 3, `9b` |

Aparelhos emulados (descritores do Playwright rodando em Chromium): iPhone 15 retrato e paisagem, iPhone SE retrato, iPad (7ª geração) retrato e paisagem.

Além das nove: teclado, mouse e gamepad (`input-desktop.cjs`), os três esquemas na bancada (`input-schemes.cjs`), funções puras (`input-unit.cjs`), o laço fechado com a física real (`input-sim.cjs`) e, desde a rodada 2, os eixos da tela (`input-axes.cjs`).

### Os testes dos eixos da tela (rodada 2)

Os três pedidos da direção e onde estão:

| Pedido | Testes |
|---|---|
| (a) Mapeamento com as três bases medidas: arrastar na direção de tela de "subir" dá `steerY` ≈ +1 e `steerX` ≈ 0; na de "linha", `steerX` ≈ +1 e `steerY` ≈ 0 | `input-axes.cjs`: `eixos da tela: nas três câmeras medidas…` (conta pura, erro < 1e−9, com "subir" nas pontas e no meio de cada faixa medida); `gerenciador: com getAxes…` (toques de verdade no gerenciador, valor exato ±1/127); `bancada: toque de verdade com a câmera medida…` (Chromium: iPhone 15 paisagem e retrato, iPhone SE retrato, iPad retrato) |
| (b) Laço fechado com a física real e a base de retrato | `input-sim.cjs`: quatro testes `física real — retrato…` (arrastar para a crista vista na tela sobe a face e para a base desce; alternando crista e base, bombeia e surfa a onda inteira como em paisagem; o mesmo com os eixos girando pela posição na face, como na câmera de verdade; no ar, para baixo é flip e de lado é giro) |
| (c) A suíte inteira continua verde | Saída abaixo |

`input-axes.cjs` tem 10 testes em três camadas: a conta (3), o gerenciador de verdade sobre um DOM mínimo com relógio controlado (4) e a bancada no Chromium (3). Além dos pedidos, eles cobrem: as reservas para a câmera lateral (sem `getAxes`, `null`, base degenerada, fora da onda, `screenAxes` desligado); o filtro (corte de câmera, respiração, `axesTau: 0`, espelhamento); o ar (eixos fixos, câmera ignorada, base da câmera de volta depois do pouso, `airRecenter` desligado sem salto); o orçamento de chamadas de `getAxes` (nenhuma sem dedo dirigindo, uma por leitura com dedo); que Borda e Um toque dão o mesmo comando com e sem câmera; o mouse; e que o teclado não muda.

Os testes de laço fechado deixaram de fixar números da física. O que é limiar vem de `K` (`src/sim/constants.js`): `FLIP_ARM` para o tempo de espera do polegar, `SNAP_PRESS` e `SNAP_FLICK_COS` para contar gestos bruscos. O flip é conferido por um oráculo que não conhece a regra: a onda é refeita com o Intent gravado até a decolagem, e dali o comando ideal ("para baixo" cheio, com um atraso) vai direto ao simulador. A afirmação do teste é "sempre que a física aceita o comando ideal, o polegar roteirizado também consegue, e pousa". Vi arquivos da física mudarem pelo menos cinco vezes durante esta rodada (01:42, 01:45, 01:48, 01:56 e 02:02 UTC). A primeira leva quebrou os testes antigos; reescritos com o oráculo, eles passaram sem ajuste contra as versões seguintes.

### Saída real da última execução completa

24/12, 02:24:03–02:26:57 UTC, contra a física das 02:02 UTC. Chromium 159.0.8154.112, Playwright 1.63.0, Node 22.24.0.

```
build ok → dist-input/
✔ eixos da tela: nas três câmeras medidas, arrastar para onde a crista aparece dá steerY +1; para onde a linha corre, steerX +1 (7.449703ms)
✔ eixos da tela: a base da câmera lateral dá exatamente o comando de antes; base nula, torta ou quase paralela é recusada (41.991566ms)
✔ eixos da tela: acompanhar a câmera é um filtro suave — sem salto, sem base esticada, e espelhamento assume de uma vez (47.299008ms)
✔ gerenciador: com getAxes, o dedo vai para a crista da tela e o comando sobe a face, nas três câmeras; sem câmera válida, vale getSide (12.133188ms)
✔ gerenciador: a câmera não dá tranco — troca para a câmera do tubo vira um deslize de ~1 s; a respiração passa atenuada (4.113359ms)
✔ gerenciador: no ar os eixos são fixos — para baixo na tela é flip, de lado é giro — e a câmera não mexe no comando (5.202729ms)
✔ gerenciador: getAxes só é chamada com um dedo dirigindo; Borda e Um toque não mudam com as câmeras medidas (14.846658ms)
✔ bancada: toque de verdade com a câmera medida — para a crista sobe, pela linha segue, no mesmo quadro do evento (7996.633608ms)
✔ bancada: câmera trocada com o dedo na tela não dá tranco; no ar vale a tela; sem eixos válidos vale o lado (4672.239197ms)
✔ bancada: mouse no desktop segue os mesmos eixos da câmera; teclado continua como na câmera lateral (412.164026ms)
✔ teclado: setas e WASD dirigem na tela, Espaço é ação, Shift suaviza, e nada rola a página (670.632852ms)
✔ teclado: Esc e P pausam uma vez por toque de tecla; digitar num campo de texto não pausa (186.592652ms)
✔ teclado: decolagem e pouso exigem apertar a tecla de novo (mesma regra do toque) (142.59569ms)
✔ mouse: botão esquerdo dirige, direito é ação, sem clique no documento; pausa por pressionar e soltar no botão (484.710569ms)
✔ gamepad (dublê): analógico esquerdo dirige, A é ação, Start pausa uma vez por aperto (1057.296619ms)
✔ controle: sem as travas, os mesmos gestos rolam, ampliam e geram clique (4823.763261ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPhone 15 retrato — direcao (7842.68796ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPhone 15 retrato — borda (7832.481284ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPhone 15 retrato — umtoque (7726.367527ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPhone 15 paisagem — direcao (7800.989199ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPhone 15 paisagem — borda (7722.01932ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPhone 15 paisagem — umtoque (7656.633782ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPhone SE retrato — direcao (7896.6299ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPhone SE retrato — borda (7861.052995ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPhone SE retrato — umtoque (8024.544411ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPad (gen 7) retrato — direcao (10116.859593ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPad (gen 7) retrato — borda (9336.230711ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPad (gen 7) retrato — umtoque (9124.270887ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPad (gen 7) paisagem — direcao (9502.202296ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPad (gen 7) paisagem — borda (9695.055391ms)
✔ 6+7. sem rolagem, sem zoom, sem clique — iPad (gen 7) paisagem — umtoque (9005.840861ms)
✔ 7b. regra do clique: morto na superfície e no botão de pausa; morto em toda a página durante a onda; vivo nos menus (1550.470141ms)
✔ 3. blur, focus, resize e orientationchange não pausam nem congelam — iPhone 15 retrato (939.555238ms)
✔ 3. blur, focus, resize e orientationchange não pausam nem congelam — iPhone 15 paisagem (809.093177ms)
✔ 3. blur, focus, resize e orientationchange não pausam nem congelam — iPhone SE retrato (709.315756ms)
✔ 3. blur, focus, resize e orientationchange não pausam nem congelam — iPad (gen 7) retrato (963.70935ms)
✔ 3. blur, focus, resize e orientationchange não pausam nem congelam — iPad (gen 7) paisagem (886.290728ms)
✔ 3b. blur solta teclado e mouse (o keyup pode se perder), nunca dedos; sem pausa (166.785925ms)
✔ 4. visibilitychange: oculto → freeze, visível → thaw, sem pausa — iPhone 15 retrato (651.048428ms)
✔ 4. visibilitychange: oculto → freeze, visível → thaw, sem pausa — iPad (gen 7) paisagem (988.133055ms)
✔ 9. rotação no meio do arrasto não trava o dedo — direcao (1225.267095ms)
✔ 9. rotação no meio do arrasto não trava o dedo — borda (1318.871989ms)
✔ 9. rotação no meio do arrasto não trava o dedo — umtoque (1218.137625ms)
✔ 9b. resize sem rotação (barra de endereço, webview) no meio do arrasto não engole movimento (452.785342ms)
✔ 5. direção e ação independentes; papéis não trocam quando os dedos se cruzam — iPhone 15 retrato (1090.313334ms)
✔ 5. direção e ação independentes; papéis não trocam quando os dedos se cruzam — iPhone 15 paisagem (972.323019ms)
✔ 5. direção e ação independentes; papéis não trocam quando os dedos se cruzam — iPhone SE retrato (616.905766ms)
✔ 5. direção e ação independentes; papéis não trocam quando os dedos se cruzam — iPad (gen 7) retrato (1270.509107ms)
✔ 5. direção e ação independentes; papéis não trocam quando os dedos se cruzam — iPad (gen 7) paisagem (1211.740836ms)
✔ 5b. touchcancel solta só aquele dedo — direcao (574.354564ms)
✔ 5b. touchcancel solta só aquele dedo — borda (695.73629ms)
✔ 5b. touchcancel solta só aquele dedo — umtoque (697.320485ms)
✔ 5c. papéis por lado ('lados') e inversão para canhotos (748.243221ms)
✔ 8. descanso: todos os dedos fora ⇒ neutro (Direção e Borda) / descida automática só na água (Um toque) (1051.204398ms)
✔ 8b. bateria aleatória: Intent sempre em [−1, 1], na grade de 1/127, módulo ≤ 1 — direcao (7944.459465ms)
✔ 8b. bateria aleatória: Intent sempre em [−1, 1], na grade de 1/127, módulo ≤ 1 — borda (12294.182811ms)
✔ 8b. bateria aleatória: Intent sempre em [−1, 1], na grade de 1/127, módulo ≤ 1 — umtoque (12190.355379ms)
✔ 1. gestos de jogo não pausam — iPhone 15 retrato — direcao (5670.207395ms)
✔ 1. gestos de jogo não pausam — iPhone 15 retrato — borda (5689.728393ms)
✔ 1. gestos de jogo não pausam — iPhone 15 retrato — umtoque (5646.470904ms)
✔ 1. gestos de jogo não pausam — iPhone 15 paisagem — direcao (5647.830106ms)
✔ 1. gestos de jogo não pausam — iPhone 15 paisagem — borda (5654.840183ms)
✔ 1. gestos de jogo não pausam — iPhone 15 paisagem — umtoque (5741.412496ms)
✔ 1. gestos de jogo não pausam — iPhone SE retrato — direcao (5768.818721ms)
✔ 1. gestos de jogo não pausam — iPhone SE retrato — borda (5357.115987ms)
✔ 1. gestos de jogo não pausam — iPhone SE retrato — umtoque (5689.99807ms)
✔ 1. gestos de jogo não pausam — iPad (gen 7) retrato — direcao (7801.717373ms)
✔ 1. gestos de jogo não pausam — iPad (gen 7) retrato — borda (7210.371113ms)
✔ 1. gestos de jogo não pausam — iPad (gen 7) retrato — umtoque (6912.644549ms)
✔ 1. gestos de jogo não pausam — iPad (gen 7) paisagem — direcao (6498.775401ms)
✔ 1. gestos de jogo não pausam — iPad (gen 7) paisagem — borda (6205.161752ms)
✔ 1. gestos de jogo não pausam — iPad (gen 7) paisagem — umtoque (6051.903639ms)
✔ 2. só o toque que começa e termina no botão pausa — iPhone 15 retrato (2212.717529ms)
✔ 2. só o toque que começa e termina no botão pausa — iPhone 15 paisagem (1531.438921ms)
✔ 2. só o toque que começa e termina no botão pausa — iPhone SE retrato (2192.369189ms)
✔ 2. só o toque que começa e termina no botão pausa — iPad (gen 7) retrato (2723.468569ms)
✔ 2. só o toque que começa e termina no botão pausa — iPad (gen 7) paisagem (2887.895606ms)
✔ Direção: vetor de tela → espaço da face, lado direita (−1) (2463.028657ms)
✔ Direção: vetor de tela → espaço da face, lado esquerda (+1) (2084.737914ms)
✔ Direção: sensibilidade, inversão vertical e troca de esquema em tempo de execução (706.805ms)
✔ Latência: o Intent lido dentro do próprio evento de toque já reflete aquele evento (955.635379ms)
✔ Borda: arrasto horizontal gira em relação ao rumo da prancha (horário na tela para a direita) (13724.448317ms)
✔ Borda em laço fechado: segurar o arrasto gira sem parar; voltar ao centro mantém a linha (1316.18415ms)
✔ Um toque: segurar sobe, soltar desce, direção automática, piso no pé da onda, linha de descanso (2377.31945ms)
✔ Um toque: toque duplo e segura = cutback; no ar, segurar gira, puxar para baixo dá flip, arrastar de lado escolhe o sentido (4041.98611ms)
✔ Um toque em laço fechado: solto não afunda no flat; segurando sobe até decolar (2667.018803ms)
✔ Decolagem e pouso recentram o gesto (airRecenter) — e dá para desligar (1055.675879ms)
✔ Retorno visual: camada própria com pointer-events none, acompanha o dedo e pode ser desligada (300.642811ms)
✔ física real — direcao: com ritmo, surfa a onda inteira subindo e descendo, igual nos dois lados (872.710241ms)
✔ física real — borda: com ritmo, surfa a onda inteira subindo e descendo, igual nos dois lados (330.983433ms)
✔ física real — umtoque: com ritmo, surfa a onda inteira subindo e descendo, igual nos dois lados (357.349808ms)
✔ física real — sem tocar, os três esquemas dão a mesma onda, e ninguém faz manobra sozinho (695.531902ms)
✔ física real — Um toque: segurar para sempre dá um aéreo e depois a linha de descanso (não vira máquina de aéreos) (225.717243ms)
✔ física real — tocar sem critério não compensa: perde a onda muito antes de quem surfa com ritmo (172.253821ms)
✔ física real — direcao: decola, e no ar o flip, o giro e o grab respondem ao gesto (dois lados) (311.452533ms)
✔ física real — borda: decola, e no ar o flip, o giro e o grab respondem ao gesto (dois lados) (175.390097ms)
✔ física real — umtoque: decola, e no ar o flip, o giro e o grab respondem ao gesto (dois lados) (146.080016ms)
✔ física real — por que airRecenter vem ligado: sem ele, o mesmo gesto do polegar não dá flip (Direção e Borda) (254.509494ms)
✔ física real — retrato: arrastar para a crista vista na tela sobe a face; para a base, desce (com a leitura antiga não) (122.097852ms)
✔ física real — retrato: alternando crista e base na tela, bombeia e surfa a onda inteira como em paisagem, igual nos dois lados (390.142345ms)
✔ física real — retrato com os eixos girando pela posição na face (câmera de verdade): o polegar que aponta sempre para as mesmas direções da tela bombeia como em paisagem (926.972411ms)
✔ física real — retrato: no ar os eixos são fixos — puxar para baixo na tela dá flip, arrastar de lado gira (dois lados) (195.307748ms)
✔ quantize: sempre na grade de 1/127, dentro do círculo unitário, sem −0 nem NaN (88.960855ms)
✔ ajustes: valores inválidos não entram; chaves desconhecidas são ignoradas (0.899815ms)
✔ headingOf: recupera o rumo a partir de fwd em qualquer inclinação da face (u ∈ [−1, 1]) (1.521421ms)
✔ esquemas puros: scheme.map(touches, surferState, settings) funciona fora do gerenciador (3.522941ms)
ℹ tests 106
ℹ suites 0
ℹ pass 106
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 173539.284544
exit 0
```

### A física mudou durante o fechamento (rodada 1)

Às 01:10 UTC outra equipe mudou as regras do ar em `src/sim`: o backflip passou a exigir que uma volta inteira caiba no voo, e o giro herdado da curva passou a ser barrado pela própria física. Quatro dos meus dez testes de física falharam contra essa versão. O código dos controles não precisou mudar; os testes, sim:

- O flip agora é conferido nas decolagens em que a física diz que ele cabe, com folga, em ondas de aéreo alto. Se nenhuma decolagem servir, o teste falha e pede revisão, em vez de passar vazio.
- O roteiro de aéreos passou a bombar entre uma tentativa e outra, como uma pessoa.
- A afirmação "sem `airRecenter` o arrasto vira giro herdado" saiu: a física já cuida disso.

`src/sim/constants.js` e `src/sim/surfer.js` foram alterados de novo às 01:15, 01:16, 01:19, 01:21 e 01:22 UTC. Os dez testes de física passavam contra a versão das 01:22:24 (repetidos às 01:23:54).

Na rodada 2 isso se repetiu: entre 01:38 e 01:43 UTC a física trocou o modelo do flip (janela de comando, volta adaptável, trava dos primeiros 0,10 s) e passou a trocar o comando por conta própria no fim da onda. Seis dos dez testes antigos passaram a falhar (minutos antes, já com a mudança dos eixos no código dos controles, os dez passavam). Foi aí que os reescrevi para ler as constantes e usar o oráculo (ver "Os testes dos eixos da tela"). `input-sim.cjs` ainda depende de a física aceitar flip em alguma das ondas de teste; se um dia não aceitar em nenhuma, o teste falha e pede revisão, em vez de passar vazio.

### Instabilidades encontradas no fechamento (rodada 1)

Duas execuções completas anteriores deram 91 de 92. Nos dois casos o defeito era do teste, não do módulo:

- **Teste 2, iPad paisagem.** Comparava o Intent entre duas leituras com o surfista de bancada andando. Ele decolava nesse intervalo e o `airRecenter` zerava o gesto, como projetado. Confirmei com uma sonda: decolagem aos ~550 ms; com `recenter=0` o valor se mantém. O teste passou a usar a bancada parada.
- **Teste 5b.** O comando de cancelamento por CDP voltava antes de a página tratar o `touchcancel`. O auxiliar agora espera o evento.

Depois dessas correções, quatro execuções completas seguidas deram 92 de 92.

### Os testes detectam defeitos? (mutações)

Injetei defeitos em cópias do código e rodei os testes correspondentes. Rodadas com filtro de nome, em parte dos aparelhos.

| Mutação | Resultado |
|---|---|
| Pausa sem conferir a posição no fim do toque | Detectada (5 de 5 falham) |
| Pausa sem descartar o toque que sai do botão | Detectada (5 de 5) |
| Sem `preventDefault` nos toques | Detectada |
| Mata-clique desligado | Detectada |
| `blur` congela | Detectada |
| `touchcancel` solta todos os dedos | Detectada (3 de 3) |
| Dedo de ação promovido a direção | Detectada |
| Recentrar o gesto a cada `resize` | Detectada |
| Janela de clique fantasma zerada | Detectada |
| Defeito antigo reinjetado (pausa por `click` + clique de compatibilidade no elemento sob o dedo), com a guarda desligada | Detectada (4 de 4) |
| O mesmo defeito antigo, com a guarda intacta | Testes passam: a guarda barra o clique. É a defesa em profundidade funcionando |
| Direção ignora o lado da onda | Detectada |
| Direção com eixo vertical invertido | Detectada |
| Borda gira para o lado errado | Detectada |
| Um toque com sinal do flip trocado | Detectada |
| Sem recentrar na decolagem e no pouso | Detectada |
| Um toque sem a linha de descanso | Detectada |

Mutações da rodada 2, sobre o código dos eixos de tela. Rodei os 16 testes sem navegador que tocam no assunto (`input-axes.cjs`, camadas 1 e 2, e os de `input-sim.cjs` de Direção, Borda, retrato e "sem tocar"); a cópia sem mutação passa nos 16.

| Mutação | Resultado |
|---|---|
| Direção ignora os eixos (sempre câmera lateral) | Detectada (8 de 16 falham) |
| Sinal de "subir" trocado na conta com eixos | Detectada (10) |
| "Linha" e "subir" trocados na leitura de `getAxes` | Detectada (10) |
| Convenção errada: y da tela para baixo | Detectada (10) |
| Intensidade pelo tamanho de (a, b), não pelo curso do polegar | Detectada (4) |
| Aceitar eixos quase paralelos | Detectada (3) |
| Toque novo não amostra a câmera | Detectada (4) |
| Seguir a câmera sem filtro | Detectada (3) |
| Nunca seguir a câmera | Detectada (1) |
| Espelhamento da câmera não assume de uma vez | Detectada (1) |
| No ar, o gesto novo usa a câmera em vez dos eixos fixos | Detectada (3) |
| Seguir a câmera também no ar | Detectada (3) |
| Recentrar sem refazer os eixos (a decolagem fica com a base da câmera) | Detectada (3) |
| Sem `airRecenter`, trocar de base no meio do gesto na decolagem | Detectada (1) |
| `getAxes` consultada sem dedo dirigindo | Detectada (1) |
| Borda ignora o espelhamento da câmera | Detectada (1) |

As mutações da rodada 1 encontraram duas falhas nos próprios testes, já corrigidas. A conferência de posição no fim do toque de pausa não era testada sozinha (a conferência no movimento a encobria); acrescentei o caso. E os testes de física dependiam da ordem das corridas por causa do relógio acumulado; cada corrida agora parte do mesmo instante, e os testes passam com valores iniciais de relógio diferentes.

### Laço fechado com a física real

`tests/e2e/input-_sim.cjs` liga o `InputManager` real ao simulador real (`src/sim`) em Node, com um DOM mínimo e eventos de toque gerados por jogadores roteirizados. Mostra que:

- Com ritmo, os três esquemas surfam a onda inteira nas 5 ondas, sem queda, com resultado idêntico nos dois lados.
- Sem tocar, os três esquemas dão a mesma onda.
- Toques ao acaso ficam com menos de 40% da distância e menos de metade do tempo na onda.
- Decolagem, flip (onde a física aceita), giro e grab respondem ao gesto nos três esquemas e nos dois lados.
- Rodada 2, Direção com a câmera de retrato respirando: arrastar para a crista vista na tela sobe a face em menos de 1,2 s, e para a base desce; com a leitura antiga, a partir do mesmo estado, o rumo sai mais de 35° fora. Alternando crista e base, o resultado fica a menos de 3% da distância de paisagem, com ±3 bombadas, e é idêntico nos dois lados. No ar, puxar para baixo na tela faz o flip em toda decolagem em que a física aceita, e arrastar de lado gira.
- Rodada 2, com os eixos girando pela posição na face (faixas do iPhone e do iPad medidas no jogo): o polegar que aponta sempre para as mesmas direções da tela surfa a onda inteira, sem gesto brusco, a menos de 3% da distância e ±4 bombadas de paisagem; sem `getAxes`, faz menos de 60% das bombadas.

### Jogo integrado

Rodada 1: rodei, sem alterar, o teste de fluxo de outra equipe (`tests/e2e/jogo-fluxo.cjs`) contra uma compilação nova do jogo, por volta de 01:05 UTC: iPhone retrato, iPhone paisagem e iPad paisagem, 8 verificações cada, todas passavam.

Rodada 2 (01:56–02:22 UTC). Tudo em cópias de rascunho do projeto, com servidor próprio, fora da pasta do projeto. Duas compilações: o projeto como está (sem `getAxes` em `boot.js`) e uma cópia com a ligação da seção 3.

**Sonda de eixos.** A página do jogo de verdade, no Chromium, em três telas. Leio `view.faceAxesOnScreen()`, arrasto o dedo um raio na direção de tela de "subir" ou de "linha" e leio o Intent do `InputManager` do jogo.

| Tela | Dedo para a crista vista na tela | Dedo pela linha | Dedo para a base |
|---|---|---|---|
| 390 × 844 retrato, **sem** `getAxes` | (−0,85; 0,52) e (−0,63; 0,77) | (0,90; 0,43) e (0,87; 0,48) | (0,74; −0,67) |
| 390 × 844 retrato, **com** `getAxes` | (−0,01; 0,99) e (−0,02; 0,99) | (0,99; 0,01) e (1,00; 0,00) | (−0,12; −0,99) |
| 820 × 1180 retrato, sem `getAxes` | (−0,84; 0,54) | (0,90; 0,43) e (0,87; 0,48) | (0,75; −0,66) |
| 820 × 1180 retrato, com `getAxes` | (−0,01; 0,99) e (−0,09; 0,99) | (0,99; 0,10) e (0,98; 0,13) | (−0,05; −0,99) |
| 844 × 390 paisagem, sem e com | (0,00; 1,00) ± 0,02 | (1,00; 0,00) | (0,00; −1,00) ± 0,01 |

Cada par é (`steerX`; `steerY`). Sem `getAxes`, em retrato, apontar para a crista manda o surfista mais para trás do que para cima: é o defeito, visto no jogo. Com `getAxes`, o comando sai no eixo certo. Os desvios que sobram (até 0,13) vêm da própria sonda: ela lê os eixos alguns centésimos de segundo antes do toque, e nesse intervalo eles já giraram.

**Fluxo completo (`tests/e2e/jogo-fluxo.cjs`, sem alterar).**

| Tela | Projeto como está | Cópia com `getAxes` ligado |
|---|---|---|
| iPhone paisagem | **Falha** na 2ª verificação | **Falha** na 2ª verificação (2 execuções) |
| iPhone retrato | Passa, 8 verificações | Passa, 8 verificações |
| iPad paisagem | Passa, 8 verificações | Passa, 8 verificações |

A falha é a mesma nas três execuções: `nenhum menu por cima da partida — 'dica' !== null`. Depois dos toques ao acaso, o teste espera que não haja sobreposição, e a dica do treinador da primeira onda (`src/app/game.js`, alterado às 01:31 UTC; o teste é das 01:03) ainda está na tela. Não investiguei por que só nessa tela: nas outras duas a bateria de toques atravessa 4 ondas, e o treinador some depois da terceira. A falha não depende de `getAxes`, e nas execuções que passam os controles dão 0 pausas. Nem o teste nem `game.js` são meus; não mexi.

Para conferir o resto do fluxo no iPhone paisagem, rodei uma cópia de rascunho do teste com uma linha a mais, que marca o treinador como já visto antes de começar. Contra a cópia com `getAxes` ligado: iPhone paisagem, iPhone retrato e iPad paisagem passam, 8 verificações cada (arrasto, dois dedos e 80 toques ao acaso com 0 pausas; blur, resize e rotação; segundo plano; pausa pelo botão; fim de onda, replay e nova onda).

## 8. Limites do que foi testado

- **Navegador.** Só Chromium 159 sem tela. WebKit não está disponível neste ambiente. Os descritores de iPhone e iPad dão tamanho, densidade, agente e toque; o motor continua sendo o do Chrome.
- **Toque.** Gerado por CDP (`Input.dispatchTouchEvent`, eventos confiáveis) e, onde o CDP não expressa o caso, por `TouchEvent` sintético (cancelar um dedo de dois, `touchend` perdido, fim fora do botão sem movimento).
- **Visibilidade.** O Chromium sem tela não muda a visibilidade da página de verdade. O teste sobrescreve `document.visibilityState` e dispara os eventos.
- **Gamepad.** Dublê de `navigator.getGamepads`. Nenhum controle físico.
- **Pinça do iOS.** Os eventos `gesture*` só existem no WebKit. O bloqueio está no código e nunca foi executado.
- **Clique de compatibilidade de webview.** Não consigo reproduzir o comportamento do Instagram ou do WhatsApp. O que testei é a consequência: com clique injetado, nada pausa.
- **Sensação.** Nenhuma pessoa jogou. Raio, curva e tempos vieram de conta e de roteiro.
- **Pontuação.** Não medi pontos. Os números de roteiro são distância, bombadas, curvas e aéreos.
- **Câmera (rodada 2).** Os testes do módulo usam câmeras de mentira com os ângulos que a direção mediu e uma respiração de ±4° a cada 2,6 s. A câmera de verdade só entrou na sonda do jogo integrado (seção 7), e ali variou muito mais que isso: em retrato, "subir" girou de 133° a 168° no iPhone e de 106° a 160° no iPad ao longo de uma onda (seção 4). Levei essas faixas para o laço fechado com uma câmera de mentira que gira pela posição na face; a câmera de verdade, com a física e um polegar roteirizado a 60 Hz, não rodou junta em nenhum teste.
- **Ligação de `getAxes` no jogo.** Testada numa cópia de rascunho do projeto, não no projeto. Quem liga é a direção.
- **Jogador roteirizado em retrato.** O roteiro calcula para onde apontar a partir dos mesmos eixos que o módulo recebe. Ele prova que a conta fecha com a física; não prova que uma pessoa lê a diagonal na imagem.

## 9. O que só uma pessoa com um iPhone pode validar

1. O defeito original: tocar e arrastar por toda a tela, em Safari e dentro do Instagram e do WhatsApp, sem que a pausa abra.
2. Tocar no botão de pausa pausa uma vez, e o primeiro toque no menu que abre responde.
3. Gestos de borda do sistema: voltar página arrastando da esquerda, barra inferior do iPhone, central de notificações, e o "puxar para fechar" dos navegadores internos.
4. Zoom: toque duplo e pinça não ampliam a página em nenhuma tela.
5. Rotação real do aparelho no meio de uma curva.
6. Barra de endereço do Safari aparecendo e sumindo durante a onda.
7. Sair para outro app e voltar; receber ligação ou notificação no meio da onda.
8. Destravar o áudio no primeiro toque (`firstTouch`).
9. Latência percebida entre o dedo e a prancha, em tela de 60 Hz e de 120 Hz.
10. Raio, zona morta e curva: a prancha obedece sem tremer e sem preguiça? Com polegar pequeno e grande?
11. A rasgada sai com um movimento natural do polegar, ou pede esforço demais?
12. O flip: dá tempo de comandar depois de decolar? Sai por acidente?
13. Um toque: a regra de tocar de novo depois de decolar e de pousar incomoda?
14. Borda: dá para aprender em poucos minutos?
15. Pegada "lados" e modo canhoto em paisagem.
16. Conforto em sessão longa (dedo cobrindo a tela, cansaço).
17. iPad: o alcance dos polegares com o aparelho nas duas mãos.
18. Controle físico (DualSense, Xbox, MFi) pareado por Bluetooth.
19. Retrato, esquema Direção: apontar o polegar para a crista, na diagonal, é natural? Uma pessoa descobre sozinha, sem ler o guia?
20. Retrato: com o polegar parado, a prancha mantém a linha enquanto a câmera respira, ou fica "nadando"?
21. Entrar e sair do tubo com o dedo na tela: a troca de câmera dá tranco na prancha?
22. Flip: o puxão natural do polegar sai cedo ou rápido demais e cai na trava dos primeiros 0,10 s do voo?
23. Retrato: a rasgada sai sem querer em curvas normais?

## 10. Pendências e decisões para a direção

Resolvidas na rodada 2: o padrão (Direção com papéis livres) e o `airRecenter` ligado foram confirmados pela direção.

Abertas:

1. **Ligar `getAxes` em `src/app/boot.js`** (arquivo da direção). Assinatura e exemplo na seção 3. Sem isso, o defeito de retrato continua no jogo.
2. **O flip e o polegar rápido.** A trava dos primeiros 0,10 s do voo rejeita, sem aviso, o gesto de quem puxa junto com a decolagem ou depressa demais (tabela e alternativas na seção 4, riscos). É decisão da física e da direção.
3. **Eixos sem perspectiva.** Se as diagonais parecerem tortas em aparelho, `faceAxesOnScreen()` pode entregar os vetores com o comprimento de tela de um metro em cada eixo, e eu passo a usar o comprimento (hoje descarto).
4. **Contrato com a física.** As regras do ar mudaram de novo sem aviso nesta rodada e quebraram os testes antigos. Os testes agora leem as constantes e usam um oráculo, o que os protege de mudança de número. Mudança de vocabulário (um gesto novo, um eixo com outro sentido) ainda precisa ser comunicada.
5. **Jogador parado.** Sem tocar, o surfista percorre a onda inteira nas ondas fáceis (na rodada 1: 283,7 m em média, 1,4 bombada, 0,4 curva). Distância e tempo na onda não podem valer pontos. Vi por leitura que `src/sim/scoring.js` pontua manobras e pune repetição; não medi.
6. **Rasgada.** As velocidades de polegar da seção 4 dependem de constantes da física (`SNAP_*`). Se em aparelho ficar difícil, o ajuste é lá ou no raio.
7. **Janela de 350 ms sem clique** depois de um toque de jogo. Se a tela de resultado parecer surda ao primeiro toque, dá para reduzir.
8. **Câmera.** O Direção por toque e mouse segue qualquer câmera por `getAxes`. Teclado, gamepad, Um toque e os gestos no ar seguem `getSide()` e supõem a tela deitada (crista em cima). Em retrato com teclado ou controle, "cima" não aponta para a crista; não tratei esse caso porque a direção pediu para não mexer neles.
9. **Guia do jogador.** O guia já descreve o Direção como "arraste para onde quer ir na tela", o que só é verdade com `getAxes` ligado. A descrição do flip segue a física das 02:02 UTC de 24/12 (inclusive o conselho de não puxar junto com a decolagem). Se a física mudar, o guia muda junto.
10. Não fiz retorno tátil (vibração). O Safari do iOS não oferece a API de vibração.
11. **`tests/e2e/jogo-fluxo.cjs` (não é meu) falha no iPhone paisagem**, com e sem `getAxes` ligado: a tela de dica do treinador da primeira onda fica por cima da partida e o teste espera nenhuma sobreposição (seção 7, "Jogo integrado").

## 11. Rodada 3 — flip com segundo dedo, pausa pixel a pixel, ciclo de vida

Ambiente desta rodada: simulador do jogo em Node (o `InputManager` de verdade ligado à física de `src/sim`, em laço fechado) e Chromium sem tela com toque emulado. **Nenhum aparelho físico, nenhum Safari/WebKit.** A física mudou várias vezes durante a rodada (última alteração vista em `src/sim/surfer.js` e `constants.js`: 15:43; `tricks.js` e `scoring.js`, que não entram nas regras de decolagem e de flip: 16:00 e 16:16). As medidas abaixo foram refeitas depois das 15:43.

### 11.1 O gesto de flip

A regra da física (`src/sim/surfer.js`, `_stepAir`): o flip só começa com `action` no gesto ou com salto carregado (`FLIP_CHARGE 0,3`), com `steerY ≤ −0,7` e `|steerX| < 0,5`, nos primeiros 0,45 s do voo (ou 40% do voo previsto).

O mapeamento do puxão não precisou mudar: em todos os esquemas "para baixo na tela" já dava `steerY −1`. O que estava velho era a expectativa dos seis testes (flip com um dedo). O gesto final é o mesmo nos três esquemas, nas duas pegadas e nas duas orientações:

1. segundo dedo na tela (antes, junto ou logo depois do puxão) + primeiro dedo puxado para a borda de baixo do aparelho, no começo do voo; ou
2. salto carregado (segundo dedo segurado na subida e solto ao chegar ao lábio) + o primeiro dedo sozinho puxado para baixo.

Com um dedo só não há flip nem aviso. O segundo dedo tem de sair antes do pouso: a física multiplica a qualidade do pouso por `0,32 + 0,3·assistência` quando se pousa agarrado.

Medido no simulador (ondas cavada/7, cavada/21 e dev/7, mais variações; dois lados; "aceitava" = voos em que a física aceitaria o flip com o comando ideal):

| Roteiro | Direção | Borda | Um toque |
|---|---|---|---|
| Salto carregado + só o polegar para baixo | 28 flips em 28 voos | 24 em 24 | 28 em 28 |
| Um dedo na decolagem + 2º dedo junto com o puxão | 28 em 28 | 10 em 10 | 20 em 20 |
| … 2º dedo antes do puxão | 28 em 28 | 10 em 10 | 20 em 20 |
| … 2º dedo depois do puxão | 26 em 26 | 22 em 22 (2 avisos de altura) | 22 em 22 |
| Um dedo só, puxando para baixo | 0 flips, 0 avisos em 26 | 0 em 18 | 0 em 18 |
| Um dedo só, polegar para cima / sacudindo | 0 / 0 | 0 / 0 (4 quedas sacudindo) | 0 / 0 |
| 2º dedo sem puxar (grab) | 28 grabs, 0 flips | 18 grabs, 0 flips | 20 grabs, 0 flips |
| Pior pouso de um flip | 0,68 | 0,65 | 0,77 |

As linhas "um dedo na decolagem" do Borda foram medidas sem assistência (ver 11.3). Nenhuma queda em voo com flip.

Três mudanças no módulo, todas do lado do gesto:

- **Inverter vertical só vale na água.** No ar o comando de flip é sempre para baixo (Direção, Borda, mouse e gamepad). O Um toque ignora a opção (a interface já a desliga nesse esquema, mas o app continua mandando o valor guardado). É a parte de entrada do QA-52.
- **Perto da borda da tela o curso do gesto encolhe** (`airReach`, em `schemes/common.js`): se do ponto de partida até a borda (menos 8 px) cabe menos que um raio, o fim do curso passa a ser a borda, com piso de meio raio. Tela de 393 px de altura: Borda com o polegar a 51 e a 31 px da borda de baixo e Um toque a 31 px deram flip em todos os voos.
- **O puxão nascido no ar espera a trava da decolagem** (11.2).

### 11.2 A trava de 0,10 s ainda se justifica?

Sim, para aquilo que ela foi feita, e não mais para o puxão de quem puxa junto com a decolagem.

A trava é da física (`FLIP_ARM 0,10`, `FLIP_REARM −0,3`): um "para baixo" que aparece nos primeiros 0,10 s do voo fica recusado pelo voo inteiro, sem aviso. Medi os dois lados.

*O que ela evita.* Direção, segundo dedo na subida, polegar virando de "para cima" para "para baixo" antes do lábio (o resto de uma virada no topo que acabou em decolagem):

| Polegar começa a descer | Com a trava | Sem a trava (`FLIP_ARM = 0`, só para medir) |
|---|---|---|
| 70 ms antes do lábio | 0 flips em 11 voos | 14 em 14 |
| 50 ms antes | 0 em 12 | 14 em 14 |
| 40 ms antes | 0 em 12 | 14 em 14 |

Sem a trava, todo voo desses viraria flip sem querer. Ela fica.

*O que ela custava.* Salto carregado, polegar parado no lábio, puxão começando 0 a 60 ms depois de a prancha sair: **0 flips** em 12 a 14 voos, nos três esquemas (puxão de 60 ms: perdido até 60 ms de atraso; de 100 ms: até 40 ms; de 160 ms: até 20 ms). O jogador fazia o gesto certo e não acontecia nada.

*O que mudou.* Quem distingue os dois casos é o dedo, e o dedo é do módulo. Na decolagem o `InputManager` olha a velocidade do dedo de direção nos últimos 20 a 90 ms:

- **vinha descendo** (mais de 3 raios por segundo: a velocidade que cruza 0,3 raio dentro dos 0,10 s): é resto da água. O comando segue como está e a física o recusa, como antes;
- **estava parado** e desceu depois: o gesto nasceu no ar. O módulo segura o "para baixo" por `settings.airPullGrace` (0,12 s de voo, pelo relógio da física) e só então o entrega. Giro, "para cima" e segundo dedo não esperam.

Resultado: o puxão começando 0 a 100 ms depois do lábio dá flip em 14/14, 12/12 e 14/14 voos (Direção, Borda, Um toque), com puxões de 60, 100 e 160 ms. O cenário do acidente continua em 0 flips para o polegar que começa a descer 40 ms ou mais antes do lábio.

*Limite, medido.* Quando a virada começa 20 a 30 ms antes do lábio, o primeiro movimento do dedo já cai depois da decolagem (o roteiro decide a 60 Hz; uma tela de toque também amostra a 60 Hz). Para o módulo isso é um puxão nascido no ar: **4 a 7 de 14 voos viram flip** (só com a trava da física: 0). É a fronteira entre "virada tardia" e "puxão junto com a decolagem", e os dois são o mesmo gesto com o segundo dedo na tela. `airPullGrace: 0` desliga a espera e devolve o comportamento antigo. A decisão de manter é da direção.

A espera só existe com `airRecenter` ligado (padrão). Sem ele o gesto da água atravessa a decolagem e nada é segurado.

### 11.3 Decolagem por esquema (achado para a física)

A física da rodada 4 exige, com assistência ≥ 0,25, que a decolagem com um dedo venha de uma subida em diagonal: `steerY > 0,3` por 0,35 s, dedo firme, e a parte do dedo "para a frente" de pelo menos 0,3 (`_airOK`). O segundo dedo ou o salto carregado dispensam a exigência.

Decolagens em 4 ondas de 24 s (cavada/7, cavada/21, dev/7, parede/7), mesma árvore:

| Assistência | Direção, um dedo a 66° / 50° | Direção, reto (80–90°) | Borda, um dedo | Borda, salto carregado | Um toque, segurando | Um toque, salto carregado |
|---|---|---|---|---|---|---|
| 1,0 (Iniciante) | 6 / 16 | 0 | **0** | 16 | 6 | 16 |
| 0,65 (Intermediário) | 15 / 17 | 0 | **0** | 16 | 11 | 17 |
| 0,3 (Avançado) | 18 / 17 | 0 | **0** | 16 | 16 | 14 |
| 0 (Profissional) | 18 / 18 | 12 | 12 | 16 | 15 | 15 |

**No Borda, com assistência, um dedo não decola.** O comando do Borda é "rumo atual girado de `bordaLead`": com o dedo no centro o Intent é neutro (`steerY` 0, a física não vê pedido de subir) e, girando, o vetor aponta para trás ou para baixo da linha. Não existe posição do dedo que dê ao mesmo tempo `steerY > 0,3` e 30% para a frente durante 0,35 s com a prancha subindo. O salto carregado decola sempre.

Isto contradiz a lição de aéreo do Borda (`src/app/lessons.js`: "Incline para a crista e saia pelo lábio sem frear"). O guia do jogador diz a verdade de hoje: no Borda, com ajuda, decola-se com o segundo dedo.

Duas saídas, nenhuma aplicada (a primeira é da física, a segunda é minha e muda a sensação do Borda na água; não mexo sem decisão):

1. na física, medir a "diagonal" pela trajetória da prancha quando o comando é neutro ou está ao longo do rumo;
2. no módulo, o Borda com o dedo na tela e no centro emitir o rumo atual como comando (em vez de neutro). Dá à física o "pedido de subir", mas também passa a contar como dedo apontado para a crista em todas as outras regras dela.

### 11.4 QA-39: a pausa abria com toque nascido fora do botão

Causa: o Chromium (e, por documentação, o Safari) redireciona o `touchstart` para o elemento clicável mais próximo. O toque nascia a até 11 px da borda do botão (16 px com raio de contato de 24 px) e chegava com `target` igual ao botão. A regra antiga confiava no alvo do evento.

Regra nova, em `src/input/pause.js`: **quem decide é a posição do dedo, nunca o alvo do evento.** A pausa só sai quando

- o toque nasce dentro da forma visível do botão (caixa da borda com os cantos arredondados), e
- termina dentro dela, sem ter saído e sem ter andado mais de 10 px, e
- o dedo não é um dedo que o jogo já acompanha, e não há outro toque de pausa em curso.

Um toque entregue ao botão mas nascido fora é devolvido ao jogo como dedo de jogo (`TouchLayer.foreign`), para a borda do botão não ser uma faixa morta. O mouse segue a mesma regra.

Testes novos:

- `tests/e2e/input-pause-edge.cjs` (na suíte, 10 telas, de 568×320 a iPad Pro, botão do jogo de 52 e de 60 px, destro e canhoto, e o botão quadrado da bancada): cada pixel da caixa do botão ± 18 px. Exemplo, iPhone SE deitado 568×320: 6.240 pixels varridos, 2.220 dentro da forma visível, 2.119 pausam, 101 ficam num aro de 1 a 2 px por dentro da borda, onde o toque não pausa (ver limites), 1.074 toques nascidos fora foram entregues pelo Chromium ao botão e **nenhum pausou** (2.072 com raio de contato de 24 px, idem). 4.020 entradas pela borda e 487 saídas: nenhuma pausa. iPad Pro, botão de 60 px: 9.024 pixels, 2.936 visíveis, 2.819 pausam, 1.160 desviados, 0 pausas indevidas.
- `tests/e2e/input-pause-jogo.cjs` (fora da suíte, roda no jogo de verdade: `node tests/e2e/input-pause-jogo.cjs 5194`): 9 telas, todo pixel fora de `.hud__pausa` até 18 px, durante uma onda. Resultado em 11.7.
- Teste de mutação de `pause.js`: 9 mutantes (a versão antiga; sem cantos arredondados; folga de 10 px na origem; sem a regra do dedo de jogo; sem folga de movimento; sem conferir o fim; sair e voltar; desviados não devolvidos ao jogo; botão morto). Os 9 são pegos.

### 11.5 QA-14, `active`, QA-30, QA-52, QA-07

- **QA-14** (`src/input/lifecycle.js`): congelado por `pagehide` ou `freeze` sem o par de volta, o primeiro `pointerdown`, `touchstart` ou `keydown` com a página visível descongela (`thaw`, razão `'gesto'`), na fase de captura. Nunca pausa por isso. Com a página oculta não descongela; soltar o dedo e mover o mouse não acordam. Esc acorda e, como sempre, pede a pausa. O contorno em `src/app/boot.js` (disparar `pageshow`) pode sair: os dois convivem sem acordar duas vezes.
- **`input.active`** (pedido do app): `true` enquanto houver dedo ou botão do mouse com papel de jogo (direção ou ação, acordado), tecla de direção ou de ação apertada, ou controle com o direcional fora da zona morta ou a ação apertada. `false` com os comandos desligados ou congelados. É presença, não o valor do Intent: no Um toque o descanso dirige a prancha com `active` falso; um dedo parado na zona morta, ou segurado através da decolagem, é `active` verdadeiro com Intent neutro. Não contam dedo extra, toque no botão de pausa e dedo "dormindo". `Game._commanding` já usa o valor quando ele existe, em todos os esquemas.
- **QA-30** (Esc com os Ajustes abertos sobre a pausa): o `src/input` só emite `pause` com a fonte; quem decide é o app, e `Game._onPauseCommand` já volta ao menu de pausa nesse caso (árvore atual). Nada a mudar no módulo.
- **QA-52** (Um toque + inverter Y): o esquema passou a ignorar `invertY` por completo; a interface já desliga a opção.
- **QA-07** (treino no Um toque): não há texto de lição no módulo. O que era de entrada está feito (`active`); os textos por esquema estão em `src/app/lessons.js`. O texto de flip do app está certo para o gesto final. O de aéreo do Borda não (11.3).

### 11.6 O que mudou, por arquivo

| Arquivo | Mudança |
|---|---|
| `src/input/pause.js` | Reescrito: decide pela posição (`visibleBox`, `hitBox`), início e fim dentro da forma visível, folga de 10 px, nunca um dedo de jogo; devolve ao jogo o toque desviado |
| `src/input/touch.js` | `has(id)`, `foreign(kind, e, list)` |
| `src/input/index.js` | Liga a pausa nova; mede os limites da superfície (`env.bounds`); espera do puxão nascido no ar (`_takeoff`, `_logY`, `_sinking`); `get active()`; `debug()` ganha `pauseStrays`, `airHold`, `active` |
| `src/input/lifecycle.js` | Descongela com gesto e página visível (QA-14) |
| `src/input/settings.js` | `airPullGrace: 0.12`; `invertY` documentado como "só na água" |
| `src/input/schemes/common.js` | `airReach`, `EDGE` |
| `src/input/schemes/direcao.js` | No ar: curso encolhe perto da borda; `invertY` não vale (serve também ao ar do Borda) |
| `src/input/schemes/umtoque.js` | Ignora `invertY`; limiares do ar seguem a borda da tela |
| `src/input/keyboard.js`, `src/input/gamepad.js` | `active` / `isActive`; gamepad: `invertY` só na água |
| `dev/input.html`, `dev/input.entry.js` | Bancada com o botão de pausa do jogo (`?botao=jogo`, `jogo60`, `-canhoto`); relógio do estado anda com o surfista parado |
| `tests/e2e/input-_sim.cjs`, `input-sim.cjs` | Roteiros de aéreo refeitos (salto carregado, segundo dedo antes/junto/depois, pegadas, retrato, borda da tela); 14 → 22 testes |
| `tests/e2e/input-unit.cjs` | 4 → 8 testes (inverter no ar, curso na borda, espera do puxão, `active`) |
| `tests/e2e/input-pause-edge.cjs`, `input-pause-jogo.cjs` | Novos (11.4) |
| `tests/e2e/input-lifecycle.cjs` | +3 testes (QA-14) |
| `tests/e2e/input-axes.cjs`, `input-schemes.cjs`, `input-desktop.cjs`, `input-_lib.cjs`, `input-all.cjs` | Expectativas do puxão no ar; `active` no teclado e no gamepad; a varredura da pausa entra na suíte |
| `docs/GUIA-DE-CONTROLES.md` | Reescrito (flip, decolagem por esquema, pausa, o que mudou, o que falta conferir em aparelho) |

### 11.7 Testes desta rodada

Últimas execuções, todas depois da última mudança em `src/input` (uma suíte de navegador por vez):

| Comando | Resultado |
|---|---|
| `node tests/e2e/input-all.cjs` | **131 testes, 131 passam, 0 falham** (252 s). Eram 106: +10 da varredura da pausa, +8 do simulador, +4 de unidade, +3 do ciclo de vida |
| `node tests/e2e/qa-pausa.cjs 5194` | **114/114 verificações** (545 s), com a régua ajustada pela direção (espera o plano de abertura nas duas telas "com a dica") |
| `node tests/e2e/qa-entrada.cjs 5194` | **30/30 verificações** (22 s) |
| `node tests/e2e/jogo-fluxo.cjs 5194` | iPhone paisagem, iPhone retrato e iPad paisagem: **9 verificações cada, todas ok** (inclui "pagehide sem pageshow: um toque devolve o jogo com contagem, sem menu") |
| `node tests/e2e/input-pause-jogo.cjs 5194` | **63/63 verificações** (210 s): 9 telas do jogo, 4.020 a 6.088 toques fora do botão por tela, 1.074 a 2.072 deles entregues ao botão pelo Chromium, 0 pausas |
| `npm test` | 235 testes, 235 passam |

Execuções que não valem: `qa-pausa` deu 65/70 quando o meu servidor caiu no meio (11.8) e 112/114 com a régua antiga (as duas telas "com a dica na tela" esperavam a dica antes de o app mostrá-la; a direção ajustou a régua e deu 114/114).

Teste de mutação dos esquemas e do gerenciador (fora do repositório, numa cópia): 21 mutantes — sem encolher o curso na borda, inverter no ar, Um toque invertendo o puxão, sem a espera, espera também para o polegar que já descia, papéis trocados ou ignorados nas pegadas, ação que nunca chega ou sempre ligada, sem recentrar, limiares 10× maiores e menores, relógio parado, espera que não termina no pouso. Os 21 são pegos por pelo menos um teste.

Seis testes que falhavam no começo da rodada: os quatro do flip tinham a expectativa velha (flip com um dedo) e foram reescritos em volta do gesto novo; "tocar sem critério não compensa" media aéreos e passou a medir o que o jogador sem critério de fato perde (a onda acaba cedo na espuma: 18 a 73 m contra 170 m, sem bombada que preste e sem flip); "retrato: no ar os eixos são fixos" passou a usar o segundo dedo.

### 11.8 Limites desta rodada

- Simulador e Chromium emulado. No simulador quem faz o gesto é um roteiro, com tempos exatos; conforto e folga de tempo na mão de uma pessoa não foram medidos.
- A regra de redirecionamento de toque do Safari não é a do Chromium. A pausa não depende mais dela (decide pela posição), mas isso só foi exercitado no Chromium.
- Aro da pausa: nos 1 a 2 px por dentro da borda do botão o toque pode não pausar. O módulo confere o ponto exato do contato contra a forma do botão (o teste usa o pixel inteiro do navegador), e o estado "apertado" pode encolher o botão. Todo pixel a 3 px ou mais para dentro pausa (o teste cobra isso). Errar para o lado de não pausar é a escolha certa aqui.
- Teclado e gamepad: o flip foi conferido no nível do comando (`{steerY: −1, action: true}`), não numa onda inteira jogada por tecla.
- O servidor de desenvolvimento que eu mantinha em segundo plano (porta 5194) foi encerrado pelo limite de tempo da tarefa no meio da primeira execução de `qa-pausa` (que por isso deu 65/70, com `ERR_CONNECTION_REFUSED`). As execuções válidas, abaixo, usaram um servidor que vive só enquanto dura o comando.

### 11.9 O que só uma pessoa com um iPhone pode validar (rodada 3)

1. Tocar ao redor do botão de pausa, dos quatro lados e nos cantos, em pé e deitado, destro e canhoto: só o toque em cima do botão pausa. É o item mais importante.
2. Arrastar um dedo de jogo até o botão de pausa e soltar em cima: não pausa.
3. Flip com dois dedos, nos três esquemas e nas duas pegadas: é confortável? O puxão dado junto com a decolagem sai?
4. Uma virada forte no topo com o segundo dedo na tela, que acabe em decolagem: vira flip sem querer? (11.2, limite.)
5. Flip com o polegar apoiado perto da borda de baixo: a barra de início do iOS rouba o gesto?
6. Salto carregado: soltar o segundo dedo "ao chegar no lábio" é fácil de acertar?
7. Pousar depois do flip tendo esquecido o segundo dedo na tela: o pouso ruim é compreensível para o jogador?
8. Borda: decolar só com o segundo dedo é aceitável, ou parece defeito?
9. Sair do jogo para outro aplicativo e voltar: retoma sozinho? Se ficar parado, o primeiro toque acorda, com contagem e sem pausa?
10. Em pé: "para a borda de baixo do aparelho" é o que a mão faz quando a onda aparece na diagonal?

### 11.10 Pedidos a outras frentes

- **Física:** (a) o Borda não decola com um dedo com assistência (11.3) — decidir entre mudar a porta de decolagem, aceitar e documentar, ou me pedir a saída 2; (b) manter a trava de 0,10 s (11.2) e, se possível, emitir um aviso quando ela recusa um puxão (hoje é silêncio; com a espera do módulo isso só acontece com o polegar que já vinha descendo); (c) o pouso agarrado custa caro (`0,32 + 0,3·a`): se a intenção é essa, o jogo precisa dizer ao jogador por quê.
- **App:** (a) lição de aéreo do Borda: trocar o texto por algo como "Segure o segundo dedo na subida e solte ao chegar no lábio" enquanto a física não mudar; (b) na lição de flip, acrescentar "solte o segundo dedo antes de pousar"; (c) o contorno do QA-14 em `boot.js` pode sair; (d) pode deixar de mandar `invertY` no Um toque (hoje é ignorado, tanto faz).
- **Interface:** se o aviso "Sem altura para o flip" não estiver aparecendo na tela, o guia promete que aparece (a física emite o evento `warn` e `game.js` o repassa ao HUD; não conferi o desenho).
- **Direção:** decidir sobre `airPullGrace` (11.2) e sobre o Borda (11.3).

