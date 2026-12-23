// Projetos de planta salvos (storage injetado: o do navegador ou um objeto de teste). Tudo em try/catch:
// sem storage (aba anonima, bloqueado) o editor funciona e so nao guarda. Exportar/importar em JSON.
import { VERSAO_PROJETO, normalizarBloco } from './projeto.js';
import { PE_DIREITO, TIPOS_BLOCO, alturaBalcao, alturaMeiaParede } from './catalogo.js';

export const CHAVE_PROJETOS = 'simulador-eletricista:projetos';

export function listarProjetos(storage) {
  try {
    const bruto = storage?.getItem(CHAVE_PROJETOS);
    if (!bruto) return [];
    const lista = JSON.parse(bruto);
    return Array.isArray(lista) ? lista.filter((p) => p && typeof p.id === 'string').map(validarProjeto).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function gravar(storage, lista) {
  try {
    storage?.setItem(CHAVE_PROJETOS, JSON.stringify(lista));
    return true;
  } catch {
    return false;
  }
}

/** Salva (insere ou troca pelo id), mais recente primeiro. Devolve true se gravou. */
export function salvarProjeto(storage, projeto) {
  const lista = listarProjetos(storage).filter((p) => p.id !== projeto.id);
  return gravar(storage, [projeto, ...lista]);
}

export function apagarProjeto(storage, id) {
  return gravar(storage, listarProjetos(storage).filter((p) => p.id !== id));
}

export function duplicarProjeto(storage, id) {
  const lista = listarProjetos(storage);
  const p = lista.find((q) => q.id === id);
  if (!p) return null;
  const agora = new Date().toISOString();
  const copia = { ...structuredCloneSeguro(p), id: `casa-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, nome: `${p.nome} (cópia)`, criadoEm: agora, alteradoEm: agora };
  gravar(storage, [copia, ...lista]);
  return copia;
}

const structuredCloneSeguro = (o) => JSON.parse(JSON.stringify(o));
const num = (v) => typeof v === 'number' && Number.isFinite(v);

/**
 * Migracao do formato: v1 (ate a rodada 8) -> v2 (rodada 9, balcao). A v1 nao tinha balcao; a "linha virtual"
 * dela continua `virtual: true` e o editor mostra como "Divisao (sem parede)". Parede v1 de espessura 0 sem a
 * marca vira divisao.
 */
export function migrarProjeto(p) {
  const v = num(p.versao) ? p.versao : 1;
  if (v >= VERSAO_PROJETO) return p;
  return { ...p, versao: VERSAO_PROJETO, paredes: p.paredes.map((w) => (w && !w.virtual && w.espessuraCm === 0 ? { ...w, virtual: true } : w)) };
}

function tipoSalvo(w) {
  if (w.virtual) return { espessuraCm: 0, virtual: true };
  if (w.balcao && w.semTampo) return { espessuraCm: 15, balcao: true, semTampo: true, alturaCm: alturaMeiaParede(w.alturaCm) };
  if (w.balcao) return { espessuraCm: 15, balcao: true, alturaCm: alturaBalcao(w.alturaCm) };
  return { espessuraCm: w.espessuraCm === 12 ? 12 : 15 };
}

/** Confere e limpa um projeto vindo de arquivo ou do storage (migrando versao antiga). Devolve o projeto ou null. */
export function validarProjeto(p0) {
  if (!p0 || typeof p0 !== 'object' || !Array.isArray(p0.paredes)) return null;
  const p = migrarProjeto(p0);
  const paredes = p.paredes
    .filter((w) => w && typeof w.id === 'string' && [w.x1, w.z1, w.x2, w.z2].every(num))
    .map((w) => ({ id: w.id, x1: w.x1, z1: w.z1, x2: w.x2, z2: w.z2, ...tipoSalvo(w) }));
  const aberturas = (Array.isArray(p.aberturas) ? p.aberturas : [])
    .filter((a) => a && typeof a.id === 'string' && ['porta', 'vao', 'janela', 'quadro'].includes(a.tipo) && typeof a.paredeId === 'string' && num(a.centro))
    .map((a) => ({ id: a.id, tipo: a.tipo, modelo: String(a.modelo ?? ''), paredeId: a.paredeId, centro: a.centro, ...(a.dobradica ? { dobradica: a.dobradica === 'direita' ? 'direita' : 'esquerda' } : {}), ...(a.lado === 1 || a.lado === -1 ? { lado: a.lado } : {}) }));
  const blocos = (Array.isArray(p.blocos) ? p.blocos : [])
    .filter((b) => b && typeof b.id === 'string' && Object.hasOwn(TIPOS_BLOCO, b.tipo) && [b.x, b.z, b.larguraCm, b.profundidadeCm].every(num))
    .map(normalizarBloco);
  const comodos = (Array.isArray(p.comodos) ? p.comodos : [])
    .filter((c) => c && typeof c.id === 'string' && num(c.x) && num(c.z) && typeof c.tipo === 'string')
    .map((c) => ({ id: c.id, x: c.x, z: c.z, tipo: c.tipo, ...(c.box && [c.box.x, c.box.z, c.box.larguraCm, c.box.profundidadeCm].every(num) ? { box: { x: c.box.x, z: c.box.z, larguraCm: c.box.larguraCm, profundidadeCm: c.box.profundidadeCm } } : {}) }));
  const pe = num(p.peDireitoCm) ? Math.max(PE_DIREITO.min, Math.min(PE_DIREITO.max, p.peDireitoCm)) : PE_DIREITO.padrao;
  return {
    versao: VERSAO_PROJETO, id: typeof p.id === 'string' && p.id ? p.id : `casa-${Date.now().toString(36)}`,
    nome: typeof p.nome === 'string' && p.nome ? p.nome.slice(0, 60) : 'Casa importada',
    peDireitoCm: pe, mobiliar: p.mobiliar !== false, paredes, aberturas, blocos, comodos,
    criadoEm: typeof p.criadoEm === 'string' ? p.criadoEm : new Date().toISOString(),
    alteradoEm: typeof p.alteradoEm === 'string' ? p.alteradoEm : new Date().toISOString(),
  };
}

/** Texto do arquivo .json do projeto. */
export const exportarProjeto = (projeto) => JSON.stringify({ formato: 'simulador-eletricista/planta', ...projeto }, null, 2);

/** Le o texto de um arquivo .json. Devolve { projeto } ou { erro }. */
export function importarProjeto(texto) {
  try {
    const p = validarProjeto(JSON.parse(texto));
    return p ? { projeto: p } : { erro: 'O arquivo não é uma planta do simulador.' };
  } catch {
    return { erro: 'Arquivo inválido (não é JSON).' };
  }
}
