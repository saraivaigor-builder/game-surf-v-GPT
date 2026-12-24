// Rasteriza os ícones do app a partir dos SVGs da marca, com captura de tela do Chromium.
//   node docs/marca/gerar.mjs && node docs/marca/icones.cjs
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const here = __dirname;
const icons = path.resolve(here, '../../public/icons');
const JOBS = [
  { src: '.icone-cheio.svg', out: 'apple-touch-icon.png', size: 180 },
  { src: '.icone-cheio.svg', out: 'icon-192.png', size: 192 },
  { src: '.icone-cheio.svg', out: 'icon-512.png', size: 512 },
  { src: '.icone-seguro.svg', out: 'icon-maskable-512.png', size: 512 },
];

(async () => {
  const browser = await chromium.launch();
  for (const job of JOBS) {
    const svg = fs.readFileSync(path.join(here, job.src), 'utf8').replace(/width="\d+" height="\d+"/, `width="${job.size}" height="${job.size}"`);
    const page = await browser.newPage({ viewport: { width: job.size, height: job.size }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#0c1d26}svg{display:block}</style>${svg}`);
    await page.screenshot({ path: path.join(icons, job.out), clip: { x: 0, y: 0, width: job.size, height: job.size } });
    await page.close();
    console.log(`public/icons/${job.out}`);
  }
  await browser.close();
})();
