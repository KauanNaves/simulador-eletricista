// Solucionador de rede puro (src/jogo/rede.js): circuitos montados a mao, no formato da rede.
import { describe, it, expect } from 'vitest';
import { resolverRede } from '../src/jogo/rede.js';

// Concessionaria (F-N 220 V e terra), geral 2P 40 A e barra de neutro / terra.
function base({ dr = false } = {}) {
  const r = {
    fixos: { 'REDE:F': 220, 'REDE:N': 0, TERRA: 0 },
    condutores: [{ id: 'ponte-n', a: 'G:N', b: 'BN' }, { id: 'ponte-pe', a: 'TERRA', b: 'BPE' }],
    chaves: [{ id: 'GF', a: 'REDE:F', b: 'G:F', fechada: true }, { id: 'GN', a: 'REDE:N', b: 'G:N', fechada: true }],
    cargas: [],
    protecoes: [{ id: 'GERAL', correnteA: 40, chaves: ['GF', 'GN'] }],
  };
  if (dr) {
    r.chaves.push({ id: 'DRF', a: 'G:F', b: 'DR:F', fechada: true }, { id: 'DRN', a: 'G:N', b: 'DR:N', fechada: true });
    r.protecoes.push({ id: 'DR', sensibilidadeMa: 30, chaves: ['DRF', 'DRN'] });
  }
  return r;
}
const fio = (r, id, a, b, izA = 17.5) => r.condutores.push({ id, a, b, izA });
const disjuntor = (r, id, de, correnteA, ligado = true) => {
  r.chaves.push({ id, a: de, b: `${id}:out`, fechada: ligado });
  r.protecoes.push({ id, correnteA, chaves: [id] });
};

// Fase -> Q1 -> interruptor -> lampada -> neutro (o caso certo).
function lampadaComInterruptor({ ligado = true, dr = false, neutroEm = null } = {}) {
  const r = base({ dr });
  disjuntor(r, 'Q1', dr ? 'DR:F' : 'G:F', 10);
  fio(r, 'f-fase', 'Q1:out', 'I:L');
  r.chaves.push({ id: 'S1', a: 'I:L', b: 'I:R', fechada: ligado });
  fio(r, 'f-ret', 'I:R', 'L:F');
  r.cargas.push({ id: 'L1', a: 'L:F', b: 'L:N', potenciaW: 100 });
  if (neutroEm) fio(r, 'f-neutro', 'L:N', neutroEm);
  return r;
}

describe('resolverRede', () => {
  it('caso certo: a lampada acende com o interruptor fechado e apaga com ele aberto', () => {
    const r = resolverRede(lampadaComInterruptor({ neutroEm: 'BN' }));
    expect(r.cargas.L1.ligada).toBe(true);
    expect(r.cargas.L1.tensaoV).toBeCloseTo(220);
    expect(r.cargas.L1.correnteA).toBeCloseTo(100 / 220);
    expect(r.condutores['f-fase'].correnteA).toBeCloseTo(100 / 220);
    expect(r.desarmes).toEqual([]);
    const off = resolverRede(lampadaComInterruptor({ neutroEm: 'BN', ligado: false }));
    expect(off.cargas.L1.ligada).toBe(false);
    expect(off.nos['L:F']).toBeCloseTo(0); // o retorno fica sem tensao: o interruptor corta a fase
  });

  it('curto fase-neutro sem carga: o disjuntor do circuito desarma (o geral fica)', () => {
    const rede = lampadaComInterruptor({ neutroEm: 'BN' });
    fio(rede, 'f-curto', 'Q1:out', 'BN');
    rede.chaves[0].ohm = 1; // rodada 23: a impedancia do caminho limita o curto a 220 A (> 7,5 x 10 A, < 7,5 x 40 A)
    const r = resolverRede(rede);
    expect(r.desarmes).toHaveLength(1);
    expect(r.desarmes[0]).toMatchObject({ protecaoId: 'Q1', motivo: 'curto', entre: 'neutro' });
    expect(r.desarmes[0].condutores).toContain('f-curto');
    expect(r.protecoes.GERAL.desarmada).toBe(false);
    expect(r.cargas.L1.ligada).toBe(false);
  });

  it('curto fase-terra: desarma e diz que foi para o terra', () => {
    const rede = lampadaComInterruptor({ neutroEm: 'BN' });
    fio(rede, 'f-curto', 'Q1:out', 'BPE');
    const r = resolverRede(rede);
    expect(r.desarmes[0]).toMatchObject({ protecaoId: 'Q1', motivo: 'curto', entre: 'terra' });
  });

  it('sem neutro: a lampada nao acende e o bocal fica energizado', () => {
    const r = resolverRede(lampadaComInterruptor());
    expect(r.cargas.L1.ligada).toBe(false);
    expect(r.cargas.L1.correnteA).toBe(0);
    expect(r.nos['L:N']).toBeCloseTo(220);
  });

  it('neutro no interruptor: acende e apaga, mas com ele aberto a lampada continua com 220 V', () => {
    const montar = (ligado) => {
      const r = base();
      disjuntor(r, 'Q1', 'G:F', 10);
      fio(r, 'f-fase', 'Q1:out', 'L:F');
      r.cargas.push({ id: 'L1', a: 'L:F', b: 'L:N', potenciaW: 100 });
      fio(r, 'f-n1', 'L:N', 'I:L');
      r.chaves.push({ id: 'S1', a: 'I:L', b: 'I:R', fechada: ligado });
      fio(r, 'f-n2', 'I:R', 'BN');
      return resolverRede(r);
    };
    expect(montar(true).cargas.L1.ligada).toBe(true);
    const off = montar(false);
    expect(off.cargas.L1.ligada).toBe(false);
    expect(off.nos['L:F']).toBeCloseTo(220);
    expect(off.nos['L:N']).toBeCloseTo(220);
  });

  it('paralelo three-way de verdade: duas chaves com travessas, qualquer uma muda a lampada', () => {
    const montar = (posA, posB) => {
      const r = base();
      disjuntor(r, 'Q1', 'G:F', 10);
      fio(r, 'f-fase', 'Q1:out', 'A:C');
      r.chaves.push({ id: 'A1', a: 'A:C', b: 'A:R1', fechada: posA === 1 }, { id: 'A2', a: 'A:C', b: 'A:R2', fechada: posA === 2 });
      fio(r, 'trav-1', 'A:R1', 'B:R1');
      fio(r, 'trav-2', 'A:R2', 'B:R2');
      r.chaves.push({ id: 'B1', a: 'B:C', b: 'B:R1', fechada: posB === 1 }, { id: 'B2', a: 'B:C', b: 'B:R2', fechada: posB === 2 });
      fio(r, 'f-ret', 'B:C', 'L:F');
      r.cargas.push({ id: 'L1', a: 'L:F', b: 'L:N', potenciaW: 100 });
      fio(r, 'f-neutro', 'L:N', 'BN');
      return resolverRede(r).cargas.L1.ligada;
    };
    expect(montar(1, 1)).toBe(true);
    expect(montar(2, 1)).toBe(false);
    expect(montar(2, 2)).toBe(true);
    expect(montar(1, 2)).toBe(false);
  });

  it('DR: neutro voltando pelo DR fica ligado; por fora do DR ou para o terra, desarma', () => {
    const certo = resolverRede(lampadaComInterruptor({ dr: true, neutroEm: 'DR:N' }));
    expect(certo.cargas.L1.ligada).toBe(true);
    expect(certo.desarmes).toEqual([]);
    expect(certo.protecoes.DR.residualMa).toBeCloseTo(0);
    const porFora = resolverRede(lampadaComInterruptor({ dr: true, neutroEm: 'BN' }));
    expect(porFora.desarmes[0]).toMatchObject({ protecaoId: 'DR', motivo: 'fuga' });
    expect(porFora.cargas.L1.ligada).toBe(false);
    const terra = resolverRede(lampadaComInterruptor({ dr: true, neutroEm: 'BPE' }));
    expect(terra.desarmes[0]).toMatchObject({ protecaoId: 'DR', motivo: 'fuga' });
    // Sem DR, a fuga para o terra nao desarma nada (a lampada acende pelo terra).
    const semDr = resolverRede(lampadaComInterruptor({ neutroEm: 'BPE' }));
    expect(semDr.desarmes).toEqual([]);
    expect(semDr.cargas.L1.ligada).toBe(true);
  });

  const chuveiro = (disjuntorA, izA) => {
    const r = base();
    disjuntor(r, 'Q1', 'G:F', disjuntorA);
    fio(r, 'f-fase', 'Q1:out', 'CH:F', izA);
    r.cargas.push({ id: 'CH', a: 'CH:F', b: 'CH:N', potenciaW: 5500 });
    fio(r, 'f-neutro', 'CH:N', 'BN', izA);
    return resolverRede(r);
  };

  it('sobrecarga: chuveiro de 5500 W num disjuntor de 16 A nao desarma na hora (o tempo e da termica)', () => {
    const r = chuveiro(16, 17.5);
    expect(r.desarmes).toEqual([]);
    expect(r.protecoes.Q1.correnteA).toBeCloseTo(25);
    expect(r.cargas.CH.ligada).toBe(true);
  });

  it('disjuntor maior que o fio: nao desarma, mas o fio esquenta', () => {
    const r = chuveiro(40, 24); // 2,5 mm2 aguenta 24 A; o chuveiro puxa 25 A
    expect(r.desarmes).toEqual([]);
    expect(r.cargas.CH.ligada).toBe(true);
    expect(r.condutores['f-fase'].aquecendo).toBe(true);
    const certo = chuveiro(32, 41); // 6 mm2
    expect(certo.condutores['f-fase'].aquecendo).toBe(false);
  });

  it('protecao ja desarmada continua aberta; geral desligado apaga tudo', () => {
    const rede = lampadaComInterruptor({ neutroEm: 'BN' });
    expect(resolverRede(rede, { desarmadas: ['Q1'] }).cargas.L1.ligada).toBe(false);
    rede.chaves.find((c) => c.id === 'GF').fechada = false;
    expect(resolverRede(rede).cargas.L1.ligada).toBe(false);
  });
});

// Rodada 7: no Livre a casa comeca do zero e a unica fonte e o padrao de entrada (redeDoLivre -> resolverRede).
import regras from '../regras/regras.json';
import { redeDoLivre, criarEstadoLivre } from '../src/jogo/livre.js';
import { fase, montarLuz, ligarTudo, colocar, POS } from './fixtures/livreDoZero.js';

describe('rede do Livre: o padrao de entrada e a unica fonte', () => {
  const resolver = (e) => {
    const { rede, opcoes } = redeDoLivre(e, fase, regras);
    return { rede, r: resolverRede(rede, opcoes) };
  };
  it('fixos so no padrao (fase, neutro e terra da haste); nada de geral automatico', () => {
    const { rede } = resolver(criarEstadoLivre(fase));
    expect(Object.keys(rede.fixos).sort()).toEqual(['REDE:F', 'REDE:N', 'TERRA']);
    expect(rede.protecoes.map((p) => p.id)).toEqual(['PADRAO']);
    expect(rede.protecoes[0].correnteA).toBe(regras.livre.padrao.disjuntorA);
    expect(rede.condutores.some((c) => /BARRA|barra/.test(c.a + c.b))).toBe(false); // sem quadro, sem barramento
  });
  it('sem quadro, nada liga (a lampada colocada fica sem tensao)', () => {
    const [e, cx, p] = colocar(criarEstadoLivre(fase), 'luz-teto', POS.luz);
    const { r } = resolver(e);
    expect(r.cargas[`carga:${p}`].ligada).toBe(false);
    expect(r.nos[`mod:${cx}:F`] ?? null).toBeNull();
  });
  it('quadro sem cabo de entrada, nada liga: o trilho e os barramentos ficam sem tensao', () => {
    const { e, q, pI, pL, geral } = montarLuz({ entrada: false });
    const { rede, r } = resolver(ligarTudo(e, q, pI));
    expect(r.cargas[`carga:${pL}`].ligada).toBe(false);
    expect(r.nos[`dj:${geral}:in:1`] ?? null).toBeNull();
    // O barramento de terra nao e ligado na haste pelo jogo: so pelo fio verde-amarelo do padrao.
    // Rodada 16: so o borne PE do padrao (a haste) esta no TERRA; o resto, so pelo fio que o jogador ligar.
    expect(rede.condutores.filter((c) => c.a === 'TERRA' || c.b === 'TERRA').every((c) => [c.a, c.b].includes('mod:padrao:PE'))).toBe(true);
  });
  it('geral instalado pelo jogador e cabo de entrada: a lampada acende com 220 V', () => {
    const { e, q, pI, pL, geral } = montarLuz();
    const { r } = resolver(ligarTudo(e, q, pI));
    expect(r.cargas[`carga:${pL}`]).toMatchObject({ ligada: true });
    expect(r.cargas[`carga:${pL}`].tensaoV).toBeCloseTo(220, 0);
    expect(r.nos[`dj:${geral}:out:1`]).toBeCloseTo(220, 0);
    expect(r.desarmes).toEqual([]);
  });
});
