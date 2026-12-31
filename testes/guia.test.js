// Guia e ajuda contextual do caderno (rodada 18): src/jogo/guia.js.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { paginasGuia, buscarGuia, cartaoAjuda, dadosDoItem, ajudaDoItem, TIPOS_AJUDA, textoDaPagina } from '../src/jogo/guia.js';
import { fase, montarLuz, ligarTudo, fio, ligarPonta } from './fixtures/livreDoZero.js';

const br = (v) => String(v).replace('.', ',');
// Um exemplo de dados para cada tipo mirável (o mesmo formato de dadosDoItem).
const EXEMPLOS = {
  disjuntor: { tipo: 'disjuntor', id: 'Q2', polos: 1, curva: 'C', correnteA: 16, estado: 'ligado' },
  dr: { tipo: 'dr', id: 'Q3', correnteA: 40, sensibilidadeMa: 30, estado: 'desarmado', motivo: { motivo: 'fuga', residualMa: 42 } },
  idr: { tipo: 'idr', id: 'Q4', correnteA: 20, curva: 'C', sensibilidadeMa: 30, estado: 'desligado' },
  dps: { tipo: 'dps', id: 'Q5' },
  fio: { tipo: 'fio', id: 'F3', secaoMm2: 2.5, cor: 'preto', funcao: 'fase', correnteA: 4.8 },
  tomada: { tipo: 'tomada', correnteA: 20, tensaoV: 127, aparelho: { nome: 'Ferro', potenciaW: 1000 } },
  luz: { tipo: 'luz', potenciaW: 100, nominal: 'bivolt', tensaoV: 127, ligada: true, correnteA: 0.79 },
  chuveiro: { tipo: 'chuveiro', potenciaW: 5500, tensaoV: 220, ligado: false },
  interruptor: { tipo: 'interruptor', nome: 'Interruptor simples' },
  campainha: { tipo: 'campainha' },
  conduite: { tipo: 'conduite', id: 'E1', diametroMm: 25, n: 4, fracao: 0.28, limite: 0.4, curvas: 2, graus: 180, comprimentoM: 3.4, circuitos: 2 },
  caixa: { tipo: 'caixa', nome: 'Caixa 4×2', fios: 3, rabichos: 1, emendas: 1 },
  quadro: { tipo: 'quadro', modulos: 12, componentes: 3, geral: 'Q1' },
  padrao: { tipo: 'padrao', estado: 'ligado' },
  emenda: { tipo: 'emenda', texto: 'Conector 3 vias' },
  barramento: { tipo: 'barramento', id: 'B1', tipoBarra: 'neutro', furos: 8 },
  pente: { tipo: 'pente', id: 'P1', fases: 2, polos: 4 },
  borne: { tipo: 'borne', rotulo: 'F', texto: 'fase' },
  bornes: { tipo: 'bornes', id: 'Q6', pecas: 3, ponte: true },
  repartidor: { tipo: 'repartidor', id: 'Q7' },
  trilho: { tipo: 'trilho', id: 'DIN1', curto: true, fixo: false },
};

describe('guia: ajuda (H)', () => {
  it('todo tipo de item mirável tem cartão curto (até 5 linhas) com página do guia que existe', () => {
    const paginas = new Set(paginasGuia(regras).map((p) => p.id));
    expect(Object.keys(EXEMPLOS).sort()).toEqual([...TIPOS_AJUDA].sort());
    for (const t of TIPOS_AJUDA) {
      const c = cartaoAjuda(regras, EXEMPLOS[t]);
      expect(c, t).toBeTruthy();
      expect(c.titulo.length, t).toBeGreaterThan(0);
      expect(c.linhas.length, t).toBeGreaterThan(0);
      expect(c.linhas.length, t).toBeLessThanOrEqual(5);
      expect(c.linhas.every((l) => typeof l === 'string' && l.length > 0 && !/undefined|NaN|null/.test(l)), t).toBe(true);
      expect(paginas.has(c.pagina), `${t} -> ${c.pagina}`).toBe(true);
    }
  });

  it('disjuntor: curva, IB ≤ In ≤ Iz e o fio mínimo pela tabela de regras', () => {
    const c = cartaoAjuda(regras, EXEMPLOS.disjuntor);
    const txt = c.linhas.join('\n');
    const C = regras.caderno.curvas.C;
    expect(txt).toContain('IB ≤ In ≤ Iz');
    expect(txt).toContain(`Curva C: ${C.usos}`);
    expect(txt).toContain(`de ${C.disparoMinXIn} a ${C.disparoMaxXIn}× In`);
    // C16: o menor fio com Iz >= 16 A na tabela.
    const s = Object.entries(regras.capacidadeConducaoA).map(([k, v]) => [Number(k), v]).sort((a, b) => a[0] - b[0]).find(([, v]) => v >= 16);
    expect(txt).toContain(`Fio mínimo: ${br(s[0])} mm² (Iz ${br(s[1])} A)`);
    const b = cartaoAjuda(regras, { ...EXEMPLOS.disjuntor, curva: 'B', correnteA: 32, polos: 2 }).linhas.join('\n');
    expect(b).toContain(`Curva B: ${regras.caderno.curvas.B.usos}`);
    expect(b).toContain(`Iz ${regras.capacidadeConducaoA['4']} A, no limite`);
  });

  it('números dos outros cartões batem com regras.json', () => {
    expect(cartaoAjuda(regras, EXEMPLOS.dr).linhas.join(' ')).toContain(`${regras.dr.sensibilidadeMaximaMa} mA`);
    expect(cartaoAjuda(regras, EXEMPLOS.dr).linhas.at(-1)).toMatch(/fuga.*42 mA/);
    expect(cartaoAjuda(regras, EXEMPLOS.fio).linhas.join(' ')).toContain(`de ${regras.capacidadeConducaoA['2.5']} A`);
    expect(cartaoAjuda(regras, EXEMPLOS.tomada).linhas[0]).toBe(`Aguenta até 20 A × 127 V = ${(20 * 127).toLocaleString('pt-BR')} W.`);
    const ch = cartaoAjuda(regras, EXEMPLOS.chuveiro).linhas.join(' ');
    expect(ch).toContain('I = P/V = 25 A');
    expect(ch).toContain('disjuntor B32 e fio 6 mm²');
    expect(cartaoAjuda(regras, EXEMPLOS.conduite).linhas.join(' ')).toContain(`no máximo ${regras.obraCivil.tracado.curvasMaxEntreCaixas}`);
    expect(cartaoAjuda(regras, EXEMPLOS.caixa).linhas.join(' ')).toContain(`no máximo ${regras.montagem.emendas.maxEmendasPorCaixa}`);
    expect(cartaoAjuda(regras, EXEMPLOS.padrao).titulo).toContain(`${regras.livre.padrao.disjuntorA} A`);
  });

  it('dados do jogo: disjuntor ligado, desarmado por curto (o porquê) e fio com a corrente medida', () => {
    let { e, q, pI, cxL, fF } = montarLuz();
    e = ligarTudo(e, q, pI);
    const dj = dadosDoItem(e, fase, regras, { tipo: 'componente', id: q });
    expect(dj).toMatchObject({ tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10, estado: 'ligado' });
    const f = dadosDoItem(e, fase, regras, { tipo: 'fio', id: `${fF}@quadro` });
    expect(f).toMatchObject({ tipo: 'fio', secaoMm2: 1.5, funcao: 'fase' });
    expect(f.correnteA).toBeCloseTo(9 / 220, 2);
    expect(ajudaDoItem(e, fase, regras, { tipo: 'borne', id: `dj:${q}:out` }).titulo).toContain('Disjuntor 1P C10');
    expect(dadosDoItem(e, fase, regras, { tipo: 'caixa', id: cxL })).toMatchObject({ tipo: 'luz', potenciaW: 9, ligada: true, tensaoV: 220 });
    expect(dadosDoItem(e, fase, regras, { tipo: 'quadro' })).toMatchObject({ tipo: 'quadro', geral: 'Q1' });
    expect(dadosDoItem(e, fase, regras, { tipo: 'eletroduto', id: 'E2' })).toMatchObject({ tipo: 'conduite', circuitos: 1 });
    // Curto de proposito: fase no neutro do bocal.
    let { e: e2, q: q2, pI: pI2, cxL: cx2 } = montarLuz();
    let f2;
    [e2, f2] = fio(e2, 'quadro', cx2, 1.5, 'preto');
    e2 = ligarPonta(e2, `${f2}@quadro`, `dj:${q2}:out`);
    e2 = ligarPonta(e2, `${f2}@${cx2}`, `mod:${cx2}:N`);
    e2 = ligarTudo(e2, q2, pI2);
    const c = ajudaDoItem(e2, fase, regras, { tipo: 'componente', id: q2 });
    expect(c.linhas.at(-1)).toBe('Desarmou: curto-circuito (fase com o neutro).');
    expect(e2.livre.energia.motivos[q2]).toMatchObject({ motivo: 'curto', entre: 'neutro' });
    expect(dadosDoItem(e2, fase, regras, { tipo: 'nada' })).toBeNull();
  });
});

describe('guia: páginas', () => {
  it('tem as páginas pedidas, a tabela de capacidade de regras.json e a busca sem acento', () => {
    const ps = paginasGuia(regras);
    for (const id of ['disjuntores', 'dr', 'dps', 'fios', 'tomadas', 'iluminacao', 'chuveiro', 'divisao', 'tensao']) expect(ps.some((p) => p.id === id), id).toBe(true);
    const fios = ps.find((p) => p.id === 'fios');
    const tab = fios.secoes[0].tabela.linhas;
    expect(tab).toEqual(Object.entries(regras.capacidadeConducaoA).map(([k, v]) => [Number(k), v]).sort((a, b) => a[0] - b[0]).map(([s, v]) => [`${br(s)} mm²`, `${br(v)} A`]));
    expect(fios.secoes[1].tabela.linhas.length).toBe(regras.fatorAgrupamento.tabela.length);
    const disj = textoDaPagina(ps.find((p) => p.id === 'disjuntores'));
    expect(disj).toContain(regras.disjuntoresComerciaisA.join(', '));
    expect(disj).toMatch(/chuveiro 5\.?500 W em 220 V → IB = 25 A → disjuntor 2P B32 → fio 6 mm²/);
    expect(textoDaPagina(ps.find((p) => p.id === 'divisao'))).toContain(`até ${regras.caderno.misturaLuzTomadaAteA} A`);
    expect(buscarGuia(ps, 'agrupamento').map((p) => p.id)).toContain('fios');
    expect(buscarGuia(ps, 'iluminacao').map((p) => p.id)).toContain('iluminacao');
    expect(buscarGuia(ps, '').length).toBe(ps.length);
    expect(buscarGuia(ps, 'xyzzy')).toEqual([]);
    for (const p of ps) expect(/undefined|NaN/.test(textoDaPagina(p)), p.id).toBe(false);
  });
});
