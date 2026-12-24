// Registro dos esquemas. Todos reduzem ao mesmo Intent por scheme.map(touches, surferState, settings).
import { direcao } from './direcao.js';
import { borda } from './borda.js';
import { createUmToque } from './umtoque.js';

export const SCHEME_INFO = Object.freeze({
  direcao: { id: 'direcao', label: 'Direção', hint: 'Arraste para onde quer ir' },
  borda: { id: 'borda', label: 'Borda', hint: 'Arraste para os lados para girar a prancha' },
  umtoque: { id: 'umtoque', label: 'Um toque', hint: 'Segure para subir, solte para descer' },
});

/** Devolve uma instância do esquema (o Um toque guarda a memória do toque duplo). */
export function createScheme(id) {
  if (id === 'borda') return borda;
  if (id === 'umtoque') return createUmToque();
  return direcao;
}

export { direcao, borda, createUmToque };
