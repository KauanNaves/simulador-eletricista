// Regras puras do close da montagem (etapas 7 e 8), sem DOM e sem three.js: ferramentas, inventario do
// catalogo (regras.json -> montagem.catalogo) com preco, descricao do que esta numa caixa ou no quadro
// (o 3D e a UI desenham isso), qual alvo o toque pegou, que acao o toque/segurar vira, medida do decape,
// encaixe no trilho, dica do proximo passo e etiquetas. A parte de DOM fica em closeUi.js; a cena em
// src/cena/montagem3d.js; o controlador em src/montagemClose.js.
import { QUADRO, GERAL_ETIQUETA, MODULOS, QUADRO_PADRAO } from '../jogo/montagem.js';
import { NOME_PONTO } from '../jogo/obra.js';
import { larguraComponente, nomeFuncao } from '../jogo/montagemVista.js';

export { descreverCaixa, descreverQuadro, textoEtiqueta, opcoesEtiqueta, rotuloBorne, larguraComponente, nomeFuncao } from '../jogo/montagemVista.js';

export const FERRAMENTAS = Object.freeze([
  { id: 'mao', nome: 'Mão', tecla: '1' },
  { id: 'desencapador', nome: 'Desencapador', tecla: '2' },
  { id: 'chave', nome: 'Chave de fenda', tecla: '3' },
  { id: 'etiqueta', nome: 'Etiqueta', tecla: '4' },
]);

/** Tempo segurando a chave de fenda no parafuso ate apertar (s). */
export const TEMPO_APERTO_S = 0.6;
/** Segurar menos que isto e toque (seleciona), nao decape (s). */
export const TOQUE_MAX_S = 0.2;
/** Velocidade do decape enquanto segura o desencapador (mm/s) e o maximo. */
export const DECAPE_MM_POR_S = 10;
export const DECAPE_MAX_MM = 30;
/** Raio (px) em volta do alvo que ainda conta como toque nele (mouse e dedo). */
export const RAIO_MOUSE_PX = 26;
export const RAIO_DEDO_PX = 36;

const real = (v) => `R$ ${Number(v).toFixed(2).replace('.', ',')}`;
export const formatarPreco = real;

// ---------- inventario ----------
/** Emendas para soltar dentro da caixa (Livre, rodada 12): [{ chave, emenda: { tipo, vias? }, nome, preco, precoTexto }]. */
export function inventarioEmendas(regras) {
  const p = regras.livre.precos;
  return [
    ...[2, 3, 5].map((v) => ({ chave: `emenda:conector:${v}`, emenda: { tipo: 'conector', vias: v }, nome: `Conector ${v} vias`, preco: p.conector[v] })),
    { chave: 'emenda:fita', emenda: { tipo: 'torcida' }, nome: 'Emenda torcida + fita', preco: p.fitaPorEmenda },
  ].map((i) => ({ ...i, precoTexto: real(i.preco) }));
}
const NOME_CURTO_MODULO = {
  'interruptor-simples': 'Interruptor simples',
  'interruptor-paralelo': 'Interruptor paralelo',
  bocal: 'Bocal E27',
  plafon: 'Plafon E27',
  chuveiro: 'Chuveiro (conector)',
};

/** Modulos do catalogo: [{ chave, modulo: { tipo, correnteA? }, nome, preco, precoTexto }]. */
export function inventarioModulos(regras, { livre = false } = {}) {
  const cat = regras.montagem.catalogo.modulos;
  const extra = livre ? regras.livre?.precos?.modulos ?? {} : {}; // rodada 16: modulos so do Livre
  const r = [];
  for (const tipo of Object.keys(MODULOS)) {
    const c = cat[tipo] ?? (extra[tipo] != null ? { nome: MODULOS[tipo].nome, preco: extra[tipo] } : null);
    if (!c) continue;
    if (tipo === 'tomada') {
      for (const a of Object.keys(c.precoPorCorrente).map(Number).sort((x, y) => x - y)) {
        r.push({ chave: `tomada-${a}`, modulo: { tipo, correnteA: a }, nome: `Tomada ${a} A`, preco: c.precoPorCorrente[a] });
      }
    } else r.push({ chave: tipo, modulo: { tipo }, nome: NOME_CURTO_MODULO[tipo] ?? c.nome, preco: c.preco });
  }
  return r.map((i) => ({ ...i, precoTexto: real(i.preco) }));
}

export const CATEGORIAS_QUADRO = Object.freeze([
  { id: 'disjuntor', nome: 'Disjuntor' },
  { id: 'dr', nome: 'DR' },
  { id: 'idr', nome: 'DDR' },
  { id: 'dps', nome: 'DPS' },
]);


/**
 * Itens do quadro da categoria escolhida: [{ chave, componente, nome, preco, precoTexto, largura }].
 * filtro: { categoria: 'disjuntor'|'dr'|'idr'|'dps', polos: 1|2, curva: 'B'|'C' }.
 */
/** Rodada 16 (Livre): o QDC vem vazio; o inventario do close tambem tem barramentos avulsos e o pente cortavel. */
export const CATEGORIAS_QUADRO_LIVRE = Object.freeze([...CATEGORIAS_QUADRO, { id: 'barramento', nome: 'Barramento' }, { id: 'pente', nome: 'Pente' }]);
const real2 = (v) => `R$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function inventarioQuadro(regras, { categoria = 'disjuntor', polos = 1, curva = 'C', penteFases = 1, pentePolos = 4 } = {}) {
  const cat = regras.montagem.catalogo.quadro;
  const correntes = (precos) => Object.keys(precos).map(Number).sort((a, b) => a - b);
  let r = [];
  if (categoria === 'barramento') {
    const P = regras.livre.precos.barramento;
    return ['neutro', 'terra'].flatMap((tipo) => [8, 12].map((furos) => ({ chave: `barramento-${tipo}-${furos}`, barramento: { tipo, furos }, nome: `${tipo === 'neutro' ? 'Neutro (azul)' : 'Terra (verde)'} ${furos} furos`, preco: P[tipo][furos], precoTexto: real2(P[tipo][furos]) })));
  }
  if (categoria === 'pente') {
    const preco = Math.round(regras.livre.precos.pentePorPolo[penteFases] * pentePolos * 100) / 100;
    return [{ chave: `pente-${penteFases}-${pentePolos}`, pente: { fases: penteFases, polos: pentePolos }, nome: `Pente ${penteFases === 2 ? 'bifásico' : 'monofásico'} ${pentePolos} polos`, preco, precoTexto: real2(preco), largura: pentePolos }];
  }
  if (categoria === 'disjuntor') {
    const precos = cat.disjuntor.precos[String(polos)]?.[curva] ?? {};
    r = correntes(precos).map((a) => ({ chave: `disjuntor-${polos}-${curva}-${a}`, componente: { tipo: 'disjuntor', polos, curva, correnteA: a }, nome: `${polos}P ${curva}${a}`, preco: precos[a] }));
  } else if (categoria === 'dr') {
    r = correntes(cat.dr.precos).map((a) => ({ chave: `dr-${a}`, componente: { tipo: 'dr', correnteA: a, sensibilidadeMa: cat.dr.sensibilidadeMa }, nome: `DR ${a} A`, preco: cat.dr.precos[a] }));
  } else if (categoria === 'idr') {
    r = correntes(cat.idr.precos).map((a) => ({ chave: `idr-${a}`, componente: { tipo: 'idr', correnteA: a, curva: cat.idr.curva, sensibilidadeMa: cat.idr.sensibilidadeMa }, nome: `DDR ${cat.idr.curva}${a}`, preco: cat.idr.precos[a] }));
  } else if (categoria === 'dps') {
    r = [{ chave: 'dps', componente: { tipo: 'dps' }, nome: 'DPS 20 kA', preco: cat.dps.preco }];
  }
  return r.map((i) => ({ ...i, precoTexto: real(i.preco), largura: larguraComponente(i.componente) }));
}

/** Nome do componente instalado (ex.: 'Disjuntor 1P C10', 'DR 40 A 30 mA'). */
export function nomeComponente(c) {
  if (c.tipo === 'disjuntor') return `Disjuntor ${c.polos}P ${c.curva}${c.correnteA}`;
  if (c.tipo === 'dr') return `DR ${c.correnteA} A ${c.sensibilidadeMa} mA`;
  if (c.tipo === 'idr') return `DDR ${c.curva}${c.correnteA} ${c.sensibilidadeMa} mA`;
  return 'DPS';
}

// ---------- alvo do toque ----------
// Prioridade por ferramenta (menor primeiro). Tipos de candidato: ponta (fio solto), fio (fio ligado, meio da curva),
// borne, parafuso, componente (retangulo na tela).
const PRIORIDADE = {
  mao: { borne: 0, alavanca: 1, ponta: 1, fio: 2, componente: 3, emenda: 4 },
  desencapador: { ponta: 0, fio: 1 },
  chave: { parafuso: 0, alavanca: 0 },
  etiqueta: { componente: 0, emenda: 0, ponta: 1, fio: 1 },
};

function distancia(c, x, y) {
  if (c.x1 != null) {
    const dx = Math.max(c.x1 - x, 0, x - c.x2);
    const dy = Math.max(c.y1 - y, 0, y - c.y2);
    return Math.hypot(dx, dy);
  }
  return Math.hypot(c.x - x, c.y - y);
}

/**
 * Candidato que o toque em (x, y) pega com a ferramenta: o mais perto dentro do raio, desempatando pela prioridade
 * da ferramenta. Bornes so contam com uma ponta selecionada. candidatos: [{ tipo, id, x, y } | { tipo, id, x1, y1, x2, y2 }].
 */
export function escolherAlvo(candidatos, x, y, { ferramenta = 'mao', selecionado = null, raioPx = RAIO_MOUSE_PX } = {}) {
  const prio = PRIORIDADE[ferramenta] ?? PRIORIDADE.mao;
  let melhor = null;
  let melhorNota = Infinity;
  for (const c of candidatos) {
    if (!(c.tipo in prio)) continue;
    if (c.tipo === 'borne' && !selecionado) continue;
    const d = distancia(c, x, y);
    if (d > raioPx) continue;
    const nota = d + prio[c.tipo] * 6;
    if (nota < melhorNota) {
      melhorNota = nota;
      melhor = c;
    }
  }
  return melhor;
}

/**
 * Toque curto (ou segurar que nao chegou a agir) vira acao:
 * { tipo: 'selecionar', fio } | 'deselecionar' | { tipo: 'ligar', fio, borne } | { tipo: 'desligar', fio } |
 * { tipo: 'etiquetar', componenteId?, alvo: { tipo: 'componente' | 'fio', id } } | { tipo: 'aviso', texto } | { tipo: 'nada' }.
 * ctx: { ferramenta, selecionado, tampa (quadro com a tampa fechada) }.
 */
export function acaoDoToque(alvo, { ferramenta = 'mao', selecionado = null, tampa = false } = {}) {
  if (!alvo) return selecionado ? { tipo: 'deselecionar' } : { tipo: 'nada' };
  const fiosBloqueados = tampa && alvo.tipo !== 'componente';
  if (fiosBloqueados) return { tipo: 'aviso', texto: 'A tampa está fechada: abra a tampa para mexer nos fios.' };
  if (ferramenta === 'mao') {
    if (alvo.tipo === 'ponta') return alvo.id === selecionado ? { tipo: 'deselecionar' } : { tipo: 'selecionar', fio: alvo.id };
    if (alvo.tipo === 'fio') return { tipo: 'desligar', fio: alvo.id };
    if (alvo.tipo === 'borne') return selecionado ? { tipo: 'ligar', fio: selecionado, borne: alvo.id } : { tipo: 'nada' };
    if (alvo.tipo === 'componente') return { tipo: 'aviso', texto: 'Arraste para mudar de lugar; solte fora do trilho para tirar.' };
  }
  if (ferramenta === 'desencapador') {
    if (alvo.tipo === 'ponta') return { tipo: 'selecionar', fio: alvo.id, aviso: 'Segure na ponta para descascar.' };
    if (alvo.tipo === 'fio') return { tipo: 'aviso', texto: 'Este fio está ligado: solte-o com a Mão antes de descascar de novo.' };
  }
  if (ferramenta === 'chave' && alvo.tipo === 'parafuso') return { tipo: 'aviso', texto: 'Segure a chave no parafuso para apertar.' };
  // Rodada 12: alavanca do conector fecha com um toque (Mao ou Chave); a emenda leva etiqueta e mostra a dica.
  if ((ferramenta === 'mao' || ferramenta === 'chave') && alvo.tipo === 'alavanca') return { tipo: 'alavanca', borne: alvo.id, fechada: !!alvo.apertado };
  if (ferramenta === 'etiqueta' && alvo.tipo === 'emenda') return { tipo: 'etiquetar', alvo: { tipo: 'emenda', id: alvo.id } };
  if (alvo.tipo === 'emenda') return { tipo: 'dicaEmenda', id: alvo.id };
  if (ferramenta === 'etiqueta' && alvo.tipo === 'componente') return { tipo: 'etiquetar', componenteId: alvo.id, alvo: { tipo: 'componente', id: alvo.id } };
  // Rodada 11: etiqueta no fio (as duas pontas do mesmo fio mostram a mesma etiqueta).
  if (ferramenta === 'etiqueta' && (alvo.tipo === 'ponta' || alvo.tipo === 'fio')) return { tipo: 'etiquetar', alvo: { tipo: 'fio', id: alvo.id } };
  return { tipo: 'nada' };
}

/**
 * Dedo/botao desceu num alvo: comeca um gesto que segura o ponteiro (sem orbitar) ou null (deixa a camera orbitar).
 * { tipo: 'decape', fio } | { tipo: 'aperto', borne } | { tipo: 'arrastarFio', fio } | { tipo: 'arrastarComponente', componenteId } | { tipo: 'toque' }.
 */
export function gestoDoPressionar(alvo, { ferramenta = 'mao', tampa = false } = {}) {
  if (!alvo) return null;
  if (tampa && alvo.tipo !== 'componente') return { tipo: 'toque' };
  if (ferramenta === 'mao' && alvo.tipo === 'ponta') return { tipo: 'arrastarFio', fio: alvo.id };
  if (ferramenta === 'mao' && alvo.tipo === 'componente') return tampa ? { tipo: 'toque' } : { tipo: 'arrastarComponente', componenteId: alvo.id };
  if (ferramenta === 'desencapador' && alvo.tipo === 'ponta') return { tipo: 'decape', fio: alvo.id };
  if (ferramenta === 'chave' && alvo.tipo === 'parafuso') return { tipo: 'aperto', borne: alvo.id };
  // Emenda torcida: segurar a Mao torce (e depois passa a fita).
  if (ferramenta === 'mao' && alvo.tipo === 'emenda' && alvo.tipoEmenda === 'torcida') return { tipo: 'torcer', id: alvo.id };
  return { tipo: 'toque' };
}

/** mm descascados depois de segurar `segundos` (passo de 0,5 mm; ate DECAPE_MAX_MM). */
export function mmDoDecape(segundos) {
  const t = Math.max(0, Number(segundos) - TOQUE_MAX_S * 0.75);
  return Math.round(Math.min(DECAPE_MAX_MM, t * DECAPE_MM_POR_S) * 2) / 2;
}

/** Faixa do decape (regras.json -> montagem.decape): 'ideal' | 'aceitavel' | 'curto' | 'longo' | 'nada'. */
export function avaliarDecape(mm, regras) {
  const { idealMinMm, idealMaxMm, folgaMm } = regras.montagem.decape;
  if (!(mm > 0)) return 'nada';
  if (mm >= idealMinMm && mm <= idealMaxMm) return 'ideal';
  if (mm < idealMinMm - folgaMm) return 'curto';
  if (mm > idealMaxMm + folgaMm) return 'longo';
  return 'aceitavel';
}

// ---------- trilho ----------
/**
 * Posicao do trilho onde um item de `largura` modulos solto em (x, y) encaixa, ou null.
 * centros: [{ posicao, x, y }] centro na tela de cada modulo DIN (0..n-1). ocupados: [{ de, ate }] (ate exclusivo).
 */
export function encaixeNoTrilho(centros, x, y, largura, ocupados = [], raioPx = 60) {
  const n = centros.length;
  const porPos = new Map(centros.map((c) => [c.posicao, c]));
  let melhor = null;
  let dmin = raioPx;
  for (let p = 0; p + largura <= n; p++) {
    if (ocupados.some((o) => p < o.ate && o.de < p + largura)) continue;
    const a = porPos.get(p), b = porPos.get(p + largura - 1);
    if (!a || !b) continue;
    const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    const d = Math.hypot(cx - x, cy - y);
    if (d < dmin) {
      dmin = d;
      melhor = p;
    }
  }
  return melhor;
}

/** Ocupacao do trilho [{ de, ate, componenteId }] tirando `excluir` (componente que esta sendo arrastado). */
export function ocupacaoTrilho(trilho, excluir = null) {
  return trilho.filter((t) => t.componente.id !== excluir).map((t) => ({ de: t.posicao, ate: t.posicao + larguraComponente(t.componente), componenteId: t.componente.id }));
}

export const MODULOS_TRILHO = QUADRO_PADRAO.modulosDin;

// ---------- dica do proximo passo ----------
const NOME_MODULO_PONTO = { tomada: 'uma tomada', interruptor: 'um interruptor', luz: 'o bocal (ou plafon)', chuveiro: 'o conector do chuveiro' };

/** Uma linha: o que fazer agora na caixa. ui: { ferramenta, selecionado }. */
/** Proximo passo nas emendas da caixa (rodada 12) ou null. */
export function dicaEmendas(desc, { ferramenta = 'mao', selecionado = null } = {}) {
  const ems = desc.emendas ?? [];
  if (!ems.length) return null;
  const sel = selecionado && desc.fios.find((f) => f.id === selecionado);
  if (sel && !sel.borne) return null; // pegar/descascar/ligar: dicaFios
  const via = (f) => desc.bornes.find((b) => b.id === f.borne);
  if (desc.fios.some((f) => f.borne && !f.apertado && via(f)?.tipoEmenda === 'conector')) return 'Toque na alavanca laranja da via para fechar (clique).';
  if (ems.some((e) => e.tipo === 'torcida' && e.fios >= 2 && !(e.torcaoS > 0))) return ferramenta === 'mao' ? 'Segure a Mão na emenda para torcer as pontas.' : 'Pegue a Mão e segure na emenda para torcer.';
  if (ems.some((e) => e.tipo === 'torcida' && e.torcaoS > 0 && !e.fitaOk)) return 'Segure de novo na emenda para passar a fita isolante.';
  return null;
}

export function dicaCaixa(desc, { ferramenta = 'mao', selecionado = null } = {}) {
  if (desc.padrao) return dicaFios(desc, { ferramenta, selecionado }, () => null, 'no F (fase), no N (neutro) ou no ⏚ (haste de terra)') ?? (desc.fios.length ? 'Padrão ligado ✓ — volte (Esc) e ligue o cabo no quadro.' : 'Passe os fios do cabo de entrada (padrão → quadro) antes.');
  if (!desc.modulo && desc.livre && (desc.ponto?.tipo === 'caixa' || desc.emendas?.length)) {
    const vias = (desc.emendas ?? []).length > 0;
    return dicaEmendas(desc, { ferramenta, selecionado }) ?? dicaFios(desc, { ferramenta, selecionado }, () => null, 'numa via livre da emenda')
      ?? (vias ? 'Emendas prontas ✓ — volte (Esc).' : 'Emenda só dentro de caixa: escolha um conector (ou a fita) na barra de baixo.');
  }
  if (!desc.modulo) return `Escolha o módulo na barra de baixo: este ponto pede ${NOME_MODULO_PONTO[desc.ponto?.tipo] ?? 'um módulo'}.`;
  if (desc.fixado) {
    if (desc.livre && desc.fios.some((f) => !f.borne)) return 'Toque em Soltar módulo para ligar os fios que chegaram.';
    if (desc.pedeEspelho && !desc.espelho) return 'Toque em Encaixar espelho para fechar a caixa.';
    return 'Caixa pronta ✓ — volte (Esc) e vá para a próxima.';
  }
  const em = dicaEmendas(desc, { ferramenta, selecionado });
  if (em) return em;
  return dicaFios(desc, { ferramenta, selecionado }, () => {
    const vazios = desc.bornes.filter((b) => b.papel !== 'emenda' && !b.fios.length).length;
    const soltos = desc.fios.filter((f) => !f.borne).length;
    if (vazios && soltos) return null;
    return 'Fios ligados: toque em Parafusar módulo.';
  });
}

/** Uma linha: o que fazer agora no quadro. */
export function dicaQuadro(desc, { ferramenta = 'mao', selecionado = null } = {}) {
  if (!desc.trilho.length) return 'Arraste um disjuntor (ou o DR) da barra de baixo até o trilho.';
  if (desc.barramentos && !desc.barramentos.length && !selecionado) return 'QDC vazio: em Barramento, escolha o de neutro (azul) e o de terra (verde) e toque no fundo do quadro.';
  if (desc.tampa) return 'Tampa fechada ✓ — volte (Esc) e conclua a etapa.';
  const r = dicaFios(desc, { ferramenta, selecionado }, () => null, 'na saída (embaixo) do disjuntor ou num furo da barra');
  if (r) return r;
  const semEtiqueta = desc.trilho.find((t) => t.circuitos.length && !t.etiqueta);
  if (semEtiqueta) return ferramenta === 'etiqueta' ? 'Toque no disjuntor para escolher a etiqueta.' : 'Pegue a Etiqueta e toque em cada disjuntor para identificar o circuito.';
  return 'Tudo ligado: toque em Fechar tampa.';
}

function dicaFios(desc, { ferramenta, selecionado }, depois, ondeLigar = 'no borne certo') {
  const sel = selecionado && desc.fios.find((f) => f.id === selecionado);
  if (sel && !sel.borne) {
    if (!(sel.decapeMm > 0)) return ferramenta === 'desencapador' ? 'Segure na ponta para descascar: o ideal é 10 a 12 mm.' : 'Pegue o Desencapador e segure na ponta para descascar (10 a 12 mm).';
    return ferramenta === 'mao' ? `Toque ${ondeLigar} para ligar ${nomeFuncao(sel.funcao)} (${sel.circuitoId}).` : `Pegue a Mão e toque ${ondeLigar}.`;
  }
  const frouxo = desc.fios.find((f) => f.borne && !f.apertado);
  if (frouxo) return ferramenta === 'chave' ? 'Segure a chave no parafuso do borne até a catraca travar.' : 'Pegue a Chave de fenda e segure no parafuso para apertar.';
  const fim = depois();
  if (fim) return fim;
  if (desc.fios.some((f) => !f.borne)) return 'Toque numa ponta de fio (com a Mão) para pegar.';
  return null;
}

// ---------- historico (desfazer) ----------
/** Empilha o estado da montagem de antes de uma acao (sem repetir o mesmo; no maximo `limite`). */
export function empilhar(pilha, montagem, limite = 60) {
  if (pilha[pilha.length - 1] === montagem) return pilha;
  const r = [...pilha, montagem];
  return r.length > limite ? r.slice(r.length - limite) : r;
}

// ---------- enquadramento ----------
/**
 * Area livre da tela entre a barra de cima (topoPx) e a de baixo (basePx): o centro dela (fracao da altura,
 * para cima do meio da tela) e a altura util (fracao). O close desloca o alvo para aparecer ali.
 */
export function areaLivre(alturaPx, topoPx, basePx) {
  const h = Math.max(1, alturaPx);
  const util = Math.max(0.2, (h - topoPx - basePx) / h);
  return { subirFrac: (basePx - topoPx) / 2 / h, alturaFrac: util };
}

/** Titulo do close: 'Tomada · caixa 4x2', 'Quadro de distribuição'. */
export function tituloDoLugar(desc) {
  if (desc.onde === QUADRO) return 'Quadro de distribuição';
  if (desc.padrao) return 'Padrão de entrada · caixa de medição';
  const p = desc.ponto;
  return `${NOME_PONTO[p?.tipo] ?? 'Caixa'} · caixa ${desc.tipoCaixa}`;
}

/** Botoes de acao do close conforme o lugar: [{ id, texto, ativo }]. */
export function botoesDoLugar(desc) {
  if (desc.onde === QUADRO) {
    // Rodada 16 (Livre): tirar o ultimo barramento / pente colocado (Ctrl+Z tambem desfaz).
    const pecas = desc.tampa ? [] : [...(desc.barramentos?.length ? [{ id: 'remover-barramento', texto: 'Tirar barramento', ativo: true }] : []), ...(desc.pentes?.length ? [{ id: 'remover-pente', texto: 'Tirar pente', ativo: true }] : [])];
    return [...pecas, { id: desc.tampa ? 'abrir-tampa' : 'fechar-tampa', texto: desc.tampa ? 'Abrir tampa' : 'Fechar tampa', ativo: desc.trilho.length > 0 }];
  }
  if (desc.padrao) return [];
  const tirar = desc.emendas?.length && !desc.fixado ? [{ id: 'remover-emenda', texto: 'Tirar emenda', ativo: true }] : [];
  if (!desc.modulo) return tirar;
  if (!desc.fixado) return [{ id: 'remover-modulo', texto: 'Trocar módulo', ativo: true }, ...tirar, { id: 'fixar', texto: 'Parafusar módulo', ativo: true }];
  if (!desc.fixado) return [{ id: 'remover-modulo', texto: 'Trocar módulo', ativo: true }, { id: 'fixar', texto: 'Parafusar módulo', ativo: true }];
  const soltar = desc.livre ? [{ id: 'soltar-modulo', texto: 'Soltar módulo', ativo: true }] : [];
  return [...soltar, ...(desc.pedeEspelho ? [{ id: 'espelho', texto: desc.espelho ? 'Espelho ✓' : 'Encaixar espelho', ativo: !desc.espelho }] : [])];
}

/**
 * Botoes do rabicho (Livre, rodada 13): "Rabicho" cria um pedaco curto com as duas pontas soltas neste lugar (bitola e
 * cor do fio escolhido na barra; sem fio na barra, 1,5 mm² preto), o comprimento troca de 5 em 5 cm e "Tirar rabicho"
 * tira o ultimo. Nao aparece com o modulo parafusado nem com a tampa do quadro fechada.
 */
export function botoesRabicho(desc, { livre = false, fio = null, comprimentoCm = 20 } = {}) {
  if (!livre || desc.fixado || desc.padrao || (desc.onde === QUADRO && desc.tampa)) return [];
  const f = fio ?? { secaoMm2: 1.5, cor: 'preto' };
  const tem = (desc.fios ?? []).some((k) => k.rabicho);
  return [
    { id: 'rabicho', texto: `Rabicho ${String(f.secaoMm2).replace('.', ',')} ${f.cor}`, ativo: true },
    { id: 'rabicho-cm', texto: `${comprimentoCm} cm`, ativo: true },
    ...(tem ? [{ id: 'remover-rabicho', texto: 'Tirar rabicho', ativo: true }] : []),
  ];
}

/** Pode parafusar? Nao, se ainda ha borne vazio e ponta solta (a pendencia da etapa 7): devolve o motivo ou null. */
export function motivoNaoFixar(desc) {
  if (!desc.modulo) return 'Encaixe um módulo primeiro.';
  const vazios = desc.bornes.filter((b) => b.papel !== 'emenda' && !b.fios.length).length;
  const soltos = desc.fios.filter((f) => !f.borne).length;
  if (vazios && soltos) return `Ligue os fios antes de parafusar (${vazios} borne${vazios > 1 ? 's' : ''} vazio${vazios > 1 ? 's' : ''}).`;
  return null;
}

export { MODULOS, GERAL_ETIQUETA, QUADRO };
