// Captura da bancada do personagem. Uso: node shot.cjs saida.png "sit=trim&cam=jogo&t=1.2" [largura altura]
const { chromium } = require('playwright');
(async () => {
  const [out, query = '', w = '900', h = '1100'] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  await page.goto(`http://localhost:5183/dev/surfer.html?${query}`);
  await page.waitForFunction('window.__ready === true || window.__error', null, { timeout: 60000 });
  const err = await page.evaluate('window.__error || null');
  if (err) console.log('ERRO', err);
  await page.screenshot({ path: out });
  const info = await page.evaluate('window.__info ? JSON.stringify(window.__info()) : ""');
  console.log(out, info.slice(0, 300));
  if (logs.length) console.log(logs.slice(0, 12).join('\n'));
  await browser.close();
})();
