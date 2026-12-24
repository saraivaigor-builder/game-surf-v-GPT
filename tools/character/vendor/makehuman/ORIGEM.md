# Origem dos arquivos desta pasta

- Projeto: MakeHuman Community — https://github.com/makehumancommunity/makehuman
- Commit fixado: `a8bc2d54ff0ac92e78ff71431b1023eda42bf482` (arquivo baixado de codeload.github.com)
- Copiados sem alteração, com os mesmos caminhos relativos do repositório (`makehuman/data/...` → `data/...`):
  - `LICENSE.md`, `LICENSE.ASSETS.md`
  - `data/3dobjs/base.obj` (malha base hm08)
  - `data/rigs/default.mhskel`, `data/rigs/default_weights.mhw` (esqueleto e pesos)
  - `data/targets/...` — apenas os alvos de morph efetivamente usados (lista em `tools/character/targets-usados.json`)
- Licença dos dados: CC0 1.0 (seção C de `LICENSE.md`; cabeçalhos dos próprios arquivos).
- Nada do código-fonte do MakeHuman (AGPL) foi copiado nem executado. Os arquivos são lidos como dados
  pelo parser próprio em `tools/character/lib/mh.mjs`.
