// Importar a casa com a eletrica (src/jogo/importarEletrica.js): o caminho de volta de exportarCasa.js.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { projetoCasaL } from './fixtures/casaL.js';
import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { criarEstadoLivre, prepararFaseLivre, colocarPonto, colocarQuadro, tracarEletrodutoLivre, carregarLivre } from '../src/jogo/livre.js';
import { etiquetarItem } from '../src/jogo/etiquetas.js';
import { eletricaDaCasa, exportarCasa } from '../src/jogo/exportarCasa.js';
import { importarCasa } from '../src/jogo/importarEletrica.js';

const projeto = projetoCasaL();
const faseDe = (p) => prepararFaseLivre(projetoParaFase(p).fase, regras);
const fase = faseDe(projeto);
const memoria = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};
function eletrica() {
  let e = colocarQuadro(criarEstadoLivre(fase, { fornecimento: 'bi127' }), fase, regras, 12, { x: 7.5, y: 150, z: 400 }).estado;
  const luz = colocarPonto(e, fase, 'luz-teto', { x: 100, y: 270, z: 250 });
  const tom = colocarPonto(luz.estado, fase, 'tomada-20', { x: 7.5, y: 30, z: 200 });
  const vazia = colocarPonto(tom.estado, fase, 'caixa-4x4', { x: 7.5, y: 30, z: 300 });
  e = tracarEletrodutoLivre(vazia.estado, fase, 'QD', [], `cx-${luz.pontoId}`, 32);
  e = tracarEletrodutoLivre(e, fase, `cx-${luz.pontoId}`, [], `cx-${tom.pontoId}`, 25);
  e = etiquetarItem(e, { tipo: 'eletroduto', id: 'E1' }, 'C1 C2');
  e = etiquetarItem(e, { tipo: 'caixa', id: `cx-${tom.pontoId}` }, 'C2');
  return { e, el: eletricaDaCasa(e, fase) };
}

describe('importar casa com a eletrica', () => {
  it('exportar e importar devolve o mesmo quadro, caixas, conduites e etiquetas', () => {
    const { e, el } = eletrica();
    const storage = memoria();
    const r = importarCasa(exportarCasa(projeto, el).texto, storage, 'casa-nova');
    expect(r.projeto.id).toBe('casa-nova');
    expect(r.resumo).toBe('Planta "Casa em L" importada com a elétrica (Livre): quadro, 3 caixas, 2 conduítes.');
    const f2 = faseDe(r.projeto);
    const volta = carregarLivre(storage, f2.id).estado;
    expect(eletricaDaCasa(volta, f2)).toEqual(el);
    // A normal de cada ponto do conduite (nao vai no arquivo) volta igual: laje, parede e quina.
    expect(volta.instalacao.eletrodutos.map((d) => d.caminho.map((p) => p.normal))).toEqual(e.instalacao.eletrodutos.map((d) => d.caminho.map((p) => p.normal)));
  });

  it('peca invalida fica de fora com o conduite dela; o resto entra', () => {
    const { el } = eletrica();
    el.caixas[1].x = 5000;
    const r = importarCasa(exportarCasa(projeto, el).texto, memoria());
    expect(r.resumo).toContain('quadro, 2 caixas, 1 conduíte. 2 peças ficaram de fora.');
  });

  it('sem eletrica (ou arquivo ruim) segue como antes', () => {
    const storage = memoria();
    const r = importarCasa(exportarCasa(projeto).texto, storage, 'casa-x');
    expect(r.resumo).toBe('Planta "Casa em L" importada.');
    expect(carregarLivre(storage, 'casa-casa-x')).toBeNull();
    expect(importarCasa('{', storage).erro).toBeTruthy();
    expect(importarCasa(exportarCasa(projeto, eletrica().el).texto, null).resumo).toContain('não entrou');
  });
});
