// Calculadora do caderno (rodada 18): src/jogo/calculadora.js.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import {
  criarCaderno, novaLinha, editarLinha, apagarLinha, adicionarItem, editarItem, apagarItem, aplicarFiltro, calcularLinha,
  calcularTotal, compararInstalado, fatorAgrupamento, atalhosPotencia, importarDoQuadro, circuitosDoQuadro, normalizarCaderno,
  fioMinimoDoDisjuntor, fasesPossiveis,
} from '../src/jogo/calculadora.js';
import { fase, montarLuz } from './fixtures/livreDoZero.js';

const BI = 'bi127';
const MONO = 'mono220';
const linha = (tipo, tensaoV, itens, extra = {}) => {
  let c = novaLinha(criarCaderno(), regras, tensaoV === 220 && tipo !== 'chuveiro' ? MONO : BI, { tipo, tensaoV, itens, ...extra });
  return c.linhas[0];
};

describe('calculadora: uma linha', () => {
  it('iluminação de 1000 W em 127 V: 7,9 A, 1,5 mm² e disjuntor de 10 A (curva B)', () => {
    const c = calcularLinha(linha('iluminacao', 127, [{ nome: 'Lâmpada', qtd: 10, potenciaW: 100 }]), regras);
    expect(c.potenciaW).toBe(1000);
    expect(Math.round(c.correnteA * 10) / 10).toBe(7.9);
    expect(c.fioMm2).toBe(1.5);
    expect(c.disjuntorA).toBe(10);
    expect(c.curva).toBe('B');
    expect(c.avisos).toEqual([]);
  });

  it('TUG 20 A de cozinha (3 × 600 VA + 2 × 100 VA em 127 V): 15,7 A, 2,5 mm², C16', () => {
    const l = linha('tug20', 127, [{ nome: 'TUG', qtd: 3, potenciaW: 600, atalho: 'tug600' }, { nome: 'TUG', qtd: 2, potenciaW: 100, atalho: 'tug100' }]);
    const c = calcularLinha(l, regras);
    expect(c.potenciaW).toBe(2000);
    expect(Math.round(c.correnteA * 10) / 10).toBe(15.7);
    expect(c.fioMm2).toBe(regras.secaoMinimaMm2.tug);
    expect(c.disjuntorA).toBe(16);
    expect(c.curva).toBe('C');
    expect(c.avisos).toEqual([]);
  });

  it('chuveiro 5500 W em 220 V: 25 A, 6 mm² e disjuntor de 32 A (nada no limite)', () => {
    const l = linha('chuveiro', 220, [{ atalho: 'chuveiro220', nome: 'Chuveiro', qtd: 1, potenciaW: regras.livre.cargas.chuveiroW }]);
    expect(l.fase).toBe('F1F2');
    const c = calcularLinha(l, regras);
    expect(c.correnteA).toBe(25);
    expect(c.disjuntorA).toBe(32);
    expect(c.fioMm2).toBe(6);
    // Pela norma, o C32 protege o 4 mm² (Iz 32 A), mas no limite: o guia mostra isso.
    expect(fioMinimoDoDisjuntor(regras, 32)).toEqual({ secaoMm2: 4, izA: 32, noLimite: true });
  });

  it('agrupamento: 3 circuitos no conduíte reduzem o Iz e o chuveiro pede 10 mm²', () => {
    expect(fatorAgrupamento(regras, 1)).toBe(1);
    expect(fatorAgrupamento(regras, 3)).toBe(0.7);
    expect(fatorAgrupamento(regras, 10)).toBe(0.5);
    let c = novaLinha(criarCaderno(), regras, BI, { tipo: 'chuveiro', itens: [{ nome: 'Chuveiro', qtd: 1, potenciaW: 5500 }] });
    c = editarLinha(c, regras, BI, c.linhas[0].id, { circuitosNoConduite: 3 });
    const r = calcularLinha(c.linhas[0], regras);
    expect(r.fator).toBe(0.7);
    expect(r.disjuntorA).toBe(32);
    expect(r.fioMm2).toBe(10);
    expect(r.izA).toBeCloseTo(57 * 0.7);
  });

  it('avisos: tomada de 10 A com corrente alta e TUE grande dividida', () => {
    const c = calcularLinha(linha('tug10', 127, [{ nome: 'TUG', qtd: 3, potenciaW: 600 }]), regras);
    expect(c.disjuntorA).toBe(16);
    expect(c.avisos.join(' ')).toMatch(/Tomada de 10 A/);
    const t = calcularLinha(linha('tue', 127, [{ nome: 'Forno', qtd: 2, potenciaW: 1000 }]), regras);
    expect(t.avisos.join(' ')).toMatch(/circuito só dela/);
  });
});

describe('calculadora: caderno e total', () => {
  it('soma só as linhas marcadas e os filtros rápidos marcam por tipo', () => {
    let c = novaLinha(criarCaderno(), regras, MONO, { tipo: 'iluminacao', itens: [{ nome: 'L', qtd: 5, potenciaW: 100 }] });
    c = novaLinha(c, regras, MONO, { tipo: 'tug20', itens: [{ nome: 'T', qtd: 2, potenciaW: 600 }] });
    c = novaLinha(c, regras, MONO, { tipo: 'chuveiro', itens: [{ nome: 'C', qtd: 1, potenciaW: 5500 }] });
    expect(calcularTotal(c, regras, MONO).potenciaW).toBe(500 + 1200 + 5500);
    c = editarLinha(c, regras, MONO, c.linhas[2].id, { somar: false });
    let t = calcularTotal(c, regras, MONO);
    expect(t.linhas).toBe(2);
    expect(t.potenciaW).toBe(1700);
    expect(t.correnteA).toBeCloseTo(1700 / 220);
    expect(t.geralA).toBe(10);
    expect(t.fases).toBeNull();
    c = aplicarFiltro(c, regras, 'iluminacao');
    expect(c.linhas.map((l) => l.somar)).toEqual([true, false, false]);
    expect(calcularTotal(c, regras, MONO).potenciaW).toBe(500);
    c = aplicarFiltro(c, regras, 'nenhuma');
    expect(calcularTotal(c, regras, MONO)).toMatchObject({ linhas: 0, potenciaW: 0, geralA: null });
  });

  it('bifásico: F1/F2 escolhidas pelo jogador, 220 V divide nas duas e o desequilíbrio em %', () => {
    let c = novaLinha(criarCaderno(), regras, BI, { tipo: 'tug10', fase: 'F1', itens: [{ nome: 'T', qtd: 4, potenciaW: 600 }] });
    c = novaLinha(c, regras, BI, { tipo: 'iluminacao', fase: 'F2', itens: [{ nome: 'L', qtd: 4, potenciaW: 100 }] });
    c = novaLinha(c, regras, BI, { tipo: 'chuveiro', itens: [{ nome: 'C', qtd: 1, potenciaW: 5500 }] });
    expect(fasesPossiveis(regras, BI, 127)).toEqual(['F1', 'F2']);
    let t = calcularTotal(c, regras, BI);
    expect(t.fases.F1.potenciaW).toBe(2400 + 2750);
    expect(t.fases.F2.potenciaW).toBe(400 + 2750);
    expect(t.fases.F1.correnteA).toBeCloseTo(2400 / 127 + 25);
    expect(t.correnteA).toBeCloseTo(2400 / 127 + 25);
    expect(t.desequilibrioPct).toBeCloseTo((2000 / 5150) * 100);
    expect(t.desequilibrioAlto).toBe(true);
    // Passar a iluminação para F1 e a TUG para F2 nao resolve; dividir a TUG resolve.
    c = editarLinha(c, regras, BI, c.linhas[0].id, { fase: 'F2' });
    t = calcularTotal(c, regras, BI);
    expect(t.fases.F2.potenciaW).toBe(2400 + 400 + 2750);
    expect(t.fases.F1.potenciaW).toBe(2750);
    // Tensao 220 numa linha bifasica vira F1F2; na monofasica nao existe 127.
    c = editarLinha(c, regras, BI, c.linhas[1].id, { tensaoV: 220 });
    expect(c.linhas[1].fase).toBe('F1F2');
    expect(normalizarCaderno(c, regras, MONO).linhas.map((l) => [l.tensaoV, l.fase])).toEqual([[220, 'F'], [220, 'F'], [220, 'F']]);
  });

  it('itens: atalhos com valores de regras, editar, apagar e linha apagada', () => {
    const at = atalhosPotencia(regras);
    expect(at.find((a) => a.id === 'lampada').potenciaW).toBe(regras.livre.cargas.luzW);
    expect(at.find((a) => a.id === 'tug600').potenciaW).toBe(regras.potenciaMinimaVA.tomadaAreaMolhada);
    expect(at.find((a) => a.id === 'chuveiro127').potenciaW).toBe(regras.livre.cargas.chuveiro127W);
    let c = novaLinha(criarCaderno(), regras, BI, { tipo: 'iluminacao' });
    const id = c.linhas[0].id;
    c = adicionarItem(c, regras, id, { atalho: 'lampada', qtd: 3 });
    c = adicionarItem(c, regras, id, { nome: 'Fita LED', potenciaW: 40 });
    expect(calcularLinha(c.linhas[0], regras).potenciaW).toBe(340);
    c = editarItem(c, regras, id, c.linhas[0].itens[0].id, { qtd: 5 });
    c = apagarItem(c, id, c.linhas[0].itens[1].id);
    expect(calcularLinha(c.linhas[0], regras).potenciaW).toBe(500);
    expect(apagarLinha(c, id).linhas).toEqual([]);
    // O save devolve o mesmo caderno (e ids que continuam unicos).
    const n = normalizarCaderno(JSON.parse(JSON.stringify(c)), regras, BI);
    expect(n).toEqual(c);
    expect(novaLinha(n, regras, BI).linhas.at(-1).id).not.toBe(id);
    expect(normalizarCaderno('lixo', regras, BI)).toEqual(criarCaderno());
  });
});

describe('calculadora: importar do quadro', () => {
  it('cria uma linha por disjuntor com as cargas da rede e compara com o instalado; importar de novo atualiza', () => {
    const { e, q } = montarLuz();
    const circs = circuitosDoQuadro(e, fase, regras);
    expect(circs).toHaveLength(1);
    expect(circs[0]).toMatchObject({ componenteId: q, secaoMm2: 1.5, cargas: [{ tipo: 'luz', potenciaW: 100 }] });
    let r = importarDoQuadro(criarCaderno(), regras, MONO, circs);
    expect(r).toMatchObject({ criadas: 1, atualizadas: 0 });
    const l = r.caderno.linhas[0];
    expect(l).toMatchObject({ tipo: 'iluminacao', tensaoV: 220, fase: 'F', somar: true, origem: { componenteId: q, instalado: { correnteA: 10, secaoMm2: 1.5, curva: 'C' } } });
    expect(calcularLinha(l, regras).potenciaW).toBe(100);
    const cmp = compararInstalado(l, regras);
    expect(cmp).toMatchObject({ ok: true, disjuntor: '1P C10', secaoMm2: 1.5 });
    // O jogador edita (desmarca e poe mais carga); importar de novo atualiza a mesma linha e mantem o "somar".
    let c = editarLinha(r.caderno, regras, MONO, l.id, { somar: false });
    c = adicionarItem(c, regras, l.id, { nome: 'Extra', potenciaW: 5000 });
    expect(compararInstalado(c.linhas[0], regras).ok).toBe(false);
    r = importarDoQuadro(c, regras, MONO, circs);
    expect(r).toMatchObject({ criadas: 0, atualizadas: 1 });
    expect(r.caderno.linhas).toHaveLength(1);
    expect(r.caderno.linhas[0]).toMatchObject({ id: l.id, somar: false });
    expect(calcularLinha(r.caderno.linhas[0], regras).potenciaW).toBe(100);
  });
});

import { salvarLivre, carregarLivre, VERSAO_LIVRE, criarEstadoLivre } from '../src/jogo/livre.js';
describe('calculadora: save do Livre (v8)', () => {
  const mem = () => {
    const d = new Map();
    return { getItem: (k) => d.get(k) ?? null, setItem: (k, v) => d.set(k, v), removeItem: (k) => d.delete(k), d };
  };
  it('o caderno vai junto da casa e volta igual; save v7 abre com o caderno vazio', () => {
    expect(VERSAO_LIVRE).toBe(8);
    const st = mem();
    let c = novaLinha(criarCaderno(), regras, BI, { tipo: 'tug20', itens: [{ atalho: 'tug600', nome: 'TUG', qtd: 3, potenciaW: 600 }] });
    expect(salvarLivre(st, fase.id, criarEstadoLivre(fase, { fornecimento: BI }), { barra: null, caderno: c })).toBe(true);
    const s = carregarLivre(st, fase.id);
    expect(normalizarCaderno(s.caderno, regras, BI)).toEqual(c);
    const v7 = JSON.parse([...st.d.values()][0]);
    delete v7.caderno;
    v7.versao = 7;
    st.setItem([...st.d.keys()][0], JSON.stringify(v7));
    const s7 = carregarLivre(st, fase.id);
    expect(s7.estado).toBeTruthy();
    expect(s7.caderno).toBeNull();
    expect(normalizarCaderno(s7.caderno, regras, BI)).toEqual(criarCaderno());
  });
});
