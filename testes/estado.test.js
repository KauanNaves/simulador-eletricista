import { describe, it, expect, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import regras from '../regras/regras.json';
import fase from '../fases/banheiro.json';
import { testarInstalacao } from '../motor/index.js';
import {
  ETAPAS,
  criarEstado,
  etapaAtual,
  rotuloEtapa,
  avancarEtapa,
  voltarEtapa,
  irParaEtapa,
  alternarVista,
  ehUltimaEtapa,
  criarJogo,
} from '../src/jogo/estado.js';

describe('estado do jogo', () => {
  it('tem as 9 etapas na ordem combinada (modulos e quadro entre fios e testar)', () => {
    expect(ETAPAS.map((e) => e.id)).toEqual([
      'pedido', 'marcar-pontos', 'caixinhas', 'eletrodutos', 'dimensionar', 'fios', 'modulos', 'quadro', 'testar',
    ]);
  });

  it('comeca no pedido, em primeira pessoa, com instalacao vazia', () => {
    const e = criarEstado(fase);
    expect(etapaAtual(e).id).toBe('pedido');
    expect(rotuloEtapa(e)).toBe('Etapa 1/9 · Pedido do cliente');
    expect(e.vista).toBe('primeira-pessoa');
    expect(e.instalacao).toEqual({ pontos: [], caixas: [], circuitos: [], eletrodutos: [] });
    expect(e.montagem).toEqual({ caixas: {}, quadro: { trilho: [], ligacoes: [], decapados: {}, etiquetas: {}, tampa: false } });
  });

  it('a instalacao vazia ja e aceita pelo motor (reprova por pedido incompleto)', () => {
    const r = testarInstalacao(criarEstado(fase).instalacao, fase, regras);
    expect(r.aprovado).toBe(false);
    expect(r.falhas.length).toBe(fase.pedido.length);
    expect(r.falhas.every((f) => f.regra === 'pedido_completo' && f.tipo === 'incompleto')).toBe(true);
  });

  it('avanca e volta etapa sem alterar o estado original', () => {
    const e0 = criarEstado(fase);
    const e1 = avancarEtapa(e0);
    expect(e0.etapa).toBe(0);
    expect(etapaAtual(e1).id).toBe('marcar-pontos');
    expect(voltarEtapa(e1).etapa).toBe(0);
    expect(voltarEtapa(e0)).toBe(e0);
  });

  it('nao passa da ultima etapa', () => {
    let e = criarEstado(fase);
    for (let i = 0; i < 20; i++) e = avancarEtapa(e);
    expect(etapaAtual(e).id).toBe('testar');
    expect(ehUltimaEtapa(e)).toBe(true);
    expect(avancarEtapa(e)).toBe(e);
  });

  it('vai direto para uma etapa pelo id e recusa id invalido', () => {
    expect(irParaEtapa(criarEstado(fase), 'fios').etapa).toBe(5);
    expect(irParaEtapa(criarEstado(fase), 'modulos').etapa).toBe(6);
    expect(irParaEtapa(criarEstado(fase), 'quadro').etapa).toBe(7);
    expect(irParaEtapa(criarEstado(fase), 'testar').etapa).toBe(8);
    expect(() => irParaEtapa(criarEstado(fase), 'pintar')).toThrow();
  });

  it('alterna entre primeira pessoa e planta', () => {
    const e = alternarVista(criarEstado(fase));
    expect(e.vista).toBe('planta');
    expect(alternarVista(e).vista).toBe('primeira-pessoa');
  });

  it('criarJogo avisa os ouvintes quando o estado muda', () => {
    const jogo = criarJogo(fase);
    const ouvinte = vi.fn();
    const sair = jogo.assinar(ouvinte);
    jogo.aplicar(avancarEtapa);
    expect(ouvinte).toHaveBeenCalledTimes(1);
    expect(jogo.estado.etapa).toBe(1);
    jogo.aplicar(voltarEtapa);
    jogo.aplicar(voltarEtapa); // ja no inicio: nao muda, nao avisa
    expect(ouvinte).toHaveBeenCalledTimes(2);
    sair();
    jogo.aplicar(avancarEtapa);
    expect(ouvinte).toHaveBeenCalledTimes(2);
  });

  it('src/jogo nao importa three.js nem usa DOM', () => {
    const pasta = new URL('../src/jogo/', import.meta.url);
    const arquivos = readdirSync(pasta, { recursive: true }).filter((a) => a.endsWith('.js'));
    expect(arquivos).toEqual(expect.arrayContaining(['planta/geometria.js', 'planta/analise.js']));
    for (const arquivo of arquivos) {
      const codigo = readFileSync(new URL(arquivo, pasta), 'utf8');
      expect(codigo).not.toMatch(/(from\s+|import\s*\(\s*)['"]three/);
      expect(codigo).not.toMatch(/\b(document|window|globalThis|self|navigator|localStorage|sessionStorage|requestAnimationFrame|HTMLElement)\b/);
    }
  });
});
