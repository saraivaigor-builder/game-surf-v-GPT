# Marca MARÉ ALTA

## A ideia: a linha da maré

O nome já é a imagem. "Maré alta" é a água subindo, então o logo é feito de letras condensadas e pesadas,
inclinadas 11° para a frente (o ângulo de quem desce a onda), com duas marcas d'água:

- o **M** é cortado por uma linha de água que sobe da esquerda para a direita; a parte de baixo fica em
  verde-água, a de cima na cor do texto;
- o **acento do É** é uma crista de onda em coral, a única curva do logo.

O símbolo é só isso: o M da maré com a crista por cima. Funciona em 16 px (favicon) e em ícone de tela inicial.

Nada de sol nascendo, prancha, palmeira ou onda em espiral: o que identifica a marca é a letra cortada pela água.

## Arquivos

| Arquivo | Uso |
| --- | --- |
| `logo.svg` | horizontal, para fundo escuro (letras cor de espuma) |
| `logo-claro.svg` | horizontal, para fundo claro (letras noite) |
| `logo-empilhado.svg` / `logo-empilhado-claro.svg` | duas linhas: abertura do jogo, peças quadradas |
| `simbolo.svg` / `simbolo-claro.svg` | o M com a crista, sem fundo |
| `simbolo-icone.svg` / `simbolo-icone-claro.svg` | símbolo dentro do quadrado arredondado |
| `public/icons/favicon.svg` | favicon |
| `public/icons/apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | ícones de tela inicial |

O desenho mora num lugar só, `src/ui/brand.js` (as letras são caminhos, não dependem de fonte instalada).
Para gerar tudo de novo:

```
node docs/marca/gerar.mjs      # SVGs, favicon e o logo embutido em public/index.html
node docs/marca/icones.cjs     # PNGs dos ícones (captura de tela com Playwright)
```

## Paleta

| Nome | Cor | Papel |
| --- | --- | --- |
| noite | `#0b1418` | fundo, tinta sobre coral e sobre espuma |
| mar | `#0f2a3a` | fundo secundário, degradês |
| coral | `#ff5a36` | ação: SURFAR, botão principal, acento do É |
| verde-água | `#39e0c0` | positivo: tubo, manobra limpa, medidores, a água do M |
| amarelo-sol | `#f2c230` | pontos, combo, recorde, foco de teclado |
| branco-espuma | `#f4f1ea` | texto, opção selecionada |

Regras de contraste (o jogo é jogado no sol):

- texto sobre coral e sobre espuma é sempre **noite**, nunca branco;
- texto sobre o mar ao vivo sempre tem um véu escuro ou um quadro de vidro escuro atrás;
- cor nunca é o único sinal: selecionado também muda de fundo e de peso, bloqueado tem cadeado e texto.

## Tipografia

- **Sofia Sans Extra Condensed** (800 e 900, com itálico): títulos, botões e todos os números. Números do HUD
  em algarismos tabulares, de pé, para não dançarem enquanto a pontuação sobe.
- **Sofia Sans** (500 a 800): texto corrido e rótulos.

As duas são da mesma família, licença SIL OFL 1.1, embutidas em `public/fonts/` (woff2 variável, subconjunto
latino com todos os acentos do português). Licença em `public/fonts/OFL.txt`. O jogo não busca fonte na rede.

## Formas

- **Ação é paralelogramo**, na mesma inclinação do logo (SURFAR, Mais uma onda, Continuar).
- **Escolha é retângulo de pé**, com cantos arredondados (regiões, condições, ajustes).
- Ícones próprios, em SVG, traço de 2 px com pontas redondas, na cor do texto.
- Movimento só de `transform` e `opacity`, curto, e desligado em "reduzir movimento".

## Não fazer

- pixel art, fonte de fliperama ou qualquer estética retrô;
- contorno ou sombra no logo; esticar ou tirar a inclinação;
- logo sobre foto clara sem véu escuro;
- coral para texto pequeno sobre fundo escuro (é cor de botão, não de leitura).
