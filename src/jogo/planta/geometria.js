// Geometria da planta baixa (puro: sem DOM e sem three.js). Tudo em cm, piso no plano x/z.
//
// Paredes sao eixos (linhas de centro) ortogonais com espessura. A partir delas:
// - segmentar: corta as paredes em todo encontro (T, L, cruz) e tira sobreposicao colinear;
// - nosDosSegmentos / solidosDaPlanta: emendas resolvidas sem sobreposicao. Em cada no com paredes nas duas
//   direcoes nasce um "quadrado de canto" e as paredes param na borda dele (L, T e cruz ficam fechados e
//   nenhuma face fica dentro de outra);
// - regioesDaPlanta: comodos = regioes fechadas pelos eixos (paredes e linhas virtuais), por inundacao numa
//   grade comprimida; o interior de cada uma (ate a face das paredes) vira poucos retangulos.

export const ESPESSURA = { externa: 15, interna: 12 };
export const MARGEM_GRADE = 200;

/** 'x' (horizontal: corre em x), 'z' (vertical) ou null (diagonal ou ponto). */
export function eixoDe(p) {
  if (p.z1 === p.z2 && p.x1 !== p.x2) return 'x';
  if (p.x1 === p.x2 && p.z1 !== p.z2) return 'z';
  return null;
}

/** Copia com extremos arredondados a 1 mm e ordenados (x1 <= x2, z1 <= z2). */
export function ordenar(p) {
  const r = (v) => Math.round((Number(v) || 0) * 10) / 10;
  const [x1, x2] = [r(p.x1), r(p.x2)].sort((a, b) => a - b);
  const [z1, z2] = [r(p.z1), r(p.z2)].sort((a, b) => a - b);
  return { ...p, x1, z1, x2, z2 };
}

export const espessuraDe = (p) => (p.virtual ? 0 : (p.espessuraCm ?? ESPESSURA.externa));
/** Balcao (meia-parede): altura em cm; parede inteira: null. */
export const alturaDe = (p) => (p.balcao ? p.alturaCm ?? 110 : null);

/**
 * Corta as paredes em segmentos entre encontros. Segmento:
 * { id, paredeId, eixo, linha, a, b, espessura, virtual, balcao, alturaCm, x1, z1, x2, z2 } (a < b ao longo do eixo).
 * Trechos colineares repetidos ficam uma vez so (vale a parede de verdade, inteira e a mais grossa).
 */
export function segmentar(paredes) {
  const ps = paredes.map(ordenar).filter((p) => eixoDe(p));
  const cortes = ps.map(() => new Set());
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    const ea = eixoDe(a);
    const [lo, hi] = ea === 'x' ? [a.x1, a.x2] : [a.z1, a.z2];
    for (let j = 0; j < ps.length; j++) {
      if (i === j) continue;
      const b = ps[j];
      const eb = eixoDe(b);
      if (ea === eb) {
        const mesmaLinha = ea === 'x' ? a.z1 === b.z1 : a.x1 === b.x1;
        if (!mesmaLinha) continue;
        for (const t of ea === 'x' ? [b.x1, b.x2] : [b.z1, b.z2]) if (t > lo && t < hi) cortes[i].add(t);
      } else {
        const [h, v] = ea === 'x' ? [a, b] : [b, a];
        const px = v.x1, pz = h.z1;
        if (px >= h.x1 && px <= h.x2 && pz >= v.z1 && pz <= v.z2) {
          const t = ea === 'x' ? px : pz;
          if (t > lo && t < hi) cortes[i].add(t);
        }
      }
    }
  }
  const porChave = new Map();
  ps.forEach((p, i) => {
    const eixo = eixoDe(p);
    const [lo, hi] = eixo === 'x' ? [p.x1, p.x2] : [p.z1, p.z2];
    const linha = eixo === 'x' ? p.z1 : p.x1;
    const pts = [lo, ...[...cortes[i]].sort((u, v) => u - v), hi];
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1];
      const seg = {
        id: `${p.id}:${k}`, paredeId: p.id, eixo, linha, a, b, espessura: espessuraDe(p), virtual: !!p.virtual,
        balcao: !p.virtual && !!p.balcao, alturaCm: p.virtual ? null : alturaDe(p),
        ...(!p.virtual && p.balcao && p.semTampo ? { semTampo: true } : {}),
        ...(eixo === 'x' ? { x1: a, z1: linha, x2: b, z2: linha } : { x1: linha, z1: a, x2: linha, z2: b }),
      };
      const chave = `${eixo}|${linha}|${a}|${b}`;
      const ja = porChave.get(chave);
      const nivel = (q) => (q.virtual ? 0 : q.balcao ? 1 : 2); // divisao < balcao < parede inteira
      const melhor = !ja || nivel(seg) > nivel(ja) || (nivel(seg) === nivel(ja) && seg.espessura > ja.espessura);
      if (melhor) porChave.set(chave, seg);
    }
  });
  return [...porChave.values()];
}

export const chaveNo = (x, z) => `${x},${z}`;

/** Nos (encontros e pontas) com os segmentos que saem deles e o quadrado de canto. */
export function nosDosSegmentos(segs) {
  const nos = new Map();
  const no = (x, z) => {
    const k = chaveNo(x, z);
    if (!nos.has(k)) nos.set(k, { x, z, saidas: [], hv: 0, hh: 0, quadrado: null });
    return nos.get(k);
  };
  for (const s of segs) {
    no(s.x1, s.z1).saidas.push({ seg: s, dir: s.eixo === 'x' ? '+x' : '+z' });
    no(s.x2, s.z2).saidas.push({ seg: s, dir: s.eixo === 'x' ? '-x' : '-z' });
  }
  for (const n of nos.values()) {
    const reais = n.saidas.filter((o) => !o.seg.virtual);
    const hv = Math.max(0, ...reais.filter((o) => o.seg.eixo === 'z').map((o) => o.seg.espessura / 2));
    const hh = Math.max(0, ...reais.filter((o) => o.seg.eixo === 'x').map((o) => o.seg.espessura / 2));
    if (hv > 0 && hh > 0) {
      n.hv = hv;
      n.hh = hh;
      n.quadrado = { x1: n.x - hv, z1: n.z - hh, x2: n.x + hv, z2: n.z + hh };
      // So balcoes no encontro: o canto e baixo como eles (com parede inteira, o canto vai ate a laje).
      if (reais.every((o) => o.seg.balcao)) {
        n.quadrado.alturaCm = Math.max(...reais.map((o) => o.seg.alturaCm));
        // O tampo so passa pelo canto se um balcao com tampo chega nele nessa altura.
        if (!reais.some((o) => !o.seg.semTampo && o.seg.alturaCm === n.quadrado.alturaCm)) n.quadrado.semTampo = true;
      }
    }
  }
  return nos;
}

/**
 * Solidos (retangulos que viram parede no 3D), sem sobreposicao:
 * trechos de parede { id, tipo: 'parede', paredeId, eixo, linha, espessura, de, ate, x1, z1, x2, z2 }
 * (trechos colineares da mesma parede sem quadrado entre eles ficam juntos) e quadrados de canto
 * { id: 'no:x,z', tipo: 'canto', x1, z1, x2, z2 }.
 */
export function solidosDaPlanta(segs, nos) {
  const trechos = [];
  for (const s of segs) {
    if (s.virtual) continue;
    const nA = nos.get(chaveNo(s.x1, s.z1));
    const nB = nos.get(chaveNo(s.x2, s.z2));
    const recuo = (n) => (s.eixo === 'x' ? n.hv : n.hh);
    const de = s.a + recuo(nA), ate = s.b - recuo(nB);
    if (ate - de <= 0.001) continue;
    trechos.push({ paredeId: s.paredeId, eixo: s.eixo, linha: s.linha, espessura: s.espessura, de, ate, ...(s.balcao ? { balcao: true, alturaCm: s.alturaCm, ...(s.semTampo ? { semTampo: true } : {}) } : {}) });
  }
  trechos.sort((p, q) => (p.paredeId < q.paredeId ? -1 : p.paredeId > q.paredeId ? 1 : p.de - q.de));
  const juntos = [];
  for (const t of trechos) {
    const u = juntos[juntos.length - 1];
    if (u && u.paredeId === t.paredeId && u.eixo === t.eixo && u.linha === t.linha && u.espessura === t.espessura && Math.abs(u.ate - t.de) < 0.001) u.ate = t.ate;
    else juntos.push({ ...t });
  }
  const contagem = new Map();
  const solidos = juntos.map((t) => {
    const n = (contagem.get(t.paredeId) ?? 0) + 1;
    contagem.set(t.paredeId, n);
    const e = t.espessura / 2;
    const ret = t.eixo === 'x' ? { x1: t.de, z1: t.linha - e, x2: t.ate, z2: t.linha + e } : { x1: t.linha - e, z1: t.de, x2: t.linha + e, z2: t.ate };
    return { id: n === 1 ? t.paredeId : `${t.paredeId}.${n}`, tipo: 'parede', ...t, ...ret };
  });
  for (const n of nos.values()) if (n.quadrado) solidos.push({ id: `no:${n.x},${n.z}`, tipo: 'canto', ...n.quadrado, ...(n.quadrado.alturaCm ? { balcao: true } : {}) });
  return solidos;
}

// ---------------- retangulos ----------------

export const areaRet = (r) => (r.x2 - r.x1) * (r.z2 - r.z1);
export const contem = (r, x, z) => x > r.x1 && x < r.x2 && z > r.z1 && z < r.z2;
/** Interseccao com area (bordas encostadas nao contam). */
export const intersecta = (a, b, folga = 0) => a.x1 < b.x2 + folga && b.x1 < a.x2 + folga && a.z1 < b.z2 + folga && b.z1 < a.z2 + folga;
const unicos = (vs) => [...new Set(vs.map((v) => Math.round(v * 1000) / 1000))].sort((a, b) => a - b);

/** Grade comprimida da uniao de `incluir` menos a uniao de `excluir`: { xs, zs, dentro(i, j) }. */
function gradeUniao(incluir, excluir) {
  if (!incluir.length) return { xs: [], zs: [], cel: [] };
  const bx1 = Math.min(...incluir.map((r) => r.x1)), bx2 = Math.max(...incluir.map((r) => r.x2));
  const bz1 = Math.min(...incluir.map((r) => r.z1)), bz2 = Math.max(...incluir.map((r) => r.z2));
  const exc = excluir.filter((r) => intersecta(r, { x1: bx1, z1: bz1, x2: bx2, z2: bz2 }));
  const corta = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const xs = unicos([...incluir.flatMap((r) => [r.x1, r.x2]), ...exc.flatMap((r) => [corta(r.x1, bx1, bx2), corta(r.x2, bx1, bx2)])]);
  const zs = unicos([...incluir.flatMap((r) => [r.z1, r.z2]), ...exc.flatMap((r) => [corta(r.z1, bz1, bz2), corta(r.z2, bz1, bz2)])]);
  const cel = [];
  for (let j = 0; j < zs.length - 1; j++) {
    const linha = [];
    const cz = (zs[j] + zs[j + 1]) / 2;
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2;
      linha.push(incluir.some((r) => contem(r, cx, cz)) && !exc.some((r) => contem(r, cx, cz)));
    }
    cel.push(linha);
  }
  return { xs, zs, cel };
}

/** Junta as celulas verdadeiras de uma grade em poucos retangulos (faixas por linha, depois na vertical). */
function retangulosDaGrade({ xs, zs, cel }) {
  const saida = [];
  let abertos = new Map(); // "i0|i1" -> ret
  for (let j = 0; j <= cel.length; j++) {
    const corridas = new Map();
    if (j < cel.length) {
      let i = 0;
      while (i < cel[j].length) {
        if (!cel[j][i]) {
          i++;
          continue;
        }
        const i0 = i;
        while (i < cel[j].length && cel[j][i]) i++;
        corridas.set(`${i0}|${i}`, [i0, i]);
      }
    }
    const novos = new Map();
    for (const [k, [i0, i1]] of corridas) {
      const r = abertos.get(k);
      if (r) {
        r.z2 = zs[j + 1];
        novos.set(k, r);
        abertos.delete(k);
      } else novos.set(k, { x1: xs[i0], z1: zs[j], x2: xs[i1], z2: zs[j + 1] });
    }
    for (const r of abertos.values()) saida.push(r);
    abertos = novos;
  }
  return saida.sort((a, b) => a.z1 - b.z1 || a.x1 - b.x1);
}

/** Uniao de `incluir` menos a uniao de `excluir`, em retangulos. */
export function uniaoMenos(incluir, excluir = []) {
  return retangulosDaGrade(gradeUniao(incluir, excluir));
}

/** `r` cabe inteiro na uniao de `rets`? */
export const contido = (r, rets) => uniaoMenos([r], rets).length === 0;

/** Ponto dentro da uniao (bordas nao contam). */
export const dentroDe = (rets, x, z) => rets.some((r) => contem(r, x, z));

/** Perimetro da uniao de retangulos (cm). */
export function perimetro(rets) {
  const g = gradeUniao(rets, []);
  let p = 0;
  const ok = (i, j) => j >= 0 && j < g.cel.length && i >= 0 && i < g.cel[j].length && g.cel[j][i];
  for (let j = 0; j < g.cel.length; j++) {
    for (let i = 0; i < g.cel[j].length; i++) {
      if (!g.cel[j][i]) continue;
      const w = g.xs[i + 1] - g.xs[i], h = g.zs[j + 1] - g.zs[j];
      if (!ok(i - 1, j)) p += h;
      if (!ok(i + 1, j)) p += h;
      if (!ok(i, j - 1)) p += w;
      if (!ok(i, j + 1)) p += w;
    }
  }
  return p;
}

/**
 * Contorno da uniao com a normal para DENTRO, em trechos retos:
 * [{ eixo, linha, de, ate, normal: {x, z}, parede }]. `parede` = encosta num solido (da para encostar movel);
 * falso = linha virtual ou vao aberto.
 */
export function contorno(rets, solidos = []) {
  const g = gradeUniao(rets, []);
  const ok = (i, j) => j >= 0 && j < g.cel.length && i >= 0 && i < g.cel[j].length && g.cel[j][i];
  const arestas = [];
  const emSolido = (x, z) => solidos.some((s) => x > s.x1 - 0.01 && x < s.x2 + 0.01 && z > s.z1 - 0.01 && z < s.z2 + 0.01);
  for (let j = 0; j < g.cel.length; j++) {
    for (let i = 0; i < g.cel[j].length; i++) {
      if (!g.cel[j][i]) continue;
      const x1 = g.xs[i], x2 = g.xs[i + 1], z1 = g.zs[j], z2 = g.zs[j + 1];
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
      if (!ok(i - 1, j)) arestas.push({ eixo: 'z', linha: x1, de: z1, ate: z2, normal: { x: 1, z: 0 }, parede: emSolido(x1 - 1, cz) });
      if (!ok(i + 1, j)) arestas.push({ eixo: 'z', linha: x2, de: z1, ate: z2, normal: { x: -1, z: 0 }, parede: emSolido(x2 + 1, cz) });
      if (!ok(i, j - 1)) arestas.push({ eixo: 'x', linha: z1, de: x1, ate: x2, normal: { x: 0, z: 1 }, parede: emSolido(cx, z1 - 1) });
      if (!ok(i, j + 1)) arestas.push({ eixo: 'x', linha: z2, de: x1, ate: x2, normal: { x: 0, z: -1 }, parede: emSolido(cx, z2 + 1) });
    }
  }
  const chave = (a) => `${a.eixo}|${a.linha}|${a.normal.x}|${a.normal.z}|${a.parede}`;
  arestas.sort((a, b) => (chave(a) < chave(b) ? -1 : chave(a) > chave(b) ? 1 : a.de - b.de));
  const trechos = [];
  for (const a of arestas) {
    const u = trechos[trechos.length - 1];
    if (u && chave(u) === chave(a) && Math.abs(u.ate - a.de) < 0.001) u.ate = a.ate;
    else trechos.push({ ...a, normal: { ...a.normal } });
  }
  return trechos;
}

/** Cantos convexos da uniao: [{ x, z, sx, sz }] (sx, sz = para onde fica o lado de dentro). */
export function cantosConvexos(rets) {
  const vistos = new Set();
  const lista = [];
  for (const r of rets) {
    for (const [x, z] of [[r.x1, r.z1], [r.x2, r.z1], [r.x1, r.z2], [r.x2, r.z2]]) {
      const k = `${x},${z}`;
      if (vistos.has(k)) continue;
      vistos.add(k);
      const quad = [[1, 1], [-1, 1], [1, -1], [-1, -1]].filter(([sx, sz]) => dentroDe(rets, x + sx * 0.5, z + sz * 0.5));
      if (quad.length === 1) lista.push({ x, z, sx: quad[0][0], sz: quad[0][1] });
    }
  }
  return lista;
}

// ---------------- regioes (comodos) ----------------

function indiceIntervalo(vs, v) {
  // i tal que vs[i] < v < vs[i+1]; -1 fora
  let lo = 0, hi = vs.length - 1;
  if (v <= vs[0] || v >= vs[hi]) return -1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (vs[m] <= v) lo = m;
    else hi = m;
  }
  return lo;
}

/**
 * Regioes fechadas pelos eixos das paredes (portas nao abrem a regiao; linha virtual fecha).
 * Devolve { regioes: [{ id, celulas: [ret] }], regiaoEm(x, z) -> id | 'exterior' }.
 * Celulas sao retangulos entre eixos (sem descontar espessura).
 */
export function regioesDaPlanta(segs) {
  if (!segs.length) return { regioes: [], regiaoEm: () => 'exterior' };
  const xs0 = unicos(segs.flatMap((s) => [s.x1, s.x2]));
  const zs0 = unicos(segs.flatMap((s) => [s.z1, s.z2]));
  const xs = [xs0[0] - MARGEM_GRADE, ...xs0, xs0[xs0.length - 1] + MARGEM_GRADE];
  const zs = [zs0[0] - MARGEM_GRADE, ...zs0, zs0[zs0.length - 1] + MARGEM_GRADE];
  const ix = new Map(xs.map((v, i) => [v, i]));
  const iz = new Map(zs.map((v, i) => [v, i]));
  const nx = xs.length - 1, nz = zs.length - 1;
  const bloqH = new Set(); // aresta horizontal na linha zs[j] sobre a coluna i
  const bloqV = new Set(); // aresta vertical na linha xs[i] sobre a linha j
  for (const s of segs) {
    if (s.eixo === 'x') {
      const j = iz.get(s.linha);
      for (let i = ix.get(s.a); i < ix.get(s.b); i++) bloqH.add(j * 100000 + i);
    } else {
      const i = ix.get(s.linha);
      for (let j = iz.get(s.a); j < iz.get(s.b); j++) bloqV.add(i * 100000 + j);
    }
  }
  const comp = new Int32Array(nx * nz).fill(-1);
  let n = 0;
  for (let s0 = 0; s0 < nx * nz; s0++) {
    if (comp[s0] >= 0) continue;
    const fila = [s0];
    comp[s0] = n;
    while (fila.length) {
      const c = fila.pop();
      const i = c % nx, j = (c - i) / nx;
      const viz = [];
      if (i + 1 < nx && !bloqV.has((i + 1) * 100000 + j)) viz.push(c + 1);
      if (i > 0 && !bloqV.has(i * 100000 + j)) viz.push(c - 1);
      if (j + 1 < nz && !bloqH.has((j + 1) * 100000 + i)) viz.push(c + nx);
      if (j > 0 && !bloqH.has(j * 100000 + i)) viz.push(c - nx);
      for (const v of viz) {
        if (comp[v] < 0) {
          comp[v] = n;
          fila.push(v);
        }
      }
    }
    n++;
  }
  const exterior = comp[0];
  const porComp = new Map();
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = comp[j * nx + i];
      if (k === exterior) continue;
      if (!porComp.has(k)) porComp.set(k, []);
      porComp.get(k).push([i, j]);
    }
  }
  const idDe = new Map();
  const regioes = [];
  for (const [k, lista] of porComp) {
    // celulas da regiao numa grade booleana e juntadas em retangulos
    const cel = Array.from({ length: nz }, () => new Array(nx).fill(false));
    for (const [i, j] of lista) cel[j][i] = true;
    const celulas = retangulosDaGrade({ xs, zs, cel });
    const id = `r${regioes.length}`;
    idDe.set(k, id);
    regioes.push({ id, celulas });
  }
  function regiaoEm(x, z) {
    const i = indiceIntervalo(xs, x), j = indiceIntervalo(zs, z);
    if (i < 0 || j < 0) return 'exterior';
    return idDe.get(comp[j * nx + i]) ?? 'exterior';
  }
  return { regioes, regiaoEm };
}

/** Pontas soltas: nos com um segmento so. */
export function pontasSoltas(nos) {
  return [...nos.values()].filter((n) => n.saidas.length === 1).map((n) => ({ x: n.x, z: n.z, paredeId: n.saidas[0].seg.paredeId }));
}
