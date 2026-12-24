# Autópsia da versão anterior e leitura direta do Second Reef

Fonte: código baixado de `mare-alta-surf.netlify.app` (index.html, main.js, input.js, ride.js, style.css,
versão 2.0.1) e páginas de `secondreef.surf` (página inicial, /how-to-play/, /surf-game/,
/games-like-skate-for-surfing/, /second-reef-and-youriding/), lidos em 23/12/2026. O que está aqui foi
visto no código e no texto dos sites. Nenhum dos dois jogos foi jogado por uma pessoa nesta análise.

## 1. Por que a versão anterior decepcionava

**O surfista era um cursor numa caixa.** Em `ride.js` a posição é um par `x, y` normalizado de 0 a 1
("da espuma ao ombro" e "do lábio ao cavado"). O controle define diretamente a velocidade desse ponto:
`vx = settle(vx, x * (.53 + …))`. Não existe direção da prancha, não existe inércia, não existe curva:
existe um ponto que vai para onde o direcional aponta e para quando o dedo solta.

**A "velocidade" era um número de enfeite.** `speed` converge para um valor de trim (17 a 27) com
bônus quando `y` muda. Ela aparece no HUD e libera o aéreo acima de 25, mas não move o surfista: a
posição na tela não depende dela. Por isso não havia sensação de embalar nem de perder velocidade.

**A onda não existia.** `sea.js` desenha imagens; a onda nunca quebra, não tem seções, não descasca.
A bateria é um relógio de 90 segundos sobre a mesma parede. É a origem da sensação de "personagem
deslizando sobre uma fotografia".

**Manobras eram detectores de vai-e-vem e mini-jogos de tempo.**
- Cavada, rasgada e cutback: a classe `Stroke` conta inversões do direcional em zonas da caixa.
- Aéreo: botão dedicado; ao apertar na zona do lábio com velocidade ≥ 25, roda uma parábola pronta com
  duração fixa (`4·apex·p·(1−p)`). O jogador não voa: assiste.
- Backflip: segurar o botão e soltar na "faixa verde" (evento de tempo).
- Tubo: uma "seção" agendada a cada ~55 unidades de distância; entrar é andar para a esquerda numa zona;
  dentro, o jogador persegue um alvo senoidal (`tubeTarget = .56 + .13·sin…`) com cronômetro, e sai pela
  direita antes de "fechar".

Resumo: percurso predeterminado com janelas de tempo. Nada emergia do movimento.

## 2. A pausa fantasma no iPhone

O próprio código antigo documenta as tentativas de remendo, o que revela as causas:

1. **Clique de compatibilidade em alvo errado.** Havia um `click` delegado no `document` que executava
   qualquer `data-action` encontrado, e o controle usava `setPointerCapture`. O comentário no código diz:
   "Some webviews send a compatibility click to a different target after a captured swipe" — depois de
   um arrasto, o navegador disparava um clique sintético que podia cair no botão de pausa. O remendo
   tentava validar se o toque "começou no botão", mas a arquitetura continuava dependendo de `click`.
2. **Perda de foco durante o toque.** Outro comentário: "Losing window focus on a touch is not a request
   to open Pause". Em navegadores internos, tocar pode tirar o foco da janela; uma versão anterior
   pausava no `blur`.
3. **Redimensionamento da barra de endereço** no meio do gesto, tratado no `resize`.

Não reproduzi o defeito em aparelho. A conclusão de projeto independe disso: enquanto houver `click`
delegado, captura de ponteiro e reação a foco, o defeito pode voltar. A nova arquitetura remove os três
(ver `docs/ARQUITETURA.md`, seção 8).

## 3. O que o Second Reef faz (texto do próprio site)

- Jogo de surfe em primeira pessoa no navegador, feito com three.js, com 14 ondas, replays editáveis,
  4 pranchas, 5 surfistas, 16 lições com um instrutor, três horários por pico. Figuras baseadas em
  MakeHuman (CC0).
- Física: "No ride is scripted. You are a weight on moving water, and what pulls and pushes you is
  worked out 120 times a second."
- Controles no teclado, na onda: cima = inclinar à frente, mais rápido; esquerda/direita = subir e
  descer a face; baixo = frear; espaço = segurar e soltar para saltar. No celular: "the left thumb
  surfs and the right thumb looks around".
- Velocidade: "Go up and down the face. That is pumping. Stay near the white water, in the steep part
  called the pocket. All the power is there."
- Cutback: "If you get too far ahead, the wave goes flat. Turn back until you face the white water."
- Tubo: "Stay in the pocket and slow down so the lip can fall over you. Once you are inside, stay low,
  keep your line and aim for the light."
- Filosofia: "You ride a line, not a combo. […] Every big move starts with a good bottom turn."
  "Falling is part of it." Inspiração declarada: Skate 3.

## 4. O que isso muda no MARÉ ALTA

| Problema ou lição | Decisão |
|---|---|
| Cursor sem inércia | Corpo com velocidade e direção sobre uma superfície 3D; curvas têm raio que depende da velocidade |
| Velocidade de enfeite | A velocidade vem da onda: água subindo a face + gravidade + borda; sem botão de acelerar |
| Onda-foto | Onda paramétrica que quebra, com seções (parede, corrida, tubo, cheia, fechada) e crista que avisa |
| Tubo como mini-jogo | Tubo é geometria: existe teto sobre o surfista ou não; entra-se ajustando velocidade e linha |
| Aéreo assistido por parábola | Voo balístico real a partir da velocidade no lábio; giro e pouso controlados pelo jogador |
| Botão de aéreo | Não existe; a rampa é o lábio. O segundo dedo agacha, trava e carrega o salto |
| Pausa fantasma | Touch Events com preventDefault, nenhum `click` na partida, pausa só por toque que começa e termina no botão |
| Second Reef: 120 Hz, peso sobre água em movimento | Mesmo princípio, com câmera em terceira pessoa pensada para polegar e com camada arcade (combos) que o Second Reef recusa |
| Second Reef: remar, esperar série | Fora: no celular a onda começa no drop. Diversão nos primeiros cinco segundos |
