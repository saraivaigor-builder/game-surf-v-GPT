// Gravação de uma onda como sequência de Intents. Como a simulação é determinística, guardar os
// comandos basta para rever a onda inteira (replay, câmera lenta, vídeo) sem guardar posições.
// Formato: corridas de [n (uint16), steerX (int8), steerY (int8), action (uint8)] em base64.

const Q = 127;
// `|| 0` elimina o zero negativo: atan2(0, -0) ≠ atan2(0, 0), e isso quebraria a igualdade entre a partida e o replay.
const q = (v) => Math.max(-Q, Math.min(Q, Math.round(v * Q))) || 0;

export class IntentLog {
  constructor() { this.runs = []; this.length = 0; this._lx = 999; this._ly = 999; this._la = -1; }

  /** Registra o Intent de um passo da simulação. */
  push(intent) {
    const x = q(intent.steerX), y = q(intent.steerY), a = intent.action ? 1 : 0;
    const r = this.runs;
    if (x === this._lx && y === this._ly && a === this._la && r[r.length - 4] < 65535) r[r.length - 4]++;
    else { r.push(1, x, y, a); this._lx = x; this._ly = y; this._la = a; }
    this.length++;
  }

  encode() {
    const r = this.runs, n = r.length / 4;
    const bytes = new Uint8Array(n * 5);
    for (let i = 0; i < n; i++) {
      const c = r[i * 4];
      bytes[i * 5] = c & 255; bytes[i * 5 + 1] = c >> 8;
      bytes[i * 5 + 2] = r[i * 4 + 1] & 255; bytes[i * 5 + 3] = r[i * 4 + 2] & 255; bytes[i * 5 + 4] = r[i * 4 + 3];
    }
    let s = '';
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    return btoa(s);
  }
}

/** Leitor sequencial de um log codificado. */
export class IntentPlayer {
  constructor(encoded) {
    const s = atob(encoded || '');
    const n = Math.floor(s.length / 5);
    this.count = new Uint16Array(n); this.x = new Int8Array(n); this.y = new Int8Array(n); this.a = new Uint8Array(n);
    this.length = 0;
    for (let i = 0; i < n; i++) {
      this.count[i] = s.charCodeAt(i * 5) | (s.charCodeAt(i * 5 + 1) << 8);
      this.x[i] = (s.charCodeAt(i * 5 + 2) << 24) >> 24; this.y[i] = (s.charCodeAt(i * 5 + 3) << 24) >> 24; this.a[i] = s.charCodeAt(i * 5 + 4);
      this.length += this.count[i];
    }
    this.rewind();
  }
  rewind() { this._run = 0; this._left = this.count.length ? this.count[0] : 0; this.pos = 0; }
  get done() { return this.pos >= this.length; }
  /** Preenche `out` com o Intent do próximo passo. Depois do fim, devolve neutro. */
  next(out) {
    if (this.done) { out.steerX = 0; out.steerY = 0; out.action = false; return out; }
    while (this._left === 0) { this._run++; this._left = this.count[this._run]; }
    out.steerX = this.x[this._run] / Q; out.steerY = this.y[this._run] / Q; out.action = this.a[this._run] === 1;
    this._left--; this.pos++;
    return out;
  }
}

/** Quantiza um Intent no lugar (o mesmo arredondamento que o log guarda). */
export function quantizeIntent(intent) {
  intent.steerX = q(intent.steerX) / Q; intent.steerY = q(intent.steerY) / Q; intent.action = !!intent.action;
  return intent;
}
