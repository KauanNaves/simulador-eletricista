// Autosave da obra. O `storage` e injetado (armazenamento do navegador, via main.js; objeto falso nos testes).
// Tudo em try/catch: sem storage (aba anonima, bloqueado) o jogo segue sem salvar.
import { ETAPAS } from './estado.js';

export const CHAVE_SAVE = 'simulador-eletricista:obra';
export const VERSAO_SAVE = 1;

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

// Formato minimo para o jogo nao quebrar ao continuar: etapa inteira dentro das 7 e listas da instalacao.
function estadoValido(e) {
  if (!e || typeof e !== 'object' || !Number.isInteger(e.etapa) || e.etapa < 0 || e.etapa >= ETAPAS.length) return false;
  const inst = e.instalacao;
  if (!inst || typeof inst !== 'object') return false;
  if (!['pontos', 'circuitos', 'eletrodutos'].every((k) => listaDeObjetos(inst[k]))) return false;
  if (inst.caixas !== undefined && !listaDeObjetos(inst.caixas)) return false;
  if (inst.circuitos.some((c) => c.condutores !== undefined && !listaDeObjetos(c.condutores))) return false;
  return inst.pontos.every((p) => p.posicao && typeof p.posicao === 'object') && inst.eletrodutos.every((k) => k.caminho === undefined || Array.isArray(k.caminho));
}

/** O save da fase, ou null (sem save, outra fase, outra versao ou corrompido). */
export function carregar(storage, faseId) {
  if (!storage) return null;
  try {
    const txt = storage.getItem(CHAVE_SAVE);
    if (!txt) return null;
    const s = JSON.parse(txt);
    if (s?.versao !== VERSAO_SAVE || s.faseId !== faseId) return null;
    const e = s.estado;
    if (!estadoValido(e)) return null;
    const inst = { ...e.instalacao, caixas: e.instalacao.caixas ?? [] };
    const tempoS = Number(s.tempoS);
    return { estado: { ...e, instalacao: inst }, tempoS: Number.isFinite(tempoS) && tempoS > 0 ? tempoS : 0, finalizado: !!s.finalizado, salvoEm: s.salvoEm };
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
