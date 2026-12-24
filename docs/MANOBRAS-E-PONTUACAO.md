# Manobras e pontuação — contrato (Fase 4)

Decisões de direção. Quem implementa pode propor ajuste de números; a forma (eventos, campos, regras
anti-abuso) é contrato com `src/app` e com a interface.

## 0. Princípios

1. **Nenhuma manobra nasce de botão.** O reconhecedor lê o que a física fez (eventos do `Surfer` + estado)
   e dá nome ao que aconteceu. Se a trajetória não aconteceu, a manobra não existe.
2. **Andar na onda não pontua.** Linha reta, parado, bombando: zero ponto. Pontua quem muda de direção com
   compromisso, usa o lábio, voa, entuba.
3. **Repetir vale cada vez menos.** A mesma manobra na mesma onda vale ×1 · 0,7 · 0,45 · 0,25 · 0,1.
   (Rodada 4: com assistência forte a *curva* repetida tem piso — §3.)
4. **Risco é o que multiplica.** Perto do curl e no lábio vale mais do que no ombro; cair perde o combo aberto.
5. **A primeira manobra é fácil.** Uma cavada seguida de qualquer virada no terço de cima já é uma manobra
   com nome na tela. O domínio está em qualidade, variedade, criticidade e ligação.
6. **Comando aleatório não supera habilidade** (rodada 4). Com assistência, a manobra é de quem a comandou:
   o que o lábio ou a assistência fizeram sozinhos, com o dedo apontando para outro lado ou tremendo, vale
   pouco ou nada (§8). Sem assistência (Profissional) nada disto existe: tudo o que a prancha faz é do jogador.

## 1. Onde mora

- `src/sim/tricks.js` — `class TrickRecognizer`: recebe cada evento do surfista e uma amostra do estado por
  passo; devolve manobras reconhecidas.
- `src/sim/scoring.js` — `class Scoring`: combo e pontos do arcade, nota dos juízes.
- `src/sim/ride.js` — liga os dois: `ride.score` (abaixo) e os eventos `trick` e `combo` na mesma fila de
  `drainEvents()`. Tudo determinístico (a semente dos juízes deriva de `ride.seed`).

## 2. Catálogo

`id` é estável (salvo em replays e lições); `name` é o que aparece na tela; `family` agrupa para variedade,
repetição e lições. `base` = pontos de referência numa onda de 2 m com qualidade 1.

| id | name | family | base | Assinatura |
|---|---|---|---:|---|
| `cavada` | Cavada | cavada | 120 | curva na base (u mín. < 0,3), ≥ 60°, carga ≥ 1,3 g, saída subindo |
| `batida` | Batida | batida | 520 | evento `lip` com subida ≥ 55° e volta para a face |
| `reentry` | Reentrada | batida | 640 | batida em lábio já lançado, descendo junto com a espuma |
| `rasgada` | Rasgada | rasgada | 420 | curva ≥ 100° com u máx. ≥ 0,7, sem tocar o lábio, carga ≥ 1,5 g |
| `snap` | Snap | snap | 460 | virada ≥ 80° em ≤ 0,45 s no terço de cima, pico de giro alto |
| `carve` | Carve | carve | 360 | arco ≥ 120°, ≥ 0,8 s, sem derrapar, no meio da face |
| `cutback` | Cutback | cutback | 480 | inversão ≥ 130° saindo do ombro (curlDist grande) em direção ao curl |
| `roundhouse` | Roundhouse | cutback | 820 | cutback + rebote na espuma e volta à linha em ≤ 2,2 s (substitui o cutback) |
| `layback` | Layback | rasgada | 700 | rasgada/snap com ação segurada (corpo deitado) e carga ≥ 1,8 g |
| `tailslide` | Tail slide | snap | 560 | rabeta solta ≥ 0,25 s e recuperada sem queda |
| `floater` | Floater | floater | 500 | `floaterOut` limpo; cresce com a distância percorrida |
| `tubo` | Tubo | tubo | 600 + 520/s | `tubeOut` limpo; cresce com tempo e profundidade |
| `tubo-profundo` | Tubo profundo | tubo | ×1,5 | profundidade média alta (atrás do curl) |
| `aereo` | Aéreo | aereo | 700 | `land` com qualidade > 0, giro < 120° |
| `air-reverse` | Air reverse | aereo | 1100 | giro 150–270° (pouso de costas + reversão) |
| `aereo-360` | Aéreo 360 | aereo | 1500 | giro 300–450° |
| `aereo-540` | Aéreo 540 | aereo | 2200 | giro 480–630° |
| `aereo-720` | Aéreo 720 | aereo | 3200 | giro ≥ 660° |
| `backflip` | Backflip | aereo | 2600 | flip completo |
| sufixo `-grab` | “… com grab” | (mesma) | ×1,25 | grab ≥ 0,2 s no voo |

Notas:
- **Tubo que termina em queda** não é manobra (não há `trick`), mas o tempo fica nas estatísticas.
- **Aéreo sem pouso** idem. Pouso de qualidade < 0,35 vale, mas com rótulo “Suja” e sem multiplicar combo.
- Uma curva só vira manobra de topo (`rasgada`, `snap`, `batida`…) se houve **subida** antes dela; zigue-zague
  no meio da face não é nada. Curvas abaixo dos limiares não geram evento.
- `cavada` vale pouco por si, mas **prepara**: a manobra seguinte, se vier em ≤ 1,6 s, ganha ×(1 + 0,25·q da cavada).
- **Com assistência (rodada 4, §8):** bater no lábio subindo reto é `batida`, não decolagem; o `aereo` de um dedo só
  pede diagonal sustentada e velocidade (o segundo dedo decola sempre); o `cutback` só é confirmado quando o
  jogador faz a volta para a linha (sai até 2,6 s depois da ida); o `floater` pede o dedo apontado para a crista.

## 3. Qualidade (0..1) e pontos de uma manobra

```
points = base · Q · T · C · R · K
Q = 0,35 + 0,65 · quality^1,3          qualidade (ângulo, carga, velocidade de saída, limpeza do pouso)
T = clamp(√(H / 2), 0,75, 1,45)        tamanho da onda no ponto
C = 0,8 .. 1,35                        criticidade: 1,35 colado no curl / no lábio lançando; 0,8 no ombro
R = 1 · 0,7 · 0,45 · 0,25 · 0,1        repetição do mesmo id nesta onda
K = 0,08 + 0,92 · control              controle do jogador na hora da manobra (rodada 4, §8); 1 sem assistência
```

**Piso da curva repetida (rodada 4).** Para `cavada`, `carve`, `rasgada`, `snap` e `batida`, com assistência acima
de 0,5, `R` não desce de `0,1 + 0,3 · suave(0,5, 1, assistência)`: **0,40 no Iniciante, 0,16 no Intermediário**,
a tabela do Avançado para baixo. É a onda de escola: quem só sabe uma curva e a repete a onda inteira não fica a
zero (Macumba, Iniciante: de 820–1.000 para 1.170–2.190 pontos por onda no teste de página). Aéreo, tubo, floater
e cutback seguem a tabela em todos os níveis: repetir o golpe grande continua desabando.

Rótulo na tela por `quality`: ≥ 0,9 Perfeita · ≥ 0,65 Limpa · ≥ 0,4 No limite · abaixo, Suja.

## 4. Arcade: combo

- Uma manobra entra no **combo aberto**: `pending += points`, `chain += 1`.
- `mult` = 1 + 0,5 por **família diferente** no combo (teto ×5). Repetir família não sobe o multiplicador.
- Janela: o combo continua se a próxima manobra **termina** em até `COMBO_WINDOW = 3,4 s` da anterior. Estar
  no ar, no tubo ou no floater congela o relógio (a manobra em curso não derruba o combo).
- Fecha (`combo{banked:true}`) quando a janela zera ou a onda termina em pé: `points += pending · mult`.
- **Queda com combo aberto: perde tudo que estava aberto** (`combo{banked:false}`). O que já fechou fica.
  No nível Iniciante (assist ≥ 0,9), salva metade; no Intermediário (assist ≥ 0,6), um quarto.
- Sair da onda por cima no controle (`kickout`) dá bônus de finalização de +10% sobre o total da onda.

## 5. Competitivo: nota 0–10 de cinco juízes

Critério (o da WSL/ISA): compromisso e grau de dificuldade, manobras inovadoras e progressivas, combinação de
manobras maiores, variedade, e velocidade, força e fluidez.

```
valor(manobra) = dificuldade(id) · Q · C               (sem repetição; repetição entra na variedade)
maiores        = soma das 4 melhores, pesos 1 · 0,7 · 0,45 · 0,25
variedade      = famílias distintas entre as manobras com Q ≥ 0,5        (1 → 0; 2 → +8%; 3 → +16%; 4+ → +22%)
ligacao        = maior combo fechado (2 → +5%; 3 → +10%; 4+ → +14%)
vff            = velocidade média / c, carga média das curvas, fração do tempo "trabalhando" a onda  (−10% .. +12%)
queda          = a manobra em que caiu não conta; onda terminada em queda: ×0,9
nota           = 10 · (1 − exp(−bruto / K))             curva saturante; K afinado com os robôs
comando        = nota × (0,2 .. 1)                      rodada 4: controle médio da onda inteira (§8) de 0,45 a 0,8
```

- Cinco juízes: `nota_i = nota + ruído_i` (±0,35, semeado), arredondado a 0,1; descartam-se a maior e a menor;
  `score.nota` = média das três do meio, com duas casas. `score.judges` = as cinco.
- Enquanto a onda rola, `score.nota` é a estimativa corrente (sem ruído); os juízes só aparecem no fim.
- A nota não depende de regras “arcade” nem do combo aberto; cair não zera a onda, só o que não foi completado.
- **Comando da onda inteira (rodada 4).** Os juízes viram a onda toda: a nota é multiplicada por um fator que vai
  de 0,2 a 1 conforme a média de `state.control` no tempo de face vai de 0,45 a 0,8. Quem pilota fica em 0,9–1,0
  (fator 1, nota inalterada); dedo sem rumo que acerta uma manobra de sorte fica em 0,1–0,6. Mexe na nota, não nos
  pontos já pagos. O valor de cada manobra para os juízes também leva o `K` do §3.

## 6. Metas de calibração (medidas com robôs, 30 sementes por caso, onda de 2 m)

| Jogador | Arcade | Nota |
|---|---|---|
| Parado / reto | 0 | 0,0–0,5 |
| Comandos aleatórios | < metade do iniciante, queda frequente; rodada 4: ≤ 25 % do casual | < 2,0 |
| Iniciante (linha + 2–3 viradas) | 800–2 500 | 2,0–4,5 |
| Cavada + batida repetidas | 3 000–7 000 | 4,5–6,5 (repetição segura a nota) |
| Variado (batida, cutback, floater, aéreo ou tubo) | 10 000–25 000 | 7,0–9,0 |
| Excelente (variedade + crítico + ligação, sem queda) | 30 000+ | 9,0+ |

Regras duras (viram teste): parado = 0 ponto e nota ≤ 0,5; aleatório < iniciante em média; oito aéreos iguais
valem menos que três manobras diferentes de mesma qualidade; mesma semente + mesmos comandos = mesmos pontos.
Rodada 4 (`tests/sim/intencao.test.js`): por praia e por nível, batucada, aleatório, dedo lento e aleatório com o
segundo dedo têm média ≤ 25 % da do casual e o segundo maior resultado abaixo da mediana do casual; com
assistência, subir reto não decola; o robô de floater conclui a onda da lição em todos os níveis; o casual com
"mãos humanas" (160 ms de atraso, ruído e erro) continua dono das próprias curvas; uma subida paga uma manobra
de topo só.

## 7. Contrato de dados

```js
ride.score = {
  points,        // arcade já garantido (inteiro)
  pending,       // base do combo aberto (sem multiplicador)
  mult, chain,   // multiplicador e nº de manobras do combo aberto
  comboTime,     // 0..1, fração da janela que resta (1 = acabou de pontuar; 0 = sem combo)
  nota,          // estimativa corrente; no fim, a nota oficial
  judges,        // null durante a onda; [5 números] no fim
  tricks,        // [{ id, name, family, t, points, quality, crit, repeat, control, dirty, … }]
};

{ type: 'trick', t, id, name, family, points, quality, crit, repeat, spin?, time?, grab?, dirty?, control? }
//   control (rodada 4): só aparece quando < 1 — quanto da manobra foi do jogador (0..1). Abaixo de 0,4 a manobra
//   sai com dirty: true (não conta no combo nem na variedade), como a de qualidade baixa. Campo NOVO, opcional.
{ type: 'combo', t, banked, points, mult, count }
{ type: 'warn',  t, kind: 'fechando' | 'espuma', text }   // opcional: seção à frente vai fechar
```

## 8. Intenção (rodada 4)

Regra de ouro: **comando aleatório não pode superar habilidade**. O perdão da rodada 3 (a onda espera, a espuma
empurra, a cavada fecha sozinha, o lábio devolve a prancha) fazia a onda surfar por quem batucava na tela. A
rodada 4 não tira o perdão: cobra **evidência de intenção** antes de pagar. Tudo aqui vale só com assistência;
no Profissional (assistência 0) o resultado é idêntico bit a bit ao da rodada 3.

**De quem é a curva (`turnEnd.own`, 0..1).** A cada passo de uma curva a física confere se o dedo pedia aquele
giro (apontava para o lado do giro, ou a prancha já apontava para onde o dedo aponta). O que o lábio ou a
assistência giraram com o dedo em outro lugar entra como "sem dono"; se o comando chegar até 0,15–0,5 s depois
(tempo de reação: 0,5 s no Iniciante, 0,38 s no Intermediário, 0,26 s no Avançado), a curva é adotada, e a virada
no lábio espera esse comando até 0,9 s antes de fechar. `own` = fração do giro que foi do
jogador. O reconhecedor: `own < 0,15` → não há manobra; até 0,6 a qualidade é multiplicada por 0,3..1; a
`cavada` pede `own ≥ 0,5`.

**Controle (`state.control`, 0..1).** Média móvel de duas medidas: (a) fração do tempo em que a assistência guiou
contra o dedo por mais de 0,3 s seguidos (ou a onda ficou esperando o jogador, ou a espuma o empurrou) — memória
de 4 s, de 6 % a 22 % o controle vai de 1 a 0; (b) fração do tempo com o dedo inquieto (o comando mudou mais de
0,6 em 0,25 s) — memória de 1,5 s, de 40 % a 60 %. Cada manobra leva o controle do momento (`trick.control`,
`score.tricks[].control`); aéreo, floater e tubo levam o menor entre a entrada e a saída (a aproximação conta).
Pontos e valor para os juízes × `K = 0,08 + 0,92 · control`; `control < 0,4` ⇒ `dirty`.

**Bater no lábio × decolar.** Com assistência ≥ 0,25, decolar com um dedo só pede: dedo para a crista há ≥ 0,35 s,
sem tremer, com pelo menos 30 % do dedo para a frente (diagonal) e velocidade no lábio ≥ 10,6 m/s (diagonal de
30 %) caindo até 8,0 m/s (50 % ou mais), numa onda de 2 m. **O segundo dedo (ou o pulo carregado) decola sempre.**
Quem sobe em pé (≥ 50°) com o dedo firme na crista vai até o lábio (a crista só vira a prancha acima de 94 % da face) e
bate: sai `batida` (parede em pé), `snap`/`rasgada` (ombro) ou `carve`.

**Curva de topo de quem chega atrasado.** No Iniciante e no Intermediário, quem reage devagar deixa a crista
começar a virada e só comanda a descida: a curva medida é pequena e começa na horizontal. Ela vale como curva de
topo se aconteceu no terço de cima (u ≥ 0,85) e saiu descendo; vira evento a partir de 38° (Iniciante) / 41°
(Intermediário) e o `carve` de topo pede 43° / 50° em vez de 75° (com qualidade base menor). Do Avançado para
baixo, as regras de sempre (50° e 75°). **Uma subida, uma manobra de topo**: a subida de 42 % da face que
justifica a manobra é contada até o começo da curva — o que a própria curva desce não conta.

**Cutback.** Com assistência, a ida do cutback vira candidata e só é confirmada quando o jogador faz a volta para
a linha (`own ≥ 0,4`) em até 2,6 s; volta feita pela assistência cancela (e não há roundhouse). O evento `trick`
do cutback sai, portanto, depois da volta — até 2,6 s mais tarde do que saía.

**Floater.** Com assistência, só sobe na espuma quem apontava para a crista (qualquer inclinação acima de 12 %)
havia 0,25 s; em troca, a diagonal de entrada aceita vai de 35° (Profissional) a 50° (Iniciante). Parado ou com o
dedo para baixo, ninguém é posto em cima da seção.

Limite conhecido, medido: o zigue-zague de **1 a 1,25 s por lado** (subir 1 s, descer 1 s, às cegas) é
cavada+batida no relógio — a assistência absorve o erro de fase e os comandos são os mesmos de quem faz isso
olhando a onda. Fica na faixa do casual (abaixo dele no Iniciante, um pouco acima no Intermediário) e abaixo do
robô de cavada+batida; não achei medida honesta de intenção que o separe do casual
(tabelas em `docs/relatorios/pontuacao.md`, "Rodada 4").
