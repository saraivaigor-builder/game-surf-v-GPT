// Mede a PRIMEIRA chamada (a frio) de makeNoiseTextures() — src/render/textures.js — em processos novos do Node.
// É o mesmo motor de JavaScript do Chromium (V8); serve para dizer quanto do arranque do jogo é o cálculo das
// duas texturas de ruído. Não mede aparelho nenhum.
//   node tools/perf/ruido-no-arranque.mjs [--rep 5]
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = path.resolve(path.dirname(AQUI), '..', '..');
if (process.argv[2] === '--uma') {
  const m = await import(pathToFileURL(path.join(RAIZ, 'src', 'render', 'textures.js')).href);
  const t0 = performance.now();
  const r = m.makeNoiseTextures();
  const t1 = performance.now();
  if (!r.detail || !r.foam) throw new Error('makeNoiseTextures não devolveu as duas texturas');
  process.stdout.write(String(t1 - t0));
} else {
  const i = process.argv.indexOf('--rep'), n = i > 0 ? +process.argv[i + 1] : 5;
  const ms = [];
  for (let k = 0; k < n; k++) ms.push(+execFileSync(process.execPath, [AQUI, '--uma'], { encoding: 'utf8' }));
  ms.sort((a, b) => a - b);
  console.log(`# ruido-no-arranque  ${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}  Node ${process.version}`);
  console.log(`makeNoiseTextures(), 1ª chamada em processo novo, ${n} processos — ms de parede: mín ${ms[0].toFixed(1)} · mediana ${ms[n >> 1].toFixed(1)} · máx ${ms[n - 1].toFixed(1)}`);
}
