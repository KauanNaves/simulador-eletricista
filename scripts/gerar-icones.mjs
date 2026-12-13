// Gera os icones do app (PWA) a partir de SVG, sem baixar nada: raio amarelo #f2b705 sobre fundo
// escuro #15171b, o mesmo desenho do favicon. Uso: node scripts/gerar-icones.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const FUNDO = '#15171b';
const RAIO = '#f2b705';
const CAMINHO = 'M18.5 3 7 18h7l-1.5 11L25 13h-7.2z'; // raio do favicon (caixa 32×32)

// Icone comum: cantos arredondados, como o favicon.
const comum = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="${FUNDO}"/><path d="${CAMINHO}" fill="${RAIO}"/></svg>`;
// Maskable: fundo ate a borda e o raio dentro da zona segura (circulo de 80% no centro).
const mascaravel = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" fill="${FUNDO}"/>
  <g transform="translate(16 16) scale(0.62) translate(-16 -16)"><path d="${CAMINHO}" fill="${RAIO}"/></g></svg>`;

const saida = new URL('../public/icones/', import.meta.url);
mkdirSync(saida, { recursive: true });
const png = (svg, px) => new Resvg(svg, { fitTo: { mode: 'width', value: px } }).render().asPng();
for (const [nome, svg, px] of [
  ['icone-192.png', comum, 192],
  ['icone-512.png', comum, 512],
  ['icone-maskable-512.png', mascaravel, 512],
  ['apple-touch-icon.png', mascaravel, 180],
]) {
  writeFileSync(new URL(nome, saida), png(svg, px));
  console.log('gerado', nome);
}
writeFileSync(new URL('icone.svg', saida), comum);
