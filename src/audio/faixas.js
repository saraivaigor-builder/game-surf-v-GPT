// As cinco faixas do MARÉ ALTA. Composições originais escritas na mini-linguagem do compositor.
// Cada faixa define mixagem (canais), efeitos e a função `compor`, que devolve a partitura em eventos.
//
// Canal: vol (ganho), pan, rev (mandada de reverberação), eco (mandada de eco), onda (multiplicador quando
// a cena é 'onda': dá espaço ao mar), mono (nota nova corta a anterior), trem (passa pelo trêmulo).
import { Compositor } from './compositor.js';

// =============================================================== 1. ARREBENTAÇÃO — surf rock
function arrebentacao() {
  const c = new Compositor({ bpm: 164, seed: 11, humano: 3 });
  const A = ['Em', 'G', 'A', ['C', 'B7'], 'Em', 'G', 'A', 'B7'];
  const B = ['C', 'C', 'G', 'G', 'Am', 'Am', 'B7', 'B7'];
  const C = ['Am', 'Am', 'Dm', 'Dm', 'Am', 'Am', 'B7', 'B7'];
  const K1 = 'X.......x.x.....', S1 = '....X.......X...', S2 = '....X.x.....X...', H8 = 'X.x.X.x.X.x.X.x.';

  const MEL_A = [
    'E3:2 G3:2 B3:2 E4:4 D4:2 B3:2 G3:2',
    'B3:2 D4:2 G4:4 F#4:2 D4:2 B3:4',
    'C#4:2 E4:2 A4:4 G4:2 E4:2 C#4:2 E4:2',
    'E4:2 G4:2 E4:2 C4:2 D#4:2 F#4:2 B3:4',
    'E3:2 G3:2 B3:2 E4:4 F#4:2 G4:4',
    'B4:6* A4:2 G4:4 D4:4',
    'E4:6* C#4:2 A3:4 C#4:2 E4:2',
    'D#4:4 F#4:4 B4:8*',
  ];
  const MEL_A2 = MEL_A.slice(0, 7).concat(['B3:2 D#4:2 F#4:2 B4:2 A4:2 F#4:2 D#4:2 B3:2']);
  const MEL_B = [
    'G4:12* E4:4', 'C5:8* G4:4 E4:4', 'D5:12* B4:4', 'G4:8* A4:4 B4:4',
    'C5:12* A4:4', 'E5:8* D5:4 C5:4', 'B4:8* A4:4 F#4:4', 'D#4:4 F#4:4 A4:4 B4:4',
  ];
  const MEL_C = [
    'A2:2 A2:2 C3:2 A2:2 E3:4 D3:2 C3:2',
    'A2:2 A2:2 C3:2 A2:2 G3:2 E3:2 D3:2 C3:2',
    'D3:2 D3:2 F3:2 D3:2 A3:4 G3:2 F3:2',
    'D3:2 D3:2 F3:2 D3:2 C4:2 A3:2 G3:2 F3:2',
    'A2:2 A2:2 C3:2 A2:2 E3:4 D3:2 C3:2',
    'A2:2 C3:2 E3:2 A3:2 C4:2 A3:2 E3:2 C3:2',
    'B2:2 B2:2 D#3:2 B2:2 F#3:4 A3:4',
    'B2:2 D#3:2 F#3:2 A3:2 B3:8*',
  ];

  const viradaA = (cc) => c.bat(cc, 'caixa', '....X.......xxxx', { cres: [0.75, 1] });
  const viradaB = (cc) => {
    c.bat(cc, 'caixa', '....X...........');
    c.bat(cc, 'tomAgudo', '........xx......'); c.bat(cc, 'tomMedio', '..........xx....'); c.bat(cc, 'tomGrave', '............xxXX');
  };
  const batida = (c0, n, o = {}) => {
    for (let i = 0; i < n; i++) {
      c.bat(c0 + i, 'bumbo', o.k || K1);
      if (i === n - 1 && o.virada) (o.virada === 'B' ? viradaB : viradaA)(c0 + i);
      else c.bat(c0 + i, 'caixa', o.s || S1);
      c.bat(c0 + i, o.cond ? 'conducao' : 'chimbal', H8, { ch: 'pratos', vel: o.cond ? 0.9 : 1 });
    }
    c.bat(c0, 'prato', 'X', { ch: 'pratos' });
  };

  const secA = (nome, o = {}) => {
    const c0 = c.secao(nome, 8); c.harmSeq(c0, A);
    batida(c0, 8, { virada: o.virada || 'A', s: o.s2 ? S2 : S1 });
    c.graus(c0, 'baixo', 'baixo', 'R:2 R:2 F:2 R:2 O:2 R:2 F:2 R:2', { base: 28, rep: 8 });
    c.graus(c0, 'ritmo', 'gtrMute', 'R:2 R:2 R:2 R:2 R:2 R:2 R:2 R:2', { base: 40, rep: 8, vel: 0.9, leg: 0.8 });
    c.toca(c0, 'ritmo', 'gtrSurf', '....x.......x...', { centro: 62, n: 3, dur: 1.4, rasg: 7, rep: 8, vel: 0.62 });
    c.linha(c0, 'solo', 'gtrSurf', o.mel || MEL_A);
    if (o.oitava) c.linha(c0 + 4, 'dobra', 'gtrSurf', (o.mel || MEL_A).slice(4), { oct: 1, vel: 0.55 });
  };
  const secB = (nome) => {
    const c0 = c.secao(nome, 8); c.harmSeq(c0, B);
    batida(c0, 8, { virada: 'B', s: S2, cond: true });
    c.graus(c0, 'baixo', 'baixo', 'R:2 R:2 F:2 R:2 O:2 R:2 F:2 O:2', { base: 28, rep: 8 });
    c.toca(c0, 'ritmo', 'gtrSurf', 'X.x.X.x.X.x.X.x.', { centro: 60, n: 3, dur: 1.1, rasg: 6, alterna: true, rep: 8, vel: 0.5 });
    c.toca(c0, 'orgao', 'orgaoCombo', 'x...............', { centro: 67, n: 3, dur: 15, rep: 8, vel: 0.8 });
    c.linha(c0, 'solo', 'gtrSurf', MEL_B);
  };

  // introdução: corrida em trêmulo descendo a corda, rufo, e a banda entra no riff
  let c0 = c.secao('intro', 4); c.harmSeq(c0, ['Em', 'Em', 'Em', 'Em']);
  c.linha(c0, 'solo', 'gtrSurf', ['E4:4* D4:4* C4:4* B3:4*', 'A3:4* G3:4* F#3:4* E3:4*',
    'E3:2 E3:2 G3:2 E3:2 A3:2 E3:2 B3:2 A3:2', 'E3:2 E3:2 G3:2 E3:2 B3:2 D4:2 B3:4']);
  c.bat(c0 + 1, 'caixa', 'xxxxxxxxxxxxxxxx', { cres: [0.22, 1] });
  batida(c0 + 2, 2, { virada: 'A' });
  c.graus(c0 + 2, 'baixo', 'baixo', 'R:2 R:2 F:2 R:2 O:2 R:2 F:2 R:2', { base: 28, rep: 2 });
  c.graus(c0 + 2, 'ritmo', 'gtrMute', 'R:2 R:2 R:2 R:2 R:2 R:2 R:2 R:2', { base: 40, rep: 2, vel: 0.9, leg: 0.8 });

  secA('A1');
  secA('A2', { mel: MEL_A2, s2: true, virada: 'B' });
  secB('B1');
  secA('A3', { oitava: true });

  // ponte: tambores de selva, riff grave, órgão respondendo
  c0 = c.secao('ponte', 8); c.harmSeq(c0, C);
  for (let i = 0; i < 8; i++) {
    c.bat(c0 + i, 'bumbo', 'X...x...X...x...');
    c.bat(c0 + i, 'tomGrave', 'X.xxX.x.X.xxX.x.', { vel: 0.8 });
    if (i < 7) c.bat(c0 + i, 'caixa', S1); else viradaA(c0 + i);
  }
  c.bat(c0, 'prato', 'X', { ch: 'pratos' });
  c.graus(c0, 'baixo', 'baixo', 'R:4 R:2 R:2 F:4 R:2 R:2', { base: 28, rep: 8 });
  c.toca(c0, 'orgao', 'orgaoCombo', '......x.......x.', { centro: 64, n: 3, dur: 1.6, rep: 8, vel: 0.85 });
  c.linha(c0, 'solo', 'gtrSurf', MEL_C);

  // quebra: só tambores e baixo; a guitarra mergulha e volta subindo em trêmulo
  c0 = c.secao('quebra', 4); c.harmSeq(c0, ['Em', 'Em', 'Em', 'Em']);
  for (let i = 0; i < 4; i++) {
    c.bat(c0 + i, 'bumbo', 'X...X...X...X...');
    c.bat(c0 + i, 'tomGrave', 'X.xxX.xxX.xxX.xx', { vel: 0.8 });
    if (i < 3) c.bat(c0 + i, 'tomMedio', '....X.......X...'); else c.bat(c0 + i, 'caixa', 'xxxxxxxxxxxxxxxx', { cres: [0.3, 1] });
  }
  c.bat(c0, 'prato', 'X', { ch: 'pratos' });
  c.graus(c0, 'baixo', 'baixo', 'R:2 R:2 R:2 R:2 R:2 R:2 R:2 R:2', { base: 28, rep: 4 });
  c.nota(c0 + 1, 0, 'solo', 'gtrMergulho', 64, 16, 0.85);
  c.linha(c0 + 2, 'solo', 'gtrSurf', ['E3:4* G3:4* A3:4* B3:4*', 'D4:4* E4:4* G4:4* B4:4*']);

  secB('B2');
  secA('A4', { mel: MEL_A2, oitava: true, s2: true });

  // final: convenção descendo a cadência e devolvendo para o A
  c0 = c.secao('final', 4); c.harmSeq(c0, ['Em', 'D', 'C', 'B7']);
  batida(c0, 4, { virada: 'B' });
  for (let i = 1; i < 4; i++) c.bat(c0 + i, 'prato', 'X', { ch: 'pratos', vel: 0.8 });
  c.graus(c0, 'baixo', 'baixo', 'R:2 R:2 F:2 R:2 O:2 R:2 F:2 R:2', { base: 28, rep: 4 });
  c.toca(c0, 'ritmo', 'gtrSurf', 'X.....X.....X...', { centro: 60, n: 3, dur: 3, rasg: 9, rep: 4, vel: 0.7 });
  c.linha(c0, 'solo', 'gtrSurf', ['E4:4* _:4 E4:2 G4:2 B4:4', 'D4:4* _:4 D4:2 F#4:2 A4:4', 'C4:4* _:4 C4:2 E4:2 G4:4', 'B3:2 D#4:2 F#4:2 A4:2 B4:8*']);

  return c.fim(4);
}

// =============================================================== 2. MARÉ MANSA — reggae brasileiro
function mareMansa() {
  const c = new Compositor({ bpm: 146, seed: 22, humano: 5 });
  const A = ['Gmaj7', 'Gmaj7', 'Em7', 'Em7', 'Cmaj7', 'Cmaj7', 'D7', 'D7'];
  const B = ['Am7', 'Am7', 'D7', 'D7', 'Bm7', 'Em7', 'Am7', 'D7'];
  const DUB = ['Em7', 'Em7', 'Am7', 'Am7', 'Em7', 'Em7', 'Am7', 'Am7'];
  const HAT = 'x.Xox.X.x.Xox.X.';

  const BX_A = [
    'G2:4 _:2 G2:2 B2:2 D3:2 _:4', 'E3:3 D3:3 B2:2 _:2 A2:2 B2:2 _:2',
    'E2:4 _:2 E2:2 G2:2 B2:2 _:4', 'D3:3 B2:3 G2:2 _:2 F#2:2 G2:2 _:2',
    'C2:4 _:2 C2:2 E2:2 G2:2 _:4', 'A2:3 G2:3 E2:2 _:2 D2:2 E2:2 _:2',
    'D2:4 _:2 D2:2 F#2:2 A2:2 _:4', 'C3:3 A2:3 F#2:2 _:2 D2:2 E2:2 F#2:2',
  ];
  const BX_B = [
    'A2:6 A2:2 C3:4 E3:4', 'G3:4 E3:2 C3:2 A2:4 _:4',
    'D2:6 D2:2 F#2:4 A2:4', 'C3:4 A2:2 F#2:2 D2:4 _:4',
    'B2:6 B2:2 D3:4 F#3:4', 'E2:6 E2:2 G2:4 B2:4',
    'A2:6 A2:2 C3:4 E3:4', 'D2:4 _:2 D2:2 E2:2 F#2:2 A2:2 F#2:2',
  ];
  const BX_DUB = [
    'E2:6 _:2 E2:2 _:2 G2:2 A2:2', 'B2:4 _:4 A2:2 G2:2 E2:4',
    'A2:6 _:2 A2:2 _:2 C3:2 D3:2', 'E3:4 _:4 D3:2 C3:2 A2:4',
    'E2:6 _:2 E2:2 _:2 G2:2 A2:2', 'B2:4 _:4 A2:2 G2:2 E2:4',
    'A2:6 _:2 A2:2 _:2 C3:2 D3:2', 'E3:4 D3:4 C3:4 B2:4',
  ];
  const MEL_A = [
    '_:4 B4:2 D5:2 E5:4 D5:4', 'B4:6 A4:2 G4:8',
    '_:4 G4:2 B4:2 D5:4 B4:4', 'A4:6 G4:2 E4:8',
    '_:4 E4:2 G4:2 C5:4 E5:4', 'D5:6 C5:2 A4:8',
    '_:4 F#4:2 A4:2 D5:4 C5:4', 'B4:4 A4:2 F#4:2 D4:8',
  ];
  const MEL_A2 = [
    '_:4 B4:2 D5:2 E5:4 G5:4', 'E5:6 D5:2 B4:8',
    '_:4 G4:2 B4:2 D5:4 E5:4', 'D5:6 B4:2 G4:8',
    '_:4 E4:2 G4:2 C5:4 E5:4', 'G5:6 E5:2 C5:8',
    '_:4 F#4:2 A4:2 D5:4 F#5:4', 'E5:4 D5:2 C5:2 A4:8',
  ];
  const MEL_B = [
    'C5:6 B4:2 A4:4 G4:4', 'E4:8 _:4 G4:2 A4:2',
    'F#4:6 A4:2 C5:4 D5:4', 'A4:8 _:8',
    'D5:6 B4:2 F#4:4 A4:4', 'G4:6 B4:2 E5:4 D5:4',
    'C5:6 A4:2 E4:4 G4:4', 'F#4:4 A4:4 D5:8',
  ];

  const levada = (c0, n, tipo, virada = true) => {
    for (let i = 0; i < n; i++) {
      const last = virada && i === n - 1;
      c.bat(c0 + i, 'bumbo', tipo === 'steppers' ? 'x...x...X...x...' : tipo === 'rockers' ? 'x.......X.......' : '........X.......');
      if (last) { c.bat(c0 + i, 'aro', '........x.......'); c.bat(c0 + i, 'tomAgudo', '..........x.....'); c.bat(c0 + i, 'caixa', '............x.xX'); }
      else c.bat(c0 + i, tipo === 'rockers' ? 'caixa' : 'aro', '........x.......');
      c.bat(c0 + i, 'chimbal', HAT, { ch: 'pratos' });
    }
  };
  const base = (c0, n, o = {}) => {
    c.toca(c0, 'skank', 'gtrLimpa', '....x.......x...', { centro: 67, n: 3, dur: 1.3, rasg: -9, rep: n, vel: 0.85 });
    c.toca(c0, 'bolha', 'orgao', '..x...x...x...x.', { centro: 60, n: 3, dur: 1.0, rep: n, vel: 0.75 });
    if (o.ganza) c.bat(c0, 'ganza', 'o.xoo.xoo.xoo.xo', { ch: 'perc', rep: n });
  };

  // introdução: violão dedilhado e skank, sem bateria; rufo de entrada
  let c0 = c.secao('intro', 4); c.harmSeq(c0, ['Gmaj7', 'Em7', 'Cmaj7', 'D7']);
  c.arp(c0, 'violao', 'violao', '0 2 3 2 1 2 3 2', { centro: 57, n: 4, passo: 2, rep: 4, vel: 0.9 });
  c.toca(c0, 'skank', 'gtrLimpa', '....x.......x...', { centro: 67, n: 3, dur: 1.3, rasg: -9, rep: 4, vel: 0.7 });
  c.bat(c0 + 2, 'chimbal', HAT, { ch: 'pratos', rep: 2, vel: 0.8 });
  c.bat(c0 + 3, 'tomAgudo', '....x.x.........'); c.bat(c0 + 3, 'caixa', '........x.xxx.xX', { cres: [0.6, 1] });

  const secA = (nome, o = {}) => {
    const cc = c.secao(nome, 8); c.harmSeq(cc, A);
    levada(cc, 8, o.tipo || 'onedrop'); base(cc, 8, { ganza: o.ganza });
    c.linha(cc, 'baixo', 'baixoSub', BX_A);
    if (o.mel) c.linha(cc, 'solo', 'escaleta', o.mel, { leg: 0.9 });
    if (o.violao) c.arp(cc, 'violao', 'violao', '0 2 3 2 1 2 3 2', { centro: 57, n: 4, passo: 2, rep: 8, vel: 0.6 });
  };
  const secB = (nome) => {
    const cc = c.secao(nome, 8); c.harmSeq(cc, B);
    levada(cc, 8, 'rockers'); base(cc, 8, { ganza: true });
    c.linha(cc, 'baixo', 'baixoSub', BX_B);
    c.linha(cc, 'solo', 'escaleta', MEL_B, { leg: 0.9 });
  };

  secA('A1');
  secA('A2', { mel: MEL_A, ganza: true });
  secB('B1');
  secA('A3', { mel: MEL_A2, ganza: true, violao: true });

  // dub: só bateria e baixo; skank e aro soltos no eco
  c0 = c.secao('dub', 8); c.harmSeq(c0, DUB);
  levada(c0, 8, 'onedrop');
  c.linha(c0, 'baixo', 'baixoSub', BX_DUB);
  for (let i = 0; i < 8; i += 2) {
    c.toca(c0 + i, 'dub', 'gtrLimpa', '....X...........', { centro: 67, n: 3, dur: 1.3, rasg: -9 });
    c.bat(c0 + i + 1, 'aro', '............x...', { ch: 'dub', vel: 0.9 });
    c.toca(c0 + i + 1, 'dub', 'orgao', '..x.............', { centro: 64, n: 3, dur: 1.2, vel: 0.7 });
  }
  c.bat(c0, 'ganza', 'o.xoo.xoo.xoo.xo', { ch: 'perc', rep: 8, vel: 0.8 });

  secB('B2');
  secA('A4', { mel: MEL_A, tipo: 'steppers', ganza: true, violao: true });

  // final: a melodia resolve e a cadência devolve para o A
  c0 = c.secao('final', 4); c.harmSeq(c0, ['Gmaj7', 'Cmaj7', 'Gmaj7', 'D7']);
  levada(c0, 4, 'steppers'); base(c0, 4, { ganza: true });
  c.linha(c0, 'baixo', 'baixoSub', ['G2:4 _:2 G2:2 B2:2 D3:2 _:4', 'C3:4 _:2 C3:2 E3:2 G3:2 _:4', 'G2:4 _:2 G2:2 B2:2 D3:2 _:4', 'D2:4 _:2 D2:2 E2:2 F#2:2 A2:2 F#2:2']);
  c.linha(c0, 'solo', 'escaleta', ['B4:4 D5:4 G5:8', 'E5:4 C5:4 G4:8', 'B4:4 D5:4 G5:8', 'F#5:4 D5:4 A4:8'], { leg: 0.9 });

  return c.fim(4);
}

// =============================================================== 3. SOL NA VARANDA — indie ensolarado
function solNaVaranda() {
  const c = new Compositor({ bpm: 118, seed: 33, humano: 4 });
  const V = ['D', 'F#m', 'G', 'A', 'D', 'F#m', 'G', 'A'];
  const PRE = ['Bm', 'G', 'Em', 'A'];
  const R = ['G', 'A', 'D', 'Bm', 'G', 'A', 'D', 'D'];
  const P = ['Bm', 'Bm', 'G', 'G', 'D', 'D', 'A', 'A'];
  const ARP = '0 2 3 1 2 3 1 2';

  const SINO_V = [
    'F#5:2 A5:2 _:4 F#5:2 A5:2 D6:4', 'C#6:2 A5:2 _:4 F#5:4 _:4',
    'B5:2 G5:2 _:4 B5:2 D6:2 B5:4', 'A5:2 E5:2 _:4 C#6:4 _:4',
    'F#5:2 A5:2 _:4 D6:2 A5:2 F#5:4', 'C#6:2 A5:2 _:4 F#5:2 A5:2 C#6:4',
    'D6:2 B5:2 _:4 G5:2 B5:2 D6:4', 'C#6:4 A5:4 E5:8',
  ];
  const ASSOBIO_R = [
    'B5:4 D6:4 B5:2 A5:2 G5:4', 'A5:4 C#6:4 A5:2 G5:2 E5:4',
    'F#5:4 A5:4 D6:6 A5:2', 'B5:6 A5:2 F#5:8',
    'B5:4 D6:4 B5:2 A5:2 G5:4', 'A5:4 C#6:4 E6:6 C#6:2',
    'D6:8 A5:4 F#5:4', 'D5:8 _:8',
  ];
  const ASSOBIO_PRE = ['F#5:16', 'G5:16', 'G5:8 B5:8', 'A5:8 C#6:8'];
  const SINO_P = ['D6:8 B5:8', 'F#5:16', 'B5:8 G5:8', 'D5:16', 'A5:8 F#5:8', 'D5:8 F#5:8', 'E5:8 A5:8', 'C#6:12 _:4'];

  const verso = (nome, o = {}) => {
    const c0 = c.secao(nome, 8); c.harmSeq(c0, V);
    for (let i = 0; i < 8; i++) {
      c.bat(c0 + i, 'bumbo', 'X.....x.x.......');
      c.bat(c0 + i, 'caixa', i === 7 ? '....X.......X.xx' : '....X.......X...');
      c.bat(c0 + i, 'chimbal', 'x.x.x.x.x.x.x.x.', { ch: 'pratos' });
    }
    c.graus(c0, 'baixo', 'baixo', 'R:4 _:2 R:2 R:4 F:2 R:2', { base: 33, rep: 8 });
    c.arp(c0, 'arp', 'gtrLimpa', ARP, { centro: 62, n: 3, passo: 2, rep: 8 });
    if (o.sino) c.linha(c0, 'sino', 'sino', SINO_V, { vel: 0.9 });
    if (o.pandeiro) c.bat(c0, 'pandeiroPlat', 'o.x.o.x.o.x.o.x.', { ch: 'pratos', rep: 8, vel: 0.8 });
  };
  const pre = (nome) => {
    const c0 = c.secao(nome, 4); c.harmSeq(c0, PRE);
    for (let i = 0; i < 4; i++) {
      c.bat(c0 + i, 'bumbo', 'X...x...X...x...');
      c.bat(c0 + i, 'chimbal', 'x.x.x.x.x.x.x.x.', { ch: 'pratos' });
    }
    c.bat(c0, 'caixa', '....X.......X...', { rep: 2 });
    c.bat(c0 + 2, 'caixa', 'x.x.x.x.x.x.x.x.', { cres: [0.45, 0.8] });
    c.bat(c0 + 3, 'caixa', 'xxxxxxxxxxxxxxxx', { cres: [0.5, 1] });
    c.graus(c0, 'baixo', 'baixo', 'R:8 R:4 F:4', { base: 33, rep: 4 });
    c.arp(c0, 'arp', 'gtrLimpa', ARP, { centro: 62, n: 3, passo: 2, rep: 4 });
    c.linha(c0, 'assobio', 'assobio', ASSOBIO_PRE, { vel: 0.75, leg: 1 });
  };
  const refrao = (nome, o = {}) => {
    const c0 = c.secao(nome, 8); c.harmSeq(c0, R);
    for (let i = 0; i < 8; i++) {
      c.bat(c0 + i, 'bumbo', 'X...x...X...x...');
      c.bat(c0 + i, 'caixa', i === 7 ? '....X.....x.Xxxx' : '....X.......X...');
      c.bat(c0 + i, 'palma', '....x.......x...');
      c.bat(c0 + i, 'chimbalAberto', '..x...x...x...x.', { ch: 'pratos', vel: 0.7 });
      c.bat(c0 + i, 'pandeiroPlat', 'x.xxx.xxx.xxx.xx', { ch: 'pratos', vel: 0.75 });
    }
    c.bat(c0, 'prato', 'X', { ch: 'pratos' });
    c.graus(c0, 'baixo', 'baixo', 'R:2 R:2 R:2 R:2 O:2 R:2 F:2 O:2', { base: 33, rep: 8 });
    c.arp(c0, 'arp', 'gtrLimpa', ARP, { centro: 62, n: 3, passo: 2, rep: 8 });
    c.toca(c0, 'base', 'gtrLimpa', 'X...x.x...x.x.x.', { centro: 57, n: 4, dur: 2.2, rasg: 11, alterna: true, rep: 8, vel: 0.8 });
    c.linha(c0, 'assobio', 'assobio', ASSOBIO_R, { leg: 0.93 });
    if (o.sino) c.linha(c0, 'sino', 'sino', ASSOBIO_R, { vel: 0.6 });
  };

  // introdução: dedilhado sozinho, depois bumbo e baixo
  let c0 = c.secao('intro', 4); c.harmSeq(c0, ['D', 'D', 'G', 'A']);
  c.arp(c0, 'arp', 'gtrLimpa', ARP, { centro: 62, n: 3, passo: 2, rep: 4 });
  c.bat(c0 + 2, 'bumbo', 'X...x...X...x...', { rep: 2 });
  c.bat(c0 + 2, 'chimbal', 'x.x.x.x.x.x.x.x.', { ch: 'pratos', rep: 2, vel: 0.8 });
  c.bat(c0 + 3, 'caixa', '........x.x.xxxx', { cres: [0.5, 1] });
  c.graus(c0 + 2, 'baixo', 'baixo', 'R:8 R:4 F:4', { base: 33, rep: 2 });

  verso('verso1');
  pre('pre1');
  refrao('refrao1');
  verso('verso2', { sino: true, pandeiro: true });
  pre('pre2');
  refrao('refrao2', { sino: true });

  // ponte: meio tempo, sininho e dedilhado com eco, crescendo de caixa
  c0 = c.secao('ponte', 8); c.harmSeq(c0, P);
  for (let i = 0; i < 8; i++) {
    c.bat(c0 + i, 'bumbo', 'X.........x.....');
    if (i < 6) c.bat(c0 + i, 'caixa', '........X.......');
    c.bat(c0 + i, 'chimbal', 'x...x...x...x...', { ch: 'pratos' });
  }
  c.bat(c0 + 6, 'caixa', 'x...x...x.x.x.x.', { cres: [0.4, 0.8] });
  c.bat(c0 + 7, 'caixa', 'x.x.x.x.xxxxxxxx', { cres: [0.5, 1] });
  c.graus(c0, 'baixo', 'baixo', 'R:10 F:2 R:4', { base: 33, rep: 8 });
  c.arp(c0, 'arp', 'gtrLimpa', '0 1 2 3 2 1 2 3', { centro: 62, n: 3, passo: 2, rep: 8, vel: 0.9 });
  c.linha(c0, 'sino', 'sino', SINO_P);

  refrao('refrao3', { sino: true });

  // final: volta ao dedilhado e prepara o verso
  c0 = c.secao('final', 4); c.harmSeq(c0, ['D', 'D', 'G', 'A']);
  c.arp(c0, 'arp', 'gtrLimpa', ARP, { centro: 62, n: 3, passo: 2, rep: 4 });
  c.bat(c0, 'bumbo', 'X...x...X...x...', { rep: 4 });
  c.bat(c0, 'pandeiroPlat', 'o.x.o.x.o.x.o.x.', { ch: 'pratos', rep: 4 });
  c.bat(c0, 'prato', 'X', { ch: 'pratos' });
  c.bat(c0 + 3, 'caixa', '........x.x.xxxx', { cres: [0.5, 1] });
  c.graus(c0, 'baixo', 'baixo', 'R:8 R:4 F:4', { base: 33, rep: 4 });
  c.linha(c0, 'sino', 'sino', ['F#5:2 A5:2 D6:4 _:8', 'A5:2 D6:2 F#6:4 _:8', 'B5:2 D6:2 G6:4 _:8', 'C#6:4 E6:4 A5:8'], { vel: 0.8 });

  return c.fim(4);
}

// =============================================================== 4. AREIA MORNA — hip-hop instrumental / lo-fi
function areiaMorna() {
  const c = new Compositor({ bpm: 82, swing: 0.24, seed: 44, humano: 7, atraso: { bateria: 6, teclas: 4 } });
  const A = ['Fmaj7', 'Em7', 'Dm9', 'Cmaj7', 'Fmaj7', ['Em7', 'A7'], 'Dm9', 'G13'];
  const B = ['Am9', 'Dm9', 'G7', 'Cmaj7', 'Am9', 'Dm9', 'E7', 'E7'];

  const MEL_A = [
    '_:2 A4:2 C5:2 E5:4 D5:2 C5:4', 'B4:6 G4:2 E4:8',
    '_:2 F4:2 A4:2 C5:4 E5:2 D5:4', 'B4:4 G4:4 E4:8',
    '_:2 A4:2 C5:2 E5:4 G5:2 E5:4', 'D5:4 B4:4 C#5:4 A4:4',
    'F5:6 E5:2 D5:4 A4:4', 'B4:4 A4:2 G4:2 F4:4 E4:4',
  ];
  const MEL_A2 = [
    '_:2 C5:2 E5:2 A5:4 G5:2 E5:4', 'D5:6 B4:2 G4:8',
    '_:2 A4:2 C5:2 F5:4 E5:2 D5:4', 'E5:4 D5:2 B4:2 G4:8',
    '_:2 C5:2 E5:2 A5:4 G5:2 E5:4', 'G5:4 E5:4 E5:4 C#5:4',
    'D5:6 F5:2 A5:4 F5:4', 'E5:4 D5:2 B4:2 A4:4 G4:4',
  ];
  const MEL_B = [
    'E5:4 C5:4 B4:4 A4:4', 'F5:6 E5:2 D5:8', 'D5:4 B4:4 A4:4 G4:4', 'E5:8 G5:8',
    'E5:4 C5:4 B4:4 A4:4', 'A5:6 G5:2 F5:8', 'G#4:4 B4:4 D5:4 E5:4', 'G#5:8 E5:8',
  ];

  const chiado = (c0, n) => { for (let i = 0; i < n; i += 2) c.nota(c0 + i, 0, 'chiado', 'chiado', 0, 32, 1); };
  const teclas = (c0, n, vel = 1) => {
    c.toca(c0, 'teclas', 'epiano', 'x.........o.....', { centro: 60, n: 4, semRaiz: true, dur: 9, rasg: 22, rep: n, vel });
  };
  const bateria = (c0, n, o = {}) => {
    for (let i = 0; i < n; i++) {
      c.bat(c0 + i, 'bumboLofi', i % 2 ? 'X.....x...x..x..' : 'X......x..x.....');
      c.bat(c0 + i, 'caixaLofi', i === n - 1 && o.virada ? '....X.......X.oo' : '....X.......X...');
      c.bat(c0 + i, 'chimbalLofi', 'x.xox.x.x.xox.xo', { ch: 'pratos' });
      if (o.pandeiro) c.bat(c0 + i, 'pandeiroPlat', '..o...o..oo...o.', { ch: 'pratos', vel: 0.7 });
    }
  };
  const baixo = (c0, n) => c.graus(c0, 'baixo', 'baixoSub', ['R:6 _:1 R:1 _:2 F:2 R:4', 'R:6 _:2 R:2 O:2 S:2 F:2'], { base: 36, rep: n / 2 });

  // introdução: chiado de vinil e teclas, bateria entra no fim
  let c0 = c.secao('intro', 4); c.harmSeq(c0, ['Fmaj7', 'Em7', 'Dm9', 'G13']);
  chiado(c0, 4); teclas(c0, 4, 0.85);
  c.bat(c0 + 3, 'caixaLofi', '..........o.x.xX', { cres: [0.5, 1] });
  c.linha(c0 + 2, 'violao', 'violao', ['_:8 A4:2 C5:2 E5:4', 'D5:4 B4:4 G4:8'], { vel: 0.8 });

  const secA = (nome, o = {}) => {
    const cc = c.secao(nome, 8); c.harmSeq(cc, A);
    chiado(cc, 8); teclas(cc, 8); bateria(cc, 8, { virada: true, pandeiro: o.pandeiro }); baixo(cc, 8);
    if (o.mel) c.linha(cc, 'violao', 'violao', o.mel);
    if (o.vibra) c.arp(cc, 'vibra', 'vibra', '_ _ 3 _ _ 4 _ _', { centro: 67, n: 4, passo: 2, rep: 8, dur: 6, vel: 0.6 });
  };
  const secB = (nome) => {
    const cc = c.secao(nome, 8); c.harmSeq(cc, B);
    chiado(cc, 8); teclas(cc, 8); bateria(cc, 8, { virada: true, pandeiro: true }); baixo(cc, 8);
    c.linha(cc, 'vibra', 'vibra', MEL_B);
  };

  secA('A1');
  secA('A2', { mel: MEL_A });
  secB('B1');

  // respiro: a bateria sai; teclas, baixo longo e uma frase de violão
  c0 = c.secao('respiro', 4); c.harmSeq(c0, ['Fmaj7', 'Em7', 'Dm9', 'G13']);
  chiado(c0, 4); teclas(c0, 4);
  c.graus(c0, 'baixo', 'baixoSub', 'R:12 F:4', { base: 36, rep: 4 });
  c.linha(c0, 'violao', 'violao', ['E5:6 C5:2 A4:8', 'G4:6 B4:2 D5:8', 'F5:6 E5:2 C5:4 A4:4', 'B4:4 D5:4 F5:4 E5:4'], { vel: 0.85 });
  c.bat(c0 + 3, 'caixaLofi', '............o.xX');

  secA('A3', { mel: MEL_A2, pandeiro: true, vibra: true });

  return c.fim(4);
}

// =============================================================== 5. BATUQUE DO FAROL — samba-reggae
function batuqueDoFarol() {
  const c = new Compositor({ bpm: 98, seed: 55, humano: 4 });
  const A = ['A', 'D', 'E', 'D', 'A', 'D', 'E', ['D', 'E']];
  const B = ['F#m', 'D', 'A', 'E', 'F#m', 'D', 'E', 'E'];
  const CLAVE = 'X..X..X...X.X...';

  const METAIS_A = [
    '_:2 C#5:2 E5:2 A5:4 F#5:2 E5:4', 'F#5:3 E5:3 D5:2 _:8',
    '_:2 B4:2 E5:2 G#5:4 E5:2 B4:4', 'A4:3 D5:3 F#5:2 _:8',
    '_:2 C#5:2 E5:2 A5:4 B5:2 A5:4', 'F#5:3 A5:3 F#5:2 _:8',
    'G#5:4 B5:4 G#5:2 E5:2 B4:4', 'A5:4 F#5:4 G#5:4 B5:4',
  ];
  const MARIMBA_A = [
    '_:16', '_:8 A5:2 F#5:2 D5:2 F#5:2',
    '_:16', '_:8 A5:2 F#5:2 D5:2 A4:2',
    '_:16', '_:8 D6:2 A5:2 F#5:2 D5:2',
    '_:16', '_:16',
  ];
  const MARIMBA_B = [
    'C#5:3 F#5:3 A5:4 F#5:2 C#5:4', 'D5:3 F#5:3 A5:4 F#5:2 D5:4',
    'E5:3 A5:3 C#6:4 A5:2 E5:4', 'B4:3 E5:3 G#5:4 B5:6',
    'C#6:3 A5:3 F#5:4 A5:2 C#6:4', 'D6:3 A5:3 F#5:4 A5:6',
    'B5:3 G#5:3 E5:4 G#5:2 B5:4', 'E5:4 G#5:4 B5:4 E6:4',
  ];

  /** nivel 1: surdos; 2: + caixa e ganzá; 3: + repique na clave; 4: + tamborim, agogô e timbal */
  const batuque = (c0, n, nivel = 4, o = {}) => {
    for (let i = 0; i < n; i++) {
      const cc = c0 + i, last = i === n - 1 && o.virada !== false;
      c.bat(cc, 'surdo1', 'X.......X.......', { ch: 'surdos' });
      c.bat(cc, 'surdo2', last ? '....X.......X.x.' : '....X.......X...', { ch: 'surdos' });
      if (nivel >= 3) c.bat(cc, 'surdo3', i % 2 ? '......x.x.....x.' : '......x.......x.', { ch: 'surdos', vel: 0.8 });
      if (nivel >= 2) {
        c.bat(cc, 'caixaSamba', last ? 'XooXooXoxxXxXXXX' : 'XooXooXoooXoXooo', { ch: 'caixa', vel: 0.8 });
        c.bat(cc, 'ganza', 'xo.oxo.oxo.oxo.o', { ch: 'perc' }); c.bat(cc, 'ganzaAc', '..x...x...x...x.', { ch: 'perc' });
      }
      if (nivel >= 3) c.bat(cc, 'repique', CLAVE, { ch: 'caixa', vel: 0.85 });
      if (nivel >= 4) {
        c.bat(cc, 'tamborim', 'x.x.xx.x.x.xx.x.', { ch: 'perc', vel: 0.75 });
        c.bat(cc, 'agogoA', 'x.x....x.x......', { ch: 'perc', vel: 0.7 }); c.bat(cc, 'agogoB', '....x.x.....x.x.', { ch: 'perc', vel: 0.7 });
        c.bat(cc, i % 2 ? 'timbalTapa' : 'timbalAberto', i % 2 ? '..x......x...xx.' : '......x.......x.', { ch: 'perc', vel: 0.7 });
      }
    }
  };
  const harmonia = (c0, n) => {
    c.graus(c0, 'baixo', 'baixo', 'R:3 R:3 F:4 O:2 F:2 T:2', { base: 33, rep: n });
    c.toca(c0, 'skank', 'gtrLimpa', '..x...x...x...x.', { centro: 64, n: 3, dur: 1.1, rasg: -8, rep: n, vel: 0.8 });
  };
  const apito = (cc, step) => { c.nota(cc, step, 'perc', 'apito', 60, 1.2, 0.8); c.nota(cc, step + 2, 'perc', 'apito', 60, 1.2, 0.8); c.nota(cc, step + 4, 'perc', 'apito', 60, 3.5, 0.9); };

  // introdução: o repique chama e a bateria entra em camadas
  let c0 = c.secao('intro', 4); c.harmSeq(c0, ['A', 'A', 'A', 'E']);
  c.bat(c0, 'repique', 'X.xx.x.xX.x.X...', { ch: 'caixa' }); c.bat(c0, 'repiqueAro', '............X.X.', { ch: 'caixa' });
  batuque(c0 + 1, 1, 1, { virada: false }); c.bat(c0 + 1, 'repique', CLAVE, { ch: 'caixa' });
  batuque(c0 + 2, 1, 2, { virada: false }); c.bat(c0 + 2, 'repique', CLAVE, { ch: 'caixa' });
  batuque(c0 + 3, 1, 4); apito(c0 + 3, 8);
  c.graus(c0 + 3, 'baixo', 'baixo', '_:8 R:2 R:2 2:2 T:2', { base: 28 });

  const secA = (nome, o = {}) => {
    const cc = c.secao(nome, 8); c.harmSeq(cc, A);
    batuque(cc, 8, o.nivel || 4); harmonia(cc, 8);
    if (o.metais) { c.linha(cc, 'metais', 'metais', METAIS_A, { leg: 0.88 }); c.linha(cc, 'marimba', 'marimba', MARIMBA_A); }
  };
  const secB = (nome) => {
    const cc = c.secao(nome, 8); c.harmSeq(cc, B);
    batuque(cc, 8, 4); harmonia(cc, 8);
    c.linha(cc, 'marimba', 'marimba', MARIMBA_B);
    c.toca(cc, 'metais', 'metais', 'x...............', { centro: 66, n: 3, dur: 13, rep: 8, vel: 0.5 });
  };

  secA('A1', { nivel: 3 });
  secA('A2', { metais: true });
  secB('B1');

  // breque: chamada do repique, resposta de todo mundo, rufo e apito
  c0 = c.secao('breque', 4); c.harmSeq(c0, ['A', 'A', 'A', 'E']);
  c.bat(c0, 'repique', 'X.xx.x.xX.x.X...', { ch: 'caixa' });
  const resposta = (cc) => { for (const [inst, ch] of [['surdo1', 'surdos'], ['surdo2', 'surdos'], ['caixaSamba', 'caixa'], ['timbalAberto', 'perc']]) c.bat(cc, inst, 'X..X..X.........', { ch }); };
  resposta(c0 + 1); c.toca(c0 + 1, 'metais', 'metais', 'X..X..X.........', { centro: 66, n: 3, dur: 1.6, vel: 0.8 });
  c.bat(c0 + 2, 'repique', 'X.x.xx.xX.xxX...', { ch: 'caixa' }); c.bat(c0 + 2, 'repiqueAro', '............X.X.', { ch: 'caixa' });
  c.bat(c0 + 3, 'caixaSamba', 'xxxxxxxxxxxxXXXX', { ch: 'caixa', cres: [0.35, 1] });
  c.bat(c0 + 3, 'surdo1', 'X...X...X.X.X.X.', { ch: 'surdos' }); apito(c0 + 3, 8);
  c.graus(c0 + 3, 'baixo', 'baixo', '_:8 R:2 R:2 2:2 T:2', { base: 28 });

  secA('A3', { metais: true });
  secB('B2');

  // final: convenção e retomada
  c0 = c.secao('final', 4); c.harmSeq(c0, ['A', 'D', 'A', 'E']);
  batuque(c0, 4, 4); harmonia(c0, 4);
  c.toca(c0, 'metais', 'metais', 'X..X..X...X.X...', { centro: 66, n: 3, dur: 1.5, rep: 4, vel: 0.75 });
  c.linha(c0, 'marimba', 'marimba', ['A5:3 C#6:3 E6:4 C#6:2 A5:4', 'F#5:3 A5:3 D6:4 A5:6', 'A5:3 C#6:3 E6:4 C#6:2 A5:4', 'G#5:4 B5:4 E6:8']);

  return c.fim(4);
}

// =============================================================== catálogo
/** @type {Array<object>} */
export const FAIXAS = [
  {
    id: 'arrebentacao', nome: 'Arrebentação', estilo: 'surf rock', bpm: 164, compassos: 68, tom: 'Em', compor: arrebentacao, nivel: 0.98,
    fx: { reverb: { tipo: 'mola' }, tremolo: { hz: 5.4, prof: 0.42 }, revNivel: 0.55 },
    // equilíbrio por canal/timbre (calibrado por medição do balanço seco; ver docs/relatorios/audio.md)
    mix: {
      'baixo/baixo': 0.165, 'bateria/bumbo': 0.312, 'bateria/caixa': 0.692, 'bateria/tomAgudo': 0.288, 'bateria/tomGrave': 0.288,
      'bateria/tomMedio': 0.288, 'dobra/gtrSurf': 1.511, 'orgao/orgaoCombo': 0.621, 'pratos/chimbal': 1.141, 'pratos/conducao': 0.972,
      'pratos/prato': 1.079, 'ritmo/gtrMute': 1.233, 'ritmo/gtrSurf': 1.073, 'solo/gtrMergulho': 0.519, 'solo/gtrSurf': 0.519,
    },
    canais: {
      bateria: { vol: 0.8, rev: 0.07, onda: 0.9 },
      pratos: { vol: 0.34, rev: 0.08, pan: 0.15, onda: 0.5 },
      baixo: { vol: 0.74, mono: true },
      ritmo: { vol: 0.42, pan: -0.38, rev: 0.25, onda: 0.75 },
      solo: { vol: 0.74, pan: 0.12, rev: 0.6, mono: true, trem: true, onda: 0.85 },
      dobra: { vol: 0.5, pan: 0.4, rev: 0.6, mono: true, trem: true, onda: 0.6 },
      orgao: { vol: 0.3, pan: 0.42, rev: 0.3, onda: 0.5 },
    },
  },
  {
    id: 'mare-mansa', nome: 'Maré Mansa', estilo: 'reggae brasileiro', bpm: 146, compassos: 64, tom: 'G', compor: mareMansa, nivel: 0.99,
    fx: { reverb: { tipo: 'sala', tau: 0.3, bright: 5000 }, eco: { tempos: 0.75, fb: 0.46, lp: 2600 }, revNivel: 0.5 },
    // equilíbrio por canal/timbre (calibrado por medição do balanço seco; ver docs/relatorios/audio.md)
    mix: {
      'baixo/baixoSub': 0.187, 'bateria/aro': 1.579, 'bateria/bumbo': 0.391, 'bateria/caixa': 1.068, 'bateria/tomAgudo': 0.537, 'bolha/orgao': 0.779,
      'dub/aro': 1.554, 'dub/gtrLimpa': 1.291, 'dub/orgao': 1.135, 'perc/ganza': 1.542, 'pratos/chimbal': 1.143, 'skank/gtrLimpa': 1.324,
      'solo/escaleta': 0.931, 'violao/violao': 1.27,
    },
    canais: {
      bateria: { vol: 0.82, rev: 0.1 },
      pratos: { vol: 0.3, pan: 0.2, onda: 0.5 },
      perc: { vol: 0.26, pan: 0.32, rev: 0.1, onda: 0.4 },
      baixo: { vol: 0.95, mono: true },
      skank: { vol: 0.46, pan: -0.32, rev: 0.22, onda: 0.85 },
      bolha: { vol: 0.3, pan: 0.36, rev: 0.15, onda: 0.6 },
      dub: { vol: 0.5, pan: -0.1, rev: 0.3, eco: 0.85 },
      solo: { vol: 0.42, pan: 0.08, rev: 0.35, eco: 0.3, mono: true, onda: 0.8 },
      violao: { vol: 0.42, pan: 0.25, rev: 0.28, onda: 0.6 },
    },
  },
  {
    id: 'sol-na-varanda', nome: 'Sol na Varanda', estilo: 'indie ensolarado', bpm: 118, compassos: 64, tom: 'D', compor: solNaVaranda, nivel: 0.97,
    fx: { reverb: { tipo: 'sala', tau: 0.36, bright: 7000 }, eco: { tempos: 0.75, fb: 0.34, lp: 4200 }, revNivel: 0.5 },
    // equilíbrio por canal/timbre (calibrado por medição do balanço seco; ver docs/relatorios/audio.md)
    mix: {
      'arp/gtrLimpa': 0.811, 'assobio/assobio': 0.559, 'baixo/baixo': 0.186, 'base/gtrLimpa': 1.201, 'bateria/bumbo': 0.346, 'bateria/caixa': 0.807,
      'bateria/palma': 1.308, 'pratos/chimbal': 1.972, 'pratos/chimbalAberto': 1.628, 'pratos/pandeiroPlat': 2.14, 'pratos/prato': 1.714,
      'sino/sino': 1.022,
    },
    canais: {
      bateria: { vol: 0.8, rev: 0.1 },
      pratos: { vol: 0.3, pan: 0.2, rev: 0.1, onda: 0.45 },
      baixo: { vol: 0.74, mono: true },
      arp: { vol: 0.5, pan: -0.4, rev: 0.25, eco: 0.3, onda: 0.85 },
      base: { vol: 0.36, pan: 0.42, rev: 0.2, onda: 0.6 },
      assobio: { vol: 0.5, rev: 0.35, eco: 0.14, mono: true, onda: 0.8 },
      sino: { vol: 0.34, pan: 0.22, rev: 0.4, eco: 0.2, onda: 0.7 },
    },
  },
  {
    id: 'areia-morna', nome: 'Areia Morna', estilo: 'hip-hop instrumental / lo-fi', bpm: 82, compassos: 40, tom: 'C', compor: areiaMorna, nivel: 0.97,
    fx: { reverb: { tipo: 'sala', tau: 0.34, bright: 3600 }, eco: { tempos: 0.75, fb: 0.4, lp: 2200 }, revNivel: 0.5, lp: 7200 },
    // equilíbrio por canal/timbre (calibrado por medição do balanço seco; ver docs/relatorios/audio.md)
    mix: {
      'baixo/baixoSub': 0.204, 'bateria/bumboLofi': 0.289, 'bateria/caixaLofi': 0.573, 'chiado/chiado': 2.329, 'pratos/chimbalLofi': 1.819,
      'pratos/pandeiroPlat': 3.984, 'teclas/epiano': 0.335, 'vibra/vibra': 0.859, 'violao/violao': 1.774,
    },
    canais: {
      bateria: { vol: 0.86, rev: 0.06 },
      pratos: { vol: 0.3, pan: 0.18, onda: 0.5 },
      baixo: { vol: 0.9, mono: true },
      teclas: { vol: 0.52, pan: -0.16, rev: 0.3 },
      violao: { vol: 0.56, pan: 0.24, rev: 0.34, eco: 0.24, mono: true, onda: 0.85 },
      vibra: { vol: 0.4, pan: -0.3, rev: 0.4, eco: 0.3, onda: 0.7 },
      chiado: { vol: 0.22, onda: 0.25 },
    },
  },
  {
    id: 'batuque-do-farol', nome: 'Batuque do Farol', estilo: 'samba-reggae', bpm: 98, compassos: 52, tom: 'A', compor: batuqueDoFarol, nivel: 0.95,
    fx: { reverb: { tipo: 'sala', tau: 0.32, bright: 6000 }, eco: { tempos: 0.75, fb: 0.3, lp: 3200 }, revNivel: 0.5 },
    // equilíbrio por canal/timbre (calibrado por medição do balanço seco; ver docs/relatorios/audio.md)
    mix: {
      'baixo/baixo': 0.193, 'caixa/caixaSamba': 1.076, 'caixa/repique': 0.901, 'caixa/repiqueAro': 1.135, 'marimba/marimba': 1.006,
      'metais/metais': 0.976, 'perc/agogoA': 1.284, 'perc/agogoB': 1.323, 'perc/apito': 1.447, 'perc/ganza': 1.419, 'perc/ganzaAc': 1.118,
      'perc/tamborim': 2.016, 'perc/timbalAberto': 1.952, 'perc/timbalTapa': 2.43, 'skank/gtrLimpa': 1.084, 'surdos/surdo1': 0.409,
      'surdos/surdo2': 0.412, 'surdos/surdo3': 0.652,
    },
    canais: {
      surdos: { vol: 0.9, rev: 0.12 },
      caixa: { vol: 0.5, pan: 0.16, rev: 0.14, onda: 0.8 },
      perc: { vol: 0.36, pan: -0.22, rev: 0.16, onda: 0.45 },
      baixo: { vol: 0.74, mono: true },
      skank: { vol: 0.4, pan: -0.36, rev: 0.2, onda: 0.8 },
      metais: { vol: 0.42, pan: 0.26, rev: 0.3, onda: 0.7 },
      marimba: { vol: 0.5, pan: -0.08, rev: 0.3, eco: 0.2, onda: 0.85 },
    },
  },
];

const cachePartitura = new Map();
/** Partitura (eventos em segundos) de uma faixa, composta uma vez e guardada. */
export function partitura(id) {
  let p = cachePartitura.get(id);
  if (!p) {
    const f = FAIXAS.find((x) => x.id === id);
    if (!f) return null;
    p = f.compor();
    cachePartitura.set(id, p);
  }
  return p;
}
export function faixa(id) { return FAIXAS.find((x) => x.id === id) || null; }
