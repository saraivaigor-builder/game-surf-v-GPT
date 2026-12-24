// QA — roda todos os testes qa-*.cjs em sequência (um de cada vez: o GL por software não aguenta dois) e
// resume. Sai com código ≠ 0 se algum falhar.
//   node tests/e2e/qa-all.cjs [porta=5192] [--so=modos,pausa] [--sem=aparelhos] [--verboso] [--log=pasta]
//   (--log guarda a saída completa de cada conjunto em pasta/qa-<nome>.log)
// Antes: node tools/build.mjs --dev --out dist-qa --serve --port 5192
// Demora: cerca de 1 h 15 numa máquina de 4 núcleos ocupada (pausa ~25 min, aparelhos ~25 min).
// Tudo aqui é Chromium headless com toque e tela emulados. Não é aparelho físico e não é Safari.
const { spawnSync } = require('child_process');
const path = require('path');

const ORDER = ['modos', 'persistencia', 'praias', 'entrada', 'pausa', 'quedas', 'exploits', 'memoria', 'textos', 'aparelhos'];
const args = process.argv.slice(2);
const port = args.find((a) => /^\d+$/.test(a)) || '5192';
const pick = (flag) => { const a = args.find((x) => x.startsWith(flag + '=')); return a ? a.split('=')[1].split(',').filter(Boolean) : null; };
const only = pick('--so'), skip = pick('--sem') || [];
const logDir = (pick('--log') || [])[0];
if (logDir) require('fs').mkdirSync(logDir, { recursive: true });
const pass = args.filter((a) => a === '--verboso');
const list = ORDER.filter((n) => (!only || only.includes(n)) && !skip.includes(n));

const rows = [];
for (const name of list) {
  const file = path.join(__dirname, `qa-${name}.cjs`);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [file, port, ...pass], { encoding: 'utf8', timeout: 60 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  if (logDir) require('fs').writeFileSync(path.join(logDir, `qa-${name}.log`), `${out}\nexit ${r.status}\n`);
  const last = out.trim().split('\n').filter((l) => /^(ok|FALHOU)\b/.test(l)).pop() || (r.error ? `FALHOU qa-${name}: ${r.error.message}` : `FALHOU qa-${name}: sem linha de resumo (código ${r.status})`);
  const fails = out.split('\n').filter((l) => /^ FALHA/.test(l));
  rows.push({ name, code: r.status === null ? 1 : r.status, secs: Math.round((Date.now() - t0) / 1000), last, fails });
  console.log(last);
  for (const f of fails.slice(0, pass.length ? 999 : 6)) console.log(`   ${f.trim().slice(0, 200)}`);
  if (!pass.length && fails.length > 6) console.log(`   … mais ${fails.length - 6} (rode node tests/e2e/qa-${name}.cjs ${port} para ver tudo)`);
}
const bad = rows.filter((r) => r.code !== 0);
const total = rows.reduce((a, r) => a + r.secs, 0);
console.log(`\n${bad.length ? 'FALHOU' : 'ok'} qa-all: ${rows.length - bad.length}/${rows.length} conjuntos sem falha em ${Math.round(total / 60)} min${bad.length ? ` — com falha: ${bad.map((r) => r.name).join(', ')}` : ''} (Chromium headless, toque e tela emulados; não é aparelho físico)`);
process.exit(bad.length ? 1 : 0);
