// Rodada 33: a Inspecao do Livre. Ligacao certa nao gera problema; luz que falha diz o motivo e o conserto.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { fase, POS, GERAL_2P, colocar, fio, ligarPonta, comQuadro, caboDeEntrada, montarLuz, ligarTudo, rabichoQuadro } from './fixtures/livreDoZero.js';
import {
  criarEstadoLivre, colocarComponente, colocarBarramento, tracarEletrodutoLivre, alternarComponente, alternarInterruptorLivre, energizar, energiaLivre,
  circuitosLivres, criarRabicho,
} from '../src/jogo/livre.js';
import { colocarEmenda, desligar, emendasDe } from '../src/jogo/montagem.js';
import { inspecionarLivre, paraCorrigir, rotularInspecao } from '../src/jogo/inspecaoLivre.js';
import { minimoTomadasVA } from '../src/jogo/normaComodos.js';
import { etiquetarItem } from '../src/jogo/etiquetas.js';

const insp = (e, f = fase) => inspecionarLivre(e, f, regras);
const graves = (e, f) => paraCorrigir(insp(e, f)).map((i) => i.texto);
const DR = { tipo: 'dr', correnteA: 40, sensibilidadeMa: 30 };
const DJ = (correnteA, polos = 1) => ({ tipo: 'disjuntor', polos, curva: 'C', correnteA });
const POS_INT2 = { x: 0, y: 120, z: 200 }, POS_INT3 = { x: 200, y: 120, z: 80 };

/** Quadro com geral, DR (saida N na barra B3) e o cabo de entrada; { e, dr }. */
function comDR() {
  let e = colocarComponente(comQuadro(), GERAL_2P).estado;
  e = caboDeEntrada(e, 'Q1').e;
  const b = colocarBarramento(e, { tipo: 'neutro', furos: 8 }, { x: 64, y: -170 });
  expect(b.erro).toBeUndefined();
  e = colocarComponente(b.estado, DR).estado;
  [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', 'dj:Q2:in:1', 10);
  [e] = rabichoQuadro(e, 'azul-claro', 'barra-neutro-B1:7', 'dj:Q2:in:2', 10);
  [e] = rabichoQuadro(e, 'azul-claro', 'dj:Q2:out:2', 'barra-neutro-B3:8', 10);
  return e;
}
/** Disjuntor alimentado pelo DR (ou pelo geral). */
function disjuntor(e, correnteA, de = 'dj:Q2:out:1') {
  const r = colocarComponente(e, DJ(correnteA));
  return [rabichoQuadro(r.estado, 'preto', de, `dj:${r.componenteId}:in`, 6)[0], r.componenteId];
}
const conector = (e, cx) => {
  const n = colocarEmenda(e, cx, 'conector', 3);
  return [n, `em:${cx}:${emendasDe(n, cx).at(-1).id}`];
};
function rabicho(e, cx, cor, secaoMm2, a, b) {
  const r = criarRabicho(e, fase, regras, { secaoMm2, cor }, cx, 15);
  expect(r.erro).toBeUndefined();
  return ligarPonta(ligarPonta(r.estado, `${r.fioId}@${cx}#1`, a), `${r.fioId}@${cx}#2`, b);
}
function passar(e, de, ate, secao, cor, a, b) {
  let f;
  [e, f] = fio(e, de, ate, secao, cor);
  if (a) e = ligarPonta(e, `${f}@${de}`, a);
  if (b) e = ligarPonta(e, `${f}@${ate}`, b);
  return [e, f];
}

/** Luz e tomada em circuitos diferentes, com as emendas dos dois na octogonal. neutroDividido: um neutro so para os dois. */
function doisCircuitosNaOctogonal({ neutroDividido = false } = {}) {
  let e = comDR(), luz, tug, cxL, cxI, cxT, emF, emTF, emTN, emTT, emN;
  [e, luz] = disjuntor(e, 10);
  [e, tug] = disjuntor(e, 20);
  [e, cxL] = colocar(e, 'luz-teto', POS.luz);
  [e, cxI] = colocar(e, 'interruptor-simples', POS.int);
  [e, cxT] = colocar(e, 'tomada-20', POS.tomada);
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cxL, 32);
  e = tracarEletrodutoLivre(e, fase, cxL, [], cxI, 25);
  e = tracarEletrodutoLivre(e, fase, cxL, [], cxT, 25);
  [e, emF] = conector(e, cxL);
  [e, emN] = conector(e, cxL);
  [e, emTF] = conector(e, cxL);
  [e, emTT] = conector(e, cxL);
  if (!neutroDividido) [e, emTN] = conector(e, cxL);
  [e] = passar(e, 'quadro', cxL, 1.5, 'preto', `dj:${luz}:out`, `${emF}:1`);
  [e] = passar(e, cxL, cxI, 1.5, 'preto', `${emF}:2`, `mod:${cxI}:L`);
  [e] = passar(e, cxI, cxL, 1.5, 'branco', `mod:${cxI}:R`, `mod:${cxL}:F`);
  [e] = passar(e, 'quadro', cxL, neutroDividido ? 2.5 : 1.5, 'azul-claro', 'barra-neutro-B3:1', `${emN}:1`);
  e = rabicho(e, cxL, 'azul-claro', 1.5, `${emN}:2`, `mod:${cxL}:N`);
  [e] = passar(e, 'quadro', cxL, 2.5, 'preto', `dj:${tug}:out`, `${emTF}:1`);
  [e] = passar(e, cxL, cxT, 2.5, 'preto', `${emTF}:2`, `mod:${cxT}:F`);
  if (!neutroDividido) [e] = passar(e, 'quadro', cxL, 2.5, 'azul-claro', 'barra-neutro-B3:2', `${emTN}:1`);
  [e] = passar(e, cxL, cxT, 2.5, 'azul-claro', neutroDividido ? `${emN}:3` : `${emTN}:2`, `mod:${cxT}:N`);
  [e] = passar(e, 'quadro', cxL, 2.5, 'verde-amarelo', 'barra-terra-B2:1', `${emTT}:1`);
  [e] = passar(e, cxL, cxT, 2.5, 'verde-amarelo', `${emTT}:2`, `mod:${cxT}:PE`);
  for (const q of ['Q1', 'Q2', luz, tug]) e = alternarComponente(e, q);
  return { e: energizar(e, fase, regras), luz, tug, cxL, cxI, cxT };
}

/** Luz com paralelo (I1), intermediario (I2) e paralelo (I3). bornes: onde cada par de travessas entra. */
function tresPontos({ c1 = 'C', r1 = ['R1', 'R2'], a = ['A1', 'A2'], b = ['B1', 'B2'], semRetorno = false } = {}) {
  let e = comDR(), q, cxL, i1, i2, i3, f;
  [e, q] = disjuntor(e, 10);
  [e, cxL] = colocar(e, 'luz-teto', POS.luz);
  [e, i1] = colocar(e, 'interruptor-paralelo', POS.int);
  [e, i2] = colocar(e, 'interruptor-intermediario', POS_INT2);
  [e, i3] = colocar(e, 'interruptor-paralelo', POS_INT3);
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cxL, 32);
  for (const cx of [i1, i2, i3]) e = tracarEletrodutoLivre(e, fase, cxL, [], cx, 25);
  [e] = passar(e, 'quadro', i1, 1.5, 'preto', `dj:${q}:out`, `mod:${i1}:${c1}`);
  for (const k of [0, 1]) [e] = passar(e, i1, i2, 1.5, 'branco', `mod:${i1}:${r1[k]}`, `mod:${i2}:${a[k]}`);
  for (const k of [0, 1]) [e] = passar(e, i2, i3, 1.5, 'branco', `mod:${i2}:${b[k]}`, `mod:${i3}:R${k + 1}`);
  [e, f] = passar(e, i3, cxL, 1.5, 'vermelho', `mod:${i3}:C`, semRetorno ? null : `mod:${cxL}:F`);
  [e] = passar(e, 'quadro', cxL, 1.5, 'azul-claro', 'barra-neutro-B3:1', `mod:${cxL}:N`);
  for (const c of ['Q1', 'Q2', q]) e = alternarComponente(e, c);
  return { e: energizar(e, fase, regras), ints: [i1, i2, i3].map((x) => x.slice(3)), luz: cxL.slice(3), q, fR: f };
}

describe('Inspecao: ligacao certa nao vira problema', () => {
  it('dois circuitos com emendas na mesma octogonal continuam separados', () => {
    const { e, luz, tug, cxL, cxI, cxT } = doisCircuitosNaOctogonal();
    const cs = Object.fromEntries(circuitosLivres(e, fase, regras).map((c) => [c.componenteId, c]));
    expect(cs[luz].pontos.sort()).toEqual([cxI, cxL].map((x) => x.slice(3)).sort());
    expect(cs[tug].pontos).toEqual([cxT.slice(3)]);
    expect(cs[luz]).toMatchObject({ secaoMinMm2: 1.5, cargaW: 9 });
    expect(cs[tug]).toMatchObject({ secaoMinMm2: 2.5, cargaW: 600 });
    expect(graves(e)).toEqual([]);
  });

  it('nao diz mais "previsto 0 VA" nos comodos', () => {
    expect(insp(doisCircuitosNaOctogonal().e).some((i) => /0 VA/.test(i.texto))).toBe(false);
  });

  it('tomada 220 V do bifasico (F1 + F2) nao e tomada invertida', () => {
    let e = comQuadro(criarEstadoLivre(fase, { fornecimento: 'bi127' })), cx, q;
    e = colocarComponente(e, GERAL_2P).estado;
    e = tracarEletrodutoLivre(e, fase, 'PD', [], 'QD', 32);
    [e] = passar(e, 'padrao', 'quadro', 10, 'preto', 'mod:padrao:F', 'dj:Q1:in:1');
    [e] = passar(e, 'padrao', 'quadro', 10, 'vermelho', 'mod:padrao:F2', 'dj:Q1:in:2');
    [e] = passar(e, 'padrao', 'quadro', 10, 'verde-amarelo', 'mod:padrao:PE', 'barra-terra-B2:8');
    ({ estado: e, componenteId: q } = colocarComponente(e, DJ(16, 2)));
    [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${q}:in:1`);
    [e] = rabichoQuadro(e, 'vermelho', 'dj:Q1:out:2', `dj:${q}:in:2`);
    [e, cx] = colocar(e, 'tomada-20', POS.tomada);
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 25);
    [e] = passar(e, 'quadro', cx, 2.5, 'preto', `dj:${q}:out:1`, `mod:${cx}:F`);
    [e] = passar(e, 'quadro', cx, 2.5, 'vermelho', `dj:${q}:out:2`, `mod:${cx}:N`);
    [e] = passar(e, 'quadro', cx, 2.5, 'verde-amarelo', 'barra-terra-B2:1', `mod:${cx}:PE`);
    expect(insp(e).some((i) => /invertid/.test(i.texto))).toBe(false);
  });

  it('carga das tomadas: 600 VA nas tres primeiras de cozinha, servico e banheiro; 100 VA nas demais', () => {
    const comodos = [{ id: 'c', tipo: 'cozinha' }, { id: 'q', tipo: 'quarto' }];
    const pontos = [...Array(4)].map((_, i) => ({ id: `c${i}`, comodo: 'c' })).concat([...Array(7)].map((_, i) => ({ id: `q${i}`, comodo: 'q' })));
    const va = minimoTomadasVA(pontos, comodos, regras);
    expect(pontos.slice(0, 4).map((p) => va.get(p.id))).toEqual([600, 600, 600, 100]);
    expect(pontos.slice(4).reduce((s, p) => s + va.get(p.id), 0)).toBe(700);
  });
});

describe('Inspecao: por que a luz nao acende', () => {
  const luzes = (e) => insp(e).filter((i) => i.tipo === 'luz').map((i) => i.texto);
  const acesa = (e) => energiaLivre(e, fase, regras).luzes.length > 0;

  it('paralelo + intermediario + paralelo certo: qualquer tecla muda a luz e nada e apontado', () => {
    const { e, ints } = tresPontos();
    for (const p of ints) expect(acesa(energizar(alternarInterruptorLivre(e, p), fase, regras))).toBe(!acesa(e));
    expect(luzes(e)).toEqual([]);
    expect(graves(e)).toEqual([]);
  });

  it('intermediario com os pares trocados: so acende as vezes, e diz quais fios trocar', () => {
    const { e, luz, ints } = tresPontos({ a: ['A1', 'B1'], b: ['A2', 'B2'] });
    const [t] = luzes(e);
    expect(t).toContain(luz);
    expect(t).toMatch(/só acende em 2 das 8 posições/);
    expect(t).toContain(`No intermediário ${ints[1]}, troque de lugar os fios dos bornes A2 e B1`);
  });

  it('comum do paralelo trocado: diz para trocar o C', () => {
    const { e, ints } = tresPontos({ c1: 'R1', r1: ['C', 'R2'] });
    expect(luzes(e)[0]).toContain(`No paralelo ${ints[0]}, troque de lugar os fios dos bornes C e 1`);
  });

  it('retorno solto na caixa da luz: diz o fio', () => {
    const { e, fR } = tresPontos({ semRetorno: true });
    expect(luzes(e)[0]).toMatch(new RegExp(`borne do centro do bocal está sem fio e o fio ${fR} \\(vermelho\\) está solto ao lado`));
    expect(insp(e).some((i) => /não chega fio de nenhum disjuntor/.test(i.texto))).toBe(false);
  });

  it('fase solta no interruptor simples: diz o fio e a caixa', () => {
    const { e, fF, cxI } = montarLuz();
    const t = luzes(desligar(e, `${fF}@${cxI}`))[0];
    expect(t).toMatch(/não acende em nenhuma posição/);
    expect(t).toContain(`fio ${fF} (preto) está solto`);
  });

  it('fase direto no bocal: fica sempre acesa', () => {
    const { e, cxL, fR, fF, cxI, q } = montarLuz();
    let x = desligar(desligar(e, `${fR}@${cxL}`), `${fF}@${cxI}`);
    [x] = passar(x, 'quadro', cxL, 1.5, 'preto', `dj:${q}:out`, `mod:${cxL}:F`);
    expect(luzes(x)[0]).toMatch(/fica sempre acesa/);
  });

  it('certa, mas com disjuntor desligado: avisa sem contar como problema', () => {
    const { e, q, pI } = montarLuz();
    const agora = (x) => insp(x).filter((i) => i.tipo === 'agora').map((i) => i.texto);
    expect(agora(e)[0]).toMatch(new RegExp(`desligados: geral Q1 e disjuntor ${q}`));
    expect(agora(ligarTudo(e, q, pI))).toEqual([]);
    expect(paraCorrigir(insp(e)).some((i) => i.tipo === 'agora')).toBe(false);
  });
});

describe('Inspecao: neutro e DR', () => {
  it('fase do geral com o neutro na barra do DR: diz por que o DR desarma', () => {
    let e = comDR(), q, cxL, cxI;
    [e, q] = disjuntor(e, 10, 'dj:Q1:out:1');
    [e, cxI] = colocar(e, 'interruptor-simples', POS.int);
    [e, cxL] = colocar(e, 'luz-teto', POS.luz);
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cxL, 25);
    e = tracarEletrodutoLivre(e, fase, cxL, [], cxI, 25);
    [e] = passar(e, 'quadro', cxI, 1.5, 'preto', `dj:${q}:out`, `mod:${cxI}:L`);
    [e] = passar(e, cxI, cxL, 1.5, 'branco', `mod:${cxI}:R`, `mod:${cxL}:F`);
    [e] = passar(e, 'quadro', cxL, 1.5, 'azul-claro', 'barra-neutro-B3:1', `mod:${cxL}:N`);
    expect(graves(e).some((t) => t.includes(`o neutro do circuito do ${q}`) && /está na barra que sai do DR Q2/.test(t))).toBe(true);
  });

  it('um neutro para dois circuitos: fora da norma, sem misturar os pontos deles', () => {
    const { e, luz, tug, cxT } = doisCircuitosNaOctogonal({ neutroDividido: true });
    expect(graves(e)).toHaveLength(1);
    expect(graves(e)[0]).toMatch(new RegExp(`mesmo neutro .* serve ao ${luz} e ao ${tug}`));
    expect(circuitosLivres(e, fase, regras).find((c) => c.componenteId === tug).pontos).toEqual([cxT.slice(3)]);
  });

  it('DR: cozinha pede na tomada, nao na luz do teto', () => {
    const cozinha = { ...fase, box: undefined, comodos: fase.comodos.map((c) => (c.id === 'banheiro' ? { ...c, nome: 'Cozinha', tipo: 'cozinha', areaMolhada: false } : c)) };
    const semDR = (e) => graves(e, cozinha).filter((t) => /sem DR/.test(t));
    expect(semDR(montarLuz().e)).toEqual([]);
    let e = colocarComponente(comQuadro(), GERAL_2P).estado, q, cx;
    e = caboDeEntrada(e, 'Q1').e;
    [e, q] = disjuntor(e, 20, 'dj:Q1:out:1');
    [e, cx] = colocar(e, 'tomada-20', POS.tomada);
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 25);
    [e] = passar(e, 'quadro', cx, 2.5, 'preto', `dj:${q}:out`, `mod:${cx}:F`);
    expect(semDR(e)).toEqual([`${q} (C20 A) tem ponto em cozinha sem DR — exigido pela NBR 5410.`]);
  });
});

describe('Inspecao: o que a tela mostra', () => {
  it('usa a etiqueta da caixa e do disjuntor no lugar do id, e diz o comodo', () => {
    let { e, ints, luz, q } = tresPontos({ a: ['A1', 'B1'], b: ['A2', 'B2'] });
    e = etiquetarItem(e, { tipo: 'caixa', id: `cx-${ints[1]}` }, '50 C2');
    const i = rotularInspecao(insp(e), e, fase).find((k) => k.tipo === 'luz');
    expect(i.onde).toBe('Banheiro');
    expect(i.texto).toContain('No intermediário 50 C2, troque');
    expect(i.texto).toMatch(new RegExp(`^Luz ${luz.replace(/\D/g, '')}:`));
    const desl = rotularInspecao(insp(etiquetarItem(montarLuz().e, { tipo: 'componente', id: 'Q2' }, 'LUZ')), etiquetarItem(montarLuz().e, { tipo: 'componente', id: 'Q2' }, 'LUZ'), fase);
    expect(desl.find((k) => k.tipo === 'agora').texto).toContain('disjuntor Q2 LUZ');
    expect(q).toBe('Q3');
  });
});
