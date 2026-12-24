'use strict';
// Interface do MARÉ ALTA: todas as telas e sobreposições em cinco tamanhos de tela
// (390×844, 844×390, 667×375, 320×568 e 1024×768, todos com densidade 2).
//
//   node tests/e2e/ui-telas.cjs                 tudo (capturas + verificações + fluxo + HUD)
//   node tests/e2e/ui-telas.cjs --so=telas      só capturas e verificações de leiaute
//   node tests/e2e/ui-telas.cjs --so=fluxo      só navegação, HUD e regras do contrato
//   node tests/e2e/ui-telas.cjs --tela=praias   só as capturas cujo nome começa assim
//   node tests/e2e/ui-telas.cjs --vp=iphone-se  só os tamanhos de tela cujo nome começa assim
//   node tests/e2e/ui-telas.cjs --sem-capturas  verifica sem regravar os PNGs
//   node tests/e2e/ui-telas.cjs --so=fluxo --freio=6   fluxo com a CPU 6× mais lenta (prova que máquina lenta
//                                                não vira falha falsa: o toque que chega tarde repete o cenário)
//
// Salva docs/capturas/ui-<tela>-<viewport>.png e confere sozinho, em cada captura:
//   1. nenhum texto cortado nem vazando (caixa do texto contra os recortes e contra a tela;
//      scrollWidth/clientWidth e scrollHeight/clientHeight dos elementos);
//   2. nenhum controle tocável menor que 48 px; botão principal com 64 px ou mais;
//   3. nada interativo fora da área visível nem coberto por outra coisa;
//   4. nenhuma barra de rolagem horizontal;
//   5. com ui.hide(), toques no centro e nos cantos inferiores não disparam ação alguma e chegam
//      à camada de toque: só o botão de pausa responde;
//   6. nenhuma peça por cima de outra: no HUD (placar, combo, pausa, aviso, nome da manobra, medidores e a
//      dica do treinador, todos ligados ao mesmo tempo com os textos mais longos do jogo) e no resultado
//      (cada número e rótulo da faixa de estatísticas, com "99.999 ×9,9" de melhor combo);
//   7. fotos das praias: nenhum pedido de foto para praia sem `thumb`, nenhum 404 quando há `thumb`, e o
//      recorte de cada quadro parte do topo da foto e mostra pelo menos os 62% de cima (o marco da praia).
// Mais as regras do contrato: nada de listener em document/window/body, tela escondida com
// display:none + inert, zona do polegar livre no HUD, HUD sem mexer no DOM quando o texto não
// muda, recomeço em menos de 2 s, nenhuma requisição para fora, nenhum erro no console.
//
// Roda no Chromium headless do Playwright com emulação de toque. NÃO é Safari, NÃO é iOS e NÃO é
// aparelho físico: as áreas seguras (entalhe) são simuladas trocando as variáveis --st/--sr/--sb/--sl.
const { chromium } = require('playwright');
const { spawn, spawnSync } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const PORT = Number(process.env.UI_PORT || 5185);
const BASE = process.env.UI_BENCH || `http://localhost:${PORT}/dev/ui.html`;
const OUT = path.join(ROOT, 'docs/capturas');
const arg = (name) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : null; };
const ONLY = arg('so');
const FILTER = arg('tela');
const VP_FILTER = arg('vp');
const NO_SHOTS = process.argv.includes('--sem-capturas');
const FREIO = Number(arg('freio')) || 0;   // só no fluxo: CPU N vezes mais lenta, para exercitar a repetição do toque cedo demais

const VIEWPORTS = [
  { id: 'iphone-retrato', width: 390, height: 844, notch: { st: 59, sr: 0, sb: 34, sl: 0 } },
  { id: 'iphone-paisagem', width: 844, height: 390, notch: { st: 0, sr: 59, sb: 21, sl: 59 } },
  { id: 'iphone-se-paisagem', width: 667, height: 375 },
  { id: 'iphone-pequeno', width: 320, height: 568 },
  { id: 'ipad-paisagem', width: 1024, height: 768 },
].filter((v) => !VP_FILTER || v.id.startsWith(VP_FILTER));

// Cada captura: consulta da bancada + preparo opcional dentro da página.
const SHOTS = [
  { id: 'carregando', q: 'tela=carregando' },
  { id: 'carregando-erro', q: 'tela=carregando&variante=erro' },
  { id: 'abertura', q: 'tela=abertura' },
  { id: 'inicio', q: 'tela=inicio', notch: true },
  { id: 'inicio-avisos', q: 'tela=inicio', prep: () => { window.__bancada.toast('Nova prancha no quiver: Gun', 'conquista'); window.__bancada.toast('Não deu para salvar o replay desta onda', 'erro'); } },
  { id: 'praias', q: 'tela=praias', notch: true },
  { id: 'praias-condicoes', q: 'tela=praias', prep: () => { for (const s of document.querySelectorAll('#ui .tela:not([hidden]) [data-rolagem]')) if (s.dataset.rolagem !== 'trilho') s.scrollTop = s.scrollHeight; } },
  { id: 'praias-noronha', q: 'tela=praias&praia=cacimba' },
  { id: 'praias-noite', q: 'tela=praias&praia=arpoador&hora=noite' },
  // fotos das praias: todas (a rota do teste serve capturas do motor), só algumas, e endereço que não existe
  { id: 'praias-fotos', q: 'tela=praias&fotos=1', fotos: 'todas', notch: true },
  { id: 'praias-fotos-parte', q: 'tela=praias&praia=maresias&fotos=parte', fotos: 'parte' },
  { id: 'praias-fotos-falha', q: 'tela=praias&fotos=falha', fotos: 'falha' },
  { id: 'praias-fotos-sem2x', q: 'tela=praias&fotos=sem2x', fotos: 'sem2x' },
  { id: 'inicio-fotos', q: 'tela=inicio&fotos=1', fotos: 'todas' },
  // véu, não parede: a mesma tela com um quadro claro do motor atrás (no jogo, a câmera 3D na vista do line-up)
  { id: 'praias-fundo', q: 'tela=praias&fotos=1', fotos: 'todas', fundo: true, notch: true },
  { id: 'praias-fundo-condicoes', q: 'tela=praias&fotos=1', fotos: 'todas', fundo: true, prep: () => { const t = document.querySelector('#ui .tela:not([hidden])'); const b = t.querySelector('[data-k="ver-condicoes"]'); if (b && b.checkVisibility()) b.click(); else for (const s of t.querySelectorAll('[data-rolagem]')) if (s.dataset.rolagem !== 'trilho') s.scrollTop = s.scrollHeight; } },
  { id: 'quiver', q: 'tela=quiver' },
  { id: 'quiver-bloqueada', q: 'tela=quiver', prep: () => { const b = document.querySelector('#ui .tabua.is-trancado'); if (b) { b.click(); const again = document.querySelector('#ui .tabua.is-trancado'); if (again) again.scrollIntoView({ block: 'start' }); } }, wait: 250 },
  { id: 'ajustes', q: 'tela=ajustes' },
  { id: 'ajustes-fim', q: 'tela=ajustes', prep: () => { const s = document.querySelector('#ui .tela:not([hidden]) [data-rolagem]'); if (s) s.scrollTop = s.scrollHeight; } },
  { id: 'ajustes-apagar', q: 'tela=ajustes', prep: () => { const b = document.querySelector('#ui [data-k="apagar"]'); if (b) { b.click(); const s = document.querySelector('#ui .tela:not([hidden]) [data-rolagem]'); if (s) s.scrollTop = s.scrollHeight; } }, wait: 250 },
  { id: 'ajustes-na-pausa', q: 'tela=ajustes&variante=jogo' },
  { id: 'treino', q: 'tela=treino' },
  { id: 'resultado', q: 'tela=resultado', wait: 950, notch: true },
  { id: 'resultado-competitivo', q: 'tela=resultado&regras=competitivo', wait: 950 },
  { id: 'resultado-recorde', q: 'tela=resultado&variante=recorde', wait: 1300 },
  { id: 'resultado-queda', q: 'tela=resultado&variante=vazio', wait: 950 },
  { id: 'resultado-bateria', q: 'tela=resultado&regras=competitivo&variante=bateria', wait: 950 },
  // números no limite: melhor combo "99.999 ×9,9", cinco dígitos em tudo, a frase de fim mais comprida
  { id: 'resultado-extremo', q: 'tela=resultado&variante=extremo', wait: 950 },
  { id: 'resultado-extremo-competitivo', q: 'tela=resultado&regras=competitivo&variante=extremo', wait: 950 },
  // o resultado como chega no jogo (sozinho, por cima da onda): 300 ms depois, ainda desarmado
  { id: 'resultado-chegando', q: 'tela=hud&momento=manobra', prep: () => { const ui = window.__ui; ui.hud.hide(); ui.show('resultado', window.__bancada.data('resultado')); }, wait: 200, armando: true },
  { id: 'bateria', q: 'tela=bateria' },
  { id: 'bateria-fim', q: 'tela=bateria&variante=fim' },
  { id: 'campeonato', q: 'tela=campeonato' },
  { id: 'desafio', q: 'tela=desafio' },
  { id: 'desafio-feito', q: 'tela=desafio&variante=feito' },
  { id: 'recordes', q: 'tela=recordes' },
  { id: 'recordes-vazio', q: 'tela=recordes&variante=vazio' },
  { id: 'hud-manobra', q: 'tela=hud&momento=manobra', hud: 'manobra', notch: true },
  { id: 'hud-tubo', q: 'tela=hud&momento=tubo&hora=meio-dia', hud: 'tubo' },
  { id: 'hud-aereo', q: 'tela=hud&momento=aereo', hud: 'aereo' },
  { id: 'hud-queda', q: 'tela=hud&momento=queda', hud: 'queda' },
  { id: 'hud-bateria', q: 'tela=hud&momento=bateria&hora=manha', hud: 'bateria' },
  { id: 'hud-canhoto', q: 'tela=hud&momento=canhoto', hud: 'canhoto' },
  // tudo ao mesmo tempo, com os textos mais longos que o jogo manda: nada pode ficar por cima de nada
  { id: 'hud-tudo', q: 'tela=hud&momento=tudo', hud: 'tudo', notch: true },
  { id: 'hud-tudo-dica', q: 'tela=hud&momento=tudo&dica=1', hud: 'tudo', notch: true },
  // (sem dica: o treinador só existe no treino, que é sempre arcade; ver src/app/game.js)
  { id: 'hud-tudo-competitivo', q: 'tela=hud&momento=tudo&regras=competitivo', hud: 'tudo' },
  { id: 'hud-tudo-bateria', q: 'tela=hud&momento=tudo-bateria', hud: 'tudo-bateria' },
  { id: 'hud-tudo-canhoto', q: 'tela=hud&momento=tudo-canhoto&dica=1', hud: 'tudo-canhoto' },
  { id: 'hud-tudo-ar', q: 'tela=hud&momento=tudo-ar&dica=1', hud: 'tudo-ar' },
  { id: 'hud-queda-longa', q: 'tela=hud&momento=queda-longa&dica=1', hud: 'queda-longa' },
  { id: 'dica', q: 'tela=dica', hud: 'dica' },
  { id: 'pausa', q: 'tela=pausa', notch: true },
  { id: 'contagem', q: 'tela=contagem', prep: () => { window.__ui.overlay('contagem', { n: 3 }); }, wait: 300 },
  { id: 'replay', q: 'tela=replay', notch: true },
];

// ───────────────────────────── bancada no ar ─────────────────────────────

const reachable = () => new Promise((resolve) => {
  const req = http.get(BASE, { timeout: 1500 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
  req.on('error', () => resolve(false));
  req.on('timeout', () => { req.destroy(); resolve(false); });
});
let server = null;
let buildNote = '';
// Reserva: outro agente pode estar com o jogo quebrado no meio de uma edição, e aí o build completo falha por
// causa de um arquivo que não é da interface. Nesse caso empacota só a bancada da interface (mesmas opções do
// tools/build.mjs, com o esbuild que já é dependência do projeto) e serve dist-ui daqui mesmo.
async function benchOnlyBuild() {
  const esbuild = require(path.join(ROOT, 'node_modules/esbuild'));
  const dist = path.join(ROOT, 'dist-ui');
  fs.mkdirSync(path.join(dist, 'dev'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'public'), dist, { recursive: true });
  fs.cpSync(path.join(ROOT, 'dev/ui.html'), path.join(dist, 'dev/ui.html'));
  await esbuild.build({
    bundle: true, format: 'esm', target: ['es2020', 'safari15'], sourcemap: 'inline', legalComments: 'none', define: { __DEV__: 'true' }, logLevel: 'silent',
    entryPoints: [path.join(ROOT, 'dev/ui.entry.js')], outdir: path.join(dist, 'dev'), entryNames: '[name]',
  });
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
function serveDist() {
  const dist = path.join(ROOT, 'dist-ui');
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(dist, p);
    if (!file.startsWith(dist)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end('404'); }
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(data);
    });
  });
  return new Promise((resolve, reject) => { srv.on('error', reject); srv.listen(PORT, () => resolve(srv)); });
}
async function ensureBench() {
  if (process.env.UI_BENCH) return;
  const build = spawnSync(process.execPath, ['tools/build.mjs', '--dev', '--out', 'dist-ui'], { cwd: ROOT, encoding: 'utf8' });
  if (build.status !== 0) {
    const why = (`${build.stdout}${build.stderr}`.split('\n').find((l) => /ERROR/.test(l)) || 'erro de build').trim();
    await benchOnlyBuild();      // se a falha for da própria interface, este build também falha e o teste para aqui
    buildNote = `AVISO: o build completo (tools/build.mjs) falhou fora da interface: ${why}. Rodou com o build só da bancada da interface; assets/game.js em dist-ui pode estar velho ou faltando.`;
    if (!(await reachable())) { const srv = await serveDist(); server = { kill: () => srv.close() }; }
    return;
  }
  if (await reachable()) return;
  server = spawn(process.execPath, ['tools/build.mjs', '--dev', '--out', 'dist-ui', '--serve', '--port', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
  for (let i = 0; i < 60 && !(await reachable()); i++) await new Promise((r) => setTimeout(r, 250));
  if (!(await reachable())) { server.kill(); server = null; throw new Error(`a bancada não respondeu em ${BASE}`); }
}
function stopBench() { if (server) { server.kill(); server = null; } }

// ───────────────────────────── resultado ─────────────────────────────

const failures = [];
let checks = 0;
let shots = 0;
function ok(cond, where, msg) {
  checks += 1;
  if (!cond) failures.push(`${where}: ${msg}`);
  return !!cond;
}

// Roda antes de qualquer script da página: registra listeners pendurados em document/window/body.
function spyGlobals() {
  window.__globais = [];
  // Só conta o que vem dos scripts da página: o próprio Playwright pendura listeners na janela.
  const fromPage = () => /\/(dev|assets)\/[^\s)]+\.js/.test(String(new Error().stack));
  const orig = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function patched(type, fn, opts) {
    if ((this === window || this === document || this === document.documentElement || (document.body && this === document.body)) && fromPage()) window.__globais.push(`listener "${type}"`);
    return orig.call(this, type, fn, opts);
  };
  for (const name of ['alert', 'confirm', 'prompt']) window[name] = () => { window.__globais.push(`chamou ${name}()`); return true; };
  const ls = Object.getOwnPropertyDescriptor(window, 'localStorage');
  if (ls && ls.configurable) Object.defineProperty(window, 'localStorage', { configurable: true, get() { if (fromPage()) window.__globais.push('leu localStorage'); return ls.get.call(window); } });
}

// ───────────────────────────── auditoria de leiaute (dentro da página) ─────────────────────────────

function audit(opt) {
  const W = window.innerWidth; const H = window.innerHeight;
  const ui = document.getElementById('ui');
  const out = [];
  const seen = new Set();
  const desc = (el) => {
    const cls = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : '';
    const txt = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 36);
    return `${el.tagName.toLowerCase()}${cls}${txt ? ` "${txt}"` : ''}`;
  };
  const add = (kind, el, extra) => { const key = `${kind}|${desc(el)}`; if (seen.has(key)) return; seen.add(key); out.push(`${kind}: ${desc(el)}${extra ? ` (${extra})` : ''}`); };
  const vis = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true });
  const px = (n) => Math.round(n * 10) / 10;
  const scrolls = (cs, axis) => { const v = axis === 'x' ? cs.overflowX : cs.overflowY; return v === 'auto' || v === 'scroll'; };

  // 4. barra de rolagem horizontal
  const de = document.documentElement;
  if (de.scrollWidth > W + 0.5 || document.body.scrollWidth > W + 0.5) out.push(`rolagem horizontal na página: ${de.scrollWidth} > ${W}`);
  if (de.scrollHeight > H + 0.5) out.push(`página mais alta que a tela: ${de.scrollHeight} > ${H}`);
  if (window.scrollX !== 0 || window.scrollY !== 0) out.push('a página rolou');

  const all = [ui, ...ui.querySelectorAll('*')].filter((el) => !(el instanceof SVGElement) && vis(el));
  // texto só para leitor de tela: a classe .sr, ou a mesma técnica aplicada por media query (1 px recortado)
  const forReaders = (el) => {
    if (el.closest('.sr')) return true;
    for (let n = el; n && n !== ui; n = n.parentElement) { const c = getComputedStyle(n); if (c.position === 'absolute' && c.clipPath === 'inset(50%)' && n.offsetWidth <= 1) return true; }
    return false;
  };

  // 1a. scrollWidth/clientWidth e scrollHeight/clientHeight
  for (const el of all) {
    const cs = getComputedStyle(el);
    if (cs.display === 'inline' || el.clientWidth === 0) continue;
    if (forReaders(el)) continue;
    const intended = el.hasAttribute('data-rolagem');
    if (el.scrollWidth > el.clientWidth + 1 && !(intended && scrolls(cs, 'x'))) add('conteúdo mais largo que a caixa', el, `${el.scrollWidth} > ${el.clientWidth}`);
    if (cs.overflowY !== 'visible' && !scrolls(cs, 'y') && el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0) add('conteúdo cortado na altura', el, `${el.scrollHeight} > ${el.clientHeight}`);
    if (scrolls(cs, 'y') && !intended && el.scrollHeight > el.clientHeight + 1) add('rolagem vertical não prevista', el, `${el.scrollHeight} > ${el.clientHeight}`);
  }

  // 1b. cada trecho de texto contra os recortes dos ancestrais e contra a tela
  const walker = document.createTreeWalker(ui, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.data.trim()) continue;
    const p = n.parentElement;
    if (!p || forReaders(p) || !vis(p)) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.width < 0.5 || r.height < 0.5) continue;
      let inX = false; let inY = false;
      for (let a = p; a && a !== ui.parentElement; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if (cs.display === 'contents') continue;          // sem caixa: não recorta nada
        const ar = a.getBoundingClientRect();
        const sx = scrolls(cs, 'x'); const sy = scrolls(cs, 'y');
        if (!inX && cs.overflowX !== 'visible' && !sx && (r.left < ar.left - 1 || r.right > ar.right + 1)) add('texto cortado na largura', p, `por ${desc(a)}`);
        if (!inY && cs.overflowY !== 'visible' && !sy && (r.top < ar.top - 1 || r.bottom > ar.bottom + 1)) add('texto cortado na altura', p, `por ${desc(a)}`);
        if (sx) inX = true;
        if (sy) inY = true;
      }
      if (!inX && (r.left < -0.5 || r.right > W + 0.5)) add('texto fora da tela na largura', p, `${px(r.left)}..${px(r.right)} de ${W}`);
      if (!inY && (r.top < -0.5 || r.bottom > H + 0.5)) add('texto fora da tela na altura', p, `${px(r.top)}..${px(r.bottom)} de ${H}`);
    }
  }

  // 2 e 3. controles tocáveis: tamanho, dentro da tela, alcançáveis
  const SEL = 'button, a[href], input, select, textarea, [role="button"], [role="radio"], [role="switch"], [role="tab"], [tabindex]:not([tabindex="-1"])';
  const controls = [...ui.querySelectorAll(SEL)].filter(vis);
  const restore = [];
  for (const el of controls) {
    let r = el.getBoundingClientRect();
    if (r.width < 48 - 0.5 || r.height < 48 - 0.5) add('controle menor que 48 px', el, `${px(r.width)}×${px(r.height)}`);
    if (el.matches('.btn--heroi') && r.height < 64 - 0.5) add('botão principal menor que 64 px', el, `${px(r.height)}`);
    // rolagens previstas em volta do controle
    const scrollers = [];
    for (let a = el.parentElement; a && a !== ui; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if ((scrolls(cs, 'y') && a.scrollHeight > a.clientHeight + 1) || (scrolls(cs, 'x') && a.scrollWidth > a.clientWidth + 1)) scrollers.push(a);
    }
    for (const s of scrollers) {
      restore.push([s, s.scrollLeft, s.scrollTop]);
      const sr = s.getBoundingClientRect();
      r = el.getBoundingClientRect();
      s.scrollTop += (r.top + r.height / 2) - (sr.top + sr.height / 2);
      s.scrollLeft += (r.left + r.width / 2) - (sr.left + sr.width / 2);
    }
    r = el.getBoundingClientRect();
    if (r.left < -0.5 || r.top < -0.5 || r.right > W + 0.5 || r.bottom > H + 0.5) { add('controle fora da área visível', el, `${px(r.left)},${px(r.top)} a ${px(r.right)},${px(r.bottom)} em ${W}×${H}`); continue; }
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!hit || !(el === hit || el.contains(hit))) add('controle coberto', el, hit ? `por ${desc(hit)}` : 'nada no ponto');
    if (!el.matches('button, a, input') ) continue;
    if (el.tagName === 'BUTTON' && !(el.getAttribute('aria-label') || el.textContent.trim())) add('botão sem nome acessível', el);
  }
  for (let i = restore.length - 1; i >= 0; i--) { const [s, x, y] = restore[i]; s.scrollLeft = x; s.scrollTop = y; }
  if (ui.scrollTop !== 0 || ui.scrollLeft !== 0) out.push('#ui rolou');

  // telas escondidas: display:none + inert
  for (const t of ui.querySelectorAll('.tela')) {
    const hidden = getComputedStyle(t).display === 'none';
    if (t.hidden !== hidden) add('tela com hidden e display diferentes', t);
    if (hidden && !t.inert) add('tela escondida sem inert', t);
    if (!hidden && t.inert) add('tela visível com inert', t);
  }

  // zona do polegar durante a onda, e o surfista livre
  if (opt && opt.zone) {
    const land = W > H;
    const phone = W / H > 1.6;
    // Onde o surfista aparece nas câmeras do jogo (medido nas capturas docs/capturas/render-camera-*.png e em
    // src/render/camera.js: deitado ele fica a ±0,28 meia-largura do centro, para o lado da espuma).
    const boxes = !land ? [[0.2, 0.46, 0.8, 0.7]] : phone ? [[0.31, 0.2, 0.44, 0.52], [0.56, 0.2, 0.69, 0.52]] : [[0.35, 0.33, 0.46, 0.6], [0.54, 0.33, 0.65, 0.6]];
    const nodes = [...ui.querySelectorAll('.hud *, .sobre .dica, .sobre .dica *')].filter((el) => vis(el) && !el.matches('.hud__veu, .hud__centro, .hud__ctx'));
    for (const el of nodes) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (!land && r.bottom > (H * 2) / 3 + 0.5) add('HUD no terço inferior', el, `base em ${px(r.bottom)} de ${H}`);
      if (land && r.bottom > H * 0.5 && (r.left < W * 0.3 || r.right > W * 0.7)) add('HUD num canto inferior', el, `${px(r.left)}..${px(r.right)} × ${px(r.bottom)}`);
      for (const [x0, y0, x1, y1] of boxes) {
        if (r.right > x0 * W && r.left < x1 * W && r.bottom > y0 * H && r.top < y1 * H) add('HUD sobre o surfista', el, `${px(r.left)},${px(r.top)} a ${px(r.right)},${px(r.bottom)}`);
      }
    }
  }
  // botões da faixa de ações não passam por cima de área de rolagem (o degradê pode; o botão, não)
  for (const dock of ui.querySelectorAll('.tela:not([hidden]) .base, .tela:not([hidden]) .res__acoes')) {
    const tela = dock.closest('.tela');
    for (const b of dock.querySelectorAll('button')) {
      if (!vis(b)) continue;
      const br = b.getBoundingClientRect();
      for (const sc of tela.querySelectorAll('*')) {
        if (dock.contains(sc) || sc.contains(dock)) continue;
        const cs = getComputedStyle(sc);
        if (cs.display === 'contents' || !(scrolls(cs, 'y') || scrolls(cs, 'x'))) continue;
        const r = sc.getBoundingClientRect();
        if (r.width > 1 && r.height > 1 && r.right > br.left + 1 && r.left < br.right - 1 && r.bottom > br.top + 1 && r.top < br.bottom - 1) add('botão da faixa de ações por cima da área de rolagem', b, `${px(br.top)} < ${px(r.bottom)} de ${desc(sc)}`);
      }
    }
  }
  return out;
}

// Peças que não podem ficar uma por cima da outra. Compara a caixa de cada peça e também a tinta do texto dela
// (o texto pode vazar da caixa sem ninguém recortar, que foi como "11.575 ×2,5" invadiu a célula vizinha).
function overlapAudit(opt) {
  const ui = document.getElementById('ui');
  const vis = (el) => el.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true, opacityProperty: true, checkOpacity: true });
  const px = (n) => Math.round(n * 10) / 10;
  const ink = (el) => {
    const b = el.getBoundingClientRect();
    const r = document.createRange(); r.selectNodeContents(el);
    let x0 = b.left, y0 = b.top, x1 = b.right, y1 = b.bottom;
    // a tinta só alarga na horizontal: na vertical vale a caixa (a altura de linha), porque o retângulo do texto
    // mede a fonte inteira, com ascendente e descendente, e não o desenho dos algarismos
    for (const c of r.getClientRects()) { if (c.width < 0.5 || c.height < 0.5) continue; x0 = Math.min(x0, c.left); x1 = Math.max(x1, c.right); if (!opt.inkX) { y0 = Math.min(y0, c.top); y1 = Math.max(y1, c.bottom); } }
    return { left: x0, top: y0, right: x1, bottom: y1 };
  };
  const name = (el) => `${el.className.toString().split(' ')[0]} "${(el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 22)}"`;
  const items = [];
  for (const sel of opt.pieces) for (const el of ui.querySelectorAll(sel)) {
    if (!vis(el) || el.closest('[hidden]')) continue;
    if (opt.needsText && el.matches(opt.needsText) && !(el.textContent || '').trim()) continue;
    const r = ink(el);
    if (r.right - r.left < 1 || r.bottom - r.top < 1) continue;
    items.push({ el, r });
  }
  const out = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 0.75 && h > 0.75) out.push(`${name(a.el)} por cima de ${name(b.el)} (${px(w)}×${px(h)} px)`);
  }
  // cada peça inteira dentro da tela (HUD; nas telas que rolam, o que está abaixo da dobra não conta)
  if (opt.onScreen) for (const { el, r } of items) if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`${name(el)} sai da tela (${px(r.left)},${px(r.top)} a ${px(r.right)},${px(r.bottom)})`);
  return { n: items.length, out };
}
// HUD: placar (linha a linha), combo, pausa, aviso, manobra, medidores e a dica do treinador.
const HUD_PIECES = { pieces: ['.hud__pontos > .hud__num', '.hud__pontos > .hud__rot', '.hud__ganho', '.hud__nota', '.hud__onda', '.hud__vel', '.hud__bateria.is-on', '.hud__pausa', '.hud__combo.is-on, .hud__combo.is-perdido', '.hud__aviso.is-on', '.hud__manobra-nome', '.hud__manobra-sub', '.hud__tubo.is-on', '.hud__ar.is-on', '.hud__equi.is-on', '.sobre .dica'], needsText: '.hud__manobra-nome, .hud__manobra-sub, .hud__ganho', inkX: true, onScreen: true };
// resultado: cada número e cada rótulo da faixa de estatísticas, o placar e as linhas de manobra
const RES_PIECES = { pieces: ['.res__stats .stat__val', '.res__stats .stat__rot', '.res__num', '.res__selo', '.res__recorde', '.juiz', '.manobra__nome', '.manobra__qual', '.manobra__pts', '.res__fim', '.res__pico', '.xp__ganho', '.xp__nivel'], inkX: true };

// Recorte das fotos. As fotos do jogo são capturas 16:9 do line-up: céu em cima, o marco da praia acima do
// horizonte, mar embaixo. Em qualquer quadro (cartão em pé, tira, faixa da ficha, atalho) a janela à vista tem de
// começar no topo da foto e descer pelo menos até 62% da altura: o terço de cima fica inteiro e, nas capturas
// docs/capturas/cenario-<id>-lineup.png, o marco também (ele fica entre 28% e 62% da altura).
function cropAudit() {
  const out = []; let n = 0; let min = 1;
  for (const img of document.querySelectorAll('#ui .tela:not([hidden]) img.postal__foto')) {
    if (!img.checkVisibility()) continue;
    const cs = getComputedStyle(img); const b = img.getBoundingClientRect(); const box = img.parentElement.getBoundingClientRect();
    if (b.width < 2 || b.height < 2) continue;
    n += 1;
    const pos = cs.objectPosition.split(' '); const py = parseFloat(pos[1] || '50') / 100;
    const frac = Math.min(1, (16 / 9) / (b.width / b.height));            // parte da altura da foto que cabe na janela
    const top = py * (1 - frac), bottom = top + frac;
    min = Math.min(min, bottom);
    const tag = `${img.closest('.cartao, .capa, .atalho, .proxima, .desafio__pico, .pico')?.className.toString().split(' ')[0] || 'foto'} ${Math.round(b.width)}×${Math.round(b.height)} em ${Math.round(box.width)}×${Math.round(box.height)}`;
    if (cs.objectFit !== 'cover') out.push(`${tag}: object-fit ${cs.objectFit}`);
    if (top > 0.005 || bottom < 0.62) out.push(`${tag}: mostra de ${Math.round(top * 100)}% a ${Math.round(bottom * 100)}% da altura da foto (tem de ir do topo até pelo menos 62%)`);
    if (b.right > box.right + 0.5 || b.left < box.left - 0.5 || Math.abs(b.height - box.height) > 1) out.push(`${tag}: a foto sai do quadro`);
  }
  return { n, min, out };
}

// ───────────────────────────── capturas ─────────────────────────────

// Fotos das praias: as definitivas chegam em public/assets/praias/<id>.jpg (e <id>@2x.jpg). Enquanto um arquivo
// não existe, o teste serve no lugar uma captura do motor que já está em docs/capturas, só para conferir recorte,
// contraste e a troca postal → foto. Endereços "nao-existe-*" respondem 404 de propósito.
const STAND_INS = ['render-menu-paisagem.png', 'render2-praia.png', 'render-ombro-paisagem.png', 'render-parede-paisagem.png', 'render-por-do-sol-paisagem.png', 'render-amanhecer-paisagem.png', 'render-lateral-nublado-paisagem.png', 'render-espuma-paisagem.png']
  .map((f) => path.join(OUT, f)).filter((f) => fs.existsSync(f));
const hudWorst = [];
let cropMin = 1;
// As capturas do line-up têm 844×390; as fotos do jogo são 16:9. O recorte pelo meio da largura mantém o
// enquadramento vertical (céu, marco, mar), que é o que o recorte dos cartões precisa preservar.
const LINEUPS = new Map();
async function prepareLineups(browser) {
  const files = fs.readdirSync(OUT).filter((f) => /^cenario-[a-z-]+-lineup\.png$/.test(f));
  if (!files.length) return;
  const context = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  for (const f of files) {
    const data = fs.readFileSync(path.join(OUT, f)).toString('base64');
    await page.setContent(`<body style="margin:0;background:#000"><img src="data:image/png;base64,${data}" style="display:block;width:100vw;height:100vh;object-fit:cover">`);
    await page.waitForFunction(() => document.images[0].complete && document.images[0].naturalWidth > 0);
    LINEUPS.set(f.replace(/^cenario-/, '').replace(/-lineup\.png$/, ''), await page.screenshot({ type: 'png' }));
  }
  await context.close();
}
const photos = { reais: 0, lineup: 0, substitutas: 0, ausentes: 0, pedidos: [] };
function photoRoute(route) {
  const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
  if (!name.startsWith('__fundo')) photos.pedidos.push(name);
  if (name.startsWith('__fundo')) { const f = path.join(OUT, name.includes('retrato') ? 'render-menu-retrato.png' : 'render-menu-paisagem.png'); return fs.existsSync(f) ? route.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(f) }) : route.fulfill({ status: 404, body: '' }); }
  if (fs.existsSync(path.join(ROOT, 'public/assets/praias', name))) { photos.reais += 1; return route.continue(); }
  if (name.startsWith('nao-existe') || (name.startsWith('so1x-') && name.includes('@2x'))) { photos.ausentes += 1; photos.pedidos.push('404'); return route.fulfill({ status: 404, contentType: 'text/plain', body: '' }); }
  // a vista do line-up da própria praia (docs/capturas/cenario-<id>-lineup.png), recortada para 16:9 como as fotos do jogo
  const lineup = LINEUPS.get(name.replace(/^so1x-/, '').replace(/(@2x)?\.jpg$/, ''));
  if (lineup) { photos.lineup += 1; return route.fulfill({ status: 200, contentType: 'image/png', body: lineup }); }
  if (!STAND_INS.length) { photos.ausentes += 1; photos.pedidos.push('404'); return route.fulfill({ status: 404, contentType: 'text/plain', body: '' }); }
  let hash = 0; for (const ch of name.replace('@2x', '')) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  photos.substitutas += 1;
  return route.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(STAND_INS[hash % STAND_INS.length]) });
}

async function newPage(browser, vp, extra = {}) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, ...extra });
  await context.addInitScript(spyGlobals);
  await context.route('**/assets/praias/*', photoRoute);
  const page = await context.newPage();
  const log = { errors: [], external: [] };
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.errors.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => log.errors.push(`exceção: ${e.message}`));
  page.on('requestfailed', (r) => log.errors.push(`requisição falhou: ${r.url()}`));
  page.on('request', (r) => { const u = r.url(); if (!u.startsWith(new URL(BASE).origin) && !u.startsWith('data:') && !u.startsWith('blob:')) log.external.push(u); });
  return { context, page, log };
}

async function open(page, q) {
  await page.goto(`${BASE}?${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__ui);
  await page.evaluate(() => document.fonts.ready);
  // a primeira tela da bancada nasce "vinda do jogo": espera armar (botões acesos) antes de mexer ou fotografar
  await page.waitForFunction(() => !document.getElementById('ui').dataset.armando, null, { timeout: 4000 });
}

// Conferências próprias da tela de praias (pedidas pela direção): lista rolando numa direção só, cartão escolhido
// inteiro e descoberto, ficha legível sem rolar em paisagem, SURFAR fixo e sem passar por cima de nada.
function praiasAudit(opt) {
  const out = [];
  const tela = document.querySelector('#ui .tela--praias:not([hidden])');
  if (!tela) return ['tela de praias não está aberta'];
  const W = innerWidth; const H = innerHeight; const land = W > H;
  const px = (n) => Math.round(n * 10) / 10;
  const rail = tela.querySelector('.trilho');
  const sx = rail.scrollWidth > rail.clientWidth + 1; const sy = rail.scrollHeight > rail.clientHeight + 1;
  if (sx && sy) out.push('a lista de praias rola nas duas direções');
  if (land && sx) out.push('em paisagem a lista devia rolar só na vertical');
  if (!land && sy) out.push('em retrato a lista devia rolar só na horizontal');
  const rr = rail.getBoundingClientRect();
  const card = rail.querySelector('.cartao.is-sel');
  // parte visível de uma caixa: recortada por todas as áreas de rolagem acima dela
  const seen = (el) => {
    const r = el.getBoundingClientRect(); const v = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (let c = el.parentElement; c && c !== tela.parentElement; c = c.parentElement) {
      const cs = getComputedStyle(c); if (cs.overflowY === 'visible' && cs.overflowX === 'visible') continue;
      const k = c.getBoundingClientRect(); v.left = Math.max(v.left, k.left); v.top = Math.max(v.top, k.top); v.right = Math.min(v.right, k.right); v.bottom = Math.min(v.bottom, k.bottom);
    }
    return v;
  };
  const hits = (v, b) => v.right - v.left > 0.5 && v.bottom - v.top > 0.5 && v.right > b.left + 0.5 && v.left < b.right - 0.5 && v.bottom > b.top + 0.5 && v.top < b.bottom - 0.5;
  if (card && opt.scrolled && !land) { /* a página foi rolada até o fim: o trilho saiu de cena */ } else if (card) {
    const cr = card.getBoundingClientRect();
    if (cr.left < rr.left - 0.5 || cr.right > rr.right + 0.5 || cr.top < rr.top - 0.5 || cr.bottom > rr.bottom + 0.5 || cr.left < 0 || cr.right > W + 0.5 || cr.bottom > H + 0.5) out.push(`cartão selecionado cortado: ${px(cr.left)},${px(cr.top)} a ${px(cr.right)},${px(cr.bottom)} no trilho ${px(rr.left)},${px(rr.top)} a ${px(rr.right)},${px(rr.bottom)}`);
    for (const [fx, fy] of [[0.08, 0.08], [0.92, 0.08], [0.5, 0.5], [0.08, 0.92], [0.92, 0.92]]) {
      const hit = document.elementFromPoint(cr.left + cr.width * fx, cr.top + cr.height * fy);
      if (!hit || !card.contains(hit)) { out.push(`cartão selecionado coberto por ${hit ? (hit.className || hit.tagName) : 'nada'}`); break; }
    }
  } else if (!opt.otherRegion) out.push('nenhum cartão selecionado na lista');
  // cartão pela metade: em paisagem só pode sobrar cortada a última fileira (convite a rolar), nunca a de cima
  if (land) {
    const cut = [...rail.querySelectorAll('.cartao')].map((c) => c.getBoundingClientRect()).filter((c) => c.bottom > rr.top + 1 && c.top < rr.bottom - 1 && (c.top < rr.top - 0.5 || c.bottom > rr.bottom + 0.5));
    if (rail.scrollTop === 0 && cut.some((c) => c.top < rr.top - 0.5)) out.push('cartão cortado no topo da lista');
    const rows = new Set(cut.map((c) => Math.round(c.top)));
    if (rows.size > 1) out.push(`${rows.size} fileiras de cartões cortadas`);
  }
  const base = tela.querySelector('.base--praias'); const btn = base && base.querySelector('[data-k="surfar"]');
  if (!btn) return out.concat('SURFAR não está na tela');
  const br = btn.getBoundingClientRect();
  if (br.bottom > H + 0.5 || br.top < H * 0.5 || br.left < 0 || br.right > W + 0.5) out.push(`SURFAR fora do lugar: ${px(br.left)},${px(br.top)} a ${px(br.right)},${px(br.bottom)}`);
  if (base.contains(rail) || [...tela.querySelectorAll('[data-rolagem]')].some((sc) => sc.contains(base))) out.push('SURFAR está dentro de uma área que rola');
  // nada passa por baixo do botão: nenhuma área de rolagem, nem a parte visível de texto ou controle, alcança a caixa dele
  for (const sc of tela.querySelectorAll('[data-rolagem]')) {
    const cs = getComputedStyle(sc); if (cs.display === 'contents' || (cs.overflowY === 'visible' && cs.overflowX === 'visible')) continue;
    const v = seen(sc); const r = sc.getBoundingClientRect(); v.left = Math.max(v.left, r.left); v.top = Math.max(v.top, r.top); v.right = Math.min(v.right, r.right); v.bottom = Math.min(v.bottom, r.bottom);
    if (hits(v, br)) out.push(`SURFAR por cima da área de rolagem "${sc.dataset.rolagem}" (vai até ${px(v.bottom)}, botão começa em ${px(br.top)})`);
  }
  for (const el of tela.querySelectorAll('.ficha--pico *, .condicoes *, .cartao, .aba')) {
    if (base.contains(el) || !el.checkVisibility()) continue;
    if (hits(seen(el), br)) { out.push(`SURFAR por cima de ${el.className || el.tagName}`); break; }
  }
  // ficha legível sem rolar (paisagem): nome, lema, lado/tamanho/fundo, os seis medidores e o recorde
  if (land && !opt.scrolled) {
    const det = tela.querySelector('.praias__detalhe'); const dr = det.getBoundingClientRect();
    if (det.scrollTop !== 0) out.push('a ficha não devia abrir rolada');
    for (const sel of ['.ficha__nome', '.ficha__lema', '.ficha__fatos', '.medidores', '.recorde']) {
      const el = tela.querySelector(`.ficha--pico ${sel}`); if (!el) { out.push(`ficha sem ${sel}`); continue; }
      const r = el.getBoundingClientRect();
      if (r.top < dr.top - 0.5 || r.bottom > dr.bottom + 0.5) out.push(`ficha: ${sel} pede rolagem (${px(r.top)} a ${px(r.bottom)}, área ${px(dr.top)} a ${px(dr.bottom)})`);
    }
  }
  return out;
}

// Estado das fotos na tela aberta.
function photoState() {
  const boxes = [...document.querySelectorAll('#ui .tela:not([hidden]) .postal__arte')];
  const imgs = boxes.map((b) => b.querySelector('img.postal__foto'));
  return {
    caixas: boxes.length,
    semReserva: boxes.filter((b) => !b.querySelector('svg')).length,
    fotos: imgs.filter(Boolean).length,
    prontas: imgs.filter((i) => i && i.complete && i.naturalWidth > 0 && i.classList.contains('is-pronta')).length,
    quebradas: imgs.filter((i) => i && i.complete && i.naturalWidth === 0).length,
    cover: imgs.filter(Boolean).every((i) => getComputedStyle(i).objectFit === 'cover'),
    pendentes: imgs.filter((i) => i && !i.complete).length,
  };
}

async function runShots(browser) {
  if (!NO_SHOTS) fs.mkdirSync(OUT, { recursive: true });
  for (const vp of VIEWPORTS) {
    const { context, page, log } = await newPage(browser, vp);
    for (const shot of SHOTS) {
      if (FILTER && !shot.id.startsWith(FILTER)) continue;
      const variants = [{ suffix: '', notch: null }];
      if (shot.notch && vp.notch) variants.push({ suffix: '-entalhe', notch: vp.notch });
      for (const v of variants) {
        const where = `${shot.id}${v.suffix} @ ${vp.id}`;
        photos.pedidos.length = 0;
        await open(page, `${shot.q}&parado=1`);
        if (v.notch) {
          await page.addStyleTag({ content: `:root{--st:${v.notch.st}px;--sr:${v.notch.sr}px;--sb:${v.notch.sb}px;--sl:${v.notch.sl}px}` });
          await page.evaluate(() => window.__ui.resize());
        }
        // reinicia os avisos do HUD depois de as fontes chegarem, para a captura cair no meio do aviso
        if (shot.hud === 'dica') await page.evaluate(() => window.__bancada.open('dica'));
        else if (shot.hud) await page.evaluate((m) => window.__bancada.moment(m), shot.hud);
        if (shot.fundo) {
          const url = `../assets/praias/__fundo-${vp.width > vp.height ? 'paisagem' : 'retrato'}.jpg`;
          await page.addStyleTag({ content: `#gl{visibility:hidden!important}#app{background:#0b1418 url("${url}") center/cover no-repeat!important}` });
          await page.evaluate((u) => new Promise((res) => { const i = new Image(); i.onload = i.onerror = () => res(); i.src = u; }), url);
        }
        if (shot.prep) await page.evaluate(shot.prep);
        if (shot.fotos) await page.waitForFunction(() => [...document.querySelectorAll('#ui .tela:not([hidden]) img.postal__foto')].every((i) => i.complete), null, { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(shot.wait || (shot.id.endsWith('fundo-condicoes') ? 900 : shot.hud || shot.prep || shot.fotos ? 450 : 250));
        const png = path.join(OUT, `ui-${shot.id}${v.suffix}-${vp.id}.png`);
        if (shot.armando) {
          // a captura só vale se a tela ainda estiver desarmada DEPOIS de tirada; em máquina carregada, repete
          let held = false;
          for (let i = 0; i < 4 && !held; i++) {
            if (i > 0) { await page.evaluate(() => window.__ui.hide()); await page.evaluate(shot.prep); await page.waitForTimeout(shot.wait || 200); }
            if (!NO_SHOTS) await page.screenshot({ path: png });
            held = await page.evaluate(() => document.getElementById('ui').dataset.armando === '1');
          }
          ok(held, where, 'a tela devia estar desarmada na hora da captura (em 4 tentativas a captura passou dos 650 ms de armar)');
          if (!NO_SHOTS) shots += 1;
        } else if (!NO_SHOTS) { await page.screenshot({ path: png }); shots += 1; }
        const found = await page.evaluate(audit, { zone: !!shot.hud });
        ok(found.length === 0, where, found.join(' | '));
        if (shot.hud) {
          const ov = await page.evaluate(overlapAudit, HUD_PIECES);
          ok(ov.n >= 4 && ov.out.length === 0, `${where} (sobreposição)`, ov.out.join(' | ') || `só ${ov.n} peças do HUD à vista`);
          if (shot.id.startsWith('hud-tudo') || shot.id.startsWith('hud-queda-longa')) hudWorst.push(`${shot.id}${v.suffix} @ ${vp.id}: ${ov.n} peças`);
        }
        if (shot.id.startsWith('resultado')) {
          const ov = await page.evaluate(overlapAudit, RES_PIECES);
          ok(ov.out.length === 0, `${where} (sobreposição)`, ov.out.join(' | '));
        }
        // sem `thumb`, nenhuma foto é pedida; com `thumb`, nenhum pedido pode dar 404 (só os dois casos que o provocam)
        if (!shot.fotos && !shot.fundo) ok(photos.pedidos.length === 0, `${where} (fotos)`, `pediu foto sem a praia ter thumb: ${photos.pedidos.join(', ')}`);
        if (shot.fotos === 'todas' || shot.fotos === 'parte') ok(!photos.pedidos.includes('404'), `${where} (fotos)`, `pedido de foto com 404: ${photos.pedidos.join(', ')}`);
        if (shot.fotos === 'todas' || shot.fotos === 'parte') {
          const crop = await page.evaluate(cropAudit);
          ok(crop.n > 0 && crop.out.length === 0, `${where} (recorte)`, crop.out.join(' | ') || 'nenhuma foto à vista');
          if (crop.n) cropMin = Math.min(cropMin, crop.min);
        }
        if (shot.id.startsWith('praias')) {
          const pf = await page.evaluate(praiasAudit, { scrolled: shot.id.endsWith('condicoes') });
          ok(pf.length === 0, `${where} (praias)`, pf.join(' | '));
        }
        if (shot.fotos) {
          const ph = await page.evaluate(photoState);
          ok(ph.caixas > 0 && ph.semReserva === 0, `${where} (fotos)`, `${ph.semReserva} de ${ph.caixas} quadros sem o postal ilustrado de reserva`);
          ok(ph.quebradas === 0 && ph.pendentes === 0, `${where} (fotos)`, `${ph.quebradas} foto(s) quebrada(s) à vista, ${ph.pendentes} ainda carregando`);
          if (shot.fotos === 'sem2x') log.errors = log.errors.filter((e) => !/404|Failed to load resource/.test(e));   // o 404 do @2x é o próprio teste
          if (shot.fotos === 'todas' || shot.fotos === 'sem2x') ok(ph.fotos === ph.caixas && ph.prontas === ph.caixas && ph.cover, `${where} (fotos)`, `${ph.prontas} de ${ph.caixas} fotos prontas (object-fit cover: ${ph.cover})`);
          if (shot.fotos === 'parte') ok(ph.fotos > 0 && ph.fotos < ph.caixas && ph.prontas === ph.fotos, `${where} (fotos)`, `esperava parte dos quadros com foto: ${ph.prontas} prontas de ${ph.fotos} em ${ph.caixas} quadros`);
          if (shot.fotos === 'falha') {
            ok(ph.fotos === 0, `${where} (fotos)`, `${ph.fotos} <img> que falharam continuam na tela`);
            log.errors = log.errors.filter((e) => !/404|Failed to load resource/.test(e));   // o 404 aqui é o próprio teste
          }
        }
        const globals = await page.evaluate(() => window.__globais);
        ok(globals.length === 0, where, `listener ou API proibida: ${globals.join(', ')}`);
        ok(log.errors.length === 0, where, log.errors.join(' | '));
        ok(log.external.length === 0, where, `requisição para fora: ${log.external.join(', ')}`);
        log.errors.length = 0; log.external.length = 0;
      }
    }
    await context.close();
  }
}

// ───────────────────────────── armar ─────────────────────────────

// Tela que chega sozinha por cima do jogo (fim da onda, fim da bateria, lição concluída): só vale o gesto que
// COMEÇA depois de a tela armar. Com eventos fabricados, para não depender de como o navegador gera o clique.
async function armTest(browser, vp) {
  const { context, page, log } = await newPage(browser, vp);
  await open(page, 'tela=hud&momento=manobra&parado=1');
  const out = [];
  for (const [name, key] of [['resultado', 'outra-onda'], ['resultado', 'replay'], ['bateria', 'proxima-onda'], ['treino', 'voltar']]) {
    const where = `armar ${name}/${key} @ ${vp.id}`;
    const r = await page.evaluate(async ({ name, key }) => {
      const ui = window.__ui; const root = document.getElementById('ui');
      const wait = (ms) => new Promise((res) => setTimeout(res, ms));
      const count = () => window.__acoes.length;
      const btn = () => document.querySelector(`#ui .tela:not([hidden]) [data-k="${key}"]`);
      const fire = (type, init = {}) => { const C = type.startsWith('pointer') ? PointerEvent : MouseEvent; btn().dispatchEvent(new C(type, { bubbles: true, cancelable: true, composed: true, ...init })); };
      const fresh = async () => { ui.overlay(null); ui.hide(); await wait(300); const n = count(); const t = performance.now(); ui.show(name, window.__bancada.data(name)); return { n, t }; };
      const res = {};
      let s = await fresh();
      res.nasceDesarmada = root.dataset.armando === '1';
      if (!btn()) return { semBotao: true };
      // a) clique de ponteiro cujo toque começou fora da interface (no jogo), já depois do tempo
      await wait(720); fire('click', { detail: 1 }); res.toqueDoJogo = count() - s.n;
      // b) dedo desce antes de armar, sobe depois
      s = await fresh(); await wait(250); fire('pointerdown'); await wait(470); fire('pointerup'); fire('click', { detail: 1 }); res.desceuAntes = count() - s.n;
      // c) toque inteiro cedo demais
      s = await fresh(); await wait(300); fire('pointerdown'); fire('pointerup'); fire('click', { detail: 1 }); res.cedo = count() - s.n;
      // d) teclado cedo demais
      await wait(20); btn().click(); res.tecladoCedo = count() - s.n;
      // quanto tempo até armar (até os botões acenderem)
      while (root.dataset.armando === '1' && performance.now() - s.t < 3000) await wait(10);
      res.armouEm = Math.round(performance.now() - s.t);
      // e) gesto inteiro depois de armar: vale
      await wait(30); fire('pointerdown'); fire('pointerup'); fire('click', { detail: 1 }); res.depois = count() - s.n;
      // f) teclado depois de armar: vale
      s = await fresh(); await wait(720); btn().click(); res.tecladoDepois = count() - s.n;
      return res;
    }, { name, key });
    if (r.semBotao) { ok(false, where, 'botão não encontrado'); continue; }
    ok(r.nasceDesarmada, where, 'a tela devia nascer desarmada (data-armando)');
    ok(r.toqueDoJogo === 0, where, 'clique de um toque que começou no jogo disparou ação');
    ok(r.desceuAntes === 0, where, 'dedo que desceu antes de a tela armar disparou ação');
    ok(r.cedo === 0, where, 'toque inteiro antes do tempo disparou ação');
    ok(r.tecladoCedo === 0, where, 'ativação por teclado antes do tempo disparou ação');
    ok(r.armouEm >= 600 && r.armouEm <= 900, where, `armou em ${r.armouEm} ms (esperado perto de 650)`);
    ok(r.depois === 1, where, `gesto começado depois de armar devia valer (ações: ${r.depois})`);
    ok(r.tecladoDepois === 1, where, `teclado depois de armar devia valer (ações: ${r.tecladoDepois})`);
    out.push({ tela: `${name}/${key}`, ms: r.armouEm });
  }
  ok(log.errors.length === 0, `armar @ ${vp.id}`, log.errors.join(' | '));
  await context.close();
  return out;
}

// ───────────────────────────── regras do contrato ─────────────────────────────

const tapKey = (page, k) => page.evaluate((key) => {
  const el = document.querySelector(`#ui .tela:not([hidden]) [data-k="${key}"], #ui .sobre [data-k="${key}"]`);
  if (!el) return null;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, k);
async function tap(page, k) {
  const p = await tapKey(page, k);
  if (!p) throw new Error(`controle não encontrado: ${k}`);
  await page.touchscreen.tap(p.x, p.y);
}
const actions = (page) => page.evaluate(() => window.__acoes.map((a) => a.type + (a.payload && (a.payload.to || a.payload.id || a.payload.key) ? `:${a.payload.to || a.payload.id || a.payload.key}` : '')));
const ARM = 380;   // maior que o tempo de armar de menu (160 ms) e de pausa (320 ms); tela vinda do jogo: 650 ms
const ARM_GAME = 760;   // maior que os 650 ms da tela que chega sozinha por cima do jogo
const EARLY_MS = 600;   // toque entregue até aqui caiu, com folga, antes de a tela armar

async function hideTest(browser, vp) {
  const where = `ui.hide() @ ${vp.id}`;
  const { context, page, log } = await newPage(browser, vp);
  await open(page, 'tela=hud&momento=manobra&parado=1');
  await page.waitForTimeout(200);
  const W = vp.width; const H = vp.height;
  ok(await page.evaluate(() => window.__ui.current === null), where, 'ui.current devia ser null');
  ok(await page.evaluate(() => getComputedStyle(document.getElementById('ui')).pointerEvents === 'none'), where, '#ui devia ter pointer-events: none');

  // varredura: em toda a tela, quem recebe o toque é a camada de jogo; a exceção é o botão de pausa
  const scan = await page.evaluate(() => {
    const pause = window.__ui.hud.pauseButton; const pr = pause.getBoundingClientRect();
    const bad = []; let inPause = 0; let n = 0;
    for (let y = 4; y < innerHeight; y += 12) {
      for (let x = 4; x < innerWidth; x += 12) {
        n += 1;
        const el = document.elementFromPoint(x, y);
        if (el && el.id === 'touch') continue;
        if (el && (el === pause || pause.contains(el))) { inPause += 1; if (x < pr.left - 1 || x > pr.right + 1 || y < pr.top - 1 || y > pr.bottom + 1) bad.push(`pausa fora da própria caixa em ${x},${y}`); continue; }
        bad.push(`${x},${y} → ${el ? el.tagName + '.' + el.className : 'nada'}`);
      }
    }
    return { bad, inPause, n, pause: { x: pr.left + pr.width / 2, y: pr.top + pr.height / 2, w: pr.width, h: pr.height, top: pr.top, bottom: pr.bottom, left: pr.left, right: pr.right } };
  });
  ok(scan.bad.length === 0, where, `pontos que não chegam à camada de toque: ${scan.bad.slice(0, 6).join(' | ')}`);
  ok(scan.inPause > 0, where, 'o botão de pausa não recebe toque');
  ok(scan.pause.w >= 48 && scan.pause.h >= 48, where, `botão de pausa com ${scan.pause.w}×${scan.pause.h}`);
  ok(scan.pause.bottom <= H * 0.25 && (scan.pause.left > W * 0.6 || scan.pause.right < W * 0.4), where, 'botão de pausa fora de um canto superior');

  const points = [[W / 2, H / 2], [12, H - 12], [W - 12, H - 12], [W / 2, H - 12], [12, H / 2], [W - 12, H / 2], [W / 2, H * 0.8], [W * 0.25, H * 0.7], [W * 0.75, H * 0.7]];
  const before = await page.evaluate(() => ({ a: window.__acoes.length, t: window.__toques, p: window.__pausas }));
  for (const [x, y] of points) { await page.touchscreen.tap(x, y); await page.mouse.click(x, y); }
  // clique sintético de verdade (dispatchEvent), como um webview atrasado faria
  await page.evaluate((pts) => { for (const [x, y] of pts) { const el = document.elementFromPoint(x, y); if (el) el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y })); } }, points);
  const after = await page.evaluate(() => ({ a: window.__acoes.length, t: window.__toques, p: window.__pausas, tela: window.__ui.current, sobre: document.getElementById('ui').dataset.sobre }));
  ok(after.a === before.a, where, `toques na área de jogo dispararam ${after.a - before.a} ação(ões)`);
  ok(after.p === before.p, where, 'toques na área de jogo acionaram a pausa');
  ok(after.t - before.t >= points.length, where, `a camada de toque recebeu ${after.t - before.t} de ${points.length * 2} toques`);
  ok(after.tela === null && !after.sobre, where, 'um toque na área de jogo abriu tela ou sobreposição');

  // só o botão de pausa responde
  await page.touchscreen.tap(scan.pause.x, scan.pause.y);
  await page.waitForTimeout(60);
  const paused = await page.evaluate(() => ({ p: window.__pausas, sobre: document.getElementById('ui').dataset.sobre, a: window.__acoes.length }));
  ok(paused.p === before.p + 1, where, `o botão de pausa devia responder uma vez (respondeu ${paused.p - before.p})`);
  ok(paused.a === before.a, where, 'a interface emitiu ação ao tocar na pausa (quem cuida é o input)');
  // toque fantasma: o dedo que pausou não pode acertar um botão do menu que nasce embaixo dele
  await page.touchscreen.tap(W / 2, H - 40);
  const ghost = await page.evaluate(() => window.__acoes.length);
  ok(ghost === before.a, where, 'toque fantasma logo depois de abrir a pausa disparou ação');
  ok(log.errors.length === 0, where, log.errors.join(' | '));
  await context.close();
}

async function hudCostTest(browser, vp) {
  const where = `HUD a 60 Hz @ ${vp.id}`;
  const { context, page } = await newPage(browser, vp);
  await open(page, 'tela=hud&momento=tubo&parado=1');
  await page.waitForTimeout(1700);                       // deixa os avisos do momento terminarem
  const r = await page.evaluate(async () => {
    const hud = document.querySelector('#ui .hud');
    let n = 0;
    const mo = new MutationObserver((list) => { n += list.length; });
    mo.observe(hud, { subtree: true, childList: true, attributes: true, characterData: true });
    const f = window.__bancada.frame;
    const flush = () => { n += mo.takeRecords().length; const v = n; n = 0; return v; };
    window.__ui.hud.update(f); flush();
    for (let i = 0; i < 600; i++) window.__ui.hud.update(f);
    const same = flush();
    // muda o número, não muda o texto: 46,0 → 46,4 km/h; progresso e combo dentro do mesmo passo
    for (let i = 0; i < 600; i++) { f.speed = 46 + (i % 5) * 0.08; window.__ui.hud.update(f); }
    const sameText = flush();
    f.points += 1234; f.tubeTime += 1; window.__ui.hud.update(f);
    const changed = flush();
    const t0 = performance.now();
    for (let i = 0; i < 20000; i++) { f.points = 8000 + (i % 7); f.speed = 30 + (i % 20); f.comboTime = (i % 100) / 100; f.progress = (i % 1000) / 1000; f.tubeTime = (i % 50) / 10; window.__ui.hud.update(f); }
    const ms = (performance.now() - t0) / 20000;
    mo.disconnect();
    return { same, sameText, changed, ms };
  });
  ok(r.same === 0, where, `600 quadros iguais mexeram no DOM ${r.same} vez(es)`);
  ok(r.sameText === 0, where, `600 quadros com o mesmo texto mexeram no DOM ${r.sameText} vez(es)`);
  ok(r.changed > 0, where, 'mudar os pontos não atualizou o DOM');
  ok(r.ms < 0.25, where, `update custou ${r.ms.toFixed(4)} ms por quadro com tudo mudando`);
  await context.close();
  return r;
}

async function flowTest(browser, vp) {
  const where = `fluxo @ ${vp.id}`;
  const { context, page, log } = await newPage(browser, vp);
  // onde o SURFAR do início vai nascer (para o toque fantasma cair nele sem perder tempo procurando)
  await open(page, 'tela=inicio&parado=1');
  const surfar = await tapKey(page, 'surfar');
  await open(page, '');
  const cur = () => page.evaluate(() => window.__ui.current);
  ok((await cur()) === 'abertura', where, 'devia abrir na abertura');
  await page.waitForTimeout(ARM);
  // toca na abertura e, com o mesmo dedo, logo em seguida, no lugar onde o SURFAR aparece
  await page.touchscreen.tap(vp.width / 2, vp.height / 2);
  await page.touchscreen.tap(surfar.x, surfar.y);
  const ghost = await page.evaluate(() => ({ cur: window.__ui.current, acts: window.__acoes.map((a) => a.type).join(',') }));
  ok(ghost.acts === 'abrir', where, `tocar na abertura devia emitir só "abrir" (emitiu: ${ghost.acts})`);
  ok(ghost.cur === 'inicio', where, `toque fantasma no início disparou SURFAR (tela: ${ghost.cur})`);
  ok(await page.evaluate(() => { const t = [...document.querySelectorAll('#ui .tela')].filter((x) => x.hidden); return t.length > 0 && t.every((x) => x.inert && getComputedStyle(x).display === 'none'); }), where, 'a abertura devia ficar display:none + inert');
  await page.waitForTimeout(ARM);

  await tap(page, 'ir:praias');
  await page.waitForTimeout(ARM);
  ok((await cur()) === 'praias', where, 'Praias não abriu');
  await tap(page, 'regiao:noronha'); await page.waitForTimeout(120);
  await tap(page, 'praia:cacimba'); await page.waitForTimeout(120);
  await tap(page, 'size:grande'); await page.waitForTimeout(120);
  await tap(page, 'wind:maral'); await page.waitForTimeout(120);
  const state = await page.evaluate(() => ({ b: window.__bancada.state.beachId, c: { ...window.__bancada.state.conditions }, sel: (document.querySelector('#ui .cartao.is-sel') || {}).dataset }));
  ok(state.b === 'cacimba' && state.c.size === 'grande' && state.c.wind === 'maral', where, `praia/condições não chegaram ao app: ${JSON.stringify(state)}`);
  ok(state.sel && state.sel.k === 'praia:cacimba', where, 'o postal escolhido não ficou marcado');
  await tap(page, 'voltar'); await page.waitForTimeout(ARM);
  ok((await cur()) === 'inicio', where, 'voltar das praias devia ir ao início');
  ok(await page.evaluate(() => /cacimba/i.test(document.querySelector('#ui .inicio__nome').textContent)), where, 'o início não mostra a praia escolhida');

  await tap(page, 'ir:quiver'); await page.waitForTimeout(ARM);
  await tap(page, 'surfista:iara'); await page.waitForTimeout(120);
  await tap(page, 'prancha:fish'); await page.waitForTimeout(120);
  const q = await page.evaluate(() => ({ s: window.__bancada.state.surferId, b: window.__bancada.state.boardId }));
  ok(q.s === 'iara' && q.b === 'fish', where, `quiver não emitiu as escolhas: ${JSON.stringify(q)}`);
  const lockedBefore = (await actions(page)).length;
  const locked = await page.evaluate(() => { const b = document.querySelector('#ui .tabua.is-trancado'); return b ? b.dataset.k : null; });
  if (locked) {
    await tap(page, locked); await page.waitForTimeout(120);
    ok((await actions(page)).length === lockedBefore, where, 'prancha bloqueada emitiu ação');
    ok(await page.evaluate(() => !!document.querySelector('#ui .trava')), where, 'prancha bloqueada não diz o que falta');
  }
  await tap(page, 'voltar'); await page.waitForTimeout(ARM);

  await tap(page, 'ir:ajustes'); await page.waitForTimeout(ARM);
  await tap(page, 'grip:livre'); await page.waitForTimeout(120);
  ok(await page.evaluate(() => document.querySelector('#ui [data-k="chave:lefty"]').getAttribute('aria-disabled') === 'true'), where, 'Canhoto devia ficar desabilitado com a pegada Livre');
  const beforeLefty = (await actions(page)).length;
  await tap(page, 'chave:lefty'); await page.waitForTimeout(80);
  ok((await actions(page)).length === beforeLefty, where, 'Canhoto desabilitado emitiu ação');
  await tap(page, 'scheme:umtoque'); await page.waitForTimeout(120);
  await tap(page, 'chave:invertY'); await page.waitForTimeout(120);
  const st = await page.evaluate(() => ({ ...window.__bancada.state.settings }));
  ok(st.grip === 'livre' && st.scheme === 'umtoque' && st.invertY === true, where, `ajustes não chegaram ao app: ${JSON.stringify(st)}`);
  // o controle deslizante emite o próprio valor, dentro dos limites
  await page.evaluate(() => { const i = document.querySelector('#ui [data-k="faixa:sensitivity"]'); i.value = '2'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(80);
  ok(await page.evaluate(() => window.__bancada.state.settings.sensitivity === 2), where, 'sensibilidade não chegou a 2');
  await tap(page, 'voltar'); await page.waitForTimeout(ARM);

  // a onda
  await tap(page, 'surfar');
  await page.waitForTimeout(300);
  ok((await cur()) === null, where, 'SURFAR devia esconder as telas');
  ok(await page.evaluate(() => document.querySelector('#ui .hud').checkVisibility()), where, 'o HUD devia aparecer');
  // Fim da onda. Um toque "cedo demais" só prova alguma coisa se chegar mesmo antes de a tela armar (650 ms).
  // Em máquina carregada o navegador pode levar mais que isso para entregar o toque: aí ele vale, como tem de valer,
  // e o cenário se repete numa onda nova em vez de acusar a interface (ou de quebrar procurando um botão que já
  // saiu). A hora de cada toque é lida dentro da página, pelo relógio dela, junto com o estado.
  const uiState = () => page.evaluate(() => { const ui = document.getElementById('ui'); return { cur: window.__ui.current, sobre: ui.dataset.sobre, ms: Math.round(performance.now() - (window.__bancada.resultAt || 0)) }; });
  const endWave = async () => {
    await page.evaluate(() => { window.__bancada.sim.t = 13.6; });
    await page.waitForFunction(() => window.__ui.current === 'resultado', null, { timeout: 5000 });
  };
  const backToWave = async () => {                  // volta para uma onda em curso, saia de onde tiver parado
    await page.waitForTimeout(ARM_GAME);
    if ((await uiState()).sobre === 'replay') { await tap(page, 'replay-sair'); await page.waitForTimeout(ARM); }
    if ((await cur()) === 'resultado') await tap(page, 'outra-onda');
    await page.waitForFunction(() => window.__ui.current === null && window.__bancada.sim.active, null, { timeout: 5000 });
    await page.waitForTimeout(300);
  };
  const cdp = await context.newCDPSession(page);
  if (FREIO > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: FREIO });
  let late = 0;
  // 1) toques perdidos logo depois do fim da onda, em MAIS UMA ONDA e em Replay
  let stray = null;
  for (let attempt = 1; attempt <= 4 && !stray; attempt++) {
    if (attempt > 1) await backToWave();
    await endWave();
    // sem animação obrigatória: os botões já estão lá no primeiro quadro (uma leitura só, para não gastar a janela)
    const first = await page.evaluate(() => {
      const at = (k) => {
        const el = document.querySelector(`#ui .tela:not([hidden]) [data-k="${k}"]`);
        if (!el) return null;
        const r0 = el.getBoundingClientRect();
        el.scrollIntoView({ block: 'center' });
        const r = el.getBoundingClientRect();
        return { vis: el.checkVisibility(), h: r0.height, y0: r0.top + r0.height / 2, x: r.left + r.width / 2, y: r.top + r.height / 2 };
      };
      const bs = [...document.querySelectorAll('#ui .tela:not([hidden]) button')].map((b) => { const r = b.getBoundingClientRect(); return { k: b.dataset.k, a: r.width * r.height }; }).sort((x, y) => y.a - x.a);
      return { again: at('outra-onda'), rep: at('replay'), xp: !!document.querySelector('#ui .xp__barra'), biggest: bs[0] && bs[0].k, disarmed: window.__bancada.resultDisarmed === true };
    });
    if (attempt === 1) {
      ok(!!first.again && first.again.vis && first.again.h >= 64, where, 'MAIS UMA ONDA devia estar pronto no primeiro quadro');
      ok(!!first.again && first.again.y0 > vp.height * 0.5, where, `MAIS UMA ONDA devia ficar na metade de baixo (está em ${first.again ? Math.round(first.again.y0) : '?'} de ${vp.height})`);
      ok(first.xp, where, 'a barra de XP devia aparecer (perfil visto no início)');
      ok(first.biggest === 'outra-onda', where, `o maior botão do resultado devia ser MAIS UMA ONDA (é ${first.biggest})`);
      // o resultado chegou sozinho, com as mãos ainda jogando: nasce desarmado (anotado pela bancada no instante em que mostra a tela)
      ok(first.disarmed, where, 'o resultado devia nascer desarmado (data-armando)');
    }
    if (!first.again) break;
    await page.touchscreen.tap(first.again.x, first.again.y);
    if (first.rep) await page.touchscreen.tap(first.rep.x, first.rep.y);
    const st = await uiState();
    if (st.ms >= EARLY_MS) { late += 1; continue; }                               // chegou tarde: não prova nada, repete
    ok(st.cur === 'resultado' && st.sobre !== 'replay', where, `toque perdido até ${st.ms} ms depois do fim da onda acionou um botão do resultado`);
    stray = st;
  }
  // 2) numa onda nova: dedo de verdade (toque do navegador) que desce antes de a tela armar e sobe depois
  let finger = null;
  for (let attempt = 1; attempt <= 4 && !finger; attempt++) {
    await backToWave();
    await endWave();
    const at = await page.evaluate(() => {
      window.__cliques = 0;
      const b = document.querySelector('#ui .tela:not([hidden]) [data-k="outra-onda"]');
      if (!b) return null;
      if (!b.__conta) { b.__conta = true; b.addEventListener('click', () => { window.__cliques += 1; }); }
      b.scrollIntoView({ block: 'center' });
      const r = b.getBoundingClientRect();
      return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    });
    if (!at) break;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    const down = await uiState();
    if (down.ms >= EARLY_MS) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); late += 1; continue; }
    await page.waitForFunction(() => !document.getElementById('ui').dataset.armando, null, { timeout: 3000 });
    const armed = (await uiState()).ms;
    await page.waitForTimeout(30);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(80);
    const reached = await page.evaluate(() => window.__cliques);
    ok((await cur()) === 'resultado', where, `dedo que desceu ${down.ms} ms depois do fim da onda, antes de a tela armar, acionou MAIS UMA ONDA (cliques que chegaram ao botão: ${reached})`);
    finger = { armed, reached, downMs: down.ms };
  }
  const early = stray && finger ? { armed: finger.armed, reached: finger.reached, strayMs: stray.ms, downMs: finger.downMs } : null;
  ok(!!stray, where, `não deu para testar o toque perdido: em 4 tentativas o navegador levou ${EARLY_MS} ms ou mais para entregar o toque (máquina carregada); a trava com eventos fabricados é conferida à parte`);
  ok(!!finger, where, `não deu para testar o dedo que desce cedo: em 4 tentativas o navegador levou ${EARLY_MS} ms ou mais para entregar o toque (máquina carregada); a trava com eventos fabricados é conferida à parte`);
  if (finger) ok(finger.armed > 0 && finger.armed < 2000, where, `o resultado levou ${finger.armed} ms para aceitar toque`);
  // daqui em diante o resultado tem de estar na frente e armado
  const end = await uiState();
  if (end.cur !== 'resultado' || end.sobre === 'replay') { await backToWave(); await endWave(); }
  await page.waitForFunction(() => !document.getElementById('ui').dataset.armando, null, { timeout: 3000 });
  const t0 = Date.now();
  await tap(page, 'outra-onda');
  await page.waitForFunction(() => window.__ui.current === null && document.querySelector('#ui .hud').checkVisibility() && window.__bancada.sim.active);
  const restart = Date.now() - t0;
  if (FREIO > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  ok(restart < 2000 * Math.max(1, FREIO), where, `recomeçar levou ${restart} ms`);

  // pausa → ajustes → volta para a pausa
  await page.waitForTimeout(200);
  const pb = await page.evaluate(() => { const r = window.__ui.hud.pauseButton.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.touchscreen.tap(pb.x, pb.y);
  await page.waitForTimeout(ARM);
  ok(await page.evaluate(() => document.getElementById('ui').dataset.sobre === 'pausa'), where, 'a pausa devia abrir');
  await tap(page, 'ir:ajustes'); await page.waitForTimeout(ARM);
  ok((await cur()) === 'ajustes', where, 'Ajustes devia abrir por cima da pausa');
  ok(await page.evaluate(() => !document.querySelector('#ui .hud').checkVisibility() && !document.querySelector('#ui .sobre').checkVisibility()), where, 'HUD e pausa deviam sumir enquanto Ajustes está aberto');
  ok(await page.evaluate(() => !document.querySelector('#ui [data-k="apagar"]')), where, 'Apagar progresso não devia aparecer vindo do jogo');
  await tap(page, 'voltar'); await page.waitForTimeout(ARM);
  ok(await page.evaluate(() => window.__ui.current === null && document.getElementById('ui').dataset.sobre === 'pausa'), where, 'voltar dos ajustes devia cair na pausa');
  await tap(page, 'sair'); await page.waitForTimeout(ARM);
  ok((await cur()) === 'inicio', where, 'Sair da onda devia levar ao início');

  // replay
  await tap(page, 'ir:recordes'); await page.waitForTimeout(ARM);
  await page.evaluate(() => document.querySelector('#ui .melhor__replay').click());
  await page.waitForTimeout(ARM);
  ok(await page.evaluate(() => document.getElementById('ui').dataset.sobre === 'replay'), where, 'o replay devia abrir');
  await tap(page, 'replay-velocidade:0.25'); await page.waitForTimeout(150);
  ok(await page.evaluate(() => document.querySelector('#ui [data-k="replay-velocidade:0.25"]').getAttribute('aria-checked') === 'true'), where, 'a velocidade do replay não ficou marcada');
  await tap(page, 'replay-sair'); await page.waitForTimeout(ARM);
  ok((await cur()) === 'recordes', where, 'sair do replay devia voltar aos recordes');

  const acts = await actions(page);
  const globals = await page.evaluate(() => window.__globais);
  ok(globals.length === 0, where, `listener ou API proibida: ${globals.join(', ')}`);
  ok(log.errors.length === 0, where, log.errors.join(' | '));
  ok(log.external.length === 0, where, `requisição para fora: ${log.external.join(', ')}`);
  await context.close();
  return { restart, armed: early ? early.armed : null, reached: early ? early.reached : null, strayMs: early ? early.strayMs : null, downMs: early ? early.downMs : null, late, acts: acts.length };
}

async function motionTest(browser, vp) {
  const where = `movimento reduzido @ ${vp.id}`;
  const { context, page } = await newPage(browser, vp, { reducedMotion: 'reduce' });
  await open(page, 'tela=resultado&parado=1');
  const now = await page.evaluate(() => document.querySelector('#ui .res__num').textContent.trim());
  ok(now === '12.480', where, `a contagem do placar devia ser pulada (mostrou "${now}")`);
  const anims = await page.evaluate(() => document.getAnimations().filter((a) => { const k = a.effect && a.effect.getKeyframes ? a.effect.getKeyframes() : []; return k.some((f) => f.transform && f.transform !== 'none'); }).length);
  ok(anims === 0, where, `${anims} animação(ões) com deslocamento rodando`);
  await context.close();
}

// A página do jogo: estrutura da seção 1 do contrato e as travas de zoom/rolagem/seleção.
async function indexTest(browser) {
  const where = 'public/index.html';
  const origin = new URL(BASE).origin;
  const vp = VIEWPORTS[0];
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}/index.html`, { waitUntil: 'load' });
  const r = await page.evaluate(() => {
    const app = document.getElementById('app');
    const kids = [...app.children].map((c) => `${c.tagName.toLowerCase()}#${c.id}`);
    const cs = (el) => getComputedStyle(el);
    const b = cs(document.body); const h = cs(document.documentElement);
    return {
      lang: document.documentElement.lang, kids,
      viewport: (document.querySelector('meta[name=viewport]') || {}).content,
      theme: (document.querySelector('meta[name=theme-color]') || {}).content,
      capable: (document.querySelector('meta[name=apple-mobile-web-app-capable]') || {}).content,
      manifest: (document.querySelector('link[rel=manifest]') || {}).href,
      touchIcon: (document.querySelector('link[rel=apple-touch-icon]') || {}).href,
      icon: (document.querySelector('link[rel=icon]') || {}).href,
      script: (document.querySelector('script[type=module]') || {}).src,
      body: [b.position, b.overflow, b.touchAction, b.userSelect, b.overscrollBehaviorY],
      html: [h.position, h.overflow, h.touchAction, h.overscrollBehaviorY],
      ui: cs(document.getElementById('ui')).pointerEvents,
      touch: cs(document.getElementById('touch')).touchAction,
      fits: document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight,
      appBox: [app.getBoundingClientRect().width, app.getBoundingClientRect().height, innerWidth, innerHeight],
    };
  });
  ok(r.lang === 'pt-BR', where, `lang="${r.lang}"`);
  ok(r.kids.slice(0, 3).join(' ') === 'canvas#gl div#touch div#ui', where, `estrutura de #app: ${r.kids.join(' ')}`);
  // minimum-scale=1 veio das regras de iOS do relatório de controles (docs/relatorios/controles.md, seção 6)
  ok(r.viewport === 'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover', where, `viewport: ${r.viewport}`);
  ok(!!r.theme && r.capable === 'yes' && !!r.manifest && !!r.touchIcon && !!r.icon, where, 'faltam metas de web app, manifesto ou ícones');
  ok(/assets\/game\.js$/.test(r.script || ''), where, `script: ${r.script}`);
  ok(r.body.join() === 'fixed,hidden,none,none,none', where, `body: ${r.body.join()}`);
  ok(r.html.join() === 'fixed,hidden,none,none', where, `html: ${r.html.join()}`);
  ok(r.ui === 'none' && r.touch === 'none', where, `#ui pointer-events ${r.ui}; #touch touch-action ${r.touch}`);
  ok(r.fits && r.appBox[0] === r.appBox[2] && r.appBox[1] === r.appBox[3], where, `#app ${r.appBox.join('×')}`);
  for (const f of ['manifest.webmanifest', 'icons/favicon.svg', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'css/mare-alta.css', 'fonts/SofiaSans-VF.woff2', 'fonts/SofiaSansExtraCondensed-VF.woff2', 'fonts/SofiaSansExtraCondensed-Italic-VF.woff2', 'fonts/OFL.txt']) {
    const res = await page.request.get(`${origin}/${f}`);
    ok(res.status() === 200, where, `${f} respondeu ${res.status()}`);
  }
  ok(errors.length === 0, where, errors.join(' | '));
  await context.close();
}

// ───────────────────────────── principal ─────────────────────────────

(async () => {
  const started = Date.now();
  await ensureBench();
  const browser = await chromium.launch();
  await prepareLineups(browser);
  const extra = {};
  // Um passo que quebra no meio vira falha com o nome do passo, e o resumo sai do mesmo jeito:
  // sem isso a exceção escondia as falhas já anotadas (e todo o resultado das capturas).
  const step = async (name, fn) => {
    try { return await fn(); } catch (e) {
      checks += 1;
      failures.push(`${name}: interrompido por erro: ${String((e && e.stack) || e).split('\n').slice(0, 3).map((l) => l.trim()).join(' | ')}`);
      return undefined;
    }
  };
  try {
    if (!ONLY || ONLY === 'telas') await step('capturas', () => runShots(browser));
    if (!ONLY || ONLY === 'fluxo') {
      await step('página do jogo', () => indexTest(browser));
      for (const vp of VIEWPORTS) await step(`ui.hide @ ${vp.id}`, () => hideTest(browser, vp));
      extra.hud = await step('custo do HUD', () => hudCostTest(browser, VIEWPORTS[0]));
      extra.flow = [];
      for (const vp of VIEWPORTS) { const f = await step(`fluxo @ ${vp.id}`, () => flowTest(browser, vp)); if (f) extra.flow.push({ vp: vp.id, ...f }); }
      extra.arm = await step('armar', () => armTest(browser, VIEWPORTS[0]));
      await step('movimento reduzido', () => motionTest(browser, VIEWPORTS[0]));
    }
  } finally {
    await browser.close();
    stopBench();
  }
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  if (buildNote) console.log(`\n${buildNote}`);
  console.log(`\nInterface: ${shots} captura(s), ${checks} verificação(ões), ${failures.length} falha(s), ${secs} s.`);
  if (extra.hud) console.log(`HUD: 600 quadros iguais → ${extra.hud.same} mutações; 600 com o mesmo texto → ${extra.hud.sameText}; custo médio ${extra.hud.ms.toFixed(4)} ms por update.`);
  if (extra.flow) for (const f of extra.flow) {
    const early = f.armed === null ? 'toque cedo demais NÃO testado (o navegador entregou os toques depois da janela)'
      : `resultado aceita toque ${f.armed} ms depois de aparecer; toques perdidos entregues até ${f.strayMs} ms e dedo descendo aos ${f.downMs} ms: ${f.reached} clique(s) do navegador chegaram ao botão, nenhum virou ação`;
    console.log(`Fluxo ${f.vp}: ${f.acts} ações; ${early}; recomeço ${f.restart} ms depois do toque${f.late ? `; ${f.late} tentativa(s) repetida(s) porque o toque chegou depois da janela` : ''}.`);
  }
  if (extra.arm) console.log(`Armar (eventos fabricados): ${extra.arm.map((a) => `${a.tela} ${a.ms} ms`).join('; ')}.`);
  if (hudWorst.length) console.log(`HUD com tudo ao mesmo tempo: ${hudWorst.length} capturas sem peça por cima de peça.`);
  if (cropMin < 1) console.log(`Recorte das fotos: no quadro mais apertado aparecem os ${Math.round(cropMin * 100)}% de cima da foto (a partir do topo).`);
  else if (photos.lineup) console.log('Recorte das fotos: todos os quadros mostram a altura inteira da foto.');
  if (photos.reais + photos.lineup + photos.substitutas + photos.ausentes) console.log(`Fotos de praia pedidas: ${photos.reais} de arquivo real, ${photos.lineup} servidas com a captura do line-up da praia, ${photos.substitutas} com outra captura do motor, ${photos.ausentes} com 404 provocado de propósito (casos "falha" e "sem2x").`);
  if (failures.length) { console.log('\nFalhas:'); for (const f of failures) console.log(`  - ${f}`); }
  process.exit(failures.length ? 1 : 0);
})().catch((e) => { stopBench(); console.error(e); process.exit(2); });
