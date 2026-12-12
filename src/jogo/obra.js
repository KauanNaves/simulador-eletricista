// Etapas 2 e 3: marcar pontos e chumbar caixinhas. Funcoes puras sobre o estado (sem three.js, sem DOM).
// Tudo em cm. Os pontos ficam em estado.instalacao.pontos no formato do motor; as caixas em
// estado.instalacao.caixas ({ id, pontoId, tipo }), que o motor usa nas boas praticas.

export const FERRAMENTAS_PONTO = Object.freeze([
  { tecla: '1', tipo: 'tomada', nome: 'Tomada' },
  { tecla: '2', tipo: 'interruptor', nome: 'Interruptor' },
  { tecla: '3', tipo: 'luz', nome: 'Ponto de luz' },
  { tecla: '4', tipo: 'chuveiro', nome: 'Chuveiro' },
]);

export const TIPOS_CAIXA = Object.freeze([
  { tecla: '1', tipo: '4x2', nome: 'Caixa 4x2' },
  { tecla: '2', tipo: '4x4', nome: 'Caixa 4x4' },
  { tecla: '3', tipo: 'octogonal', nome: 'Octogonal' },
]);

export const NOME_PONTO = Object.freeze({ tomada: 'Tomada', interruptor: 'Interruptor', luz: 'Ponto de luz', chuveiro: 'Chuveiro' });

const TOL_CM = 1.5;
const ALTURA_MIN_CM = 5;

const dentro = (v, a, b, tol = TOL_CM) => v >= a - tol && v <= b + tol;
const perto = (a, b, tol = TOL_CM) => Math.abs(a - b) <= tol;

/**
 * Em que superficie esta a posicao (cm)? { tipo: 'parede'|'laje', normal, comodo } ou null.
 * Parede = face interna de um comodo (geometria.areas); a normal aponta para dentro do comodo.
 */
export function superficieEm(fase, pos) {
  const areas = fase.geometria.areas;
  if (pos.y >= fase.peDireitoCm - TOL_CM) {
    const a = areas.find((k) => dentro(pos.x, k.x, k.x + k.larguraCm, 0) && dentro(pos.z, k.z, k.z + k.profundidadeCm, 0));
    return a ? { tipo: 'laje', normal: { x: 0, y: -1, z: 0 }, comodo: a.comodo } : null;
  }
  if (pos.y < 0) return null;
  for (const a of areas) {
    const x2 = a.x + a.larguraCm;
    const z2 = a.z + a.profundidadeCm;
    const emZ = dentro(pos.z, a.z, z2, 0);
    const emX = dentro(pos.x, a.x, x2, 0);
    if (emZ && perto(pos.x, a.x)) return { tipo: 'parede', normal: { x: 1, y: 0, z: 0 }, comodo: a.comodo };
    if (emZ && perto(pos.x, x2)) return { tipo: 'parede', normal: { x: -1, y: 0, z: 0 }, comodo: a.comodo };
    if (emX && perto(pos.z, a.z)) return { tipo: 'parede', normal: { x: 0, y: 0, z: 1 }, comodo: a.comodo };
    if (emX && perto(pos.z, z2)) return { tipo: 'parede', normal: { x: 0, y: 0, z: -1 }, comodo: a.comodo };
  }
  return null;
}

/** Encaixa a posicao na superficie (face exata da parede ou altura da laje), arredondada para o cm. */
export function encaixar(fase, pos, sup = superficieEm(fase, pos)) {
  const p = { x: Math.round(pos.x), y: Math.round(pos.y), z: Math.round(pos.z) };
  if (!sup) return p;
  if (sup.tipo === 'laje') p.y = fase.peDireitoCm;
  else {
    const a = fase.geometria.areas.find((k) => k.comodo === sup.comodo);
    if (sup.normal.x === 1) p.x = a.x;
    if (sup.normal.x === -1) p.x = a.x + a.larguraCm;
    if (sup.normal.z === 1) p.z = a.z;
    if (sup.normal.z === -1) p.z = a.z + a.profundidadeCm;
  }
  return p;
}

function naParedeDoBox(fase, pos, sup) {
  return [].concat(fase.box || []).some(
    (b) => b.comodo === sup.comodo && dentro(pos.x, b.x, b.x + b.larguraCm) && dentro(pos.z, b.z, b.z + b.profundidadeCm),
  );
}

/** Ferramenta aceita marcar aqui? Devolve a mensagem do problema ou null. Nao valida norma. */
export function validarMarcacao(fase, tipo, pos) {
  if (!NOME_PONTO[tipo]) return `Ferramenta desconhecida: ${tipo}.`;
  const sup = superficieEm(fase, pos);
  if (!sup) return 'Mire numa parede ou na laje de um cômodo.';
  if (tipo === 'luz') return sup.tipo === 'laje' ? null : 'O ponto de luz vai na laje (teto).';
  if (sup.tipo === 'laje') return `${NOME_PONTO[tipo]} vai na parede, não na laje.`;
  if (pos.y < ALTURA_MIN_CM) return 'Muito perto do piso.';
  if (tipo === 'chuveiro' && !naParedeDoBox(fase, pos, sup)) return 'O ponto do chuveiro vai numa parede do box.';
  return null;
}

export function proximoId(lista, prefixo) {
  let n = 0;
  for (const item of lista) {
    const m = String(item.id).match(new RegExp(`^${prefixo}(\\d+)$`));
    if (m) n = Math.max(n, Number(m[1]));
  }
  return `${prefixo}${n + 1}`;
}

const comInstalacao = (estado, mudanca) => ({ ...estado, instalacao: { ...estado.instalacao, ...mudanca } });
const caixasDe = (estado) => estado.instalacao.caixas || [];

/** Marca um ponto (etapa 2). Posicao invalida devolve o mesmo estado (veja validarMarcacao). */
export function marcarPonto(estado, fase, tipo, pos) {
  if (validarMarcacao(fase, tipo, pos)) return estado;
  const sup = superficieEm(fase, pos);
  const posicao = encaixar(fase, pos, sup);
  const ponto = {
    id: proximoId(estado.instalacao.pontos, `${tipo}-`),
    tipo,
    comodo: sup.comodo,
    alturaCm: posicao.y,
    posicao,
    normal: { ...sup.normal }, // so a cena usa (o motor ignora)
    potenciaVA: null, // etapa 5
    circuitoId: null, // etapa 5
  };
  return comInstalacao(estado, { pontos: [...estado.instalacao.pontos, ponto] });
}

/** Roda do mouse: sobe/desce o ponto de parede (a luz fica na laje). Ponto com caixa chumbada nao mexe. */
export function ajustarAltura(estado, fase, pontoId, deltaCm) {
  const p = estado.instalacao.pontos.find((k) => k.id === pontoId);
  if (!p || p.tipo === 'luz' || !deltaCm) return estado;
  // A caixa (e os eletrodutos que chegam nela) estao na posicao antiga: tire a caixa antes.
  if (caixasDe(estado).some((c) => c.pontoId === pontoId)) return estado;
  const y = Math.min(fase.peDireitoCm - 10, Math.max(ALTURA_MIN_CM, Math.round(p.alturaCm + deltaCm)));
  if (y === p.alturaCm) return estado;
  const novo = { ...p, alturaCm: y, posicao: { ...p.posicao, y } };
  if (novo.tipo === 'chuveiro' && validarMarcacao(fase, 'chuveiro', novo.posicao)) return estado;
  return comInstalacao(estado, { pontos: estado.instalacao.pontos.map((k) => (k.id === pontoId ? novo : k)) });
}

/** Remove o ponto e, junto, a caixa dele e os eletrodutos ligados a essa caixa. */
export function removerPonto(estado, pontoId) {
  if (!estado.instalacao.pontos.some((p) => p.id === pontoId)) return estado;
  const caixa = caixasDe(estado).find((c) => c.pontoId === pontoId);
  const semPonto = comInstalacao(estado, { pontos: estado.instalacao.pontos.filter((p) => p.id !== pontoId) });
  return caixa ? removerCaixa(semPonto, caixa.id) : semPonto;
}

/** Ponto mais perto da posicao (cm), dentro do raio. */
export function pontoProximo(estado, pos, raioCm = 10) {
  let melhor = null;
  let dMin = raioCm;
  for (const p of estado.instalacao.pontos) {
    const d = Math.hypot(p.posicao.x - pos.x, p.posicao.y - pos.y, p.posicao.z - pos.z);
    if (d <= dMin) {
      dMin = d;
      melhor = p;
    }
  }
  return melhor;
}

export const idCaixa = (pontoId) => `cx-${pontoId}`;

/** Rasga e chumba a caixa do ponto (etapa 3). Trocar o tipo mantem o id e os eletrodutos. */
export function chumbarCaixa(estado, pontoId, tipo) {
  if (!estado.instalacao.pontos.some((p) => p.id === pontoId)) return estado;
  if (!TIPOS_CAIXA.some((t) => t.tipo === tipo)) return estado;
  const id = idCaixa(pontoId);
  const caixas = caixasDe(estado);
  const atual = caixas.find((c) => c.id === id);
  if (atual?.tipo === tipo) return estado;
  const caixa = { id, pontoId, tipo };
  return comInstalacao(estado, { caixas: atual ? caixas.map((c) => (c.id === id ? caixa : c)) : [...caixas, caixa] });
}

/** Remove a caixa e os eletrodutos que chegam nela. */
export function removerCaixa(estado, caixaId) {
  if (!caixasDe(estado).some((c) => c.id === caixaId)) return estado;
  return comInstalacao(estado, {
    caixas: caixasDe(estado).filter((c) => c.id !== caixaId),
    eletrodutos: estado.instalacao.eletrodutos.filter((e) => e.de !== caixaId && e.ate !== caixaId),
  });
}

/** Itens do pedido sem ponto do tipo correspondente: [{ pedidoId, descricao }]. */
export function pedidoSemPonto(estado, fase) {
  const sobra = {};
  for (const p of estado.instalacao.pontos) sobra[p.tipo] = (sobra[p.tipo] || 0) + 1;
  const faltam = [];
  for (const item of fase.pedido || []) {
    for (let i = 0; i < (item.quantidade ?? 1); i++) {
      if (sobra[item.tipo] > 0) sobra[item.tipo]--;
      else faltam.push({ pedidoId: item.id, descricao: item.descricao });
    }
  }
  return faltam;
}

export function pontosSemCaixa(estado) {
  const com = new Set(caixasDe(estado).map((c) => c.pontoId));
  return estado.instalacao.pontos.filter((p) => !com.has(p.id));
}

export const rotuloPonto = (p) => `${NOME_PONTO[p.tipo] ?? p.tipo} ${p.tipo === 'luz' ? '(laje)' : `${p.alturaCm} cm`}`;
