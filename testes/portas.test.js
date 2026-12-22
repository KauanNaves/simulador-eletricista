// Portas que abrem e fecham (rodada 22): a folha muda a colisao (aberta deixa passar, fechada bloqueia), o estado
// fica salvo e a folha nao fecha em cima do jogador.
import { describe, it, expect } from 'vitest';
import banheiro from '../fases/banheiro.json';
import { portasDaFase, alternarPorta, portaAberta, obstaculosDasPortas, folhaNoMundo, folhaBateNoJogador, portasDoSave, dobradicaNoMundo } from '../src/jogo/portas.js';
import { obstaculosDaFase } from '../src/cena/planta.js';
import { colideComAlgum, moverComColisao } from '../src/cena/colisao.js';
import { RAIO_JOGADOR_CM } from '../src/cena/controles.js';
import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { modeloCasaPequena } from '../src/jogo/planta/modelos.js';

const R = RAIO_JOGADOR_CM;

describe('portas (rodada 22)', () => {
  const [porta] = portasDaFase(banheiro);
  const paredes = obstaculosDaFase(banheiro);
  const obst = (estados) => [...paredes, ...obstaculosDasPortas([porta], estados)];

  it('banheiro pronto: uma porta no vao da divisoria (x 100 a 170), dobradica a direita', () => {
    expect(porta).toMatchObject({ id: 'porta-1', x: 135, z: 257.5, vaoCm: 70, alturaCm: 210, espessuraCm: 15, dobradica: 'direita', abreGraus: 90 });
    const d = dobradicaNoMundo(porta);
    expect(d.x).toBeCloseTo(103, 0); // girada 180 (abre para o banheiro): a dobradica fica no batente de x = 100
  });

  it('alternar a porta muda a colisao: fechada bloqueia o vao, aberta deixa passar', () => {
    const meio = { x: porta.x, z: porta.z };
    expect(portaAberta({}, porta.id)).toBe(true); // sem nada salvo: aberta
    expect(colideComAlgum(meio.x, meio.z, R, obst({}))).toBe(false);
    const fechada = alternarPorta({}, porta.id);
    expect(fechada).toEqual({ 'porta-1': false });
    expect(colideComAlgum(meio.x, meio.z, R, obst(fechada))).toBe(true);
    // Andando do corredor (z 300) para o banheiro (z 200) pelo meio do vao.
    const andar = (estados) => {
      let p = { x: porta.x, z: 300 };
      for (let i = 0; i < 40; i++) p = moverComColisao(p, { x: 0, z: -3 }, R, obst(estados));
      return p;
    };
    expect(andar({}).z).toBeLessThan(230); // aberta: entra no banheiro
    expect(andar(fechada).z).toBeGreaterThan(265); // fechada: para na folha
    expect(alternarPorta(fechada, porta.id)).toEqual({ 'porta-1': true });
  });

  it('a folha aberta fica encostada no lado de dentro (90 graus, perto da dobradica) e fechada fica no vao', () => {
    const a = folhaNoMundo(porta, 90), f = folhaNoMundo(porta, 0);
    expect(f.x2 - f.x1).toBeGreaterThan(55);
    expect(f.z2 - f.z1).toBeLessThan(6);
    expect(a.z2 - a.z1).toBeGreaterThan(55);
    expect(a.x2 - a.x1).toBeLessThan(6);
    expect(a.z1).toBeLessThan(250); // abre para dentro do banheiro
  });

  it('nao fecha em cima do jogador; save so guarda booleanos de portas que existem', () => {
    expect(folhaBateNoJogador(porta, false, { x: porta.x, z: porta.z }, R)).toBe(true);
    expect(folhaBateNoJogador(porta, false, { x: porta.x, z: 320 }, R)).toBe(false);
    expect(portasDoSave({ 'porta-1': false, x: true, 'porta-2': 'sim' }, [porta])).toEqual({ 'porta-1': false });
    expect(portasDoSave(null, [porta])).toEqual({});
  });

  it('casa pequena: todas as portas do projeto viram portas que abrem (ids das aberturas)', () => {
    const fase = projetoParaFase(modeloCasaPequena({ mobiliar: false })).fase;
    const ps = portasDaFase(fase);
    expect(ps.length).toBe(fase.geometria.aberturas.filter((a) => a.tipo === 'porta').length);
    expect(ps.length).toBeGreaterThanOrEqual(4);
    const paredesCasa = obstaculosDaFase(fase);
    for (const p of ps) {
      const fechado = [...paredesCasa, ...obstaculosDasPortas([p], { [p.id]: false })];
      const aberto = [...paredesCasa, ...obstaculosDasPortas([p], {})];
      expect(colideComAlgum(p.x, p.z, R, fechado)).toBe(true);
      expect(colideComAlgum(p.x, p.z, R, aberto)).toBe(false);
    }
  });
});
