// Rodada 9: divisao sem parede, balcao/meia-parede e eletroduto pelo contrapiso.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { analisarProjeto } from '../src/jogo/planta/analise.js';
import { criarProjeto, adicionarParede, alterarParede, adicionarAbertura, definirComodo } from '../src/jogo/planta/projeto.js';
import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { validarProjeto, importarProjeto } from '../src/jogo/planta/armazenamento.js';
import { tipoParede, BALCAO } from '../src/jogo/planta/catalogo.js';
import { blocosDaFase, obstaculosDaFase } from '../src/cena/planta.js';
import { resumoComodos } from '../src/jogo/normaComodos.js';

const W = (id, x1, z1, x2, z2, extra = { espessuraCm: 15 }) => ({ id, x1, z1, x2, z2, ...extra });
const retangulo = (x1, z1, x2, z2) => [W('a', x1, z1, x2, z1), W('b', x2, z1, x2, z2), W('c', x1, z2, x2, z2), W('d', x1, z1, x1, z2)];

/** Cozinha (x > 300) e sala (x < 300) separadas por `meio`, porta na sala e quadro na parede da sala. */
export function casaSalaCozinha(meio = { balcao: true, espessuraCm: 15, alturaCm: 110 }) {
  let p = { ...criarProjeto({ id: 'balcao' }), mobiliar: false, paredes: [...retangulo(0, 0, 600, 400), W('m', 300, 0, 300, 400, meio)] };
  p = adicionarAbertura(p, { tipo: 'porta', modelo: 'p80', paredeId: 'c', centro: 150, dobradica: 'esquerda', lado: -1 }).projeto;
  p = adicionarAbertura(p, { tipo: 'quadro', modelo: 'qd', paredeId: 'd', centro: 100, lado: 1 }).projeto;
  let a = analisarProjeto(p);
  p = definirComodo(p, a, 150, 200, 'sala').projeto;
  a = analisarProjeto(p);
  p = definirComodo(p, a, 450, 200, 'cozinha').projeto;
  return p;
}

describe('planta: balcao e divisao', () => {
  it('balcao separa cozinha e sala sem pendencia de acesso (aberto por cima)', () => {
    const a = analisarProjeto(casaSalaCozinha());
    expect(a.comodos.map((c) => c.id).sort()).toEqual(['cozinha', 'sala']);
    expect(a.pendencias.map((p) => p.id)).toEqual([]);
    const s = a.solidos.find((q) => q.paredeId === 'm');
    expect(s).toMatchObject({ balcao: true, alturaCm: 110, x1: 292.5, x2: 307.5 });
  });

  it('balcao sem a ligacao aberta: so com porta (parede inteira no lugar dele pede porta)', () => {
    const a = analisarProjeto(casaSalaCozinha({ espessuraCm: 12 }));
    expect(a.pendencias.map((p) => p.id)).toContain(`sem-acesso-${a.comodos.find((c) => c.id === 'cozinha').regiaoId}`);
  });

  it('balcao nao leva porta nem janela', () => {
    let p = casaSalaCozinha();
    p = adicionarAbertura(p, { tipo: 'janela', modelo: 'basculante', paredeId: 'm', centro: 200 }).projeto;
    const a = analisarProjeto(p);
    expect(a.aberturas.find((x) => x.tipo === 'janela')).toMatchObject({ valida: false, erro: 'balcão não leva porta, janela nem quadro' });
  });

  it('fase: balcao baixo (110 cm) com tampo de granito e beiral; barra o jogador', () => {
    const { fase } = projetoParaFase(casaSalaCozinha());
    const par = fase.geometria.paredes.find((q) => q.paredeId === 'm');
    expect(par).toMatchObject({ balcao: true, alturaCm: 110 });
    const t = fase.geometria.tampos[0];
    expect(t).toMatchObject({ y1: 110, y2: 110 + BALCAO.tampo.espessuraCm, x1: 292.5 - BALCAO.tampo.beiralCm, x2: 307.5 + BALCAO.tampo.beiralCm });
    expect(t.z1).toBe(par.z1); // ponta encostada na parede externa: sem beiral
    const bl = blocosDaFase(fase).find((b) => b.id === par.id);
    expect(bl.y2).toBe(110);
    expect(obstaculosDaFase(fase).some((o) => o.id === par.id)).toBe(true);
  });

  it('altura do balcao: padrao 110, limitada de 90 a 120 cm', () => {
    let p = adicionarParede(criarProjeto({ id: 'x' }), { x: 0, z: 0 }, { x: 200, z: 0 }, { balcao: true }).projeto;
    expect(p.paredes[0]).toMatchObject({ balcao: true, alturaCm: BALCAO.alturaPadraoCm, espessuraCm: 15 });
    expect(alterarParede(p, 'p1', { alturaCm: 200 }).paredes[0].alturaCm).toBe(BALCAO.alturaMaxCm);
    expect(alterarParede(p, 'p1', { alturaCm: 40 }).paredes[0].alturaCm).toBe(BALCAO.alturaMinCm);
    const ext = alterarParede(p, 'p1', { espessuraCm: 15 }).paredes[0];
    expect(tipoParede(ext)).toBe('externa');
    expect(ext.alturaCm).toBeUndefined();
    expect(tipoParede(alterarParede(p, 'p1', { virtual: true }).paredes[0])).toBe('divisao');
  });

  it('divisao: cada lado e um comodo nos minimos da norma (sem parede no 3D, junta no contrapiso)', () => {
    const p = casaSalaCozinha({ virtual: true, espessuraCm: 0 });
    const a = analisarProjeto(p);
    expect(a.pendencias.map((x) => x.id)).toEqual([]);
    const { fase } = projetoParaFase(p, a);
    expect(fase.comodos.map((c) => c.id).sort()).toEqual(['cozinha', 'sala']);
    expect(fase.geometria.paredes.some((q) => q.paredeId === 'm')).toBe(false);
    expect(fase.geometria.divisoes).toEqual([{ eixo: 'z', x1: 300, z1: 0, x2: 300, z2: 400 }]);
    const r = resumoComodos({ pontos: [{ id: 't1', tipo: 'tomada', comodo: 'cozinha' }], circuitos: [] }, fase, regras);
    const coz = r.find((c) => c.id === 'cozinha');
    const sala = r.find((c) => c.id === 'sala');
    expect(coz.tug.tem).toBe(1);
    expect(sala.tug.tem).toBe(0);
    expect(coz.tug.min).toBeGreaterThan(0);
    expect(sala.tug.min).toBeGreaterThan(0);
  });
});

describe('save: migracao v1 -> v2', () => {
  it('projeto v1 com linha virtual abre e vira Divisao; balcao sobrevive ao salvar', () => {
    const v1 = { versao: 1, id: 'antigo', nome: 'Casa antiga', peDireitoCm: 270, paredes: [...retangulo(0, 0, 600, 400), W('v', 300, 0, 300, 400, { espessuraCm: 0, virtual: true }), W('z', 0, 200, 300, 200, { espessuraCm: 0 })], aberturas: [], comodos: [] };
    const p = validarProjeto(v1);
    expect(p.versao).toBe(2);
    expect(tipoParede(p.paredes.find((w) => w.id === 'v'))).toBe('divisao');
    expect(tipoParede(p.paredes.find((w) => w.id === 'z'))).toBe('divisao'); // espessura 0 sem a marca
    const comBalcao = importarProjeto(JSON.stringify(casaSalaCozinha())).projeto;
    expect(comBalcao.paredes.find((w) => w.id === 'm')).toMatchObject({ balcao: true, alturaCm: 110, espessuraCm: 15 });
  });
});
