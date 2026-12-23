// Conduites embutidos na laje (so desenho, puro): qual fica mais fundo onde dois se cruzam e qual anda ao lado quando
// dois correm juntos. Tudo em cm no plano x/z. Os comprimentos e curvas continuam saindo de eletroduto.caminho.

/** Trechos retos do caminho na laje (y no pe-direito): [{ i, a: {x, z}, b: {x, z} }] (i = indice do ponto final). */
export function trechosNaLaje(caminho, peCm) {
  const r = [];
  for (let i = 1; i < (caminho || []).length; i++) {
    const a = caminho[i - 1], b = caminho[i];
    if (a.y >= peCm - 0.5 && b.y >= peCm - 0.5 && Math.hypot(b.x - a.x, b.z - a.z) > 0.5) r.push({ i, a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z } });
  }
  return r;
}

const distPontoTrecho = (p, t) => {
  const dx = t.b.x - t.a.x, dz = t.b.z - t.a.z;
  const k = Math.max(0, Math.min(1, ((p.x - t.a.x) * dx + (p.z - t.a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - t.a.x - dx * k, p.z - t.a.z - dz * k);
};
const lado = (p, q, r) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
/** Menor distancia entre dois trechos (0 se cruzam). */
export function distanciaTrechos(s, t) {
  if (lado(s.a, s.b, t.a) * lado(s.a, s.b, t.b) < 0 && lado(t.a, t.b, s.a) * lado(t.a, t.b, s.b) < 0) return 0;
  return Math.min(distPontoTrecho(s.a, t), distPontoTrecho(s.b, t), distPontoTrecho(t.a, s), distPontoTrecho(t.b, s));
}

/** Correm juntos: quase paralelos, encostados e com um trecho comum de mais de 15 cm. */
export function correJunto(s, t, folga) {
  const ls = Math.hypot(s.b.x - s.a.x, s.b.z - s.a.z), lt = Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z);
  const u = { x: (s.b.x - s.a.x) / ls, z: (s.b.z - s.a.z) / ls };
  const seno = Math.abs(u.x * (t.b.z - t.a.z) - u.z * (t.b.x - t.a.x)) / lt;
  if (seno > 0.06 || distanciaTrechos(s, t) >= folga) return false;
  const pos = (p) => (p.x - s.a.x) * u.x + (p.z - s.a.z) * u.z;
  const [p1, p2] = [pos(t.a), pos(t.b)].sort((a, b) => a - b);
  return Math.min(ls, p2) - Math.max(0, p1) > 15;
}

const menorLivre = (usados) => {
  let k = 0;
  while (usados.has(k)) k++;
  return k;
};

/**
 * Lugar de cada eletroduto na laje: Map id -> { fundo, pista }. `fundo` 0, 1, 2: o quanto entra a mais no concreto
 * (os que se cruzam ficam em fundos diferentes); `pista` 0, 1, 2...: faixa ao lado, para os que correm juntos.
 */
export function lugaresNaLaje(eletrodutos, peCm) {
  const feitos = [];
  const lugares = new Map();
  for (const e of eletrodutos) {
    const t = trechosNaLaje(e.caminho, peCm);
    const fundos = new Set(), pistas = new Set();
    for (const f of feitos) {
      const folga = (e.diametroMm + f.diametroMm) / 20;
      const l = lugares.get(f.id);
      if (t.some((a) => f.t.some((b) => correJunto(a, b, folga)))) pistas.add(l.pista);
      else if (t.some((a) => f.t.some((b) => distanciaTrechos(a, b) < folga))) fundos.add(l.fundo);
    }
    lugares.set(e.id, { fundo: Math.min(2, menorLivre(fundos)), pista: menorLivre(pistas) });
    feitos.push({ id: e.id, diametroMm: e.diametroMm, t });
  }
  return lugares;
}

/** Deslocamento lateral (cm) da pista: 0, +1, -1, +2, -2... vezes o passo. */
export const lateralDaPista = (pista, passoCm) => (pista % 2 ? 1 : -1) * Math.ceil(pista / 2) * passoCm || 0;

const ENTRADA_CM = 14;
/** Caminho de desenho com os trechos de laje na pista ao lado (sai e volta em 14 cm, junto das pontas). */
export function caminhoNaPista(caminho, peCm, lateralCm) {
  if (!lateralCm) return caminho;
  const saida = [caminho[0]];
  const trechos = new Map(trechosNaLaje(caminho, peCm).map((t) => [t.i, t]));
  for (let i = 1; i < caminho.length; i++) {
    const t = trechos.get(i);
    const len = t ? Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z) : 0;
    if (len > 3 * ENTRADA_CM) {
      let ux = (t.b.x - t.a.x) / len, uz = (t.b.z - t.a.z) / len;
      // o lado nao depende do sentido em que o eletroduto foi tracado
      const s = ux < -1e-9 || (Math.abs(ux) < 1e-9 && uz < 0) ? -1 : 1;
      const px = -uz * s * lateralCm, pz = ux * s * lateralCm;
      const normal = { x: 0, y: -1, z: 0 };
      saida.push({ x: t.a.x + ux * ENTRADA_CM + px, y: peCm, z: t.a.z + uz * ENTRADA_CM + pz, normal }, { x: t.b.x - ux * ENTRADA_CM + px, y: peCm, z: t.b.z - uz * ENTRADA_CM + pz, normal });
    }
    saida.push(caminho[i]);
  }
  return saida;
}
