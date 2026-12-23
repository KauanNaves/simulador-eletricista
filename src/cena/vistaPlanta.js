// Planta baixa: camera ortografica de cima, cotas em cm e rotulos em HTML sobre o canvas.
import * as THREE from 'three';
import { CM } from './construir.js';
import { limitesDaFase } from './planta.js';
import { criarMateriais } from './materiais.js';

const Y_PLANTA = 2.9; // acima das paredes (2,70 m), abaixo da laje escondida

/** Textos da planta, em cm. A cena projeta cada um na tela. */
const m2 = (v) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;

/** Casa gerada pelo editor: nome e area de cada comodo, box, quadro, portas e janelas. */
function rotulosDaCasa(fase) {
  const geo = fase.geometria;
  const r = [];
  for (const c of fase.comodos) {
    const l = geo.lampadas.find((k) => k.comodo === c.id);
    r.push({ texto: `${c.nome}\n${m2(c.areaM2)}`, x: l.x, z: l.z + 18, classe: 'comodo' });
  }
  for (const b of [].concat(fase.box || [])) r.push({ texto: 'Box', x: b.x + b.larguraCm / 2, z: b.z + b.profundidadeCm / 2, classe: 'item' });
  const q = geo.quadro;
  if (q) r.push({ texto: 'QD', x: q.x + (q.voltadoPara === '+x' ? 22 : q.voltadoPara === '-x' ? -22 : 0), z: q.z + (q.voltadoPara === '+z' ? 22 : q.voltadoPara === '-z' ? -22 : 0), classe: 'item destaque' });
  for (const a of geo.aberturas) {
    const meio = (a.inicio + a.fim) / 2;
    if (a.tipo === 'porta') r.push({ texto: `P${a.larguraCm}`, x: a.eixo === 'x' ? meio : a.linha, z: a.eixo === 'x' ? a.linha : meio, classe: 'cota' });
    else if (a.tipo === 'vao') r.push({ texto: `Vão ${a.larguraCm}`, x: a.eixo === 'x' ? meio : a.linha, z: a.eixo === 'x' ? a.linha : meio, classe: 'cota' });
  }
  return r;
}

export function rotulosDaPlanta(fase) {
  if (fase.tipo === 'casa') return rotulosDaCasa(fase);
  const geo = fase.geometria;
  const r = [];
  for (const a of geo.areas) {
    const c = fase.comodos.find((k) => k.id === a.comodo);
    r.push({ texto: `${c?.nome ?? a.comodo}\n${a.larguraCm} × ${a.profundidadeCm} cm`, x: a.x + a.larguraCm / 2 + (a.comodo === 'banheiro' ? -20 : 0), z: a.z + a.profundidadeCm / 2 + (a.comodo === 'banheiro' ? 20 : 0), classe: 'comodo' });
  }
  for (const b of [].concat(fase.box || [])) {
    r.push({ texto: `Box\n${b.larguraCm} × ${b.profundidadeCm}`, x: b.x + b.larguraCm / 2, z: b.z + b.profundidadeCm / 2, classe: 'item' });
  }
  const bc = geo.bancada;
  if (bc) r.push({ texto: 'Pia', x: (bc.x1 + bc.x2) / 2, z: (bc.z1 + bc.z2) / 2, classe: 'item' });
  const v = geo.vaso;
  if (v) r.push({ texto: 'Vaso', x: (v.x1 + v.x2) / 2, z: v.z2 + 10, classe: 'item' });
  const q = geo.quadro;
  if (q) r.push({ texto: 'Quadro (QD)', x: q.x, z: q.z - 22, classe: 'item destaque' });
  for (const p of [].concat(fase.porta || [])) {
    r.push({ texto: `Porta ${p.xFim - p.xInicio}`, x: (p.xInicio + p.xFim) / 2, z: 257.5, classe: 'cota' });
  }
  return r;
}

/** Linhas de cota: [{ de:{x,z}, ate:{x,z}, texto, lado:{x,z} }] em cm. */
export function cotasDaPlanta(fase) {
  if (fase.geometria.cotas) return fase.geometria.cotas;
  const banho = fase.geometria.areas.find((a) => a.comodo === 'banheiro');
  const corr = fase.geometria.areas.find((a) => a.comodo === 'corredor');
  const cotas = [
    { de: { x: banho.x, z: banho.z - 35 }, ate: { x: banho.x + banho.larguraCm, z: banho.z - 35 }, texto: `${banho.larguraCm}` },
    { de: { x: banho.x - 35, z: banho.z }, ate: { x: banho.x - 35, z: banho.z + banho.profundidadeCm }, texto: `${banho.profundidadeCm}` },
  ];
  if (corr) cotas.push({ de: { x: corr.x - 35, z: corr.z }, ate: { x: corr.x - 35, z: corr.z + corr.profundidadeCm }, texto: `${corr.profundidadeCm}` });
  return cotas;
}

function linhasDeCota(cotas) {
  const pts = [];
  const t = 6; // traco de amarracao (cm)
  for (const c of cotas) {
    const horizontal = c.de.z === c.ate.z;
    pts.push(c.de.x, 0, c.de.z, c.ate.x, 0, c.ate.z);
    for (const p of [c.de, c.ate]) {
      if (horizontal) pts.push(p.x, 0, p.z - t, p.x, 0, p.z + t);
      else pts.push(p.x - t, 0, p.z, p.x + t, 0, p.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.map((v) => v * CM), 3));
  const linhas = new THREE.LineSegments(geo, criarMateriais().cota);
  linhas.position.y = Y_PLANTA;
  return linhas;
}

function marcadorJogador() {
  const forma = new THREE.Shape();
  forma.moveTo(0, 0.22);
  forma.lineTo(0.13, -0.12);
  forma.lineTo(0, -0.05);
  forma.lineTo(-0.13, -0.12);
  forma.closePath();
  const geo = new THREE.ShapeGeometry(forma);
  geo.rotateX(-Math.PI / 2); // deita no piso: a ponta aponta para -z
  const m = new THREE.Mesh(geo, criarMateriais().jogador);
  const g = new THREE.Group();
  g.add(m);
  return g;
}

export function criarVistaPlanta(fase, camadaRotulos) {
  const lim = limitesDaFase(fase);
  const margem = 60;
  const larg = (lim.x2 - lim.x1 + margem * 2) * CM;
  const prof = (lim.z2 - lim.z1 + margem * 2) * CM;
  const centro = new THREE.Vector3(((lim.x1 + lim.x2) / 2) * CM, 0, ((lim.z1 + lim.z2) / 2) * CM);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.set(centro.x, 10, centro.z);
  camera.up.set(0, 0, -1); // norte (z = 0, parede do box) para cima na tela
  camera.lookAt(centro);

  const extras = new THREE.Group();
  extras.name = 'soPlanta';
  const cotas = cotasDaPlanta(fase);
  extras.add(linhasDeCota(cotas));
  const jogador = marcadorJogador();
  jogador.position.y = Y_PLANTA;
  extras.add(jogador);
  extras.visible = false;

  // Rotulos HTML.
  const itens = [
    ...rotulosDaPlanta(fase),
    ...cotas.map((c) => ({ texto: `${c.texto} cm`, x: (c.de.x + c.ate.x) / 2, z: (c.de.z + c.ate.z) / 2, classe: 'cota' })),
  ].map((r) => {
    const el = document.createElement('div');
    el.className = `rotulo-planta ${r.classe}`;
    el.textContent = r.texto;
    camadaRotulos.appendChild(el);
    return { ...r, el, v: new THREE.Vector3(r.x * CM, Y_PLANTA, r.z * CM) };
  });

  function ajustar(aspecto) {
    // Cabe a obra inteira na tela, mantendo a proporcao.
    let meiaL = larg / 2;
    let meiaP = prof / 2;
    // Tela em pe (celular): mais margem dos lados para os rotulos das paredes nao sairem da tela.
    if (aspecto < 0.8) meiaL *= 1.3;
    if (meiaL / meiaP < aspecto) meiaL = meiaP * aspecto;
    else meiaP = meiaL / aspecto;
    camera.left = -meiaL;
    camera.right = meiaL;
    camera.top = meiaP;
    camera.bottom = -meiaP;
    camera.updateProjectionMatrix();
  }

  // Rotulos que mudam com o estado (pontos, caixas, eletrodutos). Reaproveita os elementos.
  let dinamicos = [];
  function definirRotulos(lista) {
    while (dinamicos.length > lista.length) dinamicos.pop().el.remove();
    lista.forEach((r, i) => {
      if (!dinamicos[i]) {
        const el = document.createElement('div');
        camadaRotulos.appendChild(el);
        dinamicos[i] = { el, v: new THREE.Vector3() };
      }
      const d = dinamicos[i];
      d.el.className = `rotulo-planta ${r.classe}`;
      d.el.textContent = r.texto;
      d.v.set(r.x * CM, Y_PLANTA, r.z * CM);
    });
  }

  const tmp = new THREE.Vector3();
  function atualizar(posJogador, yaw, largura, altura) {
    jogador.position.x = posJogador.x;
    jogador.position.z = posJogador.z;
    jogador.rotation.y = yaw;
    for (const it of [...itens, ...dinamicos]) {
      tmp.copy(it.v).project(camera);
      it.el.style.transform = `translate(-50%, -50%) translate(${((tmp.x + 1) / 2) * largura}px, ${((1 - tmp.y) / 2) * altura}px)`;
    }
  }

  return { camera, extras, ajustar, atualizar, definirRotulos, Y_PLANTA };
}
