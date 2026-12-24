// Miniaturas das praias feitas pelo próprio motor: a vista do line-up de cada praia, na melhor hora dela.
//   node tools/thumbs.cjs [--url http://localhost:5190/] [--out public/assets/praias] [--only arpoador,cacimba] [--t 6]
// Gera <id>.jpg (640×360) e <id>@2x.jpg (1280×720). Chromium headless (GL por software): a imagem é a do jogo,
// só que renderizada devagar. Precisa do ffmpeg para converter.
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };

(async () => {
  const url = arg('url', 'http://localhost:5190/'), out = path.resolve(arg('out', 'public/assets/praias')), only = arg('only', '');
  const settle = +arg('t', 6);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__game && window.__game.state === 'abertura', null, { timeout: 120000 });
  await page.waitForTimeout(1500);
  const beaches = await page.evaluate(() => { const g = window.__game; g.action('abrir'); g.action('ir', { to: 'praias' }); g.manualFrame(1 / 60); return g._beachesData().beaches.map((b) => ({ id: b.id, hour: b.bestHour })); });
  for (const b of beaches) {
    if (only && !only.split(',').includes(b.id)) continue;
    await page.evaluate(([id, hour, settle]) => {
      const g = window.__game;
      g.action('praia', { id });
      if (hour) g.action('condicao', { key: 'hour', value: hour });
      g.options && g.view.setOptions && g.view.setOptions({ quality: 'alto' });
      for (let t = 0; t < settle; t += 1 / 30) g.manualFrame(1 / 30);       // deixa a vitrine e a câmera assentarem
      document.getElementById('ui').style.visibility = 'hidden';
      g.manualFrame(1 / 60);
    }, [b.id, b.hour, settle]);
    const png = path.join(out, `${b.id}.png`);
    await page.locator('#gl').screenshot({ path: png });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-q:v', '3', path.join(out, `${b.id}@2x.jpg`)]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-vf', 'scale=640:360:flags=lanczos', '-q:v', '3', path.join(out, `${b.id}.jpg`)]);
    fs.unlinkSync(png);
    await page.evaluate(() => { document.getElementById('ui').style.visibility = ''; });
    console.log('ok', b.id, b.hour || '');
  }
  await browser.close();
  // registra no app quais praias têm miniatura (a interface só pede a foto de quem está na lista)
  const ids = fs.readdirSync(out).filter((f) => /^[a-z-]+\.jpg$/.test(f)).map((f) => f.replace('.jpg', '')).filter((id) => fs.existsSync(path.join(out, `${id}@2x.jpg`))).sort();
  fs.writeFileSync(path.resolve('src/data/thumbs.js'), `// Praias que têm miniatura feita pelo motor em public/assets/praias/<id>.jpg (e <id>@2x.jpg).\n// Arquivo gerado por tools/thumbs.cjs — não edite à mão.\nexport const THUMBS = new Set(${JSON.stringify(ids)});\n`);
  console.log('src/data/thumbs.js:', ids.length, 'praias');
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
