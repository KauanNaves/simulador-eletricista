// Etiquetas em tudo (rodada 11, src/jogo/etiquetas.js): fio (as duas pontas), caixa, disjuntor, conduite e quadro;
// save com migracao (Livre v2 -> v3, Obra v3 -> v4), desfazer e a inspecao (disjuntor sem etiqueta = acabamento).
import { describe, it, expect } from 'vitest';
import regras from '../regras/regras.json';
import banheiro from '../fases/banheiro.json';
import {
  normalizarEtiqueta, etiquetarItem, etiquetaDe, chaveEtiqueta, podarEtiquetas, dicaComEtiqueta, sugestoesEtiqueta, contextoEtiqueta,
  siglaComodo, etiquetasDoSave, ETIQUETA_MAX,
} from '../src/jogo/etiquetas.js';
import { salvarLivre, carregarLivre, removerFio, removerEletrodutoLivre, migrarLivre, VERSAO_LIVRE } from '../src/jogo/livre.js';
import { fiosDaObra, montagemDe, etiquetar } from '../src/jogo/montagem.js';
import { descreverQuadro, descreverCaixa } from '../src/jogo/montagemVista.js';
import { criarJogo } from '../src/jogo/estado.js';
import { salvar, carregar, migrarSave, CHAVE_SAVE, VERSAO_SAVE } from '../src/jogo/salvamento.js';
import { inspecionarLivre } from '../src/jogo/inspecaoLivre.js';
import { acaoDoToque, escolherAlvo } from '../src/ui/closeLogica.js';
import { marcarExemplo, chumbarExemplo, tracarExemplo, dimensionarExemplo, fiosExemplo } from '../src/jogo/exemplo.js';
import { criarEstado, irParaEtapa } from '../src/jogo/estado.js';
import { fase, montarLuz } from './fixtures/livreDoZero.js';

const memoria = () => {
  const dados = new Map();
  return { dados, getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v), removeItem: (k) => dados.delete(k) };
};

describe('etiquetas: modelo', () => {
  it('texto curto: maiusculas, sem simbolos, ate 12 caracteres', () => {
    expect(normalizarEtiqueta('  fas ')).toBe('FAS');
    expect(normalizarEtiqueta('luz   sala!!')).toBe('LUZ SALA');
    expect(normalizarEtiqueta('f-as')).toBe('F-AS');
    expect(normalizarEtiqueta('abcdefghijklmnop')).toHaveLength(ETIQUETA_MAX);
    expect(normalizarEtiqueta(null)).toBe('');
    expect(siglaComodo('Área de serviço')).toBe('AS');
    expect(siglaComodo('sala')).toBe('SALA');
    expect(chaveEtiqueta({ tipo: 'fio', id: 'F3@quadro' })).toBe(chaveEtiqueta({ tipo: 'fio', id: 'F3@cx-luz-1' }));
  });

  it('fio: etiquetar uma ponta e ler a mesma etiqueta pela outra (quadro e caixa)', () => {
    const { e: e0, fF, cxI } = montarLuz();
    const e = etiquetarItem(e0, { tipo: 'fio', id: `${fF}@${cxI}` }, 'fas');
    expect(etiquetaDe(e, { tipo: 'fio', id: `${fF}@quadro` })).toBe('FAS');
    expect(etiquetaDe(e, { tipo: 'fio', id: `${fF}@${cxI}` })).toBe('FAS');
    expect(dicaComEtiqueta(e, { tipo: 'fio', id: `${fF}@quadro` })).toBe('Fio 1,5 mm² preto · FAS');
    // a anilha do 3D: as duas pontas descritas com a etiqueta
    expect(descreverQuadro(e, fase).fios.find((f) => f.id === `${fF}@quadro`).etiqueta).toBe('FAS');
    expect(descreverCaixa(e, fase, cxI).fios.find((f) => f.id === `${fF}@${cxI}`).etiqueta).toBe('FAS');
    // vazio tira; fio que nao existe nao ganha etiqueta
    expect(etiquetaDe(etiquetarItem(e, { tipo: 'fio', id: fF }, ''), { tipo: 'fio', id: `${fF}@quadro` })).toBe('');
    expect(etiquetarItem(e, { tipo: 'fio', id: 'F99' }, 'X')).toBe(e);
    expect(etiquetarItem(e, { tipo: 'fio', id: fF }, 'fas ')).toBe(e); // igual: mesmo estado
  });

  it('caixa, conduite, quadro e disjuntor (no Livre o texto do disjuntor e livre e vai na plaquinha)', () => {
    const { e: e0, cxL, q } = montarLuz();
    let e = etiquetarItem(e0, { tipo: 'caixa', id: cxL }, 'luz banh');
    e = etiquetarItem(e, { tipo: 'eletroduto', id: 'E1' }, 'el qd');
    e = etiquetarItem(e, { tipo: 'quadro' }, 'qdc 1');
    e = etiquetarItem(e, { tipo: 'componente', id: q }, 'luz banh');
    expect(etiquetaDe(e, { tipo: 'caixa', id: cxL })).toBe('LUZ BANH');
    expect(etiquetaDe(e, { tipo: 'eletroduto', id: 'E1' })).toBe('EL QD');
    expect(etiquetaDe(e, { tipo: 'quadro' })).toBe('QDC 1');
    expect(etiquetaDe(e, { tipo: 'componente', id: q })).toBe('LUZ BANH');
    expect(montagemDe(e).quadro.etiquetas[q]).toBe('LUZ BANH');
    expect(descreverQuadro(e, fase).trilho.find((t) => t.componente.id === q).textoEtiqueta).toBe('LUZ BANH');
    expect(dicaComEtiqueta(e, { tipo: 'eletroduto', id: 'E1' })).toBe('Eletroduto E1 (Ø 32 mm) · EL QD');
    expect(etiquetarItem(e, { tipo: 'caixa', id: 'cx-nada' }, 'X')).toBe(e);
  });

  it('item que sai da obra leva a etiqueta (o id pode voltar num item novo)', () => {
    const jogo = criarJogo(fase);
    const { e: e0, fF, fN } = montarLuz();
    jogo.aplicar(() => e0);
    jogo.aplicar(etiquetarItem, { tipo: 'fio', id: fN }, 'NAS');
    jogo.aplicar(etiquetarItem, { tipo: 'eletroduto', id: 'E2' }, 'EL2');
    jogo.aplicar(etiquetarItem, { tipo: 'fio', id: fF }, 'FAS');
    jogo.aplicar(removerFio, fN);
    expect(jogo.estado.etiquetas).toEqual({ 'el:E2': 'EL2', [`fio:${fF}`]: 'FAS' });
    jogo.aplicar(removerEletrodutoLivre, 'E2'); // leva os fios que passam nele
    expect(Object.keys(jogo.estado.etiquetas).includes('el:E2')).toBe(false);
    expect(podarEtiquetas(jogo.estado)).toBe(jogo.estado);
  });

  it('desfazer: a etiqueta e parte do estado (volta junto com o estado anterior)', () => {
    const jogo = criarJogo(fase);
    const { e: e0, fF } = montarLuz();
    jogo.aplicar(() => e0);
    const antes = jogo.estado;
    jogo.aplicar(etiquetarItem, { tipo: 'fio', id: fF }, 'FAS');
    expect(etiquetaDe(jogo.estado, { tipo: 'fio', id: `${fF}@quadro` })).toBe('FAS');
    jogo.aplicar(() => antes); // o que o Ctrl+Z do Livre faz
    expect(etiquetaDe(jogo.estado, { tipo: 'fio', id: `${fF}@quadro` })).toBe('');
    // close: o desfazer guarda montagem + etiquetas
    const snap = { montagem: jogo.estado.montagem, etiquetas: jogo.estado.etiquetas };
    jogo.aplicar(etiquetarItem, { tipo: 'fio', id: fF }, 'FAS');
    jogo.aplicar((e) => ({ ...e, montagem: snap.montagem, etiquetas: snap.etiquetas ?? {} }));
    expect(etiquetaDe(jogo.estado, { tipo: 'fio', id: fF })).toBe('');
  });

  it('sugestoes: funcao + comodo, circuitos e as ultimas usadas', () => {
    const { e, fF, cxL } = montarLuz();
    const ctx = contextoEtiqueta(e, fase, { tipo: 'fio', id: `${fF}@quadro` });
    expect(ctx).toEqual({ comodo: 'Banheiro', funcao: 'fase' });
    const s = sugestoesEtiqueta(e, { tipo: 'fio', id: fF }, { ...ctx, recentes: ['FAS'] });
    expect(s[0]).toBe('F-BANH');
    expect(s).toContain('N-BANH');
    expect(s).toContain('FAS');
    expect(s.length).toBeLessThanOrEqual(8);
    const sAs = sugestoesEtiqueta(e, { tipo: 'fio', id: fF }, { comodo: 'Área de serviço', funcao: 'neutro' });
    expect(sAs[0]).toBe('N-AS');
    expect(sugestoesEtiqueta(e, { tipo: 'caixa', id: cxL }, contextoEtiqueta(e, fase, { tipo: 'caixa', id: cxL }))[0]).toBe('BANH');
  });

  it('Obra guiada: fio do circuito (as pontas do quadro e das caixas) e disjuntor so com etiqueta de circuito', () => {
    let e = fiosExemplo(dimensionarExemplo(irParaEtapa(tracarExemplo(chumbarExemplo(marcarExemplo(criarEstado(banheiro), banheiro)), banheiro), 'dimensionar'), banheiro), banheiro);
    const pontas = fiosDaObra(e, banheiro).filter((p) => p.circuitoId === 'C1' && p.funcao === 'fase');
    expect(pontas.length).toBeGreaterThanOrEqual(2);
    e = etiquetarItem(e, { tipo: 'fio', id: pontas[0].id }, 'F-BANH');
    for (const p of pontas) expect(etiquetaDe(e, { tipo: 'fio', id: p.id })).toBe('F-BANH');
    expect(sugestoesEtiqueta(e, { tipo: 'componente', id: 'x' })).toContain('C1 LUZ');
  });
});

describe('etiquetas: save e migracao', () => {
  it('Livre: grava e carrega as etiquetas; save v2 migra para v3 (sem etiquetas)', () => {
    const st = memoria();
    const { e: e0, fF, cxL } = montarLuz();
    let e = etiquetarItem(e0, { tipo: 'fio', id: fF }, 'FAS');
    e = etiquetarItem(e, { tipo: 'caixa', id: cxL }, 'LUZ');
    expect(salvarLivre(st, fase.id, e)).toBe(true);
    expect(JSON.parse(st.dados.get(`simulador-eletricista:livre:${fase.id}`)).versao).toBe(VERSAO_LIVRE);
    expect(carregarLivre(st, fase.id).estado.etiquetas).toEqual({ [`fio:${fF}`]: 'FAS', [`cx:${cxL}`]: 'LUZ' });
    // v2 (rodada 7 a 10): continua a casa, com etiquetas vazias
    const v2 = { versao: 2, faseId: fase.id, estado: { ...e0, etiquetas: undefined } };
    expect(migrarLivre(v2)).toMatchObject({ versao: VERSAO_LIVRE, estado: { etiquetas: {} } });
    st.dados.set(`simulador-eletricista:livre:${fase.id}`, JSON.stringify(v2));
    const c = carregarLivre(st, fase.id);
    expect(c.estado.etiquetas).toEqual({});
    expect(c.estado.livre.fios.slice(0, e0.livre.fios.length)).toEqual(e0.livre.fios); // rodada 16: a migracao v5->v6 acrescenta rabichos
    // lixo nas etiquetas e descartado
    expect(etiquetasDoSave({ 'fio:F1': 'fas', ruim: 'X', 'cx:a': 3, 'el:E1': '' })).toEqual({ 'fio:F1': 'FAS' });
  });

  it('Obra guiada: save v4 com etiquetas; v3 migra (etiquetas vazias)', () => {
    const st = memoria();
    let e = tracarExemplo(chumbarExemplo(marcarExemplo(criarEstado(banheiro), banheiro)), banheiro);
    e = etiquetarItem(e, { tipo: 'eletroduto', id: 'E4' }, 'chuv');
    expect(salvar(st, banheiro.id, { estado: e })).toBe(true);
    expect(JSON.parse(st.dados.get(CHAVE_SAVE)).versao).toBe(VERSAO_SAVE);
    expect(carregar(st, banheiro.id).estado.etiquetas).toEqual({ 'el:E4': 'CHUV' });
    const v3 = { versao: 3, faseId: banheiro.id, tempoS: 3, estado: { ...e, etiquetas: undefined } };
    expect(migrarSave(v3).versao).toBe(VERSAO_SAVE);
    st.dados.set(CHAVE_SAVE, JSON.stringify(v3));
    expect(carregar(st, banheiro.id).estado.etiquetas).toEqual({});
  });
});

describe('etiquetas: close e inspecao', () => {
  it('ferramenta Etiqueta no close: toque na ponta de fio etiqueta o fio; no disjuntor, o disjuntor', () => {
    expect(acaoDoToque({ tipo: 'ponta', id: 'F1@quadro' }, { ferramenta: 'etiqueta' })).toEqual({ tipo: 'etiquetar', alvo: { tipo: 'fio', id: 'F1@quadro' } });
    expect(acaoDoToque({ tipo: 'componente', id: 'Q2' }, { ferramenta: 'etiqueta' })).toMatchObject({ tipo: 'etiquetar', componenteId: 'Q2', alvo: { tipo: 'componente', id: 'Q2' } });
    expect(escolherAlvo([{ tipo: 'ponta', id: 'F1@quadro', x: 10, y: 10 }], 12, 11, { ferramenta: 'etiqueta' })?.id).toBe('F1@quadro');
  });

  it('Inspecao do Livre: disjuntor em uso sem etiqueta vira item de acabamento (nao trava); com etiqueta some', () => {
    const { e, q } = montarLuz();
    const acab = (st) => inspecionarLivre(st, fase, regras).filter((i) => i.tipo === 'acabamento');
    expect(acab(e).some((i) => i.texto.includes(q) && /sem etiqueta/.test(i.texto))).toBe(true);
    const lista = inspecionarLivre(e, fase, regras);
    expect(lista.at(-1).tipo).toBe('acabamento'); // o menos grave, no fim
    const comEtiqueta = etiquetar(e, q, 'LUZ');
    expect(acab(comEtiqueta).some((i) => i.texto.includes(q))).toBe(false);
  });
});
