// Dificuldade = quanta ajuda a simulação dá nos fundamentos (assist) e quanto a pontuação exige.
export const DIFFICULTIES = [
  { id: 'iniciante', name: 'Iniciante', assist: 1.0, note: 'A prancha se segura sozinha. Para pegar o jeito.' },
  { id: 'intermediario', name: 'Intermediário', assist: 0.65, note: 'Ajuda nos pousos e na espuma. O padrão.' },
  { id: 'avancado', name: 'Avançado', assist: 0.3, note: 'Pouca rede de proteção. Pouso torto derruba.' },
  { id: 'profissional', name: 'Profissional', assist: 0, note: 'Física crua. Só a sua leitura da onda.' },
];
export const DIFFICULTY_BY_ID = Object.fromEntries(DIFFICULTIES.map((d) => [d.id, d]));
export const DEFAULT_DIFFICULTY = 'intermediario';

export const SCHEMES = [
  { id: 'direcao', name: 'Direção', note: 'Arraste para onde quer ir. O polegar aponta, a prancha segue.' },
  { id: 'borda', name: 'Borda', note: 'Esquerda e direita inclinam a prancha, como num skate.' },
  { id: 'umtoque', name: 'Um toque', note: 'Segure para subir a onda, solte para descer.' },
];
export const GRIPS = [
  { id: 'livre', name: 'Livre', note: 'O primeiro dedo dirige, o segundo é ação, em qualquer lugar da tela.' },
  { id: 'lados', name: 'Dois polegares', note: 'Um lado da tela dirige, o outro é ação.' },
];
export const DEFAULT_SCHEME = 'direcao';

/** XP necessário para sair do nível n (n ≥ 1). Curva curta: progressão lenta é a maior queixa do gênero. */
export function xpForLevel(n) { return Math.round(600 + 260 * (n - 1) + 40 * (n - 1) * (n - 1)); }
export const MAX_LEVEL = 20;
