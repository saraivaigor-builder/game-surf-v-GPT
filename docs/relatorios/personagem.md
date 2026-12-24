# Personagem, prancha e animação — relatório

Área: `src/render/surfer/**`, `tools/character/**`, `public/assets/character/**`, `dev/surfer.html`,
`dev/surfer.entry.js`, `docs/capturas/surfer-*.png`. Nenhum arquivo fora dela foi alterado e não houve commit.

## 1. Caminho seguido

**MakeHuman (malha base hm08), como pedido.** Não foi preciso cair no plano B (malha procedural).
O corpo do jogo é a malha humana do MakeHuman, deformada pelos alvos de morph oficiais, simplificada e
re-esqueletada por um pipeline próprio em Node. Roupas, cabelo, olhos, prancha, materiais e toda a animação
são originais deste projeto.

## 2. Dados de terceiros e licença

| O quê | Origem | Licença | Onde está |
|---|---|---|---|
| Malha base `base.obj` (hm08) | github.com/makehumancommunity/makehuman, commit `a8bc2d54ff0ac92e78ff71431b1023eda42bf482` | CC0 1.0 | `tools/character/vendor/makehuman/data/3dobjs/base.obj` |
| 47 alvos de morph (`.target`): macro (gênero, músculo, peso, altura, proporção, etnia), busto, tronco, abdômen, braços/pernas | idem | CC0 1.0 | `tools/character/vendor/makehuman/data/targets/**` (lista exata em `tools/character/targets-usados.json`) |
| Esqueleto `default.mhskel` e pesos `default_weights.mhw` | idem | CC0 1.0 | `tools/character/vendor/makehuman/data/rigs/` |

Arquivo de licença lido antes de qualquer uso: `tools/character/vendor/makehuman/LICENSE.md` (texto integral
do CC0 em `LICENSE.ASSETS.md`, mesma pasta). Trecho da seção C:

> The assets are defined as any data contributing to the graphical output of MakeHuman. This includes:
> The base mesh and proxies · Targets and modifiers · Textures · Clothes (any MHCLO-based asset) · Poses and expressions.
> **These assets have been released under CC0 1.0 Universal.** In summary this means that to the fullest extent
> possible, it is the intention of the MakeHuman project that anyone can do whatever they want with it.

Confirmações nos próprios arquivos: cabeçalho de `base.obj` e de cada `.target` — "This asset was explicitly
released as CC0 in september 2020"; `default.mhskel` e `default_weights.mhw` trazem `"license": "CC0"`.

O que **não** foi usado, por licença ou por não estar acessível:

- Código-fonte do MakeHuman (AGPL, linha 29 do `LICENSE.md`): nada copiado nem executado. Os arquivos são
  lidos como dados por um parser próprio (`tools/character/lib/mh.mjs`).
- Roupas, cabelos, texturas de pele e proxies da comunidade (`makehuman-assets`): o repositório não estava
  acessível nesta rede (não insisti) e, de todo modo, parte tem licenças variadas. Roupas, cabelo e pele
  foram feitos aqui.

Nota de origem com o commit: `tools/character/vendor/makehuman/ORIGEM.md`.

## 3. Pipeline (`node tools/character/build.mjs`, ~75 s, determinístico)

1. Lê `base.obj` (19 158 vértices; o corpo é o grupo `body`, 26 756 triângulos) e aplica os alvos com a
   mesma ponderação dos modificadores macro do MakeHuman. Dois corpos atléticos: **m** (1,76 m) e **f** (1,68 m).
2. Descarta a geometria auxiliar (cubos de junta, saia/meia/cabelo guia, dentes, língua, cílios); dos
   globos oculares aproveita só a metade da frente.
3. Esqueleto de jogo de **39 ossos** (raiz, quadril, 4 de coluna, 2 de pescoço, cabeça; por lado: clavícula,
   braço ×2, antebraço ×2, mão, polegar ×2, dedos ×2, coxa ×2, canela, pé, dedos do pé), com referenciais de
   repouso alinhados ao mundo. Os 163 ossos do MakeHuman são absorvidos nesses 39 e os pesos somados; no
   máximo 4 influências por vértice, normalizadas.
4. Oclusão de ambiente local por vértice e máscaras pintadas (lábios, sobrancelhas, aréola) a partir dos pesos.
5. Simplificação por colapso de arestas (QEM) com orçamento por região (corpo/pés/mãos/cabeça =
   6501/1024/1640/3975), penalidade para diferença de pesos, costuras de UV e bordas preservadas, rosto
   protegido. Resultado: **13 140 triângulos**.
6. Roupas por casca: recorte da malha do corpo pelo zero de um campo escalar (cós, barra, gola, cava),
   inflada ao longo da normal, com os mesmos pesos: bermuda (barra mais solta), lycra de competição, short john,
   top e biquíni/sunga. Cada peça marca os triângulos do corpo que esconde (não são desenhados quando vestida).
7. Cabelo por casca do couro cabeludo recortada pela linha do cabelo, com volume e borda erodida em fios:
   curto, raspado, médio, cacheado, preso (coque), rabo e trança (tubos presos à cabeça/pescoço/costas).
8. Empacota em binário próprio `MASF` (JSON + buffers: posição int16, normal octaédrica, UV uint16, pesos uint8).

### Orçamento

| Item | Valor | Meta |
|---|---|---|
| `public/assets/character/surfer-m.bin` | 633 KiB (647 920 bytes) | ≤ ~1,5 MB |
| `public/assets/character/surfer-f.bin` | 620 KiB (634 536 bytes) | ≤ ~1,5 MB |
| Corpo simplificado | 13 140 tri (7 116 / 7 142 vértices) | — |
| Surfista desenhado (corpo visível + olhos + roupa + cabelo), medido na bancada | 14 420 (m, bermuda) · 14 961 (m, lycra + bermuda) · 14 751 (m, short john) · 15 191 (f, top + bermuda) · 15 277 (f, lycra, trança) · 15 178 (f, short john) | ≤ ~16 mil |
| Prancha + quilhas + deck + leash + tornozeleira | ≈ 2,5 mil tri | — |
| Ossos | 39 | 20–55 |

O grupo inteiro (surfista + prancha + leash) fica entre 16 968 e 17 825 triângulos. Um caso passa do teto do
personagem: short john **com** lycra e bermuda por cima chega a ~17,1 mil só no corpo — nenhum visual pronto
usa essa combinação, mas `setLook` permite.

## 4. Código de execução (`src/render/surfer/`)

- `assets.js` — carrega e decodifica os `.bin` locais (sem rede externa).
- `body.js` — esqueleto, malhas com skinning, troca de visual (aceita o vocabulário do pedido e o de `data/surfers.js`).
- `materials.js` — `MeshStandardMaterial` com remendos de shader: pele com luz envolvente por canal, contraluz,
  brilho de pele molhada, variação de tom e bronzeado; tecido com trama, rugas e escurecimento molhado; cabelo com
  reflexo em faixa; olho procedural. Se a linha remendada do three mudar numa atualização, cai no shader padrão.
- `board.js` — prancha paramétrica: outline por curva, rocker, bordas arredondadas, espessura variável, quilhas
  (thruster, keel, single), deck antiderrapante, longarina, copinho; resina com verniz e reflexo de céu mesmo
  sem mapa de ambiente; pintura em canvas (cores, faixas, logotipo). Modelos: `shortboard` 5'10", `fish` 5'6",
  `gun`/`stepup` 6'8", `funboard`/`evolution` 7'2" e `longboard` 9'1" (este porque `data/boards.js` usa). `size`
  em texto (`"6'1\""`) reescala.
- `rig.js` — IK analítico de dois ossos (pernas e braços) com vetor de polo, distribuição de torção no braço e
  antebraço, clavícula que acompanha, palma orientável, dedos que fecham; base goofy por espelhamento (troca E/D
  e reflete), sem inverter a anatomia.
- `animator.js` — camadas procedurais (abaixo).
- `synth.js` — estados sintéticos por situação, com as mesmas contas de orientação da física.
- `index.js` — API.

### API entregue

```js
import { createSurfer, loadSurferAssets } from './render/surfer/index.js';
await loadSurferAssets();                       // { baseUrl } opcional; padrão 'assets/character/'
const surfer = createSurfer({ body: 'm'|'f', skin, lycra, shorts, hair, hairStyle, top, bottom, suit: 'shortjohn',
                              stance, board: { model, colors: { deck, rail, accent }, size } });
surfer.group                                    // THREE.Object3D
surfer.update(state, dt, events)                // events é opcional
surfer.onEvent(ev)                              // alternativa para repassar eventos
surfer.setLook({...}); surfer.reset(); surfer.setWet(0..1); surfer.dispose();
```

`update` posiciona o grupo com a mesma conta de `GameView._placeSurfer` (espelha por `state.side`, monta a
base a partir de `fwd` e `up` e deriva o terceiro eixo por produto vetorial), então funciona tanto em
`view.setSurfer(surfer)` quanto sozinho. `place: false` desliga isso. Os eventos só acrescentam informação
(causa da queda, impacto do pouso, motivo do fim); as reações disparam pelas transições de `phase`, então o
personagem funciona mesmo sem eventos.

## 5. Camadas de animação (tudo recalculado a cada quadro a partir do SurferState)

1. **Base**: pés travados no deck por IK (frente a −52°, trás a −84° do eixo), joelhos seguindo os dedos,
   joelho de trás caindo para dentro quando agacha; quadril aberto ~30° para o bico.
2. **Compressão**: `crouch` + `gforce` + impacto do pouso numa mola → altura do quadril e dobra do tronco.
3. **Eixo do corpo**: entre a vertical e a normal do deck — quase vertical em trim, acompanha a prancha
   inclinada sob carga; limites de ~48° fora da vertical e ~55° fora do deck. A inclinação de borda é lida
   comparando `up` com `nrm` no referencial da prancha (sem depender de convenção de sinal).
4. **Frontside × backside**: borda dos dedos e borda dos calcanhares têm deslocamento de quadril, dobra de
   tronco e braços diferentes.
5. **Antecipação**: ombros e cabeça giram antes da prancha (taxa de giro medida no próprio movimento do grupo).
6. **Braços de equilíbrio**: alvos no referencial do peito com mola (atraso e ultrapassagem); abrem com borda,
   derrapagem e velocidade; na curva de frente a mão de trás busca a água.
7. **Tubo** (`covered`): agachamento baixo; de frente a mão de trás risca a parede, de costas segura a borda (pig dog).
8. **Travada** (`stall`): peso atrás, mão na água do lado da parede.
9. **Aéreo**: extensão na decolagem, corpo encolhido, grab por IK na borda (indy, mute, stalefish, slob),
   braço livre aberto, pernas esticam para o pouso, absorção no impacto. O corpo acompanha `spin`/`flip` porque
   vive no referencial da prancha.
10. **Floater, rabeta derrapando, layback** (inferido de `slide` alto com borda de calcanhar).
11. **Desequilíbrio** (`balance` baixo): braços girando, tronco e quadril instáveis.
12. **Queda**: corpo solta, gira em torno de um eixo que depende da causa, afunda e volta à tona com cabeça e
    ombros de fora; a prancha ganha física própria (gravidade, flutuação, giro) e fica presa pelo leash de 2,1 m.
13. **Remada e pop-up**: deitado remando; nos primeiros ~0,42 s de `drop` empurra o deck e sobe para a base.
14. **Saída**: fica em pé relaxado e ergue o punho da frente.

## 6. Bancada

```
node tools/build.mjs --dev --out dist-surfer --serve --port 5183
http://localhost:5183/dev/surfer.html?sit=cavada&cam=tv&t=1.05&body=f&look=bateria&stance=goofy&side=esq&board=fish
```

Parâmetros e funções globais (`__goto(t)`, `__step(n)`, `__render()`, `__info()`) estão no cabeçalho de
`dev/surfer.entry.js`. `sit=sim` roda a **simulação de verdade** (`src/sim`, só leitura) com um roteiro de
comandos (`intent=curvas|linha|aereo|tubo`). Capturas: `sh tools/character/shots/capturas.sh`.

## 7. Verificação feita

Chromium headless via Playwright já instalado (WebGL 2 por software). Oito rodadas de captura e revisão:

1. Corpo em repouso: linha do cabelo errada (calibrei pela cabeça real) e orelhas cobertas.
2. Primeiras poses: corpo deitava na face na cavada (inclinação contada duas vezes) e layback exagerado.
3. Goofy, onda espelhada, corpo feminino, distância de jogo: espelhamento correto (pé direito à frente, peito
   para o lado certo), silhueta legível a ~12% da tela.
4. Batida continuava "deitada": limites sequenciais se anulavam; passei a resolver o eixo do corpo num arco único.
5. Roupas: lycra pintava as mãos e o short john saía sem alças — campos corrigidos; relevo do busto suavizado.
6. Com a física real: drop/pop-up, face, aéreo, floater e fim funcionam sem erro de console.
7. Fim de onda agachado e braços girando no `out` — corrigidos.
8. Relevo do mamilo aparecendo por baixo da lycra e do top: a casca passou a ser relaxada (laplaciano) em volta
   do busto e o corpo por baixo é escondido; conjunto final de capturas refeito.

Capturas finais (60): `docs/capturas/surfer-perto-*.png` (24 poses), `surfer-longe-*.png` (18, distância de
jogo: num quadro 960×540 o surfista em pé com a prancha ocupa ~55 px, cerca de 10–11% da altura), `surfer-corpo-*.png` e `surfer-retrato-*.png` (9, m e f, roupas e cabelos), `surfer-prancha-*.png`
(5 modelos + fundo com quilhas), `surfer-sim-fisica-*.png` (3, dirigidas pela simulação real).

Custo medido: ~0,07 ms por passo de simulação + animação no processador deste contêiner (1200 passos seguidos).
Não é medida de celular.

## 8. Limitações (sem maquiagem)

- **Só simulador.** Tudo foi visto em Chromium headless com WebGL por software. Nenhum aparelho físico, nenhuma
  GPU de celular, nenhum Safari.
- **Não integrei ao jogo**: `view.js` e o app são de outras áreas. Falta chamar `await loadSurferAssets()` e
  `view.setSurfer(createSurfer(...))`. Com a GameView real só testei os estados (bancada `sit=sim`), não a cena.
- **Rosto**: sem expressão, sem piscar, olhos fixos, sem dentes/língua. De perto o rosto lê como humano, mas com
  ar de manequim; não há mapas de textura (cor por vértice + shader procedural).
- **Cabelo**: casca com borda erodida; nos estilos curto e cacheado parece um capacete de perto. Rabo e trança
  são rígidos (sem balanço).
- **Roupas**: cascas do corpo, sem simulação de tecido: a lycra é uma segunda pele (não enruga nem estica de
  verdade); o top feminino é uma faixa sem alças; não há número/patrocínio na lycra.
- **Mãos**: dedos em dois blocos + polegar. No grab a mão pousa na borda com a palma orientada, sem envolver.
- **Animação**: é procedural, sem captura de movimento. O pop-up é uma mistura de duas poses (plausível, não
  autoral). A queda é um tombo procedural, não ragdoll: o corpo pode atravessar a prancha ou a água. Quando o
  deck passa da vertical (borda máxima em face íngreme) o corpo fica bem deitado; é coerente com o estado, mas
  de frente pode parecer queda.
- **Suposições sobre o estado**: `grab` na física é booleano, então o tipo de grab é escolhido aqui (ciclo
  determinístico; um texto em `grab` é respeitado). A fase `paddle` não existe na física — a remada só aparece
  na bancada. Layback e pig dog são inferidos. Sem `state.nrm` a inclinação cai para uma estimativa pela taxa de giro.
- **Prancha**: quilhas simples, sem caixas modeladas; a pintura gera uma textura de 512×1024 por prancha.
- **Leash**: curva de Bézier, sem física.
- **Sombras**: as malhas projetam sombra se o renderizador tiver mapa de sombras; não avaliei o custo disso no jogo.
