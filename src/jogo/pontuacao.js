// Pontuacao: seguranca, custo de material e tempo. Funcoes puras (sem three.js, sem DOM).
// Pesos, precos e sobras vem de regras.json (pontuacao, precos, sobrasFioM).
import { rotaCircuito, contarDRs } from './circuitos.js';
import { comprimentoM as comprimentoEletrodutoM, distanciasAoQuadro } from './tracado.js';
import { criarEstado } from './estado.js';
import { montarExemploMontado } from './exemplo.js';
import { resultadoDoTeste } from './teste.js';
import { montagemDe, temEspelho, MODULOS, TIPOS_COMPONENTE } from './montagem.js';
import { ehModoLivre } from './normaComodos.js';

const arred2 = (v) => Math.round(v * 100) / 100;
const limitar = (v) => Math.max(0, Math.min(100, v));

/** 100 menos as penalidades de cada falha (por tipo) e de cada aviso. Minimo 0. */
export function notaSeguranca(resultado, regras) {
  const pen = regras.pontuacao.penalidadeSeguranca;
  const perda = resultado.falhas.reduce((s, f) => s + (pen[f.tipo] ?? 0), 0) + (resultado.avisos?.length ?? 0) * pen.aviso;
  return limitar(100 - perda);
}

/** Ate `notaCheiaAteRazao` x referencia = 100; cai em linha reta ate 0 em `notaZeroEmRazao` x referencia. */
export function notaCusto(custo, referencia, regras) {
  const { notaCheiaAteRazao: a, notaZeroEmRazao: b } = regras.pontuacao.custo;
  if (!(referencia > 0)) return 100;
  const r = custo / referencia;
  if (r <= a) return 100;
  return limitar(Math.round(((b - r) / (b - a)) * 1000) / 10);
}

export function notaTempo(segundos, regras) {
  const { notaCheiaAteMin: a, notaZeroEmMin: b } = regras.pontuacao.tempo;
  const min = segundos / 60;
  if (min <= a) return 100;
  return limitar(Math.round(((b - min) / (b - a)) * 1000) / 10);
}

/** Nome e preco (R$) de um componente do trilho no catalogo (regras.json -> montagem.catalogo.quadro). */
export function itemDoComponente(c, regras) {
  const cat = regras.montagem.catalogo.quadro;
  const a = String(c.correnteA);
  if (c.tipo === 'disjuntor') return { chave: `${c.polos}P-${c.curva}-${a}`, descricao: `Disjuntor ${c.polos}P curva ${c.curva} ${a} A`, preco: cat.disjuntor.precos[String(c.polos)]?.[c.curva]?.[a] };
  if (c.tipo === 'dr') return { chave: `dr-${a}`, descricao: `DR bipolar ${a} A ${c.sensibilidadeMa} mA`, preco: cat.dr.precos[a] };
  if (c.tipo === 'idr') return { chave: `idr-${a}`, descricao: `Disjuntor DR (DDR) ${a} A ${c.sensibilidadeMa} mA`, preco: cat.idr.precos[a] };
  return { chave: c.tipo, descricao: cat[c.tipo]?.nome ?? TIPOS_COMPONENTE[c.tipo]?.nome ?? c.tipo, preco: cat[c.tipo]?.preco };
}

/** Nome e preco (R$) de um modulo de caixa no catalogo (regras.json -> montagem.catalogo.modulos). */
export function itemDoModulo(m, regras) {
  const cat = regras.montagem.catalogo.modulos[m.tipo] ?? {};
  if (m.tipo === 'tomada') return { chave: `tomada-${m.correnteA}`, descricao: `${cat.nome ?? 'Tomada'} ${m.correnteA} A`, preco: cat.precoPorCorrente?.[String(m.correnteA)] };
  return { chave: m.tipo, descricao: cat.nome ?? MODULOS[m.tipo]?.nome ?? m.tipo, preco: cat.preco };
}

/**
 * Lista de material e custo (R$): eletroduto por diametro, fio por secao (comprimento do trajeto x
 * condutores + sobras nas caixas e no quadro), caixas por tipo, modulos, suportes e espelhos montados
 * (etapa 7) e os componentes do trilho (etapa 8). Sem nada no trilho, conta os disjuntores e DR
 * dimensionados na prancheta (o DR geral conta uma vez), para a estimativa antes da montagem.
 * @returns {{ itens: [{ grupo, chave, descricao, quantidade, unidade, precoUnitario, total }], total }}
 */
export function custoMaterial(estado, fase, regras) {
  const inst = estado.instalacao;
  const precos = regras.precos;
  const sobra = regras.sobrasFioM;
  const somar = (mapa, chave, q) => mapa.set(chave, (mapa.get(chave) || 0) + q);
  const eletroduto = new Map();
  for (const e of inst.eletrodutos) somar(eletroduto, e.diametroMm, comprimentoEletrodutoM(e));
  const fio = new Map();
  const dist = distanciasAoQuadro(estado, fase);
  for (const c of inst.circuitos) {
    const rota = rotaCircuito(estado, fase, c.id, dist);
    const porCondutor = rota.fioM + rota.caixas.length * sobra.porCaixa + sobra.quadro;
    for (const k of c.condutores || []) if (k.secaoMm2 > 0) somar(fio, k.secaoMm2, porCondutor);
  }
  const caixas = new Map();
  for (const c of inst.caixas || []) somar(caixas, c.tipo, 1);
  const montagem = montagemDe(estado);
  const modulos = new Map(); // chave -> { descricao, preco, n }
  const acab = new Map();
  const juntar = (mapa, it) => mapa.set(it.chave, { ...it, n: (mapa.get(it.chave)?.n ?? 0) + 1 });
  for (const cx of inst.caixas || []) {
    const mc = montagem.caixas[cx.id];
    if (!mc?.modulo) continue;
    juntar(modulos, itemDoModulo(mc.modulo, regras));
    const cat = regras.montagem.catalogo;
    if (cat.modulos[mc.modulo.tipo]?.suporte && cat.acabamento.suporte[cx.tipo] != null) juntar(acab, { chave: `suporte-${cx.tipo}`, descricao: `Suporte ${cx.tipo}`, preco: cat.acabamento.suporte[cx.tipo] });
    if (mc.espelho && temEspelho(mc.modulo.tipo) && cat.acabamento.espelho[cx.tipo] != null) juntar(acab, { chave: `espelho-${cx.tipo}`, descricao: `Espelho ${cx.tipo}`, preco: cat.acabamento.espelho[cx.tipo] });
  }
  const trilho = montagem.quadro.trilho;
  const componentes = new Map();
  for (const t of trilho) juntar(componentes, itemDoComponente(t.componente, regras));
  const disj = new Map();
  if (!trilho.length) for (const c of inst.circuitos) if (c.disjuntorA > 0) somar(disj, c.disjuntorA, 1);
  const drs = trilho.length ? { proprios: 0, geral: 0 } : contarDRs(inst.circuitos);

  const itens = [];
  const item = (grupo, chave, descricao, quantidade, unidade, preco) => {
    const q = unidade === 'm' ? arred2(quantidade) : quantidade;
    itens.push({ grupo, chave: String(chave), descricao, quantidade: q, unidade, precoUnitario: preco ?? 0, total: arred2(q * (preco ?? 0)) });
  };
  const ordem = (m) => [...m].sort((a, b) => (typeof a[0] === 'number' ? a[0] - b[0] : String(a[0]).localeCompare(String(b[0]))));
  for (const [d, m] of ordem(eletroduto)) item('eletroduto', d, `Eletroduto corrugado Ø ${d} mm`, m, 'm', precos.eletrodutoPorM[String(d)]);
  for (const [s, m] of ordem(fio)) item('fio', s, `Cabo flexível ${String(s).replace('.', ',')} mm²`, m, 'm', precos.fioPorM[String(s)]);
  for (const [t, n] of ordem(caixas)) item('caixa', t, `Caixa ${t}`, n, 'un', precos.caixa[t]);
  for (const [, m] of ordem(modulos)) item('modulo', m.chave, m.descricao, m.n, 'un', m.preco);
  for (const [, m] of ordem(acab)) item('acabamento', m.chave, m.descricao, m.n, 'un', m.preco);
  const grupoDe = (chave) => (chave.startsWith('dr-') ? 'dr' : chave.startsWith('idr-') ? 'idr' : chave === 'dps' ? 'dps' : 'disjuntor');
  for (const [, m] of ordem(componentes)) item(grupoDe(m.chave), m.chave, m.descricao, m.n, 'un', m.preco);
  for (const [a, n] of ordem(disj)) item('disjuntor', a, `Disjuntor ${a} A`, n, 'un', precos.disjuntor[String(a)]);
  if (drs.proprios) item('dr', 'dr', 'DR 30 mA (próprio do circuito)', drs.proprios, 'un', precos.dr);
  if (drs.geral) item('dr', 'dr-geral', 'DR 30 mA (geral do quadro)', drs.geral, 'un', precos.dr);
  return { itens, total: arred2(itens.reduce((s, i) => s + i.total, 0)) };
}

let cacheReferencia = null;
/** Custo da instalacao de referencia (src/jogo/exemplo.js), montada do zero ate o quadro. */
export function custoReferencia(fase, regras) {
  if (cacheReferencia?.fase === fase && cacheReferencia.regras === regras) return cacheReferencia.valor;
  const valor = custoMaterial(montarExemploMontado(criarEstado(fase), fase), fase, regras).total;
  cacheReferencia = { fase, regras, valor };
  return valor;
}

/**
 * Notas ponderadas. Reprovada se o motor reprovou, mesmo com nota.
 * Modo livre (casa sem pedido): nao ha obra de referencia nem prazo; custo e tempo ficam null e a nota final
 * e a de seguranca (VALIDACAO.md, item 60).
 */
export function calcularPontuacao({ resultado, custo, referencia, tempoS, regras, modoLivre = false }) {
  const p = regras.pontuacao.pesos;
  const seguranca = notaSeguranca(resultado, regras);
  if (modoLivre) return { aprovado: resultado.aprovado, seguranca, custo: null, tempo: null, final: seguranca, modoLivre: true };
  const custoNota = notaCusto(custo, referencia, regras);
  const tempo = notaTempo(tempoS, regras);
  const final = Math.round((seguranca * p.seguranca + custoNota * p.custo + tempo * p.tempo) * 10) / 10;
  return { aprovado: resultado.aprovado, seguranca, custo: custoNota, tempo, final };
}

/** Tudo o que a tela final mostra. */
export function avaliarObra(estado, fase, regras, tempoS) {
  const resultado = resultadoDoTeste(estado, fase, regras);
  const material = custoMaterial(estado, fase, regras);
  const modoLivre = ehModoLivre(fase);
  const referencia = modoLivre ? null : custoReferencia(fase, regras);
  const pontuacao = calcularPontuacao({ resultado, custo: material.total, referencia, tempoS, regras, modoLivre });
  return { resultado, material, referencia, pontuacao, tempoS };
}
