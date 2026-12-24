# MARÉ ALTA — Relatório de testes e limitações

Versão testada: commit `5aa57c1`, publicada em https://mare-alta-brasil.netlify.app em 24/12/2026.

## 1. Em poucas linhas

- **Nenhum teste foi feito em iPhone, iPad ou qualquer aparelho físico. Nenhum teste foi feito em Safari.** Tudo o que este
  relatório afirma vale para Chromium sem tela, com toque e tamanho de tela emulados e WebGL por software.
- Dentro desse limite, o jogo passa em todas as suítes automáticas: 235 testes de Node, 8 suítes de navegador sem falha e, no QA completo, 1.114 de 1.115 verificações (a que falha é a de memória por onda, QA-41).
- O defeito grave da versão anterior (tocar nos controles abria a pausa) foi atacado na estrutura e caçado de propósito;
  não apareceu em nenhuma das dezenas de milhares de toques emulados. Só um iPhone diz se o Safari concorda.
- Ninguém jogou. As ondas dos testes foram surfadas por robôs da simulação ou por um "jogador casual" de toque emulado.
  Diversão, conforto do polegar e sensação de velocidade não foram medidos por ninguém.
- O som nunca foi ouvido: foi conferido por análise de sinal, não por ouvido.
- Tempo de placa de vídeo e quadros por segundo em celular não são mensuráveis nesta máquina.

## 2. Como foi testado, e como não foi

| O que | Como |
|---|---|
| Navegador | Chromium headless do Playwright. Não há Safari/WebKit nem Firefox nesta máquina. |
| Tela e toque | Emulados por protocolo (tamanho, densidade, pontos de toque). "iPhone 13" aqui quer dizer "Chromium do tamanho de um iPhone 13". |
| Gráficos | WebGL2 por software (≈ 0,2 s por quadro desenhado). Mede regra, leiaute, contagem e tempo de CPU; não mede fluidez. |
| Quem joga | Robôs da simulação (`src/sim/bots.js`) e um jogador casual que arrasta o polegar por toque emulado, com atraso de reação. |
| Som | Renderizado fora de tempo real e analisado (picos, silêncio, estouro). Não foi escutado. |
| Rede | Carga medida com 4G lento emulado. Rede móvel de verdade, não. |

Não foi testado de forma nenhuma: navegador interno de aplicativos (Instagram, WhatsApp, Gmail), instalação na tela de
início, Modo Pouca Energia, tela de 120 Hz, aquecimento do aparelho, área segura real (entalhe e barra de início),
leitor de tela, e uso prolongado de memória no iOS.

## 3. Resultado das suítes na versão publicada

Rodadas uma por vez na árvore do commit acima (duas suítes de navegador ao mesmo tempo engasgam o WebGL por software e
produzem falhas de tempo que não são do jogo).

| Suíte | O que cobre | Resultado |
|---|---|---|
| `npm test` | simulação, pontuação, regras do app, render e cenário (Node, sem navegador) | 235 de 235 |
| `jogo-fluxo.cjs` | menu → onda → pausa → resultado → replay → outra onda, em 3 tamanhos de tela | ok nos 3; "outra onda" em 1 ms do comando à água |
| `jogo-pontuacao.cjs` | parado, batucada e ritmo por toque emulado | parado 0 ponto; batucada 8; quem surfa no ritmo 6.464 (nota 5,62) |
| `jogo-casual.cjs` Iniciante | jogador casual em Arpoador, Maresias e Macumba | 30 s de onda, 3.629 pontos, 14,8 manobras, 0 % espuma, 0 % quedas, nenhum backflip acidental |
| `jogo-casual.cjs` Intermediário | o mesmo em Arpoador, Maresias e Itaúna | 30 s, 4.933 pontos, 17,2 manobras, 0 % espuma, 11 % quedas |
| `input-all.cjs` | os três esquemas de controle, pegadas, canhoto, retrato, teclado, ciclo de vida | 131 de 131 |
| `input-pause-jogo.cjs` | varredura de toques ao redor do botão de pausa no jogo real, 9 telas | 63 de 63; 0 pausas em 4.020 a 6.088 toques fora do botão por tela |
| `ui-telas.cjs` | todas as telas em 6 tamanhos, sobreposição de peças, fluxo | 458 capturas, 3.645 verificações, 0 falhas |
| `qa-all.cjs` | 10 conjuntos de QA (modos, progresso salvo, praias, entrada, pausa, quedas, exploits, memória, textos, aparelhos) | 9 de 10 conjuntos sem falha, 1.114 de 1.115 verificações em 29 min. Falha: QA-41 (memória sobe cerca de 19 kB por onda) |

Conferência no endereço publicado (não só no build local): página, código e miniaturas respondem; uma onda completa em
paisagem e outra em retrato chegaram à tela de resultado sem erro de página, de console ou de rede.

## 4. O erro da pausa, requisito por requisito

A pausa só existe por um caminho no código: o evento `pause` do módulo de entrada. Nenhum outro evento do navegador
chama o menu. Em cima disso:

| Exigência | O que foi feito | Como foi testado (emulado) | O que falta |
|---|---|---|---|
| Tocar, arrastar ou usar dois dedos nunca abre a pausa | a pausa é decidida pela posição do dedo: o toque tem de nascer e terminar dentro da forma visível do botão, sem andar mais de 10 px, e nunca vem de um dedo que já controla a prancha | varredura pixel a pixel da borda do botão de 568×320 a iPad Pro; pinça, três dedos, `touchcancel`, dedo entrando pela borda; todos os testes de jogo conferem "nenhum toque abriu a pausa" | o Safari redireciona toques próximos de botões de um jeito próprio: precisa de iPhone |
| Blur, focus e resize não abrem menu | esses eventos só soltam teclas presas; nunca pausam | `window.blur`/`focus`, resize com e sem rotação, `visualViewport.resize`, eventos órfãos | central de notificações e chamada telefônica reais |
| Segundo plano congela em silêncio | `visibilitychange` congela a simulação e o áudio sem menu; a volta tem contagem 3-2-1 | trocar de aba e voltar 12 vezes seguidas; a simulação não anda escondida; aba oculta não pede nenhum quadro | troca de aplicativo no iOS, tela bloqueada |
| Orientação preserva a partida | girar só refaz o leiaute e os eixos do controle | rotação emulada no meio do arrasto: partida preservada, 0 pausas | girar o aparelho de verdade |
| Safari não rola nem dá zoom | `touch-action: none` na camada de toque, `user-scalable=no`, `overscroll-behavior: none`, eventos de pinça do Safari tratados | os eventos `gesturestart/gesturechange/gestureend` foram fabricados e não mexem no jogo | **nunca rodou em Safari** |
| Navegador interno de aplicativos | nenhuma dependência de recurso ausente em webview; resize de barra de endereço tratado | resize "de webview" no meio do arrasto | **nunca rodou num webview de aplicativo** |
| Pausa só por comando intencional | botão de pausa (toque) e Esc/P (teclado) | pausa e retomada com contagem; Esc nos ajustes volta à pausa sem a onda andar | — |

## 5. Jogabilidade medida

- **Parado não pontua**: 0 ponto, nota 0,01. Reto para a praia: 0.
- **Comando aleatório não vence habilidade**, na média das 14 praias (robôs, 24 sementes, Iniciante): batucada 63 pontos
  por onda, aleatório 78, contra 4.078 do casual e 9.452 de quem varia manobras. Exceção assumida: zigue-zague cadenciado
  (subir e descer a cada 1 s) faz 3.942 no Intermediário, acima do casual (3.565). É o mesmo gesto de cavada e batida
  feito no ritmo, e não foi punido.
- **Primeira manobra fácil**: no Iniciante o casual colhe 14,8 manobras por onda sem cair; batidas, rasgadas e carves em
  vez da fila de aéreos da rodada anterior.
- **Backflip só de propósito**: segundo dedo na tela ou salto carregado. Com um dedo só, nenhum flip em nenhum teste.
- **Não fechou**: o nível Avançado derruba o casual em 54 % das ondas; o cutback não acontece para o casual; na Macumba
  (onda de escola) quem repete a mesma curva fica entre 1.050 e 1.190 pontos por onda; no esquema Borda, com
  assistência, um dedo só não decola (a lição ensina o salto carregado).
- **Suposição não validada**: a calibração de tolerância usa uma "mão humana" inventada (160 ms de atraso, 15° de ruído,
  15 % de comandos perdidos). Nenhuma pessoa confirmou esses números.

## 6. Desempenho

Medido (CPU do fio principal, alocação e contagens, Chromium com WebGL por software):

| Medida | Antes | Depois |
|---|---|---|
| CPU por quadro no Arpoador, mediana (baixo / médio / alto) | 1,25 / 2,18 / 5,15 ms | 1,07 / 1,92 / 3,80 ms |
| Lixo de memória por quadro (baixo / médio / alto) | 945 / 1.812 / 3.721 kB | 452 / 838 / 1.646 kB |
| Programas de shader criados em 40 ondas | 716 | 88 |
| Buffers de vídeo vivos, onda 11 → 40 | 87 → 131 | 71 → 71 |
| Primeiro quadro da primeira onda | 32,6 ms | 11,5 ms |
| Do comando "outra onda" à água | 3 a 7 ms | 1 ms |

Não mensurável aqui e, portanto, **não afirmado**: quadros por segundo em qualquer celular, tempo de placa de vídeo,
tempo de compilação de shader no iPhone, e se os limiares da qualidade adaptativa servem a aparelhos reais (os
"aparelhos" usados para calibrá-la são modelos inventados). A malha da onda continua sendo refeita na CPU a cada
quadro; saiu o desperdício, não o custo.

## 7. Defeitos do QA

O QA abriu 24 defeitos na versão anterior (0 bloqueador, 4 altos, 11 médios, 9 baixos; lista completa em
`docs/relatorios/qa.md`). Situação nesta versão:

| Situação | Defeitos |
|---|---|
| **Corrigidos (22)**, cada um com a verificação do QA passando na bateria final | altos: QA-01 (campeonato sem temporada 2), QA-02 (progresso salvo estragado prendia o jogo), QA-04 (lição dava estrelas a quem não tocava), QA-06 (lição do floater inconcluível) · médios: QA-03, QA-05, QA-07, QA-11, QA-29, QA-30, QA-34, QA-35, QA-36, QA-39 (pausa abria com toque fora do botão) · baixos: QA-10, QA-12, QA-14, QA-15, QA-24, QA-48, QA-49, QA-52 |
| **Parcial (1)** | QA-37: atrasar o relógio não paga mais o bônus do desafio do dia; adiantar a partir de um perfil limpo não é detectável sem servidor |
| **Aberto (1)** | QA-41: o heap do navegador sobe cerca de 19 kB por onda. A análise aponta código compilado pelo motor de JavaScript, não dado do jogo; a verificação continua falhando e nada foi medido no Safari |

Dois testes do QA foram ajustados pela direção depois das correções, e o motivo está nos commits: `qa-pausa` passou a
esperar o plano de abertura antes de procurar a dica do treinador, e `qa-exploits` (QA-33) passou a comparar as duas
ondas com o mesmo perfil. Quem desconfia de régua mexida pode rodar a versão anterior dos dois arquivos.

## 8. Limitações conhecidas

1. Zero validação em aparelho e em Safari (seção 2). É a maior de todas.
2. A geografia dos cenários foi modelada de memória e da pesquisa do projeto, sem foto de referência. Arpoador,
   Noronha, Maresias e Itaúna têm marco reconhecível; Itamambuca, Camburi, Félix, Grumari e Praia Grande de Ubatuba
   são litoral bonito e genérico (nota 4 de 10 do próprio artista).
3. Em retrato o marco da praia fica cortado na borda ou fora do quadro durante a onda (aparece no plano de abertura).
   Enquadrá-lo custaria 40 % da onda visível à frente do surfista; a leitura da onda ganhou.
4. As dicas compridas das lições (mais de 76 letras) passam por cima da faixa do horizonte em telefone de pé.
5. Desafio do dia: adiantar o relógio do aparelho a partir de um perfil limpo rende o bônus de outro dia. Sem servidor
   não há como detectar.
6. A memória do navegador sobe cerca de 19 kB por onda no Chromium (código compilado, não dado do jogo). No Safari
   ninguém mediu.
7. O vídeo de partida (`docs/video/mare-alta.mp4`, 108 s, 1280×720) é jogado por robôs da simulação, não por uma pessoa, e não tem som (o áudio é sintetizado ao vivo e não entra na captura de quadros). Foi gravado quadro a quadro: mostra o que o jogo desenha, não a fluidez em aparelho.
8. Não há tabela de classificação online, conta, nem sincronização entre aparelhos: o progresso mora no navegador.
9. O repositório público não tem arquivo de licença.

## 9. Dez minutos com um iPhone valem mais que este relatório

1. Abra o link no Safari, em pé. Entre numa onda e toque em todo lugar com um e dois dedos, inclusive colado no botão
   de pausa pelos quatro lados. **A pausa só pode abrir em cima do botão.**
2. Arraste um dedo da onda até o botão de pausa e solte: não pode pausar.
3. Gire o aparelho no meio da onda: a partida continua e o controle segue "arraste para onde quer ir".
4. Puxe a central de notificações, troque de aplicativo e volte: o jogo volta sozinho, com contagem, sem menu.
5. A página rola, dá zoom ou seleciona texto em algum momento? Não pode.
6. Faça um aéreo (diagonal para a crista com velocidade) e um flip (segundo dedo na tela, primeiro puxado para baixo
   ao sair do lábio). O gesto é confortável? Sai sem querer?
7. Jogue cinco ondas seguidas no Arpoador ao pôr do sol: engasga? esquenta? o som está bom?
8. Abra o mesmo link por dentro do WhatsApp ou do Instagram e repita os passos 1 e 4.
9. iPhone deitado, pegada de dois polegares, e depois a opção de canhoto nos ajustes.
10. Feche a aba no meio de uma bateria do campeonato e volte: a onda gasta tem de continuar gasta.

## 10. Como repetir

```bash
npm install
npm test
node tools/build.mjs --dev --out dist-qa --serve --port 5192     # em outro terminal
node tests/e2e/jogo-fluxo.cjs 5192
node tests/e2e/jogo-pontuacao.cjs 5192 4
node tests/e2e/jogo-casual.cjs 5192 arpoador,maresias,macumba iniciante 3 --verboso
node tests/e2e/input-all.cjs
node tests/e2e/input-pause-jogo.cjs 5192
node tests/e2e/ui-telas.cjs
node tests/e2e/qa-all.cjs 5192
```

Uma suíte de navegador por vez. Relatórios por frente, com método e números: `docs/relatorios/` (física, pontuação,
controles, interface, render, cenário, personagem, áudio, QA, desempenho).
