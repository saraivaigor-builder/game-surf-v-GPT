// Emissor de eventos mínimo. Um ouvinte que lança erro não derruba os outros nem o toque.
export class Emitter {
  constructor() { this._map = new Map(); }

  /** @returns {() => void} função que remove o ouvinte */
  on(type, cb) {
    if (typeof cb !== 'function') return () => {};
    let list = this._map.get(type);
    if (!list) { list = []; this._map.set(type, list); }
    list.push(cb);
    return () => this.off(type, cb);
  }

  off(type, cb) {
    const list = this._map.get(type);
    if (!list) return;
    const i = list.indexOf(cb);
    if (i >= 0) list.splice(i, 1);
  }

  emit(type, payload) {
    const list = this._map.get(type);
    if (!list || !list.length) return;
    for (const cb of list.slice()) {
      try { cb(payload); } catch (err) { console.error(`[input] ouvinte de '${type}' falhou`, err); }
    }
  }

  clear() { this._map.clear(); }
}
