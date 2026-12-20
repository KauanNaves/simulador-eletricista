// Rodada 17: escolha do tipo de fornecimento do Livre (127/220 V bifasico ou 220 V monofasico). So DOM.
// Ao comecar uma casa nova (sem fechar: precisa escolher) ou pelo menu ☰ (troca: avisa que reinicia a energia).
import { h } from './dom.js';

/**
 * raiz: o #hud. tipos: [{ id, nome, detalhe }] (o primeiro e o padrao). aoEscolher(id, { troca }).
 * Devolve { abrir({ troca, atual }), fechar(), aberto, atual }.
 */
export function criarEscolhaFornecimento(raiz, { tipos, aoEscolher, aoAbrir = () => {} }) {
  let troca = false;
  const titulo = h('h2', {}, 'Tipo de fornecimento');
  const texto = h('p', { class: 'livre-forn-texto' });
  const opcoes = h('div', { class: 'livre-forn-opcoes' });
  const cancelar = h('button', { type: 'button', class: 'botao secundario pequeno', onclick: () => fechar() }, 'Cancelar');
  const el = h('div', { class: 'livre-fornecimento', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Tipo de fornecimento', hidden: true },
    h('div', { class: 'livre-mat-topo' }, titulo), texto, opcoes, h('div', { class: 'livre-forn-rodape' }, cancelar));
  raiz.append(el);

  function abrir({ troca: t = false, atual = null } = {}) {
    troca = t;
    texto.textContent = troca
      ? 'Trocar o fornecimento reinicia a energia: o padrão volta ligado e tudo no quadro fica desligado. As ligações continuam (a F2 do padrão sai se for para 220 V monofásico).'
      : 'Como a concessionária entrega a energia nesta casa? Em Minas Gerais (Cemig) o comum é 127/220 V: fase-neutro 127 V e fase-fase 220 V.';
    cancelar.hidden = !troca;
    opcoes.replaceChildren(...tipos.map((tp, i) => h('button', {
      type: 'button', class: `livre-forn-op${tp.id === atual ? ' atual' : ''}`, 'data-fornecimento': tp.id,
      onclick: () => {
        fechar();
        aoEscolher(tp.id, { troca });
      },
    }, h('strong', {}, tp.nome), h('span', {}, tp.detalhe ?? ''), i === 0 && !troca ? h('em', {}, 'recomendado') : null, tp.id === atual ? h('em', {}, 'atual') : null)));
    el.hidden = false;
    aoAbrir(true);
    setTimeout(() => opcoes.querySelector(troca && atual ? `[data-fornecimento="${atual}"]` : 'button')?.focus(), 0);
  }
  function fechar() {
    if (el.hidden) return false;
    el.hidden = true;
    aoAbrir(false);
    return true;
  }
  return {
    abrir,
    fechar,
    /** Esc: so fecha na troca (na casa nova tem que escolher). */
    fecharComEsc: () => (troca ? fechar() : !el.hidden),
    get aberto() {
      return !el.hidden;
    },
  };
}
