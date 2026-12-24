// MARÉ ALTA — jogadores roteirizados. Só enxergam o SurferState e devolvem um Intent.
// Servem para testes de física, afinação e (mais tarde) para o modo demonstração e o tutorial.
// Cada bot é criado por uma fábrica e guarda o próprio estado: makeBot('pump')(state) → Intent.

import { RNG } from '../core/rng.js';

const I = (steerX, steerY, action = false) => ({ steerX, steerY, action });
const q = (v) => Math.round(v * 127) / 127;          // mesma quantização do módulo de input
const out = (o, x, y, a = false) => { o.steerX = q(x); o.steerY = q(y); o.action = a; return o; };
const onFace = (st) => st.phase === 'face' || st.phase === 'drop';

/** Parado: nunca toca na tela. */
function idle() { const o = I(0, 0); return () => out(o, 0, 0); }

/** Reto para a praia. */
function straight() { const o = I(0, -1); return () => out(o, 0, -1); }

/** Gira o comando aos poucos, como um polegar rolando (sem o tranco que dispara o snap). `jump` troca na hora. */
function makeSlew(rate = 8) {
  let ang = null;
  const f = (o, x, y, a = false) => {
    const m = Math.hypot(x, y);
    if (m < 0.05) { ang = null; return out(o, 0, 0, a); }
    const target = Math.atan2(y, x);
    if (ang === null) ang = target;
    let d = target - ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const mx = rate / 120;
    ang += d > mx ? mx : d < -mx ? -mx : d;
    return out(o, Math.cos(ang) * m, Math.sin(ang) * m, a);
  };
  f.jump = (o, x, y, a = false) => { ang = Math.hypot(x, y) < 0.05 ? null : Math.atan2(y, x); return out(o, x, y, a); };
  return f;
}

/** Pump: sobe e desce na parte íngreme, em arcos redondos, sem tocar o lábio. */
function pump({ lo = 0.3, hi = 0.75, x = 0.62, press = 1 } = {}) {
  const o = I(0, 0), slew = makeSlew(); let up = false;
  return (st) => {
    if (!onFace(st)) return out(o, 0, 0);
    if (up && st.u > hi) up = false; else if (!up && st.u < lo) up = true;
    // muito à frente do curl a face é fraca: volta a linha para o meio e espera a onda
    if (st.curlDist > 13) return slew(o, 1, st.u > 0.55 ? -0.25 : 0.25);
    const y = Math.sqrt(1 - x * x);
    return up ? slew(o, x * press, y * press) : slew(o, x * press, -y * press);
  };
}

/** Cavada + batida: desce, cava fundo e sobe vertical até o lábio; inverte lá em cima. */
function bottomLip({ low = 0.2, top = 0.93, lead = 0 } = {}) {
  const o = I(0, 0); let mode = 'down', tMode = 0;
  return (st) => {
    if (!onFace(st)) { mode = 'down'; return out(o, 0, 0); }
    tMode += 1 / 120;
    if (mode === 'down' && st.u < low) { mode = 'up'; tMode = 0; }
    else if (mode === 'up' && (st.u > top || (lead > 0 && st.lipIn < lead) || (tMode > 0.5 && st.vu < 0.3))) { mode = 'down'; tMode = 0; }   // com atraso nas mãos, vira antes
    if (st.curlDist > 12 && mode === 'down' && st.u < 0.45) return out(o, -0.6, 0.2);   // espera a onda voltando um pouco
    return mode === 'down' ? out(o, 0.42, -0.9) : out(o, 0.12, 1);
  };
}

/** Aéreo: cavada média, sobe em ângulo e segura a subida até decolar; no ar não toca em nada. */
function aerial({ low = 0.26, grab = false, spin = 0 } = {}) {
  const o = I(0, 0); let mode = 'down';
  return (st) => {
    if (st.phase === 'air') {
      mode = 'down';
      const a = grab && st.airTime > 0.15 && st.airTime < 0.5;
      return out(o, spin, 0, a);
    }
    if (!onFace(st)) return out(o, 0, 0);
    if (mode === 'down' && st.u < low) mode = 'up';
    // Não decolou (com assistência, sem velocidade, o lábio devolve a prancha — rodada 4): desce e tenta de novo, como uma pessoa faria.
    else if (mode === 'up' && st.u > 0.8 && st.vu < -0.5) mode = 'down';
    if (st.curlDist > 9 && mode === 'down') return out(o, 0.2, st.u > 0.5 ? -0.6 : 0.1);   // deixa o curl chegar: rampa boa é perto dele
    if (st.curlDist < 0.5 && mode === 'down') return out(o, 1, -0.3);
    return mode === 'down' ? out(o, 0.55, -0.83) : out(o, 0.5, 0.87);
  };
}

/** Cutback: corre para o ombro, volta em arco até a espuma, rebate nela e sai de novo. `snap: true` faz a ida no tranco. */
function cutback({ far = 10, near = 3.5, snap = false } = {}) {
  const o = I(0, 0), slew = makeSlew(7); let mode = 'run', tBack = 0;
  const f = (st) => {
    if (!onFace(st)) return out(o, 0, 0);
    if (mode === 'run' && (st.curlDist > far || (st.curlDist > 6 && st.sig < 0.25 && st.speed < 5))) { mode = 'back'; tBack = st.t; }
    else if (mode === 'back' && (st.curlDist < near || st.inFoam || st.t - tBack > 4)) { mode = 'run'; f.cutbacks++; }
    if (mode === 'back') return (snap ? slew.jump : slew)(o, -1, st.u < 0.3 ? 0.3 : st.u > 0.6 ? -0.25 : 0);
    // correndo: linha alta para ganhar distância do curl; o rebate na espuma é no tranco
    return slew.jump(o, 1, st.u < 0.5 ? 0.45 : st.u > 0.78 ? -0.4 : 0.05);
  };
  f.cutbacks = 0;
  return f;
}

/** Tubo: trava para o curl alcançar, regula a profundidade com a altura da linha e o stall, agacha sob o teto; sai pela frente. */
/**
 * Piloto do tubo, comum aos bots que entubam. Trava para a onda alcançar, solta a tempo de igualar a velocidade
 * dela e segura a profundidade pedida. Olha para onde a profundidade vai estar daqui a `lead` segundos: onda
 * rápida alcança depressa, e quem só solta o freio quando já está fundo não sai mais.
 */
function tubePilot(lead = 0.8) {
  let pPhi = 0, pT = -1, dphi = 0;
  const lineY = (st, target) => Math.max(-0.7, Math.min(0.7, (target - st.u) * 2.2 - st.vu * 0.12));
  return (st, o, depth, leave) => {
    if (pT >= 0 && st.t > pT && st.t - pT < 0.1) dphi += ((st.phi - pPhi) / (st.t - pT) - dphi) * 0.15; else dphi = 0;
    pPhi = st.phi; pT = st.t;
    const duck = st.covered && st.roofClear < 0.12;     // sob o teto o surfista já se abaixa sozinho; o botão é para travar
    if (leave) return out(o, 1, lineY(st, 0.62), duck && dphi < 0);                 // hora de sair: linha alta e rápida
    const pred = st.phi + dphi * lead;
    if (pred > depth + 0.06) return out(o, 1, lineY(st, 0.64));                     // vai ficar fundo demais: acelera
    if (pred < depth - 0.12) return out(o, 1, lineY(st, 0.44), true);               // a onda ainda não chegou: trava
    return out(o, 1, lineY(st, 0.52), duck);
  };
}

function tube({ depth = 0.62, exitAfter = 2.6 } = {}) {
  const o = I(0, 0);
  const lineY = (st, target) => Math.max(-0.7, Math.min(0.7, (target - st.u) * 2.2 - st.vu * 0.12));
  const pilot = tubePilot();
  return (st) => {
    if (!onFace(st)) return out(o, 0, 0);
    // seção sem tubo, ou seção fechando logo à frente: só anda
    if ((st.hollow < 0.35 || st.closeIn < 2.5) && !st.covered) return out(o, 1, lineY(st, 0.55));
    return pilot(st, o, depth, st.covered && (st.tubeTime > exitAfter || st.closeIn < 1.6 || st.section === 'fechada'));
  };
}

/** Aleatório: muda o input a cada 100–300 ms. */
function random({ seed = 1 } = {}) {
  const rng = new RNG(seed); const o = I(0, 0); let left = 0, x = 0, y = 0, a = false;
  return () => {
    if (--left <= 0) {
      left = rng.int(12, 36);
      const r = rng.next();
      if (r < 0.12) { x = 0; y = 0; } else { const ang = rng.range(0, Math.PI * 2), m = rng.chance(0.5) ? 1 : rng.range(0.2, 1); x = Math.cos(ang) * m; y = Math.sin(ang) * m; }
      a = rng.chance(0.25);
    }
    return out(o, x, y, a);
  };
}

/**
 * Batucada: toques, arrastos curtos e dois dedos ao acaso, a cada 17–200 ms, sem olhar a onda
 * (o roteiro de tests/e2e/jogo-pontuacao.cjs do lado da simulação: o dedo anda ao acaso a partir de onde tocou).
 */
function batucada({ seed = 1 } = {}) {
  const rng = new RNG(seed); const o = I(0, 0); let left = 0, x = 0, y = 0, a = false, down = false;
  return () => {
    if (--left <= 0) {
      left = rng.int(2, 24);
      const k = rng.next();
      if (!down || k < 0.25) { down = true; x = 0; y = 0; a = rng.chance(0.3); }                 // toque novo: o dedo ainda não saiu do lugar
      else if (k < 0.8) { x = clamp(x + rng.range(-2, 2), -5, 5); y = clamp(y + rng.range(-1.7, 1.7), -4, 4); }
      else { down = false; x = 0; y = 0; a = false; }
    }
    const m = Math.hypot(x, y), k = m > 1 ? 1 / m : 1;
    return out(o, x * k, y * k, a);
  };
}

/** Aleatório lento: arrastos longos. O dedo rola devagar de uma direção qualquer para outra a cada 0,6–2,5 s. */
function lento({ seed = 1 } = {}) {
  const rng = new RNG(seed); const o = I(0, 0), slew = makeSlew(5); let left = 0, x = 0, y = 0;
  return () => {
    if (--left <= 0) {
      left = rng.int(72, 300);
      const ang = rng.range(0, Math.PI * 2), m = rng.chance(0.7) ? 1 : rng.range(0.4, 1);
      x = Math.cos(ang) * m; y = Math.sin(ang) * m;
    }
    return slew(o, x, y);
  };
}

/** Aleatório com o segundo dedo: direção ao acaso a cada 0,1–0,6 s e o botão apertado e solto ao acaso (0,15–1,2 s cada). */
function doisDedos({ seed = 1 } = {}) {
  const rng = new RNG(seed); const o = I(0, 0); let left = 0, x = 0, y = 0, a = false, aLeft = 0;
  return () => {
    if (--left <= 0) {
      left = rng.int(12, 72);
      if (rng.chance(0.1)) { x = 0; y = 0; } else { const ang = rng.range(0, Math.PI * 2), m = rng.chance(0.6) ? 1 : rng.range(0.3, 1); x = Math.cos(ang) * m; y = Math.sin(ang) * m; }
    }
    if (--aLeft <= 0) { a = !a; aLeft = rng.int(18, 144); }
    return out(o, x, y, a);
  };
}

/**
 * Iniciante: arrasta o dedo para cima e para baixo, devagar, sempre meio para a frente.
 * Quando a onda joga o lábio (seção de tubo, ou teto por cima), faz o que o aviso "Tubo à frente" ensina:
 * para de subir e segura a linha do meio para baixo, apontando para a saída.
 */
function beginner({ period = 3.0, press = 0.7, low = 0.42 } = {}) {
  const o = I(0, 0);
  return (st) => {
    if (onFace(st) && (st.covered || (st.section === 'tubo' && st.hollow > 0.35))) return out(o, 0.85 * press, clamp((low - st.u) * 2.2, -0.5, 0.5) * press);
    const y = Math.sin((st.t * Math.PI * 2) / period);
    return out(o, 0.45 * press, y * press);
  };
}

/**
 * Jogador casual dos primeiros minutos (o mesmo roteiro de tests/e2e/jogo-casual.cjs, do lado da simulação):
 * um dedo só, arrasta para a crista até u > `hi` e para a base até u < `lo`, lendo a tela a cada 0,1 s e
 * reagindo `react` leituras depois. Nunca usa o segundo dedo.
 */
function casual({ hi = 0.8, lo = 0.38, react = 2, fwd = 0.27 } = {}) {
  const o = I(0, 0); const m = Math.hypot(fwd, 1); let up = true, want = true, lag = 0, k = 0;
  return (st) => {
    if (k++ % 12 === 0) {
      const target = st.u > hi ? false : st.u < lo ? true : want;
      if (target !== want) { want = target; lag = react; }
      if (lag > 0) lag--; else up = want;
    }
    return out(o, fwd / m, (up ? 1 : -1) / m);
  };
}

/** Zigue-zague nervoso: o dedo sobe e desce alternando a cada `periodMs` (o que um iniciante faz nos primeiros segundos). */
function zigzag({ periodMs = 40, x = 0, press = 1 } = {}) {
  const o = I(0, 0); const n = Math.max(1, Math.round(periodMs / (1000 / 120))); let k = 0;
  return () => {
    const up = Math.floor(k++ / n) % 2 === 0;
    const m = Math.hypot(x, 1) || 1;
    return out(o, (x / m) * press, ((up ? 1 : -1) / m) * press);
  };
}

/** Floater: procura seção quebrando à frente e passa por cima em ângulo raso. */
function floater() {
  const o = I(0, 0);
  return (st) => {
    if (!onFace(st)) return out(o, 1, 0);
    if (st.phi > 0.05 && st.phi < 0.9) return out(o, 0.88, 0.47);
    return out(o, 1, st.u < 0.5 ? 0.3 : st.u > 0.75 ? -0.3 : 0);
  };
}

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

/**
 * Surfista completo: lê a seção em que está e escolhe o que fazer — tubo quando a seção é de tubo, floater (ou aéreo)
 * quando a seção da frente fecha, cutback com rebote quando sobra ombro, e, na parede, cavada + manobra de topo,
 * alternando batida, snap e aéreo. `level` 0 = variado; 1 = excelente (aéreos com giro e grab, tubo mais fundo,
 * manobras coladas no curl). É o surfista da vitrine do menu e do vídeo: a linha é limpa, sem tremedeira.
 */
function showman({ level = 0, tops, far, near = 3, depth, exitAfter, lead = 0 } = {}) {
  const pro = level >= 1;
  const o = I(0, 0), slew = makeSlew(7);
  const list = tops || (pro ? ['batida', 'air360', 'snap', 'batida', 'airgrab', 'batida', 'airrev'] : ['batida', 'batida', 'aereo', 'batida', 'snap']);
  const FAR = far ?? (pro ? 9 : 10.5), DEPTH = depth ?? (pro ? 0.62 : 0.58), EXIT = exitAfter ?? (pro ? 2.2 : 2.4);
  const COOL = pro ? 3 : 4.5;       // depois de um tubo em parede cavada, faz outra coisa antes do próximo
  let mode = 'plan', move = 'batida', k = 0, tMode = 0, tBack = 0, spinTarget = 0, spinWant = 0, grab = false, lastTube = -9, wasIn = false, tight = 0, small = false;
  const pilot = tubePilot();
  const lineY = (st, target) => clamp((target - st.u) * 2.2 - st.vu * 0.12, -0.7, 0.7);
  const go = (m, st) => { mode = m; tMode = st.t; };
  const f = (st) => {
    if (st.exiting) return out(o, 0, 0);
    if (st.phase === 'air') {
      // no ar: gira até o alvo e solta; o grab entra no meio do voo
      // o giro se decide na decolagem, pelo tamanho do voo: 360 só com altura; senão meia-volta ou aéreo reto
      if (mode !== 'air') {
        mode = 'air';
        const vy = st.vel.y;
        spinTarget = spinWant >= 300 && vy >= 4.4 ? 300 : spinWant >= 120 && vy >= 3.1 ? 120 : 0;
      }
      const deg = Math.abs(st.spin) * 57.2958;
      return out(o, deg < spinTarget ? 1 : 0, 0, grab && st.airTime > 0.12 && st.airTime < 0.55);
    }
    if (st.phase === 'floater') { mode = 'float'; return out(o, 1, 0); }
    if (!onFace(st)) return out(o, 0, 0);
    if (mode === 'air' || mode === 'float') go('plan', st);

    // ── tubo: a seção manda (seção de tubo sempre; parede cavada de vez em quando; seção que corre, nunca) ──
    const sec = st.section;
    const tubeable = !small && st.hollow >= 0.35 && st.closeIn > 2.5 && (sec === 'tubo' || (sec === 'parede' && st.t - lastTube > COOL));
    if (st.covered) {
      if (mode !== 'tube') go('tube', st);
      lastTube = st.t; wasIn = true;
      // tubo pequeno demais para caber nem agachado: nesta onda não se entuba mais
      if (st.roofClear < 0.03) { tight += 1 / 120; if (tight > 0.3) small = true; } else if (tight > 0) tight -= 1 / 240;
      if (small) return out(o, 1, lineY(st, 0.62));
      // hora de sair (tempo, seção que corre ou fecha à frente): linha alta e rápida
      if (st.tubeTime > EXIT || sec === 'corrida' || sec === 'fechada' || st.closeIn < 1.6) return pilot(st, o, DEPTH, true);
      return pilot(st, o, DEPTH, false);
    }
    if (mode === 'tube') {
      // saiu do tubo, a seção deixou de servir, ou a onda não cobriu em 3 s: volta a surfar de frente
      if (wasIn || !tubeable || st.t - tMode > 3) { wasIn = false; if (st.t - lastTube > COOL) lastTube = st.t - COOL + 1.5; go('plan', st); }
      else return pilot(st, o, DEPTH, false);                                          // espera a onda travando
    }

    // ── seção fechando à frente: passa por cima ──
    if (mode !== 'close' && mode !== 'back' && st.closeIn < 1.3 && st.closeIn > -0.9 && st.closeDist < 4 + st.speed * Math.max(0.4, st.closeIn + 0.6) && st.closeDist > -st.closeLen) {
      go('close', st);
    }
    if (mode === 'close') {
      if (st.t - tMode > 3.2 || st.closeDist < -st.closeLen - 2) go('plan', st);
      else {
        // sobe raso para chegar ao lábio junto com a espuma; se ainda não quebrou, segura a linha alta
        if (st.phi > 0.05 && st.phi < 0.95) return slew(o, 0.88, 0.47);
        return slew(o, 1, st.u < 0.62 ? 0.4 : st.u > 0.8 ? -0.2 : 0.1);
      }
    }

    // ── sobra de ombro: cutback com rebote na espuma ──
    if (mode === 'plan' && (st.curlDist > FAR || (st.curlDist > 6.5 && st.sig < 0.25 && st.speed < 5))) { go('back', st); tBack = st.t; }
    if (mode === 'back') {
      if (st.curlDist < near || st.inFoam || st.t - tBack > 4) { go('rebound', st); f.cutbacks++; }
      else return slew(o, -1, st.u < 0.3 ? 0.3 : st.u > 0.6 ? -0.25 : 0);
    }
    if (mode === 'rebound') {
      // rebate na espuma no tranco e volta à linha
      if (st.t - tMode > 0.9) go('plan', st);
      else return slew.jump(o, 1, st.u < 0.45 ? 0.45 : st.u > 0.75 ? -0.4 : 0.05);
    }

    // ── parede: cavada + manobra de topo ──
    if (mode === 'plan') {
      move = list[k % list.length]; k++;
      spinWant = move === 'air360' ? 300 : move === 'airrev' ? 120 : 0;
      if (tubeable) { go('tube', st); return out(o, 1, lineY(st, 0.5)); }
      grab = move === 'airgrab' || (pro && move === 'aereo');
      go('down', st);
    }
    const air = move === 'aereo' || move === 'air360' || move === 'airrev' || move === 'airgrab';
    if (mode === 'down') {
      const low = air ? 0.26 : 0.2;
      if (st.u < low) go('up', st);
      else {
        // a rampa boa e a batida crítica são perto do curl: longe dele, espera a onda numa linha baixa
        if (st.curlDist > (pro ? 5 : 8) && st.u < 0.5) return slew.jump(o, 0.2, st.u > 0.4 ? -0.5 : 0.1);
        if (st.curlDist < 0.5) return slew.jump(o, 1, -0.3);
        return air ? slew.jump(o, 0.55, -0.83) : slew.jump(o, 0.42, -0.9);
      }
    }
    if (mode === 'up') {
      if (air) {
        if (st.t - tMode > 2.2) go('plan', st);                 // não decolou: recomeça
        return slew.jump(o, 0.5, 0.87);
      }
      const top = move === 'snap' ? 0.86 : 0.93;
      if (st.u > top || (lead > 0 && st.lipIn < lead) || (st.t - tMode > 0.5 && st.vu < 0.3)) { go('turn', st); }
      else return slew.jump(o, move === 'snap' ? 0.3 : 0.12, move === 'snap' ? 0.95 : 1);
    }
    if (mode === 'turn') {
      // vira lá em cima e desce até o meio da face antes de planejar a próxima
      if (st.u < 0.55 || st.t - tMode > 0.8) go('plan', st);
      return slew.jump(o, 0.42, -0.9);
    }
    return slew(o, 1, lineY(st, 0.55));
  };
  f.cutbacks = 0;
  return f;
}

/** Variado: um bom surfista de fim de semana. */
function variado(opts = {}) { return showman({ level: 0, ...opts }); }
/** Excelente: variedade, risco e ligação, sem queda. */
function excelente(opts = {}) { return showman({ level: 1, ...opts }); }

/**
 * Dá mãos humanas a um bot: atraso de reação, tremor na direção e na força do dedo, e comandos perdidos.
 * Determinístico (o ruído vem da semente).
 * @param {(st: object) => object} bot
 * @param {object} [h]
 * @param {number} [h.delayMs]   atraso entre ver e fazer (120–220 ms é gente)
 * @param {number} [h.noiseDeg]  desvio da direção (10–25°), variando devagar
 * @param {number} [h.magNoise]  desvio relativo da força (0–0,3)
 * @param {number} [h.missRate]  chance por segundo de "perder" o comando por um instante (dedo que escorrega)
 * @param {number} [h.seed]
 */
export function humanize(bot, { delayMs = 160, noiseDeg = 15, magNoise = 0.15, missRate = 0.15, seed = 1 } = {}) {
  const rng = new RNG((seed * 2654435761) >>> 0);
  const n = Math.max(1, Math.round(delayMs / (1000 / 120)));
  const bx = new Float32Array(n), by = new Float32Array(n), ba = new Uint8Array(n);
  let head = 0, filled = 0;
  // ruído lento (passeio amortecido): o dedo erra para um lado por alguns décimos de segundo, não a cada quadro
  let na = 0, nm = 0, ta = 0, tm = 0, left = 0, miss = 0, mx = 0, my = 0;
  const o = I(0, 0);
  const g = () => (rng.next() + rng.next() + rng.next() - 1.5) / 0.5;       // ~normal(0,1)
  return (st) => {
    const i = bot(st);
    // o que sai agora é o que foi decidido `delayMs` atrás
    const ox = filled >= n ? bx[head] : 0, oy = filled >= n ? by[head] : 0, oa = filled >= n ? ba[head] : 0;
    bx[head] = i.steerX; by[head] = i.steerY; ba[head] = i.action ? 1 : 0;
    head = (head + 1) % n; if (filled < n) filled++;
    if (--left <= 0) { left = 18 + Math.floor(rng.next() * 30); ta = g() * noiseDeg * Math.PI / 180; tm = g() * magNoise; }
    na += (ta - na) * 0.06; nm += (tm - nm) * 0.06;
    if (miss > 0) { miss--; return out(o, mx, my, false); }
    if (missRate > 0 && rng.next() < missRate / 120) {
      // o dedo escorrega: por 80–250 ms o comando fica solto ou preso no último valor
      miss = 10 + Math.floor(rng.next() * 20);
      if (rng.next() < 0.5) { mx = 0; my = 0; } else { mx = ox; my = oy; }
      return out(o, mx, my, false);
    }
    const m = Math.hypot(ox, oy);
    if (m < 0.05) return out(o, 0, 0, !!oa);
    const ang = Math.atan2(oy, ox) + na, mm = clamp(m * (1 + nm), 0, 1);
    return out(o, Math.cos(ang) * mm, Math.sin(ang) * mm, !!oa);
  };
}

export const BOTS = { idle, straight, pump, bottomLip, aerial, cutback, tube, random, beginner, floater, zigzag, variado, excelente, casual, batucada, lento, doisDedos };
// nomes do briefing
BOTS.parado = idle; BOTS.reto = straight; BOTS.cavadaBatida = bottomLip; BOTS.aereo = aerial; BOTS.tubo = tube;
BOTS.aleatorio = random; BOTS.iniciante = beginner; BOTS.ziguezague = zigzag;

/**
 * @param {string} name
 * @param {object} [opts] opções do bot; `opts.human` (objeto de `humanize`) devolve a versão com mãos humanas
 * @returns {(state:object)=>{steerX:number, steerY:number, action:boolean}}
 */
export function makeBot(name, opts) {
  const f = BOTS[name];
  if (!f) throw new Error(`bot desconhecido: ${name}`);
  if (!opts || !opts.human) return f(opts);
  // com mãos humanas o bot antecipa: decide com o atraso de reação já descontado, como gente faz
  const bot = f({ lead: (opts.human.delayMs ?? 160) / 1000 + 0.05, ...opts });
  return humanize(bot, opts.human);
}
