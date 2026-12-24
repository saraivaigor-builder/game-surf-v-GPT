// Várias capturas numa só sessão do navegador. Uso: node grid.cjs pasta largura altura "nome|query" ...
const { chromium } = require('playwright');
(async () => {
  const [dir, w, h, ...items] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  const logs = new Set();
  page.on('console', (m) => { if (m.type() === 'error') logs.add(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => logs.add('pageerror: ' + e.message.slice(0, 300)));
  for (const it of items) {
    const [name, query] = it.split('|');
    await page.goto(`http://localhost:5183/dev/surfer.html?${query}`);
    await page.waitForFunction('window.__ready === true || window.__error', null, { timeout: 90000 });
    const err = await page.evaluate('window.__error || null');
    if (err) console.log(name, 'ERRO', err.slice(0, 400));
    await page.screenshot({ path: `${dir}/${name}.png` });
  }
  if (logs.size) console.log([...logs].slice(0, 8).join('\n'));
  await browser.close();
})();
