import { describe, it, expect } from 'vitest';
import { construirObra } from '../src/cena/construir.js';
import { obstaculosDaFase, posicaoInicial, blocosDaFase } from '../src/cena/planta.js';
import { colideComAlgum, moverComColisao } from '../src/cena/colisao.js';
import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { modeloCasa2Quartos } from '../src/jogo/planta/modelos.js';

const RAIO = 20;

describe('casa 3D gerada pela planta', () => {
  const { fase } = projetoParaFase(modeloCasa2Quartos());
  const { obra, obstaculos } = construirObra(fase);
  const todos = [...obstaculosDaFase(fase), ...obstaculos];

  it('paredes da casa inteira em poucas malhas e moveis fundidos por material', () => {
    let malhas = 0;
    obra.traverse((o) => o.isMesh && malhas++);
    expect(malhas).toBeLessThan(60);
    const paredes = obra.children.find((o) => o.name === 'paredes');
    expect(paredes.children.length).toBeLessThanOrEqual(3); // reboco, fachada, corte
  });

  it('janela vira peitoril + verga; porta so verga', () => {
    const b = blocosDaFase(fase);
    const jan = fase.geometria.aberturas.find((a) => a.id === 'janela4');
    const da = b.filter((x) => x.id.startsWith(jan.paredeId + '-'));
    expect(da.some((x) => x.id.includes('peitoril') && x.y2 === 100)).toBe(true);
    expect(da.some((x) => x.tipo === 'verga' && x.y1 === 220)).toBe(true);
  });

  it('nasce fora, livre, e entra pela porta da frente ate a sala', () => {
    const ini = posicaoInicial(fase);
    expect(ini.z).toBeGreaterThan(640);
    expect(colideComAlgum(ini.x, ini.z, RAIO, todos)).toBe(false);
    let p = { x: ini.x, z: ini.z };
    for (let i = 0; i < 100; i++) p = moverComColisao(p, { x: 0, z: -5 }, RAIO, todos);
    expect(p.z).toBeLessThan(560); // passou do vao (640) e entrou na sala
  });

  it('as paredes barram fora das portas (nao atravessa da sala para o quarto 1)', () => {
    let p = { x: 150, z: 450 };
    expect(colideComAlgum(p.x, p.z, RAIO, todos)).toBe(false);
    for (let i = 0; i < 60; i++) p = moverComColisao(p, { x: 0, z: -5 }, RAIO, todos);
    expect(p.z).toBeGreaterThan(330);
  });
});
