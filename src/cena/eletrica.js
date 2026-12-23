// Desenha o que o jogador fez (pontos, caixas, eletrodutos) a partir do estado, e faz a mira (raycast).
// Nao decide regra nenhuma: so desenha dados de src/jogo e diz o que esta sob a mira.
import * as THREE from 'three';
import { CM } from './construir.js';
import { NOME_PONTO } from '../jogo/obra.js';
import { QUADRO_ID, PADRAO_ID, comprimentoM, TRACADO } from '../jogo/tracado.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { caixaEmbutir, destacarCaixa } from './pecas.js';
import { definirAberturas } from './materiais.js';
import { lugaresNaLaje, lateralDaPista, caminhoNaPista } from './lajeVisual.js';

const ALCANCE_M = 4.5;
// Eletroduto embutido na laje (regras: obraCivil.tracado.laje): o eixo fica acima da face, entao so o dorso aparece.
const LAJE = TRACADO.laje;

const v3 = (p, d = { x: 0, y: 0, z: 0 }, s = 0) => new THREE.Vector3((p.x + d.x * s) * CM, (p.y + d.y * s) * CM, (p.z + d.z * s) * CM);

// Gira um objeto com +z local para a normal da superficie (parede: y local continua para cima).
function orientar(obj, n) {
  if (n.y === -1) obj.rotation.set(Math.PI / 2, 0, 0);
  else obj.rotation.set(0, Math.atan2(n.x, n.z), 0);
}

// Corrugado: um gomo por repeticao em u (ao longo do tubo). Cor (crista clara, vale escuro) e normal
// (anel em relevo: a inclinacao do gomo vai no canal x do espaco tangente).
function texturasCorrugado() {
  const W = 32, H = 4;
  const cor = document.createElement('canvas');
  const nrm = document.createElement('canvas');
  cor.width = nrm.width = W;
  cor.height = nrm.height = H;
  const cc = cor.getContext('2d'), cn = nrm.getContext('2d');
  const ic = cc.createImageData(W, H), inn = cn.createImageData(W, H);
  for (let x = 0; x < W; x++) {
    const f = (x + 0.5) / W;
    // Perfil do gomo: crista larga e arredondada, vale estreito.
    const alt = Math.pow(Math.sin(f * Math.PI), 0.6);
    const d = 0.6 * Math.pow(Math.sin(f * Math.PI), -0.4) * Math.cos(f * Math.PI) * Math.PI; // derivada aprox.
    const inc = Math.max(-2.2, Math.min(2.2, d * 0.32));
    const l = Math.hypot(inc, 1);
    const k = 0.55 + alt * 0.45;
    for (let y = 0; y < H; y++) {
      const i = (y * W + x) * 4;
      ic.data[i] = ic.data[i + 1] = ic.data[i + 2] = k * 255;
      ic.data[i + 3] = 255;
      inn.data[i] = (-inc / l) * 127.5 + 127.5;
      inn.data[i + 1] = 127.5;
      inn.data[i + 2] = (1 / l) * 127.5 + 127.5;
      inn.data[i + 3] = 255;
    }
  }
  cc.putImageData(ic, 0, 0);
  cn.putImageData(inn, 0, 0);
  const t = new THREE.CanvasTexture(cor);
  const n = new THREE.CanvasTexture(nrm);
  for (const x of [t, n]) {
    x.wrapS = x.wrapT = THREE.RepeatWrapping;
    x.anisotropy = 4;
  }
  t.colorSpace = THREE.SRGBColorSpace;
  return { map: t, normalMap: n };
}

// Rasgo na parede para o eletroduto: faixa de bloco quebrado (mais escura) com borda irregular. Repete ao longo (v).
function texturaRasgo([R, G, B] = [120, 66, 44]) {
  const W = 64, H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  let s = 12345;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  const bordas = Array.from({ length: 33 }, () => [rnd(), rnd()]);
  bordas[32] = bordas[0];
  for (let y = 0; y < H; y++) {
    const f = (y / H) * 32, i0 = Math.floor(f), t = f - i0;
    const be = (bordas[i0][0] * (1 - t) + bordas[i0 + 1][0] * t) * 0.16;
    const bd = (bordas[i0][1] * (1 - t) + bordas[i0 + 1][1] * t) * 0.16;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const i = (y * W + x) * 4;
      if (u < be || u > 1 - bd) continue;
      const g = 0.8 + rnd() * 0.25;
      const meio = Math.abs(u - 0.5) * 2;
      img.data[i] = R * g * (0.75 + meio * 0.3);
      img.data[i + 1] = G * g * (0.75 + meio * 0.3);
      img.data[i + 2] = B * g * (0.75 + meio * 0.3);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Argamassa/reboco quebrado em volta do rasgo: faixa cinza-clara com borda bem irregular (lascas) e granulado.
function texturaArgamassa() {
  const W = 64, H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  let s = 777;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  const nb = 49;
  const bordas = Array.from({ length: nb }, () => [rnd(), rnd()]);
  bordas[nb - 1] = bordas[0];
  for (let y = 0; y < H; y++) {
    const f = (y / H) * (nb - 1), i0 = Math.floor(f), t = f - i0;
    const be = 0.04 + (bordas[i0][0] * (1 - t) + bordas[i0 + 1][0] * t) * 0.3;
    const bd = 0.04 + (bordas[i0][1] * (1 - t) + bordas[i0 + 1][1] * t) * 0.3;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      if (u < be || u > 1 - bd) continue;
      const i = (y * W + x) * 4;
      const g = 0.86 + rnd() * 0.18;
      img.data[i] = 178 * g;
      img.data[i + 1] = 172 * g;
      img.data[i + 2] = 162 * g;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function texturaFita() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 512; // 100 cm
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f2c11a';
  ctx.fillRect(0, 0, 32, 512);
  ctx.fillStyle = '#1b1b1b';
  for (let cm = 0; cm < 100; cm++) {
    const y = 512 - (cm / 100) * 512;
    const w = cm % 10 === 0 ? 26 : cm % 5 === 0 ? 17 : 9;
    ctx.fillRect(0, y - 1, w, cm % 10 === 0 ? 3 : 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Cruz de lapis + etiqueta escrita na parede (com caixa chumbada, so a etiqueta: a cruz ficou sob a caixa).
function texturaMarca(ponto, semCruz = false) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.strokeStyle = 'rgba(48,48,52,0.9)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  if (!semCruz) {
    ctx.beginPath();
    ctx.moveTo(128 - 30, 96);
    ctx.lineTo(128 + 30, 96);
    ctx.moveTo(128, 96 - 30);
    ctx.lineTo(128, 96 + 30);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(48,48,52,0.9)';
  ctx.font = '600 25px system-ui, "Segoe UI", Ubuntu, sans-serif';
  ctx.textAlign = 'center';
  const texto = ponto.tipo === 'luz' ? 'LUZ' : `${NOME_PONTO[ponto.tipo].toUpperCase()} ${ponto.alturaCm}`;
  ctx.fillText(texto, 128, 40);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function criarEletrica(fase, obra, { qualidade = null } = {}) {
  const pe = fase.peDireitoCm;
  const grupo = new THREE.Group();
  grupo.name = 'eletrica';
  const grupoPlanta = new THREE.Group();
  grupoPlanta.name = 'eletrica-planta';

  // ---------- materiais e geometrias reaproveitados ----------
  // Cores validadas (VALIDACAO.md item 23): corrugado amarelo na parede, laranja na laje.
  const { map: corrugado, normalMap: corrugadoN } = texturasCorrugado();
  const ns = new THREE.Vector2(1.6, 1.6);
  const mat = {
    tuboParede: new THREE.MeshStandardMaterial({ color: 0xf0c419, map: corrugado, normalMap: corrugadoN, normalScale: ns, roughness: 0.5 }),
    // Um pouco de brilho proprio: embaixo da laje quase nao bate luz e o conduite embutido tem de continuar visivel.
    tuboLaje: new THREE.MeshStandardMaterial({ color: 0xf07d1a, map: corrugado, normalMap: corrugadoN, normalScale: ns, roughness: 0.5, emissive: 0xf07d1a, emissiveMap: corrugado, emissiveIntensity: 0.22 }),
    tuboQuente: new THREE.MeshStandardMaterial({ color: 0xd0180a, map: corrugado, normalMap: corrugadoN, normalScale: ns, roughness: 0.5, emissive: 0xff2a00, emissiveIntensity: 0.6 }),
    tuboPrevia: new THREE.MeshStandardMaterial({ color: 0xcfe8ff, map: corrugado, roughness: 0.55, transparent: true, opacity: 0.7 }),
    rasgo: new THREE.MeshStandardMaterial({ depthWrite: false, map: texturaRasgo(), roughness: 0.95, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    // O mesmo rasgo no concreto da laje (cinza escuro) e a argamassa que chumba o tubo de tanto em tanto.
    rasgoLaje: new THREE.MeshStandardMaterial({ depthWrite: false, map: texturaRasgo([158, 152, 142]), roughness: 1, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    chumbamento: new THREE.MeshStandardMaterial({ color: 0xa39d93, roughness: 1 }),
    // Reboco/argamassa quebrada em volta do rasgo (faixa clara mais larga, borda irregular).
    argamassa: new THREE.MeshStandardMaterial({ depthWrite: false, map: texturaArgamassa(), roughness: 1, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    // Bucha/luva na caixa (PVC cinza).
    acessorio: new THREE.MeshStandardMaterial({ color: 0x6e7378, roughness: 0.6 }),
    selecao: new THREE.MeshBasicMaterial({ color: 0xf2b705, transparent: true, opacity: 0.9, depthTest: false }),
    fita: new THREE.MeshBasicMaterial({ map: texturaFita() }),
    previa: new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.05, gapSize: 0.035, depthTest: false, transparent: true }),
    // planta baixa
    pLaje: new THREE.MeshBasicMaterial({ color: 0xe0701a }),
    pPiso: new THREE.MeshBasicMaterial({ color: 0x8a4f1c }),
    // Canaleta aberta no contrapiso (ainda sem argamassa): fundo escuro e rebarba clara dos lados.
    canaleta: new THREE.MeshStandardMaterial({ depthWrite: false, color: 0x2f2b27, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    rebarba: new THREE.MeshStandardMaterial({ depthWrite: false, color: 0xa79d8f, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    pParede: new THREE.MeshBasicMaterial({ color: 0xc99600 }),
    pSimbolo: new THREE.MeshBasicMaterial({ color: 0x1b1d21 }),
    pLuz: new THREE.MeshBasicMaterial({ color: 0xf2b705 }),
    pAlerta: new THREE.MeshBasicMaterial({ color: 0xd9302c }),
  };
  // Decalques de rasgo: nao gravam profundidade e saem antes dos tubos (vistos de lado, cobriam o conduite).
  const ORDEM = new Map([[mat.argamassa, 1], [mat.rebarba, 1], [mat.rasgo, 1.1], [mat.rasgoLaje, 1.1], [mat.canaleta, 1.1]]);
  const geo = {
    plano: new THREE.PlaneGeometry(1, 1),
    marca: new THREE.PlaneGeometry(0.4, 0.25).translate(0, 0.05, 0), // cruz no centro (0,0)
    anel: new THREE.RingGeometry(0.085, 0.1, 32),
    // planta: simbolos deitados (na planta o "para cima" da tela e -z)
    pCirculo: new THREE.CircleGeometry(0.07, 20).rotateX(-Math.PI / 2),
    pPequeno: new THREE.CircleGeometry(0.04, 16).rotateX(-Math.PI / 2),
    pTriangulo: new THREE.CircleGeometry(0.065, 3).rotateX(-Math.PI / 2),
    pQuadrado: new THREE.PlaneGeometry(0.11, 0.11).rotateX(-Math.PI / 2),
    pTira: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  };

  // ---------- alvos da mira ----------
  // Moveis, loucas, ducha, portas e janelas (grupo 'moveis') ficam fora da mira: o raio atravessa ate a
  // parede de tras (o ponto da ducha e a tomada atras do rack sao marcados na parede, atras do movel).
  const alvosObra = [];
  obra.traverse((o) => {
    if (!o.isMesh) return;
    let p = o;
    // contrapiso (e a junta da divisao): o conduite passa pelo piso (rodada 9)
    while (p && !['paredes', 'teto', 'box', 'quadro', 'moveis', 'contrapiso', 'juntas-divisao'].includes(p.name)) p = p.parent;
    if (p?.name === 'moveis') return;
    const nome = p?.name;
    o.userData.alvo = nome === 'quadro' ? { tipo: 'quadro', id: QUADRO_ID } : nome ? { tipo: 'superficie' } : { tipo: 'outro' };
    alvosObra.push(o);
  });

  // ---------- desenho a partir do estado ----------
  const descartaveis = []; // geometrias e texturas criadas por desenho
  let alvosEletrica = [];

  function limpar() {
    for (const g of [grupo, grupoPlanta]) {
      for (const o of [...g.children]) if (!o.userData.fixo) g.remove(o);
    }
    for (const d of descartaveis.splice(0)) d.dispose();
    alvosEletrica = [];
  }

  function malha(g, m, alvo) {
    const o = new THREE.Mesh(g, m);
    if (alvo) {
      o.userData.alvo = alvo;
      alvosEletrica.push(o);
    }
    return o;
  }

  // Posicao de desenho de um ponto do caminho: afastado da parede e/ou abaixo da laje.
  // No contrapiso (y < 0): o tubo fica deitado na canaleta aberta, com o dorso um pouco acima do piso.
  function deslocar(p, o) {
    const naLaje = p.y >= pe - 0.5;
    const n = p.normal || { x: 0, y: 0, z: 0 };
    const deitado = n.y !== 0;
    const dx = deitado ? 0 : n.x * o;
    const dz = deitado ? 0 : n.z * o;
    const y = p.y < 0 ? -0.25 * (o / 0.6) : p.y - (naLaje ? o : 0);
    return new THREE.Vector3((p.x + dx) * CM, y * CM, (p.z + dz) * CM);
  }

  // ---------- eletroduto 3D (rodada 11) ----------
  // Malhas mescladas por material: cada desenho junta as pecas (tubos, rasgos, chumbamentos) numa malha por material
  // (poucas chamadas de desenho no perfil baixa). A mira acha o eletroduto pela face atingida (userData.alvoPorFace).
  function novoColetor() {
    return new Map(); // material -> [{ geo, alvo }]
  }
  function coletar(col, material, geo, alvo = null) {
    if (!col.has(material)) col.set(material, []);
    col.get(material).push({ geo, alvo });
  }
  function fecharColetor(col, { sombra = false } = {}) {
    for (const [material, itens] of col) {
      if (!itens.length) continue;
      const faixas = [];
      let f = 0;
      for (const it of itens) {
        f += (it.geo.index ? it.geo.index.count : it.geo.attributes.position.count) / 3;
        faixas.push({ fim: f, alvo: it.alvo });
      }
      const g = itens.length === 1 ? itens[0].geo : mergeGeometries(itens.map((it) => it.geo), false);
      if (itens.length > 1) for (const it of itens) it.geo.dispose();
      descartaveis.push(g);
      const m = new THREE.Mesh(g, material);
      m.castShadow = sombra;
      m.renderOrder = ORDEM.get(material) ?? 2;
      if (faixas.some((k) => k.alvo)) {
        m.userData.alvoPorFace = faixas;
        alvosEletrica.push(m);
      }
      grupo.add(m);
    }
  }

  // Divisoes do tubo: poucas no perfil baixa (Intel HD 2500), um anel por trecho reto e poucos por curva.
  const SEG = qualidade?.nome === 'baixa' ? { radial: 6, curva: 4 } : qualidade?.nome === 'media' ? { radial: 8, curva: 6 } : { radial: 10, curva: 8 };
  const zonaDe = (p) => {
    const n = p.normal || { x: 0, y: 0, z: 0 };
    if (n.y === -1) return 'laje';
    if (n.y === 1) return 'piso';
    if (p.y >= pe - 0.5) return 'quina';
    if (p.y < 0) return 'pe';
    return 'parede';
  };

  // Pontos 3D do eixo do tubo (metros) com a zona de cada um. Na parede o tubo fica dentro do rasgo (eixo um pouco
  // atras da face); na laje, embutido no concreto (eixo acima da face: so o dorso aparece; `fundo` entra um pouco
  // mais, para os que se cruzam); no contrapiso deitado na canaleta. Na quina parede/laje a curva e fechada e fica
  // dentro do rasgo; no pe da parede o tubo sai do rasgo ao fazer a curva.
  function pontos3d(caminho, r, raioCm, fundo = 0) {
    const rec = r * 0.25;
    const offL = r;
    const V = (x, y, z) => new THREE.Vector3(x * CM, y * CM, z * CM);
    const out = [];
    const raioFechado = LAJE.raioQuinaDiametros * 2 * r * CM;
    const yLaje = pe + r * (LAJE.embutidoRaio + fundo * LAJE.fundoExtraRaio);
    caminho.forEach((p, i) => {
      const zona = zonaDe(p);
      const n = p.normal || { x: 0, y: 0, z: 0 };
      if (zona === 'laje') return void out.push({ v: V(p.x, yLaje, p.z), zona });
      if (zona === 'piso') return void out.push({ v: V(p.x, -0.25 * r, p.z), zona });
      if (zona === 'parede') return void out.push({ v: V(p.x - n.x * rec, p.y, p.z - n.z * rec), zona, raio: raioFechado }); // a curva cabe no rasgo
      if (zona === 'quina') return void out.push({ v: V(p.x - n.x * rec, yLaje, p.z - n.z * rec), zona: 'laje', raio: raioFechado });
      const yPlano = -0.25 * r;
      const saida = (viz) => {
        const s = Math.min(2 * raioCm, Math.abs(viz.y - p.y) / 2);
        return { v: V(p.x - n.x * rec, yPlano + s, p.z - n.z * rec), zona: 'parede' };
      };
      const ant = caminho[i - 1];
      const prox = caminho[i + 1];
      if (ant && zonaDe(ant) === 'parede') out.push(saida(ant));
      out.push({ v: V(p.x + n.x * offL, yPlano, p.z + n.z * offL), zona: 'piso' });
      if (prox && zonaDe(prox) === 'parede') out.push(saida(prox));
    });
    return out;
  }

  // Pecas do eixo: retas e curvas (raio ~ 6x o diametro, menor se o trecho for curto). A curva na troca
  // parede/laje e dividida ao meio: cada metade fica com a cor do seu lado.
  function pecasDoEixo(pts, raioM) {
    const lista = [];
    const plano = (a, b) => a.zona !== 'parede' && b.zona !== 'parede';
    const QB = (a, b, c) => new THREE.QuadraticBezierCurve3(a, b, c);
    let atual = pts[0].v.clone();
    for (let i = 1; i < pts.length; i++) {
      const b = pts[i].v;
      const pl = plano(pts[i - 1], pts[i]);
      if (i < pts.length - 1) {
        const dIn = b.clone().sub(pts[i - 1].v);
        const dOut = pts[i + 1].v.clone().sub(b);
        const ang = dIn.angleTo(dOut);
        if (ang < 0.02 || dIn.length() < 1e-5 || dOut.length() < 1e-5) {
          if (b.distanceTo(atual) > 1e-5) lista.push({ c: new THREE.LineCurve3(atual.clone(), b.clone()), plano: pl });
          atual = b.clone();
          continue;
        }
        const d = Math.min((pts[i].raio ?? raioM) * Math.tan(ang / 2), dIn.length() / 2, dOut.length() / 2);
        const ini = b.clone().sub(dIn.setLength(d));
        const fim = b.clone().add(dOut.setLength(d));
        if (ini.distanceTo(atual) > 1e-5) lista.push({ c: new THREE.LineCurve3(atual.clone(), ini), plano: pl });
        const plOut = plano(pts[i], pts[i + 1]);
        if (pl === plOut) lista.push({ c: QB(ini, b.clone(), fim), plano: pl, curva: true });
        else {
          const m1 = ini.clone().lerp(b, 0.5);
          const m2 = b.clone().lerp(fim, 0.5);
          const meio = m1.clone().lerp(m2, 0.5);
          lista.push({ c: QB(ini, m1, meio), plano: pl, curva: true }, { c: QB(meio, m2, fim), plano: plOut, curva: true });
        }
        atual = fim;
      } else if (b.distanceTo(atual) > 1e-5) lista.push({ c: new THREE.LineCurve3(atual.clone(), b.clone()), plano: pl });
    }
    return lista;
  }

  const geoAnel = (raioM, alturaM) => new THREE.CylinderGeometry(raioM, raioM, alturaM, SEG.radial, 1, true);
  const Y_UP = new THREE.Vector3(0, 1, 0);
  // Anel (bucha na entrada da caixa) centrado em `c`, ao longo de `dir`.
  function anel(col, c, dir, raioM, alturaM) {
    const g = geoAnel(raioM, alturaM);
    const q = new THREE.Quaternion().setFromUnitVectors(Y_UP, dir.clone().normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(c, q, new THREE.Vector3(1, 1, 1)));
    coletar(col, mat.acessorio, g);
  }

  /**
   * Eletroduto: tubo continuo com curvas suaves (CurvePath de retas e Bezier), amarelo na parede e laranja na laje
   * e no piso. aparar: cm cortados no inicio/fim (o tubo entra pela orelha de cima/baixo da caixa, nao vai ate o
   * centro). fundo: 0 a 2, o quanto entra a mais na laje (lajeVisual.js). acessorios: bucha nas pontas e chumbamentos.
   */
  function tubos(col, caminhoDados, diametroMm, materialParede, materialLaje, alvo, aparar = [0, 0], fundo = 0, acessorios = true) {
    const r = diametroMm / 20; // cm
    const raioCm = (TRACADO.raioCurvaDiametros * diametroMm) / 10;
    const pts = pontos3d(caminhoDados, r, raioCm, fundo);
    if (pts.length < 2) return;
    const cortar = (i, j, cm) => {
      const d = pts[j].v.clone().sub(pts[i].v);
      if (cm > 0 && d.length() > 0) pts[i].v.add(d.setLength(Math.min(cm * CM, d.length() / 2)));
    };
    cortar(0, 1, aparar[0]);
    cortar(pts.length - 1, pts.length - 2, aparar[1]);
    const rM = r * CM;
    let u = 0;
    for (const peca of pecasDoEixo(pts, raioCm * CM)) {
      const len = peca.c.getLength();
      if (len < 1e-5) continue;
      const g = new THREE.TubeGeometry(peca.c, peca.curva ? SEG.curva : 1, rM, SEG.radial, false);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setX(k, (u + uv.getX(k) * len) / 0.009); // um gomo a cada ~9 mm
      u += len;
      coletar(col, peca.plano ? materialLaje : materialParede, g, alvo);
      // Chumbamento: massa por cima do tubo na laje, a cada LAJE.chumbamentoCm nos trechos retos.
      if (acessorios && !peca.curva && peca.plano && peca.c.v1.y > (pe - 20) * CM) {
        const passo = LAJE.chumbamentoCm * CM;
        const d = peca.c.v2.clone().sub(peca.c.v1);
        for (let s = passo / 2; s < len - 0.05; s += passo) {
          const c = peca.c.getPointAt(s / len);
          const m = new THREE.SphereGeometry(1, 8, 6);
          m.scale(0.034, rM * 0.95, rM * 1.9).rotateY(-Math.atan2(d.z, d.x)).translate(c.x, pe * CM, c.z);
          coletar(col, mat.chumbamento, m);
        }
      }
    }
    if (!acessorios) return;
    // Bucha/luva na entrada da caixa (e na saida do quadro).
    const ponta = (a, b) => {
      const dir = b.clone().sub(a);
      if (dir.length() < 1e-5) return;
      anel(col, a.clone().add(dir.clone().setLength(0.006)), dir, rM * 1.22, 0.014);
    };
    ponta(pts[0].v, pts[1].v);
    ponta(pts[pts.length - 1].v, pts[pts.length - 2].v);
  }

  // Rasgo na parede sob cada trecho de parede: canaleta quebrada no bloco (escura, borda irregular) sobre uma
  // faixa mais larga de argamassa/reboco quebrado. Decalques baratos (sem CSG), mesclados num desenho cada.
  const objRasgo = new THREE.Object3D();
  function rasgos(col, caminho, diametroMm, aparar) {
    const larg = (diametroMm / 10 + 2.2) * CM;
    for (let i = 1; i < caminho.length; i++) {
      const a = caminho[i - 1], b = caminho[i];
      const n = b.normal;
      if (!n || n.y !== 0 || (a.y >= pe - 0.5 && b.y >= pe - 0.5) || (a.y < 0 && b.y < 0)) continue;
      if (a.normal && (a.normal.x !== n.x || a.normal.z !== n.z)) continue;
      const va = v3(a), vb = v3(b);
      const d = vb.clone().sub(va);
      if (i === 1 && aparar[0]) va.add(d.clone().setLength(Math.min(aparar[0] * CM, d.length() / 2)));
      if (i === caminho.length - 1 && aparar[1]) vb.sub(d.clone().setLength(Math.min(aparar[1] * CM, d.length() / 2)));
      const len = va.distanceTo(vb);
      if (len < 0.02) continue;
      objRasgo.position.copy(va).add(vb).multiplyScalar(0.5);
      orientar(objRasgo, n);
      const lado = new THREE.Vector3(n.z, 0, -n.x);
      objRasgo.rotateZ(-Math.atan2(d.dot(lado), d.y));
      for (const [w, material, afasta] of [[larg * 1.9, mat.argamassa, 0.0003], [larg, mat.rasgo, 0.0005]]) {
        const g = new THREE.PlaneGeometry(w, len + w * 0.6);
        const uv = g.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * ((len + w) / 0.4));
        objRasgo.position.add(new THREE.Vector3(n.x, 0, n.z).multiplyScalar(afasta));
        objRasgo.updateMatrix();
        g.applyMatrix4(objRasgo.matrix);
        objRasgo.position.sub(new THREE.Vector3(n.x, 0, n.z).multiplyScalar(afasta));
        coletar(col, material, g);
      }
    }
  }

  // Rasgo na laje em volta de cada trecho embutido: concreto quebrado (escuro, borda irregular) sobre a faixa clara de
  // argamassa, como na parede. O rasgo tambem e alvo da mira (o dorso do tubo que aparece e estreito).
  function rasgosLaje(col, caminho, diametroMm, alvo, aparar) {
    const larg = (diametroMm / 10 + 1.8) * CM;
    for (let i = 1; i < caminho.length; i++) {
      let a = caminho[i - 1], b = caminho[i];
      if (a.y < pe - 0.5 || b.y < pe - 0.5) continue;
      const cheio = Math.hypot(b.x - a.x, b.z - a.z);
      // na caixa de laje o rasgo para antes da boca
      const c1 = i === 1 && a.normal?.y === -1 ? aparar[0] : 0, c2 = i === caminho.length - 1 && b.normal?.y === -1 ? aparar[1] : 0;
      if (cheio - c1 - c2 < 2) continue;
      const em = (cm) => ({ x: a.x + ((b.x - a.x) * cm) / cheio, z: a.z + ((b.z - a.z) * cm) / cheio });
      [a, b] = [em(c1), em(cheio - c2)];
      const len = (cheio - c1 - c2) * CM;
      const ang = Math.atan2(b.x - a.x, b.z - a.z);
      for (const [w, material, y, al] of [[larg * 1.8, mat.argamassa, 0.0003, null], [larg, mat.rasgoLaje, 0.0006, alvo]]) {
        const g = new THREE.PlaneGeometry(w, len + w * 0.5);
        const uv = g.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * ((len + w) / 0.4));
        g.rotateX(Math.PI / 2).rotateY(ang).translate(((a.x + b.x) / 2) * CM, pe * CM - y, ((a.z + b.z) / 2) * CM);
        coletar(col, material, g, al);
      }
    }
  }

  // Canaleta quebrada no contrapiso sob cada trecho no piso (aberta: o eletroduto aparece la dentro).
  function canaletas(caminho, diametroMm) {
    const larg = diametroMm / 10 + 2.2; // cm, como o rasgo da parede
    for (let i = 1; i < caminho.length; i++) {
      const a = caminho[i - 1], b = caminho[i];
      if (!(a.y < 0 && b.y < 0)) continue;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 1) continue;
      const ang = -Math.atan2(b.z - a.z, b.x - a.x);
      const meio = new THREE.Vector3(((a.x + b.x) / 2) * CM, 0, ((a.z + b.z) / 2) * CM);
      for (const [w, m, y] of [[larg + 2.4, mat.rebarba, 0.0006], [larg, mat.canaleta, 0.0009]]) {
        const g = new THREE.PlaneGeometry((len + w) * CM, w * CM).rotateX(-Math.PI / 2);
        descartaveis.push(g);
        const o = new THREE.Mesh(g, m);
        o.rotation.y = ang;
        o.position.copy(meio).setY(y);
        o.renderOrder = ORDEM.get(m);
        o.receiveShadow = true;
        grupo.add(o);
      }
    }
  }

  function desenharPonto(p, selecionado, comCaixa = false) {
    const n = p.normal;
    const t = texturaMarca(p, comCaixa);
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
    descartaveis.push(t, m);
    const marca = malha(geo.marca, m, { tipo: 'ponto', id: p.id });
    marca.position.copy(v3(p.posicao, n, 0.25));
    orientar(marca, n);
    grupo.add(marca);
    if (selecionado) {
      const anel = new THREE.Mesh(geo.anel, mat.selecao);
      anel.position.copy(v3(p.posicao, n, 0.9));
      orientar(anel, n);
      anel.renderOrder = 5;
      grupo.add(anel);
    }
  }

  // Caixa chumbada de verdade (pecas.js): a boca abre a parede (materiais.definirAberturas) e o copo aparece.
  let aberturas = [];
  function desenharCaixa(c, p, alerta) {
    const n = p.normal;
    const cx = caixaEmbutir({ tipo: c.tipo, chumbada: true });
    cx.position.copy(v3(p.posicao));
    orientar(cx, n);
    cx.name = `caixa-${c.id}`;
    const alvo = { tipo: 'caixa', id: c.id, pontoId: p.id };
    cx.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.alvo = alvo;
      alvosEletrica.push(o);
    });
    if (alerta) destacarCaixa(cx, true);
    grupo.add(cx);
    const ab = cx.userData.abertura;
    const eixo = n.y !== 0 ? 1 : n.x !== 0 ? 0 : 2;
    aberturas.push({ centro: cx.position.clone(), eixo, meiaU: ab.meiaU, meiaV: ab.meiaV, octogono: ab.octogono });
  }

  // ---------- planta baixa ----------
  function tiraPlanta(a, b, material, larguraCm = 3.5) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 1) return;
    const m = new THREE.Mesh(geo.pTira, material);
    m.scale.set((len + larguraCm) * CM, 1, larguraCm * CM);
    m.rotation.y = -Math.atan2(dz, dx);
    m.position.set(((a.x + b.x) / 2) * CM, 0, ((a.z + b.z) / 2) * CM);
    grupoPlanta.add(m);
  }
  const naPlanta = (p, afasta = 7) => {
    const n = p.normal || { x: 0, y: 0, z: 0 };
    const ehParede = n.y !== -1 && p.y < pe - 0.5;
    return { x: p.x + (ehParede ? n.x * afasta : 0), z: p.z + (ehParede ? n.z * afasta : 0) };
  };
  function simboloPlanta(p, alerta) {
    const g = { luz: geo.pCirculo, tomada: geo.pTriangulo, interruptor: geo.pPequeno, chuveiro: geo.pQuadrado }[p.tipo];
    const m = new THREE.Mesh(g, alerta ? mat.pAlerta : p.tipo === 'luz' ? mat.pLuz : mat.pSimbolo);
    const q = naPlanta(p.posicao ? { ...p.posicao, normal: p.normal } : p, 10);
    m.position.set(q.x * CM, 0.01, q.z * CM);
    if (p.tipo === 'tomada') m.rotation.y = Math.atan2(p.normal.x, p.normal.z) + Math.PI / 2;
    grupoPlanta.add(m);
    if (p.tipo === 'luz') {
      const borda = new THREE.Mesh(geo.pPequeno, mat.pSimbolo);
      borda.position.set(q.x * CM, 0.02, q.z * CM);
      borda.scale.setScalar(0.5);
      grupoPlanta.add(borda);
    }
  }

  /**
   * Redesenha tudo. opcoes: { selecionadoId, destacados: Set de ids (caixas/pontos), tracado: { caminho, diametroMm } }.
   * Devolve os rotulos da planta: [{ texto, x, z, classe }] em cm.
   */
  function desenhar(estado, { selecionadoId = null, destacados = new Set(), tracado = null, aquecidos = new Set() } = {}) {
    limpar();
    aberturas = [];
    const inst = estado.instalacao;
    const rotulos = [];
    const caixaDe = new Map((inst.caixas || []).map((c) => [c.pontoId, c]));
    for (const p of inst.pontos) {
      const c = caixaDe.get(p.id);
      desenharPonto(p, p.id === selecionadoId, !!c);
      const alerta = destacados.has(p.id) || (c && destacados.has(c.id));
      if (c) desenharCaixa(c, p, alerta);
      simboloPlanta(p, alerta);
      // Rotulo de ponto de parede: do lado de fora quando a parede da para a direita ou para baixo
      // da planta (as cotas ficam em cima e a esquerda); senao, dentro do comodo.
      const n = p.normal;
      const fora = n.x === -1 || n.z === -1;
      const esp = fase.geometria.espessuraParedeCm ?? 15;
      const q = naPlanta({ ...p.posicao, normal: n }, fora ? -(esp + (n.x ? 48 : 16)) : 22);
      const texto = `${p.tipo === 'luz' ? 'Luz' : `${NOME_PONTO[p.tipo]} ${p.alturaCm}`}${c ? ` · ${c.tipo}` : ''}`;
      rotulos.push({ texto, x: q.x, z: q.z + (p.normal.x ? 12 : 0) + (p.tipo === 'luz' ? -17 : 0), classe: `marca${alerta ? ' alerta' : ''}` });
    }
    const lugares = lugaresNaLaje(inst.eletrodutos, pe);
    const col = novoColetor();
    inst.eletrodutos.forEach((e) => {
      // O tubo entra pela orelha de cima (ou de baixo) da caixa: para na borda dela (caixa 4x2: ~5 cm de meia
      // altura), com a bucha; o rasgo vai ate a boca da caixa. Quadro e padrao: sai do topo.
      // Pelo lado, a caixa 4x2 e mais estreita.
      const ponta = (no, p, viz) => {
        if (no === QUADRO_ID || no === PADRAO_ID) return 0;
        const deLado = p.normal?.y === 0 && Math.abs(viz.y - p.y) < 5.5 && Math.hypot(viz.x - p.x, viz.z - p.z) > 5.5;
        return deLado && inst.caixas.find((c) => c.id === no)?.tipo === '4x2' ? 3 : 5.2;
      };
      const cam = e.caminho;
      const aparar = [ponta(e.de, cam[0], cam[1]), ponta(e.ate, cam.at(-1), cam.at(-2))];
      const { fundo, pista } = lugares.get(e.id);
      const visual = caminhoNaPista(e.caminho, pe, lateralDaPista(pista, LAJE.pistaCm)); // so desenho
      const alvo = { tipo: 'eletroduto', id: e.id };
      const quente = aquecidos.has(e.id);
      rasgos(col, e.caminho, e.diametroMm, aparar.map((a) => Math.max(0, a - 0.6)));
      rasgosLaje(col, visual, e.diametroMm, alvo, aparar.map((v) => (v ? 7.5 : 0)));
      canaletas(e.caminho, e.diametroMm);
      tubos(col, visual, e.diametroMm, quente ? mat.tuboQuente : mat.tuboParede, quente ? mat.tuboQuente : mat.tuboLaje, alvo, aparar, fundo);
      for (let i = 1; i < e.caminho.length; i++) {
        const a = e.caminho[i - 1];
        const b = e.caminho[i];
        const laje = a.y >= pe - 0.5 && b.y >= pe - 0.5;
        tiraPlanta(naPlanta(a), naPlanta(b), laje ? mat.pLaje : a.y < 0 && b.y < 0 ? mat.pPiso : mat.pParede);
      }
      // Rotulo no meio do trecho mais comprido.
      let melhor = null;
      for (let i = 1; i < e.caminho.length; i++) {
        const a = naPlanta(e.caminho[i - 1]);
        const b = naPlanta(e.caminho[i]);
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        if (!melhor || len > melhor.len) melhor = { len, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, emZ: Math.abs(b.z - a.z) > Math.abs(b.x - a.x) };
      }
      if (melhor?.len > 20) rotulos.push({ texto: e.id, x: melhor.x, z: melhor.z, classe: 'eletroduto' });
    });
    definirAberturas(aberturas);
    if (tracado && tracado.caminho.length > 1) {
      tubos(col, tracado.caminho, tracado.diametroMm, mat.tuboPrevia, mat.tuboPrevia, null, [tracado.de === QUADRO_ID || tracado.de === PADRAO_ID ? 0 : 5.2, 0], 0, false);
    }
    fecharColetor(col);
    return rotulos;
  }

  // ---------- previa do proximo trecho e fita metrica ----------
  const previa = new THREE.Line(new THREE.BufferGeometry(), mat.previa);
  previa.userData.fixo = true;
  previa.renderOrder = 6;
  previa.frustumCulled = false;
  previa.visible = false;
  grupo.add(previa);
  const posPrevia = new Float32Array(3 * 16);
  const distPrevia = new Float32Array(16);
  previa.geometry.setAttribute('position', new THREE.BufferAttribute(posPrevia, 3));
  // Distancias do tracejado num atributo fixo: Line.computeLineDistances() cria um atributo (e um
  // buffer WebGL que nunca e apagado) a cada chamada, e a previa e atualizada a cada quadro.
  previa.geometry.setAttribute('lineDistance', new THREE.BufferAttribute(distPrevia, 1));

  function definirPrevia(pontos) {
    if (!pontos || pontos.length < 2) {
      previa.visible = false;
      return;
    }
    const n = Math.min(pontos.length, 16);
    let ant = null;
    for (let i = 0; i < n; i++) {
      const v = deslocar(pontos[i], 1.2);
      posPrevia.set([v.x, v.y, v.z], i * 3);
      distPrevia[i] = ant ? distPrevia[i - 1] + ant.distanceTo(v) : 0;
      ant = v;
    }
    previa.geometry.setDrawRange(0, n);
    previa.geometry.attributes.position.needsUpdate = true;
    previa.geometry.attributes.lineDistance.needsUpdate = true;
    previa.visible = true;
  }

  const fita = new THREE.Mesh(geo.plano, mat.fita);
  fita.userData.fixo = true;
  fita.visible = false;
  grupo.add(fita);
  /** Fita do piso ate a mira, encostada na parede. */
  function definirFita(pos, normal) {
    if (!pos || !normal || normal.y === -1 || pos.y <= 1) {
      fita.visible = false;
      return;
    }
    const h = pos.y;
    fita.scale.set(0.018, h * CM, 1);
    fita.position.set((pos.x + normal.x * 0.4) * CM, (h / 2) * CM, (pos.z + normal.z * 0.4) * CM);
    // Desloca a fita 4 cm para o lado, para nao cobrir a marca.
    const lado = { x: normal.z, z: -normal.x };
    fita.position.x += lado.x * 0.04;
    fita.position.z += lado.z * 0.04;
    orientar(fita, normal);
    mat.fita.map.repeat.set(1, h / 100);
    fita.visible = true;
  }

  // ---------- mira ----------
  const ray = new THREE.Raycaster();
  ray.far = ALCANCE_M;
  const centro = new THREE.Vector2(0, 0);
  const nrm = new THREE.Vector3();
  /** O que esta no centro da tela: { tipo, id?, pontoId?, pos: {x,y,z} cm, normal } ou null (longe demais). */
  function mirar(camera, extras = []) {
    ray.setFromCamera(centro, camera);
    const hits = ray.intersectObjects([...extras, ...alvosEletrica, ...alvosObra], false);
    const h = hits.find((x) => x.object.visible && x.object.parent?.visible !== false);
    if (!h) return null;
    nrm.copy(h.face.normal).transformDirection(h.object.matrixWorld);
    const normal = { x: Math.round(nrm.x), y: Math.round(nrm.y), z: Math.round(nrm.z) };
    // Modo Livre: o que da para acionar na peca mirada (disjuntor/geral do quadro: userData.acionar num ancestral).
    let acionar = null;
    for (let o = h.object; o && acionar == null; o = o.parent) acionar = o.userData?.acionar ?? null;
    // Malha mesclada (eletrodutos): o alvo sai da faixa de faces atingida.
    const faixas = h.object.userData.alvoPorFace;
    const alvoBase = faixas ? (faixas.find((k) => h.faceIndex < k.fim)?.alvo ?? { tipo: 'outro' }) : h.object.userData.alvo;
    // Ponta de fio (montagem 3D): userData.fioId num ancestral.
    let fioPonta = null;
    for (let o = h.object; o && fioPonta == null; o = o.parent) fioPonta = o.userData?.fioId ?? null;
    // Emenda (rodada 12, conector ou torcida dentro da caixa): userData.emendaId ('<caixa>/<emenda>') num ancestral.
    let emenda = null;
    for (let o = h.object; o && emenda == null; o = o.parent) emenda = o.userData?.emendaId ?? null;
    // Rodada 24: barramento, pente ou tampa cega do quadro ({ tipo, id }).
    let peca = null;
    for (let o = h.object; o && peca == null; o = o.parent) peca = o.userData?.pecaQuadro ?? null;
    return { ...alvoBase, pos: { x: h.point.x / CM, y: h.point.y / CM, z: h.point.z / CM }, normal, distanciaM: h.distance, acionar, fioPonta, emenda, peca };
  }

  // Eletroduto aquecendo: vermelho-alaranjado pulsando.
  let t = 0;
  function animar(dt) {
    t += dt;
    const k = 0.5 + 0.5 * Math.sin(t * 5.5);
    // Vermelho em brasa pulsando ate laranja vivo (o corrugado da laje ja e laranja: precisa contrastar).
    mat.tuboQuente.emissiveIntensity = 0.35 + 0.65 * k;
    mat.tuboQuente.emissive.setRGB(1, 0.03 + 0.12 * k, 0);
    mat.tuboQuente.color.setRGB(0.7, 0.02, 0.01);
  }

  return { grupo, grupoPlanta, desenhar, mirar, definirPrevia, definirFita, animar };
}
