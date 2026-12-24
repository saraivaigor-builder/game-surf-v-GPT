// Gera a versão de uma linha do medidor (tools/perf/medidor-no-aparelho.js) para usar como favorito
// "javascript:" no Safari do iPhone, sem precisar de Mac.
//   node tools/perf/medidor-favorito.mjs            → escreve tools/perf/out/medidor-favorito.txt
// No iPhone: crie um favorito qualquer, edite-o e troque o endereço pelo conteúdo desse arquivo. Com o jogo
// aberto, toque no favorito: o painel aparece no alto da tela.
import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const fonte = fs.readFileSync(path.join(aqui, 'medidor-no-aparelho.js'), 'utf8');
const { code } = await esbuild.transform(fonte, { minify: true, target: 'safari15' });
const saida = path.join(aqui, 'out', 'medidor-favorito.txt');
fs.mkdirSync(path.dirname(saida), { recursive: true });
fs.writeFileSync(saida, 'javascript:' + encodeURIComponent(code.trim()));
console.log(`favorito → ${path.relative(path.resolve(aqui, '..', '..'), saida)} (${fs.statSync(saida).size} caracteres)`);
