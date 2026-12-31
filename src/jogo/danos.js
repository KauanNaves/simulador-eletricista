// Danos permanentes do modo Livre (rodada 23): o que a fisica estragou fica estragado ate o jogador trocar a peca.
// PURO: recebe os eventos de avancarFisica (docs/FISICA.md) e devolve outro estado. Valores: regras.livre.danos.
//
// livre.danos = { [alvo]: { tipo, causa, dados } }. Alvos (uma chave por PECA que se troca):
//   'F3' fio ou rabicho          'Q2' disjuntor/DR/DDR        'PADRAO' disjuntor e bornes do padrao (concessionaria troca)
//   'cx-p3' modulo da caixa      'em:cx-p3:EM1' emenda        'barra:B1' barramento
//   'carga:p3' lampada / resistencia do chuveiro              'ap:tv' aparelho (o seu, em qualquer tomada)
// tipo: 'fio-isolacao' | 'fio-rompido' | 'borne-queimado' (dados.bornes) | 'protecao-danificada' (dados.modo: 'aberto' |
//   'colado') | 'carga-queimada'.
// Ctrl+Z nao conserta: ids e caixas sao reaproveitados, entao livre.trocas conta a "geracao" da peca em cada alvo e
// livre.sucata guarda o dano das que sairam (reporDanos devolve o dano certo quando o desfazer traz a peca velha).
// livre.prejuizo = { material, aparelhos } em R$: soma quando queima e nunca volta.
import { montagemDe, QUADRO, PADRAO_LUGAR, ondeDoFio, removerModulo, removerEmenda, emendasDe, ehBloco } from './montagem.js';
import { idCaixa, NOME_PONTO } from './obra.js';
import { tomadasDoModulo, pontoDaChave } from './aparelhos.js';
import { planoTermico } from './termica.js';
import { noDaPonta } from './medicao.js';
import { circuitosLivres, comprimentoFio, precoComponente, precoBarramento, precoPonto, resolverLivre, esquecerFisica, removerFios, removerComponenteLivre, removerBarramento, sincronizarTipos } from './livre.js';

const PADRAO = 'PADRAO';
const VAZIO = Object.freeze({});
export const danosDe = (estado) => estado?.livre?.danos ?? VAZIO;
export const danoDe = (estado, alvo) => danosDe(estado)[alvo] ?? null;
const comLivre = (estado, novo) => ({ ...estado, livre: { ...estado.livre, ...novo } });
const num = (v, c = 1) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: v < 100 ? c : 0 });
const mm2 = (s) => `${num(s)} mm²`;
const reais = (v) => `R$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ---------- pecas ----------
/** A peca dona de um borne ('mod:cx-p3:F' -> 'cx-p3', 'dj:Q2:in' -> 'Q2'). */
export function alvoDoBorne(borne) {
  const [t, a, b] = String(borne).split(':');
  if (t === 'dj') return a;
  if (t === 'mod') return a === PADRAO_LUGAR ? PADRAO : a;
  if (t === 'em') return `em:${a}:${b}`;
  const barra = /^barra-(?:neutro|terra)-(.+)$/.exec(t);
  return barra ? `barra:${barra[1]}` : null;
}
const assinaturaModulo = (m) => (m ? [m.tipo, m.correnteA, m.potenciaW, m.lampada, m.tensaoV].join('/') : null);
const moduloDe = (estado, cx) => montagemDe(estado).caixas[cx]?.modulo ?? null;
const componenteDe = (estado, id) => montagemDe(estado).quadro.trilho.find((k) => k.componente.id === id)?.componente ?? null;
/** "Impressao digital" da peca que esta no alvo agora (null = nao tem peca). Mudou = nao e mais a mesma. */
function pecaEm(estado, alvo) {
  if (alvo === PADRAO || alvo.startsWith('ap:')) return alvo;
  if (alvo.startsWith('cx-')) return assinaturaModulo(moduloDe(estado, alvo));
  if (alvo.startsWith('carga:')) return assinaturaModulo(moduloDe(estado, idCaixa(alvo.slice(6))));
  const m = montagemDe(estado);
  if (alvo.startsWith('em:')) {
    const [, cx, id] = alvo.split(':');
    return emendasDe(estado, cx).some((e) => e.id === id) ? alvo : null;
  }
  if (alvo.startsWith('barra:')) return (m.quadro.barramentos ?? []).some((b) => `barra:${b.id}` === alvo) ? alvo : null;
  if (alvo.startsWith('Q')) return m.quadro.trilho.some((t) => t.componente.id === alvo) ? alvo : null;
  return (estado.livre?.fios ?? []).some((f) => f.id === alvo) ? alvo : null;
}

/** Preco (R$) da peca nova: so ela (sem a caixa chumbada). */
export function precoDaPeca(estado, alvo, regras) {
  const D = regras.livre.danos;
  const m = montagemDe(estado);
  if (alvo === PADRAO) return D.precoPadrao;
  if (alvo.startsWith('ap:')) return (regras.livre.aparelhos.lista.find((a) => `ap:${a.id}` === alvo)?.preco) ?? 0;
  if (alvo.startsWith('carga:')) {
    const mod = moduloDe(estado, idCaixa(alvo.slice(6)));
    if (mod?.tipo === 'chuveiro') return D.precoResistencia;
    const L = regras.livre.precos;
    return L.lampadas?.[`${mod?.lampada ?? 'led'}${mod?.potenciaW ?? 9}`] ?? L.lampada ?? 0;
  }
  if (alvo.startsWith('cx-')) {
    const caixa = (estado.instalacao.caixas ?? []).find((c) => c.id === alvo)?.tipo;
    return precoPonto({ caixa, modulo: moduloDe(estado, alvo) }, regras) - precoPonto({ caixa, modulo: null }, regras);
  }
  if (alvo.startsWith('em:')) {
    const [, cx, id] = alvo.split(':');
    const em = emendasDe(estado, cx).find((e) => e.id === id);
    return em?.tipo === 'conector' ? regras.livre.precos.conector[em.vias] ?? 0 : regras.livre.precos.fitaPorEmenda ?? 0;
  }
  if (alvo.startsWith('barra:')) return precoBarramento((m.quadro.barramentos ?? []).find((b) => `barra:${b.id}` === alvo) ?? {}, regras);
  if (alvo.startsWith('Q')) {
    const t = m.quadro.trilho.find((k) => k.componente.id === alvo);
    return t ? precoComponente(t.componente, regras) : 0;
  }
  const f = estado.livre.fios.find((k) => k.id === alvo);
  return f ? comprimentoFio(estado, regras, f) * (regras.precos.fioPorM[f.secaoMm2] ?? 0) : 0;
}

// ---------- evento da fisica -> dano ----------
/** O disjuntor que deveria proteger o fio: { id, correnteA } ou null. */
function protecaoDoFio(estado, fase, regras, fio) {
  if ([fio.de, fio.ate].includes(PADRAO_LUGAR)) return { id: PADRAO, correnteA: regras.livre.padrao.disjuntorA };
  const c = circuitosLivres(estado, fase, regras).filter((k) => k.fios.includes(fio.id)).sort((a, b) => a.componente.correnteA - b.componente.correnteA)[0];
  return c ? { id: c.componenteId, correnteA: c.componente.correnteA } : null;
}
function motivoDoBorne(estado, borne, regras) {
  const onde = alvoDoBorne(borne) === PADRAO ? PADRAO_LUGAR : /^(?:mod|em):/.test(borne) ? borne.split(':')[1] : QUADRO;
  const m = montagemDe(estado);
  const local = onde === QUADRO ? m.quadro : m.caixas[onde];
  const ls = (local?.ligacoes ?? []).filter((l) => l.borne === borne);
  if (ls.some((l) => !l.apertado)) return borne.startsWith('em:') ? 'aberto' : 'frouxo';
  const { idealMinMm, folgaMm } = regras.montagem.decape;
  if (ls.some((l) => (Number(local.decapados?.[l.fio]) || 0) < idealMinMm - folgaMm)) return 'pouco-cobre';
  return 'corrente';
}

/** Transforma os eventos em danos. Evento repetido (mesma peca, mesmo dano) nao soma de novo. Nada novo: o mesmo estado. */
export function aplicarEventos(estado, eventos, fase, regras) {
  let danos = danosDe(estado);
  const prejuizo = { material: 0, aparelhos: 0, ...(estado.livre?.prejuizo ?? {}) };
  let mudou = false;
  const por = (alvo, dano) => {
    const peca = pecaEm(estado, alvo);
    if (!peca) return;
    if (!danos[alvo]) prejuizo[alvo.startsWith('ap:') ? 'aparelhos' : 'material'] += Math.round(precoDaPeca(estado, alvo, regras) * 100) / 100;
    danos = { ...danos, [alvo]: { ...dano, peca } };
    mudou = true;
  };
  for (const { tipo, alvo, causa, dados = {} } of eventos) {
    if (tipo === 'fio-isolacao' || tipo === 'fio-rompido') {
      const f = (estado.livre?.fios ?? []).find((k) => k.id === alvo);
      const antes = danos[alvo];
      if (!f || antes?.tipo === tipo || antes?.tipo === 'fio-rompido') continue;
      const p = protecaoDoFio(estado, fase, regras, f);
      // Rompeu depois de derreter: a causa e os numeros de quem comecou contam a historia certa.
      por(alvo, { tipo, causa: antes?.causa ?? causa, dados: antes ? { ...antes.dados, tempC: dados.tempC } : { ...dados, secaoMm2: f.secaoMm2, izA: regras.capacidadeConducaoA[String(f.secaoMm2)], disjuntorId: p?.id ?? null, disjuntorA: p?.correnteA ?? null } });
    } else if (tipo === 'borne-queimado') {
      const dono = alvoDoBorne(alvo);
      const antes = dono && danos[dono];
      if (!dono || antes?.dados.bornes?.includes(alvo)) continue;
      const bornes = [...(antes?.dados.bornes ?? []), alvo];
      if (antes) por(dono, { ...antes, dados: { ...antes.dados, bornes } });
      else {
        // Rodada 32: bornes e repartidor nao tem mecanismo: so o ponto queimado para de fazer contato.
        const protecao = /^Q/.test(dono) && !ehBloco(componenteDe(estado, dono));
        por(dono, { tipo: protecao ? 'protecao-danificada' : tipo, causa, dados: { ...dados, bornes, motivo: motivoDoBorne(estado, alvo, regras), ...(protecao ? { modo: 'aberto' } : {}) } });
      }
    } else if (tipo === 'protecao-danificada') {
      // Borne queimado: o calor deforma a caixa e trava o mecanismo (nao liga mais). Curto acima da capacidade: os contatos
      // soldam (nao corta mais). O do padrao nunca fica colado: a concessionaria troca.
      if (danos[alvo]) continue;
      por(alvo, { tipo, causa, dados: { ...dados, modo: causa === 'curto' && alvo !== PADRAO ? 'colado' : 'aberto' } });
    } else if (tipo === 'carga-queimada') {
      const naTomada = tomadasDoModulo(pontoDaChave(alvo), moduloDe(estado, idCaixa(pontoDaChave(alvo)))).length > 0;
      const chave = naTomada ? (regras.livre.aparelhos.lista.some((a) => a.id === dados.aparelhoId) ? `ap:${dados.aparelhoId}` : null) : `carga:${alvo}`;
      if (chave && !danos[chave]) por(chave, { tipo, causa, dados });
    }
  }
  return mudou ? comLivre(estado, { danos, prejuizo }) : estado;
}

// ---------- a peca saiu, o jogador desfez ----------
/** Tira o dano do alvo e guarda na sucata (o desfazer pode trazer a peca velha de volta). */
function arquivar(livre, alvo) {
  const { [alvo]: dano, ...danos } = livre.danos;
  const trocas = livre.trocas ?? {};
  const serie = (livre.serieTrocas ?? 0) + 1;
  return { ...livre, danos, serieTrocas: serie, trocas: { ...trocas, [alvo]: serie }, sucata: { ...(livre.sucata ?? {}), [`${alvo}#${trocas[alvo] ?? 0}`]: dano } };
}
const semQueimado = (livre, pontoId) => {
  if (!livre.energia?.queimados?.[pontoId]) return livre;
  const { [pontoId]: _q, ...queimados } = livre.energia.queimados;
  return { ...livre, energia: { ...livre.energia, queimados } };
};
/** Mantem os danos coerentes com o que esta montado (chamado em energizar): a peca saiu, o dano sai com ela. */
export function acertarDanos(estado) {
  const danos = danosDe(estado);
  const alvos = Object.keys(danos);
  if (!alvos.length) return estado;
  let livre = estado.livre;
  for (const alvo of alvos) {
    const p = pecaEm(estado, alvo);
    const fixa = alvo.startsWith('carga:') ? alvo.slice(6) : null;
    if (p && p === (danos[alvo].peca ?? p)) {
      // Lampada/resistencia queimada continua queimada mesmo se a energia foi reiniciada.
      if (fixa && !livre.energia.queimados?.[fixa]) livre = { ...livre, energia: { ...livre.energia, queimados: { ...livre.energia.queimados, [fixa]: { tensaoV: danos[alvo].dados.tensaoV, nominalV: danos[alvo].dados.nominalV } } } };
      continue;
    }
    livre = arquivar(livre, alvo);
    if (fixa) livre = semQueimado(livre, fixa);
  }
  return livre === estado.livre ? estado : { ...estado, livre };
}
/** O que a fotografia do desfazer precisa guardar alem da obra. */
export const marcaDeTrocas = (estado) => estado.livre?.trocas ?? {};
/**
 * Desfazer: `volta` e o estado reposto (a obra de antes); `atual`, o de agora; trocas, a marcaDeTrocas da fotografia. A
 * peca que e a mesma mantem o dano de agora; a que tinha saido volta estragada; o prejuizo nao volta.
 */
export function reporDanos(volta, atual, trocas = marcaDeTrocas(volta)) {
  const a = atual.livre;
  if (!a?.danos) return volta;
  const danos = {};
  const agora = a.trocas ?? {}, sucata = a.sucata ?? {};
  const alvos = new Set([...Object.keys(a.danos), ...Object.keys(sucata).map((k) => k.slice(0, k.lastIndexOf('#')))]);
  let queimados = volta.livre.energia?.queimados ?? {};
  const novasTrocas = { ...agora };
  for (const alvo of alvos) {
    const g = alvo === PADRAO || alvo.startsWith('ap:') ? agora[alvo] ?? 0 : trocas[alvo] ?? 0;
    const mesma = g === (agora[alvo] ?? 0);
    const dano = mesma ? a.danos[alvo] : sucata[`${alvo}#${g}`];
    if (g) novasTrocas[alvo] = g;
    else delete novasTrocas[alvo];
    if (dano) danos[alvo] = dano;
    else if (alvo.startsWith('carga:') && !mesma && queimados[alvo.slice(6)]) {
      const { [alvo.slice(6)]: _q, ...resto } = queimados;
      queimados = resto;
    }
  }
  return comLivre(volta, { danos, trocas: novasTrocas, sucata, serieTrocas: a.serieTrocas ?? 0, prejuizo: a.prejuizo, energia: { ...volta.livre.energia, queimados } });
}
/** Danos de um save: so o que tem forma certa (a sucata nao serve sem o historico). */
export function danosDoSave(livre) {
  const ok = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const { danos, prejuizo, trocas: _t, sucata: _s, serieTrocas: _n, ...resto } = livre;
  const bons = ok(danos) ? Object.fromEntries(Object.entries(danos).filter(([, d]) => ok(d) && typeof d.tipo === 'string' && ok(d.dados))) : {};
  const v = (x) => Math.max(0, Number(x) || 0);
  return { ...resto, ...(Object.keys(bons).length ? { danos: bons } : {}), ...(ok(prejuizo) ? { prejuizo: { material: v(prejuizo.material), aparelhos: v(prejuizo.aparelhos) } } : {}) };
}

// ---------- trocar no lugar ----------
/** Troca no lugar o que nao tem "tirar e por outro" na obra: 'carga:p3' (lampada, resistencia), 'PADRAO', 'ap:tv'. */
export function trocarPeca(estado, alvo) {
  const fixa = alvo.startsWith('carga:') ? alvo.slice(6) : null;
  let livre = estado.livre;
  if (livre.danos?.[alvo]) livre = arquivar(livre, alvo);
  if (fixa) livre = semQueimado(livre, fixa);
  if (alvo.startsWith('ap:')) for (const [k, id] of Object.entries(livre.energia.aparelhos ?? {})) if (`ap:${id}` === alvo) livre = semQueimado(livre, k);
  if (livre === estado.livre) return estado;
  let e = { ...estado, livre };
  if (alvo === PADRAO) for (const k of [PADRAO, 'F', 'F2', 'N', 'PE']) e = esquecerFisica(e, k === PADRAO ? k : `mod:${PADRAO_LUGAR}:${k}`);
  return e;
}

/** Danos que a mira (ou o ponteiro no close) encontra num item da ajuda/etiqueta: [alvo], do que sai primeiro ao ultimo. */
export function alvosDoItem(estado, item) {
  const danos = danosDe(estado);
  if (!item || !Object.keys(danos).length) return [];
  const fio = (f) => danos[f.id];
  const fios = estado.livre.fios;
  switch (item.tipo) {
    case 'fio': return [String(item.id).split('@')[0]].filter((k) => danos[k]);
    case 'componente': return danos[item.id] ? [item.id] : [];
    case 'padrao': return danos[PADRAO] ? [PADRAO] : [];
    case 'emenda': return [`em:${String(item.id).replace('/', ':')}`].filter((k) => danos[k]);
    case 'borne': return [alvoDoBorne(item.id)].filter((k) => danos[k]);
    case 'eletroduto': return fios.filter((f) => f.eletrodutos.includes(item.id) && fio(f)).map((f) => f.id);
    case 'quadro': return [...Object.keys(danos).filter((k) => /^(Q\d|barra:|em:quadro:)/.test(k)), ...fios.filter((f) => (f.de === QUADRO || f.ate === QUADRO) && fio(f)).map((f) => f.id)];
    case 'caixa': {
      const cx = item.id, p = cx.slice(3);
      return [...[`carga:${p}`, cx].filter((k) => danos[k]), ...Object.keys(danos).filter((k) => k.startsWith(`em:${cx}:`)), ...fios.filter((f) => (f.de === cx || f.ate === cx) && fio(f)).map((f) => f.id)];
    }
    default: return [];
  }
}
/** Aparelhos queimados que estao nas tomadas da caixa mirada: ['ap:tv']. */
export function aparelhosQueimadosEm(estado, item) {
  if (item?.tipo !== 'caixa') return [];
  const en = estado.livre?.energia ?? {};
  return [...new Set(Object.entries(en.aparelhos ?? {}).filter(([k]) => idCaixa(pontoDaChave(k)) === item.id && en.queimados?.[k]).map(([, id]) => `ap:${id}`))].filter((k) => danosDe(estado)[k]);
}
/** Remover no que esta queimado: tira so a peca estragada (a caixa, o conduite e o resto ficam). */
export function tirarDanificado(estado, alvo) {
  if (alvo === PADRAO || alvo.startsWith('carga:') || alvo.startsWith('ap:')) return trocarPeca(estado, alvo);
  if (alvo.startsWith('cx-')) return sincronizarTipos(removerModulo(estado, alvo));
  if (alvo.startsWith('em:')) return removerEmenda(estado, alvo.split(':')[1], alvo.split(':')[2]);
  if (alvo.startsWith('barra:')) return removerBarramento(estado, alvo.slice(6));
  if (alvo.startsWith('Q')) return removerComponenteLivre(estado, alvo);
  return removerFios(estado, [alvo]);
}

// ---------- consequencia na rede (redeDoLivre) ----------
/** O borne queimou? O contato virou carvao: aberto (o fio continua com tensao ate a ponta). */
export const borneQueimado = (estado, borne) => !!danosDe(estado)[alvoDoBorne(borne)]?.dados?.bornes?.includes(borne);
/** 'aberto' | 'colado' | null: o que restou do disjuntor/DR. */
export const modoDaProtecao = (estado, id) => danosDe(estado)[id]?.dados?.modo ?? null;
/** Dois fios com a capa derretida no mesmo eletroduto se encostam: condutor entre eles (curto, se forem de potenciais diferentes). */
export function contatosEntreFios(estado, condutores, regras) {
  const nus = (estado.livre?.fios ?? []).filter((f) => danosDe(estado)[f.id]?.tipo === 'fio-isolacao');
  const no = new Map(condutores.map((c) => [c.id, c]));
  const r = [];
  nus.forEach((f, i) => {
    for (const g of nus.slice(i + 1)) {
      if (!f.eletrodutos.some((e) => g.eletrodutos.includes(e))) continue;
      r.push({ id: `dano:${f.id}|${g.id}`, a: no.get(f.id).b, b: g.de === f.ate ? no.get(g.id).a : no.get(g.id).b, ohm: regras.livre.danos.contatoFiosOhm, dano: true });
    }
  });
  return r;
}

// ---------- antes de queimar ----------
/** O que esta quente e vai queimar se continuar: [{ alvo, tempC, lugares }] (cheiro e estalo dao tempo de desligar). */
export function sinaisDePerigo(estado, fase, regras) {
  const t = estado.livre?.energia?.termica;
  if (!t || !(Object.keys(t.fios).length || Object.keys(t.bornes).length)) return [];
  const D = regras.livre.danos, F = regras.livre.fisica;
  const plano = planoTermico(resolverLivre(estado, fase, regras), regras);
  const r = [];
  for (const [id, tempC] of Object.entries(t.fios)) if (tempC >= D.avisoFioC && plano.fios[id]?.alvo > F.fio.sobrecargaC && !danosDe(estado)[id]) r.push({ alvo: id, tempC, lugares: lugaresDoAlvo(estado, id) });
  for (const [b, tempC] of Object.entries(t.bornes)) {
    const alvo = alvoDoBorne(b);
    if (tempC >= D.avisoBorneC && plano.bornes[b]?.alvo > F.borne.limiteC && alvo && !danosDe(estado)[alvo]) r.push({ alvo, tempC, lugares: lugaresDoAlvo(estado, alvo) });
  }
  return r;
}
/** Onde a peca esta ('quadro' | 'padrao' | 'cx-...'): fumaca, faisca e aviso. */
export function lugaresDoAlvo(estado, alvo) {
  if (alvo === PADRAO) return [PADRAO_LUGAR];
  if (/^(Q\d|barra:)/.test(alvo)) return [QUADRO];
  if (alvo.startsWith('cx-')) return [alvo];
  if (alvo.startsWith('em:')) return [alvo.split(':')[1]];
  if (alvo.startsWith('carga:')) return [idCaixa(alvo.slice(6))];
  if (alvo.startsWith('ap:')) {
    const p = danoDe(estado, alvo)?.dados.pontoId;
    return p ? [idCaixa(p)] : [];
  }
  const f = estado.livre.fios.find((k) => k.id === alvo);
  return f ? [...new Set([f.de, f.ate])] : [];
}
export const nomeDoLugar = (estado, onde) => (onde === QUADRO ? 'quadro' : onde === PADRAO_LUGAR ? 'padrão de entrada' : `${(NOME_PONTO[estado.instalacao.pontos.find((p) => idCaixa(p.id) === onde)?.tipo] ?? 'caixa').toLowerCase()} ${onde.slice(3).replace(/^.*-/, '')}`);

// ---------- choque ----------
/** Tensao (V) numa ponta de fio que a mao encosta (cobre a mostra, ou capa derretida), se der choque; senao 0. */
export function choqueNaPonta(estado, fase, regras, pontaId) {
  const p = noDaPonta(estado, pontaId);
  if (!(p.decapeMm > 0) && !danoDe(estado, String(pontaId).split('@')[0])) return 0;
  const v = Math.abs(resolverLivre(estado, fase, regras).nos[p.no] ?? 0);
  return v >= regras.livre.limiteChoqueV ? v : 0;
}
/** O mesmo para a peca queimada que o jogador tira com a mao. */
export function choqueNaPeca(estado, fase, regras, alvo) {
  const f = (estado.livre?.fios ?? []).find((k) => k.id === alvo);
  if (f) return Math.max(...(f.rabicho ? [1, 2].map((n) => `${f.id}@${f.de}#${n}`) : [`${f.id}@${f.de}`, `${f.id}@${f.ate}`]).map((k) => choqueNaPonta(estado, fase, regras, k)));
  const m = montagemDe(estado);
  const pontas = [m.quadro, ...Object.values(m.caixas)].flatMap((l) => l.ligacoes ?? []).filter((l) => alvoDoBorne(l.borne) === alvo && ondeDoFio(l.fio)).map((l) => l.fio);
  return Math.max(0, ...pontas.map((k) => choqueNaPonta(estado, fase, regras, k)));
}

// ---------- textos ----------
/** Nome da peca ('Fio F3', 'Disjuntor Q2 (C20)', 'Tomada p3'). */
export function nomeDaPeca(estado, alvo, regras) {
  if (alvo === PADRAO) return 'Disjuntor do padrão';
  if (alvo.startsWith('ap:')) return regras.livre.aparelhos.lista.find((a) => `ap:${a.id}` === alvo)?.nome ?? 'Aparelho';
  if (alvo.startsWith('carga:')) {
    const t = moduloDe(estado, idCaixa(alvo.slice(6)))?.tipo;
    return t === 'chuveiro' ? 'Resistência do chuveiro' : t === 'campainha' ? 'Campainha' : 'Lâmpada';
  }
  if (alvo.startsWith('em:')) return `Emenda ${alvo.split(':')[2]}`;
  if (alvo.startsWith('barra:')) return `Barramento ${alvo.slice(6)}`;
  if (alvo.startsWith('cx-')) {
    const n = nomeDoLugar(estado, alvo);
    return n[0].toUpperCase() + n.slice(1);
  }
  const c = montagemDe(estado).quadro.trilho.find((k) => k.componente.id === alvo)?.componente;
  if (ehBloco(c)) return `${c.tipo === 'bornes' ? 'Bornes' : 'Repartidor'} ${alvo}`;
  if (c) return `${{ dr: 'DR', idr: 'DDR' }[c.tipo] ?? 'Disjuntor'} ${alvo} (${c.tipo === 'dr' ? '' : c.curva}${c.correnteA}${c.tipo === 'dr' ? ' A' : ''})`;
  return `${estado.livre.fios.find((f) => f.id === alvo)?.rabicho ? 'Rabicho' : 'Fio'} ${alvo}`;
}
const secoes = (regras) => Object.entries(regras.capacidadeConducaoA).map(([s, iz]) => [Number(s), iz]).filter(([s]) => regras.livre.secoesMm2.includes(s)).sort((a, b) => a[0] - b[0]);
/** { curto ('capa derretida'), causa, evitar, conserto }: frases curtas com os numeros do evento. */
export function textoDano(estado, alvo, regras) {
  const d = danoDe(estado, alvo);
  if (!d) return null;
  const k = d.dados;
  const A = (v) => `${num(v)} A`;
  if (d.tipo.startsWith('fio-')) {
    const curto = d.tipo === 'fio-rompido' ? 'rompido: o cobre fundiu' : 'capa derretida, cobre à mostra';
    const conserto = 'Desligue o disjuntor, tire o fio com Remover e passe outro.';
    if (d.causa === 'curto' || !(k.correnteA > 0)) return { curto, causa: `${mm2(k.secaoMm2)}: um curto-circuito passou por ele.`, evitar: 'Ache o curto antes de passar outro fio.', conserto };
    const maior = k.disjuntorA > k.izA;
    const grosso = maior && secoes(regras).find(([, iz]) => iz >= k.disjuntorA);
    const dj = maior && [...regras.livre.disjuntoresA].filter((a) => a <= k.izA).pop();
    return { curto, conserto, causa: `${mm2(k.secaoMm2)} com ${A(k.correnteA)} (aguenta ${A(k.izA)}).`,
      evitar: maior ? `Disjuntor de ${A(k.disjuntorA)} não protege esse fio: use ${grosso ? `fio de ${mm2(grosso[0])}` : 'fio mais grosso'}${dj ? ` ou disjuntor de até ${A(dj)}` : ''}.` : 'Divida a carga em mais circuitos; muitos fios juntos no conduíte também esquentam.' };
  }
  if (d.tipo === 'carga-queimada') {
    const ap = alvo.startsWith('ap:');
    return { curto: 'queimado', causa: `Feito para ${k.nominalV} V, recebeu ${Math.round(k.tensaoV)} V.`, evitar: `Confira a tensão com o multímetro antes de ligar${k.tensaoV < 200 ? ' (neutro solto também sobe a tensão)' : ''}.`, conserto: ap ? 'Troque no menu da tomada.' : 'Mire com Remover para trocar.' };
  }
  const motivo = { frouxo: 'parafuso frouxo', aberto: 'alavanca aberta', 'pouco-cobre': 'pouco cobre no borne' }[k.motivo] ?? 'corrente demais no contato';
  const doBorne = { causa: `Esquentou${k.correnteA > 0 ? ` com ${A(k.correnteA)}` : ' demais'}: ${motivo}.`, evitar: { 'pouco-cobre': 'Descasque 10 a 12 mm.', corrente: 'Ligue menos carga nele.', aberto: 'Feche a alavanca de cada via.' }[k.motivo] ?? 'Aperte cada parafuso até a catraca travar.' };
  // Rodada 28: contato bom, mas o fio chegou nele quente demais (fio fino para a corrente).
  if (d.causa === 'sobrecarga' && k.motivo === 'corrente') Object.assign(doBorne, { causa: `O fio chegou nele quente demais${k.correnteA > 0 ? ` (${A(k.correnteA)})` : ''}.`, evitar: 'Confira a bitola do fio e o disjuntor.' });
  if (alvo === PADRAO) return { curto: 'queimado', conserto: 'Mire com Remover: a concessionária troca.', ...(k.bornes ? doBorne : { causa: `Curto de ${A(k.correnteA)}, acima do que ele corta.`, evitar: 'Desfaça o curto antes de religar.' }) };
  if (d.tipo === 'protecao-danificada') {
    const conserto = 'Tire com Remover e encaixe outro.';
    if (k.modo === 'colado') return { curto: 'contatos soldados: não corta mais', causa: `Curto de ${A(k.correnteA)}; ele corta até ${A(k.capacidadeA)}.`, evitar: 'Desfaça o curto e use a proteção de trás para desligar.', conserto: `Desligue o padrão. ${conserto}` };
    return { curto: 'derretido, não liga mais', ...doBorne, conserto };
  }
  return { curto: 'borne queimado', ...doBorne, conserto: alvo.startsWith('cx-') ? 'Desligue o disjuntor, tire com Remover (a caixa e os fios ficam) e ponha outro.' : 'Desligue o disjuntor, tire no close e ponha outro.' };
}
/** Uma linha para o aviso, a dica e a Inspecao. */
export function fraseDano(estado, alvo, regras, { conserto = false } = {}) {
  const t = textoDano(estado, alvo, regras);
  return t && `${nomeDaPeca(estado, alvo, regras)}: ${t.curto}. ${t.causa} ${t.evitar}${conserto ? ` ${t.conserto}` : ''}`;
}
/** 'Prejuízo: material R$ x · aparelhos R$ y' ('' sem prejuizo). */
export function textoPrejuizo(estado) {
  const p = estado.livre?.prejuizo;
  return p && (p.material > 0 || p.aparelhos > 0) ? `Prejuízo com o que queimou: material ${reais(p.material)} · aparelhos ${reais(p.aparelhos)}` : '';
}
/** Eletrodutos com fio queimado dentro (a marca de fuligem na parede). */
export const eletrodutosQueimados = (estado) => [...new Set((estado.livre?.fios ?? []).filter((f) => danosDe(estado)[f.id]).flatMap((f) => f.eletrodutos))];
