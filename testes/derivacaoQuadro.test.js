// Rodada 32: derivar dentro do quadro. Trilho a mais, bornes com ponte, repartidor, conector de alavanca no fundo,
// quadro de 2 fileiras e caixa de passagem 20x20. O caso do Kauan: a luz social sai do quadro por varios conduites e
// so um fio pode ficar no disjuntor.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import {
  colocarComponente, colocarTrilho, moverTrilho, removerTrilho, validarTrilho, colocarConectorNoQuadro, moverConectorNoQuadro, colocarBarramento, criarEstadoLivre,
  colocarQuadro, energiaLivre, energizar, alternarComponente, circuitosLivres, saidasDoComponente, resolverLivre, catalogoLivre, orcamentoLivre, precoComponente,
  salvarLivre, carregarLivre, faseDoLivre, colocarPente, colocarPonto, tracarEletrodutoLivre,
} from '../src/jogo/livre.js';
import {
  ligar, decapar, desligar, encaixarComponente, moverComponente, organizarTrilho, removerComponente, bornesDoQuadro, pontosDoBloco, gruposDoBloco, trilhosDoQuadro,
  posicaoBorne, capacidadeDoBorne, colocarEmenda, emendasDe, removerEmenda, ocupacaoCaixa, colocarCega,
} from '../src/jogo/montagem.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { planoDeRemocao } from '../src/jogo/remover.js';
import { dadosDoItem, cartaoAjuda } from '../src/jogo/guia.js';
import { descreverQuadro } from '../src/jogo/montagemVista.js';
import { aplicarEventos, nomeDaPeca } from '../src/jogo/danos.js';
import { etiquetarItem, dicaEmenda } from '../src/jogo/etiquetas.js';
import { fase, POS, GERAL_2P, comQuadro, caboDeEntrada, colocar, fio, ligarPonta, rabichoQuadro } from './fixtures/livreDoZero.js';

const C10 = { tipo: 'disjuntor', polos: 1, curva: 'C', correnteA: 10 };
const BORNES = { tipo: 'bornes', pecas: 3, ponte: true, cor: 'cinza' };
const insp = (e) => inspecionarLivre(e, fase, regras).map((i) => i.texto);
const quadroDe = (e) => e.montagem.quadro;
const com = (e, c) => {
  const r = colocarComponente(e, c);
  expect(r.erro).toBeUndefined();
  return [r.estado, r.componenteId];
};

/** Geral Q1, C10 Q2 (alimentado) e 3 lampadas em caixas separadas, cada uma com o conduite dela saindo do quadro. */
function tresLuzes() {
  let e = comQuadro(criarEstadoLivre(fase), 24);
  let g, q;
  [e, g] = com(e, GERAL_2P);
  [e, q] = com(e, C10);
  ({ e } = caboDeEntrada(e, g));
  [e] = rabichoQuadro(e, 'preto', `dj:${g}:out:1`, `dj:${q}:in`);
  const luzes = [];
  [{ x: 60, y: 270, z: 60 }, { x: 100, y: 270, z: 125 }, { x: 150, y: 270, z: 190 }].forEach((pos, k) => {
    let cx, p, f, n;
    [e, cx, p] = colocar(e, 'luz-teto', pos);
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 25);
    [e, f] = fio(e, 'quadro', cx, 1.5, 'preto');
    [e, n] = fio(e, 'quadro', cx, 1.5, 'azul-claro');
    e = ligarPonta(e, `${f}@${cx}`, `mod:${cx}:F`);
    e = ligarPonta(e, `${n}@${cx}`, `mod:${cx}:N`);
    e = ligarPonta(e, `${n}@quadro`, `barra-neutro-B1:${k + 1}`);
    luzes.push({ p, f, n, cx });
  });
  return { e, g, q, luzes };
}
const ligarTodos = (e) => energizar(quadroDe(e).trilho.reduce((x, t) => (t.componente.tipo === 'disjuntor' ? alternarComponente(x, t.componente.id) : x), e), fase, regras);

describe('bornes com ponte no trilho', () => {
  it('1 fio do disjuntor entra na ponte e 3 circuitos de luz saem dela: tudo acende e o disjuntor corta tudo', () => {
    let { e, q, luzes } = tresLuzes();
    let b;
    [e, b] = com(e, BORNES);
    [e] = rabichoQuadro(e, 'preto', `dj:${q}:out`, `dj:${b}:c1`, 1.5);
    luzes.forEach((l, k) => (e = ligarPonta(e, `${l.f}@quadro`, `dj:${b}:${['b1', 'c2', 'b3'][k]}`)));
    expect(quadroDe(e).ligacoes.filter((l) => l.borne === `dj:${q}:out`)).toHaveLength(1);
    const ligado = ligarTodos(e);
    expect(energiaLivre(ligado, fase, regras).luzes.sort()).toEqual(luzes.map((l) => l.p).sort());
    // O circuito do disjuntor inclui os fios que saem dos bornes e o rabicho ate eles.
    const c = circuitosLivres(ligado, fase, regras).find((k) => k.componenteId === q);
    expect(c.pontos.sort()).toEqual(luzes.map((l) => l.p).sort());
    expect(c.secaoMinMm2).toBe(1.5);
    expect(saidasDoComponente(ligado, q).fios).toHaveLength(3);
    expect(saidasDoComponente(ligado, q).jumpers).toHaveLength(1);
    // Desligou o disjuntor: nenhuma acende.
    const off = energizar(alternarComponente(ligado, q), fase, regras);
    expect(energiaLivre(off, fase, regras).luzes).toEqual([]);
    // Os bornes nao tem liga/desliga.
    expect(energiaLivre(ligado, fase, regras).componentes[b]).toBeUndefined();
    expect(alternarComponente(ligado, b)).toBe(ligado);
    const textos = insp(ligado);
    expect(textos.some((t) => /não chega fio de nenhum disjuntor/.test(t))).toBe(false);
    expect(textos.some((t) => t.includes(`${b}`) && /alimentação|fino|juntas/.test(t))).toBe(false);
    expect(textos.some((t) => /papel de neutro|leva fase/.test(t))).toBe(false);
  });

  it('sem ponte, cada borne so liga o de cima com o de baixo', () => {
    let { e, q, luzes } = tresLuzes();
    let b;
    [e, b] = com(e, { ...BORNES, ponte: false });
    [e] = rabichoQuadro(e, 'preto', `dj:${q}:out`, `dj:${b}:c1`, 1.5);
    luzes.forEach((l, k) => (e = ligarPonta(e, `${l.f}@quadro`, `dj:${b}:b${k + 1}`)));
    expect(energiaLivre(ligarTodos(e), fase, regras).luzes).toEqual([luzes[0].p]);
    expect(gruposDoBloco({ tipo: 'bornes', pecas: 3, ponte: false })).toEqual([['c1', 'b1'], ['c2', 'b2'], ['c3', 'b3']]);
  });

  it('um fio por ponto; bornes azuis servem para o neutro sem reclamar da cor', () => {
    let { e, q, luzes } = tresLuzes();
    let b, a;
    [e, b] = com(e, BORNES);
    [e, a] = com(e, { ...BORNES, cor: 'azul' });
    expect(capacidadeDoBorne(e, `dj:${b}:c1`)).toBe(1);
    e = ligarPonta(e, `${luzes[0].f}@quadro`, `dj:${b}:c2`);
    const cheio = ligar(decapar(e, fase, `${luzes[1].f}@quadro`, 11), fase, `${luzes[1].f}@quadro`, `dj:${b}:c2`);
    expect(quadroDe(cheio).ligacoes.filter((l) => l.borne === `dj:${b}:c2`)).toHaveLength(1);
    [e] = rabichoQuadro(e, 'preto', `dj:${q}:out`, `dj:${b}:c1`, 1.5);
    e = ligarPonta(e, `${luzes[1].f}@quadro`, `dj:${b}:c3`);
    e = ligarPonta(e, `${luzes[2].f}@quadro`, `dj:${b}:b3`);
    // Um neutro so na barra: os 3 das luzes vao nos bornes azuis.
    luzes.forEach((l, k) => (e = ligarPonta(e, `${l.n}@quadro`, `dj:${a}:b${k + 1}`)));
    [e] = rabichoQuadro(e, 'azul-claro', `dj:${a}:c1`, 'barra-neutro-B1:1', 1.5);
    const on = ligarTodos(e);
    expect(energiaLivre(on, fase, regras).luzes).toHaveLength(3);
    expect(insp(on).some((t) => /papel de neutro|leva fase/.test(t))).toBe(false);
  });

  it('dois disjuntores na mesma derivacao: a Inspecao acusa', () => {
    let { e, g, q, luzes } = tresLuzes();
    let b, q2;
    [e, q2] = com(e, C10);
    [e, b] = com(e, BORNES);
    [e] = rabichoQuadro(e, 'preto', `dj:${g}:out:1`, `dj:${q2}:in`);
    [e] = rabichoQuadro(e, 'preto', `dj:${q}:out`, `dj:${b}:c1`, 1.5);
    [e] = rabichoQuadro(e, 'preto', `dj:${q2}:out`, `dj:${b}:c2`, 1.5);
    e = ligarPonta(e, `${luzes[0].f}@quadro`, `dj:${b}:b1`);
    expect(insp(e).some((t) => t.includes(`as saídas do ${q} e do ${q2} estão juntas`))).toBe(true);
  });

  it('bornes sem alimentacao e fio fino no repartidor aparecem na Inspecao', () => {
    let { e, q, luzes } = tresLuzes();
    let b, r;
    [e, b] = com(e, BORNES);
    e = ligarPonta(e, `${luzes[0].f}@quadro`, `dj:${b}:b1`);
    expect(insp(e).some((t) => t.includes(`os bornes ${b} não recebem alimentação`))).toBe(true);
    [e, r] = com(e, { tipo: 'repartidor' });
    [e] = rabichoQuadro(e, 'preto', `dj:${q}:out`, `dj:${r}:e`, 6);
    e = ligarPonta(e, `${luzes[1].f}@quadro`, `dj:${r}:s1`);
    expect(insp(e).some((t) => /1,5 mm²\) é fino demais para o repartidor/.test(t))).toBe(true);
  });

  it('repartidor leva a fase do geral a varios disjuntores (e o geral continua o geral)', () => {
    let { e, g } = tresLuzes();
    let r, q2, q3;
    [e, q2] = com(e, C10);
    [e, q3] = com(e, C10);
    [e, r] = com(e, { tipo: 'repartidor' });
    [e] = rabichoQuadro(e, 'preto', `dj:${g}:out:1`, `dj:${r}:e`, 10);
    [e] = rabichoQuadro(e, 'preto', `dj:${r}:s3`, `dj:${q2}:in`, 10);
    [e] = rabichoQuadro(e, 'preto', `dj:${r}:s4`, `dj:${q3}:in`, 10);
    const on = ligarTodos(e);
    const nos = resolverLivre(on, fase, regras).nos;
    for (const id of [q2, q3]) expect(Math.abs(nos[`dj:${id}:in`])).toBeGreaterThan(200);
    expect(insp(on).some((t) => t.includes(`${q2} e ${q3} sem fase`) || t.includes(`${q2} sem fase`))).toBe(false);
    expect(circuitosLivres(on, fase, regras).some((c) => c.componenteId === g)).toBe(false); // so ligacao do quadro
  });
});

describe('conector de alavanca dentro do quadro', () => {
  it('2 conectores de 5 vias ligados por um rabicho: 1 fio no disjuntor e todas as luzes acendem', () => {
    let { e, q, luzes } = tresLuzes();
    let a = colocarConectorNoQuadro(e, 5, { x: 250, y: -200 });
    expect(a.erro).toBeUndefined();
    e = a.estado;
    a = colocarConectorNoQuadro(e, 5, { x: 330, y: -200 });
    expect(a.erro).toBeUndefined();
    e = a.estado;
    expect(emendasDe(e, 'quadro').map((k) => k.id)).toEqual(['EM1', 'EM2']);
    [e] = rabichoQuadro(e, 'preto', `dj:${q}:out`, 'em:quadro:EM1:1', 1.5);
    [e] = rabichoQuadro(e, 'preto', 'em:quadro:EM1:2', 'em:quadro:EM2:1', 1.5);
    e = ligarPonta(e, `${luzes[0].f}@quadro`, 'em:quadro:EM1:3');
    e = ligarPonta(e, `${luzes[1].f}@quadro`, 'em:quadro:EM2:2');
    e = ligarPonta(e, `${luzes[2].f}@quadro`, 'em:quadro:EM2:3');
    const on = ligarTodos(e);
    expect(energiaLivre(on, fase, regras).luzes).toHaveLength(3);
    expect(circuitosLivres(on, fase, regras).find((c) => c.componenteId === q).pontos).toHaveLength(3);
    // Alavanca aberta: esquenta (a mesma regra das caixas) e nao fala de chave de fenda.
    const l = quadroDe(on).ligacoes.find((k) => k.borne === 'em:quadro:EM2:2');
    const aberta = ligar(desligar(on, l.fio), fase, l.fio, l.borne);
    const t = insp(aberta);
    expect(t.some((k) => /Quadro: conector 5 vias com alavanca aberta/.test(k))).toBe(true);
    expect(t.some((k) => /em:quadro/.test(k))).toBe(false);
    // Etiqueta, dica, remocao e descricao para o 3D.
    const et = etiquetarItem(on, { tipo: 'emenda', id: 'quadro/EM1' }, 'luz');
    expect(dicaEmenda(et, 'quadro/EM1', regras)).toBe('Conector 5 vias · LUZ + 3 fios');
    expect(descreverQuadro(et, faseDoLivre(fase, et)).emendas[0]).toMatchObject({ id: 'EM1', vias: 5, fios: 3, etiqueta: 'LUZ', pos: { x: 250, y: -200 } });
    const plano = planoDeRemocao(on, { tipo: 'emenda', id: 'quadro/EM1' });
    expect(plano.fica).toMatch(/no quadro/);
    expect(emendasDe(plano.aplicar(on), 'quadro').map((k) => k.id)).toEqual(['EM2']);
    expect(quadroDe(removerEmenda(on, 'quadro', 'EM1')).ligacoes.some((k) => k.borne.startsWith('em:quadro:EM1'))).toBe(false);
  });

  it('nao encosta em trilho, barramento nem em outro conector, e muda de lugar com os fios', () => {
    let e = comQuadro(criarEstadoLivre(fase), 24);
    expect(colocarConectorNoQuadro(e, 5, { x: 200, y: 20 }).erro).toMatch(/trilho dos disjuntores/);
    expect(colocarConectorNoQuadro(e, 5, { x: 64, y: -115 }).erro).toMatch(/barramento B1/);
    expect(colocarConectorNoQuadro(e, 4, { x: 250, y: -200 }).erro).toMatch(/desconhecido/);
    e = colocarConectorNoQuadro(e, 5, { x: 250, y: -200 }).estado;
    expect(colocarConectorNoQuadro(e, 3, { x: 260, y: -195 }).erro).toMatch(/conector EM1/);
    expect(colocarBarramento(e, { tipo: 'neutro', furos: 8 }, { x: 250, y: -205 }).erro).toMatch(/conector EM1/);
    const m = moverConectorNoQuadro(e, 'EM1', { x: 303, y: -198 });
    expect(m.erro).toBeUndefined();
    expect(emendasDe(m.estado, 'quadro')[0].pos).toEqual({ x: 305, y: -200 });
  });
});

describe('mais trilhos no quadro', () => {
  it('trilho curto embaixo das barras: so recebe bornes; o conjunto de bornes vai para ele sozinho', () => {
    let e = comQuadro(criarEstadoLivre(fase), 24); // barras em -110 e -140
    const r = colocarTrilho(e, { curto: true }, { x: 200, y: -200 });
    expect(r.erro).toBeUndefined();
    e = r.estado;
    expect(trilhosDoQuadro(quadroDe(e))[1]).toMatchObject({ id: 'DIN1', n: 1, modulos: 6, curto: true, y: -200 });
    expect(encaixarComponente(e, C10, 100)).toBe(e); // disjuntor nao cabe no curto
    expect(colocarCega(e, 100)).toBe(e);
    let b;
    [e, b] = com(e, BORNES);
    expect(quadroDe(e).trilho[0]).toMatchObject({ posicao: 100, componente: { id: b } });
    const t = trilhosDoQuadro(quadroDe(e))[1];
    expect(posicaoBorne(e, `dj:${b}:c1`)).toEqual({ x: t.x + 5, y: -176 });
    // Trilho com peca nao sai; vazio, sai.
    expect(removerTrilho(e, 'DIN1').erro).toMatch(/Tire antes a peça/);
    expect(planoDeRemocao(e, { tipo: 'trilho', id: 'DIN1' })).toBeNull();
    e = removerComponente(e, b);
    expect(removerTrilho(e, 'DIN1').estado.montagem.quadro.trilhos).toEqual([]);
    expect(planoDeRemocao(e, { tipo: 'trilho', id: 'DIN1' })).not.toBeNull();
  });

  it('trilho inteiro no quadro de 24: cabe embaixo do de fabrica (as barras vao para cima) e recebe disjuntor, DR e pente', () => {
    let e = comQuadro(criarEstadoLivre(fase), 24, { barramentos: false });
    expect(validarTrilho(e, { curto: false }, { x: 0, y: -100 })).toMatch(/Encosta no trilho dos disjuntores/);
    expect(validarTrilho(e, { curto: false }, { x: 0, y: -230 })).toMatch(/espaço em cima e embaixo/);
    e = colocarTrilho(e, { curto: false }, { x: 0, y: -165 }).estado;
    for (const [tipo, x, y] of [['neutro', 100, 75], ['terra', 100, 105]]) {
      const b = colocarBarramento(e, { tipo, furos: 12 }, { x, y });
      expect(b.erro).toBeUndefined();
      e = b.estado;
    }
    e = encaixarComponente(e, C10, 100);
    e = encaixarComponente(e, C10, 101);
    expect(encaixarComponente(e, GERAL_2P, 123)).toBe(e); // passa da ponta
    expect(quadroDe(e).trilho.map((t) => t.posicao)).toEqual([100, 101]);
    expect(posicaoBorne(e, 'dj:Q1:in')).toEqual({ x: 9, y: -125 });
    const p = colocarPente(e, { fases: 1, polos: 2 }, 100);
    expect(p.erro).toBeUndefined();
    expect(colocarPente(e, { fases: 1, polos: 4 }, 22).erro).toMatch(/não cabe/);
    // Muda um disjuntor de trilho: os bornes vao junto.
    const m = moverComponente(e, 'Q2', 5);
    expect(posicaoBorne(m, 'dj:Q2:in')).toEqual({ x: 99, y: 40 });
    // Organizar junta cada trilho separado.
    const o = organizarTrilho(moverComponente(m, 'Q1', 110));
    expect(quadroDe(o).trilho.map((t) => [t.componente.id, t.posicao])).toEqual([['Q1', 100], ['Q2', 0]]);
    // Mover o trilho leva as pecas.
    const mv = moverTrilho(e, 'DIN1', { x: 0, y: -175 });
    expect(posicaoBorne(mv.estado, 'dj:Q1:in')).toEqual({ x: 9, y: -135 });
  });

  it('quadro de 36 e 48 modulos: 2 fileiras; o trilho de baixo vem com ele e nao sai', () => {
    for (const [n, f] of [[36, 18], [48, 24]]) {
      const r = colocarQuadro(criarEstadoLivre(fase), fase, regras, n, POS.quadro);
      expect(r.erro).toBeUndefined();
      const ts = trilhosDoQuadro(quadroDe(r.estado));
      expect(ts.map((t) => t.modulos)).toEqual([f, f]);
      expect(removerTrilho(r.estado, 'DIN1').erro).toMatch(/veio com o quadro/);
      let e = r.estado;
      for (let k = 0; k < n; k++) [e] = com(e, C10);
      expect(colocarComponente(e, C10).erro).toMatch(new RegExp(`cheio \\(${n} módulos`));
      // Sobra lugar para as barras embaixo.
      expect(colocarBarramento(r.estado, { tipo: 'neutro', furos: 16 }, { x: 120, y: -250 }).erro).toBeUndefined();
      const g = faseDoLivre(fase, r.estado).geometria.quadro;
      expect(g).toMatchObject({ modulos: n, porFileira: f, trilhos: [{ id: 'DIN1', fixo: true }] });
    }
  });
});

describe('catalogo, preco, save, ajuda e caixa de passagem', () => {
  it('tudo tem preco no Material e entra no orcamento', () => {
    const cat = catalogoLivre(regras);
    for (const id of ['quadro:36', 'quadro:48', 'trilho:inteiro', 'trilho:curto', 'bornes:cinza:3', 'bornes:cinza:5', 'bornes:azul:3', 'bornes:azul:5', 'bornes:passagem:3', 'repartidor', 'barramento:neutro:16', 'barramento:terra:16', 'ponto:caixa-20x20']) expect(cat.find((i) => i.id === id)?.preco, id).toBeGreaterThan(0);
    let e = comQuadro(criarEstadoLivre(fase), 24);
    const antes = orcamentoLivre(e, fase, regras).quadro;
    e = colocarTrilho(e, { curto: true }, { x: 200, y: -200 }).estado;
    [e] = com(e, BORNES);
    e = colocarConectorNoQuadro(e, 3, { x: 400, y: -200 }).estado;
    const P = regras.livre.precos;
    expect(orcamentoLivre(e, fase, regras).quadro).toBeCloseTo(antes + P.trilho.curto + precoComponente(BORNES, regras) + P.conector[3], 2);
  });

  it('save volta igual; peca com forma errada sai', () => {
    let e = comQuadro(criarEstadoLivre(fase), 24);
    e = colocarTrilho(e, { curto: true }, { x: 200, y: -200 }).estado;
    [e] = com(e, BORNES);
    e = colocarConectorNoQuadro(e, 3, { x: 400, y: -200 }).estado;
    const mem = new Map();
    const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
    salvarLivre(st, 'casa', e);
    expect(carregarLivre(st, 'casa').estado.montagem.quadro).toEqual(quadroDe(e));
    const s = JSON.parse([...mem.values()][0]);
    s.estado.montagem.quadro.trilhos.push({ id: 'DINx', n: 2 });
    s.estado.montagem.quadro.emendas.push({ id: 'EM9', tipo: 'torcida' });
    mem.set([...mem.keys()][0], JSON.stringify(s));
    const q = carregarLivre(st, 'casa').estado.montagem.quadro;
    expect([q.trilhos.length, q.emendas.length]).toEqual([1, 1]);
  });

  it('ajuda (H) e etiqueta dos bornes', () => {
    let e = comQuadro(criarEstadoLivre(fase), 24);
    let b;
    [e, b] = com(e, BORNES);
    const d = dadosDoItem(e, fase, regras, { tipo: 'componente', id: b });
    expect(cartaoAjuda(regras, d).titulo).toMatch(/3 bornes com ponte/);
    expect(cartaoAjuda(regras, dadosDoItem(e, fase, regras, { tipo: 'borne', id: `dj:${b}:c1` })).linhas[0]).toMatch(/6 pontos/);
    expect(quadroDe(etiquetarItem(e, { tipo: 'componente', id: b }, 'luz social')).etiquetas[b]).toBe('LUZ SOCIAL');
  });

  it('todos os pontos dos blocos tem borne no quadro e nenhum fica em cima do outro', () => {
    for (const c of [BORNES, { ...BORNES, pecas: 5 }, { tipo: 'repartidor' }]) {
      const ps = pontosDoBloco(c);
      expect(new Set(ps.map((p) => `${p.x}|${p.y}`)).size).toBe(ps.length);
      expect(new Set(gruposDoBloco(c).flat())).toEqual(new Set(ps.map((p) => p.nome)));
      let e = comQuadro(criarEstadoLivre(fase), 12);
      let b;
      [e, b] = com(e, c);
      expect(bornesDoQuadro(e).filter((k) => k.componenteId === b)).toHaveLength(ps.length);
    }
  });

  it('caixa de passagem 20x20: 12 emendas e muito mais fios que a 4x4', () => {
    let e = comQuadro(criarEstadoLivre(fase), 12);
    const r = colocarPonto(e, fase, 'caixa-20x20', { x: 200, y: 150, z: 170 });
    expect(r.erro).toBeUndefined();
    e = r.estado;
    const cx = `cx-${r.pontoId}`;
    for (let k = 0; k < 14; k++) e = colocarEmenda(e, cx, 'conector', 5);
    expect(emendasDe(e, cx)).toHaveLength(12);
    expect(ocupacaoCaixa(e, fase, cx, regras).limite).toBeGreaterThan(40);
    expect(colocarPonto(e, fase, 'tomada-10', null, { caixaId: cx }).erro).toMatch(/só de passagem/);
  });

  it('caixa 20x20 acima do quadro: do quadro sai uma fase e um neutro, e a derivacao fica na caixa', () => {
    let e = comQuadro(criarEstadoLivre(fase), 12);
    let g, q, cx, f, n;
    [e, g] = com(e, GERAL_2P);
    [e, q] = com(e, C10);
    ({ e } = caboDeEntrada(e, g));
    [e] = rabichoQuadro(e, 'preto', `dj:${g}:out:1`, `dj:${q}:in`);
    expect(colocarPonto(e, fase, 'caixa-20x20', { x: 120, y: 175, z: 365 }).erro).toMatch(/perto do quadro/);
    [e, cx] = colocar(e, 'caixa-20x20', { x: 120, y: 205, z: 365 }); // o quadro vai de 130 a 170 cm
    expect(colocarPonto(e, fase, 'caixa-4x2', { x: 134, y: 205, z: 365 }).erro).toMatch(/Já tem uma caixa/);
    e = tracarEletrodutoLivre(e, fase, 'QD', [], cx, 32);
    [e, f] = fio(e, 'quadro', cx, 1.5, 'preto');
    [e, n] = fio(e, 'quadro', cx, 1.5, 'azul-claro');
    e = ligarPonta(e, `${f}@quadro`, `dj:${q}:out`);
    e = ligarPonta(e, `${n}@quadro`, 'barra-neutro-B1:1');
    e = colocarEmenda(colocarEmenda(e, cx, 'conector', 5), cx, 'conector', 5);
    e = ligarPonta(e, `${f}@${cx}`, `em:${cx}:EM1:1`);
    e = ligarPonta(e, `${n}@${cx}`, `em:${cx}:EM2:1`);
    const luzes = [{ x: 60, y: 270, z: 60 }, { x: 100, y: 270, z: 125 }, { x: 150, y: 270, z: 190 }].map((pos, k) => {
      let l, p, a, b;
      [e, l, p] = colocar(e, 'luz-teto', pos);
      e = tracarEletrodutoLivre(e, fase, cx, [], l, 25);
      [e, a] = fio(e, cx, l, 1.5, 'preto');
      [e, b] = fio(e, cx, l, 1.5, 'azul-claro');
      e = ligarPonta(e, `${a}@${cx}`, `em:${cx}:EM1:${k + 2}`);
      e = ligarPonta(e, `${b}@${cx}`, `em:${cx}:EM2:${k + 2}`);
      e = ligarPonta(e, `${a}@${l}`, `mod:${l}:F`);
      e = ligarPonta(e, `${b}@${l}`, `mod:${l}:N`);
      return p;
    });
    const on = ligarTodos(e);
    expect(energiaLivre(on, fase, regras).luzes.sort()).toEqual(luzes.sort());
    expect(on.livre.fios.filter((k) => !k.rabicho && (k.de === 'quadro' || k.ate === 'quadro') && k.secaoMm2 === 1.5)).toHaveLength(2);
    expect(insp(on).some((t) => /caixa cheia/.test(t))).toBe(false);
  });

  it('borne queimado: o dano e do ponto, nao vira disjuntor danificado, e os outros pontos continuam', () => {
    let { e, q, luzes } = tresLuzes();
    let b;
    [e, b] = com(e, BORNES);
    [e] = rabichoQuadro(e, 'preto', `dj:${q}:out`, `dj:${b}:c1`, 1.5);
    luzes.forEach((l, k) => (e = ligarPonta(e, `${l.f}@quadro`, `dj:${b}:b${k + 1}`)));
    e = aplicarEventos(ligarTodos(e), [{ tipo: 'borne-queimado', alvo: `dj:${b}:b2`, causa: 'mau-contato', dados: { tempC: 300, correnteA: 2 } }], fase, regras);
    expect(e.livre.danos[b]).toMatchObject({ tipo: 'borne-queimado', dados: { bornes: [`dj:${b}:b2`] } });
    expect(nomeDaPeca(e, b, regras)).toBe(`Bornes ${b}`);
    expect(energiaLivre(e, fase, regras).luzes.sort()).toEqual([luzes[0].p, luzes[2].p].sort());
  });
});
