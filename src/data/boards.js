// Quiver. Atributos de 0 a 1; a tradução para a física fica em sim/ (ver boardPhysics em app/setup.js).
//  solto     quão fácil a rabeta gira e solta (curvas curtas, derrapagem, rotação no ar)
//  drive     velocidade que a prancha gera e segura na linha
//  borda     aderência em curva forte e em parede cavada
//  pop       impulso na batida do lábio (altura do aéreo)
//  firmeza   tolerância a pouso torto e a espuma
//  remada    facilidade no drop (janela de entrada na onda)
/** @type {Board[]} */
export const BOARDS = [
  {
    id: 'pranchinha', name: 'Pranchinha', size: "5'10\"", model: 'shortboard',
    about: 'A prancha de alta performance. Faz tudo, não perdoa nada.',
    stats: { solto: 0.78, drive: 0.7, borda: 0.8, pop: 0.8, firmeza: 0.45, remada: 0.45 },
    colors: { deck: '#f4f1ea', rail: '#f4f1ea', accent: '#ff5a36' },
    unlock: { level: 1 },
  },
  {
    id: 'fish', name: 'Fish', size: "5'6\"", model: 'fish',
    about: 'Curta, larga e rápida. Voa em onda cheia e derrapa quando você quiser.',
    stats: { solto: 0.9, drive: 0.85, borda: 0.5, pop: 0.6, firmeza: 0.55, remada: 0.65 },
    colors: { deck: '#f2d9a0', rail: '#e9b65a', accent: '#1f6f78' },
    unlock: { level: 1 },
  },
  {
    id: 'funboard', name: 'Funboard', size: "7'2\"", model: 'funboard',
    about: 'Estável e generosa. A melhor amiga de quem está aprendendo a linha.',
    stats: { solto: 0.4, drive: 0.6, borda: 0.6, pop: 0.3, firmeza: 0.9, remada: 0.85 },
    colors: { deck: '#dfeee9', rail: '#9fd3c7', accent: '#12343b' },
    unlock: { level: 1 },
  },
  {
    id: 'long', name: 'Longboard', size: "9'1\"", model: 'longboard',
    about: 'Nove pés de estilo. Linhas longas, curvas largas e todo o tempo do mundo.',
    stats: { solto: 0.2, drive: 0.75, borda: 0.55, pop: 0.12, firmeza: 0.95, remada: 1 },
    colors: { deck: '#f6efe0', rail: '#d7b98a', accent: '#7a3b1d' },
    unlock: { level: 3 },
  },
  {
    id: 'gun', name: 'Gun', size: "6'8\"", model: 'gun',
    about: 'Feita para mar grande e tubo fundo. Segura a linha onde as outras escorregam.',
    stats: { solto: 0.45, drive: 0.95, borda: 1, pop: 0.5, firmeza: 0.7, remada: 0.7 },
    colors: { deck: '#f4f1ea', rail: '#0f2a3a', accent: '#f2c230' },
    unlock: { level: 6 },
  },
  {
    id: 'aerea', name: 'Modelo Aéreo', size: "5'8\"", model: 'shortboard',
    about: 'Leve, com a rabeta larga e o bico arrebitado. Nasceu para sair da água.',
    stats: { solto: 0.95, drive: 0.65, borda: 0.6, pop: 1, firmeza: 0.35, remada: 0.4 },
    colors: { deck: '#12151a', rail: '#12151a', accent: '#39e0c0' },
    unlock: { level: 9 },
  },
];
export const BOARD_BY_ID = Object.fromEntries(BOARDS.map((b) => [b.id, b]));
export const DEFAULT_BOARD = 'pranchinha';

/**
 * @typedef {object} Board
 * @property {string} id @property {string} name @property {string} size
 * @property {'shortboard'|'fish'|'funboard'|'longboard'|'gun'} model
 * @property {string} about
 * @property {{solto:number,drive:number,borda:number,pop:number,firmeza:number,remada:number}} stats
 * @property {{deck:string,rail:string,accent:string}} colors
 * @property {{level:number}} unlock
 */
