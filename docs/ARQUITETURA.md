# MARÉ ALTA — contrato de arquitetura

Leia inteiro antes de escrever código. Este arquivo é o acordo entre as disciplinas: quem é dono de
quê e como os módulos conversam. Quem precisar mudar um contrato avisa a direção no relatório final
em vez de mudar em silêncio.

## 1. O que estamos construindo

Jogo de surfe brasileiro para navegador, mobile-first (iPhone e iPad, Safari e navegadores internos
de aplicativos), em três.js (WebGL 2). A versão anterior fracassou porque o surfista era um cursor
dentro de uma caixa 2D sobre uma foto: sem direção, sem inércia, sem onda. Tubo e backflip eram
mini-jogos de tempo. Aqui é o contrário: **uma onda geométrica que quebra de verdade e um surfista
que é um corpo com velocidade e direção sobre essa superfície**. Nada é trilho. Nada é roteirizado.

Prioridades da direção, nesta ordem: jogabilidade (40%), interface (25%), gráficos (15%), física e
animação (10%), som (5%), progressão (5%). Em conflito, vence a jogabilidade.

Princípios tirados da pesquisa (ver `docs/pesquisa/`):

1. Velocidade vem da onda e da linha escolhida. Não existe botão de acelerar.
2. Um polegar joga o jogo inteiro. O segundo polegar só acrescenta profundidade.
3. Os fundamentos têm assistência; a dificuldade mora nas manobras.
4. Manobra bem-feita devolve velocidade. Manobra malfeita cobra.
5. Combo com risco: cair perde o que não foi garantido. Repetir vale menos.
6. A onda avisa o que vai fazer (crista penteando antes de fechar). O jogador nunca é surpreendido sem sinal.
7. Recomeçar leva menos de dois segundos.

## 2. Regras gerais

- JavaScript ES2020 em módulos, sem TypeScript, sem framework. Única dependência de runtime: `three`.
- Tipos documentados com JSDoc. Identificadores em inglês; termos de surfe em português quando são
  dado de jogo (`'parede'`, `'fechada'`). Comentários curtos em português.
- Todo texto visível ao jogador em português brasileiro, com acentuação correta.
- Nenhuma requisição de rede em tempo de execução. Fontes, modelos e sons ficam no projeto.
- Nada de `alert`, `confirm`, `prompt`. Nada de `localStorage` sem `try/catch` (use `core/storage.js`).
- Não instale Playwright nem rode `playwright install`. Use `require('playwright')` em scripts `.cjs`
  (o Chromium headless já vem pronto e renderiza WebGL 2 por software, sem argumentos extras).
- Build: `node tools/build.mjs --dev --out dist-<seu-nome> --serve --port <sua-porta>`. Cada agente
  usa pasta e porta próprias. Bancadas de teste ficam em `dev/<nome>.html` + `dev/<nome>.entry.js`.
- Só edite arquivos da sua área (seção 3). Não apague trabalho alheio. Não faça `git commit`.

## 3. Mapa e donos

```
src/
  core/        rng.js math.js (direção)            utilidades puras
  sim/         SIMULAÇÃO PURA, determinística, roda em Node sem DOM
    wave.js      (direção)  geometria e cronograma da onda — API congelada, ver seção 5
    surfer.js ride.js tricks.js scoring.js bots.js  (física/gameplay)
  input/       (controles)  toque, teclado, gamepad → Intent
  render/      (artista técnico)  three.js: onda, oceano, céu, cenário, câmera, partículas
    surfer/    (animação)   personagem, prancha, poses
  audio/       (som)        motor de áudio procedural e trilhas
  ui/          (UX/UI)      telas, HUD, marca
  data/        (direção)    praias, pranchas, surfistas, catálogo de manobras
  app/ main.js (direção)    laço principal, máquina de estados, integração
public/        (UX/UI)      index.html, css, fontes, ícones
tests/sim/     (física/gameplay)   node --test
tests/e2e/     (controles, QA)     Playwright .cjs
dev/           bancadas de cada agente
docs/          pesquisa, este contrato, relatórios
```

## 4. Convenções de espaço e tempo

- Unidades: metros, segundos, radianos. Passo fixo da simulação: `DT = 1/120 s`.
- **Referencial da onda.** A simulação acontece no referencial que viaja com a onda.
  - `s`: ao longo da crista. A onda quebra no pico (`s = 0`) e descasca para `+s`. "Descer a linha" é ir para `+s`.
  - `y`: altura, `0` = nível do mar.
  - `z`: perpendicular à crista, `+z` aponta para a praia. A parede fica perto de `z = 0`.
  - `u`: coordenada da face. `u ∈ [−1, 0]` flat à frente; `u ∈ [0, 1]` face surfável do cavado ao lábio; `u ∈ (1, 2]` lado de dentro do lábio (teto do tubo).
- **Lado da onda.** A simulação é canônica (sempre descasca para `+s`). Direita ou esquerda é espelhamento
  feito pelo render: `X_mundo = side · s`, com `side = −1` para direitas e `+1` para esquerdas (vista da
  praia, a direita corre para a esquerda da tela). Vetores da simulação `(x, y, z)` viram `(side·x, y, z)`.
  Frontside/backside sai de `side` e da base do surfista (regular fica de frente para a onda nas direitas).
- **Determinismo.** `sim/` só usa `core/rng.js` para aleatoriedade, nunca `Math.random` nem relógio.
  Mesma semente + mesma sequência de Intents = mesmo resultado, bit a bit. É isso que permite replay,
  bots de teste e desafios diários iguais para todo mundo.

## 5. API da onda (`sim/wave.js`) — congelada

```js
import { Wave, makeWaveSpec, SECTION_KINDS, G } from '../sim/wave.js';
const spec = makeWaveSpec(parametrosDoPico, seed);   // seções, alturas, velocidades de quebra
const wave = new Wave(spec);

wave.H0, wave.c, wave.length, wave.duration, wave.tau, wave.flatLen, wave.backLen
wave.breakTime(s)          // Tb(s): quando o ponto s começa a quebrar
wave.curlS(t)              // onde está o curl no instante t
wave.peelSpeed(s)          // velocidade do curl em s (m/s)
wave.sectionAt(s)          // {kind, len, peel, hollow, hm}
wave.column(s, t, o)       // perfil transversal → preenche o (reutilize o objeto)
wave.front(o, u, out)      // ponto da frente: z, y, tz, ty (tangente unitária), J (m por unidade de u), th
wave.back(o, w, out)       // ponto do dorso, w ∈ [0,1] (ponta do lábio → mar atrás): z, y
wave.frame(s, u, t, out)   // referencial local: x,y,z, tu, ts, n (unitários), J, slope, col
wave.flow(o, y)            // velocidade da água subindo a face no referencial da onda (m/s)
wave.heightAt(o, z, out)   // superfície sob um ponto: y, u, region 'flat'|'face'|'back'
wave.roofAt(o, z)          // altura do teto do tubo sobre z, ou Infinity
```

Campos da coluna `o`: `d` (segundos desde que quebrou; negativo = não quebrou), `phi = d/tau`
(`< 0` parede intacta, `0..1` lábio sendo lançado, `> 1` espuma), `H`, `Hc`, `ho` (cavidade 0..1),
`hl` (força do lábio), `sig` (0 ombro → 1 parede crítica), `lam`, `kap`, `kc` (colapso em espuma 0..1),
`thF`, `lipArc`, `thTop`, `A`, `B`, `zc`, `zWall`, `dip`, `foamLine` (u acima do qual a face é espuma),
`aer` (aeração 0..1), `feather` (crista penteando: aviso de que vai quebrar), `covered`, `zTip`, `yTip`.

Quem é dono de `sim/` pode ajustar constantes e corrigir bugs em `wave.js`, e pode **acrescentar**
campos e métodos. Não pode renomear nem remover o que está acima. Toda mudança entra no relatório.

## 6. Intent — o que os controles entregam à simulação

```js
/** @typedef {{ steerX:number, steerY:number, action:boolean }} Intent */
```

- `steerX, steerY`: direção para onde o jogador quer **ir**, no espaço da face. `+X` = descer a linha
  (`+s`), `+Y` = subir a face (para o lábio). O módulo (0..1) é a intensidade: pouco = curva longa,
  tudo = curva no limite da borda. `(0, 0)` = neutro (a prancha mantém a linha).
- `action`: segundo dedo/botão pressionado. Na face: agachar, travar (stall), carregar o salto. No ar: grab.
- No ar, a simulação lê `steerX` como giro e `steerY` como flip (detalhes com a física).
- Os valores são quantizados pelo módulo de input antes de chegar à simulação (`steer` em passos de
  1/127) para o replay reproduzir exatamente a partida.
- Todos os esquemas de controle (direção absoluta, borda relativa, um toque) reduzem a isto. Os
  esquemas relativos recebem o estado do surfista para converter.

## 7. Ride — o que a simulação entrega ao resto

```js
import { Ride, DT } from '../sim/ride.js';
const ride = new Ride({ wave: spec, seed, side, board, surfer, rules: 'arcade'|'competitivo', assist: 0..1 });
ride.step(intent);     // avança exatamente DT
ride.state             // SurferState, mutado no lugar
ride.wave              // instância de Wave
ride.drainEvents()     // eventos desde a última chamada
ride.score             // placar (ver física/gameplay)
ride.done              // a onda acabou
```

`SurferState` (campos mínimos; a física pode acrescentar):

| campo | significado |
|---|---|
| `t` | tempo da simulação (s) |
| `phase` | `'drop'`, `'face'`, `'air'`, `'floater'`, `'wipeout'`, `'out'` |
| `s`, `u` | coordenadas na face |
| `pos`, `vel` | `{x,y,z}` no referencial da onda (m, m/s) |
| `speed` | módulo da velocidade (m/s) |
| `fwd`, `up` | vetores unitários: bico da prancha e normal do deck |
| `rail` | −1..1, inclinação na borda (sinal = lado da curva) |
| `gforce` | carga normal em g (compressão das pernas) |
| `crouch` | 0..1 |
| `slide` | 0..1, rabeta derrapando |
| `turnRate` | rad/s, com sinal |
| `phi`, `sig`, `inFoam`, `covered`, `tubeDepth` | contexto da onda no ponto do surfista |
| `curlDist` | `s − curlS(t)`: distância à frente do curl (m) |
| `airTime`, `airHeight`, `spin`, `flip`, `grab` | estado do aéreo |
| `balance` | 0..1, 1 = firme, 0 = caindo |
| `side`, `stance`, `frontside` | lado da onda, base (`'regular'`/`'goofy'`), de frente para a onda |

Eventos (`{type, t, ...}`): `takeoff`, `turn` (curva forte: `power`, `pos`, `dir` — gera spray e som),
`trick` (`id`, `name`, `points`, `quality`), `combo`, `launch`, `land` (`quality`), `tubeIn`,
`tubeOut` (`time`, `clean`), `floaterIn`, `floaterOut`, `wipeout` (`cause`), `end` (`reason`).

## 8. Laço principal e a regra de ouro da pausa

- `requestAnimationFrame` + acumulador de passo fixo. No máximo 6 passos por quadro; se o aparelho não
  aguenta, o jogo fica em câmera lenta em vez de travar em espiral.
- **A pausa só existe por comando intencional**: toque que começa e termina no botão de pausa, ou tecla
  Esc/P, ou Start no gamepad. Nenhum outro caminho de código chama `pause()`.
- `blur`, `focus`, `resize`, `orientationchange`, `pointercancel`, `touchcancel`: **nunca** pausam e
  nunca abrem menu. No máximo soltam os dedos virtuais e recalculam o layout.
- App em segundo plano (`visibilitychange` oculto, `pagehide`): a simulação e o áudio congelam em
  silêncio, sem menu. Ao voltar, a partida retoma sozinha após uma contagem curta.
- A área de jogo escuta **Touch Events** com `preventDefault()` (listeners não passivos). Isso elimina
  os cliques de compatibilidade que o iOS e os webviews disparam depois de um gesto — a causa da pausa
  fantasma da versão anterior. Não há `click` delegado no documento durante a partida.
- Durante a partida o HUD tem `pointer-events: none`, exceto o botão de pausa, pequeno, no canto
  superior, longe dos polegares.

## 9. Render, áudio e UI

```js
// render/view.js
const view = new GameView(canvas, { quality });   // cria renderer, cena, câmera
view.setBeach(beach, conditions);                 // céu, luz, cenário, cor da água
view.setRide(ride);                               // liga onda + estado; side define o espelhamento
view.update(dtReal);                              // por quadro: malha da onda, surfista, partículas, câmera
view.onEvent(ev);                                 // spray, respingo, tremor de câmera
view.resize(); view.setCamera('jogo'|'tubo'|'replay'|'menu');

// audio/engine.js
audio.unlock(); audio.setVolumes(musica, efeitos); audio.frame(state, dtReal); audio.onEvent(ev);
audio.music.play(id); audio.suspend(); audio.resume();

// ui/
ui.show(tela, dados); ui.hud.update(state, score); ui.hud.onEvent(ev);
```

Qualidade adaptativa: o render mede o tempo de quadro e ajusta resolução interna, densidade da malha
e número de partículas para segurar 60 FPS.
