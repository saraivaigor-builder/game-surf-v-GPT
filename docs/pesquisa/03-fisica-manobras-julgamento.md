# 03 — Física real do surfe, manobras e julgamento profissional

Pesquisa para calibrar a simulação, o detector de manobras e o sistema de notas de MARÉ ALTA.
Data da pesquisa: 23/12/2026. Escopo: só pesquisa, nenhum código de jogo.

## 0. Método, limites e como ler este documento

**Como foi feito.** Cerca de 90 buscas na web (inglês e português), em modo padrão e estendido. O acesso direto às páginas (WebFetch) falhou por restrição de rede nos três hosts testados (surfertoday.com, worldsurfleague.com, escholarship.org) e não foi mais tentado. **Consequência: todo número abaixo veio do resumo/trecho devolvido pela busca, não da leitura integral da página.** As URLs são as devolvidas pela busca; nenhuma foi aberta por mim. Para qualquer número que vire regra dura do jogo, vale abrir a fonte primária.

**Marcação de evidência usada em todo o documento**

| Marca | Significado |
|---|---|
| **[M]** | Medido (GPS, sensor, estudo, análise de vídeo publicada) |
| **[F]** | Fórmula ou teoria publicada |
| **[D]** | Derivado por mim: conta feita a partir de [M]/[F]. Não é dado de campo |
| **[T]** | Técnica/coaching ou cobertura jornalística (qualitativo) |
| **[memória — não verificado nesta pesquisa]** | Veio do meu conhecimento prévio; nenhuma busca confirmou |

Conversões: 1 m/s = 3,6 km/h; 1 pé = 0,3048 m; 1 mph = 1,609 km/h.

---

## 1. Tabela-resumo de números para calibração

| # | Grandeza | Valor / faixa | Tipo | Fonte |
|---|---|---|---|---|
| 1 | Velocidade de onda em água profunda | c ≈ 1,56·T m/s (T = período em s). T = 10 s → 15,6 m/s (56 km/h) | [F] | [Roger Williams Univ., Wave Basics](https://rwu.pressbooks.pub/webboceanography/chapter/10-1-wave-basics/); [USF](https://fcit.usf.edu/FLorIDA/teacher/science/mod2/waves.html) |
| 2 | Velocidade de onda em água rasa | c = √(g·d) | [F] | [USF](https://fcit.usf.edu/FLorIDA/teacher/science/mod2/waves.html) |
| 3 | Critério de quebra | H/d ≈ 0,78 (McCowan, onda solitária); 0,88 (linear); 0,82 (Robertson 2013); 0,55 em fundo horizontal (Nelson) | [F] | [Southampton](https://eprints.soton.ac.uk/481149/1/Two_simple_theoretical_models_for_teaching_wave_mechanics_in_coastal_engineering.pdf); [Bosboom & Stive](https://geo.libretexts.org/Bookshelves/Oceanography/Coastal_Dynamics_(Bosboom_and_Stive)/05%3A_Coastal_hydrodynamics/5.02%3A_Wave_transformation/5.2.5%3A_Wave_breaking) |
| 4 | Velocidade da onda ao quebrar, H = 1 / 2 / 3 m | 3,5–4,7 / 5,0–6,7 / 6,1–8,2 m/s (13–17 / 18–24 / 22–30 km/h). Limite inferior = √(g·d); superior = √(g·(d+H)), com d = H/0,78 | [D] | Linhas 2 e 3 |
| 5 | Velocidade medida na zona de surfe | ≈ 1,2–1,3·√(g·h) como valor característico; no fim da quebra pode cair a 50–70% do linear | [M] | [Eur. J. Mech. B, 2010](https://www.sciencedirect.com/science/article/abs/pii/S0997754610001226); [ICCE](https://icce-ojs-tamu.tdl.org/icce/index.php/icce/article/download/1339/pdf_327) |
| 6 | Velocidade máxima típica de surfista em bateria | média dos picos 33,4 ± 6,5 km/h (9,3 m/s); maior leitura 45 km/h (12,5 m/s) | [M] | [Farley 2012 (JSCR)](https://journals.lww.com/nsca-jscr/fulltext/2012/07000/physiological_demands_of_competitive_surfing.20.aspx); [AUT](https://openrepository.aut.ac.nz/items/9bbb6e33-f3ff-45e1-9b10-90fec2048c32) |
| 7 | Idem, outros conjuntos de dados | 24,8 km/h (6,9 m/s) num point break; 6,55 ± 0,97 m/s (23,6 km/h) em revisão de 2024 | [M] | [Farley 2018](https://pubmed.ncbi.nlm.nih.gov/29912078/); [Revisão GNSS 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11174645/) |
| 8 | Pico de elite em campeonato (GPS, Snapper 2011) | Fanning 39,1 km/h (10,9 m/s); Parkinson 34,6; Durbidge 33,6; Slater 32,0 | [M] | [Surfer Today](https://www.surfertoday.com/surfing/how-fast-do-surfers-ride-a-wave) |
| 9 | Pico em onda longa e rápida (relógio GPS, Skeleton Bay) | 58,6 km/h (16,3 m/s), Bruno Santos | [M] | [Surftotal](https://www.surftotal.com/en/news-all/asia-mn-news/item/1625-bruno-santos-is-the-faster-according-to-searchgps) |
| 10 | Surfista recreativo | 16–24 km/h (4,4–6,7 m/s) | [T] | [Rapture](https://www.rapturecamps.com/blog/how-fast-do-surfers-go) |
| 11 | Velocidade na cavada / no cutback | ≈ 7,1 m/s na entrada da cavada; ≈ 6,4 m/s no cutback (outro surfista: 6,8 → 5,8 m/s) | [M] | [MDPI Proceedings 2020](https://doi.org/10.3390/proceedings2020049158); [estudo de quilhas 3D](https://www.researchgate.net/publication/313233239_Additive_Manufacturing_Modeling_and_Performance_Evaluation_of_3D_Printed_Fins_for_Surfboards) |
| 12 | Inclinação de borda (rail angle) | cavada ≈ 42° (38–45° conforme a quilha); cutback ≈ 75°; 214 ondas | [M] | [Scientific Reports 2024](https://www.nature.com/articles/s41598-024-58387-y) |
| 13 | Taxa de giro em curvas | guinada ≈ 2,6–2,7 rad/s (≈ 150°/s); rolagem ≈ 1,1 rad/s (≈ 63°/s); num surfista 1,8 rad/s na cavada → 2,4 rad/s no cutback | [M] | [MDPI Proceedings 2020](https://doi.org/10.3390/proceedings2020049158); [estudo de quilhas 3D](https://www.researchgate.net/publication/313233239_Additive_Manufacturing_Modeling_and_Performance_Evaluation_of_3D_Printed_Fins_for_Surfboards) |
| 14 | Carga na cavada | aceleração máx. registrada 2,0 ± 0,1 g em prancha instrumentada (manobra não confirmada no trecho); estimativa v²/r com v = 7 m/s: raio 8 m → 1,2 g total; 5 m → 1,4 g; 3 m → 1,9 g | [M] + [D] | [Flex de quilhas, 2024](https://www.researchgate.net/publication/378217869_Measuring_the_flex_in_surfboard_fins_during_surfing) |
| 15 | Velocidade exigida do surfista vs. onda | Vs = c / sen(α), α = peel angle. 60° → 1,15·c; 45° → 1,41·c; 40° → 1,56·c; 30° → 2,0·c; 25° → 2,37·c | [F] | [Science of Surfing (Okun)](https://www.scienceofsurfing.com/p/peel-angle) |
| 16 | Velocidade de peeling ao longo da crista | Vp = c / tan(α) | [F] | [Okun](https://www.scienceofsurfing.com/p/peel-angle) |
| 17 | Faixa de peel angle surfável | 0° = closeout; < 25° em geral rápido demais; ~30° mínimo usual; 20–45° avançado, 46–55° intermediário, 56–70° iniciante; 90° = sem parede | [M]/[T] | [Wikipedia](https://en.wikipedia.org/wiki/Surfing); [patente de recife artificial](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10378225); [revisão Scripps](https://escholarship.org/uc/item/6h72j1fz) |
| 18 | Peel angle limite por nível (Hutt, Black & Mead 2001) | nível 1: 90°; nível 2: 70°; nível 5: 50°; profissionais: 27° (ver tabela A3) | [M] | [Hutt et al.](https://www.researchgate.net/publication/277019083_Classification_of_Surf_Breaks_in_Relation_to_Surfing_Skill_In_K_Black_ed_Natural_and_Artificial_Reefs_for_Surfing_and_Coastal_Protection); [Lewis 2015](https://www.coastalconference.com/2015/papers2015/James%20Lewis.pdf) |
| 19 | Duração média de uma onda em bateria | 14 s (point break 1), 10 s (beach break), 8 s (point break 2) | [M] | [Farley 2018](https://pubmed.ncbi.nlm.nih.gov/29912078/) |
| 20 | Aéreo grande (Toledo, Rio 2018) | decolagem > 20 mph (≈ 32 km/h, ≈ 9,1 m/s); 1,5–1,8 m acima do lip; queda total 3,0–3,4 m; ≈ 9 m de distância; ≈ 405° em ≈ 1,2 s (≈ 340°/s) | [M] | [Biologic Forensics](https://www.biologicforensics.com/whats-in-a-10-0/); [The Inertia](https://www.theinertia.com/surf/using-photogrammetry-and-projectile-motions-calculations-to-analyze-just-how-gnarly-this-filipe-toledo-air-was/) |
| 21 | Maiores aéreos citados | John John Florence, Keramas: ≈ 7 pés (2,1 m) acima do lip; lista da Monster Children: 5–12 pés, "ponto ideal" 6–10 pés, um caso de 15+ pés | [T] | [Stab](https://stabmag.com/news/the-highest-alley-oop-ever-landed/); [Monster Children](https://www.monsterchildren.com/articles/a-scientific-analysis-of-the-best-and-biggest-airs) |
| 22 | Tempo de voo por altura (pouso na mesma altura) | 0,3 m → 0,49 s; 0,5 m → 0,64 s; 1,0 m → 0,90 s; 1,5 m → 1,11 s; 2,0 m → 1,28 s. Fórmula t = 2·√(2h/g) | [D] | Balística simples |
| 23 | Taxa de conclusão de aéreos em campeonato | 45,4% (CT 2015; 55,4% nas finais); 52,5% (CT 2016) | [M] | [Forsyth 2017](https://pubmed.ncbi.nlm.nih.gov/28253028/); [SciELO 2020](https://www.scielo.br/j/rbcdh/a/sFKYxyVWJrGPRHF4vyLVkww/?lang=en) |
| 24 | Taxa de conclusão por família de manobra | curvas ≈ 90%; tubos ≈ 60%; aéreos ≈ 45–55% | [M] | [Revisão sistemática](https://www.researchgate.net/publication/337193134_Essential_Skills_for_Superior_Wave-Riding_Performance_A_Systematic_Review); [Lundgren 2014](https://doi.org/10.1260/1747-9541.9.4.663) |
| 25 | Nota média por tipo de onda (CT 2012, quartas em diante) | com aéreo 7,40 ± 1,53; com tubo 6,82 ± 2,13; só manobras de menor risco 5,08 ± 2,21 | [M] | [Lundgren 2014](https://doi.org/10.1260/1747-9541.9.4.663) |
| 26 | Impacto no pouso (laboratório) | aceleração tibial 15,7 ± 2,6 g em aéreo simulado vs. 9,2 ± 2,4 g em queda simples | [M] | [Revisão de biomecânica 2025](https://www.mdpi.com/2673-7078/6/2/36) |
| 27 | Tempo de tubo | de fração de segundo a 10+ s em onda boa; ≈ 20 s no Surf Ranch; 120 s com 8 tubos em ≈ 1,5 km (Koa Smith, Skeleton Bay, 2018) | [T] | [Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/barrel-riding); [WSL](https://www.worldsurfleague.com/posts/282546/slaters-surf-ranch-science-revealed); [WSL](https://www.worldsurfleague.com/posts/338722/120-seconds-that-changed-koa-smith-s-life) |
| 28 | Velocidade de uma onda artificial de alta performance | fólio a 18 mph (≈ 29 km/h, 8,0 m/s); onda de 40–50 s | [M] | [WSL](https://www.worldsurfleague.com/posts/282546/slaters-surf-ranch-science-revealed); [Smithsonian](https://www.smithsonianmag.com/innovation/engineering-perfect-wave-180969335/) |
| 29 | Formato do tubo (vortex ratio = comprimento/largura) | 1,6–1,9 extremo; 1,9–2,2 muito alto; 2,2–2,5 alto; 2,5–2,8 médio-alto; 2,8–3,1 médio | [M] | [Mead & Black, via revisão](https://www.researchgate.net/publication/273354185_Wave_Vortex_Parameters_as_an_Indicator_of_Breaking_Intensity) |
| 30 | Tipo de quebra (número de Iribarren ξ₀) | < 0,5 deslizante (spilling); 0,5–3,3 tubular (plunging); > 3,3 surging | [F] | [Wikipedia](https://en.wikipedia.org/wiki/Iribarren_number) |
| 31 | Aceleração da gravidade ao longo da face | g·sen(θ): face a 30° → 4,9 m/s²; 45° → 6,9; 60° → 8,5 | [D] | Física básica |
| 32 | Ganho máximo de velocidade por descida (sem perdas) | v = √(2·g·h): 1 m → 4,4 m/s; 2 m → 6,3 m/s; 3 m → 7,7 m/s | [D] | Física básica |

---

## BLOCO A — Física real

### A1. A onda: velocidade, quebra e formato

**Velocidade.** Em água profunda a onda anda a c = g·T/2π ≈ 1,56·T m/s, ou seja, depende só do período [F] ([Wave Basics](https://rwu.pressbooks.pub/webboceanography/chapter/10-1-wave-basics/)). Ao entrar em água rasa passa a depender só da profundidade, c = √(g·d), e o período se mantém [F] ([USF](https://fcit.usf.edu/FLorIDA/teacher/science/mod2/waves.html)). Uma ondulação de 10 s viaja a ≈ 56 km/h no oceano e chega à arrebentação a 15–25 km/h.

**Quebra.** A crista fica instável quando a velocidade das partículas no topo alcança a velocidade da onda ([Bosboom & Stive](https://geo.libretexts.org/Bookshelves/Oceanography/Coastal_Dynamics_(Bosboom_and_Stive)/05%3A_Coastal_hydrodynamics/5.02%3A_Wave_transformation/5.2.5%3A_Wave_breaking)). O valor clássico é H/d ≈ 0,78 (McCowan 1894, onda solitária), usado para fundos planos ou de inclinação suave ([Southampton](https://eprints.soton.ac.uk/481149/1/Two_simple_theoretical_models_for_teaching_wave_mechanics_in_coastal_engineering.pdf)). Outros valores publicados: 0,88 (teoria linear), 0,82 (Robertson et al. 2013) e 0,55 como teto em fundo horizontal (Nelson). Uma fonte associa 0,65 ≤ H/d ≤ 0,80 a quebra deslizante e H/d ≥ 0,80 a quebra tubular.

**Velocidade no momento da quebra, por altura [D].** Com d = H/0,78:

| Altura H | Profundidade d | √(g·d) (linear) | √(g·(d+H)) (onda solitária) |
|---|---|---|---|
| 1 m | 1,28 m | 3,5 m/s (12,8 km/h) | 4,7 m/s (17,0 km/h) |
| 2 m | 2,56 m | 5,0 m/s (18,1 km/h) | 6,7 m/s (24,1 km/h) |
| 3 m | 3,85 m | 6,1 m/s (22,1 km/h) | 8,2 m/s (29,5 km/h) |

Medições de campo apontam ≈ 1,2–1,3·√(g·h) como velocidade característica na zona de surfe, o que cai entre as duas colunas; perto do fim da quebra a espuma pode andar a 50–70% do valor linear ([Eur. J. Mech. B](https://www.sciencedirect.com/science/article/abs/pii/S0997754610001226); [ICCE](https://icce-ojs-tamu.tdl.org/icce/index.php/icce/article/download/1339/pdf_327)).

**Tipo de quebra.** O número de Iribarren (inclinação da praia dividida pela raiz da esbeltez da onda) separa quebra deslizante (ξ₀ < 0,5), tubular (0,5–3,3) e surging (> 3,3) ([Wikipedia](https://en.wikipedia.org/wiki/Iribarren_number)). Um estudo de 2020 mostra que a relação não é unívoca fora de spilling e do início de plunging ([JMSE 2020](https://www.doi.org/10.3390/JMSE8040296)). Resumo prático: fundo mais inclinado e ondulação de período longo dão lip mais grosso e tubo; fundo suave dá onda cheia.

**Formato do tubo.** Mead & Black classificaram a intensidade pelo vortex ratio (comprimento ÷ largura do tubo visto de lado): quanto menor, mais intenso e redondo — 1,6–1,9 extremo (Pipeline) até 2,8–3,1 médio ([revisão](https://www.researchgate.net/publication/273354185_Wave_Vortex_Parameters_as_an_Indicator_of_Breaking_Intensity)). A dependência só da inclinação do fundo é contestada: em laboratório, numa rampa fixa de 1:10, o valor variou de 1,46 a 2,28.

### A2. Velocidade real de surfistas

| Contexto | Valor | Fonte |
|---|---|---|
| Recreativo | 16–24 km/h (4,4–6,7 m/s) [T] | [Rapture](https://www.rapturecamps.com/blog/how-fast-do-surfers-go) |
| Experiente em onda maior | 32–40 km/h (8,9–11,1 m/s) [T] | [Rapture](https://www.rapturecamps.com/blog/how-fast-do-surfers-go) |
| 12 surfistas ranqueados da Nova Zelândia, GPS em bateria | média dos picos 33,4 ± 6,5 km/h; maior leitura 45 km/h [M] | [Farley 2012](https://journals.lww.com/nsca-jscr/fulltext/2012/07000/physiological_demands_of_competitive_surfing.20.aspx) |
| Mesmo estudo, relatado em mph | pico médio 20,75 mph (33,4 km/h); máximo 27,96 mph (45 km/h) [M] | [ScienceDaily](https://www.sciencedaily.com/releases/2012/07/120723094818.htm) |
| Point break 2 (estudo de 2018) | velocidade máxima média 24,8 km/h, maior que no outro point e no beach break [M] | [Farley 2018](https://pubmed.ncbi.nlm.nih.gov/29912078/) |
| Revisão sistemática GNSS (2024) | pico médio em competição 6,55 ± 0,97 m/s (23,6 km/h) [M] | [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC11174645/) |
| Quiksilver Pro Gold Coast 2011 (GPS) | Fanning 39,1; Parkinson 34,6; Durbidge 33,6; Slater 32,0 km/h [M] | [Surfer Today](https://www.surfertoday.com/surfing/how-fast-do-surfers-ride-a-wave) |
| Relógio Rip Curl Search GPS | Fanning 34,1 km/h em Teahupoo; Bruno Santos 58,6 km/h em Skeleton Bay; sessões recentes até 52,5 km/h [M] | [Stab](https://stabmag.com/hardware/rip-curl-presents-you-quantified/); [Surftotal](https://www.surftotal.com/en/news-all/asia-mn-news/item/1625-bruno-santos-is-the-faster-according-to-searchgps); [Surfer](https://www.surfer.com/gear/rip-curl-search-gps3-watch-review) |
| Ondas gigantes, tow-in (Nazaré) | 76,2 km/h (Sanchis); outras fontes citam 81 e 88 km/h — conflitantes [T] | [Surfer Today](https://www.surfertoday.com/surfing/how-fast-do-surfers-ride-a-wave) |

Observações que importam para o jogo:
- Os picos de campeonato foram medidos em surfe com curvas, não em linha reta. Uma fonte afirma que o momento mais rápido da onda costuma ser a curva de volta rápida (cutback) ([Surfer Today](https://www.surfertoday.com/surfing/top-surfers-check-speed-and-distance-in-a-wave)).
- O teste de GPS do circuito mundial em 2011 foi pontual e descontinuado ([Surfer Today](https://www.surfertoday.com/surfing/the-short-life-of-gps-speed-surfing)).
- Numa bateria de 20 min, o surfista percorre ≈ 1.605 m, dos quais só ≈ 128 m surfando ([Farley 2012](https://journals.lww.com/nsca-jscr/fulltext/2012/07000/physiological_demands_of_competitive_surfing.20.aspx)). Cada onda dura em média 8–14 s ([Farley 2018](https://pubmed.ncbi.nlm.nih.gov/29912078/)).
- **Faixa-alvo sugerida pela evidência** para uma onda de 1,5–2,5 m: cruzeiro 5–7 m/s, cavada/projeção 7–9 m/s, pico 10–12,5 m/s.

### A3. Velocidade na parede vs. velocidade da onda: o peel angle

**Definição.** Peel angle (α) é o ângulo entre o rastro de espuma e a crista ainda não quebrada, medido de 0° a 90°. Ângulo baixo = onda rápida; ângulo alto = onda lenta; 0° = closeout, a crista inteira quebra de uma vez ([revisão Scripps](https://escholarship.org/uc/item/6h72j1fz); [cópia Stanford](http://large.stanford.edu/courses/2018/ph240/sehgal2/docs/iod-2003.pdf)).

**Relação [F].** O ponto de quebra corre ao longo da crista a Vp = c/tan(α). Como o surfista também avança para a praia junto com a onda, a velocidade que ele precisa sustentar é Vs = c/sen(α) ([Okun](https://www.scienceofsurfing.com/p/peel-angle)). Fóruns usam a forma equivalente com cosseno do ângulo complementar ([Swaylocks](https://swaylocks.com/t/surfer-speed-vs-wave-speed-and-peel-angle/47151)) — conferir a convenção antes de comparar números.

**Velocidade exigida [D]** (c = 5,0 m/s, onda de ≈ 2 m):

| α | Vs/c | Vs | Leitura |
|---|---|---|---|
| 70° | 1,06 | 5,3 m/s (19 km/h) | Lenta, sobra tempo para manobra; parede curta |
| 60° | 1,15 | 5,8 m/s (21 km/h) | Fácil |
| 45° | 1,41 | 7,1 m/s (25 km/h) | Performance: igual à velocidade medida na cavada |
| 40° | 1,56 | 7,8 m/s (28 km/h) | "Rápida mas fazível" — estimativa de fórum para o Superbank ([Swellnet](https://www.swellnet.com/forums/surfing-reef-designs/11921)) |
| 30° | 2,00 | 10,0 m/s (36 km/h) | No limite dos picos medidos em campeonato |
| 25° | 2,37 | 11,8 m/s (43 km/h) | Praticamente só passa quem já vem lançado |

A conta bate com a literatura: "abaixo de 25° é rápido demais na maioria dos casos" ([Wikipedia](https://en.wikipedia.org/wiki/Surfing)) e os picos medidos em bateria ficam em 9–12,5 m/s. Ondas maiores toleram ângulos menores: um ângulo que fecha a porta em 2 pés pode ser tranquilo em 6 ([Okun](https://www.scienceofsurfing.com/p/peel-angle)).

**Classificação por nível (Hutt, Black & Mead 2001)** — escala de 1 a 10 baseada no que o surfista consegue executar:

| Nível | Descrição | Peel angle limite | Altura mín./máx. (m) | Verificação |
|---|---|---|---|---|
| 1 | Iniciante, só vai reto com a espuma | 90° | 0,70 / 1,00 | Confirmado na busca |
| 2 | Aprende a andar lateralmente na parede | 70° | 0,65 / 1,50 | Confirmado na busca |
| 3 | Gera velocidade bombeando na face | 60° | 0,60 / 2,50 | [memória — não verificado nesta pesquisa] |
| 4 | Começa a executar manobras padrão | 55° | 0,55 / 4,00 | [memória — não verificado nesta pesquisa] |
| 5 | Manobras padrão em sequência na mesma onda | 50° | 0,50 / > 4,00 | Confirmado na busca (parcial) |
| 6 | Padrão em sequência, avançadas de vez em quando | 40° | 0,45 / > 4,00 | [memória — não verificado nesta pesquisa] |
| 7 | Amador de ponta, avançadas em sequência | 29° | 0,40 / > 4,00 | [memória — não verificado nesta pesquisa] |
| 8 | Profissional | 27° | 0,35 / > 4,00 | [memória — não verificado nesta pesquisa] |
| 9–10 | Elite mundial / futuro | não atingido | 0,30 / > 4,00 | Confirmado na busca (alturas) |

Fontes: [Hutt et al. 2001](https://www.researchgate.net/publication/277019083_Classification_of_Surf_Breaks_in_Relation_to_Surfing_Skill_In_K_Black_ed_Natural_and_Artificial_Reefs_for_Surfing_and_Coastal_Protection), [Lewis 2015](https://www.coastalconference.com/2015/papers2015/James%20Lewis.pdf), [tese citando a tabela](https://files.core.ac.uk/download/pdf/29018724.pdf).

**O que torna uma seção surfável, rápida demais ou closeout**
- Surfável: Vs exigida ≤ velocidade que o surfista consegue manter naquele trecho. A principal variável que separa onda surfável de não surfável é o peel angle; entram também altura, intensidade da quebra e comprimento da seção ([revisão Scripps](https://escholarship.org/uc/item/6h72j1fz)).
- Rápida demais: o ângulo cai e Vs passa do que o surfista tem. Ele só passa se entrou com velocidade sobrando, se usou linha alta, ou se pulou a seção por cima (floater) ou pelo ar.
- Closeout: α → 0, não há parede para onde ir. Só resta manobra de finalização (batida na junção, floater, aéreo para a espuma) ou sair da onda.
- Comprimentos de seção citados na tabela da Wikipedia: 25 m (iniciante) a 60 m (elite) ([espelho](https://wikimili.com/en/Surfing)). A mesma tabela dá "velocidade de seção" de 10–20 m/s, o que não bate com os GPS — ver Divergências.

### A4. Como o surfista gera e perde velocidade

**Três fontes de velocidade** (modelo "triângulo da velocidade", Surf Simply) [T] ([artigo](https://surfsimply.com/magazine/the-triangle-of-speed-gravity-on-rail-surfing--whitewater)):
1. **Gravidade** — quanto mais alto na face, mais energia potencial disponível. É uma fonte intermitente: gasta-se ao descer e precisa ser recarregada subindo.
2. **Borda engajada (rail)** — a fonte mais versátil. Funciona alto e baixo na onda. Quanto mais borda na água, mais empuxo: longboards vivem disso; pranchinhas têm pouca borda e por isso precisam bombear.
3. **Espuma** — fonte confiável, mas depende de estar posicionado perto da parte que quebra.

**Trim e fluxo de água subindo a face.** Ao se aproximar, a onda inclina a superfície e a água sobe e acelera pela frente da onda (dá para ver em espuma e algas); um surfista andando ao longo da face pode ir mais rápido que a própria onda ([Exploratorium](https://annex.exploratorium.edu/the-world/surfing/physics/surfsci2.html)). A prancha em trim fica atravessada a esse fluxo; a água bate sob a borda e é desviada para trás, empurrando a prancha para a frente (3ª lei de Newton) ([Surf Simply](https://surfsimply.com/magazine/how-a-surfboard-works)). Um artigo acadêmico propõe que essa sustentação hidrodinâmica — e não só "escorregar ladeira abaixo" — é a origem do empuxo no referencial da onda, com aceleração da ordem de uma fração de g ([AJP](https://konfluence.org/media/fun/AJP_Surf.pdf); o PDF veio fragmentado na busca).

**Linha alta vs. linha baixa.** A linha alta mantém o surfista na parte mais íngreme, com gravidade e fluxo a favor; guias falam no terço superior da face, logo abaixo do lip ([Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/speed-generation)). O pocket (parte íngreme junto à quebra) é onde gravidade e borda somam mais; quanto mais longe no ombro, menos velocidade ([Barefoot](https://tutorials.barefootsurftravel.com/articles/generate-speed-surfboard/)). Linha baixa só rende se for de passagem, na cavada.

**Pumping.** Ciclo rítmico de subir e descer a parte íngreme: estender as pernas empurrando a prancha na descida e comprimir na subida ([Hawaiian South Shore](https://www.hawaiiansouthshore.com/blogs/hawaiian-south-shore-surfing-blog/surf-maneuvers-series-part-2-pumping-down-the-line); [Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/speed-generation)). Leitura energética: o surfista "sobe degraus" na onda ganhando energia potencial e a converte em velocidade na descida ([Physics Forums](https://www.physicsforums.com/threads/does-pumping-for-speed-really-work.314021/) — opinião de fórum, que também nota não haver medição de radar). Analogia do balanço: estender o corpo no ponto mais baixo da curva dá o maior ganho (texto de patente). As duas descrições são compatíveis se a extensão ocorrer ao passar pelo fundo do arco; não encontrei medição que confirme o instante ótimo.

**Por que se perde velocidade no flat e no ombro.** Sem inclinação não há componente da gravidade a favor (linha 31 da tabela); o fluxo de água subindo é fraco longe da parte íngreme; resta arrasto. O erro mais citado em coaching é "passar tempo demais no flat" ([Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/speed-generation)). No ombro a face é menos inclinada e a onda é mais lenta, por isso o cutback existe: voltar para a fonte de energia.

**Ordem de grandeza [D].** Descer 2 m de face sem perdas rende 6,3 m/s; a cavada medida entra a ≈ 7 m/s. Ou seja, uma descida completa de uma onda de 2 m já entrega quase toda a velocidade observada — o resto vem de borda e bombeada.

### A5. Bottom turn (cavada)

**Por que é a base.** "A manobra mais importante do surfe" ([Surfer Today](https://www.surfertoday.com/surfing/how-to-do-a-bottom-turn-in-surfing); [Surfguru](https://surfguru.com.br/conteudo/o-guia-mais-completo-de-manobras-de-surf-de-pranchinha-2022-05-03-27754.html)); Dane Reynolds a compara à bandeja do basquete, com todo o resto sendo a enterrada ([Stab](https://stabmag.com/news/how-to-bottom-turn-with-dane-reynolds/)). Ela redireciona a velocidade da descida de volta para cima da face; a profundidade e a força da cavada determinam altura, velocidade e explosão do que vem depois ([Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/bottom-turn)). "A velocidade se faz na cavada" ([Seabreeze](https://www.seabreeze.com.au/Articles/Surfing/The-Bottom-Turn-Where-Speed-Comes-From)); é possível sair dela com mais velocidade do que se entrou ([Surf Simply](https://surfsimply.com/magazine/how-a-surfboard-works)).

**Profundidade ↔ verticalidade** [T]:
- Cavada funda (desce mais, curva mais fechada, mais rotação) → ataque vertical ao lip ([Hawaiian South Shore](https://www.hawaiiansouthshore.com/blogs/hawaiian-south-shore-surfing-blog/surf-maneuvers-series-part-3-bottom-turntop-turn-combo); [Aotearoa Surf](https://aotearoasurf.co.nz/how-to-bottom-turn-surfing/)).
- Cavada rasa (a meia altura) → conserva velocidade horizontal; é a preparação de floater e de aéreo ([Safari Surf](https://safarisurfschool.com/2024/07/03/intermediate-surf-maneuvers-101/); [SC Elite](https://www.scelitesurfing.com/blog/how-to-land-airs-surfing)).
- Começar a cavada cedo demais tira potência ([San Diego Surf School](https://www.sandiegosurfingschool.com/?p=13081)).
- Mecânica: comprimir fundo na base, olhar para a seção-alvo, cravar a borda de dentro e estender ao projetar ([Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/bottom-turn); [Seabreeze](https://www.seabreeze.com.au/Articles/Surfing/The-Bottom-Turn-Where-Speed-Comes-From)).

**Números medidos**
- Velocidade de entrada ≈ 7,1 m/s; no cutback seguinte ≈ 6,4 m/s. A velocidade na cavada é sempre maior que no cutback, em qualquer nível ([MDPI 2020](https://doi.org/10.3390/proceedings2020049158); [PLOS ONE 2020](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0232035)).
- Borda inclinada ≈ 42° na cavada e ≈ 75° no cutback ([Sci. Reports 2024](https://www.nature.com/articles/s41598-024-58387-y)).
- Flexão máxima das quilhas (8–9%, até 10%) acontece na primeira cavada, quando a velocidade é máxima, e decai ao longo da onda; velocidades de até 6 m/s nas sessões ([MRS Advances 2024](https://link.springer.com/article/10.1557/s43580-024-00795-3); [Okun](https://www.scienceofsurfing.com/p/fin-flex)).
- ≈ 70 libras-força (≈ 310 N) por quilha em curvas, em onda de rio (fonte secundária, [Okun](https://www.scienceofsurfing.com/p/fin-flex)).
- Rotação aumenta com o nível do surfista; a velocidade no cutback depende mais da energia da onda ([MDPI 2020](https://doi.org/10.3390/proceedings2020049158)).

**Forças g.** Não achei medição publicada de g especificamente na cavada. O que existe: (a) uma prancha instrumentada registrou aceleração máxima de 2,0 ± 0,1 g, sem o trecho dizer em qual manobra ([ResearchGate](https://www.researchgate.net/publication/378217869_Measuring_the_flex_in_surfboard_fins_during_surfing)); (b) estimativa por v²/r [D]: a 7 m/s, raio de 8 m dá 0,62 g lateral (1,18 g total), 5 m dá 1,0 g (1,41 g total), 3 m dá 1,66 g (1,94 g total). **Faixa razoável para o jogo: 1,2–2,0 g, com 2 g como teto de uma cavada de elite.**

### A6. Aéreos

**Alturas, distâncias e tempos**

| Caso | Dado | Fonte |
|---|---|---|
| Filipe Toledo, Oi Rio Pro 2018 (nota 10) | decolagem > 20 mph (≈ 30 pés/s ≈ 9,1 m/s); 5–6 pés acima do lip; queda total 10–11 pés (pousou na base); ≈ 30 pés de distância; ≈ 405° em ≈ 1,2 s [M] | [Biologic Forensics](https://www.biologicforensics.com/whats-in-a-10-0/); [The Inertia](https://www.theinertia.com/surf/using-photogrammetry-and-projectile-motions-calculations-to-analyze-just-how-gnarly-this-filipe-toledo-air-was/) |
| Mesmo aéreo, narração ao vivo | "4 ou 5 pés acima do lip"; outro narrador chutou 15 pés [T] | [BeachGrit](https://beachgrit.com/2018/05/cote-filipe-just-landed-the-air-of-the-year/) |
| John John Florence, Keramas (Oakley Pro Bali) | alley-oop de rotação completa ≈ 7 pés acima do lip; tido como o mais alto em competição [T] | [Stab](https://stabmag.com/news/the-highest-alley-oop-ever-landed/) |
| Lista "melhores e maiores aéreos" | entradas de 5 a 12 pés; ponto ideal 6–10 pés; Nathan Fletcher em Pipeline 15+ pés [T] | [Monster Children](https://www.monsterchildren.com/articles/a-scientific-analysis-of-the-best-and-biggest-airs) |
| Aéreo comum | sem medição encontrada; o coaching descreve o primeiro passo como "um pulinho para fora do lip" [T] | [Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/aerial-basics) |

Checagem de consistência do caso Toledo [D]: subir 1,7 m exige 5,8 m/s vertical; com 9,1 m/s totais sobra ≈ 7,0 m/s horizontal, ângulo de lançamento ≈ 40°. Subida 0,59 s + queda de 3,2 m em 0,81 s = 1,4 s no ar e ≈ 9,8 m de distância — coerente com os ≈ 30 pés e ≈ 1,2 s publicados.

**Velocidade mínima de decolagem.** Não há número publicado. Estimativa [D]: para subir 0,5 m acima do lip são precisos 3,1 m/s na vertical; somando 5–7 m/s ao longo da onda, a velocidade total fica em 6–8 m/s (21–28 km/h) — igual ou acima da velocidade medida numa cavada normal. Isso explica o conselho de coaching: "você precisa de mais velocidade do que parece natural" e cavada rasa para não gastá-la ([SC Elite](https://www.scelitesurfing.com/blog/how-to-land-airs-surfing)). Aéreo grande: ≈ 9 m/s.

**Decolagem** [T]: comprimir fundo antes do lip e estender de forma explosiva no lip ([Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/aerial-basics)); base mais aberta e chute na rabeta com cerca de 66% do peso ([Surfer Today](https://www.surfertoday.com/surfing/how-to-do-an-aerial-in-surfing)); sair cedo demais deixa sem velocidade e altura, sair tarde demais tira o controle do pouso ([Mission Beach](https://www.missionbeachsurfingschool.com/advanced-surfing-techniques-how-to-master-aerial-maneuvers/)). Boa parte da execução se decide antes de sair da face ([Surf Simply](https://surfsimply.com/magazine/flying-high)). No ar o surfista é um projétil: só a gravidade atua.

**O que define pouso limpo**
- Zonas, da melhor para a pior para as articulações: face da onda (meia altura) e espuma; depois o flat à frente. Pousar no flat põe muita força em joelho e tornozelo e pode quebrar prancha; ainda assim, profissionais pousam no flat em rotações ([Surfer](https://www.surfer.com/how-to/frontside-air-reverse-1); [Wavelength](https://wavelengthmag.com/how-to-start-landing-airs-alan-stokes/); [Okun](https://www.scienceofsurfing.com/p/successful-airs)).
- Traços associados a pouso bem-sucedido em 121 aéreos do CT 2015: tornozelo da frente em dorsiflexão e centro de massa sobre o centro da prancha ([Forsyth 2018](https://onlinelibrary.wiley.com/doi/10.1111/sms.13055)).
- Prancha plana ou levemente de bico para baixo, peso centrado, joelhos dobrados absorvendo; pousar de bico embica, pousar desequilibrado joga por cima da borda; olhar para o ponto de pouso ([Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/aerial-basics); [Neptune](https://neptune.coach/blog/how-to-do-an-aerial-in-surfing)).
- A perna da frente absorve a maior parte da carga; aéreo reto de frontside carrega as pernas mais forte e mais rápido que o air reverse ([SC Elite](https://www.scelitesurfing.com/blog/how-to-land-airs-surfing)).
- Para o juiz, a manobra só conta se terminar com controle; perda de controle ou tempo excessivo de recuperação derrubam a nota ([WSL, critérios de El Salvador](https://www.worldsurfleague.com/posts/540759/judging-criteria-surf-city-el-salvador-pro)).

**Estatística de competição**
- Aéreos têm a menor taxa de conclusão: 45,4% no CT masculino 2015 (55,4% nas finais) e recebem notas significativamente maiores que tubos e curvas ([Forsyth 2017](https://pubmed.ncbi.nlm.nih.gov/28253028/)).
- CT 2016: 52,5% de acerto; 275 ondas com aéreo em 3.475 analisadas (≈ 8% [D]); 92% feitos de frente para a onda ([SciELO](https://www.scielo.br/j/rbcdh/a/sFKYxyVWJrGPRHF4vyLVkww/?lang=en)).
- Dos 121 aéreos de 2015, 67 foram frontside air reverse e 15 frontside air reto ([Forsyth 2018](https://onlinelibrary.wiley.com/doi/10.1111/sms.13055)). Em pouso simulado em laboratório: 100% de sucesso no aéreo reto e 60% no reverse ([revisão 2025](https://www.mdpi.com/2673-7078/6/2/36)).

**Rotações e marcos históricos**

| Manobra | Quem / quando | Fonte | Observação |
|---|---|---|---|
| Backflip filmado ("Flynnstone flip") | Flynn Novak, 2010, Rocky Point | [ESPN](https://www.espn.com/action/surfing/story/_/id/8770351/flynn-novak-flintstone-flip) | Timmy Curran disputa a primazia |
| Backflip em competição | Gabriel Medina, 14/05/2016, Oi Rio Pro, nota 10 dos cinco juízes | [Guinness](https://www.guinnessworldrecords.com/world-records/452739-first-backflip-landed-in-a-surfing-world-championships-event); [The Inertia](https://www.theinertia.com/surf/medina-just-scored-a-perfect-10-for-a-backflip/) | Registrado como primeiro em evento do circuito mundial |
| 540 de frontside | Kelly Slater, outubro de 2014, Peniche (dia sem competição) | [Surfer Today](https://www.surfertoday.com/surfing/kelly-slater-completes-a-540-air-reverse-in-peniche) | A própria ASP chamou de 720 no vídeo e de 540 no site ([The Inertia](https://www.theinertia.com/surf/why-kelly-slaters-air-was-a-720-not-a-540/)) |
| Spindle flip 540 | Matt Meola, 2015, Maui | [Stab](https://stabmag.com/stabcinema/matt-meola-lands-first-spindle-flip-540/); [Maui Now](https://mauinow.com/2015/06/03/mauis-matt-meola-invents-new-aerial-trick/) | Variação de backflip com giro |
| 540 de backside | Albee Layer, novembro de 2016 | [Surfer](https://www.surfer.com/culture/albee-layers-backside-540-video-interview); [Stab](https://stabmag.com/stabcinema/watch-albee-layer-lands-surfings-first-backside-540/) | Tentou por um ano e meio |
| 720 | Tentativas de Julian Wilson e Matt Meola; nenhuma fonte confirma um 720 limpo | [Surfer Today](https://www.surfertoday.com/surfing/albee-layer-pulls-first-ever-double-alley-oop-in-surfing); [Surfer](https://www.surfer.com/news/craziest-airs-ive-ever-seen-2-freakish-flips-highlight-waco-extravaganza) | Tratar como manobra-limite |
| Backflip com grab stalefish ("stalefish flipper") | Hughie Vaughan, 2025, piscina de Waco | [Surfer](https://www.surfer.com/news/hughie-vaughn-best-air-ever-surfing-tony-hawk); [The Inertia](https://www.theinertia.com/surf/hughie-vaughan-pulls-off-best-air-done-in-a-wave-pool-gets-nod-from-tony-hawk/) | Chamado de inédito pela organização |

### A7. Tubos

**Tempos.** De uma fração de segundo a 10 s ou mais numa onda boa ([Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/barrel-riding)). Referências longas: ≈ 20 s de tubo no Surf Ranch, segundo Filipe Toledo ([WSL](https://www.worldsurfleague.com/posts/282546/slaters-surf-ranch-science-revealed)); "bem mais de 20 s" de Caity Simmers ([TGR](https://www.tetongravity.com/surf-phenom-caity-simmers-and-the-tube-that-kept-going/)); 120 s de onda com 8 tubos e ≈ 1,5 km para Koa Smith em Skeleton Bay, junho de 2018 ([WSL](https://www.worldsurfleague.com/posts/338722/120-seconds-that-changed-koa-smith-s-life); [Red Bull](https://www.redbull.com/au-en/get-a-360-degree-look-at-the-best-wave-ever-recorded)) — isso dá ≈ 12,5 m/s de média [D]. Não existe recorde oficial; a alegação de 30 s para Cory Lopez vem de listas sem data nem vídeo.

**Controle de velocidade dentro do tubo** [T]
- Frear (stall): peso no pé de trás / na rabeta; arrastar a mão de trás na face; duas mãos; arrastar o quadril (butt drag, comum de backside); snap-stall antes de entrar ([Surfer](https://www.surfer.com/how-to/get-barreled); [Surfer Today](https://www.surfertoday.com/surfing/how-to-stall-a-surfboard); [glossário da Wikipedia](https://en.wikipedia.org/wiki/Glossary_of_surfing)).
- Acelerar: pressão no pé da frente; projetar o corpo para a frente quando a saída começa a fugir ([Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/barrel-riding)).
- De backside: pig dog — agachado com o joelho de trás baixo e a mão na borda de fora ([The Inertia](https://www.theinertia.com/surf/the-origins-of-the-pig-dog-a-technique-that-changed-backside-tube-riding/)).
- Olhar fixo na saída; quando o tubo parece fechar, esperar um pouco mais pode compensar, porque a onda pode reabrir ([BookSurfCamps](https://www.booksurfcamps.com/news/how-to-get-barreled)).

**Linha alta vs. baixa.** Uma fonte afirma que ficar alto demais na face faz perder velocidade e controle ([Rapture](https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/barrel-riding)). A regra prática de que a linha alta dentro do tubo é mais rápida (e arrisca ser pego pelo lip) e a baixa é mais lenta (e expõe ao foam ball) é [memória — não verificado nesta pesquisa]. As fontes não resolvem a questão; ver Divergências.

**Foam ball.** A espuma turbulenta dentro do tubo. Quem anda fundo é alcançado e levantado por ela; a técnica é manter o bico alto e o peso no pé de trás para passar por cima ([Independent Surfer](https://independentsurfer.com/glossary-of-surfing-terms-and-surf-slang); [Surfer Today](https://www.surfertoday.com/surfing/how-to-foam-climb-waves-in-surfing); [Stab](https://stabmag.com/stabcinema/what-the-fk-koa-smith-does-it-again-at-skeleton-bay-and-teaches-us-how-to-survive-a-vicious-foamball)).

**Spit (baforada).** Jato horizontal de água aerada e ar comprimido que sai pela boca do tubo quando a pressão interna sobe de repente. Só acontece em ondas que quebram rápido e mantêm o tubo aberto. Pode cegar e até derrubar o surfista; quando ele sai junto com o jato, foi "cuspido" ([EOS](https://www.eos.surf/encyclopedia/spit-spitter)). No Brasil: "baforada" ([Esportelândia](https://www.esportelandia.com.br/surf/girias-do-surf/)).

### A8. Pranchas

| Tipo | Comprimento | Exemplo típico | Efeito no comportamento | Fonte |
|---|---|---|---|---|
| Pranchinha (shortboard) | ≈ 5'6"–6'6" | 5'8" × … × 2,31" (31,6 L) | Máxima manobrabilidade; a mais difícil de remar e equilibrar; pouca borda, precisa bombear | [Isle](https://www.islesurfandsup.com/different-types-of-surfboards/); [Boardcave](https://www.boardcave.com.au/information/types-of-surfboards) |
| Fish | ≈ 5'0"–6'6" (5'2"–6'4") | Mesma faixa da pranchinha, mais larga e grossa | Mais volume e flutuação; rápida em onda fraca; menos vertical | [Isle](https://www.islesurfandsup.com/different-types-of-surfboards/) |
| Step-up | Alguns centímetros a mais que a pranchinha do surfista; modelos de 5'10" a 7'10" | Mesma largura, mais comprimento e espessura | Remada e estabilidade em onda maior, sem virar gun | [OMBE](https://ombe.co/guides/the-ombe-guide-to-the-ideal-step-up-board); [FCD](https://www.fcdsurfboards.com/step-deck) |
| Gun | 7'0"–9'6" (fontes vão até 12'); para remar onda grande, a partir de ≈ 9'6" | Bico estreito, mais massa à frente | Estabilidade e velocidade em ondas acima de 10 pés; curva longa | [Clean Line](https://www.cleanlinesurf.com/guns-step-ups); [Red Bull](https://redbull.com/za-en/big-wave-surfboards-explained) |
| Funboard / evolution | ≈ 7'–8' | 7'6" × 21,5" × 2,8" (52 L) | Meio-termo: mais manobrável que long, ainda estável; boa para aprender | [Isle](https://www.islesurfandsup.com/different-types-of-surfboards/); [Shopee blog](https://shopee.com.br/blog/tipos-de-prancha-de-surf/) |
| Longboard | 9'+ | 9'4" × 23" × 3,2" (78,6 L) | Máxima flutuação, remada e estabilidade; curvas lentas e suaves; gera velocidade só com a borda | [Isle](https://www.islesurfandsup.com/different-types-of-surfboards/) |

Regras gerais: mais volume e largura = mais estabilidade e entrada fácil; menos volume e bordas finas = mais velocidade de resposta e manobra, com remada e equilíbrio mais difíceis ([Boardcave](https://www.boardcave.com.au/information/types-of-surfboards)). Mais borda na água = mais empuxo em trim ([Surf Simply](https://surfsimply.com/magazine/how-a-surfboard-works)). Base de quilha mais longa = mais "drive" ao bombear e na cavada ([Okun](https://www.scienceofsurfing.com/p/fins-part-one)). "Evolution" como nome brasileiro do funboard: [memória — não verificado nesta pesquisa].

---

## BLOCO B — Manobras

### B1. Definições

Convenção: **frontside** = de frente para a onda; **backside** = de costas. **Pocket** = parte íngreme junto à quebra. **Ombro** = parte ainda não quebrada, mais longe e mais cheia.

**Bottom turn — cavada.** Curva na base da onda, logo após a descida, que redireciona o surfista de volta para a face ou para o lip. Zona: base/flat. É de transição: liga uma manobra à outra e define a seguinte (A5). Termo BR: "cavada" ([Palavras do Surf](https://palavrasdosurf.wordpress.com/2016/09/16/manobras-de-surf-o-guia-absolutamente-completo/); [Surfguru](https://surfguru.com.br/conteudo/o-guia-mais-completo-de-manobras-de-surf-de-pranchinha-2022-05-03-27754.html)).

**Top turn.** Termo guarda-chuva para qualquer mudança de direção na parte alta da face que devolve o surfista para baixo. Carve, snap, rasgada e batida são tipos de top turn. Sem termo único no Brasil; "manobra de topo" é [memória — não verificado nesta pesquisa].

**Carve.** Curva longa, suave e potente com a borda enterrada o tempo todo e as quilhas presas ([Cornwalls](https://www.cornwalls.co.uk/surfing/dictionary.htm); [Independent Surfer](https://independentsurfer.com/glossary-of-surfing-terms-and-surf-slang)). Zona: face aberta, do meio ao topo. Diferença: raio grande, sem soltar a rabeta, sem tocar o lip. Termo BR: usa-se "carve" e, por extensão, "rasgada"; "arco" é [memória — não verificado nesta pesquisa].

**Rasgada.** Termo brasileiro. O surfista sobe em direção à crista e, antes de chegar lá, muda de direção com força trocando de borda e volta para a base ([Palavras do Surf](https://palavrasdosurf.wordpress.com/2016/09/16/manobras-de-surf-o-guia-absolutamente-completo/)); joga a rabeta e força o pé de trás para "jogar o máximo de água possível" ([Blog BB](https://blog.bb.com.br/aprenda-manobras-do-surfe-e-curta-a-wsl-no-brasil/)); "guinada de 180° na parede" ([FR Surf](https://frsurf.com.br/dicasdesurf/sobre-as-manobras/)). Zona: terço superior da face, abaixo do lip. Em inglês corresponde ao top-turn de borda com força (carve/hack/gouge) e, quando curta, ao snap. Glossários divergem: alguns a traduzem como snap, um a iguala a tail slide ([Pranchanova](https://pranchanova.com/conteudo/linguagem-surf/)).

**Snap.** Curva rápida, seca e de raio mínimo no topo da onda, pivotando sobre a rabeta ([Wavetours](https://www.wavetours.com/en/info/surf-glossary); [Topway](https://www.topwayschool.com/blog/manobras-de-surf-em-ingles)). Zona: pocket, topo. Diferença para o carve: é troca brusca de direção, não arco. Diferença para a batida: não precisa acertar o lip. No Brasil o termo é usado em inglês e frequentemente tratado como sinônimo de batida ([Comsurf](https://comsurf.com.br/glossario-do-surf)).

**Batida (off-the-lip).** Depois da cavada o surfista sobe a parede e bate o fundo da prancha na crista, deixando a prancha — principalmente a rabeta — sair para fora da onda ([Palavras do Surf](https://palavrasdosurf.wordpress.com/2016/09/16/manobras-de-surf-o-guia-absolutamente-completo/)). É "similar à rasgada, porém mais curta e vertical; quanto mais vertical, mais crítica e mais água joga" ([Blog BB](https://blog.bb.com.br/aprenda-manobras-do-surfe-e-curta-a-wsl-no-brasil/)). Zona: lip. Gírias: pedrada, paulada, tijolada.

**Reentry.** Ataque vertical ao lip seguido de retorno imediato à onda, girando cerca de 180° para descer ([Peniche Surf Camp](https://www.penichesurfcamp.com/surf-manual/surf-maneuvers/)). Um glossário britânico separa: off-the-lip desce pela face ainda lisa; reentry desce junto com a espuma que está quebrando ([Cornwalls](https://www.cornwalls.co.uk/surfing/dictionary.htm)). No Brasil costuma ser sinônimo de batida ([Labra](https://labra.com.br/quais-sao-as-manobras-do-surf-nomes-e-como-fazer/)). Em competição foi a manobra mais frequente do CT 2012 ([Lundgren 2014](https://doi.org/10.1260/1747-9541.9.4.663)).

**Cutback.** Curva de retorno do ombro para a parte com mais energia, quase 180° ([Independent Surfer](https://independentsurfer.com/glossary-of-surfing-terms-and-surf-slang); [Palavras do Surf](https://palavrasdosurf.wordpress.com/2016/09/16/manobras-de-surf-o-guia-absolutamente-completo/)). Zona: ombro → pocket. Diferença para a rasgada: acontece longe da quebra, na parte cheia, e sua função é reposicionar. Termo BR: "cutback".

**Roundhouse cutback.** Cutback completo em que o surfista vai até a espuma, rebate nela e volta à direção original; a trajetória desenha um 8 ou símbolo de infinito ([Wavetours](https://www.wavetours.com/en/info/surf-glossary); [Surfguru](https://surfguru.com.br/conteudo/o-guia-mais-completo-de-manobras-de-surf-de-pranchinha-2022-05-03-27754.html)). Diferença: duas reversões e o rebote na espuma.

**Floater.** O surfista sobe no lip ou na espuma de uma seção que está quebrando, desliza por cima dela e cai de volta na base ([Safari Surf](https://safarisurfschool.com/2024/07/03/intermediate-surf-maneuvers-101/); [Maira Miyazawa](https://mairamiyazawa.com.br/2025/02/17/as-principais-manobras-do-surf/)). Pede cavada rasa. Função: passar uma seção que fechou. Zona: em cima do lip/espuma.

**Layback.** Rasgada ou snap tão forte que o surfista se deita para trás e encosta as costas na onda ([Surfguru](https://surfguru.com.br/conteudo/o-guia-mais-completo-de-manobras-de-surf-de-pranchinha-2022-05-03-27754.html)); "mistura de batida com rasgada se apoiando para trás na água" ([Ukelele](https://blog.ukelele.com.br/dicionario-do-surf/)). É um modificador de estilo e risco sobre outra curva.

**Tail slide.** A rabeta derrapa pela face com as quilhas soltas da água ([Pranchanova](https://pranchanova.com/conteudo/linguagem-surf/); [Independent Surfer](https://independentsurfer.com/glossary-of-surfing-terms-and-surf-slang)). Classificada como manobra contemporânea ([Surfguru](https://surfguru.com.br/conteudo/o-guia-mais-completo-de-manobras-de-surf-de-pranchinha-2022-05-03-27754.html)). Diferença para o snap: as quilhas perdem aderência de propósito e a prancha anda de lado.

**360° na face.** Volta completa sobre si mesmo sem sair da água ([Palavras do Surf](https://palavrasdosurf.wordpress.com/2015/11/30/imagens-das-manobras-de-surf-que-voce-precisa-conhecer/)).

**Aéreo.** O surfista usa o lip como rampa, sai inteiro da água com a prancha e pousa de volta na onda ([Arenque](https://arenque.com.br/glossario-do-surf/); [Surfguru](https://surfguru.com.br/conteudo/o-guia-mais-completo-de-manobras-de-surf-de-pranchinha-2022-05-03-27754.html)). Critérios de qualidade da WSL: seção crítica de onde sai, altura e projeção (amplitude e distância), tecnicidade (grabs, inversões, rotações) e execução (velocidade, fluidez, pouso controlado) ([WSL](https://www.worldsurfleague.com/posts/540759/judging-criteria-surf-city-el-salvador-pro)).

**Grabs** (nomes vindos do skate; as fontes se contradizem em parte) ([Surfer](https://www.surfer.com/culture/thats-bullshit-name-that-grab-031809); [Stab](https://stabmag.com/style/a-list-of-airs-youll-probably-see-at-stab-high/); [Wikipedia](https://en.wikipedia.org/wiki/Indy_grab)):

| Grab | Mão e borda | Observação |
|---|---|---|
| Indy | Mão de trás na borda dos dedos, entre os pés | Fontes concordam |
| Mute | Mão da frente na borda dos dedos, entre os pés | Surfer e Stab divergem sobre o lado (front/back) |
| Slob | Mão da frente na borda dos dedos, de frontside | Fontes concordam |
| Melon | Mão da frente na borda do calcanhar, atrás da perna da frente | — |
| Method | Melon "tweakado" (prancha puxada para cima e para trás) | Alguns chamam os dois pelo mesmo nome |
| Stalefish | Mão de trás na borda do calcanhar, passando por trás da perna | Texto da fonte confuso; descrição completada de [memória — não verificado nesta pesquisa] |
| Lien | Mão da frente na borda do calcanhar, perto do bico | Sem definição de surfe na busca: [memória — não verificado nesta pesquisa] |
| Double grab | Uma mão em cada borda | — |
| Superman | Double grab estendido, os pés saem da prancha por um instante | "Moda passageira" segundo a Stab |

**Air reverse.** Rotação de ≈ 180° no ar; o surfista pousa de costas (rabeta para a frente) e completa o giro deslizando na água com ajuda das quilhas (revert) ([The Inertia](https://www.theinertia.com/surf/lets-air-it-out-surfings-air-rors/); [Wikipedia](https://en.wikipedia.org/wiki/Surfing)). É o aéreo mais comum em competição.

**Alley-oop.** Aéreo que gira no sentido oposto ao do air reverse ([Wikipedia](https://en.wikipedia.org/wiki/Surfing)). Regra prática de sinal: o air reverse continua o giro do top turn; o alley-oop continua o giro da cavada, rodando "para dentro da onda" enquanto o corpo viaja ao longo dela — [memória — não verificado nesta pesquisa] quanto à regra de sinal.

**360° aéreo (full rotation).** Giro de 360° ou mais completado no ar, pousando de frente, sem revert ([The Inertia](https://www.theinertia.com/surf/lets-air-it-out-surfings-air-rors/)).

**540° e 720°.** Uma volta e meia e duas voltas. A contagem é polêmica: o surfe tende a contar só o que girou no ar; skate e snowboard contam o total. O mesmo aéreo de Slater em 2014 foi chamado de 540 e de 720 ([The Inertia](https://www.theinertia.com/surf/why-kelly-slaters-air-was-a-720-not-a-540/)).

**Backflip.** Rotação para trás em torno do eixo transversal (cambalhota), pousando na onda ([Surfer Today](https://www.surfertoday.com/surfing/how-to-do-a-backflip-on-a-surfboard)). Variações: spindle (flip com giro), com grab.

**Tubo.** Surfar dentro da cavidade formada pelo lip que se projeta sobre a face ([Wikipedia](https://en.wikipedia.org/wiki/Tube_riding); [Esportelândia](https://www.esportelandia.com.br/surf/girias-do-surf/)). Termos BR: "tubo", "entubar".

**Saída de tubo.** Sair em pé e com controle pela boca do tubo. Variantes: saída limpa, saída pela baforada (spit), saída depois de passar pelo foam ball. Tubo sem saída não é manobra concluída; ver taxa de ≈ 60%.

### B2. Distinções-chave entre manobras parecidas

| Par | O que separa |
|---|---|
| Batida × rasgada | Batida acerta o lip, na vertical, e a rabeta sai da onda. Rasgada vira antes do lip, na face, com a borda enterrada e jogando água |
| Batida × reentry | Em inglês: off-the-lip desce pela face lisa; reentry desce com a seção quebrando. No Brasil os dois são "batida" |
| Batida × snap | Snap é definido pela brusquidão e raio mínimo do pivô, não pelo contato com o lip. No Brasil muitos glossários tratam como sinônimos |
| Snap × carve | Raio e duração: snap é curto e pivotado na rabeta; carve é arco longo com borda engajada |
| Rasgada × cutback | Posição e função: rasgada é no topo, perto da quebra, e é expressiva; cutback começa no ombro e serve para voltar à fonte de energia |
| Cutback × roundhouse | Roundhouse vai até a espuma, rebate nela e volta: duas reversões, traçado em 8 |
| Snap × tail slide | No tail slide as quilhas soltam e a prancha derrapa de lado; no snap elas seguram |
| Floater × batida/reentry | Floater viaja ao longo, por cima do lip/espuma; a batida inverte a direção vertical |
| Air reverse × alley-oop | Sentido de rotação oposto |
| Air reverse × 360 aéreo | Reverse pousa de costas e termina o giro na água; 360 pousa de frente |
| 540 × 720 | Depende de contar ou não o revert; o jogo deve contar graus no ar e graus de revert em separado |

### B3. Tabela de manobras

Colunas "Dificuldade" e "Risco" (1–5) são **juízo meu**, ancorado nas taxas de conclusão e notas médias medidas (linhas 23–25 da tabela de calibração). "Assinatura" é **proposta de detecção**, não dado de pesquisa; os limiares precisam de ajuste em playtest. Variáveis: **u** = altura normalizada na face (0 base, 1 lip); **θ** = direção da velocidade em relação à linha da onda (0° = ao longo, rumo ao ombro; +90° = subindo reto; −90° = descendo reto; 180° = voltando para a espuma); **φ** = inclinação de borda; **ω** = taxa de guinada; **β** = ângulo de derrapagem (rumo da prancha − rumo da velocidade); **s** = distância ao ponto de quebra.

| Nome | Termo BR | Zona da onda | Assinatura detectável | Dif. | Risco |
|---|---|---|---|---|---|
| Bottom turn | Cavada | Base | u < 0,3; θ passa de negativo a positivo, Δθ ≥ 60°; φ sustentado ≈ 35–45° na borda de dentro; carga > 1,2 g; velocidade perto do máximo da onda | 1 | 1 |
| Top turn | (manobra de topo) | Terço superior | u > 0,6; θ passa de positivo a negativo, Δθ ≥ 60°; sem outra assinatura mais específica | 2 | 1 |
| Carve | Carve / arco | Meio–topo da face aberta | Δθ 90–150° em arco longo (≥ 0,8 s), β < 10°, φ alto e contínuo, perda de velocidade pequena | 2 | 1 |
| Rasgada | Rasgada | Terço superior, abaixo do lip | u 0,6–0,9; Δθ 90–180° com troca de borda; pico de ω ≥ 2,5 rad/s; spray grande; sem contato com o lip | 3 | 2 |
| Snap | Snap (batida, em parte do uso) | Pocket, topo | Δθ ≥ 90° em < 0,5 s; raio mínimo; peso atrás; ω de pico alto; s pequeno | 3 | 2 |
| Batida | Batida, pedrada, paulada | Lip | Aproximação com θ ≥ 60°; prancha cruza u ≥ 0,95 e rabeta/quilhas passam da crista; reversão Δθ ≈ 150–180°; desce pela face | 3 | 3 |
| Reentry | Reentry / batida | Lip de seção quebrando | Igual à batida, mas o lip daquela seção está caindo e o surfista desce com a espuma | 3 | 3 |
| Cutback | Cutback | Ombro → pocket | Começa com s grande; Δθ ≈ 150–180° de volta para a espuma; u médio; termina com θ ≈ 180° | 2 | 1 |
| Roundhouse cutback | Roundhouse | Ombro → espuma → face | Cutback + contato com a espuma + segunda reversão ≈ 180°; trajetória em 8 | 3 | 2 |
| Floater | Floater | Sobre o lip/espuma | u ≥ 1 por ≥ 0,4 s com θ ≈ 0° (viajando ao longo); depois queda curta e pouso na base | 2 | 2 |
| Layback | Layback | Topo/pocket | Modificador sobre snap ou rasgada: tronco inclinado para trás além do limite, costas ou mão de trás na água, recuperação em pé | 4 | 3 |
| Tail slide | Tail slide | Topo | β > 25–30° por > 0,2 s (quilhas soltas) durante uma curva de topo; recuperação sem queda | 4 | 3 |
| 360° na face | 360 | Topo/face | Guinada acumulada ≥ 360° sem estado aéreo | 4 | 3 |
| Aéreo reto | Aéreo | Lip (rampa) → face/espuma | Estado aéreo > 0,3 s com a prancha acima do lip; guinada no ar < 90°; pouso com prancha sob os pés | 4 | 4 |
| Aéreo com grab | Aéreo com grab | Idem | Aéreo + contato de mão com a borda no ar; registrar mão e borda para nomear o grab | 4 | 4 |
| Air reverse | Aéreo reverse | Idem | Aéreo com ≈ 180° de guinada no ar no sentido do top turn; pouso de rabeta para a frente; + ≈ 180° de revert na água | 4 | 4 |
| Alley-oop | Alley-oop | Idem | Aéreo com guinada ≥ 180° no sentido oposto ao air reverse | 5 | 4 |
| 360° aéreo | Aéreo 360 / full rotation | Idem | Guinada no ar ≥ 360°; pouso de frente; revert < 90° | 5 | 5 |
| 540° | 540 | Idem | Guinada total ≥ 540° (ar + revert), reportando as duas parcelas | 5 | 5 |
| 720° | 720 | Idem | Guinada total ≥ 720°; manobra-limite, sem registro confirmado | 5 | 5 |
| Backflip | Backflip | Idem | Rotação de arfagem (eixo transversal) ≥ 360° no ar | 5 | 5 |
| Tubo | Tubo / entubar | Dentro da cavidade | Surfista coberto pelo lip por > 0,5–1 s; medir tempo e profundidade atrás da linha do lip | 4 | 4 |
| Saída de tubo | Saída do tubo | Boca do tubo | Transição coberto → descoberto em pé e com velocidade; marcar se saiu com baforada ou depois de foam ball | 4 | 4 |

Âncoras medidas para os limiares: guinada média em curvas 2,6–2,7 rad/s, rolagem 1,1 rad/s, velocidades 6–7 m/s, borda 42° na cavada, rotação aérea de elite ≈ 340°/s. Classificadores publicados que usam sensores inerciais distinguem "sem manobra / cutback / snap" com 78% de acerto ([MLSurf, Fraunhofer](https://www.aicos.fraunhofer.pt/en/work/publications/theses/mlsurf.html)) — sinal de que a fronteira entre curvas parecidas é difusa mesmo com dado real.

---

## BLOCO C — Julgamento profissional

### C1. Critérios e mecânica da WSL

**Critérios** (art. 13.05 do livro de regras 2026, segundo o resumo da busca) ([livro de regras](https://www.worldsurfleague.com/asset/43912/2026+WSL+Rule+Book+1102026.pdf); [página de regras](https://www.worldsurfleague.com/pages/rules-and-regulations); [suporte WSL](https://support.worldsurfleague.com/hc/en-us/articles/360001534067-What-are-the-judging-criteria-)):
1. Comprometimento e grau de dificuldade
2. Manobras inovadoras e progressivas
3. Combinação de manobras maiores
4. Variedade de manobras
5. Velocidade, potência e fluidez

Não se aplicam a longboard nem a ondas gigantes, que têm capítulos próprios. A ênfase muda conforme o local e as condições do dia.

**Escala de notas** ([página de regras](https://www.worldsurfleague.com/pages/rules-and-regulations)):

| Faixa | Rótulo |
|---|---|
| 0,0–1,9 | Fraco (Poor) |
| 2,0–4,9 | Regular (Fair) |
| 5,0–6,4 | Bom (Good) |
| 6,5–7,9 | Muito bom (Very Good) |
| 8,0–10,0 | Excelente (Excellent) |

**Cálculo.** Cinco juízes dão nota de 0 a 10 a cada onda; a maior e a menor são descartadas e a nota é a média das três restantes. Não há limite de ondas pontuadas; somam-se as duas melhores de cada surfista, até 20 pontos ([página de regras](https://www.worldsurfleague.com/pages/rules-and-regulations); [Red Bull FAQ](https://www.redbull.com/au-en/events/wsl-championship-tour-tahiti-pro/wsl-faq)). Uma nota "perfeita" é quando os cinco juízes dão 10.

**Duração.** Baterias de 20 a 30 min, com tempo extra se as condições pedirem ([Red Bull FAQ](https://www.redbull.com/au-en/events/wsl-championship-tour-tahiti-pro/wsl-faq)). No CT 2026 as baterias são de 30 min; um guia de terceiros cita 35 min para a final ([Judgemate](https://www.judgemate.com/en/guides/wsl-heat-format-explained)). Se ninguém pegar onda nos primeiros 10 min, o head judge pode reiniciar a bateria ([Surfer Today](https://www.surfertoday.com/surfing/what-happens-when-surfers-dont-ride-any-waves-in-a-heat)).

**Prioridade.** Quem tem prioridade tem direito incondicional de escolher e pegar qualquer onda. A ordem é definida pelo juiz de prioridade. O surfista sem prioridade pode remar e pegar ondas desde que não atrapalhe o outro. A prioridade acaba no toque da buzina ([página de regras](https://www.worldsurfleague.com/pages/rules-and-regulations); [Surfer Today](https://www.surfertoday.com/surfing/14738-how-to-lose-a-heat-after-the-buzzer)). Sem prioridade estabelecida vale a posição interna: quem está mais perto do pico tem a onda ([The Inertia](https://www.theinertia.com/surf/heres-what-the-wsl-rule-book-says-about-the-interference-that-decided-the-us-open/)). Como a prioridade nasce no início da bateria (primeira onda surfada passa a prioridade ao adversário) é [memória — não verificado nesta pesquisa].

**Interferência.** É chamada quando a maioria dos juízes entende que um surfista prejudicou o potencial de pontuação de quem tinha direito à onda. Consequências, por ordem de confiança:
- Em situação de prioridade, a nota da bateria do infrator passa a contar só a melhor onda ([página de regras](https://www.worldsurfleague.com/pages/rules-and-regulations)).
- A onda da interferência vale zero e o infrator perde a prioridade ([livro de regras 2026](https://www.worldsurfleague.com/asset/43912/2026+WSL+Rule+Book+1102026.pdf)).
- Duas interferências na mesma bateria = desclassificação da bateria (exceto ondas gigantes) ([página de regras](https://www.worldsurfleague.com/pages/rules-and-regulations)).
- Sem prioridade estabelecida, a segunda melhor onda é cortada pela metade; nos minutos finais, quando a interferência tira do adversário uma onda potencialmente decisiva, zera-se a melhor onda. Esses dois pontos vêm de guias de terceiros ([Judgemate](https://www.judgemate.com/en/guides/how-surfing-is-scored); [Surfer Today](https://www.surfertoday.com/surfing/everything-you-need-to-know-about-interferences-in-pro-surfing)) e há conflito sobre a janela final (5 ou 10 min) — ver Divergências.

### C2. O que separa uma onda 4, 6, 8 e 10

**Dados estatísticos (CT 2012, das quartas em diante)** ([Lundgren 2014](https://doi.org/10.1260/1747-9541.9.4.663)):
- Onda só com manobras de menor risco (curvas): média 5,08 ± 2,21, conclusão ≈ 90%.
- Onda com tubo: média 6,82 ± 2,13.
- Onda com aéreo: média 7,40 ± 1,53; conclusão das manobras de alto risco ≈ 50–60%.

**Como os juízes descrevem o que buscam** ([critérios Gold Coast](https://www.worldsurfleague.com/posts/542422/judging-criteria-bonsoy-gold-coast-pro-presented-by-gwm); [critérios El Salvador](https://www.worldsurfleague.com/posts/540759/judging-criteria-surf-city-el-salvador-pro)):
- Notas altas vão para execução precisa de várias manobras rápidas, potentes e explosivas nas seções mais críticas.
- Tentativas comprometidas de alta dificuldade em seção crítica são notadas.
- Aéreos inovadores são bem pagos, principalmente dentro de combinações.
- A manobra precisa terminar com controle e impulso para a frente para contar; perda de controle ou recuperação demorada tira ponto.
- Um 10 exige os cinco critérios no nível máximo na seção crítica, e a onda precisa oferecer essa oportunidade ([Judgemate](https://www.judgemate.com/en/guides/how-surfing-is-scored)).
- Um 10 pode ser um tubo perfeito, uma combinação de carves radicais ou um único aéreo absurdo, conforme o pico ([Planet Surfcamps](https://planetsurfcamps.co.uk/wsl-judging-system/)).
- Fundamentos quando não há manobra clara: face aberta vale mais que espuma; andar lateralmente vale mais que ir reto ([ISA](https://isasurf.org/downloads/ISA_Rulebook_July_2026.pdf)).
- No critério brasileiro, o grau de dificuldade depende de inclinação, amplitude, altura e grau de giro, e variar o repertório vale mais que repetir a mesma manobra ([CBSurf 2024](https://antigo.cbsurf.org.br/wp-content/uploads/2024/03/CRITERIO-DE-JULGAMENTO-CBSURF-2024-Ass.-Guga-Arruda-Versao-final.pdf)).

**Exemplos reais**

| Nota | Onda | Fonte |
|---|---|---|
| 10 | Gabriel Medina, backflip, Oi Rio Pro 2016 — 10 dos cinco juízes | [Guinness](https://www.guinnessworldrecords.com/world-records/452739-first-backflip-landed-in-a-surfing-world-championships-event) |
| 10 | Filipe Toledo, final do Oi Rio Pro 2015 — air reverse enorme sem grab | [WSL](https://www.worldsurfleague.com/posts/161024/2015-championship-tour-10-point-rides) |
| 10 | Filipe Toledo, Oi Rio Pro 2018 — aéreo ≈ 1,5–1,8 m acima do lip, ≈ 405° | [Biologic Forensics](https://www.biologicforensics.com/whats-in-a-10-0/) |
| 9,87 ou 10 | John John Florence, alley-oop em Keramas — fontes divergem na nota | [Stab](https://stabmag.com/news/the-highest-alley-oop-ever-landed/); [Laureus](https://www.laureus.com/world-sports-awards/2014/action-sportsperson-of-the-year/john-john-florence) |
| 8,10 e 7,50 | Miguel Pupo, final de Bells 2026 (venceu por 15,60 a 13,90); antes havia usado a prioridade numa combinação de três curvas de nota baixa | [WSL](https://www.worldsurfleague.com/posts/554183/rip-curl-pro-bells-beach-mens-final-full-heat-replay); [The Inertia](https://www.theinertia.com/surf/bryan-pupo-win-rip-curl-pro-bells-beach-2026/) |
| 7,00 | Gabriela Bryan, final feminina de Bells 2026 — combinação de duas curvas | [The Inertia](https://www.theinertia.com/surf/bryan-pupo-win-rip-curl-pro-bells-beach-2026/) |

**Escada sintetizada para o jogo** (síntese minha a partir das faixas oficiais, das descrições de terceiros e das estatísticas acima; não é texto de regra):

| Nota | Perfil típico |
|---|---|
| ≈ 2 | Onda fraca ou surfe mínimo: drop, uma curva incompleta, queda cedo |
| ≈ 4 | Uma ou duas manobras seguras e completas em seção pouco crítica, ou onda boa surfada com pouca potência |
| ≈ 6 | Duas ou três manobras ligadas, execução correta, mas sem potência, dificuldade ou fluidez para subir de faixa |
| ≈ 7 | Combinação sólida de manobras fortes com fluidez clara, sem elemento de alto risco |
| ≈ 8 | Combinação de manobras maiores em seção crítica com velocidade e potência, ou um tubo fundo, ou um aéreo limpo dentro de uma combinação |
| ≈ 9 | O anterior com variedade e um elemento de alto risco completado sem hesitação |
| 10 | Tudo no teto do que a onda permite: tubo longo e fundo com saída limpa, ou aéreo grande e técnico pousado com controle, ou sequência de curvas no limite sem nenhuma perda |

Regras que a evidência sustenta para o sistema de pontuação: (a) manobra sem conclusão controlada não pontua; (b) repetição vale menos que variedade; (c) a mesma manobra vale mais na seção crítica que no ombro; (d) risco alto paga mais e falha em cerca de metade das vezes; (e) surfe de borda completo tem teto mais baixo, mas é confiável (≈ 90%).

### C3. Formato de campeonato

**WSL Championship Tour 2026** ([anúncio WSL](https://www.worldsurfleague.com/posts/546310/world-surf-league-releases-2026-championship-tour-schedule-and-formats); [Surfer](https://www.surfer.com/news/wsl-2026-format-pipe-wildcards-explainer); [Surfer Today](https://www.surfertoday.com/surfing/wsl-announces-major-format-changes-for-2026-championship-tour)):
- Fim das fases sem eliminação: perder a primeira bateria encerra o evento do surfista.
- Todas as baterias são homem a homem (ou mulher a mulher), 30 min.
- Fase 1 com os cabeças de chave mais baixos e os convidados; Fase 2 com os melhores ranqueados e os vencedores da Fase 1; depois quartas, semifinais e final.
- Temporada regular seguida de pós-temporada com campo reduzido (24 homens e 16 mulheres) e encerramento em Pipeline.
- As fontes divergem nos detalhes do chaveamento (quantas baterias na Fase 2, quem entra direto).

Formato anterior (fase classificatória com baterias de três, repescagem, oitavas, quartas, semi e final): [memória — não verificado nesta pesquisa].

**Circuito brasileiro (CBSurf / Surf Brasil)**
- Critérios de julgamento idênticos aos da WSL, com os mesmos cinco itens ([Livro Geral 2025](https://antigo.cbsurf.org.br/wp-content/uploads/2024/12/LIVRO-DE-REGRAS-CBSURF-2025-GERAL.pdf)).
- Contam as duas melhores ondas; a maior e a menor nota de cada onda são cortadas e tira-se a média das restantes ([Livro Geral 2025](https://antigo.cbsurf.org.br/wp-content/uploads/2024/12/LIVRO-DE-REGRAS-CBSURF-2025-GERAL.pdf)).
- Rótulos em português (livro de longboard 2025): 0–1,9 Ruim; 2,0–4,9 Regular; 5,0–6,4 Bom; 6,5–7,9 Muito Bom; 8,0–10,0 Excelente ([Longboard 2025](https://antigo.cbsurf.org.br/wp-content/uploads/2024/12/Livro-de-Regras-CBSURF-LONGBOARD-2025-1.pdf)).
- Dream Tour 2025: 48 homens (antes 64); etapas de sete dias; primeira fase com baterias de quatro — o vencedor avança direto e 2º e 3º vão para a repescagem; depois, homem a homem até a final; os 28 melhores do ranking do ano anterior garantem vaga ([CBSurf](https://www.cbsurf.org.br/noticia/966/comeca-o-maior-circuito-nacional-de-surf-do-mundo-dream-tour-2025-abre-a-temporada-em-porto-de-galinhas); [Livro Dream Tour 2025](https://antigo.cbsurf.org.br/wp-content/uploads/2024/01/LIVRO-DE-REGRAS-CBSURF-2025-CIRCUITO-DREAM-TOUR-2025.pdf)).
- Campeão brasileiro de 2024: Douglas Silva (PE) ([Prefeitura de Ubatuba](https://www.ubatuba.sp.gov.br/destaques/dreamtourentra/)).
- 2026: Dream Tour e Taça Brasil unificados num campeonato brasileiro com no mínimo quatro etapas, 228 atletas (168 homens e 60 mulheres) e premiação anual mínima de R$ 2 milhões; cabeças de chave da primeira etapa vêm dos 14 melhores do Dream Tour 2025 mais 8 da Taça Brasil (7 + 4 no feminino); a entidade passou a se apresentar como Surf Brasil ([Waves](https://www.waves.com.br/noticias/mudancas-em-2026-cbsurf-unifica-dream-tour-e-taca-brasil/); [Waves, calendário](https://www.waves.com.br/noticias/competicao/cbs/surf-brasil-2026-confira-calendario-do-ano-que-vem/); [Surfguru](https://surfguru.com.br/conteudo/surf-brasil-apresenta-o-seu-calendario-de-competicoes-para-2026-2025-12-17-30121.html)).
- Desempate de ranking: número de vitórias em baterias, depois soma das médias da última bateria de cada etapa, depois maior nota ([ranking CBSurf](https://www.cbsurf.org.br/ranking/45/dream-tour?sexo=Feminino)).

**Escala da ISA (jogos mundiais/olímpicos)** — diferente da WSL: 0,1–1,9 Fraco; 2,0–3,9 Regular; 4,0–5,9 Médio; 6,0–7,9 Bom; 8,0–10,0 Excelente ([ISA](https://isasurf.org/downloads/ISA_Rulebook_July_2026.pdf)).

---

## Divergências entre fontes

1. **Velocidade "típica" de surfista em competição.** 33,4 km/h (Farley 2012) × 23,6–24,8 km/h (Farley 2018 e revisão de 2024). Amostras, ondas e aparelhos diferentes. Usar a faixa inteira.
2. **Tabela da Wikipedia com "velocidade de seção" de 10–20 m/s.** 20 m/s são 72 km/h, incompatível com qualquer GPS de campeonato (máx. 45 km/h). Vários itens têm marca de "citação necessária". Não usar esses valores.
3. **Peel angle mínimo.** "< 25° rápido demais" × "30° mínimo geral" × 27° como limite de profissionais (Hutt). Coerentes entre si como faixa 25–30°.
4. **Recordes de velocidade em onda gigante.** 76,2, 81 e 88 km/h atribuídos a pessoas diferentes; nenhum confirmado.
5. **Critério de quebra.** 0,78 é o valor de projeto; 0,55 a 0,88 aparecem na literatura conforme o fundo e a teoria.
6. **Altura de aéreos.** Biomecânico forense mede 5–6 pés acima do lip no aéreo de Toledo; um narrador disse 4–5; outro chutou 15. Um blog afirma que "o maior aéreo já registrado tem 6 pés", enquanto a Stab cita ≈ 7 pés e a Monster Children lista até 12–15.
7. **Nota do alley-oop de John John em Keramas.** 9,87 (Stab) × 10 (Laureus).
8. **540 × 720 de Slater (2014).** A própria entidade usou os dois nomes.
9. **Primeiro backflip.** Flynn Novak (2010) × alegação de Timmy Curran; Medina é o primeiro em competição.
10. **Definições de snap, reentry e off-the-lip.** Glossários em inglês e em português se contradizem; "rasgada" é traduzida como snap por uns e como tail slide por um.
11. **Grabs.** Surfer e Stab discordam sobre o mute; a definição de stalefish na Wikipedia veio ilegível.
12. **Onde pousar um aéreo.** Coaching recomenda espuma ou meio da face; coberturas de profissionais registram pouso no flat.
13. **Linha dentro do tubo.** Uma fonte diz que alto demais perde velocidade; a regra prática oposta (alto = rápido) não foi confirmada.
14. **Pumping.** "Estender na descida, comprimir na subida" (coaching) × "estender no ponto mais baixo" (analogia do balanço). Sem medição.
15. **Origem do empuxo.** Gravidade na ladeira (visão convencional) × sustentação hidrodinâmica no referencial da onda (artigo acadêmico).
16. **Vortex ratio e inclinação do fundo.** Mead & Black dizem que depende só do fundo; laboratório mostra variação com fundo fixo.
17. **Penalidade de interferência sem prioridade e janela final.** Metade da segunda melhor onda (guias) × texto oficial de 2026 não confirmado; janela de 5 min (guias, livro 2025) × 10 min (trecho do livro 2026).
18. **Duração da final.** 30, 35 ou 45 min conforme a fonte.
19. **Formato CT 2026.** Fontes divergem sobre o chaveamento das Fases 1 e 2.
20. **Brasil 2026.** "Campeonato unificado" × "duas divisões (Dream Tour e Taça Brasil)" nos anúncios.
21. **Velocidade de cavada usada em modelagem.** Um artigo modela a cavada a ≈ 7,6 mph (3,4 m/s); as medições dão 6–7 m/s.

---

## Não foi possível verificar

- **Leitura integral de qualquer página.** Restrição de rede. Todos os dados vêm de trechos de busca.
- **Força g medida numa cavada.** Só o máximo de 2,0 g sem manobra identificada; o resto é estimativa.
- **Velocidade mínima de decolagem para aéreo.** Nenhuma fonte; valor derivado.
- **Altura e tempo de voo de um aéreo "comum".** Nenhuma medição; só casos extremos.
- **Texto oficial do livro de regras WSL 2026** sobre penalidades de interferência, início da prioridade e duração exata das baterias: o PDF veio ilegível na busca.
- **Tabela completa de Hutt, Black & Mead (2001).** Só as linhas 1, 2, parte da 5 e 9–10 apareceram; as demais estão de memória.
- **Faixas de peel angle por manobra (Scarfe 2002).** A figura existe, os valores não vieram.
- **Modelo de Dally (1990) de velocidade de prancha** e o valor de 66° como peel angle máximo em água profunda.
- **Coeficientes de arrasto e sustentação de prancha e quilha** em números utilizáveis.
- **Estatística de tempo médio de tubo em campeonato** e recorde oficial de tubo.
- **Percentual de conclusão por variação de aéreo** (Forsyth 2017 tem, o trecho não trouxe).
- **Cobertura onda a onda de notas 4 e 6** com descrição das manobras. A escada da seção C2 é síntese.
- **Trecho da The Inertia sobre a semifinal de Bells 2026** (Yago Dora virando com um aéreo reverse 360 no fim): a nota citada num primeiro resultado não se confirmou no segundo; não usei.
- **Regulamento 2026 do campeonato brasileiro:** duração de bateria, composição do painel, regra de prioridade.
- **Termos brasileiros:** "rabetada" não apareceu como verbete; "arco" para carve, "bola de espuma" para foam ball e "evolution" para funboard não foram confirmados.
- **Lien grab** em fonte de surfe.
- **Primeiro 720 limpo:** nenhuma fonte confirma.
- **Regra de sinal air reverse × alley-oop** (qual continua o giro do top turn): só a oposição entre os dois está em fonte.

---

## Fontes principais por tema

**Ondas e surfabilidade**
- Scarfe et al., The Science of Surfing Waves and Surfing Breaks — https://escholarship.org/uc/item/6h72j1fz
- Hutt, Black & Mead (2001), Classification of Surf Breaks in Relation to Surfing Skill — https://www.researchgate.net/publication/277019083_Classification_of_Surf_Breaks_in_Relation_to_Surfing_Skill_In_K_Black_ed_Natural_and_Artificial_Reefs_for_Surfing_and_Coastal_Protection
- Lewis (2015), Quantification of Surfing Amenity — https://www.coastalconference.com/2015/papers2015/James%20Lewis.pdf
- Okun, Why is peel angle important for surfing? — https://www.scienceofsurfing.com/p/peel-angle
- Bosboom & Stive, Wave breaking — https://geo.libretexts.org/Bookshelves/Oceanography/Coastal_Dynamics_(Bosboom_and_Stive)/05%3A_Coastal_hydrodynamics/5.02%3A_Wave_transformation/5.2.5%3A_Wave_breaking
- Iribarren number — https://en.wikipedia.org/wiki/Iribarren_number
- Wave Vortex Parameters as an Indicator of Breaking Intensity — https://www.researchgate.net/publication/273354185_Wave_Vortex_Parameters_as_an_Indicator_of_Breaking_Intensity

**Velocidade e carga do surfista**
- Farley et al. (2012), Physiological Demands of Competitive Surfing — https://journals.lww.com/nsca-jscr/fulltext/2012/07000/physiological_demands_of_competitive_surfing.20.aspx
- Farley et al. (2018), Workloads of Competitive Surfing — https://pubmed.ncbi.nlm.nih.gov/29912078/
- Revisão GNSS (2024) — https://pmc.ncbi.nlm.nih.gov/articles/PMC11174645/
- Surfer Today, How fast do surfers ride a wave? — https://www.surfertoday.com/surfing/how-fast-do-surfers-ride-a-wave
- Scientific Reports (2024), surfing performance and fin design — https://www.nature.com/articles/s41598-024-58387-y
- PLOS ONE (2020), humpback whale-inspired fins — https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0232035
- MDPI Proceedings (2020) — https://doi.org/10.3390/proceedings2020049158
- MRS Advances (2024), fin flex — https://link.springer.com/article/10.1557/s43580-024-00795-3

**Geração de velocidade e técnica**
- Surf Simply, The Triangle of Speed — https://surfsimply.com/magazine/the-triangle-of-speed-gravity-on-rail-surfing--whitewater
- Surf Simply, How a Surfboard Works — https://surfsimply.com/magazine/how-a-surfboard-works
- Exploratorium, Science of Surfing — https://annex.exploratorium.edu/the-world/surfing/physics/surfsci2.html
- Hydrodynamic lift in surfing (AJP) — https://konfluence.org/media/fun/AJP_Surf.pdf
- Rapture, Bottom Turn — https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/bottom-turn
- Stab, How to bottom turn, with Dane Reynolds — https://stabmag.com/news/how-to-bottom-turn-with-dane-reynolds/

**Aéreos**
- Biologic Forensics, What's in a 10.0? — https://www.biologicforensics.com/whats-in-a-10-0/
- Forsyth et al. (2017) — https://pubmed.ncbi.nlm.nih.gov/28253028/
- Forsyth et al. (2018) — https://onlinelibrary.wiley.com/doi/10.1111/sms.13055
- Lundgren et al. (2014) — https://doi.org/10.1260/1747-9541.9.4.663
- SciELO (2020), Aerials and their influence on WSL performance — https://www.scielo.br/j/rbcdh/a/sFKYxyVWJrGPRHF4vyLVkww/?lang=en
- Biomechanical Perspectives on Surfing Performance (2025) — https://www.mdpi.com/2673-7078/6/2/36
- The Inertia, Surfing's Air-rors — https://www.theinertia.com/surf/lets-air-it-out-surfings-air-rors/
- Stab, A list of airs you'll probably see at Stab High — https://stabmag.com/style/a-list-of-airs-youll-probably-see-at-stab-high/

**Tubos**
- Surfer, How To Get Barreled — https://www.surfer.com/how-to/get-barreled
- Rapture, Barrel Surfing — https://www.rapturecamps.com/learn-to-surf/surf-maneuvers/barrel-riding
- EOS, spit — https://www.eos.surf/encyclopedia/spit-spitter
- WSL, 120 seconds that changed Koa Smith's life — https://www.worldsurfleague.com/posts/338722/120-seconds-that-changed-koa-smith-s-life

**Termos brasileiros**
- Surfguru, guia de manobras de pranchinha — https://surfguru.com.br/conteudo/o-guia-mais-completo-de-manobras-de-surf-de-pranchinha-2022-05-03-27754.html
- Palavras do Surf, manobras — https://palavrasdosurf.wordpress.com/2016/09/16/manobras-de-surf-o-guia-absolutamente-completo/
- Blog BB, manobras do surfe — https://blog.bb.com.br/aprenda-manobras-do-surfe-e-curta-a-wsl-no-brasil/
- Comsurf, glossário — https://comsurf.com.br/glossario-do-surf
- Esportelândia, gírias — https://www.esportelandia.com.br/surf/girias-do-surf/

**Julgamento e formato**
- WSL Rules and Regulations — https://www.worldsurfleague.com/pages/rules-and-regulations
- WSL Rule Book 2026 — https://www.worldsurfleague.com/asset/43912/2026+WSL+Rule+Book+1102026.pdf
- WSL, Judging Criteria: Gold Coast — https://www.worldsurfleague.com/posts/542422/judging-criteria-bonsoy-gold-coast-pro-presented-by-gwm
- WSL, Judging Criteria: El Salvador — https://www.worldsurfleague.com/posts/540759/judging-criteria-surf-city-el-salvador-pro
- WSL, formatos 2026 — https://www.worldsurfleague.com/posts/546310/world-surf-league-releases-2026-championship-tour-schedule-and-formats
- ISA Rule Book (julho de 2026) — https://isasurf.org/downloads/ISA_Rulebook_July_2026.pdf
- CBSurf, Livro de Regras Geral 2025 — https://antigo.cbsurf.org.br/wp-content/uploads/2024/12/LIVRO-DE-REGRAS-CBSURF-2025-GERAL.pdf
- CBSurf, Critério de Julgamento 2024 — https://antigo.cbsurf.org.br/wp-content/uploads/2024/03/CRITERIO-DE-JULGAMENTO-CBSURF-2024-Ass.-Guga-Arruda-Versao-final.pdf
- CBSurf, Livro de Regras Dream Tour 2025 — https://antigo.cbsurf.org.br/wp-content/uploads/2024/01/LIVRO-DE-REGRAS-CBSURF-2025-CIRCUITO-DREAM-TOUR-2025.pdf
- Waves, unificação 2026 — https://www.waves.com.br/noticias/mudancas-em-2026-cbsurf-unifica-dream-tour-e-taca-brasil/
