import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import * as moveis from '../src/cena/moveis.js';

const medir = (obj) => {
  const c = new THREE.Box3().setFromObject(obj);
  const s = c.getSize(new THREE.Vector3()).multiplyScalar(100);
  return { min: c.min.clone().multiplyScalar(100), max: c.max.clone().multiplyScalar(100), w: s.x, h: s.y, d: s.z };
};

describe('biblioteca de moveis', () => {
  it('todo item do catalogo monta sem erro, com malhas e pouca geometria', () => {
    for (const item of moveis.CATALOGO) {
      const o = item.criar();
      expect(o.children.length, item.nome).toBeGreaterThan(0);
      expect(o.children.length, item.nome).toBeLessThanOrEqual(8);
      let tri = 0;
      o.traverse((m) => m.isMesh && (tri += m.geometry.attributes.position.count / 3));
      expect(tri, item.nome).toBeLessThan(6000);
    }
  });

  it('dimensoes reais (cm) e origem no chao', () => {
    const casos = [
      [moveis.vasoSanitario(), { w: 37, h: 78, d: 65 }],
      [moveis.geladeira(), { w: 70, h: 180, d: 70 }],
      [moveis.tanque({ alturaCm: 85 }), { w: 60, d: 55 }],
      [moveis.camaCasal(), { w: 146, d: 195 }],
      [moveis.guardaRoupa(), { w: 160, h: 220 }],
      [moveis.lavatorio({ larguraCm: 60, profundidadeCm: 50, alturaCm: 85 }), { w: 60, d: 50 }],
    ];
    for (const [o, esperado] of casos) {
      const m = medir(o);
      expect(m.min.y).toBeGreaterThan(-0.5);
      if (o.name !== 'lavatorio') expect(m.min.y).toBeLessThan(0.5); // lavatorio e suspenso
      for (const k of Object.keys(esperado)) expect(Math.abs(m[k] - esperado[k]), `${o.name}.${k}=${m[k]}`).toBeLessThan(4);
    }
  });

  it('porta de 80 x 210 aberta 90 graus: folha perpendicular a parede e colisao so da folha', () => {
    const p = moveis.porta({ larguraCm: 80, alturaCm: 210 });
    const [ob] = p.userData.obstaculos;
    expect(ob.z2 - ob.z1).toBeGreaterThan(78);
    expect(ob.x2 - ob.x1).toBeLessThan(6);
    const d = moveis.porta({ vaoCm: 70, dobradica: 'direita' }).userData.obstaculos[0];
    expect(d.x1).toBeGreaterThan(25);
  });

  it('objetos iguais compartilham geometria (cache por parametros)', () => {
    const a = moveis.balde();
    const b = moveis.balde();
    expect(a.children[0].geometry).toBe(b.children[0].geometry);
    expect(moveis.balde({ diametroCm: 20 }).children[0].geometry).not.toBe(a.children[0].geometry);
  });

  it('colocar e obstaculosNoMundo giram a pegada', () => {
    const v = moveis.colocar(moveis.vasoSanitario(), { x: 150, z: 0 });
    const [r] = moveis.obstaculosNoMundo(v, 'vaso');
    expect(Math.round(r.x1)).toBe(131);
    expect(Math.round(r.z2)).toBe(65);
    const l = moveis.colocar(moveis.lavatorio({ larguraCm: 60, profundidadeCm: 50 }), { x: 200, z: 145, girarGraus: -90 });
    const [rl] = moveis.obstaculosNoMundo(l);
    expect(Math.round(rl.x1)).toBe(150);
    expect(Math.round(rl.x2)).toBe(200);
  });
});
