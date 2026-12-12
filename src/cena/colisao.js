// Colisao simples do jogador (circulo no piso) com retangulos, em cm. Sem three.js.

function colide(x, z, raio, r) {
  const px = Math.max(r.x1, Math.min(x, r.x2));
  const pz = Math.max(r.z1, Math.min(z, r.z2));
  const dx = x - px;
  const dz = z - pz;
  return dx * dx + dz * dz < raio * raio;
}

export function colideComAlgum(x, z, raio, obstaculos) {
  return obstaculos.some((r) => colide(x, z, raio, r));
}

/**
 * Move o jogador de `pos` por `delta`, eixo por eixo, para deslizar rente as paredes.
 * Passos grandes sao divididos para nao atravessar parede fina.
 */
export function moverComColisao(pos, delta, raio, obstaculos) {
  const passoMax = raio / 2;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(delta.x), Math.abs(delta.z)) / passoMax));
  let { x, z } = pos;
  for (let i = 0; i < n; i++) {
    const nx = x + delta.x / n;
    if (!colideComAlgum(nx, z, raio, obstaculos)) x = nx;
    const nz = z + delta.z / n;
    if (!colideComAlgum(x, nz, raio, obstaculos)) z = nz;
  }
  return { x, z };
}
