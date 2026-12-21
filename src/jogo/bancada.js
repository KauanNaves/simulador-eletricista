// Rodada 21: "bancada" da caixa (puxar as emendas para fora). Na obra o eletricista puxa as emendas e as pontas para
// fora da caixa, trabalha com os fios esticados e depois empurra tudo de volta. Aqui e igual: com a caixa "puxada",
// os conectores ficam em grade num plano a frente da parede (espaco igual, maiores na tela) e as pontas soltas em
// leque (fileiras desencontradas, agrupadas por etiqueta/cor). So muda a POSICAO de exibicao: descascar, enfiar na via,
// alavanca, torcao e fita sao os mesmos (montagem.js). O modelo guarda so montagem.caixas[cx].bancada (true/false;
// sem o campo = automatico: 2+ emendas ou mais de 6 pontas). Tudo puro (sem three.js): o 3D e a UI usam daqui.
import REGRAS from '../../regras/regras.json';

/** Numeros da bancada (regras.livre.bancada), com os padroes se faltar algum. */
export const CFG_BANCADA = Object.freeze({
  limiteEmendas: 2, limitePontas: 6, escalaConector: 2, planoCm: 7, vaoConectorCm: 0.5, vaoFileiraCm: 0.9,
  passoPontaCm: 0.95, fileiraPontaCm: 1.15, vaoGrupoCm: 0.8, vaoBlocoCm: 0.8, margemCm: 0.2, folga: 1.03,
  minPx: { viaToque: 44, viaPc: 28, pontaToque: 44 }, maxPxPorCm: 48, focoMaxPxPorCm: 65, esmaecer: 0.2,
  ...(REGRAS.livre?.bancada ?? {}),
});

// Geometria do conector de alavanca (pecas.conectorAlavanca, em cm, antes da escala): passo da via, folga do corpo,
// altura do corpo e altura da boca das vias (em cima).
const PASSO_VIA_CM = 0.62;
const FOLGA_CORPO_CM = 0.16;
const ALTURA_CORPO_CM = 1.5;
const BOCA_VIA_CM = 0.78;
const LARGURA_TORCIDA_CM = 1.1;

/** Passo entre vias (cm) do conector na bancada. */
export const passoVia = (cfg = CFG_BANCADA) => PASSO_VIA_CM * cfg.escalaConector;

/** Tamanho do corpo da emenda na bancada (cm): { largura, altura }. */
export function tamanhoEmenda(em, cfg = CFG_BANCADA) {
  const e = cfg.escalaConector;
  if (em.tipo === 'torcida') return { largura: LARGURA_TORCIDA_CM * e, altura: ALTURA_CORPO_CM * e };
  return { largura: (em.vias * PASSO_VIA_CM + FOLGA_CORPO_CM) * e, altura: ALTURA_CORPO_CM * e };
}

/** Bocas das vias do conector, relativas ao centro do corpo (cm): [{ via, x, y }]. */
export function viasDoConector(vias, cfg = CFG_BANCADA) {
  const e = cfg.escalaConector;
  const w = vias * PASSO_VIA_CM + FOLGA_CORPO_CM;
  return Array.from({ length: vias }, (_, i) => ({ via: i + 1, x: (-w / 2 + 0.08 + PASSO_VIA_CM * (i + 0.5)) * e, y: BOCA_VIA_CM * e }));
}

/** A caixa abre puxada por padrao? (2+ emendas ou mais pontas que o limite). */
export const bancadaAutomatica = (nEmendas, nPontas, cfg = CFG_BANCADA) => nEmendas >= cfg.limiteEmendas || nPontas > cfg.limitePontas;

/**
 * As emendas estao fora da caixa agora? Modulo parafusado = tudo dentro. Sem escolha do jogador (local.bancada
 * indefinido) vale o automatico. local: montagem.caixas[cx]; contagem: { emendas, pontas }.
 */
export function bancadaAtiva(local, { emendas = 0, pontas = 0 } = {}, cfg = CFG_BANCADA) {
  if (!local || local.fixado) return false;
  if (local.bancada === true || local.bancada === false) return local.bancada && (emendas > 0 || pontas > 0);
  return bancadaAutomatica(emendas, pontas, cfg);
}

// ---------- grupos das pontas ----------
const ORDEM_COR = ['preto', 'vermelho', 'branco', 'azul-claro', 'verde-amarelo', 'verde'];
/** Grupo da ponta no leque: a etiqueta do fio (circuito) ou, sem etiqueta, a cor. */
export const grupoDaPonta = (f) => (f.etiqueta ? `e:${f.etiqueta}` : `c:${f.cor}`);
function ordemGrupo(g) {
  if (g.startsWith('e:')) return [0, g];
  const i = ORDEM_COR.indexOf(g.slice(2));
  return [1, String(i < 0 ? 99 : i).padStart(2, '0') + g];
}
/** Pontas em ordem de leque (grupo, depois a ordem de chegada). */
export function ordenarPontas(fios) {
  return fios
    .map((f, i) => ({ f, i, g: grupoDaPonta(f) }))
    .sort((a, b) => {
      const [ka, sa] = ordemGrupo(a.g), [kb, sb] = ordemGrupo(b.g);
      return ka - kb || sa.localeCompare(sb) || a.i - b.i;
    })
    .map(({ f, g }) => ({ id: f.id, grupo: g }));
}

// ---------- layout ----------
/** Leque de pontas: ate `porFaixa` passos por faixa (duas fileiras desencontradas); grupo novo pula um vao. */
function leque(pontas, porFaixa, cfg) {
  const hx = cfg.passoPontaCm, dy = cfg.fileiraPontaCm, faixaH = dy * 2 + dy * 0.6;
  const pos = [];
  let faixa = 0, xCur = 0, k = 0, grupoAntes = null, largura = 0;
  for (const p of pontas) {
    if (grupoAntes !== null && p.grupo !== grupoAntes && k > 0) xCur += cfg.vaoGrupoCm;
    if (k >= porFaixa) {
      faixa++;
      xCur = 0;
      k = 0;
    }
    pos.push({ id: p.id, x: xCur, y: -faixa * faixaH - (k % 2) * dy });
    largura = Math.max(largura, xCur);
    xCur += hx;
    k++;
    grupoAntes = p.grupo;
  }
  const altura = pontas.length ? faixa * faixaH + (pontas.length > 1 ? dy : 0) : 0;
  return { pos, largura, altura };
}

/** Grade de emendas (cols colunas, celulas iguais, espaco igual). */
function grade(emendas, cols, cfg) {
  const tam = emendas.map((em) => tamanhoEmenda(em, cfg));
  const cw = Math.max(0, ...tam.map((t) => t.largura)), ch = Math.max(0, ...tam.map((t) => t.altura));
  const linhas = Math.ceil(emendas.length / Math.max(1, cols));
  const pos = emendas.map((em, i) => ({ id: em.id, x: (i % cols) * (cw + cfg.vaoConectorCm) + cw / 2, y: -Math.floor(i / cols) * (ch + cfg.vaoFileiraCm) - ch / 2, ...tam[i] }));
  const usadas = Math.min(cols, emendas.length);
  return { pos, largura: usadas ? usadas * cw + (usadas - 1) * cfg.vaoConectorCm : 0, altura: linhas ? linhas * ch + (linhas - 1) * cfg.vaoFileiraCm : 0, cw, ch };
}

/**
 * Posicoes da bancada (cm, x para a direita, y para cima, centro da caixa envolvente em 0,0), escolhendo o arranjo que
 * deixa tudo maior na area util da tela (larguraPx x alturaPx): conectores em grade de 1 a n colunas, pontas abaixo
 * ou ao lado (faixas de 2 a n pontas), modulo (na mao) a direita.
 * entrada: { emendas: [{ id, tipo, vias }], pontas: [{ id, grupo }] (ordenarPontas), modulo: { largura, altura } | null,
 *   larguraPx, alturaPx }.
 * Devolve { emendas: { id: { x, y, largura, altura } }, pontas: { id: { x, y } }, modulo: { x, y } | null, largura,
 *   altura, pxPorCm (estimado com a folga do enquadramento), arranjo, colunas, porFaixa }.
 */
export function layoutBancada({ emendas = [], pontas = [], modulo = null, larguraPx = 1280, alturaPx = 600 } = {}, cfg = CFG_BANCADA) {
  const nC = emendas.length, nP = pontas.length;
  const m = cfg.margemCm;
  let melhor = null;
  const colsOpc = nC ? Array.from({ length: nC }, (_, i) => i + 1) : [1];
  const faixaOpc = nP > 1 ? Array.from({ length: nP - 1 }, (_, i) => i + 2) : [Math.max(1, nP)];
  for (const arranjo of nC && nP ? ['abaixo', 'lado'] : ['abaixo']) {
    for (const cols of colsOpc) {
      const gd = grade(emendas, cols, cfg);
      for (const porFaixa of faixaOpc) {
        const lq = leque(pontas, porFaixa, cfg);
        const temC = nC > 0, temP = nP > 0;
        const vao = temC && temP ? cfg.vaoBlocoCm : 0;
        let W, H;
        if (arranjo === 'abaixo') {
          W = Math.max(gd.largura, lq.largura);
          H = gd.altura + vao + lq.altura;
        } else {
          W = gd.largura + vao + lq.largura;
          H = Math.max(gd.altura, lq.altura);
        }
        const temM = !!modulo;
        if (temM) {
          W += (temC || temP ? cfg.vaoBlocoCm : 0) + modulo.largura;
          H = Math.max(H, modulo.altura);
        }
        W += 2 * m;
        H += 2 * m;
        const px = Math.min(cfg.maxPxPorCm ?? Infinity, Math.min(larguraPx / W, alturaPx / H) / cfg.folga);
        // Empate: menos faixas de pontas e menos linhas de conectores (fica mais facil de seguir os fios).
        if (!melhor || px > melhor.px + 1e-6) melhor = { px, W, H, arranjo, cols, porFaixa, gd, lq };
      }
    }
  }
  const { W, H, arranjo, gd, lq } = melhor;
  // Monta no canto de cima a esquerda (x0, y0) e centra.
  const x0 = -W / 2 + m, y0 = H / 2 - m;
  const r = { emendas: {}, pontas: {}, modulo: null, largura: W, altura: H, pxPorCm: melhor.px, arranjo, colunas: melhor.cols, porFaixa: melhor.porFaixa };
  const blocoH = arranjo === 'abaixo' ? gd.altura + (nC && nP ? cfg.vaoBlocoCm : 0) + lq.altura : Math.max(gd.altura, lq.altura);
  const blocoW = arranjo === 'abaixo' ? Math.max(gd.largura, lq.largura) : gd.largura + (nC && nP ? cfg.vaoBlocoCm : 0) + lq.largura;
  const top = y0 - (H - 2 * m - blocoH) / 2;
  for (const p of gd.pos) r.emendas[p.id] = { x: x0 + (arranjo === 'abaixo' ? (blocoW - gd.largura) / 2 : 0) + p.x, y: top + p.y, largura: p.largura, altura: p.altura };
  const pxL = arranjo === 'abaixo' ? x0 + (blocoW - lq.largura) / 2 : x0 + gd.largura + (nC ? cfg.vaoBlocoCm : 0);
  const pyL = arranjo === 'abaixo' ? top - gd.altura - (nC ? cfg.vaoBlocoCm : 0) : top - (Math.max(gd.altura, lq.altura) - lq.altura) / 2;
  for (const p of lq.pos) r.pontas[p.id] = { x: pxL + p.x, y: pyL + p.y };
  if (modulo) r.modulo = { x: x0 + blocoW + (nC || nP ? cfg.vaoBlocoCm : 0) + modulo.largura / 2, y: 0 };
  return r;
}

/** Pontos de toque simulados (cm): bocas de todas as vias e pontas. Para medir a distancia minima (testes e e2e). */
export function pontosDoLayout(layout, emendas, cfg = CFG_BANCADA) {
  const vias = [];
  for (const em of emendas) {
    const p = layout.emendas[em.id];
    if (!p || em.tipo !== 'conector') continue;
    for (const v of viasDoConector(em.vias, cfg)) vias.push({ emenda: em.id, via: v.via, x: p.x + v.x, y: p.y + v.y });
  }
  return { vias, pontas: Object.entries(layout.pontas).map(([id, p]) => ({ id, ...p })) };
}

/** Menor distancia entre dois pontos da lista (Infinity com menos de 2). */
export function distanciaMinima(pontos) {
  let d = Infinity;
  for (let i = 0; i < pontos.length; i++) for (let j = i + 1; j < pontos.length; j++) d = Math.min(d, Math.hypot(pontos[i].x - pontos[j].x, pontos[i].y - pontos[j].y));
  return d;
}

// ---------- foco, chips, filtro e contador ----------
const COR_CURTA = { 'azul-claro': 'azul', 'verde-amarelo': 'verde-amarelo' };
const bitola = (s) => String(s).replace('.', ',');

/**
 * Chips do foco: as pontas soltas da caixa (fios disponiveis). [{ fio, texto, cor, decapada, grupo }].
 * Texto: "Fio 1,5 preto · FAS", "Rabicho 1,5 azul" (repetido: com o id do fio no fim).
 */
export function chipsDaCaixa(desc) {
  const soltos = (desc.fios ?? []).filter((f) => !f.borne);
  const base = soltos.map((f) => `${f.rabicho ? 'Rabicho' : 'Fio'} ${bitola(f.secaoMm2)} ${COR_CURTA[f.cor] ?? f.cor}${f.etiqueta ? ` · ${f.etiqueta}` : ''}`);
  const conta = new Map();
  for (const t of base) conta.set(t, (conta.get(t) ?? 0) + 1);
  return ordenarPontas(soltos).map(({ id, grupo }) => {
    const i = soltos.findIndex((f) => f.id === id);
    const f = soltos[i];
    const ponta = String(f.id).match(/#(\d)$/)?.[1];
    const fioId = String(f.id).split('@')[0];
    const texto = conta.get(base[i]) > 1 ? `${base[i]} · ${fioId}${ponta ? `/${ponta}` : ''}` : base[i];
    return { fio: f.id, texto, cor: f.cor, decapada: f.decapeMm > 0, grupo };
  });
}

/** Proxima via livre da emenda (id do borne) ou null. */
export function proximaViaLivre(desc, emendaId) {
  return (desc.bornes ?? []).filter((b) => b.emenda === emendaId && !b.fios.length).sort((a, b) => a.via - b.via)[0]?.id ?? null;
}

/**
 * Tocar num chip com o conector em foco: { tipo: 'ligar', fio, borne } (proxima via livre) |
 * { tipo: 'descascar', fio, texto } (ponta sem decape: seleciona e avisa) | { tipo: 'aviso', texto }.
 */
export function acaoDoChip(desc, emendaId, fio) {
  const em = (desc.emendas ?? []).find((e) => e.id === emendaId);
  const f = (desc.fios ?? []).find((k) => k.id === fio);
  if (!em || !f) return { tipo: 'aviso', texto: 'Escolha um conector e um fio.' };
  if (f.borne) return { tipo: 'aviso', texto: 'Esta ponta já está ligada.' };
  if (em.tipo === 'torcida' && em.torcaoS > 0) return { tipo: 'aviso', texto: 'Emenda já torcida: tire uma ponta para mexer.' };
  if (!(f.decapeMm > 0)) return { tipo: 'descascar', fio, texto: 'Descasque primeiro: pegue o Desencapador e segure na ponta (10 a 12 mm).' };
  const borne = proximaViaLivre(desc, emendaId);
  if (!borne) return { tipo: 'aviso', texto: `${em.tipo === 'conector' ? `Conector ${em.vias} vias` : 'Emenda'} cheio: use outro.` };
  return { tipo: 'ligar', fio, borne };
}

/** Contador da emenda: "3/5" (vias ocupadas / vias). */
export function contadorEmenda(em) {
  return `${em.fios ?? 0}/${em.vias ?? 3}`;
}

/** Opcoes do filtro: Todos, as etiquetas (circuitos) e as cores dos fios da caixa. [{ id, texto }]. */
export function filtrosDaCaixa(desc) {
  const etq = new Set(), cores = new Set();
  for (const f of desc.fios ?? []) {
    if (f.etiqueta) etq.add(f.etiqueta);
    cores.add(f.cor);
  }
  for (const em of desc.emendas ?? []) if (em.etiqueta) etq.add(em.etiqueta);
  const ops = [{ id: 'todos', texto: 'Todos' }, ...[...etq].sort().map((e) => ({ id: `e:${e}`, texto: e }))];
  if (cores.size > 1) ops.push(...[...cores].sort((a, b) => ORDEM_COR.indexOf(a) - ORDEM_COR.indexOf(b)).map((c) => ({ id: `c:${c}`, texto: COR_CURTA[c] ?? c })));
  return ops;
}

/** O fio (de desc.fios) passa no filtro? */
export function fioNoFiltro(f, filtro) {
  if (!filtro || filtro === 'todos') return true;
  if (filtro.startsWith('e:')) return f.etiqueta === filtro.slice(2);
  if (filtro.startsWith('c:')) return f.cor === filtro.slice(2);
  return true;
}

/** A emenda passa no filtro? (etiqueta dela, ou algum fio dela passa; vazia passa sempre). */
export function emendaNoFiltro(desc, em, filtro) {
  if (!filtro || filtro === 'todos') return true;
  if (filtro.startsWith('e:') && em.etiqueta === filtro.slice(2)) return true;
  const fios = (desc.fios ?? []).filter((f) => f.borne && (desc.bornes ?? []).some((b) => b.id === f.borne && b.emenda === em.id));
  return !fios.length || fios.some((f) => fioNoFiltro(f, filtro));
}

/**
 * O que fica apagado (esmaecido) na bancada: { emendas: Set(id), fios: Set(id) }. Foco num conector: o resto apaga
 * (menos as pontas soltas, que sao os destinos, e os fios dele). Filtro: o que nao passa apaga.
 */
export function esmaecidos(desc, { foco = null, filtro = 'todos' } = {}) {
  const emendas = new Set(), fios = new Set();
  const viaDe = new Map((desc.bornes ?? []).filter((b) => b.emenda).map((b) => [b.id, b.emenda]));
  for (const em of desc.emendas ?? []) {
    if ((foco && em.id !== foco) || !emendaNoFiltro(desc, em, filtro)) emendas.add(em.id);
  }
  for (const f of desc.fios ?? []) {
    const em = f.borne ? viaDe.get(f.borne) : null;
    if (!fioNoFiltro(f, filtro)) fios.add(f.id);
    else if (foco && f.borne && em !== foco) fios.add(f.id);
  }
  return { emendas, fios };
}
