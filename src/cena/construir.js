// Monta a obra (paredes, piso, laje, box, loucas, porta, objetos de obra, quadro) a partir da fase.
// Escala: o modelo de dados esta em cm; na cena 1 unidade = 1 m (CM = 0,01).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { criarMateriais, configurarAOCantos } from './materiais.js';
import { blocosDaFase, limitesDaFase, facesDoBox, soleirasDoBox } from './planta.js';
import { lavatorio, vasoSanitario, ralo, porta, sacosCimento, balde, colocar, obstaculosNoMundo, sombrasDeContato } from './moveis.js';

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
 * Acabamento de cada face de parede: topo = corte (planta), corredor com bloco aparente no fundo
 * e chapisco na divisoria (a obra esta em fases), o resto rebocado.
 */
function acabamento(bloco, face) {
  if (face === '+y') return 'corte';
  if (bloco.id === 'fundo-corredor' && face === '-z') return 'bloco';
  if (bloco.id.startsWith('divisoria') && face === '+z') return 'chapisco';
  return 'reboco';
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
function moveisDaFase(fase) {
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
    por(porta({ vaoCm: fim - ini, alturaCm: v.alturaCm, espessuraParedeCm: esp, aberturaGraus: 90, dobradica: v.dobradica ?? 'direita' }), onde, true);
  }
  // Cenario de obra no corredor: sacos de cimento num canto e balde de argamassa.
  const corr = geo.areas.find((a) => a.comodo === 'corredor');
  if (corr) {
    const x2 = corr.x + corr.larguraCm, z2 = corr.z + corr.profundidadeCm;
    por(sacosCimento({ quantidade: 2 }), { x: x2 - 23, z: z2 - 36, girarGraus: 90 }, true);
    por(balde(), { x: corr.x + 22, z: corr.z + 24 }, true);
  }
  g.add(sombrasDeContato(objetos));
  return { grupo: g, obstaculos, objetos };
}

function adesivoQuadro() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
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
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function quadro(fase, mat) {
  const q = fase.geometria.quadro;
  const g = new THREE.Group();
  g.name = 'quadro';
  // Montado em z = q.z, voltado para -z (dentro do corredor).
  const sinal = q.voltadoPara === '-z' ? -1 : 1;
  const y1 = q.yCentroCm - q.alturaCm / 2;
  const y2 = q.yCentroCm + q.alturaCm / 2;
  const zFace = q.z + sinal * q.profundidadeCm;
  const caixa = caixaCm({ x1: q.x - q.larguraCm / 2, x2: q.x + q.larguraCm / 2, z1: Math.min(q.z, zFace), z2: Math.max(q.z, zFace), y1, y2 }, mat.quadroCaixa);
  g.add(caixa);
  const tampa = caixaCm({ x1: q.x - q.larguraCm / 2 - 1, x2: q.x + q.larguraCm / 2 + 1, z1: Math.min(zFace, zFace + sinal), z2: Math.max(zFace, zFace + sinal), y1: y1 - 1, y2: y2 + 1 }, mat.quadroTampa);
  g.add(tampa);
  // Fecho e visor dos disjuntores (faixa escura).
  const zFrente = zFace + sinal * 1.4;
  g.add(caixaCm({ x1: q.x + q.larguraCm / 2 - 4.5, x2: q.x + q.larguraCm / 2 - 3.5, z1: Math.min(zFace, zFrente), z2: Math.max(zFace, zFrente), y1: q.yCentroCm - 4, y2: q.yCentroCm + 4 }, mat.escuro));
  g.add(caixaCm({ x1: q.x - q.larguraCm / 2 + 4, x2: q.x + q.larguraCm / 2 - 8, z1: Math.min(zFace, zFace + sinal * 1.2), z2: Math.max(zFace, zFace + sinal * 1.2), y1: q.yCentroCm + 2, y2: q.yCentroCm + 8 }, mat.visor));
  const adesivo = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.07), new THREE.MeshStandardMaterial({ map: adesivoQuadro(), transparent: true, roughness: 0.6 }));
  adesivo.position.set(q.x * CM, (q.yCentroCm - 10) * CM, zFrente * CM);
  if (sinal < 0) adesivo.rotation.y = Math.PI;
  g.add(adesivo);
  return g;
}

/**
 * Monta a obra inteira. Devolve grupos nomeados para a cena ligar/desligar por vista:
 * `teto` some na planta baixa; `soPlanta` so aparece nela.
 * `obstaculos` (cm) sao os extras dos moveis (folha da porta, objetos de obra), alem de obstaculosDaFase.
 */
export function construirObra(fase) {
  const mat = criarMateriais();
  configurarAOCantos(fase);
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
  const moveis = moveisDaFase(fase);
  obra.add(moveis.grupo);
  obra.add(quadro(fase, mat));
  return { obra, teto, obstaculos: moveis.obstaculos };
}
