# Pesquisa 02 — Picos brasileiros (MARÉ ALTA)

Levantamento das características reais de 14 picos de surfe do Brasil, para que cada praia do jogo seja uma experiência diferente e reconhecível. Documento só de pesquisa: não contém código nem decisões finais de design, apenas a "tradução para o jogo" pedida no fim.

- Data da coleta: 23/12/2026.
- Autor: agente de pesquisa (IA). Nenhuma visita a campo, nenhuma entrevista.

## 0. Como ler este documento (leia antes de usar os dados)

### 0.1 Limitação de método — importante

1. **Não consegui abrir nenhuma página.** A ferramenta de leitura de páginas (WebFetch) falhou por restrição de rede deste ambiente para todos os hosts testados (`pt.wannasurf.com`, `www.surf-forecast.com`, `stabmag.com`, `pt.wikipedia.org`). Seguindo a instrução, não insisti.
2. **Tudo o que está aqui veio de resumos e trechos devolvidos pela busca na web (WebSearch)**, em cerca de 100 buscas em português e inglês. Ou seja: as URLs citadas são as páginas que a busca apontou como origem do dado, mas eu **não li a página inteira** de nenhuma delas. Citações entre aspas são trechos como a busca os devolveu; várias foram traduzidas do inglês ou do espanhol por mim.
3. Onde a busca não deixou claro de qual página veio um dado, marquei **"⚠ atribuição incerta"** e listei as URLs candidatas.
4. O que veio só do meu conhecimento prévio está marcado **[memória — não verificado nesta pesquisa]**.
5. Deduções minhas (por exemplo, "à esquerda de quem olha o mar", calculada a partir de "extremo oeste" + orientação da praia) estão marcadas **[inferência]**.
6. **Conferência feita depois de escrever**: comparei mecanicamente todas as URLs deste documento com os resultados de busca da sessão; todas apareceram neles (nenhuma foi escrita de memória). Também reli, no texto bruto dos resultados, mais de 150 afirmações das fichas (não todas), e corrigi ou rebaixei para "atribuição incerta" as que não batiam. Isso garante que a página existe e que a frase apareceu na busca; **não garante** que cada frase esteja de fato naquela página, nem que a página esteja certa.

Para liberar a leitura direta das fontes, os hosts acima (e os demais da lista de fontes) precisam ser permitidos nas configurações de rede da sessão.

### 0.2 Confiabilidade das fontes

| Nível | Fontes | Como tratar |
|---|---|---|
| A — editorial/oficial | WSL (worldsurfleague.com), Surfline, Waves (waves.com.br e guia.waves.com.br), Ricosurf, Surfguru, Rio Surf Page, Projeto Golfinho Rotador, Datasurfe, SciELO/Redalyc, Alesp, Senado, prefeituras, IBGE, Riotur, Olympics.com, Terra, Folha PE, Lance, Gazeta Esportiva | Base preferencial |
| B — atlas colaborativo e guias de viagem | WannaSurf, Surf-forecast (texto de guia), Yeeew, Stormrider, Wikipédia, Time Out, Melhores Destinos, Viaje na Viagem, Costa Norte, Curiosidades de Ubatuba, Longboard Paradise (é uma escola: tende ao otimismo) | Bom para tipo de fundo, direção, maré; conferir divergências |
| C — agregadores de qualidade duvidosa | tripmundao, beachshow, ondesurfar, pranchanova, topologica, tripbase, piermonkey, new-harper.pages.dev, surfnerd, mywavefinder, zealzag, swellarchive | Usar só como apoio. Um deles (tripmundao) tinha marcadores "[VERIFICAR]" no próprio texto, sinal de conteúdo gerado sem revisão |

As estatísticas automáticas do Surf-forecast (por exemplo "funciona poucas vezes por ano" e "confiável o ano todo" na mesma página) são contraditórias entre si e foram ignoradas.

### 0.3 Convenções

- **Direção da onda = ponto de vista do surfista** (padrão do surfe). Uma "esquerda" leva o surfista para a esquerda dele; para quem está na areia olhando o mar, ela corre **da esquerda para a direita**. Isso importa para câmera e cenário.
- **"À esquerda/direita"** no cenário = de quem está na areia olhando para o mar, salvo indicação.
- **Pés → metros**: conversão literal (1 pé = 0,3048 m). No Brasil o "pé" de surfe costuma subestimar a altura da face [memória — não verificado nesta pesquisa]; trate os números como ordem de grandeza.

---

# PARTE 1 — FERNANDO DE NORONHA (PE)

### Contexto comum aos quatro picos

- Os picos ficam no "Mar de Dentro", costa voltada para noroeste, que tem "topografia perfeita e ventos terrais"; o lado sudeste é íngreme demais para o surfe. Fonte: [Stormrider](https://www.stormrider.surf/region/fernando-de-noronha).
- **Temporada**: ondulações de norte. Dezembro a março ([tripmundao](https://tripmundao.com/fernando-de-noronha/surf-spots/), [topologica](https://topologica.co/articles/brazil-fernando-de-noronha-surf-guide/)); novembro a fevereiro ([Nomad Surfers](https://nomadsurfers.com/surfing-in-fernando-de-noronha/)); "verão, mais frequentemente fevereiro" ([Surf-forecast](https://www.surf-forecast.com/breaks/Cacimbado-Padre)). **Divergência**: o [Tripbase](https://www.tripbase.com/destinations/fernando-de-noronha-brazil/surf/) fala em abril–agosto (swell de sul), isolado contra as demais; desconsiderei.
- **Melhor combinação**: swell de norte-noroeste com terral de sul-sudeste ([Surf-forecast](https://www.surf-forecast.com/breaks/Cacimbado-Padre)); o WannaSurf dá swell N/NO e vento SO/S ([WannaSurf](https://en.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/cacimba_do_padre)).
- **Água**: 28,0–28,6 °C por satélite nas páginas de picos vizinhos ([Surf-forecast Abras](https://www.surf-forecast.com/breaks/Abras), [Surf-forecast Biboca](https://www.surf-forecast.com/breaks/Biboca)).
- **Tubarões**: drones detectaram "cerca de 7 tubarões por dia" durante o campeonato ([Folha Vitória](https://www.folhavitoria.com.br/esportes/drone-detecta-cerca-de-7-tubaroes-por-dia-em-evento-de-fernando-de-noronha/)); registro de 18 tubarões juntos perto da areia, avaliado por especialistas como não alarmante ([Diário do Pará](https://diariodopara.com.br/noticias/brasil/flagra-de-18-tubaroes-em-noronha-acende-alerta-no-arquipelago/)). A busca também citou um surfista local mordido no rosto na Cacimba do Padre em reportagem de 2020 (⚠ atribuição incerta; fonte exata não isolada).
- **Apelido**: "Havaí brasileiro" — expressão usada por surfista local citado em reportagem da [Tribuna PR](https://www.tribunapr.com.br/esportes/etapa-de-surfe-minimiza-impacto-com-logistica-de-guerra-em-fernando-de-noronha/). É apelido informal.
- **Hang Loose Pro Contest** (ver ficha da Cacimba).

---

## 1. Cacimba do Padre

**Tipo de fundo e de onda**
- Beach break ([WannaSurf](https://en.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/cacimba_do_padre), [Surf-forecast](https://www.surf-forecast.com/breaks/Cacimbado-Padre)).
- Fundo: **divergência**. Areia ([Pousada Marina](https://pousadamarinanoronha.com.br/informativo/as-ondas-em-fernando-de-noronha/), [tripmundao](https://tripmundao.com/fernando-de-noronha/surf-spots/)); "pedras planas com areia" ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/cacimba_do_padre)); a onda "quebra numa bancada de fora antes de afunilar para o inside" ([Yeeew](https://www.yeeew.com/?p=12634)). Um site a descreve como "direita sobre recife raso" ([topologica](https://topologica.co/articles/brazil-fernando-de-noronha-surf-guide/)) — isolado, tratado como erro.

**Direção**
- Esquerda é a onda famosa: "esquerda" ([WannaSurf](https://en.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/cacimba_do_padre)); "maior sessão de tubos do Brasil, normalmente quebra para a esquerda" ([Golfinho Rotador](https://golfinhorotador.org.br/en/fernando-de-noronha/surf/)); "a maior parte da ação está nas esquerdas; há direitas, mas recebem menos atenção" ([Surfnerd](https://surfnerd.com/surf-forecast/cacimba-do-padre)).
- **Divergência**: "tubos ocos para a esquerda e para a direita" ([Nomad Surfers](https://nomadsurfers.com/surfing-in-fernando-de-noronha/), [Trilhas e Aventuras](https://www.trilhaseaventuras.com.br/surf-em-fernando-de-noronha/)); "as direitas tendem a ser as melhores" ([World Beach Guide](https://www.worldbeachguide.com/brazil/surf/cacimba-do-padre.htm), [Surf-forecast](https://www.surf-forecast.com/breaks/Cacimbado-Padre)).

**Tamanho e consistência**
- Começa a funcionar com 1,0–1,5 m e segura 3 m ou mais ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/cacimba_do_padre)).
- Dia clássico: até 12 pés (≈3,6 m) ([Golfinho Rotador](https://golfinhorotador.org.br/en/fernando-de-noronha/surf/)); 15 pés (≈4,5 m) ([Golfinho Rotador 2021](https://golfinhorotador.org.br/en/2021/06/23/dia-internacional-do-surf-2021/)); "podem passar dos 10 pés" ([Pousada Marina](https://pousadamarinanoronha.com.br/informativo/as-ondas-em-fernando-de-noronha/)); 3–5 m ([Tripbase](https://www.tripbase.com/destinations/fernando-de-noronha-brazil/surf/)); "da cintura a três vezes a altura do surfista" ([Yeeew](https://www.yeeew.com/?p=12634)).
- Consistência: "principal e mais constante pico" da ilha ([Pousada Marina](https://pousadamarinanoronha.com.br/informativo/as-ondas-em-fernando-de-noronha/)), mas só na temporada de swell de norte ([tripmundao](https://tripmundao.com/fernando-de-noronha/surf-spots/)).

**Caráter**
- "Rápida, oca e muito potente", qualidade "World Class", comprimento normal **curto, menos de 50 m** ([WannaSurf](https://en.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/cacimba_do_padre)).
- "Ondas tubulares e fortes" ([Pousada Marina](https://pousadamarinanoronha.com.br/informativo/as-ondas-em-fernando-de-noronha/)); "completamente ocas" ([Golfinho Rotador](https://golfinhorotador.org.br/en/fernando-de-noronha/surf/)).
- "Mesmo um vento maral fraco estraga o surfe" (avaliação de usuário, [Surf-forecast](https://www.surf-forecast.com/breaks/Cacimbado-Padre/reviews)).

**Condições ideais**
- Swell N-NO, de preferência com período de 11 s ou mais ([new-harper](https://new-harper.pages.dev/regions/fernando-de-noronha/cacimba-do-padre/), nível C); vento S-SE ([Surf-forecast](https://www.surf-forecast.com/breaks/Cacimbado-Padre)).
- Época: dezembro–março; "verão, mais frequentemente fevereiro" ([Surf-forecast PT](https://pt.surf-forecast.com/breaks/Cacimbado-Padre)); "é em fevereiro e março que as ondas atingem a melhor formação" (⚠ atribuição incerta; provavelmente [WannaSurf](https://en.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/cacimba_do_padre)).
- Maré: não encontrada.

**Nível e perigos**
- Surfistas experientes ([WannaSurf](https://www.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/index.html)); "exige alto nível técnico em dia grande" ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/cacimba_do_padre)); avançado ([tripmundao](https://tripmundao.com/fernando-de-noronha/surf-spots/)).
- Perigos: correnteza ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/cacimba_do_padre)); tubarões (ver contexto).

**Paisagem**
- **Morro Dois Irmãos** em uma das pontas da praia, "extremo oeste" (⚠ atribuição incerta entre [Travel.com.br](https://travel.com.br/experiencia/cacimba-do-padre/) e [Melhores Destinos](https://guia.melhoresdestinos.com.br/cacimba-do-padre-72-1020-l.html)). A trilha para a Baía dos Porcos "começa no canto esquerdo da praia" ([Melhores Destinos](https://guia.melhoresdestinos.com.br/cacimba-do-padre-72-1020-l.html)). Como a Baía dos Porcos fica depois dos Dois Irmãos [memória — não verificado nesta pesquisa], os morros ficam **à esquerda** de quem olha o mar [inferência].
- Consequência para a arte [inferência]: a esquerda corre **para longe** dos Dois Irmãos; a foto clássica (tubo com os morros atrás) é tirada olhando de volta para o pico.
- Praia larga, cerca de 500 m, "grande para os padrões de Noronha"; areia clara/branca e fofa; mar azul-turquesa ([Esse Mundo é Nosso](https://www.essemundoenosso.com.br/?p=48034), [Melhores Destinos](https://guia.melhoresdestinos.com.br/cacimba-do-padre-72-1020-l.html)).
- Desova de tartarugas marinhas; fica fora do Parque Nacional Marinho ([Esse Mundo é Nosso](https://www.essemundoenosso.com.br/?p=48034)).
- "Tubo perfeito sob os Dois Irmãos, uma das ondas mais fotografadas do Brasil" ([beachshow](https://beachshow.com.br/picos/cacimba-do-padre)).

**Cultura e competição**
- **Hang Loose Pro Contest**: nasceu em 1986 na Joaquina, Florianópolis ([WSL](https://www.worldsurfleague.com/posts/223582/hang-loose-pro-contest-celebra-30-anos-na-joaquina), [Waves](https://www.waves.com.br/arquivo/hang-loose-pro-contest/)). Estreou em Noronha em 2000, anual até 2012, voltou em 2019; a edição de 2023 foi a 37ª no geral e a 16ª na ilha ([Folha PE](https://www.folhape.com.br/esportes/etapa-campeonato-mundial-surf-hang-loose-pro-contest-volta-noronha/259896/)). Disputado na Cacimba do Padre, como QS 5000 ou QS 6000 ([WSL](https://worldsurfleague.com/posts/367543/hang-loose-pro-contest-returns-to-fernando-de-noronha-in-2019)).
- Campeões encontrados: 2012 Miguel Pupo ([Surfguru](https://surfguru.com.br/conteudo/miguel-pupo-e-campeao-do-hang-loose-pro-contest-2012-02-11-22904.html)); 2019 Jadson André sobre Yago Dora, QS 6000 ([WSL](https://www.worldsurfleague.com/posts/373440/jadson-andr-wins-the-oi-hang-loose-pro-contest)); 2020 Ramzi Boukhiam sobre Weslley Dantas ([Folha PE](https://www.folhape.com.br/esportes/oi-hang-loose-pro-contest-marroquino-e-campeao-em-noronha/130941/)); 2023 Lucas Silveira sobre Paulo Moura, 9,83 a 3,23, QS 5000 ([WSL](https://www.worldsurfleague.com/posts/512676/lucas-silveira-wins-the-hang-loose-pro-contest-pres-by-eletron-energy)).
- Gabriel Medina e Filipe Toledo já competiram lá ([Folha Vitória](https://www.folhavitoria.com.br/esportes/gabriel-medina-da-show-e-avanca-com-folga-na-etapa-de-fernando-de-noronha/), [Folha Vitória](https://www.folhavitoria.com.br/esportes/weslley-dantas-supera-filipe-toledo-e-avanca-a-semifinal-em-fernando-de-noronha/)).
- Circuito local: Circuito Projeto Golfinho Rotador de Surf ([Golfinho Rotador](https://golfinhorotador.org.br/en/2017/02/20/altas-ondas-e-muitos-tubos-na-segunda-etapa-do-7o-circuito-projeto-golfinho-rotador-de-surf-em-noronha/)).

---

## 2. Boldró

**Tipo de fundo e de onda**
- Reef break; fundo de "recife (corais e rochas cortantes) com areia" ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/boldro)). Também chamado "Laje do Boldró" ([WannaSurf](https://en.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/boldro)). "Fundo de coral, com pedras dos dois lados" ([Trilhas e Aventuras](https://www.trilhaseaventuras.com.br/surf-em-fernando-de-noronha/), ⚠ atribuição incerta).

**Direção**
- Direita e esquerda ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/boldro), [Golfinho Rotador](https://golfinhorotador.org.br/en/fernando-de-noronha/surf/)). **Divergência**: "predominam as esquerdas" ([Pousada Marina](https://pousadamarinanoronha.com.br/informativo/as-ondas-em-fernando-de-noronha/)).

**Tamanho e consistência**
- "Geralmente são tubos de 3 a 10 pés" (≈0,9–3 m) (⚠ atribuição incerta: [Golfinho Rotador 2021](https://golfinhorotador.org.br/en/2021/06/23/dia-internacional-do-surf-2021/) ou [Trilhas e Aventuras](https://www.trilhaseaventuras.com.br/surf-em-fernando-de-noronha/)).
- Frequência "regular" ([WannaSurf](https://www.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/boldro/index.html)); "o pico de maré seca mais constante da ilha" ([Golfinho Rotador](https://golfinhorotador.org.br/en/fernando-de-noronha/surf/)).

**Caráter**
- "Oca, veloz, com potência", qualidade "World Class" ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/boldro)).
- "Ondas exigentes, que quebram por até cerca de 100 m sobre fundo raso de rocha" ([Yeeew](https://www.yeeew.com/?p=12632)).
- "Bem pesada e forte, perigosa", surfada na maré baixa, fundo de pedra ([Duke Surf](https://dukesurf.com/en/Expedition-to-Fernando-de-Noronha-with-the-capi-is-paradisiacal/)).

**Condições ideais**
- **Só com maré baixa, vazando** ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/boldro)).
- Swell N-NO (período acima de 10 s), vento S-SE, dezembro a março, mais horas úteis de janeiro a março ([Surf-forecast](https://www.surf-forecast.com/breaks/Boldro), [new-harper](https://new-harper.pages.dev/regions/fernando-de-noronha/boldro/)).

**Nível e perigos**
- "Só profissionais ou kamikazes" ([WannaSurf](https://www.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/index.html)). **Divergência**: "recife abrigado, mais indulgente, para intermediário a avançado" ([Tripbase](https://www.tripbase.com/destinations/fernando-de-noronha-brazil/surf/)); "intermediário" ([topologica](https://topologica.co/articles/brazil-fernando-de-noronha-surf-guide/)). Fico com o WannaSurf e o relato do Duke Surf, coerentes com fundo raso de coral.
- Perigos: pedras e tubarões ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/boldro)); ouriços nos recifes vizinhos ([Surf-forecast](https://www.surf-forecast.com/breaks/Biboca)).

**Paisagem**
- Fica ao lado da Conceição, "com o Morro do Pico à direita"; o **Morro Dois Irmãos fica do lado esquerdo** da praia ([Melhores Destinos](https://guia.melhoresdestinos.com.br/praia-do-boldro-em-fernando-de-noronha.html), [Travel.com.br](https://travel.com.br/experiencia/praia-do-boldro-fernando-de-noronha/); ⚠ qual das duas diz cada coisa é incerto).
- **Forte São Pedro do Boldró** no alto da falésia: mirante de pôr do sol mais conhecido da ilha, com deque ([Melhores Destinos](https://guia.melhoresdestinos.com.br/praia-do-boldro-em-fernando-de-noronha.html)). Dois mirantes nas pontas: o do Forte e o da Praia do Bode.
- Piscinas naturais na maré baixa; corais; água transparente ([Travel.com.br](https://travel.com.br/experiencia/praia-do-boldro-fernando-de-noronha/), [Beachsearcher](https://beachsearcher.com/pl/beach/76401220/praia-do-boldro)).
- Extensão: **divergência**, 700 m ou 1,4 km (mesmas fontes).
- Bem menos banhistas que a Conceição; fora do Parque Marinho.

**Cultura e competição**
- Nenhum campeonato específico encontrado.

---

## 3. Praia do Bode

**Tipo de fundo e de onda**
- A onda é a **"Laje do Bode"**, recife ao lado da Cacimba do Padre ([Golfinho Rotador](https://golfinhorotador.org.br/en/fernando-de-noronha/surf/)). Fundo de pedra ([Pousada Marina](https://pousadamarinanoronha.com.br/informativo/as-ondas-em-fernando-de-noronha/)); "fundo de pedra e areia, que ajuda a formar tubos quadrados e perfeitos" (⚠ atribuição incerta: [Golfinho Rotador 2021](https://golfinhorotador.org.br/en/2021/06/23/dia-internacional-do-surf-2021/) ou [pranchanova](https://pranchanova.com/conteudo/fernando-de-noronha/)); "areia e recife" ([mywavefinder](https://www.mywavefinder.com/destination/fernando-de-noronha-brazil-surf-guide/)).

**Direção**
- **Direita** é a onda boa: "quebra para a direita" ([Golfinho Rotador](https://golfinhorotador.org.br/en/fernando-de-noronha/surf/)); "predominam as direitas" ([Pousada Marina](https://pousadamarinanoronha.com.br/informativo/as-ondas-em-fernando-de-noronha/)).
- **Divergência**: o WannaSurf lista "Laje do Bode" como **esquerda** sobre recife de coral ([WannaSurf](https://www.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/index.html)); o [mywavefinder](https://www.mywavefinder.com/destination/fernando-de-noronha-brazil-surf-guide/) dá "esquerda e direita". Duas fontes locais (ONG e pousada da ilha) contra um atlas colaborativo antigo: adoto direita predominante.

**Tamanho e consistência**
- 3 a 8 pés (≈0,9–2,4 m) ([Pousada Marina](https://pousadamarinanoronha.com.br/informativo/as-ondas-em-fernando-de-noronha/)).
- Fora da temporada o mar é calmo: guias de turismo descrevem "ondas fracas" e piscinas naturais ([Viagens e Caminhos](https://www.viagensecaminhos.com/praias-de-fernando-de-noronha/)).

**Caráter**
- "Um pouco menor e menos forte que a esquerda da Cacimba do Padre, porém **mais perfeita e mais longa**" ([Golfinho Rotador](https://golfinhorotador.org.br/en/fernando-de-noronha/surf/)).
- **Divergência**: "ondas mais curtas, mas explosivas" ([mywavefinder](https://www.mywavefinder.com/destination/fernando-de-noronha-brazil-surf-guide/), nível C).

**Condições ideais**
- Swell de norte, vento sul, maré média ([mywavefinder](https://www.mywavefinder.com/destination/fernando-de-noronha-brazil-surf-guide/), nível C). Temporada igual à da Cacimba.

**Nível e perigos**
- Surfistas experientes ([WannaSurf](https://www.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/index.html)); intermediário ([mywavefinder](https://www.mywavefinder.com/destination/fernando-de-noronha-brazil-surf-guide/)). Perigo óbvio: laje de pedra.

**Paisagem**
- Praia pequena: 220 m ([Viagens e Caminhos](https://www.viagensecaminhos.com/praias-de-fernando-de-noronha/)) ou 300 m ([Beachsearcher](https://beachsearcher.com/pt/beach/76401218/praia-do-bode)); areia fina; água muito transparente.
- Divide espaço com a Quixabinha (150 m); uma passagem entre pedras leva à Cacimba; une-se à Cacimba na maré baixa; fica entre a Praia do Americano e a Cacimba ([Viaje na Viagem](https://viajenaviagem.com/destino/fernando-de-noronha/praias), [Viagens e Caminhos](https://www.viagensecaminhos.com/praias-de-fernando-de-noronha/)).
- **Pedra do Bode**: rocha em forma de bode que dá nome à praia e serve de mirante para fotografar os **Dois Irmãos "ao longe"** ([Melhores Destinos](https://guia.melhoresdestinos.com.br/praia-do-bode-em-fernando-de-noronha.html)).
- **Ambiguidade de lado**: um guia (⚠ atribuição incerta; candidato: Melhores Destinos) diz que o Bode fica "à esquerda da Praia da Cacimba do Padre", o que não fecha com "a trilha da Baía dos Porcos começa no canto esquerdo da Cacimba". Pela ordem das praias, de quem está no Bode olhando o mar os Dois Irmãos ficariam à esquerda [inferência]. Conferir em mapa antes de fechar a arte.

**Cultura e competição**
- Fotos de surfe na região com os títulos "Back Door do Bode" ([Surf-forecast, galeria](https://www.surf-forecast.com/regions/Fernando-De-Noronha/photos?page=2)). Nenhum campeonato encontrado.

---

## 4. Praia da Conceição

**Tipo de fundo e de onda**
- Beach break, fundo de areia ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/conceicao), [Surf-forecast](https://www.surf-forecast.com/breaks/Conceicao)).

**Direção**
- Direita e esquerda ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/conceicao), [Golfinho Rotador](https://golfinhorotador.org.br/en/fernando-de-noronha/surf/)).

**Tamanho e consistência**
- 2 a 8 pés (≈0,6–2,4 m); **"acima disso começa a fechar"** ([Golfinho Rotador](https://golfinhorotador.org.br/en/fernando-de-noronha/surf/)).
- "Um dos picos mais consistentes, sobretudo a partir de fevereiro" (mesma fonte).

**Caráter**
- "Onda mais calma, mais fácil de surfar" ([Golfinho Rotador](https://golfinhorotador.org.br/en/fernando-de-noronha/surf/)); qualidade "normal" ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/conceicao)).
- "Beach break divertido, porém rápido; quebra por até 100 m sobre areia; a espuma é boa para iniciantes" ([Yeeew](https://www.yeeew.com/?p=12636)).

**Condições ideais**
- Verão; terral de S-SE ([Surf-forecast](https://www.surf-forecast.com/breaks/Conceicao)). "No verão o mar se agita e cria condições para o surfe; no resto do ano serve para banho" ([Travel.com.br](https://travel.com.br/experiencia/praia-da-conceicao-fernando-de-noronha/)).

**Nível e perigos**
- "Melhor praia para iniciantes" ([Golfinho Rotador 2021](https://golfinhorotador.org.br/en/2021/06/23/dia-internacional-do-surf-2021/)); "principal pico de iniciantes da ilha" ([topologica](https://topologica.co/articles/brazil-fernando-de-noronha-surf-guide/)). Perigo: fecha quando grande.

**Paisagem**
- **Morro do Pico** sobre a extremidade **oeste** da praia; é o ponto mais alto da ilha: 323 m ([Travel.com.br](https://travel.com.br/experiencia/praia-da-conceicao-fernando-de-noronha/)) ou 321 m ([Wikimedia](https://en.wikipedia.com/wiki/File:Fernando_de_Noronha_Conceicao_Beach.jpg)). À esquerda de quem olha o mar [inferência, praia voltada a noroeste].
- Praia mais frequentada que o Boldró ([Melhores Destinos](https://guia.melhoresdestinos.com.br/praia-do-boldro-em-fernando-de-noronha.html)).

**Cultura e competição**
- Nenhum campeonato específico encontrado. Também conhecida como Praia de Italcable [memória — não verificado nesta pesquisa].

---

# PARTE 2 — SÃO PAULO, LITORAL NORTE

### Contexto comum

- Temporada: outono e inverno, com swells de sul e sudeste; terral do quadrante norte ([Surf-forecast Maresias](https://www.surf-forecast.com/breaks/Maresias), [Costa Norte](https://costanorte.com.br/cidades/saosebastiao/praias-de-camburi-e-camburizinho.html)).
- Swells pequenos de leste e nordeste são bloqueados por Ilhabela, gerando períodos sem onda em São Sebastião (⚠ atribuição incerta: [surftrips](https://surftrips.co/brazil/sao-paulo/maresias) ou [ISP](https://internationalsurfproperties.com/surf-breaks/maresias-brazil)).
- **Ubatuba é "Capital do Surfe"** do estado pela Lei estadual nº 12.718, de 5/10/2007; usava o título municipalmente desde 1995 ([Alesp](https://www.al.sp.gov.br/repositorio/legislacao/lei/2007/lei-12718-05.10.2007.html), [Alesp notícia](https://www.al.sp.gov.br/noticia/?id=286753)).
- **Filipe Toledo** é de Ubatuba e foi campeão mundial em 2022 e 2023 ([Gazeta SP](https://www.gazetasp.com.br/cotidiano/ubatuba-em-festa-filipe-toledo-e-campeao-mundial-de-surfe/1114574), [Forbes](https://forbes.com.br/under-30/2023/esportes-u30/filipe-toledo/)).

---

## 5. Maresias (São Sebastião)

**Tipo de fundo e de onda**
- Beach break exposto, bancos de areia ([Surf-forecast](https://www.surf-forecast.com/breaks/Maresias), [Guia Waves](https://guia.waves.com.br/waves/guia/picos/maresias/)).

**Direção**
- Esquerdas, direitas e picos triangulares (A-frames) ([ISP](https://internationalsurfproperties.com/surf-breaks/maresias-brazil)).
- A onda famosa: **Canto do Moreira, o canto direito** da praia: "ondas triangulares e desafiadoras até mesmo para os mais experientes" ([Guia Waves](https://guia.waves.com.br/waves/guia/picos/maresias/)).

**Tamanho e consistência**
- "Funciona com qualquer tamanho de ondulação" ([Guia Waves](https://guia.waves.com.br/waves/guia/picos/maresias/)).
- Boa "da cintura a duas vezes a altura do surfista" ([Yeeew](https://www.yeeew.com/?p=12523)).
- "Segura swells muito grandes e vira um dos melhores beach breaks de tow-in" ([WannaSurf](https://en.wannasurf.com/spot/South_America/Brazil/Sao_Paulo_North_Coast/maresias)).
- "Frequentemente funcionando" ([Surf-forecast](https://www.surf-forecast.com/breaks/Maresias)). Em competição já houve adiamento por ondas fracas ([Gazeta Esportiva](https://www.gazetaesportiva.com/mais-esportes/surfe/ondas-fracas-adiam-conclusao-da-segunda-rodada-em-maresias/)).

**Caráter**
- "Ondas fortes, tubulares e rápidas" ([Guia Waves](https://guia.waves.com.br/waves/guia/picos/maresias/)); "a melhor onda de São Paulo, bons tubos nos dias bons" ([WannaSurf](https://en.wannasurf.com/spot/South_America/Brazil/Sao_Paulo_North_Coast/maresias)); "barris grossos e ocos" com swell forte ([ISP](https://internationalsurfproperties.com/surf-breaks/maresias-brazil)).
- Canto do Moreira: "shore break, tubular", fundo de areia ([tripmundao](https://tripmundao.com/maresias/surf-spots/)).
- "Quanto mais para o lado esquerdo da praia, menor fica o mar"; o canto esquerdo é mais calmo e serve a iniciantes (⚠ atribuição incerta: [Guia Waves](https://guia.waves.com.br/waves/guia/picos/maresias/) ou [Surf's Up Club](https://www.blog.surfsupclub.com/blog/surf-em-maresias)).

**Condições ideais**
- Swell de sul ([Surf-forecast](https://www.surf-forecast.com/breaks/Maresias), [Guia Waves](https://guia.waves.com.br/waves/guia/picos/maresias/)); S-SE ([beachshow](https://beachshow.com.br/picos/maresias)).
- Vento: **divergência**. Terral de norte, com alguma proteção contra o leste ([Surf-forecast](https://www.surf-forecast.com/breaks/Maresias)); "vento do quadrante leste" ([Guia Waves](https://guia.waves.com.br/waves/guia/picos/maresias/)); "swell de sul e ventos de leste, mais comuns de abril a novembro" ([WSL](https://www.worldsurfleague.com/posts/72449/asp-prime-qualification-series-returns-to-maresias-beach), ⚠ atribuição incerta entre posts da WSL sobre Maresias).
- Maré: qualquer ([Surf-forecast](https://www.surf-forecast.com/breaks/Maresias)); "seca enchendo é a preferida" (⚠ atribuição incerta, [pranchanova](https://pranchanova.com/conteudo/sao-sebastiao-maresias/)).
- Época: outono e inverno; maio ([Surf-forecast](https://www.surf-forecast.com/breaks/Maresias)); abril–outubro ([ISP](https://internationalsurfproperties.com/surf-breaks/maresias-brazil)).

**Nível e perigos**
- "Pico de alta performance, pouco indicado para iniciantes" ([Guia Waves](https://guia.waves.com.br/waves/guia/picos/maresias/)); intermediário a avançado; Canto do Moreira avançado ([tripmundao](https://tripmundao.com/maresias/surf-spots/)).
- Crowd intenso nos dias bons; localismo listado ([WannaSurf](https://en.wannasurf.com/spot/South_America/Brazil/Sao_Paulo_North_Coast/maresias)); "muito, muito popular entre os paulistanos" ([Yeeew](https://www.yeeew.com/?p=12523)).

**Paisagem**
- Cerca de 5 km de areia branca e fofa, mar azul, **montanhas altas da Serra do Mar cobertas de Mata Atlântica** ([Esse Mundo é Nosso](https://www.essemundoenosso.com.br/o-que-fazer-em-maresias)).
- Passeios de barco para ilhas da região (Montão de Trigo) ([São Paulo Secreto](https://saopaulosecreto.com/ilha-montao-de-trigo-como-ir-litoral-sao-paulo/)); **não** encontrei fonte dizendo que as ilhas aparecem no horizonte de Maresias.

**Cultura e competição**
- **Gabriel Medina** aprendeu a surfar aqui ([Wikipedia](https://www.wikipedia.org/wiki/Maresias)); "ganhou muita experiência ali antes do CT" (WSL). Tricampeão mundial ([pranchanova](https://pranchanova.com/conteudo/sao-sebastiao-maresias/)); títulos de 2014, 2018 e 2021 [memória — não verificado nesta pesquisa].
- **Instituto Gabriel Medina**, inaugurado em 2017 em Maresias, em casa de frente para o mar, com academia, piscina e cama elástica ([Tracks](https://tracksmag.com.au/?p=24983), [Gazeta Esportiva](https://www.gazetaesportiva.com/mais-esportes/surfe/instituto-gabriel-medina-e-inaugurado-no-litoral-paulista/), [Máquina do Esporte](https://maquinadoesporte.com.br/?p=32205)).
- QS em Maresias: 1993, 1999, 2000, 2005 e 2010, todos vencidos por brasileiros ([WSL](https://www.worldsurfleague.com/posts/72449/asp-prime-qualification-series-returns-to-maresias-beach)); 2015, QS 10.000, Miguel Pupo ([Gazeta Esportiva](https://www.gazetaesportiva.com/?p=2136191)); 2017, Hang Loose São Sebastião Pro QS 3000, Deivid Silva ([WSL](https://www.worldsurfleague.com/posts/282244/deivid-silva-wins-the-hang-loose-s-o-sebasti-o-pro)); 2018, Red Nose São Sebastião Pro QS 3000, Yago Dora ([WSL](https://worldsurfleague.com/posts/357332/yago-dora-wins-the-red-nose-s-o-sebasti-o-pro-qs-3-000)).
- Etapa do Circuito Banco do Brasil de Surfe: Mateus Herdy e Daniella Rosas ([NSC Total](https://www.nsctotal.com.br/?p=7494798)).

---

## 6. Itamambuca (Ubatuba)

**Tipo de fundo e de onda**
- Beach break com **boca de rio**: "quebra de rio muito abrigada" ([Surf-forecast](https://www.surf-forecast.com/breaks/Itamambuca)); "clássico beach break", fundo de areia ([Guia do Surf](https://guiadosurf.com.br/praias/itamambuca/)); "areia e rocha" ([Surfmarket](https://www.surfmarket.org/en/spots/america/sudamerica/brasil/itamambuca)).

**Direção**
- A onda famosa: **a direita do canto direito**, "longa e pesada, que quebra ao lado da pedra na foz do rio Itamambuca", "de nível internacional, treino para etapas do CT e para o Havaí" (⚠ atribuição incerta: [Curiosidades de Ubatuba](https://www.curiosidadesdeubatuba.com.br/itamambuca/) ou [Costa Norte](https://costanorte.com.br/cidades/ubatuba/praia-de-itamambuca.html)).
- "A boca do rio favorece as direitas" ([Surf-forecast](https://www.surf-forecast.com/breaks/Itamambuca)). Há também esquerdas e múltiplos picos ([Guia do Surf](https://guiadosurf.com.br/praias/itamambuca/), [Surfmarket](https://www.surfmarket.org/en/spots/america/sudamerica/brasil/itamambuca)).

**Tamanho e consistência**
- Típico 0,5 a 1,5 m ([Guia do Surf](https://guiadosurf.com.br/praias/itamambuca/)); "tubulares de até 2,5 m no inverno" (⚠ atribuição incerta: [praiasnobrasil](https://praiasnobrasil.com.br/praias-de-surf-em-ubatuba/) ou [tripmundao](https://tripmundao.com/ubatuba/surf-spots/)).
- "Ondas regulares o ano inteiro" ([Buser](https://www.buser.com.br/destinos/pontos-turisticos/sp/ubatuba/praia-de-itamambuca)); "as ondas mais constantes; praia de tombo que recebe todo tipo de ondulação" ([Guia da Semana](https://www.guiadasemana.com.br/turismo/noticia/point-das-pranchas)).

**Caráter**
- Direita longa, forte, de parede; comprimento "médio" e "precisa de algum mar" ([Surfmarket](https://www.surfmarket.org/en/spots/america/sudamerica/brasil/itamambuca)).
- O rio forma um **canal natural** que facilita a entrada (⚠ atribuição incerta, mesmas fontes de Ubatuba).

**Condições ideais**
- Swell: recebe sul, sudeste e leste; **divergência** sobre o melhor (sul para a maioria; leste para uma fonte). Surf-forecast: sudeste com terral de noroeste ([Surf-forecast](https://www.surf-forecast.com/breaks/Itamambuca)). Vento N/NO/O ([Surfmarket](https://www.surfmarket.org/en/spots/america/sudamerica/brasil/itamambuca)).
- Maré: todas. Época: outono à primavera, maiores no inverno.

**Nível e perigos**
- Fácil a intermediário ([Guia do Surf](https://guiadosurf.com.br/praias/itamambuca/)); "todos os níveis" ([Surfmarket](https://www.surfmarket.org/en/spots/america/sudamerica/brasil/itamambuca)). **Divergência**: algumas fontes dizem que o canto direito é para experientes.
- Perigos: corrente lateral da foz em swell acima de 1 m ([tripmundao](https://tripmundao.com/ubatuba/surf-spots/), nível C); crowd ("quando está bom, os locais lotam o pico", [Surfergalaxy](https://surfergalaxy.com/?p=1961)); o braço de rio engana a profundidade ([Curiosidades de Ubatuba](https://www.curiosidadesdeubatuba.com.br/itamambuca/), ⚠ atribuição incerta).

**Paisagem**
- Mais de 2 km de praia; **Rio Itamambuca no canto direito**, de água clara vinda da serra, que encontra o mar; quiosques simples, escolinha de surfe e um hotel de alto padrão integrado à natureza ([Quero Viajar Mais](https://www.queroviajarmais.com/itamambuca/), [Melhores Destinos](https://guia.melhoresdestinos.com.br/praia-de-itamambuca-230-6323-l.html)).
- Canto esquerdo: saída da trilha (cerca de 40 min) para a Praia Brava de Itamambuca.
- Mata Atlântica exuberante ao fundo e montanhas ([Sandee](https://sandee.com/brazil/sao-paulo/ubatuba/praia-de-itamambuca)). A 14 km ao norte do centro; acesso por área residencial a partir da BR-101.

**Cultura e competição**
- "Palco dos mais importantes campeonatos de surfe" ([Buser](https://www.buser.com.br/destinos/pontos-turisticos/sp/ubatuba/praia-de-itamambuca)); "onde ocorreram os primeiros festivais do esporte no país", em 1968 segundo uma fonte (⚠ atribuição incerta; não confirmado em fonte de nível A).
- Escolhida para ser **Reserva Nacional do Surfe**, título inicial de dois anos ([Gazeta SP](https://www.gazetasp.com.br/cotidiano/praia-litoral-sao-paulo-e-eleita-para-virar-santuario-do-surfe/1142851)). Não encontrei o ato legal.
- 2025: voltou ao circuito nacional após 10 anos (Dream Tour/Taça Brasil, 22–28 de julho) ([Prefeitura de Ubatuba](https://www.ubatuba.sp.gov.br/destaques/itamambuca10anos/), [Gazeta SP](https://www.gazetasp.com.br/viagem/destinos-nacionais-2025/1152345/)).
- 2026: 3ª etapa do Campeonato Brasileiro de Surfe (CBSurf), "Surf Brasil Pro", 18–26 de julho ([Prefeitura de Ubatuba](https://www.ubatuba.sp.gov.br/noticias/legado/campbrassurf5mar), [Prefeitura de Ubatuba](https://www.ubatuba.sp.gov.br/noticias/etapaubatubasurf08jul/)).

---

## 7. Camburi (São Sebastião)

**Tipo de fundo e de onda**
- Beach break de fundo de areia ([beachshow](https://beachshow.com.br/picos/camburi)), com **laje no canto esquerdo** ([pranchanova](https://pranchanova.com/conteudo/sao-sebastiao-maresias/), [SurfConnect](http://surfconnect.com.br/camburi-saosebastiao/)) e foz do Rio Camburi no limite com Camburizinho ([Costa Norte](https://costanorte.com.br/cidades/saosebastiao/praias-de-camburi-e-camburizinho.html)).

**Direção**
- Os dois lados. A onda famosa é a do **canto esquerdo**, "que dobra de tamanho em cima da laje" ([SurfConnect](http://surfconnect.com.br/camburi-saosebastiao/)).
- **Divergência importante**: (a) "o canto direito concentra as melhores ondas" no outono e inverno ([Turismo São Sebastião](https://www.turismosaosebastiao.com.br/item/camburi)); (b) com swell de leste "o canto direito quebra bons tubos" ([SurfConnect](http://surfconnect.com.br/camburi-saosebastiao/)); (c) a laje do canto esquerdo daria "direitas longas e tubulares" ([Camburi Surf Report](https://www.camburi.com.br/camburi-surf-report/)). Direção da onda da laje: **não resolvida**.

**Tamanho e consistência**
- Típico 1,2 a 3,0 m ([beachshow](https://beachshow.com.br/picos/camburi), nível C).
- "Um dos picos mais constantes" ([Wave Hunter, blog de 2012](http://aburguetesurf.blogspot.com/2012/08/north-shore-do-litoral-paulista.html)).
- Vizinha **Laje do Sorriso**: fora do costão de Camburizinho, a cerca de 200 m da areia, com séries de até 10 pés em swell grande ([Waves](https://waves.com.br/arquivo/locais-desbravam-pico-raro/), [Hardcore](https://hardcore.com.br/ln-paulista-fotos-de-um-dia-historico-na-laje-do-sorriso/)).

**Caráter**
- "Ondas muito fortes, tubulares e rápidas"; "rápidas e cavadas" ([Costa Norte](https://costanorte.com.br/turismo/camburi-camburizinho-praias-surfistas.html), [Turismo São Sebastião](https://www.turismosaosebastiao.com.br/item/camburi)).
- "Nos dias clássicos, as ondas triangulares são só para experientes" ([pranchanova](https://pranchanova.com/conteudo/sao-sebastiao-maresias/)).

**Condições ideais**
- Swell S/SE acima de 5 pés com período acima de 10 s; para os melhores tubos, sul acima de 7 pés com vento leste-nordeste ([pranchanova](https://pranchanova.com/conteudo/sao-sebastiao-maresias/)).
- Vento: N-NO ([beachshow](https://beachshow.com.br/picos/camburi)); NE ([Surf-forecast](https://www.surf-forecast.com/breaks/Praiade-Camburi)).
- Época: maio a agosto ([Costa Norte](https://costanorte.com.br/cidades/saosebastiao/praias-de-camburi-e-camburizinho.html)); abril a setembro ([beachshow](https://beachshow.com.br/picos/camburi)). Maré: não encontrada.

**Nível e perigos**
- Intermediário ([beachshow](https://beachshow.com.br/picos/camburi)); experientes nos dias clássicos.
- "Crowd às vezes violento"; surfistas da capital "agem como donos do lugar" ([Wave Hunter, 2012](http://aburguetesurf.blogspot.com/2012/08/north-shore-do-litoral-paulista.html) — texto antigo).
- Laje no canto.

**Paisagem**
- Camburi e Camburizinho são divididas por uma **pequena península de pedras**; águas em tons de azul e verde, areias claras; o Rio Camburi encontra o mar em Camburizinho ([Guia da Semana](https://www.guiadasemana.com.br/turismo/noticia/camburi-onde-ficar-atracoes), [Buser](https://www.buser.com.br/destinos/pontos-turisticos/sp/sao-sebastiao/praia-de-camburizinho)).
- Mata Atlântica forte na paisagem; faixa de areia extensa.
- Barcos saem de Camburi para **As Ilhas**, "cartão-postal de São Sebastião" (mesmas fontes). Não encontrei fonte dizendo que elas são visíveis da areia.
- Camburizinho fica à direita de quem olha o mar [memória — não verificado nesta pesquisa].
- A 37 km do centro de São Sebastião e 160 km de São Paulo.

**Cultura e competição**
- Sessões históricas na Laje do Sorriso ([Waves](https://www.waves.com.br/arquivo/sorriso-e-palco-de-evento/)). Nenhum campeonato de circuito encontrado para a praia.

---

## 8. Praia do Félix (Ubatuba)

**Tipo de fundo e de onda**
- Beach break; fundo arenoso ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Sao_Paulo_North_Coast/praia_do_felix), [ondesurfar](https://www.ondesurfar.com/praia/felix-ubatuba)). **Divergência**: "fundo de pedra e areia" no canto esquerdo ([tripmundao](https://tripmundao.com/ubatuba/surf-spots/), [Curta Ubatuba](https://curtaubatuba.com.br/praia/praias/felix)).

**Direção**
- Direita e esquerda ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Sao_Paulo_North_Coast/praia_do_felix)); na prática, o surfe é no **canto esquerdo**, com "esquerdas curtas" ([tripmundao](https://tripmundao.com/ubatuba/surf-spots/)) e "onda à esquerda" ([ondesurfar](https://www.ondesurfar.com/praia/felix-ubatuba)).

**Tamanho e consistência**
- De menos de 1 m até cerca de 2 m ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Sao_Paulo_North_Coast/praia_do_felix)); funciona com sudeste de 1 a 1,5 m ([tripmundao](https://tripmundao.com/ubatuba/surf-spots/)).
- "Bastante exposta, surfe relativamente consistente" ([Surf-forecast](https://www.surf-forecast.com/breaks/Praiado-Felix)).

**Caráter**
- "Oca, potente, divertida"; **curta, menos de 50 m** ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Sao_Paulo_North_Coast/praia_do_felix)).
- "Ondas fortes, de tombo e cavadas" no canto esquerdo ([Costa Norte](https://costanorte.com.br/cidades/ubatuba/praia-do-felix.html)); "ondas tubulares no lado esquerdo, que atraem os surfistas mais experientes; a parte direita tem águas calmas" ([Guia da Semana](https://www.guiadasemana.com.br/turismo/noticia/as-melhores-praias-proximas-a-sao-paulo-para-surfar)).
- **Divergência**: há textos que atribuem ondas mais fortes e correntes de retorno ao canto direito; parecem genéricos.

**Condições ideais**
- Swell de sudeste e leste ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Sao_Paulo_North_Coast/praia_do_felix)); praia orientada a sudeste, melhor na maré baixa ([ondesurfar](https://www.ondesurfar.com/praia/felix-ubatuba)). Vento e época específicos: não encontrados (para Ubatuba em geral: inverno, terral de noroeste).

**Nível e perigos**
- Avançado ([ondesurfar](https://www.ondesurfar.com/praia/felix-ubatuba)); experientes ([Guia do Surf](https://guiadosurf.com.br/praias/)); intermediário ([tripmundao](https://tripmundao.com/ubatuba/surf-spots/)). Mar de tombo; pedra no canto.

**Paisagem**
- **Mata Atlântica densa e preservada**, águas claras, estrutura básica; **muita sombra de árvores** ([Praias no Brasil](https://praiasnobrasil.com.br/praia-do-felix/), [Airial](https://airial.travel/attractions/brazil/praia-do-félix-ZYHVawC1)).
- **Mirante do Félix** na chegada ([Buser](https://www.buser.com.br/destinos/pontos-turisticos/sp/ubatuba/mirante-do-felix)); acesso pela Rio-Santos (BR-101), a cerca de 15 km do centro, entrando por um condomínio com guarita.
- Canto direito com quiosques e mar tranquilo e transparente; piscina natural de um lado e, do lado oposto, a área dos surfistas ([Kayak](https://www.kayak.com.br/news/melhores-praias-de-ubatuba/)).
- Vizinhas: Prainha do Félix (Praia do Português) e Praia das Conchas por trilha.

**Cultura e competição**
- Nada encontrado.

---

## 9. Praia Grande (Ubatuba)

**Tipo de fundo e de onda**
- Beach break com esquerdas e direitas ([Surf-forecast](https://surf-forecast.com/breaks/Praia-Grande_Ubatuba)); "cerca de três picos distintos" ([Surfnerd](https://surfnerd.com/surf-forecast/praia-grande-ubatuba)).

**Direção**
- A onda mais citada: **Baguari, o canto esquerdo**, "esquerda clássica que funciona com swell de sul" ([Surfnerd](https://surfnerd.com/surf-forecast/praia-grande-ubatuba); localização confirmada por anúncio de aula: "Canto esquerdo da praia – Baguari", [Airbnb](https://www.airbnb.ca/experiences/2351553)).
- **Divergência**: com swell de leste, uma fonte manda para o canto direito e outra diz que é o canto esquerdo que fica "perfeito, rápido e tubular"; com sudeste, o meio da praia (⚠ atribuição incerta entre [Wikipédia](https://pt.wikipedia.org/wiki/Praia_Grande_(Ubatuba)), [Curiosidades de Ubatuba](https://www.curiosidadesdeubatuba.com.br/surf-em-ubatuba/), [Vestindo a Alma](https://vestindoaalma.com.br/surf-em-ubatuba-sp/) e [Mare Alta Trips](https://www.marealtatrips.com/post/05-praias-para-surfar-em-ubatuba)).

**Tamanho e consistência**
- **Não encontrei faixa de tamanho em fonte nenhuma.** O Surf-forecast registra que as ondas "costumam ser pequenas demais para um bom surfe" e, ao mesmo tempo, que em agosto há ondulação suficiente em 94% do tempo ([Surf-forecast](https://www.surf-forecast.com/breaks/Praia-Grande_Ubatuba/surf-stats)) — estatística automática, pouco confiável.
- No outono e inverno, ondas altas no canto esquerdo (⚠ mesma atribuição incerta acima).

**Caráter**
- "Praia mais democrática do surfe local": parte central mais suave para iniciantes; os costões recebem ondas maiores (⚠ atribuição incerta: [Nacional Inn](https://blog.nacionalinn.com.br/o-melhor-do-surf-em-ubatuba-praias-e-picos-secretos-para-todos-os-niveis/) ou [Previsão do Tempo Ubatuba](https://previsaodotempoubatuba.com.br/guia-ubatuba/)).
- Baguari: esquerda "longa, manobrável e forte", com crowd intenso, arrebentação distante e correnteza (⚠ atribuição incerta).

**Condições ideais**
- Swell de sul (ideal) ou sudeste com terral de noroeste; todas as marés; outono/inverno ([Surf-forecast](https://surf-forecast.com/breaks/Praia-Grande_Ubatuba)).

**Nível e perigos**
- Todos os níveis; iniciantes no meio. Sede da **Escola Municipal de Surf de Ubatuba** (⚠ atribuição incerta, [Izabel Ubatuba](https://izabelubatuba.com.br/praia-grande/) ou [Sempre Praia](https://semprepraia.com.br/cidade/ubatuba/praia/praia-grande)). Perigos: crowd, correnteza no canto.

**Paisagem**
- **Orla urbanizada de cerca de 2 km, repleta de quiosques**, areia branca ([CVC](https://www.cvc.com.br/dicas-de-viagem/diversos/ubatuba-quando-ir-como-chegar-onde-ficar-melhores-praias/)); "a mais popular e movimentada da região", com barracas e ambulantes ([Melhores Destinos](https://guia.melhoresdestinos.com.br/praia-grande-230-6321-l.html)).
- Fica entre a Praia do Tenório e a Praia das Toninhas; um mirante a separa das Toninhas.
- "A Mata Atlântica nativa foi substituída pela urbanização turística" ([Surfergalaxy](https://surfergalaxy.com/?p=1961)). É a praia mais urbana das cinco paulistas, o que a diferencia visualmente.

**Cultura e competição**
- Nenhum campeonato confirmado na Praia Grande (os de Ubatuba aparecem em Itamambuca e na Vermelha do Centro: [Prefeitura de Ubatuba](https://www.ubatuba.sp.gov.br/noticias/ubatubaprosurfe23out/)).

---

# PARTE 3 — RIO DE JANEIRO

### Contexto comum

- Litoral "bem flat de novembro a fevereiro"; melhora depois; melhores meses julho e agosto ([Gringo-Rio](https://www.gringo-rio.com/about-rio-de-janeiro/weather-in-rio/rio-surf-report/)). Outono e inverno em todas as fichas.
- "A maioria dos beach breaks da cidade funciona melhor de 3 a 8 pés; crowd grande quando está bom" ([Surf-forecast, região](https://www.surf-forecast.com/regions/Rio-de-Janeiro/breaks)).

---

## 10. Arpoador

**Tipo de fundo e de onda**
- Fundo de areia ([SurfConnect](http://v1.surfconnect.com.br/arpoador/)); a pedra organiza um banco de areia extenso ([Surfguru](https://wap.surfguru.com.br/conteudo/swelllhistorico-arpoador-classico-ondas-perfeitas-crowd-e-localismo-2021-05-20-27107.html)). Classificado como point break ([Yeeew](https://www.yeeew.com/listing/south-america/brazil-south/rio-de-janeiro/arpoador)) ou beach break exposto ([Surf-forecast](https://surf-forecast.com/breaks/Arpoador)). Na prática: **point de areia apoiado na pedra**.

**Direção**
- **Esquerda**: "uma das melhores esquerdas do país, longa e manobrável" ([SurfConnect](http://v1.surfconnect.com.br/arpoador/)); "a pedra cria esquerdas estáveis" ([Wikipedia](https://en.wikipedia.org/wiki/Arpoador)).

**Tamanho e consistência**
- "Desde marolas até 3 m consistentes" ([SurfConnect](http://v1.surfconnect.com.br/arpoador/)); até 7–10 pés ([Wikipedia](https://en.wikipedia.org/wiki/Arpoador)); condição ideal de 1,0 a 1,5 m ([Ricosurf](https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/arpoador)).
- "Proporciona boas ondas em todos os tamanhos, segura os dias grandes" ([Ricosurf](https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/arpoador)).

**Caráter** (o dado mais útil para o jogo)
- A esquerda se divide em **duas partes**: "uma primeira mais cheia, que vai desde o drop (atrás da pedra) até o inside, e a segunda, quando a onda chega na bancada, fica mais buraco e rápida, proporcionando boas paredes e junções". Onda fácil de ler e de entrar, **exceto pelo drop atrás da pedra** ([Surfguru](https://wap.surfguru.com.br/conteudo/swelllhistorico-arpoador-classico-ondas-perfeitas-crowd-e-localismo-2021-05-20-27107.html)).
- "Esquerdas ocas de boa qualidade quando as condições se alinham" ([Yeeew](https://www.yeeew.com/listing/south-america/brazil-south/rio-de-janeiro/arpoador)).
- Zona de decolagem pequena ([Rio de Janeiro Trip](https://riodejaneirotrip.com/pt-br/guide/praias/arpoador/)).

**Condições ideais**
- Swell SE e L; vento N e NE; maré seca ([Ricosurf](https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/arpoador), [SurfConnect](http://v1.surfconnect.com.br/arpoador/)). Surf-forecast: sudeste com terral de norte-nordeste; inverno, maio ([Surf-forecast](https://surf-forecast.com/breaks/Arpoador)). **Divergência menor**: uma fonte cita swell de sudoeste ([Surfmarket](https://www.surfmarket.org/it/onde/america/sudamerica/brasil/arpoador)).

**Nível e perigos**
- Intermediário ([Surf-forecast](https://www.surf-forecast.com/breaks/Arpoador/reviews)).
- **Crowd e localismo**: "o maior perigo da onda é a quantidade de gente" ([Surfmarket](https://www.surfmarket.org/it/onde/america/sudamerica/brasil/arpoador)); "crowds ferozes e competitivos" ([Wikipedia](https://en.wikipedia.org/wiki/Arpoador)); "não espere pegar muitas ondas, os locais estão nela o tempo todo" ([Surf-forecast, região](https://www.surf-forecast.com/regions/Rio-de-Janeiro/breaks)); o título do Surfguru já diz "crowd e localismo".
- Pedra no drop.

**Paisagem**
- **Pedra do Arpoador** em um dos extremos da Praia de Ipanema ([BlaBlaCar](https://blog.blablacar.com.br/passeios/arpoador-rj)), o extremo **leste** ([Surf-forecast, região](https://www.surf-forecast.com/regions/Rio-de-Janeiro/breaks)): à esquerda de quem olha o mar [inferência, praia voltada ao sul]. A esquerda nasce na pedra e corre em direção a Ipanema.
- Do alto da pedra, o sol se põe **atrás do Morro Dois Irmãos e da Pedra da Gávea**, e a plateia **aplaude**; vê-se toda a orla de Ipanema e Leblon ([BlaBlaCar](https://blog.blablacar.com.br/passeios/arpoador-rj), [Guia Michelin](https://guide.michelin.com/br/pt_BR/article/news-and-views/um-espetaculo-carioca-chamado-por-do-sol)). Esses morros ficam à direita, no fundo [inferência].
- **Surfe noturno com refletores**: "Poste Monumental de Iluminação para Surf Noturno", modernizado pela RioLuz, com 20 projetores ([Diário do Rio](https://diariodorio.com/rioluz-intensifica-acoes-nas-praias-da-cidade-para-o-inicio-da-operacao-verao-2026/)); citado também por [Ricosurf](https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/arpoador). Em janeiro de 2026 a prefeitura criou regras de uso noturno da área ([Prefeitura do Rio](https://en.prefeitura.rio/conservacao/prefeitura-e-pm-anunciam-operacao-conjunta-e-novas-regras-de-uso-noturno-no-arpoador/)).
- Prédios contornam a praia; a Praia do Diabo fica do outro lado da pedra ([Time Out](https://timeout.com/rio-de-janeiro/attractions/praia-do-diabo), [Ricosurf](https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/praia-do-diabo)).
- Extensão: cerca de 800 m de areia segundo uma fonte ([Buser](https://www.buser.com.br/destinos/pontos-turisticos/rj/rio-de-janeiro/praia-do-arpoador), ⚠ atribuição incerta).

**Cultura e competição**
- **"O berço do surfe brasileiro é o Arpoador"** (Rico de Souza, [Bafafá](https://bafafa.com.br/mais-coisas/entrevistas/rico-de-souza-o-berco-do-surf-brasileiro-e-o-arpoador)). Nome vem dos caçadores que "arpoavam" baleias da pedra ([ESPN](https://www.espn.com.br/surfe/artigo/_/id/6090442/que-onda-e-essa-arpoador-o-canto-de-encontros-da-natureza-e-da-cidade), ⚠ atribuição incerta com [O Prelo](https://oprelo.ioerj.com.br/2021/06/25/arpoador-canto-de-encontros/)).
- Anos 1950–60: Jorge Paulo Lemann, Laport, Paulo Bebiano e Arduíno, "reis do Pontão do Arpoador" ([Waves, Museu do Surfe](https://waves.com.br/colunas/palanque-movel/jorge-paulo-lemann-o-arpoador/)).
- **Waimea 5000** (1976–1982): primeiro campeonato internacional de surfe no Brasil, etapa do primeiro circuito mundial (IPS), no Arpoador. Em 1976 **Pepê Lopes** venceu Jeff Crawford, primeira vitória brasileira no circuito, e ganhou convite para o Pipe Masters; em 1977 Daniel Friedman venceu Pepê ([Waves](https://www.waves.com.br/colunas/museu-do-surf/museu-do-surfe-arpex-recebe-waimea-5000/), [Datasurfe](http://www.datasurfe.com.br/2008/11/1976-ips-09-waimea-5000.html), [SciELO](https://www.scielo.br/j/his/a/T5TWrGpS4fbQFNd5pwnSbNJ/), [Wikipédia, Pepê](https://pt.wikipedia.org/wiki/Pedro_Paulo_Guise_Carneiro_Lopes)). Datas: 7 de agosto (Waves) ou 8–9 de agosto (Datasurfe).
- Apelidos: "Arpex" (título da coluna da Waves) e "Pontão".

---

## 11. Prainha

**Tipo de fundo e de onda**
- Beach break de areia com fundo que "muda constantemente" ([Rio Surf Page](http://riosurfpage.com.br/?page_id=181)); "beach e reef break" segundo o [Surf-forecast](https://www.surf-forecast.com/breaks/Prainha-3) (texto possivelmente misturado com outras Prainhas).

**Direção**
- **Canto esquerdo**: fundo mais regular, ondas para os dois lados. **Canto direito**: ondas só para a direita. No meio "vale tudo" ([Rio Surf Page](http://riosurfpage.com.br/?page_id=181)).
- "Picos de praia ocos e potentes, esquerdas dominantes" (⚠ atribuição incerta; candidato: [Surfnerd](https://www.surfnerd.com/surf-forecast/prainha-rio-de-janeiro)); "o canto direito oferece ondas perfeitas e constantes" ([Surfguru](https://surfguru.com.br/news/27905)). Sem consenso sobre o lado dominante.

**Tamanho e consistência**
- Suporta de 0,5 a 3 m ([Rio Surf Page](http://riosurfpage.com.br/?page_id=181)); ideal 1,0 a 1,5 m no canto direito ([Ricosurf](https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/prainha-canto-direito)); 4–6 pés em dia de campeonato ([WSL](https://www.worldsurfleague.com/posts/503429/top-seeds-light-up-prainha-at-the-layback-pro-in-rio-de-janeiro)).
- "Geralmente uma aposta segura", mas "verão quase sempre flat" ([Surf-forecast](https://www.surf-forecast.com/breaks/Prainha-3)); "o pico mais consistente do Rio" ([Guia Rio](https://guiario.net/melhores-praias-para-surfar-rio-2026/)).

**Caráter**
- "Fortes, rápidas e tubulares em qualquer tamanho; em dias grandes formam tubos" ([Camsurf](https://www.camsurf.com.br/praia/prainha-rio-de-janeiro-rj), ⚠ atribuição incerta).
- "Fecha em swells muito grandes" ([Longboard Paradise](https://longboardparadise.com.br/blog/surfar-no-rio-de-janeiro-guia-completo)).
- "O mar costuma ser bravo" ([Viaje na Viagem](https://www.viajenaviagem.com/destino/rio-de-janeiro/praias/)).

**Condições ideais**
- Swell: qualquer; melhor sul ou sudoeste ([Rio Surf Page](http://riosurfpage.com.br/?page_id=181)); S, SE, L ([Ricosurf](https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/prainha-canto-direito)).
- Vento: **sudoeste fraco ou médio, "que bate no morro e entra de terral"** ([Rio Surf Page](http://riosurfpage.com.br/?page_id=181)) — detalhe local curioso; noroeste ([Surf-forecast](https://www.surf-forecast.com/breaks/Prainha-3)); NE e SO ([Ricosurf](https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/prainha-canto-direito)).
- Maré enchendo ([Ricosurf](https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/prainha-canto-direito)). Época: abril a outubro.

**Nível e perigos**
- "Local preferido da elite do surf carioca"; "bom para iniciantes quando pequeno" ([Rio Surf Page](http://riosurfpage.com.br/?page_id=181)).
- Crowd certo no fim de semana; localismo e correntezas ([Surf-forecast](https://www.surf-forecast.com/breaks/Prainha-3)); estacionamento lota antes das 8 h ([Guia Rio](https://guiario.net/melhores-praias-para-surfar-rio-2026/)).

**Paisagem**
- "Enseada cercada de Mata Atlântica, para muitos a onda mais bonita do Rio" ([Longboard Paradise](https://longboardparadise.com.br/blog/surfar-no-rio-de-janeiro-guia-completo)).
- **Parque Natural Municipal da Prainha** (2001): relevo em forma de **anfiteatro** coberto de Mata Atlântica, 147 ha, água verde-esmeralda, mirantes e trilhas ([Riotur](https://riotur.rio/que_fazer/parque-natural-municipal-da-prainha/)). Avaliações de visitantes citam macacos nas trilhas (⚠ atribuição incerta). Outra fonte dá área bem menor para o parque, cerca de 51 ha (divergência).
- A turma do surfe fica no lado esquerdo, perto do quiosque Soul Prainha; famílias no canto direito ([Viaje na Viagem](https://www.viajenaviagem.com/destino/rio-de-janeiro/praias/)).
- Comprimento da praia: não encontrado.

**Cultura e competição**
- **LayBack Pro Prainha** (WSL QS 1000): a edição de 2022 foi o primeiro QS no Rio em 11 anos; houve segunda edição em 2023. Summer Macedo e João Chianca venceram uma delas, provavelmente a de 2022 [inferência pela numeração do post] ([WSL](https://worldsurfleague.com/posts/503533/summer-macedo-and-jo-o-chianca-win-the-layback-pro-rio), [WSL](https://www.worldsurfleague.com/posts/503322/action-begins-at-the-layback-pro-qs-1000-in-rio-de-janeiro)). A WSL chama o lugar de "santuário ecológico da Prainha".

---

## 12. Grumari

**Tipo de fundo e de onda**
- Beach break exposto, fundo de areia ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Rio_de_Janeiro_City/grumari), [Surf-forecast](https://www.surf-forecast.com/breaks/Grumari)).

**Direção**
- Direita e esquerda. "No meio o fundo muda constantemente; **no canto direito o fundo é constante, formando um pico de direitas**" ([Rio Surf Page](https://riosurfpage.com.br/?page_id=179)).

**Tamanho e consistência**
- 0,5 a 3 m surfáveis ([Rio Surf Page](https://riosurfpage.com.br/?page_id=179)). "Segura bem swells maiores" ([Longboard Paradise](https://longboardparadise.com.br/blog/surfar-no-rio-de-janeiro-guia-completo)). Razoavelmente consistente ([Surf-forecast](https://www.surf-forecast.com/breaks/Grumari)).

**Caráter**
- **"Ondas muito fortes; mar geralmente perigoso, com correntezas"** ([Rio Surf Page](https://riosurfpage.com.br/?page_id=179)).
- "Veloz", comprimento normal de até 50 m, "clássico regional" ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Rio_de_Janeiro_City/grumari)); "punchy and fast" ([Sacred Treks](https://www.sacredtreks.com/surfing-rio-de-janeiro/), ⚠ atribuição incerta).
- **Divergência**: "ondas longas e manobráveis" ([Top5 Rio](https://www.top5rio.com.br/pt-BR/esporte-e-bem-estar/picos-do-surf)).

**Condições ideais**
- Swell: pequeno, qualquer direção; médio ou grande, só sul/sudoeste. Vento: noroeste ou oeste ([Rio Surf Page](https://riosurfpage.com.br/?page_id=179)). Surf-forecast: sul-sudoeste com terral norte-noroeste; outono ([Surf-forecast](https://www.surf-forecast.com/breaks/Grumari)). Todas as marés ([Lineup Experience](https://www.lineup-experience.com/surf-spots/brazil/rio-de-janeiro/grumari), ⚠ atribuição incerta).

**Nível e perigos**
- Surfistas com experiência ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Rio_de_Janeiro_City/grumari)); intermediário e avançado. Perigos: correntezas, isolamento, pouca infraestrutura ([Time Out](https://www.timeout.com/pt/rio-de-janeiro/atraccoes/praia-de-grumari)).
- "Mais aberta e menos disputada" que a Prainha ([Longboard Paradise](https://longboardparadise.com.br/blog/surfar-no-rio-de-janeiro-guia-completo)).

**Paisagem**
- "Praia selvagem": área de preservação onde **construções são proibidas**; faixa de areia de mais de 2,5 km ([Time Out](https://www.timeout.com/pt/rio-de-janeiro/atraccoes/praia-de-grumari)); "morros verdes, e não torres de apartamentos, atrás da areia" ([Beaches for Kings](https://beachesforkings.pages.dev/rio-de-janeiro/grumari/), nível C).
- Parque Natural Municipal de Grumari (2001), **restinga** e Mata Atlântica ([Around Us](https://aroundus.com/p/4298672-praia-do-grumari)); tombada como Monumento Natural nos anos 1980 ([UERJ](https://www.e-publicacoes.uerj.br/ric/article/download/22227/19131/85369)).
- **Cor da areia — divergência**: "areias avermelhadas" ([Fodor's](https://fodors.fodors.com/world/south-america/brazil/rio-de-janeiro/things-to-do/sights/reviews/praia-de-grumari-155944), ⚠ atribuição incerta), repetido por um agregador de baixa qualidade; "vários quilômetros de areia branca" ([HuffPost](https://www.huffpost.com/entry/beyond-ipanema-and-copaca_n_9518502)) e "areia branca e fina" (Komoot; URL da página não isolada nesta pesquisa). Precisa de foto de referência.

**Cultura e competição**
- **Etapa do CT de 2016 (Oi Rio Pro)**: depois que ressacas danificaram a estrutura do Postinho, na Barra, a WSL transferiu a competição principal para Grumari, que já era o plano B; evento de 10 a 21 de maio ([WSL](https://worldsurfleague.com/posts/201645/grumari-becomes-primary-location), [IstoÉ](https://istoe.com.br/ressacas-mudam-o-local-da-etapa-do-rio-do-circuito-mundial-de-surfe)). Campeão de 2016: John John Florence ([Wikipedia](https://en.wikipedia.org/wiki/Oi_Rio_Pro_2016)).

---

## 13. Praia da Macumba

**Tipo de fundo e de onda**
- Beach break de fundo de areia, com picos que mudam ao longo do ano ([Longboard Paradise](https://longboardparadise.com.br/praia-da-macumba), [mondo.surf](https://www.mondo.surf/surf-spot/praia-da-macumba/guide/12681)).

**Direção**
- Esquerda e direita. "A esquerda do lado do Pontal é mais funda e boa para longboard" ([mondo.surf](https://www.mondo.surf/surf-spot/praia-da-macumba/guide/12681)). Pranchinha no canto esquerdo com maré baixa ([Welcome Surf Trips](https://blog.welcomesurftrips.com.br/surfe-na-zona-oeste-do-rio-de-janeiro/), ⚠ atribuição incerta).

**Tamanho e consistência**
- Cerca de 1 a 3 m (⚠ atribuição incerta; candidato: [mondo.surf](https://www.mondo.surf/surf-spot/praia-da-macumba/guide/12681)); "do peito a duas vezes a altura; longboard quando menor" ([Yeeew](https://www.yeeew.com/?p=12564)); cerca de 2 m no Rio Surf Festival 2024 ([Gazeta Esportiva](https://www.gazetaesportiva.com/?p=3526996)).
- "Funciona com quase todas as direções de swell, uma das praias mais constantes da cidade" ([Longboard Paradise](https://longboardparadise.com.br/praia-da-macumba)); ondas o ano todo ([Wikipedia](https://en.wikipedia.org/wiki/Recreio_dos_Bandeirantes)).

**Caráter**
- **"Ondas longas e cheias"**, boas para manobras o ano todo ([Surfguru](https://surfguru.com.br/news/27905)); "as ondas não fecham" (outro guia, ⚠ atribuição incerta); "parede rolante que quebra de forma suave" ([SwellArchive](https://www.swellarchive.com/brazil/praiadamacumba/)); "paredes longas e suaves" com mar pequeno, picos exigentes com swell maior ([Longboard Paradise](https://longboardparadise.com.br/praia-da-macumba)).
- "Não é muito potente, exceto quando fica realmente grande; boa para longboards" (comentário no [WannaSurf](https://en.wannasurf.com/spot/South_America/Brazil/Rio_de_Janeiro_City/praia_da_macumba)). **Divergência**: a ficha "Macumba (Curvão)" do WannaSurf marca "potente, seção curta" ([WannaSurf PT](https://pt.wannasurf.com/spot/South_America/Brazil/Rio_de_Janeiro_City/macumba__curvo_)) — provavelmente outro trecho da praia.
- "A melhor onda de longboard perto do Rio" (legenda de foto, [Surf-forecast](https://www.surf-forecast.com/photos/22005), ⚠ atribuição incerta).

**Condições ideais**
- Swell S, SE, SO; vento N, NO, NE (comuns de manhã); maré baixa a média; maio a agosto ([Surf-forecast](https://www.surf-forecast.com/breaks/Praia-Da-Macumba), [mondo.surf](https://www.mondo.surf/surf-spot/praia-da-macumba/guide/12681), [SwellArchive](https://www.swellarchive.com/brazil/praiadamacumba/)). O [SurfSpots.co](https://www.surfspots.co/spot/praia-da-macumba) lista ventos de sul como ideais — contradiz todas as outras; ignorado.

**Nível e perigos**
- Iniciantes e longboarders; canto leste protegido, perto do Pontal, é o mais calmo ([Tripadvisor](https://www.tripadvisor.com/Attraction_Review-g303506-d553704-Reviews-Praia_da_Macumba-Rio_de_Janeiro_State_of_Rio_de_Janeiro.html)); "quanto mais perto da pedra, menos revoltas são as águas" ([Time Out](https://www.timeout.com/pt/rio-de-janeiro/atraccoes/praia-da-macumba)).
- Costuma ficar cheia ([Surfnerd](https://www.surfnerd.com/surf-forecast/praia-da-macumba)). Ressacas: em maio de 2026 uma ressaca danificou o calçadão ([Metrópoles](https://www.metropoles.com/brasil/rio-ressaca-calcadao-praia-macumba)).

**Paisagem**
- Também chamada Praia do Pontal de Sernambetiba; vai **do Pontal ao Canal de Sernambetiba**; o nome vem das oferendas de umbanda e candomblé a Iemanjá ([IBGE](https://biblioteca.ibge.gov.br/index.php/biblioteca-catalogo?view=detalhes&id=440628)). Cerca de 1,3 km ([RioTravel](https://www.riotravel.net/rio-de-janeiro/macumba-beach-39/beaches)).
- **Pedra do Pontal**: pequena ilha ligada ao continente por uma faixa estreita de areia que some na maré alta; na maré baixa dá para subir ([WikiRio](https://www.wikirio.com.br/Praia_da_Macumba)). Fica no canto leste: à esquerda de quem olha o mar [inferência].
- Calçadão e prédios ao fundo ([Time Out](https://www.timeout.com/pt/rio-de-janeiro/atraccoes/praia-da-macumba)); camping do CCB a 100 jardas do pico ([WannaSurf](https://en.wannasurf.com/spot/South_America/Brazil/Rio_de_Janeiro_City/praia_da_macumba)).
- Fica entre o Recreio e a Prainha ([Longboard Paradise](https://longboardparadise.com.br/praia-da-macumba)); os morros da Prainha ficam à direita [inferência].

**Cultura e competição**
- "Paraíso dos longboarders" ([Wikipedia](https://en.wikipedia.org/wiki/Recreio_dos_Bandeirantes)); "reduto de surfistas e longboarders" ([Time Out](https://www.timeout.com/pt/rio-de-janeiro/atraccoes/praia-da-macumba)).
- Rio Surf Festival 2024, com categorias de longboard masculino, feminino e progressivo ([Gazeta Esportiva](https://www.gazetaesportiva.com/?p=3526996)).

---

## 14. Saquarema — Itaúna

**Tipo de fundo e de onda**
- "Laje de pedra na ponta leste que retém a areia" e forma os bancos ([Surfline, Spot Check](https://www.surfline.com/surf-news/spot-check-saquarema/54108)); point break ([Surf-forecast](https://www.surf-forecast.com/breaks/Itauna)). "Quando pequeno, comporta-se como beach break com direitas e esquerdas; quando o swell cresce, vira um **longo point de esquerda**" ([Surfline, Mechanics](https://www.surfline.com/surf-news/mechanics-saquarema-brazil-breaking-down-itauna-barrinha/23440)).

**Direção**
- **Esquerda** no Point de Itaúna: "predominantemente uma esquerda com **múltiplas seções de tubo e de aéreo**" ([Surfline](https://www.surfline.com/surf-news/spot-check-saquarema/54108)); "quebra em linhas paralelas desde detrás da laje até o meio da praia" ([Powerlight](https://powerlight.com.br/picos-de-surf-saquarema/)).
- **Direita** na **Barrinha**, no canto oposto: "direita grande e tubular" junto ao quebra-mar e ao canal da lagoa ([Waves](https://www.waves.com.br/noticias/rio-de-janeiro-conheca-ondas-do-interior/), [Ricosurf](https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/saquarema-barrinha)). A própria WSL já transferiu baterias para lá ([WSL](https://www.worldsurfleague.com/posts/325009/battlefield-shifts-to-barrinha-at-oi-rio-pro)).

**Tamanho e consistência**
- 2 a 12 pés (0,5 a 4 m) ([pranchanova](https://pranchanova.com/conteudo/surf-em-saquarema/)); "lendário pico que segura grandes ondulações" ([Terra](https://www.terra.com.br/esportes/saquarema-como-nasceu-o-maracana-do-surfe,cfb9d269ed4b677ff17f966d839b48d657gubyfn.html)); modelo de previsão calibra de 2 pés até cerca de 13 pés de face ([piermonkey](https://piermonkey.com/spot/saquarema-itauna-br/how-it-works), nível C).
- Um site fala em "faces de mais de 10 metros" ([powerlight](https://powerlight.com.br/picos-de-surf-saquarema/), ⚠ atribuição incerta) — exagero evidente, descartado.
- "O Point é a opção mais consistente da região" ([Inherent Bummer](https://www.inherentbummer.com/home/the-inherent-bummer-guide-saquarema-brazil)); quebra o ano todo, melhor no outono e inverno ([Surfline](https://www.surfline.com/surf-report/saquarema/5842041f4e65fad6a7708ce9/spot-guide)).

**Caráter**
- "Esquerdas com bastante energia"; "requer experiência e bom preparo físico" (⚠ atribuição incerta, guias de Saquarema).
- "Ondas de mais de 200 m de extensão para a esquerda" ([pranchanova](https://pranchanova.com/conteudo/surf-em-saquarema/)); "com 6 pés ou mais, esquerda rápida, oca e longa, com correnteza, repuxo na maré alta e pedras perto do drop" ([piermonkey](https://piermonkey.com/spot/saquarema-itauna-br/how-it-works), nível C).
- No meio da praia, beach break típico com vários picos ([Inherent Bummer](https://www.inherentbummer.com/home/the-inherent-bummer-guide-saquarema-brazil)).

**Condições ideais**
- Point: swell de leste e sudeste com vento norte (Raoni, em [Surfline](https://www.surfline.com/surf-news/spot-check-saquarema/54108)); sudeste com nordeste fraco ([Powerlight](https://powerlight.com.br/picos-de-surf-saquarema/)); swells maiores de L-SE a S ([Surfline, Mechanics](https://www.surfline.com/surf-news/mechanics-saquarema-brazil-breaking-down-itauna-barrinha/23440)).
- Barrinha: swell de sudoeste a sul-sudoeste, grande (faces acima de 8 pés), com vento norte ([Surfline](https://www.surfline.com/surf-news/spot-check-saquarema/54108)).
- Faixa boa: 1,0–1,8 m com terral N/NO ([zealzag](https://www.zealzag.com/blog/surfing-saquarema-itauna-beach-guide-brazil), nível C). Maré: não encontrada de forma confiável.

**Nível e perigos**
- Mínimo intermediário ([Surfsphere](https://surfsphere.com/surf-spot/saquarema-itauna-beach-rio-de-janeiro/)); experiente quando grande.
- Pedras submersas, correnteza, crowd ([Surf-forecast](https://www.surf-forecast.com/breaks/Itauna)).

**Paisagem**
- Geografia (o ponto mais importante para a arte): a **laje e o costão do Point ficam na ponta leste**, que abriga do vento leste; o **quebra-mar e o morro ficam na ponta oeste**, junto à Barrinha, onde o canal liga o mar à lagoa ([Surfline, Mechanics](https://www.surfline.com/surf-news/mechanics-saquarema-brazil-breaking-down-itauna-barrinha/23440), [Surfline, guia](https://www.surfline.com/surf-report/saquarema/5842041f4e65fad6a7708ce9/spot-guide)). Terra e Olympics confirmam: "canto esquerdo, o Point de Itaúna", com "uma grande pedra no canto esquerdo" ([Terra](https://www.terra.com.br/esportes/saquarema-como-nasceu-o-maracana-do-surfe,cfb9d269ed4b677ff17f966d839b48d657gubyfn.html), [Olympics](https://www.olympics.com/pt/noticias/por-que-saquarema-maracana-do-surfe)).
- **Igreja de Nossa Senhora de Nazareth**: silhueta **branca** no alto de um promontório rochoso, entre a Praia da Vila e Itaúna, perto da entrada da lagoa, com vista para o mar e a lagoa ([Trip.com](https://www.trip.com/travel-guide/attraction/saquarema/igreja-de-nossa-senhora-de-nazareth-38623509/), [Routard](https://www.routard.com/fr/guide/ameriques/bresil/etat-de-rio-de-janeiro/saquarema), [Lonely Planet](https://www.lonelyplanet.com/brazil/saquarema/attractions/ns-de-nazare/a/poi-sig/507340/363241)). Logo: fica no **extremo direito (oeste)** de quem olha o mar em Itaúna, do lado oposto ao Point [inferência a partir das fontes acima].
- **Divergência**: [pranchanova](https://pranchanova.com/conteudo/surf-em-saquarema/) e [piermonkey](https://piermonkey.com/spot/saquarema-itauna-br/how-it-works) põem a esquerda principal "logo abaixo da igreja". Contraria Surfline, Terra e Olympics; parece confusão com o pico da Praia da Vila ("Pipe Vila", sob a igreja). Fico com as fontes de nível A.
- Datas da igreja: construção em 1662 por jesuítas, reformas em 1820, edifício atual de 1837; a devoção começa em 1630 (fontes divergentes: [Guia da Semana](https://www.guiadasemana.com.br/rio-de-janeiro/turismo/estabelecimento/igreja-nossa-senhora-de-nazareth), [Wikimedia](https://en.wikipedia.com/wiki/File:Vista_de_Saquarema_-_Igreja_Nossa_Senhora_de_Nazareth.jpg), Lonely Planet).
- Restinga atrás da areia, protegida em programa da WSL ([Máquina do Esporte](https://maquinadoesporte.com.br/wsl/wsl-amplia-protecao-da-restinga-em-saquarema-apos-vivo-rio-pro-2026/)); "falésias que servem de arquibancada natural" (⚠ atribuição incerta). Bandeira Azul na temporada 2026–2027 e 103 km do Rio, segundo o título de uma matéria ([Tupi](https://www.tupi.fm/entretenimento/chamada-de-maracana-do-surfe-a-praia-desta-cidade-a-103-km-do-rio-puxa-uma-lista-de-4-praias-com-bandeira-azul-na-temporada-2026-2027/)).
- Extensão da praia e distância Point–igreja: não encontradas.

**Cultura e competição**
- **"Maracanã do surfe"** ([Olympics](https://www.olympics.com/pt/noticias/por-que-saquarema-maracana-do-surfe), [Terra](https://www.terra.com.br/esportes/saquarema-como-nasceu-o-maracana-do-surfe,cfb9d269ed4b677ff17f966d839b48d657gubyfn.html), [Red Bull](https://www.redbull.com/ca-en/spot-check-saquarema-brazil)). Origem exata do apelido: não documentada nas fontes.
- Festivais de surfe em Itaúna desde os anos 1970, segundo a prefeitura de Saquarema conforme o resumo da busca (⚠ URL não isolada; candidata: [Wikipedia](https://en.wikipedia.org/wiki/Saquarema)); em 1976, uma das primeiras competições internacionais do país (fonte de turismo local, não confirmada em nível A).
- **Etapa brasileira do CT da WSL** desde 2017, depois de seis anos no Postinho, na Barra ([Lance](https://www.lance.com.br/mais-esportes/saquarema-tem-balanco-positivo-de-etapa-do-circuito-mundial-de-surfe.html), [WSL](https://www.worldsurfleague.com/posts/250860/tour-stars-excited-for-oi-rio-pros-move-to-saqurema)).
- Campeões encontrados: 2017 Adriano de Souza ([Lance](https://www.lance.com.br/mais-esportes/adriano-souza-campeao-invicto-rio-pro.html)); 2018 Filipe Toledo ([Wikipedia](https://en.wikipedia.org/wiki/Oi_Rio_Pro_2018)); 2022 Filipe Toledo, "tetra" da etapa, final contra Samuel Pupo ([A Gazeta](https://www.agazeta.com.br/mais-esportes/filipe-toledo-leva-o-tetra-da-etapa-de-saquarema-do-rio-pro-0622); ⚠ o ano foi deduzido do sufixo "0622" da URL e de uma menção da Red Bull; outra matéria de 2022 fala em "bicampeonato", o que não fecha); 2023 Yago Dora ([WSL](https://www.worldsurfleague.com/events/2026/ct/440/vivo-rio-pro/main)); 2024 Italo Ferreira sobre Yago Dora ([Wikipedia](https://en.wikipedia.org/wiki/%C3%8Dtalo_Ferreira), [Red Bull](https://www.redbull.com/ca-en/spot-check-saquarema-brazil)); 2025 Cole Houshmand e Molly Picklum ([Wikiwand](https://www.wikiwand.com/en/articles/Rio_Pro), ⚠ deduzido de "campeões mais recentes" em página que pode estar desatualizada); **2026 Yago Dora e Sawyer Lindblad**, VIVO Rio Pro, 19 a 27 de junho, 6ª etapa do CT ([WSL](https://www.worldsurfleague.com/events/2026/ct/440/vivo-rio-pro/main)).
- Edição de 2025 movimentou cerca de R$ 179 milhões ([Jornal do Comércio](https://www.jornaldocomercio.com/esportes/2025/08/1213811-etapa-do-brasil-do-mundial-de-surfe-bate-recorde-e-movimenta-rs-179-mi-em-saquarema.html)).
- Títulos: Capital Estadual do Surfe (Lei 7.527/17, via [Correio da Manhã](https://www.correiodamanha.com.br/estado-do-rio/norte-noroeste/2026/06/295588-maracana-do-surfe-o-esporte-que-impacta-a-economia-de-saquarema.html)); "Capital Nacional do Surfe" ainda é projeto de lei (PL 2.173/2019, [Senado](https://www25.senado.leg.br/web/atividade/materias/-/materia/139564)).
- Saquarema Surf Festival, com longboard em Itaúna ([WSL](https://www.worldsurfleague.com/posts/492717/the-saquarema-surf-festival-kicks-off-with-day-of-epic-longboarding)).
- "Raoni", citado pela Surfline, é Raoni Monteiro, surfista de Saquarema [memória — não verificado nesta pesquisa].

---

# PARTE 4 — TRADUÇÃO PARA O JOGO

> **Aviso**: os números abaixo são **tradução de design, não dado científico**. São a minha leitura das fichas, numa escala relativa entre estes 14 picos, para que cada praia jogue diferente. Onde a pesquisa diverge, escolhi a versão que dá mais identidade ao pico e registrei a escolha nas justificativas.

**Escalas (1–5)**
- **Velocidade de quebra**: 1 = onda cheia, sobra tempo; 5 = corre muito, exige velocidade máxima.
- **Cavada/tubular**: 1 = gorda; 5 = tubo quadrado.
- **Potência**: 1 = fraca; 5 = muito forte.
- **Comprimento**: 1 = menos de 50 m; 5 = 200 m ou mais.
- **Variabilidade/closeout**: 1 = previsível (laje, point); 5 = bancos mudando e seções fechando.
- **Dificuldade**: 1 = iniciante; 5 = profissional.

| Pico | Direção predominante | Altura no jogo (m) | Vel. | Tub. | Pot. | Comp. | Var. | Dif. | Assinatura | Luz sugerida | Cenário obrigatório |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Cacimba do Padre | E ~70% / D ~30% | 1,5–3,5 (clássico até ~4,5) | 5 | 5 | 5 | 2 | 4 | 5 | Tubo de esquerda curto, pesado e rápido sob os Dois Irmãos: entuba ou é esmagado | Fim de tarde, sol baixo sobre o mar, contraluz nos morros | Morro Dois Irmãos à esquerda; areia clara larga; água turquesa; vegetação, sem prédios |
| Boldró | Ambas ~50/50 | 1,0–3,0 | 5 | 5 | 4 | 3 | 2 | 5 | Laje rasa de coral que só funciona na maré seca: tubo para os dois lados, erro custa caro | Pôr do sol | Forte São Pedro do Boldró na falésia; recife e piscinas expostos; Morro do Pico à direita, Dois Irmãos à esquerda |
| Praia do Bode | D ~65% / E ~35% | 1,0–2,5 | 4 | 4 | 3 | 4 | 2 | 4 | A direita "de régua" de Noronha: menos bruta que a Cacimba, mais perfeita e mais longa | Fim da manhã, sol alto, água transparente | Pedra do Bode; piscinas naturais; praia pequena; Dois Irmãos ao longe |
| Conceição | Ambas ~50/50 | 0,6–2,4 | 3 | 2 | 2 | 3 | 4 | 2 | Porta de entrada de Noronha: beach break amigável; passou de 2,4 m, fecha | Manhã clara | Morro do Pico à esquerda; faixa larga de areia; banhistas |
| Maresias | Ambas ~50/50 | 1,0–3,0 | 5 | 5 | 5 | 2 | 4 | 4 | Beach break de alta performance: picos triangulares, tubo rápido e junção — o quintal do Medina | Manhã de outono com terral | Serra do Mar com Mata Atlântica; 5 km de areia branca; Canto do Moreira à direita |
| Itamambuca | D ~65% / E ~35% | 0,5–2,5 | 3 | 3 | 4 | 4 | 2 | 3 | A direita longa da boca do rio: parede para manobra atrás de manobra | Amanhecer, névoa na mata | Foz do rio e pedra no canto direito; mata densa até a areia; montanhas; sem prédios |
| Camburi | Ambas ~50/50 | 1,2–3,0 | 5 | 4 | 4 | 2 | 4 | 4 | Onda triangular que dobra de tamanho em cima da laje do canto: rápida, cavada e disputada | Fim de tarde de inverno | Laje no canto esquerdo; península de pedras e foz do rio (Camburizinho); Mata Atlântica |
| Praia do Félix | E ~70% / D ~30% | 0,8–2,0 | 4 | 4 | 4 | 1 | 3 | 4 | Esquerda curta e cavada "de tombo" num anfiteatro de mata: tudo ou nada em segundos | Meio do dia, luz filtrada pelas árvores | Árvores sombreando a areia; costões; canto direito calmo e transparente; mirante no alto |
| Praia Grande (Ubatuba) | Ambas; E ~55% | 0,5–1,8 | 2 | 2 | 2 | 3 | 3 | 2 | A praia-escola de Ubatuba: três picos, onda para todo nível, orla cheia | Tarde ensolarada de verão | Orla urbanizada com quiosques; guarda-sóis; morros nas pontas; Baguari à esquerda |
| Arpoador | E ~90% | 0,5–2,5 (até 3) | 3 | 3 | 3 | 4 | 2 | 3 | A esquerda da pedra: drop atrás do Pontão, seção cheia para carvar, seção final rápida e cavada | Pôr do sol com aplausos, ou noite sob refletores | Pedra do Arpoador à esquerda com plateia; Dois Irmãos e Pedra da Gávea ao fundo à direita; prédios de Ipanema; refletores |
| Prainha | Ambas ~50/50 | 0,5–3,0 | 4 | 4 | 4 | 3 | 4 | 4 | Enseada-anfiteatro de mata: ondas fortes e tubulares para os dois lados, e a elite carioca em cada série | Manhã cedo com terral | Morros com Mata Atlântica dos dois lados; sem prédios; água verde-esmeralda; quiosque |
| Grumari | Ambas ~50/50; direitas no canto direito | 0,5–3,0 | 4 | 3 | 5 | 2 | 5 | 4 | Praia selvagem e aberta: beach break forte, imprevisível e com correnteza | Tarde dourada ou dia de ressaca com névoa salina | 2,5 km de areia sem construções; restinga; morros verdes |
| Praia da Macumba | Ambas; E ~55% | 0,5–2,0 (até 3) | 1 | 1 | 2 | 5 | 2 | 1 | O paraíso do longboard: paredes longas e cheias que não fecham | Fim de tarde, luz lateral quente | Pedra do Pontal à esquerda; calçadão e prédios do Recreio; morros à direita |
| Itaúna (Saquarema) | E ~75% / D ~25% | 1,0–4,0 | 4 | 4 | 5 | 5 | 3 | 5 | O Maracanã do surfe: esquerda longa e poderosa que nasce na laje, com seções de tubo e de aéreo, diante da arquibancada | Manhã de inverno (junho), céu limpo | Laje e costão do Point à esquerda; igreja branca no morro no extremo direito; restinga; estrutura de campeonato e multidão |

## Justificativas (uma linha por número)

**1. Cacimba do Padre**
- Direção E ~70%: WannaSurf, Golfinho Rotador e Surfnerd apontam a esquerda; Nomad e World Beach Guide registram direitas — mantidas como minoria.
- Altura 1,5–3,5 m: WannaSurf começa em 1,0–1,5 m e segura 3 m+; clássicos de 10–15 pés (Golfinho, Pousada Marina).
- Velocidade 5: "rápida" (WannaSurf).
- Tubular 5: "maior sessão de tubos do Brasil", "completamente oca" (Golfinho).
- Potência 5: "muito potente" (WannaSurf), "tubulares e fortes" (Pousada Marina).
- Comprimento 2: "curta, menos de 50 m" (WannaSurf); dou 2 e não 1 porque quebra de uma bancada de fora até o inside (Yeeew).
- Variabilidade 4: beach break de areia; não é laje fixa. Sem fonte direta sobre closeout — nota parcialmente inferida.
- Dificuldade 5: "exige alto nível técnico em dia grande" (WannaSurf); palco de QS 5000/6000.

**2. Boldró**
- Direção 50/50: WannaSurf e Golfinho dizem "direita e esquerda"; só a Pousada Marina prioriza esquerdas.
- Altura 1,0–3,0 m: "tubos de 3 a 10 pés" (atribuição incerta).
- Velocidade 5: "veloz" (WannaSurf).
- Tubular 5: "oca" (WannaSurf), "tubos" nos guias.
- Potência 4: "com potência" (WannaSurf), "bem pesada e forte" (Duke Surf); deixo abaixo da Cacimba por ser menor.
- Comprimento 3: "até cerca de 100 m" (Yeeew).
- Variabilidade 2: recife, portanto previsível; a variável é a maré (só baixa).
- Dificuldade 5: "só profissionais ou kamikazes" (WannaSurf) e fundo raso de coral; Tripbase discorda.

**3. Praia do Bode**
- Direção D ~65%: Golfinho Rotador e Pousada Marina dizem direita; WannaSurf diz esquerda; mywavefinder, as duas.
- Altura 1,0–2,5 m: "3 a 8 pés" (Pousada Marina).
- Velocidade 4: laje com "tubos quadrados"; um degrau abaixo da Cacimba por ser "menos forte".
- Tubular 4: "tubos quadrados e perfeitos" (atribuição incerta).
- Potência 3: "um pouco menor e menos forte" que a Cacimba (Golfinho).
- Comprimento 4: "mais perfeita e mais longa" (Golfinho); mywavefinder diz "curta" — escolhi a fonte local.
- Variabilidade 2: laje.
- Dificuldade 4: "experientes" (WannaSurf) contra "intermediário" (mywavefinder).

**4. Conceição**
- Direção 50/50: WannaSurf e Golfinho.
- Altura 0,6–2,4 m: "2 a 8 pés" (Golfinho).
- Velocidade 3: "divertido, porém rápido" (Yeeew) contra "mais calma" (Golfinho); fiquei no meio.
- Tubular 2: nenhuma fonte fala em tubo; qualidade "normal" (WannaSurf).
- Potência 2: "mais calma, mais fácil" (Golfinho).
- Comprimento 3: "até 100 m" (Yeeew).
- Variabilidade 4: "acima de 8 pés começa a fechar" (Golfinho).
- Dificuldade 2: "melhor praia para iniciantes" (Golfinho 2021); não é 1 porque é mar aberto e rápido.

**5. Maresias**
- Direção 50/50: "esquerdas, direitas e A-frames" (ISP); "ondas triangulares" (Guia Waves).
- Altura 1,0–3,0 m: "da cintura a duas vezes a altura" (Yeeew); "segura swells muito grandes" (WannaSurf) justifica um modo especial maior.
- Velocidade 5: "rápidas" (Guia Waves).
- Tubular 5: "tubulares" (Guia Waves), "bons tubos" (WannaSurf).
- Potência 5: "fortes" (Guia Waves), "barris grossos" (ISP).
- Comprimento 2: beach break de pico triangular e shore break no canto (tripmundao); sem fonte de metragem — inferido.
- Variabilidade 4: bancos de areia e "junções"; triangulares "desafiadoras até para os mais experientes" (Guia Waves).
- Dificuldade 4: "alta performance, pouco indicado para iniciantes" (Guia Waves); 5 apenas no Canto do Moreira grande.

**6. Itamambuca**
- Direção D ~65%: "a boca do rio favorece as direitas" (Surf-forecast); direita famosa do canto direito; há esquerdas (Guia do Surf).
- Altura 0,5–2,5 m: típico 0,5–1,5 m (Guia do Surf); até 2,5 m no inverno (atribuição incerta).
- Velocidade 3: onda de parede, manobrável; nenhuma fonte a chama de rápida.
- Tubular 3: "tubulares de até 2,5 m no inverno" (nível C) contra perfil de parede; meio-termo.
- Potência 4: "longa e pesada" (guias de Ubatuba).
- Comprimento 4: "longa" (guias de Ubatuba); "média" (Surfmarket).
- Variabilidade 2: pico fixado pela pedra e pela foz.
- Dificuldade 3: "fácil a intermediário" (Guia do Surf) contra "nível internacional" no canto direito.

**7. Camburi**
- Direção 50/50: fontes se contradizem sobre canto e direção; não dá para cravar.
- Altura 1,2–3,0 m: beachshow (nível C); coerente com "acima de 5 pés" do pranchanova.
- Velocidade 5: "rápidas" (Costa Norte, Turismo São Sebastião).
- Tubular 4: "tubulares", "cavadas" (mesmas fontes).
- Potência 4: "muito fortes"; "dobra de tamanho em cima da laje" (SurfConnect).
- Comprimento 2: pico triangular de beach break; "direitas longas" só no Camburi Surf Report.
- Variabilidade 4: beach break mais efeito da laje; ondas "triangulares".
- Dificuldade 4: "intermediário" (beachshow), "só experientes nos dias clássicos" (pranchanova), crowd pesado.

**8. Praia do Félix**
- Direção E ~70%: "esquerdas curtas" (tripmundao), "onda à esquerda" (ondesurfar); WannaSurf lista as duas.
- Altura 0,8–2,0 m: "menos de 1 m a cerca de 2 m" (WannaSurf).
- Velocidade 4: mar "de tombo" (Costa Norte).
- Tubular 4: "oca" (WannaSurf), "tubulares no lado esquerdo" (Guia da Semana).
- Potência 4: "potente" (WannaSurf), "fortes" (Costa Norte).
- Comprimento 1: "menos de 50 m" (WannaSurf), "curtas" (tripmundao).
- Variabilidade 3: areia com pedra no canto; fontes divergem sobre o fundo.
- Dificuldade 4: "avançado" (ondesurfar), "experientes" (Guia do Surf, Guia da Semana), "intermediário" (tripmundao).

**9. Praia Grande (Ubatuba)**
- Direção E ~55%: beach break dos dois lados (Surf-forecast); Baguari é "esquerda clássica" (Surfnerd).
- Altura 0,5–1,8 m: **sem fonte de tamanho**; inferido do perfil "para iniciantes" e da vizinha Itamambuca (0,5–1,5 m típico). Confiança baixa.
- Velocidade 2: "parte central mais suave" (atribuição incerta).
- Tubular 2: só uma fonte fala em "tubulares" com swell de leste; perfil geral é de escola.
- Potência 2: "moderadas" nos guias; Baguari "forte" é a exceção.
- Comprimento 3: Baguari "longa" (atribuição incerta); sem metragem.
- Variabilidade 3: "cerca de três picos distintos" (Surfnerd).
- Dificuldade 2: "ondas para todos os níveis"; sede da escola municipal de surfe.

**10. Arpoador**
- Direção E ~90%: todas as fontes descrevem a esquerda da pedra.
- Altura 0,5–2,5 m: "de marolas a 3 m" (SurfConnect); ideal 1,0–1,5 m (Ricosurf).
- Velocidade 3: primeira seção "mais cheia", segunda "rápida" (Surfguru); média das duas.
- Tubular 3: segunda seção "mais buraco" (Surfguru); "ocas quando as condições se alinham" (Yeeew).
- Potência 3: nenhuma fonte fala em onda pesada; "manobrável" (SurfConnect).
- Comprimento 4: "esquerda longa" (Surfguru, SurfConnect).
- Variabilidade 2: duas seções bem definidas, "fácil de ler" (Surfguru).
- Dificuldade 3: "intermediário" (Surf-forecast); o que complica é o drop atrás da pedra e o crowd.

**11. Prainha**
- Direção 50/50: canto esquerdo quebra para os dois lados, canto direito só direitas (Rio Surf Page); outro site fala em esquerdas dominantes (atribuição incerta).
- Altura 0,5–3,0 m: "suporta de 0,5 a 3 m" (Rio Surf Page).
- Velocidade 4: "rápidas" (atribuição incerta, Camsurf).
- Tubular 4: "tubulares em qualquer tamanho" e "picos ocos" (ambos de atribuição incerta, mas concordantes entre si).
- Potência 4: "fortes"; "mar costuma ser bravo" (Viaje na Viagem).
- Comprimento 3: enseada pequena; sem metragem — inferido.
- Variabilidade 4: "fundo muda constantemente" (Rio Surf Page); "fecha em swells muito grandes" (Longboard Paradise).
- Dificuldade 4: "preferida da elite do surf carioca"; mas "boa para iniciantes quando pequena" (Rio Surf Page) — escala com o tamanho.

**12. Grumari**
- Direção ambas: WannaSurf; "pico de direitas" fixo no canto direito (Rio Surf Page).
- Altura 0,5–3,0 m: "de 0,5 a 3 m surfáveis" (Rio Surf Page).
- Velocidade 4: "veloz" (WannaSurf).
- Tubular 3: nenhuma fonte de nível A/B fala em tubo; onda de força, não de tubo.
- Potência 5: "muito fortes, mar geralmente perigoso" (Rio Surf Page).
- Comprimento 2: "até 50 m" (WannaSurf); Top5 Rio diz "longas" — fonte mais fraca.
- Variabilidade 5: "no meio o fundo muda constantemente" (Rio Surf Page); correntezas.
- Dificuldade 4: "surfistas com experiência" (WannaSurf).

**13. Praia da Macumba**
- Direção E ~55%: os dois lados; destaque para "a esquerda do lado do Pontal" (mondo.surf).
- Altura 0,5–2,0 m: fontes dão 1–3 m; reduzi o teto para preservar a identidade de longboard ("longboard quando menor", Yeeew).
- Velocidade 1: "cheias" (Surfguru), "quebra de forma suave" (SwellArchive).
- Tubular 1: "cheias"; nenhuma menção a tubo.
- Potência 2: "não é muito potente, exceto quando grande" (WannaSurf).
- Comprimento 5: "ondas longas" (Surfguru), "paredes longas" (Longboard Paradise).
- Variabilidade 2: "as ondas não fecham" (atribuição incerta); picos mudam ao longo do ano, não ao longo da onda.
- Dificuldade 1: iniciantes e longboard; sobe com swell grande.

**14. Itaúna (Saquarema)**
- Direção E ~75%: "predominantemente uma esquerda" (Surfline); a direita é a Barrinha, no canto oposto.
- Altura 1,0–4,0 m: "2 a 12 pés (0,5 a 4 m)" (pranchanova); "segura grandes ondulações" (Terra).
- Velocidade 4: "rápida" acima de 6 pés (piermonkey); quando pequena, comporta-se como beach break (Surfline).
- Tubular 4: "múltiplas seções de tubo" (Surfline), alternadas com seções de aéreo.
- Potência 5: "esquerdas com bastante energia"; "requer experiência e bom preparo físico".
- Comprimento 5: "mais de 200 m para a esquerda" (pranchanova).
- Variabilidade 3: "múltiplas seções de tubo e de aéreo" (Surfline) — variação é a graça da onda, não closeout.
- Dificuldade 5: mínimo intermediário (Surfsphere); adoto 5 por ser a onda do CT e por pedras, correnteza e tamanho.

## Leitura rápida para o design (derivada da tabela)

- Os 14 picos cobrem cinco arquétipos distintos: **tubo pesado de areia** (Cacimba, Maresias), **laje** (Boldró, Bode, canto de Camburi), **parede longa para manobra** (Itamambuca, Arpoador, Itaúna), **beach break imprevisível** (Prainha, Grumari, Félix) e **onda de aprendizado/longboard** (Macumba, Conceição, Praia Grande).
- Só dois picos têm cenário urbano (Arpoador, Praia Grande) e um é semiurbano (Macumba); os demais são mata, restinga ou ilha oceânica. Isso ajuda a diferenciar visualmente.
- Elementos de jogabilidade exclusivos sugeridos pela pesquisa: maré como condição de funcionamento (Boldró), duas seções com ritmos diferentes na mesma onda (Arpoador), sessão noturna (Arpoador), closeout acima de um tamanho (Conceição), dois picos opostos na mesma praia (Itaúna Point e Barrinha), plateia de campeonato (Itaúna, Cacimba).

---

# PARTE 5 — NÃO FOI POSSÍVEL VERIFICAR

**Método**
- Nenhuma página foi lida na íntegra (ver seção 0.1). Tudo depende de resumos da busca.
- Não vi nenhuma foto, mapa ou vídeo. **Toda a direção de arte (cores, lado dos morros, silhuetas) precisa ser conferida com imagens de referência e mapa** antes de virar asset.

**Noronha**
- Direção dominante da Laje do Bode (direita, segundo fontes locais; esquerda, segundo o WannaSurf).
- Se a Cacimba do Padre tem mais direitas boas do que a fama sugere.
- Fundo exato da Cacimba (areia pura ou pedra plana com areia).
- Maré ideal da Cacimba, do Bode e da Conceição.
- Lado em que o Bode fica em relação à Cacimba para quem olha o mar; lado exato dos Dois Irmãos visto do Bode.
- Origem do nome "Cacimba do Padre" (busca não retornou nada; a história do poço descoberto por um padre fica como [memória — não verificado nesta pesquisa]).
- Comprimento do Boldró (700 m ou 1,4 km).
- Se houve Hang Loose Pro Contest em Noronha em 2024, 2025 e 2026, e quem venceu.
- Regras do Parque Nacional Marinho para o surfe.
- Fontes de 3 dos 4 dados de "atribuição incerta" sobre tamanho de onda no Boldró e no Bode.

**São Paulo**
- Direção da onda da laje do canto esquerdo de Camburi (fontes se contradizem) e qual canto é melhor.
- Em que lado fica Camburizinho para quem olha o mar; se As Ilhas e o Montão de Trigo aparecem no horizonte de Camburi e Maresias.
- Faixa de tamanho de onda da Praia Grande de Ubatuba (nenhuma fonte).
- Comportamento da Praia Grande com swell de leste (fontes opostas).
- Tipo de fundo do Félix (areia ou pedra e areia) e se o canto direito tem onda.
- Melhor vento e melhor época específicos do Félix.
- Vento ideal de Maresias (norte ou leste).
- Afirmação de que Itamambuca sediou "os primeiros festivais de surfe do país, em 1968".
- Base legal do título "Reserva Nacional do Surfe" de Itamambuca.
- Localismo atual em Camburi (a fonte é um blog de 2012).
- Campeonatos na Praia do Félix, na Praia Grande e em Camburi.

**Rio de Janeiro**
- Cor da areia de Grumari (avermelhada ou branca, conforme a fonte).
- Comprimento da Prainha e do Arpoador (500 m não confirmado; uma fonte diz 800 m).
- Extensão de Itaúna e distância entre o Point e a igreja; se a igreja é bem visível do line-up do Point.
- Posição exata da onda de Itaúna em relação à igreja (duas fontes fracas a põem "abaixo da igreja"; as fortes, na ponta leste).
- Maré ideal de Itaúna.
- Campeões do Rio Pro de 2019 e de 2025 (este último só por dedução); se houve etapa em 2020 e 2021.
- Origem do apelido "Maracanã do surfe".
- Ano exato em que Summer Macedo e João Chianca venceram o LayBack Pro Prainha.
- Campeonatos de longboard de circuito nacional ou mundial na Macumba; ligação de Rico de Souza com a Macumba.
- Se o surfe noturno no Arpoador continua permitido após as regras de janeiro de 2026.
- Posição do sol no pôr do sol do Arpoador por estação (no verão sobre o mar, no inverno atrás dos Dois Irmãos) [memória — não verificado nesta pesquisa].

**Itens pedidos que ficaram sem dado em alguma ficha**
- "Tamanho em dia clássico" para Félix, Praia Grande, Camburi e Grumari: só há faixas gerais.
- "Cor da água" para a maioria dos picos paulistas e cariocas: só adjetivos de guia turístico.
- "Surfistas ligados ao pico" para Boldró, Bode, Conceição, Camburi, Félix, Praia Grande, Prainha, Grumari e Macumba: nada encontrado.

---

# PARTE 6 — LISTA DE FONTES

Todas acessadas apenas por resumo de busca em 23/12/2026.

**Fernando de Noronha**
- https://www.stormrider.surf/region/fernando-de-noronha
- https://golfinhorotador.org.br/en/fernando-de-noronha/surf/
- https://golfinhorotador.org.br/en/2021/06/23/dia-internacional-do-surf-2021/
- https://golfinhorotador.org.br/en/2017/02/20/altas-ondas-e-muitos-tubos-na-segunda-etapa-do-7o-circuito-projeto-golfinho-rotador-de-surf-em-noronha/
- https://pousadamarinanoronha.com.br/informativo/as-ondas-em-fernando-de-noronha/
- https://www.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/index.html
- https://en.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/cacimba_do_padre
- https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/cacimba_do_padre
- https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/boldro
- https://www.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/boldro/index.html
- https://pt.wannasurf.com/spot/South_America/Brazil/Fernando_do_Noronha/conceicao
- https://www.surf-forecast.com/breaks/Cacimbado-Padre
- https://pt.surf-forecast.com/breaks/Cacimbado-Padre
- https://www.surf-forecast.com/breaks/Cacimbado-Padre/reviews
- https://www.surf-forecast.com/breaks/Boldro
- https://www.surf-forecast.com/breaks/Conceicao
- https://www.surf-forecast.com/breaks/Abras
- https://www.surf-forecast.com/breaks/Biboca
- https://www.surf-forecast.com/regions/Fernando-De-Noronha/photos?page=2
- https://www.yeeew.com/?p=12634
- https://www.yeeew.com/?p=12632
- https://www.yeeew.com/?p=12636
- https://surfnerd.com/surf-forecast/cacimba-do-padre
- https://nomadsurfers.com/surfing-in-fernando-de-noronha/
- https://www.mywavefinder.com/destination/fernando-de-noronha-brazil-surf-guide/
- https://www.tripbase.com/destinations/fernando-de-noronha-brazil/surf/
- https://topologica.co/articles/brazil-fernando-de-noronha-surf-guide/
- https://tripmundao.com/fernando-de-noronha/surf-spots/
- https://www.trilhaseaventuras.com.br/surf-em-fernando-de-noronha/
- https://pranchanova.com/conteudo/fernando-de-noronha/
- https://dukesurf.com/en/Expedition-to-Fernando-de-Noronha-with-the-capi-is-paradisiacal/
- https://www.worldbeachguide.com/brazil/surf/cacimba-do-padre.htm
- https://beachshow.com.br/picos/cacimba-do-padre
- https://new-harper.pages.dev/regions/fernando-de-noronha/cacimba-do-padre/
- https://new-harper.pages.dev/regions/fernando-de-noronha/boldro/
- https://guia.melhoresdestinos.com.br/cacimba-do-padre-72-1020-l.html
- https://guia.melhoresdestinos.com.br/praia-do-boldro-em-fernando-de-noronha.html
- https://guia.melhoresdestinos.com.br/praia-do-bode-em-fernando-de-noronha.html
- https://travel.com.br/experiencia/cacimba-do-padre/
- https://travel.com.br/experiencia/praia-do-boldro-fernando-de-noronha/
- https://travel.com.br/experiencia/praia-da-conceicao-fernando-de-noronha/
- https://www.essemundoenosso.com.br/?p=48034
- https://viajenaviagem.com/destino/fernando-de-noronha/praias
- https://www.viagensecaminhos.com/praias-de-fernando-de-noronha/
- https://beachsearcher.com/pt/beach/76401218/praia-do-bode
- https://beachsearcher.com/pl/beach/76401220/praia-do-boldro
- https://en.wikipedia.com/wiki/File:Fernando_de_Noronha_Conceicao_Beach.jpg
- https://www.tribunapr.com.br/esportes/etapa-de-surfe-minimiza-impacto-com-logistica-de-guerra-em-fernando-de-noronha/
- https://www.folhavitoria.com.br/esportes/drone-detecta-cerca-de-7-tubaroes-por-dia-em-evento-de-fernando-de-noronha/
- https://diariodopara.com.br/noticias/brasil/flagra-de-18-tubaroes-em-noronha-acende-alerta-no-arquipelago/
- https://www.folhape.com.br/esportes/etapa-campeonato-mundial-surf-hang-loose-pro-contest-volta-noronha/259896/
- https://www.folhape.com.br/esportes/oi-hang-loose-pro-contest-marroquino-e-campeao-em-noronha/130941/
- https://www.folhavitoria.com.br/esportes/gabriel-medina-da-show-e-avanca-com-folga-na-etapa-de-fernando-de-noronha/
- https://www.folhavitoria.com.br/esportes/weslley-dantas-supera-filipe-toledo-e-avanca-a-semifinal-em-fernando-de-noronha/
- https://www.worldsurfleague.com/posts/223582/hang-loose-pro-contest-celebra-30-anos-na-joaquina
- https://www.waves.com.br/arquivo/hang-loose-pro-contest/
- https://worldsurfleague.com/posts/367543/hang-loose-pro-contest-returns-to-fernando-de-noronha-in-2019
- https://www.worldsurfleague.com/posts/373440/jadson-andr-wins-the-oi-hang-loose-pro-contest
- https://www.worldsurfleague.com/posts/512676/lucas-silveira-wins-the-hang-loose-pro-contest-pres-by-eletron-energy
- https://surfguru.com.br/conteudo/miguel-pupo-e-campeao-do-hang-loose-pro-contest-2012-02-11-22904.html

**São Paulo — Litoral Norte**
- https://guia.waves.com.br/waves/guia/picos/maresias/
- https://www.surf-forecast.com/breaks/Maresias
- https://en.wannasurf.com/spot/South_America/Brazil/Sao_Paulo_North_Coast/maresias
- https://www.yeeew.com/?p=12523
- https://internationalsurfproperties.com/surf-breaks/maresias-brazil
- https://surftrips.co/brazil/sao-paulo/maresias
- https://beachshow.com.br/picos/maresias
- https://tripmundao.com/maresias/surf-spots/
- https://pranchanova.com/conteudo/sao-sebastiao-maresias/
- https://www.blog.surfsupclub.com/blog/surf-em-maresias
- https://www.essemundoenosso.com.br/o-que-fazer-em-maresias
- https://saopaulosecreto.com/ilha-montao-de-trigo-como-ir-litoral-sao-paulo/
- https://www.wikipedia.org/wiki/Maresias
- https://tracksmag.com.au/?p=24983
- https://www.gazetaesportiva.com/mais-esportes/surfe/instituto-gabriel-medina-e-inaugurado-no-litoral-paulista/
- https://maquinadoesporte.com.br/?p=32205
- https://www.worldsurfleague.com/posts/72449/asp-prime-qualification-series-returns-to-maresias-beach
- https://www.worldsurfleague.com/posts/282244/deivid-silva-wins-the-hang-loose-s-o-sebasti-o-pro
- https://worldsurfleague.com/posts/357332/yago-dora-wins-the-red-nose-s-o-sebasti-o-pro-qs-3-000
- https://www.gazetaesportiva.com/?p=2136191
- https://www.gazetaesportiva.com/mais-esportes/surfe/ondas-fracas-adiam-conclusao-da-segunda-rodada-em-maresias/
- https://www.nsctotal.com.br/?p=7494798
- https://www.surf-forecast.com/breaks/Itamambuca
- https://guiadosurf.com.br/praias/itamambuca/
- https://guiadosurf.com.br/praias/
- https://www.surfmarket.org/en/spots/america/sudamerica/brasil/itamambuca
- https://www.curiosidadesdeubatuba.com.br/itamambuca/
- https://www.curiosidadesdeubatuba.com.br/surf-em-ubatuba/
- https://costanorte.com.br/cidades/ubatuba/praia-de-itamambuca.html
- https://www.queroviajarmais.com/itamambuca/
- https://guia.melhoresdestinos.com.br/praia-de-itamambuca-230-6323-l.html
- https://sandee.com/brazil/sao-paulo/ubatuba/praia-de-itamambuca
- https://www.buser.com.br/destinos/pontos-turisticos/sp/ubatuba/praia-de-itamambuca
- https://www.guiadasemana.com.br/turismo/noticia/point-das-pranchas
- https://www.guiadasemana.com.br/turismo/noticia/as-melhores-praias-proximas-a-sao-paulo-para-surfar
- https://surfergalaxy.com/?p=1961
- https://praiasnobrasil.com.br/praias-de-surf-em-ubatuba/
- https://tripmundao.com/ubatuba/surf-spots/
- https://www.al.sp.gov.br/repositorio/legislacao/lei/2007/lei-12718-05.10.2007.html
- https://www.al.sp.gov.br/noticia/?id=286753
- https://www.gazetasp.com.br/cotidiano/praia-litoral-sao-paulo-e-eleita-para-virar-santuario-do-surfe/1142851
- https://www.gazetasp.com.br/viagem/destinos-nacionais-2025/1152345/
- https://www.gazetasp.com.br/cotidiano/ubatuba-em-festa-filipe-toledo-e-campeao-mundial-de-surfe/1114574
- https://forbes.com.br/under-30/2023/esportes-u30/filipe-toledo/
- https://www.ubatuba.sp.gov.br/destaques/itamambuca10anos/
- https://www.ubatuba.sp.gov.br/noticias/legado/campbrassurf5mar
- https://www.ubatuba.sp.gov.br/noticias/etapaubatubasurf08jul/
- https://www.ubatuba.sp.gov.br/noticias/ubatubaprosurfe23out/
- https://beachshow.com.br/picos/camburi
- http://surfconnect.com.br/camburi-saosebastiao/
- https://www.camburi.com.br/camburi-surf-report/
- https://www.turismosaosebastiao.com.br/item/camburi
- https://costanorte.com.br/cidades/saosebastiao/praias-de-camburi-e-camburizinho.html
- https://costanorte.com.br/turismo/camburi-camburizinho-praias-surfistas.html
- https://www.surf-forecast.com/breaks/Praiade-Camburi
- https://waves.com.br/arquivo/locais-desbravam-pico-raro/
- https://www.waves.com.br/arquivo/sorriso-e-palco-de-evento/
- https://hardcore.com.br/ln-paulista-fotos-de-um-dia-historico-na-laje-do-sorriso/
- http://aburguetesurf.blogspot.com/2012/08/north-shore-do-litoral-paulista.html
- https://www.guiadasemana.com.br/turismo/noticia/camburi-onde-ficar-atracoes
- https://www.buser.com.br/destinos/pontos-turisticos/sp/sao-sebastiao/praia-de-camburizinho
- https://pt.wannasurf.com/spot/South_America/Brazil/Sao_Paulo_North_Coast/praia_do_felix
- https://www.surf-forecast.com/breaks/Praiado-Felix
- https://www.ondesurfar.com/praia/felix-ubatuba
- https://costanorte.com.br/cidades/ubatuba/praia-do-felix.html
- https://curtaubatuba.com.br/praia/praias/felix
- https://praiasnobrasil.com.br/praia-do-felix/
- https://airial.travel/attractions/brazil/praia-do-félix-ZYHVawC1
- https://www.buser.com.br/destinos/pontos-turisticos/sp/ubatuba/mirante-do-felix
- https://www.kayak.com.br/news/melhores-praias-de-ubatuba/
- https://surf-forecast.com/breaks/Praia-Grande_Ubatuba
- https://www.surf-forecast.com/breaks/Praia-Grande_Ubatuba/surf-stats
- https://surfnerd.com/surf-forecast/praia-grande-ubatuba
- https://www.airbnb.ca/experiences/2351553
- https://pt.wikipedia.org/wiki/Praia_Grande_(Ubatuba)
- https://vestindoaalma.com.br/surf-em-ubatuba-sp/
- https://www.marealtatrips.com/post/05-praias-para-surfar-em-ubatuba
- https://blog.nacionalinn.com.br/o-melhor-do-surf-em-ubatuba-praias-e-picos-secretos-para-todos-os-niveis/
- https://previsaodotempoubatuba.com.br/guia-ubatuba/
- https://izabelubatuba.com.br/praia-grande/
- https://semprepraia.com.br/cidade/ubatuba/praia/praia-grande
- https://www.cvc.com.br/dicas-de-viagem/diversos/ubatuba-quando-ir-como-chegar-onde-ficar-melhores-praias/
- https://guia.melhoresdestinos.com.br/praia-grande-230-6321-l.html

**Rio de Janeiro**
- https://www.gringo-rio.com/about-rio-de-janeiro/weather-in-rio/rio-surf-report/
- https://www.surf-forecast.com/regions/Rio-de-Janeiro/breaks
- https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/arpoador
- https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/praia-do-diabo
- http://v1.surfconnect.com.br/arpoador/
- https://wap.surfguru.com.br/conteudo/swelllhistorico-arpoador-classico-ondas-perfeitas-crowd-e-localismo-2021-05-20-27107.html
- https://en.wikipedia.org/wiki/Arpoador
- https://surf-forecast.com/breaks/Arpoador
- https://www.surf-forecast.com/breaks/Arpoador/reviews
- https://www.yeeew.com/listing/south-america/brazil-south/rio-de-janeiro/arpoador
- https://www.surfmarket.org/it/onde/america/sudamerica/brasil/arpoador
- https://riodejaneirotrip.com/pt-br/guide/praias/arpoador/
- https://blog.blablacar.com.br/passeios/arpoador-rj
- https://guide.michelin.com/br/pt_BR/article/news-and-views/um-espetaculo-carioca-chamado-por-do-sol
- https://www.buser.com.br/destinos/pontos-turisticos/rj/rio-de-janeiro/praia-do-arpoador
- https://timeout.com/rio-de-janeiro/attractions/praia-do-diabo
- https://diariodorio.com/rioluz-intensifica-acoes-nas-praias-da-cidade-para-o-inicio-da-operacao-verao-2026/
- https://en.prefeitura.rio/conservacao/prefeitura-e-pm-anunciam-operacao-conjunta-e-novas-regras-de-uso-noturno-no-arpoador/
- https://bafafa.com.br/mais-coisas/entrevistas/rico-de-souza-o-berco-do-surf-brasileiro-e-o-arpoador
- https://www.espn.com.br/surfe/artigo/_/id/6090442/que-onda-e-essa-arpoador-o-canto-de-encontros-da-natureza-e-da-cidade
- https://oprelo.ioerj.com.br/2021/06/25/arpoador-canto-de-encontros/
- https://waves.com.br/colunas/palanque-movel/jorge-paulo-lemann-o-arpoador/
- https://www.waves.com.br/colunas/museu-do-surf/museu-do-surfe-arpex-recebe-waimea-5000/
- http://www.datasurfe.com.br/2008/11/1976-ips-09-waimea-5000.html
- https://www.scielo.br/j/his/a/T5TWrGpS4fbQFNd5pwnSbNJ/
- https://pt.wikipedia.org/wiki/Pedro_Paulo_Guise_Carneiro_Lopes
- http://riosurfpage.com.br/?page_id=181
- https://riosurfpage.com.br/?page_id=179
- https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/prainha-canto-direito
- https://www.surf-forecast.com/breaks/Prainha-3
- https://www.surfnerd.com/surf-forecast/prainha-rio-de-janeiro
- https://www.camsurf.com.br/praia/prainha-rio-de-janeiro-rj
- https://guiario.net/melhores-praias-para-surfar-rio-2026/
- https://surfguru.com.br/news/27905
- https://longboardparadise.com.br/blog/surfar-no-rio-de-janeiro-guia-completo
- https://longboardparadise.com.br/praia-da-macumba
- https://www.viajenaviagem.com/destino/rio-de-janeiro/praias/
- https://riotur.rio/que_fazer/parque-natural-municipal-da-prainha/
- https://worldsurfleague.com/posts/503533/summer-macedo-and-jo-o-chianca-win-the-layback-pro-rio
- https://www.worldsurfleague.com/posts/503322/action-begins-at-the-layback-pro-qs-1000-in-rio-de-janeiro
- https://www.worldsurfleague.com/posts/503429/top-seeds-light-up-prainha-at-the-layback-pro-in-rio-de-janeiro
- https://pt.wannasurf.com/spot/South_America/Brazil/Rio_de_Janeiro_City/grumari
- https://www.surf-forecast.com/breaks/Grumari
- https://beachshow.com.br/picos/grumari
- https://www.sacredtreks.com/surfing-rio-de-janeiro/
- https://www.lineup-experience.com/surf-spots/brazil/rio-de-janeiro/grumari
- https://www.top5rio.com.br/pt-BR/esporte-e-bem-estar/picos-do-surf
- https://www.timeout.com/pt/rio-de-janeiro/atraccoes/praia-de-grumari
- https://beachesforkings.pages.dev/rio-de-janeiro/grumari/
- https://aroundus.com/p/4298672-praia-do-grumari
- https://www.e-publicacoes.uerj.br/ric/article/download/22227/19131/85369
- https://fodors.fodors.com/world/south-america/brazil/rio-de-janeiro/things-to-do/sights/reviews/praia-de-grumari-155944
- https://www.huffpost.com/entry/beyond-ipanema-and-copaca_n_9518502
- https://worldsurfleague.com/posts/201645/grumari-becomes-primary-location
- https://istoe.com.br/ressacas-mudam-o-local-da-etapa-do-rio-do-circuito-mundial-de-surfe
- https://en.wikipedia.org/wiki/Oi_Rio_Pro_2016
- https://www.mondo.surf/surf-spot/praia-da-macumba/guide/12681
- https://www.surfspots.co/spot/praia-da-macumba
- https://www.swellarchive.com/brazil/praiadamacumba/
- https://www.surf-forecast.com/breaks/Praia-Da-Macumba
- https://www.surf-forecast.com/photos/22005
- https://www.surfnerd.com/surf-forecast/praia-da-macumba
- https://en.wannasurf.com/spot/South_America/Brazil/Rio_de_Janeiro_City/praia_da_macumba
- https://pt.wannasurf.com/spot/South_America/Brazil/Rio_de_Janeiro_City/macumba__curvo_
- https://www.yeeew.com/?p=12564
- https://blog.welcomesurftrips.com.br/surfe-na-zona-oeste-do-rio-de-janeiro/
- https://en.wikipedia.org/wiki/Recreio_dos_Bandeirantes
- https://biblioteca.ibge.gov.br/index.php/biblioteca-catalogo?view=detalhes&id=440628
- https://www.wikirio.com.br/Praia_da_Macumba
- https://www.riotravel.net/rio-de-janeiro/macumba-beach-39/beaches
- https://www.tripadvisor.com/Attraction_Review-g303506-d553704-Reviews-Praia_da_Macumba-Rio_de_Janeiro_State_of_Rio_de_Janeiro.html
- https://www.timeout.com/pt/rio-de-janeiro/atraccoes/praia-da-macumba
- https://www.metropoles.com/brasil/rio-ressaca-calcadao-praia-macumba
- https://www.gazetaesportiva.com/?p=3526996
- https://www.surfline.com/surf-news/spot-check-saquarema/54108
- https://www.surfline.com/surf-news/mechanics-saquarema-brazil-breaking-down-itauna-barrinha/23440
- https://www.surfline.com/surf-report/saquarema/5842041f4e65fad6a7708ce9/spot-guide
- https://www.surf-forecast.com/breaks/Itauna
- https://powerlight.com.br/picos-de-surf-saquarema/
- https://pranchanova.com/conteudo/surf-em-saquarema/
- https://piermonkey.com/spot/saquarema-itauna-br/how-it-works
- https://www.zealzag.com/blog/surfing-saquarema-itauna-beach-guide-brazil
- https://surfsphere.com/surf-spot/saquarema-itauna-beach-rio-de-janeiro/
- https://www.inherentbummer.com/home/the-inherent-bummer-guide-saquarema-brazil
- https://www.waves.com.br/noticias/rio-de-janeiro-conheca-ondas-do-interior/
- https://ricosurf.com.br/boletim-das-ondas/rio-janeiro/saquarema-barrinha
- https://www.terra.com.br/esportes/saquarema-como-nasceu-o-maracana-do-surfe,cfb9d269ed4b677ff17f966d839b48d657gubyfn.html
- https://www.olympics.com/pt/noticias/por-que-saquarema-maracana-do-surfe
- https://www.redbull.com/ca-en/spot-check-saquarema-brazil
- https://www.trip.com/travel-guide/attraction/saquarema/igreja-de-nossa-senhora-de-nazareth-38623509/
- https://www.routard.com/fr/guide/ameriques/bresil/etat-de-rio-de-janeiro/saquarema
- https://www.lonelyplanet.com/brazil/saquarema/attractions/ns-de-nazare/a/poi-sig/507340/363241
- https://www.guiadasemana.com.br/rio-de-janeiro/turismo/estabelecimento/igreja-nossa-senhora-de-nazareth
- https://en.wikipedia.com/wiki/File:Vista_de_Saquarema_-_Igreja_Nossa_Senhora_de_Nazareth.jpg
- https://en.wikipedia.org/wiki/Saquarema
- https://www.worldsurfleague.com/events/2026/ct/440/vivo-rio-pro/main
- https://www.worldsurfleague.com/posts/250860/tour-stars-excited-for-oi-rio-pros-move-to-saqurema
- https://www.worldsurfleague.com/posts/325009/battlefield-shifts-to-barrinha-at-oi-rio-pro
- https://www.worldsurfleague.com/posts/492717/the-saquarema-surf-festival-kicks-off-with-day-of-epic-longboarding
- https://www.lance.com.br/mais-esportes/saquarema-tem-balanco-positivo-de-etapa-do-circuito-mundial-de-surfe.html
- https://www.lance.com.br/mais-esportes/adriano-souza-campeao-invicto-rio-pro.html
- https://en.wikipedia.org/wiki/Oi_Rio_Pro_2018
- https://en.wikipedia.org/wiki/Rio_Pro
- https://www.wikiwand.com/en/articles/Rio_Pro
- https://en.wikipedia.org/wiki/%C3%8Dtalo_Ferreira
- https://www.agazeta.com.br/mais-esportes/filipe-toledo-leva-o-tetra-da-etapa-de-saquarema-do-rio-pro-0622
- https://www.jornaldocomercio.com/esportes/2025/08/1213811-etapa-do-brasil-do-mundial-de-surfe-bate-recorde-e-movimenta-rs-179-mi-em-saquarema.html
- https://www.correiodamanha.com.br/estado-do-rio/norte-noroeste/2026/06/295588-maracana-do-surfe-o-esporte-que-impacta-a-economia-de-saquarema.html
- https://www25.senado.leg.br/web/atividade/materias/-/materia/139564
- https://maquinadoesporte.com.br/wsl/wsl-amplia-protecao-da-restinga-em-saquarema-apos-vivo-rio-pro-2026/
- https://www.tupi.fm/entretenimento/chamada-de-maracana-do-surfe-a-praia-desta-cidade-a-103-km-do-rio-puxa-uma-lista-de-4-praias-com-bandeira-azul-na-temporada-2026-2027/
