#!/usr/bin/env node
// MARÉ ALTA — roda um bot numa onda e imprime o resumo. Opcional: tabela de traço e SVG da trajetória.
//
//   node tools/simrun.mjs --bot pump --peak dev --seed 3 --assist 1
//   node tools/simrun.mjs --bot aereo --trace 12 --events
//   node tools/simrun.mjs --bot cutback --svg /tmp/cutback.svg
//   node tools/simrun.mjs --bot idle --set DRAG_QUAD=0.05 --set A_GRIP=20
//   node tools/simrun.mjs --all                (todos os bots, uma linha cada)
//
//   node tools/simrun.mjs --bot tubo --peak cavada --height 2.5 --hollow 0.9
//   node tools/simrun.mjs --bot variado --beach arpoador --size medio --assist 0.65 --tricks   (onda real do jogo + placar)
//   node tools/simrun.mjs --bot iniciante --beach maresias --human --all
//
// O SVG abre em qualquer navegador. Para virar PNG, um script .cjs de poucas linhas com require('playwright')
// (chromium.launch → page.setContent(svg) → page.screenshot); não instale nada para isso.

import { writeFileSync } from 'node:fs';
import { makeWaveSpec } from '../src/sim/wave.js';
import { Ride, DT } from '../src/sim/ride.js';
import { makeBot, BOTS } from '../src/sim/bots.js';
import { K, PEAKS } from '../src/sim/constants.js';
import { BEACH_BY_ID, defaultConditions, waveParams } from '../src/data/beaches.js';

/** Mãos humanas padrão das bancadas (docs/relatorios/pontuacao.md). */
export const HUMAN = { delayMs: 160, noiseDeg: 15, magNoise: 0.15, missRate: 0.15 };

/** Parâmetros de onda: pico de teste (`peak`) ou praia real do jogo (`beach` + `size`). */
export function waveFor({ peak = 'dev', beach, size = 'medio', cond, peakOverride } = {}) {
  if (beach) {
    const b = BEACH_BY_ID[beach];
    if (!b) throw new Error('praia desconhecida: ' + beach);
    return { ...waveParams(b, { ...defaultConditions(b), size, ...(cond || {}) }), ...(peakOverride || {}) };
  }
  return { ...(PEAKS[peak] || PEAKS.dev), ...(peakOverride || {}) };
}

const argv = process.argv.slice(2);
const opt = (name, def) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : def; };
const flag = (name) => argv.includes('--' + name);
const all = (name) => argv.flatMap((a, i) => (a === '--' + name ? [argv[i + 1]] : []));

for (const kv of all('set')) { const [k, v] = kv.split('='); if (!(k in K)) throw new Error('constante desconhecida: ' + k); K[k] = +v; }

export function runBot({ bot = 'idle', peak = 'dev', beach, size, cond, seed = 1, assist = 1, maxTime = 60, botOpts, human, peakOverride, trace = 0, record = false, board, surfer } = {}) {
  const p = waveFor({ peak, beach, size, cond, peakOverride });
  const spec = makeWaveSpec(p, seed);
  const ride = new Ride({ wave: spec, seed, assist, board, surfer });
  const bo = { ...(botOpts ?? (bot === 'random' || bot === 'aleatorio' ? { seed } : {})) };
  if (human) bo.human = { ...(human === true ? HUMAN : human), seed };
  const b = typeof bot === 'function' ? bot : makeBot(bot, bo);
  const events = [], samples = [], rows = [];
  const st = ride.state;
  let n = 0, faceN = 0, faceSum = 0, vsSum = 0;
  const maxSteps = Math.round(maxTime / DT);
  while (!ride.done && n < maxSteps) {
    const intent = b(st);
    ride.step(intent);
    for (const e of ride.drainEvents()) events.push(e);
    if (st.phase === 'face' || st.phase === 'drop') { faceN++; faceSum += st.speed; vsSum += st.vs; }
    if (record && n % 2 === 0) samples.push({ t: st.t, s: st.s, u: st.u, y: st.pos.y, z: st.pos.z, v: st.speed, ph: st.phase, cd: st.curlDist, bal: st.balance, phi: st.phi, foam: st.foam, cov: st.covered });
    if (trace && n % trace === 0) rows.push(`${st.t.toFixed(2).padStart(6)} ${st.phase.padEnd(7)} s${st.s.toFixed(1).padStart(6)} u${st.u.toFixed(2).padStart(5)} v${st.speed.toFixed(1).padStart(5)} vs${st.vs.toFixed(1).padStart(5)} vu${st.vu.toFixed(1).padStart(5)} hd${(st.heading * 57.3).toFixed(0).padStart(5)} bd${(st.boardHeading * 57.3).toFixed(0).padStart(5)} rail${st.rail.toFixed(2).padStart(6)} g${st.gforce.toFixed(1)} tr${st.turnRate.toFixed(1).padStart(5)} sl${st.slide.toFixed(1)} cd${st.curlDist.toFixed(1).padStart(6)} phi${st.phi.toFixed(2).padStart(6)} sig${st.sig.toFixed(2)} fm${st.foam.toFixed(1)} ${st.covered ? 'COV' : '   '} bal${st.balance.toFixed(2)} in(${intent.steerX.toFixed(1)},${intent.steerY.toFixed(1)}${intent.action ? ',A' : ''}) arm${st.armed}`);
    n++;
  }
  return { ride, spec, events, samples, rows, steps: n, faceAvg: faceN ? faceSum / faceN : 0, vsAvg: faceN ? vsSum / faceN : 0, faceTime: faceN * DT };
}

function summary(name, r) {
  const S = r.ride.stats, ev = r.events;
  const count = (t) => ev.filter((e) => e.type === t).length;
  const lands = ev.filter((e) => e.type === 'land');
  const good = lands.filter((e) => e.quality > 0);
  const tubes = ev.filter((e) => e.type === 'tubeOut');
  return `${name.padEnd(12)} t=${S.time.toFixed(1).padStart(5)}s linha=${S.distLine.toFixed(0).padStart(4)}m vMéd=${r.faceAvg.toFixed(2)} vsMéd=${r.vsAvg.toFixed(2)} vMáx=${S.maxSpeed.toFixed(1).padStart(5)} curvas=${count('turnEnd')} pumps=${count('pump')} lip=${count('lip')} ar=${good.length}/${count('launch')}${good.length ? ` (t ${good.map((e) => e.airTime.toFixed(2)).join(',')})` : ''} tubo=${tubes.map((e) => e.time.toFixed(1) + (e.clean ? '✓' : '✗')).join(',') || '-'} float=${count('floaterOut')} fim=${S.end}${S.wipeout ? '/' + S.wipeout : ''} | pontos=${r.ride.score.points} nota=${r.ride.score.nota.toFixed(2)} manobras=${r.ride.score.tricks.length}`;
}

function svg(r, title) {
  const sm = r.samples; if (!sm.length) return '';
  const H0 = r.ride.wave.H0;
  const s0 = Math.min(...sm.map((p) => p.s)) - 3, s1 = Math.max(...sm.map((p) => p.s)) + 3;
  const W = 1600, pad = 46, h1 = 300, h2 = 150, gap = 40;
  const sx = (s) => pad + ((s - s0) / (s1 - s0)) * (W - 2 * pad);
  const uOf = (p) => (p.ph === 'air' || p.ph === 'floater' || p.ph === 'wipeout' ? Math.min(2.2, 1 + Math.max(0, p.y - H0) / H0) : p.u);
  const uy = (u) => pad + (1 - (u + 1) / 3.2) * h1;
  const col = (v) => { const k = Math.max(0, Math.min(1, v / 14)); const hue = 240 - 240 * k; return `hsl(${hue.toFixed(0)} 85% 45%)`; };
  let o = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${pad * 2 + h1 + gap + h2 * 2 + gap}" font-family="monospace" font-size="11">`;
  o += `<rect width="100%" height="100%" fill="#fbfaf6"/>`;
  o += `<text x="${pad}" y="18" font-size="14">${title}</text>`;
  for (const [u, lab] of [[-1, 'flat'], [0, 'base u=0'], [0.5, 'meio'], [1, 'lábio u=1']]) o += `<line x1="${pad}" x2="${W - pad}" y1="${uy(u)}" y2="${uy(u)}" stroke="${u === 1 || u === 0 ? '#888' : '#ddd'}" stroke-dasharray="${u === 0.5 ? '3 4' : ''}"/><text x="4" y="${uy(u) + 4}" fill="#666">${lab}</text>`;
  for (let s = Math.ceil(s0 / 10) * 10; s <= s1; s += 10) o += `<line x1="${sx(s)}" x2="${sx(s)}" y1="${uy(2.2)}" y2="${uy(-1)}" stroke="#eee"/><text x="${sx(s) - 8}" y="${uy(-1) + 14}" fill="#666">${s}m</text>`;
  for (let i = 1; i < sm.length; i++) {
    const a = sm[i - 1], b = sm[i];
    o += `<line x1="${sx(a.s).toFixed(1)}" y1="${uy(uOf(a)).toFixed(1)}" x2="${sx(b.s).toFixed(1)}" y2="${uy(uOf(b)).toFixed(1)}" stroke="${col(b.v)}" stroke-width="${b.ph === 'air' ? 1.5 : b.cov ? 4.5 : 2.5}" ${b.foam > 0.35 ? 'stroke-dasharray="2 2"' : ''}/>`;
  }
  let lastT = -1;
  for (const p of sm) { if (Math.floor(p.t) > lastT) { lastT = Math.floor(p.t); o += `<circle cx="${sx(p.s)}" cy="${uy(uOf(p))}" r="2.2" fill="#000"/><text x="${sx(p.s) + 3}" y="${uy(uOf(p)) - 4}" fill="#333">${lastT}s</text>`; } }
  const mark = { launch: ['#d21', '▲'], land: ['#d21', '▼'], tubeIn: ['#06a', '◖'], tubeOut: ['#06a', '◗'], floaterIn: ['#a60', '⤴'], floaterOut: ['#a60', '⤵'], wipeout: ['#000', '✖'], lip: ['#909', '✸'], pump: ['#090', '+'], turnEnd: ['#555', '↻'], end: ['#000', '■'] };
  let k = 0;
  for (const e of r.events) {
    const m = mark[e.type]; if (!m) continue;
    const p = sm.reduce((best, q) => (Math.abs(q.t - e.t) < Math.abs(best.t - e.t) ? q : best), sm[0]);
    const lab = e.type === 'land' ? `q${e.quality.toFixed(2)} ${e.airTime.toFixed(2)}s` : e.type === 'turnEnd' ? `${e.kind} ${e.angle.toFixed(0)}°` : e.type === 'wipeout' ? e.cause : e.type === 'end' ? e.reason : e.type === 'tubeOut' ? `${e.time.toFixed(1)}s${e.clean ? '✓' : '✗'}` : e.type === 'lip' ? `q${e.quality.toFixed(1)}` : '';
    o += `<text x="${sx(p.s) - 4}" y="${uy(uOf(p)) + 14 + (k++ % 3) * 10}" fill="${m[0]}" font-size="12">${m[1]}${lab}</text>`;
  }
  // séries no tempo
  const t0 = sm[0].t, t1 = sm[sm.length - 1].t, tx = (t) => pad + ((t - t0) / Math.max(0.1, t1 - t0)) * (W - 2 * pad);
  const series = (y0, hh, fn, lo, hi, color, label) => {
    let d = '';
    sm.forEach((p, i) => { d += `${i ? 'L' : 'M'}${tx(p.t).toFixed(1)} ${(y0 + hh - ((fn(p) - lo) / (hi - lo)) * hh).toFixed(1)}`; });
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.4"/><text x="${W - pad + 2}" y="${y0 + 12 + label[1] * 12}" fill="${color}">${label[0]}</text>`;
  };
  const yA = pad + h1 + gap, yB = yA + h2 + 20;
  o += `<rect x="${pad}" y="${yA}" width="${W - 2 * pad}" height="${h2}" fill="none" stroke="#ccc"/><rect x="${pad}" y="${yB}" width="${W - 2 * pad}" height="${h2}" fill="none" stroke="#ccc"/>`;
  for (let t = Math.ceil(t0); t <= t1; t++) o += `<line x1="${tx(t)}" x2="${tx(t)}" y1="${yA}" y2="${yB + h2}" stroke="#eee"/><text x="${tx(t) - 6}" y="${yB + h2 + 12}" fill="#666">${t}s</text>`;
  for (const v of [5, 10, 15]) o += `<line x1="${pad}" x2="${W - pad}" y1="${yA + h2 - (v / 16) * h2}" y2="${yA + h2 - (v / 16) * h2}" stroke="#eee"/><text x="${pad - 28}" y="${yA + h2 - (v / 16) * h2 + 4}" fill="#666">${v}m/s</text>`;
  o += series(yA, h2, (p) => p.v, 0, 16, '#c22', ['|V|', 0]);
  o += series(yB, h2, (p) => Math.max(-1, Math.min(1.4, uOf(p))), -1, 1.4, '#06a', ['u', 0]);
  o += series(yB, h2, (p) => Math.max(-10, Math.min(20, p.cd)), -10, 20, '#090', ['curlDist', 1]);
  o += series(yB, h2, (p) => p.bal, 0, 1, '#a60', ['equil.', 2]);
  o += '</svg>';
  return o;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const base = { peak: opt('peak', 'dev'), beach: opt('beach'), size: opt('size', 'medio'), human: flag('human'), seed: +opt('seed', 1), assist: +opt('assist', 1), maxTime: +opt('time', 60) };
  const over = {};
  for (const k of ['height', 'hollow', 'peel', 'length', 'power']) if (opt(k) !== undefined) over[k] = +opt(k);
  if (opt('ending')) over.ending = opt('ending');
  base.peakOverride = over;
  if (flag('all')) {
    for (const name of ['idle', 'straight', 'zigzag', 'random', 'pump', 'beginner', 'bottomLip', 'aerial', 'cutback', 'tube', 'floater', 'variado', 'excelente']) {
      const r = runBot({ ...base, bot: name });
      console.log(summary(name, r));
    }
  } else {
    const name = opt('bot', 'idle');
    if (!BOTS[name]) { console.error('bots:', Object.keys(BOTS).join(', ')); process.exit(1); }
    const r = runBot({ ...base, bot: name, trace: +opt('trace', 0), record: !!opt('svg') });
    const sp = r.spec;
    console.log(`onda: H=${sp.height.toFixed(2)}m peel=${sp.peel} oco=${sp.hollow} fim=${sp.ending} | ${sp.sections.map((s) => `${s.kind}${s.len.toFixed(0)}`).join(' ')}`);
    if (r.rows.length) console.log(r.rows.join('\n'));
    if (flag('events')) for (const e of r.events) console.log(JSON.stringify(e, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
    if (flag('tricks')) {
      for (const e of r.events) {
        if (e.type === 'trick') console.log(`${e.t.toFixed(1).padStart(6)}  ${e.name.padEnd(22)} q ${e.quality.toFixed(2)} crit ${e.crit.toFixed(2)} rep ×${e.repeat}  +${e.points}`);
        else if (e.type === 'combo') console.log(`        ${e.banked ? 'combo fechado' : 'combo perdido'}: ${e.points} (×${e.mult}, ${e.count} manobras)`);
        else if (e.type === 'bonus') console.log(`        bônus ${e.kind}: +${e.points}`);
        else if (e.type === 'wipeout') console.log(`${e.t.toFixed(1).padStart(6)}  QUEDA (${e.cause})`);
        else if (e.type === 'warn') console.log(`${e.t.toFixed(1).padStart(6)}  aviso: ${e.text}`);
      }
    }
    console.log(summary(name, r));
    if (opt('svg')) { writeFileSync(opt('svg'), svg(r, `${name} · ${base.peak} · semente ${base.seed} · assist ${base.assist} — ${summary(name, r)}`)); console.log('svg →', opt('svg')); }
  }
}
