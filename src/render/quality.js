// MARÉ ALTA — qualidade adaptativa.
// Três níveis ('baixo', 'medio', 'alto') definem densidade da malha, partículas, custo do shader da água e teto
// de resolução. Dentro do nível, a resolução interna (pixel ratio) sobe e desce conforme o tempo de quadro medido;
// se nem a resolução mínima segura, cai um nível; se sobra folga por tempo bastante, sobe.
//
// O governador recebe, a cada quadro, o tempo REAL desde o quadro anterior (`frame(dt)`, segundos de relógio: sem o
// corte de 0,1 s do laço e sem o `timeScale` do replay). dt ≤ 0 ou > 1 s não é quadro (pausa, congelamento, volta
// do segundo plano): não conta e a janela em curso é descartada.
//
// Lógica (rodada 5 — os quatro defeitos medidos em docs/relatorios/desempenho.md, item 6):
//   1. JANELA. Decide a cada janela de 0,5 s (e pelo menos 3 quadros) pela MÉDIA DA JANELA SEM O PIOR QUADRO. Um
//      engasgo isolado (coleta de lixo, compilação de shader, troca de tela) nunca baixa a qualidade; dois na mesma
//      janela, ou lentidão sustentada, baixam. Depois de trocar de nível ignora 0,8 s ou 30 quadros.
//   2. HISTERESE. Baixa quando a média passa de 1,16× o alvo (rápido: um passo; > 1,5× dois passos; > 2× direto ao
//      piso do nível; no piso, cai de nível na 4ª janela seguida, ou na 2ª acima de 2×). Só sobe com a média abaixo
//      de 1,04× o alvo por `espera` segundos seguidos. Entre os dois limites não faz nada.
//   3. MEMÓRIA. `espera` começa em 6 s. Cada queda dobra a espera da próxima subida; queda até 10 s depois de uma
//      subida ("subiu e não aguentou") quadruplica — até 4 min. Cada subida que aguenta até a seguinte devolve
//      metade. Aparelho no limite para de oscilar (uma tentativa a cada 4 min); engasgo passageiro volta em segundos.
//      Subir de NÍVEL tem memória própria (`esperaNivel`, até 16 min): trocar de nível custa caro (reconstrói malha,
//      cenário e shader) e subir a resolução dentro do nível não prova que o nível de cima cabe. Só um nível de cima
//      que aguenta 1 min devolve metade.
//   4. RITMO. Se a resolução foi ao piso, os níveis de baixo foram tentados e o tempo de quadro não mudou (menos
//      de 8 %), nada do que o governador controla é o gargalo: é taxa travada pelo sistema (Modo Pouca Energia do
//      iOS = 30 por segundo) ou CPU no limite. Adota esse tempo como alvo, DEVOLVE a qualidade de onde partiu e
//      passa a subir e descer em relação a esse ritmo. Quando a trava sai (média < 0,75× o ritmo em duas janelas),
//      o alvo volta a 16,7 ms — e, se o mesmo ritmo reaparecer, é readotado na hora, sem descer de novo.
//   5. TRAVA DE NÍVEL. Trocar de nível reconstrói malha, cenário e shader da água: é um soluço e é visível. Com
//      `trava = true` (a view liga enquanto se surfa) o governador só mexe na resolução; a troca de nível que ele
//      quiser fica DEVIDA e sai no próximo ponto seguro (`livre()`: troca de onda, saída do jogo). Se no piso da
//      resolução o quadro não mudou, ele adota o ritmo em caráter provisório e devolve a resolução (não adianta
//      surfar a onda inteira em resolução mínima); no ponto seguro desce um nível para sondar: se o quadro melhora,
//      fica; se continua igual, é o ritmo do sistema — readota e volta ao nível de onde saiu no ponto seguro seguinte.
export const NIVEIS = ['baixo', 'medio', 'alto'];

export const QUALIDADE = {
  baixo: { malha: 'baixo', agua: 0, dprMax: 1.25, dprMin: 0.7, particulas: 1500, taxa: 0.45, relevo: false, nuvens: true, vinheta: 0, cenario: 30 },
  medio: { malha: 'medio', agua: 1, dprMax: 1.6, dprMin: 0.85, particulas: 3000, taxa: 0.75, relevo: true, nuvens: true, vinheta: 0, cenario: 42 },
  alto:  { malha: 'alto', agua: 2, dprMax: 2.0, dprMin: 1.0, particulas: 5000, taxa: 1.0, relevo: true, nuvens: true, vinheta: 0.55, cenario: 54 },
};

/** Afinação do governador (segundos, razões em relação ao alvo). Exportada para os testes. */
export const GOV = {
  janela: 0.5,          // duração mínima da janela de decisão
  minQuadros: 3,        // quadros mínimos por janela (com quadros muito longos a janela estica até `janelaMax`)
  janelaMax: 3,
  buraco: 1,            // dt acima disto não é quadro: aba em segundo plano, depurador, suspensão
  assenta: 12, assentaT: 0.5,   // depois de um buraco ou de uma pausa: ignora até 12 quadros ou 0,5 s (o que vier antes)
  lento: 1.16, folga: 1.04,
  passo: 0.17,
  esperaMin: 6, esperaMax: 240,
  prova: 10,            // queda até `prova` s depois de uma subida: a subida não aguentou
  esperaNivelMax: 960,  // teto da espera para tentar de novo o nível de cima
  provaNivel: 60,       // nível de cima que aguenta este tempo: a subida valeu
  inutil: 0.92,         // baixou e o quadro ficou acima de 92 % do que era: baixar não adiantou
  solta: 0.75,          // média abaixo de 75 % do ritmo adotado: a trava de taxa saiu
  ritmoMax: 400,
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
    this.alvoBase = o.alvoMs ?? 16.7;
    this.onLevel = onLevel; this.onScale = onScale;
    this.escala = 1;             // 1 = dprMax do nível, 0 = dprMin
    this.quadros = 0;
    /** Nível travado: as trocas de nível ficam devidas até `livre()`. Quem liga e desliga é a view. */
    this.trava = false;
    this.reset();
  }

  /** Volta ao estado de fábrica sem mexer em nível nem em resolução (testes e bancadas). */
  reset() {
    /** Alvo em vigor (ms): `alvoBase`, ou o ritmo adotado quando a taxa está travada. */
    this.alvo = this.alvoBase;
    this.ritmoVisto = 0;         // último ritmo adotado e depois solto (ms); 0 = nenhum
    this.ema = this.alvo;        // média móvel, só para exibição (stats().emaMs)
    this.relogio = 0; this.nJanela = 0; this.pior = 0;       // janela em curso: duração (s), quadros, pior quadro (ms)
    this.estavel = 0; this.noPiso = 0; this.soltas = 0;
    this.ignora = 20; this.ignoraT = 0.8;
    this.espera = GOV.esperaMin;
    this.desdeSubida = Infinity; // segundos medidos desde a última subida
    this.caiu = false;           // houve queda desde a última subida?
    this.esperaNivel = GOV.esperaMin;
    this.desdeNivel = Infinity;  // segundos medidos desde a última subida de nível
    this.pendente = false;       // subida de nível ainda não confirmada (nem aguentou `provaNivel`, nem caiu)
    this.talvez = false;         // janela de transição quando um ritmo já visto pode estar voltando
    this.seq = null;             // descida em curso: { media, nivel, escala } de onde ela partiu
    this.picos = 0;              // buracos descartados (dt > 1 s) desde o começo
    this.devido = 0;             // troca de nível devida (−1, +1), à espera de um ponto seguro (ver `trava`)
    this.provisorio = false;     // ritmo adotado sem ter podido sondar o nível de baixo
    this.sonda = null;           // desceu de nível num ponto seguro para sondar: { nivel, escala } de onde saiu
    this.volta = null;           // a sonda não adiantou: nível e escala a devolver no próximo ponto seguro
  }

  /** @param {number} dt segundos REAIS desde o quadro anterior (0 = pausado ou sem medida) */
  frame(dt) {
    this.quadros++;
    if (!this.adaptativo) return;
    if (!(dt > 0) || dt > GOV.buraco) {                  // não é quadro: joga fora a janela e deixa a volta assentar
      if (dt > GOV.buraco) this.picos++;
      this.relogio = 0; this.pior = 0; this.nJanela = 0;
      if (this.ignora < GOV.assenta) this.ignora = GOV.assenta;
      if (this.ignoraT < GOV.assentaT) this.ignoraT = GOV.assentaT;
      return;
    }
    if (this.ignora > 0) {                               // logo após trocar de nível (compilação de shader) ou de um buraco
      this.ignora--; this.ignoraT -= dt;
      if (this.ignoraT > 0) return;
      this.ignora = 0;
    }
    const ms = dt * 1000;
    this.ema += (ms - this.ema) * Math.min(0.5, 0.06 * ms / 16.7);
    if (this.relogio === 0) { this.nJanela = 0; this.pior = 0; }         // relógio zerado = janela nova
    this.relogio += dt; this.nJanela++;
    if (ms > this.pior) this.pior = ms;
    if (this.relogio < GOV.janela || (this.nJanela < GOV.minQuadros && this.relogio < GOV.janelaMax)) return;
    const dur = this.relogio, n = this.nJanela;
    const media = n > 1 ? (dur * 1000 - this.pior) / (n - 1) : dur * 1000;
    this.relogio = 0; this.nJanela = 0; this.pior = 0;
    this._decide(media, dur);
  }

  /** Uma janela fechou: `media` ms por quadro (sem o pior), `dur` segundos. */
  _decide(media, dur) {
    this.desdeSubida += dur; this.desdeNivel += dur;
    if (this.pendente && this.desdeNivel >= GOV.provaNivel) { this.pendente = false; this.esperaNivel = Math.max(GOV.esperaMin, this.esperaNivel / 2); }
    if (this.alvo > this.alvoBase) {                     // ritmo adotado: a trava de taxa saiu?
      if (media < GOV.solta * this.alvo) {
        if (++this.soltas >= 2) {
          this.ritmoVisto = this.alvo; this.alvo = this.alvoBase; this.soltas = 0; this.seq = null; this.noPiso = 0;
          if (this.provisorio) { this.provisorio = false; this.devido = 0; }      // a lentidão passou sozinha: nada a sondar
        }
      } else this.soltas = 0;
    }
    const r = media / this.alvo;
    if (r > GOV.lento) { this._lento(media, r); return; }
    this.seq = null; this.noPiso = 0; this.talvez = false;
    if (this.sonda) { this.sonda = null; this.ritmoVisto = 0; }      // depois da sonda o quadro coube: o nível de baixo fica (não era ritmo do sistema)
    if (r < GOV.folga) {
      this.estavel += dur;
      const precisa = this.escala < 0.999 ? this.espera : Math.max(this.espera, this.esperaNivel);
      if (this.estavel >= precisa) { this.estavel = 0; this._sobe(); }
    } else this.estavel = Math.max(0, this.estavel - 0.5 * dur);
  }

  _lento(media, r) {
    this.estavel = 0;
    if (this.ritmoVisto > 0) {
      // o ritmo que já se mostrou imune à qualidade voltou: readota sem descer tudo de novo
      const rv = this.ritmoVisto, s = this.seq;
      if (Math.abs(media - rv) <= (1 - GOV.inutil) * rv) {
        this.alvo = rv; this.ritmoVisto = 0; this.seq = null; this.talvez = false; this.noPiso = 0;
        if (this.sonda) {
          // a sonda (um nível abaixo) deu o mesmo quadro: é o ritmo do sistema. Volta de onde saiu no próximo ponto seguro
          this.volta = this.sonda; this.sonda = null; this.devido = +1;
          this.esperaNivel = GOV.esperaMin; this.espera = GOV.esperaMin; this.caiu = false; this.desdeSubida = Infinity;
          if (!this.trava) this.livre();
        } else if (s) this._vai(this.trava ? this.nivel : s.nivel, s.escala);
        return;
      }
      // janela de transição (metade rápida, metade no ritmo antigo): espera a próxima antes de começar a descer
      if (!s && media < rv && !this.talvez) { this.talvez = true; return; }
    }
    this.talvez = false;
    if (this.sonda) { this.sonda = null; this.ritmoVisto = 0; }      // a sonda mudou o quadro: descida normal a partir daqui
    if (!this.seq) this.seq = { media, nivel: this.nivel, escala: this.escala };
    if (this.escala > 0.001) {
      this._caiu();
      this.escala = r > 2 ? 0 : Math.max(0, this.escala - (r > 1.5 ? 2 * GOV.passo : GOV.passo));
      this.onScale(this.escala);
      return;
    }
    if (++this.noPiso < (r > 2 ? 2 : 4)) return;
    this.noPiso = 0;
    const s = this.seq;
    // só dá para dizer que "baixar não adiantou" se algo foi de fato baixado nesta descida
    const inutil = (s.escala > 0.25 || s.nivel !== this.nivel) && media > GOV.inutil * s.media;
    if (NIVEIS.indexOf(this.nivel) > 0 && this.trava) {
      // nível travado (surfando): a queda fica devida. Se baixar a resolução não mudou o quadro, não há por que surfar
      // a onda no piso: adota o ritmo em caráter provisório e devolve a resolução; o nível de baixo é sondado depois
      this.devido = -1; this.volta = null; this.seq = null;
      if (inutil) {
        this.provisorio = true;
        this.alvo = Math.min(media, GOV.ritmoMax); this.ritmoVisto = 0; this.soltas = 0;
        this.espera = GOV.esperaMin; this.caiu = false; this.desdeSubida = Infinity;
        this._vai(this.nivel, s.escala);
      }
      return;
    }
    if (NIVEIS.indexOf(this.nivel) > 0) {
      this._caiu();
      // o nível de cima não aguentou: a próxima tentativa demora mais (muito mais se ele tinha acabado de subir)
      this.esperaNivel = Math.min(this.esperaNivel * (this.pendente ? 4 : 2), GOV.esperaNivelMax);
      this.pendente = false;
      this._troca(-1);
      this.seq = inutil ? s : null;      // pixels não eram o gargalo: a descida continua (malha e efeitos) com a mesma referência
      return;
    }
    if (!inutil) { this.seq = null; return; }            // já no mínimo e ainda lento: não há mais o que baixar
    // piso do nível mais baixo e o quadro dura o mesmo de quando a descida começou: é o ritmo que o sistema dá
    this.alvo = Math.min(media, GOV.ritmoMax); this.ritmoVisto = 0; this.soltas = 0;
    this.seq = null; this.espera = GOV.esperaMin; this.caiu = false; this.desdeSubida = Infinity;
    this.esperaNivel = GOV.esperaMin; this.pendente = false;       // as trocas de nível desta descida eram sondagem, não falha
    this._vai(s.nivel, s.escala);
  }

  /** Registra uma queda (uma vez por descida): a próxima subida espera mais. */
  _caiu() {
    const s = this.seq;
    if (s.contada) return;
    s.contada = true;
    this.espera = Math.min(this.espera * (this.desdeSubida < GOV.prova ? 4 : 2), GOV.esperaMax);
    this.caiu = true; this.desdeSubida = Infinity;
  }

  _sobe() {
    if (!this.caiu) this.espera = Math.max(GOV.esperaMin, this.espera / 2);      // a subida anterior aguentou
    let mudou = true;
    if (this.escala < 0.999) {
      this.escala = Math.min(1, this.escala + GOV.passo); this.onScale(this.escala);
      if (this.devido < 0 && !this.provisorio) this.devido = 0;                  // a resolução voltou a subir: a queda devida caducou
    } else if (this.trava) {
      // nível travado: a subida fica devida (a sonda de um ritmo provisório tem preferência)
      mudou = false;
      if (!this.provisorio && this.devido === 0 && NIVEIS.indexOf(this.nivel) < NIVEIS.indexOf(this.teto)) this.devido = +1;
    } else if ((mudou = this._troca(+1))) { this.pendente = true; this.desdeNivel = 0; }
    if (mudou) { this.caiu = false; this.desdeSubida = 0; }
  }

  /**
   * Ponto seguro (corte de cena: troca de onda, saída do jogo): aplica a troca de nível devida, se ainda fizer
   * sentido. Vale com ou sem `trava`. @returns {boolean} trocou de nível?
   */
  livre() {
    const d = this.devido, volta = this.volta;
    this.devido = 0; this.volta = null;
    if (!d || !this.adaptativo) return false;
    if (d > 0) {
      if (volta) {                                       // a sonda não adiantou: devolve o nível e a resolução de antes
        if (NIVEIS.indexOf(volta.nivel) > NIVEIS.indexOf(this.teto) || volta.nivel === this.nivel) return false;
        this.seq = null; this.pendente = false;
        this._vai(volta.nivel, volta.escala);
        return true;
      }
      if (this.escala < 0.999 || this.seq) return false; // deixou de sobrar folga desde o pedido
      if (!this._troca(+1)) return false;
      this.pendente = true; this.desdeNivel = 0; this.caiu = false; this.desdeSubida = 0;
      return true;
    }
    const de = { nivel: this.nivel, escala: this.escala }, prov = this.provisorio;
    this.provisorio = false;
    if (prov) { this.ritmoVisto = this.alvo; this.alvo = this.alvoBase; this.soltas = 0; }
    this.esperaNivel = Math.min(this.esperaNivel * (this.pendente ? 4 : 2), GOV.esperaNivelMax);
    this.espera = Math.min(this.espera * 2, GOV.esperaMax);
    this.pendente = false; this.caiu = true; this.desdeSubida = Infinity; this.seq = null;
    if (!this._troca(-1)) return false;
    if (prov) this.sonda = de;
    return true;
  }

  /** @returns {boolean} trocou? */
  _troca(dir) {
    const i = NIVEIS.indexOf(this.nivel), j = i + dir;
    if (j < 0 || j > NIVEIS.indexOf(this.teto)) return false;
    this._vai(NIVEIS[j], dir < 0 ? 0.6 : 0.3);
    return true;
  }

  _vai(nivel, escala) {
    const troca = nivel !== this.nivel;
    this.nivel = nivel; this.escala = escala;
    this.noPiso = 0; this.estavel = 0;
    if (troca) { this.ignora = 30; this.ignoraT = 0.8; this.relogio = 0; this.onLevel(nivel); }
    this.onScale(escala);
  }

  /** Força um nível (menu de opções). O ritmo adotado fica: ele é da taxa do sistema, não do nível. */
  set(nivel, teto) {
    if (teto && NIVEIS.includes(teto)) this.teto = teto;
    if (NIVEIS.includes(nivel) && nivel !== this.nivel) {
      this.seq = null; this.caiu = false; this.desdeSubida = Infinity; this.pendente = false; this.talvez = false;
      this.devido = 0; this.provisorio = false; this.sonda = null; this.volta = null;
      this._vai(nivel, 1);
    }
  }
}
