// Fontes que chegam depois do primeiro quadro.
//
// No caminho crítico da página só fica a fonte dos títulos em itálico (a do logotipo, do "Toque para entrar na
// água" e dos botões grandes): ela é pré-carregada no HTML e declarada no CSS. As outras duas — o texto corrido
// (Sofia Sans) e os títulos retos (Sofia Sans Extra Condensed) — não disputam banda com o game.js: este módulo as
// busca DEPOIS que a interface desenhou o primeiro quadro, uma de cada vez, primeiro a do texto (a abertura usa).
//
// Chegar e aplicar são coisas separadas. Fonte nova muda a largura das palavras: aplicada no meio de uma tela, o
// texto requebra e as caixas andam. Por isso a fonte pronta só entra em `document.fonts` num momento em que nada
// pula aos olhos do jogador:
//   · na hora, se não há tela, ou se a tela é `carregando` ou `abertura` (linhas soltas e centradas, de altura
//     fixa: troca o desenho da letra, nenhuma caixa sai do lugar);
//   · senão, na próxima troca de tela, quando o HUD entra ou quando a interface some (`flush`).
// Enquanto a fonte reta dos títulos não entra, o navegador usa o itálico da mesma família (mesma largura de
// letra); o texto corrido usa a fonte do sistema.
//
// Sem a API FontFace (navegador muito antigo), as duas fontes entram por CSS, com `font-display: swap`.

const FACES = [
  { family: 'Sofia Sans', file: 'SofiaSans-VF.woff2' },
  { family: 'Sofia Sans Extra Condensed', file: 'SofiaSansExtraCondensed-VF.woff2' },
];
const MAX_TRIES = 3;

/** Pasta das fontes, a partir de onde o CSS da interface foi servido (public/css → public/fonts). */
function fontBase() {
  const link = document.querySelector('link[rel~="stylesheet"][href*="mare-alta"]');
  try { return new URL('../fonts/', link ? link.href : new URL('css/', document.baseURI)).href; } catch (e) { return 'fonts/'; }
}

/**
 * @param {HTMLElement} root  `#ui`; recebe `data-fontes="1"` quando as duas fontes estão valendo ("falha" se não vieram)
 * @param {{safe:()=>boolean, onApply?:()=>void}} o  `safe`: dá para trocar a fonte agora sem nada pular na tela?
 */
export function createFonts(root, o) {
  const base = fontBase();
  const ready = [];             // FontFace já carregados, esperando a hora de entrar
  let queue = FACES.slice();    // o que falta buscar, na ordem
  let failed = [];
  let busy = false;
  let started = false;
  let forced = false;
  let tries = 1;
  let settle;
  const done = new Promise((res) => { settle = res; });

  function finish(ok) {
    if (root.dataset.fontes) return;
    root.dataset.fontes = ok ? '1' : 'falha';
    settle(ok);
  }

  // Tudo buscado e nada esperando a vez: acabou (bem, ou com fonte que não veio depois das tentativas).
  function check() {
    if (busy || queue.length || ready.length) return;
    if (!failed.length) finish(true);
    else if (tries >= MAX_TRIES) finish(false);
  }

  function apply() {
    if (ready.length) {
      for (const face of ready) document.fonts.add(face);
      ready.length = 0;
      if (o.onApply) o.onApply();
    }
    check();
  }

  function next() {
    const def = queue.shift();
    if (!def) { busy = false; if (forced || o.safe()) apply(); else check(); return; }
    busy = true;
    let face;
    try { face = new FontFace(def.family, `url("${base}${def.file}") format("woff2")`, { style: 'normal', weight: '100 900', display: 'swap' }); } catch (e) { face = null; }
    const after = (ok) => {
      if (ok) { ready.push(face); if (forced || o.safe()) apply(); } else failed.push(def);
      next();
    };
    if (!face) { after(false); return; }
    face.load().then(() => after(true), () => after(false));
  }

  function begin() {
    if (started) return;
    started = true;
    if (typeof FontFace !== 'function' || !document.fonts || typeof document.fonts.add !== 'function') {
      // Sem a API: declara por CSS. O navegador busca quando o primeiro texto pedir e troca quando chegar.
      const css = FACES.map((f) => `@font-face{font-family:'${f.family}';font-style:normal;font-weight:100 900;font-display:swap;src:url('${base}${f.file}') format('woff2')}`).join('');
      const style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style);
      queue = [];
      finish(true);
      return;
    }
    next();
  }

  return {
    /** Promessa que resolve quando as fontes estão valendo (true) ou quando se desistiu delas (false). */
    done,
    /** Começa a buscar depois do primeiro quadro desenhado (dois `requestAnimationFrame`; com a aba escondida, um temporizador). */
    start() {
      if (started) return;
      let fired = false;
      const go = () => { if (!fired) { fired = true; begin(); } };
      requestAnimationFrame(() => requestAnimationFrame(go));
      setTimeout(go, 600);
    },
    /** Troca de tela, HUD entrando ou interface sumindo: a fonte pronta entra agora; a que falhou é pedida de novo. */
    flush() {
      if (!started) return;
      apply();
      if (!busy && failed.length && tries < MAX_TRIES) { tries += 1; queue = failed; failed = []; next(); }
    },
    /** Uma fonte acabou de chegar com uma tela segura aberta? (a interface chama quando a tela muda para uma segura) */
    settleIfSafe() { if (started && ready.length && o.safe()) apply(); },
    /** Busca já e aplica assim que chegar, com qualquer tela aberta. Só para a bancada e os testes de captura. */
    now() { forced = true; begin(); apply(); return done; },
  };
}
