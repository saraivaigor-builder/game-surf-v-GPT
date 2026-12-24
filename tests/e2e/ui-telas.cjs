'use strict';
// Interface do MARÉ ALTA: todas as telas e sobreposições em cinco tamanhos de tela
// (390×844, 844×390, 667×375, 320×568 e 1024×768, todos com densidade 2), mais 568×320 (o iPhone SE de 1ª geração
// deitado, a menor tela que o QA mede) nas telas em que ele aperta: praias, bateria, fim de temporada, pausa,
// resultado de bateria e todos os quadros do HUD.
//
//   node tests/e2e/ui-telas.cjs                 tudo (capturas + verificações + fluxo + HUD)
//   node tests/e2e/ui-telas.cjs --so=telas      só capturas e verificações de leiaute
//   node tests/e2e/ui-telas.cjs --so=fluxo      só navegação, HUD e regras do contrato
//   node tests/e2e/ui-telas.cjs --tela=praias   só as capturas cujo nome começa assim
//   node tests/e2e/ui-telas.cjs --vp=iphone-se  só os tamanhos de tela cujo nome começa assim
//   node tests/e2e/ui-telas.cjs --vp=iphone-se1 --todas   todas as capturas em 568×320 (sem o recorte de telas)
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
// Mais, à parte: os estados da bateria (quem está atrás nunca lê "na frente", a última onda e a bateria encerrada
// têm rótulo próprio, a pausa avisa que reiniciar gasta a onda), o fim de temporada (botão da próxima temporada),
// o plano de abertura (só a pausa à vista), a dica do treinador em telefone de pé (legenda ao lado da velocidade,
// antes do aviso, acabando antes da faixa do horizonte) e as fontes tardias (chegam depois do primeiro quadro e
// só entram em momento seguro: nenhuma caixa anda numa tela aberta).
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
const EVERY_SHOT = process.argv.includes('--todas');   // ignora o recorte de telas dos tamanhos parciais (568×320)
const FREIO = Number(arg('freio')) || 0;   // só no fluxo: CPU N vezes mais lenta, para exercitar a repetição do toque cedo demais

const VIEWPORTS = [
  { id: 'iphone-retrato', width: 390, height: 844, notch: { st: 59, sr: 0, sb: 34, sl: 0 } },
  { id: 'iphone-paisagem', width: 844, height: 390, notch: { st: 0, sr: 59, sb: 21, sl: 59 } },
  { id: 'iphone-se-paisagem', width: 667, height: 375 },
  { id: 'iphone-pequeno', width: 320, height: 568 },
  { id: 'ipad-paisagem', width: 1024, height: 768 },
  // iPhone SE de 1ª geração / iPod touch deitado. Só nas telas em que 320 px de altura e 568 de largura apertam
  // (QA-24: placar da bateria e ficha da praia), nas que nasceram nesta rodada e em todos os quadros do HUD.
  { id: 'iphone-se1-paisagem', width: 568, height: 320, only: /^(praias|bateria|campeonato-fim|desafio-aviso|pausa|resultado-bateria|resultado-tempo|hud|dica)/ },
].filter((v) => !VP_FILTER || v.id.startsWith(VP_FILTER));

// Cada captura: consulta da bancada + preparo opcional dentro da página.
const SHOTS = [
  // (450 ms: o texto corrido das telas de entrada surge em 0,3 s quando a fonte dele entra)
  { id: 'carregando', q: 'tela=carregando', wait: 450 },
  { id: 'carregando-erro', q: 'tela=carregando&variante=erro', wait: 450 },
  { id: 'abertura', q: 'tela=abertura', wait: 450 },
  { id: 'inicio', q: 'tela=inicio', notch: true },
  { id: 'inicio-avisos', q: 'tela=inicio', prep: () => { window.__bancada.toast('Nova prancha no quiver: Gun', 'conquista'); window.__bancada.toast('Não deu para salvar o replay desta onda', 'erro'); } },
  // o aviso mais comprido que o app manda (navegador que não deixa gravar): cabe em qualquer tela, sem cobrir botão
  { id: 'abertura-aviso-longo', q: 'tela=abertura', prep: () => { window.__bancada.toast('O progresso não está sendo salvo: este navegador não deixa gravar. O jogo segue só nesta sessão.', 'erro'); }, wait: 500 },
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
  // bateria: última onda (etiqueta própria) e bateria encerrada com derrota (o botão leva ao placar final)
  { id: 'resultado-bateria-ultima', q: 'tela=resultado&regras=competitivo&variante=bateria&estado=ultima', wait: 950 },
  { id: 'resultado-bateria-fim', q: 'tela=resultado&regras=competitivo&variante=bateria&estado=eliminado&fim=tempo', wait: 950 },
  // a onda que foi até o fim do tempo (30 s): título com a marca de feito
  { id: 'resultado-tempo', q: 'tela=resultado&fim=tempo', wait: 950 },
  // números no limite: melhor combo "99.999 ×9,9", cinco dígitos em tudo, a frase de fim mais comprida
  { id: 'resultado-extremo', q: 'tela=resultado&variante=extremo', wait: 950 },
  { id: 'resultado-extremo-competitivo', q: 'tela=resultado&regras=competitivo&variante=extremo', wait: 950 },
  // o resultado como chega no jogo (sozinho, por cima da onda): 300 ms depois, ainda desarmado
  { id: 'resultado-chegando', q: 'tela=hud&momento=manobra', prep: () => { const ui = window.__ui; ui.hud.hide(); ui.show('resultado', window.__bancada.data('resultado')); }, wait: 200, armando: true },
  { id: 'bateria', q: 'tela=bateria' },
  { id: 'bateria-fim', q: 'tela=bateria&variante=fim' },
  // estados da bateria: placar zerado, última onda (atrás), uma onda não vira (o texto mais comprido), empate em
  // que o rival leva, e a bateria encerrada com derrota
  { id: 'bateria-inicio', q: 'tela=bateria&estado=inicio' },
  { id: 'bateria-ultima', q: 'tela=bateria&estado=ultima', notch: true },
  { id: 'bateria-duas', q: 'tela=bateria&estado=duas' },
  { id: 'bateria-empate', q: 'tela=bateria&estado=empate-fora' },
  { id: 'bateria-eliminado', q: 'tela=bateria&variante=fim&estado=eliminado' },
  { id: 'campeonato', q: 'tela=campeonato' },
  // fim de temporada: pódio, título e fora do pódio (12º)
  { id: 'campeonato-fim', q: 'tela=campeonato&variante=fim', notch: true },
  { id: 'campeonato-fim-titulo', q: 'tela=campeonato&variante=fim&lugar=1' },
  { id: 'campeonato-fim-12', q: 'tela=campeonato&variante=fim&lugar=12' },
  { id: 'desafio', q: 'tela=desafio' },
  { id: 'desafio-aviso', q: 'tela=desafio&variante=aviso' },
  { id: 'desafio-feito', q: 'tela=desafio&variante=feito' },
  { id: 'recordes', q: 'tela=recordes' },
  { id: 'recordes-vazio', q: 'tela=recordes&variante=vazio' },
  { id: 'hud-manobra', q: 'tela=hud&momento=manobra', hud: 'manobra', notch: true },
  { id: 'hud-tubo', q: 'tela=hud&momento=tubo&hora=meio-dia', hud: 'tubo' },
  { id: 'hud-aereo', q: 'tela=hud&momento=aereo', hud: 'aereo' },
  { id: 'hud-queda', q: 'tela=hud&momento=queda', hud: 'queda' },
  { id: 'hud-bateria', q: 'tela=hud&momento=bateria&hora=manha', hud: 'bateria' },
  { id: 'hud-canhoto', q: 'tela=hud&momento=canhoto', hud: 'canhoto' },
  { id: 'hud-bateria-ultima', q: 'tela=hud&momento=bateria&estado=ultima', hud: 'bateria' },
  // a onda acaba por tempo: o aviso "Última seção" com a barra que esvazia, sozinho e com tudo ligado
  { id: 'hud-ultima-secao', q: 'tela=hud&momento=ultima-secao', hud: 'ultima-secao' },
  { id: 'hud-tudo-fim', q: 'tela=hud&momento=tudo-fim', hud: 'tudo-fim', notch: true },
  // plano de abertura (#ui[data-abertura="1"]): a câmera mostra a praia e do HUD fica só a pausa
  { id: 'hud-abertura', q: 'tela=hud&momento=abertura', hud: 'abertura', abertura: true, wait: 650 },
  // tudo ao mesmo tempo, com os textos mais longos que o jogo manda: nada pode ficar por cima de nada
  { id: 'hud-tudo', q: 'tela=hud&momento=tudo', hud: 'tudo', notch: true },
  { id: 'hud-tudo-dica', q: 'tela=hud&momento=tudo&dica=1', hud: 'tudo', notch: true },
  // as dicas de verdade da primeira onda, com o HUD do começo da onda: em telefone de pé a dica é uma legenda ao
  // lado da velocidade e acaba antes da faixa do horizonte, onde mora o marco da praia
  { id: 'hud-dica-primeira', q: 'tela=hud&momento=manobra&dica=primeira', hud: 'manobra', notch: true },
  { id: 'hud-dica-curta', q: 'tela=hud&momento=tudo&dica=curta', hud: 'tudo' },
  // (sem dica: o treinador só existe no treino, que é sempre arcade; ver src/app/game.js)
  { id: 'hud-tudo-competitivo', q: 'tela=hud&momento=tudo&regras=competitivo', hud: 'tudo' },
  { id: 'hud-tudo-bateria', q: 'tela=hud&momento=tudo-bateria', hud: 'tudo-bateria' },
  { id: 'hud-tudo-canhoto', q: 'tela=hud&momento=tudo-canhoto&dica=1', hud: 'tudo-canhoto' },
  { id: 'hud-tudo-ar', q: 'tela=hud&momento=tudo-ar&dica=1', hud: 'tudo-ar' },
  { id: 'hud-queda-longa', q: 'tela=hud&momento=queda-longa&dica=1', hud: 'queda-longa' },
  { id: 'dica', q: 'tela=dica', hud: 'dica' },
  { id: 'pausa', q: 'tela=pausa', notch: true },
  // em bateria reiniciar gasta a onda; no campeonato sair também (dois avisos)
  { id: 'pausa-bateria', q: 'tela=pausa&modo=bateria&estado=ultima' },
  { id: 'pausa-campeonato', q: 'tela=pausa&modo=campeonato', notch: true },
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
  return { n: items.length, out, names: items.map((i) => name(i.el)) };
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
  // as duas fontes tardias (texto e títulos retos): a bancada pede e aplica já; as capturas saem com a fonte final
  if (!/(^|&)fontes=jogo/.test(q)) {
    await page.waitForFunction(() => !!document.getElementById('ui').dataset.fontes, null, { timeout: 15000 });
    if (await page.evaluate(() => document.getElementById('ui').dataset.fontes !== '1')) throw new Error('as fontes da interface não carregaram (#ui[data-fontes] diferente de "1")');
  }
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
      // com 340 px de altura ou menos o lema sai (é a frase de efeito; nome, fatos, medidores e recorde ficam)
      if (!el.checkVisibility()) { if (sel !== '.ficha__lema' || H > 340) out.push(`ficha: ${sel} escondido`); continue; }
      const r = el.getBoundingClientRect();
      if (r.top < dr.top - 0.5 || r.bottom > dr.bottom + 0.5) out.push(`ficha: ${sel} pede rolagem (${px(r.top)} a ${px(r.bottom)}, área ${px(dr.top)} a ${px(dr.bottom)})`);
    }
    // QA-24: nada da ficha passa da largura dela (as barras da coluna da direita ficavam cortadas em 568×320)
    const ficha = tela.querySelector('.ficha--pico'); const fr = ficha.getBoundingClientRect();
    if (det.scrollWidth > det.clientWidth + 1 || ficha.scrollWidth > ficha.clientWidth + 1) out.push(`ficha mais larga que a caixa: ${ficha.scrollWidth} px de conteúdo em ${ficha.clientWidth} px`);
    const bars = [...ficha.querySelectorAll('.medidores > *')].filter((m) => m.checkVisibility());
    if (bars.length !== 6) out.push(`a ficha devia mostrar 6 medidores (mostra ${bars.length})`);
    for (const m of ficha.querySelectorAll('.medidores *, .ficha__fatos *, .recorde *')) {
      if (!m.checkVisibility()) continue;
      const r = m.getBoundingClientRect();
      if (r.width > 0 && (r.left < fr.left - 0.5 || r.right > fr.right + 0.5)) { out.push(`ficha: ${m.className || m.tagName} sai pela lateral (${px(r.left)} a ${px(r.right)}, ficha ${px(fr.left)} a ${px(fr.right)})`); break; }
    }
  }
  return out;
}

// Conferência própria da tela de bateria (QA-24): no placar, nome, etiqueta "Você", as duas melhores e a soma de
// cada linha não se encostam, e tudo fica dentro da linha.
function placarAudit() {
  const out = [];
  const tela = document.querySelector('#ui .tela:not([hidden])');
  const px = (n) => Math.round(n * 10) / 10;
  const ink = (el) => { const r = document.createRange(); r.selectNodeContents(el); let b = null; for (const c of r.getClientRects()) { if (c.width < 0.5 || c.height < 0.5) continue; b = b ? { left: Math.min(b.left, c.left), top: Math.min(b.top, c.top), right: Math.max(b.right, c.right), bottom: Math.max(b.bottom, c.bottom) } : { left: c.left, top: c.top, right: c.right, bottom: c.bottom }; } return b; };
  let n = 0;
  for (const lin of tela.querySelectorAll('.placar__lin, .ranking__lin')) {
    const lr = lin.getBoundingClientRect();
    const parts = [...lin.querySelectorAll('.placar__pos, .ranking__pos, .placar__quem, .selo, .placar__ondas, .placar__total, .ranking__pts')].filter((e) => e.checkVisibility()).map((e) => ({ e, r: ink(e) })).filter((x) => x.r);
    n += 1;
    for (const { e, r } of parts) if (r.left < lr.left - 0.5 || r.right > lr.right + 0.5) out.push(`placar: ${e.className} "${e.textContent.trim().slice(0, 16)}" sai da linha (${px(r.left)} a ${px(r.right)}, linha ${px(lr.left)} a ${px(lr.right)})`);
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i], b = parts[j];
      if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), hh = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 0.75 && hh > 0.75) out.push(`placar: "${a.e.textContent.trim().slice(0, 16)}" por cima de "${b.e.textContent.trim().slice(0, 16)}" (${px(w)}×${px(hh)} px)`);
    }
  }
  if (!n) out.push('placar sem linhas');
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
      if (vp.only && !EVERY_SHOT && !vp.only.test(shot.id)) continue;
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
        if (shot.abertura) {
          // plano de abertura: do HUD inteiro, só o botão de pausa à vista (e ele continua tocável)
          const ov = await page.evaluate(overlapAudit, HUD_PIECES);
          ok(ov.n === 1 && /^hud__pausa/.test(ov.names[0] || ''), `${where} (abertura)`, `no plano de abertura só a pausa devia estar à vista; à vista: ${ov.names.join(', ') || 'nada'}`);
          ok(await page.evaluate(() => document.getElementById('ui').dataset.abertura === '1'), `${where} (abertura)`, '#ui devia estar com data-abertura="1"');
        } else if (shot.hud) {
          const ov = await page.evaluate(overlapAudit, HUD_PIECES);
          ok(ov.n >= 4 && ov.out.length === 0, `${where} (sobreposição)`, ov.out.join(' | ') || `só ${ov.n} peças do HUD à vista`);
          if (shot.id.startsWith('hud-tudo') || shot.id.startsWith('hud-queda-longa')) hudWorst.push(`${shot.id}${v.suffix} @ ${vp.id}: ${ov.n} peças`);
        }
        if (shot.hud && (shot.id === 'dica' || /&dica=/.test(shot.q)) && vp.height > vp.width && vp.width <= 480) {
          // Telefone de pé: a dica é uma legenda (só o texto; o título fica para leitor de tela) e, de 360 px de
          // largura para cima, mora ao lado da velocidade, antes do aviso, e acaba antes da faixa do horizonte
          // (20% da altura, contados depois do entalhe). A dica comprida (mais de 76 letras) é outra regra, abaixo.
          const t = await page.evaluate(() => {
            const ui = document.getElementById('ui'); const d = ui.querySelector('.sobre .dica');
            const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
            const b = d.querySelector('.dica__txt b'); const ico = d.querySelector('.dica__ico'); const bar = d.querySelector('.dica__barra');
            return {
              d: box(d), st: parseFloat(getComputedStyle(ui).getPropertyValue('--st')) || 0, ico: getComputedStyle(ico).display !== 'none', titulo: box(b), tituloTxt: b.textContent,
              txt: box(d.querySelector('.dica__txt span')), bar: bar.hidden ? null : box(bar), vel: box(ui.querySelector('.hud__vel')), pausa: box(ui.querySelector('.hud__pausa')),
              aviso: ui.querySelector('.hud__aviso.is-on') ? box(ui.querySelector('.hud__aviso')) : null, comp: ui.querySelector('.hud').matches('.hud--competitivo, .hud--bateria'),
              longa: ui.dataset.dicaLonga === '1', letras: d.querySelector('.dica__txt span').textContent.length,
              linha: parseFloat(getComputedStyle(d.querySelector('.dica__txt span')).lineHeight) || 19,
            };
          });
          const wd = `${where} (dica)`;
          ok(!t.ico && t.titulo.w <= 2 && t.titulo.h <= 2 && t.tituloTxt.length > 0, wd, 'em telefone de pé a dica devia ser só o texto, com o título guardado para leitor de tela');
          ok(!t.bar || (t.bar.t >= t.txt.b - 0.5 && t.bar.b <= t.d.b && t.bar.l >= t.d.l && t.bar.r <= t.d.r), wd, `o fio do progresso devia ficar abaixo do texto, dentro da dica (texto até ${Math.round(t.txt.b)}, fio ${t.bar && Math.round(t.bar.t)}..${t.bar && Math.round(t.bar.b)}, dica até ${Math.round(t.d.b)})`);
          ok(t.longa === (t.letras > 76), wd, `dica de ${t.letras} letras devia ${t.letras > 76 ? '' : 'não '}marcar #ui[data-dica-longa]`);
          if (t.longa) {
            // dica comprida das lições: na largura toda, depois do aviso, em três linhas no máximo
            ok(t.d.w >= vp.width - 40, wd, `a dica comprida devia usar a largura toda (${Math.round(t.d.w)} de ${vp.width} px)`);
            ok(t.txt.h <= t.linha * 3 + 1, wd, `a dica comprida devia caber em três linhas (${Math.round(t.txt.h / t.linha)} linhas, ${t.letras} letras)`);
            ok(!t.aviso || t.d.t >= t.aviso.t, wd, `a dica comprida devia vir depois do aviso (dica em ${Math.round(t.d.t)}, aviso em ${t.aviso && Math.round(t.aviso.t)})`);
          } else if (vp.width >= 360 && !t.comp) {
            ok(t.d.b - t.st <= vp.height * 0.2 + 0.5, wd, `a dica devia acabar antes da faixa do horizonte (20% de ${vp.height} = ${Math.round(vp.height * 0.2)} px depois do entalhe); acaba em ${Math.round(t.d.b - t.st)}`);
            ok(t.d.t >= t.pausa.b - 0.5 && (t.d.l >= t.vel.r || t.d.r <= t.vel.l), wd, `a dica devia ficar abaixo da pausa e ao lado da velocidade (dica ${Math.round(t.d.l)},${Math.round(t.d.t)}; pausa até ${Math.round(t.pausa.b)}; velocidade ${Math.round(t.vel.l)}..${Math.round(t.vel.r)})`);
            ok(!t.aviso || t.aviso.t >= t.d.b, wd, `o aviso devia vir depois da dica (aviso em ${t.aviso && Math.round(t.aviso.t)}, dica até ${Math.round(t.d.b)})`);
          }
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
        if (shot.id.startsWith('bateria') || shot.id.startsWith('campeonato')) {
          const pl = await page.evaluate(placarAudit);
          ok(pl.length === 0, `${where} (placar)`, pl.join(' | '));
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
  // "Inverter vertical" liga nos esquemas de arrastar…
  await tap(page, 'chave:invertY'); await page.waitForTimeout(120);
  ok(await page.evaluate(() => window.__bancada.state.settings.invertY === true && document.querySelector('#ui [data-k="chave:invertY"]').getAttribute('aria-checked') === 'true'), where, 'Inverter vertical devia ligar no esquema de arrastar');
  // …e fica apagado no Um toque, onde não vale (QA-52): mostra desligado, diz por quê e não emite ação
  await tap(page, 'scheme:umtoque'); await page.waitForTimeout(120);
  const inv = await page.evaluate(() => { const b = document.querySelector('#ui [data-k="chave:invertY"]'); return { off: b.getAttribute('aria-disabled'), on: b.getAttribute('aria-checked'), txt: (b.closest('.chave, .linha, li, div') || b).textContent }; });
  ok(inv.off === 'true' && inv.on === 'false', where, `Inverter vertical devia ficar desabilitado e desligado no Um toque (aria-disabled=${inv.off}, aria-checked=${inv.on})`);
  ok(/Um toque/.test(inv.txt), where, `Inverter vertical desabilitado devia dizer por quê (texto: "${inv.txt.replace(/\s+/g, ' ').trim().slice(0, 80)}")`);
  const beforeInv = (await actions(page)).length;
  await tap(page, 'chave:invertY'); await page.waitForTimeout(80);
  ok((await actions(page)).length === beforeInv, where, 'Inverter vertical desabilitado emitiu ação');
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
  // carga: só a fonte dos títulos em itálico é pré-carregada e declarada no CSS; as outras duas chegam por
  // src/ui/fontes.js depois do primeiro quadro (docs/relatorios/desempenho.md, seção de carga)
  const fonts = await page.evaluate(async () => {
    const pre = [...document.querySelectorAll('link[rel=preload][as=font]')].map((l) => ({ href: l.getAttribute('href'), cross: l.hasAttribute('crossorigin'), type: l.type }));
    const css = await (await fetch(document.querySelector('link[rel=stylesheet][href*="mare-alta"]').href)).text();
    const faces = css.match(/@font-face\s*{[^}]*}/g) || [];
    return { pre, faces: faces.length, display: (faces[0] || '').match(/font-display:\s*([a-z]+)/)?.[1], italic: /font-style:\s*italic/.test(faces[0] || '') && /Italic-VF\.woff2/.test(faces[0] || '') };
  });
  ok(fonts.pre.length === 1 && /SofiaSansExtraCondensed-Italic-VF\.woff2$/.test(fonts.pre[0].href) && fonts.pre[0].cross && fonts.pre[0].type === 'font/woff2', where, `devia pré-carregar só a fonte do título em itálico (pré-cargas de fonte: ${JSON.stringify(fonts.pre)})`);
  ok(fonts.faces === 1 && fonts.italic && fonts.display === 'block', where, `o CSS devia declarar só a fonte do título em itálico, com font-display: block (achou ${fonts.faces} @font-face, font-display ${fonts.display})`);
  ok(errors.length === 0, where, errors.join(' | '));
  await context.close();
}

// ───────────────────────────── bateria, pausa e temporada ─────────────────────────────

// O que a interface diz em cada situação da bateria, com os dados no formato do app (statusText, ahead, hudLabel…)
// e no formato antigo (só need/placing). Três lugares por estado: resultado da onda, tela da bateria e HUD.
const HEAT_CASES = [
  // estado, quem está atrás?, última onda?, encerrada?, etiqueta esperada (resultado e tela), rótulo do HUD
  ['inicio', false, false, false, /Placar zerado/, /Valem/],
  ['atras', true, false, false, /Atrás/, /Precisa de/],
  ['frente', false, false, false, /Na frente/, /Na frente/],
  ['zona', false, false, false, /Classificando/, /Na frente/],
  ['empate', false, false, false, /Empate/, /Na frente/],
  ['empate-fora', true, false, false, /Empate/, /Precisa de/],
  ['duas', true, false, false, /Atrás/, /Duas somando/],
  ['sem-virada', true, true, false, /Sem virada/, /Sem virada/],
  ['ultima', true, true, false, /Atrás/, /Precisa de/],
  ['ultima-frente', false, true, false, /Na frente/, /Na frente/],
  ['venceu', false, false, true, /Vitória/, null],
  ['avancou', false, false, true, /Classificado/, null],
  ['eliminado', true, false, true, /Eliminado/, null],
  ['legado', true, false, false, /Atrás/, /Precisa de/],
];
async function heatTest(browser, vp) {
  const { context, page, log } = await newPage(browser, vp);
  const AHEAD = /Você está na frente|Na frente|Classificando|zona de classificação|Vitória|Você venceu|Você avançou|Classificado/;
  for (const [estado, behind, last, finished, label, hudLabel] of HEAT_CASES) {
    const where = `bateria/${estado} @ ${vp.id}`;
    await open(page, `tela=resultado&regras=competitivo&variante=bateria&estado=${estado}&parado=1`);
    const r = await page.evaluate(async () => {
      const txt = (el) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '');
      const ui = window.__ui; const B = window.__bancada;
      const out = { view: B.heatView(false) };
      const res = document.querySelector('#ui .tela--resultado:not([hidden])');
      out.res = { line: txt(res.querySelector('.res__bateria')), estado: (res.querySelector('.res__bateria') || {}).dataset?.estado, ultima: !!res.querySelector('.res__bateria .selo--ultima'), hero: txt(res.querySelector('[data-k="outra-onda"]')) };
      ui.show('bateria', B.data('bateria'));
      const bat = document.querySelector('#ui .tela--bateria:not([hidden])');
      out.bat = { all: txt(bat), call: txt(bat.querySelector('.chamada')), estado: (bat.querySelector('.chamada') || {}).dataset?.estado, ultima: !!bat.querySelector('.chamada .selo--ultima'), keys: [...bat.querySelectorAll('[data-k]')].map((b) => b.dataset.k), title: txt(bat.querySelector('h1')) };
      if (!out.view.finished) {
        B.moment('bateria');
        const hb = document.querySelector('#ui .hud__bateria');
        out.hud = { txt: txt(hb), on: hb.classList.contains('is-on'), ultima: hb.classList.contains('is-ultima'), tom: hb.dataset.tom };
      }
      return out;
    });
    const both = `${r.res.line} || ${r.bat.call}`;
    ok(label.test(r.res.line) && label.test(r.bat.call), where, `etiqueta esperada ${label} no resultado e na tela (resultado: "${r.res.line}"; tela: "${r.bat.call}")`);
    ok(r.res.estado === r.bat.estado && !!r.res.estado, where, `resultado e tela discordam do estado (${r.res.estado} × ${r.bat.estado})`);
    // QA-11: quem está atrás nunca lê que está na frente (nem no rótulo do HUD)
    if (behind) ok(!AHEAD.test(both) && !(r.hud && AHEAD.test(r.hud.txt)), where, `atrás no placar (${r.view.placing}º) e a interface diz que está na frente: "${both}"${r.hud ? ` / HUD "${r.hud.txt}"` : ''}`);
    else if (estado !== 'inicio') ok(!/Precisa de|Atrás|Sem virada|Eliminado/.test(both), where, `na zona de classificação e a interface diz que está atrás: "${both}"`);
    // QA-12: bateria encerrada diz que acabou e não conta ondas; a última onda tem etiqueta própria
    if (finished) {
      ok(/Bateria encerrada/.test(r.res.line) && !/Faltam? \d|Restam? \d/.test(both), where, `bateria encerrada devia dizer que acabou, sem contar ondas: "${both}"`);
      ok(/placar final/i.test(r.res.hero), where, `com a bateria encerrada o botão principal do resultado não pode prometer mais uma onda ("${r.res.hero}")`);
      ok(/Fim da bateria/i.test(r.bat.title) && r.bat.keys.includes('sair') && !r.bat.keys.includes('proxima-onda'), where, `tela de fim de bateria: título "${r.bat.title}", botões ${r.bat.keys.join(',')}`);
    } else {
      ok(/Mais uma onda/i.test(r.res.hero), where, `botão principal do resultado: "${r.res.hero}"`);
      ok(new RegExp(`Resta(m)? ${r.view.wavesLeft} onda(s)? de ${r.view.wavesTotal}`).test(r.bat.all), where, `a tela devia dizer quantas ondas restam ("${r.bat.call}")`);
      ok(r.bat.keys.includes('proxima-onda'), where, `tela de bateria sem "Próxima onda" (${r.bat.keys.join(',')})`);
      ok(r.hud.on && hudLabel.test(r.hud.txt), where, `HUD devia dizer ${hudLabel} (diz "${r.hud.txt}")`);
    }
    ok(r.res.ultima === last && r.bat.ultima === last && (finished || r.hud.ultima === last), where, `etiqueta de última onda: esperado ${last}; resultado ${r.res.ultima}, tela ${r.bat.ultima}, HUD ${r.hud ? r.hud.ultima : '-'}`);
    // português: nada de "1 ondas", "Faltam 0 ondas" ou ponto decimal
    ok(!/\b1 ondas\b|\b0 ondas?\b|\d\.\d{2}\b/.test(`${both} ${r.bat.all} ${r.hud ? r.hud.txt : ''}`), where, `plural ou número fora do padrão: "${both}"`);
  }

  // Pausa. Em bateria o menu avisa que reiniciar gasta a onda (QA-29); no surfe livre, não.
  for (const [modo, estado, expect] of [['', '', 0], ['bateria', '', 1], ['campeonato', '', 2], ['bateria', 'legado', 1]]) {
    const where = `pausa ${modo || 'livre'}${estado ? '/' + estado : ''} @ ${vp.id}`;
    await open(page, `tela=pausa${modo ? `&modo=${modo}` : ''}${estado ? `&estado=${estado}` : ''}&parado=1`);
    await page.waitForTimeout(ARM);
    const r = await page.evaluate(() => {
      const box = document.querySelector('#ui .sobre .pausa');
      const txt = (el) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '');
      const note = box.querySelector('.pausa__aviso');
      return { all: txt(box), notes: note ? [...note.querySelectorAll(':scope > span:not(.svg) > span')].map(txt).filter(Boolean) : [], restart: txt(box.querySelector('[data-k="reiniciar"]')), role: note ? note.getAttribute('role') : null };
    });
    ok(r.notes.length === expect, where, `esperava ${expect} aviso(s) no menu de pausa, achou ${r.notes.length}: ${r.notes.join(' / ')}`);
    if (expect) ok(/nota zero/.test(r.all) && /gasta a onda/.test(r.all), where, `o menu de pausa devia avisar que reiniciar gasta a onda: "${r.all}"`);
    else ok(!/gasta|nota zero/.test(r.all) && /Reiniciar a onda/.test(r.restart), where, `no surfe livre a pausa não devia falar em onda gasta: "${r.all}"`);
  }

  // Fim de temporada (QA-01): o que o jogador fez, a classificação final e o botão da próxima temporada.
  for (const lugar of [1, 3, 12]) {
    const where = `fim de temporada ${lugar}º @ ${vp.id}`;
    await open(page, `tela=campeonato&variante=fim&lugar=${lugar}&parado=1`);
    await page.waitForTimeout(ARM);
    const r = await page.evaluate(() => {
      const tela = document.querySelector('#ui .tela--campeonato:not([hidden])');
      const txt = (el) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '');
      const hero = tela.querySelector('.btn--heroi'); const hr = hero ? hero.getBoundingClientRect() : null;
      return { all: txt(tela), fecho: txt(tela.querySelector('.fecho')), num: txt(tela.querySelector('.fecho__num')), keys: [...tela.querySelectorAll('[data-k]')].map((b) => b.dataset.k), hero: hero ? { k: hero.dataset.k, txt: txt(hero), h: hr.height, bottom: hr.bottom, lines: Math.round(hero.querySelector('.btn__rotulo').getBoundingClientRect().height / parseFloat(getComputedStyle(hero.querySelector('.btn__rotulo')).lineHeight)) } : null, eu: txt(tela.querySelector('.ranking__lin.is-eu')), ganhos: tela.querySelectorAll('.fecho .ganho').length };
    });
    ok(/Temporada encerrada/i.test(r.fecho) && r.num === `${lugar}º`, where, `o fecho devia dizer "Temporada encerrada" e a colocação final ${lugar}º ("${r.fecho}")`);
    ok(r.hero && r.hero.k === 'disputar' && /Próxima temporada/i.test(r.hero.txt) && /Temporada 2/.test(r.hero.txt), where, `o botão principal devia abrir a próxima temporada (${JSON.stringify(r.hero)})`);
    ok(r.hero && r.hero.h >= 64 && r.hero.bottom <= vp.height + 0.5 && r.hero.lines === 1, where, `"Próxima temporada" com ${r.hero ? r.hero.h : '?'} px de altura, em ${r.hero ? r.hero.lines : '?'} linha(s)`);
    ok(r.keys.includes('voltar'), where, 'fim de temporada sem o botão de voltar');
    ok(r.ganhos >= 3 && /Classificação final/.test(r.all) && r.eu.startsWith(`${lugar}º`), where, `o fecho devia mostrar o que o jogador ganhou e a classificação final (ganhos: ${r.ganhos}; linha do jogador: "${r.eu}")`);
    ok(!/\b0 (pódios?|etapas?)\b|\b1 (pódios|etapas)\b/.test(r.fecho), where, `plural ou "0" de consolo no fecho: "${r.fecho}"`);
    const before = (await actions(page)).length;
    await tap(page, 'disputar'); await page.waitForTimeout(120);
    const acts = await actions(page);
    ok(acts.length === before + 1 && acts[acts.length - 1] === 'disputar', where, `tocar em "Próxima temporada" devia emitir "disputar" uma vez (emitiu: ${acts.slice(before).join(',') || 'nada'})`);
  }
  // início com a temporada encerrada: o atalho do campeonato chama para a nova temporada
  await open(page, 'tela=inicio&variante=fim&parado=1');
  // (a linha de baixo do atalho só aparece no iPad; o texto está no DOM em qualquer tamanho)
  ok(await page.evaluate(() => /Nova temporada/.test(document.querySelector('#ui .tela--inicio:not([hidden]) [data-k="ir:campeonato"]').textContent)), `início @ ${vp.id}`, 'com a temporada encerrada o atalho do campeonato devia dizer "Nova temporada"');

  ok(log.errors.length === 0, `bateria @ ${vp.id}`, log.errors.join(' | '));
  await context.close();
}

// Plano de abertura e fim por tempo, numa partida simulada inteira.
async function waveTest(browser, vp) {
  const where = `abertura e fim por tempo @ ${vp.id}`;
  const { context, page, log } = await newPage(browser, vp);
  await open(page, 'tela=hud&momento=abertura&parado=1');
  await page.waitForTimeout(500);
  const shown = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.checkVisibility({ checkOpacity: true, opacityProperty: true, visibilityProperty: true, checkVisibilityCSS: true }); }, sel);
  ok(await page.evaluate(() => document.getElementById('ui').dataset.abertura === '1'), where, 'hud.show({ intro: true }) devia marcar #ui[data-abertura="1"]');
  ok(!(await shown('#ui .hud__placar')) && (await shown('#ui .hud__pausa')), where, 'no plano de abertura o placar some e a pausa fica');
  // o botão de pausa continua valendo durante o plano de abertura
  const pb = await page.evaluate(() => { const r = window.__ui.hud.pauseButton.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, p: window.__pausas }; });
  await page.touchscreen.tap(pb.x, pb.y); await page.waitForTimeout(80);
  ok(await page.evaluate((p) => window.__pausas === p + 1, pb.p), where, 'a pausa devia responder durante o plano de abertura');
  await page.evaluate(() => { window.__ui.overlay(null); const f = window.__bancada.frame; f.intro = 0; window.__ui.hud.update(f); });
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => !('abertura' in document.getElementById('ui').dataset)), where, 'com intro em 0 o atributo data-abertura devia sair');
  ok(await shown('#ui .hud__placar'), where, 'depois do plano de abertura o placar devia aparecer');
  await page.evaluate(() => { window.__ui.hud.show({ mode: 'livre', rules: 'arcade', intro: true }); window.__ui.hud.hide(); });
  ok(await page.evaluate(() => !('abertura' in document.getElementById('ui').dataset)), where, 'hud.hide() devia limpar data-abertura');

  // partida simulada que acaba por tempo: o aviso "Última seção" fica até o fim e o resultado diz que a onda foi completa
  await open(page, 'tela=jogo&fim=tempo&abertura=1');
  await page.waitForFunction(() => window.__bancada.sim.active, null, { timeout: 5000 });
  ok(await page.evaluate(() => document.getElementById('ui').dataset.abertura === '1'), where, 'a onda devia começar no plano de abertura (HudFrame.intro > 0)');
  await page.evaluate(() => { window.__bancada.sim.t = 12.6; });
  await page.waitForFunction(() => { const a = document.querySelector('#ui .hud__aviso'); return a && a.classList.contains('is-on') && a.dataset.tom === 'fim'; }, null, { timeout: 4000 }).catch(() => {});
  const warn = await page.evaluate(() => { const a = document.querySelector('#ui .hud__aviso'); return { on: a.classList.contains('is-on'), tom: a.dataset.tom, txt: a.innerText.trim(), live: (a.closest('[aria-live]') || a).getAttribute('aria-live'), abertura: document.getElementById('ui').dataset.abertura, bar: !!a.querySelector('.hud__aviso-tempo') && a.querySelector('.hud__aviso-tempo').checkVisibility() }; });
  ok(warn.on && warn.tom === 'fim' && /Última seção/.test(warn.txt) && warn.bar, where, `o aviso de última seção devia aparecer com a barra de tempo (${JSON.stringify(warn)})`);
  ok(!warn.abertura, where, 'o plano de abertura devia ter acabado antes do meio da onda');
  await page.waitForTimeout(1300);
  ok(await page.evaluate(() => { const a = document.querySelector('#ui .hud__aviso'); return window.__bancada.sim.active ? a.classList.contains('is-on') && a.dataset.tom === 'fim' : true; }), where, 'o aviso de última seção devia ficar na tela até a onda acabar');
  await page.waitForFunction(() => window.__ui.current === 'resultado', null, { timeout: 6000 });
  const end = await page.evaluate(() => { const t = document.querySelector('#ui .res__topo'); return { fim: t.dataset.fim, txt: t.querySelector('.res__fim').innerText.trim(), check: !!t.querySelector('.res__fim svg'), hidden: [...t.querySelectorAll('svg')].every((x) => x.getAttribute('aria-hidden') === 'true') }; });
  ok(end.fim === 'completa' && /surfou até o fim/i.test(end.txt) && end.check && end.hidden, where, `o resultado da onda que acabou por tempo devia sair com o título de onda completa (${JSON.stringify(end)})`);
  ok(log.errors.length === 0, where, log.errors.join(' | '));
  await context.close();
}

// ───────────────────────────── fontes tardias ─────────────────────────────

// As duas fontes que saíram do caminho crítico (texto corrido e títulos retos). Com a rede atrasada de propósito:
//   1. o pedido delas só sai depois do primeiro quadro da interface;
//   2. numa tela comum, a fonte que chega NÃO entra: nenhuma caixa anda; ela entra na troca de tela seguinte;
//   3. na abertura (e no carregando), a fonte entra na hora e mesmo assim nenhuma caixa anda.
async function fontsTest(browser, vp) {
  const { context, page, log } = await newPage(browser, vp);
  const LATE = /fonts\/(SofiaSans-VF|SofiaSansExtraCondensed-VF)\.woff2/;
  const seen = [];
  // as fontes tardias ficam presas na rede até o teste soltar: assim a tela é medida, com certeza, antes de elas chegarem
  let hold = null; let release = () => {};
  const grab = () => { hold = new Promise((res) => { release = () => { hold = null; res(); }; }); };
  await context.route('**/fonts/*.woff2', async (route) => {
    const url = route.request().url();
    if (LATE.test(url)) { seen.push({ url, first: await page.evaluate(() => window.__primeiroQuadro || 0).catch(() => 0) }); if (hold) await hold; }
    await route.continue().catch(() => {});
  });
  await page.addInitScript(() => { requestAnimationFrame(() => { window.__primeiroQuadro = performance.now(); }); });
  // caixas de tudo o que está pintado (opacidade conta): topo, altura e, para blocos, esquerda e largura.
  // A chave é a posição do elemento no DOM, para a comparação não depender de quantos estão à vista.
  const boxes = () => page.evaluate(() => {
    const out = {};
    const ui = document.getElementById('ui'); let i = 0;
    for (const el of ui.querySelectorAll('.tela:not([hidden]) *')) {
      i += 1;
      if (el instanceof SVGElement && el.tagName !== 'svg') continue;
      if (!el.checkVisibility({ checkOpacity: true, opacityProperty: true, visibilityProperty: true, checkVisibilityCSS: true })) continue;
      const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
      const inline = getComputedStyle(el).display.startsWith('inline');
      out[`${i}:${el.tagName.toLowerCase()}.${(typeof el.className === 'string' ? el.className : '').split(' ')[0]}`] = [Math.round(r.top * 2) / 2, Math.round(r.height * 2) / 2, inline ? null : Math.round(r.left * 2) / 2, inline ? null : Math.round(r.width * 2) / 2, Math.round((r.left + r.right))];
    }
    return out;
  });
  // abre sem esperar o `load` da página (com as fontes presas na rede ele pode não vir) nem as fontes
  const openHeld = async (q) => {
    await page.goto(`${BASE}?${q}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.__ui && !!window.__primeiroQuadro);
    await page.waitForFunction(() => !document.getElementById('ui').dataset.armando, null, { timeout: 4000 });
  };
  const lateFaces = () => page.evaluate(() => [...document.fonts].filter((f) => f.style === 'normal' && /Sofia Sans/.test(f.family)).length);
  // `entry`: tela de entrada, onde o texto corrido só surge quando a fonte dele chega (pode aparecer caixa nova;
  // as que já estavam à vista não podem andar nem sumir)
  const diff = (a, b, entry) => {
    const out = []; const centre = entry;
    const gone = Object.keys(a).filter((k) => !b[k]); const born = Object.keys(b).filter((k) => !a[k]);
    if (gone.length) out.push(`sumiu da tela: ${gone.slice(0, 3).join(', ')}`);
    if (born.length && !entry) out.push(`apareceu na tela: ${born.slice(0, 3).join(', ')}`);
    for (const k of Object.keys(a)) {
      const x = a[k], y = b[k]; if (!y) continue;
      if (Math.abs(x[0] - y[0]) > 0.5 || Math.abs(x[1] - y[1]) > 0.5) out.push(`${k}: topo/altura ${x[0]}/${x[1]} → ${y[0]}/${y[1]}`);
      else if (x[2] !== null && y[2] !== null && (Math.abs(x[2] - y[2]) > 0.5 || Math.abs(x[3] - y[3]) > 0.5)) out.push(`${k}: esquerda/largura ${x[2]}/${x[3]} → ${y[2]}/${y[3]}`);
      else if (centre && Math.abs(x[4] - y[4]) > 2) out.push(`${k}: saiu do centro (${x[4] / 2} → ${y[4] / 2})`);
    }
    return out;
  };

  // 2. tela comum (início): a fonte chega e espera
  let where = `fontes numa tela aberta @ ${vp.id}`;
  grab();
  await openHeld('tela=inicio&fontes=jogo&parado=1');
  await page.waitForTimeout(250);
  const before = await boxes();
  ok((await lateFaces()) === 0, where, 'as fontes tardias não deviam estar valendo no primeiro quadro');
  release();
  await page.waitForFunction((n) => performance.getEntriesByType('resource').filter((e) => /fonts\/SofiaSans(ExtraCondensed)?-VF\.woff2/.test(e.name) && e.responseEnd > 0).length >= n, 2, { timeout: 15000 });
  await page.waitForTimeout(350);
  ok(seen.length === 2 && seen.every((x) => x.first > 0), where, `as duas fontes tardias deviam ser pedidas depois do primeiro quadro (pedidos: ${seen.length}; primeiro quadro já desenhado em cada pedido: ${seen.map((x) => x.first > 0).join(',')})`);
  ok(/SofiaSans-VF/.test((seen[0] || {}).url || ''), where, 'a fonte do texto corrido devia ser pedida primeiro');
  const held = await boxes();
  const moved = diff(before, held, false);
  ok((await lateFaces()) === 0 && !(await page.evaluate(() => document.getElementById('ui').dataset.fontes)), where, 'a fonte que chegou com uma tela aberta devia esperar a troca de tela');
  ok(moved.length === 0, where, `a chegada da fonte mexeu na tela aberta: ${moved.slice(0, 4).join(' | ')}`);
  await page.waitForTimeout(ARM);
  await tap(page, 'ir:praias'); await page.waitForTimeout(200);
  ok((await lateFaces()) === 2 && (await page.evaluate(() => document.getElementById('ui').dataset.fontes === '1')), where, 'na troca de tela as duas fontes deviam entrar (#ui[data-fontes="1"])');
  ok(await page.evaluate(() => { const p = document.querySelector('#ui .tela--praias:not([hidden]) .ficha__lema, #ui .tela--praias:not([hidden]) .fato'); return !!p && document.fonts.check(getComputedStyle(p).font); }), where, 'a tela nova devia desenhar com a fonte do texto já carregada');
  ok(await page.evaluate(() => window.__ui.fonts.ready.then((v) => v === true)), where, 'ui.fonts.ready devia resolver true');

  // 3. abertura e carregando: a fonte entra na hora, e nada sai do lugar
  for (const tela of ['abertura', 'carregando']) {
    where = `fontes na tela ${tela} @ ${vp.id}`;
    seen.length = 0; grab();
    await openHeld(`tela=${tela}&fontes=jogo&parado=1`);
    // um aviso comprido nasce antes das fontes (como o de "progresso não está sendo salvo"): não pode requebrar
    await page.evaluate(() => window.__bancada.toast('O progresso não está sendo salvo: este navegador não deixa gravar. O jogo segue só nesta sessão.', 'erro'));
    await page.waitForTimeout(450);
    const toastBox = () => page.evaluate(() => { const t = document.querySelector('#ui .avisos .aviso'); if (!t) return null; const r = t.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(','); });
    const toastA = await toastBox();
    const a = await boxes();
    const facesBefore = await lateFaces();
    release();
    await page.waitForFunction(() => document.getElementById('ui').dataset.fontes === '1', null, { timeout: 15000 });
    await page.waitForTimeout(450);
    const b = await boxes();
    const jump = diff(a, b, true);
    ok(facesBefore === 0 && (await lateFaces()) === 2, where, `na tela ${tela} as fontes deviam entrar assim que chegam (antes: ${facesBefore}; depois: ${await lateFaces()})`);
    ok(jump.length === 0, where, `a fonte entrou e alguma caixa andou: ${jump.slice(0, 4).join(' | ')}`);
    // o texto corrido não aparece na fonte do sistema para trocar depois: espera a fonte (ou 2,4 s) e surge pronto
    const toastB = await toastBox();
    ok(!!toastA && toastA === toastB, where, `o aviso que estava na tela mudou de caixa quando a fonte entrou (${toastA} → ${toastB})`);
    const texto = tela === 'abertura' ? 'span.abertura__lema' : 'p.carga__dica';
    const has = (m) => Object.keys(m).some((k) => k.endsWith(`:${texto}`));
    ok(!has(a) && has(b), where, `${texto} devia estar invisível antes da fonte e à vista depois (antes: ${has(a)}; depois: ${has(b)})`);
    ok(Object.keys(a).length >= 3, where, `com as fontes tardias presas, a tela ${tela} já devia mostrar o logotipo e o resto (${Object.keys(a).length} caixas à vista)`);
  }

  // 4. rede que falha: a interface segue com a fonte do sistema e tenta de novo na troca de tela
  where = `fontes com a rede falhando @ ${vp.id}`;
  release();
  await context.unroute('**/fonts/*.woff2');
  let fail = true;
  await context.route('**/fonts/*.woff2', (route) => (LATE.test(route.request().url()) && fail ? route.abort() : route.continue()));
  await openHeld('tela=inicio&fontes=jogo&parado=1');
  await page.waitForTimeout(600);
  ok((await lateFaces()) === 0 && (await page.evaluate(() => window.__ui.current === 'inicio')), where, 'sem as fontes tardias a interface devia seguir de pé');
  fail = false;
  await page.waitForTimeout(ARM);
  await tap(page, 'ir:praias'); await page.waitForTimeout(ARM);
  await tap(page, 'voltar');
  await page.waitForFunction(() => document.getElementById('ui').dataset.fontes === '1', null, { timeout: 15000 }).catch(() => {});
  ok(await page.evaluate(() => document.getElementById('ui').dataset.fontes === '1'), where, 'depois da falha, a troca de tela devia pedir as fontes de novo e aplicar');
  await context.unroute('**/fonts/*.woff2');
  // os erros de rede provocados de propósito não contam
  const real = log.errors.filter((e) => !/woff2|Failed to load resource|ERR_FAILED|net::ERR/.test(e));
  ok(real.length === 0, `fontes @ ${vp.id}`, real.join(' | '));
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
      // estados da bateria, pausa e fim de temporada: no iPhone em pé e na menor tela deitada
      const small = VIEWPORTS.find((v) => v.only) || VIEWPORTS[VIEWPORTS.length - 1];
      for (const vp of [...new Set([VIEWPORTS[0], small])]) await step(`bateria, pausa e temporada @ ${vp.id}`, () => heatTest(browser, vp));
      await step('abertura e fim por tempo', () => waveTest(browser, VIEWPORTS[0]));
      for (const vp of [...new Set([VIEWPORTS[0], VIEWPORTS[Math.min(1, VIEWPORTS.length - 1)]])]) await step(`fontes tardias @ ${vp.id}`, () => fontsTest(browser, vp));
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
