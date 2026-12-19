// Campo da etiqueta (rodada 11): um campo de texto curto (ate 12 caracteres, maiusculas) com sugestoes rapidas.
// Enter salva, vazio tira, Esc cancela. No toque o campo e grande (teclado do celular). So DOM, sem three.js.
// Quem abre decide o que etiquetar (src/jogo/etiquetas.js faz a regra); aqui so o texto.
import { h } from './dom.js';
import { ETIQUETA_MAX, normalizarEtiqueta } from '../jogo/etiquetas.js';

const recentes = [];
/** As ultimas etiquetas salvas (mais nova primeiro), para as sugestoes. */
export const etiquetasRecentes = () => [...recentes];
function lembrar(t) {
  if (!t) return;
  const i = recentes.indexOf(t);
  if (i >= 0) recentes.splice(i, 1);
  recentes.unshift(t);
  recentes.length = Math.min(recentes.length, 6);
}

/** raiz: onde o campo fica (o #hud). Devolve { abrir(opcoes, aoSalvar, aoFechar), fechar(), aberto }. */
export function criarEditorEtiqueta(raiz) {
  let aoSalvar = null;
  let aoFechar = null;
  const titulo = h('div', { class: 'etq-titulo' });
  const campo = h('input', {
    class: 'etq-campo', type: 'text', maxlength: String(ETIQUETA_MAX), autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
    enterkeyhint: 'done', 'aria-label': 'Texto da etiqueta', placeholder: 'ex.: FAS',
  });
  const contador = h('span', { class: 'etq-contador' });
  const sugestoes = h('div', { class: 'etq-sugestoes' });
  const salvarBt = h('button', { type: 'button', class: 'botao pequeno', onclick: () => salvar() }, 'Salvar ', h('kbd', {}, 'Enter'));
  const cancelarBt = h('button', { type: 'button', class: 'botao secundario pequeno', onclick: () => fechar() }, 'Cancelar');
  const painel = h('div', { class: 'etq-editor', role: 'dialog', 'aria-label': 'Etiqueta', hidden: true },
    h('div', { class: 'etq-caixa' }, titulo, h('div', { class: 'etq-linha' }, campo, contador), sugestoes,
      h('p', { class: 'etq-nota' }, 'Vazio tira a etiqueta.'), h('div', { class: 'etq-botoes' }, cancelarBt, salvarBt)));
  raiz.append(painel);

  const atualizarContador = () => (contador.textContent = `${normalizarEtiqueta(campo.value).length}/${ETIQUETA_MAX}`);
  campo.addEventListener('input', atualizarContador);
  campo.addEventListener('keydown', (e) => {
    e.stopPropagation(); // as teclas do jogo (1-9, E, Esc...) nao valem enquanto escreve
    if (e.key === 'Enter') {
      e.preventDefault();
      salvar();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      fechar();
    }
  });
  // Clique fora da caixa cancela.
  painel.addEventListener('pointerdown', (e) => {
    if (e.target === painel) fechar();
  });

  function salvar() {
    if (painel.hidden) return;
    const t = normalizarEtiqueta(campo.value);
    const fn = aoSalvar;
    lembrar(t);
    fechar(true);
    fn?.(t);
  }
  function fechar(salvou = false) {
    if (painel.hidden) return false;
    painel.hidden = true;
    campo.blur();
    const fn = aoFechar;
    aoSalvar = aoFechar = null;
    fn?.(salvou);
    return true;
  }
  /** opcoes: { titulo, valor, sugestoes: [texto], toque }. aoSalvar(texto normalizado; '' = tirar). */
  function abrir({ titulo: tt = 'Etiqueta', valor = '', sugestoes: lista = [], toque = false } = {}, salvarFn = null, fecharFn = null) {
    if (!painel.hidden) fechar();
    aoSalvar = salvarFn;
    aoFechar = fecharFn;
    try {
      if (document.pointerLockElement) document.exitPointerLock();
    } catch {
      /* sem pointer lock */
    }
    titulo.textContent = tt;
    campo.value = valor || '';
    painel.classList.toggle('grande', !!toque);
    sugestoes.replaceChildren(...lista.map((s) => h('button', { type: 'button', class: 'etq-sugestao', onclick: () => {
      campo.value = s;
      salvar();
    } }, s)));
    atualizarContador();
    painel.hidden = false;
    setTimeout(() => {
      campo.focus();
      campo.select();
    }, 0);
  }
  return {
    abrir,
    fechar: () => fechar(),
    get aberto() {
      return !painel.hidden;
    },
    /** e2e: escreve e salva como se fosse o teclado. */
    escrever(texto) {
      campo.value = texto;
      salvar();
    },
    get texto() {
      return campo.value;
    },
  };
}
