// Perfil salvo fora do formato, armazenamento cheio ou indisponível (QA-02, QA-03, QA-10, QA-15).
// Os 17 formatos são os mesmos de tests/e2e/qa-persistencia.cjs, seção C.
import test from 'node:test';
import assert from 'node:assert/strict';
import { storage } from '../../src/core/storage.js';
import { Profile, sanitizeProfile, DEFAULT_SETTINGS } from '../../src/app/profile.js';
import { BEACH_BY_ID, DEFAULT_BEACH } from '../../src/data/beaches.js';
import { BOARD_BY_ID, DEFAULT_BOARD } from '../../src/data/boards.js';
import { SURFER_BY_ID, DEFAULT_SURFER } from '../../src/data/surfers.js';
import { DIFFICULTY_BY_ID, MAX_LEVEL, SCHEMES, xpForLevel } from '../../src/data/levels.js';
import { KEY, fakeStorage, installStorage, installThrowingStorage, makeGame, wave } from './_harness.js';

const CASES = [
  ['JSON inválido', '{{{ isto não é json'],
  ['texto JSON ("abc")', '"abc"'],
  ['lista vazia ([])', '[]'],
  ['número (123)', '123'],
  ['null', 'null'],
  ['daily sem campos', { daily: {} }],
  ['champ sem campos', { champ: {} }],
  ['bestWaves com nulo', { bestWaves: [null] }],
  ['stats sem campos', { stats: {} }],
  ['seen numérico', { seen: 5 }],
  ['settings texto', { settings: 'x' }],
  ['records/lessons/conditions de tipo errado', { records: [], lessons: 7, conditions: 'x' }],
  ['xp/level absurdos', { xp: 'muito', level: -3 }],
  ['xp/level enormes', { xp: 1e308, level: 999 }],
  ['ids inexistentes', { beachId: 'nao-existe', boardId: 'x', surferId: 'y', settings: { difficulty: 'deus', scheme: 'telepatia', quality: 'ultra', sensitivity: 'alta' } }],
  ['condições inválidas', { beachId: 'boldro', conditions: { boldro: { size: 'gigante', wind: 'furacao', tide: 'cheia', hour: 'noite', side: 'cima' } } }],
  ['recorde com replay quebrado', { bestWaves: [{ id: 'x', beachId: 'arpoador', points: 5000, nota: 5, date: '2026-01-01', tricks: [], replay: { meta: null, log: 'x' } }], records: { arpoador: { arcade: 5000, nota: 5, tube: 0, speed: 30, date: '2026-01-01' } } }],
];

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Tudo o que o resto do jogo assume sobre um perfil. */
function assertSane(p, label) {
  assert.ok(Number.isFinite(p.xp) && p.xp >= 0, `${label}: xp ${p.xp}`);
  assert.ok(Number.isInteger(p.level) && p.level >= 1 && p.level <= MAX_LEVEL, `${label}: level ${p.level}`);
  if (p.level < MAX_LEVEL) assert.ok(p.xp < xpForLevel(p.level), `${label}: xp cabe no nível`);
  assert.ok(BEACH_BY_ID[p.beachId] && BOARD_BY_ID[p.boardId] && SURFER_BY_ID[p.surferId], `${label}: ids`);
  assert.ok(isPlain(p.settings), `${label}: settings`);
  for (const k of Object.keys(DEFAULT_SETTINGS)) assert.equal(typeof p.settings[k], typeof DEFAULT_SETTINGS[k], `${label}: settings.${k}`);
  assert.ok(SCHEMES.some((s) => s.id === p.settings.scheme) && DIFFICULTY_BY_ID[p.settings.difficulty], `${label}: esquema e nível`);
  assert.ok(p.settings.sensitivity >= 0.4 && p.settings.sensitivity <= 2.5, `${label}: sensibilidade`);
  for (const k of ['conditions', 'records', 'lessons', 'stats', 'seen', 'daily']) assert.ok(isPlain(p[k]), `${label}: ${k} é objeto`);
  assert.ok(isPlain(p.stats.tricks) && Number.isFinite(p.stats.waves), `${label}: stats`);
  assert.ok(Array.isArray(p.bestWaves), `${label}: bestWaves é lista`);
  for (const w of p.bestWaves) assert.ok(isPlain(w) && BEACH_BY_ID[w.beachId] && isPlain(w.replay) && isPlain(w.replay.meta) && typeof w.replay.log === 'string', `${label}: melhor onda inteira`);
  assert.ok(p.champ === null || (isPlain(p.champ) && Array.isArray(p.champ.results)), `${label}: champ`);
  assert.ok(Number.isFinite(p.daily.streak) && isPlain(p.daily.best), `${label}: daily`);
  const c = p.conditionsFor(p.beachId);
  for (const k of ['size', 'wind', 'tide', 'hour', 'side']) assert.equal(typeof c[k], 'string', `${label}: condição ${k}`);
  assert.ok(Number.isFinite(p.growth) && p.growth >= 0 && p.growth <= 0.2, `${label}: evolução`);
  assert.equal(typeof p.title, 'string');
}

/** Nenhum número impossível nem "undefined" nos dados que vão para as telas. */
function assertClean(data, label) {
  const walk = (v, path) => {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), `${label}: ${path} = ${v}`);
    else if (typeof v === 'string') assert.ok(!/undefined|NaN/.test(v), `${label}: ${path} = "${v}"`);
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === 'object' && !(v instanceof Set)) for (const k of Object.keys(v)) walk(v[k], `${path}.${k}`);
  };
  walk(data, 'tela');
}

for (const [name, value] of CASES) {
  test(`perfil salvo estragado: ${name} → o jogo abre, surfa e mostra todas as telas`, () => {
    const ls = installStorage(fakeStorage(value));
    const { game, profile, ui } = makeGame({ start: false });
    assertSane(profile, 'na carga');
    game.start();
    assert.equal(game.state, 'abertura');
    game.action('abrir');
    assert.equal(game.state, 'inicio', 'sai da tela de abertura');
    assertClean(ui.data, 'início');
    game.action('surfar');
    assert.equal(game.state, 'surf', 'entra na água');
    const r = wave(game, 'variado');
    assert.ok(r, 'a onda chega ao resultado');
    assertClean(r, 'resultado');
    game.action('sair');
    for (const to of ['recordes', 'desafio', 'campeonato', 'treino', 'quiver', 'praias', 'ajustes']) {
      game.action('ir', { to });
      assert.equal(game.state, to, `tela ${to} abre`);
      assertClean(ui.data, to);
      game.action('voltar');
      assert.equal(game.state, 'inicio');
    }
    assertSane(profile, 'depois de jogar');
    const stored = JSON.parse(ls.getItem(KEY));
    assert.ok(isPlain(stored), 'o que fica salvo é um objeto');
    assert.equal(typeof stored.xp, 'number');
    assert.equal(profile.saved, true);
    // e o que ficou salvo abre limpo na próxima sessão
    storage.reload();
    assert.deepEqual(sanitizeProfile(stored), sanitizeProfile(new Profile()), 'o save reparado é estável');
  });
}

test('reparo campo a campo: o que estava certo fica, só o campo estragado volta ao padrão', () => {
  const good = {
    settings: { ...DEFAULT_SETTINGS, scheme: 'borda', lefty: true, sensitivity: 1.4, volMusic: 0.2, quality: 'baixa', difficulty: 'avancado' },
    xp: 120, level: 4, surferId: Object.keys(SURFER_BY_ID)[1], boardId: DEFAULT_BOARD, beachId: 'itauna',
    conditions: { itauna: { size: 'grande', wind: 'terral' } },
    records: { itauna: { arcade: 4200, nota: 6.5, tube: 1.5, speed: 41, date: '2026-03-02' } },
    lessons: { linha: 3, tubo: 1 }, stats: { waves: 12, wipeouts: 3, tubeTime: 8.5, tricks: { Batida: 9 } }, seen: { coach: true, coachWaves: 2 },
    daily: { streak: 3, last: '2026-03-02', best: { '2026-03-02': { value: 7.5, done: true } } },
  };
  const p = sanitizeProfile({ ...good, bestWaves: 'lixo', champ: 42 });
  assert.deepEqual(p.settings, good.settings);
  assert.equal(p.xp, 120); assert.equal(p.level, 4); assert.equal(p.beachId, 'itauna');
  assert.deepEqual(p.conditions, good.conditions);
  assert.deepEqual(p.records, good.records);
  assert.deepEqual(p.lessons, good.lessons);
  assert.deepEqual(p.stats, good.stats);
  assert.deepEqual(p.seen, good.seen);
  assert.equal(p.daily.streak, 3); assert.equal(p.daily.last, '2026-03-02');
  assert.deepEqual(p.bestWaves, []); assert.equal(p.champ, null);
  // um ajuste estragado não leva os outros junto
  const q = sanitizeProfile({ settings: { ...good.settings, sensitivity: 'alta', scheme: 'telepatia', volSfx: 7 } });
  assert.equal(q.settings.sensitivity, 1); assert.equal(q.settings.scheme, DEFAULT_SETTINGS.scheme); assert.equal(q.settings.volSfx, 1);
  assert.equal(q.settings.lefty, true); assert.equal(q.settings.quality, 'baixa'); assert.equal(q.settings.difficulty, 'avancado');
});

test('nível e XP fora da faixa: nunca passa do nível máximo nem fica com barra estourada', () => {
  const a = sanitizeProfile({ xp: 1e308, level: 999 });
  assert.equal(a.level, MAX_LEVEL); assert.ok(a.xp <= 999999);
  const b = sanitizeProfile({ xp: -50, level: 0 });
  assert.equal(b.level, 1); assert.equal(b.xp, 0);
  const c = sanitizeProfile({ xp: xpForLevel(1) + 10, level: 1 });      // XP além do nível: sobe, não perde
  assert.equal(c.level, 2); assert.equal(c.xp, 10);
  // prancha de nível alto salva num perfil de nível 1: volta à prancha inicial
  const locked = Object.values(BOARD_BY_ID).find((x) => x.unlock.level > 1);
  if (locked) assert.equal(sanitizeProfile({ level: 1, boardId: locked.id }).boardId, DEFAULT_BOARD);
  assert.equal(sanitizeProfile({}).beachId, DEFAULT_BEACH); assert.equal(sanitizeProfile({}).surferId, DEFAULT_SURFER);
});

test('ajuste com valor inválido é ignorado; condição inválida também', () => {
  installStorage(fakeStorage());
  const p = new Profile();
  p.setSetting('scheme', 'telepatia'); assert.equal(p.settings.scheme, DEFAULT_SETTINGS.scheme);
  p.setSetting('sensitivity', 'alta'); assert.equal(p.settings.sensitivity, 1);
  p.setSetting('sensitivity', 99); assert.equal(p.settings.sensitivity, 2.5);
  p.setSetting('volMusic', NaN); assert.equal(p.settings.volMusic, DEFAULT_SETTINGS.volMusic);
  p.setSetting('inexistente', 1); assert.equal('inexistente' in p.settings, false);
  p.setSetting('scheme', 'umtoque'); assert.equal(p.settings.scheme, 'umtoque');
  p.setCondition(p.beachId, 'size', 'gigante'); assert.notEqual(p.conditionsFor(p.beachId).size, 'gigante');
  p.setCondition('nao-existe', 'size', 'grande'); assert.equal(p.conditions['nao-existe'], undefined);
});

test('armazenamento cheio (QuotaExceededError): o jogo roda em memória e avisa o jogador uma vez', () => {
  installStorage(fakeStorage(undefined, { full: true }));
  const { game, profile, ui, log } = makeGame();
  game.action('surfar');
  const r = wave(game, 'variado');
  assert.ok(r && r.xp.gained > 0, 'a onda vale normalmente na sessão');
  assert.equal(profile.saved, false);
  assert.equal(r.storage.ok, false);
  assert.match(r.storage.text, /não está sendo salvo/);
  game.action('outra-onda'); wave(game, 'variado');
  game.action('sair'); game.action('ir', { to: 'recordes' }); game.action('voltar');
  const avisos = log.toasts.filter((t) => /não está sendo salvo/.test(t.text));
  assert.equal(avisos.length, 1, 'um aviso por sessão, não um por gravação');
  assert.equal(avisos[0].kind, 'erro');
  assert.equal(ui.data.storage.ok, false, 'a tela inicial recebe o estado do armazenamento');
  assert.ok(profile.xp > 0 || profile.level > 1, 'o progresso existe na sessão');
});

test('localStorage que lança ao ser lido (SecurityError): abre, avisa na chegada e segue em memória', () => {
  installThrowingStorage();
  assert.equal(storage.loaded, 'indisponivel');
  const { game, profile, log } = makeGame();
  assert.equal(game.state, 'inicio');
  assert.equal(log.toasts.filter((t) => /não está sendo salvo/.test(t.text)).length, 1, 'avisa já na tela inicial');
  game.action('surfar');
  assert.ok(wave(game, 'variado'));
  assert.equal(profile.saved, false);
  assert.equal(log.toasts.filter((t) => /não está sendo salvo/.test(t.text)).length, 1);
});

test('navegador sem localStorage: mesma coisa', () => {
  installStorage(null);
  assert.equal(storage.loaded, 'indisponivel');
  assert.equal(storage.set('a.b', 1), false);
  assert.equal(storage.get('a.b'), 1, 'a memória da sessão funciona');
  const { game, log } = makeGame();
  game.action('surfar');
  assert.ok(wave(game, 'variado'));
  assert.equal(log.toasts.filter((t) => /não está sendo salvo/.test(t.text)).length, 1);
});

test('save ilegível: o jogador é avisado de que o perfil foi recriado; save bom não gera aviso', () => {
  installStorage(fakeStorage('{{{ isto não é json'));
  let g = makeGame();
  assert.equal(storage.loaded, 'ilegivel');
  assert.equal(g.log.toasts.filter((t) => /ilegível/.test(t.text)).length, 1);
  g.game.action('ir', { to: 'recordes' }); g.game.action('voltar');
  assert.equal(g.log.toasts.filter((t) => /ilegível/.test(t.text)).length, 1, 'uma vez só');
  installStorage(fakeStorage({ xp: 10, level: 2 }));
  g = makeGame();
  assert.equal(storage.loaded, 'ok');
  assert.equal(g.log.toasts.length, 0);
  installStorage(fakeStorage());
  g = makeGame();
  assert.equal(g.log.toasts.length, 0, 'primeira vez no jogo: nenhum aviso');
});

test('apagar progresso: zera tudo e continua jogável', () => {
  installStorage(fakeStorage());
  const { game, profile } = makeGame();
  game.action('surfar'); wave(game, 'variado'); game.action('sair');
  assert.ok(profile.stats.waves > 0);
  game.action('ir', { to: 'ajustes' }); game.action('apagar-progresso');
  assert.equal(game.state, 'inicio');
  assert.equal(profile.stats.waves, 0); assert.equal(profile.xp, 0); assert.equal(profile.level, 1); assert.deepEqual(profile.bestWaves, []);
  game.action('surfar'); assert.ok(wave(game, 'variado'));
});

test('melhores ondas: id único mesmo na mesma semente e no mesmo dia; onda idêntica não entra duas vezes (QA-15)', () => {
  installStorage(fakeStorage());
  const p = new Profile();
  const meta = (seed) => ({ v: 1, beachId: 'arpoador', cond: {}, side: 1, seed, surferId: DEFAULT_SURFER, boardId: DEFAULT_BOARD, growth: 0, difficulty: 'iniciante', rules: 'arcade' });
  const w = (points) => ({ points, nota: 5, tubeTime: 0, maxSpeed: 30, wipeout: null, tricks: [{ name: 'Batida', count: 1 }], date: '2026-05-01', seed: 77, rules: 'arcade' });
  p.recordWave('arpoador', w(3000), { meta: meta(77), log: 'AAAA' });
  p.recordWave('arpoador', w(4000), { meta: meta(77), log: 'BBBB' });      // mesma semente, mesmo dia, outra onda
  assert.equal(p.bestWaves.length, 2);
  assert.notEqual(p.bestWaves[0].id, p.bestWaves[1].id, 'ids diferentes');
  p.recordWave('arpoador', w(4000), { meta: meta(77), log: 'BBBB' });      // a mesma onda de novo
  assert.equal(p.bestWaves.length, 2, 'onda idêntica não ocupa outra vaga');
  assert.equal(new Set(p.bestWaves.map((e) => e.id)).size, p.bestWaves.length);
  // save antigo com ids repetidos: a carga separa
  const old = sanitizeProfile({ bestWaves: [
    { id: 'a', beachId: 'arpoador', points: 10, replay: { meta: meta(1), log: 'x' } },
    { id: 'a', beachId: 'arpoador', points: 20, replay: { meta: meta(1), log: 'y' } },
  ] });
  assert.equal(old.bestWaves.length, 2);
  assert.notEqual(old.bestWaves[0].id, old.bestWaves[1].id);
});

test('melhor onda salva abre no replay; a que perdeu o replay some da lista em vez de quebrar a tela', () => {
  installStorage(fakeStorage());
  let g = makeGame();
  g.game.action('surfar'); wave(g.game, 'variado'); g.game.action('sair');
  const saved = JSON.parse(globalThis.localStorage.getItem(KEY));
  assert.ok(saved.bestWaves.length >= 1);
  // nova sessão com o mesmo save: a lista de recordes mostra a onda e o replay abre
  storage.reload();
  g = makeGame();
  g.game.action('ir', { to: 'recordes' });
  assert.equal(g.ui.data.bestWaves.length, saved.bestWaves.length);
  g.game.action('replay', { id: g.ui.data.bestWaves[0].id });
  assert.equal(g.game.state, 'replay');
  g.game.advance(240);
  g.game.action('replay-sair');
  assert.equal(g.game.state, 'recordes');
  // id que não existe: aviso, sem lançar
  g.game.action('replay', { id: 'nao-existe' });
  assert.ok(g.log.toasts.some((t) => /Replay indisponível/.test(t.text)));
});
