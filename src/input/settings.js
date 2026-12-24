// Ajustes dos controles: valores padrão e saneamento. Tudo aqui é serializável (vai para o
// armazenamento local pela UI) e pode mudar no meio da partida com input.updateSettings().

export const SCHEMES = ['direcao', 'borda', 'umtoque'];
export const ROLE_MODES = ['livre', 'lados'];

export const DEFAULT_SETTINGS = Object.freeze({
  scheme: 'direcao',

  // Sensibilidade (vale para os esquemas de arrasto e para o analógico do gamepad)
  sensitivity: 1,      // 0,4–2,5. Divide o raio: 2 = metade do curso do polegar para o mesmo comando
  radius: 0,           // px CSS até o comando máximo; 0 = automático pelo tamanho da tela
  deadZone: 0.1,       // fração do raio, radial
  curve: 1.35,         // expoente da resposta: 1 = linear, maior = mais fino perto do centro
  follow: 1.15,        // o centro flutuante acompanha o dedo além de raio × follow

  // Papéis dos dedos
  roles: 'livre',      // 'livre': 1º dedo dirige, 2º é ação, em qualquer lugar
                       // 'lados': metade da tela para cada papel (pegada de dois polegares)
  leftHanded: false,   // em 'lados': direção na metade esquerda (padrão: direita)

  invertY: false,      // arrastar para baixo = subir a face. Só na água e só no Direção, no Borda e no gamepad:
                       // no ar o comando de flip é sempre para baixo, e o Um toque não tem arrasto vertical
  screenAxes: true,    // Direção: o arrasto segue os eixos da face como a câmera os mostra (precisa de getAxes);
                       // false = sempre a câmera lateral (horizontal = linha, vertical = face)
  axesTau: 0.5,        // s: com o dedo na tela, os eixos acompanham a câmera com esta constante de tempo
                       // (0 = colados na câmera; 60 = na prática, congelados no início do toque)
  airRecenter: true,   // ao decolar e ao pousar o gesto recomeça do zero (evita flip/giro herdado)
  airPullGrace: 0.12,  // s de voo em que o puxão para baixo NASCIDO NO AR fica segurado antes de ir para a física
                       // (ela recusa, pelo voo inteiro, o comando para baixo que aparece nos primeiros 0,10 s:
                       // é a trava contra o resto do gesto da água). 0 desliga. Ver index.js, _takeoff.
  feedback: true,      // anel e ponto discretos sob o dedo

  // Borda (relativo à prancha)
  bordaLead: 90,       // graus à frente do bico para onde o comando aponta
  bordaInvert: false,  // arrastar para a direita gira no sentido anti-horário

  // Um toque
  toqueUp: 58,         // graus acima da linha enquanto segura
  toqueDown: 48,       // graus abaixo da linha ao soltar
  toqueLow: 0.2,       // u abaixo do qual a descida automática vira linha reta (não afunda no flat)
  toqueBand: 0.25,     // faixa de u em que a descida vai amaciando
  toqueRest: 0.44,     // u da linha de descanso: sem toque, sobe até aqui e fica neutro (≤ toqueLow desliga)
  toqueRestAfter: 1.6, // s sem toque até começar a voltar para a linha de descanso
  toqueStart: 0.6,     // intensidade no instante do toque (resposta no mesmo quadro)
  toqueRamp: 0.18,     // s até a intensidade máxima: toque curto = curva leve, segurar = curva forte
  toqueDouble: 0.3,    // s entre os dois toques do "toque duplo e segura" (cutback)
  toqueTap: 0.24,      // s: duração máxima do primeiro toque do toque duplo
  toqueAirSpin: 1,     // sentido do giro no ar ao segurar (+1 ou −1)

  // Desktop
  keySoft: 0.5,        // intensidade com Shift pressionado (curva longa no teclado)
  padDeadZone: 0.16,   // zona morta radial do analógico
});

const num = (v, lo, hi, fb) => (typeof v === 'number' && v === v ? Math.min(hi, Math.max(lo, v)) : fb);

/**
 * Mescla e saneia. Valores inválidos caem no anterior; chaves desconhecidas são ignoradas.
 * @param {object} base ajustes atuais (completos)
 * @param {object} [patch]
 */
export function mergeSettings(base, patch) {
  const s = { ...base };
  if (!patch || typeof patch !== 'object') return s;
  const p = patch;
  if (SCHEMES.includes(p.scheme)) s.scheme = p.scheme;
  if (ROLE_MODES.includes(p.roles)) s.roles = p.roles;
  for (const k of ['leftHanded', 'invertY', 'screenAxes', 'airRecenter', 'feedback', 'bordaInvert']) if (typeof p[k] === 'boolean') s[k] = p[k];
  s.sensitivity = num(p.sensitivity, 0.4, 2.5, s.sensitivity);
  s.axesTau = num(p.axesTau, 0, 60, s.axesTau);
  s.airPullGrace = num(p.airPullGrace, 0, 0.3, s.airPullGrace);
  s.radius = p.radius === 0 ? 0 : num(p.radius, 24, 260, s.radius);
  s.deadZone = num(p.deadZone, 0, 0.4, s.deadZone);
  s.curve = num(p.curve, 0.5, 3, s.curve);
  s.follow = num(p.follow, 1, 2.5, s.follow);
  s.bordaLead = num(p.bordaLead, 30, 150, s.bordaLead);
  s.toqueUp = num(p.toqueUp, 20, 85, s.toqueUp);
  s.toqueDown = num(p.toqueDown, 15, 85, s.toqueDown);
  s.toqueLow = num(p.toqueLow, -0.5, 0.8, s.toqueLow);
  s.toqueBand = num(p.toqueBand, 0.02, 1, s.toqueBand);
  s.toqueRest = num(p.toqueRest, -0.5, 0.8, s.toqueRest);
  s.toqueRestAfter = num(p.toqueRestAfter, 0.3, 10, s.toqueRestAfter);
  s.toqueStart = num(p.toqueStart, 0.2, 1, s.toqueStart);
  s.toqueRamp = num(p.toqueRamp, 0, 1, s.toqueRamp);
  s.toqueDouble = num(p.toqueDouble, 0.12, 0.6, s.toqueDouble);
  s.toqueTap = num(p.toqueTap, 0.08, 0.6, s.toqueTap);
  if (p.toqueAirSpin === 1 || p.toqueAirSpin === -1) s.toqueAirSpin = p.toqueAirSpin;
  s.keySoft = num(p.keySoft, 0.1, 1, s.keySoft);
  s.padDeadZone = num(p.padDeadZone, 0.02, 0.5, s.padDeadZone);
  return s;
}
