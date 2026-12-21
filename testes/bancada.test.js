// Rodada 21: bancada da caixa (puxar as emendas para fora). Layout sem sobreposicao, foco + chip, guardar na caixa,
// aviso na Inspecao e save.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import {
  CFG_BANCADA, layoutBancada, ordenarPontas, pontosDoLayout, distanciaMinima, passoVia, tamanhoEmenda, bancadaAtiva, bancadaAutomatica,
  chipsDaCaixa, acaoDoChip, proximaViaLivre, filtrosDaCaixa, esmaecidos, contadorEmenda,
} from '../src/jogo/bancada.js';
import { colocarEmenda, puxarParaFora, guardarNaCaixa, decapar, ligar, montagemDe, fixarModulo, colocarModulo } from '../src/jogo/montagem.js';
import { descreverCaixa } from '../src/jogo/montagemVista.js';
import { tracarEletrodutoLivre, criarRabicho, salvarLivre, carregarLivre, colocarComponente } from '../src/jogo/livre.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { etiquetarItem } from '../src/jogo/etiquetas.js';
import { botoesDoLugar } from '../src/ui/closeLogica.js';
import { fase, colocar, fio, comQuadro, GERAL_2P } from './fixtures/livreDoZero.js';

// Areas uteis da tela medidas no close (rodada 21, e2e): celular deitado 844x390 e PC 1366x768, sem as barras e colunas.
const TELA = { toque: { larguraPx: 778, alturaPx: 274 }, pc: { larguraPx: 1300, alturaPx: 630 } };
const CORES = ['preto', 'preto', 'azul-claro', 'azul-claro', 'preto', 'vermelho', 'verde-amarelo', 'preto', 'azul-claro', 'branco', 'preto', 'azul-claro'];

function retangulos(L, emendas) {
  return emendas.map((em) => {
    const p = L.emendas[em.id];
    return { x1: p.x - p.largura / 2, x2: p.x + p.largura / 2, y1: p.y - p.altura / 2, y2: p.y + p.altura / 2 };
  });
}
const cruza = (a, b) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

describe('bancada: layout (rodada 21)', () => {
  const emendas = Array.from({ length: 4 }, (_, i) => ({ id: `EM${i + 1}`, tipo: 'conector', vias: 5 }));
  const pontas = ordenarPontas(CORES.map((cor, i) => ({ id: `F${i + 1}@cx-p1`, cor })));
  for (const [nome, area, minVia] of [['celular', TELA.toque, CFG_BANCADA.minPx.viaToque], ['PC', TELA.pc, CFG_BANCADA.minPx.viaPc]]) {
    it(`4 conectores de 5 vias + 12 pontas sem sobreposicao (${nome})`, () => {
      const L = layoutBancada({ emendas, pontas, ...area });
      const { vias, pontas: pts } = pontosDoLayout(L, emendas);
      expect(vias).toHaveLength(20);
      expect(pts).toHaveLength(12);
      // Em px simulados na area util: vias e pontas com o minimo de toque.
      const px = L.pxPorCm;
      expect(distanciaMinima(vias) * px).toBeGreaterThanOrEqual(minVia);
      expect(distanciaMinima(pts) * px).toBeGreaterThanOrEqual(CFG_BANCADA.minPx.pontaToque);
      // Conectores nao se encostam; nenhuma ponta cai dentro de um conector; tudo cabe na area.
      const rs = retangulos(L, emendas);
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) expect(cruza(rs[i], rs[j])).toBe(false);
      const raio = CFG_BANCADA.passoPontaCm / 2;
      for (const p of pts) for (const r of rs) expect(cruza(r, { x1: p.x - raio, x2: p.x + raio, y1: p.y - raio, y2: p.y + raio })).toBe(false);
      expect(L.largura * px * CFG_BANCADA.folga).toBeLessThanOrEqual(area.larguraPx + 0.5);
      expect(L.altura * px * CFG_BANCADA.folga).toBeLessThanOrEqual(area.alturaPx + 0.5);
      // Espaco igual entre conectores (grade).
      const xs = [...new Set(Object.values(L.emendas).map((p) => p.x.toFixed(3)))].map(Number).sort((a, b) => a - b);
      for (let i = 2; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeCloseTo(xs[1] - xs[0], 6);
    });
  }
  it('3 conectores + 10 pontas no celular: vias >= 44 px; pontas agrupadas por cor em fileiras desencontradas', () => {
    const em3 = emendas.slice(0, 3);
    const p10 = ordenarPontas(CORES.slice(0, 10).map((cor, i) => ({ id: `F${i + 1}@cx-p1`, cor })));
    const L = layoutBancada({ emendas: em3, pontas: p10, ...TELA.toque });
    expect(passoVia() * L.pxPorCm).toBeGreaterThanOrEqual(44);
    expect(distanciaMinima(pontosDoLayout(L, em3).pontas) * L.pxPorCm).toBeGreaterThanOrEqual(44);
    // Grupos: pretos, depois vermelho, branco, azuis, verde-amarelo (ordem fixa), em sequencia.
    expect([...new Set(p10.map((p) => p.grupo))]).toEqual(['c:preto', 'c:vermelho', 'c:branco', 'c:azul-claro', 'c:verde-amarelo']);
    const ys = p10.slice(0, 4).map((p) => L.pontas[p.id].y);
    expect(ys[0]).not.toBeCloseTo(ys[1], 3); // vizinhas em fileiras diferentes
    expect(ys[0]).toBeCloseTo(ys[2], 6);
  });
  it('modulo na mao entra ao lado (sem cruzar os conectores) e o tamanho do conector segue a escala', () => {
    const L = layoutBancada({ emendas: emendas.slice(0, 2), pontas: pontas.slice(0, 4), modulo: { largura: 7.6, altura: 7.6 }, ...TELA.pc });
    const rs = retangulos(L, emendas.slice(0, 2));
    const m = { x1: L.modulo.x - 3.8, x2: L.modulo.x + 3.8, y1: L.modulo.y - 3.8, y2: L.modulo.y + 3.8 };
    for (const r of rs) expect(cruza(r, m)).toBe(false);
    expect(tamanhoEmenda({ tipo: 'conector', vias: 5 }).largura).toBeCloseTo((5 * 0.62 + 0.16) * CFG_BANCADA.escalaConector, 6);
  });
  it('abre puxada sozinha com 2+ emendas ou mais de 6 pontas; a escolha do jogador manda; modulo parafusado = dentro', () => {
    expect(bancadaAutomatica(1, 6)).toBe(false);
    expect(bancadaAutomatica(2, 0)).toBe(true);
    expect(bancadaAutomatica(0, 7)).toBe(true);
    expect(bancadaAtiva({ fixado: false }, { emendas: 2, pontas: 4 })).toBe(true);
    expect(bancadaAtiva({ fixado: false, bancada: false }, { emendas: 3, pontas: 9 })).toBe(false);
    expect(bancadaAtiva({ fixado: false, bancada: true }, { emendas: 1, pontas: 2 })).toBe(true);
    expect(bancadaAtiva({ fixado: true, bancada: true }, { emendas: 3, pontas: 9 })).toBe(false);
    expect(regras.livre.bancada.limiteEmendas).toBe(CFG_BANCADA.limiteEmendas);
  });
});

/** Octogonal de passagem com 3 conectores de 5 vias e 10 pontas (4 fios do quadro, 3 rabichos). */
function octogonal() {
  let e = comQuadro();
  ({ estado: e } = colocarComponente(e, GERAL_2P));
  let cx;
  [e, cx] = colocar(e, 'caixa-octogonal', { x: 100, y: 270, z: 60 });
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 25);
  const fios = [];
  for (const [s, c] of [[1.5, 'preto'], [1.5, 'azul-claro'], [2.5, 'preto'], [2.5, 'azul-claro']]) {
    let id;
    [e, id] = fio(e, 'quadro', cx, s, c);
    fios.push(id);
  }
  const rab = [];
  for (const c of ['preto', 'azul-claro', 'vermelho']) {
    const r = criarRabicho(e, fase, regras, { secaoMm2: 1.5, cor: c }, cx, 20);
    e = r.estado;
    rab.push(r.fioId);
  }
  for (let i = 0; i < 3; i++) e = colocarEmenda(e, cx, 'conector', 5);
  return { e, cx, fios, rab };
}

describe('bancada: foco, chips, guardar, Inspecao e save (rodada 21)', () => {
  it('a octogonal abre puxada (3 emendas) e o close oferece "Guardar na caixa"', () => {
    const { e, cx } = octogonal();
    const d = descreverCaixa(e, fase, cx);
    expect(d.fios).toHaveLength(10);
    expect(d.bancada).toBe(true);
    expect(d.bancadaEscolha).toBe(null);
    expect(botoesDoLugar(d).map((b) => b.id)).toContain('guardar-caixa');
    expect(contadorEmenda(d.emendas[0])).toBe('0/5');
  });
  it('chips: "Fio 1,5 preto · FAS", rabicho com o id da ponta; chip sem decape pede para descascar; com decape enfia na proxima via livre', () => {
    let { e, cx, fios, rab } = octogonal();
    e = etiquetarItem(e, { tipo: 'fio', id: `${fios[0]}@${cx}` }, 'FAS');
    let d = descreverCaixa(e, fase, cx);
    const chips = chipsDaCaixa(d);
    expect(chips).toHaveLength(10);
    expect(chips[0].texto).toBe('Fio 1,5 preto · FAS');
    expect(chips.map((c) => c.texto)).toContain(`Rabicho 1,5 azul · ${rab[1]}/1`);
    expect(chips.map((c) => c.texto)).toContain('Fio 2,5 preto');
    const ponta = `${fios[0]}@${cx}`;
    expect(acaoDoChip(d, 'EM2', ponta)).toMatchObject({ tipo: 'descascar', fio: ponta });
    e = decapar(e, fase, ponta, 11);
    d = descreverCaixa(e, fase, cx);
    const a = acaoDoChip(d, 'EM2', ponta);
    expect(a).toEqual({ tipo: 'ligar', fio: ponta, borne: `em:${cx}:EM2:1` });
    e = ligar(e, fase, a.fio, a.borne);
    // Segunda ponta pelo chip: vai para a via 2 (a 1 ficou ocupada).
    const p2 = `${rab[0]}@${cx}#1`;
    e = decapar(e, fase, p2, 11);
    d = descreverCaixa(e, fase, cx);
    expect(proximaViaLivre(d, 'EM2')).toBe(`em:${cx}:EM2:2`);
    const a2 = acaoDoChip(d, 'EM2', p2);
    e = ligar(e, fase, a2.fio, a2.borne);
    d = descreverCaixa(e, fase, cx);
    expect(contadorEmenda(d.emendas.find((k) => k.id === 'EM2'))).toBe('2/5');
    expect(chipsDaCaixa(d)).toHaveLength(8);
    expect(acaoDoChip(d, 'EM2', ponta).tipo).toBe('aviso'); // ja ligada
  });
  it('foco e filtro: o resto esmaece (as pontas soltas ficam: sao os destinos)', () => {
    let { e, cx, fios } = octogonal();
    e = etiquetarItem(e, { tipo: 'fio', id: `${fios[0]}@${cx}` }, 'FAS');
    const p = `${fios[0]}@${cx}`;
    e = ligar(decapar(e, fase, p, 11), fase, p, `em:${cx}:EM1:1`);
    const d = descreverCaixa(e, fase, cx);
    const f = esmaecidos(d, { foco: 'EM2' });
    expect([...f.emendas].sort()).toEqual(['EM1', 'EM3']);
    expect(f.fios.has(p)).toBe(true); // ligado no EM1
    expect(f.fios.size).toBe(1);
    const ops = filtrosDaCaixa(d).map((o) => o.id);
    expect(ops.slice(0, 2)).toEqual(['todos', 'e:FAS']);
    expect(ops).toContain('c:vermelho');
    const g = esmaecidos(d, { filtro: 'e:FAS' });
    expect(g.fios.has(p)).toBe(false);
    expect(g.fios.size).toBe(9);
    expect(g.emendas.has('EM1')).toBe(false); // tem o FAS
    expect(g.emendas.has('EM2')).toBe(false); // vazia passa
  });
  it('"Guardar na caixa" mantem as ligacoes; "Puxar para fora" volta; a Inspecao avisa so com as emendas fora', () => {
    let { e, cx, fios } = octogonal();
    const p = `${fios[0]}@${cx}`;
    e = ligar(decapar(e, fase, p, 11), fase, p, `em:${cx}:EM1:1`);
    const antes = montagemDe(e).caixas[cx];
    const fora = (k) => inspecionarLivre(k, fase, regras).filter((i) => /emendas fora da caixa/.test(i.texto));
    expect(fora(e)).toHaveLength(1);
    expect(fora(e)[0].tipo).toBe('aviso');
    const g = guardarNaCaixa(e, cx);
    const depois = montagemDe(g).caixas[cx];
    expect(depois.bancada).toBe(false);
    expect(depois.ligacoes).toEqual(antes.ligacoes);
    expect(depois.emendas).toEqual(antes.emendas);
    expect(depois.decapados).toEqual(antes.decapados);
    expect(descreverCaixa(g, fase, cx).bancada).toBe(false);
    expect(botoesDoLugar(descreverCaixa(g, fase, cx)).map((b) => b.id)).toContain('puxar-caixa');
    expect(fora(g)).toHaveLength(0);
    expect(guardarNaCaixa(g, cx)).toBe(g); // ja guardada: igual
    const p2 = puxarParaFora(g, cx);
    expect(montagemDe(p2).caixas[cx].bancada).toBe(true);
    expect(montagemDe(p2).caixas[cx].ligacoes).toEqual(antes.ligacoes);
    expect(fora(p2)).toHaveLength(1);
  });
  it('modulo parafusado guarda tudo (sem aviso); caixa com 1 emenda e poucas pontas fica dentro', () => {
    let e = comQuadro();
    let cx;
    [e, cx] = colocar(e, 'caixa-octogonal', { x: 100, y: 270, z: 60 });
    e = colocarEmenda(e, cx, 'conector', 3);
    expect(descreverCaixa(e, fase, cx).bancada).toBe(false);
    e = colocarEmenda(e, cx, 'conector', 3);
    expect(descreverCaixa(e, fase, cx).bancada).toBe(true);
    const comMod = fixarModulo(colocarModulo(e, cx, { tipo: 'bocal' }), cx);
    expect(descreverCaixa(comMod, fase, cx).bancada).toBe(false);
  });
  it('save: bancada true/false volta igual; valor invalido sai (automatico); a versao nao muda', () => {
    const { e, cx } = octogonal();
    const mem = new Map();
    const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
    expect(salvarLivre(storage, fase.id, guardarNaCaixa(e, cx))).toBe(true);
    expect(carregarLivre(storage, fase.id).estado.montagem.caixas[cx].bancada).toBe(false);
    salvarLivre(storage, fase.id, puxarParaFora(e, cx));
    expect(carregarLivre(storage, fase.id).estado.montagem.caixas[cx].bancada).toBe(true);
    const k = [...mem.keys()][0];
    const s = JSON.parse(mem.get(k));
    s.estado.montagem.caixas[cx].bancada = 'sim';
    mem.set(k, JSON.stringify(s));
    const c = carregarLivre(storage, fase.id).estado.montagem.caixas[cx];
    expect('bancada' in c).toBe(false);
    expect(c.emendas).toHaveLength(3);
    expect(s.versao).toBe(8);
  });
});
