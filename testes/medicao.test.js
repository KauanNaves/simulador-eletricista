// Medicao (rodada 15): multimetro, alicate, detector e testador de tomada sobre redes sinteticas (rede.js).
import { describe, it, expect } from 'vitest';
import { resolverRede } from '../src/jogo/rede.js';
import { medirTensao, medirContinuidade, medirCorrente, testarTomada, detectar } from '../src/jogo/medicao.js';

const opcoes = { tensaoNominalV: 220 };
// Quadro minimo: rede -> Q1 (disjuntor 1P) -> dj:Q1:out; neutro e terra nas barras.
function base({ q1 = true } = {}) {
  return {
    fixos: { 'REDE:F': 220, 'REDE:N': 0, TERRA: 0 },
    condutores: [
      { id: 'ponte:N', a: 'REDE:N', b: 'BARRA:N' },
      { id: 'ponte:PE', a: 'TERRA', b: 'BARRA:PE' },
    ],
    chaves: [{ id: 'Q1:1', a: 'REDE:F', b: 'dj:Q1:out', fechada: q1 }],
    cargas: [],
    protecoes: [{ id: 'Q1', correnteA: 10, chaves: ['Q1:1'] }],
  };
}
const resolver = (rede) => ({ ...resolverRede(rede, opcoes), rede, opcoes });
const fio = (id, a, b) => ({ id, a, b });
// Tomada no ponto p1 (caixa cx-p1): fios para F, N e PE (cada um opcional / trocavel).
function tomada({ F = 'dj:Q1:out', N = 'BARRA:N', PE = 'BARRA:PE', q1 = true } = {}) {
  const r = base({ q1 });
  if (F) r.condutores.push(fio('F1', F, 'mod:cx-p1:F'));
  if (N) r.condutores.push(fio('F2', N, 'mod:cx-p1:N'));
  if (PE) r.condutores.push(fio('F3', PE, 'mod:cx-p1:PE'));
  return r;
}

describe('multimetro V~', () => {
  const med = resolver(tomada());
  it('220 V entre fase e neutro', () => {
    expect(medirTensao(med, 'mod:cx-p1:F', 'mod:cx-p1:N').volts).toBeCloseTo(220);
    expect(medirTensao(med, 'dj:Q1:out', 'BARRA:N').texto).toBe('220 V');
  });
  it('0 V entre neutro e terra', () => {
    const m = medirTensao(med, 'mod:cx-p1:N', 'mod:cx-p1:PE');
    expect(m.volts).toBeCloseTo(0);
    expect(m.flutuante).toBe(false);
  });
  it('no solto = flutuante', () => {
    const r = tomada();
    r.condutores.push(fio('F9', 'BARRA:N', 'ponta:F9@cx-p1'));
    r.condutores.push(fio('F8', 'ponta:F8@cx-p1', 'ponta:F8@cx-p2'));
    const m = resolver(r);
    expect(medirTensao(m, 'mod:cx-p1:F', 'ponta:F8@cx-p1')).toMatchObject({ flutuante: true, texto: 'flutuante' });
    expect(medirTensao(m, 'mod:cx-p1:F', 'ponta:F9@cx-p1').volts).toBeCloseTo(220); // ponta solta de um fio ligado
  });
});

describe('continuidade', () => {
  it('com o disjuntor desligado: 0 Ω e bip num fio; OL entre fase e neutro sem carga', () => {
    const med = resolver(tomada({ q1: false }));
    expect(medirContinuidade(med, 'dj:Q1:out', 'mod:cx-p1:F')).toMatchObject({ energizado: false, ohms: 0, continuidade: true });
    const ab = medirContinuidade(med, 'mod:cx-p1:F', 'mod:cx-p1:N');
    expect(ab.ohms).toBe(Infinity);
    expect(ab.continuidade).toBe(false);
    expect(ab.texto).toBe('OL');
  });
  it('com o disjuntor ligado: aviso para desligar', () => {
    const med = resolver(tomada());
    const c = medirContinuidade(med, 'dj:Q1:out', 'mod:cx-p1:F');
    expect(c.energizado).toBe(true);
    expect(c.aviso).toBe('Desligue o disjuntor para medir continuidade');
  });
  it('lâmpada de 100 W lê ~484 Ω (sem bip)', () => {
    const r = base({ q1: false });
    r.condutores.push(fio('F4', 'dj:Q1:out', 'mod:cx-p2:F'), fio('F5', 'BARRA:N', 'mod:cx-p2:N'));
    r.cargas.push({ id: 'carga:p2', a: 'mod:cx-p2:F', b: 'mod:cx-p2:N', potenciaW: 100 });
    const c = medirContinuidade(resolver(r), 'mod:cx-p2:F', 'BARRA:N');
    expect(c.ohms).toBeCloseTo(484, 0);
    expect(c.continuidade).toBe(false);
  });
});

describe('testador de tomada (3 LEDs)', () => {
  const caso = (o) => testarTomada(resolver(tomada(o)), 'p1').id;
  it('os 6 diagnósticos', () => {
    expect(caso({})).toBe('correta');
    expect(caso({ PE: null })).toBe('sem-terra');
    expect(caso({ N: null })).toBe('sem-neutro');
    expect(caso({ F: 'BARRA:N', N: 'dj:Q1:out' })).toBe('invertidos');
    // fase no borne de terra (sem a haste: o terra fica flutuante e nao desarma)
    const r = base();
    r.condutores.push(fio('F1', 'dj:Q1:out', 'mod:cx-p1:PE'), fio('F2', 'BARRA:N', 'mod:cx-p1:N'));
    expect(testarTomada(resolver(r), 'p1')).toMatchObject({ id: 'fase-no-terra', leds: [false, false, true] });
    expect(caso({ q1: false })).toBe('sem-energia');
  });
  it('correta = LEDs F–N e F–T acesos', () => {
    expect(testarTomada(resolver(tomada()), 'p1')).toMatchObject({ padrao: '110', texto: 'correta' });
  });
});

describe('alicate e detector', () => {
  it('alicate numa lâmpada de 100 W = P/V', () => {
    const r = base();
    r.condutores.push(fio('F4', 'dj:Q1:out', 'mod:cx-p2:F'), fio('F5', 'BARRA:N', 'mod:cx-p2:N'));
    r.cargas.push({ id: 'carga:p2', a: 'mod:cx-p2:F', b: 'mod:cx-p2:N', potenciaW: 100 });
    const med = resolver(r);
    expect(medirCorrente(med, 'F4').amperes).toBeCloseTo(100 / 220, 4);
    expect(medirCorrente(med, 'F5').amperes).toBeCloseTo(100 / 220, 4);
    expect(medirCorrente(med, 'F99').amperes).toBe(0);
  });
  it('neutro no interruptor: o bocal fica com fase mesmo com a luz apagada', () => {
    const r = base();
    // fase direto no bocal; bocal N -> retorno -> interruptor (aberto) -> neutro (errado: o interruptor corta o neutro)
    r.condutores.push(fio('F4', 'dj:Q1:out', 'mod:cx-p2:F'), fio('F5', 'mod:cx-p2:N', 'mod:cx-s1:R'), fio('F6', 'BARRA:N', 'mod:cx-s1:L'));
    r.chaves.push({ id: 'int:s1', a: 'mod:cx-s1:L', b: 'mod:cx-s1:R', fechada: false });
    r.cargas.push({ id: 'carga:p2', a: 'mod:cx-p2:F', b: 'mod:cx-p2:N', potenciaW: 100 });
    const med = resolver(r);
    expect(med.cargas['carga:p2'].ligada).toBe(false);
    expect(detectar(med, 'cx-p2').energizado).toBe(true);
    expect(detectar(med, 'mod:cx-p2:N').energizado).toBe(true); // os dois contatos do bocal com 220 V
    expect(detectar(med, 'F5').energizado).toBe(true); // o retorno tambem
    expect(detectar(med, 'F6').energizado).toBe(false); // o neutro nao
  });
});
