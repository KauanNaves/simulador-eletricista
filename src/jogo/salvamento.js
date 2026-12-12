// Autosave da obra. O `storage` e injetado (armazenamento do navegador, via main.js; objeto falso nos testes).
// Tudo em try/catch: sem storage (aba anonima, bloqueado) o jogo segue sem salvar.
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

/** O save da fase, ou null (sem save, outra fase, outra versao ou corrompido). */
export function carregar(storage, faseId) {
  if (!storage) return null;
  try {
    const txt = storage.getItem(CHAVE_SAVE);
    if (!txt) return null;
    const s = JSON.parse(txt);
    if (s?.versao !== VERSAO_SAVE || s.faseId !== faseId) return null;
    const e = s.estado;
    if (!e || typeof e.etapa !== 'number' || !e.instalacao || !Array.isArray(e.instalacao.pontos)) return null;
    return { estado: e, tempoS: Number(s.tempoS) || 0, finalizado: !!s.finalizado, salvoEm: s.salvoEm };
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
