// Importar a casa com a eletrica (rodada 31): o caminho de volta de exportarCasa.js. Le a chave `eletrica` do .json
// (quadro, caixas, conduites e etiquetas) e grava como o save do Livre da casa. Fios e ligacoes nao vem no arquivo.
// Puro (sem DOM). Peca invalida ou fora da planta fica de fora e entra na conta do aviso.
import regras from '../../regras/regras.json';
import { importarProjeto } from './planta/armazenamento.js';
import { projetoParaFase } from './planta/fase.js';
import { criarEstadoLivre, prepararFaseLivre, colocarPonto, colocarQuadro, salvarLivre, faseDoLivre, PONTOS_LIVRES } from './livre.js';
import { superficieEm, idCaixa } from './obra.js';
import { etiquetarItem } from './etiquetas.js';
import { nosDoGrafo, pontaNoQuadro, QUADRO_ID } from './tracado.js';

const NORMAL = { laje: { x: 0, y: -1, z: 0 }, piso: { x: 0, y: 1, z: 0 }, '+x': { x: 1, y: 0, z: 0 }, '-x': { x: -1, y: 0, z: 0 }, '+z': { x: 0, y: 0, z: 1 }, '-z': { x: 0, y: 0, z: -1 } };
const lista = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const temXYZ = (p) => p && [p.x, p.y, p.z].every(Number.isFinite);
const xyz = (p) => ({ x: p.x, y: p.y, z: p.z });
const perto = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 2;

/**
 * O caminho do arquivo so tem x, y, z: acha a normal de cada ponto (a cena usa para o rasgo). Pontas: a do no. Na
 * parede: a da face. Na laje e no contrapiso: a deles, menos na quina, que guarda a da parede (veja tracado.js).
 */
function comNormais(pts, de, ate, fase) {
  const naParede = (p) => p.y >= 0 && p.y < fase.peDireitoCm - 0.6;
  const r = pts.map((p, i) => ({ ...xyz(p), normal: i === 0 ? de.normal : i === pts.length - 1 ? ate.normal : naParede(p) ? superficieEm(fase, p)?.normal : null }));
  const prumo = (a, b) => b && Math.hypot(a.x - b.x, a.z - b.z) < 0.6 && b.normal?.y === 0;
  return r.map((p, i) => ({ ...p, normal: { ...(p.normal ?? [r[i - 1], r[i + 1]].find((v) => prumo(p, v))?.normal ?? (p.y < 0 ? NORMAL.piso : NORMAL.laje)) } }));
}

/** Item do Material da caixa do arquivo (pelo nome), ou a caixa vazia do tipo dela. */
function chaveDe(c) {
  const k = Object.keys(PONTOS_LIVRES).find((id) => PONTOS_LIVRES[id].modulo && PONTOS_LIVRES[id].nome === c.nome);
  return k ?? `caixa-${c.caixa}`;
}

/** Estado do Livre com o que ha em `eletrica`: { estado, fora } (fora = quantas pecas nao entraram). fase: a do Livre. */
export function estadoDaEletrica(eletrica, fase) {
  let e = criarEstadoLivre(fase, { fornecimento: eletrica.fornecimento ?? 'bi127' });
  let fora = 0;
  const etiqueta = (alvo, texto) => typeof texto === 'string' && (e = etiquetarItem(e, alvo, texto));
  if (temXYZ(eletrica.quadro)) {
    const r = colocarQuadro(e, fase, regras, eletrica.quadro.modulos ?? 12, xyz(eletrica.quadro));
    if (r.erro) fora++;
    e = r.estado;
  }
  for (const c of lista(eletrica.caixas)) {
    const sup = temXYZ(c) ? superficieEm(fase, c) : null;
    const normal = NORMAL[c.lado] ?? sup?.normal;
    const vazia = PONTOS_LIVRES[`caixa-${c.caixa}`];
    const pontoId = /^cx-.+-\d+$/.test(c.id) ? c.id.slice(3) : null;
    if (!sup || sup.tipo === 'piso' || !vazia || !pontoId || e.instalacao.caixas.some((k) => k.id === c.id)) {
      fora++;
      continue;
    }
    const inst = e.instalacao;
    const ponto = { id: pontoId, tipo: 'caixa', comodo: sup.comodo, alturaCm: c.y, posicao: xyz(c), normal: { ...normal }, potenciaVA: null, circuitoId: null, livre: chaveDe(c) };
    e = { ...e, instalacao: { ...inst, pontos: [...inst.pontos, ponto], caixas: [...inst.caixas, { id: idCaixa(pontoId), pontoId, tipo: c.caixa }] } };
    if (PONTOS_LIVRES[ponto.livre].modulo) e = colocarPonto(e, fase, ponto.livre, null, { caixaId: c.id }).estado;
    etiqueta({ tipo: 'caixa', id: c.id }, c.etiqueta);
  }
  const comQuadro = faseDoLivre(fase, e);
  const nos = new Map(nosDoGrafo(e, comQuadro).map((n) => [n.id, n]));
  const chega = (id, p) => nos.has(id) && (perto(nos.get(id), p) || (id === QUADRO_ID && pontaNoQuadro(p, comQuadro)));
  for (const d of lista(eletrica.eletrodutos)) {
    const pts = lista(d.caminho);
    const ok = /^E\d+$/.test(d.id) && d.de !== d.ate && pts.length > 1 && pts.every(temXYZ) && regras.diametroInternoEletrodutoMm[d.diametroMm]
      && chega(d.de, pts[0]) && chega(d.ate, pts[pts.length - 1]) && !e.instalacao.eletrodutos.some((k) => k.id === d.id);
    if (!ok) {
      fora++;
      continue;
    }
    const caminho = comNormais(pts, nos.get(d.de), nos.get(d.ate), fase);
    e = { ...e, instalacao: { ...e.instalacao, eletrodutos: [...e.instalacao.eletrodutos, { id: d.id, diametroMm: d.diametroMm, circuitos: [], de: d.de, ate: d.ate, caminho }] } };
    etiqueta({ tipo: 'eletroduto', id: d.id }, d.etiqueta);
  }
  return { estado: e, fora };
}

const conta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
/**
 * Le o arquivo e devolve { projeto, resumo } ou { erro }. A casa ganha id novo (nao troca a que ja existe) e, se o
 * arquivo traz a eletrica, ela ja fica salva no Livre desta casa.
 */
export function importarCasa(texto, storage, id = `casa-${Date.now().toString(36)}`) {
  const r = importarProjeto(texto);
  if (r.erro) return r;
  const projeto = { ...r.projeto, id };
  const so = { projeto, resumo: `Planta "${projeto.nome}" importada.` };
  const { eletrica } = JSON.parse(texto);
  if (!eletrica || typeof eletrica !== 'object') return so;
  const { fase, pendencias } = projetoParaFase(projeto);
  if (pendencias.length) return { projeto, resumo: `${so.resumo} A elétrica do arquivo não entrou: a planta tem pendências.` };
  const { estado, fora } = estadoDaEletrica(eletrica, prepararFaseLivre(fase, regras));
  if (!salvarLivre(storage, fase.id, estado)) return { projeto, resumo: `${so.resumo} A elétrica do arquivo não entrou: este navegador não deixou salvar.` };
  const { caixas, eletrodutos } = estado.instalacao;
  const partes = [estado.livre.quadro ? 'quadro' : 'sem quadro', conta(caixas.length, 'caixa', 'caixas'), conta(eletrodutos.length, 'conduíte', 'conduítes')];
  return { projeto, resumo: `Planta "${projeto.nome}" importada com a elétrica (Livre): ${partes.join(', ')}.${fora ? ` ${conta(fora, 'peça ficou', 'peças ficaram')} de fora.` : ''}` };
}
