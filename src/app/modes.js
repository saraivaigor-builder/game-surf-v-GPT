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

  /** Classificação atual (jogador marcado com me: true). */
  standings() {
    const rows = [{ ...this.me, me: true }, ...this.rivals].map((r) => ({ name: r.name, me: !!r.me, waves: r.waves, ...bestTwo(r.waves) }));
    rows.sort((a, b) => b.total - a.total || b.best[0] - a.best[0] || (a.me ? 1 : -1));
    rows.forEach((r, i) => { r.pos = i + 1; });
    return rows;
  }

  /** Nota mínima na próxima onda para entrar na zona de classificação, ou null se já está nela. */
  need() {
    if (this.finished) return null;
    const rows = this.standings();
    const mine = rows.find((r) => r.me);
    if (mine.pos <= this.advance) return null;
    const target = rows.filter((r) => !r.me)[this.advance - 1].total;
    // A onda nova soma com a melhor nota atual (seja ela a maior ou a segunda do par).
    const n = Math.round((target - mine.best[0] + 0.01) * 100) / 100;
    return n > 10 ? null : Math.max(0.01, n);
  }

  view() {
    const rows = this.standings();
    const mine = rows.find((r) => r.me);
    return {
      title: this.title, wavesLeft: this.wavesLeft, wavesTotal: this.wavesTotal,
      me: { name: mine.name, waves: mine.waves, best: mine.best, total: mine.total, pos: mine.pos },
      rivals: rows.filter((r) => !r.me).map((r) => ({ name: r.name, waves: r.waves, best: r.best, total: r.total, pos: r.pos })),
      need: this.need(), finished: this.finished, placing: mine.pos, advanced: this.finished ? mine.pos <= this.advance : null,
    };
  }
}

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

export function newChampionship(season, difficulty) {
  return { season, difficulty, stage: 0, round: 0, results: [], done: false };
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

/** Aplica o resultado de uma bateria ao campeonato. Devolve { stageDone, placing, champion }. */
export function advanceChampionship(champ, heatView) {
  const round = ROUNDS[champ.round];
  const out = { stageDone: false, placing: null, seasonDone: false };
  if (heatView.advanced && champ.round < ROUNDS.length - 1) { champ.round++; return out; }
  const placing = heatView.advanced ? 1 : round.placeIfOut;
  champ.results.push({ stage: champ.stage, placing, points: PLACE_POINTS[placing] });
  out.stageDone = true; out.placing = placing;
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
  };
}

// ───────────────────────────── desafio do dia ─────────────────────────────

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Chave do dia no fuso do jogador: 'AAAA-MM-DD'. */
export function dayKey(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
export function dayText(key) { const [, m, d] = key.split('-').map(Number); return `${d} de ${MONTHS[m - 1]}`; }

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

/** Atualiza o estado salvo do desafio com uma tentativa. Devolve { done, improved }. */
export function submitDaily(state, challenge, w) {
  const v = goalValue(challenge.goal, w);
  const entry = state.best[challenge.key] || (state.best[challenge.key] = { value: 0, done: false });
  const improved = v > entry.value;
  if (improved) entry.value = v;
  const done = v >= challenge.goal.target;
  if (done && !entry.done) {
    entry.done = true;
    state.streak = state.last && isYesterday(state.last, challenge.key) ? state.streak + 1 : 1;
    state.last = challenge.key;
  }
  // Guarda só os últimos dias.
  const keys = Object.keys(state.best).sort();
  while (keys.length > 14) delete state.best[keys.shift()];
  return { done, improved, firstTime: done && improved };
}
function isYesterday(prev, cur) {
  const a = new Date(`${prev}T12:00:00`), b = new Date(`${cur}T12:00:00`);
  return Math.round((b - a) / 86400000) === 1;
}

export function dailyView(state, challenge) {
  const entry = state.best[challenge.key];
  const stale = state.last && !isYesterday(state.last, challenge.key) && state.last !== challenge.key;
  return {
    dateText: challenge.dateText, beach: BEACH_BY_ID[challenge.beachId], conditions: challenge.conditions,
    goal: challenge.goal, best: entry ? entry.value : 0, done: !!(entry && entry.done), streak: stale ? 0 : state.streak,
  };
}
