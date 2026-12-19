// Etapa 4: eletrodutos como grafo. Nos = quadro (QD) e caixas; cada eletroduto liga dois nos.
// Funcoes puras (sem three.js, sem DOM), em cm. O eletroduto fica em estado.instalacao.eletrodutos
// no formato do motor ({ id, diametroMm, circuitos }) mais o tracado: { de, ate, caminho: [{x,y,z,normal}] }.
import { superficieEm, encaixar, proximoId, idCaixa } from './obra.js';

export const QUADRO_ID = 'QD';
/** Modo Livre: entrada do cabo do padrao (face interna da parede externa; fase.geometria.padrao). */
export const PADRAO_ID = 'PD';

export const DIAMETROS = Object.freeze([
  { tecla: '1', diametroMm: 20 },
  { tecla: '2', diametroMm: 25 },
  { tecla: '3', diametroMm: 32 },
]);

const ehLaje = (p) => p.normal?.y === -1;
const mesmoPonto = (a, b) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.z - b.z) < 0.5;
const eixoNormal = (n) => (n.x !== 0 ? 'x' : 'z');
const comp = (p) => ({ x: p.x, y: p.y, z: p.z, normal: { ...p.normal } });
const LAJE = { x: 0, y: -1, z: 0 };

/** Ponto de saida do quadro: em cima da caixa do QD, na face da parede. */
export function noDoQuadro(fase) {
  const q = fase.geometria.quadro;
  if (!q) return null; // Livre: o quadro so existe depois que o jogador instala
  const normal = q.voltadoPara === '-z' ? { x: 0, y: 0, z: -1 } : q.voltadoPara === '+z' ? { x: 0, y: 0, z: 1 }
    : q.voltadoPara === '-x' ? { x: -1, y: 0, z: 0 } : { x: 1, y: 0, z: 0 };
  return { x: q.x, y: q.yCentroCm + q.alturaCm / 2, z: q.z, normal };
}

/** Posicao do no (quadro ou caixa) com a normal da superficie, ou null. */
export function posicaoNo(estado, fase, noId) {
  if (noId === QUADRO_ID) return noDoQuadro(fase);
  if (noId === PADRAO_ID) {
    const pd = fase.geometria.padrao;
    return pd ? { x: pd.x, y: pd.y, z: pd.z, normal: { ...pd.normal } } : null;
  }
  const caixa = (estado.instalacao.caixas || []).find((c) => c.id === noId);
  const ponto = caixa && estado.instalacao.pontos.find((p) => p.id === caixa.pontoId);
  if (!ponto) return null;
  const normal = ponto.normal || superficieEm(fase, ponto.posicao)?.normal;
  return normal ? { ...ponto.posicao, normal: { ...normal } } : null;
}

export function nosDoGrafo(estado, fase) {
  return [QUADRO_ID, ...(fase.geometria.padrao ? [PADRAO_ID] : []), ...(estado.instalacao.caixas || []).map((c) => c.id)]
    .map((id) => ({ id, ...posicaoNo(estado, fase, id) }))
    .filter((n) => n.normal);
}

// Tira pontos repetidos e pontos no meio de um trecho reto.
function limpar(inicio, pontos) {
  const r = [];
  let ant = inicio;
  for (const p of pontos) {
    if (!mesmoPonto(p, ant)) {
      r.push(p);
      ant = p;
    }
  }
  for (let i = r.length - 2; i >= 0; i--) {
    const a = i === 0 ? inicio : r[i - 1];
    const b = r[i];
    const c = r[i + 1];
    const v1 = [b.x - a.x, b.y - a.y, b.z - a.z];
    const v2 = [c.x - b.x, c.y - b.y, c.z - b.z];
    const cruz = Math.hypot(v1[1] * v2[2] - v1[2] * v2[1], v1[2] * v2[0] - v1[0] * v2[2], v1[0] * v2[1] - v1[1] * v2[0]);
    const mesmoSentido = v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2] > 0;
    if (cruz < 1e-6 && mesmoSentido) r.splice(i, 1);
  }
  return r;
}

// Na laje, de `a` ate `b` andando nos eixos; `primeiro` = eixo do primeiro trecho.
function naLaje(a, b, pe, primeiro) {
  const c = primeiro === 'x' ? { x: b.x, y: pe, z: a.z, normal: LAJE } : { x: a.x, y: pe, z: b.z, normal: LAJE };
  return [c, comp(b)];
}

/**
 * Caminho ortogonal de `de` ate `ate` (ambos { x, y, z, normal }). Devolve os pontos depois de `de`,
 * terminando em `ate`. Na parede: trechos so horizontais ou verticais (ordem 'vertical' ou 'horizontal'
 * primeiro). Na laje: trechos nos eixos x e z. Parede -> laje sobe pela quina; parede -> outra parede
 * passa pela laje.
 */
export function rotaOrtogonal(de, ate, fase, ordem = 'horizontal') {
  const pe = fase.peDireitoCm;
  let pts;
  if (ehLaje(de) && ehLaje(ate)) {
    pts = naLaje(de, ate, pe, 'x');
  } else if (!ehLaje(de) && ehLaje(ate)) {
    const quina = { x: de.x, y: pe, z: de.z, normal: { ...de.normal } };
    pts = [quina, ...naLaje(quina, ate, pe, eixoNormal(de.normal))]; // sai perpendicular a parede
  } else if (ehLaje(de) && !ehLaje(ate)) {
    const quina = { x: ate.x, y: pe, z: ate.z, normal: { ...ate.normal } };
    const paralelo = eixoNormal(ate.normal) === 'x' ? 'z' : 'x'; // chega perpendicular a parede
    pts = [...naLaje(de, quina, pe, paralelo), comp(ate)];
  } else {
    const eixo = eixoNormal(de.normal);
    const mesmaParede = de.normal.x === ate.normal.x && de.normal.z === ate.normal.z && Math.abs(de[eixo] - ate[eixo]) < 0.5;
    if (mesmaParede) {
      const canto = ordem === 'vertical' ? { ...comp(de), y: ate.y } : { ...comp(ate), y: de.y };
      pts = [canto, comp(ate)];
    } else {
      const q1 = { x: de.x, y: pe, z: de.z, normal: { ...de.normal } };
      const q2 = { x: ate.x, y: pe, z: ate.z, normal: { ...ate.normal } };
      pts = [q1, ...naLaje(q1, q2, pe, eixo), comp(ate)];
    }
  }
  return limpar(de, pts);
}

export function comprimentoCm(caminho) {
  let s = 0;
  for (let i = 1; i < caminho.length; i++) {
    const a = caminho[i - 1];
    const b = caminho[i];
    s += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  return s;
}

const arred2 = (v) => Math.round(v * 100) / 100;
export const comprimentoM = (eletroduto) => arred2(comprimentoCm(eletroduto.caminho || []) / 100);

// ---------- tracado em andamento (fica na interface ate terminar) ----------

/** Comeca no quadro ou numa caixa. Devolve null se o no nao existe. */
export function iniciarTracado(estado, fase, noId, diametroMm) {
  const p = posicaoNo(estado, fase, noId);
  return p ? { de: noId, diametroMm, caminho: [p] } : null;
}

const ordemDo = (tracado) => (tracado.caminho.length === 1 ? 'vertical' : 'horizontal');

/** Ponto de passagem na parede ou na laje. Fora de superficie: devolve o mesmo tracado. */
export function adicionarPassagem(tracado, fase, pos) {
  const sup = superficieEm(fase, pos);
  if (!sup) return tracado;
  const alvo = { ...encaixar(fase, pos, sup), normal: sup.normal };
  const ultimo = tracado.caminho[tracado.caminho.length - 1];
  if (mesmoPonto(ultimo, alvo)) return tracado;
  return { ...tracado, caminho: [...tracado.caminho, ...rotaOrtogonal(ultimo, alvo, fase, ordemDo(tracado))] };
}

/** Como ficaria o tracado se o jogador clicasse em `pos` (ou terminasse no no `noId`). */
export function previaTracado(tracado, estado, fase, { pos, noId } = {}) {
  const ultimo = tracado.caminho[tracado.caminho.length - 1];
  let alvo = null;
  if (noId) alvo = posicaoNo(estado, fase, noId);
  else if (pos) {
    const sup = superficieEm(fase, pos);
    if (sup) alvo = { ...encaixar(fase, pos, sup), normal: sup.normal };
  }
  if (!alvo) return [ultimo];
  return [ultimo, ...rotaOrtogonal(ultimo, alvo, fase, ordemDo(tracado))];
}

/** Termina no no `noId` e grava o eletroduto. No invalido ou igual ao inicio: estado igual. */
export function concluirTracado(estado, fase, tracado, noId) {
  if (!tracado || noId === tracado.de) return estado;
  const fim = posicaoNo(estado, fase, noId);
  if (!fim) return estado;
  const ultimo = tracado.caminho[tracado.caminho.length - 1];
  const caminho = [...tracado.caminho, ...rotaOrtogonal(ultimo, fim, fase, ordemDo(tracado))];
  if (!mesmoPonto(caminho[caminho.length - 1], fim)) caminho.push(fim);
  const eletroduto = {
    id: proximoId(estado.instalacao.eletrodutos, 'E'),
    diametroMm: tracado.diametroMm,
    circuitos: [], // etapa 6 (passar fios)
    de: tracado.de,
    ate: noId,
    caminho,
  };
  return { ...estado, instalacao: { ...estado.instalacao, eletrodutos: [...estado.instalacao.eletrodutos, eletroduto] } };
}

/** Atalho (modo dev e testes): de um no a outro passando pelos pontos dados. */
export function tracarEletroduto(estado, fase, de, passagens, ate, diametroMm = 20) {
  let t = iniciarTracado(estado, fase, de, diametroMm);
  if (!t) return estado;
  for (const p of passagens) t = adicionarPassagem(t, fase, p);
  return concluirTracado(estado, fase, t, ate);
}

export function removerEletroduto(estado, id) {
  if (!estado.instalacao.eletrodutos.some((e) => e.id === id)) return estado;
  return { ...estado, instalacao: { ...estado.instalacao, eletrodutos: estado.instalacao.eletrodutos.filter((e) => e.id !== id) } };
}

// ---------- grafo e caminho mais curto ate o quadro ----------

/** Lista de adjacencia: no -> [{ vizinho, eletrodutoId, comprimentoCm }]. */
export function grafoEletrodutos(estado, fase) {
  const nos = new Set(nosDoGrafo(estado, fase).map((n) => n.id));
  const adj = new Map([...nos].map((id) => [id, []]));
  for (const e of estado.instalacao.eletrodutos) {
    if (!nos.has(e.de) || !nos.has(e.ate) || e.de === e.ate) continue;
    const c = comprimentoCm(e.caminho || []);
    adj.get(e.de).push({ vizinho: e.ate, eletrodutoId: e.id, comprimentoCm: c });
    adj.get(e.ate).push({ vizinho: e.de, eletrodutoId: e.id, comprimentoCm: c });
  }
  return adj;
}

/**
 * Dijkstra a partir do quadro. Map no -> { comprimentoM, eletrodutos: [ids do quadro ate o no] }.
 * Nos sem ligacao ao quadro ficam de fora. `comprimentoM` vai alimentar o comprimento dos circuitos.
 */
export function distanciasAoQuadro(estado, fase) {
  const adj = grafoEletrodutos(estado, fase);
  const dist = new Map([[QUADRO_ID, 0]]);
  const via = new Map();
  const abertos = new Set([QUADRO_ID]);
  const fechados = new Set();
  while (abertos.size) {
    let u = null;
    for (const n of abertos) if (u === null || dist.get(n) < dist.get(u)) u = n;
    abertos.delete(u);
    fechados.add(u);
    for (const { vizinho, eletrodutoId, comprimentoCm: c } of adj.get(u) || []) {
      if (fechados.has(vizinho)) continue;
      const d = dist.get(u) + c;
      if (!dist.has(vizinho) || d < dist.get(vizinho)) {
        dist.set(vizinho, d);
        via.set(vizinho, { de: u, eletrodutoId });
        abertos.add(vizinho);
      }
    }
  }
  const r = new Map();
  for (const [no, d] of dist) {
    const ids = [];
    for (let n = no; via.has(n); n = via.get(n).de) ids.unshift(via.get(n).eletrodutoId);
    r.set(no, { comprimentoM: arred2(d / 100), eletrodutos: ids });
  }
  return r;
}

/** Comprimento (m) do quadro ate a caixa do ponto, pelo caminho mais curto; null se nao chega. */
export function comprimentoAtePonto(estado, fase, pontoId) {
  return distanciasAoQuadro(estado, fase).get(idCaixa(pontoId))?.comprimentoM ?? null;
}

export function caixasDesconectadas(estado, fase) {
  const ligadas = distanciasAoQuadro(estado, fase);
  return (estado.instalacao.caixas || []).filter((c) => !ligadas.has(c.id));
}

/** No (quadro ou caixa) mais perto da posicao, dentro do raio. */
export function noProximo(estado, fase, pos, raioCm = 15) {
  let melhor = null;
  let dMin = raioCm;
  for (const n of nosDoGrafo(estado, fase)) {
    const d = Math.hypot(n.x - pos.x, n.y - pos.y, n.z - pos.z);
    if (d <= dMin) {
      dMin = d;
      melhor = n.id;
    }
  }
  return melhor;
}
