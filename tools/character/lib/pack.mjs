// Empacotamento binário compacto: [u32 'MASF'][u32 versão][u32 tamanho do JSON][JSON][blob alinhado em 4].
// Posições em int16 normalizado na caixa do corpo, normais em octaedro int16×2, UV em uint16,
// ossos uint8×4, pesos uint8×4 (soma 255), pintura uint8×4, índices uint16.

export class Packer {
  constructor() { this.parts = []; this.size = 0; }
  add(typed) {
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    const off = this.size;
    this.parts.push(bytes);
    this.size += bytes.length;
    const pad = (4 - (this.size % 4)) % 4;
    if (pad) { this.parts.push(new Uint8Array(pad)); this.size += pad; }
    return off;
  }
  finish(json) {
    const enc = new TextEncoder().encode(JSON.stringify(json));
    const jpad = (4 - (enc.length % 4)) % 4;
    const out = new Uint8Array(12 + enc.length + jpad + this.size);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, 0x4653414d, true); // 'MASF'
    dv.setUint32(4, 1, true);
    dv.setUint32(8, enc.length + jpad, true);
    out.set(enc, 12);
    for (let i = 0; i < jpad; i++) out[12 + enc.length + i] = 32;
    let o = 12 + enc.length + jpad;
    for (const p of this.parts) { out.set(p, o); o += p.length; }
    return out;
  }
}

function octEncode(nx, ny, nz, out, o) {
  const s = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1;
  let x = nx / s, y = ny / s;
  if (nz < 0) { const ox = x; x = (1 - Math.abs(y)) * (ox >= 0 ? 1 : -1); y = (1 - Math.abs(ox)) * (y >= 0 ? 1 : -1); }
  out[o] = Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  out[o + 1] = Math.round(Math.max(-1, Math.min(1, y)) * 32767);
}

/**
 * @param {Packer} pk
 * @param {{pos:Float64Array|number[], nrm:number[], uv?:number[], skinIndex?:number[], skinWeight?:number[], paint?:number[], index:number[]}} m
 * @param {{min:number[], max:number[]}} box caixa de quantização (metros)
 */
export function packMesh(pk, m, box) {
  const n = m.pos.length / 3;
  const P = new Int16Array(n * 3), N = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { const t = (m.pos[i * 3 + k] - box.min[k]) / (box.max[k] - box.min[k]); P[i * 3 + k] = Math.round((Math.max(0, Math.min(1, t)) * 2 - 1) * 32767); }
    octEncode(m.nrm[i * 3], m.nrm[i * 3 + 1], m.nrm[i * 3 + 2], N, i * 2);
  }
  const out = { count: n, pos: pk.add(P), nrm: pk.add(N) };
  if (m.uv) { const U = new Uint16Array(n * 2); for (let i = 0; i < n * 2; i++) U[i] = Math.round(Math.max(0, Math.min(1, m.uv[i])) * 65535); out.uv = pk.add(U); }
  if (m.skinIndex) {
    const J = Uint8Array.from(m.skinIndex), Wt = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      // quantiza mantendo soma 255 (o resto vai para a maior influência)
      let s = 0, best = 0;
      for (let k = 0; k < 4; k++) { const q = Math.round(m.skinWeight[i * 4 + k] * 255); Wt[i * 4 + k] = q; s += q; if (m.skinWeight[i * 4 + k] > m.skinWeight[i * 4 + best]) best = k; }
      Wt[i * 4 + best] += 255 - s;
    }
    out.skinIndex = pk.add(J); out.skinWeight = pk.add(Wt);
  }
  if (m.paint) out.paint = pk.add(Uint8Array.from(m.paint, (v) => Math.round(Math.max(0, Math.min(1, v)) * 255)));
  if (n > 65535) throw new Error('malha grande demais para índice de 16 bits');
  out.index = pk.add(Uint16Array.from(m.index)); out.indexCount = m.index.length;
  if (m.triMask) out.triMask = pk.add(Uint8Array.from(m.triMask));
  return out;
}
