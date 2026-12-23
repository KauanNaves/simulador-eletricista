// Monta a obra (paredes, piso, laje, box, loucas, porta, objetos de obra, quadro) a partir da fase.
// Escala: o modelo de dados esta em cm; na cena 1 unidade = 1 m (CM = 0,01).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { criarMateriais, configurarAOCantos, definirAberturas } from './materiais.js';
import { texturaCanvas } from './texturas.js';
import { blocosDaFase, limitesDaFase, facesDoBox, soleirasDoBox } from './planta.js';
import * as BIBLIOTECA from './moveis.js';
import { lavatorio, vasoSanitario, ralo, porta, sacosCimento, balde, escadaAbrir, colocar, obstaculosNoMundo, sombrasDeContato, janelaBasculante, janelaCorrer } from './moveis.js';
import { JANELAS } from '../jogo/planta/catalogo.js';

export const CM = 0.01;

// UV em metros pela posicao no MUNDO, por face (u ao longo da face, v para cima; piso/teto: x e z).
// Pecas vizinhas (parede cortada pela porta, verga) continuam a textura sem emenda.
function uvMundo(geo) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    let u, v;
    if (ay > 0.5) [u, v] = [p.getX(i), p.getZ(i)];
    else if (ax > 0.5) [u, v] = [p.getZ(i) * Math.sign(-n.getX(i)), p.getY(i)];
    else [u, v] = [p.getX(i) * Math.sign(n.getZ(i)), p.getY(i)];
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** Caixa a partir de um retangulo em cm (x1,z1)-(x2,z2) e alturas y1..y2 em cm (UV em metros, no mundo). */
export function caixaCm({ x1, z1, x2, z2, y1, y2 }, material) {
  const w = (x2 - x1) * CM;
  const h = (y2 - y1) * CM;
  const d = (z2 - z1) * CM;
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(((x1 + x2) / 2) * CM, ((y1 + y2) / 2) * CM, ((z1 + z2) / 2) * CM);
  return new THREE.Mesh(uvMundo(geo), material);
}

// Ordem das faces da BoxGeometry: +x, -x, +y, -y, +z, -z.
const FACES = ['+x', '-x', '+y', '-y', '+z', '-z'];

/**
 * Parede ainda sem acabamento (a eletrica embutida vem antes do reboco): bloco ceramico aparente.
 * Trocar para 'reboco' quando existir a etapa de rebocar.
 */
export const PAREDE_SEM_ACABAMENTO = 'bloco';

/**
 * Acabamento de cada face de parede: topo = corte (planta). Banheiro: tudo em bloco aparente (e onde se
 * marcam os pontos e se chumbam as caixas), menos a divisoria do lado do corredor, ja chapiscada (a obra
 * esta em fases). Casa: o que viria rebocado ainda esta no bloco; a fachada e bloco com luz do dia.
 */
function acabamento(bloco, face) {
  if (face === '+y') return 'corte';
  if (bloco.pilar) return 'concreto';
  if (bloco.acabamentos) {
    const a = bloco.acabamentos[face] ?? 'reboco';
    return a === 'reboco' ? PAREDE_SEM_ACABAMENTO : a;
  }
  if (bloco.id.startsWith('divisoria') && face === '+z') return 'chapisco';
  return PAREDE_SEM_ACABAMENTO;
}

/** Paredes fundidas por acabamento: poucas chamadas de desenho para a obra toda. */
function paredes(fase, mat) {
  const g = new THREE.Group();
  g.name = 'paredes';
  const baldes = new Map();
  for (const b of blocosDaFase(fase)) {
    if (b.tipo !== 'parede' && b.tipo !== 'verga') continue;
    const geo = caixaCm(b).geometry.toNonIndexed();
    const pos = geo.attributes.position.array;
    const nrm = geo.attributes.normal.array;
    const uv = geo.attributes.uv.array;
    FACES.forEach((face, f) => {
      const k = acabamento(b, face);
      if (!baldes.has(k)) baldes.set(k, { p: [], n: [], uv: [] });
      const bd = baldes.get(k);
      bd.p.push(...pos.slice(f * 18, f * 18 + 18));
      bd.n.push(...nrm.slice(f * 18, f * 18 + 18));
      bd.uv.push(...uv.slice(f * 12, f * 12 + 12));
    });
  }
  for (const [k, bd] of baldes) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(bd.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(bd.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(bd.uv, 2));
    const m = new THREE.Mesh(geo, mat[k]);
    m.name = `paredes-${k}`;
    m.castShadow = k !== 'corte';
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** Plano (cm) com UV no mundo. */
function plano(larguraM, alturaM, material) {
  return new THREE.Mesh(new THREE.PlaneGeometry(larguraM, alturaM), material);
}

function revestimentoBox(fase, mat) {
  const g = new THREE.Group();
  g.name = 'box';
  const altura = [].concat(fase.box)[0]?.alturaRevestimentoCm ?? 200;
  const faces = [];
  for (const f of facesDoBox(fase)) {
    const len = (f.ate - f.de) * CM;
    const h = altura * CM;
    const m = plano(len, h);
    const meio = ((f.de + f.ate) / 2) * CM;
    const desloc = 0.002 * f.normal;
    if (f.eixo === 'x') {
      m.position.set(f.valor * CM + desloc, h / 2, meio);
      m.rotation.y = f.normal > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      m.position.set(meio, h / 2, f.valor * CM + desloc);
      m.rotation.y = f.normal > 0 ? 0 : Math.PI;
    }
    faces.push(m);
  }
  // Azulejo das paredes do box numa malha so (UV no mundo: as pecas casam na quina).
  if (faces.length) {
    const geos = faces.map((m) => {
      m.updateMatrix();
      return m.geometry.applyMatrix4(m.matrix);
    });
    const az = new THREE.Mesh(uvMundo(mergeGeometries(geos)), mat.azulejo);
    az.receiveShadow = true;
    g.add(az);
  }
  // Piso do box (porcelanato) e soleira de granito.
  for (const box of [].concat(fase.box)) {
    const piso = plano(box.larguraCm * CM, box.profundidadeCm * CM, mat.porcelanato);
    piso.geometry.rotateX(-Math.PI / 2).translate((box.x + box.larguraCm / 2) * CM, 0.002, (box.z + box.profundidadeCm / 2) * CM);
    uvMundo(piso.geometry);
    piso.receiveShadow = true;
    g.add(piso);
  }
  const altSoleira = fase.geometria.soleiraBox?.alturaCm ?? 3;
  for (const s of soleirasDoBox(fase)) {
    const sol = caixaCm({ ...s, y1: 0, y2: altSoleira }, mat.granito);
    sol.receiveShadow = true;
    g.add(sol);
  }
  return g;
}

/**
 * Coloca uma peca encostada na parede do comodo mais proxima do retangulo r (cm).
 * Devolve { x, z, girarGraus, largura, profundidade } para a biblioteca (frente para dentro do comodo).
 */
function encostar(fase, r) {
  const a = fase.geometria.areas.find((ar) => ar.comodo === r.comodo) ?? fase.geometria.areas[0];
  const ax2 = a.x + a.larguraCm, az2 = a.z + a.profundidadeCm;
  const cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2;
  const dist = [
    [Math.abs(r.z1 - a.z), { x: cx, z: r.z1, girarGraus: 0, largura: r.x2 - r.x1, profundidade: r.z2 - r.z1 }],
    [Math.abs(az2 - r.z2), { x: cx, z: r.z2, girarGraus: 180, largura: r.x2 - r.x1, profundidade: r.z2 - r.z1 }],
    [Math.abs(r.x1 - a.x), { x: r.x1, z: cz, girarGraus: 90, largura: r.z2 - r.z1, profundidade: r.x2 - r.x1 }],
    [Math.abs(ax2 - r.x2), { x: r.x2, z: cz, girarGraus: -90, largura: r.z2 - r.z1, profundidade: r.x2 - r.x1 }],
  ];
  return dist.sort((p, q) => p[0] - q[0])[0][1];
}

/** Loucas, porta e objetos de obra (biblioteca de moveis). Devolve { grupo, obstaculos, objetos }. */
function moveisDaFase(fase, { portasMoveis = false } = {}) {
  const g = new THREE.Group();
  g.name = 'moveis';
  const objetos = [];
  const obstaculos = [];
  const por = (obj, onde, colide = false) => {
    colocar(obj, onde);
    g.add(obj);
    objetos.push(obj);
    if (colide) obstaculos.push(...obstaculosNoMundo(obj));
    return obj;
  };
  const geo = fase.geometria;
  // Bancada e vaso: o motor e a colisao ja usam os retangulos da fase; aqui so o visual.
  if (geo.bancada) {
    const b = geo.bancada;
    const e = encostar(fase, b);
    por(lavatorio({ larguraCm: e.largura, profundidadeCm: e.profundidade, alturaCm: b.alturaCm, espessuraCm: b.espessuraCm }), e);
  }
  if (geo.vaso) {
    const e = encostar(fase, geo.vaso);
    por(vasoSanitario({ larguraCm: e.largura, profundidadeCm: e.profundidade }), e);
  }
  for (const box of [].concat(fase.box || [])) por(ralo(), { x: box.x + 42.5, z: box.z + 42.5 });
  // Porta de madeira aberta 90 graus para dentro do comodo.
  for (const v of [].concat(fase.porta || [])) {
    const parede = geo.paredes.find((p) => p.id === v.paredeId);
    if (!parede) continue;
    const area = geo.areas.find((a) => a.comodo === v.comodo);
    const emX = parede.x2 - parede.x1 >= parede.z2 - parede.z1;
    const ini = emX ? v.xInicio : v.zInicio, fim = emX ? v.xFim : v.zFim;
    const meioParede = emX ? (parede.z1 + parede.z2) / 2 : (parede.x1 + parede.x2) / 2;
    const meioArea = emX ? area.z + area.profundidadeCm / 2 : area.x + area.larguraCm / 2;
    const paraMais = meioArea > meioParede;
    const girar = emX ? (paraMais ? 0 : 180) : paraMais ? 90 : -90;
    const esp = emX ? parede.z2 - parede.z1 : parede.x2 - parede.x1;
    const onde = emX ? { x: (ini + fim) / 2, z: meioParede, girarGraus: girar } : { x: meioParede, z: (ini + fim) / 2, girarGraus: girar };
    // Rodada 22 (Livre): so o batente aqui; a folha que abre e fecha fica em src/cena/portas3d.js (colisao propria).
    por(porta({ vaoCm: fim - ini, alturaCm: v.alturaCm, espessuraParedeCm: esp, aberturaGraus: 90, dobradica: v.dobradica ?? 'direita', semFolha: portasMoveis }), onde, !portasMoveis);
  }
  // Cenario de obra no corredor: sacos de cimento num canto e balde de argamassa.
  const corr = geo.areas.find((a) => a.comodo === 'corredor');
  if (corr) {
    const x2 = corr.x + corr.larguraCm, z2 = corr.z + corr.profundidadeCm;
    // Longe do caminho da porta e da frente do quadro (o jogador nasce no meio do corredor).
    por(sacosCimento({ quantidade: 2 }), { x: x2 - 21, z: z2 - 36, girarGraus: 90 }, true);
    por(balde(), { x: corr.x + 20, z: corr.z + 15 }, true);
  }
  g.add(sombrasDeContato(objetos));
  return { grupo: g, obstaculos, objetos };
}

function adesivoQuadro() {
  return texturaCanvas(128, 128, (ctx) => {
  ctx.fillStyle = '#f2b705';
  ctx.beginPath();
  ctx.moveTo(64, 8);
  ctx.lineTo(122, 116);
  ctx.lineTo(6, 116);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.moveTo(70, 34);
  ctx.lineTo(48, 78);
  ctx.lineTo(64, 78);
  ctx.lineTo(56, 104);
  ctx.lineTo(82, 64);
  ctx.lineTo(66, 64);
  ctx.closePath();
  ctx.fill();
  });
}

// Giro (rad) que leva a frente local (+z) para o lado em que o quadro esta voltado.
const GIRO_QUADRO = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };

/** Quadro sobreposto a face da parede, voltado para `voltadoPara` (montado na origem com a frente para +z). */
function quadro(fase, mat) {
  const q = fase.geometria.quadro;
  const g = new THREE.Group();
  g.name = 'quadro';
  if (!q) return g;
  const L = q.larguraCm, y1 = q.yCentroCm - q.alturaCm / 2, y2 = q.yCentroCm + q.alturaCm / 2, P = q.profundidadeCm;
  g.add(caixaCm({ x1: -L / 2, x2: L / 2, z1: 0, z2: P, y1, y2 }, mat.quadroCaixa));
  g.add(caixaCm({ x1: -L / 2 - 1, x2: L / 2 + 1, z1: P, z2: P + 1, y1: y1 - 1, y2: y2 + 1 }, mat.quadroTampa));
  // Fecho (a esquerda de quem olha) e visor dos disjuntores (faixa escura), como no banheiro.
  const zFrente = P + 1.4;
  g.add(caixaCm({ x1: -L / 2 + 3.5, x2: -L / 2 + 4.5, z1: P, z2: zFrente, y1: q.yCentroCm - 4, y2: q.yCentroCm + 4 }, mat.escuro));
  g.add(caixaCm({ x1: -L / 2 + 8, x2: L / 2 - 4, z1: P, z2: P + 1.2, y1: q.yCentroCm + 2, y2: q.yCentroCm + 8 }, mat.visor));
  const adesivo = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.07), new THREE.MeshStandardMaterial({ map: adesivoQuadro(), transparent: true, roughness: 0.6 }));
  adesivo.position.set(0, (q.yCentroCm - 10) * CM, zFrente * CM);
  g.add(adesivo);
  g.position.set(q.x * CM, 0, q.z * CM);
  g.rotation.y = GIRO_QUADRO[q.voltadoPara] ?? 0;
  g.updateMatrixWorld(true);
  return g;
}

// ---------------- casa gerada pelo editor de planta ----------------

/**
 * Junta todas as malhas do grupo numa malha por material (geometria no espaco do grupo): a casa inteira
 * vira poucas chamadas de desenho. Devolve um grupo novo.
 */
export function fundirPorMaterial(grupo, nome = grupo.name) {
  grupo.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(grupo.matrixWorld).invert();
  const porMat = new Map();
  grupo.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!porMat.has(o.material)) porMat.set(o.material, { geos: [], sombra: o.castShadow, ordem: o.renderOrder });
    porMat.get(o.material).geos.push(geo);
  });
  const saida = new THREE.Group();
  saida.name = nome;
  for (const [mat, { geos, sombra, ordem }] of porMat) {
    const m = new THREE.Mesh(mergeGeometries(geos), mat);
    m.name = `${nome}-${mat.name || mat.type}`;
    m.castShadow = sombra;
    m.receiveShadow = true;
    m.renderOrder = ordem;
    saida.add(m);
    for (const g of geos) g.dispose();
  }
  return saida;
}

/** Caixas (cm) num material so, numa malha so. */
function caixasFundidas(rets, y1, y2, material, nome) {
  const geos = rets.map((r) => caixaCm({ ...r, y1, y2 }).geometry);
  const m = new THREE.Mesh(mergeGeometries(geos), material);
  m.name = nome;
  m.receiveShadow = true;
  return m;
}

const GIRO_NORMAL = (eixo, lado) => (eixo === 'x' ? (lado > 0 ? 0 : 180) : lado > 0 ? 90 : -90);

/** Itens de obra encostados nos cantos dos maiores comodos: escada, sacos de cimento e balde (no maximo 3). */
export function objetosDeObra(fase) {
  const maior = new Map();
  for (const a of fase.geometria.areas) {
    const m = maior.get(a.comodo);
    if (!m || a.larguraCm * a.profundidadeCm > m.larguraCm * m.profundidadeCm) maior.set(a.comodo, a);
  }
  const salas = [...maior.values()].filter((a) => a.larguraCm >= 150 && a.profundidadeCm >= 150).sort((p, q) => q.larguraCm * q.profundidadeCm - p.larguraCm * p.profundidadeCm);
  const r = [];
  const [a, b, c] = salas;
  if (a) r.push({ tipo: 'escadaAbrir', peca: escadaAbrir(), onde: { x: a.x + 40, z: a.z + 32, girarGraus: 35 } });
  const s = b ?? a;
  if (s) r.push({ tipo: 'sacosCimento', peca: sacosCimento({ quantidade: 3 }), onde: { x: s.x + s.larguraCm - 30, z: s.z + 42, girarGraus: 90 } });
  const d = c ?? a;
  if (d) r.push({ tipo: 'balde', peca: balde(), onde: { x: d.x + 24, z: d.z + d.profundidadeCm - 24 } });
  return r;
}

/** Portas, janelas, ralo e itens de obra da casa (moveis so com fase.mobiliada), fundidos por material. */
function moveisDaCasa(fase, { portasMoveis = false } = {}) {
  const g = new THREE.Group();
  g.name = 'moveis';
  const objetos = [];
  const obstaculos = [];
  const geo = fase.geometria;
  const por = (obj, onde, colide) => {
    colocar(obj, onde);
    g.add(obj);
    objetos.push(obj);
    if (colide) obstaculos.push(...obstaculosNoMundo(obj, `${obj.name}-${objetos.length}`));
    return obj;
  };
  for (const a of geo.aberturas || []) {
    if (a.tipo === 'vao') continue; // passagem: so o vao com a verga (blocosDaFase)
    const onde = a.eixo === 'x' ? { x: (a.inicio + a.fim) / 2, z: a.linha } : { x: a.linha, z: (a.inicio + a.fim) / 2 };
    if (a.tipo === 'porta') {
      por(porta({ vaoCm: a.fim - a.inicio, alturaCm: a.alturaCm, espessuraParedeCm: a.espessuraCm, aberturaGraus: 90, dobradica: a.dobradica, semFolha: portasMoveis }), { ...onde, girarGraus: GIRO_NORMAL(a.eixo, a.lado) }, !portasMoveis);
    } else {
      // granito do peitoril para o lado de fora (+z local)
      const fora = a.comodos?.[1] === 'exterior' ? -1 : 1;
      const j = JANELAS[a.modelo] ?? { larguraCm: a.larguraCm, alturaCm: a.alturaCm, peitorilCm: a.peitorilCm };
      const params = { larguraCm: j.larguraCm, alturaCm: j.alturaCm, peitorilCm: j.peitorilCm, espessuraParedeCm: a.espessuraCm };
      por(a.modelo === 'basculante' ? janelaBasculante(params) : janelaCorrer(params), { ...onde, girarGraus: GIRO_NORMAL(a.eixo, fora) }, false);
    }
  }
  // Rodada 7 (pedido do Kauan): a casa esta na fase da eletrica, entao nada de moveis, loucas nem ducha (a planta do
  // editor continua mostrando a mobilia). Fica o ralo do box (marca hidraulica) e poucos itens de obra nos cantos,
  // sem colisao (nao trancam porta) e fora da mira (o raycast ignora o grupo `moveis`).
  if (fase.mobiliada) {
    for (const m of geo.moveis || []) {
      const criar = BIBLIOTECA[m.tipo];
      if (typeof criar !== 'function') continue;
      por(criar(m.params ?? {}), { x: m.x, z: m.z, girarGraus: m.girarGraus }, m.colide !== false);
    }
  } else for (const o of objetosDeObra(fase)) por(o.peca, o.onde, false);
  for (const box of [].concat(fase.box || [])) por(ralo(), { x: box.x + box.larguraCm / 2, z: box.z + box.profundidadeCm / 2 }, false);
  g.add(sombrasDeContato(objetos));
  return { grupo: fundirPorMaterial(g, 'moveis'), obstaculos, objetos };
}

/** Terreno em volta da casa (chao de terra batida) e a cerca invisivel que segura o jogador. */
const MARGEM_TERRENO_CM = 700;
export function terrenoDaFase(fase) {
  const lim = limitesDaFase(fase);
  const t = { x1: lim.x1 - MARGEM_TERRENO_CM, z1: lim.z1 - MARGEM_TERRENO_CM, x2: lim.x2 + MARGEM_TERRENO_CM, z2: lim.z2 + MARGEM_TERRENO_CM };
  const e = 20;
  const cerca = [
    { id: 'cerca-n', x1: t.x1 - e, z1: t.z1 - e, x2: t.x2 + e, z2: t.z1 },
    { id: 'cerca-s', x1: t.x1 - e, z1: t.z2, x2: t.x2 + e, z2: t.z2 + e },
    { id: 'cerca-o', x1: t.x1 - e, z1: t.z1, x2: t.x1, z2: t.z2 },
    { id: 'cerca-l', x1: t.x2, z1: t.z1, x2: t.x2 + e, z2: t.z2 },
  ];
  return { ret: t, cerca };
}

/** Tampos de granito dos balcoes (rodada 9), numa malha so. Fica no grupo das paredes (a mira acerta). */
function tamposDaFase(fase, mat) {
  const ts = fase.geometria.tampos || [];
  if (!ts.length) return null;
  const m = new THREE.Mesh(mergeGeometries(ts.map((t) => caixaCm(t).geometry)), mat.granitoEscuro);
  m.name = 'tampos';
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Arremate de argamassa em cima das meias-paredes, numa malha so. */
function arrematesDaFase(fase, mat) {
  const as = fase.geometria.arremates || [];
  if (!as.length) return null;
  const m = new THREE.Mesh(mergeGeometries(as.map((a) => caixaCm(a).geometry)), mat.concreto);
  m.name = 'arremates';
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Junta no contrapiso onde passa uma Divisao (sem parede): marca de leve onde um comodo acaba e o outro comeca.
const JUNTA_CM = 1.2;
const materialJunta = new THREE.MeshStandardMaterial({ color: 0x3b3833, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
export function juntasDasDivisoes(fase) {
  const ds = fase.geometria.divisoes || [];
  if (!ds.length) return null;
  const e = JUNTA_CM / 2;
  const geos = ds.map((d) => {
    const r = d.eixo === 'x' ? { x1: d.x1, x2: d.x2, z1: d.z1 - e, z2: d.z1 + e } : { x1: d.x1 - e, x2: d.x1 + e, z1: d.z1, z2: d.z2 };
    const g = new THREE.PlaneGeometry((r.x2 - r.x1) * CM, (r.z2 - r.z1) * CM).rotateX(-Math.PI / 2);
    g.translate(((r.x1 + r.x2) / 2) * CM, 0.0005, ((r.z1 + r.z2) / 2) * CM);
    return g;
  });
  const m = new THREE.Mesh(mergeGeometries(geos), materialJunta);
  m.name = 'juntas-divisao';
  m.receiveShadow = true;
  return m;
}

function construirCasa(fase, mat, opcoes = {}) {
  const obra = new THREE.Group();
  obra.name = 'obra';
  const geo = fase.geometria;
  // Contrapiso sob comodos e paredes (a mesma pegada da laje): sem fresta entre parede e chao.
  // Os retangulos de cada comodo seguem em geometria.pisos para a proxima rodada (piso acabado por comodo).
  const contrapiso = caixasFundidas(geo.lajes, -8, 0, mat.contrapiso, 'contrapiso');
  obra.add(contrapiso);
  const juntas = juntasDasDivisoes(fase);
  if (juntas) obra.add(juntas);
  const terreno = terrenoDaFase(fase);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry((terreno.ret.x2 - terreno.ret.x1) * CM, (terreno.ret.z2 - terreno.ret.z1) * CM), mat.terreno);
  chao.geometry.rotateX(-Math.PI / 2).translate(((terreno.ret.x1 + terreno.ret.x2) / 2) * CM, -0.04, ((terreno.ret.z1 + terreno.ret.z2) / 2) * CM);
  uvMundo(chao.geometry);
  chao.name = 'terreno';
  chao.receiveShadow = true;
  obra.add(chao);

  const teto = new THREE.Group();
  teto.name = 'teto';
  const laje = caixasFundidas(geo.lajes, fase.peDireitoCm, fase.peDireitoCm + 12, mat.concreto, 'laje');
  laje.castShadow = true;
  teto.add(laje);
  obra.add(teto);

  const grupoParedes = paredes(fase, mat);
  const tampos = tamposDaFase(fase, mat);
  if (tampos) grupoParedes.add(tampos);
  const arremates = arrematesDaFase(fase, mat);
  if (arremates) grupoParedes.add(arremates);
  obra.add(grupoParedes);
  obra.add(revestimentoBox(fase, mat));
  const moveis = moveisDaCasa(fase, opcoes);
  obra.add(moveis.grupo);
  obra.add(quadro(fase, mat));
  return { obra, teto, obstaculos: [...moveis.obstaculos, ...terreno.cerca] };
}

/**
 * Monta a obra inteira. Devolve grupos nomeados para a cena ligar/desligar por vista:
 * `teto` some na planta baixa; `soPlanta` so aparece nela.
 * `obstaculos` (cm) sao os extras dos moveis (folha da porta, objetos de obra), alem de obstaculosDaFase.
 * opcoes.portasMoveis (rodada 22, Livre): a porta vem so com o batente (a folha e de src/cena/portas3d.js).
 */
export function construirObra(fase, opcoes = {}) {
  const mat = criarMateriais();
  configurarAOCantos(fase);
  definirAberturas([]); // obra nova: nenhuma caixa chumbada ainda (os materiais sao compartilhados)
  if (fase.tipo === 'casa') return construirCasa(fase, mat, opcoes);
  const lim = limitesDaFase(fase);
  const obra = new THREE.Group();
  obra.name = 'obra';

  const piso = caixaCm({ ...lim, y1: -5, y2: 0 }, mat.contrapiso);
  piso.name = 'contrapiso';
  piso.receiveShadow = true;
  obra.add(piso);

  const teto = new THREE.Group();
  teto.name = 'teto';
  const laje = caixaCm({ ...lim, y1: fase.peDireitoCm, y2: fase.peDireitoCm + 12 }, mat.concreto);
  laje.receiveShadow = true;
  laje.castShadow = true;
  teto.add(laje);
  obra.add(teto);

  obra.add(paredes(fase, mat));
  obra.add(revestimentoBox(fase, mat));
  const moveis = moveisDaFase(fase, opcoes);
  obra.add(moveis.grupo);
  obra.add(quadro(fase, mat));
  return { obra, teto, obstaculos: moveis.obstaculos };
}
