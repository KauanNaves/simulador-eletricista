// Tutorial "Primeira instalacao: banheiro" (rodada 22): cada passo completa com o estado certo (o banheiro montado
// passo a passo pela API pura, testes/fixtures/tutorialBanheiro.js), erro comum explicado, save/retomar e pular passo.
import { describe, it, expect } from 'vitest';
import { ate, fase, regras, IDS, novo, ligarPonta, fioDe, passo10, passo11, passo7 } from './fixtures/tutorialBanheiro.js';
import {
  contextoTutorial, avaliarPasso, passoFeito, avancar, criarProgresso, normalizarProgresso, pularPasso, registrarEvento,
  estadoDoTutorial, errosDoTutorial, resumoConclusao, totalPassos, passoFinal, EVENTOS, materialDoPasso, FASE_TUTORIAL,
} from '../src/jogo/tutorial.js';
import { energiaLivre, salvarLivre, carregarLivre, catalogoLivre, passarFio } from '../src/jogo/livre.js';
import { desligar } from '../src/jogo/montagem.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { textosTutorial } from '../src/jogo/guia.js';

const ctx = (e, prog = null) => contextoTutorial(e, fase, regras, prog);
const ids = (e, i) => avaliarPasso(ctx(e), i).filter((x) => !x.feito).map((x) => x.id);
const TODOS = { eventos: Object.values(EVENTOS) };

function memoria() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

describe('tutorial do banheiro: roteiro', () => {
  it('14 passos com titulo, cartao curto (1 linha) e explicacao; o ultimo e a conclusao', () => {
    const t = textosTutorial(regras);
    expect(totalPassos(regras)).toBe(14);
    expect(t.passos.at(-1).id).toBe('fim');
    for (const p of t.passos) {
      expect(p.titulo.length).toBeGreaterThan(3);
      expect(p.curto.length).toBeLessThanOrEqual(60);
      expect(p.texto.length).toBeLessThan(300);
    }
    expect(t.passos.find((p) => p.id === 'trilho').texto).toMatch(/NBR 5410 exige DR no banheiro/);
    expect(FASE_TUTORIAL.id).toBe(regras.livre.tutorial.faseId);
  });

  it('cada passo so completa quando o estado mostra que foi feito (e nao antes)', () => {
    for (let n = 1; n <= 13; n++) {
      const antes = ate(n - 1);
      const depois = ate(n);
      const prog = n === 12 || n === 13 ? TODOS : null;
      // Passo 12 (testador e multimetro) e evento, nao estado: antes dele os eventos nao existem.
      expect(passoFeito(ctx(antes, n === 12 ? null : prog), n - 1), `passo ${n} ja feito antes`).toBe(false);
      expect(avaliarPasso(ctx(depois, prog), n - 1).filter((x) => !x.feito).map((x) => `${x.id}: ${x.dica}`), `passo ${n}`).toEqual([]);
    }
  });

  it('o banheiro montado acende a luz, a tomada da 127 V e a Inspecao nao tem nada grave', () => {
    const e = ate(13);
    const en = energiaLivre(e, fase, regras);
    expect(en.luzes).toEqual(['luz-1']);
    expect(en.tomadas['tomada-1'].tensaoV).toBeCloseTo(127, 0);
    const graves = inspecionarLivre(e, fase, regras).filter((i) => ['choque', 'desarme', 'queima', 'aquecimento', 'fora_da_norma', 'incompleto'].includes(i.tipo));
    expect(graves.map((g) => g.texto)).toEqual([]);
  });

  it('avancar segue os passos ja feitos de uma vez, para no primeiro que falta e chega a conclusao', () => {
    let prog = avancar(criarProgresso(), ctx(ate(4)));
    expect(prog.passo).toBe(4); // passos 1-4 feitos: o 5 (pontos) e o atual
    const est = estadoDoTutorial(ctx(ate(4)), prog);
    expect(est).toMatchObject({ numero: 5, total: 14, id: 'pontos' });
    expect(est.itens.map((x) => x.feito)).toEqual([false, false, false]);
    expect(est.alvo.mundo.pos).toEqual(regras.livre.tutorial.alvos.luz.pos);
    expect(est.material).toContain('ponto:tomada-20');
    prog = avancar(prog, ctx(ate(11)));
    expect(prog.passo).toBe(11); // falta testar (eventos)
    prog = registrarEvento(registrarEvento(prog, EVENTOS.testador), EVENTOS.multimetro);
    prog = avancar(prog, ctx(ate(11), prog));
    expect(prog.passo).toBe(12);
    prog = avancar(registrarEvento(prog, EVENTOS.inspecao), ctx(ate(13), registrarEvento(prog, EVENTOS.inspecao)));
    expect(prog).toMatchObject({ passo: passoFinal(regras), concluido: true });
    const r = resumoConclusao(ctx(ate(13)), { ...prog, tempoS: 754 });
    expect(r.tempoTexto).toBe('12 min 34 s');
    expect(r.custo).toBeGreaterThan(100);
    expect(r.passos).toHaveLength(13);
  });

  it('sub-passos no close: descascar, ligar, apertar (o proximo detalhe e o alvo no close)', () => {
    let e = ate(7);
    const f = fioDe(e, 'quadro', IDS.cxT, 'preto').id;
    const tom = () => avaliarPasso(ctx(e), 7).find((x) => x.id === 'tomF');
    expect(tom().dica).toMatch(/Desencapador/);
    expect(tom().alvo).toEqual({ onde: IDS.cxT, ids: [{ tipo: 'ponta', id: `${f}@${IDS.cxT}` }] });
    e = ligarPonta(e, `${f}@${IDS.cxT}`, `mod:${IDS.cxT}:F`);
    expect(tom().feito).toBe(true);
  });

  it('material do passo existe no catalogo (destaque no Material)', () => {
    const cat = new Set(catalogoLivre(regras).map((i) => i.id));
    for (let i = 0; i < passoFinal(regras); i++) for (const id of materialDoPasso(regras, i)) expect(cat.has(id), id).toBe(true);
  });
});

describe('tutorial do banheiro: erros comuns (explica, nao trava)', () => {
  it('neutro do cabo de entrada na barra (fora do DR): o DR desarma por fuga e o tutorial explica', () => {
    let e = passo10(ate(9), { neutroNaBarra: true });
    e = passo11(e);
    expect(e.livre.energia.componentes[IDS.dr]).toBe('desarmado');
    const erros = errosDoTutorial(ctx(e), 10);
    expect(erros[0].id).toBe('fuga');
    expect(erros[0].texto).toMatch(/fuga/);
    expect(erros[0].texto).toMatch(/N do DR/);
    // O passo nao trava: os itens mostram o que falta (DR ligado, lampada acesa).
    expect(ids(e, 10)).toEqual(expect.arrayContaining(['dr', 'acesa']));
  });

  it('neutro no interruptor: a explicacao certa (o interruptor corta a fase)', () => {
    let e = ate(9);
    const fR = e.livre.fios.find((f) => f.de === IDS.cxI && f.ate === IDS.cxL).id;
    e = desligar(e, `${fR}@${IDS.cxI}`);
    e = comNeutroNoInterruptor(e);
    const erros = errosDoTutorial(ctx(e), 10);
    expect(erros.map((x) => x.id)).toContain('neutroInterruptor');
    expect(erros.find((x) => x.id === 'neutroInterruptor').texto).toMatch(/interruptor corta a FASE/);
    // O passo das caixas mostra o que falta (o retorno no ↑), sem travar.
    expect(ids(e, 7)).toEqual(['intR']);
  });

  it('fio de 1,5 mm² na tomada: o passo dos fios nao completa e a dica diz o minimo', () => {
    const e = passo7(ate(6), { bitolaTomada: 1.5 });
    const itens = avaliarPasso(ctx(e), 6);
    expect(itens.filter((x) => !x.feito).map((x) => x.id)).toEqual(['tugFase', 'tugNeutro', 'tugTerra']);
    expect(itens.find((x) => x.id === 'tugFase').dica).toMatch(/2,5 mm²/);
  });

  it('retorno da mesma cor da fase: pede outra cor', () => {
    const e = passo7(ate(6), { retorno: 'preto' });
    const r = avaliarPasso(ctx(e), 6).find((x) => x.id === 'intRetorno');
    expect(r.feito).toBe(false);
    expect(r.dica).toMatch(/mesma cor/);
  });
});

describe('tutorial do banheiro: save, retomar e pular', () => {
  it('o progresso vai no save da casa e volta igual (normalizado)', () => {
    const s = memoria();
    let prog = avancar(criarProgresso(), ctx(ate(3)));
    prog = { ...registrarEvento(prog, EVENTOS.testador), tempoS: 42.5 };
    expect(salvarLivre(s, FASE_TUTORIAL.id, ate(3), { tutorial: prog, portas: { 'porta-1': true } })).toBe(true);
    const c = carregarLivre(s, FASE_TUTORIAL.id);
    expect(c.portas).toEqual({ 'porta-1': true });
    const volta = normalizarProgresso(c.tutorial, regras);
    expect(volta).toEqual(prog);
    expect(avancar(volta, ctx(c.estado)).passo).toBe(3);
    // Save estragado: comeca do 1.
    expect(normalizarProgresso({ versao: 99, passo: 7 }, regras).passo).toBe(0);
    expect(normalizarProgresso({ versao: 1, passo: 99, pulados: [2, 'x', 2] }, regras)).toMatchObject({ passo: 13, pulados: [2], concluido: true });
  });

  it('pular passo: marca como pulado, vai ao proximo e nao volta; na conclusao conta os pulados', () => {
    let prog = criarProgresso();
    prog = pularPasso(prog, regras);
    expect(prog).toMatchObject({ passo: 1, pulados: [0] });
    // Sem quadro, o passo 2 (barras) nao completa: o tutorial espera nele.
    expect(avancar(prog, ctx(novo())).passo).toBe(1);
    // Com o quadro e as barras, avancar passa do 2 sem voltar ao 1.
    expect(avancar(prog, ctx(ate(2))).passo).toBe(2);
    expect(resumoConclusao(ctx(ate(2)), prog).pulados).toBe(1);
    let fim = prog;
    for (let i = 0; i < 20; i++) fim = pularPasso(fim, regras);
    expect(fim).toMatchObject({ passo: passoFinal(regras), concluido: true });
  });
});

// Neutro azul do quadro ligado no interruptor (no lugar do retorno): o erro classico.
function comNeutroNoInterruptor(e) {
  const r = passarFio(e, fase, regras, { secaoMm2: 1.5, cor: 'azul-claro' }, 'quadro', IDS.cxI);
  expect(r.erro).toBeUndefined();
  const x = ligarPonta(r.estado, `${r.fioId}@${IDS.cxI}`, `mod:${IDS.cxI}:R`);
  return ligarPonta(x, `${r.fioId}@quadro`, 'barra-neutro-B1:5');
}
