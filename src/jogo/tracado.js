// Etapa 4: eletrodutos como grafo. Nos = quadro (QD) e caixas; cada eletroduto liga dois nos.
// Funcoes puras (sem three.js, sem DOM), em cm. O eletroduto fica em estado.instalacao.eletrodutos
// no formato do motor ({ id, diametroMm, circuitos }) mais o tracado: { de, ate, caminho: [{x,y,z,normal}] }.
import { superficieEm, encaixar, proximoId, idCaixa, PROFUNDIDADE_PISO_CM } from './obra.js';
import { rotasPelaParede, alinharNaParede } from './rotaParede.js';
import regras from '../../regras/regras.json';

/** Regras da rota (regras.json -> obraCivil.tracado; VALIDACAO.md itens 96-103). */
export const TRACADO = Object.freeze({ ...regras.obraCivil.tracado });

export const QUADRO_ID = 'QD';
/** Modo Livre: entrada do cabo do padrao (face interna da parede externa; fase.geometria.padrao). */
export const PADRAO_ID = 'PD';

export const DIAMETROS = Object.freeze([
  { tecla: '1', diametroMm: 20 },
  { tecla: '2', diametroMm: 25 },
  { tecla: '3', diametroMm: 32 },
]);

const ehLaje = (p) => p.normal?.y === -1;
const ehPiso = (p) => p.normal?.y === 1;
const mesmoPonto = (a, b) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.z - b.z) < 0.5;
const comp = (p) => ({ x: p.x, y: p.y, z: p.z, normal: { ...p.normal } });
const LAJE = { x: 0, y: -1, z: 0 };
const PISO = { x: 0, y: 1, z: 0 };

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

// Pe da parede: onde o eletroduto entra no contrapiso, rente a face.
const pe_ = (p) => ({ x: p.x, y: -PROFUNDIDADE_PISO_CM, z: p.z, normal: { ...p.normal } });
/** Ate onde a parede do ponto sobe (balcao: a altura dele; o resto: pe-direito). */
function topoDe(p, fase) {
  if (ehLaje(p) || ehPiso(p)) return fase.peDireitoCm;
  return superficieEm(fase, p)?.topoCm ?? fase.peDireitoCm;
}
const ehParede = (p) => !ehLaje(p) && !ehPiso(p);
/** O ponto e o no do quadro (em cima da caixa)? Dele o eletroduto so sai na vertical. */
const ehQuadro = (p, fase) => {
  const q = noDoQuadro(fase);
  return !!q && mesmoPonto(p, q);
};
const pelaParede = (a, b, fase) => (ehParede(a) && ehParede(b) ? rotasPelaParede(a, b, fase, { quadroA: ehQuadro(a, fase), quadroB: ehQuadro(b, fase) }) : []);

// A laje e o contrapiso cobrem a casa toda (comodos e paredes): o trecho reto tem de ficar dentro dela.
function dentroDaCasa(fase, x, z) {
  const m = (fase.geometria.espessuraParedeCm ?? 15) + 1;
  return fase.geometria.areas.some((a) => x >= a.x - m && x <= a.x + a.larguraCm + m && z >= a.z - m && z <= a.z + a.profundidadeCm + m);
}
function trechoDentro(fase, a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / TRACADO.amostraDiagonalCm));
  for (let i = 0; i <= n; i++) if (!dentroDaCasa(fase, a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
  return true;
}

// No plano da laje (ou do contrapiso), de `a` ate `b` na altura y: opcoes de rota (pontos depois de `a`).
// Reto (diagonal, como se faz na laje) quando cabe dentro da casa; senao um "L" (x primeiro ou z primeiro).
function noPlano(fase, a, b, y, normal) {
  const p = (x, z) => ({ x, y, z, normal: { ...normal } });
  const fim = p(b.x, b.z);
  const ops = [];
  if (TRACADO.diagonalNaLaje && trechoDentro(fase, a, b)) ops.push([fim]);
  for (const c of [p(b.x, a.z), p(a.x, b.z)]) if (trechoDentro(fase, a, c) && trechoDentro(fase, c, b)) ops.push([c, fim]);
  if (!ops.length) ops.push([p(b.x, a.z), fim]); // nenhuma cabe (planta estranha): o L de sempre
  return ops;
}
const trocarUltimo = (pts, q) => [...pts.slice(0, -1), q];

/**
 * Rotas possiveis de `de` ate `ate` (boa pratica de obra), ou null se nao ha rota. Cada rota: pontos depois de `de`.
 * Na mesma parede (ou de costas nela) vai direto por ela quando nada atrapalha (rotaParede.js): reto ou em "L", nunca
 * na diagonal. Senao, sai vertical: sobe ate a laje (ou desce ate o contrapiso, quando a parede e um balcao ou o
 * destino esta no piso), anda reto na laje/contrapiso ate em cima (embaixo) do destino e desce (sobe) vertical.
 */
function rotasPossiveis(de, ate, fase) {
  const pe = fase.peDireitoCm;
  const baixo = (p) => ehParede(p) && topoDe(p, fase) < pe - 0.5;
  if ((ehPiso(de) && ehLaje(ate)) || (ehLaje(de) && ehPiso(ate)) || (baixo(de) && ehLaje(ate)) || (ehLaje(de) && baixo(ate))) return null;
  // Quina parede/laje: guarda a normal da parede (o rasgo vai ate a laje).
  const topo = (p) => ({ x: p.x, y: pe, z: p.z, normal: { ...p.normal } });
  const laje = (a, b) => noPlano(fase, a, b, pe, LAJE);
  const piso = (a, b) => noPlano(fase, a, b, -PROFUNDIDADE_PISO_CM, PISO);
  const fim = comp(ate);
  if (ehLaje(de) && ehLaje(ate)) return laje(de, ate).map((m) => trocarUltimo(m, fim));
  if (ehPiso(de) && ehPiso(ate)) return piso(de, ate).map((m) => trocarUltimo(m, fim));
  if (ehParede(de) && ehLaje(ate)) {
    const q = topo(de);
    return laje(q, ate).map((m) => [q, ...trocarUltimo(m, fim)]);
  }
  if (ehLaje(de) && ehParede(ate)) {
    const q = topo(ate);
    return laje(de, q).map((m) => [...trocarUltimo(m, q), fim]);
  }
  if (ehParede(de) && ehPiso(ate)) {
    const p0 = pe_(de);
    return piso(p0, ate).map((m) => [p0, ...trocarUltimo(m, fim)]);
  }
  if (ehPiso(de) && ehParede(ate)) {
    const p1 = pe_(ate);
    return piso(de, p1).map((m) => [...trocarUltimo(m, p1), fim]);
  }
  // parede -> parede
  const ops = pelaParede(de, ate, fase).map((r) => trocarUltimo(r, fim));
  if (baixo(de) || baixo(ate)) {
    // balcao: nao chega na laje, vai pelo contrapiso
    const p0 = pe_(de), p1 = pe_(ate);
    ops.push(...piso(p0, p1).map((m) => [p0, ...trocarUltimo(m, p1), fim]));
  } else {
    const q1 = topo(de), q2 = topo(ate);
    ops.push(...laje(q1, q2).map((m) => [q1, ...trocarUltimo(m, q2), fim]));
  }
  return ops;
}

/**
 * Curvas do caminho: { curvas (mudancas de direcao), graus (soma), equivalentes (em curvas de 90), excede }.
 * NBR 5410: entre duas caixas, no maximo 3 curvas de 90 graus ou equivalente (TRACADO.grausMaxEntreCaixas).
 */
export function curvasDe(caminho) {
  let graus = 0;
  let curvas = 0;
  let ant = null;
  for (let i = 1; i < caminho.length; i++) {
    const a = caminho[i - 1];
    const b = caminho[i];
    const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (l < 0.5) continue;
    const u = [(b.x - a.x) / l, (b.y - a.y) / l, (b.z - a.z) / l];
    if (ant) {
      const ang = (Math.acos(Math.max(-1, Math.min(1, ant[0] * u[0] + ant[1] * u[1] + ant[2] * u[2]))) * 180) / Math.PI;
      if (ang > 1) {
        graus += ang;
        curvas++;
      }
    }
    ant = u;
  }
  graus = Math.round(graus);
  return { curvas, graus, equivalentes: Math.round((graus / 90) * 10) / 10, excede: graus > TRACADO.grausMaxEntreCaixas + 0.5 };
}

/**
 * Rota de `de` ate `ate` (ambos { x, y, z, normal }): os pontos depois de `de`, terminando em `ate`, ou null se nao
 * ha rota (balcao ou piso ate a laje, sem parede inteira no meio). Entre as rotas possiveis (rotasPossiveis) fica
 * a que respeita o maximo de curvas, depois a mais curta e, empatando, a de menos curvas.
 * `inicio`: caminho ja tracado antes de `de` (as curvas contam desde a caixa de saida).
 */
export function rotaObra(de, ate, fase, inicio = []) {
  const ops = rotasPossiveis(de, ate, fase);
  if (!ops) return null;
  const antes = inicio.length && mesmoPonto(inicio[inicio.length - 1], de) ? inicio.slice(0, -1) : inicio;
  let melhor = null;
  for (const pts of ops) {
    const r = limpar(de, pts);
    const cam = [...antes, de, ...r];
    const c = curvasDe(cam);
    const k = [c.excede ? 1 : 0, Math.round(comprimentoCm([de, ...r])), c.graus];
    if (!melhor || k[0] < melhor.k[0] || (k[0] === melhor.k[0] && (k[1] < melhor.k[1] || (k[1] === melhor.k[1] && k[2] < melhor.k[2])))) melhor = { r, k };
  }
  return melhor.r;
}
/** Nome antigo (rodadas 4 a 10). O 4o parametro (ordem) nao existe mais: a rota segue a boa pratica. */
export const rotaOrtogonal = (de, ate, fase) => rotaObra(de, ate, fase);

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

/**
 * Ponto clicado (ja na superficie) -> ponto de passagem. Piso e laje valem como estao. Na parede, vale ali mesmo se da
 * para chegar por ela desde o ultimo ponto (no prumo ou no nivel dele, se quase); senao o clique escolhe por onde o
 * eletroduto passa: no alto daquela parede, na laje (ou no pe dela, no contrapiso, quando o caminho e pelo piso).
 */
function passagemDe(fase, ultimo, alvo, pilar = false) {
  if (!ehParede(alvo)) return alvo;
  if (!pilar && ehParede(ultimo)) { // no pilar nao se rasga: laje ou piso
    const reto = alinharNaParede(ultimo, alvo);
    if (pelaParede(ultimo, reto, fase).length) return reto;
  }
  const pe = fase.peDireitoCm;
  const peloPiso = topoDe(alvo, fase) < pe - 0.5 || ehPiso(ultimo) || (ehParede(ultimo) && topoDe(ultimo, fase) < pe - 0.5);
  return peloPiso ? { x: alvo.x, y: -PROFUNDIDADE_PISO_CM, z: alvo.z, normal: { ...PISO } } : { x: alvo.x, y: pe, z: alvo.z, normal: { ...LAJE } };
}
function alvoDoClique(fase, ultimo, pos) {
  const sup = superficieEm(fase, pos);
  return sup ? passagemDe(fase, ultimo, { ...encaixar(fase, pos, sup), normal: sup.normal }, !!sup.pilar) : null;
}

/** Ponto de passagem na parede, na laje ou no piso. Fora de superficie (ou sem rota): devolve o mesmo tracado. */
export function adicionarPassagem(tracado, fase, pos) {
  const ultimo = tracado.caminho[tracado.caminho.length - 1];
  const alvo = alvoDoClique(fase, ultimo, pos);
  if (!alvo || mesmoPonto(ultimo, alvo)) return tracado;
  const rota = rotaObra(ultimo, alvo, fase, tracado.caminho);
  return rota ? { ...tracado, caminho: [...tracado.caminho, ...rota] } : tracado;
}

/** Como ficaria o proximo trecho se o jogador clicasse em `pos` (ou terminasse no no `noId`): [ultimo, ...rota]. */
export function previaTracado(tracado, estado, fase, { pos, noId } = {}) {
  const ultimo = tracado.caminho[tracado.caminho.length - 1];
  const alvo = noId ? posicaoNo(estado, fase, noId) : pos ? alvoDoClique(fase, ultimo, pos) : null;
  if (!alvo) return [ultimo];
  return [ultimo, ...(rotaObra(ultimo, alvo, fase, tracado.caminho) ?? [])];
}

/**
 * Resumo do tracado com a previa (o eletroduto inteiro, desde a caixa de saida): { comprimentoM, curvas, graus,
 * equivalentes, excede }. `previa`: o que previaTracado devolveu (ou nada).
 */
export function resumoTracado(tracado, previa = null) {
  const cam = previa && previa.length > 1 ? [...tracado.caminho, ...previa.slice(1)] : tracado.caminho;
  return { comprimentoM: arred2(comprimentoCm(cam) / 100), ...curvasDe(cam) };
}
/** Texto curto do resumo: '3,4 m · 2 curvas' (+ aviso acima do maximo). */
export function textoResumo(r) {
  const m = r.comprimentoM.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const eq = r.equivalentes !== r.curvas ? ` (${String(r.equivalentes).replace('.', ',')}×90°)` : '';
  const curvas = `${r.curvas} curva${r.curvas === 1 ? '' : 's'}${eq}`;
  return r.excede ? `${m} m · ${curvas} · passou de ${TRACADO.curvasMaxEntreCaixas}: ponha uma caixa de passagem` : `${m} m · ${curvas}`;
}
/** Curvas de um eletroduto gravado (veja curvasDe). */
export const curvasDoEletroduto = (eletroduto) => curvasDe(eletroduto.caminho || []);
/** Eletrodutos com curvas demais entre caixas (NBR 5410: mais de 3 de 90 graus pede caixa de passagem). */
export const eletrodutosComCurvasDemais = (estado) => (estado.instalacao.eletrodutos || []).filter((e) => curvasDoEletroduto(e).excede);

/** Eletroduto que sai por baixo do quadro: a ponta fica na borda de baixo (o no do quadro e a de cima). Muda o caminho. */
function sairPorBaixo(caminho, fase) {
  const H = fase.geometria.quadro?.alturaCm ?? 0;
  for (const fimDoCaminho of [false, true]) {
    const i = fimDoCaminho ? caminho.length - 1 : 0;
    const q = caminho[i], v = caminho[fimDoCaminho ? i - 1 : 1];
    if (!ehQuadro(q, fase) || Math.hypot(v.x - q.x, v.z - q.z) > TRACADO.toleranciaMesmaAlturaCm || v.y > q.y - H + 0.5) continue;
    if (caminho.length > 2 && Math.abs(v.y - (q.y - H)) < 0.5) caminho.splice(i, 1);
    else caminho[i] = { ...q, y: q.y - H };
  }
}
/** Ponta de eletroduto gravado encostada no quadro (em cima ou embaixo)? */
export function pontaNoQuadro(p, fase) {
  const q = noDoQuadro(fase);
  return !!q && !!p && (mesmoPonto(p, q) || mesmoPonto(p, { ...q, y: q.y - fase.geometria.quadro.alturaCm }));
}

/** Termina no no `noId` e grava o eletroduto. No invalido ou igual ao inicio: estado igual. */
export function concluirTracado(estado, fase, tracado, noId) {
  if (!tracado || noId === tracado.de) return estado;
  const fim = posicaoNo(estado, fase, noId);
  if (!fim) return estado;
  const ultimo = tracado.caminho[tracado.caminho.length - 1];
  const rota = rotaObra(ultimo, fim, fase, tracado.caminho);
  if (!rota) return estado;
  const caminho = [...tracado.caminho, ...rota];
  if (!mesmoPonto(caminho[caminho.length - 1], fim)) caminho.push(fim);
  sairPorBaixo(caminho, fase);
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
