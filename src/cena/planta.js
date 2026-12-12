// Le a geometria da fase (cm) e devolve blocos solidos e marcacoes prontos para a cena.
// Funcoes puras, sem three.js: dao para testar e reaproveitar na colisao e na planta baixa.

// Parede "comprida em x" (vao corre em x) ou "comprida em z".
function eixoDaParede(p) {
  return p.x2 - p.x1 >= p.z2 - p.z1 ? 'x' : 'z';
}

/**
 * Blocos solidos da obra, em cm: { id, tipo, x1, z1, x2, z2, y1, y2 }.
 * As paredes com vao (porta) sao cortadas em pedacos e ganham a verga acima do vao.
 */
export function blocosDaFase(fase) {
  const geo = fase.geometria;
  const pe = fase.peDireitoCm;
  const vaos = [].concat(fase.porta || []).filter((v) => v.paredeId);
  const blocos = [];

  for (const p of geo.paredes) {
    const base = { tipo: 'parede', y1: 0, y2: pe };
    const vao = vaos.find((v) => v.paredeId === p.id);
    if (!vao) {
      blocos.push({ id: p.id, ...base, x1: p.x1, z1: p.z1, x2: p.x2, z2: p.z2 });
      continue;
    }
    const eixo = eixoDaParede(p);
    const ini = eixo === 'x' ? vao.xInicio : vao.zInicio;
    const fim = eixo === 'x' ? vao.xFim : vao.zFim;
    const a1 = eixo === 'x' ? p.x1 : p.z1;
    const a2 = eixo === 'x' ? p.x2 : p.z2;
    const pedaco = (id, de, ate, y1, y2, tipo = 'parede') =>
      eixo === 'x'
        ? { id, tipo, x1: de, z1: p.z1, x2: ate, z2: p.z2, y1, y2 }
        : { id, tipo, x1: p.x1, z1: de, x2: p.x2, z2: ate, y1, y2 };
    if (ini > a1) blocos.push(pedaco(`${p.id}-a`, a1, ini, 0, pe));
    if (fim < a2) blocos.push(pedaco(`${p.id}-b`, fim, a2, 0, pe));
    if (vao.alturaCm < pe) blocos.push(pedaco(`${p.id}-verga`, ini, fim, vao.alturaCm, pe, 'verga'));
  }

  const b = geo.bancada;
  if (b) blocos.push({ id: 'bancada', tipo: 'bancada', x1: b.x1, z1: b.z1, x2: b.x2, z2: b.z2, y1: b.alturaCm - b.espessuraCm, y2: b.alturaCm });
  const v = geo.vaso;
  if (v) blocos.push({ id: 'vaso', tipo: 'vaso', x1: v.x1, z1: v.z1, x2: v.x2, z2: v.z2, y1: 0, y2: 80 });
  return blocos;
}

/** Retangulos que barram o jogador: tudo que comeca abaixo da cintura (a verga nao barra). */
export function obstaculosDaFase(fase) {
  return blocosDaFase(fase)
    .filter((bl) => bl.y1 < 100)
    .map(({ id, x1, z1, x2, z2 }) => ({ id, x1, z1, x2, z2 }));
}

/** Limites externos da obra (cm), incluindo a espessura das paredes. */
export function limitesDaFase(fase) {
  const ps = fase.geometria.paredes;
  return {
    x1: Math.min(...ps.map((p) => p.x1)),
    z1: Math.min(...ps.map((p) => p.z1)),
    x2: Math.max(...ps.map((p) => p.x2)),
    z2: Math.max(...ps.map((p) => p.z2)),
  };
}

/**
 * Faces de parede dentro do box (onde o revestimento e diferente).
 * Um lado do box que encosta na borda do comodo vira uma face: { eixo, valor, de, ate, normal }.
 * eixo 'x' = face no plano x = valor (corre em z); normal aponta para dentro do comodo.
 */
export function facesDoBox(fase) {
  const faces = [];
  for (const box of [].concat(fase.box || [])) {
    const area = fase.geometria.areas.find((a) => a.comodo === box.comodo);
    if (!area) continue;
    const bx2 = box.x + box.larguraCm;
    const bz2 = box.z + box.profundidadeCm;
    if (box.x === area.x) faces.push({ eixo: 'x', valor: box.x, de: box.z, ate: bz2, normal: 1 });
    if (bx2 === area.x + area.larguraCm) faces.push({ eixo: 'x', valor: bx2, de: box.z, ate: bz2, normal: -1 });
    if (box.z === area.z) faces.push({ eixo: 'z', valor: box.z, de: box.x, ate: bx2, normal: 1 });
    if (bz2 === area.z + area.profundidadeCm) faces.push({ eixo: 'z', valor: bz2, de: box.x, ate: bx2, normal: -1 });
  }
  return faces;
}

/**
 * Soleira do box: os lados do box que NAO encostam em parede (onde fica o vidro).
 * Devolve retangulos no piso (cm).
 */
export function soleirasDoBox(fase) {
  const larg = fase.geometria.soleiraBox?.larguraCm ?? 5;
  const lista = [];
  for (const box of [].concat(fase.box || [])) {
    const area = fase.geometria.areas.find((a) => a.comodo === box.comodo);
    if (!area) continue;
    const bx2 = box.x + box.larguraCm;
    const bz2 = box.z + box.profundidadeCm;
    if (bx2 < area.x + area.larguraCm) lista.push({ x1: bx2 - larg, z1: box.z, x2: bx2, z2: bz2 });
    if (bz2 < area.z + area.profundidadeCm) lista.push({ x1: box.x, z1: bz2 - larg, x2: bx2 - larg, z2: bz2 });
    if (box.x > area.x) lista.push({ x1: box.x, z1: box.z, x2: box.x + larg, z2: bz2 });
    if (box.z > area.z) lista.push({ x1: box.x, z1: box.z, x2: bx2, z2: box.z + larg });
  }
  return lista;
}

/** Posicao inicial do jogador (cm): na porta, olhando para dentro do banheiro. */
export function posicaoInicial(fase) {
  const porta = [].concat(fase.porta || [])[0];
  const corr = fase.geometria.areas.find((a) => a.comodo !== porta?.comodo);
  if (porta && corr) {
    return { x: (porta.xInicio + porta.xFim) / 2, z: corr.z + corr.profundidadeCm / 2, yawGraus: 0 };
  }
  const a = fase.geometria.areas[0];
  return { x: a.x + a.larguraCm / 2, z: a.z + a.profundidadeCm / 2, yawGraus: 0 };
}
