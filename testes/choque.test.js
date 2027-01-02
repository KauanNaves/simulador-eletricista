// Rodada 35: levar choque (src/jogo/choque.js) — corrente pelo corpo, DR, calcado, chuveiro sem terra e o que isola.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { levarChoque, resistenciaCorpo, pontosDeToque } from '../src/jogo/choque.js';
import { criarEstadoLivre, colocarComponente, energizar, alternarComponente, alternarAparelho, estadoComponente, tracarEletrodutoLivre, resolverLivre, catalogoLivre } from '../src/jogo/livre.js';
import { fecharTampa } from '../src/jogo/montagem.js';
import { plugarAparelho } from '../src/jogo/aparelhos.js';
import { ajudaDoItem } from '../src/jogo/guia.js';
import { fase, POS, GERAL_2P, comQuadro, caboDeEntrada, colocar, fio, ligarPonta, rabichoQuadro } from './fixtures/livreDoZero.js';

const DR = { tipo: 'dr', correnteA: 40, sensibilidadeMa: 30 };
const DDR = { tipo: 'idr', correnteA: 20, curva: 'C', sensibilidadeMa: 30 };
const ligar = (e, ...ids) => ids.reduce((s, id) => energizar(alternarComponente(s, id), fase, regras), e);
const choque = (e, item, condicao) => levarChoque(e, fase, regras, item, condicao);

/** Um ponto (tomada ou chuveiro) em 220 V monofasico: geral C40 e um disjuntor, ou DDR, so dele. */
function casa(chave = 'tomada-20', { dr = false, terra = true } = {}) {
  let e = comQuadro(criarEstadoLivre(fase, { fornecimento: 'mono220' }));
  let cx, p, q, fF, fN, fT;
  e = colocarComponente(e, GERAL_2P).estado;
  e = caboDeEntrada(e, 'Q1').e;
  [e, cx, p] = colocar(e, chave, chave === 'chuveiro' ? POS.chuveiro : POS.tomada);
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 32);
  ({ estado: e, componenteId: q } = colocarComponente(e, dr ? DDR : { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 20 }));
  const [inF, outF] = dr ? [`dj:${q}:in:1`, `dj:${q}:out:1`] : [`dj:${q}:in`, `dj:${q}:out`];
  [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', inF, 10);
  if (dr) [e] = rabichoQuadro(e, 'azul-claro', 'barra-neutro-B1:2', `dj:${q}:in:2`, 10);
  [e, fF] = fio(e, 'quadro', cx, 2.5, 'preto');
  [e, fN] = fio(e, 'quadro', cx, 2.5, 'azul-claro');
  e = ligarPonta(e, `${fF}@quadro`, outF);
  e = ligarPonta(e, `${fN}@quadro`, dr ? `dj:${q}:out:2` : 'barra-neutro-B1:1');
  e = ligarPonta(e, `${fF}@${cx}`, `mod:${cx}:F`);
  e = ligarPonta(e, `${fN}@${cx}`, `mod:${cx}:N`);
  if (terra) {
    [e, fT] = fio(e, 'quadro', cx, 2.5, 'verde-amarelo');
    e = ligarPonta(e, `${fT}@quadro`, 'barra-terra-B2:1');
    e = ligarPonta(e, `${fT}@${cx}`, `mod:${cx}:PE`);
  }
  e = ligar(e, 'Q1', q);
  expect(estadoComponente(e, q)).toBe('ligado');
  return { e, cx, p, q, fF, item: { tipo: 'caixa', id: cx } };
}

describe('corpo na rede', () => {
  it('a resistencia do corpo cai com a tensao e com a pele molhada', () => {
    expect(resistenciaCorpo(10, regras)).toBe(3250);
    expect(resistenciaCorpo(112.5, regras)).toBeCloseTo(1637.5, 1);
    expect(resistenciaCorpo(400, regras)).toBe(1225);
    expect(resistenciaCorpo(125, regras, 'molhado')).toBeCloseTo(1550 * 0.65, 5);
  });
  it('220 V descalço sem DR: apaga e nenhum disjuntor cai; molhado passa mais; de bota so formiga', () => {
    const { e, item, q } = casa();
    const { estado, resultado: r } = choque(e, item, 'descalco');
    expect(r).toMatchObject({ nivel: 'apaga', temDr: false, drs: [] });
    expect(r.tensaoV).toBeCloseTo(220, 0);
    // A conta fecha: I = V / (corpo + piso), com o corpo na tensao que ficou nele.
    const corpo = (r.tensaoV * 1000) / r.correnteMa - 1000;
    expect(corpo).toBeCloseTo(resistenciaCorpo((r.correnteMa / 1000) * corpo, regras), 0);
    expect(r.correnteMa).toBeGreaterThan(75);
    expect(r.correnteMa).toBeLessThan(95);
    expect(estado).toBe(e);
    expect(estadoComponente(estado, q)).toBe('ligado');
    expect(r.texto.porque).toMatch(/não tem DR.*disjuntor não desarma/);
    expect(choque(e, item, 'molhado').resultado.correnteMa).toBeGreaterThan(r.correnteMa * 1.8);
    expect(choque(e, item, 'bota').resultado).toMatchObject({ nivel: 'formiga' });
    expect(choque(e, item, 'bota').resultado.texto.detalhe).toMatch(/A bota segurou/);
  });
  it('com DR de 30 mA: desarma na hora, fica o motivo na ajuda e o ponto fica sem tensao', () => {
    const { e, item, q, cx } = casa('tomada-20', { dr: true });
    const { estado, resultado: r } = choque(e, item, 'descalco');
    expect(r).toMatchObject({ nivel: 'dr', drs: [{ id: q, tempoS: 0.15 }] });
    expect(estadoComponente(estado, q)).toBe('desarmado');
    expect(estadoComponente(estado, 'Q1')).toBe('ligado');
    expect(estado.livre.energia.eventos).toBe((e.livre.energia.eventos ?? 0) + 1);
    expect(resolverLivre(estado, fase, regras).nos[`mod:${cx}:F`]).toBeNull();
    expect(JSON.stringify(ajudaDoItem(estado, fase, regras, { tipo: 'componente', id: q }))).toMatch(/você levou um choque/);
    expect(choque(estado, item, 'descalco').resultado).toMatchObject({ nivel: 'nada', drs: [] });
    // Rearma normal: o corpo nao ficou na rede.
    expect(estadoComponente(ligar(estado, q), q)).toBe('ligado');
    // De bota passa pouco: o DR nem ve.
    expect(choque(e, item, 'bota').estado).toBe(e);
  });
  it('ponto antes do DR: ele nao protege', () => {
    const { e, q } = casa('tomada-20', { dr: true });
    const r = choque(e, { tipo: 'componente', id: 'Q1' }, 'descalco');
    expect(r.resultado).toMatchObject({ nivel: 'apaga', temDr: true, drs: [] });
    expect(r.resultado.texto.porque).toMatch(/antes dele ou fora dele/);
    expect(estadoComponente(r.estado, q)).toBe('ligado');
    expect(choque(e, { tipo: 'padrao' }, 'descalco').resultado.nivel).toBe('apaga');
  });
  it('127 V: descalço ainda apaga sem DR', () => {
    let e = comQuadro(criarEstadoLivre(fase, { fornecimento: 'bi127' }));
    const r = choque(e, { tipo: 'padrao' }, 'descalco').resultado;
    expect(r.tensaoV).toBeCloseTo(127, 0);
    expect(r.nivel).toBe('apaga');
    expect(r.correnteMa).toBeGreaterThan(38);
    expect(r.correnteMa).toBeLessThan(50);
  });
});

describe('onde a mao encosta', () => {
  it('chuveiro ligado sem terra formiga no registro; com terra, nada', () => {
    const sem = casa('chuveiro', { terra: false });
    const ligado = (k) => energizar(alternarAparelho(k.e, k.p), fase, regras);
    const s = ligado(sem);
    const on = resolverLivre(s, fase, regras).cargas[`carga:${sem.p}`]?.correnteA > 0 ? s : sem.e;
    const r = choque(on, sem.item, 'molhado').resultado;
    expect(r.nivel).toBe('formiga');
    expect(r.texto.detalhe).toMatch(/falta o fio terra no chuveiro/);
    const com = casa('chuveiro');
    const c = ligado(com);
    const onC = resolverLivre(c, fase, regras).cargas[`carga:${com.p}`]?.correnteA > 0 ? c : com.e;
    expect(choque(onC, com.item, 'molhado').resultado.nivel).toBe('nada');
  });
  it('disjuntor desligado: sem tensao', () => {
    const { e, item, q } = casa();
    expect(choque(ligar(e, q), item, 'molhado').resultado).toMatchObject({ nivel: 'nada', tensaoV: 0 });
  });
  it('fio encapado, tampa fechada e aparelho de plugue sem terra isolam; carcaca aterrada nao da choque', () => {
    const { e, p, item, fF } = casa();
    const isolado = (s, i) => choque(s, i, 'molhado').resultado.nivel;
    let solto, f;
    [solto, f] = fio(e, 'quadro', item.id, 2.5, 'preto');
    expect(isolado(solto, { tipo: 'fio', id: `${f}@quadro` })).toBe('isolado');
    expect(isolado(e, { tipo: 'fio', id: `${fF}@quadro` })).toBe('apaga');
    expect(isolado(fecharTampa(e), { tipo: 'quadro' })).toBe('isolado');
    expect(isolado(fecharTampa(e), { tipo: 'componente', id: 'Q1' })).toBe('isolado');
    expect(isolado(e, { tipo: 'eletroduto', id: 'E1' })).toBe('isolado');
    expect(isolado(plugarAparelho(e, p, 'tv', regras).estado, item)).toBe('isolado');
    const geladeira = energizar(plugarAparelho(e, p, 'geladeira', regras).estado, fase, regras);
    expect(pontosDeToque(geladeira, regras, item).pontos[0].em).toMatch(/carcaça do aparelho \(geladeira/);
    expect(isolado(geladeira, item)).toBe('nada');
  });
  it('o Material traz as tres formas de encostar', () => {
    expect(catalogoLivre(regras).filter((i) => i.grupo === 'Levar choque').map((i) => i.dados.condicao)).toEqual(['descalco', 'molhado', 'bota']);
  });
});
