// Etapa 6: passar fios. Bancada de carreteis (funcao, cor e secao de cada condutor) e o puxar no quadro.
// Funcoes puras (sem three.js, sem DOM). Cores e secoes erradas sao permitidas: quem cobra e o motor.
import { rotaCircuito } from './circuitos.js';
import { distanciasAoQuadro } from './tracado.js';

export const FUNCOES_CONDUTOR = Object.freeze([
  { funcao: 'fase', nome: 'Fase' },
  { funcao: 'neutro', nome: 'Neutro' },
  { funcao: 'terra', nome: 'Terra' },
  { funcao: 'retorno', nome: 'Retorno' },
]);

// Cores dos carreteis na bancada. `hex` e so para desenhar (HUD e cena).
export const CORES_FIO = Object.freeze([
  { cor: 'preto', nome: 'Preto', hex: '#1f1f22' },
  { cor: 'vermelho', nome: 'Vermelho', hex: '#c62a22' },
  { cor: 'branco', nome: 'Branco', hex: '#efeee9' },
  { cor: 'azul-claro', nome: 'Azul-claro', hex: '#55aee3' },
  { cor: 'verde', nome: 'Verde', hex: '#1f9a49' },
  { cor: 'verde-amarelo', nome: 'Verde-amarelo', hex: '#1f9a49', listra: '#f2cf1d' },
  { cor: 'amarelo', nome: 'Amarelo', hex: '#f2cf1d' },
  { cor: 'cinza', nome: 'Cinza', hex: '#8b8e93' },
]);

const comCircuito = (estado, id, fn) => {
  const inst = estado.instalacao;
  if (!inst.circuitos.some((c) => c.id === id)) return estado;
  return { ...estado, instalacao: { ...inst, circuitos: inst.circuitos.map((c) => (c.id === id ? fn(c) : c)) } };
};

export function adicionarCondutor(estado, circuitoId, funcao) {
  if (!FUNCOES_CONDUTOR.some((f) => f.funcao === funcao)) return estado;
  return comCircuito(estado, circuitoId, (c) => ({ ...c, condutores: [...(c.condutores || []), { funcao, cor: null, secaoMm2: null }] }));
}

/** campos: { funcao?, cor?, secaoMm2? }. */
export function alterarCondutor(estado, circuitoId, indice, campos) {
  const c = estado.instalacao.circuitos.find((k) => k.id === circuitoId);
  if (!c?.condutores?.[indice]) return estado;
  const atual = c.condutores[indice];
  const novo = { ...atual };
  if ('funcao' in campos && FUNCOES_CONDUTOR.some((f) => f.funcao === campos.funcao)) novo.funcao = campos.funcao;
  if ('cor' in campos && (campos.cor === null || CORES_FIO.some((k) => k.cor === campos.cor))) novo.cor = campos.cor;
  if ('secaoMm2' in campos) novo.secaoMm2 = Number(campos.secaoMm2) > 0 ? Number(campos.secaoMm2) : null;
  if (novo.funcao === atual.funcao && novo.cor === atual.cor && novo.secaoMm2 === atual.secaoMm2) return estado;
  return comCircuito(estado, circuitoId, (k) => ({ ...k, condutores: k.condutores.map((x, i) => (i === indice ? novo : x)) }));
}

export function removerCondutor(estado, circuitoId, indice) {
  const c = estado.instalacao.circuitos.find((k) => k.id === circuitoId);
  if (!c?.condutores?.[indice]) return estado;
  return comCircuito(estado, circuitoId, (k) => ({ ...k, condutores: k.condutores.filter((_, i) => i !== indice) }));
}

/** Trajeto, pontos e condutores: se algo disso mudar depois de puxar, tem que puxar de novo. */
export function assinaturaCircuito(estado, fase, circuitoId, dist) {
  const c = estado.instalacao.circuitos.find((k) => k.id === circuitoId);
  if (!c) return null;
  const rota = rotaCircuito(estado, fase, circuitoId, dist);
  const pontos = estado.instalacao.pontos.filter((p) => p.circuitoId === circuitoId).map((p) => p.id).sort();
  return JSON.stringify([rota.eletrodutos, pontos, c.condutores || []]);
}

export function fiosPuxados(estado, fase, circuitoId, dist) {
  const c = estado.instalacao.circuitos.find((k) => k.id === circuitoId);
  return !!c?.puxado && c.puxado === assinaturaCircuito(estado, fase, circuitoId, dist);
}

/** Por que ainda nao da para puxar os fios do circuito (texto) ou null. */
export function erroPuxar(estado, fase, circuitoId) {
  const c = estado.instalacao.circuitos.find((k) => k.id === circuitoId);
  if (!c) return 'Circuito não existe.';
  const nome = c.nome || c.id;
  if (!c.condutores?.length) return `${nome}: monte os condutores na bancada primeiro.`;
  if (c.condutores.some((k) => !k.cor || !(k.secaoMm2 > 0))) return `${nome}: escolha cor e seção de todos os condutores.`;
  const rota = rotaCircuito(estado, fase, circuitoId);
  if (!rota.alcancavel) return `${nome}: algum ponto não chega ao quadro pelos eletrodutos.`;
  return null;
}

/** Cada eletroduto recebe os circuitos com fios puxados que passam por ele. */
export function distribuirCircuitos(estado, fase) {
  const dist = distanciasAoQuadro(estado, fase);
  const por = new Map(estado.instalacao.eletrodutos.map((e) => [e.id, []]));
  for (const c of estado.instalacao.circuitos) {
    if (!fiosPuxados(estado, fase, c.id, dist)) continue;
    for (const id of rotaCircuito(estado, fase, c.id, dist).eletrodutos) por.get(id)?.push(c.id);
  }
  const mesmo = (a = [], b) => a.length === b.length && a.every((x, i) => x === b[i]);
  if (estado.instalacao.eletrodutos.every((e) => mesmo(e.circuitos, por.get(e.id)))) return estado;
  return { ...estado, instalacao: { ...estado.instalacao, eletrodutos: estado.instalacao.eletrodutos.map((e) => ({ ...e, circuitos: por.get(e.id) })) } };
}

/** Puxa os fios do circuito do quadro ate cada ponto (caminho do grafo). Com erro: estado igual. */
export function puxarFios(estado, fase, circuitoId) {
  if (erroPuxar(estado, fase, circuitoId)) return estado;
  const rota = rotaCircuito(estado, fase, circuitoId);
  const assinatura = assinaturaCircuito(estado, fase, circuitoId);
  const e = comCircuito(estado, circuitoId, (c) => ({ ...c, puxado: assinatura, comprimentoM: rota.comprimentoM }));
  return distribuirCircuitos(e, fase);
}

/** O que falta para concluir a etapa 6. */
export function pendenciasFios(estado, fase) {
  const dist = distanciasAoQuadro(estado, fase);
  return estado.instalacao.circuitos
    .filter((c) => !fiosPuxados(estado, fase, c.id, dist))
    .map((c) => ({ id: c.id, texto: c.puxado ? `Puxar de novo: ${c.nome || c.id} (trajeto ou condutores mudaram)` : `Puxar os fios: ${c.nome || c.id}` }));
}
