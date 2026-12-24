// MARÉ ALTA — qualidade adaptativa.
// Três níveis ('baixo', 'medio', 'alto') definem densidade da malha, partículas, custo do shader da água e teto
// de resolução. Dentro do nível, a resolução interna (pixel ratio) sobe e desce conforme o tempo de quadro medido;
// se nem a resolução mínima segura, cai um nível; se sobra folga por muito tempo, sobe.
// Lógica do governador (frame):
//   1. Pico isolado não conta: UM quadro acima de 400 ms (aba voltando do segundo plano, coleta de lixo) é ignorado.
//      Dois seguidos já são desempenho e entram na média, limitados a 400 ms.
//   2. Depois de trocar de nível ignora 0,8 s ou 30 quadros, o que acabar primeiro (compilação de shader).
//   3. Média móvel ponderada pelo tempo: um quadro de 100 ms pesa seis vezes um de 16 ms, então lentidão
//      sustentada aparece em menos de um segundo mesmo a 5 quadros por segundo.
//   4. A cada 0,5 s compara a média com o alvo (16,7 ms):
//      > 2,0× o alvo  → resolução direto para o piso do nível; já no piso, cai de nível na 2ª janela seguida;
//      > 1,5×         → desce dois passos de resolução;   > 1,16× → desce um passo; no piso, cai de nível na 4ª janela;
//      < 1,04× por `espera` segundos → sobe um passo de resolução e, no teto, um nível (a espera dobra a cada subida).
export const NIVEIS = ['baixo', 'medio', 'alto'];

export const QUALIDADE = {
  baixo: { malha: 'baixo', agua: 0, dprMax: 1.25, dprMin: 0.7, particulas: 1500, taxa: 0.45, relevo: false, nuvens: true, vinheta: 0, cenario: 30 },
  medio: { malha: 'medio', agua: 1, dprMax: 1.6, dprMin: 0.85, particulas: 3000, taxa: 0.75, relevo: true, nuvens: true, vinheta: 0, cenario: 42 },
  alto:  { malha: 'alto', agua: 2, dprMax: 2.0, dprMin: 1.0, particulas: 5000, taxa: 1.0, relevo: true, nuvens: true, vinheta: 0.55, cenario: 54 },
};

export class Governor {
  /**
   * @param {{nivel?: string, teto?: string, adaptativo?: boolean, alvoMs?: number}} o
   * @param {(nivel: string) => void} onLevel chamado quando o nível muda
   * @param {(escala: number) => void} onScale chamado quando a escala de resolução muda (0..1 entre dprMin e dprMax)
   */
  constructor(o, onLevel, onScale) {
    this.nivel = NIVEIS.includes(o.nivel) ? o.nivel : 'alto';
    this.teto = NIVEIS.includes(o.teto) ? o.teto : 'alto';
    this.adaptativo = o.adaptativo !== false;
    this.alvo = o.alvoMs ?? 16.7;
    this.onLevel = onLevel; this.onScale = onScale;
    this.escala = 1;             // 1 = dprMax do nível, 0 = dprMin
    this.ema = this.alvo; this.pior = 0;
    this.relogio = 0; this.estavel = 0; this.noPiso = 0; this.ignora = 20; this.ignoraT = 0.8; this.espera = 6; this.picos = 0;
    this.quadros = 0;
  }

  /** @param {number} dt segundos reais desde o quadro anterior */
  frame(dt) {
    this.quadros++;
    if (!this.adaptativo || dt <= 0) return;
    if (dt > 0.4) { if (++this.picos < 2) return; dt = 0.4; } else this.picos = 0;   // pico isolado: não é desempenho
    if (this.ignora > 0) {                               // logo após trocar de nível (compilação de shader)
      this.ignora--; this.ignoraT -= dt;
      if (this.ignoraT > 0) return;
      this.ignora = 0;
    }
    const ms = dt * 1000;
    this.ema += (ms - this.ema) * Math.min(0.5, 0.06 * ms / 16.7);       // ponderada pelo tempo do quadro
    this.relogio += dt;
    if (this.relogio < 0.5) return;
    this.relogio = 0;
    const r = this.ema / this.alvo;
    const lento = r > 1.16, folga = r < 1.04;
    if (lento) {
      this.estavel = 0;
      if (this.escala > 0.001) {
        this.escala = r > 2 ? 0 : Math.max(0, this.escala - (r > 1.5 ? 0.34 : 0.17));
        this.onScale(this.escala);
        this.espera = Math.min(this.espera * 1.5, 40);   // subiu e não aguentou: demora mais para tentar de novo
      } else if (++this.noPiso >= (r > 2 ? 2 : 4)) this._troca(-1);
    } else if (folga) {
      this.noPiso = 0;
      this.estavel += 0.5;
      if (this.estavel >= this.espera) {
        this.estavel = 0;
        if (this.escala < 0.999) { this.escala = Math.min(1, this.escala + 0.17); this.onScale(this.escala); }
        else this._troca(+1);
      }
    } else { this.estavel = Math.max(0, this.estavel - 0.25); this.noPiso = 0; }
  }

  _troca(dir) {
    const i = NIVEIS.indexOf(this.nivel), j = i + dir;
    if (j < 0 || j > NIVEIS.indexOf(this.teto)) return;
    this.nivel = NIVEIS[j];
    this.escala = dir < 0 ? 0.6 : 0.3;
    this.ignora = 30; this.ignoraT = 0.8; this.noPiso = 0; this.estavel = 0;
    if (dir > 0) this.espera = Math.min(this.espera * 2, 60);
    this.onLevel(this.nivel);
    this.onScale(this.escala);
  }

  /** Força um nível (menu de opções). */
  set(nivel, teto) {
    if (teto && NIVEIS.includes(teto)) this.teto = teto;
    if (NIVEIS.includes(nivel) && nivel !== this.nivel) { this.nivel = nivel; this.escala = 1; this.ignora = 30; this.ignoraT = 0.8; this.onLevel(nivel); this.onScale(1); }
  }
}
