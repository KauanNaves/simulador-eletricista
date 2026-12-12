import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import regras from '../regras/regras.json';
import {
  correntePonto,
  correnteProjeto,
  secaoEfetiva,
  capacidadeConducao,
  quedaTensaoPercent,
  areaInternaEletrodutoMm2,
  limiteOcupacao,
  distanciaHorizontalAoBoxCm,
} from '../motor/index.js';
import { num, normalizarCor } from '../motor/util.js';

describe('calculos', () => {
  it('corrente do chuveiro de 5500 W em 220 V e 25 A', () => {
    expect(correntePonto({ potenciaVA: 5500 }, 220)).toBeCloseTo(25, 6);
  });

  it('corrente de projeto soma os pontos do circuito', () => {
    const pontos = [
      { circuitoId: 'a', potenciaVA: 1100 },
      { circuitoId: 'a', potenciaVA: 1100 },
      { circuitoId: 'b', potenciaVA: 5000 },
    ];
    expect(correnteProjeto({ id: 'a' }, pontos, 220)).toBeCloseTo(10, 6);
  });

  it('secao efetiva e o menor condutor carregado (ignora o terra)', () => {
    const c = {
      secaoMm2: 4,
      condutores: [
        { funcao: 'fase', secaoMm2: 4 },
        { funcao: 'neutro', secaoMm2: 2.5 },
        { funcao: 'terra', secaoMm2: 1.5 },
      ],
    };
    expect(secaoEfetiva(c)).toBe(2.5);
  });

  it('capacidade de conducao vem da tabela; secao fora da tabela da null', () => {
    expect(capacidadeConducao(2.5, regras)).toBe(24);
    expect(capacidadeConducao(0.75, regras)).toBeNull();
  });

  it('queda de tensao monofasica segue a formula 2.rho.L.Ib/(S.V)', () => {
    // 2 * 0,021 * 8 * 25 / (4 * 220) * 100 = 0,9545% (cobre a 70 °C)
    expect(quedaTensaoPercent(25, 8, 4, 220, regras)).toBeCloseTo(0.9545, 3);
  });

  it('limite de ocupacao por numero de condutores', () => {
    expect(limiteOcupacao(1, regras)).toBe(0.53);
    expect(limiteOcupacao(2, regras)).toBe(0.31);
    expect(limiteOcupacao(3, regras)).toBe(0.4);
    expect(limiteOcupacao(7, regras)).toBe(0.4);
  });

  it('eletroduto fora da tabela da null', () => {
    expect(areaInternaEletrodutoMm2(20, regras)).toBeGreaterThan(0);
    expect(areaInternaEletrodutoMm2(15, regras)).toBeNull();
  });

  it('distancia horizontal ao box: fora, na borda e dentro', () => {
    const box = { x: 0, z: 0, larguraCm: 90, profundidadeCm: 90 };
    expect(distanciaHorizontalAoBoxCm({ x: 150, z: 40 }, box)).toBe(60);
    expect(distanciaHorizontalAoBoxCm({ x: 120, z: 130 }, box)).toBe(50);
    expect(distanciaHorizontalAoBoxCm({ x: 40, z: 40 }, box)).toBe(0);
  });

  it('formatacao de numero e normalizacao de cor', () => {
    expect(num(25, 1)).toBe('25,0');
    expect(num(17.5)).toBe('17,5');
    expect(normalizarCor('Verde/Amarelo')).toBe('verde-amarelo');
    expect(normalizarCor(' Azul Claro ')).toBe('azul-claro');
  });
});

describe('isolamento do motor', () => {
  it('o motor nao importa three.js nem usa DOM', () => {
    const pasta = new URL('../motor/', import.meta.url);
    for (const arquivo of readdirSync(pasta)) {
      const codigo = readFileSync(new URL(arquivo, pasta), 'utf8');
      expect(codigo).not.toMatch(/(from\s+|import\s*\(\s*)['"]three/);
      expect(codigo).not.toMatch(/\b(document|window|globalThis|self|navigator|localStorage|sessionStorage|requestAnimationFrame|HTMLElement)\b/);
    }
  });
});
