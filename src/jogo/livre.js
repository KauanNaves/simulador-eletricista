// Modo Livre (sandbox): pecas colocadas livremente, eletrodutos, fios soltos de bitola/cor escolhida, energia ao vivo
// e orcamento. Puro (sem three.js, sem DOM). Contrato: docs/LIVRE.md.
// Reaproveita o formato da Obra guiada (instalacao + montagem) para a cena e o close funcionarem iguais; os fios
// do sandbox ficam em estado.livre.fios e montagem.fiosDaObra devolve as pontas deles (estado.modo === 'livre').
import { superficieEm, encaixar, proximoId, idCaixa, pontoProximo, NOME_PONTO, FOLGA_TOPO_BALCAO_CM, ERRO_PILAR } from './obra.js';
import { nomeBaixa } from './planta/catalogo.js';
import { QUADRO_ID, PADRAO_ID, grafoEletrodutos, comprimentoM, iniciarTracado, adicionarPassagem, concluirTracado } from './tracado.js';
import {
  QUADRO, MODULOS, QUADRO_PADRAO, temEspelho, criarMontagem, montagemDe, bornesDoQuadro, encaixarComponente,
  removerComponente, ondeDoBorne, funcaoDaCor, penteDoTrilho, bornesDoLugar, emendaDoBorne, VIAS_CONECTOR,
  PADRAO_LUGAR, FUROS_BARRAMENTO, POLOS_PENTE, PASSO_FURO_MM, pinosDoPente, bornesDoBarramento, GEOMETRIA_QUADRO,
  fasesDoPadrao, PASSO_TRILHO, trilhosDoQuadro, trilhoDaPosicao, cabeNoTrilho, posicoesDoTrilho, ehBloco, gruposDoBloco, blocoDoBorne,
  emendasDe, ESCALA_CONECTOR_QUADRO, MAX_CONECTORES_QUADRO, CORES_BORNE, MODULOS_DOS_BORNES, bornesDaCaixa,
} from './montagem.js';
import { areaCaboMm2, areaInternaEletrodutoMm2, limiteOcupacao } from '../../motor/calculos.js';
import { resolverRede } from './rede.js';
import { pulsoTermico, limitesDe, chaveRegistro } from './termica.js';
import { aparelhoDaTomada, aparelhosDoPonto, cargaPrevistaVA, cargasDoPonto, detalharTomadas, pontoDaChave, semPonto, tomadasDoModulo } from './aparelhos.js';
import { CONJUNTOS, partesDoModulo, teclasDe, temTomada, cabeNaCaixa, parteDoBorne, teclaAcionada, normalizarPosicao, acionarTecla, contatosDaTecla, precoModulo } from './conjuntos.js';
import { polar, comoCx, subtrair, abs } from './complexo.js';
import { etiquetasDoSave } from './etiquetas.js';
import { minimoTomadasVA } from './normaComodos.js';
import { acertarDanos, borneQueimado, modoDaProtecao, contatosEntreFios, danosDoSave } from './danos.js';

export const MODO_LIVRE = 'livre';
/** Disjuntor do padrao de entrada (acionavel com a mao no padrao). Nao ha geral automatico: o geral e do jogador. */
export const PADRAO_LIVRE = 'PADRAO';
/** Lugar dos fios que chegam no padrao de entrada (no do conduite: PADRAO_ID = 'PD'). */
export const LUGAR_PADRAO = 'padrao';
export const ehLivre = (estado) => estado?.modo === MODO_LIVRE;

// ---------- casa do zero: padrao de entrada e quadro do jogador ----------
const NORMAL_LADO = { '+z': { x: 0, y: 0, z: 1 }, '-z': { x: 0, y: 0, z: -1 }, '+x': { x: 1, y: 0, z: 0 }, '-x': { x: -1, y: 0, z: 0 } };
const ladoDaNormal = (n) => (n.z === 1 ? '+z' : n.z === -1 ? '-z' : n.x === 1 ? '+x' : '-x');
const foraDasAreas = (fase, x, z) => !fase.geometria.areas.some((a) => x >= a.x && x <= a.x + a.larguraCm && z >= a.z && z <= a.z + a.profundidadeCm);

/** Entrada do padrao na face interna (x, z) com a normal para dentro, se a parede for externa. */
function entradaEm(fase, x, z, normal, P, origem) {
  const esp = fase.geometria.espessuraParedeCm ?? 15;
  const y = Math.min(P.alturaEntradaCm, fase.peDireitoCm - 20);
  const sup = superficieEm(fase, { x, y, z });
  if (!sup || sup.tipo !== 'parede' || sup.pilar || sup.normal.x !== normal.x || sup.normal.z !== normal.z) return null;
  if (!foraDasAreas(fase, x - normal.x * (esp + 6), z - normal.z * (esp + 6))) return null; // parede interna
  const p = encaixar(fase, { x, y, z }, sup);
  return { ...p, normal: { ...normal }, comodo: sup.comodo, origem, fora: { x: p.x - normal.x * esp, z: p.z - normal.z * esp, normal: { x: -normal.x || 0, y: 0, z: -normal.z || 0 } } };
}

/**
 * Padrao de entrada da casa: { x, y, z, normal (para dentro), comodo, origem, fora: { x, z, normal } } ou null.
 * 1o: onde a planta tinha o quadro (sugestao do editor / banheiro), se a parede for externa; 2o: parede externa ao
 * lado da porta de entrada (afastamentoPortaCm da porta). A caixa de medicao fica do lado de fora (fora).
 */
export function padraoDaFase(fase, P) {
  const q = fase.geometria.quadroSugerido ?? fase.geometria.quadro;
  if (q && NORMAL_LADO[q.voltadoPara]) {
    const r = entradaEm(fase, q.x, q.z, NORMAL_LADO[q.voltadoPara], P, 'quadro-da-planta');
    if (r) return r;
  }
  const aberturas = fase.geometria.aberturas ?? [];
  const portas = [aberturas.find((a) => a.id === fase.entrada?.portaId), ...aberturas.filter((a) => a.tipo === 'porta' && a.externa)].filter(Boolean);
  for (const a of portas) {
    const esp = a.espessuraCm ?? fase.geometria.espessuraParedeCm ?? 15;
    for (const d of [a.fim + P.afastamentoPortaCm, a.inicio - P.afastamentoPortaCm, a.fim + 2 * P.afastamentoPortaCm, a.inicio - 2 * P.afastamentoPortaCm]) {
      for (const s of [1, -1]) {
        const face = a.linha + (s * esp) / 2;
        const r = a.eixo === 'x' ? entradaEm(fase, d, face, { x: 0, y: 0, z: s }, P, 'porta-de-entrada') : entradaEm(fase, face, d, { x: s, y: 0, z: 0 }, P, 'porta-de-entrada');
        if (r) return r;
      }
    }
  }
  return null;
}

/**
 * Fase do Livre "do zero": sem quadro (o jogador instala), com o padrao de entrada (geometria.padrao) e a
 * sugestao da planta guardada em geometria.quadroSugerido. Chamar uma vez por partida (idempotente).
 */
export function prepararFaseLivre(fase, regras) {
  if (fase.livreDoZero) return fase;
  const g = fase.geometria;
  const base = { ...fase, geometria: { ...g, quadroSugerido: g.quadro ?? null } };
  // Obra na fase da eletrica: sem loucas no banheiro pronto (a casa do editor ja vem sem moveis: construir.js).
  return { ...base, livreDoZero: true, geometria: { ...base.geometria, quadro: null, bancada: null, vaso: null, padrao: padraoDaFase(base, regras.livre.padrao) } };
}

/** Quadro instalado pelo jogador no formato de fase.geometria.quadro (o 3D e o tracado leem esse formato). */
export function geometriaQuadro(q) {
  return { comodo: q.comodo, paredeId: null, x: q.posicao.x, z: q.posicao.z, yCentroCm: q.posicao.y, larguraCm: q.larguraCm, alturaCm: q.alturaCm, profundidadeCm: q.profundidadeCm, voltadoPara: ladoDaNormal(q.normal), modulos: q.modulos, ...(q.porFileira ? { porFileira: q.porFileira } : {}), livre: true };
}
const memoFase = new WeakMap();
/** A fase com o quadro do jogador (ou sem quadro). Mesmo objeto enquanto o quadro nao muda. */
export function faseDoLivre(fase, estado) {
  const q = estado?.livre?.quadro ?? null;
  const trilhos = estado?.montagem?.quadro?.trilhos ?? null; // rodada 32: o 3D refaz a tampa quando um trilho muda
  const m = memoFase.get(fase);
  if (m && m.q === q && m.trilhos === trilhos) return m.valor;
  const valor = { ...fase, geometria: { ...fase.geometria, quadro: q ? { ...geometriaQuadro(q), ...(trilhos?.length ? { trilhos } : {}) } : null } };
  memoFase.set(fase, { q, trilhos, valor });
  return valor;
}

// ---------- catalogo (menu de equipamentos) ----------
/** Rodada 27: conjuntos de teclas e tomadas (conjuntos.js) do grupo, no formato de PONTOS_LIVRES. */
const doGrupo = (grupo) => Object.fromEntries(CONJUNTOS.filter((c) => c.grupo === grupo).map((c) => [c.id, { nome: c.nome, curto: c.curto, grupo, tipo: teclasDe({ tipo: c.id }).length ? 'interruptor' : 'tomada', caixa: c.caixa, modulo: { tipo: c.id }, onde: 'parede' }]));
const G_TOM = 'Tomadas', G_INT = 'Interruptores', G_IT = 'Interruptor + tomada', G_44 = 'Conjuntos em caixa 4×4', G_CAMP = 'Campainha e espelho cego', G_LUZ = 'Luz', G_CH = 'Chuveiro';
/** Pontos: o que nasce ao clicar na parede/laje (caixa chumbada + modulo parafusado). A ordem e a do menu. */
export const PONTOS_LIVRES = Object.freeze({
  'tomada-10': { nome: 'Tomada 10 A', grupo: G_TOM, tipo: 'tomada', caixa: '4x2', modulo: { tipo: 'tomada', correnteA: 10 }, onde: 'parede' },
  'tomada-20': { nome: 'Tomada 20 A', grupo: G_TOM, tipo: 'tomada', caixa: '4x2', modulo: { tipo: 'tomada', correnteA: 20 }, onde: 'parede' },
  // Rodada 16 (arsenal): modulos combinados num 4x2 (no close da caixa da para trocar por outra combinacao).
  'tomada-dupla': { nome: 'Tomada dupla 10 A', grupo: G_TOM, tipo: 'tomada', caixa: '4x2', modulo: { tipo: 'tomada-dupla' }, onde: 'parede' },
  ...doGrupo(G_TOM),
  'interruptor-simples': { nome: 'Interruptor simples', grupo: G_INT, tipo: 'interruptor', caixa: '4x2', modulo: { tipo: 'interruptor-simples' }, onde: 'parede' },
  'interruptor-paralelo': { nome: 'Interruptor paralelo (three-way)', grupo: G_INT, tipo: 'interruptor', caixa: '4x2', modulo: { tipo: 'interruptor-paralelo' }, onde: 'parede' },
  // Rodada 16 (arsenal): intermediario para 3 ou mais pontos (entre dois paralelos).
  'interruptor-intermediario': { nome: 'Interruptor intermediário (four-way)', grupo: G_INT, tipo: 'interruptor', caixa: '4x2', modulo: { tipo: 'interruptor-intermediario' }, onde: 'parede' },
  'interruptor-duplo': { nome: 'Interruptor duplo: 2 simples', grupo: G_INT, tipo: 'interruptor', caixa: '4x2', modulo: { tipo: 'interruptor-duplo' }, onde: 'parede' },
  ...doGrupo(G_INT),
  'interruptor-tomada': { nome: 'Interruptor simples + tomada 10 A', grupo: G_IT, tipo: 'interruptor', caixa: '4x2', modulo: { tipo: 'interruptor-tomada' }, onde: 'parede' },
  ...doGrupo(G_IT),
  ...doGrupo(G_44),
  'luz-teto': { nome: 'Lâmpada LED 9 W no teto', grupo: G_LUZ, tipo: 'luz', caixa: 'octogonal', modulo: { tipo: 'bocal', potenciaW: 9, lampada: 'led' }, onde: 'laje' },
  // Rodada 16 (arsenal): lampada com potencia escolhida (a carga da rede e a potencia dela). Sem potencia = 100 W.
  'luz-teto-led-12': { nome: 'Lâmpada LED 12 W no teto', grupo: G_LUZ, tipo: 'luz', caixa: 'octogonal', modulo: { tipo: 'bocal', potenciaW: 12, lampada: 'led' }, onde: 'laje' },
  'luz-teto-led-15': { nome: 'Lâmpada LED 15 W no teto', grupo: G_LUZ, tipo: 'luz', caixa: 'octogonal', modulo: { tipo: 'bocal', potenciaW: 15, lampada: 'led' }, onde: 'laje' },
  'plafon-led-18': { nome: 'Plafon LED 18 W', grupo: G_LUZ, tipo: 'luz', caixa: 'octogonal', modulo: { tipo: 'plafon', potenciaW: 18, lampada: 'led' }, onde: 'laje' },
  // Incandescente e sempre de uma tensao so; LED e plafon sao bivolt (nao existe incandescente bivolt).
  'luz-teto-inc-60-127': { nome: 'Lâmpada incandescente 60 W 127 V no teto', grupo: G_LUZ, tipo: 'luz', caixa: 'octogonal', modulo: { tipo: 'bocal', potenciaW: 60, lampada: 'incandescente', tensaoV: 127 }, onde: 'laje' },
  'luz-teto-inc-60-220': { nome: 'Lâmpada incandescente 60 W 220 V no teto', grupo: G_LUZ, tipo: 'luz', caixa: 'octogonal', modulo: { tipo: 'bocal', potenciaW: 60, lampada: 'incandescente', tensaoV: 220 }, onde: 'laje' },
  'luz-teto-inc-127': { nome: 'Lâmpada incandescente 100 W 127 V no teto', grupo: G_LUZ, tipo: 'luz', caixa: 'octogonal', modulo: { tipo: 'bocal', potenciaW: 100, lampada: 'incandescente', tensaoV: 127 }, onde: 'laje' },
  'luz-teto-inc-220': { nome: 'Lâmpada incandescente 100 W 220 V no teto', grupo: G_LUZ, tipo: 'luz', caixa: 'octogonal', modulo: { tipo: 'bocal', potenciaW: 100, lampada: 'incandescente', tensaoV: 220 }, onde: 'laje' },
  arandela: { nome: 'Arandela LED 9 W (parede)', grupo: G_LUZ, tipo: 'luz', caixa: '4x2', modulo: { tipo: 'bocal', potenciaW: 9, lampada: 'led' }, onde: 'parede' },
  // Rodada 17: chuveiro 220 V (o de antes: 5500 W; no bifasico liga em F1 + F2, sem neutro) ou 127 V (5400 W, F + N).
  chuveiro: { nome: 'Chuveiro 220 V (5500 W)', grupo: G_CH, tipo: 'chuveiro', caixa: '4x2', modulo: { tipo: 'chuveiro' }, onde: 'parede' },
  'chuveiro-127': { nome: 'Chuveiro 127 V (5400 W)', grupo: G_CH, tipo: 'chuveiro', caixa: '4x2', modulo: { tipo: 'chuveiro', tensaoV: 127 }, onde: 'parede' },
  // Rodada 16 (arsenal): campainha = botao pulsador (4x2) + cigarra (4x2), que toca quando tem tensao.
  'botao-campainha': { nome: 'Botão de campainha (pulsador)', grupo: G_CAMP, tipo: 'interruptor', caixa: '4x2', modulo: { tipo: 'pulsador' }, onde: 'parede' },
  campainha: { nome: 'Campainha (cigarra)', grupo: G_CAMP, tipo: 'campainha', caixa: '4x2', modulo: { tipo: 'campainha' }, onde: 'parede' },
  'espelho-cego': { nome: 'Espelho cego (módulo cego)', grupo: G_CAMP, tipo: 'caixa', caixa: '4x2', modulo: { tipo: 'cego' }, onde: 'parede' },
  'caixa-4x2': { nome: 'Caixa 4×2', tipo: 'caixa', caixa: '4x2', modulo: null, onde: 'parede' },
  'caixa-4x4': { nome: 'Caixa 4×4', tipo: 'caixa', caixa: '4x4', modulo: null, onde: 'parede' },
  'caixa-octogonal': { nome: 'Octogonal de laje', tipo: 'caixa', caixa: 'octogonal', modulo: null, onde: 'qualquer' },
  // Rodada 32: caixa so de passagem e derivacao (acima do quadro, por exemplo): muitas emendas e muitos conduites.
  'caixa-20x20': { nome: 'Caixa de passagem 20×20', tipo: 'caixa', caixa: '20x20', modulo: null, onde: 'parede' },
});
export const FERRAMENTAS_LIVRES = Object.freeze({
  mao: 'Mão',
  desencapador: 'Desencapador',
  chave: 'Chave de fenda',
  etiqueta: 'Etiqueta',
  marreta: 'Marreta (abrir parede)',
  remover: 'Remover',
  // Rodada 15 (medicao): ferramentas do eletricista (preco no Material, fora do orcamento da obra).
  multimetro: 'Multímetro',
  detector: 'Detector de tensão',
  testador: 'Testador de tomada',
});
/** Rodada 35: encostar a mao para levar choque (src/jogo/choque.js). Muda o que esta entre o pe e a terra. */
export const ENCOSTAR_LIVRE = Object.freeze({
  descalco: { nome: 'Encostar a mão, descalço', curto: 'Descalço' },
  molhado: { nome: 'Encostar a mão, molhado', curto: 'Molhado' },
  bota: { nome: 'Encostar a mão, de bota', curto: 'De bota' },
});
const NOME_COR = { preto: 'preto', vermelho: 'vermelho', 'azul-claro': 'azul-claro', 'verde-amarelo': 'verde-amarelo', branco: 'branco', verde: 'verde' };
const real = (v) => `R$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const mm2 = (s) => `${String(s).replace('.', ',')} mm²`;

/** Preco de um componente do trilho (catalogo da montagem + extras do Livre para 6 e 63 A). */
export function precoComponente(c, regras) {
  const cat = regras.montagem.catalogo.quadro;
  const extra = regras.livre?.precos?.disjuntorExtra ?? {};
  if (c.tipo === 'disjuntor') return cat.disjuntor.precos[String(c.polos)]?.[c.curva]?.[c.correnteA] ?? extra[String(c.polos)]?.[c.curva]?.[c.correnteA] ?? 0;
  if (c.tipo === 'dr') return cat.dr.precos[c.correnteA] ?? 0;
  if (c.tipo === 'idr') return cat.idr.precos[c.correnteA] ?? 0;
  // Rodada 32: bornes (cada um + tampa e poste + a ponte) e repartidor.
  const B = regras.livre?.precos?.bornes;
  if (c.tipo === 'bornes') return Math.round((B.borne * c.pecas + B.tampaEPoste + (c.ponte ? B.pontePorBorne * c.pecas : 0)) * 100) / 100;
  if (c.tipo === 'repartidor') return B.repartidor;
  return cat.dps.preco ?? 0;
}
/** Rodada 32: preco do trilho a mais (inteiro ou curto; o que vem com o quadro de 2 fileiras ja esta no preco dele). */
export const precoTrilho = (t, regras) => (t.fixo ? 0 : regras.livre.precos.trilho?.[t.curto ? 'curto' : 'inteiro'] ?? 0);
/** Rodada 32: os blocos de derivacao do catalogo: [{ id, nome, curto, componente }]. */
export const BLOCOS_DERIVACAO = Object.freeze([
  ...CORES_BORNE.flatMap((cor) => Object.keys(MODULOS_DOS_BORNES).map(Number).map((pecas) => ({
    id: `bornes:${cor}:${pecas}`, nome: `${pecas} bornes com ponte (${cor === 'azul' ? 'neutro, azul' : 'fase, cinza'})`, componente: { tipo: 'bornes', pecas, ponte: true, cor },
  }))),
  { id: 'bornes:passagem:3', nome: '3 bornes sem ponte (passagem)', componente: { tipo: 'bornes', pecas: 3, ponte: false, cor: 'cinza' } },
  { id: 'repartidor', nome: 'Repartidor 1 entrada, 6 saídas', componente: { tipo: 'repartidor' } },
]);

export const precoBarramento = (b, regras) => regras.livre.precos.barramento?.[b.tipo]?.[b.furos] ?? 0;
export const precoPente = (p, regras) => Math.round((regras.livre.precos.pentePorPolo?.[p.fases] ?? 0) * p.polos * 100) / 100;

export function precoPonto(p, regras) {
  const cat = regras.montagem.catalogo;
  const caixa = regras.precos.caixa[p.caixa] ?? 0;
  const m = p.modulo;
  if (!m) return caixa;
  const ac = (t) => (temEspelho(m.tipo) && m.tipo !== 'chuveiro' ? (cat.acabamento.suporte[t] ?? 0) + (cat.acabamento.espelho[t] ?? 0) : 0);
  let mod = precoModulo(m, regras);
  if (m.tipo === 'bocal' || m.tipo === 'plafon') mod = (cat.modulos[m.tipo]?.preco ?? 0) + (regras.livre?.precos?.lampadas?.[`${m.lampada ?? 'led'}${m.potenciaW ?? 9}`] ?? regras.livre?.precos?.lampada ?? 0);
  else if (m.tipo === 'chuveiro') mod = (cat.modulos.chuveiro.preco ?? 0) + (regras.livre?.precos?.chuveiro ?? 0);
  return caixa + mod + ac(p.caixa === '4x4' ? '4x4' : '4x2');
}

/**
 * Itens do menu: [{ id, categoria: 'quadro'|'pontos'|'infra'|'fios'|'ferramentas', tipo: 'quadro'|'componente'|'ponto'|
 * 'eletroduto'|'fio'|'ferramenta', nome, preco, precoTexto, dados }]. Ids: 'quadro:12', 'dj:1:C:16', 'dr:40', 'idr:20',
 * 'dps', 'ponto:tomada-10', 'eletroduto:25', 'fio:2.5:preto', 'ferr:mao'.
 */
export function catalogoLivre(regras) {
  const L = regras.livre;
  const itens = [];
  const add = (i) => itens.push({ ...i, precoTexto: i.preco != null ? real(i.preco) : '' });
  for (const q of L.quadros) {
    add({ id: `quadro:${q.modulos}`, categoria: 'quadro', grupo: 'Quadro de distribuição (vazio: barramentos vendidos à parte)', tipo: 'quadro', nome: `QDC ${q.modulos} módulos${q.fileiras > 1 ? ` (${q.fileiras} fileiras)` : ''}`, preco: q.preco, dados: { ...q } });
  }
  // Rodada 16: pecas avulsas do quadro (o jogador monta tudo no close do quadro).
  for (const tipo of ['neutro', 'terra']) {
    for (const furos of FUROS_BARRAMENTO) {
      add({ id: `barramento:${tipo}:${furos}`, categoria: 'quadro', grupo: 'Barramentos (neutro azul, terra verde)', tipo: 'pecaQuadro', nome: `Barramento ${tipo === 'neutro' ? 'de neutro (azul)' : 'de terra (verde)'} ${furos} furos`, preco: precoBarramento({ tipo, furos }, regras), dados: { barramento: { tipo, furos } } });
    }
  }
  // Rodada 26: o pente e o barramento de fase; fica junto dos outros barramentos (Kauan nao achou a peca).
  for (const fases of [1, 2]) {
    add({ id: `pente:${fases}`, categoria: 'quadro', grupo: 'Barramento de fase (pente), corta de 2 a 12 polos', tipo: 'pecaQuadro', nome: `Pente ${fases === 1 ? 'monofásico' : 'bifásico'} (barramento de fase)`, preco: L.precos.pentePorPolo[fases], unidade: '/polo', dados: { pente: { fases, polos: 4 } } });
  }
  // Rodada 32: mais trilhos e as pecas de derivar no quadro (bornes com ponte, repartidor; o conector fica em Emendas).
  for (const curto of [false, true]) {
    add({ id: `trilho:${curto ? 'curto' : 'inteiro'}`, categoria: 'quadro', grupo: 'Trilho DIN a mais', tipo: 'pecaQuadro', nome: curto ? 'Trilho curto (6 módulos, para bornes)' : 'Trilho inteiro (disjuntores e bornes)', preco: precoTrilho({ curto }, regras), dados: { trilho: { curto } } });
  }
  for (const b of BLOCOS_DERIVACAO) add({ id: b.id, categoria: 'quadro', grupo: 'Derivação no trilho (bornes e repartidor)', tipo: 'componente', nome: b.nome, preco: precoComponente(b.componente, regras), dados: b.componente });
  // Rodada 19: organizar o quadro (canaleta e tampa cega de reserva).
  add({ id: 'canaleta', categoria: 'quadro', grupo: 'Organização do quadro', tipo: 'pecaQuadro', nome: 'Canaleta para quadro', preco: L.precos.canaleta?.preco ?? 0, dados: { canaleta: true } });
  add({ id: 'cega', categoria: 'quadro', grupo: 'Organização do quadro', tipo: 'pecaQuadro', nome: 'Tampa cega (reserva de 1 módulo)', preco: L.precos.tampaCega ?? 0, dados: { cega: true } });
  for (const polos of [1, 2]) {
    for (const curva of ['B', 'C']) {
      for (const a of L.disjuntoresA) {
        const componente = { tipo: 'disjuntor', polos, curva, correnteA: a };
        add({ id: `dj:${polos}:${curva}:${a}`, categoria: 'quadro', grupo: `Disjuntor ${polos}P curva ${curva}`, tipo: 'componente', nome: `${polos}P ${curva}${a}`, preco: precoComponente(componente, regras), dados: componente });
      }
    }
  }
  const sens = regras.montagem.catalogo.quadro.dr.sensibilidadeMa;
  for (const a of L.drA) {
    const componente = { tipo: 'dr', correnteA: a, sensibilidadeMa: sens };
    add({ id: `dr:${a}`, categoria: 'quadro', grupo: 'DR 30 mA', tipo: 'componente', nome: `DR ${a} A`, preco: precoComponente(componente, regras), dados: componente });
  }
  for (const a of L.ddrA) {
    const componente = { tipo: 'idr', correnteA: a, curva: 'C', sensibilidadeMa: sens };
    add({ id: `idr:${a}`, categoria: 'quadro', grupo: 'DDR (disjuntor DR) 30 mA', tipo: 'componente', nome: `DDR C${a}`, preco: precoComponente(componente, regras), dados: componente });
  }
  add({ id: 'dps', categoria: 'quadro', grupo: 'DPS', tipo: 'componente', nome: 'DPS 20 kA', preco: precoComponente({ tipo: 'dps' }, regras), dados: { tipo: 'dps' } });
  for (const [k, p] of Object.entries(PONTOS_LIVRES)) {
    add({ id: `ponto:${k}`, categoria: 'pontos', grupo: p.grupo ?? 'Caixas', tipo: 'ponto', nome: p.nome, preco: precoPonto(p, regras), dados: { chave: k, ...p } });
  }
  for (const e of L.eletrodutos) {
    add({ id: `eletroduto:${e.diametroMm}`, categoria: 'infra', grupo: 'Eletroduto corrugado', tipo: 'eletroduto', nome: `Conduíte ${e.nome} (Ø${e.diametroMm})`, preco: regras.precos.eletrodutoPorM[e.diametroMm] ?? 0, unidade: '/m', dados: { diametroMm: e.diametroMm } });
  }
  for (const s of L.secoesMm2) {
    for (const cor of L.cores) {
      add({ id: `fio:${s}:${cor}`, categoria: 'fios', grupo: `Fio ${mm2(s)}`, tipo: 'fio', nome: `${mm2(s)} ${NOME_COR[cor] ?? cor}`, preco: regras.precos.fioPorM[s] ?? 0, unidade: '/m', dados: { secaoMm2: s, cor } });
    }
  }
  // Emendas (rodada 12): so dentro de caixa (o jogador solta na caixa mirada e monta no close).
  for (const vias of VIAS_CONECTOR) {
    add({ id: `emenda:conector:${vias}`, categoria: 'emendas', grupo: 'Conector de alavanca', tipo: 'emenda', nome: `Conector ${vias} vias`, preco: L.precos.conector[vias], dados: { tipo: 'conector', vias } });
  }
  add({ id: 'emenda:fita', categoria: 'emendas', grupo: 'Emenda torcida', tipo: 'emenda', nome: 'Fita isolante (emenda torcida)', preco: L.precos.fitaPorEmenda, unidade: '/emenda', dados: { tipo: 'torcida' } });
  for (const [k, nome] of Object.entries(FERRAMENTAS_LIVRES)) {
    const preco = L.medicao?.precos?.[k] ?? null;
    add({ id: `ferr:${k}`, categoria: 'ferramentas', grupo: preco != null ? 'Medição (ferramenta: fora do orçamento)' : 'Ferramentas', tipo: 'ferramenta', nome, preco, dados: { ferramenta: k } });
  }
  for (const [k, { nome, curto }] of Object.entries(ENCOSTAR_LIVRE)) {
    add({ id: `ferr:encostar-${k}`, categoria: 'ferramentas', grupo: 'Levar choque', tipo: 'ferramenta', nome, preco: null, dados: { ferramenta: 'encostar', condicao: k, curto } });
  }
  return itens;
}
export const CATEGORIAS_LIVRES = Object.freeze([
  { id: 'quadro', nome: 'Quadro e proteção' },
  { id: 'pontos', nome: 'Pontos' },
  { id: 'infra', nome: 'Infra' },
  { id: 'fios', nome: 'Fios' },
  { id: 'emendas', nome: 'Emendas' },
  { id: 'ferramentas', nome: 'Ferramentas' },
]);
/** Barra inicial (teclas 1 a 9). */
export const BARRA_PADRAO = Object.freeze(['ferr:mao', 'quadro:12', 'dj:2:C:40', 'eletroduto:25', 'fio:10:preto', 'dj:1:C:10', 'ponto:luz-teto', 'ponto:interruptor-simples', 'ferr:remover']);

// ---------- estado ----------
export function criarEnergia() {
  // padrao: disjuntor do padrao de entrada (a concessionaria entrega ligado). O geral do quadro e um componente.
  // queimados (rodada 17): aparelho/chuveiro/lampada que levou tensao demais (fica parado ate trocar).
  return { padrao: 'ligado', componentes: {}, interruptores: {}, aparelhos: {}, queimados: {}, eventos: 0, ultimo: null };
}

// ---------- fornecimento (rodada 17: 127/220 V) ----------
/** Tipos: 'bi127' (127/220 V bifasico, padrao Cemig/MG), 'mono127' (127 V monofasico, rodada 34) e 'mono220' (220 V monofasico, o de antes). */
export const FORNECIMENTOS = Object.freeze(['bi127', 'mono127', 'mono220']);
/** Fornecimento do estado (sem nada = 'mono220': saves e testes antigos). */
export const fornecimentoDe = (estado) => (FORNECIMENTOS.includes(estado?.livre?.fornecimento) ? estado.livre.fornecimento : 'mono220');
/** Dados do fornecimento: { id, nome, detalhe, fases, faseNeutroV, faseFaseV }. */
export function dadosFornecimento(regras, id) {
  const t = regras.livre.fornecimento?.tipos?.[id] ?? (id === 'bi127' ? { nome: '127/220 V bifásico', fases: 2, faseNeutroV: 127, faseFaseV: 220 } : id === 'mono127' ? { nome: '127 V monofásico', fases: 1, faseNeutroV: 127 } : { nome: '220 V monofásico', fases: 1, faseNeutroV: 220 });
  return { id, ...t };
}
/**
 * Troca o fornecimento (menu ☰): reinicia a energia (padrao ligado, tudo do quadro desligado, sem queimados) e tira
 * as pontas ligadas em bornes do padrao que deixaram de existir (F2 ao voltar para monofasico).
 */
export function definirFornecimento(estado, tipo) {
  if (!FORNECIMENTOS.includes(tipo)) return estado;
  const novo = comLivre(estado, (l) => ({ ...l, fornecimento: tipo, energia: criarEnergia() }));
  const m = montagemDe(novo);
  const pd = m.caixas?.[PADRAO_LUGAR];
  if (!pd) return novo;
  const ok = new Set(bornesDoLugar(novo, PADRAO_LUGAR).map((b) => b.id));
  const ligacoes = (pd.ligacoes ?? []).filter((l) => ok.has(l.borne));
  if (ligacoes.length === (pd.ligacoes ?? []).length) return novo;
  return { ...novo, montagem: { ...m, caixas: { ...m.caixas, [PADRAO_LUGAR]: { ...pd, ligacoes } } } };
}

export function criarEstadoLivre(fase, { fornecimento = null } = {}) {
  return {
    faseId: fase.id,
    modo: MODO_LIVRE,
    etapa: 0,
    vista: 'primeira-pessoa',
    instalacao: { pontos: [], caixas: [], circuitos: [], eletrodutos: [] },
    montagem: criarMontagem(),
    teste: null,
    livre: { fios: [], energia: criarEnergia(), quadro: null, ...(FORNECIMENTOS.includes(fornecimento) ? { fornecimento } : {}) },
    etiquetas: {},
  };
}
const livreDe = (estado) => estado.livre ?? { fios: [], energia: criarEnergia(), quadro: null };
const comLivre = (estado, fn) => ({ ...estado, livre: fn(livreDe(estado)) });
const comEnergia = (estado, fn) => comLivre(estado, (l) => ({ ...l, energia: fn(l.energia ?? criarEnergia()) }));

/** Tipo do ponto pelo modulo da caixa (o 3D e a norma usam o tipo). */
export function tipoDoModulo(modulo) {
  if (!modulo || modulo.tipo === 'cego') return 'caixa';
  if (modulo.tipo.startsWith('tomada')) return 'tomada';
  if (modulo.tipo.startsWith('interruptor') || modulo.tipo === 'pulsador') return 'interruptor';
  if (modulo.tipo === 'campainha') return 'campainha';
  if (modulo.tipo === 'bocal' || modulo.tipo === 'plafon') return 'luz';
  return 'chuveiro';
}

/** Mantem o tipo do ponto igual ao modulo da caixa (o close pode trocar o modulo). */
export function sincronizarTipos(estado) {
  const m = montagemDe(estado);
  let mudou = false;
  const pontos = estado.instalacao.pontos.map((p) => {
    const t = tipoDoModulo(m.caixas[idCaixa(p.id)]?.modulo ?? null);
    if (t === p.tipo) return p;
    mudou = true;
    return { ...p, tipo: t };
  });
  return mudou ? { ...estado, instalacao: { ...estado.instalacao, pontos } } : estado;
}

// ---------- colocar e remover ----------
/** Onde o item pode ir na posicao mirada? Devolve a mensagem do problema ou null. */
export function validarColocacao(estado, fase, chave, pos) {
  const item = PONTOS_LIVRES[chave];
  if (!item) return 'Item desconhecido.';
  const sup = pos && superficieEm(fase, pos);
  if (!sup) return 'Mire numa parede ou na laje.';
  if (item.onde === 'laje' && sup.tipo !== 'laje') return `${item.nome}: vai na laje (teto).`;
  if (item.onde === 'parede' && sup.tipo !== 'parede') return `${item.nome}: vai na parede${sup.tipo === 'piso' ? ' (pelo piso só passa conduíte)' : ''}.`;
  if (sup.pilar) return ERRO_PILAR;
  if (sup.tipo === 'parede' && sup.balcao && (pos.y < 10 || pos.y > sup.topoCm - FOLGA_TOPO_BALCAO_CM)) return `Muito perto do piso ou do topo ${nomeBaixa(sup).de} (deixe 10 cm do piso e ${FOLGA_TOPO_BALCAO_CM} cm do topo).`;
  if (sup.tipo === 'parede' && (pos.y < 10 || pos.y > fase.peDireitoCm - 12)) return 'Muito perto do piso ou do teto.';
  const p = encaixar(fase, pos, sup);
  if (pontoProximo(estado, p, item.caixa === '20x20' ? 16 : 11)) return 'Já tem uma caixa aqui.';
  // Rodada 32: a caixa 20x20 e grande: nao fica em cima do quadro, e nada nasce em cima dela.
  const mesmaFace = (q, n) => Math.abs((q.x - p.x) * n.x + (q.y - p.y) * n.y + (q.z - p.z) * n.z) < 3;
  const lado = (q) => Math.max(Math.abs(q.y - p.y), Math.hypot(q.x - p.x, q.z - p.z));
  if (estado.instalacao.pontos.some((k) => k.livre === 'caixa-20x20' && mesmaFace(k.posicao, sup.normal) && lado(k.posicao) < 16)) return 'Já tem uma caixa aqui.';
  const qd = item.caixa === '20x20' && livreDe(estado).quadro;
  if (qd && mesmaFace(qd.posicao, sup.normal) && Math.abs(qd.posicao.y - p.y) < qd.alturaCm / 2 + 11 && Math.hypot(qd.posicao.x - p.x, qd.posicao.z - p.z) < qd.larguraCm / 2 + 11) return 'Muito perto do quadro: deixe pelo menos 1 cm entre ele e a caixa.';
  return null;
}

/**
 * Coloca o ponto: caixa chumbada + modulo parafusado (com espelho), na posicao encaixada na parede/laje.
 * Mirando uma caixa sem modulo (passagem), coloca o modulo nela. Devolve { estado, pontoId, erro }.
 */
export function colocarPonto(estado, fase, chave, pos, { caixaId = null } = {}) {
  const item = PONTOS_LIVRES[chave];
  if (!item) return { estado, erro: 'Item desconhecido.' };
  if (caixaId && item.modulo) {
    const atual = montagemDe(estado).caixas[caixaId];
    if (atual?.modulo) return { estado, erro: 'Essa caixa já tem módulo: use Remover ou troque no close (E).' };
    if (!cabeNaCaixa(item.modulo, estado.instalacao.caixas.find((c) => c.id === caixaId)?.tipo)) {
      const tipoCx = estado.instalacao.caixas.find((c) => c.id === caixaId)?.tipo;
      return { estado, erro: tipoCx === '20x20' ? 'Essa caixa é só de passagem: recebe emendas, não tomada nem interruptor.' : `${item.nome}: precisa de uma caixa 4×4.` };
    }
    const pontoId = caixaId.slice(3);
    return { estado: comModulo(estado, caixaId, item.modulo), pontoId };
  }
  const erro = validarColocacao(estado, fase, chave, pos);
  if (erro) return { estado, erro };
  const sup = superficieEm(fase, pos);
  const posicao = encaixar(fase, pos, sup);
  const tipo = item.tipo;
  const pontoId = proximoId(estado.instalacao.pontos, `${tipo}-`);
  const ponto = { id: pontoId, tipo, comodo: sup.comodo, alturaCm: posicao.y, posicao, normal: { ...sup.normal }, potenciaVA: null, circuitoId: null, livre: chave };
  const inst = estado.instalacao;
  let novo = { ...estado, instalacao: { ...inst, pontos: [...inst.pontos, ponto], caixas: [...(inst.caixas || []), { id: idCaixa(pontoId), pontoId, tipo: item.caixa }] } };
  if (item.modulo) novo = comModulo(novo, idCaixa(pontoId), item.modulo);
  return { estado: novo, pontoId };
}

function comModulo(estado, cx, modulo) {
  const m = montagemDe(estado);
  const antes = m.caixas[cx] ?? { ligacoes: [], decapados: {} };
  // As emendas da caixa (rodada 12) ficam, com os fios delas.
  const caixa = { modulo: { ...modulo }, ligacoes: (antes.ligacoes ?? []).filter((l) => String(l.borne).startsWith('em:')), decapados: antes.decapados ?? {}, fixado: true, espelho: temEspelho(modulo.tipo), ...(antes.emendas?.length ? { emendas: antes.emendas } : {}) };
  return sincronizarTipos({ ...estado, montagem: { ...m, caixas: { ...m.caixas, [cx]: caixa } } });
}

/** Tira fios (e as ligacoes/decapes das pontas deles). */
export function removerFios(estado, ids) {
  const fora = new Set(ids);
  if (!livreDe(estado).fios.some((f) => fora.has(f.id))) return estado;
  const pontaFora = (fio) => fora.has(String(fio).split('@')[0]);
  const limpa = (l) => ({ ...l, ligacoes: l.ligacoes.filter((k) => !pontaFora(k.fio)), decapados: Object.fromEntries(Object.entries(l.decapados ?? {}).filter(([k]) => !pontaFora(k))) });
  const m = montagemDe(estado);
  const caixas = Object.fromEntries(Object.entries(m.caixas).map(([k, c]) => [k, limpa(c)]));
  // A etiqueta do fio sai junto (rodada 13: Remover tira um fio sozinho).
  const et = estado.etiquetas && Object.fromEntries(Object.entries(estado.etiquetas).filter(([k]) => !(k.startsWith('fio:') && fora.has(k.slice(4)))));
  return comLivre({ ...estado, montagem: { ...m, caixas, quadro: limpa(m.quadro) }, ...(et ? { etiquetas: et } : {}) }, (l) => ({ ...l, fios: l.fios.filter((f) => !fora.has(f.id)) }));
}
export const removerFio = (estado, id) => removerFios(estado, [id]);

/** Tira o eletroduto e os fios que passam por ele. */
export function removerEletrodutoLivre(estado, id) {
  if (!estado.instalacao.eletrodutos.some((e) => e.id === id)) return estado;
  const fios = livreDe(estado).fios.filter((f) => f.eletrodutos.includes(id)).map((f) => f.id);
  const sem = removerFios(estado, fios);
  return { ...sem, instalacao: { ...sem.instalacao, eletrodutos: sem.instalacao.eletrodutos.filter((e) => e.id !== id) } };
}

/** Tira o ponto: caixa, modulo, eletrodutos que chegam nela e fios que terminam ou passam por ela. */
export function removerPontoLivre(estado, pontoId) {
  if (!estado.instalacao.pontos.some((p) => p.id === pontoId)) return estado;
  const cx = idCaixa(pontoId);
  const els = estado.instalacao.eletrodutos.filter((e) => e.de === cx || e.ate === cx).map((e) => e.id);
  const fios = livreDe(estado).fios.filter((f) => f.de === cx || f.ate === cx || f.eletrodutos.some((e) => els.includes(e))).map((f) => f.id);
  let e = removerFios(estado, fios);
  const inst = e.instalacao;
  const m = montagemDe(e);
  const caixas = { ...m.caixas };
  delete caixas[cx];
  const energia = livreDe(e).energia;
  const limpar = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => k !== pontoId));
  e = {
    ...e,
    instalacao: { ...inst, pontos: inst.pontos.filter((p) => p.id !== pontoId), caixas: (inst.caixas || []).filter((c) => c.id !== cx), eletrodutos: inst.eletrodutos.filter((k) => !els.includes(k.id)) },
    montagem: { ...m, caixas },
  };
  return comEnergia(e, () => ({ ...energia, interruptores: limpar(energia.interruptores), aparelhos: semPonto(energia.aparelhos, pontoId), desligados: semPonto(energia.desligados, pontoId), queimados: semPonto(energia.queimados, pontoId) }));
}

// ---------- quadro de distribuicao (o jogador instala) ----------
const tipoQuadro = (regras, modulos) => regras.livre.quadros.find((q) => q.modulos === Number(modulos)) ?? null;
/** Onde fica o quadro mirando `pos`: { posicao (centro na face), normal, comodo, sup } ou null. */
function lugarDoQuadro(fase, tipo, pos) {
  const sup = pos && superficieEm(fase, pos);
  if (!sup || sup.tipo !== 'parede') return null;
  const H = tipo.alturaCm;
  const c = encaixar(fase, pos, sup);
  c.y = Math.round(Math.max(H / 2 + 30, Math.min(fase.peDireitoCm - H / 2 - 20, c.y)));
  return { posicao: c, normal: { x: sup.normal.x, y: 0, z: sup.normal.z }, comodo: sup.comodo, sup };
}
/** Pode instalar o quadro aqui? Mensagem do problema ou null. */
export function validarQuadro(estado, fase, regras, modulos, pos) {
  const tipo = tipoQuadro(regras, modulos);
  if (!tipo) return 'Quadro desconhecido.';
  if (livreDe(estado).quadro) return 'Já tem um quadro instalado: tire com Remover para trocar.';
  const l = lugarDoQuadro(fase, tipo, pos);
  if (!l) return 'O quadro vai embutido numa parede.';
  if (l.sup.pilar) return 'Pilar é estrutura: o quadro vai numa parede, não no pilar.';
  if (l.sup.balcao) return `O quadro vai numa parede inteira, não ${nomeBaixa(l.sup).em}.`;
  const { posicao: c, normal: n, sup } = l;
  const t = { x: n.z, z: -n.x }; // ao longo da parede
  const L = tipo.larguraCm, H = tipo.alturaCm;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const q = { x: c.x + t.x * a * (L / 2), y: c.y + b * (H / 2), z: c.z + t.z * a * (L / 2) };
    const s2 = superficieEm(fase, q);
    if (!s2 || s2.tipo !== 'parede' || s2.pilar || s2.normal.x !== n.x || s2.normal.z !== n.z || s2.plano?.valor !== sup.plano?.valor) return `Não cabe aqui: o quadro tem ${L} × ${H} cm.`;
  }
  const perto = (p, folga) => Math.abs((p.x - c.x) * n.x + (p.z - c.z) * n.z) < 3 && Math.abs((p.x - c.x) * t.x + (p.z - c.z) * t.z) < L / 2 + folga && Math.abs(p.y - c.y) < H / 2 + folga;
  if (estado.instalacao.pontos.some((p) => perto(p.posicao, 8))) return 'Muito perto de uma caixa.';
  const pd = fase.geometria.padrao;
  if (pd && perto(pd, regras.livre.padrao.distanciaMinimaCm)) return 'Muito perto da entrada do padrão: deixe espaço para o conduíte.';
  return null;
}
/** Instala o quadro (rodada 16: vazio de verdade, so trilho e tampa; barramentos e pente a parte). Devolve { estado, erro }. */
export function colocarQuadro(estado, fase, regras, modulos, pos) {
  const erro = validarQuadro(estado, fase, regras, modulos, pos);
  if (erro) return { estado, erro };
  const tipo = tipoQuadro(regras, modulos);
  const l = lugarDoQuadro(fase, tipo, pos);
  const porFileira = tipo.porFileira ?? tipo.modulos;
  const quadro = { modulos: tipo.modulos, ...(tipo.fileiras > 1 ? { porFileira } : {}), larguraCm: tipo.larguraCm, alturaCm: tipo.alturaCm, profundidadeCm: tipo.profundidadeCm, comodo: l.comodo, posicao: l.posicao, normal: l.normal };
  const m = montagemDe(estado);
  const novo = { ...estado, montagem: { ...m, quadro: { ...criarMontagem().quadro, modulosDin: porFileira, barramentos: [], pentes: [],
    // Rodada 32: o quadro de 2 fileiras ja vem com o segundo trilho (fixo: nao sai nem muda de lugar).
    ...(tipo.fileiras > 1 ? { trilhos: Array.from({ length: tipo.fileiras - 1 }, (_, k) => ({ id: `DIN${k + 1}`, n: k + 1, x: 0, y: -(k + 1) * tipo.passoFileiraMm, modulos: porFileira, fixo: true })) } : {}) } } };
  return { estado: comLivre(novo, (lv) => ({ ...lv, quadro })) };
}
/** Previa do quadro na mira: { posicao, normal, larguraCm, alturaCm, profundidadeCm, valido } ou null. */
export function previaQuadro(estado, fase, regras, modulos, pos) {
  const tipo = tipoQuadro(regras, modulos);
  const l = tipo && lugarDoQuadro(fase, tipo, pos);
  if (!l) return null;
  return { posicao: l.posicao, normal: l.normal, larguraCm: tipo.larguraCm, alturaCm: tipo.alturaCm, profundidadeCm: tipo.profundidadeCm, valido: !validarQuadro(estado, fase, regras, modulos, pos) };
}
/** Tira o quadro: componentes, ligacoes, conduites que chegam nele e os fios que passam por eles. */
export function removerQuadroLivre(estado) {
  if (!livreDe(estado).quadro) return estado;
  let e = estado;
  for (const el of estado.instalacao.eletrodutos.filter((k) => k.de === QUADRO_ID || k.ate === QUADRO_ID)) e = removerEletrodutoLivre(e, el.id);
  e = removerFios(e, livreDe(e).fios.filter((f) => f.de === QUADRO || f.ate === QUADRO).map((f) => f.id));
  const m = montagemDe(e);
  e = { ...e, montagem: { ...m, quadro: criarMontagem().quadro } };
  return comLivre(e, (lv) => ({ ...lv, quadro: null, energia: { ...(lv.energia ?? criarEnergia()), componentes: {} } }));
}

/** Componente no primeiro espaco livre do trilho. Devolve { estado, componenteId, erro }. */
export function colocarComponente(estado, componente) {
  if (ehLivre(estado) && !livreDe(estado).quadro) return { estado, erro: 'Instale um quadro de distribuição antes (Material → Quadro e proteção).' };
  const vagas = posicoesDoTrilho(montagemDe(estado).quadro);
  // Rodada 32: bornes e repartidor vao primeiro no trilho curto (se tiver), para deixar o dos disjuntores livre.
  if (ehBloco(componente)) vagas.sort((a, b) => !!trilhoDaPosicao(montagemDe(estado).quadro, b).curto - !!trilhoDaPosicao(montagemDe(estado).quadro, a).curto || a - b);
  for (const p of vagas) {
    const novo = encaixarComponente(estado, componente, p);
    if (novo !== estado) {
      const t = montagemDe(novo).quadro.trilho;
      return { estado: novo, componenteId: t[t.length - 1].componente.id };
    }
  }
  return { estado, erro: `O trilho do quadro está cheio (${vagas.length} módulos): tire um componente com Remover ou ponha mais um trilho.` };
}

export function removerComponenteLivre(estado, componenteId) {
  const novo = removerComponente(estado, componenteId);
  if (novo === estado) return estado;
  return comEnergia(novo, (en) => {
    const componentes = { ...en.componentes };
    delete componentes[componenteId];
    return { ...en, componentes };
  });
}

// ---------- rodada 16: barramentos avulsos e pente (o quadro e todo manual) ----------
const comQuadroM = (estado, fn) => {
  const m = montagemDe(estado);
  return { ...estado, montagem: { ...m, quadro: fn(m.quadro) } };
};
const proximoIdDe = (lista, prefixo) => `${prefixo}${lista.reduce((n, x) => Math.max(n, Number(String(x.id).slice(prefixo.length)) || 0), 0) + 1}`;
/**
 * Fundo do quadro no referencial da montagem (mm; GEOMETRIA_QUADRO: origem na ponta esquerda do trilho, y para cima):
 * { x1, x2, y1, y2, faixaTrilho: [ymin, ymax] } (a faixa do trilho e dos disjuntores nao recebe barramento).
 */
export function fundoDoQuadroMm(q) {
  const xRef = -(-4.6 + (q.porFileira ?? q.modulos) * 1.8 + 0.4) / 2;
  const yTrilho = q.alturaCm / 2 - 13;
  return { x1: (-q.larguraCm / 2 - xRef) * 10 + 12, x2: (q.larguraCm / 2 - xRef) * 10 - 12, y1: (-q.alturaCm / 2 - yTrilho) * 10 + 22, y2: (q.alturaCm / 2 - yTrilho) * 10 - 14, faixaTrilho: [-72, 72] };
}
export const meioComprimentoBarramentoMm = (furos) => (furos * PASSO_FURO_MM + 12) / 2;
const passo5 = (v) => Math.round(Number(v) / 5) * 5;
/** Onde o barramento pode ir (pos = centro da fileira de furos, mm). Devolve a mensagem do problema ou null. */
export function validarBarramento(estado, barramento, pos, ignorarId = null) {
  const q = livreDe(estado).quadro;
  if (!q) return 'Instale um quadro de distribuição antes (Material → Quadro e proteção).';
  if (!['neutro', 'terra'].includes(barramento?.tipo) || !FUROS_BARRAMENTO.includes(barramento?.furos)) return 'Barramento desconhecido.';
  if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return 'Escolha um lugar no fundo do quadro.';
  const f = fundoDoQuadroMm(q);
  const meio = meioComprimentoBarramentoMm(barramento.furos);
  if (pos.x - meio < f.x1 || pos.x + meio > f.x2 || pos.y < f.y1 || pos.y > f.y2) return 'Não cabe aí: o barramento precisa ficar inteiro dentro do quadro.';
  if (pos.y > f.faixaTrilho[0] && pos.y < f.faixaTrilho[1]) return 'Aí fica o trilho dos disjuntores: prenda o barramento acima ou abaixo dele.';
  return encostaEm(estado, { tipo: 'barramento', x1: pos.x - meio, x2: pos.x + meio, y: pos.y }, ignorarId);
}
// ---------- rodada 32: o que ocupa o fundo do quadro (barramentos, conectores e trilhos a mais) ----------
/** Meia altura (mm) que cada peca do fundo reserva, ja com o espaco dos fios. */
const MEIA_ALTURA_FUNDO = { barramento: 12.5, conector: 15, curto: 36, inteiro: 59.5 };
const ENTRE_TRILHOS_MM = 140; // entre os meios de dois trilhos inteiros
/** Peca do fundo que fica por baixo de `nova` ({ tipo, x1, x2, y }): a mensagem ou null. */
function encostaEm(estado, nova, ignorarId = null) {
  const q = montagemDe(estado).quadro;
  const outras = [
    ...trilhosDoQuadro(q).slice(nova.tipo === 'barramento' ? 1 : 0).map((t) => ({ id: t.id, tipo: t.curto ? 'curto' : 'inteiro', nome: t.n ? `o trilho ${t.id}` : 'o trilho dos disjuntores', ...faixaDoTrilho(t), y: t.y })),
    ...(q.barramentos ?? []).map((b) => ({ id: b.id, tipo: 'barramento', nome: `o barramento ${b.id}`, x1: b.pos.x - meioComprimentoBarramentoMm(b.furos), x2: b.pos.x + meioComprimentoBarramentoMm(b.furos), y: b.pos.y })),
    ...(q.emendas ?? []).map((e) => ({ id: e.id, tipo: 'conector', nome: `o conector ${e.id}`, x1: e.pos.x - meiaLarguraConectorMm(e.vias), x2: e.pos.x + meiaLarguraConectorMm(e.vias), y: e.pos.y })),
  ];
  for (const o of outras) {
    if (o.id === ignorarId) continue;
    const min = o.tipo === 'inteiro' && nova.tipo === 'inteiro' ? ENTRE_TRILHOS_MM : MEIA_ALTURA_FUNDO[o.tipo] + MEIA_ALTURA_FUNDO[nova.tipo];
    if (Math.abs(o.y - nova.y) < min && nova.x1 < o.x2 && o.x1 < nova.x2) return `Encosta n${o.nome}: deixe um espaço para os fios.`;
  }
  return null;
}
/** Extremos (mm) do trilho: o inteiro vai de ponta a ponta; o curto tem 1 cm de sobra de cada lado. */
const faixaDoTrilho = (t) => (t.curto ? { x1: t.x - 10, x2: t.x + t.modulos * 18 + 10 } : { x1: -Infinity, x2: Infinity });
export const MODULOS_TRILHO_CURTO = 6;
/** Trilho novo com o meio em `pos` (mm): { x, y, modulos, curto } (o inteiro so usa a altura). */
export function trilhoEm(estado, { curto = false } = {}, pos = null) {
  const modulos = curto ? MODULOS_TRILHO_CURTO : montagemDe(estado).quadro.modulosDin ?? QUADRO_PADRAO.modulosDin;
  return { curto: !!curto, modulos, x: curto ? passo5((pos?.x ?? 0) - modulos * 9) : 0, y: passo5(pos?.y ?? 0) };
}
/** Pode por o trilho aqui (pos = meio dele, mm)? A mensagem do problema ou null. */
export function validarTrilho(estado, trilho, pos, ignorarId = null) {
  const q = livreDe(estado).quadro;
  if (!q) return 'Instale um quadro de distribuição antes (Material → Quadro e proteção).';
  if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return 'Escolha um lugar no fundo do quadro.';
  const t = trilhoEm(estado, trilho, pos);
  const f = fundoDoQuadroMm(q);
  const folga = t.curto ? 20 : 66; // meia altura da peca + a curva do fio ate a lateral do quadro
  if (t.y - folga < f.y1 || t.y + folga > f.y2 || (t.curto && (t.x - 10 < f.x1 || t.x + t.modulos * 18 + 10 > f.x2))) {
    return t.curto ? 'Não cabe aí: o trilho precisa ficar inteiro dentro do quadro.' : `Não cabe aí: os disjuntores do trilho precisam de espaço em cima e embaixo.${f.y2 - f.y1 < ENTRE_TRILHOS_MM + 132 + 72 ? ' Neste quadro ele só cabe bem embaixo do trilho de fábrica.' : ''}`;
  }
  return encostaEm(estado, { tipo: t.curto ? 'curto' : 'inteiro', ...faixaDoTrilho(t), y: t.y }, ignorarId);
}
/** Prende mais um trilho DIN no fundo do quadro. Devolve { estado, trilhoId, erro }. */
export function colocarTrilho(estado, trilho, pos) {
  const erro = validarTrilho(estado, trilho, pos);
  if (erro) return { estado, erro };
  const n = Math.max(...trilhosDoQuadro(montagemDe(estado).quadro).map((t) => t.n)) + 1;
  const id = `DIN${n}`;
  return { estado: comQuadroM(estado, (k) => ({ ...k, trilhos: [...(k.trilhos ?? []), { id, n, ...trilhoEm(estado, trilho, pos) }] })), trilhoId: id };
}
/** Muda o trilho de lugar: as pecas dele e os fios vao junto (a posicao de cada peca no trilho nao muda). { estado, erro }. */
export function moverTrilho(estado, id, pos) {
  const t = (montagemDe(estado).quadro.trilhos ?? []).find((k) => k.id === id);
  if (!t) return { estado, erro: 'Esse trilho não está no quadro.' };
  if (t.fixo) return { estado, erro: 'Esse trilho veio com o quadro: não muda de lugar.' };
  const novo = pos && trilhoEm(estado, t, pos);
  if (novo && novo.x === t.x && novo.y === t.y) return { estado };
  const erro = validarTrilho(estado, t, pos, id);
  if (erro) return { estado, erro };
  return { estado: comQuadroM(estado, (k) => ({ ...k, trilhos: k.trilhos.map((x) => (x.id === id ? { ...x, x: novo.x, y: novo.y } : x)) })) };
}
/** Pecas (componentes, tampas cegas e pentes) presas no trilho. */
export function pecasNoTrilho(estado, id) {
  const q = montagemDe(estado).quadro;
  const t = (q.trilhos ?? []).find((k) => k.id === id);
  if (!t) return 0;
  const nele = (p) => Math.floor(p / PASSO_TRILHO) === t.n;
  return q.trilho.filter((k) => nele(k.posicao)).length + (q.cegas ?? []).filter((k) => nele(k.posicao)).length + (q.pentes ?? []).filter((k) => nele(k.posicao)).length;
}
/** Tira o trilho (so vazio: antes saem as pecas dele). Devolve { estado, erro }. */
export function removerTrilho(estado, id) {
  const t = (montagemDe(estado).quadro.trilhos ?? []).find((k) => k.id === id);
  if (!t) return { estado, erro: 'Esse trilho não está no quadro.' };
  if (t.fixo) return { estado, erro: 'Esse trilho veio com o quadro: não sai.' };
  const n = pecasNoTrilho(estado, id);
  if (n) return { estado, erro: `Tire antes ${n === 1 ? 'a peça que está' : `as ${n} peças que estão`} no trilho ${id}.` };
  return { estado: comQuadroM(estado, (k) => ({ ...k, trilhos: k.trilhos.filter((x) => x.id !== id) })) };
}
/** Conector de alavanca no fundo do quadro: meia largura (mm) do corpo como aparece. */
export const meiaLarguraConectorMm = (vias) => ((vias * 6.2 + 1.6) * ESCALA_CONECTOR_QUADRO) / 2;
/** Pode por o conector aqui (pos = centro, mm)? A mensagem do problema ou null. */
export function validarConectorNoQuadro(estado, vias, pos, ignorarId = null) {
  const q = livreDe(estado).quadro;
  if (!q) return 'Instale um quadro de distribuição antes (Material → Quadro e proteção).';
  if (!VIAS_CONECTOR.includes(Number(vias))) return 'Conector desconhecido.';
  if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) return 'Escolha um lugar no fundo do quadro.';
  const f = fundoDoQuadroMm(q);
  const meia = meiaLarguraConectorMm(vias);
  if (pos.x - meia < f.x1 || pos.x + meia > f.x2 || pos.y < f.y1 || pos.y > f.y2) return 'Não cabe aí: o conector precisa ficar dentro do quadro.';
  return encostaEm(estado, { tipo: 'conector', x1: pos.x - meia, x2: pos.x + meia, y: pos.y }, ignorarId);
}
/** Prende um conector de alavanca (2, 3 ou 5 vias) no fundo do quadro, para derivar ali. { estado, emendaId, erro }. */
export function colocarConectorNoQuadro(estado, vias, pos) {
  const p = pos && { x: passo5(pos.x), y: passo5(pos.y) };
  const lista = emendasDe(estado, QUADRO);
  if (lista.length >= MAX_CONECTORES_QUADRO) return { estado, erro: `O quadro já tem ${MAX_CONECTORES_QUADRO} conectores: use bornes no trilho.` };
  const erro = validarConectorNoQuadro(estado, vias, p);
  if (erro) return { estado, erro };
  const id = proximoIdDe(lista, 'EM');
  return { estado: comQuadroM(estado, (k) => ({ ...k, emendas: [...(k.emendas ?? []), { id, tipo: 'conector', vias: Number(vias), pos: p }] })), emendaId: id };
}
/** Muda o conector do quadro de lugar (os fios das vias vao junto). { estado, erro }. */
export function moverConectorNoQuadro(estado, id, pos) {
  const em = emendasDe(estado, QUADRO).find((k) => k.id === id);
  if (!em) return { estado, erro: 'Esse conector não está no quadro.' };
  const p = pos && { x: passo5(pos.x), y: passo5(pos.y) };
  if (p && p.x === em.pos.x && p.y === em.pos.y) return { estado };
  const erro = validarConectorNoQuadro(estado, em.vias, p, id);
  if (erro) return { estado, erro };
  return { estado: comQuadroM(estado, (k) => ({ ...k, emendas: k.emendas.map((x) => (x.id === id ? { ...x, pos: p } : x)) })) };
}
/** Prende um barramento avulso no fundo do quadro. Devolve { estado, barramentoId, erro }. */
export function colocarBarramento(estado, barramento, pos) {
  const p = pos && { x: passo5(pos.x), y: passo5(pos.y) };
  const erro = validarBarramento(estado, barramento, p);
  if (erro) return { estado, erro };
  const lista = montagemDe(estado).quadro.barramentos ?? [];
  const id = proximoIdDe(lista, 'B');
  return { estado: comQuadroM(estado, (k) => ({ ...k, barramentos: [...(k.barramentos ?? []), { id, tipo: barramento.tipo, furos: barramento.furos, pos: p }] })), barramentoId: id };
}
/** Tira o barramento (os fios dele ficam soltos). */
export function removerBarramento(estado, id) {
  const lista = montagemDe(estado).quadro.barramentos ?? [];
  const b = lista.find((k) => k.id === id);
  if (!b) return estado;
  const pref = `barra-${b.tipo}-${b.id}:`;
  return comQuadroM(estado, (k) => ({ ...k, barramentos: lista.filter((x) => x.id !== id), ligacoes: k.ligacoes.filter((l) => !l.borne.startsWith(pref)) }));
}
/** Encaixa o pente { fases: 1|2, polos: 2..12 } por cima das entradas a partir do modulo `posicao`. { estado, penteId, erro }. */
export function colocarPente(estado, pente, posicao) {
  if (!livreDe(estado).quadro) return { estado, erro: 'Instale um quadro de distribuição antes (Material → Quadro e proteção).' };
  const fases = Number(pente?.fases), polos = Number(pente?.polos), p = Number(posicao);
  if (![1, 2].includes(fases) || !Number.isInteger(polos) || polos < POLOS_PENTE.min || polos > POLOS_PENTE.max) return { estado, erro: `O pente corta de ${POLOS_PENTE.min} a ${POLOS_PENTE.max} polos.` };
  const q = montagemDe(estado).quadro;
  if (!cabeNoTrilho(q, p, polos)) return { estado, erro: 'O pente não cabe aí: ele fica em cima do trilho.' };
  if ((q.pentes ?? []).some((k) => p < k.posicao + k.polos && k.posicao < p + polos)) return { estado, erro: 'Já tem pente nesses polos: tire o outro antes (ou corte este menor).' };
  const id = proximoIdDe(q.pentes ?? [], 'P');
  return { estado: comQuadroM(estado, (k) => ({ ...k, pentes: [...(k.pentes ?? []), { id, fases, polos, posicao: p }] })), penteId: id };
}
export function removerPente(estado, id) {
  const lista = montagemDe(estado).quadro.pentes ?? [];
  if (!lista.some((k) => k.id === id)) return estado;
  return comQuadroM(estado, (k) => ({ ...k, pentes: lista.filter((x) => x.id !== id) }));
}

// ---------- rodada 19: organizar o quadro (mover sem perder os fios, canaleta, pentear) ----------
/** Muda o barramento de lugar no fundo: os fios ligados nos furos vao junto (o id e os bornes nao mudam). { estado, erro }. */
export function moverBarramento(estado, id, pos) {
  const b = (montagemDe(estado).quadro.barramentos ?? []).find((k) => k.id === id);
  if (!b) return { estado, erro: 'Esse barramento não está no quadro.' };
  const p = pos && { x: passo5(pos.x), y: passo5(pos.y) };
  if (p && p.x === b.pos.x && p.y === b.pos.y) return { estado };
  const erro = validarBarramento(estado, b, p, id);
  if (erro) return { estado, erro };
  return { estado: comQuadroM(estado, (k) => ({ ...k, barramentos: k.barramentos.map((x) => (x.id === id ? { ...x, pos: p } : x)) })) };
}
/** Desencaixa o pente e encaixa a partir do modulo `posicao` (os fios ligados nos bornes ficam). { estado, erro }. */
export function moverPente(estado, id, posicao) {
  const q = montagemDe(estado).quadro;
  const pe = (q.pentes ?? []).find((k) => k.id === id);
  if (!pe) return { estado, erro: 'Esse pente não está no quadro.' };
  const p = Number(posicao);
  if (p === pe.posicao) return { estado };
  if (!cabeNoTrilho(q, p, pe.polos)) return { estado, erro: 'O pente não cabe aí: ele fica em cima do trilho.' };
  if (q.pentes.some((k) => k.id !== id && p < k.posicao + k.polos && k.posicao < p + pe.polos)) return { estado, erro: 'Já tem pente nesses polos.' };
  return { estado: comQuadroM(estado, (k) => ({ ...k, pentes: k.pentes.map((x) => (x.id === id ? { ...x, posicao: p } : x)) })) };
}
/** Canaleta para quadro (peca opcional): calha com tampa por onde os fios correm ate o eletroduto. */
export function colocarCanaleta(estado) {
  if (!livreDe(estado).quadro) return { estado, erro: 'Instale um quadro de distribuição antes (Material → Quadro e proteção).' };
  if (montagemDe(estado).quadro.canaleta) return { estado, erro: 'O quadro já tem canaleta.' };
  return { estado: comQuadroM(estado, (k) => ({ ...k, canaleta: true })) };
}
export const removerCanaleta = (estado) => (montagemDe(estado).quadro.canaleta ? comQuadroM(estado, (k) => ({ ...k, canaleta: false })) : estado);
/** "Pentear fios": chicote organizado (paralelo, por circuito, com abracadeiras) ou livre. So o visual e a Inspecao. */
export function pentearFios(estado, v = !montagemDe(estado).quadro.penteado) {
  return !!montagemDe(estado).quadro.penteado === !!v ? estado : comQuadroM(estado, (k) => ({ ...k, penteado: !!v }));
}

// ---------- eletroduto ----------
/** Atalho (testes e sim): eletroduto de um no a outro ('QD', 'PD' ou 'cx-...') passando pelos pontos dados. */
export function tracarEletrodutoLivre(estado, fase0, de, passagens, ate, diametroMm = 25) {
  const fase = faseDoLivre(fase0, estado);
  let t = iniciarTracado(estado, fase, de, diametroMm);
  if (!t) return estado;
  for (const p of passagens) t = adicionarPassagem(t, fase, p);
  return concluirTracado(estado, fase, t, ate);
}

// ---------- fios ----------
const noDoGrafo = (onde) => (onde === QUADRO ? QUADRO_ID : onde === LUGAR_PADRAO ? PADRAO_ID : onde);
const ondeDoNo = (no) => (no === QUADRO_ID ? QUADRO : no === PADRAO_ID ? LUGAR_PADRAO : no);
/** Lugar ('quadro' | 'padrao' | 'cx-...') a partir de um no do grafo ou do proprio lugar. */
export const lugar = (x) => ondeDoNo(noDoGrafo(x));

/** Caminho mais curto (Dijkstra) pelos eletrodutos entre dois lugares: [ids] ou null. */
export function caminhoEletrodutos(estado, fase, de, ate) {
  const adj = grafoEletrodutos(estado, faseDoLivre(fase, estado));
  const a = noDoGrafo(de), b = noDoGrafo(ate);
  if (!adj.has(a) || !adj.has(b) || a === b) return null;
  const dist = new Map([[a, 0]]);
  const via = new Map();
  const abertos = new Set([a]);
  const feitos = new Set();
  while (abertos.size) {
    let u = null;
    for (const n of abertos) if (u === null || dist.get(n) < dist.get(u)) u = n;
    abertos.delete(u);
    feitos.add(u);
    if (u === b) break;
    for (const { vizinho, eletrodutoId, comprimentoCm } of adj.get(u) ?? []) {
      if (feitos.has(vizinho)) continue;
      const d = dist.get(u) + comprimentoCm;
      if (!dist.has(vizinho) || d < dist.get(vizinho)) {
        dist.set(vizinho, d);
        via.set(vizinho, { de: u, eletrodutoId });
        abertos.add(vizinho);
      }
    }
  }
  if (!dist.has(b)) return null;
  const ids = [];
  for (let n = b; via.has(n); n = via.get(n).de) ids.unshift(via.get(n).eletrodutoId);
  return ids;
}

/** Ocupacao do eletroduto com os fios que passam nele (mais `extra`): { fracao, limite, n }. */
export function ocupacaoEletroduto(estado, regras, eletrodutoId, extra = []) {
  const e = estado.instalacao.eletrodutos.find((k) => k.id === eletrodutoId);
  const fios = [...livreDe(estado).fios.filter((f) => f.eletrodutos.includes(eletrodutoId)), ...extra];
  const area = fios.reduce((s, f) => s + areaCaboMm2(f.secaoMm2, regras), 0);
  const interna = areaInternaEletrodutoMm2(e?.diametroMm ?? 25, regras);
  return { fracao: interna > 0 ? area / interna : 1, limite: limiteOcupacao(fios.length, regras), n: fios.length };
}

/**
 * Passa um fio (bitola e cor) de um lugar a outro ('quadro' | 'cx-...') pelo caminho mais curto de eletrodutos.
 * Respeita a ocupacao maxima de cada eletroduto. Devolve { estado, fioId, erro }.
 */
export function passarFio(estado, fase, regras, { secaoMm2, cor }, de, ate) {
  const a = lugar(de), b = lugar(ate);
  if (a === b) return { estado, erro: 'Escolha outra caixa (ou o quadro) para o fim do fio. Para um pedaço dentro da mesma caixa, use o Rabicho no close.' };
  if ((a === QUADRO || b === QUADRO) && ehLivre(estado) && !livreDe(estado).quadro) return { estado, erro: 'Ainda não tem quadro: instale um antes (Material → Quadro e proteção).' };
  if ((a === LUGAR_PADRAO || b === LUGAR_PADRAO) && (a !== QUADRO && b !== QUADRO)) return { estado, erro: 'Do padrão, o cabo de entrada vai direto ao quadro de distribuição.' };
  if (!regras.capacidadeConducaoA[String(secaoMm2)]) return { estado, erro: 'Bitola desconhecida.' };
  const rota = caminhoEletrodutos(estado, fase, a, b);
  if (!rota) return { estado, erro: 'Sem eletroduto ligando esses dois pontos: passe um conduíte antes.' };
  const novoFio = { secaoMm2: Number(secaoMm2), cor };
  for (const id of rota) {
    const o = ocupacaoEletroduto(estado, regras, id, [novoFio]);
    if (o.fracao > o.limite + 1e-9) {
      return { estado, erro: `O eletroduto ${id} ficaria cheio (${Math.round(o.fracao * 100)}% da seção, o máximo com ${o.n} fios é ${Math.round(o.limite * 100)}%). Use um conduíte maior ou outro caminho.` };
    }
  }
  const fios = livreDe(estado).fios;
  const fioId = proximoId(fios, 'F');
  const fio = { id: fioId, secaoMm2: Number(secaoMm2), cor, de: a, ate: b, eletrodutos: rota };
  return { estado: comLivre(estado, (l) => ({ ...l, fios: [...l.fios, fio] })), fioId };
}

/**
 * Rabicho (rodada 13): pedaco curto de fio com as duas pontas soltas dentro da MESMA caixa (ou do quadro), para ir
 * de um conector ao borne do modulo/bocal. Comprimento entre regras.livre.rabicho.comprimentoMinCm e MaxCm (padrao
 * comprimentoPadraoCm); preco por metro = o do fio. Entra na rede como fio normal. Devolve { estado, fioId, erro }.
 */
export function criarRabicho(estado, fase, regras, { secaoMm2, cor }, onde, comprimentoCm = null) {
  const R = regras.livre.rabicho;
  const a = onde === QUADRO ? QUADRO : lugar(onde);
  if (a === QUADRO && !livreDe(estado).quadro) return { estado, erro: 'Ainda não tem quadro: instale um antes (Material → Quadro e proteção).' };
  if (a !== QUADRO && !(estado.instalacao.caixas || []).some((c) => c.id === a)) return { estado, erro: 'O rabicho fica dentro de uma caixa (ou do quadro).' };
  if (!regras.capacidadeConducaoA[String(secaoMm2)]) return { estado, erro: 'Bitola desconhecida.' };
  const cm = Math.round(Number(comprimentoCm ?? R.comprimentoPadraoCm));
  if (!Number.isFinite(cm) || cm < R.comprimentoMinCm || cm > R.comprimentoMaxCm) return { estado, erro: `O rabicho tem de ${R.comprimentoMinCm} a ${R.comprimentoMaxCm} cm.` };
  const fios = livreDe(estado).fios;
  const fioId = proximoId(fios, 'F');
  const fio = { id: fioId, secaoMm2: Number(secaoMm2), cor, de: a, ate: a, eletrodutos: [], rabicho: true, comprimentoCm: cm };
  return { estado: comLivre(estado, (l) => ({ ...l, fios: [...l.fios, fio] })), fioId };
}
/** Pontas do rabicho: ['F5@cx-p3#1', 'F5@cx-p3#2']. */
export const pontasDoRabicho = (f) => [1, 2].map((n) => `${f.id}@${f.de}#${n}`);

/** Comprimento (m) do fio: os eletrodutos do caminho mais a sobra das duas pontas (rabicho: o comprimento dele). */
export function comprimentoFio(estado, regras, fio) {
  if (fio.rabicho) return (Number(fio.comprimentoCm) || 0) / 100;
  const porId = new Map(estado.instalacao.eletrodutos.map((e) => [e.id, e]));
  const m = fio.eletrodutos.reduce((s, id) => s + (porId.has(id) ? comprimentoM(porId.get(id)) : 0), 0);
  return m + 2 * (regras.livre?.sobraFioPorPontaM ?? 0.2);
}

// ---------- energia: comandos ----------
export const estadoComponente = (estado, id) => (id === PADRAO_LIVRE ? livreDe(estado).energia.padrao ?? 'ligado' : livreDe(estado).energia.componentes[id] ?? 'desligado');
const proximo = (s) => (s === 'ligado' ? 'desligado' : 'ligado'); // desarmado: rearma

/** Liga/desliga (ou rearma) o disjuntor do padrao ou um componente do trilho ('PADRAO' | 'Q1'...). */
export function alternarComponente(estado, id) {
  if (id !== PADRAO_LIVRE && !montagemDe(estado).quadro.trilho.some((t) => t.componente.id === id && t.componente.tipo !== 'dps' && !ehBloco(t.componente))) return estado;
  if (modoDaProtecao(estado, id)) return estado; // rodada 23: danificado, a alavanca nao faz mais nada
  const s = proximo(estadoComponente(estado, id));
  return comEnergia(estado, (en) => (id === PADRAO_LIVRE ? { ...en, padrao: s } : { ...en, componentes: { ...en.componentes, [id]: s } }));
}
/** Id do geral (disjuntor 2P mais a esquerda do trilho) ou null. */
export const geralDoQuadro = (estado) => penteDoTrilho(montagemDe(estado).quadro.trilho).geral?.componente.id ?? null;

/**
 * Interruptor: simples liga/desliga (comeca desligado); paralelo troca de posicao (1 <-> 2). Num conjunto, `tecla`
 * (1, 2...) diz qual foi apertada; sem ela, cada chamada mexe em uma so, em rodizio (conjuntos.js, acionarTecla).
 */
export function alternarInterruptorLivre(estado, pontoId, tecla = null) {
  const mod = montagemDe(estado).caixas[idCaixa(pontoId)]?.modulo;
  if (!teclasDe(mod).length) return estado;
  const novo = acionarTecla(mod, livreDe(estado).energia.interruptores[pontoId], tecla);
  return comEnergia(estado, (en) => ({ ...en, interruptores: { ...en.interruptores, [pontoId]: novo } }));
}

/** Rodada 16: botao de campainha (pulsador): fechado so enquanto apertado (a interface solta sozinha). */
export function pressionarPulsador(estado, pontoId, apertado = true) {
  if (montagemDe(estado).caixas[idCaixa(pontoId)]?.modulo?.tipo !== 'pulsador') return estado;
  if (!!livreDe(estado).energia.interruptores[pontoId] === !!apertado) return estado;
  return comEnergia(estado, (en) => ({ ...en, interruptores: { ...en.interruptores, [pontoId]: !!apertado } }));
}

/** Tomada: liga/desliga um aparelho (carga TUG); chuveiro: liga/desliga (comeca ligado; queimado, so trocando). */
export function alternarAparelho(estado, pontoId, regras = null) {
  const mod = montagemDe(estado).caixas[idCaixa(pontoId)]?.modulo;
  if (!mod || (!temTomada(mod) && mod.tipo !== 'chuveiro')) return estado;
  const atual = aparelhoLigado(estado, pontoId, mod);
  if (mod.tipo === 'chuveiro' && livreDe(estado).energia.queimados?.[pontoId]) return estado; // rodada 23: danos.js trocarPeca
  // Rodada 17: o rodizio poe outro aparelho na tomada.
  if (livreDe(estado).energia.queimados?.[pontoId]) {
    estado = comEnergia(estado, (en) => {
      const { [pontoId]: _q, ...queimados } = en.queimados ?? {};
      return { ...en, queimados };
    });
  }
  // Rodada 16: na tomada a Mao passa pelos aparelhos (regras.livre.aparelhos.lista) e volta para "nenhum".
  // Rodada 23: o jogo usa o menu (src/jogo/aparelhos.js); o rodizio dos 5 antigos fica para codigo e testes.
  const lista = mod.tipo !== 'chuveiro' ? (regras?.livre?.aparelhos?.rodizio ?? []).map((id) => ({ id })) : [];
  if (lista.length) {
    const v = livreDe(estado).energia.aparelhos[pontoId];
    const i = typeof v === 'string' ? lista.findIndex((a) => a.id === v) : v ? -1 : -2;
    const novo = i === -2 ? lista[0].id : i >= 0 && i < lista.length - 1 ? lista[i + 1].id : false;
    return comEnergia(estado, (en) => ({ ...en, aparelhos: { ...en.aparelhos, [pontoId]: novo } }));
  }
  return comEnergia(estado, (en) => ({ ...en, aparelhos: { ...en.aparelhos, [pontoId]: !atual } }));
}
/** Chuveiro: { tensaoV: 127|220, potenciaW } (sem tensao no modulo = 220 V / 5500 W, o de antes). */
export function dadosChuveiro(mod, regras) {
  const t = Number(mod?.tensaoV) === 127 ? 127 : 220;
  return { tensaoV: t, potenciaW: t === 127 ? regras.livre.cargas.chuveiro127W ?? 5400 : regras.livre.cargas.chuveiroW };
}
function aparelhoLigado(estado, pontoId, mod) {
  const v = livreDe(estado).energia.aparelhos[pontoId];
  return v === undefined ? mod.tipo === 'chuveiro' : !!v;
}
/** Posicao do interruptor: simples true/false; paralelo 1/2; conjunto = bits (bit 1 = tecla 1...). */
export function posicaoInterruptor(estado, pontoId) {
  const mod = montagemDe(estado).caixas[idCaixa(pontoId)]?.modulo;
  return normalizarPosicao(mod, livreDe(estado).energia.interruptores[pontoId]);
}

// ---------- energia: rede ----------
/** O motor do ponto ja terminou a partida? (energia.termica.partidas[pontoId] = { id do aparelho, s, ok }). */
const partidaFeita = (en, pontoId, aparelhoId) => {
  const k = en.termica?.partidas?.[pontoId];
  return !!k?.ok && k.id === aparelhoId;
};
/** Cobre fundido: pela fisica (registro) ou pelo dano gravado (livre.danos, docs/FISICA.md). */
const fioRompido = (estado, id) => !!livreDe(estado).energia.termica?.registro?.[chaveRegistro('fio-rompido', id)] || livreDe(estado).danos?.[id]?.tipo === 'fio-rompido';
/**
 * Rede do sandbox para o solucionador (src/jogo/rede.js) e os mapas de volta para o jogo.
 * Devolve { rede, opcoes, ligacoes: [{ fio, borne, onde, decapeMm, apertado, ohm }] }.
 * Rodada 23: fio com R = ρL/S (cada condutor com o comprimento dele: ida e volta contam), contato com resistencia,
 * impedancia da entrada (limita o curto) e neutro ligado ao terra no padrao (o caminho de volta da fuga).
 */
export function redeDoLivre(estado, fase, regras) {
  const L = regras.livre;
  const en = livreDe(estado).energia;
  const m = montagemDe(estado);
  const forn = fornecimentoDe(estado);
  const bi = forn === 'bi127';
  // Rodada 17: bifasico 127/220 V = F1 127∠0° e F2 127∠-120° (F1-F2 = 220 V). Monofasico: 127 V (rodada 34) ou a tensao da
  // fase, 220 V (o de antes).
  const V = forn === 'mono220' ? Number(fase.tensaoV) || 220 : dadosFornecimento(regras, forn).faseNeutroV;
  const ang = L.fornecimento?.angulosGraus ?? [0, -120, 120];
  const fixos = { 'REDE:F': V, 'REDE:N': 0, TERRA: 0 };
  if (bi) fixos['REDE:F2'] = polar(V, ang[1]);
  const rede = { fixos, condutores: [], chaves: [], cargas: [], protecoes: [] };
  const F = L.fisica;
  const ponte = (a, b, extra = { ideal: true }) => rede.condutores.push({ id: `ponte:${a}|${b}`, a, b, ...extra });
  const poloOhm = (inA) => F.contato.perdaPoloW / inA ** 2; // resistencia do polo: a perda dele com a corrente nominal
  const disj = (c) => ({ correnteA: c.correnteA, curva: c.curva ?? 'C', capacidadeA: F.disjuntor.capacidadeInterrupcaoA });
  // Padrao de entrada (concessionaria): disjuntor do padrao na fase (bifasico: 2P em F1 e F2); neutro e terra (haste)
  // direto. E a UNICA fonte: sem fio do padrao ate o quadro, nada energiza.
  const padraoLigado = (en.padrao ?? 'ligado') === 'ligado' && !modoDaProtecao(estado, PADRAO_LIVRE);
  rede.chaves.push({ id: 'PADRAO:1', a: 'REDE:F', b: 'PADRAO:F', fechada: padraoLigado, ohm: F.entrada.faseOhm + poloOhm(L.padrao.disjuntorA) });
  if (bi) rede.chaves.push({ id: 'PADRAO:2', a: 'REDE:F2', b: 'PADRAO:F2', fechada: padraoLigado, ohm: F.entrada.faseOhm + poloOhm(L.padrao.disjuntorA) });
  rede.protecoes.push({ id: PADRAO_LIVRE, ...disj({ correnteA: L.padrao.disjuntorA }), chaves: bi ? ['PADRAO:1', 'PADRAO:2'] : ['PADRAO:1'] });
  ponte('REDE:N', 'PADRAO:N', { ohm: F.entrada.neutroOhm });
  // Rodada 16: o padrao e um lugar com 3 bornes (saida do disjuntor do padrao, neutro e haste). Nada liga sozinho.
  ponte(`mod:${PADRAO_LUGAR}:F`, 'PADRAO:F');
  if (bi) ponte(`mod:${PADRAO_LUGAR}:F2`, 'PADRAO:F2');
  ponte(`mod:${PADRAO_LUGAR}:N`, 'PADRAO:N');
  // Rodada 23: no padrao o neutro e aterrado (haste): o curto e a fuga para o terra voltam pelo metal, nao pela terra.
  ponte(`mod:${PADRAO_LUGAR}:PE`, 'PADRAO:N', { ohm: F.contato.bomOhm, aterramento: true });
  ponte(`mod:${PADRAO_LUGAR}:PE`, 'TERRA', { ohm: F.entrada.hasteOhm });
  const temQuadro = !!livreDe(estado).quadro;
  if (temQuadro) {
    // Rodada 16: QDC vazio. Barramento avulso: os furos dele viram um no so (vira neutro ou terra pelo que se liga).
    for (const bar of m.quadro.barramentos ?? []) for (const b of bornesDoBarramento(bar)) ponte(b.id, `BARRA:${bar.id}`);
    // Pente: cada pino encaixado num borne de entrada liga na barra dele (bifasico: 2 barras alternadas). So leva
    // fase entre os polos onde encaixou; a alimentacao e um fio/rabicho num dos bornes dele.
    for (const pe of m.quadro.pentes ?? []) for (const pino of pinosDoPente(m.quadro.trilho, pe)) if (pino.borne) ponte(pino.borne, `PENTE:${pe.id}:${pino.barra}`);
  }
  for (const t of [...m.quadro.trilho].sort((a, b) => a.posicao - b.posicao)) {
    const c = t.componente;
    const id = c.id;
    // Rodada 23 (danos.js): 'aberto' nao liga mais; 'colado' (contatos soldados) nao corta mais, nem protege.
    const dano = modoDaProtecao(estado, id);
    const ligado = dano ? dano === 'colado' : en.componentes[id] === 'ligado';
    const b = (s) => `dj:${id}:${s}`;
    if (c.tipo === 'dps') continue;
    // Rodada 32: bornes e repartidor so juntam os pontos deles (nao tem alavanca nem protegem).
    if (ehBloco(c)) {
      gruposDoBloco(c).forEach((g, i) => g.forEach((nome) => ponte(b(nome), `BLOCO:${id}:${i}`)));
      continue;
    }
    if (c.tipo === 'disjuntor' && c.polos === 1) {
      rede.chaves.push({ id: `${id}:1`, a: b('in'), b: b('out'), fechada: ligado, ohm: poloOhm(c.correnteA) });
      rede.protecoes.push({ id, ...(dano ? {} : disj(c)), chaves: [`${id}:1`] });
      continue;
    }
    rede.chaves.push({ id: `${id}:1`, a: b('in:1'), b: b('out:1'), fechada: ligado, ohm: poloOhm(c.correnteA) }, { id: `${id}:2`, a: b('in:2'), b: b('out:2'), fechada: ligado, ohm: poloOhm(c.correnteA) });
    const p = { id, chaves: [`${id}:1`, `${id}:2`] };
    if (c.tipo !== 'dr' && !dano) Object.assign(p, disj(c)); // o DR nao tem sobrecorrente
    if ((c.tipo === 'dr' || c.tipo === 'idr') && !dano) p.sensibilidadeMa = c.sensibilidadeMa;
    rede.protecoes.push(p);
  }
  // Modulos das caixas.
  const queimado = (id) => !!en.queimados?.[id];
  const cargaAparelho = (id) => {
    const ap = aparelhoDaTomada(estado, id, regras);
    // Motor: a partida puxa partida.fator x a corrente ate a termica contar partida.segundos (fisica.js).
    const partindo = ap.partida?.fator > 1 && !partidaFeita(en, id, ap.id);
    return { potenciaW: ap.potenciaW, tensaoNominalV: ap.tensaoV ?? 'bivolt', fp: Number(ap.fp) || 1, classe: ap.classe ?? 'resistivo', ...(partindo ? { fatorPartida: ap.partida.fator } : {}) };
  };
  for (const p of estado.instalacao.pontos) {
    const cx = idCaixa(p.id);
    const mod = m.caixas[cx]?.modulo;
    if (!mod) continue;
    const b = (n) => `mod:${cx}:${n}`;
    // Rodada 23: cada tomada (a dupla tem 2, o benjamim varias) com a sua carga; a chave e a de energia.aparelhos.
    for (const t of cargasDoPonto(estado, p.id, mod, regras)) rede.cargas.push({ id: `carga:${t.chave}`, a: b(t.F), b: b(t.N), ...cargaAparelho(t.chave) });
    // Rodada 27: cada tecla do modulo (avulso ou conjunto) com os contatos dela.
    const teclas = teclasDe(mod);
    for (const q of teclas) {
      const contatos = contatosDaTecla(q, teclaAcionada(mod, en.interruptores[p.id], q.tecla));
      const id = teclas.length > 1 ? `int:${p.id}:${q.tecla}` : `int:${p.id}`;
      contatos.forEach((c, i) => rede.chaves.push({ id: contatos.length > 1 ? `${id}:${i + 1}` : id, a: b(c.a), b: b(c.b), fechada: c.fechada }));
    }
    if (mod.tipo === 'pulsador') rede.chaves.push({ id: `int:${p.id}`, a: b('L'), b: b('R'), fechada: en.interruptores[p.id] === true });
    else if (mod.tipo === 'campainha') rede.cargas.push({ id: `carga:${p.id}`, a: b('F'), b: b('N'), potenciaW: L.cargas.campainhaW ?? 8, tensaoNominalV: 'bivolt' });
    else if (mod.tipo === 'bocal' || mod.tipo === 'plafon') {
      // Rodada 17: lampada bivolt (sem tensao no modulo) ou incandescente de 127 / 220 V.
      if (!queimado(p.id)) rede.cargas.push({ id: `carga:${p.id}`, a: b('F'), b: b('N'), potenciaW: Number(mod.potenciaW) || L.cargas.lampadaW, tensaoNominalV: Number(mod.tensaoV) > 0 ? Number(mod.tensaoV) : 'bivolt' });
    }
    if (mod.tipo === 'chuveiro' && aparelhoLigado(estado, p.id, mod) && !queimado(p.id)) {
      // Chuveiro 220 V no bifasico: os dois fios dele vao em F1 e F2 (o borne "N" do conector recebe a F2).
      const ch = dadosChuveiro(mod, regras);
      rede.cargas.push({ id: `carga:${p.id}`, a: b('F'), b: b('N'), potenciaW: ch.potenciaW, tensaoNominalV: ch.tensaoV });
    }
  }
  for (const c of rede.chaves) c.ohm ??= F.contato.interruptorOhm;
  // Emendas (rodada 12): as vias do conector viram um no so; a torcida so junta depois de torcida.
  for (const [cx, c] of [...Object.entries(m.caixas), ...(temQuadro ? [[QUADRO, m.quadro]] : [])]) {
    for (const em of c.emendas ?? []) {
      if (em.tipo === 'torcida' && !(em.torcaoS > 0)) continue;
      const vias = em.tipo === 'conector' ? em.vias : 3;
      for (let n = 1; n <= vias; n++) ponte(`em:${cx}:${em.id}:${n}`, `EM:${cx}:${em.id}`);
    }
  }
  // Fios: as duas pontas ligadas (e descascadas: sem descascar a isolacao nao faz contato).
  const ligacoes = [];
  const validos = new Map();
  const bornesOk = (onde) => {
    if (!validos.has(onde)) validos.set(onde, new Set(bornesDoLugar(estado, onde).map((k) => k.id)));
    return validos.get(onde);
  };
  const pontaEm = new Map();
  const C = F.contato;
  const { idealMinMm, folgaMm } = regras.montagem.decape;
  /** Resistencia do contato (ohm): boa no borne apertado, alta no frouxo, no pouco cobre e na torcao curta. */
  const contatoOhm = (onde, l, decapeMm) => {
    const idEm = emendaDoBorne(l.borne);
    const em = idEm ? emendasDe(estado, onde).find((k) => k.id === idEm) : null;
    let ohm = C.bomOhm;
    if (em?.tipo === 'torcida') ohm = em.torcaoS < regras.montagem.emendas.torcida.torcaoMinS ? C.torcaoCurtaOhm : ohm;
    else if (!l.apertado) ohm = C.frouxoOhm;
    return decapeMm < idealMinMm - folgaMm ? Math.max(ohm, C.poucoCobreOhm) : ohm;
  };
  const ohmPonta = new Map();
  for (const onde of [...(temQuadro ? [QUADRO] : []), ...Object.keys(m.caixas)]) {
    const local = onde === QUADRO ? m.quadro : m.caixas[onde];
    for (const l of local.ligacoes) {
      if (!bornesOk(onde).has(l.borne)) continue;
      const decapeMm = Number(local.decapados?.[l.fio]) || 0;
      const contato = decapeMm > 0 && !borneQueimado(estado, l.borne); // rodada 23: borne queimado nao faz mais contato
      const ohm = contato ? contatoOhm(onde, l, decapeMm) : 0;
      ligacoes.push({ fio: l.fio, borne: l.borne, onde, decapeMm, apertado: !!l.apertado, ohm });
      if (contato) {
        pontaEm.set(l.fio, l.borne);
        ohmPonta.set(l.fio, ohm);
      }
    }
  }
  // Rodada 15 (medicao): ponta solta (ou sem descascar) vira um no proprio 'ponta:<id>' — o fio continua sendo um
  // condutor ate ela (a ponta solta de um fio ligado no disjuntor tem fase; o multimetro e o detector medem ali).
  const ponta = (f, onde) => pontaEm.get(`${f.id}@${onde}`) ?? `ponta:${f.id}@${onde}`;
  for (const f of livreDe(estado).fios) {
    const pontas = f.rabicho ? pontasDoRabicho(f) : [`${f.id}@${f.de}`, `${f.id}@${f.ate}`];
    const [a, b] = f.rabicho ? pontas.map((id) => pontaEm.get(id) ?? `ponta:${id}`) : [ponta(f, f.de), ponta(f, f.ate)];
    const doFio = (regras.resistividadeCobreOhmMm2PorM * comprimentoFio(estado, regras, f)) / f.secaoMm2;
    rede.condutores.push({
      id: f.id, a, b, izA: regras.capacidadeConducaoA[String(f.secaoMm2)] ?? 0, secaoMm2: f.secaoMm2, eletrodutos: f.eletrodutos ?? [],
      ohm: doFio + pontas.reduce((t, id) => t + (ohmPonta.get(id) ?? 0), 0), ...(fioRompido(estado, f.id) ? { aberto: true } : {}),
    });
  }
  rede.condutores.push(...contatosEntreFios(estado, rede.condutores, regras)); // rodada 23: capas derretidas no mesmo eletroduto
  const opcoes = {
    tensaoNominalV: V, tensaoAcesaFrac: L.tensaoAcesaFrac, tensoesBivolt: L.fornecimento?.tensoesBivolt, tensaoQueimaFrac: L.fornecimento?.tensaoQueimaFrac,
    magnetico: F.disjuntor.magnetico, eletronico: F.eletronico,
  };
  return { rede, opcoes, ligacoes };
}

let cache = { chave: null, valor: null };
/** Resolve a rede do estado (cache pelo estado de instalacao, montagem e energia). */
export function resolverLivre(estado, fase, regras) {
  // Rodada 23: as temperaturas mudam varias vezes por segundo e nao mexem na rede (so o que elas romperam e as partidas).
  const l = livreDe(estado), en = l.energia;
  const chave = [estado.instalacao, estado.montagem, l.fios, l.quadro, l.fornecimento, l.danos, en.padrao, en.componentes, en.interruptores, en.aparelhos, en.desligados, en.queimados,
    en.termica?.registro, Object.entries(en.termica?.partidas ?? {}).filter(([, k]) => k.ok).map(([p, k]) => `${p}=${k.id}`).join()];
  if (cache.valor && cache.fase === fase.tensaoV && cache.chave.every((x, i) => x === chave[i])) return cache.valor;
  const { rede, opcoes, ligacoes } = redeDoLivre(estado, fase, regras);
  const r = resolverRede(rede, opcoes);
  cache = { chave, fase: fase.tensaoV, valor: { ...r, rede, ligacoes, opcoes } };
  return cache.valor;
}

/** Onde aconteceu um desarme (caixas do caminho do curto ou o quadro): ['cx-...' | 'quadro']. */
function lugaresDoDesarme(d) {
  if (d.protecaoId === PADRAO_LIVRE) return [LUGAR_PADRAO];
  if (d.motivo !== 'curto') return [QUADRO];
  const caixas = [...new Set((d.caminho ?? []).map(ondeDoBorne).filter((o) => o && o !== QUADRO))];
  return caixas.length ? caixas : [QUADRO];
}

/**
 * Roda o solucionador e grava o que e instantaneo: desarme magnetico, DR e carga queimada por tensao (a protecao fica
 * 'desarmado' ate o jogador rearmar). A sobrecarga leva tempo: src/jogo/fisica.js (avancarFisica).
 * energia.eventos conta os desarmes, energia.ultimo guarda o ultimo ({ protecaoId, motivo, entre, lugares, outros }) e
 * energia.pendentes os eventos da fisica que o proximo avancarFisica entrega. Sem nada novo: o mesmo estado.
 */
export function energizar(estado, fase, regras) {
  if (!ehLivre(estado)) return estado;
  estado = acertarDanos(estado); // rodada 23: a peca danificada saiu? o dano sai com ela
  const r = resolverLivre(estado, fase, regras);
  // Rodada 17: carga com tensao demais (127 V ligado em 220 V) queima: para, faisca e aviso (ate trocar o aparelho).
  const queimas = Object.entries(r.cargas).filter(([, c]) => c.sobretensao).map(([id, c]) => ({ pontoId: id.replace(/^carga:/, ''), c }));
  if (!r.desarmes.length && !queimas.length) return limparTermica(estado, r);
  const F = regras.livre.fisica;
  const pronto = comEnergia(estado, (en) => {
    const componentes = { ...en.componentes };
    let padrao = en.padrao ?? 'ligado';
    const pendentes = [...(en.pendentes ?? [])];
    // Rodada 18: por que cada protecao desarmou (a ajuda H mostra): { motivo, entre, correnteA, residualMa }.
    const motivos = { ...(en.motivos ?? {}) };
    for (const d of r.desarmes) {
      if (d.protecaoId === PADRAO_LIVRE) padrao = 'desarmado';
      else componentes[d.protecaoId] = 'desarmado';
      motivos[d.protecaoId] = { motivo: d.motivo, entre: d.entre ?? null, correnteA: d.correnteA ?? null, residualMa: d.residualMa ?? null };
      pendentes.push({ tipo: 'desarme', alvo: d.protecaoId, causa: d.motivo, dados: { ...motivos[d.protecaoId], magnetico: !!d.magnetico, partida: !!d.partida, lugares: lugaresDoDesarme(d) } });
      if (d.acimaDaCapacidade) pendentes.push({ tipo: 'protecao-danificada', alvo: d.protecaoId, causa: 'curto', dados: { correnteA: d.correnteA, capacidadeA: F.disjuntor.capacidadeInterrupcaoA } });
    }
    const queimados = { ...(en.queimados ?? {}) };
    for (const q of queimas) {
      queimados[q.pontoId] = { tensaoV: Math.round(q.c.tensaoV), nominalV: q.c.nominalV };
      pendentes.push({ tipo: 'carga-queimada', alvo: q.pontoId, causa: 'sobretensao', dados: { ...queimados[q.pontoId], pontoId: pontoDaChave(q.pontoId), aparelhoId: aparelhoDaTomada(estado, q.pontoId, regras)?.id ?? null } });
    }
    // O calor do curto ate o disjuntor abrir (I²t): esquenta o caminho todo e pode passar dos limites na hora.
    let termica = en.termica;
    for (const correntes of r.pulsos) termica = pulsoTermico(termica, r, regras, correntes, F.disjuntor.disparoMagneticoS);
    if (r.pulsos.length) {
      const registro = { ...(termica.registro ?? {}) };
      for (const g of ['fios', 'bornes']) for (const [id, tempC] of Object.entries(termica[g])) for (const [tipo, limite] of limitesDe(g, F)) {
        if (tempC < limite || registro[chaveRegistro(tipo, id)]) continue;
        registro[chaveRegistro(tipo, id)] = true;
        pendentes.push({ tipo, alvo: id, causa: 'curto', dados: { tempC } });
      }
      termica = { ...termica, registro };
    }
    let ultimo;
    if (queimas.length) {
      const q = queimas[queimas.length - 1];
      ultimo = { protecaoId: null, motivo: 'queima', entre: null, pontoId: q.pontoId, tensaoV: Math.round(q.c.tensaoV), nominalV: q.c.nominalV, lugares: [idCaixa(q.pontoId)] };
    } else {
      // Varios juntos no mesmo curto: o principal e o de menor corrente (o do circuito).
      const juntos = r.desarmes.filter((d) => d.rodada === r.desarmes[r.desarmes.length - 1].rodada);
      const d = juntos[0];
      ultimo = { protecaoId: d.protecaoId, motivo: d.motivo, entre: d.entre ?? null, lugares: lugaresDoDesarme(d), ...(juntos.length > 1 ? { outros: juntos.slice(1).map((k) => k.protecaoId) } : {}) };
    }
    return { ...en, padrao, componentes, queimados, motivos, pendentes, ...(termica ? { termica } : {}), eventos: (en.eventos ?? 0) + r.desarmes.length + queimas.length, ultimo };
  });
  return limparTermica(pronto, resolverLivre(pronto, fase, regras));
}

/** Tira da termica o que nao existe mais (fio removido, borne que saiu) e a partida de motor que ficou sem energia. */
function limparTermica(estado, r) {
  const t = livreDe(estado).energia.termica;
  if (!t) return estado;
  const fios = new Set(livreDe(estado).fios.map((f) => f.id));
  const bornes = new Map();
  const temBorne = (b) => {
    const onde = ondeDoBorne(b);
    if (!bornes.has(onde)) bornes.set(onde, new Set(bornesDoLugar(estado, onde).map((k) => k.id)));
    return bornes.get(onde).has(b);
  };
  const comps = new Set([PADRAO_LIVRE, ...montagemDe(estado).quadro.trilho.map((k) => k.componente.id)]);
  const filtra = (o, ok) => (o && Object.keys(o).some((k) => !ok(k)) ? Object.fromEntries(Object.entries(o).filter(([k]) => ok(k))) : o);
  const novo = {
    ...t, fios: filtra(t.fios, (k) => fios.has(k)), isolacao: filtra(t.isolacao, (k) => fios.has(k)), bornes: filtra(t.bornes, temBorne), protecoes: filtra(t.protecoes, (k) => comps.has(k)),
    registro: filtra(t.registro, (k) => {
      const [, tipo, alvo] = /^([^:]+):(.*)$/.exec(k);
      return tipo.startsWith('fio-') ? fios.has(alvo) : temBorne(alvo);
    }),
    partidas: filtra(t.partidas, (p) => r.cargas[`carga:${p}`]?.correnteA > 0),
  };
  if (Object.keys(novo).every((k) => novo[k] === t[k])) return estado;
  return comEnergia(estado, (en) => ({ ...en, termica: Object.fromEntries(Object.entries(novo).filter(([, v]) => v !== undefined)) }));
}
/** Peca trocada por uma nova: esquece temperatura e limites passados dela (fio, borne ou protecao). */
export function esquecerFisica(estado, alvo) {
  const t = livreDe(estado).energia.termica;
  if (!t) return estado;
  const sem = (o, ok) => (o ? Object.fromEntries(Object.entries(o).filter(([k]) => ok(k))) : o);
  const n = Object.fromEntries(Object.entries(t).map(([g, o]) => [g, sem(o, (k) => k !== alvo && !(g === 'registro' && k.endsWith(`:${alvo}`) && k.slice(k.indexOf(':') + 1) === alvo))]));
  return comEnergia(estado, (en) => ({ ...en, termica: n }));
}

let cacheEnergia = { chave: [], valor: null };
/**
 * O que a cena e o HUD mostram: {
 *   componentes: { PADRAO|Qn: 'ligado'|'desligado'|'desarmado' }, geral: Qn|null, luzes: [pontoId acesos], tomadas: { pontoId: V },
 *   entrada: { quadro: bool, fios: [ids do padrao ao quadro], tensaoQuadroV },
 *   interruptores: { pontoId: pos }, chuveiros: { pontoId: { ligado, aquecendo } }, fiosQuentes, eletrodutosQuentes,
 *   avisos: [{ tipo: 'choque'|'aquecimento', onde, pontoId?, texto }], cargaTotalW
 * }
 */
export function energiaLivre(estado, fase, regras) {
  const r = resolverLivre(estado, fase, regras);
  const { energia: en, fornecimento: f0, fios: fs0 } = livreDe(estado);
  // So as temperaturas mudaram (tique da fisica): o que a cena mostra e o mesmo.
  const chave = [r, estado.instalacao, estado.montagem, fs0, f0, en.queimados, en.ultimo, en.eventos, en.componentes, en.padrao, en.interruptores, en.aparelhos, en.desligados];
  if (cacheEnergia.valor && chave.every((x, i) => x === cacheEnergia.chave[i])) return cacheEnergia.valor;
  const valor = calcularEnergia(estado, fase, regras, r);
  cacheEnergia = { chave, valor };
  return valor;
}
function calcularEnergia(estado, fase, regras, r) {
  const en = livreDe(estado).energia;
  const m = montagemDe(estado);
  const L = regras.livre;
  const V = (n) => r.nos[n] ?? null;
  // Rodada 17: diferenca de tensao pelos fasores (F1-F2 = 220 V no bifasico).
  const dV = (a, b) => {
    const fa = r.fasores?.[a], fb = r.fasores?.[b];
    return abs(subtrair(comoCx(fa ?? 0), comoCx(fb ?? 0)));
  };
  const forn = dadosFornecimento(regras, fornecimentoDe(estado));
  let conexFechadas = null;
  /** Marcacao da tomada: a tensao do circuito entre dois bornes (pelo que eles alcancam com tudo fechado) ou null. */
  const marcacao = (a, b) => {
    conexFechadas ??= conexoesLivre(estado, fase, regras, { chavesFechadas: true });
    const fa = conexFechadas.fixo(a), fb = conexFechadas.fixo(b);
    if (!fa || !fb || fa === fb) return null;
    const ehFase = (n) => n.startsWith('REDE:F');
    if (ehFase(fa) && ehFase(fb)) return forn.faseFaseV ?? null;
    return ehFase(fa) || ehFase(fb) ? forn.faseNeutroV : null;
  };
  const queimados = en.queimados ?? {};
  const nomeDoPonto = (p, mod, chave = p.id) => {
    if (mod.tipo === 'chuveiro') return `Chuveiro ${dadosChuveiro(mod, regras).tensaoV} V`;
    if (mod.tipo === 'bocal' || mod.tipo === 'plafon') return `Lâmpada ${mod.potenciaW ?? L.cargas.lampadaW} W ${Number(mod.tensaoV) > 0 ? `${mod.tensaoV} V` : 'bivolt'}`;
    return aparelhoDaTomada(estado, chave, regras)?.nome ?? 'Aparelho';
  };
  const luzesFracas = [];
  const brilhos = {};
  const componentes = { [PADRAO_LIVRE]: en.padrao ?? 'ligado' };
  for (const t of m.quadro.trilho) if (t.componente.tipo !== 'dps' && !ehBloco(t.componente)) componentes[t.componente.id] = en.componentes[t.componente.id] ?? 'desligado';
  const luzes = [];
  const tomadas = {};
  const chuveiros = {};
  const interruptores = {};
  const campainhas = []; // rodada 16: cigarras com tensao (tocando)
  const emPartida = Object.values(r.cargas).some((c) => c.partindo); // dura menos de 1 s: nao conta como fio quente
  const fiosQuentes = emPartida ? [] : Object.entries(r.condutores).filter(([id, c]) => c.aquecendo && !id.startsWith('ponte:')).map(([id]) => id);
  const quentes = new Set(fiosQuentes);
  const fios = livreDe(estado).fios;
  const avisos = [];
  for (const p of estado.instalacao.pontos) {
    const cx = idCaixa(p.id);
    const mod = m.caixas[cx]?.modulo;
    if (!mod) continue;
    const carga = r.cargas[`carga:${p.id}`];
    const t1 = tomadasDoModulo(p.id, mod)[0];
    const vfn = dV(`mod:${cx}:${t1?.F ?? 'F'}`, `mod:${cx}:${t1?.N ?? 'N'}`);
    if (teclasDe(mod).length || mod.tipo === 'pulsador') interruptores[p.id] = mod.tipo === 'pulsador' ? en.interruptores[p.id] === true : posicaoInterruptor(estado, p.id);
    const q = queimados[p.id];
    const daTomada = aparelhosDoPonto(estado, p.id, mod, regras).map((t) => t.chave);
    for (const chave of daTomada.length ? daTomada : [p.id]) {
      const carga = r.cargas[`carga:${chave}`];
      const q = queimados[chave];
      if (q) avisos.push({ tipo: 'queima', onde: cx, pontoId: p.id, chave, texto: `${nomeDoPonto(p, mod, chave)} ligado em ${q.tensaoV} V — queimou (tensão errada). ${mod.tipo === 'chuveiro' ? 'Arrume a tensão e troque a resistência com Remover.' : mod.tipo === 'bocal' || mod.tipo === 'plafon' ? 'Arrume a tensão e troque a lâmpada com Remover.' : 'Troque o aparelho na tomada.'}` });
      else if (carga?.fraca && carga.tensaoV > 20) avisos.push({ tipo: 'aviso', onde: cx, pontoId: p.id, chave, texto: `${nomeDoPonto(p, mod, chave)} com ${Math.round(carga.tensaoV)} V — ${mod.tipo === 'chuveiro' ? 'fica morno' : mod.tipo === 'bocal' || mod.tipo === 'plafon' ? `acende fraca (~${Math.round(carga.brilho * 100)} % do brilho)` : 'funciona fraco'}: tensão abaixo da dele.` });
    }
    if (mod.tipo === 'bocal' || mod.tipo === 'plafon') {
      if (carga?.ligada) luzes.push(p.id);
      else if (carga?.fraca && carga.brilho > 0.05) luzesFracas.push(p.id);
      if (carga && (carga.ligada || carga.fraca)) brilhos[p.id] = Math.round(carga.brilho * 100) / 100;
    } else if (t1) {
      // Rodada 23: `itens` = uma entrada por tomada (a dupla tem 2; benjamim com as bocas dele). O resto resume a primeira.
      const n = (borne) => `mod:${cx}:${borne}`;
      const itens = detalharTomadas(estado, p.id, mod, regras, { cargas: r.cargas, dV: (a, b) => dV(n(a), n(b)), marcacao: (a, b) => marcacao(n(a), n(b)) });
      const { aparelho: ap, bocas } = itens[0];
      const noBenjamim = (bocas ?? []).map((k) => k.aparelho).filter(Boolean);
      tomadas[p.id] = {
        tensaoV: vfn, marcacaoV: itens[0].marcacaoV, aparelho: !!ap, ligada: !!ap?.ligada || noBenjamim.some((k) => k.ligada), fraco: !!ap?.fraco, queimado: !!q,
        ...(ap ? { aparelhoId: ap.id, aparelhoNome: ap.nome, potenciaW: bocas ? noBenjamim.reduce((t, k) => t + (k.botao ? k.potenciaW : 0), 0) : ap.potenciaW, aparelhoTensaoV: ap.tensaoV } : {}),
        itens,
      };
      if (itens[1]) Object.assign(tomadas[p.id], { tensao2V: itens[1].tensaoV, marcacao2V: itens[1].marcacaoV });
      for (const t of itens) {
        const limite = t.bocas ? Math.min(t.tomadaA, t.aparelho.correnteMaxA) : t.tomadaA;
        // A partida de um motor dura menos de 1 s: nao esquenta.
        const partindo = Object.entries(r.cargas).some(([id, c]) => c.partindo && (id === `carga:${t.chave}` || id.startsWith(`carga:${t.chave}/`)));
        if (!partindo && t.correnteA > limite * 1.02) avisos.push({ tipo: 'aquecimento', onde: cx, pontoId: p.id, chave: t.chave, texto: `${t.bocas ? t.aparelho.nome : `Tomada de ${t.tomadaA} A`} com ${t.correnteA.toFixed(1).replace('.', ',')} A: aguenta ${limite} A e esquenta. Tire aparelhos.` });
      }
    } else if (mod.tipo === 'campainha') {
      if (carga?.ligada) campainhas.push(p.id);
    } else if (mod.tipo === 'cego') continue;
    else if (mod.tipo === 'chuveiro') {
      const aquecendo = fios.some((f) => quentes.has(f.id) && (f.de === cx || f.ate === cx));
      chuveiros[p.id] = { ligado: !!carga?.ligada, aquecendo, aparelho: aparelhoLigado(estado, p.id, mod), tensaoV: dadosChuveiro(mod, regras).tensaoV, morno: !!carga?.fraca && carga.tensaoV > 20, queimado: !!q };
    }
    // Carcaca (borne de terra) energizada: fase ligada no PE.
    const vpe = Math.max(-1, ...(MODULOS[mod.tipo]?.bornes ?? []).filter((b) => b.papel === 'terra').map((b) => V(`mod:${cx}:${b.nome}`) ?? -1));
    if (vpe >= L.limiteChoqueV) avisos.push({ tipo: 'choque', onde: cx, pontoId: p.id, texto: `${NOME_PONTO[p.tipo] ?? 'Caixa'}: o borne de terra está com ${Math.round(vpe)} V — a carcaça dá choque.` });
  }
  // Pontas: cobre exposto energizado (choque) e borne frouxo / pouco cobre com corrente (mau contato).
  const { idealMinMm, idealMaxMm, folgaMm } = regras.montagem.decape;
  const corrente = (fio) => r.condutores[String(fio).split('@')[0]]?.correnteA ?? 0;
  const nomeLugar = (onde) => (onde === QUADRO ? 'Quadro' : onde === LUGAR_PADRAO ? 'Padrão' : NOME_PONTO[estado.instalacao.pontos.find((p) => idCaixa(p.id) === onde)?.tipo] ?? 'Caixa');
  const emendaDe = (l) => {
    const id = emendaDoBorne(l.borne);
    return id ? emendasDe(estado, l.onde).find((e) => e.id === id) ?? null : null;
  };
  for (const l of r.ligacoes) {
    const v = V(l.borne);
    const fioId = String(l.fio).split('@')[0];
    const em = emendaDe(l);
    if (em?.tipo === 'torcida') continue; // a emenda torcida tem as regras dela (abaixo)
    const ondeFica = em ? 'no conector' : 'no borne';
    if (l.decapeMm > idealMaxMm + folgaMm && v != null && v >= L.limiteChoqueV) avisos.push({ tipo: 'choque', onde: l.onde, texto: `${nomeLugar(l.onde)}: o fio ${fioId} está descascado ${l.decapeMm} mm — cobre exposto energizado, dá choque.` });
    if (corrente(l.fio) > 0.01 && (!l.apertado || (l.decapeMm > 0 && l.decapeMm < idealMinMm - folgaMm))) {
      avisos.push({ tipo: 'aquecimento', onde: l.onde, texto: `${nomeLugar(l.onde)}: o fio ${fioId} ${!l.apertado ? (em ? 'está com a alavanca do conector aberta' : 'está com o parafuso frouxo') : `tem pouco cobre ${ondeFica}`} — mau contato, esquenta.` });
    }
    if (l.decapeMm <= 0) avisos.push({ tipo: 'aquecimento', onde: l.onde, texto: `${nomeLugar(l.onde)}: o fio ${fioId} entrou no borne sem descascar — não faz contato.` });
  }
  // Emenda torcida: sem fita (ou pouca) = cobre exposto (choque se tiver tensao); torcao curta = mau contato.
  const T = regras.montagem.emendas.torcida;
  for (const [cx, c] of Object.entries(m.caixas)) {
    for (const em of c.emendas ?? []) {
      if (em.tipo !== 'torcida' || !(em.torcaoS > 0)) continue;
      const ligs = r.ligacoes.filter((l) => l.onde === cx && emendaDoBorne(l.borne) === em.id);
      if (!ligs.length) continue;
      const v = V(`EM:${cx}:${em.id}`);
      if ((em.fitaS || 0) < T.fitaMinS && v != null && v >= L.limiteChoqueV) avisos.push({ tipo: 'choque', onde: cx, texto: `${nomeLugar(cx)}: emenda torcida ${(em.fitaS || 0) > 0 ? 'com pouca fita' : 'sem fita'} — cobre exposto com ${Math.round(v)} V, dá choque.` });
      const comCorrente = ligs.some((l) => corrente(l.fio) > 0.01);
      if (comCorrente && (em.torcaoS < T.torcaoMinS || ligs.some((l) => l.decapeMm > 0 && l.decapeMm < idealMinMm - folgaMm))) avisos.push({ tipo: 'aquecimento', onde: cx, texto: `${nomeLugar(cx)}: emenda torcida ${em.torcaoS < T.torcaoMinS ? 'com torção curta' : 'com pouco cobre'} — mau contato, esquenta.` });
    }
  }
  for (const id of fiosQuentes) {
    const f = fios.find((k) => k.id === id);
    if (f) avisos.push({ tipo: 'aquecimento', onde: f.ate, texto: `${f.rabicho ? 'Rabicho' : 'Fio'} ${id} (${mm2(f.secaoMm2)}) com ${r.condutores[id].correnteA.toFixed(1).replace('.', ',')} A — passa do que ele aguenta (${regras.capacidadeConducaoA[String(f.secaoMm2)]} A) e esquenta.` });
  }
  const eletrodutosQuentes = [...new Set(fios.filter((f) => quentes.has(f.id)).flatMap((f) => f.eletrodutos))];
  const cargaTotalW = Object.values(r.cargas).reduce((s, c) => s + c.correnteA * c.tensaoV, 0);
  const temQuadro = !!livreDe(estado).quadro;
  const vq = temQuadro ? Math.max(0, ...bornesDoQuadro(estado).map((b) => Math.abs(V(b.id) ?? 0))) : 0;
  const entrada = { quadro: temQuadro, fios: fios.filter((f) => (f.de === LUGAR_PADRAO && f.ate === QUADRO) || (f.ate === LUGAR_PADRAO && f.de === QUADRO)).map((f) => f.id), tensaoQuadroV: Math.round(vq) };
  return { componentes, geral: geralDoQuadro(estado), entrada, campainhas, luzes, luzesFracas, brilhos, fornecimento: forn.id, tomadas, chuveiros, interruptores, fiosQuentes, eletrodutosQuentes, avisos, cargaTotalW, desarmes: r.desarmes, ultimo: en.ultimo, eventos: en.eventos ?? 0 };
}

// ---------- ligacoes de resistencia zero (rodada 16: o quadro e todo manual) ----------
/**
 * Grupos de nos ligados por resistencia zero (fios, rabichos, pontes de barramento/pente/emenda). chavesFechadas:
 * conta tambem disjuntores e interruptores como fechados (para "de onde vem a alimentacao", sem olhar a posicao).
 * Devolve { grupo(no) -> raiz, mesmo(a, b), fixo(no) -> 'REDE:F'|'REDE:F2'|'REDE:N'|'TERRA'|null }.
 */
export function conexoesLivre(estado, fase, regras, { chavesFechadas = false } = {}) {
  return conexoesDaRede(redeDoLivre(estado, fase, regras).rede, { chavesFechadas });
}
/** O mesmo, de uma rede pronta. Rodada 26: `abertas` = protecoes que ficam abertas (ids); `semFio` = como se o fio nao existisse. */
export function conexoesDaRede(rede, { chavesFechadas = false, abertas = [], semFio = null } = {}) {
  const pai = new Map();
  const achar = (x) => {
    let r = x;
    while (pai.has(r) && pai.get(r) !== r) r = pai.get(r);
    pai.set(x, r);
    return r;
  };
  const unir = (a, b) => {
    const ra = achar(a), rb = achar(b);
    if (ra !== rb) pai.set(ra, rb);
  };
  // A ligacao neutro-terra do padrao fica fora: no quadro, neutro e terra sao barras diferentes.
  for (const c of rede.condutores) if (!c.aterramento && !c.aberto && !c.dano && c.id !== semFio) unir(c.a, c.b);
  const cortadas = new Set(abertas.length ? rede.protecoes.filter((p) => abertas.includes(p.id)).flatMap((p) => p.chaves) : []);
  if (chavesFechadas) for (const c of rede.chaves) if (!cortadas.has(c.id)) unir(c.a, c.b);
  const fixos = new Map();
  for (const n of ['TERRA', 'REDE:N', ...(rede.fixos['REDE:F2'] !== undefined ? ['REDE:F2'] : []), 'REDE:F']) fixos.set(achar(n), n);
  return { grupo: achar, mesmo: (a, b) => achar(a) === achar(b), fixo: (n) => fixos.get(achar(n)) ?? null };
}
/** Map componenteId -> DR/DDR que o protege (DR cuja saida chega na entrada dele; DDR: ele mesmo) ou null. */
export function drsDosComponentes(estado, fase, regras) {
  const trilho = montagemDe(estado).quadro.trilho;
  const cx = conexoesLivre(estado, fase, regras);
  const drs = trilho.filter((t) => t.componente.tipo === 'dr').map((t) => t.componente);
  const r = new Map();
  for (const t of trilho) {
    const c = t.componente;
    if (ehBloco(c)) continue;
    if (c.tipo === 'idr') {
      r.set(c.id, c);
      continue;
    }
    const entradas = c.tipo === 'disjuntor' && c.polos === 1 ? [`dj:${c.id}:in`] : [`dj:${c.id}:in:1`, `dj:${c.id}:in:2`];
    r.set(c.id, drs.find((d) => d.id !== c.id && entradas.some((e) => cx.mesmo(e, `dj:${d.id}:out:1`) || cx.mesmo(e, `dj:${d.id}:out:2`))) ?? null);
  }
  return r;
}

// ---------- circuitos (o que esta ligado em cada disjuntor) ----------
/** Rodada 32: grupo de pontos (bloco ou conector do quadro) de um borne: 'BLOCO:Q5:0' | 'EM:quadro:EM1' | null. */
function grupoNoQuadro(estado, borne) {
  const em = emendaDoBorne(borne);
  if (em) return `EM:${QUADRO}:${em}`;
  const bloco = blocoDoBorne(estado, borne);
  if (!bloco) return null;
  const nome = String(borne).split(':').slice(2).join(':');
  return `BLOCO:${bloco.id}:${gruposDoBloco(bloco).findIndex((g) => g.includes(nome))}`;
}
/**
 * Fios que saem do quadro por este componente: { fios: [ids que vao para a obra], jumpers: [rabichos ate as derivacoes] }.
 * Rodada 32: alem do borne de saida, segue os rabichos ate os bornes, o repartidor e os conectores do quadro (e de um
 * para o outro). Rabicho que vai a outro disjuntor ou a uma barra continua sendo ligacao do quadro, nao circuito.
 */
export function saidasDoComponente(estado, componenteId) {
  const q = montagemDe(estado).quadro;
  const rabichos = new Set(livreDe(estado).fios.filter((f) => f.rabicho).map((f) => f.id));
  const pref = `dj:${componenteId}:out`;
  const fila = [null]; // null = os bornes de saida; depois, os grupos de derivacao
  const vistos = new Set(fila);
  const fios = new Set(), jumpers = new Set();
  while (fila.length) {
    const g = fila.shift();
    for (const l of q.ligacoes) {
      if (g === null ? !l.borne.startsWith(pref) : grupoNoQuadro(estado, l.borne) !== g) continue;
      const id = l.fio.split('@')[0];
      if (!rabichos.has(id)) {
        fios.add(id);
        continue;
      }
      const outra = q.ligacoes.find((k) => k.fio !== l.fio && k.fio.split('@')[0] === id);
      const prox = outra && grupoNoQuadro(estado, outra.borne);
      if (!prox) continue;
      jumpers.add(id);
      if (!vistos.has(prox)) {
        vistos.add(prox);
        fila.push(prox);
      }
    }
  }
  return { fios: [...fios], jumpers: [...jumpers] };
}
/**
 * Circuitos que saem do quadro: um por componente de protecao com fio na saida.
 * [{ componenteId, componente, fios: [ids], pontos: [ids], secaoMinMm2, cargaW, dr: bool, fases: ['REDE:F'|'REDE:F2'] (de
 * onde vem cada entrada, tudo fechado), pontosFF: [ids com a carga entre duas fases], tensaoV: 127 | 220 }].
 * Segue os fios pelas caixas. Cada peca (tecla ou tomada do conjunto, rodada 27) e cada emenda (rodada 33) e uma passagem
 * separada: varios circuitos podem dividir a mesma caixa. O ponto entra no circuito pelo lado da fase; pelo neutro e pelo
 * terra so se recolhem os fios. tomadas: { [pontoId]: [chaves das tomadas deste circuito] }. soltosEm: caixas onde um fio do
 * circuito chega e esta com a ponta solta. cargas: { [pontoId]: W ou VA previstos }; minimosVA: o da norma em cada tomada.
 */
export function circuitosLivres(estado, fase, regras) {
  const m = montagemDe(estado);
  const fios = livreDe(estado).fios;
  const ligPorLugar = new Map();
  for (const onde of [QUADRO, ...Object.keys(m.caixas)]) ligPorLugar.set(onde, (onde === QUADRO ? m.quadro : m.caixas[onde]).ligacoes);
  const comps = [...m.quadro.trilho].sort((a, b) => a.posicao - b.posicao);
  // Rodada 16: o DR de cada disjuntor e o que alimenta a entrada dele de verdade (rabicho/pente da saida do DR).
  const drAntes = drsDosComponentes(estado, fase, regras);
  const cargaDe = (p, tomadas, minimoVA) => {
    const mod = m.caixas[idCaixa(p.id)]?.modulo;
    if (!mod) return 0;
    if (mod.tipo === 'bocal' || mod.tipo === 'plafon') return Number(mod.potenciaW) || regras.livre.cargas.lampadaW;
    if (tomadas.length) return cargaPrevistaVA(estado, p.id, mod, regras, tomadas, minimoVA); // o conjunto conta como um ponto de tomada
    if (mod.tipo === 'chuveiro') return dadosChuveiro(mod, regras).potenciaW;
    return 0;
  };
  // Rodada 17 (127/220 V): de que fase vem cada entrada (tudo fechado) e se a carga do ponto fica entre duas fases.
  const forn = dadosFornecimento(regras, fornecimentoDe(estado));
  const cxF = conexoesLivre(estado, fase, regras, { chavesFechadas: true });
  const ehFase = (n) => !!n && n.startsWith('REDE:F');
  const entreFases = (p, tomadas) => {
    const cx = idCaixa(p.id);
    const mod = m.caixas[cx]?.modulo;
    const pares = temTomada(mod) ? tomadasDoModulo(p.id, mod).filter((k) => tomadas.includes(k.chave)) : ['bocal', 'plafon', 'chuveiro', 'campainha'].includes(mod?.tipo) ? [{ F: 'F', N: 'N' }] : [];
    return pares.some((k) => {
      const a = cxF.fixo(`mod:${cx}:${k.F}`), b = cxF.fixo(`mod:${cx}:${k.N}`);
      return ehFase(a) && ehFase(b) && a !== b;
    });
  };
  /**
   * Passagem de um borne na caixa: a emenda ('em:EM1'), a peca do conjunto ('peca:0') ou o modulo inteiro ('mod'). Rodada
   * 33: vale para TODA caixa. Antes a octogonal ou a caixa de passagem contavam como um no so, e dois circuitos com
   * conectores separados na mesma caixa viravam um (a Inspecao somava as cargas e acusava bitola, DR e chuveiro a toa).
   */
  const conjunto = (onde) => partesDoModulo(m.caixas[onde]?.modulo).length > 1;
  const passagem = (onde, borne) => {
    const em = emendaDoBorne(borne);
    return em ? `em:${em}` : conjunto(onde) ? `peca:${parteDoBorne(m.caixas[onde].modulo, String(borne).split(':')[2])}` : 'mod';
  };
  /** O fio chega neste borne pelo lado do neutro ou do terra? Por ali ele nao alimenta a peca (pode ser de outro circuito). */
  const papeis = new Map();
  const peloRetorno = (onde, borne, fio) => {
    const de = cxF.fixo(borne);
    if (de) return !ehFase(de);
    if (!papeis.has(onde)) papeis.set(onde, new Map(bornesDaCaixa(estado, onde).map((b) => [b.id, b.papel])));
    return ['neutro', 'terra'].includes(papeis.get(onde).get(borne)) && funcaoDaCor(fio.cor) !== 'fase'; // sem alimentacao: vale a cor
  };
  const r = [];
  for (const t of comps) {
    const c = t.componente;
    if (c.tipo === 'dps' || c.tipo === 'dr' || ehBloco(c)) continue;
    // Rodada 16: rabicho na saida (do geral ao pente, do DR aos disjuntores) e ligacao do quadro, nao circuito.
    // Rodada 32: rabicho ate um borne, repartidor ou conector do quadro e derivacao: os fios de la sao deste circuito.
    const { fios: saidas, jumpers } = saidasDoComponente(estado, c.id);
    if (!saidas.length) continue;
    const vistosF = new Set([...saidas, ...jumpers]);
    const vistosP = new Set(); // 'caixa|passagem'
    const soltosEm = new Set(); // caixas onde um fio do circuito chega e ainda nao foi ligado
    const doRetorno = new Map(); // fio -> 'caixa|peca' onde ele chegou pelo neutro ou pelo terra
    const fila = [...saidas];
    while (fila.length) {
      const id0 = fila.shift();
      const f = fios.find((k) => k.id === id0);
      if (!f) continue;
      for (const onde of new Set([f.de, f.ate])) {
        if (onde === QUADRO) continue;
        const ligs = ligPorLugar.get(onde) ?? [];
        const daqui = ligs.filter((l) => l.fio.split('@')[0] === id0);
        if (!daqui.length) soltosEm.add(onde);
        for (const { borne } of daqui) {
          const k = passagem(onde, borne);
          if (!k.startsWith('em:') && peloRetorno(onde, borne, f)) {
            doRetorno.set(id0, [...(doRetorno.get(id0) ?? []), `${onde}|${k}`]);
            continue;
          }
          if (vistosP.has(`${onde}|${k}`)) continue;
          vistosP.add(`${onde}|${k}`);
          for (const l of ligs) {
            const id = l.fio.split('@')[0];
            if (vistosF.has(id) || passagem(onde, l.borne) !== k) continue;
            vistosF.add(id);
            fila.push(id);
          }
        }
      }
    }
    // Neutro (ou terra) que so vai a uma peca de outro circuito: veio pela emenda dividida, nao e deste.
    for (const [id, onde] of doRetorno) if (!saidas.includes(id) && onde.every((k) => !vistosP.has(k))) vistosF.delete(id);
    const lista = fios.filter((f) => vistosF.has(f.id));
    // O ponto e do circuito quando a peca dele e alimentada; na caixa sem peca (passagem, cego), quando a emenda e dele.
    const temPeca = (cx) => !!m.caixas[cx]?.modulo && bornesDaCaixa(estado, cx).length > 0;
    const pontos = estado.instalacao.pontos.filter((p) => {
      const cx = idCaixa(p.id);
      return [...vistosP].some((k) => k.startsWith(`${cx}|`) && (!temPeca(cx) || !k.startsWith(`${cx}|em:`)));
    });
    const vivos = lista.filter((f) => funcaoDaCor(f.cor) !== 'terra');
    const entradas = c.tipo === 'disjuntor' && c.polos === 1 ? [`dj:${c.id}:in`] : [`dj:${c.id}:in:1`, `dj:${c.id}:in:2`];
    const fasesC = [...new Set(entradas.map((e) => cxF.fixo(e)).filter(ehFase))].sort();
    const tomadas = {};
    for (const p of pontos) {
      const cx = idCaixa(p.id);
      const mod = m.caixas[cx]?.modulo;
      const lista = tomadasDoModulo(p.id, mod).filter((k) => vistosP.has(`${cx}|${passagem(cx, `mod:${cx}:${k.F}`)}`)).map((k) => k.chave);
      if (lista.length) tomadas[p.id] = lista;
    }
    const pontosFF = pontos.filter((p) => entreFases(p, tomadas[p.id] ?? [])).map((p) => p.id);
    const minimos = minimoTomadasVA(pontos.filter((p) => tomadas[p.id]), fase.comodos ?? [], regras); // rodada 33: 600 ou 100 VA
    const cargas = Object.fromEntries(pontos.map((p) => [p.id, cargaDe(p, tomadas[p.id] ?? [], minimos.get(p.id))]));
    r.push({
      fases: fasesC, pontosFF, tensaoV: pontosFF.length && forn.faseFaseV ? forn.faseFaseV : forn.faseNeutroV,
      componenteId: c.id, componente: c, fios: lista.map((f) => f.id), pontos: pontos.map((p) => p.id), tomadas, soltosEm: [...soltosEm],
      secaoMinMm2: lista.length ? Math.min(...(vivos.length ? vivos : lista).map((f) => f.secaoMm2)) : null,
      cargas, minimosVA: Object.fromEntries(minimos), cargaW: Object.values(cargas).reduce((s, v) => s + v, 0),
      dr: !!drAntes.get(c.id),
    });
  }
  return r;
}

// ---------- orcamento ----------
/** Custo do material usado (R$): caixas e modulos, componentes, eletroduto e fio por metro. */
export function orcamentoLivre(estado, fase, regras) {
  const m = montagemDe(estado);
  const itens = { pontos: 0, quadro: 0, eletrodutos: 0, fios: 0 };
  const q = livreDe(estado).quadro;
  if (q) itens.quadro += tipoQuadro(regras, q.modulos)?.preco ?? 0; // o padrao de entrada e da concessionaria: fora
  for (const c of estado.instalacao.caixas || []) {
    const mod = m.caixas[c.id]?.modulo ?? null;
    itens.pontos += precoPonto({ caixa: c.tipo, modulo: mod }, regras);
    for (const em of m.caixas[c.id]?.emendas ?? []) itens.pontos += em.tipo === 'conector' ? regras.livre.precos.conector[em.vias] ?? 0 : regras.livre.precos.fitaPorEmenda ?? 0;
  }
  for (const t of m.quadro.trilho) itens.quadro += precoComponente(t.componente, regras);
  for (const b of m.quadro.barramentos ?? []) itens.quadro += precoBarramento(b, regras);
  for (const p of m.quadro.pentes ?? []) itens.quadro += precoPente(p, regras);
  for (const t of m.quadro.trilhos ?? []) itens.quadro += precoTrilho(t, regras);
  for (const em of m.quadro.emendas ?? []) itens.quadro += regras.livre.precos.conector[em.vias] ?? 0;
  itens.quadro += (m.quadro.cegas ?? []).length * (regras.livre.precos.tampaCega ?? 0) + (m.quadro.canaleta ? regras.livre.precos.canaleta?.preco ?? 0 : 0);
  for (const e of estado.instalacao.eletrodutos) itens.eletrodutos += comprimentoM(e) * (regras.precos.eletrodutoPorM[e.diametroMm] ?? 0);
  for (const f of livreDe(estado).fios) itens.fios += comprimentoFio(estado, regras, f) * (regras.precos.fioPorM[f.secaoMm2] ?? 0);
  const total = Object.values(itens).reduce((s, v) => s + v, 0);
  return { ...Object.fromEntries(Object.entries(itens).map(([k, v]) => [k, Math.round(v * 100) / 100])), total: Math.round(total * 100) / 100, texto: real(total) };
}

// ---------- save (um por casa) ----------
export const CHAVE_LIVRE = 'simulador-eletricista:livre';
// v2 (rodada 7): casa do zero (quadro do jogador em livre.quadro, padrao de entrada como fonte, sem geral automatico).
// Save v1 (quadro e geral automaticos) e descartado: carregarLivre devolve { reiniciado: true } e o jogo avisa.
// v3 (rodada 11): estado.etiquetas (etiqueta de fio, caixa, modulo, conduite e quadro). v2 migra (etiquetas vazias).
// v4 (rodada 12): emendas nas caixas (montagem.caixas[cx].emendas). v3 migra (caixas sem emenda).
// v5 (rodada 13): rabicho (fio com rabicho: true, comprimentoCm e de === ate). v4 migra igual (nao tinha rabicho).
// v6 (rodada 16): quadro todo manual (barramentos avulsos, pente, padrao ligado a mao). v5 migra com migrarQuadroManual.
// v7 (rodada 17): livre.fornecimento ('bi127' | 'mono220'; rodada 34: 'mono127').
export const VERSAO_LIVRE = 8; // rodada 18: caderno do eletricista (calculadora) junto da casa, fora do estado (sem desfazer)
export const AVISO_MIGRACAO_OK = 'O quadro agora é todo manual: as ligações automáticas viraram rabichos, pente e barramentos (confira no close).';
export const AVISO_MIGRACAO_REFAZER = 'O quadro agora é todo manual: refaça as ligações. O quadro abriu desligado.';
/**
 * Save v5 -> v6: converte o que era automatico em pecas equivalentes. Padrao: cada ponta no borne da cor dela (F, N, PE).
 * Barramentos inclusos -> B1 (neutro) e B2 (terra) no mesmo lugar. Geral: rabicho azul da saida 2 a barra de neutro;
 * pente automatico so de disjuntores 1P/DPS -> pente monofasico + rabicho da saida 1. Com DR/2P/DDR no pente automatico
 * (ou borne cheio) nao da: o quadro abre desligado. Devolve { estado, ok }.
 */
export function migrarQuadroManual(e) {
  let ok = true;
  const m = e.montagem;
  const fios = [...(e.livre?.fios ?? [])];
  const caixas = { ...m.caixas };
  const decape = 11;
  const ligP = [], decP = {};
  const usados = { F: 0, N: 0, PE: 0 };
  for (const f of fios) {
    if (f.rabicho || (f.de !== LUGAR_PADRAO && f.ate !== LUGAR_PADRAO)) continue;
    const b = { neutro: 'N', terra: 'PE' }[funcaoDaCor(f.cor)] ?? 'F';
    if (usados[b] >= 2) {
      ok = false;
      continue;
    }
    usados[b] += 1;
    ligP.push({ fio: `${f.id}@${LUGAR_PADRAO}`, borne: `mod:${PADRAO_LUGAR}:${b}`, apertado: true });
    decP[`${f.id}@${LUGAR_PADRAO}`] = decape;
  }
  if (ligP.length) caixas[PADRAO_LUGAR] = { modulo: null, ligacoes: ligP, decapados: decP, fixado: false, espelho: false, emendas: [] };
  if (!e.livre?.quadro) return { estado: { ...e, montagem: { ...m, caixas } }, ok };
  const q0 = m.quadro;
  const barramentos = [{ id: 'B1', tipo: 'neutro', furos: 8, pos: { x: 64, y: -110 } }, { id: 'B2', tipo: 'terra', furos: 8, pos: { x: 64, y: -140 } }];
  let ligacoes = q0.ligacoes.map((l) => ({ ...l, borne: l.borne.replace(/^barra-neutro:/, 'barra-neutro-B1:').replace(/^barra-terra:/, 'barra-terra-B2:') }));
  const decapados = { ...q0.decapados };
  const pentes = [];
  const novoRabicho = (cor, de, ate) => {
    const id = proximoIdDe(fios, 'F');
    const sec = Math.max(1.5, ...fios.filter((f) => f.de === LUGAR_PADRAO || f.ate === LUGAR_PADRAO).map((f) => Number(f.secaoMm2) || 0));
    fios.push({ id, secaoMm2: sec, cor, de: QUADRO, ate: QUADRO, eletrodutos: [], rabicho: true, comprimentoCm: 20 });
    for (const [n, borne] of [[1, de], [2, ate]]) {
      ligacoes.push({ fio: `${id}@${QUADRO}#${n}`, borne, apertado: true });
      decapados[`${id}@${QUADRO}#${n}`] = decape;
    }
  };
  const nNo = (b) => ligacoes.filter((l) => l.borne === b).length;
  const { geral, alimentados } = penteDoTrilho(q0.trilho);
  if (geral) {
    const g = geral.componente.id;
    const furoLivre = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => !nNo(`barra-neutro-B1:${n}`));
    if (nNo(`dj:${g}:out:2`) < 2 && furoLivre) novoRabicho('azul-claro', `dj:${g}:out:2`, `barra-neutro-B1:${furoLivre}`);
    else ok = false;
    if (alimentados.length) {
      const simples = alimentados.every((t) => t.componente.tipo === 'dps' || (t.componente.tipo === 'disjuntor' && t.componente.polos === 1));
      const primeiro = `dj:${alimentados[0].componente.id}:in`;
      const polos = alimentados.length;
      if (!simples || nNo(`dj:${g}:out:1`) >= 2 || nNo(primeiro) >= (polos >= 2 ? 1 : 2) || alimentados.some((t, i) => i > 0 && nNo(`dj:${t.componente.id}:in`) >= 2)) ok = false;
      else {
        if (polos >= POLOS_PENTE.min) pentes.push({ id: 'P1', fases: 1, polos, posicao: alimentados[0].posicao });
        novoRabicho('preto', `dj:${g}:out:1`, primeiro);
      }
    }
  }
  let energia = e.livre.energia;
  if (!ok) energia = { ...(energia ?? criarEnergia()), componentes: Object.fromEntries(Object.keys(energia?.componentes ?? {}).map((k) => [k, 'desligado'])) };
  const quadro = { ...q0, barramentos, pentes, ligacoes, decapados };
  return { estado: { ...e, montagem: { ...m, caixas, quadro }, livre: { ...e.livre, fios, energia } }, ok };
}
/** Save v2 -> v3 (etiquetas vazias) -> v4 (emendas vazias nas caixas) -> v5 (rabicho) -> v6 (quadro manual). */
export function migrarLivre(s) {
  if (s?.versao === 2 && obj(s.estado)) s = { ...s, versao: 3, estado: { ...s.estado, etiquetas: {} } };
  if (s?.versao === 3 && obj(s.estado)) {
    const cxs = obj(s.estado.montagem?.caixas) ? s.estado.montagem.caixas : null;
    const caixas = cxs && Object.fromEntries(Object.entries(cxs).map(([k, c]) => [k, obj(c) ? { ...c, emendas: [] } : c]));
    s = { ...s, versao: 4, estado: { ...s.estado, ...(caixas ? { montagem: { ...s.estado.montagem, caixas } } : {}) } };
  }
  if (s?.versao === 4 && obj(s.estado)) s = { ...s, versao: 5 }; // v4 nao tinha rabicho: os fios seguem iguais
  if (s?.versao === 5 && obj(s.estado) && obj(s.estado.montagem?.quadro) && Array.isArray(s.estado.montagem.quadro.ligacoes) && obj(s.estado.livre) && Array.isArray(s.estado.livre.fios)) {
    const r = migrarQuadroManual(s.estado);
    s = { ...s, versao: 6, estado: r.estado, avisoMigracao: r.ok ? AVISO_MIGRACAO_OK : AVISO_MIGRACAO_REFAZER };
  }
  // Rodada 17: a casa antiga era 220 V monofasica (e continua: nada muda nas ligacoes).
  if (s?.versao === 6 && obj(s.estado) && obj(s.estado.livre)) s = { ...s, versao: 7, estado: { ...s.estado, livre: { ...s.estado.livre, fornecimento: FORNECIMENTOS.includes(s.estado.livre.fornecimento) ? s.estado.livre.fornecimento : 'mono220' } } };
  // Rodada 18: o caderno comeca vazio (a casa nao muda).
  if (s?.versao === 7 && obj(s.estado)) s = { ...s, versao: 8, caderno: null };
  return s;
}
/** Emendas validas vindas do save (o resto sai). */
function emendasDoSave(lista) {
  if (!Array.isArray(lista)) return [];
  return lista.filter((e) => obj(e) && /^EM\d+$/.test(e.id) && ((e.tipo === 'conector' && VIAS_CONECTOR.includes(e.vias)) || e.tipo === 'torcida'))
    .map((e) => (e.tipo === 'conector' ? { id: e.id, tipo: e.tipo, vias: e.vias } : { id: e.id, tipo: e.tipo, torcaoS: Number(e.torcaoS) || 0, fitaS: Number(e.fitaS) || 0 }));
}
/** Caixa do save: emendas validas e (rodada 21) bancada so true/false (outro valor sai: volta ao automatico). */
function caixaDoSave(c) {
  const { bancada, ...resto } = c;
  return { ...resto, ...(c.emendas !== undefined ? { emendas: emendasDoSave(c.emendas) } : {}), ...(typeof bancada === 'boolean' ? { bancada } : {}) };
}
export const chaveLivre = (faseId) => `${CHAVE_LIVRE}:${faseId}`;
const lista = (v) => Array.isArray(v) && v.every((x) => x && typeof x === 'object' && !Array.isArray(x));
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Grava o sandbox da casa. extra: { barra, caderno, portas, tutorial } (a barra de ferramentas, o caderno do jogador e,
 * rodada 22, as portas abertas/fechadas e o progresso do tutorial: opcionais, a versao continua 8).
 */
export function salvarLivre(storage, faseId, estado, extra = {}) {
  if (!storage) return false;
  try {
    storage.setItem(chaveLivre(faseId), JSON.stringify({ versao: VERSAO_LIVRE, faseId, salvoEm: new Date().toISOString(), estado: { ...estado, vista: 'primeira-pessoa' }, ...extra }));
    return true;
  } catch {
    return false;
  }
}

/**
 * { estado, barra, salvoEm } ou null (sem save, outra casa, versao desconhecida ou corrompido).
 * Save de versao antiga desta casa: { reiniciado: true } (sem estado: a casa recomeca do zero e o jogo avisa).
 */
export function carregarLivre(storage, faseId) {
  if (!storage) return null;
  try {
    const txt = storage.getItem(chaveLivre(faseId));
    if (!txt) return null;
    const s = migrarLivre(JSON.parse(txt));
    if (s?.faseId === faseId && Number.isInteger(s.versao) && s.versao < 2) return { reiniciado: true, versaoAntiga: s.versao };
    if (s?.versao !== VERSAO_LIVRE || s.faseId !== faseId) return null;
    const e = s.estado;
    if (!obj(e) || e.modo !== MODO_LIVRE || !obj(e.instalacao) || !obj(e.montagem) || !obj(e.livre)) return null;
    if (!['pontos', 'caixas', 'eletrodutos'].every((k) => lista(e.instalacao[k]))) return null;
    if (!lista(e.livre.fios) || !e.livre.fios.every((f) => typeof f.id === 'string' && Array.isArray(f.eletrodutos))) return null;
    if (e.livre.fios.some((f) => f.rabicho && (f.de !== f.ate || !Number.isFinite(f.comprimentoCm)))) return null;
    if (!obj(e.montagem.caixas) || !obj(e.montagem.quadro) || !lista(e.montagem.quadro.trilho)) return null;
    const q = e.livre.quadro ?? null;
    if (q !== null && (!obj(q) || !obj(q.posicao) || !obj(q.normal) || !Number.isFinite(q.modulos))) return null;
    const energia = { ...criarEnergia(), ...(obj(e.livre.energia) ? e.livre.energia : {}) };
    if (!obj(energia.queimados)) energia.queimados = {};
    // Sem fornecimento (ou invalido) = 220 V monofasico (fornecimentoDe).
    const { fornecimento: f0, ...livreSave } = danosDoSave(e.livre);
    const fornecimento = FORNECIMENTOS.includes(f0) ? { fornecimento: f0 } : {};
    const barra = Array.isArray(s.barra) && s.barra.length === 9 && s.barra.every((x) => x === null || typeof x === 'string') ? s.barra : null;
    const caixas = Object.fromEntries(Object.entries(e.montagem.caixas).map(([k, c]) => [k, obj(c) ? caixaDoSave(c) : c]));
    const qm = e.montagem.quadro;
    const quadroM = { ...qm, barramentos: lista(qm.barramentos) ? qm.barramentos.filter((b) => /^B\d+$/.test(b.id) && ['neutro', 'terra'].includes(b.tipo) && FUROS_BARRAMENTO.includes(b.furos) && obj(b.pos)) : [],
      pentes: lista(qm.pentes) ? qm.pentes.filter((p) => /^P\d+$/.test(p.id) && [1, 2].includes(p.fases) && Number.isInteger(p.polos) && Number.isInteger(p.posicao)) : [],
      ...(qm.cegas !== undefined ? { cegas: lista(qm.cegas) ? qm.cegas.filter((c) => /^T\d+$/.test(c.id) && Number.isInteger(c.posicao)) : [] } : {}),
      ...(qm.trilhos !== undefined ? { trilhos: lista(qm.trilhos) ? qm.trilhos.filter((t) => /^DIN\d+$/.test(t.id) && Number.isInteger(t.n) && t.n > 0 && [t.x, t.y].every(Number.isFinite) && Number.isInteger(t.modulos) && t.modulos > 0 && t.modulos < PASSO_TRILHO) : [] } : {}),
      ...(qm.emendas !== undefined ? { emendas: lista(qm.emendas) ? qm.emendas.filter((k) => /^EM\d+$/.test(k.id) && k.tipo === 'conector' && VIAS_CONECTOR.includes(k.vias) && obj(k.pos) && [k.pos.x, k.pos.y].every(Number.isFinite)) : [] } : {}),
      ...(qm.canaleta !== undefined ? { canaleta: qm.canaleta === true } : {}), ...(qm.penteado !== undefined ? { penteado: qm.penteado === true } : {}) };
    return { estado: { ...e, instalacao: { ...e.instalacao, circuitos: [] }, montagem: { ...e.montagem, caixas, quadro: quadroM }, livre: { ...livreSave, quadro: q, energia, ...fornecimento }, etiquetas: etiquetasDoSave(e.etiquetas) }, barra, caderno: obj(s.caderno) ? s.caderno : null, portas: obj(s.portas) ? s.portas : null, tutorial: obj(s.tutorial) ? s.tutorial : null, salvoEm: s.salvoEm, aviso: s.avisoMigracao ?? null };
  } catch {
    return null;
  }
}

export function apagarLivre(storage, faseId) {
  try {
    storage?.removeItem(chaveLivre(faseId));
  } catch {
    /* sem storage */
  }
}

export { MODULOS, aparelhoDaTomada };
