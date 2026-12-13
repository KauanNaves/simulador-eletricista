import { describe, it, expect } from 'vitest';
import fase from '../fases/banheiro.json';
import { construirObra } from '../src/cena/construir.js';
import { obstaculosDaFase, posicaoInicial } from '../src/cena/planta.js';
import { colideComAlgum, moverComColisao } from '../src/cena/colisao.js';

const RAIO = 20;

describe('obra 3D com a biblioteca de moveis', () => {
  const { obra, obstaculos } = construirObra(fase);
  const todos = [...obstaculosDaFase(fase), ...obstaculos];

  it('monta com poucas malhas (paredes fundidas por acabamento)', () => {
    let malhas = 0;
    obra.traverse((o) => o.isMesh && malhas++);
    expect(malhas).toBeLessThan(60);
    const paredes = obra.children.find((o) => o.name === 'paredes');
    expect(paredes.children.map((m) => m.name).sort()).toEqual(['paredes-bloco', 'paredes-chapisco', 'paredes-corte', 'paredes-reboco']);
  });

  it('folha da porta aberta para dentro do banheiro, junto ao batente de x = 100', () => {
    const folha = obstaculos.find((o) => o.id.startsWith('porta'));
    expect(folha.x1).toBeGreaterThanOrEqual(100);
    expect(folha.x2).toBeLessThan(108);
    expect(folha.z1).toBeGreaterThan(170);
    expect(folha.z2).toBeLessThanOrEqual(252);
  });

  it('o jogador nasce livre e passa do corredor ao banheiro e ao quadro', () => {
    const ini = posicaoInicial(fase);
    expect(colideComAlgum(ini.x, ini.z, RAIO, todos)).toBe(false);
    expect(colideComAlgum(50, 318, RAIO, todos)).toBe(false); // frente do quadro
    let p = { x: ini.x, z: ini.z };
    for (let i = 0; i < 40; i++) p = moverComColisao(p, { x: 0, z: -5 }, RAIO, todos);
    expect(p.z).toBeLessThan(200);
    p = { x: ini.x, z: ini.z };
    for (let i = 0; i < 40; i++) p = moverComColisao(p, { x: -3, z: 0.5 }, RAIO, todos);
    expect(p.x).toBeLessThan(60);
  });
});
