// Etapas 7 (ligar modulos) e 8 (montar quadro): pontas de fio, bornes, ligacoes e a verificacao da montagem.
// Funcoes puras (sem three.js, sem DOM): todas devolvem estado novo (ou o mesmo, se nada mudou).
// Contrato: docs/MONTAGEM.md. Valores de obra, regras e precos: regras.json -> montagem.
//
// estado.montagem = {
//   caixas: { 'cx-<pontoId>': { modulo: null | { tipo, correnteA? }, ligacoes: [{ fio, borne, apertado }],
//                               decapados: { [fio]: mm }, fixado, espelho } },
//   quadro: { trilho: [{ posicao, componente }], ligacoes, decapados, etiquetas: { [componenteId]: circuitoId | 'geral' }, tampa },
// }
// Os fios (pontas) nao sao guardados: saem dos circuitos com fios puxados (etapa 6), em fiosDaObra.
import { idCaixa, proximoId, rotuloPonto } from './obra.js';
import { sincronizarComprimentos } from './circuitos.js';
import { distribuirCircuitos, fiosPuxados } from './fios.js';
import { distanciasAoQuadro } from './tracado.js';
import { nomeCircuito, nomePonto, num } from '../../motor/util.js';
import { MODULOS_CONJUNTOS, cabeNaCaixa, partesDoModulo, temTecla } from './conjuntos.js';

export const QUADRO = 'quadro'; // `onde` das pontas que chegam no quadro
export const GERAL_ETIQUETA = 'geral';
export const MAX_FIOS_POR_BORNE = 2;
/** Livre: etiquetas livres (nao ha circuitos da prancheta; a etiqueta e opcional). */
export const ETIQUETAS_LIVRE = Object.freeze(['LUZ', 'TUG', 'CHUV.', 'TUE', 'COZ.', 'AR']);

/** Trilho DIN e barramentos do quadro do banheiro (30 x 40 cm). O geral fica fora do trilho, ja ligado. */
export const QUADRO_PADRAO = Object.freeze({ modulosDin: 12, larguraModuloMm: 18, furosBarra: 8 });

/**
 * Rodada 16 (Livre): o padrao de entrada e um lugar como uma caixa ('padrao'), com 3 bornes fixos na caixa de medicao:
 * saida do disjuntor do padrao (F), neutro da concessionaria (N) e a haste de terra (PE). Nada liga sozinho.
 */
export const PADRAO_LUGAR = 'padrao';
export const BORNES_PADRAO = Object.freeze([
  { nome: 'F', rotulo: 'F', papel: 'fase', pos: { x: -14, y: 0 } },
  { nome: 'N', rotulo: 'N', papel: 'neutro', pos: { x: 2, y: 0 } },
  { nome: 'PE', rotulo: '⏚', papel: 'terra', pos: { x: 16, y: 0 } },
]);
/** Rodada 17: padrao 127/220 V bifasico (Cemig): disjuntor 2P com F1 (borne 'F', o mesmo do monofasico) e F2. */
export const BORNES_PADRAO_BI = Object.freeze([
  { nome: 'F', rotulo: 'F1', papel: 'fase', pos: { x: -16, y: 0 } },
  { nome: 'F2', rotulo: 'F2', papel: 'fase', pos: { x: -10, y: 0 } },
  { nome: 'N', rotulo: 'N', papel: 'neutro', pos: { x: 2, y: 0 } },
  { nome: 'PE', rotulo: '⏚', papel: 'terra', pos: { x: 16, y: 0 } },
]);
/** Fases do padrao de entrada do Livre (estado.livre.fornecimento: 'bi127' = 2; sem nada / 'mono127' / 'mono220' = 1). */
export const fasesDoPadrao = (estado) => (estado?.livre?.fornecimento === 'bi127' ? 2 : 1);

// Papel de cada borne (o que a verificacao espera nele):
// fase | neutro | terra (tomada, chuveiro, plafon), carga (centro do bocal: fase ou retorno),
// chave (bornes do interruptor: fase de um lado, retorno do outro).
// `pos`: sugestao de posicao (mm) no referencial do modulo: origem no centro da frente do modulo,
// x para a direita, y para cima (no teto: y aponta para o lado da porta), bornes atras (z = -20 mm).
export const MODULOS = Object.freeze({
  tomada: {
    nome: 'Tomada 2P+T',
    bornes: [
      { nome: 'F', rotulo: 'L', papel: 'fase', pos: { x: -9, y: -12 } },
      { nome: 'N', rotulo: 'N', papel: 'neutro', pos: { x: 9, y: -12 } },
      { nome: 'PE', rotulo: '⏚', papel: 'terra', pos: { x: 0, y: 14 } },
    ],
  },
  'interruptor-simples': {
    nome: 'Interruptor simples',
    bornes: [
      { nome: 'L', rotulo: 'L', papel: 'chave', pos: { x: 0, y: 12 } },
      { nome: 'R', rotulo: '↑', papel: 'chave', pos: { x: 0, y: -12 } },
    ],
  },
  'interruptor-paralelo': {
    nome: 'Interruptor paralelo',
    bornes: [
      { nome: 'C', rotulo: 'C', papel: 'chave', pos: { x: 0, y: 12 } },
      { nome: 'R1', rotulo: '1', papel: 'chave', pos: { x: -8, y: -12 } },
      { nome: 'R2', rotulo: '2', papel: 'chave', pos: { x: 8, y: -12 } },
    ],
  },
  // Rodada 16: intermediario (four-way): duas travessas. Posicao 1: A1-B1 e A2-B2; posicao 2: cruzado (A1-B2, A2-B1).
  'interruptor-intermediario': {
    nome: 'Interruptor intermediário',
    bornes: [
      { nome: 'A1', rotulo: 'A1', papel: 'chave', pos: { x: -8, y: 12 } },
      { nome: 'A2', rotulo: 'A2', papel: 'chave', pos: { x: 8, y: 12 } },
      { nome: 'B1', rotulo: 'B1', papel: 'chave', pos: { x: -8, y: -12 } },
      { nome: 'B2', rotulo: 'B2', papel: 'chave', pos: { x: 8, y: -12 } },
    ],
  },
  // Rodada 16: modulos combinados num espelho 4x2 (o jogador escolhe a combinacao no close da caixa).
  'tomada-dupla': {
    nome: 'Tomada dupla 2P+T',
    bornes: [
      { nome: 'F1', rotulo: 'L1', papel: 'fase', pos: { x: -9, y: 10 } }, { nome: 'N1', rotulo: 'N1', papel: 'neutro', pos: { x: 9, y: 10 } }, { nome: 'PE1', rotulo: '⏚1', papel: 'terra', pos: { x: 0, y: 22 } },
      { nome: 'F2', rotulo: 'L2', papel: 'fase', pos: { x: -9, y: -14 } }, { nome: 'N2', rotulo: 'N2', papel: 'neutro', pos: { x: 9, y: -14 } }, { nome: 'PE2', rotulo: '⏚2', papel: 'terra', pos: { x: 0, y: -24 } },
    ],
  },
  'interruptor-tomada': {
    nome: 'Interruptor + tomada',
    bornes: [
      { nome: 'L', rotulo: 'L', papel: 'chave', pos: { x: -8, y: 20 } }, { nome: 'R', rotulo: '↑', papel: 'chave', pos: { x: 8, y: 20 } },
      { nome: 'F', rotulo: 'F', papel: 'fase', pos: { x: -9, y: -10 } }, { nome: 'N', rotulo: 'N', papel: 'neutro', pos: { x: 9, y: -10 } }, { nome: 'PE', rotulo: '⏚', papel: 'terra', pos: { x: 0, y: -22 } },
    ],
  },
  'interruptor-duplo': {
    nome: 'Interruptor duplo (2 teclas)',
    bornes: [
      { nome: 'L1', rotulo: 'L1', papel: 'chave', pos: { x: -8, y: 18 } }, { nome: 'R1', rotulo: '↑1', papel: 'chave', pos: { x: 8, y: 18 } },
      { nome: 'L2', rotulo: 'L2', papel: 'chave', pos: { x: -8, y: -18 } }, { nome: 'R2', rotulo: '↑2', papel: 'chave', pos: { x: 8, y: -18 } },
    ],
  },
  cego: { nome: 'Módulo cego (espelho cego)', bornes: [] },
  // Rodada 16: campainha. Pulsador (fecha L-R so enquanto aperta) e a cigarra (carga entre F e N, toca com tensao).
  pulsador: {
    nome: 'Botão de campainha (pulsador)',
    bornes: [{ nome: 'L', rotulo: 'L', papel: 'chave', pos: { x: 0, y: 12 } }, { nome: 'R', rotulo: '↑', papel: 'chave', pos: { x: 0, y: -12 } }],
  },
  campainha: {
    nome: 'Campainha (cigarra)',
    bornes: [{ nome: 'F', rotulo: 'F', papel: 'carga', pos: { x: -9, y: 0 } }, { nome: 'N', rotulo: 'N', papel: 'neutro', pos: { x: 9, y: 0 } }],
  },
  bocal: {
    nome: 'Bocal E27',
    bornes: [
      { nome: 'F', rotulo: 'centro', papel: 'carga', pos: { x: -10, y: 0 } },
      { nome: 'N', rotulo: 'rosca', papel: 'neutro', pos: { x: 10, y: 0 } },
    ],
  },
  plafon: {
    nome: 'Plafon',
    bornes: [
      { nome: 'F', rotulo: 'centro', papel: 'carga', pos: { x: -12, y: 0 } },
      { nome: 'N', rotulo: 'rosca', papel: 'neutro', pos: { x: 12, y: 0 } },
      { nome: 'PE', rotulo: '⏚', papel: 'terra', pos: { x: 0, y: 18 } },
    ],
  },
  chuveiro: {
    nome: 'Chuveiro',
    bornes: [
      { nome: 'F', rotulo: 'F', papel: 'fase', pos: { x: -15, y: 0 } },
      { nome: 'N', rotulo: 'N/F', papel: 'neutro', pos: { x: 15, y: 0 } },
      { nome: 'PE', rotulo: '⏚', papel: 'terra', pos: { x: 0, y: 20 } },
    ],
  },
  // Rodada 27: conjuntos de teclas e tomadas no 4x2 e no 4x4 (receitas em conjuntos.js).
  ...MODULOS_CONJUNTOS,
});
/** Rodada 16: modulos que so existem no Livre (a Obra guiada e o catalogo da montagem nao mudam). */
export const MODULOS_SO_LIVRE = Object.freeze(new Set(['interruptor-intermediario', 'tomada-dupla', 'interruptor-tomada', 'interruptor-duplo', 'cego', 'pulsador', 'campainha', ...Object.keys(MODULOS_CONJUNTOS)]));
export const TIPOS_MODULO = Object.freeze(Object.keys(MODULOS).filter((t) => !MODULOS_SO_LIVRE.has(t)));
const CORRENTES_TOMADA = [10, 20];
const COM_ESPELHO = new Set(['tomada', 'interruptor-simples', 'interruptor-paralelo', 'interruptor-intermediario', 'tomada-dupla', 'interruptor-tomada', 'interruptor-duplo', 'cego', 'pulsador', 'campainha', 'chuveiro', ...Object.keys(MODULOS_CONJUNTOS)]);
export const temEspelho = (tipoModulo) => COM_ESPELHO.has(tipoModulo);

// Componentes do trilho. largura em modulos DIN (18 mm).
export const TIPOS_COMPONENTE = Object.freeze({
  disjuntor: { nome: 'Disjuntor', largura: (c) => c.polos },
  dr: { nome: 'DR', largura: () => 2 },
  idr: { nome: 'Disjuntor DR (DDR)', largura: () => 2 },
  dps: { nome: 'DPS', largura: () => 1 },
  // Rodada 32: blocos de derivacao no trilho (so no Livre). Nao protegem nem desligam nada: so juntam fios.
  bornes: { nome: 'Bornes', largura: (c) => MODULOS_DOS_BORNES[c.pecas] ?? 2 },
  repartidor: { nome: 'Repartidor', largura: () => 2 },
});
// ---------- rodada 32: blocos de derivacao (bornes de passagem com ponte e repartidor) ----------
/** Bornes de 10 mm de largura, ja com a tampa e o poste de fixacao: pecas -> modulos DIN ocupados. */
export const MODULOS_DOS_BORNES = Object.freeze({ 3: 2, 5: 3 });
export const LARGURA_BORNE_MM = 10;
/** Pontos de aperto do bloco ficam a esta distancia do meio do trilho (mm). */
export const Y_PONTO_BLOCO_MM = 24;
export const SAIDAS_REPARTIDOR = 6;
export const CORES_BORNE = Object.freeze(['cinza', 'azul']);
export const ehBloco = (c) => c?.tipo === 'bornes' || c?.tipo === 'repartidor';
/** Grupos de pontos ligados por dentro do bloco (nomes locais): com ponte, um so; sem ponte, cada borne liga cima com baixo. */
export function gruposDoBloco(c) {
  if (c.tipo === 'repartidor') return [['e', ...Array.from({ length: SAIDAS_REPARTIDOR }, (_, k) => `s${k + 1}`)]];
  const pares = Array.from({ length: c.pecas }, (_, k) => [`c${k + 1}`, `b${k + 1}`]);
  return c.ponte ? [pares.flat()] : pares;
}
/** Pontos do bloco: [{ nome, rotulo, x, y }] em mm (x a partir da esquerda do bloco, y a partir do meio do trilho). */
export function pontosDoBloco(c) {
  const y = Y_PONTO_BLOCO_MM;
  if (c.tipo === 'repartidor') {
    // Entrada no meio de cima; duas saidas ao lado dela e quatro embaixo.
    return [{ nome: 'e', rotulo: 'entrada', x: 18, y }, { nome: 's1', rotulo: 'S1', x: 6, y }, { nome: 's2', rotulo: 'S2', x: 30, y },
      ...[0, 1, 2, 3].map((k) => ({ nome: `s${k + 3}`, rotulo: `S${k + 3}`, x: 4.5 + k * 9, y: -y }))];
  }
  const r = [];
  for (let k = 1; k <= c.pecas; k++) r.push({ nome: `c${k}`, rotulo: `${k}▲`, x: (k - 0.5) * LARGURA_BORNE_MM, y }, { nome: `b${k}`, rotulo: `${k}▼`, x: (k - 0.5) * LARGURA_BORNE_MM, y: -y });
  return r;
}
const CURVAS = ['B', 'C'];

// ---------- helpers de estado ----------
export function criarMontagem() {
  return { caixas: {}, quadro: { trilho: [], ligacoes: [], decapados: {}, etiquetas: {}, tampa: false } };
}
const caixaVazia = () => ({ modulo: null, ligacoes: [], decapados: {}, fixado: false, espelho: false });
export const montagemDe = (estado) => estado.montagem ?? criarMontagem();
const caixaDe = (estado, cx) => montagemDe(estado).caixas[cx] ?? caixaVazia();
const comCaixa = (estado, cx, fn) => {
  const m = montagemDe(estado);
  return { ...estado, montagem: { ...m, caixas: { ...m.caixas, [cx]: fn(caixaDe(estado, cx)) } } };
};
const comQuadro = (estado, fn) => {
  const m = montagemDe(estado);
  return { ...estado, montagem: { ...m, quadro: fn(m.quadro) } };
};
/** Lugar (QUADRO ou id da caixa) de um fio pelo id: '<circuito>:<funcao>:<i>@<onde>'. */
// Rabicho (rodada 13): as duas pontas ficam no mesmo lugar e levam '#1' / '#2' no fim ('F5@cx-p3#1').
export const ondeDoFio = (fio) => String(fio).split('@')[1]?.split('#')[0] ?? null;
/** Lugar de um borne pelo id: 'mod:<caixa>:<nome>' -> caixa; 'dj:...' e 'barra-...' -> quadro. */
export function ondeDoBorne(borne) {
  const b = String(borne);
  if (b.startsWith('mod:') || b.startsWith('em:')) return b.split(':')[1] ?? null;
  if (b.startsWith('dj:') || b.startsWith('barra-')) return QUADRO;
  return null;
}
const localDe = (estado, onde) => (onde === QUADRO ? montagemDe(estado).quadro : caixaDe(estado, onde));
const comLocal = (estado, onde, fn) => (onde === QUADRO ? comQuadro(estado, fn) : comCaixa(estado, onde, fn));

// ---------- fios (pontas) ----------
/**
 * Pontas de fio dos circuitos com fios puxados (etapa 6):
 * [{ id, circuitoId, funcao, indice, cor, secaoMm2, onde: 'quadro' | 'cx-<pontoId>', pontoId }].
 * id: '<circuitoId>:<funcao>:<indice>@<onde>', indice = ordem do condutor entre os da MESMA funcao (0, 1...).
 * Todo condutor tem ponta na caixa de cada ponto do circuito; no quadro, todos menos o retorno
 * (o retorno so vai do interruptor a luz). As caixas de passagem de outros circuitos nao tem ponta.
 */
export function fiosDaObra(estado, fase) {
  if (estado.modo === 'livre') return pontasLivres(estado);
  const inst = estado.instalacao;
  const dist = distanciasAoQuadro(estado, fase);
  const caixas = new Set((inst.caixas || []).map((c) => c.id));
  const r = [];
  for (const c of inst.circuitos) {
    if (!fiosPuxados(estado, fase, c.id, dist)) continue;
    const pontos = inst.pontos.filter((p) => p.circuitoId === c.id && caixas.has(idCaixa(p.id)));
    const cont = {};
    for (const k of c.condutores || []) {
      const indice = (cont[k.funcao] = (cont[k.funcao] ?? -1) + 1);
      const lugares = [...(k.funcao === 'retorno' ? [] : [{ onde: QUADRO, pontoId: null }]), ...pontos.map((p) => ({ onde: idCaixa(p.id), pontoId: p.id }))];
      for (const { onde, pontoId } of lugares) {
        r.push({ id: `${c.id}:${k.funcao}:${indice}@${onde}`, circuitoId: c.id, funcao: k.funcao, indice, cor: k.cor, secaoMm2: k.secaoMm2, onde, pontoId });
      }
    }
  }
  return r;
}

// Modo Livre (docs/LIVRE.md): cada fio de estado.livre.fios tem uma ponta em cada lado ('F1@quadro', 'F1@cx-p3').
// A funcao sai da cor (azul-claro = neutro, verde-amarelo/verde = terra, o resto = fase); o "circuito" e o fio.
export const funcaoDaCor = (cor) => (cor === 'azul-claro' ? 'neutro' : cor === 'verde-amarelo' || cor === 'verde' ? 'terra' : 'fase');
function pontasLivres(estado) {
  const r = [];
  for (const f of estado.livre?.fios ?? []) {
    if (f.rabicho) {
      // Rabicho (rodada 13): pedaco curto com as duas pontas soltas na mesma caixa (ou no quadro).
      const onde = f.de;
      for (const n of [1, 2]) r.push({ id: `${f.id}@${onde}#${n}`, fioId: f.id, circuitoId: f.id, funcao: funcaoDaCor(f.cor), indice: 0, cor: f.cor, secaoMm2: f.secaoMm2, onde, pontoId: onde === QUADRO ? null : String(onde).slice(3), rabicho: true, comprimentoCm: f.comprimentoCm });
      continue;
    }
    for (const onde of [f.de, f.ate]) {
      // Rodada 16: a ponta no padrao de entrada e ligada a mao no close do padrao (bornes F, N e PE).
      r.push({ id: `${f.id}@${onde}`, fioId: f.id, circuitoId: f.id, funcao: funcaoDaCor(f.cor), indice: 0, cor: f.cor, secaoMm2: f.secaoMm2, onde, pontoId: onde === QUADRO ? null : String(onde).slice(3) });
    }
  }
  return r;
}

/** Pontas de um lugar ('quadro' ou id da caixa). */
export const fiosEm = (estado, fase, onde, pontas = fiosDaObra(estado, fase)) => pontas.filter((p) => p.onde === onde);

/** Caixas com pontas de fio (as que a etapa 7 precisa montar), na ordem dos pontos. */
export function caixasComFios(estado, fase, pontas = fiosDaObra(estado, fase)) {
  // Livre: toda caixa aparece (o modulo ja vem colocado; a caixa de passagem tambem e um lugar).
  if (estado.modo === 'livre') return (estado.instalacao.caixas || []).map((c) => c.id);
  const com = new Set(pontas.map((p) => p.onde));
  return estado.instalacao.pontos.map((p) => idCaixa(p.id)).filter((cx) => com.has(cx));
}

// ---------- bornes ----------
/** Bornes do modulo da caixa: [{ id: 'mod:<caixa>:<nome>', nome, rotulo, papel, pos }] (vazio sem modulo). */
export function bornesDaCaixa(estado, cx) {
  if (cx === PADRAO_LUGAR) return (fasesDoPadrao(estado) === 2 ? BORNES_PADRAO_BI : BORNES_PADRAO).map((b) => ({ id: `mod:${cx}:${b.nome}`, nome: b.nome, rotulo: b.rotulo, papel: b.papel, pos: { ...b.pos } }));
  const mod = caixaDe(estado, cx).modulo;
  if (!mod) return [];
  return MODULOS[mod.tipo].bornes.map((b) => ({ id: `mod:${cx}:${b.nome}`, nome: b.nome, rotulo: b.rotulo, papel: b.papel, pos: { ...b.pos } }));
}

/**
 * Menor numero de modulos DIN que os circuitos da prancheta ocupam no trilho: 1 por disjuntor (2 no circuito
 * com DR proprio, que vira DDR 1P+N) e 2 do DR geral, se algum circuito usa. O trilho tem QUADRO_PADRAO.modulosDin.
 */
export function modulosMinimosNoTrilho(instalacao) {
  const cs = instalacao.circuitos || [];
  return cs.reduce((s, c) => s + (c.temDR === true && !c.drGeral ? 2 : 1), 0) + (cs.some((c) => c.temDR === true && c.drGeral) ? 2 : 0);
}

const ordenarTrilho = (trilho) => [...trilho].sort((a, b) => a.posicao - b.posicao);
const larguraDe = (c) => TIPOS_COMPONENTE[c.tipo].largura(c);

// ---------- rodada 32: mais de um trilho no quadro ----------
// A posicao diz o trilho e o modulo: trilho n, modulo k = n * PASSO_TRILHO + k. O trilho de fabrica e o 0 (as posicoes
// dos saves de antes nao mudam). Os outros ficam em quadro.trilhos = [{ id: 'DIN1', n: 1.., x, y, modulos, curto?, fixo? }]:
// x = ponta esquerda e y = meio do trilho (mm, referencial do quadro). curto: so para bornes; fixo: veio com o quadro.
export const PASSO_TRILHO = 100;
/** Trilhos do quadro: [{ id, n, x, y, modulos, curto, fixo }] (o 0 primeiro). */
export function trilhosDoQuadro(q) {
  return [{ id: 'DIN0', n: 0, x: 0, y: 0, modulos: q?.modulosDin ?? QUADRO_PADRAO.modulosDin, curto: false, fixo: true },
    ...(q?.trilhos ?? []).map((t) => ({ ...t, curto: !!t.curto, fixo: !!t.fixo }))];
}
/** Trilho de uma posicao (ou null). */
export const trilhoDaPosicao = (q, posicao) => (posicao < 0 ? trilhosDoQuadro(q)[0] : trilhosDoQuadro(q).find((t) => t.n === Math.floor(posicao / PASSO_TRILHO)) ?? null);
/** Canto esquerdo (x) e meio (y) da posicao, em mm no referencial do quadro. */
export function xyDaPosicao(q, posicao) {
  const t = trilhoDaPosicao(q, posicao);
  const k = posicao < 0 ? posicao : posicao % PASSO_TRILHO;
  return { x: (t?.x ?? 0) + k * QUADRO_PADRAO.larguraModuloMm, y: t?.y ?? 0 };
}
/** A peca de `largura` modulos cabe inteira no trilho a partir de `posicao`? (trilho curto: so bornes e repartidor). */
export function cabeNoTrilho(q, posicao, largura, bloco = false) {
  if (!Number.isInteger(posicao) || posicao < 0) return false;
  const t = trilhoDaPosicao(q, posicao);
  return !!t && (!t.curto || bloco) && (posicao % PASSO_TRILHO) + largura <= t.modulos;
}
/** Todas as posicoes (modulos) dos trilhos, na ordem. */
export const posicoesDoTrilho = (q) => trilhosDoQuadro(q).flatMap((t) => Array.from({ length: t.modulos }, (_, k) => t.n * PASSO_TRILHO + k));

/**
 * Referencial do quadro (mm): origem na ponta esquerda do trilho DIN, x para a direita, y para cima, no plano
 * da frente dos componentes. Componente na posicao p ocupa x de p*18 a (p+largura)*18; bornes de entrada
 * (in) em y = +40, de saida (out) em y = -40; polo k (1, 2) em x = (p + k - 0,5) * 18. O geral (ja ligado)
 * fica em x de -42 a -6. Barra de neutro (azul) em y = -110 e de terra (verde) em y = -140, furo n em x = 15 + (n-1)*14.
 */
export const GEOMETRIA_QUADRO = Object.freeze({
  larguraModuloMm: QUADRO_PADRAO.larguraModuloMm,
  yEntradaMm: 40,
  ySaidaMm: -40,
  geral: { x1Mm: -42, x2Mm: -6, polos: 2 },
  barraNeutro: { yMm: -110 },
  barraTerra: { yMm: -140 },
  furo: (n) => 15 + (n - 1) * 14,
});

function bornesDoComponente(t, q) {
  const c = t.componente;
  const L = GEOMETRIA_QUADRO.larguraModuloMm;
  const p0 = xyDaPosicao(q, t.posicao);
  // Bloco (rodada 32): 1 fio por ponto.
  if (ehBloco(c)) return pontosDoBloco(c).map((k) => ({ id: `dj:${c.id}:${k.nome}`, componenteId: c.id, lado: 'ponto', rotulo: k.rotulo, capacidade: 1, pos: { x: p0.x + k.x, y: p0.y + k.y } }));
  const x = (polo) => p0.x + (polo - 0.5) * L;
  const b = (sufixo, lado, polo, y) => ({ id: `dj:${c.id}:${sufixo}`, componenteId: c.id, lado, polo, pos: { x: x(polo), y: p0.y + y } });
  if (c.tipo === 'dps') return [b('in', 'entrada', 1, GEOMETRIA_QUADRO.yEntradaMm), b('pe', 'terra', 1, GEOMETRIA_QUADRO.ySaidaMm)];
  const polos = c.tipo === 'disjuntor' ? c.polos : 2;
  if (polos === 1) return [b('in', 'entrada', 1, GEOMETRIA_QUADRO.yEntradaMm), b('out', 'saida', 1, GEOMETRIA_QUADRO.ySaidaMm)];
  const r = [];
  for (let k = 1; k <= polos; k++) r.push(b(`in:${k}`, 'entrada', k, GEOMETRIA_QUADRO.yEntradaMm));
  for (let k = 1; k <= polos; k++) r.push(b(`out:${k}`, 'saida', k, GEOMETRIA_QUADRO.ySaidaMm));
  return r;
}

/**
 * Bornes do quadro: dos componentes do trilho (ordem do trilho) e dos dois barramentos.
 * [{ id, componenteId?, lado: 'entrada'|'saida'|'terra'|'barra', polo?, barra?: 'terra'|'neutro', furo?, pos }].
 */
export function bornesDoQuadro(estado) {
  const r = [];
  const q = montagemDe(estado).quadro;
  for (const t of ordenarTrilho(q.trilho)) r.push(...bornesDoComponente(t, q));
  if (estado.modo === 'livre') {
    // Rodada 16: o QDC vem vazio; os barramentos sao pecas avulsas que o jogador prende no fundo (posicao livre).
    for (const b of q.barramentos ?? []) r.push(...bornesDoBarramento(b));
    r.push(...bornesDasEmendas(estado, QUADRO)); // rodada 32: conectores dentro do quadro
    return r;
  }
  for (const barra of ['neutro', 'terra']) {
    const y = barra === 'neutro' ? GEOMETRIA_QUADRO.barraNeutro.yMm : GEOMETRIA_QUADRO.barraTerra.yMm;
    for (let n = 1; n <= QUADRO_PADRAO.furosBarra; n++) r.push({ id: `barra-${barra}:${n}`, lado: 'barra', barra, furo: n, pos: { x: GEOMETRIA_QUADRO.furo(n), y } });
  }
  return r;
}

// ---------- rodada 16 (Livre): barramentos avulsos e pente ----------
/** Passo entre furos do barramento (mm) e onde fica o furo n: pos = centro da fileira de furos (mm, referencial do quadro). */
export const PASSO_FURO_MM = 14;
export const FUROS_BARRAMENTO = Object.freeze([8, 12, 16]); // rodada 32: 16 (muitos neutros no mesmo DR)
export const xFuro = (b, n) => b.pos.x + (n - (b.furos + 1) / 2) * PASSO_FURO_MM;
/** Bornes do barramento B: 'barra-<tipo>-<id>:<n>' (a cor so diz o que ele deveria ser; quem decide e o que se liga). */
export function bornesDoBarramento(b) {
  const r = [];
  for (let n = 1; n <= b.furos; n++) r.push({ id: `barra-${b.tipo}-${b.id}:${n}`, lado: 'barra', barra: b.tipo, barramentoId: b.id, furo: n, pos: { x: xFuro(b, n), y: b.pos.y } });
  return r;
}
/** Id do barramento de um borne ('barra-neutro-B1:3' -> 'B1'), ou null. */
export const barramentoDoBorne = (borne) => String(borne).match(/^barra-(?:neutro|terra)-([^:]+):/)?.[1] ?? null;
export const POLOS_PENTE = Object.freeze({ min: 2, max: 12 });
/**
 * Pinos do pente { id, fases: 1|2, polos, posicao } no trilho: um por modulo DIN coberto, no borne de ENTRADA do
 * componente daquele modulo. Pente bifasico: os pinos alternam a barra (0, 1, 0, 1...). [{ modulo, barra, borne|null }].
 */
export function pinosDoPente(trilho, pente) {
  const r = [];
  for (let k = 0; k < pente.polos; k++) {
    const mod = pente.posicao + k;
    const t = trilho.find((x) => mod >= x.posicao && mod < x.posicao + larguraDe(x.componente));
    let borne = null;
    if (t) {
      const c = t.componente;
      const polo = mod - t.posicao + 1;
      const umPolo = c.tipo === 'dps' || (c.tipo === 'disjuntor' && c.polos === 1);
      borne = ehBloco(c) ? null : umPolo ? (polo === 1 ? `dj:${c.id}:in` : null) : `dj:${c.id}:in:${polo}`;
    }
    r.push({ modulo: mod, barra: pente.fases === 2 ? k % 2 : 0, borne });
  }
  return r;
}
/** Bornes com pino de pente: Map borne -> { penteId, barra }. */
export function bornesSobPente(estado) {
  const q = montagemDe(estado).quadro;
  const r = new Map();
  for (const p of q.pentes ?? []) for (const pino of pinosDoPente(q.trilho, p)) if (pino.borne) r.set(pino.borne, { penteId: p.id, barra: pino.barra });
  return r;
}
/** Quantos fios cabem no borne: o pino do pente ocupa um lugar (rodada 16). */
export function capacidadeDoBorne(estado, borne) {
  if (estado.modo !== 'livre') return MAX_FIOS_POR_BORNE;
  if (blocoDoBorne(estado, borne)) return 1;
  return MAX_FIOS_POR_BORNE - (bornesSobPente(estado).has(borne) ? 1 : 0);
}
/** Rodada 32: o bloco (bornes ou repartidor) dono do borne do quadro, ou null. */
export function blocoDoBorne(estado, borne) {
  const id = String(borne).startsWith('dj:') ? String(borne).split(':')[1] : null;
  const c = id && montagemDe(estado).quadro.trilho.find((t) => t.componente.id === id)?.componente;
  return c && ehBloco(c) ? c : null;
}

const soEmendas = (ligs) => ligs.filter((l) => String(l.borne).startsWith('em:')); // trocar o modulo nao mexe nas emendas
// ---------- emendas (rodada 12): conector de alavanca e emenda torcida com fita, so dentro de caixa ----------
// estado.montagem.caixas[cx].emendas = [{ id: 'EM1', tipo: 'conector', vias: 2|3|5 } | { id, tipo: 'torcida', torcaoS, fitaS }].
// Cada via e um borne 'em:<caixa>:<emenda>:<n>' (1 fio por via). Conector: apertar(via) = fechar a alavanca.
// Torcida: ate 3 pontas; torcerEmenda (segurar) junta as pontas, passarFita (segurar) isola. A rede (livre.js) poe
// todas as vias da emenda no mesmo no.
export const VIAS_CONECTOR = Object.freeze([2, 3, 5]);
export const MAX_PONTAS_TORCIDA = 3;
export const MAX_EMENDAS_CAIXA = 6;
/** Rodada 32: a caixa de passagem 20x20 leva mais emendas. */
export const maxEmendasDaCaixa = (tipo) => (tipo === '20x20' ? 12 : MAX_EMENDAS_CAIXA);
export const emendasDe = (estado, cx) => localDe(estado, cx).emendas ?? []; // rodada 32: cx tambem pode ser 'quadro'
export const viasDaEmenda = (em) => (em.tipo === 'conector' ? em.vias : MAX_PONTAS_TORCIDA);
export const emendaDoBorne = (borne) => (String(borne).startsWith('em:') ? String(borne).split(':')[2] ?? null : null);
const proximoIdEmenda = (lista) => `EM${lista.reduce((m, e) => Math.max(m, Number(String(e.id).slice(2)) || 0), 0) + 1}`;

/** Vias das emendas da caixa: [{ id: 'em:<cx>:<emenda>:<n>', nome: '<emenda>:<n>', via, emenda, tipoEmenda, rotulo, papel: 'emenda' }]. */
export function bornesDasEmendas(estado, cx) {
  const r = [];
  for (const em of emendasDe(estado, cx)) {
    for (let n = 1; n <= viasDaEmenda(em); n++) r.push({ id: `em:${cx}:${em.id}:${n}`, nome: `${em.id}:${n}`, via: n, emenda: em.id, tipoEmenda: em.tipo, rotulo: em.tipo === 'conector' ? String(n) : '', papel: 'emenda', pos: { x: 0, y: 0 } });
  }
  return r;
}
/** Rodada 32: o conector aparece maior dentro do quadro (so a vista: as vias ficam a ~10 mm, boas para o dedo). */
export const ESCALA_CONECTOR_QUADRO = 1.6;
export const MAX_CONECTORES_QUADRO = 12;
/** Todos os bornes do lugar: quadro, ou modulo + vias das emendas da caixa. */
export const bornesDoLugar = (estado, onde) => (onde === QUADRO ? bornesDoQuadro(estado) : [...bornesDaCaixa(estado, onde), ...bornesDasEmendas(estado, onde)]);

/** Solta uma emenda dentro da caixa (qualquer caixa, com ou sem modulo). tipo: 'conector' (vias 2, 3, 5) | 'torcida'. */
export function colocarEmenda(estado, cx, tipo, vias = 3) {
  const caixa = (estado.instalacao.caixas || []).find((c) => c.id === cx);
  if (!caixa) return estado;
  const lista = emendasDe(estado, cx);
  if (lista.length >= maxEmendasDaCaixa(caixa.tipo)) return estado;
  let em;
  if (tipo === 'conector' && VIAS_CONECTOR.includes(Number(vias))) em = { id: proximoIdEmenda(lista), tipo, vias: Number(vias) };
  else if (tipo === 'torcida') em = { id: proximoIdEmenda(lista), tipo, torcaoS: 0, fitaS: 0 };
  else return estado;
  return comCaixa(estado, cx, (c) => ({ ...c, emendas: [...(c.emendas ?? []), em] }));
}
/** Tira a emenda (os fios dela ficam soltos). */
export function removerEmenda(estado, cx, id) {
  if (!emendasDe(estado, cx).some((e) => e.id === id)) return estado;
  return comLocal(estado, cx, (c) => ({ ...c, emendas: c.emendas.filter((e) => e.id !== id), ligacoes: c.ligacoes.filter((l) => emendaDoBorne(l.borne) !== id) }));
}
const comEmenda = (estado, cx, id, fn) => comCaixa(estado, cx, (c) => ({ ...c, emendas: (c.emendas ?? []).map((e) => (e.id === id ? fn(e) : e)) }));
const pontasNaEmenda = (estado, cx, id) => caixaDe(estado, cx).ligacoes.filter((l) => emendaDoBorne(l.borne) === id);

/** Torce as pontas da emenda (segurou `segundos`): precisa de 2 ou 3 pontas. As ligacoes ficam "apertadas". */
export function torcerEmenda(estado, cx, id, segundos) {
  const em = emendasDe(estado, cx).find((e) => e.id === id);
  const s = Math.round(Math.max(0, Number(segundos) || 0) * 10) / 10;
  if (!em || em.tipo !== 'torcida' || em.torcaoS > 0 || s <= 0 || pontasNaEmenda(estado, cx, id).length < 2) return estado;
  const e1 = comEmenda(estado, cx, id, (e) => ({ ...e, torcaoS: s }));
  return comCaixa(e1, cx, (c) => ({ ...c, ligacoes: c.ligacoes.map((l) => (emendaDoBorne(l.borne) === id ? { ...l, apertado: true } : l)) }));
}
/** Passa a fita isolante na emenda torcida (segurou `segundos`; soma com a fita que ja tinha). */
export function passarFita(estado, cx, id, segundos) {
  const em = emendasDe(estado, cx).find((e) => e.id === id);
  const s = Math.max(0, Number(segundos) || 0);
  if (!em || em.tipo !== 'torcida' || !(em.torcaoS > 0) || s <= 0) return estado;
  return comEmenda(estado, cx, id, (e) => ({ ...e, fitaS: Math.round(Math.min(5, (e.fitaS || 0) + s) * 10) / 10 }));
}

/**
 * Rodada 21: puxar as emendas para fora da caixa (bancada) ou guardar de volta. So a posicao de exibicao (o 3D e o
 * close): as ligacoes, as vias e as alavancas nao mudam. Sem o campo, vale o automatico (bancada.js).
 */
export function puxarParaFora(estado, cx) {
  if (!(estado.instalacao.caixas || []).some((c) => c.id === cx) || caixaDe(estado, cx).bancada === true) return estado;
  return comCaixa(estado, cx, (c) => ({ ...c, bancada: true }));
}
export function guardarNaCaixa(estado, cx) {
  if (!(estado.instalacao.caixas || []).some((c) => c.id === cx) || caixaDe(estado, cx).bancada === false) return estado;
  return comCaixa(estado, cx, (c) => ({ ...c, bancada: false }));
}

/**
 * Volume ocupado na caixa (regra simples, regras.montagem.emendas.caixaCheia): 1 por ponta de fio, conector conforme
 * as vias, modulo = volumeModulo. { usado, limite, cheia }.
 */
export function ocupacaoCaixa(estado, fase, cx, regras) {
  const cfg = regras.montagem.emendas.caixaCheia;
  const tipo = (estado.instalacao.caixas || []).find((c) => c.id === cx)?.tipo ?? '4x2';
  const c = caixaDe(estado, cx);
  const pontas = fiosEm(estado, fase, cx).length;
  const conectores = (c.emendas ?? []).reduce((s, e) => s + (e.tipo === 'conector' ? cfg.volumeConector[String(e.vias)] ?? 1 : 0), 0);
  const usado = pontas + conectores + (c.modulo ? cfg.volumeModulo : 0);
  const limite = cfg.limite[tipo] ?? cfg.limite['4x2'];
  return { usado, limite, cheia: usado > limite, pontas, conectores };
}

function borneExiste(estado, borne) {
  const onde = ondeDoBorne(borne);
  if (!onde) return false;
  return bornesDoLugar(estado, onde).some((b) => b.id === borne);
}

/** Posicao sugerida (mm) do borne no referencial do modulo ou do quadro (ver MODULOS e GEOMETRIA_QUADRO), ou null. */
export function posicaoBorne(estado, borne) {
  const onde = ondeDoBorne(borne);
  const lista = onde ? bornesDoLugar(estado, onde) : [];
  return lista.find((b) => b.id === borne)?.pos ?? null;
}

// ---------- etapa 7: modulos ----------
/** Contatos de cada tecla do modulo: [[ [ids dos bornes do polo 1], [do polo 2]? ], ...] (pulsador: uma tecla so). */
function contatosDoModulo(modulo, bornes) {
  const id = (nome) => bornes.find((b) => b.nome === nome)?.id;
  if (!temTecla(modulo)) return [[bornes.filter((b) => b.papel === 'chave').map((b) => b.id)]];
  return partesDoModulo(modulo).filter((q) => q.tecla).map((q) => [...new Set(q.bornes.map((b) => b.polo))].map((polo) => q.bornes.filter((b) => b.polo === polo).map((b) => id(b.nome))));
}
function normalizarModulo(modulo) {
  const tipo = typeof modulo === 'string' ? modulo : modulo?.tipo;
  if (!MODULOS[tipo]) return null;
  if (tipo !== 'tomada') return { tipo };
  const correnteA = Number(modulo?.correnteA ?? 10);
  return CORRENTES_TOMADA.includes(correnteA) ? { tipo, correnteA } : null;
}

/** Encaixa o modulo na caixa (troca o que estava: as ligacoes saem, o decape fica). modulo: { tipo, correnteA? }. */
export function colocarModulo(estado, cx, modulo) {
  if (!(estado.instalacao.caixas || []).some((c) => c.id === cx)) return estado;
  const novo = normalizarModulo(modulo);
  if (!novo || !cabeNaCaixa(novo, estado.instalacao.caixas.find((c) => c.id === cx).tipo)) return estado;
  const atual = caixaDe(estado, cx).modulo;
  if (atual && atual.tipo === novo.tipo && atual.correnteA === novo.correnteA) return estado;
  return comCaixa(estado, cx, (c) => ({ ...c, modulo: novo, ligacoes: soEmendas(c.ligacoes), fixado: false, espelho: false }));
}

export function removerModulo(estado, cx) {
  if (!caixaDe(estado, cx).modulo) return estado;
  return comCaixa(estado, cx, (c) => ({ ...c, modulo: null, ligacoes: soEmendas(c.ligacoes), fixado: false, espelho: false }));
}

/** Parafusa o modulo na caixa (pendencia da etapa 7). */
export function fixarModulo(estado, cx) {
  const c = caixaDe(estado, cx);
  if (!c.modulo || c.fixado) return estado;
  return comCaixa(estado, cx, (k) => ({ ...k, fixado: true }));
}

/** Livre: solta o modulo parafusado (tira o espelho) para mexer nos fios de novo. */
export function soltarModulo(estado, cx) {
  const c = caixaDe(estado, cx);
  if (!c.modulo || !c.fixado) return estado;
  return comCaixa(estado, cx, (k) => ({ ...k, fixado: false, espelho: false }));
}

/** Encaixa o espelho (so depois de parafusar e so em modulo com espelho). */
export function encaixarEspelho(estado, cx) {
  const c = caixaDe(estado, cx);
  if (!c.modulo || !c.fixado || c.espelho || !temEspelho(c.modulo.tipo)) return estado;
  return comCaixa(estado, cx, (k) => ({ ...k, espelho: true }));
}

// ---------- fios: decapar, ligar, apertar ----------
const pontaDe = (estado, fase, fio) => fiosDaObra(estado, fase).find((p) => p.id === fio) ?? null;

/** Quanto descascou a ponta (mm, 0 = nao descascou). */
export function decapar(estado, fase, fio, mm) {
  const p = pontaDe(estado, fase, fio);
  const v = Math.round(Math.min(50, Math.max(0, Number(mm) || 0)) * 2) / 2;
  if (!p || localDe(estado, p.onde).decapados[fio] === v) return estado;
  return comLocal(estado, p.onde, (l) => ({ ...l, decapados: { ...l.decapados, [fio]: v } }));
}

/**
 * Liga a ponta no borne (do mesmo lugar). Ja ligada em outro borne: muda de borne. Borne cheio: estado igual.
 * Via de emenda: 1 fio por via (via ocupada: vai para a proxima livre da mesma emenda; todas ocupadas = conector
 * cheio, recusa). Emenda ja torcida nao aceita mais ponta.
 */
export function ligar(estado, fase, fio, borne) {
  const p = pontaDe(estado, fase, fio);
  if (!p || ondeDoBorne(borne) !== p.onde || !borneExiste(estado, borne)) return estado;
  const l = localDe(estado, p.onde);
  if (l.ligacoes.some((k) => k.fio === fio && k.borne === borne)) return estado;
  const emId = emendaDoBorne(borne);
  if (emId) {
    const em = emendasDe(estado, p.onde).find((e) => e.id === emId);
    if (em.tipo === 'torcida' && em.torcaoS > 0) return estado;
    const ocupadas = new Set(l.ligacoes.filter((k) => k.fio !== fio).map((k) => k.borne));
    if (ocupadas.has(borne)) {
      const livre = bornesDasEmendas(estado, p.onde).find((b) => b.emenda === emId && !ocupadas.has(b.id));
      if (!livre) return estado;
      borne = livre.id;
    }
  }
  if (l.ligacoes.filter((k) => k.borne === borne && k.fio !== fio).length >= capacidadeDoBorne(estado, borne)) return estado;
  return comLocal(estado, p.onde, (k) => ({ ...k, ligacoes: [...k.ligacoes.filter((x) => x.fio !== fio), { fio, borne, apertado: false }] }));
}

export function desligar(estado, fio) {
  const onde = ondeDoFio(fio);
  const lig = onde && localDe(estado, onde).ligacoes.find((k) => k.fio === fio);
  if (!lig) return estado;
  const e1 = comLocal(estado, onde, (k) => ({ ...k, ligacoes: k.ligacoes.filter((x) => x.fio !== fio) }));
  // Tirar uma ponta da emenda torcida desfaz a torcao (e a fita).
  const emId = emendaDoBorne(lig.borne);
  const em = emId && emendasDe(e1, onde).find((e) => e.id === emId);
  if (!em || em.tipo !== 'torcida' || !(em.torcaoS > 0)) return e1;
  const e2 = comEmenda(e1, onde, emId, (e) => ({ ...e, torcaoS: 0, fitaS: 0 }));
  return comCaixa(e2, onde, (c) => ({ ...c, ligacoes: c.ligacoes.map((x) => (emendaDoBorne(x.borne) === emId ? { ...x, apertado: false } : x)) }));
}

/** Aperta o parafuso do borne (todos os fios dele). */
export function apertar(estado, borne) {
  const onde = ondeDoBorne(borne);
  const emId = emendaDoBorne(borne);
  if (emId && emendasDe(estado, onde).find((e) => e.id === emId)?.tipo !== 'conector') return estado; // torcida: torcerEmenda
  if (!onde || !localDe(estado, onde).ligacoes.some((k) => k.borne === borne && !k.apertado)) return estado;
  return comLocal(estado, onde, (l) => ({ ...l, ligacoes: l.ligacoes.map((k) => (k.borne === borne ? { ...k, apertado: true } : k)) }));
}

// ---------- etapa 8: quadro ----------
function normalizarComponente(c) {
  if (!c || !TIPOS_COMPONENTE[c.tipo]) return null;
  const a = Number(c.correnteA);
  if (c.tipo === 'dps') return { tipo: 'dps' };
  if (c.tipo === 'repartidor') return { tipo: 'repartidor' };
  if (c.tipo === 'bornes') return MODULOS_DOS_BORNES[c.pecas] ? { tipo: 'bornes', pecas: Number(c.pecas), ponte: c.ponte !== false, cor: CORES_BORNE.includes(c.cor) ? c.cor : 'cinza' } : null;
  if (!(a > 0)) return null;
  if (c.tipo === 'disjuntor') {
    const polos = Number(c.polos ?? 1);
    const curva = c.curva ?? 'C';
    if (![1, 2].includes(polos) || !CURVAS.includes(curva)) return null;
    return { tipo: 'disjuntor', polos, correnteA: a, curva };
  }
  const sensibilidadeMa = Number(c.sensibilidadeMa ?? 30);
  if (!(sensibilidadeMa > 0)) return null;
  if (c.tipo === 'dr') return { tipo: 'dr', polos: 2, correnteA: a, sensibilidadeMa };
  return { tipo: 'idr', polos: 2, correnteA: a, curva: c.curva ?? 'C', sensibilidadeMa };
}

/** Modulos DIN ocupados: [{ de, ate, componenteId }]. Rodada 19: a tampa cega (reserva) tambem ocupa 1 modulo. */
const ocupacao = (trilho, cegas = []) => [...trilho.map((t) => ({ de: t.posicao, ate: t.posicao + larguraDe(t.componente), componenteId: t.componente.id })),
  ...cegas.map((c) => ({ de: c.posicao, ate: c.posicao + 1, componenteId: c.id }))];

/** Encaixa o componente no trilho a partir do modulo `posicao` (0 a modulosDin-1). Nao cabe ou sobrepoe: estado igual. */
export function encaixarComponente(estado, componente, posicao) {
  const c = normalizarComponente(componente);
  const p = Number(posicao);
  if (!c || !Number.isInteger(p) || p < 0) return estado;
  const ate = p + larguraDe(c);
  const q = montagemDe(estado).quadro;
  if (!cabeNoTrilho(q, p, larguraDe(c), ehBloco(c)) || ocupacao(q.trilho, q.cegas).some((o) => p < o.ate && o.de < ate)) return estado;
  const novo = { ...c, id: proximoId(q.trilho.map((t) => t.componente), 'Q') };
  return comQuadro(estado, (k) => ({ ...k, trilho: [...k.trilho, { posicao: p, componente: novo }] }));
}

// ---------- rodada 19: organizar o quadro (mover sem perder os fios, tampa cega, compactar o trilho) ----------
/** Tampa cega (espaco de reserva, 1 modulo DIN): estado.montagem.quadro.cegas = [{ id: 'T1', posicao }]. */
export const cegasDe = (estado) => montagemDe(estado).quadro.cegas ?? [];
/** Pecas do trilho na ordem (componentes e tampas cegas): [{ id, posicao, largura, cega }]. */
export function pecasDoTrilho(estado) {
  const q = montagemDe(estado).quadro;
  return [...q.trilho.map((t) => ({ id: t.componente.id, posicao: t.posicao, largura: larguraDe(t.componente), cega: false })),
    ...(q.cegas ?? []).map((c) => ({ id: c.id, posicao: c.posicao, largura: 1, cega: true }))].sort((a, b) => a.posicao - b.posicao);
}
/** Encaixa uma tampa cega no modulo `posicao` (livre). */
export function colocarCega(estado, posicao) {
  const p = Number(posicao);
  const q = montagemDe(estado).quadro;
  if (!cabeNoTrilho(q, p, 1) || ocupacao(q.trilho, q.cegas).some((o) => p < o.ate && o.de < p + 1)) return estado;
  const id = `T${(q.cegas ?? []).reduce((n, c) => Math.max(n, Number(String(c.id).slice(1)) || 0), 0) + 1}`;
  return comQuadro(estado, (k) => ({ ...k, cegas: [...(k.cegas ?? []), { id, posicao: p }] }));
}
export function removerCega(estado, id) {
  if (!cegasDe(estado).some((c) => c.id === id)) return estado;
  return comQuadro(estado, (k) => ({ ...k, cegas: k.cegas.filter((c) => c.id !== id) }));
}
/**
 * Muda o componente (ou a tampa cega) de lugar no trilho SEM tirar: o id fica, entao as ligacoes ('dj:<id>:...'), a
 * etiqueta e o estado ligado/desligado acompanham o borne. Nao cabe ou sobrepoe: estado igual. O pente nao anda junto
 * (ele e preso nos bornes): use pentesSemEncaixe para avisar o polo que ficou sem disjuntor embaixo.
 */
export function moverComponente(estado, id, posicao) {
  const p = Number(posicao);
  const q = montagemDe(estado).quadro;
  const t = q.trilho.find((k) => k.componente.id === id);
  const cega = !t && (q.cegas ?? []).find((c) => c.id === id);
  if ((!t && !cega) || !Number.isInteger(p) || p < 0) return estado;
  const largura = t ? larguraDe(t.componente) : 1;
  const atual = t ? t.posicao : cega.posicao;
  if (p === atual || !cabeNoTrilho(q, p, largura, !!t && ehBloco(t.componente))) return estado;
  if (ocupacao(q.trilho, q.cegas).some((o) => o.componenteId !== id && p < o.ate && o.de < p + largura)) return estado;
  return comQuadro(estado, (k) => (t
    ? { ...k, trilho: k.trilho.map((x) => (x.componente.id === id ? { ...x, posicao: p } : x)) }
    : { ...k, cegas: k.cegas.map((x) => (x.id === id ? { ...x, posicao: p } : x)) }));
}
/**
 * "Organizar trilho": junta tudo a esquerda, sem buracos, na mesma ordem (componentes e tampas cegas). Os ids nao
 * mudam (ligacoes e etiquetas ficam). Cada pente anda junto com a peca que esta embaixo do primeiro polo dele.
 */
export function organizarTrilho(estado) {
  const pecas = pecasDoTrilho(estado);
  const nova = new Map();
  const fim = new Map(); // rodada 32: cada trilho junta as pecas dele
  for (const k of pecas) {
    const n = Math.floor(k.posicao / PASSO_TRILHO);
    const p = fim.get(n) ?? n * PASSO_TRILHO;
    nova.set(k.id, p);
    fim.set(n, p + k.largura);
  }
  if (pecas.every((k) => nova.get(k.id) === k.posicao)) return estado;
  const q = montagemDe(estado).quadro;
  // O pente anda com a primeira peca que esta embaixo dele (sem peca embaixo: fica onde esta).
  const desloc = (pe) => {
    for (let mod = pe.posicao; mod < pe.posicao + pe.polos; mod++) {
      const k = pecas.find((x) => mod >= x.posicao && mod < x.posicao + x.largura);
      if (k) return nova.get(k.id) - k.posicao;
    }
    return 0;
  };
  const pentes = [];
  for (const pe of [...(q.pentes ?? [])].sort((a, b) => a.posicao - b.posicao)) {
    const t = trilhoDaPosicao(q, pe.posicao);
    const ini = (t?.n ?? 0) * PASSO_TRILHO;
    let pos = Math.max(ini, Math.min(ini + (t?.modulos ?? 0) - pe.polos, pe.posicao + desloc(pe)));
    if (pentes.some((o) => pos < o.posicao + o.polos && o.posicao < pos + pe.polos)) pos = pe.posicao; // nao encavala: fica
    pentes.push({ ...pe, posicao: pos });
  }
  return comQuadro(estado, (k) => ({
    ...k,
    trilho: k.trilho.map((t) => ({ ...t, posicao: nova.get(t.componente.id) })),
    ...(k.cegas ? { cegas: k.cegas.map((c) => ({ ...c, posicao: nova.get(c.id) })) } : {}),
    ...(k.pentes ? { pentes } : {}),
  }));
}
/**
 * Pentes que perderam o encaixe num polo de `antes` para `depois` (o pino tinha borne e ficou sem):
 * [{ penteId, polos: [n, ...] }] (n = 1 e o primeiro polo do pente).
 */
export function pentesSemEncaixe(antes, depois) {
  const qa = montagemDe(antes).quadro, qd = montagemDe(depois).quadro;
  const r = [];
  for (const pd of qd.pentes ?? []) {
    const pa = (qa.pentes ?? []).find((k) => k.id === pd.id);
    if (!pa) continue;
    const a = pinosDoPente(qa.trilho, pa), d = pinosDoPente(qd.trilho, pd);
    const polos = d.map((pino, i) => (a[i]?.borne && !pino.borne ? i + 1 : null)).filter(Boolean);
    if (polos.length) r.push({ penteId: pd.id, polos });
  }
  return r;
}

/**
 * Modo Livre (docs/LIVRE.md): o geral e o disjuntor 2P mais a esquerda do trilho (o jogador poe e liga; nao ha
 * geral automatico). Rodada 16: o pente automatico acabou (o jogador encaixa o pente dele: pinosDoPente); isto so
 * acha o geral e, na migracao do save v5, o que o pente automatico alimentava (os ENCOSTADOS a direita do geral).
 * Devolve { geral: { posicao, componente } | null, alimentados: [{ posicao, componente }] } (na ordem do trilho).
 */
export function penteDoTrilho(trilho) {
  const ordem = [...trilho].sort((a, b) => a.posicao - b.posicao);
  const geral = ordem.find((t) => t.componente.tipo === 'disjuntor' && t.componente.polos === 2) ?? null;
  const alimentados = [];
  if (geral) {
    let fim = geral.posicao + larguraDe(geral.componente);
    for (const t of ordem) {
      if (t.posicao < fim || t === geral) continue;
      if (t.posicao !== fim) break;
      alimentados.push(t);
      fim = t.posicao + larguraDe(t.componente);
    }
  }
  return { geral, alimentados };
}

/** Tira o componente (com as ligacoes e a etiqueta dele). */
export function removerComponente(estado, componenteId) {
  const q = montagemDe(estado).quadro;
  if (!q.trilho.some((t) => t.componente.id === componenteId)) return estado;
  const etiquetas = { ...q.etiquetas };
  delete etiquetas[componenteId];
  return comQuadro(estado, (k) => ({
    ...k,
    trilho: k.trilho.filter((t) => t.componente.id !== componenteId),
    ligacoes: k.ligacoes.filter((l) => !l.borne.startsWith(`dj:${componenteId}:`)),
    etiquetas,
  }));
}

/** Etiqueta do componente: id do circuito, 'geral' ou null (tira). */
export function etiquetar(estado, componenteId, circuitoId) {
  const q = montagemDe(estado).quadro;
  if (!q.trilho.some((t) => t.componente.id === componenteId)) return estado;
  // Livre (rodada 11): texto livre curto (src/jogo/etiquetas.js normaliza); ETIQUETAS_LIVRE viram sugestoes.
  const valida = estado.modo === 'livre' ? typeof circuitoId === 'string' && circuitoId.trim().length > 0 && circuitoId.length <= 12 : estado.instalacao.circuitos.some((c) => c.id === circuitoId);
  if (circuitoId && circuitoId !== GERAL_ETIQUETA && !valida) return estado;
  if ((q.etiquetas[componenteId] ?? null) === (circuitoId || null)) return estado;
  const etiquetas = { ...q.etiquetas };
  if (circuitoId) etiquetas[componenteId] = circuitoId;
  else delete etiquetas[componenteId];
  return comQuadro(estado, (k) => ({ ...k, etiquetas }));
}

export const fecharTampa = (estado) => (montagemDe(estado).quadro.tampa ? estado : comQuadro(estado, (k) => ({ ...k, tampa: true })));
export const abrirTampa = (estado) => (!montagemDe(estado).quadro.tampa ? estado : comQuadro(estado, (k) => ({ ...k, tampa: false })));

// ---------- leitura da montagem ----------
/** Ligacoes que ainda valem (fio ainda existe e borne ainda existe) de um lugar. */
function ligacoesValidas(estado, onde, porId) {
  const bornes = new Set((onde === QUADRO ? bornesDoQuadro(estado) : bornesDaCaixa(estado, onde)).map((b) => b.id));
  return localDe(estado, onde).ligacoes.filter((l) => porId.has(l.fio) && bornes.has(l.borne));
}

const componentesPorId = (estado) => new Map(montagemDe(estado).quadro.trilho.map((t) => [t.componente.id, t.componente]));
const componenteDoBorne = (borne) => (borne.startsWith('dj:') ? borne.split(':')[1] : null);
const sufixoDoBorne = (borne) => borne.split(':').slice(2).join(':'); // 'in', 'out', 'out:2', 'pe'

/**
 * Protecao de cada componente pelo pente: na ordem do trilho, o DR alimenta os disjuntores a direita dele
 * (ate o proximo DR); o DDR (idr) protege so o proprio circuito. Map componenteId -> DR (ou null).
 */
function drDosComponentes(estado) {
  const r = new Map();
  let dr = null;
  for (const t of ordenarTrilho(montagemDe(estado).quadro.trilho)) {
    const c = t.componente;
    if (c.tipo === 'dr') dr = c;
    r.set(c.id, c.tipo === 'idr' ? c : dr);
  }
  return r;
}

/**
 * Como cada circuito ficou no quadro (pela ponta fase:0 no quadro):
 * Map circuitoId -> { borne, componente (disjuntor/idr/dr/dps ou null), protecao: disjuntor|idr|null, dr (componente ou null) }.
 * Circuito com a fase solta no quadro nao entra no mapa.
 */
export function protecaoDosCircuitos(estado, fase) {
  const pontas = fiosDaObra(estado, fase);
  const porId = new Map(pontas.map((p) => [p.id, p]));
  const comps = componentesPorId(estado);
  const drs = drDosComponentes(estado);
  const r = new Map();
  for (const l of ligacoesValidas(estado, QUADRO, porId)) {
    const p = porId.get(l.fio);
    if (p.funcao !== 'fase' || p.indice !== 0) continue;
    const comp = comps.get(componenteDoBorne(l.borne)) ?? null;
    const saida = comp && sufixoDoBorne(l.borne).startsWith('out');
    const protecao = saida && (comp.tipo === 'disjuntor' || comp.tipo === 'idr') ? comp : null;
    r.set(p.circuitoId, { borne: l.borne, componente: comp, protecao, dr: comp ? drs.get(comp.id) ?? null : null });
  }
  return r;
}

/**
 * Instalacao para o motor com o que esta INSTALADO no quadro: para cada circuito com a fase ligada,
 * disjuntorA/curva/polos do disjuntor (ou DDR) onde a fase entrou e temDR/drGeral/drSensibilidadeMa do DR
 * que o protege (pelo pente) ou do DDR. Fase sem disjuntor: fica o disjuntor dimensionado (a falha sai em
 * montagem_disjuntor) e temDR conforme o DR que a alimenta. Fase solta: circuito como dimensionado.
 */
export function instalacaoMontada(estado, fase) {
  const inst = distribuirCircuitos(sincronizarComprimentos(estado, fase), fase).instalacao;
  const prot = protecaoDosCircuitos(estado, fase);
  const porDR = new Map();
  for (const [cid, p] of prot) if (p.dr) porDR.set(p.dr.id, [...(porDR.get(p.dr.id) ?? []), cid]);
  const circuitos = inst.circuitos.map((c) => {
    const p = prot.get(c.id);
    if (!p) return c;
    const novo = { ...c, temDR: !!p.dr, drGeral: !!p.dr && p.dr.tipo === 'dr' && porDR.get(p.dr.id).length > 1 };
    if (p.dr) novo.drSensibilidadeMa = p.dr.sensibilidadeMa;
    else delete novo.drSensibilidadeMa;
    if (p.protecao) {
      novo.disjuntorA = p.protecao.correnteA;
      novo.curva = p.protecao.curva;
      novo.polos = p.protecao.tipo === 'idr' ? 1 : p.protecao.polos; // DDR 1P+N: um polo protegido
    }
    return novo;
  });
  return { ...inst, circuitos };
}

// ---------- pendencias (o que falta para concluir; nao valida norma) ----------
/** Etapa 7: modulo em cada caixa com fios, nenhum borne vazio sobrando com ponta solta, modulo parafusado. */
export function pendenciasModulos(estado, fase) {
  const pontas = fiosDaObra(estado, fase);
  const porId = new Map(pontas.map((p) => [p.id, p]));
  const r = [];
  for (const cx of caixasComFios(estado, fase, pontas)) {
    const p = estado.instalacao.pontos.find((k) => idCaixa(k.id) === cx);
    const nome = rotuloPonto(p);
    const c = caixaDe(estado, cx);
    if (!c.modulo) {
      if (estado.modo === 'livre' && p.tipo === 'caixa') continue; // Livre: caixa de passagem nao pede modulo (emendas, rodada 12)
      r.push({ id: p.id, texto: `Colocar o módulo: ${nome}` });
      continue;
    }
    const ligs = ligacoesValidas(estado, cx, porId);
    const ocupados = new Set(ligs.map((l) => l.borne));
    const ligados = new Set(ligs.map((l) => l.fio));
    const vazios = bornesDaCaixa(estado, cx).filter((b) => !ocupados.has(b.id)).length;
    const soltas = pontas.filter((k) => k.onde === cx && !ligados.has(k.id)).length;
    if (vazios && soltas) r.push({ id: p.id, texto: `Ligar os fios: ${nome} (${vazios} borne${vazios > 1 ? 's' : ''} vazio${vazios > 1 ? 's' : ''})` });
    if (!c.fixado) r.push({ id: p.id, texto: `Parafusar o módulo: ${nome}` });
  }
  return r;
}

/** Circuitos com pontas no quadro (o que a etapa 8 precisa ligar). */
export function circuitosNoQuadro(estado, fase, pontas = fiosDaObra(estado, fase)) {
  const com = new Set(pontas.filter((p) => p.onde === QUADRO).map((p) => p.circuitoId));
  return estado.instalacao.circuitos.filter((c) => com.has(c.id)).map((c) => c.id);
}

/** Etapa 8: toda ponta que chega no quadro ligada em algum borne. */
export function pendenciasQuadro(estado, fase) {
  const pontas = fiosDaObra(estado, fase);
  const porId = new Map(pontas.map((p) => [p.id, p]));
  const ligados = new Set(ligacoesValidas(estado, QUADRO, porId).map((l) => l.fio));
  const r = [];
  for (const cid of circuitosNoQuadro(estado, fase, pontas)) {
    const soltas = pontas.filter((p) => p.onde === QUADRO && p.circuitoId === cid && !ligados.has(p.id));
    if (!soltas.length) continue;
    const c = estado.instalacao.circuitos.find((k) => k.id === cid);
    r.push({ id: cid, texto: `Ligar no quadro: ${c.nome || c.id} (${soltas.map((p) => p.funcao).join(', ')})` });
  }
  return r;
}

// ---------- verificacao (etapa 9) ----------
const NOME_FUNCAO = { fase: 'a fase', neutro: 'o neutro', terra: 'o terra', retorno: 'o retorno' };
const vivo = (f) => f === 'fase' || f === 'retorno';
const nomeBorne = (borne) => {
  const s = String(borne);
  if (s.startsWith('mod:')) return `borne ${s.split(':')[2]}`;
  if (s.startsWith('barra-')) return `furo ${s.split(':')[1]} da barra de ${s.startsWith('barra-terra') ? 'terra' : 'neutro'}`;
  return `borne ${sufixoDoBorne(s)} do ${s.split(':')[1]}`;
};

/**
 * Falhas da montagem no formato do motor ({ tipo, circuitoId?, pontoId?, regra, mensagem }); os itens de
 * tipo 'boa_pratica' sao avisos (resultadoDoTeste separa). Regras (VALIDACAO.md, secao Montagem):
 * montagem_aperto, montagem_decape, montagem_polaridade, montagem_terra, montagem_interruptor, montagem_curto,
 * montagem_disjuntor, montagem_dr, montagem_modulo, montagem_tomada, montagem_solto, montagem_acabamento.
 * O DR que falta (ou o circuito fora do DR) sai no motor (dr_area_molhada) via instalacaoMontada.
 */
export function verificarMontagem(estado, fase, regras) {
  const cfg = regras.montagem;
  const pontas = fiosDaObra(estado, fase);
  const porId = new Map(pontas.map((p) => [p.id, p]));
  const inst = estado.instalacao;
  const circ = new Map(inst.circuitos.map((c) => [c.id, c]));
  const r = [];
  const ja = new Set();
  const add = (tipo, alvo, regra, mensagem) => {
    const chave = `${regra}|${alvo.pontoId ?? ''}|${alvo.circuitoId ?? ''}|${mensagem}`;
    if (ja.has(chave)) return;
    ja.add(chave);
    r.push({ tipo, ...alvo, regra, mensagem });
  };
  const { idealMinMm, idealMaxMm, folgaMm } = cfg.decape;
  const minimo = idealMinMm - folgaMm;
  const maximo = idealMaxMm + folgaMm;
  const fioTxt = (p) => `${NOME_FUNCAO[p.funcao] ?? p.funcao} de ${nomeCircuito(circ.get(p.circuitoId) ?? { id: p.circuitoId })}`;

  // Aperto e decape valem para qualquer ligacao.
  function apertoEDecape(onde, ligs, alvoDe, lugar) {
    const decapados = localDe(estado, onde).decapados;
    for (const l of ligs) {
      const p = porId.get(l.fio);
      const alvo = alvoDe(p);
      if (!l.apertado) add('aquecimento', alvo, 'montagem_aperto', `${lugar}: ${fioTxt(p)} ficou no ${nomeBorne(l.borne)} sem apertar o parafuso — mau contato, o borne esquenta.`);
      const mm = Number(decapados[l.fio]) || 0;
      if (mm <= 0) add('aquecimento', alvo, 'montagem_decape', `${lugar}: ${fioTxt(p)} entrou no borne sem descascar — a isolação fica no borne, mau contato e aquecimento.`);
      else if (mm < minimo) add('aquecimento', alvo, 'montagem_decape', `${lugar}: ${fioTxt(p)} descascado só ${num(mm)} mm (o ideal é ${num(idealMinMm)} a ${num(idealMaxMm)} mm) — pouco cobre no borne, mau contato.`);
      else if (mm > maximo && p.funcao !== 'terra') add('choque', alvo, 'montagem_decape', `${lugar}: ${fioTxt(p)} descascado ${num(mm)} mm (o ideal é ${num(idealMinMm)} a ${num(idealMaxMm)} mm) — sobra cobre exposto fora do borne.`);
    }
  }
  // Mesmo borne com potencial diferente: fase/retorno com neutro ou terra.
  function curtos(ligs, alvoDe, lugar) {
    const porBorne = new Map();
    for (const l of ligs) porBorne.set(l.borne, [...(porBorne.get(l.borne) ?? []), porId.get(l.fio)]);
    for (const [borne, ps] of porBorne) {
      const v = ps.find((p) => vivo(p.funcao));
      const outro = ps.find((p) => p.funcao === 'neutro' || p.funcao === 'terra');
      if (v && outro) add('desarme', { ...alvoDe(v), borne }, 'montagem_curto', `${lugar}: ${fioTxt(v)} e ${fioTxt(outro)} no mesmo ${nomeBorne(borne)} — curto-circuito, o disjuntor desarma.`);
    }
    return porBorne;
  }

  const prot = protecaoDosCircuitos(estado, fase);

  // ---------- caixas ----------
  const modulosOk = cfg.moduloPorPonto;
  for (const cx of caixasComFios(estado, fase, pontas)) {
    const ponto = inst.pontos.find((k) => idCaixa(k.id) === cx);
    const alvo = { pontoId: ponto.id, circuitoId: ponto.circuitoId };
    const lugar = nomePonto(ponto);
    const c = caixaDe(estado, cx);
    if (!c.modulo) {
      add('incompleto', alvo, 'montagem_modulo', `${lugar}: a caixa ficou sem módulo, só com as pontas de fio.`);
      continue;
    }
    // No Livre qualquer modulo serve em qualquer caixa (o ponto segue o modulo); o pedido e so da Obra guiada.
    if (estado.modo !== 'livre' && !(modulosOk[ponto.tipo] ?? []).includes(c.modulo.tipo)) {
      add('incompleto', alvo, 'montagem_modulo', `${lugar}: foi montado o módulo "${MODULOS[c.modulo.tipo].nome}" na caixa — este ponto pede ${(modulosOk[ponto.tipo] ?? []).map((t) => `"${MODULOS[t]?.nome ?? t}"`).join(' ou ')}.`);
      continue;
    }
    const ligs = ligacoesValidas(estado, cx, porId);
    apertoEDecape(cx, ligs, () => alvo, lugar);
    const porBorne = curtos(ligs, () => alvo, lugar);
    const bornes = bornesDaCaixa(estado, cx);
    const em = (papel) => bornes.filter((b) => b.papel === papel).flatMap((b) => porBorne.get(b.id) ?? []);
    const tipo = c.modulo.tipo;
    const polarizado = tipo !== 'chuveiro'; // chuveiro e resistivo: F e N trocados nao muda nada
    const nasFases = em('fase');
    const nosNeutros = em('neutro');
    const nasCargas = em('carga');
    const nasChaves = em('chave');
    const nosTerras = em('terra');
    // Polaridade: neutro no borne da fase / fase (ou retorno) no borne do neutro (rosca do bocal energizada).
    if (polarizado && (nasFases.some((p) => p.funcao === 'neutro') || nasCargas.some((p) => p.funcao === 'neutro') || nosNeutros.some((p) => vivo(p.funcao)))) {
      add('fora_da_norma', alvo, 'montagem_polaridade', tipo === 'bocal' || tipo === 'plafon'
        ? `${lugar}: fase e neutro invertidos no bocal — a rosca fica energizada e dá choque ao trocar a lâmpada.`
        : `${lugar}: tomada invertida — a fase está no borne do neutro.`);
    }
    // Terra: so no PE; e o PE so recebe terra.
    for (const p of [...nasFases, ...nosNeutros, ...nasCargas, ...nasChaves]) {
      if (p.funcao === 'terra') add('choque', alvo, 'montagem_terra', `${lugar}: o terra foi ligado fora do borne de terra (PE) — a carcaça fica sem proteção.`);
    }
    for (const p of nosTerras) {
      if (p.funcao !== 'terra') add('choque', alvo, 'montagem_terra', vivo(p.funcao)
        ? `${lugar}: ${fioTxt(p)} no borne de terra (PE) — a carcaça do aparelho fica energizada.`
        : `${lugar}: o neutro foi ligado no borne de terra (PE) — o DR desarma e a carcaça pode energizar.`);
    }
    const ligadosAqui = new Set(ligs.map((l) => l.fio));
    const terraSolto = pontas.some((p) => p.onde === cx && p.funcao === 'terra' && !ligadosAqui.has(p.id));
    if (bornes.some((b) => b.papel === 'terra') && terraSolto && !nosTerras.some((p) => p.funcao === 'terra')) {
      add('choque', alvo, 'montagem_terra', `${lugar}: o terra chegou na caixa mas não foi ligado no borne de terra (PE).`);
    }
    // Interruptor: neutro nao passa por ele; fase e neutro no MESMO contato fecham curto ao ligar. Rodada 27: cada tecla
    // do conjunto e cada polo do bipolar sao contatos separados; o bipolar pode cortar a fase e o neutro juntos.
    const contatos = contatosDoModulo(c.modulo, bornes).map((polos) => polos.map((ids) => ids.flatMap((id) => porBorne.get(id) ?? [])));
    const temN = (ps) => ps.some((p) => p.funcao === 'neutro');
    const temF = (ps) => ps.some((p) => p.funcao === 'fase');
    if (contatos.some((polos) => polos.some((ps) => temN(ps) && (polos.length < 2 || temF(ps) || !polos.some((k) => k !== ps && k.some((p) => vivo(p.funcao))))))) {
      add('fora_da_norma', alvo, 'montagem_interruptor', `${lugar}: o neutro foi ligado no interruptor — o interruptor corta a fase (retorno), nunca o neutro.`);
      if (contatos.flat().some((ps) => temN(ps) && temF(ps))) add('desarme', alvo, 'montagem_curto', `${lugar}: fase e neutro nos bornes do interruptor — ao ligar, fecha um curto e o disjuntor desarma.`);
    }
    // Luz comandada: o centro do bocal recebe o retorno; a fase direto deixa a luz sempre acesa.
    const comandada = inst.pontos.some((k) => k.tipo === 'interruptor' && k.comandaId === ponto.id);
    if (comandada && nasCargas.some((p) => p.funcao === 'fase')) {
      add('fora_da_norma', alvo, 'montagem_interruptor', `${lugar}: a fase foi direto na lâmpada — o interruptor não comanda a luz (ela fica sempre acesa). Ligue o retorno no centro do bocal.`);
    }
    // Tomada: corrente da tomada x carga e x disjuntor instalado.
    if (tipo === 'tomada') {
      const a = c.modulo.correnteA;
      const ib = (Number(ponto.potenciaVA) || 0) / Number(fase.tensaoV);
      const dj = prot.get(ponto.circuitoId)?.protecao?.correnteA ?? circ.get(ponto.circuitoId)?.disjuntorA;
      if (ib > a) add('fora_da_norma', alvo, 'montagem_tomada', `${lugar}: tomada de ${a} A para ${num(ib, 1)} A de carga — use tomada de 20 A.`);
      else if (cfg.tomada.naoMenorQueDisjuntor && Number(dj) > a) {
        add('fora_da_norma', alvo, 'montagem_tomada', `${lugar}: tomada de ${a} A num circuito com disjuntor de ${num(dj)} A — o disjuntor deixa passar mais do que a tomada aguenta${a < 20 ? '; use tomada de 20 A' : ''}.`);
      }
    }
    // Acabamento (aviso).
    if (!c.fixado) add('boa_pratica', { pontoId: ponto.id }, 'montagem_acabamento', `${lugar}: o módulo ficou solto na caixa (sem parafusar).`);
    if (temEspelho(tipo) && !c.espelho) add('boa_pratica', { pontoId: ponto.id }, 'montagem_acabamento', `${lugar}: ficou sem espelho — parafusos e bornes expostos.`);
  }

  // ---------- quadro ----------
  const noQuadro = circuitosNoQuadro(estado, fase, pontas);
  if (noQuadro.length) {
    const q = montagemDe(estado).quadro;
    const comps = componentesPorId(estado);
    const ligs = ligacoesValidas(estado, QUADRO, porId);
    const alvoDe = (p) => ({ circuitoId: p.circuitoId });
    const lugar = 'Quadro';
    const nomeC = (cid) => nomeCircuito(circ.get(cid) ?? { id: cid });
    apertoEDecape(QUADRO, ligs, alvoDe, lugar);
    curtos(ligs, alvoDe, lugar);
    const monofasico = (fase.sistema ?? 'monofasico') === 'monofasico';
    for (const l of ligs) {
      const p = porId.get(l.fio);
      const alvo = alvoDe(p);
      if (l.borne.startsWith('barra-')) {
        const barraTerra = l.borne.startsWith('barra-terra');
        if (vivo(p.funcao)) add('desarme', alvo, 'montagem_curto', `${lugar}: ${fioTxt(p)} na barra de ${barraTerra ? 'terra' : 'neutro'} — curto-circuito, desarma.`);
        else if (barraTerra && p.funcao === 'neutro') add('choque', alvo, 'montagem_terra', `${lugar}: o neutro de ${nomeC(alvo.circuitoId)} foi para a barra de terra — o DR desarma e o terra passa a conduzir corrente.`);
        else if (!barraTerra && p.funcao === 'terra') add('choque', alvo, 'montagem_terra', `${lugar}: o terra de ${nomeC(alvo.circuitoId)} foi para a barra de neutro — o terra deixa de proteger (e o DR desarma).`);
        continue;
      }
      const comp = comps.get(componenteDoBorne(l.borne));
      const suf = sufixoDoBorne(l.borne);
      if (p.funcao === 'terra') {
        if (!(comp.tipo === 'dps' && suf === 'pe')) add('desarme', alvo, 'montagem_curto', `${lugar}: o terra de ${nomeC(alvo.circuitoId)} foi ligado no ${nomeBorne(l.borne)} — curto da fase com o terra.`);
        continue;
      }
      if (comp.tipo === 'dps' && suf === 'pe') {
        if (vivo(p.funcao)) add('desarme', alvo, 'montagem_curto', `${lugar}: ${fioTxt(p)} no terminal de terra do DPS — curto-circuito.`);
        else add('choque', alvo, 'montagem_terra', `${lugar}: o neutro de ${nomeC(alvo.circuitoId)} no terminal de terra do DPS.`);
        continue;
      }
      // Entrada (alimentada pelo pente) e saida de 1 polo sao fase: neutro ali e curto.
      const poloNeutro = monofasico && comp.tipo !== 'dps' && (comp.tipo !== 'disjuntor' || comp.polos === 2) && suf.endsWith(':2');
      if (p.funcao === 'neutro' && !poloNeutro) add('desarme', alvo, 'montagem_curto', `${lugar}: o neutro de ${nomeC(alvo.circuitoId)} no ${nomeBorne(l.borne)}, que é fase — curto-circuito.`);
      else if (p.funcao === 'fase' && poloNeutro) add('fora_da_norma', alvo, 'montagem_polaridade', `${lugar}: a fase de ${nomeC(alvo.circuitoId)} no polo do neutro (N) do ${comp.id}.`);
    }
    // Disjuntor de cada circuito (pela fase) e circuitos dividindo disjuntor.
    const ligados = new Set(ligs.map((l) => l.fio));
    for (const cid of noQuadro) {
      const nome = nomeCircuito(circ.get(cid));
      const p = prot.get(cid);
      if (!p) add('incompleto', { circuitoId: cid }, 'montagem_disjuntor', `${lugar}: a fase de ${nome} ficou solta — o circuito está sem disjuntor.`);
      else if (!p.protecao) {
        const onde = p.componente ? `${nomeBorne(p.borne)} (${TIPOS_COMPONENTE[p.componente.tipo].nome})` : nomeBorne(p.borne);
        if (!p.borne.startsWith('barra-')) add('incompleto', { circuitoId: cid }, 'montagem_disjuntor', `${lugar}: a fase de ${nome} foi ligada no ${onde}, não na saída de um disjuntor — o circuito fica sem proteção.`);
      } else if (p.protecao.tipo === 'idr') {
        const neutros = pontas.filter((k) => k.onde === QUADRO && k.circuitoId === cid && k.funcao === 'neutro');
        const voltaPeloDDR = neutros.length && neutros.every((k) => ligs.some((l) => l.fio === k.id && l.borne.startsWith(`dj:${p.protecao.id}:out`)));
        if (!voltaPeloDDR) add('desarme', { circuitoId: cid }, 'montagem_dr', `${lugar}: ${nome} está no disjuntor DR ${p.protecao.id}, mas o neutro não volta por ele — o DR desarma assim que a carga liga.`);
      }
      for (const k of pontas.filter((x) => x.onde === QUADRO && x.circuitoId === cid && !ligados.has(x.id))) {
        if (k.funcao === 'terra') add('choque', { circuitoId: cid }, 'montagem_terra', `${lugar}: o terra de ${nome} ficou solto — os aparelhos ficam sem aterramento.`);
        else if (k.funcao === 'neutro') add('incompleto', { circuitoId: cid }, 'montagem_solto', `${lugar}: o neutro de ${nome} ficou solto — o circuito não fecha.`);
        else if (k.indice > 0) add('incompleto', { circuitoId: cid }, 'montagem_solto', `${lugar}: ${fioTxt(k)} ficou solta.`);
      }
    }
    const usoDoComponente = new Map(); // componenteId -> circuitos com fase/neutro nas saidas
    for (const l of ligs) {
      const comp = comps.get(componenteDoBorne(l.borne) ?? '');
      const p = porId.get(l.fio);
      if (!comp || (comp.tipo !== 'disjuntor' && comp.tipo !== 'idr') || !sufixoDoBorne(l.borne).startsWith('out') || p.funcao === 'terra') continue;
      const s = usoDoComponente.get(comp.id) ?? new Set();
      s.add(p.circuitoId);
      usoDoComponente.set(comp.id, s);
    }
    for (const [compId, cids] of usoDoComponente) {
      const lista = [...cids].sort();
      for (const cid of lista.slice(1)) {
        add('incompleto', { circuitoId: cid }, 'montagem_disjuntor', `${lugar}: ${nomeCircuito(circ.get(cid))} foi ligado no disjuntor ${compId} junto com ${lista[0]} — cada circuito precisa do seu disjuntor.`);
      }
    }
    // Acabamento: etiqueta de cada disjuntor/DDR em uso e tampa.
    for (const [compId, cids] of usoDoComponente) {
      const et = q.etiquetas[compId];
      if (!et) add('boa_pratica', { circuitoId: [...cids].sort()[0] }, 'montagem_acabamento', `${lugar}: o disjuntor ${compId} ficou sem etiqueta.`);
      else if (!cids.has(et)) add('boa_pratica', { circuitoId: [...cids].sort()[0] }, 'montagem_acabamento', `${lugar}: a etiqueta do ${compId} diz ${et}, mas ele alimenta ${[...cids].sort().join(', ')}.`);
    }
    if (!q.tampa) add('boa_pratica', {}, 'montagem_acabamento', `${lugar}: a tampa (espelho do quadro) ficou aberta — partes energizadas expostas.`);
  }
  return r;
}

export const REGRAS_MONTAGEM = Object.freeze([
  'montagem_aperto', 'montagem_decape', 'montagem_polaridade', 'montagem_terra', 'montagem_interruptor', 'montagem_curto',
  'montagem_disjuntor', 'montagem_dr', 'montagem_modulo', 'montagem_tomada', 'montagem_solto', 'montagem_acabamento',
]);
