# Cenário das 14 praias — relatório

Escopo: `src/render/scenery.js`, `src/render/scenery/**`, `dev/cenario.*`, `docs/capturas/cenario-*.png`.
Nada fora disso foi editado por mim (o `view.js`/`camera.js` mudaram durante a sessão pelas mãos do outro agente).

## 0. O que vale saber antes de ler o resto

- **Nenhuma imagem de referência foi consultada.** Rede restrita. Posições, formas e proporções vêm da minha
  memória e da pesquisa em texto da fase 1 (`docs/pesquisa/02-picos-brasileiros.md`, que também não viu foto nem mapa).
  Onde digo "real" abaixo, leia "como eu me lembro".
- **Não houve teste em aparelho físico.** As capturas saíram do Chromium com WebGL por software: servem para
  composição, não para desempenho. Os milissegundos de montagem abaixo são dessa máquina, sem GPU.
- **Olhei as 36 capturas em folhas de contato a 75 % do tamanho**, não uma a uma em tamanho cheio. Detalhe fino
  (gente, guarda-sol, janela) eu não julguei pixel a pixel.
- **Não conferi**: enquadramento em retrato, câmeras de replay, a câmera `praia` sem onda (`shoreZ = 160`),
  os níveis `baixo`/`medio` em todas as praias (vi uma captura de cada), a página real além da tela de título.
- A página real (`http://localhost:5186/`) carrega sem erro de console e mostra o cenário novo atrás do título.

## 1. Como foi construído

- `buildScenery` devolve um grupo com **2 filhos no máximo, em todos os níveis**: uma malha opaca com o litoral
  inteiro (terreno, areia, prédios, árvores, gente) e uma nuvem de pontos aditivos com as luzes artificiais
  (invisível com as luzes apagadas). **Nenhuma textura própria**: só o ruído compartilhado do ambiente.
- `userData`: `geographic = true`, `update(dt, ctx)` (troca de hora: luzes, refletor), `dispose()`,
  `landmarks` (marcos com x, y, z), `lineup` (com `y`), `stats`.
- Um material só, com 6 tipos por vértice: terreno (mata/rocha, espuma na base), areia (faixa molhada que
  espelha o céu, renda de espuma), fachada (malha de janelas procedural, acesas do pôr do sol em diante),
  liso, copa (balança com o tempo) e água parada (rio, lagoa).
- Névoa do cenário = fração da névoa do ambiente (0,24–0,34), mais densa junto ao mar. À noite o "sol" do
  ambiente (refletores) não ilumina o cenário distante; no Arpoador há um refletor local (`uFoco`).
- Arquivos: `scenery/ruido.js` (ruído e sorteio determinísticos), `malha.js` (construtor com teto de triângulos),
  `material.js`, `formas.js` (praia, serra, morro/ilha, pedras, prédios, casas, igreja, quiosque, posto,
  coqueiro, árvore, gente), `praias.js` (as 14 composições).

## 2. A decisão que condiciona tudo: enseadas mais fechadas que as reais

A câmera de jogo olha para o mar. Medi: para uma esquerda cabem rumos de −28° a +54° (a partir do mar aberto);
qualquer coisa em terra (z > 0) nunca entra. Além disso a crista da onda passa do horizonte: **só aparece o que
tem uns 3° ou mais de altura aparente**. Ilha baixa no horizonte some atrás da onda.

Para o marco aparecer durante a onda usei sempre a mesma receita, e ela é uma **liberdade geográfica deliberada**:

1. pico perto do canto que tem o marco, referencial = normal local da areia naquele canto;
2. a linha de costa fecha em arco de 40° a 60° para o mar (as reais são bem mais abertas), de modo que a
   ponta com o marco entra pela borda do quadro e caminha para dentro enquanto a onda corre;
3. ilhas e morros distantes foram aproximados e ampliados (3× a 5× no tamanho aparente no caso das ilhas de SP).

Isso contraria a letra do contrato ("posição angular vista do pico certa") em favor do espírito ("o marco
precisa estar no mar"). Os desvios, praia a praia, estão na seção 3. Se a decisão for a oposta — geografia
angular fiel e o marco só na seleção de praias e no replay — é trocar os arcos em `praias.js`; o resto serve.

## 3. Praia por praia

Captura de jogo: meio-dia, t = 9 s, lado dominante da praia (Conceição: direita, escolhida por mim porque é
o lado do Pico; `leftShare` lá é 0,5). Captura de line-up: manhã.

### Fernando de Noronha

**Cacimba do Padre** — Dois Irmãos (dois "pães" gêmeos, 88 e 95 m) dentro d'água no canto esquerdo, com o centro
uns 450 m mar adentro; ponta da Baía dos Porcos atrás; encosta de mata seca; à direita a costa segue até o Morro do Pico.
- Reconhecível: line-up (os dois morros lado a lado) — a melhor imagem do conjunto. No jogo, esquerda: flanco
  do Dois Irmãos na borda esquerda e o Pico pequeno à direita.
- Fraco: na direita (30 % das ondas) o morro vira uma parede escura que ocupa metade do quadro; ficou perto demais.
  Areia dourada e água turquesa quase não aparecem no line-up (câmera baixa; a cor da água não é minha).
- Liberdade: a costa a NE foi curvada ~40° para o mar para o Pico entrar no quadro das esquerdas. Na real o
  Pico fica quase na perpendicular (rumo ~75–90°), fora do quadro.

**Boldró** — areia estreita ao pé de falésia de 38 m, duas bancadas de laje escura à flor d'água, ruína do forte
no alto da falésia, Pico (323 m) fechando a direita, Dois Irmãos pequenos no fim da costa à esquerda.
- Reconhecível: o Pico, no line-up e no jogo (grande, à direita, o tempo todo).
- Fraco: a laje e o forte são pequenos demais para ler. Dúvida: posição do forte ao longo da falésia (pus em x ≈ +95).
- Liberdade: Pico trazido de ~80° para ~55° de rumo. Dois Irmãos a −50° (real: quase −90°).

**Bode** — faixa curta de areia entre pedras, Pedra do Bode (15 m) na água à direita do pico, a areia da
Cacimba continuando à esquerda até os Dois Irmãos; Pico longe à direita.
- Reconhecível: Dois Irmãos à frente na direita (onda dominante).
- Dúvidas: a pesquisa não fechou de que lado da Cacimba fica o Bode nem o sentido da onda; segui `beaches.js`.
  Forma e tamanho da Pedra do Bode são chute.
- Liberdade: Dois Irmãos a −45° e 950 m (real: quase na linha da costa).

**Conceição** — enseada ao pé do Pico, que ocupa o canto esquerdo com a base na água; ilhota (Morro de Fora,
46 m) diante da ponta direita; três bares de palha, coqueiros, guarda-sóis.
- Reconhecível: line-up (o Pico sobre a ponta da praia) e a direita no jogo (o flanco do Pico entra pela esquerda).
- Fraco: na esquerda só aparece a ilhota. Bares e guarda-sóis não leem no line-up.
- Dúvidas: de que lado fica o dente secundário do Pico; forma exata do cume (fiz um polegar rombudo com ombro).
- Liberdade: enseada fechada 57° para o Pico entrar; no real ele fica em terra, atrás do canto.

### Litoral norte de São Paulo

**Maresias** — pico perto do Canto do Moreira (direita, como em `beaches.js`): costão de mata avançando no mar;
areia longa para a esquerda com casas baixas, coqueiros, quiosques; Serra do Mar em dois planos.
Ilhas: Montão de Trigo (cone) a +44°, Alcatrazes (recortado) a +10°, Toque-Toque a −40°.
- Reconhecível: mediano. Line-up lê como "serra caindo na praia com casas"; no jogo, costão + cone do Montão.
- Dúvidas: rumos das três ilhas (chute informado pela ordem das praias na costa); se o Canto do Moreira é mesmo o direito.
- Liberdade: ilhas aproximadas 3–5× (Montão real: ~1,3° de altura aparente; aqui ~5°).

**Itamambuca** — foz do rio e costão no canto direito (onde está o pico), jundu, mata fechada com árvores na
borda da areia, nenhuma construção; costão grande de mata no outro extremo.
- Reconhecível: mediano para fraco. No jogo só um costão verde na borda esquerda e duas ilhas baixas.
  A foz não lê no line-up.
- Liberdade grande: a praia real tem ~1,8 km; aqui ~1 km e fechada 52°, com o costão esquerdo saindo quase
  reto para o mar. As duas ilhas ("Prumirim" e "ao largo") têm posição incerta — estão marcadas assim nos `landmarks`.

**Camburi** — rio e ilhota de pedra com mata separando Camburi de Camburizinho; costões nas duas pontas; laje
junto ao costão esquerdo; casas e mata; Ilha dos Gatos a −38°, Montão a +38°, As Ilhas a +51°, Alcatrazes a −6°.
- Reconhecível: mediano. Line-up mostra ilhota, rio e vila; no jogo, cone do Montão + costão.
- **Divergência registrada**: pela minha memória Camburizinho fica à esquerda (leste) de quem olha o mar;
  `beaches.js` põe a foz em x = +0,7 (direita). Segui `beaches.js`. Vale conferir.
- Dúvida: posição de todas as ilhas.

**Félix** — enseada pequena, mata até a areia, amendoeiras na borda, dois quiosques de palha no canto direito,
costões de mata dos dois lados, serra em anfiteatro.
- Reconhecível: bom nas duas leituras para quem conhece o tipo de praia; não há marco único.
- Dúvida: a ilha comprida no horizonte é inventada como "ilhas ao largo de Ubatuba" — não sei o que se vê dali.

**Praia Grande (Ubatuba)** — prédios baixos em duas fileiras (4–8 andares), calçadão, quiosques em fila,
coqueiros, guarda-sóis, serra ao fundo; Ilha Anchieta comprida e alta à direita.
- Reconhecível: line-up urbano bom (inclusive à noite, com janelas acesas); no jogo, a Anchieta.
- Dúvidas: altura real dos prédios; rumo e forma da Anchieta (pus de +36° a +58°, 290 m).

### Rio de Janeiro

**Arpoador** — Pedra do Arpoador (laje de 23 m, ~500 m de comprimento) à esquerda, com gente em cima; areia
em arco; parque e prédios atrás do canto; paredão de Ipanema/Leblon em duas fileiras; Cantagalo com luzes;
Dois Irmãos (Irmão Maior pontudo do lado do mar, Menor arredondado) com luzes do Vidigal; Pedra da Gávea de topo
chato atrás e à esquerda deles; Cagarras; Ilha Redonda; postos, quiosques, postes, dois mastros de refletor.
- Reconhecível: é a praia mais resolvida. No jogo: Gávea + Dois Irmãos + ponta do paredão, do começo ao fim
  da onda, de dia, em contraluz e à noite. Line-up: pedra + prédios + refletores; à noite a pedra fica clareada.
- Fraco: a pedra no line-up é uma laje baixa e comprida, sem drama; a gente em cima não lê.
- Liberdades: referencial girado para a normal SO do canto (rumo do Dois Irmãos ≈ 47°); orla comprimida de
  ~3,7 km para ~1,3 km; Dois Irmãos a 1,7 km (real ~4,9); **Cagarras deslocadas ~11° para dentro do quadro**
  (rumo real ≈ −35°, pus −23°); Gávea ~3° mais à esquerda do que acho que é.
- Dúvida: se a Gávea aparece mesmo à esquerda do Dois Irmãos vista do Arpoador (minha conta diz que sim, por ~3°).

**Prainha** — meia-lua, dois costões de mata, anfiteatro atrás, três quiosques, coqueiros, nenhum prédio.
- Reconhecível: line-up bom (anfiteatro). No jogo o costão é enorme na borda do quadro.
- Fraco: a base de rocha do costão tem estrias esticadas. Não fiz o corte da estrada na encosta.

**Grumari** — praia longa, restinga larga, morros, nenhuma construção; pico perto do costão esquerdo.
- Reconhecível: mediano; é o costão e a ausência de construção. A areia avermelhada quase não aparece.
- Dúvida: posição das ilhas das Palmas e das Peças (marcadas como incertas). A pesquisa diverge sobre a cor da areia.

**Macumba** — Pedra do Pontal (62 m) avançando 400 m no mar à esquerda, com tômbolo de areia; calçadão,
quiosques, coqueiros, prédios de 3–10 andares, posto; morros da Prainha à direita, costa até Guaratiba,
maciço da Pedra Branca ao fundo.
- Reconhecível: Pontal no line-up e nas direitas. Nas esquerdas (55 %) só os morros da Prainha: mediano.
- Fraco: o tômbolo não lê do nível d'água.

**Itaúna** — costão e laje do Point à esquerda, vila com casas e poucos prédios, palanque de campeonato com
bandeiras, igreja branca com torre sobre o promontório no extremo direito, canal, lagoa atrás da vila.
- Reconhecível: a igreja, no line-up e nas esquerdas (pequena, mas acima da crista).
- Liberdades: praia comprimida de ~1,2 km para ~0,7 km e fechada 60°; igreja ampliada 1,9×.
- Dúvida: de que lado fica a torre da igreja. A lagoa fica atrás da vila e não aparece em nenhuma das duas capturas.

### Resumo honesto

| | Praias |
|---|---|
| Fortes | Arpoador, Cacimba (line-up), Boldró, Conceição |
| Boas | Félix, Prainha, Itaúna, Praia Grande |
| Medianas | Bode, Maresias, Camburi, Macumba, Grumari |
| Fraca | Itamambuca |

Fraquezas que atravessam todas:
- O que lê é silhueta de terreno. Areia, faixa molhada, coqueiro, quiosque, guarda-sol e gente existem, mas
  a câmera do line-up fica a 150–250 m e a 2,2 m de altura: viram pontos.
- A mata é veludo com manchas, não tem árvore recortada na crista. A serra não tem camadas de névoa nos vales.
- No jogo o marco ocupa uma faixa na borda do quadro; o centro é mar aberto.
- **A onda é uma reta infinita em x e as enseadas fecham**: nas bordas ela atravessa visualmente os costões
  (visível nos line-ups de Conceição e Boldró, onde a espuma passa pelo pé do Pico).

## 4. Orçamento medido (seção 5 do contrato)

Montagem repetida 5× por nível na bancada (`__orcamento()`), Chromium com WebGL por software. Rodei a medição
duas vezes, a segunda já com o build final: a contagem de triângulos foi idêntica nas duas.

| Praia | baixo (teto 9 000) | médio (teto 18 000) | alto (teto 30 000) |
|---|---|---|---|
| cacimba | 3 793 | 7 593 | 12 996 |
| boldro | 2 947 | 5 723 | 9 714 |
| bode | 3 325 | 6 583 | 11 452 |
| conceicao | 3 132 | 6 043 | 9 904 |
| maresias | 5 016 | 10 479 | 17 453 |
| itamambuca | 4 016 | 8 389 | 14 223 |
| camburi | 4 847 | 10 153 | 17 305 |
| felix | 2 769 | 5 549 | 9 465 |
| praia-grande | 5 794 | 10 324 | 16 216 |
| arpoador | 6 284 | 11 805 | 19 234 |
| prainha | 3 341 | 6 491 | 10 979 |
| grumari | 4 250 | 8 427 | 14 034 |
| macumba | 5 353 | 9 575 | 14 790 |
| itauna | 3 542 | 6 953 | 11 339 |

- **Draw calls**: 2 em todos os níveis (1 em Itamambuca, que não tem luz artificial). Limites: 3 / 5 / 7.
- **Texturas próprias**: 0. Limites: 1 / 2 / 2 atlas.
- **Montagem**: médias de 2,2 a 24,2 ms conforme praia, nível e rodada; pior montagem isolada nas duas rodadas:
  41,0 ms (Félix, alto). Limite: 120 ms. Os tempos oscilaram até ~3× entre as rodadas; não investiguei a causa
  (havia outros processos na máquina). Nenhuma praia precisou da redução automática de densidade (`recusados` = 0).
- **Rede**: nenhuma. **Sombra dinâmica**: nenhuma.
- Sobra orçamento (o alto usa 32–64 % do teto). Dá para gastar em árvores recortadas e mais gente.

## 5. Pedidos para quem cuida de view, câmera e dados

1. **Plano de abertura.** Antes da remada, a câmera partir de um marco (`userData.landmarks`) e girar até o
   enquadramento de jogo. Resolve as praias em que o marco fica do lado contrário ao da onda (Cacimba e Macumba
   nas esquerdas, a Pedra do Arpoador sempre).
2. **A onda nas enseadas.** Limitar a malha da onda em x ou esmaecer a espuma perto dos costões; hoje ela
   atravessa as pontas. Se não der, eu abro as enseadas e o marco sai do quadro — é uma troca.
3. **Sol por praia e por hora.** No Arpoador o pôr do sol deveria cair atrás do Dois Irmãos/Gávea (azimute ≈ 34–47°
   no referencial do cenário). Hoje o pôr do sol tem `az: 11` em `env.js` e os morros ficam à direita do sol.
   `view.js` já lê `beach.sol`, mas como substituição única para todas as horas, e nenhuma praia o define.
4. **Tinta de água rasa (`uShoreZ`)** é uma reta; a costa agora é curva. Não vi defeito nas capturas, mas não procurei.
5. **Folha do mar no nível baixo perto da areia** na câmera `praia`: vi uma captura (Macumba, amanhecer) sem buraco;
   não conferi as outras.
6. **`beaches.js`**: não leio `scenery.backdrop` nem `scenery.props` (a composição é escrita à mão por `id`);
   uso `sand`, `water.shallow` (rio e lagoa) e `crowd`. Conferir o lado da foz de Camburi. Um campo
   `ladoDoMarco` por praia ajudaria a câmera a escolher o lado nas capturas e no menu.

## 6. Bancada

`node tools/build.mjs --dev --out dist-cenario --serve --port 5186` → `http://localhost:5186/dev/cenario.html`

`?praia=<id>&hora=<hora>&q=alto|medio|baixo&cam=praia|jogo|menu|replay|topo|livre&side=esq|dir&t=9`
Globais: `__goto(t)`, `__cam(m)`, `__livre(px,py,pz,lx,ly,lz,fov)`, `__hora(h)`, `__q(n)`, `__stats()`,
`__orcamento(n)`, `__marcos()` (rumo e distância de cada marco vistos do pico). Parei o servidor ao terminar.
