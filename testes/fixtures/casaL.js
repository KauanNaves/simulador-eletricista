// Planta pequena para testes da casa: sala em L (dois retangulos) e um quarto retangular.
// Sala = [0..400] x [0..300] + [0..200] x [300..500] (eixos das paredes); quarto = [400..600] x [0..300].
// Porta de entrada na parede de baixo da perna da sala, porta sala -> quarto, quadro na parede da esquerda.
import { criarProjeto } from '../../src/jogo/planta/projeto.js';

export const PAREDES_CASA_L = [
  { id: 'p1', x1: 0, z1: 0, x2: 600, z2: 0, espessuraCm: 15 },
  { id: 'p2', x1: 600, z1: 0, x2: 600, z2: 300, espessuraCm: 15 },
  { id: 'p3', x1: 200, z1: 300, x2: 600, z2: 300, espessuraCm: 15 },
  { id: 'p4', x1: 200, z1: 300, x2: 200, z2: 500, espessuraCm: 15 },
  { id: 'p5', x1: 0, z1: 500, x2: 200, z2: 500, espessuraCm: 15 },
  { id: 'p6', x1: 0, z1: 0, x2: 0, z2: 500, espessuraCm: 15 },
  { id: 'p7', x1: 400, z1: 0, x2: 400, z2: 300, espessuraCm: 12 },
];
export const ABERTURAS_CASA_L = [
  { id: 'porta1', tipo: 'porta', modelo: 'p90', paredeId: 'p5', centro: 100, dobradica: 'esquerda', lado: -1 },
  { id: 'porta2', tipo: 'porta', modelo: 'p80', paredeId: 'p7', centro: 150, dobradica: 'direita', lado: 1 },
  { id: 'qd1', tipo: 'quadro', modelo: 'qd', paredeId: 'p6', centro: 400, lado: 1 },
];
export const COMODOS_CASA_L = [
  { id: 'c1', x: 100, z: 400, tipo: 'sala' },
  { id: 'c2', x: 500, z: 150, tipo: 'quarto' },
];

export function projetoCasaL() {
  const p = criarProjeto({ id: 'casa-l', nome: 'Casa em L' });
  return { ...p, paredes: PAREDES_CASA_L.map((x) => ({ ...x })), aberturas: ABERTURAS_CASA_L.map((x) => ({ ...x })), comodos: COMODOS_CASA_L.map((x) => ({ ...x })) };
}
