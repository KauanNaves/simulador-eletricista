// Solucionador de rede eletrica do modo Livre (sandbox). PURO: nao conhece o jogo, three.js nem DOM.
// Contrato: docs/LIVRE.md e docs/FISICA.md. Recebe nos e elementos e devolve o estado de cada carga, condutor e protecao.
//
// Rodada 17: analise nodal com FASORES. Rodada 23 (fisica): todo fio, contato e chave tem RESISTENCIA, a carga pode ter
// fator de potencia, partida de motor ou potencia constante (fonte eletronica) e o disjuntor so cai AQUI pelo magnetico
// (instantaneo) ou pelo diferencial; a sobrecarga (bimetal) leva tempo e fica em src/jogo/termica.js + fisica.js.
//
// rede = {
//   fixos: { [no]: tensaoV | {re,im} },                    // ex.: { 'REDE:F': 220, 'REDE:N': 0, TERRA: 0 }
//   condutores: [{ id, a, b, izA?, ohm?, ideal?, aberto? }], // ideal: mesma peca de metal (barramento, pente): junta os nos
//   chaves: [{ id, a, b, fechada, ohm? }],                 // contatos (disjuntor, DR, interruptor); a = entrada
//   cargas: [{ id, a, b, potenciaW, tensaoNominalV?, fp?, fatorPartida? }],
//     // tensaoNominalV: 127 | 220 (impedancia constante: P = V²/R) | 'bivolt' ou classe 'eletronico' (potencia constante)
//   protecoes: [{ id, chaves: [ids], correnteA?, curva?, capacidadeA?, sensibilidadeMa? }],
// }
// opcoes: { desarmadas, tensaoNominalV (padrao: maior fixo), tensaoAcesaFrac (0,85), maxIteracoes (16), tensoesBivolt
//   ([127, 220]), tensaoQueimaFrac (1,25), magnetico ({ B: 4, C: 7.5 } x In), eletronico ({ minV: 90, maxV: 264 }) }
// Saida por carga: tensaoV, correnteA, nominalV, potenciaW (ativa), brilho, ligada, fraca, sobretensao, partindo.
// nos: modulo (null = flutuante); fasores: { re, im }; correnteFixos: corrente que sai de cada no fixo (A).
// desarmes: [{ protecaoId, motivo: 'curto'|'sobrecarga' (magnetico sem curto: partida)|'fuga', entre, correnteA, ... }];
// pulsos: correntes de cada condutor na hora de cada disparo magnetico (para o I²t); curtos: caminho metalico entre
// tensoes diferentes; curtoSemProtecao: o curto continua (nada passou do magnetico: o bimetal ou o fio resolve), e
// protecoes[id].curto = { entre, condutores } diz por quais protecoes ele passa.
//
// Numerica: matriz de admitancias simetrica com parte real positiva (todo no resolvido chega num fixo), entao a
// eliminacao sem pivo e estavel. Eliminar primeiro o no de menor grau (esparso): a rede da casa e quase uma arvore.
// No flutuante (nenhum caminho ate um fixo) fica fora do sistema.

import { cx, comoCx, somar, subtrair, abs } from './complexo.js';

const EPS = 1e-9;
/** Elemento sem `ohm`: 0,1 mΩ (quase ideal, mas a corrente dele existe). */
export const OHM_MIN = 1e-4;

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

/** Tensoes dos nos: ramos [{ a, b, g, h }] (admitancia g + jh), fixas: Map no -> {re,im}. So os nos ligados a um fixo. */
function nodal(ramos, fixas) {
  const viz = new Map();
  const no = (n) => viz.get(n) ?? (viz.set(n, { m: new Map(), dr: 0, di: 0, br: 0, bi: 0 }), viz.get(n));
  const soma = (u, v, g, h) => {
    const k = u.m.get(v);
    if (k) {
      k[0] += g;
      k[1] += h;
    } else u.m.set(v, [g, h]);
  };
  for (const { a, b, g, h } of ramos) {
    if (a === b || !(g > 0)) continue;
    soma(no(a), b, g, h);
    soma(no(b), a, g, h);
  }
  // Alcancados a partir dos fixos.
  const visto = new Set();
  const fila = [...fixas.keys()].filter((n) => viz.has(n));
  fila.forEach((n) => visto.add(n));
  for (let k = 0; k < fila.length; k++) for (const v of viz.get(fila[k]).m.keys()) if (!visto.has(v)) visto.add(v), fila.push(v);
  const abertos = new Set(fila.filter((n) => !fixas.has(n)));
  for (const n of abertos) {
    const u = viz.get(n);
    for (const [v, [g, h]] of u.m) {
      u.dr += g;
      u.di += h;
      const f = fixas.get(v);
      if (f) {
        u.br += g * f.re - h * f.im;
        u.bi += g * f.im + h * f.re;
        u.m.delete(v);
      }
    }
  }
  const ordem = [];
  while (abertos.size) {
    let n = null, grau = Infinity;
    for (const c of abertos) {
      const k = viz.get(c).m.size;
      if (k < grau) [n, grau] = [c, k];
      if (k <= 1) break;
    }
    abertos.delete(n);
    ordem.push(n);
    const u = viz.get(n);
    const d2 = u.dr * u.dr + u.di * u.di;
    const lista = [...u.m];
    for (const [v, [g, h]] of lista) {
      const w = viz.get(v);
      // f = y / diagonal
      const fr = (g * u.dr + h * u.di) / d2, fi = (h * u.dr - g * u.di) / d2;
      w.br += fr * u.br - fi * u.bi;
      w.bi += fr * u.bi + fi * u.br;
      w.dr -= fr * g - fi * h;
      w.di -= fr * h + fi * g;
      w.m.delete(n);
      for (const [z, [g2, h2]] of lista) if (z !== v) soma(w, z, fr * g2 - fi * h2, fr * h2 + fi * g2);
    }
  }
  const V = new Map(fixas);
  for (let k = ordem.length - 1; k >= 0; k--) {
    const u = viz.get(ordem[k]);
    let re = u.br, im = u.bi;
    for (const [v, [g, h]] of u.m) {
      const x = V.get(v);
      re += g * x.re - h * x.im;
      im += g * x.im + h * x.re;
    }
    const d2 = u.dr * u.dr + u.di * u.di;
    V.set(ordem[k], cx((re * u.dr + im * u.di) / d2, (im * u.dr - re * u.di) / d2));
  }
  return V;
}

/** Caminho metalico (sem passar por carga) de uma fase ate um fixo de outra tensao, ou null. */
function acharCurto(r, fechadas, fixos) {
  const adj = new Map();
  const por = (n, k) => (adj.has(n) ? adj.get(n).push(k) : adj.set(n, [k]));
  const liga = (e, tipo) => {
    por(e.a, { e, tipo, outro: e.b });
    por(e.b, { e, tipo, outro: e.a });
  };
  for (const c of r.condutores) if (!c.aberto && c.a !== c.b) liga(c, 'condutor');
  for (const c of r.chaves) if (fechadas.has(c.id) && c.a !== c.b) liga(c, 'chave');
  const altos = Object.keys(fixos).filter((n) => abs(fixos[n]) > EPS);
  for (const alto of altos) {
    const via = new Map([[alto, null]]);
    const fila = [alto];
    let fim = null;
    for (let k = 0; k < fila.length && !fim; k++) {
      for (const { e, tipo, outro } of adj.get(fila[k]) ?? []) {
        if (via.has(outro)) continue;
        via.set(outro, { de: fila[k], e, tipo });
        if (outro in fixos && abs(subtrair(fixos[outro], fixos[alto])) > EPS) {
          fim = outro;
          break;
        }
        fila.push(outro);
      }
    }
    if (!fim) continue;
    const caminho = [fim], chaves = [], condutores = [];
    let terra = fim !== 'REDE:N' && /TERRA|PE/i.test(fim);
    for (let n = fim; via.get(n); n = via.get(n).de) {
      const { de, e, tipo } = via.get(n);
      caminho.unshift(de);
      (tipo === 'chave' ? chaves : condutores).unshift(e.id);
      if (e.aterramento) terra = true; // voltou pela ligacao neutro-terra do padrao
    }
    return { de: alto, ate: fim, caminho, chaves, condutores, entre: abs(fixos[fim]) > EPS ? 'fases' : terra ? 'terra' : 'neutro' };
  }
  return null;
}

export function resolverRede(rede, opcoes = {}) {
  const fixos = Object.fromEntries(Object.entries(rede.fixos ?? {}).map(([k, v]) => [k, comoCx(v)]));
  const Vn = opcoes.tensaoNominalV ?? Math.max(1, ...Object.values(fixos).map(abs));
  const bivolt = opcoes.tensoesBivolt ?? [127, 220];
  const fracQueima = opcoes.tensaoQueimaFrac ?? 1.25;
  const fracAcesa = opcoes.tensaoAcesaFrac ?? 0.85;
  const magnetico = { B: 4, C: 7.5, ...(opcoes.magnetico ?? {}) };
  const faixa = { minV: 90, maxV: 264, ...(opcoes.eletronico ?? {}) };
  const maxIt = opcoes.maxIteracoes ?? 16;
  const r = { condutores: [], chaves: [], cargas: [], protecoes: [], ...rede };
  const maisPerto = (v) => bivolt.reduce((m, k) => (Math.abs(k - v) < Math.abs(m - v) ? k : m), bivolt[0]);

  // Barramentos, pentes e conectores: os nos deles sao um so.
  const uf = uniao();
  const nos = new Set(Object.keys(fixos));
  for (const c of r.condutores) {
    nos.add(c.a).add(c.b);
    if (c.ideal && !c.aberto) uf.unir(c.a, c.b);
  }
  for (const c of [...r.chaves, ...r.cargas]) nos.add(c.a).add(c.b);
  const fixas = new Map();
  let curtoIdeal = false;
  for (const [n, v] of Object.entries(fixos)) {
    const g = uf.achar(n);
    if (fixas.has(g) && abs(subtrair(fixas.get(g), v)) > EPS) curtoIdeal = true;
    else if (!fixas.has(g)) fixas.set(g, v);
  }
  const metal = [...r.condutores.filter((c) => !c.ideal && !c.aberto), ...r.chaves].map((e) => ({ id: e.id, a: uf.achar(e.a), b: uf.achar(e.b), g: 1 / Math.max(OHM_MIN, Number(e.ohm) || 0), h: 0 }));
  const idsChaves = new Set(r.chaves.map((c) => c.id));
  const cargas = r.cargas.map((c) => {
    const ehBivolt = c.tensaoNominalV === 'bivolt';
    const eletronica = ehBivolt || c.classe === 'eletronico';
    const vn = Number(c.tensaoNominalV) > 0 ? Number(c.tensaoNominalV) : Vn;
    const fp = c.fp > 0 && c.fp <= 1 ? c.fp : 1;
    // Fonte de uma tensao so (cooktop de inducao): segura a potencia de 85 a 120 % da nominal.
    const lim = ehBivolt ? faixa : { minV: vn * fracAcesa, maxV: vn * 1.2 };
    return { c, a: uf.achar(c.a), b: uf.achar(c.b), eletronica, ehBivolt, lim, vn, P: (Number(c.potenciaW) || 0) * (c.fatorPartida > 1 ? c.fatorPartida : 1), tan: Math.sqrt(1 - fp * fp) / fp, vRef: ehBivolt ? maisPerto(Vn) : vn };
  });
  const temEletronica = cargas.some((k) => k.eletronica && k.P > 0);

  /** Tensoes com as chaves como estao. Fonte eletronica: P constante entre minV e maxV (itera; fora da faixa, impedancia fixa). */
  const passada = (fechadas) => {
    const fixo = metal.filter((e) => !idsChaves.has(e.id) || fechadas.has(e.id));
    let V;
    for (let it = 0; it < 40; it++) {
      V = nodal([...fixo, ...cargas.map((k) => ({ a: k.a, b: k.b, g: k.P / k.vRef ** 2, h: (-k.P * k.tan) / k.vRef ** 2 }))], fixas);
      if (!temEletronica) break;
      let muda = 0;
      for (const k of cargas) {
        if (!k.eletronica || !V.has(k.a) || !V.has(k.b)) continue;
        const alvo = Math.min(k.lim.maxV, Math.max(k.lim.minV, abs(subtrair(V.get(k.a), V.get(k.b)))));
        muda = Math.max(muda, Math.abs(alvo - k.vRef));
        k.vRef = it < 5 ? alvo : (alvo + k.vRef) / 2; // amortece (duas fontes em serie com o neutro interrompido)
      }
      if (muda < 0.01) break;
    }
    const I = new Map();
    for (const e of fixo) {
      const va = V.get(e.a), vb = V.get(e.b);
      if (va && vb && e.a !== e.b) I.set(e.id, cx((va.re - vb.re) * e.g, (va.im - vb.im) * e.g));
    }
    return { V, I, fechadas };
  };

  const desarmadas = new Set(opcoes.desarmadas ?? []);
  const daChave = new Map();
  for (const p of r.protecoes) for (const c of p.chaves ?? []) daChave.set(c, [...(daChave.get(c) ?? []), p.id]);
  const desarmes = [], curtos = [], pulsos = [];
  let ps, curto;
  const corr = (id) => ps.I.get(id) ?? cx();
  const correnteDe = (p) => Math.max(0, ...(p.chaves ?? []).map((c) => abs(corr(c))));
  const residual = (p) => abs((p.chaves ?? []).reduce((s, c) => somar(s, corr(c)), cx())) * 1000;
  const partindo = r.cargas.some((c) => c.fatorPartida > 1);
  /**
   * Rodada 28: o curto que passa por ESTA protecao (com dois curtos ao mesmo tempo, cada uma tem o seu), ou null se a
   * corrente dela vai toda para cargas. Segue a corrente pelo metal, da chave ate um fixo de cada lado, sempre pelo ramo
   * de maior corrente; acharCurto monta o caminho so com esses trechos.
   */
  const curtoDa = (p) => {
    const ramos = new Map(); // no -> [{ e, outro, i: corrente que sai do no }]
    const por = (n, k) => (ramos.has(n) ? ramos.get(n).push(k) : ramos.set(n, [k]));
    for (const e of metal) {
      const i = ps.I.get(e.id);
      if (!i) continue;
      por(e.a, { e, outro: e.b, i });
      por(e.b, { e, outro: e.a, i: cx(-i.re, -i.im) });
    }
    const proprias = new Set(p.chaves ?? []);
    for (const e of metal.filter((k) => proprias.has(k.id)).sort((a, b) => abs(corr(b.id)) - abs(corr(a.id)))) {
      const ref = corr(e.id), mod = abs(ref);
      if (!(mod > EPS)) continue;
      /** Do no ate um fixo, no sentido da corrente (1) ou contra ele (-1): [ids dos trechos] ou null. */
      const seguir = (inicio, sentido) => {
        const visto = new Set([inicio]);
        const ir = (n) => {
          if (fixas.has(n)) return { fixo: n, ids: [] };
          const saidas = (ramos.get(n) ?? []).filter((k) => k.e !== e && !visto.has(k.outro))
            .map((k) => ({ ...k, f: (sentido * (k.i.re * ref.re + k.i.im * ref.im)) / mod })).filter((k) => k.f > 1e-6).sort((a, b) => b.f - a.f);
          for (const k of saidas) {
            if (visto.has(k.outro)) continue;
            visto.add(k.outro);
            const resto = ir(k.outro);
            if (resto) return { fixo: resto.fixo, ids: [k.e.id, ...resto.ids] };
          }
          return null;
        };
        return ir(inicio);
      };
      const ida = seguir(e.b, 1), volta = ida && seguir(e.a, -1);
      if (!volta || abs(subtrair(fixas.get(ida.fixo), fixas.get(volta.fixo))) <= EPS) continue;
      const usados = new Set([e.id, ...ida.ids, ...volta.ids]);
      const c = acharCurto({ ...r, condutores: r.condutores.filter((k) => k.ideal || usados.has(k.id)), chaves: r.chaves.filter((k) => usados.has(k.id)) }, ps.fechadas, fixos);
      if (c) return c;
    }
    return null;
  };
  for (let it = 0; it < maxIt; it++) {
    ps = passada(new Set(r.chaves.filter((c) => c.fechada && !(daChave.get(c.id) ?? []).some((p) => desarmadas.has(p))).map((c) => c.id)));
    curto = acharCurto(r, ps.fechadas, fixos);
    // Magnetico (instantaneo): cai TODO disjuntor cuja corrente passa do limiar da curva dele (seletividade de verdade).
    const mag = r.protecoes.filter((p) => p.correnteA > 0 && !desarmadas.has(p.id) && correnteDe(p) > p.correnteA * (magnetico[p.curva] ?? magnetico.C))
      .sort((a, b) => a.correnteA - b.correnteA);
    if (mag.length) {
      if (curto) curtos.push(curto);
      pulsos.push(Object.fromEntries(r.condutores.filter((c) => !c.ideal).map((c) => [c.id, abs(corr(c.id))])));
      for (const p of mag) {
        const i = correnteDe(p);
        const k = { protecaoId: p.id, correnteA: i, rodada: it, magnetico: true, acimaDaCapacidade: p.capacidadeA > 0 && i > p.capacidadeA };
        const seu = curto && curtoDa(p);
        desarmes.push({ ...k, ...(seu ? { motivo: 'curto', entre: seu.entre, caminho: seu.caminho, condutores: seu.condutores } : { motivo: 'sobrecarga', partida: partindo }) });
      }
      for (const p of mag) desarmadas.add(p.id);
      continue;
    }
    // Diferencial: o que sai pelos polos tem que voltar por eles (soma fasorial). O magnetico e mais rapido: vem antes.
    const fuga = r.protecoes.filter((p) => p.sensibilidadeMa > 0 && !desarmadas.has(p.id) && residual(p) > p.sensibilidadeMa);
    if (!fuga.length) break;
    for (const p of fuga) desarmes.push({ protecaoId: p.id, motivo: 'fuga', residualMa: residual(p), rodada: it });
    for (const p of fuga) desarmadas.add(p.id);
  }

  // ---------- resultado ----------
  if (curto && !curtos.includes(curto)) curtos.push(curto);
  const res = { nos: {}, fasores: {}, cargas: {}, condutores: {}, chaves: {}, protecoes: {}, correnteFixos: {}, desarmes, curtos, pulsos, curtoIdeal, curtoSemProtecao: !!curto, desarmadas: [...desarmadas] };
  for (const n of nos) {
    const v = ps.V.get(uf.achar(n)) ?? null;
    res.fasores[n] = v;
    res.nos[n] = v && abs(v);
  }
  const saida = new Map();
  const sai = (n, i) => fixas.has(n) && saida.set(n, somar(saida.get(n) ?? cx(), i));
  for (const e of metal) {
    const i = corr(e.id);
    sai(e.a, i);
    sai(e.b, cx(-i.re, -i.im));
  }
  for (const k of cargas) {
    const va = ps.V.get(k.a), vb = ps.V.get(k.b);
    let d = va && vb ? subtrair(va, vb) : cx();
    if (abs(d) < 1e-9) d = cx(); // sobra de arredondamento: sem corrente
    const v = abs(d);
    const g = k.P / k.vRef ** 2, h = -g * k.tan;
    const i = cx(d.re * g - d.im * h, d.re * h + d.im * g);
    sai(k.a, i);
    sai(k.b, cx(-i.re, -i.im));
    const nominalV = k.ehBivolt ? maisPerto(v > 1 ? v : Vn) : k.vn;
    const min = (k.ehBivolt ? Math.min(...bivolt) : k.vn) * fracAcesa;
    res.cargas[k.c.id] = {
      tensaoV: v, correnteA: abs(i), va: va ? abs(va) : null, vb: vb ? abs(vb) : null, nominalV,
      ligada: v >= min, potenciaW: g * v * v, brilho: k.ehBivolt ? (v >= min ? 1 : Math.min(1, (v / Math.min(...bivolt)) ** 2)) : Math.min(1, (v / k.vn) ** 2),
      sobretensao: v > (k.ehBivolt ? Math.max(...bivolt) : k.vn) * fracQueima, fraca: v > 1 && v < min, partindo: k.c.fatorPartida > 1,
    };
  }
  for (const n of Object.keys(fixos)) res.correnteFixos[n] = abs(saida.get(uf.achar(n)) ?? cx());
  for (const c of r.condutores) {
    const i = abs(corr(c.id));
    res.condutores[c.id] = { correnteA: i, aquecendo: c.izA > 0 && i > c.izA + EPS };
  }
  for (const c of r.chaves) res.chaves[c.id] = { correnteA: abs(corr(c.id)), fechada: ps.fechadas.has(c.id) };
  for (const p of r.protecoes) {
    const seu = curto && p.correnteA > 0 ? curtoDa(p) : null; // curto que continua passando por ela (vai cair pelo bimetal)
    res.protecoes[p.id] = { correnteA: correnteDe(p), residualMa: p.sensibilidadeMa > 0 ? residual(p) : 0, desarmada: desarmadas.has(p.id), ...(seu ? { curto: { entre: seu.entre, condutores: seu.condutores } } : {}) };
  }
  return res;
}
