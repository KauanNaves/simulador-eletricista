// Pecas novas da planta (meia-parede, passagem, pilar, ilha) e o conduite embutido na laje (so desenho).
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { analisarProjeto } from '../src/jogo/planta/analise.js';
import {
  criarProjeto, adicionarParede, alterarParede, adicionarAbertura, definirComodo, adicionarBloco, alterarBloco, apagarBloco, blocoProximo,
} from '../src/jogo/planta/projeto.js';
import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { importarProjeto, exportarProjeto } from '../src/jogo/planta/armazenamento.js';
import { tipoParede, MEIA_PAREDE, BALCAO } from '../src/jogo/planta/catalogo.js';
import { blocosDaFase, obstaculosDaFase } from '../src/cena/planta.js';
import { moverComColisao } from '../src/cena/colisao.js';
import { superficieEm, validarMarcacao } from '../src/jogo/obra.js';
import { adicionarPassagem } from '../src/jogo/tracado.js';
import { prepararFaseLivre, criarEstadoLivre, colocarPonto, validarColocacao, validarQuadro, tracarEletrodutoLivre, colocarQuadro } from '../src/jogo/livre.js';
import { lugaresNaLaje, lateralDaPista, caminhoNaPista, correJunto, distanciaTrechos } from '../src/cena/lajeVisual.js';

const W = (id, x1, z1, x2, z2, extra = { espessuraCm: 15 }) => ({ id, x1, z1, x2, z2, ...extra });
/** 6 x 4 m: sala (x < 300) e cozinha (x > 300) com `meio` entre elas. */
function casa(meio, mudar = (p) => p) {
  let p = { ...criarProjeto({ id: 'pecas' }), mobiliar: false, paredes: [W('a', 0, 0, 600, 0), W('b', 600, 0, 600, 400), W('c', 0, 400, 600, 400), W('d', 0, 0, 0, 400), W('m', 300, 0, 300, 400, meio)] };
  p = adicionarAbertura(p, { tipo: 'porta', modelo: 'p80', paredeId: 'c', centro: 150, dobradica: 'esquerda', lado: -1 }).projeto;
  p = adicionarAbertura(p, { tipo: 'quadro', modelo: 'qd', paredeId: 'd', centro: 100, lado: 1 }).projeto;
  p = mudar(p);
  p = definirComodo(p, analisarProjeto(p), 60, 200, 'sala').projeto;
  return definirComodo(p, analisarProjeto(p), 560, 200, 'cozinha').projeto;
}
const MEIA = { espessuraCm: 15, balcao: true, semTampo: true, alturaCm: 110 };
const pend = (p) => analisarProjeto(p).pendencias.map((q) => q.id);

describe('meia-parede', () => {
  it('altura de 60 a 180 e troca de tipo limpa os campos', () => {
    let p = adicionarParede(criarProjeto({ id: 'x' }), { x: 0, z: 0 }, { x: 200, z: 0 }, { balcao: true, semTampo: true }).projeto;
    expect(tipoParede(p.paredes[0])).toBe('meia');
    expect(p.paredes[0].alturaCm).toBe(MEIA_PAREDE.alturaPadraoCm);
    expect(alterarParede(p, 'p1', { alturaCm: 20 }).paredes[0].alturaCm).toBe(60);
    p = alterarParede(p, 'p1', { alturaCm: 300 });
    expect(p.paredes[0].alturaCm).toBe(180);
    const b = alterarParede(p, 'p1', { balcao: true }).paredes[0];
    expect(tipoParede(b)).toBe('balcao');
    expect(b.alturaCm).toBe(BALCAO.alturaMaxCm);
    const i = alterarParede(p, 'p1', { espessuraCm: 12 }).paredes[0];
    expect(tipoParede(i)).toBe('interna');
    expect(i.semTampo).toBeUndefined();
  });
  it('separa os comodos sem pedir porta; no 3D tem arremate e nao tem tampo', () => {
    const p = casa(MEIA);
    expect(pend(p)).toEqual([]);
    const { fase } = projetoParaFase(p);
    expect(fase.geometria.tampos).toEqual([]);
    expect(fase.geometria.arremates).toHaveLength(1);
    expect(fase.geometria.arremates[0]).toMatchObject({ y1: 110, x1: 292.5, x2: 307.5 });
    expect(validarMarcacao(fase, 'tomada', { x: 307.5, y: 105, z: 200 })).toMatch(/topo da meia-parede/);
    const fl = prepararFaseLivre(fase, regras);
    expect(validarQuadro(criarEstadoLivre(fl), fl, regras, 12, { x: 307.5, y: 60, z: 200 })).toMatch(/não na meia-parede/);
  });
});

describe('passagem sem porta', () => {
  const p = casa({ espessuraCm: 12 }, (q) => adicionarAbertura(q, { tipo: 'vao', modelo: 'v120', paredeId: 'm', centro: 200 }).projeto);
  it('da acesso ao comodo, tem verga e o jogador atravessa', () => {
    expect(pend(p)).toEqual([]);
    const { fase } = projetoParaFase(p);
    const verga = blocosDaFase(fase).find((b) => b.tipo === 'verga' && b.x1 === 294);
    expect(verga).toMatchObject({ y1: 210, y2: 270, z1: 140, z2: 260 });
    const obs = obstaculosDaFase(fase);
    expect(moverComColisao({ x: 200, z: 200 }, { x: 250, z: 0 }, 20, obs).x).toBeCloseTo(450, 5);
    expect(moverComColisao({ x: 200, z: 60 }, { x: 250, z: 0 }, 20, obs).x).toBeLessThan(280);
  });
  it('numa parede externa deixa o comodo aberto para fora', () => {
    const q = adicionarAbertura(p, { tipo: 'vao', modelo: 'v90', paredeId: 'b', centro: 200 }).projeto;
    expect(pend(q).some((id) => id.startsWith('aberto-'))).toBe(true);
  });
});

describe('pilar e ilha', () => {
  const com = (blocos, meio = { virtual: true, espessuraCm: 0 }) => casa(meio, (p) => blocos.reduce((q, b) => adicionarBloco(q, b).projeto, p));
  const PILAR = { tipo: 'pilar', x: 150, z: 200, larguraCm: 30, profundidadeCm: 30 };
  const ILHA = { tipo: 'ilha', x: 450, z: 200, larguraCm: 120, profundidadeCm: 60 };

  it('comandos: ids, limites, alterar, apagar e achar pelo ponto', () => {
    let p = com([PILAR, ILHA]);
    expect(p.blocos.map((b) => b.id)).toEqual(['pilar1', 'ilha1']);
    expect(p.blocos[1].alturaCm).toBe(90);
    expect(blocoProximo(p, 455, 210).id).toBe('ilha1');
    expect(blocoProximo(p, 300, 20)).toBeNull();
    p = alterarBloco(p, 'ilha1', { alturaCm: 300, larguraCm: 9999 });
    expect(p.blocos[1]).toMatchObject({ alturaCm: 110, larguraCm: 300 });
    expect(apagarBloco(p, 'pilar1').blocos).toHaveLength(1);
  });

  it('nao mudam a area nem o perimetro do comodo (minimos da norma) e barram o jogador', () => {
    const sem = analisarProjeto(com([]));
    const a = analisarProjeto(com([PILAR, ILHA]));
    expect(a.pendencias).toEqual([]);
    for (const c of sem.comodos) {
      const r = a.comodos.find((k) => k.id === c.id).regiao;
      expect([r.areaM2, r.perimetroCm]).toEqual([c.regiao.areaM2, c.regiao.perimetroCm]);
    }
    const { fase } = projetoParaFase(com([PILAR, ILHA]));
    const obs = obstaculosDaFase(fase);
    expect(moverComColisao({ x: 100, z: 200 }, { x: 100, z: 0 }, 20, obs).x).toBeLessThan(120);
    expect(moverComColisao({ x: 340, z: 200 }, { x: 100, z: 0 }, 20, obs).x).toBeLessThan(375);
    expect(blocosDaFase(fase).find((b) => b.id === 'pilar1')).toMatchObject({ y2: 270, pilar: true });
  });

  it('pilar no canto da parede e cortado por ela (nada se sobrepoe)', () => {
    const a = analisarProjeto(com([{ ...PILAR, x: 0, z: 0 }]));
    const s = a.solidos.filter((q) => q.pilar);
    expect(s.length).toBeGreaterThan(0);
    expect(s.every((q) => q.x1 >= -15 && a.solidosParede.every((w) => q.x1 >= w.x2 || q.x2 <= w.x1 || q.z1 >= w.z2 || q.z2 <= w.z1))).toBe(true);
    expect(a.pendencias).toEqual([]);
  });

  it('pendencia: fora da casa ou na frente de porta', () => {
    expect(pend(com([{ ...PILAR, x: 900 }]))).toContain('bloco-fora-pilar1');
    expect(pend(com([{ ...PILAR, x: 150, z: 375 }]))).toContain('bloco-tampa-pilar1');
    expect(pend(com([{ ...PILAR, x: 40, z: 100 }]))).toContain('bloco-tampa-pilar1'); // frente do quadro
  });

  it('pilar nao se rasga (caixa, quadro, padrao); ilha aceita tomada e o conduite chega pelo piso', () => {
    const { fase } = projetoParaFase(com([PILAR, ILHA]));
    const fl = prepararFaseLivre(fase, regras);
    let e = criarEstadoLivre(fl);
    expect(superficieEm(fl, { x: 165, y: 110, z: 200 })).toMatchObject({ tipo: 'parede', pilar: true, normal: { x: 1, y: 0, z: 0 } });
    expect(validarColocacao(e, fl, 'tomada-10', { x: 165, y: 110, z: 200 })).toMatch(/Pilar/);
    expect(validarMarcacao(fase, 'tomada', { x: 165, y: 110, z: 200 })).toMatch(/Pilar/);
    expect(validarQuadro(e, fl, regras, 12, { x: 165, y: 150, z: 200 })).toMatch(/Pilar/);
    expect(validarColocacao(e, fl, 'tomada-20', { x: 390, y: 85, z: 200 })).toMatch(/topo da ilha/);
    e = colocarQuadro(e, fl, regras, 12, { x: 7.5, y: 150, z: 250 }).estado;
    const r = colocarPonto(e, fl, 'tomada-20', { x: 390, y: 50, z: 200 });
    expect(r.erro).toBeUndefined();
    expect(r.estado.instalacao.pontos[0].comodo).toBe('cozinha');
    const el = tracarEletrodutoLivre(r.estado, fl, 'QD', [], `cx-${r.pontoId}`, 25).instalacao.eletrodutos.at(-1);
    expect(el.caminho.some((q) => q.y < 0)).toBe(true);
    expect(el.caminho.some((q) => q.y >= 270)).toBe(false);
  });

  it('clicar no pilar durante o tracado passa pela laje, sem horizontal nele', () => {
    const { fase } = projetoParaFase(com([{ ...PILAR, x: 100, z: 7.5, larguraCm: 30, profundidadeCm: 15 }]));
    const t = { de: 'QD', diametroMm: 25, caminho: [{ x: 60, y: 110, z: 7.5, normal: { x: 0, y: 0, z: 1 } }] };
    const r = adicionarPassagem(t, fase, { x: 100, y: 110, z: 17.5 });
    expect(r.caminho.at(-1).y).toBe(270);
  });

  it('sobrevive a exportar e importar; projeto antigo abre sem blocos', () => {
    const p = com([PILAR, ILHA], MEIA);
    const v = importarProjeto(exportarProjeto(p)).projeto;
    expect(v.blocos).toEqual(p.blocos);
    expect(tipoParede(v.paredes.find((w) => w.id === 'm'))).toBe('meia');
    const { blocos, ...antigo } = p;
    expect(blocos).toHaveLength(2);
    expect(importarProjeto(JSON.stringify(antigo)).projeto.blocos).toEqual([]);
    expect(analisarProjeto(antigo).solidos.some((s) => s.pilar)).toBe(false);
  });
});

describe('conduite embutido na laje (desenho)', () => {
  const L = { x: 0, y: -1, z: 0 };
  const e = (id, ...pts) => ({ id, diametroMm: 25, caminho: pts.map(([x, z]) => ({ x, y: 270, z, normal: L })) });
  it('quem cruza entra um pouco mais; quem corre junto vai na pista ao lado', () => {
    const l = lugaresNaLaje([e('A', [0, 100], [400, 100]), e('B', [200, 0], [200, 300]), e('C', [50, 100], [350, 100]), e('D', [0, 300], [100, 380])], 270);
    expect(l.get('A')).toEqual({ fundo: 0, pista: 0 });
    expect(l.get('B')).toEqual({ fundo: 1, pista: 0 });
    expect(l.get('C').pista).toBe(1);
    expect(l.get('D')).toEqual({ fundo: 0, pista: 0 });
    const s = { a: { x: 0, z: 0 }, b: { x: 100, z: 0 } };
    expect(distanciaTrechos(s, { a: { x: 50, z: -10 }, b: { x: 50, z: 10 } })).toBe(0);
    expect(correJunto(s, { a: { x: 0, z: 0 }, b: { x: 100, z: 60 } }, 3)).toBe(false); // so saem do mesmo ponto
  });
  it('a pista desvia o meio do trecho e mantem as pontas, igual nos dois sentidos', () => {
    expect([0, 1, 2, 3, 4].map((k) => lateralDaPista(k, 4))).toEqual([0, 4, -4, 8, -8]);
    const ida = e('A', [0, 100], [400, 100]).caminho;
    const v = caminhoNaPista(ida, 270, 4);
    expect([v[0], v.at(-1)]).toEqual([ida[0], ida[1]]);
    expect(v.slice(1, 3).map((p) => p.z)).toEqual([104, 104]);
    expect(caminhoNaPista([...ida].reverse(), 270, 4).slice(1, 3).map((p) => p.z)).toEqual([104, 104]);
    expect(caminhoNaPista(ida, 270, 0)).toBe(ida);
  });
});
