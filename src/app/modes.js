// Regras dos modos que não dependem da simulação: bateria contra rivais, Circuito Brasileiro e
// desafio do dia. Tudo determinístico a partir de sementes, para ser testável em Node.
import { RNG, hashSeed } from '../core/rng.js';
import { clamp } from '../core/math.js';
import { BEACHES, BEACH_BY_ID, conditionsOfTheDay } from '../data/beaches.js';

// ───────────────────────────── rivais ─────────────────────────────

/** Elenco fictício do circuito. `skill` 0..1 é o nível médio; `style` puxa a nota por tipo de pico. */
export const RIVALS = [
  { name: 'Tainá Bragança', skill: 0.92, style: 'tubo' },
  { name: 'Jonas Peixoto', skill: 0.9, style: 'aereo' },
  { name: 'Luan Carvalhal', skill: 0.86, style: 'borda' },
  { name: 'Marina Queiroz', skill: 0.84, style: 'borda' },
  { name: 'Davi Nogueira', skill: 0.8, style: 'aereo' },
  { name: 'Yasmin Furtado', skill: 0.78, style: 'tubo' },
  { name: 'Pedro Lacerda', skill: 0.74, style: 'borda' },
  { name: 'Sol Albuquerque', skill: 0.7, style: 'aereo' },
  { name: 'Vitória Bandeira', skill: 0.66, style: 'tubo' },
  { name: 'Caio Rezende', skill: 0.62, style: 'borda' },
  { name: 'Lia Monteiro', skill: 0.58, style: 'aereo' },
  { name: 'Raul Siqueira', skill: 0.54, style: 'borda' },
  { name: 'Bia Coutinho', skill: 0.5, style: 'tubo' },
  { name: 'Téo Valença', skill: 0.46, style: 'borda' },
  { name: 'Nina Prates', skill: 0.42, style: 'aereo' },
];

const STYLE_FIT = { tubo: 'tubo', laje: 'tubo', parede: 'borda', beach: 'aereo', escola: 'borda' };

/** Nota de uma onda de um rival (0,5–9,9), com uma casa decimal de centésimos como na transmissão. */
export function rivalWaveScore(rival, beach, rng, pressure = 0) {
  const fit = STYLE_FIT[beach.archetype] === rival.style ? 0.35 : 0;
  const mean = 2.9 + 4.6 * rival.skill + fit + pressure;
  // soma de três uniformes ≈ normal, desvio ≈ 1,5
  const n = (rng.next() + rng.next() + rng.next() - 1.5) * 3.0;
  let s = mean + n;
  if (rng.chance(0.14 + 0.03 * beach.dif - 0.08 * rival.skill)) s = rng.range(0.5, 2.6);   // caiu cedo
  return Math.round(clamp(s, 0.5, 9.93) * 100) / 100;
}

/** As duas melhores notas e o total. */
export function bestTwo(waves) {
  const sorted = [...waves].sort((a, b) => b - a);
  const best = [sorted[0] ?? 0, sorted[1] ?? 0];
  return { best, total: Math.round((best[0] + best[1]) * 100) / 100 };
}

// ───────────────────────────── bateria ─────────────────────────────

/**
 * Bateria contada em ondas: cada surfista tem `wavesTotal` ondas e valem as duas melhores.
 * Os rivais surfam uma onda a cada onda do jogador, na mesma semente para todo mundo.
 */
export class Heat {
  /** @param {{title:string, beachId:string, rivals:object[], seed:number, wavesTotal?:number, advance?:number, playerName?:string, boost?:number}} o */
  constructor(o) {
    this.title = o.title; this.beachId = o.beachId; this.seed = o.seed;
    this.wavesTotal = o.wavesTotal ?? 5;
    this.advance = o.advance ?? 1;                 // quantos passam
    this.boost = o.boost ?? 0;                     // dificuldade: soma na média dos rivais
    this.playerName = o.playerName ?? 'Você';
    this.me = { name: this.playerName, waves: [] };
    this.rivals = o.rivals.map((r) => ({ name: r.name, skill: r.skill, style: r.style, waves: [] }));
    this.rng = new RNG(hashSeed(`bateria|${o.seed}`));
  }
  get wavesLeft() { return this.wavesTotal - this.me.waves.length; }
  get finished() { return this.wavesLeft <= 0; }
  /** Semente da próxima onda do jogador (a mesma bateria dá sempre as mesmas ondas). */
  get nextWaveSeed() { return hashSeed(`onda|${this.seed}|${this.me.waves.length}`); }

  /** Registra a nota do jogador; os rivais respondem com uma onda cada. */
  submit(nota) {
    if (this.finished) return;
    this.me.waves.push(Math.round(clamp(nota, 0, 10) * 100) / 100);
    const beach = BEACH_BY_ID[this.beachId];
    const myTotal = bestTwo(this.me.waves).total;
    for (const r of this.rivals) {
      // Quem está atrás arrisca mais nas ondas finais.
      const behind = bestTwo(r.waves).total < myTotal && this.wavesLeft <= 2 ? 0.35 : 0;
      r.waves.push(rivalWaveScore(r, beach, this.rng, this.boost + behind));
    }
  }

  /** Refaz a bateria a partir das notas já dadas ao jogador (os rivais repetem as mesmas ondas: mesma semente). */
  restore(notas) { for (const n of notas || []) this.submit(n); return this; }

  /** Classificação atual (jogador marcado com me: true). */
  standings() {
    const rows = [{ ...this.me, me: true }, ...this.rivals].map((r) => ({ name: r.name, me: !!r.me, waves: r.waves, ...bestTwo(r.waves) }));
    rows.sort((a, b) => b.total - a.total || b.best[0] - a.best[0] || (a.me ? 1 : -1));
    rows.forEach((r, i) => { r.pos = i + 1; });
    return rows;
  }

  /**
   * Nota mínima na próxima onda para entrar na zona de classificação.
   * Null SÓ quando o jogador já está na zona. Atrás no placar o número vem sempre, mesmo acima de 10
   * (uma onda não basta) e mesmo com a bateria encerrada (é o quanto faltou): quem lê `need == null`
   * como "você está na frente" nunca diz isso a quem está perdendo. O texto pronto está em `status()`.
   */
  need() { return this.status().need; }

  /**
   * Situação do jogador na bateria, em dados e em texto pronto para a interface.
   * @returns {{ahead:boolean, need:number|null, needSum:number|null, canTurn:boolean, missing:number,
   *   text:string, wavesText:string, hudLabel:string, hudValue:string}}
   */
  status() {
    const rows = this.standings();
    const mine = rows.find((r) => r.me);
    const left = this.wavesLeft, fin = this.finished;
    const ahead = mine.pos <= this.advance;
    const out = { ahead, need: null, needSum: null, canTurn: ahead, missing: 0, text: '', wavesText: '', hudLabel: 'Na frente', hudValue: '' };
    out.wavesText = fin ? 'Bateria encerrada.' : left === 1 ? 'Falta 1 onda.' : `Faltam ${left} ondas.`;
    if (!ahead) {
      // total a bater: o do último rival dentro da zona, mais um centésimo
      const target = Math.round((rows.filter((r) => !r.me)[this.advance - 1].total + 0.01) * 100) / 100;
      // A onda nova soma com a melhor nota atual (seja ela a maior ou a segunda do par).
      const n = Math.max(0.01, Math.round((target - mine.best[0]) * 100) / 100);
      out.need = n; out.missing = Math.round((target - mine.total) * 100) / 100;
      if (fin) out.canTurn = false;
      else if (n <= 10) out.canTurn = true;
      else if (left >= 2 && target <= 20) { out.canTurn = true; out.needSum = target; }
      else out.canTurn = false;
    }
    // Rótulos do HUD (a interface escolhe a cor por eles): 'Na frente' (lidera), 'Classificando' (na zona,
    // sem liderar), 'Valem', 'Precisa de', 'Duas somando', 'Sem virada', 'Atrás'.
    if (ahead && mine.pos > 1) out.hudLabel = 'Classificando';
    if (fin) {
      out.hudLabel = ahead ? out.hudLabel : 'Atrás'; out.hudValue = '';
      if (ahead) out.text = this.rivals.length === 1 || mine.pos === 1 ? 'Você venceu a bateria.' : `Você avançou em ${mine.pos}º lugar.`;
      else out.text = `Você terminou em ${mine.pos}º lugar. Faltaram ${fmtNota(out.missing)}.`;
    } else if (this.me.waves.length === 0) {
      out.text = 'Valem as duas melhores ondas.';
      out.hudLabel = 'Valem'; out.hudValue = '2 ondas';
    } else if (ahead) {
      out.text = mine.pos === 1 ? 'Você está na frente.' : `Você está em ${mine.pos}º lugar, na zona de classificação.`;
    } else if (out.needSum != null) {
      out.text = `Uma onda não basta: você precisa de duas somando ${fmtNota(out.needSum)}.`;
      out.hudLabel = 'Duas somando'; out.hudValue = fmtNota(out.needSum);
    } else if (out.canTurn) {
      out.text = `Precisa de ${fmtNota(out.need)} para virar.`;
      out.hudLabel = 'Precisa de'; out.hudValue = fmtNota(out.need);
    } else {
      out.text = 'Não dá mais para virar esta bateria.';
      out.hudLabel = 'Sem virada'; out.hudValue = '';
    }
    return out;
  }

  view() {
    const rows = this.standings();
    const mine = rows.find((r) => r.me);
    const st = this.status();
    return {
      title: this.title, wavesLeft: this.wavesLeft, wavesTotal: this.wavesTotal,
      me: { name: mine.name, waves: mine.waves, best: mine.best, total: mine.total, pos: mine.pos },
      rivals: rows.filter((r) => !r.me).map((r) => ({ name: r.name, waves: r.waves, best: r.best, total: r.total, pos: r.pos })),
      need: st.need, finished: this.finished, placing: mine.pos, advanced: this.finished ? mine.pos <= this.advance : null,
      // Situação pronta para desenhar (a interface não precisa deduzir nada de `need`):
      ahead: st.ahead, canTurn: st.canTurn, needSum: st.needSum, missing: st.missing,
      statusText: st.text, wavesText: st.wavesText, hudLabel: st.hudLabel, hudValue: st.hudValue,
    };
  }
}

/** Nota com duas casas e vírgula, como na transmissão. */
export function fmtNota(n) { return (Math.round(n * 100) / 100).toFixed(2).replace('.', ','); }

// ───────────────────────────── Circuito Brasileiro ─────────────────────────────

export const CIRCUIT = [
  { beachId: 'praia-grande', name: 'Ubatuba Pro', place: 'Praia Grande, Ubatuba' },
  { beachId: 'itamambuca', name: 'Itamambuca Clássico', place: 'Itamambuca, Ubatuba' },
  { beachId: 'maresias', name: 'Maresias Open', place: 'Maresias, São Sebastião' },
  { beachId: 'prainha', name: 'Prainha Pro', place: 'Prainha, Rio de Janeiro' },
  { beachId: 'cacimba', name: 'Noronha Pro', place: 'Cacimba do Padre, Fernando de Noronha' },
  { beachId: 'itauna', name: 'Saquarema Finals', place: 'Itaúna, Saquarema' },
];
export const ROUNDS = [
  { id: 'r1', name: 'Primeira fase', rivals: 3, advance: 2, placeIfOut: 9 },
  { id: 'qf', name: 'Quartas de final', rivals: 1, advance: 1, placeIfOut: 5 },
  { id: 'sf', name: 'Semifinal', rivals: 1, advance: 1, placeIfOut: 3 },
  { id: 'f', name: 'Final', rivals: 1, advance: 1, placeIfOut: 2 },
];
export const PLACE_POINTS = { 1: 10000, 2: 7800, 3: 6085, 5: 4745, 9: 3320, 13: 1900 };
const BOOST = { iniciante: -1.6, intermediario: -0.7, avancado: 0, profissional: 0.5 };

/**
 * Estado salvo de uma temporada. `heat` guarda a bateria em andamento ({ waves: notas já dadas,
 * open: há uma onda na água, surfed: ondas realmente surfadas }): fechar o jogo no meio da bateria
 * não devolve a onda. `surfed` conta as ondas realmente surfadas na etapa (o XP da etapa depende disso).
 * `xpEarned` soma o XP ganho na temporada (ondas, baterias e etapas).
 */
export function newChampionship(season, difficulty) {
  return { season, difficulty, stage: 0, round: 0, results: [], done: false, surfed: 0, heat: null, xpEarned: 0 };
}

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const intIn = (v, lo, hi, fb) => (Number.isFinite(v) ? clamp(Math.trunc(v), lo, hi) : fb);

/**
 * Campeonato vindo do armazenamento: devolve um estado válido ou null (começa uma temporada nova).
 * Nunca lança, qualquer que seja o valor salvo.
 */
export function sanitizeChampionship(c, difficulty = 'intermediario') {
  if (!isPlain(c) || !Number.isFinite(c.season)) return null;
  const out = newChampionship(intIn(c.season, 1, 9999, 1), BOOST[c.difficulty] != null ? c.difficulty : difficulty);
  out.done = c.done === true;
  out.stage = intIn(c.stage, 0, CIRCUIT.length - 1, 0);
  out.round = out.done ? 0 : intIn(c.round, 0, ROUNDS.length - 1, 0);
  const seen = new Set();
  for (const r of Array.isArray(c.results) ? c.results : []) {
    if (!isPlain(r) || !Number.isInteger(r.stage) || r.stage < 0 || r.stage >= CIRCUIT.length || seen.has(r.stage)) continue;
    if (PLACE_POINTS[r.placing] == null) continue;
    seen.add(r.stage);
    out.results.push({ stage: r.stage, placing: r.placing, points: PLACE_POINTS[r.placing] });
  }
  out.surfed = intIn(c.surfed, 0, 999, 0);
  out.xpEarned = intIn(c.xpEarned, 0, 1e7, 0);
  if (isPlain(c.heat) && Array.isArray(c.heat.waves) && !out.done) {
    const waves = c.heat.waves.filter((n) => Number.isFinite(n)).slice(0, 5).map((n) => Math.round(clamp(n, 0, 10) * 100) / 100);
    out.heat = { waves, open: c.heat.open === true, surfed: intIn(c.heat.surfed, 0, waves.length, 0) };
  }
  return out;
}

/** Rivais de uma fase: quanto mais longe no evento, mais fortes. */
export function roundRivals(champ, rng = new RNG(hashSeed(`rivais|${champ.season}|${champ.stage}|${champ.round}`))) {
  const round = ROUNDS[champ.round];
  // Fases finais puxam do topo do elenco.
  const poolTop = [8, 5, 3, 2][champ.round];
  const pool = champ.round === 0 ? RIVALS.slice(4) : RIVALS.slice(0, Math.max(poolTop, round.rivals) + 2);
  const picked = [];
  const bag = [...pool];
  while (picked.length < round.rivals && bag.length) picked.push(bag.splice(rng.int(0, bag.length - 1), 1)[0]);
  return picked;
}

export function champHeat(champ, playerName) {
  const stage = CIRCUIT[champ.stage], round = ROUNDS[champ.round];
  return new Heat({
    title: `${round.name} · ${stage.name}`,
    beachId: stage.beachId, rivals: roundRivals(champ), advance: round.advance,
    seed: hashSeed(`circuito|${champ.season}|${champ.stage}|${champ.round}`),
    boost: BOOST[champ.difficulty] ?? 0, playerName,
  });
}

/** Aplica o resultado de uma bateria ao campeonato. Devolve { stageDone, placing, seasonDone, surfed } (surfed: ondas surfadas na etapa). */
export function advanceChampionship(champ, heatView) {
  const round = ROUNDS[champ.round];
  const out = { stageDone: false, placing: null, seasonDone: false };
  if (heatView.advanced && champ.round < ROUNDS.length - 1) { champ.round++; return out; }
  const placing = heatView.advanced ? 1 : round.placeIfOut;
  champ.results.push({ stage: champ.stage, placing, points: PLACE_POINTS[placing] });
  out.stageDone = true; out.placing = placing; out.surfed = champ.surfed || 0;
  champ.surfed = 0;
  champ.stage++; champ.round = 0;
  if (champ.stage >= CIRCUIT.length) { champ.done = true; champ.stage = CIRCUIT.length - 1; out.seasonDone = true; }
  return out;
}

/** Ranking da temporada: os rivais pontuam por simulação determinística das etapas já disputadas. */
export function champRanking(champ, playerName = 'Você') {
  const rows = RIVALS.map((r) => ({ name: r.name, points: 0, me: false }));
  const places = [1, 2, 3, 3, 5, 5, 5, 5, 9, 9, 9, 9, 9, 9, 9, 9];
  for (const res of champ.results) {
    const rng = new RNG(hashSeed(`etapa|${champ.season}|${res.stage}`));
    // Ordena os rivais por desempenho sorteado em torno do nível; o jogador ocupa a vaga que conquistou.
    const order = RIVALS.map((r, i) => ({ i, v: r.skill + rng.range(-0.28, 0.28) })).sort((a, b) => b.v - a.v);
    const free = places.slice();
    free.splice(free.indexOf(res.placing), 1);
    order.forEach((o, k) => { rows[o.i].points += PLACE_POINTS[free[k] ?? 13] ?? PLACE_POINTS[13]; });
  }
  const mine = { name: playerName, points: champ.results.reduce((a, r) => a + r.points, 0), me: true };
  const all = [...rows, mine].sort((a, b) => b.points - a.points || (a.me ? -1 : 1));
  all.forEach((r, i) => { r.pos = i + 1; });
  return all;
}

export function champView(champ, playerName) {
  const ranking = champRanking(champ, playerName);
  return {
    season: champ.season, stageIndex: champ.stage, done: champ.done,
    stages: CIRCUIT.map((s, i) => {
      const res = champ.results.find((r) => r.stage === i);
      return { beachId: s.beachId, name: s.name, place: s.place, done: !!res, placing: res ? res.placing : null, points: res ? res.points : 0 };
    }),
    ranking, nextRound: champ.done ? null : ROUNDS[champ.round].name,
    myPos: ranking.find((r) => r.me).pos,
    xpEarned: champ.xpEarned || 0,                // XP que a temporada rendeu até aqui
  };
}

// ───────────────────────────── desafio do dia ─────────────────────────────

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Chave do dia no fuso do jogador: 'AAAA-MM-DD'. */
export function dayKey(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isDayKey = (k) => typeof k === 'string' && DAY_RE.test(k);
/** '2026-01-31' → '31 de janeiro'. Chave fora do formato vira texto vazio (nunca "undefined de NaN"). */
export function dayText(key) {
  if (!isDayKey(key)) return '';
  const [, m, d] = key.split('-').map(Number);
  return MONTHS[m - 1] && d >= 1 && d <= 31 ? `${d} de ${MONTHS[m - 1]}` : '';
}

/** Metas possíveis. `test(w)` recebe o resultado da onda; `value(w)` é o número mostrado como melhor marca. */
const GOALS = {
  pontos: (beach, rng) => { const t = Math.round((4000 + 2200 * beach.comp + rng.int(0, 6) * 500) / 500) * 500; return { kind: 'pontos', target: t, unit: 'pts', text: `Faça ${t.toLocaleString('pt-BR')} pontos em uma onda` }; },
  nota: (beach, rng) => { const t = [6.5, 7, 7.5, 8][rng.int(0, 3)]; return { kind: 'nota', target: t, unit: '', text: `Tire nota ${String(t).replace('.', ',')} ou mais dos juízes` }; },
  tubo: (beach, rng) => { const t = beach.tub >= 5 ? rng.pick([3, 4, 5]) : rng.pick([2, 3]); return { kind: 'tubo', target: t, unit: 's', text: `Fique ${t} segundos no tubo e saia limpo` }; },
  combo: (beach, rng) => { const t = beach.comp >= 4 ? rng.pick([4, 5]) : 3; return { kind: 'combo', target: t, unit: 'manobras', text: `Ligue ${t} manobras no mesmo combo` }; },
  aereo: (beach, rng) => { const t = rng.pick([180, 360]); return { kind: 'aereo', target: t, unit: '°', text: t === 180 ? 'Complete um aéreo reverse' : 'Gire 360° no ar e pouse' }; },
  velocidade: (beach, rng) => { const t = 36 + beach.vel * 3 + rng.int(0, 2) * 2; return { kind: 'velocidade', target: t, unit: 'km/h', text: `Passe de ${t} km/h` }; },
};
const GOALS_BY_ARCH = {
  tubo: ['tubo', 'tubo', 'nota', 'pontos'], laje: ['tubo', 'nota', 'velocidade', 'pontos'],
  parede: ['combo', 'nota', 'pontos', 'aereo'], beach: ['aereo', 'pontos', 'nota', 'combo'],
  escola: ['combo', 'pontos', 'velocidade'],
};

export function goalValue(goal, w) {
  switch (goal.kind) {
    case 'pontos': return w.points || 0;
    case 'nota': return w.nota || 0;
    case 'tubo': return w.tubeClean || 0;
    case 'combo': return w.bestCombo ? w.bestCombo.count : 0;
    case 'aereo': return w.maxSpin || 0;
    case 'velocidade': return Math.round(w.maxSpeed || 0);
    default: return 0;
  }
}

/** O desafio de um dia: praia, condições, semente da onda e meta — iguais para todo mundo. */
export function dailyChallenge(key = dayKey()) {
  const rng = new RNG(hashSeed(`desafio|${key}`));
  const beach = rng.pick(BEACHES);
  const conditions = conditionsOfTheDay(beach, key);
  if (beach.leftShare >= 0.6) conditions.side = 'esquerda';
  else if (beach.leftShare <= 0.4) conditions.side = 'direita';
  else conditions.side = rng.chance(0.5) ? 'esquerda' : 'direita';
  // Mar de maral não entuba: troca a meta de tubo por outra.
  let kinds = GOALS_BY_ARCH[beach.archetype];
  if (conditions.wind === 'maral') kinds = kinds.filter((k) => k !== 'tubo').concat('aereo');
  const goal = GOALS[rng.pick(kinds)](beach, rng);
  return { key, dateText: dayText(key), beachId: beach.id, conditions, seed: hashSeed(`onda-do-dia|${key}`), goal, rules: goal.kind === 'nota' ? 'competitivo' : 'arcade' };
}

/** Estado salvo do desafio do dia, novo. `last` é o último dia cumprido (o bônus só anda para a frente). */
export function newDaily() { return { streak: 0, last: null, best: {} }; }

/** Estado do desafio vindo do armazenamento: sempre devolve um estado válido. Nunca lança. */
export function sanitizeDaily(d) {
  const out = newDaily();
  if (!isPlain(d)) return out;
  out.streak = intIn(d.streak, 0, 99999, 0);
  out.last = isDayKey(d.last) ? d.last : null;
  if (isPlain(d.best)) {
    for (const k of Object.keys(d.best).filter(isDayKey).sort().slice(-14)) {
      const e = d.best[k];
      if (isPlain(e)) out.best[k] = { value: Number.isFinite(e.value) && e.value > 0 ? e.value : 0, done: e.done === true };
    }
  }
  if (!out.last) out.streak = 0;
  return out;
}

/**
 * Atualiza o estado salvo do desafio com uma tentativa. Devolve { done, improved, firstTime }.
 * `firstTime` (é ele que paga o bônus) só é verdadeiro UMA vez por dia, na tentativa que cumpre a meta,
 * e só se o dia vem depois do último dia cumprido: melhorar a marca não paga de novo, e voltar o relógio
 * do aparelho para um dia que já passou não paga nem mexe na sequência.
 */
export function submitDaily(state, challenge, w) {
  const v = goalValue(challenge.goal, w);
  const entry = state.best[challenge.key] || (state.best[challenge.key] = { value: 0, done: false });
  const improved = v > entry.value;
  if (improved) entry.value = v;
  const done = v >= challenge.goal.target;
  let firstTime = false;
  if (done && !entry.done) {
    entry.done = true;
    if (!state.last || challenge.key > state.last) {
      firstTime = true;
      state.streak = state.last && isYesterday(state.last, challenge.key) ? state.streak + 1 : 1;
      state.last = challenge.key;
    }
  }
  // Guarda só os últimos dias.
  const keys = Object.keys(state.best).sort();
  while (keys.length > 14) delete state.best[keys.shift()];
  return { done, improved, firstTime };
}
function isYesterday(prev, cur) {
  const a = new Date(`${prev}T12:00:00`), b = new Date(`${cur}T12:00:00`);
  return Math.round((b - a) / 86400000) === 1;
}

export function dailyView(state, challenge) {
  const entry = state.best[challenge.key];
  const stale = state.last && !isYesterday(state.last, challenge.key) && state.last !== challenge.key;
  const done = !!(entry && entry.done);
  // O relógio do aparelho está num dia anterior ao último desafio cumprido: dá para jogar, mas não vale bônus.
  const past = !!state.last && challenge.key < state.last;
  return {
    dateText: challenge.dateText, beach: BEACH_BY_ID[challenge.beachId], conditions: challenge.conditions,
    goal: challenge.goal, best: entry ? entry.value : 0, done, streak: stale ? 0 : state.streak,
    bonusAvailable: !done && !past,
    note: past ? 'A data do aparelho está antes do último desafio cumprido: este dia não vale bônus.' : null,
  };
}
