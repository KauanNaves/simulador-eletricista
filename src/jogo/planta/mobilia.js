// Mobilia automatica por tipo de comodo (puro). Cada movel encosta numa parede, de frente para dentro,
// sem bloquear porta (nem o giro da folha), janela (movel mais alto que o peitoril), quadro e box.
// Saida no formato da biblioteca src/cena/moveis.js: origem no meio da face de tras, girarGraus 0 = frente +z.
import { contorno, contido, intersecta } from './geometria.js';

// w = largura ao longo da parede, d = profundidade, h = altura (cm), frente = area livre na frente.
const M = {
  piaCozinha: { w: 120, d: 55, h: 90, frente: 60 },
  fogao: { w: 52, d: 60, h: 85, frente: 60 },
  geladeira: { w: 70, d: 70, h: 180, frente: 60 },
  camaCasal: { w: 142, d: 192, h: 58, frente: 45 },
  guardaRoupa: { w: 160, d: 55, h: 220, frente: 60 },
  sofa: { w: 200, d: 90, h: 85, frente: 50 },
  rackTv: { w: 160, d: 40, h: 125, frente: 120 },
  tanque: { w: 60, d: 55, h: 85, frente: 50 },
  maquinaLavar: { w: 56, d: 60, h: 98, frente: 50 },
  vasoSanitario: { w: 40, d: 66, h: 78, frente: 45 },
  lavatorio: { w: 60, d: 50, h: 85, frente: 45 },
};

// Variantes menores tentadas em ordem quando a padrao nao cabe.
const VARIANTES = {
  camaCasal: [{}, { w: 92, params: { larguraCm: 88 } }],
  guardaRoupa: [{}, { w: 120, params: { larguraCm: 120, portas: 2 } }, { w: 80, params: { larguraCm: 80, portas: 2 } }],
  sofa: [{}, { w: 160, params: { larguraCm: 160, lugares: 2 } }],
  rackTv: [{}, { w: 120, params: { larguraCm: 120, polegadas: 42 } }],
  piaCozinha: [{}, { w: 100, params: { larguraCm: 100 } }],
};

const PLANO = {
  cozinha: [
    { tipo: 'piaCozinha', perto: 'janela', canto: 10 },
    { tipo: 'fogao', junto: 'piaCozinha' },
    { tipo: 'geladeira', canto: 60, junto: 'piaCozinha', pesoJunto: 0.5 },
  ],
  quarto: [
    { tipo: 'camaCasal', longe: 1, centro: true },
    { tipo: 'guardaRoupa', canto: 60, longe: 0.3 },
  ],
  sala: [
    { tipo: 'rackTv', longe: 1, centro: true },
    { tipo: 'sofa', oposto: 'rackTv' },
  ],
  servico: [
    { tipo: 'tanque', canto: 40 },
    { tipo: 'maquinaLavar', junto: 'tanque' },
  ],
  banheiro: [
    { tipo: 'vasoSanitario', pertoBox: 1 },
    { tipo: 'lavatorio', canto: 5, pertoPorta: 0.5 },
  ],
};

const GIRO = (n) => (n.z === 1 ? 0 : n.z === -1 ? 180 : n.x === 1 ? 90 : -90);

/** Zonas proibidas do comodo: porta (giro da folha), quadro, box e janelas (com o peitoril). */
function zonasDoComodo(c, analise) {
  const zonas = [];
  const janelas = [];
  const portas = [];
  for (const a of analise.aberturas) {
    if (!a.valida) continue;
    const s = a.lados[1] === c.regiaoId ? 1 : a.lados[-1] === c.regiaoId ? -1 : 0;
    if (!s) continue;
    const face = a.linha + s * (a.espessura / 2);
    const faixa = (de, ate, prof) => {
      const p2 = face + s * prof;
      return a.eixo === 'x'
        ? { x1: de, z1: Math.min(face, p2), x2: ate, z2: Math.max(face, p2) }
        : { x1: Math.min(face, p2), z1: de, x2: Math.max(face, p2), z2: ate };
    };
    const centro = a.eixo === 'x' ? { x: a.centro, z: face } : { x: face, z: a.centro };
    if (a.tipo === 'porta') {
      const folhaAqui = (a.lado ?? a.ladoDentro) === s;
      zonas.push(faixa(a.inicio - 10, a.fim + 10, folhaAqui ? a.larguraCm + 10 : 70));
      portas.push(centro);
    } else if (a.tipo === 'vao') {
      zonas.push(faixa(a.inicio - 5, a.fim + 5, 70));
      portas.push(centro);
    } else if (a.tipo === 'quadro') {
      if ((a.lado ?? 1) === s) zonas.push(faixa(a.inicio - 20, a.fim + 20, 80));
    } else {
      janelas.push({ ret: faixa(a.inicio - 5, a.fim + 5, 30), peitoril: a.peitorilCm, centro });
    }
  }
  if (c.box) zonas.push({ x1: c.box.x - 5, z1: c.box.z - 5, x2: c.box.x + c.box.larguraCm + 5, z2: c.box.z + c.box.profundidadeCm + 5 });
  // Em volta da ilha fica a circulacao.
  for (const s of analise.solidos) if (s.ilha) zonas.push({ x1: s.x1 - 70, z1: s.z1 - 70, x2: s.x2 + 70, z2: s.z2 + 70 });
  return { zonas, janelas, portas };
}

function candidatos(trecho, w) {
  const lista = [];
  const lo = trecho.de + w / 2, hi = trecho.ate - w / 2;
  if (hi < lo - 0.01) return lista;
  for (let s = lo; s <= hi + 0.01; s += 10) lista.push(Math.min(s, hi));
  lista.push(hi);
  return [...new Set(lista.map((v) => Math.round(v * 10) / 10))];
}

function retangulo(trecho, s, w, d) {
  const n = trecho.normal;
  if (trecho.eixo === 'x') {
    const z2 = trecho.linha + n.z * d;
    return { x1: s - w / 2, x2: s + w / 2, z1: Math.min(trecho.linha, z2), z2: Math.max(trecho.linha, z2) };
  }
  const x2 = trecho.linha + n.x * d;
  return { z1: s - w / 2, z2: s + w / 2, x1: Math.min(trecho.linha, x2), x2: Math.max(trecho.linha, x2) };
}

const centroDe = (r) => ({ x: (r.x1 + r.x2) / 2, z: (r.z1 + r.z2) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function mobiliarComodo(c, analise, casal) {
  const plano = PLANO[c.tipo];
  if (!plano) return [];
  const interior = c.regiao.interior;
  const trechos = contorno(interior, analise.solidosParede ?? analise.solidos).filter((t) => t.parede);
  const { zonas, janelas, portas } = zonasDoComodo(c, analise);
  const postos = [];
  for (const item of plano) {
    let tipo = item.tipo;
    const variantes = (VARIANTES[tipo] ?? [{}]).filter((v, i) => !(tipo === 'camaCasal' && !casal && i === 0));
    let escolhido = null;
    for (const v of variantes) {
      const base = M[tipo];
      const w = v.w ?? base.w, d = base.d, h = base.h, frente = v.frente ?? base.frente;
      let melhor = null;
      for (const t of trechos) {
        for (const s of candidatos(t, w)) {
          const pe = retangulo(t, s, w, d);
          if (!contido(pe, interior)) continue;
          if (zonas.some((z) => intersecta(z, pe))) continue;
          if (janelas.some((j) => h > j.peitoril - 3 && intersecta(j.ret, pe))) continue;
          if (postos.some((p) => intersecta(p.pegada, pe, 3) || intersecta(p.livre, pe))) continue;
          const livre = retangulo(t, s, w, d + frente);
          const livreSo = t.eixo === 'x'
            ? { ...livre, z1: t.normal.z > 0 ? pe.z2 : livre.z1, z2: t.normal.z > 0 ? livre.z2 : pe.z1 }
            : { ...livre, x1: t.normal.x > 0 ? pe.x2 : livre.x1, x2: t.normal.x > 0 ? livre.x2 : pe.x1 };
          if (postos.some((p) => intersecta(p.pegada, livreSo))) continue;
          const cc = centroDe(pe);
          let nota = 0;
          const naPonta = s - w / 2 <= t.de + 0.5 || s + w / 2 >= t.ate - 0.5;
          if (naPonta) nota += item.canto ?? 8;
          if (item.longe && portas.length) nota += item.longe * Math.min(...portas.map((p) => dist(p, cc)));
          if (item.pertoPorta && portas.length) nota -= item.pertoPorta * Math.min(...portas.map((p) => dist(p, cc)));
          if (item.perto === 'janela' && janelas.length) nota -= 1.5 * Math.min(...janelas.map((j) => dist(j.centro, cc)));
          if (item.centro) nota -= 0.4 * Math.abs(s - (t.de + t.ate) / 2);
          if (item.pertoBox && c.box) nota -= item.pertoBox * dist(cc, { x: c.box.x + c.box.larguraCm / 2, z: c.box.z + c.box.profundidadeCm / 2 });
          const ref = item.junto && postos.find((p) => p.tipo === item.junto);
          if (ref) {
            nota -= 3 * (item.pesoJunto ?? 1) * dist(cc, centroDe(ref.pegada));
            if (ref.trecho === t) nota += 40;
          }
          const op = item.oposto && postos.find((p) => p.tipo === item.oposto);
          if (op) {
            if (op.trecho.eixo === t.eixo && op.trecho.normal.x === -t.normal.x && op.trecho.normal.z === -t.normal.z) nota += 300;
            nota -= Math.abs(t.eixo === 'x' ? cc.x - centroDe(op.pegada).x : cc.z - centroDe(op.pegada).z);
          }
          if (!melhor || nota > melhor.nota) melhor = { nota, t, s, pe, livre: livreSo, w, h };
        }
      }
      if (melhor) {
        escolhido = { ...melhor, params: v.params ?? {} };
        break;
      }
    }
    if (!escolhido) continue;
    const { t, s, pe, livre, params, h } = escolhido;
    const x = t.eixo === 'x' ? s : t.linha;
    const z = t.eixo === 'x' ? t.linha : s;
    postos.push({ tipo, comodo: c.id, x, z, girarGraus: GIRO(t.normal), params, pegada: pe, livre, alturaCm: h, colide: true, trecho: t });
  }
  // Chuveiro na parede mais comprida do box.
  if (c.tipo === 'banheiro' && c.box) {
    const b = c.box;
    const lados = [
      { eixo: 'z', linha: b.x, normal: { x: 1, z: 0 }, de: b.z, ate: b.z + b.profundidadeCm },
      { eixo: 'z', linha: b.x + b.larguraCm, normal: { x: -1, z: 0 }, de: b.z, ate: b.z + b.profundidadeCm },
      { eixo: 'x', linha: b.z, normal: { x: 0, z: 1 }, de: b.x, ate: b.x + b.larguraCm },
      { eixo: 'x', linha: b.z + b.profundidadeCm, normal: { x: 0, z: -1 }, de: b.x, ate: b.x + b.larguraCm },
    ].filter((l) => trechos.some((t) => t.eixo === l.eixo && Math.abs(t.linha - l.linha) < 0.01 && t.normal.x === l.normal.x && t.normal.z === l.normal.z && t.de <= l.de + 0.01 && t.ate >= l.ate - 0.01));
    const l = lados.sort((p, q) => q.ate - q.de - (p.ate - p.de))[0];
    if (l) {
      const s = (l.de + l.ate) / 2;
      postos.push({
        tipo: 'chuveiro', comodo: c.id, x: l.eixo === 'x' ? s : l.linha, z: l.eixo === 'x' ? l.linha : s, girarGraus: GIRO(l.normal),
        params: {}, pegada: retangulo(l, s, 16, 32), alturaCm: 230, colide: false,
      });
    }
  }
  return postos.map(({ trecho, livre, ...m }) => m);
}

/** Lista de moveis da casa: [{ id, tipo, comodo, x, z, girarGraus, params, pegada, alturaCm, colide }]. */
export function mobiliar(analise) {
  const quartos = analise.comodos.filter((c) => c.tipo === 'quarto').sort((a, b) => b.regiao.areaM2 - a.regiao.areaM2);
  const lista = [];
  for (const c of analise.comodos) {
    if (!c.tipo) continue;
    const casal = c.tipo !== 'quarto' || c === quartos[0] || c.regiao.areaM2 >= 10;
    lista.push(...mobiliarComodo(c, analise, casal));
  }
  return lista.map((m, i) => ({ id: `movel-${i + 1}`, ...m }));
}

export const MEDIDAS_MOVEIS = M;
