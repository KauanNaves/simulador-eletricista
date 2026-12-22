// Tela inicial, banheiro de treino e "Construir casa". A partida (estado, cena, HUD, interacao, close, som,
// toque e autosave) fica em partida.js e e a mesma para o banheiro e para cada casa do editor.
// estilo.css é carregado por inicio.js
import fase from '../fases/banheiro.json';
import regras from '../regras/regras.json';
import { criarTelaInicial } from './ui/telaInicial.js';
import { carregar } from './jogo/salvamento.js';
import { criarPartida } from './partida.js';
import { criarPartidaLivre } from './partidaLivre.js';
import { carregarLivre } from './jogo/livre.js';
import { FASE_TUTORIAL } from './jogo/tutorial.js';

// localStorage pode nao existir ou lancar (aba anonima, bloqueado): o jogo segue sem salvar.
function storageSeguro() {
  try {
    const s = window.localStorage;
    const k = '__teste__';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    return null;
  }
}
const storage = storageSeguro();

// Modo dev: `npm run dev` ou ?dev=1 na URL (contador de FPS e funcoes de debug em window.sim).
const DEV = import.meta.env.DEV || new URLSearchParams(location.search).has('dev');
// Contador de FPS: so com ?dev=1 na URL (tela limpa).
const FPS = new URLSearchParams(location.search).get('dev') === '1';

const raizHud = document.querySelector('#hud');
const container = document.querySelector('#cena');
const rotulos = document.querySelector('#rotulos');
let telaDeToque = false;
try {
  telaDeToque = matchMedia('(pointer: coarse)').matches;
} catch {
  /* navegador sem matchMedia: espera o primeiro toque */
}
// Um toque em qualquer lugar (tela inicial, editor) tambem conta: a casa nasce ja no modo toque.
window.addEventListener('touchstart', () => (telaDeToque = true), { once: true, capture: true, passive: true });

const partida = criarPartida({ fase, regras, storage, raizHud, container, rotulos, dev: DEV, fps: FPS, telaDeToque });

// "Construir casa": o banheiro para e libera o 3D; o modo casa usa o mesmo #cena, #rotulos e #hud.
// Voltar ao inicio recarrega a pagina (o banheiro volta do jeito que estava salvo).
let modoCasa = null;
async function abrirCasa({ livre = false } = {}) {
  if (modoCasa) return modoCasa;
  partida.destruir();
  const { abrirModoCasa } = await import('./casa/modoCasa.js');
  modoCasa = abrirModoCasa({
    app: document.querySelector('#app'),
    storage,
    regras,
    raizHud,
    dev: DEV,
    fps: FPS,
    livre,
    aoInicio: () => location.reload(),
    ehToque: () => telaDeToque || document.documentElement.classList.contains('toque'),
    // Casa construida: window.sim passa a falar com a partida da casa (sim.jogo, sim.montagem, sim.resultado()...).
    aoPartida: (p) => {
      if (window.sim) window.sim = { ...(p ? p.sim : {}), casa: modoCasa ?? window.sim.casa, abrirCasa: window.sim.abrirCasa };
    },
  });
  if (window.sim) window.sim.casa = modoCasa;
  return modoCasa;
}

// Livre (sandbox) no banheiro pronto: a partida guiada para e libera o 3D (voltar ao inicio recarrega).
let livre = null;
// Rodada 20: a Casa pequena (modelo pronto) no Livre: so obra civil, sem moveis; save proprio (casa-casa-pequena).
// (fase.js/analise carregam sob demanda, como o modo casa.)
const FASE_CASA_PEQUENA = 'casa-casa-pequena'; // `casa-${ID_CASA_PEQUENA}` (modelos.js; testes/casaPequena.test.js confere)
const faseCasaPequena = async () => {
  const [{ projetoParaFase }, { modeloCasaPequena }] = await Promise.all([import('./jogo/planta/fase.js'), import('./jogo/planta/modelos.js')]);
  return projetoParaFase(modeloCasaPequena({ mobiliar: false })).fase;
};
// Rodada 22: tutorial "Primeira instalacao: banheiro" = o banheiro pronto com id proprio (save separado), no Livre.
const faseTutorial = { ...fase, ...FASE_TUTORIAL };
function abrirLivre(faseLivre = fase, { tutorial = false } = {}) {
  if (livre) return livre;
  partida.destruir();
  livre = criarPartidaLivre({ fase: faseLivre, regras, storage, raizHud, container, rotulos, dev: DEV, fps: FPS, telaDeToque: telaDeToque || document.documentElement.classList.contains('toque'), aoSair: () => location.reload(), tutorial });
  livre.iniciar(carregarLivre(storage, faseLivre.id));
  if (window.sim) window.sim = Object.defineProperties({ ...livre.sim, abrirCasa: window.sim.abrirCasa, abrirLivre: () => livre.sim, abrirCasaPequena: () => livre.sim, abrirTutorial: () => livre.sim }, { tutorial: { get: () => livre.sim.tutorial, enumerable: true } });
  return livre;
}

const save = carregar(storage, fase.id);
const saveTutorial = carregarLivre(storage, faseTutorial.id);
criarTelaInicial(document.querySelector('#tela-inicial'), fase, (continuar) => partida.iniciar(continuar ? save : null), save, () => abrirCasa(), {
  aoBanheiro: () => abrirLivre(),
  aoTutorial: () => abrirLivre(faseTutorial, { tutorial: true }),
  tutorial: saveTutorial?.estado ? { passo: saveTutorial.tutorial?.passo ?? 0, ativo: saveTutorial.tutorial?.ativo !== false, concluido: !!saveTutorial.tutorial?.concluido } : null,
  aoCasaPequena: async () => abrirLivre(await faseCasaPequena()),
  aoCasas: () => abrirCasa({ livre: true }),
  temSave: !!carregarLivre(storage, fase.id)?.estado,
  temSavePequena: !!carregarLivre(storage, FASE_CASA_PEQUENA)?.estado,
});

if (DEV) {
  window.sim = {
    ...partida.sim,
    iniciar: () => document.querySelector('#botao-iniciar')?.click(),
    /** Abre "Construir casa" (devolve a API do modo casa: lista, editor, construir, info...). */
    abrirCasa: (opcoes) => {
      document.querySelector('#tela-inicial').hidden = true;
      return abrirCasa(opcoes);
    },
    /** Abre o Livre no banheiro pronto (devolve a API de debug do Livre; window.sim passa a ser ela). */
    abrirLivre: () => {
      document.querySelector('#tela-inicial').hidden = true;
      return abrirLivre().sim;
    },
    /** Rodada 22: abre o tutorial do banheiro (Livre com o cartao do passo). */
    abrirTutorial: () => {
      document.querySelector('#tela-inicial').hidden = true;
      return abrirLivre(faseTutorial, { tutorial: true }).sim;
    },
    /** Rodada 20: abre o Livre na Casa pequena (modelo pronto). */
    abrirCasaPequena: async () => {
      document.querySelector('#tela-inicial').hidden = true;
      return abrirLivre(await faseCasaPequena()).sim;
    },
  };
}
