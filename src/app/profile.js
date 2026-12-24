// Perfil do jogador: ajustes, nível, recordes, melhores ondas, campeonato e desafio diário.
// Único módulo que persiste estado (via core/storage.js, que nunca lança).
//
// O que vem do armazenamento NÃO é confiável: pode ser de outra versão, ter sido cortado pela metade
// ou editado à mão. `sanitizeProfile` valida e repara campo a campo, sem lançar, e o resto do jogo
// só enxerga o perfil já reparado. Um campo estragado volta ao padrão; os outros ficam como estavam.
import { storage } from '../core/storage.js';
import { clamp } from '../core/math.js';
import { BEACH_BY_ID, DEFAULT_BEACH, SIZES, WINDS, TIDES, HOURS, defaultConditions } from '../data/beaches.js';
import { BOARDS, BOARD_BY_ID, DEFAULT_BOARD } from '../data/boards.js';
import { SURFERS, SURFER_BY_ID, DEFAULT_SURFER } from '../data/surfers.js';
import { DEFAULT_DIFFICULTY, DEFAULT_SCHEME, DIFFICULTY_BY_ID, GRIPS, MAX_LEVEL, SCHEMES, xpForLevel } from '../data/levels.js';
import { isDayKey, newDaily, sanitizeChampionship, sanitizeDaily } from './modes.js';

export const TITLES = [
  [1, 'Prego'], [3, 'Fim de semana'], [5, 'Local'], [8, 'Competidor'],
  [11, 'Fera'], [14, 'Profissional'], [17, 'Elite'], [20, 'Lenda'],
];

export const DEFAULT_SETTINGS = {
  scheme: DEFAULT_SCHEME, grip: 'livre', lefty: false, invertY: false, sensitivity: 1,
  difficulty: DEFAULT_DIFFICULTY,
  volMusic: 0.6, volSfx: 0.9, volAmbience: 0.8, track: 'auto',
  quality: 'auto', haptics: true, cameraShake: true,
};

const MAX_BEST_WAVES = 6;
const QUALITIES = ['auto', 'alta', 'media', 'baixa'];
const SIDE_IDS = ['auto', 'esquerda', 'direita'];
const ids = (list) => list.map((x) => x.id);
const COND_VALUES = { size: ids(SIZES), wind: ids(WINDS), tide: ids(TIDES), hour: ids(HOURS), side: SIDE_IDS };

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, lo, hi, fb) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fb);
const int = (v, lo, hi, fb) => (typeof v === 'number' && Number.isFinite(v) ? clamp(Math.trunc(v), lo, hi) : fb);
const oneOf = (v, list, fb) => (list.includes(v) ? v : fb);

/** Valor aceito para um ajuste, ou `undefined` se o valor não serve (o ajuste fica como está). */
export function validSetting(key, value) {
  switch (key) {
    case 'scheme': return oneOf(value, ids(SCHEMES), undefined);
    case 'grip': return oneOf(value, ids(GRIPS), undefined);
    case 'difficulty': return DIFFICULTY_BY_ID[value] ? value : undefined;
    case 'quality': return oneOf(value, QUALITIES, undefined);
    case 'lefty': case 'invertY': case 'haptics': case 'cameraShake': return typeof value === 'boolean' ? value : undefined;
    case 'sensitivity': return num(value, 0.4, 2.5, undefined);
    case 'volMusic': case 'volSfx': case 'volAmbience': return num(value, 0, 1, undefined);
    case 'track': return typeof value === 'string' && value.length > 0 && value.length <= 48 ? value : undefined;
    default: return undefined;
  }
}

function sanitizeSettings(raw) {
  const out = { ...DEFAULT_SETTINGS };
  if (!isPlain(raw)) return out;
  for (const k of Object.keys(DEFAULT_SETTINGS)) { const v = validSetting(k, raw[k]); if (v !== undefined) out[k] = v; }
  return out;
}

function sanitizeConditions(raw) {
  const out = {};
  if (!isPlain(raw)) return out;
  for (const id of Object.keys(raw)) {
    const c = raw[id];
    if (!BEACH_BY_ID[id] || !isPlain(c)) continue;
    const ok = {};
    for (const k of Object.keys(COND_VALUES)) if (COND_VALUES[k].includes(c[k])) ok[k] = c[k];
    out[id] = ok;                                // o que faltar vem do padrão da praia em conditionsFor()
  }
  return out;
}

function sanitizeRecords(raw) {
  const out = {};
  if (!isPlain(raw)) return out;
  for (const id of Object.keys(raw)) {
    const r = raw[id];
    if (!BEACH_BY_ID[id] || !isPlain(r)) continue;
    out[id] = {
      arcade: Math.round(num(r.arcade, 0, 9999999, 0)), nota: num(r.nota, 0, 10, 0), tube: num(r.tube, 0, 600, 0),
      speed: num(r.speed, 0, 999, 0), date: isDayKey(r.date) ? r.date : null,
    };
  }
  return out;
}

/** Descrição de onda de um replay salvo: só passa se `buildRide` consegue refazer a onda com ela. */
function validMeta(m) {
  return isPlain(m) && Number.isFinite(m.v) && !!BEACH_BY_ID[m.beachId] && isPlain(m.cond)
    && (m.side === 1 || m.side === -1) && Number.isFinite(m.seed)
    && !!SURFER_BY_ID[m.surferId] && !!BOARD_BY_ID[m.boardId] && Number.isFinite(m.growth)
    && !!DIFFICULTY_BY_ID[m.difficulty] && (m.rules === 'arcade' || m.rules === 'competitivo')
    && (m.script === undefined || (Array.isArray(m.script) && m.script.every((k) => typeof k === 'string')));
}

function sanitizeBestWaves(raw) {
  const out = [], used = new Set();
  if (!Array.isArray(raw)) return out;
  for (const e of raw) {
    if (!isPlain(e) || !BEACH_BY_ID[e.beachId] || !(num(e.points, 1, 9999999, 0) > 0)) continue;
    // Melhor onda sem replay que rode não serve para nada na lista: sai (o recorde da praia fica em `records`).
    if (!isPlain(e.replay) || typeof e.replay.log !== 'string' || !validMeta(e.replay.meta) || e.replay.meta.beachId !== e.beachId) continue;
    const base = typeof e.id === 'string' && e.id ? e.id : `${e.beachId}-${e.replay.meta.seed}`;
    let id = base;
    for (let k = 2; used.has(id); k++) id = `${base}~${k}`;          // ids repetidos de versões antigas
    used.add(id);
    out.push({
      id, beachId: e.beachId, points: Math.round(e.points), nota: typeof e.nota === 'number' && Number.isFinite(e.nota) ? clamp(e.nota, 0, 10) : null,
      date: isDayKey(e.date) ? e.date : null,
      tricks: (Array.isArray(e.tricks) ? e.tricks : []).filter((t) => typeof t === 'string').slice(0, 6),
      replay: { meta: e.replay.meta, log: e.replay.log },
    });
  }
  out.sort((a, b) => b.points - a.points);
  const per = {};
  return out.filter((e) => (per[e.beachId] = (per[e.beachId] || 0) + 1) <= 2).slice(0, MAX_BEST_WAVES);
}

function sanitizeStats(raw) {
  const out = { waves: 0, wipeouts: 0, tubeTime: 0, tricks: {} };
  if (!isPlain(raw)) return out;
  out.waves = int(raw.waves, 0, 1e9, 0); out.wipeouts = int(raw.wipeouts, 0, 1e9, 0); out.tubeTime = num(raw.tubeTime, 0, 1e9, 0);
  if (isPlain(raw.tricks)) for (const k of Object.keys(raw.tricks).slice(0, 64)) { const n = int(raw.tricks[k], 0, 1e9, 0); if (n > 0) out.tricks[k] = n; }
  return out;
}

function sanitizeLessons(raw) {
  const out = {};
  if (!isPlain(raw)) return out;
  for (const k of Object.keys(raw).slice(0, 64)) { const n = int(raw[k], 0, 3, 0); if (n > 0) out[k] = n; }
  return out;
}

function sanitizeSeen(raw) {
  const out = {};
  if (!isPlain(raw)) return out;
  for (const k of Object.keys(raw).slice(0, 64)) {
    const v = raw[k];
    if (typeof v === 'boolean') out[k] = v; else if (typeof v === 'number' && Number.isFinite(v)) out[k] = clamp(Math.trunc(v), 0, 9999);
  }
  return out;
}

/**
 * Perfil válido a partir de QUALQUER valor (o que estiver salvo, inclusive lixo). Nunca lança.
 * Devolve um objeto novo com todos os campos do perfil no formato certo.
 */
export function sanitizeProfile(raw) {
  const d = isPlain(raw) ? raw : {};
  const settings = sanitizeSettings(d.settings);
  let level = int(d.level, 1, MAX_LEVEL, 1);
  let xp = Math.round(num(d.xp, 0, 1e7, 0));
  // XP acima do que cabe no nível (save antigo, valor editado): sobe de nível em vez de guardar barra estourada.
  while (level < MAX_LEVEL && xp >= xpForLevel(level)) { xp -= xpForLevel(level); level++; }
  if (level >= MAX_LEVEL) xp = Math.min(xp, 999999);
  const boardOk = (id) => !!BOARD_BY_ID[id] && level >= BOARD_BY_ID[id].unlock.level;
  return {
    settings, xp, level,
    surferId: SURFER_BY_ID[d.surferId] ? d.surferId : DEFAULT_SURFER,
    boardId: boardOk(d.boardId) ? d.boardId : DEFAULT_BOARD,
    beachId: BEACH_BY_ID[d.beachId] ? d.beachId : DEFAULT_BEACH,
    conditions: sanitizeConditions(d.conditions),
    records: sanitizeRecords(d.records),
    bestWaves: sanitizeBestWaves(d.bestWaves),
    lessons: sanitizeLessons(d.lessons),
    champ: sanitizeChampionship(d.champ, settings.difficulty),
    daily: sanitizeDaily(d.daily),
    stats: sanitizeStats(d.stats),
    seen: sanitizeSeen(d.seen),
    seq: int(d.seq, 0, 1e9, 0),
  };
}

export class Profile {
  /** @param {*} [data] dados salvos (padrão: o que está no armazenamento). Qualquer valor é aceito e reparado. */
  constructor(data = storage.all()) {
    /** Chamado quando uma gravação falha (armazenamento cheio ou indisponível). O jogo avisa o jogador. */
    this.onSaveFail = null;
    /** Resultado da última gravação: null (ainda não gravou), true ou false. */
    this.saved = null;
    this._load(data);
  }

  _load(data) {
    const p = sanitizeProfile(data);
    this.settings = p.settings;
    this.xp = p.xp; this.level = p.level;
    this.surferId = p.surferId; this.boardId = p.boardId; this.beachId = p.beachId;
    this.conditions = p.conditions;                // por praia
    this.records = p.records;                      // por praia: { arcade, nota, tube, speed, date }
    this.bestWaves = p.bestWaves;
    this.lessons = p.lessons;                      // id → estrelas
    this.champ = p.champ;
    this.daily = p.daily;
    this.stats = p.stats;
    this.seen = p.seen;                            // dicas já mostradas
    this.seq = p.seq;                              // contador que dá id único às melhores ondas
  }

  /** Grava o perfil. Devolve true se o navegador guardou; false se o jogo segue só em memória. */
  save() {
    const m = storage.all();
    Object.assign(m, {
      settings: this.settings, xp: this.xp, level: this.level, surferId: this.surferId, boardId: this.boardId,
      beachId: this.beachId, conditions: this.conditions, records: this.records, bestWaves: this.bestWaves,
      lessons: this.lessons, champ: this.champ, daily: this.daily, stats: this.stats, seen: this.seen, seq: this.seq,
    });
    this.saved = storage.flush();
    if (!this.saved && this.onSaveFail) this.onSaveFail();
    return this.saved;
  }

  /** O armazenamento do navegador não existe ou não deixa ler (modo privado, navegador interno). */
  get storageDown() { return storage.loaded === 'indisponivel'; }
  /** O save existia mas estava ilegível e foi trocado por um perfil novo. */
  get storageRepaired() { return storage.loaded === 'ilegivel'; }

  reset() {
    storage.reset();
    this._load({});
    return this.save();
  }

  // ───────────── seleção ─────────────
  get beach() { return BEACH_BY_ID[this.beachId] || BEACH_BY_ID[DEFAULT_BEACH]; }
  get surfer() { return SURFER_BY_ID[this.surferId] || SURFER_BY_ID[DEFAULT_SURFER]; }
  get board() { return BOARD_BY_ID[this.boardId] || BOARD_BY_ID[DEFAULT_BOARD]; }
  get difficulty() { return DIFFICULTY_BY_ID[this.settings.difficulty] || DIFFICULTY_BY_ID[DEFAULT_DIFFICULTY]; }

  conditionsFor(beachId) {
    const b = BEACH_BY_ID[beachId] || this.beach;
    const saved = isPlain(this.conditions) && isPlain(this.conditions[b.id]) ? this.conditions[b.id] : {};
    const c = defaultConditions(b);
    for (const k of Object.keys(COND_VALUES)) if (COND_VALUES[k].includes(saved[k])) c[k] = saved[k];
    if (!b.tides.includes(c.tide)) c.tide = b.bestTide;
    if (!b.hours.includes(c.hour)) c.hour = b.bestHour;
    if (c.side === 'esquerda' && b.leftShare < 0.06) c.side = 'auto';
    if (c.side === 'direita' && b.leftShare > 0.94) c.side = 'auto';
    return c;
  }
  setCondition(beachId, key, value) {
    if (!BEACH_BY_ID[beachId] || !COND_VALUES[key] || !COND_VALUES[key].includes(value)) return;
    if (!isPlain(this.conditions)) this.conditions = {};
    this.conditions[beachId] = { ...this.conditionsFor(beachId), [key]: value };
    this.save();
  }
  /** Muda um ajuste. Valor fora do formato é ignorado (o ajuste fica como estava). */
  setSetting(key, value) {
    if (!(key in DEFAULT_SETTINGS)) return;
    const v = validSetting(key, value);
    if (v === undefined) return;
    this.settings[key] = v; this.save();
  }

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
    const out = { gained: Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0, level: this.level, levelUp: false, unlocked: [] };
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
   * Registra uma onda. Devolve true se bateu o recorde da praia.
   * @param {object} w resultado da onda (WaveResult + contexto)
   */
  recordWave(beachId, w, replay) {
    if (!isPlain(this.records)) this.records = {};
    if (!isPlain(this.stats) || !isPlain(this.stats.tricks)) this.stats = sanitizeStats(this.stats);
    if (!Array.isArray(this.bestWaves)) this.bestWaves = [];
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
      // A mesma onda surfada do mesmo jeito (semente fixa do desafio, mesmos comandos) é a mesma entrada:
      // não ocupa duas vagas na lista.
      const same = this.bestWaves.find((e) => e && e.beachId === beachId && e.replay && e.replay.log === replay.log
        && e.replay.meta && e.replay.meta.seed === replay.meta.seed && e.replay.meta.side === replay.meta.side);
      if (!same) {
        this.seq = (this.seq | 0) + 1;
        // id único: duas ondas na mesma semente e no mesmo dia (desafio do dia, bateria) não podem dividir o id
        const entry = { id: `${beachId}-${w.seed}-${w.date}-${this.seq}`, beachId, points: w.points, nota: w.nota ?? null, date: w.date, tricks: (w.tricks || []).slice(0, 6).map((t) => t.name), replay };
        this.bestWaves.push(entry);
        this.bestWaves.sort((a, b) => b.points - a.points);
        // No máximo duas ondas por praia, para a lista não virar um pico só.
        const per = {};
        this.bestWaves = this.bestWaves.filter((e) => (per[e.beachId] = (per[e.beachId] || 0) + 1) <= 2).slice(0, MAX_BEST_WAVES);
      }
    }
    return newRecord;
  }

  recordView(beachId) { const r = isPlain(this.records) ? this.records[beachId] : null; return r && (r.arcade || r.nota) ? r : null; }
}

/** Atributos efetivos do surfista (0..1,2) já com a evolução do perfil. */
export function effectiveSurfer(surfer, growth) {
  const stats = {};
  for (const k in surfer.stats) stats[k] = surfer.stats[k] + growth;
  return { ...surfer, stats };
}

export { SURFERS, BOARDS, newDaily };
