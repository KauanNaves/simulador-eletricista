// Recorte real da boca das caixas chumbadas na malha da parede (e do azulejo e da laje): substitui o antigo
// discard no shader, que custava por pixel em todas as paredes e desligava o early-z. So as faces planas
// alinhadas aos eixos, a menos de 2 cm do plano da boca e que encostam numa boca sao refeitas: o retangulo da face
// vira uma grade pelas bordas das bocas, as celulas dentro da boca saem (octogono: o canto fica como triangulo).
// UV e normal das pecas novas saem da face original (o mapeamento e afim no plano), entao a textura nao muda.
import * as THREE from 'three';

// Eixo da normal -> eixos (u, v) no plano. Igual ao contrato de materiais.definirAberturas.
const EIXOS = [
  { u: 2, v: 1 }, // normal x: u = z, v = y
  { u: 0, v: 2 }, // normal y: u = x, v = z
  { u: 0, v: 1 }, // normal z: u = x, v = y
];
const TOL_PLANO = 0.02;
const EPS = 1e-6;
const R2 = Math.SQRT2;

/** Corta o poligono [[u,v]] pelo semiplano f(p) >= 0 (Sutherland-Hodgman). */
function cortarSemiplano(poli, f) {
  const out = [];
  for (let i = 0; i < poli.length; i++) {
    const a = poli[i], b = poli[(i + 1) % poli.length];
    const fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) {
      const t = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

/**
 * Retangulo { u1, u2, v1, v2 } menos as bocas [{ u1, u2, v1, v2, oct: { cu, cv, k } | null }].
 * Devolve poligonos convexos [[u,v], ...] (quads e pedacos de canto de octogono).
 */
export function retanguloMenosBocas(r, bocas) {
  const us = new Set([r.u1, r.u2]);
  const vs = new Set([r.v1, r.v2]);
  const dentro = (x, a, b) => x > a + EPS && x < b - EPS;
  for (const b of bocas) {
    for (const x of [b.u1, b.u2, b.oct?.cu]) if (x != null && dentro(x, r.u1, r.u2)) us.add(x);
    for (const y of [b.v1, b.v2, b.oct?.cv]) if (y != null && dentro(y, r.v1, r.v2)) vs.add(y);
  }
  const U = [...us].sort((a, b) => a - b);
  const V = [...vs].sort((a, b) => a - b);
  const polis = [];
  for (let j = 0; j < V.length - 1; j++) {
    const v1 = V[j], v2 = V[j + 1];
    if (v2 - v1 < EPS) continue;
    const vc = (v1 + v2) / 2;
    let corrida = null; // [u1, u2] de celulas inteiras seguidas
    const fecharCorrida = () => {
      if (corrida) polis.push([[corrida[0], v1], [corrida[1], v1], [corrida[1], v2], [corrida[0], v2]]);
      corrida = null;
    };
    for (let i = 0; i < U.length - 1; i++) {
      const u1 = U[i], u2 = U[i + 1];
      if (u2 - u1 < EPS) continue;
      const uc = (u1 + u2) / 2;
      const em = bocas.filter((b) => uc > b.u1 && uc < b.u2 && vc > b.v1 && vc < b.v2);
      if (!em.length) {
        if (corrida) corrida[1] = u2;
        else corrida = [u1, u2];
        continue;
      }
      fecharCorrida();
      if (em.length > 1 || !em[0].oct) continue; // dentro da boca: sai
      // Octogono: fica o pedaco da celula fora de |du| + |dv| < k (no quadrante da celula e uma reta).
      const { cu, cv, k } = em[0].oct;
      const su = uc >= cu ? 1 : -1, sv = vc >= cv ? 1 : -1;
      const p = cortarSemiplano([[u1, v1], [u2, v1], [u2, v2], [u1, v2]], ([u, v]) => su * (u - cu) + sv * (v - cv) - k);
      if (p.length >= 3) polis.push(p);
    }
    fecharCorrida();
  }
  return polis;
}

/** Boca no plano (u, v) a partir do formato de definirAberturas. */
function bocaUV(a) {
  const e = EIXOS[a.eixo];
  const c = [a.centro.x, a.centro.y, a.centro.z];
  const cu = c[e.u], cv = c[e.v];
  return {
    u1: cu - a.meiaU, u2: cu + a.meiaU, v1: cv - a.meiaV, v2: cv + a.meiaV,
    oct: a.octogono ? { cu, cv, k: a.meiaU * R2 } : null,
    plano: c[a.eixo], eixo: a.eixo,
  };
}

/** Chave estavel de uma lista de aberturas (para nao refazer o recorte a toa). */
export function chaveAberturas(lista) {
  return lista.map((a) => [a.eixo, a.centro.x, a.centro.y, a.centro.z, a.meiaU, a.meiaV, a.octogono ? 1 : 0].map((n) => Math.round(n * 1e5)).join(',')).join(';');
}

/**
 * Recorta as bocas numa geometria (de uma malha com a matriz de mundo `matriz`). Devolve uma BufferGeometry nova
 * (position, normal, uv) ou null quando nenhuma face encosta numa boca. A geometria original nao muda.
 */
export function recortarGeometria(geo, matriz, aberturas) {
  if (!aberturas?.length || !geo?.attributes?.position) return null;
  const bocas = aberturas.map(bocaUV);
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  const nTri = Math.floor(pos.count / 3);
  const mundo = new Float64Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(matriz);
    mundo[i * 3] = v.x;
    mundo[i * 3 + 1] = v.y;
    mundo[i * 3 + 2] = v.z;
  }
  const grupos = new Map();
  const n = [0, 0, 0];
  for (let t = 0; t < nTri; t++) {
    const i0 = t * 9;
    const ax = mundo[i0 + 3] - mundo[i0], ay = mundo[i0 + 4] - mundo[i0 + 1], az = mundo[i0 + 5] - mundo[i0 + 2];
    const bx = mundo[i0 + 6] - mundo[i0], by = mundo[i0 + 7] - mundo[i0 + 1], bz = mundo[i0 + 8] - mundo[i0 + 2];
    n[0] = ay * bz - az * by;
    n[1] = az * bx - ax * bz;
    n[2] = ax * by - ay * bx;
    const len = Math.hypot(n[0], n[1], n[2]);
    if (len < 1e-12) continue;
    let eixo = -1;
    for (let k = 0; k < 3; k++) if (Math.abs(n[k]) / len > 0.9999) eixo = k;
    if (eixo < 0) continue;
    const plano = (mundo[i0 + eixo] + mundo[i0 + 3 + eixo] + mundo[i0 + 6 + eixo]) / 3;
    const e = EIXOS[eixo];
    let u1 = Infinity, u2 = -Infinity, v1 = Infinity, v2 = -Infinity;
    for (let k = 0; k < 3; k++) {
      const pu = mundo[i0 + k * 3 + e.u], pv = mundo[i0 + k * 3 + e.v];
      u1 = Math.min(u1, pu);
      u2 = Math.max(u2, pu);
      v1 = Math.min(v1, pv);
      v2 = Math.max(v2, pv);
    }
    const toca = bocas.filter((b) => b.eixo === eixo && Math.abs(plano - b.plano) < TOL_PLANO && b.u1 < u2 - EPS && b.u2 > u1 + EPS && b.v1 < v2 - EPS && b.v2 > v1 + EPS);
    if (!toca.length) continue;
    const r = (x) => Math.round(x * 1e4);
    const chave = `${eixo}|${Math.sign(n[eixo])}|${r(plano)}|${r(u1)}|${r(u2)}|${r(v1)}|${r(v2)}`;
    if (!grupos.has(chave)) grupos.set(chave, { tris: [], area: 0, eixo, sinal: Math.sign(n[eixo]), plano, ret: { u1, u2, v1, v2 }, bocas: toca });
    const gr = grupos.get(chave);
    gr.tris.push(t);
    gr.area += len / 2;
  }
  const remover = new Uint8Array(nTri);
  const novos = { p: [], n: [], uv: [] };
  const inv = new THREE.Matrix4().copy(matriz).invert();
  let mudou = false;
  for (const gr of grupos.values()) {
    const { ret, eixo, sinal } = gr;
    // So retangulos inteiros (os dois triangulos de um quad de caixa/plano).
    if (Math.abs(gr.area - (ret.u2 - ret.u1) * (ret.v2 - ret.v1)) > 1e-7 + 1e-4 * gr.area) continue;
    const e = EIXOS[eixo];
    // UV afim no plano a partir do primeiro triangulo: uv = o + a*du + b*dv.
    const t0 = gr.tris[0];
    const pu = [0, 1, 2].map((k) => mundo[t0 * 9 + k * 3 + e.u]);
    const pv = [0, 1, 2].map((k) => mundo[t0 * 9 + k * 3 + e.v]);
    let afim = null;
    if (uv) {
      const du1 = pu[1] - pu[0], dv1 = pv[1] - pv[0], du2 = pu[2] - pu[0], dv2 = pv[2] - pv[0];
      const det = du1 * dv2 - du2 * dv1;
      if (Math.abs(det) < 1e-12) continue;
      const comp = (c) => {
        const q0 = uv.getComponent(t0 * 3, c), q1 = uv.getComponent(t0 * 3 + 1, c) - q0, q2 = uv.getComponent(t0 * 3 + 2, c) - q0;
        return { o: q0, a: (q1 * dv2 - q2 * dv1) / det, b: (q2 * du1 - q1 * du2) / det };
      };
      afim = [comp(0), comp(1)];
      afim.u0 = pu[0];
      afim.v0 = pv[0];
    }
    const normalLocal = nor ? [nor.getX(t0 * 3), nor.getY(t0 * 3), nor.getZ(t0 * 3)] : null;
    for (const t of gr.tris) remover[t] = 1;
    mudou = true;
    const ponto = (u, vv) => {
      const w = [0, 0, 0];
      w[eixo] = gr.plano;
      w[e.u] = u;
      w[e.v] = vv;
      return w;
    };
    for (const poli of retanguloMenosBocas(ret, gr.bocas)) {
      for (let k = 1; k < poli.length - 1; k++) {
        let tri = [poli[0], poli[k], poli[k + 1]];
        // Sentido: a normal do triangulo novo tem de apontar como a da face original.
        const a = ponto(...tri[0]), b = ponto(...tri[1]), c = ponto(...tri[2]);
        const cr = (b[(eixo + 1) % 3] - a[(eixo + 1) % 3]) * (c[(eixo + 2) % 3] - a[(eixo + 2) % 3]) - (b[(eixo + 2) % 3] - a[(eixo + 2) % 3]) * (c[(eixo + 1) % 3] - a[(eixo + 1) % 3]);
        if (Math.sign(cr) !== sinal) tri = [tri[0], tri[2], tri[1]];
        for (const [u, vv] of tri) {
          const w = ponto(u, vv);
          v.set(w[0], w[1], w[2]).applyMatrix4(inv);
          novos.p.push(v.x, v.y, v.z);
          if (normalLocal) novos.n.push(...normalLocal);
          if (afim) {
            const du = u - afim.u0, dv = vv - afim.v0;
            novos.uv.push(afim[0].o + afim[0].a * du + afim[0].b * dv, afim[1].o + afim[1].a * du + afim[1].b * dv);
          }
        }
      }
    }
  }
  if (!mudou) return null;
  const fica = [];
  for (let t = 0; t < nTri; t++) if (!remover[t]) fica.push(t);
  const total = fica.length * 3 + novos.p.length / 3;
  const P = new Float32Array(total * 3);
  const N = nor ? new Float32Array(total * 3) : null;
  const UV = uv ? new Float32Array(total * 2) : null;
  let i = 0;
  for (const t of fica) {
    for (let k = 0; k < 3; k++, i++) {
      const s = t * 3 + k;
      P[i * 3] = pos.getX(s);
      P[i * 3 + 1] = pos.getY(s);
      P[i * 3 + 2] = pos.getZ(s);
      if (N) {
        N[i * 3] = nor.getX(s);
        N[i * 3 + 1] = nor.getY(s);
        N[i * 3 + 2] = nor.getZ(s);
      }
      if (UV) {
        UV[i * 2] = uv.getX(s);
        UV[i * 2 + 1] = uv.getY(s);
      }
    }
  }
  P.set(novos.p, i * 3);
  if (N) N.set(novos.n, i * 3);
  if (UV) UV.set(novos.uv, i * 2);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  if (N) out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  if (UV) out.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

/**
 * Aplica as aberturas numa malha: guarda a geometria original em userData na primeira vez e troca a geometria
 * pela recortada (ou volta a original). Devolve true se mudou algo.
 */
export function recortarMalha(malha, aberturas, chave = chaveAberturas(aberturas)) {
  const ud = malha.userData;
  if (ud.chaveRecorte === chave) return false;
  ud.chaveRecorte = chave;
  if (Array.isArray(malha.material)) return false; // grupos por material: nao recorta
  const original = ud.geoSemRecorte ?? malha.geometry;
  malha.updateWorldMatrix(true, false);
  const nova = aberturas.length ? recortarGeometria(original, malha.matrixWorld, aberturas) : null;
  const atual = malha.geometry;
  if (nova) {
    ud.geoSemRecorte = original;
    malha.geometry = nova;
  } else {
    malha.geometry = original;
    delete ud.geoSemRecorte;
  }
  if (atual !== original && atual !== malha.geometry) atual.dispose();
  return atual !== malha.geometry;
}
