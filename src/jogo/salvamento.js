// Autosave da obra. O `storage` e injetado (armazenamento do navegador, via main.js; objeto falso nos testes).
// Tudo em try/catch: sem storage (aba anonima, bloqueado) o jogo segue sem salvar.
import { ETAPAS } from './estado.js';
import { criarMontagem } from './montagem.js';
import { etiquetasDoSave } from './etiquetas.js';

export const CHAVE_SAVE = 'simulador-eletricista:obra';
// Versao 2: 9 etapas (modulos e quadro entre fios e testar) e estado.montagem. A versao 1 (7 etapas) e migrada.
// Versao 3: `assinaturaFase` (a planta com que a eletrica foi feita: a casa pode ser editada depois) e um save
// por casa (chaveSave). O estado e o mesmo da versao 2; v1 e v2 sao migradas.
// Versao 4 (rodada 11): estado.etiquetas (etiquetas de fio, caixa, modulo, conduite e quadro). v3 migra (vazias).
export const VERSAO_SAVE = 4;

/** Chave do save da fase: o banheiro de treino usa a de sempre; cada casa do editor tem a sua. */
export const chaveSave = (faseId) => (String(faseId).startsWith('casa-') ? `${CHAVE_SAVE}:${faseId}` : CHAVE_SAVE);

/**
 * Assinatura da planta (o que a eletrica usa: pe-direito, areas, paredes, box e quadro). Mudou depois de
 * salvar = a casa foi editada: quem carrega confere os pontos (conferirPlanta).
 */
export function assinaturaFase(fase) {
  const g = fase.geometria || {};
  const txt = JSON.stringify([fase.peDireitoCm, g.areas, g.paredes, fase.box, g.quadro]);
  let h = 2166136261;
  for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
}
const ETAPAS_V1 = 7;
const ETAPA_MODULOS = ETAPAS.findIndex((e) => e.id === 'modulos');

/** dados: { estado, tempoS, finalizado, assinatura? }. Devolve true se gravou. */
export function salvar(storage, faseId, { estado, tempoS = 0, finalizado = false, assinatura = null }) {
  if (!storage) return false;
  try {
    const save = { versao: VERSAO_SAVE, faseId, salvoEm: new Date().toISOString(), tempoS, finalizado, assinaturaFase: assinatura, estado: { ...estado, vista: 'primeira-pessoa' } };
    storage.setItem(chaveSave(faseId), JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

const listaDeObjetos = (v) => Array.isArray(v) && v.every((x) => x && typeof x === 'object' && !Array.isArray(x));

const objeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// Formato minimo de estado.montagem (src/jogo/montagem.js).
function montagemValida(m) {
  if (!objeto(m) || !objeto(m.caixas) || !objeto(m.quadro)) return false;
  const lugarValido = (l) => objeto(l) && listaDeObjetos(l.ligacoes) && l.ligacoes.every((k) => typeof k.fio === 'string' && typeof k.borne === 'string')
    && (l.decapados === undefined || objeto(l.decapados));
  if (!Object.values(m.caixas).every((c) => lugarValido(c) && (c.modulo === null || objeto(c.modulo)))) return false;
  const q = m.quadro;
  return lugarValido(q) && listaDeObjetos(q.trilho) && q.trilho.every((t) => Number.isInteger(t.posicao) && objeto(t.componente) && typeof t.componente.id === 'string')
    && (q.etiquetas === undefined || objeto(q.etiquetas));
}

// Formato minimo para o jogo nao quebrar ao continuar: etapa inteira dentro das etapas da versao e listas da instalacao.
function estadoValido(e, nEtapas = ETAPAS.length) {
  if (!e || typeof e !== 'object' || !Number.isInteger(e.etapa) || e.etapa < 0 || e.etapa >= nEtapas) return false;
  const inst = e.instalacao;
  if (!inst || typeof inst !== 'object') return false;
  if (!['pontos', 'circuitos', 'eletrodutos'].every((k) => listaDeObjetos(inst[k]))) return false;
  if (inst.caixas !== undefined && !listaDeObjetos(inst.caixas)) return false;
  if (inst.circuitos.some((c) => c.condutores !== undefined && !listaDeObjetos(c.condutores))) return false;
  return inst.pontos.every((p) => p.posicao && typeof p.posicao === 'object') && inst.eletrodutos.every((k) => k.caminho === undefined || Array.isArray(k.caminho));
}

/**
 * Save da versao 1 (7 etapas, sem montagem) -> versao 2. Etapas 1 a 6 ficam iguais; quem estava no teste
 * (etapa 7 antiga) vai para "Ligar módulos" (etapa 7 nova), porque nada esta montado. Montagem vazia.
 */
export function migrarSave(s) {
  if (s?.versao === 3) return { ...s, versao: VERSAO_SAVE, estado: s.estado && typeof s.estado === 'object' ? { ...s.estado, etiquetas: s.estado.etiquetas ?? {} } : s.estado };
  if (s?.versao === 2) return migrarSave({ ...s, versao: 3, assinaturaFase: null }); // v2 -> v3: mesmo estado
  if (s?.versao !== 1 || !estadoValido(s.estado, ETAPAS_V1)) return s;
  const e = s.estado;
  const etapa = e.etapa >= ETAPAS_V1 - 1 ? ETAPA_MODULOS : e.etapa;
  return migrarSave({ ...s, versao: 3, assinaturaFase: null, finalizado: false, estado: { ...e, etapa, teste: null, montagem: criarMontagem() } });
}

/** O save da fase, ou null (sem save, outra fase, versao desconhecida ou corrompido). Versoes 1 e 2 sao migradas. */
export function carregar(storage, faseId) {
  if (!storage) return null;
  try {
    const txt = storage.getItem(chaveSave(faseId));
    if (!txt) return null;
    const s = migrarSave(JSON.parse(txt));
    if (s?.versao !== VERSAO_SAVE || s.faseId !== faseId) return null;
    const e = s.estado;
    if (!estadoValido(e)) return null;
    if (e.montagem !== undefined && !montagemValida(e.montagem)) return null;
    const inst = { ...e.instalacao, caixas: e.instalacao.caixas ?? [] };
    const tempoS = Number(s.tempoS);
    return { estado: { ...e, instalacao: inst, montagem: e.montagem ?? criarMontagem(), etiquetas: etiquetasDoSave(e.etiquetas) }, tempoS: Number.isFinite(tempoS) && tempoS > 0 ? tempoS : 0, finalizado: !!s.finalizado, salvoEm: s.salvoEm, assinaturaFase: typeof s.assinaturaFase === 'string' ? s.assinaturaFase : null };
  } catch {
    return null;
  }
}

export function apagar(storage, faseId = null) {
  try {
    storage?.removeItem(faseId ? chaveSave(faseId) : CHAVE_SAVE);
  } catch {
    /* sem storage: nada a apagar */
  }
}
