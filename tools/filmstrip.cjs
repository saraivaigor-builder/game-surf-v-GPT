// Folha de contato de uma onda jogada por robô, quadro a quadro (determinístico), para revisão visual.
//   node tools/filmstrip.cjs --url http://localhost:5190/ --bot bottomLip --beach arpoador --out /caminho/base
//        [--w 844 --h 390 --every 0.5 --frames 16 --start 1.5 --size medio --hour manha --seedskip 0]
// Gera <out>-NN.png e, se houver ffmpeg, <out>-folha.png. Chromium headless (GL por software): serve para
// ver enquadramento, pose e leitura da onda; não mede desempenho.
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };
(async () => {
  const url = arg('url', 'http://localhost:5190/'), out = arg('out', 'filme');
  const W = +arg('w', 844), H = +arg('h', 390), every = +arg('every', 0.5), frames = +arg('frames', 16), start = +arg('start', 1.5);
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__game && window.__game.state === 'abertura');
  await page.waitForTimeout(1500);                      // modelos do surfista
  await page.evaluate(([beach, size, hour, bot, opts]) => {
    const g = window.__game;
    g.action('abrir');
    if (beach) g.action('praia', { id: beach });
    if (size) g.action('condicao', { key: 'size', value: size });
    if (hour) g.action('condicao', { key: 'hour', value: hour });
    g.action('surfar');
    const fn = g.bots(bot, opts ? JSON.parse(opts) : undefined);
    g.autopilot = (st, ride) => fn(st, ride);
    g.manualFrame(1 / 60);
  }, [arg('beach', ''), arg('size', ''), arg('hour', ''), arg('bot', 'bottomLip'), arg('opts', '')]);
  const files = [];
  const stepTo = (dt) => page.evaluate((dt) => { const g = window.__game; for (let t = 0; t < dt - 1e-6; t += 1 / 60) g.manualFrame(1 / 60); const s = g.run.ride.state; return { t: s.t, phase: s.phase, u: s.u, v: s.speed, state: g.state, pts: g.run.ride.score.points || 0 }; }, dt);
  await stepTo(start);
  for (let i = 0; i < frames; i++) {
    const info = await stepTo(i === 0 ? 1 / 60 : every);
    const f = `${out}-${String(i).padStart(2, '0')}.png`;
    await page.screenshot({ path: f }); files.push(f);
    console.log(i, JSON.stringify(info));
    if (info.state !== 'surf') break;
  }
  await browser.close();
  try {
    const cols = Math.min(4, files.length), rows = Math.ceil(files.length / cols);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${out}-%02d.png`, '-vf', `scale=${Math.round(W * 0.6)}:-1,tile=${cols}x${rows}`, '-frames:v', '1', `${out}-folha.png`]);
    console.log('folha:', `${out}-folha.png`);
  } catch (e) { console.log('sem folha de contato:', e.message.split('\n')[0]); }
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
