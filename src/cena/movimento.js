// Movimento do jogador (puro, sem three.js: testavel). Velocidade de jogo, aceleracao e frenagem suaves e
// integracao EXATA por tempo: a mesma tecla apertada por 1 s anda a mesma distancia a 10, 30 ou 60 FPS.
//
// A velocidade se aproxima do alvo de forma exponencial (v -> alvo com constante k). Integrando a exponencial
// em vez de somar v*dt, o resultado nao depende do tamanho do passo (dt), so do tempo total.

export const VELOCIDADE_CM_S = 320; // andando (antes 140: passo de obra lento demais para jogo)
export const CORRENDO = 1.6; // Shift (ou joystick no fim do curso)
export const ACELERACAO_K = 14; // 1/s: ~95% da velocidade em ~0,2 s
export const FRENAGEM_K = 18; // 1/s: para em ~0,17 s (sem "patinar")
export const DT_MAX_S = 0.25; // pausa/aba em segundo plano: nao teleporta (abaixo de 4 FPS fica mais lento)

export function criarMovimento() {
  return { vx: 0, vz: 0 };
}

/**
 * Avanca `dt` segundos rumo a velocidade alvo (cm/s, x/z). Devolve o deslocamento { dx, dz } em cm e atualiza
 * m.vx/m.vz. Alvo zero = frear.
 */
export function avancarMovimento(m, alvoX, alvoZ, dt) {
  const t = Math.min(Math.max(dt, 0), DT_MAX_S);
  if (!(t > 0)) return { dx: 0, dz: 0 };
  // Freando (soltou ou virou para o lado oposto) usa a constante de frenagem.
  const freando = alvoX * m.vx + alvoZ * m.vz < 0 || Math.hypot(alvoX, alvoZ) < Math.hypot(m.vx, m.vz) - 1e-6;
  const k = freando ? FRENAGEM_K : ACELERACAO_K;
  const e = Math.exp(-k * t);
  const f = (1 - e) / k; // integral de e^(-k s) ds de 0 a t
  const dx = alvoX * t + (m.vx - alvoX) * f;
  const dz = alvoZ * t + (m.vz - alvoZ) * f;
  m.vx = alvoX + (m.vx - alvoX) * e;
  m.vz = alvoZ + (m.vz - alvoZ) * e;
  if (Math.hypot(m.vx, m.vz) < 0.5 && alvoX === 0 && alvoZ === 0) m.vx = m.vz = 0;
  return { dx, dz };
}

/**
 * Velocidade alvo (cm/s) no plano x/z para a entrada: f/l em -1..1 (frente/direita), yaw da camera (rad),
 * correr e forca (joystick: 0..1). Diagonal nao anda mais rapido.
 */
export function velocidadeAlvo(f, l, yaw, { correr = false, forca = 1 } = {}) {
  const norma = Math.hypot(f, l);
  if (!norma) return { x: 0, z: 0 };
  const v = (VELOCIDADE_CM_S * (correr ? CORRENDO : 1) * Math.min(1, forca)) / norma;
  // Frente = (-sen y, -cos y); direita = (cos y, -sen y) no plano x/z.
  return { x: (-Math.sin(yaw) * f + Math.cos(yaw) * l) * v, z: (-Math.cos(yaw) * f - Math.sin(yaw) * l) * v };
}
