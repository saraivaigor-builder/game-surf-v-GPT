// Surfistas. Personagens fictícios: nenhum nome, rosto ou história de atleta real.
// Atributos de 0 a 1 são o ponto de partida; a evolução do perfil soma por cima (app/profile.js).
//  linha     velocidade na parede e no pump
//  borda     potência de curva (cavada, rasgada, batida)
//  aereo     impulso, giro e controle no ar
//  tubo      equilíbrio e leitura dentro do tubo
//  base      equilíbrio geral: pousos, espuma, recuperação
/** @type {Surfer[]} */
export const SURFERS = [
  {
    id: 'iara', name: 'Iara Sampaio', from: 'Fernando de Noronha, PE', stance: 'goofy',
    style: 'Tuberider', about: 'Cresceu vendo a Cacimba quebrar da janela. Some atrás da cortina e sai sorrindo.',
    stats: { linha: 0.6, borda: 0.55, aereo: 0.45, tubo: 0.9, base: 0.7 },
    look: { body: 'f', skin: '#8a5a3c', hair: '#1c1410', hairStyle: 'trança', top: '#e8502e', bottom: '#12343b' },
  },
  {
    id: 'caique', name: 'Caíque Moreira', from: 'Maresias, SP', stance: 'regular',
    style: 'Aerialista', about: 'Aprendeu a voar no beach break mais disputado do país. Qualquer lábio é rampa.',
    stats: { linha: 0.7, borda: 0.55, aereo: 0.9, tubo: 0.6, base: 0.5 },
    look: { body: 'm', skin: '#c68a5e', hair: '#3a2a1c', hairStyle: 'curto', top: null, bottom: '#f2c230' },
  },
  {
    id: 'dandara', name: 'Dandara Reis', from: 'Saquarema, RJ', stance: 'regular',
    style: 'Power surf', about: 'Borda enterrada e leque de água. Cada curva dela mexe a arquibancada de Itaúna.',
    stats: { linha: 0.65, borda: 0.9, aereo: 0.5, tubo: 0.6, base: 0.65 },
    look: { body: 'f', skin: '#5a3a28', hair: '#0f0c0a', hairStyle: 'cacheado', top: '#1f6f78', bottom: '#1f6f78' },
  },
  {
    id: 'ravi', name: 'Ravi Tavares', from: 'Arpoador, RJ', stance: 'goofy',
    style: 'Linha e estilo', about: 'Cria da pedra. Surfa a esquerda do Arpoador de frente desde os seis anos, sempre com pressa nenhuma.',
    stats: { linha: 0.85, borda: 0.7, aereo: 0.5, tubo: 0.55, base: 0.7 },
    look: { body: 'm', skin: '#a8714a', hair: '#151010', hairStyle: 'medio', top: null, bottom: '#ff5a36' },
  },
  {
    id: 'nalu', name: 'Nalu Ferraz', from: 'Ubatuba, SP', stance: 'regular',
    style: 'Completa', about: 'Filha de shaper de Itamambuca. Não tem ponto fraco, e por isso ganha bateria.',
    stats: { linha: 0.7, borda: 0.7, aereo: 0.65, tubo: 0.65, base: 0.7 },
    look: { body: 'f', skin: '#e0b089', hair: '#c9a15a', hairStyle: 'rabo', top: '#f4f1ea', bottom: '#0f2a3a' },
  },
  {
    id: 'bento', name: 'Bento Aragão', from: 'Recife, PE', stance: 'regular',
    style: 'Casca-grossa', about: 'Mar grande é com ele. Quanto mais pesada a onda, mais calmo ele fica.',
    stats: { linha: 0.75, borda: 0.75, aereo: 0.35, tubo: 0.75, base: 0.9 },
    look: { body: 'm', skin: '#6e4630', hair: '#0f0c0a', hairStyle: 'raspado', top: '#12151a', bottom: '#12151a' },
  },
];
export const SURFER_BY_ID = Object.fromEntries(SURFERS.map((s) => [s.id, s]));
export const DEFAULT_SURFER = 'ravi';

/**
 * @typedef {object} Surfer
 * @property {string} id @property {string} name @property {string} from
 * @property {'regular'|'goofy'} stance @property {string} style @property {string} about
 * @property {{linha:number,borda:number,aereo:number,tubo:number,base:number}} stats
 * @property {{body:'f'|'m',skin:string,hair:string,hairStyle:string,top:string|null,bottom:string}} look
 */
