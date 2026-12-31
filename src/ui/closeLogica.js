// Regras puras do close da montagem (etapas 7 e 8), sem DOM e sem three.js: ferramentas, inventario do
// catalogo (regras.json -> montagem.catalogo) com preco, descricao do que esta numa caixa ou no quadro
// (o 3D e a UI desenham isso), qual alvo o toque pegou, que acao o toque/segurar vira, medida do decape,
// encaixe no trilho, dica do proximo passo e etiquetas. A parte de DOM fica em closeUi.js; a cena em
// src/cena/montagem3d.js; o controlador em src/montagemClose.js.
import { QUADRO, GERAL_ETIQUETA, MODULOS, QUADRO_PADRAO, FUROS_BARRAMENTO, PASSO_TRILHO, VIAS_CONECTOR, ehBloco } from '../jogo/montagem.js';
import { BLOCOS_DERIVACAO, precoComponente, precoTrilho } from '../jogo/livre.js';
import { cabeNaCaixa, precoModulo, temTecla, temTomada } from '../jogo/conjuntos.js';
import { NOME_PONTO } from '../jogo/obra.js';
import { larguraComponente, nomeFuncao } from '../jogo/montagemVista.js';
import { dicaAlimentacao } from '../jogo/alimentacao.js';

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
  'interruptor-duplo': 'Interruptor duplo: 2 simples',
  'interruptor-tomada': 'Interruptor simples + tomada 10 A',
  'tomada-dupla': 'Tomada dupla 10 A',
  bocal: 'Bocal E27',
  plafon: 'Plafon E27',
  chuveiro: 'Chuveiro (conector)',
};

/** Rodada 27: abas da lista de modulos da caixa no Livre (sao muitos conjuntos para uma fila so). */
export const CATEGORIAS_CAIXA = Object.freeze([
  { id: 'tomadas', nome: 'Tomadas' },
  { id: 'interruptores', nome: 'Interruptores' },
  { id: 'int-tomada', nome: 'Interruptor + tomada' },
  { id: 'outros', nome: 'Luz e outros' },
  { id: 'emendas', nome: 'Emendas' },
]);
export const categoriaDoModulo = (modulo) => (temTomada(modulo) ? (temTecla(modulo) ? 'int-tomada' : 'tomadas') : temTecla(modulo) || modulo?.tipo === 'pulsador' ? 'interruptores' : 'outros');
/** Modulos do catalogo: [{ chave, modulo: { tipo, correnteA? }, nome, preco, precoTexto }]. No Livre, so os que cabem na caixa. */
export function inventarioModulos(regras, { livre = false, tipoCaixa = '4x2' } = {}) {
  const cat = regras.montagem.catalogo.modulos;
  const extra = livre ? regras.livre?.precos?.modulos ?? {} : {}; // rodada 16: modulos so do Livre
  const r = [];
  for (const tipo of Object.keys(MODULOS)) {
    const soLivre = livre && (extra[tipo] != null || temTomada({ tipo }) || temTecla({ tipo }));
    const c = cat[tipo] ?? (soLivre ? { nome: MODULOS[tipo].nome, preco: precoModulo({ tipo }, regras) } : null);
    if (!c || !cabeNaCaixa({ tipo }, tipoCaixa)) continue;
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
export const CATEGORIAS_QUADRO_LIVRE = Object.freeze([...CATEGORIAS_QUADRO, { id: 'barramento', nome: 'Barramento' }, { id: 'pente', nome: 'Pente (fase)' },
  // Rodada 32: derivar no quadro (bornes com ponte, repartidor, conector) e trilhos a mais.
  { id: 'derivar', nome: 'Derivar' }, { id: 'trilho', nome: 'Trilho' }, { id: 'organizar', nome: 'Organizar' }]);
const real2 = (v) => `R$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function inventarioQuadro(regras, { categoria = 'disjuntor', polos = 1, curva = 'C', penteFases = 1, pentePolos = 4 } = {}) {
  const cat = regras.montagem.catalogo.quadro;
  const correntes = (precos) => Object.keys(precos).map(Number).sort((a, b) => a - b);
  let r = [];
  if (categoria === 'barramento') {
    const P = regras.livre.precos.barramento;
    const fase = { chave: 'barramento-fase', irPara: 'pente', nome: 'Fase (pente)', preco: regras.livre.precos.pentePorPolo[penteFases], precoTexto: `${real2(regras.livre.precos.pentePorPolo[penteFases])}/polo` };
    // Rodada 26: o barramento de fase e o pente; o item leva para a aba dele (fases e polos).
    return [fase, ...['neutro', 'terra'].flatMap((tipo) => FUROS_BARRAMENTO.map((furos) => ({ chave: `barramento-${tipo}-${furos}`, barramento: { tipo, furos }, nome: `${tipo === 'neutro' ? 'Neutro (azul)' : 'Terra (verde)'} ${furos} furos`, preco: P[tipo][furos], precoTexto: real2(P[tipo][furos]) })))];
  }
  if (categoria === 'derivar') {
    const CURTO = { 'bornes:cinza:3': '3 bornes + ponte', 'bornes:cinza:5': '5 bornes + ponte', 'bornes:azul:3': '3 bornes azuis + ponte', 'bornes:azul:5': '5 bornes azuis + ponte', 'bornes:passagem:3': '3 bornes sem ponte', repartidor: 'Repartidor 1 → 6' };
    return [
      ...BLOCOS_DERIVACAO.map((b) => ({ chave: b.id, componente: { ...b.componente }, nome: CURTO[b.id] ?? b.nome, preco: precoComponente(b.componente, regras), largura: larguraComponente(b.componente) })),
      ...[...VIAS_CONECTOR].reverse().map((v) => ({ chave: `conector-${v}`, conector: v, nome: `Conector ${v} vias`, preco: regras.livre.precos.conector[v] })),
    ].map((i) => ({ ...i, precoTexto: real2(i.preco) }));
  }
  if (categoria === 'trilho') {
    return [false, true].map((curto) => ({ chave: `trilho-${curto ? 'curto' : 'inteiro'}`, trilho: { curto }, nome: curto ? 'Trilho curto (bornes)' : 'Trilho inteiro', preco: precoTrilho({ curto }, regras), precoTexto: real2(precoTrilho({ curto }, regras)) }));
  }
  if (categoria === 'organizar') {
    // Rodada 19: tampa cega (reserva de 1 modulo, vai no trilho como um disjuntor) e a canaleta (toque instala).
    const P = regras.livre.precos;
    return [
      { chave: 'cega', cega: true, componente: { tipo: 'cega' }, nome: 'Tampa cega (reserva)', preco: P.tampaCega, precoTexto: real2(P.tampaCega), largura: 1 },
      { chave: 'canaleta', canaleta: true, nome: 'Canaleta para quadro', preco: P.canaleta.preco, precoTexto: real2(P.canaleta.preco) },
    ];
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
  if (c.tipo === 'bornes') return `${c.pecas} bornes ${c.ponte ? 'com ponte' : 'sem ponte'}`;
  if (c.tipo === 'repartidor') return 'Repartidor';
  return 'DPS';
}

// ---------- alvo do toque ----------
// Prioridade por ferramenta (menor primeiro). Tipos de candidato: ponta (fio solto), fio (fio ligado, meio da curva),
// borne, parafuso, componente (retangulo na tela).
const PRIORIDADE = {
  mao: { borne: 0, alavanca: 1, ponta: 1, fio: 2, componente: 3, emenda: 4, pente: 4, barramento: 5, trilho: 7 },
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
    if (alvo.tipo === 'componente') return { tipo: 'aviso', texto: 'Arraste para mudar de lugar (os fios vão junto); solte fora do trilho para tirar.' };
    if (alvo.tipo === 'trilho') return { tipo: 'aviso', texto: 'Arraste o trilho para mudar de lugar (as peças e os fios vão junto).' };
    if (alvo.tipo === 'barramento' || alvo.tipo === 'pente') return { tipo: 'aviso', texto: `Arraste o ${alvo.tipo} para mudar de lugar (os fios ligados vão junto).` };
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
  if (ferramenta === 'mao' && alvo.tipo === 'barramento') return { tipo: 'arrastarBarramento', id: alvo.id };
  if (ferramenta === 'mao' && alvo.tipo === 'pente') return { tipo: 'arrastarPente', id: alvo.id };
  // Rodada 32: o trilho a mais e o conector do quadro tambem mudam de lugar.
  if (ferramenta === 'mao' && alvo.tipo === 'trilho') return { tipo: 'arrastarTrilho', id: alvo.id };
  if (ferramenta === 'mao' && alvo.tipo === 'emenda' && String(alvo.id).startsWith(`${QUADRO}/`)) return { tipo: 'arrastarConector', id: String(alvo.id).split('/')[1] };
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
  const porPos = new Map(centros.map((c) => [c.posicao, c]));
  let melhor = null;
  let dmin = raioPx;
  for (const { posicao: p } of centros) {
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

/** Rodada 32: centros onde este item encaixa: no trilho curto so bornes e repartidor. */
export const centrosPara = (centros, componente = null) => (ehBloco(componente) ? centros : centros.filter((c) => !c.curto));

/** Ocupacao do trilho [{ de, ate, componenteId }] tirando `excluir` (componente que esta sendo arrastado). Rodada 19: + tampas cegas. */
export function ocupacaoTrilho(trilho, excluir = null, cegas = []) {
  return [...trilho.filter((t) => t.componente.id !== excluir).map((t) => ({ de: t.posicao, ate: t.posicao + larguraComponente(t.componente), componenteId: t.componente.id })),
    ...(cegas ?? []).filter((c) => c.id !== excluir).map((c) => ({ de: c.posicao, ate: c.posicao + 1, componenteId: c.id }))];
}
/** O trilho tem buraco (espaco vazio entre pecas, ou antes da primeira)? "Organizar trilho" so faz sentido assim. */
export function trilhoComBuraco(desc) {
  const pecas = [...(desc.trilho ?? []).map((t) => ({ de: t.posicao, ate: t.posicao + t.largura })), ...(desc.cegas ?? []).map((c) => ({ de: c.posicao, ate: c.posicao + 1 }))].sort((a, b) => a.de - b.de);
  const fim = new Map(); // cada trilho (rodada 32) com o seu
  for (const p of pecas) {
    const n = Math.floor(p.de / PASSO_TRILHO);
    if (p.de > (fim.get(n) ?? n * PASSO_TRILHO)) return true;
    fim.set(n, p.ate);
  }
  return false;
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
      ?? (vias ? 'Emendas prontas ✓ — volte (Esc).' : !['octogonal', '20x20'].includes(desc.tipoCaixa) ? 'Caixa vazia: escolha a tomada ou o interruptor na barra de baixo (conector e fita: aba Emendas).' : 'Emenda só dentro de caixa: escolha um conector (ou a fita) na barra de baixo.');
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
export function dicaQuadro(desc, { ferramenta = 'mao', selecionado = null, alimentacao = null } = {}) {
  if (!desc.trilho.length) return 'Arraste um disjuntor (ou o DR) da barra de baixo até o trilho.';
  if (desc.barramentos && !desc.barramentos.length && !selecionado) return 'QDC vazio: em Barramento, escolha o de neutro (azul) e o de terra (verde) e toque no fundo do quadro.';
  if (desc.tampa) return 'Tampa fechada ✓ — volte (Esc) e conclua a etapa.';
  const r = dicaFios(desc, { ferramenta, selecionado }, () => null, 'na saída (embaixo) do disjuntor ou num furo da barra');
  if (r) return r;
  const fase = dicaAlimentacao(alimentacao); // rodada 26 (Livre): a fase ainda nao chega em todos os disjuntores
  if (fase) return fase;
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
  // Rodada 27: no conjunto, o nome dele (Interruptor paralelo + tomada...) em vez de so "Interruptor".
  const nome = desc.livre && desc.modulo && (temTecla(desc.modulo) || temTomada(desc.modulo)) ? `${NOME_CURTO_MODULO[desc.modulo.tipo] ?? MODULOS[desc.modulo.tipo].nome}${desc.modulo.correnteA ? ` ${desc.modulo.correnteA} A` : ''}` : null;
  return `${nome ?? NOME_PONTO[p?.tipo] ?? 'Caixa'} · caixa ${desc.tipoCaixa}`;
}

/** Botoes de acao do close conforme o lugar: [{ id, texto, ativo }]. */
export function botoesDoLugar(desc) {
  if (desc.onde === QUADRO) {
    // Rodada 16 (Livre): tirar o ultimo barramento / pente colocado (Ctrl+Z tambem desfaz).
    const pecas = desc.tampa ? [] : [...(desc.barramentos?.length ? [{ id: 'remover-barramento', texto: 'Tirar barramento', ativo: true }] : []), ...(desc.pentes?.length ? [{ id: 'remover-pente', texto: 'Tirar pente', ativo: true }] : []),
      ...(desc.emendas?.length ? [{ id: 'remover-emenda', texto: 'Tirar conector', ativo: true }] : []), ...(desc.trilhos?.some((t) => !t.fixo) ? [{ id: 'remover-trilho', texto: 'Tirar trilho', ativo: true }] : [])];
    // Rodada 19 (Livre): organizar o trilho (com buraco), pentear os fios (com fio ligado) e tirar a canaleta.
    const livre = desc.barramentos !== undefined && !desc.tampa;
    const org = livre ? [
      ...(trilhoComBuraco(desc) ? [{ id: 'organizar-trilho', texto: 'Organizar trilho', ativo: true }] : []),
      ...(desc.fios.some((f) => f.borne) ? [{ id: 'pentear', texto: desc.penteado ? 'Soltar fios' : 'Pentear fios', ativo: true }] : []),
      ...(desc.canaleta ? [{ id: 'remover-canaleta', texto: 'Tirar canaleta', ativo: true }] : []),
    ] : [];
    return [...org, ...pecas, { id: desc.tampa ? 'abrir-tampa' : 'fechar-tampa', texto: desc.tampa ? 'Abrir tampa' : 'Fechar tampa', ativo: desc.trilho.length > 0 }];
  }
  if (desc.padrao) return [];
  // Rodada 21 (Livre): puxar as emendas e as pontas para fora da caixa (bancada) ou guardar tudo de volta.
  const bancada = desc.livre && !desc.fixado && (desc.emendas?.length || desc.fios?.length) ? [desc.bancada ? { id: 'guardar-caixa', texto: 'Guardar na caixa', ativo: true } : { id: 'puxar-caixa', texto: 'Puxar para fora', ativo: true }] : [];
  const tirar = [...(desc.emendas?.length && !desc.fixado ? [{ id: 'remover-emenda', texto: 'Tirar emenda', ativo: true }] : []), ...bancada];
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
export function botoesRabicho(desc, { livre = false } = {}) {
  if (!livre || desc.fixado || desc.padrao || (desc.onde === QUADRO && desc.tampa)) return [];
  const tem = (desc.fios ?? []).some((k) => k.rabicho);
  // Rodada 19: "Rabicho" abre o seletor (bitola, cor e comprimento); o fio da barra deixou de mandar.
  return [{ id: 'rabicho', texto: desc.onde === QUADRO ? 'Rabicho/jumper…' : 'Rabicho…', ativo: true }, ...(tem ? [{ id: 'remover-rabicho', texto: 'Tirar rabicho', ativo: true }] : [])];
}

/**
 * Rodada 19: escolha inicial do seletor do rabicho. Com uma ponta na mao: a mesma bitola e cor do fio de onde a
 * derivacao sai (sugestao); senao a ultima escolha; senao o fio da barra (se for fio); senao 1,5 mm² preto.
 * bitolas: as do seletor (regras.livre.organizar.rabicho.bitolasMm2). Devolve { secaoMm2, cor, origem: 'ponta'|'ultima'|'barra'|'padrao', fioId? }.
 */
export function sugestaoRabicho(desc, { selecionado = null, ultima = null, fioDaBarra = null, bitolas = [1.5, 2.5, 4, 6, 10], cores = null } = {}) {
  const valida = (f) => f && bitolas.includes(Number(f.secaoMm2)) && (!cores || cores.includes(f.cor));
  const ponta = selecionado && (desc.fios ?? []).find((f) => f.id === selecionado);
  if (valida(ponta)) return { secaoMm2: Number(ponta.secaoMm2), cor: ponta.cor, origem: 'ponta', fioId: ponta.circuitoId };
  if (valida(ultima)) return { secaoMm2: Number(ultima.secaoMm2), cor: ultima.cor, origem: 'ultima' };
  if (valida(fioDaBarra)) return { secaoMm2: Number(fioDaBarra.secaoMm2), cor: fioDaBarra.cor, origem: 'barra' };
  return { secaoMm2: 1.5, cor: 'preto', origem: 'padrao' };
}

/**
 * Rodada 19 (celular): a barra de baixo do close mostra so a acao principal e "Mais" (o resto vai no "Mais").
 * Principal: a do proximo passo (parafusar, espelho, fechar tampa...) ou "Peças" quando ha inventario; null sem nada.
 */
const PRIORIDADE_ACAO = ['fixar', 'espelho', 'soltar-modulo', 'fechar-tampa', 'abrir-tampa', 'rabicho'];
export function acaoPrincipal(botoes = [], { temItens = false, pedeItens = false } = {}) {
  if (temItens && pedeItens) return { id: 'pecas', texto: 'Peças', ativo: true };
  for (const id of PRIORIDADE_ACAO) {
    const b = botoes.find((k) => k.id === id && k.ativo);
    if (b) return b;
  }
  if (temItens) return { id: 'pecas', texto: 'Peças', ativo: true };
  return botoes.find((k) => k.ativo) ?? null;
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
