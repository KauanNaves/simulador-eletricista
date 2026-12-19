// Modelo do modo Livre (src/jogo/livre.js): colocar, remover, eletroduto, fio, energia ao vivo, desfazer e save.
import { describe, it, expect } from 'vitest';
import fase from '../fases/banheiro.json';
import regras from '../regras/regras.json';
import {
  criarEstadoLivre, colocarPonto, colocarComponente, tracarEletrodutoLivre, passarFio, removerPontoLivre, removerEletrodutoLivre,
  removerFio, alternarComponente, alternarInterruptorLivre, alternarAparelho, energizar, energiaLivre, circuitosLivres,
  orcamentoLivre, salvarLivre, carregarLivre, catalogoLivre, validarColocacao, GERAL_LIVRE, BARRA_PADRAO, removerComponenteLivre,
} from '../src/jogo/livre.js';
import { decapar, ligar, apertar, fiosDaObra, montagemDe, colocarModulo, bornesDaCaixa } from '../src/jogo/montagem.js';
import { criarJogo } from '../src/jogo/estado.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';

const POS = { int: { x: 185, y: 120, z: 250 }, luz: { x: 100, y: 270, z: 125 }, tomada: { x: 200, y: 120, z: 170 }, chuveiro: { x: 45, y: 220, z: 0 } };

function colocar(e, chave, pos) {
  const r = colocarPonto(e, fase, chave, pos);
  expect(r.erro).toBeUndefined();
  return [r.estado, `cx-${r.pontoId}`, r.pontoId];
}
function fio(e, de, ate, secaoMm2, cor) {
  const r = passarFio(e, fase, regras, { secaoMm2, cor }, de, ate);
  expect(r.erro).toBeUndefined();
  return [r.estado, r.fioId];
}
// Ponta descascada 11 mm, ligada e apertada (como no close).
const ligarPonta = (e, ponta, borne) => apertar(ligar(decapar(e, fase, ponta, 11), fase, ponta, borne), borne);

/** Luz no teto comandada por interruptor simples, num disjuntor C10 (fase preta, retorno branco, neutro azul). */
function montarLuz() {
  let e = criarEstadoLivre(fase);
  let cxI, cxL, pI, pL, q;
  [e, cxI, pI] = colocar(e, 'interruptor-simples', POS.int);
  [e, cxL, pL] = colocar(e, 'luz-teto', POS.luz);
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cxL, 25);
  e = tracarEletrodutoLivre(e, fase, cxL, [], cxI, 25);
  ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 }));
  let fF, fR, fN;
  [e, fF] = fio(e, 'quadro', cxI, 1.5, 'preto');
  [e, fR] = fio(e, cxI, cxL, 1.5, 'branco');
  [e, fN] = fio(e, 'quadro', cxL, 1.5, 'azul-claro');
  e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
  e = ligarPonta(e, `${fF}@${cxI}`, `mod:${cxI}:L`);
  e = ligarPonta(e, `${fR}@${cxI}`, `mod:${cxI}:R`);
  e = ligarPonta(e, `${fR}@${cxL}`, `mod:${cxL}:F`);
  e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro:1');
  e = ligarPonta(e, `${fN}@${cxL}`, `mod:${cxL}:N`);
  return { e, cxI, cxL, pI, pL, q, fF, fR, fN };
}
const ligarTudo = (e, q, pI) => energizar(alternarInterruptorLivre(alternarComponente(alternarComponente(e, GERAL_LIVRE), q), pI), fase, regras);

describe('modo Livre: modelo', () => {
  it('catalogo tem as categorias pedidas e a barra padrao so tem itens do catalogo', () => {
    const cat = catalogoLivre(regras);
    const ids = new Set(cat.map((i) => i.id));
    for (const id of BARRA_PADRAO) expect(ids.has(id)).toBe(true);
    expect(cat.filter((i) => i.tipo === 'componente' && i.dados.tipo === 'disjuntor').map((i) => i.dados.correnteA)).toContain(63);
    expect(cat.filter((i) => i.tipo === 'fio')).toHaveLength(25);
    expect(cat.find((i) => i.id === 'eletroduto:25').nome).toContain('3/4');
    expect(cat.every((i) => i.tipo === 'ferramenta' || i.preco > 0)).toBe(true);
  });

  it('colocar: caixa chumbada com o modulo parafusado; laje so para a luz do teto; nada em cima de outra caixa', () => {
    let e = criarEstadoLivre(fase);
    let cx;
    [e, cx] = colocar(e, 'tomada-20', POS.tomada);
    expect(e.instalacao.caixas).toEqual([{ id: cx, pontoId: cx.slice(3), tipo: '4x2' }]);
    expect(montagemDe(e).caixas[cx]).toMatchObject({ modulo: { tipo: 'tomada', correnteA: 20 }, fixado: true, espelho: true });
    expect(e.instalacao.pontos[0]).toMatchObject({ tipo: 'tomada', comodo: 'banheiro', posicao: { x: 200, y: 120, z: 170 } });
    expect(validarColocacao(e, fase, 'luz-teto', POS.tomada)).toMatch(/laje/);
    expect(validarColocacao(e, fase, 'tomada-10', POS.luz)).toMatch(/parede/);
    expect(validarColocacao(e, fase, 'tomada-10', { ...POS.tomada, z: 175 })).toMatch(/Já tem/);
    // Caixa de passagem: depois recebe o modulo e o tipo do ponto acompanha.
    let cx2;
    [e, cx2] = colocar(e, 'caixa-4x2', POS.int);
    expect(e.instalacao.pontos[1].tipo).toBe('caixa');
    e = colocarPonto(e, fase, 'interruptor-paralelo', null, { caixaId: cx2 }).estado;
    expect(e.instalacao.pontos[1].tipo).toBe('interruptor');
    expect(bornesDaCaixa(e, cx2).map((b) => b.nome)).toEqual(['C', 'R1', 'R2']);
  });

  it('fio: precisa de eletroduto, passa pelo caminho mais curto e respeita a ocupacao', () => {
    let e = criarEstadoLivre(fase);
    let cxL, cxI;
    [e, cxL] = colocar(e, 'luz-teto', POS.luz);
    [e, cxI] = colocar(e, 'interruptor-simples', POS.int);
    expect(passarFio(e, fase, regras, { secaoMm2: 1.5, cor: 'preto' }, 'quadro', cxI).erro).toMatch(/Sem eletroduto/);
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cxL, 25);
    e = tracarEletrodutoLivre(e, fase, cxL, [], cxI, 25);
    let f;
    [e, f] = fio(e, 'quadro', cxI, 1.5, 'preto');
    expect(e.livre.fios[0]).toMatchObject({ id: f, de: 'quadro', ate: cxI, eletrodutos: ['E1', 'E2'] });
    expect(fiosDaObra(e, fase).map((p) => p.id)).toEqual([`${f}@quadro`, `${f}@${cxI}`]);
    // Eletroduto de 25 mm: cabos de 10 mm2 enchem rapido.
    let erro = null;
    for (let i = 0; i < 12 && !erro; i++) {
      const r = passarFio(e, fase, regras, { secaoMm2: 10, cor: 'preto' }, 'quadro', cxL);
      if (r.erro) erro = r.erro;
      else e = r.estado;
    }
    expect(erro).toMatch(/cheio/);
  });

  it('energia ao vivo: geral, disjuntor e interruptor acendem a lampada', () => {
    const { e, q, pI, pL } = montarLuz();
    expect(energiaLivre(e, fase, regras).luzes).toEqual([]);
    const ligado = ligarTudo(e, q, pI);
    const en = energiaLivre(ligado, fase, regras);
    expect(en.luzes).toEqual([pL]);
    expect(en.componentes).toEqual({ [GERAL_LIVRE]: 'ligado', [q]: 'ligado' });
    expect(en.desarmes).toEqual([]);
    expect(energiaLivre(alternarInterruptorLivre(ligado, pI), fase, regras).luzes).toEqual([]);
    const c = circuitosLivres(ligado, fase, regras);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ componenteId: q, cargaW: 100, secaoMinMm2: 1.5, dr: false });
    expect(c[0].pontos.sort()).toEqual([pI, pL].sort());
  });

  it('curto de proposito: fase no neutro do bocal desarma o disjuntor, com o lugar do curto', () => {
    let { e, q, pI, cxL } = montarLuz();
    let f;
    [e, f] = fio(e, 'quadro', cxL, 1.5, 'preto');
    e = ligarPonta(e, `${f}@quadro`, `dj:${q}:out`);
    e = ligarPonta(e, `${f}@${cxL}`, `mod:${cxL}:N`);
    const depois = ligarTudo(e, q, pI);
    expect(depois.livre.energia.componentes[q]).toBe('desarmado');
    expect(depois.livre.energia.geral).toBe('ligado');
    expect(depois.livre.energia.ultimo).toMatchObject({ protecaoId: q, motivo: 'curto', entre: 'neutro' });
    expect(depois.livre.energia.ultimo.lugares).toContain(cxL);
    expect(energiaLivre(depois, fase, regras).luzes).toEqual([]);
    // Rearmar sem tirar o curto: desarma de novo. Tirando o fio: liga.
    const rearma = energizar(alternarComponente(depois, q), fase, regras);
    expect(rearma.livre.energia.componentes[q]).toBe('desarmado');
    expect(rearma.livre.energia.eventos).toBe(2);
    const certo = energizar(alternarComponente(removerFio(depois, f), q), fase, regras);
    expect(certo.livre.energia.componentes[q]).toBe('ligado');
    expect(energiaLivre(certo, fase, regras).luzes).toHaveLength(1);
  });

  it('borne frouxo e cobre exposto avisam ao energizar; sem descascar nao faz contato', () => {
    let { e, q, pI, fN, cxL } = montarLuz();
    e = decapar(e, fase, `${fN}@${cxL}`, 25); // cobre exposto no neutro: nao e fase, nao avisa choque
    e = decapar(e, fase, `${e.livre.fios[0].id}@quadro`, 25); // fase com 25 mm descascados
    const en = energiaLivre(ligarTudo(e, q, pI), fase, regras);
    expect(en.avisos.some((a) => a.tipo === 'choque' && a.onde === 'quadro')).toBe(true);
    const semDecape = decapar(montarLuz().e, fase, `${fN}@${cxL}`, 0);
    expect(energiaLivre(ligarTudo(semDecape, q, pI), fase, regras).luzes).toEqual([]);
  });

  it('chuveiro: 2,5 mm2 num disjuntor de 40 A esquenta o fio; num de 16 A desarma por sobrecarga', () => {
    const montar = (correnteA) => {
      let e = criarEstadoLivre(fase);
      let cx, p, q, fF, fN;
      [e, cx, p] = colocar(e, 'chuveiro', POS.chuveiro);
      e = tracarEletrodutoLivre(e, fase, 'QD', [{ x: 45, y: 270, z: 60 }], cx, 32);
      ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA }));
      [e, fF] = fio(e, 'quadro', cx, 2.5, 'preto');
      [e, fN] = fio(e, 'quadro', cx, 2.5, 'azul-claro');
      e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
      e = ligarPonta(e, `${fF}@${cx}`, `mod:${cx}:F`);
      e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro:1');
      e = ligarPonta(e, `${fN}@${cx}`, `mod:${cx}:N`);
      return { e: energizar(alternarComponente(alternarComponente(e, GERAL_LIVRE), q), fase, regras), p, q, fF };
    };
    const grande = montar(40);
    const en = energiaLivre(grande.e, fase, regras);
    expect(en.chuveiros[grande.p]).toMatchObject({ ligado: true, aquecendo: true });
    expect(en.fiosQuentes).toContain(grande.fF);
    expect(en.eletrodutosQuentes).toEqual(['E1']);
    // Desligar o chuveiro: o fio esfria.
    expect(energiaLivre(alternarAparelho(grande.e, grande.p), fase, regras).fiosQuentes).toEqual([]);
    const pequeno = montar(16);
    expect(pequeno.e.livre.energia.componentes[pequeno.q]).toBe('desarmado');
    expect(pequeno.e.livre.energia.ultimo.motivo).toBe('sobrecarga');
  });

  it('DR no trilho: o neutro na barra geral (por fora do DR) desarma o DR', () => {
    let { e, q, pI, fN } = montarLuz();
    // Tira o disjuntor e poe DR + disjuntor a direita dele (o DR alimenta pelo pente).
    e = removerComponenteLivre(e, q);
    let dr, q2;
    ({ estado: e, componenteId: dr } = colocarComponente(e, { tipo: 'dr', correnteA: 40, sensibilidadeMa: 30 }));
    ({ estado: e, componenteId: q2 } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 }));
    e = ligarPonta(e, `${e.livre.fios[0].id}@quadro`, `dj:${q2}:out`);
    const ligar3 = (x) => energizar(alternarInterruptorLivre(alternarComponente(alternarComponente(alternarComponente(x, GERAL_LIVRE), dr), q2), pI), fase, regras);
    const porFora = ligar3(e);
    expect(porFora.livre.energia.componentes[dr]).toBe('desarmado');
    expect(porFora.livre.energia.ultimo.motivo).toBe('fuga');
    // Neutro de volta pelo DR (saida 2): fica ligado e a luz acende.
    const certo = ligar3(ligarPonta(e, `${fN}@quadro`, `dj:${dr}:out:2`));
    expect(certo.livre.energia.componentes[dr]).toBe('ligado');
    expect(energiaLivre(certo, fase, regras).luzes).toHaveLength(1);
  });

  it('remover: ponto leva caixa, eletrodutos e fios; eletroduto leva os fios que passam nele', () => {
    const { e, pI, cxI } = montarLuz();
    const sem = removerPontoLivre(e, pI);
    expect(sem.instalacao.pontos.map((p) => p.id)).not.toContain(pI);
    expect(sem.instalacao.eletrodutos.map((k) => k.id)).toEqual(['E1']);
    expect(sem.livre.fios.map((f) => f.id)).toEqual(['F3']); // so o neutro quadro -> luz fica
    expect(montagemDe(sem).caixas[cxI]).toBeUndefined();
    expect(montagemDe(sem).quadro.ligacoes.map((l) => l.fio)).toEqual(['F3@quadro']);
    const semE1 = removerEletrodutoLivre(e, 'E1');
    expect(semE1.livre.fios.map((f) => f.id)).toEqual(['F2']);
  });

  it('orcamento soma caixas, modulos, quadro, eletroduto e fio', () => {
    const { e } = montarLuz();
    const o = orcamentoLivre(e, fase, regras);
    expect(o.pontos).toBeGreaterThan(0);
    expect(o.quadro).toBe(16);
    expect(o.eletrodutos).toBeGreaterThan(0);
    expect(o.fios).toBeGreaterThan(0);
    expect(o.total).toBeCloseTo(o.pontos + o.quadro + o.eletrodutos + o.fios, 1);
    expect(o.texto).toMatch(/^R\$/);
  });

  it('save por casa: grava e carrega igual (com a barra); lixo ou outra casa da null', () => {
    const dados = new Map();
    const storage = { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v), removeItem: (k) => dados.delete(k) };
    const { e, q, pI } = montarLuz();
    const ligado = ligarTudo(e, q, pI);
    const barra = [...BARRA_PADRAO];
    expect(salvarLivre(storage, fase.id, ligado, { barra })).toBe(true);
    const s = carregarLivre(storage, fase.id);
    expect(s.estado.livre).toEqual(ligado.livre);
    expect(s.estado.montagem).toEqual(ligado.montagem);
    expect(s.barra).toEqual(barra);
    expect(energiaLivre(s.estado, fase, regras).luzes).toHaveLength(1);
    expect(carregarLivre(storage, 'outra')).toBeNull();
    dados.set(`simulador-eletricista:livre:${fase.id}`, '{"versao":1,"faseId":"banheiro","estado":{"modo":"livre"}}');
    expect(carregarLivre(storage, fase.id)).toBeNull();
    expect(carregarLivre(null, fase.id)).toBeNull();
  });

  it('jogo com pos-processamento: a energia grava o desarme no mesmo aplicar; o close troca o modulo e o tipo acompanha', () => {
    const jogo = criarJogo(fase, { depois: (n) => energizar(n, fase, regras) });
    let { e, q, pI, cxL } = montarLuz();
    let f;
    [e, f] = fio(e, 'quadro', cxL, 1.5, 'preto');
    e = ligarPonta(e, `${f}@quadro`, `dj:${q}:out`);
    e = ligarPonta(e, `${f}@${cxL}`, `mod:${cxL}:N`);
    jogo.aplicar(() => alternarInterruptorLivre(alternarComponente(e, GERAL_LIVRE), pI));
    jogo.aplicar(alternarComponente, q);
    expect(jogo.estado.livre.energia.componentes[q]).toBe('desarmado');
    // Desfazer = voltar a um estado anterior (a pilha fica na interface).
    const antes = jogo.estado;
    jogo.aplicar(removerFio, f);
    jogo.aplicar(() => antes);
    expect(jogo.estado.livre.fios.map((k) => k.id)).toContain(f);
    const tomada = colocarModulo(e, cxL, { tipo: 'tomada', correnteA: 10 });
    expect(tomada.montagem.caixas[cxL].modulo.tipo).toBe('tomada');
  });

  it('inspecao: lista curta pela NBR 5410 sem travar (DR no banheiro, cor do neutro, disjuntor maior que o fio)', () => {
    const { e, q, pI, fN } = montarLuz();
    const lista = inspecionarLivre(ligarTudo(e, q, pI), fase, regras);
    expect(lista.some((i) => i.tipo === 'choque' && /DR/.test(i.texto))).toBe(true);
    expect(lista.every((i) => typeof i.texto === 'string' && i.tipo)).toBe(true);
    // Neutro com fio preto: cor errada.
    const preto = { ...e, livre: { ...e.livre, fios: e.livre.fios.map((f) => (f.id === fN ? { ...f, cor: 'preto' } : f)) } };
    expect(inspecionarLivre(preto, fase, regras).some((i) => /neutro é azul-claro/.test(i.texto))).toBe(true);
    // Disjuntor de 32 A num fio de 1,5 mm2.
    let e2 = removerComponenteLivre(e, q);
    let q2;
    ({ estado: e2, componenteId: q2 } = colocarComponente(e2, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 32 }));
    e2 = ligarPonta(e2, `${e2.livre.fios[0].id}@quadro`, `dj:${q2}:out`);
    expect(inspecionarLivre(e2, fase, regras).some((i) => i.tipo === 'aquecimento' && /maior do que o fio/.test(i.texto))).toBe(true);
  });
});
