import test from 'node:test';
import assert from 'node:assert/strict';
import { IntentLog, IntentPlayer, quantizeIntent } from '../../src/app/replay.js';
import { RNG } from '../../src/core/rng.js';

test('log de intents: codifica e decodifica sem perda', () => {
  const rng = new RNG(9), log = new IntentLog(), src = [];
  let cur = { steerX: 0, steerY: 0, action: false };
  for (let i = 0; i < 6000; i++) {
    if (rng.chance(0.3)) cur = { steerX: rng.range(-1, 1), steerY: rng.range(-1, 1), action: rng.chance(0.2) };
    const it = quantizeIntent({ ...cur });
    src.push(it); log.push(it);
  }
  const enc = log.encode();
  const p = new IntentPlayer(enc);
  assert.equal(p.length, 6000);
  const out = {};
  for (let i = 0; i < 6000; i++) { p.next(out); assert.deepEqual({ ...out }, src[i], `passo ${i}`); }
  assert.ok(p.done);
  assert.deepEqual({ ...p.next(out) }, { steerX: 0, steerY: 0, action: false });
  p.rewind(); p.next(out); assert.deepEqual({ ...out }, src[0]);
});

test('log de intents: corridas longas e valores extremos', () => {
  const log = new IntentLog();
  for (let i = 0; i < 70000; i++) log.push({ steerX: -1, steerY: 1, action: true });
  log.push({ steerX: 1, steerY: -1, action: false });
  const p = new IntentPlayer(log.encode());
  assert.equal(p.length, 70001);
  const out = {};
  for (let i = 0; i < 70000; i++) p.next(out);
  assert.deepEqual({ ...out }, { steerX: -1, steerY: 1, action: true });
  p.next(out);
  assert.deepEqual({ ...out }, { steerX: 1, steerY: -1, action: false });
  assert.ok(log.encode().length < 40);
  assert.equal(new IntentPlayer('').length, 0);
});
