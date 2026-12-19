// Modo livre: a casa desenhada no editor jogada nas 9 etapas (so funcoes puras), minimos da norma por
// comodo como aviso e pontuacao sem referencia.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import banheiro from '../fases/banheiro.json';
import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { projetoCasaL } from './fixtures/casaL.js';
import { criarEstado, irParaEtapa, progressoEtapa, concluirEtapa, nomeEtapa, ehModoLivre, etapaAtual } from '../src/jogo/estado.js';
import { marcarPonto, chumbarCaixa } from '../src/jogo/obra.js';
import { tracarEletroduto, caixasDesconectadas } from '../src/jogo/tracado.js';
import { dimensionarExemplo, fiosExemplo, modulosExemplo, quadroExemplo, CIRCUITOS_EXEMPLO } from '../src/jogo/exemplo.js';
import { alternarDisjuntor, efeitosDoTeste, resultadoDoTeste, GERAL } from '../src/jogo/teste.js';
import { avaliarObra } from '../src/jogo/pontuacao.js';
import { minimoTug, minimoLuzVA, avisosNormaComodos, resumoComodos } from '../src/jogo/normaComodos.js';

const fase = projetoParaFase(projetoCasaL()).fase;
const CIRCUITOS = [{ ...CIRCUITOS_EXEMPLO[0], dr: 'nenhum' }, { ...CIRCUITOS_EXEMPLO[1], dr: 'nenhum' }];

/** Luz + interruptor na sala (em L), uma TUG na sala e outra no quarto; eletrodutos pela laje. */
function obraSimples() {
  let e = irParaEtapa(criarEstado(fase), 'marcar-pontos');
  e = marcarPonto(e, fase, 'luz', { x: 200, y: 270, z: 150 });
  e = marcarPonto(e, fase, 'interruptor', { x: 192.5, y: 120, z: 420 });
  e = marcarPonto(e, fase, 'tomada', { x: 192.5, y: 30, z: 470 });
  e = marcarPonto(e, fase, 'tomada', { x: 592.5, y: 30, z: 150 });
  for (const p of e.instalacao.pontos) e = chumbarCaixa(e, p.id, p.tipo === 'luz' ? 'octogonal' : '4x2');
  e = tracarEletroduto(e, fase, 'QD', [], 'cx-luz-1');
  e = tracarEletroduto(e, fase, 'cx-luz-1', [], 'cx-interruptor-1');
  e = tracarEletroduto(e, fase, 'QD', [], 'cx-tomada-1');
  e = tracarEletroduto(e, fase, 'QD', [], 'cx-tomada-2');
  return e;
}

describe('modo livre', () => {
  it('a casa nao tem pedido: e modo livre; o banheiro de treino nao', () => {
    expect(ehModoLivre(fase)).toBe(true);
    expect(ehModoLivre(banheiro)).toBe(false);
    expect(nomeEtapa(criarEstado(fase), fase)).toBe('Modo livre');
    expect(nomeEtapa(criarEstado(banheiro), banheiro)).toBe('Pedido do cliente');
  });
  it('marcar pontos nao cobra pedido: so pede algum ponto', () => {
    const e = irParaEtapa(criarEstado(fase), 'marcar-pontos');
    expect(progressoEtapa(e, fase).pendencias.map((p) => p.id)).toEqual(['pontos']);
    const e2 = marcarPonto(e, fase, 'tomada', { x: 592.5, y: 30, z: 150 });
    expect(etapaAtual(concluirEtapa(e2, fase)).id).toBe('caixinhas');
  });
  it('minimos da NBR 5410 por comodo (perimetro e area)', () => {
    const sala = fase.comodos.find((c) => c.id === 'sala'); // 14,72 m², perimetro 17,43 m
    const quarto = fase.comodos.find((c) => c.id === 'quarto'); // 5,32 m², 9,43 m
    expect(minimoTug(sala, regras)).toBe(4);
    expect(minimoTug(quarto, regras)).toBe(2);
    expect(minimoTug({ tipo: 'cozinha', perimetroCm: 1400 }, regras)).toBe(4);
    expect(minimoTug({ tipo: 'cozinha', perimetroCm: 1401 }, regras)).toBe(5);
    expect(minimoTug({ tipo: 'banheiro', perimetroCm: 900 }, regras)).toBe(1);
    expect(minimoTug({ tipo: 'circulacao', areaM2: 4, perimetroCm: 900 }, regras)).toBe(1);
    expect(minimoTug({ tipo: 'circulacao', areaM2: 7, perimetroCm: 1100 }, regras)).toBe(3);
    expect(minimoLuzVA(sala, regras)).toBe(220);
    expect(minimoLuzVA(quarto, regras)).toBe(100);
    expect(minimoLuzVA({ areaM2: 10 }, regras)).toBe(160);
  });
});

describe('casa jogada nas 9 etapas (modo livre)', () => {
  it('eletrodutos ligam tudo ao quadro, inclusive o comodo em L e o quarto', () => {
    const e = irParaEtapa(obraSimples(), 'eletrodutos');
    expect(caixasDesconectadas(e, fase)).toEqual([]);
    expect(progressoEtapa(e, fase).pendencias).toEqual([]);
  });
  it('dimensiona, puxa, monta e a lampada acende no teste; minimos da norma viram aviso, nao falha', () => {
    let e = dimensionarExemplo(obraSimples(), fase, CIRCUITOS);
    e = fiosExemplo(e, fase, CIRCUITOS);
    e = modulosExemplo(irParaEtapa(e, 'modulos'), fase);
    expect(progressoEtapa(e, fase).pendencias).toEqual([]);
    e = quadroExemplo(irParaEtapa(e, 'quadro'), fase);
    expect(progressoEtapa(e, fase).pendencias).toEqual([]);
    e = irParaEtapa(e, 'testar');
    const r = resultadoDoTeste(e, fase, regras);
    expect(r.falhas).toEqual([]);
    expect(r.aprovado).toBe(true);
    const regrasAviso = r.avisos.map((a) => `${a.comodo}:${a.regra}`);
    expect(regrasAviso).toEqual(expect.arrayContaining(['sala:minimo_tug_comodo', 'sala:minimo_luz_potencia', 'quarto:minimo_luz_comodo', 'quarto:minimo_tug_comodo']));
    for (const id of [GERAL, 'C1', 'C2']) e = alternarDisjuntor(e, id, r);
    expect(efeitosDoTeste(e, fase, r).luzesAcesas).toEqual(['luz-1']);
    const av = avaliarObra(e, fase, regras, 600);
    expect(av.referencia).toBeNull();
    expect(av.pontuacao).toMatchObject({ aprovado: true, custo: null, tempo: null, modoLivre: true });
    expect(av.pontuacao.final).toBe(av.pontuacao.seguranca);
    expect(av.material.total).toBeGreaterThan(0);
  });
  it('resumo por comodo para o HUD; fora do modo livre nao ha aviso de minimo', () => {
    const e = obraSimples();
    expect(resumoComodos(e.instalacao, fase, regras).map((s) => [s.id, s.luz.tem, s.tug.tem, s.tug.min])).toEqual([['sala', 1, 1, 4], ['quarto', 0, 1, 2]]);
    expect(avisosNormaComodos(e.instalacao, banheiro, regras)).toEqual([]);
  });
});

import { salvar, carregar, chaveSave, assinaturaFase, CHAVE_SAVE, VERSAO_SAVE } from '../src/jogo/salvamento.js';
import { conferirPlanta } from '../src/jogo/conferirPlanta.js';

describe('salvamento da casa (planta + eletrica)', () => {
  const memoria = () => {
    const m = new Map();
    return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  };
  it('cada casa salva na sua chave (nao apaga o banheiro) com a assinatura da planta', () => {
    const s = memoria();
    const e = obraSimples();
    salvar(s, fase.id, { estado: e, tempoS: 42, assinatura: assinaturaFase(fase) });
    expect(chaveSave(fase.id)).toBe(`${CHAVE_SAVE}:casa-casa-l`);
    expect(s.getItem(CHAVE_SAVE)).toBeNull();
    const c = carregar(s, fase.id);
    expect(c.estado.instalacao).toEqual(e.instalacao);
    expect(c.assinaturaFase).toBe(assinaturaFase(fase));
    expect(JSON.parse(s.getItem(chaveSave(fase.id))).versao).toBe(VERSAO_SAVE);
    expect(carregar(s, banheiro.id)).toBeNull();
  });
  it('planta editada: assinatura muda; pontos fora de parede saem e eletrodutos do quadro antigo tambem', () => {
    const e = obraSimples();
    const p = projetoCasaL();
    // a perna do L encolhe (parede p4 de x=200 para x=180): o interruptor e a tomada da perna ficam no ar
    p.paredes = p.paredes.map((w) => (w.id === 'p4' ? { ...w, x1: 180, x2: 180 } : w.id === 'p5' ? { ...w, x2: 180 } : w.id === 'p3' ? { ...w, x1: 180 } : w));
    const nova = projetoParaFase(p).fase;
    expect(assinaturaFase(nova)).not.toBe(assinaturaFase(fase));
    const r = conferirPlanta(e, nova);
    expect(r.pontosRemovidos.sort()).toEqual(['interruptor-1', 'tomada-1']);
    expect(r.estado.instalacao.caixas.map((c) => c.id).sort()).toEqual(['cx-luz-1', 'cx-tomada-2']);
    expect(r.estado.instalacao.eletrodutos.every((k) => k.de !== 'cx-interruptor-1' && k.ate !== 'cx-interruptor-1')).toBe(true);
    // quadro em outro lugar: os eletrodutos que saiam dele saem
    const q = projetoCasaL();
    q.aberturas = q.aberturas.map((a) => (a.id === 'qd1' ? { ...a, centro: 150 } : a));
    const r2 = conferirPlanta(e, projetoParaFase(q).fase);
    expect(r2.pontosRemovidos).toEqual([]);
    expect(r2.eletrodutosRemovidos.length).toBe(3);
    expect(conferirPlanta(e, fase).mudou).toBe(false);
  });
});

import { modulosMinimosNoTrilho } from '../src/jogo/montagem.js';
import { criarCircuito, atualizarCircuito } from '../src/jogo/circuitos.js';

describe('quadro da casa: trilho de 12 modulos', () => {
  it('circuitos que nao cabem no trilho viram pendencia da etapa 5 (com o motivo)', () => {
    let e = irParaEtapa(obraSimples(), 'dimensionar');
    for (let i = 0; i < 11; i++) e = criarCircuito(e, 'tug');
    expect(modulosMinimosNoTrilho(e.instalacao)).toBe(11);
    expect(progressoEtapa(e, fase).pendencias.some((p) => p.id === 'trilho')).toBe(false);
    e = atualizarCircuito(e, 'C1', { temDR: true });
    expect(modulosMinimosNoTrilho(e.instalacao)).toBe(12);
    e = atualizarCircuito(e, 'C2', { temDR: true, drGeral: true });
    expect(modulosMinimosNoTrilho(e.instalacao)).toBe(14);
    expect(progressoEtapa(e, fase).pendencias.find((p) => p.id === 'trilho').texto).toMatch(/12 posições.*14/);
  });
});
