// Transformacao da tela do editor (pura): cm <-> pixels, zoom no ponto e enquadrar.
export const ESCALA_MIN = 0.12; // px por cm
export const ESCALA_MAX = 6;

export const criarVista = () => ({ escala: 0.8, ox: 0, oy: 0 });
export const paraTela = (v, x, z) => ({ x: x * v.escala + v.ox, y: z * v.escala + v.oy });
export const paraCm = (v, px, py) => ({ x: (px - v.ox) / v.escala, z: (py - v.oy) / v.escala });

/** Zoom por `fator` mantendo parado o ponto (px, py) da tela. */
export function zoomEm(v, px, py, fator) {
  const escala = Math.max(ESCALA_MIN, Math.min(ESCALA_MAX, v.escala * fator));
  const c = paraCm(v, px, py);
  return { escala, ox: px - c.x * escala, oy: py - c.z * escala };
}

export const arrastar = (v, dx, dy) => ({ ...v, ox: v.ox + dx, oy: v.oy + dy });

/** Cabe o retangulo (cm) na area w x h (px) com margem. */
export function enquadrar(bb, w, h, margemPx = 40) {
  const lw = Math.max(200, bb.x2 - bb.x1), lh = Math.max(200, bb.z2 - bb.z1);
  const escala = Math.max(ESCALA_MIN, Math.min(ESCALA_MAX, Math.min((w - 2 * margemPx) / lw, (h - 2 * margemPx) / lh)));
  const cx = (bb.x1 + bb.x2) / 2, cz = (bb.z1 + bb.z2) / 2;
  return { escala, ox: w / 2 - cx * escala, oy: h / 2 - cz * escala };
}
