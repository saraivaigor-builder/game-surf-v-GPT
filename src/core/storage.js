// Armazenamento local à prova de navegador interno: se localStorage não existir ou lançar
// (modo privado, webview restrito, disco cheio), o jogo continua com memória volátil.
//
// Duas garantias que os testes de tests/app/profile.test.js cobrem:
//  1. a raiz é sempre um objeto simples. Um save que virou "abc", [], 123 ou null é trocado por {}
//     (senão o jogo passaria a sessão inteira escrevendo propriedades num valor que não se serializa);
//  2. `flush()` nunca lança e DIZ se gravou. Quem chama decide o que mostrar ao jogador.
const KEY = 'mare-alta:v3';
let mem = null;
/** null = ainda não tentou gravar; true/false = resultado da última gravação. */
let saved = null;
/** O que foi encontrado na carga: 'vazio' | 'ok' | 'ilegivel' (JSON quebrado ou raiz fora do formato) | 'indisponivel'. */
let loaded = 'vazio';

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function read() {
  if (mem) return mem;
  let text = null;
  try {
    const ls = globalThis.localStorage;
    if (!ls) loaded = 'indisponivel';
    else { text = ls.getItem(KEY); loaded = text == null ? 'vazio' : 'ok'; }
  } catch { loaded = 'indisponivel'; }
  if (text != null) {
    try { mem = JSON.parse(text); } catch { mem = null; }
    if (!isPlain(mem)) { mem = {}; loaded = 'ilegivel'; }
  } else mem = {};
  return mem;
}

export const storage = {
  get(path, fallback) {
    let node = read();
    for (const k of path.split('.')) { if (node == null || typeof node !== 'object') return fallback; node = node[k]; }
    return node === undefined ? fallback : node;
  },
  set(path, value) {
    const keys = path.split('.');
    let node = read();
    for (let i = 0; i < keys.length - 1; i++) { if (!isPlain(node[keys[i]])) node[keys[i]] = {}; node = node[keys[i]]; }
    node[keys[keys.length - 1]] = value;
    return this.flush();
  },
  /** Grava. Devolve true se o navegador aceitou; false se não há onde gravar ou se a gravação falhou. */
  flush() {
    read();
    try {
      const ls = globalThis.localStorage;
      if (!ls) { saved = false; return false; }
      ls.setItem(KEY, JSON.stringify(mem));
      saved = true;
    } catch { saved = false; /* sem persistência: segue o jogo em memória */ }
    return saved;
  },
  reset() { mem = {}; return this.flush(); },
  all() { return read(); },
  /** Resultado da última gravação (null se ainda não houve nenhuma). */
  get saved() { return saved; },
  /** Como estava o save na carga (ver `loaded` acima). */
  get loaded() { read(); return loaded; },
  /** Testes: esquece o que está em memória e lê de novo do navegador na próxima consulta. */
  reload() { mem = null; saved = null; loaded = 'vazio'; },
};
