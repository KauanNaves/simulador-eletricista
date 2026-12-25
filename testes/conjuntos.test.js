// Rodada 27: conjuntos de teclas e tomadas no 4x2 e no 4x4 (src/jogo/conjuntos.js): receitas, rede, circuitos separados na
// mesma caixa, mira por peca, menu e lista do close.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import {
  colocarPonto, colocarComponente, tracarEletrodutoLivre, alternarComponente, alternarInterruptorLivre, energizar, energiaLivre, resolverLivre,
  circuitosLivres, catalogoLivre, precoPonto, definirFornecimento, posicaoInterruptor, PONTOS_LIVRES, criarEstadoLivre, salvarLivre, carregarLivre,
} from '../src/jogo/livre.js';
import { CONJUNTOS, partesDoModulo, teclasDe, tomadasDe, parteMirada, acionarTecla, teclaAcionada, contatosDaTecla, precoModulo } from '../src/jogo/conjuntos.js';
import { MODULOS, colocarModulo, removerModulo, colocarEmenda, bornesDaCaixa } from '../src/jogo/montagem.js';
import { plugarAparelho, tomadasDoModulo } from '../src/jogo/aparelhos.js';
import { testarTomada, opcoesMedicao } from '../src/jogo/medicao.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { inventarioModulos, categoriaDoModulo, CATEGORIAS_CAIXA } from '../src/ui/closeLogica.js';
import { cartaoAjuda, dadosDoItem } from '../src/jogo/guia.js';
import { fase, fio, ligarPonta, montarLuz, rabichoQuadro, colocar } from './fixtures/livreDoZero.js';

const ligarTodos = (e) => energizar(e.montagem.quadro.trilho.reduce((x, t) => alternarComponente(x, t.componente.id), e), fase, regras);
const insp = (e) => inspecionarLivre(e, fase, regras).map((i) => i.texto);
const luzes = (e) => energiaLivre(energizar(e, fase, regras), fase, regras).luzes;

describe('receitas dos conjuntos', () => {
  it('cada conjunto: bornes sem repetir, pecas sem se sobrepor, preco, item no menu e nome proprio', () => {
    expect(CONJUNTOS.length).toBeGreaterThanOrEqual(35);
    expect(new Set(CONJUNTOS.map((c) => c.nome)).size).toBe(CONJUNTOS.length);
    const cat = catalogoLivre(regras);
    for (const c of CONJUNTOS) {
      const bornes = MODULOS[c.id].bornes;
      expect(new Set(bornes.map((b) => b.nome)).size, c.id).toBe(bornes.length);
      expect(new Set(bornes.map((b) => b.rotulo)).size, c.id).toBe(bornes.length);
      for (const [i, a] of bornes.entries()) for (const b of bornes.slice(i + 1)) expect(Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y), `${c.id} ${a.nome}/${b.nome}`).toBeGreaterThanOrEqual(7);
      for (const [i, a] of c.partes.entries()) {
        expect(Math.abs(a.y) + a.alturaCm / 2, c.id).toBeLessThanOrEqual(3.5); // dentro da janela do espelho
        for (const b of c.partes.slice(i + 1)) if (a.x === b.x) expect(Math.abs(a.y - b.y) + 0.01, c.id).toBeGreaterThan((a.alturaCm + b.alturaCm) / 2);
      }
      expect(cat.find((i) => i.id === `ponto:${c.id}`)?.preco, c.id).toBeGreaterThan(precoModulo({ tipo: c.id }, regras));
    }
  });
  it('os modulos que ja existiam ficam com os mesmos bornes (saves)', () => {
    for (const tipo of ['tomada', 'interruptor-simples', 'interruptor-paralelo', 'interruptor-intermediario', 'interruptor-duplo', 'interruptor-tomada', 'tomada-dupla']) {
      expect(partesDoModulo({ tipo }).flatMap((q) => q.bornes.map((b) => b.nome)).sort(), tipo).toEqual(MODULOS[tipo].bornes.map((b) => b.nome).sort());
    }
  });
  it('paralelo + tomada existe em 10 A e 20 A e custa mais do que simples + tomada', () => {
    const p = (k) => precoPonto(PONTOS_LIVRES[k], regras);
    expect(PONTOS_LIVRES['interruptor-p-t-10'].nome).toBe('Paralelo (three-way) + tomada 10 A');
    expect(p('interruptor-p-t-10')).toBeGreaterThan(p('interruptor-tomada'));
    expect(p('interruptor-p-t-20')).toBeGreaterThan(p('interruptor-p-t-10'));
  });
  it('mira: a peca certa do conjunto (de cima para baixo; no 4x4, tambem a coluna)', () => {
    const m = { tipo: 'interruptor-p-t-10' };
    expect(parteMirada(m, 0, 2.3).tipo).toBe('paralelo');
    expect(parteMirada(m, 0, -1).tipo).toBe('tomada');
    expect([2.4, 0.2, -2.6].map((y) => parteMirada({ tipo: 'interruptor-sss' }, 0.5, y).tecla)).toEqual([1, 2, 3]);
    expect([[-2.5, 2], [-2.5, -2], [2.5, 2], [2.5, -2]].map(([x, y]) => parteMirada({ tipo: 'tomada-quadrupla-10' }, x, y).tomada)).toEqual([1, 2, 3, 4]);
    expect(parteMirada({ tipo: 'bocal' }, 0, 0)).toBeNull();
  });
  it('teclas independentes: acionar uma nao mexe nas outras; contatos de cada tipo', () => {
    for (const c of CONJUNTOS) {
      const n = teclasDe({ tipo: c.id }).length;
      if (n < 2) continue;
      for (let k = 1; k <= n; k++) {
        const v = acionarTecla({ tipo: c.id }, 0, k);
        for (let j = 1; j <= n; j++) expect(teclaAcionada({ tipo: c.id }, v, j), `${c.id} ${k}/${j}`).toBe(j === k);
        expect(acionarTecla({ tipo: c.id }, v, k)).toBe(0);
      }
    }
    const [q] = partesDoModulo({ tipo: 'interruptor-bipolar' });
    expect(contatosDaTecla(q, true)).toEqual([{ a: 'L1', b: 'R1', fechada: true }, { a: 'L2', b: 'R2', fechada: true }]);
  });
});

/** Dois pontos paralelo + tomada 10 A: a luz comandada dos dois e cada tomada no circuito de tomadas (C20 aparte). */
function doisPontos() {
  let { e, q, cxI, cxL, pI, pL, fF, fR } = montarLuz();
  e = colocarModulo(removerModulo(e, cxI), cxI, { tipo: 'interruptor-p-t-10' });
  let cxB, pB, dj;
  [e, cxB, pB] = colocar(e, 'interruptor-p-t-10', { x: 130, y: 120, z: 250 });
  ({ estado: e, componenteId: dj } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 }));
  [e] = rabichoQuadro(e, 'preto', `dj:${q}:in`, `dj:${dj}:in`);
  e = tracarEletrodutoLivre(e, fase, cxI, [], cxB, 25);
  // Luz: fase no C do 1o; duas travessas; o C do 2o volta pelo retorno (emenda com o que sobe para a lampada).
  let t1, t2, r2;
  [e, t1] = fio(e, cxI, cxB, 1.5, 'vermelho');
  [e, t2] = fio(e, cxI, cxB, 1.5, 'vermelho');
  [e, r2] = fio(e, cxB, cxI, 1.5, 'branco');
  e = ligarPonta(e, `${fF}@${cxI}`, `mod:${cxI}:C`);
  for (const [t, b] of [[t1, 'R1'], [t2, 'R2']]) e = ligarPonta(ligarPonta(e, `${t}@${cxI}`, `mod:${cxI}:${b}`), `${t}@${cxB}`, `mod:${cxB}:${b}`);
  e = ligarPonta(e, `${r2}@${cxB}`, `mod:${cxB}:C`);
  e = colocarEmenda(e, cxI, 'conector', 2);
  e = ligarPonta(ligarPonta(e, `${r2}@${cxI}`, `em:${cxI}:EM1:1`), `${fR}@${cxI}`, `em:${cxI}:EM1:2`);
  // Tomadas: fase, neutro e terra de 2,5 mm2, do quadro a 1a e dela a 2a.
  for (const [cor, borne, noQuadro] of [['preto', 'F', `dj:${dj}:out`], ['azul-claro', 'N', 'barra-neutro-B1:3'], ['verde-amarelo', 'PE', 'barra-terra-B2:3']]) {
    let a, b;
    [e, a] = fio(e, 'quadro', cxI, 2.5, cor);
    [e, b] = fio(e, cxI, cxB, 2.5, cor);
    e = ligarPonta(ligarPonta(e, `${a}@quadro`, noQuadro), `${a}@${cxI}`, `mod:${cxI}:${borne}`);
    e = ligarPonta(ligarPonta(e, `${b}@${cxI}`, `mod:${cxI}:${borne}`), `${b}@${cxB}`, `mod:${cxB}:${borne}`);
  }
  return { e, q, dj, cxI, cxB, cxL, pI, pB, pL };
}

describe('paralelo (three-way) + tomada 10 A', () => {
  it('a luz troca de estado em qualquer um dos dois pontos e as tomadas ficam sempre com tensao', () => {
    const { e, pI, pB, pL } = doisPontos();
    const base = ligarTodos(e);
    const e0 = luzes(base).includes(pL);
    for (const p of [pI, pB]) expect(luzes(alternarInterruptorLivre(base, p, 1)).includes(pL)).toBe(!e0);
    expect(luzes(alternarInterruptorLivre(alternarInterruptorLivre(base, pI, 1), pB, 1)).includes(pL)).toBe(e0);
    for (const x of [base, alternarInterruptorLivre(base, pI, 1)]) {
      const en = energiaLivre(energizar(x, fase, regras), fase, regras);
      for (const p of [pI, pB]) expect(en.tomadas[p].tensaoV).toBeGreaterThan(215);
    }
    expect(posicaoInterruptor(alternarInterruptorLivre(base, pI, 1), pI)).toBe(2);
  });
  it('luz e tomada em disjuntores diferentes na mesma caixa sao dois circuitos (cada um com a bitola e a carga dele)', () => {
    const { e, q, dj, pI, pB, pL } = doisPontos();
    const cs = Object.fromEntries(circuitosLivres(e, fase, regras).map((c) => [c.componenteId, c]));
    expect(cs[q]).toMatchObject({ secaoMinMm2: 1.5, tomadas: {}, cargaW: 9 });
    expect([...cs[q].pontos].sort()).toEqual([pI, pB, pL].sort());
    expect(cs[dj]).toMatchObject({ secaoMinMm2: 2.5, tomadas: { [pI]: [pI], [pB]: [pB] }, cargaW: 2 * regras.livre.cargas.tugVA });
    expect(cs[dj].pontos).not.toContain(pL);
    const t = insp(e);
    expect(t.filter((x) => /tomadas e chuveiro pedem|este ponto pede|esquenta antes/.test(x))).toEqual([]);
  });
  it('tomada do conjunto com fio de 1,5 mm2: a Inspecao cobra 2,5 mm2', () => {
    let { e, q, pI, cxI } = montarLuz();
    e = colocarModulo(removerModulo(e, cxI), cxI, { tipo: 'interruptor-tomada' });
    const fF = e.livre.fios.find((f) => f.de === 'quadro' && f.ate === cxI).id;
    e = ligarPonta(e, `${fF}@${cxI}`, `mod:${cxI}:F`);
    expect(circuitosLivres(e, fase, regras).find((c) => c.componenteId === q).tomadas).toEqual({ [pI]: [pI] });
    expect(insp(e).some((x) => /1,5 mm².*tomadas e chuveiro pedem/.test(x))).toBe(true);
  });
  it('save e volta: o conjunto, os fios e a posicao da tecla continuam', () => {
    const { e, pI } = doisPontos();
    const guardado = new Map();
    const mem = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, v), removeItem: (k) => guardado.delete(k) };
    const x = alternarInterruptorLivre(ligarTodos(e), pI, 1);
    salvarLivre(mem, fase.id, x);
    const lido = carregarLivre(mem, fase.id).estado;
    expect(lido.montagem.caixas[`cx-${pI}`]).toEqual(x.montagem.caixas[`cx-${pI}`]);
    expect(posicaoInterruptor(lido, pI)).toBe(2);
  });
  it('ajuda: o cartao diz como ligar o paralelo', () => {
    const { e, cxI } = doisPontos();
    const c = cartaoAjuda(regras, dadosDoItem(e, fase, regras, { tipo: 'caixa', id: cxI }));
    expect(c.titulo).toMatch(/three-way.*tomada 10 A/);
    expect(c.linhas.join(' ')).toMatch(/C na fase.*1 e 2/);
  });
});

describe('outros conjuntos', () => {
  it('bipolar em 220 V (F1 + F2): desligado, nenhum fio da lampada fica com fase; o simples deixa uma', () => {
    const V = (e, no) => Math.abs(resolverLivre(e, fase, regras).nos[no] ?? 0);
    for (const [tipo, restos] of [['interruptor-bipolar', 0], ['interruptor-simples', 1]]) {
      let { e, q, geral, cxI, cxL, pI, pL, fF, fR, fN } = montarLuz();
      e = definirFornecimento(e, 'bi127');
      let f2;
      e = tracarEletrodutoLivre(e, fase, 'PD', [], 'QD', 32);
      [e, f2] = fio(e, 'padrao', 'quadro', 10, 'preto');
      // F2 do padrao no lugar do neutro da lampada (circuito 220 V), passando ou nao pelo interruptor.
      e = ligarPonta(ligarPonta(e, `${f2}@padrao`, 'mod:padrao:F2'), `${f2}@quadro`, 'barra-neutro-B1:5');
      e = { ...e, montagem: { ...e.montagem, quadro: { ...e.montagem.quadro, ligacoes: e.montagem.quadro.ligacoes.filter((l) => l.borne !== 'barra-neutro-B1:8') } } };
      if (tipo === 'interruptor-bipolar') {
        e = colocarModulo(removerModulo(e, cxI), cxI, { tipo });
        let a, b;
        [e, a] = fio(e, 'quadro', cxI, 1.5, 'vermelho');
        [e, b] = fio(e, cxI, cxL, 1.5, 'vermelho');
        e = ligarPonta(ligarPonta(e, `${a}@quadro`, 'barra-neutro-B1:4'), `${a}@${cxI}`, `mod:${cxI}:L2`);
        e = ligarPonta(ligarPonta(e, `${b}@${cxI}`, `mod:${cxI}:R2`), `${b}@${cxL}`, `mod:${cxL}:N`);
        e = ligarPonta(ligarPonta(e, `${fF}@${cxI}`, `mod:${cxI}:L1`), `${fR}@${cxI}`, `mod:${cxI}:R1`);
        e = { ...e, montagem: { ...e.montagem, caixas: { ...e.montagem.caixas, [cxL]: { ...e.montagem.caixas[cxL], ligacoes: e.montagem.caixas[cxL].ligacoes.filter((l) => l.fio !== `${fN}@${cxL}`) } } } };
      }
      const base = ligarTodos(e);
      expect(q && geral).toBeTruthy();
      expect(luzes(alternarInterruptorLivre(base, pI)), tipo).toContain(pL);
      expect(['F', 'N'].filter((n) => V(base, `mod:${cxL}:${n}`) > 50).length > 0, tipo).toBe(restos === 1);
    }
  });
  it('tomada mista: a de cima e 10 A e a de baixo 20 A (plugue grosso so entra na de baixo)', () => {
    const r = colocarPonto(criarEstadoLivre(fase), fase, 'tomada-dupla-mista', { x: 200, y: 120, z: 170 });
    const p = r.pontoId;
    const grosso = regras.livre.aparelhos.lista.find((a) => a.plugue === 20).id;
    expect(plugarAparelho(r.estado, p, grosso, regras).erro).toMatch(/20 A/);
    expect(plugarAparelho(r.estado, `${p}#2`, grosso, regras).erro).toBeUndefined();
  });
  it('tomada tripla: cada uma com a sua chave, nome e testador', () => {
    let { e, q } = montarLuz();
    let cx, p, f, n, t;
    [e, cx, p] = colocar(e, 'tomada-tripla-10', { x: 200, y: 120, z: 170 });
    const ts = tomadasDoModulo(p, { tipo: 'tomada-tripla-10' });
    expect(ts.map((k) => [k.chave, k.nome])).toEqual([[p, 'De cima'], [`${p}#2`, 'Do meio'], [`${p}#3`, 'De baixo']]);
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 25);
    [e, f] = fio(e, 'quadro', cx, 2.5, 'preto');
    [e, n] = fio(e, 'quadro', cx, 2.5, 'azul-claro');
    [e, t] = fio(e, 'quadro', cx, 2.5, 'verde-amarelo');
    e = ligarPonta(ligarPonta(e, `${f}@quadro`, `dj:${q}:out`), `${f}@${cx}`, `mod:${cx}:F3`);
    e = ligarPonta(ligarPonta(e, `${n}@quadro`, 'barra-neutro-B1:4'), `${n}@${cx}`, `mod:${cx}:N3`);
    e = ligarPonta(ligarPonta(e, `${t}@quadro`, 'barra-terra-B2:4'), `${t}@${cx}`, `mod:${cx}:PE3`);
    const med = resolverLivre(ligarTodos(e), fase, regras);
    expect(ts.map((k) => testarTomada(med, p, opcoesMedicao(regras), k).id)).toEqual(['sem-energia', 'sem-energia', 'correta']);
  });
  it('conjunto de duas colunas so vai em caixa 4x4 (colocando no mundo ou trocando no close)', () => {
    let [e, cx] = colocar(criarEstadoLivre(fase), 'caixa-4x2', { x: 200, y: 120, z: 170 });
    expect(colocarPonto(e, fase, 'tomada-quadrupla-10', null, { caixaId: cx }).erro).toMatch(/4×4/);
    expect(colocarModulo(e, cx, { tipo: 'tomada-quadrupla-10' })).toBe(e);
    let cx4;
    [e, cx4] = colocar(e, 'caixa-4x4', { x: 200, y: 150, z: 170 });
    expect(colocarPonto(e, fase, 'tomada-quadrupla-10', null, { caixaId: cx4 }).erro).toBeUndefined();
    const chaves = (o) => inventarioModulos(regras, { livre: true, ...o }).map((i) => i.chave);
    expect(chaves({})).not.toContain('tomada-quadrupla-10');
    expect(chaves({ tipoCaixa: '4x4' })).toContain('tomada-quadrupla-10');
  });
  it('lista do close: cada modulo do Livre cai numa aba, com preco; a Obra guiada nao muda', () => {
    const itens = inventarioModulos(regras, { livre: true, tipoCaixa: '4x4' });
    const abas = new Set(CATEGORIAS_CAIXA.map((c) => c.id));
    for (const i of itens) {
      expect(abas.has(categoriaDoModulo(i.modulo)), i.chave).toBe(true);
      expect(i.preco, i.chave).toBeGreaterThan(0);
    }
    for (const c of CONJUNTOS) expect(itens.some((i) => i.chave === c.id), c.id).toBe(true);
    expect(inventarioModulos(regras).some((i) => CONJUNTOS.some((c) => c.id === i.chave))).toBe(false);
  });
  it('Inspecao do Livre nao reclama do modulo combinado; neutro so conta como erro no mesmo contato', () => {
    let { e, cxI, fF, fN, fR } = montarLuz();
    expect(fN).toBeTruthy();
    e = colocarModulo(removerModulo(e, cxI), cxI, { tipo: 'interruptor-sss' });
    e = ligarPonta(ligarPonta(e, `${fF}@${cxI}`, `mod:${cxI}:L2`), `${fR}@${cxI}`, `mod:${cxI}:R2`);
    expect(insp(e).filter((t) => /este ponto pede|interruptor corta/.test(t))).toEqual([]);
    let n;
    [e, n] = fio(e, 'quadro', cxI, 1.5, 'azul-claro');
    e = ligarPonta(e, `${n}@${cxI}`, `mod:${cxI}:R3`); // outra tecla: neutro no interruptor, mas sem curto
    expect(insp(e).some((t) => /o neutro foi ligado no interruptor/.test(t))).toBe(true);
    expect(insp(e).some((t) => /fecha um curto/.test(t))).toBe(false);
  });
  it('todo conjunto novo pode ser colocado e tem os bornes dele na caixa', () => {
    for (const c of CONJUNTOS) {
      const [e, cx, p] = colocar(criarEstadoLivre(fase), c.id, { x: 100, y: 120, z: 0 });
      expect(bornesDaCaixa(e, cx).length, c.id).toBe(MODULOS[c.id].bornes.length);
      expect(e.instalacao.pontos[0].tipo, c.id).toBe(teclasDe({ tipo: c.id }).length ? 'interruptor' : 'tomada');
      expect(energiaLivre(e, fase, regras).tomadas[p]?.itens.length ?? 0, c.id).toBe(tomadasDe({ tipo: c.id }).length);
    }
  });
});
