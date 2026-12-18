// Etapas 5, 6 e 9 (circuitos, fios, teste), pontuacao e salvamento. Tudo sem three.js.
// A montagem (etapas 7 e 8) tem testes proprios em montagem.test.js; aqui o teste usa a montagem certa por cima.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import fase from '../fases/banheiro.json';
import { criarEstado, irParaEtapa, progressoEtapa, concluirEtapa, voltarEtapa, etapaAtual } from '../src/jogo/estado.js';
import { montarExemplo, montarExemploCompleto, montarExemploComErrosMontado, montarExemploMontado, dimensionarExemplo, quadroExemplo } from '../src/jogo/exemplo.js';
import {
  criarCircuito, removerCircuito, atualizarCircuito, atribuirPonto, definirPotencia, definirComando, comandoPadrao,
  definirDR, modoDR, contarDRs, circuitosNoDRGeral, somaPotencia, rotaCircuito, sincronizarComprimentos, pendenciasDimensionar, secoesDisponiveis, disjuntoresDisponiveis,
} from '../src/jogo/circuitos.js';
import { adicionarCondutor, alterarCondutor, removerCondutor, puxarFios, fiosPuxados, erroPuxar, pendenciasFios } from '../src/jogo/fios.js';
import { alternarDisjuntor, alternarInterruptor, efeitosDoTeste, resultadoDoTeste, pendenciasTeste, GERAL, testeDe } from '../src/jogo/teste.js';
import { notaSeguranca, notaCusto, notaTempo, custoMaterial, custoReferencia, calcularPontuacao, avaliarObra } from '../src/jogo/pontuacao.js';
import { salvar, carregar, apagar, CHAVE_SAVE, VERSAO_SAVE } from '../src/jogo/salvamento.js';
import { distanciasAoQuadro, tracarEletroduto } from '../src/jogo/tracado.js';
import { idCaixa } from '../src/jogo/obra.js';

const base = () => irParaEtapa(montarExemplo(criarEstado(fase), fase), 'dimensionar');
const pid = (e, tipo) => e.instalacao.pontos.find((p) => p.tipo === tipo).id;
const completo = () => montarExemploCompleto(criarEstado(fase), fase); // etapas 2 a 6
const montado = () => montarExemploMontado(criarEstado(fase), fase); // etapas 2 a 8 (aprovado)
const comErros = () => montarExemploComErrosMontado(criarEstado(fase), fase); // erros de projeto, montagem certa
// O teste usa o disjuntor INSTALADO: muda o dimensionado e remonta o quadro com ele.
const comDisjuntor = (e, cid, disjuntorA) => quadroExemplo(atualizarCircuito(e, cid, { disjuntorA }), fase);
const ligarTudo = (estado) => {
  const r = resultadoDoTeste(estado, fase, regras);
  let e = alternarDisjuntor(estado, GERAL, r);
  for (const c of e.instalacao.circuitos) e = alternarDisjuntor(e, c.id, r);
  return { e, r };
};

describe('etapa 5: dimensionar circuitos', () => {
  it('cria C1, C2... e remove soltando os pontos', () => {
    let e = criarCircuito(criarCircuito(base(), 'iluminacao'), 'tue');
    expect(e.instalacao.circuitos.map((c) => [c.id, c.tipo])).toEqual([['C1', 'iluminacao'], ['C2', 'tue']]);
    e = atribuirPonto(e, pid(e, 'chuveiro'), 'C2');
    e = removerCircuito(e, 'C2');
    expect(e.instalacao.circuitos.map((c) => c.id)).toEqual(['C1']);
    expect(e.instalacao.pontos.find((p) => p.tipo === 'chuveiro').circuitoId).toBeNull();
    expect(criarCircuito(e).instalacao.circuitos[1].id).toBe('C2');
  });

  it('atribui ponto so a circuito existente e soma a potencia', () => {
    let e = criarCircuito(base(), 'tug');
    expect(atribuirPonto(e, pid(e, 'tomada'), 'C9')).toBe(e);
    e = atribuirPonto(e, pid(e, 'tomada'), 'C1');
    e = definirPotencia(e, pid(e, 'tomada'), '600');
    e = atribuirPonto(e, pid(e, 'luz'), 'C1');
    e = definirPotencia(e, pid(e, 'luz'), '100,5');
    expect(somaPotencia(e, 'C1')).toBe(700.5);
  });

  it('potencia vazia ou invalida vira null; interruptor nao tem potencia', () => {
    let e = definirPotencia(base(), pid(base(), 'tomada'), '600');
    expect(definirPotencia(e, pid(e, 'tomada'), '').instalacao.pontos.find((p) => p.tipo === 'tomada').potenciaVA).toBeNull();
    expect(definirPotencia(e, pid(e, 'tomada'), '-3').instalacao.pontos.find((p) => p.tipo === 'tomada').potenciaVA).toBeNull();
    expect(definirPotencia(e, pid(e, 'interruptor'), '50')).toBe(e);
  });

  it('guarda que o interruptor comanda a luz (padrao com uma luz so)', () => {
    let e = comandoPadrao(base());
    expect(e.instalacao.pontos.find((p) => p.tipo === 'interruptor').comandaId).toBe(pid(e, 'luz'));
    e = definirComando(e, pid(e, 'interruptor'), null);
    expect(e.instalacao.pontos.find((p) => p.tipo === 'interruptor').comandaId).toBeNull();
    expect(comandoPadrao(e)).toBe(e); // escolha do jogador (null) nao e sobrescrita
    expect(definirComando(e, pid(e, 'interruptor'), pid(e, 'tomada'))).toBe(e);
  });

  it('comprimento = Dijkstra ate o ponto mais distante, sem sobra; trajeto une os caminhos', () => {
    const e = dimensionarExemplo(base(), fase);
    const dist = distanciasAoQuadro(e, fase);
    const c1 = rotaCircuito(e, fase, 'C1');
    const dLuz = dist.get(idCaixa(pid(e, 'luz'))).comprimentoM;
    const dInt = dist.get(idCaixa(pid(e, 'interruptor'))).comprimentoM;
    expect(c1.comprimentoM).toBe(Math.max(dLuz, dInt));
    expect(c1.eletrodutos).toEqual(['E1', 'E2']);
    expect(e.instalacao.circuitos[0].comprimentoM).toBe(c1.comprimentoM);
    expect(rotaCircuito(e, fase, 'C2').eletrodutos).toEqual(['E1', 'E3']);
  });

  it('comprimento acompanha mudanca nos eletrodutos', () => {
    let e = dimensionarExemplo(base(), fase);
    const antes = e.instalacao.circuitos[2].comprimentoM;
    e = { ...e, instalacao: { ...e.instalacao, eletrodutos: e.instalacao.eletrodutos.filter((x) => x.id !== 'E4') } };
    e = sincronizarComprimentos(e, fase);
    expect(e.instalacao.circuitos[2].comprimentoM).toBeNull(); // chuveiro sem caminho
    e = tracarEletroduto(e, fase, 'QD', [{ x: 150, y: 270, z: 200 }], idCaixa(pid(e, 'chuveiro')), 25);
    e = sincronizarComprimentos(e, fase);
    expect(e.instalacao.circuitos[2].comprimentoM).toBeGreaterThan(antes);
  });

  it('pendencias: ponto sem circuito, sem potencia, campos do circuito e interruptor x luz', () => {
    let e = criarCircuito(base(), 'iluminacao');
    const textos = () => pendenciasDimensionar(e).map((p) => p.texto).join(' | ');
    expect(textos()).toMatch(/Pôr em um circuito: Tomada/);
    expect(textos()).toMatch(/Informar a potência: Chuveiro/);
    expect(textos()).toMatch(/C1: escolher a seção/);
    expect(textos()).toMatch(/C1: decidir se tem DR/);
    expect(textos()).toMatch(/Escolher a luz que Interruptor/);
    e = comandoPadrao(e);
    e = atribuirPonto(e, pid(e, 'interruptor'), 'C1');
    e = criarCircuito(e, 'iluminacao');
    e = atribuirPonto(e, pid(e, 'luz'), 'C2');
    expect(textos()).toMatch(/mesmo circuito/);
    expect(pendenciasDimensionar(dimensionarExemplo(base(), fase))).toEqual([]);
  });

  it('so conclui a etapa 5 sem pendencias', () => {
    const e = base();
    expect(concluirEtapa(e, fase)).toBe(e);
    const ok = dimensionarExemplo(e, fase);
    expect(etapaAtual(concluirEtapa(ok, fase)).id).toBe('fios');
    expect(progressoEtapa(ok, fase)).toMatchObject({ feitos: 4, total: 4, pendencias: [] });
  });

  it('listas de secao e disjuntor vem de regras.json', () => {
    expect(secoesDisponiveis(regras)).toEqual([1.5, 2.5, 4, 6, 10]);
    expect(disjuntoresDisponiveis(regras)).toEqual(regras.disjuntoresComerciaisA);
    expect(atualizarCircuito(criarCircuito(base()), 'C1', { secaoMm2: 4, disjuntorA: 32, temDR: true, lixo: 1 }).instalacao.circuitos[0])
      .toMatchObject({ secaoMm2: 4, disjuntorA: 32, temDR: true });
  });
});

describe('DR geral do quadro', () => {
  const tres = () => criarCircuito(criarCircuito(criarCircuito(base(), 'iluminacao'), 'tug'), 'tue');
  it('sem DR, DR proprio ou DR geral; valor invalido nao muda nada', () => {
    let e = tres();
    expect(modoDR(e.instalacao.circuitos[0])).toBeNull();
    e = definirDR(definirDR(definirDR(e, 'C1', 'geral'), 'C2', 'proprio'), 'C3', 'nenhum');
    const [c1, c2, c3] = e.instalacao.circuitos;
    expect([c1.temDR, c1.drGeral, modoDR(c1)]).toEqual([true, true, 'geral']);
    expect([c2.temDR, c2.drGeral, modoDR(c2)]).toEqual([true, false, 'proprio']);
    expect([c3.temDR, c3.drGeral, modoDR(c3)]).toEqual([false, false, 'nenhum']);
    expect(definirDR(e, 'C1', 'talvez')).toBe(e);
    expect(definirDR(e, 'C9', 'geral')).toBe(e);
    expect(pendenciasDimensionar(e).some((p) => /DR/.test(p.texto))).toBe(false);
    // Save antigo (sem drGeral) com temDR true continua sendo DR proprio.
    expect(modoDR({ temDR: true })).toBe('proprio');
  });

  it('custo: o DR geral conta uma vez; cada DR proprio conta um', () => {
    const doisNoGeral = definirDR(definirDR(definirDR(tres(), 'C1', 'geral'), 'C2', 'geral'), 'C3', 'proprio');
    expect(contarDRs(doisNoGeral.instalacao.circuitos)).toEqual({ proprios: 1, geral: 1 });
    expect(circuitosNoDRGeral(doisNoGeral.instalacao.circuitos)).toEqual(['C1', 'C2']);
    expect(contarDRs(definirDR(tres(), 'C1', 'nenhum').instalacao.circuitos)).toEqual({ proprios: 0, geral: 0 });
    const ref = completo();
    const proprios = ref.instalacao.circuitos.reduce((e, c) => definirDR(e, c.id, 'proprio'), ref);
    const m = (e) => custoMaterial(e, fase, regras);
    expect(m(proprios).total - m(ref).total).toBeCloseTo(2 * regras.precos.dr, 2);
    expect(m(proprios).itens.find((i) => i.chave === 'dr').quantidade).toBe(3);
    expect(m(proprios).itens.some((i) => i.chave === 'dr-geral')).toBe(false);
  });

  it('motor: circuito no DR geral conta como temDR (passa na area molhada); referencia aprovada', () => {
    const ref = montado();
    expect(ref.instalacao.circuitos.every((c) => modoDR(c) === 'geral')).toBe(true);
    expect(resultadoDoTeste(ref, fase, regras).aprovado).toBe(true);
    // Vale o quadro montado: sem DR na prancheta e o quadro remontado, C3 fica antes do DR (fora dele).
    expect(resultadoDoTeste(definirDR(ref, 'C3', 'nenhum'), fase, regras).aprovado).toBe(true);
    const sem = quadroExemplo(definirDR(ref, 'C3', 'nenhum'), fase);
    expect(resultadoDoTeste(sem, fase, regras).falhas.filter((f) => f.regra === 'dr_area_molhada').map((f) => f.circuitoId)).toEqual(['C3']);
  });
});

describe('etapa 6: passar fios', () => {
  const dim = () => irParaEtapa(dimensionarExemplo(base(), fase), 'fios');

  it('bancada: adiciona, altera (cor e secao livres) e remove condutores', () => {
    let e = adicionarCondutor(dim(), 'C1', 'fase');
    e = alterarCondutor(e, 'C1', 0, { cor: 'azul-claro', secaoMm2: '1.5' }); // errado, mas permitido
    expect(e.instalacao.circuitos[0].condutores).toEqual([{ funcao: 'fase', cor: 'azul-claro', secaoMm2: 1.5 }]);
    expect(alterarCondutor(e, 'C1', 0, { cor: 'roxo' })).toBe(e);
    expect(adicionarCondutor(e, 'C1', 'xyz')).toBe(e);
    expect(removerCondutor(e, 'C1', 0).instalacao.circuitos[0].condutores).toEqual([]);
  });

  it('puxar exige condutores completos e preenche eletrodutos[].circuitos pelo trajeto', () => {
    let e = dim();
    expect(erroPuxar(e, fase, 'C1')).toMatch(/bancada/);
    e = adicionarCondutor(e, 'C1', 'fase');
    expect(erroPuxar(e, fase, 'C1')).toMatch(/cor e seção/);
    expect(puxarFios(e, fase, 'C1')).toBe(e);
    e = alterarCondutor(e, 'C1', 0, { cor: 'preto', secaoMm2: 1.5 });
    e = puxarFios(e, fase, 'C1');
    expect(fiosPuxados(e, fase, 'C1')).toBe(true);
    expect(e.instalacao.eletrodutos.map((x) => [x.id, x.circuitos])).toEqual([['E1', ['C1']], ['E2', ['C1']], ['E3', []], ['E4', []]]);
  });

  it('mudar condutor ou trajeto depois de puxar pede puxar de novo', () => {
    let e = completo();
    expect(pendenciasFios(e, fase)).toEqual([]);
    e = alterarCondutor(e, 'C2', 0, { cor: 'vermelho' });
    expect(pendenciasFios(e, fase).map((p) => p.texto)).toEqual(['Puxar de novo: C2 (trajeto ou condutores mudaram)']);
    expect(completo().instalacao.eletrodutos.find((x) => x.id === 'E1').circuitos).toEqual(['C1', 'C2']);
  });
});

describe('etapa 9: ligar e testar', () => {
  it('instalacao correta: nada desarma, luz acende e o interruptor apaga', () => {
    const { e, r } = ligarTudo(irParaEtapa(montado(), 'testar'));
    expect(r.aprovado).toBe(true);
    const fx = efeitosDoTeste(e, fase, r);
    expect(fx.estados).toEqual({ geral: 'ligado', C1: 'ligado', C2: 'ligado', C3: 'ligado' });
    expect(fx.luzesAcesas).toEqual([pid(e, 'luz')]);
    expect(fx.aquecidos).toEqual([]);
    expect(fx.marcadores.every((m) => m.tipo === 'ok')).toBe(true);
    expect(pendenciasTeste(e)).toEqual([]);
    const apagado = alternarInterruptor(e, pid(e, 'interruptor'));
    expect(efeitosDoTeste(apagado, fase, r).luzesAcesas).toEqual([]);
  });

  it('com erros: aquecimento no trajeto do chuveiro, choque na tomada e no chuveiro, alerta de cor', () => {
    const { e, r } = ligarTudo(irParaEtapa(comErros(), 'testar'));
    const tipos = new Set(r.falhas.map((f) => f.tipo));
    expect([...tipos].sort()).toEqual(['aquecimento', 'choque', 'fora_da_norma']);
    const fx = efeitosDoTeste(e, fase, r);
    expect(fx.aquecidos).toEqual(['E4']);
    expect(fx.faiscas.sort()).toEqual([pid(e, 'chuveiro'), pid(e, 'tomada')].sort());
    expect(fx.marcadores.find((m) => m.pontoId === pid(e, 'tomada')).tipos).toEqual(['choque', 'alerta']); // sem terra + neutro preto
    expect(fx.luzesAcesas).toEqual([pid(e, 'luz')]); // C1 esta certo
  });

  it('chuveiro: seco desligado, agua com o circuito certo, brasa e faisca com erro, seco sem neutro ou com desarme', () => {
    const ch = (e, r) => efeitosDoTeste(e, fase, r).chuveiros[pid(e, 'chuveiro')];
    const e0 = irParaEtapa(montado(), 'testar');
    const r0 = resultadoDoTeste(e0, fase, regras);
    expect(ch(e0, r0)).toEqual({ energizado: false, agua: false, aquecendo: false, choque: false });
    expect(ch(ligarTudo(e0).e, r0)).toEqual({ energizado: true, agua: true, aquecendo: false, choque: false });
    const { e: e1, r: r1 } = ligarTudo(irParaEtapa(comErros(), 'testar'));
    expect(ch(e1, r1)).toEqual({ energizado: true, agua: true, aquecendo: true, choque: true }); // 2,5 mm2 em 32 A, sem DR
    // Sem neutro: o circuito nao fecha.
    let e2 = removerCondutor(irParaEtapa(montado(), 'fios'), 'C3', 1);
    e2 = irParaEtapa(puxarFios(e2, fase, 'C3'), 'testar');
    const l2 = ligarTudo(e2);
    expect(ch(l2.e, l2.r)).toMatchObject({ energizado: true, agua: false });
    // Disjuntor de 10 A (instalado) desarma: sem agua.
    const e3 = irParaEtapa(comDisjuntor(montado(), 'C3', 10), 'testar');
    const l3 = ligarTudo(e3);
    expect(ch(l3.e, l3.r).agua).toBe(false);
  });

  it('nada aparece com o circuito desligado', () => {
    const e0 = irParaEtapa(comErros(), 'testar');
    const r = resultadoDoTeste(e0, fase, regras);
    const e = alternarDisjuntor(e0, 'C3', r); // geral desligado
    const fx = efeitosDoTeste(e, fase, r);
    expect(fx.aquecidos).toEqual([]);
    expect(fx.faiscas).toEqual([]);
    expect(pendenciasTeste(e).length).toBe(4);
  });

  it('disjuntor pequeno demais desarma ao ligar (e de novo a cada tentativa)', () => {
    let e = irParaEtapa(comDisjuntor(montado(), 'C3', 10), 'testar');
    const r = resultadoDoTeste(e, fase, regras);
    expect(r.falhas.some((f) => f.tipo === 'desarme' && f.circuitoId === 'C3')).toBe(true);
    e = alternarDisjuntor(alternarDisjuntor(e, GERAL, r), 'C3', r);
    expect(testeDe(e).disjuntores.C3).toBe('desarmado');
    expect(testeDe(e).testados.C3).toBe(true);
    e = alternarDisjuntor(e, 'C3', r);
    expect(testeDe(e).tentativas.C3).toBe(2);
  });

  it('voltar da etapa 9 desliga o quadro e mantem o trabalho', () => {
    const { e } = ligarTudo(irParaEtapa(montado(), 'testar'));
    const v = voltarEtapa(e);
    expect(v.teste).toBeNull();
    expect(v.instalacao).toBe(e.instalacao);
    expect(irParaEtapa(e, 'eletrodutos').teste).toBeNull();
  });
});

describe('pontuacao', () => {
  it('seguranca perde por tipo de falha e aviso (minimo 0)', () => {
    const f = (tipo) => ({ tipo });
    expect(notaSeguranca({ falhas: [], avisos: [] }, regras)).toBe(100);
    expect(notaSeguranca({ falhas: [f('desarme'), f('fora_da_norma')], avisos: [{}] }, regras)).toBe(100 - 15 - 10 - 3);
    expect(notaSeguranca({ falhas: [f('choque'), f('choque'), f('aquecimento')], avisos: [] }, regras)).toBe(0);
  });

  it('custo: 100 ate 110% da referencia, 0 em 200%', () => {
    expect(notaCusto(100, 100, regras)).toBe(100);
    expect(notaCusto(110, 100, regras)).toBe(100);
    expect(notaCusto(155, 100, regras)).toBe(50);
    expect(notaCusto(250, 100, regras)).toBe(0);
  });

  it('tempo: 100 ate 15 min, 0 em 60 min', () => {
    expect(notaTempo(15 * 60, regras)).toBe(100);
    expect(notaTempo(37.5 * 60, regras)).toBe(50);
    expect(notaTempo(90 * 60, regras)).toBe(0);
  });

  it('material da referencia: eletroduto por diametro, fio com sobras, caixas, modulos, espelhos, disjuntores e DR instalados', () => {
    const e = montado();
    const m = custoMaterial(e, fase, regras);
    const item = (g, k) => m.itens.find((i) => i.grupo === g && i.chave === k);
    // C1: trajeto E1+E2, passa por 2 caixas; 4 condutores de 1,5 mm2.
    const r1 = rotaCircuito(e, fase, 'C1');
    expect(item('fio', '1.5').quantidade).toBeCloseTo(4 * (r1.fioM + 2 * 0.2 + 0.5), 2);
    expect(item('caixa', '4x2').quantidade).toBe(2);
    expect(item('disjuntor', '1P-C-32').quantidade).toBe(1);
    expect(item('dr', 'dr')).toBeUndefined(); // os tres circuitos no DR geral: um DR so
    expect(item('dr', 'dr-40').quantidade).toBe(1);
    expect(item('modulo', 'tomada-20').quantidade).toBe(1);
    expect(item('acabamento', 'espelho-4x2').quantidade).toBe(2);
    // Antes de montar o quadro, a estimativa usa o dimensionado da prancheta.
    expect(custoMaterial(completo(), fase, regras).itens.find((i) => i.chave === 'dr-geral').quantidade).toBe(1);
    expect(m.total).toBeCloseTo(m.itens.reduce((s, i) => s + i.total, 0), 2);
    expect(custoReferencia(fase, regras)).toBe(m.total);
  });

  it('nota final ponderada; reprovada com falha mesmo com nota', () => {
    const p = calcularPontuacao({ resultado: { aprovado: false, falhas: [{ tipo: 'fora_da_norma' }], avisos: [] }, custo: 100, referencia: 100, tempoS: 0, regras });
    expect(p).toEqual({ aprovado: false, seguranca: 90, custo: 100, tempo: 100, final: 94 });
    const ok = avaliarObra(montado(), fase, regras, 20 * 60);
    expect(ok.pontuacao.aprovado).toBe(true);
    expect(ok.pontuacao.final).toBeCloseTo(60 + 25 + 0.15 * notaTempo(1200, regras), 1);
  });
});

describe('salvamento', () => {
  const memoria = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
  };

  it('salva e carrega o estado da mesma fase', () => {
    const s = memoria();
    const e = { ...completo(), vista: 'planta' };
    expect(salvar(s, fase.id, { estado: e, tempoS: 321 })).toBe(true);
    const c = carregar(s, fase.id);
    expect(c.tempoS).toBe(321);
    expect(c.estado.vista).toBe('primeira-pessoa');
    expect(c.estado.instalacao).toEqual(e.instalacao);
    expect(carregar(s, 'outra-fase')).toBeNull();
    apagar(s);
    expect(carregar(s, fase.id)).toBeNull();
  });

  it('funciona sem storage, com storage que lanca erro e com save corrompido', () => {
    expect(salvar(null, fase.id, { estado: criarEstado(fase) })).toBe(false);
    expect(carregar(null, fase.id)).toBeNull();
    const ruim = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('cheio'); }, removeItem: () => { throw new Error('x'); } };
    expect(salvar(ruim, fase.id, { estado: criarEstado(fase) })).toBe(false);
    expect(carregar(ruim, fase.id)).toBeNull();
    expect(() => apagar(ruim)).not.toThrow();
    const s = memoria();
    s.setItem(CHAVE_SAVE, '{quebrado');
    expect(carregar(s, fase.id)).toBeNull();
  });

  it('save com formato estragado vira null (nao quebra o Continuar) e tempo invalido vira 0', () => {
    const s = memoria();
    const c = completo();
    const gravar = (estado, extra = {}) => s.setItem(CHAVE_SAVE, JSON.stringify({ versao: VERSAO_SAVE, faseId: fase.id, tempoS: 5, estado, ...extra }));
    const ruins = [
      { ...c, etapa: 99 }, { ...c, etapa: -1 }, { ...c, etapa: 2.5 }, { ...c, etapa: '3' },
      { ...c, instalacao: { pontos: [] } }, { ...c, instalacao: { ...c.instalacao, circuitos: {} } },
      { ...c, instalacao: { ...c.instalacao, pontos: [null] } }, { ...c, instalacao: { ...c.instalacao, caixas: 'x' } },
    ];
    for (const e of ruins) {
      gravar(e);
      expect(carregar(s, fase.id)).toBeNull();
    }
    for (const txt of ['null', '42', '[]', '"texto"']) {
      s.setItem(CHAVE_SAVE, txt);
      expect(carregar(s, fase.id)).toBeNull();
    }
    gravar(c, { tempoS: -50 });
    expect(carregar(s, fase.id).tempoS).toBe(0);
    gravar(c, { tempoS: 'abc' });
    expect(carregar(s, fase.id).tempoS).toBe(0);
    const { caixas, ...semCaixas } = c.instalacao;
    gravar({ ...c, instalacao: semCaixas });
    expect(carregar(s, fase.id).estado.instalacao.caixas).toEqual([]);
  });
});
