// Bancada integrada: o jogo inteiro (simulação + render + áudio + controles + estados) com uma interface
// provisória de botões. Serve para testar a máquina de estados e a jogabilidade antes da interface final.
import { boot } from '../src/app/boot.js';
import { createSurfer, loadSurferAssets } from '../src/render/surfer/index.js';

const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const k in attrs) { if (k === 'on') e.addEventListener('click', attrs.on); else if (k === 'text') e.textContent = attrs.text; else e.setAttribute(k, attrs[k]); }
  for (const k of kids) if (k) e.append(k);
  return e;
};

function createStubUI(root, { onAction }) {
  const tela = h('div', { class: 'tela' }), hud = h('div', { id: 'hud' }), ev = h('div', { id: 'ev' });
  const pauseBtn = h('button', { id: 'pausa-btn', class: 'sec', text: 'II' }), sobre = h('div', { id: 'sobre' }), toast = h('div', { id: 'toast' });
  root.append(tela, hud, ev, pauseBtn, sobre, toast);
  const btn = (text, type, payload, cls) => h('button', { text, class: cls || '', 'data-acao': type, on: () => onAction(type, payload) });
  const sec = (text, type, payload) => btn(text, type, payload, 'sec');
  let last = {};
  const brief = (d) => JSON.stringify(d, (k, v) => (k === 'scenery' || k === 'about' || k === 'beaches' || k === 'regions' || k === 'options' || k === 'difficulties' || k === 'schemes' || k === 'grips' || k === 'tracks' ? undefined : v), 1).slice(0, 1500);

  const draw = {
    carregando: (d) => [h('h1', { text: d.error || 'Carregando…' })],
    abertura: () => [h('h1', { text: 'MARÉ ALTA' }), btn('TOQUE PARA COMEÇAR', 'abrir')],
    inicio: (d) => [h('h1', { text: `MARÉ ALTA · ${d.beach.name} · nível ${d.profile.level}` }),
      h('div', { class: 'linha' }, btn('SURFAR', 'surfar'), sec('Praias', 'ir', { to: 'praias' }), sec('Bateria', 'ir', { to: 'bateria' }), sec('Circuito', 'ir', { to: 'campeonato' }),
        sec('Desafio do dia', 'ir', { to: 'desafio' }), sec('Treino', 'ir', { to: 'treino' }), sec('Quiver', 'ir', { to: 'quiver' }), sec('Recordes', 'ir', { to: 'recordes' }), sec('Ajustes', 'ir', { to: 'ajustes' }))],
    praias: (d) => [h('h1', { text: `Praias (${d.mode}) · ${d.selected}` }),
      h('div', { class: 'linha' }, ...d.beaches.map((b) => { const x = sec(b.short || b.name, 'praia', { id: b.id }); x.setAttribute('aria-pressed', String(b.id === d.selected)); return x; })),
      ...['size', 'wind', 'tide', 'hour', 'side'].map((k) => h('div', { class: 'linha' }, ...d.options[`${k}s`].map((o) => { const x = sec(o.name, 'condicao', { key: k, value: o.id }); x.setAttribute('aria-pressed', String(d.conditions[k] === o.id)); return x; }))),
      h('div', { class: 'linha' }, ...d.difficulties.map((o) => { const x = sec(o.name, 'dificuldade', { id: o.id }); x.setAttribute('aria-pressed', String(d.difficulty === o.id)); return x; })),
      h('div', { class: 'linha' }, btn('SURFAR', 'surfar'), sec('Voltar', 'voltar'))],
    quiver: (d) => [h('h1', { text: 'Surfista e prancha' }),
      h('div', { class: 'linha' }, ...d.surfers.map((s) => { const x = sec(s.name, 'surfista', { id: s.id }); x.setAttribute('aria-pressed', String(s.id === d.surferId)); return x; })),
      h('div', { class: 'linha' }, ...d.boards.map((b) => { const x = sec(b.name + (b.locked ? ' 🔒' : ''), 'prancha', { id: b.id }); x.setAttribute('aria-pressed', String(b.id === d.boardId)); return x; })),
      sec('Voltar', 'voltar')],
    ajustes: (d) => [h('h1', { text: 'Ajustes' }),
      h('div', { class: 'linha' }, ...d.schemes.map((o) => { const x = sec(o.name, 'ajuste', { key: 'scheme', value: o.id }); x.setAttribute('aria-pressed', String(d.settings.scheme === o.id)); return x; })),
      h('div', { class: 'linha' }, sec(`Canhoto: ${d.settings.lefty}`, 'ajuste', { key: 'lefty', value: !d.settings.lefty }), sec(`Inverter Y: ${d.settings.invertY}`, 'ajuste', { key: 'invertY', value: !d.settings.invertY }),
        sec(`Sens −`, 'ajuste', { key: 'sensitivity', value: Math.max(0.5, d.settings.sensitivity - 0.25) }), sec(`Sens + (${d.settings.sensitivity})`, 'ajuste', { key: 'sensitivity', value: Math.min(2, d.settings.sensitivity + 0.25) })),
      h('pre', { text: brief(d.settings) }), sec('Voltar', 'voltar')],
    treino: (d) => [h('h1', { text: 'Treino' }), h('div', { class: 'linha' }, ...d.lessons.map((l) => sec(`${l.title} ${'★'.repeat(l.stars)}`, 'licao', { id: l.id }))), sec('Voltar', 'voltar')],
    resultado: (d) => [h('h1', { text: `${d.wave.points} pts${d.wave.nota != null ? ` · nota ${d.wave.nota}` : ''} · ${d.wave.endReason}` }), h('pre', { text: brief({ wave: d.wave, xp: d.xp, heat: d.heat && d.heat.status, daily: d.daily, lesson: d.lesson }) }),
      h('div', { class: 'linha' }, btn('MAIS UMA ONDA', 'outra-onda'), sec('Replay', 'replay'), sec('Trocar praia', 'trocar-praia'), sec('Início', 'voltar'))],
    bateria: (d) => [h('h1', { text: d.heat.title || 'Bateria' }), h('pre', { text: brief(d.heat) }), h('div', { class: 'linha' }, btn(d.heat.finished ? 'CONTINUAR' : 'PRÓXIMA ONDA', 'proxima-onda'), sec('Sair', 'voltar'))],
    campeonato: (d) => [h('h1', { text: 'Circuito Brasileiro' }), h('pre', { text: brief(d.champ) }), h('div', { class: 'linha' }, btn('DISPUTAR', 'disputar'), sec('Voltar', 'voltar'))],
    desafio: (d) => [h('h1', { text: 'Desafio do dia' }), h('pre', { text: brief(d.daily) }), h('div', { class: 'linha' }, btn('SURFAR', 'surfar'), sec('Voltar', 'voltar'))],
    recordes: (d) => [h('h1', { text: 'Recordes' }), h('pre', { text: brief(d.records) }), h('div', { class: 'linha' }, ...d.bestWaves.map((w) => sec(`▶ ${w.beach.short || w.beach.name} ${w.points}`, 'replay', { id: w.id }))), sec('Voltar', 'voltar')],
  };
  const render = () => { tela.replaceChildren(...(draw[api.current] ? draw[api.current](last) : [h('h1', { text: api.current })])); };
  const over = {
    pausa: () => { sobre.className = ''; return [h('h1', { text: 'PAUSA' }), btn('CONTINUAR', 'continuar'), sec('Reiniciar onda', 'reiniciar'), sec('Ajustes', 'ir', { to: 'ajustes' }), sec('Sair', 'sair')]; },
    contagem: (d) => { sobre.className = 'passa'; return [h('div', { class: 'num', text: String(d.n) })]; },
    dica: (d) => { sobre.className = 'passa'; return [h('div', { text: `${d.title}: ${d.text}` })]; },
    replay: (d) => { sobre.className = 'passa'; const row = h('div', { class: 'linha', style: 'pointer-events:auto' }, sec('⏯', 'replay-play'), sec('0,25×', 'replay-velocidade', { value: 0.25 }), sec('1×', 'replay-velocidade', { value: 1 }), sec('Câmera', 'replay-camera'), btn('Fechar', 'replay-sair')); return [h('div', { text: `REPLAY · ${d.title}` }), row]; },
  };
  let evTimer = 0, toastTimer = 0;
  const api = {
    current: null,
    show(name, data = {}) { api.current = name; last = data; tela.style.display = 'flex'; render(); },
    patch(data) { last = { ...last, ...data }; render(); },
    hide() { api.current = null; tela.style.display = 'none'; },
    overlay(name, data = {}) { if (!name) { sobre.style.display = 'none'; sobre.replaceChildren(); api.overlayName = null; return; } api.overlayName = name; sobre.style.display = 'flex'; sobre.replaceChildren(...over[name](data)); },
    toast(text) { toast.textContent = text; toast.style.display = 'block'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.style.display = 'none'; }, 2200); },
    resize() {},
    hud: {
      pauseButton: pauseBtn,
      show() { hud.style.display = 'block'; pauseBtn.style.display = 'block'; },
      hide() { hud.style.display = 'none'; pauseBtn.style.display = 'none'; ev.textContent = ''; },
      update(f) { hud.textContent = `${f.points} pts  +${Math.round(f.pending)} ×${f.mult}\n${f.speed} km/h  eq ${(f.balance * 100) | 0}%${f.tube ? `  TUBO ${f.tubeTime.toFixed(1)}s` : ''}${f.air ? `  AR ${f.airTime.toFixed(1)}s ${f.spin | 0}°` : ''}${f.nota != null ? `\nnota ${f.nota.toFixed(2)}  faltam ${f.wavesLeft} ondas  precisa ${f.need == null ? '—' : f.need.toFixed(2)}` : ''}`; },
      onEvent(e) { ev.textContent = e.type === 'manobra' ? `${e.name} · ${e.label} +${e.points}` : e.type === 'combo-fechado' ? `COMBO ×${e.mult} +${e.points}` : e.type === 'queda' ? e.cause : e.type === 'aviso' ? e.text : e.type; clearTimeout(evTimer); evTimer = setTimeout(() => { ev.textContent = ''; }, 1400); },
    },
    replay: { update() {} },
  };
  return api;
}

const game = boot({ canvas: document.getElementById('gl'), touch: document.getElementById('touch'), uiRoot: document.getElementById('ui'), createUI: createStubUI,
  createSurfer: async () => { await loadSurferAssets({ baseUrl: '../assets/character/' }); return createSurfer({}); } });
window.__game = game;
