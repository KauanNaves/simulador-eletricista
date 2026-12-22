// Rodada 23 (agente B): danos permanentes (src/jogo/danos.js) a partir dos eventos da fisica.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { avancarFisica } from '../src/jogo/fisica.js';
import {
  colocarComponente, tracarEletrodutoLivre, alternarComponente, energizar, resolverLivre, energiaLivre, removerFio, passarFio, removerPontoLivre,
  removerComponenteLivre, colocarPonto, salvarLivre, carregarLivre, orcamentoLivre, definirFornecimento, alternarAparelho, criarEstadoLivre, estadoComponente,
} from '../src/jogo/livre.js';
import { apertar, removerModulo, moverComponente, colocarEmenda, removerEmenda } from '../src/jogo/montagem.js';
import { plugarAparelho, tirarAparelho } from '../src/jogo/aparelhos.js';
import {
  aplicarEventos, danosDe, danoDe, reporDanos, trocarPeca, tirarDanificado, alvoDoBorne, alvosDoItem, sinaisDePerigo, fraseDano, textoDano, textoPrejuizo, choqueNaPonta, precoDaPeca,
} from '../src/jogo/danos.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { ajudaDoItem } from '../src/jogo/guia.js';
import { noDaPonta, testarTomada } from '../src/jogo/medicao.js';
import { contextoTutorial, estadoDoTutorial, criarProgresso } from '../src/jogo/tutorial.js';
import { fase, montarLuz, ligarTudo, colocar, comQuadro, caboDeEntrada, rabichoQuadro, fio, ligarPonta, GERAL_2P, POS } from './fixtures/livreDoZero.js';

/** Circuito de um ponto (casa 220 V monofasica): geral C40, disjuntor 1P C e dois fios no mesmo conduite. */
function circuito(chave, { correnteA = 20, secao = 2.5, frouxo = false } = {}) {
  let e = comQuadro();
  let cx, p, q, fF, fN;
  e = colocarComponente(e, GERAL_2P).estado;
  e = caboDeEntrada(e, 'Q1').e;
  [e, cx, p] = colocar(e, chave, chave === 'chuveiro' ? POS.chuveiro : POS.tomada);
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 32);
  ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA }));
  [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${q}:in`, 10);
  [e, fF] = fio(e, 'quadro', cx, secao, 'preto');
  [e, fN] = fio(e, 'quadro', cx, secao, 'azul-claro');
  e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
  e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro-B1:1');
  e = ligarPonta(e, `${fF}@${cx}`, `mod:${cx}:F`);
  e = ligarPonta(e, `${fN}@${cx}`, `mod:${cx}:N`);
  if (frouxo) e = soltar(e, cx, `mod:${cx}:F`);
  return { e: energizar(alternarComponente(alternarComponente(e, 'Q1'), q), fase, regras), cx, p, q, fF, fN };
}
const soltar = (e, cx, borne) => ({ ...e, montagem: { ...e.montagem, caixas: { ...e.montagem.caixas, [cx]: { ...e.montagem.caixas[cx], ligacoes: e.montagem.caixas[cx].ligacoes.map((l) => (l.borne === borne ? { ...l, apertado: false } : l)) } } } });
/** O tempo passa e os eventos viram dano (como a partida faz, um passo de cada vez). */
function viver(e, s, passo = 0.25) {
  const eventos = [];
  for (let t = 0; t < s; t += passo) {
    const r = avancarFisica(e, passo, regras, fase);
    e = energizar(aplicarEventos(r.estado, r.eventos, fase, regras), fase, regras);
    eventos.push(...r.eventos);
  }
  return { e, eventos };
}
const ev = (tipo, alvo, causa = 'sobrecarga', dados = {}) => ({ tipo, alvo, causa, dados });
const com = (e, ...evs) => energizar(aplicarEventos(e, evs, fase, regras), fase, regras);
const R = (e) => resolverLivre(e, fase, regras);

describe('evento -> dano -> rede', () => {
  it('fio derretido: dano com os numeros, mais o curto entre os dois do mesmo conduite', () => {
    const { e, fF, fN } = circuito('tomada-20', { correnteA: 40 });
    const um = com(e, ev('fio-isolacao', fF, 'sobrecarga', { correnteA: 38, tempC: 160 }));
    expect(danoDe(um, fF)).toMatchObject({ tipo: 'fio-isolacao', causa: 'sobrecarga', dados: { correnteA: 38, secaoMm2: 2.5, disjuntorA: 40 } });
    expect(R(um).curtos).toEqual([]); // um so: cobre exposto, ainda funciona
    expect(estadoComponente(um, 'Q2')).toBe('ligado');
    const dois = com(um, ev('fio-isolacao', fN, 'sobrecarga', { correnteA: 38 }));
    expect(estadoComponente(dois, 'Q2')).toBe('desarmado');
    expect(dois.livre.energia.ultimo).toMatchObject({ motivo: 'curto' });
    // Religar nao resolve.
    let x = dois;
    for (const id of ['PADRAO', 'Q1', 'Q2']) if (estadoComponente(x, id) !== 'ligado') x = alternarComponente(x, id);
    expect(estadoComponente(energizar(x, fase, regras), 'Q2')).toBe('desarmado');
    expect(fraseDano(um, fF, regras)).toMatch(/2,5 mm² com 38 A .*Disjuntor de 40 A não protege esse fio/);
  });
  it('fio rompido abre o circuito; borne queimado perde a peca e o contato', () => {
    const { e, fF, cx } = circuito('tomada-20');
    const v = (x) => R(x).nos[`mod:${cx}:F`] ?? null;
    expect(v(e)).toBeCloseTo(220, 0);
    expect(v(com(e, ev('fio-rompido', fF)))).toBeNull();
    const b = com(e, ev('borne-queimado', `mod:${cx}:F`, 'mau-contato', { correnteA: 25 }));
    expect(danoDe(b, cx)).toMatchObject({ tipo: 'borne-queimado', dados: { bornes: [`mod:${cx}:F`] } });
    expect(v(b)).toBeNull();
    expect(testarTomada(R(b), cx.slice(3)).id).toBe('sem-energia');
    // O fio continua com tensao ate a ponta: o multimetro acha.
    expect(R(b).nos[noDaPonta(b, `${fF}@${cx}`).no]).toBeCloseTo(220, 0);
    expect(choqueNaPonta(b, fase, regras, `${fF}@${cx}`)).toBeGreaterThan(200);
  });
  it('disjuntor: borne queimado nao liga mais; curto acima da capacidade solda (nao corta nem protege)', () => {
    const { e, q, cx } = circuito('tomada-20');
    const morto = com(e, ev('borne-queimado', `dj:${q}:out`, 'mau-contato'), ev('protecao-danificada', q, 'borne-queimado', { borne: `dj:${q}:out` }));
    expect(danosDe(morto)[q]).toMatchObject({ tipo: 'protecao-danificada', dados: { modo: 'aberto' } });
    expect(Object.keys(danosDe(morto))).toEqual([q]); // os dois eventos sao a mesma peca
    expect(R(morto).nos[`mod:${cx}:F`]).toBeNull();
    expect(alternarComponente(morto, q)).toBe(morto);
    const colado = com(alternarComponente(e, q), ev('protecao-danificada', q, 'curto', { correnteA: 3400, capacidadeA: 3000 }));
    expect(danoDe(colado, q).dados.modo).toBe('colado');
    expect(R(colado).nos[`mod:${cx}:F`]).toBeCloseTo(220, 0); // "desligado" e com tensao
    expect(textoDano(colado, q, regras).causa).toMatch(/3\.400 A; ele corta até 3\.000 A/);
  });
  it('borne -> peca: tomada, disjuntor, emenda, barramento e padrao', () => {
    expect(['mod:cx-p3:F', 'dj:Q2:in:1', 'em:cx-p3:EM1:2', 'barra-neutro-B1:3', 'mod:padrao:N'].map(alvoDoBorne)).toEqual(['cx-p3', 'Q2', 'em:cx-p3:EM1', 'barra:B1', 'PADRAO']);
    const { e, fF, cx } = circuito('tomada-20');
    expect(R(com(e, ev('borne-queimado', 'barra-neutro-B1:1'))).nos[`mod:${cx}:N`]).toBeNull();
    let x = com(e, ev('borne-queimado', 'mod:padrao:F'));
    expect(R(x).nos[`mod:${cx}:F`]).toBeNull();
    x = energizar(trocarPeca(x, 'PADRAO'), fase, regras);
    expect(danosDe(x)).toEqual({});
    expect(R(x).nos[`mod:${cx}:F`]).toBeCloseTo(220, 0);
    x = colocarEmenda(e, cx, 'conector', 2);
    x = com(x, ev('borne-queimado', `em:${cx}:EM1:1`));
    expect(danoDe(x, `em:${cx}:EM1`)).toBeTruthy();
    expect(danosDe(energizar(removerEmenda(x, cx, 'EM1'), fase, regras))).toEqual({});
    expect(aplicarEventos(e, [ev('fio-isolacao', 'F99'), ev('desarme', 'Q1')], fase, regras)).toBe(e);
    void fF;
  });
});

describe('dano nao volta sozinho', () => {
  const queimado = () => {
    const c = circuito('tomada-20', { correnteA: 40 });
    return { ...c, antes: c.e, e: com(c.e, ev('fio-isolacao', c.fF, 'sobrecarga', { correnteA: 38 }), ev('borne-queimado', `mod:${c.cx}:F`, 'mau-contato'), ev('protecao-danificada', c.q, 'borne-queimado')) };
  };
  it('save, mover, religar e trocar o fornecimento mantem', () => {
    const { e, q, fF, cx } = queimado();
    const alvos = [fF, cx, q].sort();
    const caixa = new Map();
    const st = { setItem: (k, v) => caixa.set(k, v), getItem: (k) => caixa.get(k) ?? null };
    salvarLivre(st, 'banheiro', e);
    const lido = carregarLivre(st, 'banheiro').estado;
    expect(Object.keys(danosDe(energizar(lido, fase, regras))).sort()).toEqual(alvos);
    expect(lido.livre.prejuizo).toEqual(e.livre.prejuizo);
    expect(Object.keys(danosDe(energizar(moverComponente(e, q, 8), fase, regras))).sort()).toEqual(alvos);
    expect(Object.keys(danosDe(energizar(definirFornecimento(e, 'bi127'), fase, regras))).sort()).toEqual(alvos);
  });
  it('save antigo abre sem dano; dano invalido sai', () => {
    const caixa = new Map();
    const st = { setItem: (k, v) => caixa.set(k, v), getItem: (k) => caixa.get(k) ?? null };
    salvarLivre(st, 'banheiro', criarEstadoLivre(fase));
    expect(carregarLivre(st, 'banheiro').estado.livre.danos).toBeUndefined();
    salvarLivre(st, 'banheiro', { ...criarEstadoLivre(fase), livre: { ...criarEstadoLivre(fase).livre, danos: { F1: 3 }, prejuizo: { material: 'x' } } });
    expect(carregarLivre(st, 'banheiro').estado.livre).toMatchObject({ prejuizo: { material: 0, aparelhos: 0 } });
    expect(danosDe(carregarLivre(st, 'banheiro').estado)).toEqual({});
  });
  it('desfazer: foto de antes do dano continua queimada; trocar e desfazer traz a peca velha queimada', () => {
    const { e, antes, fF, cx, q } = queimado();
    const desfazer = (foto, atual) => energizar(reporDanos({ ...foto, livre: { ...foto.livre, energia: atual.livre.energia } }, atual), fase, regras);
    expect(Object.keys(danosDe(desfazer(antes, e))).sort()).toEqual([fF, cx, q].sort());
    // Tira o fio e passa outro: o id e o mesmo, mas o fio e novo.
    const sem = energizar(removerFio(e, fF), fase, regras);
    expect(danoDe(sem, fF)).toBeNull();
    const novo = energizar(passarFio(sem, fase, regras, { secaoMm2: 6, cor: 'preto' }, 'quadro', cx).estado, fase, regras);
    expect(danoDe(novo, novo.livre.fios.at(-1).id)).toBeNull();
    // Foto antiga (de antes de queimar) por cima do fio novo: volta o fio velho, queimado.
    const volta = desfazer(antes, novo);
    expect(danoDe(volta, fF)).toMatchObject({ tipo: 'fio-isolacao' });
    expect(volta.livre.prejuizo).toEqual(e.livre.prejuizo);
    // E tirar de novo e desfazer de novo tambem.
    const outra = energizar(removerFio(volta, fF), fase, regras);
    expect(danoDe(desfazer(volta, outra), fF)).toMatchObject({ tipo: 'fio-isolacao' });
    // Modulo: a caixa e a mesma, a tomada e outra.
    const semTomada = energizar(removerModulo(e, cx), fase, regras);
    const nova = energizar(colocarPonto(semTomada, fase, 'tomada-20', null, { caixaId: cx }).estado, fase, regras);
    expect(danoDe(nova, cx)).toBeNull();
    expect(nova.livre.energia.termica?.registro?.[`borne-queimado:mod:${cx}:F`]).toBeUndefined();
    expect(danoDe(desfazer(e, nova), cx)).toMatchObject({ tipo: 'borne-queimado' });
    expect(danosDe(energizar(removerPontoLivre(removerComponenteLivre(e, q), cx.slice(3)), fase, regras))).toEqual({});
  });
});

describe('cargas e aparelhos queimados', () => {
  it('aparelho: queimado em qualquer tomada ate trocar; prejuizo de aparelhos', () => {
    let { e, p } = circuito('tomada-20');
    e = definirFornecimento(e, 'bi127');
    // Fase com fase na tomada: 220 V para um aparelho de 127 V.
    e = plugarAparelho(e, p, 'geladeira', regras).estado;
    e = com(e, ev('carga-queimada', p, 'sobretensao', { tensaoV: 220, nominalV: 127, pontoId: p, aparelhoId: 'geladeira' }));
    const preco = regras.livre.aparelhos.lista.find((a) => a.id === 'geladeira').preco;
    expect(e.livre.prejuizo).toEqual({ material: 0, aparelhos: preco });
    const outra = plugarAparelho(tirarAparelho(e, p), p, 'geladeira', regras).estado;
    expect(outra.livre.energia.queimados[p]).toMatchObject({ tensaoV: 220 });
    expect(plugarAparelho(e, p, 'tv', regras).estado.livre.energia.queimados[p]).toBeUndefined();
    const trocada = trocarPeca(outra, 'ap:geladeira');
    expect(trocada.livre.energia.queimados[p]).toBeUndefined();
    expect(danosDe(trocada)).toEqual({});
    expect(trocada.livre.prejuizo.aparelhos).toBe(preco);
  });
  it('resistencia e lampada: ligar e desligar nao conserta, Remover troca, o desfazer traz a queimada', () => {
    let { e, p, cx } = circuito('chuveiro', { correnteA: 32, secao: 6 });
    e = { ...e, livre: { ...e.livre, energia: { ...e.livre.energia, queimados: { [p]: { tensaoV: 220, nominalV: 127 } } } } };
    e = com(e, ev('carga-queimada', p, 'sobretensao', { tensaoV: 220, nominalV: 127, pontoId: p }));
    expect(danoDe(e, `carga:${p}`)).toBeTruthy();
    expect(alternarAparelho(e, p)).toBe(e);
    expect(energizar(definirFornecimento(e, 'bi127'), fase, regras).livre.energia.queimados[p]).toBeTruthy();
    expect(alvosDoItem(e, { tipo: 'caixa', id: cx })).toEqual([`carga:${p}`]);
    const boa = energizar(tirarDanificado(e, `carga:${p}`), fase, regras);
    expect(energiaLivre(boa, fase, regras).chuveiros[p].ligado).toBe(true);
    const volta = energizar(reporDanos({ ...e, livre: { ...e.livre, energia: boa.livre.energia } }, boa), fase, regras);
    expect(volta.livre.energia.queimados[p]).toBeTruthy();
    const semModulo = energizar(removerModulo(e, cx), fase, regras);
    expect(semModulo.livre.energia.queimados[p]).toBeUndefined();
  });
});

describe('custo, textos e avisos', () => {
  it('prejuizo do material uma vez por peca; a peca nova fica no orcamento', () => {
    const { e, fF, cx } = circuito('tomada-20', { correnteA: 40 });
    const preco = Math.round(precoDaPeca(e, fF, regras) * 100) / 100;
    expect(preco).toBeGreaterThan(0);
    let x = com(e, ev('fio-isolacao', fF));
    x = com(x, ev('fio-isolacao', fF), ev('fio-rompido', fF));
    expect(danoDe(x, fF).tipo).toBe('fio-rompido');
    expect(x.livre.prejuizo).toEqual({ material: preco, aparelhos: 0 });
    expect(textoPrejuizo(x)).toMatch(/material R\$ .* aparelhos R\$ 0,00/);
    const total = orcamentoLivre(x, fase, regras).total;
    const sem = energizar(removerFio(x, fF), fase, regras);
    expect(orcamentoLivre(sem, fase, regras).total).toBeLessThan(total);
    const novo = passarFio(sem, fase, regras, { secaoMm2: 2.5, cor: 'preto' }, 'quadro', cx).estado;
    expect(orcamentoLivre(novo, fase, regras).total).toBeCloseTo(total, 1);
    expect(novo.livre.prejuizo.material).toBe(preco);
  });
  it('tutorial: o cartao explica o que queimou, aponta a troca e segue depois dela', () => {
    const { e, cx } = circuito('tomada-20');
    const cartao = (x) => estadoDoTutorial(contextoTutorial(x, fase, regras), { ...criarProgresso(), passo: 12 });
    const ruim = cartao(com(e, ev('borne-queimado', `mod:${cx}:F`, 'mau-contato', { correnteA: 18 })));
    expect(ruim.erros[0].texto).toMatch(/borne queimado.*18 A.*tire com Remover/);
    expect(ruim.material[0]).toBe('ferr:remover');
    expect(ruim.alvo.mundo.pos).toBeTruthy();
    const bom = cartao(energizar(tirarDanificado(com(e, ev('borne-queimado', `mod:${cx}:F`)), cx), fase, regras));
    expect(bom.material).not.toContain('ferr:remover');
    expect(bom.erros.some((x) => /queimado/.test(x.texto))).toBe(false);
  });
  it('Inspecao e ajuda (H) dizem a causa; conduite aponta o fio queimado', () => {
    const { e, fF, q } = circuito('tomada-20', { correnteA: 40 });
    const x = com(e, ev('fio-isolacao', fF, 'sobrecarga', { correnteA: 38 }), ev('protecao-danificada', q, 'borne-queimado'));
    const insp = inspecionarLivre(x, fase, regras).map((i) => i.texto);
    expect(insp.some((t) => /capa derretida.*38 A/.test(t))).toBe(true);
    expect(insp.some((t) => /Disjuntor Q2 \(C40\): derretido/.test(t))).toBe(true);
    expect(ajudaDoItem(x, fase, regras, { tipo: 'fio', id: fF }).linhas.join(' ')).toMatch(/não protege esse fio/);
    expect(ajudaDoItem(x, fase, regras, { tipo: 'componente', id: q }).linhas[0]).toMatch(/derretido/);
    const el = x.livre.fios.find((f) => f.id === fF).eletrodutos[0];
    expect(alvosDoItem(x, { tipo: 'eletroduto', id: el })).toEqual([fF]);
  });
});

describe('vivendo o erro', () => {
  it('fio fino com disjuntor grande: avisa, derrete, da curto; trocar sem corrigir queima de novo', () => {
    let { e, fF, fN, cx } = circuito('chuveiro', { correnteA: 40, secao: 1.5 });
    let avisou = false;
    for (let i = 0; i < 400 && !danoDe(e, fF); i++) {
      if (sinaisDePerigo(e, fase, regras).some((s) => s.alvo === fF)) avisou = true;
      e = viver(e, 0.25).e;
    }
    expect(avisou).toBe(true);
    expect(danoDe(e, fF)).toMatchObject({ causa: 'sobrecarga' });
    expect(danoDe(e, fN)).toBeTruthy();
    // O mesmo erro de novo.
    const refazer = (secao) => {
      let x = energizar(tirarDanificado(tirarDanificado(e, fF), fN), fase, regras);
      let a, b;
      [x, a] = fio(x, 'quadro', cx, secao, 'preto');
      [x, b] = fio(x, 'quadro', cx, secao, 'azul-claro');
      for (const [p, bo] of [[`${a}@quadro`, 'dj:Q2:out'], [`${b}@quadro`, 'barra-neutro-B1:1'], [`${a}@${cx}`, `mod:${cx}:F`], [`${b}@${cx}`, `mod:${cx}:N`]]) x = ligarPonta(x, p, bo);
      for (const id of ['Q1', 'Q2']) if (estadoComponente(x, id) !== 'ligado') x = energizar(alternarComponente(x, id), fase, regras);
      if (estadoComponente(x, 'PADRAO') !== 'ligado') x = energizar(alternarComponente(x, 'PADRAO'), fase, regras);
      expect(danosDe(x)).toEqual({});
      return viver(x, 90).e;
    };
    expect(Object.keys(danosDe(refazer(1.5))).length).toBeGreaterThan(0);
    const certo = refazer(6);
    expect(danosDe(certo)).toEqual({});
    expect(energiaLivre(certo, fase, regras).chuveiros[cx.slice(3)].ligado).toBe(true);
  });
  it('borne frouxo com carga alta queima; o fio e o disjuntor ficam; peca nova bem apertada aguenta', () => {
    let { e, cx, fF, fN } = circuito('chuveiro', { correnteA: 32, secao: 6, frouxo: true });
    e = viver(e, 15).e;
    expect(Object.keys(danosDe(e))).toEqual([cx]);
    expect(danoDe(e, cx).dados.motivo).toBe('frouxo');
    expect(fraseDano(e, cx, regras)).toMatch(/Esquentou com 2\d.* A: parafuso frouxo/);
    e = energizar(tirarDanificado(e, cx), fase, regras);
    e = colocarPonto(e, fase, 'chuveiro', null, { caixaId: cx }).estado;
    for (const [p, b] of [[fF, 'F'], [fN, 'N']]) e = ligarPonta(e, `${p}@${cx}`, `mod:${cx}:${b}`);
    expect(danosDe(viver(apertar(e, `mod:${cx}:F`), 30).e)).toEqual({});
  });
  it('tomada: borne frouxo com o aquecedor ligado ate queimar', () => {
    let { e, p, cx } = circuito('tomada-20', { correnteA: 20, frouxo: true });
    e = plugarAparelho(e, p, 'inducao', regras).estado; // 3500 W em 220 V: 16 A x 100 mΩ de contato = 25 W no borne
    e = viver(energizar(e, fase, regras), 40).e;
    expect(danoDe(e, cx)).toMatchObject({ tipo: 'borne-queimado', causa: 'mau-contato', dados: { motivo: 'frouxo' } });
    expect(energiaLivre(e, fase, regras).tomadas[p].ligada).toBe(false);
  });
  it('luz normal: nada queima', () => {
    const { e, q, pI } = montarLuz();
    const x = viver(ligarTudo(e, q, pI), 20).e;
    expect(x.livre.danos).toBeUndefined();
  });
});
