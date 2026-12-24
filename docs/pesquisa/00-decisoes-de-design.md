# 00 — Da pesquisa às decisões de design

Síntese da direção. Cada decisão aponta para o achado que a sustenta nos quatro relatórios:
[01] jogos de referência, [02] picos brasileiros, [03] física, manobras e julgamento,
[04] autópsia da versão anterior e leitura direta do Second Reef.

## Limites da pesquisa (para ninguém se enganar)

- Os agentes de pesquisa **não conseguiram abrir páginas**: a rede deste ambiente bloqueou a leitura
  direta. [01], [02] e [03] foram escritos a partir dos trechos devolvidos pela busca, com nível de
  confiança marcado item a item e uma seção "não foi possível verificar" em cada um.
- **Nenhum jogo foi jogado.** Tudo sobre True Surf, Kelly Slater's Pro Surfer, Surf World Series,
  Tony Hawk's e Alto's Odyssey vem de resenhas, guias e fóruns. Sensação de controle não se lê em
  resenha; por isso o protótipo é testado com bots e toque sintético antes de qualquer expansão.
- Lidos de verdade, na fonte: o código da versão anterior (`mare-alta-surf.netlify.app`) e o texto
  das páginas do Second Reef [04].
- Nenhuma foto, mapa ou vídeo das praias foi visto. Os cenários saem de descrições em texto [02].

## 1. O diagnóstico em uma frase

A versão anterior era **um cursor numa caixa 2D em cima de uma foto**: a velocidade era um número
decorativo, a manobra era um vai-e-vem do dedo, o tubo e o backflip eram mini-jogos de tempo [04].
Os jogos de surfe que decepcionam erram de um destes dois jeitos: simulação crua que derruba o
jogador nos fundamentos (True Surf, Barton Lynch, YouRiding) ou arcade raso em que tudo é aéreo
digitado em botões (Surf World Series). O único elogiado nos dois eixos é o Kelly Slater's Pro
Surfer, de 2002 [01 §3]. O espaço está aberto exatamente aí: **física de verdade nos pés, perdão nos
fundamentos, dificuldade nas manobras**.

## 2. Comparativo → o que fica e o que sai

| Tema | O que as referências fazem | Decisão em MARÉ ALTA |
|---|---|---|
| De onde vem a velocidade | Second Reef: "peso sobre água em movimento"; KSPS: carvar na face; True Surf: pump deslizando o polegar, criticado como desajeitado [01, 04] | **Não existe botão de acelerar.** A água sobe a face; a prancha ganha energia quando corta essa subida perto do bolso e perde no ombro. Pump é consequência de subir e descer a face no ritmo certo, com o mesmo polegar que dirige. |
| Direção | True Surf: stick invisível com finesse demais; YouRiding: setas travadas; Surf World Series: surfista de frente para a câmera, leitura invertida [01] | **O polegar aponta para onde ir no espaço da face**; o módulo do gesto é a pressão na borda. Neutro mantém a linha. Sem setas, sem d-pad. Câmera sempre por trás do ombro, do lado do mar aberto. |
| Dedos | True Surf e SumbaSurf: um dedo resolve; Alto: um toque [01] | **Um polegar joga tudo.** O segundo só acrescenta: agachar/travar na face, grab no ar. Três esquemas testados (Direção, Borda, Um toque), canhoto espelhado, sensibilidade ajustável. |
| Tubo | KSPS: estado próprio com medidor de equilíbrio e pontos por segundo; versão anterior: alvo senoidal com cronômetro [01, 04] | **O tubo é geometria.** O lábio é um teto de verdade; estar entubado é estar sob ele, na velocidade do curl. Sem mini-jogo. Pontos crescem por segundo e só pagam na saída limpa. |
| Aéreo | KSPS: altura depende de velocidade e do ponto do lábio; True Surf: crédito parcial de giro; SWS: sequência pré-digitada [01]. Real: decolagem ≈ 9 m/s, 1,5–1,8 m sobre o lábio, ≈ 405° em 1,2 s; 0,64/0,90/1,28 s de voo para 0,5/1/2 m [03] | **Não existe botão de aéreo.** Sai do lábio quem chega com velocidade e ângulo. No ar o mesmo polegar gira e inverte; o segundo dedo agarra. Rotação creditada em degraus de 180°. |
| Pouso | KSPS: janela "microscópica" e ilegível, a maior queixa [01] | **Pouso contínuo, não binário**: a qualidade sai do ângulo entre a prancha e a face e da velocidade vertical. Limpo devolve velocidade, torto custa equilíbrio, atravessado derruba — e a causa aparece na tela. |
| Fundamentos | True Surf: estol no bottom turn, surfista "sentando" [01]. Real: curvas completam ≈ 90%, tubos ≈ 60%, aéreos 45–55% [03] | **Assistência nos fundamentos, por nível** (Iniciante → Profissional). A taxa de sucesso do jogo mira os números reais: curva quase sempre dá certo, aéreo é metade. |
| Combo | THPS: base × multiplicador, queda zera, repetição decai; KSPS igual [01] | **Combo em aberto com risco total**: os pontos só entram quando a corrente fecha; cair perde o que estava aberto. Repetir a mesma manobra vale cada vez menos. A cola do combo é a própria linha (cavada, carve), e a onda acaba — não há combo infinito. |
| Nota competitiva | WSL/CBSurf: 5 juízes, corta maior e menor; critérios: comprometimento, inovação, combinação, variedade, velocidade/potência/fluidez; médias reais: curvas 5,08, tubo 6,82, aéreo 7,40 [03] | **Modo Competitivo com cinco juízes** e a escada 2/4/6/8/10 do relatório [03 §C2]. Manobra sem conclusão controlada não conta; seção crítica vale mais que ombro. |
| Leitura da onda | TransWorld Surf e True Axis: onda paramétrica controlada pelo designer; SWS: variedade elogiada [01] | **Onda geométrica por seções** (parede, corrida, tubo, cheia, fechada) com cronograma de quebra. A crista penteia antes de cada seção quebrar: o jogador é avisado, nunca surpreendido. |
| Remada e espera | "Muita coisa antes de ficar em pé" é o motivo histórico do fracasso do gênero [01 §3] | **A partida começa no drop.** Sem remada, sem fila. Do toque em SURFAR à onda: menos de dois segundos. Recomeçar também. |
| Progressão | Maior queixa do líder mobile: grind, prancha cara, assinatura [01] | **As 14 praias abertas desde o primeiro minuto.** Progressão curta: pranchas, evolução do surfista, recordes, campeonato. Sem moeda, sem loja. |
| Câmera | KSPS: perto demais; SWS e Barton Lynch: perde o surfista [01] | Câmera que nunca perde o surfista, abre com a velocidade, entra no tubo com ele e sobe no aéreo. Replay em câmera lenta das melhores ondas. |
| Pausa | Versão anterior: `click` delegado no documento + captura de ponteiro → clique fantasma do iOS abria a pausa; `blur` e `resize` também [04] | **Pausa só por intenção**: toque que começa e termina no botão. Área de jogo com Touch Events e `preventDefault`; nenhum `click` delegado; sair do app congela em silêncio e retoma com contagem. Testado por script. |

## 3. Números de calibração adotados

De [03], como alvo da simulação para onda de ≈ 2 m (e escalando com √H):

| Grandeza | Alvo |
|---|---|
| Celeridade da onda | `c = 3,55·√H` → 3,5 / 5,0 / 6,1 m/s para 1 / 2 / 3 m |
| Velocidade de cruzeiro do surfista | 6–9 m/s |
| Pico (saindo da cavada, no bolso) | 11–14 m/s |
| Cavada forte | ≈ 2,6 rad/s, 1,2–2,0 g |
| Aéreo grande | 1,5–1,8 m sobre o lábio; até ≈ 400° em 1,2 s |
| Duração da onda | 12–40 s conforme o pico (bateria real: 8–14 s; alongamos para caber repertório) |
| Passo da simulação | 120 Hz fixo, determinístico (replay e desafio diário idênticos para todos) |

## 4. Catálogo de manobras: como cada uma é reconhecida

Nada é disparado por botão. A simulação observa a trajetória e nomeia o que o jogador fez [03 Bloco B]:

| Manobra | Assinatura física que o reconhecedor procura |
|---|---|
| Cavada (bottom turn) | curva na base, carga alta, saída apontando para o lábio |
| Batida / reentry | subida vertical até o lábio, giro rápido no topo, descida com a espuma |
| Rasgada | curva forte no terço de cima sem sair do lábio, leque de água |
| Snap | mudança de direção muito rápida e curta no topo |
| Carve | arco longo de borda enterrada, sem derrapar |
| Cutback / roundhouse | volta do ombro em direção ao curl; o roundhouse rebate na espuma e completa o oito |
| Layback | rasgada com o corpo deitado para trás (carga alta + ação) |
| Tail slide | rabeta derrapando além do limite das quilhas, recuperada |
| Floater | travessia por cima da seção que quebrou, com pouso na base |
| Tubo | tempo sob o lábio, profundidade em relação ao curl, saída limpa |
| Aéreo | decolagem pelo lábio; variantes por rotação (reverse, 360, 540, 720), por eixo (backflip) e por grab |

## 5. Os 14 picos jogam diferente porque a onda é diferente

De [02], cinco arquétipos e os parâmetros que os separam (ver `src/data/beaches.js`):

| Arquétipo | Picos | O que muda na onda |
|---|---|---|
| Tubo pesado de areia | Cacimba do Padre, Maresias | curta, muito rápida, quase toda seção cava; errar a linha é ser engolido |
| Laje | Boldró (só maré seca), Praia do Bode | previsível e perfeita, tubo longo, pouca seção fechando |
| Parede longa | Itamambuca, Arpoador, Itaúna | muita parede para ligar manobras; Arpoador tem roteiro próprio (começo cheio, final rápido e cavado); Itaúna alterna tubo e rampa |
| Beach break imprevisível | Prainha, Grumari, Camburi, Félix, Conceição | seções sorteadas, junções e fechadas; a Conceição fecha quando o mar cresce |
| Escola e longboard | Macumba, Praia Grande de Ubatuba | onda cheia e lenta, tempo de sobra, quase nunca fecha |

Vento, maré e tamanho não são enfeite: terral segura o lábio e cava; maral engorda, fecha mais e vira
rampa de aéreo; maré seca acelera e cava; mar grande corre mais e perdoa menos.

## 6. Onde decidimos não seguir as referências

- **Primeira pessoa (Second Reef, SumbaSurf)**: bonita, mas esconde a linha e o corpo do surfista, que é
  metade do prazer de ver a manobra. Ficamos em terceira pessoa, com câmera de tubo por dentro.
- **Medidor de special (THPS/KSPS)**: adiado. Só entra se o combo sozinho não sustentar a tensão.
- **Take-off com janela de timing (Second Reef, True Surf)**: reduzido a um drop curto e sempre
  possível. "Divertido nos primeiros cinco segundos" pesa mais que simular a remada.
- **Escolha de onda na série**: fora. Cada toque em "Mais uma onda" é uma onda boa.

## 7. O que continua sendo hipótese

1. Que o esquema "Direção" é o melhor padrão no polegar de verdade. Foi escolhido por raciocínio e por
   teste com toque sintético; nenhum aparelho físico participou.
2. Que a escada de notas [03 §C2] parece justa a quem surfa. É síntese nossa, não regra da WSL.
3. Que os cenários lembram os lugares. Saíram de texto; vários "à esquerda/à direita" são inferência [02].
