import { describe, it, expect } from 'vitest';
import fase from '../fases/banheiro.json';
import regras from '../regras/regras.json';
import referencia from './fixtures/banheiro-referencia.json';
import { testarInstalacao } from '../motor/index.js';
import { criarEstado, irParaEtapa, progressoEtapa, concluirEtapa, etapaAtual } from '../src/jogo/estado.js';
import {
  QUADRO_ID, noDoQuadro, rotaOrtogonal, comprimentoCm, comprimentoM, iniciarTracado, adicionarPassagem,
  previaTracado, concluirTracado, tracarEletroduto, removerEletroduto, distanciasAoQuadro, caixasDesconectadas,
  comprimentoAtePonto, noProximo, grafoEletrodutos, rotaObra, curvasDe, resumoTracado, textoResumo, eletrodutosComCurvasDemais, TRACADO,
} from '../src/jogo/tracado.js';
import { removerCaixa } from '../src/jogo/obra.js';
import { marcarExemplo, chumbarExemplo, tracarExemplo } from '../src/jogo/exemplo.js';

const xyz = (p) => [p.x, p.y, p.z];
const PAREDE_N = { x: 0, y: 0, z: 1 }; // parede norte (z = 0)
const LAJE = { x: 0, y: -1, z: 0 };
const comCaixas = () => irParaEtapa(chumbarExemplo(marcarExemplo(criarEstado(fase), fase)), 'eletrodutos');

function ortogonal(caminho) {
  for (let i = 1; i < caminho.length; i++) {
    const a = caminho[i - 1];
    const b = caminho[i];
    const mudam = ['x', 'y', 'z'].filter((k) => Math.abs(a[k] - b[k]) > 1e-9).length;
    if (mudam !== 1) return false;
  }
  return true;
}

// Na parede: so vertical ou horizontal curto (sem diagonal); laje e piso: qualquer direcao no plano.
function boaPraticaNaParede(caminho, pe = fase.peDireitoCm) {
  for (let i = 1; i < caminho.length; i++) {
    const a = caminho[i - 1];
    const b = caminho[i];
    const plano = (a.y >= pe - 0.5 && b.y >= pe - 0.5) || (a.y < 0 && b.y < 0);
    if (plano) continue;
    const horiz = Math.hypot(b.x - a.x, b.z - a.z);
    const vert = Math.abs(b.y - a.y);
    if (horiz > 0.5 && vert > TRACADO.toleranciaMesmaAlturaCm) return `diagonal na parede (trecho ${i})`;
    if (horiz > TRACADO.horizontalMaxParedeCm) return `horizontal longo na parede (trecho ${i})`;
  }
  return null;
}

describe('rota de obra (rodada 11)', () => {
  it('caixa -> quadro: sai vertical da caixa ate a laje, anda reto na laje e desce vertical no quadro', () => {
    const e = tracarEletroduto(comCaixas(), fase, 'cx-tomada-1', [], QUADRO_ID, 25);
    const c = e.instalacao.eletrodutos[0].caminho;
    const cx = e.instalacao.pontos.find((p) => p.id === 'tomada-1').posicao;
    expect(xyz(c[0])).toEqual([cx.x, cx.y, cx.z]);
    expect([c[1].x, c[1].z]).toEqual([cx.x, cx.z]); // sobe reto
    expect(c[1].y).toBe(fase.peDireitoCm);
    expect(c.at(-2).y).toBe(fase.peDireitoCm); // desce reto no quadro
    expect([c.at(-2).x, c.at(-2).z]).toEqual([c.at(-1).x, c.at(-1).z]);
    expect(xyz(c.at(-1))).toEqual(xyz(noDoQuadro(fase)));
    expect(c.length).toBe(4); // diagonal na laje: so duas curvas
    expect(boaPraticaNaParede(c)).toBeNull();
    expect(curvasDe(c)).toMatchObject({ curvas: 2, graus: 180, excede: false });
  });
  it('duas caixas proximas na mesma parede e altura: horizontal direto; longe ou em outra altura: pela laje', () => {
    const de = { x: 20, y: 120, z: 0, normal: PAREDE_N };
    expect(rotaObra(de, { x: 80, y: 122, z: 0, normal: PAREDE_N }, fase).map(xyz)).toEqual([[80, 122, 0]]);
    const longe = rotaObra(de, { x: 180, y: 120, z: 0, normal: PAREDE_N }, fase);
    expect(longe.map(xyz)).toEqual([[20, 270, 0], [180, 270, 0], [180, 120, 0]]);
    const alta = rotaObra(de, { x: 80, y: 250, z: 0, normal: PAREDE_N }, fase);
    expect(alta.map(xyz)).toEqual([[20, 270, 0], [80, 270, 0], [80, 250, 0]]);
    expect(boaPraticaNaParede([de, ...alta])).toBeNull();
  });
  it('parede -> laje: sobe vertical e vai reto (diagonal) ate o ponto da laje', () => {
    const r = rotaObra({ x: 20, y: 120, z: 0, normal: PAREDE_N }, { x: 100, y: 270, z: 125, normal: LAJE }, fase);
    expect(r.map(xyz)).toEqual([[20, 270, 0], [100, 270, 125]]);
  });
  it('laje -> parede: reto na laje ate em cima da caixa e desce vertical', () => {
    const r = rotaObra({ x: 100, y: 270, z: 125, normal: LAJE }, { x: 200, y: 120, z: 170, normal: { x: -1, y: 0, z: 0 } }, fase);
    expect(r.map(xyz)).toEqual([[200, 270, 170], [200, 120, 170]]);
  });
  it('parede -> outra parede passa pela laje; trecho reto nao ganha ponto no meio', () => {
    const r = rotaObra({ x: 45, y: 220, z: 0, normal: PAREDE_N }, { x: 45, y: 120, z: 250, normal: { x: 0, y: 0, z: -1 } }, fase);
    expect(r.map(xyz)).toEqual([[45, 270, 0], [45, 270, 250], [45, 120, 250]]);
    expect(ortogonal([{ x: 45, y: 220, z: 0 }, ...r])).toBe(true);
  });
  it('clique na parede (longe da caixa) vira passagem no alto daquela parede, na laje', () => {
    const e = comCaixas();
    let t = iniciarTracado(e, fase, 'cx-tomada-1', 20);
    t = adicionarPassagem(t, fase, { x: 0, y: 100, z: 120 }); // parede oeste, meia altura
    expect(t.caminho.at(-1)).toMatchObject({ x: 0, y: 270, z: 120, normal: LAJE });
    expect(boaPraticaNaParede(t.caminho)).toBeNull();
  });
  it('contagem de curvas: 90 graus cada; diagonal na laje conta o angulo (equivalente)', () => {
    const P = (x, y, z) => ({ x, y, z });
    expect(curvasDe([P(0, 100, 0), P(0, 270, 0), P(100, 270, 100), P(100, 100, 100)])).toMatchObject({ curvas: 2, graus: 180, equivalentes: 2 });
    expect(curvasDe([P(0, 100, 0), P(0, 270, 0), P(0, 270, 100), P(100, 270, 100), P(100, 100, 100)])).toMatchObject({ curvas: 3, graus: 270, excede: false });
    expect(curvasDe([P(0, 270, 0), P(100, 270, 0), P(200, 270, 100)])).toMatchObject({ curvas: 1, graus: 45, equivalentes: 0.5 });
    expect(curvasDe([P(0, 0, 0), P(10, 0, 0), P(20, 0, 0)]).curvas).toBe(0);
  });
  it(`mais de ${TRACADO.curvasMaxEntreCaixas} curvas de 90: aviso de caixa de passagem (previa e eletroduto gravado)`, () => {
    const e = comCaixas();
    let t = iniciarTracado(e, fase, 'cx-tomada-1', 20);
    for (const p of [{ x: 150, y: 270, z: 60 }, { x: 60, y: 270, z: 60 }, { x: 60, y: 270, z: 200 }]) t = adicionarPassagem(t, fase, p);
    const previa = previaTracado(t, e, fase, { noId: QUADRO_ID });
    const r = resumoTracado(t, previa);
    expect(r.excede).toBe(true);
    expect(r.graus).toBeGreaterThan(TRACADO.grausMaxEntreCaixas);
    expect(textoResumo(r)).toMatch(/caixa de passagem/);
    const fim = concluirTracado(e, fase, t, QUADRO_ID);
    expect(eletrodutosComCurvasDemais(fim).map((x) => x.id)).toEqual(['E1']);
    // sem passagens fica dentro do limite
    const ok = tracarEletroduto(e, fase, 'cx-tomada-1', [], QUADRO_ID);
    expect(eletrodutosComCurvasDemais(ok)).toEqual([]);
    expect(textoResumo(resumoTracado({ caminho: ok.instalacao.eletrodutos[0].caminho }))).toMatch(/^[\d,]+ m · 2 curvas$/);
  });
});

describe('tracado pela interface', () => {
  it('comeca no quadro, passa na laje e termina na caixa; ESC = descartar o tracado', () => {
    const e = comCaixas();
    let t = iniciarTracado(e, fase, QUADRO_ID, 25);
    expect(xyz(t.caminho[0])).toEqual(xyz(noDoQuadro(fase)));
    t = adicionarPassagem(t, fase, { x: 50.4, y: 269.8, z: 200.2 });
    expect(xyz(t.caminho.at(-1))).toEqual([50, 270, 200]);
    expect(adicionarPassagem(t, fase, { x: 100, y: 120, z: 125 })).toBe(t); // no ar
    expect(previaTracado(t, e, fase, { noId: 'cx-luz-1' }).length).toBeGreaterThan(1);
    const fim = concluirTracado(e, fase, t, 'cx-luz-1');
    const el = fim.instalacao.eletrodutos[0];
    expect(el).toMatchObject({ id: 'E1', diametroMm: 25, circuitos: [], de: 'QD', ate: 'cx-luz-1' });
    expect(boaPraticaNaParede(el.caminho)).toBeNull();
    expect(concluirTracado(e, fase, t, QUADRO_ID)).toBe(e); // nao fecha no proprio inicio
  });
  it('comprimento em metros do eletroduto', () => {
    const e = tracarExemplo(comCaixas(), fase);
    expect(e.instalacao.eletrodutos.map(comprimentoM)).toEqual([3.45, 3.01, 2.6, 5.15]) // rodada 11: diagonal na laje;
    expect(comprimentoCm([{ x: 0, y: 0, z: 0 }, { x: 0, y: 30, z: 0 }, { x: 40, y: 30, z: 0 }])).toBe(70);
  });
  it('remove eletroduto mirado', () => {
    const e = tracarExemplo(comCaixas(), fase);
    expect(removerEletroduto(e, 'E2').instalacao.eletrodutos.map((x) => x.id)).toEqual(['E1', 'E3', 'E4']);
    expect(removerEletroduto(e, 'E9')).toBe(e);
  });
  it('acha o no mirado (quadro ou caixa)', () => {
    const e = comCaixas();
    expect(noProximo(e, fase, { x: 52, y: 168, z: 362 })).toBe(QUADRO_ID);
    expect(noProximo(e, fase, { x: 101, y: 268, z: 126 })).toBe('cx-luz-1');
    expect(noProximo(e, fase, { x: 100, y: 120, z: 125 })).toBeNull();
  });
});

describe('grafo: caminho mais curto ate o quadro (Dijkstra)', () => {
  it('soma os eletrodutos no caminho de cada caixa', () => {
    const d = distanciasAoQuadro(tracarExemplo(comCaixas(), fase), fase);
    expect(d.get(QUADRO_ID)).toEqual({ comprimentoM: 0, eletrodutos: [] });
    expect(d.get('cx-luz-1')).toEqual({ comprimentoM: 3.45, eletrodutos: ['E1'] });
    expect(d.get('cx-interruptor-1')).toEqual({ comprimentoM: 6.46, eletrodutos: ['E1', 'E2'] });
    expect(d.get('cx-tomada-1')).toEqual({ comprimentoM: 6.05, eletrodutos: ['E1', 'E3'] });
    expect(d.get('cx-chuveiro-1')).toEqual({ comprimentoM: 5.15, eletrodutos: ['E4'] });
  });
  it('escolhe o caminho mais curto quando ha dois', () => {
    let e = tracarExemplo(comCaixas(), fase);
    e = tracarEletroduto(e, fase, QUADRO_ID, [], 'cx-tomada-1', 20); // direto pela laje
    const d = distanciasAoQuadro(e, fase).get('cx-tomada-1');
    expect(d.eletrodutos).toEqual(['E5']);
    expect(d.comprimentoM).toBeLessThan(6.85);
    expect(comprimentoAtePonto(e, fase, 'tomada-1')).toBe(d.comprimentoM);
  });
  it('caixas desconectadas impedem concluir e aparecem nas pendencias', () => {
    let e = comCaixas();
    e = tracarEletroduto(e, fase, QUADRO_ID, [], 'cx-luz-1', 25);
    e = tracarEletroduto(e, fase, 'cx-tomada-1', [], 'cx-interruptor-1', 20); // ilha sem quadro
    expect(caixasDesconectadas(e, fase).map((c) => c.id).sort()).toEqual(['cx-chuveiro-1', 'cx-interruptor-1', 'cx-tomada-1']);
    expect(progressoEtapa(e, fase)).toMatchObject({ feitos: 1, total: 4 });
    expect(concluirEtapa(e, fase)).toBe(e);
    const ok = tracarExemplo(comCaixas(), fase);
    expect(etapaAtual(concluirEtapa(ok, fase)).id).toBe('dimensionar');
  });
  it('auto-ligacao e recusada (e ignorada no grafo); eletroduto duplicado nao muda a distancia', () => {
    const base = tracarExemplo(comCaixas(), fase);
    expect(tracarEletroduto(base, fase, 'cx-luz-1', [], 'cx-luz-1', 20)).toBe(base);
    const laco = { ...base.instalacao.eletrodutos[0], id: 'E9', de: 'cx-luz-1', ate: 'cx-luz-1' };
    const comLaco = { ...base, instalacao: { ...base.instalacao, eletrodutos: [...base.instalacao.eletrodutos, laco] } };
    expect(grafoEletrodutos(comLaco, fase).get('cx-luz-1').some((a) => a.eletrodutoId === 'E9')).toBe(false);
    const dup = tracarEletroduto(base, fase, QUADRO_ID, [{ x: 50, y: 270, z: 300 }], 'cx-luz-1', 25);
    expect(dup.instalacao.eletrodutos).toHaveLength(base.instalacao.eletrodutos.length + 1);
    const antes = distanciasAoQuadro(base, fase);
    const depois = distanciasAoQuadro(dup, fase);
    for (const [no, d] of antes) expect(depois.get(no).comprimentoM).toBe(d.comprimentoM);
  });
  it('remover a caixa remove os eletrodutos dela', () => {
    const e = removerCaixa(tracarExemplo(comCaixas(), fase), 'cx-luz-1');
    expect(e.instalacao.eletrodutos.map((x) => x.id)).toEqual(['E4']);
  });
});

describe('estado da interface aceito pelo motor', () => {
  it('completado a mao com circuitos e fios, a instalacao sai aprovada e sem avisos', () => {
    const e = tracarExemplo(comCaixas(), fase);
    const inst = structuredClone(e.instalacao);
    const d = distanciasAoQuadro(e, fase);
    const circuitoDe = { luz: '1', interruptor: '1', tomada: '2', chuveiro: '3' };
    const potencia = { luz: 100, interruptor: 0, tomada: 600, chuveiro: 5500 };
    for (const p of inst.pontos) {
      p.circuitoId = circuitoDe[p.tipo];
      p.potenciaVA = potencia[p.tipo];
    }
    inst.circuitos = structuredClone(referencia.circuitos);
    for (const c of inst.circuitos) {
      const pontos = inst.pontos.filter((p) => p.circuitoId === c.id);
      c.comprimentoM = Math.max(...pontos.map((p) => d.get(`cx-${p.id}`).comprimentoM));
    }
    const porEletroduto = { E1: ['1', '2'], E2: ['1'], E3: ['2'], E4: ['3'] };
    for (const el of inst.eletrodutos) el.circuitos = porEletroduto[el.id];
    const r = testarInstalacao(inst, fase, regras);
    expect(r.falhas, JSON.stringify(r.falhas, null, 2)).toEqual([]);
    expect(r.aprovado).toBe(true);
    expect(r.avisos).toEqual([]);
    expect(r.medidas.circuitos.find((c) => c.id === '3').quedaTensaoPercent).toBeLessThan(4);
  });
  it('sem circuitos (como sai da etapa 4) o motor roda e reprova so por incompleto', () => {
    const r = testarInstalacao(tracarExemplo(comCaixas(), fase).instalacao, fase, regras);
    expect(r.aprovado).toBe(false);
    expect(r.falhas.every((f) => f.tipo === 'incompleto' || f.regra === 'potencia_minima')).toBe(true);
  });
});
