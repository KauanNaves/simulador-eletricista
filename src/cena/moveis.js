// Biblioteca de moveis, loucas e objetos de obra, parametrica e leve.
//
// Convencoes (valem para todas as funcoes):
// - Parametros em cm; o objeto devolvido esta em metros (1 unidade = 1 m), como o resto da cena.
// - Origem no chao (y = 0), no meio da face de tras (a que encosta na parede); frente para +z.
//   Excecoes: porta e janelas (origem no meio do vao, no centro da espessura da parede, parede ao longo de x),
//   boxVidro (canto da parede: ocupa +x e +z), ralo/balde/escada/sacos (centro da base) e
//   lampadaPendente (origem no gancho do teto; pendura para -y).
// - Cada objeto tem uma malha por material (geometrias fundidas) e as geometrias ficam em cache por
//   parametros: dois objetos iguais compartilham a mesma geometria. Materiais vem de criarMateriais().
// - userData: { tipo, params, pegada: {x1,z1,x2,z2} cm locais, alturaCm, obstaculos: [{x1,z1,x2,z2}] cm locais }.
//   Use colocar(obj, {x, z, y, girarGraus}) e obstaculosNoMundo(obj) para posicionar e ganhar colisao.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { criarMateriais } from './materiais.js';

const CM = 0.01;
const PI = Math.PI;

// ---------------- primitivas (tudo em cm) ----------------
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const m4 = new THREE.Matrix4();
const eul = new THREE.Euler();
const q = new THREE.Quaternion();

/** Aplica rotacao (rad, ordem YXZ), escala e translacao (cm) na geometria. */
function T(geo, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = null } = {}) {
  eul.set(rx, ry, rz, 'YXZ');
  q.setFromEuler(eul);
  m4.compose(new THREE.Vector3(x, y, z), q, s ? V3(s) : new THREE.Vector3(1, 1, 1));
  return geo.applyMatrix4(m4);
}

const caixaG = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const arredG = (w, h, d, r = 1, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.max(0.05, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)));
const cilG = (rt, rb, h, seg = 16, aberto = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, aberto);
const tornoG = (perfil, seg = 24) => new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const tuboG = (pts, r, seg = 16, rad = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V3)), seg, r, rad, false);

/** Junta geometrias por material; UV em metros por projecao na direcao da normal. */
class Montagem {
  constructor() {
    this.partes = new Map();
  }
  add(mat, geo) {
    if (!this.partes.has(mat)) this.partes.set(mat, []);
    this.partes.get(mat).push(geo);
    return geo;
  }
  /** Caixa pelos extremos (cm). r > 0 arredonda as arestas. */
  cx(mat, [x1, x2], [y1, y2], [z1, z2], r = 0, opc = {}) {
    const w = x2 - x1, h = y2 - y1, d = z2 - z1;
    const g = r > 0 ? arredG(w, h, d, r, opc.seg ?? 1) : caixaG(w, h, d);
    return this.add(mat, T(g, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, opc));
  }
  /** Barra de secao w x d (cm) de p1 a p2. */
  barra(mat, p1, p2, w, d = w, cilindrica = false) {
    const a = V3(p1), b = V3(p2);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const g = cilindrica ? cilG(w / 2, w / 2, len, 8) : caixaG(w, len, d);
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    m4.compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    return this.add(mat, g.applyMatrix4(m4));
  }
  /** Funde por material e devolve [{ geo, mat }] em metros. */
  fundir() {
    const out = [];
    for (const [mat, geos] of this.partes) {
      const prontas = geos.map((g0) => {
        let g = g0.index ? g0.toNonIndexed() : g0;
        for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
        if (!g.attributes.normal) g.computeVertexNormals();
        uvMetros(g);
        return g;
      });
      const geo = mergeGeometries(prontas, false);
      geo.scale(CM, CM, CM);
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      out.push({ geo, mat });
    }
    return out;
  }
}

// UV em metros: projeta no plano perpendicular ao eixo dominante da normal (textura em escala real).
function uvMetros(g) {
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) [u, v] = [p.getX(i), p.getZ(i)];
    else if (ax >= az) [u, v] = [p.getZ(i), p.getY(i)];
    else [u, v] = [p.getX(i), p.getY(i)];
    uv[i * 2] = u * CM;
    uv[i * 2 + 1] = v * CM;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

const cache = new Map();

/** Monta (ou pega do cache) e devolve um Group novo com malhas que compartilham geometria e material. */
function objeto(tipo, params, construir) {
  const chave = tipo + JSON.stringify(params);
  let item = cache.get(chave);
  if (!item) {
    const m = new Montagem();
    const extra = construir(m, criarMateriais(), params) || {};
    const partes = m.fundir();
    const caixa = new THREE.Box3();
    for (const { geo } of partes) caixa.union(geo.boundingBox);
    const pegada = { x1: caixa.min.x / CM, z1: caixa.min.z / CM, x2: caixa.max.x / CM, z2: caixa.max.z / CM };
    item = { partes, pegada, alturaCm: caixa.max.y / CM, baseCm: caixa.min.y / CM, extra };
    cache.set(chave, item);
  }
  const g = new THREE.Group();
  g.name = tipo;
  const mats = criarMateriais();
  for (const { geo, mat } of item.partes) {
    const malha = new THREE.Mesh(geo, mat);
    malha.castShadow = mat !== mats.vidro && mat !== mats.lampadaAcesa;
    malha.receiveShadow = mat !== mats.lampadaAcesa;
    g.add(malha);
  }
  g.userData = {
    tipo,
    params,
    pegada: item.pegada,
    alturaCm: item.alturaCm,
    baseCm: item.baseCm,
    obstaculos: item.extra.obstaculos ?? [item.pegada],
    ...item.extra.dados,
  };
  return g;
}

// ---------------- banheiro ----------------

/** Vaso sanitario com caixa acoplada (tampa fechada). */
export function vasoSanitario({ larguraCm = 37, profundidadeCm = 65, alturaCm = 78 } = {}) {
  return objeto('vasoSanitario', { larguraCm, profundidadeCm, alturaCm }, (m, M) => {
    const L = larguraCm, P = profundidadeCm, A = alturaCm;
    const sx = L / 2 / 17;
    const comp = P - 14;
    const sz = comp / 34;
    const zc = P - comp / 2;
    const bacia = tornoG([[9.5, 0], [9.2, 5], [10, 13], [13.2, 25], [16.2, 35], [17, 38.2], [16.6, 40], [0, 40]], 24);
    m.add(M.louca, T(bacia, 0, 0, zc, { s: [sx, 1, sz] }));
    m.add(M.louca, T(new THREE.TorusGeometry(15.2, 1.3, 6, 28), 0, 41, zc, { rx: PI / 2, s: [sx, sz, 0.7] }));
    m.add(M.louca, T(cilG(15.8, 15.6, 1.6, 28), 0, 42.6, zc + 0.6, { s: [sx, 1, sz] }));
    // Ligacao bacia-caixa e caixa acoplada.
    m.cx(M.louca, [-L * 0.3, L * 0.3], [0, 36], [6, 26], 4, { seg: 2 });
    const yCaixa = 40;
    m.cx(M.louca, [-L / 2 + 0.5, L / 2 - 0.5], [yCaixa, A - 2.6], [1, 19], 2.5, { seg: 2 });
    m.cx(M.louca, [-L / 2, L / 2], [A - 3, A], [0.5, 20], 1.2, { seg: 2 });
    m.add(M.metalCromado, T(cilG(2, 2, 0.8, 16), 0, A + 0.3, 10));
  });
}

/** Lavatorio: bancada de granito com frontao e saia, cuba oval de sobrepor, torneira e maos-francesas. */
export function lavatorio({ larguraCm = 60, profundidadeCm = 50, alturaCm = 85, espessuraCm = 3 } = {}) {
  return objeto('lavatorio', { larguraCm, profundidadeCm, alturaCm, espessuraCm }, (m, M) => {
    const L = larguraCm, P = profundidadeCm, A = alturaCm, e = espessuraCm;
    m.cx(M.granito, [-L / 2, L / 2], [A - e, A], [0, P], 0.3);
    m.cx(M.granito, [-L / 2, L / 2], [A, A + 10], [0, 2], 0.3);
    m.cx(M.granito, [-L / 2, L / 2], [A - e - 7, A - e], [P - 2, P], 0.3);
    // Cuba de sobrepor: casca torneada (por fora e por dentro).
    const cuba = tornoG([[0, 0], [8, 0.3], [12.5, 2.5], [15.5, 7], [16.8, 11.5], [17, 13], [16.4, 13.6], [15.4, 12.4], [14, 7.5], [11, 3.4], [6, 2.2], [0, 2]], 28);
    const sx = Math.min(22, L / 2 - 6) / 17, sz = Math.min(16.5, P / 2 - 7) / 17;
    const zc = P / 2 + 3;
    m.add(M.louca, T(cuba, 0, A, zc, { s: [sx, 1, sz] }));
    m.add(M.metalCromado, T(cilG(2, 2, 0.4, 12), 0, A + 2.1, zc));
    // Torneira de mesa: base, bica curva e alavanca.
    const zt = 6.5;
    m.add(M.metalCromado, T(cilG(2.2, 2.6, 4, 16), 0, A + 2, zt));
    m.add(M.metalCromado, tuboG([[0, A + 3, zt], [0, A + 22, zt], [0, A + 26.5, zt + 3.5], [0, A + 25.5, zt + 12], [0, A + 21, zt + 15]], 1.1, 20, 8));
    m.barra(M.metalCromado, [0, A + 24, zt - 1], [0, A + 29.5, zt - 4.5], 1.4, 1.4);
    // Maos-francesas.
    const tri = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(P * 0.62, 0), new THREE.Vector2(0, -P * 0.42)]);
    for (const x of [-L / 2 + 8, L / 2 - 9.5]) {
      m.add(M.suporte, T(new THREE.ExtrudeGeometry(tri, { depth: 1.5, bevelEnabled: false }), x, A - e, 0, { ry: -PI / 2 }));
    }
  });
}

/** Chuveiro eletrico (ducha), braco saindo da parede na altura do ponto. */
export function chuveiro({ alturaCm = 220, bracoCm = 30 } = {}) {
  return objeto('chuveiro', { alturaCm, bracoCm }, (m, M) => {
    const A = alturaCm, B = bracoCm;
    m.add(M.plasticoBranco, T(cilG(3.4, 3.4, 0.8, 16), 0, A, 0.4, { rx: PI / 2 }));
    m.add(M.plasticoBranco, tuboG([[0, A, 0.5], [0, A + 0.5, B * 0.5], [0, A - 0.5, B - 1], [0, A - 2, B]], 1.1, 10, 8));
    const corpo = tornoG([[0, -8.5], [8.2, -8.5], [9.3, -7.7], [9.4, -3], [8.8, -0.6], [6.4, 1.4], [3, 2.6], [0, 2.8]], 24);
    m.add(M.plasticoBranco, T(corpo, 0, A - 3, B));
    m.add(M.aluminio, T(cilG(8, 8, 0.5, 24), 0, A - 11.7, B));
    m.add(M.plasticoPreto, T(cilG(1.1, 1.1, 1.8, 10), 9.6, A - 7, B, { rz: PI / 2 }));
    return { obstaculos: [], dados: { semSombra: true } };
  });
}

/** Box de vidro de correr: lateral fixa e frente com folha fixa + folha de correr (aberta). Origem no canto da parede. */
export function boxVidro({ larguraCm = 90, profundidadeCm = 90, alturaCm = 190, soleiraCm = 3 } = {}) {
  return objeto('boxVidro', { larguraCm, profundidadeCm, alturaCm, soleiraCm }, (m, M) => {
    const L = larguraCm, P = profundidadeCm, y0 = soleiraCm, y1 = soleiraCm + alturaCm;
    const xl = L - 2.5, zf = P - 2.5, F = xl / 2 + 3;
    m.cx(M.vidro, [xl - 0.4, xl + 0.4], [y0 + 1, y1 - 2], [1, zf - 1]);
    m.cx(M.vidro, [1, F], [y0 + 1, y1 - 2], [zf - 1.2, zf - 0.4]);
    m.cx(M.vidro, [3, F + 2], [y0 + 1.5, y1 - 2.5], [zf + 0.4, zf + 1.2]);
    // Perfis de aluminio: trilhos de cima e de baixo, U na parede, canto e puxador.
    m.cx(M.aluminio, [0, L], [y1 - 2.5, y1 + 0.5], [zf - 2, zf + 2]);
    m.cx(M.aluminio, [xl - 1.5, xl + 1.5], [y1 - 2.5, y1 + 0.5], [0, P]);
    m.cx(M.aluminio, [0, xl + 1.5], [y0, y0 + 1.2], [zf - 2, zf + 2]);
    m.cx(M.aluminio, [xl - 1.5, xl + 1.5], [y0, y0 + 1.2], [0, P]);
    m.cx(M.aluminio, [0, 1.6], [y0, y1], [zf - 1.6, zf + 1.6]);
    m.cx(M.aluminio, [xl - 1.6, xl + 1.6], [y0, y1], [0, 1.6]);
    m.cx(M.aluminio, [xl - 1.6, xl + 1.6], [y0, y1], [zf - 1.6, zf + 1.6]);
    m.cx(M.aluminio, [F - 1, F + 1], [y0 + 85, y0 + 115], [zf + 1.4, zf + 3.4], 0.4);
    return { obstaculos: [{ x1: xl - 2, z1: 0, x2: xl + 2, z2: P }, { x1: 0, z1: zf - 2, x2: F, z2: zf + 2 }] };
  });
}

/** Ralo quadrado com grelha (origem no centro, no piso). */
export function ralo({ ladoCm = 15 } = {}) {
  return objeto('ralo', { ladoCm }, (m, M) => {
    const l = ladoCm / 2;
    m.cx(M.plasticoPreto, [-l + 1, l - 1], [0, 0.08], [-l + 1, l - 1]);
    m.cx(M.ralo, [-l, l], [0.1, 0.45], [-l, -l + 1.2]);
    m.cx(M.ralo, [-l, l], [0.1, 0.45], [l - 1.2, l]);
    m.cx(M.ralo, [-l, -l + 1.2], [0.1, 0.45], [-l, l]);
    m.cx(M.ralo, [l - 1.2, l], [0.1, 0.45], [-l, l]);
    const n = Math.max(3, Math.round(ladoCm / 2.6));
    for (let i = 1; i < n; i++) {
      const x = -l + 1.2 + ((2 * l - 2.4) * i) / n;
      m.cx(M.ralo, [x - 0.45, x + 0.45], [0.1, 0.4], [-l + 1, l - 1]);
    }
    return { obstaculos: [], dados: { semSombra: true } };
  });
}

// ---------------- portas e janelas ----------------

/**
 * Porta de madeira com batente, guarnicoes, dobradicas e macaneta de alavanca.
 * Origem no meio do vao, no piso, no centro da espessura da parede; parede ao longo de x; abre para +z.
 * vaoCm (opcional) e a largura do vao na parede: a folha fica vaoCm - 7. Sem vaoCm, a folha tem larguraCm.
 */
export function porta({ larguraCm = 80, alturaCm = 210, espessuraParedeCm = 15, aberturaGraus = 90, dobradica = 'esquerda', vaoCm = null, semFolha = false } = {}) {
  const V = vaoCm ?? larguraCm + 7;
  return objeto('porta', { V, alturaCm, espessuraParedeCm, aberturaGraus, dobradica, semFolha }, (m, M) => {
    const A = alturaCm, e = espessuraParedeCm, b = 3;
    const Lf = V - 2 * b - 0.6;
    const Af = A - b - 1;
    // Batente (dentro do vao) e guarnicoes (nas duas faces da parede).
    m.cx(M.madeira, [-V / 2, -V / 2 + b], [0, A], [-e / 2, e / 2]);
    m.cx(M.madeira, [V / 2 - b, V / 2], [0, A], [-e / 2, e / 2]);
    m.cx(M.madeira, [-V / 2, V / 2], [A - b, A], [-e / 2, e / 2]);
    for (const s of [-1, 1]) {
      const z = [s * e / 2, s * (e / 2 + 1)].sort((a, c) => a - c);
      m.cx(M.madeira, [-V / 2 - 5, -V / 2], [0, A + 5], z, 0.3);
      m.cx(M.madeira, [V / 2, V / 2 + 5], [0, A + 5], z, 0.3);
      m.cx(M.madeira, [-V / 2 - 5, V / 2 + 5], [A, A + 5], z, 0.3);
    }
    // Rodada 22 (Livre): a folha vira peca propria (folhaPorta, em src/cena/portas3d.js), que abre e fecha.
    if (semFolha) return { obstaculos: [], dados: { semSombra: true } };
    // Folha: montada fechada a partir da dobradica (x = 0, ao longo de +x) e girada.
    const esq = dobradica === 'esquerda';
    const xh = esq ? -V / 2 + b : V / 2 - b;
    const zh = e / 2 - 2.2;
    const ang = THREE.MathUtils.degToRad(aberturaGraus);
    // Esquerda: folha fechada ao longo de +x. Direita: ao longo de -x (giro de 180 graus; a folha e simetrica em z).
    const giro = new THREE.Matrix4().makeRotationY(esq ? -ang : ang + PI).premultiply(new THREE.Matrix4().makeTranslation(xh, 0, zh));
    const naFolha = (mat, g) => m.add(mat, g.applyMatrix4(giro));
    naFolha(M.madeira, T(arredG(Lf, Af, 3.5, 0.3, 1), Lf / 2 + 0.3, 1 + Af / 2, 0));
    for (const y of [20, Af / 2, Af - 20]) naFolha(M.metalCromado, T(caixaG(1.2, 9, 3.7), 0.3, y, 0));
    for (const s of [-1, 1]) {
      naFolha(M.metalCromado, T(arredG(4, 16, 0.8, 0.35), Lf - 5.5, 100, s * 2.15));
      naFolha(M.metalCromado, T(cilG(0.9, 0.9, 4, 10), Lf - 5.5, 105, s * 4.2, { rx: PI / 2 }));
      naFolha(M.metalCromado, T(arredG(12, 1.6, 1.6, 0.7), Lf - 10.5, 105, s * 6.2));
    }
    // Colisao so da folha (o batente fica dentro da parede).
    const cantos = [[0.3, -2], [Lf + 0.3, -2], [Lf + 0.3, 2], [0.3, 2]].map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(giro));
    const xs = cantos.map((c) => c.x), zs = cantos.map((c) => c.z);
    return { obstaculos: [{ x1: Math.min(...xs), z1: Math.min(...zs), x2: Math.max(...xs), z2: Math.max(...zs) }], dados: { semSombra: true } };
  });
}

/**
 * Rodada 22: so a folha da porta (madeira, dobradicas e macanetas), fechada ao longo de +x a partir da dobradica na
 * origem (x = 0), para girar em torno dela. Medidas de `porta()` (vao V, batente de 3 cm).
 */
export function folhaPorta({ vaoCm = 87, alturaCm = 210 } = {}) {
  return objeto('folhaPorta', { vaoCm, alturaCm }, (m, M) => {
    const b = 3;
    const Lf = vaoCm - 2 * b - 0.6;
    const Af = alturaCm - b - 1;
    m.add(M.madeira, T(arredG(Lf, Af, 3.5, 0.3, 1), Lf / 2 + 0.3, 1 + Af / 2, 0));
    for (const y of [20, Af / 2, Af - 20]) m.add(M.metalCromado, T(caixaG(1.2, 9, 3.7), 0.3, y, 0));
    for (const s of [-1, 1]) {
      m.add(M.metalCromado, T(arredG(4, 16, 0.8, 0.35), Lf - 5.5, 100, s * 2.15));
      m.add(M.metalCromado, T(cilG(0.9, 0.9, 4, 10), Lf - 5.5, 105, s * 4.2, { rx: PI / 2 }));
      m.add(M.metalCromado, T(arredG(12, 1.6, 1.6, 0.7), Lf - 10.5, 105, s * 6.2));
    }
    return { obstaculos: [], dados: { semSombra: true } };
  });
}

/** Janela basculante de aluminio com vidro mini-boreal (fosco). Origem como na porta; peitorilCm = altura do vao ao piso. */
export function janelaBasculante({ larguraCm = 60, alturaCm = 60, peitorilCm = 150, espessuraParedeCm = 15, aberturaGraus = 25 } = {}) {
  return objeto('janelaBasculante', { larguraCm, alturaCm, peitorilCm, espessuraParedeCm, aberturaGraus }, (m, M) => {
    const L = larguraCm, H = alturaCm, y0 = peitorilCm, e = espessuraParedeCm;
    moldura(m, M, L, H, y0, [-2, 2]);
    const n = Math.max(2, Math.round(H / 22));
    const hb = (H - 4) / n;
    const a = THREE.MathUtils.degToRad(aberturaGraus);
    for (let i = 0; i < n; i++) {
      const yc = y0 + 2 + hb * (i + 0.5);
      const op = { rx: -a };
      m.add(M.vidroFosco, T(caixaG(L - 6, hb - 2, 0.4), 0, yc, 0, op));
      m.add(M.aluminio, T(caixaG(L - 5, 1.2, 1.4), 0, yc + hb / 2 - 1, 0, op));
      m.add(M.aluminio, T(caixaG(L - 5, 1.2, 1.4), 0, yc - hb / 2 + 1, 0, op));
    }
    m.barra(M.aluminio, [L / 2 - 6, y0 + 8, 2], [L / 2 - 6, y0 + H - 8, 2 + Math.sin(a) * 8], 0.8, 0.8, true);
    m.cx(M.granito, [-L / 2 - 3, L / 2 + 3], [y0 - 2, y0], [-e / 2, e / 2 + 3], 0.3);
    return { obstaculos: [], dados: { semSombra: true } };
  });
}

/** Janela de correr de aluminio, duas folhas com vidro liso (uma aberta). */
export function janelaCorrer({ larguraCm = 120, alturaCm = 100, peitorilCm = 110, espessuraParedeCm = 15, aberta = 0.4 } = {}) {
  return objeto('janelaCorrer', { larguraCm, alturaCm, peitorilCm, espessuraParedeCm, aberta }, (m, M) => {
    const L = larguraCm, H = alturaCm, y0 = peitorilCm, e = espessuraParedeCm;
    moldura(m, M, L, H, y0, [-3, 3]);
    const lf = L / 2 + 1.5;
    const folhas = [
      { x: -L / 2 + 2 + lf / 2, z: -1.2 },
      { x: L / 2 - 2 - lf / 2 - aberta * (lf - 6), z: 1.2 },
    ];
    for (const f of folhas) {
      const x1 = f.x - lf / 2, x2 = f.x + lf / 2;
      m.cx(M.vidro, [x1 + 3, x2 - 3], [y0 + 5, y0 + H - 5], [f.z - 0.3, f.z + 0.3]);
      m.cx(M.aluminio, [x1, x2], [y0 + 2, y0 + 5], [f.z - 1, f.z + 1]);
      m.cx(M.aluminio, [x1, x2], [y0 + H - 5, y0 + H - 2], [f.z - 1, f.z + 1]);
      m.cx(M.aluminio, [x1, x1 + 3], [y0 + 2, y0 + H - 2], [f.z - 1, f.z + 1]);
      m.cx(M.aluminio, [x2 - 3, x2], [y0 + 2, y0 + H - 2], [f.z - 1, f.z + 1]);
    }
    m.cx(M.granito, [-L / 2 - 3, L / 2 + 3], [y0 - 2, y0], [-e / 2, e / 2 + 3], 0.3);
    return { obstaculos: [], dados: { semSombra: true } };
  });
}

function moldura(m, M, L, H, y0, [z1, z2]) {
  m.cx(M.aluminio, [-L / 2, L / 2], [y0, y0 + 2], [z1, z2]);
  m.cx(M.aluminio, [-L / 2, L / 2], [y0 + H - 2, y0 + H], [z1, z2]);
  m.cx(M.aluminio, [-L / 2, -L / 2 + 2], [y0, y0 + H], [z1, z2]);
  m.cx(M.aluminio, [L / 2 - 2, L / 2], [y0, y0 + H], [z1, z2]);
}

// ---------------- cozinha ----------------

/** Portas de armario (folgas, puxadores) numa faixa da frente. */
function portas(m, M, mat, x1, x2, y1, y2, zFrente, n, puxador = 'vertical') {
  const w = (x2 - x1) / n;
  for (let i = 0; i < n; i++) {
    const a = x1 + i * w + 0.25, b = x1 + (i + 1) * w - 0.25;
    m.cx(mat, [a, b], [y1 + 0.25, y2 - 0.25], [zFrente, zFrente + 1.8], 0.3);
    const xp = i % 2 === 0 ? b - 4 : a + 4;
    if (puxador === 'vertical') m.cx(M.aluminio, [xp - 0.6, xp + 0.6], [y2 - 22, y2 - 6], [zFrente + 1.8, zFrente + 3], 0.4);
    else m.cx(M.aluminio, [(a + b) / 2 - 8, (a + b) / 2 + 8], [y1 + 3, y1 + 4.2], [zFrente + 1.8, zFrente + 3], 0.4);
  }
}

/** Pia de cozinha: gabinete com portas, tampo inox com cuba e escorredor, torneira gourmet. */
export function piaCozinha({ larguraCm = 120, profundidadeCm = 55, alturaCm = 90 } = {}) {
  return objeto('piaCozinha', { larguraCm, profundidadeCm, alturaCm }, (m, M) => {
    const L = larguraCm, P = profundidadeCm, A = alturaCm;
    m.cx(M.mdfCinza, [-L / 2 + 1, L / 2 - 1], [0, 10], [2, P - 8]);
    m.cx(M.mdfBranco, [-L / 2, L / 2], [10, A - 3], [2, P - 5]);
    portas(m, M, M.mdfBranco, -L / 2, L / 2, 10, A - 3, P - 5, Math.max(2, Math.round(L / 45)));
    // Tampo com furo da cuba (4 pecas), cuba e frontao.
    const cw = Math.min(50, L * 0.42), cd = Math.min(34, P - 16), cxm = -L / 2 + 8 + cw / 2, cz = 8 + cd / 2 + 2;
    const yt = A - 3;
    const [hx1, hx2, hz1, hz2] = [cxm - cw / 2, cxm + cw / 2, cz - cd / 2, cz + cd / 2];
    m.cx(M.inox, [-L / 2, hx1], [yt, A], [0, P]);
    m.cx(M.inox, [hx2, L / 2], [yt, A], [0, P]);
    m.cx(M.inox, [hx1, hx2], [yt, A], [0, hz1]);
    m.cx(M.inox, [hx1, hx2], [yt, A], [hz2, P]);
    m.cx(M.inox, [-L / 2, L / 2], [yt - 2, A], [P - 0.8, P]);
    m.cx(M.inox, [-L / 2, L / 2], [A, A + 8], [0, 0.8]);
    const fundo = A - 18;
    m.cx(M.inox, [hx1, hx2], [fundo, fundo + 0.6], [hz1, hz2]);
    m.cx(M.inox, [hx1, hx1 + 0.6], [fundo, yt], [hz1, hz2]);
    m.cx(M.inox, [hx2 - 0.6, hx2], [fundo, yt], [hz1, hz2]);
    m.cx(M.inox, [hx1, hx2], [fundo, yt], [hz1, hz1 + 0.6]);
    m.cx(M.inox, [hx1, hx2], [fundo, yt], [hz2 - 0.6, hz2]);
    m.add(M.plasticoPreto, T(cilG(4, 4, 0.3, 16), cxm, fundo + 0.7, cz));
    for (let i = 0; i < 6; i++) {
      const x = hx2 + 8 + i * 4;
      if (x > L / 2 - 6) break;
      m.cx(M.inox, [x - 0.8, x + 0.8], [A, A + 0.3], [hz1 + 2, hz2 - 2]);
    }
    m.add(M.metalCromado, T(cilG(2.3, 2.6, 5, 16), cxm, A + 2.5, 4));
    m.add(M.metalCromado, tuboG([[cxm, A + 4, 4], [cxm, A + 32, 4], [cxm, A + 38, 10], [cxm, A + 34, 19], [cxm, A + 26, 20]], 1.2, 24, 8));
    m.barra(M.metalCromado, [cxm + 2, A + 12, 4], [cxm + 9, A + 13, 4], 1.4, 1.4);
  });
}

/** Fogao de piso 4 bocas: mesa de vidro, trempes de ferro, botoes na frente e forno com visor. */
export function fogao({ larguraCm = 52, profundidadeCm = 60, alturaCm = 85 } = {}) {
  return objeto('fogao', { larguraCm, profundidadeCm, alturaCm }, (m, M) => {
    const L = larguraCm, P = profundidadeCm, A = alturaCm;
    for (const x of [-L / 2 + 4, L / 2 - 4]) for (const z of [5, P - 5]) m.add(M.plasticoPreto, T(cilG(1.6, 1.6, 3, 8), x, 1.5, z));
    m.cx(M.esmalteBranco, [-L / 2, L / 2], [3, A - 1.2], [0, P], 1.2, { seg: 2 });
    m.cx(M.vidroPreto, [-L / 2 + 0.5, L / 2 - 0.5], [A - 1.4, A], [0.5, P - 0.5], 0.4);
    // Frente: painel de botoes, porta do forno com visor e puxador, gaveta.
    for (let i = 0; i < 5; i++) {
      const x = -L / 2 + 6 + (i * (L - 12)) / 4;
      m.add(M.plasticoPreto, T(cilG(2, 2.2, 2.2, 12), x, A - 7, P + 1, { rx: PI / 2 }));
    }
    m.cx(M.vidroPreto, [-L / 2 + 4, L / 2 - 4], [20, A - 22], [P - 0.2, P + 0.5], 0.3);
    m.cx(M.esmalteBranco, [-L / 2 + 1.5, L / 2 - 1.5], [A - 14, A - 12.6], [P, P + 0.6]);
    m.barra(M.aluminio, [-L / 2 + 6, A - 17, P + 3.5], [L / 2 - 6, A - 17, P + 3.5], 1.6, 1.6, true);
    for (const x of [-L / 2 + 6, L / 2 - 6]) m.barra(M.aluminio, [x, A - 17, P + 3.5], [x, A - 17, P], 1.2, 1.2, true);
    m.cx(M.esmalteBranco, [-L / 2 + 1.5, L / 2 - 1.5], [16.6, 17.4], [P, P + 0.6]);
    // Queimadores e trempes.
    const bocas = [[-L / 4, P * 0.3, 4.2], [L / 4, P * 0.3, 3.4], [-L / 4, P * 0.7, 3.4], [L / 4, P * 0.68, 4.6]];
    for (const [x, z, r] of bocas) {
      m.add(M.ferroFundido, T(cilG(r, r + 0.6, 1.6, 16), x, A + 0.8, z));
      m.add(M.ferroFundido, T(cilG(r * 0.6, r * 0.6, 0.6, 12), x, A + 1.8, z));
    }
    const yt = A + 3.2;
    for (const zz of [[1.5, P / 2 - 0.5], [P / 2 + 0.5, P - 1.5]]) {
      m.cx(M.ferroFundido, [-L / 2 + 1.5, L / 2 - 1.5], [yt, yt + 0.9], [zz[0], zz[0] + 0.9]);
      m.cx(M.ferroFundido, [-L / 2 + 1.5, L / 2 - 1.5], [yt, yt + 0.9], [zz[1] - 0.9, zz[1]]);
      for (const x of [-L / 2 + 1.5, -L / 4, 0, L / 4, L / 2 - 2.4]) m.cx(M.ferroFundido, [x, x + 0.9], [yt, yt + 0.9], zz);
      for (const x of [-L / 2 + 2, L / 2 - 2]) for (const z of zz) m.cx(M.ferroFundido, [x - 0.4, x + 0.4], [A, yt], [z - 0.4, z + 0.4]);
    }
  });
}

/** Geladeira duplex (freezer em cima), cantos arredondados e puxadores verticais. */
export function geladeira({ larguraCm = 70, profundidadeCm = 70, alturaCm = 180 } = {}) {
  return objeto('geladeira', { larguraCm, profundidadeCm, alturaCm }, (m, M) => {
    const L = larguraCm, P = profundidadeCm, A = alturaCm;
    m.cx(M.plasticoPreto, [-L / 2 + 2, L / 2 - 2], [0, 6], [2, P - 4]);
    m.cx(M.esmalteBranco, [-L / 2, L / 2], [5, A], [0, P - 5], 3, { seg: 2 });
    const yDiv = A - A * 0.3;
    m.cx(M.esmalteBranco, [-L / 2, L / 2], [6, yDiv - 0.5], [P - 5.4, P], 2.5, { seg: 2 });
    m.cx(M.esmalteBranco, [-L / 2, L / 2], [yDiv + 0.5, A], [P - 5.4, P], 2.5, { seg: 2 });
    const xp = L / 2 - 5;
    m.cx(M.aluminio, [xp - 1.2, xp + 1.2], [yDiv - 45, yDiv - 6], [P, P + 3.2], 1);
    m.cx(M.aluminio, [xp - 1.2, xp + 1.2], [yDiv + 5, yDiv + 30], [P, P + 3.2], 1);
  });
}

/** Armario aereo (origem no piso; o armario fica de alturaInstalacaoCm ate alturaInstalacaoCm + alturaCm). */
export function armarioAereo({ larguraCm = 120, alturaCm = 60, profundidadeCm = 33, alturaInstalacaoCm = 150 } = {}) {
  return objeto('armarioAereo', { larguraCm, alturaCm, profundidadeCm, alturaInstalacaoCm }, (m, M) => {
    const L = larguraCm, H = alturaCm, P = profundidadeCm, y0 = alturaInstalacaoCm;
    m.cx(M.mdfBranco, [-L / 2, L / 2], [y0, y0 + H], [0, P - 1.8]);
    portas(m, M, M.mdfBranco, -L / 2, L / 2, y0, y0 + H, P - 1.8, Math.max(1, Math.round(L / 40)), 'horizontal');
    return { obstaculos: [] };
  });
}

// ---------------- quarto e sala ----------------

/** Cama de casal: cabeceira de madeira, base box, colchao, travesseiros e colcha. Cabeceira na parede (z = 0). */
export function camaCasal({ larguraCm = 138, comprimentoCm = 188, alturaCm = 58 } = {}) {
  return objeto('camaCasal', { larguraCm, comprimentoCm, alturaCm }, (m, M) => {
    const W = larguraCm, C = comprimentoCm, A = alturaCm;
    const yB = A * 0.6;
    m.cx(M.madeira, [-W / 2 - 4, W / 2 + 4], [0, 110], [0, 4], 0.6);
    for (const x of [-W / 2 + 6, W / 2 - 6]) for (const z of [10, C - 4]) m.cx(M.madeiraEscura, [x - 2.5, x + 2.5], [0, 10], [z - 2.5, z + 2.5]);
    m.cx(M.tecido, [-W / 2, W / 2], [10, yB], [4, C + 4], 2);
    m.cx(M.tecidoCama, [-W / 2 + 1, W / 2 - 1], [yB, A], [5, C + 3], 5, { seg: 2 });
    for (const s of [-1, 1]) m.add(M.tecidoCama, T(arredG(W / 2 - 12, 12, 38, 5, 2), (s * W) / 4, A + 4, 28, { rx: -0.25 }));
    const z1 = C + 4 - C * 0.66;
    m.cx(M.tecidoColcha, [-W / 2 - 2, W / 2 + 2], [A - 1, A + 2], [z1, C + 6], 1.2);
    for (const s of [-1, 1]) m.cx(M.tecidoColcha, s < 0 ? [-W / 2 - 3, -W / 2 - 1] : [W / 2 + 1, W / 2 + 3], [A - 26, A + 1], [z1, C + 6], 0.8);
    m.cx(M.tecidoColcha, [-W / 2 - 3, W / 2 + 3], [A - 26, A + 1], [C + 5, C + 7], 0.8);
  });
}

/** Guarda-roupa com portas de abrir, maleiro em cima e rodape. */
export function guardaRoupa({ larguraCm = 160, profundidadeCm = 55, alturaCm = 220, portas: n = 3 } = {}) {
  return objeto('guardaRoupa', { larguraCm, profundidadeCm, alturaCm, n }, (m, M) => {
    const L = larguraCm, P = profundidadeCm, A = alturaCm;
    m.cx(M.mdfCinza, [-L / 2 + 1, L / 2 - 1], [0, 8], [1, P - 4]);
    m.cx(M.mdfBranco, [-L / 2, L / 2], [8, A], [0, P - 1.8]);
    portas(m, M, M.madeira, -L / 2, L / 2, 8, A - 42, P - 1.8, n);
    portas(m, M, M.madeira, -L / 2, L / 2, A - 42, A, P - 1.8, n, 'horizontal');
  });
}

/** Sofa de N lugares com bracos, almofadas de assento e de encosto. */
export function sofa({ larguraCm = 200, profundidadeCm = 90, alturaCm = 85, lugares = 3 } = {}) {
  return objeto('sofa', { larguraCm, profundidadeCm, alturaCm, lugares }, (m, M) => {
    const W = larguraCm, P = profundidadeCm, A = alturaCm, b = 16;
    for (const x of [-W / 2 + 6, W / 2 - 6]) for (const z of [6, P - 6]) m.add(M.madeiraEscura, T(cilG(1.8, 1.4, 10, 8), x, 5, z));
    m.cx(M.tecido, [-W / 2, W / 2], [10, 30], [0, P], 3, { seg: 2 });
    for (const s of [-1, 1]) m.cx(M.tecido, s < 0 ? [-W / 2, -W / 2 + b] : [W / 2 - b, W / 2], [28, 62], [0, P], 6, { seg: 2 });
    m.cx(M.tecido, [-W / 2 + b, W / 2 - b], [28, A - 6], [0, 16], 4, { seg: 2 });
    const cw = (W - 2 * b) / lugares;
    for (let i = 0; i < lugares; i++) {
      const x = -W / 2 + b + cw * (i + 0.5);
      m.cx(M.tecido, [x - cw / 2 + 0.6, x + cw / 2 - 0.6], [30, 44], [20, P - 1], 5, { seg: 2 });
      m.add(M.tecido, T(arredG(cw - 1.2, 40, 18, 7, 2), x, 60, 22, { rx: -0.2 }));
    }
  });
}

/** Rack com TV de N polegadas (16:9) sobre pedestal. */
export function rackTv({ larguraCm = 160, profundidadeCm = 40, alturaCm = 50, polegadas = 50 } = {}) {
  return objeto('rackTv', { larguraCm, profundidadeCm, alturaCm, polegadas }, (m, M) => {
    const L = larguraCm, P = profundidadeCm, A = alturaCm;
    for (const x of [-L / 2 + 5, L / 2 - 5]) for (const z of [5, P - 5]) m.cx(M.aluminio, [x - 1, x + 1], [0, 12], [z - 1, z + 1]);
    m.cx(M.madeiraEscura, [-L / 2, L / 2], [12, A], [0, P - 1.8], 0.5);
    const t = L / 3;
    portas(m, M, M.madeira, -L / 2, -L / 2 + t, 12, A, P - 1.8, 1, 'horizontal');
    portas(m, M, M.madeira, L / 2 - t, L / 2, 12, A, P - 1.8, 1, 'horizontal');
    m.cx(M.plasticoPreto, [-L / 2 + t + 1, L / 2 - t - 1], [14, A - 2], [P - 2.5, P - 1.6]);
    const d = polegadas * 2.54;
    const w = d * 0.8716, h = d * 0.4903;
    const zc = P / 2;
    m.cx(M.plasticoPreto, [-14, 14], [A, A + 1.2], [zc - 9, zc + 9], 0.5);
    m.cx(M.plasticoPreto, [-3, 3], [A + 1, A + 9], [zc - 1.5, zc + 0.5]);
    m.cx(M.plasticoPreto, [-w / 2, w / 2], [A + 7, A + 7 + h], [zc - 2.5, zc + 0.6], 0.5);
    m.cx(M.telaTV, [-w / 2 + 0.6, w / 2 - 0.6], [A + 7.8, A + 6.4 + h], [zc + 0.5, zc + 0.7]);
  });
}

// ---------------- area de servico ----------------

/** Tanque de lavar roupa com esfregador, sobre coluna, e torneira de parede. */
export function tanque({ larguraCm = 60, profundidadeCm = 55, alturaCm = 85 } = {}) {
  return objeto('tanque', { larguraCm, profundidadeCm, alturaCm }, (m, M) => {
    const L = larguraCm, P = profundidadeCm, A = alturaCm, e = 3, fundo = A - 28;
    m.cx(M.tanque, [-L * 0.22, L * 0.22], [0, fundo], [3, P * 0.6], 2);
    m.cx(M.tanque, [-L / 2, L / 2], [fundo, fundo + e], [0, P], 1.5);
    m.cx(M.tanque, [-L / 2, L / 2], [fundo, A], [0, e], 1);
    m.cx(M.tanque, [-L / 2, L / 2], [fundo, A], [P - e, P], 1);
    m.cx(M.tanque, [-L / 2, -L / 2 + e], [fundo, A], [0, P], 1);
    m.cx(M.tanque, [L / 2 - e, L / 2], [fundo, A], [0, P], 1);
    // Esfregador inclinado na metade da frente, com frisos.
    const ang = 0.42;
    const zc = P * 0.72;
    m.add(M.tanque, T(caixaG(L - 2 * e, 2, P * 0.48), 0, fundo + 12, zc, { rx: ang }));
    for (let i = 0; i < 8; i++) {
      const t = (i + 0.5) / 8 - 0.5;
      const zz = zc + t * P * 0.44 * Math.cos(ang);
      const yy = fundo + 13.2 - t * P * 0.44 * Math.sin(ang);
      m.add(M.tanque, T(caixaG(L - 2 * e - 4, 1, 1.2), 0, yy, zz, { rx: ang }));
    }
    m.add(M.plasticoPreto, T(cilG(2.5, 2.5, 0.4, 12), 0, fundo + e + 0.2, P * 0.25));
    m.add(M.metalCromado, T(cilG(2.4, 2.4, 1, 14), 0, A + 25, 0.5, { rx: PI / 2 }));
    m.add(M.metalCromado, tuboG([[0, A + 25, 0.5], [0, A + 25, 9], [0, A + 21, 13]], 1, 10, 8));
    m.add(M.metalCromado, T(cilG(1.2, 1.2, 4, 10), 0, A + 28, 6));
    return { obstaculos: [{ x1: -L / 2, z1: 0, x2: L / 2, z2: P }] };
  });
}

/** Maquina de lavar de abertura superior, com painel de comando atras. */
export function maquinaLavar({ larguraCm = 56, profundidadeCm = 60, alturaCm = 98 } = {}) {
  return objeto('maquinaLavar', { larguraCm, profundidadeCm, alturaCm }, (m, M) => {
    const L = larguraCm, P = profundidadeCm, A = alturaCm, yt = A - 12;
    for (const x of [-L / 2 + 4, L / 2 - 4]) for (const z of [4, P - 4]) m.add(M.plasticoPreto, T(cilG(2, 2, 2, 8), x, 1, z));
    m.cx(M.esmalteBranco, [-L / 2, L / 2], [2, yt], [0, P], 3, { seg: 2 });
    m.cx(M.plasticoBranco, [-L / 2 + 2, L / 2 - 2], [yt - 0.5, yt + 1.5], [15, P - 3], 1.5, { seg: 2 });
    m.cx(M.vidroPreto, [-L / 2 + 7, L / 2 - 7], [yt + 1.2, yt + 1.7], [20, P - 9], 2);
    m.cx(M.plasticoBranco, [-L / 2 + 15, -L / 2 + 21], [yt + 1.4, yt + 2.2], [P - 7, P - 4], 0.6);
    m.add(M.plasticoBranco, T(arredG(L, 13, 10, 2, 2), 0, yt + 5.5, 5.5, { rx: -0.25 }));
    m.add(M.vidroPreto, T(caixaG(14, 4, 0.6), -L / 6, yt + 6.5, 10.6, { rx: -0.25 }));
    m.add(M.mdfCinza, T(cilG(2.6, 2.6, 2, 16), L / 4, yt + 6, 11, { rx: PI / 2 - 0.25 }));
  });
}

// ---------------- obra ----------------

/** Escada de abrir de aluminio (aberta), com degraus e plataforma. Origem no centro da base. */
export function escadaAbrir({ alturaCm = 150, degraus = 4 } = {}) {
  return objeto('escadaAbrir', { alturaCm, degraus }, (m, M) => {
    const A = alturaCm, b1 = A * 0.33, b2 = A * 0.3, wb = 46, wt = 38;
    for (const s of [-1, 1]) {
      m.barra(M.aluminio, [(s * wb) / 2, 0, b1], [(s * wt) / 2, A - 3, 2], 2.2, 6);
      m.barra(M.aluminio, [(s * wb) / 2, 0, -b2], [(s * wt) / 2, A - 3, -2], 2.2, 3.5);
      m.add(M.borracha, T(caixaG(3, 2, 7), (s * wb) / 2, 1, b1));
      m.add(M.borracha, T(caixaG(3, 2, 4.5), (s * wb) / 2, 1, -b2));
      m.barra(M.aluminio, [(s * (wb - 2)) / 2, A * 0.42, b1 * 0.58], [(s * (wb - 2)) / 2, A * 0.42, -b2 * 0.58], 0.8, 2.5);
    }
    for (let i = 1; i <= degraus; i++) {
      const t = i / (degraus + 1);
      const w = wb + (wt - wb) * t;
      m.cx(M.aluminio, [-w / 2 + 1, w / 2 - 1], [t * (A - 3) - 1.2, t * (A - 3)], [b1 * (1 - t) - 4, b1 * (1 - t) + 4]);
    }
    m.cx(M.plasticoPreto, [-wt / 2 - 1, wt / 2 + 1], [A - 4, A], [-10, 12], 1);
  });
}

/** Balde de pedreiro (preto) com argamassa dentro e alca. Origem no centro da base. */
export function balde({ diametroCm = 32, alturaCm = 26, cheio = 0.55 } = {}) {
  return objeto('balde', { diametroCm, alturaCm, cheio }, (m, M) => {
    const R = diametroCm / 2, A = alturaCm, rb = R * 0.72;
    m.add(M.baldePreto, tornoG([[0, 0], [rb, 0], [rb + 0.2, 0.5], [R - 0.8, A - 2], [R, A - 1.4], [R + 0.2, A], [R - 0.7, A], [R - 1.6, A - 1.2], [rb - 0.9, 1.2], [0, 1.2]], 24));
    if (cheio > 0) {
      const y = 1.2 + (A - 2.4) * cheio;
      const r = rb - 0.9 + ((R - 1.6) - (rb - 0.9)) * cheio;
      m.add(M.contrapiso, T(cilG(r, r, 0.6, 24), 0, y, 0));
    }
    m.add(M.metalCromado, T(new THREE.TorusGeometry(R + 0.6, 0.3, 5, 16, PI), 0, A - 2, 0, { rx: -1.2 }));
    return { obstaculos: [{ x1: -R, z1: -R, x2: R, z2: R }] };
  });
}

/** Pilha de sacos de cimento de 50 kg (rotulo generico). Origem no centro da base. */
export function sacosCimento({ quantidade = 2 } = {}) {
  return objeto('sacosCimento', { quantidade }, (m, M) => {
    for (let i = 0; i < quantidade; i++) {
      const giro = (i % 2 ? 0.035 : -0.02) * (1 + (i % 3) * 0.3);
      const dx = i % 2 ? 1 : -0.8;
      const y = i * 12.2;
      m.add(M.papelSaco, T(arredG(68, 13, 44, 5, 2), dx, y + 6.5, 0, { ry: giro, s: [1, 0.95, 1] }));
      m.add(M.papelSacoRotulo, T(new THREE.PlaneGeometry(52, 30), dx, y + 12.9, 0, { rx: -PI / 2, ry: giro }));
    }
  });
}

/** Lampada de obra pendurada pelo fio (bocal + bulbo A60). Origem no gancho do teto; pendura para -y. */
export function lampadaPendente({ fioCm = 45 } = {}) {
  return objeto('lampadaPendente', { fioCm }, (m, M) => {
    const f = fioCm;
    m.add(M.fio, T(cilG(0.3, 0.3, f, 6), 0, -f / 2, 0));
    m.add(M.plasticoPreto, tornoG([[1.2, 0], [2.1, -0.6], [2.2, -5.8], [1.9, -6.6], [1.6, -6.6]].reverse(), 14).translate(0, -f, 0));
    m.add(M.lampadaAcesa, tornoG([[1.6, 0], [3.6, -1.4], [5.4, -3.3], [5.9, -5.5], [5.6, -7.4], [4.6, -9.2], [2.8, -10.6], [0, -11]].reverse(), 18).translate(0, -f - 6.4, 0));
    return { obstaculos: [], dados: { semSombra: true, centroLuzCm: { x: 0, y: -f - 12, z: 0 } } };
  });
}

// ---------------- utilitarios de cena ----------------

/** Posiciona um objeto da biblioteca: x, z, y em cm; girarGraus em torno de y (0 = frente para +z, 90 = frente para +x). */
export function colocar(obj, { x = 0, z = 0, y = 0, girarGraus = 0 } = {}) {
  obj.position.set(x * CM, y * CM, z * CM);
  obj.rotation.y = THREE.MathUtils.degToRad(girarGraus);
  obj.updateMatrixWorld(true);
  return obj;
}

/** Retangulos de colisao do objeto ja posicionado (cm, no mundo, eixo-alinhados). */
export function obstaculosNoMundo(obj, id = obj.name) {
  obj.updateMatrixWorld(true);
  return (obj.userData.obstaculos ?? []).map((r, i) => {
    const pts = [[r.x1, r.z1], [r.x2, r.z1], [r.x2, r.z2], [r.x1, r.z2]].map(([x, z]) => new THREE.Vector3(x * CM, 0, z * CM).applyMatrix4(obj.matrixWorld));
    const xs = pts.map((p) => p.x / CM), zs = pts.map((p) => p.z / CM);
    return { id: `${id}-${i}`, x1: Math.min(...xs), z1: Math.min(...zs), x2: Math.max(...xs), z2: Math.max(...zs) };
  });
}

/** Uma malha so com as sombras de contato (manchas suaves no piso) dos objetos que tocam o chao. */
export function sombrasDeContato(objetos, folgaCm = 6) {
  const geos = [];
  const caixa = new THREE.Box3();
  for (const o of objetos) {
    if (o.userData.semSombra || (o.userData.baseCm ?? 0) > 20) continue;
    caixa.setFromObject(o);
    const w = caixa.max.x - caixa.min.x + 2 * folgaCm * CM;
    const d = caixa.max.z - caixa.min.z + 2 * folgaCm * CM;
    const g = new THREE.PlaneGeometry(w, d).rotateX(-PI / 2);
    g.translate((caixa.min.x + caixa.max.x) / 2, (caixa.min.y > 0.05 ? caixa.min.y : 0) + 0.003, (caixa.min.z + caixa.max.z) / 2);
    geos.push(g);
  }
  if (!geos.length) return new THREE.Group();
  const malha = new THREE.Mesh(mergeGeometries(geos), criarMateriais().sombra);
  malha.name = 'sombras-contato';
  malha.renderOrder = 1;
  return malha;
}

/** Catalogo (pagina de conferencia e proxima rodada): nome, comodo e funcao com os parametros padrao. */
export const CATALOGO = [
  { nome: 'Vaso sanitario', comodo: 'banheiro', criar: () => vasoSanitario() },
  { nome: 'Lavatorio', comodo: 'banheiro', criar: () => lavatorio() },
  { nome: 'Chuveiro', comodo: 'banheiro', criar: () => chuveiro() },
  { nome: 'Box de vidro', comodo: 'banheiro', criar: () => boxVidro() },
  { nome: 'Ralo', comodo: 'banheiro', criar: () => ralo() },
  { nome: 'Porta 80x210', comodo: 'geral', criar: () => porta() },
  { nome: 'Janela basculante', comodo: 'geral', criar: () => janelaBasculante() },
  { nome: 'Janela de correr', comodo: 'geral', criar: () => janelaCorrer() },
  { nome: 'Pia de cozinha', comodo: 'cozinha', criar: () => piaCozinha() },
  { nome: 'Fogao 4 bocas', comodo: 'cozinha', criar: () => fogao() },
  { nome: 'Geladeira', comodo: 'cozinha', criar: () => geladeira() },
  { nome: 'Armario aereo', comodo: 'cozinha', criar: () => armarioAereo() },
  { nome: 'Cama de casal', comodo: 'quarto', criar: () => camaCasal() },
  { nome: 'Guarda-roupa', comodo: 'quarto', criar: () => guardaRoupa() },
  { nome: 'Sofa 3 lugares', comodo: 'sala', criar: () => sofa() },
  { nome: 'Rack com TV 50"', comodo: 'sala', criar: () => rackTv() },
  { nome: 'Tanque', comodo: 'servico', criar: () => tanque() },
  { nome: 'Maquina de lavar', comodo: 'servico', criar: () => maquinaLavar() },
  { nome: 'Escada de abrir', comodo: 'obra', criar: () => escadaAbrir() },
  { nome: 'Balde', comodo: 'obra', criar: () => balde() },
  { nome: 'Sacos de cimento', comodo: 'obra', criar: () => sacosCimento() },
  { nome: 'Lampada de obra', comodo: 'obra', criar: () => lampadaPendente() },
];
