// Vídeo de uma sessão do jogo real, capturado quadro a quadro (determinístico) em Chromium headless.
// Quem joga é um robô da simulação (game.autopilot) — está escrito no relatório e na legenda do vídeo.
//   node tools/video.cjs --url http://localhost:5190/ --out docs/video/mare-alta.mp4 --plan tools/video-plano.json
// O plano é uma lista de cenas: { beach, size, hour, wind, side, bot, opts, seconds, mode } (ver video-plano.json).
// Sem áudio: o som do jogo é sintetizado ao vivo pelo navegador e não entra na captura de imagens.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : d; };

(async () => {
  const url = arg('url', 'http://localhost:5190/'), out = arg('out', 'mare-alta.mp4');
  const W = +arg('w', 1280), H = +arg('h', 720), FPS = +arg('fps', 30), DPR = +arg('dpr', 1);
  const plan = JSON.parse(fs.readFileSync(arg('plan', 'tools/video-plano.json'), 'utf8'));
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', arg('crf', '20'), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-vf', `scale=${W}:${H}:flags=lanczos`, out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => { ff.on('exit', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg saiu com ${c}`)))); });
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__game && window.__game.state === 'abertura');
  await page.waitForTimeout(2000);
  let n = 0;
  const frame = async (count = 1) => {
    for (let i = 0; i < count; i++) {
      await page.evaluate((dt) => window.__game.manualFrame(dt), 1 / FPS);
      const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
      n++;
    }
  };
  const secs = (s) => frame(Math.round(s * FPS));
  const act = (type, payload) => page.evaluate(([t, p]) => window.__game.action(t, p), [type, payload || {}]);
  const state = () => page.evaluate(() => window.__game.state);

  for (const scene of plan) {
    const t0 = Date.now();
    if (scene.screen === 'abertura') { await secs(scene.seconds || 2); await act('abrir'); await secs(scene.after || 1.5); continue; }
    if (scene.screen) { await act('ir', { to: scene.screen }); await secs(scene.seconds || 2); await act('voltar'); await secs(0.4); continue; }
    if (scene.beach) { await act('ir', { to: scene.mode === 'bateria' ? 'bateria' : 'praias' }); await act('praia', { id: scene.beach }); }
    for (const k of ['size', 'hour', 'wind', 'tide', 'side']) if (scene[k]) await act('condicao', { key: k, value: scene[k] });
    if (scene.beach) await secs(scene.browse ?? 1.2);
    await act('surfar');
    if ((await state()) === 'bateria') await act('proxima-onda');
    await page.evaluate(([bot, opts]) => { const g = window.__game; const fn = g.bots(bot, opts || undefined); g.autopilot = (st, ride) => fn(st, ride); }, [scene.bot || 'bottomLip', scene.opts || null]);
    const max = Math.round((scene.seconds || 40) * FPS);
    let i = 0;
    for (; i < max; i++) { await frame(); if (i % 15 === 0 && (await state()) !== 'surf') break; }
    await page.evaluate(() => { window.__game.autopilot = null; });
    if ((await state()) === 'surf') { await page.evaluate(() => { const g = window.__game; for (let k = 0; k < 600 && g.state === 'surf'; k++) g.advance(60); }); }
    await secs(scene.result ?? 3.5);                       // tela de resultado com o replay em câmera lenta atrás
    await act('voltar'); await secs(0.5);
    console.log(`cena ${scene.beach || scene.screen || ''} ${scene.bot || ''}: ${i} quadros de onda, ${((Date.now() - t0) / 1000).toFixed(0)} s de captura`);
  }
  ff.stdin.end();
  await done;
  await browser.close();
  console.log(`${n} quadros → ${out} (${(fs.statSync(out).size / 1e6).toFixed(1)} MB, ${(n / FPS).toFixed(1)} s)`);
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
