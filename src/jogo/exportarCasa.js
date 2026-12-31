// Exportar a casa com a eletrica (rodada 30, pedido do Kauan): a planta do editor mais o quadro, as caixinhas e os
// conduites, num .json so. Fios, ligacoes e disjuntores ficam de fora. Puro (sem DOM).
// O arquivo continua sendo uma planta; Importar .json le tambem a chave `eletrica` (importarEletrica.js, rodada 31).
import regras from '../../regras/regras.json';
import { projetoParaFase } from './planta/fase.js';
import { exportarProjeto } from './planta/armazenamento.js';
import { carregarLivre, prepararFaseLivre, ehLivre, fornecimentoDe, PONTOS_LIVRES } from './livre.js';
import { carregar } from './salvamento.js';
import { montagemDe, MODULOS } from './montagem.js';
import { comprimentoM, curvasDe, QUADRO_ID, PADRAO_ID } from './tracado.js';
import { NOME_PONTO } from './obra.js';
import { etiquetaDe } from './etiquetas.js';

export const VERSAO_ELETRICA = 1;
const arred = (v) => Math.round(v * 10) / 10;
const lugarXYZ = (p) => ({ x: arred(p.x), y: arred(p.y), z: arred(p.z) });
const LADO = (n) => (!n ? null : n.y === -1 ? 'laje' : n.y === 1 ? 'piso' : n.x === 1 ? '+x' : n.x === -1 ? '-x' : n.z === 1 ? '+z' : '-z');
const bitola = (mm) => regras.livre.eletrodutos.find((e) => e.diametroMm === mm)?.nome ?? null;

/** Nome do que esta na caixa: o do Material (diz 10 ou 20 A), o do modulo ou o do ponto. */
function nomeNaCaixa(ponto, modulo) {
  if (!modulo) return NOME_PONTO[ponto.tipo] ?? ponto.tipo;
  const iguais = (m) => m && m.tipo === modulo.tipo && ['correnteA', 'potenciaW', 'lampada', 'tensaoV'].every((k) => m[k] === modulo[k]);
  return Object.values(PONTOS_LIVRES).find((i) => iguais(i.modulo))?.nome ?? MODULOS[modulo.tipo]?.nome ?? NOME_PONTO[ponto.tipo] ?? ponto.tipo;
}

/**
 * Quadro, padrao, caixas e conduites do estado (Livre ou Obra guiada), ou null se nada foi colocado.
 * Medidas em cm; x e z sao os da planta e y e a altura do piso.
 */
export function eletricaDaCasa(estado, fase) {
  const inst = estado?.instalacao;
  if (!inst) return null;
  const livre = ehLivre(estado);
  const g = fase.geometria;
  const q = livre ? estado.livre?.quadro : null;
  const nome = (id) => fase.comodos.find((c) => c.id === id)?.nome ?? id ?? null;
  const etiqueta = (alvo) => {
    const t = etiquetaDe(estado, alvo);
    return t ? { etiqueta: t } : {};
  };
  let quadro = null;
  if (q) quadro = { id: QUADRO_ID, comodo: nome(q.comodo), modulos: q.modulos, ...lugarXYZ(q.posicao), lado: LADO(q.normal), larguraCm: q.larguraCm, alturaCm: q.alturaCm };
  else if (!livre && g.quadro) quadro = { id: QUADRO_ID, comodo: nome(g.quadro.comodo), x: arred(g.quadro.x), y: g.quadro.yCentroCm, z: arred(g.quadro.z), lado: g.quadro.voltadoPara, larguraCm: g.quadro.larguraCm, alturaCm: g.quadro.alturaCm };
  const modulos = montagemDe(estado).caixas;
  const caixas = (inst.caixas ?? []).flatMap((c) => {
    const p = inst.pontos.find((k) => k.id === c.pontoId);
    if (!p) return [];
    const modulo = modulos[c.id]?.modulo ?? null;
    return [{
      id: c.id, caixa: c.tipo, uso: p.tipo, nome: nomeNaCaixa(p, modulo), comodo: nome(p.comodo), ...lugarXYZ(p.posicao), lado: LADO(p.normal),
      eletrodutos: inst.eletrodutos.filter((e) => e.de === c.id || e.ate === c.id).map((e) => e.id), ...etiqueta({ tipo: 'caixa', id: c.id }),
    }];
  });
  const eletrodutos = inst.eletrodutos.map((e) => ({
    id: e.id, de: e.de, ate: e.ate, bitola: bitola(e.diametroMm), diametroMm: e.diametroMm, comprimentoM: comprimentoM(e), curvas: curvasDe(e.caminho ?? []).curvas,
    caminho: (e.caminho ?? []).map(lugarXYZ), ...etiqueta({ tipo: 'eletroduto', id: e.id }),
  }));
  if (!q && !caixas.length && !eletrodutos.length) return null;
  const pd = livre ? g.padrao : null;
  return {
    versao: VERSAO_ELETRICA, modo: livre ? 'livre' : 'obra-guiada', unidade: 'cm (x e z da planta; y = altura do piso)',
    ...(livre ? { fornecimento: fornecimentoDe(estado) } : {}),
    quadro, padrao: pd ? { id: PADRAO_ID, comodo: nome(pd.comodo), ...lugarXYZ(pd), lado: LADO(pd.normal) } : null, caixas, eletrodutos,
  };
}

/** A eletrica salva desta casa: a do Livre; sem ela, a da Obra guiada. null se nao ha. */
export function eletricaSalva(storage, projeto) {
  if (!storage) return null;
  const { fase, pendencias } = projetoParaFase(projeto);
  if (pendencias.length) return null; // planta incompleta: a casa ainda nao sobe
  const livre = carregarLivre(storage, fase.id)?.estado;
  const guiada = carregar(storage, fase.id)?.estado;
  return (livre && eletricaDaCasa(livre, prepararFaseLivre(fase, regras))) ?? (guiada && eletricaDaCasa(guiada, fase)) ?? null;
}

const conta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
/**
 * O arquivo e o aviso: { texto, arquivo, resumo }. Sem eletrica sai so a planta (o .json de sempre).
 */
export function exportarCasa(projeto, eletrica = null) {
  const nome = (projeto.nome || 'planta').replace(/[^\p{L}\p{N}_-]+/gu, '-');
  if (!eletrica) return { texto: exportarProjeto(projeto), arquivo: `${nome}.json`, resumo: 'Exportada só a planta: esta casa ainda não tem elétrica.' };
  const partes = [eletrica.quadro ? 'quadro' : 'sem quadro', conta(eletrica.caixas.length, 'caixa', 'caixas'), conta(eletrica.eletrodutos.length, 'conduíte', 'conduítes')];
  return { texto: exportarProjeto({ ...projeto, eletrica }), arquivo: `${nome}-eletrica.json`, resumo: `Exportada com a elétrica: ${partes.join(', ')}.` };
}
