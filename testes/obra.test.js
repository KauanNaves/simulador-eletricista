import { describe, it, expect } from 'vitest';
import fase from '../fases/banheiro.json';
import { criarEstado, irParaEtapa, progressoEtapa, concluirEtapa, etapaAtual, voltarEtapa } from '../src/jogo/estado.js';
import {
  superficieEm, validarMarcacao, marcarPonto, ajustarAltura, removerPonto, pontoProximo,
  chumbarCaixa, removerCaixa, pedidoSemPonto, pontosSemCaixa,
} from '../src/jogo/obra.js';
import { marcarExemplo, chumbarExemplo, montarExemplo } from '../src/jogo/exemplo.js';

const etapa2 = () => irParaEtapa(criarEstado(fase), 'marcar-pontos');

describe('superficies (parede, laje) a partir da posicao', () => {
  it('reconhece paredes do banheiro e do corredor com a normal para dentro', () => {
    expect(superficieEm(fase, { x: 0, y: 100, z: 50 })).toMatchObject({ tipo: 'parede', comodo: 'banheiro', normal: { x: 1, y: 0, z: 0 } });
    expect(superficieEm(fase, { x: 200, y: 100, z: 50 }).normal).toEqual({ x: -1, y: 0, z: 0 });
    expect(superficieEm(fase, { x: 150, y: 100, z: 250 })).toMatchObject({ comodo: 'banheiro', normal: { x: 0, y: 0, z: -1 } });
    expect(superficieEm(fase, { x: 185, y: 120, z: 265 })).toMatchObject({ comodo: 'corredor', normal: { x: 0, y: 0, z: 1 } });
  });
  it('laje no pe-direito; ar no meio do comodo nao e superficie', () => {
    expect(superficieEm(fase, { x: 100, y: 270, z: 125 })).toMatchObject({ tipo: 'laje', comodo: 'banheiro' });
    expect(superficieEm(fase, { x: 100, y: 120, z: 125 })).toBeNull();
  });
});

describe('etapa 2: marcar pontos', () => {
  it('marca no formato do motor: comodo automatico, altura arredondada, potencia e circuito nulos', () => {
    const e = marcarPonto(etapa2(), fase, 'tomada', { x: 199.7, y: 118.6, z: 160.2 });
    expect(e.instalacao.pontos).toEqual([{
      id: 'tomada-1', tipo: 'tomada', comodo: 'banheiro', alturaCm: 119,
      posicao: { x: 200, y: 119, z: 160 }, normal: { x: -1, y: 0, z: 0 }, potenciaVA: null, circuitoId: null,
    }]);
  });
  it('interruptor pode ficar no corredor, ao lado da porta', () => {
    const e = marcarPonto(etapa2(), fase, 'interruptor', { x: 185, y: 120, z: 265 });
    expect(e.instalacao.pontos[0].comodo).toBe('corredor');
  });
  it('luz so na laje; tomada e interruptor so na parede; chuveiro so na parede do box', () => {
    expect(validarMarcacao(fase, 'luz', { x: 0, y: 200, z: 50 })).toMatch(/laje/);
    expect(validarMarcacao(fase, 'luz', { x: 100, y: 270, z: 100 })).toBeNull();
    expect(validarMarcacao(fase, 'tomada', { x: 100, y: 270, z: 100 })).toMatch(/parede/);
    expect(validarMarcacao(fase, 'chuveiro', { x: 200, y: 220, z: 50 })).toMatch(/box/);
    expect(validarMarcacao(fase, 'chuveiro', { x: 0, y: 220, z: 45 })).toBeNull();
    const e0 = etapa2();
    expect(marcarPonto(e0, fase, 'luz', { x: 0, y: 200, z: 50 })).toBe(e0);
  });
  it('nao cobra norma na marcacao: tomada a 77 cm e aceita', () => {
    expect(marcarPonto(etapa2(), fase, 'tomada', { x: 0, y: 77, z: 200 }).instalacao.pontos[0].alturaCm).toBe(77);
  });
  it('roda ajusta a altura (alturaCm e posicao.y juntos); luz nao muda', () => {
    let e = marcarPonto(etapa2(), fase, 'tomada', { x: 0, y: 118, z: 200 });
    e = ajustarAltura(e, fase, 'tomada-1', 1);
    e = ajustarAltura(e, fase, 'tomada-1', 1);
    expect(e.instalacao.pontos[0]).toMatchObject({ alturaCm: 120, posicao: { y: 120 } });
    e = ajustarAltura(e, fase, 'tomada-1', -500);
    expect(e.instalacao.pontos[0].alturaCm).toBe(5);
    const l = marcarPonto(etapa2(), fase, 'luz', { x: 100, y: 270, z: 100 });
    expect(ajustarAltura(l, fase, 'luz-1', 5)).toBe(l);
  });
  it('remove ponto (e a caixa dele); ids nao se repetem', () => {
    let e = marcarPonto(etapa2(), fase, 'tomada', { x: 0, y: 30, z: 200 });
    e = marcarPonto(e, fase, 'tomada', { x: 0, y: 30, z: 150 });
    e = chumbarCaixa(e, 'tomada-1', '4x2');
    e = removerPonto(e, 'tomada-1');
    expect(e.instalacao.pontos.map((p) => p.id)).toEqual(['tomada-2']);
    expect(e.instalacao.caixas).toEqual([]);
    e = marcarPonto(e, fase, 'tomada', { x: 0, y: 30, z: 100 });
    expect(e.instalacao.pontos.map((p) => p.id)).toEqual(['tomada-2', 'tomada-3']);
    expect(pontoProximo(e, { x: 2, y: 33, z: 101 }).id).toBe('tomada-3');
    expect(pontoProximo(e, { x: 2, y: 80, z: 101 })).toBeNull();
  });
  it('concluir so avanca quando cada item do pedido tem um ponto do tipo', () => {
    let e = marcarPonto(etapa2(), fase, 'tomada', { x: 0, y: 30, z: 200 });
    const p = progressoEtapa(e, fase);
    expect(p).toMatchObject({ feitos: 1, total: 4 });
    expect(p.pendencias.map((x) => x.id)).toEqual(['chuveiro', 'luz-teto', 'interruptor-entrada']);
    expect(concluirEtapa(e, fase)).toBe(e);
    e = marcarExemplo(etapa2(), fase);
    expect(pedidoSemPonto(e, fase)).toEqual([]);
    expect(etapaAtual(concluirEtapa(e, fase)).id).toBe('caixinhas');
  });
});

describe('etapa 3: caixinhas', () => {
  const comPontos = () => irParaEtapa(marcarExemplo(etapa2(), fase), 'caixinhas');
  it('chumba, troca o tipo mantendo o id e remove', () => {
    let e = chumbarCaixa(comPontos(), 'luz-1', '4x2');
    e = chumbarCaixa(e, 'luz-1', 'octogonal');
    expect(e.instalacao.caixas).toEqual([{ id: 'cx-luz-1', pontoId: 'luz-1', tipo: 'octogonal' }]);
    expect(chumbarCaixa(e, 'luz-1', 'redonda')).toBe(e);
    expect(chumbarCaixa(e, 'nao-existe', '4x2')).toBe(e);
    expect(removerCaixa(e, 'cx-luz-1').instalacao.caixas).toEqual([]);
  });
  it('concluir so com todas as caixas chumbadas', () => {
    const e = chumbarCaixa(comPontos(), 'luz-1', 'octogonal');
    expect(pontosSemCaixa(e)).toHaveLength(3);
    expect(concluirEtapa(e, fase)).toBe(e);
    const ok = chumbarExemplo(comPontos());
    expect(progressoEtapa(ok, fase)).toMatchObject({ feitos: 4, total: 4, pendencias: [] });
    expect(etapaAtual(concluirEtapa(ok, fase)).id).toBe('eletrodutos');
  });
  it('ponto com caixa nao muda de altura (a caixa e os eletrodutos ficariam na posicao antiga)', () => {
    const e = montarExemplo(irParaEtapa(criarEstado(fase), 'eletrodutos'), fase);
    const tomada = e.instalacao.pontos.find((p) => p.tipo === 'tomada');
    expect(ajustarAltura(voltarEtapa(voltarEtapa(e)), fase, tomada.id, 5).instalacao).toBe(e.instalacao);
    const semCaixa = removerCaixa(e, `cx-${tomada.id}`);
    expect(ajustarAltura(semCaixa, fase, tomada.id, 5).instalacao.pontos.find((p) => p.id === tomada.id).alturaCm).toBe(tomada.alturaCm + 5);
  });
  it('apagar ponto apaga a caixa e os eletrodutos dela, e so eles', () => {
    const e = montarExemplo(irParaEtapa(criarEstado(fase), 'eletrodutos'), fase);
    const cx = e.instalacao.caixas[0];
    const r = removerPonto(e, cx.pontoId);
    expect(r.instalacao.caixas.map((c) => c.id)).not.toContain(cx.id);
    expect(r.instalacao.eletrodutos.filter((k) => k.de === cx.id || k.ate === cx.id)).toEqual([]);
    expect(r.instalacao.eletrodutos).toEqual(e.instalacao.eletrodutos.filter((k) => k.de !== cx.id && k.ate !== cx.id));
    expect(r.instalacao.eletrodutos.length).toBeLessThan(e.instalacao.eletrodutos.length);
  });
  it('voltar etapa nao apaga nada', () => {
    const e = montarExemplo(irParaEtapa(criarEstado(fase), 'eletrodutos'), fase);
    const v = voltarEtapa(voltarEtapa(e));
    expect(etapaAtual(v).id).toBe('marcar-pontos');
    expect(v.instalacao).toBe(e.instalacao);
  });
});

import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { projetoCasaL } from './fixtures/casaL.js';

describe('casa: comodo em L (varios retangulos em geometria.areas)', () => {
  const casa = projetoParaFase(projetoCasaL()).fase;
  it('a sala em L tem dois retangulos e e um comodo so', () => {
    expect(casa.geometria.areas.filter((a) => a.comodo === 'sala')).toHaveLength(2);
    expect(casa.comodos.map((c) => c.id)).toEqual(['sala', 'quarto']);
  });
  it('a emenda entre os retangulos nao e parede (no trecho comum), o resto do mesmo lado e', () => {
    // z = 292.5: lado de baixo do retangulo grande; de x 7.5 a 192.5 continua a perna do L (emenda)
    expect(superficieEm(casa, { x: 100, y: 120, z: 292.5 })).toBeNull();
    expect(superficieEm(casa, { x: 300, y: 120, z: 292.5 })).toMatchObject({ tipo: 'parede', comodo: 'sala', normal: { x: 0, y: 0, z: -1 } });
    // parede da perna do L (x = 192.5) e a do fundo da perna (z = 492.5)
    expect(superficieEm(casa, { x: 192.5, y: 120, z: 400 })).toMatchObject({ comodo: 'sala', normal: { x: -1, y: 0, z: 0 } });
    expect(superficieEm(casa, { x: 60, y: 120, z: 492.5 })).toMatchObject({ comodo: 'sala', normal: { x: 0, y: 0, z: -1 } });
  });
  it('encaixa na face do retangulo certo e marca ponto em qualquer parede de qualquer comodo', () => {
    let e = irParaEtapa(criarEstado(casa), 'marcar-pontos');
    e = marcarPonto(e, casa, 'tomada', { x: 191.8, y: 30.4, z: 420 });
    e = marcarPonto(e, casa, 'tomada', { x: 593, y: 30, z: 150 });
    e = marcarPonto(e, casa, 'luz', { x: 100, y: 270, z: 400 });
    e = marcarPonto(e, casa, 'tomada', { x: 100, y: 30, z: 292.5 }); // ar (emenda): nao marca
    expect(e.instalacao.pontos.map((p) => [p.comodo, p.posicao.x, p.posicao.z])).toEqual([['sala', 192.5, 420], ['quarto', 592.5, 150], ['sala', 100, 400]]);
  });
});
