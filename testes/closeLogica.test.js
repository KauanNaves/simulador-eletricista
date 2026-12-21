// Close da montagem (etapas 7 e 8): regras puras da UI (src/ui/closeLogica.js) e a descricao do lugar
// (src/jogo/montagemVista.js). Inclui o banheiro inteiro montado so pelo caminho toque -> acao (sem exemplo).
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import fase from '../fases/banheiro.json';
import { criarEstado, irParaEtapa, concluirEtapa, etapaAtual } from '../src/jogo/estado.js';
import { montarExemploCompleto } from '../src/jogo/exemplo.js';
import {
  colocarModulo, decapar, ligar, desligar, apertar, fixarModulo, encaixarEspelho, encaixarComponente, etiquetar, fecharTampa,
  caixasComFios, QUADRO,
} from '../src/jogo/montagem.js';
import { resultadoDoTeste } from '../src/jogo/teste.js';
import {
  FERRAMENTAS, inventarioModulos, inventarioQuadro, escolherAlvo, acaoDoToque, gestoDoPressionar, mmDoDecape, avaliarDecape,
  encaixeNoTrilho, ocupacaoTrilho, descreverCaixa, descreverQuadro, textoEtiqueta, opcoesEtiqueta, dicaCaixa, dicaQuadro,
  empilhar, areaLivre, botoesDoLugar, motivoNaoFixar, rotuloBorne, larguraComponente, TEMPO_APERTO_S, TOQUE_MAX_S,
} from '../src/ui/closeLogica.js';

const base = () => irParaEtapa(montarExemploCompleto(criarEstado(fase), fase), 'modulos');

describe('inventario do close (catalogo com preco)', () => {
  it('modulos: tomada 10 A e 20 A e os demais, com preco do regras.json', () => {
    const inv = inventarioModulos(regras);
    const t20 = inv.find((i) => i.chave === 'tomada-20');
    expect(t20.modulo).toEqual({ tipo: 'tomada', correnteA: 20 });
    expect(t20.precoTexto).toBe('R$ 12,50');
    expect(inv.map((i) => i.modulo.tipo)).toEqual(expect.arrayContaining(['interruptor-simples', 'interruptor-paralelo', 'bocal', 'chuveiro']));
  });
  it('quadro: disjuntores por polos/curva, DR, DDR e DPS', () => {
    const c1 = inventarioQuadro(regras, { categoria: 'disjuntor', polos: 1, curva: 'C' });
    expect(c1.map((i) => i.nome)).toContain('1P C10');
    expect(c1.find((i) => i.nome === '1P C32').preco).toBe(19);
    expect(inventarioQuadro(regras, { categoria: 'disjuntor', polos: 2, curva: 'B' })[0]).toMatchObject({ largura: 2, componente: { polos: 2, curva: 'B' } });
    expect(inventarioQuadro(regras, { categoria: 'dr' }).map((i) => i.componente.correnteA)).toEqual([25, 40, 63]);
    expect(inventarioQuadro(regras, { categoria: 'idr' })[0].componente).toMatchObject({ tipo: 'idr', curva: 'C', sensibilidadeMa: 30 });
    expect(inventarioQuadro(regras, { categoria: 'dps' })).toHaveLength(1);
    expect(larguraComponente({ tipo: 'dr' })).toBe(2);
  });
});

describe('toque -> alvo -> acao', () => {
  const cands = [
    { tipo: 'ponta', id: 'A', x: 100, y: 100 },
    { tipo: 'ponta', id: 'B', x: 130, y: 100 },
    { tipo: 'borne', id: 'b1', x: 112, y: 104 },
    { tipo: 'parafuso', id: 'b1', x: 125, y: 110 },
    { tipo: 'componente', id: 'Q1', x1: 300, y1: 80, x2: 340, y2: 160 },
  ];
  it('pega o mais perto dentro do raio; bornes so com ponta na mao; fora do raio = nada', () => {
    expect(escolherAlvo(cands, 104, 101, { ferramenta: 'mao' }).id).toBe('A');
    expect(escolherAlvo(cands, 112, 104, { ferramenta: 'mao' }).tipo).toBe('ponta');
    expect(escolherAlvo(cands, 112, 104, { ferramenta: 'mao', selecionado: 'A' }).tipo).toBe('borne');
    expect(escolherAlvo(cands, 124, 110, { ferramenta: 'chave' }).tipo).toBe('parafuso');
    expect(escolherAlvo(cands, 320, 120, { ferramenta: 'etiqueta' }).id).toBe('Q1');
    expect(escolherAlvo(cands, 500, 500, { ferramenta: 'mao' })).toBeNull();
    expect(escolherAlvo(cands, 100, 132, { ferramenta: 'mao', raioPx: 36 }).id).toBe('A');
  });
  it('acao de cada ferramenta', () => {
    expect(acaoDoToque({ tipo: 'ponta', id: 'A' }, { ferramenta: 'mao' })).toEqual({ tipo: 'selecionar', fio: 'A' });
    expect(acaoDoToque({ tipo: 'ponta', id: 'A' }, { ferramenta: 'mao', selecionado: 'A' }).tipo).toBe('deselecionar');
    expect(acaoDoToque({ tipo: 'borne', id: 'b1' }, { ferramenta: 'mao', selecionado: 'A' })).toEqual({ tipo: 'ligar', fio: 'A', borne: 'b1' });
    expect(acaoDoToque({ tipo: 'fio', id: 'A' }, { ferramenta: 'mao' })).toEqual({ tipo: 'desligar', fio: 'A' });
    expect(acaoDoToque({ tipo: 'componente', id: 'Q1' }, { ferramenta: 'etiqueta' })).toEqual({ tipo: 'etiquetar', componenteId: 'Q1', alvo: { tipo: 'componente', id: 'Q1' } });
    expect(acaoDoToque({ tipo: 'parafuso', id: 'b1' }, { ferramenta: 'chave' }).tipo).toBe('aviso');
    expect(acaoDoToque({ tipo: 'ponta', id: 'A' }, { ferramenta: 'mao', tampa: true }).tipo).toBe('aviso');
    expect(acaoDoToque(null, { selecionado: 'A' }).tipo).toBe('deselecionar');
  });
  it('segurar: decape, aperto, arrastar fio/componente; vazio orbita', () => {
    expect(gestoDoPressionar({ tipo: 'ponta', id: 'A' }, { ferramenta: 'desencapador' })).toEqual({ tipo: 'decape', fio: 'A' });
    expect(gestoDoPressionar({ tipo: 'parafuso', id: 'b1' }, { ferramenta: 'chave' })).toEqual({ tipo: 'aperto', borne: 'b1' });
    expect(gestoDoPressionar({ tipo: 'ponta', id: 'A' }, { ferramenta: 'mao' }).tipo).toBe('arrastarFio');
    expect(gestoDoPressionar({ tipo: 'componente', id: 'Q1' }, { ferramenta: 'mao' }).tipo).toBe('arrastarComponente');
    expect(gestoDoPressionar(null, {})).toBeNull();
  });
  it('decape: tempo segurando vira mm (erra pra menos e pra mais) e a faixa do regras.json', () => {
    expect(mmDoDecape(TOQUE_MAX_S * 0.5)).toBe(0);
    expect(mmDoDecape(1.25)).toBe(11);
    expect(mmDoDecape(99)).toBe(30);
    expect(avaliarDecape(11, regras)).toBe('ideal');
    expect(avaliarDecape(9, regras)).toBe('aceitavel');
    expect(avaliarDecape(4, regras)).toBe('curto');
    expect(avaliarDecape(20, regras)).toBe('longo');
    expect(TEMPO_APERTO_S).toBeCloseTo(0.6);
  });
  it('trilho: encaixa no espaco livre mais perto (respeita a largura) ou null', () => {
    const centros = Array.from({ length: 12 }, (_, p) => ({ posicao: p, x: 100 + p * 20, y: 200 }));
    expect(encaixeNoTrilho(centros, 141, 205, 1)).toBe(2);
    const ocup = ocupacaoTrilho([{ posicao: 2, componente: { id: 'Q1', tipo: 'dr' } }]);
    expect(ocup).toEqual([{ de: 2, ate: 4, componenteId: 'Q1' }]);
    expect([1, 4]).toContain(encaixeNoTrilho(centros, 150, 200, 1, ocup));
    expect(encaixeNoTrilho(centros, 110, 200, 2, ocup)).toBe(0);
    expect(encaixeNoTrilho(centros, 140, 400, 1)).toBeNull();
    expect(ocupacaoTrilho([{ posicao: 2, componente: { id: 'Q1', tipo: 'dr' } }], 'Q1')).toEqual([]);
  });
  it('desfazer, area livre e ferramentas', () => {
    const a = {}, b = {};
    expect(empilhar(empilhar([], a), a)).toEqual([a]);
    expect(empilhar([a], b, 1)).toEqual([b]);
    expect(areaLivre(400, 50, 110)).toEqual({ subirFrac: 0.075, alturaFrac: 0.6 });
    expect(FERRAMENTAS.map((f) => f.id)).toEqual(['mao', 'desencapador', 'chave', 'etiqueta']);
  });
});

describe('descricao do lugar e dicas', () => {
  it('caixa: pontas, bornes, botoes e o que falta', () => {
    let e = base();
    let d = descreverCaixa(e, fase, 'cx-tomada-1');
    expect(d.fios.map((f) => f.funcao)).toEqual(['fase', 'neutro', 'terra']);
    expect(botoesDoLugar(d)).toEqual([]);
    expect(dicaCaixa(d)).toMatch(/módulo/);
    e = colocarModulo(e, 'cx-tomada-1', { tipo: 'tomada', correnteA: 20 });
    d = descreverCaixa(e, fase, 'cx-tomada-1');
    expect(d.bornes.map((b) => rotuloBorne(b))).toEqual(['L', 'N', '⏚']);
    expect(motivoNaoFixar(d)).toMatch(/Ligue os fios/);
    expect(dicaCaixa(d, { selecionado: d.fios[0].id })).toMatch(/Desencapador/);
    e = decapar(e, fase, d.fios[0].id, 11);
    expect(dicaCaixa(descreverCaixa(e, fase, 'cx-tomada-1'), { selecionado: d.fios[0].id, ferramenta: 'mao' })).toMatch(/Toque no borne/);
    e = ligar(e, fase, d.fios[0].id, 'mod:cx-tomada-1:F');
    d = descreverCaixa(e, fase, 'cx-tomada-1');
    expect(d.fios[0]).toMatchObject({ borne: 'mod:cx-tomada-1:F', apertado: false, decapeMm: 11 });
    expect(dicaCaixa(d, { ferramenta: 'chave' })).toMatch(/parafuso/);
    expect(d.bornes[0]).toMatchObject({ fios: [d.fios[0].id], apertado: false });
    e = desligar(e, d.fios[0].id);
    expect(descreverCaixa(e, fase, 'cx-tomada-1').fios[0].borne).toBeNull();
  });
  it('quadro: trilho com largura, etiqueta e circuitos protegidos; tampa', () => {
    let e = irParaEtapa(base(), 'quadro');
    expect(dicaQuadro(descreverQuadro(e, fase))).toMatch(/Arraste/);
    e = encaixarComponente(e, { tipo: 'disjuntor', polos: 1, correnteA: 10, curva: 'C' }, 2);
    const id = e.montagem.quadro.trilho[0].componente.id;
    e = ligar(decapar(e, fase, 'C1:fase:0@quadro', 11), fase, 'C1:fase:0@quadro', `dj:${id}:out`);
    e = etiquetar(e, id, 'C1');
    const d = descreverQuadro(e, fase);
    expect(d.trilho[0]).toMatchObject({ posicao: 2, largura: 1, etiqueta: 'C1', textoEtiqueta: 'C1 LUZ', circuitos: ['C1'] });
    expect(botoesDoLugar(d)[0].id).toBe('fechar-tampa');
    expect(botoesDoLugar(descreverQuadro(fecharTampa(e), fase))[0].id).toBe('abrir-tampa');
    expect(textoEtiqueta(e, 'C3')).toBe('C3 CHUV.');
    expect(textoEtiqueta(e, 'geral')).toBe('GERAL');
    expect(opcoesEtiqueta(e).map((o) => o.id)).toEqual(['C1', 'C2', 'C3', 'geral']);
  });
});

/**
 * O banheiro inteiro pelas etapas 7 e 8 como o jogador faz no close: cada passo passa por acaoDoToque /
 * gestoDoPressionar / mmDoDecape (segurar 1,25 s) e a funcao pura correspondente. Sai aprovado no teste.
 */
describe('banheiro montado so pelo caminho toque -> acao', () => {
  const LIGACOES = {
    'cx-tomada-1': { modulo: { tipo: 'tomada', correnteA: 20 }, fios: { 'C2:fase:0': 'F', 'C2:neutro:0': 'N', 'C2:terra:0': 'PE' } },
    'cx-interruptor-1': { modulo: { tipo: 'interruptor-simples' }, fios: { 'C1:fase:0': 'L', 'C1:retorno:0': 'R' } },
    'cx-luz-1': { modulo: { tipo: 'bocal' }, fios: { 'C1:retorno:0': 'F', 'C1:neutro:0': 'N' } },
    'cx-chuveiro-1': { modulo: { tipo: 'chuveiro' }, fios: { 'C3:fase:0': 'F', 'C3:neutro:0': 'N', 'C3:terra:0': 'PE' } },
  };
  // Um fio: toque na ponta (Mao), segurar com o Desencapador, toque no borne (Mao), segurar a Chave no parafuso.
  function ligarFio(e, fio, borne) {
    let sel = null;
    let a = acaoDoToque({ tipo: 'ponta', id: fio }, { ferramenta: 'mao', selecionado: sel });
    expect(a.tipo).toBe('selecionar');
    sel = a.fio;
    const g = gestoDoPressionar({ tipo: 'ponta', id: fio }, { ferramenta: 'desencapador' });
    expect(g.tipo).toBe('decape');
    e = decapar(e, fase, g.fio, mmDoDecape(1.25));
    a = acaoDoToque({ tipo: 'borne', id: borne }, { ferramenta: 'mao', selecionado: sel });
    expect(a.tipo).toBe('ligar');
    e = ligar(e, fase, a.fio, a.borne);
    const ap = gestoDoPressionar({ tipo: 'parafuso', id: borne }, { ferramenta: 'chave' });
    return apertar(e, ap.borne);
  }
  it('etapa 7, etapa 8 e o teste aprovado', () => {
    let e = base();
    expect(caixasComFios(e, fase).sort()).toEqual(Object.keys(LIGACOES).sort());
    for (const [cx, { modulo, fios }] of Object.entries(LIGACOES)) {
      e = colocarModulo(e, cx, modulo);
      for (const [fio, borne] of Object.entries(fios)) e = ligarFio(e, `${fio}@${cx}`, `mod:${cx}:${borne}`);
      expect(motivoNaoFixar(descreverCaixa(e, fase, cx))).toBeNull();
      e = encaixarEspelho(fixarModulo(e, cx), cx);
    }
    e = concluirEtapa(e, fase);
    expect(etapaAtual(e).id).toBe('quadro');
    const inv = (cat, extra = {}) => inventarioQuadro(regras, { categoria: cat, ...extra });
    const pos = { dr: 0, C1: 2, C2: 3, C3: 4 };
    e = encaixarComponente(e, inv('dr').find((i) => i.componente.correnteA === 40).componente, pos.dr);
    const dj = { C1: 10, C2: 16, C3: 32 };
    for (const [cid, a] of Object.entries(dj)) e = encaixarComponente(e, inv('disjuntor', { polos: 1, curva: 'C' }).find((i) => i.componente.correnteA === a).componente, pos[cid]);
    const idEm = (p) => e.montagem.quadro.trilho.find((t) => t.posicao === p).componente.id;
    let furo = 0;
    for (const cid of ['C1', 'C2', 'C3']) {
      furo++;
      e = ligarFio(e, `${cid}:fase:0@${QUADRO}`, `dj:${idEm(pos[cid])}:out`);
      e = ligarFio(e, `${cid}:neutro:0@${QUADRO}`, `barra-neutro:${furo}`);
      e = ligarFio(e, `${cid}:terra:0@${QUADRO}`, `barra-terra:${furo}`);
      const et = acaoDoToque({ tipo: 'componente', id: idEm(pos[cid]) }, { ferramenta: 'etiqueta' });
      e = etiquetar(e, et.componenteId, cid);
    }
    e = etiquetar(e, idEm(pos.dr), 'geral');
    expect(dicaQuadro(descreverQuadro(e, fase))).toMatch(/Fechar tampa/);
    e = fecharTampa(e);
    e = concluirEtapa(e, fase);
    expect(etapaAtual(e).id).toBe('testar');
    const r = resultadoDoTeste(e, fase, regras);
    expect(r.falhas).toEqual([]);
    expect(r.aprovado).toBe(true);
    expect(r.avisos.filter((a) => a.regra === 'montagem_acabamento')).toEqual([]);
  });
});

import { botoesRabicho as botoesRab, sugestaoRabicho, acaoPrincipal, trilhoComBuraco, ocupacaoTrilho as ocupTrilho, inventarioQuadro as invQ, CATEGORIAS_QUADRO_LIVRE as CATS } from '../src/ui/closeLogica.js';
describe('botoes do rabicho (rodada 13; seletor na rodada 19)', () => {
  it('Rabicho abre o seletor e Tirar rabicho; some com o modulo parafusado', () => {
    const d = { onde: 'cx-p1', fixado: false, fios: [{ id: 'F3@cx-p1#1', rabicho: true }] };
    expect(botoesRab(d, { livre: true }).map((b) => b.id)).toEqual(['rabicho', 'remover-rabicho']);
    expect(botoesRab({ ...d, fios: [] }, { livre: true }).map((b) => b.id)).toEqual(['rabicho']);
    expect(botoesRab({ ...d, fixado: true }, { livre: true })).toEqual([]);
    expect(botoesRab(d, { livre: false })).toEqual([]);
  });
  it('sugestao: a bitola e a cor da ponta na mao; senao a ultima escolha; senao o fio da barra; senao 1,5 preto', () => {
    const d = { fios: [{ id: 'F4@quadro', circuitoId: 'F4', secaoMm2: 2.5, cor: 'vermelho' }] };
    expect(sugestaoRabicho(d, { selecionado: 'F4@quadro', ultima: { secaoMm2: 6, cor: 'preto' } })).toEqual({ secaoMm2: 2.5, cor: 'vermelho', origem: 'ponta', fioId: 'F4' });
    expect(sugestaoRabicho(d, { ultima: { secaoMm2: 6, cor: 'azul-claro' }, fioDaBarra: { secaoMm2: 10, cor: 'preto' } })).toMatchObject({ secaoMm2: 6, cor: 'azul-claro', origem: 'ultima' });
    expect(sugestaoRabicho(d, { fioDaBarra: { secaoMm2: 10, cor: 'preto' } })).toMatchObject({ secaoMm2: 10, origem: 'barra' });
    expect(sugestaoRabicho(d, { fioDaBarra: { secaoMm2: 16, cor: 'preto' } })).toMatchObject({ secaoMm2: 1.5, cor: 'preto', origem: 'padrao' });
  });
});

describe('organizar o quadro e celular (rodada 19)', () => {
  it('inventario Organizar: tampa cega (1 modulo) e canaleta; trilho com buraco; ocupacao com a tampa cega', () => {
    expect(CATS.map((c) => c.id)).toContain('organizar');
    const itens = invQ(regras, { categoria: 'organizar' });
    expect(itens.map((i) => i.chave)).toEqual(['cega', 'canaleta']);
    expect(itens[0]).toMatchObject({ largura: 1, preco: regras.livre.precos.tampaCega });
    expect(trilhoComBuraco({ trilho: [{ posicao: 0, largura: 2 }, { posicao: 2, largura: 1 }] })).toBe(false);
    expect(trilhoComBuraco({ trilho: [{ posicao: 0, largura: 2 }, { posicao: 4, largura: 1 }] })).toBe(true);
    expect(trilhoComBuraco({ trilho: [{ posicao: 0, largura: 2 }], cegas: [{ posicao: 3 }] })).toBe(true);
    const trilho = [{ posicao: 0, componente: { id: 'Q1', tipo: 'disjuntor', polos: 2 } }];
    expect(ocupTrilho(trilho, null, [{ id: 'T1', posicao: 4 }])).toEqual([{ de: 0, ate: 2, componenteId: 'Q1' }, { de: 4, ate: 5, componenteId: 'T1' }]);
    expect(ocupTrilho(trilho, 'T1', [{ id: 'T1', posicao: 4 }])).toHaveLength(1);
  });
  it('arrastar barramento e pente com a Mao; o toque so explica', () => {
    expect(gestoDoPressionar({ tipo: 'barramento', id: 'B1' }, { ferramenta: 'mao' })).toEqual({ tipo: 'arrastarBarramento', id: 'B1' });
    expect(gestoDoPressionar({ tipo: 'pente', id: 'P1' }, { ferramenta: 'mao' })).toEqual({ tipo: 'arrastarPente', id: 'P1' });
    expect(acaoDoToque({ tipo: 'pente', id: 'P1' }, { ferramenta: 'mao' }).texto).toMatch(/vão junto/);
    // O borne (com ponta na mao) ganha do barramento.
    const c = [{ tipo: 'barramento', id: 'B1', x1: 0, x2: 100, y1: 0, y2: 20, x: 50, y: 10 }, { tipo: 'borne', id: 'barra-neutro-B1:3', x: 40, y: 12 }];
    expect(escolherAlvo(c, 41, 12, { ferramenta: 'mao', selecionado: 'F1@quadro' }).tipo).toBe('borne');
    expect(escolherAlvo(c, 41, 12, { ferramenta: 'mao' }).tipo).toBe('barramento');
  });
  it('acao principal da barra do celular: o proximo passo, ou Peças com inventario', () => {
    const b = [{ id: 'rabicho', texto: 'Rabicho…', ativo: true }, { id: 'fechar-tampa', texto: 'Fechar tampa', ativo: true }];
    expect(acaoPrincipal(b, { temItens: true, pedeItens: true }).id).toBe('pecas');
    expect(acaoPrincipal(b, { temItens: true }).id).toBe('fechar-tampa');
    expect(acaoPrincipal([{ id: 'remover-emenda', texto: 'Tirar emenda', ativo: true }], {}).id).toBe('remover-emenda');
    expect(acaoPrincipal([], { temItens: true }).id).toBe('pecas');
    expect(acaoPrincipal([], {})).toBe(null);
  });
});
