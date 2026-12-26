// Medicao (rodada 15): multimetro (V~, continuidade/ohm, alicate A), detector de tensao por aproximacao e testador
// de tomada de 3 LEDs. PURO: le a solucao da rede (src/jogo/rede.js) e nao conhece three.js nem DOM. Contrato:
// docs/LIVRE.md, secao "Medicao". Regras a validar: VALIDACAO.md.
//
// `med` = o que resolverLivre devolve (ou { ...resolverRede(rede, opcoes), rede, opcoes } num teste):
//   { rede, opcoes, nos: { [no]: V | null }, condutores: { [id]: { correnteA } }, chaves: { [id]: { fechada } } }.
// Os nos sao os bornes ('mod:cx-p3:F', 'dj:Q1:out', 'barra-neutro:1', 'em:cx-p3:EM1:2') e as pontas soltas
// ('ponta:F4@cx-p3'). Tensao null = no flutuante (nao chega a nenhuma fonte, nem por carga).
import { resolverRede } from './rede.js';
import { ondeDoBorne, ondeDoFio } from './montagem.js';
import { idCaixa } from './obra.js';
import { comoCx, subtrair, abs } from './complexo.js';
import { borneQueimado } from './danos.js';

export const MEDICAO_PADRAO = Object.freeze({ limiteEnergizadoV: 5, bipOhm: 50, limiteDetectorV: 50, limiteLedV: 50 });
const cfg = (o) => ({ ...MEDICAO_PADRAO, ...(o ?? {}) });
const tensao = (med, no) => (med?.nos?.[no] ?? null);
/** Rodada 17: |Va - Vb| pelos fasores (127/220 V: F1-F2 = 220, F-N = 127, fases iguais = 0); null = flutuante. */
export function diferencaV(med, noA, noB) {
  const fa = med?.fasores?.[noA], fb = med?.fasores?.[noB];
  if (fa !== undefined || fb !== undefined) return fa == null || fb == null ? null : abs(subtrair(comoCx(fa), comoCx(fb)));
  const va = tensao(med, noA), vb = tensao(med, noB);
  return va == null || vb == null ? null : Math.abs(va - vb);
}

/** V~ entre dois nos: { volts: numero | null, flutuante, texto: '220 V' | 'flutuante' }. */
export function medirTensao(med, noA, noB) {
  const v = diferencaV(med, noA, noB);
  if (v == null) return { volts: null, flutuante: true, texto: 'flutuante' };
  // Rodada 23: neutro com corrente tem alguns volts para o terra (queda no fio): abaixo de 10 V mostra decimos.
  return { volts: v, flutuante: false, texto: v >= 0.05 && v < 9.95 ? `${v.toFixed(1).replace('.', ',')} V` : `${Math.round(v)} V` };
}

/**
 * Continuidade / ohm entre dois nos. So com o trecho desenergizado (nenhuma das pontas com tensao): energizado devolve
 * { energizado: true, aviso }. Desenergizado: resolve a rede SEM as fontes (1 V de teste entre as pontas, chaves como
 * estao, cargas como resistencia V²/P) -> { ohms: numero | Infinity, continuidade (bip: ohms <= bipOhm), texto }.
 */
export function medirContinuidade(med, noA, noB, opcoes) {
  const o = cfg(opcoes);
  const va = tensao(med, noA);
  const vb = tensao(med, noB);
  if (Math.max(Math.abs(va ?? 0), Math.abs(vb ?? 0)) > o.limiteEnergizadoV) {
    return { energizado: true, aviso: 'Desligue o disjuntor para medir continuidade', ohms: null, continuidade: false, texto: '⚠ tensão' };
  }
  const fim = (ohms) => ({ energizado: false, ohms, continuidade: ohms <= o.bipOhm, texto: !Number.isFinite(ohms) ? 'OL' : ohms < 10 ? `${ohms.toFixed(1).replace('.', ',')} Ω` : `${Math.round(ohms)} Ω` });
  if (noA === noB) return fim(0);
  const rede = med.rede ?? {};
  const chaves = (rede.chaves ?? []).map((c) => ({ ...c, fechada: !!med.chaves?.[c.id]?.fechada }));
  const Vn = med.opcoes?.tensaoNominalV ?? Math.max(1, ...Object.values(rede.fixos ?? { x: 220 }).map(Math.abs));
  // Fonte eletronica (bivolt) lida como a resistencia da potencia dela na tensao da rede (o multimetro poe ~1 V).
  const cargas = (rede.cargas ?? []).map((c) => ({ ...c, fatorPartida: 1, classe: 'resistivo', tensaoNominalV: Number(c.tensaoNominalV) > 0 ? c.tensaoNominalV : med.cargas?.[c.id]?.nominalV }));
  const r = resolverRede({ fixos: { [noA]: 1, [noB]: 0 }, condutores: rede.condutores ?? [], chaves, cargas, protecoes: [] }, { tensaoNominalV: Vn, maxIteracoes: 1 });
  if (r.curtoIdeal) return fim(0); // a mesma peca de metal
  // Rodada 23: o fio e o contato tem resistencia; o visor so mostra decimos (um fio bom le 0,0).
  const ohms = r.correnteFixos[noA] > 1e-9 ? 1 / r.correnteFixos[noA] : Infinity;
  return fim(ohms < 10 ? Math.round(ohms * 10) / 10 : ohms);
}

/** Alicate amperimetro: corrente no fio (A), sem abrir o circuito. */
export function medirCorrente(med, fioId) {
  const i = med?.condutores?.[fioId]?.correnteA ?? 0;
  return { amperes: i, texto: `${i.toFixed(2).replace('.', ',')} A` };
}

// LEDs do testador: cada um acende com tensao entre um par de contatos da tomada.
export const LEDS_TESTADOR = Object.freeze([
  { id: 'fn', cor: 'ambar', par: ['F', 'N'], nome: 'F–N' },
  { id: 'ft', cor: 'ambar', par: ['F', 'PE'], nome: 'F–T' },
  { id: 'nt', cor: 'vermelho', par: ['N', 'PE'], nome: 'N–T' },
]);
/** Legenda do testador (padrao dos 3 LEDs F–N, F–T, N–T -> diagnostico). */
export const LEGENDA_TESTADOR = Object.freeze({
  '110': { id: 'correta', texto: 'correta' },
  '100': { id: 'sem-terra', texto: 'sem terra' },
  '010': { id: 'sem-neutro', texto: 'sem neutro' },
  '101': { id: 'invertidos', texto: 'fase e neutro invertidos' },
  '001': { id: 'fase-no-terra', texto: 'fase no terra' },
  '000': { id: 'sem-energia', texto: 'sem energia' },
});
/** Rodada 28: tomada 220 V certa do 127/220 V (F1 + F2): os 3 LEDs acendem. */
export const CORRETA_FF = Object.freeze({ id: 'correta-ff', texto: 'correta (220 V, duas fases)' });
/** O testador deu "certo"? */
export const tomadaCorreta = (t) => t?.id === 'correta' || t?.id === CORRETA_FF.id;
/**
 * Os dois polos sao fases a 120°? F-T e N-T iguais e F-N = √3 vezes elas (220 = 1,73 x 127). O neutro solto tambem acende os
 * 3 LEDs, mas com tensoes tortas: ai continua "ligacao errada".
 */
function duasFases(fn, ft, nt) {
  const media = (ft + nt) / 2;
  return media > 0 && Math.abs(ft - nt) <= 0.08 * media && Math.abs(fn / (Math.sqrt(3) * media) - 1) <= 0.05;
}

/**
 * Testador de tomada: { leds: [bool, bool, bool], padrao: '110', id, texto, tensaoV, tensaoTexto ('127 V' | '220 V' | '') }.
 * bornes (rodada 27): nomes dos bornes da tomada testada num conjunto (aparelhos.tomadasDoModulo: { F: 'F2', N: 'N2', PE: 'PE2' }).
 */
export function testarTomada(med, pontoId, opcoes, bornes = null) {
  const o = cfg(opcoes);
  const cx = idCaixa(pontoId);
  const no = (n) => `mod:${cx}:${bornes?.[n] ?? n}`;
  const d2 = (a, b) => diferencaV(med, no(a), no(b));
  const leds = LEDS_TESTADOR.map(({ par: [a, b] }) => (d2(a, b) ?? 0) >= o.limiteLedV);
  const padrao = leds.map((l) => (l ? '1' : '0')).join('');
  const ff = padrao === '111' && duasFases(...LEDS_TESTADOR.map(({ par: [a, b] }) => d2(a, b)));
  const d = ff ? CORRETA_FF : LEGENDA_TESTADOR[padrao] ?? { id: 'ligacao-errada', texto: 'ligação errada' };
  // Rodada 17: o visor mostra a tensao F-N da tomada (127 V ou 220 V; num circuito F-F, o "N" recebe a outra fase).
  const tensaoV = leds[0] ? d2('F', 'N') : 0;
  return { leds, padrao, ...d, tensaoV, tensaoTexto: leds[0] ? `${Math.round(tensaoV)} V` : '' };
}

/** Nos de um alvo: no direto, fio (as duas pontas), caixa/quadro (todos os nos de la). */
function nosDoAlvo(med, alvo) {
  const a = String(alvo);
  if (a in (med.nos ?? {})) return [a];
  const fio = (med.rede?.condutores ?? []).find((c) => c.id === a);
  if (fio) return [fio.a, fio.b];
  return Object.keys(med.nos ?? {}).filter((n) => ondeDoBorne(n) === a || (n.startsWith('ponta:') && ondeDoFio(n.slice(6)) === a) || n.startsWith(`EM:${a}:`));
}

/** Detector de tensao por aproximacao: { energizado, tensaoV } (tensao para o terra / neutro, a maior do alvo). */
export function detectar(med, alvo, opcoes) {
  const o = cfg(opcoes);
  const tensaoV = Math.max(0, ...nosDoAlvo(med, alvo).map((n) => Math.abs(tensao(med, n) ?? 0)));
  return { energizado: tensaoV >= o.limiteDetectorV, tensaoV };
}

/** Opcoes a partir de regras.livre.medicao. */
export const opcoesMedicao = (regras) => cfg(regras?.livre?.medicao);

// ---------- ponte com o estado do Livre ----------
/**
 * No da rede de uma ponta de fio ('F4@cx-p3', 'F7@cx-p3#1'): o borne onde ela esta ligada (se descascada) ou o no
 * proprio 'ponta:<id>'. { no, decapeMm, ligada }.
 */
export function noDaPonta(estado, pontaId) {
  const onde = ondeDoFio(pontaId);
  const m = estado?.montagem;
  const local = onde === 'quadro' ? m?.quadro : m?.caixas?.[onde];
  const decapeMm = Number(local?.decapados?.[pontaId]) || 0;
  const l = (local?.ligacoes ?? []).find((k) => k.fio === pontaId);
  return { no: l && decapeMm > 0 && !borneQueimado(estado, l.borne) ? l.borne : `ponta:${pontaId}`, decapeMm, ligada: !!l };
}
/** Id do fio de uma ponta ('F4@cx-p3#1' -> 'F4'). */
export const fioDaPontaId = (pontaId) => String(pontaId).split('@')[0];
