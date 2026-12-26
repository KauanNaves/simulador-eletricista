// Rodada 28: correcoes da auditoria de fisica de 26/12/2026 (um bloco por item). Contas a mao nos comentarios.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { resolverRede } from '../src/jogo/rede.js';
import { curvaDoFio, tempoDesarmeS, passo, cruza, passoBorne, cruzaBorne, alvoBimetal } from '../src/jogo/termica.js';
import { avancarFisica } from '../src/jogo/fisica.js';
import { testarTomada, tomadaCorreta } from '../src/jogo/medicao.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { quedasDosCircuitos } from '../src/jogo/queda.js';
import { circuitosDoQuadro, linhaDoCircuito, calcularLinha } from '../src/jogo/calculadora.js';
import { plugarAparelho, ligarAparelho } from '../src/jogo/aparelhos.js';
import { colocarComponente, tracarEletrodutoLivre, alternarComponente, energizar, circuitosLivres, criarEstadoLivre, resolverLivre } from '../src/jogo/livre.js';
import { fase, colocar, comQuadro, caboDeEntrada, rabichoQuadro, fio, ligarPonta, GERAL_2P, POS } from './fixtures/livreDoZero.js';

const F = regras.livre.fisica;
const Iz = regras.capacidadeConducaoA;
const F2 = { re: 127 * Math.cos((-120 * Math.PI) / 180), im: 127 * Math.sin((-120 * Math.PI) / 180) };

/** Casa 220 V monofasica com um ponto (tomada ou chuveiro) num disjuntor 1P. terra: 'certo' | 'solto' (no quadro) | null. */
function casa({ chave = 'tomada-20', pos = POS.tomada, secao = 2.5, correnteA = 20, curva = 'C', terra = 'certo', neutro = 'certo', aparelho = null, comprimentoX = 1 } = {}) {
  let e = comQuadro(criarEstadoLivre(fase));
  let cx, p, q, fF, fN, fT;
  e = colocarComponente(e, GERAL_2P).estado;
  e = caboDeEntrada(e, 'Q1').e;
  [e, cx, p] = colocar(e, chave, pos);
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 32);
  ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva, correnteA }));
  [e] = rabichoQuadro(e, 'preto', 'dj:Q1:out:1', `dj:${q}:in`, 10);
  [e, fF] = fio(e, 'quadro', cx, secao, 'preto');
  [e, fN] = fio(e, 'quadro', cx, secao, 'azul-claro');
  e = ligarPonta(e, `${fF}@quadro`, `dj:${q}:out`);
  e = ligarPonta(e, `${fF}@${cx}`, `mod:${cx}:F`);
  if (neutro === 'certo') e = ligarPonta(e, `${fN}@quadro`, 'barra-neutro-B1:1');
  e = ligarPonta(e, `${fN}@${cx}`, `mod:${cx}:N`);
  if (terra) {
    [e, fT] = fio(e, 'quadro', cx, secao, 'verde-amarelo');
    if (terra === 'certo') e = ligarPonta(e, `${fT}@quadro`, 'barra-terra-B2:1');
    e = ligarPonta(e, `${fT}@${cx}`, `mod:${cx}:PE`);
  }
  if (aparelho) {
    const r = plugarAparelho(e, p, aparelho, regras);
    expect(r.erro).toBeUndefined();
    e = r.estado;
  }
  // Casa maior: o mesmo circuito com o fio N vezes mais comprido (a rede usa ρL/S).
  const R = comprimentoX === 1 ? regras : { ...regras, resistividadeCobreOhmMm2PorM: regras.resistividadeCobreOhmMm2PorM * comprimentoX };
  e = energizar(alternarComponente(alternarComponente(e, 'Q1'), q), fase, R);
  return { e, cx, p, q, fF, fN, fT, R };
}
const insp = (k) => inspecionarLivre(k.e, fase, k.R ?? regras);
const texto = (k, re) => insp(k).filter((i) => re.test(i.texto));

describe('1. a Inspecao avisa terra e neutro soltos', () => {
  it('casa certa: nenhum aviso de terra, neutro ou queda', () => {
    for (const o of [{ aparelho: 'ferro' }, { chave: 'chuveiro', pos: POS.chuveiro, secao: 6, correnteA: 32 }]) expect(texto(casa(o), /sem terra|neutro solto|queda de tensão/)).toEqual([]);
  });
  it.each([['tomada-20', POS.tomada, 2.5, 20], ['chuveiro', POS.chuveiro, 6, 32]])('%s sem o fio terra ou com ele solto no quadro', (chave, pos, secao, correnteA) => {
    const sem = casa({ chave, pos, secao, correnteA, terra: null });
    expect(texto(sem, /sem terra/)).toEqual([expect.objectContaining({ tipo: 'fora_da_norma', pontoId: sem.p, texto: expect.stringMatching(/Leve um fio verde-amarelo/) })]);
    const solto = casa({ chave, pos, secao, correnteA, terra: 'solto' });
    expect(texto(solto, /sem terra/)[0].texto).toContain(`O fio ${solto.fT} está solto no quadro`);
  });
  it('neutro solto no quadro: com aparelho ligado, o borne N fica com 220 V (choque); sem, so nao fecha', () => {
    const k = casa({ neutro: 'solto', aparelho: 'ferro' });
    expect(Math.abs(resolverLivre(k.e, fase, regras).nos[`mod:${k.cx}:N`])).toBeCloseTo(220, 0);
    expect(texto(k, /neutro solto/)).toEqual([expect.objectContaining({ tipo: 'choque', texto: expect.stringMatching(new RegExp(`220 V.*O fio ${k.fN} está solto no quadro`)) })]);
    expect(texto(casa({ neutro: 'solto' }), /neutro solto/)).toEqual([expect.objectContaining({ tipo: 'incompleto' })]);
  });
});

describe('2. testador em tomada 220 V fase-fase', () => {
  const med = (F_, N, PE = { re: 0, im: 0 }) => ({ nos: {}, fasores: { 'mod:cx-p1:F': F_, 'mod:cx-p1:N': N, 'mod:cx-p1:PE': PE } });
  const F1 = { re: 127, im: 0 };
  it('F1 + F2 com terra: 220 / 127 / 127 V = correta', () => {
    const t = testarTomada(med(F1, F2), 'p1');
    expect(t).toMatchObject({ id: 'correta-ff', padrao: '111', tensaoTexto: '220 V' });
    expect(tomadaCorreta(t)).toBe(true);
    // Com 6 % de queda nas duas fases continua certa.
    expect(tomadaCorreta(testarTomada(med({ re: 119.4, im: 0 }, { re: F2.re * 0.94, im: F2.im * 0.94 }), 'p1'))).toBe(true);
  });
  it('neutro solto no bifasico tambem acende os 3 LEDs, mas segue "ligação errada"', () => {
    // N entre F1 e F2, a 2/3 do caminho: F-N 147 V, N-T 84 V.
    const N = { re: 127 + (2 / 3) * (F2.re - 127), im: (2 / 3) * F2.im };
    expect(testarTomada(med(F1, N), 'p1')).toMatchObject({ padrao: '111', id: 'ligacao-errada' });
    expect(tomadaCorreta(testarTomada(med(F1, { re: 0, im: 0 }), 'p1'))).toBe(true); // 127 V de sempre
  });
});

describe('3. so promete desarme quando o disjuntor desarma mesmo', () => {
  it('fase no borne do terra: com o terra ligado e curto; com o terra solto, carcaca viva e nada desarma', () => {
    const comFase = (terra) => {
      const k = casa({ terra });
      let e = k.e, r;
      [e, r] = fio(e, 'quadro', k.cx, 2.5, 'preto');
      e = ligarPonta(e, `${r}@quadro`, `dj:${k.q}:out`);
      e = ligarPonta(e, `${r}@${k.cx}`, `mod:${k.cx}:PE`);
      return { ...k, e: energizar(e, fase, regras) };
    };
    const curto = comFase('certo');
    expect(curto.e.livre.energia.componentes[curto.q]).toBe('desarmado');
    expect(texto(curto, /curto-circuito, o disjuntor desarma/)).toHaveLength(1);
    const vivo = comFase('solto');
    expect(vivo.e.livre.energia.componentes[vivo.q]).toBe('ligado');
    expect(texto(vivo, /curto-circuito, o disjuntor desarma/)).toEqual([]);
    expect(texto(vivo, /terra está solto no caminho: não fecha curto, nenhum disjuntor desarma/)).toEqual([expect.objectContaining({ tipo: 'choque' })]);
  });
  it('carga pouco acima da nominal: sobrecarga sem desarme; bem acima: diz em quanto tempo cai', () => {
    // Cooktop 3500 W, fp 0,98 = 3571 VA / 220 V = 16,2 A.
    const pouco = casa({ aparelho: 'inducao', correnteA: 16 });
    expect(texto(pouco, /passa do disjuntor/)).toEqual([expect.objectContaining({ tipo: 'aquecimento', texto: expect.stringMatching(/16,2 A.*pouco para ele desarmar/) })]);
    let e = pouco.e;
    for (let i = 0; i < 20; i++) ({ estado: e } = avancarFisica(e, 60, regras, fase)); // 20 h
    expect(e.livre.energia.componentes[pouco.q]).toBe('ligado');
    const muito = casa({ aparelho: 'inducao', correnteA: 10 });
    const t = tempoDesarmeS(3500 / 0.98 / 220, 10, F); // 1,62 x In: 177 s
    expect(texto(muito, /passa do disjuntor/)).toEqual([expect.objectContaining({ tipo: 'desarme', texto: expect.stringContaining(`uns ${Math.round(t / 60)} min`) })]);
    expect(avancarFisica(muito.e, 5, regras, fase).estado.livre.energia.componentes[muito.q]).toBe('desarmado');
  });
});

describe('4. o borne acompanha o fio', () => {
  it('forma exata = integracao numerica (RK4), inclusive com tau iguais', () => {
    for (const [x0, alvo, tau, contato, b0] of [[30, 277, 314, 47, 30], [200, 30, 160, 0, 60], [30, 400, 90, 5, 140], [150, 60, 400, 80, 30]]) {
      const k = { alvo: alvo + contato, tau: 90, fio: { x0, alvo, tau } };
      const f = (t, b) => (passo(x0, alvo, tau, t) + contato - b) / 90;
      let b = b0, hora = b0 >= 150 ? 0 : Infinity;
      const h = 0.05;
      for (let i = 0; i < 24000; i++) {
        const t = i * h, k1 = f(t, b), k2 = f(t + h / 2, b + (h / 2) * k1), k3 = f(t + h / 2, b + (h / 2) * k2), k4 = f(t + h, b + h * k3);
        const n = b + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
        if (hora === Infinity && n >= 150) hora = t + (h * (150 - b)) / (n - b);
        b = n;
        if (i % 4000 === 3999) expect(passoBorne(b0, k, t + h)).toBeCloseTo(b, 2);
      }
      const c = cruzaBorne(b0, k, 150);
      if (hora === Infinity) expect(c).toBe(Infinity);
      else expect(c).toBeCloseTo(hora, 2);
    }
  });
  it('borne apertado nunca queima antes do fio nem do disjuntor, nos pares normais', () => {
    // 6 mm² com 102 A num C40: antes, o borne "queimava" em 47 s com o fio a 64 °C.
    for (const [In, S] of [[16, 1.5], [20, 2.5], [32, 4], [40, 6], [50, 10]]) for (let x = 1.4; x < F.disjuntor.magnetico.C; x += 0.1) {
      const I = x * In, k = curvaDoFio(I, { secaoMm2: S, izA: Iz[S] }, F);
      const queima = cruzaBorne(30, { alvo: k.alvo + I * I * F.contato.bomOhm * F.borne.kPorW, tau: F.borne.tauS, fio: { x0: 30, ...k } }, F.borne.limiteC);
      expect(queima).toBeGreaterThan(tempoDesarmeS(I, In, F));
    }
  });
  it('no jogo: fio fino demais queima o fio primeiro, e o borne diz que a culpa e do fio', () => {
    // 8000 W / 220 V = 36 A em 1,5 mm² (17,5 A) com C40, tudo apertado: antes, o borne "queimava" em 103 s e o fio em 155 s.
    const { e, fF } = casa({ chave: 'chuveiro', pos: POS.chuveiro, secao: 1.5, correnteA: 40 });
    const R = { ...regras, livre: { ...regras.livre, cargas: { ...regras.livre.cargas, chuveiroW: 8000 } } };
    const { eventos } = avancarFisica(energizar({ ...e, instalacao: { ...e.instalacao } }, fase, R), 10, R, fase);
    expect(eventos[0]).toMatchObject({ tipo: 'fio-isolacao', causa: 'sobrecarga' });
    expect(eventos.some((k) => k.tipo === 'fio-isolacao' && k.alvo === fF)).toBe(true);
    const bornes = eventos.filter((k) => k.tipo === 'borne-queimado');
    expect(bornes.length).toBeGreaterThan(0);
    expect(bornes.every((k) => k.causa === 'sobrecarga')).toBe(true);
  });
});

describe('5. queda de tensao e carga real das tomadas', () => {
  const quedas = (k) => quedasDosCircuitos(k.e, fase, k.R, circuitosLivres(k.e, fase, k.R));
  it('a queda bate com 2ρLI/S e so avisa acima de 4 %', () => {
    const k = casa({ aparelho: 'forno-eletrico', comprimentoX: 6 });
    const [q] = quedas(k);
    const r = resolverLivre(k.e, fase, k.R);
    const ohm = r.rede.condutores.filter((c) => [k.fF, k.fN].includes(c.id)).reduce((s, c) => s + c.ohm, 0);
    // Divisor: queda = R / (R + 220²/1750 + resto da casa); o ponto recebe menos que os 220 V.
    expect(q.quedaPct).toBeCloseTo((ohm * q.correnteA * 100) / 220, 1);
    expect(q.quedaPct).toBeLessThan(4);
    expect(texto(k, /queda de tensão/)).toEqual([]);
    const longe = casa({ aparelho: 'forno-eletrico', comprimentoX: 25 });
    const [l] = quedas(longe);
    expect(l.quedaPct).toBeGreaterThan(4);
    expect(l.secaoIdealMm2).toBeGreaterThan(2.5);
    expect(texto(longe, /queda de tensão/)).toEqual([expect.objectContaining({ tipo: 'fora_da_norma', pontoId: longe.p, componenteId: longe.q, texto: expect.stringMatching(/máximo 4 %.*Use fio de/) })]);
    // Vale tambem com tudo desligado: o aviso e do projeto, nao do momento.
    const off = { ...longe, e: energizar(alternarComponente({ ...longe.e }, longe.q), fase, longe.R) };
    expect(texto({ ...off, e: ligarAparelho(off.e, longe.p, false) }, /queda de tensão/)).toHaveLength(1);
  });
  it('tomada vazia = 600 VA; com cooktop de 3500 W, vale o cooktop (Inspecao e calculadora)', () => {
    const carga = (k) => circuitosLivres(k.e, fase, regras).find((c) => c.componenteId === k.q).cargaW;
    expect(carga(casa())).toBe(600);
    expect(carga(casa({ aparelho: 'carregador' }))).toBe(600); // 20 W: a previsao da norma e maior
    const k = casa({ aparelho: 'inducao' });
    expect(carga(k)).toBeCloseTo(3500 / 0.98, 6);
    const linha = calcularLinha(linhaDoCircuito(circuitosDoQuadro(k.e, fase, regras).find((c) => c.componenteId === k.q), regras, 'mono220'), regras);
    expect(linha.correnteA).toBeCloseTo(16.2, 1); // antes: 2,7 A e um C10
    expect(linha).toMatchObject({ disjuntorA: 20, fioMm2: 2.5 });
  });
});

describe('6. sem degrau entre curto e sobrecarga no fio', () => {
  it('o tempo ate 160 °C cai aos poucos com a corrente', () => {
    const c = { secaoMm2: 1.5, izA: Iz['1.5'] };
    const t = (I) => { const k = curvaDoFio(I, c, F); return cruza(30, k.alvo, k.tau, F.fio.curtoC); };
    for (let I = 60; I < 400; I += 0.5) {
      expect(t(I + 0.5)).toBeLessThan(t(I));
      expect(t(I + 0.5) / t(I)).toBeGreaterThan(0.95); // antes: de 15,0 s para 6,0 s ao passar de 87,5 A
    }
  });
  it('disjuntor certo para o fio (In <= Iz) cai antes de estragar a capa', () => {
    const cai = (In, S, x, quente) => {
      const I = x * In, c = { secaoMm2: S, izA: Iz[S] }, k = curvaDoFio(I, c, F);
      return tempoDesarmeS(I, In, F, quente ? alvoBimetal(In, In, F) : 0) / cruza(quente ? curvaDoFio(In, c, F).alvo : 30, k.alvo, k.tau, F.fio.curtoC);
    };
    for (const quente of [false, true]) for (const [In, S] of [[10, 1.5], [16, 1.5], [20, 2.5], [32, 4], [40, 6], [50, 10]]) for (let x = 1.4; x < 7.1; x += 0.05) expect(cai(In, S, x, quente)).toBeLessThan(1);
    // C16 em 1,5 mm² a frio, colado no limiar do magnetico (115 a 120 A): empate tecnico, ate 3 % de diferenca.
    expect(cai(16, 1.5, 7.49, false)).toBeLessThan(1.03);
  });
});

describe('7. dois curtos ao mesmo tempo: cada disjuntor com a sua causa', () => {
  const rede = (condutores, cargas = []) => ({
    fixos: { 'REDE:F': 127, 'REDE:N': 0, TERRA: 0 }, condutores, cargas,
    chaves: [{ id: 'G', a: 'REDE:F', b: 'B', fechada: true, ohm: 0.02 }, { id: 'Q1', a: 'B', b: 'q1', fechada: true, ohm: 0.01 }, { id: 'Q2', a: 'B', b: 'q2', fechada: true, ohm: 0.01 }],
    protecoes: [{ id: 'Q1', chaves: ['Q1'], correnteA: 16, curva: 'B' }, { id: 'Q2', chaves: ['Q2'], correnteA: 16, curva: 'B' }],
  });
  it('fase-neutro num, fase-terra no outro', () => {
    const r = resolverRede(rede([{ id: 'c1', a: 'q1', b: 'REDE:N', ohm: 0.4 }, { id: 'c2', a: 'q2', b: 'TERRA', ohm: 0.4 }]));
    const d = Object.fromEntries(r.desarmes.map((k) => [k.protecaoId, k]));
    expect(d.Q1).toMatchObject({ motivo: 'curto', entre: 'neutro', condutores: ['c1'] });
    expect(d.Q2).toMatchObject({ motivo: 'curto', entre: 'terra', condutores: ['c2'] });
  });
  it('partida de motor que derruba um disjuntor nao vira "curto" por causa de um curto fraco em outro', () => {
    const r = resolverRede(rede([{ id: 'c1', a: 'q1', b: 'REDE:N', ohm: 3 }, { id: 'n', a: 'mN', b: 'REDE:N', ohm: 0.05 }], [{ id: 'M', a: 'q2', b: 'mN', potenciaW: 1800, tensaoNominalV: 127, fp: 0.9, fatorPartida: 6 }]));
    expect(r.desarmes).toEqual([expect.objectContaining({ protecaoId: 'Q2', motivo: 'sobrecarga', partida: true })]);
    // O curto de 41 A continua no Q1: quando o bimetal o derrubar, a causa e o curto dele.
    expect(r.protecoes.Q1.curto).toMatchObject({ entre: 'neutro', condutores: ['c1'] });
    expect(r.protecoes.Q2.curto).toBeUndefined();
  });
});
