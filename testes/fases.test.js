// Rodada 17: instalacao 127/220 V bifasica (Cemig/MG) no Livre — fasores na rede, tensao das cargas, quadro 2P,
// multimetro/testador, inspecao (2P, neutro no chuveiro 220, desequilibrio) e migracao do save (220 V monofasico).
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import {
  criarEstadoLivre, colocarComponente, energizar, energiaLivre, alternarComponente, alternarAparelho, resolverLivre, tracarEletrodutoLivre,
  definirFornecimento, fornecimentoDe, migrarLivre, carregarLivre, salvarLivre, VERSAO_LIVRE, catalogoLivre, orcamentoLivre,
} from '../src/jogo/livre.js';
import { resolverRede } from '../src/jogo/rede.js';
import { polar } from '../src/jogo/complexo.js';
import { medirTensao, testarTomada } from '../src/jogo/medicao.js';
import { bornesDaCaixa } from '../src/jogo/montagem.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { itensDoMenu } from '../src/jogo/aparelhos.js';
import { tensoesPossiveis, fasesPossiveis } from '../src/jogo/calculadora.js';
import { fase, POS, GERAL_2P, comQuadro, caboDeEntrada, colocar, fio, ligarPonta, rabichoQuadro, montarLuz, ligarTudo } from './fixtures/livreDoZero.js';

const C10 = { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 };
const C20 = { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 20 };
const C32_2P = { tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 32 };
const insp = (e) => inspecionarLivre(e, fase, regras).map((i) => i.texto);
const med = (e) => resolverLivre(e, fase, regras);
const ligar = (e, id) => energizar(alternarComponente(e, id), fase, regras);

/** Casa bifasica: quadro, geral 2P (Q1) com F1 (preto) e F2 (vermelho) do padrao; neutro direto na barra B1; terra em B2. */
function casaBi(geralA = 40) {
  let e = comQuadro(criarEstadoLivre(fase, { fornecimento: 'bi127' }));
  let geral;
  ({ estado: e, componenteId: geral } = colocarComponente(e, { ...GERAL_2P, correnteA: geralA }));
  e = tracarEletrodutoLivre(e, fase, 'PD', [], 'QD', 32);
  let f1, f2, fN, fT;
  [e, f1] = fio(e, 'padrao', 'quadro', 10, 'preto');
  [e, f2] = fio(e, 'padrao', 'quadro', 10, 'vermelho');
  [e, fN] = fio(e, 'padrao', 'quadro', 10, 'azul-claro');
  [e, fT] = fio(e, 'padrao', 'quadro', 10, 'verde-amarelo');
  e = ligarPonta(e, `${f1}@padrao`, 'mod:padrao:F');
  e = ligarPonta(e, `${f2}@padrao`, 'mod:padrao:F2');
  e = ligarPonta(e, `${fN}@padrao`, 'mod:padrao:N');
  e = ligarPonta(e, `${fT}@padrao`, 'mod:padrao:PE');
  e = ligarPonta(e, `${f1}@quadro`, `dj:${geral}:in:1`);
  e = ligarPonta(e, `${f2}@quadro`, `dj:${geral}:in:2`);
  e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro-B1:8');
  e = ligarPonta(e, `${fT}@quadro`, 'barra-terra-B2:8');
  return ligar(e, geral);
}
/** Ponto de 2 fios (F e N do modulo) num disjuntor: F na saida 1 (ou 'out'), N na fase 2 / na barra de neutro. */
function pontoEm(e, chave, pos, { componente, polo1 = 1, ff = false, neutroTambem = false, secao = 2.5 }) {
  let cx, p, q;
  [e, cx, p] = colocar(e, chave, pos);
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 25);
  ({ estado: e, componenteId: q } = colocarComponente(e, componente));
  const doisPolos = componente.polos === 2;
  if (doisPolos) {
    [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${q}:in:1`);
    [e] = rabichoQuadro(e, 'vermelho', 'dj:Q1:out:2', `dj:${q}:in:2`);
  } else [e] = rabichoQuadro(e, 'preto', `dj:Q1:out:${polo1}`, `dj:${q}:in`);
  let fF, fN;
  [e, fF] = fio(e, 'quadro', cx, secao, 'preto');
  e = ligarPonta(e, `${fF}@quadro`, doisPolos ? `dj:${q}:out:1` : `dj:${q}:out`);
  e = ligarPonta(e, `${fF}@${cx}`, `mod:${cx}:F`);
  [e, fN] = fio(e, 'quadro', cx, secao, ff ? 'vermelho' : 'azul-claro');
  e = ligarPonta(e, `${fN}@quadro`, ff ? (doisPolos ? `dj:${q}:out:2` : 'dj:Q1:out:2') : 'barra-neutro-B1:1');
  e = ligarPonta(e, `${fN}@${cx}`, `mod:${cx}:N`);
  if (neutroTambem) {
    let n2;
    [e, n2] = fio(e, 'quadro', cx, secao, 'azul-claro');
    e = ligarPonta(e, `${n2}@quadro`, 'barra-neutro-B1:2');
  }
  return { e: ligar(e, q), cx, p, q };
}

describe('rede com fasores (127/220 V)', () => {
  const fixos = { F1: 127, F2: polar(127, -120), N: 0, TERRA: 0 };
  it('F1-N = 127 V e F1-F2 = 220 V (127 x raiz de 3)', () => {
    const r = resolverRede({ fixos, condutores: [{ id: 'a', a: 'F1', b: 'X' }, { id: 'b', a: 'F2', b: 'Y' }], cargas: [{ id: 'L', a: 'X', b: 'Y', potenciaW: 5500, tensaoNominalV: 220 }] });
    expect(medirTensao(r, 'X', 'N').volts).toBeCloseTo(127, 1);
    expect(medirTensao(r, 'X', 'Y').volts).toBeCloseTo(219.97, 1);
    expect(medirTensao(r, 'X', 'F1').volts).toBeCloseTo(0);
    expect(r.cargas.L.ligada).toBe(true);
    expect(r.cargas.L.correnteA).toBeCloseTo((5500 / 220) * (219.97 / 220), 1);
  });
  it('curto F1-F2 desarma o 2P (entre fases)', () => {
    const rede = {
      fixos, condutores: [{ id: 'curto', a: 'Q:out:1', b: 'Q:out:2' }],
      chaves: [{ id: 'Q:1', a: 'F1', b: 'Q:out:1', fechada: true }, { id: 'Q:2', a: 'F2', b: 'Q:out:2', fechada: true }],
      protecoes: [{ id: 'Q', correnteA: 32, chaves: ['Q:1', 'Q:2'] }],
    };
    const r = resolverRede(rede);
    expect(r.desarmes).toMatchObject([{ protecaoId: 'Q', motivo: 'curto', entre: 'fases' }]);
  });
  it('DR: carga F1-F2 equilibrada nao desarma; fuga de uma fase para o terra desarma (soma fasorial)', () => {
    const base = (fuga) => ({
      fixos, condutores: [],
      chaves: [{ id: 'D:1', a: 'F1', b: 'D:o1', fechada: true }, { id: 'D:2', a: 'F2', b: 'D:o2', fechada: true }],
      cargas: [{ id: 'CH', a: 'D:o1', b: 'D:o2', potenciaW: 5500, tensaoNominalV: 220 }, ...(fuga ? [{ id: 'fuga', a: 'D:o2', b: 'TERRA', potenciaW: 20, tensaoNominalV: 127 }] : [])],
      protecoes: [{ id: 'DR', sensibilidadeMa: 30, chaves: ['D:1', 'D:2'] }],
    });
    expect(resolverRede(base(false)).desarmes).toEqual([]);
    expect(resolverRede(base(true)).desarmes).toMatchObject([{ protecaoId: 'DR', motivo: 'fuga' }]);
  });
  it('bivolt se ajusta (127 e 220); 127 V em 220 V = sobretensao; 220 V em 127 V = fraca (~33 %)', () => {
    const r = resolverRede({ fixos, cargas: [
      { id: 'biv127', a: 'F1', b: 'N', potenciaW: 100, tensaoNominalV: 'bivolt' }, { id: 'biv220', a: 'F1', b: 'F2', potenciaW: 100, tensaoNominalV: 'bivolt' },
      { id: 'q', a: 'F1', b: 'F2', potenciaW: 1200, tensaoNominalV: 127 }, { id: 'fr', a: 'F2', b: 'N', potenciaW: 100, tensaoNominalV: 220 },
    ] });
    expect(r.cargas.biv127).toMatchObject({ ligada: true, nominalV: 127, sobretensao: false });
    expect(r.cargas.biv220).toMatchObject({ ligada: true, nominalV: 220, sobretensao: false });
    expect(r.cargas.biv220.potenciaW).toBeCloseTo(100, 0);
    expect(r.cargas.q.sobretensao).toBe(true);
    expect(r.cargas.fr).toMatchObject({ ligada: false, fraca: true });
    expect(r.cargas.fr.brilho).toBeCloseTo((127 / 220) ** 2, 2);
  });
});

describe('Livre 127/220 V bifasico', () => {
  it('padrao com F1 e F2 (disjuntor 2P); multimetro: 127 F-N, 220 F1-F2, 0 entre fases iguais', () => {
    const e = casaBi();
    expect(fornecimentoDe(e)).toBe('bi127');
    expect(bornesDaCaixa(e, 'padrao').map((b) => b.rotulo)).toEqual(['F1', 'F2', 'N', '⏚']);
    const m = med(e);
    expect(medirTensao(m, 'dj:Q1:out:1', 'barra-neutro-B1:1').texto).toBe('127 V');
    expect(medirTensao(m, 'dj:Q1:out:2', 'barra-neutro-B1:1').texto).toBe('127 V');
    expect(medirTensao(m, 'dj:Q1:out:1', 'dj:Q1:out:2').texto).toBe('220 V');
    expect(medirTensao(m, 'dj:Q1:out:1', 'mod:padrao:F').volts).toBeCloseTo(0);
    expect(m.rede.protecoes.find((p) => p.id === 'PADRAO').chaves).toEqual(['PADRAO:1', 'PADRAO:2']);
  });

  it('lampada bivolt acende em 127 V; testador mostra 127 V na tomada', () => {
    const { e, p } = pontoEm(casaBi(), 'luz-teto', POS.luz, { componente: C10 });
    expect(energiaLivre(e, fase, regras).luzes).toEqual([p]);
    const t = pontoEm(e, 'tomada-10', POS.tomada, { componente: C20, polo1: 2 });
    const tt = testarTomada(med(t.e), t.p);
    expect(tt).toMatchObject({ id: 'sem-terra', tensaoTexto: '127 V' }); // o terra nao foi ligado nesta tomada
    expect(energiaLivre(t.e, fase, regras).tomadas[t.p].marcacaoV).toBe(127);
  });

  it('chuveiro 220 V em F1 + F2 com 2P funciona (sem aviso de 2P); neutro levado ate ele = dica', () => {
    const { e, p } = pontoEm(casaBi(), 'chuveiro', POS.chuveiro, { componente: C32_2P, ff: true, secao: 6 });
    const en = energiaLivre(e, fase, regras);
    expect(en.chuveiros[p]).toMatchObject({ ligado: true, tensaoV: 220, morno: false });
    expect(med(e).cargas[`carga:${p}`].tensaoV).toBeCloseTo(216.4, 0); // rodada 23: ~3,6 V de queda (entrada + fio)
    const t = insp(e);
    expect(t.some((x) => /protegido só numa fase/.test(x))).toBe(false);
    expect(t.some((x) => /não precisa ir até ele/.test(x))).toBe(false);
    expect(t.some((x) => /faz papel de neutro/.test(x))).toBe(false); // a F2 (vermelho) no polo 2 e no N/F do chuveiro
    const comN = pontoEm(casaBi(), 'chuveiro', POS.chuveiro, { componente: C32_2P, ff: true, neutroTambem: true, secao: 6 });
    expect(insp(comN.e).some((x) => /o neutro \(fio F\d+\) não precisa ir até ele/.test(x))).toBe(true);
  });

  it('chuveiro 220 V em F + N (127 V) fica morno; chuveiro 127 V em F + N funciona', () => {
    const morno = pontoEm(casaBi(), 'chuveiro', POS.chuveiro, { componente: { ...C32_2P, polos: 1 }, secao: 6 });
    const en = energiaLivre(morno.e, fase, regras);
    expect(en.chuveiros[morno.p]).toMatchObject({ ligado: false, morno: true });
    expect(en.avisos.some((a) => /fica morno/.test(a.texto))).toBe(true);
    const ok = pontoEm(casaBi(63), 'chuveiro-127', POS.chuveiro, { componente: { ...C32_2P, polos: 1, correnteA: 50 }, secao: 10 });
    expect(energiaLivre(ok.e, fase, regras).chuveiros[ok.p]).toMatchObject({ ligado: true, tensaoV: 127 });
    expect(med(ok.e).cargas[`carga:${ok.p}`].correnteA).toBeCloseTo(40.9, 0);
  });

  it('aparelho de 127 V em tomada de 220 V queima (para, faisca e aviso); trocar o aparelho tira o queimado', () => {
    const { e, p, cx } = pontoEm(casaBi(), 'tomada-10', POS.tomada, { componente: C32_2P, ff: true });
    expect(energiaLivre(e, fase, regras).tomadas[p].marcacaoV).toBe(220);
    let x = alternarAparelho(e, p, regras); // geladeira 127 V
    expect(x.livre.energia.aparelhos[p]).toBe('geladeira');
    x = energizar(x, fase, regras);
    expect(x.livre.energia.queimados[p]).toMatchObject({ nominalV: 127 });
    expect(x.livre.energia.ultimo).toMatchObject({ motivo: 'queima', pontoId: p, lugares: [cx] });
    const en = energiaLivre(x, fase, regras);
    expect(en.tomadas[p]).toMatchObject({ queimado: true, aparelhoNome: 'Geladeira 127 V' });
    expect(med(x).cargas[`carga:${p}`]).toBeUndefined();
    expect(en.avisos.some((a) => a.tipo === 'queima' && /Geladeira 127 V ligado em 2[012]\d V — queimou/.test(a.texto))).toBe(true);
    // Proximo aparelho (TV bivolt): funciona em 220 V.
    const tv = energizar(alternarAparelho(x, p, regras), fase, regras);
    expect(tv.livre.energia.queimados[p]).toBeUndefined();
    expect(energiaLivre(tv, fase, regras).tomadas[p]).toMatchObject({ aparelhoNome: 'TV bivolt', ligada: true, queimado: false });
  });

  it('aparelho de 220 V em 127 V fica fraco; lampada incandescente 220 V em 127 V acende com ~33 %', () => {
    let { e, p } = pontoEm(casaBi(), 'tomada-20', POS.tomada, { componente: C20 });
    for (let i = 0; i < 5; i++) e = alternarAparelho(e, p, regras); // ... ar-condicionado 220 V
    e = energizar(e, fase, regras);
    expect(energiaLivre(e, fase, regras).tomadas[p]).toMatchObject({ aparelhoNome: 'Ar-condicionado 220 V', fraco: true, ligada: false, queimado: false });
    const l = pontoEm(casaBi(), 'luz-teto-inc-220', POS.luz, { componente: C10 });
    const en = energiaLivre(l.e, fase, regras);
    expect(en.luzes).toEqual([]);
    expect(en.luzesFracas).toEqual([l.p]);
    expect(en.brilhos[l.p]).toBeCloseTo(0.33, 2);
  });

  it('inspecao: circuito 220 V F-F so com 1P avisa; desequilibrio de fases avisa', () => {
    const um = pontoEm(casaBi(), 'tomada-20', POS.tomada, { componente: C20, ff: true }); // N da tomada direto na F2
    expect(insp(um.e).some((x) => /circuito 220 V \(F1 \+ F2\) protegido só numa fase — use disjuntor 2P/.test(x))).toBe(true);
    const ch = pontoEm(casaBi(63), 'chuveiro-127', POS.chuveiro, { componente: { ...C32_2P, polos: 1, correnteA: 50 }, secao: 10 });
    expect(insp(ch.e).some((x) => /Fases desequilibradas: F1 5400 W × F2 0 W/.test(x))).toBe(true);
    // Chuveiro 220 V em F1 + F2: a carga fica dividida, sem desequilibrio.
    const ff = pontoEm(casaBi(), 'chuveiro', POS.chuveiro, { componente: C32_2P, ff: true, secao: 6 });
    expect(insp(ff.e).some((x) => /desequilibradas/.test(x))).toBe(false);
  });

  it('trocar o fornecimento reinicia a energia e solta a F2 do padrao no monofasico', () => {
    const e = casaBi();
    const m = definirFornecimento(e, 'mono220');
    expect(fornecimentoDe(m)).toBe('mono220');
    expect(m.livre.energia.componentes).toEqual({});
    expect(m.montagem.caixas.padrao.ligacoes.map((l) => l.borne)).not.toContain('mod:padrao:F2');
    expect(m.montagem.caixas.padrao.ligacoes.map((l) => l.borne)).toContain('mod:padrao:F');
  });

  it('o catalogo tem chuveiro 127/220 e o orcamento nao muda com o fornecimento', () => {
    const cat = catalogoLivre(regras);
    expect(cat.find((i) => i.id === 'ponto:chuveiro').nome).toBe('Chuveiro 220 V (5500 W)');
    expect(cat.find((i) => i.id === 'ponto:chuveiro-127').nome).toBe('Chuveiro 127 V (5400 W)');
    const e = casaBi();
    expect(orcamentoLivre(definirFornecimento(e, 'mono220'), fase, regras).total).toBe(orcamentoLivre(e, fase, regras).total);
  });
});

describe('compatibilidade 220 V monofasico', () => {
  it('sem fornecimento = 220 V mono: a luz da rodada 16 acende e o aparelho "127 V" vira 220 V', () => {
    const { e, q, pI, pL } = montarLuz();
    expect(fornecimentoDe(e)).toBe('mono220');
    const on = ligarTudo(e, q, pI);
    expect(energiaLivre(on, fase, regras).luzes).toEqual([pL]);
    expect(medirTensao(med(on), `dj:${q}:out`, 'barra-neutro-B1:1').texto).toBe('220 V');
  });

  it('save v6 abre como 220 V monofasico sem perder nada', () => {
    const { e, q, pI } = montarLuz();
    const on = ligarTudo(e, q, pI);
    const mem = new Map();
    const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
    salvarLivre(st, fase.id, on);
    const s = JSON.parse(mem.get(`simulador-eletricista:livre:${fase.id}`));
    expect(s.versao).toBe(VERSAO_LIVRE);
    delete s.estado.livre.fornecimento;
    s.versao = 6;
    expect(migrarLivre(structuredClone(s)).estado.livre.fornecimento).toBe('mono220');
    mem.set(`simulador-eletricista:livre:${fase.id}`, JSON.stringify(s));
    const lido = carregarLivre(st, fase.id).estado;
    expect(fornecimentoDe(lido)).toBe('mono220');
    expect(lido.montagem).toEqual(on.montagem);
    expect(lido.livre.fios).toEqual(on.livre.fios);
    expect(energiaLivre(lido, fase, regras).luzes).toEqual(energiaLivre(on, fase, regras).luzes);
  });
});

describe('127 V monofasico (rodada 34)', () => {
  const em127 = (e) => definirFornecimento(e, 'mono127');

  it('fase-neutro 127 V no quadro, a luz acende e o padrao tem so F, N e terra', () => {
    const { e, q, pI, pL } = montarLuz();
    const on = ligarTudo(em127(e), q, pI);
    expect(fornecimentoDe(on)).toBe('mono127');
    expect(bornesDaCaixa(on, 'padrao').map((b) => b.nome)).toEqual(['F', 'N', 'PE']);
    expect(medirTensao(med(on), `dj:${q}:out`, 'barra-neutro-B1:1').texto).toBe('127 V');
    expect(energiaLivre(on, fase, regras)).toMatchObject({ luzes: [pL], luzesFracas: [], fornecimento: 'mono127' });
  });

  it('chuveiro de 127 V esquenta; o de 220 V fica morno e a Inspecao diz por que', () => {
    const chuveiro = (chave) => {
      let e = colocarComponente(comQuadro(criarEstadoLivre(fase, { fornecimento: 'mono127' })), { ...GERAL_2P, correnteA: 63 }).estado;
      e = caboDeEntrada(e, 'Q1').e;
      return pontoEm(ligar(e, 'Q1'), chave, POS.chuveiro, { componente: { ...C32_2P, polos: 1, correnteA: 50 }, secao: 10 });
    };
    const certo = chuveiro('chuveiro-127');
    expect(energiaLivre(certo.e, fase, regras).chuveiros[certo.p]).toMatchObject({ ligado: true, morno: false, tensaoV: 127 });
    expect(insp(certo.e).some((x) => /só tem 127 V/.test(x))).toBe(false);
    const fraco = chuveiro('chuveiro');
    expect(energiaLivre(fraco.e, fase, regras).chuveiros[fraco.p]).toMatchObject({ ligado: false, morno: true });
    expect(insp(fraco.e)).toContain(`Chuveiro ${fraco.p} 220 V: fica morno, porque esta casa só tem 127 V. Use um de 127 V ou peça o fornecimento 127/220 V.`);
  });

  it('aparelhos: os de 127 V continuam 127 V e os de 220 V tambem (nao ha onde ligar)', () => {
    const itens = itensDoMenu(regras, { fornecimento: 'mono127' });
    expect(itens.find((a) => a.id === 'geladeira').tensaoV).toBe(127);
    expect(itens.find((a) => a.id === 'inducao').tensaoV).toBe(220);
  });

  it('calculadora: so 127 V e uma fase; o save volta igual', () => {
    expect(tensoesPossiveis(regras, 'mono127')).toEqual([127]);
    expect(fasesPossiveis(regras, 'mono127', 127)).toEqual(['F']);
    const mem = new Map();
    const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
    salvarLivre(st, fase.id, em127(montarLuz().e));
    expect(fornecimentoDe(carregarLivre(st, fase.id).estado)).toBe('mono127');
  });

  it('do bifasico para 127 V: a F2 do padrao sai e as outras pontas ficam', () => {
    const bornes = em127(casaBi()).montagem.caixas.padrao.ligacoes.map((l) => l.borne);
    expect(bornes).not.toContain('mod:padrao:F2');
    expect(bornes).toEqual(expect.arrayContaining(['mod:padrao:F', 'mod:padrao:N', 'mod:padrao:PE']));
  });
});
