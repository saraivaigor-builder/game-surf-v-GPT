// Laço principal: requestAnimationFrame + acumulador de passo fixo.
// Regras (docs/ARQUITETURA.md, seção 8):
//  - nunca decide pausar: só congela quando mandam (freeze) e retoma quando mandam (thaw);
//  - um quadro atrasado (aba voltando, navegador engasgado) não vira salto de simulação;
//  - se o aparelho não acompanha, o jogo desacelera em vez de entrar em espiral.
export class Loop {
  /**
   * @param {object} o
   * @param {number} o.dt passo fixo da simulação (s)
   * @param {(dt:number)=>void} o.step chamado 0..maxSteps vezes por quadro
   * @param {(dtReal:number, alpha:number)=>void} o.frame chamado uma vez por quadro (render, áudio, HUD)
   */
  constructor({ dt, step, frame, maxSteps = 12 }) {
    this.dt = dt; this.step = step; this.frame = frame; this.maxSteps = maxSteps;
    this.acc = 0; this.last = 0; this.running = false; this.frozen = false; this.simulating = false;
    this.timeScale = 1; this.raf = 0;
    this._tick = this._tick.bind(this);
  }
  start() { if (this.running) return; this.running = true; this.last = 0; this.raf = requestAnimationFrame(this._tick); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
  /** App em segundo plano: para tudo em silêncio. */
  freeze() { this.frozen = true; }
  /** Voltou: zera o relógio para não haver salto. */
  thaw() { this.frozen = false; this.last = 0; this.acc = 0; }
  _tick(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this._tick);
    if (this.frozen) { this.last = 0; return; }
    let real = this.last ? (now - this.last) / 1000 : 0;
    this.last = now;
    // Buraco no tempo (aba voltou, sistema engasgou): não simula o que não foi visto. Aparelho só lento
    // (quadros de 0,1 a 1 s) anda em câmera lenta, mas anda: contagens e menus nunca podem travar.
    if (real > 1) real = 0; else if (real > 0.1) real = 0.1;
    if (this.simulating) {
      this.acc += real * this.timeScale;
      let n = 0;
      while (this.acc >= this.dt && n < this.maxSteps) { this.step(this.dt); this.acc -= this.dt; n++; }
      if (n === this.maxSteps) this.acc = 0;        // aparelho lento: câmera lenta em vez de espiral
    }
    this.frame(real, this.acc / this.dt);
  }
}
