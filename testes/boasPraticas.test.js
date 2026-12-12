import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import fase from '../fases/banheiro.json';
import referencia from './fixtures/banheiro-referencia.json';
import { testarInstalacao } from '../motor/index.js';

const caixasCertas = [
  { id: 'cx-chuveiro', pontoId: 'chuveiro', tipo: '4x4' },
  { id: 'cx-tomada', pontoId: 'tomada-pia', tipo: '4x2' },
  { id: 'cx-luz', pontoId: 'luz-teto', tipo: 'octogonal' },
  { id: 'cx-int', pontoId: 'interruptor-entrada', tipo: '4x2' },
];
const comCaixas = (caixas) => ({ ...structuredClone(referencia), caixas: structuredClone(caixas) });

describe('boas praticas: caixa por tipo de ponto (avisos, nao reprova)', () => {
  it('a tabela fica em regras.json, secao boasPraticas', () => {
    expect(regras.boasPraticas.caixaPorPonto).toEqual({
      luz: ['octogonal'], tomada: ['4x2'], interruptor: ['4x2'], chuveiro: ['4x2', '4x4'],
    });
  });

  it('sem `caixas` na instalacao nao gera aviso (instalacoes antigas)', () => {
    const r = testarInstalacao(referencia, fase, regras);
    expect(r.aprovado).toBe(true);
    expect(r.avisos).toEqual([]);
  });

  it('caixas certas: nenhum aviso; chuveiro aceita 4x2 e 4x4', () => {
    expect(testarInstalacao(comCaixas(caixasCertas), fase, regras).avisos).toEqual([]);
    const c = structuredClone(caixasCertas);
    c[0].tipo = '4x2';
    expect(testarInstalacao(comCaixas(c), fase, regras).avisos).toEqual([]);
  });

  it('luz em caixa 4x2 gera aviso, mas a instalacao continua aprovada', () => {
    const c = structuredClone(caixasCertas);
    c[2].tipo = '4x2';
    const r = testarInstalacao(comCaixas(c), fase, regras);
    expect(r.aprovado).toBe(true);
    expect(r.falhas).toEqual([]);
    expect(r.avisos).toHaveLength(1);
    expect(r.avisos[0]).toMatchObject({ tipo: 'boa_pratica', regra: 'caixa_recomendada', pontoId: 'luz-teto', caixaId: 'cx-luz' });
    expect(r.avisos[0].mensagem).toContain('octogonal');
  });

  it('tomada e interruptor em 4x4 e chuveiro em octogonal geram um aviso cada', () => {
    const c = structuredClone(caixasCertas);
    c[0].tipo = 'octogonal';
    c[1].tipo = '4x4';
    c[3].tipo = '4x4';
    const r = testarInstalacao(comCaixas(c), fase, regras);
    expect(r.aprovado).toBe(true);
    expect(r.avisos.map((a) => a.pontoId).sort()).toEqual(['chuveiro', 'interruptor-entrada', 'tomada-pia']);
  });

  it('ponto sem caixa (com lista de caixas informada) gera aviso caixa_ponto', () => {
    const r = testarInstalacao(comCaixas(caixasCertas.slice(1)), fase, regras);
    expect(r.aprovado).toBe(true);
    expect(r.avisos).toEqual([expect.objectContaining({ regra: 'caixa_ponto', pontoId: 'chuveiro' })]);
  });

  it('avisos nunca entram em falhas', () => {
    const c = caixasCertas.map((x) => ({ ...x, tipo: 'octogonal' }));
    const r = testarInstalacao(comCaixas(c), fase, regras);
    expect(r.falhas.some((f) => f.tipo === 'boa_pratica')).toBe(false);
    expect(r.avisos.length).toBe(3);
  });
});
