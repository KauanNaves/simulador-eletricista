// Opcoes de controle do menu ☰ (rodada 10): sensibilidade do olhar (mouse e arrasto no toque) e balanco da
// camera ao andar. Salvas no localStorage (tudo em try/catch: aba anonima ou storage bloqueado segue sem salvar).
// A parte pura (niveis, ler/gravar com storage injetado) e testavel sem DOM.

export const CHAVE_OPCOES = 'simulador-eletricista:opcoes-controle';
export const NIVEIS_SENSIBILIDADE = [0.5, 0.75, 1, 1.25, 1.5, 2];
export const PADRAO = Object.freeze({ sensibilidade: 1, balanco: true });

/** Le as opcoes salvas (valores invalidos voltam ao padrao). */
export function lerOpcoes(storage, padrao = PADRAO) {
  const o = { ...padrao };
  try {
    const salvo = JSON.parse(storage?.getItem(CHAVE_OPCOES) ?? 'null');
    if (salvo && NIVEIS_SENSIBILIDADE.includes(salvo.sensibilidade)) o.sensibilidade = salvo.sensibilidade;
    if (salvo && typeof salvo.balanco === 'boolean') o.balanco = salvo.balanco;
  } catch {
    /* storage bloqueado ou JSON quebrado: padrao */
  }
  return o;
}

export function gravarOpcoes(storage, o) {
  try {
    storage?.setItem(CHAVE_OPCOES, JSON.stringify({ sensibilidade: o.sensibilidade, balanco: !!o.balanco }));
  } catch {
    /* sem storage: so nesta partida */
  }
}

/** Proximo nivel de sensibilidade (da volta no fim). */
export function proximaSensibilidade(atual) {
  const i = NIVEIS_SENSIBILIDADE.indexOf(atual);
  return NIVEIS_SENSIBILIDADE[(i + 1) % NIVEIS_SENSIBILIDADE.length];
}

export const textoSensibilidade = (v) => `Sensibilidade do olhar: ${String(v).replace('.', ',')}×`;
export const textoBalanco = (v) => `Balanço ao andar: ${v ? 'ligado' : 'desligado'}`;

function storagePadrao() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Aplica as opcoes salvas nos controles e devolve os itens do menu (sem fechar o menu ao clicar).
 * Padrao do balanco: desligado se o sistema pede menos movimento (prefers-reduced-motion).
 */
export function opcoesDeControle(controles, storage = storagePadrao()) {
  const o = lerOpcoes(storage, { ...PADRAO, balanco: controles.balanco });
  controles.sensibilidade = o.sensibilidade;
  controles.balanco = o.balanco;
  return [
    {
      id: 'sensibilidade',
      texto: () => textoSensibilidade(o.sensibilidade),
      acao() {
        o.sensibilidade = proximaSensibilidade(o.sensibilidade);
        controles.sensibilidade = o.sensibilidade;
        gravarOpcoes(storage, o);
      },
    },
    {
      id: 'balanco',
      texto: () => textoBalanco(o.balanco),
      acao() {
        o.balanco = !o.balanco;
        controles.balanco = o.balanco;
        gravarOpcoes(storage, o);
      },
    },
  ];
}
