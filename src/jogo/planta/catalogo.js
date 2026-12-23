// Catalogo da planta: tipos de comodo, portas, passagens, janelas, quadro, box, paredes baixas, pilar e ilha (cm). Puro.
import regras from '../../../regras/regras.json';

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

/** Passagem: vao na parede sem porta (com verga em cima). Liga os dois lados como uma porta sempre aberta. */
export const VAOS = {
  v80: { larguraCm: 80, alturaCm: 210, nome: 'Passagem 80' },
  v90: { larguraCm: 90, alturaCm: 210, nome: 'Passagem 90' },
  v120: { larguraCm: 120, alturaCm: 210, nome: 'Passagem 120' },
  v150: { larguraCm: 150, alturaCm: 210, nome: 'Passagem 150' },
  v200: { larguraCm: 200, alturaCm: 210, nome: 'Passagem 200' },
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
  if (ab.tipo === 'vao') {
    const v = VAOS[ab.modelo] ?? VAOS.v90;
    return { larguraCm: v.larguraCm, alturaCm: v.alturaCm, peitorilCm: 0 };
  }
  if (ab.tipo === 'janela') {
    const j = JANELAS[ab.modelo] ?? JANELAS.correr120;
    return { larguraCm: j.larguraCm, alturaCm: j.alturaCm, peitorilCm: j.peitorilCm };
  }
  return { larguraCm: QUADRO.larguraCm, alturaCm: QUADRO.alturaCm, peitorilCm: QUADRO.yCentroCm - QUADRO.alturaCm / 2 };
}

export const nomeAbertura = (ab) =>
  ab.tipo === 'porta' ? PORTAS[ab.modelo]?.nome ?? 'Porta' : ab.tipo === 'vao' ? VAOS[ab.modelo]?.nome ?? 'Passagem' : ab.tipo === 'janela' ? `Janela ${JANELAS[ab.modelo]?.nome ?? ''}`.trim() : 'Quadro de distribuição';

/** Balcao / meia-parede (regras.json -> obraCivil.balcao): bloco ceramico baixo com tampo de granito. */
export const BALCAO = Object.freeze({ ...regras.obraCivil.balcao, tampo: Object.freeze({ ...regras.obraCivil.balcao.tampo }) });
/** Eletroduto no contrapiso (regras.json -> obraCivil.eletrodutoPiso): eixo abaixo da face do contrapiso. */
export const PISO_ELETRODUTO = Object.freeze({ ...regras.obraCivil.eletrodutoPiso });
/** Meia-parede: igual ao balcao, sem o tampo de granito e com outra faixa de altura. */
export const MEIA_PAREDE = Object.freeze({ ...regras.obraCivil.meiaParede });
/** Ilha de cozinha (bloco solto com tampo). */
export const ILHA = Object.freeze({ ...regras.obraCivil.ilha });
const naFaixa = (F, cm) => Math.max(F.alturaMinCm, Math.min(F.alturaMaxCm, Math.round((Number(cm) || F.alturaPadraoCm) / PASSO_CM) * PASSO_CM));
export const alturaBalcao = (cm) => naFaixa(BALCAO, cm);
export const alturaMeiaParede = (cm) => naFaixa(MEIA_PAREDE, cm);
export const alturaIlha = (cm) => naFaixa(ILHA, cm);

/** Blocos soltos da planta (projeto.blocos): pilar (do piso a laje) e ilha (baixa, com tampo). Medidas em cm. */
export const TIPOS_BLOCO = Object.freeze({
  pilar: { nome: 'Pilar', tamanhos: [[20, 20], [15, 30], [20, 40], [30, 30], [40, 40]] },
  ilha: { nome: 'Ilha', tamanhos: [[120, 60], [150, 80], [180, 90], [240, 100]] },
});
export const BLOCO_MIN_CM = 15;
export const BLOCO_MAX_CM = 300;

/** Nome da parede baixa para as mensagens: { nome, de: 'do balcão', em: 'no balcão' }. */
export function nomeBaixa(s) {
  if (s.ilha) return { nome: 'ilha', de: 'da ilha', em: 'na ilha' };
  return s.semTampo ? { nome: 'meia-parede', de: 'da meia-parede', em: 'na meia-parede' } : { nome: 'balcão', de: 'do balcão', em: 'no balcão' };
}

/** Tipos de parede do editor: Externa, Interna, Meia-parede, Balcao (meia-parede com tampo) e Divisao (sem parede). */
export const TIPOS_PAREDE = Object.freeze({
  externa: { nome: 'Externa 15', campos: { espessuraCm: 15 } },
  interna: { nome: 'Interna 12', campos: { espessuraCm: 12 } },
  divisao: { nome: 'Divisão (sem parede)', campos: { virtual: true } },
  meia: { nome: 'Meia-parede', campos: { balcao: true, semTampo: true } },
  balcao: { nome: 'Balcão', campos: { balcao: true } },
});
/** Tipo da parede salva: 'externa' | 'interna' | 'divisao' | 'meia' | 'balcao'. */
export const tipoParede = (p) => (p.virtual ? 'divisao' : p.balcao ? (p.semTampo ? 'meia' : 'balcao') : p.espessuraCm === 12 ? 'interna' : 'externa');
