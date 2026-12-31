// Descricao pura do que esta numa caixa ou no quadro durante a montagem (etapas 7 e 8): pontas com decape e borne,
// bornes com os fios e o aperto, componentes do trilho com etiqueta e os circuitos que protegem. A cena
// (src/cena/montagem3d.js) desenha isso e a UI do close (src/ui/closeUi.js) mostra rotulos e dicas.
// Sem three.js e sem DOM.
import {
  QUADRO, GERAL_ETIQUETA, ETIQUETAS_LIVRE, TIPOS_COMPONENTE, MAX_FIOS_POR_BORNE, temEspelho, montagemDe, fiosEm, bornesDaCaixa,
  bornesDoQuadro, pendenciasModulos, pendenciasQuadro, protecaoDosCircuitos, bornesDoLugar, PADRAO_LUGAR, bornesSobPente, fasesDoPadrao, trilhosDoQuadro,
} from './montagem.js';
import { idCaixa } from './obra.js';
import REGRAS from '../../regras/regras.json';
import { bancadaAtiva } from './bancada.js';
import { danosDe } from './danos.js';

const FITA_MIN_S = REGRAS.montagem.emendas.torcida.fitaMinS;

/** Largura (modulos DIN de 18 mm) do componente. */
export const larguraComponente = (c) => TIPOS_COMPONENTE[c.tipo]?.largura(c) ?? 1;

// ---------- etiquetas ----------
/** Texto curto da etiqueta: 'GERAL', 'C1 LUZ', 'C2 TUG', 'C3 CHUV.' (chuveiro) ou 'C4 TUE'. */
export function textoEtiqueta(estado, alvo) {
  if (!alvo) return '';
  if (alvo === GERAL_ETIQUETA) return 'GERAL';
  const c = estado.instalacao.circuitos.find((k) => k.id === alvo);
  if (!c) return String(alvo);
  const temChuveiro = estado.instalacao.pontos.some((p) => p.circuitoId === c.id && p.tipo === 'chuveiro');
  const tipo = c.tipo === 'iluminacao' ? 'LUZ' : c.tipo === 'tug' ? 'TUG' : temChuveiro ? 'CHUV.' : 'TUE';
  return `${c.id} ${tipo}`;
}

/** Escolhas da etiqueta: um item por circuito e o geral. */
export function opcoesEtiqueta(estado) {
  const nomeTipo = { iluminacao: 'iluminação', tug: 'tomadas (TUG)', tue: 'uso específico (TUE)' };
  if (estado.modo === 'livre') return [...ETIQUETAS_LIVRE.map((t) => ({ id: t, texto: t, nome: t })), { id: GERAL_ETIQUETA, texto: 'GERAL', nome: 'Geral / DR' }];
  return [
    ...estado.instalacao.circuitos.map((c) => ({ id: c.id, texto: textoEtiqueta(estado, c.id), nome: `${c.id} · ${c.nome || nomeTipo[c.tipo] || c.tipo}` })),
    { id: GERAL_ETIQUETA, texto: 'GERAL', nome: 'Geral / DR geral' },
  ];
}

// ---------- descricao do lugar (o que o 3D e a UI mostram) ----------
const ORDEM_FUNCAO = { fase: 0, retorno: 1, neutro: 2, terra: 3 };
const NOME_FUNCAO = { fase: 'fase', neutro: 'neutro', terra: 'terra', retorno: 'retorno' };
export const nomeFuncao = (f) => NOME_FUNCAO[f] ?? f;

/** Rodada 23: o que a cena desenha queimado: { dano: { tipo, bornes: [nomes do borne na peca] } } (nada = sem a chave). */
function marca(estado, alvo) {
  const d = danosDe(estado)[alvo];
  return d ? { dano: { tipo: d.tipo, bornes: (d.dados?.bornes ?? []).map((b) => b.replace(/^barra-[^:]+:|^dj:[^:]+:|^mod:[^:]+:|^em:[^:]+:[^:]+:/, '')) } } : {};
}
function fiosDoLugar(estado, fase, onde, local, bornesValidos) {
  const pontas = fiosEm(estado, fase, onde);
  const porFio = new Map(local.ligacoes.filter((l) => bornesValidos.has(l.borne)).map((l) => [l.fio, l]));
  return pontas
    .map((p) => {
      const l = porFio.get(p.id);
      // etiqueta do fio (rodada 11, src/jogo/etiquetas.js): a anilha perto da ponta mostra
      const etiqueta = estado.etiquetas?.[`fio:${String(p.id).split('@')[0]}`] || '';
      return { id: p.id, circuitoId: p.circuitoId, funcao: p.funcao, indice: p.indice, cor: p.cor, secaoMm2: p.secaoMm2, decapeMm: Number(local.decapados?.[p.id]) || 0, borne: l?.borne ?? null, apertado: !!l?.apertado, ...(etiqueta ? { etiqueta } : {}), ...(p.rabicho ? { rabicho: true, comprimentoCm: p.comprimentoCm } : {}), ...marca(estado, String(p.id).split('@')[0]) };
    })
    .sort((a, b) => a.circuitoId.localeCompare(b.circuitoId) || (ORDEM_FUNCAO[a.funcao] ?? 9) - (ORDEM_FUNCAO[b.funcao] ?? 9) || a.indice - b.indice);
}

function bornesComFios(lista, fios, estado = null) {
  const pente = estado?.modo === 'livre' ? bornesSobPente(estado) : null;
  return lista.map((b) => {
    const nele = fios.filter((f) => f.borne === b.id);
    // Via de emenda (rodada 12): 1 fio por via. Rodada 16: o pino do pente ocupa um lugar do borne.
    const cap = b.papel === 'emenda' ? 1 : b.capacidade ?? MAX_FIOS_POR_BORNE - (pente?.has(b.id) ? 1 : 0);
    return { ...b, fios: nele.map((f) => f.id), apertado: nele.length > 0 && nele.every((f) => f.apertado), cheio: nele.length >= cap, ...(pente?.has(b.id) ? { pente: pente.get(b.id).penteId } : {}) };
  });
}

/** Emendas (rodada 12): { id, tipo, vias, torcaoS, fitaS, fios (quantos), etiqueta }. No quadro (rodada 32) + pos (mm). */
const descreverEmendas = (estado, onde, local, bornes) => (local.emendas ?? []).map((em) => ({
  id: em.id, tipo: em.tipo, vias: em.tipo === 'conector' ? em.vias : 3, torcaoS: em.torcaoS ?? 0, fitaS: em.fitaS ?? 0, fitaOk: (em.fitaS ?? 0) >= FITA_MIN_S,
  fios: bornes.filter((b) => b.emenda === em.id).reduce((n, b) => n + b.fios.length, 0), etiqueta: estado.etiquetas?.[`em:${onde}/${em.id}`] || '', ...(em.pos ? { pos: { ...em.pos } } : {}), ...marca(estado, `em:${onde}:${em.id}`),
}));

/**
 * Caixa: { onde, ponto, tipoCaixa, modulo, fixado, espelho, pedeEspelho, fios: [{ id, funcao, cor, secaoMm2, decapeMm,
 * borne, apertado, circuitoId }], bornes: [{ id, nome, rotulo, papel, fios, apertado, cheio }], pendencias }.
 */
export function descreverCaixa(estado, fase, cx) {
  const local = montagemDe(estado).caixas[cx] ?? { modulo: null, ligacoes: [], decapados: {}, fixado: false, espelho: false };
  const lista = bornesDoLugar(estado, cx);
  const fios = fiosDoLugar(estado, fase, cx, local, new Set(lista.map((b) => b.id)));
  const bornes = bornesComFios(lista, fios);
  const emendas = descreverEmendas(estado, cx, local, bornes);
  // Rodada 16: o padrao de entrada (caixa de medicao na fachada) e um lugar de close com 3 bornes fixos (F, N, PE).
  if (cx === PADRAO_LUGAR) {
    const pd = fase.geometria?.padrao;
    const nf = pd?.fora?.normal ?? { x: 0, y: 0, z: 1 };
    const posicao = pd ? { x: pd.fora.x + nf.x * 19, y: 145, z: pd.fora.z + nf.z * 19 } : { x: 0, y: 145, z: 0 };
    return { onde: cx, padrao: true, ponto: { id: PADRAO_LUGAR, tipo: 'padrao', posicao, normal: { ...nf } }, tipoCaixa: '4x4', modulo: { tipo: 'padrao', fases: fasesDoPadrao(estado) }, fixado: false, espelho: false, pedeEspelho: false, livre: true, fios, bornes, emendas: [], pendencias: [], ...marca(estado, 'PADRAO') };
  }
  const ponto = estado.instalacao.pontos.find((p) => idCaixa(p.id) === cx) ?? null;
  const caixa = (estado.instalacao.caixas || []).find((c) => c.id === cx);
  return {
    onde: cx,
    ponto,
    tipoCaixa: caixa?.tipo ?? '4x2',
    modulo: local.modulo,
    ...marca(estado, cx),
    fixado: !!local.fixado,
    espelho: !!local.espelho,
    pedeEspelho: !!local.modulo && temEspelho(local.modulo.tipo),
    livre: estado.modo === 'livre',
    fios,
    bornes,
    emendas,
    // Rodada 21: emendas e pontas puxadas para fora (bancada) e a escolha do jogador (true/false; null = automatico).
    bancada: estado.modo === 'livre' && bancadaAtiva(local, { emendas: emendas.length, pontas: fios.length }),
    bancadaEscolha: typeof local.bancada === 'boolean' ? local.bancada : null,
    pendencias: ponto ? pendenciasModulos(estado, fase).filter((p) => p.id === ponto.id) : [],
  };
}

/**
 * Quadro: { onde: 'quadro', trilho: [{ posicao, componente, largura, etiqueta, textoEtiqueta, circuitos }], fios,
 * bornes (dos componentes e das barras, com fios/apertado), tampa, pendencias }.
 */
export function descreverQuadro(estado, fase) {
  const q = montagemDe(estado).quadro;
  const lista = bornesDoQuadro(estado);
  const fios = fiosDoLugar(estado, fase, QUADRO, q, new Set(lista.map((b) => b.id)));
  const bornes = bornesComFios(lista, fios, estado);
  const prot = protecaoDosCircuitos(estado, fase);
  const circuitosDe = (id) => [...prot].filter(([, p]) => p.protecao?.id === id).map(([cid]) => cid);
  const trilho = [...q.trilho]
    .sort((a, b) => a.posicao - b.posicao)
    .map((t) => ({ posicao: t.posicao, componente: t.componente, largura: larguraComponente(t.componente), etiqueta: q.etiquetas[t.componente.id] ?? null, textoEtiqueta: textoEtiqueta(estado, q.etiquetas[t.componente.id]), circuitos: circuitosDe(t.componente.id), ...marca(estado, t.componente.id) }));
  // Rodada 16 (Livre): barramentos avulsos e pentes que o jogador colocou (o 3D desenha e o close mostra).
  // Rodada 19: tampas cegas (reserva), canaleta e o chicote penteado.
  const pecas = estado.modo === 'livre' ? { barramentos: (q.barramentos ?? []).map((b) => ({ ...b, pos: { ...b.pos }, ...marca(estado, `barra:${b.id}`) })), pentes: (q.pentes ?? []).map((p) => ({ ...p })),
    cegas: (q.cegas ?? []).map((c) => ({ ...c })), canaleta: !!q.canaleta, penteado: !!q.penteado,
    // Rodada 32: trilhos a mais e conectores presos no fundo.
    trilhos: trilhosDoQuadro(q).slice(1), emendas: descreverEmendas(estado, QUADRO, q, bornes) } : {};
  return { onde: QUADRO, trilho, fios, bornes, tampa: !!q.tampa, pendencias: pendenciasQuadro(estado, fase), ...pecas };
}

/** Rotulo do borne para mostrar ao lado dele (caixa: L, N, ⏚...; quadro: 'saída', 'entrada', 'N 3', '⏚ 3'). */
export function rotuloBorne(b) {
  if (b.rotulo) return b.rotulo;
  if (b.lado === 'barra') return `${b.barra === 'terra' ? '⏚' : 'N'}${b.furo}`;
  if (b.lado === 'terra') return '⏚';
  if (b.lado === 'saida') return b.polo && b.id.endsWith(`:${b.polo}`) ? `saída ${b.polo}` : 'saída';
  return 'entrada';
}

