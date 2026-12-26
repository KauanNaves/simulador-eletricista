// Rodada 23: leis da fisica no Livre (rede.js, termica.js, fisica.js). Contas conferidas a mao nos comentarios.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { resolverRede } from '../src/jogo/rede.js';
import { tempoDesarmeS, tauCobreS, curvaDoFio } from '../src/jogo/termica.js';
import { avancarFisica } from '../src/jogo/fisica.js';
import { colocarComponente, tracarEletrodutoLivre, alternarComponente, energizar, resolverLivre, energiaLivre, redeDoLivre, comprimentoFio, criarEstadoLivre, removerFio, salvarLivre, carregarLivre } from '../src/jogo/livre.js';
import { apertar } from '../src/jogo/montagem.js';
import { medirTensao, medirContinuidade } from '../src/jogo/medicao.js';
import { fase, montarLuz, ligarTudo, colocar, comQuadro, caboDeEntrada, rabichoQuadro, fio, ligarPonta, GERAL_2P, POS } from './fixtures/livreDoZero.js';

const F = regras.livre.fisica;
const bi = { 'REDE:F': 127, 'REDE:F2': { re: 127 * Math.cos((-120 * Math.PI) / 180), im: 127 * Math.sin((-120 * Math.PI) / 180) }, 'REDE:N': 0, TERRA: 0 };

/** Chuveiro 220 V / 5500 W (casa 220 V monofasica) num disjuntor 1P C com fio da secao pedida. */
function chuveiro({ correnteA, secao, frouxo = false }) {
  let e = comQuadro();
  let cx, p, q, fF, fN;
  e = colocarComponente(e, GERAL_2P).estado;
  e = caboDeEntrada(e, 'Q1').e;
  [e, cx, p] = colocar(e, 'chuveiro', POS.chuveiro);
  e = tracarEletrodutoLivre(e, fase, 'QD', [{ x: 45, y: 270, z: 60 }], cx, 32);
  ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA }));
  [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${q}:in`, 10);
  [e, fF] = fio(e, 'quadro', cx, secao, 'preto');
  [e, fN] = fio(e, 'quadro', cx, secao, 'azul-claro');
  e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
  e = ligarPonta(e, `${fF}@${cx}`, `mod:${cx}:F`);
  e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro-B1:1');
  e = ligarPonta(e, `${fN}@${cx}`, `mod:${cx}:N`);
  if (frouxo) e = { ...e, montagem: { ...e.montagem, caixas: { ...e.montagem.caixas, [cx]: { ...e.montagem.caixas[cx], ligacoes: e.montagem.caixas[cx].ligacoes.map((l) => (l.borne === `mod:${cx}:F` ? { ...l, apertado: false } : l)) } } } };
  return { e: energizar(alternarComponente(alternarComponente(e, 'Q1'), q), fase, regras), cx, p, q, fF, fN };
}
const termica = (e) => e.livre.energia.termica;
const andar = (e, s, n = 1) => {
  const eventos = [];
  for (let i = 0; i < n; i++) {
    const r = avancarFisica(e, s / n, regras, fase);
    e = r.estado;
    eventos.push(...r.eventos);
  }
  return { e, eventos };
};

describe('rede com resistencia', () => {
  // Fase e neutro de 20 m, 2,5 mm²: R = 0,021 x 20 / 2,5 = 0,168 Ω cada.
  const circuito = (cargas, { correnteA = 20, curva = 'C', entradaOhm = 0, comprimentoM = 20, secao = 2.5, V = 127 } = {}) => {
    const ohm = (0.021 * comprimentoM) / secao;
    return {
      fixos: { 'REDE:F': V, 'REDE:N': 0 },
      condutores: [{ id: 'fase', a: 'Q:out', b: 'T:F', ohm }, { id: 'neutro', a: 'T:N', b: 'BN', ohm }, { id: 'entrada-n', a: 'BN', b: 'REDE:N', ohm: entradaOhm }],
      chaves: [{ id: 'Q', a: 'REDE:F', b: 'Q:out', fechada: true, ohm: entradaOhm }],
      cargas, protecoes: [{ id: 'Q', chaves: ['Q'], correnteA, curva }],
    };
  };
  const carga = (o) => ({ id: 'C', a: 'T:F', b: 'T:N', ...o });

  it('queda de tensao: 1270 W em 127 V no fim de 20 m de 2,5 mm²', () => {
    const r = resolverRede(circuito([carga({ potenciaW: 1270, tensaoNominalV: 127 })]));
    // Rcarga = 12,7 Ω; I = 127 / (12,7 + 0,336) = 9,742 A; queda = 3,27 V (2,6 %).
    expect(r.cargas.C.correnteA).toBeCloseTo(9.742, 2);
    expect(127 - r.cargas.C.tensaoV).toBeCloseTo(3.27, 1);
  });
  it('fator de potencia: motor de 200 W com fp 0,6 puxa P / (V x fp)', () => {
    const r = resolverRede(circuito([carga({ potenciaW: 200, tensaoNominalV: 127, fp: 0.6 })], { comprimentoM: 0.01 }));
    expect(r.cargas.C.correnteA).toBeCloseTo(200 / (127 * 0.6), 2);
    expect(r.cargas.C.potenciaW).toBeCloseTo(200, 0);
  });
  it('fonte eletronica bivolt mantem a potencia mesmo com queda; resistiva perde', () => {
    const o = { comprimentoM: 60, secao: 1.5 };
    const eletronica = resolverRede(circuito([carga({ potenciaW: 600, tensaoNominalV: 'bivolt' })], o)).cargas.C;
    const resistiva = resolverRede(circuito([carga({ potenciaW: 600, tensaoNominalV: 127 })], o)).cargas.C;
    expect(eletronica.potenciaW).toBeCloseTo(600, 0);
    expect(resistiva.potenciaW).toBeLessThan(540);
  });
  it('corrente de curto presumida: V / (entrada + ida + volta)', () => {
    const rede = circuito([], { entradaOhm: 0.04, correnteA: 20 });
    rede.condutores.push({ id: 'curto', a: 'T:F', b: 'T:N', ohm: 0.001 });
    const r = resolverRede(rede);
    // 127 / (0,08 + 0,336 + 0,001) = 304,6 A: acima de 7,5 x 20 = 150 A.
    expect(r.desarmes[0]).toMatchObject({ protecaoId: 'Q', motivo: 'curto', entre: 'neutro' });
    expect(r.desarmes[0].correnteA).toBeCloseTo(304.6, 0);
  });
  it('magnetico: 100 A derrubam um B20 (4 x In) mas nao um C20 (7,5 x In)', () => {
    const c = [carga({ potenciaW: 12700, tensaoNominalV: 127, fatorPartida: 1.1 })];
    expect(resolverRede(circuito(c, { curva: 'B', comprimentoM: 1 })).desarmes[0]).toMatchObject({ protecaoId: 'Q', motivo: 'sobrecarga', partida: true });
    expect(resolverRede(circuito(c, { curva: 'C', comprimentoM: 1 })).desarmes).toEqual([]);
  });
  it('neutro interrompido no 127/220: as cargas ficam em serie e a tensao se desloca', () => {
    const rede = {
      fixos: bi, condutores: [{ id: 'n', a: 'BN', b: 'REDE:N', ohm: 0.04, aberto: true }],
      cargas: [{ id: 'A', a: 'REDE:F', b: 'BN', potenciaW: 1000, tensaoNominalV: 127 }, { id: 'B', a: 'REDE:F2', b: 'BN', potenciaW: 100, tensaoNominalV: 127 }],
    };
    const r = resolverRede(rede);
    // 220 V divididos em 16,1 Ω e 161 Ω: 20 V na carga grande e 200 V na pequena (queima).
    expect(r.cargas.A.tensaoV).toBeCloseTo(20, 0);
    expect(r.cargas.B.tensaoV).toBeCloseTo(200, 0);
    expect(r.cargas.B.sobretensao).toBe(true);
    rede.condutores[0].aberto = false;
    const bom = resolverRede(rede);
    expect(bom.cargas.A.tensaoV).toBeCloseTo(127, 0);
    expect(bom.cargas.B.tensaoV).toBeCloseTo(127, 0);
  });
  it('duas fontes eletronicas em serie, no flutuante e miliohm ao lado de megaohm: numeros finitos', () => {
    const r = resolverRede({
      fixos: bi, condutores: [{ id: 'x', a: 'BN', b: 'P', ohm: 1e-4 }, { id: 'solto', a: 'U', b: 'W', ohm: 0.001 }],
      cargas: [{ id: 'A', a: 'REDE:F', b: 'BN', potenciaW: 300, tensaoNominalV: 'bivolt' }, { id: 'B', a: 'REDE:F2', b: 'P', potenciaW: 100, tensaoNominalV: 'bivolt' }, { id: 'M', a: 'REDE:F', b: 'P', potenciaW: 0.01, tensaoNominalV: 127 }],
    });
    expect(r.nos.U).toBeNull();
    for (const c of Object.values(r.cargas)) expect(Number.isFinite(c.correnteA)).toBe(true);
    expect(r.cargas.A.tensaoV + r.cargas.B.tensaoV).toBeCloseTo(219.97, 0);
    // Kirchhoff no no do neutro solto: o que passa no fio e o que sai da carga B.
    expect(r.condutores.x.correnteA).toBeGreaterThan(0);
  });
});

describe('curva termica do disjuntor', () => {
  it('1,13 In nunca; 1,45 In dentro de 1 h; 2,55 In entre 1 e 60 s; mais corrente, mais rapido', () => {
    for (const In of [10, 16, 20, 32]) {
      expect(tempoDesarmeS(1.13 * In, In, F)).toBe(Infinity);
      expect(tempoDesarmeS(1.45 * In, In, F)).toBeLessThan(3600);
      expect(tempoDesarmeS(1.45 * In, In, F)).toBeGreaterThan(60);
      expect(tempoDesarmeS(2.55 * In, In, F)).toBeLessThan(60);
      expect(tempoDesarmeS(2.55 * In, In, F)).toBeGreaterThan(1);
    }
    // A mao: alvo = (1,45 / 1,35)² = 1,1536; t = 150 x ln(1,1536 / 0,1536) = 302 s.
    expect(tempoDesarmeS(14.5, 10, F)).toBeCloseTo(302, 0);
    expect(tempoDesarmeS(14.5, 10, F, 0.8)).toBeLessThan(tempoDesarmeS(14.5, 10, F)); // rearmado quente cai antes
  });
  it('I²t: o fio chega a 160 °C perto do limite k²S² da norma, e Iz da 70 °C', () => {
    const c = { secaoMm2: 2.5, izA: 24 };
    expect(curvaDoFio(24, c, F).alvo).toBeCloseTo(70);
    expect(curvaDoFio(24, c, F, 0.8).alvo).toBeCloseTo(92.5);
    // I²t de 70 a 160 °C sobre k²S²: 1 num curto forte (so o cobre esquenta) e um pouco mais quando ele demora (IEC 60949).
    const razao = (I) => {
      const { alvo, tau } = curvaDoFio(I, c, F);
      return (I ** 2 * tau * Math.log((alvo - 70) / (alvo - 160))) / (115 * 2.5) ** 2;
    };
    expect(razao(3000)).toBeCloseTo(1, 1);
    expect(razao(500)).toBeGreaterThan(1.05); // 0,37 s: ε² = 1 + 0,29 x √0,15 + 0,06 x 0,15 = 1,12
    expect(razao(500)).toBeLessThan(1.2);
    expect(curvaDoFio(3000, c, F).tau / tauCobreS(2.5, 24, F)).toBeLessThan(1.03);
  });
});

describe('fisica no tempo (casa)', () => {
  it('fio usa o comprimento da obra; neutro e terra se encontram no padrao', () => {
    const { e, fF } = chuveiro({ correnteA: 32, secao: 6 });
    const { rede } = redeDoLivre(e, fase, regras);
    const f = e.livre.fios.find((k) => k.id === fF);
    expect(rede.condutores.find((c) => c.id === fF).ohm).toBeCloseTo((0.021 * comprimentoFio(e, regras, f)) / 6 + 2 * F.contato.bomOhm, 6);
    // N–T: com ~24 A no neutro ha alguns volts (queda no fio); o terra, sem corrente, fica no potencial do padrao.
    const m = medirTensao(resolverLivre(e, fase, regras), 'barra-neutro-B1:1', 'barra-terra-B2:8');
    expect(m.volts).toBeGreaterThan(0.1);
    expect(m.volts).toBeLessThan(5);
    expect(m.texto).toMatch(/^\d,\d V$/);
  });
  it('fio certo fica frio o bastante e chega ao regime (o laco para: mesmo estado)', () => {
    const { e, fF } = chuveiro({ correnteA: 32, secao: 6 });
    const r = andar(e, 60);
    expect(r.eventos).toEqual([]);
    expect(termica(r.e).fios[fF]).toBeLessThan(70);
    expect(termica(r.e).fios[fF]).toBeGreaterThan(35);
    expect(avancarFisica(r.e, 1, regras, fase).estado).toBe(r.e);
    const frio = criarEstadoLivre(fase);
    expect(avancarFisica(frio, 1, regras, fase).estado).toBe(frio);
  });
  it('fio fino com disjuntor grande: 1,5 mm² com 25 A num C40 passa do limite e o disjuntor nao cai', () => {
    const { e, fF, q } = chuveiro({ correnteA: 40, secao: 1.5 });
    const r = andar(e, 120);
    expect(r.eventos.some((k) => k.tipo === 'fio-isolacao' && k.alvo === fF && k.causa === 'sobrecarga')).toBe(true);
    expect(termica(r.e).fios[fF]).toBeGreaterThan(100);
    expect(r.e.livre.energia.componentes[q]).toBe('ligado');
    // So avisa uma vez; sem o fio, a fisica esquece dele.
    expect(andar(r.e, 60).eventos).toEqual([]);
    expect(termica(energizar(removerFio(r.e, fF), fase, regras)).registro ?? {}).not.toHaveProperty(`fio-isolacao:${fF}`);
  });
  it('borne frouxo esquenta mais que o fio e queima; apertado nao', () => {
    const ruim = chuveiro({ correnteA: 32, secao: 6, frouxo: true });
    const b = `mod:${ruim.cx}:F`;
    const r = andar(ruim.e, 1);
    expect(termica(r.e).bornes[b]).toBeGreaterThan(termica(r.e).fios[ruim.fF]);
    expect(andar(ruim.e, 10).eventos).toContainEqual(expect.objectContaining({ tipo: 'borne-queimado', alvo: b, causa: 'mau-contato' }));
    const bom = andar(chuveiro({ correnteA: 32, secao: 6 }).e, 60);
    expect(termica(bom.e).bornes[b]).toBeLessThan(80);
    expect(andar(energizar(apertar(ruim.e, b), fase, regras), 60).eventos).toEqual([]);
  });
  it('passos de dt diferentes: mesmos eventos e temperaturas', () => {
    for (const o of [{ correnteA: 16, secao: 2.5 }, { correnteA: 40, secao: 1.5 }, { correnteA: 32, secao: 6, frouxo: true }]) {
      const { e } = chuveiro(o);
      const a = andar(e, 40, 1), b = andar(e, 40, 37), c = andar(e, 40, 400);
      const ids = (x) => x.eventos.map((k) => `${k.tipo}:${k.alvo}`);
      expect(ids(b)).toEqual(ids(a));
      expect(ids(c)).toEqual(ids(a));
      for (const g of ['fios', 'bornes']) for (const [id, v] of Object.entries(termica(a.e)[g])) {
        expect(Math.abs((termica(b.e)[g][id] ?? 30) - v)).toBeLessThan(0.2);
        expect(Math.abs((termica(c.e)[g][id] ?? 30) - v)).toBeLessThan(0.2);
      }
    }
  });
  it('curto: o disparo aquece o fio (I²t) e o evento sai no proximo avanco; depois esfria e some', () => {
    let { e, q, pI, cxL } = montarLuz();
    let f;
    [e, f] = fio(e, 'quadro', cxL, 1.5, 'preto');
    e = ligarPonta(e, `${f}@quadro`, `dj:${q}:out`);
    e = ligarPonta(e, `${f}@${cxL}`, `mod:${cxL}:N`);
    e = ligarTudo(e, q, pI);
    expect(termica(e).fios[f]).toBeGreaterThan(32);
    expect(termica(e).fios[f]).toBeLessThan(160);
    const r = andar(e, 0);
    expect(r.eventos[0]).toMatchObject({ tipo: 'desarme', alvo: q, causa: 'curto', dados: { entre: 'neutro', magnetico: true } });
    expect(r.e.livre.energia.pendentes).toBeUndefined();
    expect(termica(andar(r.e, 200).e).fios).toEqual({});
  });
  it('cobre fundido abre o circuito', () => {
    const { e, fF, p } = chuveiro({ correnteA: 40, secao: 1.5 });
    const roto = energizar({ ...e, livre: { ...e.livre, danos: { [fF]: { tipo: 'fio-rompido' } } } }, fase, regras);
    expect(energiaLivre(roto, fase, regras).chuveiros[p].ligado).toBe(false);
  });
  it('partida de motor: puxa mais no comeco, conta o tempo e volta ao normal', () => {
    let e = comQuadro();
    let cx, p, q, fF, fN;
    e = colocarComponente(e, GERAL_2P).estado;
    e = caboDeEntrada(e, 'Q1').e;
    [e, cx, p] = colocar(e, 'tomada-10', POS.tomada);
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 25);
    ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 16 }));
    [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${q}:in`, 6);
    [e, fF] = fio(e, 'quadro', cx, 2.5, 'preto');
    [e, fN] = fio(e, 'quadro', cx, 2.5, 'azul-claro');
    for (const [a, b] of [[`${fF}@quadro`, `dj:${q}:out`], [`${fF}@${cx}`, `mod:${cx}:F`], [`${fN}@quadro`, 'barra-neutro-B1:1'], [`${fN}@${cx}`, `mod:${cx}:N`]]) e = ligarPonta(e, a, b);
    const comMotor = (curva, fator) => {
      const R = { ...regras, livre: { ...regras.livre, aparelhos: { lista: [{ id: 'motor', nome: 'Motor', potenciaW: 1100, tensaoV: 220, fp: 0.8, partida: { fator, segundos: 1 } }] } } };
      const x = { ...e, montagem: { ...e.montagem, quadro: { ...e.montagem.quadro, trilho: e.montagem.quadro.trilho.map((t) => (t.componente.id === q ? { ...t, componente: { ...t.componente, curva } } : t)) } }, livre: { ...e.livre, energia: { ...e.livre.energia, aparelhos: { [p]: 'motor' } } } };
      return [energizar(alternarComponente(alternarComponente(x, 'Q1'), q), fase, R), R];
    };
    const [c, R] = comMotor('C', 6);
    const I = (x) => resolverLivre(x, fase, R).cargas[`carga:${p}`].correnteA;
    expect(I(c)).toBeGreaterThan(33);
    const meio = avancarFisica(c, 0.5, R, fase).estado;
    expect(I(meio)).toBeGreaterThan(33);
    const fim = avancarFisica(meio, 0.6, R, fase).estado;
    expect(I(fim)).toBeCloseTo(6.25, 0);
    expect(fim.livre.energia.componentes[q]).toBe('ligado');
    // 12 x In de partida: 73 A derrubam o B16 (64 A), nao o C16 (120 A).
    expect(comMotor('B', 12)[0].livre.energia.componentes[q]).toBe('desarmado');
    expect(comMotor('C', 12)[0].livre.energia.componentes[q]).toBe('ligado');
  });
  it('classe eletronico de uma tensao so mantem a potencia', () => {
    const r = resolverRede({ fixos: { 'REDE:F': 127, 'REDE:N': 0 }, chaves: [{ id: 'q', a: 'REDE:F', b: 'X', fechada: true, ohm: 0.5 }], cargas: [{ id: 'I', a: 'X', b: 'REDE:N', potenciaW: 1270, tensaoNominalV: 127, classe: 'eletronico' }] });
    expect(r.cargas.I.potenciaW).toBeCloseTo(1270, 0); // fonte eletronica de uma tensao so tambem segura a potencia
  });
  it('save: a termica vai junto; sem ela, tudo a temperatura ambiente', () => {
    const loja = new Map();
    const st = { getItem: (k) => loja.get(k) ?? null, setItem: (k, v) => loja.set(k, v) };
    const { e, fF } = chuveiro({ correnteA: 32, secao: 6 });
    const q = andar(e, 5).e;
    salvarLivre(st, fase.id, q);
    expect(carregarLivre(st, fase.id).estado.livre.energia.termica.fios[fF]).toBeCloseTo(termica(q).fios[fF]);
    const { termica: _t, ...energia } = q.livre.energia;
    salvarLivre(st, fase.id, { ...q, livre: { ...q.livre, energia } });
    expect(avancarFisica(carregarLivre(st, fase.id).estado, 1, regras, fase).eventos).toEqual([]);
  });
  it('continuidade: fio bom le 0,0 Ω e apita', () => {
    const { e, q, fF } = chuveiro({ correnteA: 32, secao: 6 });
    const off = energizar(alternarComponente(e, q), fase, regras);
    const c = medirContinuidade(resolverLivre(off, fase, regras), `dj:${q}:out`, resolverLivre(off, fase, regras).rede.condutores.find((k) => k.id === fF).b);
    expect(c).toMatchObject({ continuidade: true, texto: '0,0 Ω' });
  });
});
