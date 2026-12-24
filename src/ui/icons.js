// Ícones originais do MARÉ ALTA. Um traço só: 24 × 24, linha de 2 px, pontas e cantos redondos,
// cor herdada do texto (currentColor). Estados vêm do CSS, nunca de outro arquivo.

const P = {
  voltar: '<path d="M15 5l-7 7 7 7"/>',
  avancar: '<path d="M9 5l7 7-7 7"/>',
  fechar: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  ajustes: '<path d="M4 7h8M18 7h2M4 17h2M12 17h8"/><circle cx="15" cy="7" r="2.6"/><circle cx="9" cy="17" r="2.6"/>',
  pausa: '<path d="M9 5.5v13M15 5.5v13" stroke-width="3"/>',
  play: '<path d="M8 5.2v13.6L19 12z"/>',
  reiniciar: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.5 4.5v4.8h4.8"/>',
  sair: '<path d="M10 4.5H5.5v15H10"/><path d="M14.5 8l4 4-4 4M18.5 12H9.5"/>',
  cadeado: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  estrela: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>',
  trofeu: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 5.5H5c0 2.6 1.3 4 3.2 4.2M16 5.5h3c0 2.6-1.3 4-3.2 4.2M12 13v4M8.5 20h7M10 17h4"/>',
  onda: '<path d="M2.5 17.5c4 0 5.2-3 7.2-6.6 1.9-3.4 5.2-4.9 8.6-3-2.4.2-3.8 1.8-3.8 3.8 0 3.1 2.8 5.8 7 5.8"/>',
  prancha: '<path d="M12 2.6c2.8 3 4 6.4 4 9.6s-1.200 6.400-4 9.200c-2.800-2.800-4-6-4-9.200s1.200-6.600 4-9.600z"/><path d="M12 7v10"/>',
  alvo: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.3"/><circle cx="12" cy="12" r=".9" fill="currentColor"/>',
  treino: '<path d="M2.800 9.300L12 4.800l9.200 4.500L12 13.800z"/><path d="M6.800 11.500v4.300c1.500 1.400 3.300 2 5.200 2s3.700-.600 5.200-2v-4.300M21.200 9.300v5"/>',
  cronometro: '<circle cx="12" cy="13.500" r="7"/><path d="M12 13.500V9.800M9.800 3.500h4.400M12 3.500v3M17.600 7.900l1.300-1.300"/>',
  medalha: '<circle cx="12" cy="15" r="5.500"/><path d="M8.500 3.500l3.500 6 3.500-6M12 13v4"/>',
  esquerda: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  direita: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  vento: '<path d="M3 9h10.500a2.800 2.800 0 1 0-2.800-2.800M3 14.500h14.500a2.800 2.800 0 1 1-2.800 2.800M3 11.800h5"/>',
  mare: '<path d="M3 18c2 0 2.300-1.500 4.500-1.500S10 18 12 18s2.300-1.500 4.500-1.500S19 18 21 18M12 12.500V4M8.500 7.500L12 4l3.500 3.500"/>',
  sol: '<circle cx="12" cy="12" r="3.800"/><path d="M12 3v2.200M12 18.800V21M3 12h2.200M18.800 12H21M5.600 5.600l1.600 1.600M16.800 16.800l1.600 1.600M5.600 18.400l1.600-1.600M16.800 7.200l1.600-1.600"/>',
  tamanho: '<path d="M5 20V5M5 5L2.800 7.500M5 5l2.200 2.500M10 20h10M10 14h7M10 8h4"/>',
  replay: '<path d="M4.500 12a7.500 7.500 0 1 1 2.400 5.500"/><path d="M4.500 19.500v-4.800h4.800"/><path d="M10.500 9.300v5.400l4.300-2.700z"/>',
  camera: '<path d="M4 8h3l1.500-2.200h7L17 8h3v11H4z"/><circle cx="12" cy="13.200" r="3.200"/>',
  fogo: '<path d="M12 3c.800 3 4.200 4.600 4.200 8.800a4.200 4.200 0 0 1-8.400 0c0-1.400.500-2.500 1.300-3.300.300 1.300 1.100 2 2 2.300.400-2.600-.400-5 .900-7.800z"/>',
  alerta: '<path d="M12 4.200l8.800 15.300H3.200z"/><path d="M12 10v4.500M12 17.200v.2"/>',
  dica: '<path d="M9.500 18h5M10.500 21h3M12 3a6 6 0 0 0-3.600 10.800c.700.500 1.100 1.300 1.100 2.200h5c0-.900.400-1.700 1.100-2.200A6 6 0 0 0 12 3z"/>',
  tubo: '<path d="M3 18.500C3 10 7 5 13 5c4.600 0 8 2.800 8 6.600 0 3.200-2.500 5.400-5.400 5.400-2.200 0-3.800-1.500-3.800-3.300"/><path d="M3 18.500h18"/>',
  velocidade: '<path d="M5.200 17.500a8 8 0 1 1 13.600 0"/><path d="M12 13.500l4-4.200"/>',
  relogio: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  aereo: '<path d="M4 18c3-6 7-10 13-11M17 7l-4.200-.600M17 7l-1.600 4"/>',
  pessoa: '<circle cx="12" cy="7.500" r="3.500"/><path d="M5 20c.600-4 3.400-6 7-6s6.400 2 7 6"/>',
  vibrar: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4 9v6M20 9v6"/>',
  som: '<path d="M4 10v4h3l5 4V6L7 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>',
  imagem: '<rect x="3.500" y="5" width="17" height="14" rx="2"/><path d="M3.500 16l5-4.500 4 3.500 3-2.500 5 4"/>',
  controle: '<path d="M12 3v6M12 15v6M3 12h6M15 12h6"/><circle cx="12" cy="12" r="3"/>',
  lixo: '<path d="M5 7h14M10 7V4.500h4V7M7 7l.800 12.500h8.400L17 7M10.500 11v5M13.500 11v5"/>',
  calendario: '<rect x="4" y="5.500" width="16" height="14.500" rx="2"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>',
  // lições do treino
  arrastar: '<circle cx="8" cy="16" r="3"/><path d="M11 13l7-7M18 6h-5M18 6v5"/>',
  'segundo-dedo': '<circle cx="8" cy="15" r="3"/><circle cx="16.500" cy="8.500" r="3" fill="currentColor"/>',
  soltar: '<circle cx="12" cy="16.500" r="3"/><path d="M12 10V3.500M9.300 6.200L12 3.500l2.700 2.700"/>',
  subir: '<path d="M4 19c7-1 11-5 13-12M17 7l-3.800 1.400M17 7l1.600 3.700"/>',
  descer: '<path d="M4 6c2 7 6 11 13 12M17 18l-1.500-3.800M17 18l-3.800 1.400"/>',
  linha: '<path d="M3 14c3-4.500 6-4.500 9 0s6 4.500 9 0M21 14l-3.700.200M21 14l-.300-3.700"/>',
  cavada: '<path d="M5 5c0 7.500 3 12 8 12 3 0 5.200-2 6-5M19 12l-3.700.900M19 12l1.100 3.600"/>',
  batida: '<path d="M4 19L11.500 7l4.500 8M15 3.500l1 2.300M19.500 5l-1.700 1.900M20.500 9.500l-2.500.200"/>',
  cutback: '<path d="M4 8h10.500a4.500 4.500 0 0 1 0 9H8M8 17l3-3M8 17l3 3"/>',
  floater: '<path d="M3 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0M5 10h13M18 10l-3-2.700M18 10l-3 2.700"/>',
  pouso: '<path d="M12 3.500v10.500M8 10l4 4 4-4M4 19.500h16"/>',
  ritmo: '<path d="M3 15l4.500-7 4.500 7 4.500-7 4.500 7"/>',
  parede: '<path d="M3 19.500h18M5 19.500c1.500-8.500 6-13.500 13.500-14.500M10 19.500c.800-4 2.600-7 5.500-9"/>',
  combo: '<path d="M6.500 9l5.500-4.500L17.500 9M6.500 14.500l5.500-4.500 5.500 4.500M6.500 20l5.500-4.500 5.500 4.500"/>',
  saida: '<path d="M3 19h18M5.500 19c1-7.500 5.500-11.500 13-11.500M18.500 7.500l-3.600-1M18.500 7.500L16.300 10.600"/>',
};

/**
 * Ícone como string SVG.
 * @param {keyof typeof P} name
 * @param {{size?:number, cls?:string}} [o]
 */
export function icon(name, o = {}) {
  const body = P[name] || P.dica;
  const size = o.size || 24;
  return `<svg class="ico${o.cls ? ' ' + o.cls : ''}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}

export const ICON_NAMES = Object.keys(P);

/** Ícone de uma dica ou lição do treino: aceita os nomes que o app manda e cai na lâmpada se não conhecer. */
export function tipIcon(name) {
  if (name === 'sair') return 'saida';
  return name && P[name] ? name : 'dica';
}
