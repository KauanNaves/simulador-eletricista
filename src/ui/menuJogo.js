// Menu do jogo (☰ no canto): som, opcoes de controle (sensibilidade, balanco), ajuda/teclas e o que cada modo pede
// (inspecao, planta, editar planta, sair).
// Tela limpa (rodada 6): tudo o que nao e mira, barra e dica fica aqui dentro. So DOM; Esc fecha.
import { h } from './dom.js';

const ICONE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

/**
 * raiz: #hud. som: src/cena/som.js. itens: [{ id, texto, tecla?, acao() }] (alem de Som e Ajuda).
 * opcoes: [{ id, texto(), acao() }] alternam sem fechar o menu.
 * ajuda: elemento com as teclas (vai para o painel Ajuda). aoAbrir(aberto): o jogo solta/trava o mouse.
 * Devolve { botao, aberto, abrir(v), alternar(), ajuda(v), fecharTudo() → bool }.
 */
export function criarMenuJogo(raiz, { som, itens = [], opcoes = [], ajuda = null, aoAbrir = () => {} }) {
  const botao = h('button', { type: 'button', class: 'hud-menu-botao', 'aria-label': 'Menu', 'aria-haspopup': 'true', 'aria-expanded': 'false', title: 'Menu (som, ajuda, sair)' });
  botao.innerHTML = ICONE;
  const textoSom = () => (som?.mudo ? 'Som: desligado' : 'Som: ligado');
  const bSom = h('button', { type: 'button', class: 'hud-menu-item', 'data-menu': 'som', onclick: () => {
    som?.iniciar?.();
    som?.alternarMudo?.();
    bSom.textContent = textoSom();
  } }, textoSom());
  som?.aoMudar?.(() => (bSom.textContent = textoSom()));
  // Opcoes que alternam no lugar (como o Som): o menu fica aberto e o texto mostra o valor novo.
  // opcoes: [{ id, texto() → string, acao() }] (src/ui/opcoesJogo.js: sensibilidade, balanco).
  const bOpcoes = opcoes.map((o) => {
    const b = h('button', { type: 'button', class: 'hud-menu-item', 'data-menu': o.id, onclick: () => {
      o.acao();
      b.textContent = o.texto();
    } }, o.texto());
    return b;
  });
  const bAjuda = h('button', { type: 'button', class: 'hud-menu-item', 'data-menu': 'ajuda', onclick: () => mostrarAjuda(true) }, 'Ajuda e teclas');
  const extras = itens.map((i) => h('button', { type: 'button', class: 'hud-menu-item', 'data-menu': i.id, onclick: () => {
    abrir(false);
    i.acao();
  } }, i.texto, i.tecla ? h('kbd', {}, i.tecla) : null));
  const lista = h('div', { class: 'hud-menu', role: 'menu', hidden: true }, bSom, ...bOpcoes, bAjuda, ...extras);
  const fecharAjuda = h('button', { type: 'button', class: 'botao secundario', onclick: () => mostrarAjuda(false) }, 'Fechar ', h('kbd', {}, 'Esc'));
  const painelAjuda = h('div', { class: 'hud-ajuda', role: 'dialog', 'aria-label': 'Ajuda e teclas', hidden: true },
    h('h2', {}, 'Ajuda e teclas'), ajuda, h('div', { class: 'hud-ajuda-rodape' }, fecharAjuda));
  raiz.append(botao, lista, painelAjuda);
  let aberto = false;

  function abrir(v = true) {
    aberto = v;
    lista.hidden = !v;
    botao.setAttribute('aria-expanded', String(v));
    if (v) setTimeout(() => lista.querySelector('button')?.focus(), 0);
    aoAbrir(v || !painelAjuda.hidden);
  }
  function mostrarAjuda(v) {
    painelAjuda.hidden = !v;
    if (v) {
      lista.hidden = true;
      aberto = false;
      setTimeout(() => fecharAjuda.focus(), 0);
    }
    aoAbrir(v);
  }
  // Dedo: age no pointerdown (funciona com outro dedo no joystick); mouse: clique.
  let ultimoDedo = -Infinity;
  botao.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    ultimoDedo = performance.now();
    abrir(!aberto);
  }, { passive: false });
  botao.addEventListener('click', (e) => {
    e.stopPropagation();
    if (performance.now() - ultimoDedo < 800) return;
    abrir(!aberto);
  });
  return {
    botao,
    lista,
    painelAjuda,
    get aberto() {
      return aberto || !painelAjuda.hidden;
    },
    abrir,
    alternar: () => abrir(!aberto),
    ajuda: mostrarAjuda,
    /** Esc: fecha o que estiver aberto. Devolve true se fechou algo. */
    fecharTudo() {
      if (!painelAjuda.hidden) {
        mostrarAjuda(false);
        return true;
      }
      if (aberto) {
        abrir(false);
        return true;
      }
      return false;
    },
  };
}

/** Lista de teclas (dl) para a ajuda. linhas: [[tecla(s), texto]]. */
export function listaTeclas(linhas) {
  return h('dl', { class: 'hud-teclas' }, linhas.flatMap(([k, t]) => [h('dt', {}, ...[].concat(k).map((x) => h('kbd', {}, x))), h('dd', {}, t)]));
}
