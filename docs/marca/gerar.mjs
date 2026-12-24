// Gera os arquivos da marca a partir da fonte única do desenho (src/ui/brand.js):
//   node docs/marca/gerar.mjs
// Escreve os SVGs em docs/marca/ e o favicon em public/icons/. Os PNGs dos ícones saem de
// docs/marca/icones.cjs (captura de tela com Playwright; nenhuma biblioteca de imagem).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { logoSvg, simboloSvg } from '../../src/ui/brand.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const out = (file, svg) => { fs.writeFileSync(file, `${svg}\n`); console.log(path.relative(root, file)); };
const marca = (name) => path.join(here, name);

// "escuro" = para fundo escuro (letras cor de espuma). "claro" = para fundo claro (letras noite).
out(marca('logo.svg'), logoSvg({ standalone: true, pad: 12 }));
out(marca('logo-claro.svg'), logoSvg({ tone: 'claro', standalone: true, pad: 12 }));
out(marca('logo-empilhado.svg'), logoSvg({ layout: 'empilhado', standalone: true, pad: 12 }));
out(marca('logo-empilhado-claro.svg'), logoSvg({ layout: 'empilhado', tone: 'claro', standalone: true, pad: 12 }));
out(marca('simbolo.svg'), simboloSvg({ standalone: true, title: 'Maré Alta' }));
out(marca('simbolo-claro.svg'), simboloSvg({ tone: 'claro', standalone: true, title: 'Maré Alta' }));
out(marca('simbolo-icone.svg'), simboloSvg({ container: true, standalone: true, title: 'Maré Alta' }));
out(marca('simbolo-icone-claro.svg'), simboloSvg({ tone: 'claro', container: true, standalone: true, title: 'Maré Alta' }));

const icons = path.join(root, 'public/icons');
fs.mkdirSync(icons, { recursive: true });
out(path.join(icons, 'favicon.svg'), simboloSvg({ container: true, standalone: true, title: 'Maré Alta' }));
// matrizes dos PNGs (sangradas: o sistema arredonda os cantos)
out(path.join(here, '.icone-cheio.svg'), simboloSvg({ container: 'cheio', standalone: true }));
out(path.join(here, '.icone-seguro.svg'), simboloSvg({ container: 'seguro', standalone: true }));

// logo embutido na página (aparece antes de o JavaScript carregar)
const index = path.join(root, 'public/index.html');
if (fs.existsSync(index)) {
  const html = fs.readFileSync(index, 'utf8');
  const logo = logoSvg({ layout: 'empilhado', title: '' });
  const next = html.replace(/<!-- marca:logo -->[\s\S]*?<!-- \/marca:logo -->/, `<!-- marca:logo -->${logo}<!-- /marca:logo -->`);
  if (next !== html) { fs.writeFileSync(index, next); console.log('public/index.html (logo de abertura)'); }
}
