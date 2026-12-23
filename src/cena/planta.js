// Le a geometria da fase (cm) e devolve blocos solidos e marcacoes prontos para a cena.
// Funcoes puras, sem three.js: dao para testar e reaproveitar na colisao e na planta baixa.

// Parede "comprida em x" (vao corre em x) ou "comprida em z".
function eixoDaParede(p) {
  return p.x2 - p.x1 >= p.z2 - p.z1 ? 'x' : 'z';
}

/**
 * Vaos de cada parede: { paredeId, inicio, fim, y1, y2 } (ao longo do eixo da parede; y em cm).
 * Fase da casa: geometria.aberturas (portas e janelas, varias por parede). Banheiro: fase.porta.
 */
export function vaosDaFase(fase) {
  const geo = fase.geometria;
  if (geo.aberturas) {
    return geo.aberturas.map((a) => ({ paredeId: a.paredeId, inicio: a.inicio, fim: a.fim, y1: a.y1 ?? a.peitorilCm ?? 0, y2: a.y2 ?? (a.peitorilCm ?? 0) + a.alturaCm }));
  }
  return [].concat(fase.porta || []).filter((v) => v.paredeId).map((v) => {
    const p = geo.paredes.find((q) => q.id === v.paredeId);
    const emX = p ? eixoDaParede(p) === 'x' : v.xInicio != null;
    return { paredeId: v.paredeId, inicio: emX ? v.xInicio : v.zInicio, fim: emX ? v.xFim : v.zFim, y1: 0, y2: v.alturaCm };
  });
}

/**
 * Blocos solidos da obra, em cm: { id, tipo, x1, z1, x2, z2, y1, y2 }.
 * As paredes com vao sao cortadas em pedacos: trechos cheios (-a, -b...), peitoril embaixo da janela
 * (-peitoril) e verga em cima do vao (-verga). Os pedacos herdam `acabamentos` da parede.
 */
export function blocosDaFase(fase) {
  const geo = fase.geometria;
  const pe = fase.peDireitoCm;
  const vaos = vaosDaFase(fase);
  const blocos = [];

  for (const p of geo.paredes) {
    const h = p.alturaCm ?? pe;
    const herda = { ...(p.acabamentos ? { acabamentos: p.acabamentos } : {}), ...(p.pilar ? { pilar: true } : {}) };
    const meus = p.canto ? [] : vaos.filter((v) => v.paredeId === p.id).sort((a, b) => a.inicio - b.inicio);
    if (!meus.length) {
      blocos.push({ id: p.id, tipo: 'parede', y1: 0, y2: h, x1: p.x1, z1: p.z1, x2: p.x2, z2: p.z2, ...herda });
      continue;
    }
    const eixo = p.eixo ?? eixoDaParede(p);
    const a1 = eixo === 'x' ? p.x1 : p.z1;
    const a2 = eixo === 'x' ? p.x2 : p.z2;
    const pedaco = (id, de, ate, y1, y2, tipo = 'parede') =>
      eixo === 'x'
        ? { id, tipo, x1: de, z1: p.z1, x2: ate, z2: p.z2, y1, y2, ...herda }
        : { id, tipo, x1: p.x1, z1: de, x2: p.x2, z2: ate, y1, y2, ...herda };
    const letra = (i) => String.fromCharCode(97 + i);
    const sufixo = (nome, i) => (i ? `${nome}${i + 1}` : nome);
    let cursor = a1;
    let cheios = 0;
    meus.forEach((v, i) => {
      if (v.inicio > cursor) blocos.push(pedaco(`${p.id}-${letra(cheios++)}`, cursor, v.inicio, 0, h));
      if (v.y1 > 0) blocos.push(pedaco(`${p.id}-${sufixo('peitoril', i)}`, v.inicio, v.fim, 0, v.y1));
      if (v.y2 < h) blocos.push(pedaco(`${p.id}-${sufixo('verga', i)}`, v.inicio, v.fim, v.y2, h, 'verga'));
      cursor = v.fim;
    });
    if (cursor < a2) blocos.push(pedaco(`${p.id}-${letra(cheios++)}`, cursor, a2, 0, h));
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
/** Area (retangulo do comodo) que contem o box. */
export function areaDoBox(fase, box) {
  const doComodo = fase.geometria.areas.filter((a) => a.comodo === box.comodo);
  return (
    doComodo.find((a) => box.x >= a.x - 0.01 && box.z >= a.z - 0.01 && box.x + box.larguraCm <= a.x + a.larguraCm + 0.01 && box.z + box.profundidadeCm <= a.z + a.profundidadeCm + 0.01) ??
    doComodo[0]
  );
}

export function facesDoBox(fase) {
  const faces = [];
  for (const box of [].concat(fase.box || [])) {
    const area = areaDoBox(fase, box);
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
    const area = areaDoBox(fase, box);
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

/** Posicao inicial do jogador (cm): casa = fora, de frente para a porta; banheiro = no corredor, olhando a porta. */
export function posicaoInicial(fase) {
  if (fase.entrada) return { x: fase.entrada.x, z: fase.entrada.z, yawGraus: fase.entrada.yawGraus };
  const porta = [].concat(fase.porta || [])[0];
  const corr = fase.geometria.areas.find((a) => a.comodo !== porta?.comodo);
  if (porta && corr) {
    return { x: (porta.xInicio + porta.xFim) / 2, z: corr.z + corr.profundidadeCm / 2, yawGraus: 0 };
  }
  const a = fase.geometria.areas[0];
  return { x: a.x + a.larguraCm / 2, z: a.z + a.profundidadeCm / 2, yawGraus: 0 };
}
