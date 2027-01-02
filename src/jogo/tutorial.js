// Tutorial "Primeira instalacao: banheiro" (rodada 22). Puro (sem DOM, sem three.js): roda em cima do modo Livre, no
// banheiro pronto, do zero, em 127/220 V bifasico. Cada passo termina quando o ESTADO do jogo mostra que foi feito
// (nunca por um botao "proximo"): pecas no trilho, fios passados, pontas descascadas, ligadas e apertadas, lampada
// acesa. O que e acao e nao estado (testador "correta", multimetro 127 V, abrir a Inspecao) entra como evento no
// progresso, que fica salvo junto da casa (salvarLivre, extra `tutorial`).
//
//   contextoTutorial(estado, fase, regras, progresso) -> ctx (calculos preguicosos: energia, inspecao)
//   avaliarPasso(ctx, i)  -> [{ id, texto, feito, dica, alvo }]   (os itens do passo i)
//   avancar(progresso, ctx) -> progresso (pula os passos ja feitos; nunca volta)
//   estadoDoTutorial(ctx, progresso) -> o que a UI mostra (cartao, dica, alvo, erros, material do passo)
//   errosDoTutorial(ctx) -> [{ id, texto }] (erro comum explicado pela Inspecao e pelo motivo do desarme, sem travar)
//   pularPasso, registrarEvento, normalizarProgresso, resumoConclusao
// Pecas, cores e bitolas do roteiro: regras.livre.tutorial. Textos: textosTutorial (src/jogo/guia.js).
import { geralDoQuadro, energiaLivre, estadoComponente, posicaoInterruptor, orcamentoLivre, PADRAO_LIVRE } from './livre.js';
import { montagemDe, bornesSobPente, bornesDoBarramento, funcaoDaCor, QUADRO, PADRAO_LUGAR, ondeDoFio } from './montagem.js';
import { inspecionarLivre } from './inspecaoLivre.js';
import { etiquetaDe } from './etiquetas.js';
import { idCaixa } from './obra.js';
import { textosTutorial } from './guia.js';
import { danosDe, fraseDano, textoDano, lugaresDoAlvo } from './danos.js';

/** A casa do tutorial: o banheiro pronto com id proprio (save separado do Livre no banheiro). */
export const FASE_TUTORIAL = Object.freeze({ id: 'banheiro-tutorial', nome: 'Banheiro (tutorial)' });
export const VERSAO_TUTORIAL = 1;
export const EVENTOS = Object.freeze({ testador: 'testador:correta', multimetro: 'multimetro:127', inspecao: 'inspecao' });
const GRAVES = new Set(['choque', 'desarme', 'queima', 'luz', 'aquecimento', 'fora_da_norma']);

const cacheTextos = new WeakMap();
export function textos(regras) {
  if (!cacheTextos.has(regras)) cacheTextos.set(regras, textosTutorial(regras));
  return cacheTextos.get(regras);
}
export const totalPassos = (regras) => textos(regras).passos.length;
/** Indice do passo final (a conclusao). */
export const passoFinal = (regras) => totalPassos(regras) - 1;

// ---------- progresso ----------
export function criarProgresso() {
  return { versao: VERSAO_TUTORIAL, ativo: true, passo: 0, pulados: [], eventos: [], tempoS: 0, concluido: false };
}
/** Progresso valido vindo do save (ou um novo). */
export function normalizarProgresso(v, regras) {
  const p = criarProgresso();
  if (!v || typeof v !== 'object' || v.versao !== VERSAO_TUTORIAL) return p;
  const fim = passoFinal(regras);
  const passo = Number.isInteger(v.passo) ? Math.max(0, Math.min(fim, v.passo)) : 0;
  return {
    ...p,
    ativo: v.ativo !== false,
    passo,
    pulados: Array.isArray(v.pulados) ? [...new Set(v.pulados.filter((k) => Number.isInteger(k) && k >= 0 && k < fim))] : [],
    eventos: Array.isArray(v.eventos) ? [...new Set(v.eventos.filter((k) => typeof k === 'string'))] : [],
    tempoS: Number.isFinite(v.tempoS) && v.tempoS >= 0 ? v.tempoS : 0,
    concluido: passo >= fim,
  };
}
export function registrarEvento(prog, ev) {
  return prog.eventos.includes(ev) ? prog : { ...prog, eventos: [...prog.eventos, ev] };
}
/** Pula o passo atual (com aviso na UI): fica marcado como pulado e nao volta a ser cobrado. */
export function pularPasso(prog, regras) {
  const fim = passoFinal(regras);
  if (prog.passo >= fim) return prog;
  const passo = prog.passo + 1;
  return { ...prog, pulados: [...new Set([...prog.pulados, prog.passo])], passo, concluido: passo >= fim };
}

// ---------- contexto (o que o estado mostra) ----------
const ehFase = (f) => funcaoDaCor(f.cor) === 'fase';
const azul = (f) => funcaoDaCor(f.cor) === 'neutro';
const terra = (f) => funcaoDaCor(f.cor) === 'terra';
const mm = (s) => `${String(s).replace('.', ',')} mm²`;

export function contextoTutorial(estado, fase, regras, prog = null) {
  const T = regras.livre.tutorial;
  const m = montagemDe(estado);
  const fios = estado.livre?.fios ?? [];
  const ctx = { estado, fase, regras, T, m, fios, eventos: new Set(prog?.eventos ?? []), tx: textos(regras) };
  let en = null, insp = null;
  ctx.energia = () => (en ??= energiaLivre(estado, fase, regras));
  ctx.inspecao = () => (insp ??= inspecionarLivre(estado, fase, regras));
  ctx.p = pecas(ctx);
  return ctx;
}

function perto(fase, p, pedidoId) {
  const k = (fase.pedido ?? []).find((x) => x.id === pedidoId)?.perto;
  return !k || Math.hypot(p.posicao.x - k.x, p.posicao.z - k.z) <= k.raioCm;
}

/** Pecas do roteiro que o jogador ja pos (ou null): componentes, barras, pontos, caixas e os fios de cada funcao. */
function pecas(ctx) {
  const { estado, fase, T, m, fios } = ctx;
  const trilho = [...m.quadro.trilho].sort((a, b) => a.posicao - b.posicao);
  const geralId = geralDoQuadro(estado);
  const geral = trilho.find((t) => t.componente.id === geralId) ?? null;
  const dr = trilho.find((t) => t.componente.tipo === 'dr') ?? null;
  const umP = (a, exceto) => trilho.find((t) => t.componente.tipo === 'disjuntor' && t.componente.polos === 1 && t.componente.correnteA === a && t.componente.id !== exceto) ?? null;
  const luz = umP(T.luz.correnteA);
  const tug = umP(T.tug.correnteA, luz?.componente.id);
  const barras = m.quadro.barramentos ?? [];
  const barraN = barras.find((b) => b.tipo === 'neutro') ?? null;
  const barraT = barras.find((b) => b.tipo === 'terra') ?? null;
  const mod = (p) => m.caixas[idCaixa(p.id)]?.modulo ?? null;
  const pontos = estado.instalacao.pontos;
  const naLaje = (p) => p.normal?.y === -1 || p.posicao.y >= fase.peDireitoCm - 1;
  const pLuz = pontos.find((p) => p.tipo === 'luz' && p.comodo === 'banheiro' && naLaje(p)) ?? null;
  const ints = pontos.filter((p) => mod(p)?.tipo === 'interruptor-simples');
  const toms = pontos.filter((p) => mod(p)?.tipo === 'tomada' && mod(p).correnteA === T.tug.correnteA);
  const pInt = ints.find((p) => perto(fase, p, T.pedidoInterruptor)) ?? null;
  const pTom = toms.find((p) => perto(fase, p, T.pedidoTomada)) ?? null;
  const cxL = pLuz && idCaixa(pLuz.id), cxI = pInt && idCaixa(pInt.id), cxT = pTom && idCaixa(pTom.id);
  const entre = (a, b) => (a && b ? fios.filter((f) => !f.rabicho && ((f.de === a && f.ate === b) || (f.de === b && f.ate === a))) : []);
  // Iluminacao: fase do quadro a octogonal (ou direto ao interruptor), neutro, fase e retorno ate o interruptor.
  const luzFase = entre(QUADRO, cxL).find(ehFase) ?? null;
  const faseDireta = luzFase ? null : entre(QUADRO, cxI).find(ehFase) ?? null;
  const luzNeutro = entre(QUADRO, cxL).find(azul) ?? null;
  const cands = entre(cxL, cxI).filter(ehFase);
  let intFase = null, retorno = null;
  if (faseDireta) [intFase, retorno] = [faseDireta, cands[0] ?? null];
  else {
    const emDe = (f) => {
      const l = (m.caixas[cxL]?.ligacoes ?? []).find((k) => k.fio === `${f.id}@${cxL}`);
      return l && String(l.borne).startsWith('em:') ? String(l.borne).split(':').slice(0, 3).join(':') : null;
    };
    const emFase = luzFase && emDe(luzFase);
    intFase = (emFase && cands.find((c) => emDe(c) === emFase)) || cands.find((c) => c.cor === (luzFase?.cor ?? T.cores.fase)) || cands[0] || null;
    retorno = cands.find((c) => c !== intFase) ?? null;
  }
  const tugF = entre(QUADRO, cxT).filter(ehFase), tugN = entre(QUADRO, cxT).filter(azul), tugT = entre(QUADRO, cxT).filter(terra);
  // Cabo de entrada.
  const entrada = entre(PADRAO_LUGAR, QUADRO);
  const entF = entrada.filter(ehFase), entN = entrada.find(azul) ?? null, entT = entrada.find(terra) ?? null;
  // F1 = a fase que esta (ou vai) no borne F do padrao.
  const noPadrao = (f) => (m.caixas[PADRAO_LUGAR]?.ligacoes ?? []).find((l) => l.fio === `${f.id}@${PADRAO_LUGAR}`)?.borne ?? null;
  const ordemF = [...entF].sort((a, b) => (noPadrao(a) === `mod:${PADRAO_LUGAR}:F2` ? 1 : 0) - (noPadrao(b) === `mod:${PADRAO_LUGAR}:F2` ? 1 : 0));
  const id = (t) => t?.componente.id ?? null;
  return {
    geral, dr, luz, tug, geralId: id(geral), drId: id(dr), luzId: id(luz), tugId: id(tug), barraN, barraT,
    pLuz, pInt, pTom, cxL, cxI, cxT, intsLonge: ints.length && !pInt, tomsLonge: toms.length && !pTom,
    luzFase, faseDireta, luzNeutro, intFase, retorno, cands,
    tugFase: tugF.find((f) => f.secaoMm2 >= T.bitolas.tomada) ?? null, tugNeutro: tugN.find((f) => f.secaoMm2 >= T.bitolas.tomada) ?? null, tugTerra: tugT.find((f) => f.secaoMm2 >= T.bitolas.tomada) ?? null,
    tugFino: [...tugF, ...tugN, ...tugT].some((f) => f.secaoMm2 < T.bitolas.tomada),
    entF1: ordemF[0] ?? null, entF2: ordemF[1] ?? null, entN, entT,
  };
}

// ---------- pontas e ligacoes ----------
/** Estado de uma ponta: { decapada, borne, apertada }. */
function statusPonta(ctx, pontaId) {
  const onde = ondeDoFio(pontaId);
  const local = onde === QUADRO ? ctx.m.quadro : ctx.m.caixas[onde];
  const dec = Number(local?.decapados?.[pontaId]) || 0;
  const l = (local?.ligacoes ?? []).find((k) => k.fio === pontaId);
  return { decapada: dec > 0, borne: l?.borne ?? null, apertada: !!l?.apertado && dec > 0 };
}
const NOME_BORNE = (b) => {
  const s = String(b);
  if (s.startsWith('barra-neutro')) return 'um furo da barra azul';
  if (s.startsWith('barra-terra')) return 'um furo da barra verde';
  if (s.startsWith('em:')) return 'uma via do conector';
  const dj = s.match(/^dj:([^:]+):(in|out)(?::(\d))?$/);
  if (dj) return `a ${dj[2] === 'in' ? 'entrada' : 'saída'}${dj[3] ? ` ${dj[3]}` : ''} do ${dj[1]}`;
  const md = s.match(/^mod:([^:]+):(.+)$/);
  if (md) return `o borne ${{ F: md[1] === PADRAO_LUGAR ? 'F1' : 'F', R: '↑', PE: '⏚' }[md[2]] ?? md[2]}`;
  return s;
};
/**
 * Item "ponta no borne": feito com a ponta descascada, no borne (um dos `bornes`) e apertada. Senao a dica e o proximo
 * detalhe (descascar, levar ao borne, apertar) e o alvo no close (a ponta ou o borne).
 */
function itemLigacao(ctx, id, texto, fio, onde, bornes, nome) {
  const tx = ctx.tx.ponta;
  if (!fio) return { id, texto, feito: false, dica: tx.falta(nome), alvo: null };
  const pontaId = `${fio.id}@${onde}`;
  const st = statusPonta(ctx, pontaId);
  const ok = st.borne && bornes.includes(st.borne);
  const alvo = (ids) => ({ onde, ids });
  if (ok && st.apertada) return { id, texto, feito: true, dica: '', alvo: null };
  if (!st.decapada) return { id, texto, feito: false, dica: tx.descascar(nome), alvo: alvo([{ tipo: 'ponta', id: pontaId }]) };
  if (!ok) return { id, texto, feito: false, dica: st.borne ? tx.trocar(nome, NOME_BORNE(bornes[0])) : tx.ligar(nome, NOME_BORNE(bornes[0])), alvo: alvo([{ tipo: 'ponta', id: pontaId }, ...bornes.slice(0, 3).map((b) => ({ tipo: 'borne', id: b }))]) };
  return { id, texto, feito: false, dica: tx.apertar(NOME_BORNE(st.borne)), alvo: alvo([{ tipo: 'parafuso', id: st.borne }, { tipo: 'borne', id: st.borne }]) };
}
/** Rabicho no quadro com uma ponta (ligada e apertada) em A e a outra em B. */
function rabichoEntre(ctx, A, B) {
  const ok = (p, set) => {
    const st = statusPonta(ctx, p);
    return st.apertada && set.includes(st.borne);
  };
  return ctx.fios.some((f) => {
    if (!f.rabicho || f.de !== QUADRO) return false;
    const [p1, p2] = [`${f.id}@${QUADRO}#1`, `${f.id}@${QUADRO}#2`];
    return (ok(p1, A) && ok(p2, B)) || (ok(p2, A) && ok(p1, B));
  });
}
const furos = (b) => (b ? bornesDoBarramento(b).map((k) => k.id) : []);

// ---------- alvos no mundo ----------
function alvoMundo(ctx, chave) {
  const { T, estado, fase, p } = ctx;
  if (chave === 'quadro') {
    const q = estado.livre?.quadro;
    return q ? { pos: { ...q.posicao }, normal: { ...q.normal }, rotulo: 'Quadro' } : { ...T.alvos.quadro, rotulo: 'Quadro' };
  }
  if (chave === 'padrao') {
    const pd = fase.geometria.padrao;
    return pd ? { pos: { x: pd.x, y: pd.y, z: pd.z }, normal: { ...pd.normal }, rotulo: 'Entrada do padrão' } : null;
  }
  const ponto = { luz: p.pLuz, interruptor: p.pInt, tomada: p.pTom }[chave];
  if (ponto) return { pos: { ...ponto.posicao }, normal: { ...ponto.normal }, rotulo: chave };
  return T.alvos[chave] ? { ...T.alvos[chave], rotulo: chave } : null;
}

// ---------- passos ----------
/** Itens do passo i: [{ id, texto, feito, dica, alvo: { onde, ids } (close) | null, mundo: alvo no mundo }]. */
export function avaliarPasso(ctx, i) {
  const { T, m, p, estado, tx } = ctx;
  const P = tx.passos[i];
  if (!P || P.id === 'fim') return [];
  const it = (id, feito, extra = {}) => ({ id, texto: P.subs[id] ?? id, feito: !!feito, dica: feito ? '' : extra.dica ?? P.dicas[id] ?? '', alvo: extra.alvo ?? null, mundo: extra.mundo ?? null });
  const naCaixa = (itens, chave) => itens.map((x) => ({ ...x, mundo: x.mundo ?? alvoMundo(ctx, chave) }));
  const q = alvoMundo(ctx, 'quadro');
  switch (P.id) {
    case 'quadro':
      return [it('quadro', !!estado.livre?.quadro, { mundo: q })];
    case 'barras':
      return [it('neutro', !!p.barraN, { mundo: q }), it('terra', !!p.barraT, { mundo: q })];
    case 'trilho': {
      const lado = p.luz && p.tug && Math.abs(p.luz.posicao - p.tug.posicao) === 1;
      return [it('geral', p.geral?.componente.correnteA >= T.geral.correnteA && p.geral?.componente.polos === 2, { mundo: q }), it('dr', !!p.dr, { mundo: q }), it('luz', !!p.luz, { mundo: q }), it('tug', !!p.tug, { mundo: q }),
        it('lado', lado, { mundo: q, alvo: p.tug ? { onde: QUADRO, ids: [{ tipo: 'componente', id: p.tugId }] } : null })];
    }
    case 'pente': {
      const sob = bornesSobPente(estado);
      const eL = p.luzId && `dj:${p.luzId}:in`, eT = p.tugId && `dj:${p.tugId}:in`;
      const pente = !!(eL && eT && sob.has(eL) && sob.has(eT) && sob.get(eL).penteId === sob.get(eT).penteId);
      const G = p.geralId, D = p.drId;
      const geralDr = !!(G && D && rabichoEntre(ctx, [`dj:${G}:out:1`], [`dj:${D}:in:1`]));
      const drPente = !!(D && eL && eT && rabichoEntre(ctx, [`dj:${D}:out:1`], [eL, eT]));
      const drBarra = !!(D && p.barraN && rabichoEntre(ctx, [`dj:${D}:out:2`], furos(p.barraN)));
      const r = (de, ate, cor) => tx.ponta.rabicho(cor, NOME_BORNE(de), NOME_BORNE(ate));
      const alvo = (ids) => ({ onde: QUADRO, ids: ids.filter(Boolean).map((id) => ({ tipo: 'borne', id })) });
      return [it('pente', pente, { mundo: q, alvo: alvo([eL, eT]) }),
        it('geralDr', geralDr, { mundo: q, dica: G && D ? r(`dj:${G}:out:1`, `dj:${D}:in:1`, 'preto') : undefined, alvo: alvo([G && `dj:${G}:out:1`, D && `dj:${D}:in:1`]) }),
        it('drPente', drPente, { mundo: q, dica: D && eL ? r(`dj:${D}:out:1`, eL, 'preto') : undefined, alvo: alvo([D && `dj:${D}:out:1`, eL]) }),
        it('drBarra', drBarra, { mundo: q, dica: D && p.barraN ? r(`dj:${D}:out:2`, furos(p.barraN).at(-1), 'azul-claro') : undefined, alvo: alvo([D && `dj:${D}:out:2`]) })];
    }
    case 'pontos':
      return [it('luz', !!p.pLuz, { mundo: alvoMundo(ctx, 'luz') }), it('interruptor', !!p.pInt, { mundo: alvoMundo(ctx, 'interruptor'), dica: p.intsLonge ? P.dicas.longe : undefined }),
        it('tomada', !!p.pTom, { mundo: alvoMundo(ctx, 'tomada'), dica: p.tomsLonge ? P.dicas.longe : undefined })];
    case 'conduites': {
      const tem = (a, b) => !!(a && b) && estado.instalacao.eletrodutos.some((e) => (e.de === a && e.ate === b) || (e.de === b && e.ate === a));
      return [it('qdLuz', tem('QD', p.cxL), { mundo: alvoMundo(ctx, 'luz') }), it('luzInt', tem(p.cxL, p.cxI), { mundo: alvoMundo(ctx, 'interruptor') }),
        it('qdTomada', tem('QD', p.cxT), { mundo: alvoMundo(ctx, 'tomada') })];
    }
    case 'fios': {
      const bl = T.bitolas.luz;
      const grosso = (f, s) => !!f && f.secaoMm2 >= s;
      const fino = (f) => f && f.secaoMm2 < bl;
      const luzFase = p.luzFase ?? p.faseDireta;
      const mesmaCor = p.retorno && p.intFase && p.retorno.cor === p.intFase.cor;
      return [
        it('luzFase', grosso(luzFase, bl), { mundo: q, dica: fino(luzFase) ? P.dicas.fino : undefined }),
        it('luzNeutro', grosso(p.luzNeutro, bl), { mundo: q, dica: fino(p.luzNeutro) ? P.dicas.fino : undefined }),
        it('intFase', !!p.intFase, { mundo: alvoMundo(ctx, 'interruptor') }),
        it('intRetorno', !!p.retorno && !mesmaCor, { mundo: alvoMundo(ctx, 'interruptor'), dica: mesmaCor ? P.dicas.mesmaCor : undefined }),
        it('tugFase', !!p.tugFase, { mundo: alvoMundo(ctx, 'tomada'), dica: p.tugFino ? P.dicas.fino : undefined }),
        it('tugNeutro', !!p.tugNeutro, { mundo: alvoMundo(ctx, 'tomada'), dica: p.tugFino ? P.dicas.fino : undefined }),
        it('tugTerra', !!p.tugTerra, { mundo: alvoMundo(ctx, 'tomada'), dica: p.tugFino ? P.dicas.fino : undefined }),
      ];
    }
    case 'caixas': {
      const { cxL, cxI, cxT } = p;
      const nome = { fase: 'fase do quadro', faseI: 'fase do interruptor', neutro: 'neutro azul', retorno: 'retorno' };
      const lig = (id, fio, cx, bornes, n) => ({ ...itemLigacao(ctx, id, P.subs[id], fio, cx, bornes, n) });
      const r = [];
      if (!p.faseDireta) {
        const conectores = (m.caixas[cxL]?.emendas ?? []).filter((e) => e.tipo === 'conector');
        const vias = conectores.flatMap((e) => Array.from({ length: e.vias }, (_, k) => `em:${cxL}:${e.id}:${k + 1}`));
        if (!conectores.length) r.push({ ...it('emenda', false, { dica: P.dicas.conector }), mundo: alvoMundo(ctx, 'luz') });
        else {
          const a = lig('emenda', p.luzFase, cxL, vias, nome.fase), b = lig('emenda', p.intFase, cxL, vias, nome.faseI);
          const emDe = (f) => f && String(statusPonta(ctx, `${f.id}@${cxL}`).borne ?? '').split(':').slice(0, 3).join(':');
          const mesma = a.feito && b.feito && emDe(p.luzFase) === emDe(p.intFase);
          r.push(a.feito ? (b.feito ? { ...a, feito: mesma, dica: mesma ? '' : tx.ponta.trocar(nome.faseI, 'o mesmo conector da fase do quadro') } : b) : a);
        }
      }
      r.push(lig('bocalN', p.luzNeutro, cxL, [`mod:${cxL}:N`], nome.neutro), lig('bocalF', p.retorno, cxL, [`mod:${cxL}:F`], nome.retorno));
      const LR = [`mod:${cxI}:L`, `mod:${cxI}:R`];
      const iL = lig('intL', p.intFase, cxI, LR, nome.faseI); // L ou ↑ (o interruptor simples e simetrico); a dica pede o L
      const usado = p.intFase && statusPonta(ctx, `${p.intFase.id}@${cxI}`).borne;
      const iR = lig('intR', p.retorno, cxI, LR.filter((k) => k !== usado).reverse(), nome.retorno);
      r.push(iL, iR);
      r.push(lig('tomF', p.tugFase, cxT, [`mod:${cxT}:F`], 'fase da tomada'), lig('tomN', p.tugNeutro, cxT, [`mod:${cxT}:N`], 'neutro da tomada'), lig('tomPE', p.tugTerra, cxT, [`mod:${cxT}:PE`], 'terra da tomada'));
      const chave = (x) => (x.id.startsWith('tom') ? 'tomada' : x.id.startsWith('int') ? 'interruptor' : 'luz');
      return r.map((x) => ({ ...x, mundo: alvoMundo(ctx, chave(x)), abrir: x.feito ? null : P.dicas.abrir }));
    }
    case 'quadroCircuitos': {
      const fN = furos(p.barraN), fT = furos(p.barraT);
      const luzFase = p.luzFase ?? p.faseDireta;
      const L = (id, fio, bornes, n) => itemLigacao(ctx, id, P.subs[id], fio, QUADRO, bornes, n);
      return naCaixa([L('luzDj', luzFase, p.luzId ? [`dj:${p.luzId}:out`] : [], 'fase da luz'), L('luzN', p.luzNeutro, fN, 'neutro da luz'),
        L('tugDj', p.tugFase, p.tugId ? [`dj:${p.tugId}:out`] : [], 'fase da tomada'), L('tugN', p.tugNeutro, fN, 'neutro da tomada'), L('tugPE', p.tugTerra, fT, 'terra da tomada')], 'quadro').map((x) => ({ ...x, abrir: x.feito ? null : P.dicas.abrir }));
    }
    case 'entrada': {
      const tem = estado.instalacao.eletrodutos.some((e) => (e.de === 'PD' && e.ate === 'QD') || (e.de === 'QD' && e.ate === 'PD'));
      const fios = !!(p.entF1 && p.entF2 && p.entN && p.entT);
      const PD = (n) => `mod:${PADRAO_LUGAR}:${n}`;
      const pd = [itemLigacao(ctx, 'padrao', P.subs.padrao, p.entF1, PADRAO_LUGAR, [PD('F')], 'F1'), itemLigacao(ctx, 'padrao', P.subs.padrao, p.entF2, PADRAO_LUGAR, [PD('F2')], 'F2'),
        itemLigacao(ctx, 'padrao', P.subs.padrao, p.entN, PADRAO_LUGAR, [PD('N')], 'neutro'), itemLigacao(ctx, 'padrao', P.subs.padrao, p.entT, PADRAO_LUGAR, [PD('PE')], 'terra')];
      const G = p.geralId;
      const g12 = G ? [`dj:${G}:in:1`, `dj:${G}:in:2`] : [];
      const u1 = p.entF1 && statusPonta(ctx, `${p.entF1.id}@${QUADRO}`).borne;
      const qd = [itemLigacao(ctx, 'quadro', P.subs.quadro, p.entF1, QUADRO, g12, 'F1'), itemLigacao(ctx, 'quadro', P.subs.quadro, p.entF2, QUADRO, g12.filter((b) => b !== u1).reverse(), 'F2'),
        itemLigacao(ctx, 'quadro', P.subs.quadro, p.entN, QUADRO, p.drId ? [`dj:${p.drId}:in:2`] : [], 'neutro'), itemLigacao(ctx, 'quadro', P.subs.quadro, p.entT, QUADRO, furos(p.barraT), 'terra')];
      const junta = (lista, id, mundo, abrir) => {
        const falta = lista.find((x) => !x.feito);
        return falta ? { ...falta, id, texto: P.subs[id], mundo, abrir } : { id, texto: P.subs[id], feito: true, dica: '', alvo: null, mundo };
      };
      return [it('conduite', tem, { mundo: alvoMundo(ctx, 'padrao') }), it('fios', fios, { mundo: alvoMundo(ctx, 'padrao') }),
        junta(pd, 'padrao', alvoMundo(ctx, 'padrao'), P.dicas.abrirPadrao), junta(qd, 'quadro', q, P.dicas.abrir)];
    }
    case 'energizar': {
      const ligado = (id) => !!id && estadoComponente(estado, id) === 'ligado';
      const en = ctx.energia();
      return [it('padrao', estadoComponente(estado, PADRAO_LIVRE) === 'ligado', { mundo: alvoMundo(ctx, 'padrao') }),
        ...[['geral', p.geralId], ['dr', p.drId], ['luz', p.luzId], ['tug', p.tugId]].map(([k, id]) => it(k, ligado(id), { mundo: q, dica: P.dicas.mao, alvo: id ? { onde: QUADRO, ids: [{ tipo: 'componente', id }] } : null })),
        it('interruptor', !!p.pInt && posicaoInterruptor(estado, p.pInt.id) === true, { mundo: alvoMundo(ctx, 'interruptor') }),
        it('acesa', !!p.pLuz && en.luzes.includes(p.pLuz.id), { mundo: alvoMundo(ctx, 'luz'), dica: P.dicas.apagada })];
    }
    case 'testar':
      return [it('testador', ctx.eventos.has(EVENTOS.testador), { mundo: alvoMundo(ctx, 'tomada') }), it('multimetro', ctx.eventos.has(EVENTOS.multimetro), { mundo: alvoMundo(ctx, 'tomada') })];
    case 'inspecao': {
      const et = (id) => (id ? etiquetaDe(estado, { tipo: 'componente', id }) : '');
      const graves = gravesDe(ctx);
      return [it('etiquetaLuz', et(p.luzId) === T.luz.etiqueta, { mundo: q, dica: P.dicas.etiqueta }), it('etiquetaTug', et(p.tugId) === T.tug.etiqueta, { mundo: q, dica: P.dicas.etiqueta }),
        it('inspecao', ctx.eventos.has(EVENTOS.inspecao) && !graves.length, { mundo: q, dica: graves.length ? graves[0].texto : P.dicas.inspecao })];
    }
    default:
      return [];
  }
}
const gravesDe = (ctx) => ctx.inspecao().filter((i) => GRAVES.has(i.tipo));
export const passoFeito = (ctx, i) => {
  const itens = avaliarPasso(ctx, i);
  return itens.length > 0 && itens.every((x) => x.feito);
};

/** Leva o progresso adiante pelos passos ja feitos (ou pulados). Nunca volta. */
export function avancar(prog, ctx) {
  const fim = passoFinal(ctx.regras);
  let i = prog.passo;
  while (i < fim && (prog.pulados.includes(i) || passoFeito(ctx, i))) i++;
  return i === prog.passo ? prog : { ...prog, passo: i, concluido: i >= fim };
}

// ---------- erros comuns (explicados, sem travar) ----------
/**
 * [{ id, texto }]: o motivo do desarme (DR por fuga com o neutro por fora, curto do neutro no interruptor...) e, do
 * passo "Ligar e acender" em diante, o mais grave da Inspecao. Vazio = nada errado agora.
 */
export function errosDoTutorial(ctx, passo = 0) {
  const { estado, m, p, tx } = ctx;
  const E = tx.erros;
  const r = [];
  const add = (id, texto) => !r.some((x) => x.id === id) && r.push({ id, texto });
  // Rodada 23: queimou algo: o cartao diz o que foi, por que e como trocar (as duas primeiras pecas).
  const danos = Object.keys(danosDe(estado));
  for (const alvo of danos.slice(0, 2)) add(`dano:${alvo}`, fraseDano(estado, alvo, ctx.regras, { conserto: true }));
  // Neutro do cabo de entrada fora do DR (na barra) e neutro no interruptor.
  const entN = p.entN && statusPonta(ctx, `${p.entN.id}@${QUADRO}`).borne;
  const drNeutroFora = !!(p.drId && entN && String(entN).startsWith('barra-neutro'));
  const neutroInt = p.cxI && (m.caixas[p.cxI]?.ligacoes ?? []).some((l) => ctx.fios.find((f) => `${f.id}@${p.cxI}` === l.fio && azul(f)));
  const en = estado.livre?.energia ?? {};
  for (const [id, s] of Object.entries(en.componentes ?? {})) {
    if (s !== 'desarmado') continue;
    const mot = en.motivos?.[id]?.motivo;
    if (en.motivos?.[id]?.pessoa) add(`desarme:${id}`, E.desarmado(id)); // rodada 35: foi choque, nao erro de ligacao
    else if (mot === 'fuga') add('fuga', `${E.fuga} ${drNeutroFora ? E.drNeutroFora : E.neutroForaDr}`);
    else if (mot === 'curto') add('curto', neutroInt ? E.neutroInterruptor : E.curto);
    else if (mot === 'sobrecarga') add('sobrecarga', E.sobrecarga);
    else add(`desarme:${id}`, E.desarmado(id));
  }
  if (en.ultimo?.motivo === 'queima' && en.queimados?.[en.ultimo.pontoId]) add('queima', E.queima);
  if (neutroInt) add('neutroInterruptor', E.neutroInterruptor);
  if (drNeutroFora) add('drNeutroFora', E.drNeutroFora);
  const iEnergizar = tx.passos.findIndex((k) => k.id === 'energizar');
  if (passo >= iEnergizar) {
    const g = !danos.length && ctx.inspecao().find((i) => i.tipo !== 'fora_da_norma' && GRAVES.has(i.tipo));
    if (g) add('inspecao', `Inspeção: ${g.texto}`);
  }
  return r;
}

// ---------- o que a UI mostra ----------
/** Itens do Material para o passo (destaque, nao bloqueio). */
export function materialDoPasso(regras, i) {
  const T = regras.livre.tutorial;
  const dj = (c) => (c.tipo === 'dr' ? `dr:${c.correnteA}` : `dj:${c.polos}:${c.curva}:${c.correnteA}`);
  const fio = (s, cor) => `fio:${s}:${cor}`;
  const b = T.bitolas, c = T.cores;
  const id = textos(regras).passos[i]?.id;
  return {
    quadro: [`quadro:${T.quadroModulos}`], barras: ['barramento:neutro:8', 'barramento:terra:8'], trilho: [dj(T.geral), dj(T.dr), dj(T.luz), dj(T.tug)], pente: ['pente:1'],
    pontos: ['ponto:luz-teto', 'ponto:interruptor-simples', 'ponto:tomada-20'], conduites: [`eletroduto:${T.eletrodutos.circuitos}`],
    fios: [fio(b.luz, c.fase), fio(b.luz, c.neutro), fio(b.luz, c.retorno), fio(b.tomada, c.fase), fio(b.tomada, c.neutro), fio(b.tomada, c.terra)],
    caixas: [`emenda:conector:${T.conectorVias}`, 'ferr:desencapador', 'ferr:chave'], quadroCircuitos: ['ferr:desencapador', 'ferr:chave'],
    entrada: [`eletroduto:${T.eletrodutos.entrada}`, fio(b.entrada, c.fase), fio(b.entrada, c.fase2), fio(b.entrada, c.neutro), fio(b.entrada, c.terra)],
    energizar: ['ferr:mao'], testar: ['ferr:testador', 'ferr:multimetro'], inspecao: ['ferr:etiqueta'],
  }[id] ?? [];
}

/** Rodada 23: peca queimada na casa: antes de seguir, trocar. { dica, mundo } ou null. */
function trocaPendente(ctx) {
  const alvo = Object.keys(danosDe(ctx.estado)).find((k) => !k.startsWith('ap:'));
  if (!alvo) return null;
  const onde = lugaresDoAlvo(ctx.estado, alvo).at(-1);
  const p = ctx.estado.instalacao.pontos.find((k) => idCaixa(k.id) === onde);
  const mundo = p ? { pos: { ...p.posicao }, normal: { ...p.normal }, rotulo: 'Peça queimada' } : alvoMundo(ctx, onde === QUADRO ? 'quadro' : 'padrao');
  return { dica: textoDano(ctx.estado, alvo, ctx.regras).conserto, mundo };
}

/**
 * Tudo do passo atual: { passo, numero, total, id, titulo, curto, texto, itens, dica (proximo detalhe), alvo (o do
 * primeiro item que falta: { mundo, close }), erros, material, concluido, ativo }.
 */
export function estadoDoTutorial(ctx, prog) {
  const total = totalPassos(ctx.regras);
  const P = ctx.tx.passos[prog.passo];
  const itens = avaliarPasso(ctx, prog.passo);
  const falta = itens.find((x) => !x.feito) ?? null;
  const dano = trocaPendente(ctx);
  return {
    passo: prog.passo, numero: prog.passo + 1, total, id: P.id, titulo: P.titulo, curto: P.curto, texto: P.texto,
    itens: itens.map(({ id, texto, feito }) => ({ id, texto, feito })),
    dica: dano ? dano.dica : falta ? [falta.dica, falta.abrir].filter(Boolean).join(' ') : '',
    alvo: dano ? { mundo: dano.mundo, close: null, abrir: null } : falta ? { mundo: falta.mundo ?? null, close: falta.alvo ?? null, abrir: falta.abrir ?? null } : null,
    erros: errosDoTutorial(ctx, prog.passo),
    material: [...(dano ? ['ferr:remover'] : []), ...materialDoPasso(ctx.regras, prog.passo)],
    concluido: prog.concluido, ativo: prog.ativo, pulados: prog.pulados.length,
  };
}

/** Conclusao: tempo, custo, os passos feitos e os pulados. */
export function resumoConclusao(ctx, prog) {
  const s = Math.round(prog.tempoS);
  const tempo = s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`;
  const orc = orcamentoLivre(ctx.estado, ctx.fase, ctx.regras);
  const passos = ctx.tx.passos.slice(0, -1).map((k, i) => ({ titulo: k.titulo, pulado: prog.pulados.includes(i) }));
  return { titulo: ctx.tx.fim.titulo, texto: ctx.tx.fim.texto, tempoTexto: tempo, custoTexto: orc.texto, custo: orc.total, passos, pulados: prog.pulados.length };
}
export { mm as textoBitola };
