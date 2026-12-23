// Projeto de planta (puro): modelo, comandos de edicao (cada um devolve um projeto novo), encaixe,
// selecao por proximidade e historico (desfazer/refazer). Unidades em cm.
//
// Projeto = {
//   versao: 2, id, nome, peDireitoCm, mobiliar,
//   paredes:   [{ id, x1, z1, x2, z2, espessuraCm: 15 | 12, virtual?, balcao?, semTampo?, alturaCm? }]   // eixo; so horizontal ou vertical
//              // virtual: Divisao (sem parede, espessura 0). balcao: parede baixa de 15 cm com alturaCm: com tampo e o
//              // Balcao (90 a 120); com semTampo e a Meia-parede (60 a 180)
//   blocos:    [{ id, tipo: 'pilar' | 'ilha', x, z, larguraCm, profundidadeCm, alturaCm? }]   // x, z: centro
//   aberturas: [{ id, tipo: 'porta' | 'vao' | 'janela' | 'quadro', modelo, paredeId, centro, dobradica?, lado? }]
//              // centro: coordenada ABSOLUTA ao longo da parede (x se horizontal, z se vertical)
//              // lado: +1/-1 = para que lado da parede a folha abre (porta) ou a face do quadro
//   comodos:   [{ id, x, z, tipo, box?: { x, z, larguraCm, profundidadeCm } }]   // etiqueta dentro da regiao
// }
import { eixoDe, ordenar, ESPESSURA } from './geometria.js';
import { PASSO_CM, PE_DIREITO, BALCAO, BLOCO_MIN_CM, BLOCO_MAX_CM, alturaBalcao, alturaMeiaParede, alturaIlha, medidasAbertura } from './catalogo.js';

/** v2 (rodada 9): balcao (balcao: true, alturaCm). A v1 abre igual (a linha virtual vira a Divisao). */
export const VERSAO_PROJETO = 2;

/** Campos de cada tipo de parede salva (o resto sai). */
function camposDoTipo(n, campos) {
  if (!n.semTampo || !n.balcao) delete n.semTampo;
  if (n.virtual) {
    delete n.balcao;
    delete n.semTampo;
    delete n.alturaCm;
    n.espessuraCm = 0;
  } else if (n.balcao) {
    n.espessuraCm = BALCAO.espessuraCm;
    n.alturaCm = (n.semTampo ? alturaMeiaParede : alturaBalcao)(campos.alturaCm ?? n.alturaCm);
  } else {
    delete n.virtual;
    delete n.balcao;
    delete n.alturaCm;
    if (!n.espessuraCm) n.espessuraCm = 15;
  }
  return n;
}
export const passo = (v, p = PASSO_CM) => Math.round(v / p) * p;

export function criarProjeto({ id = `casa-${Date.now().toString(36)}`, nome = 'Minha casa', peDireitoCm = PE_DIREITO.padrao } = {}) {
  const agora = new Date().toISOString();
  return { versao: VERSAO_PROJETO, id, nome, peDireitoCm, mobiliar: true, paredes: [], aberturas: [], blocos: [], comodos: [], criadoEm: agora, alteradoEm: agora };
}

function proximoId(lista, prefixo) {
  let n = 0;
  for (const o of lista) {
    const m = new RegExp(`^${prefixo}(\\d+)$`).exec(o.id);
    if (m) n = Math.max(n, Number(m[1]));
  }
  return `${prefixo}${n + 1}`;
}

const tocar = (p, mud) => ({ ...p, ...mud, alteradoEm: new Date().toISOString() });

/** Reta ortogonal: o eixo dominante vence (o outro ponto segue o primeiro). */
export function ortogonal(a, b) {
  return Math.abs(b.x - a.x) >= Math.abs(b.z - a.z) ? { x: b.x, z: a.z } : { x: a.x, z: b.z };
}

/**
 * Adiciona parede de a ate b (ortogonalizada). Trechos que repetem parede colinear existente sao descartados.
 * Devolve { projeto, ids } (ids das paredes criadas; vazio se nada mudou).
 */
export function adicionarParede(projeto, a, b, { espessuraCm = ESPESSURA.externa, virtual = false, balcao = false, semTampo = false, alturaCm } = {}) {
  const fim = ortogonal(a, b);
  const nova = ordenar({ x1: a.x, z1: a.z, x2: fim.x, z2: fim.z });
  const eixo = eixoDe(nova);
  if (!eixo) return { projeto, ids: [] };
  const linha = eixo === 'x' ? nova.z1 : nova.x1;
  const [lo, hi] = eixo === 'x' ? [nova.x1, nova.x2] : [nova.z1, nova.z2];
  // intervalos ja ocupados na mesma linha
  const ocupados = projeto.paredes
    .map(ordenar)
    .filter((p) => eixoDe(p) === eixo && (eixo === 'x' ? p.z1 : p.x1) === linha)
    .map((p) => (eixo === 'x' ? [p.x1, p.x2] : [p.z1, p.z2]))
    .sort((u, v) => u[0] - v[0]);
  let livres = [[lo, hi]];
  for (const [o1, o2] of ocupados) {
    livres = livres.flatMap(([l1, l2]) => {
      if (o2 <= l1 || o1 >= l2) return [[l1, l2]];
      const r = [];
      if (o1 > l1) r.push([l1, o1]);
      if (o2 < l2) r.push([o2, l2]);
      return r;
    });
  }
  livres = livres.filter(([l1, l2]) => l2 - l1 >= 1);
  if (!livres.length) return { projeto, ids: [] };
  const paredes = [...projeto.paredes];
  const ids = [];
  for (const [l1, l2] of livres) {
    const id = proximoId(paredes, 'p');
    const p = eixo === 'x' ? { id, x1: l1, z1: linha, x2: l2, z2: linha } : { id, x1: linha, z1: l1, x2: linha, z2: l2 };
    paredes.push(virtual ? { ...p, espessuraCm: 0, virtual: true } : balcao ? camposDoTipo({ ...p, balcao: true, semTampo }, { alturaCm }) : { ...p, espessuraCm });
    ids.push(id);
  }
  return { projeto: tocar(projeto, { paredes }), ids };
}

export function apagarParede(projeto, id) {
  return tocar(projeto, { paredes: projeto.paredes.filter((p) => p.id !== id), aberturas: projeto.aberturas.filter((a) => a.paredeId !== id) });
}

export function alterarParede(projeto, id, campos) {
  return tocar(projeto, {
    paredes: projeto.paredes.map((p) => {
      if (p.id !== id) return p;
      // Trocar de tipo limpa os campos do tipo antigo (Externa/Interna -> Balcao perde a espessura e vice-versa).
      const base = { ...p };
      if ('virtual' in campos || 'balcao' in campos || 'espessuraCm' in campos) {
        delete base.virtual;
        delete base.balcao;
        delete base.semTampo;
        if (!campos.balcao) delete base.alturaCm;
      }
      const n = { ...base, ...campos };
      if (!n.virtual && !n.balcao && !n.espessuraCm) n.espessuraCm = ESPESSURA.interna;
      return camposDoTipo(n, campos);
    }),
    // Divisao e balcao nao levam porta, janela nem quadro.
    aberturas: campos.virtual || campos.balcao ? projeto.aberturas.filter((a) => a.paredeId !== id) : projeto.aberturas,
  });
}

/** Vertices (pontas das paredes), sem repetir. */
export function vertices(projeto) {
  const m = new Map();
  for (const p of projeto.paredes) for (const [x, z] of [[p.x1, p.z1], [p.x2, p.z2]]) m.set(`${x},${z}`, { x, z });
  return [...m.values()];
}

/** Parede cujo eixo passa pelo ponto (por dentro, sem ser ponta). */
function paredeSob(projeto, x, z, exceto = new Set()) {
  return projeto.paredes.find((p) => {
    if (exceto.has(p.id)) return false;
    const q = ordenar(p);
    const e = eixoDe(q);
    if (e === 'x') return z === q.z1 && x > q.x1 && x < q.x2;
    if (e === 'z') return x === q.x1 && z > q.z1 && z < q.z2;
    return false;
  });
}

/**
 * Move o vertice de `de` para `para` mantendo as paredes ortogonais: parede horizontal presa ao vertice leva
 * junto o z da outra ponta; vertical leva o x (e assim por diante pelas paredes colineares). Se o vertice e
 * um T (esta no meio de outra parede), ele so desliza ao longo dela. Paredes que zeram somem.
 */
export function moverVertice(projeto, de, para) {
  const ligadas = projeto.paredes.filter((p) => (p.x1 === de.x && p.z1 === de.z) || (p.x2 === de.x && p.z2 === de.z));
  if (!ligadas.length) return projeto;
  let dx = passo(para.x) - de.x;
  let dz = passo(para.z) - de.z;
  const t = paredeSob(projeto, de.x, de.z, new Set(ligadas.map((p) => p.id)));
  if (t) {
    if (eixoDe(ordenar(t)) === 'x') dz = 0;
    else dx = 0;
  }
  if (!dx && !dz) return projeto;
  // desloc: chave do vertice -> {dx, dz}
  const desloc = new Map([[`${de.x},${de.z}`, { dx, dz }]]);
  const fila = [{ x: de.x, z: de.z, dx, dz }];
  while (fila.length) {
    const v = fila.shift();
    for (const p of projeto.paredes) {
      const e = eixoDe(ordenar(p));
      const pontas = [[p.x1, p.z1], [p.x2, p.z2]];
      const i = pontas.findIndex(([x, z]) => x === v.x && z === v.z);
      if (i < 0) continue;
      const [ox, oz] = pontas[1 - i];
      // horizontal: a outra ponta segue em z; vertical: em x
      const ddx = e === 'z' ? v.dx : 0;
      const ddz = e === 'x' ? v.dz : 0;
      if (!ddx && !ddz) continue;
      // a outra ponta e os T que nascem no meio desta parede (paredes presas a ela vao junto)
      const q = ordenar(p);
      const alvos = [[ox, oz]];
      for (const r of projeto.paredes) {
        if (r === p) continue;
        for (const [rx, rz] of [[r.x1, r.z1], [r.x2, r.z2]]) {
          const dentro = e === 'x' ? rz === q.z1 && rx > q.x1 && rx < q.x2 : rx === q.x1 && rz > q.z1 && rz < q.z2;
          if (dentro) alvos.push([rx, rz]);
        }
      }
      for (const [ax, az] of alvos) {
        const k = `${ax},${az}`;
        const ja = desloc.get(k) ?? { dx: 0, dz: 0 };
        const novo = { dx: ddx || ja.dx, dz: ddz || ja.dz };
        if (novo.dx === ja.dx && novo.dz === ja.dz) continue;
        desloc.set(k, novo);
        fila.push({ x: ax, z: az, dx: novo.dx, dz: novo.dz });
      }
    }
  }
  const mover = (x, z) => {
    const d = desloc.get(`${x},${z}`);
    return d ? [x + d.dx, z + d.dz] : [x, z];
  };
  const paredes = [];
  const sumiram = new Set();
  for (const p of projeto.paredes) {
    const [x1, z1] = mover(p.x1, p.z1);
    const [x2, z2] = mover(p.x2, p.z2);
    if (x1 === x2 && z1 === z2) sumiram.add(p.id);
    else paredes.push({ ...p, x1, z1, x2, z2 });
  }
  return tocar(projeto, { paredes, aberturas: projeto.aberturas.filter((a) => !sumiram.has(a.paredeId)) });
}

// ---------------- aberturas ----------------

/**
 * Centro valido mais perto do desejado para uma abertura de `larguraCm` na parede (dentro de um trecho
 * livre e sem sobrepor outra abertura valida). null se nao cabe.
 */
export function posicaoNaParede(analise, paredeId, desejado, larguraCm, ignorarId = null) {
  const trechos = analise.solidos.filter((s) => s.tipo === 'parede' && s.paredeId === paredeId);
  const outras = analise.aberturas.filter((a) => a.valida && a.paredeId === paredeId && a.id !== ignorarId);
  let melhor = null;
  for (const t of trechos) {
    let livres = [[t.de + larguraCm / 2, t.ate - larguraCm / 2]];
    for (const o of outras) {
      const b1 = o.inicio - larguraCm / 2, b2 = o.fim + larguraCm / 2;
      livres = livres.flatMap(([l1, l2]) => {
        if (b2 <= l1 || b1 >= l2) return [[l1, l2]];
        const r = [];
        if (b1 >= l1) r.push([l1, b1]);
        if (b2 <= l2) r.push([b2, l2]);
        return r;
      });
    }
    for (const [l1, l2] of livres) {
      if (l2 < l1 - 0.01) continue;
      // no passo de 5 cm, dentro do intervalo
      const lo = Math.ceil((l1 - 0.01) / PASSO_CM) * PASSO_CM;
      const hi = Math.floor((l2 + 0.01) / PASSO_CM) * PASSO_CM;
      let c;
      if (lo <= hi) c = Math.max(lo, Math.min(hi, passo(desejado)));
      else c = (l1 + l2) / 2; // intervalo menor que o passo: centro exato
      const d = Math.abs(c - desejado);
      if (!melhor || d < melhor.d) melhor = { c, d };
    }
  }
  return melhor ? Math.round(melhor.c * 10) / 10 : null;
}

export function adicionarAbertura(projeto, dados) {
  const id = proximoId(projeto.aberturas, dados.tipo === 'porta' ? 'porta' : dados.tipo === 'vao' ? 'vao' : dados.tipo === 'janela' ? 'janela' : 'qd');
  const ab = { id, ...dados };
  return { projeto: tocar(projeto, { aberturas: [...projeto.aberturas, ab] }), id };
}

export function alterarAbertura(projeto, id, campos) {
  return tocar(projeto, { aberturas: projeto.aberturas.map((a) => (a.id === id ? { ...a, ...campos } : a)) });
}

export function apagarAbertura(projeto, id) {
  return tocar(projeto, { aberturas: projeto.aberturas.filter((a) => a.id !== id) });
}

// ---------------- blocos soltos: pilar e ilha ----------------

const medidaBloco = (v) => Math.max(BLOCO_MIN_CM, Math.min(BLOCO_MAX_CM, Math.round(Number(v) || BLOCO_MIN_CM)));
/** Bloco limpo (medidas na faixa; so a ilha tem altura propria: o pilar vai ate a laje). */
export function normalizarBloco(b) {
  const n = { id: b.id, tipo: b.tipo === 'ilha' ? 'ilha' : 'pilar', x: passo(b.x), z: passo(b.z), larguraCm: medidaBloco(b.larguraCm), profundidadeCm: medidaBloco(b.profundidadeCm) };
  return n.tipo === 'ilha' ? { ...n, alturaCm: alturaIlha(b.alturaCm) } : n;
}
export const retanguloBloco = (b) => ({ x1: b.x - b.larguraCm / 2, z1: b.z - b.profundidadeCm / 2, x2: b.x + b.larguraCm / 2, z2: b.z + b.profundidadeCm / 2 });

export function adicionarBloco(projeto, dados) {
  const blocos = projeto.blocos ?? [];
  const id = proximoId(blocos, dados.tipo === 'ilha' ? 'ilha' : 'pilar');
  return { projeto: tocar(projeto, { blocos: [...blocos, normalizarBloco({ ...dados, id })] }), id };
}
export function alterarBloco(projeto, id, campos) {
  return tocar(projeto, { blocos: (projeto.blocos ?? []).map((b) => (b.id === id ? normalizarBloco({ ...b, ...campos, id }) : b)) });
}
export function apagarBloco(projeto, id) {
  return tocar(projeto, { blocos: (projeto.blocos ?? []).filter((b) => b.id !== id) });
}
/** Bloco sob o ponto (com tolerancia em cm); o menor primeiro (pilar em cima da ilha). */
export function blocoProximo(projeto, x, z, tolCm = 0) {
  const area = (b) => b.larguraCm * b.profundidadeCm;
  return [...(projeto.blocos ?? [])].sort((a, b) => area(a) - area(b)).find((b) => {
    const r = retanguloBloco(b);
    return x >= r.x1 - tolCm && x <= r.x2 + tolCm && z >= r.z1 - tolCm && z <= r.z2 + tolCm;
  }) ?? null;
}

// ---------------- comodos (etiquetas) e box ----------------

/** Marca o tipo do comodo da regiao em (x, z). Uma etiqueta por regiao (as outras saem). */
export function definirComodo(projeto, analise, x, z, tipo) {
  const rid = analise.regiaoEm(x, z);
  if (rid === 'exterior') return { projeto, id: null };
  const naRegiao = projeto.comodos.filter((c) => analise.regiaoEm(c.x, c.z) === rid);
  const resto = projeto.comodos.filter((c) => !naRegiao.includes(c));
  const antiga = naRegiao[0];
  const id = antiga?.id ?? proximoId(projeto.comodos, 'c');
  const et = { ...(antiga ?? {}), id, x: antiga?.x ?? passo(x), z: antiga?.z ?? passo(z), tipo };
  if (tipo !== 'banheiro') delete et.box;
  return { projeto: tocar(projeto, { comodos: [...resto, et] }), id };
}

export function apagarComodo(projeto, id) {
  return tocar(projeto, { comodos: projeto.comodos.filter((c) => c.id !== id) });
}

export function definirBox(projeto, etiquetaId, box) {
  return tocar(projeto, { comodos: projeto.comodos.map((c) => (c.id === etiquetaId ? { ...c, box: box ? { ...box } : undefined } : c)) });
}

export const definirPeDireito = (projeto, cm) => tocar(projeto, { peDireitoCm: Math.max(PE_DIREITO.min, Math.min(PE_DIREITO.max, passo(cm))) });
export const definirMobiliar = (projeto, v) => tocar(projeto, { mobiliar: !!v });
export const renomear = (projeto, nome) => tocar(projeto, { nome: String(nome).slice(0, 60) || 'Minha casa' });

// ---------------- encaixe e selecao ----------------

/** Distancia do ponto ao eixo da parede e a posicao projetada ao longo dela. */
export function distanciaParede(p, x, z) {
  const q = ordenar(p);
  const e = eixoDe(q);
  if (e === 'x') {
    const t = Math.max(q.x1, Math.min(q.x2, x));
    return { d: Math.hypot(x - t, z - q.z1), t, eixo: e, ponto: { x: t, z: q.z1 } };
  }
  if (e === 'z') {
    const t = Math.max(q.z1, Math.min(q.z2, z));
    return { d: Math.hypot(x - q.x1, z - t), t, eixo: e, ponto: { x: q.x1, z: t } };
  }
  return { d: Infinity, t: 0, eixo: null, ponto: { x: q.x1, z: q.z1 } };
}

/** Parede mais perto do ponto dentro da tolerancia (alem da meia espessura). */
export function paredeProxima(projeto, x, z, tolCm, filtro = () => true) {
  let melhor = null;
  for (const p of projeto.paredes) {
    if (!filtro(p)) continue;
    const r = distanciaParede(p, x, z);
    const d = r.d - (p.espessuraCm ?? 0) / 2;
    if (d <= tolCm && (!melhor || d < melhor.d)) melhor = { parede: p, ...r, d };
  }
  return melhor;
}

export function verticeProximo(projeto, x, z, tolCm) {
  let melhor = null;
  for (const v of vertices(projeto)) {
    const d = Math.hypot(v.x - x, v.z - z);
    if (d <= tolCm && (!melhor || d < melhor.d)) melhor = { ...v, d };
  }
  return melhor;
}

/** Encaixa o ponto: vertice perto > eixo de parede perto (vira T) > grade de 5 cm. */
export function encaixar(projeto, x, z, tolCm) {
  const v = verticeProximo(projeto, x, z, tolCm);
  if (v) return { x: v.x, z: v.z, em: 'vertice' };
  let melhor = null;
  for (const p of projeto.paredes) {
    const r = distanciaParede(p, x, z);
    if (r.d <= tolCm && (!melhor || r.d < melhor.d)) melhor = r;
  }
  if (melhor) {
    const pt = melhor.eixo === 'x' ? { x: passo(x), z: melhor.ponto.z } : { x: melhor.ponto.x, z: passo(z) };
    return { ...pt, em: 'parede' };
  }
  return { x: passo(x), z: passo(z), em: 'grade' };
}

/** Abertura sob o ponto (na faixa da parede). */
export function aberturaProxima(analise, x, z, tolCm) {
  let melhor = null;
  for (const a of analise.aberturas) {
    if (a.eixo == null) continue;
    const along = a.eixo === 'x' ? x : z;
    const perp = a.eixo === 'x' ? z : x;
    const dPerp = Math.abs(perp - a.linha) - a.espessura / 2;
    const dAlong = Math.max(0, a.inicio - along, along - a.fim);
    const d = Math.max(dPerp, 0) + dAlong;
    if (dPerp <= tolCm && dAlong <= tolCm && (!melhor || d < melhor.d)) melhor = { abertura: a, d };
  }
  return melhor?.abertura ?? null;
}

export { medidasAbertura };

// ---------------- historico ----------------

const LIMITE_HISTORICO = 100;
export const criarHistorico = (projeto) => ({ passado: [], atual: projeto, futuro: [] });
export function registrar(h, novo) {
  if (novo === h.atual) return h;
  return { passado: [...h.passado, h.atual].slice(-LIMITE_HISTORICO), atual: novo, futuro: [] };
}
export function desfazer(h) {
  if (!h.passado.length) return h;
  return { passado: h.passado.slice(0, -1), atual: h.passado[h.passado.length - 1], futuro: [h.atual, ...h.futuro] };
}
export function refazer(h) {
  if (!h.futuro.length) return h;
  return { passado: [...h.passado, h.atual], atual: h.futuro[0], futuro: h.futuro.slice(1) };
}
