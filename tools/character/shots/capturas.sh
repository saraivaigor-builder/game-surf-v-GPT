#!/bin/sh
# Gera docs/capturas/surfer-*.png a partir da bancada (servidor em http://localhost:5183).
# Uso: sh tools/character/shots/capturas.sh   (na raiz do projeto, com o servidor de pé)
D=docs/capturas
G="node tools/character/shots/grid.cjs"
L="look=bateria"
# poses-chave de perto (800×800)
$G $D 800 800 \
 "surfer-perto-base|sit=parado&cam=tv&t=1&cx=0.6" \
 "surfer-perto-trim|sit=trim&cam=tv&t=1.3&$L" \
 "surfer-perto-cavada|sit=cavada&cam=tv&t=1.05&cx=-3&$L" \
 "surfer-perto-batida|sit=batida&cam=tv&t=1.15&cx=3&$L" \
 "surfer-perto-cutback|sit=cutback&cam=tv&t=1.2&cx=3" \
 "surfer-perto-rabeta|sit=rabeta&cam=tv&t=1.0&cx=3" \
 "surfer-perto-layback|sit=layback&cam=tv&t=1.1&cx=3" \
 "surfer-perto-tubo|sit=tubo&cam=perto&t=1&body=f" \
 "surfer-perto-tubo-backside|sit=tubo&cam=tv&t=1&stance=goofy&cx=0.6" \
 "surfer-perto-travada|sit=travada&cam=tv&t=1" \
 "surfer-perto-floater|sit=floater&cam=tv&t=1&body=f&$L&lycra=%231e88e5" \
 "surfer-perto-aereo-grab|sit=aereo&cam=perto&t=1.25&$L" \
 "surfer-perto-aereo-360|sit=aereo360&cam=tv&t=1.2&body=f" \
 "surfer-perto-flip|sit=flip&cam=tv&t=1.25" \
 "surfer-perto-pouso|sit=aereo&cam=tv&t=1.93&$L" \
 "surfer-perto-desequilibrio|sit=desequilibrio&cam=tv&t=1.1&cx=0.6" \
 "surfer-perto-queda-ar|sit=queda&cam=tv&t=1.3" \
 "surfer-perto-queda-espuma|sit=queda-espuma&cam=tv&t=1.3&body=f" \
 "surfer-perto-queda-agua|sit=queda&cam=tv&t=3.4" \
 "surfer-perto-remada|sit=remada&cam=tv&t=1.0&body=f&$L&lycra=%23ffd23f" \
 "surfer-perto-popup|sit=remada&cam=tv&t=1.8" \
 "surfer-perto-comemoracao|sit=saida&cam=tv&t=2.0&$L" \
 "surfer-perto-goofy|sit=parado&cam=tv&t=1&stance=goofy&body=f&hairStyle=tranca" \
 "surfer-perto-esquerda-backside|sit=cavada&cam=tv&t=1.0&side=esq"
# as mesmas situações à distância de jogo (surfista ≈ 12% da altura da tela)
$G $D 960 540 \
 "surfer-longe-base|sit=parado&cam=jogo&t=1&$L" \
 "surfer-longe-trim|sit=trim&cam=jogo&t=1.3&$L" \
 "surfer-longe-cavada|sit=cavada&cam=jogo&t=1.05&$L" \
 "surfer-longe-batida|sit=batida&cam=jogo&t=1.15&$L" \
 "surfer-longe-cutback|sit=cutback&cam=jogo&t=1.2&$L" \
 "surfer-longe-tubo|sit=tubo&cam=jogo&t=1&body=f&$L&lycra=%231e88e5" \
 "surfer-longe-floater|sit=floater&cam=jogo&t=1&$L" \
 "surfer-longe-aereo-grab|sit=aereo&cam=jogo&t=1.25&$L" \
 "surfer-longe-aereo-360|sit=aereo360&cam=jogo&t=1.2&body=f&$L&lycra=%231e88e5" \
 "surfer-longe-flip|sit=flip&cam=jogo&t=1.25&$L" \
 "surfer-longe-pouso|sit=aereo&cam=jogo&t=1.93&$L" \
 "surfer-longe-desequilibrio|sit=desequilibrio&cam=jogo&t=1.1&$L" \
 "surfer-longe-queda|sit=queda&cam=jogo&t=1.3&$L" \
 "surfer-longe-queda-agua|sit=queda&cam=jogo&t=3.4&$L" \
 "surfer-longe-remada|sit=remada&cam=jogo&t=1.0&$L" \
 "surfer-longe-popup|sit=remada&cam=jogo&t=1.8&$L" \
 "surfer-longe-comemoracao|sit=saida&cam=jogo&t=2.0&$L" \
 "surfer-longe-sim-fisica|sit=sim&cam=jogo&t=3.6&body=f&$L"
# corpos, roupas, cabelos e retratos
$G $D 700 900 \
 "surfer-corpo-m|sit=bind&cam=corpo&body=m&water=0" \
 "surfer-corpo-f|sit=bind&cam=corpo&body=f&water=0" \
 "surfer-corpo-m-lycra-costas|sit=bind&cam=corpo&body=m&water=0&$L&yaw=180&hairStyle=tranca" \
 "surfer-corpo-f-shortjohn|sit=bind&cam=corpo&body=f&water=0&look=neoprene&hairStyle=rabo" \
 "surfer-corpo-f-biquini-costas|sit=bind&cam=corpo&body=f&water=0&bottomStyle=bikini&hairStyle=cacheado&yaw=150" \
 "surfer-retrato-m|sit=parado&cam=retrato&body=m&t=1&$L" \
 "surfer-retrato-f|sit=parado&cam=retrato&body=f&t=1&$L&lycra=%23ffd23f&hairStyle=rabo" \
 "surfer-retrato-f-cacheado|sit=parado&cam=retrato&body=f&t=1&hairStyle=cacheado&skin=%23c68a5e" \
 "surfer-retrato-m-raspado|sit=parado&cam=retrato&body=m&t=1&hairStyle=raspado&skin=%236b4630"
# pranchas
$G $D 800 800 \
 "surfer-prancha-shortboard|sit=parado&cam=prancha&t=1&board=shortboard" \
 "surfer-prancha-fish|sit=parado&cam=prancha&t=1&board=fish&deck=%23f2e8c9&rail=%232a6f97&accent=%23f4a300" \
 "surfer-prancha-gun|sit=parado&cam=prancha&t=1&board=gun&deck=%23ffffff&rail=%23d7263d&accent=%23111111" \
 "surfer-prancha-funboard|sit=parado&cam=prancha&t=1&board=funboard&deck=%23bfe3d0&rail=%23bfe3d0&accent=%231b4965&body=f" \
 "surfer-prancha-longboard|sit=parado&cam=prancha&t=1&board=longboard&deck=%23f6efe0&rail=%23f6efe0&accent=%238d5524" \
 "surfer-prancha-fundo-quilhas|sit=flip&cam=tv&t=1.42&cx=0.3" \
 "surfer-sim-fisica-drop|sit=sim&cam=tv&t=0.25" \
 "surfer-sim-fisica-face|sit=sim&cam=tv&t=7.5&intent=aereo&$L" \
 "surfer-sim-fisica-floater|sit=sim&cam=tv&t=6.0&intent=aereo&body=f"
