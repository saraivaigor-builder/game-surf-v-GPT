// Avalia uma expressão na bancada. Uso: node eval.cjs "query" "expressão JS"
const { chromium } = require('playwright');
(async () => {
  const [query, expr] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 300, height: 300 } });
  page.on('pageerror', (e) => console.log('pageerror: ' + e.message.slice(0, 300)));
  await page.goto(`http://localhost:5183/dev/surfer.html?${query}`);
  await page.waitForFunction('window.__ready === true || window.__error', null, { timeout: 90000 });
  console.log(JSON.stringify(await page.evaluate(expr)));
  await browser.close();
})();
