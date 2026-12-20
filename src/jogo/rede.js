// Solucionador de rede eletrica do modo Livre (sandbox). PURO: nao conhece o jogo, three.js nem DOM.
// Contrato: docs/LIVRE.md. Recebe nos e elementos e devolve o estado de cada carga, condutor e protecao.
//
// Rodada 17 (127/220 V): analise nodal com FASORES (tensoes complexas). Um fixo e um numero (real, como antes) ou
// { re, im } (ex.: F2 = polar(127, -120)). As cargas seguem resistivas (condutancia real), entao a matriz e real e so
// as tensoes/correntes sao complexas (src/jogo/complexo.js). Curto, desarme, DR (soma fasorial) e aquecimento usam o modulo.
//
// rede = {
//   fixos: { [no]: tensaoV | {re,im} },                    // ex.: { 'REDE:F': 220, 'REDE:N': 0, TERRA: 0 }
//   condutores: [{ id, a, b, izA? }],                      // fios e pontes (barramento, pente): resistencia zero
//   chaves: [{ id, a, b, fechada }],                       // contatos (disjuntor, DR, interruptor); a = entrada
//   cargas: [{ id, a, b, potenciaW, tensaoNominalV? }],   // resistivas na tensao nominal (condutancia P / V^2);
//     // tensaoNominalV: 127 | 220 | 'bivolt' (padrao: opcoes.tensaoNominalV). Bivolt: a nominal e a de opcoes.tensoesBivolt
//     // mais perto da tensao que chega (a fonte do aparelho se ajusta).
//   protecoes: [{ id, chaves: [ids], correnteA?, sensibilidadeMa? }],
//     // correnteA: sobrecorrente (disjuntor, geral, DDR); sensibilidadeMa: diferencial (DR, DDR), chaves[0] = polo da fase
// }
// opcoes: { desarmadas: [ids ja desarmadas], tensaoNominalV (padrao: maior fixo), tensaoAcesaFrac (0,85),
//           fatorSobrecarga (1), maxIteracoes (16), tensoesBivolt ([127, 220]), tensaoQueimaFrac (1,25) }
// Saida extra por carga: nominalV, potenciaW (G·V²), brilho (V/Vn)² ate 1, sobretensao (V > Vn x 1,25: queima),
// fraca (tem tensao mas abaixo de 85 %: 220 V em 127 V = ~33 % da potencia). nos: modulo; fasores: { re, im }.
//
// Algoritmo (repete ate estabilizar, uma protecao desarma por vez):
//  1. junta os nos ligados por resistencia zero (condutor e chave fechada de protecao nao desarmada);
//  2. curto: um grupo com dois nos fixos de tensoes diferentes -> desarma a protecao de sobrecorrente de menor corrente
//     no caminho entre eles (BFS);
//  3. analise nodal (cargas como condutancia) nos grupos ligados a algum no fixo (os outros ficam sem tensao: null);
//  4. corrente em cada condutor e chave pela arvore geradora de cada grupo (raiz no no fixo);
//  5. diferencial: |soma das correntes que saem pelos polos| > sensibilidade -> desarma (fuga / neutro por fora);
//  6. sobrecarga: corrente na protecao > nominal x fator -> desarma a de menor corrente;
//  7. condutor com corrente > izA -> aquecendo.

import { cx, comoCx, somar, subtrair, escalar, abs } from './complexo.js';

const EPS = 1e-9;

function uniao() {
  const pai = new Map();
  const achar = (x) => {
    if (!pai.has(x)) pai.set(x, x);
    let r = x;
    while (pai.get(r) !== r) r = pai.get(r);
    while (pai.get(x) !== r) {
      const p = pai.get(x);
      pai.set(x, r);
      x = p;
    }
    return r;
  };
  return { achar, unir: (a, b) => pai.set(achar(a), achar(b)) };
}

/** Resolve o sistema A x = b (Gauss com pivo parcial): A real, b e x complexos ({ re, im }). A e b sao alterados. */
function gauss(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i;
    if (Math.abs(A[p][c]) < EPS) continue; // singular (nao deve acontecer: todo grupo resolvido chega num fixo)
    [A[c], A[p]] = [A[p], A[c]];
    [b[c], b[p]] = [b[p], b[c]];
    for (let i = c + 1; i < n; i++) {
      const f = A[i][c] / A[c][c];
      if (!f) continue;
      for (let j = c; j < n; j++) A[i][j] -= f * A[c][j];
      b[i] = subtrair(b[i], escalar(b[c], f));
    }
  }
  const x = new Array(n).fill(cx());
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let j = i + 1; j < n; j++) s = subtrair(s, escalar(x[j], A[i][j]));
    x[i] = Math.abs(A[i][i]) < EPS ? cx() : cx(s.re / A[i][i], s.im / A[i][i]);
  }
  return x;
}

/** Uma passada: grupos, curto, tensoes e correntes com as chaves como estao. */
function passada(rede, fechadas, Vn, nominais) {
  const fixos = rede.fixos; // ja em { re, im }
  const uf = uniao();
  const nos = new Set(Object.keys(fixos));
  const zero = []; // { id, tipo: 'condutor'|'chave', a, b }
  for (const c of rede.condutores) {
    nos.add(c.a).add(c.b);
    if (c.a !== c.b) zero.push({ id: c.id, tipo: 'condutor', a: c.a, b: c.b });
  }
  for (const c of rede.chaves) {
    nos.add(c.a).add(c.b);
    if (fechadas.has(c.id) && c.a !== c.b) zero.push({ id: c.id, tipo: 'chave', a: c.a, b: c.b });
  }
  for (const c of rede.cargas) nos.add(c.a).add(c.b);
  for (const n of nos) uf.achar(n);
  for (const e of zero) uf.unir(e.a, e.b);

  // Adjacencia por resistencia zero (para o caminho do curto e a arvore das correntes).
  const adj = new Map([...nos].map((n) => [n, []]));
  for (const e of zero) {
    adj.get(e.a).push({ e, outro: e.b });
    adj.get(e.b).push({ e, outro: e.a });
  }
  const grupos = new Map(); // raiz -> { nos: [], fixos: [] }
  for (const n of nos) {
    const r = uf.achar(n);
    if (!grupos.has(r)) grupos.set(r, { nos: [], fixos: [] });
    const g = grupos.get(r);
    g.nos.push(n);
    if (n in fixos) g.fixos.push(n);
  }

  // ---------- curto ----------
  for (const g of grupos.values()) {
    if (g.fixos.length < 2) continue;
    const alto = g.fixos.reduce((m, n) => (abs(fixos[n]) > abs(fixos[m]) + EPS ? n : m), g.fixos[0]);
    const baixos = g.fixos.filter((n) => abs(subtrair(fixos[n], fixos[alto])) > EPS);
    if (!baixos.length) continue;
    // BFS do fixo mais alto ate um fixo de outra tensao: o caminho do curto.
    const via = new Map([[alto, null]]);
    const fila = [alto];
    let fim = null;
    while (fila.length && !fim) {
      const u = fila.shift();
      for (const { e, outro } of adj.get(u)) {
        if (via.has(outro)) continue;
        via.set(outro, { de: u, e });
        if (baixos.includes(outro)) {
          fim = outro;
          break;
        }
        fila.push(outro);
      }
    }
    const caminho = [];
    const elementos = [];
    for (let n = fim; n != null; n = via.get(n)?.de ?? null) {
      caminho.unshift(n);
      if (via.get(n)) elementos.unshift(via.get(n).e);
    }
    return { curto: { de: alto, ate: fim, caminho, chaves: elementos.filter((e) => e.tipo === 'chave').map((e) => e.id), condutores: elementos.filter((e) => e.tipo === 'condutor').map((e) => e.id) } };
  }

  // ---------- tensoes (analise nodal nos grupos) ----------
  const V = new Map(); // raiz do grupo -> tensao
  for (const [r, g] of grupos) if (g.fixos.length) V.set(r, fixos[g.fixos[0]]);
  const cargas = rede.cargas.map((c) => {
    const vn = nominais.get(c.id) ?? Vn;
    return { ...c, ga: uf.achar(c.a), gb: uf.achar(c.b), vn, G: (Number(c.potenciaW) || 0) / (vn * vn) };
  });
  // Grupos sem fixo ligados (por cargas) a algum grupo com fixo.
  const vizinhos = new Map();
  for (const c of cargas) {
    if (c.ga === c.gb || !(c.G > 0)) continue;
    if (!vizinhos.has(c.ga)) vizinhos.set(c.ga, []);
    if (!vizinhos.has(c.gb)) vizinhos.set(c.gb, []);
    vizinhos.get(c.ga).push(c.gb);
    vizinhos.get(c.gb).push(c.ga);
  }
  const alcancados = new Set();
  const fila = [...V.keys()];
  const vistos = new Set(fila);
  while (fila.length) {
    const u = fila.shift();
    for (const w of vizinhos.get(u) ?? []) {
      if (vistos.has(w)) continue;
      vistos.add(w);
      alcancados.add(w);
      fila.push(w);
    }
  }
  const incognitas = [...alcancados];
  const idx = new Map(incognitas.map((r, i) => [r, i]));
  if (incognitas.length) {
    const n = incognitas.length;
    const A = Array.from({ length: n }, () => new Array(n).fill(0));
    const b = new Array(n).fill(cx());
    for (const c of cargas) {
      if (c.ga === c.gb || !(c.G > 0)) continue;
      const i = idx.get(c.ga), j = idx.get(c.gb);
      if (i !== undefined) {
        A[i][i] += c.G;
        if (j !== undefined) A[i][j] -= c.G;
        else if (V.has(c.gb)) b[i] = somar(b[i], escalar(V.get(c.gb), c.G));
      }
      if (j !== undefined) {
        A[j][j] += c.G;
        if (i !== undefined) A[j][i] -= c.G;
        else if (V.has(c.ga)) b[j] = somar(b[j], escalar(V.get(c.ga), c.G));
      }
    }
    const x = gauss(A, b);
    incognitas.forEach((r, i) => V.set(r, x[i]));
  }
  const tensaoNo = (n) => (V.has(uf.achar(n)) ? V.get(uf.achar(n)) : null);

  // ---------- correntes ----------
  const inj = new Map(); // corrente que entra na rede de resistencia zero pelo no (vinda das cargas)
  const injetar = (n, i) => inj.set(n, somar(inj.get(n) ?? cx(), i));
  const resCargas = {};
  const mod = (v) => (v == null ? null : abs(v));
  for (const c of cargas) {
    const va = V.get(c.ga), vb = V.get(c.gb);
    const ok = va !== undefined && vb !== undefined;
    const i = ok ? escalar(subtrair(va, vb), c.G) : cx(); // de a para b, pela carga
    if (abs(i) > 0) {
      injetar(c.a, escalar(i, -1));
      injetar(c.b, i);
    }
    const tensaoV = ok ? abs(subtrair(va, vb)) : 0;
    resCargas[c.id] = { tensaoV, correnteA: abs(i), va: ok ? abs(va) : mod(tensaoNo(c.a)), vb: ok ? abs(vb) : mod(tensaoNo(c.b)), nominalV: c.vn, G: c.G };
  }
  const correnteAB = new Map(); // id do elemento -> corrente de a para b
  for (const g of grupos.values()) {
    const raiz = g.fixos[0] ?? g.nos[0];
    const pai = new Map([[raiz, null]]);
    const ordem = [raiz];
    for (let k = 0; k < ordem.length; k++) {
      const u = ordem[k];
      for (const { e, outro } of adj.get(u)) {
        if (pai.has(outro)) continue;
        pai.set(outro, { de: u, e });
        ordem.push(outro);
      }
    }
    const S = new Map();
    for (let k = ordem.length - 1; k >= 0; k--) {
      const u = ordem[k];
      const s = somar(S.get(u) ?? cx(), inj.get(u) ?? cx());
      S.set(u, s);
      const p = pai.get(u);
      if (!p) continue;
      S.set(p.de, somar(S.get(p.de) ?? cx(), s));
      // A corrente s sai da subarvore de u em direcao ao pai pelo elemento p.e.
      correnteAB.set(p.e.id, somar(correnteAB.get(p.e.id) ?? cx(), p.e.a === u ? s : escalar(s, -1)));
    }
  }
  return { tensaoNo, resCargas, correnteAB, nos };
}

export function resolverRede(rede, opcoes = {}) {
  const fixos = Object.fromEntries(Object.entries(rede.fixos ?? {}).map(([k, v]) => [k, comoCx(v)]));
  const Vn = opcoes.tensaoNominalV ?? Math.max(1, ...Object.values(fixos).map(abs));
  const bivolt = opcoes.tensoesBivolt ?? [127, 220];
  const fracQueima = opcoes.tensaoQueimaFrac ?? 1.25;
  // Nominal de cada carga (bivolt: comeca na mais perto da nominal da rede e se ajusta a tensao que chega).
  const maisPerto = (v) => bivolt.reduce((m, k) => (Math.abs(k - v) < Math.abs(m - v) ? k : m), bivolt[0]);
  const nominais = new Map();
  for (const c of rede.cargas ?? []) {
    const t = c.tensaoNominalV;
    nominais.set(c.id, t === 'bivolt' ? maisPerto(Vn) : Number(t) > 0 ? Number(t) : Vn);
  }
  const ehBivolt = (rede.cargas ?? []).filter((c) => c.tensaoNominalV === 'bivolt');
  const fracAcesa = opcoes.tensaoAcesaFrac ?? 0.85;
  const fator = opcoes.fatorSobrecarga ?? 1;
  const maxIt = opcoes.maxIteracoes ?? 16;
  const r = { condutores: [], chaves: [], cargas: [], protecoes: [], ...rede, fixos };
  const somaPolos = (p, ps) => abs((p.chaves ?? []).reduce((s, c) => somar(s, ps.correnteAB.get(c) ?? cx()), cx()));
  const protecoes = r.protecoes;
  const desarmadas = new Set(opcoes.desarmadas ?? []);
  const protecoesDaChave = new Map();
  for (const p of protecoes) for (const c of p.chaves ?? []) protecoesDaChave.set(c, [...(protecoesDaChave.get(c) ?? []), p.id]);
  const desarmes = [];
  const curtos = [];
  let ultima = null;
  let semSaida = false;
  for (let it = 0; it < maxIt; it++) {
    const fechadas = new Set(r.chaves.filter((c) => c.fechada && !(protecoesDaChave.get(c.id) ?? []).some((p) => desarmadas.has(p))).map((c) => c.id));
    let ps = passada(r, fechadas, Vn, nominais);
    // Bivolt: a fonte do aparelho se ajusta a tensao que chega (resolve de novo se alguma mudou de faixa).
    for (let k = 0; k < 3 && !ps.curto && ehBivolt.length; k++) {
      let mudou = false;
      for (const c of ehBivolt) {
        const t = ps.resCargas[c.id]?.tensaoV ?? 0;
        if (t < 1) continue;
        const n = maisPerto(t);
        if (n !== nominais.get(c.id)) {
          nominais.set(c.id, n);
          mudou = true;
        }
      }
      if (!mudou) break;
      ps = passada(r, fechadas, Vn, nominais);
    }
    if (ps.curto) {
      const cand = protecoes.filter((p) => p.correnteA > 0 && !desarmadas.has(p.id) && (p.chaves ?? []).some((c) => ps.curto.chaves.includes(c)));
      const zero = abs(fixos[ps.curto.ate]) < EPS;
      const entre = !zero ? 'fases' : ps.curto.ate !== 'REDE:N' && /TERRA|PE/i.test(ps.curto.ate) ? 'terra' : 'neutro';
      curtos.push({ ...ps.curto, entre });
      if (!cand.length) {
        semSaida = true; // curto sem protecao no caminho: nada desarma (a rede fica em curto)
        ultima = null;
        break;
      }
      const p = cand.reduce((m, k) => (k.correnteA < m.correnteA ? k : m), cand[0]);
      desarmadas.add(p.id);
      desarmes.push({ protecaoId: p.id, motivo: 'curto', entre, caminho: ps.curto.caminho, condutores: ps.curto.condutores });
      continue;
    }
    ultima = { ...ps, fechadas };
    // Diferencial: o que sai por um polo tem que voltar pelo outro.
    // Rodada 17: soma FASORIAL das correntes dos polos (fases e neutro).
    const fuga = protecoes.find((p) => p.sensibilidadeMa > 0 && !desarmadas.has(p.id) && somaPolos(p, ps) * 1000 > p.sensibilidadeMa);
    if (fuga) {
      const residualMa = somaPolos(fuga, ps) * 1000;
      desarmadas.add(fuga.id);
      desarmes.push({ protecaoId: fuga.id, motivo: 'fuga', residualMa });
      continue;
    }
    // Sobrecarga: desarma a de menor corrente nominal entre as que passaram do limite.
    const sobre = protecoes
      .filter((p) => p.correnteA > 0 && !desarmadas.has(p.id))
      .map((p) => ({ p, i: Math.max(0, ...(p.chaves ?? []).map((c) => abs(ps.correnteAB.get(c) ?? cx()))) }))
      .filter((k) => k.i > k.p.correnteA * fator + EPS);
    if (sobre.length) {
      const k = sobre.reduce((m, x) => (x.p.correnteA < m.p.correnteA ? x : m), sobre[0]);
      desarmadas.add(k.p.id);
      desarmes.push({ protecaoId: k.p.id, motivo: 'sobrecarga', correnteA: k.i });
      continue;
    }
    break;
  }

  // ---------- resultado ----------
  const res = { nos: {}, fasores: {}, cargas: {}, condutores: {}, chaves: {}, protecoes: {}, desarmes, curtos, curtoSemProtecao: semSaida, desarmadas: [...desarmadas] };
  const corr = (id) => (ultima ? ultima.correnteAB.get(id) ?? cx() : cx());
  if (ultima) {
    for (const n of ultima.nos) {
      const v = ultima.tensaoNo(n);
      res.fasores[n] = v;
      res.nos[n] = v == null ? null : abs(v); // modulo (monofasico: o numero de antes)
    }
  }
  for (const c of r.cargas) {
    const k = ultima?.resCargas[c.id] ?? { tensaoV: 0, correnteA: 0, va: null, vb: null, nominalV: nominais.get(c.id) ?? Vn, G: 0 };
    const vn = k.nominalV;
    const { G, ...resto } = k;
    res.cargas[c.id] = {
      ...resto, ligada: k.tensaoV >= vn * fracAcesa, potenciaW: (G ?? 0) * k.tensaoV * k.tensaoV, brilho: Math.min(1, (k.tensaoV / vn) ** 2),
      sobretensao: k.tensaoV > vn * fracQueima, fraca: k.tensaoV > 1 && k.tensaoV < vn * fracAcesa,
    };
  }
  for (const c of r.condutores) {
    const i = abs(corr(c.id));
    res.condutores[c.id] = { correnteA: i, aquecendo: c.izA > 0 && i > c.izA + EPS };
  }
  for (const c of r.chaves) res.chaves[c.id] = { correnteA: abs(corr(c.id)), fechada: !!ultima?.fechadas.has(c.id) };
  for (const p of protecoes) {
    const i = Math.max(0, ...(p.chaves ?? []).map((c) => abs(corr(c))));
    const residualMa = p.sensibilidadeMa > 0 ? abs((p.chaves ?? []).reduce((s, c) => somar(s, corr(c)), cx())) * 1000 : 0;
    res.protecoes[p.id] = { correnteA: i, residualMa, desarmada: desarmadas.has(p.id) };
  }
  return res;
}
