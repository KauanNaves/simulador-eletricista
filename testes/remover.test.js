// Ferramenta Remover (rodada 24): sai so o item apontado; o que leva outras coisas junto diz o que e pede confirmacao.
import { describe, it, expect } from 'vitest';
import { fase, montarLuz, pente } from './fixtures/livreDoZero.js';
import { colocarPonto } from '../src/jogo/livre.js';
import { montagemDe, colocarEmenda, colocarCega } from '../src/jogo/montagem.js';
import { planoDeRemocao } from '../src/jogo/remover.js';

const casa = () => {
  const r = montarLuz();
  const e = r.e ?? r.estado;
  const luz = e.instalacao.pontos.find((p) => p.tipo === 'luz');
  return { e, cx: `cx-${luz.id}`, luz };
};
const conta = (e) => ({ fios: e.livre.fios.length, els: e.instalacao.eletrodutos.length, caixas: e.instalacao.caixas.length, trilho: montagemDe(e).quadro.trilho.length, barras: montagemDe(e).quadro.barramentos.length });

describe('Remover: so o item apontado', () => {
  it('caixa com modulo: sai o modulo; caixa, conduites, fios e emendas ficam; da para por outro na mesma caixa', () => {
    const { e: e0, cx } = casa();
    const e = colocarEmenda(e0, cx, 'conector', 3);
    const p = planoDeRemocao(e, { tipo: 'caixa', id: cx });
    expect(p).toMatchObject({ tipo: 'modulo', leva: null });
    const e2 = p.aplicar(e);
    expect(conta(e2)).toEqual(conta(e));
    expect(montagemDe(e2).caixas[cx].modulo).toBeNull();
    expect(montagemDe(e2).caixas[cx].emendas).toHaveLength(1);
    const e3 = colocarPonto(e2, fase, 'luz-teto', null, { caixaId: cx }).estado;
    expect(montagemDe(e3).caixas[cx].modulo.tipo).toBe('bocal');
  });
  it('caixa sem modulo: avisa o que vai junto; vazia de tudo, sai direto', () => {
    const { e, cx } = casa();
    const sem = planoDeRemocao(e, { tipo: 'caixa', id: cx }).aplicar(e);
    const p = planoDeRemocao(sem, { tipo: 'caixa', id: cx });
    expect(p.tipo).toBe('caixa');
    expect(p.leva).toMatch(/conduíte.*fio/);
    expect(p.aplicar(sem).instalacao.caixas.some((c) => c.id === cx)).toBe(false);
  });
  it('emenda, disjuntor, barramento, pente e tampa cega saem sozinhos', () => {
    const { e: e0, cx } = casa();
    const comEm = colocarEmenda(e0, cx, 'conector', 3);
    const em = montagemDe(comEm).caixas[cx].emendas[0].id;
    const semEm = planoDeRemocao(comEm, { tipo: 'emenda', id: `${cx}/${em}` }).aplicar(comEm);
    expect(montagemDe(semEm).caixas[cx].emendas).toHaveLength(0);
    expect(montagemDe(semEm).caixas[cx].modulo).toBeTruthy();
    const c0 = conta(e0);
    const id = montagemDe(e0).quadro.trilho.at(-1).componente.id;
    expect(conta(planoDeRemocao(e0, { tipo: 'componente', id }).aplicar(e0))).toEqual({ ...c0, trilho: c0.trilho - 1 });
    const b = montagemDe(e0).quadro.barramentos[0].id;
    const semB = planoDeRemocao(e0, { tipo: 'barramento', id: b }).aplicar(e0);
    expect(conta(semB)).toEqual({ ...c0, barras: c0.barras - 1 });
    expect(semB.livre.quadro).toBeTruthy();
    const comCega = colocarCega(e0, 11);
    const t = montagemDe(comCega).quadro.cegas[0].id;
    expect(montagemDe(planoDeRemocao(comCega, { tipo: 'cega', id: t }).aplicar(comCega)).quadro.cegas).toHaveLength(0);
    const r = pente(e0, 2, 8);
    const comP = r.estado ?? r.e ?? r;
    const pid = montagemDe(comP).quadro.pentes.at(-1).id;
    const semP = planoDeRemocao(comP, { tipo: 'pente', id: pid }).aplicar(comP);
    expect(montagemDe(semP).quadro.pentes.some((k) => k.id === pid)).toBe(false);
    expect(conta(semP)).toEqual(conta(comP));
  });
  it('conduite com fio e quadro com pecas dizem o que sai junto; o fio sai sozinho', () => {
    const { e } = casa();
    const el = e.instalacao.eletrodutos.find((k) => e.livre.fios.some((f) => f.eletrodutos.includes(k.id)));
    expect(planoDeRemocao(e, { tipo: 'eletroduto', id: el.id }).leva).toMatch(/fio/);
    const semFios = { ...e, livre: { ...e.livre, fios: [] } };
    expect(planoDeRemocao(semFios, { tipo: 'eletroduto', id: el.id }).leva).toBeNull();
    expect(planoDeRemocao(e, { tipo: 'quadro' }).leva).toMatch(/peças.*conduíte.*fio/);
    const f = e.livre.fios[0];
    expect(conta(planoDeRemocao(e, { tipo: 'fio', id: `${f.id}@${f.de}` }).aplicar(e))).toEqual({ ...conta(e), fios: e.livre.fios.length - 1 });
  });
});
