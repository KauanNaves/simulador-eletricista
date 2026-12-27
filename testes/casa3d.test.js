import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { construirObra } from '../src/cena/construir.js';
import { obstaculosDaFase, posicaoInicial, blocosDaFase } from '../src/cena/planta.js';
import { colideComAlgum, moverComColisao } from '../src/cena/colisao.js';
import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { modeloCasa2Quartos } from '../src/jogo/planta/modelos.js';
import banheiro from '../fases/banheiro.json';

const RAIO = 20;
/** O banheiro pronto do Livre: sem bancada nem vaso. */
const banheiroLivre = { ...banheiro, geometria: { ...banheiro.geometria, bancada: null, vaso: null } };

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

  it('obra na fase da eletrica: sem moveis nem loucas; nada solto no chao', () => {
    expect(fase.geometria.moveis.length).toBeGreaterThan(3); // a planta continua mobiliada (editor)
    const comMoveis = construirObra({ ...fase, mobiliada: true });
    const contar = (o) => {
      let n = 0;
      o.getObjectByName('moveis').traverse((k) => k.isMesh && n++);
      return n;
    };
    expect(contar(obra)).toBeLessThan(contar(comMoveis.obra));
    expect(obstaculos.length).toBeLessThan(comMoveis.obstaculos.length);
  });

  it('rodada 29: nada no chao dos comodos nem do corredor do banheiro para encurtar o zoom', () => {
    // De cima para baixo, em cada comodo: so a porta aberta e o ralo (rente ao piso) podem aparecer.
    for (const f of [fase, banheiroLivre]) {
      const { obra: o } = construirObra(f, { portasMoveis: true });
      o.updateMatrixWorld(true);
      const moveis = o.getObjectByName('moveis');
      const ray = new THREE.Raycaster();
      const altos = [];
      for (const a of f.geometria.areas) for (let x = a.x + 12; x < a.x + a.larguraCm - 10; x += 12) for (let z = a.z + 12; z < a.z + a.profundidadeCm - 10; z += 12) {
        ray.set(new THREE.Vector3(x / 100, 1.9, z / 100), new THREE.Vector3(0, -1, 0));
        const h = ray.intersectObject(moveis, true)[0];
        if (h && h.point.y > 0.05) altos.push([a.comodo, x, z, h.point.y]);
      }
      expect(altos).toEqual([]);
    }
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

import { folhaDaPorta } from '../src/jogo/planta/simbolos.js';
import { analisarProjeto } from '../src/jogo/planta/analise.js';
import { criarVista, paraTela, paraCm, zoomEm, enquadrar } from '../src/editor/vista.js';

describe('editor e 3D concordam', () => {
  const projeto = modeloCasa2Quartos();
  const { fase } = projetoParaFase(projeto);
  const { obstaculos } = construirObra(fase);
  const a = analisarProjeto(projeto);

  it('a folha desenhada no editor fica no mesmo lugar da folha 3D (todas as portas)', () => {
    const folhas = obstaculos.filter((o) => o.id.startsWith('porta'));
    expect(folhas).toHaveLength(a.portas.length);
    for (const p of a.portas) {
      const f = folhaDaPorta(p);
      const meio = { x: (f.dobradica.x + f.aberta.x) / 2, z: (f.dobradica.z + f.aberta.z) / 2 };
      const perto = folhas.some((o) => meio.x > o.x1 - 6 && meio.x < o.x2 + 6 && meio.z > o.z1 - 6 && meio.z < o.z2 + 6);
      expect(perto, p.id).toBe(true);
    }
  });

  it('vista: cm <-> tela, zoom no ponto e enquadrar', () => {
    let v = criarVista();
    const p = paraTela(v, 120, 80);
    expect(paraCm(v, p.x, p.y)).toEqual({ x: 120, z: 80 });
    const z = zoomEm(v, p.x, p.y, 2);
    const q = paraTela(z, 120, 80);
    expect(q.x).toBeCloseTo(p.x, 6);
    expect(q.y).toBeCloseTo(p.y, 6);
    v = enquadrar({ x1: 0, z1: 0, x2: 860, z2: 820 }, 800, 400, 20);
    const c = paraTela(v, 430, 410);
    expect(c.x).toBeCloseTo(400, 6);
    expect(c.y).toBeCloseTo(200, 6);
    expect(820 * v.escala).toBeLessThanOrEqual(360 + 0.01);
  });
});
