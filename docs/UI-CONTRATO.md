# MARÉ ALTA — contrato entre o app e a interface

Complementa `docs/ARQUITETURA.md`. O app (`src/app`, direção) é dono do estado e das regras. A interface
(`src/ui`, `public/`) só desenha o que recebe e avisa o que o jogador tocou. A interface nunca lê
`localStorage`, nunca importa `sim/`, `render/`, `audio/` nem `input/`, e nunca decide regra de jogo.
Pode importar `src/data/*` só para tipos e nomes (os dados chegam prontos nos payloads).

## 1. Estrutura da página

```html
<div id="app">
  <canvas id="gl"></canvas>   <!-- three.js: sempre visível, inclusive atrás dos menus -->
  <div id="touch"></div>      <!-- camada de toque da partida (módulo de input) -->
  <div id="ui"></div>         <!-- telas, HUD e sobreposições (este contrato) -->
</div>
```

O menu é cinematográfico: o oceano 3D continua vivo atrás das telas. Toda tela é translúcida por
padrão e garante legibilidade com véus de gradiente, não com painéis opacos de ponta a ponta.

## 2. API

```js
import { createUI } from '../ui/index.js';
const ui = createUI(document.getElementById('ui'), { onAction });   // onAction(type, payload)

ui.show(screen, data)      // troca de tela com transição curta (≤ 250 ms). data é um objeto simples.
ui.patch(data)             // atualiza a tela atual sem transição (ex.: trocou a maré na seleção de praia)
ui.hide()                  // nenhuma tela (partida em andamento)
ui.current                 // id da tela visível, ou null
ui.overlay(kind, data)     // sobreposição durante a partida: 'pausa' | 'contagem' | 'dica' | 'replay' | null
ui.toast(text, kind)       // aviso curto: kind 'info' | 'conquista' | 'erro'
ui.resize()                // o app chama em resize/orientationchange

ui.hud.show(opts)          // opts: { mode, rules: 'arcade'|'competitivo', scheme, lefty }
ui.hud.hide()
ui.hud.update(frame)       // a cada quadro. Só toca no DOM quando o valor exibido muda.
ui.hud.onEvent(ev)         // HudEvent (seção 5)
ui.hud.pauseButton         // HTMLElement. O módulo de input liga os toques nele; a UI NÃO põe listener.
ui.replay.update({ t, duration, playing, speed })
```

Regras duras (vêm do erro mais grave da versão anterior — menu de pausa abrindo sozinho):

- Nenhum listener em `document`, `window` ou `body`. Cada botão escuta o próprio `click`.
- Tela escondida fica com `display: none` (e `inert`), nunca só transparente.
- Com `ui.hide()`, `#ui` fica com `pointer-events: none`. Só o botão de pausa aceita toque, e quem
  trata o toque dele é o módulo de input (`src/input/pause.js`), não a UI.
- A UI nunca chama pausa por conta própria e não reage a `blur`, `focus`, `visibilitychange`, `resize`.
- Botões de menu com `touch-action: manipulation`; nada de `:hover` como único sinal de estado.

## 3. Telas, dados e ações

Cada tela recebe `data` e emite ações por `onAction(type, payload)`.

| Tela | `data` | Ações emitidas |
|---|---|---|
| `carregando` | `{ progress: 0..1, tip }` | — |
| `abertura` | `{ version }` | `abrir` (primeiro toque; o app destrava o áudio) |
| `inicio` | `{ profile, beach, conditions, daily, champ, surfer, board }` | `surfar` (joga já, na última praia), `ir {to}` com `to` ∈ `praias`, `quiver`, `ajustes`, `treino`, `campeonato`, `desafio`, `recordes`, `bateria` |
| `praias` | `{ regions, beaches, selected, conditions, mode, difficulty, difficulties, options }` | `praia {id}`, `condicao {key, value}`, `dificuldade {id}`, `surfar`, `voltar` |
| `quiver` | `{ surfers, boards, surferId, boardId, profile }` | `surfista {id}`, `prancha {id}`, `voltar` |
| `ajustes` | `{ settings, schemes, grips, difficulties, tracks, fromGame }` | `ajuste {key, value}`, `apagar-progresso`, `voltar` |
| `treino` | `{ lessons }` | `licao {id}`, `voltar` |
| `resultado` | `{ mode, rules, beach, wave, session, xp, heat }` | `outra-onda`, `replay`, `trocar-praia`, `sair` |
| `bateria` | `{ heat }` | `proxima-onda`, `sair` |
| `campeonato` | `{ champ }` | `disputar`, `voltar` |
| `desafio` | `{ daily }` | `surfar`, `voltar` |
| `recordes` | `{ records, bestWaves }` | `replay {id}`, `voltar` |

Sobreposições (`ui.overlay`):

| Tipo | `data` | Ações |
|---|---|---|
| `pausa` | `{ mode, beach, canRestart }` | `continuar`, `reiniciar`, `ir {to:'ajustes'}`, `sair` |
| `contagem` | `{ n }` (3, 2, 1; some sozinha) | — |
| `dica` | `{ title, text, icon, progress }` — treino; não bloqueia o toque | — |
| `replay` | `{ title }` | `replay-play`, `replay-velocidade {value: 1|0.5|0.25}`, `replay-camera`, `replay-sair` |

`options` na tela `praias`: `{ sizes, winds, tides, hours, sides }` — listas de `{id, name, note?, disabled?}`
já filtradas para o pico selecionado (o Boldró só tem maré seca; só o Arpoador tem noite).

## 4. Formato dos dados

Praias, pranchas e surfistas chegam como os objetos de `src/data/beaches.js`, `boards.js` e
`surfers.js`, acrescidos de campos de perfil:

```js
BeachView   = Beach   & { record: { arcade: number, nota: number } | null, thumb?: string }
BoardView   = Board   & { locked: boolean, unlockText?: string }
SurferView  = Surfer  & { locked: boolean }
Conditions  = { size, wind, tide, hour, side }            // ids de data/beaches.js

Profile = { level, xp, xpPrev, xpNext, title }             // title: 'Prego', 'Local', 'Fera'...
Settings = {
  scheme: 'direcao'|'borda'|'umtoque', sensitivity: 0.5..2,
  grip: 'livre'|'lados',      // 'lados' = um lado da tela dirige, o outro é ação
  lefty: boolean,             // canhoto: troca os lados (só faz efeito com grip 'lados')
  invertY: boolean,           // arrastar para baixo = subir a face
  difficulty: 'iniciante'|'intermediario'|'avancado'|'profissional',
  volMusic: 0..1, volSfx: 0..1, volAmbience: 0..1, track: 'auto'|string,
  quality: 'auto'|'alta'|'media'|'baixa', haptics: boolean, cameraShake: boolean,
}

WaveResult = {
  points,                       // pontuação arcade da onda
  nota, judges, label,          // competitivo: média 0–10, as 5 notas, 'Excelente'|'Muito bom'|'Bom'|'Regular'|'Fraco'
  tricks: [{ name, points, quality: 0..1, count }],
  bestCombo: { points, mult, count } | null,
  tubeTime, maxSpeed /* km/h */, airMax /* m */, duration /* s */,
  endReason,                    // texto pronto: 'Saiu pelo ombro', 'A onda fechou', 'Caiu no pouso'...
  newRecord: boolean,
}
Session = { waves, best, bestNota, total }
Xp      = { gained, level, levelUp: boolean, unlocked: [{ kind: 'prancha'|'titulo', name }] }

Heat = {
  title,                        // 'Quartas de final · Etapa 3 · Maresias'
  wavesLeft, wavesTotal,        // a bateria é contada em ondas: valem as duas melhores
  me:     { name, waves: [nota...], best: [n1, n2], total },
  rivals: [{ name, waves: [...], best: [n1, n2], total }],
  need,                         // nota que falta para virar, ou null
  finished, placing, advanced,
}
Champ = {
  season, stageIndex,
  stages: [{ beachId, name, place, done, placing, points }],
  ranking: [{ pos, name, points, me: boolean }],
  nextRound,                    // 'Oitavas de final'
}
Daily = { dateText, beach, conditions, goal: { text, target, unit }, best, done, streak }
Lesson = { id, title, text, done, stars }
Record = { beach, arcade, nota, tube, speed, date }
BestWave = { id, beach, points, nota, dateText, tricks: [name...] }
```

## 5. HUD

`ui.hud.update(frame)`:

```js
HudFrame = {
  phase,                 // 'drop'|'face'|'air'|'floater'|'wipeout'|'out'
  points,                // pontos já garantidos nesta onda
  pending, mult, chain,  // combo aberto: pontos-base, multiplicador, nº de manobras (0 = sem combo)
  comboTime,             // 0..1: quanto falta para o combo fechar sozinho
  speed, speedNorm,      // km/h e 0..1
  tube, tubeTime,        // dentro do tubo (boolean) e há quantos segundos
  balance,               // 0..1 (só aparece quando está em risco: tubo, floater, pouso)
  air, airTime, spin,    // no ar (boolean), segundos, graus girados
  progress,              // 0..1 quanto da onda já passou
  nota,                  // competitivo: nota parcial ao vivo, ou null
  wavesLeft, need,       // bateria: ondas restantes e nota necessária, ou null
}
```

`ui.hud.onEvent(ev)`:

```js
{ type: 'manobra', name, points, quality: 0..1, label }   // label: 'Perfeita' | 'Limpa' | 'No limite' | 'Suja'
{ type: 'combo-fechado', points, mult, count }
{ type: 'combo-perdido', points }
{ type: 'tubo-entrou' } | { type: 'tubo-saiu', time, clean }
{ type: 'queda', cause }                                   // 'Pouso torto', 'A cortina te pegou'...
{ type: 'aviso', text }                                    // 'Seção fechando'
{ type: 'recorde', text }
{ type: 'fim', reason }
```

Princípios do HUD: minimalista; nada no terço inferior em retrato nem nos cantos inferiores em
paisagem (zona dos polegares); nome da manobra no alto e ao centro; botão de pausa pequeno no canto
superior, respeitando `env(safe-area-inset-*)`; números com algarismos tabulares; sem piscar a cada
quadro. O jogador olha para a onda, não para o HUD.

## 6. Acréscimos da rodada pós-QA

Tudo aqui é opcional: a interface deduz o que falta, e o app já envia todos.

**Atributos em `#ui`** (a interface liga; CSS e testes leem):

| Atributo | Quando |
|---|---|
| `data-sobre="pausa\|contagem\|replay"` | há uma sobreposição na frente da partida (vazio = nenhuma) |
| `data-dica="1"` | a dica do treinador está na tela (não é sobreposição: a onda continua) |
| `data-dica-longa="1"` | a dica tem mais de 76 letras e ocupa a largura toda |
| `data-abertura="1"` | plano de abertura da onda em curso: o HUD fica invisível, os controles já valem |
| `data-fontes="1"` ou `"falha"` | as fontes carregadas depois do primeiro quadro já estão valendo |

**`HudFrame`** ganhou: `intro` (segundos que restam do plano de abertura), `rescue` e `waveLag` (a onda está esperando o
jogador), `heatLabel`/`heatValue` (bloco da bateria, por exemplo "Precisa de" e "6,58") e `heatTone`
(`'agua'|'sol'|'coral'|'espuma'`).

**Eventos do HUD**: `aviso` aceita `kind` (`'ultima'` para "Última seção", `'espuma'`, `'fechando'`), `in` (segundos até
acontecer), `last`, `push`, `window`, `left`; `fim` traz `text` (frase pronta) e `reason`/`code` (`'time'`, `'wipeout'`,
`'foam'`, `'closeout'`, `'kickout'`).

**Bateria (`HeatView`)**: `ahead`, `canTurn`, `need`, `needSum`, `missing`, `statusText`, `wavesText`. Quem está atrás
nunca lê "na frente": a frase vem pronta do app.

**Pausa**: `costsWave`, `restartLabel`, `restartNote`, `quitNote`, `wavesLeft` (na bateria, reiniciar gasta a onda e a
pausa avisa).

**Resultado**: `wave.endCode`; **campeonato**: `champ.xpEarned`, `champ.heat { wavesDone, wavesTotal, interrupted }`;
**desafio do dia**: `day.note`; **armazenamento**: `storage { ok, text }` (aviso único quando o navegador não deixa gravar).

**API**: `ui.fonts = { ready, now() }` (fontes tardias aplicadas só em momento seguro, sem salto numa tela aberta).
