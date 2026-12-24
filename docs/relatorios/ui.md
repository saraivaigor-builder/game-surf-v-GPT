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
```

Parâmetros da bancada: `tela`, `regras`, `variante`, `momento`, `praia`, `hora`, `fotos=1|parte|falha|sem2x`, `parado=1`.

## Resultado dos testes

Última execução completa, cinco tamanhos (390×844, 844×390, 667×375, 320×568, 1024×768, densidade 2):

| Medida | Resultado |
| --- | --- |
| Capturas | 246 |
| Verificações | 1486, com 0 falhas (359,8 s) |
| HUD, 600 quadros iguais | 0 mutações no DOM |
| HUD, 600 quadros com o mesmo texto | 0 mutações |
| HUD, custo médio de `update` | 0,0031 ms |
| Fluxo completo | 25 ações em cada tamanho |
| Resultado aceita toque | 666 a 683 ms depois de aparecer |
| Recomeço depois do toque em MAIS UMA ONDA | 34 a 72 ms |
| Dedo que desceu antes de a tela armar | o clique do navegador chega ao botão, nenhum vira ação |

As verificações de cada captura: texto cortado ou vazando, controle menor que 48 px, botão principal menor que 64 px, controle fora da tela ou coberto, rolagem horizontal, botão da faixa de ações por cima de área que rola, zona do polegar livre no HUD. Mais as regras do contrato: nenhum listener em `document`, `window` ou `body`, tela escondida com `display: none` e `inert`, toque atravessando o `#ui` escondido, nenhuma requisição para fora, nenhum erro no console.

O custo do HUD foi medido no Chromium de mesa, não num telefone.

Também abri a página real da direção (`http://localhost:5190/`) no Chromium e fui de abertura a início e a praias nos três tamanhos pedidos: 0 erros no console, 0 requisições para fora. Não surfei uma onda lá.

## Os três pontos da direção

**1. Resultado armava cedo.** Tela que aparece sozinha por cima do jogo agora arma em 650 ms (`ARM_GAME_MS`), e só vale o gesto que começa depois de armada. Vale para resultado, fim de bateria e lição concluída. Enquanto não arma, os botões ficam a 50% de opacidade.
Capturas a 200 ms da chegada: `docs/capturas/ui-resultado-chegando-iphone-paisagem.png`, `…-iphone-se-paisagem.png`, `…-iphone-retrato.png`.

**2. Praias em 844×390.** Em celular deitado a região inteira vira uma coluna de tiras (rola só na vertical, sem cartão pela metade), o cartão selecionado fica inteiro, a ficha mostra nome, lema, lado, tamanho, os seis medidores e o recorde sem rolar, e o SURFAR mora numa faixa própria, fora de qualquer área que rola. O texto longo do pico e as condições ficam abaixo da ficha; um atalho "Condições" ao lado do SURFAR leva até elas.
Capturas: `docs/capturas/ui-praias-iphone-paisagem.png`, `ui-praias-iphone-se-paisagem.png`, `ui-praias-iphone-retrato.png`, com entalhe em `ui-praias-entalhe-*.png`. Na página real: `ui-jogo-praias-iphone-paisagem.png`, `ui-jogo-praias-iphone-se-paisagem.png`, `ui-jogo-praias-iphone-retrato.png`.

**3. Fotos e fundo vivo.** Cartões, ficha e as faixas de campeonato e desafio usam `beach.thumb` com `object-fit: cover` centrado. O postal ilustrado fica por baixo enquanto a foto carrega e continua lá se ela faltar. Nas faixas largas a interface pede também `<id>@2x.jpg` e volta para a de 640 px se ela não existir. O véu da tela de praias ficou mais leve e os painéis são vidro escuro a 72%, para a câmera do line-up aparecer atrás.
Capturas: `docs/capturas/ui-praias-fotos-*.png` (todas as fotos), `ui-praias-fotos-parte-*.png`, `ui-praias-fotos-falha-*.png`, `ui-praias-fotos-sem2x-*.png`, `ui-praias-fundo-*.png` e `ui-praias-fundo-condicoes-*.png` (sobre um quadro claro do motor).

**As fotos dessas capturas não são as fotos finais.** `public/assets/praias/` não existia até o fim do trabalho e o app ainda não manda `thumb`. O teste serve capturas do motor (`docs/capturas/render-*.png`) no lugar delas. O recorte das fotos de verdade ainda precisa de um olhar quando chegarem.

## O que não foi verificado

- Safari, iOS, navegadores embutidos e aparelho físico. Não há WebKit neste ambiente.
- Áreas seguras de verdade: o entalhe é simulado trocando as variáveis `--st`, `--sr`, `--sb`, `--sl`.
- `100dvh` com as barras do Safari aparecendo e sumindo.
- Se o iOS gera clique depois de um toque longo. A trava do gesto só foi exercitada no Chromium.
- O resultado armando dentro do jogo real, no teste de toques aleatórios da direção.
- Leitor de tela (VoiceOver).
- Contraste sobre o mar ao vivo: calculei os pares da paleta em fundo sólido e olhei um quadro claro do motor; não medi quadro a quadro.

## Decisões que merecem um olhar

- **Viewport.** A meta tem `minimum-scale=1` além do texto exato do pedido, por causa da regra de iOS em `docs/relatorios/controles.md`, seção 6.
- **Listeners da trava de gesto.** Para saber quando um gesto começou, os dois contêineres da própria interface escutam `pointerdown`, `touchstart`, `keydown` e `click` em captura. Só anotam a hora; não bloqueiam nada e não ficam em `document`, `window` nem `body`.
- **"Apareceu sozinha" é deduzido.** A interface trata como tal a tela que abre sem outra na frente, sem pausa nem replay, e fora do tratamento de uma ação dela. Se o app abrir uma tela mais de 150 ms depois da ação que a pediu, ela leva os 650 ms também.
- **Sem `@2x`, um 404 por foto larga.** Se só a foto de 640 px for entregue, cada faixa larga tenta a `@2x` uma vez antes de desistir.

## Sugestões para o contrato

1. Um sinal explícito em `ui.show` de que a tela chegou sozinha, no lugar da dedução acima.
2. `thumb2x` em `BeachView`, para a interface não montar o nome do arquivo.
3. Documentar que `ui.show` pode acontecer com a pausa ou o HUD na frente (o app já faz isso em ajustes).
4. Documentar `carregando { error }`, que a tela já mostra.
5. Mandar o perfil depois da onda (ou os limites de XP) em `resultado`, para a barra animar com números do app.
6. Uma ação `continuar` para a bateria terminada, hoje coberta por `sair`.
7. Texto pronto para o que falta em surfista bloqueado, como já existe para prancha.
8. Um indicador explícito de risco para o medidor de equilíbrio.
9. Dizer à interface de que lado o surfista está, ou manter a cabeça dele abaixo de 22% da altura em celular deitado, onde o nome da manobra aparece.

## Pendências conhecidas

- Fotos reais das praias: conferir o recorte quando forem entregues.
- Navegação por Esc e setas não existe. Os botões respondem a teclado e têm foco visível.
- O HUD não anuncia nada para leitor de tela.
- `dist-ui/` é saída de build deixada pelo teste na raiz do projeto.
- Não fiz commit.
