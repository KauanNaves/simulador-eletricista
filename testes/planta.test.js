import { describe, it, expect } from 'vitest';
import fase from '../fases/banheiro.json';
import {
  blocosDaFase,
  obstaculosDaFase,
  limitesDaFase,
  facesDoBox,
  soleirasDoBox,
  posicaoInicial,
} from '../src/cena/planta.js';
import { moverComColisao, colideComAlgum } from '../src/cena/colisao.js';

const RAIO = 20;

describe('geometria da fase', () => {
  it('banheiro 200 x 250 e pe-direito 270', () => {
    const banho = fase.geometria.areas.find((a) => a.comodo === 'banheiro');
    expect([banho.larguraCm, banho.profundidadeCm]).toEqual([200, 250]);
    expect(fase.peDireitoCm).toBe(270);
  });

  it('a parede da porta vira dois pedacos e uma verga', () => {
    const div = blocosDaFase(fase).filter((b) => b.id.startsWith('divisoria'));
    expect(div.map((b) => b.id).sort()).toEqual(['divisoria-a', 'divisoria-b', 'divisoria-verga']);
    const verga = div.find((b) => b.tipo === 'verga');
    expect([verga.x1, verga.x2, verga.y1, verga.y2]).toEqual([100, 170, 210, 270]);
  });

  it('a verga nao barra o jogador, a bancada e o vaso barram', () => {
    const ids = obstaculosDaFase(fase).map((o) => o.id);
    expect(ids).not.toContain('divisoria-verga');
    expect(ids).toEqual(expect.arrayContaining(['bancada', 'vaso', 'divisoria-a']));
  });

  it('limites externos incluem a espessura das paredes', () => {
    expect(limitesDaFase(fase)).toEqual({ x1: -15, z1: -15, x2: 215, z2: 380 });
  });

  it('box no canto: duas faces de parede e soleira em L nos lados abertos', () => {
    expect(facesDoBox(fase)).toEqual([
      { eixo: 'x', valor: 0, de: 0, ate: 90, normal: 1 },
      { eixo: 'z', valor: 0, de: 0, ate: 90, normal: 1 },
    ]);
    expect(soleirasDoBox(fase)).toHaveLength(2);
  });

  it('o jogador comeca no corredor, fora das paredes', () => {
    const p = posicaoInicial(fase);
    expect(p.z).toBeGreaterThan(265);
    expect(colideComAlgum(p.x, p.z, RAIO, obstaculosDaFase(fase))).toBe(false);
  });
});

describe('colisao', () => {
  const obst = obstaculosDaFase(fase);

  it('nao atravessa a parede divisoria fora da porta', () => {
    const p = moverComColisao({ x: 50, z: 300 }, { x: 0, z: -200 }, RAIO, obst);
    expect(p.z).toBeGreaterThanOrEqual(265 + RAIO - 0.01);
  });

  it('passa pela porta (70 cm)', () => {
    const p = moverComColisao({ x: 135, z: 300 }, { x: 0, z: -150 }, RAIO, obst);
    expect(p.z).toBeLessThan(200);
  });

  it('desliza rente a parede em vez de travar', () => {
    const p = moverComColisao({ x: 40, z: 120 }, { x: -100, z: 30 }, RAIO, obst);
    expect(p.x).toBeCloseTo(RAIO, 0);
    expect(p.z).toBeCloseTo(150, 5);
  });

  it('nao entra na bancada', () => {
    const p = moverComColisao({ x: 100, z: 145 }, { x: 100, z: 0 }, RAIO, obst);
    expect(p.x).toBeLessThanOrEqual(150 - RAIO + 0.01);
  });
});
