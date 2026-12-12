// Estado central do jogo. Sem three.js e sem DOM: a cena e a interface so leem e pedem mudancas.
// A `instalacao` tem o MESMO formato que motor/index.js (testarInstalacao) espera.

export const ETAPAS = Object.freeze([
  { id: 'pedido', nome: 'Pedido do cliente' },
  { id: 'marcar-pontos', nome: 'Marcar pontos' },
  { id: 'caixinhas', nome: 'Caixinhas' },
  { id: 'eletrodutos', nome: 'Eletrodutos' },
  { id: 'dimensionar', nome: 'Dimensionar' },
  { id: 'fios', nome: 'Passar fios' },
  { id: 'testar', nome: 'Testar' },
]);

export const VISTAS = Object.freeze(['primeira-pessoa', 'planta']);

export function criarInstalacaoVazia() {
  return { pontos: [], circuitos: [], eletrodutos: [] };
}

export function criarEstado(fase) {
  return {
    faseId: fase.id,
    etapa: 0,
    vista: 'primeira-pessoa',
    instalacao: criarInstalacaoVazia(),
  };
}

export function etapaAtual(estado) {
  return ETAPAS[estado.etapa];
}

/** "Etapa 1/7 · Pedido do cliente" */
export function rotuloEtapa(estado) {
  return `Etapa ${estado.etapa + 1}/${ETAPAS.length} · ${etapaAtual(estado).nome}`;
}

export function ehUltimaEtapa(estado) {
  return estado.etapa === ETAPAS.length - 1;
}

// As funcoes abaixo nao alteram o estado recebido: devolvem um novo.
export function avancarEtapa(estado) {
  if (ehUltimaEtapa(estado)) return estado;
  return { ...estado, etapa: estado.etapa + 1 };
}

export function voltarEtapa(estado) {
  if (estado.etapa === 0) return estado;
  return { ...estado, etapa: estado.etapa - 1 };
}

export function irParaEtapa(estado, id) {
  const i = ETAPAS.findIndex((e) => e.id === id);
  if (i < 0) throw new Error(`Etapa desconhecida: ${id}`);
  return { ...estado, etapa: i };
}

export function alternarVista(estado) {
  return { ...estado, vista: estado.vista === 'planta' ? 'primeira-pessoa' : 'planta' };
}

/**
 * Guarda o estado e avisa quem assinou. A cena e o HUD usam isto.
 * Ex.: const jogo = criarJogo(fase); jogo.assinar((e) => ...); jogo.aplicar(avancarEtapa);
 */
export function criarJogo(fase) {
  let estado = criarEstado(fase);
  const ouvintes = new Set();
  return {
    fase,
    get estado() {
      return estado;
    },
    aplicar(transicao, ...args) {
      const novo = transicao(estado, ...args);
      if (novo === estado) return estado;
      const anterior = estado;
      estado = novo;
      for (const fn of ouvintes) fn(estado, anterior);
      return estado;
    },
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}
