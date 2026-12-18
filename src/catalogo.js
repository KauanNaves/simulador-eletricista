// Pagina de conferencia da biblioteca de moveis (so dev: `npm run dev` e abrir /catalogo.html).
// Mostra todos os itens de CATALOGO lado a lado, por comodo, com grade de 1 m, regua de 1 m e poste de 2 m.
// window.catalogo: { vista(x, y, z, alvoX, alvoY, alvoZ) em m, info() }.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CATALOGO, colocar } from './cena/moveis.js';
import { criarMateriais, definirAmbiente, definirAberturas } from './cena/materiais.js';
import { CATALOGO_PECAS, animarPecas, caixaEmbutir, suporte, moduloTomada, moduloInterruptor, espelho, ligarDisjuntor, abrirPorta, definirEtiqueta } from './cena/pecas.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);
definirAmbiente(renderer);
const M = criarMateriais();

const cena = new THREE.Scene();
cena.background = new THREE.Color(0x2a2d33);
cena.add(new THREE.HemisphereLight(0xeef1f5, 0x6b6257, 1.6));
const sol = new THREE.DirectionalLight(0xfff2e0, 2.2);
sol.position.set(-4, 12, -5);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 50 });
sol.target.position.set(0, 0, -12);
cena.add(sol.target);
sol.shadow.bias = -0.0005;
cena.add(sol);

// Piso de contrapiso (UV em metros) e grade de 1 m.
const geoPiso = new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2).translate(0, 0, -15);
const uv = geoPiso.attributes.uv;
for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60, uv.getY(i) * 60);
const piso = new THREE.Mesh(geoPiso, M.contrapiso);
piso.receiveShadow = true;
cena.add(piso);
const grade = new THREE.GridHelper(60, 60, 0x222222, 0x3a3a3a);
grade.position.set(0, 0.002, -15);
cena.add(grade);

function rotulo(texto, x, y, z) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(texto, 256, 62);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
  s.scale.set(0.9, 0.17, 1);
  s.position.set(x, y, z);
  cena.add(s);
}

// Regua listrada (10 cm por faixa).
const matAm = new THREE.MeshBasicMaterial({ color: 0xf2b705 });
const matPr = new THREE.MeshBasicMaterial({ color: 0x111111 });
function regua(x, z, vertical, metros) {
  for (let i = 0; i < metros * 10; i++) {
    const g = vertical ? new THREE.BoxGeometry(0.03, 0.1, 0.03) : new THREE.BoxGeometry(0.1, 0.01, 0.03);
    const m = new THREE.Mesh(g, i % 2 ? matPr : matAm);
    if (vertical) m.position.set(x, 0.05 + i * 0.1, z);
    else m.position.set(x + 0.05 + i * 0.1, 0.006, z);
    cena.add(m);
  }
}

// Pedaco de parede em volta de porta/janela (para ver o item no lugar).
function paredeComVao(x, z, vaoL, vaoH, y0, esp) {
  const L = vaoL + 80, H = 260;
  const pecas = [
    [-L / 2, -vaoL / 2, 0, H],
    [vaoL / 2, L / 2, 0, H],
    [-vaoL / 2, vaoL / 2, y0 + vaoH, H],
    [-vaoL / 2, vaoL / 2, 0, y0],
  ];
  for (const [x1, x2, y1, y2] of pecas) {
    if (y2 - y1 < 0.5) continue;
    const g = new THREE.BoxGeometry((x2 - x1) / 100, (y2 - y1) / 100, esp / 100);
    const m = new THREE.Mesh(g, M.reboco);
    m.position.set(x + (x1 + x2) / 200, (y1 + y2) / 200, z);
    m.castShadow = m.receiveShadow = true;
    cena.add(m);
  }
}

const porComodo = {};
for (const item of CATALOGO) (porComodo[item.comodo] ||= []).push(item);
const filas = [];
let z = 0;
let total = 0;
for (const [comodo, itens] of Object.entries(porComodo)) {
  let x = -6;
  rotulo(comodo.toUpperCase(), x - 1.2, 0.3, z + 0.6);
  regua(x - 1.6, z + 1.3, false, 1);
  regua(x - 1.6, z, true, 2);
  let fundo = 0;
  for (const item of itens) {
    const o = item.criar();
    const p = o.userData.pegada;
    const larg = (p.x2 - p.x1) / 100;
    const ehVao = ['porta', 'janelaBasculante', 'janelaCorrer'].includes(o.name);
    const pr = o.userData.params;
    const vao = pr.V ?? pr.larguraCm;
    const largVao = (vao + 80) / 100;
    const lx = ehVao ? x + largVao / 2 : x - p.x1 / 100;
    const y = o.name === 'lampadaPendente' ? 1.9 : 0;
    colocar(o, { x: lx * 100, z: z * 100, y: y * 100 });
    cena.add(o);
    if (ehVao) paredeComVao(lx, z, vao, pr.alturaCm, pr.peitorilCm ?? 0, pr.espessuraParedeCm);
    rotulo(item.nome, lx, Math.max(0.5, o.userData.alturaCm / 100 + (y || 0) + 0.25), z + 0.2);
    x += (ehVao ? largVao : larg) + 0.5;
    fundo = Math.max(fundo, (p.z2 - p.z1) / 100);
    total++;
  }
  filas.push({ comodo, z, x1: -7.6, x2: x });
  z -= Math.max(4.6, fundo + 3.6);
}

// ---------- pecas eletricas (pecas.js): bancada em z = 4 m, uma ao lado da outra ----------
const Z_PECAS = 4;
const bancada = new THREE.Mesh(new THREE.BoxGeometry(CATALOGO_PECAS.length * 0.32 + 0.6, 0.04, 0.5), M.mdfCinza);
bancada.position.set((CATALOGO_PECAS.length * 0.32) / 2 - 0.16, 0.98, Z_PECAS);
bancada.receiveShadow = true;
cena.add(bancada);
const pecas = [];
CATALOGO_PECAS.forEach((item, i) => {
  const p = item.criar();
  const caixa = new THREE.Box3().setFromObject(p);
  const c = caixa.getCenter(new THREE.Vector3());
  const raiz = new THREE.Group();
  raiz.position.set(i * 0.32, 1.0 - caixa.min.y + 0.002, Z_PECAS);
  p.position.set(-c.x, 0, -c.z);
  if (p.name === 'disjuntorDin' || p.name === 'drBipolar') {
    ligarDisjuntor(p, i % 2 === 0, { imediato: true });
    definirEtiqueta(p, i % 2 ? 'LIGHT' : 'TUG');
  }
  if (p.name === 'quadroDistribuicao') abrirPorta(p, 100, { imediato: true });
  p.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  raiz.add(p);
  cena.add(raiz);
  rotulo(item.nome, i * 0.32, 1.0 + (caixa.max.y - caixa.min.y) + 0.12, Z_PECAS + 0.05);
  pecas.push({ nome: item.nome, raiz, peca: p, tamanho: caixa.getSize(new THREE.Vector3()) });
});
// Parede de bloco com caixas chumbadas (testa o discard da boca) e uma tomada montada.
const parede = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, 0.14), M.bloco);
{
  const uv = parede.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * 1.0);
}
parede.position.set(-1.2, 1.5, Z_PECAS - 0.07);
cena.add(parede);
const aberturas = [];
const naParede = (obj, x, y) => {
  obj.position.set(-1.2 + x, 1.5 + y, Z_PECAS);
  cena.add(obj);
  return obj;
};
[['4x2', -0.35], ['4x4', -0.1], ['octogonal', 0.18]].forEach(([tipo, x]) => {
  const c = naParede(caixaEmbutir({ tipo }), x, 0.12);
  aberturas.push({ centro: c.position.clone(), eixo: 2, ...c.userData.abertura });
});
{
  const c = naParede(caixaEmbutir({ tipo: '4x2' }), 0.4, 0.12);
  aberturas.push({ centro: c.position.clone(), eixo: 2, ...c.userData.abertura });
  const s = naParede(suporte({ tipo: '4x2' }), 0.4, 0.12);
  const tom = moduloTomada();
  tom.position.copy(s.userData.posicoes[1]).add(new THREE.Vector3(0, 0.0115, 0));
  s.add(tom);
  const it = moduloInterruptor();
  it.position.copy(s.userData.posicoes[2]);
  s.add(it);
  naParede(espelho({ tipo: '4x2' }), 0.4, 0.12);
}
definirAberturas(aberturas);
pecas.push({ nome: 'Parede de bloco com caixas', raiz: parede, tamanho: new THREE.Vector3(1.2, 1.0, 0.1) });

const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 100);
camera.position.set(-1, 7, 6);
const orb = new OrbitControls(camera, renderer.domElement);
orb.target.set(-1, 0.6, z / 2);
orb.update();

function redimensionar() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', redimensionar);
redimensionar();
const relogio = new THREE.Timer();
renderer.setAnimationLoop(() => {
  relogio.update();
  animarPecas(cena, relogio.getDelta());
  renderer.render(cena, camera);
});

// Ver uma peca de cada vez: ?pecas na URL, setas do teclado ou os botoes.
let atual = 0;
function verPeca(i) {
  atual = (i + pecas.length) % pecas.length;
  const p = pecas[atual];
  const alvo = p.raiz.getWorldPosition(new THREE.Vector3());
  alvo.y += p.raiz === parede ? 0 : p.tamanho.y / 2;
  const d = Math.max(p.tamanho.x, p.tamanho.y, p.tamanho.z) * 2.1 + 0.06;
  camera.position.set(alvo.x + d * 0.45, alvo.y + d * 0.35, alvo.z + d);
  orb.target.copy(alvo);
  orb.update();
  info.textContent = `${atual + 1}/${pecas.length} · ${p.nome} · ← → troca de peça`;
}
const info = document.querySelector('#info');
addEventListener('keydown', (e) => {
  if (e.code === 'ArrowRight') verPeca(atual + 1);
  if (e.code === 'ArrowLeft') verPeca(atual - 1);
});
for (const [id, d] of [['ant', -1], ['prox', 1]]) document.querySelector('#' + id)?.addEventListener('click', () => verPeca(atual + d));
if (new URLSearchParams(location.search).has('pecas')) verPeca(Number(new URLSearchParams(location.search).get('pecas')) || 0);

window.catalogo = {
  vista(x, y, zz, ax, ay, az) {
    camera.position.set(x, y, zz);
    orb.target.set(ax, ay, az);
    orb.update();
  },
  filas,
  /** Enquadra a peca i (pecas eletricas e a parede de bloco no fim). */
  peca: (i) => verPeca(i),
  pecas: () => pecas.map((p) => p.nome),
  info: () => ({ itens: total, chamadas: renderer.info.render.calls, triangulos: renderer.info.render.triangles }),
};
