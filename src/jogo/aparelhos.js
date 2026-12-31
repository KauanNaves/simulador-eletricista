// Aparelhos ligados nas tomadas do modo Livre (rodada 23): o que esta em cada tomada, o plugue (10/20 A), o
// benjamim/extensao e as contas de corrente. Logica pura, sem DOM. Dados: regras.livre.aparelhos.
//
// energia.aparelhos[chave] = id do aparelho (true = generico dos saves antigos). A chave diz a tomada:
//   'p3'     a tomada do ponto (na dupla, a de cima)      'p3#2'    a 2a do conjunto (na dupla, a de baixo), 'p3#3'...
//   'p3/1'   1a tomada do benjamim/extensao ligado em 'p3' (e 'p3#2/1' no de baixo)
// energia.desligados[chave] = true: esta na tomada, mas desligado no botao dele. A carga na rede e `carga:${chave}`
// e energia.queimados usa a mesma chave. Save antigo (so 'p3') continua valendo sem migrar.
import { tomadasDe } from './conjuntos.js';

/** Id do ponto de uma chave de tomada ('p3#2/1' -> 'p3'). */
export const pontoDaChave = (chave) => String(chave ?? '').split(/[#/]/)[0];
/** Chave da tomada da parede onde a chave esta ('p3#2/1' -> 'p3#2'). */
export const tomadaDaChave = (chave) => String(chave ?? '').split('/')[0];

const energiaDe = (estado) => estado.livre?.energia ?? {};
const comEnergia = (estado, fn) => ({ ...estado, livre: { ...estado.livre, energia: fn(energiaDe(estado)) } });
const moduloDoPonto = (estado, pontoId) => estado.montagem?.caixas?.[`cx-${pontoId}`]?.modulo ?? null;
const rotuloTensao = (t) => (t === 'bivolt' ? 'bivolt' : `${t} V`);

/**
 * Tomadas (femeas) de um modulo: [{ chave, nome ('Tomada' ou 'De cima'...), F, N, PE (bornes do modulo), correnteA }].
 * Rodada 27: vale para todo conjunto com tomada (conjuntos.js); a 1a fica com o id do ponto, as outras com '#2', '#3'...
 */
export function tomadasDoModulo(pontoId, mod) {
  return tomadasDe(mod).map((t, i) => {
    const borne = (local) => t.bornes.find((b) => b.local === local).nome;
    return { chave: i ? `${pontoId}#${i + 1}` : pontoId, nome: t.posicao ? t.posicao[0].toUpperCase() + t.posicao.slice(1) : 'Tomada', F: borne('F'), N: borne('N'), PE: borne('PE'), correnteA: t.correnteA };
  });
}
/** Corrente nominal (A) da tomada do modulo: 10 ou 20. chave ('p3#2'): qual delas (sem chave, a primeira). */
export function correnteDaTomada(mod, regras, chave = null) {
  const ts = tomadasDe(mod);
  return (ts[(Number(tomadaDaChave(chave).split('#')[1]) || 1) - 1] ?? ts[0])?.correnteA ?? regras.montagem.tomada.correntesA[0];
}

export const adaptadorDe = (regras, id) => (regras.livre.aparelhos?.adaptadores ?? []).find((a) => a.id === id) ?? null;

/**
 * Aparelho de uma chave: { id, nome ('Micro-ondas 127 V'), nomeBase, potenciaW, tensaoV: 127|220|'bivolt', fp, partida, ... }
 * (true dos saves antigos = generico de tugVA, bivolt) ou null. Benjamim/extensao: { ..., adaptador: true, potenciaW: 0 }.
 */
export function aparelhoDaTomada(estado, chave, regras) {
  const v = energiaDe(estado).aparelhos?.[chave];
  if (!v) return null;
  const adaptador = adaptadorDe(regras, v);
  if (adaptador) return { ...adaptador, adaptador: true, nomeBase: adaptador.nome, potenciaW: 0, tensaoV: 'bivolt' };
  return aparelhoNaCasa((regras.livre.aparelhos?.lista ?? []).find((k) => k.id === v), estado.livre?.fornecimento)
    ?? { id: 'generico', nome: 'Aparelho', nomeBase: 'Aparelho', potenciaW: regras.livre.cargas.tugVA, tensaoV: 'bivolt', plugue: 10 };
}
/** O aparelho do catalogo como se compra nesta casa: na 220 V monofasica (sem fornecimento tambem) os de 127 V viram 220 V. Na 127 V monofasica os de 220 V continuam 220 V (nao ha onde ligar). */
export function aparelhoNaCasa(def, fornecimento) {
  if (!def) return null;
  const tensaoV = (def.tensaoV ?? 'bivolt') === 'bivolt' ? 'bivolt' : fornecimento === 'bi127' || fornecimento === 'mono127' ? Number(def.tensaoV) : 220;
  return { ...def, nomeBase: def.nome, nome: `${def.nome} ${rotuloTensao(tensaoV)}`, tensaoV };
}
/** Corrente nominal (A) = P / (V x fp). Bivolt: na tensao da tomada (ou 127 V). */
export function correnteNominal(ap, tensaoTomadaV = null) {
  const v = ap.tensaoV === 'bivolt' ? tensaoTomadaV || 127 : Number(ap.tensaoV);
  return (ap.potenciaW || 0) / (v * (Number(ap.fp) || 1));
}

/** Chaves ocupadas por aparelho de verdade no ponto: [{ chave, F, N }] (as do benjamim entram; o benjamim nao). */
export function aparelhosDoPonto(estado, pontoId, mod, regras) {
  const ligados = energiaDe(estado).aparelhos ?? {};
  const r = [];
  for (const t of tomadasDoModulo(pontoId, mod)) {
    const ad = adaptadorDe(regras, ligados[t.chave]);
    const chaves = ad ? Array.from({ length: ad.bocas }, (_, i) => `${t.chave}/${i + 1}`) : [t.chave];
    for (const chave of chaves) if (ligados[chave]) r.push({ chave, F: t.F, N: t.N });
  }
  return r;
}
/** Os que puxam corrente (nem desligados no botao, nem queimados): as cargas do ponto na rede. */
export const cargasDoPonto = (estado, pontoId, mod, regras) => aparelhosDoPonto(estado, pontoId, mod, regras)
  .filter(({ chave }) => !energiaDe(estado).desligados?.[chave] && !energiaDe(estado).queimados?.[chave]);

/**
 * Carga prevista (VA) de um ponto de tomada: a dos aparelhos que estao nele (P / fp, ligados no botao ou nao) e nunca menos
 * que o ponto de tomada da norma (minimoVA: 600 ou 100, normaComodos.minimoTomadasVA). tomadas: chaves deste circuito (sem
 * ela, todas).
 */
export function cargaPrevistaVA(estado, pontoId, mod, regras, tomadas = null, minimoVA = regras.livre.cargas.tugVA) {
  const soma = aparelhosDoPonto(estado, pontoId, mod, regras).filter((t) => !tomadas || tomadas.includes(tomadaDaChave(t.chave)))
    .reduce((s, t) => s + correnteNominal({ ...aparelhoDaTomada(estado, t.chave, regras), tensaoV: 1 }), 0);
  return Math.max(minimoVA, soma);
}

/** Tira de um mapa por chave a tomada e o que estava no benjamim dela. */
const semChave = (mapa, chave) => Object.fromEntries(Object.entries(mapa ?? {}).filter(([k]) => k !== chave && !k.startsWith(`${chave}/`)));
/** Tira tudo de um ponto (ponto removido). */
export const semPonto = (mapa, pontoId) => Object.fromEntries(Object.entries(mapa ?? {}).filter(([k]) => pontoDaChave(k) !== pontoId));

/** Tira o aparelho (ou o benjamim com tudo) da tomada. Vazia: o mesmo estado. */
export function tirarAparelho(estado, chave) {
  const en = energiaDe(estado);
  if (!en.aparelhos?.[chave]) return estado;
  return comEnergia(estado, (e) => ({ ...e, aparelhos: semChave(e.aparelhos, chave), desligados: semChave(e.desligados, chave), queimados: semChave(e.queimados, chave) }));
}

/**
 * Poe o aparelho (ou benjamim/extensao) na tomada, ja ligado; o que estava nela sai. Devolve { estado, erro }.
 * Plugue de 20 A nao entra em tomada de 10 A. Tensao errada entra (o erro faz parte do jogo).
 */
export function plugarAparelho(estado, chave, id, regras) {
  const pontoId = pontoDaChave(chave);
  const mod = moduloDoPonto(estado, pontoId);
  const parede = tomadaDaChave(chave);
  if (!tomadasDoModulo(pontoId, mod).some((t) => t.chave === parede)) return { estado, erro: 'Aqui não tem tomada.' };
  const adaptador = adaptadorDe(regras, id);
  const def = adaptador ?? (regras.livre.aparelhos?.lista ?? []).find((a) => a.id === id);
  if (!def) return { estado, erro: 'Aparelho desconhecido.' };
  let tomadaA = correnteDaTomada(mod, regras, parede);
  let onde = `tomada de ${tomadaA} A`;
  if (chave !== parede) {
    const base = adaptadorDe(regras, energiaDe(estado).aparelhos?.[parede]);
    const n = Number(chave.slice(parede.length + 1));
    if (!base || !(n >= 1 && n <= base.bocas)) return { estado, erro: 'Não tem benjamim nem extensão nesta tomada.' };
    if (adaptador) return { estado, erro: 'Um benjamim dentro do outro, não: ligue aparelhos nele.' };
    tomadaA = base.correnteMaxA;
    onde = `tomada de ${tomadaA} A ${base.id === 'extensao' ? 'da extensão' : 'do benjamim'}`;
  }
  if ((def.plugue ?? 10) > tomadaA) return { estado, erro: `${def.nome}: o plugue de ${def.plugue} A (pino grosso) não entra na ${onde}. Precisa de uma tomada de 20 A.` };
  const limpo = tirarAparelho(estado, chave);
  // Rodada 23: o seu aparelho que queimou (danos.js) continua queimado em qualquer tomada, ate trocar.
  const d = estado.livre?.danos?.[`ap:${id}`]?.dados;
  const queimado = d ? { [chave]: { tensaoV: d.tensaoV, nominalV: d.nominalV } } : {};
  return { estado: comEnergia(limpo, (e) => ({ ...e, aparelhos: { ...e.aparelhos, [chave]: id }, ...(d ? { queimados: { ...e.queimados, ...queimado } } : {}) })) };
}

/** Botao do aparelho: liga ou desliga sem tirar da tomada. */
export function ligarAparelho(estado, chave, ligado) {
  const en = energiaDe(estado);
  if (!en.aparelhos?.[chave] || !!en.desligados?.[chave] === !ligado) return estado;
  return comEnergia(estado, (e) => ({ ...e, desligados: ligado ? semChave(e.desligados, chave) : { ...e.desligados, [chave]: true } }));
}

/**
 * O que o menu, a cena e os avisos mostram de um ponto: uma entrada por tomada da parede.
 * [{ chave, nome, tomadaA, tensaoV, marcacaoV, correnteA (agora, soma), aparelho: null | {...}, bocas: null | [{ chave, nome, tomadaA, aparelho }] }]
 * aparelho: { id, nome, nomeBase, potenciaW, tensaoV, plugue, adaptador?, botao (ligado no botao), ligada, fraco, queimado, tensaoAgoraV, correnteA }
 * leitura: { cargas (da rede resolvida), dV(F, N), marcacao(F, N) } com os bornes do modulo.
 */
export function detalharTomadas(estado, pontoId, mod, regras, { cargas = {}, dV = () => 0, marcacao = () => null } = {}) {
  const en = energiaDe(estado);
  const um = (chave) => {
    const ap = aparelhoDaTomada(estado, chave, regras);
    if (!ap) return null;
    const c = cargas[`carga:${chave}`];
    const queimado = !!en.queimados?.[chave];
    return {
      ...ap, botao: !en.desligados?.[chave], ligada: !!c?.ligada, fraco: !!c?.fraca && c.tensaoV > 20, queimado,
      tensaoAgoraV: queimado ? en.queimados[chave].tensaoV : c?.tensaoV ?? 0, correnteA: Number(c?.correnteA) || 0,
    };
  };
  return tomadasDoModulo(pontoId, mod).map((t) => {
    const tomadaA = t.correnteA;
    const aparelho = um(t.chave);
    const bocas = aparelho?.adaptador
      ? Array.from({ length: aparelho.bocas }, (_, i) => ({ chave: `${t.chave}/${i + 1}`, nome: `Tomada ${i + 1}`, tomadaA: aparelho.correnteMaxA, aparelho: um(`${t.chave}/${i + 1}`) }))
      : null;
    const correnteA = (bocas ?? [{ aparelho }]).reduce((s, b) => s + (b.aparelho?.correnteA ?? 0), 0);
    return { chave: t.chave, nome: t.nome, tomadaA, tensaoV: dV(t.F, t.N), marcacaoV: marcacao(t.F, t.N), correnteA, aparelho, bocas };
  });
}

const semAcento = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/**
 * Itens do menu: aparelhos do catalogo (como na casa) filtrados por categoria e busca, os usados ha pouco primeiro.
 * adaptadores: true junta o benjamim e a extensao no fim (so na tomada da parede).
 */
export function itensDoMenu(regras, { fornecimento, categoria = null, busca = '', recentes = [], adaptadores = false } = {}) {
  const A = regras.livre.aparelhos ?? {};
  const alvo = semAcento(busca).trim();
  const lista = [
    ...(A.lista ?? []).map((a) => aparelhoNaCasa(a, fornecimento)),
    ...(adaptadores ? (A.adaptadores ?? []).map((a) => ({ ...a, adaptador: true, nomeBase: a.nome, categoria: 'adaptadores' })) : []),
  ].filter((a) => (!categoria || a.categoria === categoria) && (!alvo || semAcento(a.nomeBase).includes(alvo)));
  const ordem = (a) => (recentes.includes(a.id) ? recentes.indexOf(a.id) : recentes.length);
  return lista.map((a, i) => [a, i]).sort((x, y) => ordem(x[0]) - ordem(y[0]) || x[1] - y[1]).map(([a]) => ({ ...a, recente: recentes.includes(a.id) }));
}
