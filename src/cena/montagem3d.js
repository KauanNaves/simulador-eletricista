// Etapas 7 (ligar modulos) e 8 (montar quadro) no 3D. Tudo DERIVADO de estado.montagem (fonte da verdade):
// cada caixa com fios mostra as pontas (decape visivel), o modulo (na mao, de costas, enquanto liga; depois
// parafusado no suporte), os fios ligados (fioCurvo da caixa ate o borne), os parafusos apertados e o espelho;
// o quadro (pecas.quadroDistribuicao) mostra o geral ja ligado, os componentes do trilho com etiqueta, os fios
// (descem pela calha da direita e sobem ate a saida do disjuntor ou o furo da barra), parafusos e tampa.
// Pecas e partes ficam entre os redesenhos (so mudam quando o estado muda): parafusos giram, o modulo vai para
// a caixa, o espelho e os componentes chegam deslizando e os fios fazem a curva ate o borne.
//
// API: criarMontagem3d({ fase, obra, camera, canvas }) → { grupo, alvos (malhas para a mira), desenhar(estado,
//   { ativo, foco }), animar(dt), enquadramento(onde), naTela(onde) (candidatos do toque, px), centrosTrilho(),
//   selecionar(fio), decapeAoVivo(fio, mm), apertoAoVivo(borne, frac), arrastarPonta(fio, x, y, borne),
//   soltarPonta(fio), fantasma(componente, posicao), moverComponente(id, x, y, posicao), soltarComponente(id),
//   bornesNoMundoDe(onde) }.
import * as THREE from 'three';
import {
  quadroDistribuicao, disjuntorDin, drBipolar, dps, encaixarNoQuadro, POSICAO_GERAL, abrirPorta, definirTampa, definirEtiqueta,
  apertarBorne, fioCurvo, moduloTomada, moduloInterruptor, suporte, espelho as espelhoPeca, bocalLampada, conectorChuveiro,
  MODULO_DIN_CM, TRILHO_ALTURA_CM, animarPecas, raiosFio, materialFio, DIMENSOES_CAIXA, ligarDisjuntor,
  conectorAlavanca, emendaTorcida, definirFitaEmenda, bornesPadrao, barramento, penteDin, derreterPeca, bornesDin, repartidorDin, trilhoExtra, pontoDoModelo,
} from './pecas.js';
import REGRAS from '../../regras/regras.json';

const FITA_MIN_S = REGRAS.montagem.emendas.torcida.fitaMinS;
import { caixasComFios, QUADRO, PADRAO_LUGAR, xyDaPosicao, trilhosDoQuadro, PASSO_TRILHO, ehBloco, ESCALA_CONECTOR_QUADRO } from '../jogo/montagem.js';
import { descreverCaixa, descreverQuadro, rotuloBorne, larguraComponente } from '../jogo/montagemVista.js';
import { CFG_BANCADA, layoutBancada, ordenarPontas, contadorEmenda } from '../jogo/bancada.js';
import { QUADRO_ID } from '../jogo/tracado.js';
import { partesDoModulo, caixaDoModulo } from '../jogo/conjuntos.js';

const CM = 0.01;
const v = (x, y, z) => new THREE.Vector3(x * CM, y * CM, z * CM);
const GIRO = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };
const NORMAL_Q = { '+z': [0, 0, 1], '-z': [0, 0, -1], '+x': [1, 0, 0], '-x': [-1, 0, 0] };
const PORTA_ABERTA = 172; // graus: a porta fica quase encostada na parede, fora do enquadramento
const DUR_FIO = 0.32;
const DUR_PECA = 0.42;
const suave = (t) => 1 - Math.pow(1 - t, 3);
const LEVANTA_CAIXA = v(0, 0.9, 1.6); // ponta pega (selecionada) sobe na direcao da camera
const LEVANTA_BANCADA = v(0, 0.3, 1.2); // na bancada a ponta pega sobe pouco (nao cobre a fileira de cima)
const LEVANTA_QUADRO = v(0, 1.1, 1.8);
const PASSO_PONTA_QD = 4.6; // cm entre pontas soltas vizinhas no quadro (ao longo da largura)
const FILEIRA_PONTA_QD = 6.4; // cm entre as duas fileiras de pontas soltas

function orientar(obj, n) {
  if (n.y === -1) obj.rotation.set(Math.PI / 2, 0, 0);
  else if (n.y === 1) obj.rotation.set(-Math.PI / 2, 0, 0);
  else obj.rotation.set(0, Math.atan2(n.x, n.z), 0);
}

/**
 * Rodada 27: conjunto de teclas e tomadas (partes de src/jogo/conjuntos.js) numa peca so: cada parte fica na posicao
 * dela; os bornes e parafusos ganham o nome do modulo e a tecla k vira a parte 'tecla:k'.
 */
function conjunto3d(partes) {
  const g = new THREE.Group();
  g.name = 'moduloCombinado';
  const bornes = {}, ps = {};
  partes.forEach((q, i) => {
    const peca = q.tomada ? moduloTomada({ correnteA: q.correnteA, posicoes: q.grande ? 2 : 1 }) : moduloInterruptor({ tipo: q.tipo });
    peca.position.set(q.x * CM, q.y * CM, 0);
    g.add(peca);
    for (const { nome, local } of q.bornes) {
      const b = peca.userData.bornes[local];
      const parafuso = `${i}:${b.parafuso}`;
      ps[parafuso] = peca.userData.partes[b.parafuso];
      bornes[nome] = { nome, pos: b.pos.clone().add(peca.position), dir: b.dir.clone(), parafuso };
    }
    if (q.tecla) ps[`tecla:${q.tecla}`] = peca.userData.partes.tecla;
  });
  g.userData = { tipo: 'moduloCombinado', bornes, partes: ps, estado: { ligado: false } };
  return g;
}
let matCego = null;
function moduloCego() {
  matCego ??= new THREE.MeshStandardMaterial({ color: 0xf3f2ee, roughness: 0.4 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.068, 0.006), matCego);
  const g = new THREE.Group();
  g.add(m);
  g.userData = { tipo: 'moduloCego', bornes: {}, partes: {} };
  return g;
}

/** Campainha: placa cega com dois bornes (F e N) atras. */
function campainha3d() {
  const g = new THREE.Group();
  g.name = 'moduloCombinado';
  const bornes = {}, ps = {};
  const peca = moduloInterruptor({ tipo: 'simples' });
  g.add(moduloCego(), peca);
  for (const [local, nome] of [['L', 'F'], ['R', 'N']]) {
    const b = peca.userData.bornes[local];
    ps[b.parafuso] = peca.userData.partes[b.parafuso];
    bornes[nome] = { nome, pos: b.pos.clone(), dir: b.dir.clone(), parafuso: b.parafuso };
  }
  g.userData = { tipo: 'moduloCombinado', bornes, partes: ps, estado: { ligado: false } };
  return g;
}
/** Rodada 27: tampinhas cegas nas posicoes vazias do suporte (sem elas da para ver a caixa pelos buracos do espelho). */
let geoTampinha = null;
function tampinhas(posicoes, partes) {
  matCego ??= new THREE.MeshStandardMaterial({ color: 0xf3f2ee, roughness: 0.4 });
  geoTampinha ??= new THREE.BoxGeometry(0.0436, 0.0224, 0.003);
  const g = new THREE.Group();
  g.name = 'tampinhas';
  for (const pos of posicoes) {
    if (partes.some((q) => Math.abs(q.x * CM - pos.x) < 0.01 && Math.abs(q.y * CM - pos.y) < (q.alturaCm / 2) * CM - 0.001)) continue;
    const t = new THREE.Mesh(geoTampinha, matCego);
    t.position.set(pos.x, pos.y, pos.z - 0.0035);
    g.add(t);
  }
  return g;
}

// Pecas da caixa por modulo do modelo (src/jogo/montagem.js MODULOS).
function criarModulo(mod) {
  const partes = partesDoModulo(mod);
  if (partes.length > 1) return conjunto3d(partes);
  if (mod.tipo === 'cego') return moduloCego();
  if (mod.tipo === 'pulsador') return moduloInterruptor({ tipo: 'simples' });
  if (mod.tipo === 'campainha') return campainha3d();
  if (mod.tipo === 'padrao') return bornesPadrao({ fases: mod.fases ?? 1 }); // rodada 16: bornes da caixa de medicao
  if (mod.tipo === 'tomada') return moduloTomada({ correnteA: mod.correnteA === 20 ? 20 : 10 });
  if (partes[0]?.tecla) return moduloInterruptor({ tipo: partes[0].tipo });
  if (mod.tipo === 'chuveiro') return conectorChuveiro();
  const b = bocalLampada({ acesa: false });
  if (mod.tipo === 'plafon') b.userData.bornes.PE = { nome: 'PE', pos: v(0, 2.2, 0), dir: new THREE.Vector3(0, 0, -1), parafuso: null };
  return b;
}
const ehBocal = (tipo) => tipo === 'bocal' || tipo === 'plafon';
const chaveModulo = (mod) => (mod ? `${mod.tipo}:${mod.correnteA ?? ''}:${mod.fases ?? ''}` : '');

function criarComponente(c) {
  if (c.tipo === 'cega') return tampaCega(); // rodada 19: reserva (so a previa do inventario)
  if (c.tipo === 'disjuntor') return disjuntorDin({ polos: c.polos, correnteA: c.correnteA, curva: c.curva });
  if (c.tipo === 'bornes') return bornesDin({ pecas: c.pecas, ponte: c.ponte, cor: c.cor, modulos: larguraComponente(c) }); // rodada 32
  if (c.tipo === 'repartidor') return repartidorDin();
  if (c.tipo === 'dr') return drBipolar({ correnteA: c.correnteA, sensibilidadeMa: c.sensibilidadeMa });
  if (c.tipo === 'idr') return drBipolar({ correnteA: c.correnteA, sensibilidadeMa: c.sensibilidadeMa, curva: c.curva ?? 'C' });
  return dps();
}
const chaveComponente = (c) => JSON.stringify(c);

let matPente = null, matFantasma = null, matRealce = null;
function materiais() {
  matPente ??= new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.55 });
  matFantasma ??= new THREE.MeshStandardMaterial({ color: 0xffd34d, roughness: 0.5, transparent: true, opacity: 0.45, depthWrite: false, emissive: 0x6b4d00 });
  matRealce ??= new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.85, depthTest: false });
  return { matPente, matFantasma, matRealce };
}

// ---------- rodada 19: fios organizados no quadro (caminho em L, chicote, canaleta, tampa cega) ----------
let matNylon = null, matCanaleta = null, matCega = null, matDestaque = null;
function materiaisOrg() {
  matNylon ??= new THREE.MeshStandardMaterial({ color: 0xf1efe8, roughness: 0.6 });
  matCanaleta ??= new THREE.MeshStandardMaterial({ color: 0x9ba1a7, roughness: 0.7 });
  matCega ??= new THREE.MeshStandardMaterial({ color: 0xf3f2ee, roughness: 0.45 });
  matDestaque ??= new THREE.MeshBasicMaterial({ color: 0x46e08a, transparent: true, opacity: 0.38, depthWrite: false });
  return { matNylon, matCanaleta, matCega, matDestaque };
}
/**
 * Caminho de fio por uma polilinha com as quinas arredondadas (raio em m, limitado a metade de cada trecho):
 * retas + curvas quadraticas, sem a "barriga" da curva solta. Devolve uma THREE.CurvePath (serve no TubeGeometry).
 */
export function caminhoComQuinas(pontos, raio) {
  const c = new THREE.CurvePath();
  let ini = pontos[0].clone();
  for (let i = 1; i < pontos.length; i++) {
    const p = pontos[i];
    const prox = pontos[i + 1];
    if (!prox) {
      if (ini.distanceTo(p) > 1e-6) c.add(new THREE.LineCurve3(ini, p.clone()));
      break;
    }
    const din = p.clone().sub(pontos[i - 1]), dout = prox.clone().sub(p);
    const r = Math.min(raio, din.length() / 2, dout.length() / 2);
    const a = p.clone().addScaledVector(din.normalize(), -r), b = p.clone().addScaledVector(dout.normalize(), r);
    if (ini.distanceTo(a) > 1e-6) c.add(new THREE.LineCurve3(ini, a));
    if (r > 1e-6) c.add(new THREE.QuadraticBezierCurve3(a, p.clone(), b));
    ini = b;
  }
  return c;
}
/** Tampa cega (1 modulo DIN liso): ocupa o lugar no trilho, sem bornes. */
function tampaCega() {
  const g = new THREE.Group();
  g.name = 'tampaCega';
  const corpo = new THREE.Mesh(new THREE.BoxGeometry(MODULO_DIN_CM * CM - 0.0004, 0.045 * 2, 0.046), materiaisOrg().matCega);
  corpo.position.z = 0.023;
  const frente = new THREE.Mesh(new THREE.BoxGeometry(MODULO_DIN_CM * CM - 0.0008, 0.046, 0.022), materiaisOrg().matCega);
  frente.position.z = 0.057;
  g.add(corpo, frente);
  g.userData = { tipo: 'tampaCega', larguraModulos: 1, bornes: {}, partes: {} };
  return g;
}
/** Canaleta em U (fundo + paredes dentadas) de a ate b (cm, no plano do fundo), largura e altura em cm. */
function canaletaU(a, b, largura, z0, altura) {
  const g = new THREE.Group();
  g.name = 'canaleta';
  const { matCanaleta: m } = materiaisOrg();
  const horizontal = Math.abs(b.x - a.x) > Math.abs(b.y - a.y);
  const comp = horizontal ? Math.abs(b.x - a.x) : Math.abs(b.y - a.y);
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
  const fundo = new THREE.Mesh(new THREE.BoxGeometry((horizontal ? comp : largura) * CM, (horizontal ? largura : comp) * CM, 0.0015), m);
  fundo.position.set(cx * CM, cy * CM, (z0 + 0.075) * CM);
  g.add(fundo);
  const dentes = Math.max(2, Math.floor(comp / 1.0));
  const geo = new THREE.BoxGeometry(horizontal ? 0.0055 : 0.0012, horizontal ? 0.0012 : 0.0055, altura * CM);
  const inst = new THREE.InstancedMesh(geo, m, dentes * 2);
  const mt = new THREE.Matrix4();
  let n = 0;
  for (let k = 0; k < dentes; k++) {
    const t = (k + 0.5) / dentes;
    for (const lado of [-1, 1]) {
      const x = horizontal ? a.x + (b.x - a.x) * t : cx + (lado * largura) / 2;
      const y = horizontal ? cy + (lado * largura) / 2 : a.y + (b.y - a.y) * t;
      mt.makeTranslation(x * CM, y * CM, (z0 + altura / 2) * CM);
      inst.setMatrixAt(n++, mt);
    }
  }
  inst.instanceMatrix.needsUpdate = true;
  g.add(inst);
  return g;
}

/** Ponto da curva do fioCurvo (mesma formula) na fracao u (0 = raiz, 1 = ponta do cobre). */
function pontoDoFio(p, u) {
  const dec = (p.decapeMm || 0) / 1000;
  const fim = p.ate.clone().addScaledVector(p.dirAte, dec);
  const k = p.de.distanceTo(fim) * 0.35 + 0.01;
  const c = new THREE.CubicBezierCurve3(p.de, p.de.clone().addScaledVector(p.dirDe, k), fim.clone().addScaledVector(p.dirAte, k), fim);
  return c.getPoint(u);
}

export function criarMontagem3d({ fase, obra, camera, canvas }) {
  const grupo = new THREE.Group();
  grupo.name = 'montagem';
  // Alca invisivel para o close.arrastar segurar o ponteiro (sem orbitar) durante um gesto na peca.
  const alca = new THREE.Object3D();
  alca.name = 'alca';
  grupo.add(alca);
  const alvos = [];
  const estacoes = new Map(); // onde -> estacao
  const quadroObra = obra?.getObjectByName('quadro') ?? null;
  const ray = new THREE.Raycaster();
  let ativo = false;
  let foco = null;
  // Fase do ultimo desenhar: no Livre o quadro e do jogador (geometria.quadro muda ou nem existe; livre: sem geral pronto).
  let faseAtual = fase;
  const fqAtual = () => faseAtual.geometria.quadro;
  let tweens = []; // { obj, de: {pos, quat}, para: {pos, quat}, t, dur, aoFim }
  let tweensFio = []; // { est, fio, de: {ate, dirAte}, para, t }

  // ---------- estacoes ----------
  function novaEstacao(onde) {
    const raiz = new THREE.Group();
    raiz.name = `montagem-${onde}`;
    grupo.add(raiz);
    const est = { onde, raiz, chave: null, desc: null, fios: new Map(), extras: [], bornes: new Map(), apertos: new Map(), selecionado: null, componentes: new Map(), modulo: null, chaveMod: '', suporte: null, espelho: null, fantasma: null };
    estacoes.set(onde, est);
    return est;
  }

  function limparFios(est) {
    for (const f of est.fios.values()) {
      est.raiz.remove(f.obj);
      f.obj.userData.descartar?.();
    }
    est.fios.clear();
    for (const o of est.extras) {
      o.parent?.remove(o);
      o.geometry?.dispose?.();
    }
    est.extras = [];
  }

  const inversa = new THREE.Matrix4();
  const qInv = new THREE.Quaternion();
  /** Bornes de uma peca no referencial da estacao: { nome: { pos, dir, parafuso: Object3D|null } }. */
  function bornesLocais(est, peca) {
    est.raiz.updateMatrixWorld(true);
    peca.updateMatrixWorld(true);
    inversa.copy(est.raiz.matrixWorld).invert();
    est.raiz.getWorldQuaternion(qInv).invert();
    const qp = new THREE.Quaternion();
    peca.getWorldQuaternion(qp);
    const r = {};
    for (const [n, b] of Object.entries(peca.userData.bornes)) {
      r[n] = { pos: peca.localToWorld(b.pos.clone()).applyMatrix4(inversa), dir: b.dir.clone().applyQuaternion(qp).applyQuaternion(qInv).normalize(), parafuso: b.parafuso ? peca.userData.partes[b.parafuso] ?? null : null, peca, nome: n };
    }
    return r;
  }

  function tween(obj, para, { de = null, dur = DUR_PECA, aoFim = null } = {}) {
    tweens = tweens.filter((t) => t.obj !== obj);
    const ini = de ?? { pos: obj.position.clone(), quat: obj.quaternion.clone() };
    obj.position.copy(ini.pos);
    obj.quaternion.copy(ini.quat);
    tweens.push({ obj, de: ini, para: { pos: para.pos.clone(), quat: para.quat.clone() }, t: 0, dur, aoFim });
  }
  const pose = (pos, rotY = 0, rotX = 0) => ({ pos, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, 0)) });

  /** Fio: cria (ou reaproveita a ponta anterior para animar a curva ate o novo destino). */
  function desenharFio(est, f, { de, dirDe, ate, dirAte, descanso = ate }, anterior) {
    const params = { de, dirDe, ate: ate.clone(), dirAte: dirAte.clone(), cor: f.cor, secaoMm2: f.secaoMm2, decapeMm: f.decapeMm, etiqueta: f.etiqueta || '', dano: f.dano?.tipo ?? null };
    const ant = anterior?.get(f.id);
    const mudou = ant && (ant.ate.distanceTo(ate) > 0.001 || ant.dirAte.angleTo(dirAte) > 0.05);
    const obj = fioCurvo({ ...params, ...(mudou ? { ate: ant.ate.clone(), dirAte: ant.dirAte.clone() } : {}) });
    obj.userData.fioId = f.id;
    est.raiz.add(obj);
    const reg = { obj, de, dirDe, ate: ate.clone(), dirAte: dirAte.clone(), descanso: { ate: descanso.clone(), dirAte: dirAte.clone() }, decapeMm: f.decapeMm, f, atual: mudou ? { ate: ant.ate.clone(), dirAte: ant.dirAte.clone() } : { ate: ate.clone(), dirAte: dirAte.clone() } };
    est.fios.set(f.id, reg);
    if (mudou) tweensFio.push({ reg, de: { ate: ant.ate.clone(), dirAte: ant.dirAte.clone() }, para: { ate: ate.clone(), dirAte: dirAte.clone() }, t: 0 });
    return reg;
  }
  function moverFio(reg, ate, dirAte, animar = true) {
    tweensFio = tweensFio.filter((t) => t.reg !== reg);
    if (animar) tweensFio.push({ reg, de: { ate: reg.atual.ate.clone(), dirAte: reg.atual.dirAte.clone() }, para: { ate: ate.clone(), dirAte: dirAte.clone() }, t: 0 });
    else {
      reg.atual = { ate: ate.clone(), dirAte: dirAte.clone() };
      reg.obj.userData.atualizar({ ate, dirAte });
    }
  }

  /** Parafusos: gira so quando o estado do borne muda (ou imediato na criacao). */
  function aplicarApertos(est, bornesDesc, mapa, imediatoNovos) {
    for (const b of bornesDesc) {
      const loc = mapa[b.nomeLocal];
      if (!loc) continue;
      const antes = est.apertos.get(b.id);
      const peca = loc.peca;
      if (antes === undefined || imediatoNovos.has(peca)) {
        if (b.apertado) apertarBorne(peca, loc.nome, true, { imediato: true });
      } else if (antes !== b.apertado) {
        const jaVivo = est.vivos?.has(b.id);
        apertarBorne(peca, loc.nome, b.apertado, { imediato: !!jaVivo });
      }
      est.apertos.set(b.id, b.apertado);
    }
    est.vivos = new Set();
  }

  // ---------- caixa ----------
  function geometriaCaixa(desc) {
    const d = DIMENSOES_CAIXA[desc.tipoCaixa] ?? DIMENSOES_CAIXA['4x2'];
    const bocal = desc.modulo && ehBocal(desc.modulo.tipo);
    const xMod = d.largura / 2 + (bocal ? 6.5 : caixaDoModulo(desc.modulo) === '4x4' ? 6.6 : 5.2); // o conjunto de duas colunas e mais largo
    return { d, xMod, zMod: bocal ? 17 : 5.5 };
  }

  function desenharCaixa(est, desc) {
    const p = desc.ponto;
    est.raiz.position.set(p.posicao.x * CM, p.posicao.y * CM, p.posicao.z * CM);
    orientar(est.raiz, p.normal);
    const anterior = new Map([...est.fios].map(([id, r]) => [id, r.atual]));
    const fixadoAntes = est.desc?.fixado;
    const espelhoAntes = est.desc?.espelho;
    limparFios(est);
    const { d, xMod, zMod } = geometriaCaixa(desc);
    const novos = new Set();
    // Modulo: reaproveita a peca enquanto for o mesmo tipo.
    const chave = chaveModulo(desc.modulo);
    if (chave !== est.chaveMod || (est.modulo?.userData.derretida && !desc.dano)) {
      if (est.modulo) est.raiz.remove(est.modulo);
      est.modulo = desc.modulo ? criarModulo(desc.modulo) : null;
      est.chaveMod = chave;
      est.apertos.clear();
      if (est.modulo) {
        novos.add(est.modulo);
        est.raiz.add(est.modulo);
      }
    }
    const tipoSup = desc.tipoCaixa === '4x4' ? '4x4' : '4x2';
    const usaSuporte = desc.modulo && !ehBocal(desc.modulo.tipo) && desc.modulo.tipo !== 'chuveiro';
    // Suporte (aparece quando parafusa) e espelho.
    if (!est.suporte || est.suporte.userData.params.tipo !== tipoSup) {
      if (est.suporte) est.raiz.remove(est.suporte);
      est.suporte = suporte({ tipo: tipoSup });
      est.raiz.add(est.suporte);
    }
    est.suporte.visible = !!(usaSuporte && desc.fixado);
    if (!est.espelho || est.espelho.userData.params.tipo !== tipoSup) {
      if (est.espelho) est.raiz.remove(est.espelho);
      est.espelho = espelhoPeca({ tipo: tipoSup });
      est.raiz.add(est.espelho);
    }
    if (desc.espelho && desc.pedeEspelho) {
      if (!est.espelho.visible || espelhoAntes === false) tween(est.espelho, pose(v(0, 0, 0)), { de: espelhoAntes === false ? pose(v(0, -1.5, 7)) : null, dur: 0.36 });
      est.espelho.visible = true;
    } else est.espelho.visible = false;
    // Rodada 21: bancada (emendas e pontas puxadas para fora, em grade/leque num plano a frente da parede).
    const banc = !!desc.bancada && !desc.padrao;
    const B = CFG_BANCADA;
    let lay = null;
    if (banc) {
      const tipo = desc.modulo?.tipo;
      const qMao = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, tipo === 'chuveiro' ? 0 : Math.PI, 0));
      const cxMod = est.modulo && !desc.fixado ? caixaLocalDe(est, est.modulo, qMao) : null;
      lay = layoutBancada({ emendas: (desc.emendas ?? []).map((e) => ({ id: e.id, tipo: e.tipo, vias: e.vias })), pontas: ordenarPontas(desc.fios),
        modulo: cxMod ? { largura: cxMod.max.x - cxMod.min.x, altura: cxMod.max.y - cxMod.min.y } : null, larguraPx: areaBancada.larguraPx, alturaPx: areaBancada.alturaPx }, B);
      lay.cxMod = cxMod;
      lay.qMao = qMao;
    }
    est.layout = lay;
    // A bancada gira no plano da caixa para ficar de pe na tela do close (no teto o "cima" e a frente do jogador).
    const th = banc ? (est.thetaBancada ??= anguloBancada(est)) : 0;
    const cs = Math.cos(th), sn = Math.sin(th);
    const naCaixa = (x, y, z) => v(x * cs - y * sn, x * sn + y * cs, z);
    const qGiro = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), th);
    // Pose do modulo: na mao (de costas para a camera) ou parafusado.
    let poseMod = null;
    if (est.modulo) {
      const tipo = desc.modulo.tipo;
      let naMao = ehBocal(tipo) ? pose(v(xMod, 0, zMod), Math.PI) : tipo === 'chuveiro' ? pose(v(xMod, -0.5, zMod)) : pose(v(xMod, 0.5, zMod), Math.PI);
      if (lay?.modulo && lay.cxMod) {
        // Na bancada: ao lado das emendas, com a frente (os bornes) no plano da bancada.
        const c = lay.cxMod;
        naMao = { pos: naCaixa(lay.modulo.x - (c.min.x + c.max.x) / 2, lay.modulo.y - (c.min.y + c.max.y) / 2, B.planoCm - c.max.z + 0.3), quat: qGiro.clone().multiply(lay.qMao) };
      }
      let presa;
      if (tipo === 'padrao') presa = pose(v(0, 0, 0.2));
      else if (ehBocal(tipo)) presa = pose(v(0, 0, 0));
      else if (tipo === 'chuveiro') presa = pose(v(0, 0, -2.6));
      else {
        const pos = est.suporte.userData.posicoes;
        // O conjunto de duas colunas fica no centro do 4x4; os outros, na (primeira) coluna.
        const centro = pos[1].clone().setX(caixaDoModulo(desc.modulo) === '4x4' ? 0 : pos[1].x);
        presa = pose(tipo === 'tomada' ? pos[0].clone().add(pos[1]).multiplyScalar(0.5) : centro);
      }
      // Tampinhas nas posicoes vazias, junto com o espelho.
      const kTamp = usaSuporte ? `${chave}|${tipoSup}` : null;
      if (kTamp !== est.chaveTampinhas) {
        if (est.tampinhas) est.raiz.remove(est.tampinhas);
        const cheias = tipo === 'cego' || tipo === 'campainha' ? [{ x: 0, y: 0, alturaCm: 7 }] : partesDoModulo(desc.modulo).length ? partesDoModulo(desc.modulo) : [{ x: 0, y: 0, alturaCm: 2.3 }];
        const [ox, oy] = [presa.pos.x / CM, presa.pos.y / CM];
        est.tampinhas = kTamp ? tampinhas(est.suporte.userData.posicoes, cheias.map((q) => ({ ...q, x: q.x + ox, y: q.y + oy }))) : null;
        if (est.tampinhas) est.raiz.add(est.tampinhas);
        est.chaveTampinhas = kTamp;
      }
      poseMod = desc.fixado || tipo === 'padrao' ? presa : naMao;
      if (novos.has(est.modulo)) tween(est.modulo, poseMod, { de: pose(poseMod.pos.clone().add(v(0, -8, 4)), poseMod.quat ? new THREE.Euler().setFromQuaternion(poseMod.quat).y : 0), dur: 0.38 });
      else if (fixadoAntes !== desc.fixado) tween(est.modulo, poseMod, { dur: 0.55 });
      else if (!tweens.some((t) => t.obj === est.modulo)) {
        est.modulo.position.copy(poseMod.pos);
        est.modulo.quaternion.copy(poseMod.quat);
      }
      if (usaSuporte && desc.fixado && fixadoAntes === false) {
        // Parafusos do suporte girando.
        for (const n of ['parafuso:1', 'parafuso:2']) {
          const pt = est.suporte.userData.partes[n];
          if (pt) {
            pt.userData.alvoAnim = null;
            pt.rotation.z = 0;
            pt.userData.alvoAnim = { pos: pt.userData.base.pos.clone().add(new THREE.Vector3(0, 0, -0.0012)), rx: 0, ry: 0, rz: Math.PI * 6 };
          }
        }
      }
    }
    if (est.tampinhas) est.tampinhas.visible = est.espelho.visible && !!est.modulo;
    // Bornes no referencial da estacao (com o modulo ja na pose final).
    est.bornes = new Map();
    let mapa = {};
    if (est.modulo) {
      const pAntes = { pos: est.modulo.position.clone(), quat: est.modulo.quaternion.clone() };
      est.modulo.position.copy(poseMod.pos);
      est.modulo.quaternion.copy(poseMod.quat);
      mapa = bornesLocais(est, est.modulo);
      est.modulo.position.copy(pAntes.pos);
      est.modulo.quaternion.copy(pAntes.quat);
      for (const b of desc.bornes) {
        const loc = mapa[b.nome];
        if (loc) est.bornes.set(b.id, { ...loc, desc: b });
      }
      aplicarApertos(est, desc.bornes.map((b) => ({ ...b, nomeLocal: b.nome })), mapa, novos);
    }
    if (est.modulo && desc.dano) derreterPeca(est.modulo, desc.dano.bornes); // rodada 23
    // Emendas (rodada 12): conector de alavanca / emenda torcida. Puxadas para fora da caixa enquanto monta; dentro
    // dela depois de parafusar o modulo. Cada via vira um borne da estacao (o fio faz a curva ate ela).
    est.emendas ??= new Map();
    const ems = desc.emendas ?? [];
    const vivasEm = new Set();
    ems.forEach((em, k) => {
      const chaveEm = `${em.tipo}:${em.vias}`;
      let reg = est.emendas.get(em.id);
      if (!reg || reg.chave !== chaveEm || (reg.peca.userData.derretida && !em.dano)) {
        if (reg) est.raiz.remove(reg.peca);
        const peca = em.tipo === 'conector' ? conectorAlavanca({ vias: em.vias }) : emendaTorcida();
        peca.userData.emendaId = `${desc.onde}/${em.id}`;
        est.raiz.add(peca);
        reg = { peca, chave: chaveEm };
        est.emendas.set(em.id, reg);
        novos.add(peca);
      }
      vivasEm.add(em.id);
      const x = (k - (ems.length - 1) / 2) * 2.4 - (desc.modulo && !desc.fixado ? 1.2 : 0);
      const pb = lay?.emendas[em.id];
      const pos = desc.fixado ? v(x * 0.55, 0.8, -2.2) : pb ? naCaixa(pb.x, pb.y - (em.tipo === 'torcida' ? 0.35 * B.escalaConector : 0), B.planoCm) : v(x, 1.4, 3.4);
      reg.peca.scale.setScalar(pb && !desc.fixado ? B.escalaConector : 1);
      if (!tweens.some((t) => t.obj === reg.peca)) reg.peca.quaternion.copy(pb && !desc.fixado ? qGiro : new THREE.Quaternion());
      if (novos.has(reg.peca)) tween(reg.peca, pose(pos), { de: pose(pos.clone().add(v(0, -6, 3))), dur: 0.36 });
      else if (!tweens.some((t) => t.obj === reg.peca)) reg.peca.position.copy(pos);
      reg.peca.userData.posFinal = pos;
      if (em.tipo === 'torcida') definirFitaEmenda(reg.peca, em.fitaS / FITA_MIN_S, em.torcaoS > 0);
      const pAntes = reg.peca.position.clone();
      reg.peca.position.copy(pos);
      const mapaE = bornesLocais(est, reg.peca);
      reg.peca.position.copy(pAntes);
      const dela = desc.bornes.filter((b) => b.emenda === em.id);
      for (const b of dela) if (mapaE[String(b.via)]) est.bornes.set(b.id, { ...mapaE[String(b.via)], desc: b });
      if (em.dano) derreterPeca(reg.peca, em.dano.bornes);
      if (em.tipo === 'conector') aplicarApertos(est, dela.map((b) => ({ ...b, nomeLocal: String(b.via) })), mapaE, novos);
    });
    for (const [id, reg] of [...est.emendas]) {
      if (vivasEm.has(id)) continue;
      est.raiz.remove(reg.peca);
      est.emendas.delete(id);
    }
    // Fios: raiz dentro da caixa; ponta descansando embaixo (ou dobrada dentro, depois de parafusar) ou no borne.
    const n = desc.fios.length;
    const passoRaiz = Math.min(0.75, 3.4 / Math.max(1, n));
    const soltos = desc.fios.filter((f) => !f.borne);
    desc.fios.forEach((f, i) => {
      const de = v((i - (n - 1) / 2) * passoRaiz, d.altura / 2 - 1.6, -2.8);
      const dirDe = new THREE.Vector3(0, -0.25, 1).normalize();
      let ate, dirAte, descanso;
      const b = f.borne && est.bornes.get(f.borne);
      if (b) {
        ate = b.pos.clone();
        dirAte = b.dir.clone();
      } else {
        const k = soltos.indexOf(f), m = soltos.length;
        if (desc.fixado) {
          ate = v((k - (m - 1) / 2) * 0.9, -d.altura / 2 + 1.8, -1.6);
          dirAte = new THREE.Vector3(0, 1, -0.4).normalize();
        } else if (lay?.pontas[f.id]) {
          // Bancada: a ponta no lugar dela no leque (o alvo do toque fica no lugar do layout).
          const pp = lay.pontas[f.id];
          dirAte = new THREE.Vector3(0, 1, -0.45).normalize().applyQuaternion(qGiro);
          descanso = naCaixa(pp.x, pp.y, B.planoCm + 0.6).addScaledVector(dirAte, -(((f.decapeMm || 0) / 10) * 0.5 + 0.4) * CM);
          ate = est.selecionado === f.id ? descanso.clone().add(LEVANTA_BANCADA) : descanso.clone();
        } else {
          descanso = v((k - (m - 1) / 2) * 2.6 - 1.4, -d.altura / 2 - 3.8 - (k % 2) * 1.3, 4.6);
          dirAte = new THREE.Vector3(0, 1, -0.6).normalize();
          ate = est.selecionado === f.id ? descanso.clone().add(LEVANTA_CAIXA) : descanso.clone();
        }
      }
      desenharFio(est, f, { de, dirDe, ate, dirAte, descanso: descanso ?? ate }, anterior);
    });
    marcarAlvos(est, { tipo: 'caixa', id: desc.onde, pontoId: p.id });
    aplicarEsmaecer(est);
  }

  // ---------- rodada 21: bancada (area da tela, caixa local do modulo, esmaecer) ----------
  /** Giro (rad, em volta da normal da caixa) que deixa o "cima" da bancada no cima da tela do close (mesma regra do close). */
  function anguloBancada(est) {
    est.raiz.updateMatrixWorld(true);
    const q = new THREE.Quaternion();
    est.raiz.getWorldQuaternion(q);
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    let cima = new THREE.Vector3(0, 1, 0);
    if (Math.abs(normal.y) > 0.9) {
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      f.y = 0;
      cima = f.lengthSq() > 1e-4 ? f.normalize() : new THREE.Vector3(0, 0, -1);
    }
    const lado = new THREE.Vector3().crossVectors(cima, normal).normalize();
    cima = new THREE.Vector3().crossVectors(normal, lado).normalize().applyQuaternion(q.invert());
    return Math.atan2(-cima.x, cima.y);
  }
  let areaBancada = { larguraPx: 1200, alturaPx: 560, dxPx: 0 };
  /** Caixa envolvente (cm, referencial da peca na pose quat, sem posicao) de um objeto. */
  function caixaLocalDe(est, obj, quat) {
    est.caixasMod ??= new Map();
    const k = `${est.chaveMod}|${quat.y.toFixed(3)}`;
    if (est.caixasMod.has(k)) return est.caixasMod.get(k);
    const par = obj.parent, p0 = obj.position.clone(), q0 = obj.quaternion.clone();
    par?.remove(obj);
    obj.position.set(0, 0, 0);
    obj.quaternion.copy(quat);
    obj.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj);
    obj.position.copy(p0);
    obj.quaternion.copy(q0);
    par?.add(obj);
    const r = { min: b.min.divideScalar(CM), max: b.max.divideScalar(CM) };
    est.caixasMod.set(k, r);
    return r;
  }
  const matEsmaecido = new Map();
  function materialEsmaecido(m) {
    if (Array.isArray(m)) return m.map(materialEsmaecido);
    let d = matEsmaecido.get(m);
    if (!d) {
      d = m.clone();
      d.transparent = true;
      d.opacity = (m.opacity ?? 1) * CFG_BANCADA.esmaecer;
      d.depthWrite = false;
      matEsmaecido.set(m, d);
    }
    return d;
  }
  function esmaecerObj(obj, sim) {
    obj.traverse((o) => {
      if (!o.material) return;
      if (sim && !o.userData.matOrig) {
        o.userData.matOrig = o.material;
        o.material = materialEsmaecido(o.material);
      } else if (!sim && o.userData.matOrig) {
        o.material = o.userData.matOrig;
        delete o.userData.matOrig;
      }
    });
  }
  /** Aplica o esmaecer guardado da estacao (foco num conector / filtro) nas pecas e fios ja desenhados. */
  function aplicarEsmaecer(est) {
    const e = est.layout ? est.esmaecer : null;
    for (const [id, reg] of est.emendas ?? []) esmaecerObj(reg.peca, !!e?.emendas.has(id));
    for (const [id, reg] of est.fios) esmaecerObj(reg.obj, !!e?.fios.has(id));
    if (est.modulo) esmaecerObj(est.modulo, !!e?.modulo);
  }

  // ---------- quadro ----------
  function montarQuadro(est) {
    const fq = fqAtual();
    est.raiz.position.set(fq.x * CM, fq.yCentroCm * CM, fq.z * CM);
    est.raiz.rotation.set(0, GIRO[fq.voltadoPara] ?? 0, 0);
    // Rodada 32: `modulos` e os de uma fileira; os outros trilhos inteiros abrem rasgo na tampa.
    const modeloQ = { modulosDin: fq.porFileira ?? fq.modulos ?? 12, trilhos: fq.trilhos ?? [] };
    const qd = quadroDistribuicao({ modulos: modeloQ.modulosDin, larguraCm: fq.larguraCm, alturaCm: fq.alturaCm, profundidadeCm: fq.profundidadeCm, fileirasMm: modeloQ.trilhos.filter((t) => !t.curto).map((t) => t.y) });
    qd.userData.xy = (posicao) => xyDaPosicao(modeloQ, posicao);
    qd.userData.trilhos = trilhosDoQuadro(modeloQ);
    abrirPorta(qd, PORTA_ABERTA, { imediato: true });
    definirTampa(qd, false, { imediato: true });
    qd.userData.partes.tampa.visible = false;
    est.raiz.add(qd);
    est.quadro = qd;
    est.chaveGeo = JSON.stringify(fq);
    if (fq.livre) return; // Livre: o quadro chega vazio (o geral e o cabo de entrada sao do jogador)
    // Geral (2P) ja ligado na alimentacao, que desce pela entrada da esquerda.
    const geral = disjuntorDin({ polos: 2, correnteA: 40 });
    encaixarNoQuadro(qd, geral, POSICAO_GERAL);
    definirEtiqueta(geral, 'GERAL');
    est.geral = geral;
    const bg = bornesLocais(est, geral);
    const H = fq.alturaCm;
    [['in:1', 'preto', -0.5], ['in:2', 'azul-claro', 0.5]].forEach(([nome, cor, dx]) => {
      const b = bg[nome];
      const f = fioCurvo({ de: v(-fq.larguraCm / 2 + 6 + dx, H / 2 - 0.3, 3.4), dirDe: new THREE.Vector3(0, -1, 0), ate: b.pos, dirAte: b.dir, cor, secaoMm2: 10, decapeMm: 11 });
      est.raiz.add(f);
      apertarBorne(geral, nome, true, { imediato: true });
    });
  }

  function desenharQuadro(est, desc) {
    if (!est.quadro) montarQuadro(est);
    const qd = est.quadro;
    const anterior = new Map([...est.fios].map(([id, r]) => [id, r.atual]));
    const tampaAntes = est.desc?.tampa;
    limparFios(est);
    const { matPente: mp } = materiais();
    // Rodada 32: trilhos a mais (a estacao e refeita quando um deles muda: eles entram na chave da geometria).
    if (!est.trilhosObj) {
      est.trilhosObj = new Map();
      for (const t of qd.userData.trilhos.slice(1)) {
        const obj = trilhoExtra({ modulos: t.modulos });
        obj.userData.pecaQuadro = { tipo: 'trilho', id: t.id };
        obj.position.set((t.x / 10 + (t.modulos * MODULO_DIN_CM) / 2) * CM, (t.y / 10) * CM, 0);
        qd.userData.referencia.add(obj);
        est.trilhosObj.set(t.id, obj);
      }
    }
    // Componentes do trilho (reaproveita os que ficaram).
    const ficam = new Set();
    const novos = new Set();
    for (const t of desc.trilho) {
      const id = t.componente.id;
      const chave = chaveComponente(t.componente) + '@' + t.posicao;
      let reg = est.componentes.get(id);
      if (!reg || reg.chave !== chave || (reg.peca.userData.derretida && !t.dano)) {
        if (reg) reg.peca.parent?.remove(reg.peca);
        const peca = criarComponente(t.componente);
        peca.userData.componenteId = id;
        encaixarNoQuadro(qd, peca, t.posicao);
        reg = { peca, chave, posicao: t.posicao, largura: t.largura, bloco: ehBloco(t.componente) };
        if (reg.bloco) peca.userData.pecaQuadro = { tipo: 'componente', id };
        est.componentes.set(id, reg);
        novos.add(peca);
        if (est.desc) tween(peca, { pos: peca.position.clone(), quat: peca.quaternion.clone() }, { de: { pos: peca.position.clone().add(v(0, 0, 3.2)), quat: peca.quaternion.clone() }, dur: 0.3 });
      }
      definirEtiqueta(reg.peca, t.textoEtiqueta);
      if (t.dano) derreterPeca(reg.peca, t.dano.bornes); // rodada 23
      ficam.add(id);
    }
    // Rodada 19: tampas cegas (reserva) entram como componentes sem bornes (arrastaveis igual).
    for (const c of desc.cegas ?? []) {
      const chave = `cega@${c.posicao}`;
      let reg = est.componentes.get(c.id);
      if (!reg || reg.chave !== chave) {
        if (reg) reg.peca.parent?.remove(reg.peca);
        const peca = tampaCega();
        peca.userData.componenteId = c.id;
        peca.userData.pecaQuadro = { tipo: 'cega', id: c.id }; // rodada 24: a mira sabe em que peca do quadro bateu
        encaixarNoQuadro(qd, peca, c.posicao);
        reg = { peca, chave, posicao: c.posicao, largura: 1, cega: true };
        est.componentes.set(c.id, reg);
      }
      ficam.add(c.id);
    }
    for (const [id, reg] of [...est.componentes]) {
      if (ficam.has(id)) continue;
      reg.peca.parent?.remove(reg.peca);
      est.componentes.delete(id);
      for (const k of [...est.apertos.keys()]) if (k.startsWith(`dj:${id}:`)) est.apertos.delete(k);
    }
    // Pente: barramento isolado nas entradas. Obra guiada: do geral ate o ultimo componente. Livre (rodada 16): so os
    // pentes que o jogador encaixou (cada um da posicao dele, cortado no numero de polos).
    const livreQ = !!fqAtual()?.livre;
    est.pentesObj ??= new Map();
    if (!livreQ && desc.trilho.length) {
      const x1 = POSICAO_GERAL * 18 + 4, x2 = Math.max(...desc.trilho.map((t) => (t.posicao + t.largura) * 18)) - 4;
      const pente = new THREE.Mesh(new THREE.BoxGeometry((x2 - x1) / 1000, 0.0032, 0.006), mp);
      pente.position.set(((x1 + x2) / 2) / 1000, (4.45 * CM), (TRILHO_ALTURA_CM + 2.4) * CM);
      qd.userData.referencia.add(pente);
      est.extras.push(pente);
    }
    // Rodada 26: no Livre o pente e peca de verdade (barra e dentes a mostra); antes ficava dentro do corpo do disjuntor.
    const vivosP = new Set();
    for (const p of livreQ ? desc.pentes ?? [] : []) {
      const chaveP = `${p.fases}:${p.polos}`;
      let obj = est.pentesObj.get(p.id);
      if (!obj || obj.userData.chavePente !== chaveP) {
        obj?.parent?.remove(obj);
        obj = penteDin({ fases: p.fases, polos: p.polos });
        obj.userData.chavePente = chaveP;
        obj.userData.pecaQuadro = { tipo: 'pente', id: p.id };
        qd.userData.referencia.add(obj);
        est.pentesObj.set(p.id, obj);
      }
      const pxy = qd.userData.xy(p.posicao);
      obj.position.set(pxy.x / 1000, pxy.y / 1000, TRILHO_ALTURA_CM * CM);
      vivosP.add(p.id);
    }
    for (const [id, obj] of [...est.pentesObj]) {
      if (vivosP.has(id)) continue;
      obj.parent?.remove(obj);
      est.pentesObj.delete(id);
    }
    // Barramentos: no Livre os do QDC somem (vem vazio) e entram os avulsos do jogador, na posicao escolhida.
    qd.userData.barraNeutro.visible = !livreQ;
    qd.userData.barraTerra.visible = !livreQ;
    est.barras ??= new Map();
    const vivasB = new Set();
    for (const b of livreQ ? desc.barramentos ?? [] : []) {
      const chaveB = `${b.tipo}:${b.furos}:${b.pos.x}:${b.pos.y}`;
      let reg = est.barras.get(b.id);
      if (!reg || reg.chave !== chaveB || (reg.peca.userData.derretida && !b.dano)) {
        if (reg) reg.peca.parent?.remove(reg.peca);
        const peca = barramento({ tipo: b.tipo, furos: b.furos });
        peca.userData.pecaQuadro = { tipo: 'barramento', id: b.id };
        peca.position.set((b.pos.x / 10) * CM, (b.pos.y / 10 + 0.85) * CM, -0.7 * CM);
        qd.userData.referencia.add(peca);
        reg = { peca, chave: chaveB };
        est.barras.set(b.id, reg);
      }
      if (b.dano) derreterPeca(reg.peca, b.dano.bornes);
      vivasB.add(b.id);
    }
    for (const [id, reg] of [...est.barras]) {
      if (vivasB.has(id)) continue;
      reg.peca.parent?.remove(reg.peca);
      est.barras.delete(id);
    }
    // Rodada 32: conectores de alavanca presos no fundo (maiores so na vista). Ficam na raiz da estacao, como nas caixas.
    est.emendas ??= new Map();
    const vivasE = new Set();
    for (const em of desc.emendas ?? []) {
      const chaveE = `${em.vias}:${em.pos.x}:${em.pos.y}`;
      let reg = est.emendas.get(em.id);
      if (!reg || reg.chave !== chaveE || (reg.peca.userData.derretida && !em.dano)) {
        if (reg) est.raiz.remove(reg.peca);
        const peca = conectorAlavanca({ vias: em.vias });
        peca.userData.emendaId = `${QUADRO}/${em.id}`;
        peca.scale.setScalar(ESCALA_CONECTOR_QUADRO);
        peca.position.copy(pontoDoModelo(qd, em.pos.x, em.pos.y, 1));
        peca.userData.posFinal = peca.position.clone();
        est.raiz.add(peca);
        reg = { peca, chave: chaveE };
        est.emendas.set(em.id, reg);
        novos.add(peca);
      }
      if (em.dano) derreterPeca(reg.peca, em.dano.bornes);
      vivasE.add(em.id);
    }
    for (const [id, reg] of [...est.emendas]) {
      if (vivasE.has(id)) continue;
      est.raiz.remove(reg.peca);
      est.emendas.delete(id);
    }
    // Tampa (espelho do quadro) e porta.
    if (tampaAntes !== desc.tampa) definirTampa(qd, desc.tampa, { imediato: tampaAntes === undefined });
    if (desc.tampa) qd.userData.partes.tampa.visible = true;
    atualizarPorta(est);
    // Bornes: componentes e barras.
    est.bornes = new Map();
    const porNome = [];
    for (const t of desc.trilho) {
      const reg = est.componentes.get(t.componente.id);
      const m = bornesLocais(est, reg.peca);
      for (const [nome, loc] of Object.entries(m)) porNome.push([`dj:${t.componente.id}:${nome}`, loc]);
    }
    if (livreQ) {
      for (const b of desc.barramentos ?? []) {
        const reg = est.barras.get(b.id);
        if (reg) for (const [nome, loc] of Object.entries(bornesLocais(est, reg.peca))) porNome.push([`barra-${b.tipo}-${b.id}:${nome}`, loc]);
      }
    } else {
      for (const barra of ['neutro', 'terra']) {
        const peca = barra === 'neutro' ? qd.userData.barraNeutro : qd.userData.barraTerra;
        for (const [nome, loc] of Object.entries(bornesLocais(est, peca))) porNome.push([`barra-${barra}:${nome}`, loc]);
      }
    }
    for (const [id, reg] of est.emendas) for (const [nome, loc] of Object.entries(bornesLocais(est, reg.peca))) porNome.push([`em:${QUADRO}:${id}:${nome}`, loc]);
    const mapa = Object.fromEntries(porNome);
    for (const b of desc.bornes) if (mapa[b.id]) est.bornes.set(b.id, { ...mapa[b.id], desc: b });
    aplicarApertos(est, desc.bornes.map((b) => ({ ...b, nomeLocal: b.id })), mapa, novos);
    // Fios: entram por cima a direita, descem pela calha e sobem ate o borne (ou ficam soltos embaixo).
    const H = qd.userData.params?.alturaCm ?? fqAtual().alturaCm;
    const L = fqAtual().larguraCm;
    const n = desc.fios.length;
    const soltos = desc.fios.filter((f) => !f.borne);
    const xCalha = L / 2 - 1.15;
    // Rodada 19: "Pentear fios" = chicote organizado: do borne o fio vai reto (vertical) ate a canaleta de cima ou de
    // baixo do trilho, corre por ela ate a canaleta lateral e sobe ate a entrada do eletroduto (quinas suaves, em L).
    // Ordem do chicote: por grupo (etiqueta do fio, senao a peca do borne), um ao lado do outro, com abracadeiras.
    const yT = H / 2 - 13;
    // Rodada 32: cada trilho inteiro tem a canaleta de cima e a de baixo dele; o fio usa as do trilho mais perto do borne.
    const yTrilhos = [yT, ...qd.userData.trilhos.slice(1).filter((t) => !t.curto).map((t) => yT + t.y / 10)];
    const trilhoPerto = (y) => yTrilhos.reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));
    const org = !!desc.penteado;
    const grupoDe = (f) => f.etiqueta || (f.borne.startsWith('dj:') ? f.borne.split(':')[1] : f.borne.split(':')[0]);
    const ligadosOrg = org ? desc.fios.filter((f) => f.borne && est.bornes.get(f.borne)).sort((a, b) => grupoDe(a).localeCompare(grupoDe(b)) || a.id.localeCompare(b.id)) : [];
    const pista = new Map(ligadosOrg.map((f, k) => [f.id, k]));
    const Y_CANALETA = 6.2, POR_FILA = 4, PASSO_PISTA = 0.3;
    const gruposLado = new Map(); // 'cima'|'baixo' -> grupo -> [x]
    let yMin = H / 2 - 4.5;
    if (desc.canaleta) {
      // Canaleta para quadro (peca opcional): em cima e embaixo do trilho e na lateral direita, ate a entrada.
      const xa = -L / 2 + 1.4, xb = L / 2 - 0.8;
      for (const yc of yTrilhos.flatMap((y) => [y + Y_CANALETA, y - Y_CANALETA])) {
        const cn = canaletaU({ x: xa, y: yc }, { x: xb, y: yc }, 1.9, 0.9, 2.9);
        est.raiz.add(cn);
        est.extras.push(cn);
      }
      const cv = canaletaU({ x: xCalha - 0.75, y: Math.min(...yTrilhos) - Y_CANALETA - 0.95 }, { x: xCalha - 0.75, y: H / 2 - 1.2 }, 2.1, 0.9, 2.9);
      est.raiz.add(cv);
      est.extras.push(cv);
    }
    desc.fios.forEach((f, i) => {
      const ox = ((i % 3) - 1) * 0.36, oz = ((Math.floor(i / 3) % 3) - 1) * 0.36;
      const yLib = -5.5 - (i % 6) * 0.55;
      const A = v(L / 2 - 6.4 + ox * 0.6, H / 2 - 0.3, 4.2 + oz), B = v(xCalha + ox, H / 2 - 4.5, 4.2 + oz), C = v(xCalha + ox, yLib, 4.2 + oz);
      const bOrg = org && f.borne && pista.has(f.id) ? est.bornes.get(f.borne) : null;
      if (bOrg) {
        const k = pista.get(f.id);
        const bx = bOrg.pos.x / CM, by = bOrg.pos.y / CM;
        const yP = trilhoPerto(by);
        const yC = yP + (by > yP ? Y_CANALETA : -Y_CANALETA);
        const lado = yC.toFixed(2); // a canaleta (altura) em que o fio corre
        const yL = yC + ((k % POR_FILA) - (POR_FILA - 1) / 2) * PASSO_PISTA;
        const z = 2.6 + (Math.floor(k / POR_FILA) % 3) * 0.34;
        const xV = xCalha - 0.25 - (k % POR_FILA) * PASSO_PISTA - Math.floor(k / POR_FILA) * 0.06;
        const sinal = by > yL ? 1 : -1;
        const fimY = yL + sinal * Math.min(1.1, Math.abs(by - yL) * 0.5);
        const pts = [v(L / 2 - 6.4 + (k % POR_FILA) * 0.3, H / 2 - 0.3, z), v(xV, H / 2 - 4.5, z), v(xV, yL, z), v(bx, yL, z), v(bx, fimY, z)];
        const tubo = new THREE.Mesh(new THREE.TubeGeometry(caminhoComQuinas(pts, 0.9 * CM), 64, raiosFio(f.secaoMm2).ext * CM, 7, false), materialFio(f.cor));
        est.raiz.add(tubo);
        est.extras.push(tubo);
        yMin = Math.min(yMin, yL);
        const g = gruposLado.get(lado) ?? new Map();
        g.set(grupoDe(f), [...(g.get(grupoDe(f)) ?? []), bx]);
        gruposLado.set(lado, g);
        desenharFio(est, f, { de: pts[4], dirDe: new THREE.Vector3(0, sinal, 0), ate: bOrg.pos.clone(), dirAte: bOrg.dir.clone() }, anterior);
        return;
      }
      const calha = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([A, A.clone().lerp(B, 0.5).add(v(0.6, 0.6, 0)), B, C]), 24, raiosFio(f.secaoMm2).ext * CM, 7, false), materialFio(f.cor));
      est.raiz.add(calha);
      est.extras.push(calha);
      let ate, dirAte, descanso;
      const b = f.borne && est.bornes.get(f.borne);
      if (b) {
        ate = b.pos.clone();
        dirAte = b.dir.clone();
      } else {
        // Pontas soltas puxadas para fora do quadro, em leque na frente da abertura (z alem da profundidade, na
        // frente da porta aberta): duas fileiras desencontradas, a vizinha na diagonal. Passos pensados para o
        // celular deitado (844x390, ~6 px/cm): >= 44 px CSS entre pontas e rotulos sem se encostar.
        const k = soltos.indexOf(f), m = soltos.length;
        const P = fqAtual().profundidadeCm ?? 10;
        descanso = v(-3 + (k - (m - 1) / 2) * PASSO_PONTA_QD, -H / 2 + 5.8 + (k % 2 ? 0 : FILEIRA_PONTA_QD), P + 3);
        dirAte = new THREE.Vector3(0.1, -1, 0.15).normalize();
        ate = est.selecionado === f.id ? descanso.clone().add(LEVANTA_QUADRO) : descanso.clone();
      }
      desenharFio(est, f, { de: C, dirDe: new THREE.Vector3(-0.35, -1, 0).normalize(), ate, dirAte, descanso: descanso ?? ate }, anterior);
    });
    // Abracadeiras (nylon): na descida lateral a cada ~6 cm e uma por grupo nas canaletas de cima/baixo.
    if (ligadosOrg.length) {
      const { matNylon: mn } = materiaisOrg();
      const largV = Math.min(POR_FILA, ligadosOrg.length) * PASSO_PISTA + 0.35;
      for (let y = H / 2 - 7; y > yMin + 1.2; y -= 6) {
        const ab = new THREE.Mesh(new THREE.BoxGeometry(largV * CM, 0.0022, 0.012), mn);
        ab.position.copy(v(xCalha - 0.25 - (Math.min(POR_FILA, ligadosOrg.length) - 1) * PASSO_PISTA / 2, y, 3.1));
        est.raiz.add(ab);
        est.extras.push(ab);
      }
      for (const [lado, grupos] of gruposLado) {
        const yC = Number(lado);
        for (const xs of grupos.values()) {
          const ab = new THREE.Mesh(new THREE.BoxGeometry(0.0022, (POR_FILA * PASSO_PISTA + 0.35) * CM, 0.012), mn);
          ab.position.copy(v(Math.min(...xs) + 1.3, yC, 3.1));
          est.raiz.add(ab);
          est.extras.push(ab);
        }
      }
    }
    void n;
    marcarAlvos(est, { tipo: 'quadro', id: QUADRO_ID });
  }

  function atualizarPorta(est) {
    if (!est.quadro) return;
    const aberta = foco === QUADRO || !est.desc?.tampa;
    const graus = aberta ? PORTA_ABERTA : 0;
    if (est.quadro.userData.estado.porta !== graus) abrirPorta(est.quadro, graus);
  }

  /** Malhas da estacao viram alvo da mira em primeira pessoa (Usar entra no close). */
  function marcarAlvos(est, alvo) {
    est.alvo = alvo;
    reconstruirAlvos();
  }
  function reconstruirAlvos() {
    alvos.length = 0;
    for (const est of estacoes.values()) {
      est.raiz.traverse((o) => {
        if (!o.isMesh) return;
        o.userData.alvo = est.alvo;
        alvos.push(o);
      });
    }
  }

  // ---------- desenhar a partir do estado ----------
  /** opcoes: { ativo (etapas 7 e 8), foco ('quadro' | id da caixa | null: o close aberto) }. */
  function desenhar(estado, { ativo: a = false, foco: f = null, fase: faseJogo = fase } = {}) {
    ativo = a;
    foco = f;
    faseAtual = faseJogo;
    if (quadroObra) quadroObra.visible = !ativo;
    if (!ativo) {
      for (const est of estacoes.values()) {
        limparFios(est);
        grupo.remove(est.raiz);
      }
      estacoes.clear();
      alvos.length = 0;
      tweens = [];
      tweensFio = [];
      return;
    }
    const fq = faseJogo.geometria.quadro;
    // Rodada 16: no Livre o padrao de entrada tambem e um lugar de close (as pontas do cabo de entrada ligam la).
    const lugares = [...caixasComFios(estado, faseJogo), ...(fq ? [QUADRO] : []), ...(estado.modo === 'livre' && faseJogo.geometria.padrao ? [PADRAO_LUGAR] : [])];
    const chaveGeo = fq ? JSON.stringify(fq) : null;
    for (const onde of [...estacoes.keys()]) {
      if (lugares.includes(onde) && (onde !== QUADRO || estacoes.get(onde).chaveGeo === chaveGeo || !estacoes.get(onde).quadro)) continue;
      const est = estacoes.get(onde);
      limparFios(est);
      grupo.remove(est.raiz);
      estacoes.delete(onde);
    }
    for (const onde of lugares) {
      const est = estacoes.get(onde) ?? novaEstacao(onde);
      const desc = onde === QUADRO ? descreverQuadro(estado, faseJogo) : descreverCaixa(estado, faseJogo, onde);
      const chave = JSON.stringify({ ...desc, pendencias: null, ponto: desc.ponto?.posicao }) + '|' + est.selecionado + '|' + (foco === onde);
      if (chave === est.chave) continue;
      if (onde === QUADRO) desenharQuadro(est, desc);
      else desenharCaixa(est, desc);
      est.desc = desc;
      est.chave = chave;
    }
    for (const est of estacoes.values()) if (est.onde === QUADRO) atualizarPorta(est);
  }

  // ---------- a cada quadro ----------
  function animar(dt) {
    if (!ativo) return;
    animarPecas(grupo, dt);
    for (const t of tweens) {
      t.t = Math.min(1, t.t + dt / t.dur);
      const k = suave(t.t);
      t.obj.position.lerpVectors(t.de.pos, t.para.pos, k);
      t.obj.quaternion.slerpQuaternions(t.de.quat, t.para.quat, k);
      if (t.t >= 1) t.aoFim?.();
    }
    tweens = tweens.filter((t) => t.t < 1);
    for (const t of tweensFio) {
      t.t = Math.min(1, t.t + dt / DUR_FIO);
      const k = suave(t.t);
      const ate = t.de.ate.clone().lerp(t.para.ate, k);
      const dirAte = t.de.dirAte.clone().lerp(t.para.dirAte, k).normalize();
      t.reg.atual = { ate, dirAte };
      t.reg.obj.userData.atualizar({ ate, dirAte });
    }
    tweensFio = tweensFio.filter((t) => t.t < 1);
  }

  // ---------- close: enquadramento e alvos na tela ----------
  /** { centro: Vector3 (m, mundo), normal: Vector3, raioCm } do lugar. */
  function enquadramento(onde) {
    const est = estacoes.get(onde);
    if (!est) return null;
    est.raiz.updateMatrixWorld(true);
    const q = new THREE.Quaternion();
    est.raiz.getWorldQuaternion(q);
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    if (onde === QUADRO) {
      const fq = fqAtual();
      return { centro: est.raiz.localToWorld(v(0, -0.5, fq.profundidadeCm)), normal: new THREE.Vector3(...NORMAL_Q[fq.voltadoPara]), raioCm: Math.max(17.5, fq.larguraCm * 0.55, fq.alturaCm * 0.43) };
    }
    if (est.desc.padrao) return { centro: est.raiz.localToWorld(v(0, -3, 3)), normal: normal.clone().normalize(), raioCm: 17 };
    if (est.layout) {
      // Rodada 21 (bancada): enquadra o plano da bancada inteiro na area util (distancia exata, sem a folga do raio).
      const L = est.layout;
      const pxPorM = L.pxPorCm * 100;
      const fovV = (camera.fov * Math.PI) / 180;
      const alturaTela = tamanho().alt;
      const distanciaM = alturaTela / (2 * Math.tan(fovV / 2) * pxPorM);
      const centro = est.raiz.localToWorld(v(0, 0, CFG_BANCADA.planoCm));
      // Area util fora do meio (coluna de ferramentas no celular): o centro anda o contrario.
      const th = est.thetaBancada ?? 0; // o "lado" da tela e o x da bancada ja girada
      const lado = new THREE.Vector3(Math.cos(th), Math.sin(th), 0).applyQuaternion(q);
      centro.addScaledVector(lado, -(areaBancada.dxPx || 0) / pxPorM);
      return { centro, normal: normal.clone().normalize(), raioCm: Math.max(L.altura, L.largura) / 2, distanciaM, panMaxM: Math.max(L.largura, L.altura) / 200 + 0.02, bancada: true };
    }
    const { d, xMod, zMod } = geometriaCaixa(est.desc);
    const bocal = est.desc.modulo && ehBocal(est.desc.modulo.tipo);
    const centro = est.raiz.localToWorld(v(xMod * 0.42, -2.6, bocal ? 7 : 2.5));
    return { centro, normal: normal.clone().normalize(), raioCm: Math.max(10.5, d.largura / 2 + xMod * 0.62 + 2.5) + (bocal ? 3 : 0) };
  }

  const _v = new THREE.Vector3();
  function paraTela(p, larg, alt) {
    _v.copy(p).project(camera);
    return { x: ((_v.x + 1) / 2) * larg, y: ((1 - _v.y) / 2) * alt, z: _v.z, frente: _v.z < 1 && _v.z > -1 };
  }
  const tamanho = () => {
    const r = canvas.getBoundingClientRect();
    return { larg: r.width || canvas.clientWidth || innerWidth, alt: r.height || canvas.clientHeight || innerHeight, esq: r.left, topo: r.top };
  };

  /**
   * Candidatos do toque no lugar, em px do cliente: pontas soltas, fios ligados (perto do fim), bornes (com rotulo e
   * se ainda cabe fio), parafusos dos bornes com fio, componentes (retangulo) e o que cada um e.
   */
  function naTela(onde) {
    const est = estacoes.get(onde);
    if (!est || !est.desc) return [];
    camera.updateMatrixWorld();
    est.raiz.updateMatrixWorld(true);
    const { larg, alt, esq, topo } = tamanho();
    const tela = (pLocal) => {
      const w = est.raiz.localToWorld(pLocal.clone());
      const s = paraTela(w, larg, alt);
      return { x: s.x + esq, y: s.y + topo, frente: s.frente };
    };
    const r = [];
    const desc = est.desc;
    const fechado = onde !== QUADRO && desc.fixado;
    for (const [id, reg] of est.fios) {
      if (fechado) continue;
      const f = reg.f;
      if (f.borne && est.layout && est.bornes.get(f.borne)?.desc.papel === 'emenda') {
        // Rodada 21 (bancada): o fio ligado e pego logo acima da boca da via (a curva cruza as outras emendas).
        const s = tela(reg.atual.ate.clone().addScaledVector(reg.atual.dirAte, 0.55 * CFG_BANCADA.escalaConector * CM));
        if (s.frente) r.push({ tipo: 'fio', id, x: s.x, y: s.y, cor: f.cor, funcao: f.funcao, circuitoId: f.circuitoId });
      } else if (f.borne) {
        const s = tela(pontoDoFio({ de: reg.de, dirDe: reg.dirDe, ate: reg.atual.ate, dirAte: reg.atual.dirAte, decapeMm: f.decapeMm }, 0.82));
        if (s.frente) r.push({ tipo: 'fio', id, x: s.x, y: s.y, cor: f.cor, funcao: f.funcao, circuitoId: f.circuitoId });
      } else {
        const s = tela(reg.atual.ate.clone().addScaledVector(reg.atual.dirAte, ((f.decapeMm || 0) / 1000) * 0.5 + 0.004));
        if (s.frente) r.push({ tipo: 'ponta', id, x: s.x, y: s.y, cor: f.cor, funcao: f.funcao, circuitoId: f.circuitoId, decapeMm: f.decapeMm });
      }
    }
    for (const [id, b] of est.bornes) {
      if (fechado) continue;
      const s = tela(b.pos);
      if (s.frente) r.push({ tipo: 'borne', id, x: s.x, y: s.y, rotulo: rotuloBorne(b.desc), cheio: b.desc.cheio, ocupado: b.desc.fios.length > 0, ...(b.desc.emenda ? { emenda: b.desc.emenda } : {}) });
      if (b.desc.papel === 'emenda') {
        // Alavanca do conector (so com fio na via); a torcida nao tem alavanca.
        if (b.desc.fios.length && b.parafuso) {
          const pa = est.raiz.worldToLocal(b.parafuso.localToWorld(new THREE.Vector3(0, -0.006, 0.0012)));
          const sa = tela(pa);
          if (sa.frente) r.push({ tipo: 'alavanca', id, x: sa.x, y: sa.y, apertado: b.desc.apertado });
        }
        continue;
      }
      if (b.desc.fios.length) {
        const pp = b.parafuso ? est.raiz.worldToLocal(b.parafuso.getWorldPosition(new THREE.Vector3())) : b.pos.clone();
        const sp = tela(pp);
        if (sp.frente) r.push({ tipo: 'parafuso', id, x: sp.x, y: sp.y, apertado: b.desc.apertado });
      }
    }
    // Emendas: o corpo (dica, etiqueta e, na torcida, segurar para torcer/passar a fita).
    for (const [id, reg] of est.emendas ?? []) {
      if (fechado) continue;
      const em = (desc.emendas ?? []).find((e) => e.id === id);
      const k = est.layout ? CFG_BANCADA.escalaConector : 1;
      const base = (reg.peca.userData.posFinal ?? reg.peca.position).clone();
      const giro = reg.peca.quaternion;
      const s = tela(base.clone().add(v(0, (em?.tipo === 'torcida' ? 0.2 : -0.1) * k, 0.5 * k).applyQuaternion(giro)));
      // Rodada 21: na bancada, o contador "3/5" fica na metade de baixo do corpo (as alavancas ficam em cima).
      const sc = est.layout ? tela(base.clone().add(v(0, -0.5 * k, 0.5 * k).applyQuaternion(giro))) : null;
      if (s.frente) r.push({ tipo: 'emenda', id: `${onde}/${id}`, x: s.x, y: s.y, tipoEmenda: em?.tipo, fios: em?.fios ?? 0, torcida: (em?.torcaoS ?? 0) > 0, fitaOk: !!em?.fitaOk,
        ...(sc ? { bancada: true, contador: contadorEmenda(em ?? {}), xc: sc.x, yc: sc.y } : {}) });
    }
    if (onde === QUADRO) {
      for (const [id, reg] of est.componentes) {
        const caixa = new THREE.Box3().setFromObject(reg.peca);
        let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
        for (let i = 0; i < 8; i++) {
          const c = new THREE.Vector3(i & 1 ? caixa.max.x : caixa.min.x, i & 2 ? caixa.max.y : caixa.min.y, i & 4 ? caixa.max.z : caixa.min.z);
          const s = paraTela(c, larg, alt);
          x1 = Math.min(x1, s.x + esq); x2 = Math.max(x2, s.x + esq);
          y1 = Math.min(y1, s.y + topo); y2 = Math.max(y2, s.y + topo);
        }
        const t = desc.trilho.find((k) => k.componente.id === id);
        // So o miolo (sem as faixas dos bornes de cima e de baixo): os bornes ganham dos componentes.
        const h = y2 - y1;
        r.push({ tipo: 'componente', id, x1, x2, y1: y1 + h * 0.22, y2: y2 - h * 0.22, x: (x1 + x2) / 2, y: (y1 + y2) / 2, etiqueta: t?.textoEtiqueta ?? '', ...(reg.cega ? { cega: true } : {}) });
      }
      // Rodada 19: barramentos e pentes tambem se arrastam (o retangulo da peca na tela).
      const retangulo = (obj) => {
        const caixa = new THREE.Box3().setFromObject(obj);
        let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
        for (let i = 0; i < 8; i++) {
          const s = paraTela(new THREE.Vector3(i & 1 ? caixa.max.x : caixa.min.x, i & 2 ? caixa.max.y : caixa.min.y, i & 4 ? caixa.max.z : caixa.min.z), larg, alt);
          x1 = Math.min(x1, s.x + esq); x2 = Math.max(x2, s.x + esq);
          y1 = Math.min(y1, s.y + topo); y2 = Math.max(y2, s.y + topo);
        }
        return { x1, x2, y1, y2, x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
      };
      for (const [id, reg] of est.barras ?? []) r.push({ tipo: 'barramento', id, ...retangulo(reg.peca) });
      for (const t of est.quadro.userData.trilhos.slice(1)) if (!t.fixo && est.trilhosObj?.has(t.id)) r.push({ tipo: 'trilho', id: t.id, ...retangulo(est.trilhosObj.get(t.id)) });
      for (const [id, obj] of est.pentesObj ?? []) r.push({ tipo: 'pente', id, ...retangulo(obj) });
    }
    return r;
  }

  /** Centro de cada modulo DIN dos trilhos na tela: [{ posicao, x, y, curto? }] (curto: so bornes e repartidor). */
  function centrosTrilho() {
    const est = estacoes.get(QUADRO);
    if (!est?.quadro) return [];
    const ref = est.quadro.userData.referencia;
    ref.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    const { larg, alt, esq, topo } = tamanho();
    const r = [];
    for (const t of est.quadro.userData.trilhos) {
      for (let k = 0; k < t.modulos; k++) {
        const w = ref.localToWorld(new THREE.Vector3((t.x / 10 + (k + 0.5) * MODULO_DIN_CM) * CM, (t.y / 10) * CM, (TRILHO_ALTURA_CM + 3) * CM));
        const s = paraTela(w, larg, alt);
        r.push({ posicao: t.n * PASSO_TRILHO + k, x: s.x + esq, y: s.y + topo, ...(t.curto ? { curto: true } : {}) });
      }
    }
    return r;
  }

  // ---------- retorno ao vivo (antes do estado mudar) ----------
  function selecionar(fio) {
    for (const est of estacoes.values()) {
      if (est.selecionado === fio) continue;
      const tinha = est.selecionado;
      const tem = est.fios.has(fio) ? fio : null;
      if (tinha === tem) continue;
      est.selecionado = tem;
      // A ponta sobe um pouco (pegou o fio) ou volta.
      for (const id of [tinha, tem]) {
        const reg = id && est.fios.get(id);
        if (!reg || reg.f.borne || est.desc?.fixado) continue;
        const sobe = id === tem;
        const alvo = sobe ? reg.descanso.ate.clone().add(est.onde === QUADRO ? LEVANTA_QUADRO : est.layout ? LEVANTA_BANCADA : LEVANTA_CAIXA) : reg.descanso.ate.clone();
        reg.ate = alvo.clone();
        moverFio(reg, alvo, reg.descanso.dirAte);
      }
      est.chave = null; // o proximo desenhar refaz com a ponta no lugar certo
    }
  }
  function regDoFio(fio) {
    for (const est of estacoes.values()) if (est.fios.has(fio)) return est.fios.get(fio);
    return null;
  }
  function decapeAoVivo(fio, mm) {
    const reg = regDoFio(fio);
    if (!reg) return;
    reg.obj.userData.atualizar({ decapeMm: mm == null ? reg.decapeMm : mm });
  }
  function apertoAoVivo(borne, frac) {
    for (const est of estacoes.values()) {
      const b = est.bornes.get(borne);
      if (!b?.parafuso) continue;
      const pt = b.parafuso;
      const base = pt.userData.base.pos;
      const k = Math.max(0, Math.min(1, frac ?? 0));
      const sentido = pt.userData.sentido ?? 1;
      const rz0 = pt.userData.rz0 ?? (pt.userData.rz0 = pt.rotation.z);
      pt.userData.alvoAnim = { pos: base.clone().add(new THREE.Vector3(0, 0, -0.0015 * sentido * k)), rx: 0, ry: 0, rz: rz0 + k * Math.PI * 5 };
      pt.position.copy(pt.userData.alvoAnim.pos);
      pt.rotation.z = pt.userData.alvoAnim.rz;
      if (frac == null) {
        pt.userData.rz0 = undefined;
        pt.userData.alvoAnim = { pos: base.clone().add(new THREE.Vector3(0, 0, b.desc.apertado ? -0.0015 * sentido : 0)), rx: 0, ry: 0, rz: rz0 };
      } else if (k >= 1) {
        (est.vivos ??= new Set()).add(borne);
        pt.userData.rz0 = undefined;
      }
    }
  }

  /** Ponto (raiz local) sob o ponteiro, no plano paralelo a parede na altura z (cm). */
  function noPlano(est, x, y, zCm) {
    const { larg, alt, esq, topo } = tamanho();
    camera.updateMatrixWorld();
    ray.setFromCamera(new THREE.Vector2(((x - esq) / larg) * 2 - 1, -((y - topo) / alt) * 2 + 1), camera);
    est.raiz.updateMatrixWorld(true);
    const q = new THREE.Quaternion();
    est.raiz.getWorldQuaternion(q);
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const plano = new THREE.Plane().setFromNormalAndCoplanarPoint(n, est.raiz.localToWorld(v(0, 0, zCm)));
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plano, p)) return null;
    return est.raiz.worldToLocal(p);
  }

  /** Arrastando a ponta: o fio segue o dedo (ou ja encosta no borne `borne`). */
  function arrastarPonta(fio, x, y, borne = null) {
    for (const est of estacoes.values()) {
      const reg = est.fios.get(fio);
      if (!reg) continue;
      const b = borne && est.bornes.get(borne);
      if (b) return moverFio(reg, b.pos, b.dir, false);
      const p = noPlano(est, x, y, est.onde === QUADRO ? 5.5 : 6);
      if (p) moverFio(reg, p, new THREE.Vector3(0, -0.6, -1).normalize(), false);
    }
  }
  function soltarPonta(fio) {
    for (const est of estacoes.values()) {
      const reg = est.fios.get(fio);
      if (reg) moverFio(reg, reg.ate, reg.dirAte, true);
    }
  }

  /** Fantasma do componente na posicao do trilho (null tira). */
  function fantasma(componente = null, posicao = null) {
    const est = estacoes.get(QUADRO);
    if (!est?.quadro) return;
    const chave = componente ? chaveComponente(componente) : null;
    if (est.fantasma && (est.fantasma.userData.chaveFantasma !== chave || posicao == null)) {
      est.fantasma.parent?.remove(est.fantasma);
      est.fantasma = null;
    }
    if (!componente || posicao == null) return;
    if (!est.fantasma) {
      const { matFantasma: mf } = materiais();
      const p = criarComponente(componente);
      p.traverse((o) => o.isMesh && (o.material = mf));
      p.userData.chaveFantasma = chave;
      est.fantasma = p;
    }
    encaixarNoQuadro(est.quadro, est.fantasma, posicao);
  }

  /**
   * Rodada 16: fantasma do barramento (pos em mm no referencial do quadro) ou do pente (posicao no trilho).
   * peca: { barramento: { tipo, furos } } | { pente: { fases, polos } } | null; onde: { x, y } | posicao | null.
   * Rodada 32: { trilho: { modulos } } (onde = { x: ponta esquerda, y }) e { conector: vias } (onde = centro).
   */
  function fantasmaPeca(peca = null, onde = null, valido = true) {
    const est = estacoes.get(QUADRO);
    if (!est?.quadro) return;
    const chave = peca ? JSON.stringify(peca) + valido : null;
    if (est.fantasmaPeca && (est.fantasmaPeca.userData.chaveFantasma !== chave || onde == null)) {
      est.fantasmaPeca.parent?.remove(est.fantasmaPeca);
      est.fantasmaPeca = null;
    }
    if (!peca || onde == null) return;
    if (!est.fantasmaPeca) {
      const { matFantasma: mf, matRealce: mr } = materiais();
      let p;
      p = peca.barramento ? barramento(peca.barramento) : peca.trilho ? trilhoExtra({ modulos: peca.trilho.modulos }) : peca.conector ? conectorAlavanca({ vias: peca.conector }) : penteDin(peca.pente);
      if (peca.conector) p.scale.setScalar(ESCALA_CONECTOR_QUADRO);
      p.traverse((o) => o.isMesh && (o.material = valido ? mf : mr));
      p.userData.chaveFantasma = chave;
      est.quadro.userData.referencia.add(p);
      est.fantasmaPeca = p;
    }
    const f = est.fantasmaPeca;
    if (peca.barramento) f.position.set((onde.x / 10) * CM, (onde.y / 10 + 0.85) * CM, -0.7 * CM);
    else if (peca.trilho) f.position.set((onde.x / 10 + (peca.trilho.modulos * MODULO_DIN_CM) / 2) * CM, (onde.y / 10) * CM, 0.0015);
    else if (peca.conector) f.position.set(onde.x / 1000, onde.y / 1000, 0.002);
    else {
      const p = est.quadro.userData.xy(onde);
      f.position.set(p.x / 1000, p.y / 1000, (TRILHO_ALTURA_CM + 0.2) * CM);
    }
  }
  /** Rodada 16 (e2e): ponto (mm, referencial do trilho, y = linha dos furos) do fundo do quadro na tela (px do cliente). */
  function telaDoQuadro(xMm, yMm, { centro = false } = {}) {
    const est = estacoes.get(QUADRO);
    if (!est?.quadro) return null;
    const ref = est.quadro.userData.referencia;
    ref.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    const { larg, alt, esq, topo } = tamanho();
    const s = paraTela(ref.localToWorld(v(xMm / 10, (yMm + (centro ? 0 : 8.5)) / 10, 1.2)), larg, alt);
    return { x: s.x + esq, y: s.y + topo };
  }
  /** Ponto do fundo do quadro sob o ponteiro, em mm no referencial do trilho (GEOMETRIA_QUADRO), ou null. */
  function pontoNoQuadro(x, y, { centro = false } = {}) {
    const est = estacoes.get(QUADRO);
    if (!est?.quadro) return null;
    const ref = est.quadro.userData.referencia;
    const { larg, alt, esq, topo } = tamanho();
    camera.updateMatrixWorld();
    ref.updateMatrixWorld(true);
    ray.setFromCamera(new THREE.Vector2(((x - esq) / larg) * 2 - 1, -((y - topo) / alt) * 2 + 1), camera);
    const q = new THREE.Quaternion();
    ref.getWorldQuaternion(q);
    const plano = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1).applyQuaternion(q), ref.localToWorld(v(0, 0, 1.2)));
    const p = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plano, p)) return null;
    const l = ref.worldToLocal(p);
    return { x: Math.round((l.x / CM) * 10), y: Math.round((l.y / CM) * 10 - (centro ? 0 : 8.5)) }; // sem centro: a linha dos furos da barra
  }

  /** Rodada 19: destaque (verde) no trilho onde a peca arrastada vai encaixar: { posicao, largura } ou null. */
  function destaqueTrilho(alvo = null) {
    const est = estacoes.get(QUADRO);
    if (!est?.quadro) return;
    if (!alvo || alvo.posicao == null) {
      if (est.destaque) est.destaque.visible = false;
      return;
    }
    if (!est.destaque) {
      est.destaque = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), materiaisOrg().matDestaque);
      est.destaque.renderOrder = 3;
      est.quadro.userData.referencia.add(est.destaque);
    }
    const d = est.destaque;
    d.visible = true;
    d.scale.set(alvo.largura * MODULO_DIN_CM * CM - 0.001, 0.1, 0.004);
    const p = est.quadro.userData.xy(alvo.posicao);
    d.position.set(p.x / 1000 + (alvo.largura / 2) * MODULO_DIN_CM * CM, p.y / 1000, (TRILHO_ALTURA_CM + 0.3) * CM);
  }

  /** Componente instalado sendo arrastado: vai para a posicao (encaixe) ou segue o dedo na frente do quadro. */
  function moverComponente(id, x, y, posicao = null) {
    const est = estacoes.get(QUADRO);
    const reg = est?.componentes.get(id);
    if (!reg) return;
    tweens = tweens.filter((t) => t.obj !== reg.peca);
    if (posicao != null) {
      encaixarNoQuadro(est.quadro, reg.peca, posicao);
      return;
    }
    const p = noPlano(est, x, y, est.quadro.userData.profundidadeCm ?? 9);
    if (!p) return;
    const ref = est.quadro.userData.referencia;
    const w = est.raiz.localToWorld(p);
    const loc = ref.worldToLocal(w);
    reg.peca.position.set(loc.x, loc.y, TRILHO_ALTURA_CM * CM + 0.02);
  }
  function soltarComponente(id) {
    const est = estacoes.get(QUADRO);
    const reg = est?.componentes.get(id);
    if (!reg) return;
    const destino = reg.peca.position.clone();
    encaixarNoQuadro(est.quadro, reg.peca, reg.posicao);
    tween(reg.peca, { pos: reg.peca.position.clone(), quat: reg.peca.quaternion.clone() }, { de: { pos: destino, quat: reg.peca.quaternion.clone() }, dur: 0.25 });
  }

  /** Disjuntores do quadro da montagem ligados/desligados (so visual; o teste usa teste3d). */
  function ligarComponentes(v2) {
    const est = estacoes.get(QUADRO);
    if (!est) return;
    for (const reg of est.componentes.values()) if (reg.peca.userData.partes.alavanca) ligarDisjuntor(reg.peca, v2);
  }

  return {
    grupo,
    alca,
    alvos,
    desenhar,
    animar,
    enquadramento,
    naTela,
    centrosTrilho,
    selecionar,
    decapeAoVivo,
    apertoAoVivo,
    arrastarPonta,
    soltarPonta,
    fantasma,
    fantasmaPeca,
    pontoNoQuadro,
    telaDoQuadro,
    moverComponente,
    soltarComponente,
    destaqueTrilho,
    ligarComponentes,
    get ativo() {
      return ativo;
    },
    /** Debug/QA: estacoes desenhadas e o que tem em cada uma. */
    info: () => [...estacoes.values()].map((e) => ({ onde: e.onde, fios: e.fios.size, bornes: e.bornes.size, componentes: e.componentes.size, modulo: e.chaveMod || null })),
    estacao: (onde) => estacoes.get(onde) ?? null,
    /** Rodada 21: area util da tela para a bancada ({ larguraPx, alturaPx, dxPx }); redesenha as caixas puxadas. */
    definirAreaBancada(area) {
      const k = JSON.stringify(area);
      if (k === JSON.stringify(areaBancada)) return;
      areaBancada = { ...areaBancada, ...area };
      for (const est of estacoes.values()) {
        if (!est.layout || !est.desc) continue;
        desenharCaixa(est, est.desc);
        est.chave = null;
      }
    },
    /** Rodada 21: ao entrar no close, o giro da bancada segue a camera de agora (antes de mexer nela). */
    orientarBancada(onde) {
      const est = estacoes.get(onde);
      if (!est || onde === QUADRO) return;
      const th = anguloBancada(est);
      if (Math.abs(th - (est.thetaBancada ?? NaN)) < 1e-4) return;
      est.thetaBancada = th;
      est.chave = null;
    },
    /** Rodada 21: o que fica esmaecido na bancada ({ emendas: Set, fios: Set, modulo } ou null). */
    esmaecerBancada(onde, info) {
      const est = estacoes.get(onde);
      if (!est) return;
      est.esmaecer = info;
      aplicarEsmaecer(est);
    },
    /** Rodada 21: layout da bancada do lugar (cm) ou null. */
    layoutDe: (onde) => estacoes.get(onde)?.layout ?? null,
    /** Rodada 21: centro (m, mundo) do corpo da emenda e o tamanho dela (cm, ja com a escala da bancada). */
    centroEmenda(onde, id) {
      const est = estacoes.get(onde);
      const reg = est?.emendas?.get(id);
      if (!reg) return null;
      est.raiz.updateMatrixWorld(true);
      const p = est.raiz.localToWorld((reg.peca.userData.posFinal ?? reg.peca.position).clone());
      const L = est.layout?.emendas[id];
      return { centro: p, largura: L?.largura ?? 3, altura: L?.altura ?? 1.5 };
    },
    /** e2e: posicao (cm, mundo) do alvo da mira na ponta de fio desenhada (1,2 cm depois do cobre). */
    posPonta: (id) => {
      const onde = String(id).split('@')[1]?.split('#')[0];
      const est = estacoes.get(onde);
      const reg = est?.fios.get(id);
      if (!reg) return null;
      reg.obj.updateMatrixWorld(true);
      const alvo = reg.obj.userData.alvoPonta;
      const v = alvo ? alvo.getWorldPosition(new THREE.Vector3()) : reg.obj.localToWorld(reg.atual.ate.clone());
      return { x: v.x * 100, y: v.y * 100, z: v.z * 100 };
    },
  };
}
