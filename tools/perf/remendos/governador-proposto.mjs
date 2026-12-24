// RASCUNHO de correção (não é código do jogo): variante do Governor de src/render/quality.js com as mudanças
// propostas em docs/relatorios/desempenho.md (item 6). Só `frame()` muda; níveis, passos e esperas são os mesmos.
// Usado por: node tests/e2e/perf-governador.cjs --sem-pagina --governador tools/perf/remendos/governador-proposto.mjs --sem-corte
//
// O que muda em relação ao governador atual:
//  1. Decide pela MÉDIA DA JANELA de 0,5 s SEM O PIOR QUADRO, não pela média móvel no instante em que a janela
//     fecha. Um engasgo isolado (coleta de lixo, compilação de shader, troca de tela, volta do segundo plano)
//     nunca baixa a qualidade; dois engasgos na mesma janela, ou lentidão sustentada, baixam como hoje.
//     (Hoje um único quadro de 84 a 900 ms baixa a resolução em 30 de 30 posições, e ela leva 20 a 113 s para voltar.)
//  2. Recebe o tempo REAL do quadro (sem o corte de 0,1 s do laço e sem o timeScale do replay): `--sem-corte`.
//  3. "Baixar não adiantou": se a resolução foi ao piso e o tempo de quadro não mudou (menos de 8 %), os pixels não
//     são o gargalo — tenta UM nível abaixo (malha, efeitos); se também não mudar, é trava de taxa do sistema
//     (Modo Pouca Energia do iOS = 30 por segundo) ou CPU no limite: adota esse tempo como alvo, devolve a
//     resolução e volta a subir até onde o aparelho aguenta NESSE ritmo. Quando a trava sai, o alvo volta a 16,7 ms.
//     (Hoje a 30 quadros por segundo travados ele desce ao nível baixo no piso — 590×273 num iPhone — e fica lá.)
//  4. Quem sobe e não aguenta espera cada vez mais para tentar de novo, até 4 min (hoje o teto é 40 s para a
//     resolução e 60 s para o nível: um aparelho no limite oscila para sempre).
import { Governor as Base, NIVEIS } from '../../../src/render/quality.js';

const ESPERA_MAX = 240;

export class Governor extends Base {
  constructor(o, onLevel, onScale) {
    super(o, onLevel, onScale);
    this.alvoBase = this.alvo;
    this.jSoma = 0; this.jN = 0; this.jPior = 0;
    this.seq = null;          // sequência de quedas em curso: { media, escala, tentouNivel } de antes da primeira
  }

  frame(dt) {
    this.quadros++;
    if (!this.adaptativo || dt <= 0) return;
    if (dt > 1) dt = 1;
    if (this.ignora > 0) {                               // logo após trocar de nível (compilação de shader)
      this.ignora--; this.ignoraT -= dt;
      if (this.ignoraT > 0) return;
      this.ignora = 0;
    }
    const ms = dt * 1000;
    this.ema += (ms - this.ema) * Math.min(0.5, 0.06 * ms / 16.7);       // fica só para exibição (stats().emaMs)
    this.jSoma += ms; this.jN++; if (ms > this.jPior) this.jPior = ms;
    this.relogio += dt;
    if (this.relogio < 0.5) return;
    const media = this.jN > 1 ? (this.jSoma - this.jPior) / (this.jN - 1) : NaN;
    this.relogio = 0; this.jSoma = 0; this.jN = 0; this.jPior = 0;
    if (!(media > 0)) return;                            // a janela foi um quadro só: engasgo, não decide nada
    if (this.alvo > this.alvoBase && media < 0.75 * this.alvo) { this.alvo = this.alvoBase; this.seq = null; this.espera = 6; }   // a trava saiu
    const r = media / this.alvo;
    const lento = r > 1.16, folga = r < 1.04;
    if (lento) {
      this.estavel = 0;
      if (!this.seq) this.seq = { media, escala: this.escala, tentouNivel: false };
      if (this.escala > 0.001) {
        this.escala = r > 2 ? 0 : Math.max(0, this.escala - (r > 1.5 ? 0.34 : 0.17));
        this.onScale(this.escala);
        this.espera = Math.min(this.espera * 1.5, ESPERA_MAX);
      } else if (++this.noPiso >= (r > 2 ? 2 : 4)) {
        const s = this.seq, inutil = s.escala > 0.25 && media > 0.92 * s.media;      // baixou a resolução e o quadro não mudou
        if (!inutil) { this.seq = null; this._troca(-1); return; }
        if (!s.tentouNivel && NIVEIS.indexOf(this.nivel) > 0) {
          this._troca(-1);                                // pixels não são o gargalo: tenta a malha e os efeitos, uma vez
          this.seq = { media: s.media, escala: this.escala, tentouNivel: true };
          return;
        }
        // nada do que o governador controla muda o tempo de quadro: é o ritmo que o sistema dá
        this.alvo = Math.min(media, 400);
        this.escala = s.escala; this.onScale(this.escala);
        this.seq = null; this.noPiso = 0; this.espera = 6;
      }
    } else {
      this.seq = null;
      if (folga) {
        this.noPiso = 0;
        this.estavel += 0.5;
        if (this.estavel >= this.espera) {
          this.estavel = 0;
          if (this.escala < 0.999) { this.escala = Math.min(1, this.escala + 0.17); this.onScale(this.escala); }
          else this._troca(+1);
        }
      } else { this.estavel = Math.max(0, this.estavel - 0.25); this.noPiso = 0; }
    }
  }

  _troca(dir) {
    const antes = this.espera, nivel = this.nivel;
    super._troca(dir);
    if (dir > 0 && this.nivel !== nivel) this.espera = Math.min(antes * 2, ESPERA_MAX);   // teto de 60 s → 4 min
  }
}
