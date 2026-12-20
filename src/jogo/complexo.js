// Numeros complexos (fasores) para a rede do Livre (rodada 17: 127/220 V). PURO e pequeno: { re, im }.
// Uma tensao de 127 V a -120 graus = polar(127, -120). Modulo = abs(z).
export const cx = (re = 0, im = 0) => ({ re, im });
export const ZERO = Object.freeze(cx(0, 0));
/** Numero (real) ou { re, im } -> { re, im }. */
export const comoCx = (v) => (typeof v === 'number' ? cx(v, 0) : v && typeof v === 'object' ? cx(Number(v.re) || 0, Number(v.im) || 0) : cx(0, 0));
export const somar = (a, b) => cx(a.re + b.re, a.im + b.im);
export const subtrair = (a, b) => cx(a.re - b.re, a.im - b.im);
/** Complexo vezes numero real. */
export const escalar = (a, k) => cx(a.re * k, a.im * k);
export const abs = (a) => Math.hypot(a.re, a.im);
/** Fasor de modulo m e angulo em graus. */
export const polar = (m, graus) => {
  const r = (graus * Math.PI) / 180;
  const re = m * Math.cos(r), im = m * Math.sin(r);
  return cx(Math.abs(re) < 1e-12 ? 0 : re, Math.abs(im) < 1e-12 ? 0 : im);
};
/** Angulo em graus (-180..180]. */
export const angulo = (a) => (Math.atan2(a.im, a.re) * 180) / Math.PI;
