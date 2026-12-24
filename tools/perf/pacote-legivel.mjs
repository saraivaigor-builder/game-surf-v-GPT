// Pacote LEGÍVEL do jogo, só para medições que precisam de nome de função (perfil de alocação).
//   node tools/perf/pacote-legivel.mjs [--out tools/perf/out/legivel/game.js] [--remendo arquivo.mjs]
// Mesmas opções de tools/build.mjs em produção (__DEV__ = false, mesmo alvo), menos a minificação: o código
// que roda é o mesmo, só com os nomes. Não substitui o build de ninguém e não escreve em dist*/.
//
// --remendo: módulo com `export default [{ arquivo: 'src/…', de: 'trecho', para: 'trecho' }, …]`. Aplica as trocas
// de texto EM MEMÓRIA na hora de empacotar (src/ não é tocado) — serve para provar o ganho de uma correção
// proposta no relatório antes de ela ir para o dono do arquivo. Falha se um trecho não for encontrado.
import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const outfile = path.resolve(root, opt('--out', 'tools/perf/out/legivel/game.js'));
const minify = args.includes('--min');

const plugins = [];
const arqRemendo = opt('--remendo', null);
if (arqRemendo) {
  const lista = (await import(pathToFileURL(path.resolve(root, arqRemendo)).href)).default;
  const porArquivo = new Map();
  for (const r of lista) { const k = path.resolve(root, r.arquivo); if (!porArquivo.has(k)) porArquivo.set(k, []); porArquivo.get(k).push(r); }
  const usados = new Set();
  plugins.push({
    name: 'remendo-de-rascunho',
    setup(b) {
      b.onLoad({ filter: /\.js$/ }, (a) => {
        const rs = porArquivo.get(a.path);
        if (!rs) return null;
        let txt = fs.readFileSync(a.path, 'utf8');
        for (const r of rs) {
          if (!txt.includes(r.de)) throw new Error(`remendo: trecho não encontrado em ${r.arquivo}:\n${r.de}`);
          txt = txt.replace(r.de, r.para); usados.add(r);
        }
        return { contents: txt, loader: 'js' };
      });
      b.onEnd(() => { for (const r of lista) if (!usados.has(r)) throw new Error(`remendo não aplicado (arquivo fora do pacote?): ${r.arquivo}`); });
    },
  });
}

fs.mkdirSync(path.dirname(outfile), { recursive: true });
await esbuild.build({
  bundle: true, format: 'esm', target: ['es2020', 'safari15'], minify, sourcemap: false, legalComments: 'none',
  loader: { '.glsl': 'text', '.vert': 'text', '.frag': 'text' },
  define: { __DEV__: 'false' }, logLevel: 'warning',
  entryPoints: [path.join(root, 'src/main.js')], outfile, plugins,
});
console.log(`pacote ${minify ? 'minificado' : 'legível'}${arqRemendo ? ' COM REMENDO de rascunho (' + arqRemendo + ')' : ''} → ${path.relative(root, outfile)} (${fs.statSync(outfile).size} B)`);
