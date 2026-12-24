// MARÉ ALTA — constantes da física do surfista.
// Tudo o que se afina com gente jogando mora aqui. Unidades: m, s, rad.
// `K` é um objeto mutável de propósito: bancadas e varreduras de afinação podem trocar valores
// antes de criar um Ride. O jogo em produção não mexe nele em tempo de execução.

export const DT = 1 / 120;

export const K = {
  // ── arrasto (sobre a velocidade relativa à água, R = V − W) ──
  DRAG_LIN: 0.05,        // k1 (1/s)
  DRAG_QUAD: 0.024,      // k2 (1/m)
  DRAG_H_EXP: 2.5,       // o arrasto cai com a onda, k2 ∝ (H/2)^(−exp/2): a velocidade de trim acompanha √H (medido: de 6,2 m/s a 1,5 m até 11,7 m/s a 3,6 m)
  DRAG_IND: 0.030,       // arrasto induzido: k · L² / (|R| + 3)
  PEEL_REF: 1.24,        // peel (em múltiplos da celeridade) a partir do qual a onda empresta velocidade ao surfista
  PEEL_EXP: 0.6,         // quanto do peel extra vira velocidade de trim: v ∝ (peel/c / PEEL_REF)^exp
  V_SOFT: 14.5,          // acima disto entra um arrasto de segurança (teto são)
  V_SOFT_K: 0.9,

  // ── borda e quilhas ──
  A_GRIP: 18.0,          // aceleração lateral máxima (≈ 2 g)
  R_FULL: 5.5,           // |R| a partir do qual a borda entrega o máximo (abaixo, proporcional)
  R_MIN: 1.2,            // piso de |R| para o cálculo da taxa de giro
  KP: 7.0,               // ganho do controlador de direção (1/s)
  RAIL_TAU: 0.07,        // tempo de resposta da borda (s)
  PRESS_MIN: 0.30,       // fração da aderência com pressão mínima
  PRESS_EXP: 1.35,       // curva pressão → aderência
  NEUTRAL_PRESS: 0.55,   // aderência disponível com o dedo solto (manter a linha)
  T_MIN: 3.0,            // velocidade mínima presumida ao mirar (m/s): devagar, a prancha angula e sobe
  HOLD_GAIN: 2.4,        // ganho de manter a altura com o dedo solto
  ATTACK_MAX: 0.20,      // ângulo de ataque visual máximo (rad)

  // ── snap / rabeta solta ──
  SNAP_ANGLE: 1.15,      // inversão pedida (rad) que solta a rabeta em pressão cheia
  SNAP_FLICK_COS: 0.45,  // gesto brusco: cosseno máximo entre a direção do dedo agora e ~90 ms atrás
  SNAP_PRESS: 0.85,
  SNAP_U: 0.5,           // só na metade de cima da face
  SNAP_BOOST: 0.55,      // aderência extra (pivô) durante o snap
  SNAP_DRAG: 0.85,       // arrasto extra (1/s) com a rabeta solta
  SNAP_SLIP: 0.6,        // ângulo de derrapagem visual (rad)
  SNAP_MAX_T: 0.6,       // duração máxima de um snap (s)
  SLIDE_BAL_T: 0.42,     // depois disto o slide começa a cobrar equilíbrio
  SLIDE_BAL: 1.6,        // (1/s)

  // ── stall / agachar ──
  STALL_DRAG: 0.95,      // arrasto extra (1/s) agachado e travando
  CROUCH_TAU: 0.10,
  BODY_STAND: 1.7,      // altura do corpo em pé (m)
  BODY_CROUCH: 0.9,     // agachado
  BODY_LEAN: 0.25,      // quanto o corpo acompanha a inclinação da face (0 = vertical, 1 = normal à face)

  // ── bomba explícita (extensão das pernas na transição da base) ──
  PUMP_GAIN: 1.6,       // m/s por bombada perfeita
  PUMP_MIN_DROP: 0.16,   // descida mínima (em u) para contar
  PUMP_T: 0.16,          // duração do impulso da bombada (s)
  PUMP_VMAX: 12.5,       // acima disto a bombada não rende mais

  // ── lábio ──
  U_TOP: 0.988,          // teto de u para quem não decola
  LIP_ROOF_ARC: 0.52,    // lipArc (rad) a partir do qual há teto: não dá para decolar
  LIP_DRAG: 1.6,         // (1/s) raspando a crista sem decolar
  LIP_KEEP: 0.45,        // fração da energia vertical devolvida no redirecionamento (assist soma)
  LIPHIT_BETA: 0.96,     // 55°: acima disto, contato com lábio lançado é batida
  LIPHIT_GAIN: 1.5,      // m/s devolvidos numa batida perfeita
  LIPHIT_BAL: 0.42,      // equilíbrio cobrado numa batida atrasada
  KICK_SPEED: 3.6,
  LIP_BANK_ON: 9.0,      // desaceleração vertical necessária (m/s²) a partir da qual a crista passa a virar a prancha
  LIP_BANK_MAX: 70,      // teto da aceleração do banco (m/s²)
  LIP_REBOUND: 0.38,     // fração da velocidade vertical de chegada devolvida para baixo depois de bater na crista
  LIP_BANK_LOSS: 0.24,   // fração de velocidade perdida por radiano virado pela crista (assist reduz à metade)
  ASSIST_LINE: 0.75,     // viés descendo a linha somado ao pedido vertical (× assist)
  ASSIST_SPIN_DEAD: 0.35,// zona morta extra do giro no ar (× assist): iniciante não gira sem querer
  REDIRECT_T: 0.38,      // duração mínima do redirecionamento assistido no topo (s)
  KICK_TIME: 0.6,        // segurar a subida no lábio, devagar, por este tempo = sair por trás
  LIP_BRAKE_T: 0.10,     // a velocidade perdida no pivô do lábio sai ao longo deste tempo (s)

  // ── floater ──
  FLOAT_BETA: 0.61,      // 35°
  FLOAT_PHI_MIN: 0.08,
  FLOAT_PHI_MAX: 1.3,
  FLOAT_VMIN: 3.2,
  FLOAT_FRIC: 0.18,      // (1/s) pouco atrito
  FLOAT_MAX_T: 2.4,
  FLOAT_DROP_FWD: 2.1,   // m/s para a frente ao descer
  FLOAT_BAL: 0.10,

  // ── aéreo ──
  G_AIR: 0.90,           // fração de g no ar
  AIR_BETA_MIN: 0.44,    // 25°
  AIR_VUP_MIN: 2.3,      // velocidade vertical mínima para decolar (m/s)
  AIR_VUP_CAP: 5.0,      // saturação suave da velocidade vertical (× √(H/2))
  RAMP_BOOST: 0.22,      // ganho do lábio crítico
  RAMP_POP: 0.7,         // m/s do lábio crítico
  JUMP_POP: 1.1,         // m/s do salto carregado (agachar e soltar)
  JUMP_CHARGE_T: 0.45,
  AIR_LAND_U: 0.55,      // altura da face que o lábio "mira" ao projetar
  AIR_DRIFT: 3.0,        // m/s² de deriva controlável
  AIR_DRIFT_MAX: 2.2,    // m/s de deriva acumulada
  SPIN_MAX: 7.4,         // rad/s
  SPIN_ACC: 19.0,        // rad/s²
  SPIN_DAMP: 4.5,        // 1/s com o dedo solto
  SPIN_INHERIT: 0.6,     // fração do giro da curva de entrada
  SPIN_LATCH: 0.35,      // quanto o comando precisa andar de lado, desde a decolagem, para valer como giro
  FLIP_Y: -0.7,          // gesto do backflip: steerY ≤ isto…
  FLIP_X: 0.5,           // …com |steerX| < isto (senão é giro)
  FLIP_ARM: 0.10,        // s depois da decolagem em que o gesto ainda não vale: o flip nasce no ar
  FLIP_REARM: -0.3,      // comando que já estava abaixo disto até FLIP_ARM fica travado até voltar acima
  FLIP_HOLD: 0.05,       // s com o gesto mantido para comprometer
  AIR_SAFE_A: 0.65, AIR_SAFE_U0: 0.30, AIR_SAFE_U1: 0.60,   // com assistência, a deriva para a base some quando o chão embaixo já é a parte baixa da face
  FLIP_CHARGE: 0.3,      // o flip exige o segundo dedo: ação segurada no gesto, ou salto carregado pelo menos até aqui
  LAND_SPARE_Q0: 0.9, LAND_SPARE_Q1: 0.45, // pouso com esta qualidade ou mais não derruba quem vinha sem equilíbrio (sem assistência … Iniciante)
  LAND_SPARE_BAL: 0.1,   // …e sobra este tanto de equilíbrio
  FLIP_WINDOW: 0.45,     // janela de comando: os primeiros 0,45 s do voo…
  FLIP_WINDOW_FRAC: 0.40,// …ou esta fração do voo previsto, o que for maior
  FLIP_T_MIN: 0.65,      // volta mais rápida (corpo grupado), s
  FLIP_T_MAX: 1.05,      // volta mais lenta (aberta), s
  FLIP_GRAB_MUL: 0.92,   // com a ação segurada na hora do gesto (grab) a volta mais rápida encurta para 0,60 s
  FLIP_MARGIN: 0.05,     // a volta termina este tempo antes do pouso previsto
  FLIP_RISK: 0.35,       // quanto a janela de pouso estreita na volta mais rápida
  FLIP_LAND_BAL: 0.92,   // equilíbrio cobrado no pouso da volta mais rápida (30% disto na mais lenta)
  FLIP_ASSIST: 0.35,     // fração desse custo que a assistência cheia absorve (o flip é manobra avançada: pouca ajuda)
  GRAB_T: 0.2,

  // ── pouso ──
  LAND_CLEAN: 25 * Math.PI / 180,
  LAND_SLOPPY: 60 * Math.PI / 180,
  LAND_REV: 50 * Math.PI / 180,     // tolerância do pouso de costas (air reverse)
  FLIP_CLEAN: 35 * Math.PI / 180,
  FLIP_SLOPPY: 72 * Math.PI / 180,
  LAND_VN_SOFT: 6.0,     // impacto normal sem custo (m/s)
  LAND_VN_HARD: 11.5,    // impacto que derruba no flat
  LAND_BAL: 0.8,         // equilíbrio cobrado por um pouso de qualidade 0
  LAND_BONUS: 0.6,       // m/s devolvidos num pouso limpo
  REVERT_T: 0.32,

  // ── tubo ──
  TUBE_HEAD_BAL: 3.2,    // (1/s) cabeça no teto
  TUBE_HEAD_CLEAR: 0.25, // folga (m) abaixo da qual a cabeça já raspa o teto
  TUBE_DUCK: 0.7,        // quanto o surfista se abaixa sozinho sob o teto sem assistência (1 = agacha tudo)
  FOAMBALL_PHI: 0.78,
  FOAMBALL_EAT: 1.16,
  FOAMBALL_PUSH: 3.5,    // empurrão para a frente (m/s²) no fundo do tubo
  FOAMBALL_BAL: 1.7,
  TUBE_CLOSE: 0.50,      // quanto a bola de espuma avança (em phi) sobre quem demora lá dentro
  TUBE_JITTER: 1.2,      // acima disto (≈ 1,7 vaivém cheio por segundo) o tubo não conta como guiado
  TUBE_DEEP_PHI: 0.6,    // o relógio da bola só anda com o surfista mais fundo do que isto
  ASSIST_PITCH: 0.75,     // quanto a assistência alivia o lábio que despenca na cabeça
  TUBE_CLOSE_T0: 2.0,    // começa a avançar depois deste tempo de tubo (s)
  TUBE_CLOSE_T1: 4.5,    // e termina de avançar aqui
  PITCH_U: 0.84,         // acima disto, lábio lançando leva junto
  PITCH_BAL: 1.25,

  // ── espuma ──
  FOAM_DRAG: 1.1,        // multiplicador extra do arrasto
  FOAM_LIN: 0.55,        // (1/s)
  FOAM_GRIP: 0.55,       // aderência relativa
  FOAM_PUSH: 3.6,        // m/s² de empurrão turbulento (× √(H/2))
  FOAM_BAL: 0.42,        // (1/s) × turbulência × carga de borda
  FOAM_END_T: 3.2,       // reto na espuma por este tempo = fim

  // ── equilíbrio ──
  BAL_RECOVER: 0.42,     // (1/s)
  G_BUCKLE: 4.0,         // carga normal (g) acima da qual as pernas cedem
  G_BUCKLE_BAL: 1.4,

  // ── decolagem ──
  SPAWN_T: 1.1,          // instante da onda em que a remada termina (s)
  SPAWN_AHEAD: 5.0,      // m à frente do curl
  SPAWN_U: 0.75,
  SPAWN_SPEED: 4.6,
  SPAWN_ANGLE: 0.62,     // rad a partir de "reto para baixo", em direção a +s
  SPAWN_HOLD_U: 0.55,

  // ── fim ──
  WIPE_TIME: 1.3,
  BEHIND_DIST: 26,
  CLOSED_GRACE: 7,
  ASSIST_EXIT: 0.5,      // a partir desta assistência a onda que acaba (fechou, espuma, engolido sem ter entubado) termina em pé
  CAUGHT_DIST: 7,        // pego pela espuma a mais disto atrás do curl (m)…
  CAUGHT_T: 0.8,         // …por este tempo (s), a onda acabou para ele
  EXIT_T: 1.1,           // com assistência ≥ ASSIST_EXIT: tempo endireitando na espuma antes de encerrar (s)
  RIDE_MAX: 30,          // teto de duração de uma onda (s): termina em pé, com end.reason 'time'
  // perdão proporcional à assistência (peso = smooth(ELASTIC_A0, 1, assist): 1 no Iniciante, 0,5 no Intermediário, 0 abaixo de 0,3)
  ELASTIC_A0: 0.3,
  ELASTIC: 0.7,          // a onda espera: fração da velocidade do peel que some com o surfista bem atrás do bolso
  ELASTIC_D: 8,          // "bem atrás" = este tanto atrás do curl (m); a 1 m à frente do curl a onda já não espera
  REBOUND_D0: 1, REBOUND_D1: 5,   // a espuma rebate quem aponta para trás entre 1 m e 5 m atrás do curl
  PUSH_T0: 2.0, PUSH_T1: 3.0,     // janela para voltar à face depois de alcançado (s): mínimo e Iniciante
  PUSH_MAX: 3,           // empurrões por onda no Iniciante (× peso da assistência: 2 no Intermediário)
  PUSH_BAL: 0.5,         // equilíbrio mínimo devolvido pelo empurrão
  PUSH_BACK: 2.5,        // "voltou à face" = menos que isto atrás do curl, fora da espuma
  PUSH_ACC: 9, PUSH_V: 3,         // empurrão da espuma na janela: aceleração (m/s²) até a velocidade do peel + PUSH_V
  BOTTOM_U0: 0.05, BOTTOM_U: 0.32,// a cavada fecha sozinha entre estas alturas da face
  BOTTOM_A: 0.65,        // …bem no pé, cheia a partir desta assistência (proporcional abaixo)
  BOTTOM_FOOT: 0.08,     // "bem no pé" = abaixo desta altura
  BOTTOM_UP: 0.12,       // no pé da onda o comando para a base vira este tanto para cima
  // ── intenção (rodada 4): comando aleatório não é pilotar ──
  // decolar com um dedo só, com assistência: diagonal sustentada + velocidade (o segundo dedo decola sempre)
  AIR_GATE_A: 0.25,      // a partir desta assistência vale a exigência (sem assistência nada muda)
  AIR_GATE_T: 0.35,      // s com o dedo apontado para a crista antes do lábio
  AIR_GATE_JIT: 1.6,     // dedo tremendo não decola
  AIR_DIAG0: 0.3, AIR_DIAG1: 0.5,     // parte do dedo para a frente (0 = reto para a crista): abaixo de DIAG0 não decola; daí até DIAG1 a velocidade exigida cai de V1 a V0
  AIR_GATE_V0: 8.0, AIR_GATE_V1: 10.6, // velocidade no lábio exigida (m/s numa onda de 2 m; × √(H/2) × ganho da onda rápida)
  HIT_Y: 0.5, HIT_T: 0.25,            // quem segura o dedo para a crista (acima de HIT_Y por HIT_T) vai até o lábio e bate
  HIT_U: 0.94, HIT_BETA: 0.87,        // …e, na subida em pé (≥ 50°), a crista só começa a virar a prancha daqui para cima (subida reta, virada no lábio)
  // de quem é a curva: do dedo, ou do lábio / da assistência
  OWN_ALIGN: 0.44,       // rad: a prancha já aponta para onde o dedo aponta (25°)
  OWN_FLIP: 2.62,        // rad: o dedo pede o contrário de onde a prancha vai (150°): qualquer sentido de giro é dele
  TURN_MIN_EASY: 12, TURN_EASY_U: 0.85, TURN_EASY_OUT: -0.5,   // com assistência, a virada no terço de cima que sai descendo vira evento a partir de 50° − isto (38° no Iniciante)
  OWN_HOLD: 0.9,         // s: o giro que espera o comando do jogador não fecha antes disto (nem de 1,7 × a graça)
  OWN_GRACE0: 0.15, OWN_GRACE1: 0.5,  // s de reação perdoados (sem assistência … Iniciante): o comando que chega até aqui depois do lábio ainda é dono da curva.
                                      // Com 0,28 só o robô de 0,2 s de reação era dono das próprias batidas: 160 ms a mais de atraso e a curva ficava sem dono
  // quanto a assistência anda guiando no lugar do jogador (média móvel)
  CTL_TAU: 4.0,          // s de memória
  CTL_COS0: 0.82, CTL_COS1: 0.17,     // cosseno do ângulo dedo × assistência: até 35° não conta, de 80° em diante conta cheio
  CTL_GRACE: 0.3,                     // s: a assistência corrigindo por menos que isto é atraso de reação, não conta
  CTL_LAG: 0.75, CTL_LAG_T: 1.2,      // a onda esperando por quem ficou para trás do bolso (`need` do elástico acima de CTL_LAG por mais de CTL_LAG_T s) conta como assistência guiando
  CTL_PUSH: 1,                        // enquanto a espuma empurra, a assistência conta como guiando (1 = cheio). Medido: com 0,5 ou 0 o variado ganha 3 pontos por onda e o dedo lento / dois dedos sobem 10–100 %
  CTL_OVR0: 0.06, CTL_OVR1: 0.22,     // fração do tempo com a assistência guiando: abaixo de OVR0 o jogador é dono de tudo; acima de OVR1, de nada
  FLOAT_UP_Y: 0.12, FLOAT_UP_T: 0.25, // floater com assistência: o dedo apontava para a crista (pelo menos FLOAT_UP_Y) havia este tempo
  FLOAT_BETA_ASSIST: 0.26,            // …e a diagonal pode ser mais em pé: FLOAT_BETA + isto × assistência (50° no Iniciante)
  CTL_FID_T: 0.25, CTL_FID_D: 0.6,    // dedo inquieto: o comando mudou mais que CTL_FID_D (em unidades do stick) em CTL_FID_T s
  CTL_FID_TAU: 1.5,                   // s de memória
  CTL_FID0: 0.40, CTL_FID1: 0.60,     // fração do tempo com o dedo inquieto: abaixo de FID0 é pilotar; acima de FID1 nada é do jogador
  WARN_T: 2.5,           // antecedência do aviso de seção fechando (s)
  WARN_DIST: 70,         // só avisa se a seção estiver a menos disto (m)
};

/** Pico de desenvolvimento: 2 m, parede franca. Usado por bots, testes e bancadas. */
export const DEV_PEAK = {
  height: 2.0, hollow: 0.34, peel: 6.2, length: 230, steepTime: 2.2, shoulderAngle: 34, power: 1,
  heightVar: 0, ending: 'ombro', otherSide: 'quebrada',
  mix: { parede: 4, corrida: 2, tubo: 2, cheia: 1.5, fechada: 1 },
};

/** Variações usadas nos testes. */
export const PEAKS = {
  dev: DEV_PEAK,
  parede: { ...DEV_PEAK, mix: { parede: 1 } },
  cheia: { ...DEV_PEAK, hollow: 0.12, peel: 5.2, mix: { parede: 3, cheia: 3 } },
  cavada: { ...DEV_PEAK, hollow: 0.9, peel: 6.4, mix: { tubo: 1 } },
  fechadeira: { ...DEV_PEAK, mix: { parede: 3, fechada: 3 }, ending: 'fecha' },
};
