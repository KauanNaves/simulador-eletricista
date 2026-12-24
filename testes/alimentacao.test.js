// Rodada 26: a fase passa pelo geral e chega aos outros disjuntores por jumper (rabicho) ou pente. O que a Inspecao e a
// dica do close dizem quando falta, quando vem de antes do geral, quando o pente pega o geral 2P e quando o fio e fino.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { alternarComponente, catalogoLivre, energizar, resolverLivre } from '../src/jogo/livre.js';
import { encaixarComponente } from '../src/jogo/montagem.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { alimentacaoDoQuadro, dicaAlimentacao } from '../src/jogo/alimentacao.js';
import { botoesRabicho, CATEGORIAS_QUADRO_LIVRE, inventarioQuadro } from '../src/ui/closeLogica.js';
import { fase, montarLuz, pente, rabichoQuadro } from './fixtures/livreDoZero.js';
import { fase as faseTut, ate } from './fixtures/tutorialBanheiro.js';

const C10 = { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 };
/** Geral 2P C40 (Q1, modulos 0-1) com o cabo de entrada e tres C10 (Q2, Q3 e Q4, modulos 2 a 4) sem alimentacao. */
const base = () => [3, 4].reduce((e, p) => encaixarComponente(e, C10, p), montarLuz({ alimentarC10: false }).e);
const rab = (e, de, ate, secao = 10, cor = 'preto') => rabichoQuadro(e, cor, de, ate, secao)[0];
const al = (e) => alimentacaoDoQuadro(e, fase, regras);
const insp = (e, re) => inspecionarLivre(e, fase, regras).filter((x) => re.test(x.texto));
const ligar = (e, ids) => energizar(ids.reduce((x, id) => alternarComponente(x, id), e), fase, regras);
const saidas = (e, ids = ['Q1', 'Q2', 'Q3', 'Q4']) => {
  const { nos } = resolverLivre(ligar(e, ids), fase, regras);
  return ['Q2', 'Q3', 'Q4'].map((q) => Math.round(nos[`dj:${q}:out`] ?? 0));
};
const semProblema = (e) => {
  const a = al(e);
  expect([a.semFase, a.antesDoGeral, a.pentesNos2Polos, a.finos]).toEqual([[], [], [], []]);
  expect(dicaAlimentacao(a)).toBeNull();
  expect(insp(e, /sem fase na entrada|sem passar pelo geral|juntou os dois polos|só o geral/)).toEqual([]);
};

describe('distribuicao da fase no quadro (rodada 26)', () => {
  it('jumper em cascata, de entrada em entrada: os tres ligam, o geral corta tudo e nada e apontado', () => {
    let e = rab(base(), 'dj:Q1:out:1', 'dj:Q2:in');
    e = rab(rab(e, 'dj:Q2:in', 'dj:Q3:in'), 'dj:Q3:in', 'dj:Q4:in');
    expect(saidas(e)).toEqual([220, 220, 220]);
    expect(saidas(e, ['Q2', 'Q3', 'Q4'])).toEqual([0, 0, 0]); // geral desligado
    semProblema(e);
  });

  it('pente alimentado pela saida do geral: os tres ligam, o geral corta tudo e nada e apontado', () => {
    const e = rab(pente(base(), 3, 2), 'dj:Q1:out:1', 'dj:Q2:in');
    expect(saidas(e)).toEqual([220, 220, 220]);
    expect(saidas(e, ['Q2', 'Q3', 'Q4'])).toEqual([0, 0, 0]);
    semProblema(e);
  });

  it('sem nada na entrada: diz quais e como resolver; some um a um conforme liga', () => {
    let e = base();
    expect(al(e).semFase).toEqual(['Q2', 'Q3', 'Q4']);
    expect(insp(e, /Q2, Q3 e Q4 sem fase na entrada.*jumper.*pente \(barramento de fase\)/)).toMatchObject([{ tipo: 'incompleto', componenteId: 'Q2' }]);
    expect(dicaAlimentacao(al(e))).toMatch(/^Q2, Q3 e Q4 sem fase: rabicho \(jumper\)/);
    e = rab(e, 'dj:Q1:out:1', 'dj:Q2:in');
    expect(al(e).semFase).toEqual(['Q3', 'Q4']);
    expect(insp(e, /sem fase/)).toMatchObject([{ tipo: 'aviso' }]); // Q3 e Q4 ainda sem circuito: so aviso
    // Pente sem alimentacao: quem avisa e o pente (sem repetir disjuntor por disjuntor).
    expect(al(pente(base(), 3, 2)).semFase).toEqual([]);
  });

  it('fase tirada da ENTRADA do geral: com o geral desligado segue energizado = choque', () => {
    const e = rab(pente(base(), 3, 2), 'dj:Q1:in:1', 'dj:Q2:in');
    expect(saidas(e, ['Q2', 'Q3', 'Q4'])).toEqual([220, 220, 220]);
    expect(al(e).antesDoGeral).toEqual(['Q2', 'Q3', 'Q4']);
    expect(insp(e, /Q2, Q3 e Q4 recebem a fase sem passar pelo geral Q1/)).toMatchObject([{ tipo: 'choque' }]);
    expect(dicaAlimentacao(al(e))).toMatch(/antes do geral/);
  });

  it('pente que comeca em cima do geral 2P junta fase e neutro: curto, um aviso so', () => {
    const e = pente(base(), 5, 0);
    expect(saidas(e)).toEqual([0, 0, 0]);
    expect(al(e).pentesNos2Polos).toEqual([{ penteId: 'P1', componenteId: 'Q1', geral: true }]);
    expect(al(e).antesDoGeral).toEqual([]);
    expect(insp(e, /pente P1 encaixou também no geral Q1.*fase com neutro.*curto/)).toMatchObject([{ tipo: 'desarme' }]);
  });

  it('jumper fino: vale a corrente do geral OU a soma dos disjuntores que ele alimenta', () => {
    const comPente = (secao, n = 3) => rab(pente(base(), n, 2), 'dj:Q1:out:1', 'dj:Q2:in', secao);
    const e = comPente(2.5); // 24 A < 3 x C10 = 30 A, e o geral e de 40 A
    expect(al(e).finos).toMatchObject([{ papel: 'fase', disjuntores: ['Q2', 'Q3', 'Q4'], somaA: 30, geralA: 40, izA: 24, secaoIdealMm2: 4 }]);
    expect(insp(e, /\(2,5 mm² = 24 A\) leva a fase de Q2, Q3 e Q4 \(30 A somados\) e só o geral de 40 A.*Use 4 mm² ou mais/)).toMatchObject([{ tipo: 'aquecimento' }]);
    expect(al(comPente(4)).finos).toEqual([]); // 32 A >= 30 A: os C10 desarmam antes
    expect(al(comPente(2.5, 2)).finos).toEqual([]); // so dois C10: 20 A
  });

  it('na cascata cada trecho conta so os disjuntores dali para a frente', () => {
    let e = rab(base(), 'dj:Q1:out:1', 'dj:Q2:in', 2.5);
    e = rab(rab(e, 'dj:Q2:in', 'dj:Q3:in', 2.5), 'dj:Q3:in', 'dj:Q4:in', 2.5);
    expect(al(e).finos.map((f) => f.disjuntores)).toEqual([['Q2', 'Q3', 'Q4']]);
  });

  it('quadro do tutorial (127/220 V, geral -> DR -> pente) sai limpo', () => {
    const a = alimentacaoDoQuadro(ate(11), faseTut, regras);
    expect([a.semFase, a.antesDoGeral, a.pentesNos2Polos, a.finos]).toEqual([[], [], [], []]);
  });
});

describe('achar o barramento de fase (rodada 26)', () => {
  it('a aba Barramento do quadro leva ao pente; o botao do rabicho diz jumper no quadro', () => {
    const itens = inventarioQuadro(regras, { categoria: 'barramento' });
    expect(itens[0]).toMatchObject({ irPara: 'pente', nome: 'Fase (pente)' });
    expect(CATEGORIAS_QUADRO_LIVRE.find((c) => c.id === 'pente').nome).toBe('Pente (fase)');
    expect(botoesRabicho({ onde: 'quadro', fios: [] }, { livre: true })[0].texto).toMatch(/jumper/);
    expect(botoesRabicho({ onde: 'cx-p1', fios: [] }, { livre: true })[0].texto).toBe('Rabicho…');
  });
  it('no Material o pente vem junto dos barramentos e se chama barramento de fase', () => {
    const cat = catalogoLivre(regras).filter((i) => i.categoria === 'quadro');
    const p = cat.findIndex((i) => i.id === 'pente:1');
    expect(cat[p].nome).toMatch(/barramento de fase/);
    expect(cat[p - 1].id).toMatch(/^barramento:/);
  });
});
