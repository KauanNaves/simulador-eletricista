// Etapa 5: dimensionar circuitos (prancheta). Funcoes puras sobre o estado (sem three.js, sem DOM).
// O jogador cria circuitos, atribui pontos, informa a potencia prevista de cada ponto e escolhe
// secao, disjuntor e DR. O comprimento sai do grafo de eletrodutos (Dijkstra, sem sobra).
import { idCaixa, proximoId, rotuloPonto } from './obra.js';
import { distanciasAoQuadro, comprimentoCm, QUADRO_ID } from './tracado.js';

export const TIPOS_CIRCUITO = Object.freeze([
  { tipo: 'iluminacao', nome: 'Iluminação' },
  { tipo: 'tug', nome: 'TUG (uso geral)' },
  { tipo: 'tue', nome: 'TUE (uso específico)' },
]);
export const NOME_TIPO_CIRCUITO = Object.freeze({ iluminacao: 'Iluminação', tug: 'TUG', tue: 'TUE' });

export const secoesDisponiveis = (regras) => Object.keys(regras.capacidadeConducaoA).map(Number).sort((a, b) => a - b);
export const disjuntoresDisponiveis = (regras) => [...regras.disjuntoresComerciaisA].sort((a, b) => a - b);

// DR: 'nenhum' (temDR false), 'proprio' (um DR so do circuito) ou 'geral' (o DR geral do quadro, que protege
// varios circuitos). Para o motor os dois ultimos sao temDR = true; `drGeral` so muda o quadro e o custo.
export const MODOS_DR = Object.freeze([
  { modo: 'nenhum', nome: 'Sem DR' },
  { modo: 'proprio', nome: 'DR próprio' },
  { modo: 'geral', nome: 'DR geral' },
]);

/** 'nenhum' | 'proprio' | 'geral', ou null se ainda nao decidido. */
export function modoDR(c) {
  if (c.temDR === false) return 'nenhum';
  if (c.temDR !== true) return null;
  return c.drGeral ? 'geral' : 'proprio';
}

const protegidoPeloGeral = (c) => c.temDR === true && !!c.drGeral;
/** Quantos DR a obra usa: um por circuito com DR proprio e um so para todos os do DR geral. */
export function contarDRs(circuitos) {
  const proprios = circuitos.filter((c) => c.temDR === true && !c.drGeral).length;
  return { proprios, geral: circuitos.some(protegidoPeloGeral) ? 1 : 0 };
}
export const circuitosNoDRGeral = (circuitos) => circuitos.filter(protegidoPeloGeral).map((c) => c.id);

const CAMPOS_CIRCUITO = ['tipo', 'nome', 'secaoMm2', 'disjuntorA', 'temDR', 'drGeral'];
const comInstalacao = (estado, mudanca) => ({ ...estado, instalacao: { ...estado.instalacao, ...mudanca } });
const mudarPonto = (estado, pontoId, fn) => {
  if (!estado.instalacao.pontos.some((p) => p.id === pontoId)) return estado;
  return comInstalacao(estado, { pontos: estado.instalacao.pontos.map((p) => (p.id === pontoId ? fn(p) : p)) });
};

/** Ponto que precisa de potencia prevista (o interruptor so comanda). */
export const temPotencia = (ponto) => ponto.tipo !== 'interruptor';

export function criarCircuito(estado, tipo = 'tug') {
  const circuito = {
    id: proximoId(estado.instalacao.circuitos, 'C'),
    tipo,
    secaoMm2: null,
    disjuntorA: null,
    temDR: null,
    drGeral: false, // true: protegido pelo DR geral do quadro (temDR tambem true)
    comprimentoM: null,
    condutores: [], // etapa 6 (bancada)
    puxado: null, // etapa 6: assinatura do trajeto quando os fios foram puxados
  };
  return comInstalacao(estado, { circuitos: [...estado.instalacao.circuitos, circuito] });
}

/** Apaga o circuito e solta os pontos dele. */
export function removerCircuito(estado, id) {
  const inst = estado.instalacao;
  if (!inst.circuitos.some((c) => c.id === id)) return estado;
  return comInstalacao(estado, {
    circuitos: inst.circuitos.filter((c) => c.id !== id),
    pontos: inst.pontos.map((p) => (p.circuitoId === id ? { ...p, circuitoId: null } : p)),
    eletrodutos: inst.eletrodutos.map((e) => (e.circuitos?.includes(id) ? { ...e, circuitos: e.circuitos.filter((c) => c !== id) } : e)),
  });
}

/** Muda tipo, nome, secaoMm2, disjuntorA ou temDR. Outros campos sao ignorados. */
export function atualizarCircuito(estado, id, campos) {
  const inst = estado.instalacao;
  const c = inst.circuitos.find((k) => k.id === id);
  if (!c) return estado;
  const mud = Object.fromEntries(Object.entries(campos).filter(([k]) => CAMPOS_CIRCUITO.includes(k)));
  if (Object.entries(mud).every(([k, v]) => c[k] === v)) return estado;
  return comInstalacao(estado, { circuitos: inst.circuitos.map((k) => (k.id === id ? { ...k, ...mud } : k)) });
}

/** Escolhe o DR do circuito: 'nenhum', 'proprio' ou 'geral'. Outro valor: estado igual. */
export function definirDR(estado, id, modo) {
  if (!MODOS_DR.some((m) => m.modo === modo)) return estado;
  return atualizarCircuito(estado, id, { temDR: modo !== 'nenhum', drGeral: modo === 'geral' });
}

/** Liga o ponto ao circuito (null solta). Circuito inexistente: estado igual. */
export function atribuirPonto(estado, pontoId, circuitoId) {
  if (circuitoId && !estado.instalacao.circuitos.some((c) => c.id === circuitoId)) return estado;
  const p = estado.instalacao.pontos.find((k) => k.id === pontoId);
  if (!p || p.circuitoId === (circuitoId || null)) return estado;
  return mudarPonto(estado, pontoId, (k) => ({ ...k, circuitoId: circuitoId || null }));
}

/** Potencia prevista (VA; W no chuveiro). Vazio, negativo ou nao numero vira null. */
export function definirPotencia(estado, pontoId, valor) {
  const n = valor === '' || valor == null ? null : Number(String(valor).replace(',', '.'));
  const va = Number.isFinite(n) && n >= 0 ? n : null;
  const p = estado.instalacao.pontos.find((k) => k.id === pontoId);
  if (!p || !temPotencia(p) || p.potenciaVA === va) return estado;
  return mudarPonto(estado, pontoId, (k) => ({ ...k, potenciaVA: va }));
}

/** O interruptor comanda a luz `luzId` (null desfaz). E o que exige o fio de retorno. */
export function definirComando(estado, interruptorId, luzId) {
  const pontos = estado.instalacao.pontos;
  const i = pontos.find((p) => p.id === interruptorId);
  if (!i || i.tipo !== 'interruptor') return estado;
  if (luzId && !pontos.some((p) => p.id === luzId && p.tipo === 'luz')) return estado;
  if ((i.comandaId ?? null) === (luzId || null)) return estado;
  return mudarPonto(estado, interruptorId, (k) => ({ ...k, comandaId: luzId || null }));
}

/** Interruptor sem comando e com uma luz so: liga um no outro (o jogador pode trocar). */
export function comandoPadrao(estado) {
  const luzes = estado.instalacao.pontos.filter((p) => p.tipo === 'luz');
  if (luzes.length !== 1) return estado;
  return estado.instalacao.pontos
    .filter((p) => p.tipo === 'interruptor' && p.comandaId === undefined)
    .reduce((e, p) => definirComando(e, p.id, luzes[0].id), estado);
}

export const pontosDoCircuito = (estado, circuitoId) => estado.instalacao.pontos.filter((p) => p.circuitoId === circuitoId);

export function somaPotencia(estado, circuitoId) {
  return pontosDoCircuito(estado, circuitoId).reduce((s, p) => s + (Number(p.potenciaVA) || 0), 0);
}

/**
 * Trajeto do circuito no grafo: eletrodutos do quadro ate cada ponto (uniao dos caminhos de Dijkstra),
 * comprimento ate o ponto mais distante (m, sem sobra), caixas por onde passa e se todos os pontos chegam.
 */
export function rotaCircuito(estado, fase, circuitoId, dist = distanciasAoQuadro(estado, fase)) {
  const pontos = pontosDoCircuito(estado, circuitoId);
  const ids = new Set();
  let comprimentoM = 0;
  let alcancavel = pontos.length > 0;
  for (const p of pontos) {
    const d = dist.get(idCaixa(p.id));
    if (!d) {
      alcancavel = false;
      continue;
    }
    d.eletrodutos.forEach((e) => ids.add(e));
    comprimentoM = Math.max(comprimentoM, d.comprimentoM);
  }
  const eletrodutos = estado.instalacao.eletrodutos.filter((e) => ids.has(e.id));
  const caixas = new Set();
  for (const e of eletrodutos) for (const n of [e.de, e.ate]) if (n !== QUADRO_ID) caixas.add(n);
  const fioM = Math.round(eletrodutos.reduce((s, e) => s + comprimentoCm(e.caminho || []), 0)) / 100;
  return { eletrodutos: eletrodutos.map((e) => e.id).sort(), comprimentoM: alcancavel ? comprimentoM : null, fioM, caixas: [...caixas].sort(), alcancavel };
}

/** Grava `comprimentoM` de todos os circuitos a partir do grafo atual. */
export function sincronizarComprimentos(estado, fase) {
  const dist = distanciasAoQuadro(estado, fase);
  let mudou = false;
  const circuitos = estado.instalacao.circuitos.map((c) => {
    const m = rotaCircuito(estado, fase, c.id, dist).comprimentoM;
    if (c.comprimentoM === m) return c;
    mudou = true;
    return { ...c, comprimentoM: m };
  });
  return mudou ? comInstalacao(estado, { circuitos }) : estado;
}

const nomeP = (p) => `${rotuloPonto(p)}`;

/** O que falta para concluir a etapa 5: [{ id, texto }]. */
export function pendenciasDimensionar(estado) {
  const inst = estado.instalacao;
  const r = [];
  if (!inst.circuitos.length) r.push({ id: 'circuitos', texto: 'Criar pelo menos um circuito' });
  for (const p of inst.pontos) {
    if (!p.circuitoId) r.push({ id: p.id, texto: `Pôr em um circuito: ${nomeP(p)}` });
    if (temPotencia(p) && !(Number(p.potenciaVA) > 0)) r.push({ id: p.id, texto: `Informar a potência: ${nomeP(p)}` });
    if (p.tipo === 'interruptor') {
      const luz = inst.pontos.find((k) => k.id === p.comandaId);
      if (!luz) r.push({ id: p.id, texto: `Escolher a luz que ${nomeP(p)} comanda` });
      else if (p.circuitoId && luz.circuitoId && luz.circuitoId !== p.circuitoId) {
        r.push({ id: p.id, texto: `${nomeP(p)} e a luz que ele comanda precisam estar no mesmo circuito` });
      }
    }
  }
  for (const c of inst.circuitos) {
    const nome = c.nome || c.id;
    if (!inst.pontos.some((p) => p.circuitoId === c.id)) r.push({ id: c.id, texto: `${nome} está sem pontos (use ou exclua)` });
    if (!(c.secaoMm2 > 0)) r.push({ id: c.id, texto: `${nome}: escolher a seção do condutor` });
    if (!(c.disjuntorA > 0)) r.push({ id: c.id, texto: `${nome}: escolher o disjuntor` });
    if (typeof c.temDR !== 'boolean') r.push({ id: c.id, texto: `${nome}: decidir se tem DR` });
  }
  return r;
}
