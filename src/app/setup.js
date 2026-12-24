// Fábrica de ondas: o único lugar que traduz "praia + condições + surfista + prancha" numa simulação.
// A partida ao vivo e o replay passam pelo mesmo caminho; é isso que garante que o replay repete a onda.
import { RNG, hashSeed } from '../core/rng.js';
import { makeWaveSpec } from '../sim/wave.js';
import { Ride } from '../sim/ride.js';
import { BEACH_BY_ID, waveParams, pickSide } from '../data/beaches.js';
import { BOARD_BY_ID } from '../data/boards.js';
import { SURFER_BY_ID } from '../data/surfers.js';
import { DIFFICULTY_BY_ID } from '../data/levels.js';
import { effectiveSurfer } from './profile.js';

/** Muda quando a simulação muda de comportamento: replays gravados em outra versão são descartados. */
export const SIM_VERSION = 2;

/**
 * Descrição completa e serializável de uma onda.
 * @typedef {object} WaveMeta
 * @property {number} v @property {string} beachId @property {object} cond @property {number} side
 * @property {number} seed @property {string} surferId @property {string} boardId @property {number} growth
 * @property {string} difficulty @property {'arcade'|'competitivo'} rules
 * @property {string[]} [script] roteiro de seções da onda (só as lições usam): a primeira é a parede da largada,
 *   as outras entram na ordem. Faz parte da descrição para o replay refazer a MESMA onda.
 */

/** Monta a descrição de uma onda nova. `seed` decide a onda e também o lado, quando o lado é 'auto'. */
export function newWaveMeta({ beachId, cond, seed, profile, rules, surferId, boardId, difficulty, script }) {
  const beach = BEACH_BY_ID[beachId];
  const side = pickSide(beach, cond, new RNG(hashSeed(`lado|${seed}`)));
  const meta = {
    v: SIM_VERSION, beachId, cond: { ...cond }, side, seed,
    surferId: surferId ?? profile.surferId, boardId: boardId ?? profile.boardId, growth: profile.growth,
    difficulty: difficulty ?? profile.settings.difficulty, rules,
  };
  if (Array.isArray(script) && script.length) meta.script = script.slice();
  return meta;
}

/** Atributo 0..1 do cadastro → multiplicador da física em torno de 1 (0,5 = neutro). */
const mulBoard = (v) => 0.70 + 0.60 * v;
const mulSurfer = (v) => 0.9 + 0.2 * v;
// Velocidade pesa muito mais que o resto (uma prancha 12% mais rápida passa seções que as outras perdem):
// faixa estreita, ±6% na prancha e ±3% no surfista.
const speedBoard = (v) => 0.94 + 0.12 * v;
const speedSurfer = (v) => 0.97 + 0.06 * v;

/** Prancha do cadastro → multiplicadores que a simulação entende. */
export function boardPhysics(board) {
  const s = board.stats;
  return { speed: speedBoard(s.drive), turn: mulBoard(s.solto), air: mulBoard(s.pop), stability: mulBoard(s.firmeza), grip: mulBoard(s.borda) };
}

/** Surfista do cadastro (já com a evolução somada) → multiplicadores e base. */
export function surferPhysics(surfer) {
  const s = surfer.stats;
  return {
    speed: speedSurfer(s.linha), turn: mulSurfer(s.borda), air: mulSurfer(s.aereo), stability: mulSurfer(s.base),
    grip: mulSurfer((s.borda + s.tubo) / 2), tube: mulSurfer(s.tubo), stance: surfer.stance,
  };
}

/** Cria a simulação descrita por `meta`. Determinístico. */
export function buildRide(meta) {
  const beach = BEACH_BY_ID[meta.beachId];
  const params = waveParams(beach, meta.cond);
  if (Array.isArray(meta.script) && meta.script.length) params.script = meta.script;
  const spec = makeWaveSpec(params, meta.seed);
  const surfer = effectiveSurfer(SURFER_BY_ID[meta.surferId], meta.growth);
  const board = BOARD_BY_ID[meta.boardId];
  const ride = new Ride({
    wave: spec, seed: meta.seed, side: meta.side,
    board: boardPhysics(board), surfer: surferPhysics(surfer), rules: meta.rules, assist: DIFFICULTY_BY_ID[meta.difficulty].assist,
  });
  ride.meta = meta;                 // quem desenha precisa saber quem está na água (aparência, prancha)
  ride.look = { surfer, board };
  return ride;
}
