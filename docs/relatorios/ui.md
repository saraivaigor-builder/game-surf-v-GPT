# Interface e marca: relatório

A interface do contrato está completa e a suíte dela passa sem falhas no Chromium. Nada foi visto em Safari, iOS ou aparelho físico: tudo o que este relatório afirma vem de emulação no Chromium headless.

A rodada mais recente (defeitos do QA, bateria, fim de temporada, 568 × 320 e carga) está na seção "Rodada de fechamento".

## O que foi construído

- **Interface** (`src/ui/`): `createUI` como no contrato, com as 12 telas (carregando, abertura, início, praias, quiver, ajustes, treino, resultado, bateria, campeonato, desafio, recordes), as 4 sobreposições (pausa, contagem, dica, replay), o HUD e os avisos. DOM puro, sem dependência nova.
- **Marca** (`docs/marca/`): logo horizontal e empilhado, símbolo, versões para fundo claro e escuro, ícones de tela inicial e favicon, tudo gerado de `src/ui/brand.js`.
- **Página do jogo** (`public/index.html`, `public/css/mare-alta.css`, `public/manifest.webmanifest`, fontes e ícones embutidos).
- **Bancada** (`dev/ui.html`, `dev/ui.entry.js`) com dados de exemplo para todas as telas e estados.
- **Teste** (`tests/e2e/ui-telas.cjs`): captura cada tela em cinco tamanhos, mais 568 × 320 nas telas em que ele aperta, e confere o leiaute sozinho.

## Decisões de marca

- **Ideia:** a linha da maré. O M é cortado por uma linha de água que sobe (a parte de baixo em verde-água) e o acento do É é uma crista de onda em coral. O símbolo é o M com a crista.
- **Tipografia:** Sofia Sans Extra Condensed (títulos, botões, números) e Sofia Sans (texto), as duas OFL, embutidas em woff2. Números do HUD tabulares e de pé.
- **Cor:** a paleta pedida, sem mudança. Texto sobre coral é sempre escuro (6,0:1). Os pares da paleta sobre fundo sólido ficam entre 4,8:1 e 16,5:1.
- **Forma:** ação é paralelogramo na inclinação do logo; escolha é retângulo de pé.
- Detalhes em `docs/marca/README.md`.

## Como rodar

```
node tools/build.mjs --dev --out dist-ui --serve --port 5185
# http://localhost:5185/dev/ui.html?painel=1
node tests/e2e/ui-telas.cjs            # tudo; --so=telas, --so=fluxo, --tela=praias, --vp=iphone-se, --sem-capturas
node tests/e2e/ui-telas.cjs --vp=iphone-se1 --todas   # todas as capturas em 568 × 320
node tests/e2e/ui-telas.cjs --so=fluxo --freio=3      # fluxo com a CPU 3× mais lenta
UI_PORT=5197 node tests/e2e/ui-telas.cjs               # outra porta
```

Parâmetros da bancada:

- `tela`, `regras`, `praia`, `hora`, `fotos=1|parte|falha|sem2x`, `parado=1`, `dica=1|primeira|curta` (`1` é a dica mais comprida do app, de 116 letras; as outras duas são da primeira onda);
- `variante`: `extremo` no resultado; `fim` no campeonato (com `lugar=1|3|12`); `aviso` e `um-dia` no desafio;
- `estado` (bateria, resultado de bateria e HUD de bateria): `inicio`, `atras`, `frente`, `zona`, `empate`, `empate-fora`, `duas`, `sem-virada`, `ultima`, `ultima-frente`, `venceu`, `eliminado`, `avancou`; `legado` manda o `HeatView` antigo, sem os campos novos;
- `momento` (HUD): `manobra`, `tubo`, `aereo`, `queda`, `bateria`, `canhoto`, `tudo`, `tudo-bateria`, `tudo-canhoto`, `tudo-ar`, `tudo-fim`, `queda-longa`, `ultima-secao`, `abertura`;
- `fim=tempo` (onda que vai até o teto de 30 s), `abertura=1` (plano de abertura de 2,4 s), `modo=bateria|campeonato` (com `tela=pausa`), `fontes=jogo` (as fontes tardias chegam como no jogo, e não de uma vez).

## Resultado dos testes

Última execução completa. Cinco tamanhos em todas as telas (390×844, 844×390, 667×375, 320×568, 1024×768, densidade 2) e 568×320 em praias, bateria, fim de temporada, desafio com aviso, pausa, resultado de bateria e todos os quadros do HUD; o fluxo roda nos seis.

| Medida | Resultado |
| --- | --- |
| Capturas | 458 |
| Verificações | 3.645, com 0 falhas (651 s) |
| HUD, 600 quadros iguais | 0 mutações no DOM |
| HUD, 600 quadros com o mesmo texto | 0 mutações |
| HUD, custo médio de `update` | 0,0047 ms |
| HUD com aviso, manobra, medidores, combo e placar juntos | 54 capturas, nenhuma peça por cima de outra |
| Fluxo completo | 26 ações em cada um dos seis tamanhos |
| Resultado aceita toque | 664 a 699 ms depois de aparecer (toque real) |
| Tela armando (eventos fabricados, relógio da página) | 661 a 665 ms depois de aparecer |
| Recomeço depois do toque em MAIS UMA ONDA | 33 a 134 ms |
| Dedo que desceu antes de a tela armar | o clique do navegador chega ao botão, nenhum vira ação |
| Fotos pedidas | 191 servidas com a vista do line-up da praia; 48 respostas 404 provocadas de propósito (casos `falha` e `sem2x`); 0 de arquivo real |
| Recorte das fotos | no quadro mais apertado aparecem os 68% de cima da foto |

As verificações de cada captura: texto cortado ou vazando, controle menor que 48 px, botão principal menor que 64 px, controle fora da tela ou coberto, rolagem horizontal, botão da faixa de ações por cima de área que rola, zona do polegar livre no HUD, peça por cima de peça no HUD e no resultado, pedidos e recorte das fotos. Mais as regras do contrato: nenhum listener em `document`, `window` ou `body`, tela escondida com `display: none` e `inert`, toque atravessando o `#ui` escondido, nenhuma requisição para fora, nenhum erro no console.

Testes que entraram na rodada de fechamento: os 14 estados da bateria na tela, no resultado e no HUD (quem está atrás nunca lê "na frente"; última onda e bateria encerrada com rótulo próprio); as notas da pausa em sessão livre, bateria e campeonato; o fim de temporada em 1º, 3º e 12º, com toque em "Próxima temporada"; o plano de abertura; a onda simulada que acaba por tempo; as fontes tardias com a rede segurada pelo teste; a dica em telefone de pé (curta ao lado da velocidade, comprida em três linhas na largura toda); o placar da bateria e do campeonato linha por linha (posição, nome, duas melhores e total sem encostar um no outro).

Suítes do QA contra o build desta frente (porta 5197), com o código das outras frentes como estava na árvore de trabalho na hora; repetidas depois do último ajuste da dica:

| Suíte | Resultado |
| --- | --- |
| `qa-modos.cjs` (QA-01, QA-11, QA-12) | 155 de 155 |
| `qa-aparelhos.cjs` (QA-24) | 482 de 482, 0 problemas de leiaute |
| `qa-textos.cjs` (QA-48, QA-49) | 12 de 12 |
| `qa-quedas.cjs` (QA-29) | 37 de 37 |

O custo do HUD foi medido no Chromium de mesa, não num telefone.

## Rodada de fechamento: QA, bateria, fim de temporada e carga

**1. Fim de temporada (QA-01).** A tela `campeonato` com `champ.done` deixou de ser um beco. Ela mostra a colocação final em número grande ("1º", "3º", "12º") com a frase do caso (título, pódio, posição final), o que a temporada rendeu (pontos no ranking, melhor etapa com o nome dela, e o melhor entre etapas vencidas, pódios ou etapas disputadas; nunca um "0" de consolo), a classificação final e a lista de etapas. O botão principal é "Próxima temporada", com "Temporada 2: Ubatuba Pro" embaixo, e emite `disputar`, a ação que o app já tinha. "Voltar" continua no topo. No início, o atalho do campeonato diz "Nova temporada" quando a anterior acabou. Se o app mandar `champ.xpEarned`, o XP da temporada entra na lista do que ela rendeu.
Capturas: `ui-campeonato-fim-*.png`, `ui-campeonato-fim-titulo-*.png`, `ui-campeonato-fim-12-*.png`.

**2. 568 × 320 (QA-24).** O iPhone SE de 1ª geração deitado virou o sexto tamanho da suíte.

- Bateria antes da onda: a chamada, as ondas do jogador e o placar cabem sem rolar (o conteúdo tinha 248 px numa área de 178). A frase da regra ("Valem as duas melhores.") some nessa altura; as cinco ondas ficam numa linha.
- Praias: a ficha cabe inteira (capa, lado, tamanho, fundo, recorde e os seis medidores). O SURFAR perde a seta, que caía por cima de "Arpoador, mar médio"; "Condições" fica só com a palavra; as quatro ajudas da prancha vão em duas linhas de duas; o rótulo dos medidores não corta mais o acento.
- Pausa e fim de temporada também foram ajustados para essa tela.
- HUD: placar, pontos da manobra e medidores um ponto menores abaixo de 340 px de altura. Com isso os quadros do HUD passam em 568 × 320 pelas mesmas regras dos outros tamanhos (nada na faixa do surfista, nada nos cantos da metade de baixo). Na rodada anterior isso estava em "limites conhecidos".

A primeira execução com o tamanho novo deu 15 falhas: 10 em praias (as três acima), 4 no HUD de bateria e 1 em 390 × 844, onde o bloco "Duas somando 19,87" passava 5 px por cima do aviso. Todas corrigidas.

**3. Bateria: atrás, na frente, empatado, última onda (QA-11, QA-12, QA-29).** A interface lê a situação num lugar só (`heatRead` em `src/ui/formato.js`) e desenha igual na tela da bateria, no resultado e no HUD.

| Situação | Cor | Rótulo |
| --- | --- | --- |
| Placar zerado | espuma | "Placar zerado" |
| Em 1º | água | "Na frente" |
| Na zona de classificação, sem ser 1º | água | "Classificando" |
| Empate | espuma | "Empate" (com quem, e quem leva no desempate) |
| Atrás, uma onda resolve | sol | "Atrás", com a nota que falta |
| Atrás, precisa de duas | coral | "Atrás", com a soma que falta |
| Sem virada | coral | "Sem virada" |
| Encerrada | água ou coral | "Vitória", "Classificado", "Eliminado" |

- Quem precisa de nota nunca lê "na frente": com os campos novos do app (`ahead`, `canTurn`, `needSum`) a leitura é direta; com o `HeatView` antigo, a interface deduz de `need` e da posição.
- Última onda: selo "Última onda" na tela e no resultado, contorno coral no bloco do HUD, e a pausa diz "última onda".
- Resultado da última onda: a linha da bateria diz que ela acabou e o botão principal vira "Ver o placar final". Em celular deitado essa linha abre a segunda coluna, à vista sem rolar.
- Pausa: o botão é "Reiniciar (gasta a onda)" e a nota explica o custo, com os textos do app (`restartLabel`, `restartNote`, `quitNote`). Se o app não mandar a nota numa bateria, a interface põe uma padrão.

**4. Textos (QA-48, QA-49, QA-52).** Multiplicador com vírgula ("×2,5"), singular e plural por uma função só (`quanto` em `formato.js`: "1 manobra", "1 dia seguido", "Falta 1 onda"). QA-52: "Inverter vertical" fica desligado e explicado ("Não vale no esquema Um toque.") nesse esquema. O desafio mostra `day.note` quando o app manda (data do aparelho antes do último desafio). Os rótulos para leitor de tela foram relidos: números no padrão pt-BR e plural certo.

**5. Onda que acaba por tempo.** O aviso "Última seção" tem desenho próprio: claro, com cronômetro e uma barra que esvazia nos segundos que restam (`in` do evento; 2,5 s se não vier). Fica até a onda acabar ou o surfista cair. No resultado, o cabeçalho da onda completa leva `data-fim="completa"` e um sinal de acerto; a frase é a do app.

**6. Plano de abertura.** Enquanto `#ui[data-abertura="1"]`, o HUD mostra só o botão de pausa (a 60% e tocável); placar, combo, aviso, nome da manobra, medidores e dica ficam invisíveis e entram em 0,32 s quando o atributo sai. Quem liga é o próprio HUD, a partir de `ui.hud.show({ intro })` e de `HudFrame.intro` (segundos que restam), que o app já manda. O app também pode pôr o atributo direto.

**7. Dica da primeira onda em telefone de pé.** O cartão ficava de 115 a 201 px em 390 × 844 (24% da altura), em cima da faixa do horizonte onde mora o marco da praia. Decisão: continua no alto, mas vira legenda e troca de lugar com o aviso.

- Por que não embaixo: o terço de baixo é dos polegares, e a primeira onda ensina justamente a arrastar o polegar; o texto ficaria embaixo do dedo. O meio é do surfista e da linha que ele vai percorrer.
- Legenda: só o texto (o título continua para leitor de tela; a seta saiu porque em retrato a face aparece inclinada e a seta apontava errado), o progresso como um fio na borda de baixo, vidro a 72% como os painéis.
- Lugar: ao lado da velocidade, logo abaixo da pausa, onde ficava o aviso. A dica é a peça que fica; o aviso, que passa, desce para depois dela e ganha a largura toda.
- Resultado em 390 × 844: a dica de duas linhas vai de 66 a 123 px (15% da altura); a mais comprida, de três linhas, até 141. Nome da manobra e medidores sobem 12 px. Em 375 × 667 ela acaba em 131 px (antes 184).
- Durante o plano de abertura a dica fica invisível, como o resto do HUD.
- Dica comprida: as lições do treino têm dicas de 81 a 116 letras (a maior é a do floater no esquema Borda). Ao lado da velocidade elas dariam de quatro a seis linhas e empurrariam os medidores para cima do surfista. Com mais de 76 letras a interface marca `#ui[data-dica-longa="1"]` e a dica fica na largura toda, abaixo do aviso, em três linhas: 115 a 190 px em 390 × 844 (o cartão antigo, com dica de 72 letras, ia até 201). Essa ainda passa pela faixa do horizonte; não achei lugar melhor para tanto texto.
- Limites: com entalhe tudo desce a altura dele (47 px num iPhone 14: a dica de duas linhas acaba em 170 px, 20% da altura). Em 320 px de largura a dica ao lado do placar daria três linhas e empurraria a pilha para cima do surfista; ali ela fica no lugar de sempre, só mais baixa (108 a 159 px; antes até 167). Em competição e bateria nada muda de lugar, porque o jogo não manda dica nessas regras.
- Deitado, a dica já era legenda embaixo, no meio. Em 568 × 320 ela perdeu o ícone e o título, como em pé: com eles, a dica de 116 letras passava de 160 px de altura e cobria o surfista; agora tem 84.

A bancada e a suíte usavam uma dica de 72 letras como "a mais comprida". Troquei pela de 116, que é a maior que o app manda hoje. Isso deu 9 falhas (medidores 3 px dentro da faixa do surfista em 390 × 844 com entalhe e em 320 × 568; dica sobre o surfista em 568 × 320), corrigidas com as duas regras acima.

Capturas: `ui-hud-dica-primeira-*.png`, `ui-hud-dica-curta-*.png`, `ui-hud-tudo-dica-*.png`.

**8. Carga: fontes fora do caminho crítico.** O HTML pré-carrega só a itálica dos títulos, que é a única declarada no CSS (`font-display: block`). As outras duas (texto, depois títulos de pé) são buscadas por `src/ui/fontes.js` dois quadros depois de a interface existir, uma de cada vez.

Elas só entram em `document.fonts` quando nada pula na tela: sem tela aberta, nas duas telas de entrada (carregando e abertura), ou na troca de tela seguinte. Com HUD, pausa ou outra tela aberta, esperam. Nas telas de entrada o texto corrido espera a fonte dele (até 2,4 s) e surge em 0,3 s já no desenho final. Aviso que nasceu antes das fontes fica na fonte do sistema até sumir. Fonte que falhou é pedida de novo na troca de tela, até três vezes.

4G lento emulado, brotli, carga a frio, menor de três, tempos de parede desta máquina (`perf-carga.cjs --so precarga --rep 3`, em cópias fora do repositório, uma medição logo depois da outra):

| | Marca visível | `game.js` chegou | Abertura interativa | Modelos prontos | Bytes |
| --- | --- | --- | --- | --- | --- |
| Antes (3 fontes pré-carregadas) | 1.575 ms | 3.448 ms | 4.615 ms | 7.536 ms | 917.451 |
| Depois (só a dos títulos) | 1.513 ms | 3.048 ms | 4.248 ms | 7.329 ms | 925.112 |
| Diferença | -62 ms | -400 ms | -367 ms | -207 ms | +7.661 |

- Numa segunda dupla, com a máquina ocupada por outras suítes, o `game.js` chegou 432 ms antes (3.577 para 3.145), mas a abertura interativa ficou em 6,1 a 6,2 s nas duas versões: ali quem mandou foi a CPU, não a rede. O ganho firme é o da chegada do `game.js`, perto de 0,4 s.
- O preço: em 4G lento a última das três fontes chega aos 7,1 s, contra 2,1 s antes. Nesse intervalo, tela que abrir usa a fonte do sistema no que ainda não chegou, até a troca de tela seguinte.
- O relatório de desempenho media 0,84 s para as três fontes. Ficou cerca de metade: a fonte que continua pré-carregada custa de 0,3 a 0,4 s (sem pré-carga nenhuma, o `game.js` chega em 2,8 s). Tirar essa também é possível, ao preço de os títulos da primeira tela aparecerem atrasados; não fiz, porque o pedido era manter a do título.
- Os 7,7 kB a mais são CSS e código desta rodada. A medição é do build anterior ao ajuste da dica comprida, que somou perto de 1 kB antes da compressão; não medi de novo.

**9. O que a interface espera do app.** Tudo opcional: sem o campo, vale a dedução indicada. Pelo que li em `src/app/` (sem editar), o app já manda todos.

| Onde | Campo | Tipo e exemplo | Sem ele |
| --- | --- | --- | --- |
| `HeatView` | `ahead` | booleano: está na zona de classificação | deduz de `need` e da posição |
| `HeatView` | `canTurn` | booleano: uma ou duas ondas ainda viram | `need <= 10` |
| `HeatView` | `needSum` | número ou nulo, `11.08`: soma que duas ondas precisam dar | "Sem virada" |
| `HeatView` | `missing` | inteiro: ondas que faltam para completar duas | 0 |
| `HeatView` | `statusText`, `wavesText` | frases prontas: "Precisa de 6,98 para virar.", "Faltam 3 ondas." | a interface monta |
| `HudFrame` | `heatLabel`, `heatValue` | "Precisa de" e "6,58"; "Duas somando" e "19,87" | `need` e `placing` |
| `HudFrame` | `heatTone` | `'agua'`, `'sol'`, `'coral'` ou `'espuma'` | a cor sai do rótulo |
| `HudFrame` | `intro` | segundos que restam do plano de abertura, `2.4` | HUD inteiro desde o início |
| `ui.hud.show` | `intro` | booleano ou segundos | idem |
| evento `aviso` | `kind`, `in` | `'ultima'` e `2.5` | texto igual a "Última seção", 2,5 s |
| evento `fim` | `text`, `reason` ou `code` | frase pronta; `'time'` | sem o tom de acerto |
| pausa | `costsWave`, `restartLabel`, `restartNote`, `quitNote`, `wavesLeft` | booleano, textos, inteiro | nota padrão em bateria |
| resultado | `wave.endCode` | `'time'`, `'wipeout'` | cabeçalho comum |
| campeonato | `champ.xpEarned` | inteiro | a linha de XP não aparece |
| desafio | `day.note` | texto ou nulo | sem aviso |

Atributos e API novos da interface: `#ui[data-abertura="1"]` (plano de abertura), `#ui[data-dica-longa="1"]` (dica com mais de 76 letras), `#ui[data-fontes="1"]` (fontes tardias valendo; `"falha"` se não vieram) e `ui.fonts = { ready, now() }` (`now()` busca e aplica já; é o que a bancada usa). Nenhum deles está em `docs/UI-CONTRATO.md`, que não é desta frente.

## Rodada de acabamento: três defeitos com dados reais

**1. Faixa de estatísticas do resultado.** "11.575 ×2,5" invadia a célula vizinha em 667×375. Agora cada célula tem a largura do próprio conteúdo, o número encolhe conforme a largura da faixa (28, 26 e 24 px) e, abaixo de 280 px de faixa, as quatro viram duas linhas de duas. O multiplicador sai com vírgula ("×2,5"). "99.999 ×9,9" cabe numa linha nos cinco tamanhos do teste: 26 px em 667×375, 24 px em 320×568, 28 px nos outros. Fora deles, medi uma linha em 360×640 e 932×430 e duas linhas de duas em 568×320.
O caso extremo está na bancada (`tela=resultado&variante=extremo`) e no teste (`resultado-extremo`, `resultado-extremo-competitivo`), que confere par a par se algum número ou rótulo encosta em outro.
Capturas: `docs/capturas/ui-resultado-extremo-*.png`.

**2. HUD em pé: aviso por cima da dica.** Em retrato o topo virou uma pilha em que cada peça começa onde a anterior termina: placar; aviso, à direita, com até duas linhas e largura limitada pelo placar; dica; nome da manobra com os pontos; medidores de tubo, ar e equilíbrio. A interface mede a altura da dica e a publica em `--dica-h`; o resto desce essa medida. O nome da manobra fica em uma linha e encolhe pelo número de letras. (Na rodada de fechamento, em telefone de pé com regras de arcade, a dica passou para antes do aviso: item 7 acima.)
Em 667×375 o nome fica no centro, entre o placar e o combo; o aviso fica à direita, abaixo do combo, e os medidores abaixo do aviso.
O teste liga tudo ao mesmo tempo com os textos mais longos que o jogo manda hoje (aviso de 38 letras, dica de 72, "Tubo profundo", causa de queda de 27; na rodada de fechamento a dica passou a ser a de 116 letras) e confere par a par: `hud-tudo`, `hud-tudo-dica`, `hud-tudo-competitivo`, `hud-tudo-bateria`, `hud-tudo-canhoto`, `hud-tudo-ar`, `hud-queda-longa`, com e sem entalhe.
Capturas: `docs/capturas/ui-hud-tudo-*.png`, `ui-hud-queda-longa-*.png`.

**3. Fotos das praias.**
- Praia sem `thumb` não cria `<img>` e não pede nada. O teste zera a lista de pedidos antes de cada captura e exige zero pedidos de foto nas que não usam fotos.
- Praia com `thumb` pede `<id>.jpg`; as faixas largas oferecem também `<id>@2x.jpg` para tela de densidade 2. Como o app só manda `thumb` quando os dois arquivos existem, nenhum dos dois endereços dá 404. O teste exige zero respostas 404 nas capturas com `fotos=1` e `fotos=parte`. O recuo para quando a `@2x` falta continua no código, só como defesa.
- O recorte parte sempre do topo da foto e nunca mostra menos que os 68% de cima. Cartão de pé (retrato) mostra a altura inteira e os 45% do meio da largura. Nas tiras do celular deitado e na faixa da ficha, a foto ocupa a ponta direita na proporção 2,6:1 e se desfaz para a esquerda, onde fica o nome.
- O teste serve `docs/capturas/cenario-<id>-lineup.png` cortada pelo centro para 16:9 e confere, em cada quadro, que a janela começa no topo e desce até pelo menos 62% da altura.

Dois avisos sobre o recorte:

- Nas capturas do line-up o marco não está no terço de cima. Olhei 8 das 14: o marco fica entre 25% e 60% da altura, com o horizonte entre 56% e 62%. Por isso o recorte guarda do topo até 68%, e não só o terço. Para mudar: `--foto-y` e `--foto-prop` em `.postal__arte`.
- Nos cartões de pé o corte lateral é pelo centro. Marco muito encostado na lateral da foto aparece pela metade: é o caso dos prédios do Arpoador em `ui-praias-fotos-iphone-retrato.png`.

Capturas: `docs/capturas/ui-praias-fotos-*.png`, `ui-praias-fotos-parte-*.png`, `ui-praias-fundo-*.png`, `ui-inicio-fotos-*.png`.

**Extra: a dica não é mais menu.** `#ui[data-sobre]` agora só vale `pausa`, `contagem`, `replay` ou vazio. A dica do treinador marca `#ui[data-dica="1"]` e publica `--dica-h`. O teste de fluxo da direção já aceita os dois casos e não foi rodado por mim.

## Os três pontos da rodada anterior

**1. Resultado armava cedo.** Tela que aparece sozinha por cima do jogo arma em 650 ms (`ARM_GAME_MS`), e só vale o gesto que começa depois de armada. Vale para resultado, fim de bateria e lição concluída. Enquanto não arma, os botões ficam a 50% de opacidade.
Capturas a 200 ms da chegada: `docs/capturas/ui-resultado-chegando-iphone-paisagem.png`, `…-iphone-se-paisagem.png`, `…-iphone-retrato.png`.

**2. Praias em 844×390.** Em celular deitado a região inteira vira uma coluna de tiras (rola só na vertical, sem cartão pela metade), o cartão selecionado fica inteiro, a ficha mostra nome, lema, lado, tamanho, os seis medidores e o recorde sem rolar, e o SURFAR mora numa faixa própria, fora de qualquer área que rola. O texto longo do pico e as condições ficam abaixo da ficha; um atalho "Condições" ao lado do SURFAR leva até elas.
Capturas: `docs/capturas/ui-praias-iphone-paisagem.png`, `ui-praias-iphone-se-paisagem.png`, `ui-praias-iphone-retrato.png`, com entalhe em `ui-praias-entalhe-*.png`. Na página real, da rodada anterior: `ui-jogo-praias-iphone-paisagem.png`, `ui-jogo-praias-iphone-se-paisagem.png`, `ui-jogo-praias-iphone-retrato.png`.

**3. Fotos e fundo vivo.** Cartões, ficha e as faixas de campeonato e desafio usam `beach.thumb`; o postal ilustrado fica por baixo enquanto a foto carrega e continua lá se ela faltar. O véu da tela de praias é leve e os painéis são vidro escuro a 72%, para a câmera do line-up aparecer atrás. O recorte mudou nesta rodada (acima).

## O que não foi verificado

- Safari, iOS, navegadores embutidos e aparelho físico. Não há WebKit neste ambiente.
- Áreas seguras de verdade: o entalhe é simulado trocando as variáveis `--st`, `--sr`, `--sb`, `--sl`.
- `100dvh` com as barras do Safari aparecendo e sumindo.
- Se o iOS gera clique depois de um toque longo. A trava do gesto só foi exercitada no Chromium.
- As fontes tardias no Safari: a API `FontFace` e a ordem de aplicação só rodaram no Chromium, e a carga foi medida com rede emulada, não em 4G de verdade.
- O plano de abertura, o aviso de última seção e a dica da primeira onda dentro do jogo real. Vi na bancada, com os mesmos campos que o app manda. As suítes do QA rodaram na página real e passaram, mas não olham essas peças. A posição da dica contra o marco de cada praia saiu das capturas do cenário (`cenario-r3-*-retrato-depois.jpg`), não de uma onda jogada.
- As fotos de verdade. `public/assets/praias/` continua vazio; o recorte foi visto só com as capturas do line-up.
- Leitor de tela (VoiceOver). Os rótulos foram relidos no código, não ouvidos.
- Contraste sobre o mar ao vivo: calculei os pares da paleta em fundo sólido e olhei um quadro claro do motor; não medi quadro a quadro. A dica em vidro a 72% dá 6,6:1 sobre branco puro, pela conta.

## Decisões que merecem um olhar

- **Viewport.** A meta tem `minimum-scale=1` além do texto exato do pedido, por causa da regra de iOS em `docs/relatorios/controles.md`, seção 6.
- **Listeners da trava de gesto.** Para saber quando um gesto começou, os dois contêineres da própria interface escutam `pointerdown`, `touchstart`, `keydown` e `click` em captura. Só anotam a hora; não bloqueiam nada e não ficam em `document`, `window` nem `body`.
- **"Apareceu sozinha" é deduzido.** A interface trata como tal a tela que abre sem outra na frente, sem pausa nem replay, e fora do tratamento de uma ação dela. Se o app abrir uma tela mais de 150 ms depois da ação que a pediu, ela leva os 650 ms também.
- **Foto que não cobre o quadro.** Nas tiras e na faixa da ficha a foto ocupa só a ponta direita. Foi o jeito de mostrar o marco inteiro em quadros tão largos: as tiras têm de 4,4:1 a 4,8:1 e a faixa da ficha chega a 6,6:1 em 844×390. Cobrindo o quadro todo, apareceriam só 37% a 40% da altura da foto nas tiras e 27% na faixa.
- **Ganho do combo anterior, em retrato estreito.** O "+pontos" do combo que acabou de entrar no placar fica 1,5 s ao lado dos pontos. Em celular de pé ele some se outro combo abrir nesse meio-tempo, porque os dois não cabem na linha. Nas regras de competição ele continua, em outra linha.
- **Fontes que esperam a troca de tela.** Quem chega ao início antes de as fontes tardias baixarem vê o texto corrido na fonte do sistema até trocar de tela. Preferi isso a ver o texto requebrar com a tela aberta.
- **Dica sem título e sem seta em telefone de pé.** O título ("Primeira onda") fica só para leitor de tela e a seta sai. Se a direção quiser a seta de volta, ela custa uma linha a mais de texto.
- **Dois lugares para a dica em telefone de pé.** A curta fica ao lado da velocidade; a comprida, na largura toda, abaixo do aviso. Quem decide é o número de letras, não a lição.
- **A última fonte pré-carregada.** Tirar a pré-carga da fonte dos títulos renderia mais 0,3 a 0,4 s em 4G lento (item 8 da rodada de fechamento).

## Limites conhecidos do HUD

Além dos tamanhos da suíte, conferi o HUD com tudo ligado em mais nove (375×667, 360×640, 412×915, 430×932, 740×360, 932×430, 960×540, 820×1180, 1366×1024) numa rodada anterior, com um roteiro à parte que não fica no repositório. Em nenhum deles uma peça cobria outra. Não repeti esse roteiro depois das mudanças da rodada de fechamento; nela medi a dica em 375×667, 360×640 e 430×932, além dos tamanhos da suíte.

- **568×320.** Entrou na suíte e passa pelas mesmas regras, com placar, pontos da manobra e medidores menores. O nome da manobra pode encolher até 19 px.
- **Paisagem com 480 a 600 px de altura** (960×540, por exemplo; nenhum iPhone ou iPad): nenhuma peça cobre outra, mas a linha dos medidores entra na faixa do surfista.
- **Dica mais longa que a de hoje.** A maior dica do jogo tem 116 letras e ocupa três linhas na largura toda de um telefone de pé (quatro em 568 × 320). Cada linha a mais empurra o nome da manobra e os medidores para baixo, na direção do surfista; em 320 × 568 sobram 2 px.
- **Dica entre 74 e 80 letras.** O corte entre dica curta e comprida está em 76 letras, no vão entre as dicas de hoje (até 73, ou de 81 em diante). Uma dica nova perto do corte pode dar quatro linhas ao lado da velocidade em 360 px de largura.
- **Nome de manobra.** O tamanho da letra sai do número de letras, calibrado com os nomes de hoje (até 13 letras). Um nome novo, longo e só com letras largas pode passar da largura.
- A dica só aparece com regras de arcade; não testei dica junto com o placar de competição.

## Sugestões para o contrato

1. Um sinal explícito em `ui.show` de que a tela chegou sozinha, no lugar da dedução acima.
2. `thumb2x` em `BeachView`, para a interface não montar o nome do arquivo. A interface já usa o campo se ele vier.
3. Documentar que `ui.show` pode acontecer com a pausa ou o HUD na frente (o app já faz isso em ajustes).
4. Documentar `carregando { error }`, que a tela já mostra.
5. Mandar o perfil depois da onda (ou os limites de XP) em `resultado`, para a barra animar com números do app.
6. Uma ação `continuar` para a bateria terminada, hoje coberta por `sair`.
7. Texto pronto para o que falta em surfista bloqueado, como já existe para prancha.
8. Um indicador explícito de risco para o medidor de equilíbrio.
9. Dizer à interface de que lado o surfista está, ou manter a cabeça dele abaixo de 22% da altura em celular deitado, onde o nome da manobra aparece.
10. Documentar `#ui[data-dica]` e `--dica-h`, e que `data-sobre` não inclui a dica.
11. Documentar os campos, atributos e a API do item 9 da rodada de fechamento (`HeatView`, `HudFrame`, eventos `aviso` e `fim`, dados da pausa, `wave.endCode`, `champ.xpEarned`, `day.note`, `#ui[data-abertura]`, `#ui[data-dica-longa]`, `#ui[data-fontes]`, `ui.fonts`).
12. Um limite de letras para a dica do treinador (hoje a maior tem 116), para a interface ter contra o que testar.

## Pendências conhecidas

- Fotos reais das praias: conferir o recorte quando forem entregues, em especial o corte lateral nos cartões de pé.
- Navegação por Esc e setas não existe. Os botões respondem a teclado e têm foco visível.
- O HUD não anuncia nada para leitor de tela.
- Subconjunto das fontes: cada arquivo tem 40 kB com o alfabeto inteiro. Cortar para o que o jogo usa encurtaria a carga, mas não há ferramenta de fontes neste ambiente.
- `dist-ui/` é saída de build do teste; apaguei ao terminar.
- Não fiz commit.
