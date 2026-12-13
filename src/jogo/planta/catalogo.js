// Catalogo da planta: tipos de comodo, portas, janelas, quadro e box (cm). Puro.

export const TIPOS_COMODO = {
  sala: { nome: 'Sala', molhada: false, cor: '#efe2c6' },
  quarto: { nome: 'Quarto', molhada: false, cor: '#dfe6d2' },
  cozinha: { nome: 'Cozinha', molhada: false, cor: '#f1d9c9' },
  banheiro: { nome: 'Banheiro', molhada: true, cor: '#cfe3ec' },
  servico: { nome: 'Área de serviço', molhada: true, cor: '#d6dcec' },
  circulacao: { nome: 'Circulação', molhada: false, cor: '#e6e2da' },
  varanda: { nome: 'Varanda', molhada: false, cor: '#e3e7d9' },
};

export const PORTAS = {
  p60: { larguraCm: 60, alturaCm: 210, nome: 'Porta 60' },
  p70: { larguraCm: 70, alturaCm: 210, nome: 'Porta 70' },
  p80: { larguraCm: 80, alturaCm: 210, nome: 'Porta 80' },
  p90: { larguraCm: 90, alturaCm: 210, nome: 'Porta 90' },
};

export const JANELAS = {
  basculante: { larguraCm: 60, alturaCm: 60, peitorilCm: 150, nome: 'Basculante 60×60' },
  correr120: { larguraCm: 120, alturaCm: 100, peitorilCm: 110, nome: 'Correr 120×100' },
  correr150: { larguraCm: 150, alturaCm: 120, peitorilCm: 100, nome: 'Correr 150×120' },
};

/** Quadro de distribuicao: sobreposto a face da parede, centro a 150 cm do piso. */
export const QUADRO = { larguraCm: 30, alturaCm: 40, yCentroCm: 150, profundidadeCm: 9 };

export const BOXES = [
  { larguraCm: 80, profundidadeCm: 80 },
  { larguraCm: 90, profundidadeCm: 90 },
  { larguraCm: 100, profundidadeCm: 100 },
  { larguraCm: 80, profundidadeCm: 120 },
  { larguraCm: 100, profundidadeCm: 120 },
];
export const BOX_MIN = { larguraCm: 80, profundidadeCm: 80 };
export const BOX_MAX = { larguraCm: 120, profundidadeCm: 120 }; // 100 x 120 em qualquer sentido

export const PE_DIREITO = { min: 250, max: 300, padrao: 270 };
export const PASSO_CM = 5;

/** Medidas da abertura: { larguraCm, alturaCm, peitorilCm } (quadro: faixa vertical do quadro). */
export function medidasAbertura(ab) {
  if (ab.tipo === 'porta') {
    const p = PORTAS[ab.modelo] ?? PORTAS.p80;
    return { larguraCm: p.larguraCm, alturaCm: p.alturaCm, peitorilCm: 0 };
  }
  if (ab.tipo === 'janela') {
    const j = JANELAS[ab.modelo] ?? JANELAS.correr120;
    return { larguraCm: j.larguraCm, alturaCm: j.alturaCm, peitorilCm: j.peitorilCm };
  }
  return { larguraCm: QUADRO.larguraCm, alturaCm: QUADRO.alturaCm, peitorilCm: QUADRO.yCentroCm - QUADRO.alturaCm / 2 };
}

export const nomeAbertura = (ab) =>
  ab.tipo === 'porta' ? PORTAS[ab.modelo]?.nome ?? 'Porta' : ab.tipo === 'janela' ? `Janela ${JANELAS[ab.modelo]?.nome ?? ''}`.trim() : 'Quadro de distribuição';
