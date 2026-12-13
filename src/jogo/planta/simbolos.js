// Simbolos da planta (puro): folha e arco da porta no mesmo sentido em que o 3D monta a porta
// (src/cena/moveis.js: parede ao longo de x, abre para +z, dobradica esquerda em -x; girada pelo lado).

/** Giro (graus) da porta/janela da biblioteca para a parede (eixo) e o lado (+1/-1) da normal. */
export const giroDaParede = (eixo, lado) => (eixo === 'x' ? (lado > 0 ? 0 : 180) : lado > 0 ? 90 : -90);

function girar(lx, lz, graus) {
  const t = (graus * Math.PI) / 180;
  const c = Math.cos(t), s = Math.sin(t);
  return { x: lx * c + lz * s, z: -lx * s + lz * c };
}

/**
 * Porta analisada (eixo, linha, inicio, fim, espessura, lado, dobradica) -> pontos no mundo (cm):
 * { dobradica, fechada, aberta, raio } — folha de `dobradica` a `aberta`, arco de `fechada` a `aberta`.
 */
export function folhaDaPorta(p) {
  const lado = p.lado ?? p.ladoDentro ?? 1;
  const g = giroDaParede(p.eixo, lado);
  const V = p.fim - p.inicio;
  const h = (p.dobradica ?? 'esquerda') === 'esquerda' ? -1 : 1;
  const e = p.espessura / 2;
  const cx = p.eixo === 'x' ? (p.inicio + p.fim) / 2 : p.linha;
  const cz = p.eixo === 'x' ? p.linha : (p.inicio + p.fim) / 2;
  const mundo = (lx, lz) => {
    const r = girar(lx, lz, g);
    return { x: cx + r.x, z: cz + r.z };
  };
  return { dobradica: mundo((h * V) / 2, e), fechada: mundo((-h * V) / 2, e), aberta: mundo((h * V) / 2, e + V), raio: V };
}
