'use strict';
// Roda todos os testes de controles:   node tests/e2e/input-all.cjs
// Reconstrói a bancada (dist-input), sobe o servidor na porta 5182 se ainda não houver um, e chama
// o runner nativo do Node nos arquivos abaixo. Código de saída ≠ 0 se algum teste falhar.
const { spawn, spawnSync } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

if (process.env.NODE_TEST_CONTEXT) process.exit(0);   // chamado por engano dentro de `node --test`: não recursa

const root = path.resolve(__dirname, '../..');
const PORT = 5182;
const FILES = ['input-unit', 'input-axes', 'input-sim', 'input-pause', 'input-pause-edge', 'input-lifecycle', 'input-multitouch', 'input-gestures', 'input-schemes', 'input-desktop']
  .map((n) => path.join(__dirname, `${n}.cjs`));

const reachable = () => new Promise((resolve) => {
  const req = http.get({ host: 'localhost', port: PORT, path: '/dev/input.html', timeout: 1500 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
  req.on('error', () => resolve(false));
  req.on('timeout', () => { req.destroy(); resolve(false); });
});

(async () => {
  const build = spawnSync(process.execPath, ['tools/build.mjs', '--dev', '--out', 'dist-input'], { cwd: root, stdio: 'inherit' });
  if (build.status !== 0) process.exit(build.status || 1);
  let server = null;
  if (!(await reachable())) {
    server = spawn(process.execPath, ['tools/build.mjs', '--dev', '--out', 'dist-input', '--serve', '--port', String(PORT)], { cwd: root, stdio: 'ignore' });
    for (let i = 0; i < 40 && !(await reachable()); i++) await new Promise((r) => setTimeout(r, 250));
    if (!(await reachable())) { console.error(`bancada não respondeu em http://localhost:${PORT}/dev/input.html`); server.kill(); process.exit(1); }
  }
  const args = ['--test', '--test-reporter=spec', `--test-concurrency=${process.env.INPUT_TEST_JOBS || 2}`, ...FILES];
  const run = spawn(process.execPath, args, { cwd: root, stdio: 'inherit', env: { ...process.env, INPUT_BENCH: `http://localhost:${PORT}/dev/input.html` } });
  run.on('exit', (code) => { if (server) server.kill(); process.exit(code == null ? 1 : code); });
})();
