// Icones dos produtos do Livre (src/ui/icones.js): todo item do catalogo tem SVG proprio e valido; o rolo de fio
// muda com a cor e com a bitola.
import { describe, it, expect } from 'vitest';
import { Resvg } from '@resvg/resvg-js';
import regras from '../regras/regras.json';
import { catalogoLivre } from '../src/jogo/livre.js';
import { iconeDe, iconeFio, iconeGenerico, categoriaDoId, ICONES_EXTRAS } from '../src/ui/icones.js';

const catalogo = catalogoLivre(regras);
const semIds = (svg) => svg.replace(/ic[0-9a-z]+-/g, 'X-');

describe('icones do modo Livre', () => {
  it('todo item do catalogo tem icone SVG com viewBox', () => {
    expect(catalogo.length).toBeGreaterThan(40);
    for (const item of catalogo) {
      const svg = iconeDe(item.id);
      expect(svg.startsWith('<svg'), item.id).toBe(true);
      expect(svg).toMatch(/viewBox="0 0 64 64"/);
      expect(svg.endsWith('</svg>')).toBe(true);
    }
  });

  it('todo icone e um SVG que o renderizador abre (XML valido) e desenha algo', () => {
    for (const id of [...catalogo.map((i) => i.id), ...ICONES_EXTRAS, 'quadro:x', 'ponto:nao-existe', 'zzz']) {
      const r = new Resvg(iconeDe(id, { prefixo: 't' }), { fitTo: { mode: 'width', value: 32 }, font: { loadSystemFonts: false } });
      const px = r.render().pixels;
      let opacos = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 40) opacos++;
      expect(opacos, id).toBeGreaterThan(40);
    }
  });

  it('item sem desenho proprio cai no generico da categoria', () => {
    expect(categoriaDoId('ponto:nao-existe')).toBe('pontos');
    expect(semIds(iconeDe('ponto:nao-existe'))).toBe(semIds(iconeGenerico('pontos')));
    expect(semIds(iconeDe('ferr:alicate'))).toBe(semIds(iconeGenerico('ferramentas')));
    expect(iconeDe(undefined).startsWith('<svg')).toBe(true);
  });

  it('itens diferentes tem icones diferentes (nenhum ficou com o generico sem querer)', () => {
    const vistos = new Map();
    for (const item of catalogo) {
      const s = semIds(iconeDe(item.id));
      expect(vistos.get(s), `${item.id} igual a ${vistos.get(s)}`).toBeUndefined();
      vistos.set(s, item.id);
      expect(s, item.id).not.toBe(semIds(iconeGenerico(item.categoria)));
    }
  });

  it('ids internos sao unicos por chamada (o mesmo item na barra e no menu)', () => {
    const a = iconeDe('dj:1:C:10');
    const b = iconeDe('dj:1:C:10');
    const idsA = [...a.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    const idsB = [...b.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
    expect(idsA.length).toBeGreaterThan(0);
    expect(idsA.some((id) => idsB.includes(id))).toBe(false);
    expect(semIds(a)).toBe(semIds(b));
  });

  it('o disjuntor mostra curva e corrente; a tomada de 20 A tem furos maiores e "20A"', () => {
    expect(iconeDe('dj:1:B:16')).toContain('>B16<');
    expect(iconeDe('dj:2:C:40')).toContain('>C40<');
    expect(iconeDe('idr:25')).toContain('>T<'); // botao de teste
    const t10 = iconeDe('ponto:tomada-10');
    const t20 = iconeDe('ponto:tomada-20');
    expect(t20).toContain('20A');
    expect(t10).not.toContain('20A');
    const raio = (svg) => Number(svg.match(/fill="#141416"/) && svg.match(/r="([\d.]+)" fill="#141416"/)[1]);
    expect(raio(t20)).toBeGreaterThan(raio(t10));
  });

  it('o rolo de fio muda com a cor e com a bitola (mais grosso e com o numero)', () => {
    const p = { prefixo: 'f' };
    const cores = ['preto', 'vermelho', 'azul-claro', 'verde-amarelo', 'branco'];
    const porCor = new Set(cores.map((c) => iconeFio(c, 2.5, 'f')));
    expect(porCor.size).toBe(cores.length);
    expect(iconeFio('verde-amarelo', 2.5, 'f')).toContain('#f2cf1d'); // listra amarela
    expect(iconeDe('fio:1.5:preto', p)).toContain('>1,5<');
    expect(iconeDe('fio:10:preto', p)).toContain('>10<');
    const espessura = (svg) => Number(svg.match(/stroke-linecap="round"\/>/) && [...svg.matchAll(/stroke-width="([\d.]+)" stroke-linecap="round"/g)][1][1]);
    expect(espessura(iconeDe('fio:10:preto', p))).toBeGreaterThan(espessura(iconeDe('fio:4:preto', p)));
    expect(espessura(iconeDe('fio:4:preto', p))).toBeGreaterThan(espessura(iconeDe('fio:1.5:preto', p)));
    expect(iconeDe('fio:2.5:vermelho', p)).not.toBe(iconeDe('fio:6:vermelho', p));
  });
});
