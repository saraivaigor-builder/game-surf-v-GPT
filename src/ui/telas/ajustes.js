// Ajustes: controles, dificuldade, som, imagem e progresso. Cada mudança sai na hora como
// ação `ajuste {key, value}`; quem guarda é o app.
import { h, clear, svg } from '../dom.js';
import { icon } from '../icons.js';
import { topo, opcoes, botao } from '../pecas.js';
import { dec, QUALITY_NAMES } from '../formato.js';

export function ajustes(ctx) {
  const el = h('section.tela.tela--ajustes', { 'data-tela': 'ajustes' });
  let confirming = false;       // confirmação em dois passos para apagar o progresso
  let dragging = false;         // dedo num controle deslizante
  let pending = false;          // chegou dado novo durante o arrasto

  const set = (key) => (value) => ctx.act('ajuste', { key, value });

  function chave({ k, titulo, nota, valor, disabled }) {
    return h('button', {
      type: 'button', class: `chave${valor ? ' is-on' : ''}`, role: 'switch', 'aria-checked': valor ? 'true' : 'false',
      'aria-disabled': disabled ? 'true' : null, 'data-k': `chave:${k}`,
      onClick: disabled ? null : () => ctx.act('ajuste', { key: k, value: !valor }),
    },
    h('span.chave__txt', null, h('span.chave__rot', { text: titulo }), nota ? h('span.chave__nota', { text: nota }) : null),
    h('span.chave__trilho', { 'aria-hidden': 'true' }, h('i')));
  }

  function controle({ k, titulo, min, max, step, valor, fmt }) {
    const out = h('output.faixa__val', { text: fmt(valor) });
    const input = h('input.faixa__input', {
      type: 'range', min: String(min), max: String(max), step: String(step), value: String(valor), 'aria-label': titulo, 'data-k': `faixa:${k}`,
      style: { '--p': String((valor - min) / (max - min)) },
    });
    // O próprio controle escuta os seus eventos; nada global. Enquanto o dedo arrasta, a tela não é
    // redesenhada (o app pode responder com ui.patch a cada passo): o redesenho fica para o fim do gesto.
    const start = () => { dragging = true; };
    const end = () => { if (!dragging) return; dragging = false; if (pending) { pending = false; ctx.redraw(); } };
    input.addEventListener('pointerdown', start);
    input.addEventListener('touchstart', start, { passive: true });
    for (const ev of ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'change', 'blur']) input.addEventListener(ev, end);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      out.textContent = fmt(v);
      input.style.setProperty('--p', String((v - min) / (max - min)));
      ctx.act('ajuste', { key: k, value: v }, { quiet: true });
    });
    return h('label.faixa', null, h('span.faixa__rot', { text: titulo }), input, out);
  }

  function secao(ico, titulo, ...kids) {
    return h('section.ajustes__secao', { 'aria-label': titulo }, h('h2.secao', null, svg(icon(ico, { size: 20 })), h('span', { text: titulo })), ...kids);
  }

  function render(d, info = {}) {
    if (dragging && info.patch) { pending = true; return; }
    const s = d.settings || {};
    if (info.first) { confirming = false; dragging = false; pending = false; }
    const pct = (v) => `${Math.round(v * 100)}%`;
    clear(el);
    el.appendChild(topo({ titulo: 'Ajustes', onVoltar: () => ctx.act('voltar'), sub: d.fromGame ? 'A onda fica esperando.' : null }));

    const tracks = [{ id: 'auto', name: 'Automática' }, ...(d.tracks || []).filter((t) => t.id !== 'auto')];
    const qualities = ['auto', 'alta', 'media', 'baixa'].map((id) => ({ id, name: QUALITY_NAMES[id] }));
    const twoThumbs = s.grip === 'lados';
    const umToque = s.scheme === 'umtoque';

    const apagar = d.fromGame ? null : secao('lixo', 'Progresso',
      confirming
        ? h('div.confirma', { role: 'alertdialog', 'aria-label': 'Apagar todo o progresso?' },
          h('p.confirma__txt', { text: 'Apagar nível, recordes, pranchas liberadas e campeonato? Não dá para desfazer.' }),
          h('div.confirma__acoes', null,
            botao({ label: 'Manter', k: 'apagar:nao', onClick: () => { confirming = false; ctx.redraw(); } }),
            botao({ label: 'Apagar tudo', kind: 'perigo', k: 'apagar:sim', onClick: () => { confirming = false; ctx.act('apagar-progresso'); } })))
        : botao({ label: 'Apagar progresso', kind: 'fantasma', ico: 'lixo', k: 'apagar', cls: 'btn--perigo-suave', onClick: () => { confirming = true; ctx.redraw(); } }));

    el.appendChild(h('div.corpo.ajustes', { 'data-rolagem': 'ajustes' },
      secao('controle', 'Controles',
        opcoes({ titulo: 'Esquema', lista: d.schemes || [], valor: s.scheme, onPick: set('scheme'), k: 'scheme', max: 3 }),
        opcoes({ titulo: 'Pegada', lista: d.grips || [], valor: s.grip, onPick: set('grip'), k: 'grip', max: 2 }),
        chave({ k: 'lefty', titulo: 'Canhoto', nota: twoThumbs ? 'Troca os lados: a direção vai para a mão esquerda.' : 'Só vale na pegada Dois polegares.', valor: !!s.lefty && twoThumbs, disabled: !twoThumbs }),
        // No Um toque não há arrasto vertical para inverter: a opção fica apagada e diz por quê (como Canhoto fora dos dois polegares).
        chave({
          k: 'invertY', titulo: 'Inverter vertical', nota: umToque ? 'Não vale no esquema Um toque.' : 'Arrastar para baixo sobe a face.',
          valor: !!s.invertY && !umToque, disabled: umToque,
        }),
        controle({ k: 'sensitivity', titulo: 'Sensibilidade', min: 0.5, max: 2, step: 0.05, valor: s.sensitivity ?? 1, fmt: (v) => `${dec(v, 2)}×` })),
      secao('onda', 'Dificuldade',
        opcoes({ titulo: 'Ajuda da prancha', lista: d.difficulties || [], valor: s.difficulty, onPick: set('difficulty'), k: 'difficulty', max: 4 })),
      secao('som', 'Som',
        controle({ k: 'volMusic', titulo: 'Música', min: 0, max: 1, step: 0.05, valor: s.volMusic ?? 0.7, fmt: pct }),
        controle({ k: 'volSfx', titulo: 'Efeitos', min: 0, max: 1, step: 0.05, valor: s.volSfx ?? 0.8, fmt: pct }),
        controle({ k: 'volAmbience', titulo: 'Mar e vento', min: 0, max: 1, step: 0.05, valor: s.volAmbience ?? 0.8, fmt: pct }),
        opcoes({ titulo: 'Trilha', lista: tracks, valor: s.track || 'auto', onPick: set('track'), k: 'track', max: 3, nota: false })),
      secao('imagem', 'Imagem e sensação',
        opcoes({ titulo: 'Qualidade', lista: qualities, valor: s.quality || 'auto', onPick: set('quality'), k: 'quality', max: 4, nota: false }),
        chave({ k: 'cameraShake', titulo: 'Tremor de câmera', nota: 'A tela sacode nas batidas e nas quedas.', valor: !!s.cameraShake }),
        chave({ k: 'haptics', titulo: 'Vibração', nota: 'O aparelho vibra nas manobras, quando o navegador deixa.', valor: !!s.haptics })),
      apagar));
  }

  return { el, render };
}
