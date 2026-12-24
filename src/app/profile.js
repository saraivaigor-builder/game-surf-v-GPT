// Perfil do jogador: ajustes, nível, recordes, melhores ondas, campeonato e desafio diário.
// Único módulo que persiste estado (via core/storage.js, que nunca lança).
import { storage } from '../core/storage.js';
import { clamp } from '../core/math.js';
import { BEACH_BY_ID, DEFAULT_BEACH, defaultConditions } from '../data/beaches.js';
import { BOARDS, BOARD_BY_ID, DEFAULT_BOARD } from '../data/boards.js';
import { SURFERS, SURFER_BY_ID, DEFAULT_SURFER } from '../data/surfers.js';
import { DEFAULT_DIFFICULTY, DEFAULT_SCHEME, DIFFICULTY_BY_ID, MAX_LEVEL, xpForLevel } from '../data/levels.js';

export const TITLES = [
  [1, 'Prego'], [3, 'Fim de semana'], [5, 'Local'], [8, 'Competidor'],
  [11, 'Fera'], [14, 'Profissional'], [17, 'Elite'], [20, 'Lenda'],
];

const DEFAULT_SETTINGS = {
  scheme: DEFAULT_SCHEME, grip: 'livre', lefty: false, invertY: false, sensitivity: 1,
  difficulty: DEFAULT_DIFFICULTY,
  volMusic: 0.6, volSfx: 0.9, volAmbience: 0.8, track: 'auto',
  quality: 'auto', haptics: true, cameraShake: true,
};

const MAX_BEST_WAVES = 6;

export class Profile {
  constructor() {
    const d = storage.all();
    this.settings = { ...DEFAULT_SETTINGS, ...(d.settings || {}) };
    this.xp = Math.max(0, d.xp | 0);
    this.level = clamp(d.level | 0 || 1, 1, MAX_LEVEL);
    this.surferId = SURFER_BY_ID[d.surferId] ? d.surferId : DEFAULT_SURFER;
    this.boardId = BOARD_BY_ID[d.boardId] ? d.boardId : DEFAULT_BOARD;
    this.beachId = BEACH_BY_ID[d.beachId] ? d.beachId : DEFAULT_BEACH;
    this.conditions = d.conditions || {};          // por praia
    this.records = d.records || {};                // por praia: { arcade, nota, tube, speed, date }
    this.bestWaves = Array.isArray(d.bestWaves) ? d.bestWaves : [];
    this.lessons = d.lessons || {};                // id → estrelas
    this.champ = d.champ || null;
    this.daily = d.daily || { streak: 0, last: null, best: {} };
    this.stats = d.stats || { waves: 0, wipeouts: 0, tubeTime: 0, tricks: {} };
    this.seen = d.seen || {};                      // dicas já mostradas
    if (!DIFFICULTY_BY_ID[this.settings.difficulty]) this.settings.difficulty = DEFAULT_DIFFICULTY;
    if (!this.boardUnlocked(this.boardId)) this.boardId = DEFAULT_BOARD;
  }

  save() {
    const m = storage.all();
    Object.assign(m, {
      settings: this.settings, xp: this.xp, level: this.level, surferId: this.surferId, boardId: this.boardId,
      beachId: this.beachId, conditions: this.conditions, records: this.records, bestWaves: this.bestWaves,
      lessons: this.lessons, champ: this.champ, daily: this.daily, stats: this.stats, seen: this.seen,
    });
    storage.flush();
  }

  reset() { storage.reset(); Object.assign(this, new Profile()); }

  // ───────────── seleção ─────────────
  get beach() { return BEACH_BY_ID[this.beachId]; }
  get surfer() { return SURFER_BY_ID[this.surferId]; }
  get board() { return BOARD_BY_ID[this.boardId]; }
  get difficulty() { return DIFFICULTY_BY_ID[this.settings.difficulty]; }

  conditionsFor(beachId) {
    const b = BEACH_BY_ID[beachId];
    const c = { ...defaultConditions(b), ...(this.conditions[beachId] || {}) };
    if (!b.tides.includes(c.tide)) c.tide = b.bestTide;
    if (!b.hours.includes(c.hour)) c.hour = b.bestHour;
    if (c.side === 'esquerda' && b.leftShare < 0.06) c.side = 'auto';
    if (c.side === 'direita' && b.leftShare > 0.94) c.side = 'auto';
    return c;
  }
  setCondition(beachId, key, value) {
    this.conditions[beachId] = { ...this.conditionsFor(beachId), [key]: value };
    this.save();
  }
  setSetting(key, value) { if (key in DEFAULT_SETTINGS) { this.settings[key] = value; this.save(); } }

  boardUnlocked(id) { const b = BOARD_BY_ID[id]; return !!b && this.level >= b.unlock.level; }

  // ───────────── nível ─────────────
  get title() { let t = TITLES[0][1]; for (const [lv, name] of TITLES) if (this.level >= lv) t = name; return t; }
  /** Bônus de atributo do surfista pela evolução (0 no nível 1, +0,2 no nível máximo). */
  get growth() { return 0.2 * (this.level - 1) / (MAX_LEVEL - 1); }

  view() {
    return { level: this.level, xp: this.xp, xpPrev: 0, xpNext: this.level >= MAX_LEVEL ? this.xp : xpForLevel(this.level), title: this.title };
  }

  /** Soma XP, sobe de nível e devolve o que foi liberado. */
  addXp(amount) {
    const out = { gained: Math.max(0, Math.round(amount)), level: this.level, levelUp: false, unlocked: [] };
    this.xp += out.gained;
    while (this.level < MAX_LEVEL && this.xp >= xpForLevel(this.level)) {
      this.xp -= xpForLevel(this.level);
      const oldTitle = this.title;
      this.level++;
      out.levelUp = true;
      for (const b of BOARDS) if (b.unlock.level === this.level) out.unlocked.push({ kind: 'prancha', name: b.name });
      if (this.title !== oldTitle) out.unlocked.push({ kind: 'titulo', name: this.title });
    }
    out.level = this.level;
    return out;
  }

  // ───────────── recordes e melhores ondas ─────────────
  /**
   * Registra uma onda. Devolve { newRecord, xp }.
   * @param {object} w resultado da onda (WaveResult + contexto)
   */
  recordWave(beachId, w, replay) {
    const r = this.records[beachId] || (this.records[beachId] = { arcade: 0, nota: 0, tube: 0, speed: 0, date: null });
    let newRecord = false;
    if (w.points > r.arcade) { r.arcade = w.points; newRecord = r.arcade > 0; r.date = w.date; }
    if ((w.nota ?? 0) > r.nota) { r.nota = w.nota; if (w.rules === 'competitivo') newRecord = true; r.date = w.date; }
    if (w.tubeTime > r.tube) r.tube = w.tubeTime;
    if (w.maxSpeed > r.speed) r.speed = w.maxSpeed;
    this.stats.waves++;
    if (w.wipeout) this.stats.wipeouts++;
    this.stats.tubeTime += w.tubeTime || 0;
    for (const t of w.tricks || []) this.stats.tricks[t.name] = (this.stats.tricks[t.name] || 0) + (t.count || 1);

    if (replay && w.points > 0) {
      const entry = { id: `${beachId}-${w.seed}-${w.date}`, beachId, points: w.points, nota: w.nota ?? null, date: w.date, tricks: (w.tricks || []).slice(0, 6).map((t) => t.name), replay };
      this.bestWaves.push(entry);
      this.bestWaves.sort((a, b) => b.points - a.points);
      // No máximo duas ondas por praia, para a lista não virar um pico só.
      const per = {};
      this.bestWaves = this.bestWaves.filter((e) => (per[e.beachId] = (per[e.beachId] || 0) + 1) <= 2).slice(0, MAX_BEST_WAVES);
    }
    return newRecord;
  }

  recordView(beachId) { const r = this.records[beachId]; return r && (r.arcade || r.nota) ? r : null; }
}

/** Atributos efetivos do surfista (0..1,2) já com a evolução do perfil. */
export function effectiveSurfer(surfer, growth) {
  const stats = {};
  for (const k in surfer.stats) stats[k] = surfer.stats[k] + growth;
  return { ...surfer, stats };
}

export { SURFERS, BOARDS };
