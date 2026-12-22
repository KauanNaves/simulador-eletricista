// Icones dos aparelhos da tomada (rodada 23), no mesmo estilo de src/ui/icones.js (SVG inline 64x64, gradientes com
// ids proprios, sem filtro). iconeAparelho(id) sempre devolve um SVG: id sem desenho recebe um plugue.
import { novoSvg, sombra, bloco, PALETA, tom } from './icones.js';

const r = (x, y, w, h, fill, rx = 1.5, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${extra}/>`;
const c = (cx, cy, raio, fill, extra = '') => `<circle cx="${cx}" cy="${cy}" r="${raio}" fill="${fill}" ${extra}/>`;
const p = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const l = (d, cor, w = 2.5) => `<path d="${d}" fill="none" stroke="${cor}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const tinta = (s, nome, cor) => s.lin(nome, [[0, tom(cor, 0.25)], [1, tom(cor, -0.2)]]);
/** Bloco 3/4 numa cor. */
const bl = (s, x, y, w, h, cor, o = {}) => bloco(s, x, y, w, h, { d: 5, r: 2, frente: tinta(s, `f${cor.slice(1)}`, cor), lado: tom(cor, -0.35), topo: tom(cor, 0.35), ...o });
const tela = (s) => s.lin('tela', [[0, '#7cc4ff'], [1, '#1f5fae']], [0, 0, 1, 1]);
const vidro = (s) => s.lin('vidro', PALETA.escuro);
const metal = (s) => s.lin('metal', PALETA.metal, [0, 0, 1, 0]);
const BR = '#eeebe3', PR = '#3b3e45', VM = '#c8372d', AM = '#f2b705', VD = '#2f7d5b', AZ = '#2f6db5', LED = '#3fe06a';
/** Ferramenta de mao: cabo na cor + corpo. */
const furad = (s, cor) => p('M10 18h30a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H26l-4 20H11l3-20a6 6 0 0 1-6-6v-8z', tinta(s, 'corpo', cor));

const DESENHO = {
  geladeira: (s) => bl(s, 16, 7, 28, 50, BR) + r(16, 24, 28, 1.4, '#9c978b', 0) + r(38, 13, 2.4, 8, metal(s)) + r(38, 28, 2.4, 13, metal(s)),
  tv: (s) => r(5, 12, 54, 34, PR, 2.5) + r(7.5, 14.5, 49, 28, tela(s), 1) + p('M22 46h20l4 8H18z', '#24262b') + c(53, 44.3, 0.9, LED),
  ferro: (s) => p('M6 48c2-14 14-20 30-20h16l5 20z', tinta(s, 'c', AZ)) + p('M5 48h53v5H5z', metal(s)) + l('M24 27c0-10 6-12 14-12h10l4 13', PR, 5),
  'micro-ondas': (s) => bl(s, 5, 18, 49, 32, BR) + r(9, 22, 31, 24, vidro(s)) + r(43, 22, 8, 5, '#12351f', 0.8) + r(44, 23.4, 5, 2, LED, 0.5) + [31, 36, 41].map((y) => c(45, y, 1.5, '#8a877f') + c(49.5, y, 1.5, '#8a877f')).join(''),
  ar: (s) => bl(s, 4, 18, 52, 20, BR) + r(8, 31, 44, 4, '#6d727a', 1) + r(44, 22, 7, 3, LED, 0.8) + [16, 29, 42].map((x) => l(`M${x} 43c-3 4 3 6 0 11`, '#7cc4ff', 2)).join(''),
  'air-fryer': (s) => p('M15 14c0-6 34-6 34 0l4 36a5 5 0 0 1-5 5H16a5 5 0 0 1-5-5z', tinta(s, 'c', PR)) + r(17, 31, 30, 18, '#24262b', 3) + r(27, 35, 10, 12, metal(s), 3) + c(32, 21, 4.5, '#12351f') + c(32, 21, 2, LED),
  'forno-eletrico': (s) => bl(s, 4, 16, 50, 36, PR) + r(8, 21, 34, 26, '#ff8a2a', 1.5) + r(8, 21, 34, 26, vidro(s), 1.5, 'opacity="0.6"') + l('M10 28h30M10 39h30', '#ffb066', 1.5) + r(10, 18, 30, 1.8, metal(s)) + [25, 34, 43].map((y) => c(48, y, 2.6, '#d9d5ca')).join(''),
  inducao: (s) => p('M10 18h44l7 30H3z', vidro(s)) + p('M3 48h58v4H3z', '#6a6f77') + ['20 33', '44 33'].map((q) => { const [x, y] = q.split(' '); return `<ellipse cx="${x}" cy="${y}" rx="9" ry="6.5" fill="none" stroke="#ff5a3c" stroke-width="2"/>`; }).join('') + r(27, 43, 10, 2, LED, 1),
  chaleira: (s) => p('M20 18h22l5 34H15z', metal(s)) + r(13, 50, 36, 5, PR) + l('M44 20c10 0 12 8 8 24', PR, 4) + p('M20 20l-9-1 6 9z', '#8a8f97') + r(25, 13, 12, 5, PR),
  cafeteira: (s) => bl(s, 12, 8, 36, 12, PR) + r(38, 18, 10, 30, tinta(s, 'c', PR)) + r(10, 47, 40, 7, PR) + p('M14 26h20v14a6 6 0 0 1-6 6h-8a6 6 0 0 1-6-6z', '#cfe3ee') + p('M14 34h20v6a6 6 0 0 1-6 6h-8a6 6 0 0 1-6-6z', '#5b3218') + c(43, 14, 1.6, '#ff5a3c'),
  liquidificador: (s) => p('M19 8h26l-4 30H23z', '#bfe0ee') + p('M21 22h22l-2 16H23z', '#ef7d5a') + r(18, 5, 28, 4, PR) + p('M20 39h24l4 17H16z', tinta(s, 'c', VM)) + c(32, 48, 3.4, '#f1eee6') + l('M44 13h7v14l-8 4', '#8fb4c4', 2.5),
  sanduicheira: (s) => p('M8 24c0-8 48-8 48 0v8H8z', tinta(s, 'c', PR)) + r(8, 33, 48, 3, '#d99b52', 1) + r(8, 37, 48, 12, tinta(s, 'c', PR), 4) + r(25, 27, 14, 14, metal(s), 3) + c(49, 25, 1.7, '#ff5a3c') + c(44, 25, 1.7, LED),
  bebedouro: (s) => p('M23 4h18l2 16H21z', '#9fd4f5') + bl(s, 17, 20, 28, 37, BR) + r(21, 26, 20, 12, '#6d727a') + r(25, 26, 3.5, 5, AZ, 0.8) + r(33.5, 26, 3.5, 5, VM, 0.8),
  videogame: (s) => bl(s, 6, 14, 40, 15, PR) + r(10, 20, 18, 2, '#101114', 1) + c(41, 21, 1.6, LED) + p('M20 38h26c8 0 12 16 7 18-4 1-6-6-9-6H24c-3 0-5 7-9 6-5-2-3-18 5-18z', tinta(s, 'g', '#e9e6de')) + l('M23 41v6M20 44h6', '#4a4d54', 2) + c(43, 42, 1.8, VM) + c(47, 46, 1.8, AZ),
  som: (s) => bl(s, 17, 6, 28, 50, PR) + c(31, 18, 6, '#17181b') + c(31, 18, 2.4, '#8a8f97') + c(31, 39, 10.5, '#17181b') + c(31, 39, 7, '#33363d') + c(31, 39, 3, '#8a8f97') + c(41, 9.5, 1, LED),
  roteador: (s) => l('M16 38V13M48 38V13', PR, 3.4) + bl(s, 7, 36, 46, 13, BR) + [15, 22, 29, 36].map((x) => c(x, 43, 1.7, LED)).join('') + l('M25 24c4-4 10-4 14 0M21 19c6-7 16-7 22 0', '#7cc4ff', 2.2),
  ventilador: (s) => r(30, 38, 4, 16, metal(s)) + r(18, 53, 28, 5, PR, 2.5) + c(32, 24, 19, '#dfe8ee') + [0, 120, 240].map((g) => `<path d="M32 24c-8-4-8-14 0-16 7 2 6 11 0 16z" fill="${AZ}" transform="rotate(${g} 32 24)"/>`).join('') + c(32, 24, 3.4, PR) + `<circle cx="32" cy="24" r="19" fill="none" stroke="#6a6f77" stroke-width="2"/>`,
  carregador: (s) => r(8, 14, 18, 22, tinta(s, 'c', BR), 4) + r(12, 8, 2.8, 7, metal(s), 1) + r(19, 8, 2.8, 7, metal(s), 1) + l('M17 36v10c0 10 14 10 19 6', '#cfcabd', 2.4) + r(37, 14, 20, 38, PR, 3) + r(39, 18, 16, 29, tela(s), 1) + p('M48 23l-6 11h5l-2 9 7-12h-5z', AM),
  notebook: (s) => r(11, 12, 42, 29, PR, 2.5) + r(14, 15, 36, 23, tela(s), 1) + p('M9 42h46l5 9H4z', metal(s)) + p('M14 44h36l2 4H12z', '#4a4d54'),
  computador: (s) => r(4, 13, 36, 26, PR, 2) + r(6.5, 15.5, 31, 20, tela(s), 1) + p('M18 39h8l3 9H15z', '#4a4d54') + bl(s, 43, 10, 13, 40, PR) + c(49.5, 17, 2, LED) + r(46, 24, 7, 1.6, '#8a8f97', 0.8) + r(8, 51, 30, 4, '#cfcabd'),
  abajur: (s) => p('M20 8h24l8 24H12z', s.lin('cup', [[0, '#ffe9ae'], [1, '#f5b94a']])) + r(30.5, 32, 3, 18, metal(s)) + `<ellipse cx="32" cy="53" rx="12" ry="4" fill="${PR}"/>` + p('M22 35h20l4 8H18z', '#ffe9ae', 'opacity="0.35"'),
  aquecedor: (s) => bl(s, 8, 13, 44, 38, BR) + r(12, 18, 36, 26, '#4a2018') + [23, 31, 39].map((y) => l(`M15 ${y}h30`, '#ff6a2a', 3)).join('') + r(12, 51, 7, 5, PR) + r(41, 51, 7, 5, PR),
  secador: (s) => p('M9 13h31a11 11 0 0 1 0 22H9z', tinta(s, 'c', '#c04f8a')) + r(4, 14, 7, 20, PR) + p('M32 33h12l-4 24H30z', tinta(s, 'c2', '#8e3465')) + c(42, 24, 5, '#5e2243') + r(34, 40, 4, 6, '#f1eee6'),
  prancha: (s) => p('M8 20l44 8v5L6 28z', tinta(s, 'c', PR)) + p('M6 45l46-12v-3L6 36z', tinta(s, 'd', '#8a4a9e')) + p('M8 27l24 3-1 2L8 31z', '#e0a45a') + c(47, 31, 2, '#ff5a3c') + l('M52 31c8 0 6 14 2 20', '#24262b', 2.4),
  barbeador: (s) => p('M22 24h20l-2 28a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z', tinta(s, 'c', AZ)) + p('M18 8h28l-3 16H21z', PR) + [25, 32, 39].map((x) => c(x, 13, 3.4, metal(s))).join('') + r(29, 32, 6, 8, '#e9e6de', 3) + c(32, 47, 1.6, LED),
  lavadora: (s) => bl(s, 11, 8, 38, 49, BR) + r(14, 11, 32, 7, '#c9d3da') + c(41, 14.5, 2, PR) + r(17, 13, 10, 3, LED, 0.8) + c(30, 38, 13, '#8a8f97') + c(30, 38, 10, s.rad('agua', [[0, '#a9dbf7'], [1, '#2f6db5']])) + l('M22 39c4-4 6 3 9 0s5 2 8-1', '#fff', 1.8),
  aspirador: (s) => p('M8 40a14 14 0 0 1 28 0v10H8z', tinta(s, 'c', VM)) + c(14, 51, 5, PR) + c(31, 51, 5, PR) + l('M32 32c4-20 14-22 16-10l4 28', '#4a4d54', 3.5) + p('M44 50h16v5H44z', PR) + c(22, 39, 4, '#f1eee6'),
  'lava-jato': (s) => bl(s, 8, 24, 26, 28, AM) + c(14, 54, 5, PR) + l('M20 24V11h14', PR, 3) + l('M34 40c10 4 6-14 14-14', PR, 2.6) + p('M44 20l12 4-2 5-12-4z', PR) + l('M58 27l4 2M57 31l3 4M59 23l4-1', '#7cc4ff', 2),
  furadeira: (s) => furad(s, VD) + r(44, 22, 6, 8, metal(s), 1) + r(50, 24.8, 11, 2.4, '#8a8f97', 1) + r(24, 35, 4, 6, '#17181b'),
  esmerilhadeira: (s) => r(4, 25, 38, 13, tinta(s, 'c', VD), 5) + r(36, 21, 12, 18, metal(s), 2) + `<ellipse cx="46" cy="42" rx="16" ry="4.5" fill="#4a4d54"/><ellipse cx="46" cy="41" rx="16" ry="4" fill="#8a8f97"/>` + l('M42 21V9', PR, 5) + r(12, 28, 10, 3, '#17181b'),
  serra: (s) => c(38, 38, 18, metal(s)) + c(38, 38, 4, '#4a4d54') + p('M20 36a18 18 0 0 1 36 0z', tinta(s, 'c', AZ)) + r(4, 18, 28, 13, tinta(s, 'd', AZ), 5) + r(6, 38, 54, 3.4, '#6a6f77', 1) + l('M12 18c0-9 14-9 16 0', PR, 4),
  compressor: (s) => r(6, 32, 48, 18, tinta(s, 'c', VM), 9) + c(16, 54, 5, PR) + r(42, 49, 4, 9, PR) + bl(s, 16, 15, 18, 15, PR) + c(44, 24, 5.5, '#f1eee6', 'stroke="#4a4d54" stroke-width="1.5"') + l('M44 24l2.4-2.8', VM, 1.4) + r(43, 29, 2, 4, '#8a8f97', 0),
  benjamim: (s) => r(28, 46, 2.8, 11, metal(s), 1) + r(34, 46, 2.8, 11, metal(s), 1) + p('M8 12h48v20H43v15H21V32H8z', tinta(s, 'c', BR)) + ['16 22', '32 22', '48 22'].map((q) => { const [x, y] = q.split(' ').map(Number); return c(x, y, 5.6, '#cfcabd') + c(x - 2.4, y, 1.1, '#2b2d32') + c(x + 2.4, y, 1.1, '#2b2d32'); }).join(''),
  extensao: (s) => bl(s, 4, 28, 52, 15, BR) + [12, 23, 34, 45].map((x) => c(x, 35.5, 4.4, '#cfcabd') + c(x - 1.8, 35.5, 0.9, '#2b2d32') + c(x + 1.8, 35.5, 0.9, '#2b2d32')).join('') + r(51, 33, 3, 5, VM, 0.6) + l('M6 28C2 10 24 8 28 16s16 4 20-4', PR, 2.6),
};
const plugue = (s) => r(20, 26, 24, 18, tinta(s, 'c', PR), 4) + r(24, 14, 4, 13, metal(s), 1.5) + r(36, 14, 4, 13, metal(s), 1.5) + l('M32 44v12', PR, 4);

/** SVG (string) do aparelho; sem desenho: um plugue. prefixo fixa os ids internos (testes). */
export function iconeAparelho(id, prefixo) {
  const s = novoSvg(prefixo);
  return s.fim(sombra(s, 32, 58.5, 24, 3.2) + (DESENHO[id] ?? plugue)(s));
}
