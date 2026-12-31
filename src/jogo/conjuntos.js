// Conjuntos de teclas e tomadas (rodada 27). PURO: nao conhece three.js nem DOM. Contrato: docs/LIVRE.md.
// O espelho 4x2 tem 3 posicoes (uma coluna) e o 4x4 tem 6 (duas colunas). Cada conjunto e uma RECEITA de pecas
// (simples, paralelo, intermediario, tomada 10/20 A), de cima para baixo e da esquerda para a direita. Bornes, 3D,
// icone, preco, rede eletrica e a tecla/tomada mirada saem todos da receita: para criar outro conjunto, basta 1 linha.
//
// Nomes dos bornes: com uma tecla so, os do modulo avulso (L/R, C/R1/R2, A1/A2/B1/B2); com mais, o numero da tecla no
// fim (L1/R1, C2/R2a/R2b, A1a...). Tomada: F/N/PE sozinha, F1/N1/PE1 em diante quando ha mais de uma.

/** Altura de uma posicao de modulo e distancia da coluna do 4x4 ao centro (cm), as mesmas de src/cena/pecas.js. */
export const PASSO_POSICAO_CM = 2.3;
export const COLUNA_4X4_CM = 2.55;

// Pecas da receita. bornes: [nome na peca, rotulo, papel, polo, x, y] (cm, centro da peca, vista de frente).
// polo: contatos que nunca se encostam (o bipolar tem dois). `acionada` = quais contatos fecham em cada posicao.
const chave = (nome, rotulo, polo, x, y) => ({ nome, rotulo, papel: 'chave', polo, x, y });
const PECAS = Object.freeze({
  S: { tipo: 'simples', nome: 'Simples', bornes: [chave('L', 'L', 1, -1.1, 0.2), chave('R', '↑', 1, 1.1, 0.2)] },
  P: { tipo: 'paralelo', nome: 'Paralelo', bornes: [chave('C', 'C', 1, 0, 0.55), chave('R1', '1', 1, -1.1, -0.35), chave('R2', '2', 1, 1.1, -0.35)] },
  I: { tipo: 'intermediario', nome: 'Intermediário', bornes: [chave('A1', 'A1', 1, -1.1, 0.55), chave('A2', 'A2', 1, 1.1, 0.55), chave('B1', 'B1', 1, -1.1, -0.45), chave('B2', 'B2', 1, 1.1, -0.45)] },
  // Bipolar: corta os dois condutores juntos (luz em 220 V entre F1 e F2).
  B: { tipo: 'bipolar', nome: 'Bipolar', bornes: [chave('L1', 'L1', 1, -1.1, 0.55), chave('R1', '↑1', 1, -1.1, -0.45), chave('L2', 'L2', 2, 1.1, 0.55), chave('R2', '↑2', 2, 1.1, -0.45)] },
  Q: { tipo: 'bipolar-paralelo', nome: 'Bipolar paralelo', bornes: [
    chave('C1', 'C1', 1, -1.1, 0.75), chave('R1a', '1a', 1, -1.1, 0), chave('R1b', '1b', 1, -1.1, -0.75),
    chave('C2', 'C2', 2, 1.1, 0.75), chave('R2a', '2a', 2, 1.1, 0), chave('R2b', '2b', 2, 1.1, -0.75),
  ] },
  T10: { tipo: 'tomada', nome: 'Tomada 10 A', correnteA: 10 },
  T20: { tipo: 'tomada', nome: 'Tomada 20 A', correnteA: 20 },
});
// Tomada de 2 posicoes (a de sempre) e a compacta, de 1 posicao, para caberem tres no 4x2.
const BORNES_TOMADA = (grande) => (grande
  ? [{ nome: 'F', rotulo: 'L', papel: 'fase', x: -1.1, y: 0.9 }, { nome: 'N', rotulo: 'N', papel: 'neutro', x: 1.1, y: 0.9 }, { nome: 'PE', rotulo: '⏚', papel: 'terra', x: 0, y: -1.2 }]
  : [{ nome: 'F', rotulo: 'L', papel: 'fase', x: -1.1, y: 0.5 }, { nome: 'N', rotulo: 'N', papel: 'neutro', x: 1.1, y: 0.5 }, { nome: 'PE', rotulo: '⏚', papel: 'terra', x: 0, y: -0.55 }]);
// Com varias teclas: nome e rotulo do borne na tecla k.
const VARIAS = {
  L: (k) => [`L${k}`, `L${k}`], R: (k) => [`R${k}`, `↑${k}`],
  C: (k) => [`C${k}`, `C${k}`], R1: (k) => [`R${k}a`, `${k}a`], R2: (k) => [`R${k}b`, `${k}b`],
  A1: (k) => [`A${k}a`, `A${k}a`], A2: (k) => [`A${k}b`, `A${k}b`], B1: (k) => [`B${k}a`, `B${k}a`], B2: (k) => [`B${k}b`, `B${k}b`],
};

const D10 = '10 A', D20 = '20 A';
const comTomada = (id, nome, curto, teclas, n = 1) => [[10, D10], [20, D20]].map(([a, d]) => ({
  id: `${id}-${a}`, grupo: 'Interruptor + tomada', nome: `${nome} + ${n > 1 ? `${n} tomadas` : 'tomada'} ${d}`, curto: `${curto}+${n > 1 ? n : ''}T${a}`, pecas: [...teclas, ...Array(n).fill(`T${a}`)],
}));
const G_INT = 'Interruptores', G_TOM = 'Tomadas', G_44 = 'Conjuntos em caixa 4×4';
/** Receitas novas da rodada 27 (as de antes estao em ANTIGAS, com os nomes de borne dos saves). */
const RECEITAS = [
  // Interruptores
  { id: 'interruptor-bipolar', grupo: G_INT, nome: 'Interruptor bipolar (luz em 220 V)', curto: 'Bip.', pecas: ['B'] },
  { id: 'interruptor-bipolar-paralelo', grupo: G_INT, nome: 'Interruptor bipolar paralelo (220 V)', curto: 'Bip. P', pecas: ['Q'] },
  { id: 'interruptor-sp', grupo: G_INT, nome: 'Interruptor duplo: simples + paralelo', curto: 'S+P', pecas: ['S', 'P'] },
  { id: 'interruptor-pp', grupo: G_INT, nome: 'Interruptor duplo: 2 paralelos (three-way)', curto: '2 P', pecas: ['P', 'P'] },
  { id: 'interruptor-si', grupo: G_INT, nome: 'Interruptor duplo: simples + intermediário', curto: 'S+I', pecas: ['S', 'I'] },
  { id: 'interruptor-pi', grupo: G_INT, nome: 'Interruptor duplo: paralelo + intermediário', curto: 'P+I', pecas: ['P', 'I'] },
  { id: 'interruptor-ii', grupo: G_INT, nome: 'Interruptor duplo: 2 intermediários (four-way)', curto: '2 I', pecas: ['I', 'I'] },
  { id: 'interruptor-sss', grupo: G_INT, nome: 'Interruptor triplo: 3 simples', curto: '3 S', pecas: ['S', 'S', 'S'] },
  { id: 'interruptor-ssp', grupo: G_INT, nome: 'Interruptor triplo: 2 simples + 1 paralelo', curto: '2S+P', pecas: ['S', 'S', 'P'] },
  { id: 'interruptor-spp', grupo: G_INT, nome: 'Interruptor triplo: 1 simples + 2 paralelos', curto: 'S+2P', pecas: ['S', 'P', 'P'] },
  { id: 'interruptor-ppp', grupo: G_INT, nome: 'Interruptor triplo: 3 paralelos (three-way)', curto: '3 P', pecas: ['P', 'P', 'P'] },
  // Interruptor + tomada (a de 10 A do simples ja existia: 'interruptor-tomada')
  comTomada('interruptor-s-t', 'Interruptor simples', 'S', ['S'])[1],
  ...comTomada('interruptor-p-t', 'Paralelo (three-way)', 'P', ['P']),
  ...comTomada('interruptor-i-t', 'Intermediário (four-way)', 'I', ['I']),
  ...comTomada('interruptor-ss-t', '2 simples', '2S', ['S', 'S']),
  ...comTomada('interruptor-sp-t', 'Simples + paralelo', 'S+P', ['S', 'P']),
  ...comTomada('interruptor-pp-t', '2 paralelos (three-way)', '2P', ['P', 'P']),
  ...comTomada('interruptor-s-tt', 'Interruptor simples', 'S', ['S'], 2),
  ...comTomada('interruptor-p-tt', 'Paralelo (three-way)', 'P', ['P'], 2),
  // Tomadas (a dupla de 10 A ja existia: 'tomada-dupla')
  { id: 'tomada-dupla-20', grupo: G_TOM, nome: 'Tomada dupla 20 A', curto: '2T 20A', pecas: ['T20', 'T20'] },
  { id: 'tomada-dupla-mista', grupo: G_TOM, nome: 'Tomada dupla: 10 A + 20 A', curto: 'T10+20', pecas: ['T10', 'T20'] },
  { id: 'tomada-tripla-10', grupo: G_TOM, nome: 'Tomada tripla 10 A', curto: '3T 10A', pecas: ['T10', 'T10', 'T10'] },
  { id: 'tomada-tripla-20', grupo: G_TOM, nome: 'Tomada tripla 20 A', curto: '3T 20A', pecas: ['T20', 'T20', 'T20'] },
  // Caixa 4x4 (duas colunas)
  { id: 'tomada-quadrupla-10', grupo: G_44, caixa: '4x4', nome: '4 tomadas 10 A (4×4)', curto: '4T 10A', pecas: ['T10', 'T10', 'T10', 'T10'] },
  { id: 'tomada-quadrupla-20', grupo: G_44, caixa: '4x4', nome: '4 tomadas 20 A (4×4)', curto: '4T 20A', pecas: ['T20', 'T20', 'T20', 'T20'] },
  { id: 'interruptor-ss-tt', grupo: G_44, caixa: '4x4', nome: '2 simples + 2 tomadas 10 A (4×4)', curto: '2S+2T', pecas: ['S', 'S', 'T10', 'T10'] },
  { id: 'interruptor-pp-tt', grupo: G_44, caixa: '4x4', nome: '2 paralelos + 2 tomadas 10 A (4×4)', curto: '2P+2T', pecas: ['P', 'P', 'T10', 'T10'] },
  { id: 'interruptor-ssss', grupo: G_44, caixa: '4x4', nome: '4 interruptores simples (4×4)', curto: '4 S', pecas: ['S', 'S', 'S', 'S'] },
  { id: 'interruptor-pppp', grupo: G_44, caixa: '4x4', nome: '4 paralelos (three-way) (4×4)', curto: '4 P', pecas: ['P', 'P', 'P', 'P'] },
  { id: 'interruptor-ssssss', grupo: G_44, caixa: '4x4', nome: '6 interruptores simples (4×4)', curto: '6 S', pecas: ['S', 'S', 'S', 'S', 'S', 'S'] },
];
/** Modulos que ja existiam: os bornes continuam com os nomes dos saves (saem iguais pelas regras de nome acima). */
const ANTIGAS = [
  { id: 'interruptor-simples', pecas: ['S'] },
  { id: 'interruptor-paralelo', pecas: ['P'] },
  { id: 'interruptor-intermediario', pecas: ['I'] },
  { id: 'interruptor-duplo', pecas: ['S', 'S'] },
  { id: 'interruptor-tomada', pecas: ['S', 'T10'] },
  { id: 'tomada-dupla', pecas: ['T10', 'T10'] },
];

/** Centro (cm) e altura de cada peca. */
function lugares(pecas, caixa) {
  const P = PASSO_POSICAO_CM;
  const coluna = (n, x) => (n === 1 ? [{ x, y: 0, alturaCm: P }] : n === 2 ? [P, -P].map((y) => ({ x, y, alturaCm: P })) : [P, 0, -P].map((y) => ({ x, y, alturaCm: P })));
  if (caixa === '4x4') return [...coluna(pecas.length / 2, -COLUNA_4X4_CM), ...coluna(pecas.length / 2, COLUNA_4X4_CM)];
  // Uma tecla e uma tomada: a tomada usa as duas posicoes de baixo.
  if (pecas.length === 2 && PECAS[pecas[0]].tipo !== 'tomada' && PECAS[pecas[1]].tipo === 'tomada') return [{ x: 0, y: P, alturaCm: P }, { x: 0, y: -P / 2, alturaCm: 2 * P, grande: true }];
  return coluna(pecas.length, 0);
}
/** 'de cima', 'do meio, à direita'... entre as pecas do mesmo tipo (teclas ou tomadas); '' se for a unica. */
function nomePosicao(q, irmas) {
  if (irmas.length < 2) return '';
  const linhas = irmas.filter((k) => k.x === q.x).sort((a, b) => b.y - a.y);
  const i = linhas.indexOf(q);
  const linha = linhas.length < 2 ? '' : i === 0 ? 'de cima' : i === linhas.length - 1 ? 'de baixo' : 'do meio';
  const coluna = new Set(irmas.map((k) => k.x)).size < 2 ? '' : q.x < 0 ? 'à esquerda' : 'à direita';
  return [linha, coluna].filter(Boolean).join(', ');
}
function montarPartes({ pecas, caixa }) {
  const pos = lugares(pecas, caixa);
  const nTeclas = pecas.filter((c) => PECAS[c].tipo !== 'tomada').length;
  const nTomadas = pecas.length - nTeclas;
  let k = 0, t = 0;
  const partes = pecas.map((c, i) => {
    const p = PECAS[c];
    const base = { codigo: c, tipo: p.tipo, nome: p.nome, grande: false, ...pos[i] };
    if (p.tipo === 'tomada') {
      t += 1;
      const n = nTomadas > 1 ? t : '';
      return { ...base, tomada: t, correnteA: p.correnteA, bornes: BORNES_TOMADA(base.grande).map((b) => ({ ...b, local: b.nome, nome: `${b.nome}${n}`, rotulo: `${b.nome === 'F' && nTeclas ? 'F' : b.rotulo}${n}` })) }; // com tecla ao lado, 'F' (o 'L' e da tecla)
    }
    k += 1;
    return { ...base, tecla: k, bornes: p.bornes.map((b) => {
      const [nome, rotulo] = nTeclas > 1 ? VARIAS[b.nome](k) : [b.nome, b.rotulo];
      return { ...b, local: b.nome, nome, rotulo };
    }) };
  });
  for (const q of partes) q.posicao = nomePosicao(q, partes.filter((x) => !!x.tecla === !!q.tecla));
  return partes;
}

/** Conjuntos novos: [{ id, grupo, nome, curto, caixa: '4x2'|'4x4', pecas, partes }]. */
export const CONJUNTOS = Object.freeze(RECEITAS.map((r) => Object.freeze({ caixa: '4x2', ...r, partes: montarPartes(r) })));
const PARTES = new Map([...ANTIGAS.map((r) => [r.id, montarPartes(r)]), ...CONJUNTOS.map((c) => [c.id, c.partes])]);
const POR_ID = new Map(CONJUNTOS.map((c) => [c.id, c]));
export const conjuntoDe = (tipo) => POR_ID.get(tipo) ?? null;

/** Entradas de MODULOS (montagem.js) dos conjuntos novos: { [tipo]: { nome, bornes: [{ nome, rotulo, papel, pos (mm) }] } }. */
export const MODULOS_CONJUNTOS = Object.freeze(Object.fromEntries(CONJUNTOS.map((c) => [c.id, {
  nome: c.nome,
  bornes: c.partes.flatMap((q) => q.bornes.map((b) => ({ nome: b.nome, rotulo: b.rotulo, papel: b.papel, pos: { x: Math.round((q.x + b.x) * 10), y: Math.round((q.y + b.y) * 10) } }))),
}])));

// ---------- consultas (valem para os modulos novos e os de antes) ----------
const TOMADA_AVULSA = { codigo: 'T10', tipo: 'tomada', nome: 'Tomada', x: 0, y: 0, alturaCm: 2 * PASSO_POSICAO_CM, grande: true, tomada: 1, posicao: '', bornes: BORNES_TOMADA(true).map((b) => ({ ...b, local: b.nome })) };
/**
 * Pecas do modulo de uma caixa, de cima para baixo: [{ tipo: 'simples'|'paralelo'|'intermediario'|'bipolar'|
 * 'bipolar-paralelo'|'tomada', tecla (1..n) ou tomada (1..n), correnteA, x, y, alturaCm (cm, do centro da caixa), grande,
 * posicao ('de cima'...), bornes: [{ nome (no modulo), local (na peca), rotulo, papel, polo }] }]. Bocal, chuveiro etc.: [].
 */
export function partesDoModulo(mod) {
  if (!mod) return [];
  if (mod.tipo === 'tomada') return [{ ...TOMADA_AVULSA, correnteA: Number(mod.correnteA) || 10 }];
  return PARTES.get(mod.tipo) ?? [];
}
export const teclasDe = (mod) => partesDoModulo(mod).filter((q) => q.tecla);
export const tomadasDe = (mod) => partesDoModulo(mod).filter((q) => q.tomada);
export const temTomada = (mod) => tomadasDe(mod).length > 0;
export const temTecla = (mod) => teclasDe(mod).length > 0;
/** Caixa que o modulo pede ('4x4' so nos conjuntos de duas colunas) e se ele cabe na caixa. */
export const caixaDoModulo = (mod) => POR_ID.get(mod?.tipo)?.caixa ?? '4x2';
// Rodada 32: a caixa de passagem 20x20 nao recebe tomada nem interruptor (so emendas).
export const cabeNaCaixa = (mod, tipoCaixa) => tipoCaixa !== '20x20' && (caixaDoModulo(mod) !== '4x4' || tipoCaixa === '4x4');
/** Peca onde esta o borne (nome no modulo): indice em partesDoModulo, ou -1. */
export const parteDoBorne = (mod, nome) => partesDoModulo(mod).findIndex((q) => q.bornes.some((b) => b.nome === nome));

/** Troca de posicao (1 <-> 2) em vez de ligar e desligar? */
export const trocaPosicao = (parte) => parte?.tipo === 'paralelo' || parte?.tipo === 'intermediario' || parte?.tipo === 'bipolar-paralelo';
/**
 * Posicao guardada em energia.interruptores: uma tecla = true/false (simples, bipolar) ou 1/2 (paralelo, intermediario);
 * varias teclas = bits (bit 1 = tecla 1, bit 2 = tecla 2...). teclaAcionada le qualquer um dos formatos.
 */
export function teclaAcionada(mod, valor, tecla = 1) {
  const teclas = teclasDe(mod);
  if (teclas.length > 1) return !!((Number(valor) || 0) & (1 << (tecla - 1)));
  return trocaPosicao(teclas[0]) ? valor === 2 : !!valor;
}
/** Valor padronizado da posicao (o que a cena le). */
export function normalizarPosicao(mod, valor) {
  const teclas = teclasDe(mod);
  if (teclas.length > 1) return Number(valor) || 0;
  return trocaPosicao(teclas[0]) ? (valor === 2 ? 2 : 1) : !!valor;
}
/** Valor novo ao acionar a tecla. Sem `tecla`, num conjunto, cada toque muda uma so (1; 1 e 2; 2; nenhuma...). */
export function acionarTecla(mod, valor, tecla = null) {
  const teclas = teclasDe(mod);
  if (teclas.length > 1) {
    const v = Number(valor) || 0;
    if (tecla) return v ^ (1 << (tecla - 1));
    let i = 0; // codigo de Gray: de um passo para o outro so uma tecla se mexe
    const total = 1 << teclas.length;
    while (i < total && (i ^ (i >> 1)) !== v) i += 1;
    const n = (i + 1) % total;
    return n ^ (n >> 1);
  }
  return trocaPosicao(teclas[0]) ? (valor === 2 ? 1 : 2) : !valor;
}
/** Contatos da tecla: [{ a, b (bornes do modulo), fechada }] (um por contato fisico). */
export function contatosDaTecla(parte, acionada) {
  const n = Object.fromEntries(parte.bornes.map((b) => [b.local, b.nome]));
  const c = (a, b, fechada) => ({ a: n[a], b: n[b], fechada });
  switch (parte.tipo) {
    case 'simples': return [c('L', 'R', acionada)];
    case 'paralelo': return [c('C', 'R1', !acionada), c('C', 'R2', acionada)];
    case 'intermediario': return acionada ? [c('A1', 'B2', true), c('A2', 'B1', true)] : [c('A1', 'B1', true), c('A2', 'B2', true)];
    case 'bipolar': return [c('L1', 'R1', acionada), c('L2', 'R2', acionada)];
    case 'bipolar-paralelo': return [c('C1', 'R1a', !acionada), c('C1', 'R1b', acionada), c('C2', 'R2a', !acionada), c('C2', 'R2b', acionada)];
    default: return [];
  }
}
/** A peca na mira: dx, dy em cm a partir do centro da caixa (dx para a direita de quem olha). null se nao tem pecas. */
export function parteMirada(mod, dx, dy) {
  let melhor = null, dist = Infinity;
  for (const q of partesDoModulo(mod)) {
    // Distancia ate a borda da peca (0 = dentro); empate: a de centro mais perto.
    const fora = Math.max(0, Math.abs(dx - q.x) - 2.2) + Math.max(0, Math.abs(dy - q.y) - q.alturaCm / 2);
    const d = fora * 100 + Math.hypot(dx - q.x, dy - q.y);
    if (d < dist) [dist, melhor] = [d, q];
  }
  return melhor;
}

/** Preco do modulo sem suporte e espelho: o do catalogo; conjunto novo = soma das pecas + o acrescimo do conjunto. */
export function precoModulo(mod, regras) {
  const cat = regras.montagem.catalogo.modulos;
  if (mod.tipo === 'tomada') return cat.tomada.precoPorCorrente[mod.correnteA] ?? 0;
  const extra = regras.livre?.precos?.modulos ?? {};
  const pronto = extra[mod.tipo] ?? cat[mod.tipo]?.preco;
  if (pronto != null) return pronto;
  const daPeca = (q) => (q.tomada ? cat.tomada.precoPorCorrente[q.correnteA] : extra[`interruptor-${q.tipo}`] ?? cat[`interruptor-${q.tipo}`]?.preco) ?? 0;
  const partes = partesDoModulo(mod);
  return partes.length ? Math.round((partes.reduce((s, q) => s + daPeca(q), 0) + (regras.livre?.precos?.conjuntoAcrescimo ?? 0)) * 100) / 100 : 0;
}
