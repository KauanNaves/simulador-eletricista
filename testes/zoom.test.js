// Rodada 20: matematica do zoom do close (pinca centrada, limites, foco, Ver tudo, inercia, seta na borda).
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import {
  metrosPorPx, pxDoTamanho, distParaPx, pontoNoPlano, zoomAncorado, limitesZoom, verTudo, distFoco, precisaFocar,
  interpolarFoco, passoInercia, setaNaBorda, bornePrevisto,
} from '../src/cena/zoomLogica.js';
import { fovVertical } from '../src/cena/camera.js';

const Z = regras.livre.zoom;
const CEL = { larg: 844, alt: 390 };
const FOV_CEL = fovVertical(CEL.larg / CEL.alt); // 50 graus (celular deitado)

describe('zoom do close: pinca centrada nos dedos', () => {
  it('o ponto do plano sob os dedos continua sob os dedos depois do zoom', () => {
    const base = { panX: 0.012, panY: -0.004, dist: 0.42, fovGraus: FOV_CEL, alturaPx: CEL.alt };
    for (const [sx, sy, novaDist] of [[180, -90, 0.2], [-300, 120, 0.08], [0, 0, 0.3], [250, 150, 0.6]]) {
      const antes = pontoNoPlano({ ...base, sx, sy });
      const pan = zoomAncorado({ ...base, novaDist, sx, sy });
      const depois = pontoNoPlano({ ...base, ...pan, dist: novaDist, sx, sy });
      expect(depois.x).toBeCloseTo(antes.x, 9);
      expect(depois.y).toBeCloseTo(antes.y, 9);
    }
  });
  it('no centro da tela o zoom nao mexe no pan; fora do centro o pan anda para o lado dos dedos', () => {
    const base = { panX: 0, panY: 0, dist: 0.4, novaDist: 0.2, fovGraus: 50, alturaPx: 390 };
    expect(zoomAncorado({ ...base, sx: 0, sy: 0 })).toEqual({ panX: 0, panY: 0 });
    const p = zoomAncorado({ ...base, sx: 100, sy: 100 });
    expect(p.panX).toBeGreaterThan(0); // dedos a direita: o centro vai para a direita
    expect(p.panY).toBeLessThan(0); // dedos embaixo (y da tela para baixo): o centro desce
  });
});

describe('zoom do close: limites', () => {
  it('no zoom maximo um furo de barra (8 mm) fica com >= 44 px em 844x390', () => {
    const l = limitesZoom({ d0: 0.45, superficieM: 0, furoM: Z.furoBarraMm / 1000, pxNoMaximo: Z.pxNoMaximo, fovGraus: FOV_CEL, alturaPx: CEL.alt, margemM: Z.margemSuperficieCm / 100, maxFrac: Z.maxFrac });
    expect(pxDoTamanho(Z.furoBarraMm / 1000, l.min, FOV_CEL, CEL.alt)).toBeGreaterThanOrEqual(Z.furoMinPx);
    expect(Z.pxNoMaximo).toBeGreaterThanOrEqual(Z.furoMinPx);
  });
  it('o zoom para antes da peca sob o centro (nao atravessa o disjuntor nem o fundo) e o mais longe e limitado', () => {
    const args = { d0: 0.45, furoM: 0.008, pxNoMaximo: 60, fovGraus: 50, alturaPx: 390, margemM: 0.02, maxFrac: 1.5 };
    const semPeca = limitesZoom(args);
    const comDisjuntor = limitesZoom({ ...args, superficieM: 0.07 });
    expect(comDisjuntor.min).toBeCloseTo(semPeca.min + 0.07, 9);
    expect(comDisjuntor.min - 0.07).toBeGreaterThanOrEqual(0.02);
    expect(semPeca.max).toBeCloseTo(0.45 * 1.5, 9);
    expect(limitesZoom({ ...args, livreM: 0.5 }).max).toBe(0.5); // parede atras: nao atravessa
    expect(limitesZoom({ ...args, superficieM: 1 }).min).toBe(0.45); // nunca pede mais longe que o enquadramento
  });
  it('metros por px e distancia para um tamanho sao inversas', () => {
    const d = distParaPx(0.008, 44, 50, 390);
    expect(pxDoTamanho(0.008, d, 50, 390)).toBeCloseTo(44, 9);
    expect(metrosPorPx(d, 50, 390) * 44).toBeCloseTo(0.008, 9);
  });
});

describe('zoom do close: foco no item e Ver tudo', () => {
  it('Ver tudo volta ao enquadramento (distancia do enquadramento, sem pan nem orbita)', () => {
    expect(verTudo(0.42)).toEqual({ dist: 0.42, panX: 0, panY: 0, yaw: 0, pitch: 0 });
  });
  it('foco: enquadra o raio do item; ja enquadrado e no miolo da tela nao mexe', () => {
    const d = distFoco(0.025, 50, 844 / 390, Z.fracFoco);
    expect(pxDoTamanho(0.05, d, 50, 390)).toBeCloseTo(390 * Z.fracFoco, 6); // o diametro ocupa a fracao da altura
    expect(precisaFocar({ dist: 0.45, distAlvo: d, sx: 0, sy: 0, larg: 844, alt: 390 })).toBe(true);
    expect(precisaFocar({ dist: d, distAlvo: d, sx: 40, sy: -30, larg: 844, alt: 390 })).toBe(false);
    expect(precisaFocar({ dist: d, distAlvo: d, sx: 380, sy: 0, larg: 844, alt: 390 })).toBe(true); // na borda
  });
  it('animacao do foco: comeca e termina nos extremos, suave no meio', () => {
    const de = { dist: 0.4, panX: 0, panY: 0 }, para = { dist: 0.1, panX: 0.05, panY: -0.02 };
    expect(interpolarFoco(de, para, 0)).toEqual(de);
    expect(interpolarFoco(de, para, 1)).toEqual(para);
    const meio = interpolarFoco(de, para, 0.5);
    expect(meio.dist).toBeCloseTo(0.25, 9);
    expect(interpolarFoco(de, para, 0.1).dist).toBeGreaterThan(0.39); // comeca devagar
    expect(Z.focoMs).toBeGreaterThanOrEqual(200);
    expect(Z.focoMs).toBeLessThanOrEqual(300);
  });
});

describe('zoom do close: inercia do pan e seta na borda', () => {
  it('inercia cai ate parar (sem tremer) e anda menos que v / atrito', () => {
    let v = { vx: 0.2, vy: -0.1 }, total = 0, n = 0;
    while ((v.vx || v.vy) && n < 1000) {
      const r = passoInercia(v.vx, v.vy, 1 / 60, Z.atritoPan);
      total += r.dx;
      v = r;
      n++;
    }
    expect(n).toBeLessThan(120); // para em menos de 2 s
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(0.2 / Z.atritoPan + 1e-9);
  });
  it('seta: so com o borne fora da tela, presa na borda e apontando para ele', () => {
    expect(setaNaBorda({ x: 400, y: 200, larg: 844, alt: 390 })).toBeNull();
    const s = setaNaBorda({ x: 1500, y: 195, larg: 844, alt: 390, margem: 30 });
    expect(s.x).toBeCloseTo(814, 6);
    expect(Math.abs(s.anguloGraus)).toBeLessThan(1);
    const c = setaNaBorda({ x: 422, y: -500, larg: 844, alt: 390, margem: 30 });
    expect(c.y).toBeCloseTo(30, 6);
    expect(c.anguloGraus).toBeCloseTo(-90, 6);
  });
  it('borne provavel: da cor do fio, livre, o mais perto', () => {
    const cands = [
      { tipo: 'borne', id: 'a', x: 10, y: 0, rotulo: 'entrada' },
      { tipo: 'borne', id: 'n1', x: 300, y: 0, rotulo: 'N1' },
      { tipo: 'borne', id: 'n2', x: 200, y: 0, rotulo: 'N2', cheio: true },
      { tipo: 'borne', id: 't1', x: 900, y: 0, rotulo: '⏚1' },
    ];
    expect(bornePrevisto(cands, { x: 0, y: 0, cor: 'azul-claro' }).id).toBe('n1');
    expect(bornePrevisto(cands, { x: 0, y: 0, cor: 'verde-amarelo' }).id).toBe('t1');
    expect(bornePrevisto(cands, { x: 0, y: 0, cor: 'preto' }).id).toBe('a');
  });
});
