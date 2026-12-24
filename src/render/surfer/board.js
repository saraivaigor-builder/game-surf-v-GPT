// Prancha procedural paramétrica: outline por curva, rocker, bordas arredondadas, espessura variável,
// quilhas, deck antiderrapante, longarina e pintura gerada em canvas. Resina polida com verniz
// (clearcoat) e reflexo de céu mesmo sem mapa de ambiente na cena.
// Referencial local: +Z bico, +Y deck, +X borda esquerda. A origem fica no fundo da prancha, sob o
// centro da base do surfista (é o ponto de contato com a água que a simulação entrega em `pos`).
import * as THREE from 'three';

const IN = 0.0254, FT = 0.3048;

/** Modelos. Comprimentos em metros; `q` do bico/rabeta: 1 = pontudo, 2 = redondo. */
export const BOARD_MODELS = {
  shortboard: { length: 5 * FT + 10 * IN, width: 18.75 * IN, thick: 2.35 * IN, wide: 0.47, noseP: 1.85, noseQ: 1.3, tailP: 2.1, tailQ: 1.6, tailCut: 0.2, notch: 0, noseRocker: 5.0 * IN, tailRocker: 2.2 * IN, fins: 'thruster', stand: 0.33, stance: 0.62, pad: [0.03, 0.2] },
  fish: { length: 5 * FT + 6 * IN, width: 20.75 * IN, thick: 2.5 * IN, wide: 0.52, noseP: 2.2, noseQ: 1.65, tailP: 2.3, tailQ: 1.7, tailCut: 0.55, notch: 0.125, noseRocker: 3.6 * IN, tailRocker: 1.4 * IN, fins: 'keel', stand: 0.36, stance: 0.6, pad: [0.1, 0.25] },
  gun: { length: 6 * FT + 8 * IN, width: 18.6 * IN, thick: 2.45 * IN, wide: 0.5, noseP: 1.75, noseQ: 1.18, tailP: 1.8, tailQ: 1.22, tailCut: 0.035, notch: 0, noseRocker: 5.6 * IN, tailRocker: 2.5 * IN, fins: 'thruster', stand: 0.33, stance: 0.63, pad: [0.035, 0.18] },
  funboard: { length: 7 * FT + 2 * IN, width: 21.5 * IN, thick: 2.8 * IN, wide: 0.5, noseP: 2.4, noseQ: 1.9, tailP: 2.3, tailQ: 1.75, tailCut: 0.24, notch: 0, noseRocker: 4.4 * IN, tailRocker: 1.9 * IN, fins: 'thruster', stand: 0.36, stance: 0.64, pad: [0.03, 0.17] },
  longboard: { length: 9 * FT + 1 * IN, width: 22.75 * IN, thick: 3.0 * IN, wide: 0.5, noseP: 2.7, noseQ: 2.0, tailP: 2.5, tailQ: 1.9, tailCut: 0.33, notch: 0, noseRocker: 3.8 * IN, tailRocker: 2.0 * IN, fins: 'single', stand: 0.36, stance: 0.66, pad: [0.02, 0.12] },
};
BOARD_MODELS.stepup = BOARD_MODELS.gun;
BOARD_MODELS.evolution = BOARD_MODELS.funboard;

/** Converte "5'10\"" em metros. */
export function parseBoardSize(s) {
  const m = /(\d+)\s*'\s*(\d+)?/.exec(String(s || ''));
  return m ? (+m[1]) * FT + (+(m[2] || 0)) * IN : 0;
}

const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Funções de forma de um modelo (tudo em função de t: 0 = rabeta, 1 = bico). */
function shape(P) {
  const L = P.length, W = P.width, T = P.thick;
  const half = (t) => {
    let w;
    if (t >= P.wide) { const x = (t - P.wide) / (1 - P.wide); w = Math.pow(Math.max(0, 1 - Math.pow(x, P.noseP)), 1 / P.noseQ); }
    else { const x = (P.wide - t) / (P.wide + P.tailCut * P.wide); w = Math.pow(Math.max(0, 1 - Math.pow(x, P.tailP)), 1 / P.tailQ); }
    // cantos da rabeta arredondados
    const rc = 0.035;
    if (t < rc && !P.notch) w *= 1 - 0.3 * Math.pow(1 - t / rc, 2.2);
    return (W / 2) * w;
  };
  const thick = (t) => T * (0.3 + 0.7 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, Math.max(0, t * 0.94 + 0.05)), 0.82)), 0.62));
  const rocker = (t) => P.noseRocker * Math.pow(Math.max(0, (t - 0.38) / 0.62), 2.7) + P.tailRocker * Math.pow(Math.max(0, (0.42 - t) / 0.42), 2.3);
  const zOf = (t) => (t - P.stand) * L;
  // rabeta de andorinha: o centro recua em direção ao bico
  const notchZ = (t, u) => (P.notch ? P.notch * L * Math.pow(1 - Math.min(1, Math.abs(u)), 1.15) * (1 - sm(0, 0.2, t)) : 0);
  /** ponto do casco: a = ângulo da seção (0 = borda esquerda, π/2 = deck, π = borda direita, 3π/2 = fundo) */
  const section = (t, a, out) => {
    const w = half(t), th = thick(t), c = Math.cos(a), s = Math.sin(a);
    const ux = Math.sign(c) * Math.pow(Math.abs(c), 0.42);
    const hd = th * 0.62, hb = th * 0.38;
    const y = s >= 0 ? hd * Math.pow(s, 0.5) : -hb * Math.pow(-s, 0.36);
    out.x = w * ux; out.y = rocker(t) + hb + y; out.z = zOf(t) + notchZ(t, ux);
    out.u = ux; out.deck = s >= 0 ? 1 : 0;
    return out;
  };
  const deckY = (t, u) => rocker(t) + thick(t) * (0.38 + 0.62 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 1 / 0.42) ** 2), 0.25));
  return { L, W, T, half, thick, rocker, zOf, section, deckY, notchZ };
}

function buildHull(P, S) {
  const NL = 40, NS = 20;
  const pos = [], uv = [], idx = [];
  const o = {};
  const ts = [];
  for (let i = 0; i <= NL; i++) { const x = i / NL; ts.push(0.5 - 0.5 * Math.cos(Math.PI * x)); } // mais denso nas pontas
  ts[0] = 0.0005; ts[NL] = 0.9995;
  for (let i = 0; i <= NL; i++) for (let j = 0; j <= NS; j++) {
    const a = (j / NS) * Math.PI * 2;
    S.section(ts[i], a, o);
    pos.push(o.x, o.y, o.z);
    // atlas: metade esquerda = deck, metade direita = fundo; v = ao longo da prancha
    const across = (o.u + 1) / 2;
    uv.push(o.deck ? (1 - across) * 0.5 : 0.5 + across * 0.5, ts[i]);
  }
  const R = NS + 1;
  for (let i = 0; i < NL; i++) for (let j = 0; j < NS; j++) { const a = i * R + j, b = a + R; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  // tampas (rabeta e bico)
  for (const [row, flip] of [[0, true], [NL, false]]) {
    const c = pos.length / 3; let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j < NS; j++) { cx += pos[(row * R + j) * 3]; cy += pos[(row * R + j) * 3 + 1]; cz += pos[(row * R + j) * 3 + 2]; }
    pos.push(cx / NS, cy / NS, cz / NS); uv.push(0.25, row ? 1 : 0);
    for (let j = 0; j < NS; j++) { const a = row * R + j, b = row * R + j + 1; if (flip) idx.push(c, b, a); else idx.push(c, a, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // costura do atlas na borda: une as normais dos vértices coincidentes (j = 0 e j = NS)
  const n = g.attributes.normal;
  for (let i = 0; i <= NL; i++) { const a = i * R, b = i * R + NS; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b); const l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }
  return g;
}

/** Quilha: lâmina com perfil de fólio, base no plano y = 0 apontando para −Y, corda ao longo de Z. */
function finGeometry(base, depth, rake, thickness) {
  const NS = 7, NC = 6, pos = [], idx = [];
  for (let side = -1; side <= 1; side += 2) {
    const off = pos.length / 3;
    for (let i = 0; i <= NS; i++) {
      const s = i / NS;
      const chord = base * Math.pow(1 - Math.pow(s, 1.9), 0.62) * (1 - 0.1 * s);
      const lead = base * 0.5 - rake * Math.pow(s, 1.55);     // bordo de ataque recua com a envergadura
      for (let j = 0; j <= NC; j++) {
        const c = j / NC;
        const foil = Math.pow(Math.sin(Math.PI * Math.pow(c, 0.7)), 0.9);
        pos.push(side * thickness * 0.5 * foil * (1 - 0.75 * s), -depth * s, lead - chord * c);
      }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NC; j++) { const a = off + i * (NC + 1) + j, b = a + NC + 1; if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function padGeometry(P, S) {
  const [t0, t1] = P.pad, NU = 10, NT = 9, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NT; i++) {
    const t = t0 + (t1 - t0) * (i / NT);
    const wmax = Math.min(0.86, (0.17) / Math.max(0.05, S.half(t)));
    for (let j = 0; j <= NU; j++) {
      const u = (j / NU * 2 - 1) * wmax;
      const kick = 0.024 * Math.pow(1 - i / NT, 3.2);                 // cunha traseira
      const arch = 0.006 * Math.exp(-Math.pow(u / 0.16, 2));           // arco central
      const edge = Math.min(1, Math.min(i, NT - i, j, NU - j) / 1.0);
      pos.push(u * S.half(t), S.deckY(t, u) + 0.0025 + (kick + arch) * edge + 0.002 * edge, S.zOf(t) + S.notchZ(t, u));
      uv.push(j / NU, i / NT);
    }
  }
  for (let i = 0; i < NT; i++) for (let j = 0; j < NU; j++) { const a = i * (NU + 1) + j, b = a + NU + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Pintura da prancha em canvas: atlas (deck à esquerda, fundo à direita). */
function paintArt(colors, P, S) {
  const W = 512, H = 1024;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const deck = colors.deck || '#f4f1ea', rail = colors.rail || deck, accent = colors.accent || '#ff5a36';
  const yv = (t) => H * (1 - t);                       // v = t (flipY padrão: v=0 embaixo)
  for (const half of [0, 1]) {
    const x0 = half * W / 2, w = W / 2;
    c.save(); c.beginPath(); c.rect(x0, 0, w, H); c.clip();
    c.fillStyle = deck; c.fillRect(x0, 0, w, H);
    // resina: leve amarelado/variação para não ficar chapado
    const g = c.createLinearGradient(x0, 0, x0 + w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.05)'); g.addColorStop(0.5, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.05)');
    c.fillStyle = g; c.fillRect(x0, 0, w, H);
    // bordas pintadas
    const rb = w * 0.11;
    if (rail !== deck) {
      c.fillStyle = rail; c.fillRect(x0, 0, rb, H); c.fillRect(x0 + w - rb, 0, rb, H);
      c.fillStyle = accent; c.fillRect(x0 + rb, 0, 3, H); c.fillRect(x0 + w - rb - 3, 0, 3, H);
    }
    if (half === 0) {
      // deck: faixas diagonais na altura do peito e bico em cor de destaque
      c.fillStyle = accent;
      c.beginPath(); c.moveTo(x0, yv(0.62)); c.lineTo(x0 + w, yv(0.7)); c.lineTo(x0 + w, yv(0.735)); c.lineTo(x0, yv(0.655)); c.fill();
      c.globalAlpha = 0.55; c.beginPath(); c.moveTo(x0, yv(0.585)); c.lineTo(x0 + w, yv(0.665)); c.lineTo(x0 + w, yv(0.68)); c.lineTo(x0, yv(0.6)); c.fill(); c.globalAlpha = 1;
      // logotipo: sol nascendo sobre a onda + nome
      const lx = x0 + w / 2, ly = yv(0.82);
      c.fillStyle = accent; c.beginPath(); c.arc(lx, ly, 20, Math.PI, 0); c.fill();
      c.strokeStyle = accent; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); for (let i = -30; i <= 30; i += 2) { const yy = ly + 9 + Math.sin(i / 30 * Math.PI * 2) * 4; if (i === -30) c.moveTo(lx + i, yy); else c.lineTo(lx + i, yy); } c.stroke();
      c.fillStyle = '#1b1b1b'; c.font = '700 15px system-ui, Helvetica, Arial, sans-serif'; c.textAlign = 'center';
      c.save(); c.translate(lx, ly + 36); c.fillText('MARÉ ALTA', 0, 0); c.restore();
    } else {
      // fundo: bloco de cor na metade de trás e logotipo grande
      c.fillStyle = accent; c.globalAlpha = 0.92; c.fillRect(x0, yv(0.33), w, yv(0.0) - yv(0.33)); c.globalAlpha = 1;
      c.fillStyle = deck; c.fillRect(x0, yv(0.345), w, 5);
      c.fillStyle = '#1b1b1b'; c.font = '800 30px system-ui, Helvetica, Arial, sans-serif'; c.textAlign = 'center';
      c.save(); c.translate(x0 + w / 2, yv(0.6)); c.rotate(-Math.PI / 2); c.fillText('MARÉ ALTA', 0, 10); c.restore();
      // caixas de quilha
      c.fillStyle = 'rgba(20,20,20,0.6)';
      if (P.fins !== 'single') { c.fillRect(x0 + w * 0.13, yv(0.215), 8, 42); c.fillRect(x0 + w * 0.87 - 8, yv(0.215), 8, 42); }
      c.fillRect(x0 + w / 2 - 4, yv(0.1), 8, P.fins === 'single' ? 90 : 40);
    }
    // longarina
    c.fillStyle = 'rgba(120,84,48,0.85)'; c.fillRect(x0 + w / 2 - 1.5, 0, 3, H);
    c.restore();
  }
  void S;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true;
  return tex;
}

function padTexture(accent) {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#1d2024'; c.fillRect(0, 0, 128, 128);
  c.strokeStyle = 'rgba(255,255,255,0.09)'; c.lineWidth = 2;
  for (let i = -128; i < 256; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 128, 128); c.stroke(); c.beginPath(); c.moveTo(i + 128, 0); c.lineTo(i, 128); c.stroke(); }
  c.fillStyle = accent; c.fillRect(40, 0, 3, 128); c.fillRect(85, 0, 3, 128);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

/** Reflexo de céu analítico quando a cena não tem mapa de ambiente (resina sempre parece resina). */
function addSkyReflection(material, strength = 1) {
  material.customProgramCacheKey = () => 'mh-board-' + strength;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
	#ifndef USE_ENVMAP
	{
		vec3 mhV = normalize( vViewPosition );
		vec3 mhR = inverseTransformDirection( reflect( - mhV, normal ), viewMatrix );
		float mhF = 0.04 + 0.96 * pow( 1.0 - saturate( dot( normal, mhV ) ), 5.0 );
		vec3 mhSky = mix( vec3( 0.62, 0.76, 0.9 ), vec3( 0.2, 0.42, 0.8 ), pow( saturate( mhR.y ), 0.5 ) );
		mhSky = mix( vec3( 0.05, 0.17, 0.2 ), mhSky, smoothstep( -0.08, 0.06, mhR.y ) );
		reflectedLight.indirectSpecular += mhSky * mhF * ${strength.toFixed(2)};
	}
	#endif`);
  };
  return material;
}

export class Board {
  /**
   * @param {{model?: string, colors?: {deck?:string, rail?:string, accent?:string}, size?: string|number}} [opts]
   */
  constructor(opts = {}) {
    this.group = new THREE.Group();
    this.group.name = 'prancha';
    this.opts = { model: 'shortboard', ...opts, colors: { deck: '#f4f1ea', rail: '#f4f1ea', accent: '#ff5a36', ...(opts.colors || {}) } };
    this._build();
  }

  _build() {
    const o = this.opts;
    const base = BOARD_MODELS[o.model] || BOARD_MODELS.shortboard;
    const P = { ...base };
    const len = typeof o.size === 'number' ? o.size : parseBoardSize(o.size);
    if (len > 1) { const k = len / P.length; P.length = len; P.width *= 0.9 + 0.1 * k; }   // tamanho pedido: estica mantendo a família
    const S = shape(P);
    this.params = P; this.shape = S; this.model = o.model;
    this.length = P.length; this.width = P.width;
    this._disposables = [];
    this._builtKey = this._key();
    const own = (x) => { this._disposables.push(x); return x; };
    const art = own(paintArt(o.colors, P, S));
    const hullMat = own(addSkyReflection(new THREE.MeshPhysicalMaterial({ map: art, roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.07 }), 1));
    const hull = new THREE.Mesh(own(buildHull(P, S)), hullMat);
    hull.castShadow = true; hull.name = 'casco';
    this.group.add(hull);
    // deck antiderrapante
    const padMat = own(new THREE.MeshStandardMaterial({ map: own(padTexture(o.colors.accent)), roughness: 0.92, metalness: 0 }));
    const pad = new THREE.Mesh(own(padGeometry(P, S)), padMat);
    pad.name = 'deck antiderrapante';
    this.group.add(pad);
    // quilhas
    const finMat = own(addSkyReflection(new THREE.MeshPhysicalMaterial({ color: new THREE.Color(o.colors.accent).lerp(new THREE.Color('#101418'), 0.55), roughness: 0.22, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.1, side: THREE.DoubleSide }), 0.7));
    const addFin = (geo, t, uSide, cant, toe) => {
      const f = new THREE.Mesh(geo, finMat);
      const x = uSide * S.half(t) * 0.86;
      f.position.set(x, S.rocker(t) + 0.002, S.zOf(t));
      f.rotation.set(0, -uSide * toe, uSide * cant, 'ZYX');
      f.castShadow = true; f.name = 'quilha';
      this.group.add(f);
    };
    if (P.fins === 'thruster') {
      const side = own(finGeometry(4.4 * IN, 4.6 * IN, 3.3 * IN, 0.007)), center = own(finGeometry(4.3 * IN, 4.5 * IN, 3.2 * IN, 0.007));
      const tS = (11.2 * IN) / P.length, tC = (3.6 * IN) / P.length;
      addFin(side, tS, 1, 0.11, 0.05); addFin(side, tS, -1, 0.11, 0.05); addFin(center, tC, 0, 0, 0);
    } else if (P.fins === 'keel') {
      const keel = own(finGeometry(6.6 * IN, 4.9 * IN, 2.6 * IN, 0.008)), trailer = own(finGeometry(3.0 * IN, 2.6 * IN, 1.8 * IN, 0.005));
      const tS = (9.5 * IN) / P.length + P.notch * 0.5;
      addFin(keel, tS, 1, 0.07, 0.03); addFin(keel, tS, -1, 0.07, 0.03); addFin(trailer, P.notch + (3.0 * IN) / P.length, 0, 0, 0);
    } else {
      const big = own(finGeometry(6.5 * IN, 9.2 * IN, 6.6 * IN, 0.011)), bite = own(finGeometry(3.4 * IN, 3.5 * IN, 2.5 * IN, 0.006));
      const tC = (8 * IN) / P.length, tS = (14 * IN) / P.length;
      addFin(big, tC, 0, 0, 0); addFin(bite, tS, 1, 0.09, 0.04); addFin(bite, tS, -1, 0.09, 0.04);
    }
    // copinho do leash
    const tPlug = P.notch ? P.notch + 0.045 : 0.03;
    this.leashPlug = new THREE.Vector3(0, S.deckY(tPlug, 0) + 0.004, S.zOf(tPlug));
    const plug = new THREE.Mesh(own(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 10)), own(new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6 })));
    plug.position.copy(this.leashPlug); plug.position.y -= 0.003;
    this.group.add(plug);
    // base: posição dos pés ao longo da prancha (centro da base na origem)
    const stanceLen = P.stance;
    this.standZ = 0;
    this.footZ = { back: -stanceLen * 0.5, front: stanceLen * 0.5 };
    this.tailZ = S.zOf(0); this.noseZ = S.zOf(1);
  }

  /** t (0 rabeta … 1 bico) a partir de z local */
  tOf(z) { return Math.max(0.001, Math.min(0.999, z / this.length + this.params.stand)); }
  /** altura do deck no ponto (x, z) locais */
  deckY(x, z) { const t = this.tOf(z); const hw = this.shape.half(t); return this.shape.deckY(t, hw > 1e-4 ? Math.max(-1, Math.min(1, x / hw)) : 0); }
  /** meia largura em z */
  halfWidth(z) { return this.shape.half(this.tOf(z)); }
  /** ponto da borda (para grabs): lado = +1 esquerda (+X), −1 direita */
  railPoint(z, side, out = new THREE.Vector3()) { const t = this.tOf(z); return out.set(side * this.shape.half(t), this.shape.rocker(t) + this.shape.thick(t) * 0.42, z); }

  setColors(colors) { this.opts.colors = { ...this.opts.colors, ...colors }; this.sync(); }
  setModel(model, size) { this.opts.model = model; if (size !== undefined) this.opts.size = size; this.sync(); }
  /** Tudo de que a prancha construída depende: modelo, tamanho e cores (em ordem estável). */
  _key() { const o = this.opts, c = o.colors || {}; return JSON.stringify([o.model, o.size, Object.keys(c).sort().map((k) => [k, c[k]])]); }
  /** Reconstrói só se `opts` mudou desde a última construção (arte de 512×1024, materiais e geometria). @returns {boolean} reconstruiu? */
  sync() { if (this._key() === this._builtKey) return false; this.rebuild(); return true; }
  rebuild() { this.disposeMeshes(); this._build(); }
  disposeMeshes() { for (const d of this._disposables) d.dispose(); this._disposables = []; this.group.clear(); }
  dispose() { this.disposeMeshes(); }
}
