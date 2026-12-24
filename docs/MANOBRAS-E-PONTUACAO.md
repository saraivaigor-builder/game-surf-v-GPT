# Manobras e pontuação — contrato (Fase 4)

Decisões de direção. Quem implementa pode propor ajuste de números; a forma (eventos, campos, regras
anti-abuso) é contrato com `src/app` e com a interface.

## 0. Princípios

1. **Nenhuma manobra nasce de botão.** O reconhecedor lê o que a física fez (eventos do `Surfer` + estado)
   e dá nome ao que aconteceu. Se a trajetória não aconteceu, a manobra não existe.
2. **Andar na onda não pontua.** Linha reta, parado, bombando: zero ponto. Pontua quem muda de direção com
   compromisso, usa o lábio, voa, entuba.
3. **Repetir vale cada vez menos.** A mesma manobra na mesma onda vale ×1 · 0,7 · 0,45 · 0,25 · 0,1.
4. **Risco é o que multiplica.** Perto do curl e no lábio vale mais do que no ombro; cair perde o combo aberto.
5. **A primeira manobra é fácil.** Uma cavada seguida de qualquer virada no terço de cima já é uma manobra
   com nome na tela. O domínio está em qualidade, variedade, criticidade e ligação.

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

## 3. Qualidade (0..1) e pontos de uma manobra

```
points = base · Q · T · C · R
Q = 0,35 + 0,65 · quality^1,3          qualidade (ângulo, carga, velocidade de saída, limpeza do pouso)
T = clamp(√(H / 2), 0,75, 1,45)        tamanho da onda no ponto
C = 0,8 .. 1,35                        criticidade: 1,35 colado no curl / no lábio lançando; 0,8 no ombro
R = 1 · 0,7 · 0,45 · 0,25 · 0,1        repetição do mesmo id nesta onda
```

Rótulo na tela por `quality`: ≥ 0,9 Perfeita · ≥ 0,65 Limpa · ≥ 0,4 No limite · abaixo, Suja.

## 4. Arcade: combo

- Uma manobra entra no **combo aberto**: `pending += points`, `chain += 1`.
- `mult` = 1 + 0,5 por **família diferente** no combo (teto ×5). Repetir família não sobe o multiplicador.
- Janela: o combo continua se a próxima manobra **termina** em até `COMBO_WINDOW = 3,4 s` da anterior. Estar
  no ar, no tubo ou no floater congela o relógio (a manobra em curso não derruba o combo).
- Fecha (`combo{banked:true}`) quando a janela zera ou a onda termina em pé: `points += pending · mult`.
- **Queda com combo aberto: perde tudo que estava aberto** (`combo{banked:false}`). O que já fechou fica.
  No nível Iniciante (assist ≥ 0,9), salva metade.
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
```

- Cinco juízes: `nota_i = nota + ruído_i` (±0,35, semeado), arredondado a 0,1; descartam-se a maior e a menor;
  `score.nota` = média das três do meio, com duas casas. `score.judges` = as cinco.
- Enquanto a onda rola, `score.nota` é a estimativa corrente (sem ruído); os juízes só aparecem no fim.
- A nota não depende de regras “arcade” nem do combo aberto; cair não zera a onda, só o que não foi completado.

## 6. Metas de calibração (medidas com robôs, 30 sementes por caso, onda de 2 m)

| Jogador | Arcade | Nota |
|---|---|---|
| Parado / reto | 0 | 0,0–0,5 |
| Comandos aleatórios | < metade do iniciante, queda frequente | < 2,0 |
| Iniciante (linha + 2–3 viradas) | 800–2 500 | 2,0–4,5 |
| Cavada + batida repetidas | 3 000–7 000 | 4,5–6,5 (repetição segura a nota) |
| Variado (batida, cutback, floater, aéreo ou tubo) | 10 000–25 000 | 7,0–9,0 |
| Excelente (variedade + crítico + ligação, sem queda) | 30 000+ | 9,0+ |

Regras duras (viram teste): parado = 0 ponto e nota ≤ 0,5; aleatório < iniciante em média; oito aéreos iguais
valem menos que três manobras diferentes de mesma qualidade; mesma semente + mesmos comandos = mesmos pontos.

## 7. Contrato de dados

```js
ride.score = {
  points,        // arcade já garantido (inteiro)
  pending,       // base do combo aberto (sem multiplicador)
  mult, chain,   // multiplicador e nº de manobras do combo aberto
  comboTime,     // 0..1, fração da janela que resta (1 = acabou de pontuar; 0 = sem combo)
  nota,          // estimativa corrente; no fim, a nota oficial
  judges,        // null durante a onda; [5 números] no fim
  tricks,        // [{ id, name, family, t, points, quality, crit, repeat }]
};

{ type: 'trick', t, id, name, family, points, quality, crit, repeat, spin?, time?, grab? }
{ type: 'combo', t, banked, points, mult, count }
{ type: 'warn',  t, kind: 'fechando' | 'espuma', text }   // opcional: seção à frente vai fechar
```
