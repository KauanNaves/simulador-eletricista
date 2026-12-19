// Camera em primeira pessoa com a visao de uma pessoa real (sem three.js: testavel).
// Olhos a 158 cm (pessoa de ~1,70 m). FOV horizontal fixo de ~80° em telas largas; o vertical sai da
// proporcao da tela e fica entre 50° e 70° (celular deitado: 50°; em pe: 70°).

export const ALTURA_OLHOS_CM = 158;
export const FOV_HORIZONTAL_GRAUS = 80;
export const FOV_VERTICAL_MIN_GRAUS = 50;
export const FOV_VERTICAL_MAX_GRAUS = 70;

const RAD = Math.PI / 180;

/** FOV vertical (graus) para a proporcao largura/altura, mantendo o horizontal em ~80°. */
export function fovVertical(aspecto) {
  const a = aspecto > 0 && Number.isFinite(aspecto) ? aspecto : 16 / 9;
  const v = (2 * Math.atan(Math.tan((FOV_HORIZONTAL_GRAUS / 2) * RAD) / a)) / RAD;
  return Math.min(FOV_VERTICAL_MAX_GRAUS, Math.max(FOV_VERTICAL_MIN_GRAUS, v));
}

/** FOV horizontal (graus) que resulta de um vertical e de uma proporcao. */
export function fovHorizontal(fovVerticalGraus, aspecto) {
  return (2 * Math.atan(Math.tan((fovVerticalGraus / 2) * RAD) * aspecto)) / RAD;
}

// Balanco de caminhada (head bob): sutil, sobe e desce ±0,6 cm, um ciclo por passada (~150 cm: andando a
// 320 cm/s da ~2 ciclos por segundo; com 70 cm e a velocidade nova tremia a 4,6 Hz). Desliga no menu ☰.
// Parado, volta suave ao zero e fica em zero.
export const BALANCO_CM = 0.6;
export const PASSO_CM = 150;
const ENTRADA_POR_S = 6; // quanto rapido o balanco entra/sai (1/s)

export function criarBalanco() {
  return { fase: 0, intensidade: 0 };
}

/**
 * Avanca o balanco: distanciaCm andada neste quadro e dt (s). Devolve o deslocamento vertical (cm).
 * ligado = false: sempre 0. Parado: a intensidade cai a 0 e o deslocamento tambem.
 */
export function avancarBalanco(b, distanciaCm, dt, ligado = true) {
  if (!ligado) {
    b.intensidade = 0;
    return 0;
  }
  const andando = distanciaCm > 0.01;
  const alvo = andando ? 1 : 0;
  const k = Math.min(1, ENTRADA_POR_S * Math.max(dt, 0));
  b.intensidade += (alvo - b.intensidade) * k;
  if (andando) b.fase = (b.fase + (2 * Math.PI * distanciaCm) / PASSO_CM) % (2 * Math.PI);
  if (b.intensidade < 0.002) {
    b.intensidade = 0;
    return 0;
  }
  return BALANCO_CM * b.intensidade * Math.sin(b.fase);
}
