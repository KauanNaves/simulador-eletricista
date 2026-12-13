// Plantas prontas (puro). Coordenadas dos eixos das paredes em cm.
import { criarProjeto } from './projeto.js';

const E = 15; // externa
const I = 12; // interna
const P = (id, x1, z1, x2, z2, espessuraCm = E) => ({ id, x1, z1, x2, z2, espessuraCm });

/**
 * Casa popular de 2 quartos (~54 m² internos): sala, cozinha, 2 quartos, banheiro, circulacao e area de
 * servico nos fundos (a casa fica em L). Sala aberta para a circulacao por uma linha virtual.
 */
export function modeloCasa2Quartos() {
  const p = criarProjeto({ id: `modelo-${Date.now().toString(36)}`, nome: 'Casa 2 quartos' });
  p.paredes = [
    P('p1', 0, 0, 860, 0),
    P('p2', 860, 0, 860, 820),
    P('p3', 620, 820, 860, 820),
    P('p4', 620, 640, 620, 820),
    P('p5', 0, 640, 860, 640),
    P('p6', 0, 0, 0, 640),
    P('p7', 300, 0, 300, 330, I),
    P('p8', 520, 0, 520, 640, I),
    P('p9', 300, 210, 520, 210, I),
    P('p10', 0, 330, 300, 330, I),
    P('p11', 520, 330, 860, 330, I),
    { id: 'p12', x1: 300, z1: 330, x2: 520, z2: 330, espessuraCm: 0, virtual: true },
  ];
  p.aberturas = [
    { id: 'porta1', tipo: 'porta', modelo: 'p90', paredeId: 'p5', centro: 130, dobradica: 'esquerda', lado: -1 },
    { id: 'porta2', tipo: 'porta', modelo: 'p80', paredeId: 'p7', centro: 270, dobradica: 'direita', lado: -1 },
    { id: 'porta3', tipo: 'porta', modelo: 'p70', paredeId: 'p9', centro: 460, dobradica: 'esquerda', lado: -1 },
    { id: 'porta4', tipo: 'porta', modelo: 'p80', paredeId: 'p8', centro: 270, dobradica: 'esquerda', lado: 1 },
    { id: 'porta5', tipo: 'porta', modelo: 'p80', paredeId: 'p8', centro: 400, dobradica: 'direita', lado: 1 },
    { id: 'porta6', tipo: 'porta', modelo: 'p80', paredeId: 'p5', centro: 680, dobradica: 'esquerda', lado: 1 },
    { id: 'porta7', tipo: 'porta', modelo: 'p80', paredeId: 'p3', centro: 800, dobradica: 'direita', lado: 1 },
    { id: 'janela1', tipo: 'janela', modelo: 'correr120', paredeId: 'p1', centro: 150 },
    { id: 'janela2', tipo: 'janela', modelo: 'basculante', paredeId: 'p1', centro: 450 },
    { id: 'janela3', tipo: 'janela', modelo: 'correr150', paredeId: 'p1', centro: 690 },
    { id: 'janela4', tipo: 'janela', modelo: 'correr150', paredeId: 'p5', centro: 360 },
    { id: 'janela5', tipo: 'janela', modelo: 'correr120', paredeId: 'p6', centro: 485 },
    { id: 'janela6', tipo: 'janela', modelo: 'correr120', paredeId: 'p2', centro: 485 },
    { id: 'janela7', tipo: 'janela', modelo: 'basculante', paredeId: 'p2', centro: 730 },
    { id: 'qd1', tipo: 'quadro', modelo: 'qd', paredeId: 'p8', centro: 585, lado: 1 },
  ];
  p.comodos = [
    { id: 'c1', x: 150, z: 165, tipo: 'quarto' },
    { id: 'c2', x: 410, z: 105, tipo: 'banheiro', box: { x: 300, z: 0, larguraCm: 90, profundidadeCm: 90 } },
    { id: 'c3', x: 410, z: 270, tipo: 'circulacao' },
    { id: 'c4', x: 690, z: 165, tipo: 'quarto' },
    { id: 'c5', x: 260, z: 485, tipo: 'sala' },
    { id: 'c6', x: 690, z: 485, tipo: 'cozinha' },
    { id: 'c7', x: 740, z: 730, tipo: 'servico' },
  ];
  return p;
}

/**
 * O banheiro de treino desenhado no editor (mesmas medidas internas de fases/banheiro.json):
 * banheiro 200 x 250, corredor 200 x 100, paredes de 15, porta de 70 e quadro no fundo do corredor.
 */
export function modeloBanheiroTreino() {
  const p = criarProjeto({ id: `treino-${Date.now().toString(36)}`, nome: 'Banheiro de treino' });
  p.mobiliar = false;
  p.paredes = [
    P('p1', -7.5, -7.5, 207.5, -7.5),
    P('p2', 207.5, -7.5, 207.5, 372.5),
    P('p3', -7.5, 372.5, 207.5, 372.5),
    P('p4', -7.5, -7.5, -7.5, 372.5),
    P('p5', -7.5, 257.5, 207.5, 257.5),
  ];
  p.aberturas = [
    { id: 'porta1', tipo: 'porta', modelo: 'p70', paredeId: 'p5', centro: 135, dobradica: 'direita', lado: -1 },
    { id: 'qd1', tipo: 'quadro', modelo: 'qd', paredeId: 'p3', centro: 50, lado: -1 },
  ];
  p.comodos = [
    { id: 'c1', x: 100, z: 125, tipo: 'banheiro', box: { x: 0, z: 0, larguraCm: 90, profundidadeCm: 90 } },
    { id: 'c2', x: 100, z: 315, tipo: 'circulacao' },
  ];
  return p;
}
