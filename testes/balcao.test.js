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
import { superficieEm, validarMarcacao, marcarPonto, ajustarAltura, PROFUNDIDADE_PISO_CM } from '../src/jogo/obra.js';
import { rotaOrtogonal, tracarEletroduto, comprimentoCm, adicionarPassagem } from '../src/jogo/tracado.js';
import {
  prepararFaseLivre, criarEstadoLivre, colocarPonto, colocarQuadro, colocarComponente, tracarEletrodutoLivre, passarFio, alternarComponente,
  energizar, energiaLivre, validarColocacao, validarQuadro, colocarBarramento, criarRabicho,
} from '../src/jogo/livre.js';
import { decapar, ligar, apertar } from '../src/jogo/montagem.js';
import { criarJogo } from '../src/jogo/estado.js';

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

// ---------- jogo: pontos no balcao e eletroduto pelo contrapiso ----------
const faseCasa = () => projetoParaFase(casaSalaCozinha()).fase;
const PISO_Y = -PROFUNDIDADE_PISO_CM;

describe('jogo: balcao (superficie) e pontos', () => {
  const fase = faseCasa();
  it('as duas faces do balcao sao parede ate o topo; cada face e do comodo do seu lado', () => {
    expect(superficieEm(fase, { x: 307.5, y: 90, z: 200 })).toMatchObject({ tipo: 'parede', comodo: 'cozinha', balcao: true, topoCm: 110, normal: { x: 1, y: 0, z: 0 } });
    expect(superficieEm(fase, { x: 292.5, y: 90, z: 200 })).toMatchObject({ tipo: 'parede', comodo: 'sala', balcao: true, normal: { x: -1, y: 0, z: 0 } });
    expect(superficieEm(fase, { x: 307.5, y: 150, z: 200 })).toBeNull(); // acima do balcao: vao aberto
    expect(superficieEm(fase, { x: 450, y: 0, z: 200 })).toMatchObject({ tipo: 'piso', comodo: 'cozinha' });
  });

  it('obra guiada: tomada de bancada no balcao vai para a cozinha; topo do balcao limita a altura', () => {
    let e = criarJogo(fase).estado;
    expect(validarMarcacao(fase, 'tomada', { x: 307.5, y: 105, z: 200 })).toMatch(/topo do balcão/);
    expect(validarMarcacao(fase, 'tomada', { x: 450, y: 0, z: 200 })).toMatch(/piso/);
    e = marcarPonto(e, fase, 'tomada', { x: 307.5, y: 90, z: 200 });
    const p = e.instalacao.pontos.at(-1);
    expect(p).toMatchObject({ tipo: 'tomada', comodo: 'cozinha', alturaCm: 90 });
    const subiu = ajustarAltura(e, fase, p.id, 50).instalacao.pontos.at(-1);
    expect(subiu.alturaCm).toBe(110 - 12);
  });

  it('Livre: tomada no balcao (lado da sala) e da sala; quadro nao vai no balcao', () => {
    const fl = prepararFaseLivre(fase, regras);
    const e = criarEstadoLivre(fl);
    const r = colocarPonto(e, fl, 'tomada-10', { x: 292.5, y: 95, z: 200 });
    expect(r.erro).toBeUndefined();
    expect(r.estado.instalacao.pontos[0].comodo).toBe('sala');
    expect(validarColocacao(e, fl, 'tomada-10', { x: 292.5, y: 100, z: 200 })).toMatch(/topo do balcão/);
    expect(validarQuadro(e, fl, regras, 12, { x: 307.5, y: 60, z: 200 })).toMatch(/balcão/);
  });
});

describe('tracado: eletroduto pelo contrapiso', () => {
  const fase = faseCasa();
  const quadro = { x: 7.5, y: 170, z: 100, normal: { x: 1, y: 0, z: 0 } };
  const tomadaBalcao = { x: 307.5, y: 90, z: 200, normal: { x: 1, y: 0, z: 0 } };

  it('parede -> balcao: desce vertical ao piso, anda reto no contrapiso e sobe vertical no balcao (nao vai pela laje)', () => {
    const r = rotaOrtogonal(quadro, tomadaBalcao, fase);
    expect(r.map((p) => [p.x, p.y, p.z])).toEqual([[7.5, PISO_Y, 100], [307.5, PISO_Y, 200], [307.5, 90, 200]]);
    expect(r.every((p) => p.y < fase.peDireitoCm)).toBe(true);
    expect(r[1].normal).toEqual(tomadaBalcao.normal); // pe do balcao: rasgo da face ate o piso
    expect(comprimentoCm([quadro, ...r])).toBeCloseTo(170 + 3 + Math.hypot(300, 100) + 93, 5);
  });

  it('balcao -> laje nao tem rota; parede comum -> piso (passagem) -> parede comum vale', () => {
    expect(rotaOrtogonal(tomadaBalcao, { x: 450, y: 270, z: 200, normal: { x: 0, y: -1, z: 0 } }, fase)).toBeNull();
    const baixa = { x: 592.5, y: 30, z: 300, normal: { x: -1, y: 0, z: 0 } };
    let t = { de: 'QD', diametroMm: 25, caminho: [quadro] };
    t = adicionarPassagem(t, fase, { x: 150.2, y: 0, z: 300.4 });
    expect(t.caminho.at(-1)).toMatchObject({ x: 150, y: PISO_Y, z: 300, normal: { x: 0, y: 1, z: 0 } });
    expect(t.caminho[1]).toMatchObject({ x: 7.5, y: PISO_Y }); // desceu pela parede
    const fim = rotaOrtogonal(t.caminho.at(-1), baixa, fase);
    expect(fim.at(-2)).toMatchObject({ x: 592.5, y: PISO_Y, z: 300 });
    expect(fim.at(-1)).toMatchObject({ y: 30 });
    // do piso nao sobe para a laje direto
    expect(adicionarPassagem(t, fase, { x: 450, y: 270, z: 200 })).toBe(t);
  });

  it('obra guiada: eletroduto do quadro ate a caixa do balcao passa pelo piso', () => {
    let e = criarJogo(fase).estado;
    e = marcarPonto(e, fase, 'tomada', { x: 307.5, y: 90, z: 200 });
    const p = e.instalacao.pontos.at(-1);
    e = { ...e, instalacao: { ...e.instalacao, caixas: [{ id: `cx-${p.id}`, pontoId: p.id, tipo: '4x2' }] } };
    e = tracarEletroduto(e, fase, 'QD', [], `cx-${p.id}`, 25);
    const el = e.instalacao.eletrodutos.at(-1);
    expect(el).toBeTruthy();
    expect(el.caminho.some((q) => q.y === PISO_Y)).toBe(true);
    expect(el.caminho.some((q) => q.y >= fase.peDireitoCm)).toBe(false);
  });

  it('Livre do zero: quadro -> piso -> tomada do balcao, fios passados e a tomada fica energizada', () => {
    const fl = prepararFaseLivre(fase, regras);
    let e = criarEstadoLivre(fl);
    const lp = (st, ponta, borne) => apertar(ligar(decapar(st, fl, ponta, 11), fl, ponta, borne), borne);
    const fio = (st, de, ate, s, cor) => {
      const r = passarFio(st, fl, regras, { secaoMm2: s, cor }, de, ate);
      expect(r.erro).toBeUndefined();
      return [r.estado, r.fioId];
    };
    let r = colocarQuadro(e, fl, regras, 12, { x: 7.5, y: 150, z: 250 });
    expect(r.erro).toBeUndefined();
    e = r.estado;
    let geral, q;
    ({ estado: e, componenteId: geral } = colocarComponente(e, { tipo: 'disjuntor', polos: 2, curva: 'C', correnteA: 40 }));
    ({ estado: e, componenteId: q } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 20 }));
    e = tracarEletrodutoLivre(e, fl, 'PD', [], 'QD', 32);
    let fF, fN, fT;
    [e, fF] = fio(e, 'padrao', 'quadro', 10, 'preto');
    [e, fN] = fio(e, 'padrao', 'quadro', 10, 'azul-claro');
    [e, fT] = fio(e, 'padrao', 'quadro', 10, 'verde-amarelo');
    e = lp(e, `${fF}@quadro`, `dj:${geral}:in:1`);
    e = lp(e, `${fN}@quadro`, `dj:${geral}:in:2`);
    // Rodada 16: quadro todo manual — barramentos avulsos, padrao ligado a mao e rabichos do geral.
    e = colocarBarramento(e, { tipo: 'neutro', furos: 8 }, { x: 64, y: -110 }).estado;
    e = colocarBarramento(e, { tipo: 'terra', furos: 8 }, { x: 64, y: -140 }).estado;
    e = lp(e, `${fF}@padrao`, 'mod:padrao:F');
    e = lp(e, `${fN}@padrao`, 'mod:padrao:N');
    e = lp(e, `${fT}@padrao`, 'mod:padrao:PE');
    e = lp(e, `${fT}@quadro`, 'barra-terra-B2:8');
    for (const [cor, de, ate] of [['preto', `dj:${geral}:out:1`, `dj:${q}:in`], ['azul-claro', `dj:${geral}:out:2`, 'barra-neutro-B1:8']]) {
      const rb = criarRabicho(e, fl, regras, { secaoMm2: 6, cor }, 'quadro');
      e = lp(lp(rb.estado, `${rb.fioId}@quadro#1`, de), `${rb.fioId}@quadro#2`, ate);
    }
    r = colocarPonto(e, fl, 'tomada-20', { x: 307.5, y: 90, z: 200 });
    expect(r.erro).toBeUndefined();
    e = r.estado;
    const cx = `cx-${r.pontoId}`;
    e = tracarEletrodutoLivre(e, fl, 'QD', [], cx, 25);
    const el = e.instalacao.eletrodutos.at(-1);
    expect(el.ate).toBe(cx);
    expect(el.caminho.some((p) => p.y === PISO_Y)).toBe(true);
    let tF, tN;
    [e, tF] = fio(e, 'quadro', cx, 2.5, 'preto');
    [e, tN] = fio(e, 'quadro', cx, 2.5, 'azul-claro');
    e = lp(e, `${tF}@quadro`, `dj:${q}:out`);
    e = lp(e, `${tF}@${cx}`, `mod:${cx}:F`);
    e = lp(e, `${tN}@quadro`, 'barra-neutro-B1:1');
    e = lp(e, `${tN}@${cx}`, `mod:${cx}:N`);
    e = energizar(alternarComponente(alternarComponente(e, geral), q), fl, regras);
    const en = energiaLivre(e, fl, regras);
    expect(en.tomadas[r.pontoId].tensaoV).toBeGreaterThan(150);
  });
});
