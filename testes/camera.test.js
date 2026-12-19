import { describe, it, expect } from 'vitest';
import {
  ALTURA_OLHOS_CM, fovVertical, fovHorizontal, criarBalanco, avancarBalanco, BALANCO_CM,
  FOV_VERTICAL_MIN_GRAUS, FOV_VERTICAL_MAX_GRAUS,
} from '../src/cena/camera.js';

describe('camera em primeira pessoa', () => {
  it('olhos a 158 cm', () => expect(ALTURA_OLHOS_CM).toBe(158));
  it('tela larga 16:9: horizontal 80° e vertical ~50,5°', () => {
    const v = fovVertical(16 / 9);
    expect(v).toBeCloseTo(50.5, 0);
    expect(fovHorizontal(v, 16 / 9)).toBeCloseTo(80, 5);
  });
  it('celular deitado (2,16): vertical no minimo de 50°, horizontal ~91°, longe dos 115° de antes', () => {
    const a = 844 / 390;
    expect(fovVertical(a)).toBe(FOV_VERTICAL_MIN_GRAUS);
    const h = fovHorizontal(fovVertical(a), a);
    expect(h).toBeGreaterThan(85);
    expect(h).toBeLessThan(95);
    expect(fovHorizontal(70, a)).toBeGreaterThan(110); // o FOV antigo
  });
  it('em pe (0,46): vertical no maximo de 70°', () => {
    expect(fovVertical(390 / 844)).toBe(FOV_VERTICAL_MAX_GRAUS);
  });
  it('proporcao invalida nao quebra', () => {
    for (const a of [0, -1, NaN, Infinity]) {
      const v = fovVertical(a);
      expect(v).toBeGreaterThanOrEqual(50);
      expect(v).toBeLessThanOrEqual(70);
    }
  });
});

describe('balanco de caminhada', () => {
  const andar = (b, segundos, cmPorS, ligado = true) => {
    const vals = [];
    for (let t = 0; t < segundos; t += 1 / 60) vals.push(avancarBalanco(b, cmPorS / 60, 1 / 60, ligado));
    return vals;
  };
  it('andando oscila ate ±BALANCO_CM (sutil: no maximo 1 cm)', () => {
    expect(BALANCO_CM).toBeLessThanOrEqual(1);
    const vals = andar(criarBalanco(), 3, 320);
    const max = Math.max(...vals);
    const min = Math.min(...vals);
    expect(max).toBeLessThanOrEqual(BALANCO_CM + 1e-9);
    expect(max).toBeGreaterThan(0.8 * BALANCO_CM);
    expect(min).toBeLessThan(-0.8 * BALANCO_CM);
  });
  it('andando a 320 cm/s balanca devagar (no maximo ~2,5 ciclos por segundo)', () => {
    const vals = andar(criarBalanco(), 4, 320);
    let subidas = 0;
    for (let i = 1; i < vals.length; i++) if (vals[i - 1] < 0 && vals[i] >= 0) subidas++;
    expect(subidas / 4).toBeLessThanOrEqual(2.5);
  });
  it('parado nao balanca: volta a 0 e fica em 0', () => {
    const b = criarBalanco();
    andar(b, 2, 140);
    const parado = andar(b, 2, 0);
    expect(parado.at(-1)).toBe(0);
    expect(andar(criarBalanco(), 2, 0).every((v) => v === 0)).toBe(true);
  });
  it('desligado: sempre 0', () => {
    expect(andar(criarBalanco(), 2, 140, false).every((v) => v === 0)).toBe(true);
  });
});
