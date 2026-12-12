// Estado central do jogo. Sem three.js e sem DOM: a cena e a interface so leem e pedem mudancas.
// A `instalacao` tem o MESMO formato que motor/index.js (testarInstalacao) espera, mais `caixas`
// (etapa 3) e o tracado dos eletrodutos (etapa 4), que o motor ignora ou usa so nas boas praticas.
import { pedidoSemPonto, pontosSemCaixa, rotuloPonto } from './obra.js';
import { caixasDesconectadas } from './tracado.js';
import { pendenciasDimensionar } from './circuitos.js';
import { pendenciasFios } from './fios.js';
import { pendenciasTeste } from './teste.js';

export const ETAPAS = Object.freeze([
  { id: 'pedido', nome: 'Pedido do cliente' },
  { id: 'marcar-pontos', nome: 'Marcar pontos' },
  { id: 'caixinhas', nome: 'Caixinhas' },
  { id: 'eletrodutos', nome: 'Eletrodutos' },
  { id: 'dimensionar', nome: 'Dimensionar' },
  { id: 'fios', nome: 'Passar fios' },
  { id: 'testar', nome: 'Testar' },
]);

export const VISTAS = Object.freeze(['primeira-pessoa', 'planta']);

export function criarInstalacaoVazia() {
  return { pontos: [], caixas: [], circuitos: [], eletrodutos: [] };
}

export function criarEstado(fase) {
  return {
    faseId: fase.id,
    etapa: 0,
    vista: 'primeira-pessoa',
    instalacao: criarInstalacaoVazia(),
    teste: null, // etapa 7: quadro e interruptores (src/jogo/teste.js)
  };
}

export function etapaAtual(estado) {
  return ETAPAS[estado.etapa];
}

/** "Etapa 1/7 · Pedido do cliente" */
export function rotuloEtapa(estado) {
  return `Etapa ${estado.etapa + 1}/${ETAPAS.length} · ${etapaAtual(estado).nome}`;
}

export function ehUltimaEtapa(estado) {
  return estado.etapa === ETAPAS.length - 1;
}

// As funcoes abaixo nao alteram o estado recebido: devolvem um novo.
export function avancarEtapa(estado) {
  if (ehUltimaEtapa(estado)) return estado;
  return { ...estado, etapa: estado.etapa + 1 };
}

// Saindo da etapa de teste o quadro volta todo desligado (o trabalho fica).
const semTeste = (estado, etapa) => ({ ...estado, etapa, teste: ETAPAS[etapa].id === 'testar' ? estado.teste ?? null : null });

export function voltarEtapa(estado) {
  if (estado.etapa === 0) return estado;
  return semTeste(estado, estado.etapa - 1);
}

export function irParaEtapa(estado, id) {
  const i = ETAPAS.findIndex((e) => e.id === id);
  if (i < 0) throw new Error(`Etapa desconhecida: ${id}`);
  if (i === estado.etapa) return estado;
  return semTeste(estado, i);
}

/**
 * O que falta para concluir a etapa atual: { feitos, total, pendencias: [{ texto, id? }] }.
 * Nao valida norma (alturas, box...): isso so aparece no teste final, como numa obra real.
 */
export function progressoEtapa(estado, fase) {
  const inst = estado.instalacao;
  const caixas = inst.caixas || [];
  switch (etapaAtual(estado).id) {
    case 'marcar-pontos': {
      const faltam = pedidoSemPonto(estado, fase);
      const total = (fase.pedido || []).reduce((s, i) => s + (i.quantidade ?? 1), 0);
      return { feitos: total - faltam.length, total, pendencias: faltam.map((f) => ({ id: f.pedidoId, texto: `Marcar ${f.descricao}` })) };
    }
    case 'caixinhas': {
      const faltam = pontosSemCaixa(estado);
      return { feitos: inst.pontos.length - faltam.length, total: inst.pontos.length, pendencias: faltam.map((p) => ({ id: p.id, texto: `Chumbar caixa: ${rotuloPonto(p)}` })) };
    }
    case 'eletrodutos': {
      const soltas = caixasDesconectadas(estado, fase);
      const ponto = (c) => inst.pontos.find((p) => p.id === c.pontoId);
      return {
        feitos: caixas.length - soltas.length,
        total: caixas.length,
        pendencias: soltas.map((c) => ({ id: c.id, texto: `Ligar ao quadro: ${ponto(c) ? rotuloPonto(ponto(c)) : c.id}` })),
      };
    }
    case 'dimensionar': {
      const pend = pendenciasDimensionar(estado);
      const ligados = inst.pontos.filter((p) => p.circuitoId).length;
      return { feitos: ligados, total: inst.pontos.length, pendencias: pend };
    }
    case 'fios': {
      const pend = pendenciasFios(estado, fase);
      return { feitos: inst.circuitos.length - pend.length, total: inst.circuitos.length, pendencias: pend };
    }
    case 'testar': {
      const pend = pendenciasTeste(estado);
      const n = inst.circuitos.length;
      return { feitos: n - pend.filter((p) => p.id !== 'geral').length, total: n, pendencias: pend };
    }
    default:
      return { feitos: 0, total: 0, pendencias: [] };
  }
}

/** Avanca so se a etapa atual nao tem pendencias (a etapa 1 avanca direto; a 7 e a ultima). */
export function concluirEtapa(estado, fase) {
  if (progressoEtapa(estado, fase).pendencias.length) return estado;
  return avancarEtapa(estado);
}

export function alternarVista(estado) {
  return { ...estado, vista: estado.vista === 'planta' ? 'primeira-pessoa' : 'planta' };
}

/**
 * Guarda o estado e avisa quem assinou. A cena e o HUD usam isto.
 * Ex.: const jogo = criarJogo(fase); jogo.assinar((e) => ...); jogo.aplicar(avancarEtapa);
 */
export function criarJogo(fase) {
  let estado = criarEstado(fase);
  const ouvintes = new Set();
  return {
    fase,
    get estado() {
      return estado;
    },
    aplicar(transicao, ...args) {
      const novo = transicao(estado, ...args);
      if (novo === estado) return estado;
      const anterior = estado;
      estado = novo;
      for (const fn of ouvintes) fn(estado, anterior);
      return estado;
    },
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}
