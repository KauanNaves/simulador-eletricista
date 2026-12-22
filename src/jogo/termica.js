// Termica do modo Livre (rodada 23). PURO: calor nos fios (I²R do cobre), nos bornes (I²R do contato) e no bimetal dos
// disjuntores. Valores em regras.livre.fisica (a validar: VALIDACAO.md 171 em diante). Contrato: docs/FISICA.md.
//
// Tudo e de 1a ordem: T(t) = alvo + (T0 - alvo) x e^(-t/tau), com solucao exata. Por isso o passo de tempo (dt) nao muda
// o resultado: em vez de "ir somando", calcula a hora exata em que cada limite e passado (src/jogo/fisica.js).
// Fio: alvo = ambiente + 40 K x (I / (Iz x agrupamento))², pois Iz e a corrente que leva o PVC de 30 a 70 °C. A constante
// de tempo do cobre sai do proprio I²t da norma (k = 115: de 70 a 160 °C); em sobrecarga lenta a isolacao aquece junto.

/** tau do cobre sozinho (s), coerente com I²t = k²S² entre 70 e 160 °C. */
export const tauCobreS = (secaoMm2, izA, F) => ((F.fio.servicoC - F.fio.referenciaC) * (F.fio.kAdiabatico * secaoMm2) ** 2) / ((F.fio.curtoC - F.fio.servicoC) * izA ** 2);
/** Alvo e tau de um fio com a corrente I. */
export function curvaDoFio(I, c, F, agrupamento = 1) {
  const x = I / c.izA;
  const tau = tauCobreS(c.secaoMm2, c.izA, F) * (x > F.fio.rapidoVezesIz ? 1 : F.fio.massaIsolacao);
  return { alvo: F.ambienteC + (F.fio.servicoC - F.fio.referenciaC) * (x / agrupamento) ** 2, tau: tau / agrupamento ** 2 };
}
/** Aquecimento final do bimetal (1 = desarma): so passa de 1 acima de kTermico x In. */
export const alvoBimetal = (I, inA, F) => (I / (F.disjuntor.kTermico * inA)) ** 2;
/** Tempo de desarme termico (s reais) partindo do aquecimento q0; Infinity se nao desarma. */
export function tempoDesarmeS(I, inA, F, q0 = 0) {
  const a = alvoBimetal(I, inA, F);
  return q0 >= 1 ? 0 : a <= 1 ? Infinity : F.disjuntor.tauS * Math.log((a - q0) / (a - 1));
}
export const passo = (x0, alvo, tau, t) => alvo + (x0 - alvo) * Math.exp(-t / tau);
/** Quando x (indo para alvo) cruza L: 0 se ja passou, Infinity se nunca chega. */
export const cruza = (x0, alvo, tau, L) => (x0 >= L ? 0 : alvo <= L ? Infinity : tau * Math.log((alvo - x0) / (alvo - L)));
/** Janela [de, ate] em que x fica acima de L. */
export function acima(x0, alvo, tau, L) {
  if (x0 >= L) return [0, alvo >= L ? Infinity : tau * Math.log((x0 - alvo) / (L - alvo))];
  return [cruza(x0, alvo, tau, L), Infinity];
}

/** Fator de agrupamento (tabela 42) de cada fio: so contam os condutores com corrente no mesmo eletroduto. */
function agrupamentos(r, regras, F) {
  const carregados = new Map();
  const fios = r.rede.condutores.filter((c) => c.eletrodutos?.length);
  for (const c of fios) if (r.condutores[c.id].correnteA > F.fio.carregadoFrac * c.izA) for (const e of c.eletrodutos) carregados.set(e, (carregados.get(e) ?? 0) + 1);
  const tabela = regras.fatorAgrupamento.tabela;
  return (c) => {
    const n = Math.ceil(Math.max(0, ...(c.eletrodutos ?? []).map((e) => carregados.get(e) ?? 0)) / 2);
    return tabela.reduce((f, k) => (k.circuitos <= n ? k.fator : f), 1);
  };
}

const planos = new WeakMap();
/**
 * Para onde vai cada temperatura com a rede resolvida r (resolverLivre): { fios: { [id]: { alvo, tau } }, bornes, protecoes }.
 * correntes: outras correntes dos fios (o pulso de um curto). So entra o que esquenta mais de 0,1 °C.
 */
export function planoTermico(r, regras, correntes = null) {
  if (!correntes && planos.has(r)) return planos.get(r);
  const F = regras.livre.fisica;
  const I = (id) => (correntes ? correntes[id] : r.condutores[id]?.correnteA) ?? 0;
  const grupo = agrupamentos(r, regras, F);
  const p = { fios: {}, bornes: {}, protecoes: {} };
  const daFiacao = new Map(r.rede.condutores.map((c) => [c.id, c]));
  const frio = F.ambienteC + 0.1;
  for (const c of r.rede.condutores) {
    if (c.ideal || !(c.izA > 0)) continue;
    const k = curvaDoFio(I(c.id), c, F, grupo(c));
    if (k.alvo > frio) p.fios[c.id] = k;
  }
  // Borne: a temperatura do fio que chega nele + o calor do contato (I²R x resistencia termica).
  const porBorne = new Map();
  for (const l of r.ligacoes) if (l.ohm > 0) porBorne.set(l.borne, [...(porBorne.get(l.borne) ?? []), l]);
  for (const [borne, ls] of porBorne) {
    let calor = 0, base = F.ambienteC;
    for (const l of ls) {
      const id = String(l.fio).split('@')[0];
      if (!daFiacao.has(id)) continue;
      calor += I(id) ** 2 * l.ohm;
      base = Math.max(base, p.fios[id]?.alvo ?? F.ambienteC);
    }
    const alvo = base + calor * F.borne.kPorW;
    if (alvo > frio) p.bornes[borne] = { alvo, tau: F.borne.tauS };
  }
  if (!correntes) {
    for (const k of r.rede.protecoes) if (k.correnteA > 0) {
      const alvo = alvoBimetal(r.protecoes[k.id].correnteA, k.correnteA, F);
      if (alvo > 0.005) p.protecoes[k.id] = { alvo, tau: F.disjuntor.tauS };
    }
    planos.set(r, p);
  }
  return p;
}
export const criarTermica = () => ({ fios: {}, bornes: {}, protecoes: {} });

/** Calor de um curto que o magnetico cortou em `segundos` (I²t): novas temperaturas de fios e bornes. */
export function pulsoTermico(termica, r, regras, correntes, segundos) {
  const T0 = regras.livre.fisica.ambienteC;
  const p = planoTermico(r, regras, correntes);
  const t = { ...criarTermica(), ...termica };
  for (const g of ['fios', 'bornes']) t[g] = { ...t[g], ...Object.fromEntries(Object.entries(p[g]).map(([id, k]) => [id, passo(t[g][id] ?? T0, k.alvo, k.tau, segundos)])) };
  return t;
}

/** Limites de cada grupo: [tipo do evento, temperatura]. */
export const limitesDe = (grupo, F) => (grupo === 'fios' ? [['fio-isolacao', F.fio.curtoC], ['fio-rompido', F.fio.fusaoC]] : grupo === 'bornes' ? [['borne-queimado', F.borne.limiteC]] : []);
export const chaveRegistro = (tipo, alvo) => `${tipo}:${alvo}`;
