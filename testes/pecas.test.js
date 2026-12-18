import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  CATALOGO_PECAS, disjuntorDin, drBipolar, dps, barramento, moduloTomada, moduloInterruptor, bocalLampada, caixaEmbutir,
  suporte, quadroDistribuicao, trilhoDin, encaixarNoQuadro, pontoDoModelo, POSICAO_GERAL, posicaoNoTrilho, ligarDisjuntor, apertarBorne, animarPecas, bornesNoMundo, fioCurvo, pontaDeFio,
} from '../src/cena/pecas.js';

const nomes = (p) => Object.keys(p.userData.bornes).sort();

describe('pecas 3D: bornes com os nomes do contrato (docs/MONTAGEM.md)', () => {
  it('modulos e bocal', () => {
    expect(nomes(moduloTomada({ correnteA: 10 }))).toEqual(['F', 'N', 'PE']);
    expect(nomes(moduloTomada({ correnteA: 20 }))).toEqual(['F', 'N', 'PE']);
    expect(nomes(moduloInterruptor({ tipo: 'simples' }))).toEqual(['L', 'R']);
    expect(nomes(moduloInterruptor({ tipo: 'paralelo' }))).toEqual(['C', 'R1', 'R2']);
    const b = bocalLampada();
    expect(nomes(b)).toEqual(['F', 'N', 'R']);
    expect(b.userData.bornes.R).toBe(b.userData.bornes.F);
  });

  it('quadro: disjuntor 1P/2P, DR, DPS e barramentos', () => {
    expect(nomes(disjuntorDin({ polos: 1 }))).toEqual(['in', 'out']);
    expect(nomes(disjuntorDin({ polos: 2 }))).toEqual(['in:1', 'in:2', 'out:1', 'out:2']);
    expect(nomes(drBipolar())).toEqual(['in:1', 'in:2', 'out:1', 'out:2']);
    expect(nomes(dps())).toEqual(['in', 'pe']);
    expect(nomes(barramento({ tipo: 'terra', furos: 6 }))).toEqual(['1', '2', '3', '4', '5', '6']);
    const q = quadroDistribuicao();
    expect(q.userData.trilho.userData.modulos).toBe(14); // 12 + o geral
    expect(Object.keys(q.userData.barraTerra.userData.bornes)).toHaveLength(8);
    expect(q.userData.modulos).toBe(12);
  });

  it('escala real: disjuntor de 1 polo tem 18 mm de largura e entrada em cima', () => {
    const d = disjuntorDin({ polos: 1 });
    const caixa = new THREE.Box3().setFromObject(d);
    expect(caixa.max.x - caixa.min.x).toBeCloseTo(0.0176, 3);
    expect(d.userData.bornes.in.pos.y).toBeGreaterThan(0);
    expect(d.userData.bornes.in.dir.y).toBe(1);
    expect(d.userData.bornes.out.dir.y).toBe(-1);
  });

  it('cada borne aponta para um parafuso existente (quando tem)', () => {
    for (const { criar } of CATALOGO_PECAS) {
      const p = criar();
      for (const b of Object.values(p.userData.bornes)) if (b.parafuso) expect(p.userData.partes[b.parafuso], `${p.name}:${b.nome}`).toBeTruthy();
    }
  });

  it('geometria em cache: duas pecas iguais compartilham a malha', () => {
    const a = disjuntorDin({ polos: 1, correnteA: 16 });
    const b = disjuntorDin({ polos: 1, correnteA: 16 });
    expect(a.children[0].geometry).toBe(b.children[0].geometry);
  });

  it('alavanca e parafuso animam ate o alvo', () => {
    const d = disjuntorDin({ polos: 1 });
    ligarDisjuntor(d, true);
    for (let i = 0; i < 60; i++) animarPecas(d, 1 / 60);
    expect(d.userData.partes.alavanca.rotation.x).toBeLessThan(-0.45);
    const z0 = d.userData.partes['parafuso:in'].position.z;
    apertarBorne(d, 'in', true);
    for (let i = 0; i < 60; i++) animarPecas(d, 1 / 60);
    expect(d.userData.partes['parafuso:in'].position.z).toBeLessThan(z0 - 0.001);
    const t = moduloTomada();
    const zt = t.userData.partes['parafuso:F'].position.z;
    apertarBorne(t, 'F', true);
    for (let i = 0; i < 60; i++) animarPecas(t, 1 / 60);
    expect(t.userData.partes['parafuso:F'].position.z).toBeGreaterThan(zt + 0.001); // atras do modulo: desce para +z
  });

  it('quadro no referencial do modelo (mm): polos, entrada/saida, geral e barras', () => {
    const q = quadroDistribuicao();
    const ref = q.userData.referencia;
    const mm = (v) => v.clone().multiplyScalar(1000);
    const d = encaixarNoQuadro(q, disjuntorDin({ polos: 2 }), 3);
    const b = d.userData.bornes;
    const p1 = mm(b['in:1'].pos.clone().add(d.position)), p2 = mm(b['out:2'].pos.clone().add(d.position));
    expect(p1.x).toBeCloseTo((3 + 1 - 0.5) * 18, 3);
    expect(p1.y).toBeCloseTo(40, 3);
    expect(p2.x).toBeCloseTo((3 + 2 - 0.5) * 18, 3);
    expect(p2.y).toBeCloseTo(-40, 3);
    const g = encaixarNoQuadro(q, disjuntorDin({ polos: 2 }), POSICAO_GERAL);
    q.updateMatrixWorld(true);
    const caixaG = new THREE.Box3().setFromObject(g);
    expect((caixaG.min.x - ref.position.x) * 1000).toBeCloseTo(-41.8, 0);
    expect((caixaG.max.x - ref.position.x) * 1000).toBeCloseTo(-6.2, 0);
    for (const [barra, y] of [[q.userData.barraNeutro, -110], [q.userData.barraTerra, -140]]) {
      for (const n of [1, 8]) {
        const f = mm(barra.userData.bornes[String(n)].pos.clone().add(barra.position));
        expect(f.x).toBeCloseTo(15 + (n - 1) * 14, 3);
        expect(f.y).toBeCloseTo(y, 3);
      }
    }
    expect(pontoDoModelo(q, 0, 0).x).toBeCloseTo(ref.position.x, 6);
  });

  it('modulo: origem na frente e bornes 20 mm atras', () => {
    for (const m of [moduloTomada(), moduloInterruptor(), moduloInterruptor({ tipo: 'paralelo' })]) {
      for (const b of Object.values(m.userData.bornes)) expect(b.pos.z).toBeCloseTo(-0.02, 5);
      const caixa = new THREE.Box3().setFromObject(m);
      expect(Math.abs(caixa.max.z)).toBeLessThan(0.0012);
    }
  });

  it('posicao no trilho e bornes no mundo', () => {
    const tr = trilhoDin({ modulos: 12 });
    expect(posicaoNoTrilho(tr, 0, 1).x).toBeCloseTo(-5.5 * 0.018, 5);
    const d = disjuntorDin();
    d.position.set(1, 2, 3);
    const w = bornesNoMundo(d);
    expect(w.in.pos.x).toBeCloseTo(1, 5);
    expect(w.in.pos.y).toBeGreaterThan(2);
  });

  it('caixas: abertura para o discard e fixacao do suporte', () => {
    for (const tipo of ['4x2', '4x4', 'octogonal']) {
      const c = caixaEmbutir({ tipo });
      expect(c.userData.abertura.meiaU).toBeGreaterThan(0.02);
      expect(c.userData.fixacao).toHaveLength(2);
    }
    expect(suporte({ tipo: '4x2' }).userData.posicoes).toHaveLength(3);
    expect(suporte({ tipo: '4x4' }).userData.posicoes).toHaveLength(6);
  });

  it('fio em curva e ponta de fio', () => {
    const f = fioCurvo({ de: new THREE.Vector3(0, 0, 0), ate: new THREE.Vector3(0.1, 0.05, 0), cor: 'azul-claro', decapeMm: 10 });
    expect(f.children[0].geometry.attributes.position.count).toBeGreaterThan(50);
    f.userData.atualizar({ ate: new THREE.Vector3(0.2, 0, 0) });
    expect(f.userData.params.ate.x).toBe(0.2);
    const p = pontaDeFio({ decapeMm: 12 });
    const caixa = new THREE.Box3().setFromObject(p);
    expect(caixa.max.z).toBeCloseTo(0, 3);
  });
});
