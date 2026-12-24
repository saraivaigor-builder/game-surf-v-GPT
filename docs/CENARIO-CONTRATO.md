# Contrato do cenário (render ⇄ cenário das praias)

Dois donos, uma fronteira:

- **Render** (`src/render/view.js`, `camera.js`, água, céu, efeitos): chama o cenário, posiciona, atualiza, descarta.
- **Cenário** (`src/render/scenery.js` e `src/render/scenery/**`): constrói o litoral de cada praia.

Nenhum dos dois edita os arquivos do outro. O que um precisa do outro passa por este contrato.

## 1. O problema que este contrato resolve

A câmera de jogo olha **para o mar** (a face da onda encara a praia; a câmera fica do lado da areia).
Morro, prédio e igreja em terra ficam atrás da câmera. Para a praia ser reconhecível:

1. **No jogo** (câmera para o mar, guinada de 13° a 60° para a frente da linha): o que identifica a praia
   tem de estar **no mar ou avançando sobre ele** — ilhas, lajes, costões, pontas, a costa que se curva ao longe.
2. **Na seleção de praias e nos replays** (câmera `praia`, `drone`, `lateral`): aparece o lado de terra —
   areia, restinga, quiosques, prédios, serra, a igreja, a pedra.

Cada praia precisa funcionar nas duas leituras.

## 2. Coordenadas (geográficas, sem espelhamento)

O cenário é **geográfico**: os Dois Irmãos ficam onde ficam, seja a onda esquerda ou direita.

- `x`: ao longo da praia. **Olhando da areia para o mar, +x fica à direita.** É o mesmo `X_mundo` da onda
  (`X_mundo = side·s`; `side = +1` esquerda, `−1` direita). O pico (takeoff) fica em `x = 0`.
  Uma esquerda corre para +x; uma direita, para −x.
- `z`: distância à linha d'água. `z > 0` terra adentro, `z < 0` mar afora.
- `y`: altura (m). Nível médio do mar em `y = 0`.
- Unidades em metros. Escala real onde der; pode comprimir distâncias de fundo (ilha a 5 km pode ficar a 2,5 km
  com altura proporcional) desde que a silhueta e a posição angular vistas do pico fiquem certas.

## 3. Interface

```js
import { buildScenery } from './scenery.js';

const group = buildScenery(beach, env, opt);
// beach: item de src/data/beaches.js (usa beach.id; beach.scenery traz areia, água, pistas de fundo)
// env:   Environment do render (env.uniforms: sol, névoa, cores do céu, uTime) — usar GLSL_ENV/GLSL_OUT de env.js
// opt:   { res?: number (32 baixo … 56 alto), sand?: [r,g,b] linear, nivel?: 'baixo'|'medio'|'alto', hour?: string }
```

Devolve um `THREE.Group` com:

| Campo | Obrigatório | Significado |
|---|---|---|
| filhos | sim | qualquer número de malhas (respeitar o orçamento da seção 5) |
| `userData.geographic = true` | sim | a view **não** espelha (`scale.x` fica 1) |
| `userData.update(dt, ctx)` | não | chamado a cada quadro; `ctx = { time, hour, wind: {offshore, lateral}, camera }` |
| `userData.dispose()` | não | libera geometrias, materiais e texturas; se faltar, a view percorre o grupo e descarta |
| `userData.landmarks` | não | `[{ id, name, x, y, z }]` — pontos de interesse (para a câmera `praia` enquadrar) |
| `userData.lineup` | não | `{ x, y?, z, lookX, lookY, lookZ, fov }` — sugestão de enquadramento da câmera `praia` |
| `userData.sun` | não | `{ [hora]: { az, el } }` — posição do sol (ou da lua, em `noite`) por hora do dia, na mesma convenção de `beach.sol` da view. Coerente com a orientação real da praia: no Arpoador o sol se põe atrás dos Dois Irmãos; no litoral norte de SP ele nasce no mar e se põe atrás da serra. A view usa quando existir; senão, o preset da hora. |

Obrigações da view (render):

- não assumir `children[0]`; descartar por `userData.dispose()` ou percorrendo o grupo;
- `scale.x = 1` quando `userData.geographic`; continua movendo `position.z = shoreZ` (a praia chega);
- chamar `userData.update(dt, ctx)` a cada quadro, se existir;
- reconstruir o cenário só em `setBeach` (e quando o nível de qualidade mudar de faixa), nunca por quadro;
- aplicar `userData.sun[hora]` em `setBeach`, quando existir (sol, céu, reflexo e luz seguem a mesma direção);
- plano de abertura: `setCamera('jogo', { intro: segundos })` começa num enquadramento que mostra o marco da praia
  (`userData.landmarks[0]`, ou o `lineup`) e chega ao enquadramento de jogo em `segundos`, sem corte;
- modo de câmera novo **`setCamera('praia')`**: vista do line-up, da água para a areia, lenta, usando
  `userData.lineup` quando houver. É o fundo da tela de seleção de praias.

## 4. O que o cenário pode ler de `beach`

`beach.id`, `beach.name`, `beach.region`, `beach.scenery = { sand, water, coast, backdrop[], props, crowd }`,
`beach.leftShare`. A composição detalhada de cada praia mora em `src/render/scenery/` (dado do cenário),
não em `src/data/beaches.js`.

## 4.1 Decisão de direção: o marco vence a geografia angular

Para o marco aparecer durante a onda, as enseadas podem fechar em arcos de 40° a 60° e morros e ilhas podem ser
aproximados ou deslocados. Vale mais o jogador ver os Dois Irmãos enquanto surfa a Cacimba do que o ângulo exato
visto do pico. Cada desvio fica registrado em `docs/relatorios/cenario.md`.

## 4.2 Corredor de surfe (regra dura)

A view mantém a onda em z = 0 do mundo e move o cenário: `position.z = shoreZ`, que cai de 200 m para 48 m
enquanto a onda anda. O surfista percorre `x = ±s` ao longo da praia. Logo, em coordenadas do cenário (origem na
linha d'água, z negativo = mar), **nada pode ficar acima da água dentro de**

```
|x| ≤ surfCorridor(beach).halfWidth      (de 227 m no Félix a 402 m em Itaúna)
zFar (−260 m) ≤ z ≤ zNear (−15 m)
```

`surfCorridor(beach)` está em `src/data/beaches.js`. Pontas, costões e lajes ficam com |x| maior que `halfWidth`;
ilhas e marcos no mar ficam além de `zFar` (mais fundo que −260 m) e crescem para compensar a distância. O marco
continua tendo de aparecer no quadro de jogo — agora longe, como na vida. Há um teste automático que amostra a
malha de cada praia e falha se algum vértice acima de 0,3 m cair dentro do corredor.

## 5. Orçamento

| Nível | Draw calls do cenário | Triângulos | Texturas |
|---|---|---|---|
| baixo | ≤ 3 | ≤ 9 mil | ≤ 1 atlas 512² |
| médio | ≤ 5 | ≤ 18 mil | ≤ 2 atlas 1024² |
| alto | ≤ 7 | ≤ 30 mil | ≤ 2 atlas 1024² |

Sem requisição de rede: tudo procedural ou gerado em canvas na carga. Montagem de uma praia em menos de 120 ms
no Chromium deste container (é o que dá para medir aqui). Nada de sombra dinâmica no cenário.
