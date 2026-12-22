// Estado central do jogo. Sem three.js e sem DOM: a cena e a interface so leem e pedem mudancas.
// A `instalacao` tem o MESMO formato que motor/index.js (testarInstalacao) espera, mais `caixas`
// (etapa 3) e o tracado dos eletrodutos (etapa 4), que o motor ignora ou usa so nas boas praticas.
// `montagem` (etapas 7 e 8: modulos nas caixas e quadro) fica fora da instalacao: ver src/jogo/montagem.js.
import { pedidoSemPonto, pontosSemCaixa, rotuloPonto } from './obra.js';
import { caixasDesconectadas } from './tracado.js';
import { pendenciasDimensionar } from './circuitos.js';
import { pendenciasFios } from './fios.js';
import { pendenciasTeste } from './teste.js';
import { criarMontagem, pendenciasModulos, pendenciasQuadro, caixasComFios, circuitosNoQuadro, modulosMinimosNoTrilho, QUADRO_PADRAO } from './montagem.js';
import { ehModoLivre } from './normaComodos.js';
import { podarEtiquetas } from './etiquetas.js';

export { ehModoLivre };

export const ETAPAS = Object.freeze([
  { id: 'pedido', nome: 'Pedido do cliente' },
  { id: 'marcar-pontos', nome: 'Marcar pontos' },
  { id: 'caixinhas', nome: 'Caixinhas' },
  { id: 'eletrodutos', nome: 'Eletrodutos' },
  { id: 'dimensionar', nome: 'Dimensionar' },
  { id: 'fios', nome: 'Passar fios' },
  { id: 'modulos', nome: 'Ligar módulos' },
  { id: 'quadro', nome: 'Montar quadro' },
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
    montagem: criarMontagem(), // etapas 7 e 8: modulos e quadro (src/jogo/montagem.js)
    teste: null, // etapa 9: quadro e interruptores (src/jogo/teste.js)
  };
}

export function etapaAtual(estado) {
  return ETAPAS[estado.etapa];
}

/** Nome da etapa atual. No modo livre (casa sem pedido) a etapa 1 e "Modo livre". */
export function nomeEtapa(estado, fase) {
  const e = etapaAtual(estado);
  return e.id === 'pedido' && fase && ehModoLivre(fase) ? 'Modo livre' : e.nome;
}

/** "Etapa 1/9 · Pedido do cliente" */
export function rotuloEtapa(estado, fase) {
  return `Etapa ${estado.etapa + 1}/${ETAPAS.length} · ${nomeEtapa(estado, fase)}`;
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
      if (ehModoLivre(fase)) {
        // Modo livre: nada do pedido para cobrar; so precisa de algum ponto para ter o que instalar.
        const n = inst.pontos.length;
        return { feitos: n, total: n, pendencias: n ? [] : [{ id: 'pontos', texto: 'Marcar pelo menos um ponto (tomada, interruptor, luz ou chuveiro)' }] };
      }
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
      // O quadro tem um trilho so (12 modulos DIN): circuitos demais nao cabem na etapa 8. Avisa ja aqui.
      const modulos = modulosMinimosNoTrilho(inst);
      if (modulos > QUADRO_PADRAO.modulosDin) {
        pend.push({ id: 'trilho', texto: `O trilho do quadro tem ${QUADRO_PADRAO.modulosDin} posições e estes circuitos ocupam ${modulos}: junte circuitos (ex.: TUGs do mesmo cômodo) ou use o DR geral em vez de DR próprio` });
      }
      const ligados = inst.pontos.filter((p) => p.circuitoId).length;
      return { feitos: ligados, total: inst.pontos.length, pendencias: pend };
    }
    case 'fios': {
      const pend = pendenciasFios(estado, fase);
      return { feitos: inst.circuitos.length - pend.length, total: inst.circuitos.length, pendencias: pend };
    }
    case 'modulos': {
      const pend = pendenciasModulos(estado, fase);
      const total = caixasComFios(estado, fase).length;
      return { feitos: total - new Set(pend.map((p) => p.id)).size, total, pendencias: pend };
    }
    case 'quadro': {
      const pend = pendenciasQuadro(estado, fase);
      const total = circuitosNoQuadro(estado, fase).length;
      return { feitos: total - pend.length, total, pendencias: pend };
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

/** Avanca so se a etapa atual nao tem pendencias (a etapa 1 avanca direto; a 9 e a ultima). */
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
export function criarJogo(fase, { depois = null } = {}) {
  let estado = criarEstado(fase);
  const ouvintes = new Set();
  return {
    fase,
    get estado() {
      return estado;
    },
    // depois(novo, anterior): pos-processa cada mudanca (modo Livre: a energia ao vivo grava os desarmes).
    aplicar(transicao, ...args) {
      let novo = transicao(estado, ...args);
      if (depois && novo !== estado) novo = depois(novo, estado);
      if (novo !== estado && novo?.etiquetas) novo = podarEtiquetas(novo); // item que saiu leva a etiqueta junto
      if (novo === estado) return estado;
      const anterior = estado;
      estado = novo;
      for (const fn of ouvintes) fn(estado, anterior);
      return estado;
    },
    /** Rodada 23: troca o estado sem avisar ninguem (tique da fisica: so as temperaturas mudaram, nada para redesenhar). */
    trocarEmSilencio(novo) {
      estado = novo;
    },
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}
