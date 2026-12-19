// Desenha o que o jogador fez (pontos, caixas, eletrodutos) a partir do estado, e faz a mira (raycast).
// Nao decide regra nenhuma: so desenha dados de src/jogo e diz o que esta sob a mira.
import * as THREE from 'three';
import { CM } from './construir.js';
import { NOME_PONTO } from '../jogo/obra.js';
import { QUADRO_ID, comprimentoM } from '../jogo/tracado.js';
import { caixaEmbutir, destacarCaixa } from './pecas.js';
import { definirAberturas } from './materiais.js';

const ALCANCE_M = 4.5;
// Eletrodutos na laje em camadas (so desenho), para os que se cruzam nao se atravessarem.
// 3,4 cm > soma dos raios de dois eletrodutos de 32 mm.
const PASSO_CAMADA_CM = 3.4;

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
function texturaRasgo() {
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
      img.data[i] = 120 * g * (0.75 + meio * 0.3);
      img.data[i + 1] = 66 * g * (0.75 + meio * 0.3);
      img.data[i + 2] = 44 * g * (0.75 + meio * 0.3);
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

export function criarEletrica(fase, obra) {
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
    tuboLaje: new THREE.MeshStandardMaterial({ color: 0xf07d1a, map: corrugado, normalMap: corrugadoN, normalScale: ns, roughness: 0.5 }),
    tuboQuente: new THREE.MeshStandardMaterial({ color: 0xd0180a, map: corrugado, normalMap: corrugadoN, normalScale: ns, roughness: 0.5, emissive: 0xff2a00, emissiveIntensity: 0.6 }),
    tuboPrevia: new THREE.MeshStandardMaterial({ color: 0xcfe8ff, map: corrugado, roughness: 0.55, transparent: true, opacity: 0.7 }),
    rasgo: new THREE.MeshStandardMaterial({ map: texturaRasgo(), roughness: 0.95, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    selecao: new THREE.MeshBasicMaterial({ color: 0xf2b705, transparent: true, opacity: 0.9, depthTest: false }),
    fita: new THREE.MeshBasicMaterial({ map: texturaFita() }),
    previa: new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.05, gapSize: 0.035, depthTest: false, transparent: true }),
    // planta baixa
    pLaje: new THREE.MeshBasicMaterial({ color: 0xe0701a }),
    pPiso: new THREE.MeshBasicMaterial({ color: 0x8a4f1c }),
    // Canaleta aberta no contrapiso (ainda sem argamassa): fundo escuro e rebarba clara dos lados.
    canaleta: new THREE.MeshStandardMaterial({ color: 0x2f2b27, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    rebarba: new THREE.MeshStandardMaterial({ color: 0xa79d8f, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    pParede: new THREE.MeshBasicMaterial({ color: 0xc99600 }),
    pSimbolo: new THREE.MeshBasicMaterial({ color: 0x1b1d21 }),
    pLuz: new THREE.MeshBasicMaterial({ color: 0xf2b705 }),
    pAlerta: new THREE.MeshBasicMaterial({ color: 0xd9302c }),
  };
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
  // extraLaje: cm a mais abaixo da laje (camada do eletroduto, para os que se cruzam nao se atravessarem).
  // No contrapiso (y < 0): o tubo fica deitado na canaleta aberta, com o dorso um pouco acima do piso.
  function deslocar(p, o, extraLaje = 0) {
    const naLaje = p.y >= pe - 0.5;
    const n = p.normal || { x: 0, y: 0, z: 0 };
    const deitado = n.y !== 0;
    const dx = deitado ? 0 : n.x * o;
    const dz = deitado ? 0 : n.z * o;
    const y = p.y < 0 ? -0.25 * (o / 0.6) : p.y - (naLaje ? o + extraLaje : 0);
    return new THREE.Vector3((p.x + dx) * CM, y * CM, (p.z + dz) * CM);
  }

  // Camada so visual: as pontas ficam na caixa/QD; numa caixa de laje o tubo desce para a camada
  // num trecho curto (rampa) junto da caixa. Os comprimentos continuam saindo de e.caminho.
  const RAMPA_CM = 12;
  function comCamada(caminho, camadaCm) {
    const r = caminho.map((p, i) => ({ p, extra: i === 0 || i === caminho.length - 1 ? 0 : camadaCm }));
    if (!camadaCm || r.length < 2) return r;
    const ehLaje = (p) => p.y >= pe - 0.5 && p.normal?.y === -1;
    const rampa = (a, b) => {
      const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const t = Math.min(RAMPA_CM, d / 2) / d;
      return { p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, normal: a.normal }, extra: camadaCm };
    };
    const n = r.length;
    if (ehLaje(caminho[n - 1])) r.splice(n - 1, 0, rampa(caminho[n - 1], caminho[n - 2]));
    if (ehLaje(caminho[0])) r.splice(1, 0, rampa(caminho[0], caminho[1]));
    return r;
  }

  // Camada de cada eletroduto na laje: a menor que nao esteja ocupada por um eletroduto anterior
  // cujo trecho na laje cruze ou encoste no dele (trechos ortogonais, folga = soma dos raios).
  function camadasNaLaje(eletrodutos) {
    const trechos = (e) => {
      const r = [];
      for (let i = 1; i < (e.caminho || []).length; i++) {
        const a = e.caminho[i - 1];
        const b = e.caminho[i];
        if (a.y >= pe - 0.5 && b.y >= pe - 0.5) r.push({ x1: Math.min(a.x, b.x), x2: Math.max(a.x, b.x), z1: Math.min(a.z, b.z), z2: Math.max(a.z, b.z) });
      }
      return r;
    };
    const feitos = [];
    const camadas = new Map();
    for (const e of eletrodutos) {
      const t = trechos(e);
      const usadas = new Set();
      for (const f of feitos) {
        const m = (e.diametroMm + f.e.diametroMm) / 20;
        if (t.some((a) => f.t.some((b) => a.x1 - m <= b.x2 && b.x1 - m <= a.x2 && a.z1 - m <= b.z2 && b.z1 - m <= a.z2))) usadas.add(camadas.get(f.e.id));
      }
      let k = 0;
      while (usadas.has(k)) k++;
      camadas.set(e.id, k);
      feitos.push({ e, t });
    }
    return camadas;
  }

  // Trechos seguidos na mesma superficie viram um tubo; curvas suaves nas mudancas de direcao.
  // aparar: cm cortados no inicio/fim (o tubo entra na borda da caixa, nao vai ate o centro).
  // camadaCm: deslocamento extra abaixo da laje (so desenho).
  function tubos(caminhoDados, diametroMm, materialParede, materialLaje, alvo, aparar = [0, 0], camadaCm = 0) {
    const r = diametroMm / 20; // cm
    const o = r * 0.6;
    const vis = comCamada(caminhoDados, camadaCm);
    const caminho = vis.map((k) => k.p);
    const pts = vis.map((k) => deslocar(k.p, o, k.extra));
    const cortar = (i, j, cm) => {
      const d = pts[j].clone().sub(pts[i]);
      if (cm > 0 && d.length() > 0) pts[i].add(d.setLength(Math.min(cm * CM, d.length() / 2)));
    };
    if (pts.length > 1) {
      cortar(0, 1, aparar[0]);
      cortar(pts.length - 1, pts.length - 2, aparar[1]);
    }
    // Laje e piso: corrugado laranja (reforcado); parede: amarelo.
    const corridas = [];
    for (let i = 1; i < caminho.length; i++) {
      const laje = (caminho[i - 1].y >= pe - 0.5 && caminho[i].y >= pe - 0.5) || (caminho[i - 1].y < 0 && caminho[i].y < 0);
      const ult = corridas[corridas.length - 1];
      if (ult && ult.laje === laje) ult.pts.push(pts[i]);
      else corridas.push({ laje, pts: [pts[i - 1].clone(), pts[i]] });
    }
    const lista = [];
    corridas.forEach((c, k) => {
      const p = c.pts.map((v) => v.clone());
      // Emenda (luva) na troca parede/laje: os tubos se sobrepoem um raio.
      const ext = r * CM;
      if (k > 0) p[0].add(p[0].clone().sub(p[1]).setLength(ext));
      if (k < corridas.length - 1) p[p.length - 1].add(p[p.length - 1].clone().sub(p[p.length - 2]).setLength(ext));
      const curva = new THREE.CurvePath();
      let atual = p[0];
      for (let i = 1; i < p.length; i++) {
        const b = p[i];
        if (i < p.length - 1) {
          const dIn = b.clone().sub(p[i - 1]);
          const dOut = p[i + 1].clone().sub(b);
          const R = Math.min(0.06, dIn.length() / 2, dOut.length() / 2);
          const ini = b.clone().sub(dIn.setLength(R));
          const fim = b.clone().add(dOut.setLength(R));
          if (ini.distanceTo(atual) > 1e-5) curva.add(new THREE.LineCurve3(atual, ini));
          curva.add(new THREE.QuadraticBezierCurve3(ini, b.clone(), fim));
          atual = fim;
        } else if (b.distanceTo(atual) > 1e-5) curva.add(new THREE.LineCurve3(atual, b));
      }
      if (!curva.curves.length) return;
      const comp = curva.getLength();
      const g = new THREE.TubeGeometry(curva, Math.max(6, Math.ceil(comp / 0.025)), r * CM, 12, false);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (comp / 0.009)); // um gomo a cada ~9 mm
      descartaveis.push(g);
      lista.push(malha(g, c.laje ? materialLaje : materialParede, alvo));
    });
    return lista;
  }

  // Rasgo na parede sob cada trecho reto do eletroduto (so trechos de parede, no plano da parede).
  function rasgos(caminho, diametroMm, aparar) {
    const larg = (diametroMm / 10 + 2.2) * CM;
    for (let i = 1; i < caminho.length; i++) {
      let a = caminho[i - 1], b = caminho[i];
      const n = b.normal;
      if (!n || n.y !== 0 || a.y >= pe - 0.5 && b.y >= pe - 0.5 || a.y < 0 && b.y < 0) continue;
      if (a.normal && (a.normal.x !== n.x || a.normal.z !== n.z)) continue;
      const va = v3(a), vb = v3(b);
      const d = vb.clone().sub(va);
      if (i === 1 && aparar[0]) va.add(d.clone().setLength(Math.min(aparar[0] * CM, d.length() / 2)));
      if (i === caminho.length - 1 && aparar[1]) vb.sub(d.clone().setLength(Math.min(aparar[1] * CM, d.length() / 2)));
      // Ate a laje: o rasgo vai ate o teto.
      const len = va.distanceTo(vb);
      if (len < 0.02) continue;
      const geo = new THREE.PlaneGeometry(larg, len + larg * 0.6);
      const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * ((len + larg) / 0.4));
      descartaveis.push(geo);
      const m = new THREE.Mesh(geo, mat.rasgo);
      m.position.copy(va).add(vb).multiplyScalar(0.5).add(new THREE.Vector3(n.x, 0, n.z).multiplyScalar(0.0004));
      orientar(m, n);
      // PlaneGeometry: altura em y local; gira no plano da parede para seguir o trecho.
      const lado = new THREE.Vector3(n.z, 0, -n.x);
      const ang = Math.atan2(d.dot(lado), d.y);
      m.rotateZ(-ang);
      grupo.add(m);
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
    const camadas = camadasNaLaje(inst.eletrodutos);
    inst.eletrodutos.forEach((e) => {
      // O tubo para logo acima da caixa (espelho tem 5,8 cm de meia altura); o rasgo vai ate a boca da caixa.
      const aparar = [e.de === QUADRO_ID ? 0 : 5.9, e.ate === QUADRO_ID ? 0 : 5.9];
      const camada = camadas.get(e.id) * PASSO_CAMADA_CM;
      const quente = aquecidos.has(e.id);
      rasgos(e.caminho, e.diametroMm, aparar.map((a) => (a ? 4.6 : 0)));
      canaletas(e.caminho, e.diametroMm);
      for (const t of tubos(e.caminho, e.diametroMm, quente ? mat.tuboQuente : mat.tuboParede, quente ? mat.tuboQuente : mat.tuboLaje, { tipo: 'eletroduto', id: e.id }, aparar, camada)) grupo.add(t);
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
      for (const t of tubos(tracado.caminho, tracado.diametroMm, mat.tuboPrevia, mat.tuboPrevia, null, [tracado.de === QUADRO_ID ? 0 : 5, 0])) grupo.add(t);
    }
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
    return { ...h.object.userData.alvo, pos: { x: h.point.x / CM, y: h.point.y / CM, z: h.point.z / CM }, normal, distanciaM: h.distance, acionar };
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
