// Bancada da interface do MARÉ ALTA.
//
// Monta a interface de verdade (src/ui) sobre um mar falso e faz o papel do app: guarda o estado,
// responde às ações e alimenta o HUD a 60 Hz numa partida simulada. Nada aqui entra no jogo.
//
//   /dev/ui.html                      abertura → navegação real pelas ações
//   /dev/ui.html?tela=resultado       abre direto numa tela: carregando, abertura, inicio, praias, quiver,
//                                     ajustes, treino, resultado, bateria, campeonato, desafio, recordes,
//                                     hud, pausa, contagem, dica, replay
//   &regras=competitivo               resultado/HUD com juízes
//   &variante=recorde|vazio|fim|jogo|erro|bloqueado|confirmar|extremo
//       extremo (com tela=resultado): números no limite — "99.999 ×9,9" de melhor combo, cinco dígitos em tudo
//   &momento=manobra|tubo|aereo|queda|bateria|canhoto   (com tela=hud) quadro parado do HUD
//       tudo|tudo-bateria|tudo-canhoto|tudo-ar|queda-longa: aviso, nome da manobra, medidores, combo e placar
//       ao mesmo tempo, com os textos mais longos que o jogo manda; &dica=1 soma a dica do treinador
//   &estado=...                       (bateria, resultado com variante=bateria, hud com momento=bateria, pausa) situação
//       do jogador na bateria, no formato novo do app (ahead, canTurn, needSum, statusText, hudLabel…):
//       inicio|frente|zona|empate|empate-fora|duas|sem-virada|ultima|ultima-frente|eliminado|avancou;
//       legado = formato antigo (só need/placing), para o caminho de reserva da interface
//   &variante=fim (campeonato)        temporada encerrada; &lugar=1|3|12 muda a colocação final
//   &modo=bateria|campeonato          (com tela=pausa) o menu de pausa em bateria (reiniciar gasta a onda)
//   &momento=abertura|ultima-secao|tudo-fim  (com tela=hud) plano de abertura (só a pausa) e o aviso de última seção
//   &fim=tempo                        a partida simulada e o resultado acabam por tempo ("Última seção", endCode 'time')
//   &fontes=jogo                      fontes tardias como no jogo (aplicadas só em momento seguro); sem isso a
//                                     bancada busca e aplica já, para as capturas saírem com a fonte final
//   &praia=cacimba  &hora=noite       pico e horário
//   &parado=1                         mar e partida congelados (capturas de tela estáveis)
//   &painel=1                         índice de telas
import { createUI } from '../src/ui/index.js';
import { BEACHES, BEACH_BY_ID, REGIONS, SIZES, WINDS, TIDES, HOURS, defaultConditions, heightFor } from '../src/data/beaches.js';
import { BOARDS, BOARD_BY_ID } from '../src/data/boards.js';
import { SURFERS, SURFER_BY_ID } from '../src/data/surfers.js';
import { DIFFICULTIES, SCHEMES, GRIPS, xpForLevel } from '../src/data/levels.js';

const q = new URLSearchParams(location.search);
const frozen = q.get('parado') === '1';
const variant = q.get('variante') || '';
const rulesParam = q.get('regras') === 'competitivo' ? 'competitivo' : 'arcade';

// ───────────────────────────── mar falso ─────────────────────────────

const canvas = document.getElementById('gl');
const g2 = canvas.getContext('2d');
// [céu alto, céu no horizonte, mar no horizonte, mar perto, brilho do sol, posição x do sol, altura do sol]
const SKY = {
  amanhecer: ['#27355f', '#f3b08a', '#3d7f9d', '#0a3a52', '#ffd9a8', 0.72, 0.9],
  manha: ['#4fa8de', '#cfeaf5', '#2a9bbd', '#0c5b78', '#ffffff', 0.74, 0.42],
  'meio-dia': ['#3c9fe6', '#d6f0fb', '#1fa9c6', '#0b6384', '#ffffff', 0.5, 0.12],
  tarde: ['#4a8fd0', '#f6dcae', '#2f8fae', '#0b506e', '#fff0c8', 0.3, 0.55],
  'por-do-sol': ['#2c2550', '#ff9460', '#356f8c', '#0a3044', '#ffc27a', 0.26, 0.9],
  noite: ['#050b18', '#13254a', '#0d2a44', '#05131f', '#c9d8ff', 0.7, 0.3],
};
function drawSea(t) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth; const h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  g2.setTransform(dpr, 0, 0, dpr, 0, 0);
  const c = SKY[state.conditions.hour] || SKY.manha;
  const hz = h * 0.36;
  let gr = g2.createLinearGradient(0, 0, 0, hz);
  gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]);
  g2.fillStyle = gr; g2.fillRect(0, 0, w, hz);
  // sol (ou lua) e o clarão em volta
  const sx = w * c[5]; const sy = hz * c[6]; const sr = Math.min(w, h) * 0.05;
  g2.save(); g2.beginPath(); g2.rect(0, 0, w, hz); g2.clip();
  gr = g2.createRadialGradient(sx, sy, sr * 0.5, sx, sy, sr * 6);
  gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, w, hz);
  g2.fillStyle = c[4]; g2.beginPath(); g2.arc(sx, sy, sr, 0, Math.PI * 2); g2.fill();
  g2.restore();
  // mar
  gr = g2.createLinearGradient(0, hz, 0, h);
  gr.addColorStop(0, c[2]); gr.addColorStop(1, c[3]);
  g2.fillStyle = gr; g2.fillRect(0, hz, w, h - hz);
  // reflexo do sol: traços curtos que se abrem e somem
  g2.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const k = i / 9;
    const y = hz + 5 + k * k * (h - hz) * 0.34;
    const half = sr * (0.5 + k * 2.4) * (0.82 + 0.18 * Math.sin(t * 1.6 + i * 2.1));
    g2.strokeStyle = `rgba(255,255,255,${0.34 * (1 - k)})`;
    g2.lineWidth = 1.5 + k * 2;
    g2.beginPath(); g2.moveTo(sx - half, y); g2.lineTo(sx + half, y); g2.stroke();
  }
  // linhas de ondulação, mais abertas perto da câmera
  g2.lineWidth = 1.5;
  for (let i = 0; i < 10; i++) {
    const k = i / 10;
    const y = hz + (h - hz) * (0.03 + k * k * 0.95) + Math.sin(t * 0.6 + i) * 2;
    g2.strokeStyle = `rgba(255,255,255,${0.06 + k * 0.08})`;
    g2.beginPath();
    for (let x = 0; x <= w; x += 16) { const yy = y + Math.sin(x * 0.011 + t * (0.7 + k) + i * 1.7) * (1.5 + k * 7); if (x === 0) g2.moveTo(x, yy); else g2.lineTo(x, yy); }
    g2.stroke();
  }
  // a onda: parede escura abrindo para a direita, com a espuma clara atrás (pior caso de contraste para o HUD)
  const top = (x) => h * 0.5 - h * 0.07 * Math.exp(-(((x - w * 0.4) / (w * 0.6)) ** 2)) + Math.sin(x * 0.013 + t * 0.9) * 2.5;
  const base = h * 0.63;
  gr = g2.createLinearGradient(0, h * 0.42, 0, base);
  gr.addColorStop(0, 'rgba(6, 50, 68, 0.92)'); gr.addColorStop(1, 'rgba(22, 122, 142, 0)');
  g2.fillStyle = gr;
  g2.beginPath(); g2.moveTo(0, base);
  for (let x = 0; x <= w; x += 10) g2.lineTo(x, top(x));
  g2.lineTo(w, top(w)); g2.lineTo(w, base); g2.closePath(); g2.fill();
  const end = w * 0.4;
  g2.strokeStyle = 'rgba(255,255,255,0.5)'; g2.lineWidth = 2;
  g2.beginPath(); g2.moveTo(end, top(end));
  for (let x = end; x <= w + 10; x += 10) g2.lineTo(x, top(x));
  g2.stroke();
  // espuma: uma cunha que nasce na ponta do lábio e engorda para trás
  const bump = (x, f) => Math.sin(x * 0.085 + t * 2.4 * f) * 3 + Math.sin(x * 0.19 - t * 1.7 * f) * 2;
  const under = (x) => { const u = Math.max(0, Math.min(1, x / end)); const e = u * u * (3 - 2 * u); return (base + 22) * (1 - e * e) + top(end) * e * e; };
  g2.fillStyle = 'rgba(250, 252, 250, 0.95)';
  g2.beginPath(); g2.moveTo(-10, top(0) - 8);
  for (let x = 0; x <= end; x += 6) g2.lineTo(x, top(x) - 7 * (1 - x / end) + bump(x, 1) * (1 - x / end));
  for (let x = end; x >= 0; x -= 6) g2.lineTo(x, under(x) + bump(x, 0.6));
  g2.lineTo(-10, base + 22); g2.closePath(); g2.fill();
  gr = g2.createLinearGradient(0, base, 0, base + 70);
  gr.addColorStop(0, 'rgba(250,252,250,0.34)'); gr.addColorStop(1, 'rgba(250,252,250,0)');
  g2.fillStyle = gr;
  g2.beginPath(); g2.moveTo(0, base + 14);
  for (let x = 0; x <= end * 1.5; x += 10) g2.lineTo(x, base + 14 + (x / (end * 1.5)) * 40 + bump(x, 0.5));
  g2.lineTo(0, base + 90); g2.closePath(); g2.fill();
}

// ───────────────────────────── estado (o que o app guardaria) ─────────────────────────────

const state = {
  level: 7, xp: 1480,
  beachId: BEACH_BY_ID[q.get('praia')] ? q.get('praia') : 'arpoador',
  conditions: {}, perBeach: {},
  surferId: 'ravi', boardId: 'pranchinha',
  settings: { scheme: 'direcao', grip: 'lados', lefty: false, invertY: false, sensitivity: 1, difficulty: 'intermediario', volMusic: 0.6, volSfx: 0.9, volAmbience: 0.8, track: 'auto', quality: 'auto', haptics: true, cameraShake: true },
  mode: 'livre', pendingMode: 'livre', rules: rulesParam, fromGame: false,
  session: { waves: 0, best: 0, bestNota: 0, total: 0 },
  records: {
    arpoador: { arcade: 18640, nota: 8.43, tube: 1.8, speed: 44, date: '2026-12-20' },
    cacimba: { arcade: 24120, nota: 9.1, tube: 4.6, speed: 52, date: '2026-12-18' },
    maresias: { arcade: 15300, nota: 7.67, tube: 3.1, speed: 47, date: '2026-12-11' },
    itauna: { arcade: 21480, nota: 8.8, tube: 2.2, speed: 49, date: '2026-12-02' },
  },
  lessons: { linha: 3, subir: 2, cavada: 1 },
  heat: null,
};
const empty = variant === 'vazio';
if (empty) { state.records = {}; state.lessons = {}; state.level = 1; state.xp = 0; }
function conditionsFor(id) {
  if (!state.perBeach[id]) state.perBeach[id] = defaultConditions(BEACH_BY_ID[id]);
  return state.perBeach[id];
}
state.conditions = conditionsFor(state.beachId);
if (q.get('hora') && HOURS.some((h) => h.id === q.get('hora'))) state.conditions.hour = q.get('hora');

const TITLES = [[1, 'Prego'], [3, 'Fim de semana'], [5, 'Local'], [8, 'Competidor'], [11, 'Fera'], [14, 'Profissional'], [17, 'Elite'], [20, 'Lenda']];
const titleFor = (lv) => { let t = TITLES[0][1]; for (const [n, name] of TITLES) if (lv >= n) t = name; return t; };
const profileView = () => ({ level: state.level, xp: state.xp, xpPrev: 0, xpNext: xpForLevel(state.level), title: titleFor(state.level) });
// Fotos das praias (?fotos=): 1 = todas em ../assets/praias/<id>.jpg (o caminho que o jogo usa);
// parte = só algumas (as outras ficam no postal ilustrado); falha = endereço que não existe;
// sem2x = nomes que o teste atende só na versão de 640 px (a @2x responde 404).
const fotos = q.get('fotos') || '';
const thumbFor = (b, i) => {
  if (fotos === '1') return `../assets/praias/${b.id}.jpg`;
  if (fotos === 'parte') return i % 2 === 0 ? `../assets/praias/${b.id}.jpg` : undefined;
  if (fotos === 'falha') return `../assets/praias/nao-existe-${b.id}.jpg`;
  if (fotos === 'sem2x') return `../assets/praias/so1x-${b.id}.jpg`;      // existe a de 640 px, falta a @2x
  return undefined;
};
const beachView = (b) => ({ ...b, record: state.records[b.id] || null, thumb: thumbFor(b, BEACHES.indexOf(b)) });
const SIDES = [{ id: 'auto', name: 'Tanto faz' }, { id: 'esquerda', name: 'Esquerda' }, { id: 'direita', name: 'Direita' }];
const SIDE_NOTES = { auto: 'O mar escolhe o lado de cada onda.', esquerda: 'Só esquerdas: de frente para a onda se você é goofy.', direita: 'Só direitas: de frente para a onda se você é regular.' };
const TIDE_NOTES = { seca: 'Onda mais rápida e cavada, com o fundo perto.', meia: 'O meio-termo: parede e tubo na medida.', cheia: 'Onda mais gorda e lenta, boa para manobra.' };
const HOUR_NOTES = { amanhecer: 'Luz baixa e mar liso.', manha: 'Sol limpo, pouca gente na água.', 'meio-dia': 'Sol a pino, água transparente.', tarde: 'Luz dourada de lado.', 'por-do-sol': 'Contraluz. O mar vira ouro.', noite: 'Só no Arpoador, com os refletores.' };

const TRACKS = [{ id: 'auto', name: 'Automática' }, { id: 'mare-cheia', name: 'Maré cheia' }, { id: 'terral', name: 'Terral' }, { id: 'serra-do-mar', name: 'Serra do Mar' }];
const LESSONS = [
  { id: 'linha', title: 'A linha', text: 'Desça a onda e siga pela parede, à frente da espuma.', icon: 'linha' },
  { id: 'subir', title: 'Subir e descer', text: 'Ganhe velocidade subindo e descendo a face.', icon: 'ritmo' },
  { id: 'cavada', title: 'A cavada', text: 'Vire forte na base para mirar o lábio.', icon: 'cavada' },
  { id: 'batida', title: 'Batida no lábio', text: 'Suba até o lábio e vire de volta na hora certa.', icon: 'batida' },
  { id: 'cutback', title: 'O cutback', text: 'Volte para a espuma quando a parede ficar gorda.', icon: 'cutback' },
  { id: 'combo', title: 'Ligando manobras', text: 'Faça duas manobras sem deixar o combo fechar.', icon: 'combo' },
  { id: 'tubo', title: 'O tubo', text: 'Freie na seção cavada e deixe o lábio cobrir você.', icon: 'tubo' },
  { id: 'aereo', title: 'O aéreo', text: 'Decole com velocidade e pouse com a prancha reta.', icon: 'aereo' },
];
const RIVALS = ['Tainá Bragança', 'Jonas Peixoto', 'Luan Carvalhal'];
const CIRCUIT = [
  { beachId: 'praia-grande', name: 'Ubatuba Pro', place: 'Praia Grande, Ubatuba' }, { beachId: 'itamambuca', name: 'Itamambuca Clássico', place: 'Itamambuca, Ubatuba' },
  { beachId: 'maresias', name: 'Maresias Open', place: 'Maresias, São Sebastião' }, { beachId: 'prainha', name: 'Prainha Pro', place: 'Prainha, Rio de Janeiro' },
  { beachId: 'cacimba', name: 'Noronha Pro', place: 'Cacimba do Padre, Fernando de Noronha' }, { beachId: 'itauna', name: 'Saquarema Finals', place: 'Itaúna, Saquarema' },
];

const D = {
  inicio: () => ({ profile: profileView(), beach: beachView(BEACH_BY_ID[state.beachId]), conditions: state.conditions, daily: D.desafio().daily, champ: D.campeonato().champ, surfer: SURFER_BY_ID[state.surferId], board: BOARD_BY_ID[state.boardId] }),
  praias() {
    const b = BEACH_BY_ID[state.beachId];
    const pick = (list, allowed, notes) => list.filter((x) => !allowed || allowed.includes(x.id)).map((x) => ({ ...x, note: x.note || (notes && notes[x.id]) }));
    return {
      regions: REGIONS, beaches: BEACHES.map(beachView), selected: b.id, conditions: state.conditions, mode: state.pendingMode,
      difficulty: state.settings.difficulty, difficulties: DIFFICULTIES,
      options: {
        sizes: SIZES.map((s) => ({ ...s, note: `Cerca de ${heightFor(b, s.id).toFixed(1).replace('.', ',')} m na série.` })),
        winds: WINDS, tides: pick(TIDES, b.tides, TIDE_NOTES), hours: pick(HOURS, b.hours, HOUR_NOTES),
        sides: SIDES.map((s) => ({ ...s, note: SIDE_NOTES[s.id], disabled: (s.id === 'esquerda' && b.leftShare < 0.06) || (s.id === 'direita' && b.leftShare > 0.94) })),
      },
    };
  },
  quiver: () => ({
    surfers: SURFERS.map((s) => ({ ...s, locked: false })),
    boards: BOARDS.map((b) => { const locked = (b.unlock && b.unlock.level || 1) > state.level; return { ...b, locked, unlockText: locked ? `Libera no nível ${b.unlock.level}. Faltam ${b.unlock.level - state.level}.` : null }; }),
    surferId: state.surferId, boardId: state.boardId, profile: profileView(),
  }),
  ajustes: () => ({ settings: { ...state.settings }, schemes: SCHEMES, grips: GRIPS, difficulties: DIFFICULTIES, tracks: TRACKS, fromGame: state.fromGame }),
  treino: () => ({ lessons: LESSONS.map((l) => ({ ...l, stars: state.lessons[l.id] || 0, done: (state.lessons[l.id] || 0) > 0 })) }),
  campeonato() {
    const done = empty ? 0 : 2;
    const pts = [7800, 4745];
    const places = [2, 5];
    const ranking = [
      { pos: 1, name: 'Tainá Bragança', points: 17800, me: false }, { pos: 2, name: 'Jonas Peixoto', points: 13885, me: false },
      { pos: 3, name: SURFER_BY_ID[state.surferId].name, points: empty ? 0 : 12545, me: true }, { pos: 4, name: 'Luan Carvalhal', points: 10830, me: false },
      { pos: 5, name: 'Marina Queiroz', points: 9490, me: false }, { pos: 6, name: 'Davi Nogueira', points: 8065, me: false },
      { pos: 7, name: 'Yasmin Furtado', points: 6640, me: false }, { pos: 8, name: 'Pedro Lacerda', points: 5220, me: false },
    ];
    if (variant === 'fim') {
      // temporada encerrada: seis etapas feitas, classificação final (o formato que `champView` manda com done: true)
      const PTS = { 1: 10000, 2: 7800, 3: 6085, 5: 4745, 9: 3320, 13: 1900 };
      const lugar = Number(q.get('lugar')) || 3;
      const mine = lugar === 1 ? [1, 2, 1, 3, 1, 2] : lugar === 3 ? [2, 5, 3, 9, 1, 5] : [13, 9, 13, 5, 13, 9];
      const total = mine.reduce((a, pl) => a + PTS[pl], 0);
      const others = [['Tainá Bragança', 41740], ['Jonas Peixoto', 36470], ['Luan Carvalhal', 33150], ['Marina Queiroz', 30505], ['Davi Nogueira', 27180], ['Yasmin Furtado', 24535],
        ['Pedro Lacerda', 22795], ['Caio Bittencourt', 20950], ['Lara Monteiro', 19210], ['Enzo Figueiredo', 17470], ['Bruna Valadares', 15730]];
      const table = [...others.slice(0, lugar - 1), [SURFER_BY_ID[state.surferId].name, total, true], ...others.slice(lugar - 1)];
      return { champ: { season: 1, stageIndex: CIRCUIT.length - 1, done: true, stages: CIRCUIT.map((s, i) => ({ ...s, done: true, placing: mine[i], points: PTS[mine[i]] })),
        ranking: table.map(([name, points, me], i) => ({ pos: i + 1, name, points: me ? total : Math.min(points, i === 0 ? points : table[i - 1][1]), me: !!me })), nextRound: null, myPos: lugar } };
    }
    return { champ: { season: 1, stageIndex: done, done: false, stages: CIRCUIT.map((s, i) => ({ ...s, done: i < done, placing: i < done ? places[i] : null, points: i < done ? pts[i] : 0 })), ranking, nextRound: 'Primeira fase', myPos: 3 } };
  },
  desafio() {
    const b = BEACH_BY_ID.itauna;
    const done = variant === 'feito';
    return { daily: { dateText: '24 de dezembro', beach: b, conditions: { size: 'grande', wind: 'terral', tide: 'meia', hour: 'manha', side: 'esquerda' }, goal: { kind: 'tubo', text: 'Fique 3 segundos no tubo e saia limpo', target: 3, unit: 's' }, best: empty ? 0 : done ? 3.4 : 2.2, done, streak: empty ? 0 : variant === 'um-dia' ? 1 : 4,
      // variante=aviso: a data do aparelho voltou no tempo (o app manda `note` e `bonusAvailable: false`)
      bonusAvailable: !done && variant !== 'aviso', note: variant === 'aviso' ? 'A data do aparelho está antes do último desafio cumprido: este dia não vale bônus.' : null } };
  },
  recordes: () => ({
    records: BEACHES.filter((b) => state.records[b.id]).map((b) => ({ beach: b, ...state.records[b.id] })),
    bestWaves: empty ? [] : [
      { id: 'cacimba-1', beach: BEACH_BY_ID.cacimba, points: 24120, nota: 9.1, dateText: '18 de dezembro', tricks: ['Tubo', 'Batida no lábio', 'Aéreo 360'] },
      { id: 'itauna-1', beach: BEACH_BY_ID.itauna, points: 21480, nota: 8.8, dateText: '2 de dezembro', tricks: ['Rasgada', 'Tubo', 'Floater', 'Batida no lábio'] },
      { id: 'arpoador-1', beach: BEACH_BY_ID.arpoador, points: 18640, nota: null, dateText: '20 de dezembro', tricks: ['Cavada', 'Rasgada', 'Cutback'] },
      { id: 'maresias-1', beach: BEACH_BY_ID.maresias, points: 15300, nota: 7.67, dateText: '11 de dezembro', tricks: [] },
    ],
  }),
  bateria: () => ({ heat: heatView(variant === 'fim') }),
  resultado() {
    const comp = state.rules === 'competitivo';
    const record = variant === 'recorde' || variant === 'extremo';
    const none = empty;
    const wave = variant === 'extremo' ? {
      // o pior caso de largura: cinco dígitos em tudo, multiplicador com decimal, as frases mais compridas do jogo
      points: 99999, nota: comp ? 10 : null, judges: comp ? [10, 10, 9.9, 10, 10] : null, label: comp ? 'Excelente' : null,
      tricks: [
        { name: 'Tubo profundo', points: 28430, quality: 0.97, count: 3 }, { name: 'Air reverse', points: 21890, quality: 0.52, count: 3 },
        { name: 'Aéreo 720', points: 18240, quality: 0.91, count: 2 }, { name: 'Roundhouse', points: 12860, quality: 0.3, count: 3 },
        { name: 'Tail slide', points: 10530, quality: 0.74, count: 12 }, { name: 'Reentrada', points: 8049, quality: 0.66, count: 1 },
      ],
      bestCombo: { points: 99999, mult: 9.9, count: 12 }, tubeTime: 12.3, maxSpeed: 58, airMax: 3.2, duration: 59.9, endReason: 'A espuma te deixou para trás', newRecord: true,
    } : none ? {
      points: 0, nota: comp ? 0.5 : null, judges: comp ? [0.5, 0.3, 0.5, 0.7, 0.5] : null, label: comp ? 'Fraco' : null, tricks: [], bestCombo: null,
      tubeTime: 0, maxSpeed: 23, airMax: 0, duration: 3.1, endReason: 'Enterrou o bico', newRecord: false,
    } : {
      points: record ? 19870 : 12480, nota: comp ? 7.83 : null, judges: comp ? [7.5, 8.0, 7.8, 8.5, 7.7] : null, label: comp ? 'Muito bom' : null,
      tricks: [
        { name: 'Tubo', points: 3900, quality: 0.94, count: 1 }, { name: 'Aéreo 360', points: 2700, quality: 0.52, count: 1 },
        { name: 'Batida no lábio', points: 2520, quality: 0.91, count: 2 }, { name: 'Rasgada de backside', points: 1680, quality: 0.78, count: 1 },
        { name: 'Cavada', points: 900, quality: 0.74, count: 3 }, { name: 'Floater', points: 780, quality: 0.31, count: 1 },
      ],
      bestCombo: { points: 4500, mult: 3, count: 3 }, tubeTime: 2.6, maxSpeed: 47, airMax: 1.4, duration: 21.4, endReason: 'Saiu pelo ombro', endCode: 'shoulder', newRecord: record,
    };
    // onda que foi até o fim do tempo (30 s), em pé: a frase e o código que o app manda
    if (q.get('fim') === 'tempo') Object.assign(wave, { duration: 30, endReason: 'Onda completa: surfou até o fim', endCode: 'time' });
    state.session.waves += 1; state.session.total += wave.points; state.session.best = Math.max(state.session.best, wave.points); if (comp) state.session.bestNota = Math.max(state.session.bestNota, wave.nota);
    const gained = Math.round(wave.points / 50 + (wave.nota || 0) * 10 + (wave.newRecord ? 80 : 0));
    const xp = { gained, level: state.level, levelUp: false, unlocked: [] };
    state.xp += gained;
    if (record) { xp.levelUp = true; state.level += 1; state.xp = 120; xp.level = state.level; xp.unlocked = [{ kind: 'prancha', name: 'Gun' }, { kind: 'titulo', name: 'Competidor' }]; }
    return {
      mode: state.mode, rules: state.rules, beach: beachView(BEACH_BY_ID[state.beachId]), wave, session: { ...state.session }, xp,
      heat: state.mode === 'bateria' || state.mode === 'campeonato' || variant === 'bateria' ? heatView(false) : null, daily: null, lesson: variant === 'licao' ? { id: 'batida', title: 'Batida no lábio', stars: 2, done: true } : null,
    };
  },
};

// Bateria no formato que o app manda (src/app/modes.js, Heat.view/status): mesma conta, mesmos textos.
const r2 = (n) => Math.round(n * 100) / 100;
const fmtNota = (n) => r2(n).toFixed(2).replace('.', ',');
function makeHeat({ me, rivals, advance = 1, total = 5, title = 'Primeira fase, Maresias Open' }) {
  const two = (ws) => { const o = [...ws].sort((x, y) => y - x); return [o[0] || 0, o[1] || 0]; };
  const rows = [{ name: SURFER_BY_ID[state.surferId].name, me: true, waves: me }, ...rivals.map((w, i) => ({ name: RIVALS[i], me: false, waves: w }))]
    .map((r) => { const best = two(r.waves); return { ...r, best, total: r2(best[0] + best[1]) }; });
  rows.sort((x, y) => y.total - x.total || y.best[0] - x.best[0] || (x.me ? 1 : 0) - (y.me ? 1 : 0));
  rows.forEach((r, i) => { r.pos = i + 1; });
  const mine = rows.find((r) => r.me);
  const left = Math.max(0, total - me.length); const fin = left === 0;
  const ahead = mine.pos <= advance;
  const st = { ahead, need: null, needSum: null, canTurn: ahead, missing: 0, text: '', hudLabel: 'Na frente', hudValue: '' };
  st.wavesText = fin ? 'Bateria encerrada.' : left === 1 ? 'Falta 1 onda.' : `Faltam ${left} ondas.`;
  if (!ahead) {
    const target = r2(rows.filter((r) => !r.me)[advance - 1].total + 0.01);
    const n = Math.max(0.01, r2(target - mine.best[0]));
    st.need = n; st.missing = r2(target - mine.total);
    if (fin) st.canTurn = false;
    else if (n <= 10) st.canTurn = true;
    else if (left >= 2 && target <= 20) { st.canTurn = true; st.needSum = target; }
    else st.canTurn = false;
  }
  if (fin) {
    st.hudLabel = ahead ? 'Na frente' : 'Atrás';
    st.text = ahead ? (rivals.length === 1 || mine.pos === 1 ? 'Você venceu a bateria.' : `Você avançou em ${mine.pos}º lugar.`) : `Você terminou em ${mine.pos}º lugar. Faltaram ${fmtNota(st.missing)}.`;
  } else if (me.length === 0) { st.text = 'Valem as duas melhores ondas.'; st.hudLabel = 'Valem'; st.hudValue = '2 ondas'; }
  else if (ahead) st.text = advance === 1 ? 'Você está na frente.' : 'Você está na zona de classificação.';
  else if (st.needSum != null) { st.text = `Uma onda não basta: você precisa de duas somando ${fmtNota(st.needSum)}.`; st.hudLabel = 'Duas somando'; st.hudValue = fmtNota(st.needSum); }
  else if (st.canTurn) { st.text = `Precisa de ${fmtNota(st.need)} para virar.`; st.hudLabel = 'Precisa de'; st.hudValue = fmtNota(st.need); }
  else { st.text = 'Não dá mais para virar esta bateria.'; st.hudLabel = 'Sem virada'; }
  const row = (r) => ({ name: r.name, waves: r.waves, best: r.best, total: r.total, pos: r.pos });
  return {
    title, wavesLeft: left, wavesTotal: total, me: row(mine), rivals: rows.filter((r) => !r.me).map(row),
    need: st.need, finished: fin, placing: mine.pos, advanced: fin ? ahead : null,
    ahead: st.ahead, canTurn: st.canTurn, needSum: st.needSum, missing: st.missing,
    statusText: st.text, wavesText: st.wavesText, hudLabel: st.hudLabel, hudValue: st.hudValue,
  };
}
const HEAT_RIVALS = [[7.5, 6.9, 5.1, 7.4, 6.0], [5.2, 6.33, 3.0, 6.8, 2.1], [4.1, 1.5, 5.67, 5.9, 6.2]];
const cut = (n) => HEAT_RIVALS.map((w) => w.slice(0, n));
const HEAT_STATES = {
  inicio: () => ({ me: [], rivals: cut(0) }),
  atras: () => ({ me: [6.17, 7.83, 4.5], rivals: cut(3) }),                       // 2º, precisa de 6,58
  frente: () => ({ me: [8.1, 7.83, 4.5], rivals: cut(3) }),
  zona: () => ({ me: [6.17, 7.83, 4.5], rivals: cut(3), advance: 2 }),            // 2º, classificando (avançam 2)
  empate: () => ({ me: [7.5, 6.9, 3.2], rivals: [[7.4, 7.0, 5.1], ...cut(3).slice(1)] }),         // mesma soma, leva pela melhor onda
  'empate-fora': () => ({ me: [7.4, 7.0, 3.2], rivals: cut(3) }),                 // mesma soma, o rival leva: precisa desempatar
  duas: () => ({ me: [0.5, 0.3, 0.2], rivals: [[8.5, 7.9, 5.1], ...cut(3).slice(1)] }),          // uma onda não vira: duas somando 16,41
  'sem-virada': () => ({ me: [0.5, 0.3, 0.2, 0.1], rivals: [[8.5, 7.9, 5.1, 6.0], ...cut(4).slice(1)] }),
  ultima: () => ({ me: [6.17, 7.83, 4.5, 5.0], rivals: cut(4) }),                 // última onda, atrás
  'ultima-frente': () => ({ me: [8.1, 7.83, 4.5, 5.0], rivals: cut(4) }),
  venceu: () => ({ me: [6.17, 7.83, 4.5, 8.1, 5.93], rivals: cut(5) }),
  eliminado: () => ({ me: [6.17, 7.83, 4.5, 3.1, 5.93], rivals: cut(5) }),
  avancou: () => ({ me: [6.17, 7.83, 4.5, 3.1, 5.93], rivals: cut(5), advance: 2 }),
};
const estado = q.get('estado') || '';
function heatView(finished) {
  if (estado === 'legado') {
    // formato antigo do app (antes de `ahead`/`statusText`): a interface deduz a situação de need e placing
    const v = makeHeat(HEAT_STATES[finished ? 'venceu' : 'atras']());
    for (const k of ['ahead', 'canTurn', 'needSum', 'missing', 'statusText', 'wavesText', 'hudLabel', 'hudValue']) delete v[k];
    return v;
  }
  return makeHeat((HEAT_STATES[estado] || HEAT_STATES[finished ? 'venceu' : 'atras'])());
}
/** Os campos da bateria no quadro do HUD, como o app manda (rótulo e valor prontos). */
function heatFrame() {
  const v = heatView(false);
  return { wavesLeft: v.wavesLeft || 1, need: v.need, placing: v.placing, heatLabel: v.hudLabel, heatValue: v.hudValue };
}

// ───────────────────────────── a interface ─────────────────────────────

const log = [];
const ui = createUI(document.getElementById('ui'), { onAction });
window.__ui = ui;
if (q.get('fontes') !== 'jogo') ui.fonts.now();
window.__acoes = log;
window.__toques = 0;
window.__pausas = 0;

// A bancada faz o papel do módulo de input: é ela que liga o botão de pausa e a camada de toque.
ui.hud.pauseButton.addEventListener('click', () => { window.__pausas += 1; pause(); });
document.getElementById('touch').addEventListener('pointerdown', () => { window.__toques += 1; });

function go(name) {
  if (name === 'inicio') state.fromGame = false;
  ui.show(name, D[name]());
}

function onAction(type, p = {}) {
  log.push({ type, payload: p });
  switch (type) {
    case 'abrir': go('inicio'); break;
    case 'ir':
      if (p.to === 'bateria') { state.pendingMode = 'bateria'; go('praias'); }
      else if (p.to === 'praias') { state.pendingMode = 'livre'; go('praias'); }
      else if (p.to === 'ajustes') { state.fromGame = sim.active; go('ajustes'); }
      else if (D[p.to]) go(p.to);
      break;
    case 'voltar':
      if (ui.current === 'ajustes' && state.fromGame) { state.fromGame = false; ui.hide(); ui.overlay('pausa', pauseData()); } else go('inicio');
      break;
    case 'praia':
      if (BEACH_BY_ID[p.id]) { state.beachId = p.id; state.conditions = conditionsFor(p.id); ui.patch(D.praias()); if (frozen) drawSea(3.2); }
      break;
    case 'condicao': state.conditions[p.key] = p.value; ui.patch(D.praias()); if (frozen) drawSea(3.2); break;
    case 'dificuldade': state.settings.difficulty = p.id; ui.patch(D.praias()); break;
    case 'surfista': state.surferId = p.id; ui.patch(D.quiver()); break;
    case 'prancha': state.boardId = p.id; ui.patch(D.quiver()); break;
    case 'ajuste': state.settings[p.key] = p.value; ui.patch(D.ajustes()); break;
    case 'apagar-progresso': state.level = 1; state.xp = 0; state.records = {}; state.lessons = {}; ui.toast('Progresso apagado', 'info'); go('inicio'); break;
    case 'surfar': state.mode = ui.current === 'praias' ? state.pendingMode : ui.current === 'desafio' ? 'desafio' : 'livre'; startWave(); break;
    case 'licao': state.mode = 'treino'; startWave(LESSONS.find((l) => l.id === p.id)); break;
    case 'disputar': state.mode = 'campeonato'; state.rules = 'competitivo'; ui.show('bateria', D.bateria()); break;
    case 'proxima-onda': state.mode = 'bateria'; state.rules = 'competitivo'; startWave(); break;
    case 'outra-onda': startWave(sim.lesson); break;
    case 'trocar-praia': state.pendingMode = 'livre'; go('praias'); break;
    case 'replay': startReplay(BEACH_BY_ID[state.beachId].name); break;
    case 'sair': stopWave(); go('inicio'); break;
    case 'continuar': resume(); break;
    case 'reiniciar': startWave(sim.lesson); break;
    case 'replay-play': rep.playing = !rep.playing; break;
    case 'replay-velocidade': rep.speed = p.value; break;
    case 'replay-camera': ui.toast('Câmera trocada', 'info'); break;
    case 'replay-sair': rep.active = false; ui.overlay(null); go(rep.back || 'inicio'); break;
    default:
  }
}

// ───────────────────────────── partida simulada ─────────────────────────────

const frame = { phase: 'drop', points: 0, pending: 0, mult: 1, chain: 0, comboTime: 0, speed: 0, speedNorm: 0, tube: false, tubeTime: 0, balance: 1, air: false, airTime: 0, spin: 0, progress: 0, nota: null, wavesLeft: null, need: null, placing: null, heatLabel: '', heatValue: '', intro: 0 };
const HEAT_OFF = { wavesLeft: null, need: null, placing: null, heatLabel: '', heatValue: '' };
const INTRO_S = q.get('abertura') === '1' ? 2.4 : 0;          // plano de abertura na partida simulada
const FIM_TEMPO = q.get('fim') === 'tempo';
const sim = { active: false, paused: false, t: 0, next: 0, lesson: null, count: null };
const rep = { active: false, playing: true, speed: 1, t: 0, duration: 21.4, back: null };
const DURATION = 15.2;
const SCRIPT = [
  [2.0, () => trick('Cavada', 180, 0.82)],
  [3.4, () => trick('Batida no lábio', 420, 0.93)],
  [4.6, () => ui.hud.onEvent({ type: 'aviso', text: 'Seção fechando' })],
  [6.2, () => trick('Aéreo 360', 900, 0.55)],
  [8.3, () => ui.hud.onEvent({ type: 'tubo-entrou' })],
  [10.9, () => { ui.hud.onEvent({ type: 'tubo-saiu', time: 2.6, clean: true }); trickSilent(1300); }],
  [11.9, () => ui.hud.onEvent({ type: 'recorde', text: 'Novo recorde da praia' })],
  [12.9, () => trick('Floater', 260, 0.38)],
  [14.9, () => { if (!FIM_TEMPO) ui.hud.onEvent({ type: 'fim', reason: 'out' }); }],
];
// &fim=tempo: a onda acaba por tempo. O aviso "Última seção" chega 2,5 s antes do fim, como na física.
if (FIM_TEMPO) SCRIPT.splice(SCRIPT.length - 2, 0, [12.7, () => ui.hud.onEvent({ type: 'aviso', text: 'Última seção', kind: 'ultima', in: 2.5 })]);
function label(qv) { return qv >= 0.9 ? 'Perfeita' : qv >= 0.65 ? 'Limpa' : qv >= 0.4 ? 'No limite' : 'Suja'; }      // cortes do app (src/app/tracker.js)
function trickSilent(points) { frame.pending += points; frame.chain += 1; frame.mult = Math.min(5, frame.chain); frame.comboTime = 1; }
function trick(name, points, quality) {
  trickSilent(points);
  ui.hud.onEvent({ type: 'manobra', name, points, quality, label: label(quality) });
}
function closeCombo() {
  if (frame.chain <= 0) return;
  const total = frame.pending * frame.mult;
  ui.hud.onEvent({ type: 'combo-fechado', points: total, mult: frame.mult, count: frame.chain });
  frame.points += total; frame.pending = 0; frame.chain = 0; frame.mult = 1; frame.comboTime = 0;
}

function startWave(lesson) {
  sim.active = true; sim.paused = false; sim.t = 0; sim.next = 0; sim.lesson = lesson || null; sim.count = null;
  Object.assign(frame, { phase: 'drop', points: 0, pending: 0, mult: 1, chain: 0, comboTime: 0, speed: 0, speedNorm: 0, tube: false, tubeTime: 0, balance: 1, air: false, airTime: 0, spin: 0, progress: 0 });
  const heat = state.mode === 'bateria' || state.mode === 'campeonato';
  frame.nota = state.rules === 'competitivo' ? 0 : null;
  Object.assign(frame, heat ? heatFrame() : HEAT_OFF);
  frame.intro = INTRO_S;
  ui.overlay(null); ui.hide();
  ui.hud.show({ mode: state.mode, rules: state.rules, scheme: state.settings.scheme, lefty: state.settings.lefty && state.settings.grip === 'lados', intro: INTRO_S > 0 });
  if (lesson) ui.overlay('dica', { title: lesson.title, text: lesson.text, icon: lesson.icon, progress: 0 });
}
function stopWave() { sim.active = false; sim.paused = false; sim.count = null; ui.hud.hide(); ui.overlay(null); }
// O menu de pausa como o app manda: em bateria, reiniciar (e sair, no campeonato) gasta a onda.
function pauseData() {
  const heat = state.mode === 'bateria' || state.mode === 'campeonato';
  const base = { mode: state.mode, beach: BEACH_BY_ID[state.beachId], canRestart: true };
  if (estado === 'legado') return base;      // app antigo: sem os textos prontos
  return {
    ...base, costsWave: heat,
    restartLabel: heat ? 'Reiniciar (gasta a onda)' : 'Reiniciar a onda',
    restartNote: heat ? 'Em bateria, reiniciar gasta a onda: ela conta como nota zero.' : null,
    quitNote: state.mode === 'campeonato' ? 'Sair agora gasta a onda: ela conta como nota zero.' : null,
    wavesLeft: heat ? heatView(false).wavesLeft : null,
  };
}
function pause() { if (!sim.active || sim.paused || sim.count) return; sim.paused = true; ui.overlay('pausa', pauseData()); }
function resume() { if (!sim.paused) return; sim.count = { n: 3, t: 0 }; ui.overlay('contagem', { n: 3 }); }
function finishWave() {
  closeCombo();
  if (FIM_TEMPO) ui.hud.onEvent({ type: 'fim', reason: 'time' });
  sim.active = false;
  ui.hud.hide(); ui.overlay(null);
  ui.show('resultado', D.resultado());
  window.__bancada.resultAt = performance.now();   // para o teste medir quanto o resultado leva para aceitar toque
  window.__bancada.resultDisarmed = document.getElementById('ui').dataset.armando === '1';   // nasceu desarmado? (lido no mesmo instante)
}
function startReplay(title) {
  rep.back = ui.current; rep.active = true; rep.playing = true; rep.speed = 1; rep.t = 0;
  ui.hide(); ui.overlay('replay', { title });
}

function stepSim(dt) {
  if (sim.count) {
    sim.count.t += dt;
    if (sim.count.t >= 0.75) {
      sim.count.t = 0; sim.count.n -= 1;
      if (sim.count.n > 0) ui.overlay('contagem', { n: sim.count.n });
      else { sim.count = null; sim.paused = false; ui.overlay(sim.lesson ? 'dica' : null, sim.lesson ? { title: sim.lesson.title, text: sim.lesson.text, icon: sim.lesson.icon, progress: Math.min(1, sim.t / DURATION) } : undefined); }
    }
    return;
  }
  if (sim.paused) return;
  const t = (sim.t += dt);
  frame.intro = Math.max(0, INTRO_S - t);
  while (sim.next < SCRIPT.length && SCRIPT[sim.next][0] <= t) { SCRIPT[sim.next][1](); sim.next += 1; }
  frame.phase = t < 1.2 ? 'drop' : t > 5.3 && t < 6.2 ? 'air' : t > 12.9 && t < 13.6 ? 'floater' : 'face';
  frame.speed = 18 + Math.min(1, t / 1.4) * 20 + Math.sin(t * 1.7) * 5 + (t > 8.3 && t < 10.9 ? 6 : 0);
  frame.speedNorm = Math.min(1, frame.speed / 52);
  frame.progress = Math.min(1, t / DURATION);
  frame.air = frame.phase === 'air';
  frame.airTime = frame.air ? t - 5.3 : 0;
  frame.spin = frame.air ? (t - 5.3) * 420 : 0;
  frame.tube = t > 8.3 && t < 10.9;
  frame.tubeTime = frame.tube ? t - 8.3 : 0;
  frame.balance = frame.tube ? 0.62 + Math.sin(t * 5) * 0.26 : t > 6.2 && t < 7.1 ? 0.25 + (t - 6.2) * 0.8 : frame.phase === 'floater' ? 0.5 + Math.sin(t * 9) * 0.1 : 1;
  if (frame.chain > 0) { frame.comboTime -= dt / 3.2; if (frame.comboTime <= 0) closeCombo(); }
  if (frame.nota != null) frame.nota = Math.min(9.5, (frame.points + frame.pending * frame.mult) / 1600);
  ui.hud.update(frame);
  if (sim.lesson && ((t * 4) | 0) !== (((t - dt) * 4) | 0)) ui.overlay('dica', { title: sim.lesson.title, text: sim.lesson.text, icon: sim.lesson.icon, progress: Math.min(1, t / 9) });
  if (t >= DURATION) finishWave();
}

// Quadros parados do HUD para captura (tela=hud&momento=...)
const MOMENTS = {
  manobra() { Object.assign(frame, { phase: 'face', points: 3240, pending: 600, mult: 2, chain: 2, comboTime: 0.7, speed: 41, progress: 0.36 }); ui.hud.update(frame); ui.hud.onEvent({ type: 'manobra', name: 'Batida no lábio', points: 420, quality: 0.93, label: 'Perfeita' }); },
  tubo() { Object.assign(frame, { phase: 'face', points: 8420, pending: 1300, mult: 1, chain: 1, comboTime: 0.9, speed: 46, progress: 0.62, tube: true, tubeTime: 2.4, balance: 0.42 }); ui.hud.update(frame); ui.hud.onEvent({ type: 'aviso', text: 'Seção fechando' }); },
  aereo() { Object.assign(frame, { phase: 'air', points: 3840, pending: 1500, mult: 3, chain: 3, comboTime: 0.22, speed: 38, progress: 0.44, air: true, airTime: 0.8, spin: 372 }); ui.hud.update(frame); ui.hud.onEvent({ type: 'recorde', text: 'Novo recorde da praia' }); },
  queda() {
    Object.assign(frame, { phase: 'air', points: 3840, pending: 1500, mult: 3, chain: 3, comboTime: 0.4, speed: 38, progress: 0.5 }); ui.hud.update(frame);
    Object.assign(frame, { phase: 'wipeout', pending: 0, mult: 1, chain: 0, comboTime: 0, speed: 12, balance: 0.05 }); ui.hud.update(frame);
    ui.hud.onEvent({ type: 'combo-perdido', points: 1500 }); ui.hud.onEvent({ type: 'queda', cause: 'Pouso torto' });
  },
  bateria() { Object.assign(frame, { phase: 'face', points: 5200, pending: 0, mult: 1, chain: 0, comboTime: 0, speed: 39, progress: 0.7, nota: 6.5 }, heatFrame()); ui.hud.update(frame); ui.hud.onEvent({ type: 'combo-fechado', points: 4500, mult: 3, count: 3 }); ui.hud.onEvent({ type: 'manobra', name: 'Rasgada de backside', points: 560, quality: 0.5, label: 'No limite' }); },
  canhoto() { MOMENTS.manobra(); },
  // aviso + nome da manobra + contador de tubo + equilíbrio + combo, tudo no máximo de largura
  tudo() {
    Object.assign(frame, { phase: 'face', points: 99999, pending: 12345, mult: 9.9, chain: 9, comboTime: 0.6, speed: 58, progress: 0.8, tube: true, tubeTime: 12.3, balance: 0.3, wavesLeft: frame.wavesLeft, need: frame.need });
    ui.hud.update(frame);
    ui.hud.onEvent({ type: 'combo-fechado', points: 12345, mult: 9.9, count: 9 });
    ui.hud.onEvent({ type: 'manobra', name: 'Tubo profundo', points: 12345, quality: 0.5, label: 'No limite' });
    ui.hud.onEvent({ type: 'aviso', text: AVISO_LONGO });
  },
  'tudo-bateria'() { Object.assign(frame, { nota: 10, wavesLeft: 2, need: 9.87, placing: 4, heatLabel: estado === 'legado' ? '' : 'Duas somando', heatValue: estado === 'legado' ? '' : '19,87' }); MOMENTS.tudo(); },
  // tudo ao mesmo tempo, com o aviso de última seção (a onda acaba por tempo) no lugar do aviso comum
  'tudo-fim'() { MOMENTS.tudo(); ui.hud.onEvent({ type: 'aviso', text: 'Última seção', kind: 'ultima', in: 2.5 }); },
  'ultima-secao'() { MOMENTS.manobra(); ui.hud.onEvent({ type: 'aviso', text: 'Última seção', kind: 'ultima', in: 2.5 }); },
  // plano de abertura: a câmera mostra a praia; do HUD fica só a pausa
  abertura() { Object.assign(frame, { phase: 'drop', points: 0, pending: 0, mult: 1, chain: 0, comboTime: 0, speed: 0, progress: 0, intro: 1.8 }); ui.hud.update(frame); },
  'tudo-canhoto'() { MOMENTS.tudo(); },
  // no ar, com giro, o aviso curto e a manobra anterior ainda na tela
  'tudo-ar'() {
    Object.assign(frame, { phase: 'air', points: 99999, pending: 12345, mult: 9.9, chain: 9, comboTime: 0.3, speed: 58, progress: 0.5, air: true, airTime: 1.5, spin: 1080, balance: 0.3 });
    ui.hud.update(frame);
    ui.hud.onEvent({ type: 'manobra', name: 'Air reverse', points: 12345, quality: 0.95, label: 'Perfeita' });
    ui.hud.onEvent({ type: 'aviso', text: 'A espuma vem vindo' });
  },
  // a queda com a frase mais comprida, o equilíbrio ainda na tela e o aviso
  'queda-longa'() {
    Object.assign(frame, { phase: 'face', points: 99999, pending: 12345, mult: 9.9, chain: 9, comboTime: 0.4, speed: 58, progress: 0.5, tube: true, tubeTime: 12.3, balance: 0.1 }); ui.hud.update(frame);
    ui.hud.onEvent({ type: 'aviso', text: AVISO_LONGO });
    ui.hud.onEvent({ type: 'combo-perdido', points: 12345 }); ui.hud.onEvent({ type: 'queda', cause: 'A bola de espuma te engoliu' });
  },
};
const AVISO_LONGO = 'A espuma te empurra: volte para a face';
// a dica mais comprida que o app manda hoje (src/app/lessons.js, lição do floater no esquema Borda: 116 letras)
const DICA_LONGA = { title: 'Floater', text: 'Saiu o aviso "Seção fechando"? Siga em frente e incline de leve para a crista: suba em diagonal para cima da espuma.', icon: 'onda', progress: 0.4 };
function moment(name) {
  const comp = name === 'bateria' || name === 'tudo-bateria' || state.rules === 'competitivo';
  Object.assign(frame, { tube: false, tubeTime: 0, air: false, airTime: 0, spin: 0, balance: 1, nota: comp ? 6.5 : null, intro: 0 }, HEAT_OFF);
  ui.overlay(null); ui.hide();
  ui.hud.show({ mode: name === 'bateria' || name === 'tudo-bateria' ? 'bateria' : 'livre', rules: comp ? 'competitivo' : 'arcade', scheme: 'direcao', lefty: name === 'canhoto' || name === 'tudo-canhoto', intro: name === 'abertura' });
  (MOMENTS[name] || MOMENTS.manobra)();
  // dica=1: a dica do treinador (a mais comprida de src/app/lessons.js) junto com o momento
  if (q.get('dica') === '1') ui.overlay('dica', DICA_LONGA);
  // as dicas de verdade da primeira onda (src/app/lessons.js): &dica=primeira (61 letras) e &dica=curta (40)
  else if (q.get('dica') === 'primeira') ui.overlay('dica', { title: 'Primeira onda', text: 'Arraste o polegar em direção à crista: a prancha sobe a onda.', icon: 'subir', progress: 0.3 });
  else if (q.get('dica') === 'curta') ui.overlay('dica', { title: 'Primeira onda', text: 'Suba de novo e vire com força lá em cima.', icon: 'batida', progress: 0.7 });
}

// ───────────────────────────── entrada pela URL ─────────────────────────────

function open(tela) {
  switch (tela) {
    case 'carregando': ui.show('carregando', variant === 'erro' ? { error: 'Este navegador não abriu os gráficos 3D (WebGL2). Tente atualizar o sistema ou abrir no Safari ou no Chrome.' } : { progress: 0.62, tip: 'Quanto mais tempo no tubo, mais os juízes gostam. Saia limpo.' }); break;
    case 'abertura': ui.show('abertura', { version: '2.0' }); break;
    case 'hud': moment(q.get('momento') || 'manobra'); break;
    case 'jogo': startWave(); break;
    case 'pausa':
      // &modo=bateria|campeonato: o menu em bateria, com o aviso de que reiniciar gasta a onda
      if (q.get('modo') === 'bateria' || q.get('modo') === 'campeonato') { state.mode = q.get('modo'); state.rules = 'competitivo'; moment('bateria'); } else moment('manobra');
      ui.overlay('pausa', pauseData());
      break;
    case 'contagem': moment('manobra'); ui.overlay('contagem', { n: 3 }); break;
    case 'dica': moment('manobra'); ui.overlay('dica', { title: 'Batida no lábio', text: 'Suba até o lábio e vire de volta na hora certa.', icon: 'batida', progress: 0.5 }); break;
    case 'replay': ui.hide(); ui.overlay('replay', { title: BEACH_BY_ID[state.beachId].name }); ui.replay.update({ t: 7.4, duration: 21.4, playing: false, speed: 0.5 }); break;
    case 'ajustes': state.fromGame = variant === 'jogo'; ui.show('ajustes', D.ajustes()); break;
    case 'praias': state.pendingMode = variant === 'bateria' ? 'bateria' : 'livre'; ui.show('praias', D.praias()); break;
    // no jogo, o resultado sempre vem depois de uma tela que já mostrou o perfil (a interface guarda o último)
    case 'resultado': if (variant === 'bateria') state.rules = 'competitivo'; ui.show('inicio', D.inicio()); ui.show('resultado', D.resultado()); break;
    default: if (D[tela]) ui.show(tela, D[tela]()); else ui.show('abertura', { version: '2.0' });
  }
}

window.__bancada = {
  state, frame, sim, open, moment, startWave, pause, heatView, pauseData,
  toast(text, kind) { ui.toast(text, kind); },
  data: (name) => D[name](),
};

if (q.get('painel') === '1') {
  const names = ['abertura', 'carregando', 'inicio', 'praias', 'quiver', 'ajustes', 'treino', 'resultado', 'bateria', 'campeonato', 'desafio', 'recordes', 'hud', 'jogo', 'pausa', 'contagem', 'dica', 'replay'];
  const nav = document.createElement('nav');
  nav.id = 'painel';
  nav.innerHTML = names.map((n) => `<a href="?tela=${n}&painel=1">${n}</a>`).join('');
  document.getElementById('app').appendChild(nav);
}

open(q.get('tela') || 'abertura');

// laço da bancada
let last = performance.now();
let seaT = 3.2;
drawSea(seaT);
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!frozen) { seaT += dt; drawSea(seaT); if (sim.active) stepSim(dt); }
  if (rep.active) {
    if (rep.playing && !frozen) { rep.t += dt * rep.speed; if (rep.t >= rep.duration) { rep.t = rep.duration; rep.playing = false; } }
    ui.replay.update({ t: rep.t, duration: rep.duration, playing: rep.playing, speed: rep.speed });
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
