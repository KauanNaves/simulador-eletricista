// Rodada 16: quadro 100% manual no Livre (docs/LIVRE.md, "Quadro manual"). Nada liga sozinho: padrao, geral,
// pente, DR e barramentos so energizam pelo que o jogador ligou. Barramentos avulsos, pente cortavel, migracao do save.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import {
  colocarComponente, energiaLivre, energizar, alternarComponente, colocarBarramento, validarBarramento, colocarPente, removerPente,
  removerBarramento, resolverLivre, migrarLivre, carregarLivre, salvarLivre, AVISO_MIGRACAO_OK, AVISO_MIGRACAO_REFAZER, catalogoLivre, orcamentoLivre, VERSAO_LIVRE,
} from '../src/jogo/livre.js';
import { ligar, decapar, bornesDoQuadro, encaixarComponente } from '../src/jogo/montagem.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { fase, GERAL_2P, comQuadro, caboDeEntrada, montarLuz, ligarTudo, rabichoQuadro, pente, ligarPonta, fio } from './fixtures/livreDoZero.js';

const C10 = { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 };
const V = (e, no) => resolverLivre(e, fase, regras).nos[no] ?? 0;
const ligarTodos = (e) => energizar(e.montagem.quadro.trilho.reduce((x, t) => (t.componente.tipo === 'dps' ? x : alternarComponente(x, t.componente.id)), e), fase, regras);
const insp = (e) => inspecionarLivre(e, fase, regras).map((i) => i.texto);

describe('quadro manual (rodada 16)', () => {
  it('QDC vazio: sem barramentos; o catalogo vende barramento e pente a parte', () => {
    const e = comQuadro(undefined, 12, { barramentos: false });
    expect(e.montagem.quadro.barramentos).toEqual([]);
    expect(bornesDoQuadro(e)).toEqual([]);
    const cat = catalogoLivre(regras);
    expect(cat.find((i) => i.id === 'quadro:12').grupo).toMatch(/vendidos à parte/);
    for (const id of ['barramento:neutro:8', 'barramento:neutro:12', 'barramento:terra:8', 'barramento:terra:12', 'pente:1', 'pente:2']) expect(cat.find((i) => i.id === id)?.preco).toBeGreaterThan(0);
  });

  it('barramento avulso: posicao livre no fundo, fora do trilho e sem encostar em outro; 12 furos', () => {
    let e = comQuadro(undefined, 12, { barramentos: false });
    expect(validarBarramento(e, { tipo: 'neutro', furos: 8 }, { x: 64, y: 0 })).toMatch(/trilho/);
    expect(validarBarramento(e, { tipo: 'neutro', furos: 12 }, { x: 0, y: -110 })).toMatch(/Não cabe/);
    let r = colocarBarramento(e, { tipo: 'neutro', furos: 12 }, { x: 92, y: -201 });
    expect(r.erro).toBeUndefined();
    e = r.estado;
    expect(e.montagem.quadro.barramentos[0]).toEqual({ id: 'B1', tipo: 'neutro', furos: 12, pos: { x: 90, y: -200 } }); // passo de 5 mm
    expect(validarBarramento(e, { tipo: 'terra', furos: 8 }, { x: 90, y: -190 })).toMatch(/Encosta/);
    expect(bornesDoQuadro(e).map((b) => b.id)).toContain('barra-neutro-B1:12');
    // Tirar o barramento solta os fios dele.
    r = colocarBarramento(e, { tipo: 'terra', furos: 8 }, { x: 90, y: 100 });
    expect(r.erro).toBeUndefined();
    expect(removerBarramento(r.estado, 'B2').montagem.quadro.barramentos.map((b) => b.id)).toEqual(['B1']);
  });

  it('quadro sem rabicho do geral -> nada liga', () => {
    const { e, q, pI } = montarLuz({ alimentarC10: false });
    const en = energiaLivre(ligarTudo(e, q, pI), fase, regras);
    expect(en.luzes).toEqual([]);
    expect(V(ligarTudo(e, q, pI), `dj:${q}:in`)).toBe(0);
  });

  it('geral -> pente -> 3 disjuntores -> tudo liga; o pente so leva fase onde encaixou', () => {
    let { e, q, pI, pL } = montarLuz({ alimentarC10: false }); // C10 (Q2) na posicao 2
    e = encaixarComponente(e, C10, 3);
    e = encaixarComponente(e, C10, 4);
    e = encaixarComponente(e, C10, 6); // fora do pente
    e = pente(e, 3, 2);
    [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${q}:in`);
    const tudo = ligarTodos(e);
    const comLuz = energizar({ ...tudo, livre: { ...tudo.livre, energia: { ...tudo.livre.energia, interruptores: { [pI]: true } } } }, fase, regras);
    expect(energiaLivre(comLuz, fase, regras).luzes).toEqual([pL]);
    for (const id of ['Q3', 'Q4']) expect(V(comLuz, `dj:${id}:out`)).toBeCloseTo(220, 0);
    expect(V(comLuz, 'dj:Q5:out')).toBe(0);
    // Tirar o pente: so o C10 do rabicho continua.
    const semPente = ligarTodos(removerPente(e, 'P1'));
    expect(V(semPente, 'dj:Q3:out')).toBe(0);
    // Pente cortado de 2 a 12 polos e sem sobrepor outro pente.
    expect(colocarPente(e, { fases: 1, polos: 1 }, 7).erro).toMatch(/2 a 12/);
    expect(colocarPente(e, { fases: 1, polos: 2 }, 3).erro).toMatch(/Já tem pente/);
    expect(colocarPente(e, { fases: 1, polos: 3 }, 10).erro).toMatch(/não cabe/);
  });

  it('pino do pente ocupa um lugar no borne: so cabe mais 1 fio; a inspecao avisa pente sem alimentacao', () => {
    let { e, q } = montarLuz({ alimentarC10: false });
    e = encaixarComponente(e, C10, 3);
    e = pente(e, 2, 2);
    expect(insp(e).some((t) => /pente P1 sem alimentação/.test(t))).toBe(true);
    let r1;
    [e, r1] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${q}:in`);
    expect(insp(e).some((t) => /pente P1 sem alimentação/.test(t))).toBe(false);
    // Segundo fio no mesmo borne com pente: recusado.
    let f2;
    [e, f2] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', 'dj:Q3:out');
    const antes = decapar(e, fase, `${f2}@quadro#2`, 11);
    expect(ligar(antes, fase, `${f2}@quadro#2`, `dj:${q}:in`)).toBe(antes);
    expect(r1).toBeTruthy();
  });

  it('pente bifasico: os pinos alternam a barra (2P recebe as duas)', () => {
    let { e } = montarLuz({ alimentarC10: false });
    e = encaixarComponente(e, { tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 20 }, 4);
    e = pente(e, 2, 4, 2);
    const { rede } = resolverLivre(e, fase, regras);
    const pontes = rede.condutores.filter((c) => c.b.startsWith('PENTE:P1'));
    expect(pontes.map((c) => [c.a, c.b])).toEqual([['dj:Q3:in:1', 'PENTE:P1:0'], ['dj:Q3:in:2', 'PENTE:P1:1']]);
  });

  it('barra de neutro sem fio do geral -> a lampada nao acende; a inspecao avisa geral sem neutro e barramento sem alimentacao', () => {
    const luz = montarLuz({ neutroNaBarra: false });
    const en = energiaLivre(ligarTudo(luz.e, luz.q, luz.pI), fase, regras);
    expect(en.luzes).toEqual([]);
    const t = insp(luz.e);
    expect(t.some((x) => /nada sai do polo 2 \(neutro\) do geral Q1/.test(x))).toBe(true);
    expect(t.some((x) => /barramento B1 \(neutro, azul\) sem alimentação/.test(x))).toBe(true);
    // Com o rabicho azul do geral a barra: acende.
    const [com] = rabichoQuadro(luz.e, 'azul-claro', 'dj:Q1:out:2', 'barra-neutro-B1:8');
    expect(energiaLivre(ligarTudo(com, luz.q, luz.pI), fase, regras).luzes).toEqual([luz.pL]);
    expect(insp(com).some((x) => /sem alimentação/.test(x))).toBe(false);
  });

  it('DR: neutro de saida para uma barra de neutro do DR -> certo; neutro fora do DR -> desarma e a inspecao avisa', () => {
    let { e, q, pI, fN } = montarLuz({ alimentarC10: false });
    let dr;
    ({ estado: e, componenteId: dr } = colocarComponente(e, { tipo: 'dr', correnteA: 40, sensibilidadeMa: 30 }));
    [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${dr}:in:1`);
    [e] = rabichoQuadro(e, 'azul-claro', 'dj:Q1:out:2', `dj:${dr}:in:2`);
    [e] = rabichoQuadro(e, 'preto', `dj:${dr}:out:1`, `dj:${q}:in`);
    const ligar3 = (x) => {
      const l = ligarTodos(x);
      return energizar({ ...l, livre: { ...l.livre, energia: { ...l.livre.energia, interruptores: { [pI]: true } } } }, fase, regras);
    };
    // Neutro do circuito na barra geral (B1): fora do DR.
    const fora = ligar3(e);
    expect(fora.livre.energia.componentes[dr]).toBe('desarmado');
    expect(insp(e).some((t) => /não volta pelo DR/.test(t))).toBe(true);
    // Barra de neutro so do DR (B3, azul) alimentada pela saida N do DR; o neutro do circuito vai nela.
    let b = colocarBarramento(e, { tipo: 'neutro', furos: 8 }, { x: 64, y: -200 });
    expect(b.erro).toBeUndefined();
    let certo = b.estado;
    [certo] = rabichoQuadro(certo, 'azul-claro', `dj:${dr}:out:2`, 'barra-neutro-B3:1');
    certo = ligarPonta(certo, `${fN}@quadro`, 'barra-neutro-B3:2');
    const ok = ligar3(certo);
    expect(ok.livre.energia.componentes[dr]).toBe('ligado');
    expect(energiaLivre(ok, fase, regras).luzes).toHaveLength(1);
    expect(insp(certo).some((t) => /não volta pelo DR/.test(t))).toBe(false);
    expect(q).toBeTruthy();
  });

  it('padrao manual: sem ligar as pontas no close do padrao nada energiza; fase no F, neutro no N, terra no PE', () => {
    let e = comQuadro();
    e = colocarComponente(e, GERAL_2P).estado;
    const { e: comCabo } = caboDeEntrada(e, 'Q1');
    // Mesmo cabo, mas sem nada ligado no padrao:
    const soltas = { ...comCabo, montagem: { ...comCabo.montagem, caixas: { ...comCabo.montagem.caixas, padrao: { ...comCabo.montagem.caixas.padrao, ligacoes: [] } } } };
    expect(V(ligarTodos(soltas), 'dj:Q1:out:1')).toBe(0);
    expect(insp(soltas).filter((t) => /^Padrão: a ponta do fio F\d está solta/.test(t))).toHaveLength(3);
    const ok = ligarTodos(comCabo);
    expect(V(ok, 'dj:Q1:out:1')).toBeCloseTo(220, 0);
    expect(V(ok, 'barra-terra-B2:1')).toBe(0);
    expect(insp(comCabo).some((t) => /^Padrão:/.test(t))).toBe(false);
    // Borne sem aperto no padrao e cor errada na barra (neutro na verde) aparecem na inspecao.
    const frouxo = { ...comCabo, montagem: { ...comCabo.montagem, caixas: { ...comCabo.montagem.caixas, padrao: { ...comCabo.montagem.caixas.padrao, ligacoes: comCabo.montagem.caixas.padrao.ligacoes.map((l) => ({ ...l, apertado: false })) } } } };
    expect(insp(frouxo).some((t) => /^Padrão: o fio F1 está no borne sem aperto/.test(t))).toBe(true);
    let nv;
    [nv] = rabichoQuadro(comCabo, 'azul-claro', 'dj:Q1:out:2', 'barra-terra-B2:3');
    expect(insp(nv).some((t) => /neutro .* na barra verde/.test(t))).toBe(true);
  });

  it('mais de 2 condutores num borne aparecem na inspecao (save antigo ou migrado)', () => {
    let { e } = montarLuz();
    const q = e.montagem.quadro;
    const extra = { ...e, montagem: { ...e.montagem, quadro: { ...q, ligacoes: [...q.ligacoes, { fio: 'F1@quadro', borne: 'dj:Q1:out:2', apertado: true }, { fio: 'F2@quadro', borne: 'dj:Q1:out:2', apertado: true }] } } };
    expect(insp(extra).some((t) => /3 condutores no mesmo borne/.test(t))).toBe(true);
  });

  it('orcamento: barramentos e pente entram no quadro', () => {
    const { e } = montarLuz();
    const com = pente(encaixarComponente(e, C10, 3), 2, 2);
    expect(orcamentoLivre(com, fase, regras).quadro - orcamentoLivre(e, fase, regras).quadro).toBeCloseTo(16 + 2 * regras.livre.precos.pentePorPolo[1], 2);
  });
});

describe('save v6: migracao do quadro automatico (v5)', () => {
  /** Save v5 como a rodada 15 gravava: barras inclusas, pente automatico, padrao pela cor (ponta solta no padrao). */
  function saveV5({ comDR = false } = {}) {
    const { e, q, pI } = montarLuz();
    // Desfaz o que a rodada 16 pede a mao: rabichos, barramentos avulsos e ligacoes do padrao.
    const rab = new Set(e.livre.fios.filter((f) => f.rabicho).map((f) => f.id));
    const quadro = { ...e.montagem.quadro, barramentos: undefined, pentes: undefined, ligacoes: e.montagem.quadro.ligacoes.filter((l) => !rab.has(l.fio.split('@')[0])).map((l) => ({ ...l, borne: l.borne.replace('barra-neutro-B1:', 'barra-neutro:').replace('barra-terra-B2:', 'barra-terra:') })) };
    const caixas = { ...e.montagem.caixas };
    delete caixas.padrao;
    let v5 = { ...e, montagem: { ...e.montagem, caixas, quadro }, livre: { ...e.livre, fios: e.livre.fios.filter((f) => !rab.has(f.id)) } };
    if (comDR) v5 = { ...v5, montagem: { ...v5.montagem, quadro: { ...v5.montagem.quadro, trilho: [...v5.montagem.quadro.trilho, { posicao: 3, componente: { tipo: 'dr', polos: 2, correnteA: 40, sensibilidadeMa: 30, id: 'Q3' } }] } } };
    return { save: { versao: 5, faseId: fase.id, estado: v5 }, q, pI };
  }

  it('pente de 1P vira pente + rabichos, barras viram B1/B2, padrao liga pela cor: a lampada acende', () => {
    const { save, q, pI } = saveV5();
    const s = migrarLivre(JSON.parse(JSON.stringify(save)));
    expect(s.versao).toBe(VERSAO_LIVRE);
    expect(s.avisoMigracao).toBe(AVISO_MIGRACAO_OK);
    const e = s.estado;
    expect(e.montagem.quadro.barramentos.map((b) => `${b.id}:${b.tipo}`)).toEqual(['B1:neutro', 'B2:terra']);
    expect(e.montagem.quadro.ligacoes.some((l) => l.borne === 'barra-neutro-B1:1')).toBe(true);
    expect(e.montagem.caixas.padrao.ligacoes.map((l) => l.borne)).toEqual(['mod:padrao:F', 'mod:padrao:N', 'mod:padrao:PE']);
    expect(e.livre.fios.filter((f) => f.rabicho).map((f) => f.cor)).toEqual(['azul-claro', 'preto']);
    expect(energiaLivre(ligarTudo(e, q, pI), fase, regras).luzes).toHaveLength(1);
    // carregarLivre passa o aviso para o jogo.
    const mem = new Map([[`simulador-eletricista:livre:${fase.id}`, JSON.stringify(save)]]);
    const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
    const c = carregarLivre(st, fase.id);
    expect(c.aviso).toBe(AVISO_MIGRACAO_OK);
    salvarLivre(st, fase.id, c.estado);
    expect(carregarLivre(st, fase.id).aviso).toBeNull();
  });

  it('com DR no pente automatico nao da para converter: abre com o quadro desligado e avisa', () => {
    const { save } = saveV5({ comDR: true });
    save.estado.livre.energia = { ...save.estado.livre.energia, componentes: { Q1: 'ligado', Q2: 'ligado', Q3: 'ligado' } };
    const s = migrarLivre(save);
    expect(s.avisoMigracao).toBe(AVISO_MIGRACAO_REFAZER);
    expect(Object.values(s.estado.livre.energia.componentes).every((v) => v === 'desligado')).toBe(true);
    expect(AVISO_MIGRACAO_REFAZER).toMatch(/refaça as ligações/);
  });
});

// ---------- rodada 16, parte B: arsenal ----------
import { colocarPonto, alternarInterruptorLivre, tracarEletrodutoLivre, passarFio } from '../src/jogo/livre.js';
import { colocarEmenda, bornesDaCaixa } from '../src/jogo/montagem.js';
import { criarRabicho, pressionarPulsador, circuitosLivres, alternarAparelho } from '../src/jogo/livre.js';

describe('arsenal: interruptor intermediario (four-way)', () => {
  it('tres pontos: paralelo -> intermediario -> paralelo; qualquer um troca o estado da lampada', () => {
    let { e, q, pI, pL, cxI, cxL } = montarLuz(); // interruptor simples vira paralelo; mais 1 paralelo e 1 intermediario
    const novo = (chave, pos) => {
      const r = colocarPonto(e, fase, chave, pos);
      expect(r.erro).toBeUndefined();
      e = r.estado;
      return [`cx-${r.pontoId}`, r.pontoId];
    };
    e = { ...e, montagem: { ...e.montagem, caixas: { ...e.montagem.caixas, [cxI]: { ...e.montagem.caixas[cxI], modulo: { tipo: 'interruptor-paralelo' }, ligacoes: [] } } } };
    const [cxM, pM] = novo('interruptor-intermediario', { x: 150, y: 120, z: 250 });
    const [cxP, pP] = novo('interruptor-paralelo', { x: 120, y: 120, z: 250 });
    e = tracarEletrodutoLivre(e, fase, cxI, [], cxM, 25);
    e = tracarEletrodutoLivre(e, fase, cxM, [], cxP, 25);
    const f = (de, ate, cor) => {
      const r = passarFio(e, fase, regras, { secaoMm2: 1.5, cor }, de, ate);
      expect(r.erro).toBeUndefined();
      e = r.estado;
      return r.fioId;
    };
    const fase0 = e.livre.fios.find((k) => k.de === 'quadro' && k.ate === cxI).id; // a fase do C10 chega no 1o paralelo
    const ret = e.livre.fios.find((k) => k.de === cxI && k.ate === cxL).id; // retorno do 1o ponto ate a luz
    const t1 = f(cxI, cxM, 'vermelho'), t2 = f(cxI, cxM, 'vermelho'), t3 = f(cxM, cxP, 'vermelho'), t4 = f(cxM, cxP, 'vermelho');
    const r2 = f(cxP, cxI, 'branco');
    // 1o paralelo: C = fase; R1/R2 = travessas. Intermediario: A1/A2 de um lado, B1/B2 do outro. 2o paralelo: R1/R2 e C = retorno.
    e = ligarPonta(e, `${fase0}@${cxI}`, `mod:${cxI}:C`);
    e = ligarPonta(e, `${t1}@${cxI}`, `mod:${cxI}:R1`);
    e = ligarPonta(e, `${t2}@${cxI}`, `mod:${cxI}:R2`);
    e = ligarPonta(e, `${t1}@${cxM}`, `mod:${cxM}:A1`);
    e = ligarPonta(e, `${t2}@${cxM}`, `mod:${cxM}:A2`);
    e = ligarPonta(e, `${t3}@${cxM}`, `mod:${cxM}:B1`);
    e = ligarPonta(e, `${t4}@${cxM}`, `mod:${cxM}:B2`);
    e = ligarPonta(e, `${t3}@${cxP}`, `mod:${cxP}:R1`);
    e = ligarPonta(e, `${t4}@${cxP}`, `mod:${cxP}:R2`);
    e = ligarPonta(e, `${r2}@${cxP}`, `mod:${cxP}:C`);
    // O retorno do 2o paralelo volta a caixa do 1o e encontra o retorno que vai a luz num conector de 2 vias.
    e = colocarEmenda(e, cxI, 'conector', 2);
    e = ligarPonta(e, `${r2}@${cxI}`, `em:${cxI}:EM1:1`);
    e = ligarPonta(e, `${ret}@${cxI}`, `em:${cxI}:EM1:2`);
    const acesa = (x) => energiaLivre(energizar(x, fase, regras), fase, regras).luzes.includes(pL);
    const base = ligarTodos(e);
    const est0 = acesa(base);
    // Cada interruptor troca o estado da lampada.
    for (const p of [pI, pM, pP]) expect(acesa(alternarInterruptorLivre(base, p))).toBe(!est0);
    // Dois mudam: volta.
    expect(acesa(alternarInterruptorLivre(alternarInterruptorLivre(base, pI), pM))).toBe(est0);
    expect(q && pL).toBeTruthy();
  });
});

describe('arsenal: modulos combinados num 4x2', () => {
  const trocarModulo = (e, cx, tipo) => ({ ...e, montagem: { ...e.montagem, caixas: { ...e.montagem.caixas, [cx]: { ...e.montagem.caixas[cx], modulo: { tipo }, ligacoes: [] } } } });
  it('interruptor duplo: a tecla 1 comanda a luz; o clique passa por tecla 1, as duas, tecla 2, nenhuma', () => {
    let { e, pI, pL, cxI, fF, fR } = montarLuz();
    e = trocarModulo(e, cxI, 'interruptor-duplo');
    expect(e.montagem.caixas[cxI].modulo.tipo).toBe('interruptor-duplo');
    e = ligarPonta(e, `${fF}@${cxI}`, `mod:${cxI}:L1`);
    e = ligarPonta(e, `${fR}@${cxI}`, `mod:${cxI}:R1`);
    const base = ligarTodos(e);
    const luzes = [];
    let x = base;
    for (let i = 0; i < 4; i++) {
      x = alternarInterruptorLivre(x, pI);
      luzes.push(energiaLivre(energizar(x, fase, regras), fase, regras).luzes.includes(pL));
    }
    expect(luzes).toEqual([true, true, false, false]);
  });

  it('tomada dupla: cada tomada tem os bornes dela; rabicho leva a fase e o neutro para a de baixo; espelho cego sem bornes', () => {
    let { e, q } = montarLuz();
    const r = colocarPonto(e, fase, 'tomada-dupla', { x: 200, y: 120, z: 170 });
    expect(r.erro).toBeUndefined();
    e = r.estado;
    const cx = `cx-${r.pontoId}`;
    expect(r.estado.instalacao.pontos.at(-1).tipo).toBe('tomada');
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 25);
    let fT, nT;
    [e, fT] = fio(e, 'quadro', cx, 2.5, 'preto');
    [e, nT] = fio(e, 'quadro', cx, 2.5, 'azul-claro');
    e = ligarPonta(e, `${fT}@quadro`, `dj:${q}:out`);
    e = ligarPonta(e, `${nT}@quadro`, 'barra-neutro-B1:2');
    e = ligarPonta(e, `${fT}@${cx}`, `mod:${cx}:F1`);
    e = ligarPonta(e, `${nT}@${cx}`, `mod:${cx}:N1`);
    let t = energiaLivre(ligarTodos(e), fase, regras).tomadas[r.pontoId];
    expect(t.tensaoV).toBeCloseTo(220, 0);
    expect(t.tensao2V).toBe(0);
    for (const [a, b, cor] of [['F1', 'F2', 'preto'], ['N1', 'N2', 'azul-claro']]) {
      const rb = criarRabicho(e, fase, regras, { secaoMm2: 2.5, cor }, cx);
      e = ligarPonta(ligarPonta(rb.estado, `${rb.fioId}@${cx}#1`, `mod:${cx}:${a}`), `${rb.fioId}@${cx}#2`, `mod:${cx}:${b}`);
    }
    t = energiaLivre(ligarTodos(e), fase, regras).tomadas[r.pontoId];
    expect(t.tensao2V).toBeCloseTo(220, 0);
    const cego = colocarPonto(e, fase, 'espelho-cego', { x: 120, y: 120, z: 250 });
    expect(cego.erro).toBeUndefined();
    expect(cego.estado.instalacao.pontos.at(-1).tipo).toBe('caixa');
    expect(bornesDaCaixa(cego.estado, `cx-${cego.pontoId}`)).toEqual([]);
  });
});

describe('arsenal: campainha', () => {
  it('botao pulsador fecha so enquanto apertado; a cigarra toca com tensao', () => {
    let { e, q } = montarLuz();
    const b = colocarPonto(e, fase, 'botao-campainha', { x: 120, y: 120, z: 250 });
    expect(b.erro).toBeUndefined();
    e = b.estado;
    const c = colocarPonto(e, fase, 'campainha', { x: 200, y: 200, z: 170 });
    expect(c.erro).toBeUndefined();
    e = c.estado;
    const cxB = `cx-${b.pontoId}`, cxC = `cx-${c.pontoId}`;
    expect(e.instalacao.pontos.map((p) => p.tipo).slice(-2)).toEqual(['interruptor', 'campainha']);
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cxB, 25);
    e = tracarEletrodutoLivre(e, fase, cxB, [], cxC, 25);
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cxC, 25);
    let fF, fR, fN;
    [e, fF] = fio(e, 'quadro', cxB, 1.5, 'preto');
    [e, fR] = fio(e, cxB, cxC, 1.5, 'branco');
    [e, fN] = fio(e, 'quadro', cxC, 1.5, 'azul-claro');
    e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
    e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro-B1:3');
    e = ligarPonta(e, `${fF}@${cxB}`, `mod:${cxB}:L`);
    e = ligarPonta(e, `${fR}@${cxB}`, `mod:${cxB}:R`);
    e = ligarPonta(e, `${fR}@${cxC}`, `mod:${cxC}:F`);
    e = ligarPonta(e, `${fN}@${cxC}`, `mod:${cxC}:N`);
    const base = ligarTodos(e);
    expect(energiaLivre(base, fase, regras).campainhas).toEqual([]);
    const apertado = pressionarPulsador(base, b.pontoId, true);
    expect(energiaLivre(apertado, fase, regras).campainhas).toEqual([c.pontoId]);
    expect(energiaLivre(pressionarPulsador(apertado, b.pontoId, false), fase, regras).campainhas).toEqual([]);
  });
});

describe('arsenal: lampadas com potencia', () => {
  it('a carga na rede e a potencia da lampada (LED 9 W, incandescente 60 W, plafon 18 W; sem potencia = LED 9 W)', () => {
    const { e, q, pI, pL, cxL } = montarLuz();
    const com = (mod) => ({ ...e, montagem: { ...e.montagem, caixas: { ...e.montagem.caixas, [cxL]: { ...e.montagem.caixas[cxL], modulo: mod } } } });
    const carga = (x) => circuitosLivres(ligarTudo(x, q, pI), fase, regras).find((c) => c.componenteId === q).cargaW;
    expect(carga(e)).toBe(9);
    expect(carga(com({ tipo: 'bocal' }))).toBe(9); // save antigo, sem potencia
    expect(carga(com({ tipo: 'bocal', potenciaW: 9, lampada: 'led' }))).toBe(9);
    expect(carga(com({ tipo: 'bocal', potenciaW: 60, lampada: 'incandescente' }))).toBe(60);
    const led = ligarTudo(com({ tipo: 'bocal', potenciaW: 9, lampada: 'led' }), q, pI);
    const r = resolverLivre(led, fase, regras).cargas[`carga:${pL}`];
    expect(r.ligada).toBe(true);
    expect(r.correnteA * r.tensaoV).toBeCloseTo(9, 0);
    const cat = catalogoLivre(regras);
    for (const id of ['ponto:luz-teto', 'ponto:luz-teto-led-12', 'ponto:luz-teto-led-15', 'ponto:luz-teto-inc-60-127', 'ponto:luz-teto-inc-60-220', 'ponto:plafon-led-18']) expect(cat.find((i) => i.id === id)?.preco).toBeGreaterThan(0);
    for (const i of cat.filter((k) => k.dados?.modulo?.lampada === 'incandescente')) expect([127, 220]).toContain(i.dados.modulo.tensaoV); // nao existe incandescente bivolt
  });
});

describe('arsenal: aparelhos na tomada', () => {
  it('a Mao passa pelos aparelhos; a carga e a potencia dele; ar-condicionado em tomada 10 A avisa', () => {
    let { e, q } = montarLuz();
    const r = colocarPonto(e, fase, 'tomada-10', { x: 200, y: 120, z: 170 });
    e = r.estado;
    const cx = `cx-${r.pontoId}`;
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 25);
    let fT, nT;
    [e, fT] = fio(e, 'quadro', cx, 2.5, 'preto');
    [e, nT] = fio(e, 'quadro', cx, 2.5, 'azul-claro');
    e = ligarPonta(ligarPonta(e, `${fT}@quadro`, `dj:${q}:out`), `${nT}@quadro`, 'barra-neutro-B1:2');
    e = ligarPonta(ligarPonta(e, `${fT}@${cx}`, `mod:${cx}:F`), `${nT}@${cx}`, `mod:${cx}:N`);
    e = ligarTodos(e);
    const vistos = [];
    let x = e;
    for (let i = 0; i < 6; i++) {
      x = alternarAparelho(x, r.pontoId, regras);
      const t = energiaLivre(x, fase, regras).tomadas[r.pontoId];
      vistos.push(t.aparelho ? `${t.aparelhoId}:${t.potenciaW}` : 'nenhum');
      if (t.aparelhoId === 'micro-ondas') expect(resolverLivre(x, fase, regras).cargas[`carga:${r.pontoId}`]).toMatchObject({ ligada: true, partindo: true }); // rodada 23: comeca partindo;
      if (t.aparelhoId === 'ar') expect(inspecionarLivre(x, fase, regras).some((k) => /pede tomada de 20 A/.test(k.texto))).toBe(true);
    }
    expect(vistos).toEqual(['geladeira:150', 'tv:100', 'ferro:1000', 'micro-ondas:1200', 'ar:1000', 'nenhum']);
    // Save antigo (aparelho = true): o generico de 600 VA.
    const velho = { ...e, livre: { ...e.livre, energia: { ...e.livre.energia, aparelhos: { [r.pontoId]: true } } } };
    expect(energiaLivre(velho, fase, regras).tomadas[r.pontoId].potenciaW).toBe(600);
  });
});
