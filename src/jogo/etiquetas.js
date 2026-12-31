// Etiquetas em tudo (rodada 11, pedido do Kauan): texto curto livre ("FAS", "LUZ SALA") em qualquer item da obra:
// cada fio (as pontas sao o mesmo fio), caixa, modulo, disjuntor/componente, conduite e quadro. Puro (sem three.js,
// sem DOM). Vale no Livre e na Obra guiada; fica em estado.etiquetas ({ chave: texto }) e entra no save e no desfazer
// (e parte do estado). Disjuntores continuam em montagem.quadro.etiquetas (a plaquinha do quadro e a regra de
// acabamento leem de la): no Livre o texto e livre; na Obra guiada a etiqueta aponta um circuito (ou o geral).
//
// Alvo: { tipo: 'fio' | 'caixa' | 'modulo' | 'componente' | 'eletroduto' | 'quadro', id }.
//   fio: id da ponta ('F3@quadro', 'C1:fase:0@cx-tomada-1') ou do fio ('F3', 'C1:fase:0'): as pontas dividem a etiqueta.
//   caixa/modulo: id da caixa ('cx-...'). eletroduto: 'E2'. componente: id no trilho ('D1'). quadro: sem id.
import { montagemDe, etiquetar, GERAL_ETIQUETA, QUADRO, emendasDe, ehBloco } from './montagem.js';
import { textoEtiqueta, opcoesEtiqueta } from './montagemVista.js';
import { NOME_PONTO } from './obra.js';

export const ETIQUETA_MAX = 12;
export const TIPOS_ETIQUETA = Object.freeze(['fio', 'caixa', 'modulo', 'componente', 'eletroduto', 'quadro', 'emenda']);
const SIGLA_FUNCAO = { fase: 'F', neutro: 'N', terra: 'T', retorno: 'R' };

/** Maiusculas, sem simbolos estranhos, espacos simples, ate ETIQUETA_MAX caracteres. */
export function normalizarEtiqueta(texto) {
  return String(texto ?? '')
    .toUpperCase()
    .replace(/[^\p{L}\p{N} .\-/]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ETIQUETA_MAX)
    .trim();
}

/** Id do fio a partir da ponta: 'F3@quadro' -> 'F3'; 'C1:fase:0@cx-p' -> 'C1:fase:0'. */
export const fioDaPonta = (id) => String(id).split('@')[0];

/** Chave da etiqueta em estado.etiquetas (componente nao usa: fica em montagem.quadro.etiquetas). */
export function chaveEtiqueta(alvo) {
  if (!alvo || !TIPOS_ETIQUETA.includes(alvo.tipo)) return null;
  if (alvo.tipo === 'quadro') return 'quadro';
  if (alvo.id == null || alvo.id === '') return null;
  if (alvo.tipo === 'fio') return `fio:${fioDaPonta(alvo.id)}`;
  if (alvo.tipo === 'caixa') return `cx:${alvo.id}`;
  if (alvo.tipo === 'modulo') return `mod:${alvo.id}`;
  if (alvo.tipo === 'eletroduto') return `el:${alvo.id}`;
  if (alvo.tipo === 'emenda') return `em:${alvo.id}`; // id: '<caixa>/<emenda>' (rodada 12)
  return `comp:${alvo.id}`;
}

const livre = (estado) => estado?.modo === 'livre';

// O item existe no estado? (so os que guardam etiqueta em estado.etiquetas)
function existeChave(estado, chave) {
  const [tipo, ...resto] = chave.split(':');
  const id = resto.join(':');
  const inst = estado.instalacao ?? {};
  if (tipo === 'quadro') return livre(estado) ? !!estado.livre?.quadro : true;
  if (tipo === 'cx') return (inst.caixas || []).some((c) => c.id === id);
  if (tipo === 'mod') return !!estado.montagem?.caixas?.[id]?.modulo;
  if (tipo === 'el') return (inst.eletrodutos || []).some((e) => e.id === id);
  if (tipo === 'em') return !!emendaPorAlvo(estado, id);
  if (tipo === 'fio') {
    if (livre(estado)) return (estado.livre?.fios ?? []).some((f) => f.id === id);
    const [cid, funcao, i] = id.split(':');
    const c = (inst.circuitos || []).find((k) => k.id === cid);
    return !!c && (c.condutores || []).filter((k) => k.funcao === funcao).length > Number(i);
  }
  return false;
}

/** Tira as etiquetas de itens que sairam da obra (o id pode voltar num item novo). Mesmo estado se nada mudou. */
export function podarEtiquetas(estado) {
  const et = estado?.etiquetas;
  if (!et) return estado;
  let mudou = false;
  const novo = {};
  for (const [k, v] of Object.entries(et)) {
    if (existeChave(estado, k)) novo[k] = v;
    else mudou = true;
  }
  return mudou ? { ...estado, etiquetas: novo } : estado;
}

/** Texto da etiqueta do item ('' sem etiqueta). */
export function etiquetaDe(estado, alvo) {
  if (alvo?.tipo === 'componente') {
    const v = montagemDe(estado).quadro.etiquetas?.[alvo.id];
    return v ? textoEtiqueta(estado, v) : '';
  }
  const k = chaveEtiqueta(alvo);
  return (k && estado?.etiquetas?.[k]) || '';
}

/**
 * Etiqueta o item com `texto` (normalizado; vazio tira). Item inexistente: o mesmo estado.
 * Componente na Obra guiada: o texto tem de ser de um circuito (id 'C1', texto 'C1 LUZ') ou 'GERAL'.
 */
export function etiquetarItem(estado, alvo, texto) {
  const t = normalizarEtiqueta(texto);
  if (alvo?.tipo === 'componente') {
    if (!montagemDe(estado).quadro.trilho.some((k) => k.componente.id === alvo.id)) return estado;
    if (!t) return etiquetar(estado, alvo.id, null);
    if (livre(estado)) return etiquetar(estado, alvo.id, t === 'GERAL' ? GERAL_ETIQUETA : t);
    const op = opcoesEtiqueta(estado).find((o) => o.texto.toUpperCase() === t || String(o.id).toUpperCase() === t);
    return op ? etiquetar(estado, alvo.id, op.id) : estado;
  }
  const k = chaveEtiqueta(alvo);
  if (!k || !existeChave(estado, k)) return estado;
  const atual = estado.etiquetas?.[k] ?? '';
  if (atual === t) return estado;
  const etiquetas = { ...(estado.etiquetas ?? {}) };
  if (t) etiquetas[k] = t;
  else delete etiquetas[k];
  return { ...estado, etiquetas };
}

/** Etiquetas validas vindas do save (objeto de textos; o resto e descartado). */
export function etiquetasDoSave(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const r = {};
  for (const [k, t] of Object.entries(v)) {
    const n = typeof t === 'string' ? normalizarEtiqueta(t) : '';
    if (n && /^(quadro|(fio|cx|mod|el|em):.+)$/.test(k)) r[k] = n;
  }
  return r;
}

// ---------- nomes e sugestoes ----------
const COR = { preto: 'preto', vermelho: 'vermelho', 'azul-claro': 'azul-claro', 'verde-amarelo': 'verde-amarelo', branco: 'branco', verde: 'verde' };
const mm2 = (s) => `${String(s).replace('.', ',')} mm²`;

/** Sigla do comodo: 'area-servico' / 'Área de Serviço' -> 'AS'; 'sala' -> 'SALA'; 'banheiro' -> 'BANH'. */
export function siglaComodo(nome) {
  const limpo = String(nome ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const palavras = limpo.split(/[^A-Z0-9]+/).filter((p) => p && !['DE', 'DA', 'DO', 'DAS', 'DOS', 'E'].includes(p));
  if (!palavras.length) return '';
  if (palavras.length === 1) return palavras[0].slice(0, palavras[0].length <= 5 ? 5 : 4);
  return palavras.map((p) => p[0]).join('').slice(0, 4);
}

/** Nome curto do item para a dica da mira: 'Fio 2,5 mm² preto', 'Caixa 4x2', 'Eletroduto E2 (Ø 25 mm)'... */
export function nomeItem(estado, alvo, { fio = null } = {}) {
  if (!alvo) return '';
  if (alvo.tipo === 'fio') {
    const f = fio ?? (livre(estado) ? (estado.livre?.fios ?? []).find((k) => k.id === fioDaPonta(alvo.id)) : null);
    if (f?.rabicho) return `Rabicho ${mm2(f.secaoMm2)} ${COR[f.cor] ?? f.cor} · ${f.comprimentoCm} cm`;
    return f ? `Fio ${mm2(f.secaoMm2)} ${COR[f.cor] ?? f.cor}` : 'Fio';
  }
  if (alvo.tipo === 'caixa' || alvo.tipo === 'modulo') {
    const c = (estado.instalacao.caixas || []).find((k) => k.id === alvo.id);
    const p = c && estado.instalacao.pontos.find((k) => k.id === c.pontoId);
    const nome = p && p.tipo !== 'caixa' ? NOME_PONTO[p.tipo] : 'Caixa';
    return `${nome}${c ? ` · caixa ${c.tipo}` : ''}`;
  }
  if (alvo.tipo === 'eletroduto') {
    const e = (estado.instalacao.eletrodutos || []).find((k) => k.id === alvo.id);
    return `Eletroduto ${alvo.id}${e ? ` (Ø ${e.diametroMm} mm)` : ''}`;
  }
  if (alvo.tipo === 'componente') {
    const c = montagemDe(estado).quadro.trilho.find((k) => k.componente.id === alvo.id)?.componente;
    return `${ehBloco(c) ? (c.tipo === 'bornes' ? 'Bornes' : 'Repartidor') : 'Disjuntor'} ${alvo.id}`;
  }
  if (alvo.tipo === 'emenda') {
    const em = emendaPorAlvo(estado, alvo.id);
    return !em ? 'Emenda' : em.tipo === 'conector' ? `Conector ${em.vias} vias` : 'Emenda torcida';
  }
  return 'Quadro';
}

// ---------- emendas (rodada 12): alvo { tipo: 'emenda', id: '<caixa>/<emenda>' } ----------
const separarEmenda = (id) => {
  const [cx, em] = String(id ?? '').split('/');
  return { cx, em };
};
function emendaPorAlvo(estado, id) {
  const { cx, em } = separarEmenda(id);
  return emendasDe(estado, cx).find((e) => e.id === em) ?? null; // rodada 32: cx pode ser 'quadro'
}
/** Pontas de fio ligadas na emenda. */
export function fiosNaEmenda(estado, id) {
  const { cx, em } = separarEmenda(id);
  const m = montagemDe(estado);
  return ((cx === QUADRO ? m.quadro : m.caixas[cx])?.ligacoes ?? []).filter((l) => String(l.borne).startsWith(`em:${cx}:${em}:`)).map((l) => l.fio);
}
/**
 * Dica da emenda (mira e close): 'Conector 3 vias · FAS + 2 fios', 'Conector 2 vias · vazio', 'Emenda torcida · 3 fios ·
 * sem fita'. A etiqueta, se houver, vem depois do nome.
 */
export function dicaEmenda(estado, id, regras = null) {
  const em = emendaPorAlvo(estado, id);
  if (!em) return 'Emenda';
  const t = etiquetaDe(estado, { tipo: 'emenda', id });
  const n = fiosNaEmenda(estado, id).length;
  const fios = n ? `${n} fio${n > 1 ? 's' : ''}` : 'vazio';
  let r = `${nomeItem(estado, { tipo: 'emenda', id })}${t ? ` · ${t} + ${fios}` : ` · ${fios}`}`;
  if (em.tipo === 'conector' && n >= em.vias) r += ' (cheio)';
  if (em.tipo === 'torcida' && n) {
    const minFita = regras?.montagem?.emendas?.torcida?.fitaMinS ?? 1.2;
    r += !(em.torcaoS > 0) ? ' · falta torcer' : (em.fitaS || 0) >= minFita ? ' · com fita ✓' : (em.fitaS || 0) > 0 ? ' · pouca fita' : ' · sem fita';
  }
  return r;
}

/** 'Fio 2,5 mm² preto · FAS' (sem etiqueta: so o nome). */
export function dicaComEtiqueta(estado, alvo, opcoes) {
  const nome = nomeItem(estado, alvo, opcoes);
  const t = etiquetaDe(estado, alvo);
  return t ? `${nome} · ${t}` : nome;
}

/**
 * Sugestoes rapidas para o campo da etiqueta (ate 8, sem repetir): funcao + comodo ('F-AS', 'N-AS', 'R-SALA'),
 * os nomes dos circuitos e as ultimas usadas. `comodo`: nome ou id do comodo do item (quando se sabe).
 * `funcao`: do fio ('fase', 'neutro', 'terra', 'retorno'). `recentes`: as ultimas etiquetas (mais nova primeiro).
 */
export function sugestoesEtiqueta(estado, alvo, { comodo = null, funcao = null, recentes = [] } = {}) {
  const r = [];
  const add = (t) => {
    const n = normalizarEtiqueta(t);
    if (n && !r.includes(n)) r.push(n);
  };
  const sig = siglaComodo(comodo);
  if (alvo?.tipo === 'fio') {
    const s = SIGLA_FUNCAO[funcao];
    if (s && sig) add(`${s}-${sig}`);
    if (sig) for (const f of ['F', 'N', 'T', 'R']) if (f !== s) add(`${f}-${sig}`);
  } else if (sig) {
    add(alvo?.tipo === 'eletroduto' ? `EL ${sig}` : sig);
  }
  for (const t of recentes) add(t);
  if (livre(estado)) for (const t of ['LUZ', 'TUG', 'CHUV.', 'TUE']) add(sig ? `${t} ${sig}` : t);
  else for (const o of opcoesEtiqueta(estado)) add(o.texto);
  if (alvo?.tipo === 'componente') add('GERAL');
  return r.slice(0, 8);
}

/**
 * Contexto para as sugestoes: { comodo (nome do comodo do item: no fio e no conduite, o da ponta numa caixa),
 * funcao (do fio) }. Puro; `fase` da os nomes dos comodos.
 */
export function contextoEtiqueta(estado, fase, alvo) {
  const inst = estado.instalacao;
  const nomeComodo = (id) => (id ? (fase?.comodos ?? []).find((c) => c.id === id)?.nome ?? id : null);
  const comodoDaCaixa = (cx) => {
    const c = (inst.caixas || []).find((k) => k.id === cx);
    return c ? inst.pontos.find((p) => p.id === c.pontoId)?.comodo ?? null : null;
  };
  if (!alvo) return { comodo: null, funcao: null };
  if (alvo.tipo === 'fio') {
    const id = fioDaPonta(alvo.id);
    if (livre(estado)) {
      const f = (estado.livre?.fios ?? []).find((k) => k.id === id);
      if (!f) return { comodo: null, funcao: null };
      const cx = [f.ate, f.de].find((o) => String(o).startsWith('cx-'));
      const funcao = f.cor === 'azul-claro' ? 'neutro' : f.cor === 'verde-amarelo' || f.cor === 'verde' ? 'terra' : 'fase';
      return { comodo: nomeComodo(cx && comodoDaCaixa(cx)), funcao };
    }
    const [cid, funcao] = id.split(':');
    const onde = String(alvo.id).split('@')[1];
    const p = onde?.startsWith('cx-') ? comodoDaCaixa(onde) : inst.pontos.find((k) => k.circuitoId === cid)?.comodo;
    return { comodo: nomeComodo(p), funcao };
  }
  if (alvo.tipo === 'caixa' || alvo.tipo === 'modulo') return { comodo: nomeComodo(comodoDaCaixa(alvo.id)), funcao: null };
  if (alvo.tipo === 'emenda') return { comodo: nomeComodo(comodoDaCaixa(separarEmenda(alvo.id).cx)), funcao: null };
  if (alvo.tipo === 'eletroduto') {
    const e = (inst.eletrodutos || []).find((k) => k.id === alvo.id);
    const cx = e && [e.ate, e.de].find((o) => String(o).startsWith('cx-'));
    return { comodo: nomeComodo(cx && comodoDaCaixa(cx)), funcao: null };
  }
  return { comodo: null, funcao: null };
}

/** Etiquetas mostradas no 3D (anilha perto de cada ponta de fio): { [pontaId]: texto } para as pontas de `pontas`. */
export function etiquetasDasPontas(estado, pontas) {
  const r = {};
  for (const p of pontas) {
    const t = estado?.etiquetas?.[`fio:${fioDaPonta(p.id)}`];
    if (t) r[p.id] = t;
  }
  return r;
}

export { QUADRO };
