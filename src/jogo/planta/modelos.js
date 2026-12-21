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

/** Id fixo da Casa pequena do Livre (o save do Livre e por fase: `casa-casa-pequena`). */
export const ID_CASA_PEQUENA = 'casa-pequena';

/**
 * Rodada 20: "Casa pequena" — casa popular de ~52 m² construidos (8,00 x 6,50 m nos eixos, ~47 m² internos):
 * sala e cozinha integradas pelo balcao (meia-parede) com passagem livre perto da fachada, 2 quartos e o banheiro
 * com box no fundo (o hall faz parte da sala), area de servico ao lado da cozinha com porta para o quintal.
 * Externas de 15 cm, internas de 12. O quadro da planta fica na sala, na fachada ao lado da porta de entrada: no
 * Livre ele vira a posicao do padrao de entrada (padraoDaFase: parede externa). Frente = z 650 (rua).
 * O modelo e sempre uma copia nova (quem edita a copia nao muda o modelo).
 */
export function modeloCasaPequena({ id = ID_CASA_PEQUENA, nome = 'Casa pequena', mobiliar = true } = {}) {
  const p = criarProjeto({ id, nome });
  p.mobiliar = mobiliar;
  p.paredes = [
    P('p1', 0, 0, 800, 0), // fundo
    P('p2', 800, 0, 800, 650), // lateral direita (quintal)
    P('p3', 0, 650, 800, 650), // fachada
    P('p4', 0, 0, 0, 650), // lateral esquerda
    P('p5', 310, 0, 310, 320, I), // quarto 1 | banheiro e hall
    P('p6', 480, 0, 480, 320, I), // banheiro e hall | quarto 2
    P('p7', 310, 220, 480, 220, I), // banheiro | hall
    P('p8', 0, 320, 310, 320, I), // quarto 1 | sala
    P('p9', 480, 320, 800, 320, I), // quarto 2 | cozinha e servico
    { id: 'p10', x1: 480, z1: 320, x2: 480, z2: 530, espessuraCm: 15, balcao: true, alturaCm: 110 }, // balcao sala | cozinha
    { id: 'p11', x1: 480, z1: 530, x2: 480, z2: 650, espessuraCm: 0, virtual: true }, // passagem livre
    P('p12', 670, 320, 670, 650, I), // cozinha | servico
  ];
  p.aberturas = [
    { id: 'porta1', tipo: 'porta', modelo: 'p90', paredeId: 'p3', centro: 150, dobradica: 'esquerda', lado: -1 }, // entrada (sala)
    { id: 'porta2', tipo: 'porta', modelo: 'p80', paredeId: 'p5', centro: 270, dobradica: 'direita', lado: -1 }, // quarto 1
    { id: 'porta3', tipo: 'porta', modelo: 'p70', paredeId: 'p7', centro: 420, dobradica: 'esquerda', lado: -1 }, // banheiro
    { id: 'porta4', tipo: 'porta', modelo: 'p80', paredeId: 'p6', centro: 270, dobradica: 'esquerda', lado: 1 }, // quarto 2
    { id: 'porta5', tipo: 'porta', modelo: 'p70', paredeId: 'p12', centro: 410, dobradica: 'esquerda', lado: 1 }, // cozinha -> servico
    { id: 'porta6', tipo: 'porta', modelo: 'p80', paredeId: 'p2', centro: 560, dobradica: 'direita', lado: -1 }, // servico -> quintal
    { id: 'janela1', tipo: 'janela', modelo: 'correr120', paredeId: 'p1', centro: 155 }, // quarto 1
    { id: 'janela2', tipo: 'janela', modelo: 'basculante', paredeId: 'p1', centro: 420 }, // banheiro
    { id: 'janela3', tipo: 'janela', modelo: 'correr120', paredeId: 'p1', centro: 640 }, // quarto 2
    { id: 'janela4', tipo: 'janela', modelo: 'correr150', paredeId: 'p3', centro: 380 }, // sala
    { id: 'janela5', tipo: 'janela', modelo: 'correr120', paredeId: 'p3', centro: 575 }, // cozinha
    { id: 'janela6', tipo: 'janela', modelo: 'basculante', paredeId: 'p3', centro: 735 }, // servico
    { id: 'qd1', tipo: 'quadro', modelo: 'qd', paredeId: 'p3', centro: 255, lado: -1 }, // sala, ao lado da entrada
  ];
  p.comodos = [
    { id: 'c1', x: 155, z: 160, tipo: 'quarto' },
    { id: 'c2', x: 395, z: 110, tipo: 'banheiro', box: { x: 310, z: 0, larguraCm: 90, profundidadeCm: 90 } },
    { id: 'c3', x: 640, z: 160, tipo: 'quarto' },
    { id: 'c4', x: 240, z: 485, tipo: 'sala' },
    { id: 'c5', x: 575, z: 485, tipo: 'cozinha' },
    { id: 'c6', x: 735, z: 485, tipo: 'servico' },
  ];
  return p;
}

/** Copia editavel da Casa pequena para "Minhas casas" (id novo; o modelo nao muda). */
export const copiaCasaPequena = () => modeloCasaPequena({ id: `casa-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}` });
