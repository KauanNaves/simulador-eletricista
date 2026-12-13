import { describe, it, expect } from 'vitest';
import banheiroJson from '../fases/banheiro.json';
import { segmentar, nosDosSegmentos, solidosDaPlanta, regioesDaPlanta, uniaoMenos, areaRet, intersecta, perimetro, cantosConvexos } from '../src/jogo/planta/geometria.js';
import { analisarProjeto } from '../src/jogo/planta/analise.js';
import {
  criarProjeto, adicionarParede, apagarParede, moverVertice, adicionarAbertura, posicaoNaParede, definirComodo, definirBox,
  encaixar, criarHistorico, registrar, desfazer, refazer, alterarParede,
} from '../src/jogo/planta/projeto.js';
import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { modeloCasa2Quartos, modeloBanheiroTreino } from '../src/jogo/planta/modelos.js';
import { listarProjetos, salvarProjeto, apagarProjeto, duplicarProjeto, importarProjeto, exportarProjeto } from '../src/jogo/planta/armazenamento.js';

const W = (id, x1, z1, x2, z2, espessuraCm = 15, extra = {}) => ({ id, x1, z1, x2, z2, espessuraCm, ...extra });
const retangulo = (x1, z1, x2, z2, e = 15) => [W('a', x1, z1, x2, z1, e), W('b', x2, z1, x2, z2, e), W('c', x1, z2, x2, z2, e), W('d', x1, z1, x1, z2, e)];
const projetoCom = (paredes, resto = {}) => ({ ...criarProjeto({ id: 't' }), paredes, ...resto });
const somaArea = (rets) => rets.reduce((s, r) => s + areaRet(r), 0);
const geo = (paredes) => {
  const segs = segmentar(paredes);
  const nos = nosDosSegmentos(segs);
  return { segs, nos, solidos: solidosDaPlanta(segs, nos) };
};
const semSobreposicao = (rets) => {
  for (let i = 0; i < rets.length; i++) for (let j = i + 1; j < rets.length; j++) if (intersecta(rets[i], rets[j])) return [rets[i], rets[j]];
  return null;
};

describe('paredes: segmentos e emendas', () => {
  it('T: a barra e cortada no encontro e a haste para na face dela', () => {
    const { segs, solidos } = geo([W('barra', 0, 0, 400, 0, 15), W('haste', 200, 0, 200, 300, 12)]);
    expect(segs.filter((s) => s.paredeId === 'barra').map((s) => [s.a, s.b])).toEqual([[0, 200], [200, 400]]);
    const haste = solidos.find((s) => s.paredeId === 'haste');
    expect([haste.z1, haste.x1, haste.x2]).toEqual([7.5, 194, 206]);
    const canto = solidos.find((s) => s.tipo === 'canto');
    expect(canto).toMatchObject({ x1: 194, x2: 206, z1: -7.5, z2: 7.5 });
    expect(solidos.filter((s) => s.paredeId === 'barra').map((s) => [s.x1, s.x2])).toEqual([[0, 194], [206, 400]]);
    expect(semSobreposicao(solidos)).toBeNull();
  });

  it('L: fecha o canto sem sobrepor faces (a uniao cobre o canto externo)', () => {
    const { solidos } = geo([W('h', 0, 0, 300, 0), W('v', 0, 0, 0, 200)]);
    expect(semSobreposicao(solidos)).toBeNull();
    const total = somaArea(solidos);
    // (300 + 7,5) x 15 + (200 - 7,5) x 15
    expect(total).toBeCloseTo(307.5 * 15 + 192.5 * 15, 5);
    expect(uniaoMenos([{ x1: -7.5, z1: -7.5, x2: 7.5, z2: 7.5 }], solidos)).toEqual([]);
  });

  it('cruz: as duas paredes sao cortadas e o miolo e um quadrado so', () => {
    const { segs, solidos } = geo([W('h', 0, 100, 300, 100), W('v', 150, 0, 150, 200)]);
    expect(segs).toHaveLength(4);
    expect(solidos.filter((s) => s.tipo === 'canto')).toHaveLength(1);
    expect(semSobreposicao(solidos)).toBeNull();
  });

  it('trecho colinear repetido fica uma vez so (vale a mais grossa)', () => {
    const segs = segmentar([W('a', 0, 0, 300, 0, 12), W('b', 100, 0, 200, 0, 15)]);
    expect(segs.map((s) => [s.a, s.b, s.espessura])).toEqual(expect.arrayContaining([[0, 100, 12], [100, 200, 15], [200, 300, 12]]));
    expect(segs).toHaveLength(3);
  });

  it('retangulo: quatro cantos, nenhuma sobreposicao, nenhum buraco', () => {
    const { solidos } = geo(retangulo(0, 0, 400, 300));
    expect(solidos.filter((s) => s.tipo === 'canto')).toHaveLength(4);
    expect(semSobreposicao(solidos)).toBeNull();
    const externo = { x1: -7.5, z1: -7.5, x2: 407.5, z2: 307.5 };
    const interno = { x1: 7.5, z1: 7.5, x2: 392.5, z2: 292.5 };
    expect(somaArea(solidos)).toBeCloseTo(areaRet(externo) - areaRet(interno), 5);
  });
});

describe('comodos: regioes fechadas', () => {
  it('retangulo 400 x 300 (eixos) com parede de 15: interior 385 x 285', () => {
    const a = analisarProjeto(projetoCom(retangulo(0, 0, 400, 300)));
    expect(a.regioes).toHaveLength(1);
    expect(a.regioes[0].interior).toEqual([{ x1: 7.5, z1: 7.5, x2: 392.5, z2: 292.5 }]);
    expect(a.regioes[0].areaM2).toBeCloseTo(3.85 * 2.85, 2);
    expect(a.regioes[0].perimetroCm).toBeCloseTo(2 * (385 + 285), 1);
  });

  it('parede interna em T divide em dois comodos; ponta solta dentro nao divide', () => {
    const p = projetoCom([...retangulo(0, 0, 600, 300), W('i', 300, 0, 300, 300, 12)]);
    const a = analisarProjeto(p);
    expect(a.regioes).toHaveLength(2);
    expect(a.regioes.map((r) => r.areaM2).sort()).toEqual([(286.5 * 285) / 1e4, (286.5 * 285) / 1e4].map((v) => Math.round(v * 100) / 100));
    const solta = analisarProjeto(projetoCom([...retangulo(0, 0, 600, 300), W('i', 300, 0, 300, 150, 12)]));
    expect(solta.regioes).toHaveLength(1);
    expect(solta.regioes[0].areaM2).toBeCloseTo((585 * 285 - 12 * 142.5) / 1e4, 2);
  });

  it('comodo em L: uma regiao so, interior em retangulos e area exata', () => {
    // L: 0..400 x 0..200 mais 0..200 x 200..400 (eixos), paredes de 15
    const pts = [[0, 0], [400, 0], [400, 200], [200, 200], [200, 400], [0, 400]];
    const paredes = pts.map(([x, z], i) => {
      const [x2, z2] = pts[(i + 1) % pts.length];
      return W(`p${i}`, x, z, x2, z2);
    });
    const a = analisarProjeto(projetoCom(paredes));
    expect(a.regioes).toHaveLength(1);
    const r = a.regioes[0];
    expect(r.interior.length).toBeGreaterThanOrEqual(2);
    // interior: (385 x 185) + (185 x 200) — o braco vai de z 192,5 a 392,5 em x 7,5..192,5
    expect(r.areaM2).toBeCloseTo((385 * 185 + 185 * 200) / 1e4, 2);
    expect(semSobreposicao(r.interior)).toBeNull();
    expect(cantosConvexos(r.interior)).toHaveLength(5);
    expect(r.perimetroCm).toBeCloseTo(2 * (385 + 385), 1);
  });

  it('casa em L com T: tres comodos e emendas sem buraco', () => {
    const pts = [[0, 0], [600, 0], [600, 300], [300, 300], [300, 600], [0, 600]];
    const paredes = pts.map(([x, z], i) => W(`p${i}`, x, z, ...pts[(i + 1) % pts.length]));
    paredes.push(W('i1', 300, 0, 300, 300, 12), W('i2', 0, 300, 300, 300, 12));
    const a = analisarProjeto(projetoCom(paredes));
    expect(a.regioes).toHaveLength(3);
    expect(semSobreposicao(a.solidos)).toBeNull();
    // cada no em T/L/cruz tem um quadrado
    expect(a.solidos.filter((s) => s.tipo === 'canto').length).toBe(8); // 5 L, 1 cruz e 2 T
  });

  it('contorno aberto: nenhum comodo e a ponta solta aparece como pendencia', () => {
    const p = projetoCom([W('a', 0, 0, 400, 0), W('b', 400, 0, 400, 300), W('c', 0, 300, 400, 300), W('d', 0, 0, 0, 200)]);
    const a = analisarProjeto(p);
    expect(a.regioes).toHaveLength(0);
    expect(a.pendencias.map((x) => x.id)).toEqual(expect.arrayContaining(['contorno', 'ponta-0,200']));
  });

  it('linha virtual divide sala e cozinha sem parede (passa de um ao outro)', () => {
    const p = projetoCom([...retangulo(0, 0, 600, 300), W('v', 300, 0, 300, 300, 0, { virtual: true })]);
    const a = analisarProjeto(p);
    expect(a.regioes).toHaveLength(2);
    expect(a.solidos.some((s) => s.paredeId === 'v')).toBe(false);
  });
});

describe('aberturas', () => {
  const base = () => {
    let p = projetoCom([...retangulo(0, 0, 600, 300), W('i', 300, 0, 300, 300, 12)]);
    return p;
  };

  it('porta valida; fora da parede, sobreposta e passando pelo T sao recusadas', () => {
    let p = base();
    p = adicionarAbertura(p, { tipo: 'porta', modelo: 'p80', paredeId: 'c', centro: 150 }).projeto;
    p = adicionarAbertura(p, { tipo: 'janela', modelo: 'correr120', paredeId: 'c', centro: 180 }).projeto; // sobrepoe
    p = adicionarAbertura(p, { tipo: 'janela', modelo: 'correr150', paredeId: 'c', centro: 300 }).projeto; // cruza o T
    p = adicionarAbertura(p, { tipo: 'porta', modelo: 'p90', paredeId: 'a', centro: 20 }).projeto; // sai da parede
    const a = analisarProjeto(p);
    const v = Object.fromEntries(a.aberturas.map((x) => [x.id, x.valida]));
    expect(v).toEqual({ porta1: true, janela1: false, janela2: false, porta2: false });
    expect(a.pendencias.filter((x) => x.alvo.tipo === 'abertura')).toHaveLength(3);
  });

  it('posicaoNaParede encaixa no trecho livre mais perto, no passo de 5 cm, sem sobrepor', () => {
    let p = adicionarAbertura(base(), { tipo: 'porta', modelo: 'p80', paredeId: 'c', centro: 150 }).projeto;
    const a = analisarProjeto(p);
    // janela de 120 pedida em cima da porta (110..190): nao cabe entre a porta e o T (294), vai para depois dele
    expect(posicaoNaParede(a, 'c', 160, 120)).toBe(370);
    // janela de 60 perto do T (quadrado 294..306): fica antes ou depois dele, no passo de 5
    expect([260, 340]).toContain(posicaoNaParede(a, 'c', 300, 60));
    expect(posicaoNaParede(a, 'c', 230, 60)).toBe(230);
    expect(posicaoNaParede(a, 'c', 299, 400)).toBeNull();
  });

  it('lados da porta: externa sabe o lado de fora e "para dentro" e o comodo', () => {
    let p = adicionarAbertura(base(), { tipo: 'porta', modelo: 'p80', paredeId: 'c', centro: 150 }).projeto;
    const a = analisarProjeto(p);
    const porta = a.portas[0];
    expect(porta.externa).toBe(true);
    expect(porta.ladoFora).toBe(1); // parede c em z = 300: fora e +z
    expect(porta.ladoDentro).toBe(-1);
    expect(a.entrada).toMatchObject({ x: 150, z: 300 + 7.5 + 150, yawGraus: 0 });
  });
});

describe('edicao', () => {
  it('adicionarParede ortogonaliza e nao repete trecho existente', () => {
    let p = projetoCom([]);
    p = adicionarParede(p, { x: 0, z: 0 }, { x: 400, z: 30 }).projeto;
    expect(p.paredes[0]).toMatchObject({ x1: 0, z1: 0, x2: 400, z2: 0 });
    const r = adicionarParede(p, { x: 300, z: 0 }, { x: 600, z: 0 });
    expect(r.projeto.paredes.map((w) => [w.x1, w.x2])).toEqual([[0, 400], [400, 600]]);
    expect(adicionarParede(r.projeto, { x: 100, z: 0 }, { x: 200, z: 0 }).ids).toEqual([]);
  });

  it('mover o canto do retangulo mantem tudo ortogonal e leva as paredes em T junto', () => {
    let p = projetoCom([...retangulo(0, 0, 600, 300), W('i', 300, 0, 300, 300, 12)]);
    p = moverVertice(p, { x: 0, z: 0 }, { x: -50, z: -40 });
    const a = analisarProjeto(p);
    expect(a.paredes.every((w) => w.x1 === w.x2 || w.z1 === w.z2)).toBe(true);
    const i = p.paredes.find((w) => w.id === 'i');
    expect(Math.min(i.z1, i.z2)).toBe(-40); // a haste do T acompanhou a parede de cima
    expect(a.regioes).toHaveLength(2);
  });

  it('vertice em T so desliza ao longo da parede', () => {
    let p = projetoCom([...retangulo(0, 0, 600, 300), W('i', 300, 0, 300, 300, 12)]);
    p = moverVertice(p, { x: 300, z: 300 }, { x: 350, z: 330 });
    const i = p.paredes.find((w) => w.id === 'i');
    expect(i).toMatchObject({ x1: 350, x2: 350 });
    expect(Math.max(i.z1, i.z2)).toBe(300);
  });

  it('apagar parede leva as aberturas dela; parede vira linha virtual', () => {
    let p = projetoCom(retangulo(0, 0, 400, 300));
    p = adicionarAbertura(p, { tipo: 'porta', modelo: 'p80', paredeId: 'c', centro: 200 }).projeto;
    expect(apagarParede(p, 'c').aberturas).toHaveLength(0);
    expect(alterarParede(p, 'c', { virtual: true }).aberturas).toHaveLength(0);
  });

  it('encaixe: vertice > eixo de parede > grade de 5 cm', () => {
    const p = projetoCom(retangulo(0, 0, 400, 300));
    expect(encaixar(p, 8, -6, 15)).toMatchObject({ x: 0, z: 0, em: 'vertice' });
    expect(encaixar(p, 203, 9, 15)).toMatchObject({ x: 205, z: 0, em: 'parede' });
    expect(encaixar(p, 203, 120, 15)).toMatchObject({ x: 205, z: 120, em: 'grade' });
  });

  it('tipo do comodo: uma etiqueta por regiao; box encaixa no canto', () => {
    let p = projetoCom(retangulo(0, 0, 250, 200));
    let a = analisarProjeto(p);
    p = definirComodo(p, a, 100, 100, 'quarto').projeto;
    p = definirComodo(p, analisarProjeto(p), 150, 120, 'banheiro').projeto;
    expect(p.comodos).toHaveLength(1);
    expect(p.comodos[0].tipo).toBe('banheiro');
    p = definirBox(p, p.comodos[0].id, { x: 200, z: 150, larguraCm: 90, profundidadeCm: 90 });
    a = analisarProjeto(p);
    expect(a.comodos[0].box).toEqual({ x: 152.5, z: 102.5, larguraCm: 90, profundidadeCm: 90 });
  });

  it('historico desfaz e refaz', () => {
    let h = criarHistorico(projetoCom([]));
    h = registrar(h, adicionarParede(h.atual, { x: 0, z: 0 }, { x: 100, z: 0 }).projeto);
    h = registrar(h, adicionarParede(h.atual, { x: 100, z: 0 }, { x: 100, z: 100 }).projeto);
    expect(h.atual.paredes).toHaveLength(2);
    h = desfazer(h);
    expect(h.atual.paredes).toHaveLength(1);
    h = refazer(h);
    expect(h.atual.paredes).toHaveLength(2);
  });
});

describe('validacao antes de construir', () => {
  it('casa sem nada marcado lista as pendencias', () => {
    const a = analisarProjeto(projetoCom([...retangulo(0, 0, 600, 300), W('i', 300, 0, 300, 300, 12)]));
    const ids = a.pendencias.map((x) => x.id);
    expect(ids.filter((i) => i.startsWith('sem-tipo'))).toHaveLength(2);
    expect(ids).toEqual(expect.arrayContaining(['sem-porta-fora', 'sem-quadro']));
    expect(ids.filter((i) => i.startsWith('sem-acesso'))).toHaveLength(2);
  });

  it('banheiro sem box e quadro virado para fora sao pendencias', () => {
    let p = projetoCom(retangulo(0, 0, 250, 200));
    p = definirComodo(p, analisarProjeto(p), 100, 100, 'banheiro').projeto;
    p = adicionarAbertura(p, { tipo: 'porta', modelo: 'p70', paredeId: 'c', centro: 125 }).projeto;
    p = adicionarAbertura(p, { tipo: 'quadro', modelo: 'qd', paredeId: 'a', centro: 125, lado: -1 }).projeto;
    const ids = analisarProjeto(p).pendencias.map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['box-r0', 'quadro-fora-qd1']));
  });

  it('modelo casa 2 quartos: sem pendencias, ~54 m² e todos os tipos', () => {
    const a = analisarProjeto(modeloCasa2Quartos());
    expect(a.pendencias).toEqual([]);
    expect(a.areaTotalM2).toBeGreaterThan(50);
    expect(a.areaTotalM2).toBeLessThan(60);
    expect(a.comodos.map((c) => c.id).sort()).toEqual(['banheiro', 'circulacao', 'cozinha', 'quarto-1', 'quarto-2', 'sala', 'servico']);
    expect(a.comodos.filter((c) => c.areaMolhada).map((c) => c.tipo).sort()).toEqual(['banheiro', 'servico']);
  });
});

describe('mobilia automatica', () => {
  const a = analisarProjeto(modeloCasa2Quartos());
  it('cada tipo de comodo ganha os moveis dele', () => {
    const por = (id) => a.moveis.filter((m) => m.comodo === id).map((m) => m.tipo).sort();
    expect(por('cozinha')).toEqual(['fogao', 'geladeira', 'piaCozinha']);
    expect(por('quarto-1')).toEqual(['camaCasal', 'guardaRoupa']);
    expect(por('quarto-2')).toEqual(['camaCasal', 'guardaRoupa']);
    expect(por('sala')).toEqual(['rackTv', 'sofa']);
    expect(por('servico')).toEqual(['maquinaLavar', 'tanque']);
    expect(por('banheiro')).toEqual(['chuveiro', 'lavatorio', 'vasoSanitario']);
  });
  it('dentro do comodo, sem sobrepor outro movel, sem bloquear porta nem quadro', () => {
    const colidem = a.moveis.filter((m) => m.colide);
    expect(semSobreposicao(colidem.map((m) => m.pegada))).toBeNull();
    for (const m of colidem) {
      const c = a.comodos.find((k) => k.id === m.comodo);
      expect(uniaoMenos([m.pegada], c.regiao.interior)).toEqual([]);
      for (const ab of a.aberturas.filter((x) => x.tipo === 'porta' || x.tipo === 'quadro')) {
        const vao = ab.eixo === 'x' ? { x1: ab.inicio, x2: ab.fim, z1: ab.linha - 60, z2: ab.linha + 60 } : { z1: ab.inicio, z2: ab.fim, x1: ab.linha - 60, x2: ab.linha + 60 };
        expect(intersecta(vao, m.pegada), `${m.tipo} na frente de ${ab.id}`).toBe(false);
      }
    }
  });
  it('desligar mobiliar deixa a casa vazia', () => {
    expect(analisarProjeto({ ...modeloCasa2Quartos(), mobiliar: false }).moveis).toEqual([]);
  });
});

describe('fase gerada', () => {
  it('casa 2 quartos vira fase no formato estendido', () => {
    const { fase, pendencias } = projetoParaFase(modeloCasa2Quartos());
    expect(pendencias).toEqual([]);
    expect(fase.tipo).toBe('casa');
    expect(fase.peDireitoCm).toBe(270);
    expect(fase.comodos.find((c) => c.id === 'banheiro')).toMatchObject({ tipo: 'banheiro', areaMolhada: true });
    expect(fase.box).toHaveLength(1);
    expect(fase.geometria.quadro).toMatchObject({ comodo: 'cozinha', yCentroCm: 150, voltadoPara: '+x' });
    expect(fase.geometria.aberturas.filter((x) => x.tipo === 'porta')).toHaveLength(7);
    expect(fase.geometria.aberturas.filter((x) => x.tipo === 'janela')).toHaveLength(7);
    for (const ab of fase.geometria.aberturas) expect(fase.geometria.paredes.some((p) => p.id === ab.paredeId)).toBe(true);
    expect(fase.entrada).toMatchObject({ portaId: 'porta1', yawGraus: 0 });
    expect(fase.geometria.lajes.length).toBeGreaterThanOrEqual(2); // casa em L
    expect(fase.geometria.lampadas).toHaveLength(7);
    // JSON puro (vai para o save e para a proxima rodada)
    expect(JSON.parse(JSON.stringify(fase))).toEqual(fase);
  });

  it('o banheiro de treino desenhado no editor da as mesmas medidas de fases/banheiro.json', () => {
    const { fase } = projetoParaFase(modeloBanheiroTreino());
    const areas = fase.geometria.areas.map(({ x, z, larguraCm, profundidadeCm }) => ({ x, z, larguraCm, profundidadeCm }));
    expect(areas).toEqual(banheiroJson.geometria.areas.map(({ x, z, larguraCm, profundidadeCm }) => ({ x, z, larguraCm, profundidadeCm })));
    expect(fase.box[0]).toMatchObject({ x: 0, z: 0, larguraCm: 90, profundidadeCm: 90 });
    expect(fase.geometria.quadro).toMatchObject({ x: 50, z: 365, voltadoPara: '-z' });
    expect(fase.porta[0]).toMatchObject({ xInicio: 100, xFim: 170 });
    // mesmo volume de parede (a uniao dos solidos e igual)
    const r = (ps) => ps.map(({ x1, z1, x2, z2 }) => ({ x1, z1, x2, z2 }));
    expect(uniaoMenos(r(fase.geometria.paredes), r(banheiroJson.geometria.paredes))).toEqual([]);
    expect(uniaoMenos(r(banheiroJson.geometria.paredes), r(fase.geometria.paredes))).toEqual([]);
  });
});

describe('projetos salvos', () => {
  const memoria = () => {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  };
  it('salva, lista, duplica e apaga', () => {
    const s = memoria();
    const p = modeloCasa2Quartos();
    expect(salvarProjeto(s, p)).toBe(true);
    expect(listarProjetos(s).map((x) => x.id)).toEqual([p.id]);
    const c = duplicarProjeto(s, p.id);
    expect(c.nome).toMatch(/cópia/);
    expect(listarProjetos(s)).toHaveLength(2);
    apagarProjeto(s, p.id);
    expect(listarProjetos(s).map((x) => x.id)).toEqual([c.id]);
  });
  it('storage que lanca ou com lixo nao quebra', () => {
    const ruim = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(listarProjetos(ruim)).toEqual([]);
    expect(salvarProjeto(ruim, modeloCasa2Quartos())).toBe(false);
    const s = memoria();
    s.setItem('simulador-eletricista:projetos', '{lixo');
    expect(listarProjetos(s)).toEqual([]);
    expect(listarProjetos(null)).toEqual([]);
  });
  it('exporta e importa o .json (e recusa arquivo estranho)', () => {
    const p = modeloCasa2Quartos();
    const { projeto } = importarProjeto(exportarProjeto(p));
    expect(projeto.paredes).toEqual(p.paredes);
    expect(projeto.aberturas).toEqual(p.aberturas);
    expect(analisarProjeto(projeto).pendencias).toEqual([]);
    expect(importarProjeto('nada').erro).toBeTruthy();
    expect(importarProjeto('{"a":1}').erro).toBeTruthy();
  });
});
