// Monta a obra (paredes, piso, laje, box, bancada, vaso, quadro) a partir da fase.
// Escala: o modelo de dados esta em cm; na cena 1 unidade = 1 m (CM = 0,01).
import * as THREE from 'three';
import { criarMateriais } from './materiais.js';
import { blocosDaFase, limitesDaFase, facesDoBox, soleirasDoBox } from './planta.js';

export const CM = 0.01;

// Ajusta as UVs de uma BoxGeometry para a textura repetir a cada `ladrilhoM` metros.
function uvPorMetro(geo, w, h, d, ladrilhoM = 1) {
  const uv = geo.attributes.uv;
  // Ordem das faces da BoxGeometry: +x, -x, +y, -y, +z, -z (4 vertices cada).
  const escalas = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = escalas[f];
    for (let i = f * 4; i < f * 4 + 4; i++) {
      uv.setXY(i, (uv.getX(i) * su) / ladrilhoM, (uv.getY(i) * sv) / ladrilhoM);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/** Caixa a partir de um retangulo em cm (x1,z1)-(x2,z2) e alturas y1..y2 em cm. */
export function caixaCm({ x1, z1, x2, z2, y1, y2 }, material) {
  const w = (x2 - x1) * CM;
  const h = (y2 - y1) * CM;
  const d = (z2 - z1) * CM;
  const geo = uvPorMetro(new THREE.BoxGeometry(w, h, d), w, h, d);
  const m = new THREE.Mesh(geo, material);
  m.position.set(((x1 + x2) / 2) * CM, ((y1 + y2) / 2) * CM, ((z1 + z2) / 2) * CM);
  return m;
}

function paredes(fase, mat) {
  const g = new THREE.Group();
  g.name = 'paredes';
  // +y (indice 2) recebe o material de corte: e o que aparece na planta baixa.
  const lados = [mat.reboco, mat.reboco, mat.corte, mat.reboco, mat.reboco, mat.reboco];
  for (const b of blocosDaFase(fase)) {
    if (b.tipo !== 'parede' && b.tipo !== 'verga') continue;
    const m = caixaCm(b, b.tipo === 'verga' ? mat.reboco : lados);
    m.name = b.id;
    g.add(m);
  }
  return g;
}

function revestimentoBox(fase, mat) {
  const g = new THREE.Group();
  g.name = 'box';
  const altura = [].concat(fase.box)[0]?.alturaRevestimentoCm ?? 200;
  for (const f of facesDoBox(fase)) {
    const len = (f.ate - f.de) * CM;
    const h = altura * CM;
    const geo = new THREE.PlaneGeometry(len, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len, uv.getY(i) * h);
    const m = new THREE.Mesh(geo, mat.impermeabilizado);
    const meio = ((f.de + f.ate) / 2) * CM;
    const desloc = 0.002 * f.normal;
    if (f.eixo === 'x') {
      m.position.set(f.valor * CM + desloc, h / 2, meio);
      m.rotation.y = f.normal > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      m.position.set(meio, h / 2, f.valor * CM + desloc);
      m.rotation.y = f.normal > 0 ? 0 : Math.PI;
    }
    g.add(m);
  }
  // Piso do box impermeabilizado, ralo e soleira.
  for (const box of [].concat(fase.box)) {
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(box.larguraCm * CM, box.profundidadeCm * CM), mat.impermeabilizado);
    piso.rotation.x = -Math.PI / 2;
    piso.position.set((box.x + box.larguraCm / 2) * CM, 0.002, (box.z + box.profundidadeCm / 2) * CM);
    g.add(piso);
    const ralo = caixaCm({ x1: box.x + 35, z1: box.z + 35, x2: box.x + 50, z2: box.z + 50, y1: 0, y2: 0.4 }, mat.ralo);
    g.add(ralo);
  }
  const altSoleira = fase.geometria.soleiraBox?.alturaCm ?? 3;
  for (const s of soleirasDoBox(fase)) g.add(caixaCm({ ...s, y1: 0, y2: altSoleira }, mat.granito));
  return g;
}

function bancada(fase, mat) {
  const b = fase.geometria.bancada;
  const g = new THREE.Group();
  g.name = 'bancada';
  g.add(caixaCm({ ...b, y1: b.alturaCm - b.espessuraCm, y2: b.alturaCm }, mat.granito));
  // Maos-francesas na parede.
  for (const z of [b.z1 + 8, b.z2 - 10]) {
    g.add(caixaCm({ x1: b.x2 - 30, x2: b.x2, z1: z, z2: z + 1.5, y1: b.alturaCm - 10, y2: b.alturaCm - b.espessuraCm }, mat.suporte));
  }
  // Cuba de sobrepor e torneira.
  const cx = ((b.x1 + b.x2) / 2 - 2) * CM;
  const cz = ((b.z1 + b.z2) / 2) * CM;
  const cuba = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.12, 20), mat.louca);
  cuba.scale.set(0.85, 1, 1.15);
  cuba.position.set(cx, b.alturaCm * CM + 0.06, cz);
  g.add(cuba);
  const fundo = new THREE.Mesh(new THREE.CircleGeometry(0.135, 20), mat.visor);
  fundo.rotation.x = -Math.PI / 2;
  fundo.scale.set(0.85, 1.15, 1);
  fundo.position.set(cx, b.alturaCm * CM + 0.121, cz);
  g.add(fundo);
  const torneira = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8), mat.metalCromado);
  torneira.rotation.z = Math.PI / 2;
  torneira.position.set((b.x2 - 10) * CM, b.alturaCm * CM + 0.25, cz);
  g.add(torneira);
  return g;
}

function vaso(fase, mat) {
  const v = fase.geometria.vaso;
  const g = new THREE.Group();
  g.name = 'vaso';
  const cx = ((v.x1 + v.x2) / 2) * CM;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.38, 16), mat.louca);
  base.scale.set(1, 1, 1.35);
  base.position.set(cx, 0.19, (v.z1 + 42) * CM);
  g.add(base);
  const assento = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 18), mat.louca);
  assento.scale.set(1, 1, 1.3);
  assento.position.set(cx, 0.395, (v.z1 + 42) * CM);
  g.add(assento);
  g.add(caixaCm({ x1: v.x1, x2: v.x2, z1: v.z1, z2: v.z1 + 17, y1: 38, y2: 78 }, mat.louca));
  return g;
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
 */
export function construirObra(fase) {
  const mat = criarMateriais();
  const lim = limitesDaFase(fase);
  const obra = new THREE.Group();
  obra.name = 'obra';

  const piso = caixaCm({ ...lim, y1: -5, y2: 0 }, mat.contrapiso);
  piso.name = 'contrapiso';
  obra.add(piso);

  const teto = new THREE.Group();
  teto.name = 'teto';
  teto.add(caixaCm({ ...lim, y1: fase.peDireitoCm, y2: fase.peDireitoCm + 12 }, mat.concreto));
  obra.add(teto);

  obra.add(paredes(fase, mat));
  obra.add(revestimentoBox(fase, mat));
  obra.add(bancada(fase, mat));
  obra.add(vaso(fase, mat));
  obra.add(quadro(fase, mat));
  return { obra, teto };
}
