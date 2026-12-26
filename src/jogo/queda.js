// Rodada 28: queda de tensao de cada circuito do modo Livre (NBR 5410 6.2.7). Puro (sem three.js, sem DOM).
// Resolve a rede de verdade (rede.js) com SO as cargas daquele circuito, todas ligadas, disjuntores e interruptores
// fechados: nao depende do que esta ligado agora. Mau contato fica de fora (a Inspecao ja avisa dele): a conta e do fio.
import { resolverRede } from './rede.js';
import { comoCx, subtrair, abs } from './complexo.js';
import { redeDoLivre, conexoesDaRede } from './livre.js';
import { montagemDe, funcaoDaCor, QUADRO } from './montagem.js';
import { idCaixa } from './obra.js';
import { pontoDaChave, tomadaDaChave, tomadasDoModulo } from './aparelhos.js';

/** Tudo ligado: chuveiro e aparelhos no botao, nada queimado, motor ja girando. */
function tudoLigado(estado) {
  const en = estado.livre.energia;
  const aparelhos = Object.fromEntries(Object.entries(en.aparelhos ?? {}).filter(([, v]) => v !== false));
  return { ...estado, livre: { ...estado.livre, energia: { ...en, aparelhos, desligados: {}, queimados: {} } } };
}

/**
 * circuitos = circuitosLivres(...). [{ componenteId, pontoId, quedaPct (do quadro ao ponto), totalPct (do padrao ao ponto),
 * correnteA, tensaoV (no ponto), nominalV, secaoIdealMm2 | null }]: o pior ponto de cada circuito que tem carga e fecha.
 */
export function quedasDosCircuitos(estado, fase, regras, circuitos) {
  if (!estado.livre?.quadro || !circuitos.length) return [];
  const { rede, opcoes, ligacoes } = redeDoLivre(tudoLigado(estado), fase, regras);
  const m = montagemDe(estado);
  const conexoes = conexoesDaRede(rede, { chavesFechadas: true });
  const bom = regras.livre.fisica.contato.bomOhm;
  const mau = new Map();
  for (const l of ligacoes) if (l.ohm > bom) mau.set(l.fio.split('@')[0], (mau.get(l.fio.split('@')[0]) ?? 0) + l.ohm - bom);
  const base = {
    ...rede, protecoes: [], chaves: rede.chaves.map((c) => ({ ...c, fechada: true })),
    condutores: rede.condutores.map((c) => (mau.has(c.id) ? { ...c, ohm: c.ohm - mau.get(c.id) } : c)),
  };
  const PADRAO_DE = { 'REDE:F': 'PADRAO:F', 'REDE:F2': 'PADRAO:F2', 'REDE:N': 'PADRAO:N' };
  const fios = new Map(estado.livre.fios.map((f) => [f.id, f]));
  const secoes = Object.keys(regras.capacidadeConducaoA).map(Number).sort((a, b) => a - b);
  const r = [];
  for (const c of circuitos) {
    const cargas = rede.cargas.filter((k) => {
      const chave = k.id.replace(/^carga:/, ''), p = pontoDaChave(chave);
      if (!c.pontos.includes(p)) return false;
      return !tomadasDoModulo(p, m.caixas[idCaixa(p)]?.modulo).length || !!c.tomadas[p]?.includes(tomadaDaChave(chave));
    }).map(({ fatorPartida: _f, ...k }) => k);
    if (!cargas.length) continue;
    // Onde o circuito sai do quadro: um borne para cada fase (e o neutro).
    const saida = {};
    for (const l of m.quadro.ligacoes) {
      const f = fios.get(l.fio.split('@')[0]);
      if (!f || f.rabicho || !c.fios.includes(f.id) || funcaoDaCor(f.cor) === 'terra') continue;
      const de = conexoes.fixo(l.borne);
      if (de) saida[de] ??= l.borne;
    }
    const s = resolverRede({ ...base, cargas }, opcoes);
    const V = (a, b) => (s.fasores[a] && s.fasores[b] ? abs(subtrair(comoCx(s.fasores[a]), comoCx(s.fasores[b]))) : null);
    let pior = null;
    for (const k of cargas) {
      const a = conexoes.fixo(k.a), b = conexoes.fixo(k.b);
      if (!a || !b || a === b || !saida[a] || !saida[b] || !PADRAO_DE[a] || !PADRAO_DE[b]) continue;
      const nominalV = abs(subtrair(comoCx(rede.fixos[a]), comoCx(rede.fixos[b])));
      const v = s.cargas[k.id].tensaoV, noQuadro = V(saida[a], saida[b]), noPadrao = V(PADRAO_DE[a], PADRAO_DE[b]);
      if (!(v > 0) || noQuadro == null || noPadrao == null) continue;
      const quedaPct = ((noQuadro - v) / nominalV) * 100;
      if (!pior || quedaPct > pior.quedaPct) pior = { componenteId: c.componenteId, pontoId: pontoDaChave(k.id.replace(/^carga:/, '')), quedaPct, totalPct: ((noPadrao - v) / nominalV) * 100, tensaoV: v, nominalV };
    }
    if (!pior) continue;
    const correnteA = Math.max(0, ...c.fios.map((id) => s.condutores[id]?.correnteA ?? 0));
    const precisa = (c.secaoMinMm2 * pior.quedaPct) / regras.quedaTensaoMaximaPercent;
    r.push({ ...pior, correnteA, secaoIdealMm2: secoes.find((x) => x >= precisa) ?? null });
  }
  return r;
}
