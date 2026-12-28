// Exportar a casa com a eletrica (src/jogo/exportarCasa.js): quadro, caixas e conduites junto da planta.
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import { projetoCasaL } from './fixtures/casaL.js';
import { projetoParaFase } from '../src/jogo/planta/fase.js';
import { importarProjeto } from '../src/jogo/planta/armazenamento.js';
import { criarEstadoLivre, prepararFaseLivre, colocarPonto, colocarQuadro, tracarEletrodutoLivre, salvarLivre } from '../src/jogo/livre.js';
import { criarEstado } from '../src/jogo/estado.js';
import { salvar } from '../src/jogo/salvamento.js';
import { comprimentoM } from '../src/jogo/tracado.js';
import { eletricaDaCasa, eletricaSalva, exportarCasa } from '../src/jogo/exportarCasa.js';

const projeto = projetoCasaL();
const fase = prepararFaseLivre(projetoParaFase(projeto).fase, regras);
const memoria = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};
function casaComEletrica() {
  let e = criarEstadoLivre(fase, { fornecimento: 'bi127' });
  const q = colocarQuadro(e, fase, regras, 12, { x: 7.5, y: 150, z: 400 });
  expect(q.erro).toBeUndefined();
  e = q.estado;
  const luz = colocarPonto(e, fase, 'luz-teto', { x: 100, y: 270, z: 250 });
  // Caixa de passagem que depois recebeu a tomada de 20 A: o nome e o do modulo, nao o da caixa vazia.
  const cx = colocarPonto(luz.estado, fase, 'caixa-4x2', { x: 7.5, y: 30, z: 200 });
  e = colocarPonto(cx.estado, fase, 'tomada-20', null, { caixaId: `cx-${cx.pontoId}` }).estado;
  e = tracarEletrodutoLivre(e, fase, 'QD', [], `cx-${luz.pontoId}`, 25);
  e = tracarEletrodutoLivre(e, fase, `cx-${luz.pontoId}`, [], `cx-${cx.pontoId}`, 32);
  expect(e.instalacao.eletrodutos).toHaveLength(2);
  return { e, luz: `cx-${luz.pontoId}`, tomada: `cx-${cx.pontoId}` };
}

describe('exportar casa com a eletrica', () => {
  it('leva quadro, caixas (com o que tem nelas) e conduites com bitola e caminho; fios nao', () => {
    const { e, luz, tomada } = casaComEletrica();
    const r = eletricaDaCasa(e, fase);
    expect(r).toMatchObject({ modo: 'livre', fornecimento: 'bi127', quadro: { id: 'QD', modulos: 12, comodo: 'Sala', lado: '+x', y: 150, z: 400 } });
    expect(r.caixas.map((c) => c.id)).toEqual([luz, tomada]);
    expect(r.caixas[0]).toMatchObject({ caixa: 'octogonal', uso: 'luz', lado: 'laje', eletrodutos: ['E1', 'E2'] });
    expect(r.caixas[1]).toMatchObject({ caixa: '4x2', uso: 'tomada', nome: 'Tomada 20 A', comodo: 'Sala', y: 30, eletrodutos: ['E2'] });
    expect(r.eletrodutos.map((k) => [k.id, k.de, k.ate, k.bitola])).toEqual([['E1', 'QD', luz, '3/4"'], ['E2', luz, tomada, '1"']]);
    expect(r.eletrodutos[0].comprimentoM).toBe(comprimentoM(e.instalacao.eletrodutos[0]));
    expect(r.eletrodutos[0].caminho.length).toBeGreaterThan(1);
    expect(JSON.stringify(r)).not.toContain('secaoMm2');
  });

  it('o arquivo continua sendo uma planta importavel e o aviso conta as pecas', () => {
    const { e } = casaComEletrica();
    const r = exportarCasa(projeto, eletricaDaCasa(e, fase));
    expect(r.arquivo).toBe('Casa-em-L-eletrica.json');
    expect(r.resumo).toBe('Exportada com a elétrica: quadro, 2 caixas, 2 conduítes.');
    expect(JSON.parse(r.texto)).toMatchObject({ formato: 'simulador-eletricista/planta', eletrica: { versao: 1 } });
    expect(importarProjeto(r.texto).projeto).toEqual(importarProjeto(exportarCasa(projeto).texto).projeto);
  });

  it('o editor acha a eletrica salva desta casa; sem ela sai so a planta', () => {
    const { e } = casaComEletrica();
    const storage = memoria();
    expect(eletricaSalva(storage, projeto)).toBeNull();
    expect(eletricaSalva(null, projeto)).toBeNull();
    salvarLivre(storage, fase.id, criarEstadoLivre(fase));
    expect(eletricaSalva(storage, projeto)).toBeNull(); // casa aberta no Livre, nada colocado
    salvarLivre(storage, fase.id, e);
    expect(eletricaSalva(storage, projeto)).toEqual(eletricaDaCasa(e, fase));
    // Casa feita na Obra guiada: vale o save dela, com o quadro da planta.
    const guiada = memoria();
    const g = criarEstado(projetoParaFase(projeto).fase);
    salvar(guiada, fase.id, { estado: { ...g, instalacao: { ...g.instalacao, pontos: e.instalacao.pontos, caixas: e.instalacao.caixas, eletrodutos: e.instalacao.eletrodutos } } });
    const r = eletricaSalva(guiada, projeto);
    expect(r).toMatchObject({ modo: 'obra-guiada', quadro: { id: 'QD', comodo: 'Sala', y: 150 }, padrao: null });
    expect(r.caixas).toHaveLength(2);
    const so = exportarCasa(projeto, null);
    expect(so.arquivo).toBe('Casa-em-L.json');
    expect(JSON.parse(so.texto).eletrica).toBeUndefined();
  });
});
