# MARÉ ALTA

Jogo de surfe brasileiro para navegador, feito primeiro para iPhone e iPad. Three.js + WebGL2, sem framework,
sem servidor: é um site estático.

**Jogar agora:** https://mare-alta-brasil.netlify.app (abra no celular; funciona deitado e em pé)

- 14 praias (Fernando de Noronha, litoral norte de São Paulo, Rio de Janeiro)
- Física contínua numa onda que quebra e forma seções; sem botão de acelerar
- Manobras reconhecidas pela linha que você desenha, não por botão
- Modos: surfe livre, bateria, Circuito Brasileiro, desafio do dia, treino
- Tudo em português do Brasil

## Entrega

| O quê | Onde |
|---|---|
| Jogo, direto no navegador | https://mare-alta-brasil.netlify.app |
| Guia de controles | `docs/GUIA-DE-CONTROLES.md` |
| Relatório de testes e limitações | `docs/RELATORIO-DE-TESTES.md` (comece por ele: diz o que nunca foi testado) |
| Vídeo de partida | `docs/video/mare-alta.mp4` (jogado por robô, sem som) |
| Arquivos de publicação | `netlify.toml` + `node tools/build.mjs` → `dist/` |

## Rodar

```bash
npm install
node tools/build.mjs --dev --serve --port 5173     # http://localhost:5173/
```

Publicar: `node tools/build.mjs` gera `dist/` (≈ 2,5 MB, minificado). É só servir a pasta.
Na Netlify: o `netlify.toml` da raiz já diz o comando (`node tools/build.mjs`) e a pasta (`dist`); basta ligar o repositório ao site.

## Testar

```bash
npm test                                           # simulação e regras do app (Node, sem navegador)
node tests/e2e/jogo-fluxo.cjs 5173                 # fluxo completo na página real, 3 tamanhos de tela
```

Os testes de navegador usam Chromium com emulação de toque. Não substituem aparelho físico:
ver `docs/RELATORIO-DE-TESTES.md` para o que foi e o que não foi testado.

## Como o código está dividido

| Pasta | O que é | Regra |
|---|---|---|
| `src/sim/` | Simulação: onda, surfista, manobras, pontuação, robôs | Pura e determinística (120 passos/s, RNG com semente). Não conhece DOM nem Three.js. |
| `src/data/` | Praias, pranchas, surfistas, níveis | Só dados e funções de consulta. |
| `src/app/` | Estado do jogo, modos, perfil, replay, laço | Dono das regras. Fala com render, áudio, input e interface por contratos pequenos. |
| `src/render/` | Oceano, onda, céu, cenário, câmera, efeitos | Lê o estado da simulação; nunca o altera. |
| `src/render/surfer/` | Surfista 3D, prancha, animação procedural | Pose calculada a cada quadro a partir do estado. |
| `src/input/` | Toque, teclado, controle; esquemas de controle | Única origem do comando de pausa. |
| `src/audio/` | Mar, prancha, vento e trilhas, tudo sintetizado | Nenhum arquivo de áudio. |
| `src/ui/`, `public/` | Telas, HUD, marca | Só desenha o que o app manda e emite ações. |
| `dev/` | Bancadas de cada área | Não vão para a publicação. |
| `tools/` | Build, captura de vídeo, folha de contato, personagem | |
| `tests/` | `sim/`, `app/` e `render/` (Node), `e2e/` (Playwright) | |
| `docs/` | Pesquisa, arquitetura, contratos, relatórios, guia de controles | |

Leituras que valem o tempo:

- `docs/pesquisa/00-decisoes-de-design.md` — por que o jogo é como é
- `docs/ARQUITETURA.md` — o caminho de um toque até o pixel
- `docs/MANOBRAS-E-PONTUACAO.md` — como uma linha vira manobra e nota
- `docs/GUIA-DE-CONTROLES.md` — como se joga

## A regra da pausa

A versão anterior abria o menu de pausa quando o jogador tocava nos controles. Aqui isso é estrutural:
`Game.pause()` só é chamada por um caminho — o evento `pause` do `InputManager`, que nasce de um toque que
começa e termina no botão de pausa (ou Esc / P / Start). `blur`, `focus`, `resize` e mudança de orientação
não pausam. Ir para o segundo plano congela a partida em silêncio; ao voltar, contagem de 3 e segue.
`tests/e2e/jogo-fluxo.cjs` verifica isso com arrasto, dois dedos e toques aleatórios; `tests/e2e/input-pause-jogo.cjs`
varre a tela inteira ao redor do botão. Tudo em Chromium emulado: em Safari e em aparelho ninguém testou.

## Ferramentas

```bash
node tools/filmstrip.cjs --url http://localhost:5173/ --bot bottomLip --beach arpoador --out /tmp/onda
node tools/video.cjs --url http://localhost:5173/ --out docs/video/mare-alta.mp4 --plan tools/video-plano.json
node tools/thumbs.cjs --url http://localhost:5173/      # miniaturas das praias, pelo motor
```

As duas capturam quadro a quadro com um robô da simulação no lugar do toque (`game.autopilot`).
Servem para revisar enquadramento e animação. Não medem desempenho.

## Licenças de terceiros

- Three.js (MIT)
- Sofia Sans (SIL OFL 1.1) — `public/fonts/OFL.txt`
- Malha-base do corpo: MakeHuman (CC0) — `docs/relatorios/personagem.md`
