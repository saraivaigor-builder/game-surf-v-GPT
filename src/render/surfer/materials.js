// Materiais do surfista: pele, tecido (lycra, bermuda, neoprene), cabelo e olhos.
// Todos partem do MeshStandardMaterial (luzes, sombras, névoa e ambiente da cena continuam valendo)
// e recebem trechos próprios por onBeforeCompile: luz envolvente e contraluz na pele, brilho de
// pele molhada, oclusão pintada por vértice, fios de cabelo, íris procedural.
import * as THREE from 'three';

const HEAD = /* glsl */`
uniform float uWet;
uniform vec3 uTintA;
uniform vec3 uTintB;
uniform vec4 uMh;
varying vec4 vPaint;
varying vec3 vBindPos;
varying vec3 vBindN;
varying vec2 vMhUv;
#ifdef MH_HAIR
varying vec3 vHairT;
#endif
float mhHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float mhNoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(mhHash(i), mhHash(i + vec3(1,0,0)), f.x), mix(mhHash(i + vec3(0,1,0)), mhHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(mhHash(i + vec3(0,0,1)), mhHash(i + vec3(1,0,1)), f.x), mix(mhHash(i + vec3(0,1,1)), mhHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 mhBump(vec3 surfPos, vec3 n, float h){
  vec3 dpdx = dFdx(surfPos), dpdy = dFdy(surfPos);
  float dhdx = dFdx(h), dhdy = dFdy(h);
  vec3 r1 = cross(dpdy, n), r2 = cross(n, dpdx);
  float det = dot(dpdx, r1);
  vec3 g = sign(det) * (dhdx * r1 + dhdy * r2);
  return normalize(abs(det) * n - g);
}
`;

// substitui a última linha de RE_Direct_Physical: difuso com luz envolvente (pele) e brilho de fio (cabelo)
const DIRECT_LINE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
const DIRECT_NEW = /* glsl */`
	#if defined( MH_SKIN )
		float mhNdl = dot( geometryNormal, directLight.direction );
		vec3 mhW = vec3( 0.46, 0.2, 0.13 ) * uMh.x;
		vec3 mhIrr = saturate( ( mhNdl + mhW ) / ( 1.0 + mhW ) ) * directLight.color;
		float mhRim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
		float mhBack = saturate( dot( - directLight.direction, geometryViewDir ) * 0.5 + 0.5 );
		mhIrr += directLight.color * vec3( 1.0, 0.5, 0.36 ) * ( mhRim * mhBack * uMh.y * saturate( mhNdl + 0.6 ) );
		reflectedLight.directDiffuse += mhIrr * diffuseBRDF * ( 1.0 - F );
	#elif defined( MH_HAIR )
		reflectedLight.directDiffuse += ( irradiance * 0.75 + 0.25 * directLight.color * saturate( dot( geometryNormal, directLight.direction ) * 0.5 + 0.5 ) ) * diffuseBRDF;
		vec3 mhT = normalize( vHairT + geometryNormal * ( mhNoise( vBindPos * vec3( 420.0, 60.0, 420.0 ) ) - 0.5 ) * 0.5 );
		float mhTH = dot( mhT, halfDir );
		float mhSpec = pow( sqrt( max( 0.0, 1.0 - mhTH * mhTH ) ), 110.0 );
		reflectedLight.directSpecular += directLight.color * uTintB * ( mhSpec * 0.11 * saturate( dot( geometryNormal, directLight.direction ) + 0.2 ) * ( 1.0 - 0.8 * vPaint.a ) );
	#else
		reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
	#endif
`;

const COLOR = /* glsl */`
#if defined( MH_SKIN )
	{
		float tone = mhNoise( vBindPos * 46.0 );
		float sun = smoothstep( 0.15, 0.95, vBindN.y );
		vec3 c = diffuseColor.rgb;
		c *= 1.0 + 0.07 * ( tone - 0.5 );
		c = mix( c, c * vec3( 0.9, 0.8, 0.76 ), sun * 0.45 );
		c = mix( c, c * uTintA, vPaint.r * 0.85 );
		c = mix( c, c * vec3( 0.7, 0.52, 0.48 ), vPaint.b * 0.75 );
		float strands = mhNoise( vBindPos * vec3( 900.0, 160.0, 300.0 ) );
		c = mix( c, uTintB, vPaint.g * ( 0.55 + 0.45 * strands ) * uMh.w );
		diffuseColor.rgb = c;
	}
#elif defined( MH_CLOTH )
	{
		float weave = mhNoise( vBindPos * 240.0 );
		float patch_ = mhNoise( vBindPos * 9.0 + 3.1 );
		vec3 c = diffuseColor.rgb;
		float stripe = smoothstep( 0.72, 0.8, abs( vBindN.x ) ) * uMh.z;
		c = mix( c, uTintA, stripe );
		c *= 0.94 + 0.08 * weave;
		c *= mix( 1.0, 0.62 + 0.2 * patch_, uWet * 0.8 );
		c *= 1.0 - 0.3 * ( smoothstep( 0.0, 0.1, vPaint.r ) - smoothstep( 0.1, 0.22, vPaint.r ) ) * uMh.y;
		diffuseColor.rgb = c;
	}
#elif defined( MH_HAIR )
	{
		vec3 d = normalize( vBindPos - uTintA );
		float az = atan( d.x, d.z );
		float streak = mhNoise( vec3( az * 46.0, d.y * 5.0, 1.7 ) );
		float fine = mhNoise( vec3( az * 170.0, d.y * 9.0, 7.1 ) );
		float curl = mhNoise( vBindPos * 95.0 ) * 0.6 + mhNoise( vBindPos * 210.0 ) * 0.4;
		streak = mix( streak, curl, vPaint.a ); fine = mix( fine, curl, vPaint.a );
		float edge = vPaint.r;
		if ( edge < 0.42 * streak + 0.2 * fine + 0.02 ) discard;
		diffuseColor.rgb *= ( 0.55 + 0.7 * streak ) * ( 0.8 + 0.4 * fine ) * mix( 0.55, 1.0, vPaint.g );
		diffuseColor.rgb *= mix( 1.0, 0.75, uWet * 0.6 );
	}
#elif defined( MH_EYE )
	{
		vec2 e = vMhUv - 0.5;
		float r = length( e ) * 2.0;
		float a = atan( e.y, e.x );
		float fib = mhNoise( vec3( a * 14.0, r * 9.0, 2.0 ) );
		vec3 iris = uTintA * ( 0.55 + 0.8 * fib ) * mix( 1.25, 0.55, smoothstep( 0.2, 0.47, r ) );
		vec3 sclera = vec3( 1.0, 0.97, 0.93 ) * ( 1.0 - 0.4 * smoothstep( 0.7, 1.05, r ) );
		vec3 c = mix( iris, sclera, smoothstep( 0.44, 0.5, r ) );
		c = mix( c, c * 0.25, smoothstep( 0.37, 0.47, r ) * ( 1.0 - smoothstep( 0.47, 0.53, r ) ) );
		c = mix( vec3( 0.012 ), c, smoothstep( 0.15, 0.19, r ) );
		diffuseColor.rgb = c;
	}
#endif
`;

const ROUGH = /* glsl */`
#if defined( MH_SKIN )
	{
		float wp = mhNoise( vBindPos * 17.0 + 11.0 );
		float wet = uWet * ( 0.55 + 0.45 * smoothstep( 0.25, 0.7, wp ) );
		roughnessFactor = mix( roughnessFactor, uMh.z, wet );
		roughnessFactor = mix( roughnessFactor, 0.3, vPaint.r * 0.7 );
	}
#elif defined( MH_CLOTH )
	roughnessFactor = mix( roughnessFactor, roughnessFactor * 0.8, uWet );
#elif defined( MH_HAIR )
	roughnessFactor = mix( roughnessFactor, 0.32, uWet * 0.7 );
#endif
`;

const NORMAL = /* glsl */`
#if defined( MH_CLOTH )
	{
		float h = ( mhNoise( vBindPos * vec3( 34.0, 13.0, 34.0 ) ) + 0.5 * mhNoise( vBindPos * vec3( 70.0, 30.0, 70.0 ) ) ) * uMh.x * ( 0.35 + 0.65 * vPaint.b );
		normal = mhBump( - vViewPosition, normal, h );
	}
#endif
`;

const AO = /* glsl */`
#if defined( MH_SKIN ) || defined( MH_CLOTH ) || defined( MH_HAIR )
	{
		#ifdef MH_SKIN
			float mhAo = vPaint.a;
		#else
			float mhAo = vPaint.g;
		#endif
		float soft = mix( 1.0, mhAo, 0.9 );
		reflectedLight.indirectDiffuse *= soft;
		reflectedLight.indirectSpecular *= soft * soft;
		#ifdef MH_HAIR
			reflectedLight.indirectSpecular *= 0.25;
		#endif
		reflectedLight.directDiffuse *= mix( 1.0, mhAo, 0.4 );
		reflectedLight.directSpecular *= mix( 1.0, mhAo, 0.7 );
	}
#endif
`;

let warned = false;
function patch(material, kind, uniforms) {
  material.userData.uniforms = uniforms;
  material.defines = { ...(material.defines || {}), ['MH_' + kind]: '' };
  material.customProgramCacheKey = () => 'mh-' + kind;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    let vs = shader.vertexShader, fs = shader.fragmentShader;
    vs = vs.replace('#include <common>', `#include <common>
attribute vec4 paint;
varying vec4 vPaint; varying vec3 vBindPos; varying vec3 vBindN; varying vec2 vMhUv;
#ifdef MH_HAIR
varying vec3 vHairT;
#endif`);
    vs = vs.replace('#include <skinnormal_vertex>', `
#ifdef MH_HAIR
	vec3 mhFlow = vec3( 0.0, -1.0, -0.35 );
	vec3 mhTan = mhFlow - dot( mhFlow, objectNormal ) * objectNormal;
#endif
#include <skinnormal_vertex>
#ifdef MH_HAIR
	#ifdef USE_SKINNING
		mhTan = ( skinMatrix * vec4( mhTan, 0.0 ) ).xyz;
	#endif
	vHairT = normalize( normalMatrix * mhTan );
#endif`);
    vs = vs.replace('#include <begin_vertex>', `#include <begin_vertex>
	vPaint = paint; vBindPos = position; vBindN = normal; vMhUv = uv;`);
    const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
    if (chunk.includes(DIRECT_LINE)) fs = fs.replace('#include <lights_physical_pars_fragment>', chunk.replace(DIRECT_LINE, DIRECT_NEW));
    else if (!warned) { warned = true; console.warn('[surfer] trecho de iluminação não encontrado nesta versão do three: pele sem luz envolvente'); }
    fs = fs.replace('#include <common>', '#include <common>\n' + HEAD);
    fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\n' + COLOR);
    fs = fs.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + ROUGH);
    fs = fs.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + NORMAL);
    fs = fs.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + AO);
    shader.vertexShader = vs; shader.fragmentShader = fs;
  };
  return material;
}

const U = (v) => ({ value: v });
const col = (c) => new THREE.Color(c);

/** Pele: luz envolvente avermelhada no terminador, contraluz, brilho molhado, lábios/sobrancelhas pintados. */
export function makeSkinMaterial({ skin = '#a8714a', brow = '#1a120c', wet = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: col(skin), roughness: 0.62, metalness: 0 });
  // uMh: x = envolvência, y = contraluz, z = rugosidade molhada, w = força da sobrancelha
  return patch(m, 'SKIN', { uWet: U(wet), uTintA: U(new THREE.Color(0.86, 0.5, 0.5)), uTintB: U(col(brow)), uMh: U(new THREE.Vector4(1, 0.55, 0.27, 0.92)) });
}

/** Tecido: lycra (justa, brilho leve), bermuda (trama, faixa lateral, rugas), neoprene (fosco escuro). */
export function makeClothMaterial({ color = '#e53935', accent = null, kind = 'lycra', wet = 1 } = {}) {
  const P = {
    lycra: { rough: 0.56, wrinkle: 0.0016, hem: 0.5 },
    boardshort: { rough: 0.78, wrinkle: 0.0045, hem: 1 },
    neoprene: { rough: 0.5, wrinkle: 0.0006, hem: 0.9 },
    top: { rough: 0.6, wrinkle: 0.0006, hem: 0.6 },
  }[kind] || { rough: 0.7, wrinkle: 0.002, hem: 0.5 };
  const m = new THREE.MeshStandardMaterial({ color: col(color), roughness: P.rough, metalness: 0, side: THREE.DoubleSide });
  // uMh: x = altura das rugas (m), y = costura da barra, z = faixa lateral ligada
  return patch(m, 'CLOTH', { uWet: U(wet), uTintA: U(col(accent || color)), uTintB: U(col('#000')), uMh: U(new THREE.Vector4(P.wrinkle, P.hem, accent ? 1 : 0, 0)) });
}

/** Cabelo: casca com fios (ruído esticado), borda erodida e brilho anisotrópico ao longo do fio. */
export function makeHairMaterial({ color = '#1c1410', skull = [0, 1.6, 0], wet = 1 } = {}) {
  const c = col(color);
  const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
  const hi = c.clone().lerp(new THREE.Color(1, 0.93, 0.8), 0.45);
  return patch(m, 'HAIR', { uWet: U(wet), uTintA: U(new THREE.Vector3(skull[0], skull[1], skull[2])), uTintB: U(hi), uMh: U(new THREE.Vector4(0, 0, 0, 0)) });
}

/** Olhos: esclera, íris com fibras, limbo escuro e pupila, tudo procedural no plano do olhar. */
export function makeEyeMaterial({ iris = '#4a2f1b' } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0 });
  return patch(m, 'EYE', { uWet: U(1), uTintA: U(col(iris)), uTintB: U(col('#000')), uMh: U(new THREE.Vector4(0, 0, 0, 0)) });
}

/** Troca cores/umidade sem recompilar. */
export function setMaterialLook(material, { color, accent, wet, brow } = {}) {
  const u = material.userData.uniforms;
  if (color != null) material.color.set(color);
  if (!u) return;
  if (wet != null) u.uWet.value = wet;
  if (accent != null && material.defines.MH_CLOTH != null) { u.uTintA.value.set(accent); u.uMh.value.z = 1; }
  if (brow != null && material.defines.MH_SKIN != null) u.uTintB.value.set(brow);
  if (color != null && material.defines.MH_HAIR != null) u.uTintB.value.copy(material.color).lerp(new THREE.Color(1, 0.93, 0.8), 0.45);
}
