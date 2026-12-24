'use strict';
// Roda os testes de áudio:   node tests/e2e/audio-all.cjs
// Reconstrói a bancada (dist-audio), sobe o servidor na porta 5184 se ainda não houver um e chama o
// runner nativo do Node. Código de saída ≠ 0 se algum teste falhar.
const { spawn } = require('node:child_process');
const path = require('node:path');
const { ensureBench, stopBench, BASE, ROOT } = require('./audio-_lib.cjs');

if (process.env.NODE_TEST_CONTEXT) process.exit(0);   // chamado por engano dentro de `node --test`: não recursa

(async () => {
  try { await ensureBench(); } catch (e) { console.error(String(e.message || e)); process.exit(1); }
  const arquivos = ['audio-e2e', 'audio-medicao'].map((n) => path.join(__dirname, `${n}.cjs`));
  const run = spawn(process.execPath, ['--test', '--test-reporter=spec', '--test-concurrency=1', '--test-timeout=600000', ...arquivos],
    { cwd: ROOT, stdio: 'inherit', env: { ...process.env, AUDIO_BENCH: BASE } });
  run.on('exit', (code) => { stopBench(); process.exit(code == null ? 1 : code); });
})();
