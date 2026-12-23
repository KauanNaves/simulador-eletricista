// Conduite direto pela parede (sem dar a volta na laje) quando nada atrapalha.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { analisarProjeto } from '../src/jogo/planta/analise.js';
import { criarProjeto, definirComodo } from '../src/jogo/planta/projeto.js';
import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { rotaObra, noDoQuadro, curvasDe, iniciarTracado, adicionarPassagem, TRACADO } from '../src/jogo/tracado.js';
import { prepararFaseLivre, criarEstadoLivre, colocarPonto, colocarQuadro, tracarEletrodutoLivre, faseDoLivre } from '../src/jogo/livre.js';
import { conferirPlanta } from '../src/jogo/conferirPlanta.js';

const W = (id, x1, z1, x2, z2, extra = { espessuraCm: 15 }) => ({ id, x1, z1, x2, z2, ...extra });
/** 8 x 4 m: sala (x < 400) e quarto (x > 400); porta (centro 200) e janela (centro 600) na parede de baixo, quadro na esquerda. */
function fase(extra = {}) {
  let p = {
    ...criarProjeto({ id: 'rota' }), mobiliar: false,
    paredes: [W('a', 0, 0, 800, 0), W('b', 800, 0, 800, 400), W('c', 0, 400, 800, 400), W('d', 0, 0, 0, 400), W('m', 400, 0, 400, 400, { espessuraCm: 12 })],
    aberturas: [
      { id: 'p1', tipo: 'porta', modelo: 'p80', paredeId: 'c', centro: 200, lado: -1 }, { id: 'p2', tipo: 'porta', modelo: 'p80', paredeId: 'm', centro: 330, lado: 1 },
      { id: 'j1', tipo: 'janela', modelo: 'correr120', paredeId: 'c', centro: 600 }, { id: 'q', tipo: 'quadro', modelo: 'qd', paredeId: 'd', centro: 200, lado: 1 },
    ],
    ...extra,
  };
  p = definirComodo(p, analisarProjeto(p), 100, 100, 'sala').projeto;
  p = definirComodo(p, analisarProjeto(p), 700, 100, 'quarto').projeto;
  return projetoParaFase(p).fase;
}
const f = fase();
const N = { x: 0, y: 0, z: 1 }, S = { x: 0, y: 0, z: -1 }, L = { x: 1, y: 0, z: 0 }, O = { x: -1, y: 0, z: 0 };
const cima = (x, y) => ({ x, y, z: 7.5, normal: N }); // parede de cima
const baixo = (x, y) => ({ x, y, z: 392.5, normal: S }); // parede de baixo (porta e janela)
const xyz = (r) => r.map((p) => [p.x, p.y, p.z]);
const naLaje = (r) => r.some((p) => p.y >= 270);

describe('mesma parede', () => {
  it('no prumo desce reto; no nivel vai reto, mesmo longe; alturas diferentes: L com uma curva', () => {
    expect(xyz(rotaObra(cima(100, 110), cima(100, 30), f))).toEqual([[100, 30, 7.5]]);
    expect(xyz(rotaObra(cima(40, 30), cima(380, 30), f))).toEqual([[380, 30, 7.5]]);
    const r = rotaObra(cima(60, 110), cima(300, 30), f);
    expect(xyz(r)).toEqual([[60, 30, 7.5], [300, 30, 7.5]]);
    expect(curvasDe([cima(60, 110), ...r]).curvas).toBe(1);
  });
  it('porta no meio: pela laje; embaixo da janela passa, na altura dela nao', () => {
    expect(naLaje(rotaObra(baixo(100, 30), baixo(300, 30), f))).toBe(true);
    expect(xyz(rotaObra(baixo(480, 30), baixo(720, 30), f))).toEqual([[720, 30, 392.5]]);
    expect(naLaje(rotaObra(baixo(480, 150), baixo(720, 150), f))).toBe(true);
  });
  it('L escolhe o lado livre', () => {
    // horizontal na altura 150 bateria na janela: desce antes e anda por baixo dela
    expect(xyz(rotaObra(baixo(480, 150), baixo(700, 30), f))).toEqual([[480, 30, 392.5], [700, 30, 392.5]]);
    expect(xyz(rotaObra(baixo(700, 30), baixo(480, 150), f))).toEqual([[480, 30, 392.5], [480, 150, 392.5]]);
  });
  it('outra parede encostada ou pilar no meio: pela laje', () => {
    expect(naLaje(rotaObra(cima(350, 30), cima(450, 30), f))).toBe(true);
    const g = fase({ blocos: [{ id: 'pilar1', tipo: 'pilar', x: 200, z: 10, larguraCm: 20, profundidadeCm: 30 }] });
    expect(naLaje(rotaObra(cima(100, 30), cima(300, 30), g))).toBe(true);
    expect(naLaje(rotaObra(cima(100, 30), cima(170, 30), g))).toBe(false);
  });
  it('paredes diferentes continuam pela laje; o quadro no meio tambem', () => {
    expect(naLaje(rotaObra(cima(100, 30), { x: 7.5, y: 30, z: 60, normal: L }, f))).toBe(true);
    expect(naLaje(rotaObra({ x: 7.5, y: 150, z: 120, normal: L }, { x: 7.5, y: 150, z: 280, normal: L }, f))).toBe(true);
  });
});

describe('de costas na mesma parede', () => {
  const sala = (z, y) => ({ x: 394, y, z, normal: O }), quarto = (z, y) => ({ x: 406, y, z, normal: L });
  it('no mesmo lugar atravessa; deslocada, anda por uma face e atravessa', () => {
    expect(xyz(rotaObra(sala(100, 30), quarto(100, 30), f))).toEqual([[406, 30, 100]]);
    const r = rotaObra(sala(60, 30), quarto(200, 30), f);
    expect(naLaje(r)).toBe(false);
    expect(xyz(r).at(-1)).toEqual([406, 30, 200]);
    expect(r).toHaveLength(2);
  });
});

describe('quadro: sai por cima ou por baixo, sempre na vertical', () => {
  const q = noDoQuadro(f); // topo em 170, base em 130, z = 200
  const parede = (z, y) => ({ x: 7.5, y, z, normal: L });
  it('caixa embaixo, em cima e ao lado', () => {
    expect(xyz(rotaObra(q, parede(200, 30), f))).toEqual([[7.5, 30, 200]]);
    expect(xyz(rotaObra(q, parede(200, 220), f))).toEqual([[7.5, 220, 200]]);
    expect(xyz(rotaObra(q, parede(300, 30), f))).toEqual([[7.5, 30, 200], [7.5, 30, 300]]);
    const lado = rotaObra(q, parede(300, 150), f);
    expect(naLaje(lado)).toBe(false);
    expect(lado[0].z).toBe(200); // primeiro trecho na vertical
    const volta = rotaObra(parede(300, 30), q, f);
    expect(xyz(volta)).toEqual([[7.5, 30, 300], [7.5, 30, 200], [7.5, 170, 200]].slice(1));
  });

  it('Livre: o eletroduto gravado comeca na borda de baixo do quadro e continua valendo quando a planta e conferida', () => {
    const fl = prepararFaseLivre(fase(), regras);
    let e = colocarQuadro(criarEstadoLivre(fl), fl, regras, 12, { x: 7.5, y: 150, z: 250 }).estado;
    const r = colocarPonto(e, fl, 'tomada-10', { x: 7.5, y: 30, z: 250 });
    e = r.estado;
    for (const [de, ate] of [['QD', `cx-${r.pontoId}`], [`cx-${r.pontoId}`, 'QD']]) {
      const n = tracarEletrodutoLivre(e, fl, de, [], ate, 25);
      const c = n.instalacao.eletrodutos.at(-1).caminho;
      const fq = faseDoLivre(fl, n);
      const g = fq.geometria.quadro;
      const naBorda = de === 'QD' ? c[0] : c.at(-1);
      expect(c).toHaveLength(2);
      expect(naBorda.y).toBeCloseTo(g.yCentroCm - g.alturaCm / 2, 5);
      expect(conferirPlanta(n, fq).eletrodutosRemovidos).toEqual([]);
    }
  });
});

describe('clique durante o tracado', () => {
  const de = { de: 'cx', diametroMm: 20, caminho: [cima(100, 110)] };
  it('na mesma parede vale ali mesmo, alinhado; em outra parede vai para a laje', () => {
    let t = adicionarPassagem(de, f, cima(102, 60));
    expect(xyz(t.caminho).at(-1)).toEqual([100, 60, 7.5]);
    t = adicionarPassagem(t, f, cima(300, 57));
    expect(xyz(t.caminho).at(-1)).toEqual([300, 60, 7.5]);
    expect(adicionarPassagem(de, f, { x: 7.5, y: 60, z: 100, normal: L }).caminho.at(-1).y).toBe(270);
    expect(TRACADO.horizontalMaxParedeCm).toBe(600);
    expect(iniciarTracado(criarEstadoLivre(f), f, 'nada', 20)).toBeNull();
  });
});
