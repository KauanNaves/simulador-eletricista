// Materiais compartilhados da obra e dos moveis (um objeto so, criado uma vez).
// Superficies da obra usam texturas PBR procedurais (cor + normal + ORM) e um "AO falso" de canto:
// escurece perto do encontro parede-piso, parede-teto e parede-parede, calculado no shader pela
// posicao no mundo e pelos retangulos dos comodos (configurarAOCantos).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { texturaPBR, texturaCanvas } from './texturas.js';

const MAX_AREAS = 24;
// Aberturas das caixas chumbadas: a face da parede/laje some (discard) dentro da boca da caixa e o
// interior da caixa (pecas.js) aparece de verdade, com profundidade, sem CSG na parede.
export const MAX_ABERTURAS = 32;
const aoUniforms = {
  uAbertA: { value: Array.from({ length: MAX_ABERTURAS }, () => new THREE.Vector4(0, -99, 0, 0)) },
  uAbertB: { value: Array.from({ length: MAX_ABERTURAS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uNAbert: { value: 0 },
  uAreasAO: { value: Array.from({ length: MAX_AREAS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uBordasAO: { value: Array.from({ length: MAX_AREAS }, () => new THREE.Vector4(1, 1, 1, 1)) },
  uNAreasAO: { value: 0 },
  uPeAO: { value: 2.7 },
  uForcaAO: { value: 0.5 },
};

/**
 * Informa ao AO de canto os comodos (cm) e o pe-direito (cm) da fase. Area com `bordas` (casa): so os lados
 * 'parede' escurecem (emenda de comodo em L e linha virtual nao).
 */
export function configurarAOCantos(fase) {
  const areas = fase.geometria.areas.slice(0, MAX_AREAS);
  const b = (v) => (v == null || v === 'parede' ? 1 : 0);
  areas.forEach((a, i) => {
    aoUniforms.uAreasAO.value[i].set(a.x / 100, a.z / 100, (a.x + a.larguraCm) / 100, (a.z + a.profundidadeCm) / 100);
    aoUniforms.uBordasAO.value[i].set(b(a.bordas?.x1), b(a.bordas?.z1), b(a.bordas?.x2), b(a.bordas?.z2));
  });
  aoUniforms.uNAreasAO.value = areas.length;
  aoUniforms.uPeAO.value = fase.peDireitoCm / 100;
}

/**
 * Bocas das caixas chumbadas (no maximo MAX_ABERTURAS). Cada uma: { centro: {x,y,z} em m (na face da
 * parede), eixo: 0 | 1 | 2 (eixo da normal: x, y, z), meiaU, meiaV (m; u = z/x/x e v = y/z/y conforme o
 * eixo), octogono: bool }. A face da parede dentro do retangulo (ou octogono) e a menos de 2 cm do plano some.
 */
export function definirAberturas(lista = []) {
  const n = Math.min(lista.length, MAX_ABERTURAS);
  for (let i = 0; i < n; i++) {
    const a = lista[i];
    aoUniforms.uAbertA.value[i].set(a.centro.x, a.centro.y, a.centro.z, a.octogono ? 1 : 0);
    aoUniforms.uAbertB.value[i].set(a.eixo, a.meiaU, a.meiaV, 0);
  }
  aoUniforms.uNAbert.value = n;
}

const GLSL_ABERTURAS = /* glsl */ `
uniform vec4 uAbertA[${MAX_ABERTURAS}];
uniform vec4 uAbertB[${MAX_ABERTURAS}];
uniform int uNAbert;
bool dentroDeAbertura(vec3 p) {
  for (int i = 0; i < ${MAX_ABERTURAS}; i++) {
    if (i >= uNAbert) break;
    vec4 a = uAbertA[i];
    vec4 b = uAbertB[i];
    vec3 d = p - a.xyz;
    float dn = b.x < 0.5 ? d.x : (b.x < 1.5 ? d.y : d.z);
    if (abs(dn) > 0.02) continue;
    vec2 q = abs(b.x < 0.5 ? d.zy : (b.x < 1.5 ? d.xz : d.xy));
    if (q.x < b.y && q.y < b.z && (a.w < 0.5 || q.x + q.y < b.y * 1.4142)) return true;
  }
  return false;
}
`;

const GLSL_AO = /* glsl */ `
uniform vec4 uAreasAO[${MAX_AREAS}];
uniform vec4 uBordasAO[${MAX_AREAS}];
uniform int uNAreasAO;
uniform float uPeAO;
uniform float uForcaAO;
varying vec3 vMundoAO;
varying vec3 vNormalAO;
float termoAO(float d, float w) { return 1.0 - w * uForcaAO * exp(-max(d, 0.0) / 0.2); }
float aoCantos(vec3 p, vec3 n) {
  vec3 an = abs(n);
  float ao = termoAO(p.y, 1.0 - an.y) * termoAO(uPeAO - p.y, 1.0 - an.y);
  for (int i = 0; i < ${MAX_AREAS}; i++) {
    if (i >= uNAreasAO) break;
    vec4 a = uAreasAO[i];
    if (p.x > a.x - 0.03 && p.x < a.z + 0.03 && p.z > a.y - 0.03 && p.z < a.w + 0.03) {
      vec4 b = uBordasAO[i];
      float dx = min(mix(9.0, p.x - a.x, b.x), mix(9.0, a.z - p.x, b.z));
      float dz = min(mix(9.0, p.z - a.y, b.y), mix(9.0, a.w - p.z, b.w));
      ao *= termoAO(dx, 1.0 - an.x) * termoAO(dz, 1.0 - an.z);
      break;
    }
  }
  return ao;
}
`;

function comAOCantos(m) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, aoUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundoAO;\nvarying vec3 vNormalAO;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMundoAO = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvNormalAO = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL_AO + GLSL_ABERTURAS)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (dentroDeAbertura(vMundoAO)) discard;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float aoC = aoCantos(vMundoAO, normalize(vNormalAO)); reflectedLight.indirectDiffuse *= aoC; reflectedLight.directDiffuse *= mix(1.0, aoC, 0.5); reflectedLight.indirectSpecular *= aoC; }');
  };
  m.customProgramCacheKey = () => 'ao-cantos';
  return m;
}

/** Material PBR com textura procedural (UV em metros). Sem DOM (testes), so a cor. */
function pbr(tipo, extra = {}, aoCanto = false) {
  const t = texturaPBR(tipo);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...extra });
  if (t) Object.assign(m, { map: t.map, normalMap: t.normalMap, aoMap: t.ormMap, roughnessMap: t.ormMap, aoMapIntensity: 0.9 });
  m.name = tipo;
  return aoCanto ? comAOCantos(m) : m;
}

/** Soma um termo emissivo modulado pela cor da textura (luz difusa do ceu, so nas superficies de fora). */
function diurno(m, forca) {
  m.emissive = new THREE.Color(0xd8dde4);
  m.emissiveIntensity = forca;
  if (m.map) m.emissiveMap = m.map;
  return m;
}

const std = (color, roughness, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

// Sombra de contato: retangulo arredondado com borda esfumada (alfa).
function texturaSombra() {
  return texturaCanvas(64, 64, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = Math.max(0, Math.abs(x + 0.5 - w / 2) - w * 0.22) / (w * 0.28);
        const dy = Math.max(0, Math.abs(y + 0.5 - h / 2) - h * 0.22) / (h * 0.28);
        const d = Math.min(1, Math.hypot(dx, dy));
        const i = (y * w + x) * 4;
        img.data[i + 3] = 255 * Math.pow(1 - d, 1.6);
      }
    }
    ctx.putImageData(img, 0, 0);
  }, false);
}

// Rotulo generico do saco de cimento (sem marca).
function texturaSaco() {
  return texturaCanvas(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b9b2a2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#8a2a20';
    ctx.fillRect(0, 0, w, 26);
    ctx.fillRect(0, h - 18, w, 18);
    ctx.fillStyle = '#f4efe4';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CIMENTO', w / 2, 20);
    ctx.fillStyle = '#2b2b2b';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('CP II-E-32', w / 2, 72);
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('50 kg', w / 2, 100);
  });
}

let materiais = null;

export function criarMateriais() {
  if (materiais) return materiais;
  const sombra = texturaSombra();
  const rotulo = texturaSaco();
  materiais = {
    // ---- obra (com AO de canto) ----
    reboco: pbr('reboco', {}, true),
    chapisco: pbr('chapisco', {}, true),
    bloco: pbr('bloco', {}, true),
    concreto: pbr('concreto', {}, true),
    contrapiso: pbr('contrapiso', {}, true),
    // Casa: faces de fora e terreno com "luz do dia" falsa (emissivo pela propria textura): um sol de
    // verdade iluminaria tambem o lado de dentro das paredes (sem sombra no celular).
    terreno: diurno(pbr('contrapiso', { color: 0x9c8a72 }, true), 0.55),
    fachada: diurno(pbr('bloco', {}, true), 0.45),
    azulejo: pbr('azulejo', { envMapIntensity: 0.5 }, true),
    porcelanato: pbr('porcelanato', { envMapIntensity: 0.35 }, true),
    // Topo da parede cortada: so aparece na planta baixa.
    corte: new THREE.MeshBasicMaterial({ color: 0x2b2d31 }),
    // ---- acabamentos e moveis ----
    granito: pbr('granito', { envMapIntensity: 0.6 }),
    madeira: pbr('madeira'),
    madeiraEscura: pbr('madeira', { color: 0x8a6a55 }),
    tecido: pbr('tecido', { color: 0x6f7378 }),
    tecidoCama: pbr('tecido', { color: 0xd9d3c7 }),
    tecidoColcha: pbr('tecido', { color: 0x5b6f8a }),
    louca: std(0xf3f2ee, 0.12, 0, { envMapIntensity: 0.8 }),
    metalCromado: std(0xd4d7db, 0.12, 1, { envMapIntensity: 1 }),
    aluminio: std(0xb9bcc0, 0.38, 1, { envMapIntensity: 0.8 }),
    inox: std(0xc2c4c6, 0.3, 1, { envMapIntensity: 0.9 }),
    suporte: std(0x8a8e93, 0.45, 0.5, { envMapIntensity: 0.6 }),
    esmalteBranco: std(0xeeeeea, 0.3, 0, { envMapIntensity: 0.6 }),
    mdfBranco: std(0xe8e6e1, 0.55),
    mdfCinza: std(0x9a9894, 0.55),
    plasticoBranco: std(0xf4f3ef, 0.35),
    plasticoPreto: std(0x1e1f21, 0.45),
    borracha: std(0x2a2a2a, 0.85),
    ferroFundido: std(0x232323, 0.6, 0.5),
    vidroPreto: std(0x0d0e10, 0.08, 0, { envMapIntensity: 0.9 }),
    telaTV: std(0x050607, 0.12, 0, { envMapIntensity: 0.7 }),
    vidro: std(0xdfeeee, 0.04, 0, { transparent: true, opacity: 0.14, envMapIntensity: 0.5, depthWrite: false, side: THREE.DoubleSide }),
    vidroFosco: std(0xe8eef0, 0.55, 0, { transparent: true, opacity: 0.7, envMapIntensity: 0.6 }),
    tanque: std(0xe2e0da, 0.5),
    baldePreto: std(0x1c1c1c, 0.6),
    papelSaco: std(0xb9b2a2, 0.95),
    papelSacoRotulo: new THREE.MeshStandardMaterial({ map: rotulo, roughness: 0.95 }),
    lampadaAcesa: new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffe2a8, emissiveIntensity: 3, roughness: 0.3 }),
    fio: std(0x161616, 0.55),
    sombra: new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: sombra, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    // ---- quadro e detalhes antigos ----
    quadroCaixa: std(0xd8dadb, 0.5, 0.35),
    quadroTampa: std(0xe9eaea, 0.4, 0.3),
    escuro: std(0x2a2a2a, 0.6),
    visor: std(0x45494f, 0.2, 0.1),
    ralo: std(0xa7adb1, 0.3, 0.8),
    jogador: new THREE.MeshBasicMaterial({ color: 0xf2b705 }),
    cota: new THREE.LineBasicMaterial({ color: 0x1d4ed8 }),
  };
  // Alias antigo (box).
  materiais.impermeabilizado = materiais.azulejo;
  return materiais;
}

let ambiente = null;
/** Mapa de ambiente ja gerado (ou null antes de definirAmbiente / fora do navegador): pecas.js usa nos metais. */
export const obterAmbiente = () => ambiente;
/** Mapa de ambiente (reflexo de sala generica) so nos materiais que refletem. Chamar uma vez com o renderer. */
export function definirAmbiente(renderer) {
  const m = criarMateriais();
  if (!ambiente) {
    const pm = new THREE.PMREMGenerator(renderer);
    ambiente = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
  }
  for (const k of ['suporte', 'louca', 'metalCromado', 'aluminio', 'inox', 'esmalteBranco', 'vidroPreto', 'telaTV', 'vidro', 'granito', 'azulejo', 'porcelanato']) {
    m[k].envMap = ambiente;
    m[k].needsUpdate = true;
  }
}
