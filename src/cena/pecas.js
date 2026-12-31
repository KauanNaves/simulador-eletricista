// Pecas eletricas 3D em escala real, reutilizaveis pelo close (montagem), pelo teste e pelo catalogo.
//
// Convencoes (como moveis.js):
// - Parametros e medidas internas em cm; o objeto devolvido esta em metros (1 unidade = 1 m).
// - Cada peca e um THREE.Group: malhas fixas fundidas por material (geometria em cache por tipo+parametros:
//   duas pecas iguais compartilham a geometria) + "partes" animaveis (alavanca, parafusos, tecla, porta...).
// - userData = { tipo, params, bornes, partes, larguraModulos?, ... }.
//   bornes[nome] = { pos: Vector3 (m, no espaco local da peca), dir: Vector3 (unitario: para onde o fio sai do
//   borne), parafuso: nome da parte do parafuso (ou null) }. Para o mundo: peca.localToWorld(borne.pos.clone()).
// - Frente sempre para +z. Origens:
//   * Trilho DIN, disjuntor, DR, DPS: origem no plano de fixacao, no meio. Os aparelhos ficam com o fundo em
//     z = 0 e encaixam no trilho em z = TRILHO_ALTURA_CM (use posicaoNoTrilho).
//   * Caixa de embutir, suporte, espelho: origem no centro da boca da caixa, na face da parede (z = 0); a caixa vai
//     para -z (dentro da parede), suporte e espelho ficam em z > 0. suporte.userData.posicoes ja trazem a altura
//     (z = Z_FRENTE_MODULO_CM) em que a frente do modulo fica.
//   * Modulos (tomada, interruptor): origem no centro da FRENTE do modulo; bornes atras em z = -20 mm.
//   * Quadro: userData.referencia e o referencial do modelo (src/jogo/montagem.js): origem na ponta esquerda do
//     trilho (posicao 0 dos 12 modulos), x para a direita, y para cima, mm -> m. Polo k do aparelho na posicao p em
//     x = (p + k - 0,5) * 18 mm; entrada y = +40 mm, saida y = -40 mm; geral (2P) de x = -42 a -6 mm
//     (POSICAO_GERAL); barra de neutro em y = -110 mm e de terra em y = -140 mm, furo n em x = 15 + (n - 1) * 14 mm.
//   * Barramento: origem no meio da base (encosta no fundo do quadro). Quadro: centro do fundo (na parede).
//   * Bocal: origem na base (parede/laje). Ponta de fio e ferramentas: origem na ponta, corpo para +z... (ver cada uma).
// - Nomes dos bornes (iguais ao contrato docs/MONTAGEM.md): tomada F, N, PE; interruptor simples L, R; paralelo C,
//   R1, R2; bocal F (alias R) e N; disjuntor/DR/DPS 'in' e 'out' (1 polo) ou 'in:1', 'in:2', 'out:1', 'out:2';
//   DPS 'in' e 'pe'; barramento '1'..'n' (furos numerados da esquerda para a direita).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import regras from '../../regras/regras.json';
import { CORES_FIO } from '../jogo/fios.js';
import { obterAmbiente } from './materiais.js';

const CM = 0.01;
const PI = Math.PI;

/** Cor da caixinha de embutir (amarela, tipo Tigre). Trocar aqui troca em todo o jogo. */
export const COR_CAIXA = 0xf2b705;
/** Largura de um modulo DIN (cm). */
export const MODULO_DIN_CM = 1.8;
/** Altura do perfil do trilho DIN 35 mm (cm): o fundo dos aparelhos fica nesta altura. */
export const TRILHO_ALTURA_CM = 0.75;

/** Boca, profundidade e fixacao de cada caixa (cm). */
export const DIMENSOES_CAIXA = {
  '4x2': { largura: 5.0, altura: 9.6, parede: 0.28, profundidade: 5.0, octogono: false, parafusos: [[0, 4.3], [0, -4.3]], remendo: [12.5, 17.5] },
  '4x4': { largura: 9.6, altura: 9.6, parede: 0.3, profundidade: 5.0, octogono: false, parafusos: [[0, 4.3], [0, -4.3]], remendo: [17.5, 17.5] },
  // Rodada 32: caixa de passagem (so emendas e conduites; fecha com tampa cega).
  '20x20': { largura: 20, altura: 20, parede: 0.35, profundidade: 8.0, octogono: false, parafusos: [[-8.6, 9.2], [8.6, 9.2], [-8.6, -9.2], [8.6, -9.2]], remendo: [28, 28] },
  octogonal: { largura: 9.7, altura: 9.7, parede: 0.3, profundidade: 5.0, octogono: true, parafusos: [[0, 3.8], [0, -3.8]], remendo: [18, 18] },
};

// ---------------- materiais (um conjunto so) ----------------
let mats = null;
function M() {
  if (mats) return mats;
  const env = obterAmbiente();
  const std = (color, roughness, metalness = 0, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env, envMapIntensity: metalness > 0.5 ? 1 : 0.45, ...extra });
  const caixa = new THREE.Color(COR_CAIXA);
  mats = {
    caixa: std(caixa, 0.55),
    caixaDentro: std(caixa.clone().multiplyScalar(0.72), 0.7),
    caixaFundo: std(caixa.clone().multiplyScalar(0.5), 0.8),
    furo: std(0x141414, 0.9),
    branco: std(0xf3f2ee, 0.38),
    brancoFosco: std(0xe6e5e0, 0.55),
    cinzaClaro: std(0xd6d6d2, 0.5),
    cinzaEscuro: std(0x34373b, 0.55),
    vinho: std(0x6b2f2b, 0.55), // isolacao do pente bifasico
    preto: std(0x1c1d20, 0.5),
    alavancaDR: std(0x3a6db0, 0.45),
    botaoTeste: std(0xf2c11a, 0.45),
    zincado: std(0xc4c7ca, 0.33, 0.9),
    parafuso: std(0xcfd2d5, 0.28, 1),
    latao: std(0xc9a24a, 0.32, 1),
    cobre: std(0xd07a3e, 0.3, 1),
    cobreFosco: std(0xd98247, 0.55, 0.15), // dentes do pente: metal puro fica preto sem reflexo
    terra: std(0x1f9a49, 0.45),
    neutro: std(0x2563c9, 0.45),
    janelaLigado: new THREE.MeshBasicMaterial({ color: 0xd8302a }),
    janelaDesligado: new THREE.MeshBasicMaterial({ color: 0x1f9a49 }),
    quadro: std(0xe9e9e6, 0.5),
    quadroDentro: std(0xd9d9d5, 0.6),
    vermelhoFerramenta: std(0xd2231b, 0.35),
    azulFerramenta: std(0x1f5fbf, 0.4),
    aco: std(0xbfc3c7, 0.25, 1),
    acoEscuro: std(0x505458, 0.35, 1),
    porcelana: std(0xf4f2ec, 0.2, 0, { envMapIntensity: 0.7 }),
    aluminioRosca: std(0xc7c9cb, 0.3, 1),
    vidroApagado: new THREE.MeshPhysicalMaterial({ color: 0xf4f1e8, roughness: 0.06, metalness: 0, transmission: 0, transparent: true, opacity: 0.42, envMap: env, envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false }),
    filamento: std(0x6b5a3a, 0.6),
    vidroAceso: new THREE.MeshStandardMaterial({ color: 0xfff6de, emissive: 0xffd79a, emissiveIntensity: 2.6, roughness: 0.25 }),
    // Rodada 12: conector de alavanca (corpo translucido, alavancas laranja) e fita isolante.
    conectorCorpo: std(0xdfe8ec, 0.22, 0, { transparent: true, opacity: 0.55, depthWrite: false }),
    laranja: std(0xf08a1c, 0.45),
    fita: std(0x141416, 0.62),
  };
  return mats;
}

// ---------------- primitivas (cm) ----------------
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
function T(geo, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = null } = {}) {
  _e.set(rx, ry, rz, 'XYZ');
  _q.setFromEuler(_e);
  _m4.compose(new THREE.Vector3(x, y, z), _q, s ? new THREE.Vector3(...s) : new THREE.Vector3(1, 1, 1));
  return geo.applyMatrix4(_m4);
}
const caixaG = (w, h, d, r = 0) => (r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.005, h / 2 - 0.005, d / 2 - 0.005)) : new THREE.BoxGeometry(w, h, d));
/** Cilindro com eixo em z (de z = 0 a z = h). */
const cilZ = (r, h, seg = 16, r2 = r) => new THREE.CylinderGeometry(r2, r, h, seg).rotateX(PI / 2).translate(0, 0, h / 2);
const tornoZ = (perfil, seg = 24) => new THREE.LatheGeometry(perfil.map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(PI / 2);

/** Junta geometrias por material (fixas) e por parte (animaveis), tudo em cm. */
class Construtor {
  constructor() {
    this.fixas = new Map();
    this.partes = new Map(); // nome -> { pivo: [x,y,z], porMat: Map }
    this.bornes = {};
  }
  add(mat, geo) {
    if (!this.fixas.has(mat)) this.fixas.set(mat, []);
    this.fixas.get(mat).push(geo);
    return geo;
  }
  /** Caixa pelos extremos (cm). */
  cx(mat, [x1, x2], [y1, y2], [z1, z2], r = 0) {
    return this.add(mat, T(caixaG(x2 - x1, y2 - y1, z2 - z1, r), (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2));
  }
  /** Parte animavel: geometrias relativas ao pivo (cm). Devolve { add, cx } da parte. */
  parte(nome, pivo = [0, 0, 0]) {
    const p = { pivo, porMat: new Map() };
    this.partes.set(nome, p);
    const add = (mat, geo) => {
      if (!p.porMat.has(mat)) p.porMat.set(mat, []);
      p.porMat.get(mat).push(geo);
      return geo;
    };
    return { add, cx: (mat, [x1, x2], [y1, y2], [z1, z2], r = 0) => add(mat, T(caixaG(x2 - x1, y2 - y1, z2 - z1, r), (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2)) };
  }
  /** Parafuso de borne (parte): cabeca com fenda em cruz, voltada para `normal` ('+z' padrao). */
  parafuso(nome, [x, y, z], { raio = 0.3, normal = '+z', mat = 'parafuso' } = {}) {
    const p = this.parte(nome, [x, y, z]);
    this.partes.get(nome).sentido = normal === '-z' ? -1 : 1;
    const mm = M();
    const g = [cilZ(raio, 0.22, 14), T(new THREE.SphereGeometry(raio * 0.98, 14, 6, 0, PI * 2, 0, PI / 2).rotateX(PI / 2), 0, 0, 0.22, { s: [1, 1, 0.35] })];
    const fendas = [caixaG(raio * 2.05, raio * 0.28, 0.2), caixaG(raio * 0.28, raio * 2.05, 0.2)].map((f) => T(f, 0, 0, 0.3));
    const girar = (geo) => (normal === '-z' ? geo.rotateY(PI) : normal === '+y' ? geo.rotateX(-PI / 2) : normal === '-y' ? geo.rotateX(PI / 2) : geo);
    for (const geo of g) p.add(mm[mat], girar(geo));
    for (const f of fendas) p.add(mm.preto, girar(f));
    return nome;
  }
  borne(nome, pos, dir, parafuso = null) {
    this.bornes[nome] = { pos, dir, parafuso };
  }
  /** d: deslocamento (cm) aplicado a tudo (geometria fixa, pivos das partes e bornes). */
  fundir(d = null) {
    if (d) {
      for (const geos of this.fixas.values()) for (const g of geos) g.translate(...d);
      for (const p of this.partes.values()) p.pivo = p.pivo.map((v, i) => v + d[i]);
      for (const b of Object.values(this.bornes)) b.pos = b.pos.map((v, i) => v + d[i]);
    }
    const fixas = [];
    for (const [mat, geos] of this.fixas) fixas.push({ geo: fundirGeos(geos), mat });
    const partes = [];
    for (const [nome, { pivo, porMat }] of this.partes) {
      partes.push({ nome, sentido: this.partes.get(nome).sentido ?? 1, pivo: new THREE.Vector3(...pivo).multiplyScalar(CM), malhas: [...porMat].map(([mat, geos]) => ({ geo: fundirGeos(geos), mat })) });
    }
    const bornes = {};
    for (const [n, b] of Object.entries(this.bornes)) bornes[n] = { pos: new THREE.Vector3(...b.pos).multiplyScalar(CM), dir: new THREE.Vector3(...b.dir).normalize(), parafuso: b.parafuso };
    return { fixas, partes, bornes };
  }
}

function fundirGeos(geos) {
  const prontas = geos.map((g0) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g;
  });
  const geo = prontas.length === 1 ? prontas[0] : mergeGeometries(prontas, false);
  geo.scale(CM, CM, CM);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

const cache = new Map();

/**
 * Monta (ou pega do cache) a peca. construir(c, M, params) usa o Construtor e pode devolver
 * { extra: {...} (vai para userData; Vector3 em cm sao convertidos com cm()), apos(grupo) (por instancia) }.
 */
function peca(tipo, params, construir) {
  const chave = tipo + JSON.stringify(params);
  let item = cache.get(chave);
  if (!item) {
    const c = new Construtor();
    const ret = construir(c, M(), params) || {};
    item = { ...c.fundir(ret.deslocarCm), extra: ret.extra ?? {}, apos: ret.apos ?? null };
    cache.set(chave, item);
  }
  const g = new THREE.Group();
  g.name = tipo;
  for (const { geo, mat } of item.fixas) g.add(new THREE.Mesh(geo, mat));
  const partes = {};
  for (const { nome, pivo, malhas, sentido } of item.partes) {
    const pg = new THREE.Group();
    pg.name = nome;
    pg.position.copy(pivo);
    for (const { geo, mat } of malhas) pg.add(new THREE.Mesh(geo, mat));
    pg.userData.base = { pos: pivo.clone(), rot: new THREE.Euler() };
    pg.userData.sentido = sentido; // parafuso: +1 cabeca para +z, -1 para -z
    g.add(pg);
    partes[nome] = pg;
  }
  const bornes = {};
  for (const [n, b] of Object.entries(item.bornes)) bornes[n] = { nome: n, pos: b.pos.clone(), dir: b.dir.clone(), parafuso: b.parafuso };
  g.userData = { tipo, params: { ...params }, bornes, partes, ...structuredCloneExtra(item.extra) };
  item.apos?.(g);
  return g;
}
// Copia rasa do extra por instancia, clonando os Vector3 (inclusive dentro de listas e objetos).
const copiar = (v) => (v?.isVector3 ? v.clone() : Array.isArray(v) ? v.map(copiar) : v && typeof v === 'object' && v.constructor === Object ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copiar(x)])) : v);
const structuredCloneExtra = (o) => copiar(o);
const cm = (x, y, z) => new THREE.Vector3(x * CM, y * CM, z * CM);

// ---------------- texturas pequenas (canvas, em cache) ----------------
const temDom = typeof document !== 'undefined';
const texCache = new Map();
function texCanvas(chave, w, h, desenhar, cor = true) {
  if (!temDom) return null;
  if (texCache.has(chave)) return texCache.get(chave);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  desenhar(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (cor) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(chave, t);
  return t;
}
const matCache = new Map();
function matTexto(chave, linhas, { fundo = '#f6f5f1', cor = '#1b1d21', w = 256, h = 96, peso = 700 } = {}) {
  if (matCache.has(chave)) return matCache.get(chave);
  const t = texCanvas('txt:' + chave, w, h, (ctx) => {
    ctx.fillStyle = fundo;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = cor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const n = linhas.length;
    const tam = Math.min(h / (n * 1.15), (w / Math.max(...linhas.map((l) => l.length), 1)) * 1.6);
    ctx.font = `${peso} ${tam}px system-ui, "Segoe UI", Ubuntu, sans-serif`;
    linhas.forEach((l, i) => ctx.fillText(l, w / 2, h / 2 + (i - (n - 1) / 2) * tam * 1.1));
  });
  const m = new THREE.MeshStandardMaterial({ map: t, color: t ? 0xffffff : fundo, roughness: 0.6 });
  matCache.set(chave, m);
  return m;
}

// ---------------- trilho DIN ----------------

/** Trilho DIN 35 x 7,5 mm de aco zincado, com os furos oblongos. userData: { modulos, comprimentoCm }. */
export function trilhoDin({ modulos = 12 } = {}) {
  return peca('trilhoDin', { modulos }, (c, m) => {
    const L = modulos * MODULO_DIN_CM + 2;
    const e = 0.1, H = TRILHO_ALTURA_CM;
    c.cx(m.zincado, [-L / 2, L / 2], [-1.35, 1.35], [0, e]);
    c.cx(m.zincado, [-L / 2, L / 2], [1.25, 1.35], [0, H]);
    c.cx(m.zincado, [-L / 2, L / 2], [-1.35, -1.25], [0, H]);
    c.cx(m.zincado, [-L / 2, L / 2], [1.25, 1.75], [H - e, H]);
    c.cx(m.zincado, [-L / 2, L / 2], [-1.75, -1.25], [H - e, H]);
    for (let x = -L / 2 + 1.25; x < L / 2 - 0.8; x += 2.5) c.cx(m.furo, [x - 0.75, x + 0.75], [-0.3, 0.3], [e, e + 0.01], 0.05);
    return { extra: { modulos, comprimentoCm: L } };
  });
}

/**
 * Posicao local (m) no trilho do centro de um aparelho de `largura` modulos cuja primeira posicao e
 * `posicao` (0..modulos-1). Devolve Vector3 no espaco do trilho, ja na altura de encaixe.
 */
export function posicaoNoTrilho(trilho, posicao, largura = 1) {
  const n = trilho.userData.modulos;
  const x = (-n / 2 + posicao + largura / 2) * MODULO_DIN_CM;
  return cm(x, 0, TRILHO_ALTURA_CM);
}

// ---------------- aparelhos DIN ----------------
const ANG_ALAVANCA = 0.5;
const ALT_CORPO = 4.5; // meia altura do corpo (cm)
const PROF_CORPO = 4.6;
const PESCOCO = { y: 2.3, z: 6.8 };

function corpoDin(c, m, W, { pescocoMat = m.branco } = {}) {
  c.cx(m.branco, [-W / 2, W / 2], [-ALT_CORPO, ALT_CORPO], [0, PROF_CORPO], 0.18);
  c.cx(pescocoMat, [-W / 2 + 0.02, W / 2 - 0.02], [-PESCOCO.y, PESCOCO.y], [PROF_CORPO - 0.2, PESCOCO.z], 0.16);
  // Garra do trilho (embaixo) e vincos laterais.
  c.cx(m.cinzaEscuro, [-0.35, 0.35], [-ALT_CORPO - 0.35, -ALT_CORPO + 0.1], [0.25, 1.1], 0.08);
  for (const s of [-1, 1]) c.cx(m.brancoFosco, [-W / 2 - 0.005, W / 2 + 0.005], [s * 2.9 - 0.05, s * 2.9 + 0.05], [0.4, PROF_CORPO - 0.4]);
}

/** Furo do borne (entrada do fio, em cima ou embaixo) e o parafuso no ombro. */
function borneDin(c, m, nome, x, lado, chaveParafuso) {
  const s = lado === 'in' ? 1 : -1;
  c.cx(m.furo, [x - 0.4, x + 0.4], s > 0 ? [ALT_CORPO - 0.25, ALT_CORPO + 0.005] : [-ALT_CORPO - 0.005, -ALT_CORPO + 0.25], [1.85, 2.95]);
  c.cx(m.latao, [x - 0.32, x + 0.32], s > 0 ? [ALT_CORPO - 0.2, ALT_CORPO - 0.1] : [-ALT_CORPO + 0.1, -ALT_CORPO + 0.2], [1.95, 2.85]);
  c.add(m.furo, T(cilZ(0.4, 0.05, 16), x, s * 3.4, PROF_CORPO + 0.005));
  c.parafuso(chaveParafuso, [x, s * 3.4, PROF_CORPO - 0.18]);
  c.borne(nome, [x, s * 4.0, 2.4], [0, s, 0], chaveParafuso);
}

/** Alavanca (parte 'alavanca', pivo no pescoco), fenda da alavanca, janela de estado e etiqueta. */
function frenteDin(c, m, W, { larguraAlavanca, xAlavanca = 0, matAlavanca = m.preto, xJanela = 0 }) {
  const zf = PESCOCO.z;
  c.cx(m.furo, [xAlavanca - larguraAlavanca / 2 - 0.12, xAlavanca + larguraAlavanca / 2 + 0.12], [-1.15, 1.15], [zf, zf + 0.01]);
  const a = c.parte('alavanca', [xAlavanca, 0, zf - 0.55]);
  a.cx(matAlavanca, [-larguraAlavanca / 2, larguraAlavanca / 2], [-0.42, 0.42], [-0.2, 1.75], 0.12);
  a.cx(matAlavanca, [-larguraAlavanca / 2 - 0.02, larguraAlavanca / 2 + 0.02], [-0.5, 0.5], [1.45, 1.75], 0.1);
  const j = c.parte('janela', [xJanela, 1.78, zf + 0.012]);
  j.add(m.janelaDesligado, new THREE.PlaneGeometry(0.55, 0.3));
  c.cx(m.cinzaEscuro, [xJanela - 0.36, xJanela + 0.36], [1.58, 1.98], [zf, zf + 0.006]);
}

function etiquetaDin(c, m, W, x = 0) {
  // Area de etiqueta (porta-etiqueta transparente) embaixo da alavanca: a etiqueta e uma malha propria.
  c.cx(m.brancoFosco, [x - Math.min(0.78, W / 2 - 0.12), x + Math.min(0.78, W / 2 - 0.12)], [-2.15, -1.4], [PESCOCO.z, PESCOCO.z + 0.02], 0.04);
}

function aposDin(texto, larguraEtiqueta, xEtiqueta = 0) {
  return (g) => {
    if (!temDom) return;
    const imp = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(1.5, larguraEtiqueta) * CM, 0.5 * CM), matTexto('imp:' + texto, [texto], { fundo: '#f3f2ee', w: 192, h: 64, peso: 800 }));
    imp.position.set(0, 2.85 * CM, (PROF_CORPO + 0.01) * CM);
    imp.name = 'impressao';
    g.add(imp);
    const et = new THREE.Mesh(new THREE.PlaneGeometry(larguraEtiqueta * CM, 0.62 * CM), matTexto('etq:', [''], { fundo: '#fbfaf5' }));
    et.position.set(xEtiqueta * CM, -1.775 * CM, (PESCOCO.z + 0.025) * CM);
    et.name = 'etiqueta';
    g.add(et);
    g.userData.estado = { ligado: false };
  };
}

/**
 * Disjuntor DIN (curva B/C), 1 ou 2 polos (18 mm por polo). Partes: 'alavanca', 'janela', parafusos
 * 'parafuso:in[:p]' / 'parafuso:out[:p]'. Bornes: 'in'/'out' (1 polo) ou 'in:1','in:2','out:1','out:2'
 * (entrada em cima, saida embaixo). Use ligarDisjuntor, apertarBorne, definirEtiqueta.
 */
export function disjuntorDin({ polos = 1, correnteA = 10, curva = 'C' } = {}) {
  return peca('disjuntorDin', { polos, correnteA, curva }, (c, m) => {
    const W = MODULO_DIN_CM * polos - 0.04;
    corpoDin(c, m, W);
    for (let p = 1; p <= polos; p++) {
      const x = (p - (polos + 1) / 2) * MODULO_DIN_CM;
      const suf = polos > 1 ? `:${p}` : '';
      borneDin(c, m, `in${suf}`, x, 'in', `parafuso:in${suf}`);
      borneDin(c, m, `out${suf}`, x, 'out', `parafuso:out${suf}`);
    }
    frenteDin(c, m, W, { larguraAlavanca: polos > 1 ? W - 0.7 : 0.78, xJanela: polos > 1 ? -W / 2 + 0.7 : 0 });
    etiquetaDin(c, m, W);
    return { extra: { larguraModulos: polos, polos, correnteA, curva }, apos: aposDin(`${curva}${correnteA}`, Math.min(1.5, W - 0.3)) };
  });
}

/**
 * DR bipolar (2 modulos) com botao de teste (parte 'botao'). Bornes 'in:1','in:2','out:1','out:2'.
 * curva ('B'|'C'): disjuntor DR (DDR 1P+N), impresso 'C16 30mA' em vez de '40A 30mA'.
 */
export function drBipolar({ correnteA = 40, sensibilidadeMa = 30, curva = null } = {}) {
  return peca('drBipolar', { correnteA, sensibilidadeMa, curva }, (c, m) => {
    const W = MODULO_DIN_CM * 2 - 0.04;
    corpoDin(c, m, W, { pescocoMat: m.cinzaClaro });
    for (let p = 1; p <= 2; p++) {
      const x = (p - 1.5) * MODULO_DIN_CM;
      borneDin(c, m, `in:${p}`, x, 'in', `parafuso:in:${p}`);
      borneDin(c, m, `out:${p}`, x, 'out', `parafuso:out:${p}`);
    }
    frenteDin(c, m, W, { larguraAlavanca: 1.35, xAlavanca: -0.6, matAlavanca: m.alavancaDR, xJanela: -0.6 });
    c.add(m.furo, T(cilZ(0.42, 0.02, 16), 0.95, -0.2, PESCOCO.z));
    const b = c.parte('botao', [0.95, -0.2, PESCOCO.z]);
    b.add(m.botaoTeste, cilZ(0.34, 0.32, 16));
    etiquetaDin(c, m, W, -0.6);
    return { extra: { larguraModulos: 2, polos: 2, correnteA, sensibilidadeMa, curva }, apos: aposDin(`${curva ? `${curva}${correnteA}` : `${correnteA}A`} ${sensibilidadeMa}mA`, 1.35, -0.6) };
  });
}

/** DPS (protetor de surto), 1 modulo, cartucho com janela verde. Bornes 'in' (fase, em cima) e 'pe' (terra, embaixo). */
export function dps({ kA = 20 } = {}) {
  return peca('dps', { kA }, (c, m) => {
    const W = MODULO_DIN_CM - 0.04;
    corpoDin(c, m, W, { pescocoMat: m.cinzaClaro });
    borneDin(c, m, 'in', 0, 'in', 'parafuso:in');
    borneDin(c, m, 'pe', 0, 'out', 'parafuso:pe');
    // Cartucho removivel e janela de estado (verde = bom).
    c.cx(m.brancoFosco, [-W / 2 + 0.12, W / 2 - 0.12], [-1.2, 2.1], [PESCOCO.z, PESCOCO.z + 0.25], 0.08);
    c.cx(m.janelaDesligado, [-0.3, 0.3], [1.3, 1.7], [PESCOCO.z + 0.25, PESCOCO.z + 0.26]);
    etiquetaDin(c, m, W);
    return { extra: { larguraModulos: 1, kA }, apos: aposDin(`DPS ${kA}kA`, 1.4) };
  });
}

// ---------------- barramentos ----------------

/**
 * Rodada 26: pente (barramento de fase) por cima das entradas: barra isolada com um dente de cobre por polo, que desce
 * no furo do borne, na frente do fio. Origem no comeco do 1o modulo, na altura do encaixe (como encaixarNoQuadro).
 * fases 2: isolacao cor de vinho e a marca F1/F2 alternada na frente da barra.
 */
export function penteDin({ fases = 1, polos = 4 } = {}) {
  return peca('penteDin', { fases, polos }, (c, m) => {
    const L = MODULO_DIN_CM * polos;
    const isolacao = fases === 2 ? m.vinho : m.cinzaEscuro;
    c.cx(isolacao, [0.08, L - 0.08], [ALT_CORPO + 0.65, ALT_CORPO + 1.45], [2.66, 3.46], 0.08);
    for (let p = 0; p < polos; p++) {
      const x = (p + 0.5) * MODULO_DIN_CM;
      c.cx(m.cobreFosco, [x - 0.24, x + 0.24], [ALT_CORPO - 0.18, ALT_CORPO + 0.7], [2.7, 2.92]);
      if (fases === 2) c.cx(p % 2 ? m.vermelhoFerramenta : m.preto, [x - 0.3, x + 0.3], [ALT_CORPO + 0.9, ALT_CORPO + 1.2], [3.46, 3.47]);
    }
    return { extra: { fases, polos } };
  });
}

/**
 * Rodada 32: conjunto de bornes de passagem no trilho (10 mm cada, fio de 1,5 a 10 mm²), com a tampa no fim e o poste de
 * fixacao. Bornes 'c1'..'cN' em cima e 'b1'..'bN' embaixo (o fio entra por cima ou por baixo; o parafuso fica na frente).
 * ponte: a barrinha de latao parafusada no meio, que junta todos. Origem no centro do conjunto, na altura do encaixe.
 */
export function bornesDin({ pecas = 3, ponte = true, cor = 'cinza', modulos = 2 } = {}) {
  return peca('bornesDin', { pecas, ponte, cor, modulos }, (c, m) => {
    const W = modulos * MODULO_DIN_CM, x0 = -W / 2;
    const corpo = cor === 'azul' ? m.neutro : m.cinzaClaro;
    for (let k = 1; k <= pecas; k++) {
      const x = x0 + k - 0.5;
      c.cx(corpo, [x - 0.47, x + 0.47], [-2.35, 2.35], [0, 2.6], 0.08);
      c.cx(corpo, [x - 0.47, x + 0.47], [-1.25, 1.25], [2.5, 3.9], 0.08);
      c.cx(m.cinzaEscuro, [x - 0.2, x + 0.2], [-0.5, 0.5], [3.9, 3.93]); // canal da ponte
      for (const [nome, s] of [[`c${k}`, 1], [`b${k}`, -1]]) {
        c.cx(m.furo, [x - 0.3, x + 0.3], s > 0 ? [2.3, 2.36] : [-2.36, -2.3], [0.9, 1.7]);
        c.add(m.furo, T(cilZ(0.36, 0.05, 16), x, s * 1.8, 2.6));
        c.parafuso(`parafuso:${nome}`, [x, s * 1.8, 2.5], { raio: 0.3 });
        c.borne(nome, [x, s * 2.1, 1.3], [0, s, 0], `parafuso:${nome}`);
      }
    }
    if (ponte) {
      c.cx(m.latao, [x0 + 0.2, x0 + pecas - 0.2], [-0.2, 0.2], [3.93, 4.1], 0.04);
      for (let k = 1; k <= pecas; k++) c.add(m.parafuso, T(cilZ(0.17, 0.1, 12), x0 + k - 0.5, 0, 4.1));
    }
    // Tampa que fecha a lateral do ultimo borne e o poste (trava o conjunto no trilho).
    c.cx(m.cinzaEscuro, [x0 + pecas - 0.02, x0 + pecas + 0.1], [-2.35, 2.35], [0, 2.6]);
    c.cx(m.brancoFosco, [x0 + pecas + 0.12, W / 2 - 0.02], [-2.0, 2.0], [0, 3.3], 0.06);
    c.add(m.parafuso, T(cilZ(0.16, 0.08, 12), (x0 + pecas + 0.1 + W / 2) / 2, 0, 3.3));
    return { extra: { larguraModulos: modulos }, apos: etiquetaDeBloco(Math.min(2.6, pecas - 0.3), x0 + pecas / 2, 0.9, 3.95) };
  });
}
/** Etiqueta de papel na frente do bloco (definirEtiqueta escreve nela). */
function etiquetaDeBloco(largura, x, y, z) {
  return (g) => {
    if (!temDom) return;
    const et = new THREE.Mesh(new THREE.PlaneGeometry(largura * CM, 0.5 * CM), matTexto('etq:', [''], { fundo: '#fbfaf5' }));
    et.position.set(x * CM, y * CM, z * CM);
    et.name = 'etiqueta';
    g.add(et);
  };
}
/** Rodada 32: repartidor de 1 entrada ('e', em cima no meio) e 6 saidas ('s1' e 's2' em cima, 's3' a 's6' embaixo). 2 modulos. */
export function repartidorDin() {
  return peca('repartidorDin', {}, (c, m) => {
    const W = 2 * MODULO_DIN_CM - 0.04;
    c.cx(m.preto, [-W / 2, W / 2], [-2.35, 2.35], [0, 3.0], 0.12);
    c.cx(m.cinzaEscuro, [-W / 2 + 0.1, W / 2 - 0.1], [-1.05, 1.05], [3.0, 4.0], 0.12);
    c.cx(m.latao, [-W / 2 + 0.3, W / 2 - 0.3], [-0.25, 0.25], [4.0, 4.05]);
    const ponto = (nome, x, s, raio) => {
      c.cx(m.furo, [x - raio, x + raio], s > 0 ? [2.3, 2.36] : [-2.36, -2.3], [1.0, 1.0 + raio * 2]);
      c.add(m.furo, T(cilZ(raio + 0.05, 0.05, 16), x, s * 1.75, 3.0));
      c.parafuso(`parafuso:${nome}`, [x, s * 1.75, 2.9], { raio });
      c.borne(nome, [x, s * 2.1, 1.4], [0, s, 0], `parafuso:${nome}`);
    };
    ponto('e', 0, 1, 0.42);
    ponto('s1', -1.2, 1, 0.28);
    ponto('s2', 1.2, 1, 0.28);
    for (let k = 0; k < 4; k++) ponto(`s${k + 3}`, -1.35 + k * 0.9, -1, 0.28);
    return { extra: { larguraModulos: 2 }, apos: etiquetaDeBloco(2.4, 0, 0.65, 4.06) };
  });
}
/** Rodada 32: trilho DIN a mais, com os dois pes que o prendem no fundo do quadro. Origem no meio do trilho. */
export function trilhoExtra({ modulos = 6 } = {}) {
  const g = trilhoDin({ modulos });
  const { cinzaEscuro } = M();
  const meio = g.userData.comprimentoCm / 2 - 0.6;
  for (const s of [-1, 1]) {
    const pe = new THREE.Mesh(new THREE.BoxGeometry(1.2 * CM, 3.2 * CM, 0.7 * CM), cinzaEscuro);
    pe.position.set(s * meio * CM, 0, -0.35 * CM);
    g.add(pe);
  }
  return g;
}

/**
 * Rodada 16: bornes do padrao de entrada (caixa de medicao aberta): disjuntor do padrao com o borne de saida (F),
 * borne de neutro azul (N) e o terminal da haste de terra verde (PE). Origem no centro, frente +z; fio entra por baixo.
 */
export function bornesPadrao({ fases = 1 } = {}) {
  return peca('bornesPadrao', { fases }, (c, m) => {
    c.cx(m.cinzaClaro, [-21, 21], [-6, 6], [-0.6, 0], 0.2); // placa de montagem
    // Rodada 17: bifasico (127/220 V) = disjuntor 2P no padrao (F1 e F2).
    if (fases === 2) {
      c.cx(m.branco, [-19.5, -6.5], [-4.5, 4.5], [0, 6], 0.4);
      c.cx(m.preto, [-17, -9], [0.5, 2.5], [6, 7.2], 0.2); // alavanca unica (2P)
    } else {
      c.cx(m.branco, [-18, -10], [-4.5, 4.5], [0, 6], 0.4); // disjuntor do padrao
      c.cx(m.preto, [-15, -13], [0.5, 2.5], [6, 7.2], 0.2); // alavanca
    }
    c.cx(m.neutro, [-2.5, 6.5], [-2.5, 2.5], [0, 3.2], 0.3);
    c.cx(m.terra, [11.5, 20.5], [-2.5, 2.5], [0, 3.2], 0.3);
    const fasesB = fases === 2 ? [['F', -16, 6, m.latao], ['F2', -10, 6, m.latao]] : [['F', -14, 6, m.latao]];
    for (const [nome, x, z, cor] of [...fasesB, ['N', 2, 3.2, m.latao], ['PE', 16, 3.2, m.cobre]]) {
      c.cx(cor, [x - 1.6, x + 1.6], [-4.4, -2.2], [z - 2.2, z], 0.2);
      c.parafuso(`parafuso:${nome}`, [x, -3.3, z], { raio: 0.45 });
      c.borne(nome, [x, -4.4, z - 1.1], [0, -1, 0], `parafuso:${nome}`);
    }
  });
}

/**
 * Barramento com isolador colorido (terra verde, neutro azul), furos embaixo e parafusos na frente.
 * Bornes '1'..'n' (da esquerda para a direita; o fio entra por baixo). Partes 'parafuso:1'..'parafuso:n'.
 */
export function barramento({ tipo = 'terra', furos = 8 } = {}) {
  return peca('barramento', { tipo, furos }, (c, m) => {
    const passo = 1.4; // 14 mm entre furos (modelo)
    const L = furos * passo + 1.2;
    const cor = tipo === 'terra' ? m.terra : m.neutro;
    // Pes isolantes e corpo.
    for (const x of [-L / 2 + 0.6, L / 2 - 0.6]) c.cx(cor, [x - 0.5, x + 0.5], [-0.75, 0.75], [0, 0.6], 0.1);
    c.cx(cor, [-L / 2, L / 2], [-0.85, 0.85], [0.5, 1.9], 0.18);
    // Barra de latao aparente em cima.
    c.cx(m.latao, [-L / 2 + 0.3, L / 2 - 0.3], [0.85, 1.0], [0.8, 1.6]);
    for (let i = 1; i <= furos; i++) {
      const x = (i - (furos + 1) / 2) * passo;
      c.add(m.furo, T(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 12), x, -0.86, 1.2));
      c.add(m.latao, T(cilZ(0.4, 0.06, 14), x, 0.2, 1.9));
      c.parafuso(`parafuso:${i}`, [x, 0.2, 1.9], { raio: 0.3 });
      c.borne(String(i), [x, -0.85, 1.2], [0, -1, 0], `parafuso:${i}`);
    }
    return { extra: { furos, tipoBarra: tipo, comprimentoCm: L } };
  });
}

// ---------------- quadro ----------------

/**
 * Quadro de distribuicao de sobrepor aberto: caixa, trilho DIN, barramentos de neutro (azul, esquerda) e terra
 * (verde, direita), tampa interna (parte 'tampa', com o rasgo para os aparelhos) e porta articulada na esquerda
 * (parte 'porta'). Origem no centro do fundo (na parede), frente +z. userData: { trilho, barraTerra,
 * barraNeutro, entradas: [Vector3 m] (furos de eletroduto embaixo), profundidadeCm }. Use abrirPorta e definirTampa.
 */
export function quadroDistribuicao({ modulos = 12, larguraCm = 30, alturaCm = 40, profundidadeCm = 10, fileirasMm = [] } = {}) {
  const yTrilho = alturaCm / 2 - 13;
  // Rodada 32: fileirasMm = altura (mm, a partir do trilho de fabrica) dos outros trilhos inteiros: a tampa ganha um rasgo para cada.
  const g = peca('quadroDistribuicao', { modulos, larguraCm, alturaCm, profundidadeCm, ...(fileirasMm.length ? { fileirasMm } : {}) }, (c, m) => {
    const L = larguraCm, H = alturaCm, P = profundidadeCm, e = 0.3;
    c.cx(m.quadroDentro, [-L / 2, L / 2], [-H / 2, H / 2], [0, e]);
    c.cx(m.quadro, [-L / 2, -L / 2 + e], [-H / 2, H / 2], [0, P]);
    c.cx(m.quadro, [L / 2 - e, L / 2], [-H / 2, H / 2], [0, P]);
    c.cx(m.quadro, [-L / 2, L / 2], [H / 2 - e, H / 2], [0, P]);
    c.cx(m.quadro, [-L / 2, L / 2], [-H / 2, -H / 2 + e], [0, P]);
    // Aro da frente.
    for (const [xs, ys] of [[[-L / 2, L / 2], [H / 2 - 1, H / 2]], [[-L / 2, L / 2], [-H / 2, -H / 2 + 1]], [[-L / 2, -L / 2 + 1], [-H / 2, H / 2]], [[L / 2 - 1, L / 2], [-H / 2, H / 2]]]) c.cx(m.quadro, xs, ys, [P - 0.3, P], 0.1);
    // Suportes do trilho.
    const comp = modulos * MODULO_DIN_CM + 2;
    for (const s of [-1, 1]) c.cx(m.cinzaEscuro, [s * comp / 2 - s * 0.6 - 0.6, s * comp / 2 - s * 0.6 + 0.6], [yTrilho - 1.6, yTrilho + 1.6], [e, 1.0]);
    // Furos de eletroduto (tampoes "knockout") em cima e embaixo.
    const entradas = [];
    for (const x of [-9, -4.5, 0, 4.5, 9]) {
      for (const s of [-1, 1]) {
        const y = s * (H / 2 - e / 2);
        c.add(m.quadroDentro, T(new THREE.TorusGeometry(1.25, 0.06, 6, 24).rotateX(PI / 2), x, y - s * 0.16, P / 2));
        if (s < 0) entradas.push(cm(x, -H / 2, P / 2));
      }
    }
    // Tampa interna (espelho) com rasgo para os aparelhos: parte para poder tirar.
    const t = c.parte('tampa', [0, 0, P - 1.6]);
    const fw = comp - 1.4, fh = 4.8;
    const rasgos = [0, ...fileirasMm].map((y) => yTrilho + y / 10).sort((a, b) => b - a);
    let topo = H / 2 - 1.1;
    for (const y of rasgos) {
      const yb = y - fh / 2, yt = y + fh / 2;
      t.cx(m.quadro, [-L / 2 + 1.1, L / 2 - 1.1], [yt, topo], [0, 0.2]);
      t.cx(m.quadro, [-L / 2 + 1.1, -fw / 2], [yb, yt], [0, 0.2]);
      t.cx(m.quadro, [fw / 2, L / 2 - 1.1], [yb, yt], [0, 0.2]);
      topo = yb;
    }
    t.cx(m.quadro, [-L / 2 + 1.1, L / 2 - 1.1], [-H / 2 + 1.1, topo], [0, 0.2]);
    t.add(m.cinzaEscuro, T(cilZ(0.35, 0.1, 10), -L / 2 + 2, H / 2 - 2, 0.2));
    t.add(m.cinzaEscuro, T(cilZ(0.35, 0.1, 10), L / 2 - 2, -H / 2 + 2, 0.2));
    // Porta articulada na esquerda (pivo na quina).
    const p = c.parte('porta', [-L / 2, 0, P]);
    p.cx(m.quadro, [0, L], [-H / 2, H / 2], [0, 0.35], 0.12);
    p.cx(m.cinzaEscuro, [L - 2.2, L - 1.2], [-2.5, 2.5], [0.35, 0.95], 0.2);
    p.cx(m.quadroDentro, [3, L - 3], [H / 2 - 9, H / 2 - 4], [0.35, 0.37]);
    for (const y of [-H / 2 + 5, H / 2 - 5]) c.add(m.cinzaEscuro, T(new THREE.CylinderGeometry(0.35, 0.35, 3, 10), -L / 2 - 0.1, y, P));
    return { extra: { profundidadeCm: P, entradas, yTrilhoCm: yTrilho } };
  });
  // Referencial do modelo: posicao 0 do trilho (ver cabecalho). O trilho fisico tem 12 modulos + o geral (2).
  const ref = new THREE.Group();
  ref.name = 'referencia';
  const xRef = -(-4.6 + modulos * MODULO_DIN_CM + 0.4) / 2;
  ref.position.set(xRef * CM, yTrilho * CM, 1.0 * CM);
  g.add(ref);
  const trilho = trilhoDin({ modulos: modulos + 2 });
  // Cobre de x = -46 mm (folga antes do geral) ate 12 modulos + 4 mm.
  trilho.position.set(((-4.6 + modulos * MODULO_DIN_CM + 0.4) / 2) * CM, 0, 0);
  trilho.name = 'trilho';
  ref.add(trilho);
  const barraNeutro = barramento({ tipo: 'neutro', furos: 8 });
  const barraTerra = barramento({ tipo: 'terra', furos: 8 });
  const xBarra = 1.5 + 3.5 * 1.4; // centro dos 8 furos (furo 1 em 15 mm)
  // O borne (furo, por baixo da barra) fica exatamente em y = -110 / -140 mm.
  barraNeutro.position.set(xBarra * CM, (-11 + 0.85) * CM, -0.7 * CM);
  barraTerra.position.set(xBarra * CM, (-14 + 0.85) * CM, -0.7 * CM);
  ref.add(barraNeutro, barraTerra);
  Object.assign(g.userData, { trilho, barraTerra, barraNeutro, referencia: ref, modulos, estado: { porta: 0, tampa: true } });
  return g;
}

/** Posicao do geral (2P) no referencial do quadro: ocupa de x = -42 a -6 mm. */
export const POSICAO_GERAL = -42 / 18;

/**
 * Encaixa um aparelho DIN (disjuntor, DR, DPS) no trilho do quadro, na posicao `posicao` (0..11; o geral usa
 * POSICAO_GERAL). Fica filho de quadro.userData.referencia: os bornes caem nas coordenadas do modelo.
 */
export function encaixarNoQuadro(quadro, aparelho, posicao) {
  const larg = aparelho.userData.larguraModulos ?? 1;
  // Rodada 32: com mais de um trilho, quadro.userData.xy(posicao) diz o canto e a altura (mm).
  const p = quadro.userData.xy?.(posicao) ?? { x: posicao * MODULO_DIN_CM * 10, y: 0 };
  aparelho.position.set((p.x / 10 + (larg * MODULO_DIN_CM) / 2) * CM, (p.y / 10) * CM, TRILHO_ALTURA_CM * CM);
  quadro.userData.referencia.add(aparelho);
  return aparelho;
}

/** Ponto do modelo (mm, referencial do trilho) no espaco local do quadro (m). */
export function pontoDoModelo(quadro, xMm, yMm, zMm = 0) {
  return quadro.userData.referencia.position.clone().add(new THREE.Vector3(xMm / 1000, yMm / 1000, zMm / 1000));
}

// ---------------- caixas de embutir ----------------
function contornoCaixa(d, folga = 0) {
  const s = new THREE.Shape();
  if (d.octogono) {
    const a = d.largura / 2 + folga; // apotema
    const r = a / Math.cos(PI / 8);
    for (let i = 0; i < 8; i++) {
      const ang = PI / 8 + (i * PI) / 4;
      const x = Math.cos(ang) * r, y = Math.sin(ang) * r;
      i ? s.lineTo(x, y) : s.moveTo(x, y);
    }
    s.closePath();
  } else {
    const w = d.largura / 2 + folga, h = d.altura / 2 + folga, r = Math.min(0.5, w * 0.2);
    s.moveTo(-w + r, -h);
    s.lineTo(w - r, -h);
    s.quadraticCurveTo(w, -h, w, -h + r);
    s.lineTo(w, h - r);
    s.quadraticCurveTo(w, h, w - r, h);
    s.lineTo(-w + r, h);
    s.quadraticCurveTo(-w, h, -w, h - r);
    s.lineTo(-w, -h + r);
    s.quadraticCurveTo(-w, -h, -w + r, -h);
  }
  return s;
}

// Remendo de argamassa em volta da caixa chumbada: mancha irregular (alfa), cinza com marcas da colher e
// mais escura na borda (ainda umida). Cor + normal. Uma textura por tipo de caixa.
function texturasRemendo(tipo) {
  if (!temDom) return null;
  const chave = 'remendo:' + tipo;
  if (texCache.has(chave)) return texCache.get(chave);
  const d = DIMENSOES_CAIXA[tipo];
  const [rw, rh] = d.remendo;
  const W = 256, H = Math.round((256 * rh) / rw);
  const pxcm = W / rw;
  let s = [...chave].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 11) >>> 0;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967296);
  // Ruido de valor simples (grade 16) para a borda e o grao.
  const grade = (n) => Array.from({ length: n * n }, rnd);
  const g1 = grade(16), g2 = grade(48);
  const amostra = (g, n, u, v) => {
    const x = u * n, y = v * n, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const at = (i, j) => g[((j % n) + n) % n * n + ((i % n) + n) % n];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
  };
  const alt = new Float32Array(W * H);
  const cor = new Uint8ClampedArray(W * H * 4);
  const boca = contornoCaixa(d, d.parede * 0.6).getPoints(8).map((p) => [W / 2 + p.x * pxcm, H / 2 - p.y * pxcm]);
  const dentroBoca = (x, y) => {
    let dentro = false;
    for (let i = 0, j = boca.length - 1; i < boca.length; j = i++) {
      const [xi, yi] = boca[i], [xj, yj] = boca[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
    }
    return dentro;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H;
      const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2;
      // Forma: superelipse com borda irregular.
      const r = Math.pow(Math.pow(Math.abs(dx), 2.6) + Math.pow(Math.abs(dy), 2.6), 1 / 2.6);
      const borda = 0.8 + (amostra(g1, 16, u, v) - 0.5) * 0.22 + (amostra(g2, 48, u, v) - 0.5) * 0.06;
      const k = (borda - r) / 0.08; // > 0 dentro
      const i = y * W + x;
      const grao = amostra(g2, 48, u, v);
      if (k <= 0 || dentroBoca(x, y)) {
        cor[i * 4 + 3] = 0;
        alt[i] = 0;
        continue;
      }
      const cheio = Math.min(1, k);
      // Marcas da colher: faixas curvas largas.
      const colher = Math.sin((dx * 2.2 + dy * 1.1 + Math.sin(dy * 3.1) * 0.4) * 5.5) * 0.5 + 0.5;
      const umido = Math.max(0, 1 - k / 1.6) * 0.18 + (1 - grao) * 0.05;
      const base = (0.6 + colher * 0.06 + (grao - 0.5) * 0.1) * (1 - umido);
      cor[i * 4] = base * 255;
      cor[i * 4 + 1] = base * 0.985 * 255;
      cor[i * 4 + 2] = base * 0.94 * 255;
      cor[i * 4 + 3] = 255;
      alt[i] = cheio * (0.55 + colher * 0.2) + grao * 0.25;
    }
  }
  const nrm = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const a = (xx, yy) => alt[Math.min(H - 1, Math.max(0, yy)) * W + Math.min(W - 1, Math.max(0, xx))];
      const nx = -(a(x + 1, y) - a(x - 1, y)) * 3, ny = (a(x, y + 1) - a(x, y - 1)) * 3;
      const l = Math.hypot(nx, ny, 1);
      nrm[i * 4] = (nx / l) * 127.5 + 127.5;
      nrm[i * 4 + 1] = (ny / l) * 127.5 + 127.5;
      nrm[i * 4 + 2] = (1 / l) * 127.5 + 127.5;
      nrm[i * 4 + 3] = 255;
    }
  }
  const tex = (dados, srgb) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(W, H);
    img.data.set(dados);
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const res = new THREE.MeshStandardMaterial({ map: tex(cor, true), normalMap: tex(nrm, false), normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.95, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  texCache.set(chave, res);
  return res;
}

/**
 * Caixinha de embutir 4x2, 4x4 ou octogonal (amarela, COR_CAIXA): copo com orelhas e furos de parafuso,
 * insertos de latao, entradas (knockouts) nas laterais e no fundo e, chumbada, o remendo de argamassa em volta.
 * Origem no centro da boca, na face da parede; a caixa fica em z < 0. userData: { tipoCaixa, abertura:
 * { meiaU, meiaV, octogono } (m, para materiais.definirAberturas), fixacao: [Vector3 m] (furos dos parafusos
 * do suporte), entradas: [{ pos, dir }] (knockouts por fora), profundidadeCm }.
 */
export function caixaEmbutir({ tipo = '4x2', chumbada = true } = {}) {
  const d = DIMENSOES_CAIXA[tipo] ?? DIMENSOES_CAIXA['4x2'];
  const g = peca('caixaEmbutir', { tipo }, (c, m) => {
    const P = d.profundidade, t = d.parede;
    const fora = contornoCaixa(d, t);
    fora.holes.push(contornoCaixa(d, 0));
    c.add(m.caixaDentro, new THREE.ExtrudeGeometry(fora, { depth: P, bevelEnabled: false, curveSegments: 3 }).translate(0, 0, -P));
    c.add(m.caixaFundo, new THREE.ShapeGeometry(contornoCaixa(d, 0), 3).translate(0, 0, -P + 0.25));
    // Aba da boca (aparece como um aro amarelo na parede).
    const aba = contornoCaixa(d, t + 0.18);
    aba.holes.push(contornoCaixa(d, 0.02));
    c.add(m.caixa, new THREE.ExtrudeGeometry(aba, { depth: 0.12, bevelEnabled: false, curveSegments: 3 }));
    // Orelhas com rosca (inserto de latao) para o suporte.
    const fixacao = [];
    for (const [x, y] of d.parafusos) {
      const s = Math.sign(y);
      const yb = s * (d.altura / 2);
      c.cx(m.caixa, [x - 0.95, x + 0.95], s > 0 ? [y - 0.55, yb] : [yb, y + 0.55], [-0.9, -0.12]);
      c.add(m.caixa, T(cilZ(0.55, 0.78, 14), x, y, -0.9));
      c.add(m.latao, T(cilZ(0.24, 0.05, 12), x, y, -0.1));
      c.add(m.furo, T(cilZ(0.14, 0.02, 10), x, y, -0.05));
      fixacao.push(cm(x, y, 0));
    }
    // Knockouts: disco levemente saltado com um sulco em volta (fundo e laterais), visiveis por dentro.
    const ko = (x, y, z, rot, r = 1.05) => {
      c.add(m.caixaDentro, T(cilZ(r, 0.06, 20), x, y, z, rot));
      c.add(m.caixaFundo, T(new THREE.TorusGeometry(r + 0.06, 0.045, 4, 24), x, y, z + 0.01, rot));
    };
    const entradas = [];
    const zf = -P + 0.26;
    if (tipo === '4x2') {
      for (const y of [2.6, -2.6]) ko(0, y, zf, {});
    } else if (tipo === '20x20') {
      for (const x of [-6, 0, 6]) for (const y of [-6, 0, 6]) ko(x, y, zf, {}, 1.4);
    } else if (tipo === '4x4') {
      for (const [x, y] of [[-2.6, 2.6], [2.6, 2.6], [-2.6, -2.6], [2.6, -2.6]]) ko(x, y, zf, {});
    } else ko(0, 0, zf, {}, 1.3);
    const zs = -P / 2 - 0.3;
    const lados = tipo === '4x2' ? [[0, 1], [0, -1]] : [[0, 1], [0, -1], [1, 0], [-1, 0]];
    for (const [sx, sy] of lados) {
      const ap = sy ? d.altura / 2 : d.largura / 2;
      const x = sx * (ap - 0.01), y = sy * (ap - 0.01);
      ko(x, y, zs, sy ? { rx: sy > 0 ? PI / 2 : -PI / 2 } : { ry: sx > 0 ? -PI / 2 : PI / 2 }, 1.0);
      entradas.push({ pos: cm(sx * (ap + t), sy * (ap + t), zs), dir: new THREE.Vector3(sx, sy, 0) });
    }
    const ab = { meiaU: (d.largura / 2 + t * 0.55) * CM, meiaV: (d.altura / 2 + t * 0.55) * CM, octogono: d.octogono };
    return { extra: { tipoCaixa: tipo, abertura: ab, fixacao, entradas, profundidadeCm: P } };
  });
  if (chumbada) {
    const mat = texturasRemendo(tipo);
    if (mat) {
      const [rw, rh] = d.remendo;
      const r = new THREE.Mesh(geoRemendo(tipo, rw, rh), mat);
      r.name = 'remendo';
      r.position.z = 0.0006;
      g.add(r);
    }
  }
  return g;
}
const geosRemendo = new Map();
function geoRemendo(tipo, rw, rh) {
  if (!geosRemendo.has(tipo)) geosRemendo.set(tipo, new THREE.PlaneGeometry(rw * CM, rh * CM));
  return geosRemendo.get(tipo);
}

// ---------------- sistema 4x2: suporte, modulos, espelho ----------------
// Tudo no referencial da caixa: z = 0 na face da parede. Uma posicao de modulo = 4,4 x 2,25 cm.
const POSICAO = { w: 4.4, h: 2.25, passo: 2.3 };
const Z_SUPORTE = [0.12, 0.42];
/** Altura (cm, referencial da caixa) da frente dos modulos encaixados no suporte. */
export const Z_FRENTE_MODULO_CM = 0.95;
// Modulos: construidos no referencial da caixa e deslocados -Z_FRENTE_MODULO_CM (origem na frente).
const Z_FACE = [0.42, 0.95];
const Z_TRAS_MODULO = Z_FRENTE_MODULO_CM - 2.0; // bornes a 20 mm atras da frente

/**
 * Suporte 4x2 (3 posicoes) ou 4x4 (2 x 3), com os 2 parafusos de fixacao (partes 'parafuso:1', 'parafuso:2').
 * userData.posicoes: [Vector3 m] centro de cada posicao de modulo (4x4: coluna esquerda e depois direita).
 */
export function suporte({ tipo = '4x2' } = {}) {
  return peca('suporte', { tipo }, (c, m) => {
    const largo = tipo === '4x4';
    const W = largo ? 10.4 : 6.0, H = 10.9;
    const cols = largo ? [-2.55, 2.55] : [0];
    const jan = { w: 4.55, h: 3 * POSICAO.passo + 0.1 };
    const [z1, z2] = Z_SUPORTE;
    const s = new THREE.Shape();
    s.moveTo(-W / 2, -H / 2);
    s.lineTo(W / 2, -H / 2);
    s.lineTo(W / 2, H / 2);
    s.lineTo(-W / 2, H / 2);
    s.closePath();
    for (const x of cols) {
      const h = new THREE.Path();
      h.moveTo(x - jan.w / 2, -jan.h / 2);
      h.lineTo(x - jan.w / 2, jan.h / 2);
      h.lineTo(x + jan.w / 2, jan.h / 2);
      h.lineTo(x + jan.w / 2, -jan.h / 2);
      h.closePath();
      s.holes.push(h);
    }
    for (const y of [4.3, -4.3]) {
      const h = new THREE.Path();
      h.absellipse(0, y, 0.55, 0.3, 0, PI * 2, false);
      s.holes.push(h);
    }
    c.add(m.cinzaEscuro, new THREE.ExtrudeGeometry(s, { depth: z2 - z1, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, z1));
    // Trava dos modulos (dentinhos) nas bordas da janela.
    for (const x of cols) for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) c.cx(m.cinzaEscuro, [x + sx * (jan.w / 2) - 0.12, x + sx * (jan.w / 2) + 0.12], [(1 - i) * POSICAO.passo - 0.3, (1 - i) * POSICAO.passo + 0.3], [z1 - 0.6, z1]);
    c.parafuso('parafuso:1', [0, 4.3, z2 - 0.1], { raio: 0.32 });
    c.parafuso('parafuso:2', [0, -4.3, z2 - 0.1], { raio: 0.32 });
    const posicoes = [];
    for (const x of cols) for (let i = 0; i < 3; i++) posicoes.push(cm(x, (1 - i) * POSICAO.passo, Z_FRENTE_MODULO_CM));
    return { extra: { tipoSuporte: tipo, posicoes } };
  });
}

/** Corpo comum dos modulos: caixa de tras (com os bornes) e a face que passa pelo espelho. */
function corpoModulo(c, m, posicoes) {
  const h = posicoes * POSICAO.passo - 0.05;
  c.cx(m.branco, [-2.0, 2.0], [-h / 2 + 0.08, h / 2 - 0.08], [Z_TRAS_MODULO, Z_SUPORTE[0]], 0.12);
  c.cx(m.branco, [-POSICAO.w / 2, POSICAO.w / 2], [-h / 2, h / 2], [Z_SUPORTE[0] - 0.5, Z_SUPORTE[0]], 0.06);
  return h;
}
function borneTras(c, m, nome, x, y) {
  const z = Z_TRAS_MODULO;
  c.add(m.furo, T(cilZ(0.36, 0.02, 12), x, y, z - 0.02));
  c.add(m.latao, T(cilZ(0.42, 0.06, 12), x + 0.85 * Math.sign(x || 1), y, z - 0.06));
  c.parafuso(`parafuso:${nome}`, [x + 0.85 * Math.sign(x || 1), y, z - 0.06], { raio: 0.3, normal: '-z' });
  c.borne(nome, [x, y, z], [0, 0, -1], `parafuso:${nome}`);
}

/**
 * Modulo de tomada 2P+T (NBR 14136), 10 A ou 20 A, 2 posicoes. Bornes F, N, PE atras, em z = -20 mm (o fio sai
 * para -z). Origem no centro da frente: ponha em suporte.userData.posicoes[i] (+ meia posicao, por ter 2).
 * posicoes: 1 = tomada compacta (rodada 27), para caberem tres no 4x2.
 */
export function moduloTomada({ correnteA = 10, posicoes = 2 } = {}) {
  return peca('moduloTomada', { correnteA, posicoes }, (c, m) => {
    const h = corpoModulo(c, m, posicoes);
    const compacta = posicoes === 1;
    const [z1, z2] = Z_FACE;
    const face = new THREE.Shape();
    const w = POSICAO.w / 2 - 0.02, hh = h / 2;
    face.moveTo(-w, -hh);
    face.lineTo(w, -hh);
    face.lineTo(w, hh);
    face.lineTo(-w, hh);
    face.closePath();
    // Rebaixo sextavado com cantos arredondados.
    const r = 1.72, ky = compacta ? 0.6 : 0.97;
    const furo = new THREE.Path();
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3;
      const x = Math.cos(a) * r, y = Math.sin(a) * r * ky;
      i ? furo.lineTo(x, y) : furo.moveTo(x, y);
    }
    furo.closePath();
    face.holes.push(furo);
    c.add(m.branco, new THREE.ExtrudeGeometry(face, { depth: z2 - z1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, z1));
    const fundo = new THREE.Shape(furo.getPoints());
    c.add(m.brancoFosco, new THREE.ShapeGeometry(fundo).translate(0, 0, z1 + 0.12));
    const rp = correnteA >= 20 ? 0.27 : 0.23;
    for (const [x, y] of compacta ? [[-0.95, -0.12], [0.95, -0.12], [0, 0.42]] : [[-0.95, -0.2], [0.95, -0.2], [0, 0.62]]) c.add(m.furo, T(cilZ(rp, 0.02, 14), x, y, z1 + 0.13));
    borneTras(c, m, 'F', -1.1, compacta ? 0.5 : 0.9);
    borneTras(c, m, 'N', 1.1, compacta ? 0.5 : 0.9);
    borneTras(c, m, 'PE', 0, compacta ? -0.55 : -1.2);
    return { deslocarCm: [0, 0, -Z_FRENTE_MODULO_CM], extra: { posicoes, correnteA }, apos: (g) => {
      if (!temDom || correnteA < 20) return;
      const t = new THREE.Mesh(new THREE.PlaneGeometry((compacta ? 0.62 : 0.9) * CM, (compacta ? 0.22 : 0.32) * CM), matTexto('20A', ['20A'], { fundo: '#f3f2ee', cor: '#b3261e', w: 96, h: 32, peso: 800 }));
      t.position.set(compacta ? 1.8 * CM : 0, (compacta ? -0.92 : -1.85) * CM, 0.06 * CM);
      g.add(t);
    } };
  });
}

/**
 * Modulo de interruptor (1 posicao) com tecla basculante (parte 'tecla'). tipo 'simples': bornes L e R;
 * 'paralelo': C, R1 e R2; 'intermediario': A1, A2, B1, B2. Rodada 27: 'bipolar' (L1/R1 e L2/R2) e 'bipolar-paralelo'
 * (C1/R1a/R1b e C2/R2a/R2b), um polo de cada lado. Use ligarInterruptor(peca, ligado).
 */
export function moduloInterruptor({ tipo = 'simples' } = {}) {
  return peca('moduloInterruptor', { tipo }, (c, m) => {
    const h = corpoModulo(c, m, 1);
    const [z1] = Z_FACE;
    c.cx(m.branco, [-POSICAO.w / 2 + 0.02, POSICAO.w / 2 - 0.02], [-h / 2, h / 2], [z1, z1 + 0.25], 0.08);
    const t = c.parte('tecla', [0, 0, z1 + 0.25]);
    t.cx(m.branco, [-1.95, 1.95], [-h / 2 + 0.2, h / 2 - 0.2], [0, 0.32], 0.12);
    t.cx(m.brancoFosco, [-0.4, 0.4], [h / 2 - 0.55, h / 2 - 0.4], [0.32, 0.34]);
    if (tipo === 'intermediario') {
      // Rodada 16: four-way (duas travessas): A1/A2 em cima, B1/B2 embaixo.
      borneTras(c, m, 'A1', -1.1, 0.55);
      borneTras(c, m, 'A2', 1.1, 0.55);
      borneTras(c, m, 'B1', -1.1, -0.45);
      borneTras(c, m, 'B2', 1.1, -0.45);
    } else if (tipo === 'bipolar') {
      for (const [n, x] of [[1, -1.1], [2, 1.1]]) {
        borneTras(c, m, `L${n}`, x, 0.55);
        borneTras(c, m, `R${n}`, x, -0.45);
      }
    } else if (tipo === 'bipolar-paralelo') {
      for (const [n, x] of [[1, -1.1], [2, 1.1]]) {
        borneTras(c, m, `C${n}`, x, 0.75);
        borneTras(c, m, `R${n}a`, x, 0);
        borneTras(c, m, `R${n}b`, x, -0.75);
      }
    } else if (tipo === 'paralelo') {
      borneTras(c, m, 'C', 0, 0.55);
      borneTras(c, m, 'R1', -1.1, -0.35);
      borneTras(c, m, 'R2', 1.1, -0.35);
    } else {
      borneTras(c, m, 'L', -1.1, 0.2);
      borneTras(c, m, 'R', 1.1, 0.2);
    }
    return { deslocarCm: [0, 0, -Z_FRENTE_MODULO_CM], extra: { posicoes: 1, tipoInterruptor: tipo }, apos: (g) => (g.userData.estado = { ligado: false }) };
  });
}

/** Espelho (placa) 4x2 ou 4x4, branco, com a janela dos modulos. Encaixa por cima do suporte. */
export function espelho({ tipo = '4x2' } = {}) {
  return peca('espelho', { tipo }, (c, m) => {
    const largo = tipo === '4x4';
    const W = largo ? 11.6 : 7.2, H = 11.6, r = 0.45;
    const s = new THREE.Shape();
    s.moveTo(-W / 2 + r, -H / 2);
    s.lineTo(W / 2 - r, -H / 2);
    s.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + r);
    s.lineTo(W / 2, H / 2 - r);
    s.quadraticCurveTo(W / 2, H / 2, W / 2 - r, H / 2);
    s.lineTo(-W / 2 + r, H / 2);
    s.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - r);
    s.lineTo(-W / 2, -H / 2 + r);
    s.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + r, -H / 2);
    const jw = POSICAO.w + 0.1, jh = 3 * POSICAO.passo + 0.05;
    for (const x of largo ? [-2.55, 2.55] : [0]) {
      const h = new THREE.Path();
      h.moveTo(x - jw / 2, -jh / 2);
      h.lineTo(x - jw / 2, jh / 2);
      h.lineTo(x + jw / 2, jh / 2);
      h.lineTo(x + jw / 2, -jh / 2);
      h.closePath();
      s.holes.push(h);
    }
    c.add(m.branco, new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3, curveSegments: 5 }).translate(0, 0, Z_SUPORTE[1]));
    return { extra: { tipoEspelho: tipo } };
  });
}

/**
 * Conector do chuveiro (barra de bornes com 3 posicoes F, N e PE): corpo branco, bornes de latao com parafuso na
 * frente (+z) e o furo do fio em cima (o fio entra de cima: dir +y). Origem no centro do corpo.
 */
export function conectorChuveiro() {
  return peca('conectorChuveiro', {}, (c, m) => {
    c.cx(m.branco, [-3.3, 3.3], [-0.9, 0.9], [-0.7, 0.7], 0.12);
    for (const [n, x] of [['F', -2.1], ['N', 0], ['PE', 2.1]]) {
      c.cx(n === 'PE' ? m.terra : m.brancoFosco, [x - 0.85, x + 0.85], [-0.95, 0.95], [0.68, 0.72]);
      c.add(m.latao, T(cilZ(0.5, 0.06, 14), x, 0, 0.7));
      c.parafuso(`parafuso:${n}`, [x, 0, 0.74], { raio: 0.34 });
      c.add(m.furo, T(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 12), x, 0.9, 0));
      c.borne(n, [x, 0.9, 0], [0, 1, 0], `parafuso:${n}`);
    }
    return { extra: { posicoes: 2 } };
  });
}

// ---------------- emendas (rodada 12) ----------------
/**
 * Conector de alavanca generico (sem marca), `vias` 2, 3 ou 5: corpo translucido de ~0,62 cm por via, 1,5 cm de
 * altura e 0,85 cm de espessura; uma alavanca laranja por via na frente (+z). Bornes '1'..'n' em cima (os fios entram
 * por cima), com a alavanca como "parafuso" ('alavanca:n'): fechada = deitada no corpo, aberta = levantada.
 * Geometria simples (caixas), boa para o perfil baixo.
 */
export function conectorAlavanca({ vias = 3 } = {}) {
  const pv = 0.62;
  const w = vias * pv + 0.16;
  return peca('conectorAlavanca', { vias }, (c, m) => {
    c.cx(m.conectorCorpo, [-w / 2, w / 2], [-0.75, 0.75], [-0.42, 0.42], 0.08);
    for (let k = 1; k <= vias; k++) {
      const x = -w / 2 + 0.08 + pv * (k - 0.5);
      c.cx(m.cobre, [x - 0.12, x + 0.12], [-0.45, 0.35], [-0.12, 0.12]); // barra de contato (vista pelo corpo)
      c.cx(m.furo, [x - 0.2, x + 0.2], [0.72, 0.77], [-0.2, 0.2]);
      const a = c.parte(`alavanca:${k}`, [x, 0.62, 0.42]);
      a.cx(m.laranja, [-pv / 2 + 0.06, pv / 2 - 0.06], [-1.25, 0], [0, 0.16], 0.04);
      c.borne(String(k), [x, 0.78, 0], [0, 1, 0], `alavanca:${k}`);
    }
    return { apos: (g) => { for (let k = 1; k <= vias; k++) { const p = g.userData.partes[`alavanca:${k}`]; p.userData.alavanca = true; p.rotation.x = -ANG_ALAVANCA_CONECTOR; } } };
  });
}
export const ANG_ALAVANCA_CONECTOR = 1.05;

/**
 * Emenda torcida (ate 3 pontas): bornes '1'..'3' em cima. Partes 'cobre' (as pontas torcidas, aparece ao torcer) e
 * 'fita' (fita isolante preta: definirFitaEmenda(peca, frac) mostra quanto cobriu).
 */
export function emendaTorcida() {
  return peca('emendaTorcida', {}, (c, m) => {
    c.cx(m.furo, [-0.35, 0.35], [0.95, 1.0], [-0.12, 0.12]); // marca de onde entram as pontas
    for (let k = 1; k <= 3; k++) c.borne(String(k), [(k - 2) * 0.22, 1.0, 0], [0, 1, 0], null);
    const cobre = c.parte('cobre', [0, 0, 0]);
    cobre.add(m.cobre, T(new THREE.CylinderGeometry(0.06, 0.2, 1.7, 8), 0, 0.15, 0));
    for (let i = 0; i < 5; i++) cobre.add(m.cobre, T(new THREE.TorusGeometry(0.19 - i * 0.025, 0.035, 4, 10), 0, -0.45 + i * 0.32, 0, { rx: PI / 2 + 0.35 }));
    const fita = c.parte('fita', [0, 1.0, 0]);
    fita.add(m.fita, T(new THREE.CylinderGeometry(0.2, 0.3, 2.0, 10), 0, -1.0, 0));
    return { apos: (g) => definirFitaEmenda(g, 0, false) };
  });
}
/** Emenda torcida: torcida (cobre a mostra) e quanto da fita foi passado (0 a 1; a fita cresce de cima para baixo). */
export function definirFitaEmenda(peca, frac = 0, torcida = true) {
  const { cobre, fita } = peca.userData.partes;
  const k = Math.max(0, Math.min(1, frac));
  if (cobre) cobre.visible = torcida;
  if (fita) {
    fita.visible = torcida && k > 0.02;
    fita.scale.set(1, Math.max(0.05, k), 1);
  }
}

// ---------------- lampada ----------------
let haloMat = null;
function materialHalo() {
  if (haloMat || !temDom) return haloMat;
  const t = texCanvas('halo', 128, 128, (ctx) => {
    const gr = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,250,235,1)');
    gr.addColorStop(0.18, 'rgba(255,226,160,0.75)');
    gr.addColorStop(0.5, 'rgba(255,200,120,0.18)');
    gr.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, 128, 128);
  });
  haloMat = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  return haloMat;
}

/**
 * Bocal (receptaculo) de parede/laje com lampada bulbo A60 (rosca E27). Origem na base, frente +z.
 * Partes: 'vidro' (troca de material ao acender) e o halo (sprite aditivo). Bornes F (alias R) e N atras.
 * userData.centroLuz: Vector3 (m) do centro do bulbo, para por a luz do comodo. Use acenderLampada(peca, acesa).
 */
export function bocalLampada({ acesa = false } = {}) {
  const g = peca('bocalLampada', {}, (c, m) => {
    c.add(m.porcelana, tornoZ([[0, 0], [3.6, 0], [3.7, 0.4], [3.4, 1.1], [2.3, 1.4], [2.1, 1.5], [0, 1.5]], 28));
    c.add(m.porcelana, cilZ(2.05, 3.8, 24).translate(0, 0, 1.4));
    c.add(m.porcelana, T(new THREE.TorusGeometry(2.05, 0.12, 6, 24), 0, 0, 5.2));
    for (const s of [-1, 1]) c.add(m.furo, T(cilZ(0.25, 0.02, 10), s * 2.8, 0, 1.0));
    // Rosca E27 da lampada (aneis) e contato.
    const perfil = [];
    for (let i = 0; i <= 8; i++) perfil.push([1.32 + (i % 2) * 0.1, 5.2 + i * 0.28]);
    c.add(m.aluminioRosca, tornoZ([[0.6, 5.0], ...perfil, [1.4, 7.6], [1.5, 7.7]], 20));
    c.add(m.preto, cilZ(0.55, 0.25, 12).translate(0, 0, 4.95));
    // Filamento (LED de filamento) visivel atraves do vidro.
    for (const x of [-0.45, 0, 0.45]) c.add(m.filamento, T(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 5).rotateX(PI / 2), x, 0, 11.2));
    const v = c.parte('vidro', [0, 0, 0]);
    v.add(m.vidroApagado, tornoZ([[1.5, 7.7], [2.2, 8.4], [2.9, 9.7], [3.0, 11.0], [2.85, 12.4], [2.35, 13.8], [1.45, 14.9], [0, 15.4]], 28));
    // Bornes atras (no fundo da base): plaquinha de latao e parafuso de cada lado.
    for (const [n, x] of [['F', -1.3], ['N', 1.3]]) {
      const xp = x + Math.sign(x) * 0.9;
      c.add(m.furo, T(cilZ(0.36, 0.02, 12), x, 0, -0.02));
      c.add(m.latao, T(cilZ(0.45, 0.06, 12), xp, 0, -0.06));
      c.parafuso(`parafuso:${n}`, [xp, 0, -0.06], { raio: 0.3, normal: '-z' });
      c.borne(n, [x, 0, 0], [0, 0, -1], `parafuso:${n}`);
    }
    return { extra: { centroLuz: cm(0, 0, 11.5) } };
  });
  g.userData.bornes.R = g.userData.bornes.F;
  const halo = new THREE.Sprite(materialHalo() ?? undefined);
  halo.name = 'halo';
  halo.position.copy(g.userData.centroLuz);
  halo.scale.setScalar(0.32);
  halo.visible = false;
  halo.renderOrder = 9;
  g.add(halo);
  g.userData.partes.halo = halo;
  g.userData.estado = { acesa: false };
  acenderLampada(g, acesa);
  return g;
}

// ---------------- fios ----------------
const corDoFio = (cor) => {
  if (typeof cor === 'number') return { hex: cor };
  const k = CORES_FIO.find((x) => x.cor === cor);
  return k ? { hex: new THREE.Color(k.hex).getHex(), listra: k.listra ? new THREE.Color(k.listra).getHex() : null } : { hex: new THREE.Color(cor ?? '#888').getHex() };
};
const matsFio = new Map();
/** Material da isolacao (compartilhado por cor). Verde-amarelo: listras longitudinais. */
export function materialFio(cor) {
  const chave = String(cor);
  if (matsFio.has(chave)) return matsFio.get(chave);
  const c = corDoFio(cor);
  let mat;
  if (c.listra && temDom) {
    const t = texCanvas('fio:' + chave, 64, 4, (ctx) => {
      ctx.fillStyle = '#' + new THREE.Color(c.hex).getHexString();
      ctx.fillRect(0, 0, 64, 4);
      ctx.fillStyle = '#' + new THREE.Color(c.listra).getHexString();
      ctx.fillRect(0, 0, 22, 4);
      ctx.fillRect(32, 0, 10, 4);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.42 });
  } else mat = new THREE.MeshStandardMaterial({ color: c.hex, roughness: 0.42 });
  matsFio.set(chave, mat);
  return mat;
}
/** Raios (cm) da isolacao e do cobre para a secao (mm2). */
export function raiosFio(secaoMm2 = 2.5) {
  const ext = (regras.diametroExternoCaboMm?.[String(secaoMm2)] ?? 3.4) / 20;
  const cobre = Math.sqrt(secaoMm2 / PI) / 10;
  return { ext, cobre };
}

/**
 * Ponta de fio: isolacao colorida + cobre exposto. Origem na ponta do cobre; o fio vai para -z.
 * decapeMm = comprimento do cobre exposto (0 = sem descascar).
 */
export function pontaDeFio({ cor = 'preto', secaoMm2 = 2.5, comprimentoCm = 12, decapeMm = 10 } = {}) {
  const g = peca('pontaDeFio', { secaoMm2, comprimentoCm, decapeMm }, (c, m) => {
    const { ext, cobre } = raiosFio(secaoMm2);
    const dec = decapeMm / 10;
    c.add(m.cobre, cilZ(cobre, dec + 0.05, 10).translate(0, 0, -dec - 0.05));
    c.add(m.cobre, T(new THREE.SphereGeometry(cobre, 10, 6), 0, 0, 0, { s: [1, 1, 0.5] }));
    // A isolacao vai numa parte so para trocar o material pela cor.
    const iso = c.parte('isolacao', [0, 0, 0]);
    iso.add(m.preto, cilZ(ext, comprimentoCm - dec, 12).translate(0, 0, -comprimentoCm));
    iso.add(m.preto, tornoZ([[cobre, -dec], [ext * 0.9, -dec - 0.05], [ext, -dec - 0.12]], 12));
    return { extra: { secaoMm2, decapeMm } };
  });
  const mat = materialFio(cor);
  g.userData.partes.isolacao.traverse((o) => o.isMesh && (o.material = mat));
  g.userData.cor = cor;
  return g;
}

// ---------- anilha de identificacao do fio (rodada 11) ----------
const GEO_ALVO_PONTA = new THREE.SphereGeometry(0.008, 6, 4);
const MAT_ALVO_PONTA = new THREE.MeshBasicMaterial({ visible: false });
const cacheAnilha = new Map();
function materialAnilha(texto) {
  if (cacheAnilha.has(texto)) return cacheAnilha.get(texto);
  const c = document.createElement('canvas');
  c.width = 32 + texto.length * 26;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4efe0';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#3a3a3a';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, c.width - 3, c.height - 3);
  ctx.fillStyle = '#111';
  ctx.font = '800 34px ui-monospace, "DejaVu Sans Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(texto, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  const placa = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false });
  const r = { placa, proporcao: c.width / c.height };
  cacheAnilha.set(texto, r);
  return r;
}
const _p = new THREE.Vector3();
/**
 * Anilha: luva branca em volta do fio (malha: a mira acha o fio por ela) e a plaquinha com o texto (sprite barato,
 * legivel de perto; some de longe, acima de ~1,6 m da camera). y local = ao longo do fio.
 */
export function criarAnilha(texto, raioFioCm = 0.18) {
  const g = new THREE.Group();
  g.name = 'anilha';
  const luva = new THREE.Mesh(new THREE.CylinderGeometry(raioFioCm * 1.6 * CM, raioFioCm * 1.6 * CM, 1.0 * CM, 8, 1, false), M().branco ?? new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 }));
  g.add(luva);
  const { placa, proporcao } = materialAnilha(texto);
  const sprite = new THREE.Sprite(placa);
  const alt = 0.62 * CM;
  sprite.scale.set(alt * proporcao, alt, 1);
  sprite.center.set(0.5, -0.25); // um pouco acima da luva
  sprite.renderOrder = 4;
  sprite.onBeforeRender = (_r, _c, camera) => {
    const d = camera.position.distanceTo(_p.setFromMatrixPosition(sprite.matrixWorld));
    placa.opacity = d < 1.1 ? 1 : d < 1.6 ? (1.6 - d) / 0.5 : 0;
  };
  g.add(sprite);
  g.userData = { texto, luva, sprite };
  return g;
}

/**
 * Fio em curva entre dois pontos (m, no espaco de quem recebe o fio): tubo numa curva de Bezier cubica que sai de
 * `de` na direcao `dirDe` e chega em `ate` vindo de `dirAte` (direcao para onde o fio sai do borne, como em
 * bornes[nome].dir). decapeMm > 0 deixa cobre exposto no fim. Nao vai para o cache: userData.atualizar(novos)
 * refaz a geometria (libera a antiga).
 */
export function fioCurvo({ de, ate, dirDe = new THREE.Vector3(0, 0, 1), dirAte = new THREE.Vector3(0, 0, 1), cor = 'preto', secaoMm2 = 2.5, decapeMm = 0, folga = 0.35, etiqueta = '', dano = null } = {}) {
  const g = new THREE.Group();
  g.name = 'fioCurvo';
  const iso = new THREE.Mesh(undefined, materialFio(cor));
  const cobre = new THREE.Mesh(undefined, M().cobre);
  // Alvo da mira (rodada 11): esfera invisivel (material.visible = false: nao desenha, mas o raio acerta) perto da
  // ponta, maior que o fio, para a mira em primeira pessoa pegar a ponta antes do fundo do quadro.
  const alvoPonta = new THREE.Mesh(GEO_ALVO_PONTA, MAT_ALVO_PONTA);
  alvoPonta.name = 'alvo-ponta';
  g.add(iso, cobre, alvoPonta);
  const params = { de: de.clone(), ate: ate.clone(), dirDe: dirDe.clone().normalize(), dirAte: dirAte.clone().normalize(), cor, secaoMm2, decapeMm, folga, etiqueta };
  // Rodada 23: capa derretida: cobre a mostra por dentro da isolacao murcha (dano: 'fio-isolacao' | 'fio-rompido').
  if (dano) M().cobreNu ??= new THREE.MeshStandardMaterial({ color: 0xf08a4a, roughness: 0.4, metalness: 0.15, emissive: 0x5c2608 });
  const cobreNu = dano ? new THREE.Mesh(undefined, M().cobreNu) : null;
  if (dano) {
    iso.material = materialChamuscado(materialFio(cor));
    g.add(cobreNu);
  }
  // Anilha (rodada 11): marcador do fio perto da ponta, com o texto da etiqueta (luva + plaquinha que olha a camera).
  let anilha = null;
  function construirAnilha(dec) {
    const texto = params.etiqueta || '';
    if (anilha && anilha.userData.texto !== texto) {
      g.remove(anilha);
      anilha.userData.luva.geometry.dispose();
      anilha = null;
    }
    if (!texto) return;
    if (!anilha) anilha = criarAnilha(texto, raiosFio(params.secaoMm2).ext);
    if (!anilha.parent) g.add(anilha);
    anilha.position.copy(params.ate).addScaledVector(params.dirAte, dec + 0.012);
    anilha.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), params.dirAte);
  }
  function construir() {
    const { ext, cobre: rc } = raiosFio(params.secaoMm2);
    const dec = (params.decapeMm / 1000);
    const fim = params.ate.clone().addScaledVector(params.dirAte, dec);
    const dist = params.de.distanceTo(fim);
    const k = dist * params.folga + 0.01;
    const curva = new THREE.CubicBezierCurve3(params.de, params.de.clone().addScaledVector(params.dirDe, k), fim.clone().addScaledVector(params.dirAte, k), fim);
    iso.geometry?.dispose();
    const partes = dano ? Math.min(110, Math.max(24, Math.ceil(dist / 0.0025))) : Math.max(12, Math.ceil(dist / 0.01));
    iso.geometry = new THREE.TubeGeometry(curva, partes, ext * CM, 8, false);
    if (dano) {
      cobreNu.geometry?.dispose();
      cobreNu.geometry = new THREE.TubeGeometry(curva, partes, rc * 1.25 * CM, 8, false);
      derreterTubo(iso.geometry, cobreNu.geometry, curva, partes, dano === 'fio-rompido');
    }
    // No tubo u corre ao longo e v em volta (no cilindro e o contrario): troca para a listra ficar longitudinal.
    const uv = iso.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * 20);
    cobre.geometry?.dispose();
    cobre.visible = dec > 0;
    if (dec > 0) {
      const geo = new THREE.CylinderGeometry(rc * CM, rc * CM, dec, 8);
      geo.translate(0, dec / 2, 0);
      cobre.geometry = geo;
      cobre.position.copy(params.ate);
      cobre.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), params.dirAte);
    } else cobre.geometry = new THREE.BufferGeometry();
    construirAnilha(dec);
    alvoPonta.position.copy(params.ate).addScaledVector(params.dirAte, dec + 0.012);
  }
  construir();
  g.userData = {
    tipo: 'fioCurvo',
    anilha: () => anilha,
    alvoPonta,
    params,
    atualizar(novos = {}) {
      for (const [k, v] of Object.entries(novos)) params[k] = v?.isVector3 ? v.clone() : v;
      if (novos.cor !== undefined && !dano) iso.material = materialFio(params.cor);
      construir();
    },
    descartar() {
      iso.geometry?.dispose();
      cobre.geometry?.dispose();
      cobreNu?.geometry?.dispose();
      anilha?.userData.luva.geometry.dispose();
    },
  };
  return g;
}

// ---------------- ferramentas (gizmo do close) ----------------

/** Chave de fenda de cabo vermelho. Origem na ponta; o cabo vai para +z (~21 cm). */
export function chaveDeFenda({ ponta = 'fenda' } = {}) {
  return peca('chaveDeFenda', { ponta }, (c, m) => {
    if (ponta === 'philips') c.add(m.acoEscuro, tornoZ([[0, 0], [0.18, 0.15], [0.3, 0.8], [0.3, 1.0]], 4));
    else c.add(m.acoEscuro, T(caixaG(0.55, 0.08, 0.9), 0, 0, 0.45));
    c.add(m.aco, cilZ(0.28, 9.5, 12).translate(0, 0, 0.8));
    c.add(m.aco, cilZ(0.42, 0.6, 12, 0.3).translate(0, 0, 10.0));
    c.add(m.vermelhoFerramenta, tornoZ([[0.45, 10.4], [0.8, 10.7], [1.05, 11.8], [1.2, 14], [1.3, 17.5], [1.25, 19.6], [0.9, 20.6], [0, 20.8]], 16));
    c.add(m.preto, T(new THREE.TorusGeometry(1.08, 0.16, 6, 18), 0, 0, 12.2));
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3;
      c.add(m.preto, T(caixaG(0.22, 0.1, 6.5), Math.cos(a) * 1.24, Math.sin(a) * 1.24, 16.2, { rz: a + PI / 2 }));
    }
    return { extra: { ferramenta: 'chave' } };
  });
}

/** Alicate desencapador (cabos isolados vermelho e azul). Origem na ponta das garras; o cabo vai para +z. */
export function alicateDesencapador() {
  return peca('alicateDesencapador', {}, (c, m) => {
    // Garras com os entalhes de decapar.
    for (const s of [-1, 1]) {
      c.add(m.acoEscuro, T(caixaG(0.5, 0.6, 5.5), s * 0.32, 0, 2.75));
      for (let i = 0; i < 4; i++) c.cx(m.preto, [s * 0.05 - 0.04, s * 0.05 + 0.04], [-0.31, 0.31], [1.3 + i * 0.75, 1.5 + i * 0.75]);
    }
    c.add(m.aco, T(cilZ(0.55, 0.9, 14).rotateY(PI / 2).translate(-0.45, 0, 0), 0, 0, 6.0));
    // Cabos abrindo em V.
    const cabo = (s, mat) => c.add(mat, tuboG([[s * 0.4, 0, 6.4], [s * 1.0, 0, 9], [s * 1.6, 0, 14], [s * 1.9, 0, 18.5]], 0.62));
    cabo(-1, m.vermelhoFerramenta);
    cabo(1, m.azulFerramenta);
    return { extra: { ferramenta: 'desencapador' } };
  });
}
const tuboG = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 16, r, 8, false);

// ---------------- animacao e estado ----------------

let matAlerta = null;
/** Caixa destacada (pendencia): o plastico amarelo fica vermelho. */
export function destacarCaixa(peca, alerta = true) {
  const m = M();
  matAlerta ??= new THREE.MeshStandardMaterial({ color: 0xe5484d, roughness: 0.6, emissive: 0x5a0d10 });
  peca.traverse((o) => {
    if (!o.isMesh) return;
    if (alerta && (o.material === m.caixa || o.material === m.caixaDentro)) {
      o.userData.matOriginal = o.material;
      o.material = matAlerta;
    } else if (!alerta && o.userData.matOriginal) o.material = o.userData.matOriginal;
  });
}

/** Marca o alvo de uma parte (posicao em m relativa ao pivo, rotacao em rad); animarPecas leva ate la. */
function alvo(parte, { dz = 0, rx = 0, ry = 0, rz = null, imediato = false } = {}) {
  if (!parte) return;
  const b = parte.userData.base;
  parte.userData.alvoAnim = { pos: b.pos.clone().add(new THREE.Vector3(0, 0, dz)), rx, ry, rz: rz ?? parte.userData.alvoAnim?.rz ?? 0 };
  if (imediato) {
    parte.position.copy(parte.userData.alvoAnim.pos);
    parte.rotation.set(rx, ry, parte.userData.alvoAnim.rz);
  }
}

/** Disjuntor/DR: alavanca para cima (ligado, janela vermelha) ou para baixo (desligado, verde). */
export function ligarDisjuntor(peca, ligado = true, { imediato = false } = {}) {
  const { partes } = peca.userData;
  alvo(partes.alavanca, { rx: ligado ? -ANG_ALAVANCA : ANG_ALAVANCA, imediato });
  const m = M();
  partes.janela?.traverse((o) => o.isMesh && (o.material = ligado ? m.janelaLigado : m.janelaDesligado));
  peca.userData.estado = { ...peca.userData.estado, ligado };
}

/** Interruptor: tecla basculante para um lado ou para o outro. tecla: qual delas, num conjunto (1, 2...). */
export function ligarInterruptor(peca, ligado = true, { imediato = false, tecla = 1 } = {}) {
  alvo(peca.userData.partes[`tecla:${tecla}`] ?? peca.userData.partes.tecla, { rx: ligado ? -0.09 : 0.09, imediato });
  peca.userData.estado = { ...peca.userData.estado, ligado };
}

/** Aperta (o parafuso desce ~1,5 mm girando) ou solta o parafuso do borne. */
export function apertarBorne(peca, nome, apertado = true, { imediato = false } = {}) {
  const b = peca.userData.bornes[nome];
  const p = peca.userData.partes[b?.parafuso ?? `parafuso:${nome}`];
  if (!p) return false;
  if (p.userData.alavanca) {
    // Conector (rodada 12): a alavanca deita (fechada) ou levanta (aberta).
    alvo(p, { rx: apertado ? 0 : -ANG_ALAVANCA_CONECTOR, rz: 0, imediato });
    p.userData.apertado = apertado;
    return true;
  }
  // A cabeca desce para dentro da peca (parafuso virado para -z, atras dos modulos, desce para +z).
  const giro = (p.userData.alvoAnim?.rz ?? 0) + (apertado ? 1 : -1) * PI * 5;
  alvo(p, { dz: apertado ? -0.0015 * (p.userData.sentido ?? 1) : 0, rz: giro, imediato });
  p.userData.apertado = apertado;
  return true;
}

/** Lampada: acesa (vidro emissivo + halo) ou apagada (vidro com reflexo). */
export function acenderLampada(peca, acesa = true) {
  const { partes } = peca.userData;
  const m = M();
  partes.vidro?.traverse((o) => o.isMesh && (o.material = acesa ? m.vidroAceso : m.vidroApagado));
  if (partes.halo) partes.halo.visible = acesa;
  peca.userData.estado = { ...peca.userData.estado, acesa };
}

// ---------------- danos (rodada 23) ----------------
const matsChamuscados = new Map();
/** O material da peca com cor por vertice (a fuligem escurece onde queimou). Um por material original. */
function materialChamuscado(m) {
  let r = matsChamuscados.get(m);
  if (!r) {
    r = m.clone();
    r.vertexColors = true;
    if ('roughness' in r) r.roughness = 0.95;
    if ('metalness' in r) r.metalness *= 0.35;
    if ('envMapIntensity' in r) r.envMapIntensity = 0.12;
    matsChamuscados.set(m, r);
  }
  return r;
}
const ruido = (a, b, c = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const entre01 = (x) => Math.max(0, Math.min(1, x));
/** Isolacao murcha em dois trechos perto da ponta (cobre a mostra), com bolhas nas beiras; rompido: o cobre falta. */
function derreterTubo(iso, nu, curva, partes, rompido) {
  const comp = curva.getLength();
  const cores = new Float32Array(iso.attributes.position.count * 3);
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  const trechos = [[0.024, 0.014], [0.068, 0.01]];
  for (let i = 0; i <= partes; i++) {
    const s = (1 - i / partes) * comp; // m ate a ponta
    curva.getPointAt(i / partes, p);
    const d = Math.min(...trechos.map(([c, meia]) => Math.abs(s - c) - meia)); // < 0: dentro do trecho sem capa
    const perto = 1 - entre01(d / 0.035);
    for (let j = 0; j <= 8; j++) {
      const k = i * 9 + j;
      const n = ruido(i, j % 8);
      const f = d < 0 ? 0.25 : d < 0.005 ? 1.3 + n * 0.55 : 1 + (n - 0.4) * 0.35 * perto;
      q.fromBufferAttribute(iso.attributes.position, k).sub(p).multiplyScalar(f);
      if (d >= 0 && d < 0.005) q.y -= 0.0007 * n; // escorreu
      iso.attributes.position.setXYZ(k, p.x + q.x, p.y + q.y, p.z + q.z);
      const claro = 1 - 0.93 * perto;
      cores.set([claro, claro * 0.94, claro * 0.88], k * 3);
      if (!rompido) continue;
      const vao = Math.abs(s - 0.022) < 0.0045;
      q.fromBufferAttribute(nu.attributes.position, k).sub(p).multiplyScalar(vao ? 0.001 : Math.abs(s - 0.022) < 0.007 ? 1.7 : 1);
      nu.attributes.position.setXYZ(k, p.x + q.x, p.y + q.y, p.z + q.z);
    }
  }
  iso.setAttribute('color', new THREE.BufferAttribute(cores, 3));
  iso.computeVertexNormals();
}
let matFuligem = null;
/** Mancha de fuligem (plano, m): na frente da peca e na parede por cima do eletroduto. */
export function manchaFuligem(largura, altura) {
  if (!matFuligem) {
    const t = temDom ? texCanvas('fuligem', 128, 128, (ctx) => {
      for (let i = 0; i < 46; i++) {
        const a = ruido(i, 1) * PI * 2, d = ruido(i, 2) ** 1.6 * 40, r = 12 + ruido(i, 3) * 18;
        const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(14,9,6,0.42)');
        g.addColorStop(1, 'rgba(14,9,6,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
      }
    }) : null;
    matFuligem = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  }
  const o = new THREE.Mesh(new THREE.PlaneGeometry(largura, altura), matFuligem);
  o.name = 'fuligem';
  return o;
}
/**
 * Derrete a peca perto dos bornes queimados (nomes; vazio = todos): o plastico afunda e escurece, com pingos e fuligem na
 * frente. So esta instancia (a geometria do cache fica inteira). Uma vez por peca.
 */
export function derreterPeca(peca, nomes = []) {
  if (peca.userData.derretida) return;
  peca.userData.derretida = true;
  const todos = Object.values(peca.userData.bornes);
  const quentes = nomes.map((n) => peca.userData.bornes[n]).filter(Boolean);
  const pontos = (quentes.length ? quentes : todos).map((b) => b.pos);
  if (!pontos.length) return;
  peca.updateMatrixWorld(true);
  const inv = peca.matrixWorld.clone().invert();
  const p = new THREE.Vector3(), alvoP = new THREE.Vector3(), rel = new THREE.Matrix4(), relInv = new THREE.Matrix4();
  const caixa = new THREE.Box3();
  const din = peca.userData.larguraModulos > 0;
  const RAIO = din ? 0.08 : 0.055;
  const malhas = [];
  peca.traverse((o) => o.isMesh && o.geometry?.attributes.position && o.material?.isMeshStandardMaterial && !o.material.transparent && malhas.push(o));
  for (const o of malhas) {
    rel.multiplyMatrices(inv, o.matrixWorld);
    relInv.copy(rel).invert();
    const g = o.geometry.clone();
    const pos = g.attributes.position;
    const cores = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(rel);
      caixa.expandByPoint(p);
      let d = Infinity;
      for (const b of pontos) {
        const k = p.distanceTo(b);
        if (k < d) [d, alvoP.x, alvoP.y, alvoP.z] = [k, b.x, b.y, b.z];
      }
      const f = entre01(1 - d / RAIO); // 1 no borne, 0 longe
      const n = ruido(Math.round(p.x * 2e4), Math.round(p.y * 2e4), Math.round(p.z * 2e4));
      const claro = 1 - 0.92 * entre01(f * 1.7);
      cores.set([claro, claro * (1 - 0.35 * f), claro * (1 - 0.6 * f)], i * 3); // do branco ao marrom e ao preto
      if (f > 0) {
        p.lerp(alvoP, (din ? 0.3 : 0.18) * f * f * (0.4 + n)); // murcha para o borne
        p.y -= (din ? 0.007 : 0.0035) * f * f * n; // escorre
        p.applyMatrix4(relInv);
        pos.setXYZ(i, p.x, p.y, p.z);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(cores, 3));
    g.computeVertexNormals();
    o.geometry = g;
    o.material = materialChamuscado(o.material);
  }
  // Pingos de plastico e fuligem na frente (a que se ve no mundo).
  const mat = M().fita;
  const frente = caixa.max.z;
  pontos.forEach((b, i) => {
    for (let k = 0; k < 5; k++) {
      const r = 0.0014 + ruido(i, k) * 0.0016;
      const gota = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), mat);
      gota.scale.set(1, 1.3 + ruido(k, i) * 1.5, 0.6);
      const lado = Math.sign(b.y) || 1;
      if (din) gota.position.set(b.x + (ruido(k, 7, i) - 0.5) * 0.012, b.y - lado * (0.001 + ruido(k, 8, i) * 0.016), PROF_CORPO * CM);
      else gota.position.set(b.x + (ruido(k, 7, i) - 0.5) * 0.013, b.y - ruido(k, 8, i) * 0.011, b.z + Math.sign(b.dir?.z || -1) * 0.0008);
      peca.add(gota);
    }
  });
  const meio = pontos.reduce((s, b) => s.add(b), new THREE.Vector3()).divideScalar(pontos.length);
  const m1 = manchaFuligem(din ? 0.03 * peca.userData.larguraModulos : 0.062, din ? 0.05 : 0.07);
  m1.position.set(meio.x, din ? meio.y * 0.85 : meio.y * 0.5, din ? PROF_CORPO * CM + 0.0006 : frente + 0.003);
  peca.add(m1);
}
/** Lampada queimada: vidro preto por dentro, sem halo (acenderLampada desfaz). */
export function queimarLampada(peca) {
  const m = M();
  m.vidroQueimado ??= new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 0.35, transparent: true, opacity: 0.93 });
  peca.userData.partes.vidro?.traverse((o) => o.isMesh && (o.material = m.vidroQueimado));
  if (peca.userData.partes.halo) peca.userData.partes.halo.visible = false;
}

/** Texto da etiqueta do disjuntor/DR/DPS (ex.: 'LIGHT', 'C1 Luz'). Vazio limpa. */
export function definirEtiqueta(peca, texto = '') {
  const et = peca.getObjectByName('etiqueta');
  if (!et) return;
  et.material = matTexto('etq:' + texto, [String(texto).toUpperCase()], { fundo: '#fbfaf5', w: 256, h: 96, peso: 800 });
}

/** Porta do quadro: 0 = fechada, 110 = toda aberta (graus). */
export function abrirPorta(peca, graus = 110, { imediato = false } = {}) {
  alvo(peca.userData.partes.porta, { ry: -THREE.MathUtils.degToRad(graus), imediato });
  peca.userData.estado.porta = graus;
}

/** Tampa interna do quadro: colocada (no lugar) ou tirada (some depois de sair para a frente). */
export function definirTampa(peca, colocada = true, { imediato = false } = {}) {
  const t = peca.userData.partes.tampa;
  if (!t) return;
  t.visible = true;
  alvo(t, { dz: colocada ? 0 : 0.06, imediato });
  t.userData.someAoChegar = !colocada;
  peca.userData.estado.tampa = colocada;
}

/** Botao de teste do DR: afunda e volta. */
export function apertarBotaoTeste(peca) {
  const b = peca.userData.partes.botao;
  if (!b) return;
  alvo(b, { dz: -0.0018 });
  b.userData.voltarEm = 0.18;
}

/** Leva as partes ate o alvo (chamar a cada quadro com a raiz que contem as pecas). */
export function animarPecas(raiz, dt) {
  const k = 1 - Math.exp(-dt * 16);
  raiz.traverse((o) => {
    const a = o.userData?.alvoAnim; // (userData.alvo e o alvo da mira, de eletrica/teste3d)
    if (!a) return;
    o.position.lerp(a.pos, k);
    o.rotation.x += (a.rx - o.rotation.x) * k;
    o.rotation.y += (a.ry - o.rotation.y) * k;
    o.rotation.z += (a.rz - o.rotation.z) * Math.min(1, k * 0.7);
    if (o.userData.voltarEm != null) {
      o.userData.voltarEm -= dt;
      if (o.userData.voltarEm <= 0) {
        o.userData.voltarEm = null;
        alvo(o, {});
      }
    }
    if (o.userData.someAoChegar && o.position.distanceTo(a.pos) < 0.002) o.visible = false;
  });
}

/** Bornes de uma peca no mundo: { nome: { pos: Vector3 mundo, dir: Vector3 mundo } }. */
export function bornesNoMundo(peca) {
  peca.updateMatrixWorld(true);
  const q = new THREE.Quaternion();
  peca.getWorldQuaternion(q);
  const r = {};
  for (const [n, b] of Object.entries(peca.userData.bornes)) r[n] = { pos: peca.localToWorld(b.pos.clone()), dir: b.dir.clone().applyQuaternion(q) };
  return r;
}

/** Lista para o catalogo (nome, criar). */
export const CATALOGO_PECAS = [
  { nome: 'Trilho DIN 35 mm', criar: () => trilhoDin({ modulos: 8 }) },
  { nome: 'Disjuntor 1P C10', criar: () => disjuntorDin({ polos: 1, correnteA: 10 }) },
  { nome: 'Disjuntor 2P C32', criar: () => disjuntorDin({ polos: 2, correnteA: 32 }) },
  { nome: 'DR bipolar 40 A 30 mA', criar: () => drBipolar() },
  { nome: 'DPS 20 kA', criar: () => dps() },
  { nome: 'Pente monofasico 4 polos', criar: () => penteDin({ fases: 1, polos: 4 }) },
  { nome: 'Pente bifasico 4 polos', criar: () => penteDin({ fases: 2, polos: 4 }) },
  { nome: 'Bornes com ponte (3)', criar: () => bornesDin({ pecas: 3 }) },
  { nome: 'Bornes azuis com ponte (5)', criar: () => bornesDin({ pecas: 5, cor: 'azul', modulos: 3 }) },
  { nome: 'Bornes sem ponte (3)', criar: () => bornesDin({ pecas: 3, ponte: false }) },
  { nome: 'Repartidor 1 entrada 6 saidas', criar: () => repartidorDin() },
  { nome: 'Trilho curto', criar: () => trilhoExtra({ modulos: 6 }) },
  { nome: 'Barramento de terra', criar: () => barramento({ tipo: 'terra' }) },
  { nome: 'Barramento de neutro', criar: () => barramento({ tipo: 'neutro' }) },
  { nome: 'Quadro aberto', criar: () => quadroDistribuicao() },
  { nome: 'Caixa 4x2 chumbada', criar: () => caixaEmbutir({ tipo: '4x2' }) },
  { nome: 'Caixa 4x4 chumbada', criar: () => caixaEmbutir({ tipo: '4x4' }) },
  { nome: 'Caixa octogonal', criar: () => caixaEmbutir({ tipo: 'octogonal' }) },
  { nome: 'Caixa de passagem 20x20', criar: () => caixaEmbutir({ tipo: '20x20' }) },
  { nome: 'Suporte 4x2', criar: () => suporte({ tipo: '4x2' }) },
  { nome: 'Suporte 4x4', criar: () => suporte({ tipo: '4x4' }) },
  { nome: 'Tomada 2P+T 10 A', criar: () => moduloTomada({ correnteA: 10 }) },
  { nome: 'Tomada 2P+T 20 A', criar: () => moduloTomada({ correnteA: 20 }) },
  { nome: 'Interruptor simples', criar: () => moduloInterruptor({ tipo: 'simples' }) },
  { nome: 'Interruptor paralelo', criar: () => moduloInterruptor({ tipo: 'paralelo' }) },
  { nome: 'Espelho 4x2', criar: () => espelho({ tipo: '4x2' }) },
  { nome: 'Espelho 4x4', criar: () => espelho({ tipo: '4x4' }) },
  { nome: 'Conector do chuveiro', criar: () => conectorChuveiro() },
  { nome: 'Disjuntor DR (DDR) C16', criar: () => drBipolar({ correnteA: 16, curva: 'C' }) },
  { nome: 'Bocal + lampada (acesa)', criar: () => bocalLampada({ acesa: true }) },
  { nome: 'Bocal + lampada (apagada)', criar: () => bocalLampada({ acesa: false }) },
  { nome: 'Ponta de fio 2,5 mm2', criar: () => pontaDeFio({ cor: 'preto', decapeMm: 12 }) },
  { nome: 'Ponta verde-amarelo', criar: () => pontaDeFio({ cor: 'verde-amarelo', decapeMm: 10 }) },
  { nome: 'Chave de fenda', criar: () => chaveDeFenda() },
  { nome: 'Alicate desencapador', criar: () => alicateDesencapador() },
];
