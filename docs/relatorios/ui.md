# Interface e marca: relatório

A interface do contrato está completa e a suíte dela passa sem falhas no Chromium. Nada foi visto em Safari, iOS ou aparelho físico: tudo o que este relatório afirma vem de emulação no Chromium headless.

## O que foi construído

- **Interface** (`src/ui/`): `createUI` como no contrato, com as 12 telas (carregando, abertura, início, praias, quiver, ajustes, treino, resultado, bateria, campeonato, desafio, recordes), as 4 sobreposições (pausa, contagem, dica, replay), o HUD e os avisos. DOM puro, sem dependência nova.
- **Marca** (`docs/marca/`): logo horizontal e empilhado, símbolo, versões para fundo claro e escuro, ícones de tela inicial e favicon, tudo gerado de `src/ui/brand.js`.
- **Página do jogo** (`public/index.html`, `public/css/mare-alta.css`, `public/manifest.webmanifest`, fontes e ícones embutidos).
- **Bancada** (`dev/ui.html`, `dev/ui.entry.js`) com dados de exemplo para todas as telas e estados.
- **Teste** (`tests/e2e/ui-telas.cjs`): captura cada tela em cinco tamanhos e confere o leiaute sozinho.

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
node tests/e2e/ui-telas.cjs            # tudo; --so=telas, --so=fluxo, --tela=praias, --vp=iphone-se
node tests/e2e/ui-telas.cjs --so=fluxo --freio=3   # fluxo com a CPU 3× mais lenta
```

Parâmetros da bancada: `tela`, `regras`, `variante` (inclui `extremo` no resultado), `momento` (inclui `tudo`, `tudo-bateria`, `tudo-canhoto`, `tudo-ar`, `queda-longa` no HUD), `dica=1`, `praia`, `hora`, `fotos=1|parte|falha|sem2x`, `parado=1`.

## Resultado dos testes

Última execução completa, cinco tamanhos (390×844, 844×390, 667×375, 320×568, 1024×768, densidade 2):

| Medida | Resultado |
| --- | --- |
| Capturas | 295 |
| Verificações | 2124, com 0 falhas (451,7 s) |
| HUD, 600 quadros iguais | 0 mutações no DOM |
| HUD, 600 quadros com o mesmo texto | 0 mutações |
| HUD, custo médio de `update` | 0,0038 ms |
| HUD com aviso, manobra, medidores, combo e placar juntos | 39 capturas, nenhuma peça por cima de outra |
| Fluxo completo | 26 ações em cada tamanho |
| Tela armando (eventos fabricados, relógio da página) | 662 a 670 ms depois de aparecer |
| Recomeço depois do toque em MAIS UMA ONDA | 39 a 228 ms |
| Dedo que desceu antes de a tela armar | o clique do navegador chega ao botão, nenhum vira ação |
| Fotos pedidas | 164 servidas com a vista do line-up da praia; 40 respostas 404 provocadas de propósito (casos `falha` e `sem2x`); 0 de arquivo real |
| Recorte das fotos | no quadro mais apertado aparecem os 68% de cima da foto |

As verificações de cada captura: texto cortado ou vazando, controle menor que 48 px, botão principal menor que 64 px, controle fora da tela ou coberto, rolagem horizontal, botão da faixa de ações por cima de área que rola, zona do polegar livre no HUD, peça por cima de peça no HUD e no resultado, pedidos e recorte das fotos. Mais as regras do contrato: nenhum listener em `document`, `window` ou `body`, tela escondida com `display: none` e `inert`, toque atravessando o `#ui` escondido, nenhuma requisição para fora, nenhum erro no console.

O custo do HUD foi medido no Chromium de mesa, não num telefone.

**Uma execução completa desta rodada quebrou antes desta.** O teste de fluxo dava um toque "cedo demais" no resultado cerca de 300 ms depois do fim da onda. Com a máquina carregada, o navegador entregou esse toque depois dos 650 ms; o toque valeu, como tem de valer, e o teste parou procurando um botão que já tinha saído. A interface não mudou por causa disso; o teste mudou:

- a hora de cada toque é lida no relógio da página; toque entregue depois de 600 ms não prova nada e o cenário se repete numa onda nova (até quatro vezes);
- se nem assim o toque chegar a tempo, sai uma falha que diz isso, não um resultado inventado;
- um passo interrompido vira falha com o nome do passo, e o resumo com as outras falhas sai do mesmo jeito;
- `--freio=N` deixa a CPU N vezes mais lenta no fluxo. Em 390×844, com 1, 3 e 5, o fluxo passou (com 3, uma repetição).

## Rodada de acabamento: três defeitos com dados reais

**1. Faixa de estatísticas do resultado.** "11.575 ×2,5" invadia a célula vizinha em 667×375. Agora cada célula tem a largura do próprio conteúdo, o número encolhe conforme a largura da faixa (28, 26 e 24 px) e, abaixo de 280 px de faixa, as quatro viram duas linhas de duas. O multiplicador sai com vírgula ("×2,5"). "99.999 ×9,9" cabe numa linha nos cinco tamanhos do teste: 26 px em 667×375, 24 px em 320×568, 28 px nos outros. Fora deles, medi uma linha em 360×640 e 932×430 e duas linhas de duas em 568×320.
O caso extremo está na bancada (`tela=resultado&variante=extremo`) e no teste (`resultado-extremo`, `resultado-extremo-competitivo`), que confere par a par se algum número ou rótulo encosta em outro.
Capturas: `docs/capturas/ui-resultado-extremo-*.png`.

**2. HUD em pé: aviso por cima da dica.** Em retrato o topo virou uma pilha em que cada peça começa onde a anterior termina: placar; aviso, à direita, com até duas linhas e largura limitada pelo placar; dica; nome da manobra com os pontos; medidores de tubo, ar e equilíbrio. A interface mede a altura da dica e a publica em `--dica-h`; o resto desce essa medida. O nome da manobra fica em uma linha e encolhe pelo número de letras.
Em 667×375 o nome fica no centro, entre o placar e o combo; o aviso fica à direita, abaixo do combo, e os medidores abaixo do aviso.
O teste liga tudo ao mesmo tempo com os textos mais longos que o jogo manda hoje (aviso de 38 letras, dica de 72, "Tubo profundo", causa de queda de 27) e confere par a par: `hud-tudo`, `hud-tudo-dica`, `hud-tudo-competitivo`, `hud-tudo-bateria`, `hud-tudo-canhoto`, `hud-tudo-ar`, `hud-queda-longa`, com e sem entalhe.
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
- O HUD e o resultado dentro do jogo real, com dados ao vivo. Nesta rodada só rodei a bancada e a suíte da interface; não abri a página da direção nem rodei `tests/e2e/jogo-fluxo.cjs`.
- As fotos de verdade. `public/assets/praias/` continua vazio; o recorte foi visto só com as capturas do line-up.
- Leitor de tela (VoiceOver).
- Contraste sobre o mar ao vivo: calculei os pares da paleta em fundo sólido e olhei um quadro claro do motor; não medi quadro a quadro.

## Decisões que merecem um olhar

- **Viewport.** A meta tem `minimum-scale=1` além do texto exato do pedido, por causa da regra de iOS em `docs/relatorios/controles.md`, seção 6.
- **Listeners da trava de gesto.** Para saber quando um gesto começou, os dois contêineres da própria interface escutam `pointerdown`, `touchstart`, `keydown` e `click` em captura. Só anotam a hora; não bloqueiam nada e não ficam em `document`, `window` nem `body`.
- **"Apareceu sozinha" é deduzido.** A interface trata como tal a tela que abre sem outra na frente, sem pausa nem replay, e fora do tratamento de uma ação dela. Se o app abrir uma tela mais de 150 ms depois da ação que a pediu, ela leva os 650 ms também.
- **Foto que não cobre o quadro.** Nas tiras e na faixa da ficha a foto ocupa só a ponta direita. Foi o jeito de mostrar o marco inteiro em quadros tão largos: as tiras têm de 4,4:1 a 4,8:1 e a faixa da ficha chega a 6,6:1 em 844×390. Cobrindo o quadro todo, apareceriam só 37% a 40% da altura da foto nas tiras e 27% na faixa.
- **Ganho do combo anterior, em retrato estreito.** O "+pontos" do combo que acabou de entrar no placar fica 1,5 s ao lado dos pontos. Em celular de pé ele some se outro combo abrir nesse meio-tempo, porque os dois não cabem na linha. Nas regras de competição ele continua, em outra linha.

## Limites conhecidos do HUD

Além dos cinco tamanhos da suíte, conferi o HUD com tudo ligado em mais dez (375×667, 360×640, 412×915, 430×932, 568×320, 740×360, 932×430, 960×540, 820×1180, 1366×1024), com um roteiro à parte que não fica no repositório. Em nenhum deles uma peça cobre outra. Os limites abaixo vêm daí.

- **568×320** (iPhone SE de primeira geração, deitado): nenhuma peça cobre outra, mas os pontos da manobra descem 5 px para dentro da faixa reservada ao surfista, e uma causa de queda de 27 letras quebra em três linhas e desce 9 px.
- **Paisagem com 480 a 600 px de altura** (960×540, por exemplo; nenhum iPhone ou iPad): nenhuma peça cobre outra, mas a linha dos medidores entra na faixa do surfista.
- **Dica mais longa que a de hoje.** A maior dica do jogo tem 72 letras e ocupa duas linhas em retrato. Cada linha a mais empurra o nome da manobra e os medidores para baixo, na direção do surfista.
- **Nome de manobra.** O tamanho da letra sai do número de letras, calibrado com os nomes de hoje (até 13 letras). Um nome novo, longo e só com letras largas pode passar da largura.
- A dica só aparece no treino com regras de arcade; não testei dica junto com o placar de competição.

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

## Pendências conhecidas

- Fotos reais das praias: conferir o recorte quando forem entregues, em especial o corte lateral nos cartões de pé.
- Navegação por Esc e setas não existe. Os botões respondem a teclado e têm foco visível.
- O HUD não anuncia nada para leitor de tela.
- `dist-ui/` é saída de build do teste; apaguei ao terminar.
- Não fiz commit.
