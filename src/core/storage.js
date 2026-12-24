// Armazenamento local à prova de navegador interno: se localStorage não existir ou lançar
// (modo privado, webview restrito), o jogo continua com memória volátil.
const KEY = 'mare-alta:v3';
let mem = null;

function read() {
  if (mem) return mem;
  try { mem = JSON.parse(globalThis.localStorage?.getItem(KEY) || '{}') || {}; } catch { mem = {}; }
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
    for (let i = 0; i < keys.length - 1; i++) { if (typeof node[keys[i]] !== 'object' || node[keys[i]] === null) node[keys[i]] = {}; node = node[keys[i]]; }
    node[keys[keys.length - 1]] = value;
    this.flush();
  },
  flush() { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(mem)); } catch { /* sem persistência: segue o jogo */ } },
  reset() { mem = {}; this.flush(); },
  all() { return read(); },
};
