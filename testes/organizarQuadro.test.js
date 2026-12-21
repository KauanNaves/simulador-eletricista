// Rodada 19: organizar o quadro (docs/LIVRE.md, "Organizar o quadro"). Mover sem perder os fios (o id fica, as pontas
// acompanham o borne), "Organizar trilho" (compacta a esquerda), tampa cega, canaleta, "Pentear fios" e o rabicho com a
// bitola e a cor escolhidas.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import {
  colocarComponente, energiaLivre, energizar, alternarComponente, resolverLivre, moverBarramento, moverPente, colocarCanaleta, pentearFios,
  orcamentoLivre, catalogoLivre, criarRabicho, salvarLivre, carregarLivre, alternarAparelho,
} from '../src/jogo/livre.js';
import { moverComponente, organizarTrilho, colocarCega, encaixarComponente, pentesSemEncaixe, pecasDoTrilho, etiquetar, removerCega } from '../src/jogo/montagem.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { fase, POS, GERAL_2P, colocar, fio, ligarPonta, comQuadro, caboDeEntrada, montarLuz, ligarTudo, rabichoQuadro, pente, encaixarC10 } from './fixtures/livreDoZero.js';
import { tracarEletrodutoLivre } from '../src/jogo/livre.js';

const C10 = { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 };
const nos = (e) => resolverLivre(e, fase, regras).nos;
const luzes = (e) => energiaLivre(e, fase, regras).luzes;
const insp = (e) => inspecionarLivre(e, fase, regras).map((i) => i.texto);

describe('organizar o quadro (rodada 19)', () => {
  it('mover o disjuntor no trilho mantém as ligações, a etiqueta e o liga/desliga; a rede continua igual', () => {
    const { e: e0, q, pI, pL } = montarLuz({ posicaoC10: 2 });
    let e = etiquetar(ligarTudo(e0, q, pI), q, 'LUZ');
    expect(luzes(e)).toEqual([pL]);
    const antes = e.montagem.quadro.ligacoes;
    const vAntes = nos(e)[`dj:${q}:out`];
    const movido = energizar(moverComponente(e, q, 8), fase, regras);
    expect(movido).not.toBe(e);
    expect(movido.montagem.quadro.trilho.find((t) => t.componente.id === q).posicao).toBe(8);
    expect(movido.montagem.quadro.ligacoes).toEqual(antes); // as pontas acompanham o borne (mesmo id)
    expect(movido.montagem.quadro.etiquetas[q]).toBe('LUZ');
    expect(movido.livre.energia.componentes[q]).toBe('ligado');
    expect(luzes(movido)).toEqual([pL]);
    expect(nos(movido)[`dj:${q}:out`]).toBeCloseTo(vAntes, 6);
    // Nao cabe / sobrepoe: igual (o geral 2P ocupa 0 e 1).
    expect(moverComponente(e, q, 1)).toBe(e);
    expect(moverComponente(e, q, 12)).toBe(e);
  });

  it('organizar trilho compacta à esquerda na mesma ordem, sem buracos, e mantém fios, pente e a luz acesa', () => {
    let { e, q, pI, pL } = montarLuz({ posicaoC10: 4, alimentarC10: false }); // geral em 0-1, C10 (Q2) em 4
    e = encaixarC10(e, 6); // Q3
    e = colocarCega(e, 8); // T1
    e = encaixarC10(e, 10); // Q4
    e = pente(e, 3, 4); // pente nos modulos 4 a 6 (Q2 e Q3; o 5 fica sem disjuntor)
    [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${q}:in`);
    e = ligarTudo(e, q, pI);
    expect(luzes(e)).toEqual([pL]);
    const ligs = e.montagem.quadro.ligacoes;
    const org = energizar(organizarTrilho(e), fase, regras);
    expect(pecasDoTrilho(org).map((k) => [k.id, k.posicao])).toEqual([['Q1', 0], [q, 2], ['Q3', 3], ['T1', 4], ['Q4', 5]]);
    expect(org.montagem.quadro.ligacoes).toEqual(ligs);
    expect(org.montagem.quadro.pentes[0].posicao).toBe(2); // andou junto com o Q2
    expect(luzes(org)).toEqual([pL]);
    // De novo: ja esta organizado (mesmo estado).
    expect(organizarTrilho(org)).toBe(org);
  });

  it('mover o barramento leva os fios dos furos junto; fora do fundo recusa', () => {
    const { e: e0, q, pI, pL } = montarLuz();
    const e = ligarTudo(e0, q, pI);
    const ligsB1 = e.montagem.quadro.ligacoes.filter((l) => l.borne.startsWith('barra-neutro-B1:'));
    expect(ligsB1.length).toBeGreaterThan(0);
    const r = moverBarramento(e, 'B1', { x: 66, y: -182 });
    expect(r.erro).toBeUndefined();
    const m = energizar(r.estado, fase, regras);
    expect(m.montagem.quadro.barramentos.find((b) => b.id === 'B1').pos).toEqual({ x: 65, y: -180 });
    expect(m.montagem.quadro.ligacoes.filter((l) => l.borne.startsWith('barra-neutro-B1:'))).toEqual(ligsB1);
    expect(luzes(m)).toEqual([pL]);
    expect(moverBarramento(e, 'B1', { x: 64, y: 0 }).erro).toMatch(/trilho/);
    expect(moverBarramento(e, 'B1', { x: 64, y: -140 }).erro).toMatch(/Encosta/); // em cima do B2
  });

  it('pente: mover o disjuntor de baixo dele avisa o polo sem encaixe; desencaixar e reencaixar o pente', () => {
    let { e } = montarLuz({ posicaoC10: 2, alimentarC10: false });
    e = encaixarC10(e, 3); // Q3
    e = pente(e, 2, 2);
    const fora = moverComponente(e, 'Q3', 9);
    expect(pentesSemEncaixe(e, fora)).toEqual([{ penteId: 'P1', polos: [2] }]);
    expect(pentesSemEncaixe(e, e)).toEqual([]);
    const r = moverPente(e, 'P1', 6);
    expect(r.erro).toBeUndefined();
    expect(r.estado.montagem.quadro.pentes[0].posicao).toBe(6);
    expect(pentesSemEncaixe(e, r.estado)).toEqual([{ penteId: 'P1', polos: [1, 2] }]);
    expect(moverPente(e, 'P1', 11).erro).toMatch(/não cabe/);
  });

  it('tampa cega ocupa 1 módulo (o disjuntor não entra), tem preço e sai; canaleta e pentear no orçamento e na Inspeção', () => {
    let { e, q, pI } = montarLuz({ posicaoC10: 2 });
    e = ligarTudo(e, q, pI);
    const c = colocarCega(e, 5);
    expect(c.montagem.quadro.cegas).toEqual([{ id: 'T1', posicao: 5 }]);
    expect(encaixarComponente(c, C10, 5)).toBe(c);
    expect(colocarCega(c, 5)).toBe(c);
    expect(moverComponente(c, q, 5)).toBe(c);
    expect(orcamentoLivre(c, fase, regras).quadro - orcamentoLivre(e, fase, regras).quadro).toBeCloseTo(regras.livre.precos.tampaCega, 6);
    expect(removerCega(c, 'T1').montagem.quadro.cegas).toEqual([]);
    const cat = catalogoLivre(regras);
    expect(cat.find((i) => i.id === 'canaleta')).toMatchObject({ tipo: 'pecaQuadro', preco: regras.livre.precos.canaleta.preco });
    expect(cat.find((i) => i.id === 'cega')).toMatchObject({ tipo: 'pecaQuadro', preco: regras.livre.precos.tampaCega });
    // Inspecao: so dica (acabamento), nada trava.
    expect(insp(e).some((t) => /organize os fios/.test(t))).toBe(true);
    const can = colocarCanaleta(e).estado;
    expect(colocarCanaleta(can).erro).toMatch(/já tem/);
    expect(orcamentoLivre(can, fase, regras).quadro - orcamentoLivre(e, fase, regras).quadro).toBeCloseTo(regras.livre.precos.canaleta.preco, 6);
    expect(insp(can).some((t) => /Pentear fios/.test(t))).toBe(true);
    const pronto = pentearFios(can, true);
    expect(insp(pronto).some((t) => /organize|Pentear|penteados/.test(t))).toBe(false);
    expect(inspecionarLivre(e, fase, regras).filter((i) => /organize os fios/.test(i.texto)).every((i) => i.tipo === 'acabamento')).toBe(true);
    expect(pentearFios(pronto, true)).toBe(pronto);
  });

  it('save guarda tampa cega, canaleta e pentear', () => {
    let { e } = montarLuz({ posicaoC10: 2 });
    e = pentearFios(colocarCanaleta(colocarCega(e, 6)).estado, true);
    const mem = new Map();
    const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
    salvarLivre(storage, fase.id, e);
    const s = carregarLivre(storage, fase.id);
    expect(s.estado.montagem.quadro).toMatchObject({ cegas: [{ id: 'T1', posicao: 6 }], canaleta: true, penteado: true });
  });

  it('rabicho com a cor e a bitola escolhidas: 2,5 mm² vermelho; a rede usa a bitola (2,5 esquenta no chuveiro, 10 não)', () => {
    const r0 = criarRabicho(comQuadro(), fase, regras, { secaoMm2: 2.5, cor: 'vermelho' }, 'quadro', 15);
    expect(r0.estado.livre.fios.at(-1)).toMatchObject({ id: r0.fioId, secaoMm2: 2.5, cor: 'vermelho', rabicho: true, comprimentoCm: 15 });
    const montar = (secaoRabicho) => {
      let e = comQuadro();
      let cx, p, q, fF, fN, rab;
      e = colocarComponente(e, GERAL_2P).estado;
      e = caboDeEntrada(e, 'Q1').e;
      [e, cx, p] = colocar(e, 'chuveiro', POS.chuveiro);
      e = tracarEletrodutoLivre(e, fase, 'QD', [{ x: 45, y: 270, z: 60 }], cx, 32);
      ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 40 }));
      [e, rab] = rabichoQuadro(e, 'vermelho', 'dj:Q1:out:1', `dj:${q}:in`, secaoRabicho);
      [e, fF] = fio(e, 'quadro', cx, 10, 'preto');
      [e, fN] = fio(e, 'quadro', cx, 10, 'azul-claro');
      e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
      e = ligarPonta(e, `${fF}@${cx}`, `mod:${cx}:F`);
      e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro-B1:1');
      e = ligarPonta(e, `${fN}@${cx}`, `mod:${cx}:N`);
      return { e: energizar(alternarComponente(alternarComponente(e, 'Q1'), q), fase, regras), p, rab };
    };
    const fino = montar(2.5);
    const en = energiaLivre(fino.e, fase, regras);
    expect(en.chuveiros[fino.p]).toMatchObject({ ligado: true });
    expect(en.fiosQuentes).toContain(fino.rab);
    expect(en.avisos.some((a) => a.tipo === 'aquecimento' && a.texto.startsWith(`Rabicho ${fino.rab} (2,5 mm²)`))).toBe(true);
    const grosso = montar(10);
    expect(energiaLivre(grosso.e, fase, regras).fiosQuentes).not.toContain(grosso.rab);
    expect(energiaLivre(alternarAparelho(fino.e, fino.p), fase, regras).fiosQuentes).toEqual([]);
  });
});
