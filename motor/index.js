// Ponto de entrada do motor eletrico. Funcoes puras: recebe dados, devolve dados.
// Nao importa three.js nem nada de DOM.

import {
  correnteProjeto,
  secaoEfetiva,
  capacidadeConducao,
  quedaTensaoPercent,
  areaCaboMm2,
  areaInternaEletrodutoMm2,
  limiteOcupacao,
  pontosDoCircuito,
} from './calculos.js';
import {
  verificarReferencias,
  verificarCondutoresBasicos,
  verificarTipoCircuito,
  verificarSecaoMinima,
  verificarDisjuntor,
  verificarCircuitoExclusivo,
  verificarTerra,
  verificarDR,
  verificarCores,
  verificarAlturas,
  verificarPotenciaMinima,
  verificarEletrodutos,
  verificarQuedaTensao,
  verificarDistanciaBox,
  verificarPedido,
  verificarBoasPraticas,
} from './verificacoes.js';

export * from './calculos.js';
export * from './verificacoes.js';

export const VERIFICACOES = [
  verificarReferencias,
  verificarCondutoresBasicos,
  verificarTipoCircuito,
  verificarSecaoMinima,
  verificarDisjuntor,
  verificarCircuitoExclusivo,
  verificarTerra,
  verificarDR,
  verificarCores,
  verificarAlturas,
  verificarPotenciaMinima,
  verificarEletrodutos,
  verificarQuedaTensao,
  verificarDistanciaBox,
  verificarPedido,
];

export function criarContexto(instalacao, fase, regras) {
  const tensaoV = Number(fase?.tensaoV);
  if (!(tensaoV > 0)) throw new Error('A fase precisa informar tensaoV maior que zero.');
  if (!instalacao || typeof instalacao !== 'object') throw new Error('A instalacao precisa ser um objeto.');
  const pontos = instalacao.pontos || [];
  const circuitos = instalacao.circuitos || [];
  const eletrodutos = instalacao.eletrodutos || [];
  return {
    caixas: Array.isArray(instalacao.caixas) ? instalacao.caixas : null,
    instalacao,
    fase,
    regras,
    tensaoV,
    pontos,
    circuitos,
    eletrodutos,
    circuitoPorId: new Map(circuitos.map((c) => [c.id, c])),
    comodoPorId: new Map((fase.comodos || []).map((c) => [c.id, c])),
    pontosDe: (circuitoId) => pontosDoCircuito(circuitoId, pontos),
  };
}

// Boas praticas: geram `avisos`, que nao reprovam.
export const VERIFICACOES_AVISO = [verificarBoasPraticas];

// Valores calculados, uteis para a interface mostrar ao aluno.
function calcularMedidas(ctx) {
  const circuitos = ctx.circuitos.map((c) => {
    const ibA = correnteProjeto(c, ctx.pontos, ctx.tensaoV);
    const secao = secaoEfetiva(c);
    const comprimento = Number(c.comprimentoM);
    return {
      id: c.id,
      ibA,
      inA: Number(c.disjuntorA),
      izA: capacidadeConducao(secao, ctx.regras),
      secaoMm2: secao,
      quedaTensaoPercent:
        comprimento > 0 && secao > 0
          ? quedaTensaoPercent(ibA, comprimento, secao, ctx.tensaoV, ctx.regras)
          : null,
    };
  });
  const eletrodutos = ctx.eletrodutos.map((e) => {
    const condutores = (e.circuitos || [])
      .map((cid) => ctx.circuitoPorId.get(cid))
      .filter(Boolean)
      .flatMap((c) => c.condutores || []);
    const areaInterna = areaInternaEletrodutoMm2(e.diametroMm, ctx.regras);
    const areas = condutores.map((k) => areaCaboMm2(k.secaoMm2, ctx.regras));
    const calculavel = areaInterna !== null && areas.every((a) => a !== null);
    return {
      id: e.id,
      quantidadeCondutores: condutores.length,
      ocupacaoPercent: calculavel ? (areas.reduce((s, a) => s + a, 0) / areaInterna) * 100 : null,
      limitePercent: limiteOcupacao(condutores.length, ctx.regras) * 100,
    };
  });
  return { circuitos, eletrodutos };
}

/**
 * Testa a instalacao montada pelo jogador contra as regras.
 * @returns {{ aprovado: boolean, falhas: Array<{tipo, circuitoId?, pontoId?, eletrodutoId?, pedidoId?, regra, mensagem}>,
 *            avisos: Array<{tipo: 'boa_pratica', pontoId?, caixaId?, regra, mensagem}>, medidas: object }}
 */
export function testarInstalacao(instalacao, fase, regras) {
  const ctx = criarContexto(instalacao, fase, regras);
  const falhas = VERIFICACOES.flatMap((verificar) => verificar(ctx));
  const avisos = VERIFICACOES_AVISO.flatMap((verificar) => verificar(ctx));
  return { aprovado: falhas.length === 0, falhas, avisos, medidas: calcularMedidas(ctx) };
}
