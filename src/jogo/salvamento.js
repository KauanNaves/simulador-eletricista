// Autosave da obra. O `storage` e injetado (armazenamento do navegador, via main.js; objeto falso nos testes).
// Tudo em try/catch: sem storage (aba anonima, bloqueado) o jogo segue sem salvar.
import { ETAPAS } from './estado.js';
import { criarMontagem } from './montagem.js';

export const CHAVE_SAVE = 'simulador-eletricista:obra';
// Versao 2: 9 etapas (modulos e quadro entre fios e testar) e estado.montagem. A versao 1 (7 etapas) e migrada.
export const VERSAO_SAVE = 2;
const ETAPAS_V1 = 7;
const ETAPA_MODULOS = ETAPAS.findIndex((e) => e.id === 'modulos');

/** dados: { estado, tempoS, finalizado }. Devolve true se gravou. */
export function salvar(storage, faseId, { estado, tempoS = 0, finalizado = false }) {
  if (!storage) return false;
  try {
    const save = { versao: VERSAO_SAVE, faseId, salvoEm: new Date().toISOString(), tempoS, finalizado, estado: { ...estado, vista: 'primeira-pessoa' } };
    storage.setItem(CHAVE_SAVE, JSON.stringify(save));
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
  if (s?.versao !== 1 || !estadoValido(s.estado, ETAPAS_V1)) return s;
  const e = s.estado;
  const etapa = e.etapa >= ETAPAS_V1 - 1 ? ETAPA_MODULOS : e.etapa;
  return { ...s, versao: VERSAO_SAVE, finalizado: false, estado: { ...e, etapa, teste: null, montagem: criarMontagem() } };
}

/** O save da fase, ou null (sem save, outra fase, versao desconhecida ou corrompido). Versao 1 e migrada. */
export function carregar(storage, faseId) {
  if (!storage) return null;
  try {
    const txt = storage.getItem(CHAVE_SAVE);
    if (!txt) return null;
    const s = migrarSave(JSON.parse(txt));
    if (s?.versao !== VERSAO_SAVE || s.faseId !== faseId) return null;
    const e = s.estado;
    if (!estadoValido(e)) return null;
    if (e.montagem !== undefined && !montagemValida(e.montagem)) return null;
    const inst = { ...e.instalacao, caixas: e.instalacao.caixas ?? [] };
    const tempoS = Number(s.tempoS);
    return { estado: { ...e, instalacao: inst, montagem: e.montagem ?? criarMontagem() }, tempoS: Number.isFinite(tempoS) && tempoS > 0 ? tempoS : 0, finalizado: !!s.finalizado, salvoEm: s.salvoEm };
  } catch {
    return null;
  }
}

export function apagar(storage) {
  try {
    storage?.removeItem(CHAVE_SAVE);
  } catch {
    /* sem storage: nada a apagar */
  }
}
