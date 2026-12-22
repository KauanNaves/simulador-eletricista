// Rodada 23: aparelhos nas tomadas do Livre (src/jogo/aparelhos.js): arsenal, plugue 10/20 A, tomada dupla,
// benjamim, ligar/desligar, menu (categoria, busca, recentes) e saves antigos.
import { describe, it, expect } from 'vitest';
import { Resvg } from '@resvg/resvg-js';
import regras from '../regras/regras.json';
import { colocarPonto, colocarComponente, tracarEletrodutoLivre, alternarComponente, energizar, energiaLivre, resolverLivre, removerPontoLivre, salvarLivre, carregarLivre } from '../src/jogo/livre.js';
import { plugarAparelho, tirarAparelho, ligarAparelho, aparelhoDaTomada, correnteNominal, itensDoMenu, tomadasDoModulo } from '../src/jogo/aparelhos.js';
import { avancarFisica } from '../src/jogo/fisica.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { iconeAparelho } from '../src/ui/iconesAparelhos.js';
import { FORMAS_3D, lugaresNaParede, espacoNaParede } from '../src/cena/aparelhos3d.js';
import { fase, fio, ligarPonta, montarLuz, ligarTudo, rabichoQuadro } from './fixtures/livreDoZero.js';

const A = regras.livre.aparelhos;
/** Casa 220 V com a tomada (dupla ou nao) ligada nas duas partes, num disjuntor C20 ou C32. */
function casaCom(chave, correnteA = 20) {
  let { e, q } = montarLuz();
  const r = colocarPonto(e, fase, chave, { x: 200, y: 120, z: 170 });
  e = r.estado;
  const cx = `cx-${r.pontoId}`;
  const mod = e.montagem.caixas[cx].modulo;
  let dj;
  ({ estado: e, componenteId: dj } = colocarComponente(e, { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA }));
  [e] = rabichoQuadro(e, 'preto', `dj:${q}:in`, `dj:${dj}:in`);
  e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 25);
  tomadasDoModulo(r.pontoId, mod).forEach((t, i) => {
    let f, n;
    [e, f] = fio(e, 'quadro', cx, 2.5, 'preto');
    [e, n] = fio(e, 'quadro', cx, 2.5, 'azul-claro');
    e = ligarPonta(ligarPonta(e, `${f}@quadro`, `dj:${dj}:out`), `${n}@quadro`, `barra-neutro-B1:${2 + i}`);
    e = ligarPonta(ligarPonta(e, `${f}@${cx}`, `mod:${cx}:${t.F}`), `${n}@${cx}`, `mod:${cx}:${t.N}`);
  });
  e = energizar(alternarComponente(ligarTudo(e), dj), fase, regras);
  return { e, p: r.pontoId, cx, dj };
}
const por = (e, chave, id) => {
  const r = plugarAparelho(e, chave, id, regras);
  expect(r.erro).toBeUndefined();
  return energizar(r.estado, fase, regras);
};
const cargas = (e) => resolverLivre(e, fase, regras).cargas;
const toms = (e, p) => energiaLivre(e, fase, regras).tomadas[p];

describe('arsenal', () => {
  it('25 a 32 aparelhos com dados plausiveis; o plugue aguenta a corrente nominal; os 5 ids antigos continuam', () => {
    expect(A.lista.length).toBeGreaterThanOrEqual(25);
    expect(A.lista.length).toBeLessThanOrEqual(32);
    expect(new Set(A.lista.map((a) => a.id)).size).toBe(A.lista.length);
    for (const id of A.rodizio) expect(A.lista.some((a) => a.id === id)).toBe(true);
    for (const a of A.lista) {
      expect(A.categorias.some((c) => c.id === a.categoria), a.id).toBe(true);
      expect([127, 220, 'bivolt'], a.id).toContain(a.tensaoV);
      expect([10, 20], a.id).toContain(a.plugue);
      expect(a.fp > 0 && a.fp <= 1, a.id).toBe(true);
      expect(['resistivo', 'motor', 'eletronico'], a.id).toContain(a.classe);
      expect(correnteNominal(a), a.id).toBeLessThanOrEqual(a.plugue);
      if (a.classe === 'motor') expect(a.partida.fator, a.id).toBeGreaterThan(1);
      expect(a.preco).toBeGreaterThan(0);
    }
  });
  it('cada aparelho tem o seu icone SVG valido', () => {
    const vistos = new Set();
    for (const a of [...A.lista, ...A.adaptadores]) {
      const svg = iconeAparelho(a.id, 't');
      expect(new Resvg(svg, { fitTo: { mode: 'width', value: 32 }, font: { loadSystemFonts: false } }).render().pixels.some((v) => v > 0), a.id).toBe(true);
      expect(vistos.has(svg), a.id).toBe(false);
      vistos.add(svg);
    }
    expect(vistos.has(iconeAparelho('generico', 't'))).toBe(false);
  });
  it('menu: categoria, busca sem acento, recentes primeiro e benjamim so na tomada da parede', () => {
    expect(itensDoMenu(regras, { fornecimento: 'bi127', busca: 'maquina' }).map((a) => a.id)).toEqual(['lavadora']);
    expect(itensDoMenu(regras, { fornecimento: 'bi127', categoria: 'banheiro' }).every((a) => a.categoria === 'banheiro')).toBe(true);
    const r = itensDoMenu(regras, { fornecimento: 'bi127', recentes: ['serra', 'tv'] });
    expect(r.slice(0, 3).map((a) => a.id)).toEqual(['serra', 'tv', 'geladeira']);
    expect(r.some((a) => a.adaptador)).toBe(false);
    expect(itensDoMenu(regras, { fornecimento: 'bi127', adaptadores: true }).filter((a) => a.adaptador).length).toBe(2);
    expect(itensDoMenu(regras, { fornecimento: 'mono220' }).find((a) => a.id === 'geladeira').tensaoV).toBe(220);
  });
});

describe('plugar, ligar e tirar', () => {
  it('plugue de 20 A nao entra na tomada de 10 A (nem no benjamim); na de 20 A entra', () => {
    const dez = casaCom('tomada-10');
    const r = plugarAparelho(dez.e, dez.p, 'secador', regras);
    expect(r.erro).toMatch(/plugue de 20 A .* não entra na tomada de 10 A/);
    expect(r.estado).toBe(dez.e);
    const vinte = casaCom('tomada-20');
    expect(toms(por(vinte.e, vinte.p, 'secador'), vinte.p).ligada).toBe(true);
    const comT = por(vinte.e, vinte.p, 'benjamim');
    expect(plugarAparelho(comT, `${vinte.p}/1`, 'secador', regras).erro).toMatch(/10 A do benjamim/);
    expect(plugarAparelho(comT, `${vinte.p}/4`, 'tv', regras).erro).toBeTruthy();
    expect(plugarAparelho(comT, `${vinte.p}/1`, 'extensao', regras).erro).toBeTruthy();
  });
  it('desligar no botao tira a carga e mantem na tomada; tirar esvazia', () => {
    const { e, p } = casaCom('tomada-10');
    const on = por(e, p, 'geladeira');
    expect(cargas(on)[`carga:${p}`].ligada).toBe(true);
    const off = ligarAparelho(on, p, false);
    expect(cargas(off)[`carga:${p}`]).toBeUndefined();
    expect(toms(off, p)).toMatchObject({ aparelho: true, ligada: false, aparelhoId: 'geladeira' });
    expect(cargas(ligarAparelho(off, p, true))[`carga:${p}`].ligada).toBe(true);
    const fora = tirarAparelho(off, p);
    expect(aparelhoDaTomada(fora, p, regras)).toBeNull();
    expect(fora.livre.energia.desligados).toEqual({});
  });
  it('tomada dupla: um aparelho em cada; remover o ponto limpa as duas', () => {
    const { e, p } = casaCom('tomada-dupla');
    const x = por(por(e, p, 'tv'), `${p}#2`, 'ferro');
    expect(cargas(x)[`carga:${p}`].ligada && cargas(x)[`carga:${p}#2`].ligada).toBe(true);
    expect(toms(x, p).itens.map((t) => t.aparelho.id)).toEqual(['tv', 'ferro']);
    expect(removerPontoLivre(x, p).livre.energia.aparelhos).toEqual({});
  });
  it('conjunto interruptor + tomada aceita aparelho e o interruptor continua', () => {
    const { e, p } = casaCom('interruptor-tomada');
    const x = por(e, p, 'roteador');
    expect(toms(x, p).ligada).toBe(true);
    expect(energiaLivre(x, fase, regras).interruptores[p]).toBe(false);
  });
  it('benjamim: soma os aparelhos, avisa acima de 10 A e desarma o disjuntor na sobrecarga', () => {
    const { e, p, dj } = casaCom('tomada-10');
    let x = por(e, p, 'benjamim');
    expect(cargas(x)[`carga:${p}`]).toBeUndefined();
    x = por(por(x, `${p}/1`, 'ferro'), `${p}/2`, 'micro-ondas');
    expect(energiaLivre(x, fase, regras).avisos.some((a) => a.chave === p)).toBe(false);
    x = por(x, `${p}/3`, 'chaleira');
    x = avancarFisica(x, 0.5, regras, fase).estado; // passa a partida do micro-ondas
    const en = energiaLivre(x, fase, regras);
    expect(en.tomadas[p].itens[0].correnteA).toBeGreaterThan(10);
    expect(en.avisos.some((a) => a.tipo === 'aquecimento' && /Benjamim.*aguenta 10 A/.test(a.texto))).toBe(true);
    expect(inspecionarLivre(x, fase, regras).some((i) => /Benjamim/.test(i.texto))).toBe(true);
    expect(x.livre.energia.componentes[dj]).toBe('ligado');
    const c10 = casaCom('tomada-10', 10);
    let y = por(por(por(por(c10.e, c10.p, 'benjamim'), `${c10.p}/1`, 'ferro'), `${c10.p}/2`, 'micro-ondas'), `${c10.p}/3`, 'chaleira');
    // Rodada 23: ~15 A num C10 levam alguns minutos reais (segundos de jogo) para desarmar.
    expect(y.livre.energia.componentes[c10.dj]).toBe('ligado');
    y = avancarFisica(y, 15, regras, fase).estado;
    expect(y.livre.energia.componentes[c10.dj]).toBe('desarmado');
    y = tirarAparelho(y, c10.p);
    expect(y.livre.energia.aparelhos).toEqual({});
  });
  it('save: vai e volta igual; save antigo (so o id, ou true) abre', () => {
    const { e, p } = casaCom('tomada-dupla');
    const x = ligarAparelho(por(por(e, p, 'tv'), `${p}#2`, 'ferro'), p, false);
    const m = new Map();
    const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
    salvarLivre(st, fase.id, x);
    const volta = carregarLivre(st, fase.id).estado;
    expect(volta.livre.energia.aparelhos).toEqual({ [p]: 'tv', [`${p}#2`]: 'ferro' });
    expect(toms(volta, p).itens[0].aparelho.botao).toBe(false);
    const { desligados: _d, ...energia } = x.livre.energia;
    salvarLivre(st, fase.id, { ...x, livre: { ...x.livre, energia: { ...energia, aparelhos: { [p]: true } } } });
    const velho = carregarLivre(st, fase.id).estado;
    expect(toms(velho, p)).toMatchObject({ aparelho: true, aparelhoId: 'generico', potenciaW: 600, ligada: true });
  });
});

describe('no comodo (3D)', () => {
  it('todo aparelho do catalogo tem forma propria', () => {
    for (const a of A.lista) expect(FORMAS_3D, a.id).toContain(a.id);
  });
  it('fica ao lado da tomada, sem cobrir nem sair do comodo; sem espaco, encosta no canto', () => {
    const [g, t] = lugaresNaParede([60, 40], { mais: 200, menos: 100 });
    expect(g - 30).toBeGreaterThanOrEqual(12);
    expect(t + 20).toBeLessThanOrEqual(-12); // o outro lado e mais perto que passar da geladeira
    const [longe] = lugaresNaParede([60], { mais: 200, menos: 40 }, [[20, 70]]);
    expect(longe - 30).toBeGreaterThanOrEqual(70); // pula o que ja ocupa a parede
    const [c] = lugaresNaParede([104], { mais: 80, menos: 60 });
    expect(c + 52).toBeLessThanOrEqual(80);
  });
  it('o espaco segue pelos retangulos do mesmo comodo e para no fim dele', () => {
    const areas = [{ comodo: 'sala', x: 0, z: 0, larguraCm: 300, profundidadeCm: 100 }, { comodo: 'sala', x: 0, z: 100, larguraCm: 300, profundidadeCm: 80 }, { comodo: 'outro', x: 0, z: 180, larguraCm: 300, profundidadeCm: 80 }];
    const p = { posicao: { x: 0, y: 30, z: 60 }, normal: { x: 1, y: 0, z: 0 } };
    expect(espacoNaParede({ geometria: { areas } }, p, { x: 0, z: 1 })).toBe(120);
    expect(espacoNaParede({ geometria: { areas } }, p, { x: 0, z: -1 })).toBe(60);
  });
});
