// Modelo do modo Livre (src/jogo/livre.js): casa do zero (padrao de entrada, quadro e geral do jogador), colocar,
// remover, eletroduto, fio, energia ao vivo, desfazer e save.
import { avancarFisica } from '../src/jogo/fisica.js';
import { describe, it, expect } from 'vitest';
import banheiro from '../fases/banheiro.json';
import regras from '../regras/regras.json';
import {
  criarEstadoLivre, colocarPonto, colocarComponente, tracarEletrodutoLivre, passarFio, removerPontoLivre, removerEletrodutoLivre,
  removerFio, alternarComponente, alternarInterruptorLivre, alternarAparelho, energizar, energiaLivre, circuitosLivres,
  orcamentoLivre, salvarLivre, carregarLivre, catalogoLivre, validarColocacao, BARRA_PADRAO, removerComponenteLivre,
  prepararFaseLivre, colocarQuadro, validarQuadro, removerQuadroLivre, faseDoLivre, precoComponente, PADRAO_LIVRE,
} from '../src/jogo/livre.js';
import { decapar, ligar, apertar, fiosDaObra, montagemDe, colocarModulo, bornesDaCaixa } from '../src/jogo/montagem.js';
import { criarJogo } from '../src/jogo/estado.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';

import { fase, POS, GERAL_2P, colocar, fio, ligarPonta, comQuadro, caboDeEntrada, montarLuz, ligarTudo, rabichoQuadro, pente } from './fixtures/livreDoZero.js';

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
    let e = comQuadro();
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
    expect(en.componentes).toEqual({ [PADRAO_LIVRE]: 'ligado', Q1: 'ligado', [q]: 'ligado' });
    expect(en.geral).toBe('Q1');
    expect(en.entrada).toMatchObject({ quadro: true, fios: ['F1', 'F2', 'F3'] });
    expect(en.entrada.tensaoQuadroV).toBe(220);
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
    // Rodada 23: curto no fio curto do banheiro (> 472 A): passa do magnetico do geral C40 e do padrao C63 tambem (caem juntos).
    expect(depois.livre.energia.componentes.Q1).toBe('desarmado');
    expect(depois.livre.energia.ultimo.outros).toEqual(['Q1', 'PADRAO']);
    expect(depois.livre.energia.padrao).toBe('desarmado');
    expect(depois.livre.energia.ultimo).toMatchObject({ protecaoId: q, motivo: 'curto', entre: 'neutro' });
    expect(depois.livre.energia.ultimo.lugares).toContain(cxL);
    expect(energiaLivre(depois, fase, regras).luzes).toEqual([]);
    // Rearmar sem tirar o curto: desarma de novo. Tirando o fio: liga.
    const religar = (x) => [PADRAO_LIVRE, 'Q1', q].reduce(alternarComponente, x);
    const rearma = energizar(religar(depois), fase, regras);
    expect(rearma.livre.energia.componentes[q]).toBe('desarmado');
    expect(rearma.livre.energia.eventos).toBe(6);
    const certo = energizar(religar(removerFio(depois, f)), fase, regras);
    expect(certo.livre.energia.componentes[q]).toBe('ligado');
    expect(energiaLivre(certo, fase, regras).luzes).toHaveLength(1);
  });

  it('borne frouxo e cobre exposto avisam ao energizar; sem descascar nao faz contato', () => {
    let { e, q, pI, fN, fF, cxL } = montarLuz();
    e = decapar(e, fase, `${fN}@${cxL}`, 25); // cobre exposto no neutro: nao e fase, nao avisa choque
    e = decapar(e, fase, `${fF}@quadro`, 25); // fase com 25 mm descascados
    const en = energiaLivre(ligarTudo(e, q, pI), fase, regras);
    expect(en.avisos.some((a) => a.tipo === 'choque' && a.onde === 'quadro')).toBe(true);
    const semDecape = decapar(montarLuz().e, fase, `${fN}@${cxL}`, 0);
    expect(energiaLivre(ligarTudo(semDecape, q, pI), fase, regras).luzes).toEqual([]);
  });

  it('chuveiro: 2,5 mm2 num disjuntor de 40 A esquenta o fio; num de 16 A desarma por sobrecarga', () => {
    const montar = (correnteA) => {
      let e = comQuadro();
      let cx, p, q, fF, fN;
      e = colocarComponente(e, GERAL_2P).estado;
      e = caboDeEntrada(e, 'Q1').e;
      [e, cx, p] = colocar(e, 'chuveiro', POS.chuveiro);
      e = tracarEletrodutoLivre(e, fase, 'QD', [{ x: 45, y: 270, z: 60 }], cx, 32);
      ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA }));
      [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${q}:in`, 10);
      [e, fF] = fio(e, 'quadro', cx, 2.5, 'preto');
      [e, fN] = fio(e, 'quadro', cx, 2.5, 'azul-claro');
      e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
      e = ligarPonta(e, `${fF}@${cx}`, `mod:${cx}:F`);
      e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro-B1:1');
      e = ligarPonta(e, `${fN}@${cx}`, `mod:${cx}:N`);
      return { e: energizar(alternarComponente(alternarComponente(e, 'Q1'), q), fase, regras), p, q, fF };
    };
    const grande = montar(40);
    const en = energiaLivre(grande.e, fase, regras);
    expect(en.chuveiros[grande.p]).toMatchObject({ ligado: true, aquecendo: true });
    expect(en.fiosQuentes).toContain(grande.fF);
    expect(en.eletrodutosQuentes).toEqual(['E2']); // E1 e o conduite do cabo de entrada (10 mm2: nao esquenta)
    // Desligar o chuveiro: o fio esfria.
    expect(energiaLivre(alternarAparelho(grande.e, grande.p), fase, regras).fiosQuentes).toEqual([]);
    const pequeno = montar(16);
    // Rodada 23: 25 A num C16 nao cai na hora: o bimetal leva alguns minutos reais (segundos de jogo).
    expect(pequeno.e.livre.energia.componentes[pequeno.q]).toBe('ligado');
    const depois = avancarFisica(pequeno.e, 10, regras, fase);
    expect(depois.estado.livre.energia.componentes[pequeno.q]).toBe('desarmado');
    expect(depois.estado.livre.energia.ultimo.motivo).toBe('sobrecarga');
    expect(depois.eventos[0]).toMatchObject({ tipo: 'desarme', alvo: pequeno.q, causa: 'sobrecarga' });
  });

  it('DR no trilho: o neutro na barra geral (por fora do DR) desarma o DR', () => {
    let { e, q, pI, fN, fF } = montarLuz();
    // Tira o disjuntor e poe DR + disjuntor. Rodada 16: o jogador liga a entrada e a saida do DR com rabichos.
    e = removerComponenteLivre(e, q);
    let dr, q2;
    ({ estado: e, componenteId: dr } = colocarComponente(e, { tipo: 'dr', correnteA: 40, sensibilidadeMa: 30 }));
    ({ estado: e, componenteId: q2 } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 }));
    [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${dr}:in:1`);
    [e] = rabichoQuadro(e, 'azul-claro', 'dj:Q1:out:2', `dj:${dr}:in:2`);
    [e] = rabichoQuadro(e, 'preto', `dj:${dr}:out:1`, `dj:${q2}:in`);
    e = ligarPonta(e, `${fF}@quadro`, `dj:${q2}:out`);
    expect(circuitosLivres(e, fase, regras).find((c) => c.componenteId === q2).dr).toBe(true);
    const ligar3 = (x) => energizar(alternarInterruptorLivre(alternarComponente(alternarComponente(alternarComponente(x, 'Q1'), dr), q2), pI), fase, regras);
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
    expect(sem.instalacao.eletrodutos.map((k) => k.id)).toEqual(['E1', 'E2']);
    // entrada (F1-F3) + rabicho do neutro do geral (F4) + o neutro quadro -> luz (F7) + rabicho do C10 (F8)
    expect(sem.livre.fios.map((f) => f.id)).toEqual(['F1', 'F2', 'F3', 'F4', 'F7', 'F8']);
    expect(montagemDe(sem).caixas[cxI]).toBeUndefined();
    expect(montagemDe(sem).quadro.ligacoes.map((l) => l.fio)).toEqual(['F1@quadro', 'F2@quadro', 'F3@quadro', 'F4@quadro#1', 'F4@quadro#2', 'F7@quadro', 'F8@quadro#1', 'F8@quadro#2']);
    const semE2 = removerEletrodutoLivre(e, 'E2');
    expect(semE2.livre.fios.map((f) => f.id)).toEqual(['F1', 'F2', 'F3', 'F4', 'F6', 'F8']);
  });

  it('orcamento soma caixas, modulos, quadro, eletroduto e fio', () => {
    const { e } = montarLuz();
    const o = orcamentoLivre(e, fase, regras);
    expect(o.pontos).toBeGreaterThan(0);
    expect(o.quadro).toBe(89 + 2 * 14 + precoComponente(GERAL_2P, regras) + 16); // QDC 12 + 2 barramentos 8 furos + geral 2P C40 + C10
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
    dados.set(`simulador-eletricista:livre:${fase.id}`, '{"versao":2,"faseId":"banheiro","estado":{"modo":"livre"}}');
    expect(carregarLivre(storage, fase.id)).toBeNull();
    // Save da rodada 6 (v1: quadro e geral automaticos): a casa recomeca do zero, com aviso.
    dados.set(`simulador-eletricista:livre:${fase.id}`, JSON.stringify({ versao: 1, faseId: 'banheiro', estado: { modo: 'livre' } }));
    expect(carregarLivre(storage, fase.id)).toEqual({ reiniciado: true, versaoAntiga: 1 });
    expect(carregarLivre(null, fase.id)).toBeNull();
  });

  it('jogo com pos-processamento: a energia grava o desarme no mesmo aplicar; o close troca o modulo e o tipo acompanha', () => {
    const jogo = criarJogo(fase, { depois: (n) => energizar(n, fase, regras) });
    let { e, q, pI, cxL } = montarLuz();
    let f;
    [e, f] = fio(e, 'quadro', cxL, 1.5, 'preto');
    e = ligarPonta(e, `${f}@quadro`, `dj:${q}:out`);
    e = ligarPonta(e, `${f}@${cxL}`, `mod:${cxL}:N`);
    jogo.aplicar(() => alternarInterruptorLivre(alternarComponente(e, 'Q1'), pI));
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
    const { e, q, pI, fN, fF } = montarLuz();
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
    e2 = ligarPonta(e2, `${fF}@quadro`, `dj:${q2}:out`);
    expect(inspecionarLivre(e2, fase, regras).some((i) => i.tipo === 'aquecimento' && /maior do que o fio/.test(i.texto))).toBe(true);
  });
});

describe('modo Livre: a casa comeca do zero (rodada 7)', () => {
  it('so obra civil: sem quadro, sem caixa, sem lampada; o padrao de entrada fica na parede externa', () => {
    const e = criarEstadoLivre(fase);
    expect(e.livre.quadro).toBeNull();
    expect(e.instalacao.pontos).toEqual([]);
    expect(e.montagem.quadro.trilho).toEqual([]);
    expect(fase.geometria.quadro).toBeNull();
    expect([fase.geometria.bancada, fase.geometria.vaso]).toEqual([null, null]); // sem loucas: obra na fase da eletrica
    // A sugestao da planta (o antigo quadro) vira a entrada do padrao: face interna da parede do fundo do corredor.
    expect(fase.geometria.padrao).toMatchObject({ x: 50, z: 365, y: regras.livre.padrao.alturaEntradaCm, normal: { x: 0, y: 0, z: -1 }, origem: 'quadro-da-planta', comodo: 'corredor' });
    expect(fase.geometria.padrao.fora).toMatchObject({ x: 50, z: 380, normal: { x: 0, y: 0, z: 1 } });
    expect(prepararFaseLivre(fase, regras)).toBe(fase);
    const en = energiaLivre(e, fase, regras);
    expect(en).toMatchObject({ luzes: [], geral: null, entrada: { quadro: false, fios: [], tensaoQuadroV: 0 } });
    expect(en.componentes).toEqual({ [PADRAO_LIVRE]: 'ligado' });
    expect(inspecionarLivre(e, fase, regras).map((i) => i.texto)).toContain('Falta o quadro de distribuição: Material → Quadro e proteção, e embuta numa parede.');
    const semEntrada = inspecionarLivre(comQuadro(), fase, regras).map((i) => i.texto);
    expect(semEntrada.some((t) => /cabo de entrada/.test(t))).toBe(true);
  });

  it('sem quadro, nada liga: nao da para por disjuntor nem puxar fio do padrao para uma caixa', () => {
    let e = criarEstadoLivre(fase);
    let cxL;
    [e, cxL] = colocar(e, 'luz-teto', POS.luz);
    expect(colocarComponente(e, GERAL_2P).erro).toMatch(/quadro/);
    e = tracarEletrodutoLivre(e, fase, 'PD', [], cxL, 25);
    expect(e.instalacao.eletrodutos).toHaveLength(1);
    expect(passarFio(e, fase, regras, { secaoMm2: 2.5, cor: 'preto' }, 'padrao', cxL).erro).toMatch(/direto ao quadro/);
    expect(passarFio(e, fase, regras, { secaoMm2: 2.5, cor: 'preto' }, 'quadro', cxL).erro).toMatch(/quadro/);
    expect(energiaLivre(e, fase, regras).luzes).toEqual([]);
  });

  it('quadro sem cabo de entrada: tudo montado e ligado, mas nada acende', () => {
    const { e, q, pI } = montarLuz({ entrada: false });
    const en = energiaLivre(ligarTudo(e, q, pI), fase, regras);
    expect(en.luzes).toEqual([]);
    expect(en.entrada).toMatchObject({ quadro: true, fios: [], tensaoQuadroV: 0 });
    expect(en.componentes).toMatchObject({ Q1: 'ligado', [q]: 'ligado' });
  });

  it('geral instalado pelo jogador: com o cabo de entrada tudo funciona; geral ou padrao desligado apaga', () => {
    const { e, q, pI, pL } = montarLuz();
    const ligado = ligarTudo(e, q, pI);
    expect(energiaLivre(ligado, fase, regras).luzes).toEqual([pL]);
    expect(energiaLivre(alternarComponente(ligado, 'Q1'), fase, regras).luzes).toEqual([]); // geral desligado
    expect(energiaLivre(alternarComponente(ligado, PADRAO_LIVRE), fase, regras).luzes).toEqual([]); // padrao desligado
    expect(energiaLivre(ligado, fase, regras).entrada.tensaoQuadroV).toBe(220);
  });

  it('rodada 16: sem rabicho do geral nada liga (nao ha pente automatico, mesmo encostado no geral)', () => {
    const sem = montarLuz({ posicaoC10: 2, alimentarC10: false });
    expect(energiaLivre(ligarTudo(sem.e, sem.q, sem.pI), fase, regras).luzes).toEqual([]);
    const longe = montarLuz({ posicaoC10: 6 }); // com rabicho, qualquer posicao do trilho serve
    expect(energiaLivre(ligarTudo(longe.e, longe.q, longe.pI), fase, regras).luzes).toEqual([longe.pL]);
  });

  it('curto no cabo de entrada (fase na barra de terra): so com o terra da haste ligado; desarma o disjuntor do padrao', () => {
    let e = comQuadro();
    e = tracarEletrodutoLivre(e, fase, 'PD', [], 'QD', 32);
    let f, t;
    [e, f] = fio(e, 'padrao', 'quadro', 10, 'preto');
    e = ligarPonta(e, `${f}@padrao`, 'mod:padrao:F');
    e = energizar(ligarPonta(e, `${f}@quadro`, 'barra-terra-B2:1'), fase, regras);
    expect(e.livre.energia.padrao).toBe('ligado'); // a barra de terra nao vem ligada na haste: fase solta
    [e, t] = fio(e, 'padrao', 'quadro', 10, 'verde-amarelo');
    e = ligarPonta(e, `${t}@padrao`, 'mod:padrao:PE');
    e = energizar(ligarPonta(e, `${t}@quadro`, 'barra-terra-B2:8'), fase, regras);
    expect(e.livre.energia.padrao).toBe('desarmado');
    expect(e.livre.energia.ultimo).toMatchObject({ protecaoId: PADRAO_LIVRE, motivo: 'curto', entre: 'terra', lugares: ['padrao'] });
  });

  it('quadro: so na parede, inteiro na parede, um por casa, longe das caixas e da entrada do padrao; 24 modulos cabe mais', () => {
    let e = criarEstadoLivre(fase);
    expect(validarQuadro(e, fase, regras, 12, POS.luz)).toMatch(/parede/);
    expect(validarQuadro(e, fase, regras, 12, { x: 5, y: 150, z: 365 })).toMatch(/Não cabe/);
    expect(validarQuadro(e, fase, regras, 12, { x: 60, y: 200, z: 365 })).toMatch(/padrão/);
    e = comQuadro(e);
    expect(validarQuadro(e, fase, regras, 12, POS.tomada)).toMatch(/Já tem/);
    expect(faseDoLivre(fase, e).geometria.quadro).toMatchObject({ x: 120, z: 365, yCentroCm: 150, voltadoPara: '-z', modulos: 12, larguraCm: 30 });
    expect(faseDoLivre(fase, e)).toBe(faseDoLivre(fase, e));
    let n = 0;
    while (!colocarComponente(e, GERAL_2P).erro) {
      e = colocarComponente(e, GERAL_2P).estado;
      n++;
    }
    expect(n).toBe(6); // 12 modulos / 2P
    let g = comQuadro(criarEstadoLivre(fase), 24);
    for (let i = 0; i < 12; i++) g = colocarComponente(g, GERAL_2P).estado;
    expect(g.montagem.quadro.trilho).toHaveLength(12);
  });

  it('remover o quadro leva componentes, conduites que chegam nele e os fios', () => {
    const { e } = montarLuz();
    const sem = removerQuadroLivre(e);
    expect(sem.livre.quadro).toBeNull();
    expect(sem.montagem.quadro.trilho).toEqual([]);
    expect(sem.instalacao.eletrodutos.map((k) => k.id)).toEqual(['E3']); // so luz -> interruptor
    expect(sem.livre.fios.map((f) => f.id)).toEqual(['F6']);
    expect(energiaLivre(sem, fase, regras).entrada.quadro).toBe(false);
  });
});

// ---------- rodada 12: emendas (conector de alavanca e emenda torcida com fita) ----------
import { colocarEmenda, torcerEmenda, passarFita, ocupacaoCaixa, desligar, guardarNaCaixa } from '../src/jogo/montagem.js';
import { dicaEmenda, etiquetarItem } from '../src/jogo/etiquetas.js';

/** Fase do quadro ate a octogonal de passagem, conectores de 3 vias (fase e neutro) derivando para duas lampadas. */
function derivacao({ decapeL1 = 11, fechar = true } = {}) {
  let e = comQuadro();
  let geral, q, cxO, cxA, cxB, pA, pB;
  ({ estado: e, componenteId: geral } = colocarComponente(e, GERAL_2P));
  e = caboDeEntrada(e, geral).e;
  ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 }));
  [e] = rabichoQuadro(e, 'preto', `dj:${geral}:out:1`, `dj:${q}:in`); // rodada 16: alimentacao a mao
  [e, cxO] = colocar(e, 'caixa-octogonal', { x: 100, y: 270, z: 60 });
  [e, cxA, pA] = colocar(e, 'luz-teto', { x: 60, y: 270, z: 180 });
  [e, cxB, pB] = colocar(e, 'luz-teto', { x: 150, y: 270, z: 180 });
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cxO, 25);
  e = tracarEletrodutoLivre(e, fase, cxO, [], cxA, 25);
  e = tracarEletrodutoLivre(e, fase, cxO, [], cxB, 25);
  let fF, fN, fFA, fNA, fFB, fNB;
  [e, fF] = fio(e, 'quadro', cxO, 1.5, 'preto');
  [e, fN] = fio(e, 'quadro', cxO, 1.5, 'azul-claro');
  [e, fFA] = fio(e, cxO, cxA, 1.5, 'preto');
  [e, fNA] = fio(e, cxO, cxA, 1.5, 'azul-claro');
  [e, fFB] = fio(e, cxO, cxB, 1.5, 'preto');
  [e, fNB] = fio(e, cxO, cxB, 1.5, 'azul-claro');
  e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
  e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro-B1:1');
  e = ligarPonta(e, `${fFA}@${cxA}`, `mod:${cxA}:F`);
  e = ligarPonta(e, `${fNA}@${cxA}`, `mod:${cxA}:N`);
  e = ligarPonta(e, `${fFB}@${cxB}`, `mod:${cxB}:F`);
  e = ligarPonta(e, `${fNB}@${cxB}`, `mod:${cxB}:N`);
  e = colocarEmenda(e, cxO, 'conector', 3); // EM1: fase
  e = colocarEmenda(e, cxO, 'conector', 3); // EM2: neutro
  const via = (em, n) => `em:${cxO}:${em}:${n}`;
  const liga = (e0, ponta, borne, mm = 11) => (fechar ? apertar : (x) => x)(ligar(decapar(e0, fase, ponta, mm), fase, ponta, borne), borne);
  e = liga(e, `${fF}@${cxO}`, via('EM1', 1));
  e = liga(e, `${fFA}@${cxO}`, via('EM1', 2), decapeL1);
  e = liga(e, `${fFB}@${cxO}`, via('EM1', 3));
  e = liga(e, `${fN}@${cxO}`, via('EM2', 1));
  e = liga(e, `${fNA}@${cxO}`, via('EM2', 2));
  e = liga(e, `${fNB}@${cxO}`, via('EM2', 3));
  e = guardarNaCaixa(e, cxO); // rodada 21: 2 emendas abrem puxadas; o eletricista empurra tudo de volta
  const ligado = energizar(alternarComponente(alternarComponente(e, 'Q1'), q), fase, regras);
  return { e, ligado, q, cxO, cxA, cxB, pA, pB, fF, fN, via };
}

describe('modo Livre: emendas (rodada 12)', () => {
  it('derivacao na octogonal: fase e neutro em conectores de 3 vias acendem as duas lampadas', () => {
    const { ligado, pA, pB, cxO } = derivacao();
    const en = energiaLivre(ligado, fase, regras);
    expect(en.luzes.sort()).toEqual([pA, pB].sort());
    expect(en.desarmes).toEqual([]);
    expect(en.avisos.filter((a) => a.onde === cxO)).toEqual([]);
    expect(inspecionarLivre(ligado, fase, regras).filter((i) => i.pontoId === cxO.slice(3))).toEqual([]);
    // As duas lampadas no mesmo circuito (o C10).
    expect(circuitosLivres(ligado, fase, regras)[0].pontos.sort()).toEqual([cxO.slice(3), pA, pB].sort());
  });

  it('conector cheio recusa mais fio; alavanca aberta e decape curto dao mau contato', () => {
    let { e, cxO, via } = derivacao();
    let f;
    e = tracarEletrodutoLivre(e, fase, cxO, [], colocar(e, 'tomada-10', POS.tomada)[1], 25);
    [e, f] = fio(e, cxO, e.instalacao.caixas.at(-1).id, 2.5, 'preto');
    const antes = decapar(e, fase, `${f}@${cxO}`, 11);
    expect(ligar(antes, fase, `${f}@${cxO}`, via('EM1', 2))).toBe(antes);
    expect(dicaEmenda(e, `${cxO}/EM1`)).toBe('Conector 3 vias · 3 fios (cheio)');
    const aberto = derivacao({ fechar: false }).ligado;
    expect(energiaLivre(aberto, fase, regras).luzes).toHaveLength(2);
    expect(energiaLivre(aberto, fase, regras).avisos.some((a) => a.tipo === 'aquecimento' && /alavanca/.test(a.texto))).toBe(true);
    const curto = derivacao({ decapeL1: 4 }).ligado;
    expect(energiaLivre(curto, fase, regras).avisos.some((a) => a.tipo === 'aquecimento' && /pouco cobre no conector/.test(a.texto))).toBe(true);
    expect(inspecionarLivre(curto, fase, regras).some((i) => i.tipo === 'aquecimento' && /pouco cobre no conector/.test(i.texto))).toBe(true);
  });

  it('emenda torcida: sem fita da choque, torcao curta esquenta, com fita fica ok', () => {
    const base = derivacao();
    let e = removerFio(base.e, base.fF); // tira a fase do conector EM1
    const { cxO, fF: _ } = base;
    let f;
    [e, f] = fio(e, 'quadro', cxO, 1.5, 'preto');
    e = ligarPonta(e, `${f}@quadro`, `dj:${base.q}:out`);
    // Fase nova emendada torcida com um fio que segue para a lampada A (tira o fio da A do conector).
    const fA = e.montagem.caixas[cxO].ligacoes.find((l) => l.borne === base.via('EM1', 2)).fio;
    e = desligar(e, fA);
    e = colocarEmenda(e, cxO, 'torcida');
    const t = `em:${cxO}:EM3`;
    e = ligar(decapar(e, fase, `${f}@${cxO}`, 15), fase, `${f}@${cxO}`, `${t}:1`);
    e = ligar(e, fase, fA, `${t}:1`); // via ocupada: vai para a proxima
    expect(e.montagem.caixas[cxO].ligacoes.filter((l) => l.borne.startsWith(t)).map((l) => l.borne)).toEqual([`${t}:1`, `${t}:2`]);
    const ligar2 = (x) => energizar(alternarComponente(alternarComponente(x, 'Q1'), base.q), fase, regras);
    expect(energiaLivre(ligar2(e), fase, regras).luzes).toEqual([]); // sem torcer nao junta
    const semFita = torcerEmenda(e, cxO, 'EM3', 1.5);
    expect(ligar(semFita, fase, `${f}@${cxO}`, `${t}:3`)).toBe(semFita); // torcida nao aceita mais ponta
    const en = energiaLivre(ligar2(semFita), fase, regras);
    expect(en.luzes).toContain(base.pA);
    expect(en.avisos.some((a) => a.tipo === 'choque' && /sem fita/.test(a.texto))).toBe(true);
    expect(inspecionarLivre(semFita, fase, regras).some((i) => i.tipo === 'choque' && /sem fita isolante/.test(i.texto))).toBe(true);
    const curta = passarFita(torcerEmenda(e, cxO, 'EM3', 0.4), cxO, 'EM3', 2);
    const enC = energiaLivre(ligar2(curta), fase, regras);
    expect(enC.avisos.some((a) => a.tipo === 'aquecimento' && /torção curta/.test(a.texto))).toBe(true);
    expect(enC.avisos.some((a) => a.tipo === 'choque' && a.onde === cxO)).toBe(false);
    const ok = passarFita(semFita, cxO, 'EM3', 1.5);
    expect(energiaLivre(ligar2(ok), fase, regras).avisos.filter((a) => a.onde === cxO)).toEqual([]);
    expect(dicaEmenda(ok, `${cxO}/EM3`, regras)).toBe('Emenda torcida · 2 fios · com fita ✓');
    // Tirar uma ponta destorce.
    expect(desligar(ok, fA).montagem.caixas[cxO].emendas.find((x) => x.id === 'EM3')).toMatchObject({ torcaoS: 0, fitaS: 0 });
  });

  it('etiqueta no conector, caixa cheia e save v4 (v3 migra)', () => {
    const { e, cxO } = derivacao();
    const et = etiquetarItem(e, { tipo: 'emenda', id: `${cxO}/EM1` }, 'fas');
    expect(dicaEmenda(et, `${cxO}/EM1`)).toBe('Conector 3 vias · FAS + 3 fios (cheio)');
    // 6 pontas + 2 conectores = 8 de 12: cabe. Com mais 3 conectores de 5 vias (+6): cheia.
    expect(ocupacaoCaixa(et, fase, cxO, regras)).toMatchObject({ usado: 8, limite: 12, cheia: false });
    let cheia = et;
    for (let i = 0; i < 3; i++) cheia = colocarEmenda(cheia, cxO, 'conector', 5);
    expect(ocupacaoCaixa(cheia, fase, cxO, regras).cheia).toBe(true);
    expect(inspecionarLivre(cheia, fase, regras).some((i) => i.tipo === 'aviso' && /caixa cheia/.test(i.texto))).toBe(true);
    expect(orcamentoLivre(cheia, fase, regras).total).toBeGreaterThan(orcamentoLivre(et, fase, regras).total);
    // Save
    const mem = new Map();
    const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
    salvarLivre(st, fase.id, et);
    const lido = carregarLivre(st, fase.id).estado;
    expect(lido.montagem.caixas[cxO].emendas).toEqual(et.montagem.caixas[cxO].emendas);
    expect(lido.etiquetas[`em:${cxO}/EM1`]).toBe('FAS');
    // v3 (sem emendas) abre com as caixas sem emenda.
    const v3 = JSON.parse(mem.get(`simulador-eletricista:livre:${fase.id}`));
    v3.versao = 3;
    for (const c of Object.values(v3.estado.montagem.caixas)) delete c.emendas;
    mem.set(`simulador-eletricista:livre:${fase.id}`, JSON.stringify(v3));
    const mig = carregarLivre(st, fase.id).estado;
    expect(Object.values(mig.montagem.caixas).every((c) => Array.isArray(c.emendas) && !c.emendas.length)).toBe(true);
  });
});

// ---------- rodada 13: rabicho (fio curto dentro da mesma caixa) ----------
import { criarRabicho, comprimentoFio, ocupacaoEletroduto, VERSAO_LIVRE } from '../src/jogo/livre.js';
import { ondeDoFio } from '../src/jogo/montagem.js';
import { dicaComEtiqueta } from '../src/jogo/etiquetas.js';

/**
 * Luz na octogonal com derivacao por conector: fase do quadro -> conector 5 vias -> fio ao interruptor; o retorno volta
 * num conector de 2 vias e um rabicho branco leva ao bocal; neutro no conector de 3 vias e rabicho azul ate o bocal.
 */
function luzComRabicho({ secaoRabicho = 1.5 } = {}) {
  let e = comQuadro();
  let geral, q, cxI, cxL, pI, pL;
  ({ estado: e, componenteId: geral } = colocarComponente(e, GERAL_2P));
  e = caboDeEntrada(e, geral).e;
  ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 }));
  [e] = rabichoQuadro(e, 'preto', `dj:${geral}:out:1`, `dj:${q}:in`); // rodada 16: alimentacao a mao
  [e, cxI, pI] = colocar(e, 'interruptor-simples', POS.int);
  [e, cxL, pL] = colocar(e, 'luz-teto', POS.luz);
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cxL, 25);
  e = tracarEletrodutoLivre(e, fase, cxL, [], cxI, 25);
  let fF, fN, fI, fR, rR, rN;
  [e, fF] = fio(e, 'quadro', cxL, 1.5, 'preto');
  [e, fN] = fio(e, 'quadro', cxL, 1.5, 'azul-claro');
  [e, fI] = fio(e, cxL, cxI, 1.5, 'preto');
  [e, fR] = fio(e, cxI, cxL, 1.5, 'branco');
  e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
  e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro-B1:1');
  e = ligarPonta(e, `${fI}@${cxI}`, `mod:${cxI}:L`);
  e = ligarPonta(e, `${fR}@${cxI}`, `mod:${cxI}:R`);
  e = colocarEmenda(e, cxL, 'conector', 5); // EM1: fase
  e = colocarEmenda(e, cxL, 'conector', 3); // EM2: neutro
  e = colocarEmenda(e, cxL, 'conector', 2); // EM3: retorno
  const via = (em, n) => `em:${cxL}:${em}:${n}`;
  e = ligarPonta(e, `${fF}@${cxL}`, via('EM1', 1));
  e = ligarPonta(e, `${fI}@${cxL}`, via('EM1', 2));
  e = ligarPonta(e, `${fN}@${cxL}`, via('EM2', 1));
  e = ligarPonta(e, `${fR}@${cxL}`, via('EM3', 1));
  let r = criarRabicho(e, fase, regras, { secaoMm2: secaoRabicho, cor: 'branco' }, cxL);
  expect(r.erro).toBeUndefined();
  [e, rR] = [r.estado, r.fioId];
  r = criarRabicho(e, fase, regras, { secaoMm2: 1.5, cor: 'azul-claro' }, cxL, 15);
  [e, rN] = [r.estado, r.fioId];
  e = ligarPonta(e, `${rR}@${cxL}#1`, via('EM3', 2));
  e = ligarPonta(e, `${rR}@${cxL}#2`, `mod:${cxL}:F`);
  e = ligarPonta(e, `${rN}@${cxL}#1`, via('EM2', 2));
  e = ligarPonta(e, `${rN}@${cxL}#2`, `mod:${cxL}:N`);
  return { e, q, cxI, cxL, pI, pL, rR, rN, via };
}

describe('modo Livre: rabicho (rodada 13)', () => {
  it('rabicho nasce na mesma caixa com as duas pontas soltas; comprimento e custo pelo tamanho', () => {
    const { e, cxL, rR, rN } = luzComRabicho();
    const f = e.livre.fios.find((k) => k.id === rR);
    expect(f).toMatchObject({ de: cxL, ate: cxL, eletrodutos: [], rabicho: true, comprimentoCm: 20 });
    expect(fiosDaObra(e, fase).filter((p) => p.fioId === rR).map((p) => p.id)).toEqual([`${rR}@${cxL}#1`, `${rR}@${cxL}#2`]);
    expect(ondeDoFio(`${rR}@${cxL}#2`)).toBe(cxL);
    expect(comprimentoFio(e, regras, e.livre.fios.find((k) => k.id === rN))).toBeCloseTo(0.15);
    // Custo: 20 cm de 1,5 mm2 = 0,2 m x preco do fio.
    const sem = removerFio(e, rR);
    expect(orcamentoLivre(e, fase, regras).fios - orcamentoLivre(sem, fase, regras).fios).toBeCloseTo(0.2 * regras.precos.fioPorM['1.5'], 2);
    // Limites: 10 a 30 cm; caixa precisa existir; passarFio na mesma caixa sugere o rabicho.
    expect(criarRabicho(e, fase, regras, { secaoMm2: 1.5, cor: 'preto' }, cxL, 5).erro).toMatch(/10 a 30 cm/);
    expect(criarRabicho(e, fase, regras, { secaoMm2: 1.5, cor: 'preto' }, cxL, 31).erro).toMatch(/10 a 30 cm/);
    expect(criarRabicho(e, fase, regras, { secaoMm2: 1.5, cor: 'preto' }, 'cx-nada').erro).toBeTruthy();
    expect(passarFio(e, fase, regras, { secaoMm2: 1.5, cor: 'preto' }, cxL, cxL).erro).toMatch(/Rabicho/);
    // Ocupacao: cada rabicho conta 2 pontas (6 pontas de fio + 4 dos rabichos + conectores 2+1+1 + bocal 2).
    expect(ocupacaoCaixa(e, fase, cxL, regras)).toMatchObject({ pontas: 8, usado: 8 + 4 + 2 });
  });

  it('derivacao conector 5 vias -> rabicho -> bocal: a lampada acende pelo interruptor', () => {
    const { e, q, pI, pL, cxL } = luzComRabicho();
    const ligado = energizar(alternarInterruptorLivre(alternarComponente(alternarComponente(e, 'Q1'), q), pI), fase, regras);
    const en = energiaLivre(ligado, fase, regras);
    expect(en.luzes).toEqual([pL]);
    expect(en.desarmes).toEqual([]);
    expect(en.avisos.filter((a) => a.onde === cxL)).toEqual([]);
    const apagado = energizar(alternarComponente(alternarComponente(e, 'Q1'), q), fase, regras);
    expect(energiaLivre(apagado, fase, regras).luzes).toEqual([]);
    // Ponta do rabicho solta: a lampada nao acende.
    const solto = desligar(ligado, `${e.livre.fios.at(-1).id}@${cxL}#2`);
    expect(energiaLivre(solto, fase, regras).luzes).toEqual([]);
  });

  it('rabicho fino demais aquece (chuveiro 6 mm2 com rabicho de 1,5 mm2)', () => {
    let e = comQuadro();
    let cx, p, q, fF, fN;
    e = colocarComponente(e, GERAL_2P).estado;
    e = caboDeEntrada(e, 'Q1').e;
    [e, cx, p] = colocar(e, 'chuveiro', POS.chuveiro);
    e = tracarEletrodutoLivre(e, fase, 'QD', [{ x: 45, y: 270, z: 60 }], cx, 32);
    ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 32 }));
    [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${q}:in`, 10);
    [e, fF] = fio(e, 'quadro', cx, 6, 'preto');
    [e, fN] = fio(e, 'quadro', cx, 6, 'azul-claro');
    e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
    e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro-B1:1');
    e = ligarPonta(e, `${fN}@${cx}`, `mod:${cx}:N`);
    e = colocarEmenda(e, cx, 'conector', 2);
    e = ligarPonta(e, `${fF}@${cx}`, `em:${cx}:EM1:1`);
    const r = criarRabicho(e, fase, regras, { secaoMm2: 1.5, cor: 'preto' }, cx);
    e = ligarPonta(r.estado, `${r.fioId}@${cx}#1`, `em:${cx}:EM1:2`);
    e = ligarPonta(e, `${r.fioId}@${cx}#2`, `mod:${cx}:F`);
    const en = energiaLivre(energizar(alternarComponente(alternarComponente(e, 'Q1'), q), fase, regras), fase, regras);
    expect(en.chuveiros[p]).toMatchObject({ ligado: true, aquecendo: true });
    expect(en.fiosQuentes).toEqual([r.fioId]);
    expect(en.avisos.some((a) => a.tipo === 'aquecimento' && a.texto.startsWith(`Rabicho ${r.fioId}`))).toBe(true);
  });

  it('etiqueta no rabicho (mira e close) e save v6 (v4 migra)', () => {
    const { e, cxL, rR } = luzComRabicho();
    expect(dicaComEtiqueta(e, { tipo: 'fio', id: `${rR}@${cxL}#1` })).toBe('Rabicho 1,5 mm² branco · 20 cm');
    const et = etiquetarItem(e, { tipo: 'fio', id: `${rR}@${cxL}#2` }, 'ret');
    expect(dicaComEtiqueta(et, { tipo: 'fio', id: `${rR}@${cxL}#1` })).toBe('Rabicho 1,5 mm² branco · 20 cm · RET');
    const mem = new Map();
    const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
    salvarLivre(st, fase.id, et);
    expect(JSON.parse(mem.get(`simulador-eletricista:livre:${fase.id}`)).versao).toBe(VERSAO_LIVRE);
    const lido = carregarLivre(st, fase.id).estado;
    expect(lido.livre.fios.find((f) => f.id === rR)).toMatchObject({ rabicho: true, comprimentoCm: 20, de: cxL, ate: cxL });
    expect(lido.etiquetas[`fio:${rR}`]).toBe('RET');
    // v4 (sem rabicho) abre igual.
    const v4 = JSON.parse(mem.get(`simulador-eletricista:livre:${fase.id}`));
    v4.versao = 4;
    v4.estado.livre.fios = v4.estado.livre.fios.filter((f) => !f.rabicho);
    mem.set(`simulador-eletricista:livre:${fase.id}`, JSON.stringify(v4));
    const mig = carregarLivre(st, fase.id);
    // v4 -> v5 -> v6: a migracao do quadro manual acrescenta os rabichos do que era automatico (rodada 16).
    expect(mig.estado.livre.fios.length).toBeGreaterThanOrEqual(v4.estado.livre.fios.length);
    expect(mig.aviso).toMatch(/todo manual/);
  });
});

describe('modo Livre: remover um fio sozinho (rodada 13)', () => {
  it('tira o fio inteiro: as duas pontas, as ligacoes, a etiqueta e a ocupacao do eletroduto', () => {
    const { e, cxL, q } = luzComRabicho();
    const fF = e.livre.fios.find((f) => f.de === 'quadro' && !f.rabicho && f.cor === 'preto').id;
    const et = etiquetarItem(e, { tipo: 'fio', id: `${fF}@quadro` }, 'fas');
    expect(dicaComEtiqueta(et, { tipo: 'fio', id: `${fF}@${cxL}` })).toBe('Fio 1,5 mm² preto · FAS');
    const el = et.livre.fios.find((f) => f.id === fF).eletrodutos[0];
    const antes = ocupacaoEletroduto(et, regras, el);
    const sem = removerFio(et, fF);
    expect(sem.livre.fios.some((f) => f.id === fF)).toBe(false);
    expect(fiosDaObra(sem, fase).some((p) => p.fioId === fF)).toBe(false);
    expect(sem.montagem.quadro.ligacoes.some((l) => l.fio.startsWith(`${fF}@`))).toBe(false);
    expect(sem.montagem.caixas[cxL].ligacoes.some((l) => l.fio.startsWith(`${fF}@`))).toBe(false);
    expect(sem.etiquetas[`fio:${fF}`]).toBeUndefined();
    expect(ocupacaoEletroduto(sem, regras, el).n).toBe(antes.n - 1);
    // Sem a fase a lampada nao acende; o resto continua (o outro fio e o rabicho ficam).
    expect(sem.livre.fios.length).toBe(et.livre.fios.length - 1);
    const ligado = energizar(alternarComponente(alternarComponente(sem, 'Q1'), q), fase, regras);
    expect(energiaLivre(ligado, fase, regras).luzes).toEqual([]);
    // Rabicho tambem sai sozinho.
    const r = e.livre.fios.find((f) => f.rabicho).id;
    expect(removerFio(e, r).montagem.caixas[cxL].ligacoes.some((l) => l.fio.startsWith(`${r}@`))).toBe(false);
  });
});
